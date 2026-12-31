#!/usr/bin/env node
// npm run build && npm run preview. Then npm run analytics:verify [-- --base URL --proof FILE].
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { mockAnalyticsConfig } from './analytics_fixture.mjs';

const { values: { base, proof } } = parseArgs({ options: {
  base: { type: 'string', default: 'http://localhost:4321' }, proof: { type: 'string' },
} });
const origin = new URL(base).origin;
const roots = ['.', '../wolf-epstein-3d', process.env.PLAYWRIGHT_FROM].filter(Boolean);
const playwright = roots.map(root => {
  try { return createRequire(path.resolve(root, 'package.json'))('playwright'); } catch {}
}).find(Boolean);
assert(playwright, 'Set PLAYWRIGHT_FROM to a folder containing node_modules/playwright.');
const browser = await playwright.firefox.launch();
const tags = { utm_source: 'tiktok', utm_medium: 'video', utm_campaign: 'winter', utm_content: 'clip_03' };
const campaign = new URLSearchParams(tags);
const secrets = /@|%40|%2540|private-inbox|private-query|forbidden/i;
const realEvents = ['visit', 'play_start', 'meaningful_moment', 'cta_click', 'email_signup', 'membership_click'];
let passed = 0;
function check(message, ok) {
  assert.ok(ok, message);
  console.log('PASS ', message);
  passed++;
}

const sdkMock = `
  window.posthog = {
    calls: [],
    init(key, options) { this.key = key; this.options = options; },
    capture(name, params) { this.calls.push([name, params]); }
  };`;

// Never contact a provider, even on builds with real keys or when a test fails.
async function session({ ph = false, ga = false, width = 1440, blocked = false } = {}) {
  const context = await browser.newContext({ viewport: { width, height: 900 }, serviceWorkers: 'block' });
  const page = await context.newPage();
  const external = [], errors = [], loops = [];
  let debugLoads = 0;
  page.on('pageerror', e => errors.push(e.message));
  await context.route('**/*', async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin === origin) {
      if (url.pathname === '/s3t-debug.js') debugLoads++;
      return route.continue();
    }
    // Existing font CSS is separate from analytics. Stub it before any font download.
    if (url.hostname === 'fonts.googleapis.com') return route.fulfill({ contentType: 'text/css', body: '' });
    if (url.hostname === 'app.loops.so') {
      loops.push(request.postData());
      return route.fulfill({ json: { success: true }, headers: { 'access-control-allow-origin': '*' } });
    }
    external.push(url.href);
    if (blocked) return route.abort();
    if (url.href === 'https://us-assets.i.posthog.com/static/array.js') {
      return route.fulfill({ contentType: 'application/javascript', body: sdkMock });
    }
    if (url.href === 'https://www.googletagmanager.com/gtag/js?id=G-TEST') {
      return route.fulfill({ contentType: 'application/javascript', body: '/* inspect dataLayer below */' });
    }
    return route.abort();
  });
  await mockAnalyticsConfig(context, { ph, ga });
  return { page, external, loops, debugLoads: () => debugLoads, async close() {
    await context.close();
    assert.deepEqual(errors, [], 'No uncaught browser exceptions');
  } };
}

const events = page => page.evaluate(() => window.S3T_ATTRIBUTION.events);
const panel = page => page.locator('#s3t-debug section');
const providerCalls = page => page.evaluate(() => ({
  ph: window.posthog?.calls || [],
  ga: (window.dataLayer || []).map(args => Array.from(args)),
}));

