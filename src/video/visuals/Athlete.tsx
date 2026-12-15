import React from 'react';
import { Wire, C } from './parts';
import { sphereLines, type P3 } from './wire';
import { poseJoints, figureSegments, capsuleLines, type PoseName, type Part } from './figure';

/** Draws a wireframe athlete standing on (cx, groundY). Highlighted part in amber, the rest in ice. */
export const Athlete: React.FC<{ pose: PoseName; yaw: number; pitch: number; cx: number; groundY: number; scale?: number;
  highlight?: Part; glow?: number; progress?: number; opacity?: number }> =
  ({ pose, yaw, pitch, cx, groundY, scale = 1, highlight, glow = 1, progress = 1, opacity = 1 }) => {
    const j = poseJoints(pose);
    const xs = Object.values(j).map((p) => p[0]);
    const mid = (Math.min(...xs) + Math.max(...xs)) / 2;
    const segs = figureSegments(j);
    const sh = (p: P3): P3 => [(p[0] - mid) * scale, p[1] * scale, p[2] * scale];
    return (
      <g>
        {segs.flatMap((s, si) => {
          const hot = !!highlight && s.parts.includes(highlight);
          const lines = s.sphere
            ? sphereLines(s.r * scale, 4, 6).map((l) => l.map(([x, y, z]) => [x + sh(s.a)[0], y + sh(s.a)[1], z + sh(s.a)[2]] as P3))
            : capsuleLines(sh(s.a), sh(s.b), s.r * scale);
          return lines.map((pts, i) => (
            <Wire key={`${si}-${i}`} pts={pts} yaw={yaw} pitch={pitch} cx={cx} cy={groundY}
              color={hot ? C.amber : C.ice} width={hot ? 2.4 : 1.4} opacity={(hot ? glow : 0.6) * opacity} progress={progress} />
          ));
        })}
      </g>
    );
  };
