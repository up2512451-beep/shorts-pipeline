import React from 'react';
import { Img, staticFile } from 'remotion';
import { C } from './parts';
import { FullStage, Big, shakeAt } from './Pitch';
import { Athlete } from './Athlete';
import { clamp, ease, mix } from './grip';
import { theme } from '../theme';
import { BENCH, markAt, pick, rep, squatBody, thrustBody, type Move, type SquatShot } from './squat';
import type { XY } from './grip';
import type { At } from './kick';
import type { VisualProps } from './index';

const pop = (t: number) => (t < 0 ? 0 : 1 + 0.25 * (1 - clamp(t / 7)) ** 3);
type Look = 'none' | 'hams' | 'front';
const PX = 1600;

const Pic: React.FC<{ name: string; opacity?: number }> = ({ name, opacity = 1 }) =>
  opacity <= 0.004 ? null : <Img src={staticFile(`squat/${name}.jpg`)} style={{ position: 'absolute', left: 0, top: 0, width: PX, height: PX, opacity }} />;
const Leg: React.FC<{ move: Move; t: number; look?: Look; over?: Look; mixIn?: number }> = ({ move, t, look = 'hams', over, mixIn = 0 }) => {
  const i = String(pick(move, t)).padStart(2, '0');
  return <><Pic name={`${move}_${look}_${i}`} />{over ? <Pic name={`${move}_${over}_${i}`} opacity={mixIn} /> : null}</>;
};
/** Zooms by z; picture point (cx, cy) lands on screen point (sx, sy). Edges fade so the square frame never shows. */
const View: React.FC<{ z: number; cx: number; cy: number; sx?: number; sy?: number; children: React.ReactNode; draw?: React.ReactNode }> = ({ z, cx, cy, sx = 500, sy = 780, children, draw }) => (
  <div style={{ position: 'absolute', left: 0, top: 0, width: PX, height: PX, transformOrigin: '0 0', transform: `translate(${sx - cx * z}px, ${sy - cy * z}px) scale(${z})` }}>
    {children}
    <svg width={PX} height={PX} viewBox={`0 0 ${PX} ${PX}`} style={{ position: 'absolute', inset: 0, overflow: 'visible' }} aria-hidden>{draw}</svg>
  </div>
);
const Text: React.FC<{ x: number; y: number; size: number; since?: number; color?: string; anchor?: 'start' | 'middle' | 'end'; children: React.ReactNode }> = ({ x, y, size, since = 99, color, anchor = 'middle', children }) =>
  since < 0 ? null : <Big x={x} y={y} size={size * pop(since)} color={color} anchor={anchor}>{children}</Big>;
const Shade: React.FC<{ h: number }> = ({ h }) => <div style={{ position: 'absolute', left: 0, right: 0, top: 0, height: h, background: 'linear-gradient(rgba(5,7,11,0.94) 62%, rgba(5,7,11,0))' }} />;
const Fat: React.FC<{ a: XY; b: XY; color?: string; w?: number }> = ({ a, b, color = C.white, w = 18 }) => {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < w * 2.4) return null;
  const u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], h = w * 2.2, q = [b[0] - u[0] * h, b[1] - u[1] * h];
  const head = `${b[0]},${b[1]} ${q[0] - u[1] * w * 1.6},${q[1] + u[0] * w * 1.6} ${q[0] + u[1] * w * 1.6},${q[1] - u[0] * w * 1.6}`;
  return <g>{([[C.bg, 12], [color, 0]] as const).map(([c, k]) => <g key={k} stroke={c} fill={c} strokeLinejoin="round"><line x1={a[0]} y1={a[1]} x2={q[0]} y2={q[1]} strokeWidth={w + k} strokeLinecap="round" /><polygon points={head} strokeWidth={3 + k} /></g>)}</g>;
};
const Ring: React.FC<{ at: XY; since: number; f: number; r?: number; color?: string }> = ({ at, since, f, r = 52, color = C.white }) =>
  since < 0 ? null : <circle cx={at[0]} cy={at[1]} r={r * pop(since) + 4 * Math.sin(f / 4)} fill="none" stroke={color} strokeWidth={8} />;
const along = (p: XY[], t: number): XY => { const s = clamp(t) * (p.length - 1), i = Math.min(p.length - 2, Math.floor(s)); return [mix(p[i][0], p[i + 1][0], s - i), mix(p[i][1], p[i + 1][1], s - i)]; };
const dir = (a: XY, b: XY): XY => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };

