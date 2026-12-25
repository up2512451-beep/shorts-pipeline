"""Christmas audio, all original synths and an original tune (no samples, no existing melody), so copyright-safe.

xmas-bed.wav - music-box melody over a warm C - Am - F - G pad with sleigh bells on the beat; loops on whole bars
bells.wav    - one short sleigh-bell shake
Run: voice/.venv/bin/python tools/make_xmas_audio.py
"""
import numpy as np, soundfile as sf
from pathlib import Path

SR, BPM = 48000, 108
OUT = Path(__file__).resolve().parent.parent / "assets" / "audio"
rng = np.random.default_rng(25)
beat = 60 / BPM
hz = lambda m: 440 * 2 ** ((m - 69) / 12)


def jingle(dur=0.22, decay=22):
    t = np.arange(int(dur * SR)) / SR
    x = sum(np.sin(2 * np.pi * f * t + rng.uniform(0, 6)) * rng.uniform(0.4, 1) for f in rng.uniform(5200, 11500, 14))
    return x / np.max(np.abs(x)) * np.exp(-t * decay) * np.minimum(1, t / 0.002)


def box(m, dur=1.1):
    t = np.arange(int(dur * SR)) / SR
    f = hz(m)
    return (np.sin(2 * np.pi * f * t) + 0.35 * np.sin(2 * np.pi * 3 * f * t) * np.exp(-t * 9) + 0.15 * np.sin(2 * np.pi * 5.4 * f * t) * np.exp(-t * 18)) * np.exp(-t * 4.5) * np.minimum(1, t / 0.002)


def pad(m, dur):
    t = np.arange(int(dur * SR)) / SR
    return sum(np.sin(2 * np.pi * hz(m) * d * t) for d in (0.997, 1, 1.003)) / 3 * np.minimum(1, t / 0.4) * np.minimum(1, (dur - t) / 0.4)


CHORDS = [[48, 64, 67], [45, 60, 64], [41, 57, 60], [43, 59, 62]] * 2
# one bar per chord, eighth notes (None = rest)
TUNE = [[79, None, 84, 83, 79, None, 76, None], [81, None, 76, 77, 76, None, 72, None], [77, None, 81, 84, 81, None, 77, 76], [74, None, 79, None, 83, None, None, None],
        [84, None, 79, 76, 79, None, 84, None], [81, None, 84, 88, 84, None, 81, None], [77, 81, 84, None, 81, 77, 76, 77], [79, None, 83, 86, 79, None, None, None]]
n = int(len(CHORDS) * 4 * beat * SR)
out = np.zeros(n)


def put(x, sec, g):
    i = (int(sec * SR) + np.arange(len(x))) % n  # tails wrap, so the loop is seamless
    np.add.at(out, i, x * g)


for b, (ch, tune) in enumerate(zip(CHORDS, TUNE)):
    t0 = b * 4 * beat
    for m in ch:
        put(pad(m, 4 * beat), t0, 0.09)
    for k, m in enumerate(tune):
        if m:
            put(box(m), t0 + k * beat / 2, 0.17)
    for k in range(8):
        put(jingle(), t0 + k * beat / 2, 0.07 if k % 2 == 0 else 0.035)
out = out / np.max(np.abs(out)) * 0.5
sf.write(OUT / "xmas-bed.wav", np.stack([out, out], 1).astype(np.float32), SR, subtype="PCM_16")

s = np.zeros(int(0.6 * SR))
for at, g in [(0, 1), (0.11, 0.55), (0.2, 0.8), (0.33, 0.45)]:
    x = jingle(0.26, 16) * g
    s[int(at * SR): int(at * SR) + len(x)] += x
sf.write(OUT / "bells.wav", (s / np.max(np.abs(s)) * 0.6).astype(np.float32), SR, subtype="PCM_16")
print(f"bed {n / SR:.1f} s")
