// Act 2 room view: a small walkable room in the manner of late-1980s point-and-click adventures.
//
// Everything is drawn procedurally into a low-res buffer (data/act2_rooms.json -> buffer, 320x240)
// and scaled up, so there are no image files. Rooms, hotspot placement, walkable floor, and art
// parameters all come from data/act2_rooms.json; this file only knows how to paint named kinds of
// art ("consoleTv", "skillet", ...). No item ids are hardcoded here.
//
// Public contract (main.js and tests depend on it):
//
//   new RoomView(container, roomsData, { onInteract(itemId) })
//   render(state, engine)        called on every engine emit; cheap and idempotent
//   getHotspotCenter(itemId)     -> { x, y } client coords that hit the item's hotspot in the
//                                   current room, or null if the item is not in this room
//   container.dataset.room       current room id
//
// A click on a hotspot walks the man there and then calls onInteract(itemId). A click on bare floor
// just walks there. Interactive things are deliberately drawn as ordinary scenery: the only
// affordance is the mouse cursor changing over a hotspot.

/* ------------------------------------------------------------------------------------------------
 * Small utilities
 * ---------------------------------------------------------------------------------------------- */

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Multiply a #rrggbb colour's brightness (f < 1 darker, f > 1 lighter). */
function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const c = (v) => Math.max(0, Math.min(255, Math.round(v * f)));
  const r = c((n >> 16) & 255), g = c((n >> 8) & 255), b = c(n & 255);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const BAYER2 = [
  [0, 2],
  [3, 1],
];

// 3x5 pixel font (rows top to bottom, 3 bits each).
const FONT = {
  A: '010101111101101', B: '110101110101110', C: '011100100100011', D: '110101101101110',
  E: '111100110100111', F: '111100110100100', G: '011100101101011', H: '101101111101101',
  I: '111010010010111', J: '001001001101010', K: '101101110101101', L: '100100100100111',
  M: '101111111101101', N: '101111111111101', O: '111101101101111', P: '110101110100100',
  Q: '010101101111011', R: '110101110101101', S: '011100010001110', T: '111010010010010',
  U: '101101101101111', V: '101101101101010', W: '101101111111101', X: '101101010101101',
  Y: '101101010010010', Z: '111001010100111',
  0: '111101101101111', 1: '010110010010111', 2: '110001010100111', 3: '110001010001110',
  4: '101101111001001', 5: '111100110001110', 6: '011100111101111', 7: '111001010010010',
  8: '111101111101111', 9: '111101111001110',
  '·': '000000010000000', '.': '000000000000010', ':': '000010000010000', '-': '000000111000000',
  '&': '010101010101011',
};
// Glyphs that are not three pixels wide (rows top to bottom).
const FONT_WIDE = {
  M: ['10001', '11011', '10101', '10001', '10001'],
  W: ['10001', '10001', '10101', '10101', '01010'],
  N: ['1001', '1101', '1011', '1001', '1001'],
  I: ['1', '1', '1', '1', '1'],
  '·': ['0', '0', '1', '0', '0'],
  ' ': ['00', '00', '00', '00', '00'],
};

function glyphRows(ch) {
  if (FONT_WIDE[ch]) return FONT_WIDE[ch];
  const bits = FONT[ch];
  if (!bits) return FONT_WIDE[' '];
  return [0, 3, 6, 9, 12].map((i) => bits.slice(i, i + 3));
}

function textWidth(str) {
  let w = 0;
  for (const ch of String(str).toUpperCase()) w += glyphRows(ch)[0].length + 1;
  return Math.max(0, w - 1);
}

/** Pixel-exact drawing helpers over a 2D context (no anti-aliased shapes anywhere). */
class Pix {
  constructor(ctx, w, h) {
    this.c = ctx;
    this.W = w;
    this.H = h;
  }

  r(x, y, w, h, col) {
    w = Math.round(w); h = Math.round(h);
    if (w <= 0 || h <= 0) return;
    this.c.fillStyle = col;
    this.c.fillRect(Math.round(x), Math.round(y), w, h);
  }

  p(x, y, col) { this.r(x, y, 1, 1, col); }
  hl(x, y, w, col) { this.r(x, y, w, 1, col); }
  vl(x, y, h, col) { this.r(x, y, 1, h, col); }

  frame(x, y, w, h, col) {
    this.hl(x, y, w, col); this.hl(x, y + h - 1, w, col);
    this.vl(x, y, h, col); this.vl(x + w - 1, y, h, col);
  }

  line(x0, y0, x1, y1, col) {
    x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    this.c.fillStyle = col;
    for (let guard = 0; guard < 2000; guard++) {
      this.c.fillRect(x0, y0, 1, 1);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x0 += sx; }
      if (e2 <= dx) { err += dx; y0 += sy; }
    }
  }

  /** Scanline polygon fill. Vertices are pixel-corner coordinates. */
  poly(pts, col) {
    let minY = Infinity, maxY = -Infinity;
    for (const pt of pts) { if (pt[1] < minY) minY = pt[1]; if (pt[1] > maxY) maxY = pt[1]; }
    const ya = Math.max(0, Math.ceil(minY - 0.5)), yb = Math.min(this.H - 1, Math.floor(maxY - 0.5));
    this.c.fillStyle = col;
    const n = pts.length;
    for (let y = ya; y <= yb; y++) {
      const sy = y + 0.5;
      const xs = [];
      for (let i = 0; i < n; i++) {
        const a = pts[i], b = pts[(i + 1) % n];
        if ((a[1] <= sy && b[1] > sy) || (b[1] <= sy && a[1] > sy)) {
          xs.push(a[0] + ((sy - a[1]) / (b[1] - a[1])) * (b[0] - a[0]));
        }
      }
      xs.sort((p, q) => p - q);
      for (let i = 0; i + 1 < xs.length; i += 2) {
        const xa = Math.round(xs[i]), xb = Math.round(xs[i + 1]);
        if (xb > xa) this.c.fillRect(xa, y, xb - xa, 1);
      }
    }
  }

  /** Filled ellipse centred on pixel (cx, cy) with radii rx, ry. */
  ell(cx, cy, rx, ry, col) {
    this.c.fillStyle = col;
    for (let dy = -ry; dy <= ry; dy++) {
      const t = dy / (ry + 0.5);
      const half = Math.round(rx * Math.sqrt(Math.max(0, 1 - t * t)));
      this.c.fillRect(Math.round(cx - half), Math.round(cy + dy), half * 2 + 1, 1);
    }
  }

  /** 1px ellipse outline. */
  ring(cx, cy, rx, ry, col) {
    this.c.fillStyle = col;
    const steps = Math.max(12, Math.ceil((rx + ry) * 4));
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      this.c.fillRect(Math.round(cx + Math.cos(a) * rx), Math.round(cy + Math.sin(a) * ry), 1, 1);
    }
  }

  /** Checkerboard dither of one colour over whatever is underneath. */
  dith(x, y, w, h, col, phase = 0) {
    this.c.fillStyle = col;
    for (let j = 0; j < h; j++) for (let i = (j + phase + x + y) & 1; i < w; i += 2) this.c.fillRect(x + i, y + j, 1, 1);
  }

  /** 2x2 Bayer ordered dithered blend between colA and colB at factor t (0..1 or (px, py) => 0..1). */
  bayer2(x, y, w, h, colA, colB, t) {
    const x0 = Math.max(0, Math.round(x));
    const y0 = Math.max(0, Math.round(y));
    const x1 = Math.min(this.W, Math.round(x + w));
    const y1 = Math.min(this.H, Math.round(y + h));
    const fn = typeof t === 'function' ? t : () => t;
    for (let py = y0; py < y1; py++) {
      const row = BAYER2[py & 1];
      for (let px = x0; px < x1; px++) {
        const thr = (row[px & 1] + 0.5) / 4;
        this.c.fillStyle = fn(px, py) > thr ? colB : colA;
        this.c.fillRect(px, py, 1, 1);
      }
    }
  }

  /** Elliptical 2x2 Bayer-dithered light spill. */
  ditherGlow(cx, cy, rx, ry, col, strength = 0.65) {
    const x0 = Math.max(0, Math.floor(cx - rx));
    const x1 = Math.min(this.W - 1, Math.ceil(cx + rx));
    const y0 = Math.max(0, Math.floor(cy - ry));
    const y1 = Math.min(this.H - 1, Math.ceil(cy + ry));
    const rx2 = Math.max(1, rx * rx);
    const ry2 = Math.max(1, ry * ry);
    this.c.fillStyle = col;
    for (let py = y0; py <= y1; py++) {
      const row = BAYER2[py & 1];
      const dy = py - cy;
      for (let px = x0; px <= x1; px++) {
        const dx = px - cx;
        const d2 = (dx * dx) / rx2 + (dy * dy) / ry2;
        if (d2 >= 1) continue;
        const falloff = (1 - Math.sqrt(d2)) * strength;
        if (falloff > (row[px & 1] + 0.5) / 4) this.c.fillRect(px, py, 1, 1);
      }
    }
  }

  /** String sprite: rows of characters, each mapped to a colour ('.' and ' ' are transparent). */
  spr(x, y, rows, pal, { flip = false } = {}) {
    for (let j = 0; j < rows.length; j++) {
      const row = rows[j];
      for (let i = 0; i < row.length; i++) {
        const col = pal[row[i]];
        if (col) this.r(flip ? x + row.length - 1 - i : x + i, y + j, 1, 1, col);
      }
    }
  }

  text(x, y, str, col) {
    let cx = x;
    for (const ch of String(str).toUpperCase()) {
      const rows = glyphRows(ch);
      for (let j = 0; j < rows.length; j++) {
        for (let i = 0; i < rows[j].length; i++) if (rows[j][i] === '1') this.r(cx + i, y + j, 1, 1, col);
      }
      cx += rows[0].length + 1;
    }
    return cx - x - 1;
  }
}

/* ------------------------------------------------------------------------------------------------
 * Room shells (walls, floor, ceiling)
 * ---------------------------------------------------------------------------------------------- */

/** Height on a side wall at screen x that corresponds to height yBack where that wall meets the back wall. */
function wallY(shell, side, x, yBack) {
  const [vx, vy] = shell.vp;
  const edge = side === 'left' ? shell.back[0] : shell.back[2];
  return vy + ((yBack - vy) * (x - vx)) / (edge - vx);
}

function wallQuad(shell, side, xa, xb, ta, tb) {
  return [
    [xa, wallY(shell, side, xa, ta)], [xb, wallY(shell, side, xb, ta)],
    [xb, wallY(shell, side, xb, tb)], [xa, wallY(shell, side, xa, tb)],
  ];
}

function paintWallpaper(g, P, x, y, w, h, tone, x0) {
  const base = tone === 'clean' ? P.wallpaperClean : tone === 'unfaded' ? P.wallpaperUnfaded : P.wallpaper;
  const f = tone === 'clean' ? 1.12 : tone === 'unfaded' ? 0.9 : 1;
  g.r(x, y, w, h, base);
  for (let sx = x0 + 3; sx < x + w; sx += 8) {
    if (sx + 1 >= x) g.r(Math.max(sx, x), y, sx < x ? 1 : Math.min(2, x + w - sx), h, shade(P.wallpaperStripe, f));
  }
  for (let sx = x0 + 7, n = 0; sx < x + w; sx += 8, n++) {
    if (sx < x) continue;
    for (let sy = 30 + (n & 1) * 4; sy < y + h - 1; sy += 8) if (sy >= y) g.p(sx, sy, shade(P.wallpaperMotif, f));
  }
}

function paintPanel(g, P, x, y, w, h, tone, x0) {
  const f = tone === 'unfaded' ? 0.86 : 1;
  g.r(x, y, w, h, shade(P.panel, f));
  for (let sx = x0 + 5; sx < x + w; sx += 9) {
    if (sx < x) continue;
    g.vl(sx, y, h, shade(P.panelDark, f));
    if (sx + 1 < x + w) g.vl(sx + 1, y, h, shade(P.panelLight, f));
  }
}

/** Painted cinder block between xa..xb, ya..yb: pale above the dado line, darker band below it. */
function paintBlocks(g, sh, P, xa, xb, ya, yb, f = 1) {
  const [x0, y0] = sh.back;
  const zones = [[ya, Math.min(yb, sh.band), P.block, P.mortar], [Math.max(ya, sh.band), yb, P.band, P.bandMortar]];
  for (const [za, zb, base, mortar] of zones) {
    if (zb <= za) continue;
    g.r(xa, za, xb - xa, zb - za, shade(base, f));
    for (let y = y0, row = 0; y < zb; y += 8, row++) {
      if (y + 7 >= za && y + 7 < zb) g.hl(xa, y + 7, xb - xa, shade(mortar, f));
      const top = Math.max(za, y), bot = Math.min(zb, y + 7);
      if (bot <= top) continue;
      for (let x = x0 + (row & 1 ? 8 : 0); x < xb; x += 16) if (x >= xa) g.vl(x, top, bot - top, shade(mortar, f));
    }
  }
}

