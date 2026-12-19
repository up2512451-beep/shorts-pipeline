// Instagram, two ways in:
// - Unified login (Meta apps made from late 2026 on): Facebook Login for
//   Business with a configuration id (IG_CONFIG_ID). It gives a system-user
//   token that never expires, used on graph.facebook.com.
// - Instagram Login (older apps): instagram.com OAuth, 60-day tokens on
//   graph.instagram.com, refreshed weekly.
import { getJson, postForm } from './http.js';

export const IG_VERSION = 'v24.0';
const IG_HOST = `https://graph.instagram.com/${IG_VERSION}`;
const FB_HOST = `https://graph.facebook.com/${IG_VERSION}`;
const unified = (env) => !!env.IG_CONFIG_ID;

export function authUrl(env, redirectUri, state) {
  if (unified(env)) {
    const q = new URLSearchParams({ client_id: env.IG_APP_ID, config_id: env.IG_CONFIG_ID, redirect_uri: redirectUri, response_type: 'code', override_default_response_type: 'true', state });
    return `https://www.facebook.com/${IG_VERSION}/dialog/oauth?${q}`;
  }
  const q = new URLSearchParams({ client_id: env.IG_APP_ID, redirect_uri: redirectUri, response_type: 'code', scope: 'instagram_business_basic,instagram_business_manage_insights', state });
  return `https://www.instagram.com/oauth/authorize?${q}`;
}

export async function exchangeCode(env, code, redirectUri) {
  if (unified(env)) {
    const q = new URLSearchParams({ client_id: env.IG_APP_ID, client_secret: env.IG_APP_SECRET, redirect_uri: redirectUri, code });
    const r = await getJson(`${FB_HOST}/oauth/access_token?${q}`);
    const igId = await findAccount(env, r.access_token);
    return { access_token: r.access_token, igId, unified: true, refreshedAt: Date.now() };
  }
  const short = await postForm('https://api.instagram.com/oauth/access_token', { client_id: env.IG_APP_ID, client_secret: env.IG_APP_SECRET, grant_type: 'authorization_code', redirect_uri: redirectUri, code });
  const long = await getJson(`https://graph.instagram.com/access_token?grant_type=ig_exchange_token&client_secret=${encodeURIComponent(env.IG_APP_SECRET)}&access_token=${encodeURIComponent(short.access_token)}`);
  return { access_token: long.access_token, expiresAt: Date.now() + (long.expires_in || 5184000) * 1000, refreshedAt: Date.now() };
}

// Which Instagram account the person picked in the login dialog. The token's
// granular scopes list it; the other two lookups are fallbacks.
export async function findAccount(env, token) {
  const t = encodeURIComponent(token);
  const tries = [
    async () => {
      const r = await getJson(`${FB_HOST}/debug_token?input_token=${t}&access_token=${encodeURIComponent(env.IG_APP_ID + '|' + env.IG_APP_SECRET)}`);
      const g = ((r.data && r.data.granular_scopes) || []).find((x) => /^instagram_/.test(x.scope) && x.target_ids && x.target_ids.length);
      return g && g.target_ids[0];
    },
    async () => {
      const r = await getJson(`${FB_HOST}/me/assigned_instagram_accounts?fields=id&access_token=${t}`);
      return r.data && r.data[0] && r.data[0].id;
    },
    async () => {
      const r = await getJson(`${FB_HOST}/me/accounts?fields=instagram_business_account&access_token=${t}`);
      const pg = (r.data || []).find((x) => x.instagram_business_account);
      return pg && pg.instagram_business_account.id;
    },
  ];
  for (const f of tries) {
    try { const id = await f(); if (id) return String(id); } catch (e) { /* next */ }
  }
  throw new Error('Connected, but no Instagram account came back. Reconnect and tick your Instagram account.');
}

// Instagram Login tokens last 60 days; refresh weekly. Unified tokens never expire.
export async function maybeRefresh(tok) {
  if (tok.unified) return null;
  if (Date.now() - (tok.refreshedAt || 0) < 7 * 86400e3) return null;
  const r = await getJson(`https://graph.instagram.com/refresh_access_token?grant_type=ig_refresh_token&access_token=${encodeURIComponent(tok.access_token)}`);
  return { access_token: r.access_token, expiresAt: Date.now() + (r.expires_in || 5184000) * 1000, refreshedAt: Date.now() };
}

const FULL = ['views', 'reach', 'likes', 'comments', 'shares', 'saved', 'ig_reels_avg_watch_time', 'ig_reels_video_view_total_time', 'reels_skip_rate'];
const CORE = ['views', 'reach', 'likes', 'comments', 'shares', 'saved', 'ig_reels_avg_watch_time'];

