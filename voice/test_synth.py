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
    assert info.samplerate == 24000 and info.channels == 1
    words = json.loads((d / "words.json").read_text())
    assert [w["word"].strip(".,?!").lower() for w in words][:3] == ["why", "are", "small"]
    assert words[0]["start"] < 0.4  # leading silence trimmed