const SHELL = {
  livingRoom(g, room) {
    const sh = room.shell, P = sh.palette;
    const [x0, y0, x1, y1] = sh.back;
    const rail = sh.rail, W = g.W, H = g.H, side = P.sideShade || 0.85;

    g.bayer2(0, 0, W, y0, P.ceilingShade, P.ceiling, (_px, py) => clamp(py / Math.max(1, y0), 0, 1));
    g.r(0, y0, W, H - y0, P.ceiling);
    g.r(x0, y0 - 2, x1 - x0, 2, P.ceilingShade);

    // Clean 16-bit Bayer-dithered plush carpet with warm center tungsten pool & woven pile bands
    g.bayer2(0, y1, W, H - y1, P.carpetDark, P.carpet, (px, py) => {
      const edge = 1 - Math.abs(px - 156) / 172;
      const depth = clamp((py - y1) / Math.max(1, (H - y1) * 0.55), 0, 1);
      return clamp(edge * 0.48 + depth * 0.52, 0, 1);
    });
    for (let py = y1 + 4; py < H; py += 6) {
      g.dith(0, py, W, 1, P.carpetLight);
    }
    g.ditherGlow(164, 152, 74, 42, 'rgba(240, 170, 90, 0.14)', 0.9);
    g.ditherGlow(272, 126, 26, 14, 'rgba(110, 203, 208, 0.12)', 0.85);

    // Back wall: wallpaper over a wood-panelled wainscot
    paintWallpaper(g, P, x0, y0, x1 - x0, rail - y0, 'normal', x0);
    g.r(x0, rail, x1 - x0, 2, P.trim);
    g.hl(x0, rail, x1 - x0, shade(P.trim, 1.35));
    g.hl(x0, rail + 2, x1 - x0, shade(P.panelDark, 0.72));
    paintPanel(g, P, x0, rail + 3, x1 - x0, y1 - rail - 3, 'normal', x0);
    g.r(x0, y1 - 3, x1 - x0, 3, P.baseboard);
    g.hl(x0, y1 - 3, x1 - x0, shade(P.baseboard, 1.3));
    g.hl(x0, y1, x1 - x0, shade(P.carpetDark, 0.78));
    g.hl(x0, y0, x1 - x0, P.cove);
    g.hl(x0, y0 + 1, x1 - x0, shade(P.wallpaperMotif, 0.85));

    // Side walls
    for (const s of ['left', 'right']) {
      const xe = s === 'left' ? x0 : x1, xo = s === 'left' ? 0 : W;
      const q = (ta, tb) => [[xo, wallY(sh, s, xo, ta)], [xe, ta], [xe, tb], [xo, wallY(sh, s, xo, tb)]];
      g.poly(q(y0, rail), shade(P.wallpaper, side));
      g.poly(q(rail + 2, y1), shade(P.panel, side));
      const xa = Math.min(xe, xo), xb = Math.max(xe, xo);
      for (let x = xa + 3; x < xb; x += 6) {
        const ya = wallY(sh, s, x, y0), yr = wallY(sh, s, x, rail), yf = wallY(sh, s, x, y1);
        g.vl(x, Math.ceil(ya), Math.floor(yr - ya), shade(P.wallpaperStripe, side));
        g.vl(x, Math.ceil(yr + 2), Math.floor(yf - yr - 2), shade(P.panelDark, side));
      }
      g.poly(q(rail, rail + 2), shade(P.trim, side));
      g.poly(q(y1 - 3, y1), shade(P.baseboard, side));
      g.line(xo, wallY(sh, s, xo, y0), xe, y0, shade(P.cove, 0.82));
      g.line(xo, wallY(sh, s, xo, y1), xe, y1, shade(P.baseboard, 0.72));
      g.vl(s === 'left' ? x0 : x1 - 1, y0, y1 - y0, '#0a0d14');
    }

    // 2B tungsten environmental pools from ceiling fixture & floor lamp corner
    g.ditherGlow(160, 24, 96, 28, 'rgba(240, 170, 90, 0.18)', 0.92);
    g.ditherGlow(150, 138, 44, 24, 'rgba(240, 170, 90, 0.16)', 0.88);
    g.hl(x0, y0, x1 - x0, '#0a0d14');
    g.hl(x0, y1 - 1, x1 - x0, '#0a0d14');
    g.dith(x0, y1, x1 - x0, 3, 'rgba(10, 13, 20, 0.38)');
  },

  shopBay(g, room, k) {
    const sh = room.shell, P = sh.palette;
    const [x0, y0, x1, y1] = sh.back;
    const band = sh.band, W = g.W, H = g.H, side = P.sideShade || 0.78;

    // Dark open ceiling with purlins
    g.r(0, 0, W, H, P.ceiling);
    for (let y = 3; y < y0; y += 7) g.hl(0, y, W, P.ceilingBeam);

    // Oil-stained concrete floor with subtle Bayer shading toward the back wall
    g.bayer2(0, y1, W, H - y1, P.floorDark, P.floor, (_px, py) => clamp((py - y1) / Math.max(1, (H - y1) * 0.45), 0, 1));
    const rnd = mulberry32(29);
    for (let y = y1; y < H; y++) {
      for (let x = (y * 3) & 3; x < W; x += 4) {
        const v = rnd();
        if (v < 0.11) g.p(x + ((v * 40) & 3), y, P.floorDark);
        else if (v > 0.93) g.p(x + ((v * 40) & 3), y, P.floorLight);
      }
    }
    const [vx, vy] = sh.vp;
    for (const xb of [x0 + 62, x0 + 126, x0 + 190]) {
      g.line(xb, y1, xb + ((xb - vx) * (H - vy)) / (y1 - vy) - (xb - vx), H - 1, P.joint);
    }
    g.hl(0, 164, W, P.joint);

    // Back wall: deep slate-navy cinder block with teal dado band
    paintBlocks(g, sh, P, x0, x1, y0, y1);
    g.hl(x0, y0, x1 - x0, '#0a0d14');
    g.hl(x0, band, x1 - x0, shade(P.band, 0.65));
    g.hl(x0, band + 1, x1 - x0, shade(P.band, 1.18));
    // Cool cyan overhead fluorescent wash on upper cinder blocks
    if (!k.lightsOff) {
      for (const [fx, , fw] of sh.fixtures || []) {
        g.ditherGlow(fx + fw * 0.5, y0 + 28, fw * 0.85, 30, 'rgba(110, 203, 208, 0.14)', 0.92);
      }
    }
    // Grime & #0a0d14 ambient seam along floor line
    g.dith(x0, y1 - 4, x1 - x0, 4, 'rgba(10, 13, 20, 0.42)');
    g.hl(x0, y1 - 1, x1 - x0, '#0a0d14');
    g.hl(x0, y1, x1 - x0, P.floorDark);

    for (const s of ['left', 'right']) {
      const xe = s === 'left' ? x0 : x1, xo = s === 'left' ? 0 : W;
      const q = (ta, tb) => [[xo, wallY(sh, s, xo, ta)], [xe, ta], [xe, tb], [xo, wallY(sh, s, xo, tb)]];
      g.poly(q(y0, band), shade(P.block, side));
      g.poly(q(band, y1), shade(P.band, side));
      for (let yb = y0 + 7; yb < y1; yb += 8) {
        g.line(xe, yb, xo, wallY(sh, s, xo, yb), shade(yb < band ? P.mortar : P.bandMortar, side));
      }
      g.line(xe, band, xo, wallY(sh, s, xo, band), shade(P.band, 0.62));
      g.line(xe, y1, xo, wallY(sh, s, xo, y1), '#0a0d14');
      g.vl(s === 'left' ? x0 : x1 - 1, y0, y1 - y0, '#0a0d14');
    }

    // Warm sunset-amber Bayer floor spill pouring in from the open left bay door (act2_b.png)
    const open = 1 - clamp(k.doorT || 0, 0, 1);
    if (open > 0.04) {
      const reachX = Math.round(40 + 88 * open);
      const reachY = Math.round(121 + 42 * open);
      const spillPoly = [[4, 121], [40, 110], [reachX, reachY - 16], [reachX - 28, reachY]];
      g.poly(spillPoly, (px, py) => {
        const u = clamp((px - 8) / Math.max(1, reachX - 8), 0, 1);
        const strength = (1 - u * 0.65) * 0.56 * open;
        return strength > (BAYER2[py & 1][px & 1] + 0.5) / 4 ? 'rgba(240, 170, 90, 0.42)' : null;
      });
    }

    // Fluorescent fixtures
    for (const [fx, fy, fw] of sh.fixtures || []) {
      g.r(fx - 2, fy - 1, fw + 4, 2, P.fixture);
      g.frame(fx - 2, fy - 1, fw + 4, 4, '#0a0d14');
      g.r(fx, fy + 1, fw, 2, k.lightsOff ? P.tubeOff : P.tube);
      if (!k.lightsOff) g.dith(fx - 3, fy + 3, fw + 6, 2, 'rgba(110, 203, 208, 0.45)');
      g.vl(fx + 6, 0, fy - 1, P.ceilingBeam);
      g.vl(fx + fw - 7, 0, fy - 1, P.ceilingBeam);
    }
  },
};

/* ------------------------------------------------------------------------------------------------
 * Art painters. Each takes (g, spec, k): g = Pix, spec = entry from the rooms data (merged with its
 * `gone` override when the item has left), k = { P, shell, blink, count, doorT, lightsOff }.
 * ---------------------------------------------------------------------------------------------- */

const WOOD = '#6e4a2a';

