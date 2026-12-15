import { z } from 'zod';
import { POSES, PARTS, KITS } from '../video/visuals/figure';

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
  figure: z.object({ kind: z.literal('figure'), pose: z.enum(POSES), highlight: z.enum(PARTS).optional(), focus: z.boolean().optional(), kit: z.enum(KITS).optional(), label: z.string() }),
  speedometer: z.object({ kind: z.literal('speedometer'), value: z.number().positive(), unit: z.string(), label: z.string(), max: z.number().positive().optional() }),
  impact: z.object({ kind: z.literal('impact'), label: z.string(), value: z.number().positive().optional(), unit: z.string().optional(), kit: z.enum(KITS).optional() }),
  graph: z.object({ kind: z.literal('graph'), points: z.array(z.tuple([z.number(), z.number()])).min(2), xLabel: z.string(), yLabel: z.string() }),
};
const BaseVisualSchema = z.discriminatedUnion('kind', [base.title, base.muscle, base.lever, base.force, base.trajectory, base.compare, base.graph, base.clock, base.counter, base.figure, base.speedometer, base.impact]);
export const HeroVisualSchema = z.object({ kind: z.literal('hero'), clip: z.string(), fallback: BaseVisualSchema });
export const VisualSchema = z.union([BaseVisualSchema, HeroVisualSchema]);
export type BaseVisual = z.infer<typeof BaseVisualSchema>;
export type Visual = z.infer<typeof VisualSchema>;

export const BeatSchema = z.object({
  id: z.string().min(1),
  line: z.string().min(1),
  subheader: z.string().optional(),
  visual: VisualSchema,
  callout: z.object({ text: z.string(), color: ColorSchema }).optional(),
  claim: z.boolean(),
});
export type Beat = z.infer<typeof BeatSchema>;

export const EpisodeSchema = z.object({
  id: z.string(),
  title: z.string().min(1),
  hook: z.string().min(1),
  beats: z.array(BeatSchema).min(1),
  sources: z.array(z.object({ beatId: z.string(), url: z.string().url(), note: z.string() })),
  heroShot: z.boolean(),
  description: z.string(),
  pinnedComment: z.string(),
  ctaVariant: z.enum(['end', 'mid']).default('end'), // A/B test (Tim, 2026-12-15): end card vs mid-video follow prompt
});
export type Episode = z.infer<typeof EpisodeSchema>;
