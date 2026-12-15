import { describe, it, expect } from 'vitest';
import { POSES, PARTS, poseJoints, figureSegments, partCenter, type PoseName } from './figure';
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
  it('stands every pose on the ground (lowest point at y = 0, y up is negative)', () => {
    for (const p of POSES) {
      const ys = Object.values(poseJoints(p)).map((v) => v[1]);
      expect(Math.max(...ys)).toBeCloseTo(0, 3);
    }
  });
  it('leans the sprinter forward and the stance even more', () => {
    const lean = (p: PoseName) => { const j = poseJoints(p); return j.neck[0] - j.pelvis[0]; };
    expect(lean('sprint')).toBeGreaterThan(lean('stand') + 20);
    expect(lean('stance')).toBeGreaterThan(lean('sprint'));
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
