#!/usr/bin/env node
// npm run build && npm run preview. Then npm run eye:verify [-- --base URL --browser chromium|firefox|webkit].
// Covers the studio eye on every page, the Workfighter punches, the demon's eyes and the third click.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { mockAnalyticsConfig } from './analytics_fixture.mjs';

const { values: { base, browser: engine } } = parseArgs({ options: {
  base: { type: 'string', default: 'http://localhost:4321' }, browser: { type: 'string', default: 'firefox' },
} });
const origin = new URL(base).origin;
const roots = ['.', '../wolf-epstein-3d', process.env.PLAYWRIGHT_FROM].filter(Boolean);
const playwright = roots.map(root => {
  try { return createRequire(path.resolve(root, 'package.json'))('playwright'); } catch {}
}).find(Boolean);
assert(playwright, 'Set PLAYWRIGHT_FROM to a folder containing node_modules/playwright.');
const browser = await playwright[engine].launch();
let passed = 0, failed = 0;
function check(message, ok, detail = '') {
  if (ok) passed++; else failed++;
  console.log(ok ? 'PASS ' : 'FAIL ', message, ok ? '' : detail);
}

// Nothing leaves the machine: sign-ups are answered here and every other host is refused.
async function session(url, { width = 1440, height = 900, ...options } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, serviceWorkers: 'block', ...options });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await context.route('**/*', route => {
    const { origin: from, hostname } = new URL(route.request().url());
    if (from === origin) return route.continue();
    if (hostname === 'app.loops.so') return route.fulfill({ json: { success: true }, headers: { 'access-control-allow-origin': '*' } });
    return route.abort();
  });
  await mockAnalyticsConfig(context);
  await page.addInitScript(() => {
    window.frames_ = 0;
    const request = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = run => { window.frames_++; return request(run); };
  });
  await page.goto(base + url);
  await page.waitForTimeout(1700); // past the hello look
  return { page, wait: ms => page.waitForTimeout(ms), async close() {
    check(`${url} ${width}px: no page errors`, !errors.length, errors.join('; '));
    await context.close();
  } };
}

