import React from 'react';
import { Stage, Wire, Label, C } from './parts';
import { sphereLines, buildIn } from './wire';
import type { VisualProps } from './index';

/** Projectile arc at a launch angle, drawn as the ball travels it. */
export const Trajectory: React.FC<VisualProps & { angleDeg: number; label: string }> = ({ localFrame, duration, angleDeg, label }) => {
  const a = (angleDeg * Math.PI) / 180, x0 = 140, y0 = 820, range = 800;
  const vx = 1, vy = Math.tan(a); // y = x·tanθ − x²·tanθ/range  (lands at `range`)
  const pts = Array.from({ length: 61 }, (_, i) => { const x = (i / 60) * range; return [x0 + x * vx, y0 - (x * vy - (x * x * vy) / range)] as const; });
  const t = buildIn(localFrame, 6, Math.max(20, duration * 0.6));
  const idx = Math.round(t * 60), [bx, by] = pts[idx];
  const d = pts.slice(0, idx + 1).map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('');
  return (
    <Stage>
      <path d={d} fill="none" stroke={C.ice} strokeWidth={4} strokeDasharray="14 10" />
      <path d={`M${x0} ${y0} L${x0 + 160} ${y0} A160 160 0 0 0 ${x0 + 160 * Math.cos(a)} ${y0 - 160 * Math.sin(a)}`} fill="none" stroke={C.quiet} strokeWidth={2} opacity={buildIn(localFrame, 0, 10)} />
      <Label x={x0 + 180} y={y0 - 30} color={C.quiet}>{`${angleDeg}°`}</Label>
      {sphereLines(34, 4, 6).map((p3, i) => <Wire key={i} pts={p3} yaw={localFrame * 0.08} pitch={0.4} cx={bx} cy={by} color={C.amber} width={1.5} />)}
      <Label x={540} y={160} anchor="middle" opacity={buildIn(localFrame, 10, 10)}>{label.toUpperCase()}</Label>
    </Stage>
  );
};
