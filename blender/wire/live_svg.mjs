// Draws the exported leg as SVG with hidden lines removed, using the channel's own project()/depthOf() maths.
// node live_svg.mjs leg.json out.svg [yawDegrees] [frames]     frames > 1 times that many frames of a turn
import { readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

// ---- copied from src/video/visuals/wire.ts (project + depthOf in one pass)
const FOCAL = 1400;
function view(P, yaw, pitch, scale) {
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), out = new Float32Array(P.length);
  for (let i = 0; i < P.length; i += 3) {
    const x = P[i] * scale, y = P[i + 1] * scale, z = P[i + 2] * scale;
    const x1 = x * cy + z * sy, z1 = -x * sy + z * cy, y2 = y * cp - z1 * sp, z2 = y * sp + z1 * cp, s = FOCAL / (FOCAL - z2);
    out[i] = x1 * s; out[i + 1] = y2 * s; out[i + 2] = z2;
  }
  return out;
}
const undelta = (d) => { const o = new Float32Array(d.length); for (let i = 0; i < d.length; i++) o[i] = d[i] + (i > 2 ? o[i - 3] : 0); return o; };

export function load(json) {
  return json.parts.map((p) => ({ name: p.name, kind: p.kind, v: undelta(p.v), f: Uint16Array.from(p.f), lines: p.lines.map(([k, q, n]) => ({ k, p: undelta(q), n })) }));
}

const Q = 2, W = 1080 / Q, H = 1920 / Q;           // hidden-line depth map at half size
const STYLE = {
  muscle: { c: '#2F86B8', ring: [1.5, 0.32], fibre: [1.5, 0.55], outline: [2, 0.8] },
  bone: { c: '#CBD5E1', bone: [1.7, 0.45], outline: [2.2, 0.7] },
  tendon: { c: '#94A3B8', ring: [1.5, 0.35], fibre: [1.5, 0.5], outline: [2, 0.7] },
};

export function frame(parts, { yaw, pitch, scale, cx = 480, cy = 855, highlight, hue = '#38BDF8' }) {
  const Z = new Float32Array(W * H).fill(-1e9), ID = new Int16Array(W * H).fill(-1);
  const solids = parts.map((p) => view(p.v, yaw, pitch, scale));
  let lo = 1e9, hi = -1e9;
  parts.forEach((p, id) => {                          // 1. nearest surface at each pixel
    const s = solids[id], f = p.f;
    for (let i = 0; i < s.length; i += 3) { if (s[i + 2] < lo) lo = s[i + 2]; if (s[i + 2] > hi) hi = s[i + 2]; }
    for (let t = 0; t < f.length; t += 3) {
      const a = f[t] * 3, b = f[t + 1] * 3, c = f[t + 2] * 3;
      const ax = (s[a] + cx) / Q, ay = (s[a + 1] + cy) / Q, bx = (s[b] + cx) / Q, by = (s[b + 1] + cy) / Q, dx = (s[c] + cx) / Q, dy = (s[c + 1] + cy) / Q;
      const area = (bx - ax) * (dy - ay) - (by - ay) * (dx - ax);
      if (Math.abs(area) < 1e-6) continue;
      const x0 = Math.max(0, Math.ceil(Math.min(ax, bx, dx))), x1 = Math.min(W - 1, Math.floor(Math.max(ax, bx, dx)));
      const y0 = Math.max(0, Math.ceil(Math.min(ay, by, dy))), y1 = Math.min(H - 1, Math.floor(Math.max(ay, by, dy)));
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const w1 = ((x - ax) * (dy - ay) - (y - ay) * (dx - ax)) / area, w2 = ((bx - ax) * (y - ay) - (by - ay) * (x - ax)) / area;
        if (w1 < 0 || w2 < 0 || w1 + w2 > 1) continue;
        const z = s[a + 2] + w1 * (s[b + 2] - s[a + 2]) + w2 * (s[c + 2] - s[a + 2]), i = y * W + x;
        if (z > Z[i]) { Z[i] = z; ID[i] = id; }
      }
    }
  });
  const bias = 14 * scale, buckets = new Map();        // 3.5 mm: the light solid is not exactly the real surface
  const put = (key, d) => buckets.set(key, (buckets.get(key) ?? '') + d);
  const free = (x, y, z, id) => {
    const px = Math.round((x + cx) / Q), py = Math.round((y + cy) / Q);
    if (px < 0 || py < 0 || px >= W || py >= H) return false;
    const i = py * W + px;
    return z > Z[i] - bias && (ID[i] === id || z > Z[i] - bias * 0.3);
  };
  parts.forEach((p, id) => {                           // 2. keep the pieces of each line that face us and are in front
    const role = highlight.includes(p.name) ? 'hl' : p.kind;
    for (const l of p.lines) {
      const q = view(l.p, yaw, pitch, scale), n = view(l.n, yaw, pitch, 1);
      let pen = false, d = '', sum = 0, m = 0;
      const flush = () => { if (m > 1) { const dep = (sum / m - lo) / (hi - lo); put(`${role}|${l.k}|${dep > 0.6 ? 2 : dep > 0.3 ? 1 : 0}`, d); } pen = false; d = ''; sum = m = 0; };
      for (let i = 0; i < q.length; i += 3) {
        if (n[i + 2] > -0.5 && free(q[i], q[i + 1], q[i + 2], id)) {
          d += `${pen ? 'L' : 'M'}${(q[i] + cx).toFixed(1)} ${(q[i + 1] + cy).toFixed(1)}`; pen = true; sum += q[i + 2]; m++;
          if (m > 24) { const x = `M${(q[i] + cx).toFixed(1)} ${(q[i + 1] + cy).toFixed(1)}`; flush(); d = x; pen = true; m = 1; sum = q[i + 2]; }
        } else if (pen) flush();
      }
      flush();
    }
  });
  outlines(ID, parts, highlight, put);                 // 3. outlines straight from the part map
  let svg = '';
  for (const [key, d] of [...buckets].sort((a, b) => rank(a[0]) - rank(b[0]))) {
    const [role, k, b] = key.split('|'), fade = [0.45, 0.72, 1][b];
    const hl = { ring: [2, 0.5], fibre: [2.8, 1], outline: [3.8, 1] };
    const st = role === 'hl' ? hl[k] : (STYLE[role] ?? STYLE.muscle)[k], c = role === 'hl' ? hue : (STYLE[role] ?? STYLE.muscle).c;
    svg += `<path d="${d}" fill="none" stroke="${c}" stroke-width="${st[0]}" stroke-opacity="${(st[1] * fade).toFixed(2)}" stroke-linejoin="round" stroke-linecap="round"${role === 'hl' ? ' filter="url(#g)"' : ''}/>`;
  }
  return svg;
}
const rank = (k) => (k.startsWith('hl') ? 10 : 0) + (k.includes('outline') ? 5 : 0);

