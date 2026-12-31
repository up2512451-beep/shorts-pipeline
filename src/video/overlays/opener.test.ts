import { describe, it, expect } from 'vitest';
import { openerZoom, openerTransform, openerFocus, OPENER_ZOOM, OPENER_TARGET, OPENER_SNAP_FRAMES } from './opener';

describe('cold open camera', () => {
  it('is already moving on frame 0 (punch-in snaps back, then a slow push)', () => {
    expect(openerZoom(0, 90)).toBeCloseTo(OPENER_ZOOM.punch);
    expect(openerZoom(1, 90)).toBeLessThan(openerZoom(0, 90));
    expect(openerZoom(OPENER_SNAP_FRAMES, 90)).toBeCloseTo(OPENER_ZOOM.settle);
    expect(openerZoom(60, 90)).toBeGreaterThan(openerZoom(OPENER_SNAP_FRAMES, 90));
    expect(openerZoom(500, 90)).toBeCloseTo(OPENER_ZOOM.end);
  });
  it('fills the frame: the subject is drawn at least 1.8x the old size', () => {
    for (const f of [0, 5, 20, 80]) expect(openerZoom(f, 90)).toBeGreaterThanOrEqual(1.8);
  });
  it('puts the focus point on the target', () => {
    const t = openerTransform(30, 90, [500, 300]);
    expect(t.x + 500 * t.zoom).toBeCloseTo(OPENER_TARGET[0]);
    expect(t.y + 300 * t.zoom).toBeCloseTo(OPENER_TARGET[1]);
  });
  it('centres a figure on its highlighted part (head sits high on the stage)', () => {
    const head = openerFocus({ kind: 'figure', pose: 'stand', highlight: 'head', label: 'Chin' });
    const knees = openerFocus({ kind: 'figure', pose: 'stand', highlight: 'knees', label: 'Knees' });
    expect(head[1]).toBeLessThan(knees[1]);
  });
});
