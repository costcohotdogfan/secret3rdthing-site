#!/usr/bin/env node
/**
 * tools/verify_we3d_gate.mjs — headless-browser proof that the Wolfepstein 3D playtester gate holds.
 *
 *   npm run build && npm run preview            (in another terminal)
 *   node tools/verify_we3d_gate.mjs --base http://localhost:4321
 *
 * Loops is ALWAYS mocked here: no request ever leaves for app.loops.so, so no test address
 * lands on the real list. The page under test decides the mode: a build with
 * WE3D_PLAYABLE_LIVE = true runs the full "no email, no play" suite, a sealed build runs the
 * pre-launch suite.
 *
 * Options
 *   --base <url>       Preview server to test. Default http://localhost:4321
 *   --stub-game        Answer the game URL with a stub page (use when the build is not synced).
 *   --proof <file>     Write a labeled proof sheet (PNG) of the key states.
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

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const GATE_PATH = '/play/wolfepstein-3d/';
const GAME_PREFIX = '/play/wolfepstein-3d/game/';
const LOOPS_GLOB = '**://app.loops.so/**';
const TEST_EMAIL = 'playtester@example.com';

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
  lock: '[data-we3d-lock]',
  email: '#gate-email',
  submit: '[data-we3d-submit]',
  status: '[data-we3d-status]',
  switch: '[data-we3d-switch]',
  label: '[data-we3d-label]',
  actions: '[data-we3d-actions]',
  fullscreen: '[data-we3d-fullscreen]',
  notes: '[data-we3d-notes]',
  relock: '[data-we3d-relock]',
  game: 'iframe[data-we3d-game]',
  cleared: '[data-we3d-cleared]',
  barLabel: '[data-we3d-bar-label]',
};

const STUB_GAME = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>WE3D stub build</title>
<style>html,body{margin:0;height:100%;background:#0b1420;color:#e6cc91;font:600 22px monospace;display:grid;place-items:center}</style>
</head><body><div id="game">STUB GAME BUILD — iframe mounted after unlock</div></body></html>`;

/**
 * A fresh browser context (= fresh storage) with Loops mocked.
 * `session.loops` is swapped per step: a function(request) -> { status, json } | 'abort'.
 */
async function openSession(browser, { viewport = { width: 1280, height: 900 } } = {}) {
  const context = await browser.newContext({ viewport });
  const session = {
    context,
    loops: () => ({ status: 500, json: { success: false, message: 'unexpected call' } }),
    loopsCalls: [],
    gameRequests: [],
    gateErrors: [],
    gameErrors: [],
    badResponses: [],
    /* While a Loops outage is being simulated, the browser itself logs the failed request.
       Those lines are collected here, apart from real page errors. */
    simulatingOutage: false,
    outageNoise: [],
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
    if (reply === 'abort') return route.abort('failed');
    return route.fulfill({
      status: reply.status,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: reply.raw ?? JSON.stringify(reply.json),
    });
  });

  if (args.stubGame) {
    await context.route(`**${GAME_PREFIX}**`, (route) =>
      route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: STUB_GAME })
    );
  }

  const page = await context.newPage();
  session.page = page;

  page.on('request', (request) => {
    if (new URL(request.url()).pathname.startsWith(GAME_PREFIX)) session.gameRequests.push(request.url());
  });
  page.on('response', (response) => {
    const url = new URL(response.url());
    if (response.status() >= 400 && url.origin === new URL(args.base).origin && !url.pathname.startsWith(GAME_PREFIX)) {
      session.badResponses.push(`${response.status()} ${url.pathname}`);
    }
  });
  page.on('console', (message) => {
    if (message.type() !== 'error') return;
    const where = message.location()?.url || '';
    if (session.simulatingOutage && message.text().includes('app.loops.so')) {
      session.outageNoise.push(message.text());
      return;
    }
    (where.includes(GAME_PREFIX) ? session.gameErrors : session.gateErrors).push(message.text());
  });
  page.on('pageerror', (error) => {
    const inGame = String(error.stack || '').includes(GAME_PREFIX);
    (inGame ? session.gameErrors : session.gateErrors).push(`pageerror: ${error.message}`);
  });

  return session;
}

const iframeCount = (page) => page.evaluate(() => document.querySelectorAll('iframe').length);
const storedFlag = (page, key) => page.evaluate((k) => window.localStorage.getItem(k), key);
const statusText = (page) => page.locator(SEL.status).innerText();

