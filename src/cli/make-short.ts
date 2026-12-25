import { existsSync, readFileSync, writeFileSync, copyFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { EpisodeSchema, validateEpisode, type Visual, type Episode } from '../episode/validate';
import { alignWords, type Heard } from '../timing/align';
import { beatFrames, checkDuration, SHORT_MAX_SECONDS } from '../timing/beats';
import type { ShortProps } from '../video/props';

const ROOT = resolve(fileURLToPath(import.meta.url), '../../..');
export const VOICE = process.env.SHORTS_VOICE ?? 'am_adam'; // Tim picked am_adam (US male) 2026-12-15; was bm_fable
export const VOICE_SPEED = process.env.SHORTS_VOICE_SPEED ?? '1.0'; // am_adam at 1.0 runs about Fable 0.88's pace
const TAIL = 0.25;

export interface Deps {
  synth: (dir: string) => Promise<void>;
  render: (dir: string, props: ShortProps) => Promise<void>;
}

const RECORDING_EXTS = ['m4a', 'mp3', 'wav', 'aac', 'ogg', 'opus', 'webm', 'mp4', 'mov'];

/** A human voice recording (recording.<ext>) in the episode folder takes priority over the AI voice. */
export function findRecording(dir: string): string | null {
  for (const ext of RECORDING_EXTS) { const p = join(dir, `recording.${ext}`); if (existsSync(p)) return p; }
  return null;
}

/** Use the hero clip only if the file is really there; otherwise fall back so the video still renders. */
export function resolveHero(v: Visual, dir: string): Visual {
  return v.kind === 'hero' && !existsSync(join(dir, v.clip)) ? v.fallback : v;
}

export async function makeShort(dir: string, deps: Deps = defaultDeps): Promise<{ ok: boolean; errors: string[]; out?: string }> {
  const raw = JSON.parse(readFileSync(join(dir, 'episode.json'), 'utf8'));
  const parsed = EpisodeSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, errors: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`) };
  const episode: Episode = parsed.data;
  const errors = validateEpisode(episode);
  if (errors.length) return { ok: false, errors };

  await deps.synth(dir);
  const heard: Heard[] = JSON.parse(readFileSync(join(dir, 'words.json'), 'utf8'));
  if (!heard.length) return { ok: false, errors: ['speech-to-text heard no words'] };
  const totalSec = heard.at(-1)!.end + TAIL;
  const dur = checkDuration(totalSec, episode.platform === 'instagram' ? 90 : episode.length === 'short' ? SHORT_MAX_SECONDS : undefined);
  if (dur) return { ok: false, errors: [dur] };

  const ep = { ...episode, beats: episode.beats.map((b) => ({ ...b, visual: resolveHero(b.visual, dir) })) };
  const aligned = alignWords(ep.beats, heard);
  const props: ShortProps = { episode: ep, aligned, beats: beatFrames(aligned, ep.beats, totalSec), totalSec, audio: 'voice.wav' };
  writeFileSync(join(dir, 'props.json'), JSON.stringify(props));
  await deps.render(dir, props);
  return { ok: true, errors: [], out: join(dir, 'out.mp4') };
}


/** Render a composition with the episode folder as Remotion's public dir, then normalise loudness to -14 LUFS. */
export async function renderComposition(dir: string, id: 'Short' | 'Long', props: Record<string, unknown>): Promise<void> {
  const { bundle } = await import('@remotion/bundler');
  const { renderMedia, selectComposition } = await import('@remotion/renderer');
  const { browserExecutable } = await import('../video/browser');
  for (const f of ['music-bed.wav', 'tick.wav', 'pop.wav', 'thud.wav', 'whoosh.wav', 'snap.wav', 'creak.wav', 'clank.wav', 'bells.wav', 'xmas-bed.wav']) copyFileSync(join(ROOT, 'assets/audio', f), join(dir, f));
  const serveUrl = await bundle({ entryPoint: join(ROOT, 'src/video/index.ts'), publicDir: dir });
  const chrome = { browserExecutable: browserExecutable(), chromiumOptions: { gl: 'swangle' as const } };
  const composition = await selectComposition({ serveUrl, id, inputProps: props, ...chrome });
  const raw = join(dir, 'raw.mp4');
  await renderMedia({ serveUrl, composition, codec: 'h264', outputLocation: raw, inputProps: props, imageFormat: 'jpeg',
    colorSpace: 'bt709', // standard limited range; the default left full-range yuvj420p
    ...chrome,
    onProgress: ({ progress }) => process.stdout.write(`\rrender ${(progress * 100).toFixed(0)}%`) });
  const ff = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', raw, '-c:v', 'copy', '-af', 'loudnorm=I=-14:TP=-1.5:LRA=11', '-ar', '48000', '-c:a', 'aac', '-b:a', '192k', join(dir, 'out.mp4')], { stdio: 'inherit' });
  if (ff.status !== 0) throw new Error('loudness pass failed');
}

/** Voice: Tim's recording if present, otherwise the AI voice. */
export async function synthVoice(dir: string): Promise<void> {
  const rec = findRecording(dir);
  const args = [join(ROOT, 'voice/synth.py'), '--episode', dir, ...(rec ? ['--recording', rec] : ['--voice', VOICE, '--speed', VOICE_SPEED])];
  const r = spawnSync(join(ROOT, 'voice/.venv/bin/python'), args, { stdio: 'inherit' });
  if (r.status !== 0) throw new Error(`voice synthesis failed (exit ${r.status})`);
}

const defaultDeps: Deps = {
  async synth(dir) { await synthVoice(dir); },
  async render(dir, props) { await renderComposition(dir, 'Short', props); },
};

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const dir = resolve(process.argv[2] ?? '');
  makeShort(dir).then((r) => {
    if (!r.ok) { console.error(`\nNot rendered:\n- ${r.errors.join('\n- ')}`); process.exit(1); }
    console.log(`\nDone: ${r.out}`);
  }).catch((e) => { console.error(e); process.exit(1); });
}
