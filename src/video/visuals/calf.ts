import type { At } from './kick';
import type { Cue } from './pitcher';
import marks from './calfMarks.json';

/**
 * Calf raise shots (28 Dec 2026). The leg itself is pre-rendered in Blender (blender/motion/calf_raise.py) as frame sets
 * in <episode>/calf/; calfMarks.json holds where the joints and the big calf muscle land in each frame (1080x1920 px).
 */
export const CALF_SHOTS = ['hook', 'study', 'ask', 'above', 'slack', 'still', 'under', 'result', 'final'] as const;
export type CalfShot = (typeof CALF_SHOTS)[number];
export type XY = [number, number];
/** knee joint, heel, ball of the foot, top of the outer big calf muscle, top of the inner one, top of the deep one */
export interface Marks { knee: XY; heel: XY; ball: XY; outer: XY; inner: XY; deep: XY }
export const MARKS = marks as unknown as Record<'sit' | 'stand' | 'bend' | 'above' | 'back', Marks[]>;

/** Growth after 12 weeks, percent of muscle volume (Kinoshita 2023, MRI, 14 untrained adults). */
export const GROWTH = { outer: { stand: 12.4, sit: 1.7 }, deep: { stand: 2.1, sit: 2.9 } };
export const REPS = MARKS.sit.length, BENDS = MARKS.bend.length, RISES = MARKS.above.length;

export const clamp = (v: number) => Math.min(1, Math.max(0, v));
export const ease = (v: number) => { const c = clamp(v); return c * c * (3 - 2 * c); };
/** Heel height 0-1 for a steady rep: `half` frames up, `half` down. */
export const rep = (f: number, half = 24) => (1 - Math.cos((Math.PI * f) / half)) / 2;
export const pick = (t: number, n: number) => Math.round(clamp(t) * (n - 1));

/** A rope of fixed length hung between two points: how far its middle sags (px). Zero when it is taut. */
export function sag(a: XY, b: XY, length: number): number {
  const chord = Math.hypot(a[0] - b[0], a[1] - b[1]);
  return length <= chord ? 0 : chord * Math.sqrt((3 / 8) * (length / chord - 1)); // shallow parabola
}
/** The big muscle's rope is as long as the straight leg needs, with the heel at the bottom. */
export const ROPE = Math.hypot(MARKS.bend[0].outer[0] - MARKS.bend[0].heel[0], MARKS.bend[0].outer[1] - MARKS.bend[0].heel[1]);

export function calfCues(shot: CalfShot, d: number, at: At): Cue[] {
  switch (shot) {
    case 'hook': return [{ file: 'clank.wav', at: 1, volume: 0.35 }, { file: 'thud.wav', at: at('barely', 36), volume: 0.75 }];
    case 'study': return [{ file: 'pop.wav', at: at('standing', 66), volume: 0.45 }, { file: 'pop.wav', at: at('sitting', 104), volume: 0.45 }, { file: 'tick.wav', at: at('twelve', 126), volume: 0.4 }];
    case 'ask': return [{ file: 'whoosh.wav', at: at('why', 60) - 6, volume: 0.4 }, { file: 'thud.wav', at: at('win', 100), volume: 0.6 }];
    case 'above': return [{ file: 'whoosh.wav', at: at('up', 43) - 4, volume: 0.4 }, { file: 'snap.wav', at: at('above', 121), volume: 0.5 }];
    case 'slack': return [{ file: 'creak.wav', at: at('bends', 40) - 8, volume: 0.4 }, { file: 'whoosh.wav', at: at('slack', 79) - 5, volume: 0.45 }];
    case 'still': return [{ file: 'clank.wav', at: at('up', 45), volume: 0.35 }];
    case 'under': return [{ file: 'whoosh.wav', at: at('hiding', 43) - 4, volume: 0.45 }, { file: 'pop.wav', at: at('below', 96), volume: 0.45 }, { file: 'pop.wav', at: at('same', 192), volume: 0.45 }];
    case 'result': return [{ file: 'whoosh.wav', at: at('twelve', 71) - 10, volume: 0.4 }, { file: 'thud.wav', at: at('twelve', 71) + 6, volume: 0.7 }, { file: 'tick.wav', at: at('less', 112), volume: 0.5 }];
    case 'final': return [{ file: 'snap.wav', at: at('straighten', 52) + 8, volume: 0.55 }];
  }
}
