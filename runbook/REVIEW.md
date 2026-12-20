# Performance review — run at the START of every batch (Sunday and Wednesday)

Tim (2026-12-15): before choosing the next topics, analyse every Short we have posted and give him feedback.

1. List posted Shorts: `topics/backlog.json` entries with `status: "used"` plus any he says are posted. Get stats for each with vidIQ (`vidiq_user_videos` / `vidiq_video_stats` for @KineticLabSci): views, likes, comments, average view duration and % viewed (retention), subscribers gained. TikTok: use the Tiktok_Organic connector `account_user_post_list_get` (FREE; gives views, retention curve, traffic sources, viewer types). Instagram: `vidiq_instagram_my_post_analytics` (5 credits). YouTube: `vidiq_channel_analytics` report `top_videos` with averageViewPercentage (5 credits; Studio data lags ~2 days) + `vidiq_user_videos` for live view counts and titles (5 credits). vidIQ credits are tight: about 15 per review.
2. Compare Shorts against each other (and by pillar), not against big channels. Look at: hook wording, format (why / what-if / fiction-physics / myth), topic (athlete names, anime, space…), length, voice (Tim vs am_adam; older Shorts used Fable), posting slot (1 PM vs 6 PM), visuals used.
3. Send Tim feedback in the thread, short and plain: top performer and why, weakest and why, 3 "keep doing" and up to 3 "change" points, and what you'll do differently in this batch. Judge trends over the last ~10 videos, not single Shorts; say clearly when there are too few to conclude anything.
4. Log it: append a dated entry to project memory `/channel_private/performance-lessons.md` (what works / what doesn't, with the numbers) and to `topics/learnings.md` in the repo. These are the lessons the next batch reads first.
5. Use the lessons to pick and order this batch's topics.
