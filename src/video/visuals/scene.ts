/**
 * Wireframe places (track, football field, high-jump pit, gym) and broadcast-style camera shots for the
 * `scene` visual. World units match the athlete model: 500 px per metre (a 1.88 m athlete is 940 px).
 * Ground is y = 0 (y up is negative), x = running direction, z = sideways. The scene is centred on the athlete.
 */
import type { P3 } from './wire';

export const PX_PER_M = 500;
export const SETTINGS = ['track', 'field', 'pit', 'gym'] as const;
export type Setting = (typeof SETTINGS)[number];
export const CAMERAS = ['wide', 'track', 'topdown', 'closeup', 'xray'] as const;
export type Camera = (typeof CAMERAS)[number];
export const UNITS = ['m', 'cm', 'ft', 'in', 'yd'] as const;
export type Unit = (typeof UNITS)[number];

export type LineKind = 'lane' | 'tick' | 'yard' | 'hash' | 'bar' | 'standard' | 'mat' | 'plate' | 'platform' | 'rack' | 'context';
export interface SceneLine { kind: LineKind; pts: P3[] }

export const PER_UNIT: Record<Unit, number> = { m: 1, cm: 0.01, ft: 0.3048, in: 0.0254, yd: 0.9144 };
export const toPx = (value: number, unit: Unit): number => value * PER_UNIT[unit] * PX_PER_M;

const seg = (kind: LineKind, a: P3, b: P3): SceneLine => ({ kind, pts: [a, b] });
const wrap = (v: number, m: number) => ((v % m) + m) % m;
/** Lines repeating every `step` along x, shifted back by `travel` (camera tracking forward), covering ±range. */
function repeating(step: number, travel: number, range: number, make: (x: number) => SceneLine[]): SceneLine[] {
  const out: SceneLine[] = [];
  const first = -range + wrap(-travel + range, step);
  for (let x = first; x <= range; x += step) out.push(...make(x));
  return out;
}
const circle = (kind: LineKind, c: P3, r: number, plane: 'xy' | 'xz', n = 32): SceneLine => ({
  kind, pts: Array.from({ length: n + 1 }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    return plane === 'xy' ? [c[0] + r * Math.cos(a), c[1] + r * Math.sin(a), c[2]] as P3 : [c[0] + r * Math.cos(a), c[1], c[2] + r * Math.sin(a)] as P3;
  }),
});
const box = (kind: LineKind, x0: number, x1: number, z0: number, z1: number, h: number): SceneLine[] => {
  const c = (x: number, y: number, z: number): P3 => [x, y, z];
  return [
    { kind, pts: [c(x0, 0, z0), c(x1, 0, z0), c(x1, 0, z1), c(x0, 0, z1), c(x0, 0, z0)] },
    { kind, pts: [c(x0, -h, z0), c(x1, -h, z0), c(x1, -h, z1), c(x0, -h, z1), c(x0, -h, z0)] },
    ...[[x0, z0], [x1, z0], [x1, z1], [x0, z1]].map(([x, z]) => seg(kind, c(x, 0, z), c(x, -h, z))),
  ];
};

export function settingLines(setting: Setting, travel: number): SceneLine[] {
  const X = 4000;
  switch (setting) {
    case 'track': {
      const lane = 1.22 * PX_PER_M;
      const zs = [-1.5, -0.5, 0.5, 1.5, 2.5].map((k) => k * lane);
      return [
        ...zs.map((z) => seg('lane', [-X, 0, z], [X, 0, z])),
        ...repeating(2 * PX_PER_M, travel, X, (x) => zs.map((z) => seg('tick', [x, 0, z - 40], [x, 0, z + 40]))),
      ];
    }
    case 'field': {
      const five = toPx(5, 'yd'), one = toPx(1, 'yd');
      return [
        ...repeating(five, travel, X, (x) => [seg('yard', [x, 0, -2200], [x, 0, 2200])]),
        ...repeating(one, travel, X, (x) => [seg('hash', [x, 0, -900], [x, 0, -820]), seg('hash', [x, 0, 820], [x, 0, 900])]),
      ];
    }
    case 'pit': {
      const barY = -2.0 * PX_PER_M, bx = 600, bz = 1000;
      return [
        seg('standard', [bx, 0, -bz], [bx, -2.3 * PX_PER_M, -bz]),
        seg('standard', [bx, 0, bz], [bx, -2.3 * PX_PER_M, bz]),
        seg('bar', [bx, barY, -bz], [bx, barY, bz]),
        ...box('mat', bx + 100, bx + 1100, -1100, 1100, 0.7 * PX_PER_M),
        { kind: 'context', pts: Array.from({ length: 25 }, (_, i) => { const t = i / 24; return [-2600 + 2600 * t, 0, -1400 * (1 - t) ** 2] as P3; }) },
      ];
    }
    case 'gym': {
      const r = 0.225 * PX_PER_M, x = 380;
      return [
        ...box('platform', -600, 600, -600, 600, 0).slice(0, 1),
        seg('bar', [x, -r, -560], [x, -r, 560]),
        ...[-470, -430, 430, 470].map((z) => circle('plate', [x, -r, z], r, 'xy')),
        seg('rack', [-520, 0, -560], [-520, -2.1 * PX_PER_M, -560]),
        seg('rack', [-520, 0, 560], [-520, -2.1 * PX_PER_M, 560]),
        seg('rack', [-520, -2.1 * PX_PER_M, -560], [-520, -2.1 * PX_PER_M, 560]),
      ];
    }
  }
}

