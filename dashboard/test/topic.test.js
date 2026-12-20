import { describe, it, expect } from 'vitest';
import { topicEstimate, BENCHMARK_30D } from '../public/model.js';
import estimates from '../estimates.json';

describe('topicEstimate', () => {
  it('scores a famous-athlete US-sport Short above the starting point, with reasons', () => {
    const e = topicEstimate('youtube', { title: "Why you CAN'T score on Wemby", publishedAt: '2026-12-18T18:15:00Z' }, estimates.notes);
    expect(e.value).toBeGreaterThan(BENCHMARK_30D.youtube * 2);
    expect(e.factors.map((f) => f.id)).toEqual(expect.arrayContaining(['star', 'limit', 'slot', 'note']));
  });
  it('marks fiction what-ifs down on YouTube but up on Instagram', () => {
    const v = { title: 'Could you really run like Naruto?', publishedAt: '2026-12-15T23:00:00Z' };
    expect(topicEstimate('youtube', v).value).toBeLessThan(BENCHMARK_30D.youtube);
    expect(topicEstimate('instagram', v).value).toBeGreaterThan(BENCHMARK_30D.instagram);
  });
  it('stays at the starting point when nothing matches, and ignores bad regexes', () => {
    const e = topicEstimate('tiktok', { title: 'Why do sprinters start so low?' }, [{ match: '(', m: 2, why: 'broken' }]);
    expect(e.value).toBe(BENCHMARK_30D.tiktok);
    expect(e.factors).toEqual([]);
  });
  it('clamps extreme combinations', () => {
    const e = topicEstimate('youtube', { title: 'Why can\'t LeBron dunk on the NBA moon naruto anime?' }, [{ match: 'lebron', m: 5, why: 'x' }]);
    expect(e.mult).toBeLessThanOrEqual(3);
  });
});
