import React from 'react';
import { Img, staticFile } from 'remotion';
import { C } from './parts';
import { FullStage, Big, shakeAt } from './Pitch';
import { BENDS, GROWTH, MARKS, REPS, RISES, ROPE, clamp, ease, pick, rep, sag, type CalfShot, type XY } from './calf';
import type { At } from './kick';
import type { VisualProps } from './index';

type Set = 'sit' | 'stand' | 'bend' | 'above' | 'back';
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const pop = (t: number) => (t < 0 ? 0 : 1 + 0.25 * (1 - clamp(t / 7)) ** 3);
const two = (n: number) => String(n).padStart(2, '0');

// the picture's own top and right edges melt away, so a zoomed-out leg never ends in a hard cut
const EDGES = 'linear-gradient(transparent, #000 9%), linear-gradient(to left, transparent, #000 12%)';
const Pic: React.FC<{ name: string; opacity?: number; clip?: string }> = ({ name, opacity = 1, clip }) =>
  opacity <= 0.004 ? null : <Img src={staticFile(`calf/${name}.jpg`)} style={{ position: 'absolute', left: 0, top: 0, width: 1080, height: 1920, opacity, clipPath: clip, maskImage: EDGES, maskComposite: 'intersect' }} />;
/** One pre-rendered pose. `big` and `deep` (0-1) light up the big outer calf muscle and the deeper one. */
const Leg: React.FC<{ set: 'sit' | 'stand' | 'bend'; i: number; big?: number; deep?: number }> = ({ set, i, big = 0, deep = 0 }) => (
  <><Pic name={`${set}_none_${two(i)}`} /><Pic name={`${set}_deep_${two(i)}`} opacity={set === 'bend' ? 0 : deep} /><Pic name={`${set}_big_${two(i)}`} opacity={big} /></>
);
/** Everything inside moves together: picture and drawings on it. Zooms by z about the picture point (cx, cy), which lands on (sx, sy). */
const View: React.FC<{ z?: number; cx?: number; cy?: number; sx?: number; sy?: number; children: React.ReactNode }> = ({ z = 1, cx = 540, cy = 760, sx = cx, sy = cy, children }) => (
  <div style={{ position: 'absolute', left: 0, top: 0, width: 1080, height: 1920, transformOrigin: '0 0', transform: `translate(${sx - cx * z}px, ${sy - cy * z}px) scale(${z})` }}>{children}</div>
);
const Draw: React.FC<{ children: React.ReactNode; under?: boolean }> = ({ children }) => (
  <svg width={1080} height={1920} viewBox="0 0 1080 1920" style={{ position: 'absolute', inset: 0, overflow: 'visible' }} aria-hidden>{children}</svg>
);
/** Step under the ball of the foot and, for the seated machine, the bench and the loaded pad that rides on the knee. */
const Gear: React.FC<{ set: 'sit' | 'stand' | 'bend'; i: number }> = ({ set, i }) => {
  const m = MARKS[set][i], b = MARKS.sit[0].ball, top = b[1] + 30, s = { stroke: C.quiet, strokeWidth: 4, fill: '#0A121C' };
  const px = m.knee[0] - 70, py = m.knee[1] - 118;
  return (
    <Draw>
      <rect x={b[0] - 34} y={top} width={300} height={150} rx={6} {...s} />
      <line x1={b[0] - 34} x2={b[0] + 266} y1={top + 26} y2={top + 26} stroke={C.quiet} strokeWidth={3} opacity={0.5} />
      {set === 'sit' && <g>
        <path d={`M${px + 60} ${py + 14} H${b[0] + 190}`} stroke={C.quiet} strokeWidth={16} />
        <rect x={px - 50} y={py - 12} width={150} height={52} rx={24} {...s} stroke={C.white} />
        {[0, 26].map((o) => <rect key={o} x={b[0] + 118 + o} y={py - 96} width={22} height={220} rx={9} fill="#1A1006" stroke={C.amber} strokeWidth={5} />)}
      </g>}
    </Draw>
  );
};
const Text: React.FC<{ x: number; y: number; size: number; since?: number; color?: string; mono?: boolean; anchor?: 'start' | 'middle' | 'end'; children: React.ReactNode }> = ({ x, y, size, since = 99, color, mono, anchor = 'middle', children }) =>
  since < 0 ? null : <Big x={x} y={y} size={size * pop(since)} color={color} mono={mono} anchor={anchor}>{children}</Big>;
