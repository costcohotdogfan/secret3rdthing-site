#!/usr/bin/env node
/**
 * tools/verify_we3d_gate.mjs — headless-browser proof of the Wolfepstein 3D play-first flow:
 * content advisory (no email), game mount, post-play sign-up, and the canonical play-wrapper guard.
 *
 *   npm run build && npm run preview            (in another terminal)
 *   node tools/verify_we3d_gate.mjs --base http://localhost:4321
 *
 * Loops is ALWAYS mocked here: no request ever leaves for app.loops.so, so no test address
 * lands on the real list. Patreon is stubbed too. The page under test decides the mode: a build
 * with WE3D_PLAYABLE_LIVE = true runs the live suite, a sealed build runs the pre-launch suite.
 *
 * Options
 *   --base <url>       Preview server to test. Default http://localhost:4321
 *   --stub-game        Answer the game URL with a stub page (use when the build is not synced).
 *   --proof <file>     Write a labeled proof sheet (PNG) of the key desktop and mobile states.
 *   --browser <name>   firefox (default) or chromium.
 *
 * Playwright is not a dependency of this site. It is loaded from this repo if present,
 * else from ../wolf-epstein-3d, else from $PLAYWRIGHT_FROM (a folder with node_modules/playwright).
 * Exit code 0 only if every check passes.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { mockAnalyticsConfig } from './analytics_fixture.mjs';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WRAPPER_PATH = '/play/wolfepstein-3d/';
const GAME_PREFIX = '/play/wolfepstein-3d/game/';
const GAME_SLUG = 'wolfepstein-3d';
const LOOPS_GLOB = '**://app.loops.so/**';
const TEST_EMAIL = 'playtester@example.com';
const EXPECTED_VIDEOS = 42;
const ADVISORY_KEY = 's3t_we3d_advisory_v1';
const UNLOCK_KEY = 's3t_we3d_playtester_v1';
const SAVE_KEY = 'wolfepstein.save.3d';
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
  gate: '[data-we3d-gate]',
  advisory: '[data-we3d-advisory]',
  accept: '[data-we3d-accept]',
  sealed: '[data-we3d-sealed]',
  game: 'iframe[data-we3d-game]',
  actions: '[data-we3d-actions]',
  fullscreen: '[data-we3d-fullscreen]',
  notes: '[data-we3d-notes]',
  showAdvisory: '[data-we3d-show-advisory]',
  advisoryDialog: '[data-we3d-advisory-dialog]',
  pp: '[data-pp]',
  ppToggle: '[data-pp-toggle]',
  ppPanel: '[data-pp-panel]',
  ppDialog: '.pp-dialog',
  toolbarAlerts: '[data-pp-open="toolbar"]',
};

const STUB_GAME = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>WE3D stub build</title>
<style>html,body{margin:0;height:100%;background:#0b1420;color:#e6cc91;font:600 22px monospace;display:grid;place-items:center}</style>
</head><body><div id="game">STUB GAME BUILD</div></body></html>`;

/**
 * A fresh browser context (= fresh storage) with Loops mocked.
 * `session.loops` is swapped per step: a function(request) -> { status, json }.
 */
