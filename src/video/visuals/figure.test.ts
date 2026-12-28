import { describe, it, expect } from 'vitest';
import { POSES, PARTS, poseJoints, figureSegments, partCenter, type PoseName } from './figure';
import { bodySurfaces, bodyFloor } from './body';
import { VisualSchema } from '../../episode/schema';

const dist = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

describe('poseJoints', () => {
  it('keeps every bone the same length in every pose', () => {
    const ref = poseJoints('stand');
    const bones: [string, string][] = [['hipL', 'kneeL'], ['kneeL', 'ankleL'], ['shoulderR', 'elbowR'], ['elbowR', 'wristR'], ['pelvis', 'neck']];
    for (const p of POSES) {
      const j = poseJoints(p);
      for (const [a, b] of bones) expect(dist(j[a], j[b])).toBeCloseTo(dist(ref[a], ref[b]), 3);
    }
  });
  it('stands every pose on the ground (sole of the body at y = 0, joints just above it, y up is negative)', () => {
    for (const p of POSES) {
      const j = poseJoints(p);
      const ys = Object.values(j).map((v) => v[1]);
      expect(Math.max(...ys)).toBeLessThan(-5);
      expect(Math.max(...ys)).toBeGreaterThan(-70);
      expect(bodyFloor(bodySurfaces(j))).toBeCloseTo(0, 3);
    }
  });
  it('leans the sprinter forward and the stance even more', () => {
    const lean = (p: PoseName) => { const j = poseJoints(p); return j.neck[0] - j.pelvis[0]; };
    expect(lean('sprint')).toBeGreaterThan(lean('stand') + 20);
    expect(lean('stance')).toBeGreaterThan(lean('sprint'));
  });
  it('crouches in the dip: hips well below standing hips, knees forward of the ankles', () => {
    const d = poseJoints('dip'), s = poseJoints('stand');
    expect(d.pelvis[1] - s.pelvis[1]).toBeGreaterThan(150); // y up is negative: hips lower
    expect(d.kneeL[0]).toBeGreaterThan(d.ankleL[0]);
  });
});

describe('figureSegments', () => {
  it('tags every segment with a body part, and every part has at least one segment', () => {
    const segs = figureSegments(poseJoints('stand'));
    for (const part of PARTS) expect(segs.some((s) => s.parts.includes(part))).toBe(true);
  });
});

describe('partCenter', () => {
  it('puts the head above the knees', () => {
    const j = poseJoints('stand');
    expect(partCenter(j, 'head')[1]).toBeLessThan(partCenter(j, 'knees')[1]);
  });
});

describe('schema', () => {
  it('accepts figure, speedometer and impact visuals', () => {
    expect(VisualSchema.safeParse({ kind: 'figure', pose: 'sprint', highlight: 'legs', label: 'Push back' }).success).toBe(true);
    expect(VisualSchema.safeParse({ kind: 'figure', pose: 'stance', highlight: 'knees', focus: true, label: 'x' }).success).toBe(true);
    expect(VisualSchema.safeParse({ kind: 'speedometer', value: 23.24, unit: 'mph', label: 'Top speed' }).success).toBe(true);
    expect(VisualSchema.safeParse({ kind: 'impact', label: 'Sack', value: 1700, unit: 'lb' }).success).toBe(true);
  });
  it('rejects an unknown pose', () => {
    expect(VisualSchema.safeParse({ kind: 'figure', pose: 'moonwalk', label: 'x' }).success).toBe(false);
  });
});

