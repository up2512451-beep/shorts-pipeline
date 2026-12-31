import React from 'react';
import { C } from './parts';
import { project, type P3 } from './wire';
import { Athlete } from './Athlete';
import { hull2 } from './body';
import { FullStage, Big } from './Pitch';
import { liftPose, hookK, strengthAt, weightAt, HOOK, CUT, LAND, SIZE, BULK, BASE, type LiftShot } from './lifter';
import type { Part } from './figure';
import type { VisualProps } from './index';

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const out3 = (v: number) => 1 - (1 - clamp(v)) ** 3;
const inOut = (v: number) => { const t = clamp(v); return t * t * (3 - 2 * t); };
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const shakeAt = (f: number, hit: number, amp: number) => (f >= hit && f < hit + 9 ? (f % 2 ? 1 : -1) * amp * (1 - (f - hit) / 9) : 0);
const CIRCLE = Array.from({ length: 41 }, (_, i) => (i / 40) * Math.PI * 2);

/** Real barbell sizes in px of a 5'2" lifter drawn 940 px tall (plate 450 mm, inside collars 1310 mm). */
const PLATE_R = 134, COLLAR = 372, PLATE_T = 25;

/** A lifter holding a loaded bar. `target` (body units, floor = 0) lands on `at` (screen). */
export const Rig: React.FC<{ k: number; plates: number; yaw: number; pitch: number; zoom: number; target: P3; at: [number, number]; giant?: boolean; highlight?: Part; glow?: number; jitter?: number; bend?: number }> =
  ({ k, plates, yaw, pitch, zoom, target, at, giant, highlight, glow, jitter = 0, bend = 26 }) => {
    const { joints, bar, floor } = liftPose(k);
    const u = giant ? 1 / SIZE : 1; // the same iron next to a bigger body
    const s = 2.3 / zoom;
    const P = (p: P3) => project([p[0], p[1] - floor, p[2]], yaw, pitch);
    const pts = (ps: P3[]) => ps.map((p) => P(p).map((v) => v.toFixed(1)).join(',')).join(' ');
    const c = project(target, yaw, pitch);
    const inner = COLLAR * u, rad = PLATE_R * u, th = PLATE_T * u, end = inner + plates * th + 50 * u;
    // the bar bows: the ends hang lower than the hands, and the plates never sink below the floor
    const sag = (z: number) => bend * u * (Math.min(1, Math.abs(z) / inner) ** 2);
    const y = (z: number) => Math.min(bar[1] + sag(z), floor - rad) ;
    const disc = (z: number, r: number): P3[] => CIRCLE.map((a) => [bar[0] + r * Math.cos(a), y(z) + r * Math.sin(a), z]);
    const plate = (z0: number, i: number, last: boolean) => (
      <g key={z0}>
        <polygon points={hull2([...disc(z0, rad), ...disc(z0 + th * 0.86, rad)].map(P)).map((q) => q.join(',')).join(' ')} fill="#1C1405" stroke={C.amber} strokeWidth={s * 1.3} strokeLinejoin="round" />
        <polygon points={pts(disc(z0 + th * 0.86, rad))} fill="#1C1405" stroke={C.amber} strokeWidth={s * (last ? 1.6 : 0.8)} />
        {last && <><polygon points={pts(disc(z0 + th * 0.86, rad * 0.78))} fill="none" stroke={C.amber} strokeWidth={s} opacity={0.7} /><polygon points={pts(disc(z0 + th * 0.86, rad * 0.3))} fill={C.amber} fillOpacity={0.25} stroke={C.amber} strokeWidth={s} /></>}
      </g>
    );
    const side = (sgn: 1 | -1) => Array.from({ length: plates }, (_, i) => (sgn > 0 ? inner + i * th : -inner - (plates - i) * th)).map((z, i, a) => plate(z, i, i === a.length - 1));
    const tube = (z0: number, z1: number, w: number) => { const n = 16, p = Array.from({ length: n + 1 }, (_, i): P3 => { const z = mix(z0, z1, i / n); return [bar[0], y(z), z]; }); return (
      <g><polyline points={pts(p)} fill="none" stroke={C.bone} strokeWidth={w} strokeLinecap="round" /><polyline points={pts(p)} fill="none" stroke="#0A1525" strokeWidth={w * 0.45} strokeLinecap="round" /></g>
    ); };
    const floorLines = Array.from({ length: 9 }, (_, i) => (i - 4) * 220);
    return (
      <g transform={`translate(${at[0] - c[0] * zoom + jitter} ${at[1] - c[1] * zoom}) scale(${zoom})`}>
        <g opacity={0.35} stroke={C.ice} strokeWidth={s} fill="none">
          {floorLines.map((z) => <polyline key={`z${z}`} points={pts([[-500, floor, z], [420, floor, z]])} />)}
          {[-500, -270, -40, 190, 420].map((x) => <polyline key={`x${x}`} points={pts([[x, floor, -880], [x, floor, 880]])} />)}
        </g>
        {side(-1)}
        <Athlete pose="stand" joints={joints} yaw={yaw} pitch={pitch} cx={0} groundY={0} strokeScale={2 / zoom} bright bulk={giant ? BULK : BASE} highlight={highlight} glow={glow}
          held={tube(-inner, inner, 15 * u)} />
        {tube(inner, end, 20 * u)}
        {side(1)}
      </g>
    );
  };