async function openSession(browser, { viewport = { width: 1280, height: 900 }, minMajorZero = true, hasTouch = false } = {}) {
  const context = await browser.newContext({ viewport, hasTouch });
  await mockAnalyticsConfig(context);
  const origin = new URL(args.base).origin;
  const session = {
    context,
    loops: () => ({ status: 500, json: { success: false, message: 'unexpected call' } }),
    loopsCalls: [],
    gameRequests: [],
    wrapperErrors: [],
    gameErrors: [],
    badResponses: [],
  };

  await context.route(LOOPS_GLOB, async (route) => {
    const request = route.request();
    session.loopsCalls.push({
      url: request.url(),
      method: request.method(),
      contentType: request.headers()['content-type'] || '',
      body: request.postData() || '',
    });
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
  if (minMajorZero) {
    await context.addInitScript(() => {
      window.__S3T_PP_MIN_MAJOR_MS = 0;
    });
  }

  const page = await context.newPage();
  session.page = page;

  page.on('request', (request) => {
    if (new URL(request.url()).pathname.startsWith(GAME_PREFIX)) session.gameRequests.push(request.url());
  });
  page.on('response', (response) => {
    const url = new URL(response.url());
    if (response.status() >= 400 && url.origin === origin) {
      session.badResponses.push(`${response.status()} ${url.pathname}`);
    }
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
  await content.waitForLoadState('load', { timeout: 90000 });
  if (!args.stubGame) {
    /* the real build: give the title screen a moment to draw */
    await content.locator('#game').waitFor({ state: 'attached', timeout: 30000 }).catch(() => {});
    await page.waitForTimeout(5000);
  }
  return content;
}

const emit = (frame, name) =>
  frame.evaluate((n) => window.dispatchEvent(new CustomEvent(n, { detail: { id: 'verify' } })), name);

const moments = (events, milestone) => events.filter((e) => e.event === 'meaningful_moment' && e.milestone === milestone);

/* ------------------------------------------------------------ live suite */

async function liveSuite(browser, config, shots) {
  const G = 'live';
  const endCard = (frame) => frame.evaluate((game) => window.parent.postMessage(
    { type: 's3t:milestone', game, milestone: 'level1:complete' }, window.location.origin), GAME_SLUG);
  if (!args.stubGame) {
    const frontend = fs.readFileSync(path.join(REPO_ROOT, 'public', GAME_PREFIX, 'port3d/frontend.js'), 'utf8');
    check(G, 'synced end card invites players to sign up', frontend.includes("endHead: 'END OF LEVEL 1'") &&
      frontend.includes('WANT MORE LEVELS, MORE GAMES, AND UPDATES? SIGN UP FOR OUR EMAIL — WE PROMISE NOT TO SPAM YOU.'));
    check(G, 'synced end card posts completion to the same origin',
      frontend.includes("name === 'end'") && frontend.includes("window.parent.postMessage({ type: 's3t:milestone', game: 'wolfepstein-3d', milestone: 'level1:complete' }, window.location.origin)"));
  }
  const s = await openSession(browser);
  const { page, context } = s;
  const wrapperUrl = `${args.base}${WRAPPER_PATH}`;
  const dialog = page.locator(SEL.ppDialog);

  /* 1 · fresh visit: advisory only */
  await page.goto(wrapperUrl, { waitUntil: 'load' });
  await page.waitForTimeout(1200);
  check(G, 'fresh: Content & Satire Advisory is shown', await page.locator(SEL.advisory).isVisible());
  const cardText = await page.locator(SEL.advisory).innerText();
  check(G, 'fresh: card carries the MATURE · SHOCK SATIRE badge', /mature · shock satire/i.test(cardText));
  check(G, 'fresh: no email input anywhere in the game frame',
    (await page.locator('.stage-frame input[type="email"], .stage-frame input[name="email"]').count()) === 0);
  check(G, 'fresh: zero iframes and zero game requests', (await iframeCount(page)) === 0 && s.gameRequests.length === 0,
    `iframes=${await iframeCount(page)} requests=${s.gameRequests.length}`);
  check(G, 'fresh: no advisory or guard flag yet',
    (await stored(page, ADVISORY_KEY)) === null && (await stored(page, UNLOCK_KEY)) === null);
  shots.push({ label: '1 · DESKTOP · first visit: content advisory, no email, 0 iframes', png: await page.screenshot() });

  /* 2 · one click plays */
  const acceptText = (await page.locator(SEL.accept).innerText()).trim();
  check(G, 'play button reads "Play Level 1 Free — Zero Email Required"', acceptText === 'Play Level 1 Free — Zero Email Required', acceptText);
  await page.locator(SEL.accept).click();
  const game = await waitForGame(page);
  check(G, 'play: exactly one game iframe, pointing at the configured build',
    (await iframeCount(page)) === 1 && (await page.locator(SEL.game).getAttribute('src')) === config.gameSrc);
  check(G, 'play: advisory card is gone', (await page.locator(SEL.advisory).count()) === 0);
  const advisory = await storedRecord(page, ADVISORY_KEY);
  const flag = await storedRecord(page, UNLOCK_KEY);
  check(G, `play: ${ADVISORY_KEY} saved`, advisory?.v === 1);
  check(G, `play: guard flag ${UNLOCK_KEY} saved with via "advisory"`, flag?.v === 1 && flag.via === 'advisory', JSON.stringify(flag));
  let events = await funnel(page);
  check(G, 'funnel: visit and play_start (advisory_accept) recorded',
    events.some((e) => e.event === 'visit' && e.game === GAME_SLUG) &&
      events.some((e) => e.event === 'play_start' && e.mode === 'advisory_accept'));
  check(G, 'funnel: desktop visit and one play_start carry the wrapper route and referral',
    events.every(e => e.page_path === WRAPPER_PATH && e.device === 'desktop' && e.referrer_host === 'direct') &&
      events.filter(e => e.event === 'play_start').length === 1);
  check(G, 'funnel: no debug drawer on the normal play page', (await page.locator('#s3t-debug').count()) === 0);
  check(G, 'play: zero Loops requests', s.loopsCalls.length === 0, `calls=${s.loopsCalls.length}`);
  check(G, 'play: toolbar offers Fullscreen, More Levels & Updates, Notes and Show advisory',
    (await page.locator(SEL.fullscreen).isVisible()) && (await page.locator(SEL.toolbarAlerts).isVisible()) &&
      (await page.locator(SEL.notes).isVisible()) && (await page.locator(SEL.showAdvisory).isVisible()));

  if (!args.stubGame) {
    const webgl = await game.evaluate(() => Boolean(document.querySelector('#game')?.getContext('webgl2'))).catch(() => false);
    check(G, 'real build: WebGL2 canvas alive', webgl);
    await game.waitForFunction(() => window.WE_VIDEOS && window.WE_VIDEOS.slots, null, { timeout: 30000 }).catch(() => {});
    const videos = await game.evaluate(() => {
      const manifest = window.WE_VIDEOS || { slots: {} };
      const base = (window.WE_ASSET_BASE || '') + (manifest.base || 'assets/video/');
      return Object.values(manifest.slots).flat().map((e) => new URL(e.url || base + e.file, window.location.href).href);
    });
    check(G, `real build: WE_VIDEOS lists ${EXPECTED_VIDEOS} videos`, videos.length === EXPECTED_VIDEOS, `found=${videos.length}`);
    const broken = [];
    for (const url of videos) {
      const res = await context.request.get(url, { headers: { Range: 'bytes=0-63' } });
      if (res.status() !== 200 && res.status() !== 206) broken.push(`${res.status()} ${new URL(url).pathname}`);
    }
    check(G, 'real build: every listed .mp4 answers 200 or 206', videos.length > 0 && broken.length === 0,
      broken.length ? broken.slice(0, 4).join(', ') : `${videos.length}/${videos.length}`);
    check(G, 'real build: zero console errors and zero page errors', s.wrapperErrors.length === 0 && s.gameErrors.length === 0,
      [...s.wrapperErrors, ...s.gameErrors].slice(0, 3).join(' | '));
    check(G, 'real build: zero failed responses (0 404s)', s.badResponses.length === 0, s.badResponses.slice(0, 5).join(', '));
  }
  shots.push({ label: '2 · DESKTOP · playing after one click, sign-up bar docked and collapsed', png: await page.screenshot() });

  await page.locator(SEL.fullscreen).click();
  const wentFullscreen = await until(page, () => document.fullscreenElement?.matches('[data-we3d-frame]') === true, null, 5000);
  check(G, 'fullscreen: button puts the game frame in fullscreen', wentFullscreen);
  if (wentFullscreen) {
    await page.evaluate(() => document.exitFullscreen());
    await until(page, () => !document.fullscreenElement, null, 5000);
  }

  /* 3 · returning visitor boots straight in */
  await page.reload({ waitUntil: 'load' });
  let frame = await waitForGame(page);
  events = await funnel(page);
  check(G, 'reload: game mounts with no advisory', (await page.locator(SEL.advisory).count()) === 0 && (await iframeCount(page)) === 1);
  check(G, 'reload: play_start mode is "returning"', events.some((e) => e.event === 'play_start' && e.mode === 'returning'));
  check(G, 'reload: still zero Loops requests', s.loopsCalls.length === 0);

  await page.locator(SEL.showAdvisory).click();
  const advisoryShown = await page.locator(SEL.advisoryDialog).isVisible();
  await page.locator(`${SEL.advisoryDialog} button[value="back"]`).click();
  check(G, '"Show advisory" opens a dialog and "Back to the game" closes it',
    advisoryShown && !(await page.locator(SEL.advisoryDialog).isVisible()) && (await stored(page, ADVISORY_KEY)) !== null);

  /* 4 · milestones: minor moments dock the bar, the finale opens the dialog */
  check(G, 'bar starts collapsed', (await ppState(page)) === 'collapsed');
  await frame.evaluate((key) => window.localStorage.setItem(key, JSON.stringify({ savedAt: Date.now() })), SAVE_KEY);
  check(G, 'save: pressing Save expands the docked bar', await waitState(page, 'expanded', 6000));
  check(G, 'save: no dialog opens', !(await dialogOpen(page)));
  events = await funnel(page);
  check(G, 'save: meaningful_moment save:checkpoint is minor', moments(events, 'save:checkpoint')[0]?.weight === 'minor');
  const frameBox = await page.locator('.stage-frame').boundingBox();
  const panelBox = await page.locator(SEL.ppPanel).boundingBox();
  check(G, 'save: the bar sits below the canvas and does not cover it', panelBox.y >= frameBox.y + frameBox.height - 1);

  await page.locator(SEL.ppToggle).click();
  await waitState(page, 'collapsed', 3000);
  await emit(frame, 'doom:clear');
  check(G, 'doom:clear: expands the bar, no dialog', (await waitState(page, 'expanded', 3000)) && !(await dialogOpen(page)));
  await page.waitForTimeout(400);
  shots.push({ label: '3 · DESKTOP · Doom Room cleared: docked bar expands under the canvas', png: await page.screenshot({ fullPage: true }) });

  await page.locator(SEL.ppToggle).click();
  await waitState(page, 'collapsed', 3000);
  await frame.evaluate((slug) => window.parent.postMessage({ type: 's3t:milestone', game: slug, milestone: 'boss:part1_won' }, window.location.origin), GAME_SLUG);
  check(G, 'postMessage milestone from the game iframe is accepted', await waitState(page, 'expanded', 3000));
  await page.evaluate((slug) => window.postMessage({ type: 's3t:milestone', game: slug, milestone: 'verify:spoof' }, window.location.origin), GAME_SLUG);
  await page.waitForTimeout(300);
  check(G, 'postMessage from anywhere but the game iframe is ignored', moments(await funnel(page), 'verify:spoof').length === 0);

  await page.locator(SEL.ppToggle).click();
  await waitState(page, 'collapsed', 3000);
  await emit(frame, 'boss:part3_won');
  check(G, 'boss win expands only the docked bar', await waitState(page, 'expanded', 3000) &&
    moments(await funnel(page), 'boss:part3_won')[0]?.weight === 'minor' &&
    (await page.locator(SEL.ppPanel).innerText()).toLowerCase().includes('level 1 cleared!'));
  await page.waitForTimeout(5500);
  check(G, 'ending cutscene stays clear past the old five-second timer', !(await dialogOpen(page)));
  shots.push({ label: '4 · DESKTOP · Boss win · bar only (simulated event)', png: await page.screenshot({ fullPage: true }) });

  await endCard(frame);
  const opened = await waitDialog(page, true, 3000);
  check(G, 'end card: iframe level1:complete opens the dialog', opened &&
    moments(await funnel(page), 'level1:complete')[0]?.weight === 'major');
  const dialogText = (await page.locator(SEL.ppDialog).innerText()).toLowerCase();
  check(G, 'end card: update invitation and no-spam promise', dialogText.includes('more levels, more games, and updates') &&
    dialogText.includes('we promise not to spam you') && !dialogText.includes('ost samples'));
  shots.push({ label: '5 · DESKTOP · End card signup (simulated iframe message)', png: await page.screenshot() });

  await page.keyboard.press('Escape');
  check(G, 'Esc closes the dialog', await waitDialog(page, false, 3000));
  await page.waitForTimeout(200);
  check(G, 'close: s3t_pp_dismissed_v1 set for the 7-day cooldown', (await stored(page, 's3t_pp_dismissed_v1')) !== null);
  check(G, 'close: focus returns to the game and the bar stays expanded',
    (await page.evaluate(() => document.activeElement?.matches('iframe[data-we3d-game]'))) && (await ppState(page)) === 'expanded');

  /* 5 · toolbar dialog, sign-up, Studio Pass */
  await page.locator(SEL.toolbarAlerts).click();
  check(G, 'toolbar: "More Levels & Updates" opens the dialog',
    (await page.locator(SEL.toolbarAlerts).textContent()).trim() === 'More Levels & Updates' && await waitDialog(page, true, 3000));
  const email = dialog.locator('input[type="email"]');
  const send = dialog.locator('.pp-submit');
  const status = dialog.locator('[data-pp-status]');
  await send.click();
  check(G, 'dialog: empty email rejected', /enter your email/i.test(await status.innerText()));
  await email.fill('not-an-email');
  await send.click();
  check(G, 'dialog: invalid email rejected and marked, nothing sent to Loops',
    /does not look like an email/i.test(await status.innerText()) && (await email.getAttribute('aria-invalid')) === 'true' &&
      s.loopsCalls.length === 0);

  s.loops = () => ({ status: 200, json: { success: true } });
  await email.fill(TEST_EMAIL);
  await send.click();
  check(G, 'sign-up: bar moves to data-state="done"', await waitState(page, 'done', 8000));
  const call = s.loopsCalls[0];
  const body = new URLSearchParams(call?.body || '');
  check(G, 'sign-up: one POST to the configured Loops endpoint (mocked)',
    s.loopsCalls.length === 1 && call?.method === 'POST' && call.url === config.endpoint);
  check(G, 'sign-up: email + userGroup "Wolfepstein 3D Early Access"',
    body.get('email') === TEST_EMAIL && body.get('userGroup') === 'Wolfepstein 3D Early Access', `userGroup=${body.get('userGroup')}`);
  check(G, 'sign-up: source is secret3rdthing.co|we3d-post-play', body.get('source') === 'secret3rdthing.co|we3d-post-play', body.get('source') || '');
  events = await funnel(page);
  check(G, 'sign-up: email_signup recorded', events.some((e) => e.event === 'email_signup'));
  check(G, 'sign-up: no "@" anywhere in the funnel events', !JSON.stringify(events).includes('@'));
  const signup = await stored(page, 's3t_signup_v1');
  check(G, 'sign-up: s3t_signup_v1 holds the group and no email', Boolean(signup) && signup.includes('Early Access') && !signup.includes('@'), signup || 'null');
  shots.push({ label: '6 · DESKTOP · signed up (mocked Loops) with Studio Pass tiers', png: await page.screenshot() });

  const tier10 = dialog.locator('[data-pp-tier="10"]');
  if ((await tier10.count()) > 0) {
    const [popup] = await Promise.all([context.waitForEvent('page'), tier10.click()]);
    await popup.close();
    events = await funnel(page);
    const member = events.find((e) => e.event === 'membership_click');
    check(G, 'Studio Pass: membership_click recorded with its tier', member?.tier === '10' && member.game === GAME_SLUG, JSON.stringify(member));
  } else {
    check(G, 'Studio Pass: hidden while patreonUrl is blank', (await dialog.locator('[data-pp-tier]').count()) === 0);
  }
  await dialog.locator('.pp-x').click();
  await waitDialog(page, false, 3000);

  /* 6 · ring buffer */
  const size = await page.evaluate(() => {
    for (let i = 0; i < 150; i++) window.S3T_ATTRIBUTION.track('cta_click', { placement: `verify-${i}`, email: 'a@b.co' });
    return { length: window.S3T_ATTRIBUTION.events.length, text: JSON.stringify(window.S3T_ATTRIBUTION.events) };
  });
  check(G, 'funnel: ring buffer holds at most 100 events', size.length <= 100, `length=${size.length}`);
  check(G, 'funnel: an "email" prop is never kept', !size.text.includes('@') && !size.text.includes('"email"'));

  /* signed-up visitors are not nagged */
  await page.reload({ waitUntil: 'load' });
  frame = await waitForGame(page);
  await emit(frame, 'doom:clear');
  await page.waitForTimeout(600);
  check(G, 'signed up: bar stays collapsed on later milestones',
    (await ppState(page)) === 'collapsed' && /on the build list/i.test(await page.locator('[data-pp-line]').innerText()));
  await context.close();

  /* visitors from the email-gate days: not nagged, record not overwritten */
  const l = await openSession(browser);
  const legacy = JSON.stringify({ v: 1, at: '2026-12-13T00:00:00.000Z' });
  await l.page.goto(wrapperUrl, { waitUntil: 'load' });
  await l.page.evaluate(([k, v]) => window.localStorage.setItem(k, v), [UNLOCK_KEY, legacy]);
  await l.page.reload({ waitUntil: 'load' });
  await l.page.locator(SEL.accept).click();
  await waitForGame(l.page);
  check(G, 'earlier sign-up: guard record left exactly as it was', (await stored(l.page, UNLOCK_KEY)) === legacy);
  check(G, 'earlier sign-up: treated as already signed up',
    (await l.page.locator(SEL.pp).getAttribute('data-signed')) === 'true' && l.loopsCalls.length === 0);
  await l.context.close();

  /* a finale inside the first 90 s never opens the dialog */
  const q = await openSession(browser, { minMajorZero: false });
  await q.page.goto(wrapperUrl, { waitUntil: 'load' });
  await q.page.locator(SEL.accept).click();
  const quick = await waitForGame(q.page);
  await endCard(quick);
  await q.page.waitForTimeout(1500);
  check(G, 'under 90 s of play: a major moment is downgraded (bar only, no dialog)',
    !(await dialogOpen(q.page)) && (await ppState(q.page)) === 'expanded' &&
      moments(await funnel(q.page), 'level1:complete')[0]?.weight === 'minor');
  await q.context.close();

  /* 7 · direct link to the raw build */
  if (!args.stubGame) {
    const d = await openSession(browser);
    await d.page.goto(`${args.base}${config.gameSrc}`, { waitUntil: 'commit' }).catch(() => {});
    const bounced = await d.page.waitForURL(`**${WRAPPER_PATH}`, { timeout: 15000 }).then(() => true, () => false);
    await d.page.waitForLoadState('load');
    check(G, 'direct link to the raw build: bounced to the play page with the advisory',
      bounced && (await d.page.locator(SEL.advisory).isVisible()), d.page.url());
    await d.context.close();
  }

  /* 8 · site wiring */
  const w = await openSession(browser);
  await w.page.goto(`${args.base}/`, { waitUntil: 'load' });
  const homeLinks = await w.page.locator(`a[href="${WRAPPER_PATH}"]`).count();
  check(G, 'wiring: home page links to the play page', homeLinks >= 2, `links=${homeLinks}`);
  await w.page.goto(`${args.base}/games/wolfepstein-3d/`, { waitUntil: 'load' });
  check(G, 'wiring: game page links to the play page', (await w.page.locator(`a[href="${WRAPPER_PATH}"]`).count()) >= 1);
  await w.page.goto(`${args.base}/play/`, { waitUntil: 'load' });
  await w.page.waitForURL(`**${WRAPPER_PATH}`, { timeout: 10000 }).catch(() => {});
  check(G, 'wiring: /play/ forwards to the play page', new URL(w.page.url()).pathname === WRAPPER_PATH, w.page.url());
  check(G, 'wiring: none of those pages loaded a game file', w.gameRequests.length === 0, `game requests=${w.gameRequests.length}`);
  await w.context.close();
  scanDist(G);

  /* 9 · phone width */
  const m = await openSession(browser, { viewport: MOBILE, hasTouch: true });
  await m.page.goto(wrapperUrl, { waitUntil: 'load' });
  await m.page.waitForTimeout(800);
  check(G, '390×844: advisory fits with no sideways scroll',
    (await overflowPx(m.page)) <= 0 && (await m.page.locator(SEL.accept).isVisible()), `overflow=${await overflowPx(m.page)}px`);
  check(G, '390×844: phone note has copy-link and email-updates buttons',
    (await m.page.locator('[data-we3d-copy-link]').count()) === 1 &&
      (await m.page.locator('[data-pp-open="phone_note"]').count()) === 1);
  shots.push({ label: '7 · MOBILE 390 · content advisory', png: await m.page.screenshot(), mobile: true });
  await m.page.locator(SEL.accept).click();
  await waitForGame(m.page);
  await m.page.locator(SEL.ppToggle).click();
  await m.page.waitForTimeout(500);
  check(G, '390×844: playing with the bar open has no sideways scroll', (await overflowPx(m.page)) <= 0, `overflow=${await overflowPx(m.page)}px`);
  shots.push({ label: '8 · MOBILE 390 · playing, bar expanded', png: await m.page.screenshot({ fullPage: true }), mobile: true });
  await m.page.locator(SEL.toolbarAlerts).click();
  await waitDialog(m.page, true, 3000);
  check(G, '390×844: dialog fits the screen', await m.page.evaluate((sel) => {
    const box = document.querySelector(sel).getBoundingClientRect();
    return box.left >= 0 && box.right <= window.innerWidth && box.height <= window.innerHeight;
  }, SEL.ppDialog));
  shots.push({ label: '9 · MOBILE 390 · updates dialog', png: await m.page.screenshot(), mobile: true });
  for (const route of ['/', '/games/wolfepstein-3d/', '/games/a-reasonable-man/', '/privacy/']) {
    await m.page.goto(`${args.base}${route}`, { waitUntil: 'load' });
    check(G, `390×844: ${route} has no sideways scroll`, (await overflowPx(m.page)) <= 0, `overflow=${await overflowPx(m.page)}px`);
  }
  await m.context.close();

  /* 10 · phone note placement + 4-tag UTM attribution in Loops */
  const p = await openSession(browser, { viewport: MOBILE, hasTouch: true });
  p.loops = () => ({ status: 200, json: { success: true } });
  await p.page.goto(`${wrapperUrl}?utm_source=tiktok&utm_medium=video&utm_campaign=xmas&utm_content=spot1`, { waitUntil: 'load' });
  await p.page.evaluate(() => document.querySelector('[data-pp-open="phone_note"]')?.click());
  check(G, 'phone_note: opens signup dialog', await waitDialog(p.page, true, 3000));
  const pDialog = p.page.locator(SEL.ppDialog);
  await pDialog.locator('input[type="email"]').fill(TEST_EMAIL);
  await pDialog.locator('.pp-submit').click();
  check(G, 'phone_note: signup completes', await waitState(p.page, 'done', 8000));
  const pBody = new URLSearchParams(p.loopsCalls[0]?.body || '');
  check(G, 'phone_note: Loops source tags phone placement + 4 UTMs',
    pBody.get('source') === 'secret3rdthing.co|we3d-post-play-phone|tiktok|video|xmas|spot1', pBody.get('source') || '');
  const pEvents = await funnel(p.page);
  check(G, 'phone_note: email_signup funnel event records placement "phone_note"',
    pEvents.some((e) => e.event === 'email_signup' && e.placement === 'phone_note'));
  check(G, 'phone_note: visit, click and signup carry mobile context and all four tags',
    ['visit', 'cta_click', 'email_signup'].every(name => pEvents.some(e => e.event === name &&
      e.device === 'mobile' && e.page_path === WRAPPER_PATH && e.game === GAME_SLUG &&
      e.utm_source === 'tiktok' && e.utm_medium === 'video' && e.utm_campaign === 'xmas' && e.utm_content === 'spot1')));
  await p.context.close();
}

/* The old email wall must not survive anywhere in the built site. */
function scanDist(group) {
  const dist = path.join(REPO_ROOT, 'dist');
  if (!fs.existsSync(dist)) {
    console.log(`SKIP  [${group}] no dist/ on disk to scan`);
    return;
  }
  const wall = /no email,(?:\s|&nbsp;| )*no(?:\s|&nbsp;| )+play/i;
  const hits = [];
  const stack = [dist];
  while (stack.length) {
    const dir = stack.pop();
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const file = path.join(dir, entry.name);
      if (entry.isDirectory()) stack.push(file);
      else if (/\.(html|js|mjs|json|css|txt|xml)$/i.test(entry.name) && wall.test(fs.readFileSync(file, 'utf8'))) {
        hits.push(path.relative(dist, file));
      }
    }
  }
  check(group, 'dist/ contains no "No Email, No Play" text', hits.length === 0, hits.slice(0, 5).join(', '));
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
  check(G, 'pre-launch: sign-up reaches (mocked) Loops as we3d-prelaunch',
    body.get('userGroup') === config.userGroup && body.get('source') === 'secret3rdthing.co|we3d-prelaunch', body.get('source') || '');
  check(G, 'pre-launch: signing up never mounts a game iframe', (await iframeCount(page)) === 0 && s.gameRequests.length === 0);
  check(G, 'pre-launch: zero console errors and zero page errors', s.wrapperErrors.length === 0, s.wrapperErrors.slice(0, 3).join(' | '));
  check(G, 'pre-launch: no failed same-origin responses', s.badResponses.length === 0, s.badResponses.slice(0, 5).join(', '));
  await s.context.close();

  const w = await openSession(browser);
  await w.page.goto(`${args.base}/`, { waitUntil: 'load' });
  const homeLinks = await w.page.locator(`a[href="${WRAPPER_PATH}"]`).count();
  await w.page.goto(`${args.base}/games/wolfepstein-3d/`, { waitUntil: 'load' });
  const gameLinks = await w.page.locator(`a[href="${WRAPPER_PATH}"]`).count();
  check(G, 'pre-launch: no site CTA points at the play page yet', homeLinks === 0 && gameLinks === 0, `home=${homeLinks} game=${gameLinks}`);
  await w.page.goto(`${args.base}/play/`, { waitUntil: 'load' });
  await w.page.waitForURL('**/games/wolfepstein-3d/', { timeout: 10000 }).catch(() => {});
  check(G, 'pre-launch: /play/ still forwards to the game page', new URL(w.page.url()).pathname === '/games/wolfepstein-3d/', w.page.url());
  await w.context.close();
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
    <h1>Wolfepstein 3D — play first, sign up after<span class="verdict">${passed} / ${results.length} checks passed</span></h1>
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
