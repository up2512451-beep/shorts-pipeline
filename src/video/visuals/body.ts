/**
 * Body surface for the wireframe athlete (Tim, 2026-12-20: "the wireframes aren't fully connected like a proper human body").
 * Instead of separate capsules that pinch to a point at every joint, the body is a set of lofted surfaces that meet:
 * pelvis -> waist -> chest -> shoulder girdle as one shaped trunk, limbs with muscle profiles whose end radius equals the
 * next limb's start radius, rounded joint caps, a neck that runs into the head, an egg-shaped head, hands and feet.
 * Every wire point carries its surface normal so the renderer can hide lines on the far side (reads as a solid body).
 * Same skeleton (poseJoints), so poses, anchors and cameras are unchanged.
 */
import type { P3 } from './wire';
import type { Joints, Part, Kit } from './figure';

type V = P3;
const add = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a: V, k: number): V => [a[0] * k, a[1] * k, a[2] * k];
const len = (a: V) => Math.hypot(a[0], a[1], a[2]);
const norm = (a: V): V => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (p: V, q: V): V => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export interface WireLine { pts: P3[]; nrm: P3[] }
export interface Surface { bone: string; parts: Part[]; lines: WireLine[]; outline: P3[]; center: P3 }

/** One cross-section: centre, ellipse axes e1 (half-size a) and e2 (half-size b). */
export interface Section { c: V; e1: V; e2: V; a: number; b: number }

/** Profile keys: [t, b (half-width, sideways), a (half-depth), forward offset]. Linear between keys. */
type Key = [number, number, number, number?];
function sample(keys: Key[], t: number): { b: number; a: number; off: number } {
  if (t <= keys[0][0]) return { b: keys[0][1], a: keys[0][2], off: keys[0][3] ?? 0 };
  for (let i = 1; i < keys.length; i++) {
    const [t1, b1, a1, o1 = 0] = keys[i], [t0, b0, a0, o0 = 0] = keys[i - 1];
    if (t <= t1) { const s = (t - t0) / (t1 - t0 || 1); const e = s * s * (3 - 2 * s); return { b: lerp(b0, b1, e), a: lerp(a0, a1, e), off: lerp(o0, o1, e) }; }
  }
  const k = keys[keys.length - 1];
  return { b: k[1], a: k[2], off: k[3] ?? 0 };
}

const ringPt = (s: Section, th: number): V => add(s.c, add(mul(s.e1, s.a * Math.cos(th)), mul(s.e2, s.b * Math.sin(th))));
const ringNrm = (s: Section, th: number): V => norm(add(mul(s.e1, Math.cos(th) / (s.a || 1)), mul(s.e2, Math.sin(th) / (s.b || 1))));

/** Wire lines over a stack of sections: `rings` rings (chosen evenly) and `lon` lengthwise lines. */
export function loft(bone: string, parts: Part[], secs: Section[], rings: number, lon: number, capA?: V, capB?: V): Surface {
  const seg = 28, lines: WireLine[] = [];
  const ringIdx = Array.from({ length: rings }, (_, k) => Math.round(((k + 1) * (secs.length - 1)) / (rings + 1)));
  for (const i of ringIdx) {
    const s = secs[i];
    lines.push({ pts: Array.from({ length: seg + 1 }, (_, k) => ringPt(s, (k / seg) * Math.PI * 2)), nrm: Array.from({ length: seg + 1 }, (_, k) => ringNrm(s, (k / seg) * Math.PI * 2)) });
  }
  for (let m = 0; m < lon; m++) {
    const th = (m / lon) * Math.PI * 2;
    const pts = secs.map((s) => ringPt(s, th)), nrm = secs.map((s) => ringNrm(s, th));
    // rounded ends: the lengthwise line curves in to the cap point
    if (capA) { const s = secs[0]; for (const f of [0.6, 0.25]) { pts.unshift(add(add(s.c, mul(sub(capA, s.c), 1 - f)), mul(sub(ringPt(s, th), s.c), Math.sqrt(1 - (1 - f) ** 2) ))); nrm.unshift(norm(add(mul(norm(sub(capA, s.c)), 1 - f), mul(ringNrm(s, th), f)))); } }
    if (capB) { const s = secs[secs.length - 1]; for (const f of [0.6, 0.25]) { pts.push(add(add(s.c, mul(sub(capB, s.c), 1 - f)), mul(sub(ringPt(s, th), s.c), Math.sqrt(1 - (1 - f) ** 2)))); nrm.push(norm(add(mul(norm(sub(capB, s.c)), 1 - f), mul(ringNrm(s, th), f)))); } }
    lines.push({ pts, nrm });
  }
  // outline points (for the dark silhouette): every section ring plus the caps
  const outline: P3[] = [];
  for (const s of secs) for (let k = 0; k < 16; k++) outline.push(ringPt(s, (k / 16) * Math.PI * 2));
  for (const cap of [capA, capB]) if (cap) {
    const s = cap === capA ? secs[0] : secs[secs.length - 1];
    const r = Math.max(s.a, s.b), axis = norm(sub(cap, s.c));
    for (let k = 0; k < 12; k++) for (const f of [0.5, 0.85]) outline.push(add(add(s.c, mul(axis, len(sub(cap, s.c)) * f)), mul(ringNrm(s, (k / 12) * Math.PI * 2), r * Math.sqrt(1 - f * f))));
    outline.push(cap);
  }
  const center = mul(secs.reduce((t, s) => add(t, s.c), [0, 0, 0] as V), 1 / secs.length);
  return { bone, parts, lines, outline, center };
}

