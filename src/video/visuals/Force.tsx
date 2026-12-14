import React from 'react';
import { Stage, Wire, Arrow, Label, C, CX, CY, spin } from './parts';
import { sphereLines, buildIn } from './wire';
import type { VisualProps } from './index';

/** A body (wire sphere) with a force arrow that grows to its magnitude (0–1). */
export const Force: React.FC<VisualProps & { label: string; magnitude: number }> = ({ localFrame, label, magnitude }) => {
  const p = buildIn(localFrame, 0, 20), grow = buildIn(localFrame, 12, 20) * Math.max(0.2, Math.min(1, magnitude));
  return (
    <Stage>
      {sphereLines(170, 7, 10, 1.15).map((pts, i) => <Wire key={i} pts={pts} yaw={spin(localFrame)} pitch={0.3} cy={CY + 80} color={C.ice} width={1.5} opacity={0.7} progress={p} />)}
      <Arrow x1={CX} y1={CY - 130} x2={CX} y2={CY - 130 - 300 * grow} color={C.amber} width={7} />
      <Label x={CX} y={CY - 470} anchor="middle" color={C.amber} opacity={buildIn(localFrame, 24, 10)}>{label.toUpperCase()}</Label>
    </Stage>
  );
};
