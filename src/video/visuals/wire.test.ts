import { describe, it, expect } from 'vitest';
import { ellipsoidRings, buildIn, project, sphereLines } from './wire';

describe('ellipsoidRings', () => {
  it('returns n rings symmetric about y=0 with the widest at rx', () => {
    const rings = ellipsoidRings(36, 88, 7);
    expect(rings).toHaveLength(7);
    expect(Math.max(...rings.map((r) => r.rx))).toBeCloseTo(36);
    rings.forEach((r, i) => {
      const mirror = rings[rings.length - 1 - i];
      expect(r.y).toBeCloseTo(-mirror.y);
      expect(r.rx).toBeCloseTo(mirror.rx);
    });
  });
});

describe('buildIn', () => {
  it('clamps to 0..1 and never goes backwards', () => {
    const vals = [-10, 0, 5, 10, 15, 20, 40].map((f) => buildIn(f, 0, 20));
    expect(vals[0]).toBe(0);
    expect(vals.at(-1)).toBe(1);
    for (let i = 1; i < vals.length; i++) expect(vals[i]).toBeGreaterThanOrEqual(vals[i - 1]);
  });
});

describe('project', () => {
  it('maps the origin to the centre and rotates x into depth at 90°', () => {
    expect(project([0, 0, 0], 0, 0)).toEqual([0, 0]);
    const [x] = project([100, 0, 0], Math.PI / 2, 0);
    expect(Math.abs(x)).toBeLessThan(1e-6);
  });
  it('makes nearer points look bigger', () => {
    const [near] = project([100, 0, 200], 0, 0);
    const [far] = project([100, 0, -200], 0, 0);
    expect(near).toBeGreaterThan(far);
  });
});

describe('sphereLines', () => {
  it('builds latitude and longitude lines of points on the sphere', () => {
    const lines = sphereLines(50, 5, 6);
    expect(lines).toHaveLength(11);
    for (const line of lines) for (const [x, y, z] of line) expect(Math.hypot(x, y, z)).toBeCloseTo(50);
  });
});
