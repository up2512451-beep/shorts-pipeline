"""Turn an episode's script into voice.wav (Kokoro ONNX) and words.json (sherpa-onnx Zipformer word timings).

No Hugging Face: models come from GitHub releases via fetch_models.py, pinned by SHA-256.
"""
import argparse, json, re, sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from fetch_models import ZIPFORMER, ensure_models

import numpy as np
import soundfile as sf

SAMPLE_RATE = 24000
RECORDING_RATE = 48000  # keep the top end of a human recording
TAIL_SECONDS = 0.25
HEAD_SECONDS = 0.1
BEAT_GAP_SECONDS = 0.5  # breath between points, so the Short doesn't rush from beat to beat


def narration(episode: dict) -> str:
    return " ".join(b["line"].replace("*", "").strip() for b in episode["beats"])


def split_pauses(line: str) -> list[tuple[str, float]]:
    """"seventy yards... [1.1] miss." -> read the first part, wait 1.1 s, read the rest. Used in a beat's `say`."""
    bits = re.split(r"\[(\d+(?:\.\d+)?)\]", line)
    return [(t.strip(), float(bits[i + 1]) if i + 1 < len(bits) else 0.0) for i, t in enumerate(bits) if i % 2 == 0 and t.strip()]


def synthesize(beat_lines: list[str], voice: str, out_wav: Path, speed: float = 1.0) -> float:
    """Read each beat separately and join them with a short pause."""
    from kokoro_onnx import Kokoro

    models = ensure_models()
    tts = Kokoro(str(models / "kokoro-v1.0.onnx"), str(models / "voices-v1.0.bin"))
    lang = "en-gb" if voice.startswith("b") else "en-us"
    gap = np.zeros(int(BEAT_GAP_SECONDS * SAMPLE_RATE), dtype=np.float32)
    parts = []
    for i, line in enumerate(beat_lines):
        if i:
            parts.append(gap)
        for text, pause in split_pauses(line):
            # `say` may hold IPA in /slashes/ for a name the voice gets wrong
            ipa = "".join(p if k % 2 else " " + tts.tokenizer.phonemize(p, lang) + " " for k, p in enumerate(text.split("/"))) if "/" in text else None
            audio, sr = tts.create(" ".join(ipa.split()) if ipa else text, voice=voice, speed=speed, lang=lang, is_phonemes=bool(ipa))
            assert sr == SAMPLE_RATE, sr
            parts.append(np.asarray(audio, dtype=np.float32))
            if pause:
                parts.append(np.zeros(int(pause * SAMPLE_RATE), dtype=np.float32))
    audio = np.concatenate(parts)
    sf.write(str(out_wav), audio, SAMPLE_RATE, subtype="PCM_16")
    return len(audio) / SAMPLE_RATE


def import_recording(src: Path, out_wav: Path) -> float:
    """Convert a phone recording (any format) to 48 kHz mono, with a gentle clean-up: rumble cut and light denoise."""
    import subprocess

    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", str(src), "-ac", "1", "-ar", str(RECORDING_RATE),
                    "-af", "highpass=f=80,afftdn=nf=-25", "-c:a", "pcm_s16le", str(out_wav)], check=True)
    return sf.info(str(out_wav)).duration


TOKEN_TAIL = 0.12  # a token's timestamp marks its start; assume it lasts about this long


def tokens_to_words(tokens: list[str], stamps: list[float]) -> list[dict]:
    """Join BPE pieces into words: a piece starting with a space begins a new word."""
    words: list[dict] = []
    for tok, t in zip(tokens, stamps):
        if tok.startswith(" ") or not words:
            words.append({"word": tok.strip(), "start": float(t), "last": float(t)})
        else:
            words[-1]["word"] += tok
            words[-1]["last"] = float(t)
    out = []
    for i, w in enumerate(words):
        end = w["last"] + TOKEN_TAIL
        if i + 1 < len(words):
            end = min(end, words[i + 1]["start"])
        out.append({"word": w["word"].lower(), "start": round(w["start"], 3), "end": round(max(end, w["start"]), 3)})
    return [w for w in out if w["word"]]


def transcribe_words(wav: Path) -> list[dict]:
    import sherpa_onnx

    d = ensure_models(tts=False) / ZIPFORMER
    rec = sherpa_onnx.OfflineRecognizer.from_transducer(
        encoder=str(d / "encoder-epoch-99-avg-1.int8.onnx"), decoder=str(d / "decoder-epoch-99-avg-1.onnx"),
        joiner=str(d / "joiner-epoch-99-avg-1.int8.onnx"), tokens=str(d / "tokens.txt"), num_threads=2)
    audio, sr = sf.read(str(wav), dtype="float32")
    stream = rec.create_stream()
    stream.accept_waveform(sr, audio)
    rec.decode_stream(stream)
    return tokens_to_words(list(stream.result.tokens), list(stream.result.timestamps))


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--episode", required=True, type=Path, help="episode directory holding episode.json")
    ap.add_argument("--voice", default="am_adam")
    ap.add_argument("--speed", type=float, default=1.0)
    ap.add_argument("--recording", type=Path, help="use this human recording instead of the AI voice")
    args = ap.parse_args()
    episode = json.loads((args.episode / "episode.json").read_text())
    wav = args.episode / "voice.wav"
    if args.recording:
        seconds = import_recording(args.recording, wav)
    else:
        seconds = synthesize([b.get("say", b["line"]).replace("*", "").strip() for b in episode["beats"]], args.voice, wav, args.speed)
    words = transcribe_words(wav)
    if words:  # trim silence: start just before the first word, end right after the last (tight loop)
        audio, sr = sf.read(str(wav))
        lead = max(0.0, words[0]["start"] - HEAD_SECONDS)
        sf.write(str(wav), audio[int(lead * sr): int((words[-1]["end"] + TAIL_SECONDS) * sr)], sr, subtype="PCM_16")
        words = [{**w, "start": round(w["start"] - lead, 3), "end": round(w["end"] - lead, 3)} for w in words]
        seconds = words[-1]["end"] + TAIL_SECONDS
    (args.episode / "words.json").write_text(json.dumps(words, indent=1))
    print(json.dumps({"seconds": round(seconds, 2), "words": len(words)}))


if __name__ == "__main__":
    main()
