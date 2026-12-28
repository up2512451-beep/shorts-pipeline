// Live-drawn turn: SVG frames through Chrome (what Remotion does), then H.264. node live_clip.cjs leg.json out.mp4
const { chromium } = require('playwright'), fs = require('fs'), os = require('os'), path = require('path'), { execFileSync } = require('child_process');
(async () => {
  const { load, frame, wrap } = await import(path.join(__dirname, 'live_svg.mjs'));
  const [, , src, out] = process.argv, parts = load(JSON.parse(fs.readFileSync(src))), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'live-'));
  const highlight = parts.map((p) => p.name).filter((n) => /biceps femoris|semi(tend|memb)/.test(n));
  const b = await chromium.launch(), pg = await b.newPage({ viewport: { width: 1080, height: 1920 } }), N = 90, t0 = performance.now();
  let calc = 0;
  await pg.setContent('<style>body{margin:0}</style><div id=r></div>');
  for (let i = 0; i < N; i++) {
    const u = i / (N - 1), t = performance.now();
    const svg = wrap(frame(parts, { yaw: ((146 + 44 * u) * Math.PI) / 180, pitch: 0.05, scale: 0.72 * (1 + 0.13 * u * u * (3 - 2 * u)), highlight }));
    calc += performance.now() - t;
    await pg.evaluate((x) => { document.getElementById('r').innerHTML = x; }, svg);
    await pg.screenshot({ path: `${dir}/${String(i).padStart(3, '0')}.png` });
  }
  console.log(`${N} frames 1080x1920: ${((performance.now() - t0) / N).toFixed(0)} ms each, of which line maths ${(calc / N).toFixed(0)} ms`);
  await b.close();
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-framerate', '30', '-i', `${dir}/%03d.png`, '-c:v', 'libx264', '-threads', '2', '-crf', '16', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out]);
  fs.rmSync(dir, { recursive: true });
})();
