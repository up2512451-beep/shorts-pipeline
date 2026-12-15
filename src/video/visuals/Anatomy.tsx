import React from 'react';
import { Stage, Label, Arrow, C } from './parts';
import { buildIn } from './wire';
import { stingerPose, nervePath, pointAlong, clavicleY, rightArm, NECK_BASE, NECK_ARM as G, VERTEBRAE, HAND, type Pt } from './anatomy';
import type { VisualProps } from './index';

const FILL = '#0B1220';
const path = (pts: Pt[]) => pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join('');
/** Outlined tube: an ice outline around a dark core (clean diagram look, no see-through wires). */
const Tube: React.FC<{ pts: Pt[]; w: number }> = ({ pts, w }) => (
  <g>
    <path d={path(pts)} fill="none" stroke={C.ice} strokeWidth={w + 8} strokeLinecap="round" strokeLinejoin="round" opacity={0.85} />
    <path d={path(pts)} fill="none" stroke={FILL} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" />
  </g>
);

/** Close-up of head, neck, shoulders and arms with the neck bones, clavicles and the nerve bundle to the right thumb. */
export const Anatomy: React.FC<VisualProps & { region: 'neck-arm'; action?: 'none' | 'stretch' | 'hold' | 'fire'; label: string }> =
  ({ localFrame, action = 'none', label }) => {
    const p = action === 'stretch' ? buildIn(localFrame, 6, 22) : action === 'fire' || action === 'hold' ? 1 : 0;
    const pose = stingerPose(p);
    const d = pose.drop;
    const strands = [-10, 0, 10].map((o) => nervePath(pose, o));
    const tension = action === 'stretch' ? p : action === 'fire' || action === 'hold' ? 1 : 0;
    const pulse = 0.65 + 0.35 * Math.sin(localFrame / 5);
    const fireFlash = action === 'fire' ? Math.max(0, 1 - Math.max(0, localFrame - 6) / 10) : 0;
    const root = strands[1][0];
    const show = buildIn(localFrame, 0, 8);
    const [nx, ny] = NECK_BASE;
    const tipL = G.shoulderL, tipR: Pt = [G.shoulderR[0], G.shoulderR[1] + d];
    const neckTop = G.head.cy + G.head.ry * 0.6;
    const nw = G.neckW / 2;
    const left = { shoulder: [1080 - rightArm(0).shoulder[0], rightArm(0).shoulder[1]] as Pt, elbow: [1080 - rightArm(0).elbow[0], rightArm(0).elbow[1]] as Pt, wrist: [1080 - rightArm(0).wrist[0], rightArm(0).wrist[1]] as Pt };
    const right = rightArm(d);
    // Trapezius slope: from the side of the neck (about C4) down to each shoulder tip, slightly concave.
    const trapL = `M ${nx - nw} ${VERTEBRAE[3].y} Q ${nx - nw - 40} ${tipL[1] - 6} ${tipL[0]} ${tipL[1]}`;
    const trapR = `M ${nx + nw} ${VERTEBRAE[3].y} Q ${nx + nw + 40} ${tipR[1] - 6} ${tipR[0]} ${tipR[1]}`;
    // Chest is about 0.67 of shoulder width (Winter: chest 0.174H vs shoulders 0.259H), so the arms hang outside it.
    const chestL = nx - 0.67 * (nx - tipL[0]), chestR = nx + 0.67 * (tipR[0] - nx);
    const torso = `M ${nx - nw} ${VERTEBRAE[3].y} Q ${nx - nw - 40} ${tipL[1] - 6} ${tipL[0]} ${tipL[1]} Q ${tipL[0] - 14} ${tipL[1] + 60} ${chestL} ${tipL[1] + 130} L ${chestL + 14} 1020 L ${chestR - 14} 1020 L ${chestR} ${tipR[1] + 130} Q ${tipR[0] + 14} ${tipR[1] + 60} ${tipR[0]} ${tipR[1]} Q ${nx + nw + 40} ${tipR[1] - 6} ${nx + nw} ${VERTEBRAE[3].y} Z`;
    const clav = (s: 1 | -1) => path(Array.from({ length: 13 }, (_, k) => {
      const x = nx + s * (12 + (k / 12) * (Math.abs(G.shoulderR[0] - nx) - 22));
      return [x, s > 0 ? clavicleY(x, d) : clavicleY(1080 - x, 0)] as Pt;
    }));
    const line = (pts: Pt[]) => pts.map((q) => q.join(',')).join(' ');
    return (
      <Stage>
        <g opacity={show} transform="translate(540 0) scale(0.92) translate(-540 0)">
          <path d={torso} fill={FILL} stroke={C.ice} strokeWidth={4} strokeLinejoin="round" opacity={0.95} />
          <path d={trapL} fill="none" stroke={C.ice} strokeWidth={3} opacity={0.5} />
          <path d={trapR} fill="none" stroke={C.ice} strokeWidth={3} opacity={0.5} />
          {/* clavicles (S-shaped collarbones) */}
          <path d={clav(-1)} fill="none" stroke={C.bone} strokeWidth={9} strokeLinecap="round" opacity={0.9} />
          <path d={clav(1)} fill="none" stroke={C.bone} strokeWidth={9} strokeLinecap="round" opacity={0.9} />
          <Tube pts={[left.shoulder, left.elbow, left.wrist]} w={G.armW} />
          <Tube pts={[right.shoulder, right.elbow, right.wrist]} w={G.armW} />
          <ellipse cx={1080 - HAND.cx} cy={HAND.cy} rx={HAND.rx} ry={HAND.ry} fill={FILL} stroke={C.ice} strokeWidth={4} />
          <ellipse cx={HAND.cx} cy={HAND.cy + d} rx={HAND.rx} ry={HAND.ry} fill={FILL} stroke={action === 'fire' ? C.amber : C.ice} strokeWidth={4} />
          {/* head + neck tip about the neck base */}
          <g transform={`rotate(${-pose.tilt} ${nx} ${ny})`}>
            <path d={`M ${nx - nw} ${neckTop} L ${nx - nw - 4} ${ny} L ${nx + nw + 4} ${ny} L ${nx + nw} ${neckTop} Z`} fill={FILL} stroke={C.ice} strokeWidth={4} />
            <ellipse cx={G.head.cx} cy={G.head.cy} rx={G.head.rx} ry={G.head.ry} fill={FILL} stroke={C.ice} strokeWidth={4} />
            {/* Adam's apple (C4-C5 level) */}
            <path d={`M ${nx - 10} ${G.adamsAppleY - 8} Q ${nx} ${G.adamsAppleY + 10} ${nx + 10} ${G.adamsAppleY - 8}`} fill="none" stroke={C.ice} strokeWidth={3} opacity={0.7} />
            {VERTEBRAE.map((v, i) => (
              <rect key={i} x={nx - v.w / 2} y={v.y - v.h / 2} width={v.w} height={v.h} rx={4} fill={i === 4 || i === 5 ? C.amber : 'none'}
                fillOpacity={i === 4 || i === 5 ? 0.25 : 0} stroke={i === 4 || i === 5 ? C.amber : C.bone} strokeWidth={2.5} opacity={0.95} />
            ))}
          </g>
          {/* nerve bundle (brachial plexus, C5-C6 upper trunk) */}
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
              <Arrow x1={620} y1={70} x2={430} y2={70} color={C.amber} width={7} />
              <Arrow x1={tipR[0] + 120} y1={tipR[1] - 90} x2={tipR[0] + 120} y2={tipR[1] + 40} color={C.amber} width={7} />
            </g>
          )}
          <circle cx={root[0]} cy={root[1]} r={44 + 5 * Math.sin(localFrame / 6)} fill="none" stroke={C.amber} strokeWidth={4} strokeDasharray="14 10" />
        </g>
        <Label x={1040} y={175} anchor="end" color={C.amber} size={48} opacity={buildIn(localFrame, 6, 9)}>{label.toUpperCase()}</Label>
      </Stage>
    );
  };
