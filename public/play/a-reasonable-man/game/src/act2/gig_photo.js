// Post-gig instant snapshot card (2B 16-bit SNES/Genesis pixel vignettes) + quiet persistent marks strip.
// All captions, extra time costs, marks, and UI labels come from data/act2.json.

import { formatMoney } from './engine.js';

export const GIG_SCENE_KEYS = [
  'gravel_level',
  'divorce_speech',
  'freezer_spaghetti',
  'clawfoot_tub',
  'train_set',
  'culvert_copper',
  'retirement_party',
  'before_photo',
];

const PW = 160;
const PH = 120;

const BAYER2 = [
  [0, 2],
  [3, 1],
];

const PAL = {
  ink: [10, 13, 20],
  slateDk: [22, 27, 41],
  slate: [39, 48, 68],
  slateLt: [62, 76, 102],
  steelDk: [63, 76, 99],
  steel: [110, 128, 153],
  steelLt: [159, 178, 202],
  edge: [217, 227, 238],
  amberDk: [108, 57, 35],
  amber: [176, 100, 56],
  amberLt: [240, 170, 90],
  gold: [255, 216, 114],
  cream: [255, 248, 216],
  cyanDk: [34, 82, 94],
  cyan: [110, 203, 208],
  cyanLt: [164, 238, 240],
  redDk: [92, 26, 21],
  red: [143, 45, 36],
  redLt: [185, 68, 55],
  greenDk: [35, 58, 46],
  green: [68, 106, 82],
  greenLt: [112, 154, 118],
  skinDk: [168, 114, 78],
  skin: [214, 158, 114],
  shirtDk: [64, 82, 104],
  shirt: [98, 122, 148],
  shirtLt: [134, 158, 182],
  woodDk: [74, 48, 30],
  wood: [122, 82, 48],
  woodLt: [166, 116, 68],
  waterDk: [20, 44, 62],
  water: [42, 78, 102],
};

function ditherPick(x, y, t, stops) {
  const c = Math.max(0, Math.min(0.9999, t)) * (stops.length - 1);
  const i = Math.floor(c);
  const f = c - i;
  const th = (BAYER2[y & 1][x & 1] + 0.5) / 4;
  return stops[Math.min(stops.length - 1, i + (f > th ? 1 : 0))];
}

function makeRng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (Math.imul(a, 1664525) + 1013904223) >>> 0;
    return a / 4294967296;
  };
}

class SnapBuf {
  constructor() {
    this.data = new Uint8ClampedArray(PW * PH * 4);
  }

  px(x, y, col) {
    x |= 0;
    y |= 0;
    if (x < 0 || y < 0 || x >= PW || y >= PH) return;
    const i = (y * PW + x) << 2;
    this.data[i] = col[0];
    this.data[i + 1] = col[1];
    this.data[i + 2] = col[2];
    this.data[i + 3] = 255;
  }

  rect(x, y, w, h, col) {
    const x0 = Math.max(0, Math.round(x));
    const y0 = Math.max(0, Math.round(y));
    const x1 = Math.min(PW, Math.round(x + w));
    const y1 = Math.min(PH, Math.round(y + h));
    for (let py = y0; py < y1; py++) {
      for (let px = x0; px < x1; px++) this.px(px, py, col);
    }
  }

  box(x, y, w, h, fill, border = PAL.ink) {
    this.rect(x, y, w, h, fill);
    if (border) {
      this.line(x, y, x + w - 1, y, border);
      this.line(x + w - 1, y, x + w - 1, y + h - 1, border);
      this.line(x + w - 1, y + h - 1, x, y + h - 1, border);
      this.line(x, y + h - 1, x, y, border);
    }
  }

  dither(x, y, w, h, stops, tFn) {
    const x0 = Math.max(0, Math.round(x));
    const y0 = Math.max(0, Math.round(y));
    const x1 = Math.min(PW, Math.round(x + w));
    const y1 = Math.min(PH, Math.round(y + h));
    for (let py = y0; py < y1; py++) {
      for (let px = x0; px < x1; px++) {
        this.px(px, py, ditherPick(px, py, tFn(px, py), stops));
      }
    }
  }