import { kitLines } from './figure';
describe('football kit', () => {
  it('bulks up the shoulders, torso and head without changing the skeleton', () => {
    const j = poseJoints('stance');
    const plain = figureSegments(j), padded = figureSegments(j, 'football');
    const r = (segs: typeof plain, part: string) => Math.max(...segs.filter((s) => s.parts.includes(part as never)).map((s) => s.r));
    expect(r(padded, 'shoulders')).toBeGreaterThan(r(plain, 'shoulders') * 1.8);
    expect(r(padded, 'torso')).toBeGreaterThan(r(plain, 'torso'));
    expect(r(padded, 'head')).toBeGreaterThan(r(plain, 'head'));
    expect(padded.map((s) => s.a)).toEqual(plain.map((s) => s.a));
  });
  it('adds a facemask in front of the helmet, and nothing for plain kit', () => {
    const j = poseJoints('stand');
    expect(kitLines(j, 'none')).toHaveLength(0);
    const mask = kitLines(j, 'football').filter((l) => l.part === 'head');
    expect(mask.length).toBeGreaterThanOrEqual(3);
    // stand faces +x: every facemask point sits in front of the head centre
    for (const line of mask) for (const p of line.pts) expect(p[0]).toBeGreaterThan(j.head[0]);
  });
  it('adds domed shoulder pads that rise above the shoulders', () => {
    const j = poseJoints('stand');
    const pads = kitLines(j, 'football').filter((l) => l.part === 'shoulders');
    expect(pads.length).toBeGreaterThan(0);
    const top = Math.min(...pads.flatMap((l) => l.pts.map((p) => p[1])));
    expect(top).toBeLessThan(j.shoulderL[1] - 50); // screen y: smaller is higher
  });
  it('accepts kit on figure and impact visuals', () => {
    expect(VisualSchema.safeParse({ kind: 'figure', pose: 'stance', kit: 'football', label: 'x' }).success).toBe(true);
    expect(VisualSchema.safeParse({ kind: 'impact', label: 'x', kit: 'football' }).success).toBe(true);
    expect(VisualSchema.safeParse({ kind: 'figure', pose: 'stand', kit: 'armour', label: 'x' }).success).toBe(false);
  });
});

import { partAnchor } from './figure';
describe('partAnchor', () => {
  it('sits on the body (a highlighted segment midpoint), never in the gap between legs', () => {
    const j = poseJoints('sprint');
    const a = partAnchor(j, 'legs');
    const mids = figureSegments(j).filter((s) => s.parts.includes('legs')).map((s) => [0, 1, 2].map((i) => (s.a[i] + s.b[i]) / 2));
    expect(mids.some((m) => m.every((v, i) => Math.abs(v - a[i]) < 1e-6))).toBe(true);
  });
});
describe('sprint pose arms', () => {
  it('keeps the lead hand below the head and the back hand behind the hips', () => {
    const j = poseJoints('sprint');
    const hands = [j.wristL, j.wristR].sort((p, q) => q[0] - p[0]);
    expect(hands[0][1]).toBeGreaterThan(j.head[1] + 60); // lead hand clearly below the helmet
    expect(hands[1][0]).toBeLessThan(j.pelvis[0]);        // back hand behind the hips
  });
});

import { depthOf } from './wire';
import { drawOrder, tracePoints, closeupCamera } from './figure';
describe('hidden-line drawing', () => {
  it('measures depth so points towards the viewer are nearer', () => {
    expect(depthOf([0, 0, 100], 0, 0)).toBeGreaterThan(depthOf([0, 0, -100], 0, 0));
  });
  it('draws far segments first and near segments last', () => {
    const segs = figureSegments(poseJoints('stand'));
    const order = drawOrder(segs, 0, 0);
    const mid = (i: number) => depthOf([0, 1, 2].map((k) => (segs[i].a[k] + segs[i].b[k]) / 2) as [number, number, number], 0, 0);
    for (let k = 1; k < order.length; k++) expect(mid(order[k])).toBeGreaterThanOrEqual(mid(order[k - 1]));
    expect(new Set(order).size).toBe(segs.length);
  });
});
describe('tracePoints', () => {
  it('runs the arm nerve path from the neck to the hand', () => {
    const j = poseJoints('stand');
    const t = tracePoints(j, 'arm');
    expect(t[0]).toEqual(j.neck);
    expect(t.at(-1)).toEqual(j.wristL);
    expect(t.length).toBe(4);
  });
});
describe('closeupCamera', () => {
  it('starts already zoomed in on the part and pushes in slowly', () => {
    expect(closeupCamera(0)).toBeGreaterThanOrEqual(1.6); // tight enough to fill the frame, loose enough to show the head and torso around it
    expect(closeupCamera(90)).toBeGreaterThan(closeupCamera(0));
    expect(closeupCamera(90)).toBeLessThan(2.1);
  });
});
describe('schema view/trace', () => {
  it('accepts closeup view and arm trace', () => {
    expect(VisualSchema.safeParse({ kind: 'figure', pose: 'stand', highlight: 'neck', view: 'closeup', trace: 'arm', label: 'x' }).success).toBe(true);
  });
});

