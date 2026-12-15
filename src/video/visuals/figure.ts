/**
 * A wireframe athlete: forward kinematics from joint angles, so bone lengths
 * stay fixed whatever the pose. x = forward, y = down (screen), z = sideways.
 */
import { depthOf, type P3 } from './wire';

export const POSES = ['stand', 'sprint', 'stance', 'tackle', 'jump'] as const;
export type PoseName = (typeof POSES)[number];
export const PARTS = ['head', 'neck', 'shoulders', 'arms', 'torso', 'hips', 'legs', 'knees', 'feet'] as const;
export type Part = (typeof PARTS)[number];

const BONE = { torso: 250, neck: 80, upperArm: 150, forearm: 140, thigh: 230, shin: 225, foot: 70, shoulderW: 95, hipW: 55 };

interface Side { hip: number; knee: number; shoulder: number; elbow: number }
interface Angles { lean: number; L: Side; R: Side }

/** Degrees. Limb angles are from straight down, positive = forward; knees bend back, elbows bend forward. */
const ANGLES: Record<PoseName, Angles> = {
  stand: { lean: 0, L: { hip: 0, knee: 5, shoulder: 6, elbow: 15 }, R: { hip: 0, knee: 5, shoulder: -6, elbow: 15 } },
  sprint: { lean: 35, L: { hip: 70, knee: 100, shoulder: -70, elbow: 30 }, R: { hip: -35, knee: 15, shoulder: 45, elbow: 60 } },
  stance: { lean: 72, L: { hip: 95, knee: 115, shoulder: 25, elbow: 45 }, R: { hip: 55, knee: 105, shoulder: 0, elbow: 0 } },
  tackle: { lean: 50, L: { hip: 75, knee: 80, shoulder: 85, elbow: 25 }, R: { hip: -25, knee: 35, shoulder: 70, elbow: 40 } },
  jump: { lean: 5, L: { hip: 15, knee: 25, shoulder: 165, elbow: 10 }, R: { hip: 35, knee: 70, shoulder: 150, elbow: 20 } },
};

const rad = (d: number) => (d * Math.PI) / 180;
/** Unit vector (y up) for a limb angle from straight down. */
const limb = (deg: number): [number, number] => [Math.sin(rad(deg)), -Math.cos(rad(deg))];
const add = (p: P3, [dx, dy]: [number, number], len: number): P3 => [p[0] + dx * len, p[1] + dy * len, p[2]];

export type Joints = Record<string, P3>;

export function poseJoints(pose: PoseName): Joints {
  const a = ANGLES[pose];
  const j: Joints = {};
  j.pelvis = [0, 0, 0];
  const up: [number, number] = [Math.sin(rad(a.lean)), Math.cos(rad(a.lean))];
  j.neck = add(j.pelvis, up, BONE.torso);
  j.head = add(j.neck, up, BONE.neck);
  for (const s of ['L', 'R'] as const) {
    const z = s === 'L' ? 1 : -1, g = a[s];
    j[`hip${s}`] = [0, 0, z * BONE.hipW];
    j[`knee${s}`] = add(j[`hip${s}`], limb(g.hip), BONE.thigh);
    const shin = g.hip - g.knee;
    j[`ankle${s}`] = add(j[`knee${s}`], limb(shin), BONE.shin);
    j[`toe${s}`] = add(j[`ankle${s}`], limb(shin + 90), BONE.foot);
    j[`shoulder${s}`] = [j.neck[0], j.neck[1], z * BONE.shoulderW];
    j[`elbow${s}`] = add(j[`shoulder${s}`], limb(g.shoulder), BONE.upperArm);
    j[`wrist${s}`] = add(j[`elbow${s}`], limb(g.shoulder + g.elbow), BONE.forearm);
  }
  // y up -> screen y down, then stand on the ground (lowest point at y = 0) and centre the hips at x = 0.
  const minY = Math.min(...Object.values(j).map((p) => p[1]));
  const out: Joints = {};
  for (const [k, p] of Object.entries(j)) out[k] = [p[0], -(p[1] - minY) + 0, p[2]].map((v) => (Math.abs(v) < 1e-9 ? 0 : v)) as P3;
  return out;
}

