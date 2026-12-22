import { describe, it, expect } from 'vitest';
import { pitchJoints, poseAt, readout, pitchTime, ballAt, cues, LAYBACK_T, HOOK, PITCH_SHOTS, ELBOW_SHOTS, KEYS } from './pitcher';
import { poseJoints } from './figure';

const dist = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const BONES = [['pelvis', 'neck'], ['neck', 'head'], ['shoulderL', 'elbowL'], ['elbowL', 'wristL'], ['shoulderR', 'elbowR'], ['elbowR', 'wristR'], ['hipL', 'kneeL'], ['kneeR', 'ankleR'], ['ankleL', 'toeL']];

describe('pitch motion', () => {
  it('keeps the standing athlete\'s bone lengths through the whole throw', () => {
    const ref = poseJoints('stand');
    for (let t = -1; t <= 0.4; t += 0.05) { const j = pitchJoints(t); for (const [a, b] of BONES) expect(dist(j[a], j[b])).toBeCloseTo(dist(ref[a], ref[b]), 3); }
  });
  it('lays the forearm back behind the elbow, then releases in front of it', () => {
    const back = pitchJoints(LAYBACK_T), rel = pitchJoints(0);
    expect(back.wristL[0]).toBeLessThan(back.elbowL[0] - 100);
    expect(rel.wristL[0]).toBeGreaterThan(rel.elbowL[0]);
    expect(Math.min(...KEYS.map((k) => k.ext))).toBe(poseAt(LAYBACK_T).ext);
  });
  it('throws from above the shoulder and sends the ball toward home', () => {
    const j = pitchJoints(0);
    expect(j.wristL[1]).toBeLessThan(j.shoulderL[1]);
    expect(ballAt(0.05)[0]).toBeGreaterThan(ballAt(0)[0] + 300);
  });
});

describe('shot timing', () => {
  it('stops the readout dead at the value and never passes it', () => {
    for (let f = 0; f < 90; f++) expect(readout(f, HOOK.slam, 105.5)).toBeLessThanOrEqual(105.5);
    expect(readout(HOOK.slam, HOOK.slam, 105.5)).toBe(105.5);
  });
  it('is already mid-throw on frame 0 and releases before the first cut', () => {
    expect(pitchTime('hook', 0, 100)).toBeGreaterThan(-0.1);
    expect(pitchTime('hook', HOOK.cut, 100)).toBeGreaterThan(0);
  });
  it('rewinds to layback', () => { expect(pitchTime('rewind', 90, 90)).toBeCloseTo(LAYBACK_T, 5); });
  it('keeps every sound inside its beat', () => {
    for (const s of PITCH_SHOTS) for (const c of cues('pitch', s, 90)) expect(c.at).toBeLessThan(90);
    for (const s of ELBOW_SHOTS) for (const c of cues('elbow', s, 90)) expect(c.at).toBeLessThan(90);
  });
});