const Dot: React.FC<{ p: XY; since: number; r?: number; color?: string }> = ({ p, since, r = 15, color = C.white }) =>
  since < 0 ? null : <g><circle cx={p[0]} cy={p[1]} r={r + 70 * clamp(since / 14)} fill="none" stroke={color} strokeWidth={6} opacity={1 - clamp(since / 14)} /><circle cx={p[0]} cy={p[1]} r={r * pop(since)} fill={color} stroke={C.bg} strokeWidth={5} /></g>;
const KneeLine: React.FC<{ y: number; x1: number; x2: number; t: number; below?: boolean; size?: number }> = ({ y, x1, x2, t, below, size = 56 }) =>
  t <= 0 ? null : <g><line x1={x1} x2={mix(x1, x2, ease(t))} y1={y} y2={y} stroke={C.white} strokeWidth={5} strokeDasharray="20 14" />
    {t > 0.6 && <Big x={x2} y={below ? y + 62 : y - 20} size={size} anchor="end">knee</Big>}</g>;
const Up: React.FC<{ x: number; y: number; len: number; color?: string }> = ({ x, y, len, color = C.white }) => len < 30 ? null : (
  <g>{[[C.bg, 14], [color, 0]].map(([c, k]) => <g key={c as string}><line x1={x} x2={x} y1={y} y2={y - len + 34} stroke={c as string} strokeWidth={20 + (k as number)} strokeLinecap="round" />
    <polygon points={`${x},${y - len} ${x - 34},${y - len + 46} ${x + 34},${y - len + 46}`} fill={c as string} stroke={c as string} strokeWidth={4 + (k as number)} strokeLinejoin="round" /></g>)}</g>
);
/** The big muscle as a rope of constant length, from above the knee to the heel. It sags when the knee bends. */
const Rope: React.FC<{ set: 'bend' | 'stand' | 'sit'; i: number; wobble?: number; opacity?: number }> = ({ set, i, wobble = 0, opacity = 1 }) => {
  const m = MARKS[set][i], a = m.outer, b = m.heel, s = sag(a, b, ROPE) * (1 + 0.1 * wobble), l = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const n: XY = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l], k = 2 * s, d = `M${a[0]} ${a[1]} Q${(a[0] + b[0]) / 2 + n[0] * k} ${(a[1] + b[1]) / 2 + n[1] * k + s * 0.5} ${b[0]} ${b[1]}`;
  return <g opacity={opacity}><path d={d} fill="none" stroke={C.bg} strokeWidth={24} strokeLinecap="round" /><path d={d} fill="none" stroke={C.white} strokeWidth={13} strokeLinecap="round" />
    <path d={d} fill="none" stroke={C.amber} strokeWidth={11} strokeDasharray="26 5" />
    {[a, b].map((p, j) => <circle key={j} cx={p[0]} cy={p[1]} r={15} fill={C.white} stroke={C.bg} strokeWidth={5} />)}</g>;
};
/** Standing on the left, sitting on the right: the same person's two legs. */
const Split: React.FC<{ i: number; big?: [number, number]; deep?: [number, number]; z?: number; children?: React.ReactNode }> = ({ i, big = [0, 0], deep = [0, 0], z = 0.78, children }) => (
  <>
    {(['stand', 'sit'] as const).map((set, k) => (
      <div key={set} style={{ position: 'absolute', left: k * 490, top: 0, width: k ? 590 : 490, height: 1920, overflow: 'hidden' }}>
        <View z={z} cx={k ? 430 : 470} cy={760} sx={k ? 215 : 240} sy={775}><Leg set={set} i={i} big={big[k]} deep={deep[k]} /><Gear set={set} i={i} /></View>
      </div>
    ))}
    <Draw><line x1={490} x2={490} y1={250} y2={1190} stroke={C.grid} strokeWidth={6} />{children}</Draw>
  </>
);
const LX = 250, RX = 705;