/** Frame for an axis d: e1 = in the sagittal (x-y) plane, perpendicular to d (front/back); e2 = sideways. */
function frame(d: V, side?: V): { e1: V; e2: V } {
  const ref: V = side ?? (Math.abs(d[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1]);
  const e1 = norm(cross(ref, d));
  const e2 = norm(cross(d, e1));
  return { e1, e2 };
}

/** A limb from A to B with a radius profile [t, r]; `flat` squashes the front-back axis (hands, feet). Caps keep joints round. */
export function limb(bone: string, parts: Part[], A: V, B: V, prof: [number, number][], opts: { flat?: number; capA?: boolean; capB?: boolean; drop?: [number, number] } = {}): Surface {
  const d = norm(sub(B, A)), { e1, e2 } = frame(d);
  const n = 10;
  const secs: Section[] = Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n, { b } = sample(prof.map(([tt, r]) => [tt, r, r] as Key), t);
    const drop = opts.drop ? lerp(opts.drop[0], opts.drop[1], t) : 0;
    return { c: add(add(A, mul(sub(B, A), t)), mul(e1, drop)), e1, e2, a: b * (opts.flat ?? 1), b };
  });
  const r0 = secs[0].b, r1 = secs[n].b;
  return loft(bone, parts, secs, 3, 8, opts.capA ? sub(secs[0].c, mul(d, r0 * 0.9)) : undefined, opts.capB ? add(secs[n].c, mul(d, r1 * 0.9)) : undefined);
}

/** Trunk (pelvis -> chest -> shoulders): [t along pelvis->neck, half-width, half-depth, forward offset]. Widths from Winter/ANSUR ratios of a ~940 px body. */
const TRUNK: Key[] = [
  [-0.24, 66, 44, -4], [-0.1, 86, 56, -8], [0.05, 90, 58, -4], [0.18, 82, 52, 0], // pelvis + glutes
  [0.3, 72, 48, 2], [0.45, 76, 52, 6], [0.62, 88, 60, 10], [0.78, 98, 58, 6], // waist -> chest
  [0.9, 106, 50, 0], [0.97, 92, 42, -2], [1.03, 38, 30, 0], // shoulder girdle, slope to the neck
];

/** Scale a kit applies (football pads and helmet). */
const KIT_SCALE: Record<string, number> = { trunk: 1.18, upperArm: 1.3, forearm: 1.15, thigh: 1.22, shin: 1.12, neck: 1.25, head: 1.38, hand: 1.15, foot: 1.15 };

