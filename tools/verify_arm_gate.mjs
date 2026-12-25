#!/usr/bin/env node
/**
 * tools/verify_arm_gate.mjs — headless-browser proof of the A Reasonable Man instant-play flow:
 * game mounts on load (no email, no click), post-play sign-up, and the canonical play-wrapper guard.
 *
 *   npm run build && npm run preview            (in another terminal)
 *   node tools/verify_arm_gate.mjs --base http://localhost:4321
 *
 * Loops is ALWAYS mocked here: no request ever leaves for app.loops.so. Patreon is stubbed too.
 *
 * Options
 *   --base <url>       Preview server to test. Default http://localhost:4321
 *   --stub-game        Answer the game URLs with a stub page.
 *   --proof <file>     Write a labeled proof sheet (PNG) of the key desktop and mobile states.
 *   --browser <name>   firefox (default) or chromium.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { mockAnalyticsConfig } from './analytics_fixture.mjs';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WRAPPER_PATH = '/play/a-reasonable-man/';
const GAME_PREFIX = '/play/a-reasonable-man/game/';
const GAME_SLUG = 'a-reasonable-man';
const LOOPS_GLOB = '**://app.loops.so/**';
const TEST_EMAIL = 'playtester@example.com';
const UNLOCK_KEY = 's3t_arm_playtester_v1';
const ENTRY_PAGES = ['index.html', 'act2.html', 'drive/dist/index.html'];
const MOBILE = { width: 390, height: 844 };

/* ------------------------------------------------------------------ args */

const args = { base: 'http://localhost:4321', stubGame: false, proof: '', browser: 'firefox' };
{
  const argv = process.argv.slice(2);
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--base') args.base = argv[++i];
    else if (arg === '--stub-game') args.stubGame = true;
    else if (arg === '--proof') args.proof = path.resolve(argv[++i]);
    else if (arg === '--browser') args.browser = argv[++i];
    else {
      console.error(`Unknown option: ${arg}`);
      process.exit(2);
    }
  }
  args.base = String(args.base || '').replace(/\/+$/, '');
}

function loadPlaywright() {
  const roots = [REPO_ROOT, path.resolve(REPO_ROOT, '..', 'wolf-epstein-3d'), process.env.PLAYWRIGHT_FROM].filter(Boolean);
  for (const root of roots) {
    try {
      return createRequire(path.join(root, 'package.json'))('playwright');
    } catch {
      /* try the next place */
    }
  }
  console.error(`Playwright not found. Looked in: ${roots.join(', ')}`);
  process.exit(2);
}

/* --------------------------------------------------------------- harness */

