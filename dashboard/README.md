# Kinetic Lab analytics app

A phone-installable web app with live stats for YouTube, Instagram and TikTok:
totals, watch time, followers, each video's trend explained, actual vs
estimated growth, and the next video's status. It runs free on Cloudflare
Workers. Stats refresh every 30 minutes and whenever you open the app.

## What it shows

- **Home**: combined views, watch time, followers and videos; one tile per
  platform; actual vs estimated growth (with 2 posts a day projected two weeks
  ahead); the next video and its status; the 3 latest posts per platform with
  views vs the estimate for their age.
- **YouTube / Instagram / TikTok tabs**: the same for one platform, plus every
  post. Tap a post for its curve against a typical Short, its trend
  (accelerating, steady, slowing, stalled) and a plain-English why.
- **Settings**: connect or disconnect each account.

Estimates: each Short is compared with a typical Kinetic Lab Short of the same
age on the same platform (`public/model.js`). Until a platform has 3 Shorts
at least 12 hours old it uses a new-channel benchmark, then blends in your own
numbers, trusting them more as Shorts pile up.

## One-off setup

Secrets (passcode, client secrets) go into **Cloudflare → Workers & Pages →
kinetic-lab-dashboard → Settings → Variables and secrets → Add → type
Secret**. Never paste keys in chat.

### 1. Cloudflare (hosting, free) — done 19 Dec 2026
The Worker `kinetic-lab-dashboard` is connected to this repo with Workers
Builds: root directory `/dashboard`, production branch
`claude/project-thread-ofd4sd`, deploy command `npx wrangler deploy`. Every
push to that branch redeploys. Add secret `APP_PASSCODE` (your choice).
`APP_URL` below is the Worker's workers.dev address (Settings → Domains).

### 2. YouTube (Google Cloud project you already have)
1. console.cloud.google.com → APIs & Services → Library → enable **YouTube
   Analytics API** (YouTube Data API v3 is already on).
2. Credentials → Create credentials → OAuth client ID → **Web application**.
   Authorised redirect URI: `APP_URL/connect/youtube/callback`.
3. Add them as Cloudflare secrets `YT_CLIENT_ID` and `YT_CLIENT_SECRET`.
4. OAuth consent screen: your app is in *Testing*, where Google ends sign-ins
   after 7 days. Either press **Publish app** (you'll see an "unverified app"
   warning when you connect, which is fine for your own account), or reconnect
   YouTube in the app once a week.

### 3. Instagram (needs a Professional account: Creator or Business)
1. developers.facebook.com → My Apps → Create app → use case **Manage
   messaging & content on Instagram**.
2. Instagram → API setup with Instagram login → add your Instagram account as
   a tester (App roles → Roles → Instagram Testers), then accept the invite in
   Instagram (Settings → Website permissions → Tester invites).
3. Business login settings → redirect URL `APP_URL/connect/instagram/callback`.
4. Add the **Instagram app ID** and **Instagram app secret** as Cloudflare
   secrets `IG_APP_ID` and `IG_APP_SECRET`.

### 4. TikTok
1. developers.tiktok.com → Manage apps → Connect an app.
2. Add **Login Kit** with scopes `user.info.basic`, `user.info.stats`,
   `video.list`. Redirect URI: `APP_URL/connect/tiktok/callback`.
3. Use **Sandbox** and add @kineticlabsci as a target user (no review needed
   for your own account), or submit for review.
4. Add the client key and secret as Cloudflare secrets `TIKTOK_CLIENT_KEY`
   and `TIKTOK_CLIENT_SECRET`. TikTok's public API has no watch time, so that
   stays blank for TikTok.

### 5. Next-video card (optional)
Create a fine-grained GitHub token (github.com → Settings → Developer
settings → Fine-grained tokens) with **read-only Contents** on
`shorts-pipeline` only. Add it as Cloudflare secret `GITHUB_TOKEN`. The app then reads
the newest `dashboard/schedule.json` on any branch, so each batch run updates
the card. Without it the card shows the copy deployed with the app.

### 6. Finish
Open
`APP_URL`, enter the passcode, Settings → **Connect** each platform.
Install it: iPhone Safari → Share → Add to Home Screen; Android Chrome →
Install app; Windows Edge/Chrome → install icon in the address bar.

## Updating the next-video card
Edit `dashboard/schedule.json`: each item has `title`, `episode`, `slot`
(UTC ISO time or `null`), `status` (planned, scripted, voiced, rendered,
approved, scheduled, posted), per-platform notes, and a `note`. The app marks
a platform posted by itself once a post with the same title appears there.

## Developing
`npm install`, put `APP_PASSCODE=...` in `.dev.vars`, `npx wrangler dev`.
Tests: `npx vitest run dashboard` from the repo root.
