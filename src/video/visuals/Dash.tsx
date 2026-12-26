import React from 'react';
import { C } from './parts';
import { project, type P3 } from './wire';
import { FullStage, Big, Football, shakeAt } from './Pitch';
import { Athlete } from './Athlete';
import { bodySurfaces, bodyFloor } from './body';
import { dashJoints, stance, pushAngle, forwardShare, PX_IN, GAP_IN, BALL_IN, CONTACT, type DashShot } from './dash';
import type { Part } from './figure';
import type { At } from './kick';
import type { VisualProps } from './index';

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const out3 = (v: number) => 1 - (1 - clamp(v)) ** 3;
const ease = (v: number) => { const c = clamp(v); return c * c * (3 - 2 * c); };
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const rad = (d: number) => (d * Math.PI) / 180;

/* ---------- the runner ---------- */
interface RunnerProps { phase: number; rise: number; x: number; y: number; zoom: number; yaw?: number; highlight?: Part; glow?: number; bulk?: number; opacity?: number; fly?: boolean }
const flight = (phase: number) => { const s = ((phase * 2) % 1 + 1) % 1; return s > 0.48 ? 34 * Math.sin(Math.PI * ((s - 0.48) / 0.52)) : 0; };
const Runner: React.FC<RunnerProps> = ({ phase, rise, x, y, zoom, yaw = -0.25, highlight, glow, bulk, opacity, fly = true }) => (
  <g transform={`translate(${x} ${y - (fly ? flight(phase) * zoom * mix(0.4, 1, rise) : 0)}) scale(${zoom})`} opacity={opacity}>
    <Athlete pose="stand" joints={dashJoints(phase, rise)} yaw={yaw} pitch={0.05} cx={0} groundY={0} strokeScale={1.9 / zoom} bright highlight={highlight} glow={glow} bulk={bulk} />
  </g>
);
/** Screen position of the ball of a foot for a runner drawn with the same props. */
const footAt = ({ phase, rise, x, y, zoom, yaw = -0.25 }: RunnerProps, side: 'L' | 'R'): [number, number] => {
  const j = dashJoints(phase, rise), floor = bodyFloor(bodySurfaces(j)), t = j[`toe${side}`], q = project([t[0], Math.min(0, t[1] - floor + 20), t[2]] as P3, yaw, 0.05);
  return [x + q[0] * zoom, y + q[1] * zoom];
};
const Push: React.FC<{ x: number; y: number; deg: number; len: number; color?: string; w?: number; o?: number }> = ({ x, y, deg, len, color = C.amber, w = 22, o = 1 }) => {
  if (len < 8 || o <= 0) return null;
  const c = Math.cos(rad(deg)), s = -Math.sin(rad(deg)), h = Math.min(len * 0.45, w * 2.6), bx = x + c * (len - h), by = y + s * (len - h), n = h * 0.62;
  const body = (k: number, col: string) => <><line x1={x} y1={y} x2={bx} y2={by} stroke={col} strokeWidth={w + k} strokeLinecap="round" /><polygon points={`${x + c * len},${y + s * len} ${bx - s * n},${by + c * n} ${bx + s * n},${by - c * n}`} fill={col} stroke={col} strokeWidth={k + 4} strokeLinejoin="round" /></>;
  return <g opacity={o}>{body(14, C.bg)}{body(0, color)}</g>;
};
const Spot: React.FC<{ x: number; y: number; k?: number }> = ({ x, y, k = 1 }) => <ellipse cx={x} cy={y} rx={190 * k} ry={46 * k} fill="url(#hot)" opacity={0.85} />;

