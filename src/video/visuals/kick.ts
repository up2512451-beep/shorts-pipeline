/**
 * Numbers, geometry and shot timing for the `kick` visual (field goals). World units are yards: x = right, y = up,
 * z = downfield from the kicking spot. The kicker's joints use the figure.ts skeleton (px, y down, x = forward).
 */
import type { P3 } from './wire';
import type { Joints } from './figure';
import type { Cue } from './pitcher';

export const KICK_SHOTS = ['hook', 'who', 'leg', 'extra', 'miss', 'grow', 'aim', 'contact', 'chain', 'trade', 'need', 'tick'] as const;
export type KickShot = (typeof KICK_SHOTS)[number];

/** Posts 18 ft 6 in apart, crossbar 10 ft up, uprights 35 ft above it. */
export const HALF = 18.5 / 6, BAR = 10 / 3, TOP = 15;
export const LONG = 70, EXTRA = 33;
/** The same aiming error in both kicks (an illustration, not Little's measured error). */
export const OFF_DEG = 3;
const rad = (d: number) => (d * Math.PI) / 180;
export const sideways = (yd: number, deg = OFF_DEG) => yd * Math.tan(rad(deg));
/** Widest angle from the middle that still goes in, ignoring the ball's width. */
export const maxAngle = (yd: number) => (Math.atan(HALF / yd) * 180) / Math.PI;
/** How far off centre the real one is drawn: just outside the right upright. */
export const LITTLE_OFF = HALF + 0.5;

/** Ball height (yd) at distance z for a kick that would land at `range`. */
export const height = (z: number, range: number, deg = 33) => z * Math.tan(rad(deg)) * (1 - z / range);
/** Range drawn for each kick: 70 clears the bar with room, the extra point goes through the middle of the uprights' height. */
export const RANGE = { [LONG]: 77, [EXTRA]: 47 } as Record<number, number>;

const clamp = (v: number) => Math.min(1, Math.max(0, v));

/* ---------- camera ---------- */
export interface Cam { pos: P3; look: P3; f: number; cx?: number; cy?: number }
/** Perspective projection: screen x, screen y, depth (yards in front of the lens). */
export function view(c: Cam): (p: P3) => P3 {
  const d: P3 = [c.look[0] - c.pos[0], c.look[1] - c.pos[1], c.look[2] - c.pos[2]];
  const l = Math.hypot(...d), fw = d.map((v) => v / l) as P3;
  const rl = Math.hypot(fw[0], fw[2]) || 1, r: P3 = [fw[2] / rl, 0, -fw[0] / rl];
  const up: P3 = [fw[1] * r[2] - fw[2] * r[1], fw[2] * r[0] - fw[0] * r[2], fw[0] * r[1] - fw[1] * r[0]];
  return (p) => {
    const q: P3 = [p[0] - c.pos[0], p[1] - c.pos[1], p[2] - c.pos[2]];
    const dot = (a: P3) => a[0] * q[0] + a[1] * q[1] + a[2] * q[2];
    const z = dot(fw), s = c.f / Math.max(z, 1e-3);
    return [(c.cx ?? 540) + dot(r) * s, (c.cy ?? 760) - dot(up) * s, z];
  };
}

