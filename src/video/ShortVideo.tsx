import React, { useEffect, useState } from 'react';
import { AbsoluteFill, Audio, Sequence, staticFile, useCurrentFrame, useVideoConfig, delayRender, continueRender, cancelRender, interpolate } from 'remotion';
import { theme } from './theme';
import { loadAllFonts } from './fonts';
import { FloorGrid } from './FloorGrid';
import { Callout } from './Callout';
import { renderVisual, isFullFrame } from './visuals';
import { cues } from './visuals/pitcher';
import { bombCues } from './visuals/bomb';
import { liftCues } from './visuals/lifter';
import { dashCues } from './visuals/dash';
import { hangCues } from './visuals/hang';
import { calfCues } from './visuals/calf';
import { gripCues } from './visuals/grip';
import { absCues } from './visuals/abs';
import { stepCues } from './visuals/step';
import { squatCues } from './visuals/squat';
import { rudolphCues } from './visuals/reindeer';
import { kickCues, type At } from './visuals/kick';
import { Captions } from './Captions';
import type { ShortProps } from './props';
import { beatOpacity, FADE_FRAMES } from '../timing/transition';
import { ctaOpacity, midCtaOpacity } from '../timing/cta';
import { EndCard, FollowPill } from './EndCard';
import { Headline, Stamp, Citation, Spine } from './overlays/Layers';
import { hushLevel, wordFrame, spineStatus, visualBox } from './overlays/layout';
import { impactState } from './visuals/timers';
import { openerFocus, openerTransform, openerZoomScale } from './overlays/opener';

