/** The on-screen "follow + comment" card covers the last CTA_SECONDS of the Short. */
export const CTA_SECONDS = 2.5;
const FADE = 8;

export function ctaOpacity(frame: number, totalFrames: number, fps: number): number {
  const start = totalFrames - Math.round(CTA_SECONDS * fps);
  if (frame < start) return 0;
  return Math.min(1, (frame - start) / FADE);
}
