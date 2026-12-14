import React from 'react';
import { OffthreadVideo, staticFile } from 'remotion';
import { W, H } from './parts';

/** The AI hero clip, cropped into the visual area, muted (voice carries the audio). */
export const Hero: React.FC<{ clip: string }> = ({ clip }) => (
  <OffthreadVideo src={staticFile(clip)} muted style={{ position: 'absolute', inset: 0, width: W, height: H, objectFit: 'cover' }} />
);
