import { z } from 'zod';
import { POSES, PARTS, KITS } from '../video/visuals/figure';
import { PITCH_SHOTS, ELBOW_SHOTS } from '../video/visuals/pitcher';
import { BOMB_SHOTS } from '../video/visuals/bomb';
import { KICK_SHOTS } from '../video/visuals/kick';
import { LIFT_SHOTS } from '../video/visuals/lifter';
import { DASH_SHOTS } from '../video/visuals/dash';
import { HANG_SHOTS } from '../video/visuals/hang';
import { CALF_SHOTS } from '../video/visuals/calf';
import { GRIP_SHOTS } from '../video/visuals/grip';
import { ABS_SHOTS } from '../video/visuals/abs';
import { STEP_SHOTS } from '../video/visuals/step';
import { SQUAT_SHOTS } from '../video/visuals/squat';
import { RUDOLPH_SHOTS } from '../video/visuals/reindeer';
import { SETTINGS, CAMERAS, UNITS } from '../video/visuals/scene';

export const ColorSchema = z.enum(['ice', 'amber']);
export type Color = z.infer<typeof ColorSchema>;

const base = {
  title: z.object({ kind: z.literal('title') }),
  muscle: z.object({ kind: z.literal('muscle'), label: z.string() }),
  lever: z.object({ kind: z.literal('lever'), pivot: z.string(), dEffort: z.number().positive(), dLoad: z.number().positive() }),
  force: z.object({ kind: z.literal('force'), label: z.string(), magnitude: z.number(), angleDeg: z.number().optional() }),
  trajectory: z.object({ kind: z.literal('trajectory'), angleDeg: z.number(), label: z.string() }),
  compare: z.object({
    kind: z.literal('compare'),
    a: z.object({ label: z.string(), value: z.number() }),
    b: z.object({ label: z.string(), value: z.number() }),
    unit: z.string(),
  }),
  clock: z.object({ kind: z.literal('clock'), seconds: z.number().positive(), label: z.string() }),
  counter: z.object({ kind: z.literal('counter'), value: z.number(), unit: z.string(), label: z.string(), decimals: z.number().int().min(0).max(3).optional() }),
  figure: z.object({ kind: z.literal('figure'), pose: z.enum(POSES), highlight: z.enum(PARTS).optional(), focus: z.boolean().optional(), kit: z.enum(KITS).optional(), view: z.enum(['full', 'closeup']).optional(), trace: z.enum(['arm']).optional(), label: z.string() }),
  speedometer: z.object({ kind: z.literal('speedometer'), value: z.number().positive(), unit: z.string(), label: z.string(), max: z.number().positive().optional() }),
  impact: z.object({ kind: z.literal('impact'), label: z.string(), value: z.number().positive().optional(), unit: z.string().optional(), kit: z.enum(KITS).optional() }),
  scene: z.object({
    kind: z.literal('scene'), setting: z.enum(SETTINGS), pose: z.enum(POSES), kit: z.enum(KITS).optional(), highlight: z.enum(PARTS).optional(),
    shots: z.array(z.enum(CAMERAS)).min(1).max(4).optional(),
    ruler: z.object({ value: z.number().positive(), unit: z.enum(UNITS) }).optional(),
    // 2026-12-21: the athlete jumps on a loop, feet reaching this height (vertical jump); dips between jumps
    rise: z.object({ value: z.number().positive(), unit: z.enum(UNITS) }).optional(),
    distance: z.object({ value: z.number().positive(), unit: z.enum(UNITS) }).optional(),
    compare: z.object({ pose: z.enum(POSES), label: z.string() }).optional(),
    estimate: z.string().optional(),
    label: z.string(),
  }),
  anatomy: z.object({ kind: z.literal('anatomy'), region: z.enum(['neck-arm']), action: z.enum(['none', 'stretch', 'hold', 'fire']).optional(), label: z.string() }),
  // full-frame baseball shots (2026-12-22): an animated pitch, and the inside of the elbow under load
  pitch: z.object({ kind: z.literal('pitch'), shot: z.enum(PITCH_SHOTS), value: z.number().positive(), name: z.string().optional() }),
  elbow: z.object({ kind: z.literal('elbow'), shot: z.enum(ELBOW_SHOTS) }),
  // full-frame deadlift + seesaw shots (2026-12-24): small lifter v giant, square-cube law
  // full-frame long-throw shots (2026-12-24): football v orange v baseball
  // full-frame field-goal shots (2026-12-24): timed to the spoken words, so they follow any recording
  kick: z.object({ kind: z.literal('kick'), shot: z.enum(KICK_SHOTS) }),
  // full-frame reindeer v sprinter shots (2026-12-25): gallop, infrared nose, brain cooling
  rudolph: z.object({ kind: z.literal('rudolph'), shot: z.enum(RUDOLPH_SHOTS) }),
  // full-frame 40-yard dash shots (2026-12-26): sprint acceleration, push direction, contact time
  dash: z.object({ kind: z.literal('dash'), shot: z.enum(DASH_SHOTS) }),
  // full-frame basketball hang-time shots (2026-12-27): body placed by its centre of mass on a true parabola
  hang: z.object({ kind: z.literal('hang'), shot: z.enum(HANG_SHOTS) }),
  // full-frame calf raise shots (2026-12-28): real anatomy rendered in Blender, frames in <episode>/calf/
  calf: z.object({ kind: z.literal('calf'), shot: z.enum(CALF_SHOTS) }),
  // full-frame hand and forearm shots (2026-12-29): real anatomy rendered in Blender, frames in <episode>/grip/
  grip: z.object({ kind: z.literal('grip'), shot: z.enum(GRIP_SHOTS) }),
  // full-frame torso and abs shots (2026-12-30): real anatomy rendered in Blender, frames in <episode>/abs/
  abs: z.object({ kind: z.literal('abs'), shot: z.enum(ABS_SHOTS) }),
  // full-frame muscle soreness shots (2026-12-31): leg on a step rendered in Blender, frames in <episode>/step/
  step: z.object({ kind: z.literal('step'), shot: z.enum(STEP_SHOTS) }),
  // full-frame squat, hip hinge, leg curl and hip thrust shots (2027-01-02): Blender frames in <episode>/squat/, square so they also fit 16:9
  squat: z.object({ kind: z.literal('squat'), shot: z.enum(SQUAT_SHOTS) }),
  bomb: z.object({ kind: z.literal('bomb'), shot: z.enum(BOMB_SHOTS) }),
  lift: z.object({ kind: z.literal('lift'), shot: z.enum(LIFT_SHOTS) }),
  graph: z.object({ kind: z.literal('graph'), points: z.array(z.tuple([z.number(), z.number()])).min(2), xLabel: z.string(), yLabel: z.string() }),
};
const BaseVisualSchema = z.discriminatedUnion('kind', [base.title, base.muscle, base.lever, base.force, base.trajectory, base.compare, base.graph, base.clock, base.counter, base.figure, base.speedometer, base.impact, base.anatomy, base.scene, base.pitch, base.elbow, base.lift, base.bomb, base.kick, base.rudolph, base.dash, base.hang, base.calf, base.grip, base.abs, base.step, base.squat]);
export const HeroVisualSchema = z.object({ kind: z.literal('hero'), clip: z.string(), fallback: BaseVisualSchema });
export const VisualSchema = z.union([BaseVisualSchema, HeroVisualSchema]);
export type BaseVisual = z.infer<typeof BaseVisualSchema>;
export type Visual = z.infer<typeof VisualSchema>;

