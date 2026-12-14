import { describe, it, expect } from 'vitest';
import { forceArrow } from './forceArrow';
import { VisualSchema } from '../../episode/schema';

describe('force arrow direction', () => {
  it('points straight up by default (90°)', () => {
    const a = forceArrow(90, 1);
    expect(a.x2).toBeCloseTo(a.x1);
    expect(a.y2).toBeLessThan(a.y1);
  });
  it('points right for a horizontal force (0°)', () => {
    const a = forceArrow(0, 1);
    expect(a.y2).toBeCloseTo(a.y1);
    expect(a.x2).toBeGreaterThan(a.x1);
  });
  it('accepts an optional angleDeg on force visuals', () => {
    expect(VisualSchema.parse({ kind: 'force', label: 'Horizontal force', magnitude: 1, angleDeg: 0 })).toMatchObject({ angleDeg: 0 });
    expect(VisualSchema.parse({ kind: 'force', label: 'Lift', magnitude: 1 })).not.toHaveProperty('angleDeg');
  });
});

describe('force arrow framing', () => {
  it('keeps a horizontal arrow on screen (1080 wide)', () => {
    const a = forceArrow(0, 1);
    expect(a.x2).toBeLessThanOrEqual(1000);
    expect(a.bodyX - 170).toBeGreaterThanOrEqual(60);
  });
  it('puts the label clear of a horizontal shaft', () => {
    const a = forceArrow(0, 1);
    expect(a.label.y).toBeLessThan(a.y1 - 20);
  });
});
