export const theme = {
  width: 1080,
  height: 1920,
  fps: 30,
  color: {
    bg: '#05070B', ice: '#38BDF8', amber: '#F59E0B', bone: '#CBD5E1', quiet: '#94A3B8', grid: '#1E293B', white: '#FFFFFF',
  },
  font: { sans: "'Inter', sans-serif", mono: "'IBM Plex Mono', monospace" },
  hook: { weight: 800, letterSpacing: '-0.02em', lineHeight: 1.05, size: 96 },
  caption: { weight: 800, letterSpacing: '-0.02em', lineHeight: 1.05, size: 88, maxWidth: 960 },
  subheader: { weight: 500, letterSpacing: '0.12em', textTransform: 'uppercase' as const, size: 30 },
  mono: { weight: 400, size: 40 },
  layout: { subheaderY: 120, visualTop: 360, visualBottom: 1400, captionTop: 1450, captionBottom: 1650, calloutY: 1700, padX: 60 },
} as const;

export type FontLoader = () => Promise<unknown>;

/** Wait for every font; reject loudly so a render never silently falls back to a system font. */
export async function loadFonts(loaders: FontLoader[]): Promise<void> {
  try {
    await Promise.all(loaders.map((l) => l()));
  } catch (err) {
    throw new Error(`font failed to load: ${(err as Error).message}`);
  }
}