const ART = {
  /* ---------- generic / fallbacks / traces ---------- */

  /** Plain cardboard box: used for any item that has no placement in the rooms data. */
  box(g, s) {
    const w = s.w || 16, h = s.h || 12, x = s.x, y = s.y;
    g.r(x, y - h, w, h, '#a98a5c');
    g.r(x, y - h - 3, w, 3, '#bd9f70');
    g.vl(x + (w >> 1), y - h - 3, 6, '#7e6540');
    g.hl(x, y - 1, w, '#86693f');
    g.vl(x + w - 1, y - h, h, '#8f7347');
  },

  /** Paler rectangle where a picture used to hang, with its nail. */
  paleRect(g, s, k) {
    const w = s.w || 10, h = s.h || 12;
    if (k.P.wallpaper) paintWallpaper(g, k.P, s.x, s.y, w, h, 'clean', k.shell.back[0]);
    else g.r(s.x, s.y, w, h, s.color || shade(k.P.block, 1.1));
    g.p(s.x + (w >> 1), s.y - 3, '#3a3028');
    g.p(s.x + (w >> 1), s.y - 2, '#8a8478');
  },

  /** A patch of wall that is a different colour from the rest (unfaded behind furniture, or cleaner). */
  wallPatch(g, s, k) {
    const P = k.P, sh = k.shell;
    if (P.wallpaper) {
      const rail = sh.rail, yb = s.y + s.h;
      if (s.y < rail) paintWallpaper(g, P, s.x, s.y, s.w, Math.min(yb, rail) - s.y, s.tone, sh.back[0]);
      if (yb > rail + 2) paintPanel(g, P, s.x, rail + 2, s.w, yb - rail - 2, s.tone, sh.back[0]);
    } else {
      paintBlocks(g, sh, P, s.x, s.x + s.w, s.y, Math.min(s.y + s.h, sh.back[3]), s.tone === 'unfaded' ? 0.9 : 1.09);
    }
  },

  /** Four marks where feet or casters stood. */
  dents(g, s, k) {
    const col = s.color || k.P.carpetDent || shade(k.P.floor, 0.6);
    for (const [dx, dy] of [[0, 0], [s.w - 2, 0], [1, s.h - 2], [s.w - 3, s.h - 2]]) {
      g.r(s.x + dx, s.y + dy, 2, 2, col);
      g.hl(s.x + dx, s.y + dy + 2, 2, shade(col, 1.5));
    }
  },

  /** Rectangle of carpet that never saw the sun, plus four dents. */
  carpetPatch(g, s, k) {
    const P = k.P;
    g.r(s.x, s.y, s.w, s.h, P.carpetUnfaded);
    const rnd = mulberry32(s.x * 31 + s.y);
    for (let y = s.y; y < s.y + s.h; y++) {
      for (let x = s.x + (y & 1); x < s.x + s.w; x += 2) {
        const v = rnd();
        if (v < 0.2) g.p(x, y, shade(P.carpetUnfaded, 0.88));
        else if (v > 0.85) g.p(x, y, shade(P.carpetUnfaded, 1.1));
      }
    }
    ART.dents(g, { x: s.x + 1, y: s.y + 1, w: s.w - 2, h: s.h - 2 }, k);
  },

  nail(g, s) {
    g.p(s.x + 6, s.y, '#2f2a26');
    g.p(s.x + 6, s.y + 1, '#8a8478');
  },

  /** A clean oval in the dust. */
  dustOval(g, s) {
    g.ell(s.x + (s.w >> 1), s.y, s.w >> 1, 1, '#a07c50');
  },

  cleanSpot(g, s) {
    g.r(s.x, s.y, s.w, s.h, s.color || '#cfc5ac');
    g.hl(s.x, s.y + s.h - 1, s.w, '#c2b89e');
  },

  /** Where something leaned in a corner: cleaner wall and floor. */
  cleanCorner(g, s, k) {
    paintBlocks(g, k.shell, k.P, s.x, s.x + s.w, s.y, s.y + s.h, 1.09);
    g.r(s.x - 1, s.y + s.h + 1, s.w + 4, 5, k.P.floorClean);
    g.dith(s.x - 1, s.y + s.h + 6, s.w + 4, 1, k.P.floorClean);
    // two round marks where the pipe ends stood
    for (const dx of [2, 8]) {
      g.r(s.x + dx, s.y + s.h + 2, 3, 3, shade(k.P.floor, 0.78));
      g.p(s.x + dx + 1, s.y + s.h + 3, k.P.floorClean);
    }
  },

  lagBolts(g, s) {
    for (const dy of [3, 13]) {
      g.r(s.x + 5, s.y + dy, 2, 2, '#4a4a46');
      g.p(s.x + 5, s.y + dy, '#8c8c86');
      g.vl(s.x + 6, s.y + dy + 2, 3, '#8a6a4c');
    }
  },

  /* ---------- house: walls ---------- */

  ceilingLight(g, s) {
    g.r(s.x, s.y, 24, 2, '#8a8068');
    g.r(s.x + 2, s.y + 2, 20, 4, '#efe6c2');
    g.r(s.x + 5, s.y + 6, 14, 1, '#d9cfa6');
    g.hl(s.x + 3, s.y + 2, 18, '#fbf5d8');
  },

  lightSwitch(g, s) {
    g.r(s.x, s.y, 3, 5, '#d8d0b6');
    g.p(s.x + 1, s.y + 1, '#8a8470');
    g.p(s.x + 1, s.y + 2, '#f2ecd6');
  },

  wallClock(g, s) {
    const r = s.r || 6;
    const rim = s.style === 'shop' ? '#3c3f44' : '#6b4a2a';
    g.ell(s.x, s.y, r, r, rim);
    g.ell(s.x, s.y, r - 1, r - 1, s.style === 'shop' ? '#d9dad0' : '#e6dcbc');
    g.vl(s.x, s.y - r + 2, r - 2, '#2a2622');
    g.hl(s.x, s.y, r - 3, '#2a2622');
    g.p(s.x, s.y - r + 1, '#5a5448');
    g.p(s.x, s.y + r - 1, '#5a5448');
    g.p(s.x - r + 1, s.y, '#5a5448');
    g.p(s.x + r - 1, s.y, '#5a5448');
  },

  /** Phone numbers written on the wallpaper in pencil. */
  pencilNotes(g, s) {
    const col = '#8f8468';
    const rows = [[0, 9], [1, 7], [0, 10], [2, 6], [0, 8]];
    rows.forEach(([dx, w], i) => {
      for (let x = 0; x < w; x++) if ((x * 7 + i * 3) % 5 !== 0) g.p(s.x + dx + x, s.y + i * 3, col);
    });
  },

  /** Kitchen pass-through: an opening in the back wall with a counter ledge. */
  passThrough(g, s) {
    const { x, y, w, h } = s;
    g.frame(x - 3, y - 3, w + 6, h + 6, '#0a0d14');
    g.r(x - 2, y - 2, w + 4, h + 2, '#5a3b22');
    g.hl(x - 2, y - 2, w + 4, '#845a36');
    // the kitchen, lights off
    g.r(x, y, w, h, '#6a6a52');
    g.r(x, y + 15, w, 3, '#585843');
    // upper cabinets
    g.r(x, y, 31, 11, '#5b3f26');
    g.hl(x, y + 1, 31, '#755333');
    g.hl(x, y + 11, 31, '#0a0d14');
    for (const dx of [10, 20]) g.vl(x + dx, y, 11, '#3a2616');
    for (const dx of [8, 12, 22]) g.p(x + dx, y + 8, '#d4bc7c');
    // window over the sink: 2B mountain sunset silhouette matching Alder Bend
    g.r(x + 34, y + 2, 16, 15, '#2b1c12');
    g.r(x + 35, y + 3, 14, 4, '#4b3040');
    g.r(x + 35, y + 7, 14, 4, '#b85c36');
    g.r(x + 35, y + 11, 14, 4, '#f0aa5a');
    g.ell(x + 45, y + 10, 2, 2, '#fff8d8');
    // snow-capped peaks + pine line
    g.poly([[x + 35, y + 14], [x + 40, y + 8], [x + 44, y + 11], [x + 49, y + 9], [x + 49, y + 16], [x + 35, y + 16]], '#303950');
    g.p(x + 40, y + 8, '#f0e8d6');
    g.p(x + 41, y + 9, '#f6d6a2');
    g.r(x + 35, y + 14, 14, 2, '#1f2b24');
    g.vl(x + 42, y + 3, 13, '#2b1c12');
    g.r(x + 35, y + 3, 14, 3, '#c8b482');
    g.dith(x + 35, y + 5, 14, 1, '#c8b482');
    // counter along the far wall
    g.r(x, y + 21, w, 2, '#b9ae8e');
    g.r(x, y + 23, w, h - 23, '#442e1c');
    g.r(x + 40, y + 16, 1, 5, '#cfd6dc');
    g.r(x + 40, y + 16, 4, 1, '#cfd6dc');
    // coffee maker and a paper towel roll
    g.r(x + 5, y + 13, 7, 8, '#1e1c1a');
    g.frame(x + 5, y + 13, 7, 8, '#0a0d14');
    g.r(x + 6, y + 17, 5, 3, '#6b4834');
    g.p(x + 10, y + 14, '#e04838');
    g.r(x + 18, y + 12, 7, 4, '#dfdacf');
    g.frame(x + 18, y + 12, 7, 4, '#0a0d14');
    g.p(x + 21, y + 14, '#8a8676');
    // ledge
    g.r(x - 3, y + h, w + 6, 2, '#d8cba2');
    g.r(x - 3, y + h + 2, w + 6, 2, '#8c7c56');
    g.hl(x - 3, y + h + 4, w + 6, '#0a0d14');
  },

  mug(g, s) {
    g.r(s.x, s.y - 4, 4, 4, '#b9c2c8');
    g.hl(s.x, s.y - 4, 4, '#5a4636');
    g.p(s.x + 4, s.y - 3, '#b9c2c8');
    g.p(s.x + 4, s.y - 2, '#b9c2c8');
  },

  /** Door set into a side wall, drawn in perspective, with a 2B mountain dusk window. */
  sideDoor(g, s, k) {
    const sh = k.shell, floor = sh.back[3], t = s.topBack;
    const q = (xa, xb, ta, tb) => wallQuad(sh, s.side, xa, xb, ta, tb);
    g.poly(q(s.x0 - 2, s.x1 + 2, t - 3, floor), '#0a0d14');
    g.poly(q(s.x0 - 1, s.x1 + 1, t - 2, floor), '#3e2716');
    g.poly(q(s.x0, s.x1, t, floor), '#9c9278');
    g.poly(q(s.x0, s.x0 + 2, t, floor), '#7a725c');
    // window: evening ridge & porch light across the gravel
    g.poly(q(s.x0 + 4, s.x1 - 4, t + 5, t + 25), '#0a0d14');
    g.poly(q(s.x0 + 5, s.x1 - 5, t + 6, t + 24), '#3b2517');
    g.poly(q(s.x0 + 6, s.x1 - 6, t + 7, t + 14), '#482d3e');
    g.poly(q(s.x0 + 6, s.x1 - 6, t + 14, t + 19), '#c86a3a');
    g.poly(q(s.x0 + 6, s.x1 - 6, t + 19, t + 23), '#242b33');
    const wx = s.x0 + 13;
    g.r(wx, Math.round(wallY(sh, s.side, wx, t + 19)), 3, 2, '#ffd872');
    // lower panels with crisp bevels
    g.poly(q(s.x0 + 5, s.x1 - 5, t + 30, t + 43), '#8a8168');
    g.poly(q(s.x0 + 5, s.x1 - 5, t + 46, floor - 5), '#8a8168');
    // brass knob, on the edge nearer the back wall
    const kx = s.side === 'left' ? s.x1 - 4 : s.x0 + 3;
    const ky = Math.round(wallY(sh, s.side, kx, t + 34));
    g.r(kx - 1, ky - 1, 4, 4, '#0a0d14');
    g.r(kx, ky, 2, 2, '#f0cc62');
    g.p(kx, ky + 3, '#58503e');
    // threshold
    g.poly(q(s.x0 - 2, s.x1 + 2, floor, floor + 3), '#564832');
  },

  /** Dark opening into the rest of the house. */
  hallOpening(g, s, k) {
    const sh = k.shell, floor = sh.back[3];
    const q = (xa, xb, ta, tb) => wallQuad(sh, s.side, xa, xb, ta, tb);
    g.poly(q(s.x0 - 2, s.x1 + 2, s.topBack - 3, floor), '#4a301c');
    g.poly(q(s.x0, s.x1, s.topBack, floor), '#2b2520');
    g.poly(q(s.x0, s.x0 + 5, s.topBack, floor), '#3a322a');
  },

  framedMedal(g, s) {
    // 12x14, hung a little crooked: the right half sits one pixel lower.
    const rows = [
      'FFFFFFFFFFFF', 'FmmmmmmmmmmD', 'FmmmrggrmmmD', 'FmmmrggrmmmD', 'FmmmrggrmmmD', 'FmmmmrrmmmmD', 'FmmmmbbmmmmD',
      'FmmmbBbbmmmD', 'FmmbbBbbbmmD', 'FmmmbbbbmmmD', 'FmmmmbbmmmmD', 'FmmmmmmmmmmD', 'FmmmmmmmmmmD', 'DDDDDDDDDDDD',
    ];
    const pal = { F: '#7a5a30', D: '#4c3620', m: '#d6ccaa', r: '#7c2f33', g: '#c9a444', b: '#9c7832', B: '#e2c878' };
    g.p(s.x + 6, s.y - 3, '#3a3028');
    g.p(s.x + 5, s.y - 2, '#5a5040');
    g.p(s.x + 4, s.y - 1, '#5a5040');
    g.p(s.x + 7, s.y - 2, '#5a5040');
    g.p(s.x + 8, s.y - 1, '#5a5040');
    g.p(s.x + 9, s.y, '#5a5040');
    g.spr(s.x, s.y, rows.map((row) => row.slice(0, 6)), pal);
    g.spr(s.x + 6, s.y + 1, rows.map((row) => row.slice(6)), pal);
  },

  /** Avocado wall phone with a very long coiled cord. */
  wallPhone(g, s) {
    const x = s.x, y = s.y, A = '#84943f', D = '#5f6d28', L = '#a3b25c';
    g.r(x, y, 9, 15, A);
    g.frame(x, y, 9, 15, D);
    g.hl(x + 1, y + 1, 7, L);
    // keypad
    g.r(x + 4, y + 5, 4, 7, '#6f7d32');
    for (let r = 0; r < 4; r++) for (let c = 0; c < 2; c++) g.p(x + 4 + c * 2, y + 5 + r * 2, '#dfe2c4');
    // handset hung on the left
    g.r(x - 2, y + 1, 4, 13, D);
    g.r(x - 3, y + 1, 5, 3, A);
    g.r(x - 3, y + 11, 5, 3, A);
    g.vl(x - 1, y + 4, 7, L);
    // the cord: down to the baseboard, a lazy loop, and back up
    const bottom = s.cordTo || y + 50;
    for (let cy = y + 14, i = 0; cy < bottom; cy++, i++) g.p(x - 2 + (i & 1), cy, i % 3 === 0 ? L : D);
    for (let i = 0; i < 9; i++) g.p(x - 1 + i, bottom - (i === 0 || i === 8 ? 1 : 0) + (i > 2 && i < 6 ? 1 : 0), i & 1 ? D : A);
    for (let cy = bottom - 2, i = 0; cy > y + 15; cy--, i++) g.p(x + 7 + (i & 1), cy, i % 3 === 0 ? L : D);
  },

  coinJar(g, s) {
    // 9 wide, 13 tall, standing on y
    const x = s.x, y = s.y;
    g.r(x + 1, y - 11, 7, 11, '#93a8a2');
    g.r(x, y - 9, 9, 8, '#93a8a2');
    g.r(x + 1, y - 10, 7, 9, '#5d7a78');
    if (!s.empty) {
      g.r(x + 1, y - 7, 7, 6, '#a9824a');
      const rnd = mulberry32(5);
      for (let j = 0; j < 6; j++) for (let i = 0; i < 7; i++) {
        const v = rnd();
        if (v < 0.3) g.p(x + 1 + i, y - 7 + j, '#c8cbc8');
        else if (v < 0.5) g.p(x + 1 + i, y - 7 + j, '#c9a35a');
        else if (v < 0.62) g.p(x + 1 + i, y - 7 + j, '#7c5a30');
      }
    } else {
      g.r(x + 1, y - 10, 7, 9, '#6f8a86');
    }
    g.vl(x + 1, y - 10, 8, '#d3e2dc');
    g.r(x + 1, y - 13, 7, 2, '#b89a48');
    g.hl(x + 1, y - 13, 7, '#d8bc68');
    g.hl(x + 1, y - 1, 7, '#4a625f');
  },

  skillet(g, s) {
    const x = s.x, y = s.y;
    g.p(x + 6, y, '#2f2a26');
    g.r(x + 5, y + 1, 3, 10, '#1d1c1a');
    g.p(x + 6, y + 2, '#b6a273');
    g.ell(x + 6, y + 17, 7, 7, '#1b1a18');
    g.ring(x + 6, y + 17, 5, 5, '#3a3835');
    g.ell(x + 6, y + 17, 3, 3, '#232220');
    g.p(x + 2, y + 13, '#5c5852');
    g.p(x + 3, y + 12, '#5c5852');
    g.p(x + 1, y + 15, '#4a4742');
  },

  /** Wall shelf with three bowling trophies; empty, it shows three rings in the dust. */
  trophyShelf(g, s) {
    const x = s.x, y = s.y, w = s.w || 38;
    g.r(x, y, w, 3, '#9a7446');
    g.hl(x, y, w, '#b28a58');
    g.hl(x, y + 3, w, '#5c4024');
    for (const bx of [x + 4, x + w - 6]) {
      g.vl(bx, y + 4, 5, '#4a3420');
      g.p(bx + 1, y + 4, '#4a3420');
      g.p(bx + 1, y + 5, '#4a3420');
    }
    const spots = [[5, 12], [16, 9], [27, 12]];
    if (s.empty) {
      for (const [dx] of spots) {
        g.hl(x + dx, y + 1, 5, '#b89462');
        g.p(x + dx + 1, y, '#c4a274');
        g.p(x + dx + 3, y, '#c4a274');
      }
      return;
    }
    const G = '#c9a03a', H = '#efd680', K = '#8c6c22';
    for (const [dx, h] of spots) {
      const bx = x + dx, top = y - h;
      g.r(bx, y - 2, 6, 2, '#3c2a1a');
      g.hl(bx, y - 2, 6, '#5a4028');
      g.r(bx + 2, top + 5, 2, h - 7, G);
      g.vl(bx + 2, top + 5, h - 7, H);
      // the bowler
      g.r(bx + 1, top + 2, 4, 3, G);
      g.r(bx + 2, top, 2, 2, G);
      g.p(bx + 2, top, H);
      g.p(bx, top + 3, G);
      g.p(bx + 5, top + 2, K);
      g.p(bx + 1, top + 2, H);
    }
  },

  /* ---------- house: floor ---------- */

  rug(g, s) {
    const cols = ['#5a2f2c', '#8a6a48', '#3d4458', '#8a6a48', '#6a3a34'];
    cols.forEach((c, i) => g.ell(s.x, s.y, s.rx - i * 5, Math.max(1, s.ry - i * 2), c));
    g.dith(s.x - s.rx + 6, s.y - 1, s.rx * 2 - 12, 2, '#4a2826');
  },

  /** A week of the Marrow County paper, tied with twine. */
  newspapers(g, s) {
    const { x, y } = s;
    g.r(x, y - 6, 13, 6, '#c9c5b4');
    for (const dy of [-5, -3, -1]) g.hl(x, y + dy, 13, '#9d9a8c');
    g.r(x + 1, y - 8, 12, 2, '#d8d4c2');
    g.r(x + 2, y - 8, 5, 1, '#55534c');
    g.vl(x + 6, y - 8, 8, '#8a6a40');
  },

  floorVent(g, s) {
    g.r(s.x, s.y, 12, 4, '#8a8468');
    for (let i = 1; i < 12; i += 2) g.vl(s.x + i, s.y + 1, 2, '#3a3828');
    g.hl(s.x, s.y, 12, '#a39c7c');
  },

  boots(g, s) {
    for (const dx of [0, 6]) {
      g.r(s.x + dx, s.y - 6, 3, 6, '#4b3423');
      g.r(s.x + dx, s.y - 2, 5, 2, '#3a281a');
      g.hl(s.x + dx, s.y - 6, 3, '#6a4c34');
    }
  },

  consoleTv(g, s, k) {
    const { x, y } = s, w = s.w || 44, h = s.h || 24, d = s.d || 6;
    const top = y - h;
    g.dith(x - 2, y - 1, w + 4, 3, 'rgba(10, 13, 20, 0.45)');
    g.r(x, top - d, w, d, '#92683e');
    g.hl(x, top - d, w, '#b58858');
    g.r(x, top, w, h - 2, WOOD);
    g.frame(x, top - d, w, h + d - 2, '#0a0d14');
    g.frame(x + 1, top - d + 1, w - 2, h + d - 4, '#2a1c12');
    g.hl(x + 1, top, w - 2, '#4a2e16');
    g.hl(x + 1, top + 8, w - 2, '#5e3d1d');
    g.hl(x + 1, top + 15, w - 2, '#5e3d1d');
    g.r(x + 2, y - 2, 3, 2, '#0a0d14');
    g.r(x + w - 5, y - 2, 3, 2, '#0a0d14');
    // picture tube with curved 16-bit glass highlight
    g.r(x + 3, top + 2, 26, 18, '#1a1714');
    g.r(x + 5, top + 4, 22, 14, '#2e3835');
    g.r(x + 4, top + 5, 24, 12, '#394641');
    g.line(x + 7, top + 9, x + 11, top + 5, '#687b74');
    g.line(x + 8, top + 11, x + 14, top + 5, '#52635d');
    // controls and speaker
    g.r(x + 31, top + 2, 10, 18, '#4a321c');
    g.ell(x + 36, top + 6, 2, 2, '#d8cfad');
    g.p(x + 36, top + 5, '#6a6450');
    g.ell(x + 36, top + 12, 2, 2, '#b6af92');
    for (const dy of [16, 18]) g.hl(x + 32, top + dy, 8, '#1b120b');
    // VCR on top
    const vy = top - d - 4;
    g.r(x + 8, vy, 28, 5, '#191a20');
    g.frame(x + 7, vy - 1, 30, 7, '#0a0d14');
    g.hl(x + 8, vy, 28, '#444854');
    g.r(x + 10, vy + 2, 10, 2, '#0a0d14');
    if (k.blink) {
      const G = '#49d86a';
      g.r(x + 23, vy + 1, 1, 3, G);
      g.r(x + 25, vy + 1, 2, 3, G);
      g.p(x + 28, vy + 1, G);
      g.p(x + 28, vy + 3, G);
      g.r(x + 30, vy + 1, 2, 3, G);
      g.r(x + 33, vy + 1, 2, 3, G);
    } else {
      g.r(x + 23, vy + 1, 12, 3, '#102016');
    }
  },

  hutch(g, s) {
    const { x, y } = s, w = s.w || 36, h = s.h || 64;
    const W1 = '#5a3220', W2 = '#7c4b30', W3 = '#341b10';
    const top = y - h;
    g.dith(x - 1, y - 1, w + 2, 3, 'rgba(10, 13, 20, 0.44)');
    g.frame(x - 1, top - 1, w + 2, h + 1, '#0a0d14');
    // lower cabinet
    g.r(x, y - 24, w, 22, W1);
    g.r(x + 1, y - 2, 3, 2, W3);
    g.r(x + w - 4, y - 2, 3, 2, W3);
    g.frame(x + 2, y - 22, (w >> 1) - 3, 18, W3);
    g.frame(x + (w >> 1) + 1, y - 22, (w >> 1) - 3, 18, W3);
    g.p(x + (w >> 1) - 2, y - 13, '#e8c45e');
    g.p(x + (w >> 1) + 2, y - 13, '#e8c45e');
    g.r(x - 1, y - 27, w + 2, 3, W2);
    g.hl(x - 1, y - 24, w + 2, '#0a0d14');
    // glass-front upper
    g.r(x + 1, top + 4, w - 2, h - 31, W1);
    g.r(x + 3, top + 6, w - 6, h - 35, '#221712');
    const shelves = [top + 16, top + 26, y - 29];
    for (const sy of shelves) g.hl(x + 3, sy, w - 6, W2);
    // the wedding china
    shelves.forEach((sy, i) => {
      for (let n = 0; n < 3; n++) {
        const cx = x + 8 + n * 10;
        if (i === 2 && n === 1) {
          g.r(cx - 2, sy - 4, 5, 4, '#ece8d8');
          g.hl(cx - 2, sy - 4, 5, '#6a82a8');
          g.p(cx + 3, sy - 3, '#ece8d8');
        } else {
          g.ell(cx, sy - 4, 3, 3, '#ece8d8');
          g.ring(cx, sy - 4, 2, 2, '#7d93b5');
          g.p(cx, sy - 4, '#d8d3c0');
        }
      }
    });
    // door mullion and glass glint
    g.vl(x + (w >> 1), top + 6, h - 35, W1);
    g.line(x + 5, top + 14, x + 10, top + 8, '#a6beb9');
    g.line(x + (w >> 1) + 3, top + 14, x + (w >> 1) + 8, top + 8, '#a6beb9');
    g.frame(x + 2, top + 5, w - 4, h - 33, '#0a0d14');
    // crown
    g.r(x - 1, top, w + 2, 4, W2);
    g.hl(x - 1, top, w + 2, '#9c6644');
    g.hl(x - 1, top + 4, w + 2, '#0a0d14');
  },

  /** Small desk with a beige desktop computer; the spreadsheet is still open. */
  computerDesk(g, s, k) {
    const { x, y } = s, w = s.w || 42;
    const B = '#cdc4a6', BL = '#e2dbc2', BD = '#968d70', INK = '#0a0d14';
    // 2B cool cyan CRT screen glow spill onto desk & keyboard (act2_b.png)
    g.ditherGlow(x + 17, y - 34, 16, 10, 'rgba(110, 203, 208, 0.22)', 0.9);
    // desk
    g.r(x + 4, y - 22, 22, 14, '#241e18');
    g.r(x + 1, y - 22, 3, 22, '#6b5334');
    g.r(x + 26, y - 22, w - 27, 22, '#7d623e');
    for (const dy of [-15, -8]) g.hl(x + 26, y + dy, w - 27, '#58442a');
    for (const dy of [-19, -12, -5]) g.r(x + 31, y + dy, 5, 1, '#d1c08a');
    g.r(x - 1, y - 30, w + 2, 6, '#9c8054');
    g.hl(x - 1, y - 30, w + 2, '#bfa372');
    g.r(x - 1, y - 24, w + 2, 2, '#5e492e');
    g.frame(x - 1, y - 30, w + 2, 8, INK);
    // the tower's surge strip under the desk
    g.r(x + 8, y - 11, 10, 2, '#b9b29a');
    g.p(x + 16, y - 11, '#d04a3a');
    // desktop case
    g.r(x + 5, y - 37, 28, 7, B);
    g.hl(x + 5, y - 37, 28, BL);
    g.hl(x + 5, y - 31, 28, BD);
    g.frame(x + 5, y - 37, 28, 7, INK);
    g.r(x + 22, y - 35, 8, 1, '#6a6452');
    g.r(x + 22, y - 33, 8, 1, '#8a846c');
    g.p(x + 8, y - 34, '#6ecbd0');
    // monitor
    g.r(x + 14, y - 39, 10, 2, BD);
    g.r(x + 8, y - 56, 22, 17, B);
    g.hl(x + 8, y - 56, 22, BL);
    g.vl(x + 29, y - 56, 17, BD);
    g.frame(x + 8, y - 56, 22, 17, INK);
    g.r(x + 10, y - 54, 18, 13, '#111924');
    // CalcPro: title bar, header row, grid, one selected cell
    g.r(x + 10, y - 54, 18, 2, '#1c3a8a');
    g.r(x + 10, y - 52, 18, 11, '#dcebe8');
    g.r(x + 10, y - 52, 18, 2, '#9eb5b2');
    for (let gx = x + 14; gx < x + 28; gx += 5) g.vl(gx, y - 52, 11, '#a9c0bd');
    for (let gy = y - 48; gy < y - 41; gy += 2) g.hl(x + 10, gy, 18, '#b9cecb');
    g.r(x + 15, y - 47, 4, 1, '#263038');
    g.r(x + 20, y - 45, 4, 1, '#263038');
    g.r(x + 15, y - 43, 4, 1, k.blink ? '#4cd87a' : '#263038');
    g.p(x + 26, y - 40, '#6ecbd0');
    // keyboard and mouse
    g.r(x + 6, y - 29, 20, 3, '#d6ceb4');
    g.dith(x + 7, y - 28, 18, 1, '#968d70');
    g.r(x + 29, y - 28, 3, 2, '#d6ceb4');
    g.p(x + 30, y - 29, '#7d7762');
  },

  /** Worn brown recliner, sculpted 16-bit SNES silhouette with crisp #0a0d14 outlines. */
  recliner(g, s) {
    const { x, y } = s;
    const C = '#6b4a32', L = '#8d6644', D = '#4e3524', Wn = '#ad845a', K = '#281a12', INK = '#0a0d14';
    g.dith(x + 3, y - 1, 44, 3, 'rgba(10, 13, 20, 0.45)');
    // back cushion outline + fill
    g.poly([[x + 25, y - 48], [x + 39, y - 46], [x + 47, y - 9], [x + 26, y - 9]], INK);
    g.poly([[x + 26, y - 46], [x + 38, y - 45], [x + 44, y - 10], [x + 27, y - 10]], C);
    g.hl(x + 27, y - 47, 10, C);
    g.poly([[x + 26, y - 46], [x + 30, y - 46], [x + 31, y - 10], [x + 27, y - 10]], L);
    g.r(x + 30, y - 44, 6, 11, Wn);
    g.hl(x + 31, y - 45, 4, Wn);
    g.hl(x + 30, y - 33, 7, D);
    g.p(x + 37, y - 28, D);
    g.poly([[x + 39, y - 44], [x + 42, y - 43], [x + 46, y - 10], [x + 43, y - 10]], D);
    // seat cushion + body outline
    g.r(x + 4, y - 32, 36, 12, INK);
    g.r(x + 5, y - 22, 41, 20, INK);
    g.r(x + 8, y - 23, 21, 7, L);
    g.hl(x + 8, y - 23, 20, Wn);
    g.r(x + 6, y - 21, 39, 18, C);
    g.r(x + 6, y - 9, 39, 6, D);
    g.r(x + 5, y - 30, 34, 9, C);
    g.r(x + 6, y - 31, 32, 2, L);
    g.r(x + 4, y - 29, 3, 7, L);
    g.hl(x + 6, y - 21, 33, K);
    g.r(x + 12, y - 30, 9, 2, Wn);
    // closed footrest, skirt, feet
    g.r(x + 1, y - 20, 6, 17, INK);
    g.r(x + 2, y - 19, 4, 15, D);
    g.vl(x + 2, y - 19, 15, C);
    g.r(x + 5, y - 4, 41, 2, K);
    g.r(x + 7, y - 2, 3, 2, INK);
    g.r(x + 40, y - 2, 3, 2, INK);
    // the lever that sticks
    g.line(x + 25, y - 12, x + 20, y - 18, INK);
    g.line(x + 26, y - 12, x + 21, y - 18, '#66665c');
    g.r(x + 19, y - 20, 3, 2, '#d8c892');
  },

  sideTable(g, s) {
    const { x, y } = s;
    g.dith(x + 2, y - 1, 17, 3, 'rgba(10, 13, 20, 0.42)');
    g.frame(x + 2, y - 3, 17, 4, '#0a0d14');
    g.r(x + 3, y - 2, 15, 2, '#4a301c');
    g.frame(x + 8, y - 19, 5, 17, '#0a0d14');
    g.r(x + 9, y - 18, 3, 16, '#5c3d24');
    g.vl(x + 9, y - 18, 16, '#7e5936');
    g.ell(x + 10, y - 19, 11, 3, '#0a0d14');
    g.ell(x + 10, y - 19, 10, 2, '#4a301c');
    g.ell(x + 10, y - 21, 10, 3, '#8f7050');
    g.hl(x + 4, y - 23, 13, '#a88764');
    // a TV remote, squared to the edge
    g.r(x + 14, y - 21, 5, 2, '#1c1d22');
    g.p(x + 15, y - 21, '#d84534');
  },

  /** Small silver picture frame with a brass tag hung on its corner. */
  photoFrame(g, s) {
    const rows = ['SSSSSSSSS', 'SgggggggL', 'SggdddegL', 'SgdddddgL', 'SgdddeggL', 'SggdgdggL', 'SgggggggL', 'LLLLLLLLL', '.L.....L.'];
    g.frame(s.x - 1, s.y - 10, 11, 10, '#0a0d14');
    g.spr(s.x, s.y - 9, rows, { S: '#e5e9ee', L: '#9298a4', g: '#5d7a4c', d: '#b98a4e', e: '#3a2a1c' });
    if (s.tag === false) return;
    g.p(s.x + 8, s.y - 10, '#8a6a22');
    g.r(s.x + 8, s.y - 9, 2, 3, '#d8b040');
    g.p(s.x + 9, s.y - 9, '#f8e082');
    g.p(s.x + 8, s.y - 8, '#8a6a22');
  },

  floorLamp(g, s) {
    const { x, y } = s;
    g.dith(x - 5, y - 1, 11, 3, 'rgba(10, 13, 20, 0.42)');
    g.ell(x, y - 1, 5, 2, '#0a0d14');
    g.ell(x, y - 1, 4, 1, '#4a3d32');
    g.r(x - 1, y - 47, 3, 46, '#0a0d14');
    g.vl(x, y - 46, 45, '#b69c56');
    g.poly([[x - 5, y - 59], [x + 6, y - 59], [x + 9, y - 45], [x - 8, y - 45]], '#0a0d14');
    g.poly([[x - 4, y - 58], [x + 5, y - 58], [x + 8, y - 46], [x - 7, y - 46]], '#f0dc98');
    g.poly([[x - 4, y - 58], [x - 1, y - 58], [x - 3, y - 46], [x - 7, y - 46]], '#fff2c4');
    g.hl(x - 7, y - 47, 15, '#c4ad6e');
    g.vl(x + 2, y - 45, 4, '#6a5a38');
  },

  /** Low coffee table: a magazine, a coaster, crisp outline. */
  coffeeTable(g, s) {
    const { x, y } = s, w = s.w || 50;
    g.dith(x, y - 1, w, 3, 'rgba(10, 13, 20, 0.42)');
    g.r(x + 1, y - 7, 5, 7, '#0a0d14');
    g.r(x + w - 6, y - 7, 5, 7, '#0a0d14');
    g.r(x + 2, y - 6, 3, 6, '#482d1a');
    g.r(x + w - 5, y - 6, 3, 6, '#482d1a');
    g.r(x, y - 13, w, 6, '#90673d');
    g.hl(x, y - 13, w, '#b88b58');
    g.r(x, y - 7, w, 2, '#54361f');
    g.frame(x - 1, y - 14, w + 2, 10, '#0a0d14');
    g.r(x + 8, y - 12, 11, 4, '#d8d0b6');
    g.r(x + 8, y - 12, 11, 1, '#a24236');
    g.r(x + 30, y - 11, 4, 2, '#78786e');
    g.r(x + 38, y - 12, 5, 3, '#342417');
  },

  /** Back of a couch along the bottom edge of the frame, afghan folded over one end. */
  couchBack(g, s) {
    const { x, y, w, h } = s;
    const top = y - h;
    const V = '#8a5c3e', VL = '#af7f5a', VD = '#65412c', VK = '#3f271a', INK = '#0a0d14';
    g.r(x + 3, top - 1, w - 6, h + 1, INK);
    g.r(x + 1, top, w - 2, h, INK);
    g.r(x + 4, top, w - 8, h, V);
    g.r(x + 2, top + 1, w - 4, h - 1, V);
    g.r(x + 1, top + 3, w - 2, h - 3, V);
    g.r(x + 4, top, w - 8, 1, VL);
    g.r(x + 2, top + 1, w - 4, 2, VL);
    g.dith(x + 2, top + 3, w - 4, 1, VL);
    g.r(x + 1, top + 16, w - 2, h - 16, VD);
    g.dith(x + 1, top + 15, w - 2, 1, VD);
    g.vl(x + (w >> 1), top + 3, h - 3, VK);
    // arms
    g.r(x - 4, top + 5, 8, h - 5, INK);
    g.r(x + w - 4, top + 5, 8, h - 5, INK);
    g.r(x - 3, top + 7, 6, h - 7, VD);
    g.r(x - 2, top + 6, 4, 1, V);
    g.hl(x - 3, top + 7, 6, VL);
    g.r(x + w - 3, top + 7, 6, h - 7, VD);
    g.r(x + w - 2, top + 6, 4, 1, V);
    g.hl(x + w - 3, top + 7, 6, VL);
    // crocheted afghan
    g.frame(x + 11, top - 2, 30, 17, INK);
    const cols = ['#b55e40', '#dfd2aa', '#4e6f5d', '#d6a448'];
    for (let j = 0; j < 15; j++) {
      for (let i = 0; i < 28; i++) {
        const zig = (i + (j % 4 < 2 ? j % 4 : 4 - (j % 4))) >> 1;
        g.p(x + 12 + i, top - 1 + j, cols[(zig + (j >> 2)) % cols.length]);
      }
    }
    for (let i = 0; i < 28; i += 2) g.p(x + 12 + i, top + 14, '#dfd2aa');
  },

  /* ---------- shop: walls ---------- */

  conduit(g, s) {
    g.hl(s.x, s.y, s.w, '#7d7f76');
    g.hl(s.x, s.y + 1, s.w, '#5d5f58');
    for (let x = s.x + 12; x < s.x + s.w; x += 30) g.r(x, s.y - 1, 2, 4, '#8d8f86');
    g.r(s.x - 6, s.y - 3, 7, 9, '#6b6e68');
    g.hl(s.x - 6, s.y - 3, 7, '#8d8f86');
  },

  /** Short steel wall shelf with an oil can on it. */
  wallShelf(g, s) {
    const { x, y } = s, w = s.w || 18;
    g.r(x, y, w, 2, '#6c7076');
    g.hl(x, y, w, '#9a9ea2');
    g.vl(x + 2, y + 2, 4, '#4c5056');
    g.vl(x + w - 3, y + 2, 4, '#4c5056');
    g.r(x + w - 6, y - 5, 4, 5, '#8a3a30');
    g.hl(x + w - 6, y - 5, 4, '#b05a48');
    g.p(x + w - 5, y - 6, '#c9ccd0');
    g.p(x + w - 4, y - 7, '#c9ccd0');
  },

  /** Roll-up bay door in a side wall, open onto Alder Bend's single-story mountain valley at dusk. k.doorT lowers it. */
  bayOpening(g, s, k) {
    const sh = k.shell, floor = sh.back[3], t = s.topBack;
    const q = (xa, xb, ta, tb) => wallQuad(sh, s.side, xa, xb, ta, tb);
    const yTop = Math.floor(wallY(sh, s.side, s.x0, t)), yBot = Math.ceil(wallY(sh, s.side, s.x0, floor));
    const w = s.x1 - s.x0, x = s.x0;
    const horizon = sh.vp[1] + 8;

    // 2B 16-bit mountain-sunset/sunrise sky matching act2_b.png
    const sky = ['#46252c', '#70342f', '#9e4425', '#cc6a38', '#e8964f', '#f0aa5a', '#f7cc78'];
    const skySpan = Math.max(sky.length, horizon - 5 - yTop);
    const bandH = Math.max(1, Math.ceil(skySpan / sky.length));
    sky.forEach((c, i) => {
      const by = yTop + i * bandH;
      g.r(x, by, w, bandH + 2, c);
      if (i > 0) g.dith(x, by, w, 2, sky[i - 1]);
    });
    // Low warm alpine horizon glow band + pixel sun disc behind peaks
    g.r(x, horizon - 11, w, 11, '#f4c070');
    g.dith(x, horizon - 12, w, 2, '#df9354');
    g.ell(x + 25, horizon - 20, 4, 4, '#f8dc88');
    g.ell(x + 25, horizon - 20, 2, 2, '#fff8d8');

    // Jagged snow-capped mountain ridge from the intro
    g.poly([
      [x, horizon - 4],
      [x + 4, horizon - 27], [x + 8, horizon - 22], [x + 12, horizon - 28],
      [x + 16, horizon - 23], [x + 21, horizon - 35], [x + 26, horizon - 24],
      [x + 31, horizon - 29], [x + w, horizon - 21], [x + w, horizon - 4],
    ], '#404a66');
    // Shadowed mountain facets for crisp 16-bit ridge definition
    g.poly([[x + 21, horizon - 35], [x + 18, horizon - 20], [x + 22, horizon - 16], [x + 24, horizon - 25]], '#2e364d');
    g.poly([[x + 4, horizon - 27], [x + 2, horizon - 14], [x + 7, horizon - 15]], '#303950');
    g.poly([[x + 31, horizon - 29], [x + 28, horizon - 16], [x + 33, horizon - 18]], '#303950');
    // Sunlit snow caps & warm sunlit edges
    g.poly([[x + 21, horizon - 35], [x + 23, horizon - 29], [x + 21, horizon - 27], [x + 19, horizon - 29]], '#efe8d8');
    g.line(x + 21, horizon - 35, x + 25, horizon - 26, '#f6d6a2');
    g.poly([[x + 12, horizon - 28], [x + 14, horizon - 24], [x + 11, horizon - 24]], '#e8e0cf');
    g.poly([[x + 4, horizon - 27], [x + 6, horizon - 23], [x + 3, horizon - 23]], '#e8e0cf');
    g.poly([[x + 31, horizon - 29], [x + 33, horizon - 25], [x + 30, horizon - 25]], '#ebe3d2');
    g.p(x + 21, horizon - 35, '#fff8e8');

    // Valley pine foothills hugging the base of the peaks
    g.poly([
      [x, horizon - 12], [x + 7, horizon - 10], [x + 14, horizon - 8],
      [x + 22, horizon - 8], [x + 29, horizon - 10], [x + w, horizon - 13],
      [x + w, horizon], [x, horizon],
    ], '#2c3932');
    // Jagged dark pine treeline
    for (let px = x; px < x + w; px += 2) {
      const th = 2 + ((px * 7) % 4) + (px < x + 10 || px > x + 28 ? 2 : 0);
      g.vl(px, horizon - 6 - th, th + 2, '#1f2b24');
      if (th >= 4) g.p(px + 1, horizon - 5 - th, '#27362d');
    }

    // Marrow Ready-Mix Concrete silo on the left edge billowing pale cement dust
    const sx = x + 1;
    g.r(sx, horizon - 19, 5, 16, '#878c91');
    g.vl(sx, horizon - 19, 16, '#adb2b6');
    g.vl(sx + 4, horizon - 19, 16, '#5c6167');
    g.r(sx - 1, horizon - 21, 7, 2, '#696e74');
    g.hl(sx, horizon - 22, 5, '#9ea3a8');
    // Small crusher chute / frame beside silo
    g.line(sx + 5, horizon - 14, sx + 7, horizon - 7, '#585d63');
    g.hl(sx, horizon - 12, 5, '#686d73');
    // Light drifting cement dust plume
    g.r(sx + 2, horizon - 24, 4, 2, '#d5d4cb');
    g.dith(sx + 4, horizon - 26, 7, 3, '#deddd5');
    g.p(sx + 10, horizon - 25, '#c9c8c0');
    g.p(sx + 12, horizon - 24, '#c2c1b9');

    // Small-town elevated Alder Bend water tower (right side above the pines)
    const wx = x + 29;
    g.line(wx + 1, horizon - 12, wx, horizon - 4, '#474f59');
    g.line(wx + 4, horizon - 12, wx + 5, horizon - 4, '#474f59');
    g.vl(wx + 2, horizon - 12, 8, '#3b424b');
    g.r(wx, horizon - 17, 6, 5, '#8c949c');
    g.vl(wx + 1, horizon - 17, 5, '#b6bec6');
    g.vl(wx + 5, horizon - 17, 5, '#5d656e');
    g.hl(wx, horizon - 18, 6, '#5f6770');
    g.hl(wx + 1, horizon - 19, 4, '#79818a');
    g.p(wx + 2, horizon - 20, '#9aa2aa');

    // Tiny single-story Alder Bend Main Street (4 low 1-story buildings — no skyscrapers!)
    const town = [
      { dx: 7, bw: 7, bh: 5, wall: '#78483c', roof: '#462822', trim: '#986354', wins: [1, 4] },
      { dx: 15, bw: 7, bh: 6, wall: '#8f8065', roof: '#4b4032', trim: '#b0a082', wins: [1, 4], gable: true },
      { dx: 23, bw: 6, bh: 5, wall: '#5b7266', roof: '#36453d', trim: '#789284', wins: [1, 4] },
      { dx: 30, bw: 6, bh: 4, wall: '#6e5b44', roof: '#3d3024', trim: '#8a7459', wins: [2] },
    ];
    for (const b of town) {
      const bx = x + b.dx, by = horizon - b.bh;
      g.r(bx, by, b.bw, b.bh, b.wall);
      g.hl(bx, by, b.bw, b.roof);
      g.hl(bx, by + 1, b.bw, b.trim);
      if (b.gable) {
        g.hl(bx + 1, by - 1, b.bw - 2, b.roof);
        g.hl(bx + 2, by - 2, b.bw - 4, b.roof);
      }
      for (const wxOff of b.wins) {
        g.r(bx + wxOff, by + 2, 2, 2, '#ebd07a');
        g.p(bx + wxOff, by + 2, '#f9e6a2');
      }
      g.vl(bx, by, b.bh, shade(b.wall, 0.72));
    }
    // Small civic flagpole beside the single-story municipal hall
    g.vl(x + 22, horizon - 11, 11, '#4c525c');
    g.r(x + 23, horizon - 11, 2, 1, '#9c3a32');

    // Main Street asphalt, kerb, and warm sunrise-washed shop apron
    g.r(x, horizon, w, 12, '#2d323e');
    g.hl(x, horizon, w, '#0a0d14');
    for (let dx = 2; dx < w; dx += 8) g.r(x + dx, horizon + 5, 4, 1, '#c5ab50');
    g.r(x, horizon + 12, w, 2, '#a38d72');
    g.hl(x, horizon + 12, w, '#d9b584');
    g.r(x, horizon + 14, w, yBot - horizon - 14, '#b87642');
    g.dith(x, horizon + 14, w, 3, '#df9a5e');

    // the door itself: rolled up at the top, or coming down
    const closed = clamp(k.doorT || 0, 0, 1);
    const drum = 9;
    const edge = t + drum + (floor - t - drum) * closed;
    const slat = '#536278', slatDark = '#2d3749';
    g.poly(q(s.x0, s.x1, t, edge), slat);
    for (let yb = t + 2; yb < edge; yb += 3) {
      g.line(s.x0, wallY(sh, s.side, s.x0, yb), s.x1 - 1, wallY(sh, s.side, s.x1 - 1, yb), slatDark);
    }
    g.line(s.x0, wallY(sh, s.side, s.x0, edge), s.x1 - 1, wallY(sh, s.side, s.x1 - 1, edge), '#0a0d14');

    // wall around the opening
    const wallCol = shade(k.P.block, k.P.sideShade || 0.78);
    const bandCol = shade(k.P.band, k.P.sideShade || 0.78);
    const xo = s.side === 'left' ? 0 : g.W;
    const xNear = s.side === 'left' ? s.x0 : s.x1, xFar = s.side === 'left' ? s.x1 : s.x0;
    g.poly(q(Math.min(xo, xNear), Math.max(xo, xNear), sh.back[1], sh.band), wallCol);
    g.poly(q(Math.min(xo, xNear), Math.max(xo, xNear), sh.band, floor), bandCol);
    g.poly(q(s.x0, s.x1, sh.back[1], t), wallCol);
    // keep the angled ceiling cleanly masked above the side wall top edge
    g.poly([
      [s.x0 - 1, 0], [s.x1 + 1, 0],
      [s.x1 + 1, wallY(sh, s.side, s.x1 + 1, sh.back[1])],
      [s.x0 - 1, wallY(sh, s.side, s.x0 - 1, sh.back[1])],
    ], k.P.ceiling);
    // steel frame, guide rails
    g.poly(q(s.x0 - 1, s.x1 + 1, t - 2, t), '#0a0d14');
    g.poly(q(xNear - 1, xNear + 1, t, floor), '#0a0d14');
    g.poly(q(xFar - 1, xFar + 1, t, floor), '#0a0d14');
    // pull chain
    const cx = xFar - 4;
    const cy0 = Math.round(wallY(sh, s.side, cx, t + drum)), cy1 = Math.round(wallY(sh, s.side, cx, t + 52));
    for (let y = cy0; y < cy1; y += 2) g.p(cx, y, '#cfd2d6');
    g.r(cx - 1, cy1, 3, 2, '#8c9096');
  },

  /** Lengths of green PVC sewer pipe leaning in a corner. */
  leaningPipes(g, s) {
    const { x, y } = s;
    const G = '#3f8a5a', L = '#69b382', D = '#2c6444';
    const pipes = [[0, 0, 5, 76], [4, 1, 8, 72], [8, 0, 10, 66]];
    for (const [bx, by, tx, len] of pipes) {
      for (let i = 0; i < len; i++) {
        const px = Math.round(x + bx + ((tx - bx) * i) / len);
        const py = y - by - 1 - i;
        g.r(px, py, 3, 1, G);
        g.p(px, py, L);
        g.p(px + 2, py, D);
      }
      const ex = x + tx, ey = y - by - len;
      g.r(ex - 1, ey - 4, 5, 5, G);
      g.vl(ex - 1, ey - 4, 5, L);
      g.hl(ex - 1, ey - 5, 5, '#1f3f2c');
    }
  },

  /** Wall-mounted retractable air hose reel with a blow gun. */
  hoseReel(g, s) {
    const { x, y } = s;
    g.r(x + 3, y, 6, 18, '#5c6066');
    g.r(x + 5, y + 3, 2, 2, '#3a3a36');
    g.r(x + 5, y + 13, 2, 2, '#3a3a36');
    g.ell(x + 6, y + 9, 7, 7, '#b0522a');
    g.ell(x + 6, y + 9, 5, 5, '#26262a');
    g.ring(x + 6, y + 9, 3, 3, '#4a4a50');
    g.ell(x + 6, y + 9, 1, 1, '#b0522a');
    g.hl(x + 2, y + 3, 5, '#cf6e40');
    // hose down to the blow gun
    for (let i = 0; i < 16; i++) g.p(x + 12 + (i > 10 ? 1 : 0), y + 10 + i, '#26262a');
    g.r(x + 11, y + 26, 4, 3, '#b9bdc0');
    g.r(x + 8, y + 27, 3, 1, '#b9bdc0');
    g.r(x + 13, y + 29, 2, 4, '#8c2a22');
  },

  /** Steel wall rack: a dozen new mufflers and a couple of tailpipes. */
  mufflerRack(g, s) {
    const { x, y } = s, w = s.w || 64, h = s.h || 40;
    const F = '#55606a', FL = '#73808a';
    g.vl(x, y, h, F); g.vl(x + 1, y, h, FL);
    g.vl(x + w - 2, y, h, F); g.vl(x + w - 1, y, h, FL);
    const rows = [y + 11, y + 24, y + 37];
    for (const ry of rows) {
      g.r(x, ry, w, 2, F);
      g.hl(x, ry, w, FL);
    }
    // twelve hooks
    rows.forEach((ry, r) => {
      for (let n = 0; n < 4; n++) {
        const hx = x + 9 + n * 15 + (r & 1);
        g.vl(hx, ry - 3, 3, FL);
        g.p(hx + 1, ry - 3, F);
      }
    });
    if (s.empty) return;
    rows.forEach((ry, r) => {
      for (let n = 0; n < 4; n++) {
        const cx = x + 9 + n * 15 + (r & 1), cy = ry - 5;
        g.hl(cx - 7, cy, 15, '#7d8388');
        g.ell(cx, cy, 5, 3, '#aeb3b6');
        g.hl(cx - 3, cy - 2, 6, '#dfe3e4');
        g.hl(cx - 4, cy + 2, 8, '#7d8388');
        g.vl(cx - 2, cy - 2, 5, '#959a9e');
      }
    });
    // tailpipes hung from the bottom rail
    for (const dx of [6, 52]) {
      g.vl(x + dx, y + h - 1, 9, '#9da2a6');
      g.vl(x + dx + 1, y + h - 1, 9, '#7d8388');
      g.r(x + dx, y + h + 8, 5, 2, '#9da2a6');
    }
  },

  /** Hand-painted sheet-metal sign leaning against the wall. */
  leaningSign(g, s) {
    const { x, y, w, h } = s;
    g.r(x + 2, y - 1, w - 4, 2, '#4a4c46');
    g.r(x, y, w, h, '#d7cfb2');
    g.frame(x, y, w, h, '#8f3428');
    g.frame(x + 1, y + 1, w - 2, h - 2, '#b04a34');
    const lines = s.lines || [];
    const step = Math.floor((h - 6) / Math.max(1, lines.length));
    lines.forEach((ln, i) => {
      const tw = textWidth(ln);
      g.text(x + Math.max(2, (w - tw) >> 1), y + 3 + i * step + ((step - 5) >> 1), ln, i & 1 ? '#8f3428' : '#2c3a5c');
    });
    // rust and an honest dent
    g.p(x + 3, y + h - 3, '#9a6a3a');
    g.p(x + 4, y + h - 3, '#9a6a3a');
    g.p(x + w - 4, y + 3, '#9a6a3a');
    g.r(x + w - 6, y + h - 4, 2, 2, '#a8763e');
    g.hl(x, y + h, w, '#55584f');
  },

  /** Steel man-door set flat in the back wall. */
  manDoor(g, s) {
    const { x, y, w, h } = s;
    g.r(x - 2, y - 2, w + 4, h + 2, '#454d54');
    g.r(x, y, w, h, '#6c7a84');
    g.vl(x, y, h, '#8494a0');
    g.vl(x + w - 1, y, h, '#56626c');
    // wired-glass window
    g.r(x + 6, y + 7, 10, 13, '#3d444a');
    g.r(x + 7, y + 8, 8, 11, '#515f7c');
    g.r(x + 7, y + 14, 8, 5, '#7a6672');
    g.dith(x + 7, y + 8, 8, 11, '#3d444a');
    // lever, deadbolt, kick plate
    g.r(x + w - 7, y + 31, 4, 1, '#c9ccd0');
    g.p(x + w - 4, y + 32, '#c9ccd0');
    g.p(x + w - 5, y + 27, '#b9a04a');
    g.r(x + 2, y + h - 10, w - 4, 8, '#8a959c');
    g.hl(x + 2, y + h - 10, w - 4, '#a4aeb4');
    g.hl(x - 2, y + h, w + 4, '#3a3a36');
  },

  /* ---------- shop: floor ---------- */

  stain(g, s) {
    const rnd = mulberry32(s.x * 13 + s.y);
    for (let dy = -s.ry; dy <= s.ry; dy++) {
      const t = dy / (s.ry + 0.5);
      const half = Math.round(s.rx * Math.sqrt(Math.max(0, 1 - t * t)));
      for (let dx = -half; dx <= half; dx++) {
        const edge = Math.hypot(dx / s.rx, dy / s.ry);
        const v = rnd();
        if (edge < 0.55 ? v < 0.92 : v < (1.05 - edge) * 1.3) g.p(s.x + dx, s.y + dy, edge < 0.4 && v < 0.5 ? '#66655d' : '#75756c');
      }
    }
  },

  floorDrain(g, s) {
    g.r(s.x, s.y, 9, 4, '#3d3d38');
    for (let i = 1; i < 9; i += 2) g.vl(s.x + i, s.y + 1, 2, '#1c1c1a');
    g.hl(s.x, s.y, 9, '#5a5a54');
  },

  tireStack(g, s) {
    const { x, y } = s;
    for (let i = 0; i < 3; i++) {
      const ty = y - 4 - i * 7;
      g.ell(x + 11, ty, 11, 3, '#1c1c1c');
      g.r(x, ty - 4, 23, 5, '#262626');
      g.ell(x + 11, ty - 5, 11, 3, '#303030');
      g.ell(x + 11, ty - 5, 6, 1, '#141414');
      for (let dx = 2; dx < 22; dx += 3) g.vl(x + dx, ty - 3, 3, '#1a1a1a');
    }
  },

  /** A very large tracked machine under a grey canvas tarp. */
  tarpMachine(g, s) {
    const { x, y } = s;
    const T = '#3c4b5e', TL = '#55677d', TD = '#232d3b', TDD = '#141a24', INK = '#0a0d14';
    const P = (pts) => pts.map(([px, py]) => [x + px, y + py]);
    // grounded slab shadow
    g.dith(x + 3, y - 1, 104, 3, 'rgba(10, 13, 20, 0.5)');
    // tracks showing under the hem
    g.r(x + 8, y - 11, 96, 11, '#111520');
    g.ell(x + 9, y - 6, 5, 5, '#111520');
    g.ell(x + 103, y - 6, 5, 5, '#111520');
    for (let dx = 6; dx < 106; dx += 4) g.vl(x + dx, y - 3, 3, '#2d3749');
    g.hl(x + 6, y - 1, 100, INK);
    for (const dx of [16, 40, 64, 88]) g.ell(x + dx, y - 6, 3, 2, '#3a465c');
    g.dith(x + 10, y - 5, 90, 2, '#242e3d');
    // the tarp
    const outline = [[0, -8], [1, -30], [6, -42], [22, -47], [30, -57], [48, -61], [52, -79], [58, -82], [84, -82],
      [90, -78], [93, -60], [104, -55], [109, -33], [110, -8]];
    g.poly(P(outline), T);
    // crisp 1px dark ink silhouette contour
    for (let i = 0; i < outline.length - 1; i++) {
      g.line(x + outline[i][0], y + outline[i][1], x + outline[i + 1][0], y + outline[i + 1][1], INK);
    }
    // shaded side beyond the cab, lit tops
    g.poly(P([[86, -80], [90, -78], [93, -60], [104, -55], [109, -33], [110, -8], [94, -8]]), TD);
    g.poly(P([[52, -79], [58, -82], [60, -82], [57, -8], [50, -8]]), TD);
    g.poly(P([[30, -57], [48, -61], [50, -58], [31, -53]]), TL);
    g.poly(P([[6, -42], [22, -47], [24, -44], [8, -38]]), TL);
    g.r(x + 59, y - 82, 26, 3, TL);
    // folds
    const folds = [[8, -38, 5, -9], [24, -44, 20, -9], [34, -54, 30, -9], [44, -58, 42, -9], [66, -80, 64, -9],
      [76, -80, 78, -9], [98, -56, 100, -9]];
    for (const [ax, ay, bx, by] of folds) {
      g.line(x + ax, y + ay, x + bx, y + by, TDD);
      g.line(x + ax + 1, y + ay, x + bx + 1, y + by, TL);
    }
    // rope around the middle and tie-downs
    for (let dx = 3; dx < 108; dx++) {
      const sag = Math.round(Math.sin((dx / 108) * Math.PI * 3) * 1.5);
      if (dx % 4 !== 3 && dx > (dx < 30 ? 2 : 0)) g.p(x + dx, y - 32 + sag + (dx > 50 && dx < 92 ? -6 : 0), '#c2b184');
    }
    // hem
    for (let i = 0; i < 14; i++) {
      const dy = [0, 1, 2, 1, 0, -1, 0, 2][i % 8];
      g.r(x + i * 8, y - 10 + dy, 8, 2, TDD);
      g.p(x + i * 8 + 4, y - 11 + dy, '#9fb2ca');
    }
    // one corner rides up over a strip of old yellow paint
    g.r(x + 2, y - 14, 9, 5, '#b0782c');
    g.hl(x + 2, y - 14, 9, '#e69f56');
    g.r(x + 2, y - 9, 2, 3, '#3c4b5e');
    g.r(x + 6, y - 9, 2, 3, '#3c4b5e');
    g.poly(P([[0, -8], [1, -22], [12, -15], [12, -13], [3, -13]]), T);
  },

  /** Older sedan up on a two-post lift, exhaust hanging down. */
  carOnLift(g, s) {
    const { x, y } = s;
    const U = y - (s.lift || 40);
    const B = s.body || '#7492a8', BL = shade(B, 1.2), BD = shade(B, 0.72), INK = '#232629';
    const post = '#c9a632', postD = '#947624', steel = '#2f3130';
    // grounded floor shadow under lifted sedan
    g.r(x + 8, y - 4, 88, 5, 'rgba(18,20,18,0.18)');
    // far post
    g.r(x + 37, y - 86, 6, 76, postD);
    g.frame(x + 37, y - 86, 6, 76, INK);
    g.r(x + 34, y - 12, 12, 2, steel);
    // body
    g.r(x + 2, U - 15, 100, 15, B);
    g.r(x, U - 11, 104, 9, B);
    g.poly([[x + 30, U - 15], [x + 39, U - 27], [x + 72, U - 27], [x + 84, U - 15]], BD);
    g.poly([[x + 34, U - 15], [x + 41, U - 25], [x + 54, U - 25], [x + 54, U - 15]], '#b4c4cb');
    g.poly([[x + 57, U - 15], [x + 57, U - 25], [x + 71, U - 25], [x + 79, U - 15]], '#b4c4cb');
    g.line(x + 36, U - 17, x + 41, U - 24, '#dce6ea');
    g.hl(x + 40, U - 27, 32, BL);
    g.hl(x + 39, U - 28, 34, INK);
    g.hl(x + 2, U - 15, 100, BL);
    g.hl(x + 2, U - 16, 28, INK);
    g.hl(x + 84, U - 16, 18, INK);
    g.vl(x, U - 11, 9, INK);
    g.vl(x + 103, U - 11, 9, INK);
    for (const dx of [32, 55, 81]) g.vl(x + dx, U - 14, 13, BD);
    g.r(x + 58, U - 11, 3, 1, '#c9ccd0');
    g.r(x + 35, U - 11, 3, 1, '#c9ccd0');
    g.hl(x + 1, U - 6, 102, '#aab0b4');
    g.r(x, U - 2, 104, 2, BD);
    // bumpers and lamps
    g.r(x - 1, U - 6, 4, 3, '#c9ccd0');
    g.r(x + 101, U - 6, 4, 3, '#c9ccd0');
    g.r(x, U - 11, 2, 3, '#ece6b4');
    g.r(x + 102, U - 11, 2, 3, '#a02c24');
    // a little honest rust
    g.dith(x + 88, U - 5, 6, 3, '#8a5a3a');
    // wheels hang a little once the weight is off them
    for (const cx of [x + 20, x + 84]) {
      g.ell(cx, U - 2, 9, 7, '#1a1a19');
      g.ell(cx, U + 2, 7, 7, '#242424');
      g.ell(cx, U + 2, 3, 3, '#a3a6a8');
      g.p(cx, U + 2, '#55585a');
    }
    // exhaust: fine at the front, hanging at the back
    g.hl(x + 30, U, 30, '#6e5a44');
    g.line(x + 60, U, x + 100, U + 9, '#7a5a3c');
    g.line(x + 60, U + 1, x + 100, U + 10, '#5c4530');
    g.ell(x + 78, U + 6, 8, 3, '#8a6e4e');
    g.hl(x + 72, U + 4, 10, '#a88a62');
    g.vl(x + 70, U, 4, '#33332f');
    // lift arms, pads, near post
    g.r(x + 22, U, 62, 2, steel);
    g.r(x + 22, U - 1, 5, 1, steel);
    g.r(x + 79, U - 1, 5, 1, steel);
    g.r(x + 49, y - 80, 8, 80, post);
    g.vl(x + 49, y - 80, 80, shade(post, 1.2));
    g.vl(x + 56, y - 80, 80, postD);
    g.r(x + 47, U - 4, 12, 9, postD);
    g.hl(x + 47, U - 4, 12, post);
    g.r(x + 44, y - 3, 18, 3, steel);
    g.hl(x + 44, y - 3, 18, '#55554f');
  },

  /** Red arc welder on a cart with coiled leads. */
  welderCart(g, s) {
    const { x, y } = s;
    const R = '#b2362a', RL = '#d05442', RD = '#7a2018', K = '#202124';
    g.r(x, y - 2, 26, 2, 'rgba(18,20,18,0.28)');
    // cart
    g.r(x, y - 7, 26, 2, '#44443f');
    g.ell(x + 5, y - 4, 3, 3, K);
    g.ell(x + 21, y - 4, 3, 3, K);
    g.p(x + 5, y - 4, '#8c8c86');
    g.p(x + 21, y - 4, '#8c8c86');
    // handle
    g.r(x + 22, y - 38, 2, 14, '#55554f');
    g.r(x + 2, y - 38, 2, 14, '#55554f');
    g.r(x + 2, y - 39, 22, 2, '#6b6b64');
    // body
    g.r(x + 2, y - 26, 22, 19, R);
    g.r(x + 2, y - 29, 22, 3, RL);
    g.frame(x + 2, y - 29, 22, 22, K);
    g.vl(x + 22, y - 26, 18, RD);
    g.hl(x + 3, y - 9, 20, RD);
    // dial, vents, lead sockets
    g.ell(x + 9, y - 19, 4, 4, '#d9d2b8');
    g.line(x + 9, y - 19, x + 11, y - 22, K);
    g.p(x + 9, y - 19, '#8a2a22');
    for (const dy of [-23, -21, -19, -17]) g.hl(x + 16, y + dy, 6, RD);
    g.r(x + 6, y - 12, 2, 2, '#c9a84a');
    g.r(x + 12, y - 12, 2, 2, '#c9a84a');
    g.r(x + 16, y - 13, 6, 3, '#d9d2b8');
    // coiled leads over the handle
    g.ring(x + 23, y - 31, 5, 6, K);
    g.ring(x + 23, y - 31, 4, 5, '#3a3a38');
    g.ring(x + 22, y - 30, 3, 4, K);
    g.r(x + 25, y - 25, 2, 5, '#55554f');
    g.r(x + 24, y - 20, 4, 2, '#b98a3a');
    // helmet left on top
    g.ell(x + 9, y - 32, 5, 3, '#2c2c2e');
    g.r(x + 6, y - 32, 6, 2, '#4a5a62');
  },

  /** Heavy welded steel workbench with a vise. */
  workbench(g, s) {
    const { x, y } = s, w = s.w || 62;
    const S = '#6c7076', SD = '#4c5056', SL = '#a2a6aa';
    // back legs, shelf, front legs
    g.r(x + 5, y - 27, 3, 22, '#3c4046');
    g.r(x + w - 8, y - 27, 3, 22, '#3c4046');
    g.r(x + 1, y - 11, w - 2, 3, SD);
    g.hl(x + 1, y - 11, w - 2, S);
    g.r(x + 9, y - 19, 11, 8, '#8a744e');
    g.hl(x + 9, y - 19, 11, '#a08a60');
    g.vl(x + 14, y - 19, 8, '#6e5c3c');
    g.r(x + 24, y - 17, 7, 6, '#3a5a7a');
    g.hl(x + 24, y - 17, 7, '#c9ccd0');
    g.r(x + 36, y - 15, 12, 4, '#33332f');
    g.r(x + 1, y - 27, 4, 27, S);
    g.vl(x + 1, y - 27, 27, SL);
    g.r(x + w - 5, y - 27, 4, 27, S);
    g.vl(x + w - 2, y - 27, 27, SD);
    // half-inch plate top
    g.r(x - 1, y - 36, w + 2, 7, SL);
    g.hl(x - 1, y - 36, w + 2, '#c2c6c9');
    g.r(x - 1, y - 29, w + 2, 3, S);
    g.frame(x - 1, y - 36, w + 2, 10, '#232629');
    g.hl(x, y - 28, w, SD);
    g.p(x + 22, y - 33, SD); g.p(x + 23, y - 32, SD); g.p(x + 30, y - 34, '#55524a'); g.r(x + 36, y - 32, 2, 1, '#55524a');
    // hammer
    g.r(x + 5, y - 33, 10, 1, '#8a6a40');
    g.r(x + 14, y - 35, 3, 4, '#2c2c2e');
    // vise
    g.r(x + 43, y - 39, 12, 4, '#2c4566');
    g.r(x + 45, y - 45, 8, 6, '#3a5a80');
    g.hl(x + 45, y - 45, 8, '#5578a0');
    g.r(x + 43, y - 48, 4, 4, '#55585c');
    g.r(x + 50, y - 48, 4, 4, '#55585c');
    g.hl(x + 43, y - 48, 4, '#9a9da0');
    g.hl(x + 50, y - 48, 4, '#9a9da0');
    g.hl(x + 53, y - 42, 6, '#b9bdc0');
    g.vl(x + 58, y - 45, 7, '#9a9da0');
  },

  /** Tall red rolling tool chest. */
  toolChest(g, s) {
    const { x, y } = s, w = s.w || 30, h = s.h || 54;
    const R = '#8f2d24', RL = '#b94437', RD = '#5c1a15', INK = '#0a0d14';
    const top = y - h;
    g.dith(x + 1, y - 2, w + 4, 3, 'rgba(10, 13, 20, 0.55)');
    g.r(x + 2, y - 3, 4, 3, INK);
    g.r(x + w - 6, y - 3, 4, 3, INK);
    // lower cabinet
    g.r(x, y - 31, w, 28, R);
    g.vl(x + 1, y - 30, 26, RL);
    g.vl(x + w - 2, y - 30, 26, RD);
    g.frame(x, y - 31, w, 28, INK);
    for (let i = 0; i < 4; i++) {
      const dy = y - 30 + i * 7;
      g.hl(x + 1, dy + 6, w - 2, RD);
      g.r(x + 5, dy + 2, w - 10, 1, '#d9e3ee');
    }
    // top chest
    g.r(x + 1, top + 4, w - 2, 19, R);
    g.r(x + 1, top, w - 2, 4, RL);
    g.frame(x + 1, top, w - 2, 23, INK);
    g.hl(x + 2, top + 1, w - 4, '#d97362');
    g.vl(x + w - 3, top + 4, 18, RD);
    for (let i = 0; i < 4; i++) {
      const dy = top + 5 + i * 4.5;
      g.hl(x + 2, dy + 3, w - 4, RD);
      g.r(x + 6, dy + 1, w - 12, 1, '#c9d4e0');
    }
    g.hl(x, y - 31, w, INK);
    // every drawer is labelled
    for (let i = 0; i < 4; i++) g.r(x + 2, y - 28 + i * 7, 2, 1, '#e6e2d2');
    g.r(x + w, y - 24, 1, 8, '#3f4c63');
  },

  /** Wooden pallet with bagged concrete mix (s.bags of them). */
  pallet(g, s) {
    const { x, y } = s, w = s.w || 40;
    const Wd = '#94744a', WL = '#b08e60', WD = '#6e5434';
    g.r(x, y - 2, w, 2, WD);
    for (const dx of [0, (w >> 1) - 2, w - 4]) g.r(x + dx, y - 5, 4, 3, Wd);
    g.r(x, y - 7, w, 2, Wd);
    g.r(x + 1, y - 10, w - 2, 3, WL);
    for (let dx = 7; dx < w - 2; dx += 8) g.vl(x + dx, y - 10, 3, WD);
    const n = s.bags == null ? 6 : s.bags;
    for (let i = 0; i < n; i++) {
      const col = i % 2, row = (i / 2) | 0;
      const bx = x + 1 + col * 19 + (row & 1), by = y - 10 - (row + 1) * 6;
      g.r(bx, by, 18, 6, '#a5a398');
      g.hl(bx + 1, by, 16, '#bdbbb0');
      g.hl(bx, by + 5, 18, '#7c7a70');
      g.p(bx, by, '#86847a');
      g.p(bx + 17, by, '#86847a');
      g.r(bx + 6, by + 2, 6, 2, '#8a3a30');
      g.p(bx + 13, by + 2, '#55534c');
      g.p(bx + 14, by + 3, '#55534c');
    }
  },

  /** Parts counter along the bottom of the frame. */
  counter(g, s) {
    const { x, y } = s, w = s.w || 120, top = s.top || y - 35;
    g.r(x, top, w, 8, '#bdb39a');
    g.hl(x, top, w, '#cfc5ac');
    g.dith(x + 30, top + 2, 40, 4, '#b3a98f');
    g.r(x, top + 8, w, 2, '#7d7460');
    g.r(x, top + 10, w, y - top - 10, '#6a5740');
    for (let dx = 6; dx < w; dx += 10) g.vl(x + dx, top + 10, y - top - 10, '#584734');
    g.vl(x, top + 8, y - top - 8, '#4c3d2c');
    g.hl(x, top + 10, w, '#4c3d2c');
  },

  register(g, s) {
    const { x, y } = s;
    g.r(x, y - 12, 18, 12, '#5a5c58');
    g.r(x + 1, y - 17, 16, 6, '#6c6e6a');
    g.r(x + 3, y - 16, 12, 3, '#1c2a1e');
    g.r(x + 9, y - 15, 5, 1, '#5ad07a');
    for (let r = 0; r < 3; r++) for (let c = 0; c < 5; c++) g.p(x + 3 + c * 3, y - 9 + r * 2, '#c9c6b8');
    g.hl(x, y - 3, 18, '#3a3c38');
    g.hl(x, y - 12, 18, '#7d7f7a');
  },

  /** Overstuffed three-ring binder lying on a counter. */
  binder(g, s) {
    const { x, y } = s;
    g.r(x + 1, y - 3, 20, 3, '#1c2438');
    g.r(x + 2, y - 8, 19, 5, '#e6e2d2');
    for (const dy of [-7, -5]) g.hl(x + 3, y + dy, 18, '#b9b5a4');
    g.r(x, y - 10, 20, 2, '#28324a');
    g.hl(x, y - 10, 20, '#3d4a68');
    g.r(x, y - 10, 2, 10, '#28324a');
    g.r(x + 21, y - 7, 2, 1, '#d8b040');
    g.r(x + 21, y - 5, 2, 1, '#b04a34');
    g.r(x + 20, y - 9, 3, 1, '#e6e2d2');
    g.r(x + 5, y - 10, 8, 1, '#d9d4c0');
  },

  /** Greasy black desk phone. */
  deskPhone(g, s) {
    const { x, y } = s;
    g.r(x + 1, y - 5, 15, 5, '#1c1c1e');
    g.r(x + 2, y - 7, 13, 2, '#28282a');
    g.r(x, y - 10, 17, 3, '#1c1c1e');
    g.r(x, y - 9, 4, 4, '#1c1c1e');
    g.r(x + 13, y - 9, 4, 4, '#1c1c1e');
    g.hl(x + 1, y - 10, 15, '#4a4a4e');
    for (let r = 0; r < 2; r++) for (let c = 0; c < 3; c++) g.p(x + 6 + c * 2, y - 5 + r * 2, '#8c8c86');
    g.p(x + 13, y - 3, '#b03a2a');
    for (let i = 0; i < 5; i++) g.p(x - 1 - (i & 1), y - 5 + i, '#333336');
  },

  /** Anvil on a stump. */
  anvil(g, s) {
    const { x, y } = s;
    g.r(x + 2, y - 1, 13, 2, 'rgba(18,20,18,0.28)');
    g.r(x + 3, y - 9, 11, 9, '#735634');
    g.vl(x + 4, y - 8, 7, '#8f7048');
    g.vl(x + 8, y - 8, 7, '#5a4428');
    g.frame(x + 3, y - 9, 11, 9, '#2a1e13');
    g.hl(x + 4, y - 8, 9, '#9c7c50');
    g.r(x + 5, y - 11, 7, 2, '#2a2d32');
    g.r(x + 6, y - 13, 5, 2, '#3a3e44');
    g.r(x + 2, y - 17, 14, 4, '#3a3e44');
    g.frame(x + 2, y - 17, 14, 4, '#1e2024');
    g.hl(x + 3, y - 16, 12, '#868b92');
    g.r(x - 2, y - 16, 4, 2, '#3a3e44');
    g.p(x - 3, y - 16, '#1e2024');
    g.hl(x - 2, y - 16, 4, '#868b92');
  },

  /** Flattened sheet steel, one layer per thing that ended up on the pile. */
  platePile(g, s, k) {
    const { x, y } = s;
    g.r(x, y - 2, 26, 2, '#3a2b1d');
    const n = clamp(k.count || 1, 1, 6);
    for (let i = 0; i < n; i++) {
      const py = y - 4 - i * 2, dx = [0, 2, -1, 1, 0, 2][i];
      g.r(x + dx, py, 25, 2, i & 1 ? '#52627a' : '#6e8099');
      g.hl(x + dx, py, 25, '#9fb2ca');
      g.p(x + dx, py, '#0a0d14');
      g.p(x + dx + 24, py, '#0a0d14');
    }
    g.r(x + 1, y - 6 - (n - 1) * 2, 25, 2, '#9fb2ca');
    g.hl(x + 1, y - 6 - (n - 1) * 2, 25, '#d9e3ee');
    g.frame(x, y - 6 - (n - 1) * 2, 27, 4 + n * 2, '#0a0d14');
  },
};

