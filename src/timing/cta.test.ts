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
