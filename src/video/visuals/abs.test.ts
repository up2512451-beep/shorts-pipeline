import { describe, expect, it } from 'vitest';
import { ABS_MARKS, PLANK, ROLL, SETS, WHEEL, gain, pickAbs, rollPose } from './abs';
import { joints } from './hang';

describe('six-pack shots', () => {
  it('has every pre-rendered pose', () => { expect(Object.fromEntries(Object.entries(ABS_MARKS).map(([k, v]) => [k, v.length]))).toEqual({ ...SETS }); });
  it('three cords make six blocks, four make eight, two make four', () => {
    for (const [s, n] of [['six', 6], ['eight', 8], ['four', 4]] as const) for (const m of ABS_MARKS[s]) { expect(Object.keys(m.blocks)).toHaveLength(n); expect(Object.keys(m.cords)).toHaveLength(n); }
  });
  it('each block sits above its own cord', () => { for (const m of ABS_MARKS.six) for (const k of ['r0', 'r1', 'r2', 'l0', 'l1', 'l2']) expect(m.blocks[k][1]).toBeLessThan(m.cords[k][1][1]); });
  it('rollouts added about 2 mm in the study, planks added nothing', () => { expect(gain(ROLL)).toBeCloseTo(2.23, 1); expect(gain(PLANK)).toBeLessThan(0); });
  it('keeps the hands at wheel height through the rollout', () => {
    for (const t of [0, 0.25, 0.5, 0.75, 1]) { const j = joints(rollPose(t)); expect(Math.abs(j.kneeL[1] - j.wristL[1] - WHEEL)).toBeLessThan(45); }
  });
  it('picks frames in range', () => { expect(pickAbs('six', 2)).toBe(15); expect(pickAbs('grow', -1)).toBe(0); });
});
