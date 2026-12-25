# See where players come from and how far they get

**Use PostHog alone to start.** One public project token turns on the dashboard data for all three games. GA4 is optional. With both keys blank, analytics events stay in page memory.

## Get a free PostHog key in about two minutes

1. [Sign up for PostHog Cloud US](https://us.posthog.com/signup) and create a project called **Secret 3rd Thing**. Choose the [free plan](https://posthog.com/pricing?plan=free). Choose US hosting to match the site’s default.
2. Open **Settings → Project → Project variables** or [jump to project variables](https://us.posthog.com/settings/project-details#variables). Copy the **Project token** (also called the [project API key](https://posthog.com/docs/feature-flags/installation)). It begins with `phc_`. Keep personal keys such as `phx_` private.
3. Open [src/data/launch.ts](../src/data/launch.ts), find `export const ANALYTICS`, and replace the empty `posthogKey` line with your token between the quotes.

   ```ts
   posthogKey: 'phc_PASTE_YOUR_PROJECT_TOKEN_HERE',
   ```

4. Leave `gtagId` and `signupConversionLabel` empty. The site already installs the browser library. Skip the setup wizard’s extra snippet, auto-capture and session replay. If your project is hosted in the EU, also change `posthogHost` to `https://eu.i.posthog.com` per [PostHog’s regional endpoint guide](https://posthog.com/docs/api).
5. Save and rebuild. When you’re ready to publish, commit the key edit and push `main`. That push deploys GitHub Pages. Clearing the key and deploying again turns that provider off. Collection starts with the first enabled visit. Earlier traffic cannot be recovered.

## Check it in five seconds

With a local build, run `npm run build` and then `npm run preview`. Open [A Reasonable Man with test tags](http://localhost:4321/play/a-reasonable-man/?s3t_debug=1&utm_source=qa&utm_medium=video&utm_campaign=winter&utm_content=clip_03). For a published build, use [the same check on the site](https://secret3rdthing.co/play/a-reasonable-man/?s3t_debug=1&utm_source=qa&utm_medium=video&utm_campaign=winter&utm_content=clip_03).

- Look for `visit`, then `play_start` once the game loads. Check the four tags and the device. Click the yellow bar to collapse or expand it.
- **Off** means no key, **on** means the browser script loaded, and **blocked** means it couldn’t load or initialize. Confirm receipt separately in [PostHog Activity](https://posthog.com/docs/activity) by looking for `visit` with `utm_source = qa`. If missing, check the project, region and browser blocker.
- Append `?s3t_debug=1` to any game page or use `&s3t_debug=1` after existing tags. It displays the last 100 events and keeps sending normal events if enabled. Filter out `utm_source = qa` in reporting. Leave untagged visits included.
- A real form submission still goes to Loops. To test signup without joining the list, run `npm run analytics:verify` in a second terminal while preview runs. It uses Firefox through the same Playwright setup as the game checks and intercepts Loops and both analytics providers.

## Build the dashboard

After the first events arrive, go to **Dashboards → New dashboard → Blank dashboard**. Name it **S3T · Players & signups**. Use **Build it myself** and **Save & add to dashboard** for each chart. Start with the last 30 days. [PostHog dashboard guide](https://posthog.com/docs/product-analytics/dashboards)

### 1. Visits and starts

Create a [Trends chart](https://posthog.com/docs/product-analytics/trends) with two daily series, `visit` and `play_start`. Choose **Total count** for each. Save a second chart with `visit` alone and break it down by the event property `page_path`. **Visit counts page loads.** Refreshing the page creates another visit. A repeat shift in SMOOVE OFF creates another start.

### 2. Play page → start → boss or act → Loops signup

Create a [Funnel](https://posthog.com/docs/product-analytics/funnels). Choose **Sequential**, a **2-hour** conversion window and **Relative to previous step**. This allows clicks and smaller milestones between steps. Add the following four events in order. Apply each filter to its own step.

| Step | Event | Event property filter |
|---|---|---|
| 1. Play page opened | `visit` | `page_path` equals either `/play/wolfepstein-3d/` or `/play/a-reasonable-man/` |
| 2. Game frame loaded | `play_start` | None |
| 3. First boss stage won or first act filed | `meaningful_moment` | `milestone` equals either `boss:part1_won` or `act1:complete` |
| 4. Loops accepted a signup | `email_signup` | None |

Use **Add breakdown → Event properties → game**. Save this as **Play to signup by game**. Duplicate it four times, replacing the breakdown each time with **one** of `utm_source`, `utm_content`, `referrer_host` and `device`. Choose **First touchpoint** for attribution. The five views answer which game, channel, clip, referring site and screen size convert best.

For a completion view, change step 3 to `level1:complete` or `act3:arrive`. For **all new signups**, use a separate Trends chart with `email_signup` by `placement`. The four-step funnel excludes people who signed up early, including some phone visitors. Already-subscribed responses don’t count as new signups.

### 3. SMOOVE OFF

Duplicate the funnel, set step 1 to `page_path = /smoove-off/`, change step 3 to `milestone = wave5:arrive` and replace step 4 with `meaningful_moment` filtered to `milestone = shift:complete`. Filter the chart to `mode = rhythm` **on steps 2–4 only**. The title screen has no mode yet. The standalone game has no signup form. It also reports waves 2–4 and `shift:ended` for an early loss.

## Read the numbers correctly

- This site configures the [PostHog browser SDK](https://posthog.com/docs/libraries/js/config) to keep a random ID in page memory only. Each page load starts fresh. Start funnels on the play pages so all steps share that ID. Treat unique counts as page visits, even if the same person returns. This setup uses no cross-page identity or server-side visitor fingerprint.
- Use campaign labels such as `?utm_source=tiktok&utm_medium=video&utm_campaign=winter&utm_content=clip_03`. Labels carry through the current tab until another tagged link replaces them. Use short descriptive labels without personal details. The site drops values containing `@` or encoded email addresses.
- `referrer_host` is the immediately referring site, or `direct` if unavailable. It can be your own site after an internal click. Use `utm_source` to compare channels. Device is an estimate from viewport width at page load.
- For button performance, chart `cta_click` by `dest` and `membership_click` by `tier`. A membership click shows interest. Only the membership platform can confirm payment.

## Optional GA4

1. In [Google Analytics](https://analytics.google.com/), open **Admin**. [Create a property and web stream](https://support.google.com/analytics/answer/9304153?hl=en) for `https://secret3rdthing.co` if you need one.
2. Go to **Admin → Data streams → Web** and select the stream. Turn off [Enhanced measurement](https://support.google.com/analytics/answer/9216061?hl=en) to avoid automatic form, link and page events. Keep user-provided data collection off.
3. Copy the [Measurement ID](https://support.google.com/analytics/answer/9539598?hl=en) beginning with `G-`. Replace the empty line in the same `ANALYTICS` block with `gtagId: 'G-YOURID',` and rebuild. Leave the conversion label empty unless you already have a separate Google Ads conversion configured.
4. Use **Realtime** to check the custom `visit` event. The site requests [denied analytics and ad storage](https://developers.google.com/tag-platform/security/guides/consent), so standard visitor and session reports can be limited. With both keys set, each service receives the six funnel events. Keep their totals separate.
