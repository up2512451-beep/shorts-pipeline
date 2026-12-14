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
