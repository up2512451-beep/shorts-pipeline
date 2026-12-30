import React from 'react';
import { Img, staticFile } from 'remotion';
import { C } from './parts';
import { project, type P3 } from './wire';
import { FullStage, Big, shakeAt } from './Pitch';
import { Athlete } from './Athlete';
import { bodySurfaces, bodyFloor } from './body';
import { joints } from './hang';
import { clamp, ease, mix, pump } from './grip';
import { ABS_MARKS, PLANK_POSE, SHARE, WHEEL, pickAbs, rollPose, type AbsSet, type AbsShot } from './abs';
import type { At } from './kick';
import type { VisualProps } from './index';

const pop = (t: number) => (t < 0 ? 0 : 1 + 0.25 * (1 - clamp(t / 7)) ** 3);
const two = (n: number) => String(n).padStart(2, '0');
const EDGE = 'linear-gradient(transparent, #000 6%, #000 92%, transparent)';

const Pic: React.FC<{ set: AbsSet; i: number; opacity?: number; clip?: string }> = ({ set, i, opacity = 1, clip }) =>
  opacity <= 0.004 ? null : <Img src={staticFile(`abs/${set}_${two(i)}.jpg`)} style={{ position: 'absolute', left: 0, top: 0, width: 1080, height: 1920, opacity, clipPath: clip, maskImage: clip ? undefined : EDGE }} />;
/** Zooms by z about the picture point (cx, cy), which lands on (sx, sy). */
const View: React.FC<{ z: number; cx?: number; cy?: number; sx?: number; sy?: number; children: React.ReactNode }> = ({ z, cx = 580, cy = 900, sx = 500, sy = 780, children }) => (
  <div style={{ position: 'absolute', left: 0, top: 0, width: 1080, height: 1920, transformOrigin: '0 0', transform: `translate(${sx - cx * z}px, ${sy - cy * z}px) scale(${z})` }}>{children}</div>
);
const Draw: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <svg width={1080} height={1920} viewBox="0 0 1080 1920" style={{ position: 'absolute', inset: 0, overflow: 'visible' }} aria-hidden>{children}</svg>
);
const Text: React.FC<{ x: number; y: number; size: number; since?: number; color?: string; mono?: boolean; anchor?: 'start' | 'middle' | 'end'; children: React.ReactNode }> = ({ x, y, size, since = 99, color, mono, anchor = 'middle', children }) =>
  since < 0 ? null : <Big x={x} y={y} size={size * pop(since)} color={color} mono={mono} anchor={anchor}>{children}</Big>;
/** Darkens the top so headline words read over the wires. */
const Shade: React.FC<{ h?: number }> = ({ h = 560 }) => <div style={{ position: 'absolute', left: 0, right: 0, top: 0, height: h, background: 'linear-gradient(rgba(5,7,11,0.94) 62%, rgba(5,7,11,0))' }} />;

/** Side-on body from joint positions, feet or knees on the floor line. */
const Side: React.FC<{ pose: Parameters<typeof joints>[0]; x: number; y: number; z: number; wheel?: number }> = ({ pose, x, y, z, wheel }) => {
  const j = joints(pose), fl = bodyFloor(bodySurfaces(j)), w = j.wristL, q = project([w[0], w[1] - fl, w[2]] as P3, 0, 0);
  return <g transform={`translate(${x} ${y}) scale(${z})`}>
    <Athlete pose="stand" joints={j} yaw={0} pitch={0} farDim={0.45} cx={0} groundY={0} strokeScale={1.9 / z} bright highlight="torso" />
    {wheel !== undefined && <g transform={`translate(${q[0]} ${-WHEEL}) rotate(${wheel})`}><circle r={WHEEL} fill="#1A1006" stroke={C.amber} strokeWidth={9} /><path d={`M${-WHEEL} 0H${WHEEL}M0 ${-WHEEL}V${WHEEL}`} stroke={C.amber} strokeWidth={5} /></g>}
  </g>;
};

