# HANDOFF — secret3rdthing-site

## 2026-12-30 — The logo that watches you, and a sign-up fix

- **Status** — Two commits on local `main`, **not pushed**. Jamie said yes to building this and sees the screenshots before it goes live.
- **Sign-up fix (`13fdd1f`)** — The live home page (`4b1df2f`) sends each Workfighter sign-up to Loops twice and counts it twice in analytics, because each of the page's two forms runs the form script. It can be pushed on its own.
- **The eye** — `src/components/StudioMark.astro` draws the mark; every header uses it instead of the PNG. `src/components/CornerEye.astro` (in `BaseLayout.astro`) moves it. It watches the pointer, or taps and scrolling on a phone. It shuts while an email is typed. Past the header it drops into the corner, and it hides whenever text, a control or a game needs that spot. The third click deals a card from `src/data/secret-cards.ts`, the lines from the old THIRD.EXE intro.
- **Home page** — The demon's eyes follow too, each key typed into the Workfighter sign-up throws a move in the picture beside it, a finished sign-up is a K.O., and the yellow tape pulls across on load.
- **Keep it safe** — The punches have no brightness flash on purpose: typing would repeat it several times a second. With reduced motion set, the eye holds still and nothing flies in.
- **Not covered** — `/smoove-off/` and the games themselves are separate builds, so they have no eye.
- **Checks** — `npm run eye:verify` is new (`-- --browser chromium|firefox|webkit`) and passes 71/71 in each. It scrolls eight page and screen-size pairs and measures that the corner mark never sits on text or a control. Wolfepstein 78/78 (run in three parallel parts), A Reasonable Man 47/47, analytics 24/24 (one new check, for the sign-up fix). axe found no violations in seven page states.
- **Proofs** — `screenshots/studio_eye_walkthrough_2026-12-30.mp4`, `studio_eye_phone_2026-12-30.png`, `studio_eye_corner_1440x900_2026-12-30.png` (untracked). The `corner_logo_*` files there are the earlier demo.
- **Licence** — `w3d-card-v2.jpg` is now `commercial_ok: true`: Jamie gave the collage's source from memory, and other ledgers record the paid plans.
- **Touched** — `src/components/{StudioMark,CornerEye,EarlyAccessForm}.astro`, `src/data/secret-cards.ts`, `src/layouts/BaseLayout.astro`, `src/pages/{index,404}.astro`, `src/pages/privacy/index.astro`, `src/pages/{games,play}/{wolfepstein-3d,a-reasonable-man}/index.astro`, `tools/verify_{studio_eye,analytics}.mjs`, `package.json`, `assets/LICENSES.json`, `HOW-TO-UPDATE.md`, `OWNERS.md`, `HANDOFF.md`.
- **Next** — After Jamie's OK: `git push origin main`, watch `deploy.yml`, then sign-up requests on the live home page should be one each (mock Loops; never send a real one). Ideas not built: a game's picture growing into its page, and short gameplay clips on hover.

## 2026-12-30 — Studio-first home page and two 1200×630 share cards

