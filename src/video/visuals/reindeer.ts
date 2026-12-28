/**
 * A wireframe reindeer (gallop, trot, stand) and a running human cycle for the `rudolph` visual, plus its sound cues.
 * Same units as figure.ts (a 6 ft 5 runner is ~940 px, so 1 m ≈ 482 px): an adult reindeer stands ~1.1 m at the shoulder.
 * x = forward, y = down (0 = ground), z = toward the camera on the near side.
 */
import type { P3 } from './wire';
import type { Joints } from './figure';
import type { Cue } from './pitcher';
import type { At } from './kick';

export const RUDOLPH_SHOTS = ['hook', 'speeds', 'calf', 'push', 'coat', 'nose', 'vessels', 'cool', 'final'] as const;
export type RudolphShot = (typeof RUDOLPH_SHOTS)[number];

/** mph. Bolt: 12.32 m/s peak in the 9.58 s record. Reindeer: up to 80 km/h. */
export const BOLT_MPH = 27.6, DEER_MPH = 50;
/** Perfused vessel density inside the nose, mm per mm² (Ince 2012). */
export const VESSELS = { human: 15, reindeer: 20 };

const rad = (d: number) => (d * Math.PI) / 180;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const wrap = (v: number) => ((v % 1) + 1) % 1;
const ease = (t: number) => t * t * (3 - 2 * t);

export type Gait = 'gallop' | 'trot' | 'stand';
export interface Leg { top: P3; mid: P3; low: P3; fet: P3; hoof: P3 }
export interface DeerPose { hip: P3; chest: P3; poll: P3; nose: P3; legs: { hindL: Leg; hindR: Leg; foreL: Leg; foreR: Leg }; tilt: number }

/** Phase each hoof lands, per gait, and the share of the stride it stays down. */
const GAITS: Record<Gait, { land: [number, number, number, number]; duty: number; reach: number; lift: number }> = {
  gallop: { land: [0, 0.1, 0.42, 0.54], duty: 0.24, reach: 330, lift: 200 },
  trot: { land: [0, 0.5, 0.5, 0], duty: 0.42, reach: 170, lift: 100 },
  stand: { land: [0, 0, 0, 0], duty: 1, reach: 0, lift: 0 },
};

/** Hoof position relative to the point under its joint: on the ground it slides back at a steady speed, then swings forward. */
export function hoofPath(phase: number, gait: Gait): [number, number] {
  const g = GAITS[gait];
  if (gait === 'stand') return [0, 0];
  const p = wrap(phase);
  if (p < g.duty) return [mix(g.reach, -g.reach, p / g.duty), 0];
  const s = (p - g.duty) / (1 - g.duty), e = ease(s);
  return [mix(-g.reach, g.reach, e), -g.lift * Math.sin(Math.PI * s) ** 0.8];
}

/** Two bones a, b from A to T; `bend` = +1 folds the joint forward, -1 backward. A target out of reach is pulled in. */
export function ik(A: P3, T: P3, a: number, b: number, bend: 1 | -1): { joint: P3; end: P3 } {
  let dx = T[0] - A[0], dy = T[1] - A[1];
  const d0 = Math.hypot(dx, dy) || 1, d = Math.min(a + b - 1, Math.max(Math.abs(a - b) + 1, d0));
  dx *= d / d0; dy *= d / d0;
  const k = (a * a - b * b + d * d) / (2 * d), h = Math.sqrt(Math.max(0, a * a - k * k));
  const ux = dx / d, uy = dy / d;
  return { joint: [A[0] + ux * k + uy * h * bend, A[1] + uy * k - ux * h * bend, A[2]], end: [A[0] + dx, A[1] + dy, A[2]] };
}

export const DEER = { hipX: -330, hipY: -500, chestX: 300, chestY: -500, thigh: 190, tibia: 215, cannonH: 215, foreArm: 210, cannonF: 185, pastern: 62 };

