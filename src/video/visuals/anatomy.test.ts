import { describe, it, expect } from 'vitest';
import { stingerPose, nervePath, pathLength } from './anatomy';
import { VisualSchema } from '../../episode/schema';

describe('stingerPose', () => {
  it('is neutral at rest and fully tipped/dropped at the end of the stretch', () => {
    expect(stingerPose(0)).toEqual({ tilt: 0, drop: 0 });
    const full = stingerPose(1);
    expect(full.tilt).toBeGreaterThan(15);
    expect(full.drop).toBeGreaterThan(0);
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

import { NECK_ARM as G, VERTEBRAE, clavicleY, HAND } from './anatomy';
describe('neck-arm proportions (Army ANSUR II + anatomy texts, see brain-sync/anatomy-reference.md)', () => {
  const headW = G.head.rx * 2, headH = G.head.ry * 2;
  it('tips the head 30-45° and drops the shoulder 0.1-0.2 head heights in a stinger', () => {
    const full = stingerPose(1);
    expect(full.tilt).toBeGreaterThanOrEqual(30);
    expect(full.tilt).toBeLessThanOrEqual(45);
    expect(full.drop / headH).toBeGreaterThanOrEqual(0.1);
    expect(full.drop / headH).toBeLessThanOrEqual(0.2);
  });
  it('makes the head 0.75 as wide as tall and the shoulders 2.7 head-widths apart', () => {
    expect(headW / headH).toBeCloseTo(0.75, 2);
    expect((G.shoulderR[0] - G.shoulderL[0]) / headW).toBeCloseTo(2.7, 1);
  });
  it('makes the neck 0.4-0.5 head heights long and 0.5-0.6 head widths wide', () => {
    const len = (G.notch[1] - G.chinY) / headH, wid = G.neckW / headW;
    expect(len).toBeGreaterThanOrEqual(0.4); expect(len).toBeLessThanOrEqual(0.5);
    expect(wid).toBeGreaterThanOrEqual(0.5); expect(wid).toBeLessThanOrEqual(0.6);
  });
  it('puts the shoulder tips about a quarter head below the chin, clavicles rising 10-15°', () => {
    expect((G.shoulderR[1] - G.chinY) / headH).toBeCloseTo(0.25, 1);
    const rise = (Math.atan2(G.notch[1] - G.shoulderR[1], G.shoulderR[0] - G.notch[0]) * 180) / Math.PI;
    expect(rise).toBeGreaterThanOrEqual(10); expect(rise).toBeLessThanOrEqual(15);
  });
  it('stacks 7 neck vertebrae that widen going down, C5-C6 just below the Adam\'s apple', () => {
    expect(VERTEBRAE).toHaveLength(7);
    for (let i = 1; i < 7; i++) { expect(VERTEBRAE[i].w).toBeGreaterThan(VERTEBRAE[i - 1].w); expect(VERTEBRAE[i].y).toBeGreaterThan(VERTEBRAE[i - 1].y); }
    expect(VERTEBRAE[4].y).toBeGreaterThan(G.adamsAppleY);
  });
  it('starts the nerves at C5-C6, runs them under the middle third of the clavicle, and ends on the thumb side', () => {
    const p = nervePath(stingerPose(0), 0);
    const c5 = VERTEBRAE[4].y, c6 = VERTEBRAE[5].y;
    expect(p[0][1]).toBeGreaterThanOrEqual(c5 - 2); expect(p[0][1]).toBeLessThanOrEqual(c6 + 2);
    const half = G.shoulderR[0] - G.notch[0];
    const under = p.filter(([x, y]) => x > G.notch[0] + half / 3 && x < G.notch[0] + (2 * half) / 3 && y > clavicleY(x, 0));
    expect(under.length).toBeGreaterThan(0);
    expect(p.at(-1)![0]).toBeGreaterThan(HAND.cx);
  });
});
