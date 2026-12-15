import React from 'react';
import { Stage, Label, C, CX } from './parts';
import { buildIn } from './wire';
import { clockState, clockDigits } from './timers';
import { theme } from '../theme';
import type { VisualProps } from './index';

/** A wireframe stopwatch: the hand sweeps and the digits count up to `seconds`, then stop dead. */
export const Clock: React.FC<VisualProps & { seconds: number; label: string }> = ({ localFrame, duration, seconds, label }) => {
  const cy = 470, r = 300, fps = theme.fps;
  const s = clockState(localFrame, fps, seconds, duration);
  const ring = buildIn(localFrame, 0, 9);
  // Callout pop when the clock stops: 0 -> 120% -> 100% over 8 frames.
  const since = localFrame - s.stopFrame;
  const pop = s.done ? (since < 4 ? 1 + 0.2 * (since / 4) : since < 8 ? 1.2 - 0.2 * ((since - 4) / 4) : 1) : 1;
  const ticks = s.dialSeconds === 10 ? 50 : 60;
  const rad = (deg: number) => ((deg - 90) * Math.PI) / 180;
  const hand = rad(s.handDeg);
  const digits = clockDigits(s.elapsed, seconds);
  return (
    <Stage>
      <g opacity={ring}>
        {/* crown and side button */}
        <rect x={CX - 34} y={cy - r - 70} width={68} height={40} rx={8} fill="none" stroke={C.bone} strokeWidth={3} />
        <line x1={CX} y1={cy - r - 30} x2={CX} y2={cy - r} stroke={C.bone} strokeWidth={3} />
        <circle cx={CX} cy={cy} r={r} fill="none" stroke={C.ice} strokeWidth={4} />
        <circle cx={CX} cy={cy} r={r - 18} fill="none" stroke={C.grid} strokeWidth={2} />
        {Array.from({ length: ticks }, (_, i) => {
          const major = i % (ticks / 10) === 0, a = rad((i / ticks) * 360);
          const r1 = r - 26, r2 = r1 - (major ? 34 : 14);
          return <line key={i} x1={CX + r1 * Math.cos(a)} y1={cy + r1 * Math.sin(a)} x2={CX + r2 * Math.cos(a)} y2={cy + r2 * Math.sin(a)}
            stroke={major ? C.bone : C.quiet} strokeWidth={major ? 4 : 2} opacity={major ? 1 : 0.5} />;
        })}
        {/* swept arc: the time used so far */}
        {s.elapsed > 0 && (
          <path d={`M ${CX} ${cy - (r - 70)} A ${r - 70} ${r - 70} 0 ${s.handDeg > 180 ? 1 : 0} 1 ${CX + (r - 70) * Math.cos(hand)} ${cy + (r - 70) * Math.sin(hand)}`}
            fill="none" stroke={C.amber} strokeWidth={10} opacity={0.35} strokeLinecap="round" />
        )}
        <line x1={CX} y1={cy} x2={CX + (r - 50) * Math.cos(hand)} y2={cy + (r - 50) * Math.sin(hand)} stroke={C.amber} strokeWidth={6} strokeLinecap="round" />
        <circle cx={CX} cy={cy} r={12} fill={C.amber} />
      </g>
      <rect x={CX - 150} y={cy + 55} width={300} height={130} rx={18} fill={C.bg} stroke={C.grid} strokeWidth={2} opacity={ring} />
      <g transform={`translate(${CX} ${cy + 150}) scale(${pop}) translate(${-CX} ${-(cy + 150)})`}>
        <Label x={CX} y={cy + 150} anchor="middle" color={s.done ? C.amber : C.white} size={110} opacity={ring}>{digits}<tspan fontSize={56}> s</tspan></Label>
      </g>
      <Label x={CX} y={cy + r + 110} anchor="middle" color={C.quiet} size={48} opacity={buildIn(localFrame, 6, 9)}>{label.toUpperCase()}</Label>
    </Stage>
  );
};