/** Curled fetus in the womb, drawn as contour lines. `t` 0-1 = how far the three cords have drawn across its belly. */
const Fetus: React.FC<{ f: number; t: number }> = ({ f, t }) => {
  const kick = Math.sin(f / 9) * 5, w = { fill: '#081422', stroke: C.ice, strokeWidth: 5, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const }, thin = { fill: 'none', stroke: C.ice, strokeWidth: 2.5, opacity: 0.45 };
  return <g transform={`rotate(${Math.sin(f / 26) * 2.5})`}>
    <ellipse cx={0} cy={20} rx={392} ry={400} fill="#07101B" stroke={C.ice} strokeWidth={4} opacity={0.55} /><ellipse cx={0} cy={20} rx={416} ry={424} fill="none" stroke={C.ice} strokeWidth={2} opacity={0.3} />
    <path d="M70 60C170 60 210 -60 300 -40S350 110 390 60" fill="none" stroke={C.quiet} strokeWidth={13} opacity={0.55} strokeLinecap="round" />
    {/* back and body */}
    <path d="M-60 -95C-185 -40 -225 90 -165 190C-120 262 -20 280 50 232C98 196 100 130 84 72C70 20 40 -30 30 -80Z" {...w} />
    {[0, 1, 2, 3, 4].map((k) => <path key={k} d={`M${-188 + k * 6 + Math.abs(k - 2) * 14} ${-10 + k * 54}Q${-60} ${20 + k * 50} ${58 + k * 7} ${-14 + k * 52}`} {...thin} />)}
    {/* the front strap */}
    <path d="M12 -38C44 10 74 66 82 122C86 160 76 190 58 212L18 190C34 160 34 130 26 100C14 52 -6 14 -26 -16Z" fill="#3A2608" stroke={C.amber} strokeWidth={6} strokeLinejoin="round" />
    {([[12, 58, 64, 34], [27, 104, 82, 84], [32, 152, 85, 140]] as const).map(([x1, y1, x2, y2], k) => { const p = ease(t * 3 - k); return p <= 0 ? null : <line key={k} x1={x1} y1={y1} x2={mix(x1, x2, p)} y2={mix(y1, y2, p)} stroke={C.white} strokeWidth={10} strokeLinecap="round" />; })}
    {/* legs, tucked */}
    <path d={`M-30 232C40 262 150 220 196 ${132 + kick}C214 ${104 + kick} 186 84 160 104C130 134 84 172 40 180Z`} {...w} /><path d={`M190 ${112 + kick}C222 150 214 220 176 262C160 282 128 270 138 246C156 214 160 180 158 ${148 + kick}Z`} {...w} />
    <path d="M176 250C206 256 232 272 226 290C216 304 160 296 136 268Z" {...w} />
    {/* arm */}
    <path d="M-70 -46C-62 2 -14 34 40 22C82 12 112 -22 122 -62C124 -82 98 -86 92 -66C80 -40 60 -22 32 -20C4 -20 -14 -36 -22 -62Z" {...w} />
    {/* head */}
    <path d="M-86 -84C-176 -150 -150 -300 -14 -316C96 -326 160 -250 150 -180C166 -160 170 -146 154 -140C158 -122 148 -112 138 -108C132 -76 96 -62 48 -66C10 -60 -40 -56 -86 -84Z" {...w} />
    <path d="M-120 -170C-60 -140 70 -140 148 -176M-112 -236C-50 -206 70 -206 138 -244M-10 -314C-70 -240 -70 -140 -34 -66M-10 -314C56 -240 66 -150 50 -68" {...thin} />
    <path d="M84 -172Q104 -160 124 -172" fill="none" stroke={C.ice} strokeWidth={5} strokeLinecap="round" /><path d="M-40 -168C-66 -186 -66 -142 -40 -138" fill="none" stroke={C.ice} strokeWidth={5} strokeLinecap="round" />
  </g>;
};

