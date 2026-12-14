# Sport Science Shorts Pipeline Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A daily, cloud-run pipeline that turns one researched sport-science question into a finished 1080×1920 Short (voice, wireframe visuals, captions) and posts it to Tim for approval.

**Architecture:** Claude itself does the thinking work (topic choice, research, script) in a daily scheduled run, guided by a runbook, and writes an `episode.json`. Code does the mechanical work: a Python step turns the script into a voice track plus word timings, and a Remotion (React + Three.js) project renders the episode file into an MP4. A small TypeScript CLI ties the steps together; an uploader is added once the YouTube API audit passes.

**Tech Stack:** Node 20 + TypeScript, Remotion 4 + `@remotion/three` + `@react-three/fiber`, `@remotion/google-fonts`, zod, vitest; Python 3.11, `kokoro>=0.9.2`, `soundfile`, `faster-whisper`, pytest; `googleapis` (YouTube Data API v3); vidIQ connector (hero shots, radar).

**Spec:** Sport science Shorts pipeline design — https://claude.ai/artifact/4jhXfzc3Vtyk6RtLUde6Up

## Global Constraints

- Output: 1080×1920, 30 fps, H.264 MP4, 30–45 s. Spoken script 90–120 words; hook ≤ 8 words.
- Background `#05070B`; ice blue `#38BDF8` = primary highlight; amber `#F59E0B` = forces/loads/"the problem"; bone/neutral structure `#CBD5E1`; secondary text `#94A3B8`; floor grid `#1E293B`.
- Fonts (Pairing A): hook + captions Inter 800, `#FFFFFF`, letter-spacing −0.02em, line-height 1.05; subheaders Inter 500 ALL CAPS `#94A3B8`, letter-spacing 0.12em; data/callouts IBM Plex Mono 400 in ice or amber.
- Captions: 2–4 words per chunk, centred in lower third, key word ice blue, no bounce, no emoji.
- £0 running cost. vidIQ spend ≤ 150 credits/month: radar ≤ 20, hero shots only when `heroShot: true` (48 credits per 8 s, `minimax-h3`, 768p).
- No real match footage, athlete likenesses, or non-CC0/self-made music or SFX.
- Every claim in the script maps to ≥ 1 source URL in `episode.json`; an episode without sources is invalid.
- Nothing is uploaded publicly without Tim's explicit approval in the project thread.
- Secrets (OAuth client JSON, refresh token) live only in environment secrets, never in the repo or chat.
- Runs in the project's cloud environment. No Hugging Face (Tim, 2026-12-14): voice + timing models come from GitHub releases, SHA-256 pinned (`voice/fetch_models.py`).

## Review Focus

1. Script read-time falls outside 30–45 s (fast/slow voice) → render must refuse, not ship a 52 s Short. (Task 3 test)
2. Narration with numbers or symbols ("5,000 mph", "1518", "τ") → captions still line up with the spoken words. (Task 3 test)
3. A single long word ("electromyography") in a caption chunk → stays inside the 960 px safe width. (Task 6 test)
4. Hero clip requested but missing or failed → video still renders with the beat's fallback visual. (Task 7 test)
5. Fonts unavailable at render time → render fails loudly rather than falling back to a system font. (Task 4 test)

---

## File structure

```
shorts-pipeline/                      (private GitHub repo)
  package.json, tsconfig.json, vitest.config.ts, remotion.config.ts
  src/episode/schema.ts               Episode zod schema + types
  src/episode/validate.ts             rules beyond the schema (word counts, sources)
  src/timing/align.ts                 map script words → whisper word timings
  src/timing/beats.ts                 beat start/end frames from aligned words
  src/captions/chunk.ts               caption chunking + key-word marking
  src/video/theme.ts                  colours, fonts, sizes (single source of truth)
  src/video/Root.tsx                  registers <ShortVideo> composition
  src/video/ShortVideo.tsx            layout: subheader, visual, captions, callout
  src/video/visuals/*.tsx             one file per visual kind
  src/video/Captions.tsx, Callout.tsx, FloorGrid.tsx
  src/cli/make-short.ts               voice → align → validate → render
  src/upload/youtube.ts               upload + stats (Task 9)
  voice/synth.py, voice/requirements.txt, voice/test_synth.py
  episodes/<yyyy-mm-dd>-<slug>/episode.json   (+ voice.wav, words.json, out.mp4 — gitignored except episode.json)
  topics/backlog.json
  runbook/BATCH.md, runbook/WEEKLY.md
```

---

### Task 1: Repo scaffold + episode schema

**Files:**
- Create: `package.json`, `tsconfig.json`, `vitest.config.ts`, `.gitignore`, `src/episode/schema.ts`, `src/episode/validate.ts`
- Test: `src/episode/validate.test.ts`

