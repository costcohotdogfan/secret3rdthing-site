// The Alder Bend Gazette.
//
// Each morning the engine puts an edition in state.gazette and a rooster crows. This lays the folded paper on
// the spreadsheet, flips it open, lets him read it for the edition's readSeconds (a thin rule along the bottom
// runs down), and folds it away again. A click folds it early. All of the words come from the engine
// (bureaucracy.json -> gazette); the only things made here are the page and its halftone picture.
//
// The pictures are always taken from a long way off, over a fence or from across the street, with the back of
// a man in a trucker hat somewhere in the foreground.

import { drawHarveyBack } from './harvey.js';

const INK = [27, 26, 24];
const PAPER = [236, 228, 208];
const BAYER = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

// ---------- Halftone pictures: drawn in grey, then screened to ink dots like a newspaper photograph ----------

const VIGNETTE_W = 200;
const VIGNETTE_H = 96;

function grey(ctx, v) {
  const n = Math.max(0, Math.min(255, Math.round(v)));
  ctx.fillStyle = `rgb(${n},${n},${n})`;
}

function sky(ctx, top, bottom, horizon) {
  for (let y = 0; y < horizon; y++) {
    grey(ctx, top + ((bottom - top) * y) / horizon);
    ctx.fillRect(0, y, VIGNETTE_W, 1);
  }
}

function ground(ctx, horizon, shade) {
  grey(ctx, shade);
  ctx.fillRect(0, horizon, VIGNETTE_W, VIGNETTE_H - horizon);
}

function silo(ctx, x, top, w, base, shade) {
  grey(ctx, shade);
  ctx.fillRect(x, top + 3, w, base - top - 3);
  ctx.beginPath();
  ctx.ellipse(x + w / 2, top + 3, w / 2, 3, 0, Math.PI, 0);
  ctx.fill();
  grey(ctx, shade - 45);
  ctx.fillRect(x + w - 3, top + 4, 3, base - top - 4);
  grey(ctx, shade + 40);
  ctx.fillRect(x + 1, top + 5, 2, base - top - 6);
}

function plant(ctx, x, base) {
  silo(ctx, x, base - 44, 13, base, 150);
  silo(ctx, x + 15, base - 52, 13, base, 165);
  silo(ctx, x + 30, base - 40, 13, base, 140);
  grey(ctx, 90);
  ctx.beginPath(); // conveyor
  ctx.moveTo(x + 43, base - 34);
  ctx.lineTo(x + 78, base - 6);
  ctx.lineTo(x + 78, base - 2);
  ctx.lineTo(x + 43, base - 30);
  ctx.fill();
  grey(ctx, 120);
  ctx.fillRect(x + 70, base - 14, 22, 14); // batch house
  grey(ctx, 60);
  ctx.fillRect(x + 74, base - 10, 5, 4);
  ctx.fillRect(x + 82, base - 10, 5, 4);
}

function mixer(ctx, x, base, scale = 1) {
  const s = scale;
  grey(ctx, 70);
  ctx.fillRect(x, base - 5 * s, 22 * s, 3 * s); // chassis
  grey(ctx, 190);
  ctx.beginPath(); // drum
  ctx.ellipse(x + 9 * s, base - 9 * s, 8 * s, 5 * s, -0.25, 0, Math.PI * 2);
  ctx.fill();
  grey(ctx, 110);
  ctx.fillRect(x + 5 * s, base - 12 * s, 1.5 * s, 7 * s);
  ctx.fillRect(x + 10 * s, base - 13 * s, 1.5 * s, 8 * s);
  grey(ctx, 150);
  ctx.fillRect(x + 17 * s, base - 11 * s, 6 * s, 7 * s); // cab
  grey(ctx, 40);
  ctx.fillRect(x + 19 * s, base - 10 * s, 3 * s, 3 * s);
  for (const wx of [3, 8, 19]) {
    ctx.beginPath();
    ctx.arc(x + wx * s, base - 1.5 * s, 2 * s, 0, Math.PI * 2);
    ctx.fill();
  }
}

// People a long way off: a head and a body, nothing more.
function tinyPerson(ctx, x, base, h = 9, shade = 40) {
  grey(ctx, shade);
  ctx.fillRect(x, base - h + 3, 3, h - 3);
  ctx.fillRect(x + 0.5, base - h, 2, 2.6);
}

