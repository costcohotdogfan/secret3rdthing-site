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
