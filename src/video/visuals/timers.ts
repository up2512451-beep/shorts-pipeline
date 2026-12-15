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

/** A round dial maximum with at least 10% headroom above the value. */
export function niceMax(value: number): number {
  const steps = [10, 20, 30, 40, 50, 60, 80, 100, 120, 150, 200, 250, 300, 400, 500, 1000];
  return steps.find((m) => m >= value * 1.1) ?? Math.ceil((value * 1.1) / 1000) * 1000;
}

/** Needle position (0-1 of the dial): swings up over 0.8 s with a small overshoot, then rests on `target`. */
export function gaugeFraction(localFrame: number, fps: number, target: number, seconds = 0.8): number {
  const t = Math.min(1, Math.max(0, localFrame / (fps * seconds)));
  if (t <= 0) return 0;
  if (t >= 1) return target;
  const c1 = 1.2, c3 = c1 + 1;
  return target * (1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2));
}

export interface ImpactState { approach: number; flash: number; shake: number; contactFrame: number }

/** Two bodies speed up into each other, stop dead at contact, then a flash and a short shake. */
export function impactState(localFrame: number, fps: number, durationFrames: number): ImpactState {
  const contactFrame = Math.max(8, Math.min(Math.round(1.2 * fps), Math.round(0.35 * durationFrames)));
  const t = Math.min(1, Math.max(0, localFrame / contactFrame));
  const since = localFrame - contactFrame;
  const flash = since >= 0 && since < 12 ? 1 - since / 12 : 0;
  const shake = since > 0 && since < 8 ? 16 * (1 - since / 8) * Math.sin(since * 2.7) : 0;
  return { approach: t * t, flash, shake, contactFrame };
}

/** Stopwatch readout: as many decimals as the target time has, at least one (7 -> "7.0", 4.44 -> "4.44"). */
export function clockDigits(elapsed: number, seconds: number): string {
  return elapsed.toFixed(Math.max(1, decimalsOf(seconds)));
}

/** Counter readout: explicit decimals win (5.10 is stored as 5.1 in JSON), else the decimals of the target. */
export function counterText(current: number, value: number, decimals?: number): string {
  return current.toFixed(decimals ?? decimalsOf(value));
}
