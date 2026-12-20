import React from 'react';
import { Stage, Label, C, CX } from './parts';
import { buildIn, project, type P3 } from './wire';
import { Athlete } from './Athlete';
import { poseJoints, partAnchor, tracePoints, closeupCamera, type PoseName, type Part, type Kit } from './figure';
import type { VisualProps } from './index';

const CY = 500;

/**
 * A wireframe player in a pose. Options: highlighted body part; `focus` pushes the camera in on it;
 * `view: 'closeup'` frames that part tightly from frame 0 and ghosts the rest of the body;
 * `trace: 'arm'` draws the neck-to-hand nerve path with a travelling pulse.
 */
export const Figure: React.FC<VisualProps & { pose: PoseName; highlight?: Part; focus?: boolean; kit?: Kit; view?: 'full' | 'closeup'; trace?: 'arm'; label: string }> =
  ({ localFrame, pose, highlight, focus, kit, view = 'full', trace, label }) => {
    const closeup = view === 'closeup' && !!highlight;
    const yaw = (closeup ? -0.55 : -0.75) + localFrame * (closeup ? 0.002 : 0.004), pitch = 0.12, groundY = 930, scale = 0.95;
    const build = closeup ? 1 : buildIn(localFrame, 0, 24);
    const glow = 0.75 + 0.25 * Math.sin(localFrame / 6);
    const j = poseJoints(pose);
    const xs = Object.values(j).map((p) => p[0]), mid = (Math.min(...xs) + Math.max(...xs)) / 2;
    const toScreen = (p: P3): [number, number] => {
      const [px, py] = project([(p[0] - mid) * scale, p[1] * scale, p[2] * scale], yaw, pitch);
      return [CX + px, groundY + py];
    };
    const target: [number, number] = highlight ? toScreen(partAnchor(j, highlight)) : [CX, CY];
    // camera: zoom about the target so it lands at (CX, CY)
    const push = closeup ? 1 : focus && highlight ? buildIn(localFrame, 20, 30) : 0;
    const zoom = closeup ? closeupCamera(localFrame) : 1 + 0.9 * push;
    const tx = push * (CX - target[0] * zoom) + (1 - push) * (CX - CX * zoom);
    const ty = push * (CY - target[1] * zoom) + (1 - push) * (CY - CY * zoom);
    const mx = target[0] * zoom + tx, my = target[1] * zoom + ty;
    const lbl = buildIn(localFrame, closeup ? 4 : 24, 10);
    const tracePts = trace ? tracePoints(j, trace).map(toScreen) : [];
    const pulse = (localFrame % 40) / 40;
    const along = (() => {
      if (tracePts.length < 2) return null;
      const lens = tracePts.slice(1).map((p, i) => Math.hypot(p[0] - tracePts[i][0], p[1] - tracePts[i][1]));
      let d = pulse * lens.reduce((a, b) => a + b, 0);
      for (let i = 0; i < lens.length; i++) {
        if (d <= lens[i]) { const t = d / lens[i]; return [tracePts[i][0] + t * (tracePts[i + 1][0] - tracePts[i][0]), tracePts[i][1] + t * (tracePts[i + 1][1] - tracePts[i][1])]; }
        d -= lens[i];
      }
      return tracePts.at(-1)!;
    })();
    return (
      <Stage>
        <g transform={`translate(${tx} ${ty}) scale(${zoom})`}>
          {!closeup && <ellipse cx={CX} cy={groundY + 4} rx={260} ry={26} fill="none" stroke={C.grid} strokeWidth={2} opacity={build} />}
          <Athlete pose={pose} yaw={yaw} pitch={pitch} cx={CX} groundY={groundY} scale={scale} highlight={highlight} glow={glow}
            progress={build} kit={kit} ghost={closeup} strokeScale={1 / zoom} />
          {tracePts.length > 1 && (
            <g>
              <polyline points={tracePts.map((p) => p.join(',')).join(' ')} fill="none" stroke={C.amber} strokeWidth={7 / zoom} strokeLinecap="round" strokeLinejoin="round" opacity={0.9} />
              {along && <circle cx={along[0]} cy={along[1]} r={16 / zoom} fill={C.white} opacity={0.95} />}
              {along && <circle cx={along[0]} cy={along[1]} r={34 / zoom} fill={C.amber} opacity={0.35} />}
            </g>
          )}
        </g>
        {highlight && (() => {
          const ly = Math.max(120, Math.min(900, my));
          return (
            <g opacity={lbl}>
              <circle cx={mx} cy={my} r={(closeup ? 120 : 70) + 8 * Math.sin(localFrame / 6)} fill="none" stroke={C.amber} strokeWidth={4} strokeDasharray="14 10" />
              {label ? <polyline points={`${mx + (closeup ? 128 : 78)},${my} ${mx + (closeup ? 170 : 130)},${ly} 790,${ly}`} fill="none" stroke={C.quiet} strokeWidth={2} /> : null}
              {label ? <Label x={1040} y={ly + 16} anchor="end" color={C.amber} size={48}>{label.toUpperCase()}</Label> : null}
            </g>
          );
        })()}
        {!highlight && label && <Label x={1040} y={140} anchor="end" color={C.quiet} size={48} opacity={lbl}>{label.toUpperCase()}</Label>}
      </Stage>
    );
  };
