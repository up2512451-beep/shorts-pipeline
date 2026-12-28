/**
 * Numbers, sprint-acceleration poses and sound cues for the `dash` visual (the 40-yard dash).
 * Same units as figure.ts: a 6 ft 1 runner is ~940 px, so 1 inch is ~12.9 px.
 */
import type { P3 } from './wire';
import type { Joints } from './figure';
import type { Cue } from './pitcher';
import type { At } from './kick';
import { runJoints } from './reindeer';

export const DASH_SHOTS = ['hook', 'gap', 'guess', 'study', 'newton', 'lean', 'tip', 'time', 'final'] as const;
export type DashShot = (typeof DASH_SHOTS)[number];

export const PX_IN = 940 / 73;
/** Worthy's top speed in the 4.21 run was 24.41 mph; 0.02 s of that is the distance from 4.19. */
export const GAP_IN = 0.02 * 24.41 * 17.6;
export const BALL_IN = 11;
/** Seconds on the ground: first step out of the start, and at top speed. */
export const CONTACT = { first: 0.2, top: 0.1 };

const rad = (d: number) => (d * Math.PI) / 180;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** Push direction above horizontal. `rise` 0 = first step (half the push is forward), 1 = top speed (nearly all of it is up). */
export const pushAngle = (rise: number) => mix(60, 86, rise);
export const forwardShare = (rise: number) => Math.cos(rad(pushAngle(rise)));

/** Sprint cycle during acceleration: `rise` 0 = leaning out of the start, 1 = upright at top speed. */
export function dashJoints(phase: number, rise: number): Joints {
  const j = runJoints(phase, mix(44, 8, rise)), back = rad(mix(21, 0, rise)), c = Math.cos(back), s = Math.sin(back), out: Joints = { ...j };
  // the legs work further behind the hips while the body leans
  for (const k of ['kneeL', 'ankleL', 'toeL', 'kneeR', 'ankleR', 'toeR']) { const [x, y, z] = j[k]; out[k] = [x * c - y * s, x * s + y * c, z] as P3; }
  // arms: bent about 90 degrees, hand from beside the hip to chin height, opposite to the leg on that side
  for (const [n, off] of [['L', 0], ['R', 0.5]] as const) {
    const w = Math.cos(2 * Math.PI * (phase - off - 0.72)), up = 2 - 44 * w, fore = up + mix(98, 82, (w + 1) / 2);
    const at = (p: P3, deg: number, l: number): P3 => [p[0] + Math.sin(rad(deg)) * l, p[1] + Math.cos(rad(deg)) * l, p[2]];
    // arm hangs from the outside of the chest, a little below the neck line, so the neck shows from the side
    const sh = j[`shoulder${n}`], drop = 0.14; out[`shoulder${n}`] = [sh[0] + (j.pelvis[0] - j.neck[0]) * drop, sh[1] + (j.pelvis[1] - j.neck[1]) * drop, sh[2]];
    out[`elbow${n}`] = at(out[`shoulder${n}`], up, 175); out[`wrist${n}`] = at(out[`elbow${n}`], fore, 137);
  }
  return out;
}

/** Which foot is on the ground, and how far through the contact it is (0-1). Null in flight. */
export function stance(phase: number): { side: 'L' | 'R'; t: number } | null {
  const p = ((phase % 1) + 1) % 1;
  if (p < 0.24) return { side: 'L', t: p / 0.24 };
  if (p >= 0.5 && p < 0.74) return { side: 'R', t: (p - 0.5) / 0.24 };
  return null;
}

export function dashCues(shot: DashShot, d: number, at: At): Cue[] {
  switch (shot) {
    case 'hook': return [{ file: 'whoosh.wav', at: 1, volume: 0.5 }, { file: 'thud.wav', at: at('4.2', 37), volume: 0.75 }];
    case 'gap': return [{ file: 'tick.wav', at: at('4.21', 64), volume: 0.4 }, { file: 'whoosh.wav', at: at('short', 115) - 4, volume: 0.5 }, { file: 'thud.wav', at: at('football', d - 18) + 3, volume: 0.6 }];
    case 'guess': return [{ file: 'creak.wav', at: at('stronger', 30), volume: 0.4 }];
    case 'study': return [{ file: 'whoosh.wav', at: at('how', 114) - 3, volume: 0.45 }, { file: 'thud.wav', at: at('angle', d - 30), volume: 0.6 }];
    case 'newton': return [{ file: 'thud.wav', at: at('back', 48), volume: 0.6 }, { file: 'whoosh.wav', at: at('forward', 80) - 2, volume: 0.6 }];
    case 'lean': return [{ file: 'whoosh.wav', at: 2, volume: 0.35 }, { file: 'pop.wav', at: at('half', 66), volume: 0.5 }];
    case 'tip': return [{ file: 'whoosh.wav', at: 8, volume: 0.4 }, { file: 'tick.wav', at: at('upward', 70), volume: 0.5 }];
    case 'time': return [{ file: 'thud.wav', at: at('two', 54), volume: 0.6 }, { file: 'whoosh.wav', at: at('about', 117) - 3, volume: 0.35 }, { file: 'thud.wav', at: at('half', 126), volume: 0.7 }];
    case 'final': return [{ file: 'whoosh.wav', at: at("it'll", 114) - 2, volume: 0.6 }];
  }
}
