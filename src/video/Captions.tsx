import React, { useMemo } from 'react';
import { interpolate, useCurrentFrame } from 'remotion';
import { chunkCaptions, fitFontSize } from '../captions/chunk';
import type { Aligned } from '../timing/align';
import { theme } from './theme';

/** Lower-third captions, 2-4 words at a time, key words in ice blue. Hidden on beats listed in `hideBeats` (the hook shows its own text). */
export interface CaptionBox { top: number; height: number; width: number; frameWidth: number; size: number }
const SHORT_BOX: CaptionBox = { top: theme.layout.captionTop, height: theme.layout.captionBottom - theme.layout.captionTop, width: theme.caption.maxWidth, frameWidth: theme.width, size: theme.caption.size };

export const Captions: React.FC<{ aligned: Aligned[]; hideBeats: string[]; box?: CaptionBox }> = ({ aligned, hideBeats, box = SHORT_BOX }) => {
  const frame = useCurrentFrame();
  const chunks = useMemo(() => chunkCaptions(aligned, theme.fps), [aligned]);
  // Frame 0 must read on mute: show the first caption from frame 0, fully on, instead of waiting for the first word.
  const c = chunks.find((x) => frame >= x.from && frame < x.to) ?? (chunks.length > 0 && frame < chunks[0].from ? chunks[0] : undefined);
  if (!c || hideBeats.includes(c.words[0].beatId)) return null;
  const longest = c.words.reduce((a, w) => (w.word.length > a.length ? w.word : a), '');
  const size = fitFontSize(longest, box.width, box.size);
  const opacity = c === chunks[0] ? 1 : interpolate(frame - c.from, [0, 4], [0, 1], { extrapolateRight: 'clamp' });
  return (
    <div style={{
      position: 'absolute', top: box.top, left: (box.frameWidth - box.width) / 2, width: box.width,
      height: box.height, display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center',
      fontFamily: theme.font.sans, fontWeight: theme.caption.weight, fontSize: size, lineHeight: theme.caption.lineHeight,
      letterSpacing: theme.caption.letterSpacing, color: theme.color.white, opacity, textShadow: '0 4px 18px rgba(0,0,0,0.9)',
    }}>
      <span>{c.words.map((w, i) => (
        <span key={i} style={{ color: w.key ? theme.color.ice : undefined }}>{(i ? ' ' : '') + w.word}</span>
      ))}</span>
    </div>
  );
};
