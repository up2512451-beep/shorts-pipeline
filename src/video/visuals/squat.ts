import type { At } from './kick';
import type { Cue } from './pitcher';
import type { XY } from './grip';
import type { Joints } from './figure';
import type { P3 } from './wire';
import { blend, joints, type Pose } from './hang';
import marks from './squatMarks.json';

/**
 * Squat, hip hinge, seated leg curl and hip thrust shots (2 Jan 2027). The leg is pre-rendered in Blender (blender/motion/squat.py)
 * into <episode>/squat/ as square frames, so they can be reused in a 16:9 video.
 */
export const SQUAT_SHOTS = ['hook', 'study', 'path', 'pull', 'cancel', 'one', 'curl', 'payoff', 'follow'] as const;
export type SquatShot = (typeof SQUAT_SHOTS)[number];
export type Move = 'squat' | 'hinge' | 'curl';
/** Pixel positions in the 1600 px frame. `ham` runs from the sit bone to below the knee; `len` = modelled hamstring length against standing (show, never quote). */
export interface SquatMark { hip: XY; knee: XY; heel: XY; ball: XY; ham: XY[]; out: XY[]; len: number }
export const SQUAT_MARKS = marks as unknown as Record<Move, SquatMark[]>;

const c01 = (v: number) => Math.min(1, Math.max(0, v));
export const pick = (m: Move, t: number) => Math.round(c01(t) * (SQUAT_MARKS[m].length - 1));
export const markAt = (m: Move, t: number) => SQUAT_MARKS[m][pick(m, t)];
/** 0 at the top, 1 at the bottom, looping with a quick drop and a slower rise; starts moving at once. */
export function rep(f: number, period = 48): number {
  const p = (((f % period) + period) % period) / period, e = (v: number) => v * v * (3 - 2 * v);
  return p < 0.42 ? e(p / 0.42) : p < 0.5 ? 1 : 1 - e((p - 0.5) / 0.5);
}

// [lean, near hip, near knee, far hip, far knee, near shoulder, near elbow, far shoulder, far elbow, ankles]
const UP: Pose = [3, 3, 4, 3, 4, -28, 172, -28, 172, -1];
const DOWN: Pose = [38, 78, 108, 78, 108, -2, 168, -2, 168, -30];
/** Side-on body in a barbell squat, 0 standing to 1 deep. */
export const squatBody = (t: number): Joints => joints(blend(UP, DOWN, c01(t)));

/** Hip thrust: upper back on a bench, feet flat; t 0 = hips low, 1 = hips level. All in body units, feet at (0, 0). */
const THIGH = 230, SHIN = 231, BACK = 232;
export const BENCH: [number, number] = [-470, -262];
export function thrustBody(t: number): { joints: Joints; hip: [number, number] } {
  const a = ((1 - c01(t)) * 34 * Math.PI) / 180, hip: [number, number] = [BENCH[0] + BACK * Math.cos(a), BENCH[1] + BACK * Math.sin(a)];
  const dx = -hip[0], dy = -hip[1], d = Math.min(THIGH + SHIN - 1, Math.hypot(dx, dy)), deg = 180 / Math.PI;
  const h = Math.atan2(dx, dy) * deg + Math.acos((THIGH ** 2 + d ** 2 - SHIN ** 2) / (2 * THIGH * d)) * deg;
  const k = 180 - Math.acos((THIGH ** 2 + SHIN ** 2 - d ** 2) / (2 * THIGH * SHIN)) * deg;
  const lean = -(90 - a * deg);
  const j = joints([lean, h, k, h, k, 62, 30, 62, 30, 0]);
  for (const s of ['L', 'R']) j[`toe${s}`] = [j[`ankle${s}`][0] + 75, j[`ankle${s}`][1] + 4, j[`ankle${s}`][2]] as P3;
  return { joints: j, hip };
}

export function squatCues(shot: SquatShot, d: number, at: At): Cue[] {
  switch (shot) {
    case 'hook': return [{ file: 'clank.wav', at: 14, volume: 0.5 }, { file: 'whoosh.wav', at: at('hamstrings', 30) - 6, volume: 0.45 }, { file: 'thud.wav', at: at('deep', 64), volume: 0.7 }];
    case 'study': return [{ file: 'pop.wav', at: at('glutes', 50), volume: 0.45 }, { file: 'pop.wav', at: at('quads', 74), volume: 0.45 }, { file: 'tick.wav', at: at('hamstrings', 112), volume: 0.5 }];
    case 'path': return [{ file: 'pop.wav', at: at('sit', 62), volume: 0.45 }, { file: 'whoosh.wav', at: at('hooks', 84), volume: 0.35 }, { file: 'pop.wav', at: at('below', 98), volume: 0.5 }];
    case 'pull': return [{ file: 'creak.wav', at: at('stretches', 36), volume: 0.45 }, { file: 'whoosh.wav', at: at('loose', 104) - 4, volume: 0.4 }];
    case 'cancel': return [{ file: 'thud.wav', at: at('cancel', 28), volume: 0.75 }];
    case 'one': return [{ file: 'creak.wav', at: at('one', 40), volume: 0.45 }];
    case 'curl': return [{ file: 'whoosh.wav', at: at('curl', 18), volume: 0.35 }, { file: 'thud.wav', at: at('fourteen', 110), volume: 0.7 }];
    case 'payoff': return [{ file: 'pop.wav', at: at('quads', 24), volume: 0.4 }, { file: 'whoosh.wav', at: at('Curl', 44) - 4, volume: 0.4 }];
    case 'follow': return [{ file: 'pop.wav', at: 2, volume: 0.4 }, { file: 'clank.wav', at: at('thrusts', 56), volume: 0.45 }];
  }
}
