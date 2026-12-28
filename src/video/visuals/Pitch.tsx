import React from 'react';
import { C } from './parts';
import { project, sphereLines, type P3 } from './wire';
import { Athlete } from './Athlete';
import { bodySurfaces, bodyFloor } from './body';
import { Elbow } from './Elbow';
import { pitchJoints, pitchTime, ballAt, readout, HOOK, REPS, LAYBACK_T, WHIP_CUT, FINAL_CUT, type PitchShot } from './pitcher';
import type { Kit } from './figure';
import { theme } from '../theme';
import type { VisualProps } from './index';

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const out3 = (v: number) => 1 - (1 - clamp(v)) ** 3;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** Full-frame (1080x1920) stage for shots that fill the phone screen. Dark bands keep the headline and captions readable. */
export const FullStage: React.FC<{ children: React.ReactNode; shake?: number }> = ({ children, shake = 0 }) => (
  <div style={{ position: 'absolute', inset: 0, overflow: 'hidden' }}>
    <div style={{ position: 'absolute', inset: 0, background: 'radial-gradient(ellipse 85% 45% at 50% 42%, rgba(56,189,248,0.13), rgba(5,7,11,0) 70%)' }} />
    <svg width={1080} height={1920} viewBox="0 0 1080 1920" style={{ position: 'absolute', inset: 0, transform: `translate(${shake}px, ${-shake * 0.6}px)` }} aria-hidden>
      <defs>
        <radialGradient id="hot"><stop offset="0" stopColor="#FDE68A" stopOpacity="0.95" /><stop offset="0.3" stopColor={C.amber} stopOpacity="0.7" /><stop offset="1" stopColor={C.amber} stopOpacity="0" /></radialGradient>
      </defs>
      {children}
    </svg>
    <div style={{ position: 'absolute', left: 0, right: 0, top: 1130, height: 790, background: 'linear-gradient(rgba(5,7,11,0), rgba(5,7,11,0.8) 13%, rgba(5,7,11,0.8) 33%, rgba(5,7,11,0.35) 48%, rgba(5,7,11,0.7))' }} />
  </div>
);

export const Big: React.FC<{ x: number; y: number; size: number; color?: string; anchor?: 'start' | 'middle' | 'end'; mono?: boolean; opacity?: number; children: React.ReactNode }> =
  ({ x, y, size, color = C.white, anchor = 'middle', mono, opacity = 1, children }) => (
    <text x={x} y={y} fontSize={size} fill={color} textAnchor={anchor} opacity={opacity} fontFamily={mono ? theme.font.mono : theme.font.sans}
      fontWeight={mono ? 500 : 800} letterSpacing={mono ? 0 : '-0.02em'} stroke={C.bg} strokeWidth={14} paintOrder="stroke" strokeLinejoin="round">{children}</text>
  );

/** Baseball: wire sphere plus the two curved seams. */
export const Ball: React.FC<{ x: number; y: number; r: number; spin: number; stroke?: number; lat?: number }> = ({ x, y, r, spin, stroke = 2, lat = 7 }) => {
  const path = (pts: P3[]) => {
    const runs: string[] = []; let cur: string[] = [];
    for (const p of pts) {
      const z = -p[0] * Math.sin(spin) + p[2] * Math.cos(spin);
      if (z > -r * 0.04) { const [a, b] = project(p, spin, 0.35, r * 8); cur.push(`${a.toFixed(1)} ${b.toFixed(1)}`); } else if (cur.length) { runs.push('M' + cur.join('L')); cur = []; }
    }
    if (cur.length > 1) runs.push('M' + cur.join('L'));
    return runs.join('');
  };
  const seam: P3[] = Array.from({ length: 161 }, (_, i) => {
    const t = (i / 160) * Math.PI * 2, b = 0.3; // standard baseball seam curve on a unit sphere
    const p = [Math.cos(t) * (1 - b) + b * Math.cos(3 * t), Math.sin(t) * (1 - b) - b * Math.sin(3 * t), 2 * Math.sqrt(b * (1 - b)) * Math.sin(2 * t)];
    const l = Math.hypot(...p) / r; return p.map((v) => v / l) as P3;
  });
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle r={r} fill="#0B1220" stroke={C.ice} strokeWidth={stroke * 1.6} />
      <path d={sphereLines(r, lat, lat + 1).map(path).join('')} fill="none" stroke={C.ice} strokeWidth={stroke * 0.7} opacity={0.4} />
      <path d={path(seam)} fill="none" stroke={C.amber} strokeWidth={stroke * 2.6} strokeLinecap="round" />
    </g>
  );
};

