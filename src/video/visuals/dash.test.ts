import { describe, it, expect } from 'vitest';
import { dashJoints, dashCues, stance, forwardShare, GAP_IN, BALL_IN, DASH_SHOTS } from './dash';

describe('dash', () => {
  it('puts 4.19 less than a football ahead of 4.21', () => { expect(GAP_IN).toBeCloseTo(8.6, 1); expect(GAP_IN).toBeLessThan(BALL_IN); });
  it('sends half the push forward at the start and almost none at top speed', () => { expect(forwardShare(0)).toBeCloseTo(0.5, 2); expect(forwardShare(1)).toBeLessThan(0.1); });
  it('leans at the start and keeps bone lengths', () => {
    const a = dashJoints(0.1, 0), b = dashJoints(0.1, 1), len = (j: typeof a) => Math.hypot(j.kneeL[0] - j.ankleL[0], j.kneeL[1] - j.ankleL[1]);
    expect(a.neck[0]).toBeGreaterThan(b.neck[0] + 100); expect(len(a)).toBeCloseTo(len(b), 3);
  });
  it('alternates feet', () => { expect(stance(0.1)?.side).toBe('L'); expect(stance(0.6)?.side).toBe('R'); expect(stance(0.4)).toBeNull(); });
  it('places every sound inside its beat', () => {
    for (const s of DASH_SHOTS) for (const c of dashCues(s, 170, (_w, f) => f)) { expect(c.at).toBeGreaterThanOrEqual(0); expect(c.at).toBeLessThan(170); }
  });
});