/* ---------- the kicker ---------- */
const BONE = { torso: 270, neck: 110, upperArm: 175, forearm: 137, thigh: 230, shin: 231, foot: 75, shoulderW: 108, hipW: 45 };
/** px of the skeleton per yard (a 940 px body is about 6 ft 1). */
export const PX_YD = 940 / (73 / 36);
/** Kicking leg (hip, knee flex, toe angle from the shin), plant leg, trunk lean, arms. Seconds from contact. */
interface Key { t: number; kh: number; kk: number; kt: number; ph: number; pk: number; lean: number; near: number; far: number }
export const KEYS: Key[] = [
  { t: -0.62, kh: 34, kk: 58, kt: 80, ph: -26, pk: 22, lean: 13, near: -35, far: 40 },
  { t: -0.4, kh: -22, kk: 22, kt: 60, ph: 48, pk: 68, lean: 10, near: 40, far: -30 },
  { t: -0.16, kh: -40, kk: 82, kt: 45, ph: 30, pk: 20, lean: -4, near: -30, far: 70 },
  { t: -0.06, kh: -4, kk: 104, kt: 40, ph: 18, pk: 30, lean: 2, near: -20, far: 78 },
  { t: 0, kh: 28, kk: 30, kt: 40, ph: 5, pk: 25, lean: 8, near: -28, far: 60 },
  { t: 0.09, kh: 72, kk: 8, kt: 45, ph: -8, pk: 18, lean: 6, near: -45, far: 25 },
  { t: 0.26, kh: 104, kk: 12, kt: 55, ph: -16, pk: 8, lean: -4, near: -55, far: 10 },
  { t: 0.6, kh: 70, kk: 45, kt: 70, ph: -10, pk: 8, lean: 4, near: -30, far: 15 },
];
export const PLANT_T = -0.16;

export function kickPose(t: number): Omit<Key, 't'> {
  const k = KEYS;
  if (t <= k[0].t) return k[0];
  for (let i = 1; i < k.length; i++) if (t <= k[i].t) {
    const s = (t - k[i - 1].t) / (k[i].t - k[i - 1].t), e = i >= 4 && i <= 5 ? s : s * s * (3 - 2 * s);
    const out = {} as Record<string, number>;
    for (const n of Object.keys(k[0])) { const a = k[i - 1][n as keyof Key], b = k[i][n as keyof Key]; out[n] = a + (b - a) * e; }
    return out as unknown as Omit<Key, 't'>;
  }
  return k[k.length - 1];
}

const add = (a: P3, b: P3, k = 1): P3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const unit = (a: P3): P3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

/** Joints at time t; `L` (z > 0) is the kicking side of a right-footed kicker. x = 0 is the planted ankle. */
export function kickJoints(t: number): Joints {
  const a = kickPose(t), j: Joints = { pelvis: [0, 0, 0] };
  const limb = (deg: number, z = 0): P3 => unit([Math.sin(rad(deg)), Math.cos(rad(deg)), z]);
  j.neck = [Math.sin(rad(a.lean)) * BONE.torso, -Math.cos(rad(a.lean)) * BONE.torso, 0];
  const hd = a.lean + 14 * clamp(1 + t * 4) * clamp(1 - t * 6); // eyes down on the ball at contact
  j.head = add(j.neck, [Math.sin(rad(hd)), -Math.cos(rad(hd)), 0], BONE.neck);
  // hips lead, shoulders counter-turn
  const turn = rad(28 * clamp(1 - Math.abs(t + 0.08) / 0.25));
  j.shoulderL = add(j.neck, [-Math.sin(turn), 0, Math.cos(turn)], BONE.shoulderW);
  j.shoulderR = add(j.neck, [-Math.sin(turn), 0, Math.cos(turn)], -BONE.shoulderW);
  j.elbowL = add(j.shoulderL, limb(a.near, 0.35), BONE.upperArm); j.wristL = add(j.elbowL, limb(a.near + 30, 0.2), BONE.forearm);
  j.elbowR = add(j.shoulderR, limb(a.far, -0.75), BONE.upperArm); j.wristR = add(j.elbowR, limb(a.far + 25, -0.55), BONE.forearm);
  j.hipL = [0, 0, BONE.hipW]; j.hipR = [0, 0, -BONE.hipW];
  j.kneeL = add(j.hipL, limb(a.kh), BONE.thigh); j.ankleL = add(j.kneeL, limb(a.kh - a.kk), BONE.shin); j.toeL = add(j.ankleL, limb(a.kh - a.kk + a.kt), BONE.foot);
  j.kneeR = add(j.hipR, limb(a.ph), BONE.thigh); j.ankleR = add(j.kneeR, limb(a.ph - a.pk), BONE.shin);
  j.toeR = add(j.ankleR, limb(t >= PLANT_T ? 90 : a.ph - a.pk + 85), BONE.foot);
  const shift = -j.ankleR[0] + (t < PLANT_T ? (t - PLANT_T) * 1500 : 0);
  // before the plant the body travels at a steady run; blend so the planted foot never slides
  const plant = KEYS[2], px = -(Math.sin(rad(plant.ph)) * BONE.thigh + Math.sin(rad(plant.ph - plant.pk)) * BONE.shin);
  const dx = t < PLANT_T ? px + (t - PLANT_T) * 1500 : shift;
  const out: Joints = {};
  for (const [n, p] of Object.entries(j)) out[n] = [p[0] + dx, p[1], p[2]];
  return out;
}

