import { describe, it, expect, vi, afterEach } from 'vitest';
import { fetchYouTube } from '../src/youtube.js';
import { fetchInstagram, exchangeCode, authUrl } from '../src/instagram.js';
import { fetchTikTok } from '../src/tiktok.js';
import { downsample } from '../src/worker.js';

const reply = (body, status = 200) => new Response(JSON.stringify(body), { status });
function route(table) {
  const calls = [];
  vi.stubGlobal('fetch', async (url, init) => {
    const u = String(url);
    calls.push(u);
    for (const [re, fn] of table) if (re.test(u)) return fn(u, init);
    throw new Error('unexpected ' + u);
  });
  return calls;
}
afterEach(() => vi.unstubAllGlobals());

describe('fetchYouTube', () => {
  it('maps channel, videos and analytics', async () => {
    route([
      [/oauth2\.googleapis\.com\/token/, () => reply({ access_token: 'at' })],
      [/\/channels\?/, () => reply({ items: [{ id: 'UC1', snippet: { title: 'Kinetic Lab' }, statistics: { subscriberCount: '12', viewCount: '5000', videoCount: '2' }, contentDetails: { relatedPlaylists: { uploads: 'UU1' } } }] })],
      [/playlistItems/, () => reply({ items: [{ contentDetails: { videoId: 'a' } }, { contentDetails: { videoId: 'b' } }] })],
      [/\/videos\?/, () => reply({ items: [
        { id: 'a', snippet: { title: 'A', publishedAt: '2026-12-15T18:30:00Z', thumbnails: { default: { url: 'https://i/a' } } }, statistics: { viewCount: '1290', likeCount: '20' }, contentDetails: { duration: 'PT38S' }, status: { privacyStatus: 'public' } },
        { id: 'b', snippet: { title: 'B', publishedAt: '2026-12-16T18:30:00Z', thumbnails: {} }, statistics: { viewCount: '5' }, contentDetails: { duration: 'PT1M2S' }, status: { privacyStatus: 'private' } }] })],
      [/reports.*dimensions=video/, () => reply({ rows: [['a', 900, 24, 63]] })],
      [/reports/, () => reply({ rows: [[1200, 1300, 3]] })],
    ]);
    const r = await fetchYouTube({ YT_CLIENT_ID: 'x', YT_CLIENT_SECRET: 'y' }, { refresh_token: 'r' });
    expect(r.account).toMatchObject({ followers: 12, views: 5000, videos: 2, watchHours: 20 });
    expect(r.videos).toHaveLength(1); // private skipped
    expect(r.videos[0]).toMatchObject({ id: 'a', views: 1290, likes: 20, durationSec: 38, avgViewPct: 63, avgViewSec: 24, watchMinutes: 900 });
  });
  it('keeps live counts when Analytics fails', async () => {
    route([
      [/oauth2\.googleapis\.com\/token/, () => reply({ access_token: 'at' })],
      [/\/channels\?/, () => reply({ items: [{ id: 'UC1', snippet: { title: 'K' }, statistics: { subscriberCount: '1', viewCount: '1', videoCount: '0' }, contentDetails: { relatedPlaylists: { uploads: 'UU1' } } }] })],
      [/playlistItems/, () => reply({ items: [] })],
      [/reports/, () => reply({ error: { message: 'Forbidden' } }, 403)],
    ]);
    const r = await fetchYouTube({}, { refresh_token: 'r' });
    expect(r.account.watchHours).toBe(null);
    expect(r.notes[0]).toContain('Forbidden');
  });
});

describe('fetchInstagram', () => {
  it('falls back to a smaller metric set and reuses saved insights', async () => {
    let fullTried = 0;
    const calls = route([
      [/\/me\?/, () => reply({ username: 'kineticlabsci', followers_count: 40, media_count: 2 })],
      [/\/me\/media/, () => reply({ data: [
        { id: 'r1', caption: 'Why can\'t anyone shoot over Wemby? #nba', media_product_type: 'REELS', timestamp: new Date().toISOString(), permalink: 'https://www.instagram.com/reel/x', like_count: 9, comments_count: 1 },
        { id: 'p1', caption: 'photo', media_type: 'IMAGE', media_product_type: 'FEED', timestamp: '2026-12-15T00:00:00Z' }] })],
      [/insights\?metric=views,reach,likes,comments,shares,saved,ig_reels_avg_watch_time,ig_reels_video_view_total_time/, () => { fullTried++; return reply({ error: { message: 'bad metric' } }, 400); }],
      [/insights\?metric=views,reach/, () => reply({ data: [{ name: 'views', values: [{ value: 1469 }] }, { name: 'ig_reels_avg_watch_time', values: [{ value: 9000 }] }] })],
    ]);
    const r = await fetchInstagram({}, { access_token: 't' }, null);
    expect(fullTried).toBe(1);
    expect(r.videos).toHaveLength(1);
    expect(r.videos[0]).toMatchObject({ id: 'r1', title: 'Why can\'t anyone shoot over Wemby?', views: 1469, avgViewSec: 9, likes: 9 });
    expect(r.account).toMatchObject({ followers: 40, views: 1469, name: '@kineticlabsci' });
    expect(calls.filter((c) => c.includes('/insights')).length).toBe(2);
  });
});