function fence(ctx, y, shade = 30) {
  grey(ctx, shade);
  ctx.fillRect(0, y, VIGNETTE_W, 2);
  ctx.fillRect(0, y + 9, VIGNETTE_W, 2);
  for (let x = 6; x < VIGNETTE_W; x += 18) ctx.fillRect(x, y - 5, 4, VIGNETTE_H - y + 5);
}

function meters(ctx, y, shade = 30) {
  grey(ctx, shade);
  for (let x = 14; x < VIGNETTE_W; x += 38) {
    ctx.fillRect(x + 2, y, 2, VIGNETTE_H - y);
    ctx.beginPath();
    ctx.arc(x + 3, y - 2, 5, 0, Math.PI * 2);
    ctx.fill();
  }
}

function dust(ctx, x, y, r, shade = 215) {
  grey(ctx, shade);
  for (const [dx, dy, k] of [[0, 0, 1], [r * 0.9, -r * 0.3, 0.8], [-r * 0.8, -r * 0.2, 0.7], [r * 0.2, -r * 0.8, 0.75], [r * 1.7, 0, 0.6]]) {
    ctx.beginPath();
    ctx.arc(x + dx, y + dy, r * k, 0, Math.PI * 2);
    ctx.fill();
  }
}

function watcher(ctx, x) {
  // Him, close to the camera, dark against the scene. The straps are left pale so the overalls read.
  drawHarveyBack(ctx, x, VIGNETTE_H - 44, 2, { all: 'rgb(18,18,18)', straps: 'rgb(120,120,120)', hat: 'rgb(38,38,38)' });
}

