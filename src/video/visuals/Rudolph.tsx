import React from 'react';
import { C } from './parts';
import { project, depthOf, sphereLines, type P3 } from './wire';
import { FullStage, Big, shakeAt } from './Pitch';
import { Athlete } from './Athlete';
import { loft, limb, hull2, type Section, type Surface } from './body';
import { deerPose, antler, runJoints, BOLT_MPH, DEER_MPH, VESSELS, type Gait, type DeerPose, type Leg, type RudolphShot } from './reindeer';
import type { At } from './kick';
import type { VisualProps } from './index';

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const out3 = (v: number) => 1 - (1 - clamp(v)) ** 3;
const ease = (v: number) => { const c = clamp(v); return c * c * (3 - 2 * c); };
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** Repeatable 0-1 noise. */
const rnd = (n: number) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };
const RED = '#FF3B3B', COLD = '#7DD3FC', GREEN = '#4ADE80';

/* ---------- the reindeer ---------- */
function deerSurfaces(p: DeerPose): Surface[] {
  const T = Math.hypot(p.chest[0] - p.hip[0], p.chest[1] - p.hip[1]), d: P3 = [(p.chest[0] - p.hip[0]) / T, (p.chest[1] - p.hip[1]) / T, 0], up: P3 = [d[1], -d[0], 0];
  // [along hip->chest, half-height, half-width, raise]
  const K = [[-0.2, 50, 38, 34], [-0.12, 84, 66, 20], [0.02, 102, 84, 10], [0.25, 104, 90, 2], [0.5, 118, 98, -8], [0.78, 130, 94, -8], [0.98, 116, 78, 4], [1.12, 84, 56, 20], [1.2, 46, 34, 30]];
  const secs: Section[] = K.map(([t, a, b, o]) => ({ c: [p.hip[0] + d[0] * T * t + up[0] * o, p.hip[1] + d[1] * T * t + up[1] * o, 0], e1: up, e2: [0, 0, 1], a, b }));
  const out: Surface[] = [loft('trunk', [], secs, 7, 14)];
  const neckA: P3 = [p.chest[0] + 10, p.chest[1] - 35, 0];
  out.push(limb('neck', [], neckA, [p.poll[0] - 14, p.poll[1] + 22, 0], [[0, 104], [0.35, 88], [0.7, 66], [1, 50]], {}));
  out.push(limb('head', [], [p.poll[0] - 26, p.poll[1] - 6, 0], [p.nose[0] - 6, p.nose[1] - 2, 0], [[0, 46], [0.2, 56], [0.45, 48], [0.7, 36], [0.9, 37], [1, 32]], { capA: true, capB: true }));
  for (const s of [1, -1]) out.push(limb('ear', [], [p.poll[0] - 22, p.poll[1] - 28, s * 36], [p.poll[0] - 78, p.poll[1] - 56, s * 96], [[0, 12], [0.4, 22], [1, 6]], { flat: 0.5, capB: true }));
  out.push(limb('tail', [], [p.hip[0] - 125, p.hip[1] - 50, 0], [p.hip[0] - 172, p.hip[1] - 12, 0], [[0, 22], [0.5, 26], [1, 10]], { capB: true }));
  const hoof = (l: Leg) => limb('hoof', [], l.fet, l.hoof, [[0, 17], [0.5, 21], [1, 27]], { capA: true });
  for (const l of [p.legs.hindL, p.legs.hindR]) out.push(limb('thigh', [], l.top, l.mid, [[0, 88], [0.4, 78], [1, 48]], { capA: true, capB: true }), limb('shank', [], l.mid, l.low, [[0, 48], [0.35, 38], [1, 22]], { capB: true }), limb('cannon', [], l.low, l.fet, [[0, 21], [0.5, 16], [1, 18]], { capB: true }), hoof(l));
  for (const l of [p.legs.foreL, p.legs.foreR]) out.push(limb('arm', [], l.top, l.mid, [[0, 66], [0.5, 56], [1, 38]], { capA: true, capB: true }), limb('shank', [], l.mid, l.low, [[0, 38], [0.4, 28], [1, 20]], { capB: true }), limb('cannon', [], l.low, l.fet, [[0, 20], [0.5, 15], [1, 17]], { capB: true }), hoof(l));
  return out;
}
const IR: Record<string, [string, string]> = { trunk: ['#3B1A78', '#7C5CE0'], neck: ['#4A1D8A', '#8B5CF6'], head: ['#7A1F7A', '#E05CC8'], thigh: ['#2A1B6B', '#5B63E0'], arm: ['#2A1B6B', '#5B63E0'], shank: ['#14245C', '#3B72D9'], cannon: ['#0D2550', '#2C7FC9'], hoof: ['#0A2340', '#2389A8'], ear: ['#14245C', '#3B72D9'], tail: ['#14245C', '#3B72D9'] };

