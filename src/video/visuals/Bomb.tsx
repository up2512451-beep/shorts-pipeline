import React from 'react';
import { C } from './parts';
import { type P3 } from './wire';
import { FullStage, Big, Ball, Football, Orange, Thrower, shakeAt } from './Pitch';
import { Seesaw, fall, tiltFor, BEAM_Y } from './Lift';
import { bodySurfaces, bodyFloor } from './body';
import { pitchJoints, LAYBACK_T } from './pitcher';
import { flight, yards, pushed, HOOK, CUT, CHAIN, WEIGH, PUSH, THROWS, DRAG, TARGET, BEST, PASS, NEED, type BombShot } from './bomb';
import type { VisualProps } from './index';

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const out3 = (v: number) => 1 - (1 - clamp(v)) ** 3;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ORANGE = '#FB923C';

/** Field from above, camera riding with the ball toward the 100-yard line. `to` = where it comes down. */
const Field: React.FC<{ f: number; land: number; to: number; orange?: boolean; from?: number; gap?: boolean; retry?: number; top?: number }> = ({ f, land, to, orange, from = 40, gap, retry, top = 0 }) => {
  const y = yards(f, land, to, from), k = clamp(f / land), px = 17, by = 890 + top;
  const over = orange && y >= TARGET - 6;
  // height above the grass: the ball swells mid-flight and drops back
  const size = 1 + 0.32 * Math.sin(Math.PI * clamp(mix(0.35, 1, k)));
  const hop = f > land ? 40 * Math.abs(Math.sin((f - land) / 7)) * Math.exp(-(f - land) / 12) : 0;
  const nudge = retry && f > retry - 12 && f < retry + 14 ? 62 * Math.sin(Math.PI * clamp((f - retry + 12) / 26)) : 0;
  const nose = by - (orange ? 150 : 250) - 10; // the ball's tip marks the distance
  const lineY = (yd: number) => nose - (yd - y) * px;
  const glow = f >= land ? Math.max(Math.exp(-(f - land) / 14), retry && f >= retry ? Math.exp(-(f - retry) / 14) : 0) : 0;
  const wall = lineY(TARGET), cross = orange ? Math.exp(-(((y - TARGET) / 1.2) ** 2)) : 0;
  const push = 1 + 0.0009 * Math.max(0, f - land);
  return (
    <g transform={`translate(540 ${wall}) scale(${push}) translate(-540 ${-wall})`}>
      {Array.from({ length: 13 }, (_, i) => i * 10 + 10).filter((yd) => yd !== TARGET && lineY(yd) > -40 && lineY(yd) < 1960).map((yd) => (
        <g key={yd} opacity={0.55}>
          <line x1={0} x2={1080} y1={lineY(yd)} y2={lineY(yd)} stroke={C.ice} strokeWidth={4} opacity={0.6} />
          {yd < TARGET && <Big x={60} y={lineY(yd) - 18} size={60} anchor="start" mono color={C.ice}>{yd}</Big>}
          {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((h) => <g key={h}><line x1={330} x2={360} y1={lineY(yd + h)} y2={lineY(yd + h)} stroke={C.ice} strokeWidth={3} opacity={0.5} /><line x1={720} x2={750} y1={lineY(yd + h)} y2={lineY(yd + h)} stroke={C.ice} strokeWidth={3} opacity={0.5} /></g>)}
        </g>
      ))}
      <rect x={0} y={wall - 26} width={1080} height={52} fill={C.amber} opacity={0.12 + 0.3 * Math.max(glow, cross)} />
      <line x1={0} x2={1080} y1={wall} y2={wall} stroke={C.amber} strokeWidth={9} />
      <Big x={orange ? 60 : 880} y={wall - 34} size={84} color={C.amber} anchor={orange ? 'start' : 'end'} mono>100 YD</Big>
      {f < land && [-0.6, -0.2, 0.2, 0.6].map((o) => <line key={o} x1={540 + o * 150} x2={540 + o * 150} y1={by + 150} y2={by + 150 + 500 * (1 - k * 0.6)} stroke={orange ? ORANGE : C.ice} strokeWidth={6} opacity={0.4} />)}
      {f >= land && f < land + 12 && <circle cx={540} cy={by} r={170 + (f - land) * 26} fill="none" stroke={C.white} strokeWidth={12 * (1 - (f - land) / 12)} />}
      {orange ? <Orange x={540} y={by} r={150 * size} spin={0.4 + Math.min(f, land) * 0.14} stroke={3.4} />
        : <Football x={540} y={by - nudge - hop} len={500 * size} angle={-90 + (f > land ? 5 * Math.sin((f - land) / 6) * Math.exp(-(f - land) / 26) : 0)} spin={0.3 + Math.min(f, land) * 0.42 + Math.max(0, f - land) * 0.012} stroke={3.4} />}
      <Big x={540} y={by - nudge - hop + 62} size={orange ? 130 : 180} mono color={over || f >= land ? C.white : orange ? ORANGE : C.ice}>{orange && f >= land ? '~100' : Math.round(y)}</Big>
      {gap && f > land + 6 && <g opacity={out3((f - land - 6) / 10)}>
        <line x1={190} x2={190} y1={wall + 8} y2={nose} stroke={C.white} strokeWidth={7} /><line x1={160} x2={220} y1={nose} y2={nose} stroke={C.white} strokeWidth={7} />
        <Big x={230} y={(wall + nose) / 2 + 26} size={64} anchor="start" mono>10 short</Big>
      </g>}
    </g>
  );
};