/* ------------------------------------------------------------------------------------------------
 * The man: Harvey. Small, plain, middle-aged; work shirt, bib overalls, full beard, trucker hat.
 * Feet at (x, y). The beard, the bib and the hat's pale front panel are drawn only when the palette
 * (act2_rooms.json -> character.palette) names their colours, so the figure stays data-driven.
 * ---------------------------------------------------------------------------------------------- */

function drawMan(g, x, y, face, frame, moving, C, idleTick = 0) {
  const flip = face === 'left';
  const R = (dx, dy, w, h, col) => g.r(flip ? x - dx - w + 1 : x + dx, y + dy, w, h, col);
  const breathe = !moving && ((idleTick >> 3) & 1) === 1 ? -1 : 0;
  const bob = moving ? ((frame & 1) ? -1 : 0) : breathe;
  const eyeBlink = !moving && (idleTick % 32) === 0;
  const INK = C.ink || '#0a0d14';
  const SKIN_L = C.skinLight || shade(C.skin, 1.14);
  const BEARD_D = C.beardDark || shade(C.beard || '#6b5a4a', 0.72);
  const SHIRT_L = C.shirtLight || shade(C.shirt, 1.18);
  const TROU_L = C.trousersLight || shade(C.trousers, 1.2);
  const BOOT_L = C.bootsLight || shade(C.boots, 1.24);

  // Bayer-dithered grounded 16-bit floor shadow
  g.dith(x - 8, y - 2, 17, 3, 'rgba(10, 13, 20, 0.56)');
  g.dith(x - 6, y - 3, 13, 5, 'rgba(10, 13, 20, 0.36)', 1);

  if (face === 'left' || face === 'right') {
    // [nearThigh, nearShin, nearLift, farThigh, farShin, farLift]
    const pose = moving
      ? [[1, 3, 0, -2, -4, 1], [0, 0, 0, -1, -2, 3], [-2, -4, 1, 1, 3, 0], [-1, -2, 3, 0, 0, 0]][frame & 3]
      : [0, 0, 0, -1, -1, 0];
    const leg = (th, sh, lift, col, hi, boot, isNear) => {
      R(th - 3, -22, 7, 9, INK);
      R(sh - 3, -13 - lift, 7, 10, INK);
      R(sh - 3, -4 - lift, 9, 5, INK);
      R(th - 2, -22, 5, 9, col);
      R(sh - 2, -13 - lift, 5, 10, col);
      if (isNear) {
        R(sh + 1, -13 - lift, 1, 9, hi);
        R(th, -17, 2, 3, hi);
      }
      R(sh - 2, -3 - lift, 7, 3, boot);
      if (isNear) R(sh + 2, -3 - lift, 3, 1, BOOT_L);
    };
    const swing = moving ? [-3, 0, 3, 0][frame & 3] : 0;
    // far arm, far leg, near leg
    R(-2 - swing, -36 + bob, 5, 12, INK);
    R(-1 - swing, -36 + bob, 3, 11, C.shirtDark);
    leg(pose[3], pose[4], pose[5], C.trousersDark, C.trousers, shade(C.boots, 0.78), false);
    leg(pose[0], pose[1], pose[2], C.trousers, TROU_L, C.boots, true);
    // torso with sculpted shoulders & denim bib
    R(-6, -39 + bob, 12, 18, INK);
    R(5, -32 + bob, 2, 10, INK);
    R(-5, -38 + bob, 10, 16, C.shirt);
    R(5, -31 + bob, 1, 8, C.shirt);
    R(-3, -38 + bob, 6, 2, SHIRT_L);
    R(3, -37 + bob, 1, 13, SHIRT_L);
    R(-5, -38 + bob, 2, 15, C.shirtDark);
    R(-5, -23 + bob, 11, 1, C.belt);
    R(2, -35 + bob, 2, 1, C.patch);
    if (C.bib) {
      R(1, -34 + bob, 4, 11, C.bib);
      R(4, -33 + bob, 1, 9, C.bibLight || C.bib);
      R(-1, -38 + bob, 2, 5, C.bib);
      R(1, -34 + bob, 2, 1, C.buckle || C.bib);
      R(-5, -24 + bob, 6, 1, C.bibDark || C.bib);
    }
    // near arm (cuffed sleeve + shaded hand)
    const a1 = Math.round(swing / 3), a2 = Math.round((swing * 2) / 3);
    R(-3 + a1, -38 + bob, 6, 8, INK);
    R(-3 + a2, -32 + bob, 6, 7, INK);
    R(-3 + swing, -27 + bob, 5, 4, INK);
    R(-2 + a1, -37 + bob, 4, 6, C.shirtDark);
    R(-1 + a1, -37 + bob, 2, 5, SHIRT_L);
    R(-2 + a2, -31 + bob, 4, 5, C.shirtDark);
    R(-2 + swing, -26 + bob, 3, 2, C.skin);
    R(-1 + swing, -26 + bob, 2, 1, SKIN_L);
    // sculpted head with hooded brow shadow & salt-and-pepper beard clusters
    R(-4, -48 + bob, 9, 10, INK);
    R(4, -44 + bob, 2, 4, INK);
    R(-1, -39 + bob, 3, 1, C.skinDark);
    R(-3, -47 + bob, 7, 8, C.skin);
    R(1, -46 + bob, 2, 3, SKIN_L);
    R(-3, -45 + bob, 2, 5, C.hair);
    R(-1, -44 + bob, 1, 2, C.skinDark);
    R(1, -45 + bob, 3, 1, C.skinDark); // hooded brow
    R(2, -44 + bob, 1, 1, eyeBlink ? C.skinDark : INK);
    R(4, -43 + bob, 1, 2, SKIN_L);
    R(2, -42 + bob, 2, 1, C.hair);
    if (C.beard) {
      R(-2, -42 + bob, 6, 3, C.beard);
      R(-3, -44 + bob, 2, 3, BEARD_D);
      R(0, -39 + bob, 4, 2, C.beard);
      R(1, -37 + bob, 2, 1, BEARD_D);
      R(2, -40 + bob, 1, 2, C.beardGrey || C.beard);
      R(0, -41 + bob, 1, 1, C.beardGrey || C.beard);
    }
    // sculpted trucker hat
    R(-5, -51 + bob, 10, 5, INK);
    R(-4, -52 + bob, 8, 2, INK);
    R(3, -48 + bob, 6, 3, INK);
    R(-4, -50 + bob, 8, 4, C.cap);
    R(-3, -51 + bob, 6, 1, shade(C.cap, 1.2));
    R(3, -47 + bob, 5, 1, C.capDark);
    if (C.capFront) {
      R(-4, -50 + bob, 4, 3, C.capMesh || C.cap);
      R(0, -51 + bob, 4, 4, C.capFront);
    }
    R(1, -50 + bob, 2, 2, C.capLight);
    return;
  }

  const back = face === 'up';
  const liftL = moving && (frame & 3) === 0 ? 3 : 0;
  const liftR = moving && (frame & 3) === 2 ? 3 : 0;
  const swing = moving ? [1, 0, -1, 0][frame & 3] : 0;
  // legs & cuffed boots with crisp ink outline
  R(-7, -22, 7, 20 - liftL, INK);
  R(0, -22, 7, 20 - liftR, INK);
  R(-8, -4 - liftL, 8, 5, INK);
  R(0, -4 - liftR, 8, 5, INK);
  R(-6, -22, 5, 19 - liftL, C.trousers);
  R(1, -22, 5, 19 - liftR, C.trousers);
  R(-4, -21, 1, Math.max(0, 16 - liftL), TROU_L);
  R(3, -21, 1, Math.max(0, 16 - liftR), TROU_L);
  R(-1, -22, 2, 5, C.trousersDark);
  R(-7, -3 - liftL, 6, 3, C.boots);
  R(1, -3 - liftR, 6, 3, C.boots);
  R(-6, -3 - liftL, 3, 1, BOOT_L);
  R(2, -3 - liftR, 3, 1, BOOT_L);
  // arms with ink contour + cuffed highlight
  R(-11, -38 + bob + swing, 5, 17, INK);
  R(6, -38 + bob - swing, 5, 17, INK);
  R(-10, -37 + bob + swing, 3, 13, C.shirtDark);
  R(7, -37 + bob - swing, 3, 13, C.shirtDark);
  R(-9, -37 + bob + swing, 1, 10, SHIRT_L);
  R(8, -37 + bob - swing, 1, 10, SHIRT_L);
  R(-10, -24 + bob + swing, 3, 2, C.skin);
  R(7, -24 + bob - swing, 3, 2, C.skin);
  // sculpted torso + shoulders + collar
  R(-8, -39 + bob, 16, 18, INK);
  R(-7, -38 + bob, 14, 16, C.shirt);
  R(-6, -38 + bob, 12, 2, SHIRT_L);
  R(-7, -38 + bob, 1, 15, C.shirtDark);
  R(6, -38 + bob, 1, 15, C.shirtDark);
  R(-7, -23 + bob, 14, 1, C.belt);
  if (back) {
    R(-6, -34 + bob, 12, 1, C.shirtDark);
  } else {
    R(-1, -37 + bob, 1, 14, C.shirtDark);
    R(2, -35 + bob, 3, 2, C.patch);
    R(-1, -23 + bob, 2, 1, '#c8ad4e');
    R(-2, -38 + bob, 3, 1, C.skinDark);
  }
  if (C.bib) {
    if (back) {
      R(-5, -38 + bob, 2, 9, C.bib);
      R(3, -38 + bob, 2, 9, C.bib);
      R(-6, -30 + bob, 12, 7, C.bib);
      R(-6, -30 + bob, 12, 1, C.bibLight || C.bib);
      R(-1, -29 + bob, 2, 6, C.bibDark || C.bib);
    } else {
      R(-5, -38 + bob, 2, 5, C.bib);
      R(3, -38 + bob, 2, 5, C.bib);
      R(-5, -34 + bob, 10, 11, C.bib);
      R(-5, -34 + bob, 10, 1, C.bibLight || C.bib);
      R(4, -33 + bob, 1, 10, C.bibDark || C.bib);
      R(-5, -34 + bob, 2, 1, C.buckle || C.bib);
      R(3, -34 + bob, 2, 1, C.buckle || C.bib);
      R(-2, -31 + bob, 4, 4, C.bibDark || C.bib);
      R(-2, -31 + bob, 4, 1, C.bibLight || C.bib);
    }
  }
  // head with ink outline, brow shade & salt-and-pepper beard
  R(-5, -48 + bob, 10, 10, INK);
  R(-6, -45 + bob, 12, 4, INK);
  R(-2, -39 + bob, 4, 1, C.skinDark);
  R(-4, -47 + bob, 8, 8, C.skin);
  if (back) {
    R(-4, -46 + bob, 8, 4, C.hair);
    R(-5, -44 + bob, 1, 2, C.skinDark);
    R(4, -44 + bob, 1, 2, C.skinDark);
  } else {
    R(-3, -47 + bob, 6, 2, SKIN_L);
    R(-4, -46 + bob, 1, 3, C.hair);
    R(3, -46 + bob, 1, 3, C.hair);
    R(-3, -45 + bob, 6, 1, C.skinDark); // hooded brow shade
    R(-2, -44 + bob, 1, 1, eyeBlink ? C.skinDark : INK);
    R(1, -44 + bob, 1, 1, eyeBlink ? C.skinDark : INK);
    R(-2, -42 + bob, 4, 1, C.hair);
    R(-5, -44 + bob, 1, 2, C.skinDark);
    R(4, -44 + bob, 1, 2, C.skinDark);
    if (C.beard) {
      R(-4, -43 + bob, 8, 4, C.beard);
      R(-5, -44 + bob, 1, 4, BEARD_D);
      R(4, -44 + bob, 1, 4, BEARD_D);
      R(-3, -39 + bob, 6, 2, C.beard);
      R(-2, -37 + bob, 4, 1, BEARD_D);
      R(-1, -42 + bob, 2, 1, INK);
      R(-2, -40 + bob, 1, 2, C.beardGrey || C.beard);
      R(2, -41 + bob, 1, 1, C.beardGrey || C.beard);
      R(0, -38 + bob, 1, 1, C.beardGrey || C.beard);
    }
  }
  // cap with crisp stepped crown & brim silhouette
  R(-6, -51 + bob, 12, 5, INK);
  R(-5, -52 + bob, 10, 2, INK);
  R(-5, -50 + bob, 10, 3, C.cap);
  R(-4, -51 + bob, 8, 1, shade(C.cap, 1.2));
  if (back) {
    R(-5, -47 + bob, 10, 1, C.cap);
    if (C.capMesh) R(-4, -50 + bob, 8, 3, C.capMesh);
    R(-1, -47 + bob, 2, 1, C.capDark);
  } else {
    R(-5, -47 + bob, 10, 1, C.capDark);
    if (C.capFront) R(-3, -51 + bob, 6, 4, C.capFront);
    R(-1, -50 + bob, 2, 2, C.capLight);
  }
}

