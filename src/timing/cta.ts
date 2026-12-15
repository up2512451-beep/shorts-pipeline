/** The on-screen "follow + comment" card covers the last CTA_SECONDS of the Short. */
export const CTA_SECONDS = 2.5;
const FADE = 8;

export function ctaOpacity(frame: number, totalFrames: number, fps: number): number {
  const start = totalFrames - Math.round(CTA_SECONDS * fps);
  if (frame < start) return 0;
  return Math.min(1, (frame - start) / FADE);
}

/** Variant "mid": a short follow prompt at the start of the peak beat (the one before the payoff). */
export const MID_CTA_SECONDS = 2.2;
export function midCtaOpacity(frame: number, beatFrom: number, fps: number): number {
  const local = frame - beatFrom, len = Math.round(MID_CTA_SECONDS * fps);
  if (local < 0 || local > len) return 0;
  return Math.min(1, local / FADE, (len - local) / FADE);
}
