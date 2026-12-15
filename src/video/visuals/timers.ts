/** Pure timing for the animated clock and counter visuals. */

export interface ClockState { elapsed: number; handDeg: number; dialSeconds: number; done: boolean; stopFrame: number }

/**
 * A stopwatch that runs in real time up to `seconds`. If the beat is too short
 * for real time, it speeds up so it lands on the target by 80% of the beat.
 */
export function clockState(localFrame: number, fps: number, seconds: number, durationFrames: number): ClockState {
  const dialSeconds = seconds <= 10 ? 10 : 60;
  const finishBy = Math.max(1, Math.floor(durationFrames * 0.8));
  const rate = Math.max(1 / fps, seconds / finishBy); // seconds shown per frame
  const elapsed = Math.min(seconds, Math.max(0, localFrame) * rate);
  return { elapsed, handDeg: (elapsed / dialSeconds) * 360, dialSeconds, done: elapsed >= seconds, stopFrame: Math.ceil(seconds / rate - 1e-9) };
}

/** Count from 0 to `value` over ~1.2 s with an ease-out, then hold. */
export function counterValue(localFrame: number, fps: number, value: number, seconds = 1.2): number {
  const t = Math.min(1, Math.max(0, localFrame / (fps * seconds)));
  if (t >= 1) return value;
  return value * (1 - Math.pow(1 - t, 3));
}

/** How many decimals the script wrote for a number (4.21 -> 2, 1600 -> 0). */
export function decimalsOf(v: number): number {
  const s = String(v);
  const i = s.indexOf('.');
  return i < 0 ? 0 : s.length - i - 1;
}
