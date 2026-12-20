import React from 'react';
import { Stage, Label, C, CX } from './parts';
import { buildIn } from './wire';
import { counterValue, counterText } from './timers';
import { theme } from '../theme';
import type { VisualProps } from './index';

/** A hero number that rolls up from 0 with an ease-out, plus a filling progress bar. */
export const Counter: React.FC<VisualProps & { value: number; unit: string; label: string; decimals?: number }> = ({ localFrame, value, unit, label, decimals }) => {
  const v = counterValue(localFrame, theme.fps, value);
  const p = value === 0 ? 1 : v / value;
  const barW = 700, y = 520;
  return (
    <Stage>
      <Label x={CX} y={y} anchor="middle" color={C.amber} size={200} opacity={buildIn(localFrame, 0, 8)}>
        {counterText(v, value, decimals)}<tspan fontSize={80} fill={C.quiet}> {unit}</tspan>
      </Label>
      <rect x={CX - barW / 2} y={y + 80} width={barW} height={14} rx={7} fill="none" stroke={C.grid} strokeWidth={2} />
      <rect x={CX - barW / 2} y={y + 80} width={barW * p} height={14} rx={7} fill={C.ice} />
      <Label x={CX} y={y + 200} anchor="middle" color={C.quiet} size={48} opacity={buildIn(localFrame, 6, 9)}>{label.toUpperCase()}</Label>
    </Stage>
  );
};