/** A loaded bar seen end-on. */
const Plate: React.FC<{ x: number; y: number; r: number; w?: number }> = ({ x, y, r, w = 6 }) => <g>
  <circle cx={x} cy={y} r={r} fill="#1C1405" fillOpacity={0.72} stroke={C.amber} strokeWidth={w} /><circle cx={x} cy={y} r={r * 0.76} fill="none" stroke={C.amber} strokeWidth={w * 0.6} opacity={0.7} /><circle cx={x} cy={y} r={r * 0.16} fill={C.amber} />
</g>;
/** Whole body squatting under a bar, feet planted at (x, y). */
const Squatter: React.FC<{ t: number; x: number; y: number; z: number; lit?: boolean }> = ({ t, x, y, z, lit }) => {
  const j = squatBody(t), a = j.ankleL, n = j.neck;
  return <g transform={`translate(${x} ${y}) scale(${z})`}>
    <line x1={-520} x2={520} y1={2} y2={2} stroke={C.quiet} strokeWidth={6 / z} />
    <Athlete pose="stand" joints={j} yaw={0} pitch={0} farDim={0.45} cx={-a[0]} groundY={0} strokeScale={2 / z} bright highlight={lit ? 'legs' : undefined} />
    <Plate x={n[0] - a[0] - 34} y={n[1] - a[1] - 2} r={118} w={6 / z} />
  </g>;
};
/** Whole body doing a hip thrust off a bench, feet planted at (x, y). */
const Thruster: React.FC<{ t: number; x: number; y: number; z: number }> = ({ t, x, y, z }) => {
  const { joints: j, hip } = thrustBody(t);
  return <g transform={`translate(${x} ${y}) scale(${z})`}>
    <line x1={-860} x2={320} y1={2} y2={2} stroke={C.quiet} strokeWidth={6 / z} />
    <rect x={BENCH[0] - 190} y={BENCH[1] + 14} width={250} height={44} rx={14} fill="#0A121C" stroke={C.quiet} strokeWidth={6 / z} /><path d={`M${BENCH[0] - 150} ${BENCH[1] + 58} V0 M${BENCH[0] + 20} ${BENCH[1] + 58} V0`} stroke={C.quiet} strokeWidth={10 / z} />
    <Athlete pose="stand" joints={j} yaw={0} pitch={0} farDim={0.45} cx={hip[0]} groundY={0} strokeScale={2 / z} bright highlight="hips" />
    <Plate x={hip[0] + 24} y={hip[1] - 96} r={104} w={6 / z} />
  </g>;
};

