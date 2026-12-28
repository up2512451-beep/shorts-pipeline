/**
 * Cold open (Tim, 2026-12-20). The ~1k-view plateau came from viewers leaving in the first 3-5 s
 * (TikTok curves: ~60% gone by 3 s, 71-80% by 5 s) while the hook showed a small wireframe on a mostly black frame.
 * The cold open fills the frame with the hook visual and keeps the camera moving from frame 0:
 * a short snap back from a tight punch-in, then a slow push for the rest of the hook beat.
 */
import type { Visual } from '../../episode/validate';
import { poseJoints, partAnchor } from '../visuals/figure';
import { project } from '../visuals/wire';

/** Screen point of a figure's highlighted part on the stage, same camera as Figure.tsx (full view, hook beat ~frame 24). */
function figurePartPoint(v: Extract<Visual, { kind: 'figure' }>): [number, number] | null {
  if (!v.highlight || v.view === 'closeup') return null;
  const j = poseJoints(v.pose), scale = 0.95, groundY = 930, yaw = -0.75 + 24 * 0.004, pitch = 0.12;
  const xs = Object.values(j).map((p) => p[0]), mid = (Math.min(...xs) + Math.max(...xs)) / 2;
  const a = partAnchor(j, v.highlight);
  const [px, py] = project([(a[0] - mid) * scale, a[1] * scale, a[2] * scale], yaw, pitch);
  return [540 + px, groundY + py];
}

/** Where the subject sits on the 1080x1040 visual stage, per visual kind (the point the camera centres on). */
export function openerFocus(v: Visual): [number, number] {
  const base = v.kind === 'hero' ? v.fallback : v;
  const kind = base.kind;
  if (base.kind === 'figure') {
    // the highlighted part (head, knees...) goes to the middle of the frame, slightly high so the body runs down behind the captions
    const p = figurePartPoint(base);
    if (p) return [p[0], p[1] + 90];
  }
  switch (kind) {
    case 'impact': return [540, 640]; // the two players around the hit
    case 'figure': return [540, 700]; // standing player, ground at 930
    case 'scene': return [540, 560]; // the scene camera already centres the athlete's chest
    default: return [540, 520];
  }
}

/** Frame-space point the focus lands on: between the hook headline (ends ~465) and the captions (start 1210). */
export const OPENER_TARGET: [number, number] = [540, 840];
export const OPENER_SNAP_FRAMES = 9;
export const OPENER_ZOOM = { punch: 2.2, settle: 1.85, end: 2.05 };

const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
const clamp01 = (t: number) => Math.min(1, Math.max(0, t));

/** Camera zoom for the hook beat: never static, so frame 0 already moves. */
export function openerZoom(localFrame: number, duration: number): number {
  const { punch, settle, end } = OPENER_ZOOM;
  if (localFrame < OPENER_SNAP_FRAMES) return punch + (settle - punch) * easeOut(clamp01(localFrame / OPENER_SNAP_FRAMES));
  const t = clamp01((localFrame - OPENER_SNAP_FRAMES) / Math.max(1, duration - OPENER_SNAP_FRAMES));
  return settle + (end - settle) * t;
}

/** CSS transform that scales the 1080x1040 stage about `focus` and puts that point on OPENER_TARGET. */
export function openerTransform(localFrame: number, duration: number, focus: [number, number], zoomScale = 1): { x: number; y: number; zoom: number } {
  const zoom = openerZoom(localFrame, duration) * zoomScale;
  return { x: OPENER_TARGET[0] - focus[0] * zoom, y: OPENER_TARGET[1] - focus[1] * zoom, zoom };
}

/** A jumping scene (rise) needs the whole jump in frame: the cold open punches in much less (zoom ~1.0-1.2, still moving). */
export function openerZoomScale(v: Visual): number {
  const base = v.kind === 'hero' ? v.fallback : v;
  return base.kind === 'scene' && base.rise ? 0.55 : 1;
}