// `st.level` remembers which metric set worked, so a failing set is tried once per run.
async function insights(G, id, token, st) {
  const sets = [FULL, CORE, ['views']];
  for (let i = st.level; i < sets.length; i++) {
    const set = sets[i];
    try {
      const r = await getJson(`${G}/${id}/insights?metric=${set.join(',')}&access_token=${encodeURIComponent(token)}`);
      const o = {};
      for (const m of r.data || []) o[m.name] = m.values && m.values[0] ? m.values[0].value : m.total_value ? m.total_value.value : null;
      st.level = i;
      return o;
    } catch (e) { /* try a smaller set: some metrics are still rolling out */ }
  }
  st.level = sets.length - 1;
  return {};
}

// Cloudflare's free plan allows 50 outbound calls per run, so refresh insights
// for at most 15 Reels a run (newest first, then the longest-unrefreshed) and
// keep the last numbers for the rest.
const MAX_INSIGHTS = 15;

export async function fetchInstagram(env, tok, prev) {
  const t = encodeURIComponent(tok.access_token);
  const G = tok.unified ? FB_HOST : IG_HOST;
  const who = tok.unified ? tok.igId : 'me';
  const me = await getJson(`${G}/${who}?fields=username,followers_count,media_count&access_token=${t}`);
  const media = [];
  let url = `${G}/${who}/media?fields=id,caption,media_type,media_product_type,permalink,thumbnail_url,media_url,timestamp,like_count,comments_count&limit=50&access_token=${t}`;
  for (let i = 0; i < 3 && url; i++) {
    const r = await getJson(url);
    media.push(...(r.data || []));
    url = r.paging && r.paging.next;
  }
  const reels = media.filter((m) => m.media_product_type === 'REELS' || m.media_type === 'VIDEO');
  const before = new Map(((prev && prev.videos) || []).map((v) => [v.id, v]));
  const now = Date.now();
  const order = reels.slice().sort((a, b) => {
    const fa = now - Date.parse(a.timestamp) < 7 * 864e5, fb = now - Date.parse(b.timestamp) < 7 * 864e5;
    if (fa !== fb) return fa ? -1 : 1;
    return ((before.get(a.id) || {}).insightsAt || 0) - ((before.get(b.id) || {}).insightsAt || 0);
  });
  const st = { level: 0 };
  const refresh = new Set(order.slice(0, MAX_INSIGHTS).map((m) => m.id));
  const videos = [];
  let watchMs = 0, haveWatch = false;
  for (const m of reels) {
    const old = before.get(m.id);
    if (!refresh.has(m.id) && old) {
      videos.push({ ...old, likes: m.like_count ?? old.likes, comments: m.comments_count ?? old.comments });
      if (Number.isFinite(old.watchMinutes)) { watchMs += old.watchMinutes * 60000; haveWatch = true; }
      continue;
    }
    const ins = await insights(G, m.id, tok.access_token, st);
    if (Number.isFinite(ins.ig_reels_video_view_total_time)) { watchMs += ins.ig_reels_video_view_total_time; haveWatch = true; }
    videos.push({
      insightsAt: now,
      id: m.id,
      title: firstLine(m.caption),
      url: m.permalink,
      thumb: m.thumbnail_url || null,
      publishedAt: m.timestamp,
      views: num(ins.views) ?? 0,
      reach: num(ins.reach),
      likes: num(ins.likes) ?? m.like_count ?? 0,
      comments: num(ins.comments) ?? m.comments_count ?? 0,
      shares: num(ins.shares),
      saves: num(ins.saved),
      avgViewSec: num(ins.ig_reels_avg_watch_time) == null ? null : ins.ig_reels_avg_watch_time / 1000,
      watchMinutes: num(ins.ig_reels_video_view_total_time) == null ? null : ins.ig_reels_video_view_total_time / 60000,
      skipPct: num(ins.reels_skip_rate),
    });
  }
  return {
    account: {
      name: '@' + me.username,
      followers: +me.followers_count || 0,
      views: videos.reduce((a, v) => a + (v.views || 0), 0),
      videos: +me.media_count || videos.length,
      watchHours: haveWatch ? watchMs / 3600e3 : null,
      url: `https://www.instagram.com/${me.username}/`,
    },
    videos,
    notes: haveWatch ? [] : ['Instagram watch time is still rolling out to the API, so it may be missing.'],
  };
}

const num = (x) => (Number.isFinite(+x) && x !== null && x !== undefined ? +x : null);
function firstLine(c) {
  const l = (c || '').split('\n')[0].replace(/#\w+/g, '').trim();
  return l.length > 90 ? l.slice(0, 87) + '…' : l || 'Reel';
}
