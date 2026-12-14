"""Turn an episode's script into voice.wav (Kokoro) and words.json (faster-whisper word timings)."""
import argparse, json, os, re

os.environ.setdefault("HF_HUB_DISABLE_XET", "1")
from pathlib import Path

import numpy as np
import soundfile as sf

SAMPLE_RATE = 24000
TAIL_SECONDS = 0.25
HEAD_SECONDS = 0.1


def narration(episode: dict) -> str:
    return " ".join(b["line"].replace("*", "").strip() for b in episode["beats"])


def synthesize(text: str, voice: str, out_wav: Path, speed: float = 1.0) -> float:
    from kokoro import KPipeline

    pipeline = KPipeline(lang_code=voice[0], repo_id="hexgrad/Kokoro-82M")
    chunks = [np.asarray(audio) for _, _, audio in pipeline(text, voice=voice, speed=speed)]
    audio = np.concatenate(chunks)
    sf.write(str(out_wav), audio, SAMPLE_RATE, subtype="PCM_16")
    return len(audio) / SAMPLE_RATE


def import_recording(src: Path, out_wav: Path) -> float:
    """Convert a phone recording (any format) to 24 kHz mono, with a gentle clean-up: rumble cut and light denoise."""
    import subprocess

    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", str(src), "-ac", "1", "-ar", str(SAMPLE_RATE),
                    "-af", "highpass=f=80,afftdn=nf=-25", "-c:a", "pcm_s16le", str(out_wav)], check=True)
    return sf.info(str(out_wav)).duration


def transcribe_words(wav: Path) -> list[dict]:
    from faster_whisper import WhisperModel

    model = WhisperModel("base.en", device="cpu", compute_type="int8")
    audio, sr = sf.read(str(wav), dtype="float32")
    if sr != 16000:  # whisper wants 16 kHz; linear resampling is plenty for alignment
        t_new = np.arange(0, len(audio) / sr, 1 / 16000)
        audio = np.interp(t_new, np.arange(len(audio)) / sr, audio).astype(np.float32)
    segments, _ = model.transcribe(audio, word_timestamps=True, language="en")
    words = []
    for seg in segments:
        for w in seg.words or []:
            token = re.sub(r"\s+", "", w.word)
            if token:
                words.append({"word": token, "start": round(float(w.start), 3), "end": round(float(w.end), 3)})
    return words


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--episode", required=True, type=Path, help="episode directory holding episode.json")
    ap.add_argument("--voice", default="am_michael")
    ap.add_argument("--speed", type=float, default=1.0)
    ap.add_argument("--recording", type=Path, help="use this human recording instead of the AI voice")
    args = ap.parse_args()
    episode = json.loads((args.episode / "episode.json").read_text())
    wav = args.episode / "voice.wav"
    if args.recording:
        seconds = import_recording(args.recording, wav)
    else:
        seconds = synthesize(narration(episode), args.voice, wav, args.speed)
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
