import type { Beat, Episode } from './schema';
export * from './schema';

export const MIN_WORDS = 90;
export const MAX_WORDS = 120;
export const MAX_HOOK_WORDS = 8;

const words = (s: string) => s.replace(/\*/g, '').split(/\s+/).filter(Boolean);

export function scriptWords(beats: Pick<Beat, 'line'>[]): string[] {
  return beats.flatMap((b) => words(b.line));
}

export function validateEpisode(e: Episode): string[] {
  const errors: string[] = [];
  const hookLen = words(e.hook).length;
  if (hookLen > MAX_HOOK_WORDS) errors.push(`hook has ${hookLen} words (max ${MAX_HOOK_WORDS})`);
  const n = scriptWords(e.beats).length;
  if (n < MIN_WORDS || n > MAX_WORDS) errors.push(`script has ${n} words (needs ${MIN_WORDS}-${MAX_WORDS})`);
  const sourced = new Set(e.sources.map((s) => s.beatId));
  for (const b of e.beats) if (b.claim && !sourced.has(b.id)) errors.push(`beat "${b.id}" makes a claim with no source`);
  const ids = e.beats.map((b) => b.id);
  if (new Set(ids).size !== ids.length) errors.push('beat ids must be unique');
  return errors;
}
