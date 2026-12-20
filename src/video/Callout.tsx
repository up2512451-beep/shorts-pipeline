import React from 'react';
import { interpolate } from 'remotion';
import type { Color } from '../episode/validate';
import { theme } from './theme';

export const Callout: React.FC<{ text: string; color: Color; localFrame: number }> = ({ text, color, localFrame }) => (
  <div style={{
    position: 'absolute', top: theme.layout.calloutY, left: theme.safe.right, right: theme.safe.right, textAlign: 'center',
    fontFamily: theme.font.mono, fontWeight: theme.mono.weight, fontSize: theme.mono.size,
    color: color === 'ice' ? theme.color.ice : theme.color.amber,
    opacity: interpolate(localFrame, [8, 16], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }),
  }}>{text}</div>
);
