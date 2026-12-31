# How to Launch (`secret3rdthing.co`)

## Publish a game update

Push release-ready commits to **wolf-epstein-3d** branch **launch/nov27-polish** or **a-reasonable-man** branch **master**. Pull first. Keep experiments on other branches. No local website checkout is required.

Watch **Publish game** in the game repository's Actions tab, then **Deploy Secret 3rd Thing to GitHub Pages** in the site repository. Verify the sourceCommit in /play/<slug>/game/s3t-sync.json matches the game push. If a build fails, fix it on the same branch. To roll back, revert the game change on that branch. Avoid editing generated files on the site. Manual sync instructions below are a fallback.

The reusable workflow builds the game, runs media checks and the site sync audit, then builds Astro. New or replaced Wolfepstein media requires an exact assets/LICENSES.json path with commercial_ok true. Each private game repository stores a distinct SITE_PUBLISH_KEY secret linked to its own write deploy key on the site. These keys can write the site repository. Limit game workflow edits to trusted collaborators. Revoke the matching site deploy key to disconnect a game.

All game copy, live storefront links, trailer media, email wiring, and optional analytics live in one file: `src/data/launch.ts`.

---

## 1. Monday Launch Checklist (Flip Playable Builds Live)

Right now `LINKS` points to your verified itch.io hub (`https://secret3rdthing.itch.io`) with `GAMES_LIVE = false`. `LINKS.patreonUrl` stays blank until the Patreon tiers are published. When you're ready to load the games on Monday:

1. Upload *Wolfepstein 3D* to itch.io using the fixed packager (`bash /home/jamiecostco/.t3/projects/advertising-for-games/scripts/make-wolfepstein-itch-zip.sh`) and *A Reasonable Man* using `/home/jamiecostco/.t3/projects/advertising-for-games/exports/a-reasonable-man-portal-v1.zip`.
2. In `src/data/launch.ts`:
   - Set `export const GAMES_LIVE = true;`
   - Update `LINKS.itchUrl` to your direct *Wolfepstein 3D* itch game page URL (e.g. `https://secret3rdthing.itch.io/wolfepstein-3d`).
   - Optionally re-copy `public/play-reasonable-man/` if you want *A Reasonable Man* embedded directly inside `/games/a-reasonable-man/`.
3. Commit and push `main` — GitHub Actions builds and deploys automatically.

---

## 1b. Wolfepstein 3D Browser Playtest — Instant Play, Sign-Up After

**Status: LIVE since 2026-12-12** (`WE3D_PLAYABLE_LIVE_SWITCH = true`). To ship a newer build, repeat steps 1, 2, 4 and 5. To re-seal, set the switch back to `false`, commit, push.

**What a player sees** at `/play/wolfepstein-3d/`:

- First visit: a one-click Content & Satire Advisory (mature shock satire). No email. "Play Level 1 Free" loads the game and saves `s3t_we3d_advisory_v1`.
- Later visits: the game loads straight away. "Show advisory" in the toolbar brings the card back.
- Sign-up is offered after play: the bar under the game expands on a save or a milestone, the dialog opens on the Level 1 finale (after 90 s of play, once per session, not for 7 days after it is closed), and the toolbar button opens it any time. Code: `src/components/PostPlayConversion.astro`; copy: `POST_PLAY_COPY` in `src/data/launch.ts`.
- While sealed (switch `false`) the page only offers build alerts, never loads the game, and no site button points at it.

**Guard flag.** The sync tool adds a canonical play-wrapper guard to the raw build's HTML: opened directly, it sends the visitor to `/play/wolfepstein-3d/`. The play page writes the flag (`s3t_we3d_playtester_v1`) itself before loading the game. It is not an email gate and not copy protection. An existing flag is never overwritten: one with no `via` field marks someone who signed up before instant play, so they are not asked again.

Go live or ship a build, in this order:

1. **Audit the build** (reads `../wolf-epstein-3d/dist`, writes nothing):
   `npm run we3d:check`
   It must end with `RESULT: FITS GITHUB PAGES`. It fails if any file is at or over 100 MB, if the site would pass GitHub Pages' 1 GB, if `port3d/index.html` is missing, or if `dist/` is older than the game source (rebuild with `python tools/build_release.py` in the game repo).
2. **Sync it in:** `npm run we3d:sync`
   Copies the build to `public/play/wolfepstein-3d/game/`, verifies every byte, and adds the guard to the copied `index.html` pages. Your game repo is only read.
3. **Flip the switch** in `src/data/launch.ts`: `const WE3D_PLAYABLE_LIVE_SWITCH = true;`
   This turns on the advisory + game and the "Play Level 1" buttons on the home page, `/games/wolfepstein-3d/`, and `/play/`.
