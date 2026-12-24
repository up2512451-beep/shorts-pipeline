import json, shutil, subprocess, sys
from pathlib import Path
import soundfile as sf
sys.path.insert(0, str(Path(__file__).parent))
from synth import narration

ROOT = Path(__file__).resolve().parent.parent

def test_narration_strips_asterisks():
    ep = {"beats": [{"line": "Why are small guys *scary* strong?"}, {"line": "Short *levers*."}]}
    assert narration(ep) == "Why are small guys scary strong? Short levers."

def test_words_json_shape(tmp_path):
    ep = json.loads((ROOT / "episodes/_fixture/episode.json").read_text())
    ep["beats"] = ep["beats"][:1]
    d = tmp_path / "ep"; d.mkdir()
    (d / "episode.json").write_text(json.dumps(ep))
    subprocess.run([sys.executable, str(ROOT / "voice/synth.py"), "--episode", str(d), "--voice", "am_michael"], check=True)
    words = json.loads((d / "words.json").read_text())
    assert len(words) >= 4
    for w in words:
        assert set(w) == {"word", "start", "end"} and w["end"] >= w["start"]
    starts = [w["start"] for w in words]
    assert starts == sorted(starts)
    info = sf.info(str(d / "voice.wav"))
    assert info.samplerate == 24000 and info.channels == 1
    assert abs(words[-1]["end"] - info.duration) < 0.6


def test_recording_mode_uses_the_file(tmp_path):
    ep = json.loads((ROOT / "episodes/_fixture/episode.json").read_text())
    ep["beats"] = ep["beats"][:1]
    src = tmp_path / "src"; src.mkdir()
    (src / "episode.json").write_text(json.dumps(ep))
    subprocess.run([sys.executable, str(ROOT / "voice/synth.py"), "--episode", str(src), "--voice", "bm_george"], check=True)
    # Pretend Tim recorded it on a phone: m4a at 44.1 kHz stereo with a second of silence first.
    rec = tmp_path / "recording.m4a"
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-f", "lavfi", "-i", "anullsrc=r=44100:cl=stereo:d=1",
                    "-i", str(src / "voice.wav"), "-filter_complex", "[1]aresample=44100,aformat=channel_layouts=stereo[v];[0][v]concat=n=2:v=0:a=1",
                    str(rec)], check=True)
    d = tmp_path / "ep"; d.mkdir()
    (d / "episode.json").write_text(json.dumps(ep))
    subprocess.run([sys.executable, str(ROOT / "voice/synth.py"), "--episode", str(d), "--recording", str(rec)], check=True)
    info = sf.info(str(d / "voice.wav"))
    assert info.samplerate == 48000 and info.channels == 1
    words = json.loads((d / "words.json").read_text())
    heard = [w["word"].strip(".,?!").lower() for w in words]
    # The ASR may mishear a short word ("are" -> "a"); alignment to the script absorbs that. It must hear the speech itself.
    assert heard[0] == "why" and "small" in heard[:4]
    assert words[0]["start"] < 0.4  # leading silence trimmed


def test_ai_voice_pauses_between_beats(tmp_path):
    from synth import BEAT_GAP_SECONDS
    ep = json.loads((ROOT / "episodes/_fixture/episode.json").read_text())
    ep["beats"] = ep["beats"][:2]
    d = tmp_path / "ep"; d.mkdir()
    (d / "episode.json").write_text(json.dumps(ep))
    subprocess.run([sys.executable, str(ROOT / "voice/synth.py"), "--episode", str(d), "--voice", "am_michael"], check=True)
    words = json.loads((d / "words.json").read_text())
    n_hook = len(ep["beats"][0]["line"].split())
    gap = words[n_hook]["start"] - words[n_hook - 1]["end"]
    assert BEAT_GAP_SECONDS >= 0.4
    assert gap >= BEAT_GAP_SECONDS * 0.7  # word ends are estimated from token starts, so allow ~0.15 s slack


def test_runs_without_hugging_face(tmp_path):
    """Tim asked for no Hugging Face: synth must work offline from HF, and never load huggingface_hub."""
    import os
    ep = json.loads((ROOT / "episodes/_fixture/episode.json").read_text())
    ep["beats"] = ep["beats"][:1]
    d = tmp_path / "ep"; d.mkdir()
    (d / "episode.json").write_text(json.dumps(ep))
    env = {**os.environ, "HF_HOME": str(tmp_path / "empty-hf"), "HF_HUB_OFFLINE": "1"}
    probe = (
        "import runpy, sys; sys.argv = ['synth.py', '--episode', sys.argv[1], '--voice', 'am_michael'];"
        "runpy.run_path(sys.argv[0] if False else %r, run_name='__main__');"
        "assert 'huggingface_hub' not in sys.modules, 'huggingface_hub was imported'" % str(ROOT / "voice/synth.py")
    )
    subprocess.run([sys.executable, "-c", probe, str(d)], check=True, env=env)
    assert len(json.loads((d / "words.json").read_text())) >= 4


def test_model_checksum_mismatch_is_refused(tmp_path):
    from fetch_models import verify, ChecksumError
    f = tmp_path / "model.onnx"; f.write_bytes(b"tampered")
    import pytest
    with pytest.raises(ChecksumError):
        verify(f, "0" * 64)


def test_split_pauses_keeps_plain_lines_whole():
    from synth import split_pauses
    assert split_pauses("It missed.") == [("It missed.", 0.0)]
    assert split_pauses("Seventy yards... [1.1] miss.") == [("Seventy yards...", 1.1), ("miss.", 0.0)]
