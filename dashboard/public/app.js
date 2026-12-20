import { PLATFORMS, HOUR, DAY, BENCHMARK_30D, vsEstimate, trend, estimatedCurveItems, futureSlots, viewsAt, median, growthShape, ageLabel, topicEstimate, TOPIC_FACTORS } from './model.js';

const NAMES = { youtube: 'YouTube', instagram: 'Instagram', tiktok: 'TikTok' };
const ABBR = { youtube: 'YT', instagram: 'IG', tiktok: 'TT' };
const CLS = { youtube: 'yt', instagram: 'ig', tiktok: 'tt' };
const COLOR = { youtube: 'var(--yt)', instagram: 'var(--ig)', tiktok: 'var(--tt)', all: 'var(--ice)' };
const FOLLOW = { youtube: 'Subscribers', instagram: 'Followers', tiktok: 'Followers' };
const $app = document.getElementById('app');
const state = { data: null, at: 0, loading: false, error: null };

const nf = new Intl.NumberFormat('en-GB');
const cf = new Intl.NumberFormat('en-GB', { notation: 'compact', maximumFractionDigits: 1 });
const fmt = (n) => (n == null || !Number.isFinite(+n) ? '—' : nf.format(Math.round(n)));
const short = (n) => (n == null || !Number.isFinite(+n) ? '—' : Math.abs(n) >= 10000 ? cf.format(n) : nf.format(Math.round(n)));
const hrs = (h) => (h == null ? '—' : h >= 100 ? nf.format(Math.round(h)) + ' h' : h.toFixed(1) + ' h');
const when = (t) => new Date(t).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const dayFmt = (t) => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
const el = (tag, attrs = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v; else if (k === 'style') e.style.cssText = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids.flat()) if (k != null && k !== false) e.append(k.nodeType ? k : String(k));
  return e;
};
const safeUrl = (u) => (typeof u === 'string' && /^https:\/\//.test(u) ? u : null);
const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Odometer: each digit is a strip of 0-9 that rolls to its value. `from` is the last value shown.
const lastShown = {};
function roll(key, n, cls = 'num') {
  const text = fmt(n);
  const prev = lastShown[key] != null ? fmt(lastShown[key]) : null;
  lastShown[key] = n;
  const start = prev && prev.length === text.length ? prev : text.replace(/\d/g, '0');
  const strips = [];
  const box = el('span', { class: cls, 'aria-label': text, role: 'text' });
  [...text].forEach((ch, i) => {
    if (!/\d/.test(ch)) { box.append(el('span', { class: 'sep', 'aria-hidden': 'true' }, ch)); return; }
    const strip = el('span', {}, Array.from({ length: 10 }, (_, d) => el('span', {}, String(d))));
    const from = +start[i];
    strip.style.transform = `translateY(-${from * 10}%)`;
    strip.style.transitionDelay = `${(text.length - i) * 45}ms`;
    strips.push([strip, +ch]);
    box.append(el('span', { class: 'dg', 'aria-hidden': 'true' }, strip));
  });
  const go = () => strips.forEach(([st, d]) => { st.style.transform = `translateY(-${d * 10}%)`; });
  if (reduced()) go(); else requestAnimationFrame(() => requestAnimationFrame(go));
  return box;
}

// Sliding pill behind the active tab (top tabs on desktop, bottom nav on phones).
function moveIndicators(h) {
  const top = document.querySelector('.tabs');
  const on = top.querySelector(`[data-tab="${h}"]`);
  const ti = top.querySelector('.ind');
  if (on) { ti.style.opacity = 1; ti.style.width = on.offsetWidth + 'px'; ti.style.transform = `translateX(${on.offsetLeft}px)`; } else ti.style.opacity = 0;
  const bn = document.querySelector('.bottom-nav');
  const links = [...bn.querySelectorAll('[data-tab]')];
  const idx = links.findIndex((a) => a.dataset.tab === h);
  const bi = bn.querySelector('.ind');
  bi.style.opacity = idx < 0 ? 0 : 1;
  if (idx >= 0) { bi.style.setProperty('--i', idx); bi.style.setProperty('--c', getComputedStyle(links[idx]).getPropertyValue('--c')); }
}
window.addEventListener('resize', () => moveIndicators((location.hash.slice(1) || 'home').split('?')[0]));

// ---------- data ----------
async function load(force = false) {
  if (state.loading) return;
  state.loading = true;
  document.getElementById('refresh').classList.add('spin');
  try {
    const r = await fetch(force ? '/api/refresh' : '/api/data', { method: force ? 'POST' : 'GET', credentials: 'same-origin' });
    if (r.status === 401) { state.data = null; renderLogin(); return; }
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || r.statusText);
    state.data = await r.json();
    state.at = Date.now();
    state.error = null;
    route();
  } catch (e) {
    state.error = String(e.message || e);
    if (state.data) route(); else $app.replaceChildren(el('div', { class: 'errbox' }, `Couldn't load the stats: ${state.error}`));
  } finally {
    state.loading = false;
    document.getElementById('refresh').classList.remove('spin');
  }
}

