import { describe, it, expect, vi } from 'vitest';
import { mkdtempSync, readFileSync, writeFileSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { resolveHero, makeShort } from './make-short';

const fixture = () => JSON.parse(readFileSync('episodes/_fixture/episode.json', 'utf8'));
const tmpEpisode = (ep: unknown) => { const d = mkdtempSync(join(tmpdir(), 'ep-')); writeFileSync(join(d, 'episode.json'), JSON.stringify(ep)); return d; };
const fakeSynth = (lastEnd: number) => vi.fn(async (dir: string) => {
  const ep = JSON.parse(readFileSync(join(dir, 'episode.json'), 'utf8'));
  const words = ep.beats.flatMap((b: { line: string }) => b.line.replace(/\*/g, '').split(/\s+/));
  const step = lastEnd / words.length;
  writeFileSync(join(dir, 'words.json'), JSON.stringify(words.map((w: string, i: number) => ({ word: w, start: i * step, end: (i + 1) * step }))));
});

describe('resolveHero', () => {
  it('returns the fallback when the clip file is missing', () => {
    const v = resolveHero({ kind: 'hero', clip: 'hero.mp4', fallback: { kind: 'title' } }, mkdtempSync(join(tmpdir(), 'h-')));
    expect(v).toEqual({ kind: 'title' });
  });
  it('keeps the hero when the clip exists', () => {
    const d = mkdtempSync(join(tmpdir(), 'h-'));
    copyFileSync('package.json', join(d, 'hero.mp4'));
    expect(resolveHero({ kind: 'hero', clip: 'hero.mp4', fallback: { kind: 'title' } }, d).kind).toBe('hero');
  });
});

describe('makeShort', () => {
  it('refuses an invalid episode and renders nothing', async () => {
    const ep = fixture(); ep.sources = [];
    const synth = fakeSynth(40), render = vi.fn();
    const res = await makeShort(tmpEpisode(ep), { synth, render });
    expect(res.ok).toBe(false);
    expect(res.errors.join(' ')).toMatch(/source/);
    expect(synth).not.toHaveBeenCalled();
    expect(render).not.toHaveBeenCalled();
  });
  it('refuses a voice track longer than 45 s and renders nothing', async () => {
    const render = vi.fn();
    const res = await makeShort(tmpEpisode(fixture()), { synth: fakeSynth(52), render });
    expect(res.ok).toBe(false);
    expect(res.errors.join(' ')).toMatch(/52/);
    expect(render).not.toHaveBeenCalled();
  });
  it('renders a valid episode with timed props', async () => {
    const render = vi.fn(async (_d: string, _p: any) => {});
    const dir = tmpEpisode(fixture());
    const res = await makeShort(dir, { synth: fakeSynth(40), render });
    expect(res.ok).toBe(true);
    const props = render.mock.calls[0][1];
    expect(props.totalSec).toBeCloseTo(40.25);
    expect(props.beats).toHaveLength(5);
    expect(props.audio).toBe('voice.wav');
  });
});

import { findRecording } from './make-short';
describe('findRecording', () => {
  it('finds a phone recording dropped in the episode folder', () => {
    const d = mkdtempSync(join(tmpdir(), 'r-'));
    expect(findRecording(d)).toBeNull();
    writeFileSync(join(d, 'recording.m4a'), 'x');
    expect(findRecording(d)).toBe(join(d, 'recording.m4a'));
  });
});
