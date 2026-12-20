import React from 'react';
import { interpolate } from 'remotion';
import { theme } from '../theme';
import { HEADLINE_TOP, type StepState } from './layout';

const C = theme.color;
const RED = '#EF4444', GREEN = '#22C55E';
const fadeUp = (f: number, start: number) => ({
  opacity: interpolate(f, [start, start + 7], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }),
  transform: `translateY(${interpolate(f, [start, start + 8], [18, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })}px)`,
});

/** Big white beat headline (1-2 lines) + accent stat line, under the chapter tag. */
export const Headline: React.FC<{ text: string; stat?: { text: string; color: 'ice' | 'amber' }; localFrame: number; big?: boolean }> = ({ text, stat, localFrame, big }) => (
  <div style={{ position: 'absolute', top: big ? HEADLINE_TOP - 20 : HEADLINE_TOP, left: theme.layout.padX, right: theme.safe.right }}>
    <div style={{ fontFamily: theme.font.sans, fontWeight: 800, fontSize: big ? 96 : 76, lineHeight: 1.05, letterSpacing: '-0.02em', color: C.white, ...fadeUp(localFrame, 0) }}>{text}</div>
    {stat ? (
      <div style={{ marginTop: 22, fontFamily: theme.font.mono, fontSize: 46, letterSpacing: '0.02em', textTransform: 'uppercase',
        color: stat.color === 'ice' ? C.ice : C.amber, ...fadeUp(localFrame, 8) }}>{stat.text}</div>
    ) : null}
  </div>
);

/** Red NOPE / MYTH or green check stamp that slams in on a word and stays. */
export const Stamp: React.FC<{ kind: 'nope' | 'myth' | 'check'; since: number }> = ({ kind, since }) => {
  if (since < 0) return null;
  const color = kind === 'check' ? GREEN : RED;
  const label = kind === 'nope' ? 'NOPE' : kind === 'myth' ? 'MYTH' : '✓ TRUE';
  const scale = since < 5 ? 1.6 - 0.6 * (since / 5) : 1; // slam, stop dead
  const shake = since >= 5 && since < 9 ? (since % 2 ? 6 : -6) : 0;
  return (
    <div style={{ position: 'absolute', top: 640, left: 0, right: 0, display: 'flex', justifyContent: 'center', transform: `translateX(${shake}px)` }}>
      <div style={{ transform: `rotate(-9deg) scale(${scale})`, border: `12px solid ${color}`, borderRadius: 24, padding: '6px 44px',
        fontFamily: theme.font.sans, fontWeight: 900, fontSize: 170, letterSpacing: '0.04em', color, background: 'rgba(5,7,11,0.78)',
        opacity: Math.min(1, since / 2 + 0.4) }}>{label}</div>
    </div>
  );
};

/** Study card: where a number comes from (source, year, detail). */
export const Citation: React.FC<{ source: string; year: number; detail?: string; localFrame: number }> = ({ source, year, detail, localFrame }) => (
  <div style={{ position: 'absolute', top: 950, left: theme.layout.padX + 60, right: theme.layout.padX + 120, ...fadeUp(localFrame, 12) }}>
    <div style={{ border: `2px solid ${C.grid}`, borderLeft: `6px solid ${C.ice}`, borderRadius: 12, background: 'rgba(15,23,42,0.85)', padding: '14px 22px',
      fontFamily: theme.font.mono, color: C.bone }}>
      <div style={{ fontSize: 24, letterSpacing: '0.14em', color: C.quiet }}>THE STUDY</div>
      <div style={{ fontSize: 34, marginTop: 4 }}>{source} · {year}</div>
      {detail ? <div style={{ fontSize: 28, marginTop: 2, color: C.quiet }}>{detail}</div> : null}
    </div>
  </div>
);

/** Progress spine: numbered chips that unlock as the script reaches each step. */
export const Spine: React.FC<{ labels: string[]; states: StepState[] }> = ({ labels, states }) => (
  <div style={{ position: 'absolute', top: theme.layout.visualBottom - 52, left: theme.layout.padX + 60, right: theme.layout.padX + 120, display: 'flex', gap: 14 }}>
    {labels.map((l, i) => {
      const s = states[i];
      const color = s === 'done' ? C.ice : s === 'active' ? C.amber : C.quiet;
      return (
        <div key={i} style={{ flex: 1, height: 58, borderRadius: 10, border: `2px solid ${color}`, opacity: s === 'locked' ? 0.45 : 1,
          display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, fontFamily: theme.font.mono, fontSize: 24, color,
          background: s === 'active' ? 'rgba(245,158,11,0.12)' : 'transparent', whiteSpace: 'nowrap', overflow: 'hidden' }}>
          <span>{s === 'done' ? '✓' : i + 1}</span><span>{s === 'locked' ? '?' : l.toUpperCase()}</span>
        </div>
      );
    })}
  </div>
);
