/** Dev tool: draws every pose on one sheet to check the body model. Usage: npx tsx tools/body-sheet.tsx out.svg */
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { writeFileSync } from 'node:fs';
import { Athlete } from '../src/video/visuals/Athlete';
const out = process.argv[2];
const cells: [string, number, string, string?][] = [['stand', -0.75, 'none'], ['stand', -1.57, 'none'], ['sprint', -0.3, 'none'], ['drive', -0.4, 'none'], ['tackle', -0.5, 'football'], ['stance', -0.6, 'football'], ['jump', -0.75, 'none'], ['stand', -0.55, 'none', 'head']];
const W = 420, H = 560;
const svg = renderToStaticMarkup(
  <svg xmlns="http://www.w3.org/2000/svg" width={W * 4} height={H * 2} style={{ background: '#05070B' }}>
    <rect width="100%" height="100%" fill="#05070B" />
    {cells.map(([pose, yaw, kit, hl], i) => (
      <g key={i} transform={`translate(${(i % 4) * W} ${Math.floor(i / 4) * H})`}>
        <Athlete pose={pose as never} yaw={yaw} pitch={0.12} cx={W / 2} groundY={H - 40} scale={0.5} kit={kit as never} highlight={hl as never} />
        <text x={12} y={26} fill="#64748B" fontSize={20} fontFamily="monospace">{pose} {kit !== 'none' ? kit : ''}</text>
      </g>
    ))}
  </svg>);
writeFileSync(out, svg);
