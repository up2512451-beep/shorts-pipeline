import { describe, expect, it } from 'vitest';
import { PEAK_H, RISER, STEPS, STEP_MARKS, climb, job, pickStep, soreness } from './step';

describe('soreness shots', () => {
  it('has every pre-rendered pose, and the hip rises as the knee opens', () => {
    expect(STEP_MARKS).toHaveLength(STEPS);
    for (let i = 1; i < STEPS; i++) expect(STEP_MARKS[i].hip[1]).toBeLessThan(STEP_MARKS[i - 1].hip[1]);
  });
  it('the planted foot stays put and the free foot goes between floor and step', () => {
    for (const t of [0, 0.1, 0.3, 0.49, 0.6, 0.8, 0.99]) {
      const c = climb(t), a = c.joints[`ankle${c.planted}`], b = c.joints[`ankle${c.planted === 'L' ? 'R' : 'L'}`];
      expect(Math.hypot(a[0] + c.hip[0], a[1] + c.hip[1])).toBeLessThan(6);
      expect(b[1] + c.hip[1]).toBeLessThan(RISER + 6);
    }
    expect(climb(0.2).planted).toBe('L'); expect(climb(0.7).planted).toBe('R');
  });
  it('one leg works on the way up, the other on the way down', () => {
    expect(job(5, 'up').up).toBeLessThan(job(20, 'up').up); expect(job(5, 'down').up).toBeGreaterThan(job(20, 'down').up);
    expect(job(10, 'up').work).toBe(1);
  });
  it('soreness starts after hours and peaks at two days', () => { expect(soreness(4)).toBe(0); expect(soreness(PEAK_H)).toBe(1); for (const h of [20, 72, 96]) expect(soreness(h)).toBeLessThan(1); });
  it('picks frames in range', () => { expect(pickStep(2)).toBe(STEPS - 1); expect(pickStep(-1)).toBe(0); });
});