export interface Segment { bone: string; a: P3; b: P3; r: number; parts: Part[]; sphere?: boolean }

export const KITS = ['none', 'football'] as const;
export type Kit = (typeof KITS)[number];

/** Football kit: helmet, shoulder pads and padded limbs. Same skeleton, bigger radii. */
const PADDED: Record<string, number> = { torso: 98, shoulders: 74, hips: 54, neck: 34, head: 74, upperArm: 40, forearm: 28, thigh: 56, shin: 37, foot: 22 };

export function figureSegments(j: Joints, kit: Kit = 'none'): Segment[] {
  const segs = plainSegments(j);
  if (kit === 'none') return segs;
  return segs.map((s) => ({ ...s, r: PADDED[s.bone] ?? s.r }));
}

export interface KitLine { pts: P3[]; part: Part }

/** Extra wire for a kit: the helmet facemask and domed shoulder pads. */
export function kitLines(j: Joints, kit: Kit): KitLine[] {
  if (kit !== 'football') return [];
  const h = j.head, n = j.neck, R = PADDED.head;
  const ul = Math.hypot(h[0] - n[0], h[1] - n[1]) || 1;
  const u = [(h[0] - n[0]) / ul, (h[1] - n[1]) / ul, 0]; // up along the neck (screen y down)
  const f = [-u[1], u[0], 0]; // forward: +x when standing
  const z = [0, 0, 1];
  const pt = (along: number, ang: number, rr: number): P3 => [0, 1, 2].map((i) =>
    h[i] + u[i] * along + rr * (Math.cos(ang) * f[i] + Math.sin(ang) * z[i])) as P3;
  const bars: P3[][] = [-0.45, -0.15, 0.15].map((along) =>
    Array.from({ length: 13 }, (_, k) => pt(along * R, -1.0 + (2.0 * k) / 12, R * 1.12)));
  bars.push(Array.from({ length: 7 }, (_, k) => pt((-0.55 + (0.75 * k) / 6) * R, 0, R * 1.14)));
  const out: KitLine[] = bars.map((pts) => ({ pts, part: 'head' }));
  // Shoulder pads: a dome (upper half-ellipsoid along the spine) over each shoulder.
  const P = 96;
  for (const sh of [j.shoulderL, j.shoulderR]) {
    const c = [0, 1, 2].map((i) => sh[i] + u[i] * 8);
    const at = (h: number, th: number): P3 => {
      const rr = P * Math.sqrt(Math.max(0, 1 - h * h));
      return [0, 1, 2].map((i) => c[i] + u[i] * h * P * 0.55 + rr * (Math.cos(th) * f[i] + Math.sin(th) * z[i])) as P3;
    };
    for (const h of [0, 0.35, 0.7]) out.push({ part: 'shoulders', pts: Array.from({ length: 25 }, (_, k) => at(h, (k / 24) * Math.PI * 2)) });
    for (let m = 0; m < 4; m++) {
      const th = (m / 4) * Math.PI;
      out.push({ part: 'shoulders', pts: Array.from({ length: 13 }, (_, k) => {
        const a = -Math.PI / 2 + (k / 12) * Math.PI; // across the top of the dome
        return at(Math.cos(a), th + (a > 0 ? Math.PI : 0));
      }) });
    }
  }
  return out;
}