function derive(now) {
  const out = {};
  for (const p of PLATFORMS) {
    const P = state.data.platforms[p] || {};
    const d = P.data || { account: {}, videos: [] };
    const videos = (d.videos || []).filter((v) => v.publishedAt).slice().sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
    const live = P.connected && !P.seeded && !d.error;
    // Saved (not live) numbers are read at the time they were saved, not now.
    const asOf = live || !d.updatedAt ? now : Math.min(now, Date.parse(d.updatedAt));
    // Each video's estimate comes from its topic (see topicEstimate in model.js).
    const notes = state.data.estimateNotes || [];
    for (const v of videos) v._est = topicEstimate(p, v, notes);
    const base = { value: BENCHMARK_30D[p], source: 'topic' };
    const medians = { avgViewPct: median(videos.map((v) => v.avgViewPct)), skipPct: median(videos.map((v) => v.skipPct)) };
    out[p] = { ...P, d, account: d.account || {}, videos, base, medians, history: P.history || {}, live, asOf };
  }
  return out;
}

// ---------- routing ----------
window.addEventListener('hashchange', route);
let lastView = null;
function route() {
  const h = (location.hash.slice(1) || 'home').split('?')[0];
  for (const a of document.querySelectorAll('[data-tab]')) a.classList.toggle('on', a.dataset.tab === h);
  moveIndicators(h);
  closeSheet();
  if (!state.data) return;
  document.getElementById('updated').textContent = state.at ? `Updated ${new Date(state.at).toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit' })}` : '';
  const now = Date.now();
  const D = derive(now);
  const fresh = lastView !== h;
  lastView = h;
  $app.classList.toggle('enter', fresh);
  $app.classList.toggle('still', !fresh);
  const view = PLATFORMS.includes(h) ? renderPlatform(h, D, now) : h === 'settings' ? renderSettings(D) : renderHome(D, now);
  const kids = [];
  if (state.error) kids.push(el('div', { class: 'errbox' }, `Last refresh failed: ${state.error}. Showing the last numbers.`));
  $app.replaceChildren(...[...kids, ...view].filter(Boolean));
  if (fresh) window.scrollTo({ top: 0 });
}

// ---------- home ----------
function renderHome(D, now) {
  const acc = (k) => PLATFORMS.reduce((a, p) => a + (Number.isFinite(D[p].account[k]) ? D[p].account[k] : 0), 0);
  const watchKnown = PLATFORMS.filter((p) => Number.isFinite(D[p].account.watchHours));
  const anySeed = PLATFORMS.some((p) => !D[p].live);
  const totalViews = acc('views');
  const bar = el('div', { class: 'lane-bar', role: 'img', 'aria-label': PLATFORMS.map((p) => `${NAMES[p]} ${fmt(D[p].account.views)}`).join(', ') },
    PLATFORMS.map((p) => el('i', { class: CLS[p], 'data-share': totalViews ? (D[p].account.views || 0) / totalViews : 0 })));
  const fill = () => bar.querySelectorAll('i').forEach((i) => { i.style.flexBasis = `calc(${(+i.dataset.share * 100).toFixed(2)}% - 2px)`; });
  if ($app.classList.contains('still')) fill(); else requestAnimationFrame(() => requestAnimationFrame(fill));
  const hero = el('section', { class: 'hero' },
    el('div', {},
      el('div', { class: 'kicker' }, 'Views across all three platforms'),
      roll('total', totalViews, 'hero-total')),
    el('div', { class: 'lanes' }, bar,
      el('div', { class: 'lane-keys' }, PLATFORMS.map((p) => el('span', {}, el('i', { class: `dot ${CLS[p]}` }), NAMES[p], el('b', {}, short(D[p].account.views)))))),
    el('div', { class: 'stats' },
      stat('Watch time', hrs(acc('watchHours')), watchKnown.length < 3 ? `${watchKnown.map((p) => NAMES[p]).join(' and ') || 'None'} only` : 'All platforms'),
      stat('Followers', fmt(acc('followers')), PLATFORMS.map((p) => `${ABBR[p]} ${fmt(D[p].account.followers)}`).join(', ')),
      stat('Videos', fmt(acc('videos')), PLATFORMS.map((p) => `${ABBR[p]} ${fmt(D[p].account.videos)}`).join(', ')),
      last24(D)));

  const tiles = el('section', { class: 'grid g3' }, PLATFORMS.map((p) => platformTile(p, D[p])));
  const growth = growthCard('Growth: actual vs estimated', PLATFORMS, D, now, 'all');
  const recent = el('section', { class: 'grid g3' }, PLATFORMS.map((p) => recentCard(p, D[p], now)));
  const out = [hero];
  if (anySeed) out.push(el('div', { class: 'warnbox' }, 'Some platforms show saved numbers, not live ones, until they are connected. ', el('a', { href: '#settings' }, 'Connect accounts')));
  out.push(tiles, growth, el('h2', { class: 'section' }, 'Latest post on each platform'), recent);
  return out;
}

