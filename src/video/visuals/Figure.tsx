import React from 'react';
import { Stage, Label, C, CX } from './parts';
import { buildIn, project } from './wire';
import { Athlete } from './Athlete';
import { poseJoints, partCenter, type PoseName, type Part, type Kit } from './figure';
import type { VisualProps } from './index';

/** A wireframe player in a pose, slowly turning; optional highlighted body part and a camera push onto it. */
export const Figure: React.FC<VisualProps & { pose: PoseName; highlight?: Part; focus?: boolean; kit?: Kit; label: string }> =
  ({ localFrame, pose, highlight, focus, kit, label }) => {
    const yaw = -0.45 + localFrame * 0.004, pitch = 0.12, groundY = 930, scale = 0.95;
    const build = buildIn(localFrame, 0, 24);
    const glow = 0.75 + 0.25 * Math.sin(localFrame / 6);
    const j = poseJoints(pose);
    const xs = Object.values(j).map((p) => p[0]), mid = (Math.min(...xs) + Math.max(...xs)) / 2;
    let target: [number, number] = [CX, 500];
    if (highlight) {
      const c = partCenter(j, highlight);
      const [px, py] = project([(c[0] - mid) * scale, c[1] * scale, c[2] * scale], yaw, pitch);
      target = [CX + px, groundY + py];
    }
    const push = focus && highlight ? buildIn(localFrame, 20, 30) : 0;
    const zoom = 1 + 0.9 * push;
    const tx = CX - target[0] * zoom, ty = 500 - target[1] * zoom;
    const camera = `translate(${push * tx + (1 - push) * (CX - CX * zoom)} ${push * ty + (1 - push) * (500 - 500 * zoom)}) scale(${zoom})`;
    const lbl = buildIn(localFrame, 24, 10);
    return (
      <Stage>
        <g transform={camera}>
          <ellipse cx={CX} cy={groundY + 4} rx={260} ry={26} fill="none" stroke={C.grid} strokeWidth={2} opacity={build} />
          <Athlete pose={pose} yaw={yaw} pitch={pitch} cx={CX} groundY={groundY} scale={scale} highlight={highlight} glow={glow} progress={build} kit={kit} />
        </g>
        {highlight && (() => {
          // marker ring around the highlighted part (in camera space), then a flat leader to the label
          const mx = target[0] * zoom + (push * tx + (1 - push) * (CX - CX * zoom)), my = target[1] * zoom + (push * ty + (1 - push) * (500 - 500 * zoom));
          const ly = Math.max(120, Math.min(900, my));
          return (
            <g opacity={lbl}>
              <circle cx={mx} cy={my} r={70 + 8 * Math.sin(localFrame / 6)} fill="none" stroke={C.amber} strokeWidth={4} strokeDasharray="14 10" />
              <polyline points={`${mx + 78},${my} ${mx + 130},${ly} 790,${ly}`} fill="none" stroke={C.quiet} strokeWidth={2} />
              <Label x={1040} y={ly + 16} anchor="end" color={C.amber} size={48}>{label.toUpperCase()}</Label>
            </g>
          );
        })()}
        {!highlight && <Label x={1040} y={140} anchor="end" color={C.quiet} size={48} opacity={lbl}>{label.toUpperCase()}</Label>}
      </Stage>
    );
  };
