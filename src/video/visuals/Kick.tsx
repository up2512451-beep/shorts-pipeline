import React from 'react';
import { C } from './parts';
import { project, type P3 } from './wire';
import { FullStage, Big, Football, shakeAt } from './Pitch';
import { Athlete } from './Athlete';
import { bodySurfaces, bodyFloor } from './body';
import { view, height, sideways, kickJoints, missFlight, HALF, BAR, TOP, LONG, EXTRA, RANGE, OFF_DEG, LITTLE_OFF, HOOK_CUT, HOOK_CONTACT, PX_YD, type Cam, type KickShot, type At } from './kick';
import type { VisualProps } from './index';

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const out3 = (v: number) => 1 - (1 - clamp(v)) ** 3;
const ease = (v: number) => { const c = clamp(v); return c * c * (3 - 2 * c); };
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const POST = '#F8FAFC';
const BALL_YD = 11 / 36;

/** A 3D line, cut where it passes behind the lens. */
const seg = (P: (p: P3) => P3, a: P3, b: P3): [P3, P3] | null => {
  const near = 0.6, da = P(a)[2], db = P(b)[2];
  if (da < near && db < near) return null;
  const at = (k: number): P3 => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];
  const k = (near - da) / (db - da);
  return [P(da < near ? at(k) : a), P(db < near ? at(k) : b)];
};
const L3: React.FC<{ P: (p: P3) => P3; a: P3; b: P3; w: number; color?: string; opacity?: number; dash?: string; min?: number }> = ({ P, a, b, w, color = C.ice, opacity = 1, dash, min = 2 }) => {
  const s = seg(P, a, b);
  if (!s) return null;
  return <line x1={s[0][0]} y1={s[0][1]} x2={s[1][0]} y2={s[1][1]} stroke={color} strokeWidth={Math.max(min, w)} opacity={opacity} strokeDasharray={dash} strokeLinecap="round" />;
};
const Poly: React.FC<{ P: (p: P3) => P3; pts: P3[]; fill?: string; stroke?: string; w?: number; opacity?: number; dash?: string }> = ({ P, pts, fill = 'none', stroke, w = 0, opacity = 1, dash }) => {
  const q = pts.map(P).filter((p) => p[2] > 0.6);
  return q.length < 2 ? null : <path d={q.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join('') + (fill === 'none' ? '' : 'Z')} fill={fill} stroke={stroke} strokeWidth={w} opacity={opacity} strokeDasharray={dash} strokeLinecap="round" strokeLinejoin="round" />;
};

/** Turf lines every 5 yards, hash marks and sidelines, with the posts `dist` yards from the ball. */
const Turf: React.FC<{ P: (p: P3) => P3; dist: number; from?: number }> = ({ P, dist, from = -10 }) => (
  <g>
    {Array.from({ length: Math.ceil((dist - from) / 5) + 1 }, (_, i) => dist - i * 5).map((z) => <L3 key={z} P={P} a={[-26.6, 0, z]} b={[26.6, 0, z]} w={3} opacity={z === dist || z === dist - 10 ? 0.75 : 0.38} />)}
    {[-26.6, 26.6].map((x) => <L3 key={x} P={P} a={[x, 0, from]} b={[x, 0, dist]} w={4} opacity={0.5} />)}
    {Array.from({ length: Math.ceil(dist - from) }, (_, i) => dist - i).map((z) => <g key={z}>{[-HALF, HALF].map((x) => <L3 key={x} P={P} a={[x - 0.35, 0, z]} b={[x + 0.35, 0, z]} w={2} opacity={0.3} />)}</g>)}
  </g>
);

/** Goalposts in 3D. `flash` lights the right upright, `good` lights all of it. */
const Posts: React.FC<{ P: (p: P3) => P3; z: number; flash?: number; good?: number; weight?: number }> = ({ P, z, flash = 0, good = 0, weight = 0.16 }) => {
  const b = P([0, BAR, z]);
  if (b[2] < 0.6) return null;
  const w = Math.max(6, (P([weight, BAR, z])[0] - b[0]));
  const parts: [P3, P3, boolean][] = [[[0, 0, z], [0, BAR, z], false], [[-HALF, BAR, z], [HALF, BAR, z], false], [[-HALF, BAR, z], [-HALF, TOP, z], false], [[HALF, BAR, z], [HALF, TOP, z], true]];
  return (
    <g>
      {good > 0 && <Poly P={P} pts={[[-HALF, BAR, z], [HALF, BAR, z], [HALF, TOP, z], [-HALF, TOP, z]]} fill={C.ice} opacity={0.28 * good} />}
      {parts.map(([a, c, right], i) => <g key={i}>
        <L3 P={P} a={a} b={c} w={w * 2.6} color={right && flash ? C.amber : C.ice} opacity={0.22 + (right ? 0.45 * flash : 0) + 0.3 * good} />
        <L3 P={P} a={a} b={c} w={w} color={right && flash > 0.15 ? C.amber : POST} />
      </g>)}
    </g>
  );
};

/** Where a kick is at distance z, `deg` off line (or `off` yards wide at the posts). */
const along = (dist: number, z: number, side: number): P3 => [side * z, height(z, RANGE[dist]), z];

