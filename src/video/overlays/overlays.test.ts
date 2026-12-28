import { describe, it, expect } from 'vitest';
import { wordFrame, spineStatus, hushLevel, visualBox, HEADLINE_BOTTOM } from './layout';
import { BeatSchema, EpisodeSchema } from '../../episode/schema';
import { checkDuration } from '../../timing/beats';
import { theme } from '../theme';

const aligned = [
  { word: 'Most', key: false, start: 1.0, end: 1.2, beatId: 'hook' },
  { word: 'Nope.', key: false, start: 2.5, end: 2.8, beatId: 'hook' },
  { word: 'nope', key: false, start: 9.0, end: 9.2, beatId: 'other' },
];

describe('wordFrame', () => {
  it('finds the first matching word inside the beat, ignoring case and punctuation', () => {
    expect(wordFrame(aligned, 'hook', 'nope', 30)).toBe(75);
    expect(wordFrame(aligned, 'other', 'NOPE!', 30)).toBe(270);
  });
  it('returns null when the word is not in that beat', () => {
    expect(wordFrame(aligned, 'hook', 'stinger', 30)).toBeNull();
  });
});

describe('spineStatus', () => {
  it('marks earlier steps done, the current one active and later ones locked', () => {
    expect(spineStatus(3, 2)).toEqual(['done', 'active', 'locked']);
    expect(spineStatus(3, undefined)).toEqual(['locked', 'locked', 'locked']);
    expect(spineStatus(3, 4)).toEqual(['done', 'done', 'done']);
  });
});

describe('visualBox', () => {
  it('keeps the full visual area when there is no headline', () => {
    expect(visualBox(false)).toEqual({ top: theme.layout.visualTop, height: theme.layout.visualBottom - theme.layout.visualTop, scale: 1, offsetY: 0 });
  });
  it('moves the visual below the headline block and shrinks it to fit above the captions', () => {
    const b = visualBox(true);
    expect(b.top).toBeGreaterThanOrEqual(HEADLINE_BOTTOM);
    expect(b.top + b.height).toBeLessThanOrEqual(theme.layout.visualBottom);
    expect(b.scale).toBeLessThan(1);
    expect(b.scale).toBeGreaterThan(0.72); // crops the stage's empty top/bottom margin so figures stay big
    expect(b.offsetY).toBeLessThan(0);
  });
});

describe('schema', () => {
  it('accepts the reference-Reel beat layers', () => {
    const beat = {
      id: 'b', line: 'x', claim: false, visual: { kind: 'title' },
      headline: 'Your arm is fine', stat: { text: '65% OF PLAYERS', color: 'amber' },
      stamp: { kind: 'nope', word: 'Nope' }, citation: { source: 'Am Fam Physician', year: 1999, detail: 'college football survey' }, step: 2,
    };
    expect(BeatSchema.safeParse(beat).success).toBe(true);
  });
  it('accepts an episode spine and an instagram-only platform', () => {
    const e = { id: 'e', title: 't', hook: 'h', beats: [{ id: 'b', line: 'x', claim: false, visual: { kind: 'title' } }], sources: [],
      heroShot: false, description: '', pinnedComment: '', spine: ['Shoulder down', 'Nerves stretch', 'Nerve fires'], platform: 'instagram' };
    const p = EpisodeSchema.parse(e);
    expect(p.spine).toHaveLength(3);
    expect(EpisodeSchema.parse({ ...e, platform: undefined }).platform).toBe('all');
  });
});

describe('checkDuration', () => {
  it('allows longer Instagram-only Reels (up to 90 s) and caps Shorts at 61 s', () => {
    expect(checkDuration(58)).toBeNull();
    expect(checkDuration(63)).not.toBeNull();
    expect(checkDuration(50, 90)).toBeNull();
    expect(checkDuration(95, 90)).not.toBeNull();
  });
});

describe('hushLevel', () => {
  const words = [{ word: 'seventy', beatId: 'm', start: 1, end: 1.4, key: false }, { word: 'yards,', beatId: 'm', start: 1.4, end: 1.8, key: false }, { word: 'miss.', beatId: 'm', start: 3, end: 3.4, key: false }];
  it('mutes the music in the pause and brings it back after the word', () => {
    expect(hushLevel(1.5, words, ['yards', 'miss'])).toBe(1);
    expect(hushLevel(2.5, words, ['yards', 'miss'])).toBe(0);
    expect(hushLevel(3.2, words, ['yards', 'miss'])).toBe(0);
    expect(hushLevel(4, words, ['yards', 'miss'])).toBe(1);
  });
  it('leaves the music alone when a word is missing', () => expect(hushLevel(2.5, words, ['yards', 'goal'])).toBe(1));
});
