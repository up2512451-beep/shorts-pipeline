import React from 'react';
import { Img, staticFile } from 'remotion';
import { C } from './parts';
import { FullStage, Big, shakeAt } from './Pitch';
import { Rig } from './Lift';
import { Athlete } from './Athlete';
import { bodySurfaces, bodyFloor } from './body';
import { joints, type Pose } from './hang';
import { hookK } from './lifter';
import { clamp, ease, mix } from './grip';
import { PEAK_H, RISER, STEP_MARKS, climb, job, pickStep, soreness, type StepShot } from './step';
import type { At } from './kick';
import type { VisualProps } from './index';

const pop = (t: number) => (t < 0 ? 0 : 1 + 0.25 * (1 - clamp(t / 7)) ** 3);
const two = (n: number) => String(n).padStart(2, '0');

const Pic: React.FC<{ name: string; opacity?: number }> = ({ name, opacity = 1 }) =>
  opacity <= 0.004 ? null : <Img src={staticFile(`step/${name}.jpg`)} style={{ position: 'absolute', left: 0, top: 0, width: 1080, height: 1920, opacity }} />;
/** The leg at height `up` (0 bent, 1 standing). `hot` lights the front thigh amber, `calm` ice blue. */
const Leg: React.FC<{ up: number; hot?: number; calm?: number }> = ({ up, hot = 0, calm = 0 }) => {
  const i = two(pickStep(up));
  return <><Pic name={`none_${i}`} /><Pic name={`ice_${i}`} opacity={calm} /><Pic name={`hot_${i}`} opacity={hot} /></>;
};
/** Zooms by z about the picture point (cx, cy), which lands on (sx, sy). */
const View: React.FC<{ z: number; cx?: number; cy?: number; sx?: number; sy?: number; children: React.ReactNode }> = ({ z, cx = 400, cy = 1000, sx = 500, sy = 780, children }) => (
  <div style={{ position: 'absolute', left: 0, top: 0, width: 1080, height: 1920, transformOrigin: '0 0', transform: `translate(${sx - cx * z}px, ${sy - cy * z}px) scale(${z})` }}>{children}</div>
);
const Draw: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <svg width={1080} height={1920} viewBox="0 0 1080 1920" style={{ position: 'absolute', inset: 0, overflow: 'visible' }} aria-hidden>{children}</svg>
);
const Text: React.FC<{ x: number; y: number; size: number; since?: number; color?: string; anchor?: 'start' | 'middle' | 'end'; children: React.ReactNode }> = ({ x, y, size, since = 99, color, anchor = 'middle', children }) =>
  since < 0 ? null : <Big x={x} y={y} size={size * pop(since)} color={color} anchor={anchor}>{children}</Big>;
