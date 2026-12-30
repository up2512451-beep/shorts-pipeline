import type { At } from './kick';
import type { Cue } from './pitcher';
import type { XY } from './grip';
import type { Pose } from './hang';
import marks from './absMarks.json';

/**
 * Six-pack shots (30 Dec 2026). The torso is pre-rendered in Blender (blender/motion/abs.py) as frame sets in <episode>/abs/;
 * absMarks.json holds where each block and tendon cord lands (1080x1920 px). Keys: r/l = the body's right/left, 0 = top.
 */
export const ABS_SHOTS = ['hook', 'ask', 'strap', 'bands', 'count', 'womb', 'train', 'trial', 'final'] as const;
export type AbsShot = (typeof ABS_SHOTS)[number];
export const SETS = { six: 16, four: 8, eight: 8, tape: 1, grow: 12, turn: 12 } as const;
export type AbsSet = keyof typeof SETS;
export interface AbsMarks { blocks: Record<string, XY>; cords: Record<string, XY[]> }
export const ABS_MARKS = marks as unknown as Record<AbsSet, AbsMarks[]>;

/** Anson & McVay, 162 muscles from 81 bodies: percent with three and with four cords (via PMC6173272). */
export const SHARE = { three: 58, four: 35 };
/** Front ab muscle thickness in mm, before and after 10 weeks, upper / middle / lower (PMC6226075, table 3). */
export const ROLL = [[14.0, 16.1], [15.2, 17.1], [14.9, 17.6]], PLANK = [[15.0, 14.9], [17.1, 16.4], [16.7, 16.3]];
export const gain = (rows: number[][]) => rows.reduce((s, [a, b]) => s + b - a, 0) / rows.length;

export const pickAbs = (set: AbsSet, t: number) => Math.round(Math.min(1, Math.max(0, t)) * (SETS[set] - 1));

const rad = (d: number) => (d * Math.PI) / 180, deg = (r: number) => (r * 180) / Math.PI;
export const WHEEL = 42;
/** Kneeling rollout, t 0 (hands under the shoulders) to 1 (stretched out). The hands stay on the wheel's axle. */
export function rollPose(t: number): Pose {
  const thigh = 8 + 44 * t, lean = 74 + 18 * t;
  const shoulder = 230 * Math.cos(rad(thigh)) + 270 * 0.95 * Math.cos(rad(lean)) + 20;
  const arm = deg(Math.acos(Math.min(1, Math.max(0, (shoulder - WHEEL) / 312))));
  return [lean, -thigh, 90 - thigh, -thigh - 3, 87 - thigh, arm, 0, arm - 3, 0, -80];
}
export const PLANK_POSE: Pose = [80, -80, 0, -82, 0, 4, 84, 0, 88, 8];

export function absCues(shot: AbsShot, d: number, at: At): Cue[] {
  switch (shot) {
    case 'hook': return [{ file: 'whoosh.wav', at: 1, volume: 0.35 }, { file: 'pop.wav', at: at('eight-pack', 63), volume: 0.5 }, { file: 'thud.wav', at: at('that', 84), volume: 0.65 }];
    case 'ask': return [{ file: 'pop.wav', at: at('four', 45), volume: 0.45 }, { file: 'pop.wav', at: at('eight', 70), volume: 0.5 }];
    case 'strap': return [{ file: 'whoosh.wav', at: 2, volume: 0.4 }, { file: 'thud.wav', at: at('no', 80), volume: 0.45 }];
    case 'bands': return [0, 1, 2].map((k): Cue => ({ file: 'snap.wav', at: at('cords', 9) + 4 + k * 12, volume: 0.4 })).concat([{ file: 'creak.wav', at: at('flex', 72), volume: 0.45 }, { file: 'whoosh.wav', at: at('bulges', 108) - 6, volume: 0.35 }]);
    case 'count': return [{ file: 'pop.wav', at: 2, volume: 0.4 }, { file: 'snap.wav', at: at('four', 45), volume: 0.5 }];
    case 'womb': return [{ file: 'whoosh.wav', at: 2, volume: 0.35 }, { file: 'pop.wav', at: at('womb', 57), volume: 0.4 }];
    case 'train': return [{ file: 'thud.wav', at: at('change', 36), volume: 0.45 }, { file: 'creak.wav', at: at('thick', 60), volume: 0.45 }];
    case 'trial': return [{ file: 'whoosh.wav', at: 12, volume: 0.35 }, { file: 'pop.wav', at: at('thicker', 75), volume: 0.5 }, { file: 'thud.wav', at: at("didn't", 108), volume: 0.5 }];
    case 'final': return [{ file: 'whoosh.wav', at: at('build', 63) - 4, volume: 0.4 }];
  }
}
