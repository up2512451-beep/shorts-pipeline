import { describe, it, expect } from 'vitest';
import { flight, yards, bombCues, BOMB_SHOTS, HOOK, CUT, TARGET, BEST, PASS, NEED } from './bomb';

const range = (mph: number, cd?: number) => { const p = flight(mph, 43, cd); return p[p.length - 1][0]; };
const best = (mph: number, cd: number) => Math.max(...[35, 38, 40, 42, 44, 46].map((a) => { const p = flight(mph, a, cd); return p[p.length - 1][0]; }));

describe('long throw physics', () => {
  it('a 62 mph pass lands well short of 100 yards', () => { expect(range(PASS)).toBeLessThan(85); expect(range(PASS)).toBeGreaterThan(70); });
  it('the speed drawn reaches 100 yards', () => { expect(Math.abs(range(NEED) - TARGET)).toBeLessThan(2); });
  it('"more than 70" holds at every angle with realistic drag', () => { for (const cd of [0.06, 0.1, 0.15]) expect(best(70, cd)).toBeLessThan(TARGET); });
});

describe('bomb shots', () => {
  it('the football never passes his best', () => { for (let f = 0; f < 200; f++) expect(yards(f, 34, BEST)).toBeLessThanOrEqual(BEST); });
  it('cuts in the hook run in order', () => { expect(HOOK.release).toBeLessThan(HOOK.cut); expect(HOOK.cut).toBeLessThan(HOOK.land); expect(HOOK.land).toBeLessThan(HOOK.retry); });
  it('cut fractions sit inside their beats', () => { for (const c of Object.values(CUT)) { expect(c).toBeGreaterThan(0.2); expect(c).toBeLessThan(0.8); } });
  it('keeps every sound inside its beat', () => {
    const d = { hook: 108, best: 152, orange: 87, ask: 73, weigh: 100, whip: 92, speeds: 187, need: 100, final: 139 };
    for (const s of BOMB_SHOTS) for (const c of bombCues(s, d[s])) { expect(c.at).toBeGreaterThanOrEqual(0); expect(c.at).toBeLessThan(d[s]); }
  });
});
