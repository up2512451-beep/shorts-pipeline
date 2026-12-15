import { describe, it, expect, vi } from 'vitest';
import { theme, loadFonts } from './theme';

describe('theme', () => {
  it('matches the approved Clean Clinical values', () => {
    expect(theme.color).toMatchObject({
      bg: '#05070B', ice: '#38BDF8', amber: '#F59E0B', bone: '#CBD5E1', quiet: '#94A3B8', grid: '#1E293B', white: '#FFFFFF',
    });
    expect(theme.hook).toMatchObject({ weight: 800, letterSpacing: '-0.02em', lineHeight: 1.05 });
    expect(theme.subheader).toMatchObject({ weight: 500, letterSpacing: '0.12em', textTransform: 'uppercase' });
    expect(theme.width).toBe(1080);
    expect(theme.height).toBe(1920);
    expect(theme.fps).toBe(30);
  });
});

describe('loadFonts', () => {
  it('rejects when a font fails to load', async () => {
    const ok = vi.fn(() => Promise.resolve());
    const bad = vi.fn(() => Promise.reject(new Error('network')));
    await expect(loadFonts([ok, bad])).rejects.toThrow(/font/i);
  });
  it('resolves when all fonts load', async () => {
    await expect(loadFonts([() => Promise.resolve()])).resolves.toBeUndefined();
  });
});

describe('platform safe zone (TikTok / Reels overlays)', () => {
  // TikTok and Reels draw the post caption, username and buttons over the bottom ~480 px and right ~120 px.
  const SAFE_BOTTOM = theme.height - 480, SAFE_RIGHT = theme.width - 120;
  it('keeps burned-in captions and callouts above the bottom overlay', () => {
    expect(theme.layout.captionBottom).toBeLessThanOrEqual(SAFE_BOTTOM);
    expect(theme.layout.calloutY + theme.mono.size + 10).toBeLessThanOrEqual(SAFE_BOTTOM);
  });
  it('keeps captions clear of the right-hand button column', () => {
    expect((theme.width + theme.caption.maxWidth) / 2).toBeLessThanOrEqual(SAFE_RIGHT);
  });
  it('keeps the visual area above the captions', () => {
    expect(theme.layout.visualBottom).toBeLessThanOrEqual(theme.layout.captionTop);
  });
});
