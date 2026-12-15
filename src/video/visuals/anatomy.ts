/**
 * Clean 2D close-up of the head, neck, shoulder and arm (front view), for nerve/neck explainers.
 * Proportions follow Army ANSUR II medians and standard anatomy texts (see
 * /mnt/project-files/brain-sync/anatomy-reference.md): head 0.75 as wide as tall, shoulder tips
 * 2.7 head-widths apart, neck 0.45 head heights long, 7 cervical vertebrae widening downward.
 * The brachial plexus leaves C5-C6 (just below the Adam's apple), crosses the triangle above the
 * clavicle, passes under its middle third, through the armpit and down the arm to the thumb side.
 * The injured side is the viewer's right.
 */
export type Pt = [number, number];

const HH = 220; // head height, chin to crown (px)
const HW = 0.75 * HH;
const TOP = 30;
const chinY = TOP + HH;
const notch: Pt = [540, chinY + 0.45 * HH]; // sternal notch
const tipY = chinY + 0.25 * HH;
const half = (2.7 * HW) / 2;

export const NECK_ARM = {
  head: { cx: 540, cy: TOP + HH / 2, rx: HW / 2, ry: HH / 2 },
  chinY,
  notch,
  neckW: 0.55 * HW,
  shoulderL: [540 - half, tipY] as Pt,
  shoulderR: [540 + half, tipY] as Pt,
  adamsAppleY: chinY + 0.33 * (notch[1] - chinY),
  /** Arm lengths from Winter's segment fractions relative to head height (upper arm 1.43, forearm 1.12, hand 0.83). */
  upperArm: 1.43 * HH,
  forearm: 1.12 * HH,
  armW: 0.4 * HW,
};
export const NECK_BASE: Pt = notch;

/** C1..C7, top to bottom, inside the neck; bodies widen going down. */
export const VERTEBRAE = Array.from({ length: 7 }, (_, i) => ({
  y: TOP + 0.8 * HH + i * ((notch[1] - 2 - (TOP + 0.8 * HH)) / 6),
  w: 0.17 * HW + i * 0.012 * HW,
  h: 0.07 * HH,
}));

/** Stretch amount p (0-1) -> head tilt (degrees, away from the right shoulder) and right-shoulder drop (px). */
export function stingerPose(p: number): { tilt: number; drop: number } {
  const t = Math.min(1, Math.max(0, p));
  return { tilt: 34 * t, drop: 0.16 * HH * t };
}

/** Rotate a point about the neck base by -deg (head tipping to the viewer's left). */
export function tiltPoint([x, y]: Pt, deg: number): Pt {
  const a = (-deg * Math.PI) / 180, [cx, cy] = NECK_BASE;
  const dx = x - cx, dy = y - cy;
  return [cx + dx * Math.cos(a) - dy * Math.sin(a), cy + dx * Math.sin(a) + dy * Math.cos(a)];
}

/** Clavicle height at x (gentle line from the notch rising to the shoulder tip); the right one drops with the shoulder. */
export function clavicleY(x: number, drop: number): number {
  const side = x >= notch[0] ? 1 : -1;
  const f = Math.min(1, Math.abs(x - notch[0]) / half);
  const sag = -6 * Math.sin(2 * Math.PI * f); // the S-curve: bows forward near the sternum, back near the shoulder
  return notch[1] + f * (tipY - notch[1]) + sag + (side > 0 ? f * drop : 0);
}

/** Arm joints on the right side for a given shoulder drop. */
export function rightArm(drop: number): { shoulder: Pt; elbow: Pt; wrist: Pt } {
  const s: Pt = [NECK_ARM.shoulderR[0] - 0.12 * HW, tipY + 0.12 * HH + drop];
  const elbow: Pt = [s[0] + 0.1 * NECK_ARM.upperArm, s[1] + NECK_ARM.upperArm];
  const wrist: Pt = [elbow[0] + 0.06 * NECK_ARM.forearm, elbow[1] + NECK_ARM.forearm];
  return { shoulder: s, elbow, wrist };
}
export const HAND = { cx: rightArm(0).wrist[0], cy: rightArm(0).wrist[1] + 0.2 * HH, rx: 0.19 * HW, ry: 0.24 * HH };

/** One nerve strand from C5-C6 to the thumb; `offset` spreads parallel strands. */
export function nervePath(pose: { tilt: number; drop: number }, offset: number): Pt[] {
  const d = pose.drop, o = offset;
  const c56 = (VERTEBRAE[4].y + VERTEBRAE[5].y) / 2;
  const root = tiltPoint([notch[0] + 0.5 * NECK_ARM.neckW - 6, c56 + o * 0.4], pose.tilt);
  const erb: Pt = [notch[0] + 0.42 * half, clavicleY(notch[0] + 0.42 * half, d * 0.4) - 0.07 * HH + o * 0.6];
  const underX = notch[0] + 0.55 * half;
  const under: Pt = [underX, clavicleY(underX, d) + 0.06 * HH + o * 0.6];
  const arm = rightArm(d);
  const armpit: Pt = [arm.shoulder[0] - 0.18 * HW + o * 0.4, arm.shoulder[1] + 0.25 * HH];
  const elbow: Pt = [arm.elbow[0] - 0.05 * HW + o * 0.4, arm.elbow[1]];
  const wrist: Pt = [arm.wrist[0] + 0.12 * HW + o * 0.3, arm.wrist[1]];
  const thumb: Pt = [HAND.cx + HAND.rx * 1.1 + o * 0.3, HAND.cy + d];
  return [root, erb, under, armpit, elbow, wrist, thumb];
}

export function pathLength(pts: Pt[]): number {
  return pts.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]), 0);
}

/** Point a fraction `f` (0-1) along a polyline. */
export function pointAlong(pts: Pt[], f: number): Pt {
  let d = Math.min(1, Math.max(0, f)) * pathLength(pts);
  for (let i = 1; i < pts.length; i++) {
    const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    if (d <= l) { const t = l ? d / l : 0; return [pts[i - 1][0] + t * (pts[i][0] - pts[i - 1][0]), pts[i - 1][1] + t * (pts[i][1] - pts[i - 1][1])]; }
    d -= l;
  }
  return pts[pts.length - 1];
}
