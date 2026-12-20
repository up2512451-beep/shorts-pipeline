import { formatValue } from './format';
import React from 'react';
import { Stage, Wire, Label, C } from './parts';
import { buildIn, type P3 } from './wire';
import type { VisualProps } from './index';

const box = (w: number, h: number, d: number): P3[][] => {
  const c = (x: number, y: number, z: number): P3 => [x * w / 2, -y * h, z * d / 2];
  const B = [c(-1, 0, -1), c(1, 0, -1), c(1, 0, 1), c(-1, 0, 1)], T = [c(-1, 1, -1), c(1, 1, -1), c(1, 1, 1), c(-1, 1, 1)];
  return [[...B, B[0]], [...T, T[0]], ...B.map((b, i) => [b, T[i]])];
};

/** Two wire columns whose heights compare a and b (values on a shared scale). */
export const Compare: React.FC<VisualProps & { a: { label: string; value: number }; b: { label: string; value: number }; unit: string }> = ({ localFrame, a, b, unit }) => {
  const max = Math.max(a.value, b.value, 1e-9), full = 560, base = 860;
  const cols = [{ v: a, x: 340, color: C.ice, start: 0 }, { v: b, x: 740, color: C.amber, start: 10 }];
  return (
    <Stage>
      {cols.map(({ v, x, color, start }) => {
        const g = buildIn(localFrame, start, 22), h = (full * v.value) / max * g;
        return (
          <g key={v.label}>
            {box(200, Math.max(h, 1), 200).map((pts, i) => <Wire key={i} pts={pts} yaw={-0.6} pitch={0.35} cx={x} cy={base} color={color} width={2.5} />)}
            <Label x={x} y={base - h - 130} anchor="middle" color={C.quiet} opacity={g}>{v.label.toUpperCase()}</Label>{/* above the number: the bottom row is the spine strip + citation card */}
            <Label x={x} y={base - h - 70} anchor="middle" color={color} size={44} opacity={g}>{formatValue(v.value)}</Label>
          </g>
        );
      })}
      <Label x={540} y={130} anchor="middle" color={C.quiet} opacity={buildIn(localFrame, 20, 10)}>{unit.toUpperCase()}</Label>
    </Stage>
  );
};
