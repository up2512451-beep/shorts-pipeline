import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { alignWords, type Heard } from '../timing/align';
import { beatFrames } from '../timing/beats';
import { LongEpisodeSchema, flattenChapters, validateLong, chapterMarkers, checkLongDuration } from '../longform/long';
import type { LongProps } from '../longform/LongVideo';
import { resolveHero, synthVoice, renderComposition } from './make-short';

const TAIL = 0.25;
export interface LongDeps { synth: (dir: string) => Promise<void>; render: (dir: string, props: LongProps) => Promise<void> }

/** Long-form deep dive: <dir>/long.json -> voice -> 16:9 render (out.mp4) + chapters.txt for the YouTube description. */
export async function makeLong(dir: string, deps: LongDeps = defaultDeps, opts: { sample?: boolean } = {}): Promise<{ ok: boolean; errors: string[]; out?: string }> {
  const parsed = LongEpisodeSchema.safeParse(JSON.parse(readFileSync(join(dir, 'long.json'), 'utf8')));
  if (!parsed.success) return { ok: false, errors: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`) };
  const episode = { ...parsed.data, chapters: parsed.data.chapters.map((c) => ({ ...c, beats: c.beats.map((b) => ({ ...b, visual: resolveHero(b.visual, dir) })) })) };
  // Sample mode (a 1-2 chapter preview for Tim): length rules off, everything else still checked.
  const errors = validateLong(episode).filter((e) => !opts.sample || !/words|chapters/.test(e));
  if (errors.length) return { ok: false, errors };

  const { beats, chapterStarts } = flattenChapters(episode);
  writeFileSync(join(dir, 'episode.json'), JSON.stringify({ generatedFrom: 'long.json', beats })); // the voice step reads beats from here
  await deps.synth(dir);
  const heard: Heard[] = JSON.parse(readFileSync(join(dir, 'words.json'), 'utf8'));
  if (!heard.length) return { ok: false, errors: ['speech-to-text heard no words'] };
  const totalSec = heard.at(-1)!.end + TAIL;
  const dur = opts.sample ? null : checkLongDuration(totalSec);
  if (dur) return { ok: false, errors: [dur] };

  const aligned = alignWords(beats, heard);
  const frames = beatFrames(aligned, beats, totalSec);
  const props: LongProps = { episode, chapterStarts, aligned, beats: frames, totalSec, audio: 'voice.wav' };
  writeFileSync(join(dir, 'props.json'), JSON.stringify(props));
  writeFileSync(join(dir, 'chapters.txt'), chapterMarkers(chapterStarts, frames, 30));
  await deps.render(dir, props);
  return { ok: true, errors: [], out: join(dir, 'out.mp4') };
}

const defaultDeps: LongDeps = { synth: synthVoice, render: (dir, props) => renderComposition(dir, 'Long', props) };

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  makeLong(resolve(process.argv[2] ?? ''), defaultDeps, { sample: process.argv.includes('--sample') }).then((r) => {
    if (!r.ok) { console.error(`\nNot rendered:\n- ${r.errors.join('\n- ')}`); process.exit(1); }
    console.log(`\nDone: ${r.out}`);
  }).catch((e) => { console.error(e); process.exit(1); });
}