// Views gained in the last 24 h across platforms, from the saved history.
function last24(D) {
  let gained = 0, covered = 0;
  for (const p of PLATFORMS) {
    for (const [id, s] of Object.entries(D[p].history)) {
      if (id === '_account' || !s.length) continue;
      const end = s[s.length - 1];
      const startT = end[0] - DAY;
      if (s[0][0] > startT) continue;
      gained += end[1] - viewsAt(s, startT);
      covered++;
    }
  }
  return covered ? stat('Last 24 hours', '+' + fmt(gained), 'Views gained, all platforms', gained > 0 ? 'up' : '') : stat('Last 24 hours', '—', 'Shows once a day of history is saved');
}

function stat(k, v, s, cls = '') { return el('div', { class: 'stat' }, el('div', { class: 'k' }, k), el('div', { class: `v ${cls}` }, v), s ? el('div', { class: 's' }, s) : null); }

function srcBadge(P) {
  if (P.d && P.d.error && P.connected) return el('span', { class: 'badge-src err', title: P.d.error }, 'Error');
  if (P.live) return el('span', { class: 'badge-src live' }, el('i'), 'Live');
  return el('span', { class: 'badge-src' }, P.d && P.d.updatedAt ? `Saved ${dayFmt(P.d.updatedAt)}` : 'Not connected');
}

function platformTile(p, P) {
  return el('a', { class: `card ptile ${CLS[p]}`, href: `#${p}` },
    el('div', { class: 'row' }, el('h2', {}, el('i', { class: `dot ${CLS[p]}` }), NAMES[p]), srcBadge(P)),
    roll(`tile-${p}`, P.account.views, 'big'), el('div', { class: 'sub' }, 'views'),
    el('div', { class: 'mini' },
      el('div', {}, el('b', {}, fmt(P.account.followers)), FOLLOW[p]),
      el('div', {}, el('b', {}, hrs(P.account.watchHours)), 'Watch time'),
      el('div', {}, el('b', {}, fmt(P.account.videos)), 'Videos')));
}

function recentCard(p, P, now) {
  const vids = P.videos.slice(0, 1);
  return el('section', { class: `card ${CLS[p]}` },
    el('div', { class: 'card-head' }, el('h2', {}, NAMES[p]), el('a', { href: `#${p}`, class: 'more' }, `See all ${P.videos.length}`)),
    vids.length ? el('div', { class: 'vlist' }, vids.map((v) => videoRow(p, v, P, P.asOf))) : el('div', { class: 'empty' }, 'No posts yet.'));
}

