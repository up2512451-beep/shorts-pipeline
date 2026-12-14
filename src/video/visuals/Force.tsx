import React from 'react';
import { Stage, Wire, Arrow, Label, C, spin } from './parts';
import { sphereLines, buildIn } from './wire';
import type { VisualProps } from './index';
import { forceArrow } from './forceArrow';

/** A body (wire sphere) with a force arrow that grows to its magnitude (0–1). */
export const Force: React.FC<VisualProps & { label: string; magnitude: number; angleDeg?: number }> = ({ localFrame, label, magnitude, angleDeg = 90 }) => {
  const p = buildIn(localFrame, 0, 20), grow = buildIn(localFrame, 12, 20) * Math.max(0.2, Math.min(1, magnitude));
  const f = forceArrow(angleDeg, grow);
  return (
    <Stage>
      {sphereLines(170, 7, 10, 1.15).map((pts, i) => <Wire key={i} pts={pts} yaw={spin(localFrame)} pitch={0.3} cx={f.bodyX} cy={f.bodyY} color={C.ice} width={1.5} opacity={0.7} progress={p} />)}
      <Arrow x1={f.x1} y1={f.y1} x2={f.x2} y2={f.y2} color={C.amber} width={7} />
      <Label x={f.label.x} y={f.label.y} anchor="middle" color={C.amber} opacity={buildIn(localFrame, 24, 10)}>{label.toUpperCase()}</Label>
    </Stage>
  );
};