/** Ball seen from behind, tumbling end over end. `k` = how much bigger than life it is drawn. */
const Tumble: React.FC<{ P: (p: P3) => P3; at: P3; f: number; k?: number; min?: number }> = ({ P, at, f, k = 1, min = 44 }) => {
  const [x, y, d] = P(at);
  if (d < 0.6) return null;
  const len = Math.max(min, (P([at[0] + BALL_YD, at[1], at[2]])[0] - x) * k), turn = f * 0.42;
  return (
    <g transform={`translate(${x} ${y}) scale(1 ${Math.max(0.62, Math.abs(Math.cos(turn)))})`}>
      <Football x={0} y={0} len={len} angle={-90} spin={0.5} stroke={Math.max(1.6, len / 95)} />
    </g>
  );
};
const Trail: React.FC<{ P: (p: P3) => P3; dist: number; to: number; side: number; from?: number; color?: string; w?: number }> = ({ P, dist, to, side, from = 0, color = C.amber, w = 9 }) => (
  <Poly P={P} pts={Array.from({ length: 40 }, (_, i) => along(dist, mix(from, to, i / 39), side))} stroke={color} w={w} opacity={0.65} />
);

/** Kicker filmed close: skeleton point `target` (x forward, y = px above the turf, negative) lands on `at`. The ball leaves at t = 0. */
const Kicker: React.FC<{ t: number; yaw: number; pitch: number; zoom: number; target: P3; at: [number, number]; chain?: number; ball?: boolean; turf?: boolean; hit?: number; fly?: number }> =
  ({ t, yaw, pitch, zoom, target, at, chain, ball = true, turf = true, hit = 0, fly = 5200 }) => {
    const j = kickJoints(t), floor = bodyFloor(bodySurfaces(j, 'football'));
    const j0 = kickJoints(0), f0 = bodyFloor(bodySurfaces(j0, 'football'));
    const P = (p: P3) => project([p[0], p[1] - floor, p[2]], yaw, pitch), G = (p: P3) => project(p, yaw, pitch);
    const c = G(target), z0 = j0.toeL[2], len = BALL_YD * PX_YD;
    const push = Math.min(Math.max(0, t), 0.008) * 2600;
    const gone = Math.max(0, t - 0.008);
    const b: P3 = [j0.toeL[0] + 52 + push + gone * fly * 0.77, -len / 2 + 4 - push * 0.7 - gone * fly * 0.64, z0];
    const bp = G(b), squash = t >= 0 && t <= 0.012 ? Math.sin(Math.PI * clamp(t / 0.012)) : 0;
    const toe = P([j.toeL[0], j.toeL[1], j.toeL[2]]);
    void f0;
    return (
      <g transform={`translate(${at[0] - c[0] * zoom} ${at[1] - c[1] * zoom}) scale(${zoom})`}>
        {turf && Array.from({ length: 15 }, (_, i) => (i - 7) * PX_YD).map((x) => { const p = [G([x, 0, -900]), G([x, 0, 500])]; return <line key={x} x1={p[0][0]} y1={p[0][1]} x2={p[1][0]} y2={p[1][1]} stroke={C.ice} strokeWidth={3 / zoom} opacity={0.32} />; })}
        {turf && [-700, -300, 100, 400].map((z) => { const p = [G([-3400, 0, z]), G([3400, 0, z])]; return <line key={z} x1={p[0][0]} y1={p[0][1]} x2={p[1][0]} y2={p[1][1]} stroke={C.ice} strokeWidth={3 / zoom} opacity={0.32} />; })}
        <Athlete pose="stand" joints={j} yaw={yaw} pitch={pitch} cx={0} groundY={0} strokeScale={2 / zoom} bright kit="football" />
        {chain !== undefined && (() => {
          const pts = [j.hipL, j.kneeL, j.ankleL, j.toeL].map(P), k = Math.max(0, Math.min(2, chain)), i = Math.min(1, Math.floor(k)), u = k - i;
          const knots = [pts[0], pts[1], pts[2]], tip = [mix(knots[i][0], knots[i + 1][0], u), mix(knots[i][1], knots[i + 1][1], u)];
          return <g>
            <polyline points={[...knots.slice(0, i + 1), tip, ...(k >= 2 ? [pts[3]] : [])].map((q) => `${q[0]},${q[1]}`).join(' ')} fill="none" stroke={C.amber} strokeWidth={16} strokeLinecap="round" strokeLinejoin="round" />
            {knots.map((q, n) => n <= k + 0.01 && <circle key={n} cx={q[0]} cy={q[1]} r={19} fill={C.bg} stroke={C.amber} strokeWidth={8} />)}
            <circle cx={tip[0]} cy={tip[1]} r={mix(80, 150, k / 2)} fill="url(#hot)" opacity={0.75} />
          </g>;
        })()}
        {ball && gone > 0 && <line x1={G([j0.toeL[0] + 70, -len / 2, z0])[0]} y1={G([0, -len / 2, z0])[1]} x2={bp[0]} y2={bp[1]} stroke={C.amber} strokeWidth={40} opacity={0.4} strokeLinecap="round" />}
        {ball && <g transform={`translate(${bp[0]} ${bp[1]}) scale(${1 - 0.2 * squash} ${1 + 0.08 * squash})`}><Football x={0} y={0} len={len} angle={-82 - gone * 1900} spin={0.4} stroke={2.4 / zoom} /></g>}
        {hit > 0 && <circle cx={toe[0] + 14} cy={toe[1] + 10} r={mix(50, 130, 1 - hit)} fill="url(#hot)" opacity={hit} />}
      </g>
    );
  };