const Shade: React.FC<{ h: number }> = ({ h }) => <div style={{ position: 'absolute', left: 0, right: 0, top: 0, height: h, background: 'linear-gradient(rgba(5,7,11,0.94) 62%, rgba(5,7,11,0))' }} />;
/** The step under the foot, drawn on the leg picture. */
const Block: React.FC = () => { const y = STEP_MARKS[0].heel[1] + 32, x = STEP_MARKS[0].heel[0] - 60; return <Draw><rect x={x} y={y} width={420} height={140} rx={6} fill="#0A121C" stroke={C.quiet} strokeWidth={5} /></Draw>; };
/** Fat arrow with a dark edge from a to b. */
const Fat: React.FC<{ a: [number, number]; b: [number, number]; color?: string; w?: number }> = ({ a, b, color = C.white, w = 20 }) => {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 24) return null;
  const u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], h = w * 2.2, q = [b[0] - u[0] * h, b[1] - u[1] * h];
  const head = `${b[0]},${b[1]} ${q[0] - u[1] * w * 1.6},${q[1] + u[0] * w * 1.6} ${q[0] + u[1] * w * 1.6},${q[1] - u[0] * w * 1.6}`;
  return <g>{([[C.bg, 14], [color, 0]] as const).map(([c, k]) => <g key={k} stroke={c} fill={c} strokeLinejoin="round"><line x1={a[0]} y1={a[1]} x2={q[0]} y2={q[1]} strokeWidth={w + k} strokeLinecap="round" /><polygon points={head} strokeWidth={3 + k} /></g>)}</g>;
};
/** Two legs of the same person: left goes up, right comes down. */
const Split: React.FC<{ f: number; hot?: [number, number]; dim?: [number, number]; z?: number; children?: React.ReactNode; over?: React.ReactNode }> = ({ f, hot = [1, 1], dim = [1, 1], z = 0.68 }) => (
  <>{(['up', 'down'] as const).map((way, k) => { const j = job(f, way); return (
    <div key={way} style={{ position: 'absolute', left: k * 490, top: 0, width: k ? 590 : 490, height: 1920, overflow: 'hidden', opacity: dim[k] }}>
      <View z={z} cx={385} cy={960} sx={k ? 220 : 225} sy={775}><Leg up={j.up} hot={hot[k] * j.work} /><Block /></View>
    </div>); })}</>
);
const Divider = () => <line x1={490} x2={490} y1={250} y2={1190} stroke={C.grid} strokeWidth={6} />;

/** Whole body on a step. (x, y) = where the planted foot stands. */
const Climber: React.FC<{ t: number; x: number; y: number; z: number; lit?: boolean }> = ({ t, x, y, z, lit = true }) => {
  const c = climb(t), fl = bodyFloor(bodySurfaces(c.joints)), sole = 24;
  return <g transform={`translate(${x} ${y}) scale(${z})`}>
    <path d={`M-420 ${RISER} H-66 V0 H330`} fill="none" stroke={C.quiet} strokeWidth={6 / z} strokeLinejoin="round" />
    <Athlete pose="stand" joints={c.joints} yaw={0} pitch={0} farDim={0.5} cx={c.hip[0]} groundY={c.hip[1] - sole + fl} strokeScale={2 / z} bright highlight={lit ? 'legs' : undefined} hotSide={c.planted} />
  </g>;
};

const LEAN: Pose = [-24, 44, 14, 22, 26, 74, 8, 70, 12, 0];
/** A body leaning back on a rope that a falling weight pulls the other way. `k` 0-1 = how far the weight has won. */
const Tug: React.FC<{ k: number; f: number }> = ({ k, f }) => {
  const j = joints(LEAN), fl = bodyFloor(bodySurfaces(j)), z = 0.98, x = mix(270, 430, k) + 2 * Math.sin(f * 2.2), y = 1130, w = j.wristL;
  const hx = x + w[0] * z, hy = y + (w[1] - fl) * z, px = 815, py = hy - 46, wy = mix(660, 985, k) + 0;
  return <g>
    <path d={`M20 ${y} H745 V1230`} fill="none" stroke={C.ice} strokeWidth={6} opacity={0.7} />
    <g transform={`translate(${x} ${y}) scale(${z})`}><Athlete pose="stand" joints={j} yaw={0} pitch={0} farDim={0.5} cx={0} groundY={0} strokeScale={2 / z} bright highlight="arms" /></g>
    <path d={`M${hx - 70} ${hy + 8} L${hx} ${hy} L${px} ${py - 46} A46 46 0 0 1 ${px + 46} ${py} V${wy - 100}`} fill="none" stroke={C.white} strokeWidth={11} strokeLinejoin="round" strokeLinecap="round" />
    <circle cx={px} cy={py} r={40} fill="#0A121C" stroke={C.quiet} strokeWidth={6} /><circle cx={px} cy={py} r={8} fill={C.quiet} />
    <circle cx={px + 46} cy={wy} r={112} fill="#1C1405" stroke={C.amber} strokeWidth={8} /><circle cx={px + 46} cy={wy} r={86} fill="none" stroke={C.amber} strokeWidth={4} opacity={0.7} /><circle cx={px + 46} cy={wy} r={22} fill={C.amber} />
    {[0, 1, 2].map((i) => { const s = (f * 3 + i * 40) % 120; return k > 0.05 && k < 0.98 ? <line key={i} x1={x - 60 - s} x2={x - 110 - s} y1={y - 14 - i * 9} y2={y - 14 - i * 9} stroke={C.white} strokeWidth={5} opacity={0.7 * (1 - s / 120)} strokeLinecap="round" /> : null; })}
  </g>;
};

