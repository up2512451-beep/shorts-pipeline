import React from 'react';
import { Stage, Wire, Label, C, CX, CY, spin } from './parts';
import { sphereLines, buildIn, project, type P3 } from './wire';
import type { VisualProps } from './index';

/** A muscle belly as a rotating wire ellipsoid between two bones, with its cross-section highlighted. */
export const Muscle: React.FC<VisualProps & { label: string }> = ({ localFrame, label }) => {
  const yaw = spin(localFrame), pitch = 0.25, p = buildIn(localFrame, 0, 24);
  const belly = sphereLines(150, 9, 12, 2.4, 1);
  const section: P3[] = Array.from({ length: 65 }, (_, k) => [150 * Math.cos((k / 64) * Math.PI * 2), 0, 150 * Math.sin((k / 64) * Math.PI * 2)]);
  const boneTop: P3[] = [[-20, -470, 0], [-10, -330, 0]], boneBot: P3[] = [[10, 330, 0], [20, 470, 0]];
  const pulse = 0.6 + 0.4 * Math.sin(localFrame / 6);
  const [lx, ly] = project([150, 0, 0], yaw, pitch);
  return (
    <Stage>
      {[boneTop, boneBot].map((b, i) => <Wire key={i} pts={b} yaw={yaw} pitch={pitch} color={C.bone} width={10} opacity={0.7} progress={p} />)}
      {belly.map((pts, i) => <Wire key={i} pts={pts} yaw={yaw} pitch={pitch} color={C.ice} width={1.6} opacity={0.75} progress={p} />)}
      <Wire pts={section} yaw={yaw} pitch={pitch} color={C.amber} width={5} opacity={pulse * buildIn(localFrame, 18, 12)} />
      <line x1={CX + lx + 10} y1={CY + ly} x2={860} y2={CY - 140} stroke={C.quiet} strokeWidth={1.5} opacity={buildIn(localFrame, 24, 10)} />
      <Label x={1040} y={CY - 156} anchor="end" color={C.amber} opacity={buildIn(localFrame, 24, 10)}>{label.toUpperCase()}</Label>
    </Stage>
  );
};
