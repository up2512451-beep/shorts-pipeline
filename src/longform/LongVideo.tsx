import React, { useEffect, useState } from 'react';
import { AbsoluteFill, Audio, Sequence, staticFile, useCurrentFrame, delayRender, continueRender, cancelRender, interpolate } from 'remotion';
import { theme } from '../video/theme';
import { loadAllFonts } from '../video/fonts';
import { renderVisual } from '../video/visuals';
import { Captions } from '../video/Captions';
import { beatOpacity, FADE_FRAMES } from '../timing/transition';
import type { Aligned } from '../timing/align';
import type { BeatFrame } from '../timing/beats';
import { chapterLayout, visualClock, type LongEpisode, type ChapterStart } from './long';

export const LONG = { width: 1920, height: 1080 } as const;
export interface LongProps extends Record<string, unknown> {
  episode: LongEpisode; chapterStarts: ChapterStart[]; aligned: Aligned[]; beats: BeatFrame[]; totalSec: number; audio: string | null;
}
const CARD_FRAMES = 75; // chapter title card: 2.5 s at the start of each chapter (after the cold open)

const Backdrop: React.FC = () => (
  <svg width={LONG.width} height={LONG.height} style={{ position: 'absolute', inset: 0 }} aria-hidden>
    {Array.from({ length: 25 }, (_, i) => <line key={`v${i}`} x1={i * 80} y1={0} x2={i * 80} y2={LONG.height} stroke={theme.color.grid} strokeWidth={1} opacity={0.35} />)}
    {Array.from({ length: 14 }, (_, i) => <line key={`h${i}`} x1={0} y1={i * 80} x2={LONG.width} y2={i * 80} stroke={theme.color.grid} strokeWidth={1} opacity={0.35} />)}
  </svg>
);

export const LongVideo: React.FC<LongProps> = ({ episode, chapterStarts, beats, aligned, audio }) => {
  const [handle] = useState(() => delayRender('loading fonts'));
  useEffect(() => { loadAllFonts().then(() => continueRender(handle)).catch((e) => cancelRender(e)); }, [handle]);
  const frame = useCurrentFrame();
  const allBeats = episode.chapters.flatMap((c) => c.beats);
  const chapterOf = (beatId: string) => episode.chapters.findIndex((c) => c.beats.some((b) => b.id === beatId));
  return (
    <AbsoluteFill style={{ backgroundColor: theme.color.bg }}>
      <Backdrop />
      {beats.map((bf, i) => {
        const beat = allBeats.find((b) => b.id === bf.beatId)!;
        const ch = chapterOf(bf.beatId), lay = chapterLayout(ch);
        const local = frame - bf.from;
        const vc = visualClock(local, bf.duration, chapterStarts.slice(1).some((c) => c.beatId === bf.beatId));
        const vx = lay.side === 'right' ? 860 : 60;
        const tx = lay.side === 'right' ? 120 : 1180;
        const zoom = lay.zoom * (1 + lay.drift * Math.min(1, local / Math.max(bf.duration, 1)));
        return (
          <Sequence key={bf.beatId} from={bf.from} durationInFrames={bf.duration + (i + 1 < beats.length ? FADE_FRAMES : 0)} layout="none">
            <div style={{ position: 'absolute', inset: 0, opacity: beatOpacity(local, bf.duration, i === 0) }}>
              <div style={{ position: 'absolute', left: vx, top: 40, width: 1000, height: 963, transform: `scale(${zoom})`, transformOrigin: 'center' }}>
                <div style={{ width: 1080, height: 1040, transform: 'scale(0.926)', transformOrigin: 'top left', position: 'relative' }}>
                  {renderVisual(beat.visual, vc.frame, vc.duration, beat.visual.kind === 'title' ? episode.hook : beat.line)}
                </div>
              </div>
              <div style={{ position: 'absolute', left: tx, top: 180, width: 620, fontFamily: theme.font.sans }}>
                <div style={{ fontWeight: theme.subheader.weight, fontSize: 30, letterSpacing: theme.subheader.letterSpacing, textTransform: 'uppercase', color: theme.color.quiet }}>
                  {episode.chapters[ch]?.title}
                </div>
                {beat.subheader ? <div style={{ marginTop: 24, fontWeight: 800, fontSize: 64, lineHeight: 1.05, letterSpacing: '-0.02em', color: theme.color.white,
                  opacity: interpolate(local, [0, 8], [0, 1], { extrapolateRight: 'clamp' }) }}>{beat.subheader}</div> : null}
                {beat.callout ? <div style={{ marginTop: 40, fontFamily: theme.font.mono, fontSize: 48, color: beat.callout.color === 'ice' ? theme.color.ice : theme.color.amber,
                  opacity: interpolate(local, [8, 16], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }) }}>{beat.callout.text}</div> : null}
              </div>
            </div>
            {beat.callout && audio ? <Sequence from={8} durationInFrames={6} layout="none"><Audio src={staticFile('tick.wav')} volume={0.35} /></Sequence> : null}
          </Sequence>
        );
      })}
      {chapterStarts.slice(1).map((c, n) => {
        const bf = beats.find((b) => b.beatId === c.beatId);
        if (!bf) return null;
        return (
          <Sequence key={c.beatId} from={bf.from} durationInFrames={CARD_FRAMES} layout="none">
            <ChapterCard index={n + 1} title={c.title} />
          </Sequence>
        );
      })}
      <Captions aligned={aligned} hideBeats={[]} box={{ top: 900, height: 140, width: 1500, frameWidth: LONG.width, size: 64 }} />
      {audio ? <Audio src={staticFile(audio)} /> : null}
      {audio ? <Audio src={staticFile('music-bed.wav')} volume={0.09} loop /> : null}
    </AbsoluteFill>
  );
};

const ChapterCard: React.FC<{ index: number; title: string }> = ({ index, title }) => {
  const f = useCurrentFrame();
  const o = interpolate(f, [0, 8, CARD_FRAMES - 10, CARD_FRAMES], [0, 1, 1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  return (
    <div style={{ position: 'absolute', inset: 0, background: `rgba(5,7,11,${0.85 * o})`, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', opacity: o }}>
      <div style={{ fontFamily: theme.font.mono, fontSize: 36, color: theme.color.amber, letterSpacing: '0.2em' }}>CHAPTER {index}</div>
      <div style={{ marginTop: 20, fontFamily: theme.font.sans, fontWeight: 800, fontSize: 110, letterSpacing: '-0.02em', color: theme.color.white,
        transform: `translateY(${(1 - o) * 20}px)` }}>{title}</div>
    </div>
  );
};