function plainSegments(j: Joints): Segment[] {
  const segs: Segment[] = [
    { bone: 'torso', a: j.pelvis, b: j.neck, r: 78, parts: ['torso'] },
    { bone: 'shoulders', a: j.shoulderL, b: j.shoulderR, r: 30, parts: ['shoulders'] },
    { bone: 'hips', a: j.hipL, b: j.hipR, r: 42, parts: ['hips'] },
    { bone: 'neck', a: j.neck, b: j.head, r: 26, parts: ['neck'] },
    { bone: 'head', a: j.head, b: j.head, r: 58, parts: ['head'], sphere: true },
  ];
  for (const s of ['L', 'R']) {
    segs.push(
      { bone: 'upperArm', a: j[`shoulder${s}`], b: j[`elbow${s}`], r: 30, parts: ['arms', 'shoulders'] },
      { bone: 'forearm', a: j[`elbow${s}`], b: j[`wrist${s}`], r: 24, parts: ['arms'] },
      { bone: 'thigh', a: j[`hip${s}`], b: j[`knee${s}`], r: 44, parts: ['legs', 'hips'] },
      { bone: 'shin', a: j[`knee${s}`], b: j[`ankle${s}`], r: 32, parts: ['legs', 'knees'] },
      { bone: 'foot', a: j[`ankle${s}`], b: j[`toe${s}`], r: 18, parts: ['feet'] },
    );
  }
  return segs;
}

export function partCenter(j: Joints, part: Part): P3 {
  const segs = figureSegments(j).filter((s) => s.parts.includes(part));
  const mids = segs.map((s) => [0, 1, 2].map((i) => (s.a[i] + s.b[i]) / 2));
  return [0, 1, 2].map((i) => mids.reduce((t, m) => t + m[i], 0) / mids.length) as P3;
}

/** Wire lines for a tapered capsule from a to b: a few rings plus lengthwise lines. */
export function capsuleLines(a: P3, b: P3, r: number, rings = 3, lines = 6, seg = 24): P3[][] {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const len = Math.hypot(d[0], d[1], d[2]) || 1;
  const n = d.map((v) => v / len);
  const ref = Math.abs(n[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
  const cross = (p: number[], q: number[]) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
  const u0 = cross(n, ref), ul = Math.hypot(u0[0], u0[1], u0[2]);
  const u = u0.map((v) => v / ul), v = cross(n, u);
  const at = (t: number, th: number, rr: number): P3 =>
    [0, 1, 2].map((i) => a[i] + d[i] * t + rr * (Math.cos(th) * u[i] + Math.sin(th) * v[i])) as P3;
  const prof = (t: number) => r * Math.pow(Math.sin(Math.PI * t), 0.6);
  const out: P3[][] = [];
  for (let k = 1; k <= rings; k++) {
    const t = k / (rings + 1);
    out.push(Array.from({ length: seg + 1 }, (_, i) => at(t, (i / seg) * Math.PI * 2, prof(t))));
  }
  for (let k = 0; k < lines; k++) {
    const th = (k / lines) * Math.PI * 2;
    out.push(Array.from({ length: 13 }, (_, i) => at(i / 12, th, prof(i / 12))));
  }
  return out;
}

/** Where to pin a marker for a part: the highlighted segment midpoint closest to the part's centre (always on the body). */
export function partAnchor(j: Joints, part: Part): P3 {
  const c = partCenter(j, part);
  const mids = figureSegments(j).filter((s) => s.parts.includes(part)).map((s) => [0, 1, 2].map((i) => (s.a[i] + s.b[i]) / 2) as P3);
  return mids.reduce((best, m) => (Math.hypot(m[0] - c[0], m[1] - c[1], m[2] - c[2]) < Math.hypot(best[0] - c[0], best[1] - c[1], best[2] - c[2]) ? m : best));
}

/** Painter's order: indices of segments from farthest to nearest, so near parts can hide what is behind them. */
export function drawOrder(segs: Segment[], yaw: number, pitch: number): number[] {
  const d = segs.map((s) => depthOf([0, 1, 2].map((k) => (s.a[k] + s.b[k]) / 2) as P3, yaw, pitch));
  return segs.map((_, i) => i).sort((p, q) => d[p] - d[q]);
}

/** Joint chain for a traced path (e.g. the arm nerves: neck -> shoulder -> elbow -> hand, near side). */
export function tracePoints(j: Joints, path: 'arm'): P3[] {
  return path === 'arm' ? [j.neck, j.shoulderL, j.elbowL, j.wristL] : [];
}

/** Close-up camera zoom: starts framed tight on the part, then a slow push (never a wobble). */
export function closeupCamera(localFrame: number): number {
  return 1.7 + 0.25 * Math.min(1, Math.max(0, localFrame) / 150);
}
