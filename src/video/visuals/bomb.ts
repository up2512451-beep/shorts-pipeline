/** Numbers and shot timing for the `bomb` visual: the longest football throw, with an orange and a baseball for comparison. */
import type { Cue } from './pitcher';

export const BOMB_SHOTS = ['hook', 'best', 'orange', 'ask', 'chain', 'mass', 'study', 'drag', 'energy', 'final'] as const;
export type BombShot = (typeof BOMB_SHOTS)[number];

export const TARGET = 100, BEST = 90;
/** mph: fastest Combine passes, and the speed our model needs for 100 yards (15% more speed, a third more energy). */
export const PASS = 62, NEED = 71.5;

const clamp = (v: number) => Math.min(1, Math.max(0, v));

/**
 * Flight of a tight spiral with air drag, as [yards, yards up] points. 0.415 kg ball, 17.3 cm wide, released at 2.1 m,
 * sea level, no wind. Published spiral drag is low, so cd = 0.06 is a generous case: 100 yards still needs about 71.5 mph.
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
export const CUT = { best: 0.6, orange: 0.4, chain: 0.27, mass: 0.51, energy: 0.75, final: 0.42 };
/** Words hips, shoulders, elbow, hand; the three baseballs landing; the two pushes; the two study throws; speed doubling and drag x4. */
export const CHAIN = [0.6, 0.69, 0.79, 0.91], WEIGH = [0.15, 0.25, 0.36], PUSH = [0.6, 0.8], THROWS = [0, 0.56], DRAG = [0.28, 0.74];
/** Distance covered under a constant push: a = F / m, so 3x the mass covers a third of the ground. */
export const pushed = (t: number, mass: number) => (t * t) / mass;

/** Yards covered on frame f of a flight that lands on frame `land`. Never passes `max`. */
export const yards = (f: number, land: number, max: number, from = 40) => from + (max - from) * (1 - (1 - clamp(f / land)) ** 1.5);

export function bombCues(shot: BombShot, d: number): Cue[] {
  const at = (k: number) => Math.round(k * d);
  switch (shot) {
    case 'hook': return [{ file: 'whoosh.wav', at: 2, volume: 0.6 }, { file: 'thud.wav', at: HOOK.land, volume: 0.8 }, { file: 'thud.wav', at: HOOK.retry, volume: 0.55 }];
    case 'best': return [{ file: 'whoosh.wav', at: 34, volume: 0.5 }, { file: 'thud.wav', at: at(CUT.best) + 34, volume: 0.6 }];
    case 'orange': return [{ file: 'whoosh.wav', at: 12, volume: 0.5 }, { file: 'snap.wav', at: at(CUT.orange) + 22, volume: 0.6 }];
    case 'ask': return [{ file: 'whoosh.wav', at: 0, volume: 0.35 }];
    case 'chain': return [{ file: 'whoosh.wav', at: at(0.08), volume: 0.5 }, ...CHAIN.map((k, i) => ({ file: 'tick.wav' as const, at: at(k), volume: 0.35 + i * 0.1 }))];
    case 'mass': return [{ file: 'thud.wav', at: 5, volume: 0.6 }, ...WEIGH.map((k) => ({ file: 'thud.wav' as const, at: at(k), volume: 0.4 })), ...PUSH.map((k) => ({ file: 'whoosh.wav' as const, at: at(k), volume: 0.45 }))];
    case 'study': return THROWS.map((k) => ({ file: 'whoosh.wav' as const, at: at(k) + 10, volume: 0.45 }));
    case 'drag': return [{ file: 'whoosh.wav', at: 0, volume: 0.35 }, { file: 'whoosh.wav', at: at(DRAG[0]), volume: 0.55 }, { file: 'thud.wav', at: at(DRAG[1]), volume: 0.6 }];
    case 'energy': return [{ file: 'whoosh.wav', at: 2, volume: 0.4 }, { file: 'thud.wav', at: at(0.3), volume: 0.4 }, { file: 'whoosh.wav', at: at(0.32), volume: 0.45 }, { file: 'snap.wav', at: at(0.66), volume: 0.5 }, { file: 'thud.wav', at: at(0.85), volume: 0.6 }];
    case 'final': return [{ file: 'whoosh.wav', at: 12, volume: 0.45 }, { file: 'thud.wav', at: at(CUT.final), volume: 0.6 }];
  }
}
