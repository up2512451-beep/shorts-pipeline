import { describe, it, expect } from 'vitest';
import { stingerPose, nervePath, pathLength } from './anatomy';
import { VisualSchema } from '../../episode/schema';

describe('stingerPose', () => {
  it('is neutral at rest and fully tipped/dropped at the end of the stretch', () => {
    expect(stingerPose(0)).toEqual({ tilt: 0, drop: 0 });
    const full = stingerPose(1);
    expect(full.tilt).toBeGreaterThan(15);
    expect(full.drop).toBeGreaterThan(40);
  });
});
describe('nervePath', () => {
  it('gets longer as the head tips away and the shoulder drops (the stretch)', () => {
    const rest = pathLength(nervePath(stingerPose(0), 0));
    const half = pathLength(nervePath(stingerPose(0.5), 0));
    const full = pathLength(nervePath(stingerPose(1), 0));
    expect(half).toBeGreaterThan(rest);
    expect(full).toBeGreaterThan(half);
  });
  it('runs from the neck down to the hand', () => {
    const p = nervePath(stingerPose(0), 0);
    expect(p[0][1]).toBeLessThan(p.at(-1)![1]);
    expect(p.at(-1)![1]).toBeGreaterThan(800);
  });
});
describe('schema', () => {
  it('accepts an anatomy close-up', () => {
    expect(VisualSchema.safeParse({ kind: 'anatomy', region: 'neck-arm', action: 'stretch', label: 'Nerves stretch' }).success).toBe(true);
    expect(VisualSchema.safeParse({ kind: 'anatomy', region: 'knee', label: 'x' }).success).toBe(false);
  });
});
