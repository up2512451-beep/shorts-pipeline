import { describe, it, expect } from 'vitest';
import { SETTINGS, CAMERAS, settingLines, toPx, shotPlan, cameraState, PX_PER_M } from './scene';
import { VisualSchema } from '../../episode/schema';

describe('settingLines (wireframe places, ground at y = 0, y up is negative, x = running direction)', () => {
  it('draws something for every setting', () => {
    for (const s of SETTINGS) expect(settingLines(s, 0).length).toBeGreaterThan(3);
  });
  it('runs track lane lines along the running direction, 1.22 m apart', () => {
    const lanes = settingLines('track', 0).filter((l) => l.kind === 'lane');
    expect(lanes.length).toBeGreaterThanOrEqual(3);
    for (const l of lanes) expect(new Set(l.pts.map((p) => Math.round(p[2]))).size).toBe(1);
    const zs = lanes.map((l) => l.pts[0][2]).sort((a, b) => a - b);
    expect(zs[1] - zs[0]).toBeCloseTo(1.22 * PX_PER_M, 0);
  });
  it('draws football yard lines across the running direction', () => {
    const yard = settingLines('field', 0).filter((l) => l.kind === 'yard');
    expect(yard.length).toBeGreaterThanOrEqual(3);
    for (const l of yard) expect(new Set(l.pts.map((p) => Math.round(p[0]))).size).toBe(1);
  });
  it('puts the high-jump bar at 2.0 m between two standards', () => {
    const bar = settingLines('pit', 0).find((l) => l.kind === 'bar')!;
    for (const p of bar.pts) expect(p[1]).toBeCloseTo(-2.0 * PX_PER_M, 0);
    expect(settingLines('pit', 0).filter((l) => l.kind === 'standard')).toHaveLength(2);
  });
  it('gives the gym a barbell with plates', () => {
    const g = settingLines('gym', 0);
    expect(g.some((l) => l.kind === 'bar')).toBe(true);
    expect(g.filter((l) => l.kind === 'plate').length).toBeGreaterThanOrEqual(2);
  });
  it('scrolls the ground backwards as the camera tracks a runner (travel), and wraps', () => {
    const at = (t: number) => settingLines('field', t).filter((l) => l.kind === 'yard').map((l) => l.pts[0][0]).sort((a, b) => a - b);
    expect(at(100)[0]).not.toBeCloseTo(at(0)[0], 0);
    expect(at(0).length).toBe(at(5000).length);
  });
});

describe('toPx', () => {
  it('converts real heights to the figure scale (a 1.88 m athlete is 940 px)', () => {
    expect(PX_PER_M).toBe(500);
    expect(toPx(2.45, 'm')).toBeCloseTo(1225, 0);
    expect(toPx(8, 'ft')).toBeCloseTo(1219.2, 0);
    expect(toPx(10, 'yd')).toBeCloseTo(4572, 0);
    expect(toPx(30, 'in')).toBeCloseTo(381, 0);
  });
});

describe('shotPlan (broadcast cutting: a new shot every 1.5-3 s)', () => {
  it('splits a long beat into shots of 1.5-3 s even if only one camera was asked for', () => {
    const plan = shotPlan(['track'], 200, 30);
    expect(plan.length).toBeGreaterThanOrEqual(3);
    for (const s of plan) { expect(s.to - s.from).toBeGreaterThanOrEqual(45); expect(s.to - s.from).toBeLessThanOrEqual(90); }
    expect(plan[0].from).toBe(0); expect(plan.at(-1)!.to).toBe(200);
    for (let i = 1; i < plan.length; i++) expect(plan[i].camera).not.toBe(plan[i - 1].camera);
  });
  it('keeps a short beat as one shot and uses the cameras in the order given', () => {
    expect(shotPlan(['xray'], 70, 30)).toEqual([{ camera: 'xray', from: 0, to: 70 }]);
    expect(shotPlan(['topdown', 'closeup'], 120, 30).map((s) => s.camera)).toEqual(['topdown', 'closeup']);
  });
});

describe('cameraState', () => {
  it('tracks from the side, looks down from above, and pushes in for the X-ray', () => {
    expect(Math.abs(cameraState('track', 10, 60).yaw)).toBeLessThan(0.3);
    expect(cameraState('track', 30, 60).travel).toBeGreaterThan(cameraState('track', 0, 60).travel);
    expect(cameraState('topdown', 0, 60).pitch).toBeGreaterThan(1.0);
    const x0 = cameraState('xray', 0, 60), x1 = cameraState('xray', 60, 60);
    expect(x1.zoom).toBeGreaterThan(x0.zoom); expect(x1.zoom).toBeGreaterThanOrEqual(2.2);
    expect(x1.ghost).toBeGreaterThan(x0.ghost);
    expect(cameraState('closeup', 0, 60).zoom).toBeGreaterThanOrEqual(1.8);
  });
  it('knows every camera', () => { for (const c of CAMERAS) expect(cameraState(c, 5, 60).zoom).toBeGreaterThan(0); });
});

describe('schema', () => {
  it('accepts a scene with setting, shots and props', () => {
    expect(VisualSchema.safeParse({ kind: 'scene', setting: 'track', pose: 'sprint', shots: ['track', 'xray'], highlight: 'legs',
      ruler: { value: 6, unit: 'ft' }, distance: { value: 20, unit: 'm' }, compare: { pose: 'stand', label: 'You' }, estimate: '27 mph top speed', label: 'Bolt' }).success).toBe(true);
    expect(VisualSchema.safeParse({ kind: 'scene', setting: 'moon', pose: 'sprint', label: 'x' }).success).toBe(false);
  });
});

import { jumpLift } from './scene';
describe('jumpLift', () => {
  it('peaks at the rise height, lands, and spends real ballistic time in the air', () => {
    const fps = 30, h = 46 * 0.0254;
    const lifts = Array.from({ length: 120 }, (_, f) => jumpLift(f, h, fps));
    expect(Math.max(...lifts)).toBeLessThanOrEqual(h * 500 + 1e-6);
    expect(Math.max(...lifts)).toBeGreaterThan(h * 500 * 0.98);
    expect(lifts[24]).toBeGreaterThan(h * 500 * 0.9); // first frame the cold open shows = near the top
    expect(lifts.some((l) => l === 0)).toBe(true);
    const airFrames = lifts.slice(0, 51).filter((l) => l > 0).length; // one period
    expect(airFrames).toBeGreaterThanOrEqual(28); expect(airFrames).toBeLessThanOrEqual(31); // 46 in = ~0.98 s flight
  });
});
