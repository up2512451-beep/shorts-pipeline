import { describe, it, expect } from 'vitest';
import { beatFrames, checkDuration } from './beats';
import type { Aligned } from './align';
import type { Beat } from '../episode/validate';

const beat = (id: string): Beat => ({ id, line: 'x', visual: { kind: 'title' }, claim: false });
const w = (beatId: string, start: number, end: number): Aligned => ({ word: 'x', key: false, beatId, start, end });

describe('beatFrames', () => {
  it('covers the whole video with no gaps', () => {
    const frames = beatFrames([w('a', 0.1, 0.5), w('a', 0.6, 1), w('b', 1.2, 2), w('c', 2.1, 3)], [beat('a'), beat('b'), beat('c')], 3.25, 30);
    expect(frames[0].from).toBe(0);
    for (let i = 1; i < frames.length; i++) expect(frames[i].from).toBe(frames[i - 1].from + frames[i - 1].duration);
    const last = frames.at(-1)!;
    expect(last.from + last.duration).toBe(Math.round(3.25 * 30));
    expect(frames[1].from).toBe(Math.round(1.2 * 30));
  });
});

describe('checkDuration', () => {
  it('rejects 64 s', () => expect(checkDuration(64)).toMatch(/64/));
  it('accepts 55 s (the 51-60 s target)', () => expect(checkDuration(55)).toBeNull());
  it('rejects 25 s', () => expect(checkDuration(25)).not.toBeNull());
  it('accepts 40 s', () => expect(checkDuration(40)).toBeNull());
});
