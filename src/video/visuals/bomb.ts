/** Numbers and shot timing for the `bomb` visual: the longest football throw, with an orange and a baseball for comparison. */
import type { Cue } from './pitcher';

export const BOMB_SHOTS = ['hook', 'best', 'orange', 'ask', 'weigh', 'whip', 'speeds', 'need', 'final'] as const;
export type BombShot = (typeof BOMB_SHOTS)[number];

export const TARGET = 100, BEST = 90;
/** mph: fastest Combine passes, the speed our model needs for 100 yards, a top pitch. */
export const PASS = 62, NEED = 72, PITCH = 105;

const clamp = (v: number) => Math.min(1, Math.max(0, v));

/**
 * Flight of a tight spiral with air drag, as [yards, yards up] points. 0.415 kg ball, 17.3 cm wide, released at 2.1 m,
 * sea level, no wind. Published spiral drag is low, so cd = 0.06 is a generous case: 100 yards still needs about 72 mph.
 */
export function flight(mph: number, deg = 43, cd = 0.06): [number, number][] {
  const area = Math.PI * 0.0865 ** 2, dt = 0.01, out: [number, number][] = [];
  let x = 0, y = 2.1, vx = mph * 0.44704 * Math.cos((deg * Math.PI) / 180), vy = mph * 0.44704 * Math.sin((deg * Math.PI) / 180);
  for (let i = 0; y > 0 && i < 2000; i++) {
    if (i % 5 === 0) out.push([x / 0.9144, y / 0.9144]);
    const k = (0.5 * 1.2 * cd * area * Math.hypot(vx, vy)) / 0.415;
    vx -= k * vx * dt; vy -= (9.81 + k * vy) * dt; x += vx * dt; y += vy * dt;
  }
  out.push([x / 0.9144, 0]);
  return out;
}

/** Hook, in frames: release, cut to the field, ball lands short, bounces up at the line again. */
export const HOOK = { release: 9, cut: 17, land: 36, retry: 76 };
/** Cuts inside a beat, as fractions, set to the spoken words. */
export const CUT = { best: 0.6, orange: 0.4, speeds: 0.44, final: 0.42 };
export const WEIGH = [0.28, 0.4, 0.52], WHIP_REPS = 2;

/** Yards covered on frame f of a flight that lands on frame `land`. Never passes `max`. */
export const yards = (f: number, land: number, max: number, from = 40) => from + (max - from) * (1 - (1 - clamp(f / land)) ** 1.5);

export function bombCues(shot: BombShot, d: number): Cue[] {
  const at = (k: number) => Math.round(k * d);
  switch (shot) {
    case 'hook': return [{ file: 'whoosh.wav', at: 2, volume: 0.6 }, { file: 'thud.wav', at: HOOK.land, volume: 0.8 }, { file: 'thud.wav', at: HOOK.retry, volume: 0.55 }];
    case 'best': return [{ file: 'whoosh.wav', at: 34, volume: 0.5 }, { file: 'thud.wav', at: at(CUT.best) + 34, volume: 0.6 }];
    case 'orange': return [{ file: 'whoosh.wav', at: 12, volume: 0.5 }, { file: 'snap.wav', at: at(CUT.orange) + 22, volume: 0.6 }];
    case 'ask': return [{ file: 'whoosh.wav', at: 0, volume: 0.35 }];
    case 'weigh': return [{ file: 'thud.wav', at: 5, volume: 0.6 }, ...WEIGH.map((k) => ({ file: 'thud.wav' as const, at: at(k), volume: 0.4 }))];
    case 'whip': return Array.from({ length: WHIP_REPS }, (_, r) => ({ file: 'whoosh.wav' as const, at: at(r / WHIP_REPS) + 9, volume: 0.45 }));
    case 'speeds': return [{ file: 'whoosh.wav', at: 8, volume: 0.45 }, { file: 'thud.wav', at: 30, volume: 0.6 }, { file: 'whoosh.wav', at: at(CUT.speeds) + 40, volume: 0.4 }, { file: 'thud.wav', at: at(0.82), volume: 0.6 }];
    case 'need': return [{ file: 'whoosh.wav', at: 2, volume: 0.4 }, { file: 'thud.wav', at: at(0.42), volume: 0.4 }, { file: 'whoosh.wav', at: at(0.48), volume: 0.45 }, { file: 'snap.wav', at: at(0.86), volume: 0.5 }];
    case 'final': return [{ file: 'whoosh.wav', at: 12, volume: 0.45 }, { file: 'thud.wav', at: at(CUT.final), volume: 0.6 }];
  }
}
