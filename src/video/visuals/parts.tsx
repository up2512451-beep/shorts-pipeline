import React from 'react';
import { theme } from '../theme';
import { pathOf, type P3 } from './wire';

export const W = 1080, H = 1040, CX = 540, CY = 500;
export const C = theme.color;

/** A 3D polyline drawn in perspective; `progress` reveals it from start to end. */
export const Wire: React.FC<{ pts: P3[]; yaw: number; pitch: number; cx?: number; cy?: number; color: string; width?: number; opacity?: number; progress?: number }> =
  ({ pts, yaw, pitch, cx = CX, cy = CY, color, width = 2, opacity = 1, progress = 1 }) => (
    <path d={pathOf(pts, yaw, pitch, cx, cy)} fill="none" stroke={color} strokeWidth={width} opacity={opacity}
      pathLength={1} strokeDasharray="1 1" strokeDashoffset={1 - progress} strokeLinejoin="round" strokeLinecap="round" />
  );

export const Arrow: React.FC<{ x1: number; y1: number; x2: number; y2: number; color: string; width?: number }> = ({ x1, y1, x2, y2, color, width = 4 }) => {
  const a = Math.atan2(y2 - y1, x2 - x1), h = 22;
  const p = (da: number) => `${x2 - h * Math.cos(a + da)},${y2 - h * Math.sin(a + da)}`;
  return (
    <g>
      <line x1={x1} y1={y1} x2={x2 - 10 * Math.cos(a)} y2={y2 - 10 * Math.sin(a)} stroke={color} strokeWidth={width} strokeLinecap="round" />
      <polygon points={`${x2},${y2} ${p(0.45)} ${p(-0.45)}`} fill={color} />
    </g>
  );
};

export const Label: React.FC<{ x: number; y: number; color?: string; anchor?: 'start' | 'middle' | 'end'; size?: number; opacity?: number; children: React.ReactNode }> =
  ({ x, y, color = C.ice, anchor = 'start', size = 30, opacity = 1, children }) => (
    <text x={x} y={y} fill={color} fontFamily={theme.font.mono} fontSize={size} textAnchor={anchor} opacity={opacity}>{children}</text>
  );

export const Stage: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ position: 'absolute', inset: 0 }} aria-hidden>{children}</svg>
);

/** Slow turntable rotation: at most ~12° a second. */
export const spin = (frame: number, base = -0.5) => base + frame * 0.007;
