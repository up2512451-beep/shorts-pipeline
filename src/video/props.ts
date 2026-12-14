import type { Episode } from '../episode/validate';
import type { Aligned } from '../timing/align';
import type { BeatFrame } from '../timing/beats';

export interface ShortProps extends Record<string, unknown> {
  episode: Episode;
  aligned: Aligned[];
  beats: BeatFrame[];
  totalSec: number;
  audio: string | null; // file name inside the render's public dir
}
