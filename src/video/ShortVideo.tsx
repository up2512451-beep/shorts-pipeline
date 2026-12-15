import React, { useEffect, useState } from 'react';
import { AbsoluteFill, Audio, Sequence, staticFile, useCurrentFrame, useVideoConfig, delayRender, continueRender, cancelRender, interpolate } from 'remotion';
import { theme } from './theme';
import { loadAllFonts } from './fonts';
import { FloorGrid } from './FloorGrid';
import { Callout } from './Callout';
import { renderVisual } from './visuals';
import { Captions } from './Captions';
import type { ShortProps } from './props';
import { beatOpacity, FADE_FRAMES } from '../timing/transition';
import { ctaOpacity, midCtaOpacity } from '../timing/cta';
import { EndCard, FollowPill } from './EndCard';

const Subheader: React.FC<{ text: string; localFrame: number }> = ({ text, localFrame }) => (
  <div style={{
    position: 'absolute', top: theme.layout.subheaderY, left: theme.layout.padX, right: theme.layout.padX,
    fontFamily: theme.font.sans, fontWeight: theme.subheader.weight, fontSize: theme.subheader.size,
    letterSpacing: theme.subheader.letterSpacing, textTransform: theme.subheader.textTransform, color: theme.color.quiet,
    opacity: interpolate(localFrame, [0, 6], [0, 1], { extrapolateRight: 'clamp' }),
  }}>{text}</div>
);

export const ShortVideo: React.FC<ShortProps> = ({ episode, beats, aligned, audio }) => {
  const [handle] = useState(() => delayRender('loading fonts'));
  useEffect(() => { loadAllFonts().then(() => continueRender(handle)).catch((e) => cancelRender(e)); }, [handle]);
  const frame = useCurrentFrame();
  const { durationInFrames, fps } = useVideoConfig();
  const mid = episode.ctaVariant === 'mid';
  const cta = mid ? 0 : ctaOpacity(frame, durationInFrames, fps);
  const peak = beats[Math.max(0, beats.length - 2)];
  const midCta = mid && peak ? midCtaOpacity(frame, peak.from, fps) : 0;
  return (
    <AbsoluteFill style={{ backgroundColor: theme.color.bg }}>
      <FloorGrid />
      {beats.map((bf, i) => {
        const beat = episode.beats.find((b) => b.id === bf.beatId)!;
        const local = frame - bf.from;
        return (
          <Sequence key={bf.beatId} from={bf.from} durationInFrames={bf.duration + (i + 1 < beats.length ? FADE_FRAMES : 0)} layout="none">
            <div style={{ position: 'absolute', inset: 0, opacity: beatOpacity(local, bf.duration, i === 0) * (i + 1 === beats.length ? 1 - 0.8 * cta : 1) }}>
            {beat.subheader ? <Subheader text={beat.subheader} localFrame={local} /> : null}
            <div style={{ position: 'absolute', top: theme.layout.visualTop, left: 0, width: theme.width, height: theme.layout.visualBottom - theme.layout.visualTop }}>
              {renderVisual(beat.visual, local, bf.duration, beat.line)}
            </div>
            {beat.callout ? <Callout text={beat.callout.text} color={beat.callout.color} localFrame={local} /> : null}
            </div>
            {beat.callout && audio ? <Sequence from={8} durationInFrames={6} layout="none"><Audio src={staticFile('tick.wav')} volume={0.35} /></Sequence> : null}
          </Sequence>
        );
      })}
      <EndCard question={episode.pinnedComment} opacity={cta} />
      <FollowPill opacity={midCta} />
      <Captions aligned={aligned} hideBeats={episode.beats.filter((b) => b.visual.kind === 'title').map((b) => b.id)} />
      {audio ? <Audio src={staticFile(audio)} /> : null}
      {/* music bed sits about 17 dB under the voice */}
      {audio ? <Audio src={staticFile('music-bed.wav')} volume={0.09} loop /> : null}
    </AbsoluteFill>
  );
};
