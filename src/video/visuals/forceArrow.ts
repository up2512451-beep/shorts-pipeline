import { CX, CY } from './parts';

const LENGTH = 300, BODY_Y = CY + 80, CLEAR = 210; // body centre and the gap from it to the arrow's tail

/**
 * Arrow from just outside the body, at angleDeg (0 = right, 90 = up), scaled by grow (0–1).
 * The body shifts against the arrow so body + arrow stay centred on screen.
 */
export function forceArrow(angleDeg: number, grow: number) {
  const r = (angleDeg * Math.PI) / 180;
  const ux = Math.cos(r), uy = -Math.sin(r);
  const bodyX = CX - 250 * ux;
  const x1 = bodyX + CLEAR * ux, y1 = BODY_Y + CLEAR * uy;
  const x2 = x1 + LENGTH * grow * ux, y2 = y1 + LENGTH * grow * uy;
  // Label: above the tip for a mostly-vertical arrow, above the shaft's middle for a mostly-horizontal one.
  const tipX = x1 + LENGTH * ux, tipY = y1 + LENGTH * uy;
  const label = Math.abs(ux) > 0.5 ? { x: (x1 + tipX) / 2, y: Math.min(y1, tipY) - 40 } : { x: tipX, y: tipY - 40 };
  return { x1, y1, x2, y2, bodyX, bodyY: BODY_Y, label };
}