const Subheader: React.FC<{ text: string; localFrame: number }> = ({ text, localFrame }) => (
  <div style={{
    position: 'absolute', top: theme.layout.subheaderY, left: theme.layout.padX, right: theme.safe.right,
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
  const cta = mid || episode.ctaVariant === 'series' ? 0 : ctaOpacity(frame, durationInFrames, fps);
  const peak = beats[Math.max(0, beats.length - 2)];
  const midCta = mid && peak ? midCtaOpacity(frame, peak.from, fps) : 0;
  const cold = episode.opener === 'closeup';
  const hushed = Math.min(1, ...episode.beats.filter((b) => b.hush).map((b) => hushLevel(frame / fps, aligned.filter((w) => w.beatId === b.id), b.hush!)));
  const hookEnd = beats[1]?.from ?? durationInFrames;
  return (
    <AbsoluteFill style={{ backgroundColor: theme.color.bg }}>
      <FloorGrid />
      {beats.map((bf, i) => {
        const beat = episode.beats.find((b) => b.id === bf.beatId)!;
        const local = frame - bf.from;
        const box = visualBox(!!beat.headline);
        const full = isFullFrame(beat.visual);
        const at: At = (word, fallback) => { const w = wordFrame(aligned, beat.id, word, fps); return w === null ? fallback : w - bf.from; };
        const next = beats[i + 1] && episode.beats.find((b) => b.id === beats[i + 1].beatId);
        const hardCut = full || (!!next && isFullFrame(next.visual)); // full-frame shots cut like film, no ghosting
        const coldBeat = cold && i === 0 && !full;
        const stampAt = beat.stamp ? wordFrame(aligned, beat.id, beat.stamp.word, fps) : null;
        const stampLocal = stampAt === null ? null : stampAt - bf.from;
        const contact = impactState(0, fps, bf.duration).contactFrame;
        const counterLike = ['counter', 'clock', 'speedometer'].includes(beat.visual.kind);
        return (
          <Sequence key={bf.beatId} from={bf.from} durationInFrames={bf.duration + (i + 1 < beats.length && !hardCut ? FADE_FRAMES : 0)} layout="none">
            <div style={{ position: 'absolute', inset: 0, opacity: full ? 1 : beatOpacity(local, bf.duration, i === 0) * (i + 1 === beats.length ? 1 - 0.8 * cta : 1) }}>
            {full ? renderVisual(beat.visual, local, bf.duration, beat.line, at) : null}
            {coldBeat ? <div style={{ position: 'absolute', inset: 0, background: 'radial-gradient(ellipse 80% 45% at 50% 44%, rgba(56,189,248,0.10), rgba(5,7,11,0) 70%)' }} /> : null}
            {coldBeat ? (() => {
              const t = openerTransform(local + 24, bf.duration + 24, openerFocus(beat.visual), openerZoomScale(beat.visual));
              return (
                <div style={{ position: 'absolute', inset: 0, overflow: 'hidden' }}>
                  <div style={{ position: 'absolute', left: 0, top: 0, width: 1080, height: 1040, transform: `translate(${t.x}px, ${t.y}px) scale(${t.zoom})`, transformOrigin: 'top left' }}>
                    {/* the side label would sit off-frame at this zoom: the headline names the part instead */}
                    {renderVisual(beat.visual.kind === 'figure' || beat.visual.kind === 'scene' ? { ...beat.visual, label: '' } : beat.visual, local + 24, bf.duration, beat.line)}
                  </div>
                  {/* dark band so the hook headline reads over the wireframe */}
                  <div style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 560, background: 'linear-gradient(rgba(5,7,11,0.92) 60%, rgba(5,7,11,0))' }} />
                  <div style={{ position: 'absolute', left: 0, right: 0, top: 1150, height: 770, background: 'linear-gradient(rgba(5,7,11,0), rgba(5,7,11,0.85) 18%)' }} />
                </div>
              );
            })() : null}
            {beat.subheader && !coldBeat ? <Subheader text={beat.subheader} localFrame={i === 0 ? local + 10 : local} /> : null}
            {beat.headline ? <Headline text={beat.headline} stat={beat.stat} big={coldBeat} localFrame={i === 0 ? local + 16 : local} /> : null}
            {coldBeat || full ? null : <div style={{ position: 'absolute', top: box.top, left: 0, width: theme.width, height: box.height, overflow: 'visible' }}>
              <div style={{ position: 'absolute', left: (theme.width - 1080 * box.scale) / 2, top: box.offsetY, width: 1080, height: 1040, transform: `scale(${box.scale})`, transformOrigin: 'top left' }}>
                {renderVisual(beat.visual, i === 0 ? local + 24 : local, bf.duration, beat.line)}
              </div>
            </div>}
            {beat.citation ? <Citation {...beat.citation} localFrame={local} /> : null}
            {beat.stamp && stampLocal !== null ? <Stamp kind={beat.stamp.kind} since={local - stampLocal} /> : null}
            {beat.callout ? <Callout text={beat.callout.text} color={beat.callout.color} localFrame={local} /> : null}
            </div>
            {beat.callout && audio ? <Sequence from={8} durationInFrames={6} layout="none"><Audio src={staticFile('tick.wav')} volume={0.35} /></Sequence> : null}
            {beat.headline && audio ? <Sequence from={0} durationInFrames={5} layout="none"><Audio src={staticFile('pop.wav')} volume={0.3} /></Sequence> : null}
            {beat.stat && audio ? <Sequence from={8} durationInFrames={5} layout="none"><Audio src={staticFile('pop.wav')} volume={0.25} /></Sequence> : null}
            {beat.step && audio ? <Sequence from={2} durationInFrames={5} layout="none"><Audio src={staticFile('pop.wav')} volume={0.3} /></Sequence> : null}
            {counterLike && audio ? <Sequence from={6} durationInFrames={6} layout="none"><Audio src={staticFile('tick.wav')} volume={0.3} /></Sequence> : null}
            {audio && (beat.visual.kind === 'pitch' || beat.visual.kind === 'elbow') ? cues(beat.visual.kind, beat.visual.shot, bf.duration).map((c, k) => (
              <Sequence key={k} from={c.at} durationInFrames={20} layout="none"><Audio src={staticFile(c.file)} volume={c.volume} /></Sequence>
            )) : null}
            {audio && (beat.visual.kind === 'lift' || beat.visual.kind === 'bomb') ? (beat.visual.kind === 'lift' ? liftCues(beat.visual.shot, bf.duration) : bombCues(beat.visual.shot, bf.duration)).map((c, k) => (
              <Sequence key={k} from={c.at} durationInFrames={20} layout="none"><Audio src={staticFile(c.file)} volume={c.volume} /></Sequence>
            )) : null}
            {audio && (beat.visual.kind === 'kick' || beat.visual.kind === 'rudolph' || beat.visual.kind === 'dash') ? (beat.visual.kind === 'kick' ? kickCues(beat.visual.shot, bf.duration, at) : beat.visual.kind === 'dash' ? dashCues(beat.visual.shot, bf.duration, at) : rudolphCues(beat.visual.shot, bf.duration, at)).map((c, k) => (
              <Sequence key={k} from={Math.max(0, c.at)} durationInFrames={20} layout="none"><Audio src={staticFile(c.file)} volume={c.volume} /></Sequence>
            )) : null}
            {audio && beat.visual.kind === 'hang' ? hangCues(beat.visual.shot, bf.duration, at).map((c, k) => (
              <Sequence key={k} from={Math.max(0, c.at)} durationInFrames={20} layout="none"><Audio src={staticFile(c.file)} volume={c.volume} /></Sequence>
            )) : null}
            {audio && beat.visual.kind === 'calf' ? calfCues(beat.visual.shot, bf.duration, at).map((c, k) => (
              <Sequence key={k} from={Math.max(0, c.at)} durationInFrames={20} layout="none"><Audio src={staticFile(c.file)} volume={c.volume} /></Sequence>
            )) : null}
            {audio && beat.visual.kind === 'abs' ? absCues(beat.visual.shot, bf.duration, at).map((c, k) => (
              <Sequence key={k} from={Math.max(0, c.at)} durationInFrames={20} layout="none"><Audio src={staticFile(c.file)} volume={c.volume} /></Sequence>
            )) : null}
            {audio && beat.visual.kind === 'step' ? stepCues(beat.visual.shot, bf.duration, at).map((c, k) => (
              <Sequence key={k} from={Math.max(0, c.at)} durationInFrames={20} layout="none"><Audio src={staticFile(c.file)} volume={c.volume} /></Sequence>
            )) : null}
            {audio && beat.visual.kind === 'squat' ? squatCues(beat.visual.shot, bf.duration, at).map((c, k) => (
              <Sequence key={k} from={Math.max(0, c.at)} durationInFrames={20} layout="none"><Audio src={staticFile(c.file)} volume={c.volume} /></Sequence>
            )) : null}
            {audio && beat.visual.kind === 'grip' ? gripCues(beat.visual.shot, bf.duration, at).map((c, k) => (
              <Sequence key={k} from={Math.max(0, c.at)} durationInFrames={20} layout="none"><Audio src={staticFile(c.file)} volume={c.volume} /></Sequence>
            )) : null}
            {beat.visual.kind === 'impact' && audio ? <Sequence from={Math.max(0, contact - 7)} durationInFrames={10} layout="none"><Audio src={staticFile('whoosh.wav')} volume={0.45} /></Sequence> : null}
            {beat.visual.kind === 'impact' && audio ? <Sequence from={contact} durationInFrames={12} layout="none"><Audio src={staticFile('thud.wav')} volume={0.6} /></Sequence> : null}
            {stampLocal !== null && audio ? <Sequence from={Math.max(0, stampLocal)} durationInFrames={12} layout="none"><Audio src={staticFile('thud.wav')} volume={0.7} /></Sequence> : null}
          </Sequence>
        );
      })}
      {episode.spine && episode.spine.length && !(cold && frame < hookEnd) ? (() => {
        // current step = the latest step reached by the beat now on screen (steps stay ticked off afterwards)
        const idx = beats.findIndex((b, i) => frame >= b.from && (i + 1 === beats.length || frame < beats[i + 1].from));
        const reached = episode.beats.slice(0, Math.max(0, idx) + 1).map((b) => b.step ?? 0);
        const max = Math.max(0, ...reached);
        const cur = episode.beats[Math.max(0, idx)]?.step;
        return <Spine labels={episode.spine} states={spineStatus(episode.spine.length, cur ?? (max ? max + 1 : undefined))} />;
      })() : null}
      <EndCard question={episode.pinnedComment} opacity={cta} compact={isFullFrame(episode.beats[episode.beats.length - 1].visual)} />
      <FollowPill opacity={midCta} />
      <Captions aligned={aligned} hideBeats={episode.beats.filter((b) => b.visual.kind === 'title').map((b) => b.id)} />
      {audio ? <Audio src={staticFile(audio)} /> : null}
      {/* music bed sits about 17 dB under the voice */}
      {audio ? <Audio src={staticFile(episode.music ?? 'music-bed.wav')} volume={0.09 * hushed} loop /> : null}
    </AbsoluteFill>
  );
};