**Interfaces:**
- Produces:
  - `type Color = 'ice' | 'amber'`
  - `type Visual = {kind:'title'} | {kind:'muscle'; label:string} | {kind:'lever'; pivot:string; dEffort:number; dLoad:number} | {kind:'force'; label:string; magnitude:number} | {kind:'trajectory'; angleDeg:number; label:string} | {kind:'compare'; a:{label:string;value:number}; b:{label:string;value:number}; unit:string} | {kind:'graph'; points:[number,number][]; xLabel:string; yLabel:string} | {kind:'hero'; clip:string; fallback:Visual}`
  - `interface Beat { id:string; line:string; subheader?:string; visual:Visual; callout?:{text:string; color:Color}; claim:boolean }` — key words in `line` are wrapped in `*asterisks*`.
  - `interface Episode { id:string; title:string; hook:string; beats:Beat[]; sources:{beatId:string; url:string; note:string}[]; heroShot:boolean; description:string; pinnedComment:string }`
  - `EpisodeSchema` (zod), `validateEpisode(e: Episode): string[]` (empty = valid)

- [ ] **Step 1:** `npm init`, install `zod vitest typescript`, `.gitignore` = `node_modules episodes/*/voice.wav episodes/*/words.json episodes/*/out.mp4`.
- [ ] **Step 2: Write failing tests** in `validate.test.ts`:
  - `rejects hook over 8 words` → error contains `"hook"`.
  - `rejects script under 90 or over 120 words` (count words across all `line`s, asterisks stripped).
  - `rejects claim beat with no source` → error names the beat id.
  - `accepts the fixture` `episodes/_fixture/episode.json` (write it: "Why small guys are scary strong", 4 beats, 100 words, sources for each claim beat).
- [ ] **Step 3:** Run `npx vitest run src/episode` → FAIL.
- [ ] **Step 4:** Implement `EpisodeSchema` and `validateEpisode`.
- [ ] **Step 5:** Run → PASS. Commit `feat: episode schema and validation`.

### Task 2: Voice synthesis (Kokoro) + word timings (faster-whisper)

**Files:**
- Create: `voice/synth.py`, `voice/requirements.txt`, `voice/test_synth.py`

**Interfaces:**
- Produces CLI: `python voice/synth.py --episode <dir> --voice <kokoro_voice_id>` → writes `<dir>/voice.wav` (24 kHz mono) and `<dir>/words.json` = `[{"word": str, "start": float, "end": float}]` (seconds, from faster-whisper `word_timestamps=True`, model `base.en`).
- Narration text = beat `line`s joined with a space, asterisks stripped.

- [ ] **Step 1:** Ask Tim (or use the update_environment card) to allow `huggingface.co`; `apt-get install espeak-ng`; `pip install -r voice/requirements.txt` (`kokoro>=0.9.2 soundfile faster-whisper pytest`).
- [ ] **Step 2: Failing tests** `test_synth.py`: `test_narration_strips_asterisks`, `test_words_json_shape` (run on a 1-beat episode; every entry has word/start/end, starts monotonic, last end ≈ wav duration ± 0.3 s).
- [ ] **Step 3:** Run `pytest voice -q` → FAIL.
- [ ] **Step 4:** Implement `narration(episode: dict) -> str`, `synthesize(text: str, voice: str, out_wav: Path) -> float` (returns seconds), `transcribe_words(wav: Path) -> list[dict]`, `main()`.
- [ ] **Step 5:** Run → PASS. Render 3 voice samples (`af_heart`, `am_michael`, `bm_george` — confirm ids against Kokoro VOICES.md) of the fixture to `/mnt/project-files/shorts-pipeline/voice-samples/` for Tim to pick. Commit `feat: kokoro voice + word timings`.

### Task 3: Alignment + beat timing

**Files:**
- Create: `src/timing/align.ts`, `src/timing/beats.ts`
- Test: `src/timing/align.test.ts`, `src/timing/beats.test.ts`

**Interfaces:**
- Consumes: `Episode`, `words.json`.
- Produces: `alignWords(scriptWords: string[], heard: Heard[]): Aligned[]` where `Heard = {word:string;start:number;end:number}`, `Aligned = {word:string; key:boolean; start:number; end:number; beatId:string}`; `beatFrames(aligned: Aligned[], beats: Beat[], fps=30): {beatId:string; from:number; duration:number}[]`; `checkDuration(totalSec:number): string|null` (null if 30–45 s).

