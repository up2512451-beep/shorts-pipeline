"""Generate Kinetic Lab UI sound effects (original synths: no samples, so copyright-safe).

pop.wav   - soft UI blip for text reveals / step unlocks
thud.wav  - low stamp hit for NOPE / MYTH
whoosh.wav - short airy sweep before a reveal
snap / creak / clank - ligament tear, strain and dumbbell (elbow shots)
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


def snap():
    """Ligament giving way: a hard crack with a short low tail."""
    t = np.arange(int(0.3 * SR)) / SR
    crack = rng.standard_normal(len(t)) * (np.exp(-t * 160) + 0.5 * np.exp(-np.abs(t - 0.022) * 260))
    tail = np.sin(2 * np.pi * (150 * np.exp(-t * 14) + 45) * t) * np.exp(-t * 18) * 0.6
    return norm(crack + tail, 0.8)


def creak():
    """Tissue under strain: a train of soft clicks that speeds up."""
    n = int(0.6 * SR)
    t = np.arange(n) / SR
    phase = np.cumsum(28 + 55 * (t / t[-1])) / SR
    clicks = np.exp(-(phase % 1.0) * 16) * np.sin(2 * np.pi * 420 * t)
    return norm(clicks * np.sin(np.pi * t / t[-1]) ** 0.7, 0.4)


def clank():
    """Iron plate: inharmonic partials with a fast decay."""
    t = np.arange(int(0.6 * SR)) / SR
    x = sum(a * np.sin(2 * np.pi * f * t) * np.exp(-t * d) for f, a, d in [(210, 1, 12), (547, 0.7, 10), (1130, 0.45, 14), (1890, 0.3, 20), (2710, 0.18, 28)])
    return norm(x * np.minimum(1, t / 0.001), 0.6)


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    for name, fn in [("pop", pop), ("thud", thud), ("whoosh", whoosh), ("snap", snap), ("creak", creak), ("clank", clank)]:
        sf.write(OUT / f"{name}.wav", fn(), SR)
        print("wrote", OUT / f"{name}.wav")