- **Status** — Live since 2026-12-30 (`4b1df2f`). Jamie approved it, the deploy passed, and all 11 routes serve the right card.
- **Home page** — `src/pages/index.astro` now leads with the studio, then Workfighter (Coming to Steam), A Reasonable Man and SMOOVE OFF. Wolfepstein 3D has its own red mature band right below, with the trailer, the play button and its sign-up form. `#early-access` moved with that form, so `/subscribe/` still lands on it.
- **Share cards** — `public/media/s3t-studio-card-v2.jpg` is `STUDIO.ogImage` (home, privacy, subscribe, watch, 404). `public/media/w3d-card-v2.jpg` is `GAME.ogImage` (the four Wolfepstein 3D routes). `BaseLayout.astro` takes size and type from whichever card a page uses. A Reasonable Man and SMOOVE OFF keep their own cards. Source of the studio card: `tools/share-cards/studio-card.html`.
- **Links** — Studio Pass links and section show only when `LINKS.patreonUrl` is filled in. `SOCIAL_LINKS` feeds the footers (`src/components/SocialLinks.astro`) and `sameAs`.
- **Components** — `EarlyAccessForm.astro` can appear twice on a page (`idPrefix`, `successMessage`, `gameSlug`). `TrailerStage.astro` downloads and plays the silent preview only while it is on screen.
- **Checks** — 11 pages built. Firefox passed 78/78 Wolfepstein, 47/47 A Reasonable Man and 23/23 analytics; no test was changed. Loops and analytics were mocked. Also checked in Chromium, Firefox and WebKit: both home forms, tile and header links, the trailer and phone tap targets. Keyboard order was checked in the first two. axe found no violations.
- **Touched** — `src/data/launch.ts`, `src/layouts/BaseLayout.astro`, `src/components/{EarlyAccessForm,SocialLinks,TrailerStage}.astro`, `src/pages/{index,404}.astro`, `src/pages/{subscribe,play}/index.astro`, `src/pages/{games,play}/{wolfepstein-3d,a-reasonable-man}/index.astro`, six files in `public/media/`, `assets/LICENSES.json`, `tools/share-cards/`, `HOW-TO-UPDATE.md`, `OWNERS.md`, `HANDOFF.md`.
- **Preserve** — Both cards are final; do not rebuild them. Game builds under `public/play/*/game/`, `public/lab/` and `screenshots/*.png` were left alone. Proofs from today are `screenshots/home_studio_first_*_2026-12-30.png` (untracked).
- **Next** — When Workfighter's Steam page is public, fill in `LINKS.workfighterSteamUrl` (HOW-TO-UPDATE.md §1d).

## 2026-12-29 — Site-wide Twitter/OG share card fix (`w3d-collage.jpg`)

