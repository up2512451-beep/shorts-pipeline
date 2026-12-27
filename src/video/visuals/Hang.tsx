import React from 'react';
import { C } from './parts';
import { project, type P3 } from './wire';
import { FullStage, Big, shakeAt } from './Pitch';
import { Athlete } from './Athlete';
import { bodySurfaces, bodyFloor } from './body';
import { dashJoints } from './dash';
import { joints, centreOfMass, dunkPose, jumpPose, blend, lift, smooth, tuckAt, REACH, TUCKED, CROUCH, DUNK_T, LINE_X, RIM_Y, RISE, AIR_S, TOP_SHARE, STUDY_GAIN, type HangShot, type Pose } from './hang';
import type { Joints } from './figure';
import type { At } from './kick';
import type { VisualProps } from './index';

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const out3 = (v: number) => 1 - (1 - clamp(v)) ** 3;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const pop = (t: number) => (t < 0 ? 0 : 1 + 0.25 * (1 - out3(t / 7)));

/* ---------- camera and court ---------- */
interface Cam { x: number; y: number; z: number }
const MID = 790; // screen height the camera looks at
const World: React.FC<{ cam: Cam; children: React.ReactNode }> = ({ cam, children }) => <g transform={`translate(540 ${MID}) scale(${cam.z}) translate(${-cam.x} ${-cam.y})`}>{children}</g>;
/** Dark arena: rows of seat lights sliding past slowly, and the hardwood. World y = 0 is the floor. */
const Court: React.FC<{ cam: Cam; f: number; hoop?: boolean; hit?: number; line?: boolean }> = ({ cam, f, hoop = true, hit = 0, line = true }) => {
  const ground = MID - cam.y * cam.z, top = ground - 60 * cam.z, wrap = (v: number, n: number) => ((v % n) + n) % n;
  return (
    <g>
      {Array.from({ length: 9 }, (_, r) => { const y = 1130 - r * 112 - cam.y * 0.1 - 60; if (y > top - 40) return null; return <g key={r}>
        <line x1={-60} x2={1140} y1={y + 34} y2={y + 34} stroke={C.ice} strokeWidth={3} opacity={0.13} />
        {Array.from({ length: 23 }, (_, i) => { const on = Math.sin(i * 12.99 + r * 78.2) * 43758.5, flash = (Math.floor(f / 4) + i * 7 + r * 13) % 71 === 0; return <circle key={i} cx={wrap(i * 56 + r * 23 - cam.x * (0.12 + r * 0.008), 1288) - 100} cy={y} r={flash ? 9 : 6} fill={flash ? C.white : C.ice} opacity={flash ? 0.6 : 0.08 + 0.14 * (on - Math.floor(on))} />; })}
      </g>; })}
      <World cam={cam}>
        <rect x={-9000} y={-60} width={14000} height={1500} fill="#0B1622" />
        <line x1={-9000} x2={5000} y1={-60} y2={-60} stroke={C.white} strokeWidth={6 / cam.z} opacity={0.6} />
        {Array.from({ length: 60 }, (_, i) => { const x = -8800 + i * 220; return <line key={i} x1={x} x2={x - 260} y1={-60} y2={700} stroke={C.ice} strokeWidth={3 / cam.z} opacity={0.2} />; })}
        {line && <polygon points={`${LINE_X + 34},-60 ${LINE_X + 66},-60 ${LINE_X - 70},260 ${LINE_X - 120},260`} fill={C.white} opacity={0.9} />}
        {hoop && <Hoop z={cam.z} hit={hit} />}
      </World>
    </g>
  );
};
/** Rim, net and backboard seen from the side, true to scale. `hit` 0-1 bends the rim and swings the net. */
const Hoop: React.FC<{ z: number; hit: number }> = ({ z, hit }) => {
  const w = (n: number) => Math.max(n, (n * 0.6) / z), y = RIM_Y, dip = 46 * hit;
  return (
    <g>
      <path d={`M190 ${y - 60} L560 ${y + 120} L640 -60`} fill="none" stroke="#223548" strokeWidth={46} strokeLinejoin="round" />
      <rect x={180} y={y - 434} width={26} height={506} rx={6} fill="#132233" stroke={C.white} strokeWidth={w(8)} />
      <line x1={108} y1={y + 6} x2={180} y2={y + 6} stroke={C.amber} strokeWidth={w(20)} />
      {Array.from({ length: 9 }, (_, i) => { const a = -108 + i * 27, sway = 60 * hit * Math.sin(i + hit * 9); return <g key={i} stroke={C.white} strokeWidth={w(4)} opacity={0.75} fill="none">
        <path d={`M${a} ${y + dip * (1 - i / 8)} Q${a * 0.75} ${y + 90} ${Math.min(8, i + 2) * 17 - 72 + sway} ${y + 200 - 40 * hit}`} /><path d={`M${a} ${y + dip * (1 - i / 8)} Q${a * 0.75} ${y + 90} ${Math.max(0, i - 2) * 17 - 64 + sway} ${y + 200 - 40 * hit}`} /></g>; })}
      <line x1={-108} y1={y + dip} x2={108} y2={y} stroke={C.amber} strokeWidth={w(22)} strokeLinecap="round" />
    </g>
  );
};

