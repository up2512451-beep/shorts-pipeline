import { describe, it, expect } from 'vitest';
import { liftPose, liftCues, hookK, strengthAt, weightAt, GANT, GIANT, SIZE, BULK, BASE, HOOK, LAND, LIFT_SHOTS } from './lifter';
import { poseJoints } from './figure';

const dist = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const KS = Array.from({ length: 21 }, (_, i) => i / 20);
const PLATE_R = 134;

describe('deadlift', () => {
  it('keeps the standing athlete\'s arm and torso lengths', () => {
    const ref = poseJoints('stand');
    for (const k of KS) for (const [a, b] of [['pelvis', 'neck'], ['neck', 'head'], ['shoulderL', 'elbowL'], ['elbowL', 'wristL'], ['elbowR', 'wristR']]) expect(dist(liftPose(k).joints[a], liftPose(k).joints[b])).toBeCloseTo(dist(ref[a], ref[b]), 3);
  });
  it('raises the bar the whole way, starting with the plates about on the floor', () => {
    const h = KS.map((k) => { const p = liftPose(k); return p.floor - p.bar[1]; });
    for (let i = 1; i < h.length; i++) expect(h[i]).toBeGreaterThan(h[i - 1]);
    expect(Math.abs(h[0] - PLATE_R)).toBeLessThan(30);
    expect(h[20]).toBeGreaterThan(330);
  });
  it('reaches lockout on the hook\'s lock frame', () => { expect(hookK(HOOK.lock)).toBe(1); expect(hookK(0)).toBeLessThan(0.15); });
});

describe('the numbers behind the pictures', () => {
  it('five of Gant and two and a half of the giant', () => {
    expect(GANT.lift / GANT.weight).toBeCloseTo(5, 1); expect(GIANT.lift / GIANT.weight).toBeCloseTo(2.55, 1);
    expect(LAND.five).toHaveLength(5); expect(LAND.mass).toHaveLength(8);
  });
  it('draws the giant at his real height and weight ratio', () => { expect(SIZE * (SIZE * BULK / BASE) ** 2).toBeCloseTo(GIANT.weight / GANT.weight, 5); });
  it('doubling height gives 4x strength and 8x weight', () => { expect(strengthAt(2)).toBe(4); expect(weightAt(2)).toBe(8); });
  it('keeps every sound inside its beat', () => { for (const s of LIFT_SHOTS) for (const c of liftCues(s, 90)) { expect(c.at).toBeGreaterThanOrEqual(0); expect(c.at).toBeLessThan(90); } });
});
