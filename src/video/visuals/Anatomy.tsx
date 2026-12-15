import React from 'react';
import { Stage, Label, Arrow, C } from './parts';
import { buildIn } from './wire';
import { stingerPose, nervePath, pointAlong, tiltPoint, NECK_BASE, type Pt } from './anatomy';
import type { VisualProps } from './index';

const FILL = '#0B1220';
/** Outlined tube: an ice outline around a dark core (clean diagram look, no see-through wires). */
const Tube: React.FC<{ pts: Pt[]; w: number }> = ({ pts, w }) => {
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0]} ${p[1]}`).join('');
  return (
    <g>
      <path d={d} fill="none" stroke={C.ice} strokeWidth={w + 8} strokeLinecap="round" strokeLinejoin="round" opacity={0.85} />
      <path d={d} fill="none" stroke={FILL} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" />
    </g>
  );
};

/** Close-up of head, neck, shoulders and arms with the neck bones and the nerve bundle to the right hand. */
export const Anatomy: React.FC<VisualProps & { region: 'neck-arm'; action?: 'none' | 'stretch' | 'hold' | 'fire'; label: string }> =
  ({ localFrame, action = 'none', label }) => {
    const p = action === 'stretch' ? buildIn(localFrame, 6, 22) : action === 'fire' || action === 'hold' ? 1 : 0;
    const pose = stingerPose(p);
    const d = pose.drop;
    const strands = [-12, 0, 12].map((o) => nervePath(pose, o));
    const tension = action === 'stretch' ? p : action === 'fire' || action === 'hold' ? 1 : 0;
    const pulse = 0.65 + 0.35 * Math.sin(localFrame / 5);
    const fireFlash = action === 'fire' ? Math.max(0, 1 - Math.max(0, localFrame - 6) / 10) : 0;
    const root = tiltPoint([574, 392], pose.tilt);
    const show = buildIn(localFrame, 0, 8);
    const line = (pts: Pt[]) => pts.map((q) => q.join(',')).join(' ');
    return (
      <Stage>
        <g opacity={show}>
          {/* torso + arms (left side fixed, right side drops) */}
          <path d={`M 495 455 C 420 462 330 478 292 512 L 330 1010 L 750 1010 L 788 ${512 + d} C 750 ${478 + d} 660 462 585 455 Z`}
            fill={FILL} stroke={C.ice} strokeWidth={4} strokeLinejoin="round" opacity={0.95} />
          <Tube pts={[[300, 520], [272, 715], [258, 900]]} w={74} />
          <Tube pts={[[790, 520 + d], [832, 715 + d], [848, 900 + d]]} w={74} />
          <circle cx={256} cy={925} r={34} fill={FILL} stroke={C.ice} strokeWidth={4} />
          <circle cx={850} cy={925 + d} r={34} fill={FILL} stroke={action === 'fire' ? C.amber : C.ice} strokeWidth={4} />
          {/* head + neck tip about the neck base */}
          <g transform={`rotate(${-pose.tilt} ${NECK_BASE[0]} ${NECK_BASE[1]})`}>
            <path d="M 497 340 L 495 458 L 585 458 L 583 340 Z" fill={FILL} stroke={C.ice} strokeWidth={4} />
            <ellipse cx={540} cy={240} rx={100} ry={125} fill={FILL} stroke={C.ice} strokeWidth={4} />
            {Array.from({ length: 7 }, (_, i) => (
              <rect key={i} x={522} y={352 + i * 14.5} width={36} height={10} rx={4} fill="none" stroke={C.bone} strokeWidth={2.5} opacity={0.9} />
            ))}
          </g>
          {/* nerve bundle (brachial plexus) */}
          {strands.map((s, i) => (
            <polyline key={i} points={line(s)} fill="none" stroke={fireFlash > 0.5 ? C.white : C.amber}
              strokeWidth={5 - 1.5 * tension} strokeLinecap="round" strokeLinejoin="round" opacity={action === 'none' || action === 'hold' ? pulse : 0.95} />
          ))}
          {action === 'fire' && [0, 0.33, 0.66].map((k) => {
            const [x, y] = pointAlong(strands[1], ((localFrame / 30) + k) % 1);
            return <g key={k}><circle cx={x} cy={y} r={26} fill={C.amber} opacity={0.35} /><circle cx={x} cy={y} r={11} fill={C.white} /></g>;
          })}
          {fireFlash > 0 && <circle cx={root[0]} cy={root[1]} r={40 + 120 * (1 - fireFlash)} fill="none" stroke={C.amber} strokeWidth={6} opacity={fireFlash} />}
          {(action === 'stretch' || action === 'hold') && p > 0.05 && (
            <g opacity={Math.min(1, p * 1.5)}>
              <Arrow x1={640} y1={110} x2={440} y2={110} color={C.amber} width={7} />
              <Arrow x1={900} y1={360 + d} x2={900} y2={500 + d} color={C.amber} width={7} />
            </g>
          )}
          <circle cx={root[0]} cy={root[1]} r={58 + 6 * Math.sin(localFrame / 6)} fill="none" stroke={C.amber} strokeWidth={4} strokeDasharray="14 10" />
        </g>
        <Label x={1040} y={270} anchor="end" color={C.amber} size={48} opacity={buildIn(localFrame, 6, 9)}>{label.toUpperCase()}</Label>
      </Stage>
    );
  };