describe('poses from sports-science measurements (see brain-sync/anatomy-reference.md)', () => {
  const deg = (r: number) => (r * 180) / Math.PI;
  /** Forward lean of a segment from vertical (screen y down, +x forward). */
  const lean = (from: number[], to: number[]) => deg(Math.atan2(to[0] - from[0], from[1] - to[1]));
  const trunk = (p: PoseName) => { const j = poseJoints(p); return lean(j.pelvis, j.neck); };
  it('uses Winter segment proportions (upper arm 0.76 of thigh, trunk 1.18, shin = thigh)', () => {
    const j = poseJoints('stand');
    const thigh = dist(j.hipL, j.kneeL);
    expect(dist(j.shoulderL, j.elbowL) / thigh).toBeCloseTo(0.76, 1);
    expect(dist(j.pelvis, j.neck) / thigh).toBeCloseTo(1.18, 1);
    expect(dist(j.kneeL, j.ankleL) / thigh).toBeCloseTo(1.0, 1);
  });
  it('runs upright at top speed (trunk 5-12°) with the front thigh lifted 65-76°', () => {
    expect(trunk('sprint')).toBeGreaterThanOrEqual(5); expect(trunk('sprint')).toBeLessThanOrEqual(12);
    const j = poseJoints('sprint');
    const thighs = [lean(j.kneeL, j.hipL), lean(j.kneeR, j.hipR)].map((a) => -a);
    expect(Math.max(...thighs)).toBeGreaterThanOrEqual(65); expect(Math.max(...thighs)).toBeLessThanOrEqual(76);
  });
  it('drives out of the start leaning 45-52° (first step)', () => {
    expect(trunk('drive')).toBeGreaterThanOrEqual(45); expect(trunk('drive')).toBeLessThanOrEqual(52);
  });
  it('holds a flat back in the three-point stance: hips level with shoulders, down hand on the ground', () => {
    expect(trunk('stance')).toBeGreaterThanOrEqual(80);
    const j = poseJoints('stance');
    expect(Math.abs(j.neck[1] - j.pelvis[1])).toBeLessThan(30);
    expect(Math.max(j.wristL[1], j.wristR[1])).toBeGreaterThan(-100); // wrist about a hand's length above the turf
  });
  it('tackles with the trunk at 50-60° and the head up', () => {
    expect(trunk('tackle')).toBeGreaterThanOrEqual(50); expect(trunk('tackle')).toBeLessThanOrEqual(60);
    const j = poseJoints('tackle');
    expect(trunk('tackle') - lean(j.neck, j.head)).toBeGreaterThanOrEqual(25);
  });
  it('takes off upright with straight knees and arms overhead', () => {
    expect(trunk('jump')).toBeLessThanOrEqual(6);
    const j = poseJoints('jump');
    expect(Math.min(j.wristL[1], j.wristR[1])).toBeLessThan(j.head[1]);
    for (const s of ['L', 'R']) {
      const a = lean(j[`knee${s}`], j[`hip${s}`]), b = lean(j[`ankle${s}`], j[`knee${s}`]);
      expect(Math.abs(a - b)).toBeLessThanOrEqual(10);
    }
  });
});
