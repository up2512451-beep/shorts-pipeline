import { z } from 'zod';
import { BeatSchema, type Beat } from '../episode/schema';
import { scriptWords } from '../episode/validate';
import type { BeatFrame } from '../timing/beats';

/** A long-form YouTube deep dive (16:9, ~8 min): a cold open plus chapters, each a list of the same beats Shorts use. */
export const LongEpisodeSchema = z.object({
  id: z.string(),
  title: z.string().min(1),
  hook: z.string().min(1),
  chapters: z.array(z.object({ title: z.string().min(1), beats: z.array(BeatSchema).min(1) })).min(1),
  sources: z.array(z.object({ beatId: z.string(), url: z.string().url(), note: z.string() })),
  description: z.string(),
  pinnedComment: z.string(),
});
export type LongEpisode = z.infer<typeof LongEpisodeSchema>;
export interface ChapterStart { beatId: string; title: string }

export const MIN_WORDS = 900, MAX_WORDS = 1600, MIN_CHAPTERS = 3, MIN_BEATS_PER_CHAPTER = 2;
export const MIN_SECONDS = 300, MAX_SECONDS = 660;

export function flattenChapters(e: LongEpisode): { beats: Beat[]; chapterStarts: ChapterStart[] } {
  return {
    beats: e.chapters.flatMap((c) => c.beats),
    chapterStarts: e.chapters.map((c) => ({ beatId: c.beats[0].id, title: c.title })),
  };
}

export function validateLong(e: LongEpisode): string[] {
  const errors: string[] = [];
  const { beats } = flattenChapters(e);
  const n = scriptWords(beats).length;
  if (n < MIN_WORDS || n > MAX_WORDS) errors.push(`script has ${n} words (needs ${MIN_WORDS}-${MAX_WORDS})`);
  if (e.chapters.length < MIN_CHAPTERS) errors.push(`only ${e.chapters.length} chapters (needs at least ${MIN_CHAPTERS})`);
  e.chapters.forEach((c) => { if (c.beats.length < MIN_BEATS_PER_CHAPTER) errors.push(`chapter "${c.title}" has ${c.beats.length} beats (needs ${MIN_BEATS_PER_CHAPTER}+)`); });
  const sourced = new Set(e.sources.map((s) => s.beatId));
  for (const b of beats) if (b.claim && !sourced.has(b.id)) errors.push(`beat "${b.id}" makes a claim with no source`);
  const ids = beats.map((b) => b.id);
  if (new Set(ids).size !== ids.length) errors.push('beat ids must be unique');
  return errors;
}

const stamp = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;

/** YouTube chapter list for the description: first entry must be 0:00. */
export function chapterMarkers(starts: ChapterStart[], frames: BeatFrame[], fps: number): string {
  return starts.map((c, i) => {
    const f = frames.find((b) => b.beatId === c.beatId);
    return `${i === 0 ? '0:00' : stamp((f?.from ?? 0) / fps)} ${c.title}`;
  }).join('\n');
}

export function checkLongDuration(totalSec: number): string | null {
  return totalSec < MIN_SECONDS || totalSec > MAX_SECONDS ? `voice runs ${totalSec.toFixed(0)} s (needs ${MIN_SECONDS}-${MAX_SECONDS} s)` : null;
}

/** Each chapter gets its own framing so videos don't read as one repeated template. */
export function chapterLayout(i: number): { side: 'left' | 'right'; zoom: number; drift: number } {
  const presets = [
    { side: 'right' as const, zoom: 1.0, drift: 0.02 },
    { side: 'left' as const, zoom: 1.08, drift: -0.02 },
    { side: 'right' as const, zoom: 0.94, drift: -0.015 },
    { side: 'left' as const, zoom: 1.02, drift: 0.025 },
  ];
  return presets[i % presets.length];
}

/** Frames the chapter card covers before the visual underneath is clearly visible. */
export const CARD_HOLD_FRAMES = 65;

/** The clock a beat's visual animates on: chapter-opening beats wait for the chapter card to clear. */
export function visualClock(local: number, duration: number, opensChapter: boolean): { frame: number; duration: number } {
  if (!opensChapter) return { frame: local, duration };
  return { frame: Math.max(0, local - CARD_HOLD_FRAMES), duration: Math.max(1, duration - CARD_HOLD_FRAMES) };
}