export const Squat: React.FC<VisualProps & { shot: SquatShot; at: At }> = ({ localFrame: f, duration: d, shot, at }) => {
  const stage = (body: React.ReactNode, over?: React.ReactNode, shake = 0, shade: number | null = 440) => (
    <><div style={{ position: 'absolute', inset: 0, overflow: 'hidden', isolation: 'isolate', transform: `translate(${shake}px, ${-shake * 0.6}px)` }}>{body}{shade ? <Shade h={shade} /> : null}</div><FullStage>{over}</FullStage></>
  );
  switch (shot) {
    case 'hook': {
      const h = at('hamstrings', 30) - 3, dp = at('deep', 64);
      if (f < h) return <FullStage shake={shakeAt(f, 15, 12)}><Squatter t={f < 14 ? 0.42 + 0.58 * Math.sin((clamp((f + 1) / 15) * Math.PI) / 2) : 1 - 0.5 * ease((f - 17) / 20)} x={470} y={1130} z={0.98 + f * 0.0015} /><Text x={60} y={320} size={82} anchor="start">Not your hamstrings</Text></FullStage>;
      const g = f - h, t = f < dp - 10 ? 0.1 + 0.35 * ease(g / (dp - 10 - h)) : 0.45 + 0.55 * ease((f - dp + 10) / 14), off = ease((f - dp) / 14), m = markAt('squat', t);
      const c: XY = [(m.hip[0] + m.knee[0]) / 2, (m.hip[1] + m.knee[1]) / 2];
      return stage(<View z={1.34 + g * 0.002} cx={c[0]} cy={mix(c[1], 800, 0.35)} sx={480} sy={760}><Leg move="squat" t={t} over="none" mixIn={off} /></View>,
        f < dp ? <Text x={490} y={350} size={124} color={C.amber} since={g}>Hamstrings</Text> : <Text x={490} y={350} size={138} since={f - dp}>No growth</Text>, shakeAt(f, dp, 14));
    }
    case 'study': {
      const gl = at('glutes', 50), q = at('quads', 74), w = at('why', 92) - 4, hm = at('hamstrings', 112);
      const t = rep(f + 4, 50), ham = f >= w, k = 0.7 + 0.3 * Math.sin((f - w) / 3);
      const p: XY = [660, 715];
      return stage(<View z={1.18 + f * 0.0008} cx={p[0]} cy={p[1]} sx={500} sy={800}>{ham ? <Leg move="squat" t={t} look="none" over="hams" mixIn={k} /> : <Leg move="squat" t={t} look="none" over="front" mixIn={ease((f - gl + 8) / 10)} />}</View>,
        ham ? <Text x={490} y={350} size={124} color={C.amber} since={f - Math.min(hm, w + 4)}>Hamstrings?</Text>
          : f < gl ? <Text x={490} y={350} size={124}>10 weeks</Text>
            : <><Text x={60} y={350} size={88} color={C.ice} anchor="start" since={f - gl}>Glutes ↑</Text><Text x={900} y={350} size={88} color={C.ice} anchor="end" since={f - q}>Quads ↑</Text></>);
    }
    case 'path': {
      const s = at('sit', 62), a = at('starts', 42), h = at('hooks', 84), b = at('below', 98), m = markAt('squat', 0), top = m.ham[0], end = m.ham[m.ham.length - 1];
      const run = f < h - 4 ? 0.02 : 0.02 + 0.98 * ease((f - h + 4) / (b - h + 6)), p = along(m.ham, run), zoom = ease(f / 20), focus = mix(0, 1, ease((f - h) / 20));
      const sit = f >= a && f < h, low = f >= b;
      return stage(
        <View z={mix(1.25, 2.0, zoom) + f * 0.0008} cx={mix(top[0], end[0], focus) + 30} cy={mix(mix(780, top[1] + 90, zoom), end[1] - 60, focus)} sx={480} sy={790}
          draw={<><path d={`M${m.ham.filter((_, i) => i / (m.ham.length - 1) <= run).concat([p]).map((q) => q.join(' ')).join('L')}`} fill="none" stroke="#FDE68A" strokeWidth={9} strokeLinecap="round" opacity={f >= a ? 0.9 : 0} />
            <Ring at={top} since={f - a} f={f} r={38} />{f >= h - 4 ? <><circle cx={p[0]} cy={p[1]} r={34} fill={C.amber} opacity={0.35} /><circle cx={p[0]} cy={p[1]} r={13} fill={C.white} /></> : null}<Ring at={end} since={f - b} f={f} r={38} /></>}>
          <Leg move="squat" t={0} /></View>,
        low ? <Text x={490} y={350} size={116} since={f - b}>Below the knee</Text> : sit ? <Text x={490} y={350} size={124} since={f - s}>Sit bone</Text> : null);
    }
    case 'pull':
    case 'cancel': {
      const pull = shot === 'pull', st = at('stretches', 36), kn = at('bending', 74), lo = at('loose', 104), cn = at('cancel', 28);
      const t = pull ? (f < kn - 6 ? 0.55 * ease((f + 2) / (st + 14)) : 0.55 + 0.45 * ease((f - kn + 6) / (lo - kn + 14))) : 1 - 0.03 * Math.sin(f / 8), m = markAt('squat', t);
      const top = m.ham[0], end = m.ham[m.ham.length - 1], u = dir(along(m.ham, 0.35), top), v = dir(end, along(m.ham, 0.65)), n: XY = [-u[1] * 0, 120];
      const hipOn = pull ? f >= st - 3 : true, kneeOn = pull ? f >= kn : true, gh = pull ? ease((f - st + 3) / 14) : 1, gk = pull ? ease((f - kn) / 18) : 1, meet = pull ? 0 : ease((f - cn + 10) / 12), hit = !pull && f >= cn;
      const A = (p: XY, w: XY, a: number, b: number): [XY, XY] => [[p[0] + w[0] * a + n[0], p[1] + w[1] * a + n[1]], [p[0] + w[0] * b + n[0], p[1] + w[1] * b + n[1]]];
      const [a1, a2] = A(along(m.ham, 0.46), u, 0, 210 * gh * (1 - meet)), [b1, b2] = A(along(m.ham, 0.96), v, 0, 190 * gk * (1 - meet));
      return stage(
        <View z={(pull ? 1.3 : 1.42) + f * 0.001} cx={mix(560, 600, t)} cy={mix(560, 720, t)} sx={470} sy={790} draw={<>{hipOn && !hit ? <Fat a={a1} b={a2} color={C.amber} /> : null}{kneeOn && !hit ? <Fat a={b1} b={b2} color={C.ice} /> : null}
          {pull ? <><Ring at={m.hip} since={f - st + 6} f={f} r={62} color={C.amber} /><Ring at={m.knee} since={f - kn} f={f} r={62} color={C.ice} /></> : null}</>}>
          <Leg move="squat" t={t} over="none" mixIn={hit ? 0.75 * ease((f - cn) / 10) : 0} /></View>,
        hit ? <Text x={490} y={350} size={116} since={f - cn}>Canceled out</Text> : <>
          <g transform={`translate(${meet * 150} 0)`}><Text x={60} y={350} size={100} color={C.amber} anchor="start" since={pull ? f - st : 99}>Stretch</Text></g>
          <g transform={`translate(${-meet * 150} 0)`}><Text x={900} y={350} size={100} color={C.ice} anchor="end" since={pull ? f - lo : 99}>Loose</Text></g></>, shakeAt(f, pull ? -99 : cn, 14));
    }
    case 'one': {
      const o = at('one', 40), t = f < o ? 0.1 * ease(f / o) + 0.25 * ease(f / o) : 0.35 + 0.65 * ease((f - o) / 20), m = markAt('hinge', t), top = m.ham[0], u = dir(along(m.ham, 0.4), top), g = along(m.ham, 0.5), q: XY = [g[0] - 120, g[1]];
      return stage(<View z={1.22 + f * 0.0015} cx={600} cy={540} sx={480} sy={790} draw={<><Ring at={m.hip} since={f - 4} f={f} r={66} color={C.amber} />
        {f >= o ? <Fat a={q} b={[q[0] + u[0] * 200 * ease((f - o) / 16), q[1] + u[1] * 200 * ease((f - o) / 16)]} color={C.amber} /> : null}</>}><Leg move="hinge" t={t} /></View>,
        <Text x={490} y={350} size={124} since={f - o}>One end</Text>);
    }
    case 'curl': {
      const c = at('curl', 18), s = at('study', 62), n = at('fourteen', 110), tw = at('twelve', 138), t = f < c - 4 ? 0 : rep(f - c + 4, 54), m = markAt('curl', t), v = Math.round(14 * ease((f - n + 8) / 12));
      return stage(<View z={0.8 + f * 0.0005} cx={655} cy={560} sx={505} sy={800} draw={<><path d={`M${m.hip[0] - 110} ${m.hip[1] + 118} H${m.hip[0] + 440}`} stroke={C.quiet} strokeWidth={26} strokeLinecap="round" /><path d={`M${m.hip[0] - 150} ${m.hip[1] + 110} V${m.hip[1] - 300}`} stroke={C.quiet} strokeWidth={26} strokeLinecap="round" />
        {f < s ? <Ring at={m.knee} since={f - c} f={f} r={66} color={C.amber} /> : null}</>}><Leg move="curl" t={t} /></View>,
        f < n - 8 ? <Text x={490} y={350} size={124} since={f - c}>Seated curl</Text>
          : <><Text x={490} y={400} size={210} color={C.amber} since={f - n + 8}>{`+${v}%`}</Text>{f >= tw ? <Text x={490} y={490} size={70} since={f - tw}>in 12 weeks</Text> : null}</>, shakeAt(f, n, 9), 520);
    }
    case 'payoff': {
      const c = at('Curl', 44) - 3, q = at('quads', 24);
      if (f < c) return stage(<View z={1.2 + f * 0.002} cx={660} cy={800} sx={500} sy={800}><Leg move="squat" t={rep(f + 2, 46)} look="front" /></View>, <Text x={490} y={350} size={138} color={C.ice} since={f - q + 8}>Squat</Text>);
      const g = f - c;
      return stage(<View z={0.82 + g * 0.001} cx={655} cy={560} sx={505} sy={800}><Leg move="curl" t={rep(g, 46)} /></View>, <Text x={490} y={350} size={138} color={C.amber} since={g}>Curl</Text>);
    }
    case 'follow': {
      const h = at('hip', 46) - 4, b = at('squats', 74), t = 1 - rep(f + 12, 44), versus = f >= b;
      return <FullStage shake={shakeAt(f, at('thrusts', 56), 8)}>
        {versus ? <Squatter t={0.5 + 0.5 * rep(f - b + 6, 44)} x={470} y={1120} z={0.78} lit /> : <Thruster t={t} x={705} y={1080} z={0.86} />}
        <rect x={60} y={250} width={330} height={92} rx={46} fill={C.ice} /><text x={225} y={314} textAnchor="middle" fontFamily={theme.font.sans} fontWeight={800} fontSize={54} fill={C.bg}>Follow</text>
        <text x={420} y={314} fontFamily={theme.font.sans} fontWeight={700} fontSize={52} fill={C.white}>Under the Skin</text>
        {f >= h ? <Text x={60} y={440} size={82} anchor="start" since={f - h}>{versus ? 'or squats?' : 'Next: hip thrusts'}</Text> : null}
      </FullStage>;
    }
  }
};
