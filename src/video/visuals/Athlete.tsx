import React from 'react';
import { Wire, C } from './parts';
import { sphereLines, project, type P3 } from './wire';
import { poseJoints, figureSegments, capsuleLines, kitLines, drawOrder, type PoseName, type Part, type Kit } from './figure';

/**
 * Draws a wireframe athlete (highlighted part always drawn last, on top) standing on (cx, groundY). Parts are drawn far-to-near, each over a solid
 * dark silhouette, so nearer parts hide the wires behind them (no see-through tangle).
 * `ghost` dims everything except the highlighted part; `strokeScale` keeps lines thin when a camera zooms in.
 */
export const Athlete: React.FC<{ pose: PoseName; yaw: number; pitch: number; cx: number; groundY: number; scale?: number;
  highlight?: Part; glow?: number; progress?: number; opacity?: number; kit?: Kit; ghost?: boolean; strokeScale?: number }> =
  ({ pose, yaw, pitch, cx, groundY, scale = 1, highlight, glow = 1, progress = 1, opacity = 1, kit = 'none', ghost = false, strokeScale = 1 }) => {
    const j = poseJoints(pose);
    const xs = Object.values(j).map((p) => p[0]);
    const mid = (Math.min(...xs) + Math.max(...xs)) / 2;
    const segs = figureSegments(j, kit);
    const sh = (p: P3): P3 => [(p[0] - mid) * scale, p[1] * scale, p[2] * scale];
    const scr = (p: P3) => { const [x, y] = project(sh(p), yaw, pitch); return [cx + x, groundY + y]; };
    const football = kit === 'football';
    return (
      <g>
        {(() => { const o = drawOrder(segs, yaw, pitch); const hotIdx = (i: number) => !!highlight && segs[i].parts.includes(highlight); return [...o.filter((i) => !hotIdx(i)), ...o.filter(hotIdx)]; })().map((si) => {
          const s = segs[si];
          const hot = !!highlight && s.parts.includes(highlight);
          const dim = ghost && !hot ? 0.5 : 1;
          const lines = s.sphere
            ? sphereLines(s.r * scale, football ? 3 : 4, football ? 5 : 6).map((l) => l.map(([x, y, z]) => [x + sh(s.a)[0], y + sh(s.a)[1], z + sh(s.a)[2]] as P3))
            : capsuleLines(sh(s.a), sh(s.b), s.r * scale, 3, football ? 4 : 6);
          const [ax, ay] = scr(s.a), [bx, by] = scr(s.b);
          return (
            <g key={si}>
              {s.sphere
                ? <circle cx={ax} cy={ay} r={s.r * scale * 0.97} fill={C.bg} opacity={opacity} />
                : <line x1={ax} y1={ay} x2={bx} y2={by} stroke={C.bg} strokeWidth={2 * s.r * scale * 0.85} strokeLinecap="round" opacity={opacity} />}
              {lines.map((pts, i) => (
                <Wire key={i} pts={pts} yaw={yaw} pitch={pitch} cx={cx} cy={groundY}
                  color={hot ? C.amber : C.ice} width={(hot ? 2.4 : 1.4) * strokeScale} opacity={(hot ? glow : 0.6 * dim) * opacity} progress={progress} />
              ))}
            </g>
          );
        })}
        {kitLines(j, kit).map((l, i) => {
          const hot = highlight === l.part;
          const dim = ghost && !hot ? 0.5 : 1;
          return (
            <Wire key={`kit-${i}`} pts={l.pts.map(sh)} yaw={yaw} pitch={pitch} cx={cx} cy={groundY}
              color={hot ? C.amber : l.part === 'head' ? C.bone : C.ice} width={(l.part === 'head' ? 2.6 : 1.6) * strokeScale}
              opacity={(hot ? glow : (l.part === 'head' ? 0.85 : 0.6) * dim) * opacity} progress={progress} />
          );
        })}
      </g>
    );
  };