async function submitEmail(page, value) {
  await page.locator(SEL.email).fill(value);
  await page.locator(SEL.submit).click();
}

/** Submit and wait until the form is idle again or the gate is gone. */
async function submitAndSettle(page, value) {
  await submitEmail(page, value);
  await page.waitForFunction(
    ([lockSel, submitSel]) => {
      const button = document.querySelector(submitSel);
      return !document.querySelector(lockSel) || (button && !button.disabled);
    },
    [SEL.lock, SEL.submit],
    { timeout: 20000 }
  );
}

async function waitForGame(page) {
  const frame = page.locator(SEL.game);
  await frame.waitFor({ state: 'attached', timeout: 10000 });
  const handle = await frame.elementHandle();
  const content = await handle.contentFrame();
  await content.waitForLoadState('load', { timeout: 60000 });
  if (!args.stubGame) {
    /* the real build: give the title screen a moment to draw */
    await content.locator('#game').waitFor({ state: 'attached', timeout: 30000 }).catch(() => {});
    await page.waitForTimeout(6000);
  }
  return content;
}

/* ------------------------------------------------------------ live suite */

async function liveSuite(browser, config, shots) {
  const G = 'live';
  const s = await openSession(browser);
  const { page } = s;
  const gateUrl = `${args.base}${GATE_PATH}`;

  /* (a) locked gate blocks the game */
  await page.goto(gateUrl, { waitUntil: 'load' });
  await page.waitForTimeout(1500);
  check(G, 'locked: gate card is visible', await page.locator(SEL.lock).isVisible());
  const cardText = await page.locator(SEL.lock).innerText();
  check(G, 'locked: card reads "Early Release Playtester Access" + "No Email, No Play"',
    /early release playtester access/i.test(cardText) && /no email,\s*no\s*play/i.test(cardText));
  check(G, 'locked: zero <iframe> elements in the page', (await iframeCount(page)) === 0, `iframes=${await iframeCount(page)}`);
  check(G, 'locked: page has a single frame (nothing embedded)', page.frames().length === 1, `frames=${page.frames().length}`);
  check(G, 'locked: no request for any game file', s.gameRequests.length === 0, `game requests=${s.gameRequests.length}`);
  check(G, 'locked: no unlock flag in localStorage', (await storedFlag(page, config.unlockKey)) === null);
  check(G, 'locked: Fullscreen / Send Playtest Notes toolbar is hidden', await page.locator(SEL.actions).isHidden());
  check(G, 'locked: helper "Already signed up? Enter your playtester email to unlock" is offered',
    /already signed up\? enter your playtester email to unlock/i.test(await page.locator(SEL.switch).innerText()));
  shots.push({ label: '1 · LOCKED — gate covers the game viewport, 0 iframes, 0 game requests', png: await page.screenshot() });

  /* (b) invalid and empty emails are rejected, and nothing is sent */
  await page.locator(SEL.submit).click();
  check(G, 'empty email: rejected with a clear message', /enter your email/i.test(await statusText(page)), await statusText(page));
  check(G, 'empty email: field is marked invalid', (await page.locator(SEL.email).getAttribute('aria-invalid')) === 'true');

  const invalid = ['not-an-email', 'a@b', 'two words@example.com', '@example.com', 'name@domain.'];
  let invalidRejected = 0;
  for (const value of invalid) {
    await submitEmail(page, value);
    if (/does not look like an email/i.test(await statusText(page))) invalidRejected += 1;
  }
  check(G, `invalid emails: all ${invalid.length} rejected with a clear message`, invalidRejected === invalid.length, `${invalidRejected}/${invalid.length}`);
  check(G, 'invalid emails: no request sent to Loops', s.loopsCalls.length === 0, `loops calls=${s.loopsCalls.length}`);
  check(G, 'invalid emails: still locked, zero iframes, no flag',
    (await iframeCount(page)) === 0 && (await storedFlag(page, config.unlockKey)) === null && (await page.locator(SEL.lock).isVisible()));
  shots.push({ label: '2 · INVALID EMAIL — rejected in the form, nothing sent to Loops, still sealed', png: await page.screenshot() });

  /* Loops says no -> stays sealed */
  const refusals = [
    ['HTTP 500', () => ({ status: 500, json: { success: false, message: 'Internal error' } }), /did not go through/i],
    ['HTTP 200 without success:true', () => ({ status: 200, json: { success: false } }), /did not go through/i],
    ['HTTP 200 with a non-JSON body', () => ({ status: 200, raw: '<html>ok</html>' }), /did not go through/i],
    ['HTTP 429 rate limit', () => ({ status: 429, json: { success: false, message: 'Too many requests' } }), /too many sign-ups/i],
    ['network failure', () => 'abort', /could not reach the sign-up service/i],
  ];
  s.simulatingOutage = true;
  for (const [name, handler, expected] of refusals) {
    s.loops = handler;
    await submitAndSettle(page, TEST_EMAIL);
    const text = await statusText(page);
    const sealed = (await iframeCount(page)) === 0 && (await storedFlag(page, config.unlockKey)) === null && (await page.locator(SEL.lock).isVisible());
    check(G, `Loops ${name}: stays sealed with a clear message`, sealed && expected.test(text), text);
  }
  await page.waitForTimeout(300);
  s.simulatingOutage = false;
  check(G, 'refused sign-ups: no request for any game file', s.gameRequests.length === 0,
    `game requests=${s.gameRequests.length}; browser network lines from the simulated outages=${s.outageNoise.length}`);

  /* (c) mocked Loops 200 unlocks, mounts the iframe, persists */
  const callsBefore = s.loopsCalls.length;
  s.loops = () => ({ status: 200, json: { success: true } });
  await submitAndSettle(page, TEST_EMAIL);
  const call = s.loopsCalls[callsBefore];
  const body = new URLSearchParams(call?.body || '');
  check(G, 'unlock: posts to the configured Loops endpoint', call && call.method === 'POST' && call.url === config.endpoint, call?.url);
  check(G, 'unlock: form-encoded body carries email + userGroup "Wolfepstein 3D Early Access"',
    call && call.contentType.includes('application/x-www-form-urlencoded') && body.get('email') === TEST_EMAIL && body.get('userGroup') === config.userGroup,
    `userGroup=${body.get('userGroup')}`);
  check(G, 'unlock: source tags the sign-up as coming from the play gate', (body.get('source') || '').startsWith('secret3rdthing.co|we3d-play-gate'), body.get('source') || '');

  const gameFrame = await waitForGame(page);
  check(G, 'unlock: gate card is removed from the page', (await page.locator(SEL.lock).count()) === 0);
  check(G, 'unlock: exactly one game iframe is mounted', (await iframeCount(page)) === 1 && (await page.locator(SEL.game).count()) === 1);
  const src = await page.locator(SEL.game).getAttribute('src');
  check(G, 'unlock: iframe points at the configured game build', src === config.gameSrc, src || '');
  const gameTitle = await gameFrame.title().catch(() => '');
  check(G, 'unlock: game document loaded inside the iframe', gameTitle.length > 0 && new URL(gameFrame.url()).pathname === config.gameSrc, `title="${gameTitle}"`);
  if (!args.stubGame) {
    const webgl = await gameFrame.evaluate(() => Boolean(document.querySelector('#game')?.getContext('webgl2'))).catch(() => false);
    check(G, 'unlock: real build is running (WebGL2 canvas alive)', webgl);
  }
  const rawFlag = await storedFlag(page, config.unlockKey);
  let flag = null;
  try { flag = JSON.parse(rawFlag); } catch { /* reported below */ }
  check(G, `unlock: localStorage flag ${config.unlockKey} is set`, flag && flag.v === 1, rawFlag || 'null');
  check(G, 'unlock: the flag stores no email address', rawFlag !== null && !rawFlag.includes('@') && !rawFlag.includes('playtester'));
  check(G, 'unlock: Fullscreen button is shown', await page.locator(SEL.fullscreen).isVisible());
  const notesHref = (await page.locator(SEL.notes).getAttribute('href')) || '';
  check(G, 'unlock: "Send Playtest Notes" mails hello@secret3rdthing.co',
    (await page.locator(SEL.notes).isVisible()) && notesHref.startsWith('mailto:hello@secret3rdthing.co?'), notesHref.slice(0, 48));
  shots.push({ label: '3 · UNLOCKED — mocked Loops 200 { success: true } → gate removed, game iframe mounted', png: await page.screenshot() });

  /* fullscreen */
  await page.locator(SEL.fullscreen).click();
  const wentFullscreen = await page
    .waitForFunction(() => document.fullscreenElement?.matches('[data-we3d-frame]') === true, null, { timeout: 5000 })
    .then(() => true, () => false);
  check(G, 'fullscreen: button puts the game frame in fullscreen', wentFullscreen);
  if (wentFullscreen) {
    check(G, 'fullscreen: button label flips to "Exit Fullscreen"', /exit fullscreen/i.test(await page.locator(SEL.fullscreen).innerText()));
    await page.evaluate(() => document.exitFullscreen());
    await page.waitForFunction(() => !document.fullscreenElement, null, { timeout: 5000 }).catch(() => {});
  }

  /* persists across reload, with no second sign-up */
  const callsBeforeReload = s.loopsCalls.length;
  await page.reload({ waitUntil: 'load' });
  await waitForGame(page);
  check(G, 'reload: still unlocked (no gate card)', (await page.locator(SEL.lock).count()) === 0);
  check(G, 'reload: game iframe mounts again from the localStorage flag', (await page.locator(SEL.game).count()) === 1);
  check(G, 'reload: no new Loops request', s.loopsCalls.length === callsBeforeReload, `loops calls=${s.loopsCalls.length - callsBeforeReload}`);
  shots.push({ label: '4 · AFTER RELOAD — unlock persists via localStorage, no second sign-up', png: await page.screenshot() });

  check(G, 'gate page: zero console errors and zero page errors', s.gateErrors.length === 0,
    s.gateErrors.length ? s.gateErrors.slice(0, 3).join(' | ') : `errors=0; excluded: ${s.outageNoise.length} browser network line(s) logged while Loops outages were simulated`);
  check(G, 'gate page: no failed same-origin responses', s.badResponses.length === 0, s.badResponses.slice(0, 5).join(', '));
  if (!args.stubGame) {
    check(G, 'game iframe: zero console errors and zero page errors', s.gameErrors.length === 0, s.gameErrors.slice(0, 3).join(' | '));
  }

  /* re-lock */
  await Promise.all([page.waitForEvent('load'), page.locator(SEL.relock).click()]);
  await page.waitForTimeout(500);
  check(G, 're-lock: flag cleared, gate back, zero iframes',
    (await storedFlag(page, config.unlockKey)) === null && (await page.locator(SEL.lock).isVisible()) && (await iframeCount(page)) === 0);
  await s.context.close();

  /* returning-playtester helper + Loops "already on list" */
  const r = await openSession(browser);
  await r.page.goto(gateUrl, { waitUntil: 'load' });
  await r.page.locator(SEL.switch).click();
  check(G, 'helper state: label switches to "Your playtester email" and button to "Unlock with my email"',
    /your playtester email/i.test(await r.page.locator(SEL.label).innerText()) && /unlock with my email/i.test(await r.page.locator(SEL.submit).innerText()));
  shots.push({ label: '5 · RETURNING PLAYTESTER — "Already signed up?" helper state', png: await r.page.screenshot() });
  await r.page.locator(SEL.submit).click();
  check(G, 'helper state: an empty email is still rejected', /enter your email/i.test(await statusText(r.page)) && (await iframeCount(r.page)) === 0);
  r.loops = () => ({ status: 409, json: { success: false, message: 'Email already on list' } });
  await submitAndSettle(r.page, TEST_EMAIL);
  await waitForGame(r.page);
  check(G, 'helper state: Loops "already on list" unlocks and mounts the game',
    (await r.page.locator(SEL.lock).count()) === 0 && (await r.page.locator(SEL.game).count()) === 1 && (await storedFlag(r.page, config.unlockKey)) !== null);
  check(G, 'helper state: bar greets a returning playtester', /welcome back/i.test(await r.page.locator(SEL.barLabel).innerText()));
  await r.context.close();

  /* phone-width layout */
  const m = await openSession(browser, { viewport: { width: 390, height: 844 } });
  await m.page.goto(gateUrl, { waitUntil: 'load' });
  const overflow = await m.page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  check(G, '390 px wide: gate fits with no sideways scroll', overflow <= 0 && (await m.page.locator(SEL.submit).isVisible()), `overflow=${overflow}px`);
  await m.context.close();

  /* site wiring */
  const w = await openSession(browser);
  await w.page.goto(`${args.base}/`, { waitUntil: 'load' });
  const homeLinks = await w.page.locator(`a[href="${GATE_PATH}"]`).count();
  check(G, 'wiring: home page links to the gated route', homeLinks >= 2, `links=${homeLinks}`);
  await w.page.goto(`${args.base}/games/wolfepstein-3d/`, { waitUntil: 'load' });
  check(G, 'wiring: game page links to the gated route', (await w.page.locator(`a[href="${GATE_PATH}"]`).count()) >= 1);
  await w.page.goto(`${args.base}/play/`, { waitUntil: 'load' });
  await w.page.waitForURL(`**${GATE_PATH}`, { timeout: 10000 }).catch(() => {});
  check(G, 'wiring: /play/ forwards to the gated route', new URL(w.page.url()).pathname === GATE_PATH, w.page.url());
  check(G, 'wiring: none of those pages loaded a game file', w.gameRequests.length === 0, `game requests=${w.gameRequests.length}`);
  await w.context.close();

  /* the raw build URL bounces a visitor who has not signed up (guard added by the sync tool) */
  if (!args.stubGame) {
    const d = await openSession(browser);
    await d.page.goto(`${args.base}${config.gameSrc}`, { waitUntil: 'commit' }).catch(() => {});
    const bounced = await d.page.waitForURL(`**${GATE_PATH}`, { timeout: 15000 }).then(() => true, () => false);
    check(G, 'direct link to the raw build: bounced to the gate', bounced && (await d.page.locator(SEL.lock).isVisible()), d.page.url());
    await d.context.close();
  }
}