describe('Instagram unified login', () => {
  const env = { IG_APP_ID: 'app', IG_APP_SECRET: 'sec', IG_CONFIG_ID: 'cfg' };
  it('builds a Facebook Login for Business URL with the config id', () => {
    const u = new URL(authUrl(env, 'https://x/cb', 's1'));
    expect(u.host).toBe('www.facebook.com');
    expect(u.searchParams.get('config_id')).toBe('cfg');
    expect(u.searchParams.get('scope')).toBe(null);
  });
  it('exchanges the code, finds the account from granular scopes, and reads it on graph.facebook.com', async () => {
    const calls = route([
      [/graph\.facebook\.com\/v24\.0\/oauth\/access_token/, () => reply({ access_token: 'SUAT' })],
      [/debug_token/, () => reply({ data: { granular_scopes: [{ scope: 'instagram_basic', target_ids: ['17841'] }] } })],
      [/\/17841\?fields/, () => reply({ username: 'kineticlabsci', followers_count: 41, media_count: 1 })],
      [/\/17841\/media/, () => reply({ data: [{ id: 'r1', caption: 'Moon', media_product_type: 'REELS', timestamp: new Date().toISOString(), permalink: 'p' }] })],
      [/r1\/insights/, () => reply({ data: [{ name: 'views', values: [{ value: 1494 }] }] })],
    ]);
    const tok = await exchangeCode(env, 'c', 'https://x/cb');
    expect(tok).toMatchObject({ access_token: 'SUAT', igId: '17841', unified: true });
    const r = await fetchInstagram(env, tok, null);
    expect(r.account).toMatchObject({ followers: 41, views: 1494 });
    expect(calls.every((c) => c.startsWith('https://graph.facebook.com/'))).toBe(true);
  });
});

describe('fetchTikTok', () => {
  it('maps user stats and videos across pages', async () => {
    let page = 0;
    route([
      [/user\/info/, () => reply({ data: { user: { username: 'kineticlabsci', follower_count: 2, video_count: 3 } }, error: { code: 'ok' } })],
      [/video\/list/, (u, init) => { page++; const body = JSON.parse(init.body); return reply({ data: page === 1 ? { videos: [{ id: '1', title: 'Wemby #nba', create_time: 1797596100, view_count: 81, like_count: 3 }], has_more: true, cursor: 99 } : { videos: [{ id: '2', video_description: 'Chin', create_time: 1797631865, view_count: 71 }], has_more: false, got: body.cursor }, error: { code: 'ok' } }); }],
    ]);
    const r = await fetchTikTok({}, { access_token: 't' });
    expect(r.account).toMatchObject({ followers: 2, views: 152, videos: 3 });
    expect(r.videos.map((v) => [v.id, v.title, v.views])).toEqual([['1', 'Wemby', 81], ['2', 'Chin', 71]]);
    expect(r.videos[0].publishedAt).toBe('2026-12-18T12:15:00.000Z');
  });
});

describe('downsample', () => {
  it('keeps recent points and thins old ones to hourly', () => {
    const now = 100 * 864e5;
    const s = [];
    for (let t = now - 10 * 864e5; t <= now; t += 20 * 60e3) s.push([t, 1]);
    const out = downsample(s, now);
    const old = out.filter((p) => now - p[0] >= 3 * 864e5);
    const recent = out.filter((p) => now - p[0] < 3 * 864e5);
    expect(recent.length).toBe(s.filter((p) => now - p[0] < 3 * 864e5).length);
    expect(old.length).toBeLessThanOrEqual(7 * 24 + 2);
    expect(out[out.length - 1]).toEqual(s[s.length - 1]);
  });
});