/** `phase` runs 0-1 per stride. `head` > 0 raises the head. */
export function deerPose(phase: number, gait: Gait, head = 0): DeerPose {
  const w = 2 * Math.PI * phase, fast = gait === 'gallop' ? 1 : gait === 'trot' ? 0.25 : 0;
  const bob = -26 * fast * Math.sin(w * (gait === 'trot' ? 2 : 1) + 0.6), tilt = 0.075 * fast * Math.sin(w + 2.4);
  const rot = (x: number, y: number, z = 0): P3 => [x * Math.cos(tilt) - (y + 500) * Math.sin(tilt), x * Math.sin(tilt) + (y + 500) * Math.cos(tilt) - 500 + bob, z];
  const hip = rot(DEER.hipX, DEER.hipY), chest = rot(DEER.chestX, DEER.chestY);
  const nod = 26 * fast * Math.sin(w + 1.2);
  const poll = rot(DEER.chestX + 250, DEER.chestY - 235 - head * 120 + nod), nose: P3 = [poll[0] + 218, poll[1] + 118 - head * 10, 0];
  const g = GAITS[gait];
  const stagger = (z: number) => (gait === 'stand' ? -Math.sign(z) * 85 : 0); // standing legs apart, so all four show
  const hind = (z: number, i: number): Leg => {
    const top: P3 = [hip[0], hip[1] + 40, z], [hx, hy] = hoofPath(phase - g.land[i], gait), hoof: P3 = [DEER.hipX - 10 + hx + stagger(z), hy, z];
    const swing = hx / 330, up = Math.min(1, -hy / 200);
    const fet: P3 = [hoof[0] - 26 - 30 * up, hoof[1] - DEER.pastern + 14 * up, z];
    const mid: P3 = [top[0] + DEER.thigh * Math.sin(rad(38 + 34 * swing)), top[1] + DEER.thigh * Math.cos(rad(38 + 34 * swing)), z];
    const k = ik(mid, fet, DEER.tibia, DEER.cannonH, -1);
    return { top, mid, low: k.joint, fet: k.end, hoof: [k.end[0] + hoof[0] - fet[0], k.end[1] + hoof[1] - fet[1], z] };
  };
  const fore = (z: number, i: number): Leg => {
    const top: P3 = [chest[0] - 10, chest[1] - 10, z], [hx, hy] = hoofPath(phase - g.land[i], gait), hoof: P3 = [DEER.chestX + 5 + hx - stagger(z), hy, z];
    const swing = hx / 330, up = Math.min(1, -hy / 200);
    const mid: P3 = [top[0] - 45 + 75 * swing, top[1] + 110 - 12 * Math.abs(swing), z];
    const fet: P3 = [hoof[0] - 24 - 34 * up, hoof[1] - DEER.pastern + 18 * up, z];
    const k = ik(mid, fet, DEER.foreArm, DEER.cannonF, 1);
    return { top, mid, low: k.joint, fet: k.end, hoof: [k.end[0] + hoof[0] - fet[0], k.end[1] + hoof[1] - fet[1], z] };
  };
  return { hip, chest, poll, nose, tilt, legs: { hindL: hind(62, 0), hindR: hind(-62, 1), foreL: fore(56, 2), foreR: fore(-56, 3) } };
}

/** One antler as branches of 3D points (main beam, brow tine, back tine, top points). `s` = +1 near side, -1 far side. */
export function antler(poll: P3, s: 1 | -1): P3[][] {
  const o = (x: number, y: number, z: number): P3 => [poll[0] + x, poll[1] - y, poll[2] + s * z];
  return [
    [o(-8, 34, 22), o(-60, 110, 60), o(-120, 210, 105), o(-120, 310, 125), o(-70, 390, 118), o(5, 440, 95)],
    [o(-30, 68, 38), o(40, 105, 40), o(95, 160, 30)],
    [o(-122, 235, 110), o(-190, 275, 118)],
    [o(-120, 310, 125), o(-150, 385, 130)],
    [o(-70, 390, 118), o(-80, 465, 112)],
  ];
}

