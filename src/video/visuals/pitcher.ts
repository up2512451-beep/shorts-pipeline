/**
 * A baseball pitch as animated 3D joints (same skeleton and bone lengths as figure.ts), plus the shot timing for the
 * `pitch` and `elbow` visuals. Time is seconds from ball release (0). x = toward home plate, y = down, z = toward the
 * camera, which is the pitcher's throwing side (right-hander seen from third base).
 * Shapes follow Fleisig/Seroyer descriptions: arm out to the side, forearm laid back ~170°, trunk square and tilted at release.
 */
import type { P3 } from './wire';
import type { Joints } from './figure';

const BONE = { torso: 270, neck: 110, upperArm: 175, forearm: 137, thigh: 230, shin: 231, foot: 75, shoulderW: 108, hipW: 45 };
const rad = (d: number) => (d * Math.PI) / 180;
const add = (a: P3, b: P3, k = 1): P3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const dot = (a: P3, b: P3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a: P3): P3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (p: P3, q: P3): P3 => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];

/**
 * lean = trunk forward; turn = shoulders closed (90 = side-on, 0 = square); raise = upper arm above the shoulder line;
 * ext = forearm swing about the upper arm (-85 laid back, 0 straight up, 90 forward); flex = elbow bend;
 * front/back leg: hip from straight down (+ forward), knee flexion.
 */
interface Key { t: number; lean: number; turn: number; raise: number; ext: number; flex: number; fh: number; fk: number; bh: number; bk: number; glove: number }
export const KEYS: Key[] = [
  { t: -1.0, lean: -4, turn: 75, raise: -50, ext: 40, flex: 110, fh: 98, fk: 105, bh: 0, bk: 10, glove: 70 },
  { t: -0.45, lean: -6, turn: 75, raise: -25, ext: 0, flex: 60, fh: 75, fk: 55, bh: -22, bk: 25, glove: 85 },
  { t: -0.16, lean: 2, turn: 50, raise: 5, ext: -25, flex: 90, fh: 58, fk: 38, bh: -42, bk: 18, glove: 80 },
  { t: -0.04, lean: 14, turn: 5, raise: 8, ext: -84, flex: 88, fh: 52, fk: 34, bh: -44, bk: 30, glove: 40 },
  { t: 0, lean: 32, turn: -12, raise: 28, ext: 25, flex: 28, fh: 50, fk: 28, bh: -42, bk: 42, glove: 20 },
  { t: 0.1, lean: 50, turn: -35, raise: -15, ext: 100, flex: 25, fh: 52, fk: 22, bh: -38, bk: 60, glove: 0 },
  { t: 0.4, lean: 66, turn: -55, raise: -45, ext: 125, flex: 45, fh: 58, fk: 20, bh: -30, bk: 80, glove: -15 },
];
/** The instant the forearm is furthest back: where the elbow load peaks. */
export const LAYBACK_T = -0.04;

export function poseAt(t: number): Omit<Key, 't'> {
  const k = KEYS;
  if (t <= k[0].t) return k[0];
  for (let i = 1; i < k.length; i++) if (t <= k[i].t) {
    const s = (t - k[i - 1].t) / (k[i].t - k[i - 1].t), e = s * s * (3 - 2 * s);
    const out = {} as Record<string, number>;
    for (const key of Object.keys(k[0])) { const a = k[i - 1][key as keyof Key], b = k[i][key as keyof Key]; out[key] = a + (b - a) * e; }
    return out as unknown as Omit<Key, 't'>;
  }
  return k[k.length - 1];
}

/** Joints at time t. `L` (z > 0) is the throwing side and the drive leg, `R` the glove side and the stride leg. */
export function pitchJoints(t: number): Joints {
  const a = poseAt(t);
  const j: Joints = { pelvis: [0, 0, 0] };
  const up: P3 = [Math.sin(rad(a.lean)), -Math.cos(rad(a.lean)), 0];
  j.neck = add([0, 0, 0], up, BONE.torso);
  const hd = a.lean * 0.45;
  j.head = add(j.neck, [Math.sin(rad(hd)), -Math.cos(rad(hd)), 0], BONE.neck);
  // shoulder axis: along z when square, pointing back (-x) on the throwing side when closed; kept at right angles to the trunk
  const flat: P3 = [-Math.sin(rad(a.turn)), 0, Math.cos(rad(a.turn))];
  const ax = unit(add(flat, up, -dot(flat, up)));
  j.shoulderL = add(j.neck, ax, BONE.shoulderW); j.shoulderR = add(j.neck, ax, -BONE.shoulderW);
  const u = unit(add([ax[0] * Math.cos(rad(a.raise)), ax[1] * Math.cos(rad(a.raise)), ax[2] * Math.cos(rad(a.raise))], up, Math.sin(rad(a.raise))));
  const upp = unit(add(up, u, -dot(up, u)));
  const fwd = cross(u, upp); // toward home when square
  const s = Math.sin(rad(a.flex));
  const f = add(add([u[0] * Math.cos(rad(a.flex)), u[1] * Math.cos(rad(a.flex)), u[2] * Math.cos(rad(a.flex))], upp, s * Math.cos(rad(a.ext))), fwd, s * Math.sin(rad(a.ext)));
  j.elbowL = add(j.shoulderL, u, BONE.upperArm); j.wristL = add(j.elbowL, unit(f), BONE.forearm);
  // glove arm: reaches toward home, then tucks
  const g = unit([Math.sin(rad(a.glove)), Math.cos(rad(a.glove)), -0.35]);
  j.elbowR = add(j.shoulderR, g, BONE.upperArm);
  j.wristR = add(j.elbowR, unit([Math.sin(rad(a.glove + 65)), Math.cos(rad(a.glove + 65)), 0.1]), BONE.forearm);
  const limb = (deg: number): P3 => [Math.sin(rad(deg)), Math.cos(rad(deg)), 0];
  for (const [n, z, h, k, toe] of [['L', 1, a.bh, a.bk, 55], ['R', -1, a.fh, a.fk, 90]] as const) {
    j[`hip${n}`] = [0, 0, z * BONE.hipW];
    j[`knee${n}`] = add(j[`hip${n}`], limb(h), BONE.thigh);
    j[`ankle${n}`] = add(j[`knee${n}`], limb(h - k), BONE.shin);
    j[`toe${n}`] = add(j[`ankle${n}`], limb(h - k + toe), BONE.foot);
  }
  return j;
}

