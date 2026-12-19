// TikTok: Login Kit + Display API v2 (follower count, per-video views).
import { getJson, postForm, postJson } from './http.js';

const SCOPES = 'user.info.basic,user.info.stats,video.list';

export function authUrl(env, redirectUri, state) {
  const q = new URLSearchParams({ client_key: env.TIKTOK_CLIENT_KEY, scope: SCOPES, response_type: 'code', redirect_uri: redirectUri, state });
  return `https://www.tiktok.com/v2/auth/authorize/?${q}`;
}

function tokenObj(t) {
  if (t.error && t.error !== 'ok') throw new Error(t.error_description || t.error);
  return { access_token: t.access_token, expiresAt: Date.now() + (t.expires_in || 86400) * 1000, refresh_token: t.refresh_token, refreshExpiresAt: Date.now() + (t.refresh_expires_in || 31536000) * 1000 };
}

export async function exchangeCode(env, code, redirectUri) {
  return tokenObj(await postForm('https://open.tiktokapis.com/v2/oauth/token/', { client_key: env.TIKTOK_CLIENT_KEY, client_secret: env.TIKTOK_CLIENT_SECRET, code, grant_type: 'authorization_code', redirect_uri: redirectUri }));
}

// Access tokens last 24 h. Returns a new token object or null.
export async function maybeRefresh(env, tok) {
  if (tok.expiresAt - Date.now() > 3600e3) return null;
  return tokenObj(await postForm('https://open.tiktokapis.com/v2/oauth/token/', { client_key: env.TIKTOK_CLIENT_KEY, client_secret: env.TIKTOK_CLIENT_SECRET, grant_type: 'refresh_token', refresh_token: tok.refresh_token }));
}

export async function fetchTikTok(env, tok) {
  const h = { Authorization: `Bearer ${tok.access_token}` };
  const u = await getJson('https://open.tiktokapis.com/v2/user/info/?fields=open_id,display_name,follower_count,likes_count,video_count', h);
  if (u.error && u.error.code !== 'ok') throw new Error(u.error.message || u.error.code);
  const user = u.data.user;
  // username and profile link need the user.info.profile scope; the handle is set in wrangler.jsonc instead.
  const handle = env.TIKTOK_HANDLE || '';
  const videos = [];
  let cursor;
  for (let i = 0; i < 5; i++) {
    const r = await postJson('https://open.tiktokapis.com/v2/video/list/?fields=id,title,video_description,create_time,cover_image_url,share_url,view_count,like_count,comment_count,share_count,duration', cursor ? { max_count: 20, cursor } : { max_count: 20 }, h);
    if (r.error && r.error.code !== 'ok') throw new Error(r.error.message || r.error.code);
    for (const v of r.data.videos || []) {
      videos.push({
        id: v.id,
        title: (v.title || v.video_description || 'TikTok').split('\n')[0].replace(/#\w+/g, '').trim().slice(0, 90),
        url: v.share_url,
        thumb: v.cover_image_url || null,
        publishedAt: new Date(v.create_time * 1000).toISOString(),
        views: +v.view_count || 0,
        likes: +v.like_count || 0,
        comments: +v.comment_count || 0,
        shares: +v.share_count || 0,
        durationSec: v.duration ?? null,
      });
    }
    if (!r.data.has_more) break;
    cursor = r.data.cursor;
  }
  return {
    account: {
      name: handle ? '@' + handle : user.display_name,
      followers: +user.follower_count || 0,
      views: videos.reduce((a, v) => a + v.views, 0),
      videos: +user.video_count || videos.length,
      watchHours: null,
      url: handle ? `https://www.tiktok.com/@${handle}` : null,
    },
    videos,
    notes: ['TikTok does not share watch time through its public API.'],
  };
}