interface DeerProps { phase: number; gait?: Gait; head?: number; x: number; y: number; zoom: number; yaw?: number; pitch?: number; glow?: number; antlers?: boolean; ir?: boolean; fur?: number; heat?: number; bright?: boolean; ghost?: number; focus?: 'nose' | 'trunk'; inside?: (s: (p: P3) => [number, number], pose: DeerPose) => React.ReactNode; collar?: boolean }
/** Ground point under the body sits at (x, y), or with `focus` that part of the animal does. */
const Deer: React.FC<DeerProps> = ({ phase, gait = 'gallop', head = 0, x, y, zoom, yaw = 0, pitch = 0.05, glow = 0.8, antlers = true, ir, fur = 0, heat = 0, ghost = 1, focus, inside, collar = true }) => {
  const p = deerPose(phase, gait, head), S = deerSurfaces(p), pr = (q: P3) => project(q, yaw, pitch);
  const f0 = focus === 'nose' ? pr(p.nose) : focus === 'trunk' ? pr([(p.hip[0] + p.chest[0]) / 2, p.hip[1], 0]) : [0, 0];
  const w = 2 / zoom, order = S.map((s, i) => [i, depthOf(s.center, yaw, pitch)]).sort((a, b) => a[1] - b[1]).map((o) => S[o[0]]);
  const n = pr(p.nose), nr = 33 * (pr([p.nose[0], p.nose[1] - 10, p.nose[2]])[1] - n[1]) / -10;
  const horns = (s: 1 | -1) => antlers && antler(p.poll, s).map((b, i) => { const q = b.map(pr).map((v) => v.join(',')).join(' '); return <g key={`${s}${i}`}><polyline points={q} fill="none" stroke={C.bg} strokeWidth={(i ? 17 : 23)} strokeLinecap="round" strokeLinejoin="round" /><polyline points={q} fill="none" stroke={ir ? '#2389A8' : C.bone} strokeWidth={i ? 9 : 14} strokeLinecap="round" strokeLinejoin="round" opacity={s > 0 ? 1 : 0.6} /></g>; });
  const far: 1 | -1 = depthOf([0, 0, 1], yaw, pitch) > 0 ? -1 : 1;
  const tc = pr([(p.hip[0] + p.chest[0]) / 2 + 60, p.hip[1], 0]);
  const eye = pr([p.poll[0] + 62, p.poll[1] + 4, -far * 46]);
  return (
    <g transform={`translate(${x - f0[0] * zoom} ${y - f0[1] * zoom}) scale(${zoom})`} opacity={ghost}>
      {horns(far)}
      {order.map((s, i) => {
        const runs: string[] = [], hairs: string[] = [];
        for (const l of s.lines) { let cur: string[] = []; l.pts.forEach((q, k) => {
          const face = depthOf(l.nrm[k], yaw, pitch);
          if (face > -0.08) { const [a, b] = pr(q); cur.push(`${a.toFixed(1)} ${b.toFixed(1)}`); if (fur > 0 && (s.bone === 'trunk' || s.bone === 'neck' || s.bone === 'thigh' || s.bone === 'arm')) { const j = rnd(k * 7.3 + i * 31 + l.pts.length), L = (26 + 40 * j) * fur, e = pr([q[0] + l.nrm[k][0] * L * 0.75 - L * 0.7, q[1] + l.nrm[k][1] * L * 0.75 + L * 0.45, q[2] + l.nrm[k][2] * L * 0.4]); hairs.push(`M${a.toFixed(1)} ${b.toFixed(1)}L${e[0].toFixed(1)} ${e[1].toFixed(1)}`); } }
          else { if (cur.length > 1) runs.push('M' + cur.join('L')); cur = []; } });
          if (cur.length > 1) runs.push('M' + cur.join('L')); }
        const [fill, line] = ir ? IR[s.bone] : ['#0A1525', C.ice];
        return <g key={i}><polygon points={hull2(s.outline.map(pr)).map((q) => q.join(',')).join(' ')} fill={fill} stroke={fill} strokeWidth={3 * w} strokeLinejoin="round" />
          <path d={runs.join('')} fill="none" stroke={line} strokeWidth={1.5 * w} opacity={0.95} strokeLinecap="round" strokeLinejoin="round" />
          {hairs.length > 0 && <path d={hairs.join('')} stroke={C.white} strokeWidth={2.2 * w} opacity={0.75} strokeLinecap="round" />}</g>;
      })}
      {collar && !ir && Array.from({ length: 7 }, (_, i) => { const a = Math.PI * (i / 6 - 0.5), t = 0.42, cx = mix(p.chest[0] + 10, p.poll[0] - 14, t), cy = mix(p.chest[1] - 35, p.poll[1] + 22, t); const q = pr([cx + 70 * Math.sin(a), cy + 52 * Math.sin(a), -far * 88 * Math.cos(a)]); return <circle key={i} cx={q[0]} cy={q[1]} r={13} fill={C.amber} stroke={C.bg} strokeWidth={3} />; })}
      {heat > 0 && <ellipse cx={tc[0]} cy={tc[1]} rx={mix(260, 520, heat)} ry={mix(150, 330, heat)} fill="url(#hot)" opacity={0.8 * heat} />}
      {inside?.(pr, p)}
      <circle cx={eye[0]} cy={eye[1]} r={11} fill={ir ? '#E05CC8' : C.white} />
      {horns(-far as 1 | -1)}
      {glow > 0 && <circle cx={n[0]} cy={n[1]} r={nr * mix(2.2, 5, glow)} fill="url(#red)" opacity={0.55 + 0.35 * glow} />}
      <circle cx={n[0]} cy={n[1]} r={nr} fill={ir ? '#FFE45C' : RED} stroke={ir ? RED : '#FFB4B4'} strokeWidth={ir ? 9 : 3} />
      <circle cx={n[0] - nr * 0.3} cy={n[1] - nr * 0.35} r={nr * 0.22} fill="#FFFFFF" opacity={0.75} />
    </g>
  );
};
const Defs = () => <defs><radialGradient id="red"><stop offset="0" stopColor={RED} stopOpacity="0.95" /><stop offset="0.35" stopColor={RED} stopOpacity="0.45" /><stop offset="1" stopColor={RED} stopOpacity="0" /></radialGradient><radialGradient id="cold"><stop offset="0.25" stopColor={COLD} stopOpacity="0.8" /><stop offset="1" stopColor={COLD} stopOpacity="0" /></radialGradient><linearGradient id="beam" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stopColor="#FFD2D2" stopOpacity="0.75" /><stop offset="1" stopColor={RED} stopOpacity="0" /></linearGradient></defs>;

