"""Generate the Kinetic Lab music bed: a quiet, original synth loop (no samples, so copyright-safe).

Am - F - C - G at 88 BPM, soft pad + muted pluck arpeggio + light sub pulse. Loops seamlessly (whole bars).
Run: voice/.venv/bin/python tools/make_music_bed.py
"""
import numpy as np, soundfile as sf
from pathlib import Path

SR, BPM, BARS_PER_CHORD, LOOPS = 48000, 88, 2, 2
beat = 60 / BPM
CHORDS = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]]  # Am F C G (MIDI)
hz = lambda m: 440 * 2 ** ((m - 69) / 12)


def tone(f, dur, kind="pad"):
    t = np.arange(int(dur * SR)) / SR
    if kind == "pad":
        w = sum(np.sin(2 * np.pi * f * d * t) for d in (0.997, 1.0, 1.003)) / 3
        env = np.minimum(1, t / 0.6) * np.minimum(1, (dur - t) / 0.6)
    elif kind == "pluck":
        w = np.sin(2 * np.pi * f * t) + 0.3 * np.sin(4 * np.pi * f * t)
        env = np.exp(-t * 9)
    else:  # sub
        w = np.sin(2 * np.pi * f * t)
        env = np.exp(-t * 5)
    return w * env


chord_len = BARS_PER_CHORD * 4 * beat
total = int(len(CHORDS) * LOOPS * chord_len * SR)
out = np.zeros(total)
pos = 0.0
for _ in range(LOOPS):
    for ch in CHORDS:
        s = int(pos * SR)
        for m in ch:
            p = tone(hz(m), chord_len, "pad") * 0.10
            out[s:s + len(p)] += p[: total - s]
        for k in range(int(chord_len / (beat / 2))):  # eighth-note arpeggio
            ks = s + int(k * beat / 2 * SR)
            n = tone(hz(ch[k % 3] + 12), beat * 0.9, "pluck") * 0.05
            out[ks:ks + len(n)] += n[: max(0, total - ks)]
        for k in range(int(chord_len / beat)):  # soft pulse on each beat
            ks = s + int(k * beat * SR)
            b = tone(hz(ch[0] - 24), beat * 0.8, "sub") * 0.12
            out[ks:ks + len(b)] += b[: max(0, total - ks)]
        pos += chord_len
out = out / np.max(np.abs(out)) * 0.5
Path("assets/audio").mkdir(parents=True, exist_ok=True)
sf.write("assets/audio/music-bed.wav", np.stack([out, out], 1).astype(np.float32), SR, subtype="PCM_16")
print(f"{total / SR:.1f} s")
