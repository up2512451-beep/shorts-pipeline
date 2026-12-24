import { describe, it, expect } from 'vitest';
import { BAR, EXTRA, HALF, KICK_SHOTS, LONG, PLANT_T, RANGE, height, kickCues, kickJoints, maxAngle, missFlight, sideways } from './kick';

describe('kick geometry', () => {
  it('3 degrees off is good from 33 yards and wide from 70', () => {
    expect(sideways(EXTRA)).toBeLessThan(HALF);
    expect(sideways(LONG)).toBeGreaterThan(HALF);
    expect(sideways(LONG) * 3).toBeCloseTo(11, 1); // "11 ft" on screen
  });
  it('the 70-yard window is about 2.5 degrees each side, under half a clock tick (6 degrees)', () => {
    expect(maxAngle(LONG)).toBeCloseTo(2.52, 1);
    expect(maxAngle(LONG)).toBeLessThan(3);
  });
  it('both kicks clear the crossbar', () => {
    for (const d of [LONG, EXTRA]) expect(height(d, RANGE[d])).toBeGreaterThan(BAR);
  });
});

describe('missFlight', () => {
  it('only moves forward and is level with the posts exactly on "miss"', () => {
    let last = 0;
    for (let f = 0; f < 113; f++) { const u = missFlight(f, 62, 96); expect(u).toBeGreaterThanOrEqual(last); if (f < 96) expect(u).toBeLessThan(1); last = u; }
    expect(missFlight(96, 62, 96)).toBe(1);
  });
});

describe('kicker', () => {
  const dist = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  it('keeps bone lengths and never slides the planted foot', () => {
    for (let t = -0.6; t < 0.6; t += 0.02) {
      const j = kickJoints(t);
      expect(dist(j.hipL, j.kneeL)).toBeCloseTo(230, 0);
      expect(dist(j.kneeR, j.ankleR)).toBeCloseTo(231, 0);
      if (t >= PLANT_T) expect(Math.abs(j.ankleR[0])).toBeLessThan(0.5);
    }
  });
});

describe('kickCues', () => {
  it('stays inside the beat for every shot', () => {
    for (const s of KICK_SHOTS) for (const c of kickCues(s, 120, (_w, fb) => Math.min(fb, 110))) { expect(c.at).toBeGreaterThanOrEqual(0); expect(c.at).toBeLessThan(120); }
  });
  it('leaves the pause before "miss" silent', () => {
    const at = (w: string, fb: number) => ({ yards: 53, miss: 96 })[w] ?? fb;
    expect(kickCues('miss', 113, at).filter((c) => c.at > 10 && c.at < 90)).toEqual([]);
  });
});