const eye = (page, where) => page.evaluate(where => {
  const mark = [...document.querySelectorAll('[data-eye]')].find(m => !!m.closest('[data-eye-corner]') === (where === 'corner'));
  const [, x, y] = mark.querySelector('[data-iris]').getAttribute('transform').match(/translate\(([-\d.]+) ([-\d.]+)/);
  const [, high, low] = mark.querySelector('path[data-lids]').getAttribute('d').match(/Q64 ([-\d.]+) .*Q64 ([-\d.]+) /);
  return { x: x - 64, y: y - 64, open: low - high };
}, where);
const cornerOut = page => page.evaluate(() => 'on' in document.querySelector('[data-eye-corner]').dataset);
const scroll = (page, y) => page.evaluate(y => window.scrollTo({ top: y, behavior: 'instant' }), y);
const cards = page => page.locator('[data-eye-cards] b').allTextContents();

async function header() {
  const { page, wait, close } = await session('/');
  check('home: the corner stays empty while the header mark is on screen', !(await cornerOut(page)));
  await page.mouse.move(1300, 74, { steps: 5 }); await wait(450);
  check('home: the header eye looks right', (await eye(page, 'top')).x > 8, JSON.stringify(await eye(page, 'top')));
  await page.mouse.move(196, 800, { steps: 5 }); await wait(450);
  const down = await eye(page, 'top');
  check('home: the header eye looks down', down.y > 4 && Math.abs(down.x) < 2, JSON.stringify(down));
  await wait(2200);
  const before = await page.evaluate(() => window.frames_); await wait(900);
  check('home: nothing runs while nothing moves', before === await page.evaluate(() => window.frames_));
  for (let i = 0; i < 3; i++) { await page.mouse.click(196, 74); await wait(180); }
  await wait(1700);
  check('home: the header mark deals a card on the third click', (await cards(page)).at(-1) === 'SECRET THIRD THING' && page.url() === `${base}/`);
  await close();
}

async function corner() {
  const { page, wait, close } = await session('/');
  await scroll(page, 700); await wait(1100);
  check('home: past the header the mark drops into the corner', await cornerOut(page));
  await page.mouse.move(40, 860, { steps: 5 }); await wait(450);
  const left = await eye(page, 'corner');
  check('home: the corner eye looks left', left.x < -8 && Math.abs(left.y) < 2, JSON.stringify(left));
  const mark = page.locator('.corner-mark');
  await mark.click(); await wait(300); await mark.click(); await wait(350);
  check('home: two clicks only earn a blink and a glare', (await cards(page)).length === 0 && (await eye(page, 'corner')).open < 40);
  await mark.click(); await wait(2100);
  const dealt = await cards(page);
  check('home: the third click deals two options and the third thing', dealt.length === 3 && dealt[2] === 'SECRET THIRD THING', dealt.join(' | '));
  check('home: the card stays on screen', await page.evaluate(() => [...document.querySelectorAll('[data-eye-cards] b')].every(b => { const r = b.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight; })));
  await wait(3700);
  check('home: the card puts itself away', (await cards(page)).length === 0);
  await scroll(page, 0); await wait(600);
  check('home: back at the top it goes home', !(await cornerOut(page)));
  await close();
}

async function typing() {
  const { page, wait, close } = await session('/');
  const email = page.locator('#wf-email');
  await email.click(); await wait(700);
  check('home: the eye shuts for the email box', (await eye(page, 'top')).open < 1);
  let most = 0;
  for (const key of 'fan@example.com') { await page.keyboard.press(key); most = Math.max(most, await page.locator('.fight-move').count()); await wait(45); }
  check('home: typing throws punches, two names at most', most === 2, `${most}`);
  check('home: the eye stays shut while you type', (await eye(page, 'top')).open < 1);
  await wait(2900);
  const peek = (await eye(page, 'top')).open;
  check('home: stop typing and it peeks', peek > 10 && peek < 40, `${peek}`);
  check('home: every punch cleans up', await page.locator('.fight-move, .fight-burst').count() === 0);
  await page.keyboard.press('Enter');
  await page.locator('.fight-move--ko').waitFor({ timeout: 3000 }).then(() => check('home: a finished sign-up is a K.O.', true), () => check('home: a finished sign-up is a K.O.', false));
  await page.evaluate(() => document.activeElement.blur()); await wait(450);
  check('home: leaving the box opens the eye', (await eye(page, 'top')).open > 50);
  await close();
}

async function demon() {
  const { page, wait, close } = await session('/');
  const slit = () => page.evaluate(() => +document.querySelector('[data-demon-slits]').getAttribute('transform').match(/translate\(([-\d.]+)/)[1]);
  await page.evaluate(() => document.querySelector('.mature-zone').scrollIntoView({ behavior: 'instant' })); await wait(300);
  await page.mouse.move(60, 400, { steps: 5 }); await wait(700); const left = await slit();
  await page.mouse.move(1430, 400, { steps: 5 }); await wait(700); const right = await slit();
  check('home: the demon watches you too', left < -9 && right > 5, `${left} ${right}`);
  await close();
}

// Measured from the page itself, not with the component's own test: every control and every line of text.
async function room(url, width, height, phone = false) {
  const { page, close } = await session(url, { width, height, hasTouch: phone, ...(engine === 'firefox' ? {} : { isMobile: phone }) });
  const seen = await page.evaluate(async () => {
    const wait = ms => new Promise(done => setTimeout(done, ms));
    const spot = document.querySelector('[data-eye-corner]'), end = document.documentElement.scrollHeight - innerHeight;
    const covered = []; let stops = 0, out = 0;
    for (let y = 0; ; y = Math.min(y + 80, end)) {
      scrollTo({ top: y, behavior: 'instant' }); await wait(330); stops++;
      if ('on' in spot.dataset) {
        out++;
        const a = spot.getBoundingClientRect(), hit = r => r.width && r.right > a.left + 7 && r.left < a.right - 7 && r.bottom > a.top + 7 && r.top < a.bottom - 7;
        for (const el of document.querySelectorAll('a[href], button, input, video, iframe')) if (!spot.contains(el) && el.checkVisibility() && hit(el.getBoundingClientRect())) covered.push(`${y}: ${el.textContent.trim().slice(0, 30) || el.tagName}`);
        const text = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), range = document.createRange();
        while (text.nextNode()) {
          const el = text.currentNode.parentElement;
          if (!text.currentNode.data.trim() || el.closest('script, style, noscript, .sr-only, [data-eye-corner]') || !el.checkVisibility()) continue;
          range.selectNodeContents(text.currentNode);
          if ([...range.getClientRects()].some(hit)) covered.push(`${y}: "${text.currentNode.data.trim().slice(0, 30)}"`);
        }
      }
      if (y >= end) break;
    }
    return { stops, out, covered, sideways: document.documentElement.scrollWidth > document.documentElement.clientWidth };
  });
  check(`${url} ${width}px: never sits on text or a control (out at ${seen.out} of ${seen.stops} stops)`, !seen.covered.length, seen.covered.slice(0, 4).join(', '));
  check(`${url} ${width}px: no sideways scroll`, !seen.sideways);
  await close();
  return seen;
}

async function games(url, frame) {
  const { page, wait, close } = await session(url);
  await page.mouse.move(1200, 30, { steps: 4 }); await wait(450);
  check(`${url}: the small header eye follows too`, (await eye(page, 'top')).x > 8);
  let clash = 0, stops = 0;
  for (let y = 0; y <= 900; y += 90) {
    await scroll(page, y); await wait(330); stops++;
    const showing = await page.locator(frame).evaluate(el => { const r = el.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; });
    if (showing && await cornerOut(page)) clash++;
  }
  check(`${url}: stays away while the game is on screen (${stops} stops)`, clash === 0, `${clash}`);
  await close();
}

async function calm() {
  const { page, wait, close } = await session('/', { reducedMotion: 'reduce' });
  await page.mouse.move(1300, 74, { steps: 4 }); await wait(400);
  const still = await eye(page, 'top');
  check('reduced motion: the eye holds still', still.x === 0 && still.y === 0);
  check('reduced motion: the tape is just there', await page.locator('.tape').evaluate(el => getComputedStyle(el).animationName) === 'none');
  await page.locator('#wf-email').click(); await page.keyboard.type('ab'); await wait(350);
  check('reduced motion: the eye still shuts, and nobody gets hit', (await eye(page, 'top')).open < 1 && await page.locator('.fight-move').count() === 0);
  await scroll(page, 700); await wait(500);
  check('reduced motion: the corner mark appears without a drop', await cornerOut(page) && await page.locator('.corner-mark').evaluate(el => getComputedStyle(el).animationName) === 'none');
  await close();
}

async function phone() {
  const { page, wait, close } = await session('/', { width: 390, height: 844, hasTouch: true, ...(engine === 'firefox' ? {} : { isMobile: true }) });
  await page.touchscreen.tap(330, 26); await wait(250);
  check('phone: the eye looks where you tap', (await eye(page, 'top')).x > 5, JSON.stringify(await eye(page, 'top')));
  await scroll(page, 40); await wait(230);
  check('phone: the eye looks where you scroll', (await eye(page, 'top')).y > 2, JSON.stringify(await eye(page, 'top')));
  await close();
}

async function everyPage() {
  const { page, close } = await session('/');
  for (const url of ['/', '/games/wolfepstein-3d/', '/games/a-reasonable-man/', '/play/wolfepstein-3d/', '/play/a-reasonable-man/', '/privacy/', '/404.html']) {
    const found = await page.evaluate(async url => {
      const doc = new DOMParser().parseFromString(await (await fetch(url)).text(), 'text/html');
      const ids = [...doc.querySelectorAll('[id]')].map(el => el.id);
      return { marks: doc.querySelectorAll('[data-eye]').length, corner: doc.querySelectorAll('[data-eye-corner]').length, twice: ids.filter((id, i) => ids.indexOf(id) !== i) };
    }, url);
    check(`${url}: one header mark, one corner mark, no repeated ids`, found.marks === 2 && found.corner === 1 && !found.twice.length, JSON.stringify(found));
  }
  await close();
}

try {
  const [wide] = await Promise.all([
    room('/', 1440, 900), room('/', 1280, 720), room('/', 1024, 768), room('/', 820, 1180, true), room('/', 390, 844, true),
    room('/games/wolfepstein-3d/', 390, 844, true), room('/games/a-reasonable-man/', 1280, 720), room('/privacy/', 390, 844, true),
    header(), corner(), typing(), demon(), calm(), phone(), everyPage(),
    games('/play/wolfepstein-3d/', '[data-we3d-frame]'), games('/play/a-reasonable-man/', '[data-arm-frame]'),
  ]);
  check('home 1440px: always there once you pass the header', wide.out >= wide.stops - 2, `${wide.out} of ${wide.stops}`);
} finally {
  await browser.close();
}
console.log(`\n${engine}: ${passed} passed, ${failed} failed`);
process.exitCode = failed ? 1 : 0;
