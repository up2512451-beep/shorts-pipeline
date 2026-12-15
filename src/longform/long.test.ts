import { describe, it, expect } from 'vitest';
import { LongEpisodeSchema, flattenChapters, validateLong, chapterMarkers, checkLongDuration, chapterLayout } from './long';

const beat = (id: string, words: number, claim = false) => ({ id, line: Array(words).fill('word').join(' '), visual: { kind: 'title' as const }, claim });
const make = (chapterWords: number[][]) => LongEpisodeSchema.parse({
  id: 'x', title: 'T', hook: 'Hook here', description: 'd', pinnedComment: 'q?', sources: [],
  chapters: chapterWords.map((ws, c) => ({ title: `Ch ${c}`, beats: ws.map((w, b) => beat(`c${c}b${b}`, w)) })),
});

describe('long-form episodes', () => {
  it('flattens chapters into beats and remembers where each chapter starts', () => {
    const f = flattenChapters(make([[10, 10], [10, 10], [10, 10]]));
    expect(f.beats.map((b) => b.id)).toEqual(['c0b0', 'c0b1', 'c1b0', 'c1b1', 'c2b0', 'c2b1']);
    expect(f.chapterStarts).toEqual([{ beatId: 'c0b0', title: 'Ch 0' }, { beatId: 'c1b0', title: 'Ch 1' }, { beatId: 'c2b0', title: 'Ch 2' }]);
  });
  it('needs 900-1600 words, at least 3 chapters and 2 beats per chapter', () => {
    expect(validateLong(make([[150, 150], [150, 150], [150, 150]]))).toEqual([]);
    expect(validateLong(make([[100, 100], [100, 100], [100, 100]])).join()).toMatch(/words/);
    expect(validateLong(make([[300, 300], [300, 300]])).join()).toMatch(/chapters/);
    expect(validateLong(make([[450], [450], [450]])).join()).toMatch(/beats/);
  });
  it('writes YouTube chapter markers starting at 0:00', () => {
    const m = chapterMarkers([{ beatId: 'a', title: 'Cold open' }, { beatId: 'b', title: 'Speed' }, { beatId: 'c', title: 'Impact' }],
      [{ beatId: 'a', from: 0, duration: 900 }, { beatId: 'b', from: 2190, duration: 100 }, { beatId: 'c', from: 4500, duration: 100 }], 30);
    expect(m).toBe('0:00 Cold open\n1:13 Speed\n2:30 Impact');
  });
  it('accepts 5-11 minute voice tracks only', () => {
    expect(checkLongDuration(480)).toBeNull();
    expect(checkLongDuration(200)).toMatch(/needs/);
    expect(checkLongDuration(700)).toMatch(/needs/);
  });
  it('varies the layout from chapter to chapter', () => {
    expect(chapterLayout(0).side).not.toBe(chapterLayout(1).side);
    expect(new Set([0, 1, 2, 3].map((i) => JSON.stringify(chapterLayout(i)))).size).toBe(4);
  });
});

import { visualClock, CARD_HOLD_FRAMES } from './long';
describe('visualClock', () => {
  it('leaves ordinary beats alone', () => {
    expect(visualClock(40, 300, false)).toEqual({ frame: 40, duration: 300 });
  });
  it('holds a chapter-opening visual at frame 0 until the chapter card has gone', () => {
    expect(visualClock(30, 300, true).frame).toBe(0);
    expect(visualClock(CARD_HOLD_FRAMES + 12, 300, true)).toEqual({ frame: 12, duration: 300 - CARD_HOLD_FRAMES });
  });
});