/* ---------- people ---------- */
/** Sprinter with feet on (x, y); bobs so there is real flight between steps. */
const Runner: React.FC<{ phase: number; x: number; y: number; zoom: number; hat?: boolean; yaw?: number; lean?: number }> = ({ phase, x, y, zoom, hat, yaw = -0.25, lean = 8 }) => {
  const j = runJoints(phase, lean), step = ((phase * 2) % 1 + 1) % 1, fly = step > 0.48 ? 34 * Math.sin(Math.PI * ((step - 0.48) / 0.52)) : 0;
  const feet = Math.max(j.toeL[1], j.toeR[1], j.ankleL[1], j.ankleR[1]) + 24, h = project([j.head[0], j.head[1] - feet, 0], yaw, 0.05);
  return (
    <g transform={`translate(${x} ${y - fly * zoom}) scale(${zoom})`}>
      <Athlete pose="stand" joints={j} yaw={yaw} pitch={0.05} cx={0} groundY={0} strokeScale={1.9 / zoom} bright />
      {hat && <g transform={`translate(${h[0]} ${h[1] - 34}) rotate(-6)`}>
        <path d="M-58 0 C-50 -80 -10 -120 -60 -128 C-110 -132 -140 -80 -132 -40 C-110 -84 -70 -70 -58 0 L58 0 C52 -60 10 -120 -50 -128" fill="#B91C1C" stroke={RED} strokeWidth={5} strokeLinejoin="round" />
        <rect x={-68} y={-16} width={136} height={34} rx={17} fill={C.white} /><circle cx={-132} cy={-36} r={22} fill={C.white} /></g>}
    </g>
  );
};