/* ---------- the indoor stadium ---------- */
/** Stands with lights and yard lines sliding past. `scroll` = px the turf has moved left. */
const Dome: React.FC<{ scroll: number; ground: number; f: number; stands?: boolean; gap?: number }> = ({ scroll, ground, f, stands = true, gap = 420 }) => {
  const horizon = ground - 90, wrap = (v: number, n: number) => ((v % n) + n) % n;
  return (
    <g>
      {stands && [0, 1, 2, 3, 4].map((r) => { const y = horizon - 120 - r * 105, k = 0.1 + r * 0.02; return <g key={r}>
        <line x1={-60} x2={1140} y1={y + 34} y2={y + 34} stroke={C.ice} strokeWidth={3} opacity={0.2} />
        {Array.from({ length: 23 }, (_, i) => { const x = wrap(i * 56 + r * 23 - scroll * k, 1288) - 100, on = Math.sin(i * 12.99 + r * 78.2) * 43758.5; const flash = (Math.floor(f / 4) + i * 7 + r * 13) % 61 === 0; return <circle key={i} cx={x} cy={y} r={flash ? 9 : 7} fill={flash ? C.white : C.ice} opacity={flash ? 0.6 : 0.13 + 0.16 * (on - Math.floor(on))} />; })}
      </g>; })}
      <rect x={-60} y={horizon} width={1200} height={1000} fill="#07131C" />
      <line x1={-60} x2={1140} y1={horizon} y2={horizon} stroke={C.white} strokeWidth={8} opacity={0.75} />
      {Array.from({ length: 6 }, (_, i) => { const x = wrap(i * gap - scroll, 6 * gap) - gap; return <polygon key={i} points={`${x},${horizon} ${x + 12},${horizon} ${x - 210},${horizon + 640} ${x - 244},${horizon + 640}`} fill={C.white} opacity={0.42} />; })}
      {Array.from({ length: 24 }, (_, i) => { const x = wrap(i * gap / 4 - scroll, 6 * gap) - gap; return <line key={i} x1={x - 62} x2={x - 76} y1={horizon + 190} y2={horizon + 230} stroke={C.white} strokeWidth={9} opacity={0.38} />; })}
    </g>
  );
};
/** Timing gate at the finish: a beam between two posts. */
const Gate: React.FC<{ x: number; ground: number; hit?: number; zoom?: number }> = ({ x, ground, hit = 0, zoom = 1 }) => (
  <g>
    <rect x={x - 14 * zoom} y={ground - 90 - 760 * zoom} width={28 * zoom} height={760 * zoom} rx={8} fill="#1B2B3D" stroke={C.white} strokeWidth={5} />
    {[0.3, 0.62].map((k) => <g key={k}><line x1={x} y1={ground - 90 - 760 * zoom * (1 - k)} x2={x - 150 * zoom} y2={ground + 330 * zoom - 760 * zoom * (1 - k)} stroke={C.amber} strokeWidth={mix(10, 26, hit)} opacity={0.95} /></g>)}
    {hit > 0 && <ellipse cx={x - 60} cy={ground - 470} rx={620 * hit} ry={620 * hit} fill="url(#hot)" opacity={0.75 * hit} />}
  </g>
);
const Streaks: React.FC<{ f: number; y0?: number; o?: number }> = ({ f, y0 = 520, o = 0.3 }) => <g>{Array.from({ length: 9 }, (_, i) => { const x = ((i * 397 - f * (62 + i * 5)) % 1700 + 1700) % 1700 - 400; return <line key={i} x1={x} x2={x + 240} y1={y0 + i * 66} y2={y0 + i * 66} stroke={C.ice} strokeWidth={5} opacity={o} strokeLinecap="round" />; })}</g>;
const Chip: React.FC<{ children: React.ReactNode; color?: string; size?: number; k?: number }> = ({ children, color, size = 120, k = 1 }) => <Big x={60} y={355} size={size * k} anchor="start" color={color}>{children}</Big>;
const pop = (t: number) => (t < 0 ? 0 : 1 + 0.25 * (1 - out3(t / 7)));

const G = 1130;

