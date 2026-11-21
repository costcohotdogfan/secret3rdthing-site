# How to Update Secret 3rd Thing (`secret3rdthing.co`)

Everything on the site reads from simple, plain-English config files inside `src/data/`.
You don't need to touch layout code or CSS to swap trailers, update the Weekly TV Guide, launch Vault apps, or turn on Store links.

---

## 1. Put Your Streaming Game Trailer Live
Edit **`src/data/site.ts`** (for the Home Hero Theater) and **`src/data/games.ts`** (for `/play/`):

```ts
media: {
  sourceType: 'hls', // 'hls' (Cloudflare/Bunny Stream), 'mp4', or 'youtube'
  url: 'https://your-stream-url/manifest.m3u8', // or YouTube URL / video ID
  posterUrl: '/brand/s3t-titlecard-still.png',
}
```
- **Best streaming option for zero YouTube branding:** Upload your trailer to **Cloudflare Stream** or **Bunny Stream** and paste the `.m3u8` HLS link with `sourceType: 'hls'`.
- **Want YouTube instead?** Set `sourceType: 'youtube'` and paste the full YouTube URL or 11-character ID.

---

## 2. Update the Weekly TV Guide + Download Social Graphics
Edit **`src/data/tv-guide.ts`**:
- Update `weekLabel` and the `slots` list (`day`, `time`, `channel`, `title`, `description`, `category`, `status`, `href`).
- Push to `main`. Once live, click **`EXPORT POSTER 16:9 PNG`** or **`EXPORT SOCIAL 4:5 PNG`** right on the site to download a branded PNG stamped with your Venn Eye emblem ready for Instagram, X, or Discord.

---

## 3. Add AI Comedy Sketches (`/watch/`)
Edit **`src/data/sketches.ts`**:
- Add new sketches to the top of `SKETCHES`.
- Supports both `aspect: '16:9'` (widescreen comedy sketches/ads/trailers) and `aspect: '9:16'` (vertical shorts).
- Change `sourceType` from `'standby'` to `'hls'`, `'mp4'`, `'youtube'`, or `'tiktok'` and paste `mediaUrl`.

---

## 4. Launch Luke's AI Usage Meter & ShotChecker (`/vault/`)
Edit **`src/data/vault.ts`**:
- Find `ai-usage-meter` or `shotchecker`.
- Change `status` to `'LIVE'`, update `ctaLabel` (e.g. `'OPEN APP'`), and paste the live URL into `href`.
- **Hidden Easter Egg:** Visitors who press `⌘K` (or `Ctrl+K`) and type `333` unlock **Signal #333 — Binary Breaker**, a playable mini-game inside `/vault/`.

---

## 5. Turn On Store Items (`/store/`)
Edit **`src/data/store.ts`**:
- Create your digital product (Lemon Squeezy / Gumroad / Stripe Payment Link) or merch link (Shopify / Stripe).
- Paste the URL into `checkoutUrl` and change `status` to `'IN STOCK'`. The button automatically switches from `COMING SOON` to `BUY NOW`.

---

## 6. Update Hire Pricing, Case Studies & Booking (`/hire/`)
Edit **`src/data/hire.ts`**:
- **`bookingUrl`**: Paste your Cal.com or Calendly link to show a `BOOK INTRO CALL` button.
- **`formEndpoint`**: Paste a Formspree or Web3Forms endpoint to accept project briefs without opening a mail app (until then, the brief builder opens `mailto:hello@secret3rdthing.co` and offers a 1-click Copy button).
- **`caseStudies` / `clientLogos`**: Replace ready slots with verified client wins and numbers.
- **Boss-Safe Mode:** Send `/hire/?mode=boss` directly to VPs/founders for a clean white-paper executive view with Print-to-PDF support.

---

## 7. One-Time GitHub Pages Setup (Required Once)
Because the site now builds automatically via Astro (`dist/`) using `.github/workflows/deploy.yml`:
1. Open your GitHub repository: `Settings → Pages`
2. Under **Build and deployment → Source**, switch from **Deploy from a branch** to **GitHub Actions**.
3. Every push to `main` builds and deploys to **https://secret3rdthing.co** automatically in ~45 seconds.