/* ---------- winter ---------- */
const Tree: React.FC<{ x: number; y: number; h: number; f: number; id: number }> = ({ x, y, h, f, id }) => {
  const tier = (k: number) => { const top = -h + k * h * 0.24, w = h * (0.17 + 0.09 * k), b = top + h * 0.4; return `M0 ${top}L${w} ${b}L${-w} ${b}Z`; };
  return <g transform={`translate(${x} ${y})`}>
    <rect x={-h * 0.03} y={-h * 0.14} width={h * 0.06} height={h * 0.14} fill="none" stroke={C.ice} strokeWidth={3} opacity={0.4} />
    {[2, 1, 0].map((k) => <path key={k} d={tier(k)} fill="#071320" stroke={C.ice} strokeWidth={3} opacity={0.55} strokeLinejoin="round" />)}
    {Array.from({ length: 9 }, (_, i) => { const u = rnd(id * 13 + i), v = rnd(id * 29 + i * 3), yy = -h * 0.9 + v * h * 0.74, on = Math.sin(f / 5 + i * 2.1 + id) > -0.2; return <circle key={i} cx={(u - 0.5) * (yy + h) * 0.5} cy={yy} r={Math.max(5, h * 0.018)} fill={[RED, C.amber, GREEN][i % 3]} opacity={on ? 0.95 : 0.3} />; })}
    <path d={Array.from({ length: 10 }, (_, i) => { const r = i % 2 ? h * 0.022 : h * 0.052, a = -Math.PI / 2 + (i * Math.PI) / 5; return `${i ? 'L' : 'M'}${r * Math.cos(a)} ${-h + r * Math.sin(a)}`; }).join('') + 'Z'} fill={C.amber} />
  </g>;
};
/** Snowy night: moving trees with lights, ground streaks and falling snow. `scroll` = px the ground has moved left. */
const Winter: React.FC<{ f: number; scroll: number; ground: number; trees?: boolean; size?: number; top?: number }> = ({ f, scroll, ground, trees = true, size = 1, top = 0 }) => (
  <g>
    {trees && Array.from({ length: 6 }, (_, i) => { const span = 6 * 300, x = ((i * 300 - scroll * 0.32) % span + span) % span - 220; return <Tree key={i} id={i} f={f} x={x} y={ground - 62 * size} h={(340 + 170 * rnd(i + 3)) * size} />; })}
    <rect x={-60} y={ground - 62 * size} width={1200} height={900} fill="#060D18" />
    <line x1={-60} x2={1140} y1={ground - 62 * size} y2={ground - 62 * size} stroke={C.ice} strokeWidth={4} opacity={0.6} />
    {Array.from({ length: 16 }, (_, i) => { const y = ground - 40 + (i % 6) * 46 * size, k = 1 + (i % 6) * 0.13, span = 1500, x = ((i * 337 - scroll * k) % span + span) % span - 200; return <line key={i} x1={x} x2={x + 150 + 90 * rnd(i)} y1={y} y2={y} stroke={C.ice} strokeWidth={4} opacity={0.38} strokeLinecap="round" />; })}
    <Snow f={f} drift={scroll} top={top} />
  </g>
);
const Snow: React.FC<{ f: number; drift?: number; top?: number; n?: number }> = ({ f, drift = 0, top = 0, n = 46 }) => (
  <g>{Array.from({ length: n }, (_, i) => { const z = 0.4 + rnd(i * 3.1), x = ((rnd(i) * 1300 - drift * 0.22 * z - f * 1.5) % 1300 + 1300) % 1300 - 110, y = top + ((rnd(i * 7.7) * 1920 + f * 7 * z) % 1920); return <circle key={i} cx={x} cy={y} r={3 + 5 * z * rnd(i * 5)} fill={C.white} opacity={0.3 + 0.35 * rnd(i * 9)} />; })}</g>
);
/** Snow kicked up behind a hoof. */
const Spray: React.FC<{ x: number; y: number; f: number; k?: number }> = ({ x, y, f, k = 1 }) => (
  <g>{Array.from({ length: 16 }, (_, i) => { const a = ((f * 1.0 + i * 3.7) % 14) / 14, v = 120 + 230 * rnd(i * 2.3); return <circle key={i} cx={x - v * a * 1.5 * k} cy={y - (v * a - 260 * a * a) * 0.9 * k} r={(4 + 8 * rnd(i)) * (1 - a) * k} fill={C.white} opacity={0.8 * (1 - a)} />; })}</g>
);
const TopBand: React.FC<{ h?: number }> = ({ h = 470 }) => <g><defs><linearGradient id="tb" x1="0" y1="0" x2="0" y2="1"><stop offset="0.7" stopColor={C.bg} stopOpacity="0.85" /><stop offset="1" stopColor={C.bg} stopOpacity="0" /></linearGradient></defs><rect x={-40} y={-40} width={1160} height={h + 40} fill="url(#tb)" /></g>;

/** Wandering capillary: starts on the left rim of a unit circle and winds across. */
const vessel = (i: number, n: number): string => { const row = (i + 0.5) / n * 2 - 1, tilt = (i % 3) * 1.05; return Array.from({ length: 26 }, (_, k) => { const t = k / 25 * 2.2 - 1.1, y = row * 1.1 + 0.09 * Math.sin(t * 7 + i * 1.9) + 0.04 * Math.sin(t * 17 + i), a = tilt; return `${k ? 'L' : 'M'}${(t * Math.cos(a) - y * Math.sin(a)).toFixed(3)} ${(t * Math.sin(a) + y * Math.cos(a)).toFixed(3)}`; }).join(''); };
/** Round microscope view of a nose lining with `n` vessels. */
const Scope: React.FC<{ id: string; x: number; y: number; r: number; n: number; f: number; grow?: number }> = ({ id, x, y, r, n, f, grow = 1 }) => (
  <g transform={`translate(${x} ${y}) scale(${r})`}>
    <clipPath id={id}><circle r={1} /></clipPath><circle r={1} fill="#2A0A0E" />
    <g clipPath={`url(#${id})`}>{Array.from({ length: n }, (_, i) => { const d = vessel(i, n); return <g key={i} fill="none" strokeLinecap="round"><path d={d} stroke="#C62828" strokeWidth={0.036} pathLength={1} strokeDasharray="1 1" strokeDashoffset={1 - clamp(grow * 1.6 - rnd(i) * 0.6)} /><path d={d} stroke="#FFB4A8" strokeWidth={0.017} pathLength={1} strokeDasharray="0.02 0.09" strokeDashoffset={-f * 0.012 * (i % 2 ? 1 : -1)} opacity={grow >= 1 ? 0.95 : 0} /></g>; })}</g>
    <circle r={1} fill="none" stroke={C.white} strokeWidth={9 / r} />
  </g>
);

const GROUND = 1120, STRIDE = 13; // frames per reindeer stride