4. **Prove it locally:** `npm run build`, then `npm run preview` in one terminal and `npm run we3d:verify -- --base http://localhost:4321` in another. Loops is mocked in that test, so no test address reaches your list. The verifier expects the 42-cutscene build.
5. Commit (`public/play/wolfepstein-3d/game/` included) and push `main`.

Notes:

- Preview the live state without editing the file: `PUBLIC_WE3D_PLAYABLE_LIVE=true npm run build`.
- Sign-ups go to the Loops form in `SIGNUP.endpoint`, group `Wolfepstein 3D Early Access`, with `source` = `secret3rdthing.co|we3d-post-play` (`we3d-prelaunch` while sealed).
- Every re-sync of changed media adds its full size to the git history for good. The audit prints how much room is left.

---

## 1c. A Reasonable Man Browser Playtest — Instant Play (`ARM_PLAYABLE_LIVE_SWITCH`)

**Status: LIVE** (`ARM_PLAYABLE_LIVE_SWITCH = true` in `src/data/launch.ts`).

`/play/a-reasonable-man/` loads Acts 1–3 as soon as the page opens: no email, no click. The page writes the guard flag (`s3t_arm_playtester_v1`) before it mounts the game, and the raw build's three entry pages send direct visitors back to the play page.

Sign-up is offered after play: the bar expands when an act is filed, the dialog can open on reaching Act 2 or Act 3 (same 90 s / once-per-session / 7-day rules as above). Loops userGroup `A Reasonable Man Updates`, source `secret3rdthing.co|arm-post-play` (`arm-prelaunch` while sealed).

To ship a newer build:

1. Build in the game repo (`node tools/package_web.mjs`).
2. `npm run arm:check` → must exit 0 with `RESULT: FITS GITHUB PAGES` and all `assets/` cleared `commercial_ok: true`.
3. `npm run arm:sync` → mirrors `../a-reasonable-man/dist` into `public/play/a-reasonable-man/game/`, byte-verifies every file, and injects the guard into `index.html`, `act2.html`, and `drive/dist/index.html`.
4. `npm run build`, preview locally, and run `npm run arm:verify -- --base http://localhost:4321` (Loops is mocked).
5. Commit and push `main`.

To re-seal fast, set `ARM_PLAYABLE_LIVE_SWITCH = false` in `src/data/launch.ts`, rebuild, commit, and push.

---

## 1d. Home page switches and share cards

All in `src/data/launch.ts`:

- **Workfighter's Steam page goes live:** paste its URL into `LINKS.workfighterSteamUrl`. A "Wishlist on Steam" button appears above the sign-up on the Workfighter card. Change `WORKFIGHTER.badge` when it is out. Its sign-ups go to the Loops group `Workfighter Updates`.
- **Studio Pass comes back:** fill in `LINKS.patreonUrl`. The nav links, the tiers section and the Patreon buttons all return.
- **Social links:** `SOCIAL_LINKS` feeds the footers and the Organization data that search engines read.
- **Share cards:** `STUDIO.ogImage` is the default. `GAME.ogImage` is for the Wolfepstein 3D pages only. Both are 1200×630 JPEGs. X and Facebook cache cards by URL, so new art needs a new file name (`…-v3.jpg`). The studio card's editable source is `tools/share-cards/studio-card.html`.

New site media needs a row in `assets/LICENSES.json` with `commercial_ok: true`.

---

## 1e. The logo that watches you

- **New joke cards:** the third click on the logo deals one from `src/data/secret-cards.ts`. Add a pair of options. The third one is always SECRET THIRD THING.
- **Turn the corner logo off:** delete the `<CornerEye />` line in `src/layouts/BaseLayout.astro`. The header logo stays, but stops moving.
- **Turn off the Workfighter punches:** delete the `<script>` at the end of `src/pages/index.astro`.
- **After a change:** `npm run build && npm run preview`, then `npm run eye:verify`.

---

## 2. Swap the Trailer Video

`TRAILER` currently plays `/media/wolfepstein-preview.mp4`. To swap in a full gameplay trailer later:

- **Self-hosted MP4:** drop your file in `public/media/trailer.mp4` and update `TRAILER.url` + `TRAILER.posterUrl`.
- **YouTube / Vimeo / HLS:** set `sourceType: 'youtube' | 'vimeo' | 'hls'` and paste the URL in `TRAILER.url`.

---

## 3. Email Signups (`SIGNUP`)

`SIGNUP` is already wired to Loops (`https://app.loops.so/api/newsletter-form/cmx6uhl0902hc0k135bdmi8eq`) and passes persisted `utm_content` / `utm_source` values cleanly in `source`.

---

## 4. Previous Site History

The previous multi-page broadcast site is preserved in git commit `f77c71a` / `2696276`.