/** Eight fibers holding a weight; `gone` 0-1 = how many have let go, `strain` 0-1 = how hard the rest are pulled. */
const ON = [1, 4, 6];
const Fibers: React.FC<{ f: number; gone: number; strain: number; drop: number }> = ({ f, gone, strain, drop }) => {
  const top = 470, y = mix(870, 985, drop);
  return <g>
    <rect x={130} y={top - 34} width={720} height={34} rx={8} fill="#0A121C" stroke={C.bone} strokeWidth={5} />
    {Array.from({ length: 8 }, (_, i) => {
      const x = 175 + i * 90, on = ON.includes(i), order = [0, 2, 3, 5, 7].indexOf(i), off = on ? 0 : clamp(gone * 5 - order), shiver = on ? strain * 5 * Math.sin(f * 2.3 + i * 2) : 0, sagx = off * 34 * (i % 2 ? 1 : -1);
      const d = `M${x} ${top} C${x + sagx + shiver} ${mix(top, y, 0.35)} ${x - sagx + shiver} ${mix(top, y, 0.65)} ${x} ${y}`, n = 11;
      return <g key={i} opacity={1 - 0.62 * off}><path d={d} fill="none" stroke={off > 0.5 ? C.quiet : C.amber} strokeWidth={on ? 34 - 9 * strain : 30} strokeLinecap="butt" opacity={0.28 + (on ? 0.4 * strain : 0)} />
        <path d={d} fill="none" stroke={off > 0.5 ? C.quiet : C.amber} strokeWidth={on ? 34 - 9 * strain : 30} strokeDasharray={`5 ${(y - top) / n - 5}`} />
        {[-1, 1].map((s) => <path key={s} d={d} transform={`translate(${s * (on ? 17 - 4.5 * strain : 15)} 0)`} fill="none" stroke={off > 0.5 ? C.quiet : on && strain > 0.3 ? '#FDE68A' : C.amber} strokeWidth={4} />)}</g>;
    })}
    <rect x={130} y={y} width={720} height={92} rx={14} fill="#1C1405" stroke={C.amber} strokeWidth={7} /><path d={`M170 ${y + 46} H810`} stroke={C.amber} strokeWidth={4} opacity={0.5} strokeDasharray="26 16" />
  </g>;
};

const X = (h: number) => 150 + (h / 96) * 710, BASE = 1075, Y = (s: number) => BASE - s * 560;
const curve = (to: number, k: number) => Array.from({ length: 97 }, (_, h) => h).filter((h) => h <= to).map((h, i) => `${i ? 'L' : 'M'}${X(h).toFixed(1)} ${Y(soreness(h) * k).toFixed(1)}`).join('');
const Axes = () => <g><line x1={X(0)} x2={X(96)} y1={BASE} y2={BASE} stroke={C.quiet} strokeWidth={6} strokeLinecap="round" />
  {[0, 24, 48, 72].map((h, i) => <g key={h}><line x1={X(h)} x2={X(h)} y1={BASE} y2={BASE + 18} stroke={C.quiet} strokeWidth={6} /><Text x={X(h)} y={BASE + 68} size={48}>{`Day ${i + 1}`}</Text></g>)}</g>;

