// Kinetic Lab dashboard: pure maths shared by the app (browser) and the tests.
// No DOM, no network. Times are epoch milliseconds, ages are hours.

export const HOUR = 3600e3;
export const DAY = 24 * HOUR;
export const PLATFORMS = ['youtube', 'instagram', 'tiktok'];

// Shape of a typical Short's lifetime views: fast at first, then a long tail.
// g(h) = ln(1 + h/TAU) / ln(1 + 720/TAU), so g(30 days) = 1.
export const TAU = 6;
const G30 = Math.log(1 + 720 / TAU);
export function growthShape(hours) {
  if (!(hours > 0)) return 0;
  return Math.log(1 + hours / TAU) / G30;
}

// Starting guesses for 30-day views of a new channel's Short, used until a
// platform has 3 Shorts at least 12 hours old. YouTube: vidIQ's new-channel
// median (~1.3k over the first 10 Shorts). Instagram and TikTok: rough guesses.
export const BENCHMARK_30D = { youtube: 1300, instagram: 1000, tiktok: 300 };
export const MIN_AGE_FOR_BASELINE_H = 12;

export function median(xs) {
  const a = xs.filter((x) => Number.isFinite(x)).sort((p, q) => p - q);
  if (!a.length) return null;
  const m = a.length >> 1;
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
}

// 30-day baseline for a platform: the median of each Short's views scaled up
// to 30 days by the growth shape. Falls back to the benchmark.
export function baseline(platform, videos, now) {
  const implied = videos
    .filter((v) => v.publishedAt && Number.isFinite(v.views))
    .map((v) => ({ v, h: (now - Date.parse(v.publishedAt)) / HOUR }))
    .filter(({ h }) => h >= MIN_AGE_FOR_BASELINE_H)
    .map(({ v, h }) => v.views / growthShape(h));
  // Blend own median with the benchmark (in log space), trusting own data more
  // as Shorts accumulate: w = n / (n + 5). Avoids silly ratios on a cold start.
  if (implied.length >= 3) {
    const own = Math.max(1, median(implied));
    const bench = BENCHMARK_30D[platform] ?? 500;
    const w = implied.length / (implied.length + 5);
    return { value: Math.exp(w * Math.log(own) + (1 - w) * Math.log(bench)), source: 'own', n: implied.length, own };
  }
  return { value: BENCHMARK_30D[platform] ?? 500, source: 'benchmark', n: implied.length };
}

export function expectedViews(base30, publishedAt, at) {
  return base30 * growthShape((at - Date.parse(publishedAt)) / HOUR);
}

// Views at time t from a sorted [[t, views], ...] series, linear in between.
export function viewsAt(series, t) {
  if (!series || !series.length) return null;
  if (t <= series[0][0]) return t === series[0][0] ? series[0][1] : null;
  for (let i = 1; i < series.length; i++) {
    const [t1, v1] = series[i];
    if (t <= t1) {
      const [t0, v0] = series[i - 1];
      return v0 + ((v1 - v0) * (t - t0)) / (t1 - t0 || 1);
    }
  }
  return series[series.length - 1][1];
}

// Performance against the estimate: ratio and a label.
export function vsEstimate(video, base30, now) {
  const exp = expectedViews(base30, video.publishedAt, now);
  const ageH = (now - Date.parse(video.publishedAt)) / HOUR;
  if (!(exp > 0) || ageH < 1) return { expected: exp || 0, ratio: null, label: 'Too new', tone: 'neutral' };
  const ratio = video.views / exp;
  let label = 'On track', tone = 'neutral';
  if (ratio >= 1.5) { label = 'Well ahead'; tone = 'good'; }
  else if (ratio >= 1.1) { label = 'Ahead'; tone = 'good'; }
  else if (ratio < 0.5) { label = 'Well behind'; tone = 'bad'; }
  else if (ratio < 0.9) { label = 'Behind'; tone = 'warn'; }
  return { expected: exp, ratio, label, tone };
}

const fmt = (n) => Math.round(n).toLocaleString('en-GB');
const pct = (x) => `${Math.round(x)}%`;