export const Calf: React.FC<VisualProps & { shot: CalfShot; at: At }> = ({ localFrame: f, duration: d, shot, at }) => {
  const r = pick(rep(f), REPS);
  const stage = (body: React.ReactNode, over?: React.ReactNode, shake = 0) => (
    <><div style={{ position: 'absolute', inset: 0, overflow: 'hidden', transform: `translate(${shake}px, ${-shake * 0.6}px)` }}>{body}</div><FullStage>{over}</FullStage></>
  );
  switch (shot) {
    case 'hook': {
      const b = at('barely', 36), i = pick(rep(f + 8, 20), REPS), off = clamp((f - b) / 8), z = 1.16 + 0.22 * ease((f - b) / 40) + f * 0.0006;
      return stage(
        <View z={z} cx={400} cy={660} sx={mix(400, 440, ease((f - b) / 40))} sy={690}><Leg set="sit" i={i} big={1 - 0.82 * off} /><Gear set="sit" i={i} /></View>,
        <><Text x={585} y={690} size={92} anchor="start">This</Text><Text x={585} y={785} size={92} anchor="start" color={off > 0 ? C.amber : C.white}>barely</Text><Text x={585} y={880} size={92} anchor="start">grows</Text>
          <path d="M570 660 H440" stroke={C.white} strokeWidth={12} strokeLinecap="round" /><polygon points="412,660 454,634 454,686" fill={C.white} /></>, shakeAt(f, b, 14));
    }
    case 'study': {
      const s1 = at('standing', 66), s2 = at('sitting', 104), w = at('twelve', 126), wk = Math.max(1, Math.round(12 * ease((f - w + 14) / 26)));
      return stage(
        <Split i={r} big={[1, 1]}>
          <Text x={LX} y={305} size={70} since={f - s1}>Standing</Text><Text x={RX} y={305} size={70} since={f - s2}>Sitting</Text>
        </Split>,
        f >= w - 14 ? <Text x={490} y={1130} size={84} color={C.amber}>Week {wk}</Text> : null);
    }
    case 'ask': {
      const why = at('why', 60), win = at('win', 100), k = ease((f - why) / 14);
      return stage(
        <Split i={pick(rep(f + 160 % 48), REPS)} big={[1, 1 - 0.85 * k]} z={0.78 + 0.06 * ease((f - why) / 40)}>
          <Text x={LX} y={305} size={f >= win ? 84 : 70} since={f >= win ? f - win : 99} color={f >= why ? C.amber : C.white}>Standing</Text><Text x={RX} y={305} size={70}>Sitting</Text>
        </Split>, undefined, shakeAt(f, win, 10));
    }
    case 'above': {
      const u = at('up', 43), kn = at('knee', 88), ab = at('above', 121), i = pick(ease((f - u) / (kn - u + 8)), RISES), m = MARKS.above[i];
      return stage(
        <View z={1.02 + f * 0.0004}><Pic name={`above_big_${two(i)}`} />
          <Draw><KneeLine y={m.knee[1]} x1={120} x2={890} t={(f - kn + 6) / 12} size={64} /><Dot p={m.inner} since={f - ab} /><Dot p={m.outer} since={f - ab - 3} /></Draw></View>,
        f >= ab ? <Text x={490} y={330} size={92} since={f - ab} color={C.amber}>Above it</Text> : null);
    }
    case 'slack': {
      const s = at('sit', 18), b = at('bends', 40), sl = at('slack', 79), t = ease((f - s + 4) / (b - s + 14)), i = pick(t, BENDS);
      const pull = at('pull', 125), shake = (from: number) => (f > from ? Math.sin((f - from) / 3.2) * Math.exp(-(f - from) / 30) : 0), wob = shake(b + 10) + 1.4 * shake(pull); // the rope swings as the knee stops, then again when something tugs on it
      return stage(
        <View z={mix(1, 1.16, ease((f - b) / 60)) + Math.max(0, f - b) * 0.0009} cx={400} cy={760} sx={mix(400, 450, ease((f - b) / 60))} sy={740}><Leg set="bend" i={i} big={1 - 0.8 * t} /><Gear set="bend" i={i} /><Draw><Rope set="bend" i={i} wobble={wob * 3} /></Draw></View>,
        f >= sl ? <Text x={580} y={760} size={104} since={f - sl} anchor="start" color={C.amber}>Slack</Text> : null);
    }
    case 'still': {
      const u = at('up', 45), w = at("what's", 60), i = pick(rep(f + 24 - (u % 48) + 24, 24), REPS), m = MARKS.sit[i], low = MARKS.sit[0].heel[1];
      return stage(
        <View z={1.12} cx={420} cy={800} sx={460} sy={780}><Leg set="sit" i={i} /><Gear set="sit" i={i} /><Draw><Up x={m.heel[0] - 66} y={low + 6} len={(low - m.heel[1]) * 1.6 + 20} color={C.amber} /></Draw></View>,
        f >= w ? <Text x={700} y={800} size={260} since={f - w}>?</Text> : null);
    }
    case 'under': {
      const h = at('hiding', 43), s = at('starts', 86), b = at('below', 98), g = at('grew', 172), sm = at('same', 192);
      if (f < s - 3) {
        const m = MARKS.back[0], y0 = m.outer[1] - 40, y = mix(y0, 1000, ease((f - h) / 22)), on = f >= h && f < h + 24;
        return stage(<View z={1.12 + f * 0.0012} cx={510} cy={700} sx={500} sy={700}><Pic name="back_deep" /><Pic name="back_big" clip={`inset(${f < h ? 0 : f > h + 24 ? 1920 : y}px 0 0 0)`} />
          <Draw>{on && <line x1={330} x2={700} y1={y} y2={y} stroke={C.white} strokeWidth={8} />}</Draw></View>);
      }
      if (f < g - 3) {
        const i = pick(rep(f - s, 24), REPS), m = MARKS.sit[i];
        return stage(<View z={1.14} cx={410} cy={700} sx={450} sy={700}><Leg set="sit" i={i} deep={1} /><Gear set="sit" i={i} />
          <Draw><KneeLine y={m.knee[1]} x1={250} x2={760} t={(f - b + 16) / 12} size={64} below /><Dot p={m.deep} since={f - b} color={C.ice} /></Draw></View>);
      }
      return stage(<Split i={r} deep={[1, 1]}><Text x={LX} y={305} size={70}>Standing</Text><Text x={RX} y={305} size={70}>Sitting</Text>
        <Text x={LX} y={1130} size={84} color={C.ice} since={f - sm}>+{GROWTH.deep.stand}%</Text><Text x={RX} y={1130} size={84} color={C.ice} since={f - sm}>+{GROWTH.deep.sit}%</Text></Split>);
    }
    case 'result': {
      const a = at('twelve', 71), s0 = at('sitting', 97), b = at('less', 112), up = [ease((f - a + 12) / 18), ease((f - b + 4) / 8)], H = 540 / GROWTH.outer.stand;
      return stage(
        <>{(['stand', 'sit'] as const).map((k, j) => (
          <div key={k} style={{ position: 'absolute', left: j * 490, top: 0, width: j ? 590 : 490, height: 1920, overflow: 'hidden' }}>
            <View z={1.02 + f * 0.0004} cx={510} cy={700} sx={150} sy={700}><Pic name="back_none" /><Pic name="back_outer" opacity={j ? mix(0.5, 0.2, up[1]) : mix(0.5, 1, up[0])} /></View>
          </div>))}</>,
        <><line x1={490} x2={490} y1={250} y2={1190} stroke={C.grid} strokeWidth={6} />
          {[['Standing', 'stand', LX], ['Sitting', 'sit', RX]].map(([name, k, x], j) => { const v = GROWTH.outer[k as 'stand' | 'sit'], h = v * H * up[j], bx = j ? 755 : 300; return <g key={k as string}>
            <Text x={x as number} y={305} size={70} color={f >= s0 ? (j ? C.white : C.quiet) : j ? C.quiet : C.white}>{name}</Text>
            <line x1={bx - 14} x2={bx + 124} y1={1040} y2={1040} stroke={C.quiet} strokeWidth={5} />
            <rect x={bx} y={1040 - h} width={110} height={h} rx={6} fill={j ? C.quiet : C.amber} />
            {up[j] > 0.05 && <Text x={bx + 55} y={1040 - h - 28} size={j ? 84 : 92} mono color={j ? C.white : C.amber}>{(v * up[j]).toFixed(1)}%</Text>}</g>; })}
          <Big x={490} y={1118} size={50} color={C.bone}>outer calf muscle, 12 weeks</Big></>, shakeAt(f, a + 6, 12));
    }
    case 'final': {
      const s = at('straighten', 52), up0 = s + 14, bend = 1 - ease((f - s + 6) / 20), bent = f < s - 6;
      const wind = pick(rep(f - s + 6 + 48, 24), REPS), i = pick(bend, BENDS), hi = pick(ease((f - up0) / 20), REPS), lit = mix(0.18, 1, 1 - bend);
      const set = bent ? 'sit' : f < up0 ? 'bend' : 'stand', n = bent ? wind : f < up0 ? i : hi;
      return stage(
        <View z={0.88} cx={420} cy={760} sx={369} sy={845}><Leg set={set} i={n} big={bent ? 0.18 : lit} /><Gear set={set} i={n} />{f >= s - 6 && f < up0 + 6 && <Draw><Rope set={set} i={n} opacity={1 - clamp((f - up0) / 6)} /></Draw>}</View>,
        // dark band so the end card reads over the thigh
        <><defs><linearGradient id="band" x1="0" x2="0" y1="0" y2="1"><stop offset="0.6" stopColor={C.bg} stopOpacity="0.88" /><stop offset="1" stopColor={C.bg} stopOpacity="0" /></linearGradient></defs>
          <rect width={1080} height={580} fill="url(#band)" opacity={clamp((f - d + 75) / 8)} /></>, shakeAt(f, up0, 10));
    }
  }
};
