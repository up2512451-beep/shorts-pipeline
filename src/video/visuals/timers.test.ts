import { describe, it, expect } from 'vitest';
import { clockState, counterValue, decimalsOf } from './timers';
import { VisualSchema } from '../../episode/schema';

describe('clockState', () => {
  it('starts at zero', () => {
    expect(clockState(0, 30, 7, 300).elapsed).toBe(0);
  });
  it('runs in real time when the beat is long enough', () => {
    expect(clockState(60, 30, 7, 300).elapsed).toBeCloseTo(2, 5);
  });
  it('stops exactly on the target and stays there', () => {
    expect(clockState(250, 30, 7, 300).elapsed).toBe(7);
    expect(clockState(250, 30, 7, 300).done).toBe(true);
  });
  it('speeds up so a long time still finishes inside a short beat', () => {
    const s = clockState(Math.round(150 * 0.8), 30, 60, 150);
    expect(s.elapsed).toBe(60);
  });
  it('reports the frame it stops on', () => {
    expect(clockState(0, 30, 7, 300).stopFrame).toBe(210);
  });
  it('sweeps one full turn per dial period (10 s dial for short times)', () => {
    expect(clockState(75, 30, 7, 300).handDeg).toBeCloseTo(90, 5); // 2.5 s of a 10 s dial
    expect(clockState(0, 30, 45, 2000).dialSeconds).toBe(60);
  });
});

describe('counterValue', () => {
  it('counts from 0 up to the target and holds', () => {
    expect(counterValue(0, 30, 4.21)).toBe(0);
    expect(counterValue(200, 30, 4.21)).toBe(4.21);
  });
  it('eases out (more than half way at the half-time mark)', () => {
    expect(counterValue(15, 30, 100)).toBeGreaterThan(50);
  });
});

describe('decimalsOf', () => {
  it('keeps the decimals the script wrote', () => {
    expect(decimalsOf(4.21)).toBe(2);
    expect(decimalsOf(1600)).toBe(0);
  });
});

describe('schema', () => {
  it('accepts clock and counter visuals', () => {
    expect(VisualSchema.safeParse({ kind: 'clock', seconds: 7, label: 'One play' }).success).toBe(true);
    expect(VisualSchema.safeParse({ kind: 'counter', value: 4.21, unit: 's', label: '40-yard dash' }).success).toBe(true);
  });
  it('rejects a clock with no time', () => {
    expect(VisualSchema.safeParse({ kind: 'clock', seconds: 0, label: 'x' }).success).toBe(false);
  });
});