/* ---------- the player ---------- */
const Basketball: React.FC<{ x: number; y: number; r?: number; spin: number; z: number }> = ({ x, y, r = 57, spin, z }) => (
  <g transform={`translate(${x} ${y}) rotate(${spin})`} fill="none" stroke={C.amber} strokeWidth={4 / z ** 0.5}>
    <circle r={r} fill="#1A1006" strokeWidth={6 / z ** 0.5} /><path d={`M${-r} 0H${r}M0 ${-r}V${r}M${-r * 0.72} ${-r * 0.7}Q${-r * 0.1} 0 ${-r * 0.72} ${r * 0.7}M${r * 0.72} ${-r * 0.7}Q${r * 0.1} 0 ${r * 0.72} ${r * 0.7}`} />
  </g>
);
interface Placed { j: Joints; cx: number; gy: number; head: [number, number]; ball: [number, number] }
/** Put a body so that its centre of mass sits at world (x, y); feet never go through the floor. */
const place = (j: Joints, x: number, y: number): Placed => {
  const c = centreOfMass(j), fl = bodyFloor(bodySurfaces(j)), gy = Math.min(0, y - (c[1] - fl)), cx = x - c[0];
  const scr = (p: P3): [number, number] => { const q = project([p[0], p[1] - fl, p[2]], 0, 0); return [cx + q[0], gy + q[1]]; };
  const e = j.elbowL, w = j.wristL, l = Math.hypot(w[0] - e[0], w[1] - e[1]);
  return { j, cx, gy, head: scr(j.head), ball: scr([w[0] + ((w[0] - e[0]) / l) * 118, w[1] + ((w[1] - e[1]) / l) * 118, w[2]]) };
};
const Man: React.FC<{ p: Placed; z: number; ball?: boolean; bulk?: number; opacity?: number; highlight?: 'legs' | 'head'; spin?: number }> = ({ p, z, ball, bulk, opacity = 1, highlight, spin = 0 }) => (
  <g opacity={opacity}>
    {ball && <Basketball x={p.ball[0]} y={p.ball[1]} spin={spin} z={z} />}
    <Athlete pose="stand" joints={p.j} yaw={0} pitch={0} farDim={0.45} cx={p.cx} groundY={p.gy} strokeScale={1.9 / z} bright bulk={bulk} highlight={highlight} />
  </g>
);
const floorOf = (j: Joints) => bodyFloor(bodySurfaces(j)) - centreOfMass(j)[1];
const H0 = floorOf(joints(dunkPose(0)));
const START_X = LINE_X + 30, PER_T = (-370 - START_X) / DUNK_T;
/** The free-throw-line dunk at flight time t. */
const dunk = (t: number): Placed & { x: number; y: number } => {
  const x = START_X + PER_T * Math.min(t, DUNK_T) + 130 * out3((t - DUNK_T) / 0.24), y = -H0 - lift(t);
  return { ...place(joints(dunkPose(t)), x, y), x, y };
};
const Chip: React.FC<{ children: React.ReactNode; color?: string; size?: number; mono?: boolean; y?: number }> = ({ children, color, size = 108, mono, y = 335 }) => <Big x={60} y={y} size={size} anchor="start" color={color} mono={mono}>{children}</Big>;
const Two: React.FC<{ a: string; b: string; color?: string }> = ({ a, b, color }) => <><Chip color={color} size={108} y={335}>{a}</Chip><Chip color={color} size={108} y={440}>{b}</Chip></>;
const Down: React.FC<{ x: number; y: number; len: number; w?: number; up?: boolean; color?: string }> = ({ x, y, len, w = 26, up, color = C.amber }) => {
  if (len < 12) return null;
  const s = up ? -1 : 1, h = Math.min(len * 0.5, w * 2.6), pts = `${x},${y + s * len} ${x - h * 0.62},${y + s * (len - h)} ${x + h * 0.62},${y + s * (len - h)}`;
  return <g>{[[C.bg, 14], [color, 0]].map(([c, k]) => <g key={c as string}><line x1={x} x2={x} y1={y} y2={y + s * (len - h)} stroke={c as string} strokeWidth={w + (k as number)} strokeLinecap="round" /><polygon points={pts} fill={c as string} stroke={c as string} strokeWidth={(k as number) + 4} strokeLinejoin="round" /></g>)}</g>;
};
const Dot: React.FC<{ x: number; y: number; r?: number; z?: number }> = ({ x, y, r = 24 }) => <g><circle cx={x} cy={y} r={r * 2.6} fill="url(#hot)" opacity={0.8} /><circle cx={x} cy={y} r={r} fill={C.amber} stroke={C.bg} strokeWidth={6} /></g>;
const line = (pts: [number, number][]) => pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('');

