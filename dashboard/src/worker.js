// Kinetic Lab dashboard worker: serves the app, keeps the stats fresh, and
// stores sign-ins, the latest numbers and view history in KV.
import * as yt from './youtube.js';
import * as ig from './instagram.js';
import * as tt from './tiktok.js';
import { fetchSchedule } from './schedule.js';
import seed from '../seed/seed.json';
import bundledSchedule from '../schedule.json';
import estimates from '../estimates.json';

const PLATFORMS = ['youtube', 'instagram', 'tiktok'];
const STALE_MS = 10 * 60e3;
const configured = (env, p) => p === 'youtube' ? !!(env.YT_CLIENT_ID && env.YT_CLIENT_SECRET)
  : p === 'instagram' ? !!(env.IG_APP_ID && env.IG_APP_SECRET)
  : !!(env.TIKTOK_CLIENT_KEY && env.TIKTOK_CLIENT_SECRET);

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    const path = url.pathname;
    try {
      if (path === '/login' && req.method === 'POST') return login(req, env);
      if (path === '/logout') return new Response(null, { status: 302, headers: { Location: '/', 'Set-Cookie': 'kl=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax' } });
      const m = /^\/connect\/(youtube|instagram|tiktok)(\/callback)?$/.exec(path);
      if (m) return m[2] ? callback(m[1], url, env, ctx) : startConnect(m[1], url, req, env);
      if (path.startsWith('/api/')) {
        if (!(await authed(req, env))) return json({ error: 'login' }, 401);
        if (path === '/api/data') return json(await data(env, ctx, false));
        if (path === '/api/refresh' && req.method === 'POST') return json(await data(env, ctx, true));
        if (path === '/api/disconnect' && req.method === 'POST') {
          const p = url.searchParams.get('p');
          if (PLATFORMS.includes(p)) await env.KV.delete(`tok:${p}`);
          return json({ ok: true });
        }
        return json({ error: 'not found' }, 404);
      }
      return env.ASSETS.fetch(req);
    } catch (e) {
      return json({ error: String(e.message || e) }, 500);
    }
  },

  async scheduled(controller, env, ctx) {
    const c = controller.cron;
    if (c === '0,30 * * * *') await refreshPlatform(env, 'youtube');
    else if (c === '10,40 * * * *') await refreshPlatform(env, 'instagram');
    else if (c === '20,50 * * * *') await refreshPlatform(env, 'tiktok');
    else if (c === '5,25,45 * * * *') await refreshSchedule(env);
  },
};

// ---------- auth (one passcode, kept in an HttpOnly cookie) ----------
async function sign(env) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(env.APP_PASSCODE || ''), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode('kinetic-lab-dashboard-v1'));
  return btoa(String.fromCharCode(...new Uint8Array(sig))).replace(/[+/=]/g, (ch) => ({ '+': '-', '/': '_', '=': '' })[ch]);
}
async function authed(req, env) {
  if (!env.APP_PASSCODE) return false;
  const c = (req.headers.get('Cookie') || '').split(/;\s*/).find((x) => x.startsWith('kl='));
  return !!c && c.slice(3) === (await sign(env));
}
async function login(req, env) {
  const form = await req.formData();
  const ok = env.APP_PASSCODE && form.get('passcode') === env.APP_PASSCODE;
  if (!ok) return new Response(null, { status: 302, headers: { Location: '/?login=failed' } });
  return new Response(null, { status: 302, headers: { Location: '/', 'Set-Cookie': `kl=${await sign(env)}; Path=/; Max-Age=31536000; HttpOnly; Secure; SameSite=Lax` } });
}

// ---------- connecting accounts ----------
const mod = { youtube: yt, instagram: ig, tiktok: tt };
const redirectFor = (url, p) => `${url.origin}/connect/${p}/callback`;

async function startConnect(p, url, req, env) {
  if (!(await authed(req, env))) return new Response(null, { status: 302, headers: { Location: '/' } });
  if (!configured(env, p)) return new Response(null, { status: 302, headers: { Location: `/#settings?error=${p}-not-configured` } });
  const state = crypto.randomUUID();
  await env.KV.put(`state:${state}`, p, { expirationTtl: 600 });
  return new Response(null, { status: 302, headers: { Location: mod[p].authUrl(env, redirectFor(url, p), state) } });
}

