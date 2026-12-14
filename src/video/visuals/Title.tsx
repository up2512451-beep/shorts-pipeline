import React from 'react';
import { theme } from '../theme';
import { Stage, Wire, C, spin } from './parts';
import { sphereLines, buildIn } from './wire';
import type { VisualProps } from './index';

/** Hook beat: the question, big, over a slowly turning wire globe. */
export const Title: React.FC<VisualProps> = ({ localFrame, line = '' }) => {
  const parts = line.split(/(\*[^*]+\*)/g).filter(Boolean);
  const p = buildIn(localFrame, 0, 18);
  return (
    <>
      <Stage>
        {sphereLines(300, 7, 10).map((pts, i) => (
          <Wire key={i} pts={pts} yaw={spin(localFrame)} pitch={0.35} cy={460} color={C.ice} width={1.5} opacity={0.28} progress={p} />
        ))}
      </Stage>
      <div style={{
        position: 'absolute', left: theme.layout.padX, right: theme.layout.padX, top: 360, textAlign: 'center',
        fontFamily: theme.font.sans, fontWeight: theme.hook.weight, fontSize: theme.hook.size, lineHeight: theme.hook.lineHeight,
        letterSpacing: theme.hook.letterSpacing, color: C.white, opacity: buildIn(localFrame, 0, 6),
      }}>
        {parts.map((t, i) => t.startsWith('*') ? <span key={i} style={{ color: C.ice }}>{t.slice(1, -1)}</span> : <span key={i}>{t}</span>)}
      </div>
    </>
  );
};