/** A standing body `h` px tall with its feet on (x, y). Static, so React can skip redrawing it. */
const Man: React.FC<{ x: number; y: number; h: number; bulk?: number; yaw?: number; opacity?: number }> = React.memo(({ x, y, h, bulk = BASE, yaw = -1.15, opacity = 1 }) => (
  <g transform={`translate(${x} ${y}) scale(${h / 940})`}>
    <Athlete pose="stand" yaw={yaw} pitch={0.04} cx={0} groundY={0} strokeScale={(h < 400 ? 1.35 : 1.7) * (940 / h)} bright bulk={bulk} opacity={opacity} />
  </g>
));

/** Plates lying flat in a pile, base at (x, y). */
const Pile: React.FC<{ x: number; y: number; n: number }> = ({ x, y, n }) => (
  <g stroke={C.amber} strokeWidth={5} fill="#1C1405">
    {Array.from({ length: n }, (_, i) => { const top = y - 18 - (i + 1) * 36; return (
      <g key={i}><path d={`M${x - 140} ${top} V${top + 34} A140 26 0 0 0 ${x + 140} ${top + 34} V${top}`} /><ellipse cx={x} cy={top} rx={140} ry={26} />
        {i === n - 1 && <><ellipse cx={x} cy={top} rx={104} ry={18} fill="none" strokeWidth={3} opacity={0.7} /><ellipse cx={x} cy={top} rx={34} ry={7} fill={C.amber} /></>}</g>
    ); })}
  </g>
);

export const BEAM_Y = 1085, PIVOT_X = 510;
/** A seesaw: children ride on it. Tilt in degrees, negative = left side down. */
export const Seesaw: React.FC<{ tilt: number; children: React.ReactNode }> = ({ tilt, children }) => (
  <g>
    <path d={`M${PIVOT_X} ${BEAM_Y + 8} L${PIVOT_X - 70} ${BEAM_Y + 125} H${PIVOT_X + 70}Z`} fill="#0A1525" stroke={C.bone} strokeWidth={6} strokeLinejoin="round" />
    <g transform={`rotate(${tilt} ${PIVOT_X} ${BEAM_Y})`}>
      {children}
      <rect x={PIVOT_X - 455} y={BEAM_Y - 9} width={910} height={18} rx={9} fill={C.bone} />
    </g>
  </g>
);