/** Camera for the slow-motion flight; the last frame of the video lands on the first. */
const flyCam = (t: number): Cam => { const p = dunk(t); return { x: p.x - 10, y: p.y - 170, z: 0.96 }; };
const T0 = 0.2;

export const Hang: React.FC<VisualProps & { shot: HangShot; at: At }> = ({ localFrame: f, duration: d, shot, at }) => {
  switch (shot) {
    case 'hook': {
      // floating in slow motion, then real speed: the slam lands on the word "hung"
      const hit = at('hung', 53), go = hit - 9, g = f - hit;
      const t = f < go ? mix(T0, 0.5, 1 - (1 - f / go) ** 1.8) : f < hit ? mix(0.5, DUNK_T, ((f - go) / 9) ** 1.3) : DUNK_T + Math.max(0, g - 5) * 0.0022;
      const p = dunk(t), a = flyCam(Math.min(t, DUNK_T)), k = smooth((t - 0.5) / 0.26), cam = { x: a.x + 90 * k, y: a.y - 60 * k, z: mix(a.z, 0.9, k) + Math.max(0, g) * 0.0012 };
      const boom = g >= 0 ? 1 - out3(g / 16) : 0;
      return (
        <FullStage shake={shakeAt(f, hit, 30)}>
          <Court cam={cam} f={f} hit={g >= 0 ? Math.exp(-g / 10) * Math.abs(Math.cos(g / 3)) : 0} />
          <World cam={cam}>
            {f >= go && f < hit + 5 && [0.05, 0.1, 0.15].map((b, i) => <Man key={b} p={dunk(t - b)} z={cam.z} opacity={0.22 - i * 0.06} />)}
            {boom > 0 && <ellipse cx={p.ball[0]} cy={p.ball[1]} rx={520 * boom + 40} ry={520 * boom + 40} fill="url(#hot)" opacity={boom} />}
            <Man p={p} z={cam.z} ball={g < 3} spin={t * 260} />
            {g >= 3 && <Basketball x={mix(p.ball[0], 0, out3(g / 9))} y={p.ball[1] + (g - 3) * 9 + (g - 3) ** 2 * 0.5} spin={t * 260 + g * 3} z={cam.z} />}
          </World>
          {f < go && <Two a="He can’t" b="float." />}
        </FullStage>
      );
    }
    case 'clock': {
      const land = at('one', 81), off = land - AIR_S * 30, cut = at('so', 104) - 3;
      if (f < cut) {
        // run-up and the whole dunk in real time
        const t = (f - off) / (AIR_S * 30), z = mix(0.82, 0.5, smooth((f - off + 24) / 26)), per = PER_T / (AIR_S * 30);
        const run = t < 0, rx = START_X + (f - off) * per, rj = dashJoints(0.2 + (f - off) / 15, 0.9), p = run ? place(rj, rx, 2000) : dunk(Math.min(1, t));
        const px = run ? rx : dunk(Math.min(1, t)).x, cam = { x: Math.min(px + 165 / z, -830), y: -395 / z, z };
        const slam = f - off - DUNK_T * AIR_S * 30, secs = clamp(t) * AIR_S;
        return (
          <FullStage shake={shakeAt(f, Math.round(off + DUNK_T * AIR_S * 30), 16)}>
            <Court cam={cam} f={f} hit={slam >= 0 ? Math.exp(-slam / 9) * Math.abs(Math.cos(slam / 3)) : 0} />
            <World cam={cam}>
              {!run && [0.12, 0.3, 0.5].filter((q) => t > q + 0.05).map((q) => <Man key={q} p={dunk(q)} z={z} opacity={0.26} />)}
              <Man p={p} z={z} ball={run || slam < 0} spin={f * 9} />
              {slam >= 0 && <Basketball x={0} y={Math.min(-57, RIM_Y + 60 + slam * 16 + slam * slam * 3.2)} spin={f * 5} z={z} />}
            </World>
            {t > 0.16 && <><Big x={500} y={1040} size={190 * (f >= land ? pop(f - land) : 1)} mono color={f >= land ? C.amber : C.white}>{secs.toFixed(2)}</Big>
            <Big x={500} y={1125} size={66}>seconds</Big></>}
          </FullStage>
        );
      }
      // the same flight, slowed right down, with where he was a moment ago
      const g = f - cut, t = mix(0.34, 0.6, g / (d - cut)), p = dunk(t), cam = { x: p.x - 60, y: p.y - 70, z: 0.86 + g * 0.0012 };
      return (
        <FullStage>
          <Court cam={cam} f={f} />
          <World cam={cam}>{[0.24, 0.16, 0.08].map((b, i) => <Man key={b} p={dunk(t - b)} z={cam.z} opacity={0.1 + i * 0.07} />)}<Man p={p} z={cam.z} ball spin={t * 260} /></World>
          <Chip>Floating?</Chip>
        </FullStage>
      );
    }
    case 'same': {
      // two people, same rise, same moment of landing
      const j1 = 8, j2 = at('stay', 94) - 16, L = 40, z = 0.5, G = 1145, cam = { x: 0, y: (G - MID) / -z, z };
      const s = f < j2 - 8 ? f - j1 : f - j2, t = s / L, air = t > 0 && t < 1;
      const pose = air ? jumpPose(t, 0) : blend(REACH, CROUCH, t <= 0 ? smooth((s + 10) / 5) * (1 - smooth((s + 4) / 4)) : smooth((t - 1) * 8) * (1 - smooth((t - 1.25) * 4)));
      const j = joints(pose), base = floorOf(joints(REACH)), y = air ? -base - lift(t) : -floorOf(j), secs = clamp(t) * AIR_S;
      return (
        <FullStage>
          <Court cam={cam} f={f} hoop={false} line={false} />
          {[[-470, 'Jordan', 1, C.ice], [390, 'You', 1.16, C.white]].map(([x, name, bulk]) => <g key={name as string}>
            <World cam={cam}><ellipse cx={x as number} cy={-20} rx={230 * (1 - 0.4 * lift(t) / RISE)} ry={34} fill="#000" opacity={0.5} /><Man p={place(j, x as number, y)} z={z} bulk={bulk as number} /></World>
            <Big x={540 + (x as number) * z} y={310} size={84}>{name}</Big>
            <Big x={540 + (x as number) * z} y={398} size={80} mono color={t >= 1 ? C.amber : C.white}>{secs.toFixed(2)}</Big>
          </g>)}
        </FullStage>
      );
    }
    case 'arc': {
      const on = at('seventy', 98), p1 = at('top', 57) * 2, second = f > p1 + 3, t = second ? clamp((f - p1 - 3) / (d - p1 - 5)) : clamp(f / p1);
      const z = 0.5, span = 1400, G = 1165, cam = { x: 0, y: (G - MID) / -z, z }, base = floorOf(joints(REACH)), X = (q: number) => -span / 2 + span * q - 60, Y = (q: number) => -base - lift(q);
      const p = place(joints(jumpPose(t, 0.7)), X(t), Y(t)), N = 21, lit = out3((f - on + 3) / 9), vy = 1 - 2 * t, lo = (1 - TOP_SHARE) / 2;
      const seen = second ? 1 : t;
      return (
        <FullStage>
          <Court cam={cam} f={f} hoop={false} line={false} />
          <World cam={cam}>
            <rect x={-1300} y={-base - RISE - 26} width={2600} height={RISE / 2 + 26} fill={C.amber} opacity={0.2 * lit} />
            <line x1={-1300} x2={1300} y1={-base - RISE / 2} y2={-base - RISE / 2} stroke={C.amber} strokeWidth={8} strokeDasharray="30 22" opacity={lit} />
            <Man p={p} z={z} opacity={mix(1, 0.75, lit)} />
            {Array.from({ length: N }, (_, i) => { const q = i / (N - 1), top = q > lo && q < 1 - lo; return q <= seen && <circle key={i} cx={X(q)} cy={Y(q)} r={top ? 17 + 7 * lit : 17} fill={top && lit > 0 ? C.amber : C.white} stroke={C.bg} strokeWidth={6} />; })}
            {f < on - 4 && <Down x={X(t)} y={Y(t)} len={330 * Math.abs(vy)} up={vy > 0} w={30} color={C.white} />}
            <Dot x={X(t)} y={Y(t)} r={26} />
          </World>
          {f < on ? <Chip>{Math.abs(vy) < 0.3 ? 'Slowest here' : vy > 0 ? 'Slowing down' : 'Speeding up'}</Chip> : <><Big x={60} y={375} size={180 * pop(f - on)} anchor="start" mono color={C.amber}>71%</Big><Big x={400} y={375} size={72} anchor="start">in the top half</Big></>}
        </FullStage>
      );
    }
    case 'tuck': {
      const cut = at('so', 141) - 2;
      if (f < cut) {
        // hips held still in frame, so the centre of mass can be seen climbing inside the body
        const kn = at('knees', 43), k = smooth((f - kn + 6) / 26), m = at('mass', 101), z = 1.02 + f * 0.0006, j = joints(blend(REACH, TUCKED, k)), c = centreOfMass(j), c0 = centreOfMass(joints(REACH));
        const cam = { x: 40, y: -1500 - 85, z }, p = place(j, c[0], -1500 + c[1]), show = out3((f - at('lifts', 72) + 4) / 9), gap = c0[1] - c[1];
        return (
          <FullStage>
            <Court cam={{ ...cam, x: f * 5 }} f={f} hoop={false} line={false} />
            <World cam={cam}>
              <Man p={p} z={z} highlight={f < at('that', 63) ? 'legs' : undefined} />
              {show > 0 && <g opacity={show}><circle cx={c0[0]} cy={-1500 + c0[1]} r={24} fill="none" stroke={C.white} strokeWidth={7} strokeDasharray="11 9" />
                <Dot x={mix(c0[0], c[0], smooth((f - m + 24) / 24))} y={-1500 + c0[1] - gap * smooth((f - m + 24) / 24)} r={27} /></g>}
            </World>
            {f < at('that', 63) ? <Chip>Knees up</Chip> : f >= m - 12 && <Chip size={92} color={C.amber}>Center of mass</Chip>}
          </FullStage>
        );
      }
      // his head against the arc of his centre of mass, and against the head of the same jump with straight legs
      const g = f - cut, t = mix(0.1, 0.87, clamp(g / (d - cut - 8))), z = 0.98, span = 900, base = floorOf(joints(REACH)), X = (q: number) => span * (q - 0.5) - 20, Y = (q: number) => -base - lift(q);
      const at1 = (q: number, tk: number) => place(joints(jumpPose(q, tk)), X(q), Y(q)), cam = { x: 0, y: Y(0.5) + 20, z }, qs = Array.from({ length: 41 }, (_, i) => 0.1 + i * 0.02).filter((q) => q <= t), p = at1(t, 1);
      return (
        <FullStage>
          <Court cam={cam} f={f} hoop={false} line={false} />
          <World cam={cam}>
            <Man p={p} z={z} />
            <path d={line(qs.map((q) => at1(q, 0).head))} fill="none" stroke={C.ice} strokeWidth={9} strokeDasharray="4 20" strokeLinecap="round" opacity={0.8} />
            <path d={line([...qs.map((q) => at1(q, 1).head), p.head])} fill="none" stroke={C.white} strokeWidth={18} strokeLinecap="round" strokeLinejoin="round" />
            <path d={line([...qs.map((q): [number, number] => [X(q), Y(q)]), [X(t), Y(t)]])} fill="none" stroke={C.amber} strokeWidth={14} strokeLinecap="round" />
            <circle cx={p.head[0]} cy={p.head[1]} r={26} fill={C.white} stroke={C.bg} strokeWidth={6} /><Dot x={X(t)} y={Y(t)} />
          </World>
          <Chip size={104}>Flatter head path</Chip>
        </FullStage>
      );
    }
    case 'study': {
      const tuckOn = at('knees', 85) - 10, two = at('two', 109), z = 0.5, G = 1165, cam = { x: 0, y: (G - MID) / -z, z }, L = 44, base = floorOf(joints(REACH));
      const second = f >= tuckOn, hold = two + 4, s = second ? f - tuckOn : f - 10;
      // the tucked jump slows to a near stop at the top while the result is read out
      const t = second ? (s < 24 ? s / L : Math.min(0.64, 24 / L + (f - tuckOn - 24) * 0.0022)) : clamp(s / L), tk = second ? 1 : 0, lit = out3((f - hold + 4) / 9);
      const j = joints(t <= 0 || t >= 1 ? REACH : blend(REACH, TUCKED, tk * tuckAt(t)) as Pose), y = -base - lift(t);
      return (
        <FullStage>
          <Court cam={cam} f={f} hoop={false} line={false} />
          {STUDY_GAIN.map((gain, i) => { const x = -620 + i * 540, won = gain > 0, p = place(j, x, y); return <g key={i} opacity={won ? 1 : 1 - 0.6 * lit}>
            <World cam={cam}>
              <Man p={p} z={z} />
              {won && lit > 0 && <line x1={p.head[0] - 170 * lit} x2={p.head[0] + 170 * lit} y1={p.head[1] - 86} y2={p.head[1] - 86} stroke={C.amber} strokeWidth={18} strokeLinecap="round" />}
            </World>
            {lit > 0 && <Big x={540 + x * z + 20} y={1070} size={76 * pop(f - hold + 4)} mono color={won ? C.amber : C.white}>{won ? `+${gain.toFixed(2)}s` : 'same'}</Big>}
          </g>; })}
          <Chip size={92}>{lit > 0 ? 'Head hang time' : second ? 'Knees tucked' : 'Knees straight'}</Chip>
        </FullStage>
      );
    }
    case 'final': {
      const hide = at('hiding', 76), t = mix(0.01, T0, smooth(f / (d - 1)) * 0.35 + 0.65 * (f / (d - 1))), p = dunk(t), cam = flyCam(t), g = 1 - out3((f - hide) / 9);
      return (
        <FullStage>
          <Court cam={cam} f={f - d} />
          <World cam={cam}><Man p={p} z={cam.z} ball spin={t * 260} />{g > 0 && <g opacity={g}><Down x={p.x} y={p.y} len={(270 + 14 * Math.sin(f / 4)) * out3((f - 4) / 10) * mix(0.4, 1, g)} w={34} /><Dot x={p.x} y={p.y} r={26} /></g>}</World>
          {f < hide && f > 6 && <Two a="Gravity:" b="still on" color={C.amber} />}
        </FullStage>
      );
    }
  }
};
