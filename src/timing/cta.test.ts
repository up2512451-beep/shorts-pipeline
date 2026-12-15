import { describe, it, expect } from 'vitest';
import { ctaOpacity, CTA_SECONDS } from './cta';

describe('end call-to-action timing', () => {
  const fps = 30, total = 1200;
  it('is hidden before the last few seconds', () => {
    expect(ctaOpacity(total - CTA_SECONDS * fps - 1, total, fps)).toBe(0);
  });
  it('is fully shown by the final second', () => {
    expect(ctaOpacity(total - fps, total, fps)).toBe(1);
  });
  it('lasts about two and a half seconds', () => {
    expect(CTA_SECONDS).toBeGreaterThanOrEqual(2);
    expect(CTA_SECONDS).toBeLessThanOrEqual(3);
  });
});

import { midCtaOpacity, MID_CTA_SECONDS } from './cta';
import { EpisodeSchema } from '../episode/schema';

describe('mid-video follow CTA (A/B variant)', () => {
  const fps = 30;
  it('shows only inside its window at the start of the peak beat', () => {
    const from = 600;
    expect(midCtaOpacity(from - 1, from, fps)).toBe(0);
    expect(midCtaOpacity(from + 15, from, fps)).toBe(1);
    expect(midCtaOpacity(from + Math.round(MID_CTA_SECONDS * fps) + 10, from, fps)).toBe(0);
  });
  it('episodes default to the end-card variant and accept "mid"', () => {
    const base = JSON.parse(require('fs').readFileSync('episodes/_fixture/episode.json', 'utf8'));
    expect(EpisodeSchema.parse(base).ctaVariant).toBe('end');
    expect(EpisodeSchema.parse({ ...base, ctaVariant: 'mid' }).ctaVariant).toBe('mid');
  });
});