// Walk the borders of the part map (marching squares, one class of pixel against the rest) and smooth the steps.
function outlines(ID, parts, highlight, put) {
  const pr = parts.map((p) => (highlight.includes(p.name) ? 3 : p.kind === 'bone' ? 2 : 1));
  const segs = new Map();
  const add = (o, a, b) => { let m = segs.get(o); if (!m) segs.set(o, (m = new Map())); (m.get(a) ?? m.set(a, []).get(a)).push(b); (m.get(b) ?? m.set(b, []).get(b)).push(a); };
  for (let y = 1; y < H; y++) for (let x = 1; x < W; x++) {
    const i = y * W + x, a = ID[i], l = ID[i - 1], u = ID[i - W], n = W + 1;
    const own = (p, q) => (p < 0 ? q : q < 0 ? p : pr[p] > pr[q] || (pr[p] === pr[q] && p < q) ? p : q);
    if (a !== l) add(own(a, l), y * n + x, (y + 1) * n + x);
    if (a !== u) add(own(a, u), y * n + x, y * n + x + 1);
  }
  for (const [o, m] of segs) {
    const role = pr[o] === 3 ? 'hl' : parts[o].kind;
    for (const pass of [0, 1]) for (const st of m.keys()) {        // open ends first, then closed loops
      if (pass === 0 && m.get(st).length !== 1) continue;
      while (m.get(st).length) {
        const c = [st]; let cur = st;
        for (;;) { const nx = m.get(cur); if (!nx.length) break; const b = nx.pop(), r = m.get(b); r.splice(r.indexOf(cur), 1); c.push(b); cur = b; if (r.length !== 1) break; }
        if (c.length < 8) continue;
        let P = c.map((k) => [((k % (W + 1)) - 0.5) * Q, (Math.floor(k / (W + 1)) - 0.5) * Q]);
        for (let t = 0; t < 6; t++) P = P.map((p, i) => (i && i < P.length - 1 ? [(P[i - 1][0] + 2 * p[0] + P[i + 1][0]) / 4, (P[i - 1][1] + 2 * p[1] + P[i + 1][1]) / 4] : p));
        put(`${role}|outline|2`, P.filter((_, i) => i % 4 === 0 || i === P.length - 1).map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(''));
      }
    }
  }
}

export const wrap = (inner) => `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1920" viewBox="0 0 1080 1920"><defs><radialGradient id="b" cx="0.44" cy="0.44" r="0.5"><stop offset="0" stop-color="#0A1C2C"/><stop offset="1" stop-color="#05070B"/></radialGradient><filter id="g" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="9" result="s"/><feMerge><feMergeNode in="s"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs><rect width="1080" height="1920" fill="url(#b)"/>${inner}</svg>`;

if (process.argv[1]?.endsWith('live_svg.mjs')) {
  const [, , src, out, deg = '170', n = '1'] = process.argv;
  const raw = readFileSync(src), t0 = performance.now(), json = JSON.parse(raw), parts = load(json);
  console.log(`json ${(raw.length / 1024).toFixed(0)} KB, gzip ${(gzipSync(raw).length / 1024).toFixed(0)} KB, load ${(performance.now() - t0).toFixed(0)} ms`);
  const highlight = ['long head of right biceps femoris', 'short head of right biceps femoris', 'right semitendinosus', 'right semimembranosus'];
  const opt = (d) => ({ yaw: (d * Math.PI) / 180, pitch: 0.05, scale: 0.72, highlight });
  const times = []; let svg;
  for (let i = 0; i < +n; i++) {
    const t = performance.now(); svg = wrap(frame(parts, opt(+deg + i * 0.3))); times.push(performance.now() - t);
    writeFileSync(+n > 1 ? out.replace('.svg', `_${String(i).padStart(3, '0')}.svg`) : out, svg);
  }
  times.sort((a, b) => a - b);
  console.log(`frame ${times[times.length >> 1].toFixed(0)} ms median, ${times.at(-1).toFixed(0)} ms max; svg ${(svg.length / 1024).toFixed(0)} KB, ${svg.split('<path').length - 1} paths`);
}