/** `bulk` thickens trunk and limbs (not head, hands or feet) for a heavier athlete on the same skeleton. */
export function bodySurfaces(j: Joints, kit: Kit = 'none', bulk = 1): Surface[] {
  const k = (bone: string) => (kit === 'football' ? KIT_SCALE[bone] ?? 1 : 1) * (['head', 'hand', 'foot'].includes(bone) ? 1 : bulk);
  const out: Surface[] = [];
  // trunk in three bands so the hips / torso / shoulders can each be highlighted; bands share their edge sections
  const P = j.pelvis, N = j.neck, d = norm(sub(N, P)), L = len(sub(N, P));
  // the trunk twists from the hip line to the shoulder line (a throw); every still pose has both along z
  const hipAx = norm(sub(j.hipL, j.hipR)), shAx = norm(sub(j.shoulderL, j.shoulderR));
  const sec = (t: number): Section => { const s = sample(TRUNK, t), w = Math.min(1, Math.max(0, t)), { e1, e2 } = frame(d, norm(add(mul(hipAx, 1 - w), mul(shAx, w)))); return { c: add(add(P, mul(d, t * L)), mul(e1, s.off)), e1, e2, a: s.a * k('trunk'), b: s.b * k('trunk') }; };
  const band = (bone: string, parts: Part[], t0: number, t1: number, rings: number, cap0 = false) => {
    const n = 8, secs = Array.from({ length: n + 1 }, (_, i) => sec(lerp(t0, t1, i / n)));
    return loft(bone, parts, secs, rings, 14, cap0 ? sub(secs[0].c, mul(d, 30)) : undefined);
  };
  out.push(band('hips', ['hips'], -0.24, 0.2, 2, true), band('torso', ['torso'], 0.2, 0.82, 4), band('shoulders', ['shoulders'], 0.82, 1.03, 2));
  // neck runs from inside the trunk into the head
  const neckTop = add(j.neck, mul(sub(j.head, j.neck), 0.62));
  out.push(limb('neck', ['neck'], add(j.neck, mul(d, -12)), neckTop, [[0, 36 * k('neck')], [0.5, 30 * k('neck')], [1, 29 * k('neck')]]));
  // head: an egg (taller than wide, deeper than wide), jaw slightly forward, cranium slightly back
  const hu = norm(sub(j.head, j.neck)), hf = frame(hu);
  const hk = k('head');
  const headSecs: Section[] = Array.from({ length: 13 }, (_, i) => {
    const s = -1 + (2 * i) / 12, w = Math.sqrt(Math.max(0.04, 1 - s * s));
    const fwd = s < 0 ? 6 * (1 + s) : -4 * s; // chin forward of the crown
    return { c: add(add(j.head, mul(hu, s * 64 * hk)), mul(hf.e1, fwd * hk)), e1: hf.e1, e2: hf.e2, a: 54 * w * hk * (s < -0.3 ? 0.9 : 1), b: 44 * w * hk * (s < -0.3 ? 0.85 : 1) };
  });
  out.push(loft('head', ['head'], headSecs, 4, 10));
  for (const s of ['L', 'R'] as const) {
    const sh = j[`shoulder${s}`], el = j[`elbow${s}`], wr = j[`wrist${s}`], hip = j[`hip${s}`], kn = j[`knee${s}`], an = j[`ankle${s}`], toe = j[`toe${s}`];
    out.push(limb('upperArm', ['arms', 'shoulders'], sh, el, [[0, 42], [0.2, 39], [0.55, 33], [0.85, 28], [1, 26]].map(([t, r]) => [t, r * k('upperArm')] as [number, number]), { capA: true, capB: true }));
    out.push(limb('forearm', ['arms'], el, wr, [[0, 26], [0.25, 29], [0.6, 23], [1, 18]].map(([t, r]) => [t, r * k('forearm')] as [number, number]), { capB: false }));
    const hand = add(wr, mul(norm(sub(wr, el)), 88));
    out.push(limb('hand', ['arms'], wr, hand, [[0, 19], [0.35, 24], [0.75, 21], [1, 14]].map(([t, r]) => [t, r * k('hand')] as [number, number]), { flat: 0.5, capB: true }));
    out.push(limb('thigh', ['legs', 'hips'], add(hip, mul(sub(kn, hip), -0.06)), kn, [[0, 60], [0.25, 57], [0.65, 46], [1, 36]].map(([t, r]) => [t, r * k('thigh')] as [number, number]), { capB: true }));
    out.push(limb('shin', ['legs', 'knees'], kn, an, [[0, 36], [0.22, 40], [0.55, 32], [0.85, 23], [1, 22]].map(([t, r]) => [t, r * k('shin')] as [number, number]), { capB: true }));
    // foot: from behind the ankle (heel) to the toes, dropping to the sole
    const fd = norm(sub(toe, an));
    out.push(limb('foot', ['feet'], sub(an, mul(fd, 26)), add(toe, mul(fd, 22)), [[0, 24], [0.4, 27], [0.8, 24], [1, 16]].map(([t, r]) => [t, r * k('foot')] as [number, number]), { flat: 0.62, capA: true, capB: true, drop: [20, 26] }));
  }
  return out;
}

/** Lowest point of the body (screen y is down), so the soles stand on the ground line. Hands are left out: fingers curl on the turf. */
export function bodyFloor(surfaces: Surface[]): number {
  let m = -Infinity;
  for (const s of surfaces) if (s.bone !== 'hand') for (const p of s.outline) if (p[1] > m) m = p[1];
  return m;
}

/** 2D convex hull (monotone chain) for the silhouette fill. */
export function hull2(pts: [number, number][]): [number, number][] {
  const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 3) return p;
  const cr = (o: number[], a: number[], b: number[]) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo: [number, number][] = [], up: [number, number][] = [];
  for (const q of p) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (const q of [...p].reverse()) { while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
  return [...lo.slice(0, -1), ...up.slice(0, -1)];
}
