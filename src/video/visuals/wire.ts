export type P3 = [number, number, number];
export type P2 = [number, number];

/** Latitude rings of an ellipsoid (rx wide, ry tall), evenly spaced in height. */
export function ellipsoidRings(rx: number, ry: number, n: number): { rx: number; ry: number; y: number }[] {
  return Array.from({ length: n }, (_, i) => {
    const y = -ry + ((i + 1) * 2 * ry) / (n + 1);
    const t = Math.abs(y) < 1e-9 ? 0 : y;
    return { rx: rx * Math.sqrt(Math.max(0, 1 - (t / ry) ** 2)), ry: rx * 0.14, y: t };
  });
}

/** Eased 0→1 progress of a build-in animation that starts at `start` and lasts `len` frames. */
export function buildIn(localFrame: number, start: number, len: number): number {
  const t = Math.min(1, Math.max(0, (localFrame - start) / len));
  return 1 - (1 - t) ** 3;
}

/** Rotate (yaw then pitch) and perspective-project a 3D point; +z is towards the viewer. */
export function project([x, y, z]: P3, yaw: number, pitch: number, focal = 1400): P2 {
  const x1 = x * Math.cos(yaw) + z * Math.sin(yaw);
  const z1 = -x * Math.sin(yaw) + z * Math.cos(yaw);
  const y2 = y * Math.cos(pitch) - z1 * Math.sin(pitch);
  const z2 = y * Math.sin(pitch) + z1 * Math.cos(pitch);
  const s = focal / (focal - z2);
  const px = x1 * s, py = y2 * s;
  return [Math.abs(px) < 1e-9 ? 0 : px, Math.abs(py) < 1e-9 ? 0 : py];
}

/** Lat/long wireframe of a sphere (or an ellipsoid when sy/sz differ): `lat` rings + `lon` meridians. */
export function sphereLines(r: number, lat: number, lon: number, sy = 1, sz = 1, seg = 48): P3[][] {
  const lines: P3[][] = [];
  for (let i = 1; i <= lat; i++) {
    const phi = -Math.PI / 2 + (i * Math.PI) / (lat + 1);
    lines.push(Array.from({ length: seg + 1 }, (_, k) => {
      const th = (k / seg) * Math.PI * 2;
      return [r * Math.cos(phi) * Math.cos(th), r * sy * Math.sin(phi), r * sz * Math.cos(phi) * Math.sin(th)] as P3;
    }));
  }
  for (let j = 0; j < lon; j++) {
    const th = (j / lon) * Math.PI;
    lines.push(Array.from({ length: seg + 1 }, (_, k) => {
      const phi = (k / seg) * Math.PI * 2;
      return [r * Math.cos(phi) * Math.cos(th), r * sy * Math.sin(phi), r * sz * Math.cos(phi) * Math.sin(th)] as P3;
    }));
  }
  return lines;
}

/** SVG path for a projected 3D polyline. */
export function pathOf(points: P3[], yaw: number, pitch: number, cx: number, cy: number): string {
  return points.map((p, i) => {
    const [x, y] = project(p, yaw, pitch);
    return `${i ? 'L' : 'M'}${(cx + x).toFixed(1)} ${(cy + y).toFixed(1)}`;
  }).join('');
}

/** Depth of a point after the same yaw/pitch rotation as `project`: larger = nearer the viewer. */
export function depthOf([x, y, z]: P3, yaw: number, pitch: number): number {
  const z1 = -x * Math.sin(yaw) + z * Math.cos(yaw);
  return y * Math.sin(pitch) + z1 * Math.cos(pitch);
}
