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

  it('short length variant needs 75-105 words; long keeps 90-160', () => {
    const line = (n: number) => Array.from({ length: n }, () => 'word').join(' ');
    const ep = (n: number, length: 'short' | 'long') => EpisodeSchema.parse({ id: 'x', title: 't', hook: 'h', heroShot: false, description: '', pinnedComment: '', sources: [], length,
      beats: [{ id: 'hook', line: line(n), claim: false, visual: { kind: 'figure', pose: 'stand', label: 'x' } }] });
    expect(validateEpisode(ep(95, 'short'))).toEqual([]);
    expect(validateEpisode(ep(130, 'short')).join()).toMatch(/needs 75-105/);
    expect(validateEpisode(ep(130, 'long'))).toEqual([]);
  });
  it('cold open (default for new Shorts) needs a moving body or hit in the hook, not a title card', () => {
    const ep = (kind: 'title' | 'impact', opener?: 'classic') => EpisodeSchema.parse({ id: 'x', title: 't', hook: 'h', heroShot: false, description: '', pinnedComment: '', sources: [], opener,
      beats: [{ id: 'hook', line: Array(130).fill('w').join(' '), claim: false, visual: kind === 'title' ? { kind } : { kind, label: 'hit' } }] });
    expect(validateEpisode(ep('title')).join()).toMatch(/can't open a Short/);
    expect(validateEpisode(ep('impact'))).toEqual([]);
    expect(validateEpisode(ep('title', 'classic'))).toEqual([]);
  });
  it('a series Short ends on its one follow line, so it can be cut for a long video', () => {
    const line = Array(40).fill('word').join(' '), beat = (id: string, follow?: boolean) => ({ id, line, claim: false, follow, visual: { kind: 'squat', shot: 'hook' } });
    const ep = (last: boolean, first?: boolean) => EpisodeSchema.parse({ id: 'x', title: 't', hook: 'h', heroShot: false, description: '', pinnedComment: '', sources: [], length: 'short', ctaVariant: 'series', series: { name: 'S', episode: 1 }, beats: [beat('a', first), beat('b', last)] });
    expect(validateEpisode(ep(true))).toEqual([]); expect(validateEpisode(ep(false))).toHaveLength(1); expect(validateEpisode(ep(true, true))).toHaveLength(1);
  });
});