export const Dash: React.FC<VisualProps & { shot: DashShot; at: At }> = ({ localFrame: f, duration: d, shot, at }) => {
  switch (shot) {
    case 'hook': {
      // flat out at the beam; the clock stops at 4.21 on the spoken number
      const hit = at('4.2', 37), done = f >= hit, g = f - hit, slow = done ? 0.35 : 1, run = 0.13 + (Math.min(f, hit) + Math.max(0, g) * slow) / 15;
      const scroll = (Math.min(f, hit) + Math.max(0, g) * slow) * 44, gate = 760 + (hit - Math.min(f, hit)) * 44 - Math.max(0, g) * 44 * slow * 0.32;
      const clock = done ? 4.21 : 4.21 - (hit - f) / 30;
      const p: RunnerProps = { phase: run, rise: 1, x: mix(560, 620, ease(f / hit)) + Math.max(0, g) * 0.9, y: G + 60, zoom: 0.86 + f * 0.0008, yaw: -0.5 };
      return (
        <FullStage shake={shakeAt(f, hit, 24)}>
          <Dome scroll={scroll} ground={G} f={f} />{!done && <Streaks f={f} />}
          {gate < 1300 && gate > -200 && <Gate x={gate + 60} ground={G + 30} hit={done ? 1 - out3(g / 12) : 0} />}
          <Runner {...p} />
          <Big x={60} y={375} size={170 * (done ? pop(g) : 1)} anchor="start" mono color={done ? C.amber : C.white}>{clock.toFixed(2)}</Big>
          <Big x={60} y={465} size={70} anchor="start">{done ? 'the record' : '40 yards'}</Big>
        </FullStage>
      );
    }
    case 'gap': {
      const cut = at('short', 115) - 5, hit = at('4.21', 64);
      if (f < cut) {
        // side-on, slower: he leans through the beam
        const k = f / hit, z = 0.77 + f * 0.0006, gate = 760;
        const x = f < hit ? mix(250, 620, k) : 620 + (f - hit) * 1.3;
        return (
          <FullStage shake={shakeAt(f, hit, 12)}>
            <Dome scroll={f * 7} ground={G} f={f} />
            <Gate x={gate + 40} ground={G + 20} hit={f >= hit ? 1 - out3((f - hit) / 12) : 0} />
            <Runner phase={0.02 + f / 46} rise={0.92} x={x} y={G + 40} zoom={z} yaw={-0.12} />
            <Chip size={104}>Xavier Worthy</Chip>
            {f >= hit && <Big x={60} y={500} size={130 * pop(f - hit)} anchor="start" mono color={C.amber}>4.21</Big>}
          </FullStage>
        );
      }
      // nose to nose with the run that would have broken it: true to scale
      const g = f - cut, ball = at('football', d - 18) - cut, s = 1.32 + g * 0.0016, u = PX_IN * s, w = GAP_IN * u, x0 = 470, y = G + 140, drop = out3((g - ball + 9) / 9), lines = ease((g - 4) / 12);
      const front = 0.24 + g * 0.0004, tip = 102 * s;
      return (
        <FullStage shake={shakeAt(g, ball, 12)}>
          <Dome scroll={f * 1.2} ground={G + 40} f={f} />
          <Runner phase={front} rise={0.92} x={x0 + w - tip} y={y} zoom={s} yaw={-0.05} opacity={0.3} fly={false} />
          <Runner phase={front} rise={0.92} x={x0 - tip} y={y} zoom={s} yaw={-0.05} fly={false} />
          {[[x0, C.amber, '4.21', 'end', -22], [x0 + w, C.white, '4.19', 'start', 22]].map(([x, col, t, a, dx], i) => <g key={i} opacity={lines}>
            <line x1={x as number} x2={x as number} y1={410} y2={mix(410, 1130, lines)} stroke={col as string} strokeWidth={9} />
            <Big x={(x as number) + (dx as number)} y={440} size={112} anchor={a as 'start'} mono color={col as string}>{t as string}</Big></g>)}
          {g > ball - 9 && <Football x={x0 + w / 2} y={mix(300, 905, drop)} len={BALL_IN * u} angle={0} spin={0.5 + g * 0.01} stroke={3.4} />}
        </FullStage>
      );
    }
    case 'guess': {
      const on = at('stronger', 30), k = ease((f - on + 4) / 16), z = mix(1.05, 1.28, ease(f / d));
      return (
        <FullStage>
          <Dome scroll={f * 40} ground={G + 60} f={f} /><Streaks f={f} o={0.2} />
          <Runner phase={0.1 + f / 17} rise={1} x={500} y={G + 110} zoom={z} yaw={-0.4} highlight="legs" glow={mix(0.55, 1, k)} bulk={mix(1, 1.38, k)} />
          <rect x={-40} y={-40} width={1160} height={430} fill={C.bg} opacity={0.8} />
          <Chip>Stronger legs?</Chip>
        </FullStage>
      );
    }
    case 'study': {
      const cut = at('how', 114) - 4;
      if (f < cut) {
        const p: RunnerProps = { phase: f / 21, rise: 0.75, x: 440, y: G - 20, zoom: 0.82 + f * 0.0006, yaw: -0.3 }, s = stance(p.phase), ft = s && footAt(p, s.side), show = ease((f - at('measures', 88) + 40) / 14);
        return (
          <FullStage>
            {Array.from({ length: 9 }, (_, i) => <line key={i} x1={i * 135} x2={i * 135} y1={0} y2={1920} stroke={C.ice} strokeWidth={2} opacity={0.14} />)}
            {Array.from({ length: 12 }, (_, i) => <line key={i} x1={0} x2={1080} y1={i * 135} y2={i * 135} stroke={C.ice} strokeWidth={2} opacity={0.14} />)}
            <rect x={30} y={G - 14} width={860} height={92} rx={46} fill="#0B1422" stroke={C.white} strokeWidth={8} />
            {Array.from({ length: 8 }, (_, i) => { const x = ((i * 104 - f * 15) % 832 + 832) % 832 + 44; return <line key={i} x1={x} x2={x - 26} y1={G - 8} y2={G + 72} stroke={C.ice} strokeWidth={6} opacity={0.7} />; })}
            <path d={`M850 ${G + 10} L905 ${G - 440} L815 ${G - 470}`} fill="none" stroke={C.white} strokeWidth={13} strokeLinecap="round" strokeLinejoin="round" opacity={0.7} />
            {ft && show > 0 && <Spot x={ft[0]} y={ft[1] + 10} />}
            <Runner {...p} />
            {ft && s && <Push x={ft[0]} y={ft[1]} deg={78} len={440 * Math.sin(Math.PI * clamp(s.t * 0.9 + 0.05)) * show} />}
            <Chip size={110}>The test</Chip>
          </FullStage>
        );
      }
      // same size of push in both lanes, then one lane tips its push forward and leaves
      const g = f - cut, ang = at('angle', d - 30) - cut, same = ease((g - 6) / 12), tilt = ease((g - ang + 12) / 14), lead = ease((g - ang + 2) / 34), z = 0.42;
      const lane = (y: number, top: boolean) => {
        const deg = top ? 84 : mix(84, 58, tilt), x = top ? 520 - lead * 60 : 520 + lead * 190, p: RunnerProps = { phase: 0.02 + g / 20, rise: top ? 0.9 : mix(0.9, 0.2, tilt), x, y, zoom: z, yaw: -0.25 }, st = stance(p.phase), ft = footAt(p, st?.side ?? 'L');
        return <g><Runner {...p} />{st && <Push x={ft[0] + 6} y={ft[1]} deg={deg} len={350 * same * Math.sin(Math.PI * clamp(st.t * 0.75 + 0.14))} color={top ? C.ice : C.amber} w={20} />}</g>;
      };
      return (
        <FullStage shake={shakeAt(g, ang, 12)}>
          <defs><clipPath id="d1"><rect x={-60} y={0} width={1200} height={700} /></clipPath><clipPath id="d2"><rect x={-60} y={700} width={1200} height={1220} /></clipPath></defs>
          <g clipPath="url(#d1)"><Dome scroll={g * 14} ground={690} f={f} stands={false} />{lane(672, true)}</g>
          <g clipPath="url(#d2)"><Dome scroll={g * 14 + lead * 500} ground={1170} f={f} stands={false} />{lane(1150, false)}</g>
          <line x1={-60} x2={1140} y1={715} y2={715} stroke={C.white} strokeWidth={6} />
          {(g < ang - 8 ? ['Same', 'push'] : ['Better', 'angle']).map((w, i) => <Big key={w} x={60} y={345 + i * 100} size={100} anchor="start" color={g < ang - 8 ? C.white : C.amber}>{w}</Big>)}
        </FullStage>
      );
    }
    case 'newton': {
      const back = at('back', 48), fwd = at('forward', 80), z = 1.7, slide = ease((f - fwd) / 40) * 260;
      const p: RunnerProps = { phase: mix(0.12, 0.225, ease((f - back + 14) / 40)), rise: 0, x: 0, y: G - 20, zoom: z, yaw: -0.2, fly: false };
      p.x = 440 + slide * 0.45 - footAt(p, 'L')[0]; // the planted foot stays put in frame
      const ft = footAt(p, 'L'), a = out3((f - back + 5) / 9), b = out3((f - fwd + 4) / 9);
      return (
        <FullStage shake={shakeAt(f, back, 12)}>
          <Dome scroll={slide * 0.5} ground={G - 30} f={f} />
          {a > 0 && <Spot x={ft[0]} y={ft[1] + 24} k={1.3 * a} />}
          <Runner {...p} highlight="feet" glow={1} />
          {a > 0 && Array.from({ length: 14 }, (_, i) => { const t = ((f - back + i * 5) % 22) / 22; return f >= back && <circle key={i} cx={ft[0] - 40 - t * (150 + i * 17)} cy={ft[1] - (170 + i * 14) * t * (1 - t) * 2.2} r={9 * (1 - t)} fill={C.ice} opacity={0.8 * (1 - t)} />; })}
          <Push x={ft[0] - 30} y={ft[1] + 44} deg={180} len={330 * a} color={C.ice} w={26} />
          <Push x={ft[0] + 30} y={ft[1] + 44} deg={0} len={(430 + 25 * Math.sin(f / 5)) * b} w={30} />
          <Chip size={110}>{f < at("newton's", 105) ? 'Push back' : "Newton's 3rd"}</Chip>
        </FullStage>
      );
    }
    case 'lean': {
      const half = at('half', 66), stay = at("can't", 135), rise = ease((f - stay) / 34) * 0.45, p: RunnerProps = { phase: 0.1 + 0.09 * ease(f / half) + Math.max(0, f - stay) / 40, rise, x: 490 + f * 0.3, y: G + 10, zoom: 0.93 + f * 0.0008, yaw: -0.22, fly: f > stay }, live = f < stay + 4, ft = footAt(p, 'L');
      const k = out3((f - at('leaning', 36)) / 12), h = out3((f - half + 3) / 8), L = 560, deg = pushAngle(0);
      return (
        <FullStage>
          <Dome scroll={f * 2 + Math.max(0, f - stay) * 16} ground={G} f={f} />
          {live && <Spot x={ft[0]} y={ft[1] + 14} k={0.6 + 0.6 * k} />}
          <Runner {...p} />
          {live && <g>
            <Push x={ft[0]} y={ft[1]} deg={deg} len={L * k} w={26} />
            {h > 0 && <><line x1={ft[0] + L * Math.cos(rad(deg))} x2={ft[0] + L * Math.cos(rad(deg))} y1={ft[1] - L * Math.sin(rad(deg))} y2={ft[1]} stroke={C.white} strokeWidth={6} strokeDasharray="18 16" opacity={h} />
              <Push x={ft[0]} y={ft[1] + 40} deg={0} len={(L * forwardShare(0) + 30) * h} color={C.white} w={24} /></>}
          </g>}
          {f < stay ? (h > 0 ? <Chip color={C.amber} k={pop(f - half + 3)}>½ forward</Chip> : <Chip>Step 1</Chip>) : <Chip>Then...</Chip>}
        </FullStage>
      );
    }
    case 'tip': {
      // one long tracking shot: he comes up out of the lean and the arrow swings upright with him
      const up = at('upward', 70), rise = mix(0.15, 1, ease(f / up)), phase = 0.02 + f / mix(22, 17, rise), p: RunnerProps = { phase, rise, x: 430, y: G + 30, zoom: 0.88, yaw: -0.25 }, s = stance(phase), side = s?.side ?? (((phase % 1) + 1) % 1 < 0.5 ? 'L' : 'R'), ft = footAt(p, side), deg = pushAngle(rise);
      const hold = f >= at('holds', 115) - 2, dial: [number, number] = [735, 690], R = 285;
      return (
        <FullStage>
          <Dome scroll={f * 12 + f * f * 0.16} ground={G} f={f} />
          {s && <Spot x={ft[0]} y={ft[1] + 10} />}
          <Runner {...p} />
          {s && <Push x={ft[0]} y={ft[1]} deg={deg} len={470 * Math.sin(Math.PI * clamp(s.t * 0.8 + 0.12))} />}
          {/* the direction on its own, held steady beside him */}
          <circle cx={dial[0] - 40} cy={dial[1]} r={20} fill={C.white} />
          <path d={`M${dial[0] - 40 + R * Math.cos(rad(pushAngle(0)))} ${dial[1] - R * Math.sin(rad(pushAngle(0)))} A${R} ${R} 0 0 0 ${dial[0] - 40 + R * Math.cos(rad(deg))} ${dial[1] - R * Math.sin(rad(deg))}`} fill="none" stroke={C.white} strokeWidth={8} strokeDasharray="6 14" strokeLinecap="round" />
          <Push x={dial[0] - 40} y={dial[1]} deg={deg} len={R * (hold ? 1 + 0.06 * Math.sin(f / 3) : 1)} w={28} />
          <Chip size={110}>{f < up ? 'Rising' : 'Mostly up'}</Chip>
        </FullStage>
      );
    }
    case 'time': {
      const a = at('two', 54), cut = at('about', 117) - 3, b = at('half', 126);
      // the same slow motion for both: the second foot really is gone in half the time
      const N = 40, first = f < cut, t0 = first ? a : b, len = first ? N : N / 2, t = clamp((f - t0) / len), live = f >= t0 && f < t0 + len;
      const ph = f < t0 ? mix(-0.07, 0, first ? f / a : (f - cut) / Math.max(1, b - cut)) : mix(0, 0.24, t) + Math.max(0, f - t0 - len) * 0.0035;
      const p: RunnerProps = { phase: ph, rise: first ? 0 : 1, x: 0, y: G + 30 - (f < t0 ? Math.max(0, -ph) * 900 : Math.max(0, ph - 0.24) * 700), zoom: first ? 1.32 : 1.22, yaw: -0.22, fly: false };
      p.x = (first ? 330 : 420) - footAt(p, 'L')[0];
      const ft = footAt(p, 'L');
      const secs = (first ? CONTACT.first : CONTACT.top) * t, bar = 830;
      return (
        <FullStage shake={shakeAt(f, t0, 16)}>
          <Dome scroll={first ? f * 4 : f * 9} ground={G} f={f} />
          {live && <Spot x={ft[0]} y={G + 40} k={1.4} />}
          <Runner {...p} highlight="feet" glow={live ? 1 : 0.5} />
          <rect x={-40} y={-40} width={1160} height={500} fill={C.bg} opacity={0.72} />
          <Chip size={92}>{first ? 'Step 1' : 'Full speed'}</Chip>
          {f >= a && <Big x={890} y={355} size={110} anchor="end" mono color={live ? C.amber : C.white}>{`${secs.toFixed(2)}s`}</Big>}
          <rect x={60} y={400} width={bar} height={34} rx={17} fill="#14263A" /><rect x={60} y={400} width={Math.max(34, bar * (secs / CONTACT.first))} height={34} rx={17} fill={C.amber} opacity={f >= a ? 1 : 0} />
        </FullStage>
      );
    }
    case 'final': {
      // big legs, upright, falls back; the one who holds the lean goes through towards the beam (and frame 0)
      const go = at("it'll", 114) - 2, k = ease((f - go) / 45), hold = at('angle', d - 24);
      const sl = f < hold ? f : hold + (f - hold) * 0.15;
      const strong = mix(470, -420, ease((f - go + 4) / 38)), lean = mix(-420, 560, out3((f - go) / 30)), ph0 = 0.05 + hold / 16, stop = Math.ceil(ph0 + 0.25) + 0.16; // settles into one long push, still leaning
      const p: RunnerProps = { phase: f < hold - 8 ? 0.05 + f / 16 : mix(0.05 + (hold - 8) / 16, stop, out3((f - hold + 8) / 22)) + Math.max(0, f - hold - 14) * 0.0012, rise: 0.1, x: lean, y: G + 50, zoom: mix(0.8, 0.84, k), yaw: -0.25 }, s = stance(p.phase), ft = s && footAt(p, s.side);
      return (
        <FullStage>
          <Dome scroll={sl * 44} ground={G} f={f} /><Streaks f={sl} y0={560} />
          {f < go + 40 && <Runner phase={0.1 + f / 18} rise={1} x={strong} y={G + 20} zoom={0.9 + Math.min(f, go) * 0.0014} yaw={-0.35} highlight="legs" bulk={1.38} />}
          {f >= go && ft && <Spot x={ft[0]} y={ft[1] + 10} />}
          {f >= go && <Runner {...p} />}
          {f >= go && ft && s && <Push x={ft[0]} y={ft[1]} deg={60} len={540 * Math.sin(Math.PI * clamp(s.t * 0.6 + 0.12))} />}
          {f < go && <Chip size={110}>Strongest?</Chip>}
        </FullStage>
      );
    }
  }
};
