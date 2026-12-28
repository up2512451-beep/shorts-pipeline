import { describe, it, expect } from 'vitest';
import { deerPose, hoofPath, ik, runJoints, rudolphCues, RUDOLPH_SHOTS } from './reindeer';

describe('reindeer', () => {
  it('keeps hooves on or above the ground through a gallop', () => {
    for (let p = 0; p < 1; p += 0.05) for (const l of Object.values(deerPose(p, 'gallop').legs)) expect(l.hoof[1]).toBeLessThanOrEqual(25);
  });
  it('slides a planted hoof back, then lifts it forward', () => {
    expect(hoofPath(0, 'gallop')[0]).toBeGreaterThan(hoofPath(0.2, 'gallop')[0]);
    expect(hoofPath(0.6, 'gallop')[1]).toBeLessThan(-50);
  });
  it('keeps bone lengths fixed, also when the target is out of reach', () => {
    for (const t of [[60, 200, 0], [900, 900, 0]] as [number, number, number][]) {
      const { joint, end } = ik([0, 0, 0], t, 180, 160, 1);
      expect(Math.hypot(joint[0], joint[1])).toBeCloseTo(180, 0);
      expect(Math.hypot(end[0] - joint[0], end[1] - joint[1])).toBeCloseTo(160, 0);
    }
  });
  it('runs with the legs half a cycle apart', () => {
    expect(runJoints(0.2).kneeL[0]).toBeCloseTo(runJoints(0.7).kneeR[0], 5);
  });
  it('places every sound inside its beat', () => {
    for (const s of RUDOLPH_SHOTS) for (const c of rudolphCues(s, 150, (_w, f) => f)) { expect(c.at).toBeGreaterThanOrEqual(0); expect(c.at).toBeLessThan(150); }
  });
});
