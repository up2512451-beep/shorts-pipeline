import React from 'react';
import { Stage, Wire, Arrow, Label, C, spin } from './parts';
import { sphereLines, buildIn, type P3 } from './wire';
import type { VisualProps } from './index';

/** Joint as a lever (style frame A): effort close to the pivot, load far away, d₁ and d₂ marked. */
export const Lever: React.FC<VisualProps & { pivot: string; dEffort: number; dLoad: number }> = ({ localFrame, pivot, dEffort, dLoad }) => {
  const p = buildIn(localFrame, 0, 24), late = buildIn(localFrame, 20, 14);
  const pv = { x: 300, y: 560 }, len = 600;
  const eX = pv.x + (len * dEffort) / dLoad, lX = pv.x + len;
  const yaw = spin(localFrame, 0);
  const sph = (cx: number, cy: number, r: number, color: string, op = 0.8) =>
    sphereLines(r, 4, 6).map((pts: P3[], i: number) => <Wire key={`${cx}-${i}`} pts={pts} yaw={yaw} pitch={0.3} cx={cx} cy={cy} color={color} width={1.4} opacity={op} progress={p} />);
  return (
    <Stage>
      <line x1={pv.x - 20} y1={pv.y - 420} x2={pv.x - 4} y2={pv.y - 20} stroke={C.bone} strokeWidth={10} opacity={0.6 * p} strokeLinecap="round" />
      <line x1={pv.x} y1={pv.y} x2={pv.x + len * p} y2={pv.y - 40 * p} stroke={C.bone} strokeWidth={12} opacity={0.75} strokeLinecap="round" />
      {sph(pv.x, pv.y, 36, C.bone)}
      {sph(lX, pv.y - 40 - 60, 56, C.amber)}
      <g opacity={late}>
        <Arrow x1={eX} y1={pv.y - 10} x2={eX} y2={pv.y - 190} color={C.ice} />
        <circle cx={eX} cy={pv.y - 5} r={9} fill={C.ice} />
        <Arrow x1={lX} y1={pv.y - 30} x2={lX} y2={pv.y + 140} color={C.amber} />
        <g stroke={C.quiet} strokeWidth={2}>
          <line x1={pv.x} y1={pv.y + 120} x2={eX} y2={pv.y + 120} /><line x1={pv.x} y1={pv.y + 106} x2={pv.x} y2={pv.y + 134} /><line x1={eX} y1={pv.y + 106} x2={eX} y2={pv.y + 134} />
          <line x1={pv.x} y1={pv.y + 210} x2={lX} y2={pv.y + 210} /><line x1={pv.x} y1={pv.y + 196} x2={pv.x} y2={pv.y + 224} /><line x1={lX} y1={pv.y + 196} x2={lX} y2={pv.y + 224} />
        </g>
        <Label x={(pv.x + eX) / 2} y={pv.y + 104} anchor="middle">d₁</Label>
        <Label x={(pv.x + lX) / 2} y={pv.y + 194} anchor="middle" color={C.amber}>d₂</Label>
        <Label x={pv.x - 60} y={pv.y + 6} anchor="end" color={C.quiet}>{pivot.toUpperCase()}</Label>
        <Label x={eX + 24} y={pv.y - 170}>EFFORT</Label>
        <Label x={lX + 70} y={pv.y + 130} color={C.amber}>LOAD</Label>
      </g>
    </Stage>
  );
};
