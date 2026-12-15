import { describe, it, expect, vi } from 'vitest';
import { mkdtempSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { makeLong } from './make-long';

const beat = (id: string, n: number) => ({ id, line: Array(n).fill('speed').join(' '), visual: { kind: 'title' }, claim: false });
const longEp = (words = 150) => ({
  id: 'l', title: 'T', hook: 'Hook', description: 'Desc', pinnedComment: 'q?', sources: [],
  chapters: ['Cold open', 'Speed', 'Impact'].map((t, c) => ({ title: t, beats: [beat(`c${c}a`, words), beat(`c${c}b`, words)] })),
});
const dirWith = (ep: unknown) => { const d = mkdtempSync(join(tmpdir(), 'long-')); writeFileSync(join(d, 'long.json'), JSON.stringify(ep)); return d; };
const fakeSynth = (lastEnd: number) => vi.fn(async (dir: string) => {
  const ep = JSON.parse(readFileSync(join(dir, 'episode.json'), 'utf8'));
  const words = ep.beats.flatMap((b: { line: string }) => b.line.split(/\s+/));
  const step = lastEnd / words.length;
  writeFileSync(join(dir, 'words.json'), JSON.stringify(words.map((w: string, i: number) => ({ word: w, start: i * step, end: (i + 1) * step }))));
});

describe('makeLong', () => {
  it('refuses a script that is too short and renders nothing', async () => {
    const synth = fakeSynth(480), render = vi.fn();
    const r = await makeLong(dirWith(longEp(50)), { synth, render });
    expect(r.ok).toBe(false);
    expect(synth).not.toHaveBeenCalled();
    expect(render).not.toHaveBeenCalled();
  });
  it('renders the Long composition and writes the YouTube chapter list', async () => {
    const d = dirWith(longEp()), render = vi.fn();
    const r = await makeLong(d, { synth: fakeSynth(480), render });
    expect(r.errors).toEqual([]);
    expect(render).toHaveBeenCalledOnce();
    expect(existsSync(join(d, 'chapters.txt'))).toBe(true);
    expect(readFileSync(join(d, 'chapters.txt'), 'utf8').split('\n')[0]).toBe('0:00 Cold open');
  });
  it('refuses a voice track outside 5-11 minutes', async () => {
    const render = vi.fn();
    const r = await makeLong(dirWith(longEp()), { synth: fakeSynth(120), render });
    expect(r.errors.join()).toMatch(/needs/);
    expect(render).not.toHaveBeenCalled();
  });
});

describe('makeLong sample mode', () => {
  it('renders a short preview (length checks off) for review', async () => {
    const ep = longEp(20); ep.chapters = ep.chapters.slice(0, 2);
    const render = vi.fn();
    const r = await makeLong(dirWith(ep), { synth: fakeSynth(40), render }, { sample: true });
    expect(r.errors).toEqual([]);
    expect(render).toHaveBeenCalledOnce();
  });
});