  line(x0, y0, x1, y1, col) {
    let ix0 = Math.round(x0);
    let iy0 = Math.round(y0);
    const ix1 = Math.round(x1);
    const iy1 = Math.round(y1);
    const dx = Math.abs(ix1 - ix0);
    const dy = -Math.abs(iy1 - iy0);
    const sx = ix0 < ix1 ? 1 : -1;
    const sy = iy0 < iy1 ? 1 : -1;
    let err = dx + dy;
    for (let guard = 0; guard < 400; guard++) {
      this.px(ix0, iy0, col);
      if (ix0 === ix1 && iy0 === iy1) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; ix0 += sx; }
      if (e2 <= dx) { err += dx; iy0 += sy; }
    }
  }

  disc(cx, cy, r, col) {
    const r2 = r * r;
    for (let dy = -Math.ceil(r); dy <= Math.ceil(r); dy++) {
      for (let dx = -Math.ceil(r); dx <= Math.ceil(r); dx++) {
        if (dx * dx + dy * dy <= r2) this.px(Math.round(cx + dx), Math.round(cy + dy), col);
      }
    }
  }

  /** Quiet standing man silhouette in blue-gray work shirt at (x, yFoot). */
  man(x, yFoot, { tie = false, shirtless = false } = {}) {
    // Boots & work pants
    this.box(x - 4, yFoot - 12, 3, 12, PAL.slateDk);
    this.box(x + 1, yFoot - 12, 3, 12, PAL.slateDk);
    // Torso
    this.box(x - 5, yFoot - 24, 10, 12, shirtless ? PAL.skin : PAL.shirt);
    if (!shirtless) {
      this.rect(x - 4, yFoot - 23, 3, 9, PAL.shirtLt);
      this.rect(x + 2, yFoot - 19, 2, 3, PAL.shirtDk); // chest pocket
      if (tie) {
        this.rect(x - 1, yFoot - 23, 2, 8, PAL.red);
        this.px(x - 1, yFoot - 15, PAL.redDk);
      }
    }
    // Arms
    this.box(x - 7, yFoot - 23, 2, 10, shirtless ? PAL.skinDk : PAL.shirtDk);
    this.box(x + 5, yFoot - 23, 2, 10, shirtless ? PAL.skinDk : PAL.shirt);
    this.rect(x - 7, yFoot - 14, 2, 2, PAL.skin);
    this.rect(x + 5, yFoot - 14, 2, 2, PAL.skin);
    // Head & short neat hair
    this.box(x - 4, yFoot - 32, 8, 8, PAL.skin);
    this.rect(x - 4, yFoot - 33, 8, 3, PAL.slateDk);
    this.px(x - 2, yFoot - 29, PAL.ink);
    this.px(x + 1, yFoot - 29, PAL.ink);
    this.line(x - 1, yFoot - 26, x + 1, yFoot - 26, PAL.skinDk);
  }
}

