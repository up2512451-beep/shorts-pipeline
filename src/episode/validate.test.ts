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
  it('rejects script over 160 words', () => {
    const e = fixture(); e.beats[1].line += ' extra'.repeat(70);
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
  it('aims Shorts at 51-60 s (125-160 words) and lets Instagram-only Reels run to 200', () => {
    expect(maxWordsFor('all')).toBe(160);
    expect(maxWordsFor('instagram')).toBe(200);
  });
});

describe('text layers (research 2026-12-15: at most 2 on screen at once)', () => {
  it('allows captions plus one extra text layer per beat', () => {
    const e = fixture(); (e.beats[1] as any).headline = 'Short claim';
    expect(validateEpisode(e).join(' ')).not.toMatch(/text layers/);
  });
  it('rejects a beat that adds headline and stat line on top of captions', () => {
    const e = fixture(); Object.assign(e.beats[1] as any, { headline: 'Short claim', stat: { text: '1.5x BW', color: 'amber' } });
    expect(validateEpisode(e).join(' ')).toMatch(/text layers/);
  });
});
describe('legacyLayers', () => {
  it('lets an episode made before the 2-layer rule keep its layout', () => {
    const e = fixture(); Object.assign(e.beats[1] as any, { headline: 'Short claim', stat: { text: '1.5x BW', color: 'amber' } });
    (e as any).legacyLayers = true;
    expect(validateEpisode(e).join(' ')).not.toMatch(/text layers/);
  });
});
describe('scene estimate card', () => {
  it('counts a "model estimate" card as a text layer', () => {
    const e = fixture();
    Object.assign(e.beats[1] as any, { headline: 'Short claim', visual: { kind: 'scene', setting: 'track', pose: 'sprint', estimate: '27 mph', label: 'x' } });
    expect(validateEpisode(e).join(' ')).toMatch(/text layers/);
  });
});
