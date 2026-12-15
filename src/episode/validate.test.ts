import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { EpisodeSchema, validateEpisode, scriptWords, type Episode } from './validate';

const fixture = (): Episode => EpisodeSchema.parse(JSON.parse(readFileSync('episodes/_fixture/episode.json', 'utf8')));

describe('validateEpisode', () => {
  it('accepts the fixture', () => {
    expect(validateEpisode(fixture())).toEqual([]);
  });
  it('rejects hook over 8 words', () => {
    const e = fixture(); e.hook = 'one two three four five six seven eight nine';
    expect(validateEpisode(e).join(' ')).toContain('hook');
  });
  it('rejects script under 90 words', () => {
    const e = fixture(); e.beats = e.beats.slice(0, 2);
    expect(validateEpisode(e).join(' ')).toMatch(/words/);
  });
  it('rejects script over 120 words', () => {
    const e = fixture(); e.beats[1].line += ' extra'.repeat(30);
    expect(validateEpisode(e).join(' ')).toMatch(/words/);
  });
  it('rejects claim beat with no source', () => {
    const e = fixture(); e.sources = e.sources.filter((s) => s.beatId !== 'scaling');
    expect(validateEpisode(e).join(' ')).toContain('scaling');
  });
  it('counts words with asterisks stripped', () => {
    expect(scriptWords([{ line: 'Why are *scary* guys' }] as any)).toEqual(['Why', 'are', 'scary', 'guys']);
  });
  it('schema rejects an unknown visual kind', () => {
    const raw = JSON.parse(readFileSync('episodes/_fixture/episode.json', 'utf8'));
    raw.beats[0].visual = { kind: 'explosion' };
    expect(EpisodeSchema.safeParse(raw).success).toBe(false);
  });
});

import { maxWordsFor } from './validate';
describe('maxWordsFor', () => {
  it('keeps Shorts at 120 words and lets Instagram-only Reels run to 200', () => {
    expect(maxWordsFor('all')).toBe(120);
    expect(maxWordsFor('instagram')).toBe(200);
  });
});
