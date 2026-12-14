import { describe, it, expect } from 'vitest';
import { beatOpacity, FADE_FRAMES } from './transition';

describe('beatOpacity', () => {
  it('fades in at the start of a beat', () => {
    expect(beatOpacity(0, 90)).toBe(0);
    expect(beatOpacity(FADE_FRAMES, 90)).toBe(1);
  });
  it('stays visible through the beat and fades out after it ends, overlapping the next', () => {
    expect(beatOpacity(89, 90)).toBe(1);
    expect(beatOpacity(90 + FADE_FRAMES / 2, 90)).toBeCloseTo(0.5, 1);
    expect(beatOpacity(90 + FADE_FRAMES, 90)).toBe(0);
  });
  it('lets the first beat start fully visible', () => {
    expect(beatOpacity(0, 90, true)).toBe(1);
  });
  it('uses a fade long enough to read as a transition, not a cut', () => {
    expect(FADE_FRAMES).toBeGreaterThanOrEqual(10);
  });
});