/** Dark band behind the top text, so uprights fade out instead of running through the words. */
const Top: React.FC<{ o?: number }> = ({ o = 1 }) => (
  <g opacity={o}><defs><linearGradient id="topband" x1="0" y1="0" x2="0" y2="1"><stop offset="0.72" stopColor={C.bg} stopOpacity="0.94" /><stop offset="1" stopColor={C.bg} stopOpacity="0" /></linearGradient></defs><rect x={-40} y={-40} width={1160} height={560} fill="url(#topband)" /></g>
);

/** TV angle from behind the kick. */
const behind = (dist: number, f: number, cy = 900): Cam => ({ pos: [0, 2.6, -9], look: [0, 5, dist], f, cx: 480, cy });

export const Kick: React.FC<VisualProps & { shot: KickShot; at: At }> = ({ localFrame: f, duration: d, shot, at }) => {
  switch (shot) {
    case 'hook': {
      // boot, then ride behind the ball until the upright slides past on its left
      const miss = at('missed', d - 20) + 3;
      if (f < HOOK_CUT) { const t = (f - HOOK_CONTACT) / 62; return (
        <FullStage shake={shakeAt(f, HOOK_CONTACT, 24)}>
          <Kicker t={t} yaw={-0.42} pitch={0.05} zoom={1.95 + f * 0.018} target={[90, -250, 0]} at={[480, 740]} hit={f >= HOOK_CONTACT ? 1 - (f - HOOK_CONTACT) / 9 : 0} />
          <Big x={60} y={330} size={120} anchor="start" mono>70 yards</Big>
        </FullStage>
      ); }
      const u = f < miss ? ((f - HOOK_CUT) / (miss - HOOK_CUT)) ** 0.92 : 1 + (f - miss) * 0.0025, z = mix(8, LONG, u), side = LITTLE_OFF / LONG;
      const b = along(LONG, z, side), back = mix(4.2, 6.5, ease(u));
      // the lens slides so the ball seems on target until late: `aim` is the point on the goal plane it covers
      const cz = Math.min(b[2], LONG + 0.4) - back, K = (LONG - cz) / Math.max(0.5, b[2] - cz), aim = mix(0.4, LITTLE_OFF, ease((u - 0.45) / 0.55));
      const cx = K > 1.02 ? (b[0] * K - aim) / (K - 1) : b[0], blend = ease((u - 0.86) / 0.14), px = mix(cx, b[0] - 0.55, blend);
      const cam: Cam = { pos: [px, b[1] + 0.4, cz], look: [px + (b[0] - px) * mix(1, 0.55, blend), b[1] - 0.1, z], f: 1500, cx: 480, cy: 760 };
      const P = view(cam), gone = f - miss;
      return (
        <FullStage shake={shakeAt(f, miss, 16)}>
          <Turf P={P} dist={LONG} />
          {/* the lens swings past the ball mid-flight, where its own trail would point nowhere useful */}
          {(f < 58 || f > 104) && <Trail P={P} dist={LONG} to={z} from={Math.max(0, z - 3)} side={side} w={20} />}
          <Posts P={P} z={LONG} flash={gone >= 0 ? Math.max(0.35, 1 - gone / 16) : 0} />
          <Top o={gone >= 0 ? 0 : 1 - clamp((f - 54) / 7)} />
          <Tumble P={P} at={b} f={f} k={mix(3.6, 2.8, u)} />
          {f < 62 && <Big x={60} y={330} size={120} anchor="start" mono opacity={1 - clamp((f - 54) / 7)}>70 yards</Big>}
          {gone >= 0 && ['No', 'good'].map((w, i) => <Big key={w} x={60} y={350 + i * 105} size={110 * (1 + 0.25 * (1 - out3(gone / 5)))} anchor="start" color={C.amber}>{w}</Big>)}
        </FullStage>
      );
    }
    case 'who': {
      const cut = at('Wide', 78) - 3;
      if (f < cut) {
        // his view: the real size of the posts from 70 yards
        const P = view({ pos: [0.2, 1.9 - f * 0.002, -8 + f * 0.022], look: [0, 3.2, LONG], f: 2200, cx: 520, cy: 700 });
        const s = P([-0.55, 0, -1.7]), zoom = (2200 / s[2]) / PX_YD, sway = Math.sin(f / 11) * 0.02;
        const reach = ease((f - at('Seventy', 33)) / 20);
        return (
          <FullStage>
            <Turf P={P} dist={LONG} />
            <L3 P={P} a={[0, 0.02, 0]} b={[0, 0.02, Math.max(0.1, LONG * reach)]} w={9} color={C.amber} opacity={reach > 0 ? 0.9 : 0} />
            <Posts P={P} z={LONG} good={0} flash={0} />
            <Top />
            <Tumble P={P} at={[0, 0.17, 0]} f={0} />
            <g transform={`translate(${s[0]} ${s[1]}) scale(${zoom})`}><Athlete pose="stand" yaw={Math.PI / 2 + 0.25 + sway} pitch={0.06} cx={0} groundY={0} strokeScale={2 / zoom} bright kit="football" /></g>
            {reach === 0 ? <Big x={60} y={350} size={110} anchor="start">Cam Little</Big>
              : <Big x={60} y={350} size={150} anchor="start" mono color={C.amber}>{`${Math.round(LONG * reach)} yd`}</Big>}
          </FullStage>
        );
      }
      // straight down over the crossbar: the ball goes by outside the right upright
      const hit = at('right', 91) + 1, u = (f - cut) / (hit - cut), s = 112, x0 = 420, y0 = 740, bx = x0 + (LITTLE_OFF + 0.12) * s, by = y0 + 720 * (1 - u) * (u < 1 ? 1 : 0.55);
      const g = f >= hit ? out3((f - hit) / 5) : 0;
      return (
        <FullStage>
          {Array.from({ length: 12 }, (_, i) => <line key={i} x1={0} x2={1080} y1={y0 + 80 + (i - 5) * 200} y2={y0 + 80 + (i - 5) * 200} stroke={C.ice} strokeWidth={4} opacity={0.28} />)}
          <line x1={x0} x2={x0} y1={1920} y2={y0} stroke={C.ice} strokeWidth={6} strokeDasharray="26 20" opacity={0.7} />
          <line x1={bx - 26} x2={bx} y1={1920} y2={by} stroke={C.amber} strokeWidth={26} opacity={0.4} strokeLinecap="round" />
          <line x1={x0 - HALF * s} x2={x0 + HALF * s} y1={y0} y2={y0} stroke={POST} strokeWidth={24} strokeLinecap="round" />
          {[-1, 1].map((k) => <circle key={k} cx={x0 + k * HALF * s} cy={y0} r={30} fill={k > 0 && g ? C.amber : POST} stroke={C.bg} strokeWidth={6} />)}
          <g transform={`translate(${bx} ${by}) scale(1 ${Math.max(0.62, Math.abs(Math.cos(f * 0.42)))})`}><Football x={0} y={0} len={130} angle={-90} spin={0.5} stroke={2.2} /></g>
          <Big x={60} y={350} size={110} anchor="start">From above</Big>
        </FullStage>
      );
    }
    case 'leg': {
      const cut = at('It', 96) - 3;
      if (f < cut) {
        // side view: comes down well past the posts, so distance was never the problem
        const done = at('did', 82), u = clamp((f - 5) / (done - 5)) ** 0.85, x0 = 90, sx = 9.6, sy = 36, base = 1090, over = Math.max(0, f - done) * 0.0022;
        const X = (z: number) => x0 + z * sx, Y = (y: number) => base - y * sy, z = LONG * Math.min(1.045, u + over), pt = along(LONG, z, 0), wide = mix(1.32, 1, clamp((f - 5) / (done - 5))), ok = f >= done ? out3((f - done) / 6) : 0;
        return (
          <FullStage>
            {/* pulls back with the ball, so the shot keeps moving while it hangs at the top */}
            <g transform={`translate(${x0} ${base}) scale(${wide}) translate(${-x0} ${-base})`}>
            <line x1={-200} x2={1080} y1={base} y2={base} stroke={C.ice} strokeWidth={6} opacity={0.75} />
            {Array.from({ length: 10 }, (_, i) => i * 10).map((y) => <line key={y} x1={X(y)} x2={X(y)} y1={base} y2={base + (y === 70 ? 60 : 28)} stroke={C.ice} strokeWidth={4} opacity={0.6} />)}
            <polyline points={Array.from({ length: 60 }, (_, i) => { const p = along(LONG, (z * i) / 59, 0); return `${X(p[2])},${Y(p[1])}`; }).join(' ')} fill="none" stroke={C.amber} strokeWidth={12} strokeLinecap="round" />
            <line x1={X(LONG)} x2={X(LONG)} y1={base} y2={Y(BAR)} stroke={POST} strokeWidth={16} /><line x1={X(LONG)} x2={X(LONG)} y1={Y(BAR)} y2={Y(TOP)} stroke={POST} strokeWidth={9} />
            <circle cx={X(LONG)} cy={Y(BAR)} r={17} fill={POST} />
            <Football x={X(z)} y={Y(pt[1])} len={125} angle={f * -24} spin={0.4} stroke={2.2} />
            </g>
            <Big x={60} y={350} size={110} anchor="start" color={ok ? C.ice : C.white}>{ok ? 'Long enough' : 'Enough leg?'}</Big>
          </FullStage>
        );
      }
      // from the spot: dead straight against the line the ball took, true to scale
      const g = f - cut, k = ease(g / 14), a = (Math.atan(LITTLE_OFF / LONG) * 180) / Math.PI, x0 = 400, y0 = 1120, R = 1500, tip = (deg: number, r: number) => [x0 + r * Math.sin((deg * Math.PI) / 180), y0 - r * Math.cos((deg * Math.PI) / 180)];
      const e = tip(a * k, R), m = tip(0, R), named = out3((f - at('angle', 110)) / 7), arc = [tip(0, 640), tip(a, 640)];
      const zoom = 1 + 0.12 * ease(g / (d - cut));
      return (
        <FullStage>
          <g transform={`translate(${x0} ${y0 - 500}) scale(${zoom}) translate(${-x0} ${-(y0 - 500)})`}>
            {Array.from({ length: 9 }, (_, i) => <line key={i} x1={0} x2={1080} y1={y0 - i * 190} y2={y0 - i * 190} stroke={C.ice} strokeWidth={4} opacity={0.28} />)}
            <polygon points={`${x0},${y0} ${m} ${e}`} fill={C.amber} opacity={0.35 + 0.35 * named} />
            <line x1={x0} y1={y0} x2={m[0]} y2={m[1]} stroke={C.ice} strokeWidth={9} strokeDasharray="30 20" />
            <line x1={x0} y1={y0} x2={e[0]} y2={e[1]} stroke={C.amber} strokeWidth={11} />
            <Football x={x0 + 2} y={y0} len={190} angle={-90} spin={0.5} stroke={3} />
            {named > 0 && <g opacity={named}>
              <path d={`M${arc[1][0] + 120} ${arc[1][1]} H${arc[1][0] + 16}`} stroke={C.white} strokeWidth={8} /><path d={`M${arc[1][0] + 46} ${arc[1][1] - 24} L${arc[1][0] + 14} ${arc[1][1]} L${arc[1][0] + 46} ${arc[1][1] + 24}`} fill="none" stroke={C.white} strokeWidth={8} />
              <Big x={arc[1][0] + 140} y={arc[1][1] + 30} size={92} anchor="start" color={C.amber}>Angle</Big>
            </g>}
          </g>
        </FullStage>
      );
    }
    case 'extra': {
      const kick = at('hit', 69), good = at('good', 138), side = sideways(1), F = 3500;
      if (f < kick + 7) {
        // the snap is down: one clean strike, seen from the side
        const t = f < kick ? mix(-0.62, 0, clamp(f / kick) ** 1.25) : (f - kick) / 70;
        return (
          <FullStage shake={shakeAt(f, kick, 18)}>
            <Kicker t={t} yaw={-0.5 + f * 0.0015} pitch={0.07} zoom={0.95 + f * 0.0014} target={[mix(-120, 60, clamp(f / kick)), -450, 0]} at={[480, 760]} hit={f >= kick ? 1 - (f - kick) / 8 : 0} />
            <Big x={60} y={350} size={110} anchor="start" opacity={1 - clamp((f - kick + 26) / 6)}>Extra point</Big>
          </FullStage>
        );
      }
      const u = clamp((f - kick - 7) / (good - kick - 7)) * 0.94 + 0.06 + Math.max(0, f - good) * 0.004, z = EXTRA * u, P = view(behind(EXTRA, F, 880)), b = along(EXTRA, z, side), ok = f >= good ? out3((f - good) / 5) : 0;
      return (
        <FullStage>
          <Turf P={P} dist={EXTRA} />
          <Poly P={P} pts={Array.from({ length: 20 }, (_, i) => along(EXTRA, mix(1.5, EXTRA, i / 19), 0))} stroke={C.ice} w={7} dash="24 18" opacity={0.8} />
          <Posts P={P} z={EXTRA} good={ok} />
          <Trail P={P} dist={EXTRA} from={1.5} to={z} side={side} w={12} />
          <Top />
          <Tumble P={P} at={b} f={f} k={2} min={95} />
          <Big x={60} y={350} size={110} anchor="start" mono>33 yd</Big>
          <Big x={900} y={350} size={110} anchor="end" mono color={C.amber}>{`${OFF_DEG}° off`}</Big>
        </FullStage>
      );
    }
    case 'miss': {
      // Tim, 2026-12-24: the ball drifts wide through his pause and is outside the upright exactly on "miss"
      const pause = at('yards', 53) + 9, clear = pause - 14, hit = at('miss', 96), side = sideways(1), u = missFlight(f, pause, hit), z = LONG * u, b = along(LONG, z, side);
      const k = ease((f - 34) / (hit - 38)), F = mix(3500, 9800, k);
      const P = view({ pos: [0, 2.6, -9], look: [mix(0, HALF + 0.15, k), mix(5, 0.55 * b[1] + 3.7, k), LONG], f: F, cx: mix(480, 520, k), cy: mix(880, 830, k) });
      const gone = f - hit, wide = out3((gone - 5) / 6), q = P([HALF, 0, LONG]), e = P([b[0], b[1], LONG]);
      return (
        <FullStage>
          <Turf P={P} dist={LONG} />
          <Poly P={P} pts={Array.from({ length: 30 }, (_, i) => along(LONG, mix(1.5, LONG, i / 29), 0))} stroke={C.ice} w={7} dash="24 18" opacity={0.7 * (1 - 0.6 * k)} />
          <Trail P={P} dist={LONG} from={Math.max(1.5, z - 26)} to={z} side={side} w={mix(12, 16, k)} />
          <Posts P={P} z={LONG} flash={gone >= 0 ? Math.max(0.5, 1 - gone / 14) : 0} />
          <Top o={1 - clamp((f - clear) / 4)} />
          <Tumble P={P} at={b} f={f < pause ? f : pause + (f - pause) * 0.45} k={mix(1.7, 2.7, k)} min={mix(80, 130, k)} />
          {f < clear + 4 && <><Big x={60} y={350} size={110} anchor="start" mono opacity={1 - clamp((f - clear) / 4)}>70 yd</Big><Big x={900} y={350} size={110} anchor="end" mono color={C.amber} opacity={1 - clamp((f - clear) / 4)}>{`${OFF_DEG}° off`}</Big></>}
          {wide > 0 && <g opacity={wide}><line x1={q[0] + 14} x2={e[0]} y1={e[1] - 130} y2={e[1] - 130} stroke={C.white} strokeWidth={8} /><line x1={e[0]} x2={e[0]} y1={e[1] - 155} y2={e[1] - 105} stroke={C.white} strokeWidth={8} />{['Wide', 'right'].map((w, i) => <Big key={w} x={60} y={370 + i * 140} size={150} anchor="start" color={C.amber}>{w}</Big>)}</g>}
        </FullStage>
      );
    }
    case 'grow': {
      // riding above the ball: the gap to the straight line opens with every yard
      const z = mix(2, LONG, ease(f / (at('grows', 95) + 4)) * 0.6 + 0.4 * clamp(f / (at('grows', 95) + 4))), sx = 95, sy = 46, x0 = 410, by = 800, Y = (yd: number) => by - (yd - z) * sy, off = sideways(z) * sx, bx = x0 + off, ft = sideways(z) * 3;
      return (
        <FullStage>
          {Array.from({ length: 15 }, (_, i) => i * 5 + 0).filter((y) => Y(y) > -40 && Y(y) < 1960).map((y) => <g key={y}><line x1={0} x2={1080} y1={Y(y)} y2={Y(y)} stroke={C.ice} strokeWidth={4} opacity={0.35} />{y % 10 === 0 && y > 0 && <Big x={900} y={Y(y) - 16} size={60} anchor="end" mono color={C.ice} opacity={0.8}>{y}</Big>}</g>)}
          <polygon points={`${x0},${Y(0)} ${x0},${by} ${bx},${by}`} fill={C.amber} opacity={0.3} />
          <line x1={x0} x2={x0} y1={1960} y2={-20} stroke={C.ice} strokeWidth={9} strokeDasharray="30 20" />
          <line x1={x0} x2={bx} y1={Y(0)} y2={by} stroke={C.amber} strokeWidth={14} strokeLinecap="round" />
          {Y(LONG) > -60 && <g><line x1={x0 - HALF * sx} x2={x0 + HALF * sx} y1={Y(LONG)} y2={Y(LONG)} stroke={POST} strokeWidth={22} />{[-1, 1].map((k) => <circle key={k} cx={x0 + k * HALF * sx} cy={Y(LONG)} r={28} fill={k > 0 && z >= LONG - 1 ? C.amber : POST} stroke={C.bg} strokeWidth={6} />)}</g>}
          <g transform={`translate(${bx} ${by}) scale(1 ${Math.max(0.62, Math.abs(Math.cos(f * 0.3)))})`}><Football x={0} y={0} len={170} angle={-90} spin={0.5} stroke={2.8} /></g>
          <line x1={x0} x2={bx} y1={by + 130} y2={by + 130} stroke={C.white} strokeWidth={8} /><line x1={x0} x2={x0} y1={by + 105} y2={by + 155} stroke={C.white} strokeWidth={8} /><line x1={bx} x2={bx} y1={by + 105} y2={by + 155} stroke={C.white} strokeWidth={8} />
          <Big x={x0 - 34} y={by + 170} size={mix(84, 116, ft / 11)} anchor="end" mono color={C.amber}>{`${Math.round(ft)} ft`}</Big>
        </FullStage>
      );
    }
    case 'aim': {
      // down the barrel: the sight hunts, then settles on the middle
      const lock = at('better', 36) + 6, k = 1 - ease((f - 6) / (lock - 6)), P = view({ pos: [0, 0.9, -4.5], look: [0, 5.6, LONG], f: 5200 + f * 14, cx: 480, cy: 760 }), c = P([0, 8.5, LONG]);
      const x = c[0] + 330 * k * Math.sin(f / 5.5 + 1), y = c[1] + 190 * k * Math.cos(f / 4.2), on = f >= lock, r = on ? 150 : 175;
      return (
        <FullStage>
          <Turf P={P} dist={LONG} />
          <Posts P={P} z={LONG} good={on ? 0.6 * out3((f - lock) / 5) : 0} />
          <g stroke={on ? C.ice : C.amber} strokeWidth={10} fill="none"><circle cx={x} cy={y} r={r} />{[0, 90, 180, 270].map((a) => <line key={a} x1={x + r * 0.62 * Math.cos((a * Math.PI) / 180)} y1={y + r * 0.62 * Math.sin((a * Math.PI) / 180)} x2={x + r * 1.35 * Math.cos((a * Math.PI) / 180)} y2={y + r * 1.35 * Math.sin((a * Math.PI) / 180)} />)}</g>
          <circle cx={x} cy={y} r={11} fill={on ? C.ice : C.amber} />
        </FullStage>
      );
    }
    case 'contact': {
      // extreme slow motion: the whole touch lasts 8 thousandths of a second
      const on = at('eight', 48) - 3, off = at('second', 92) - 2;
      const t = f < on ? mix(-0.045, 0, clamp(f / on) ** 0.8) : f < off ? 0.008 * ((f - on) / (off - on)) : 0.008 + (f - off) / 900;
      const ms = clamp((f - on) / (off - on)) * 8, live = f >= on && f < off;
      return (
        <FullStage shake={shakeAt(f, on, 20)}>
          <Kicker t={t} yaw={-0.2} pitch={0.03} zoom={3.5 + f * 0.004} target={[205, -110, 45]} at={[520, 750]} hit={live ? 0.75 + 0.2 * Math.sin(f / 2) : f >= off ? 1 - (f - off) / 8 : 0} />
          {f >= on - 6 && <Big x={60} y={370} size={170} anchor="start" mono color={live ? C.amber : C.white}>{`${(ms / 1000).toFixed(3)} s`}</Big>}
        </FullStage>
      );
    }
    case 'chain': {
      const cut = at('Speed', 119) - 3, hit = at('easy', 96);
      if (f < cut) {
        const t = f < hit ? mix(-0.62, 0, clamp((f - hit + 58) / 58)) : (f - hit) / 75, w = clamp(f / hit);
        return (
          <FullStage shake={shakeAt(f, hit, 22)}>
            <Kicker t={t} yaw={mix(-0.95, -0.45, ease(w))} pitch={0.08} zoom={mix(1.02, 1.12, w)} target={[mix(-620, 40, ease((f - hit + 62) / 62)), -450, 0]} at={[480, 740]} hit={f >= hit ? 1 - (f - hit) / 9 : 0} />
          </FullStage>
        );
      }
      const hip = at('hip', 156), knee = at('knee', 178), foot = at('foot', 202);
      const k = f < hip ? 0 : f < knee ? ease((f - hip - 4) / (knee - hip - 4)) : 1 + ease((f - knee - 4) / (foot - knee - 4));
      const t = f < foot ? mix(-0.16, 0, clamp((f - cut) / (foot - cut)) ** 0.9) : (f - foot) / 420;
      return (
        <FullStage shake={shakeAt(f, foot, 16)}>
          <Kicker t={t} yaw={-0.38} pitch={0.05} zoom={1.5 + (f - cut) * 0.0022} target={[30, -330, 0]} at={[480, 750]} chain={f >= hip - 4 ? k : undefined} hit={f >= foot ? 1 - (f - foot) / 10 : 0} />
        </FullStage>
      );
    }
    case 'trade': {
      const cut = at("It's", 106) - 2;
      if (f < cut) {
        // easy kicks land together, hard ones spread
        const hard = at('harder', 19) + 4, P = view({ pos: [0, 5, -30], look: [0, 7.2, 0], f: 3500, cx: 480, cy: 790 });
        const soft: [number, number, number][] = [[-0.4, 7.4, -9], [0.3, 8, -5], [0.1, 6.8, 0], [-0.2, 7.7, 5], [0.45, 7.1, 10]];
        const wild: [number, number, number][] = [[-2.2, 9.6, hard + 6], [1.9, 5.4, hard + 14], [3.75, 8.7, hard + 23], [-3.8, 6.9, hard + 33], [0.8, 9.9, hard + 42], [-1.3, 4.7, hard + 50], [2.6, 10.2, hard + 58]];
        const dot = ([x, y, h]: [number, number, number], i: number, color: string, dim: number) => { const g = f - h, q = P([x, y, 0]), fall = 1 - out3((g + 6) / 6); if (g < -6) return null; return <g key={`${color}${i}`} opacity={dim}><g transform={`translate(${q[0]} ${q[1] + 260 * fall}) scale(${1 + 1.4 * fall})`}><circle r={42} fill={color} opacity={0.9} /><circle r={42} fill="none" stroke={C.bg} strokeWidth={5} /></g>{g >= 0 && g < 9 && <circle cx={q[0]} cy={q[1]} r={42 + g * 11} fill="none" stroke={color} strokeWidth={9 * (1 - g / 9)} />}</g>; };
        const isHard = f >= hard;
        return (
          <FullStage>
            <Posts P={P} z={0} />
            <Top />
            {soft.map((s, i) => dot(s, i, C.ice, isHard ? 0.35 : 1))}{wild.map((s, i) => dot(s, i, C.amber, 1))}
            <Big x={60} y={350} size={110} anchor="start" color={isHard ? C.amber : C.ice}>{isHard ? 'Hard kicks' : 'Easy kicks'}</Big>
          </FullStage>
        );
      }
      const g = f - cut, k = ease((g - 4) / (at('trade-off', 162) - cut)), base = 1090, H = 560, bar = (x: number, h: number, color: string, label: string) => (
        <g><rect x={x} y={base - H} width={300} height={H} fill="none" stroke={color} strokeWidth={6} opacity={0.5} /><rect x={x} y={base - H * h} width={300} height={H * h} fill={color} opacity={0.85} /><Big x={x + 150} y={base - H - 40} size={76} color={color}>{label}</Big></g>);
      return <FullStage>{bar(110, mix(0.3, 0.95, k), C.amber, 'Speed')}{bar(550, mix(0.95, 0.3, k), C.ice, 'Accuracy')}</FullStage>;
    }
    case 'need': {
      const cut = at('and', 77) - 3, full = at('everything', 35);
      if (f < cut) {
        const t = f < full ? mix(-0.4, 0, clamp(f / full)) : (f - full) / 170, p = f < full ? 0.25 + 0.68 * ease(f / full) : 0.93 + 0.012 * Math.sin(f);
        return (
          <FullStage shake={shakeAt(f, full, 22)}>
            <Kicker t={t} yaw={-0.7} pitch={0.06} zoom={1.12 + f * 0.002} target={[20, -430, 0]} at={[400, 740]} hit={f >= full ? 1 - (f - full) / 9 : 0} />
            <rect x={790} y={460} width={96} height={620} rx={14} fill={C.bg} stroke={C.white} strokeWidth={6} /><rect x={802} y={1068 - 596 * p} width={72} height={596 * p} rx={8} fill={C.amber} />
            <Big x={886} y={425} size={76} anchor="end">Leg</Big>
          </FullStage>
        );
      }
      // the only lane that scores from 70 yards
      const g = f - cut, k = ease(g / 26), F = mix(2300, 3900, ease(g / (d - cut))), P = view({ pos: [0, 7, -13], look: [0, 2.5, LONG], f: F, cx: 480, cy: mix(700, 620, k) }), far = LONG * k, shown = out3((f - at('two', 107)) / 8);
      return (
        <FullStage>
          <Turf P={P} dist={LONG} from={-8} />
          <Poly P={P} pts={[[0, 0.02, 0], [-HALF * k, 0.02, far], [HALF * k, 0.02, far]]} fill={C.ice} opacity={0.5} />
          {[-1, 1].map((s) => <L3 key={s} P={P} a={[0, 0.02, 0]} b={[s * HALF * k, 0.02, far]} w={9} color={C.ice} />)}
          <Posts P={P} z={LONG} good={0.7 * clamp((g - 24) / 8)} />
          <Top o={shown} />
          <Tumble P={P} at={[0, 0.17, 0]} f={0} min={110} />
          {shown > 0 && <Big x={60} y={370} size={170 * (1 + 0.2 * (1 - shown))} anchor="start" mono color={C.ice}>±2.5°</Big>}
        </FullStage>
      );
    }
    case 'tick': {
      // a clock face, then in to the first second: 6 degrees a tick, 2.5 of them usable
      const k = ease((f - at('clock', 10)) / 26), R = mix(325, 2500, k), cx = mix(480, 330, k), top = mix(510, 560, k), cy = top + R, fill = out3((f - at('less', 37)) / 14);
      const pt = (deg: number, r: number) => [cx + r * Math.sin((deg * Math.PI) / 180), cy - r * Math.cos((deg * Math.PI) / 180)];
      const wedge = (a: number, r0: number, r1: number) => { const n = 12, o = Array.from({ length: n + 1 }, (_, i) => pt((a * i) / n, r1)), q = Array.from({ length: n + 1 }, (_, i) => pt((a * (n - i)) / n, r0)); return [...o, ...q].map((p) => p.map((v) => v.toFixed(1)).join(',')).join(' '); };
      const inner = k > 0.5 ? R - 620 : 0, one = out3((f - at('one', 63)) / 8), hand = pt(0, R * 0.93), L = pt(6, R - 70), M = pt(1.25, R - 330);
      return (
        <FullStage>
          <circle cx={cx} cy={cy} r={R} fill="#07111D" stroke={C.ice} strokeWidth={12} />
          {Array.from({ length: 60 }, (_, i) => { const big = i % 5 === 0, a = pt(i * 6, R - 6), b = pt(i * 6, R - (big ? 1 : 0.6) * mix(56, 130, k)); return <line key={i} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={big ? C.white : C.ice} strokeWidth={mix(big ? 10 : 5, big ? 16 : 12, k)} />; })}
          <polygon points={wedge(6, inner, R - 10)} fill={C.ice} opacity={0.14 + 0.1 * one} />
          <polygon points={wedge(2.52 * fill, inner, R - 10)} fill={C.amber} opacity={0.85} />
          <line x1={cx} y1={cy} x2={hand[0]} y2={hand[1]} stroke={C.amber} strokeWidth={mix(9, 14, k)} strokeLinecap="round" />
          {k < 1 && <circle cx={cx} cy={cy} r={22} fill={C.amber} />}
          {fill > 0.5 && <Big x={cx - 40} y={M[1] + 40} size={92} mono color={C.amber} anchor="end">2.5°</Big>}
          {one > 0 && <Big x={L[0] + 40} y={L[1] + 180} size={84} anchor="start" color={C.ice} opacity={one}>1 tick</Big>}
        </FullStage>
      );
    }
  }
};