/** The 106 wall: a glowing line the ball never reaches. */
const Wall: React.FC<{ y: number; hit?: number }> = ({ y, hit = 0 }) => (
  <g>
    <rect x={0} y={y - 26} width={1080} height={52} fill={C.amber} opacity={0.1 + 0.25 * hit} />
    <line x1={0} x2={1080} y1={y} y2={y} stroke={C.amber} strokeWidth={8} />
    <Big x={880} y={y - 34} size={84} color={C.amber} anchor="end" mono>106 MPH</Big>
  </g>
);

/** Orange: amber wire sphere with a stem dimple. */
export const Orange: React.FC<{ x: number; y: number; r: number; spin: number; stroke?: number }> = ({ x, y, r, spin, stroke = 2 }) => (
  <g transform={`translate(${x} ${y})`}>
    <circle r={r} fill="#2A1703" stroke="#FB923C" strokeWidth={stroke * 1.8} />
    {sphereLines(r, 5, 7).map((l, i) => <path key={i} d={l.map((p, k) => { const [a, b] = project(p, spin, 0.5 + spin * 0.3, r * 8); return `${k ? 'L' : 'M'}${a.toFixed(1)} ${b.toFixed(1)}`; }).join('')} fill="none" stroke="#FB923C" strokeWidth={stroke * 0.7} opacity={0.4} />)}
    <path d={`M${-r * 0.12} ${-r * 0.86} Q${r * 0.25} ${-r * 1.35} ${r * 0.62} ${-r * 1.2} Q${r * 0.4} ${-r * 0.85} ${-r * 0.12} ${-r * 0.86}Z`} fill="#14532D" stroke="#4ADE80" strokeWidth={stroke * 1.2} />
  </g>
);

/** American football seen side-on: `len` tip to tip, pointing along `angle` (0 = right), turning about its long axis by `spin`. */
export const Football: React.FC<{ x: number; y: number; len: number; angle?: number; spin: number; stroke?: number }> = ({ x, y, len, angle = 0, spin, stroke = 2 }) => {
  const a = len / 2, b = len * 0.3, f = (u: number) => b * (1 - u * u) ** 0.8;
  const us = Array.from({ length: 33 }, (_, i) => -1 + i / 16);
  const line = (th: number, u0 = -1, u1 = 1) => us.filter((u) => u >= u0 - 1e-9 && u <= u1 + 1e-9).map((u, i) => `${i ? 'L' : 'M'}${(u * a).toFixed(1)} ${(f(u) * Math.sin(th)).toFixed(1)}`).join('');
  const seen = (th: number) => Math.cos(th) > 0.05;
  const lace = spin % (Math.PI * 2);
  return (
    <g transform={`translate(${x} ${y}) rotate(${angle})`} fill="none" strokeLinecap="round" strokeLinejoin="round">
      <path d={`${us.map((u, i) => `${i ? 'L' : 'M'}${u * a} ${f(u)}`).join('')}${[...us].reverse().map((u) => `L${u * a} ${-f(u)}`).join('')}Z`} fill="#1A1206" stroke={C.amber} strokeWidth={stroke * 1.8} />
      {Array.from({ length: 10 }, (_, i) => lace + (i * Math.PI) / 5).filter(seen).map((th, i) => <path key={i} d={line(th)} stroke={C.amber} strokeWidth={stroke * 0.7} opacity={0.4} />)}
      {[-0.35, 0, 0.35].map((u) => <path key={u} d={`M${u * a} ${-f(u)} Q${u * a + f(u) * 0.22} 0 ${u * a} ${f(u)}`} stroke={C.amber} strokeWidth={stroke * 0.7} opacity={0.4} />)}
      {[-0.62, 0.62].map((u) => <path key={u} d={`M${u * a} ${-f(u)} Q${u * a + f(u) * 0.22} 0 ${u * a} ${f(u)}`} stroke={C.white} strokeWidth={stroke * 2.4} opacity={0.85} />)}
      {seen(lace) && <g stroke={C.white} strokeWidth={stroke * 1.8}>
        <path d={line(lace, -0.32, 0.32)} />
        {[-0.28, -0.14, 0, 0.14, 0.28].map((u) => <path key={u} d={`M${u * a} ${f(u) * Math.sin(lace - 0.24)} L${u * a} ${f(u) * Math.sin(lace + 0.24)}`} />)}
      </g>}
    </g>
  );
};

