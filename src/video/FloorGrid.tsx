import React from 'react';
import { theme } from './theme';

/** Static perspective floor grid, drawn once per frame as SVG (cheap). */
export const FloorGrid: React.FC = () => {
  const { width: W, height: H } = theme;
  const horizon = 1380, vp = { x: W / 2, y: 1180 };
  const rays = Array.from({ length: 21 }, (_, i) => -1600 + i * 214);
  const rows = [1392, 1420, 1462, 1524, 1616, 1760, 1920];
  return (
    <svg width={W} height={H} style={{ position: 'absolute', inset: 0 }} aria-hidden>
      <defs><clipPath id="floor"><rect x={0} y={horizon} width={W} height={H - horizon} /></clipPath></defs>
      <g clipPath="url(#floor)" stroke={theme.color.grid} strokeWidth={1.5}>
        {rays.map((x) => <line key={x} x1={x + W / 2} y1={H} x2={vp.x} y2={vp.y} />)}
        {rows.map((y) => <line key={y} x1={0} y1={y} x2={W} y2={y} />)}
      </g>
    </svg>
  );
};
