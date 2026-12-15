/**
 * Clean 2D close-up of the head, neck, shoulder and arm (front view), for nerve/neck explainers.
 * The head tips about the neck base and the right shoulder drops; the nerve bundle (brachial plexus)
 * runs from the side of the neck, over the shoulder, down to the hand, so it visibly lengthens.
 */
export type Pt = [number, number];
export const NECK_BASE: Pt = [540, 450];

/** Stretch amount p (0-1) -> head tilt (degrees, away from the right shoulder) and right-shoulder drop (px). */
export function stingerPose(p: number): { tilt: number; drop: number } {
  const t = Math.min(1, Math.max(0, p));
  return { tilt: 22 * t, drop: 60 * t };
}

/** Rotate a point about the neck base by -deg (head tipping to the viewer's left). */
export function tiltPoint([x, y]: Pt, deg: number): Pt {
  const a = (-deg * Math.PI) / 180, [cx, cy] = NECK_BASE;
  const dx = x - cx, dy = y - cy;
  return [cx + dx * Math.cos(a) - dy * Math.sin(a), cy + dx * Math.sin(a) + dy * Math.cos(a)];
}

/** One nerve strand from the side of the neck to the hand; `offset` spreads parallel strands. */
export function nervePath(pose: { tilt: number; drop: number }, offset: number): Pt[] {
  const root = tiltPoint([574, 392 + offset * 0.6], pose.tilt);
  const d = pose.drop;
  return [root, [680, 455 + d * 0.5 + offset], [790, 505 + d + offset], [832 + offset * 0.4, 700 + d], [848 + offset * 0.4, 905 + d]];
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