- **Status** — Fixed `STUDIO.ogImage` and `STUDIO.ogImageAlt` so `https://secret3rdthing.co/`, default routes (`/privacy/`, `/404.html`), and redirect stubs (`/play/`, `/subscribe/`, `/watch/`) serve the new 1200×600 `w3d-collage.jpg` card instead of the old `w3d-og-share.jpg` yacht-helipad card.
- **Changes** —
  - `src/data/launch.ts`: pointed `STUDIO.ogImage` at `https://secret3rdthing.co/media/w3d-collage.jpg`, updated `STUDIO.ogImageAlt`, and added `ogImageWidth: 1200`, `ogImageHeight: 600`, `ogImageType: 'image/jpeg'`.
  - `src/layouts/BaseLayout.astro`: added optional `ogImageWidth`, `ogImageHeight`, `ogImageType` props defaulting to `STUDIO` values only when `ogImage === STUDIO.ogImage` (so A Reasonable Man's custom image does not inherit `1200x600`).
  - `src/pages/games/wolfepstein-3d/index.astro` and `src/pages/play/wolfepstein-3d/index.astro`: wired `gameSchema.image`, `ogImage`, and `ogImageAlt` to `STUDIO`.
  - `src/pages/play/index.astro`, `src/pages/subscribe/index.astro`, and `src/pages/watch/index.astro`: added Open Graph and Twitter Card metadata while keeping `noindex`, `canonical`, and `http-equiv="refresh"` intact.
  - `public/media/w3d-og-share.jpg`: replaced with a byte-identical copy of `public/media/w3d-collage.jpg` so stale crawlers re-fetching the old URL cannot serve the old card.
- **Verified** — `npm run build` (`11` pages built in `1.91s`, exit `0`); `0` occurrences of `w3d-og-share.jpg` in `dist/**/*.html`; verified `og:image`, `twitter:image`, `og:image:width="1200"`, `og:image:height="600"`, `og:image:type="image/jpeg"`, `twitter:card="summary_large_image"` across all 8 collage pages and JSON-LD `VideoGame.image` on `/`; confirmed A Reasonable Man (`reasonable-man-preview.png`, no `og:image:width`) and SMOOVE OFF (`share.png`) remain untouched.
- **Preserve** — Untracked `public/lab/` and `screenshots/*.png` left untouched; game folders under `public/play/{wolfepstein-3d,a-reasonable-man}/game/` untouched.
- **Next** — Confirm live `deploy.yml` run and `Twitterbot/1.0` headers; X caches link cards per URL (~7 days), so use `?v=2` or X's Card Validator if an immediate refresh of bare `https://secret3rdthing.co/` is needed.

## 2026-12-25 — Visitor and game funnel v2 (PostHog live)

- **Status** — Committed and pushed to `origin main` with Jamie's US PostHog public project token enabled in `ANALYTICS.posthogKey` (`gtagId` remains blank). GitHub Pages `deploy.yml` triggered.
- **Site** — `src/data/launch.ts`, `src/layouts/BaseLayout.astro`, `src/pages/s3t-analytics.js.ts` and `src/scripts/analytics.js` share one six-event tracker across Astro and the standalone game. The two `src/pages/games/*/index.astro` pages label visits by game. `public/s3t-debug.js` loads only with `?s3t_debug=1`. `src/pages/privacy/index.astro` shows which providers the build enables.
- **Game** — `public/smoove-off/index.html` and `public/smoove-off/src/game.js` report a started shift, waves 2–5 and the final outcome. The game still works without the tracker. Keep these hooks when replacing the standalone export.
- **Checks** — `package.json`, `tools/analytics_fixture.mjs`, `tools/verify_analytics.mjs`, `tools/verify_we3d_gate.mjs` and `tools/verify_arm_gate.mjs`. Astro built 10 pages and the shared script. Firefox passed 78/78 Wolfepstein, 47/47 A Reasonable Man and 23/23 analytics checks. Loops and provider delivery were mocked. Also inspected the real PostHog SDK’s intercepted request with a dummy key.
- **Preserve** — Leave `public/play/{wolfepstein-3d,a-reasonable-man}/game/**`, `public/lab/` and existing proofs alone. Reviewed `screenshots/analytics_debug_proof_2026-12-25.png` locally and left it untracked. The game’s QA controls advanced to wave 5 for the screenshot.
- **Next** — See `docs/ANALYTICS_SETUP.md`, `docs/plan.md` and `OWNERS.md`. Jamie can paste a public US PostHog project token into `ANALYTICS.posthogKey`, rebuild, then publish when ready. Check Activity before creating the dashboard. Page memory resets on navigation, so measure the funnel within each play page. SMOOVE OFF has no signup step.

## 2026-12-19 — Tracking & itch routing fixes (post-iframe `play_start`, per-game itch flags, `.phone-note` copy/tag)

- **Status:** Committed and pushed to `origin main` (`ANALYTICS.gtagId` and `LINKS.patreonUrl` intentionally kept blank).
- **Changes:**
  - `src/data/launch.ts`, `src/pages/index.astro`, `src/pages/games/{wolfepstein-3d,a-reasonable-man}/index.astro`, `src/components/EarlyAccessForm.astro`: split shared `GAMES_LIVE` into `WE3D_ITCH_LIVE` + `ARM_ITCH_LIVE` (`GAMES_LIVE = WE3D_ITCH_LIVE && ARM_ITCH_LIVE`) and added per-game `LINKS.we3dItchUrl` / `LINKS.armItchUrl` fallbacks; `buildSupportBridge` now labels ARM as `'Play Acts 1–3 (itch.io)'` instead of hardcoding Level 1.
  - `src/pages/play/{wolfepstein-3d,a-reasonable-man}/index.astro`: moved `pp.playStart(mode)` into a `{ once: true }` iframe `load` listener checking the game path prefix so broken loads never count as starts.
  - `src/pages/play/wolfepstein-3d/index.astro`, `src/components/PostPlayConversion.astro`: added 1-tap `Copy computer link` button (`data-we3d-copy-link`, clipboard + textarea fallback, `copy_desktop_link` `cta_click`) and tagged `phone_note` dialog signups as `we3d-post-play-phone` in Loops `source` (while keeping desktop tags identical).
  - `tools/verify_we3d_gate.mjs`: added touch-enabled mobile checks for `[data-we3d-copy-link]`, `[data-pp-open="phone_note"]`, `we3d-post-play-phone` + 4-tag UTMs, and `email_signup` placement.
- **Verified:** `npm run build` (`10` pages in `1.64s`, exit `0`); `verify_we3d_gate.mjs` **`75/75` passed** (Firefox 159, real synced build, Loops mocked, `0` console/page/404 errors); `verify_arm_gate.mjs` **`44/44` passed**. Preview server cleanly stopped.
- **Touched paths:** `src/data/launch.ts`, `src/pages/index.astro`, `src/pages/games/{wolfepstein-3d,a-reasonable-man}/index.astro`, `src/pages/play/{wolfepstein-3d,a-reasonable-man}/index.astro`, `src/components/{EarlyAccessForm,PostPlayConversion}.astro`, `tools/verify_we3d_gate.mjs`, `OWNERS.md`, `HANDOFF.md`.
- **Do not rebuild:** Existing synced game builds under `public/play/{wolfepstein-3d,a-reasonable-man}/game/` are untouched.
- **Next step:** Paste Jamie's GA4 `G-...` ID into `ANALYTICS.gtagId` if wanted, commit & push `secret3rdthing-site` when Jamie approves, then proceed with itch.io upload (`WE3D_ITCH_LIVE` + `we3dItchUrl` only — leave ARM separate).

## 2026-12-18 — WE3D conversion fixes (phone note, 4-tag UTMs, hide dead Patreon link)

- **Status:** Applied and verified locally (build + Playwright with Loops mocked); ready to commit and push to `origin main`.
- **Changes:**
  - `src/pages/play/wolfepstein-3d/index.astro`: added touch-only `.phone-note` card on the advisory screen explaining desktop keyboard/controller requirement with an `Email me about new levels` button (`data-pp-open="phone_note"`), plus `frame.scrollIntoView({ block: 'nearest' })` on `boot()`.
  - `src/components/PostPlayConversion.astro` & `src/components/EarlyAccessForm.astro`: forwarded all 4 UTM tags (`utm_source|utm_medium|utm_campaign|utm_content`) into Loops `source` instead of dropping platform/medium/campaign.
  - `src/data/launch.ts`: blanked `LINKS.patreonUrl` to hide the empty signed-out Patreon profile until creator tiers are published.
  - `tools/verify_we3d_gate.mjs` & `tools/verify_arm_gate.mjs`: guarded `[data-pp-tier]` popup assertions so tests pass when `patreonUrl` is intentionally blank and re-enable popup assertions when restored.
- **Note:** `ANALYTICS.gtagId` left blank intentionally pending Jamie's choice of GA4 or cookieless analytics ID.
- **Touched paths:** `src/pages/play/wolfepstein-3d/index.astro`, `src/components/PostPlayConversion.astro`, `src/components/EarlyAccessForm.astro`, `src/data/launch.ts`, `tools/verify_we3d_gate.mjs`, `tools/verify_arm_gate.mjs`, `OWNERS.md`, `HANDOFF.md`. Untracked `public/lab/` and `screenshots/*.png` left untouched.
- **Next step:** Verify live GitHub Pages deploy, re-test one real mobile tap & Loops signup tag, and restore `LINKS.patreonUrl` once Patreon tiers are published.

## 2026-12-16 - Automatic game publishing

Renewed Luke's site write invitation. Added .github/workflows/publish-game.yml, tools/check_we3d_media.py and instructions in HOW-TO-UPDATE.md. Private game workflows call the shared publisher from launch/nov27-polish (Wolfepstein) and master (A Reasonable Man). Keep existing game outputs until successful sync. No local rebuild or media regeneration needed. Verify the two Actions runs and live sourceCommit after pushing.

## 2026-12-15 - Wolfepstein 3D end card (504dcfb)

Synced game commit 504dcfb4b3b5caefe317a362843afea7d40b009b over site base 22ea8d7. All 951 files matched (283,804,019 bytes). Only port3d/frontend.js and s3t-sync.json changed in the game. Keep the 42 existing videos. No media rebuild needed.

Updated src/data/launch.ts, the Wolfepstein play page and PostPlayConversion.astro. The boss win expands the bar only. The end card sends level1:complete for the automatic dialog, subject to the existing 90-second, session, subscriber and dismissal rules. More Levels & Updates opens it manually.

Astro built 10 pages. tools/verify_we3d_gate.mjs passed 70/70 with simulated milestones in the real iframe. ARM passed 44/44. Loops mocked. Reviewed screenshots/we3d_play_first_proof_2026-12-15.png locally. Check the deployed wrapper and frontend against this sync after Pages publishes.

## 2026-12-15 — Priority #3 Funnel Overhaul (play first, sign up after) + Wolfepstein 3D `6e93ca7` (42 cutscenes)

**Status:** live. Both playable web builds are synced without email pre-play gating, `npm run build` and all local Playwright suites passed 100%, and `main` is pushed to GitHub Pages (`deploy.yml`). Total published site footprint is ~331 MB (33.1% of GitHub Pages' 1 GB limit).

**What changed:**
- **Instant free play:** Removed the "No Email, No Play" wall on both `/play/wolfepstein-3d/` (one-click Content & Satire Advisory saved in `s3t_we3d_advisory_v1`) and `/play/a-reasonable-man/` (instant auto-mount on load). Unlock keys (`s3t_we3d_playtester_v1`, `s3t_arm_playtester_v1`) remain strictly as non-PII canonical play-wrapper guard flags so direct raw links route back to the wrapper pages (`GET` still returns 200).
- **Non-blocking post-play conversion:** `src/components/PostPlayConversion.astro` docks under `.stage-bar` and expands on gameplay milestones (`save:checkpoint`, `doom:clear`, `boss:part1_won`, `boss:part2_won`, `arm.act1.handoff`, `arm.act2.result`) plus opens an accessible `<dialog closedby="any">` from the toolbar `"Get Build Alerts & OST Samples"` button or major completion beats (`boss:part3_won`, `act2:arrive`, `act3:arrive`, max once/session, 7-day dismiss cooldown). Landing-page `EarlyAccessForm` sign-ups also write `s3t_signup_v1` so play pages remember existing subscribers.
- **Tier & brand separation:** Home page separates `#studio` (`Secret 3rd Thing: Studio Showcase`: *A Reasonable Man*, *SMOOVE OFF*) from the fenced `MATURE · SHOCK SATIRE` label (*Wolfepstein 3D*) and adds `#inquiries` (`Commercial, Press & Licensing`). `$25` Executive Producer Patreon copy drops unbounded custom in-game cameos for sustainable EP credit roll, scheduled group playtests, and Studio Vault access.
- **Lightweight funnel telemetry:** `BaseLayout.astro` exposes `window.S3T_ATTRIBUTION` v2 (`visit`, `cta_click`, `play_start`, `meaningful_moment`, `email_signup`, `membership_click`), emitting `s3t:funnel` CustomEvents into a 100-entry ring buffer and forwarding to `gtag` only when `ANALYTICS.gtagId` is set.
- **Synced builds:**
  - *Wolfepstein 3D* (`6e93ca7`): **951 files, 283.80 MB**, **42** cutscenes in `assets/video/manifest.js` (`npm run we3d:check` → `RESULT: FITS GITHUB PAGES`).
  - *A Reasonable Man* (`53bfdd8`): **70 files, 5.59 MB**, all 16 media assets `commercial_ok: true` (`npm run arm:check` → `RESULT: FITS GITHUB PAGES`).

**Touched paths:**
- `src/data/launch.ts`, `src/layouts/BaseLayout.astro`, `src/styles/global.css`
- `src/components/PostPlayConversion.astro` (new), `src/components/EarlyAccessForm.astro`
- `src/pages/index.astro`, `src/pages/play/{wolfepstein-3d,a-reasonable-man}/index.astro`, `src/pages/games/{wolfepstein-3d,a-reasonable-man}/index.astro`, `src/pages/privacy/index.astro`
- `public/play/wolfepstein-3d/game/**`, `public/play/a-reasonable-man/game/**`, `public/robots.txt`
- `tools/sync_we3d_build.mjs`, `tools/sync_arm_build.mjs`, `tools/verify_we3d_gate.mjs`, `tools/verify_arm_gate.mjs`
- `HOW-TO-UPDATE.md`, `OWNERS.md`, `HANDOFF.md`

**Verified (Loops mocked, 0 real sign-ups sent):** `npm run build` (10 pages, 0 errors), `npm run we3d:verify` **67 / 67** (WebGL2 + all 42 `.mp4`s HTTP 200/206), `npm run arm:verify` **44 / 44** (all 3 acts + `drive/dist/index.html` HTTP 200), site-wide Playwright desktop/mobile proof **15 / 15**.

**Do not rebuild / untracked artifacts:**
- `screenshots/funnel_overhaul_we3d_6e93ca7_proof_2026-12-15.png` (15/15)
- `screenshots/we3d_play_first_proof_2026-12-15.png` (67/67)
- `screenshots/arm_play_first_proof_2026-12-15.png` (44/44)
- `public/lab/` and `screenshots/*.png` left untracked on purpose; `.gitignore` stays root-anchored `/dist/`.

**Open follow-ups for Jamie (non-blocking):**
- Mirror the tightened `$25` Executive Producer tier copy on Patreon (`patreon.com/Secret3rdThing`).
- Ensure the Loops welcome/automation email delivers the promised OST samples.
- Confirm the new Content & Satire Advisory copy (`17+` self-label vs `"Mature"` alone) and whether you ever want to demote *Wolfepstein 3D* out of the home hero into `#mature`.

---

## 2026-12-13 — Slimmed Wolfepstein 3D (`722f1d3`) + A Reasonable Man Acts 1–3 gated ship

**Status:** live. Both playable web builds are synced into the repo and gated behind the "No Email, No Play" Loops playtester sign-up, and `main` is pushed to GitHub Pages. Total published site footprint is ~267.45 MB (26.7% of GitHub Pages' 1 GB limit).

### 1. Wolfepstein 3D Level 1 (`722f1d3` slim build)
- Re-synced from `wolf-epstein-3d` commit `722f1d3` (`launch/nov27-polish`): **918 files, 220.19 MB** (down from 287.26 MB; title-load script gzip payload cut from 78.56 MB to 24.43 MB, zero early first-person/tween fetches, shader-link stalls resolved).
- Gate guard active on `index.html` and `port3d/index.html` (`unlockKey: s3t_we3d_playtester_v1`, `gate: /play/wolfepstein-3d/`).
- Verified `npm run we3d:check` → `RESULT: FITS GITHUB PAGES`, `npm run we3d:verify` → **50 / 50** (Loops mocked).

### 2. A Reasonable Man Acts 1–3 (`53bfdd8`, 100% `commercial_ok: true`)
- Synced from merged `a-reasonable-man` commit `53bfdd8` (`master`): **70 files, 5.59 MB**, all 16 shipped media assets cleared `commercial_ok: true` in `assets/LICENSES.json`.
- `ARM_PLAYABLE_LIVE_SWITCH = true` in `src/data/launch.ts`.
- New gated route `https://secret3rdthing.co/play/a-reasonable-man/` (`unlockKey: s3t_arm_playtester_v1`, `userGroup: "A Reasonable Man Updates"`, `source: secret3rdthing.co|arm-play-gate`).
- Direct-link bounce guard injected into all three entry pages (`index.html`, `act2.html`, `drive/dist/index.html`); `/play/a-reasonable-man/game/` disallowed in `public/robots.txt`; `.gitattributes` keeps binary/text bytes exact.
- Preview image `public/media/reasonable-man-preview.png` replaced with 100% commercial-clean `static_1_act1_materials.png`; `privacy/index.astro`, home slate, and crosslinks updated.
- Verified `npm run arm:check` → `RESULT: FITS GITHUB PAGES`, `npm run arm:verify` → **53 / 53** (Loops mocked, 0 console/page errors, 0 404s, 0 external requests, direct-link bounce on all 3 acts).

**Touched paths (2026-12-13 ship):**
- `src/data/launch.ts`, `src/pages/index.astro`, `src/pages/games/a-reasonable-man/index.astro`, `src/pages/games/wolfepstein-3d/index.astro`, `src/pages/privacy/index.astro`
- `src/pages/play/a-reasonable-man/index.astro` (new)
- `tools/sync_arm_build.mjs` (new), `tools/verify_arm_gate.mjs` (new), `package.json`
- `public/play/wolfepstein-3d/game/**`, `public/play/a-reasonable-man/game/**`, `public/media/reasonable-man-preview.png`
- `public/robots.txt`, `.gitattributes`, `.gitignore`, `HANDOFF.md`, `HOW-TO-UPDATE.md`

**Left alone on purpose:** untracked `public/lab/` and `screenshots/*.png` (never committed).

---

## 2026-12-12 — Wolfepstein 3D Level 1 SHIPPED LIVE behind the email gate

**Status:** live. `WE3D_PLAYABLE_LIVE_SWITCH = true` in `src/data/launch.ts`, the Level 1 build is synced into the repo, and `main` is pushed (a push to `main` deploys to GitHub Pages; check the run with `gh run list --workflow deploy.yml`). Authorized by Jamie from the Captain thread ("launch it to the emailgated website"). The gate is unchanged: no email, no play. `GAMES_LIVE` stays `false` on purpose (it only relabels the itch.io buttons, and itch.io has no build yet).

**Live URLs**

- https://secret3rdthing.co/play/wolfepstein-3d/ — the gate + game (indexable now; still out of the sitemap)
- https://secret3rdthing.co/play/ — forwards to the gate
- https://secret3rdthing.co/ and https://secret3rdthing.co/games/wolfepstein-3d/ — "Play Level 1" buttons point at the gate
- https://secret3rdthing.co/play/wolfepstein-3d/game/port3d/index.html — raw build; bounces to the gate without the unlock flag (robots.txt disallows `/play/wolfepstein-3d/game/`)

**Synced build** (`public/play/wolfepstein-3d/game/`, see `s3t-sync.json` there)

- 924 files, 287,262,626 bytes (287.26 MB); largest file 18.42 MB; published site about 328 MB of the 1 GB Pages limit
- game repo commit `ecf1fed` (+1 uncommitted tracked file there, `LOCK.md`, not part of the build), built 2026-12-11T20:38Z, audit said the build matches the source beside it
- gate guard injected into `index.html` and `port3d/index.html` (key `s3t_we3d_playtester_v1`)
- repo history is now about 344 MB; room for about 2 more full re-syncs of changed media before GitHub's recommended 1 GB

**Touched paths (this ship)**

- `src/data/launch.ts` — switch flipped; `GAMES_LIVE` comment; WE3D FAQ answers (cost + browser) now say Level 1 is live at `/play/wolfepstein-3d/` behind playtester sign-up (old itch.io wording kept for a sealed build); optional `link` on `GameFaqItem`; plus the X-handle links (`LINKS.xHandle`, `LINKS.xUrl`)
- `src/pages/games/wolfepstein-3d/index.astro` — FAQ link to the gate, schema.org offer points at the play route when live, X footer link, hover polish
- `src/pages/index.astro` — schema.org offer + `sameAs`, X footer link, hover polish
- `src/pages/games/a-reasonable-man/index.astro`, `src/layouts/BaseLayout.astro`, `src/styles/global.css` — the X-handle / hover-polish edits that were waiting uncommitted (kept: they build clean and look right)
- `public/play/wolfepstein-3d/game/**` — the synced build (new)
- `.gitattributes` (new) — the game folder is stored byte for byte (`-text`), so git never rewrites its line endings and what deploys is exactly what the sync verified
- `HOW-TO-UPDATE.md` §1b — status line; `HANDOFF.md`

**Verified before the push:** `npm run we3d:check` → `RESULT: FITS GITHUB PAGES`; `npm run build` → exit 0, 9 pages; `npm run we3d:verify` against a local preview → 50 / 50 (real synced build, Loops mocked, no real sign-up sent).

**Do not rebuild / already exists**

- `screenshots/we3d_email_gate_ship_proof_2026-12-12.png` — ship-day proof sheet, 50/50 (left untracked on purpose)

**Left alone on purpose:** untracked `public/lab/` (not committed, so not deployed).

**To re-seal fast:** set `WE3D_PLAYABLE_LIVE_SWITCH = false`, commit, push. The gate goes back to "Opening Soon" and no button points at it; the raw build stays guarded.

**To update the game:** rebuild in the game repo, then `npm run we3d:check`, `npm run we3d:sync`, `npm run build`, `npm run we3d:verify`, commit, push (HOW-TO-UPDATE.md §1b).

**Known gaps**

- `@secret3rdthingx` (the X handle in the footer and `twitter:site`) was not checked against x.com by the shipping agent.
- The gate is a sign-up gate, not copy protection: the flag is a browser value, and the build files are public in this repo.
- Loops' real reply for an address that is already on the list is still not exercised (no live sign-up was sent). The gate unlocks on HTTP 200 `{ success: true }` or on any reply whose message says "already".
- First visit downloads about 79 MB gzipped of scripts before the title screen: roughly 1,270 first-time visits a month fit in GitHub Pages' 100 GB soft bandwidth limit.
- `npm run check` still needs `@astrojs/check` + `typescript` (not project dependencies).

---

## 2026-12-10 — Wolfepstein 3D playtester email gate (Option A, "No Email, No Play")

**Status:** built, verified locally, committed on local `main`. **Not pushed** (a push to `main` deploys to GitHub Pages). The gate ships **sealed**: `WE3D_PLAYABLE_LIVE_SWITCH = false` in `src/data/launch.ts`.

**Touched paths**

- `src/pages/play/wolfepstein-3d/index.astro` — the gated play route (new)
- `src/data/launch.ts` — `WE3D_PLAYABLE_LIVE` switch + `WE3D_PLAY` config; slate card reads the switch
- `src/pages/index.astro`, `src/pages/games/wolfepstein-3d/index.astro`, `src/pages/play/index.astro` — play CTAs, shown only when live
- `src/pages/privacy/index.astro` — playtester sign-up + browser unlock marker
- `astro.config.mjs`, `public/robots.txt` — `/play/` routes out of the sitemap, raw build not crawled
- `tools/sync_we3d_build.mjs` — build audit + sync (new); `tools/verify_we3d_gate.mjs` — headless gate test (new)
- `package.json` — `we3d:check`, `we3d:sync`, `we3d:verify` scripts
- `HOW-TO-UPDATE.md` §1b — go-live steps
- `screenshots/` — proof sheets (outside `public/`, not deployed)

**Do not rebuild / already exists**

- `screenshots/we3d_email_gate_proof.png` — live-mode proof, real game build, 50/50 checks
- `screenshots/we3d_email_gate_sealed_proof.png` — sealed-mode proof

**Left alone on purpose (uncommitted, not mine):** the X-handle / hover-polish edits in `src/data/launch.ts` (LINKS.xHandle, xUrl), `src/layouts/BaseLayout.astro`, `src/pages/index.astro`, both game pages, `src/styles/global.css`, and the untracked `public/lab/`.

**Not in the repo yet:** the 287 MB game build. `public/play/wolfepstein-3d/game/` is created by `npm run we3d:sync` at go-live.

**Next step (after the final WE3D playtest):** follow `HOW-TO-UPDATE.md` §1b — check, sync, flip the switch, build, verify, commit, push.

**Known gaps**

- `npm run check` needs `@astrojs/check` + `typescript`, which are not project dependencies, and reports one older error in `src/components/TrailerStage.astro:83` (`hidden` on an `<svg>`).
- Loops' real reply for an address that is already on the list was not exercised (no live sign-up was sent). The gate unlocks on HTTP 200 `{ success: true }` or on any reply whose message says "already".
- The game downloads all its scripts (about 79 MB gzipped) before the title screen: roughly 1,270 first-time visits a month fit in GitHub Pages' 100 GB soft bandwidth limit.
