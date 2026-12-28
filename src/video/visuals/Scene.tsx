import React from 'react';
import { Stage, Label, C, CX } from './parts';
import { type P3 } from './wire';
import { Athlete } from './Athlete';
import { poseJoints, partAnchor, type PoseName, type Part, type Kit } from './figure';
import { settingLines, shotPlan, cameraState, toPx, jumpLift, PER_UNIT, DEFAULT_SHOTS, PX_PER_M, type Setting, type Camera, type Unit, type LineKind } from './scene';
import { theme } from '../theme';
import type { VisualProps } from './index';

const FOCAL = 1400, CY = 500;
/** Ruler beside a jumping athlete, at the athlete's depth for the wide camera (yaw -0.6): z = x * tan(yaw). */
const RISE_Z = -330 * Math.tan(-0.6);
/** Same rotation + perspective as wire.project, but drops points at or behind the camera plane. */
function proj([x, y, z]: P3, yaw: number, pitch: number): [number, number] | null {
  const x1 = x * Math.cos(yaw) + z * Math.sin(yaw);
  const z1 = -x * Math.sin(yaw) + z * Math.cos(yaw);
  const y2 = y * Math.cos(pitch) - z1 * Math.sin(pitch);
  const z2 = y * Math.sin(pitch) + z1 * Math.cos(pitch);
  if (FOCAL - z2 < 250) return null;
  const s = FOCAL / (FOCAL - z2);
  return [x1 * s, y2 * s];
}

const STYLE: Record<LineKind, { color: string; width: number; opacity: number }> = {
  lane: { color: C.ice, width: 2, opacity: 0.35 }, tick: { color: C.ice, width: 2, opacity: 0.3 },
  yard: { color: C.ice, width: 2.5, opacity: 0.4 }, hash: { color: C.ice, width: 2, opacity: 0.3 },
  bar: { color: C.bone, width: 4, opacity: 0.95 }, standard: { color: C.ice, width: 3, opacity: 0.7 },
  mat: { color: C.ice, width: 2, opacity: 0.35 }, plate: { color: C.ice, width: 2.5, opacity: 0.6 },
  platform: { color: C.ice, width: 2, opacity: 0.3 }, rack: { color: C.ice, width: 3, opacity: 0.55 }, context: { color: C.quiet, width: 2, opacity: 0.3 },
};

/**
 * A wireframe athlete in a wireframe place, filmed like broadcast sport: the beat is cut into 1.5-3 s shots
 * (tracking beside the runner, top-down with a distance line, close-up, X-ray push into the highlighted part).
 * Props: a ruler beside the athlete, a second athlete side by side, a distance bracket, a "model estimate" card.
 */