async function blankAndGame() {
  const s = await session({ width: 1550 });
  const { page } = s;
  await page.goto(origin + '/?s3t_debug=0&' + campaign);
  check('Debug off loads no UI or debug module', !s.debugLoads() && !(await page.locator('#s3t-debug').count()));
  await page.locator('a.slate-link[href="/smoove-off/"]').evaluate(link => {
    link.addEventListener('click', event => event.preventDefault(), { once: true });
    link.click();
  });
  const click = (await events(page)).at(-1);
  check('Showcase click names SMOOVE OFF', click.event === 'cta_click' && click.game === 'smoove-off');
  await page.goto(origin + '/smoove-off/?s3t_debug=1', { referer: 'https://video.example/watch?private-query' });
  await page.waitForFunction(() => window.__SMOOVE_DEBUG__?.getState().state === 'title');
  const visit = await events(page);
  check('Title screen records one visit and no play', visit.length === 1 && visit[0].event === 'visit');
  check('Same-tab attribution survives a clean URL', Object.entries(tags).every(([k, v]) => visit[0][k] === v));
  const ui = await panel(page).innerText();
  check('Inspector shows campaign, device, hostname and providers off',
    [...Object.values(tags), 'desktop', 'video.example', 'PostHog: off', 'GA4: off'].every(text => ui.includes(text)));
  const toggle = page.locator('#s3t-debug summary');
  await toggle.click();
  check('Drawer collapses for gameplay', !(await panel(page).isVisible()));
  await page.locator('#btnStartGame').click();
  await page.waitForFunction(() => window.__SMOOVE_DEBUG__.getState().state === 'playing');
  await page.evaluate(() => {
    for (let i = 0; i < 4; i++) window.__SMOOVE_DEBUG__.advanceWave();
  });
  await toggle.click();
  const play = await events(page);
  check('Real shift starts once in rhythm mode and reaches waves 2 through 5',
    play.length === 6 && play[1].event === 'play_start' && play[1].mode === 'rhythm' &&
    play.slice(2).every((e, i) => e.event === 'meaningful_moment' && e.milestone === 'wave' + (i + 2) + ':arrive'));
  check('Every step has the game and canonical path', play.every(e => e.game === 'smoove-off' && e.page_path === '/smoove-off/'));
  check('Live inspector updates while collapsed', (await panel(page).innerText()).includes('wave5:arrive') &&
    await page.locator('#s3t-debug li').count() === play.length);
  if (proof) {
    // The game's own QA hook puts the wave 5 boss in view for a reproducible frame.
    await page.evaluate(() => {
      const game = window.__SMOOVE_DEBUG__;
      game.clearTargets();
      game.spawnSpecificTarget('boss', 'trestle', 'front', 980);
    });
    await page.waitForTimeout(250);
    await page.screenshot({ path: proof });
    console.log('Proof', path.resolve(proof));
  }
  await page.evaluate(() => window.__SMOOVE_DEBUG__.advanceWave());
  check('Finishing wave 5 records shift completion', (await events(page)).at(-1).milestone === 'shift:complete');
  await page.locator('#btnPlayAgain').click();
  await page.waitForFunction(() => window.__SMOOVE_DEBUG__.getState().state === 'playing');
  await page.evaluate(() => window.__SMOOVE_DEBUG__.triggerEndShift(false));
  const replay = await events(page);
  check('Replay and early exit are distinct', replay.at(-2).event === 'play_start' && replay.at(-1).milestone === 'shift:ended');
  check('Blank keys create no trackers or external analytics requests',
    !s.external.length && !s.loops.length && await page.evaluate(() => !window.gtag && !window.posthog && !window.dataLayer));
  await s.close();
}

