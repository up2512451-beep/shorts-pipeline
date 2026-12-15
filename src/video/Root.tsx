import React from 'react';
import { Composition } from 'remotion';
import { ShortVideo } from './ShortVideo';
import { theme } from './theme';
import type { ShortProps } from './props';
import fixture from '../../episodes/_fixture/props.json';
import { LongVideo, LONG, type LongProps } from '../longform/LongVideo';

export const Root: React.FC = () => (
  <>
  <Composition
    id="Short"
    component={ShortVideo}
    width={theme.width}
    height={theme.height}
    fps={theme.fps}
    durationInFrames={300}
    defaultProps={fixture as unknown as ShortProps}
    calculateMetadata={({ props }) => ({ durationInFrames: Math.max(1, Math.round(props.totalSec * theme.fps)) })}
  />
  <Composition
    id="Long"
    component={LongVideo}
    width={LONG.width}
    height={LONG.height}
    fps={theme.fps}
    durationInFrames={300}
    defaultProps={{} as unknown as LongProps}
    calculateMetadata={({ props }) => ({ durationInFrames: Math.max(1, Math.round((props.totalSec ?? 10) * theme.fps)) })}
  />
  </>
);
