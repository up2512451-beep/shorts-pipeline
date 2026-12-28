"""Shorten the long pauses in a phone recording, keeping chosen ones at full length, and level the voice.

Usage: python voice/tighten.py in.m4a out.wav [--max 0.45] [--keep 27.0 ...] [--start 1.7]
`--keep T` leaves the pause that contains second T of the original recording untouched (a pause the speaker wants).
"""
import argparse, subprocess
from pathlib import Path

import numpy as np
import soundfile as sf

SR = 48000
WIN = 480  # 10 ms
FADE = 240  # 5 ms at each join, so cuts never click


def pauses(x: np.ndarray, floor_db: float = -42.0, min_len: float = 0.25) -> list[tuple[int, int]]:
    """Quiet stretches as (start, end) samples."""
    n = len(x) // WIN
    db = 20 * np.log10(np.sqrt((x[: n * WIN].reshape(n, WIN) ** 2).mean(1)) + 1e-9)
    out, start = [], None
    for i, quiet in enumerate([*(db < floor_db), False]):
        if quiet and start is None:
            start = i
        elif not quiet and start is not None:
            if (i - start) * WIN / SR >= min_len:
                out.append((start * WIN, i * WIN))
            start = None
    return out


def tighten(x: np.ndarray, max_pause: float, keep: list[float] = []) -> np.ndarray:
    """Cut the middle out of every pause longer than `max_pause` seconds, except the kept ones."""
    room = int(max_pause * SR)
    parts, pos = [], 0
    for a, b in pauses(x):
        if b - a <= room or any(a <= k * SR <= b for k in keep):
            continue
        cut_a, cut_b = a + int(room * 0.55), b - (room - int(room * 0.55))  # more air after a word than before the next
        parts.append(x[pos:cut_a])
        pos = cut_b
    parts.append(x[pos:])
    ramp = np.linspace(0, 1, FADE, dtype=np.float32)
    for i, p in enumerate(parts):
        p = p.copy()
        if i:
            p[:FADE] *= ramp
        if i + 1 < len(parts):
            p[-FADE:] *= ramp[::-1]
        parts[i] = p
    return np.concatenate(parts)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("src", type=Path)
    ap.add_argument("out", type=Path)
    ap.add_argument("--max", type=float, default=0.45)
    ap.add_argument("--keep", type=float, nargs="*", default=[])
    ap.add_argument("--start", type=float, default=0.0, help="drop everything before this second (a breath or a false start)")
    a = ap.parse_args()
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(a.src), "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"], check=True, capture_output=True).stdout
    x = np.frombuffer(raw, np.float32)[int(a.start * SR):]
    y = tighten(x, a.max, [k - a.start for k in a.keep])
    tmp = a.out.with_suffix(".tmp.wav")
    sf.write(str(tmp), y, SR, subtype="FLOAT")
    # rumble out, gentle levelling so quiet words sit with loud ones; -18 LUFS keeps the music bed about 20 dB under
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(tmp), "-af",
                    "highpass=f=80,acompressor=threshold=-24dB:ratio=2.5:attack=8:release=140,loudnorm=I=-18:TP=-2:LRA=7", "-ar", str(SR),
                    "-c:a", "pcm_s16le", str(a.out)], check=True)
    tmp.unlink()
    print(f"{len(raw) / 4 / SR:.1f} s -> {len(y) / SR:.1f} s")


if __name__ == "__main__":
    main()