const SCENES = {
  gravel_level(b) {
    // Late sunset over Rt. 9 driveway
    b.dither(0, 0, PW, 62, [PAL.slate, PAL.amberDk, PAL.amber, PAL.amberLt], (x, y) => y / 62);
    // Pine ridge & neighbor house with porch light
    b.rect(0, 52, PW, 12, PAL.slateDk);
    b.box(106, 36, 40, 26, PAL.slate);
    b.line(104, 36, 126, 24, PAL.ink);
    b.line(126, 24, 148, 36, PAL.ink);
    b.box(116, 44, 9, 8, PAL.gold); // lit window watching driveway
    // Gravel drive (dithered pebbles)
    b.dither(0, 62, PW, 58, [PAL.steelDk, PAL.steel, PAL.steelLt], (x, y) => 0.35 + ((y - 62) / 58) * 0.45);
    const rng = makeRng(11);
    for (let i = 0; i < 180; i++) {
      b.px(Math.floor(rng() * PW), 64 + Math.floor(rng() * 54), rng() > 0.5 ? PAL.slateDk : PAL.edge);
    }
    b.line(0, 62, PW - 1, 62, PAL.ink);
    // Aluminum folding lawn chair on gravel + man standing squarely on it
    b.box(50, 74, 20, 3, PAL.cyan);
    b.line(52, 77, 50, 92, PAL.edge);
    b.line(68, 77, 70, 92, PAL.edge);
    b.line(50, 63, 50, 74, PAL.edge);
    b.man(60, 74);
  },

  divorce_speech(b) {
    // Rainy windshield looking out at Feed & Seed neon sign from parked sedan
    b.dither(0, 0, PW, 68, [PAL.slateDk, PAL.slate, PAL.cyanDk], (x, y) => y / 68);
    // Distant Feed & Seed storefront
    b.box(22, 24, 116, 34, PAL.slate);
    b.box(44, 16, 72, 10, PAL.amberDk);
    b.rect(48, 19, 64, 4, PAL.gold);
    // Rain streaks on glass
    const rng = makeRng(29);
    for (let i = 0; i < 48; i++) {
      const rx = Math.floor(rng() * PW);
      const ry = Math.floor(rng() * 64);
      b.line(rx, ry, rx - 1, ry + 5, PAL.cyanLt);
    }
    // Car windshield frame & A-pillars
    b.rect(0, 0, 12, PH, PAL.ink);
    b.rect(PW - 12, 0, 12, PH, PAL.ink);
    b.rect(0, 0, PW, 8, PAL.ink);
    // Rearview mirror with green pine air freshener
    b.box(70, 8, 20, 7, PAL.slateDk);
    b.line(80, 15, 80, 22, PAL.ink);
    b.box(77, 22, 6, 8, PAL.green);
    // Dashboard & glovebox
    b.dither(0, 66, PW, 54, [PAL.slateDk, PAL.slate], (x, y) => (y - 66) / 54);
    b.line(0, 66, PW - 1, 66, PAL.ink);
    b.box(92, 78, 46, 22, PAL.steelDk); // glovebox you stared at
    b.rect(110, 82, 10, 3, PAL.steelLt);
    // Steering wheel left
    b.disc(34, 88, 17, PAL.ink);
    b.disc(34, 88, 13, PAL.slate);
    // Instant photo of canoe clipped on dash
    b.box(64, 72, 16, 13, PAL.edge);
    b.rect(66, 74, 12, 7, PAL.cyanDk);
    b.line(68, 78, 76, 78, PAL.amberLt);
  },

  freezer_spaghetti(b) {
    // Garage under one bare tungsten bulb
    b.dither(0, 0, PW, 84, [PAL.amberLt, PAL.amber, PAL.slateDk], (x, y) => Math.hypot((x - 80) * 0.65, y - 14) / 86);
    b.line(80, 0, 80, 10, PAL.ink);
    b.disc(80, 12, 3, PAL.cream);
    // Concrete floor
    b.dither(0, 84, PW, 36, [PAL.slate, PAL.steelDk], (x, y) => (y - 84) / 36);
    b.line(0, 84, PW - 1, 84, PAL.ink);
    // White chest freezer against wall
    b.box(14, 48, 46, 36, PAL.edge);
    b.line(15, 55, 58, 55, PAL.steel);
    // Mounted oars on garage wall (the boat is not here)
    b.line(98, 28, 146, 22, PAL.woodLt);
    b.box(134, 20, 14, 6, PAL.wood);
    // Two men on milk crates, one shirtless with folded shirt in lap holding foil tray
    b.box(74, 72, 16, 12, PAL.steelDk);
    b.man(82, 72, { shirtless: true });
    b.box(76, 61, 10, 4, PAL.shirt); // folded shirt on knees
    b.box(85, 57, 9, 4, PAL.edge); // aluminum spaghetti tray
    b.rect(87, 58, 5, 2, PAL.redLt);
    b.box(116, 72, 16, 12, PAL.amberDk);
    b.man(124, 72);
  },

  clawfoot_tub(b) {
    // Narrow stairwell landing, steep stairs, no eye contact
    b.dither(0, 0, PW, PH, [PAL.slateDk, PAL.slate, PAL.amberDk], (x, y) => (x + y) / (PW + PH));
    // Stair steps climbing left-to-right
    for (let i = 0; i < 6; i++) {
      const sx = 18 + i * 20;
      const sy = 104 - i * 11;
      b.box(sx, sy, 22, 120 - sy, PAL.woodDk);
      b.rect(sx, sy, 22, 3, PAL.woodLt);
    }
    // White cast-iron clawfoot tub tilted up the stairs
    b.box(46, 46, 68, 22, PAL.edge);
    b.rect(48, 48, 64, 5, PAL.cream);
    // Brass claw feet sticking out at the low end
    b.box(48, 68, 5, 6, PAL.gold);
    b.box(105, 68, 5, 6, PAL.gold);
    // Man at the low end staring straight down at the claws
    b.man(36, 94);
    b.man(122, 54);
  },

  train_set(b) {
    // Basement under cool fluorescent lamp
    b.dither(0, 0, PW, 86, [PAL.slateDk, PAL.slate, PAL.cyanDk], (x, y) => 1 - y / 86);
    b.box(48, 8, 64, 5, PAL.cyanLt); // shop tube
    b.dither(0, 86, PW, 34, [PAL.slateDk, PAL.steelDk], (x, y) => (y - 86) / 34);
    // Plywood train table
    b.box(28, 60, 104, 14, PAL.greenDk);
    b.rect(30, 60, 100, 8, PAL.green);
    b.box(32, 74, 4, 24, PAL.woodDk);
    b.box(124, 74, 4, 24, PAL.woodDk);
    // Tiny plaster mountain & post office
    b.box(94, 42, 26, 18, PAL.steelLt);
    b.rect(99, 44, 16, 10, PAL.steel);
    b.box(54, 49, 14, 11, PAL.red);
    b.rect(57, 52, 8, 5, PAL.gold);
    // Oval track
    b.line(38, 64, 122, 64, PAL.ink);
    b.line(38, 66, 122, 66, PAL.edge);
    // Folding chair in foreground
    b.man(18, 102);
  },

  culvert_copper(b) {
    // Dusk over County Rd 4 culvert
    b.dither(0, 0, PW, 54, [PAL.slateDk, PAL.slate, PAL.amberDk], (x, y) => y / 54);
    // Culvert concrete embankment & round pipe mouth
    b.dither(0, 44, PW, 30, [PAL.slate, PAL.steelDk], (x, y) => (y - 44) / 30);
    b.disc(80, 62, 20, PAL.steel);
    b.disc(80, 62, 16, PAL.ink);
    // Flooded dusk creek water
    b.dither(0, 72, PW, 48, [PAL.waterDk, PAL.water, PAL.cyanDk], (x, y) => ((y - 72) / 48) * 0.7);
    b.line(0, 72, PW - 1, 72, PAL.ink);
    // Man standing waist-deep in culvert mouth holding copper coil
    b.man(80, 84);
    b.box(85, 68, 9, 7, PAL.amberLt); // copper coil
    // Other man on bank shining flashlight on himself
    b.man(132, 72);
    b.disc(128, 54, 6, PAL.gold);
  },

  retirement_party(b) {
    // Grange Hall: big empty room, banner, sixty chairs, one sheet cake
    b.dither(0, 0, PW, 82, [PAL.amberDk, PAL.slate, PAL.amber], (x, y) => 0.4 + Math.sin(x * 0.04) * 0.2);
    // Wall banner
    b.box(28, 14, 104, 14, PAL.cream);
    b.rect(34, 19, 92, 4, PAL.amberDk);
    // Floor
    b.dither(0, 82, PW, 38, [PAL.woodDk, PAL.wood], (x, y) => (y - 82) / 38);
    b.line(0, 82, PW - 1, 82, PAL.ink);
    // Rows of empty folding chairs
    for (let cx = 12; cx <= 140; cx += 14) {
      if (cx > 50 && cx < 108) continue;
      b.box(cx, 72, 8, 12, PAL.steelDk);
      b.line(cx, 66, cx, 72, PAL.steelLt);
    }
    // Long white-draped table with huge frosted sheet cake
    b.box(48, 68, 64, 24, PAL.edge);
    b.box(62, 60, 36, 9, PAL.cream);
    b.rect(64, 62, 32, 3, PAL.redLt); // frosting rose & lettering
    // You in a tie, and the retiree beside the cake
    b.man(42, 92, { tie: true });
    b.man(118, 92, { tie: true });
  },

  before_photo(b) {
    // Pull-down gray studio backdrop, strobe umbrella, front work-shirt portrait
    b.dither(0, 0, PW, PH, [PAL.slateDk, PAL.steelDk, PAL.steel], (x, y) => Math.max(0, 1 - Math.hypot(x - 80, y - 54) / 76));
    // Studio backdrop roller bar
    b.box(18, 10, 124, 5, PAL.steelLt);
    b.box(22, 15, 116, 95, PAL.steel);
    b.dither(22, 15, 116, 95, [PAL.steelDk, PAL.steel, PAL.steelLt], (x, y) => Math.max(0, 1 - Math.hypot(x - 80, y - 56) / 68));
    // Strobe umbrella left
    b.line(18, 22, 18, 112, PAL.ink);
    b.box(10, 18, 18, 12, PAL.cream);
    // Centered chest-up work shirt portrait (deadpan, unsmiling)
    b.box(50, 68, 60, 42, PAL.shirt);
    b.rect(53, 70, 16, 38, PAL.shirtLt);
    b.box(85, 80, 16, 12, PAL.shirtDk);
    b.box(86, 74, 14, 5, PAL.cream); // name patch
    // Collar & undershirt
    b.box(71, 66, 18, 10, PAL.cream);
    // Head
    b.box(66, 30, 28, 36, PAL.skin);
    b.rect(66, 26, 28, 10, PAL.slateDk);
    b.rect(65, 36, 4, 14, PAL.steel); // graying temples
    b.rect(91, 36, 4, 14, PAL.steel);
    b.rect(72, 43, 5, 3, PAL.ink);
    b.rect(83, 43, 5, 3, PAL.ink);
    b.line(74, 56, 86, 56, PAL.skinDk); // level, unsmiling mouth
  },
};

