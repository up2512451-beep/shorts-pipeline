# Long-form deep dive — every 2nd Sunday batch (first: Sun 3 Jan 2027 → publish Sat 9 Jan)

Tim (2026-12-15): one 16:9 YouTube video every two weeks, ~8 min, to build watch hours for YPP (see /mnt/project-files/brain-sync/monetisation-playbook.md). Voice: am_adam (Tim picked it 2026-12-15; was Fable). Schedule: 9 Jan (physics of one NFL play), 23 Jan, 6 Feb (Super Bowl week), then every 2nd Saturday ~6 PM UK.

1. Topic: from /channel_private/us-topic-bank.md (US men 18-34), ideally one that expands 2-4 of our Shorts. Read the engagement, retention and video-craft playbooks first.
2. Research: open real sources for every claim (journal, university, league or governing body where possible).
3. Write `episodes/long/<publish-date>-<slug>/long.json` (schema: `src/longform/long.ts`, example: `episodes/long/_sample-nfl-play/long.json`): cold open (payoff first, ~20 s) + 4-5 chapters, 2+ beats each, 900-1,600 words total, US units first. Vary hook style, visuals and chapter structure from the last long video ("inauthentic templated content" rule).
4. `npm run make-long -- episodes/long/<dir>` (5-11 min enforced). Renders out.mp4 (1920×1080) and chapters.txt.
5. Deliver with the Sunday batch: video, title, description (with chapters.txt pasted in and sources), pinned comment, and 2-3 Shorts cut ideas that point to it. Tim uploads; upload a clean master (no other platform's watermark).

- Visual kinds: same as Shorts (see BATCH.md step rules), including `clock` and `counter`. Use them on every beat that names a duration or a headline number.