/** Camera on the pitcher: `target` (world point) lands on `at` (screen), everything scaled by `zoom`. */
export const Thrower: React.FC<{ t: number; yaw: number; pitch: number; zoom: number; target: P3; at: [number, number]; heat?: number; mound?: boolean; ball?: boolean; kind?: 'baseball' | 'football' | 'orange'; kit?: Kit; /** energy travelling hips (0), shoulders (1), elbow (2), hand (3) */ chain?: number }> =
  ({ t, yaw, pitch, zoom, target, at, heat = 0, mound, ball = true, kind = 'baseball', kit = 'none', chain }) => {
    const j = pitchJoints(t);
    const floor = bodyFloor(bodySurfaces(j, kit));
    const P = (p: P3) => project([p[0], p[1] - floor, p[2]], yaw, pitch);
    const c = P(target), el = P(j.elbowL);
    const line = (pts: P3[]) => pts.map((p) => project(p, yaw, pitch).map((v) => v.toFixed(1)).join(',')).join(' ');
    const ring = (r: number, y: number): P3[] => Array.from({ length: 49 }, (_, i) => [r * Math.cos((i / 48) * 2 * Math.PI) - 60, y, r * 0.8 * Math.sin((i / 48) * 2 * Math.PI)]);
    const b = ballAt(t), bp = P(b), trail = t > 0 ? P(ballAt(Math.max(0, t - 0.05))) : null;
    return (
      <g transform={`translate(${at[0] - c[0] * zoom} ${at[1] - c[1] * zoom}) scale(${zoom})`}>
        {mound && [[260, 0], [420, 22], [600, 50], [800, 84]].map(([r, y]) => <polyline key={r} points={line(ring(r, y))} fill="none" stroke={C.ice} strokeWidth={2.5 / zoom} opacity={0.4} />)}
        {mound && <polyline points={line([[-190, -4, -90], [-150, -4, -90], [-150, -4, 90], [-190, -4, 90], [-190, -4, -90]])} fill="none" stroke={C.bone} strokeWidth={4 / zoom} />}
        <Athlete pose="stand" joints={j} yaw={yaw} pitch={pitch} cx={0} groundY={0} strokeScale={2 / zoom} bright kit={kit} />
        {heat > 0 && <circle cx={el[0]} cy={el[1]} r={mix(40, 105, heat)} fill="url(#hot)" opacity={heat} />}
        {chain !== undefined && (() => {
          const pts = [j.hipL, j.shoulderL, j.elbowL, j.wristL].map((q) => P(q)), k = Math.max(0, Math.min(3, chain)), i = Math.min(2, Math.floor(k)), u = k - i;
          const tip = [mix(pts[i][0], pts[i + 1][0], u), mix(pts[i][1], pts[i + 1][1], u)];
          return <g>
            <polyline points={[...pts.slice(0, i + 1), tip].map((q) => `${q[0]},${q[1]}`).join(' ')} fill="none" stroke={C.amber} strokeWidth={13} strokeLinecap="round" strokeLinejoin="round" />
            {pts.map((q, n) => n <= k + 0.01 && <circle key={n} cx={q[0]} cy={q[1]} r={16} fill={C.bg} stroke={C.amber} strokeWidth={7} />)}
            <circle cx={tip[0]} cy={tip[1]} r={mix(70, 125, k / 3)} fill="url(#hot)" opacity={0.75} />
          </g>;
        })()}
        {trail && bp[0] - trail[0] > 5 && <line x1={trail[0]} y1={trail[1]} x2={bp[0]} y2={bp[1]} stroke={C.amber} strokeWidth={kind === 'football' ? 44 : 20} opacity={0.55} strokeLinecap="round" />}
        {ball && kind === 'football' && <Football x={bp[0]} y={bp[1]} len={148} angle={-18} spin={t * 40} stroke={2 / zoom} />}
        {ball && kind === 'orange' && <Orange x={bp[0]} y={bp[1]} r={26} spin={t * 20} stroke={2.4 / zoom} />}
        {ball && kind === 'baseball' && <Ball x={bp[0]} y={bp[1]} r={19} spin={t * 40} stroke={2 / zoom} lat={3} />}
      </g>
    );
  };

