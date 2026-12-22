import React from 'react';
import { C } from './parts';
import { FullStage, Big } from './Pitch';
import { TEAR_AT, type ElbowShot } from './pitcher';
import type { VisualProps } from './index';

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const out3 = (v: number) => 1 - (1 - clamp(v)) ** 3;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const X = 430, Y = 800; // joint centre; the forearm pivots on the outer (lower) side so the inner side opens
const PIV: [number, number] = [X + 10, Y + 78];

/** A long bone seen side-on, with wire lines along it. */
const Bone: React.FC<{ d: string; inner: string[] }> = ({ d, inner }) => (
  <g>
    <path d={d} fill="#0F1B2D" stroke={C.bone} strokeWidth={5} strokeLinejoin="round" />
    {inner.map((p, i) => <path key={i} d={p} fill="none" stroke={C.bone} strokeWidth={2} opacity={0.4} />)}
  </g>
);

/** Hex dumbbell seen end-on, hanging from the hand. */
const Dumbbell: React.FC<{ x: number; y: number; size: number; text?: string; swing: number }> = ({ x, y, size: s, text, swing }) => {
  const hex = (r: number) => Array.from({ length: 6 }, (_, i) => `${(r * Math.cos((i * Math.PI) / 3)).toFixed(1)},${(r * Math.sin((i * Math.PI) / 3)).toFixed(1)}`).join(' ');
  return (
    <g transform={`translate(${x} ${y}) rotate(${swing})`}>
      <line x1={0} x2={0} y1={0} y2={90} stroke={C.bone} strokeWidth={9} />
      <g transform={`translate(0 ${70 + 125 * s}) scale(${s})`}>
        <polygon points={hex(140)} fill="#0F1D33" stroke={C.ice} strokeWidth={8} strokeLinejoin="round" />
        <polygon points={hex(118)} fill="none" stroke={C.ice} strokeWidth={3} opacity={0.5} />
        {text && <Big x={0} y={26} size={text.length > 4 ? 76 : 84} mono color={C.amber}>{text}</Big>}
      </g>
    </g>
  );
};

/**
 * Inside the elbow, arm held out level with its inner side on top: a weight at the hand bends the joint sideways, so the
 * ligament across the top of the joint stretches. bend = the sideways pull on its own; load = weight drops on; tear = no muscles, half the weight, ligament
 * fails; clamp = the tear rewinds and forearm muscles wrap on; grow = muscle thickens, ligament does not.
 */
