import React from 'react';
import type { Visual } from '../../episode/validate';
import { Title } from './Title';

export interface VisualProps { localFrame: number; duration: number }

export function renderVisual(v: Visual, localFrame: number, duration: number): React.ReactElement | null {
  switch (v.kind) {
    case 'title': return <Title localFrame={localFrame} duration={duration} />;
    default: return null;
  }
}