export const shakeAt = (f: number, hit: number, amp = 22) => (f >= hit && f < hit + 9 ? (f % 2 ? 1 : -1) * amp * (1 - (f - hit) / 9) : 0);

/** The ball driving up at the 106 line and stopping dead just short of it. */
const Slam: React.FC<{ f: number; hit: number; wallY: number; r: number; value: number; name?: string; showGap?: boolean; rest: number; /** frame of a second try at the line */ retry?: number }> = ({ f, hit, wallY, r, value, name, showGap, rest, retry }) => {
  const k = clamp(f / hit), stopY = wallY + 34 + r;
  // second try: the ball drops back, charges, and is stopped again
  const back = retry && f > retry - 20 && f < retry ? 190 * Math.sin(Math.PI * clamp((f - retry + 20) / 20) ** 0.7) : 0;
  const y = back + (f < hit ? mix(1420, stopY, k ** 1.4) : stopY + 10 * Math.sin((f - hit) / 5) * Math.exp(-(f - hit) / 9) + Math.min(26, (f - hit) * 0.22));
  const glow = f >= hit ? Math.max(Math.exp(-(f - hit) / 14), retry && f >= retry ? Math.exp(-(f - retry) / 14) : 0) : 0;
  const push = 1 + 0.0009 * Math.max(0, f - hit);
  const gap = showGap ? out3((f - hit - 6) / 10) : 0;
  return (
    <g transform={`translate(540 ${wallY}) scale(${push}) translate(-540 ${-wallY})`}>
      {f < hit && [-0.6, -0.2, 0.2, 0.6].map((o) => <line key={o} x1={540 + o * r} x2={540 + o * r} y1={y + r * 0.9} y2={y + r * 0.9 + 700 * k} stroke={C.ice} strokeWidth={6} opacity={0.35} />)}
      <Ball x={540} y={y} r={r} spin={0.4 + Math.min(f, hit) * 0.25 + Math.max(0, f - hit) * 0.012} stroke={3.4} />
      <Wall y={wallY} hit={glow} />
      <Big x={540} y={y + 50} size={rest} mono color={f >= hit ? C.white : C.ice}>{readout(f, hit, value).toFixed(1)}</Big>
      {name && <Big x={540} y={y + 140} size={54} color={C.ice} opacity={out3((f - 4) / 8)}>{name}</Big>}
      {gap > 0 && (
        <g opacity={gap}>
          <line x1={150} x2={150} y1={wallY + 6} y2={wallY + 90} stroke={C.white} strokeWidth={7} />
          <line x1={120} x2={180} y1={wallY + 90} y2={wallY + 90} stroke={C.white} strokeWidth={7} />
          <Big x={60} y={wallY - 34} size={64} anchor="start" mono>0.5 short</Big>
        </g>
      )}
    </g>
  );
};

