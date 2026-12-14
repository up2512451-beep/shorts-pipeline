import { describe, it, expect } from 'vitest';
import { alignWords, normalizeToken } from './align';
import type { Beat } from '../episode/validate';

const beat = (id: string, line: string): Beat => ({ id, line, visual: { kind: 'title' }, claim: false });
const heard = (words: string[], step = 0.5) => words.map((word, i) => ({ word, start: i * step, end: i * step + step * 0.9 }));

describe('normalizeToken', () => {
  it('expands numbers with commas', () => {
    expect(normalizeToken('5,000')).toEqual(['five', 'thousand']);
  });
  it('maps symbols and units', () => {
    expect(normalizeToken('τ')).toEqual(['tau']);
    expect(normalizeToken('mph')).toEqual(['miles', 'per', 'hour']);
    expect(normalizeToken('Strong?')).toEqual(['strong']);
  });
});

describe('alignWords', () => {
  it('aligns numbers spoken as words', () => {
    const out = alignWords([beat('a', '5,000 mph')], heard(['five', 'thousand', 'miles', 'per', 'hour']));
    expect(out).toHaveLength(2);
    expect(out[0]).toMatchObject({ word: '5,000', start: 0 });
    expect(out[1].end).toBeCloseTo(2 + 0.45);
  });
  it('aligns when whisper writes digits', () => {
    const out = alignWords([beat('a', 'In 1518 people danced')], heard(['In', '1518,', 'people', 'danced.']));
    expect(out.map((w) => w.start)).toEqual([0, 0.5, 1, 1.5]);
  });
  it('aligns symbol tokens', () => {
    const out = alignWords([beat('a', 'τ = F × d')], heard(['tau', 'equals', 'F', 'times', 'd']));
    expect(out.map((w) => w.start)).toEqual([0, 0.5, 1, 1.5, 2]);
  });
  it('gives every script word a time even when whisper drops one', () => {
    const out = alignWords([beat('a', 'one two three four')], [
      { word: 'one', start: 0, end: 0.4 }, { word: 'two', start: 0.5, end: 0.9 }, { word: 'four', start: 1.5, end: 1.9 },
    ]);
    expect(out).toHaveLength(4);
    expect(out[2].start).toBeGreaterThanOrEqual(0.9);
    expect(out[2].end).toBeLessThanOrEqual(1.5);
  });
  it('marks key words and beat ids', () => {
    const out = alignWords([beat('a', 'Why so *scary*'), beat('b', 'Short levers')], heard(['Why', 'so', 'scary', 'Short', 'levers']));
    expect(out.map((w) => [w.word, w.key, w.beatId])).toEqual([
      ['Why', false, 'a'], ['so', false, 'a'], ['scary', true, 'a'], ['Short', false, 'b'], ['levers', false, 'b'],
    ]);
  });
});
