import { describe, expect, it } from 'vitest';
import { centreOfMass, joints, jumpPose, lift, RISE, IN, TOP_SHARE } from './hang';

const headUp = (t: number, tuck: number) => { const j = joints(jumpPose(t, tuck)); return lift(t) + centreOfMass(j)[1] - j.head[1]; };
/** Share of the flight the head spends within an inch of its highest point. */
const level = (tuck: number) => { const h = Array.from({ length: 999 }, (_, i) => headUp((i + 1) / 1000, tuck)), m = Math.max(...h); return h.filter((v) => m - v < IN).length / 1000; };

describe('hang time', () => {
  it('0.92 s in the air is a rise of about 41 inches', () => expect(RISE / IN).toBeCloseTo(40.8, 1));
  it('about 71% of the flight is above half height', () => {
    const n = Array.from({ length: 1000 }, (_, i) => lift((i + 0.5) / 1000)).filter((h) => h > RISE / 2).length;
    expect(n / 1000).toBeCloseTo(TOP_SHARE, 2);
  });
  it('tucking the knees raises the centre of mass inside the body and keeps the head level for longer', () => {
    const c = (k: number) => { const j = joints(jumpPose(0.5, k)); return centreOfMass(j)[1] - j.pelvis[1]; };
    expect(c(1)).toBeLessThan(c(0) - 20);
    expect(level(1)).toBeGreaterThan(level(0) * 1.2);
  });
});