/* ---------------------------------------------------------- sealed suite */

async function sealedSuite(browser, config, shots) {
  const G = 'sealed';
  const s = await openSession(browser);
  const { page } = s;
  const gateUrl = `${args.base}${GATE_PATH}`;

  await page.goto(gateUrl, { waitUntil: 'load' });
  await page.waitForTimeout(1000);
  const cardText = await page.locator(SEL.lock).innerText();
  check(G, 'pre-launch: card reads "Opening Soon" + "No Email, No Play"', /opening soon/i.test(cardText) && /no email,\s*no\s*play/i.test(cardText));
  check(G, 'pre-launch: page is noindex', (await page.locator('meta[name="robots"][content*="noindex"]').count()) === 1);
  check(G, 'pre-launch: zero iframes, no game request', (await iframeCount(page)) === 0 && s.gameRequests.length === 0);
  shots.push({ label: 'S1 · SEALED PRE-LAUNCH BUILD (WE3D_PLAYABLE_LIVE = false) — what ships until the flag is flipped', png: await page.screenshot() });

  await submitEmail(page, 'not-an-email');
  check(G, 'pre-launch: invalid email rejected, nothing sent', /does not look like an email/i.test(await statusText(page)) && s.loopsCalls.length === 0);

  s.loops = () => ({ status: 200, json: { success: true } });
  await submitAndSettle(page, TEST_EMAIL);
  await page.locator(SEL.cleared).waitFor({ state: 'visible', timeout: 10000 });
  const body = new URLSearchParams(s.loopsCalls[0]?.body || '');
  check(G, 'pre-launch: sign-up still reaches Loops with the Early Access group', body.get('email') === TEST_EMAIL && body.get('userGroup') === config.userGroup);
  check(G, 'pre-launch: visitor sees "You are on the list" and is pre-cleared',
    /you are on the list/i.test(await page.locator(SEL.cleared).innerText()) && (await storedFlag(page, config.unlockKey)) !== null);
  check(G, 'pre-launch: signing up never mounts a game iframe', (await iframeCount(page)) === 0 && s.gameRequests.length === 0);
  shots.push({ label: 'S2 · SEALED BUILD AFTER SIGN-UP — browser pre-cleared, still no game loaded', png: await page.screenshot() });

  await page.reload({ waitUntil: 'load' });
  check(G, 'pre-launch: pre-cleared state survives a reload, still no iframe',
    (await page.locator(SEL.cleared).isVisible()) && (await iframeCount(page)) === 0 && s.gameRequests.length === 0);
  check(G, 'pre-launch: zero console errors and zero page errors', s.gateErrors.length === 0, s.gateErrors.slice(0, 3).join(' | '));
  check(G, 'pre-launch: no failed same-origin responses', s.badResponses.length === 0, s.badResponses.slice(0, 5).join(', '));
  await s.context.close();

  const w = await openSession(browser);
  await w.page.goto(`${args.base}/`, { waitUntil: 'load' });
  const homeLinks = await w.page.locator(`a[href="${GATE_PATH}"]`).count();
  await w.page.goto(`${args.base}/games/wolfepstein-3d/`, { waitUntil: 'load' });
  const gameLinks = await w.page.locator(`a[href="${GATE_PATH}"]`).count();
  check(G, 'pre-launch: no site CTA points at the play route yet', homeLinks === 0 && gameLinks === 0, `home=${homeLinks} game=${gameLinks}`);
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
    .map((shot) => `<figure><img src="data:image/png;base64,${shot.png.toString('base64')}"><figcaption>${esc(shot.label)}</figcaption></figure>`)
    .join('');
  const rows = results
    .map((r) => `<li class="${r.ok ? 'ok' : 'bad'}"><b>${r.ok ? 'PASS' : 'FAIL'}</b> <i>${esc(r.group)}</i> ${esc(r.name)}</li>`)
    .join('');
  const html = `<!doctype html><html><head><meta charset="utf-8"><style>
    body{margin:0;padding:28px;background:#0D0D0D;color:#F2F0E8;font:14px/1.45 system-ui,Segoe UI,sans-serif;width:1544px}
    h1{margin:0 0 4px;font-size:26px;letter-spacing:-.01em}
    .meta{color:#9E9B90;margin:0 0 18px;font-size:13px}
    .verdict{display:inline-block;padding:4px 10px;margin-left:10px;border-radius:2px;font-size:13px;font-weight:700;color:#0D0D0D;background:${failed ? '#E56B5B' : '#A6D49F'}}
    .grid{display:grid;grid-template-columns:1fr 1fr;gap:16px}
    figure{margin:0;border:1px solid #4A4842;background:#161615}
    img{display:block;width:100%}
    figcaption{padding:9px 12px;border-top:1px solid #4A4842;font-weight:700;font-size:13px;color:#F4D31A}
    ul{margin:18px 0 0;padding:0;list-style:none;columns:2;column-gap:28px;font-size:12px}
    li{break-inside:avoid;padding:2px 0;color:#9E9B90}
    li b{display:inline-block;width:36px}
    li i{color:#6f6c63;font-style:normal;margin-right:4px}
    li.ok b{color:#A6D49F} li.bad{color:#F2F0E8} li.bad b{color:#E56B5B}
  </style></head><body>
    <h1>Wolfepstein 3D — playtester email gate proof<span class="verdict">${passed} / ${results.length} checks passed</span></h1>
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
  /* read the gate's own config off the page under test */
  const probe = await openSession(browser);
  await probe.page.goto(`${args.base}${GATE_PATH}`, { waitUntil: 'load' });
  const config = await probe.page.locator(SEL.gate).evaluate((el) => ({
    live: el.dataset.live === 'true',
    gameSrc: el.dataset.gameSrc,
    unlockKey: el.dataset.unlockKey,
    endpoint: el.dataset.endpoint,
    userGroup: el.dataset.userGroup,
  }));
  await probe.context.close();
  mode = config.live ? 'live' : 'sealed';
  gameNote = !config.live ? 'never loaded (sealed build)' : args.stubGame ? 'stubbed' : 'real synced build';
  console.log(`Testing ${args.base}${GATE_PATH} — ${mode} build, ${args.browser} ${browser.version()}, game ${gameNote}, Loops mocked\n`);

  if (config.live) await liveSuite(browser, config, shots);
  else await sealedSuite(browser, config, shots);

  if (args.proof) {
    const stamp = new Date().toISOString().replace('T', ' ').slice(0, 16);
    await writeProofSheet(
      browser,
      shots,
      `${stamp} UTC · ${args.base}${GATE_PATH} · ${mode} build · headless ${args.browser} ${browser.version()} · game ${gameNote} · Loops mocked (no real sign-ups sent)`
    );
    console.log(`\nProof sheet: ${args.proof}`);
  }
} catch (error) {
  check(mode, 'suite ran to the end', false, error.message.split('\n')[0]);
} finally {
  await browser.close();
}

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length} / ${results.length} checks passed${failed.length ? ` — ${failed.length} FAILED` : ''}`);
process.exitCode = failed.length ? 1 : 0;
