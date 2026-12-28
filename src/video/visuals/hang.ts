/**
 * Numbers, poses and sound cues for the `hang` visual (basketball hang time).
 * The body is always placed by its centre of mass, which follows a true parabola; the flatter head path when the
 * knees tuck is therefore a result of the model, not drawn in. 1 inch = 940 / 78 px (a 6 ft 6 player).
 */
import type { P3 } from './wire';
import type { Joints } from './figure';
import type { Cue } from './pitcher';
import type { At } from './kick';

export const HANG_SHOTS = ['hook', 'clock', 'same', 'arc', 'tuck', 'study', 'final'] as const;
export type HangShot = (typeof HANG_SHOTS)[number];

export const IN = 940 / 78;
export const AIR_S = 0.92;
/** Rise of the centre of mass for that airtime: g t^2 / 8. */
export const RISE = ((386 * AIR_S ** 2) / 8) * IN;
export const RIM_Y = -120 * IN;
/** Free-throw line, 15 ft from the backboard, which stands 15 in behind the middle of the rim. */
export const LINE_X = -(180 - 15) * IN;
/** Share of the flight spent above half the rise. */
export const TOP_SHARE = Math.SQRT1_2;
/** Gupta 2015: seconds the head stayed level, knees tucked minus knees straight, players 1-3. */
export const STUDY_GAIN = [0.27 - 0.17, 0.3 - 0.3, 0.28 - 0.2];

const rad = (d: number) => (d * Math.PI) / 180;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (t: number) => { const c = Math.min(1, Math.max(0, t)); return c * c * (3 - 2 * c); };

/** [lean, near hip, near knee, far hip, far knee, near shoulder, near elbow, far shoulder, far elbow, ankles]. Degrees from straight down, + forward. */
export type Pose = [number, number, number, number, number, number, number, number, number, number];
const TAKEOFF: Pose = [4, 82, 105, -14, 8, 70, 85, 40, 75, 35];
const TUCK: Pose = [10, 72, 112, 34, 108, 158, 14, 62, 50, 30];
const DUNK: Pose = [16, 48, 92, 20, 82, 114, 4, 50, 60, 30];
const LAND: Pose = [12, 28, 42, 14, 40, 75, 35, 40, 50, -5];
export const REACH: Pose = [2, 4, 6, 0, 6, 62, 48, 44, 50, 40];
export const TUCKED: Pose = [6, 80, 118, 72, 118, 62, 48, 44, 50, 25];
export const CROUCH: Pose = [30, 58, 88, 56, 86, -30, 15, -36, 15, -20];

export const blend = (a: Pose, b: Pose, t: number): Pose => a.map((v, i) => mix(v, b[i], t)) as Pose;

/** Pose through the free-throw-line dunk; t 0 = takeoff, 1 = landing. */
export function dunkPose(t: number): Pose {
  if (t < 0.36) return blend(TAKEOFF, TUCK, smooth(t / 0.36));
  if (t < 0.56) return TUCK;
  if (t < DUNK_T) return blend(TUCK, DUNK, smooth((t - 0.56) / (DUNK_T - 0.56)));
  return blend(DUNK, LAND, smooth((t - DUNK_T) / (1 - DUNK_T)));
}
export const DUNK_T = 0.76;

export function joints([lean, hL, kL, hR, kR, sL, eL, sR, eR, ank]: Pose): Joints {
  const at = (p: P3, deg: number, l: number): P3 => [p[0] + Math.sin(rad(deg)) * l, p[1] + Math.cos(rad(deg)) * l, p[2]];
  const j: Joints = { pelvis: [0, 0, 0] };
  j.neck = at(j.pelvis, 180 - lean, 270); j.head = at(j.neck, 180 - lean * 0.6, 110);
  for (const [s, z, h, k, sh, e] of [['L', 1, hL, kL, sL, eL], ['R', -1, hR, kR, sR, eR]] as const) {
    j[`hip${s}`] = [0, 0, z * 45]; j[`knee${s}`] = at(j[`hip${s}`], h, 230); j[`ankle${s}`] = at(j[`knee${s}`], h - k, 231); j[`toe${s}`] = at(j[`ankle${s}`], h - k + 90 - ank, 75);
    // a raised arm lifts its shoulder; a hanging one sits a little below the neck line so the neck shows from the side
    const up = smooth((sh - 60) / 90);
    j[`shoulder${s}`] = [j.neck[0] * mix(0.86, 1, up), j.neck[1] * mix(0.86, 1.02, up), z * 108]; j[`elbow${s}`] = at(j[`shoulder${s}`], sh, 175); j[`wrist${s}`] = at(j[`elbow${s}`], sh + e, 137);
  }
  return j;
}