/** Drops on frame `at`: falls in fast, stops dead. null before it appears. */
export const fall = (f: number, at: number, from = 620): number | null => (f < at - 7 ? null : f >= at ? 0 : -from * (1 - ((f - at + 7) / 7) ** 2));

/** Seesaw tilt: starts left-side down and levels as bodies land; each landing rocks it a little. */
export const tiltFor = (f: number, hits: number[], share: (i: number) => number): number => {
  let done = 0, rock = 0;
  hits.forEach((h, i) => { if (f >= h) { done += share(i) * out3((f - h) / 6); rock += 1.1 * Math.sin((f - h) / 2.2) * Math.exp(-(f - h) / 6); } });
  return -9 * (1 - done) + rock;
};

/** Cut thigh: a wire tube rising from a muscle cross-section filled with fibre bundles at a fixed spacing. */
const Thigh: React.FC<{ x: number; y: number; r: number; lit: number; h: number }> = ({ x, y, r, lit, h }) => {
  const q = 0.62, gap = 30, dots: [number, number][] = [];
  for (let i = -12; i <= 12; i++) for (let j = -12; j <= 12; j++) { const a = (i + (j % 2 ? 0.5 : 0)) * gap, b = j * gap * 0.87; if (Math.hypot(a, b) < r - 11) dots.push([a, b]); }
  return (
    <g transform={`translate(${x} ${y})`}>
      <g stroke={C.ice} fill="none" strokeWidth={3} opacity={0.6}>
        {[-1, -0.6, -0.2, 0.2, 0.6, 1].map((k) => <path key={k} d={`M${r * k} 0 C${r * k * 1.08} ${-h * 0.4} ${r * k * 1.12} ${-h * 0.7} ${r * k * 1.18} ${-h}`} />)}
        {[0.25, 0.5, 0.75, 1].map((t) => <path key={t} d={`M${-r * (1 + 0.18 * t)} ${-h * t} A${r * (1 + 0.18 * t)} ${r * q * 0.7} 0 0 0 ${r * (1 + 0.18 * t)} ${-h * t}`} opacity={1 - t * 0.5} />)}
      </g>
      <ellipse rx={r} ry={r * q} fill="#0A1525" stroke={C.ice} strokeWidth={7} />
      {dots.map(([a, b], i) => <ellipse key={i} cx={a} cy={b * q} rx={10.5} ry={7.5} fill={C.ice} opacity={0.25 + 0.75 * clamp(lit * 1.3 - (Math.hypot(a, b) / r) * 0.3)} />)}
    </g>
  );
};

/**
 * Deadlift story in full-frame shots: a 132 lb lifter rips 661 lb, a giant pulls more but fewer times himself, then a body
 * grows to show strength going up 4x while weight goes up 8x.
 */
