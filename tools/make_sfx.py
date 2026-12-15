"""Generate Kinetic Lab UI sound effects (original synths: no samples, so copyright-safe).

pop.wav   - soft UI blip for text reveals / step unlocks
thud.wav  - low stamp hit for NOPE / MYTH
whoosh.wav - short airy sweep before a reveal
Run: voice/.venv/bin/python tools/make_sfx.py
"""
import numpy as np, soundfile as sf
from pathlib import Path

SR = 48000
OUT = Path(__file__).resolve().parent.parent / "assets" / "audio"
rng = np.random.default_rng(7)


def norm(x, peak=0.7):
    return (x / np.max(np.abs(x)) * peak).astype(np.float32)


def pop():
    t = np.arange(int(0.09 * SR)) / SR
    f = 1300 - 500 * (t / t[-1])
    ph = 2 * np.pi * np.cumsum(f) / SR
    return norm(np.sin(ph) * np.exp(-t * 55) * np.minimum(1, t / 0.002), 0.5)


def thud():
    t = np.arange(int(0.35 * SR)) / SR
    body = np.sin(2 * np.pi * (60 + 40 * np.exp(-t * 30)) * t) * np.exp(-t * 11)
    click = rng.standard_normal(len(t)) * np.exp(-t * 120) * 0.35
    return norm(body + click, 0.8)


def whoosh():
    n = int(0.28 * SR)
    t = np.arange(n) / SR
    noise = rng.standard_normal(n)
    # simple moving-average low-pass whose width shrinks (sweeps brighter)
    out = np.zeros(n)
    acc = 0.0
    for i in range(n):
        a = 0.02 + 0.25 * (i / n)
        acc += a * (noise[i] - acc)
        out[i] = acc
    env = np.sin(np.pi * t / t[-1]) ** 2
    return norm(out * env, 0.35)


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    for name, fn in [("pop", pop), ("thud", thud), ("whoosh", whoosh)]:
        sf.write(OUT / f"{name}.wav", fn(), SR)
        print("wrote", OUT / f"{name}.wav")