export const Scene: React.FC<VisualProps & {
  setting: Setting; pose: PoseName; kit?: Kit; highlight?: Part; shots?: Camera[];
  ruler?: { value: number; unit: Unit }; rise?: { value: number; unit: Unit }; distance?: { value: number; unit: Unit }; compare?: { pose: PoseName; label: string };
  estimate?: string; label: string;
}> = ({ localFrame, duration, setting, pose, kit, highlight, shots, ruler, rise, distance, compare, estimate, label }) => {
  const plan = shotPlan(shots ?? DEFAULT_SHOTS[setting], duration, theme.fps);
  const shot = plan.find((s) => localFrame < s.to) ?? plan[plan.length - 1];
  const raw = cameraState(shot.camera, Math.max(0, localFrame - shot.from), shot.to - shot.from);
  // nothing highlighted, or a jump (the whole rise must stay in frame): a close-up becomes a medium shot (no dimming)
  const cam = raw.focus && (!highlight || rise) ? { ...raw, zoom: Math.min(raw.zoom, 1.15), ghost: 0, focus: false } : raw;
  const { yaw, pitch } = cam;
  // rise: the athlete jumps on a loop (feet up to rise), dipping between jumps; zoomed out so the whole jump fits
  const riseM = rise ? rise.value * PER_UNIT[rise.unit] : 0;
  const lift = rise ? jumpLift(localFrame, riseM, theme.fps) : 0;
  const livePose: PoseName = rise ? (lift > 0 ? 'jump' : 'dip') : pose;
  const scale = compare ? 0.48 : 0.55, groundY = cam.pitch > 1 ? 620 : 860;
  const mainX = compare ? CX - 210 : CX, otherX = CX + 230;
  const scr = (p: P3, cx = CX) => { const q = proj([p[0] * scale, p[1] * scale, p[2] * scale], yaw, pitch); return q && ([cx + q[0], groundY + q[1]] as [number, number]); };
  const poly = (pts: P3[], cx = CX) => {
    const runs: string[] = []; let cur: string[] = [];
    for (const p of pts) { const s = scr(p, cx); if (s) cur.push(`${s[0].toFixed(1)},${s[1].toFixed(1)}`); else if (cur.length) { runs.push(cur.join(' ')); cur = []; } }
    if (cur.length) runs.push(cur.join(' '));
    return runs.filter((r) => r.includes(' '));
  };
  // camera target: the highlighted part (close-up / X-ray) or the athlete's chest
  const j = poseJoints(pose);
  const xs = Object.values(j).map((p) => p[0]), mid = (Math.min(...xs) + Math.max(...xs)) / 2;
  const riseH = riseM * PX_PER_M;
  const anchor: P3 = highlight && cam.focus
    ? (() => { const a = partAnchor(poseJoints(livePose), highlight); return [a[0], a[1] - lift, a[2]] as P3; })()
    : rise ? [mid, -(1100 + riseH) / 2, 0] : [mid, -470, 0];
  const t = scr([anchor[0] - mid, anchor[1], anchor[2]], mainX) ?? [mainX, groundY - 300];
  const zoom = cam.zoom;
  const tx = CX - t[0] * zoom, ty = (cam.focus ? CY : CY + 40) - t[1] * zoom;
  const env = settingLines(setting, cam.travel);
  const liftDy = (() => { if (!lift) return 0; const a = scr([0, 0, 0], mainX), b = scr([0, -lift, 0], mainX); return a && b ? b[1] - a[1] : 0; })();
  const ghost = cam.ghost > 0.3;
  const glow = 0.75 + 0.25 * Math.sin(localFrame / 6);
  const lbl = Math.min(1, (localFrame - shot.from) / 6);
  return (
    <Stage>
      <g transform={`translate(${tx} ${ty}) scale(${zoom})`}>
        {env.map((l, i) => poly(l.pts).map((pts, k) => (
          <polyline key={`${i}-${k}`} points={pts} fill="none" stroke={STYLE[l.kind].color} strokeWidth={STYLE[l.kind].width / zoom}
            opacity={STYLE[l.kind].opacity} strokeLinecap="round" strokeLinejoin="round" />
        )))}
        {distance && (shot.camera === 'topdown' || shot.camera === 'track') && (() => {
          const z = 700, half = 900, a = scr([-half, 0, z]), b = scr([half, 0, z]);
          if (!a || !b) return null;
          const n = [-(b[1] - a[1]), b[0] - a[0]], nl = Math.hypot(n[0], n[1]) || 1, cap = 26 / zoom;
          const cx = (a[0] + b[0]) / 2, cy = (a[1] + b[1]) / 2;
          return (
            <g>
              <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={C.amber} strokeWidth={4 / zoom} />
              {[a, b].map((p, i) => <line key={i} x1={p[0] - (n[0] / nl) * cap} y1={p[1] - (n[1] / nl) * cap} x2={p[0] + (n[0] / nl) * cap} y2={p[1] + (n[1] / nl) * cap} stroke={C.amber} strokeWidth={4 / zoom} />)}
              <text x={cx} y={cy - 22 / zoom} fill={C.amber} fontFamily={theme.font.mono} fontSize={52 / zoom} textAnchor="middle">{`${distance.value} ${distance.unit.toUpperCase()}`}</text>
            </g>
          );
        })()}
        {ruler && (() => {
          const h = toPx(ruler.value, ruler.unit), x = rise ? -330 : -560, z = rise ? RISE_Z : 260;
          const step = ruler.unit === 'ft' || ruler.unit === 'in' ? toPx(1, 'ft') : PX_PER_M / 2;
          const base = scr([x, 0, z], mainX), top = scr([x, -h, z], mainX);
          if (!base || !top) return null;
          const ticks = Array.from({ length: Math.floor(h / step) + 1 }, (_, i) => scr([x, -i * step, z], mainX)).filter(Boolean) as [number, number][];
          return (
            <g>
              <line x1={base[0]} y1={base[1]} x2={top[0]} y2={top[1]} stroke={C.amber} strokeWidth={5 / zoom} />
              {ticks.map((p, i) => <line key={i} x1={p[0]} y1={p[1]} x2={p[0] + 22 / zoom} y2={p[1]} stroke={C.amber} strokeWidth={3 / zoom} />)}
              <line x1={top[0] - 30 / zoom} y1={top[1]} x2={top[0] + 30 / zoom} y2={top[1]} stroke={C.amber} strokeWidth={5 / zoom} />
              <text x={top[0]} y={top[1] - 20 / zoom} fill={C.amber} fontFamily={theme.font.mono} fontSize={48 / zoom} textAnchor="middle">{`${ruler.value} ${ruler.unit.toUpperCase()}`}</text>
            </g>
          );
        })()}
        {compare && <Athlete pose={compare.pose} yaw={yaw} pitch={pitch} cx={otherX} groundY={groundY} scale={scale} kit={kit} opacity={0.75} strokeScale={1 / zoom} />}
        {rise && (() => {
          const g0 = scr([0, 0, 0], mainX), r = 150 * (1 - 0.5 * lift / Math.max(1, riseH));
          return g0 ? <ellipse cx={g0[0]} cy={g0[1]} rx={r * scale * 1.4} ry={r * scale * 0.35} fill={C.ice} opacity={0.18 * (1 - 0.6 * lift / Math.max(1, riseH))} /> : null;
        })()}
        {rise && (() => {
          const x = -330, z = RISE_Z, p = scr([x, -riseH, z], mainX);
          if (!p) return null;
          return (
            <g>
              <line x1={p[0] - 40 / zoom} y1={p[1]} x2={p[0] + 40 / zoom} y2={p[1]} stroke={C.ice} strokeWidth={5 / zoom} />
              <text x={p[0] - 52 / zoom} y={p[1] + 14 / zoom} fill={C.ice} fontFamily={theme.font.mono} fontSize={40 / zoom} textAnchor="end">{`${rise.value} ${rise.unit.toUpperCase()}`}</text>
            </g>
          );
        })()}
        <Athlete pose={livePose} yaw={yaw} pitch={pitch} cx={mainX} scale={scale} groundY={groundY + liftDy} highlight={highlight} glow={glow} kit={kit}
          ghost={ghost} strokeScale={1 / zoom} />
        {highlight && cam.focus && (
          <circle cx={t[0]} cy={t[1]} r={(110 + 8 * Math.sin(localFrame / 6)) / zoom} fill="none" stroke={C.amber} strokeWidth={4 / zoom} strokeDasharray={`${14 / zoom} ${10 / zoom}`} opacity={lbl} />
        )}
      </g>
      {compare && !cam.focus && cam.pitch < 1 && (
        <g>
          <Label x={mainX} y={300} anchor="middle" color={C.ice} size={40}>{label.toUpperCase()}</Label>
          <Label x={otherX} y={300} anchor="middle" color={C.quiet} size={40}>{compare.label.toUpperCase()}</Label>
        </g>
      )}
      {!compare && <Label x={1040} y={140} anchor="end" color={highlight && cam.focus ? C.amber : C.quiet} size={48} opacity={lbl}>{label.toUpperCase()}</Label>}
      {estimate && (
        <g>
          <rect x={40} y={40} width={560} height={130} rx={14} fill={C.bg} stroke={C.grid} strokeWidth={3} opacity={0.92} />
          <Label x={70} y={88} color={C.quiet} size={30}>MODEL ESTIMATE</Label>
          <Label x={70} y={145} color={C.amber} size={48}>{estimate.toUpperCase()}</Label>
        </g>
      )}
    </Stage>
  );
};