function videoRow(p, v, P, now) {
  const est = vsEstimate(v, v._est.value, now);
  const scale = Math.max(v.views, est.expected, 1) * 1.15;
  const label = est.ratio == null ? est.label : est.ratio >= 1 ? `${est.ratio.toFixed(1)}x est.` : `${Math.round(est.ratio * 100)}% of est.`;
  return el('button', { class: `vrow ${CLS[p]}`, onclick: () => openVideo(p, v.id), 'aria-label': `${v.title}: ${fmt(v.views)} views, ${est.label}` },
    el('div', { class: 'vtitle' }, v.title),
    el('div', { class: 'vmeta' }, el('span', {}, ageLabel((now - Date.parse(v.publishedAt)) / HOUR) + ' ago'), el('span', {}, `est. ${short(est.expected)}`)),
    el('div', { class: 'vright' }, el('div', { class: 'vviews' }, short(v.views)), el('span', { class: `vs ${est.tone}` }, label)),
    el('div', { class: 'pbar', title: `Actual ${fmt(v.views)} vs estimated ${fmt(est.expected)}` },
      el('i', { style: `width:${(v.views / scale) * 100}%` }), est.expected > 0 ? el('b', { style: `left:${(est.expected / scale) * 100}%` }) : null));
}

// ---------- growth chart ----------
function growthSeries(platforms, D, now, daysAhead = 14) {
  const pubs = platforms.flatMap((p) => D[p].videos.map((v) => Date.parse(v.publishedAt)));
  const from = Math.min(...pubs, now - 7 * DAY) - 6 * HOUR;
  const to = now + daysAhead * DAY;
  const sched = (state.data.schedule && state.data.schedule.cadence) || { slotsUk: ['13:00', '18:00'] };
  const fut = futureSlots(now, sched.slotsUk || ['13:00', '18:00'], daysAhead);
  // estimated: sum of each platform's curves (+ future posts at the cadence)
  const steps = 90;
  const est = [];
  for (let i = 0; i <= steps; i++) est.push([from + ((to - from) * i) / steps, 0]);
  for (const p of platforms) {
    // Posted videos use their topic estimate; planned ones the platform starting point.
    const items = D[p].videos.map((v) => ({ t: Date.parse(v.publishedAt), v: v._est.value })).concat(fut.map((t) => ({ t, v: BENCHMARK_30D[p] })));
    const c = estimatedCurveItems(items, from, to, steps);
    c.forEach((pt, i) => { est[i][1] += pt[1]; });
  }
  // actual: sum of per-video histories at each snapshot time
  const hs = platforms.flatMap((p) => Object.entries(D[p].history).filter(([k]) => k !== '_account').map(([, s]) => s));
  let times = [...new Set(hs.flatMap((s) => s.map((pt) => pt[0])))].sort((a, b) => a - b);
  if (times.length > 160) { const step = times.length / 160; times = Array.from({ length: 160 }, (_, i) => times[Math.floor(i * step)]).concat(times[times.length - 1]); }
  const liveNow = platforms.reduce((a, p) => a + D[p].videos.reduce((s, v) => s + (v.views || 0), 0), 0);
  const act = times.map((t) => [t, hs.reduce((a, s) => a + (viewsAt(s, t) ?? 0), 0)]);
  const asOf = Math.max(...platforms.map((p) => D[p].asOf));
  if (!act.length || asOf - act[act.length - 1][0] > 5 * 60e3) act.push([asOf, liveNow]);
  if (pubs.length) act.unshift([Math.min(...pubs), 0]);
  return { from, to, est, act, asOf };
}

function growthCard(title, platforms, D, now, colorKey) {
  const g = growthSeries(platforms, D, now);
  const estNow = viewsAt(g.est, g.asOf) || 0;
  const actNow = g.act[g.act.length - 1][1];
  const ratio = estNow > 0 ? actNow / estNow : null;
  const box = el('div', { class: 'chart' });
  const card = el('section', { class: 'card' },
    el('div', { class: 'card-head' }, el('div', {}, el('h2', {}, title), el('p', { class: 'sub' },
      ratio == null ? 'Not enough data yet.' : [`${fmt(actNow)} views now against ${fmt(estNow)} estimated, `, el('span', { class: 'ratio' }, ratio >= 1 ? `${ratio.toFixed(2)}x ahead` : `${Math.round(ratio * 100)}% of the estimate`), '.']))),
    el('div', { class: 'legend' }, el('span', {}, el('i', { style: `--c:${COLOR[colorKey]}` }), 'Actual'), el('span', {}, el('i', { class: 'dash', style: '--c:var(--slate)' }), 'Estimated (2 posts a day continue)')),
    box,
    el('p', { class: 'note' }, 'Estimate = every Short following its own topic estimate (open a post to see why), summed. Planned posts use the platform starting point. The actual line starts when tracking began.'));
  if ($app.classList.contains('still')) box.dataset.drawn = '1';
  requestAnimationFrame(() => lineChart(box, {
    from: g.from, to: g.to, now,
    series: [{ name: 'Estimated', color: 'var(--slate)', dashed: true, points: g.est }, { name: 'Actual', color: COLOR[colorKey], points: g.act, dots: true }],
  }));
  return card;
}

