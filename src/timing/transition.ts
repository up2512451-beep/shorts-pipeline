/** Frames over which one beat's visuals fade out while the next fades in. */
export const FADE_FRAMES = 12;

/** Opacity of a beat's visuals: fade in over FADE_FRAMES, hold, then fade out over FADE_FRAMES after the beat ends. */
export function beatOpacity(localFrame: number, duration: number, first = false): number {
  const fadeIn = first ? 1 : Math.min(1, Math.max(0, localFrame / FADE_FRAMES));
  const fadeOut = Math.min(1, Math.max(0, 1 - (localFrame - duration) / FADE_FRAMES));
  return Math.min(fadeIn, fadeOut);
}