/** Subtle 4-frame 16-bit interactive pixel glint star over clickable objects (diegetic signifier). */
function drawGlint(g, x, y, step) {
  const px = Math.round(x);
  const py = Math.round(y);
  if (step === 0) {
    g.p(px, py, '#fff8d8');
  } else if (step === 1) {
    g.p(px, py, '#fff8d8');
    g.p(px - 1, py, '#f7cc78');
    g.p(px + 1, py, '#f7cc78');
    g.p(px, py - 1, '#f7cc78');
    g.p(px, py + 1, '#f7cc78');
  } else if (step === 2) {
    g.p(px, py, '#ffffff');
    g.hl(px - 1, py, 3, '#fff8d8');
    g.vl(px, py - 1, 3, '#fff8d8');
    g.p(px - 2, py, '#f0aa5a');
    g.p(px + 2, py, '#f0aa5a');
    g.p(px, py - 2, '#f0aa5a');
    g.p(px, py + 2, '#f0aa5a');
  } else if (step === 3) {
    g.p(px, py, '#f7cc78');
    g.p(px - 1, py, '#d89b63');
    g.p(px + 1, py, '#d89b63');
    g.p(px, py - 1, '#d89b63');
    g.p(px, py + 1, '#d89b63');
  }
}

/* ------------------------------------------------------------------------------------------------
 * Walkable floor: polygon minus furniture footprints, on a coarse grid with A* and string-pulling.
 * ---------------------------------------------------------------------------------------------- */