const results = [];
function check(group, name, ok, detail = '') {
  results.push({ group, name, ok: Boolean(ok), detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  [${group}] ${name}${detail ? `  (${detail})` : ''}`);
}

const SEL = {
  gate: '[data-arm-gate]',
  sealed: '[data-arm-sealed]',
  game: 'iframe[data-arm-game]',
  fullscreen: '[data-arm-fullscreen]',
  notes: '[data-arm-notes]',
  pp: '[data-pp]',
  ppToggle: '[data-pp-toggle]',
  ppDialog: '.pp-dialog',
  toolbarAlerts: '[data-pp-open="toolbar"]',
};

const STUB_GAME = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>ARM stub build</title>
<style>html,body{margin:0;height:100%;background:#0b1420;color:#e6cc91;font:600 22px monospace;display:grid;place-items:center}</style>
</head><body><div id="intro-overlay">STUB ARM BUILD</div><div id="app"></div></body></html>`;

async function openSession(browser, { viewport = { width: 1280, height: 900 } } = {}) {
  const context = await browser.newContext({ viewport });
  await mockAnalyticsConfig(context);
  const origin = new URL(args.base).origin;
  const session = {
    context,
    loops: () => ({ status: 500, json: { success: false, message: 'unexpected call' } }),
    loopsCalls: [],
    gameRequests: [],
    externalGameRequests: [],
    wrapperErrors: [],
    gameErrors: [],
    badResponses: [],
  };

  await context.route(LOOPS_GLOB, async (route) => {
    const request = route.request();
    session.loopsCalls.push({ url: request.url(), method: request.method(), body: request.postData() || '' });
    const reply = session.loops(request);
    return route.fulfill({
      status: reply.status,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify(reply.json),
    });
  });
  await context.route(
    (url) => url.hostname.endsWith('patreon.com'),
    (route) => route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>Patreon stub</title>' })
  );
  if (args.stubGame) {
    await context.route(`**${GAME_PREFIX}**`, (route) =>
      route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: STUB_GAME })
    );
  }
  await context.addInitScript(() => {
    window.__S3T_PP_MIN_MAJOR_MS = 0;
  });

  const page = await context.newPage();
  session.page = page;

  page.on('request', (request) => {
    const url = new URL(request.url());
    if (url.pathname.startsWith(GAME_PREFIX)) session.gameRequests.push(request.url());
    let frameUrl = '';
    try { frameUrl = request.frame()?.url() || ''; } catch { /* a navigation with no frame yet */ }
    if (frameUrl.includes(GAME_PREFIX) && url.origin !== origin && !/^(data|blob):/i.test(request.url())) {
      session.externalGameRequests.push(request.url());
    }
  });
  page.on('response', (response) => {
    const url = new URL(response.url());
    if (response.status() >= 400 && url.origin === origin) session.badResponses.push(`${response.status()} ${url.pathname}`);
  });
  page.on('console', (message) => {
    if (message.type() !== 'error') return;
    const where = message.location()?.url || '';
    (where.includes(GAME_PREFIX) ? session.gameErrors : session.wrapperErrors).push(message.text());
  });
  page.on('pageerror', (error) => {
    const inGame = String(error.stack || '').includes(GAME_PREFIX);
    (inGame ? session.gameErrors : session.wrapperErrors).push(`pageerror: ${error.message}`);
  });

  return session;
}

const iframeCount = (page) => page.evaluate(() => document.querySelectorAll('iframe').length);
const stored = (page, key) => page.evaluate((k) => window.localStorage.getItem(k), key);
const storedRecord = async (page, key) => JSON.parse((await stored(page, key)) || 'null');
const funnel = (page) => page.evaluate(() => window.S3T_ATTRIBUTION.events.slice());
const ppState = (page) => page.locator(SEL.pp).getAttribute('data-state');
const dialogOpen = (page) => page.evaluate((sel) => document.querySelector(sel)?.open === true, SEL.ppDialog);
const overflowPx = (page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
const s3tKeys = (page) =>
  page.evaluate(() =>
    [...Object.keys(window.localStorage), ...Object.keys(window.sessionStorage)].filter((k) => k.startsWith('s3t_'))
  );

async function until(page, fn, arg, timeout = 8000) {
  return page.waitForFunction(fn, arg, { timeout }).then(() => true, () => false);
}
const waitState = (page, state, timeout) =>
  until(page, (s) => document.querySelector('[data-pp]').dataset.state === s, state, timeout);
const waitDialog = (page, open, timeout) =>
  until(page, ([sel, o]) => document.querySelector(sel).open === o, [SEL.ppDialog, open], timeout);

async function waitForGame(page) {
  const frame = page.locator(SEL.game);
  await frame.waitFor({ state: 'attached', timeout: 10000 });
  const handle = await frame.elementHandle();
  const content = await handle.contentFrame();
  await content.waitForURL(`**${GAME_PREFIX}**`, { timeout: 60000 });
  await content.waitForLoadState('load', { timeout: 60000 });
  if (!args.stubGame) {
    await content.locator('#intro-overlay, #app').first().waitFor({ state: 'visible', timeout: 30000 }).catch(() => {});
    await page.waitForTimeout(2000);
  }
  return content;
}

const moments = (events, milestone) => events.filter((e) => e.event === 'meaningful_moment' && e.milestone === milestone);

async function goToAct(frame, href) {
  await frame.evaluate((h) => { setTimeout(() => { window.location.href = h; }, 0); }, `${GAME_PREFIX}${href}`);
  await frame.waitForURL(`**${GAME_PREFIX}${href}`, { timeout: 60000 });
}

/* ------------------------------------------------------------ live suite */

async function liveSuite(browser, config, shots) {
  const G = 'live';
  const s = await openSession(browser);
  const { page, context } = s;
  const wrapperUrl = `${args.base}${WRAPPER_PATH}`;
  const dialog = page.locator(SEL.ppDialog);

  /* 1 · fresh visit plays immediately */
  await page.goto(wrapperUrl, { waitUntil: 'load' });
  const frame = await waitForGame(page);
  check(G, 'fresh: the game mounts on load with no click', (await iframeCount(page)) === 1 &&
    (await page.locator(SEL.game).getAttribute('src')) === config.gameSrc);
  check(G, 'fresh: no email wall or email input in the game frame',
    (await page.locator('.stage-frame input, .stage-frame [data-arm-sealed]').count()) === 0);
  const flag = await storedRecord(page, UNLOCK_KEY);
  check(G, `fresh: guard flag ${UNLOCK_KEY} saved with via "instant"`, flag?.v === 1 && flag.via === 'instant', JSON.stringify(flag));
  let events = await funnel(page);
  check(G, 'funnel: visit and play_start (instant) recorded',
    events.some((e) => e.event === 'visit' && e.game === GAME_SLUG) && events.some((e) => e.event === 'play_start' && e.mode === 'instant'));
  check(G, 'fresh: zero Loops requests', s.loopsCalls.length === 0, `calls=${s.loopsCalls.length}`);
  check(G, 'fresh: backdrop removed once the game loaded', (await page.locator('[data-arm-backdrop]').count()) === 0);
  if (!args.stubGame) {
    check(G, 'real build: #intro-overlay and #app rendered',
      await frame.evaluate(() => Boolean(document.querySelector('#intro-overlay') && document.querySelector('#app'))));
    check(G, 'real build: zero console errors and zero page errors', s.wrapperErrors.length === 0 && s.gameErrors.length === 0,
      [...s.wrapperErrors, ...s.gameErrors].slice(0, 3).join(' | '));
    check(G, 'real build: zero failed responses (0 404s)', s.badResponses.length === 0, s.badResponses.slice(0, 5).join(', '));
  }
  shots.push({ label: '1 · DESKTOP · fresh visit: Act 1 running, no email, no click', png: await page.screenshot() });

  await page.locator(SEL.fullscreen).click();
  const wentFullscreen = await until(page, () => document.fullscreenElement?.matches('[data-arm-frame]') === true, null, 5000);
  check(G, 'fullscreen: button puts the game frame in fullscreen', wentFullscreen);
  if (wentFullscreen) {
    await page.evaluate(() => document.exitFullscreen());
    await until(page, () => !document.fullscreenElement, null, 5000);
  }

  /* 2 · act milestones */
  check(G, 'bar starts collapsed', (await ppState(page)) === 'collapsed');
  await frame.evaluate(() => window.localStorage.setItem('arm.act1.handoff', JSON.stringify({ verify: true })));
  check(G, 'act1 handoff: expands the docked bar', await waitState(page, 'expanded', 6000));
  check(G, 'act1 handoff: act1:complete is minor and no dialog opens',
    moments(await funnel(page), 'act1:complete')[0]?.weight === 'minor' && !(await dialogOpen(page)));
  await page.locator(SEL.ppToggle).click();
  await waitState(page, 'collapsed', 3000);
  await frame.evaluate(() => window.localStorage.setItem('arm.act2.result', JSON.stringify({ verify: true })));
  check(G, 'act2 result: act2:complete (minor) expands the bar',
    (await waitState(page, 'expanded', 6000)) && moments(await funnel(page), 'act2:complete')[0]?.weight === 'minor');
  await page.waitForTimeout(400);
  shots.push({ label: '2 · DESKTOP · act filed: docked bar expands under the game', png: await page.screenshot({ fullPage: true }) });

  await goToAct(frame, 'act2.html');
  check(G, 'act2.html: opens the sign-up dialog', await waitDialog(page, true, 20000));
  check(G, 'act2.html: act2:arrive recorded as major', moments(await funnel(page), 'act2:arrive')[0]?.weight === 'major');
  shots.push({ label: '3 · DESKTOP · arrival in Act 2: sign-up dialog', png: await page.screenshot() });
  await page.keyboard.press('Escape');
  check(G, 'Esc closes the dialog and focus returns to the game',
    (await waitDialog(page, false, 3000)) &&
      (await until(page, () => document.activeElement?.matches('iframe[data-arm-game]'), null, 2000)));

  /* lift the 7-day cooldown, so only the once-per-session cap is left */
  await page.evaluate(() => window.localStorage.removeItem('s3t_pp_dismissed_v1'));
  await page.locator(SEL.ppToggle).click();
  await waitState(page, 'collapsed', 3000);
  await goToAct(frame, 'drive/dist/index.html');
  check(G, 'Act 3: act3:arrive expands the bar', await waitState(page, 'expanded', 30000));
  await page.waitForTimeout(2500);
  check(G, 'Act 3: no second dialog this session', !(await dialogOpen(page)) && moments(await funnel(page), 'act3:arrive')[0]?.weight === 'major');
  if (!args.stubGame) {
    check(G, 'game iframe: zero requests to any external site across all acts', s.externalGameRequests.length === 0,
      s.externalGameRequests.slice(0, 5).join(', '));
  }

  /* 4 · toolbar dialog, sign-up, Studio Pass */
  await page.locator(SEL.toolbarAlerts).click();
  check(G, 'toolbar: "Get Build Alerts & OST Samples" opens the dialog', await waitDialog(page, true, 3000));
  const email = dialog.locator('input[type="email"]');
  const send = dialog.locator('.pp-submit');
  const status = dialog.locator('[data-pp-status]');
  await send.click();
  check(G, 'dialog: empty email rejected', /enter your email/i.test(await status.innerText()));
  await email.fill('not-an-email');
  await send.click();
  check(G, 'dialog: invalid email rejected without a Loops call',
    /does not look like an email/i.test(await status.innerText()) && s.loopsCalls.length === 0);

  s.loops = () => ({ status: 200, json: { success: true } });
  await email.fill(TEST_EMAIL);
  await send.click();
  check(G, 'sign-up: bar moves to data-state="done"', await waitState(page, 'done', 8000));
  const call = s.loopsCalls[0];
  const params = new URLSearchParams(call?.body || '');
  check(G, 'sign-up: one POST to the configured Loops endpoint (mocked)',
    s.loopsCalls.length === 1 && call?.method === 'POST' && call.url === config.endpoint);
  check(G, 'sign-up: email + userGroup "A Reasonable Man Updates"',
    params.get('email') === TEST_EMAIL && params.get('userGroup') === 'A Reasonable Man Updates', `userGroup=${params.get('userGroup')}`);
  check(G, 'sign-up: source is secret3rdthing.co|arm-post-play', params.get('source') === 'secret3rdthing.co|arm-post-play', params.get('source') || '');
  shots.push({ label: '4 · DESKTOP · signed up (mocked Loops) with Studio Pass tiers', png: await page.screenshot() });
  const tier25 = dialog.locator('[data-pp-tier="25"]');
  if ((await tier25.count()) > 0) {
    const [popup] = await Promise.all([context.waitForEvent('page'), tier25.click()]);
    await popup.close();
    events = await funnel(page);
    const member = events.find((e) => e.event === 'membership_click');
    check(G, 'Studio Pass: membership_click recorded with its tier', member?.tier === '25' && member.game === GAME_SLUG, JSON.stringify(member));
  } else {
    events = await funnel(page);
    check(G, 'Studio Pass: hidden while patreonUrl is blank', (await dialog.locator('[data-pp-tier]').count()) === 0);
  }
  check(G, 'funnel: email_signup recorded and no "@" anywhere in the events',
    events.some((e) => e.event === 'email_signup') && !JSON.stringify(events).includes('@'));
  check(G, 'funnel: wrapper context stays intact from the visit through all acts and signup',
    events.every(e => e.page_path === WRAPPER_PATH && e.device === 'desktop' &&
      e.referrer_host === 'direct' && e.game === GAME_SLUG) &&
      events.filter(e => e.event === 'play_start').length === 1);
  check(G, 'funnel: no debug drawer on the normal play page', (await page.locator('#s3t-debug').count()) === 0);
  check(G, 'wrapper page: zero console errors and zero page errors', s.wrapperErrors.length === 0, s.wrapperErrors.slice(0, 3).join(' | '));
  await context.close();

  /* visitors from the email-gate days: not nagged, record not overwritten */
  const l = await openSession(browser);
  const legacy = JSON.stringify({ v: 1, at: '2026-12-13T00:00:00.000Z' });
  await l.page.goto(`${args.base}/privacy/`, { waitUntil: 'load' });
  await l.page.evaluate(([k, v]) => window.localStorage.setItem(k, v), [UNLOCK_KEY, legacy]);
  await l.page.goto(wrapperUrl, { waitUntil: 'load' });
  await waitForGame(l.page);
  check(G, 'earlier sign-up: guard record left exactly as it was', (await stored(l.page, UNLOCK_KEY)) === legacy);
  check(G, 'earlier sign-up: treated as signed up, play_start "returning"',
    (await l.page.locator(SEL.pp).getAttribute('data-signed')) === 'true' &&
      (await funnel(l.page)).some((e) => e.event === 'play_start' && e.mode === 'returning'));
  await l.context.close();

  /* 3 · raw entry pages: served, and a direct visit without the flag bounces */
  for (const rel of ENTRY_PAGES) {
    const d = await openSession(browser);
    const response = await d.context.request.get(`${args.base}${GAME_PREFIX}${rel}`);
    check(G, `raw ${rel}: HTTP 200`, response.status() === 200, String(response.status()));
    if (!args.stubGame) {
      await d.page.goto(`${args.base}${GAME_PREFIX}${rel}`, { waitUntil: 'commit' }).catch(() => {});
      const bounced = await d.page.waitForURL(`**${WRAPPER_PATH}`, { timeout: 15000 }).then(() => true, () => false);
      check(G, `direct link to raw ${rel}: bounced to the play page`, bounced, d.page.url());
    }
    await d.context.close();
  }

  /* site wiring */
  const w = await openSession(browser);
  await w.page.goto(`${args.base}/`, { waitUntil: 'load' });
  const homeLinks = await w.page.locator(`a[href="${WRAPPER_PATH}"]`).count();
  check(G, 'wiring: home page links to the play page', homeLinks >= 1, `links=${homeLinks}`);
  await w.page.goto(`${args.base}/games/a-reasonable-man/`, { waitUntil: 'load' });
  check(G, 'wiring: game page links to the play page', (await w.page.locator(`a[href="${WRAPPER_PATH}"]`).count()) >= 1);
  check(G, 'wiring: neither page loaded any ARM game file', w.gameRequests.length === 0, `game requests=${w.gameRequests.length}`);
  await w.context.close();

  /* 5 · phone width */
  const m = await openSession(browser, { viewport: MOBILE });
  await m.page.goto(wrapperUrl, { waitUntil: 'load' });
  await waitForGame(m.page);
  check(G, '390×844: instant play is attributed to mobile',
    (await funnel(m.page)).some(e => e.event === 'play_start' && e.device === 'mobile' && e.game === GAME_SLUG));
  check(G, '390×844: playing with no sideways scroll', (await overflowPx(m.page)) <= 0, `overflow=${await overflowPx(m.page)}px`);
  shots.push({ label: '5 · MOBILE 390 · instant play', png: await m.page.screenshot(), mobile: true });
  await m.page.locator(SEL.ppToggle).click();
  await m.page.waitForTimeout(500);
  check(G, '390×844: bar open has no sideways scroll', (await overflowPx(m.page)) <= 0, `overflow=${await overflowPx(m.page)}px`);
  shots.push({ label: '6 · MOBILE 390 · bar expanded', png: await m.page.screenshot({ fullPage: true }), mobile: true });
  await m.page.locator(SEL.toolbarAlerts).click();
  await waitDialog(m.page, true, 3000);
  check(G, '390×844: dialog fits the screen', await m.page.evaluate((sel) => {
    const box = document.querySelector(sel).getBoundingClientRect();
    return box.left >= 0 && box.right <= window.innerWidth && box.height <= window.innerHeight;
  }, SEL.ppDialog));
  shots.push({ label: '7 · MOBILE 390 · build-alert dialog', png: await m.page.screenshot(), mobile: true });
  await m.context.close();
}

/* ---------------------------------------------------------- sealed suite */

async function sealedSuite(browser, config, shots) {
  const G = 'sealed';
  const s = await openSession(browser);
  const { page } = s;
  const wrapperUrl = `${args.base}${WRAPPER_PATH}`;

  await page.goto(wrapperUrl, { waitUntil: 'load' });
  await page.waitForTimeout(2000);
  check(G, 'pre-launch: "Opening Soon" card', /opening soon/i.test(await page.locator(SEL.sealed).innerText()));
  check(G, 'pre-launch: page is noindex', (await page.locator('meta[name="robots"][content*="noindex"]').count()) === 1);
  check(G, 'pre-launch: zero iframes, no game request', (await iframeCount(page)) === 0 && s.gameRequests.length === 0);
  check(G, 'pre-launch: no s3t_* storage writes', (await s3tKeys(page)).length === 0, (await s3tKeys(page)).join(','));
  check(G, 'pre-launch: build-alert bar is expanded and no dialog opens', (await ppState(page)) === 'expanded' && !(await dialogOpen(page)));
  shots.push({ label: 'S1 · SEALED PRE-LAUNCH BUILD — build alerts only, no game loaded', png: await page.screenshot({ fullPage: true }) });

  const form = page.locator(`${SEL.pp} [data-pp-form="post_play_bar"]`);
  await form.locator('input[type="email"]').fill('not-an-email');
  await form.locator('.pp-submit').click();
  check(G, 'pre-launch: invalid email rejected, nothing sent',
    /does not look like an email/i.test(await form.locator('[data-pp-status]').innerText()) && s.loopsCalls.length === 0);

  s.loops = () => ({ status: 200, json: { success: true } });
  await form.locator('input[type="email"]').fill(TEST_EMAIL);
  await form.locator('.pp-submit').click();
  await waitState(page, 'done', 8000);
  const body = new URLSearchParams(s.loopsCalls[0]?.body || '');
  check(G, 'pre-launch: sign-up reaches (mocked) Loops as arm-prelaunch',
    body.get('userGroup') === config.userGroup && body.get('source') === 'secret3rdthing.co|arm-prelaunch', body.get('source') || '');
  check(G, 'pre-launch: signing up never mounts a game iframe', (await iframeCount(page)) === 0 && s.gameRequests.length === 0);
  check(G, 'pre-launch: zero console errors and zero page errors', s.wrapperErrors.length === 0, s.wrapperErrors.slice(0, 3).join(' | '));
  await s.context.close();
}

/* ----------------------------------------------------------- proof sheet */

async function writeProofSheet(browser, shots, meta) {
  const passed = results.filter((r) => r.ok).length;
  const failed = results.length - passed;
  const esc = (text) => String(text).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const panels = shots
    .map((shot) => `<figure class="${shot.mobile ? 'mobile' : ''}"><img src="data:image/png;base64,${shot.png.toString('base64')}"><figcaption>${esc(shot.label)}</figcaption></figure>`)
    .join('');
  const rows = results
    .map((r) => `<li class="${r.ok ? 'ok' : 'bad'}"><b>${r.ok ? 'PASS' : 'FAIL'}</b> <i>${esc(r.group)}</i> ${esc(r.name)}</li>`)
    .join('');
  const html = `<!doctype html><html><head><meta charset="utf-8"><style>
    body{margin:0;padding:28px;background:#0D0D0D;color:#F2F0E8;font:14px/1.45 system-ui,Segoe UI,sans-serif;width:1544px}
    h1{margin:0 0 4px;font-size:26px;letter-spacing:-.01em}
    .meta{color:#9E9B90;margin:0 0 18px;font-size:13px}
    .verdict{display:inline-block;padding:4px 10px;margin-left:10px;border-radius:2px;font-size:13px;font-weight:700;color:#0D0D0D;background:${failed ? '#E56B5B' : '#A6D49F'}}
    .grid{display:grid;grid-template-columns:1fr 1fr;gap:16px;align-items:start}
    figure{margin:0;border:1px solid #4A4842;background:#161615}
    img{display:block;width:100%}
    figure.mobile img{width:auto;max-width:100%;max-height:900px;margin:0 auto}
    figcaption{padding:9px 12px;border-top:1px solid #4A4842;font-weight:700;font-size:13px;color:#F4D31A}
    ul{margin:18px 0 0;padding:0;list-style:none;columns:2;column-gap:28px;font-size:12px}
    li{break-inside:avoid;padding:2px 0;color:#9E9B90}
    li b{display:inline-block;width:36px}
    li i{color:#6f6c63;font-style:normal;margin-right:4px}
    li.ok b{color:#A6D49F} li.bad{color:#F2F0E8} li.bad b{color:#E56B5B}
  </style></head><body>
    <h1>A Reasonable Man — instant play, sign up after<span class="verdict">${passed} / ${results.length} checks passed</span></h1>
    <p class="meta">${esc(meta)}</p>
    <div class="grid">${panels}</div>
    <ul>${rows}</ul>
  </body></html>`;

  const context = await browser.newContext({ viewport: { width: 1600, height: 1000 } });
  const page = await context.newPage();
  await page.setContent(html, { waitUntil: 'load' });
  fs.mkdirSync(path.dirname(args.proof), { recursive: true });
  await page.locator('body').screenshot({ path: args.proof });
  await context.close();
}

/* ------------------------------------------------------------------ main */

const playwright = loadPlaywright();
const browserType = playwright[args.browser];
if (!browserType) {
  console.error(`Unknown browser: ${args.browser}`);
  process.exit(2);
}

const browser = await browserType.launch({ headless: true });
const shots = [];
let mode = 'unknown';
let gameNote = '';
try {
  /* read the page's own config off the page under test */
  const probe = await openSession(browser);
  await probe.page.goto(`${args.base}${WRAPPER_PATH}`, { waitUntil: 'load' });
  const config = await probe.page.evaluate(([gateSel, ppSel]) => {
    const gate = document.querySelector(gateSel).dataset;
    const pp = document.querySelector(ppSel).dataset;
    return { live: gate.live === 'true', gameSrc: gate.gameSrc, endpoint: pp.endpoint, userGroup: pp.userGroup };
  }, [SEL.gate, SEL.pp]);
  await probe.context.close();
  mode = config.live ? 'live' : 'sealed';
  gameNote = !config.live ? 'never loaded (sealed build)' : args.stubGame ? 'stubbed' : 'real synced build';
  console.log(`Testing ${args.base}${WRAPPER_PATH} — ${mode} build, ${args.browser} ${browser.version()}, game ${gameNote}, Loops mocked\n`);

  if (config.live) await liveSuite(browser, config, shots);
  else await sealedSuite(browser, config, shots);
} catch (error) {
  check(mode, 'suite ran to the end', false, error.message.split('\n')[0]);
}

try {
  if (args.proof && shots.length) {
    const stamp = new Date().toISOString().replace('T', ' ').slice(0, 16);
    await writeProofSheet(
      browser,
      shots,
      `${stamp} UTC · ${args.base}${WRAPPER_PATH} · ${mode} build · headless ${args.browser} ${browser.version()} · game ${gameNote} · Loops mocked (no real sign-ups sent)`
    );
    console.log(`\nProof sheet: ${args.proof}`);
  }
} finally {
  await browser.close();
}

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length} / ${results.length} checks passed${failed.length ? ` — ${failed.length} FAILED` : ''}`);
process.exitCode = failed.length ? 1 : 0;
