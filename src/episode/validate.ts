import type { Beat, Episode } from './schema';
export * from './schema';

export const MIN_WORDS = 90;
/** About 160 wpm (am_adam 1.0, same pace as Fable 0.88): 125-160 words = 51-60 s, the Shorts target since 2026-12-15. */
export const MAX_WORDS = 160;
/** Captions plus at most one more text layer per beat (research 2026-12-15: max 2 on screen at once). */
export const MAX_TEXT_LAYERS = 2;
export const MAX_HOOK_WORDS = 8;
/** Instagram-only Reels can run longer (Reels are recommended up to 3 min; we cap at 90 s ≈ 200 words). */
export const maxWordsFor = (platform: 'all' | 'instagram'): number => (platform === 'instagram' ? 200 : MAX_WORDS);
/** Length A/B test (Tim, 2026-12-20): 'short' Shorts run 30-40 s at ~160 wpm = 75-105 words. */
export const SHORT_MIN_WORDS = 75, SHORT_MAX_WORDS = 105;
export function wordRange(e: Pick<Episode, 'platform' | 'length'>): [number, number] {
  if ((e.platform ?? 'all') === 'instagram') return [MIN_WORDS, maxWordsFor('instagram')];
  return e.length === 'short' ? [SHORT_MIN_WORDS, SHORT_MAX_WORDS] : [MIN_WORDS, MAX_WORDS];
}
/** Hook visuals that put a moving body or a collision on screen from frame 0 (cold-open rule, 2026-12-20). */
export const OPENER_VISUALS = ['impact', 'scene', 'figure', 'anatomy', 'pitch', 'lift', 'bomb', 'kick', 'rudolph', 'dash', 'hang', 'calf', 'grip', 'abs', 'step', 'squat', 'hero'] as const;

const words = (s: string) => s.replace(/\*/g, '').split(/\s+/).filter(Boolean);

export function scriptWords(beats: Pick<Beat, 'line'>[]): string[] {
  return beats.flatMap((b) => words(b.line));
}

export function validateEpisode(e: Episode): string[] {
  const errors: string[] = [];
  const hookLen = words(e.hook).length;
  if (hookLen > MAX_HOOK_WORDS) errors.push(`hook has ${hookLen} words (max ${MAX_HOOK_WORDS})`);
  const n = scriptWords(e.beats).length;
  const [min, max] = wordRange(e);
  if (n < min || n > max) errors.push(`script has ${n} words (needs ${min}-${max})`);
  if (e.opener === 'closeup' && e.beats[0]) {
    const h = e.beats[0];
    if (!(OPENER_VISUALS as readonly string[]).includes(h.visual.kind))
      errors.push(`hook beat visual "${h.visual.kind}" can't open a Short: use ${OPENER_VISUALS.join(', ')} (a body or a hit, moving from frame 0)`);
    if (h.citation || h.stat) errors.push('hook beat: no citation or stat line (the cold open shows only the visual, one headline and captions)');
  }
  const sourced = new Set(e.sources.map((s) => s.beatId));
  for (const b of e.beats) if (b.claim && !sourced.has(b.id)) errors.push(`beat "${b.id}" makes a claim with no source`);
  for (const b of e.legacyLayers ? [] : e.beats) {
    const x = b as Beat & { headline?: string; stat?: unknown; citation?: unknown };
    const estimate = b.visual.kind === 'scene' && b.visual.estimate;
    const layers = 1 + [x.headline, x.stat, x.citation, estimate].filter(Boolean).length;
    if (layers > MAX_TEXT_LAYERS) errors.push(`beat "${b.id}" has ${layers} text layers (max ${MAX_TEXT_LAYERS}: captions + one of headline, stat, citation, estimate card)`);
  }
  if (e.ctaVariant === 'series' && (!e.series || !e.beats[e.beats.length - 1]?.follow || e.beats.slice(0, -1).some((b) => b.follow)))
    errors.push('ctaVariant "series" needs a series name and exactly one follow beat, the last one (so it can be cut for a long video)');
  const ids = e.beats.map((b) => b.id);
  if (new Set(ids).size !== ids.length) errors.push('beat ids must be unique');
  return errors;
}