// Trend for one video from its view history, plus a plain-English explanation.
// ctx: { platform, base30, medians: { avgViewPct, skipPct } }
export function trend(video, series, ctx, now) {
  const ageH = (now - Date.parse(video.publishedAt)) / HOUR;
  const s = (series || []).filter((p) => Number.isFinite(p[1])).sort((a, b) => a[0] - b[0]);
  const vNow = video.views;
  const win = ageH >= 48 ? 24 : ageH >= 12 ? 6 : null;
  let gained = null, prevGained = null, rateNow = null, ratePrev = null;
  if (win && s.length) {
    const v1 = viewsAt(s, now - win * HOUR);
    const v2 = viewsAt(s, now - 2 * win * HOUR);
    if (v1 != null) { gained = vNow - v1; rateNow = gained / win; }
    if (v1 != null && v2 != null) { prevGained = v1 - v2; ratePrev = prevGained / win; }
  }
  const est = vsEstimate(video, ctx.base30, now);

  let phase;
  if (ageH < 3) phase = 'Just posted';
  else if (rateNow == null) phase = ageH < 48 ? 'Early days' : 'Not enough history';
  else if (ageH >= 48 && rateNow < 1 / 6) phase = 'Stalled';
  else if (ratePrev != null && ratePrev > 0 && rateNow >= ratePrev * 1.3) phase = 'Accelerating';
  else if (ratePrev != null && ratePrev > 0 && rateNow <= ratePrev * 0.5) phase = 'Slowing';
  else phase = 'Steady';

  const lines = [];
  if (gained != null) {
    let l = `Gained ${fmt(gained)} views in the last ${win} hours`;
    if (prevGained != null && prevGained > 0) {
      const r = gained / prevGained;
      l += r >= 1.05 ? `, ${r.toFixed(1)}x the ${win} hours before.` : r <= 0.95 ? `, down from ${fmt(prevGained)} the ${win} hours before.` : ', about the same as before.';
    } else l += '.';
    lines.push(l);
  }
  if (est.ratio != null) {
    const who = ctx.baseSource === 'own' ? 'a typical Kinetic Lab Short' : 'a typical new channel\'s Short';
    if (est.ratio >= 1.1) lines.push(`Running ${est.ratio.toFixed(1)}x ahead of ${who} at ${ageLabel(ageH)} old (about ${fmt(est.expected)} expected).`);
    else if (est.ratio <= 0.9) lines.push(`Running at ${pct(est.ratio * 100)} of ${who} at ${ageLabel(ageH)} old (about ${fmt(est.expected)} expected).`);
    else lines.push(`In line with ${who} at ${ageLabel(ageH)} old.`);
  }
  const why = [];
  const m = ctx.medians || {};
  if (Number.isFinite(video.avgViewPct) && Number.isFinite(m.avgViewPct)) {
    if (video.avgViewPct >= m.avgViewPct + 8) why.push(`viewers watch more of it than usual (${pct(video.avgViewPct)} vs ${pct(m.avgViewPct)} typical)`);
    else if (video.avgViewPct <= m.avgViewPct - 8) why.push(`viewers drop off earlier than usual (${pct(video.avgViewPct)} watched vs ${pct(m.avgViewPct)})`);
  }
  if (Number.isFinite(video.skipPct) && Number.isFinite(m.skipPct)) {
    if (video.skipPct <= m.skipPct - 8) why.push(`the hook holds (only ${pct(video.skipPct)} skip vs ${pct(m.skipPct)} typical)`);
    else if (video.skipPct >= m.skipPct + 8) why.push(`the hook loses people (${pct(video.skipPct)} skip vs ${pct(m.skipPct)})`);
  }
  if (Number.isFinite(video.fypPct)) {
    if (video.fypPct >= 60) why.push(`TikTok is pushing it on For You (${pct(video.fypPct)} of views)`);
    else if (video.views > 0) why.push(`TikTok isn't pushing it to For You yet (${pct(video.fypPct)} of views)`);
  }
  if (phase === 'Stalled') why.push('the feed has stopped testing it, typical after 2 to 3 days for a Short');
  if (why.length) lines.push('Likely why: ' + why.join('; ') + '.');
  if (!lines.length) lines.push(ageH < 3 ? 'Too new to read. Check back in a few hours.' : 'Not enough history yet. The trend appears once a few snapshots are saved.');
  return { phase, gained, window: win, rateNow, ratePrev, estimate: est, text: lines.join(' ') };
}

export function ageLabel(h) {
  if (h < 1) return `${Math.max(1, Math.round(h * 60))} min`;
  if (h < 48) return `${Math.round(h)} h`;
  return `${Math.round(h / 24)} days`;
}

// Estimated account views over time: the sum of every Short's expected curve,
// plus future Shorts at the planned cadence. Returns [[t, views], ...].
export function estimatedCurve(base30, publishTimes, from, to, steps = 60, futureTimes = []) {
  const all = [...publishTimes, ...futureTimes].map((p) => (typeof p === 'number' ? p : Date.parse(p)));
  const out = [];
  for (let i = 0; i <= steps; i++) {
    const t = from + ((to - from) * i) / steps;
    let sum = 0;
    for (const p of all) if (p <= t) sum += base30 * growthShape((t - p) / HOUR);
    out.push([t, sum]);
  }
  return out;
}

// Planned future posting times (UK slots, "HH:MM") for the next `days` days.
// December/winter UK time equals UTC; summer adds an hour (handled roughly).
export function futureSlots(now, slotsUk, days) {
  const out = [];
  const start = new Date(now);
  for (let d = 0; d <= days; d++) {
    for (const s of slotsUk) {
      const [hh, mm] = s.split(':').map(Number);
      const t = Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate() + d, hh - ukOffsetHours(now), mm);
      if (t > now) out.push(t);
    }
  }
  return out;
}

export function ukOffsetHours(t) {
  // BST: last Sunday of March 01:00 UTC to last Sunday of October 01:00 UTC.
  const y = new Date(t).getUTCFullYear();
  const lastSun = (m) => { const d = new Date(Date.UTC(y, m + 1, 0)); d.setUTCDate(d.getUTCDate() - d.getUTCDay()); return Date.UTC(y, m, d.getUTCDate(), 1); };
  return t >= lastSun(2) && t < lastSun(9) ? 1 : 0;
}

// Account total views over time from per-video histories: [[t, total], ...].
export function accountSeries(histories, times) {
  return times.map((t) => [t, histories.reduce((a, s) => a + (viewsAt(s, t) ?? 0), 0)]);
}
