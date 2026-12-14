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