function pointInPoly(x, y, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

class WalkMap {
  constructor(polygon, footprints, w, h, cell = 4) {
    this.polygon = polygon;
    this.footprints = footprints;
    this.cell = cell;
    this.cols = Math.ceil(w / cell);
    this.rows = Math.ceil(h / cell);
    this.grid = new Uint8Array(this.cols * this.rows);
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        this.grid[r * this.cols + c] = this.free(c * cell + cell / 2, r * cell + cell / 2) ? 1 : 0;
      }
    }
  }

  free(x, y) {
    if (!pointInPoly(x, y, this.polygon)) return false;
    for (const [fx, fy, fw, fh] of this.footprints) {
      if (x >= fx - 3 && x <= fx + fw + 3 && y >= fy - 1 && y <= fy + fh + 1) return false;
    }
    return true;
  }

  cellOf(x, y) {
    return [clamp(Math.floor(x / this.cell), 0, this.cols - 1), clamp(Math.floor(y / this.cell), 0, this.rows - 1)];
  }

  center(c, r) {
    return [c * this.cell + this.cell / 2, r * this.cell + this.cell / 2];
  }

  /** Nearest free point to (x, y): the point itself if free, otherwise the centre of the closest free cell. */
  nearest(x, y) {
    if (this.free(x, y)) return [x, y];
    let best = null, bestD = Infinity;
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        if (!this.grid[r * this.cols + c]) continue;
        const [cx, cy] = this.center(c, r);
        const d = (cx - x) * (cx - x) + (cy - y) * (cy - y) * 1.6;
        if (d < bestD) { bestD = d; best = [cx, cy]; }
      }
    }
    return best || [x, y];
  }

  clear(ax, ay, bx, by) {
    const dist = Math.hypot(bx - ax, by - ay);
    const steps = Math.max(1, Math.ceil(dist / 2));
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      if (!this.free(ax + (bx - ax) * t, ay + (by - ay) * t)) return false;
    }
    return true;
  }

  /** Path from a to b as a list of points (excluding a). Both ends are snapped to free floor. */
  path(ax, ay, bx, by) {
    const [sx, sy] = this.nearest(ax, ay);
    const [tx, ty] = this.nearest(bx, by);
    if (this.clear(sx, sy, tx, ty)) return [[tx, ty]];

    const { cols, rows, grid } = this;
    const [sc, sr] = this.cellOf(sx, sy), [tc, tr] = this.cellOf(tx, ty);
    const start = sr * cols + sc, goal = tr * cols + tc;
    const cost = new Float32Array(cols * rows).fill(Infinity);
    const from = new Int32Array(cols * rows).fill(-1);
    const open = [start];
    const inOpen = new Uint8Array(cols * rows);
    const fScore = new Float32Array(cols * rows).fill(Infinity);
    cost[start] = 0;
    fScore[start] = 0;
    inOpen[start] = 1;
    const hEst = (i) => Math.hypot((i % cols) - tc, ((i / cols) | 0) - tr);
    let found = false;
    while (open.length) {
      let bi = 0;
      for (let i = 1; i < open.length; i++) if (fScore[open[i]] < fScore[open[bi]]) bi = i;
      const cur = open.splice(bi, 1)[0];
      inOpen[cur] = 0;
      if (cur === goal) { found = true; break; }
      const c = cur % cols, r = (cur / cols) | 0;
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (!dr && !dc) continue;
          const nc = c + dc, nr = r + dr;
          if (nc < 0 || nr < 0 || nc >= cols || nr >= rows) continue;
          const ni = nr * cols + nc;
          // start and goal cells are allowed even if their centres are blocked: the exact points are free
          if (!grid[ni] && ni !== goal) continue;
          if (dr && dc && (!grid[r * cols + nc] || !grid[nr * cols + c])) continue;
          const g2 = cost[cur] + (dr && dc ? 1.4142 : 1);
          if (g2 < cost[ni]) {
            cost[ni] = g2;
            from[ni] = cur;
            fScore[ni] = g2 + hEst(ni);
            if (!inOpen[ni]) { open.push(ni); inOpen[ni] = 1; }
          }
        }
      }
    }
    if (!found) return [[tx, ty]];

    const cells = [];
    for (let i = goal; i !== -1 && i !== start; i = from[i]) cells.push(this.center(i % cols, (i / cols) | 0));
    cells.reverse();
    if (cells.length) cells[cells.length - 1] = [tx, ty];
    else cells.push([tx, ty]);

    // string-pull
    const out = [];
    let px = sx, py = sy, i = 0;
    while (i < cells.length) {
      let j = cells.length - 1;
      while (j > i && !this.clear(px, py, cells[j][0], cells[j][1])) j--;
      out.push(cells[j]);
      [px, py] = cells[j];
      i = j + 1;
    }
    return out;
  }
}