export const Lift: React.FC<VisualProps & { shot: LiftShot }> = ({ localFrame: f, duration: d, shot }) => {
  const chest: P3 = [30, -430, 0];
  switch (shot) {
    case 'hook': {
      const strain = f < HOOK.lock ? 5 * Math.sin(f * 2.4) : 1.6 * Math.sin(f * 1.9);
      if (f < HOOK.cut) return (
        <FullStage shake={shakeAt(f, HOOK.lock, 20)}>
          <Rig k={hookK(f)} plates={7} yaw={-1.12 + f * 0.003} pitch={0.07} zoom={1.02 + f * 0.0035} target={[30, -400, 0]} at={[520, 950]} jitter={strain} />
          <Big x={60} y={330} size={104} anchor="start">5x his weight.</Big>
        </FullStage>
      );
      const g = f - HOOK.cut, st = f - HOOK.stamp;
      return (
        <FullStage shake={shakeAt(f, HOOK.stamp, 14)}>
          <Rig k={1} plates={7} yaw={-0.62 - g * 0.0035} pitch={-0.05} zoom={1.38 + g * 0.004} target={[60, -430, 190]} at={[575, 1010]} jitter={2.2 * Math.sin(f * 1.9)} />
          {st >= 0 && <Big x={60} y={350} size={150 * (1 + 0.25 * (1 - out3(st / 5)))} anchor="start" mono color={C.amber}>661 lb</Big>}
        </FullStage>
      );
    }
    case 'five': {
      const cut = Math.round(d * CUT.five);
      if (f < cut) return (
        <FullStage>
          <Rig k={1} plates={7} yaw={-1.35 + f * 0.012} pitch={0.03} zoom={1.12 + f * 0.007} target={[20, -620, 0]} at={[520, 760]} jitter={1.8 * Math.sin(f * 1.9)} />
        </FullStage>
      );
      const hits = LAND.five.map((a) => Math.round(a * d)), n = hits.filter((h) => f >= h).length;
      return (
        <FullStage shake={shakeAt(f, hits[4], 12)}>
          <Seesaw tilt={tiltFor(f, hits, () => 0.2)}>
            <Pile x={225} y={BEAM_Y} n={7} />
            <Big x={225} y={BEAM_Y - 330} size={84} mono color={C.amber}>661 lb</Big>
            {hits.map((h, i) => { const y = fall(f, h, 180); return y === null ? null : <Man key={i} x={600 + i * 82} y={BEAM_Y - 8 + y} h={330} />; })}
          </Seesaw>
          {n > 0 && <Big x={764} y={620} size={170 * (1 + 0.2 * (1 - out3((f - hits[n - 1]) / 4)))} color={C.ice}>{`${n}x`}</Big>}
        </FullStage>
      );
    }
    case 'giant': {
      const at = 16, y = fall(f, at), near = f >= d * CUT.giant, z = near ? 1.5 + 0.0015 * (f - d * CUT.giant) : 1 + 0.0009 * f, hop = f >= at ? -46 * Math.max(0, Math.sin(clamp((f - at) / 9) * Math.PI)) : 0;
      return (
        <FullStage shake={shakeAt(f, at, 26)}>
          <g transform={`translate(${near ? 565 : 520} ${near ? 800 : 1180}) scale(${z}) translate(-520 ${near ? -620 : -1180})`}>
            <line x1={-100} x2={1180} y1={1180} y2={1180} stroke={C.ice} strokeWidth={4} opacity={0.5} />
            <Man x={mix(520, 285, out3((f - at + 5) / 6))} y={1180 + hop} h={690} />
            {y !== null && <Man x={680} y={1180 + y * 1.6} h={690 * SIZE} bulk={BULK} yaw={-1.2} />}
            {f >= at && f < at + 10 && <ellipse cx={680} cy={1184} rx={140 + (f - at) * 45} ry={16 + (f - at) * 4} fill="none" stroke={C.white} strokeWidth={8 * (1 - (f - at) / 10)} />}
          </g>
        </FullStage>
      );
    }
    case 'pull': {
      const cut = Math.round(d * CUT.pull);
      if (f < cut) return (
        <FullStage shake={shakeAt(f, 34, 22)}>
          <Rig giant k={f < 8 ? 0.02 : mix(0.02, 1, inOut((f - 8) / 26))} plates={12} yaw={-1.08} pitch={0.06} zoom={1.02 + f * 0.002} target={chest} at={[520, 985]} jitter={(f < 34 ? 5 : 2) * Math.sin(f * 2.2)} bend={40} />
          {f > 16 && <Big x={60} y={350} size={130} anchor="start" mono color={C.amber}>1,124 lb</Big>}
        </FullStage>
      );
      const hits = LAND.pull.map((a) => Math.round(a * d)), n = hits.filter((h) => f >= h).length, h = 330 * SIZE;
      return (
        <FullStage shake={n ? shakeAt(f, hits[n - 1], 14) : 0}>
          <defs><clipPath id="legs"><rect x={-300} y={-h * 0.5} width={600} height={h} /></clipPath></defs>
          <Seesaw tilt={tiltFor(f, hits, (i) => (i < 2 ? 0.4 : 0.2))}>
            <Pile x={225} y={BEAM_Y} n={12} />
            <Big x={262} y={BEAM_Y - 510} size={68} mono color={C.amber}>1,124 lb</Big>
            {hits.map((hit, i) => { const y = fall(f, hit, 180); return y === null ? null : (
              <g key={i} transform={`translate(${620 + i * 142} ${BEAM_Y - 8 + y})`} >
                {i === 2 ? <><g clipPath="url(#legs)"><Man x={0} y={0} h={h} bulk={BULK} /></g><line x1={-62} x2={62} y1={-h * 0.5} y2={-h * 0.5} stroke={C.white} strokeWidth={5} strokeDasharray="14 10" /></> : <Man x={0} y={0} h={h} bulk={BULK} />}
              </g>
            ); })}
          </Seesaw>
          {n > 0 && <Big x={740} y={500} size={170 * (1 + 0.2 * (1 - out3((f - hits[n - 1]) / 4)))} color={C.ice}>{['1x', '2x', '2.5x'][n - 1]}</Big>}
        </FullStage>
      );
    }
    case 'grow': {
      const cut = Math.round(d * CUT.grow);
      if (f < cut) return (
        <FullStage>
          <Rig giant k={0.2 + 0.05 * Math.sin(f / 7)} plates={12} yaw={-0.95 - f * 0.003} pitch={0.04} zoom={1.45 + f * 0.005} target={[70, -480, 0]} at={[520, 760]} jitter={5 * Math.sin(f * 2.3)} bend={40} />
        </FullStage>
      );
      const g = f - cut, s = 1 + inOut((g - 5) / (d - cut - 8)), base = 1180, h = 450;
      return (
        <FullStage>
          <line x1={-100} x2={1180} y1={base} y2={base} stroke={C.ice} strokeWidth={4} opacity={0.5} />
          {[1, 2].map((m) => <g key={m} opacity={s >= m - 0.02 ? 1 : 0.35}><line x1={150} x2={930} y1={base - h * m} y2={base - h * m} stroke={C.white} strokeWidth={4} strokeDasharray="18 14" opacity={0.6} /><Big x={60} y={base - h * m + 24} size={72} anchor="start" mono>{`${m}x`}</Big></g>)}
          <Man x={560} y={base} h={h} opacity={s > 1.02 ? 0.3 : 1} />
          <g transform={`translate(560 ${base}) scale(${s})`}><Man x={0} y={0} h={h} /></g>
        </FullStage>
      );
    }
    case 'area': {
      const s = inOut((f - 4) / 22), lit = clamp((f - d * 0.3) / (d * 0.35)), four = f - Math.round(d * 0.69);
      return (
        <FullStage shake={shakeAt(f, Math.round(d * 0.69), 8)}>
          <Thigh x={205} y={1010} r={118} h={330} lit={0.75} />
          <Thigh x={630} y={960} r={mix(118, 236, s)} h={mix(330, 560, s)} lit={0.35 + 0.65 * lit} />
          {four < 0 && <Big x={60} y={330} size={84} anchor="start" opacity={out3(f / 7)}>Inside his thigh</Big>}
          {four >= 0 && <Big x={60} y={350} size={150 * (1 + 0.2 * (1 - out3(four / 5)))} anchor="start" color={C.ice}>4x stronger</Big>}
        </FullStage>
      );
    }
    case 'mass': {
      const hits = LAND.mass.map((a) => Math.round(a * d)), n = hits.filter((h) => f >= h).length, h = 300;
      return (
        <FullStage shake={n ? shakeAt(f, hits[n - 1], 6 + n) : 0}>
          <Seesaw tilt={tiltFor(f, hits, () => 0.125)}>
            <Man x={235} y={BEAM_Y - 8} h={h * 2} />
            {n >= 4 && <line x1={575} x2={935} y1={BEAM_Y - 16 - h} y2={BEAM_Y - 16 - h} stroke={C.bone} strokeWidth={8} strokeLinecap="round" />}
            {hits.map((hit, i) => { const y = fall(f, hit, 180); return y === null ? null : <Man key={i} x={626 + (i % 4) * 86} y={BEAM_Y - 8 - (i > 3 ? h + 12 : 0) + y} h={h} />; })}
          </Seesaw>
          {n > 0 && <Big x={60} y={350} size={150 * (1 + 0.15 * (1 - out3((f - hits[n - 1]) / 4)))} anchor="start" color={C.amber}>{n < 8 ? `${n}x` : '8x heavier'}</Big>}
        </FullStage>
      );
    }
    case 'race': {
      const s = 1 + inOut((f - 3) / (d * 0.78)), base = 1170, unit = 88;
      const col = (x: number, v: number, color: string, name: string) => {
        const h = v * unit;
        return <g><rect x={x - 90} y={base - h} width={180} height={h} fill={color} fillOpacity={0.2} stroke={color} strokeWidth={7} />
          {Array.from({ length: Math.floor(v - 0.001) }, (_, i) => <line key={i} x1={x - 90} x2={x + 90} y1={base - (i + 1) * unit} y2={base - (i + 1) * unit} stroke={color} strokeWidth={4} opacity={0.7} />)}
          <Big x={x} y={base - h - 32} size={64} color={color}>{name}</Big></g>;
      };
      return (
        <FullStage>
          <line x1={-100} x2={1180} y1={base} y2={base} stroke={C.ice} strokeWidth={4} opacity={0.5} />
          {col(195, strengthAt(s), C.ice, 'Strength')}
          {col(790, weightAt(s), C.amber, 'Weight')}
          <g transform={`translate(490 ${base}) scale(${s})`}><Man x={0} y={0} h={300} /></g>
        </FullStage>
      );
    }
    case 'arms': return (
      <FullStage>
        <Rig k={0.02 + 0.9 * inOut((f - 8) / (d * 0.8))} plates={7} yaw={-0.7 - f * 0.004} pitch={0.05} zoom={1.35 + f * 0.002} target={[70, -mix(330, 560, inOut((f - 8) / (d * 0.8))), 0]} at={[500, 780]} highlight="arms" glow={0.85 + 0.15 * Math.sin(f / 4)} jitter={2 * Math.sin(f * 2)} />
      </FullStage>
    );
    case 'final': {
      const cut = Math.round(d * CUT.final);
      if (f < cut) { const k = (a: number) => mix(0.05, 1, inOut((f - a) / 12)), z = 0.47 + f * 0.0006; return (
        <FullStage>
          <Rig giant k={k(0)} plates={12} yaw={-1.2} pitch={0.05} zoom={z * SIZE} target={[0, 0, 0]} at={[620, 800]} jitter={1.5 * Math.sin(f * 2)} />
          <Rig k={k(2)} plates={7} yaw={-1.2} pitch={0.05} zoom={z} target={[0, 0, 0]} at={[400, 1190]} jitter={1.2 * Math.sin(f * 1.8)} />
        </FullStage>
      ); }
      // ends on frame 0 of the hook: same camera, bar just off the floor
      const g = f - cut, n = d - cut, e = out3(g / (n * 0.7));
      return (
        <FullStage>
          <Rig k={mix(1, hookK(0), inOut((g - 14) / (n - 18)))} plates={7} yaw={-1.12 - 0.35 * (1 - e)} pitch={0.07} zoom={mix(1.3, 1.02, e)} target={[30, mix(-560, -400, e), 0]} at={[520, 950]} jitter={3 * Math.sin(f * 2.4)} />
        </FullStage>
      );
    }
  }
};
