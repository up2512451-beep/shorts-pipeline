import { describe, it, expect } from 'vitest';
import { growthShape, baseline, vsEstimate, trend, viewsAt, estimatedCurve, futureSlots, accountSeries, HOUR, DAY, BENCHMARK_30D } from '../public/model.js';

const NOW = Date.parse('2026-12-19T00:00:00Z');
const iso = (t) => new Date(t).toISOString();

describe('growthShape', () => {
  it('is 0 at posting, 1 at 30 days, and rises', () => {
    expect(growthShape(0)).toBe(0);
    expect(growthShape(720)).toBeCloseTo(1, 10);
    expect(growthShape(24)).toBeGreaterThan(growthShape(6));
    expect(growthShape(24)).toBeLessThan(1);
  });
});

describe('baseline', () => {
  it('uses the benchmark with fewer than 3 Shorts at least 12 h old', () => {
    const b = baseline('youtube', [{ publishedAt: iso(NOW - 2 * HOUR), views: 100 }], NOW);
    expect(b).toEqual({ value: BENCHMARK_30D.youtube, source: 'benchmark', n: 0 });
  });
  it('uses the median of own Shorts scaled to 30 days', () => {
    const vids = [24, 48, 72].map((h, i) => ({ publishedAt: iso(NOW - h * HOUR), views: 500 * growthShape(h) * (i + 1) }));
    const b = baseline('youtube', vids, NOW);
    expect(b.source).toBe('own');
    expect(b.own).toBeCloseTo(1000, 6);
    // 3 Shorts: weight 3/8 on own data, 5/8 on the 1,300 benchmark
    expect(b.value).toBeCloseTo(Math.exp((3 / 8) * Math.log(1000) + (5 / 8) * Math.log(1300)), 6);
  });
});

describe('vsEstimate', () => {
  it('labels a Short at twice its estimate as well ahead', () => {
    const v = { publishedAt: iso(NOW - DAY), views: 2 * 1000 * growthShape(24) };
    const r = vsEstimate(v, 1000, NOW);
    expect(r.ratio).toBeCloseTo(2, 6);
    expect(r.label).toBe('Well ahead');
    expect(r.tone).toBe('good');
  });
  it('calls a Short under an hour old too new', () => {
    expect(vsEstimate({ publishedAt: iso(NOW - 0.5 * HOUR), views: 3 }, 1000, NOW).label).toBe('Too new');
  });
});

describe('viewsAt', () => {
  const s = [[0, 0], [10, 100], [20, 150]];
  it('interpolates and clamps to the last point', () => {
    expect(viewsAt(s, 5)).toBe(50);
    expect(viewsAt(s, 15)).toBe(125);
    expect(viewsAt(s, 99)).toBe(150);
    expect(viewsAt(s, -1)).toBe(null);
  });
});

describe('trend', () => {
  const pub = NOW - 4 * DAY;
  const video = { publishedAt: iso(pub), views: 1000, avgViewPct: 63 };
  const ctx = { platform: 'youtube', base30: 800, baseSource: 'own', medians: { avgViewPct: 40 } };
  it('spots acceleration and explains it with retention', () => {
    const series = [[NOW - 48 * HOUR, 400], [NOW - 24 * HOUR, 600], [NOW, 1000]];
    const t = trend(video, series, ctx, NOW);
    expect(t.phase).toBe('Accelerating');
    expect(t.gained).toBe(400);
    expect(t.text).toContain('Gained 400 views in the last 24 hours, 2.0x the 24 hours before.');
    expect(t.text).toContain('watch more of it than usual (63% vs 40% typical)');
  });
  it('calls a flat old Short stalled', () => {
    const series = [[NOW - 48 * HOUR, 1000], [NOW - 24 * HOUR, 1000], [NOW, 1000]];
    expect(trend(video, series, ctx, NOW).phase).toBe('Stalled');
  });
  it('says too new for a fresh Short', () => {
    const t = trend({ publishedAt: iso(NOW - HOUR), views: 5 }, [], ctx, NOW);
    expect(t.phase).toBe('Just posted');
  });
});

describe('estimatedCurve and futureSlots', () => {
  it('adds every Short posted by each step', () => {
    const c = estimatedCurve(1000, [NOW - 720 * HOUR, NOW - 720 * HOUR], NOW - 720 * HOUR, NOW, 2);
    expect(c[0][1]).toBe(0);
    expect(c[2][1]).toBeCloseTo(2000, 6);
  });
  it('lists the next UK slots after now (winter = UTC)', () => {
    const now = Date.parse('2026-12-19T14:00:00Z');
    const s = futureSlots(now, ['13:00', '18:00'], 1).map((t) => new Date(t).toISOString());
    expect(s).toEqual(['2026-12-19T18:00:00.000Z', '2026-12-20T13:00:00.000Z', '2026-12-20T18:00:00.000Z']);
  });
  it('shifts slots by an hour in British Summer Time', () => {
    const now = Date.parse('2027-07-01T00:00:00Z');
    expect(new Date(futureSlots(now, ['13:00'], 0)[0]).toISOString()).toBe('2027-07-01T12:00:00.000Z');
  });
});

describe('accountSeries', () => {
  it('sums views across videos, treating not-yet-posted as 0', () => {
    const h = [[[0, 0], [10, 100]], [[5, 0], [10, 50]]];
    expect(accountSeries(h, [0, 10])).toEqual([[0, 0], [10, 150]]);
  });
});
