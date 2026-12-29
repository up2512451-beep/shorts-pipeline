import type { At } from './kick';
import type { Cue } from './pitcher';
import marks from './gripMarks.json';

/**
 * Bent-wrist grip shots (29 Dec 2026). Hand and forearm are pre-rendered in Blender (blender/motion/grip.py) as frame sets in
 * <episode>/grip/; gripMarks.json holds where the joints, the bar and the muscle belly land in each frame (1080x1920 px).
 */
export const GRIP_SHOTS = ['hook', 'try', 'empty', 'follow', 'forearm', 'short', 'limit', 'study', 'final'] as const;
export type GripShot = (typeof GRIP_SHOTS)[number];
export type XY = [number, number];
export interface Marks { wrist: XY; knuckle: XY; pip: XY; dip: XY; tip: XY; belly: XY; elbow: XY; thumb: XY; palm: XY; bar: XY; bellyTop: XY; bellyLow: XY }
export type SetName = 'bar' | 'drop' | 'curl' | 'bent' | 'close' | 'fist' | 'near' | 'front';
export const MARKS = marks as unknown as Record<SetName, Marks[]>;

/** Straight-wrist grip divided by bent-wrist grip, left and right hand (Bhuanantanondh 2018, 20 adults, maximal effort). */
export const RATIO = [1.93, 1.85];
/** Bent-wrist grip as a percent of straight-wrist grip, averaged over both hands. */
export const BENT_PERCENT = Math.round((RATIO.reduce((s, r) => s + 100 / r, 0)) / RATIO.length);

export const clamp = (v: number) => Math.min(1, Math.max(0, v));
export const ease = (v: number) => { const c = clamp(v); return c * c * (3 - 2 * c); };
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const mixP = (a: XY, b: XY, t: number): XY => [mix(a[0], b[0], t), mix(a[1], b[1], t)];
/** Frame number of a set for progress t (0-1). */
export const pick = (set: SetName, t: number) => Math.round(clamp(t) * (MARKS[set].length - 1));
/** Smooth 0-1-0 squeeze, `half` frames each way. */
export const pump = (f: number, half = 18) => (1 - Math.cos((Math.PI * f) / half)) / 2;

/** Hook: the bar rolls off the opening fingers, then falls. Returns its place and how far it has dropped. */
export function barFall(t: number, from: XY, tip: XY): XY {
  const roll = 9;
  if (t <= 0) return from;
  if (t < roll) return mixP(from, [tip[0] + 5, tip[1] - 40], ease(t / roll));
  return [tip[0] + 5 + (t - roll) * 1.5, tip[1] - 40 + 7 * (t - roll) ** 2];
}

export function gripCues(shot: GripShot, d: number, at: At): Cue[] {
  switch (shot) {
    case 'hook': return [{ file: 'creak.wav', at: 2, volume: 0.45 }, { file: 'whoosh.wav', at: at('half', 53) + 2, volume: 0.4 }, { file: 'clank.wav', at: at('half', 53) + 18, volume: 0.7 }];
    case 'try': return [{ file: 'whoosh.wav', at: at('curl', 18) - 4, volume: 0.35 }, { file: 'creak.wav', at: at('squeeze', 48), volume: 0.4 }, { file: 'pop.wav', at: at('weaker', 115), volume: 0.45 }];
    case 'empty': return [{ file: 'pop.wav', at: at('bone', 58), volume: 0.45 }, { file: 'pop.wav', at: at('tendon', 83), volume: 0.45 }, { file: 'thud.wav', at: at('no', 115), volume: 0.6 }];
    case 'follow': return [{ file: 'snap.wav', at: at('fist', 37), volume: 0.35 }, { file: 'whoosh.wav', at: at('follow', 52), volume: 0.4 }];
    case 'forearm': return [{ file: 'whoosh.wav', at: at('but', 36), volume: 0.45 }, { file: 'thud.wav', at: at('here', 79), volume: 0.6 }, { file: 'snap.wav', at: at('puppet', 145), volume: 0.35 }];
    case 'short': return [{ file: 'creak.wav', at: at('getting', 52), volume: 0.35 }, { file: 'whoosh.wav', at: at('curls', 102) - 5, volume: 0.4 }, { file: 'thud.wav', at: at('already', 126), volume: 0.5 }];
    case 'limit': return [{ file: 'creak.wav', at: 4, volume: 0.45 }];
    case 'study': return [{ file: 'tick.wav', at: at('twenty', 32), volume: 0.4 }, { file: 'whoosh.wav', at: at('cut', 82), volume: 0.4 }, { file: 'thud.wav', at: at('half', 118), volume: 0.65 }];
    case 'final': return [{ file: 'whoosh.wav', at: at('keep', 48), volume: 0.35 }, { file: 'snap.wav', at: at('straight', 71) + 4, volume: 0.5 }];
  }
}
