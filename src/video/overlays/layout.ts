/** Pure layout and timing helpers for the reference-Reel text layers (chapter tag, headline, stat, stamp, spine). */
import type { Aligned } from '../../timing/align';
import { theme } from '../theme';

/** The headline block (chapter tag + 1-2 line headline + stat line) ends here; visuals start below it. */
/** Headline sits under the chapter tag (theme.layout.subheaderY = safe top 240, 30 px tall). */
export const HEADLINE_TOP = 285;
export const HEADLINE_BOTTOM = 465;

const norm = (w: string) => w.toLowerCase().replace(/[^a-z0-9%]/g, '');

/** Frame at which `word` is first spoken inside beat `beatId`, or null. */
export function wordFrame(aligned: Aligned[], beatId: string, word: string, fps: number): number | null {
  const target = norm(word);
  const hit = aligned.find((a) => a.beatId === beatId && norm(a.word) === target);
  return hit ? Math.round(hit.start * fps) : null;
}

/** Music level (0-1) around a pause: fades out after the word `from` ends and comes back as the word `to` is said. */
export function hushLevel(sec: number, words: Aligned[], [from, to]: [string, string]): number {
  const a = words.find((w) => norm(w.word) === norm(from)), b = words.find((w) => norm(w.word) === norm(to));
  if (!a || !b) return 1;
  const down = (sec - a.end) / 0.25, up = (sec - b.end) / 0.4;
  return Math.max(0, Math.min(1, Math.max(1 - Math.max(0, down), up)));
}

export type StepState = 'done' | 'active' | 'locked';

/** Progress-spine chips: steps before `current` are done, `current` is active, the rest are locked. */
export function spineStatus(total: number, current: number | undefined): StepState[] {
  return Array.from({ length: total }, (_, i) => {
    if (current === undefined) return 'locked';
    if (i + 1 < current) return 'done';
    return i + 1 === current ? 'active' : 'locked';
  });
}

/** Where the beat visual goes: full area, or below the headline block (scaled to fit) when a headline is shown. */
export function visualBox(hasHeadline: boolean): { top: number; height: number; scale: number; offsetY: number } {
  const full = theme.layout.visualBottom - theme.layout.visualTop;
  if (!hasHeadline) return { top: theme.layout.visualTop, height: full, scale: 1, offsetY: 0 };
  const top = HEADLINE_BOTTOM, height = theme.layout.visualBottom - 60 - top; // leave room for the spine strip
  // the 1040-tall stage keeps ~60 px of empty margin top and bottom: crop it so the drawing fills the box
  const scale = height / 920;
  return { top, height, scale, offsetY: -60 * scale };
}
