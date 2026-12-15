import React from 'react';
import { Stage, Label, C, CX } from './parts';
import { buildIn } from './wire';
import { Athlete } from './Athlete';
import type { Kit } from './figure';
import { impactState } from './timers';
import { theme } from '../theme';
import type { VisualProps } from './index';

/** Two wireframe players drive into each other, stop dead, and the hit flashes; optional force number pops. */
export const Impact: React.FC<VisualProps & { label: string; value?: number; unit?: string; kit?: Kit }> = ({ localFrame, duration, label, value, unit, kit }) => {
  const s = impactState(localFrame, theme.fps, duration);
  // Tackle pose reaches ~500 px forward and ~230 px back of the hips: keep both players fully on screen from frame 0.
  const groundY = 900, scale = 0.78, gap = 205 + 110 * (1 - s.approach);
  const hitX = CX, hitY = 470;
  const since = localFrame - s.contactFrame;
  const pop = since < 0 ? 0 : since < 4 ? (1.25 * since) / 4 : since < 8 ? 1.25 - (0.25 * (since - 4)) / 4 : 1;
  const build = 1; // players are fully drawn from frame 0 (a hook frame must be finished)
  return (
    <Stage>
      <defs>
        <radialGradient id="hitflash">
          <stop offset="0%" stopColor={C.white} stopOpacity={1} />
          <stop offset="35%" stopColor={C.amber} stopOpacity={0.8} />
          <stop offset="100%" stopColor={C.amber} stopOpacity={0} />
        </radialGradient>
      </defs>
      <g transform={`translate(${s.shake} ${s.shake * 0.6})`} opacity={build}>
        <line x1={120} y1={groundY + 4} x2={960} y2={groundY + 4} stroke={C.grid} strokeWidth={2} />
        <Athlete pose="tackle" yaw={-0.25} pitch={0.1} cx={CX - gap} groundY={groundY} scale={scale} highlight={since >= 0 ? 'shoulders' : undefined} kit={kit} />
        <Athlete pose="tackle" yaw={Math.PI + 0.25} pitch={0.1} cx={CX + gap} groundY={groundY} scale={scale} highlight={since >= 0 ? 'shoulders' : undefined} kit={kit} />
        {s.flash > 0 && (
          <g>
            <circle cx={hitX} cy={hitY} r={60 + 260 * (1 - s.flash)} fill="url(#hitflash)" opacity={s.flash} />
            {[0, 1, 2].map((k) => (
              <circle key={k} cx={hitX} cy={hitY} r={40 + (1 - s.flash) * (180 + 90 * k)} fill="none" stroke={C.amber} strokeWidth={6 - k * 1.5} opacity={s.flash} />
            ))}
          </g>
        )}
      </g>
      {value !== undefined && since >= 0 && (
        <g transform={`translate(${CX} 200) scale(${pop}) translate(${-CX} -200)`}>
          <Label x={CX} y={200} anchor="middle" color={C.amber} size={120}>≈ {value.toLocaleString('en-US')}<tspan fontSize={56} fill={C.quiet}>{unit ? ` ${unit}` : ''}</tspan></Label>
        </g>
      )}
      <Label x={CX} y={groundY + 90} anchor="middle" color={C.quiet} size={48} opacity={buildIn(localFrame, 6, 9)}>{label.toUpperCase()}</Label>
    </Stage>
  );
};
