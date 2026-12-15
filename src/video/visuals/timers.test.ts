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

import { niceMax, gaugeFraction, impactState } from './timers';

describe('niceMax', () => {
  it('picks a round dial maximum with headroom', () => {
    expect(niceMax(23.24)).toBe(30);
    expect(niceMax(9)).toBe(10);
    expect(niceMax(95)).toBe(120);
  });
});

describe('gaugeFraction', () => {
  it('starts at 0, overshoots a little, then settles exactly on the value', () => {
    expect(gaugeFraction(0, 30, 0.5)).toBe(0);
    const peak = Math.max(...Array.from({ length: 60 }, (_, f) => gaugeFraction(f, 30, 0.5)));
    expect(peak).toBeGreaterThan(0.5);
    expect(peak).toBeLessThan(0.56);
    expect(gaugeFraction(90, 30, 0.5)).toBe(0.5);
  });
});

describe('impactState', () => {
  it('closes the gap, stops dead at contact and flashes once', () => {
    const before = impactState(10, 30, 240), at = impactState(before.contactFrame, 30, 240);
    expect(before.flash).toBe(0);
    expect(before.shake).toBe(0);
    expect(at.approach).toBe(1);
    expect(at.flash).toBe(1);
    const later = impactState(at.contactFrame + 12, 30, 240);
    expect(later.approach).toBe(1);
    expect(later.flash).toBe(0);
    expect(later.shake).toBe(0);
  });
  it('makes contact within the first 1.2 s', () => {
    expect(impactState(0, 30, 600).contactFrame).toBeLessThanOrEqual(36);
  });
});

import { clockDigits, counterText } from './timers';
describe('clockDigits', () => {
  it('shows as many decimals as the target needs (at least one)', () => {
    expect(clockDigits(4.44, 4.44)).toBe('4.44');
    expect(clockDigits(2.1, 4.44)).toBe('2.10');
    expect(clockDigits(7, 7)).toBe('7.0');
  });
});
describe('counterText', () => {
  it('honours explicit decimals so 5.10 stays 5.10', () => {
    expect(counterText(5.1, 5.1, 2)).toBe('5.10');
    expect(counterText(4.21, 4.21)).toBe('4.21');
    expect(counterText(1600, 1600)).toBe('1600');
  });
});
