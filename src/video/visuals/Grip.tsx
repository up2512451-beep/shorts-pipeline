import React from 'react';
import { Img, staticFile } from 'remotion';
import { C } from './parts';
import { FullStage, Big, shakeAt } from './Pitch';
import { BENT_PERCENT, MARKS, barFall, clamp, ease, mix, mixP, pick, pump, type GripShot, type Marks, type SetName, type XY } from './grip';
import type { At } from './kick';
import type { VisualProps } from './index';

const pop = (t: number) => (t < 0 ? 0 : 1 + 0.25 * (1 - clamp(t / 7)) ** 3);
const two = (n: number) => String(n).padStart(2, '0');
// the picture's top edge melts away, so a zoomed-out arm never ends in a hard cut
const EDGE = 'linear-gradient(transparent, #000 7%)';

/** One pre-rendered pose. `over` = drawn on top of something behind it (the bar), so only its light shows. */
const Pic: React.FC<{ set: SetName; look: string; i: number; opacity?: number; over?: boolean }> = ({ set, look, i, opacity = 1, over }) =>
  opacity <= 0.004 ? null : <Img src={staticFile(`grip/${set}_${look}_${two(i)}.jpg`)} style={{ position: 'absolute', left: 0, top: 0, width: 1080, height: 1920, opacity, maskImage: EDGE, mixBlendMode: over ? 'lighten' : undefined }} />;
/** Everything inside moves together. Zooms by z about the picture point (cx, cy), which lands on (sx, sy). */
const View: React.FC<{ z?: number; cx?: number; cy?: number; sx?: number; sy?: number; children: React.ReactNode }> = ({ z = 1, cx = 540, cy = 760, sx = cx, sy = cy, children }) => (
  <div style={{ position: 'absolute', left: 0, top: 0, width: 1080, height: 1920, transformOrigin: '0 0', transform: `translate(${sx - cx * z}px, ${sy - cy * z}px) scale(${z})` }}>{children}</div>
);
const Draw: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <svg width={1080} height={1920} viewBox="0 0 1080 1920" style={{ position: 'absolute', inset: 0, overflow: 'visible' }} aria-hidden>{children}</svg>
);
const Text: React.FC<{ x: number; y: number; size: number; since?: number; color?: string; mono?: boolean; anchor?: 'start' | 'middle' | 'end'; children: React.ReactNode }> = ({ x, y, size, since = 99, color, mono, anchor = 'middle', children }) =>
  since < 0 ? null : <Big x={x} y={y} size={size * pop(since)} color={color} mono={mono} anchor={anchor}>{children}</Big>;
/** A dumbbell seen end-on: the handle in the fist and the outline of its head. */
const Bell: React.FC<{ p: XY; turn?: number }> = ({ p, turn = 0 }) => (
  <g transform={`translate(${p[0]} ${p[1]}) rotate(${turn})`}>
    <polygon points={[0, 1, 2, 3, 4, 5].map((k) => `${165 * Math.cos((k * Math.PI) / 3)},${165 * Math.sin((k * Math.PI) / 3)}`).join(' ')} fill="#0B0A08" stroke={C.amber} strokeWidth={6} strokeLinejoin="round" />
    <polygon points={[0, 1, 2, 3, 4, 5].map((k) => `${135 * Math.cos((k * Math.PI) / 3)},${135 * Math.sin((k * Math.PI) / 3)}`).join(' ')} fill="none" stroke={C.amber} strokeWidth={3} opacity={0.5} strokeLinejoin="round" />
    <circle r={40} fill="#3A2608" stroke={C.amber} strokeWidth={9} /><circle r={22} fill="none" stroke={C.amber} strokeWidth={3} opacity={0.6} />
  </g>
);
/** Pointer from a label to a spot. */
const Point: React.FC<{ from: XY; to: XY; since: number; color?: string }> = ({ from, to, since, color = C.white }) => {
  if (since < 0) return null;
  const t = ease(since / 7), p = mixP(from, to, t);
  return <g><line x1={from[0]} y1={from[1]} x2={p[0]} y2={p[1]} stroke={C.bg} strokeWidth={16} strokeLinecap="round" /><line x1={from[0]} y1={from[1]} x2={p[0]} y2={p[1]} stroke={color} strokeWidth={7} strokeLinecap="round" />
    <circle cx={p[0]} cy={p[1]} r={13} fill={color} stroke={C.bg} strokeWidth={5} /></g>;
};
/** Bracket beside the muscle belly: how long it is right now, against where it started. */
const Length: React.FC<{ m: Marks; start: Marks; t: number }> = ({ m, start, t }) => {
  const x = 570, y0 = start.bellyTop[1], y = m.bellyLow[1], y1 = start.bellyLow[1];
  return <g opacity={clamp(t)}><line x1={x} x2={x} y1={y0} y2={y1} stroke={C.quiet} strokeWidth={6} strokeDasharray="4 14" strokeLinecap="round" />
    <line x1={x - 34} x2={x + 34} y1={y1} y2={y1} stroke={C.quiet} strokeWidth={5} opacity={0.7} />
    <line x1={x} x2={x} y1={y0} y2={y} stroke={C.amber} strokeWidth={14} />
    {[y0, y].map((v, k) => <line key={k} x1={x - 40} x2={x + 40} y1={v} y2={v} stroke={C.amber} strokeWidth={12} strokeLinecap="round" />)}</g>;
};
/** Upright grip gauge, filled from the bottom. */
const Gauge: React.FC<{ x: number; y: number; w: number; h: number; v: number; color: string; dim?: boolean }> = ({ x, y, w, h, v, color }) => (
  <g><rect x={x} y={y - h} width={w} height={h} rx={14} fill="#0A121C" stroke={C.quiet} strokeWidth={5} /><rect x={x + 9} y={y - (h - 18) * v - 9} width={w - 18} height={(h - 18) * v} rx={7} fill={color} /></g>
);

