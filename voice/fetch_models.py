"""Download the voice + timing models from GitHub releases, pinned by SHA-256.

No Hugging Face: every file comes from a GitHub release and is checked against the hash below
before it is used, so a swapped or corrupted file is refused.
"""
import hashlib, os, shutil, sys, tarfile, tempfile, urllib.request
from pathlib import Path

MODELS_DIR = Path(os.environ.get("SHORTS_MODELS", Path(__file__).resolve().parent / "models"))
ZIPFORMER = "sherpa-onnx-zipformer-en-2023-06-26"

FILES = {
    "kokoro-v1.0.onnx": (
        "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/kokoro-v1.0.onnx",
        "7d5df8ecf7d4b1878015a32686053fd0eebe2bc377234608764cc0ef3636a6c5"),
    "voices-v1.0.bin": (
        "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/voices-v1.0.bin",
        "bca610b8308e8d99f32e6fe4197e7ec01679264efed0cac9140fe9c29f1fbf7d"),
}
ARCHIVES = {
    ZIPFORMER: (
        f"https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/{ZIPFORMER}.tar.bz2",
        "652181d80dfe0e8e0659cf32036d1d6ef56fa2f1ab5b35c54d0cee8a663e8954",
        ["encoder-epoch-99-avg-1.int8.onnx", "decoder-epoch-99-avg-1.onnx", "joiner-epoch-99-avg-1.int8.onnx", "tokens.txt"]),
}


class ChecksumError(RuntimeError):
    pass


def verify(path: Path, sha256: str) -> None:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    if h.hexdigest() != sha256:
        raise ChecksumError(f"{path.name}: expected sha256 {sha256}, got {h.hexdigest()}")


def _download(url: str, sha256: str, dest: Path) -> None:
    tmp = dest.with_suffix(dest.suffix + ".part")
    with urllib.request.urlopen(url) as r, open(tmp, "wb") as f:
        shutil.copyfileobj(r, f)
    try:
        verify(tmp, sha256)
    except ChecksumError:
        tmp.unlink(missing_ok=True)
        raise
    tmp.rename(dest)


def ensure_models(tts: bool = True) -> Path:
    """`tts=False` skips the AI voice files: word timing for a human recording doesn't need them."""
    MODELS_DIR.mkdir(parents=True, exist_ok=True)
    for name, (url, sha) in (FILES if tts else {}).items():
        if not (MODELS_DIR / name).exists():
            print(f"fetching {name}", file=sys.stderr)
            _download(url, sha, MODELS_DIR / name)
    for name, (url, sha, members) in ARCHIVES.items():
        out = MODELS_DIR / name
        if all((out / m).exists() for m in members):
            continue
        print(f"fetching {name}", file=sys.stderr)
        with tempfile.TemporaryDirectory() as td:
            arc = Path(td) / "a.tar.bz2"
            _download(url, sha, arc)
            out.mkdir(exist_ok=True)
            with tarfile.open(arc) as t:
                for m in members:  # extract only the named files, flat, never arbitrary archive paths
                    src = t.extractfile(f"{name}/{m}")
                    with open(out / m, "wb") as f:
                        shutil.copyfileobj(src, f)
    return MODELS_DIR


if __name__ == "__main__":
    print(ensure_models())
