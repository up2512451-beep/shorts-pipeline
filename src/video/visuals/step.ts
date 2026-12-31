import type { At } from './kick';
import type { Cue } from './pitcher';
import type { XY } from './grip';
import type { Joints } from './figure';
import type { Pose } from './hang';
import type { P3 } from './wire';
import { joints } from './hang';
import marks from './stepMarks.json';

/**
 * Muscle soreness shots (31 Dec 2026). The leg on a step is pre-rendered in Blender (blender/motion/step_up.py) into <episode>/step/:
 * frame 0 = knee bent, STEPS - 1 = standing on the step. Played forwards it is the way up, backwards the way down.
 */
export const STEP_SHOTS = ['hook', 'study', 'ask', 'reveal', 'tug', 'fibers', 'peak', 'protect', 'final'] as const;
export type StepShot = (typeof STEP_SHOTS)[number];
export const STEPS = 30;
export interface StepMark { knee: XY; hip: XY; ball: XY; heel: XY; quad: XY[] }
export const STEP_MARKS = marks as unknown as StepMark[];

const c01 = (v: number) => Math.min(1, Math.max(0, v));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (v: number) => { const t = c01(v); return t * t * (3 - 2 * t); };
export const pickStep = (up: number) => Math.round(c01(up) * (STEPS - 1));

/** One leg's job in the step test, on a loop. `up` = height of the body (0-1), `work` = how hard this leg's thigh is lit. */
export function job(f: number, way: 'up' | 'down', period = 44): { up: number; work: number } {
  const p = (((f % period) + period) % period) / period, on = 0.62; // works for the first 62%, then resets unloaded
  const t = p < on ? ease(p / on) : 1 - ease((p - on) / (1 - on));
  return { up: way === 'up' ? t : 1 - t, work: p < on ? 1 : 0.25 };
}

/** Whole body going up a step with the near leg and coming down with the far one, t 0-1. Planted ankle and step height in body units. */
export const RISER = 110;
const THIGH = 230, SHIN = 231;
export function climb(t: number): { joints: Joints; hip: [number, number]; planted: 'L' | 'R'; up: number } {
  const p = ((t % 1) + 1) % 1, first = p < 0.5, up = first ? ease(p * 2) : 1 - ease(p * 2 - 1), planted = first ? 'L' : 'R';
  const hip: [number, number] = [mix(-78, -4, up), mix(-336, -455, up)];
  const free: [number, number] = [mix(-150, 0, up), mix(RISER, 0, up) - 46 * Math.sin(Math.PI * up)];
  const leg = (to: [number, number]) => {
    const dx = to[0] - hip[0], dy = to[1] - hip[1], d = Math.min(THIGH + SHIN - 0.5, Math.hypot(dx, dy)), deg = 180 / Math.PI;
    const h = Math.atan2(dx, dy) + Math.acos(c01((THIGH ** 2 + d ** 2 - SHIN ** 2) / (2 * THIGH * d)));
    return [h * deg, 180 - Math.acos(Math.max(-1, (THIGH ** 2 + SHIN ** 2 - d ** 2) / (2 * THIGH * SHIN))) * deg];
  };
  const [pl, fr] = [leg([0, 0]), leg(free)], [L, R] = first ? [pl, fr] : [fr, pl], sw = 16 * (1 - up);
  const pose: Pose = [mix(16, 3, up), L[0], L[1], R[0], R[1], first ? -sw : sw, 26, first ? sw : -sw, 26, 0];
  const j = joints(pose);
  for (const s of ['L', 'R']) j[`toe${s}`] = [j[`ankle${s}`][0] + 75, j[`ankle${s}`][1] + 4, j[`ankle${s}`][2]] as P3; // flat feet
  return { joints: j, hip, planted, up };
}

/** Soreness against hours after the workout: starts about 8 h, peaks about 48 h (Newham 1983). The shape between is drawn, not measured. */
export const START_H = 8, PEAK_H = 48;
export const soreness = (h: number) => (h <= START_H ? 0 : h <= PEAK_H ? ease((h - START_H) / (PEAK_H - START_H)) : 1 - 0.9 * ease((h - PEAK_H) / 60));

export function stepCues(shot: StepShot, d: number, at: At): Cue[] {
  switch (shot) {
    case 'hook': return [{ file: 'whoosh.wav', at: 8, volume: 0.45 }, { file: 'clank.wav', at: 20, volume: 0.65 }, { file: 'whoosh.wav', at: at('But', 50) - 2, volume: 0.45 }, { file: 'thud.wav', at: at("isn't", 84), volume: 0.75 }];
    case 'study': return [{ file: 'pop.wav', at: at('going', 98), volume: 0.45 }, { file: 'pop.wav', at: at('coming', 142), volume: 0.45 }];
    case 'ask': return [{ file: 'tick.wav', at: at('which', 54), volume: 0.5 }];
    case 'reveal': return [{ file: 'thud.wav', at: at('one', 16), volume: 0.8 }];
    case 'tug': return [{ file: 'creak.wav', at: at('loses', 54), volume: 0.5 }, { file: 'whoosh.wav', at: at('It', 95) - 3, volume: 0.35 }, { file: 'creak.wav', at: at('stretched', 134), volume: 0.5 }];
    case 'fibers': return [0, 1, 2, 3].map((k): Cue => ({ file: 'snap.wav', at: at('fewer', 7) + k * 5, volume: 0.35 })).concat([{ file: 'creak.wav', at: at('more', 68), volume: 0.5 }]);
    case 'peak': return [{ file: 'whoosh.wav', at: 4, volume: 0.35 }, { file: 'thud.wav', at: at('peaks', 51), volume: 0.6 }];
    case 'protect': return [{ file: 'clank.wav', at: 16, volume: 0.35 }, { file: 'whoosh.wav', at: at('protect', 56), volume: 0.45 }];
    case 'final': return [{ file: 'clank.wav', at: 18, volume: 0.35 }, { file: 'pop.wav', at: at('three', d - 10), volume: 0.45 }];
  }
}