export const Grip: React.FC<VisualProps & { shot: GripShot; at: At }> = ({ localFrame: f, duration: d, shot, at }) => {
  const stage = (body: React.ReactNode, over?: React.ReactNode, shake = 0) => (
    <><div style={{ position: 'absolute', inset: 0, overflow: 'hidden', isolation: 'isolate', transform: `translate(${shake}px, ${-shake * 0.6}px)` }}>{body}</div><FullStage>{over}</FullStage></>
  );
  switch (shot) {
    case 'hook': {
      const h = at('half', 53), i = pick('bar', ease((f + 3) / 30)), go = f - h + 4, dropping = go > 0, j = pick('drop', go / 10);
      const m = dropping ? MARKS.drop[j] : MARKS.bar[i], p = dropping ? barFall(go - 3, MARKS.drop[0].bar, MARKS.drop[9].tip) : m.bar;
      const z = mix(1.5, 1.62, ease(f / 50)) + Math.max(0, go) * 0.0022, v = mix(1, BENT_PERCENT / 100, ease((f - h) / 14));
      return stage(
        <View z={z} cx={480} cy={840} sx={mix(430, 330, ease(f / 34)) - 130 * ease(go / 16)} sy={mix(560, 770, ease(f / 34))}><Draw><Bell p={p} turn={dropping ? Math.max(0, go - 6) * 5 : 0} /></Draw>{dropping ? <Pic set="drop" look="none" i={j} over /> : <Pic set="bar" look="none" i={i} over />}</View>,
        f < h - 2 ? <><Text x={600} y={330} size={104}>This kills</Text><Text x={600} y={435} size={104} color={C.amber}>your grip</Text></>
          : <><Gauge x={720} y={640} w={120} h={390} v={v} color={v > 0.8 ? C.ice : C.amber} /><Text x={685} y={480} size={110} anchor="end" since={f - h} color={C.amber}>Grip</Text></>,
        shakeAt(f, h + 17, 18));
    }
    case 'try': {
      const c = at('curl', 18), s = at('squeeze', 48), w = at('weaker', 115), t = ease((f - c + 4) / 24), sq = ease((f - s) / 24);
      const quiver = f > s + 24 ? Math.sin(f * 1.5) * 4 : 0, bent = f >= s, i = bent ? pick('bent', sq * (0.94 + 0.06 * Math.sin(f / 3))) : pick('curl', t);
      return stage(
        <View z={mix(1.18, 1.62, ease((f - c) / 60)) + Math.max(0, f - s) * 0.0008} cx={mix(480, 600, ease((f - c) / 50))} cy={mix(860, 820, ease((f - c) / 50))} sx={480 + quiver} sy={mix(560, 730, ease((f - c) / 40))}><Pic set={bent ? 'bent' : 'curl'} look="none" i={i} /></View>,
        f < c - 2 ? <Text x={620} y={340} size={120} since={f}>Try it</Text> : f < s ? <Text x={620} y={340} size={104} since={f - c}>1. Curl in</Text>
          : f < w ? <Text x={620} y={340} size={104} since={f - s}>2. Squeeze</Text> : <Text x={620} y={420} size={250} since={f - w} color={C.amber}>?</Text>);
    }
    case 'empty': {
      const b = at('bone', 58), t = at('tendon', 83), n = at('no', 115), be = at('bend', 144), i = pick('near', 0.5 * pump(f, 28) * (f < b - 6 ? 1 : 0) + (f >= be - 4 ? 0.9 * ease((f - be + 4) / 16) : 0)), m = MARKS.near[i];
      const z = mix(1.0, 1.2, ease(f / 60)) + f * 0.0005, mid = mixP(m.knuckle, m.pip, 0.2);
      return stage(
        <View z={z} cx={540} cy={1231} sx={500} sy={1150 + 190 * (f >= be - 4 ? ease((f - be + 4) / 16) : 0)}><Pic set="near" look="cords" i={i} />
          <Draw>{f < n - 2 && <Point from={[mid[0] - 170, mid[1] + 60]} to={[mid[0] - 34, mid[1]]} since={f - b} />}{f < n - 2 && <Point from={[m.pip[0] + 210, m.pip[1] - 330]} to={mixP(m.knuckle, m.pip, 0.75)} since={f - t} />}</Draw>
          <Draw>{f < n - 2 && f >= b && <Text x={mid[0] - 222} y={mid[1] + 125} size={66} since={f - b}>Bone</Text>}{f < n - 2 && f >= t && <Text x={m.pip[0] + 215} y={m.pip[1] - 355} size={66} since={f - t}>Tendon</Text>}</Draw></View>,
        f >= n ? <><Text x={490} y={330} size={104} since={f - n} color={C.amber}>No muscle</Text><Text x={490} y={420} size={64} since={f - be}>to bend them</Text></> : null, shakeAt(f, n, 12));
    }
    case 'follow': {
      const c = at('closes', 17), fo = at('follow', 52), w = at('wrist', 137), sq = f < fo ? ease((f - c) / 18) : 1 - ease((f - fo) / 16), i = pick('front', sq), m = MARKS.front[i];
      const path: XY[] = [m.tip, m.dip, m.pip, m.knuckle, m.palm, m.wrist], u = ease((f - fo) / (w - fo)) * (path.length - 1), k = Math.min(path.length - 2, Math.floor(u)), p = mixP(path[k], path[k + 1], u - k);
      const look = f < fo ? m.knuckle : ([mix(m.knuckle[0], m.wrist[0], ease((f - fo) / (w - fo))), Math.min(m.knuckle[1], p[1])] as XY);
      return stage(
        <View z={1.75} cx={look[0]} cy={look[1]} sx={490} sy={740}><Pic set="front" look="flex" i={i} />
          <Draw>{f >= fo && <><polyline points={[...path.slice(0, k + 1), p].map((q) => q.join(',')).join(' ')} fill="none" stroke={C.amber} strokeWidth={9} strokeLinejoin="round" strokeLinecap="round" opacity={0.9} /><circle cx={p[0]} cy={p[1]} r={30} fill="url(#hot)" /><circle cx={p[0]} cy={p[1]} r={15} fill={C.white} stroke={C.amber} strokeWidth={7} /></>}</Draw></View>,
        f < fo - 2 && f >= c ? <Text x={490} y={330} size={96} since={f - c}>What closes it?</Text> : null);
    }
    case 'forearm': {
      const b = at('but', 36), h = at('here', 79), s = at('working', 112), m = MARKS.front[0], up = ease((f - b) / (h - b));
      if (f < s - 3) {
        const c = mixP([m.palm[0], m.palm[1] - 10], [m.belly[0] - 20, m.belly[1] + 60], up);
        return stage(
          <View z={mix(1.85 + Math.min(f, b) * 0.005, 1.3, up)} cx={c[0]} cy={c[1]} sx={490} sy={mix(740, 700, up)}><Pic set="front" look="flex" i={0} /><Pic set="front" look="palm" i={0} opacity={1 - clamp((f - b) / 8)} /></View>,
          f < b ? <Text x={490} y={330} size={92} since={f - 3} color={C.ice}>Palm muscles</Text> : f >= h ? <Text x={490} y={330} size={110} since={f - h} color={C.amber}>Up here</Text> : null, shakeAt(f, h, 12));
      }
      const i = pick('close', pump(f - s + 3, 17)), q = MARKS.close[i];
      return stage(
        <View z={1.04 + (f - s) * 0.0004} cx={420} cy={640} sx={440} sy={590}><Pic set="close" look="flex" i={i} />
          <Draw>{(() => { const x = q.bellyLow[0] + 120, up = pump(f - s + 3, 17), y = q.bellyLow[1] + 210, l = 60 + 110 * up; return <g opacity={0.25 + 0.75 * up}><line x1={x} x2={x} y1={y} y2={y - l} stroke={C.amber} strokeWidth={18} strokeLinecap="round" /><polygon points={`${x},${y - l - 40} ${x - 34},${y - l + 6} ${x + 34},${y - l + 6}`} fill={C.amber} /></g>; })()}</Draw></View>);
    }
    case 'short': {
      const g = at('getting', 52), c = at('curls', 102), a = at('already', 126), start = MARKS.close[0], first = f < c - 6;
      const i = first ? pick('close', ease((f - g) / 22)) : pick('fist', ease((f - c + 6) / 22)), m = first ? MARKS.close[i] : MARKS.fist[i];
      return stage(
        <View z={1.04 + f * 0.0003} cx={420} cy={600} sx={380} sy={550}><Pic set={first ? 'close' : 'fist'} look="flex" i={i} /><Draw><Length m={m} start={start} t={(f - 8) / 8} /></Draw></View>,
        f >= g + 6 && first ? <Text x={625} y={350} size={84} since={f - g - 6} anchor="start" color={C.amber}>Shorter</Text> : f >= a ? <><Text x={625} y={310} size={84} since={f - a} anchor="start" color={C.amber}>Already</Text><Text x={625} y={395} size={84} since={f - a} anchor="start" color={C.amber}>short</Text></> : null, shakeAt(f, a, 8));
    }
    case 'limit': {
      const q = Math.sin(f * 1.6) * 5 * clamp(f / 8), i = pick('bent', 0.75 * ease(f / 12) + 0.1 * Math.sin(f / 3)), v = mix(0.55, 0.12, ease(f / 34));
      return stage(
        <View z={1.12 + f * 0.0012} cx={480} cy={640} sx={430 + q} sy={680}><Pic set="bent" look="flex" i={i} /></View>,
        <><Gauge x={745} y={620} w={96} h={330} v={v} color={C.amber} /><Text x={795} y={690} size={56}>Pull left</Text></>);
    }
    case 'study': {
      const p = at('twenty', 32), b = at('bent', 62), c = at('cut', 82), h = at('half', 118), n = Math.min(20, Math.floor(clamp((f - p + 8) / 22) * 20)), v = mix(1, BENT_PERCENT / 100, ease((f - c) / (h - c)));
      const sq = 0.5 + 0.5 * pump(f, 20), last = MARKS.bent.length - 1;
      return stage(
        <>{([['close', pick('close', 0.75 + 0.25 * sq)], ['bent', Math.round(last * (0.8 + 0.2 * sq))]] as [SetName, number][]).map(([set, i], k) => (
          <div key={set} style={{ position: 'absolute', left: k * 490, top: 0, width: k ? 590 : 490, height: 1920, overflow: 'hidden', opacity: k && f < b - 4 ? 0.25 : 1 }}>
            <View z={0.9} cx={k ? 590 : 480} cy={760} sx={k ? 265 : 185} sy={655}><Pic set={set} look="flex" i={i} /></View></div>))}</>,
        <><line x1={490} x2={490} y1={250} y2={1190} stroke={C.grid} strokeWidth={6} />
          <Text x={245} y={305} size={70}>Straight</Text><Text x={715} y={305} size={70} since={f - b}>Bent</Text>
          {[...Array(n)].map((_, k) => <circle key={k} cx={300 + (k % 10) * 42} cy={1128 + Math.floor(k / 10) * 40} r={13} fill={C.ice} />)}
          {f >= b && <><Gauge x={365} y={620} w={92} h={270} v={1} color={C.ice} /><Gauge x={800} y={620} w={92} h={270} v={v} color={C.amber} />
            <Text x={410} y={695} size={62} mono color={C.ice}>100%</Text><Text x={835} y={695} size={v < 0.99 ? 78 : 62} mono color={C.amber}>{Math.round(v * 100)}%</Text></>}
        </>, shakeAt(f, h, 12));
    }
    case 'final': {
      const k = at('keep', 48), s = at('straight', 71), fo = at('forearm', 124), t = 1 - ease((f - k) / (s - k + 6)), i = pick('bar', t * (0.94 + 0.06 * Math.sin(f / 3))), m = MARKS.bar[i];
      const out = ease((f - s - 12) / 34), back = ease((f - d + 14) / 12), z = mix(mix(1.5, 1.0, out), 1.5, back), c = mixP(mixP([540, 840], [480, 700], out), [480, 840], back);
      return stage(
        <View z={z} cx={c[0]} cy={c[1]} sx={mix(mix(390, 470, out), 430, back)} sy={mix(mix(mix(770, 640, 1 - t), 640, out), 560, back)}><Draw><Bell p={m.bar} /></Draw><Pic set="bar" look="flex" i={i} over /></View>,
        f >= s && f < fo - 6 ? <Text x={650} y={330} size={104} since={f - s} color={C.amber}>Straight</Text> : null, shakeAt(f, s + 4, 9));
    }
  }
};
