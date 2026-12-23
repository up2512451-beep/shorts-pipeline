import React from 'react';
import { C } from './parts';
import { type P3 } from './wire';
import { FullStage, Big, Ball, Football, Orange, Thrower, shakeAt } from './Pitch';
import { Seesaw, fall, tiltFor, BEAM_Y } from './Lift';
import { bodySurfaces, bodyFloor } from './body';
import { pitchJoints, LAYBACK_T } from './pitcher';
import { flight, yards, HOOK, CUT, WEIGH, WHIP_REPS, TARGET, BEST, PASS, NEED, PITCH, type BombShot } from './bomb';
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
    case 'weigh': {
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
    case 'whip': {
      // same body, same start: the lighter ball's arm comes through first
      const rep = Math.min(WHIP_REPS - 1, Math.floor((f / d) * WHIP_REPS)), g = f - (rep * d) / WHIP_REPS;
      const row = (kind: 'baseball' | 'football', len: number, cy: number, id: string) => {
        const t = Math.min(0.2, -0.16 + (Math.max(0, g - 3) / len) * 0.16), { j } = body(t);
        return <g clipPath={`url(#${id})`}><Thrower t={t} kind={kind} yaw={-0.45} pitch={0.05} zoom={1.05 + rep * 0.08} target={[j.shoulderL[0], j.shoulderL[1], 0]} at={[500, cy]} heat={kind === 'football' ? 0.45 : 0} /></g>;
      };
      return (
        <FullStage>
          <defs><clipPath id="hi"><rect x={0} y={0} width={1080} height={690} /></clipPath><clipPath id="lo"><rect x={0} y={690} width={1080} height={1230} /></clipPath></defs>
          {row('baseball', 9, 540, 'hi')}
          {row('football', 26, 1060, 'lo')}
          <line x1={0} x2={1080} y1={690} y2={690} stroke={C.white} strokeWidth={5} opacity={0.7} />
          <Big x={880} y={330} size={84} anchor="end" mono color={C.ice}>5 oz</Big>
          <Big x={880} y={800} size={84} anchor="end" mono color={C.amber}>15 oz</Big>
        </FullStage>
      );
    }
    case 'speeds': {
      const base = 1110, unit = 6.1, go = Math.round(d * CUT.speeds) + 40, stop = Math.round(d * 0.82), a = clamp((f - 6) / 24) ** 1.4, b = clamp((f - go) / (stop - go)) ** 1.4;
      const yA = base - PITCH * unit * a, yB = base - PASS * unit * b;
      const s = shakeAt(f, 30, 14) + shakeAt(f, stop, 14), idle = f > 30 && f < go ? 5 * Math.sin(f / 6) : 0;
      return (
        <FullStage shake={s}>
          {[20, 40, 60, 80, 100].map((m) => <line key={m} x1={0} x2={1080} y1={base - m * unit} y2={base - m * unit} stroke={C.ice} strokeWidth={3} opacity={0.25} />)}
          <line x1={0} x2={1080} y1={base + 6} y2={base + 6} stroke={C.ice} strokeWidth={5} opacity={0.6} />
          <rect x={190} y={yA} width={140} height={base - yA} fill={C.ice} opacity={0.18} />
          <rect x={670} y={yB} width={140} height={base - yB} fill={C.amber} opacity={0.2} />
          <Ball x={260} y={yA + idle} r={105} spin={0.4 + f * 0.05 + a * 5} stroke={3} />
          <Football x={740} y={yB} len={330} angle={-90} spin={0.3 + b * 7 + f * 0.006} stroke={3} />
          <Big x={260} y={yA + idle + (f < 30 ? 30 : 34)} size={96} mono>{Math.round(PITCH * a)}</Big>
          <Big x={740} y={yB + 34} size={96} mono>{Math.round(PASS * b)}</Big>
          <Big x={260} y={base + 78} size={56} mono color={C.ice} opacity={a > 0.35 ? 1 : 0}>mph</Big>
          <Big x={740} y={base + 78} size={56} mono color={C.amber} opacity={b > 0.4 ? 1 : 0}>mph</Big>
        </FullStage>
      );
    }
    case 'need': {
      const x0 = 70, sx = 7.7, base = 1080, sy = 11;
      const arc = (mph: number, k: number) => { const p = flight(mph), n = Math.max(2, Math.ceil(p.length * k)), pts = p.slice(0, n).map(([x, y]): [number, number] => [x0 + x * sx, base - y * sy]); const [q, r] = [pts[pts.length - 2], pts[pts.length - 1]]; return { d: pts.map((v) => v.join(',')).join(' '), end: r, ang: (Math.atan2(r[1] - q[1], r[0] - q[0]) * 180) / Math.PI }; };
      const k1 = clamp((f - 1) / (d * 0.42)), k2 = clamp((f - d * 0.48) / (d * 0.38)), one = arc(PASS, k1), two = arc(NEED, k2), hit = k2 >= 1;
      return (
        <FullStage shake={shakeAt(f, Math.round(d * 0.86), 12)}>
          <line x1={0} x2={1080} y1={base} y2={base} stroke={C.ice} strokeWidth={5} opacity={0.7} />
          {[0, 10, 20, 30, 40, 50, 60, 70, 80, 90].map((y) => <line key={y} x1={x0 + y * sx} x2={x0 + y * sx} y1={base} y2={base + 26} stroke={C.ice} strokeWidth={4} opacity={0.6} />)}
          <rect x={x0 + TARGET * sx - 22} y={560} width={44} height={base - 560} fill={C.amber} opacity={hit ? 0.4 : 0.14} />
          <line x1={x0 + TARGET * sx} x2={x0 + TARGET * sx} y1={560} y2={base + 40} stroke={C.amber} strokeWidth={9} />
          <Big x={900} y={base + 104} size={62} mono color={C.amber} anchor="end">100 YD</Big>
          <polyline points={one.d} fill="none" stroke={C.ice} strokeWidth={8} strokeDasharray="22 14" opacity={f > d * 0.48 ? 0.5 : 1} />
          <Football x={one.end[0]} y={one.end[1] - (k1 >= 1 ? 26 : 0)} len={150} angle={k1 >= 1 ? 8 : one.ang} spin={f * 0.4 * (k1 < 1 ? 1 : 0)} stroke={2.2} />
          <Big x={x0 + 36 * sx} y={base - 90} size={84} mono color={C.ice} opacity={out3((f - 6) / 7)}>62 mph</Big>
          {f > d * 0.48 && <><polyline points={two.d} fill="none" stroke={C.amber} strokeWidth={11} />
            <Football x={two.end[0]} y={two.end[1] - (hit ? 26 : 0)} len={170} angle={hit ? 0 : two.ang} spin={f * 0.4} stroke={2.4} />
            <Big x={60} y={350} size={150 * (1 + 0.2 * (1 - out3((f - d * 0.72) / 5)))} anchor="start" mono color={C.amber} opacity={f >= d * 0.72 ? 1 : 0}>70+ mph</Big></>}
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