const SCENES = {
  // A ribbon being cut at the plant gate, seen from across Mill Road.
  ribbon(ctx) {
    sky(ctx, 235, 200, 58);
    ground(ctx, 58, 170);
    plant(ctx, 60, 58);
    grey(ctx, 130);
    ctx.fillRect(0, 62, VIGNETTE_W, 7); // the road
    grey(ctx, 225);
    for (let x = 4; x < VIGNETTE_W; x += 14) ctx.fillRect(x, 65, 7, 1);
    // gate posts, the ribbon between them, and a small proud crowd
    grey(ctx, 50);
    ctx.fillRect(96, 44, 2, 15);
    ctx.fillRect(150, 44, 2, 15);
    grey(ctx, 250);
    ctx.fillRect(98, 50, 52, 2);
    grey(ctx, 40);
    ctx.fillRect(122, 49, 4, 4); // the bow
    for (const [x, h] of [[104, 9], [110, 10], [116, 9], [128, 10], [134, 9], [141, 10]]) tinyPerson(ctx, x, 59, h);
    grey(ctx, 20); // very large scissors
    ctx.fillRect(123, 41, 1, 9);
    ctx.fillRect(126, 41, 1, 9);
    ctx.beginPath(); ctx.arc(123, 40, 2, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(127, 40, 2, 0, Math.PI * 2); ctx.fill();
    // bunting
    grey(ctx, 80);
    for (let x = 98; x < 150; x += 6) { ctx.beginPath(); ctx.moveTo(x, 44); ctx.lineTo(x + 4, 44); ctx.lineTo(x + 2, 48); ctx.fill(); }
    fence(ctx, 76);
    watcher(ctx, 18);
  },

  // The mayor handing over a key on the Annex steps, seen from the meters across the street.
  key(ctx) {
    sky(ctx, 240, 215, 60);
    ground(ctx, 60, 185);
    grey(ctx, 205); // the Annex
    ctx.fillRect(52, 20, 100, 40);
    grey(ctx, 150);
    ctx.beginPath(); ctx.moveTo(48, 20); ctx.lineTo(102, 6); ctx.lineTo(156, 20); ctx.fill();
    grey(ctx, 245);
    for (let x = 60; x < 148; x += 14) ctx.fillRect(x, 22, 5, 30);
    grey(ctx, 90);
    ctx.fillRect(94, 34, 16, 18); // doors
    grey(ctx, 170);
    for (let i = 0; i < 4; i++) ctx.fillRect(44 - i * 3, 52 + i * 2, 116 + i * 6, 2); // steps
    tinyPerson(ctx, 92, 53, 11, 30); // the mayor
    tinyPerson(ctx, 108, 53, 10, 55); // the clerk
    grey(ctx, 20); // the key, larger than either of them needs
    ctx.fillRect(96, 44, 11, 2);
    ctx.beginPath(); ctx.arc(95, 45, 3, 0, Math.PI * 2); ctx.fill();
    ctx.fillRect(104, 46, 1, 3);
    ctx.fillRect(106, 46, 1, 2);
    for (const [x, h] of [[58, 9], [64, 10], [70, 9], [76, 10], [124, 10], [130, 9], [136, 10], [142, 9]]) tinyPerson(ctx, x, 62, h, 70);
    grey(ctx, 120);
    ctx.fillRect(0, 66, VIGNETTE_W, 8);
    meters(ctx, 74);
    watcher(ctx, 150);
  },

  // Mixer trucks coming out of the gate one after another, seen over a fence.
  trucks(ctx) {
    sky(ctx, 205, 175, 54);
    ground(ctx, 54, 150);
    plant(ctx, 6, 54);
    dust(ctx, 120, 44, 12, 222);
    dust(ctx, 160, 40, 9, 228);
    grey(ctx, 110);
    ctx.beginPath(); // the road coming toward us
    ctx.moveTo(96, 54); ctx.lineTo(112, 54); ctx.lineTo(VIGNETTE_W, 80); ctx.lineTo(VIGNETTE_W, 96); ctx.lineTo(120, 96);
    ctx.fill();
    mixer(ctx, 100, 58, 0.55);
    mixer(ctx, 116, 64, 0.8);
    mixer(ctx, 138, 74, 1.15);
    dust(ctx, 170, 76, 7, 200);
    fence(ctx, 78);
    watcher(ctx, 22);
  },

  // A plaque being handed over inside the office after the shade has come down, seen through the front glass.
  plaque(ctx) {
    grey(ctx, 120);
    ctx.fillRect(0, 0, VIGNETTE_W, VIGNETTE_H); // the wall outside
    grey(ctx, 232);
    ctx.fillRect(30, 10, 140, 64); // the lit room through the glass
    grey(ctx, 60);
    ctx.fillRect(28, 8, 144, 3);
    ctx.fillRect(28, 73, 144, 3);
    ctx.fillRect(28, 8, 3, 68);
    ctx.fillRect(169, 8, 3, 68);
    ctx.fillRect(99, 8, 2, 68);
    grey(ctx, 150);
    ctx.fillRect(31, 11, 68, 16); // the shade, most of the way down on one side
    grey(ctx, 95);
    for (let y = 13; y < 27; y += 3) ctx.fillRect(31, y, 68, 1);
    grey(ctx, 180);
    ctx.fillRect(40, 56, 120, 17); // the counter
    tinyPerson(ctx, 112, 56, 14, 45);
    tinyPerson(ctx, 128, 56, 13, 60);
    tinyPerson(ctx, 142, 56, 14, 50);
    tinyPerson(ctx, 152, 56, 12, 75);
    grey(ctx, 30); // the plaque
    ctx.fillRect(119, 42, 8, 9);
    grey(ctx, 235);
    ctx.fillRect(121, 44, 4, 1);
    ctx.fillRect(121, 46, 4, 1);
    grey(ctx, 70);
    ctx.fillRect(36, 30, 26, 10); // a sign in the glass
    grey(ctx, 235);
    ctx.fillRect(39, 33, 20, 1);
    ctx.fillRect(39, 36, 14, 1);
    grey(ctx, 90);
    ctx.fillRect(0, 84, VIGNETTE_W, 12); // the pavement
    watcher(ctx, 58);
  },
};

// Draws the picture at the size it will be shown (pixelWidth device pixels across), so every halftone dot is
// one real pixel and the screen never has to rescale the dots into a moire.
export function drawVignette(canvas, kind, pixelWidth = VIGNETTE_W * 2) {
  const scale = Math.max(1, Math.round(pixelWidth) / VIGNETTE_W);
  const W = Math.round(VIGNETTE_W * scale);
  const H = Math.round(VIGNETTE_H * scale);
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const scene = SCENES[kind] || SCENES.ribbon;
  ctx.save();
  ctx.scale(scale, scale);
  grey(ctx, 230);
  ctx.fillRect(0, 0, VIGNETTE_W, VIGNETTE_H);
  scene(ctx);
  ctx.restore();
  // Screen it: every pixel becomes ink or paper, by an ordered dither, like a coarse halftone.
  let image;
  try {
    image = ctx.getImageData(0, 0, W, H);
  } catch (_) {
    return; // leave the grey drawing as it is
  }
  const d = image.data;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      // A little extra contrast first: newsprint photographs are never subtle.
      const lum = Math.max(0, Math.min(255, ((d[i] + d[i + 1] + d[i + 2]) / 3 - 128) * 1.3 + 122));
      const on = lum / 255 > (BAYER[y & 3][x & 3] + 0.5) / 16;
      const c = on ? PAPER : INK;
      d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
}

// ---------- The page ----------

export class GazetteView {
  // host: the element the paper lies across. hooks: { sfx(kind), onChange(open) }.
  constructor(host, engine, hooks = {}) {
    this.host = host;
    this.engine = engine;
    this.hooks = hooks;
    this.root = null;
    this.shownKey = null;
    this.openedAt = 0;
    this.readMs = 0;
    this.guardMs = 0;
    this.left = 0;
    this.lastFrame = null;
    this.raf = null;
    this.folding = false;
  }

  get isOpen() { return Boolean(this.root); }

  render(state) {
    const key = state.gazette ? `${state.gazette.day}:${state.gazette.id}` : null;
    if (key && key !== this.shownKey) {
      const edition = this.engine.getGazette();
      if (edition) this.open(edition, key);
    } else if (!key && this.root && !this.folding) {
      this.remove(); // folded from somewhere else (a test, a new game)
    }
  }

  open(g, key) {
    this.remove();
    this.shownKey = key;
    this.folding = false;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const root = el('section', 'gazette');
    root.id = 'gazette';
    root.setAttribute('aria-label', `${g.masthead}, ${g.dateline}`);
    root.dataset.edition = g.id;
    root.dataset.state = reduced ? 'open' : 'landing';

    const page = el('div', 'gz-page');
    // Upper half: the part that swings up and open.
    const upper = el('div', 'gz-half gz-upper');
    const front = el('div', 'gz-face gz-front');
    const mast = el('header', 'gz-mast');
    mast.appendChild(el('div', 'gz-ears', g.price));
    mast.appendChild(el('h1', 'gz-masthead', g.masthead));
    const rightEar = el('div', `gz-ears gz-ears-right${g.ear ? ' has-ear' : ''}`, g.ear || '');
    mast.appendChild(rightEar);
    front.appendChild(mast);
    const rule = el('div', 'gz-dateline');
    rule.appendChild(el('span', '', g.dateline));
    rule.appendChild(el('span', '', g.motto));
    front.appendChild(rule);
    const lead = el('div', 'gz-lead');
    const head = el('div', 'gz-head');
    head.appendChild(el('div', 'gz-kicker', g.kicker));
    head.appendChild(el('h2', 'gz-headline', g.headline));
    lead.appendChild(head);
    const figure = el('figure', 'gz-figure');
    const canvas = el('canvas', 'gz-vignette');
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', g.caption);
    canvas.dataset.vignette = g.vignette;
    drawVignette(canvas, g.vignette);
    figure.appendChild(canvas);
    lead.appendChild(figure);
    const beside = el('div', 'gz-lead-side');
    beside.appendChild(el('p', 'gz-deck', g.deck));
    beside.appendChild(el('p', 'gz-caption', g.caption));
    lead.appendChild(beside);
    front.appendChild(lead);
    upper.appendChild(front);
    // The outside of the fold: what he sees before it opens.
    const back = el('div', 'gz-face gz-back');
    back.appendChild(el('div', 'gz-back-mast', g.masthead));
    back.appendChild(el('div', 'gz-back-date', g.dateline));
    back.appendChild(el('div', 'gz-back-lines'));
    upper.appendChild(back);
    page.appendChild(upper);

    // Lower half: the story and the small items, under the fold.
    const lower = el('div', 'gz-half gz-lower');
    const cols = el('div', 'gz-columns');
    const story = el('div', 'gz-story');
    for (const para of g.body) story.appendChild(el('p', '', para));
    cols.appendChild(story);
    const side = el('aside', 'gz-side');
    for (const item of g.items) {
      const box = el('div', 'gz-item');
      box.appendChild(el('h3', '', item.head));
      box.appendChild(el('p', '', item.body));
      side.appendChild(box);
    }
    if (g.weather) {
      const box = el('div', 'gz-item gz-weather');
      box.appendChild(el('h3', '', 'Weather'));
      box.appendChild(el('p', '', g.weather));
      side.appendChild(box);
    }
    cols.appendChild(side);
    lower.appendChild(cols);
    if (Array.isArray(g.briefs) && g.briefs.length) {
      const briefs = el('div', 'gz-briefs');
      for (const b of g.briefs) {
        const cell = el('div', 'gz-brief');
        cell.appendChild(el('strong', '', b.head));
        cell.appendChild(el('span', '', ` — ${b.body}`));
        briefs.appendChild(cell);
      }
      lower.appendChild(briefs);
    }
    const foot = el('footer', 'gz-foot');
    this.timerText = el('span', 'gz-timer-text', '');
    foot.appendChild(this.timerText);
    foot.appendChild(el('span', 'gz-hint', g.foldHint));
    const track = el('div', 'gz-timer');
    this.timerFill = el('i', 'gz-timer-fill');
    track.appendChild(this.timerFill);
    foot.appendChild(track);
    lower.appendChild(foot);
    page.appendChild(lower);
    root.appendChild(page);

    root.addEventListener('click', () => this.fold(false));
    this.onKey = (e) => {
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
        if (this.fold(false)) e.preventDefault();
      }
    };
    window.addEventListener('keydown', this.onKey);

    this.host.appendChild(root);
    this.root = root;
    // Now that it has a size on screen, draw the picture again dot for dot.
    const shown = canvas.clientWidth * (window.devicePixelRatio || 1);
    if (shown > 0) drawVignette(canvas, g.vignette, shown);
    this.label = g.timerLabel;
    this.readMs = g.readSeconds * 1000;
    this.guardMs = g.foldGuardMs;
    this.left = this.readMs;
    this.openedAt = performance.now();
    this.lastFrame = null;
    this.hooks.onChange?.(true);
    this.hooks.sfx?.('paper');
    this.paintTimer();

    // Land folded, then swing open. (Two frames apart so the browser sees both states.)
    if (!reduced) {
      requestAnimationFrame(() => requestAnimationFrame(() => {
        if (this.root === root) root.dataset.state = 'open';
      }));
    }
    const loop = (now) => {
      if (this.root !== root) return;
      this.raf = requestAnimationFrame(loop);
      // The ten seconds are reading time: they do not run while the tab is hidden.
      if (this.lastFrame !== null && !document.hidden && !this.folding) {
        this.left -= Math.min(250, now - this.lastFrame);
        this.paintTimer();
        if (this.left <= 0) this.fold(true);
      }
      this.lastFrame = now;
    };
    this.raf = requestAnimationFrame(loop);
  }

  paintTimer() {
    if (!this.root) return;
    const frac = Math.max(0, Math.min(1, this.left / Math.max(1, this.readMs)));
    this.timerFill.style.transform = `scaleX(${frac.toFixed(4)})`;
    const seconds = Math.max(0, Math.ceil(this.left / 1000));
    const text = (this.label || '').replace('{seconds}', String(seconds));
    if (this.timerText.textContent !== text) this.timerText.textContent = text;
    this.root.dataset.secondsLeft = String(seconds);
  }

  // Folds the paper away. A click in the first moments is ignored (it was probably meant for the sheet).
  fold(timedOut) {
    if (!this.root || this.folding) return false;
    if (!timedOut && performance.now() - this.openedAt < this.guardMs) return false;
    this.folding = true;
    const root = this.root;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    this.hooks.sfx?.('paper');
    if (reduced) {
      this.finish();
      return true;
    }
    root.dataset.state = 'folding';
    this.foldTimer = setTimeout(() => this.finish(), 520);
    return true;
  }

  // Straight back to the spreadsheet with no animation (tests, and anything that cannot wait).
  foldNow() {
    if (!this.root) return false;
    this.finish();
    return true;
  }

  finish() {
    this.remove();
    this.engine.foldGazette();
  }

  remove() {
    if (this.foldTimer) clearTimeout(this.foldTimer);
    this.foldTimer = null;
    if (this.raf !== null) cancelAnimationFrame(this.raf);
    this.raf = null;
    if (this.onKey) window.removeEventListener('keydown', this.onKey);
    this.onKey = null;
    const had = Boolean(this.root);
    if (this.root) this.root.remove();
    this.root = null;
    this.folding = false;
    if (had) this.hooks.onChange?.(false);
  }
}