/** Centre of the ball in the hand, and its flight after release (slowed down for the eye: `speed` px per second). */
export function ballAt(t: number, speed = 9000): P3 {
  const hand = (tt: number) => { const j = pitchJoints(tt); return add(j.wristL, unit(add(j.wristL, j.elbowL, -1)), 104); };
  if (t <= 0) return hand(t);
  const r = hand(0);
  return [r[0] + speed * t, r[1] + 300 * t, r[2] - 600 * t];
}

export const PITCH_SHOTS = ['hook', 'near', 'rewind', 'whip', 'faster', 'final'] as const;
export type PitchShot = (typeof PITCH_SHOTS)[number];
export const ELBOW_SHOTS = ['bend', 'load', 'tear', 'clamp', 'grow'] as const;
export type ElbowShot = (typeof ELBOW_SHOTS)[number];

const clamp = (v: number) => Math.min(1, Math.max(0, v));
/** Hook timing in frames: release, readout stop, cut to the ball. */
export const HOOK = { release: 9, cut: 17, slam: 30, retry: 72 };
export const REPS = 3;

/** Radar readout: races up, stops dead at `value` on frame `stop`. Never overshoots. */
export function readout(f: number, stop: number, value: number, from = value - 20): number {
  return Math.round((from + (value - from) * (1 - (1 - clamp(f / stop)) ** 2.2)) * 10) / 10;
}

/** Pitch time shown at frame f of a shot lasting `d` frames. */
export function pitchTime(shot: PitchShot, f: number, d: number): number {
  switch (shot) {
    case 'hook': return -0.06 + (f / HOOK.release) * 0.06;
    case 'near': return -1.0 + (f / 30) * 1.0;
    case 'rewind': return 0.4 + (LAYBACK_T - 0.4) * (1 - (1 - clamp(f / (d * 0.55))) ** 2);
    case 'whip': return -0.16 + (LAYBACK_T + 0.16) * (1 - (1 - clamp(f / (d * 0.42))) ** 2);
    case 'faster': { // three throws, each quicker than the last
      const rep = Math.min(REPS - 1, Math.floor((f / d) * REPS)), local = f - (rep * d) / REPS;
      return -0.3 + (local / [20, 14, 9][rep]) * 0.3;
    }
    case 'final': { // full throw that freezes at layback on the lit elbow
      return Math.min(LAYBACK_T, -0.7 + (f / 24) * (LAYBACK_T + 0.7));
    }
  }
}

/** Where `whip` and `final` cut from the arm to the inside of the elbow (fraction of the beat). */
export const WHIP_CUT = 0.52, FINAL_CUT = 0.5;

export interface Cue { file: 'pop.wav' | 'whoosh.wav' | 'thud.wav' | 'tick.wav' | 'snap.wav' | 'creak.wav' | 'clank.wav' | 'bells.wav'; at: number; volume: number }
/** Sounds sit on visible events only. */
export function cues(kind: 'pitch' | 'elbow', shot: string, d: number): Cue[] {
  if (kind === 'pitch') switch (shot as PitchShot) {
    case 'hook': return [{ file: 'whoosh.wav', at: 2, volume: 0.6 }, { file: 'thud.wav', at: HOOK.slam, volume: 0.8 }, { file: 'thud.wav', at: HOOK.retry, volume: 0.6 }];
    case 'near': return [{ file: 'whoosh.wav', at: 25, volume: 0.5 }, { file: 'thud.wav', at: Math.round(d * 0.45) + 22, volume: 0.5 }];
    case 'rewind': return [{ file: 'whoosh.wav', at: 0, volume: 0.35 }];
    case 'whip': return [{ file: 'whoosh.wav', at: 2, volume: 0.3 }, { file: 'creak.wav', at: Math.round(d * WHIP_CUT) + 4, volume: 0.45 }];
    case 'faster': return Array.from({ length: REPS }, (_, r) => ({ file: 'whoosh.wav' as const, at: Math.round((r * d) / REPS) + [14, 9, 5][r], volume: 0.35 + 0.12 * r }));
    case 'final': return [{ file: 'whoosh.wav', at: 16, volume: 0.45 }];
  }
  switch (shot as ElbowShot) {
    case 'bend': return [{ file: 'creak.wav', at: 4, volume: 0.4 }];
    case 'load': return [{ file: 'clank.wav', at: 8, volume: 0.5 }];
    case 'tear': return [{ file: 'creak.wav', at: Math.round(d * 0.4), volume: 0.4 }, { file: 'snap.wav', at: Math.round(d * TEAR_AT), volume: 0.8 }];
    case 'clamp': return [{ file: 'thud.wav', at: Math.round(d * 0.55), volume: 0.4 }];
    case 'grow': return [];
  }
  return [];
}
/** Fraction of the `tear` beat at which the ligament lets go. */
export const TEAR_AT = 0.63;
