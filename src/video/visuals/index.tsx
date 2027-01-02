import React from 'react';
import type { Visual } from '../../episode/validate';
import { Title } from './Title';
import { Muscle } from './Muscle';
import { Lever } from './Lever';
import { Force } from './Force';
import { Trajectory } from './Trajectory';
import { Compare } from './Compare';
import { Graph } from './Graph';
import { Hero } from './Hero';
import { Clock } from './Clock';
import { Counter } from './Counter';
import { Figure } from './Figure';
import { Speedometer } from './Speedometer';
import { Impact } from './Impact';
import { Anatomy } from './Anatomy';
import { Scene } from './Scene';
import { Pitch } from './Pitch';
import { Elbow } from './Elbow';
import { Bomb } from './Bomb';
import { Lift } from './Lift';
import { Kick } from './Kick';
import { Rudolph } from './Rudolph';
import { Dash } from './Dash';
import { Hang } from './Hang';
import { Calf } from './Calf';
import { Grip } from './Grip';
import { Abs } from './Abs';
import { Step } from './Step';
import { Squat } from './Squat';
import type { At } from './kick';

export interface VisualProps { localFrame: number; duration: number; line?: string }

/** Visuals that draw the whole 1080x1920 frame themselves (no headline box, no cold-open zoom). */
export const isFullFrame = (v: Visual): boolean => v.kind === 'pitch' || v.kind === 'elbow' || v.kind === 'lift' || v.kind === 'bomb' || v.kind === 'kick' || v.kind === 'rudolph' || v.kind === 'dash' || v.kind === 'hang' || v.kind === 'calf' || v.kind === 'grip' || v.kind === 'abs' || v.kind === 'step' || v.kind === 'squat';

export function renderVisual(v: Visual, localFrame: number, duration: number, line?: string, at: At = (_w, fallback) => fallback): React.ReactElement | null {
  const base = { localFrame, duration, line };
  switch (v.kind) {
    case 'title': return <Title {...base} />;
    case 'muscle': return <Muscle {...base} label={v.label} />;
    case 'lever': return <Lever {...base} pivot={v.pivot} dEffort={v.dEffort} dLoad={v.dLoad} />;
    case 'force': return <Force {...base} label={v.label} magnitude={v.magnitude} angleDeg={v.angleDeg} />;
    case 'trajectory': return <Trajectory {...base} angleDeg={v.angleDeg} label={v.label} />;
    case 'compare': return <Compare {...base} a={v.a} b={v.b} unit={v.unit} />;
    case 'graph': return <Graph {...base} points={v.points} xLabel={v.xLabel} yLabel={v.yLabel} />;
    case 'clock': return <Clock {...base} seconds={v.seconds} label={v.label} />;
    case 'counter': return <Counter {...base} value={v.value} unit={v.unit} label={v.label} decimals={v.decimals} />;
    case 'figure': return <Figure {...base} pose={v.pose} highlight={v.highlight} focus={v.focus} kit={v.kit} view={v.view} trace={v.trace} label={v.label} />;
    case 'speedometer': return <Speedometer {...base} value={v.value} unit={v.unit} label={v.label} max={v.max} />;
    case 'impact': return <Impact {...base} label={v.label} value={v.value} unit={v.unit} kit={v.kit} />;
    case 'anatomy': return <Anatomy {...base} region={v.region} action={v.action} label={v.label} />;
    case 'scene': return <Scene {...base} setting={v.setting} pose={v.pose} kit={v.kit} highlight={v.highlight} shots={v.shots} ruler={v.ruler} rise={v.rise}
      distance={v.distance} compare={v.compare} estimate={v.estimate} label={v.label} />;
    case 'pitch': return <Pitch {...base} shot={v.shot} value={v.value} name={v.name} />;
    case 'elbow': return <Elbow {...base} shot={v.shot} />;
    case 'kick': return <Kick {...base} shot={v.shot} at={at} />;
    case 'rudolph': return <Rudolph {...base} shot={v.shot} at={at} />;
    case 'dash': return <Dash {...base} shot={v.shot} at={at} />;
    case 'hang': return <Hang {...base} shot={v.shot} at={at} />;
    case 'calf': return <Calf {...base} shot={v.shot} at={at} />;
    case 'abs': return <Abs {...base} shot={v.shot} at={at} />;
    case 'step': return <Step {...base} shot={v.shot} at={at} />;
    case 'squat': return <Squat {...base} shot={v.shot} at={at} />;
    case 'grip': return <Grip {...base} shot={v.shot} at={at} />;
    case 'bomb': return <Bomb {...base} shot={v.shot} />;
    case 'lift': return <Lift {...base} shot={v.shot} />;
    case 'hero': return <Hero clip={v.clip} />; // make-short swaps in the fallback when the clip is missing
  }
}
