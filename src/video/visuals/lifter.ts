/**
 * A deadlift as animated 3D joints (same skeleton and bone lengths as figure.ts), plus shot timing for the `lift` visual.
 * k = 0 bar on the floor, 1 = lockout. x = forward, y = down, z = sideways; the bar runs along z.
 */
import type { P3 } from './wire';
import type { Joints } from './figure';
import { bodySurfaces, bodyFloor } from './body';
import type { Cue } from './pitcher';

const BONE = { torso: 270, neck: 110, upperArm: 175, forearm: 137, thigh: 230, shin: 231, foot: 75, hipW: 45 };
/** Wrist to the middle of the grip. */
export const GRIP = 58;
const rad = (d: number) => (d * Math.PI) / 180;
const clamp = (v: number) => Math.min(1, Math.max(0, v));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** Real sizes behind the scale: heights 5'2" and 6'9", weights 132 and 440 lb. */
export const GANT = { height: 62, weight: 132, lift: 661 }, GIANT = { height: 81, weight: 440, lift: 1124 };
export const SIZE = GIANT.height / GANT.height;
/** Both lifters are muscular: thicker trunk and limbs than the plain figure. */
export const BASE = 1.12;
/** Shoulder joints under load hang below the shoulder line, so the arms join the trunk. */
const DROOP = 40, SHOULDER_Z = 100;
/** Extra thickness that turns the height ratio into the weight ratio (weight ~ height x width squared). */
export const BULK = BASE * Math.sqrt(GIANT.weight / GANT.weight / SIZE) / SIZE;

export interface LiftPose { joints: Joints; bar: P3; floor: number }
/** Joints and bar centre at lift progress k. Arms hang straight from the shoulders to the bar. */
export function liftPose(k: number): LiftPose {
  const t = clamp(k);
  // the knees open first, the hips finish the lift
  const shin = mix(20, 1, clamp(t * 1.7)), thigh = mix(56, 0, t ** 0.9), lean = mix(60, -3, t ** 1.35);
  const dir = (deg: number): [number, number] => [Math.sin(rad(deg)), -Math.cos(rad(deg))];
  const j: Joints = {};
  const [sx, sy] = dir(shin), [tx, ty] = dir(-thigh), [lx, ly] = dir(lean);
  const knee: [number, number] = [sx * BONE.shin, sy * BONE.shin];
  const hip: [number, number] = [knee[0] + tx * BONE.thigh, knee[1] + ty * BONE.thigh];
  j.pelvis = [hip[0], hip[1], 0];
  j.neck = [hip[0] + lx * BONE.torso, hip[1] + ly * BONE.torso, 0];
  const [hx, hy] = dir(lean * 0.45 - 2);
  j.head = [j.neck[0] + hx * BONE.neck, j.neck[1] + hy * BONE.neck, 0];
  const reach = BONE.upperArm + BONE.forearm + GRIP, gripZ = 128;
  const barX = mix(52, 74, t), dx = barX - j.neck[0], dz = gripZ - SHOULDER_Z, shY = j.neck[1] + DROOP;
  const drop = Math.sqrt(reach ** 2 - dx ** 2 - dz ** 2);
  const bar: P3 = [barX, shY + drop, 0];
  for (const [n, z] of [['L', 1], ['R', -1]] as const) {
    const sh: P3 = [j.neck[0], shY, z * SHOULDER_Z], u = [dx / reach, drop / reach, (z * dz) / reach];
    const at = (d: number): P3 => [sh[0] + u[0] * d, sh[1] + u[1] * d, sh[2] + u[2] * d];
    j[`shoulder${n}`] = sh; j[`elbow${n}`] = at(BONE.upperArm); j[`wrist${n}`] = at(BONE.upperArm + BONE.forearm);
    j[`hip${n}`] = [hip[0], hip[1], z * BONE.hipW];
    j[`knee${n}`] = [knee[0], knee[1], z * (BONE.hipW + 12)];
    j[`ankle${n}`] = [0, 0, z * (BONE.hipW + 8)];
    j[`toe${n}`] = [BONE.foot, 4, z * (BONE.hipW + 22)];
  }
  return { joints: j, bar, floor: bodyFloor(bodySurfaces(j)) };
}

export const LIFT_SHOTS = ['hook', 'five', 'giant', 'pull', 'grow', 'area', 'mass', 'race', 'arms', 'final'] as const;
export type LiftShot = (typeof LIFT_SHOTS)[number];

/** Hook, in frames: strain, bar flies up, lockout, cut to the plates, weight stamped on the spoken number. */
export const HOOK = { go: 5, lock: 22, cut: 44, stamp: 63 };
/** Cuts inside a beat, as fractions, set to the spoken words. */
export const CUT = { five: 0.42, pull: 0.45, grow: 0.62, giant: 0.58, final: 0.47 };
/** When each body lands on the seesaw (fraction of the beat). */
export const LAND = { five: [0.46, 0.49, 0.52, 0.55, 0.58], pull: [0.54, 0.66, 0.78], mass: [0.1, 0.16, 0.22, 0.28, 0.34, 0.4, 0.46, 0.52] };

/** Lift progress over the hook: grinds just off the floor, then rips to lockout. */
export const hookK = (f: number): number => (f < HOOK.go ? 0.1 + 0.006 * f : mix(0.13, 1, clamp((f - HOOK.go) / (HOOK.lock - HOOK.go)) ** 1.5));

/** A size-s body: strength follows area, weight follows volume. */
export const strengthAt = (s: number) => s * s, weightAt = (s: number) => s ** 3;

/** Sounds sit on visible events only. */
export function liftCues(shot: LiftShot, d: number): Cue[] {
  const land = (at: readonly number[], v: number): Cue[] => at.map((a, i) => ({ file: 'thud.wav', at: Math.round(a * d), volume: v + 0.03 * i }));
  switch (shot) {
    case 'hook': return [{ file: 'whoosh.wav', at: HOOK.lock - 8, volume: 0.45 }, { file: 'clank.wav', at: HOOK.lock, volume: 0.7 }, { file: 'thud.wav', at: HOOK.stamp, volume: 0.6 }];
    case 'five': return land(LAND.five, 0.35);
    case 'giant': return [{ file: 'thud.wav', at: 16, volume: 0.9 }];
    case 'pull': return [{ file: 'creak.wav', at: 4, volume: 0.35 }, { file: 'clank.wav', at: 34, volume: 0.6 }, ...land(LAND.pull, 0.55)];
    case 'grow': return [{ file: 'creak.wav', at: 6, volume: 0.35 }, { file: 'whoosh.wav', at: Math.round(d * CUT.grow) + 6, volume: 0.5 }];
    case 'area': return [{ file: 'whoosh.wav', at: 6, volume: 0.4 }];
    case 'mass': return land(LAND.mass, 0.3);
    case 'race': return [{ file: 'whoosh.wav', at: 4, volume: 0.35 }, { file: 'thud.wav', at: Math.round(d * 0.8), volume: 0.5 }];
    case 'arms': return [];
    case 'final': return [{ file: 'clank.wav', at: 12, volume: 0.35 }, { file: 'whoosh.wav', at: Math.round(d * CUT.final), volume: 0.3 }];
  }
}