export interface Shot { camera: Camera; from: number; to: number }
const ALT: Record<Camera, Camera> = { wide: 'closeup', track: 'closeup', topdown: 'track', closeup: 'wide', xray: 'wide' };

/** Broadcast cutting: one shot every 1.5-3 s. A single long shot is split and alternated with a partner camera. */
export function shotPlan(shots: readonly Camera[], durationFrames: number, fps: number): Shot[] {
  const minLen = 1.5 * fps, maxLen = 3 * fps;
  const n = Math.max(1, Math.min(Math.max(shots.length, Math.ceil(durationFrames / maxLen)), Math.floor(durationFrames / minLen)));
  const cams: Camera[] = [];
  for (let i = 0; i < n; i++) {
    const c = shots[i % shots.length];
    cams.push(i > 0 && c === cams[i - 1] ? ALT[c] : c);
  }
  return cams.map((camera, i) => ({ camera, from: Math.round((i * durationFrames) / n), to: Math.round(((i + 1) * durationFrames) / n) }));
}

export interface CameraState { yaw: number; pitch: number; zoom: number; travel: number; ghost: number; focus: boolean }
const ease = (t: number) => { const x = Math.min(1, Math.max(0, t)); return 1 - (1 - x) ** 3; };

/** Slow, monotonic moves only (no wobble). `f` = frame within the shot, `len` = shot length. */
export function cameraState(camera: Camera, f: number, len: number): CameraState {
  const t = len > 0 ? f / len : 1;
  switch (camera) {
    case 'wide': return { yaw: -0.6 + f * 0.003, pitch: 0.15, zoom: 1, travel: 0, ghost: 0, focus: false };
    case 'track': return { yaw: -0.12, pitch: 0.08, zoom: 1.1, travel: f * 120, ghost: 0, focus: false };
    case 'topdown': return { yaw: -0.2 + f * 0.002, pitch: 1.25, zoom: 0.6, travel: 0, ghost: 0, focus: false };
    case 'closeup': return { yaw: -0.5, pitch: 0.12, zoom: 1.9 + 0.2 * t, travel: 0, ghost: 0.5, focus: true };
    case 'xray': return { yaw: -0.4, pitch: 0.12, zoom: 1.1 + 1.3 * ease(t), travel: 0, ghost: 0.9 * ease(t), focus: true };
  }
}

export const DEFAULT_SHOTS: Record<Setting, Camera[]> = { track: ['track', 'closeup'], field: ['wide', 'topdown'], pit: ['wide', 'closeup'], gym: ['wide', 'xray'] };

/**
 * Vertical-jump loop for the `rise` prop: height (world px, >= 0) the athlete's feet are off the ground at `frame`.
 * Flight follows real ballistics (flight time = 2 * sqrt(2h / g)), then ~0.7 s on the ground in the dip. Frame 24 (the
 * cold open's first shown frame, see ShortVideo) is just before the apex, so a hook opens with the athlete near the top.
 */
export function jumpLift(frame: number, riseM: number, fps: number): number {
  const flight = 2 * Math.sqrt((2 * riseM) / 9.81) * fps;
  const ground = 0.7 * fps;
  const period = flight + ground;
  const t = (((frame - 24 + flight / 2 - 3) % period) + period) % period;
  if (t >= flight) return 0;
  const u = (t - flight / 2) / (flight / 2);
  return riseM * PX_PER_M * (1 - u * u);
}