async function forwarding() {
  const s = await session({ ph: true, ga: true, width: 820 });
  const { page } = s;
  const route = '/play/wolfepstein-3d/';
  await page.goto(origin + route + '?s3t_debug=1&' + campaign + '&email=private-inbox%40example.com#private-query',
    { referer: 'https://video.example/path?private-query' });
  const ui = await panel(page).innerText();
  check('Drawer reports both loaded SDKs', ui.includes('PostHog: on') && ui.includes('GA4: on'));
  await page.locator('#s3t-debug summary').click();
  const config = await page.evaluate(() => {
    const { key, options: o } = window.posthog;
    const sample = o.before_send({
      event: 'visit', $set: { email: 'private-inbox@example.com' },
      properties: { token: key, distinct_id: 'anonymous', $current_url: location.href, $referrer: document.referrer,
        $set_once: { email: 'private-inbox@example.com' }, placement: 'private-inbox@example.com', device: 'tablet' },
    });
    return { key, options: { ...o, before_send: null }, sample, auto: o.before_send({ event: '$autocapture' }) };
  });
  const o = config.options;
  check('PostHog uses memory only, no autocapture, recording, profiles or pageviews',
    config.key === 'phc_test' && o.api_host === 'https://us.i.posthog.com' && o.persistence === 'memory' &&
    o.disable_persistence && o.person_profiles === 'identified_only' && o.autocapture === false &&
    o.capture_pageview === false && o.capture_pageleave === false && o.disable_session_recording && o.ip === false);
  check('PostHog final send filter strips SDK-enriched URLs, person properties and automatic events',
    !secrets.test(JSON.stringify(config.sample)) && config.sample.properties.distinct_id === 'anonymous' &&
    config.sample.properties.device === 'tablet' && config.auto === null);

  await page.evaluate(() => {
    const a = window.S3T_ATTRIBUTION;
    a.track('play_start', { mode: 'advisory_accept' });
    a.track('meaningful_moment', { milestone: 'boss:part3_won', played_s: 42, weight: 'minor' });
  });
  await page.locator('[data-pp-toggle]').click();
  const form = page.locator('[data-pp-form="post_play_bar"]');
  await form.locator('input[type=email]').fill('private-inbox@example.com');
  await form.locator('.pp-submit').click();
  await page.waitForFunction(() => window.S3T_ATTRIBUTION.events.some(e => e.event === 'email_signup'));
  await page.evaluate(() => window.S3T_ATTRIBUTION.trackPatreonClick('post_play_bar', { tier: '10' }));
  const list = await events(page);
  assert.deepEqual(list.map(e => e.event), realEvents);
  const calls = await providerCalls(page);
  const expected = list.map(({ event, t, ...params }) => [event, params]);
  assert.deepEqual(calls.ph, expected);
  assert.deepEqual(calls.ga.filter(([type, name]) => type === 'event' && realEvents.includes(name)).map(c => c.slice(1)), expected);
  check('Both providers receive the same six events once each with all attribution fields',
    list.every(e => e.device === 'tablet' && e.page_path === route && e.referrer_host === 'video.example' &&
      e.game === 'wolfepstein-3d' && Object.entries(tags).every(([k, v]) => e[k] === v)));
  check('Only mocked Loops receives the form email', s.loops.length === 1 &&
    new URLSearchParams(s.loops[0]).get('email') === 'private-inbox@example.com' && !secrets.test(JSON.stringify([list, calls])));
  check('Google denies storage before config and preserves optional conversion label',
    calls.ga[0][0] === 'consent' && calls.ga[0][2].analytics_storage === 'denied' &&
    calls.ga.some(([type, id, p]) => type === 'config' && id === 'G-TEST' && !p.send_page_view && p.page_location === origin + route) &&
    calls.ga.some(([, name]) => name === 'generate_lead') &&
    calls.ga.some(([, name, p]) => name === 'conversion' && p.send_to === 'G-TEST/signup'));
  check('Only the two mocked provider scripts requested', s.external.length === 2);

  await page.goto(origin + '/privacy/?s3t_debug=1&utm_source=private-inbox%40example.com&utm_medium=private-inbox%2540example.com&gclid=forbidden');
  const unsafe = await page.evaluate(() => {
    const a = window.S3T_ATTRIBUTION;
    a.track('forbidden', { game: 'forbidden' });
    a.track('cta_click', { placement: 'x'.repeat(121) + '@example.com', dest: 'private-inbox%40example.com',
      source: ['forbidden'], email: 'forbidden', game: { name: 'forbidden' }, utm_campaign: 'forbidden', device: 'forbidden' });
    a.trackItchClick('private-inbox@example.com');
    a.trackPatreonClick('private-inbox@example.com');
    a.trackEmailSignupSuccess('private-inbox@example.com');
    return [a.events, a.getUtms(), { ...sessionStorage }];
  });
  check('Unsafe props, query tags, stale tags and extra event names rejected across storage, QA and legacy Google events',
    !secrets.test(JSON.stringify([unsafe, await providerCalls(page), await panel(page).innerText()])) &&
    unsafe[0].length === 5 && !unsafe[0][1].placement && Object.keys(unsafe[1]).length === 0);
  await s.close();
}

async function singleProviders() {
  for (const ph of [true, false]) {
    const s = await session({ ph, ga: !ph, width: 390 });
    await s.page.goto(origin + '/privacy/?s3t_debug=1');
    const calls = await providerCalls(s.page);
    const ui = await panel(s.page).innerText();
    check((ph ? 'PostHog' : 'GA4') + ' alone forwards the initial visit on mobile',
      s.external.length === 1 && (ph ? calls.ph[0]?.[0] === 'visit' && !calls.ga.length :
        calls.ga.some(([, name]) => name === 'visit') && !calls.ph.length) && ui.includes('mobile') &&
      ui.includes(ph ? 'GA4: off' : 'PostHog: off'));
    await s.close();
  }
  const s = await session({ ph: true, ga: true, blocked: true });
  await s.page.goto(origin + '/privacy/?s3t_debug=1');
  await s.page.evaluate(() => window.S3T_ATTRIBUTION.track('cta_click'));
  check('Blocked scripts leave the local event stream usable',
    (await panel(s.page).innerText()).includes('PostHog: blocked') && (await events(s.page)).length === 2);
  await s.close();
}

// The home page has two sign-up forms, and each one brings the form script with it.
async function homeSignups() {
  const s = await session();
  await s.page.goto(origin + '/');
  for (const id of ['wf', 'ea']) {
    await s.page.locator(`#${id}-email`).fill('private-inbox@example.com');
    await s.page.locator(`#${id}-email`).press('Enter');
    await s.page.locator(`form:has(#${id}-email) [data-ea-status][data-state=success]`).waitFor();
  }
  await s.page.waitForTimeout(300);
  const groups = s.loops.map(body => new URLSearchParams(body).get('userGroup'));
  const signups = (await events(s.page)).filter(e => e.event === 'email_signup');
  check('Both home page forms send one request and count one sign-up each',
    groups.length === 2 && groups[0] === 'Workfighter Updates' && groups[1] !== groups[0] && signups.length === 2);
  await s.close();
}

try {
  await homeSignups();
  await blankAndGame();
  await forwarding();
  await singleProviders();
  console.log('\n' + passed + ' analytics checks passed');
} finally {
  await browser.close();
}