/** Quarterback throw: no leg kick, so it starts from the planted stride. */
const HALF = -0.45;

export const Bomb: React.FC<VisualProps & { shot: BombShot }> = ({ localFrame: f, duration: d, shot }) => {
  const body = (t: number) => { const j = pitchJoints(t); return { j, floor: bodyFloor(bodySurfaces(j, 'football')) }; };
  switch (shot) {
    case 'hook': {
      if (f < HOOK.cut) { const t = -0.06 + (f / HOOK.release) * 0.06, { j } = body(t); return (
        <FullStage>
          <Thrower t={t} kind="football" kit="football" yaw={-0.45} pitch={0.05} zoom={1.62 + f * 0.012} target={j.shoulderL} at={[640, 1010]} heat={0.5 * clamp(1 - f / 10)} />
          <Big x={60} y={330} size={104} anchor="start">Never 100.</Big>
        </FullStage>
      ); }
      const g = f - HOOK.cut, land = HOOK.land - HOOK.cut;
      return (
        <FullStage shake={shakeAt(f, HOOK.land, 22) + shakeAt(f, HOOK.retry, 14)}>
          <Field f={g} land={land} to={BEST} from={45} retry={HOOK.retry - HOOK.cut} />
          <Big x={60} y={330} size={104} anchor="start" opacity={1 - clamp((f - 70) / 6)}>Never 100.</Big>
        </FullStage>
      );
    }
    case 'best': {
      const cut = Math.round(d * CUT.best);
      if (f < cut) { const t = HALF - 0.12 + (f / 40) * (0.12 - HALF), { floor } = body(t); return (
        <FullStage>
          <Thrower t={Math.min(t, 0.4)} kind="football" kit="football" yaw={-0.35 - f * 0.003} pitch={0.08} zoom={1.15 + f * 0.0035} target={[60, floor - 470, 0]} at={[490, 860]} />
        </FullStage>
      ); }
      return <FullStage shake={shakeAt(f - cut, 34, 14)}><Field f={f - cut} land={34} to={BEST} from={25} gap top={30} /></FullStage>;
    }
    case 'orange': {
      const cut = Math.round(d * CUT.orange);
      if (f < cut) { const t = -0.2 + Math.max(0, f - 6) / 90 + (f > 20 ? (f - 20) / 40 : 0), { j } = body(t); return (
        <FullStage>
          <Thrower t={t} kind="orange" yaw={-0.45 - f * 0.002} pitch={0.05} zoom={1.7 + f * 0.01} target={[j.shoulderL[0] - 10, j.shoulderL[1], 0]} at={[600, 980]} />
        </FullStage>
      ); }
      const g = f - cut, land = 30;
      return <FullStage shake={shakeAt(g, 22, 20)}><Field f={g} land={land} to={TARGET + 4} from={45} orange /></FullStage>;
    }
    case 'ask': {
      const k = out3(f / (d * 0.65)), t = mix(0.3, LAYBACK_T, out3(f / (d * 0.55))), { j, floor } = body(t);
      const target: P3 = [mix(0, j.wristL[0], k), mix(floor - 480, j.wristL[1], k), mix(0, j.wristL[2], k)];
      return (
        <FullStage>
          <Thrower t={t} kind="football" kit="football" yaw={mix(-0.35, -0.7, k)} pitch={0.07} zoom={mix(1.15, 2.6, k) + f * 0.002} target={target} at={[560, 800]} heat={0} />
          <circle cx={450} cy={800} r={mix(460, 270, k)} fill="none" stroke={C.amber} strokeWidth={6} strokeDasharray="26 16" opacity={k} transform={`rotate(${f} 450 800)`} />
        </FullStage>
      );
    }
    case 'chain': {
      // one full whip, then the same throw again slowly with the speed handed from joint to joint
      const cut = Math.round(d * CUT.chain);
      if (f < cut) { const t = Math.min(0.3, -0.2 + (f / 22) * 0.2), { j } = body(t); return (
        <FullStage>
          <Thrower t={t} kind="football" kit="football" yaw={-0.45} pitch={0.05} zoom={1.45 + f * 0.004} target={[j.shoulderL[0], j.shoulderL[1], 0]} at={[600, 960]} />
        </FullStage>
      ); }
      let k = 0; for (let i = 0; i < 3; i++) k += clamp((f - CHAIN[i] * d) / ((CHAIN[i + 1] - CHAIN[i]) * d));
      const done = f - Math.round(CHAIN[3] * d), t = done > 0 ? Math.min(0.04, done / 200) : mix(-0.2, 0, clamp((f - cut) / (CHAIN[3] * d - cut)) ** 0.8), { j, floor } = body(t);
      return (
        <FullStage>
          <Thrower t={t} kind="football" kit="football" yaw={-0.45} pitch={0.06} zoom={1.05 + (f - cut) * 0.0014} target={[mix(30, j.shoulderL[0], 0.6), floor - 500, 0]} at={[560, 950]} chain={k} />
        </FullStage>
      );
    }
    case 'mass': {
      const cut = Math.round(d * CUT.mass);
      if (f >= cut) {
        // same push, two balls: a = F / m, so the baseball covers three times the ground
        const second = f >= PUSH[1] * d, go = Math.round(PUSH[second ? 1 : 0] * d), len = d * (second ? 0.17 : 0.15), u = clamp((f - go) / len), reset = second ? 1 : 0;
        const base = 930, run = 430, yA = base - run * pushed(u, 1), yB = base - run * pushed(u, 3), throb = f < go ? 8 * Math.sin(f / 3) : 0;
        const arrow = (x: number, y: number) => <path d={`M${x - 26} ${y + 155 + throb} V${y + 60 + throb} H${x - 62} L${x} ${y + throb} L${x + 62} ${y + 60 + throb} H${x + 26} V${y + 155 + throb}Z`} fill={C.amber} opacity={0.9} />;
        return (
          <FullStage>
            {[0, 1 / 3, 2 / 3, 1].map((m) => <line key={m} x1={60} x2={900} y1={base - run * m - 105} y2={base - run * m - 105} stroke={C.ice} strokeWidth={4} opacity={0.35} />)}
            <line x1={480} x2={480} y1={390} y2={1170} stroke={C.ice} strokeWidth={4} opacity={0.35} />
            {arrow(270, yA + 112)}{arrow(690, yB + 112)}
            <Ball x={270} y={yA} r={100} spin={0.4 + reset + u * 4} stroke={3} />
            <Football x={690} y={yB} len={350} angle={0} spin={0.3 + u} stroke={3} />
            <Big x={60} y={335} size={84} anchor="start" mono>force = mass × a</Big>
          </FullStage>
        );
      }
      const hits = WEIGH.map((a) => Math.round(a * d)), n = hits.filter((h) => f >= h).length, drop = f < 5 ? -420 * (1 - (f / 5) ** 2) : 0;
      return (
        <FullStage shake={shakeAt(f, 5, 14) + (n ? shakeAt(f, hits[n - 1], 9) : 0)}>
          <Seesaw tilt={tiltFor(f, hits, () => 0.31)}>
            <Football x={255} y={BEAM_Y - 122 + drop} len={370} spin={0.3 + f * 0.004} stroke={3.2} />
            {hits.map((h, i) => { const y = fall(f, h, 420); return y === null ? null : <Ball key={i} x={[655, 840, 748][i]} y={BEAM_Y - (i < 2 ? 96 : 250) + y} r={88} spin={0.4 + i} stroke={3} />; })}
          </Seesaw>
          <Big x={60} y={560} size={92} anchor="start" mono color={C.amber} opacity={out3((f - 5) / 6)}>15 oz</Big>
          {n > 0 && <Big x={880} y={560} size={92} anchor="end" mono color={C.ice}>{`${n * 5} oz`}</Big>}
        </FullStage>
      );
    }
    case 'study': {
      // same clock for both: the lighter ball's arm comes through first
      const rep = f >= THROWS[1] * d ? 1 : 0, g = f - Math.round(THROWS[rep] * d), slow = 1 + 0.6 * (1 - rep);
      const row = (kind: 'baseball' | 'football', len: number, cy: number, id: string) => {
        const t = Math.min(0.2, -0.16 + (Math.max(0, g - 4) / (len * slow)) * 0.16), { j } = body(t);
        return <g clipPath={`url(#${id})`}><Thrower t={t} kind={kind} kit={kind === 'football' ? 'football' : 'none'} yaw={-0.45} pitch={0.05} zoom={1.05 + rep * 0.1 + g * 0.0008} target={[j.shoulderL[0], j.shoulderL[1], 0]} at={[500, cy]} heat={kind === 'football' ? 0.45 : 0} /></g>;
      };
      return (
        <FullStage>
          <defs><clipPath id="hi"><rect x={0} y={0} width={1080} height={690} /></clipPath><clipPath id="lo"><rect x={0} y={690} width={1080} height={1230} /></clipPath></defs>
          {row('baseball', 16, 540, 'hi')}
          {row('football', 38, 1060, 'lo')}
          <line x1={0} x2={1080} y1={690} y2={690} stroke={C.white} strokeWidth={5} opacity={0.7} />
          <Big x={900} y={325} size={64} anchor="end" color={C.ice}>26 pitchers</Big>
          <Big x={900} y={775} size={64} anchor="end" color={C.amber}>26 QBs</Big>
        </FullStage>
      );
    }
    case 'drag': {
      // the ball flies right; air streams past and pushes back. Twice the speed, four times the push.
      const at = DRAG[0] * d, up = out3((f - at) / 14), four = f >= DRAG[1] * d, v = 1 + up, flow = f < at ? f * 26 : at * 26 + (f - at) * 52;
      const n = four ? 4 : 1, cx = 380 + 10 * Math.sin(f / 5), cy = 780, pop = four ? 1 + 0.25 * (1 - out3((f - DRAG[1] * d) / 7)) : 1;
      return (
        <FullStage shake={shakeAt(f, Math.round(DRAG[1] * d), 14) + (up >= 1 ? 2.5 * Math.sin(f * 2.3) : 0)}>
          {Array.from({ length: 11 }, (_, i) => { const o = (i - 5) / 5, y0 = cy + o * 400, bulge = Math.sign(o || 1) * 150 * Math.exp(-((o * 2.2) ** 2)); return (
            <path key={i} d={Array.from({ length: 28 }, (_, k) => { const x = k * 40, b = Math.exp(-(((x - cx) / 330) ** 2)); return `${k ? 'L' : 'M'}${x} ${(y0 + bulge * b).toFixed(1)}`; }).join('')}
              fill="none" stroke={C.ice} strokeWidth={5} opacity={0.45} strokeDasharray={`${70 * v} ${90}`} strokeDashoffset={flow} strokeLinecap="round" />); })}
          <Football x={cx} y={cy} len={600} spin={f * 0.22 * v} stroke={3.6} />
          {Array.from({ length: n }, (_, i) => { const y = cy + (i - (n - 1) / 2) * 120, x = cx + 325, L = 190; return <path key={i} transform={`translate(${x} ${y}) scale(${pop})`} d={`M0 0 L62 -46 V-20 H${L} V20 H62 V46Z`} fill={C.amber} />; })}
          <Big x={60} y={350} size={110} anchor="start" mono color={C.ice}>{up > 0.5 ? '2x speed' : '1x speed'}</Big>
          {four && <Big x={60} y={480} size={110 * pop} anchor="start" mono color={C.amber}>4x drag</Big>}
        </FullStage>
      );
    }
    case 'energy': {
      const cut = Math.round(d * CUT.energy);
      if (f >= cut) {
        // energy goes with speed squared, so draw it as squares whose sides are the two speeds
        const u = 9.6, a = PASS * u, k = out3((f - Math.round(d * 0.84)) / 12), b = mix(a, NEED * u, k), x0 = 130, y0 = 1120;
        return (
          <FullStage shake={shakeAt(f, Math.round(d * 0.85) + 4, 12)}>
            <rect x={x0} y={y0 - b} width={b} height={b} fill={C.amber} opacity={0.75} />
            <rect x={x0} y={y0 - a} width={a} height={a} fill="#0B2230" stroke={C.ice} strokeWidth={6} />
            <Football x={x0 + a / 2} y={y0 - a / 2 + 10} len={400} angle={-30} spin={f * 0.25} stroke={3.2} />
            <Big x={60} y={335} size={76} anchor="start" mono>energy = ½mv²</Big>
            {k > 0 && <Big x={x0 + a / 2} y={y0 - 50} size={84} mono color={C.amber}>+33%</Big>}
          </FullStage>
        );
      }
      const x0 = 70, sx = 7.7, base = 1080, sy = 11;
      const arc = (mph: number, k: number) => { const p = flight(mph), n = Math.max(2, Math.ceil(p.length * k)), pts = p.slice(0, n).map(([x, y]): [number, number] => [x0 + x * sx, base - y * sy]); const [q, r] = [pts[pts.length - 2], pts[pts.length - 1]]; return { d: pts.map((v) => v.join(',')).join(' '), end: r, ang: (Math.atan2(r[1] - q[1], r[0] - q[0]) * 180) / Math.PI }; };
      const s2 = d * 0.32, k1 = clamp((f - 1) / (d * 0.29)), k2 = clamp((f - s2) / (d * 0.34)), one = arc(PASS, k1), two = arc(NEED, k2), hit = k2 >= 1;
      return (
        <FullStage shake={shakeAt(f, Math.round(d * 0.66), 12)}>
          <line x1={0} x2={1080} y1={base} y2={base} stroke={C.ice} strokeWidth={5} opacity={0.7} />
          {[0, 10, 20, 30, 40, 50, 60, 70, 80, 90].map((y) => <line key={y} x1={x0 + y * sx} x2={x0 + y * sx} y1={base} y2={base + 26} stroke={C.ice} strokeWidth={4} opacity={0.6} />)}
          <rect x={x0 + TARGET * sx - 22} y={560} width={44} height={base - 560} fill={C.amber} opacity={hit ? 0.4 : 0.14} />
          <line x1={x0 + TARGET * sx} x2={x0 + TARGET * sx} y1={560} y2={base + 40} stroke={C.amber} strokeWidth={9} />
          <Big x={900} y={base + 104} size={62} mono color={C.amber} anchor="end">100 YD</Big>
          <polyline points={one.d} fill="none" stroke={C.ice} strokeWidth={8} strokeDasharray="22 14" opacity={f > s2 ? 0.5 : 1} />
          <Football x={one.end[0]} y={one.end[1] - (k1 >= 1 ? 26 : 0)} len={150} angle={k1 >= 1 ? 8 : one.ang} spin={f * 0.4 * (k1 < 1 ? 1 : 0)} stroke={2.2} />
          <Big x={x0 + 36 * sx} y={base - 90} size={84} mono color={C.ice} opacity={out3((f - 6) / 7)}>62 mph</Big>
          {f > s2 && <><polyline points={two.d} fill="none" stroke={C.amber} strokeWidth={11} />
            <Football x={two.end[0]} y={two.end[1] - (hit ? 26 : 0)} len={170} angle={hit ? 0 : two.ang} spin={f * 0.4} stroke={2.4} />
            <Big x={60} y={350} size={120 * (1 + 0.2 * (1 - out3((f - s2) / 5)))} anchor="start" mono color={C.amber}>+15% speed</Big></>}
        </FullStage>
      );
    }
    case 'final': {
      const cut = Math.round(d * CUT.final);
      if (f < cut) { const t = HALF + (f / 30) * (0.1 - HALF), { floor } = body(t); return (
        <FullStage>
          <Thrower t={Math.min(0.4, t)} kind="football" kit="football" yaw={-0.6 + f * 0.003} pitch={0.06} zoom={1.2 + f * 0.004} target={[60, floor - 470, 0]} at={[500, 870]} />
        </FullStage>
      ); }
      // slow, heavy arm: strains toward release and ends on the hook's first frame
      const g = f - cut, n = d - cut, k = out3(g / (n * 0.8)), t = mix(-0.16, -0.06, clamp(g / (n - 2))), { j } = body(t);
      const target: P3 = [mix(j.wristL[0], j.shoulderL[0], k), mix(j.wristL[1], j.shoulderL[1], k), mix(j.wristL[2], j.shoulderL[2], k)];
      return (
        <FullStage>
          <Thrower t={t} kind="football" kit="football" yaw={-0.45} pitch={0.05} zoom={mix(2.4, 1.62, k)} target={target} at={[mix(480, 640, k) + 2 * Math.sin(f * 2.1), mix(820, 1010, k)]} heat={0.5} />
        </FullStage>
      );
    }
  }
};
