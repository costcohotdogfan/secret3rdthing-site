# HANDOFF — secret3rdthing-site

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
