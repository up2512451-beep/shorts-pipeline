// YouTube: Data API v3 (live counts) + Analytics API (watch time, % viewed).
import { getJson, postForm } from './http.js';

export const YT_SCOPES = 'https://www.googleapis.com/auth/youtube.readonly https://www.googleapis.com/auth/yt-analytics.readonly';

export function authUrl(env, redirectUri, state) {
  const q = new URLSearchParams({ client_id: env.YT_CLIENT_ID, redirect_uri: redirectUri, response_type: 'code', scope: YT_SCOPES, access_type: 'offline', prompt: 'consent', include_granted_scopes: 'true', state });
  return `https://accounts.google.com/o/oauth2/v2/auth?${q}`;
}

export async function exchangeCode(env, code, redirectUri) {
  const t = await postForm('https://oauth2.googleapis.com/token', { code, client_id: env.YT_CLIENT_ID, client_secret: env.YT_CLIENT_SECRET, redirect_uri: redirectUri, grant_type: 'authorization_code' });
  if (!t.refresh_token) throw new Error('Google sent no refresh token. Remove the app at myaccount.google.com/permissions and connect again.');
  return { refresh_token: t.refresh_token, connectedAt: new Date().toISOString() };
}

async function accessToken(env, tok) {
  const t = await postForm('https://oauth2.googleapis.com/token', { client_id: env.YT_CLIENT_ID, client_secret: env.YT_CLIENT_SECRET, refresh_token: tok.refresh_token, grant_type: 'refresh_token' });
  return t.access_token;
}

const ymd = (d) => d.toISOString().slice(0, 10);

export async function fetchYouTube(env, tok) {
  const at = await accessToken(env, tok);
  const h = { Authorization: `Bearer ${at}` };
  const api = 'https://www.googleapis.com/youtube/v3';
  const ch = await getJson(`${api}/channels?part=snippet,statistics,contentDetails&mine=true`, h);
  const c = ch.items && ch.items[0];
  if (!c) throw new Error('No YouTube channel on this Google account.');
  const uploads = c.contentDetails.relatedPlaylists.uploads;

  const ids = [];
  let page = '';
  for (let i = 0; i < 4; i++) {
    const pl = await getJson(`${api}/playlistItems?part=contentDetails&maxResults=50&playlistId=${uploads}${page ? `&pageToken=${page}` : ''}`, h);
    for (const it of pl.items || []) ids.push(it.contentDetails.videoId);
    if (!pl.nextPageToken) break;
    page = pl.nextPageToken;
  }
  const videos = [];
  for (let i = 0; i < ids.length; i += 50) {
    const vs = await getJson(`${api}/videos?part=snippet,statistics,contentDetails,status&id=${ids.slice(i, i + 50).join(',')}`, h);
    for (const v of vs.items || []) {
      if (v.status && v.status.privacyStatus === 'private') continue;
      videos.push({
        id: v.id,
        title: v.snippet.title,
        url: `https://www.youtube.com/shorts/${v.id}`,
        thumb: (v.snippet.thumbnails.medium || v.snippet.thumbnails.default || {}).url || null,
        publishedAt: v.snippet.publishedAt,
        views: +v.statistics.viewCount || 0,
        likes: +v.statistics.likeCount || 0,
        comments: +v.statistics.commentCount || 0,
        durationSec: isoDur(v.contentDetails.duration),
      });
    }
  }

  // Analytics (lags ~2 days). Failures here keep the live counts.
  let watchMinutes = null, analyticsError = null;
  try {
    const start = ymd(new Date(Math.min(...videos.map((v) => Date.parse(v.publishedAt)), Date.now()) - 86400e3));
    const end = ymd(new Date());
    const ya = 'https://youtubeanalytics.googleapis.com/v2/reports';
    const tot = await getJson(`${ya}?ids=channel==MINE&startDate=${start}&endDate=${end}&metrics=estimatedMinutesWatched,views,subscribersGained`, h);
    watchMinutes = tot.rows && tot.rows[0] ? +tot.rows[0][0] : 0;
    const per = await getJson(`${ya}?ids=channel==MINE&startDate=${start}&endDate=${end}&metrics=estimatedMinutesWatched,averageViewDuration,averageViewPercentage&dimensions=video&sort=-estimatedMinutesWatched&maxResults=200`, h);
    const byId = new Map((per.rows || []).map((r) => [r[0], r]));
    for (const v of videos) {
      const r = byId.get(v.id);
      if (r) { v.watchMinutes = +r[1]; v.avgViewSec = +r[2]; v.avgViewPct = +r[3]; }
    }
  } catch (e) { analyticsError = String(e.message || e); }

  return {
    account: {
      name: c.snippet.title,
      followers: +c.statistics.subscriberCount || 0,
      views: +c.statistics.viewCount || 0,
      videos: +c.statistics.videoCount || 0,
      watchHours: watchMinutes == null ? null : watchMinutes / 60,
      url: `https://www.youtube.com/channel/${c.id}`,
    },
    videos,
    notes: analyticsError ? [`Watch time unavailable: ${analyticsError}`] : ['Watch time and % viewed lag about 2 days (YouTube Analytics).'],
  };
}

function isoDur(s) {
  const m = /PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/.exec(s || '');
  return m ? (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0) : null;
}
