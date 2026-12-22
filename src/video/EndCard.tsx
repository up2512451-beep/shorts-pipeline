import React from 'react';
import { theme } from './theme';

/** Closing call to action: follow prompt plus the comment question (TikTok engagement playbook). */
export const EndCard: React.FC<{ question: string; opacity: number; compact?: boolean }> = ({ question, opacity, compact }) =>
  opacity <= 0 ? null : compact ? (
    // over a full-frame shot: a band at the top, so the payoff picture stays in view
    <div style={{ position: 'absolute', top: theme.safe.top, left: theme.safe.left, right: theme.safe.right, opacity, transform: `translateY(${(1 - opacity) * -24}px)` }}>
      <div style={{ fontFamily: theme.font.sans, fontWeight: 800, fontSize: 68, letterSpacing: '-0.02em', lineHeight: 1.05, color: theme.color.white }}>{question}</div>
      <div style={{ marginTop: 18, fontFamily: theme.font.sans, fontWeight: 800, fontSize: 42, color: theme.color.ice }}>Follow for daily sport science</div>
    </div>
  ) : (
    <div style={{
      position: 'absolute', top: 420, left: (theme.width - theme.caption.maxWidth) / 2, width: theme.caption.maxWidth,
      display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 36, textAlign: 'center', opacity,
      transform: `translateY(${(1 - opacity) * 24}px)`,
    }}>
      <div style={{ fontFamily: theme.font.sans, fontWeight: theme.subheader.weight, fontSize: 30, letterSpacing: theme.subheader.letterSpacing, textTransform: 'uppercase', color: theme.color.ice, whiteSpace: 'nowrap' }}>
        Follow for daily sport science
      </div>
      <div style={{ fontFamily: theme.font.sans, fontWeight: 800, fontSize: 60, letterSpacing: '-0.02em', lineHeight: 1.1, color: theme.color.white }}>
        {question}
      </div>
      <div style={{ fontFamily: theme.font.mono, fontSize: 34, color: theme.color.amber }}>Comment below ↓</div>
    </div>
  );

/** Variant "mid": compact one-line follow prompt shown at the peak beat, in the callout row under the captions (clear of chapter tag + headline); the video then ends on the payoff and loops. */
export const FollowPill: React.FC<{ opacity: number }> = ({ opacity }) =>
  opacity <= 0 ? null : (
    <div style={{ position: 'absolute', top: theme.layout.calloutY, left: theme.safe.left, right: theme.safe.right, display: 'flex', justifyContent: 'center', opacity, transform: `scale(${0.9 + 0.1 * opacity})` }}>
      <div style={{ fontFamily: theme.font.sans, fontWeight: 800, fontSize: 36, letterSpacing: '0.04em', textTransform: 'uppercase', whiteSpace: 'nowrap', color: theme.color.bg, background: theme.color.ice, padding: '14px 30px', borderRadius: 999 }}>
        Follow for daily sport science
      </div>
    </div>
  );