/** Whole-body centre of mass from Winter's segment masses. */
export function centreOfMass(j: Joints): [number, number] {
  let x = 0, y = 0;
  const seg = (a: P3, b: P3, k: number, m: number) => { x += m * mix(a[0], b[0], k); y += m * mix(a[1], b[1], k); };
  seg(j.pelvis, j.neck, 0.5, 0.497); seg(j.head, j.head, 0, 0.081);
  for (const s of ['L', 'R']) {
    seg(j[`shoulder${s}`], j[`elbow${s}`], 0.436, 0.028); seg(j[`elbow${s}`], j[`wrist${s}`], 0.682, 0.022);
    seg(j[`hip${s}`], j[`knee${s}`], 0.433, 0.1); seg(j[`knee${s}`], j[`ankle${s}`], 0.433, 0.0465); seg(j[`ankle${s}`], j[`toe${s}`], 0.5, 0.0145);
  }
  return [x, y];
}

/** Height gained by the centre of mass at time t (0-1) of a flight. */
export const lift = (t: number) => (t <= 0 || t >= 1 ? 0 : 4 * RISE * t * (1 - t));
/** How tucked the knees are during a hanging jump: bending up to the peak, straightening after it (Bishop & Hay 1979, via Gupta 2015). */
export const tuckAt = (t: number) => (t < 0.5 ? smooth((t - 0.14) / 0.36) : 1 - smooth((t - 0.5) / 0.36));
export const jumpPose = (t: number, tuck: number): Pose => blend(REACH, TUCKED, tuck * tuckAt(t));

export function hangCues(shot: HangShot, d: number, at: At): Cue[] {
  switch (shot) {
    case 'hook': return [{ file: 'whoosh.wav', at: at('hung', 53) - 8, volume: 0.6 }, { file: 'thud.wav', at: at('hung', 53), volume: 0.85 }, { file: 'clank.wav', at: at('hung', 53) + 1, volume: 0.35 }];
    case 'clock': return [{ file: 'whoosh.wav', at: at('one', 81) - 28, volume: 0.45 }, { file: 'thud.wav', at: at('one', 81) - 7, volume: 0.7 }, { file: 'tick.wav', at: at('one', 81), volume: 0.5 }];
    case 'same': return [{ file: 'whoosh.wav', at: 8, volume: 0.3 }, { file: 'whoosh.wav', at: at('stay', 94) - 14, volume: 0.35 }, { file: 'thud.wav', at: d - 12, volume: 0.55 }];
    case 'arc': return [{ file: 'whoosh.wav', at: 2, volume: 0.3 }, { file: 'pop.wav', at: at('seventy', 98), volume: 0.6 }];
    case 'tuck': return [{ file: 'whoosh.wav', at: at('knees', 43) - 6, volume: 0.45 }, { file: 'pop.wav', at: at('mass', 101), volume: 0.45 }, { file: 'whoosh.wav', at: at('so', 141), volume: 0.35 }];
    case 'study': return [{ file: 'whoosh.wav', at: at('knees', 85) - 4, volume: 0.35 }, { file: 'pop.wav', at: at('two', 109), volume: 0.6 }];
    case 'final': return [{ file: 'whoosh.wav', at: at('hiding', 76) - 4, volume: 0.55 }];
  }
}