/* ---------- a sprinting human ---------- */
const BONE = { torso: 270, neck: 110, upperArm: 175, forearm: 137, thigh: 230, shin: 231, foot: 75, shoulderW: 108, hipW: 45 };
/** [phase from touchdown, hip, knee, ankle plantarflexion] of one leg at top speed. */
const RUN: [number, number, number, number][] = [[0, 26, 14, 8], [0.12, -2, 26, -8], [0.24, -28, 20, 32], [0.38, -14, 82, 25], [0.54, 36, 124, 10], [0.7, 74, 102, 0], [0.86, 54, 42, 0], [1, 26, 14, 8]];
function leg(phase: number): [number, number, number] {
  const p = wrap(phase);
  for (let i = 1; i < RUN.length; i++) if (p <= RUN[i][0]) { const a = RUN[i - 1], b = RUN[i], s = ease((p - a[0]) / (b[0] - a[0])); return [mix(a[1], b[1], s), mix(a[2], b[2], s), mix(a[3], b[3], s)]; }
  return [26, 14, 8];
}
/** `phase` runs 0-1 per two steps; L is the near side. */
export function runJoints(phase: number, lean = 8): Joints {
  const dir = (deg: number): [number, number] => [Math.sin(rad(deg)), Math.cos(rad(deg))];
  const add = (p: P3, d: number, l: number): P3 => [p[0] + dir(d)[0] * l, p[1] + dir(d)[1] * l, p[2]];
  const j: Joints = { pelvis: [0, 0, 0] };
  j.neck = add([0, 0, 0], 180 - lean, BONE.torso); j.head = add(j.neck, 180 - lean * 0.4, BONE.neck);
  for (const [n, z, off] of [['L', 1, 0], ['R', -1, 0.5]] as const) {
    const [h, k, a] = leg(phase - off), swing = -52 * Math.cos(2 * Math.PI * (phase - off - 0.72)) + 6;
    j[`hip${n}`] = [0, 0, z * BONE.hipW];
    j[`knee${n}`] = add(j[`hip${n}`], h, BONE.thigh); j[`ankle${n}`] = add(j[`knee${n}`], h - k, BONE.shin); j[`toe${n}`] = add(j[`ankle${n}`], h - k + 90 - a, BONE.foot);
    j[`shoulder${n}`] = [j.neck[0], j.neck[1], z * BONE.shoulderW];
    j[`elbow${n}`] = add(j[`shoulder${n}`], swing, BONE.upperArm); j[`wrist${n}`] = add(j[`elbow${n}`], swing + 84, BONE.forearm);
  }
  return j;
}

/* ---------- sound ---------- */
export function rudolphCues(shot: RudolphShot, d: number, at: At): Cue[] {
  switch (shot) {
    case 'hook': return [{ file: 'whoosh.wav', at: 14, volume: 0.6 }, { file: 'bells.wav', at: 2, volume: 0.5 }, { file: 'thud.wav', at: at('badly', d - 25), volume: 0.7 }];
    case 'speeds': return [{ file: 'whoosh.wav', at: at('reindeer', 70) - 3, volume: 0.55 }, { file: 'thud.wav', at: at('50', 103), volume: 0.6 }];
    case 'calf': return [{ file: 'whoosh.wav', at: at('outrun', d - 30) - 3, volume: 0.55 }];
    case 'push': return [{ file: 'thud.wav', at: at('pushes', 48), volume: 0.7 }, { file: 'tick.wav', at: at('two', 125), volume: 0.45 }, { file: 'thud.wav', at: at('four', d - 14), volume: 0.6 }];
    case 'coat': return [{ file: 'whoosh.wav', at: at('sprinting', 17), volume: 0.35 }, { file: 'creak.wav', at: at('overheat', d - 20), volume: 0.4 }];
    case 'nose': return [{ file: 'pop.wav', at: at('nose', 11), volume: 0.45 }, { file: 'whoosh.wav', at: at('infrared', 95), volume: 0.45 }, { file: 'thud.wav', at: at('red', d - 14), volume: 0.5 }];
    case 'vessels': return [{ file: 'whoosh.wav', at: 0, volume: 0.35 }, { file: 'tick.wav', at: at('denser', d - 40), volume: 0.5 }];
    case 'cool': return [{ file: 'whoosh.wav', at: at('breath', 10), volume: 0.45 }, { file: 'whoosh.wav', at: at('straight', 98), volume: 0.45 }, { file: 'pop.wav', at: at('brain', d - 16), volume: 0.5 }];
    case 'final': return [{ file: 'tick.wav', at: at('headlight', 52) + 8, volume: 0.6 }, { file: 'bells.wav', at: at('radiator', d - 18), volume: 0.6 }];
  }
}