export const Abs: React.FC<VisualProps & { shot: AbsShot; at: At }> = ({ localFrame: f, duration: d, shot, at }) => {
  const stage = (body: React.ReactNode, over?: React.ReactNode, shake = 0, shade: number | null = 560) => (
    <><div style={{ position: 'absolute', inset: 0, overflow: 'hidden', isolation: 'isolate', transform: `translate(${shake}px, ${-shake * 0.6}px)` }}>{body}{shade ? <Shade h={shade} /> : null}</div><FullStage>{over}</FullStage></>
  );
  switch (shot) {
    case 'hook': {
      // hard crunch reps, then an extra row lights up and is refused
      const e = at('eight-pack', 63), n = at('that', 84), b = at('before', 105), held = f >= e - 5;
      const t = held ? (f < n + 8 ? 1 : 0.65 + 0.35 * pump(f - n - 8 + 16, 16)) : pump(f + 5, 12), i = pickAbs('six', t), extra = f >= e && f < n;
      const lift = ease((f - e + 9) / 9) * (1 - ease((f - b + 4) / 10)), z = mix(mix(1.45, 1.62, ease(f / 50)), 1.22, lift) + Math.max(0, f - b) * 0.0035;
      return stage(
        <View z={z} cx={583} cy={mix(mix(870, 960, pump(f + 5, 12) * (held ? 0 : 1) + (held ? 1 : 0)), 1075, lift)} sy={mix(815, 835, lift)}><Pic set="six" i={i} />{extra && (f - e) % 6 !== 4 ? <Pic set="eight" i={7} opacity={0.95} /> : null}</View>,
        f < n ? <Text x={490} y={400} size={170} color={extra ? C.amber : C.white}>8-pack?</Text>
          : f < b ? <Text x={490} y={400} size={170} since={f - n}>Nope</Text>
            : <><Text x={490} y={325} size={112} since={f - b}>Set before</Text><Text x={490} y={435} size={112} since={f - b} color={C.amber}>birth</Text></>,
        shakeAt(f, n, 16));
    }
    case 'ask': {
      const a = at('four', 45), b = at('others', 60), g = at('eight', 70), t = pump(f + 8, 16);
      return stage(
        <>{(['four', 'eight'] as const).map((s, k) => (
          <div key={s} style={{ position: 'absolute', left: k * 490, top: 0, width: k ? 590 : 490, height: 1920, overflow: 'hidden', opacity: k && f < b - 3 ? 0.22 : !k && f >= b - 3 ? 0.55 : 1 }}>
            <View z={1.12 + f * 0.0008} cx={583} cy={mix(985, 1085, t)} sx={k ? 260 : 245} sy={820}><Pic set={s} i={pickAbs(s, t)} /></View></div>))}</>,
        <><line x1={490} x2={490} y1={250} y2={1190} stroke={C.grid} strokeWidth={6} />
          <Text x={245} y={430} size={210} since={f - a} mono>4</Text><Text x={735} y={430} size={210} since={f - g} mono color={C.amber}>8</Text></>);
    }
    case 'strap': {
      // turn to face us, then run down the whole length of the muscle
      const o = at('one', 48), l = at('long', 54), n = at('no', 80), down = ease((f - l) / (n - l + 6)), i = pickAbs('turn', ease((f + 4) / 50));
      const y0 = 640, y1 = 1640, y = mix(y0, y1, down);
      return stage(
        <View z={mix(mix(1.45, 1.35, ease(f / 40)), 1, ease((f - n + 8) / 18))} cx={583} cy={mix(mix(800, 1330, down), 1120, ease((f - n + 8) / 18))} sy={mix(800, 740, ease((f - n + 8) / 18))}><Pic set="turn" i={i} />
          <Draw>{f >= l && f < n && ([476, 690] as const).map((x) => <g key={x}><circle cx={x + (583 - x) * 0.25 * down} cy={y} r={52} fill="url(#hot)" /><circle cx={x + (583 - x) * 0.25 * down} cy={y} r={15} fill={C.white} /></g>)}</Draw></View>,
        f < o ? null : f < n ? <Text x={490} y={350} size={120} since={f - o} color={C.amber}>One muscle</Text> : <Text x={490} y={350} size={130} since={f - n}>No blocks</Text>, shakeAt(f, n, 9), f < o ? null : 480);
    }
    case 'bands': {
      const c = at('cords', 9), x = at('flex', 72), b = at('bulges', 108);
      if (f >= b - 8) {
        const g = f - b + 8, i = pickAbs('grow', g < 26 ? ease(g / 14) : 0.7 + 0.3 * pump(g - 26 + 18, 18));
        return stage(
          <View z={1.0 + g * 0.0022} cx={700} cy={1010} sx={490} sy={830}><Pic set="grow" i={i} /></View>,
          <Text x={490} y={350} size={130} since={g - 8} color={C.amber}>Bulge</Text>, 0, 460);
      }
      const M = ABS_MARKS.tape[0], t = ease((f - x + 2) / 18);
      return stage(
        <View z={mix(1.35, 1.75, ease(f / 80))} cx={583} cy={mix(900, 905, ease(f / 80))} sy={800}>
          {f < x + 3 && <><Pic set="turn" i={11} />{[0, 1, 2].map((k) => { const r = M.cords[`r${k}`], l = M.cords[`l${k}`], ys = [...r, ...l].map((p) => p[1]), p = ease((f - c - 4 - k * 12) / 11), from = Math.min(r[0][0], r[2][0], l[0][0], l[2][0]) - 14, to = Math.max(r[0][0], r[2][0], l[0][0], l[2][0]) + 14;
            return p <= 0 ? null : <Pic key={k} set="tape" i={0} clip={`polygon(${from}px ${Math.min(...ys) - 22}px, ${mix(from, to, p)}px ${Math.min(...ys) - 22}px, ${mix(from, to, p)}px ${Math.max(...ys) + 22}px, ${from}px ${Math.max(...ys) + 22}px)`} />; })}</>}
          {f >= x - 3 && <Pic set="six" i={pickAbs('six', t)} opacity={clamp((f - x + 3) / 6)} />}</View>,
        f < x - 2 ? <Text x={490} y={350} size={112} since={f - c}>Tendon cords</Text> : <Text x={490} y={350} size={150} since={f - x}>Flex</Text>, 0, 480);
    }
    case 'count': {
      const s = at('six-pack', 24), q = at('four', 45), e = at('eight-pack', 66), later = f >= q, set: AbsSet = later ? 'eight' : 'six', i = pickAbs(set, 0.1), m = ABS_MARKS[set][i], n = later ? 4 : 3;
      return stage(
        <View z={mix(1.36, 0.99, ease((f - q + 6) / 12)) + f * 0.0004} cx={600} cy={mix(905, 1030, ease((f - q + 6) / 12))} sx={450} sy={850}><Pic set={set} i={i} />
          <Draw>{Array.from({ length: n }, (_, k) => { const p = m.cords[`l${k}`].reduce((a, v) => (v[0] > a[0] ? v : a)), since = later ? (k < 3 ? 99 : f - q) : f - 2 - k * 6; return since < 0 ? null : <g key={k}><line x1={p[0] + 8} x2={p[0] + 62} y1={p[1]} y2={p[1]} stroke={C.white} strokeWidth={6} /><Text x={p[0] + 92} y={p[1] + 22} size={62} mono since={since} color={k === 3 ? C.amber : C.white}>{k + 1}</Text></g>; })}</Draw></View>,
        <><Text x={490} y={350} size={150} since={later ? f - e : f - s} color={C.amber}>{later ? '8-pack' : '6-pack'}</Text>
          {(later ? f >= e : f >= s) && <Text x={490} y={432} size={54}>{later ? `${SHARE.four}% of muscles studied` : `${SHARE.three}% of muscles studied`}</Text>}</>, shakeAt(f, q, 8), 540);
    }
    case 'womb': {
      const fo = at('formed', 36), w = at('womb', 57), mo = at('months', 69), z = mix(0.96, 1.1, ease(f / 70)) + f * 0.0006, tl = ease((f - mo + 8) / 14);
      const X = (wk: number) => 110 + (wk / 40) * 740, Y = 1130;
      return stage(null,
        <><g transform={`translate(${mix(480, 460, ease(f / 70))} ${mix(720, 730, ease(f / 70)) - 20 * tl}) scale(${mix(z, 0.98, tl)})`}><Fetus f={f} t={clamp((f - fo + 4) / 34)} /></g>
          {f >= w && <Text x={490} y={300} size={96} since={f - w} color={C.amber}>Weeks 17-20</Text>}
          {tl > 0 && <g opacity={tl}><rect x={0} y={1070} width={1080} height={120} fill={C.bg} opacity={0.8} /><line x1={X(0)} x2={mix(X(0), X(40), tl)} y1={Y} y2={Y} stroke={C.quiet} strokeWidth={10} strokeLinecap="round" />
            <line x1={X(17)} x2={X(20)} y1={Y} y2={Y} stroke={C.amber} strokeWidth={26} strokeLinecap="round" /><line x1={X(21.2)} x2={mix(X(21.2), X(39), ease((f - mo) / 26))} y1={Y} y2={Y} stroke={C.white} strokeWidth={10} />
            <circle cx={X(40)} cy={Y} r={17} fill={C.white} /><Text x={X(40)} y={Y - 38} size={52}>Birth</Text></g>}</>, 0, null);
    }
    case 'train': {
      const c = at('change', 36), h = at('how', 51), k = at('thick', 60), swap = h - 2;
      if (f < swap) return stage(
        <View z={1.75 + f * 0.002} cx={583} cy={900} sy={800}><Pic set="six" i={pickAbs('six', pump(f, 13))} /></View>,
        <><Text x={490} y={370} size={130} color={f >= c ? C.quiet : C.white}>How many?</Text>{f >= c && <line x1={130} x2={mix(130, 850, ease((f - c) / 7))} y1={325} y2={325} stroke={C.amber} strokeWidth={18} strokeLinecap="round" />}</>, shakeAt(f, c, 9), 500);
      const g = f - k, i = pickAbs('grow', ease(g / 34));
      return stage(<View z={1.08 + (f - swap) * 0.0018} cx={700} cy={1010} sx={490} sy={830}><Pic set="grow" i={i} /></View>, <Text x={490} y={370} size={130} since={f - swap} color={C.amber}>How thick</Text>, 0, 480);
    }
    case 'trial': {
      const w = at('ten', 30), th = at('thicker', 75), p = at('planks', 90), n = at("didn't", 108), t = pump(f + 6, 22), dim = f >= p ? 0.4 : 1, FL = [690, 1165];
      return stage(null, <>
        <g opacity={dim}><line x1={40} x2={880} y1={FL[0]} y2={FL[0]} stroke={C.ice} strokeWidth={5} opacity={0.6} /><Side pose={rollPose(t)} x={mix(250, 365, t)} y={FL[0]} z={0.74} wheel={t * 420} />
          <Text x={70} y={320} size={84} anchor="start">Rollouts</Text>{f >= th && <Text x={850} y={320} size={96} anchor="end" since={f - th} color={C.amber} mono>+2 mm</Text>}</g>
        <g opacity={f >= p - 3 ? 1 : 0.28}><line x1={40} x2={880} y1={FL[1]} y2={FL[1]} stroke={C.ice} strokeWidth={5} opacity={0.6} /><Side pose={PLANK_POSE} x={465} y={FL[1] + Math.sin(f * 1.7) * 1.5} z={0.74} />
          <Text x={70} y={830} size={84} anchor="start">Planks</Text>{f >= n && <Text x={850} y={830} size={84} anchor="end" since={f - n}>No gain</Text>}</g>
        {f >= w && f < th - 4 && <Text x={850} y={320} size={64} anchor="end" since={f - w} mono>10 weeks</Text>}</>, shakeAt(f, n, 9), null);
    }
    case 'final': {
      const b = at('build', 63), back = ease((f - d + 12) / 10);
      if (f < b - 4) return stage(<View z={mix(1.45, 1.6, ease(f / 60))} cx={583} cy={900} sy={840}><Pic set="six" i={pickAbs('six', pump(f + 4, 15))} /></View>, null, 0, f > 20 ? 520 : null);
      const g = f - b + 4;
      return stage(<View z={0.97 + g * 0.001 + 0.03 * back} cx={700} cy={1010} sx={490} sy={870}><Pic set="grow" i={pickAbs('grow', ease(g / 24))} /></View>, null, 0, 520);
    }
  }
};
