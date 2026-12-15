import React from 'react';
import { Wire, C } from './parts';
import { sphereLines, type P3 } from './wire';
import { poseJoints, figureSegments, capsuleLines, kitLines, type PoseName, type Part, type Kit } from './figure';

/** Draws a wireframe athlete standing on (cx, groundY). Highlighted part in amber, the rest in ice. */
export const Athlete: React.FC<{ pose: PoseName; yaw: number; pitch: number; cx: number; groundY: number; scale?: number;
  highlight?: Part; glow?: number; progress?: number; opacity?: number; kit?: Kit }> =
  ({ pose, yaw, pitch, cx, groundY, scale = 1, highlight, glow = 1, progress = 1, opacity = 1, kit = 'none' }) => {
    const j = poseJoints(pose);
    const xs = Object.values(j).map((p) => p[0]);
    const mid = (Math.min(...xs) + Math.max(...xs)) / 2;
    const segs = figureSegments(j, kit);
    const sh = (p: P3): P3 => [(p[0] - mid) * scale, p[1] * scale, p[2] * scale];
    return (
      <g>
        {segs.flatMap((s, si) => {
          const hot = !!highlight && s.parts.includes(highlight);
          const lines = s.sphere
            ? sphereLines(s.r * scale, kit === 'football' ? 3 : 4, kit === 'football' ? 5 : 6).map((l) => l.map(([x, y, z]) => [x + sh(s.a)[0], y + sh(s.a)[1], z + sh(s.a)[2]] as P3))
            : capsuleLines(sh(s.a), sh(s.b), s.r * scale, 3, kit === 'football' ? 4 : 6);
          return lines.map((pts, i) => (
            <Wire key={`${si}-${i}`} pts={pts} yaw={yaw} pitch={pitch} cx={cx} cy={groundY}
              color={hot ? C.amber : C.ice} width={hot ? 2.4 : 1.4} opacity={(hot ? glow : 0.6) * opacity} progress={progress} />
          ));
        })}
        {kitLines(j, kit).map((l, i) => {
          const hot = highlight === l.part;
          return (
            <Wire key={`kit-${i}`} pts={l.pts.map(sh)} yaw={yaw} pitch={pitch} cx={cx} cy={groundY}
              color={hot ? C.amber : l.part === 'head' ? C.bone : C.ice} width={l.part === 'head' ? 2.6 : 1.6}
              opacity={(hot ? glow : l.part === 'head' ? 0.85 : 0.6) * opacity} progress={progress} />
          );
        })}
      </g>
    );
  };
