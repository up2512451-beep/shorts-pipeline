import { describe, expect, it } from 'vitest';
import { BENT_PERCENT, MARKS, barFall, pick, pump } from './grip';

describe('bent-wrist grip', () => {
  it('has every pre-rendered pose', () => { expect(Object.fromEntries(Object.entries(MARKS).map(([k, v]) => [k, v.length]))).toEqual({ bar: 14, drop: 10, curl: 14, bent: 10, close: 14, fist: 14, near: 14, front: 12 }); });
  it('bent-wrist grip is a little over half of straight, as the study found', () => expect(BENT_PERCENT).toBe(53));
  it('closing the hand, then bending the wrist, each shorten the muscle belly', () => {
    const len = (m: (typeof MARKS)['bar'][number]) => m.bellyLow[1] - m.bellyTop[1];
    expect(len(MARKS.close[13])).toBeLessThan(len(MARKS.close[0]) - 40);
    expect(len(MARKS.fist[13])).toBeLessThan(len(MARKS.fist[0]) - 20);
  });
  it('sets that follow each other start where the last one ended', () => {
    expect(MARKS.drop[0].bar).toEqual(MARKS.bar[13].bar); expect(MARKS.bent[0].tip).toEqual(MARKS.curl[13].tip); expect(MARKS.fist[0].tip).toEqual(MARKS.close[13].tip);
  });
  it('the forearm stays still while the wrist bends', () => { for (const m of MARKS.bar) expect(m.wrist).toEqual(MARKS.bar[0].wrist); });
  it('the bar leaves the hand and falls faster and faster', () => {
    const y = [9, 13, 17, 21].map((t) => barFall(t, [0, 0], [100, 0])[1]);
    expect(y[1] - y[0]).toBeLessThan(y[2] - y[1]); expect(y[2] - y[1]).toBeLessThan(y[3] - y[2]);
  });
  it('squeezes and picks frames in range', () => { expect(pump(0)).toBe(0); expect(pump(18)).toBeCloseTo(1); expect(pick('bar', 2)).toBe(13); });
});