export const Rudolph: React.FC<VisualProps & { shot: RudolphShot; at: At }> = ({ localFrame: f, duration: d, shot, at }) => {
  const gal = 0.18 + f / STRIDE, run = 0.1 + f / 15;
  switch (shot) {
    case 'hook': {
      const cut = at('badly', d - 28) - 2;
      if (f < cut) {
        // Rudolph comes from behind, fills the frame and leaves Bolt
        const k = f / cut, dx = mix(60, 860, ease(k) * 0.75 + k * 0.25), bx = 760 - 560 * ease((f - 12) / (cut - 10));
        return (
          <FullStage>
            <Defs /><Winter f={f} scroll={f * 58} ground={GROUND - 30} />
            <Runner phase={run} x={bx} y={GROUND - 40} zoom={0.82} />
            <Spray x={dx - 330} y={GROUND + 30} f={f} k={1.2} />
            <Deer phase={gal} x={dx - 60} y={GROUND + 40} zoom={0.86} yaw={-0.22} glow={0.6 + 0.2 * Math.sin(f / 4)} />
            <TopBand />
            <Big x={60} y={345} size={104} anchor="start">Bolt vs Rudolph</Big>
          </FullStage>
        );
      }
      // long after: Bolt is a speck on the horizon
      const g = f - cut;
      return (
        <FullStage shake={shakeAt(f, cut + 2, 20)}>
          <Defs /><Winter f={f} scroll={f * 58} ground={GROUND - 20} />
          <Runner phase={run} x={95 - g * 0.4} y={GROUND - 60} zoom={0.21 - g * 0.0008} />
          <Spray x={230} y={GROUND + 20} f={f} k={1.3} />
          <Deer phase={gal} x={455 - g * 0.5} y={GROUND + 30} zoom={0.58 + g * 0.0012} yaw={-0.3} glow={0.95} />
        </FullStage>
      );
    }
    case 'speeds': {
      const cut = at('reindeer', 70) - 3, v = Math.min(BOLT_MPH, BOLT_MPH * out3((f + 4) / (at('28', 27) + 8)));
      if (f < cut) return (
        <FullStage>
          <Defs /><Winter f={f} scroll={f * 34} ground={GROUND} />
          <Spray x={400} y={GROUND + 20} f={f} k={0.8} />
          <Runner phase={run} x={500} y={GROUND + 30} zoom={0.84 + f * 0.0012} />
          <TopBand h={380} /><Big x={60} y={350} size={130} anchor="start" mono color={C.ice}>{`${Math.round(v)} mph`}</Big>
        </FullStage>
      );
      const g = f - cut, hit = at('50', 103) - cut, w = hit > 0 ? mix(BOLT_MPH, DEER_MPH, ease(g / hit)) : DEER_MPH, pop = 1 + 0.25 * (g >= hit ? 1 - out3((g - hit) / 7) : 0);
      return (
        <FullStage shake={shakeAt(g, hit, 16)}>
          <Defs />
          <defs><clipPath id="up"><rect x={-60} y={0} width={1200} height={640} /></clipPath><clipPath id="dn"><rect x={-60} y={640} width={1200} height={1300} /></clipPath></defs>
          <g clipPath="url(#up)"><Winter f={f} scroll={f * 34 * 0.55} ground={600} trees={false} size={0.5} /><Runner phase={run} x={mix(560, 510, ease(g / 60))} y={612} zoom={0.37} /></g>
          <g clipPath="url(#dn)"><rect x={-60} y={640} width={1200} height={1300} fill={C.bg} /><Winter f={f} scroll={g * 62} ground={GROUND} size={0.7} top={640} />
            <Spray x={260} y={GROUND + 20} f={f} k={1.1} /></g>
          <line x1={-60} x2={1140} y1={640} y2={640} stroke={C.white} strokeWidth={6} />
          <Deer phase={gal} x={mix(-420, 420, out3(g / 14)) + g * 0.6} y={GROUND + 35} zoom={0.56} yaw={-0.18} glow={0.7} />
          <Big x={60} y={400} size={100} anchor="start" mono color={C.ice}>28 mph</Big>
          <Big x={60} y={770} size={118 * pop} anchor="start" mono color={C.amber}>{`${Math.round(w)} mph`}</Big>
        </FullStage>
      );
    }
    case 'calf': {
      const go = at('outrun', d - 30), x = mix(-60, 380, ease((f + 4) / 22)) + 760 * ease((f - go + 6) / 30);
      return (
        <FullStage>
          <Defs /><Winter f={f} scroll={f * 30} ground={GROUND - 30} />
          <Runner phase={0.1 + f / 19} x={mix(700, 640, ease((f - go + 6) / 34))} y={GROUND - 40} zoom={0.84} hat lean={13} />
          <Spray x={x - 160} y={GROUND + 40} f={f} k={0.8} />
          <Deer phase={0.2 + f / 9} x={x} y={GROUND + 50} zoom={0.47} yaw={-0.2} antlers={false} glow={0.5} collar={false} />
          <TopBand h={400} /><Big x={60} y={345} size={110} anchor="start">1 day old</Big>
        </FullStage>
      );
    }
    case 'push': {
      const cut = at('bolt', 107) - 2, cut2 = at('rudolph', 147) - 2;
      if (f < cut) {
        // one footstrike, slowed down
        const on = at('pushes', 48), off = at('second', 87) + 4, live = f >= on && f < off, ph = f < on ? mix(-0.09, 0, f / on) : f < off ? mix(0, 0.24, (f - on) / (off - on)) : 0.24 + (f - off) * 0.006;
        const j = runJoints(ph), foot = Math.max(j.toeL[1], j.ankleL[1]) + 24, s = 1.75, fx = j.ankleL[0], up = Math.max(0, -ph) * 900 + Math.max(0, ph - 0.24) * 800;
        return (
          <FullStage shake={shakeAt(f, on, 18)}>
            <Defs /><Winter f={f} scroll={f * 9} ground={GROUND - 10} trees={false} />
            <g transform={`translate(${470 - fx * s * 0.55} ${GROUND + 20 - up}) scale(${s})`}><Athlete pose="stand" joints={j} yaw={-0.25} pitch={0.05} cx={0} groundY={foot - Math.max(j.toeL[1], j.toeR[1], j.ankleL[1], j.ankleR[1]) - 24} strokeScale={1.2} bright highlight="feet" glow={1} /></g>
            {live && <ellipse cx={470 + fx * s * 0.45 + 40} cy={GROUND + 20} rx={250} ry={60} fill="url(#hot)" opacity={0.75} />}
            <TopBand h={420} />{f >= on - 4 && <Big x={60} y={360} size={150} anchor="start" mono color={live ? C.amber : C.white}>{`${(0.1 * clamp((f - on) / (off - on))).toFixed(2)} s`}</Big>}
          </FullStage>
        );
      }
      const ring = (x: number, y: number, t: number, key: number) => t < 0 ? null : <g key={key}><ellipse cx={x} cy={y} rx={95} ry={42} fill="url(#hot)" opacity={0.9} /><ellipse cx={x} cy={y} rx={80 * (1 + 0.6 * (1 - out3(t / 7)))} ry={32 * (1 + 0.6 * (1 - out3(t / 7)))} fill="none" stroke={C.amber} strokeWidth={9} /></g>;
      if (f < cut2) { const t = f - at('two', 125), z = 0.86 + (f - cut) * 0.0012, yaw = -1.05, foot = (n: 'L' | 'R') => { const q = project([0, 0, n === 'L' ? 36 : -36], yaw, 0.05); return [600 + q[0] * z, GROUND - 20 + q[1] * z]; }; return (
        <FullStage>
          <Defs /><Winter f={f} scroll={f * 4} ground={GROUND - 30} />
          {ring(foot('R')[0], foot('R')[1], t - 5, 1)}{ring(foot('L')[0], foot('L')[1], t, 0)}
          <g transform={`translate(600 ${GROUND - 20}) scale(${z})`}><Athlete pose="stand" yaw={yaw} pitch={0.05} cx={0} groundY={0} strokeScale={1.9 / z} bright highlight="feet" /></g>
          <TopBand h={400} /><Big x={60} y={350} size={120} anchor="start">2 feet</Big>
        </FullStage>
      ); }
      const t = f - at('four', d - 14) + 10, z = 0.7, p = deerPose(0, 'stand', 0.4);
      return (
        <FullStage shake={shakeAt(f, at('four', d - 14), 16)}>
          <Defs /><Winter f={f} scroll={f * 4} ground={GROUND - 30} />
          {[p.legs.hindL, p.legs.hindR, p.legs.foreR, p.legs.foreL].map((l, i) => { const q = project([l.hoof[0], 0, l.hoof[2]], -0.3, 0.05); return ring(400 + q[0] * z, GROUND + q[1] * z - 8, t - i * 3, i); })}
          <Deer phase={0} gait="stand" head={0.4} x={400} y={GROUND} zoom={z} yaw={-0.3} glow={0.7} />
          <TopBand h={330} /><Big x={60} y={350} size={120} anchor="start" color={C.amber}>4 feet</Big>
        </FullStage>
      );
    }
    case 'coat': {
      const fur = out3((f - at('winter', 36) + 6) / 14), hot = ease((f - at('coat', 50)) / (at('overheat', d - 22) - at('coat', 50) + 6)), z = mix(0.8, 1.02, ease(f / d));
      return (
        <FullStage>
          <Defs /><Winter f={f} scroll={f * 58} ground={GROUND} />
          <Spray x={230} y={GROUND + 20} f={f} />
          <Deer phase={gal} x={470} y={740} focus="trunk" zoom={z} yaw={-0.2} fur={fur} heat={hot * (0.88 + 0.12 * Math.sin(f / 2.5))} glow={0.5} />
          {hot > 0.15 && Array.from({ length: 5 }, (_, i) => { const a = ((f * 1.3 + i * 11) % 34) / 34, x = 250 + i * 110; return <path key={i} d={`M${x} ${560 - a * 190} q28 -28 0 -56 t0 -56`} fill="none" stroke={C.amber} strokeWidth={10} strokeLinecap="round" opacity={hot * Math.sin(Math.PI * a)} />; })}
        </FullStage>
      );
    }
    case 'nose': {
      const cut = at('scientists', 27) - 3;
      if (f < cut) { const k = out3((f + 3) / 16); return (
        <FullStage>
          <Defs /><Winter f={f} scroll={f * 58} ground={GROUND + 40} />
          <Deer phase={gal} x={mix(700, 600, k)} y={mix(800, 770, k)} focus="nose" zoom={mix(1.3, 2.3, k)} yaw={-0.35} glow={0.6 + 0.4 * k} />
        </FullStage>
      ); }
      const scan = at('infrared', 95), red = at('red', d - 14), s = ease((f - scan + 2) / 16), push = ease((f - scan - 12) / (red - scan - 10)), z = mix(0.72, 1.7, push), g = f - cut;
      const fx = mix(470, 560, push), fy = mix(740, 760, push), edge = mix(-60, 1140, s);
      // framed on the trunk, then the lens slides along to the nose
      const pose = deerPose(g / 22, 'trot', 0.2), a = project([(pose.hip[0] + pose.chest[0]) / 2 + 80, -500, 0], -0.2, 0.05), b = project(pose.nose, -0.2, 0.05), c = [mix(a[0], b[0], push), mix(a[1], b[1], push)], ox = fx - c[0] * z, oy = fy - c[1] * z;
      const scene = (ir: boolean) => (<g>
        <g transform={`translate(${ox} ${oy}) scale(${z})`}>
          <rect x={-620} y={8} width={1240} height={92} rx={46} fill={ir ? '#081430' : '#0B1422'} stroke={ir ? '#2C7FC9' : C.white} strokeWidth={8} />
          {Array.from({ length: 11 }, (_, i) => { const x = ((i * 112 - g * 17) % 1232 + 1232) % 1232 - 616; return <line key={i} x1={x} x2={x - 30} y1={14} y2={94} stroke={ir ? '#2C7FC9' : C.ice} strokeWidth={6} opacity={0.7} />; })}
          {!ir && <path d="M600 40 L690 -330 L640 -350" fill="none" stroke={C.white} strokeWidth={12} strokeLinecap="round" strokeLinejoin="round" opacity={0.7} />}
        </g>
        <Deer phase={g / 22} gait="trot" head={0.2} x={ox} y={oy} zoom={z} yaw={-0.2} ir={ir} glow={ir ? 0.75 + 0.25 * push : 0.45} /></g>);
      return (
        <FullStage shake={shakeAt(f, red, 10)}>
          <Defs /><defs><clipPath id="irc"><rect x={-60} y={0} width={edge + 60} height={1920} /></clipPath><clipPath id="nrm"><rect x={edge} y={0} width={1300} height={1920} /></clipPath></defs>
          {s < 1 && <g clipPath="url(#nrm)">{scene(false)}</g>}
          {s > 0 && <g clipPath="url(#irc)"><rect x={-60} y={0} width={1200} height={1920} fill="#050A24" />{scene(true)}</g>}
          {s > 0 && s < 1 && <rect x={edge - 8} y={0} width={16} height={1920} fill={C.white} />}
          {s > 0.3 && <Big x={60} y={350} size={110} anchor="start" color="#FF8A5C">Infrared</Big>}
        </FullStage>
      );
    }
    case 'vessels': {
      const cut = at('denser', d - 42) - 6, k = out3(f / 26);
      if (f < cut) return <FullStage><Defs /><Scope id="one" x={480} y={760} r={mix(250, 400, k) + f * 0.5} n={VESSELS.reindeer * 2} f={f} grow={mix(0.35, 1, clamp(f / 30))} /></FullStage>;
      const g = f - cut, m = out3(g / 12);
      return (
        <FullStage>
          <Defs />
          <Scope id="ours" x={mix(-260, 262, m)} y={760} r={200} n={VESSELS.human * 2} f={f} />
          <Scope id="his" x={mix(480, 690, m)} y={760} r={mix(420, 215, m)} n={VESSELS.reindeer * 2} f={f} />
          <Big x={262} y={510} size={84} color={C.ice} opacity={m}>You</Big><Big x={690} y={510} size={84} color={RED} opacity={m}>Rudolph</Big>
        </FullStage>
      );
    }
    case 'cool': {
      const breath = at('breath', 10), cools = at('cools', 22), go = at('straight', 98), brain = at('brain', d - 18), hot = ease((f - at('hot', 78) + 14) / 14), done = ease((f - brain + 2) / 8), trip = ease((f - go + 2) / (brain - go));
      const chill = ease((f - cools) / 16);
      return (
        <FullStage>
          <Defs /><Snow f={f} n={24} />
          <Deer phase={f / 40} gait="trot" head={0.1} x={mix(720, 760, ease(f / d))} y={850} focus="nose" zoom={mix(2.05, 2.25, ease(f / d))} yaw={-0.12} glow={0.45} collar={false} inside={(pr, p) => {
            const L = (x: number, y: number): P3 => { const u = [(p.nose[0] - p.poll[0]), (p.nose[1] - p.poll[1])]; return [p.poll[0] + u[0] * x + u[1] * y * 0.4, p.poll[1] + u[1] * x - u[0] * y * 0.4, 60]; };
            const line = (pts: P3[]) => pts.map(pr).map((q) => q.join(',')).join(' '), path = [L(0.93, -0.03), L(0.8, -0.12), L(0.64, -0.02), L(0.47, -0.16), L(0.3, -0.06), L(0.14, -0.1)], b = pr(L(0.06, -0.06));
            return <g>
              <g transform={`translate(${b[0]} ${b[1]})`}>
                <ellipse rx={95} ry={80} fill="url(#hot)" opacity={hot * (1 - done)} />
                {done > 0 && <ellipse rx={mix(60, 150, done)} ry={mix(50, 125, done)} fill="url(#cold)" opacity={0.95 * done} />}
                <path d="M-40 14 C-50 -14 -28 -34 -4 -32 C22 -38 44 -18 40 4 C42 20 26 28 8 24 C-8 32 -32 30 -40 14Z M-26 2 C-12 -12 -6 6 6 -8 M4 14 C14 2 22 12 30 0" fill={done > 0.5 ? '#0C4A6E' : '#5B2A06'} stroke={done > 0.5 ? COLD : hot > 0.4 ? C.amber : C.bone} strokeWidth={5} strokeLinecap="round" />
              </g>
              {/* blood vessel from nose to brain: warm until the chilled blood runs up it */}
              <polyline points={line(path)} fill="none" stroke="#7F1D1D" strokeWidth={17} strokeLinecap="round" strokeLinejoin="round" />
              <polyline points={line(path)} fill="none" stroke={COLD} strokeWidth={15} strokeLinecap="round" strokeLinejoin="round" pathLength={1} strokeDasharray="1 1" strokeDashoffset={1 - Math.max(0.24 * chill, trip)} />
              <polyline points={line(path)} fill="none" stroke={C.white} strokeWidth={5} strokeLinecap="round" pathLength={1} strokeDasharray="0.03 0.09" strokeDashoffset={-f * 0.018} opacity={trip > 0.95 ? 0.9 : 0} />
            </g>;
          }} />
          <rect x={-60} y={1390} width={1200} height={600} fill={C.bg} />
          {/* cold air pulled in through the nose */}
          {f >= breath - 6 && Array.from({ length: 9 }, (_, i) => { const a = ((f - breath + 6 + i * 5.3) % 26) / 26, y0 = 850 + (i - 4) * 62, x = mix(1100, 790, a), y = mix(y0, 855, a ** 1.6); return <line key={i} x1={x + 70} y1={mix(y0, y, 0.7)} x2={x} y2={y} stroke={COLD} strokeWidth={11} strokeLinecap="round" opacity={Math.sin(Math.PI * a)} />; })}
        </FullStage>
      );
    }
    case 'final': {
      const cut = at("isn't", 40) - 3, off = at('headlight', 52) + 9, rad = at("it's", 69) - 1;
      if (f < cut) {
        const x = 610 + f * 2.2, y = 890 - f * 1.1, z = 0.46, tilt = -7;
        return (
          <FullStage>
            <Defs /><circle cx={520} cy={690} r={370} fill="#0E2A40" stroke={COLD} strokeWidth={6} />{[[-120, -90, 70], [110, 60, 95], [-60, 170, 48], [150, -170, 40]].map(([a, b, r], i) => <circle key={i} cx={520 + a} cy={690 + b} r={r} fill="none" stroke={COLD} strokeWidth={4} opacity={0.4} />)}
            {Array.from({ length: 5 }, (_, i) => <Tree key={i} id={i + 9} f={f} x={40 + i * 240 - f * 0.6} y={1240} h={250 + 90 * rnd(i)} />)}
            <Snow f={f} />
            <g transform={`rotate(${tilt} ${x} ${y})`}>
              <path d={`M${x + 130} ${y - 230} L${x - 330} ${y - 130}`} stroke={C.amber} strokeWidth={6} />
              <g transform={`translate(${x - 430} ${y - 60})`}><path d="M-190 -170 C-190 -60 -150 -30 -60 -30 L60 -30 C110 -30 120 -80 112 -130 C90 -90 60 -100 20 -100 L-90 -100 C-130 -100 -140 -140 -190 -170Z" fill="#3B0A0A" stroke={RED} strokeWidth={8} strokeLinejoin="round" /><path d="M-170 20 L90 20 C150 20 160 -30 130 -44 M-110 -30 V20 M40 -30 V20" fill="none" stroke={C.amber} strokeWidth={9} strokeLinecap="round" /><path d="M-120 -100 C-170 -220 -20 -240 0 -100Z" fill="#0A1525" stroke={C.ice} strokeWidth={6} /><path d="M-78 -196 q18 -26 36 0" stroke={C.amber} strokeWidth={9} fill="none" /></g>
              <Deer phase={gal} x={x} y={y} zoom={z} glow={1} pitch={0.02} />
            </g>
          </FullStage>
        );
      }
      const beam = f < off ? 1 : 0, r = out3((f - rad) / 8), g = f - cut, nx = 570, ny = 800;
      return (
        <FullStage shake={shakeAt(f, off, 8)}>
          <Defs /><Winter f={f} scroll={f * 14} ground={GROUND} />
          <Deer phase={f / 40} gait="trot" head={0.1} x={nx} y={ny} focus="nose" zoom={1.75 + g * 0.004} yaw={-0.3} glow={f < off ? 0.6 : mix(0.15, 1, r)} />
          {beam > 0 && <polygon points={`${nx + 40},${ny - 40} 1140,${ny - 260} 1140,${ny + 260} ${nx + 40},${ny + 40}`} fill="url(#beam)" />}
          {r > 0 && [0, 1, 2].map((i) => { const a = ((f - rad + i * 9) % 27) / 27; return <circle key={i} cx={nx} cy={ny} r={mix(75, 330, a)} fill="none" stroke={mix(0, 1, a) < 0.5 ? RED : C.amber} strokeWidth={16 * (1 - a)} opacity={r * (1 - a)} />; })}
        </FullStage>
      );
    }
  }
};
