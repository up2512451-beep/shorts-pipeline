import React from 'react';
import { Stage, Label, C, CX } from './parts';
import { buildIn } from './wire';
import { niceMax, gaugeFraction, decimalsOf } from './timers';
import { theme } from '../theme';
import type { VisualProps } from './index';

/** A 240° gauge whose needle swings up to `value` with a small overshoot; the readout counts with it. */
export const Speedometer: React.FC<VisualProps & { value: number; unit: string; label: string; max?: number }> =
  ({ localFrame, value, unit, label, max }) => {
    const top = max ?? niceMax(value), cy = 450, r = 360;
    const ring = buildIn(localFrame, 0, 9);
    const f = gaugeFraction(Math.max(0, localFrame - 8), theme.fps, value / top);
    const start = -210, sweep = 240;
    const at = (frac: number, rr: number): [number, number] => {
      const a = ((start + sweep * frac) * Math.PI) / 180;
      return [CX + rr * Math.cos(a), cy + rr * Math.sin(a)];
    };
    const arc = (frac: number, rr: number) => {
      const [x0, y0] = at(0, rr), [x1, y1] = at(frac, rr);
      return `M ${x0} ${y0} A ${rr} ${rr} 0 ${sweep * frac > 180 ? 1 : 0} 1 ${x1} ${y1}`;
    };
    const step = top <= 10 ? 1 : top <= 30 ? 5 : top <= 60 ? 10 : top <= 150 ? 20 : top / 5;
    const ticks = Array.from({ length: Math.floor(top / step) + 1 }, (_, i) => i * step);
    const [nx, ny] = at(Math.max(0, f), r - 60);
    const shown = Math.min(value, Math.max(0, f * top));
    return (
      <Stage>
        <g opacity={ring}>
          <path d={arc(1, r)} fill="none" stroke={C.ice} strokeWidth={4} />
          <path d={arc(1, r - 30)} fill="none" stroke={C.grid} strokeWidth={2} />
          {f > 0.001 && <path d={arc(Math.min(1, f), r - 30)} fill="none" stroke={C.amber} strokeWidth={22} opacity={0.4} />}
          {ticks.map((t) => {
            const [x0, y0] = at(t / top, r - 8), [x1, y1] = at(t / top, r - 52), [lx, ly] = at(t / top, r - 100);
            return (
              <g key={t}>
                <line x1={x0} y1={y0} x2={x1} y2={y1} stroke={C.bone} strokeWidth={4} />
                <Label x={lx} y={ly + 14} anchor="middle" color={C.quiet} size={40}>{t}</Label>
              </g>
            );
          })}
          <line x1={CX} y1={cy} x2={nx} y2={ny} stroke={C.amber} strokeWidth={8} strokeLinecap="round" />
          <circle cx={CX} cy={cy} r={18} fill={C.amber} />
        </g>
        <Label x={CX} y={cy + 320} anchor="middle" color={C.white} size={130} opacity={ring}>
          {shown.toFixed(decimalsOf(value))}<tspan fontSize={60} fill={C.quiet}> {unit}</tspan>
        </Label>
        <Label x={CX} y={cy + 410} anchor="middle" color={C.quiet} size={48} opacity={buildIn(localFrame, 6, 9)}>{label.toUpperCase()}</Label>
      </Stage>
    );
  };