/** Baseball pitch, filmed in full-frame shots. `value` = the pitch speed the radar stops at, `name` = who threw it. */
export const Pitch: React.FC<VisualProps & { shot: PitchShot; value: number; name?: string }> = ({ localFrame: f, duration: d, shot, value, name }) => {
  const t = pitchTime(shot, f, d);
  const j = pitchJoints(t), floor = bodyFloor(bodySurfaces(j));
  void floor;
  switch (shot) {
    case 'hook': {
      if (f < HOOK.cut) return (
        <FullStage>
          <Thrower t={t} yaw={-0.45} pitch={0.05} zoom={1.72 + f * 0.012} target={j.shoulderL} at={[640, 1010]} heat={0.55 * clamp(1 - f / 10)} />
          <Big x={60} y={330} size={104} anchor="start">Never 106.</Big>
          <Big x={60} y={450} size={110} anchor="start" mono color={C.amber}>{readout(f, HOOK.slam, value).toFixed(1)}</Big>
        </FullStage>
      );
      return (
        <FullStage shake={shakeAt(f, HOOK.slam) + shakeAt(f, HOOK.retry)}>
          <Slam f={f} hit={HOOK.slam} wallY={520} r={330} value={value} rest={190} retry={HOOK.retry} />
          <Big x={60} y={330} size={104} anchor="start">Never 106.</Big>
        </FullStage>
      );
    }
    case 'near': {
      const cut = Math.round(d * 0.45);
      if (f < cut) return (
        <FullStage>
          <Thrower t={t} yaw={-0.35 + f * 0.002} pitch={0.1} zoom={1.22 + f * 0.003} target={[60, floor - 480, 0]} at={[490, 860]} mound />
          {name && <Big x={60} y={330} size={84} anchor="start" opacity={out3(f / 7)}>{name}</Big>}
        </FullStage>
      );
      return <FullStage shake={shakeAt(f - cut, 22) * 0.6}><Slam f={f - cut} hit={22} wallY={440} r={300} value={value} rest={170} showGap /></FullStage>;
    }
    case 'rewind': {
      const k = out3(f / (d * 0.6));
      const target: P3 = [mix(0, j.elbowL[0], k), mix(floor - 480, j.elbowL[1], k), mix(0, j.elbowL[2], k)];
      return (
        <FullStage>
          <Thrower t={t} yaw={mix(-0.35, -0.75, k)} pitch={0.08} zoom={mix(1.15, 2.7, k) + f * 0.002} target={target} at={[500, 800]} heat={k * (0.75 + 0.25 * Math.sin(f / 4))} mound />
          <circle cx={500} cy={800} r={mix(420, 190, k)} fill="none" stroke={C.amber} strokeWidth={6} strokeDasharray="26 16" opacity={k} transform={`rotate(${f} 500 800)`} />
        </FullStage>
      );
    }
    case 'whip': {
      const cut = Math.round(d * WHIP_CUT);
      if (f >= cut) return <Elbow localFrame={f - cut} duration={d - cut} shot="bend" />;
      const strain = clamp((f - d * 0.25) / (d * 0.2));
      const jit = strain * 3 * Math.sin(f * 2.1);
      return (
        <FullStage>
          <Thrower t={Math.min(t, LAYBACK_T)} yaw={-0.55 - f * 0.0025} pitch={0.06} zoom={2.1 + f * 0.006} target={[j.elbowL[0] - 20, j.elbowL[1], j.elbowL[2]]} at={[560 + jit, 800]} heat={0.35 + 0.65 * strain} />
        </FullStage>
      );
    }
    case 'faster': {
      const rep = Math.min(REPS - 1, Math.floor((f / d) * REPS)), local = f - (rep * d) / REPS;
      const cams = [[-0.35, 1.3], [-0.75, 1.5], [-0.5, 1.8]] as const;
      const heat = [0.35, 0.65, 1][rep] * clamp(1 - Math.abs(t - LAYBACK_T) / 0.28);
      return (
        <FullStage shake={rep === 2 ? 5 * Math.sin(f * 2.3) * clamp(1 - local / 16) : 0}>
          <Thrower t={t} yaw={cams[rep][0]} pitch={0.06} zoom={cams[rep][1] + local * 0.004} target={[j.neck[0] + 20, j.neck[1] + 40, 60]} at={[560, 930]} heat={Math.max(heat, rep * 0.25)} />
        </FullStage>
      );
    }
    case 'final': {
      const cut = Math.round(d * FINAL_CUT);
      if (f >= cut) return <Elbow localFrame={f - cut} duration={d - cut} shot="bend" />;
      const k = out3((f - 14) / 16);
      const target: P3 = [mix(0, j.elbowL[0], k), mix(floor - 480, j.elbowL[1], k), mix(0, j.elbowL[2], k)];
      return (
        <FullStage>
          <Thrower t={t} yaw={mix(-0.35, -0.7, k)} pitch={0.07} zoom={mix(1.2, 2.3, k) + f * 0.0035} target={target} at={[540, 800]} heat={k * (0.8 + 0.2 * Math.sin(f / 5))} mound />
        </FullStage>
      );
    }
  }
};