export const BeatSchema = z.object({
  id: z.string().min(1),
  line: z.string().min(1),
  say: z.string().optional(), // what the AI voice reads instead of `line`, with IPA in /slashes/ for hard names (captions still use `line`)
  subheader: z.string().optional(),
  visual: VisualSchema,
  callout: z.object({ text: z.string(), color: ColorSchema }).optional(),
  claim: z.boolean(),
  // Reference-Reel layers (2026-12-15): big headline + accent stat line under the chapter tag (subheader)
  hush: z.tuple([z.string(), z.string()]).optional(), // music drops out from the end of the first spoken word to the start of the second (a pause that matters)
  headline: z.string().optional(),
  stat: z.object({ text: z.string(), color: ColorSchema }).optional(),
  stamp: z.object({ kind: z.enum(['nope', 'myth', 'check']), word: z.string() }).optional(), // lands on this spoken word
  citation: z.object({ source: z.string(), year: z.number().int(), detail: z.string().optional() }).optional(),
  follow: z.boolean().optional(), // the line that asks viewers to follow for the next episode: leave it out when the Shorts are joined into a long video
  step: z.number().int().positive().optional(), // which spine step this beat is on
});
export type Beat = z.infer<typeof BeatSchema>;

export const EpisodeSchema = z.object({
  id: z.string(),
  title: z.string().min(1),
  hook: z.string().min(1),
  beats: z.array(BeatSchema).min(1),
  sources: z.array(z.object({ beatId: z.string(), url: z.string().url(), note: z.string() })),
  heroShot: z.boolean(),
  music: z.string().regex(/^[\w-]+\.wav$/).default('music-bed.wav'), // file in assets/audio looped under the voice
  description: z.string(),
  pinnedComment: z.string(),
  series: z.object({ name: z.string(), episode: z.number().int().positive() }).optional(), // named series (Tim, 2027-01-02)
  // 'series' = no card or pill: the last beat (follow: true) says what comes next
  ctaVariant: z.enum(['end', 'mid', 'series']).default('end'),
  spine: z.array(z.string()).max(5).optional(), // visible progress chips (e.g. Step 1-3)
  platform: z.enum(['all', 'instagram']).default('all'), // instagram-only Reels may run up to 90 s // A/B test (Tim, 2026-12-15): end card vs mid-video follow prompt
  legacyLayers: z.boolean().optional(), // made before the 2-text-layer rule (2026-12-15); keeps its approved layout
  // 2026-12-20 (Tim): ~1k-view plateau = viewers gone by 3-5 s. 'closeup' = cold open: the hook visual fills the frame,
  // moves from frame 0, no chapter tag / spine for the hook beat. 'classic' = the layout every Short up to 19 Dec used.
  opener: z.enum(['classic', 'closeup']).default('closeup'),
  // 2026-12-20 (Tim): length A/B test. 'short' = 30-40 s (75-105 words), 'long' = 51-60 s (125-160 words).
  length: z.enum(['short', 'long']).default('long'),
});
export type Episode = z.infer<typeof EpisodeSchema>;