export const Step: React.FC<VisualProps & { shot: StepShot; at: At }> = ({ localFrame: f, duration: d, shot, at }) => {
  const stage = (body: React.ReactNode, over?: React.ReactNode, shake = 0, shade: number | null = 470) => (
    <><div style={{ position: 'absolute', inset: 0, overflow: 'hidden', isolation: 'isolate', transform: `translate(${shake}px, ${-shake * 0.6}px)` }}>{body}{shade ? <Shade h={shade} /> : null}</div><FullStage>{over}</FullStage></>
  );
  switch (shot) {
    case 'hook': {
      const b = at('But', 50), n = at("isn't", 84);
      if (f < b - 2) return (
        <FullStage shake={shakeAt(f, 22, 16)}>
          <Rig k={hookK(f)} plates={4} yaw={-1.12 + f * 0.003} pitch={0.07} zoom={1.05 + f * 0.0025} target={[30, -400, 0]} at={[520, 990]} jitter={(f < 22 ? 5 : 2) * Math.sin(f * 2.4)} highlight="legs" />
          <Text x={60} y={325} size={104} anchor="start">First day back</Text>
        </FullStage>
      );
      const g = f - b + 2, off = clamp((f - n) / 5), up = ease(g / (n - b + 4));
      return stage(
        <View z={1.42 + g * 0.003} cx={mix(430, 400, up)} cy={mix(940, 830, up)} sx={500} sy={820}><Leg up={up} hot={1 - 0.94 * off} /></View>,
        f < n ? <Text x={490} y={370} size={150} color={C.amber}>Lifting?</Text> : <Text x={490} y={370} size={130} since={f - n}>Not the lift</Text>, shakeAt(f, n, 16));
    }
    case 'study': {
      const cut = at('step', 58) + 11, u = at('going', 98), o = at('other', 124), c = at('coming', 142);
      if (f < cut) return <FullStage><Climber t={f / 60 + 0.04} x={mix(500, 470, f / cut)} y={1095} z={0.88 + f * 0.001} /></FullStage>;
      const second = f >= o - 2;
      return stage(
        <Split f={second ? f - c + 44 : f - u + 44} dim={[second ? 0.45 : 1, second ? 1 : 0.2]} />,
        <><Divider /><Text x={245} y={330} size={104} since={f - u} color={second ? C.white : C.amber}>Up</Text><Text x={735} y={330} size={104} since={f - c} color={C.amber}>Down</Text>
          {f >= u && !second && <Fat a={[430, 1040]} b={[430, 1040 - 260 * ease((f - u) / 10)]} />}{f >= c && <Fat a={[850, 780]} b={[850, 780 + 260 * ease((f - c) / 10)]} />}</>, 0, 400);
    }
    case 'ask': {
      const w = at('which', 54), k = f >= w ? 0.5 + 0.5 * Math.sin((f - w) / 4) : 0;
      return stage(<Split f={f + 6} z={0.68 + f * 0.0004} dim={f >= w ? [0.55 + 0.45 * k, 1 - 0.45 * k] : [1, 1]} />,
        <><Divider />{f < w ? <><Text x={245} y={330} size={104}>Up</Text><Text x={735} y={330} size={104}>Down</Text></>
          : <><Text x={245} y={350} size={mix(120, 160, k)} color={k > 0.5 ? C.amber : C.white}>?</Text><Text x={735} y={350} size={mix(160, 120, k)} color={k > 0.5 ? C.white : C.amber}>?</Text></>}</>, 0, 400);
    }
    case 'reveal': {
      const o = at('one', 16), c = at('coming', 26), t = ease((f - o) / 8), s = 0.78 + 0.22 * Math.sin(f / 2.4);
      if (f >= c + 6) { const g = f - c - 6; return stage(<View z={1.42 + g * 0.004} cx={430} cy={900} sx={500} sy={800}><Leg up={1 - ease((g + 6) / 30)} hot={s} /></View>, <Text x={490} y={370} size={170} color={C.amber}>Sore</Text>); }
      return stage(<Split f={f + 10} hot={[1 - t, 1 + 3 * t]} dim={[1 - 0.6 * t, 1]} />,
        <><Divider />{f >= o && <><Text x={245} y={330} size={104} since={f - o}>Fine</Text><Text x={735} y={330} size={104} since={f - o} color={C.amber}>Sore</Text></>}</>, shakeAt(f, o, 14), 400);
    }
    case 'tug': {
      const l = at('loses', 54), i = at('It', 95) - 3, s = at('stretched', 134);
      if (f < 34) return stage(<View z={1.25 + f * 0.003} cx={400} cy={960} sx={480} sy={790}><Leg up={1 - ease(f / 34)} hot={0.95} /><Block /></View>, <Fat a={[840, 520]} b={[840, 520 + 340 * ease(f / 24)]} w={26} />, 0, null);
      if (f < i) return <FullStage shake={shakeAt(f, l, 8)}><Tug k={0.06 + 0.94 * ease((f - l + 4) / (i - l + 2))} f={f} />{f >= l && <Text x={880} y={360} size={120} since={f - l} anchor="end">Losing</Text>}</FullStage>;
      const g = f - i, k = ease((f - s + 14) / 36), up = 1 - k, m = STEP_MARKS[pickStep(up)].quad, a = m[5], b = m[10], c: [number, number] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      const toward = (p: [number, number], v: number): [number, number] => [mix(c[0], p[0], v), mix(c[1], p[1], v)], pull = 0.35 + 0.1 * Math.sin(f / 3);
      const p0 = m[1], p1 = m[13], n: [number, number] = [(p1[1] - p0[1]) / Math.hypot(p1[0] - p0[0], p1[1] - p0[1]), -(p1[0] - p0[0]) / Math.hypot(p1[0] - p0[0], p1[1] - p0[1])], q = (p: [number, number], o: number): [number, number] => [p[0] + n[0] * o, p[1] + n[1] * o], mid: [number, number] = [(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2];
      return stage(
        <View z={1.5 + g * 0.0015} cx={mix(450, 420, k)} cy={mix(760, 880, k)} sx={440} sy={790}><Leg up={up} hot={1} />
          <Draw>{f < s ? <><Fat a={toward(a, 1.6)} b={toward(a, pull)} w={15} /><Fat a={toward(b, 1.6)} b={toward(b, pull)} w={15} /></>
            : <><Fat a={q(mid, 95)} b={q([mix(mid[0], p0[0], 0.4 + 0.6 * k), mix(mid[1], p0[1], 0.4 + 0.6 * k)], 95)} w={15} /><Fat a={q(mid, 95)} b={q([mix(mid[0], p1[0], 0.4 + 0.6 * k), mix(mid[1], p1[1], 0.4 + 0.6 * k)], 95)} w={15} /></>}</Draw></View>,
        f < s ? <Text x={490} y={370} size={150}>Pulling</Text> : <Text x={490} y={370} size={150} since={f - s} color={C.amber}>Stretched</Text>);
    }
    case 'fibers': {
      const w = at('fewer', 7), e = at('each', 50), m = at('more', 68), gone = clamp((f - w + 2) / 24), st = ease((f - e) / (m - e + 8));
      return <FullStage shake={st > 0.7 ? 3 * Math.sin(f * 2.7) : 0}>
        <g transform={`translate(490 760) scale(${1 + 0.0012 * f}) translate(-490 -760)`}><Fibers f={f} gone={gone} strain={st} drop={ease(f / d)} /></g>
        {f < m ? <Text x={490} y={330} size={110} since={f - w}>Fewer fibers</Text> : <Text x={490} y={330} size={110} since={f - m} color={C.amber}>More strain</Text>}
      </FullStage>;
    }
    case 'peak': {
      const p = at('peaks', 51), h = f < p ? PEAK_H * ease((f + 4) / (p + 4)) : PEAK_H, s = soreness(h);
      return stage(<div style={{ position: 'absolute', inset: 0, opacity: 0.42 }}><View z={1.25} cx={400} cy={920} sx={500} sy={760}><Leg up={0.35 + 0.05 * Math.sin(f / 9)} hot={s} /></View></div>,
        <><Axes /><path d={`${curve(h, 1)}L${X(h)} ${Y(s)}L${X(h)} ${BASE}L${X(0)} ${BASE}Z`} fill={C.amber} opacity={0.16} /><path d={`${curve(h, 1)}L${X(h)} ${Y(s)}`} fill="none" stroke={C.amber} strokeWidth={14} strokeLinejoin="round" strokeLinecap="round" />
          <circle cx={X(h)} cy={Y(s)} r={70 + 8 * Math.sin(f / 2)} fill="url(#hot)" /><circle cx={X(h)} cy={Y(s)} r={17} fill={C.white} />
          <Text x={490} y={380} size={120} color={f >= p ? C.amber : C.white} since={f >= p ? f - p : 99}>{f >= p ? 'Peak' : 'Soreness'}</Text></>, shakeAt(f, p, 9), null);
    }
    case 'protect': {
      const e = at('easy', 18), cut = at('helps', 44) - 2, p = at('protect', 56), t = ease((f - p + 2) / 20);
      if (f < cut) return <FullStage><Rig k={0.08 + 0.92 * ease((f - 2) / 24)} plates={1} yaw={-1.05 + f * 0.004} pitch={0.05} zoom={1.0 + f * 0.003} target={[30, -400, 0]} at={[520, 940]} /><Text x={490} y={340} size={110} since={f - e} color={C.ice}>Easy session</Text></FullStage>;
      const k = mix(1, 0.34, t);
      return stage(<div style={{ position: 'absolute', inset: 0, opacity: 0.42 }}><View z={1.25} cx={400} cy={920} sx={500} sy={760}><Leg up={0.5 + 0.45 * Math.sin((f - cut) / 14)} hot={1 - t} calm={t} /></View></div>,
        <><Axes /><path d={curve(96, 1)} fill="none" stroke={C.amber} strokeWidth={8} strokeDasharray="20 16" opacity={0.75 * t} /><path d={`${curve(96, k)}L${X(96)} ${BASE}L${X(0)} ${BASE}Z`} fill={t > 0.4 ? C.ice : C.amber} opacity={0.2} />
          <path d={curve(96, k)} fill="none" stroke={t > 0.4 ? C.ice : C.amber} strokeWidth={14} strokeLinejoin="round" strokeLinecap="round" />{t > 0 && t < 1 && <Fat a={[X(PEAK_H), Y(1) + 30]} b={[X(PEAK_H), Y(k) - 30]} />}
          <Text x={490} y={380} size={120} since={f - p} color={C.ice}>Less sore</Text></>, 0, null);
    }
    case 'final': {
      const cut = at("You'll", 50) - 2, th = at('three', d - 10);
      if (f < cut) return <FullStage><Rig k={0.1 + 0.9 * ease(f / 24)} plates={1} yaw={-0.62 - f * 0.003} pitch={0} zoom={1.12 + f * 0.003} target={[50, -430, 60]} at={[540, 960]} /><Text x={490} y={340} size={112} color={C.white}>Day 1: light</Text></FullStage>;
      const g = f - cut;
      return <FullStage><Climber t={0.5 + g / 110} x={400} y={1095} z={0.88 + g * 0.001} lit={false} />{f >= th - 14 && <><Text x={880} y={560} size={130} since={f - th + 14} anchor="end">Day 3</Text><Text x={880} y={690} size={130} since={f - th + 14} color={C.ice} anchor="end">Easy</Text></>}</FullStage>;
    }
  }
};