export function paintGigScene(ctx, sceneKey) {
  if (!ctx) return;
  const buf = new SnapBuf();
  const painter = SCENES[sceneKey] || SCENES.before_photo;
  painter(buf);

  if (typeof document !== 'undefined') {
    const off = document.createElement('canvas');
    off.width = PW;
    off.height = PH;
    const octx = off.getContext('2d');
    const img = octx.createImageData(PW, PH);
    img.data.set(buf.data);
    octx.putImageData(img, 0, 0);
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.drawImage(off, 0, 0, PW, PH, 0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.restore();
  }
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = String(text);
  return node;
}

export class GigPhotoView {
  constructor(overlayEl, marksEl, engine) {
    this.overlayEl = overlayEl;
    this.marksEl = marksEl;
    this.engine = engine;
    this.lastPhotoKey = null;
    this.lastMarksKey = null;

    if (this.overlayEl) {
      this.overlayEl.addEventListener('click', (e) => {
        if (e.target === this.overlayEl || e.target.closest('[data-action="dismiss-photo"]')) {
          this.engine.dismissPhoto();
        }
      });
    }
  }

  render(state, engine) {
    this.engine = engine;
    this.renderOverlay(state, engine);
    this.renderMarks(state, engine);
  }

  renderOverlay(state, engine) {
    const elRoot = this.overlayEl;
    if (!elRoot) return;
    const photo = state.pendingPhoto;
    if (!photo) {
      if (!elRoot.classList.contains('hidden')) elRoot.classList.add('hidden');
      this.lastPhotoKey = null;
      return;
    }

    const key = `${photo.gigId}|${photo.scene}`;
    elRoot.classList.remove('hidden');
    if (key === this.lastPhotoKey) return;
    this.lastPhotoKey = key;

    const ui = engine.data.classifieds?.gigs?.photoUi || {};
    const timeText = String(ui.timeNote || '+{minutes} min').replace('{minutes}', String(photo.extraMinutes || 0));

    const card = el('div', 'gig-photo-card');
    const head = el('div', 'gig-photo-head');
    head.appendChild(el('span', 'gig-photo-kicker', ui.heading || 'Afterward'));
    if (photo.where) head.appendChild(el('span', 'gig-photo-where', photo.where));
    head.appendChild(el('span', 'gig-photo-cash', `+${formatMoney(photo.cash)}`));

    const frame = el('div', 'gig-photo-frame');
    const canvas = document.createElement('canvas');
    canvas.width = PW;
    canvas.height = PH;
    canvas.className = 'gig-photo-canvas';
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', photo.caption || photo.title || '');
    paintGigScene(canvas.getContext('2d'), photo.scene);
    frame.appendChild(canvas);

    const caption = el('p', 'gig-photo-caption', photo.caption || '');

    const cons = el('div', 'gig-photo-consequences');
    if (photo.extraMinutes > 0) {
      cons.appendChild(el('span', 'gig-photo-pill is-time', timeText));
    }
    if (photo.mark) {
      const markRow = el('div', 'gig-photo-mark');
      markRow.appendChild(el('span', 'gig-photo-mark-label', `${ui.markLabel || 'Stays with you'}: `));
      markRow.appendChild(el('strong', '', photo.mark.label));
      if (photo.mark.note) markRow.appendChild(el('span', 'gig-photo-mark-note', ` — ${photo.mark.note}`));
      cons.appendChild(markRow);
    }

    const foot = el('div', 'gig-photo-foot');
    const dismiss = el('button', 'btn-98 gig-photo-dismiss', ui.dismissLabel || 'Set it on the counter');
    dismiss.type = 'button';
    dismiss.dataset.action = 'dismiss-photo';
    foot.appendChild(dismiss);

    card.append(head, frame, caption, cons, foot);
    elRoot.replaceChildren(card);
    dismiss.focus({ preventScroll: true });
  }

  renderMarks(state, engine) {
    const strip = this.marksEl;
    if (!strip) return;
    const marks = state.marks || [];
    const key = marks.map((m) => m.id).join('|');
    if (key === this.lastMarksKey) return;
    this.lastMarksKey = key;

    if (!marks.length) {
      strip.classList.add('hidden');
      strip.replaceChildren();
      return;
    }

    const ui = engine.data.classifieds?.gigs?.photoUi || {};
    strip.classList.remove('hidden');
    strip.replaceChildren();
    strip.appendChild(el('span', 'marks-strip-label', `${ui.marksHeading || 'Kept from odd jobs'}:`));
    for (const m of marks) {
      const chip = el('span', 'mark-chip', m.label);
      if (m.note) chip.title = m.note;
      strip.appendChild(chip);
    }
  }
}
