import type { Beat } from '../episode/validate';
import type { Aligned } from './align';

export interface BeatFrame { beatId: string; from: number; duration: number }

export const MIN_SECONDS = 30;
/** Shorts aim for 51-60 s (research 2026-12-15); 1 s of slack for the voice. */
export const MAX_SECONDS = 61;
/** 'short' variant of the length test (Tim, 2026-12-20): 30-40 s, 1 s slack. */
export const SHORT_MAX_SECONDS = 41;

/** Frame ranges for each beat: a beat starts at its first word and runs until the next beat starts. */
export function beatFrames(aligned: Aligned[], beats: Beat[], totalSec: number, fps = 30): BeatFrame[] {
  const total = Math.round(totalSec * fps);
  const starts = beats.map((b, i) => {
    if (i === 0) return 0;
    const first = aligned.find((w) => w.beatId === b.id);
    return first ? Math.round(first.start * fps) : null;
  });
  for (let i = 1; i < starts.length; i++) if (starts[i] === null) starts[i] = starts[i - 1];
  return beats.map((b, i) => {
    const from = starts[i]!;
    const next = i + 1 < beats.length ? starts[i + 1]! : total;
    return { beatId: b.id, from, duration: Math.max(next - from, 1) };
  });
}

export function checkDuration(totalSec: number, maxSeconds: number = MAX_SECONDS): string | null {
  if (totalSec < MIN_SECONDS || totalSec > maxSeconds)
    return `voice runs ${totalSec.toFixed(1)} s (needs ${MIN_SECONDS}-${maxSeconds} s)`;
  return null;
}