async function callback(p, url, env, ctx) {
  const state = url.searchParams.get('state');
  const code = url.searchParams.get('code');
  const back = (q) => new Response(null, { status: 302, headers: { Location: `/#settings?${q}` } });
  if (!state || (await env.KV.get(`state:${state}`)) !== p) return back(`error=${p}-expired`);
  await env.KV.delete(`state:${state}`);
  if (!code) return back(`error=${p}-cancelled`);
  try {
    const tok = await mod[p].exchangeCode(env, code, redirectFor(url, p));
    await env.KV.put(`tok:${p}`, JSON.stringify(tok));
    ctx.waitUntil(refreshPlatform(env, p));
    return back(`connected=${p}`);
  } catch (e) {
    return back(`error=${encodeURIComponent(String(e.message || e).slice(0, 200))}`);
  }
}

// ---------- refreshing ----------
async function refreshPlatform(env, p) {
  let tok = await env.KV.get(`tok:${p}`, 'json');
  if (!tok || !configured(env, p)) return null;
  const prev = (await env.KV.get(`data:${p}`, 'json')) || null;
  try {
    if (p === 'instagram') { const n = await ig.maybeRefresh(tok); if (n) { tok = n; await env.KV.put('tok:instagram', JSON.stringify(n)); } }
    if (p === 'tiktok') { const n = await tt.maybeRefresh(env, tok); if (n) { tok = n; await env.KV.put('tok:tiktok', JSON.stringify(n)); } }
    const got = p === 'youtube' ? await yt.fetchYouTube(env, tok) : p === 'instagram' ? await ig.fetchInstagram(env, tok, prev) : await tt.fetchTikTok(env, tok);
    const now = Date.now();
    const d = { ...got, updatedAt: new Date(now).toISOString(), error: null };
    await env.KV.put(`data:${p}`, JSON.stringify(d));
    const hist = (await env.KV.get(`hist:${p}`, 'json')) || seed.history[p] || {};
    for (const v of d.videos) (hist[v.id] ||= []).push([now, v.views]);
    (hist._account ||= []).push([now, d.account.views, d.account.followers, d.account.watchHours]);
    const keep = new Set(d.videos.map((v) => v.id));
    for (const k of Object.keys(hist)) {
      if (k !== '_account' && !keep.has(k)) delete hist[k]; // drops seed rows once real data arrives
      else hist[k] = downsample(hist[k], now);
    }
    await env.KV.put(`hist:${p}`, JSON.stringify(hist));
    return d;
  } catch (e) {
    const d = { ...(prev || {}), error: String(e.message || e), errorAt: new Date().toISOString() };
    await env.KV.put(`data:${p}`, JSON.stringify(d));
    return d;
  }
}

// Keep every point for 3 days, hourly to 30 days, then daily.
export function downsample(series, now) {
  const out = [];
  let lastKept = -Infinity;
  for (const pt of series) {
    const age = now - pt[0];
    const gap = age < 3 * 864e5 ? 0 : age < 30 * 864e5 ? 3600e3 : 864e5;
    if (pt[0] - lastKept >= gap || pt === series[series.length - 1]) { out.push(pt); lastKept = pt[0]; }
  }
  return out;
}

async function refreshSchedule(env) {
  if (!env.GITHUB_TOKEN) return null;
  const s = await fetchSchedule(env);
  if (!s) return null;
  const old = await env.KV.get('schedule');
  const text = JSON.stringify(s);
  if (old !== text) await env.KV.put('schedule', text);
  return s;
}

async function data(env, ctx, force) {
  const out = { now: new Date().toISOString(), platforms: {}, schedule: null, estimateNotes: estimates.notes || [] };
  const jobs = [];
  for (const p of PLATFORMS) {
    const tok = await env.KV.get(`tok:${p}`);
    let d = await env.KV.get(`data:${p}`, 'json');
    const stale = !d || !d.updatedAt || Date.now() - Date.parse(d.updatedAt) > (force ? 2 * 60e3 : STALE_MS);
    if (tok && configured(env, p) && stale) jobs.push(refreshPlatform(env, p).then((n) => { if (n) out.platforms[p].data = n; }));
    out.platforms[p] = { configured: configured(env, p), connected: !!tok, data: d || seed.data[p] || null, seeded: !d };
  }
  await Promise.all(jobs);
  for (const p of PLATFORMS) out.platforms[p].history = (await env.KV.get(`hist:${p}`, 'json')) || seed.history[p] || {};
  let sched = await env.KV.get('schedule', 'json');
  if (!sched && env.GITHUB_TOKEN) sched = await refreshSchedule(env).catch(() => null);
  out.schedule = sched || { ...bundledSchedule, source: { branch: 'bundled with the app' } };
  return out;
}

const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