// Small SVG line chart with a pointer/touch readout.
function lineChart(box, { series, from, to, now, height = 210 }) {
  const draw = () => {
    const W = Math.max(box.clientWidth, 260), H = height, m = { t: 10, r: 10, b: 24, l: 44 };
    const ymax = Math.max(10, ...series.flatMap((s) => s.points.map((p) => p[1]))) * 1.08;
    const x = (t) => m.l + ((t - from) / (to - from || 1)) * (W - m.l - m.r);
    const y = (v) => H - m.b - (v / ymax) * (H - m.t - m.b);
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('height', H);
    svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', series.map((s) => s.name).join(' and ') + ' views over time');
    const add = (tag, a, parent = svg) => { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(a)) if (v != null && v !== "") n.setAttribute(k, v); parent.append(n); return n; };
    const g = add('g', { class: 'grid' });
    for (let i = 0; i <= 3; i++) {
      const v = (ymax / 1.08) * (i / 3);
      add('line', { x1: m.l, x2: W - m.r, y1: y(v), y2: y(v) }, g);
      const t = add('text', { x: m.l - 6, y: y(v) + 4, 'text-anchor': 'end' }); t.textContent = short(v);
    }
    const ticks = Math.max(2, Math.min(6, Math.floor((W - m.l - m.r) / 80)));
    for (let i = 0; i <= ticks; i++) {
      const t = from + ((to - from) * i) / ticks;
      const tx = add('text', { x: x(t), y: H - 6, 'text-anchor': i === 0 ? 'start' : i === ticks ? 'end' : 'middle' }); tx.textContent = dayFmt(t);
    }
    if (now > from && now < to) {
      add('line', { x1: x(now), x2: x(now), y1: m.t, y2: H - m.b, style: 'stroke:var(--hair-2)', 'stroke-dasharray': '2 3' });
      const nt = add('text', { x: x(now) + 4, y: m.t + 10 }); nt.textContent = 'now';
    }
    for (const s of series) {
      if (!s.points.length) continue;
      const d = s.points.map((p, i) => `${i ? 'L' : 'M'}${x(p[0]).toFixed(1)},${y(p[1]).toFixed(1)}`).join('');
      const anim = box.dataset.drawn ? '' : ' draw';
      if (!s.dashed) {
        const gid = 'g' + Math.random().toString(36).slice(2, 8);
        const defs = add('defs', {});
        const lg = add('linearGradient', { id: gid, x1: 0, x2: 0, y1: 0, y2: 1 }, defs);
        add('stop', { offset: 0, style: `stop-color:${s.color};stop-opacity:.22` }, lg);
        add('stop', { offset: 1, style: `stop-color:${s.color};stop-opacity:0` }, lg);
        const last = s.points[s.points.length - 1];
        add('path', { class: anim ? 'area' : '', d: `${d}L${x(last[0]).toFixed(1)},${y(0)}L${x(s.points[0][0]).toFixed(1)},${y(0)}Z`, fill: `url(#${gid})` });
      }
      add('path', { class: (s.dashed ? 'dashed' : '') + anim, pathLength: s.dashed ? null : 1, d, fill: 'none', style: `stroke:${s.color}`, 'stroke-width': s.dashed ? 1.6 : 2.6, 'stroke-dasharray': s.dashed ? '5 4' : null, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' });
      if (s.dots) {
        const dg = add('g', { class: anim ? 'dots' : '' });
        const pts = s.points.length <= 40 ? s.points.slice(0, -1) : [];
        for (const p of pts) add('circle', { cx: x(p[0]), cy: y(p[1]), r: 2.5, style: `fill:${s.color}` }, dg);
        const l = s.points[s.points.length - 1];
        add('circle', { class: anim ? 'now-dot' : '', cx: x(l[0]), cy: y(l[1]), r: 7, style: `fill:${s.color};opacity:.25` });
        add('circle', { cx: x(l[0]), cy: y(l[1]), r: 3.5, style: `fill:${s.color}`, class: anim ? 'now-dot' : '' });
      }
    }
    const cross = add('line', { class: 'cross', y1: m.t, y2: H - m.b, style: 'stroke:var(--slate)', 'stroke-width': 1, opacity: 0 });
    box.replaceChildren(svg);
    box.dataset.drawn = '1';
    const tip = document.getElementById('tip');
    const move = (ev) => {
      const r = svg.getBoundingClientRect();
      const px = ((ev.clientX - r.left) / r.width) * W;
      const t = from + ((px - m.l) / (W - m.l - m.r)) * (to - from);
      if (t < from || t > to) return hide();
      cross.setAttribute('x1', x(t)); cross.setAttribute('x2', x(t)); cross.setAttribute('opacity', .6);
      tip.replaceChildren(el('b', {}, when(t)), ...series.map((s) => { const v = viewsAt(s.points, t); return el('div', {}, `${s.name}: ${v == null ? '—' : fmt(v)}`); }));
      tip.hidden = false;
      const tw = tip.offsetWidth;
      tip.style.left = Math.min(window.innerWidth - tw - 8, Math.max(8, ev.clientX - tw / 2)) + 'px';
      tip.style.top = Math.max(8, ev.clientY - tip.offsetHeight - 18) + 'px';
    };
    const hide = () => { tip.hidden = true; cross.setAttribute('opacity', 0); };
    svg.addEventListener('pointermove', move);
    svg.addEventListener('pointerdown', move);
    svg.addEventListener('pointerleave', hide);
  };
  draw();
  if (box._ro) box._ro.disconnect();
  let lastW = box.clientWidth;
  box._ro = new ResizeObserver(() => { if (Math.abs(box.clientWidth - lastW) > 4) { lastW = box.clientWidth; draw(); } });
  box._ro.observe(box);
}

// ---------- next up ----------
function renderPlatform(p, D, now) {
  const P = D[p];
  const head = el('section', { class: `phead ${CLS[p]}` },
    el('div', { class: 'row' },
      el('div', {}, el('h1', {}, el('i', { class: 'dot' }), NAMES[p]), el('div', { class: 'sub' }, P.account.name || '')), srcBadge(P)),
    el('div', {}, el('div', { class: 'kicker' }, 'Total views'), roll(`page-${p}`, P.account.views, 'hero-total')),
    P.d.error && P.connected ? el('div', { class: 'errbox', style: 'margin-top:10px' }, `Last refresh failed: ${P.d.error}`) : null,
    !P.connected ? el('div', { class: 'warnbox', style: 'margin-top:10px' }, `Showing saved numbers. `, el('a', { href: '#settings' }, `Connect ${NAMES[p]}`), ' for live stats.') : null);
  const stats = el('div', { class: 'stats' },
    stat('Watch time', hrs(P.account.watchHours), p === 'tiktok' ? 'Not in TikTok\'s API' : p === 'youtube' ? 'Lags ~2 days' : 'Reels'),
    stat(FOLLOW[p], fmt(P.account.followers), ''),
    stat('Videos', fmt(P.account.videos), ''),
    stat('Estimate start', fmt(P.base.value), 'Views by 30 days, then adjusted per topic'));
  const growth = growthCard(`${NAMES[p]} growth: actual vs estimated`, [p], D, now, p);
  const list = el('section', { class: `card ${CLS[p]}` }, el('div', { class: 'card-head' }, el('h2', {}, 'Every post'), el('span', { class: 'note' }, 'Tap a post for its trend')),
    P.videos.length ? el('div', { class: 'vlist' }, P.videos.map((v) => videoRow(p, v, P, P.asOf))) : el('div', { class: 'empty' }, 'No posts yet.'));
  const notes = (P.d.notes || []).map((n) => el('p', { class: 'note' }, n));
  return [head, stats, growth, list, ...notes];
}

// ---------- video detail ----------
function openVideo(p, id) {
  const now = Date.now();
  const D = derive(now);
  const P = D[p];
  const v = P.videos.find((x) => x.id === id);
  if (!v) return;
  const series = P.history[id] || [];
  const at = P.asOf;
  const tr = trend(v, series, { platform: p, base30: v._est.value, baseSource: 'topic', medians: P.medians }, at);
  const pub = Date.parse(v.publishedAt);
  const to = Math.max(now + 2 * DAY, pub + 7 * DAY);
  const expPts = Array.from({ length: 61 }, (_, i) => { const t = pub + ((to - pub) * i) / 60; return [t, v._est.value * growthShape((t - pub) / HOUR)]; });
  const actPts = [[pub, 0], ...series.filter((pt) => pt[0] > pub)];
  if (at - actPts[actPts.length - 1][0] > 5 * 60e3) actPts.push([at, v.views]);
  const box = el('div', { class: 'chart' });
  const m = [];
  const add = (k, val) => { if (val != null && val !== '—') m.push(el('div', {}, el('span', {}, k), el('b', {}, val))); };
  add('Views', fmt(v.views)); add('Estimated now', fmt(tr.estimate.expected));
  add('Likes', v.likes == null ? null : fmt(v.likes)); add('Comments', v.comments == null ? null : fmt(v.comments));
  add('Shares', v.shares == null ? null : fmt(v.shares)); add('Saves', v.saves == null ? null : fmt(v.saves));
  add('Avg % viewed', Number.isFinite(v.avgViewPct) ? Math.round(v.avgViewPct) + '%' : null);
  add('Avg watch', Number.isFinite(v.avgViewSec) ? v.avgViewSec.toFixed(1) + ' s' : null);
  add('Watch time', Number.isFinite(v.watchMinutes) ? hrs(v.watchMinutes / 60) : null);
  add('Skip rate', Number.isFinite(v.skipPct) ? Math.round(v.skipPct) + '%' : null);
  add('For You share', Number.isFinite(v.fypPct) ? Math.round(v.fypPct) + '%' : null);
  add('Finished', Number.isFinite(v.finishPct) ? v.finishPct.toFixed(1) + '%' : null);
  const sheet = document.getElementById('sheet');
  const link = safeUrl(v.url);
  sheet.replaceChildren(...[
    el('div', { class: 'grab' }),
    el('button', { class: 'icon-btn close', 'aria-label': 'Close', onclick: closeSheet }, '✕'),
    el('div', { class: `kicker ${CLS[p]}` }, el('i', { class: 'dot' }), `${NAMES[p]}, posted ${when(pub)}`),
    P.live ? null : el('p', { class: 'note' }, `Saved numbers from ${when(at)}. Connect ${NAMES[p]} in Settings for live ones.`),
    el('h2', { id: 'sheet-title' }, v.title),
    el('div', { class: `explain ${CLS[p]}` }, el('div', { class: 'phase' }, `${tr.phase}, ${tr.estimate.label.charAt(0).toLowerCase()}${tr.estimate.label.slice(1)}`), el('div', {}, tr.text)),
    estimateWhy(p, v),
    el('div', { class: 'legend' }, el('span', {}, el('i', { style: `--c:${COLOR[p]}` }), 'Actual'), el('span', {}, el('i', { class: 'dash', style: '--c:var(--slate)' }), 'Estimate for this topic')),
    box,
    el('div', { class: 'metrics' }, m),
    link ? el('a', { class: 'btn', href: link, target: '_blank', rel: 'noopener' }, `Open on ${NAMES[p]}`) : null].filter(Boolean));
  const bd = document.getElementById('sheet-backdrop');
  clearTimeout(sheetTimer);
  bd.hidden = false; sheet.hidden = false;
  void sheet.offsetHeight;
  bd.classList.add('open'); sheet.classList.add('open');
  sheet.querySelector('.close').focus({ preventScroll: true });
  requestAnimationFrame(() => lineChart(box, { from: pub, to, now: at, height: 190, series: [{ name: 'Typical', color: 'var(--slate)', dashed: true, points: expPts }, { name: 'Actual', color: COLOR[p], points: actPts, dots: true }] }));
}
// Why this video's estimate is what it is: starting point × each topic factor.
function estimateWhy(p, v) {
  const e = v._est;
  const rows = [el('li', {}, `Starting point for a new channel's Short on ${NAMES[p]}: ${fmt(e.base)} views by 30 days`)];
  for (const f of e.factors) rows.push(el('li', {}, el('b', {}, `${f.m >= 1 ? '+' : '−'}${Math.round(Math.abs(f.m - 1) * 100)}% `), f.why));
  if (!e.factors.length) rows.push(el('li', {}, 'No topic factors found, so it stays at the starting point'));
  return el('details', { class: 'why' }, el('summary', {}, `Topic estimate: ${fmt(e.value)} views by 30 days`), el('ul', {}, rows));
}

let sheetTimer;
function closeSheet() {
  const sheet = document.getElementById('sheet'), bd = document.getElementById('sheet-backdrop');
  document.getElementById('tip').hidden = true;
  if (sheet.hidden) return;
  sheet.classList.remove('open'); bd.classList.remove('open');
  clearTimeout(sheetTimer);
  sheetTimer = setTimeout(() => { sheet.hidden = true; bd.hidden = true; }, reduced() ? 0 : 320);
}
document.getElementById('sheet-backdrop').addEventListener('click', closeSheet);
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeSheet(); });

