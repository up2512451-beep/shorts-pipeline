import { describe, expect, it } from 'vitest';
import { SQUAT_MARKS, markAt, pick, rep, squatBody, thrustBody } from './squat';
import { bodyFloor, bodySurfaces } from './body';

describe('squat shots', () => {
  it('has every pre-rendered pose, and the hips drop through the squat', () => {
    expect([SQUAT_MARKS.squat.length, SQUAT_MARKS.hinge.length, SQUAT_MARKS.curl.length]).toEqual([24, 14, 16]);
    for (let i = 1; i < 24; i++) expect(SQUAT_MARKS.squat[i].hip[1]).toBeGreaterThan(SQUAT_MARKS.squat[i - 1].hip[1]);
    expect(pick('squat', 2)).toBe(23); expect(pick('curl', -1)).toBe(0);
  });
  it('a hinge stretches the modelled hamstring about twice as much as a deep squat', () => {
    expect(markAt('hinge', 1).len - 1).toBeGreaterThan(1.7 * (markAt('squat', 1).len - 1));
  });
  it('reps start moving at once and reach the bottom', () => { expect(rep(3)).toBeGreaterThan(rep(0)); expect(rep(22)).toBeGreaterThan(0.98); });
  it('feet stay lowest in the squat and the hip thrust', () => {
    for (const t of [0, 0.5, 1]) for (const j of [squatBody(t), thrustBody(t).joints])
      expect(bodyFloor(bodySurfaces(j)) - Math.max(j.ankleL[1], j.toeL[1])).toBeLessThan(45);
  });
});