export const Elbow: React.FC<VisualProps & { shot: ElbowShot }> = ({ localFrame: f, duration: d, shot }) => {
  const tearF = Math.round(d * TEAR_AT);
  const since = f - tearF;
  let bend = 0, muscle = 0, torn = 0, heat = 0, zoom = 1, girth = 1, weight = 1, text: string | undefined, drop = 0;
  if (shot === 'bend') {
    const pull = out3(f / 16);
    bend = 15 * pull + 0.7 * Math.sin(f / 4); heat = 0.35 + 0.65 * pull; weight = 0; zoom = 1.02 + f * 0.0014;
  } else if (shot === 'load') {
    const hit = clamp((f - 8) / 5);
    drop = f < 8 ? -260 * (1 - f / 8) : 0;
    bend = 13 * hit + 3 * Math.sin((f - 8) / 3) * Math.exp(-Math.max(0, f - 8) / 12) * hit;
    heat = hit; muscle = 0.35; text = '40 lb'; zoom = 1 + f * 0.0009;
  } else if (shot === 'tear') {
    const strip = out3(f / 12);
    muscle = 0.35 * (1 - strip);
    weight = mix(1, 0.7, out3((f - 8) / 12)); text = f < 8 ? '40 lb' : f >= d * 0.8 ? 'half' : undefined; // "half" lands on the spoken word
    const strain = clamp((f - 14) / (tearF - 14));
    bend = mix(6, 15, strain ** 1.5) + strain * 0.5 * Math.sin(f * 2.2);
    torn = clamp(since / 4);
    if (torn) bend = 15 + 11 * out3(since / 7);
    heat = torn ? 0.25 : 0.4 + 0.6 * strain; zoom = 1.02 + f * 0.0009;
  } else if (shot === 'clamp') {
    const back = out3(f / (d * 0.4));
    torn = 1 - clamp(back * 1.4); bend = mix(26, 9, back);
    const c = out3((f - d * 0.45) / 9);
    muscle = c; bend = mix(bend, 3, c); heat = mix(0.8, 0.35, c); zoom = 1.08 - 0.05 * c + f * 0.0008; text = '40 lb';
  } else {
    const g = out3((f - 5) / (d * 0.5));
    muscle = 1; girth = 1 + 0.75 * g + 0.02 * Math.sin(f / 5); bend = 4; heat = 0.9; zoom = 1.06 + f * 0.0012; weight = 0;
  }
  const a = (bend * Math.PI) / 180;
  const rot = ([x, y]: [number, number]): [number, number] => {
    const dx = x - PIV[0], dy = y - PIV[1];
    return [PIV[0] + dx * Math.cos(a) - dy * Math.sin(a), PIV[1] + dx * Math.sin(a) + dy * Math.cos(a)];
  };
  // ligament: fixed on the upper-arm knob, moving with the forearm bone
  const A: [number, number] = [X - 48, Y - 92], B = rot([X + 112, Y - 62]);
  const fibres = Array.from({ length: 9 }, (_, i) => i - 4);
  const hand = rot([X + 415, Y]);
  const shiver = shot === 'tear' && !torn ? heat * 2 * Math.sin(f * 2.7) : 0;
  const belly = (off: number, g: number) => `M${X - 60} ${Y - 96} C${X + 60} ${Y - 110 - 95 * g + off} ${X + 200} ${Y - 60 - 100 * g + off} ${X + 385} ${Y - 26 + off * 0.2}`;
  const flash = torn && since >= 0 && since < 6 && shot === 'tear' ? 1 - since / 6 : 0;
  return (
    <FullStage shake={flash ? (f % 2 ? 16 : -16) * flash : 0}>
      <g transform={`translate(250 ${shot === 'grow' ? 790 : 670}) scale(${zoom * 1.06}) translate(${-X} ${-Y})`}>
        {/* arm outline: upper arm fixed, forearm bends */}
        <path d={`M-80 ${Y - 175} C120 ${Y - 190} 260 ${Y - 150} ${X - 30} ${Y - 130} M-80 ${Y + 170} C120 ${Y + 190} 280 ${Y + 150} ${X} ${Y + 118}`} fill="none" stroke={C.ice} strokeWidth={5} opacity={0.75} />
        {[-0.5, 0, 0.5].map((k) => <path key={k} d={`M-80 ${Y + k * 330} C120 ${Y + k * 350} 260 ${Y + k * 290} ${X - 50} ${Y + k * 240}`} fill="none" stroke={C.ice} strokeWidth={2} opacity={0.22} />)}
        {[60, 160, 260].map((x) => <path key={x} d={`M${x} ${Y - 172 + x * 0.09} Q${x + 42} ${Y} ${x} ${Y + 176 - x * 0.05}`} fill="none" stroke={C.ice} strokeWidth={2} opacity={0.22} />)}
        <Bone d={`M-80 ${Y - 48} L${X - 190} ${Y - 42} C${X - 120} ${Y - 42} ${X - 100} ${Y - 104} ${X - 50} ${Y - 108} C${X - 14} ${Y - 106} ${X - 8} ${Y - 70} ${X - 2} ${Y - 56} C${X + 12} ${Y - 10} ${X + 12} ${Y + 30} ${X - 2} ${Y + 66} C${X - 30} ${Y + 92} ${X - 80} ${Y + 78} ${X - 120} ${Y + 52} C${X - 150} ${Y + 40} ${X - 180} ${Y + 40} ${X - 200} ${Y + 40} L-80 ${Y + 44}Z`}
          inner={[`M-80 ${Y - 16} L${X - 180} ${Y - 14} C${X - 100} ${Y - 20} ${X - 60} ${Y - 60} ${X - 30} ${Y - 80}`, `M-80 ${Y + 16} L${X - 180} ${Y + 14} C${X - 100} ${Y + 16} ${X - 60} ${Y + 40} ${X - 24} ${Y + 56}`]} />
        <g transform={`rotate(${bend} ${PIV[0]} ${PIV[1]})`}>
          <path d={`M${X + 40} ${Y - 118} C${X + 150} ${Y - 135} ${X + 280} ${Y - 80} ${X + 385} ${Y - 56} C${X + 440} ${Y - 74} ${X + 500} ${Y - 60} ${X + 540} ${Y - 30} C${X + 560} ${Y} ${X + 545} ${Y + 36} ${X + 500} ${Y + 48} C${X + 450} ${Y + 62} ${X + 420} ${Y + 54} ${X + 385} ${Y + 52} C${X + 280} ${Y + 90} ${X + 150} ${Y + 135} ${X + 30} ${Y + 120}`} fill="none" stroke={C.ice} strokeWidth={5} opacity={0.75} />
          {[430, 470, 505].map((x) => <path key={x} d={`M${X + x} ${Y - 58} Q${X + x + 16} ${Y} ${X + x} ${Y + 50}`} fill="none" stroke={C.ice} strokeWidth={2.5} opacity={0.45} />)}
          {/* the two forearm bones: ulna on the inner (top) side, radius below */}
          <Bone d={`M${X + 22} ${Y - 62} C${X + 16} ${Y - 30} ${X + 22} ${Y - 14} ${X + 34} ${Y - 6} C${X + 120} ${Y - 14} ${X + 260} ${Y - 10} ${X + 380} ${Y - 8} L${X + 384} ${Y - 34} C${X + 260} ${Y - 46} ${X + 170} ${Y - 60} ${X + 118} ${Y - 74} C${X + 80} ${Y - 84} ${X + 36} ${Y - 80} ${X + 22} ${Y - 62}Z`} inner={[`M${X + 40} ${Y - 44} C${X + 160} ${Y - 40} ${X + 260} ${Y - 28} ${X + 378} ${Y - 22}`]} />
          <Bone d={`M${X + 24} ${Y + 14} C${X + 18} ${Y + 40} ${X + 20} ${Y + 60} ${X + 32} ${Y + 72} C${X + 70} ${Y + 74} ${X + 90} ${Y + 54} ${X + 130} ${Y + 48} C${X + 220} ${Y + 52} ${X + 300} ${Y + 44} ${X + 382} ${Y + 38} L${X + 384} ${Y + 6} C${X + 280} ${Y + 14} ${X + 200} ${Y + 20} ${X + 120} ${Y + 20} C${X + 80} ${Y + 14} ${X + 50} ${Y + 6} ${X + 24} ${Y + 14}Z`} inner={[`M${X + 40} ${Y + 42} C${X + 160} ${Y + 36} ${X + 260} ${Y + 32} ${X + 378} ${Y + 22}`]} />
        </g>
        {/* ligament */}
        <circle cx={(A[0] + B[0]) / 2} cy={(A[1] + B[1]) / 2} r={150} fill="url(#hot)" opacity={0.55 * heat} />
        {fibres.map((i) => {
          const o = i * 6.5, ax = A[0] + 4, ay = A[1] + o * 0.8 + 6, bx = B[0], by = B[1] + o * 0.8 + 4;
          if (!torn) return <path key={i} d={`M${ax} ${ay} Q${(ax + bx) / 2} ${(ay + by) / 2 - 16 + shiver} ${bx} ${by}`} fill="none" stroke={i % 2 ? '#FCD34D' : C.amber} strokeWidth={7} strokeLinecap="round" />;
          const q = 0.5 - 0.13 * torn + 0.03 * ((i * 7) % 3), curl = (14 + 6 * (Math.abs(i) % 3)) * torn;
          const m = (k: number): [number, number] => [mix(ax, bx, k), mix(ay, by, k) - 12];
          const p1 = m(q), p2 = m(1 - q + 0.02);
          return <g key={i} stroke={i % 2 ? '#FCD34D' : C.amber} strokeWidth={7} strokeLinecap="round" fill="none">
            <path d={`M${ax} ${ay} Q${p1[0] - 8} ${p1[1]} ${p1[0]} ${p1[1] - curl * (i % 2 ? 1 : -0.6)}`} />
            <path d={`M${bx} ${by} Q${p2[0] + 8} ${p2[1]} ${p2[0]} ${p2[1] - curl * (i % 2 ? -0.6 : 1)}`} />
          </g>;
        })}
        {/* forearm muscles across the inner side */}
        {muscle > 0 && (
          <g transform={`rotate(${bend * 0.7} ${PIV[0]} ${PIV[1]})`} opacity={shot === 'grow' ? 1 : muscle}>
            <path d={`${belly(-6, girth)} C${X + 240} ${Y - 30} ${X + 90} ${Y - 48} ${X - 60} ${Y - 96}Z`} fill={C.ice} fillOpacity={shot === 'grow' ? 0.16 : 0.24} stroke={C.ice} strokeWidth={6} strokeLinejoin="round" />
            {[0.12, 0.3, 0.48, 0.66, 0.84].map((k) => <path key={k} d={belly(0, girth * k - 0.35 * (1 - k))} fill="none" stroke={C.ice} strokeWidth={3.5} opacity={0.75} />)}
          </g>
        )}
        {shot === 'bend' && (() => { // the pull: a curved arrow past the hand
          const p = (deg: number): [number, number] => { const q = ((deg + bend * 0.4) * Math.PI) / 180; return [PIV[0] + 455 * Math.cos(q), PIV[1] - 150 + 455 * Math.sin(q)]; };
          const [x0, y0] = p(-14), [x1, y1] = p(6);
          return <g opacity={out3(f / 10) * (0.75 + 0.25 * Math.sin(f / 5))}>
            <path d={`M${x0} ${y0} A455 455 0 0 1 ${x1} ${y1}`} fill="none" stroke={C.white} strokeWidth={14} strokeLinecap="round" />
            <path d={`M${x1 - 34} ${y1 - 22} L${x1 - 4} ${y1 + 26} L${x1 + 32} ${y1 - 18}Z`} fill={C.white} />
          </g>;
        })()}
        {weight > 0 && <Dumbbell x={hand[0]} y={hand[1] + 40 + drop} size={weight} text={text} swing={shot === 'load' ? 9 * Math.sin((f - 8) / 5) * Math.exp(-Math.max(0, f - 8) / 22) : 2 * Math.sin(f / 9)} />}
        {flash > 0 && <circle cx={(A[0] + B[0]) / 2} cy={(A[1] + B[1]) / 2} r={120 + since * 60} fill="none" stroke={C.white} strokeWidth={16 * flash} opacity={flash} />}
      </g>
      {(shot === 'grow' || shot === 'clamp') && (
        <g>
          <Big x={60} y={330} size={80} anchor="start" color={C.ice} opacity={shot === 'clamp' ? muscle : out3(f / 7)}>Muscle</Big>
          {shot === 'grow' && <Big x={60} y={420} size={80} anchor="start" color={C.amber} opacity={out3((f - d * 0.5) / 7)}>Ligament</Big>}
        </g>
      )}
    </FullStage>
  );
};