// ---------- settings ----------
function renderSettings(D) {
  const q = new URLSearchParams((location.hash.split('?')[1] || ''));
  const msg = q.get('connected') ? el('div', { class: 'warnbox' }, `${NAMES[q.get('connected')] || 'Account'} connected. Its numbers appear within a minute.`) : q.get('error') ? el('div', { class: 'errbox' }, `Couldn't connect: ${q.get('error').replace(/-/g, ' ')}`) : null;
  const rows = PLATFORMS.map((p) => {
    const P = D[p];
    const status = !P.configured ? 'Needs setting up first (see the setup guide)' : P.connected ? (P.d.error ? `Connected, last refresh failed: ${P.d.error}` : `Connected, updated ${P.d.updatedAt ? when(P.d.updatedAt) : 'soon'}`) : 'Not connected';
    return el('div', { class: 'conn' },
      el('div', {}, el('div', { style: 'font-weight:600;color:var(--white)' }, NAMES[p]), el('div', { class: 'note' }, status)),
      P.connected ? el('button', { class: 'btn danger', onclick: async () => { await fetch(`/api/disconnect?p=${p}`, { method: 'POST' }); load(); } }, 'Disconnect')
        : el('a', { class: 'btn primary', href: P.configured ? `/connect/${p}` : null, 'aria-disabled': P.configured ? null : 'true', style: P.configured ? '' : 'opacity:.5;pointer-events:none' }, 'Connect'));
  });
  const base = PLATFORMS.map((p) => el('div', {}, el('b', {}, NAMES[p]), `: starting point ${fmt(D[p].base.value)} views by 30 days for a new channel's Short.`));
  const rules = el('ul', { class: 'note' }, TOPIC_FACTORS.map((f) => el('li', {}, `${f.why}: YouTube ×${f.m[0]}, Instagram ×${f.m[1]}, TikTok ×${f.m[2]}`)),
    el('li', {}, 'YouTube only: UK evening slot ×1.2, UK midday ×0.85'));
  return [
    el('h1', {}, 'Settings'), msg,
    el('section', { class: 'card' }, el('h2', {}, 'Accounts'), el('p', { class: 'sub' }, 'Stats refresh every 30 minutes, and when you open the app.'), ...rows),
    el('section', { class: 'card' }, el('h2', {}, 'How estimates work'), el('div', { class: 'later' }, base),
      el('p', { class: 'note' }, 'Each Short gets its own estimate from what it is about, not from how your earlier videos did: the starting point above, adjusted for each topic factor below (plus any extra notes, like a news peg). Views are expected to rise fast in the first day, then flatten. The trend text compares the last 24 hours with the 24 hours before.'), rules),
    el('section', { class: 'card' }, el('h2', {}, 'Install on your phone'), el('p', { class: 'sub' }, 'iPhone: in Safari, tap Share, then Add to Home Screen. Android: open the Chrome menu and tap Install app. Windows: click the install icon in the Edge or Chrome address bar.')),
    el('a', { class: 'btn', href: '/logout' }, 'Sign out'),
  ];
}

// ---------- login ----------
function renderLogin() {
  const failed = new URLSearchParams(location.search).get('login') === 'failed';
  for (const a of document.querySelectorAll('[data-tab]')) a.classList.remove('on');
  $app.replaceChildren(el('form', { class: 'login', method: 'POST', action: '/login' },
    el('img', { src: '/icon-512.png', alt: '', width: 88, height: 88, style: 'margin:0 auto;border-radius:50%' }),
    el('h1', {}, 'Kinetic Lab analytics'),
    failed ? el('div', { class: 'errbox' }, 'Wrong passcode. Try again.') : null,
    el('input', { type: 'password', name: 'passcode', placeholder: 'Passcode', autocomplete: 'current-password', required: true, 'aria-label': 'Passcode' }),
    el('button', { class: 'btn primary', type: 'submit', style: 'justify-content:center' }, 'Open dashboard')));
}

// ---------- boot ----------
document.getElementById('refresh').addEventListener('click', () => load(true));
document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - state.at > 60e3) load(); });
setInterval(() => { if (!document.hidden) load(); }, 5 * 60e3);
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
load();
