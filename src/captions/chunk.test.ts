import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { chunkCaptions, fitFontSize, estimateWidth } from './chunk';
import type { Aligned } from '../timing/align';

const props = JSON.parse(readFileSync('episodes/_fixture/props.json', 'utf8'));
const aligned: Aligned[] = props.aligned;

describe('chunkCaptions', () => {
  const chunks = chunkCaptions(aligned, 30);
  it('uses 2-4 words, allowing a single word only at the end of a beat', () => {
    chunks.forEach((c, i) => {
      expect(c.words.length).toBeLessThanOrEqual(4);
      if (c.words.length === 1) {
        const next = chunks[i + 1];
        expect(!next || next.words[0].beatId !== c.words[0].beatId).toBe(true);
      }
    });
    const singles = chunks.filter((c) => c.words.length === 1).length;
    expect(singles / chunks.length).toBeLessThan(0.2);
  });
  it('never crosses a beat boundary', () => {
    for (const c of chunks) expect(new Set(c.words.map((w) => w.beatId)).size).toBe(1);
  });
  it('keeps every word exactly once, in order', () => {
    expect(chunks.flatMap((c) => c.words)).toEqual(aligned);
  });
  it('keeps key words marked', () => {
    expect(chunks.flatMap((c) => c.words).filter((w) => w.key).map((w) => w.word)).toContain('torque');
  });
  it('runs back to back in frames', () => {
    for (let i = 1; i < chunks.length; i++) expect(chunks[i].from).toBe(chunks[i - 1].to);
  });
});

describe('fitFontSize', () => {
  it('shrinks a long single word to fit the 960 px safe width', () => {
    const size = fitFontSize('electromyographically');
    expect(estimateWidth('electromyographically', size)).toBeLessThanOrEqual(960);
    expect(size).toBeLessThan(88);
  });
  it('keeps the base size for short text', () => {
    expect(fitFontSize('short levers')).toBe(88);
  });
});