/* ---------- timing ---------- */
/** Frame (inside the beat) at which a word is spoken. */
export type At = (word: string, fallback: number) => number;
export const HOOK_CUT = 15, HOOK_CONTACT = 6;

/** Flight progress of Tim's shot: quick at first, then slow motion through the pause, level with the posts exactly on "miss". */
export function missFlight(f: number, pause: number, miss: number): number {
  const kick = 5, slow = 0.78;
  if (f <= kick) return 0;
  if (f < pause) return slow * ((f - kick) / (pause - kick)) ** 0.9;
  if (f < miss) return slow + (1 - slow) * ((f - pause) / (miss - pause));
  return 1 + (f - miss) * 0.0035;
}

export function kickCues(shot: KickShot, d: number, at: At): Cue[] {
  switch (shot) {
    case 'hook': return [{ file: 'thud.wav', at: HOOK_CONTACT, volume: 0.8 }, { file: 'whoosh.wav', at: HOOK_CUT, volume: 0.5 }, { file: 'whoosh.wav', at: at('missed', d - 20) - 3, volume: 0.7 }];
    case 'who': return [{ file: 'tick.wav', at: at('Seventy', 33), volume: 0.35 }, { file: 'whoosh.wav', at: at('right', d - 14) - 4, volume: 0.55 }];
    case 'leg': return [{ file: 'whoosh.wav', at: 6, volume: 0.45 }, { file: 'pop.wav', at: at('did', 81), volume: 0.45 }, { file: 'tick.wav', at: at('angle', 110), volume: 0.4 }];
    case 'extra': return [{ file: 'thud.wav', at: at('hit', 70), volume: 0.7 }, { file: 'pop.wav', at: at('good', 138), volume: 0.5 }];
    // the pause stays quiet: nothing between the kick and the ball passing the post
    case 'miss': return [{ file: 'thud.wav', at: 5, volume: 0.7 }, { file: 'whoosh.wav', at: at('miss', d - 20) - 3, volume: 0.55 }];
    case 'grow': return [{ file: 'whoosh.wav', at: 2, volume: 0.35 }, { file: 'tick.wav', at: at('grows', d - 18), volume: 0.4 }];
    case 'aim': return [{ file: 'tick.wav', at: at('better', 35), volume: 0.4 }];
    case 'contact': return [{ file: 'whoosh.wav', at: 8, volume: 0.35 }, { file: 'thud.wav', at: at('eight', 48) - 3, volume: 0.75 }];
    case 'chain': return [{ file: 'thud.wav', at: at('easy', 95), volume: 0.7 }, ...(['hip', 'knee', 'foot'] as const).map((w, i) => ({ file: 'tick.wav' as const, at: at(w, 156 + i * 23), volume: 0.4 + i * 0.1 }))];
    case 'trade': return [{ file: 'whoosh.wav', at: at('harder', 19), volume: 0.45 }, { file: 'thud.wav', at: at('accurate', 68), volume: 0.45 }, { file: 'whoosh.wav', at: at("It's", 106), volume: 0.35 }];
    case 'need': return [{ file: 'whoosh.wav', at: at('everything', 35), volume: 0.45 }, { file: 'tick.wav', at: at('degrees', 131), volume: 0.45 }];
    case 'tick': return [{ file: 'whoosh.wav', at: 4, volume: 0.35 }, { file: 'tick.wav', at: at('tick', d - 18), volume: 0.6 }];
  }
}