- [ ] **Step 1: Failing tests:**
  - `aligns numbers spoken as words`: script `["5,000","mph"]`, heard `["five","thousand","miles","per","hour"]` → 2 aligned words, first starts at "five".start, last ends at "hour".end.
  - `aligns symbol tokens`: script `["τ","=","F","×","d"]` with heard `["tau","equals","f","times","d"]` → 5 aligned words in order.
  - `every script word gets a time even when whisper drops one` (interpolate between neighbours).
  - `beatFrames covers the whole video with no gaps`.
  - `checkDuration(52) returns an error, checkDuration(40) returns null`.
- [ ] **Step 2:** `npx vitest run src/timing` → FAIL.
- [ ] **Step 3:** Implement. Alignment = normalise both sides (lowercase, strip punctuation, expand digits with a small number-to-words helper and a symbol map `τ→tau, ×→times, =→equals, %→percent`), then dynamic-programming alignment over normalised tokens; a script token that spans several heard tokens takes first start / last end.
- [ ] **Step 4:** Run → PASS. Commit `feat: word alignment and beat timing`.

### Task 4: Remotion project, theme and layout shell

**Files:**
- Create: `remotion.config.ts`, `src/video/theme.ts`, `src/video/Root.tsx`, `src/video/ShortVideo.tsx`, `src/video/FloorGrid.tsx`, `src/video/Callout.tsx`
- Test: `src/video/theme.test.ts`

**Interfaces:**
- Produces: `theme` object with every Global Constraints colour/font value; `loadFonts(): Promise<void>` (uses `@remotion/google-fonts/Inter` weights 500/800 and `IBMPlexMono` 400, awaits `waitUntilDone`, throws on failure); `<ShortVideo episode={Episode} aligned={Aligned[]} beats={BeatFrame[]} />` registered as composition `Short`, 1080×1920 @30, duration from props via `calculateMetadata`.

- [ ] **Step 1:** Install `remotion @remotion/cli @remotion/google-fonts @remotion/three @react-three/fiber three react react-dom` (check current versions with Context7 / remotion docs).
- [ ] **Step 2: Failing tests:** `theme matches spec values` (each hex and letter-spacing above); `loadFonts rejects when a font fails` (mock the loader).
- [ ] **Step 3:** Implement. Layout per beat: subheader top (y 120), visual area centre (y 360–1400), captions lower third (y 1450–1650), callout under captions.
- [ ] **Step 4:** Tests PASS, then `npx remotion still Short out/frame.png --frame=60 --props=episodes/_fixture/props.json` renders a dark frame with grid and subheader. Commit `feat: remotion shell and theme`.

### Task 5: Wireframe visual components

**Files:**
- Create: `src/video/visuals/{Title,Muscle,Lever,Force,Trajectory,Compare,Graph}.tsx`, `src/video/visuals/index.tsx`, `src/video/visuals/wire.ts`
- Test: `src/video/visuals/wire.test.ts`

**Interfaces:**
- Consumes: `Visual`, `theme`, `useCurrentFrame()`, beat-local frame and duration.
- Produces: `renderVisual(v: Visual, localFrame: number, duration: number): JSX.Element`; helpers in `wire.ts`: `ellipsoidRings(rx:number, ry:number, n:number): {rx:number; ry:number; y:number}[]`, `buildIn(localFrame:number, start:number, len:number): number` (0→1 eased progress).

- [ ] **Step 1: Failing tests** for `wire.ts`: `ellipsoidRings(36, 88, 7)` returns 7 rings symmetric about y=0 with widest ring rx=36; `buildIn` clamps to [0,1] and is monotonic.
- [ ] **Step 2:** Run → FAIL; implement helpers → PASS.
- [ ] **Step 3:** Implement each visual with `@remotion/three` (`<ThreeCanvas>`), wireframe materials (`wireframe: true`, `MeshBasicMaterial`), slow rotation (≤ 15°/s), line-by-line build-in over the first 20 frames of the beat, highlight colour per Global Constraints. `Lever` matches style frame A (bones, joint sphere, d₁/d₂ dimension lines, τ = F × d).
- [ ] **Step 4:** Render a still of every visual kind from a `visuals-gallery` fixture to `/mnt/project-files/shorts-pipeline/gallery/` and check each against style frame A by eye. Commit `feat: wireframe visual library`.

### Task 6: Captions

**Files:**
- Create: `src/captions/chunk.ts`, `src/video/Captions.tsx`
- Test: `src/captions/chunk.test.ts`

**Interfaces:**
- Produces: `chunkCaptions(aligned: Aligned[], maxWords=4, maxChars=18): {words:Aligned[]; from:number; to:number}[]`; `fitFontSize(text:string, maxWidthPx=960, basePx=88): number`.

