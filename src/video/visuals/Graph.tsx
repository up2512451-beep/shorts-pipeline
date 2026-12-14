import React from 'react';
import { Stage, Label, C } from './parts';
import { buildIn } from './wire';
import type { VisualProps } from './index';

/** A line graph drawn left to right over the beat. */
export const Graph: React.FC<VisualProps & { points: [number, number][]; xLabel: string; yLabel: string }> = ({ localFrame, duration, points, xLabel, yLabel }) => {
  const x0 = 150, y0 = 860, w = 800, h = 640;
  const xs = points.map((p) => p[0]), ys = points.map((p) => p[1]);
  const [xmin, xmax, ymin, ymax] = [Math.min(...xs), Math.max(...xs), Math.min(0, ...ys), Math.max(...ys)];
  const X = (x: number) => x0 + ((x - xmin) / (xmax - xmin || 1)) * w, Y = (y: number) => y0 - ((y - ymin) / (ymax - ymin || 1)) * h;
  const d = points.map(([x, y], i) => `${i ? 'L' : 'M'}${X(x).toFixed(1)} ${Y(y).toFixed(1)}`).join('');
  const p = buildIn(localFrame, 6, Math.max(20, duration * 0.5));
  return (
    <Stage>
      <g stroke={C.quiet} strokeWidth={2} opacity={buildIn(localFrame, 0, 8)}>
        <line x1={x0} y1={y0} x2={x0 + w} y2={y0} /><line x1={x0} y1={y0} x2={x0} y2={y0 - h} />
        {[0.25, 0.5, 0.75, 1].map((f) => <line key={f} x1={x0} y1={y0 - h * f} x2={x0 + w} y2={y0 - h * f} stroke={C.grid} />)}
      </g>
      <path d={d} fill="none" stroke={C.ice} strokeWidth={5} pathLength={1} strokeDasharray="1 1" strokeDashoffset={1 - p} strokeLinejoin="round" />
      <Label x={x0 + w} y={y0 + 60} anchor="end" color={C.quiet}>{xLabel.toUpperCase()}</Label>
      <Label x={x0} y={y0 - h - 30} color={C.quiet}>{yLabel.toUpperCase()}</Label>
    </Stage>
  );
};
