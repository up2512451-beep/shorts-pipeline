import type { Aligned } from '../timing/align';

export interface CaptionChunk { words: Aligned[]; from: number; to: number }

const ends = (w: string) => /[.,?!;:]$/.test(w);

/** A silence this long (s) splits captions: the word after it must not show early, and the caption before it clears. */
export const PAUSE = 0.7;

/** Group words into 2-4 word captions that never cross a beat and break after punctuation when possible. */
export function chunkCaptions(aligned: Aligned[], fps: number, maxWords = 4, maxChars = 18): CaptionChunk[] {
  const groups: Aligned[][] = [];
  let cur: Aligned[] = [];
  const flush = () => { if (cur.length) groups.push(cur); cur = []; };
  aligned.forEach((w, i) => {
    const text = [...cur, w].map((x) => x.word).join(' ');
    if (cur.length && (cur[0].beatId !== w.beatId || w.start - cur[cur.length - 1].end > PAUSE || cur.length >= maxWords || (text.length > maxChars && cur.length >= 2))) flush();
    cur.push(w);
    const next = aligned[i + 1];
    if (ends(w.word) && cur.length >= 2 && next && next.beatId === w.beatId) flush();
  });
  flush();
  // Fold a stray single word into its neighbour in the same beat when there's room.
  for (let i = 0; i < groups.length; i++) {
    const g = groups[i], next = groups[i + 1], prev = groups[i - 1];
    if (g.length !== 1) continue;
    const far = (a?: Aligned[], b?: Aligned[]) => !a || !b || b[0].start - a[a.length - 1].end > PAUSE;
    if (next && !far(g, next) && next[0].beatId === g[0].beatId && next.length < maxWords) { next.unshift(g[0]); groups.splice(i--, 1); }
    else if (prev && !far(prev, g) && prev[0].beatId === g[0].beatId && prev.length < maxWords) { prev.push(g[0]); groups.splice(i--, 1); }
  }
  return groups.map((words, i) => ({
    words,
    from: i === 0 ? 0 : Math.round(words[0].start * fps),
    to: i + 1 < groups.length && groups[i + 1][0].start - words.at(-1)!.end <= PAUSE ? Math.round(groups[i + 1][0].start * fps) : Math.round(words.at(-1)!.end * fps) + 8,
  }));
}

/** Rough width of Inter ExtraBold text: ~0.58 em per character. */
export const estimateWidth = (text: string, sizePx: number) => text.length * 0.58 * sizePx;

export function fitFontSize(text: string, maxWidthPx = 720, basePx = 88): number {
  return Math.min(basePx, Math.floor(maxWidthPx / (text.length * 0.58)));
}