- [ ] **Step 1: Failing tests:** chunks have 2–4 words except a final single word; a chunk never crosses a beat boundary; a word wrapped in asterisks keeps `key:true`; `fitFontSize("electromyography")` returns a size whose estimated width (0.58 × size × chars) ≤ 960.
- [ ] **Step 2:** Run → FAIL; implement → PASS.
- [ ] **Step 3:** `Captions.tsx` shows the active chunk, key word in ice blue, simple 4-frame fade, no scale/bounce. Commit `feat: captions`.

### Task 7: make-short CLI + hero clip fallback + end-to-end render

**Files:**
- Create: `src/cli/make-short.ts`
- Test: `src/cli/make-short.test.ts`

**Interfaces:**
- Consumes: Tasks 1–6.
- Produces: `npm run make-short -- episodes/<dir>` → runs `voice/synth.py`, aligns, validates (`validateEpisode` + `checkDuration`), resolves hero clips (`resolveHero(v: Visual, dir: string): Visual` — returns `v.fallback` if `v.clip` file is missing), renders `episodes/<dir>/out.mp4` via `@remotion/renderer` `renderMedia`. Exits non-zero with the error list if invalid.

- [ ] **Step 1: Failing tests:** `resolveHero returns fallback when clip missing`; `make-short refuses an invalid episode and renders nothing` (stub synth + renderer).
- [ ] **Step 2:** Run → FAIL; implement → PASS.
- [ ] **Step 2b:** Add sound: `assets/audio/ambient.wav` (self-made with ffmpeg/sox: a low 55 Hz + 110 Hz pad, 60 s, −28 LUFS) under the voice at −20 dB, and `tick.wav` (a 30 ms 2 kHz blip) on each callout's first frame. Voice normalised to −14 LUFS.
- [ ] **Step 3:** Full run on the fixture. Expected: `out.mp4` 1080×1920, 30–45 s (`ffprobe`), voice audible, captions in sync on 3 spot-checked frames. Copy to `/mnt/project-files/shorts-pipeline/test-renders/` and post to Tim. Commit `feat: end-to-end make-short`.

### Task 8: Runbooks + daily schedule + review delivery

**Files:**
- Create: `runbook/BATCH.md`, `runbook/WEEKLY.md`, `topics/backlog.json`

**Interfaces:**
- `backlog.json`: `[{ "id": str, "question": str, "angle": str, "format": "why"|"what-if"|"fiction-physics"|"myth", "whyNow": str, "heroShot": bool, "status": "new"|"used"|"dropped" }]`.
- BATCH.md is what the scheduled Claude run follows: pick the top `new` topic (vary `format` vs last 3 episodes) → research and open ≥ 2 sources, at least one journal/university/governing body, drop the topic if a key claim can't be sourced → write `episode.json` (last line leads back into the hook so replays loop) → `npm run make-short` → if `heroShot`, generate the hook clip with vidIQ first (minimax-h3, 768p, 8 s, dark wireframe prompt) → copy `out.mp4` to `/mnt/project-files/shorts-pipeline/episodes/` → post in the project thread with title, description (sources listed), pinned comment → mark topic `used` → commit episode.json.
- WEEKLY.md: one `vidiq_outliers` scan (contentType short, sport science, last month, maxSubscribers 300k) → add 7+ topics → pull last week's stats → note which formats won.

- [ ] **Step 1:** Write both runbooks and seed `backlog.json` with 20 topics drawn from the December scan formats.
- [ ] **Step 2:** Dry-run BATCH.md by hand once; it must produce a valid Short without asking Tim anything except the final approval.
- [ ] **Step 3:** Create the daily trigger (8 AM Tim's time) and weekly trigger (Monday) with `create_trigger`. Commit `feat: runbooks and schedule`.

### Task 9 (after API audit): YouTube upload + stats

**Files:**
- Create: `src/upload/youtube.ts`, `src/upload/auth.ts`
- Test: `src/upload/youtube.test.ts`

**Interfaces:**
- Produces: `uploadShort(dir: string, publishAt: Date): Promise<{videoId: string}>` (title, description, `#shorts`, `selfDeclaredMadeForKids:false`, `containsSyntheticMedia: true` when a hero clip was used, `privacyStatus:'private'` + `publishAt`); `weeklyStats(videoIds: string[])`. Auth reads `YT_CLIENT_JSON` and `YT_REFRESH_TOKEN` env secrets.

- [ ] **Step 1:** Write privacy policy + homepage for Tim's Google Site; Tim publishes the OAuth app and submits the audit form.
- [ ] **Step 2: Failing tests** with a mocked googleapis client: request body carries the fields above; never uploads an episode not marked `approved` in its folder.
- [ ] **Step 3:** Implement → PASS. One-time sign-in with Tim, store refresh token as env secret. Add "upload on approval" to BATCH.md. Commit `feat: youtube upload`.
