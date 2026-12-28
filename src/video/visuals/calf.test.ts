import { describe, expect, it } from 'vitest';
import { BENDS, GROWTH, MARKS, REPS, ROPE, rep, sag } from './calf';

const gap = (m: { outer: number[]; heel: number[] }) => Math.hypot(m.outer[0] - m.heel[0], m.outer[1] - m.heel[1]);

describe('calf raise', () => {
  it('has every pre-rendered pose', () => { expect(REPS).toBe(36); expect(BENDS).toBe(45); expect(MARKS.stand).toHaveLength(REPS); });
  it('the heel lifts through the rep while the ball of the foot stays put', () => {
    for (const s of ['sit', 'stand'] as const) {
      expect(MARKS[s][0].heel[1] - MARKS[s][REPS - 1].heel[1]).toBeGreaterThan(100);
      expect(MARKS[s][REPS - 1].ball).toEqual(MARKS[s][0].ball);
    }
  });
  it('bending the knee brings the ends of the big muscle closer, so its rope sags', () => {
    expect(gap(MARKS.bend[BENDS - 1])).toBeLessThan(gap(MARKS.bend[0]) * 0.97);
    expect(sag(MARKS.bend[0].outer, MARKS.bend[0].heel, ROPE)).toBeLessThan(1);
    expect(sag(MARKS.bend[BENDS - 1].outer, MARKS.bend[BENDS - 1].heel, ROPE)).toBeGreaterThan(40);
  });
  it('the big muscle starts above the knee and the deep one below it', () => {
    for (const m of MARKS.sit) expect(m.deep[1]).toBeGreaterThan(m.knee[1]);
    for (const m of MARKS.stand) expect(m.outer[1]).toBeLessThan(m.knee[1]);
  });
  it('a rep starts at the bottom and peaks halfway', () => { expect(rep(0)).toBe(0); expect(rep(24)).toBeCloseTo(1); });
  it('growth figures match the study', () => expect(GROWTH.outer).toEqual({ stand: 12.4, sit: 1.7 }));
});