/* ------------------------------------------------------------------------------------------------
 * RoomView
 * ---------------------------------------------------------------------------------------------- */

const DOOR_CLOSE_MS = 900;
const DIM_MS = 1400;
const FADE_MS = 240;

export class RoomView {
  constructor(container, roomsData, { onInteract } = {}) {
    this.container = container;
    this.data = roomsData || { rooms: {} };
    this.onInteract = onInteract || (() => {});
    this.W = this.data.buffer?.w || 320;
    this.H = this.data.buffer?.h || 240;

    container.textContent = '';
    container.classList.add('room-view');
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'room-canvas';
    this.canvas.setAttribute('role', 'img');
    this.canvas.setAttribute('aria-label', 'The room');
    container.appendChild(this.canvas);
    this.ctx = this.canvas.getContext('2d');

    this.buf = document.createElement('canvas');
    this.buf.width = this.W;
    this.buf.height = this.H;
    this.g = new Pix(this.buf.getContext('2d'), this.W, this.H);
    this.bg = document.createElement('canvas');
    this.bg.width = this.W;
    this.bg.height = this.H;
    this.gbg = new Pix(this.bg.getContext('2d'), this.W, this.H);

    this.roomId = null;
    this.signature = '';
    this.statuses = {};
    this.ended = false;
    this.endedAt = 0;
    this.hotspots = [];
    this.sorted = [];
    this.backLayer = [];
    this.walkMap = null;
    this.man = { x: this.W / 2, y: this.H - 40, face: 'down' };
    this.walk = null;
    this.walkTimer = 0;
    this.fadeFrom = 0;
    this.bgDirty = true;
    this.dirty = true;
    this.lastBlink = null;
    this.lastAnimTick = null;
    this.scale = 1;
    this.debug = false;

    this.canvas.addEventListener('pointerdown', (e) => this.onPointerDown(e));
    this.canvas.addEventListener('pointermove', (e) => this.onPointerMove(e));
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    this.layoutMaxH = 0;
    this.layout = this.layout.bind(this);
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.layout());
      this.resizeObserver.observe(container);
    }
    window.addEventListener('resize', () => {
      this.layoutMaxH = 0;
      this.layout();
    });
    this.layout();

    this.tick = this.tick.bind(this);
    requestAnimationFrame(this.tick);
  }

  /* ---------- public contract ---------- */

  render(state, engine) {
    const ids = Object.keys(state.items);
    let signature = `${state.room}|${state.ended ? 1 : 0}|`;
    for (const id of ids) signature += state.items[id][0];
    if (signature === this.signature) return;
    this.signature = signature;

    this.statuses = { ...state.items };
    if (state.ended && !this.ended) this.endedAt = performance.now();
    if (!state.ended) this.endedAt = 0;
    this.ended = Boolean(state.ended);

    const previousRoom = this.roomId;
    const roomChanged = state.room !== previousRoom;
    this.roomId = state.room;
    this.container.dataset.room = state.room;
    const items = engine.getRoomItems(state.room);
    this.build(items);
    if (roomChanged) this.enterRoom(previousRoom, items);
    this.bgDirty = true;
    this.dirty = true;
    this.updateCursor(null);
  }

  getHotspotCenter(itemId) {
    const hs = this.hotspots.find((h) => h.item === itemId);
    if (!hs) return null;
    const pt = this.pointInsideHotspot(hs);
    const rect = this.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    return {
      x: rect.left + (pt[0] / this.W) * rect.width,
      y: rect.top + (pt[1] / this.H) * rect.height,
    };
  }

  /** Outline hit rectangles and the walkable grid (development aid; never on in play). */
  setDebug(on) {
    this.debug = Boolean(on);
    this.dirty = true;
  }

  /* ---------- building a room from data ---------- */

  room() {
    return this.data.rooms?.[this.roomId] || null;
  }

  conditionCount(when) {
    if (!when) return 1;
    const wanted = Array.isArray(when.status) ? when.status : [when.status || 'sold'];
    let n = 0;
    for (const id of when.items || []) if (wanted.includes(this.statuses[id])) n++;
    return n >= (when.min || 1) ? n : 0;
  }

  build(items) {
    const room = this.room() || { hotspots: [], props: [] };
    const placements = room.hotspots || [];
    const drawables = [];
    const footprints = [];
    this.hotspots = [];

    for (const prop of room.props || []) {
      const count = this.conditionCount(prop.when);
      if (!count) continue;
      drawables.push({ spec: prop, count });
      if (prop.footprint) footprints.push(prop.footprint);
    }

    let unplaced = 0;
    for (const it of items) {
      let place = placements.find((h) => h.item === it.id);
      if (!place) place = this.fallbackPlacement(it.id, unplaced++, room);
      const present = it.status === 'present';
      const specs = present ? [place] : [].concat(place.gone || []).map((gone) => ({ ...place, footprint: null, ...gone }));
      for (const spec of specs) {
        drawables.push({ spec, count: 1 });
        if (spec.footprint) footprints.push(spec.footprint);
      }
      const hit = place.hit || [place.x, place.y - 12, 16, 12];
      const glint = [
        Math.round(hit[0] + Math.max(2, hit[2] * 0.72)),
        Math.round(hit[1] + Math.max(2, Math.min(hit[3] * 0.28, hit[3] - 2))),
      ];
      this.hotspots.push({ item: it.id, present, glint, hit, area: hit[2] * hit[3], walkTo: place.walkTo, face: place.face || 'up' });
    }
    // smallest rectangle wins where hotspots overlap
    this.hotspots.sort((a, b) => a.area - b.area);
    for (const hs of this.hotspots) {
      if (this.hotspotAt(hs.glint[0], hs.glint[1]) !== hs) {
        const pt = this.pointInsideHotspot(hs);
        hs.glint = [Math.round(pt[0]), Math.round(pt[1])];
      }
    }

    this.backLayer = drawables.filter((d) => d.spec.layer === 'back');
    this.sorted = drawables
      .filter((d) => d.spec.layer !== 'back')
      .map((d) => ({ ...d, z: d.spec.z != null ? d.spec.z : d.spec.y }))
      .sort((a, b) => a.z - b.z);

    const polygon = room.walk?.polygon || [[0, this.H * 0.5], [this.W, this.H * 0.5], [this.W, this.H], [0, this.H]];
    this.walkMap = new WalkMap(polygon, footprints, this.W, this.H);
  }

  /** Any item the rooms data forgot still gets a plain box on the floor, so nothing is unreachable. */
  fallbackPlacement(itemId, n, room) {
    const floorY = (room.shell?.back?.[3] || this.H * 0.5) + 22;
    const x = 56 + (n % 9) * 26, y = floorY + Math.floor(n / 9) * 30;
    return {
      item: itemId, art: 'box', x, y, w: 16, h: 12,
      hit: [x - 1, y - 16, 18, 17], walkTo: [x + 8, y + 8], face: 'up',
      footprint: [x, y - 5, 16, 5],
    };
  }

  enterRoom(previousRoom, items) {
    this.cancelWalk();
    const room = this.room();
    let spot = null;
    if (previousRoom) {
      const door = items.find((it) => it.exitTo && it.exitTo.room === previousRoom);
      const hs = door && this.hotspots.find((h) => h.item === door.id);
      if (hs && hs.walkTo) {
        const opposite = { left: 'right', right: 'left', up: 'down', down: 'up' };
        spot = { x: hs.walkTo[0], y: hs.walkTo[1], face: opposite[hs.face] || 'down' };
      }
    }
    if (!spot) spot = room?.start || { x: this.W / 2, y: this.H - 40, face: 'down' };
    const [x, y] = this.walkMap.nearest(spot.x, spot.y);
    this.man = { x, y, face: spot.face || 'down' };
    this.fadeFrom = previousRoom ? performance.now() : 0;
  }

  /* ---------- geometry ---------- */

  layout() {
    const cw = this.container.clientWidth, ch = this.container.clientHeight;
    if (!cw || !ch) return;
    const scale = Math.min(cw / this.W, ch / this.H);
    const cssW = Math.max(1, Math.round(this.W * scale)), cssH = Math.max(1, Math.round(this.H * scale));
    const dpr = window.devicePixelRatio || 1;
    // Integer upscale of the low-res buffer, then let CSS fit it: every game pixel stays the same size.
    const k = clamp(Math.ceil(scale * dpr - 0.001), 1, 8);
    if (this.canvas.width !== this.W * k || this.canvas.height !== this.H * k) {
      this.canvas.width = this.W * k;
      this.canvas.height = this.H * k;
    }
    this.canvas.style.width = `${cssW}px`;
    this.canvas.style.height = `${cssH}px`;
    // Letterbox. Vertically, centre against the tallest the container has been at this window size:
    // the narration box below grows and shrinks as choices come and go, and the room should not bob with it.
    this.layoutMaxH = Math.max(this.layoutMaxH, ch);
    const top = Math.max(0, Math.min(Math.floor((this.layoutMaxH - cssH) / 2), ch - cssH));
    this.canvas.style.left = `${Math.floor((cw - cssW) / 2)}px`;
    this.canvas.style.top = `${top}px`;
    this.canvas.classList.toggle('is-integer-scale', Math.abs(scale * dpr - k) < 0.001);
    this.scale = scale;
    this.dirty = true;
  }

  toBuffer(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    return [((clientX - rect.left) / rect.width) * this.W, ((clientY - rect.top) / rect.height) * this.H];
  }

  hotspotAt(bx, by) {
    for (const hs of this.hotspots) {
      const [x, y, w, h] = hs.hit;
      if (bx >= x && bx < x + w && by >= y && by < y + h) return hs;
    }
    return null;
  }

  /** A buffer point inside the hotspot's rectangle that is not claimed by a smaller, overlapping hotspot. */
  pointInsideHotspot(hs) {
    const [x, y, w, h] = hs.hit;
    const cx = x + w / 2, cy = y + h / 2;
    if (this.hotspotAt(cx, cy) === hs) return [cx, cy];
    let best = null, bestD = Infinity;
    for (let py = y + 1.5; py < y + h - 1; py += 2) {
      for (let px = x + 1.5; px < x + w - 1; px += 2) {
        if (this.hotspotAt(px, py) !== hs) continue;
        const d = (px - cx) * (px - cx) + (py - cy) * (py - cy);
        if (d < bestD) { bestD = d; best = [px, py]; }
      }
    }
    return best || [cx, cy];
  }

  /* ---------- input ---------- */

  onPointerDown(e) {
    if (e.button != null && e.button !== 0) return;
    if (this.ended || !this.walkMap) return;
    const [bx, by] = this.toBuffer(e.clientX, e.clientY);
    const hs = this.hotspotAt(bx, by);
    if (hs) {
      const target = hs.walkTo || [hs.hit[0] + hs.hit[2] / 2, hs.hit[1] + hs.hit[3] + 6];
      this.walkTo(target[0], target[1], hs);
    } else {
      this.walkTo(bx, by, null);
    }
  }

  onPointerMove(e) {
    const [bx, by] = this.toBuffer(e.clientX, e.clientY);
    this.updateCursor(this.ended ? null : this.hotspotAt(bx, by));
  }

  updateCursor(hs) {
    const cursor = hs ? 'pointer' : 'default';
    if (this.canvas.style.cursor !== cursor) this.canvas.style.cursor = cursor;
  }

  /* ---------- walking ---------- */

  walkTo(x, y, hotspot) {
    const cfg = this.data.character || {};
    const points = this.walkMap.path(this.man.x, this.man.y, x, y);
    const segs = [];
    let px = this.man.x, py = this.man.y, total = 0;
    for (const [qx, qy] of points) {
      const len = Math.hypot(qx - px, qy - py);
      if (len > 0.01) { segs.push({ ax: px, ay: py, bx: qx, by: qy, len, at: total }); total += len; }
      px = qx; py = qy;
    }
    this.cancelWalk();
    if (total < 1.5) {
      this.arrive(hotspot);
      return;
    }
    const speed = Math.max(cfg.speed || 125, total / (cfg.maxWalkSeconds || 1.5));
    const now = performance.now();
    const walk = { segs, total, speed, start: now, hotspot };
    this.walk = walk;
    // If frames are not being delivered (hidden tab), still arrive on time.
    this.walkTimer = setTimeout(() => { if (this.walk === walk) this.finishWalk(); }, (total / speed) * 1000 + 120);
    this.dirty = true;
  }

  cancelWalk() {
    clearTimeout(this.walkTimer);
    this.walk = null;
  }

  finishWalk() {
    const walk = this.walk;
    if (!walk) return;
    const last = walk.segs[walk.segs.length - 1];
    this.man.x = last.bx;
    this.man.y = last.by;
    this.cancelWalk();
    this.arrive(walk.hotspot);
  }

  arrive(hotspot) {
    this.dirty = true;
    if (!hotspot) return;
    this.man.face = hotspot.face || this.man.face;
    this.onInteract(hotspot.item);
  }

  stepWalk(now) {
    const walk = this.walk;
    if (!walk) return;
    const dist = ((now - walk.start) / 1000) * walk.speed;
    if (dist >= walk.total) {
      this.finishWalk();
      return;
    }
    let seg = walk.segs[0];
    for (const s of walk.segs) if (s.at <= dist) seg = s;
    const t = clamp((dist - seg.at) / seg.len, 0, 1);
    this.man.x = seg.ax + (seg.bx - seg.ax) * t;
    this.man.y = seg.ay + (seg.by - seg.ay) * t;
    const dx = seg.bx - seg.ax, dy = seg.by - seg.ay;
    if (Math.abs(dx) >= Math.abs(dy) * 0.7) this.man.face = dx < 0 ? 'left' : 'right';
    else this.man.face = dy < 0 ? 'up' : 'down';
    this.man.frame = Math.floor(dist / 7) & 3;
  }

  drawHotspotGlints(g, now) {
    if (this.ended) return;
    const cycle = 5600;
    const frameMs = 120;
    for (let i = 0; i < this.hotspots.length; i++) {
      const hs = this.hotspots[i];
      if (!hs.present || !hs.glint) continue;
      const offset = (i * 1370) % cycle;
      const local = (now + offset) % cycle;
      if (local < frameMs * 4) {
        drawGlint(g, hs.glint[0], hs.glint[1], Math.floor(local / frameMs));
      }
    }
  }

  /* ---------- drawing ---------- */

  tick(now) {
    requestAnimationFrame(this.tick);
    if (!this.roomId) return;
    this.stepWalk(now);
    const blink = Math.floor(now / 600) & 1;
    const animTick = Math.floor(now / 120);
    const fading = this.fadeFrom && now - this.fadeFrom < FADE_MS + 40;
    const closing = this.ended && now - this.endedAt < DIM_MS + 60;
    if (closing) this.bgDirty = true;
    if (!(this.dirty || this.bgDirty || this.walk || fading || closing || blink !== this.lastBlink || animTick !== this.lastAnimTick)) return;
    this.lastBlink = blink;
    this.lastAnimTick = animTick;
    this.draw(now, blink, animTick);
  }

  paintContext(now, blink) {
    const room = this.room();
    const sinceEnd = this.ended ? now - this.endedAt : 0;
    return {
      P: room?.shell?.palette || {},
      shell: room?.shell || { vp: [this.W / 2, this.H / 3], back: [0, 0, this.W, this.H / 2] },
      blink: Boolean(blink),
      doorT: this.ended ? clamp(sinceEnd / DOOR_CLOSE_MS, 0, 1) : 0,
      lightsOff: this.ended && sinceEnd > DOOR_CLOSE_MS,
      count: 1,
    };
  }

  paint(g, d, k) {
    const painter = ART[d.spec.art] || ART.box;
    k.count = d.count;
    painter(g, d.spec, k);
  }

  drawBackground(k) {
    const g = this.gbg, room = this.room();
    const shell = room && SHELL[room.shell?.kind];
    if (shell) shell(g, room, k);
    else {
      g.r(0, 0, this.W, this.H, '#3a3a36');
      g.r(0, this.H / 2, this.W, this.H / 2, '#5a5a52');
    }
    for (const d of this.backLayer) this.paint(g, d, k);
    this.bgDirty = false;
  }

  draw(now, blink, animTick = 0) {
    const k = this.paintContext(now, blink);
    if (this.bgDirty) this.drawBackground(k);
    const g = this.g, c = g.c;
    c.drawImage(this.bg, 0, 0);

    const man = this.man;
    const mx = Math.round(man.x), my = Math.round(man.y);
    const colors = this.data.character?.palette || {};
    let manDrawn = false;
    for (const d of this.sorted) {
      if (!manDrawn && d.z > man.y) {
        drawMan(g, mx, my, man.face, man.frame || 0, Boolean(this.walk), colors, animTick);
        manDrawn = true;
      }
      this.paint(g, d, k);
    }
    if (!manDrawn) drawMan(g, mx, my, man.face, man.frame || 0, Boolean(this.walk), colors, animTick);

    this.drawHotspotGlints(g, now);

    if (this.debug) this.drawDebug(g);

    // Subtle 2B 16-bit Bayer-dithered corner vignette for frame depth
    const vw = 18;
    const vh = 14;
    for (let py = 0; py < vh; py++) {
      for (let px = 0; px < vw; px++) {
        const cornerD = (1 - px / vw) * (1 - py / vh);
        const thr = (BAYER2[py & 1][px & 1] + 0.5) / 4;
        if (cornerD * 0.85 > thr) {
          g.p(px, py, 'rgba(10, 13, 20, 0.45)');
          g.p(this.W - 1 - px, py, 'rgba(10, 13, 20, 0.45)');
          g.p(px, this.H - 1 - py, 'rgba(10, 13, 20, 0.45)');
          g.p(this.W - 1 - px, this.H - 1 - py, 'rgba(10, 13, 20, 0.45)');
        }
      }
    }

    // The bay door is down: the lights go off. Nothing else happens.
    if (this.ended) {
      const sinceEnd = now - this.endedAt;
      const dim = clamp((sinceEnd - DOOR_CLOSE_MS * 0.4) / (DIM_MS - DOOR_CLOSE_MS * 0.4), 0, 1);
      if (dim > 0) {
        c.fillStyle = `rgba(7, 9, 15, ${(0.2 + 0.52 * dim).toFixed(3)})`;
        c.fillRect(0, 0, this.W, this.H);
      }
    }
    if (this.fadeFrom) {
      const f = 1 - clamp((now - this.fadeFrom) / FADE_MS, 0, 1);
      if (f > 0) {
        c.fillStyle = `rgba(8, 8, 10, ${f.toFixed(3)})`;
        c.fillRect(0, 0, this.W, this.H);
      } else {
        this.fadeFrom = 0;
      }
    }

    const out = this.ctx;
    out.imageSmoothingEnabled = false;
    out.drawImage(this.buf, 0, 0, this.canvas.width, this.canvas.height);
    this.dirty = false;
  }

  drawDebug(g) {
    const map = this.walkMap;
    if (map) {
      for (let r = 0; r < map.rows; r++) {
        for (let cidx = 0; cidx < map.cols; cidx++) {
          if (map.grid[r * map.cols + cidx]) g.p(cidx * map.cell + 1, r * map.cell + 1, '#40ff8080');
        }
      }
    }
    for (const hs of this.hotspots) {
      g.frame(hs.hit[0], hs.hit[1], hs.hit[2], hs.hit[3], '#ff40c0');
      if (hs.walkTo) g.r(hs.walkTo[0] - 1, hs.walkTo[1] - 1, 3, 3, '#40c0ff');
    }
  }
}
