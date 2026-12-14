# HANDOFF — secret3rdthing-site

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
