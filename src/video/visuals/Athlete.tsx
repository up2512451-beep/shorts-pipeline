import React from 'react';
import { C } from './parts';
import { project, depthOf, type P3 } from './wire';
import { poseJoints, kitLines, type PoseName, type Part, type Kit, type Joints } from './figure';
import { bodySurfaces, bodyFloor, hull2 } from './body';

/** Lines on the far side of a surface are hidden (normal facing away from the camera), so the body reads as solid. */
const FACING = -0.08;

/**
 * Draws a wireframe athlete standing on (cx, groundY): one connected body (shaped trunk, muscled limbs, rounded joints,
 * neck into an egg-shaped head, hands, feet). Surfaces are drawn far-to-near over a dark silhouette, highlighted part last.
 * `ghost` dims everything except the highlighted part; `strokeScale` keeps lines thin when a camera zooms in.
 */
export const Athlete: React.FC<{ pose: PoseName; yaw: number; pitch: number; cx: number; groundY: number; scale?: number;
  highlight?: Part; glow?: number; progress?: number; opacity?: number; kit?: Kit; ghost?: boolean; strokeScale?: number;
  /** animated joints (used instead of `pose`; stays centred on the pelvis) */ joints?: Joints; /** full-strength lines */ bright?: boolean;
  /** thickness of trunk and limbs (1 = normal) */ bulk?: number; /** drawn over the body but under the hands (a bar being gripped) */ held?: React.ReactNode; /** line strength of the far arm and leg, so a side view reads clearly (1 = same as near) */ farDim?: number; /** light only the near (L) or far (R) limb of the highlighted part */ hotSide?: 'L' | 'R' }> =
  ({ pose, yaw, pitch, cx, groundY, scale = 1, highlight, glow = 1, progress = 1, opacity = 1, kit = 'none', ghost = false, strokeScale = 1, joints, bright = false, bulk = 1, held, farDim = 1, hotSide }) => {
    const j = joints ?? poseJoints(pose);
    const xs = Object.values(j).map((p) => p[0]);
    const mid = joints ? 0 : (Math.min(...xs) + Math.max(...xs)) / 2;
    const surfaces = bodySurfaces(j, kit, bulk);
    const floor = bodyFloor(surfaces); // soles sit on the ground line
    const sh = (p: P3): P3 => [(p[0] - mid) * scale, (p[1] - floor) * scale, p[2] * scale];
    const scr = (p: P3): [number, number] => { const [x, y] = project(sh(p), yaw, pitch); return [cx + x, groundY + y]; };
    const hot = (parts: Part[], z = 0) => !!highlight && parts.includes(highlight) && (!hotSide || (hotSide === 'L' ? z > 20 : z < -20));
    const order = surfaces.map((s, i) => ({ i, d: depthOf(s.center, yaw, pitch) })).sort((a, b) => a.d - b.d).map((o) => o.i);
    const sorted = [...order.filter((i) => !hot(surfaces[i].parts, surfaces[i].center[2])), ...order.filter((i) => hot(surfaces[i].parts, surfaces[i].center[2]))];
    if (held) sorted.sort((a, b) => Number(surfaces[a].bone === 'hand') - Number(surfaces[b].bone === 'hand'));
    const firstHand = held ? sorted.findIndex((i) => surfaces[i].bone === 'hand') : -1;
    const football = kit === 'football';
    return (
      <g opacity={opacity}>
        {sorted.map((si, n) => {
          const s = surfaces[si];
          const isHot = hot(s.parts, s.center[2]);
          const dim = (ghost && !isHot ? 0.5 : 1) * (s.center[2] < -20 ? farDim : 1);
          const sil = hull2(s.outline.map(scr));
          const runs: string[] = [];
          for (const l of s.lines) {
            let cur: string[] = [];
            l.pts.forEach((p, k) => {
              if (depthOf(l.nrm[k], yaw, pitch) > FACING) { const [x, y] = scr(p); cur.push(`${x.toFixed(1)} ${y.toFixed(1)}`); }
              else if (cur.length) { if (cur.length > 1) runs.push('M' + cur.join('L')); cur = []; }
            });
            if (cur.length > 1) runs.push('M' + cur.join('L'));
          }
          return (
            <g key={si}>
              {n === firstHand ? held : null}
              <polygon points={sil.map((q) => q.join(',')).join(' ')} fill={bright ? '#0A1525' : C.bg} stroke={bright ? '#0A1525' : C.bg} strokeWidth={3 * strokeScale} strokeLinejoin="round" />
              <path d={runs.join('')} fill="none" stroke={isHot ? C.amber : C.ice} strokeWidth={(isHot ? 2.4 : football ? 1.3 : 1.4) * strokeScale}
                opacity={isHot ? glow * (s.center[2] < -20 ? farDim : 1) : (bright ? 0.95 : 0.62) * dim} strokeLinecap="round" strokeLinejoin="round"
                pathLength={1} strokeDasharray={progress < 1 ? '1 1' : undefined} strokeDashoffset={progress < 1 ? 1 - progress : undefined} />
            </g>
          );
        })}
        {kitLines(j, kit).map((l, i) => {
          const isHot = highlight === l.part;
          const dim = ghost && !isHot ? 0.5 : 1;
          const d = l.pts.map((p, k) => { const [x, y] = scr(p); return `${k ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`; }).join('');
          return (
            <path key={`kit-${i}`} d={d} fill="none" stroke={isHot ? C.amber : l.part === 'head' ? C.bone : C.ice} strokeWidth={(l.part === 'head' ? 2.6 : 1.6) * strokeScale}
              opacity={isHot ? glow : (l.part === 'head' ? 0.85 : 0.6) * dim} strokeLinecap="round" />
          );
        })}
      </g>
    );
  };
