# How to Launch (`secret3rdthing.co`)

All game copy, live storefront links, trailer media, email wiring, and optional analytics live in one file: `src/data/launch.ts`.

---

## 1. Monday Launch Checklist (Flip Playable Builds Live)

Right now `LINKS` points to your verified creator hubs (`https://secret3rdthing.itch.io` and `https://www.patreon.com/Secret3rdThing`) with `GAMES_LIVE = false`. When you're ready to load the games on Monday:

1. Upload *Wolfepstein 3D* to itch.io using the fixed packager (`bash /home/jamiecostco/.t3/projects/advertising-for-games/scripts/make-wolfepstein-itch-zip.sh`) and *A Reasonable Man* using `/home/jamiecostco/.t3/projects/advertising-for-games/exports/a-reasonable-man-portal-v1.zip`.
2. In `src/data/launch.ts`:
   - Set `export const GAMES_LIVE = true;`
   - Update `LINKS.itchUrl` to your direct *Wolfepstein 3D* itch game page URL (e.g. `https://secret3rdthing.itch.io/wolfepstein-3d`).
   - Optionally re-copy `public/play-reasonable-man/` if you want *A Reasonable Man* embedded directly inside `/games/a-reasonable-man/`.
3. Commit and push `main` — GitHub Actions builds and deploys automatically.

---

## 1b. Wolfepstein 3D Browser Playtest — Email Gate Go-Live ("No Email, No Play")

**Status: LIVE since 2026-12-12** (`WE3D_PLAYABLE_LIVE_SWITCH = true`). To ship a newer build, repeat steps 1, 2, 4 and 5. To re-seal, set the switch back to `false`, commit, push.

`/play/wolfepstein-3d/` is the gated Level 1 playtest. It ships **sealed** until you flip one switch: while sealed, the page still collects playtester emails (and pre-clears that browser), but it never loads a game and no site button points at it.

Go live, in this order:

1. **Audit the build** (reads `../wolf-epstein-3d/dist`, writes nothing):
   `npm run we3d:check`
   It must end with `RESULT: FITS GITHUB PAGES`. It fails if any file is at or over 100 MB, if the site would pass GitHub Pages' 1 GB, if `port3d/index.html` is missing, or if `dist/` is older than the game source (rebuild with `python tools/build_release.py` in the game repo).
2. **Sync it in:** `npm run we3d:sync`
   Copies the build to `public/play/wolfepstein-3d/game/`, verifies every byte, and adds a small guard to the copied `index.html` pages so a direct link to the raw build bounces to the gate. Your game repo is only read.
3. **Flip the switch** in `src/data/launch.ts`: `const WE3D_PLAYABLE_LIVE_SWITCH = true;`
   This opens the gate and turns on the "Play Level 1" buttons on the home page, `/games/wolfepstein-3d/`, and `/play/`.
4. **Prove it locally:** `npm run build`, then `npm run preview` in one terminal and `npm run we3d:verify -- --base http://localhost:4321` in another. Loops is mocked in that test, so no test address reaches your list.
5. Commit (`public/play/wolfepstein-3d/game/` included) and push `main`.

Notes:

- Preview the live state without editing the file: `PUBLIC_WE3D_PLAYABLE_LIVE=true npm run build`.
- Sign-ups go to the same Loops form as the build-alert box (`SIGNUP.endpoint`, group `Wolfepstein 3D Early Access`) with `source` = `secret3rdthing.co|we3d-play-gate`.
- The unlock is a browser flag (`s3t_we3d_playtester_v1` in localStorage), not an account. It is a sign-up gate, not copy protection. Rename the key in `WE3D_PLAY.unlockKey` and re-sync to make everyone sign up again.
- Every re-sync of changed media adds its full size to the git history for good. The audit prints how much room is left.

---

## 1c. A Reasonable Man Browser Playtest — Email Gate (`ARM_PLAYABLE_LIVE_SWITCH`)

**Status: LIVE** (`ARM_PLAYABLE_LIVE_SWITCH = true` in `src/data/launch.ts`).

`/play/a-reasonable-man/` is the gated Acts 1–3 playtest (`s3t_arm_playtester_v1`, Loops userGroup `A Reasonable Man Updates`, source `secret3rdthing.co|arm-play-gate`).

To ship a newer build:

1. Build in the game repo (`node tools/package_web.mjs`).
2. `npm run arm:check` → must exit 0 with `RESULT: FITS GITHUB PAGES` and all `assets/` cleared `commercial_ok: true`.
3. `npm run arm:sync` → mirrors `../a-reasonable-man/dist` into `public/play/a-reasonable-man/game/`, byte-verifies every file, and injects the bounce guard into `index.html`, `act2.html`, and `drive/dist/index.html`.
4. `npm run build`, preview locally, and run `npm run arm:verify -- --base http://localhost:4321` (Loops is mocked).
5. Commit and push `main`.

To re-seal fast, set `ARM_PLAYABLE_LIVE_SWITCH = false` in `src/data/launch.ts`, rebuild, commit, and push.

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
