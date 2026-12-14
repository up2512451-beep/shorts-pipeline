import React, { useMemo } from 'react';
import { interpolate, useCurrentFrame } from 'remotion';
import { chunkCaptions, fitFontSize } from '../captions/chunk';
import type { Aligned } from '../timing/align';
import { theme } from './theme';

/** Lower-third captions, 2-4 words at a time, key words in ice blue. Hidden on beats listed in `hideBeats` (the hook shows its own text). */
export const Captions: React.FC<{ aligned: Aligned[]; hideBeats: string[] }> = ({ aligned, hideBeats }) => {
  const frame = useCurrentFrame();
  const chunks = useMemo(() => chunkCaptions(aligned, theme.fps), [aligned]);
  const c = chunks.find((x) => frame >= x.from && frame < x.to);
  if (!c || hideBeats.includes(c.words[0].beatId)) return null;
  const longest = c.words.reduce((a, w) => (w.word.length > a.length ? w.word : a), '');
  const size = fitFontSize(longest, theme.caption.maxWidth, theme.caption.size);
  const opacity = interpolate(frame - c.from, [0, 4], [0, 1], { extrapolateRight: 'clamp' });
  return (
    <div style={{
      position: 'absolute', top: theme.layout.captionTop, left: (theme.width - theme.caption.maxWidth) / 2, width: theme.caption.maxWidth,
      height: theme.layout.captionBottom - theme.layout.captionTop, display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center',
      fontFamily: theme.font.sans, fontWeight: theme.caption.weight, fontSize: size, lineHeight: theme.caption.lineHeight,
      letterSpacing: theme.caption.letterSpacing, color: theme.color.white, opacity,
    }}>
      <span>{c.words.map((w, i) => (
        <span key={i} style={{ color: w.key ? theme.color.ice : undefined }}>{(i ? ' ' : '') + w.word}</span>
      ))}</span>
    </div>
  );
};
