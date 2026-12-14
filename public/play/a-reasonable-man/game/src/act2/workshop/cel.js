/* 2B 16-Bit SNES / Genesis pixel-art palette & rasterizer for the Bay 2 bench and close-up weld.
   Matches concepts/img/act2_b.png: crisp #0a0d14 pixel outlines, Bayer 2x2 ordered dithering,
   cool steel slate shadows vs. warm tungsten shop bounce, and cyan/amber arc glow. */
export const cel = {
  ink: '#0a0d14', outline: 2.2, fine: 1.1,
  wall: '#273044', wallLight: '#38445c', wallShadow: '#161b29', mortar: '#121621',
  floor: '#323d50', floorLight: '#4b5a70', shadow: '#111520',
  steel: '#6e8099', steelLight: '#9fb2ca', steelDark: '#3f4c63', edge: '#d9e3ee',
  paint: '#b06438', paintLight: '#e69f56', paintDark: '#6c3923',
  concrete: '#8a949e', wet: '#586270', aggregate: '#424b57',
  blue: '#7cc8d6', paper: '#152030',
  leather: '#a66d3f', leatherLight: '#d89b63', leatherDark: '#633c22',
  sleeve: '#566a82', sleeveLight: '#7f95ae', sleeveDark: '#344257',
  holder: '#2c3342', jaw: '#8e99aa', rod: '#dbe2eb',
  shade: 'rgba(8, 22, 24, 0.76)', halo: 'rgba(110, 203, 208, 0.32)',
  hot: ['#fff8d8', '#ffd872', '#f0943d', '#c7522a', '#7c3c30', '#96a2b2'],
  tungsten: '#f0aa5a', tungstenDeep: '#9e4425',
  cyan: '#6ecbd0', cyanBright: '#a4eef0',
  chest: '#8f2d24', chestDark: '#5c1a15', chestLight: '#b94437',
};

export const W = 960;
export const H = 540;
export const SCALE = 3;
export const PW = W / SCALE; // 320
export const PH = H / SCALE; // 180

export const BAYER2 = [
  [0, 2],
  [3, 1],
];

const rgbCache = new Map();
export function rgb(hex) {
  let c = rgbCache.get(hex);
  if (!c) {
    const n = parseInt(String(hex).replace('#', ''), 16);
    c = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    rgbCache.set(hex, c);
  }
  return c;
}

export function mixRgb(colA, colB, t) {
  const u = Math.max(0, Math.min(1, t));
  return [
    Math.round(colA[0] + (colB[0] - colA[0]) * u),
    Math.round(colA[1] + (colB[1] - colA[1]) * u),
    Math.round(colA[2] + (colB[2] - colA[2]) * u),
  ];
}

const C = new Proxy({}, { get: (_, key) => rgb(cel[key] || '#0a0d14') });

export function bayerPick(x, y, t, stops) {
  const clamped = Math.max(0, Math.min(0.9999, t));
  const scaled = clamped * (stops.length - 1);
  const idx = Math.floor(scaled);
  const frac = scaled - idx;
  const threshold = (BAYER2[y & 1][x & 1] + 0.5) / 4;
  return stops[Math.min(stops.length - 1, idx + (frac > threshold ? 1 : 0))];
}

function rand(seed) {
  let a = seed >>> 0;
  return () => {
    a = (Math.imul(a, 1664525) + 1013904223) >>> 0;
    return a / 4294967296;
  };
}

export class PixelBuf {
  constructor(w = PW, h = PH) {
    this.w = w;
    this.h = h;
    this.data = new Uint8ClampedArray(w * h * 4);
    this.canvas = null;
    this.offCtx = null;
    this.imgData = null;
  }

  clear() {
    this.data.fill(0);
  }

  setPx(x, y, col, a = 255) {
    x |= 0;
    y |= 0;
    if (x < 0 || y < 0 || x >= this.w || y >= this.h || a <= 0) return;
    const i = (y * this.w + x) << 2;
    const d = this.data;
    if (a >= 255 || d[i + 3] === 0) {
      d[i] = col[0];
      d[i + 1] = col[1];
      d[i + 2] = col[2];
      d[i + 3] = a >= 255 ? 255 : Math.round(a);
      return;
    }
    const sa = a / 255;
    const da = d[i + 3] / 255;
    const outA = sa + da * (1 - sa);
    if (outA <= 0) return;
    d[i] = Math.round((col[0] * sa + d[i] * da * (1 - sa)) / outA);
    d[i + 1] = Math.round((col[1] * sa + d[i + 1] * da * (1 - sa)) / outA);
    d[i + 2] = Math.round((col[2] * sa + d[i + 2] * da * (1 - sa)) / outA);
    d[i + 3] = Math.round(outA * 255);
  }

  fillRect(x, y, w, h, col, a = 255) {
    const x0 = Math.max(0, Math.round(x));
    const y0 = Math.max(0, Math.round(y));
    const x1 = Math.min(this.w, Math.round(x + w));
    const y1 = Math.min(this.h, Math.round(y + h));
    for (let py = y0; py < y1; py++) {
      for (let px = x0; px < x1; px++) this.setPx(px, py, col, a);
    }
  }

  strokeRect(x, y, w, h, col, a = 255) {
    const x0 = Math.round(x);
    const y0 = Math.round(y);
    const x1 = x0 + Math.round(w) - 1;
    const y1 = y0 + Math.round(h) - 1;
    this.line(x0, y0, x1, y0, col, 1, a);
    this.line(x1, y0, x1, y1, col, 1, a);
    this.line(x1, y1, x0, y1, col, 1, a);
    this.line(x0, y1, x0, y0, col, 1, a);
  }

  ditherRect(x, y, w, h, stops, tFn, a = 255) {
    const x0 = Math.max(0, Math.round(x));
    const y0 = Math.max(0, Math.round(y));
    const x1 = Math.min(this.w, Math.round(x + w));
    const y1 = Math.min(this.h, Math.round(y + h));
    for (let py = y0; py < y1; py++) {
      for (let px = x0; px < x1; px++) {
        this.setPx(px, py, bayerPick(px, py, tFn(px, py), stops), a);
      }
    }
  }

  line(x0, y0, x1, y1, col, thickness = 1, a = 255) {
    let ix0 = Math.round(x0);
    let iy0 = Math.round(y0);
    const ix1 = Math.round(x1);
    const iy1 = Math.round(y1);
    const dx = Math.abs(ix1 - ix0);
    const dy = -Math.abs(iy1 - iy0);
    const sx = ix0 < ix1 ? 1 : -1;
    const sy = iy0 < iy1 ? 1 : -1;
    let err = dx + dy;
    const r = thickness > 1 ? Math.floor(thickness / 2) : 0;
    for (let guard = 0; guard < 2000; guard++) {
      if (r === 0) {
        this.setPx(ix0, iy0, col, a);
      } else {
        for (let oy = -r; oy <= r; oy++) {
          for (let ox = -r; ox <= r; ox++) {
            if (ox * ox + oy * oy <= r * r + 0.5) this.setPx(ix0 + ox, iy0 + oy, col, a);
          }
        }
      }
      if (ix0 === ix1 && iy0 === iy1) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; ix0 += sx; }
      if (e2 <= dx) { err += dx; iy0 += sy; }
    }
  }

  strokePoly(pts, col, closed = true, thickness = 1, a = 255) {
    if (pts.length < 2) return;
    for (let i = 1; i < pts.length; i++) {
      this.line(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1], col, thickness, a);
    }
    if (closed) {
      this.line(pts[pts.length - 1][0], pts[pts.length - 1][1], pts[0][0], pts[0][1], col, thickness, a);
    }
  }

  fillPoly(pts, colorFn, a = 255) {
    if (pts.length < 3) return;
    let minY = this.h;
    let maxY = 0;
    for (const [, py] of pts) {
      if (py < minY) minY = py;
      if (py > maxY) maxY = py;
    }
    const yStart = Math.max(0, Math.floor(minY));
    const yEnd = Math.min(this.h - 1, Math.ceil(maxY));
    const pick = typeof colorFn === 'function' ? colorFn : () => colorFn;
    for (let py = yStart; py <= yEnd; py++) {
      const scanY = py + 0.5;
      const xs = [];
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const [x1, y1] = pts[j];
        const [x2, y2] = pts[i];
        if ((y1 <= scanY && y2 > scanY) || (y2 <= scanY && y1 > scanY)) {
          xs.push(x1 + ((scanY - y1) * (x2 - x1)) / (y2 - y1));
        }
      }
      xs.sort((u, v) => u - v);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const x0 = Math.max(0, Math.ceil(xs[k] - 0.5));
        const x1 = Math.min(this.w - 1, Math.floor(xs[k + 1] - 0.5));
        for (let px = x0; px <= x1; px++) {
          const out = pick(px, py);
          if (out) this.setPx(px, py, out, a);
        }
      }
    }
  }

  fillEllipse(cx, cy, rx, ry, col, a = 255) {
    const icx = Math.round(cx);
    const icy = Math.round(cy);
    const x0 = Math.max(0, Math.floor(icx - rx));
    const x1 = Math.min(this.w - 1, Math.ceil(icx + rx));
    const y0 = Math.max(0, Math.floor(icy - ry));
    const y1 = Math.min(this.h - 1, Math.ceil(icy + ry));
    const rx2 = Math.max(0.5, rx * rx);
    const ry2 = Math.max(0.5, ry * ry);
    const pick = typeof col === 'function' ? col : () => col;
    for (let py = y0; py <= y1; py++) {
      const dy = py - cy;
      for (let px = x0; px <= x1; px++) {
        const dx = px - cx;
        if ((dx * dx) / rx2 + (dy * dy) / ry2 <= 1) {
          const out = pick(px, py);
          if (out) this.setPx(px, py, out, a);
        }
      }
    }
  }

  strokeCircle(cx, cy, r, col, { dashed = false, dashPeriod = 4, a = 255 } = {}) {
    if (r <= 0.25) {
      this.setPx(Math.round(cx), Math.round(cy), col, a);
      return;
    }
    const steps = Math.max(24, Math.ceil(Math.PI * 2 * r * 2));
    let prevX = null;
    let prevY = null;
    let idx = 0;
    for (let s = 0; s < steps; s++) {
      const ang = (s / steps) * Math.PI * 2;
      const px = Math.round(cx + Math.cos(ang) * r);
      const py = Math.round(cy + Math.sin(ang) * r);
      if (px === prevX && py === prevY) continue;
      prevX = px;
      prevY = py;
      if (!dashed || (Math.floor(idx / dashPeriod) & 1) === 0) {
        this.setPx(px, py, col, a);
      }
      idx++;
    }
  }

  radialGlow(cx, cy, radius, rings) {
    const x0 = Math.max(0, Math.floor(cx - radius));
    const x1 = Math.min(this.w - 1, Math.ceil(cx + radius));
    const y0 = Math.max(0, Math.floor(cy - radius));
    const y1 = Math.min(this.h - 1, Math.ceil(cy + radius));
    for (let py = y0; py <= y1; py++) {
      for (let px = x0; px <= x1; px++) {
        const dist = Math.hypot(px - cx, py - cy) / radius;
        if (dist >= 1) continue;
        const threshold = (BAYER2[py & 1][px & 1] + 0.5) / 4;
        for (const ring of rings) {
          if (dist <= ring.r) {
            if (dist < ring.solid || (1 - (dist - ring.solid) / Math.max(0.01, ring.r - ring.solid)) > threshold) {
              this.setPx(px, py, ring.col, ring.a ?? 255);
            }
            break;
          }
        }
      }
    }
  }

  blitTo(ctx, targetW = W, targetH = H) {
    if (typeof document === 'undefined') return;
    if (!this.canvas) {
      this.canvas = document.createElement('canvas');
      this.canvas.width = this.w;
      this.canvas.height = this.h;
      this.offCtx = this.canvas.getContext('2d');
      this.imgData = this.offCtx.createImageData(this.w, this.h);
    }
    this.imgData.data.set(this.data);
    this.offCtx.putImageData(this.imgData, 0, 0);
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(this.canvas, 0, 0, this.w, this.h, 0, 0, targetW, targetH);
    ctx.restore();
  }
}

let bayBuf = null;
let weldBuf = null;

function getBayBuf() {
  if (!bayBuf) bayBuf = new PixelBuf(PW, PH);
  return bayBuf;
}

function getWeldBuf() {
  if (!weldBuf) weldBuf = new PixelBuf(PW, PH);
  return weldBuf;
}

/* ------------------------------------------------------------------------------------------------
 * Bay 2 Pixel Background (2B 16-Bit SNES / Genesis)
 * ---------------------------------------------------------------------------------------------- */

export function paintBay(ctx) {
  const b = getBayBuf();
  b.clear();
  const rng = rand(182);

  const wallStops = [C.wallShadow, C.wall, C.wallLight];
  const floorStops = [C.shadow, C.floor, C.floorLight];

  // 1. Cinderblock wall with warm tungsten top-left bounce and cool right-side steel shadow
  b.ditherRect(0, 0, PW, 96, wallStops, (x, y) => {
    const lampDist = Math.hypot((x - 72) * 0.65, y - 14);
    const warmLift = Math.max(0, 1 - lampDist / 120) * 0.72;
    const base = 0.78 - (y / 96) * 0.56 - (x / PW) * 0.28 + warmLift;
    return Math.max(0, Math.min(1, base));
  });

  // Cinderblock courses with crisp mortar lines and beveled highlights
  const blockH = 15;
  const blockW = 36;
  for (let row = 0; row < 7; row++) {
    const y0 = row * blockH - 2;
    const y1 = y0 + Math.round(row * 0.6);
    b.line(0, y0, PW - 1, y0 + 5, C.mortar);
    b.line(0, y0 + 1, PW - 1, y0 + 6, C.wallLight, 1, 55);
    const offset = (row % 2) * (blockW / 2);
    for (let x = -18 + offset; x < PW + 18; x += blockW) {
      const topY = y0 + Math.round((x / PW) * 5);
      b.line(x, topY + 1, x - 3, topY + blockH, C.mortar);
      if (rng() > 0.35 && x > 12 && x < 245 && topY > 8 && topY < 74) {
        b.fillRect(x + 2, topY + 2, blockW - 6, 3, C.wallLight, 38);
      }
      if (y1 > 100) break;
    }
  }

  // 2. Shop ceiling beam & hanging overhead lamp hood (top-left)
  b.fillPoly([[0, 0], [PW, 0], [PW, 9], [0, 15]], C.wallShadow);
  b.line(0, 15, PW - 1, 9, C.ink);
  // Warm tungsten shop light hood at top left (x: 12..126)
  b.fillPoly([[0, 9], [114, 2], [148, 16], [0, 25]], C.wallShadow);
  b.strokePoly([[0, 9], [114, 2], [148, 16], [0, 25]], C.ink);
  b.fillPoly([[0, 13], [118, 6], [135, 13], [0, 21]], (px, py) => bayerPick(px, py, 0.72, [C.wall, C.wallLight]));
  b.fillPoly([[11, 14], [110, 8], [118, 11], [10, 17]], C.tungsten);
  b.line(12, 15, 112, 9, C.edge);

  // Subtle shelf frame on far left
  b.fillRect(4, 34, 42, 54, C.wallShadow);
  b.strokeRect(4, 34, 42, 54, C.ink);
  for (const sy of [48, 63, 76]) {
    b.fillRect(6, sy, 38, 2, C.steelDark);
    b.line(6, sy - 1, 43, sy - 1, C.ink);
  }
  b.fillRect(10, 39, 12, 8, C.steelDark);
  b.strokeRect(10, 39, 12, 8, C.ink);
  b.fillRect(26, 53, 14, 9, C.paintDark);
  b.strokeRect(26, 53, 14, 9, C.ink);

  // Wall electrical conduits & breaker box
  for (const cx of [214, 219]) {
    b.fillRect(cx, 12, 2, 74, C.steelDark);
    b.line(cx - 1, 12, cx - 1, 86, C.ink);
    b.line(cx + 2, 12, cx + 2, 86, C.ink);
  }
  b.fillRect(225, 36, 17, 22, C.steelDark);
  b.strokeRect(225, 36, 17, 22, C.ink);
  b.fillRect(228, 39, 11, 16, C.wall);
  b.strokeRect(228, 39, 11, 16, C.ink);
  b.fillRect(231, 43, 3, 5, C.cyan);
  b.fillRect(236, 43, 2, 5, C.tungsten);

  // Red fire extinguisher on wall
  b.fillRect(248, 62, 7, 17, C.chest);
  b.fillRect(249, 63, 2, 14, C.chestLight);
  b.strokeRect(248, 62, 7, 17, C.ink);
  b.fillRect(250, 59, 3, 3, C.steelDark);
  b.line(250, 59, 253, 59, C.ink);

  // 3. Upper-right recessed bay door slats & cyan strip lamp reflection
  b.fillPoly([[262, 14], [319, 19], [319, 63], [263, 53]], C.wallShadow);
  b.strokePoly([[262, 14], [319, 19], [319, 63], [263, 53]], C.ink);
  b.fillPoly([[267, 19], [317, 23], [317, 58], [268, 50]], C.wall);
  for (let i = 0; i < 6; i++) {
    b.line(268, 22 + i * 5, 316, 26 + i * 6, C.mortar);
    b.line(268, 23 + i * 5, 316, 27 + i * 6, C.steelDark, 1, 120);
  }
  // Cool cyan fluorescent accent bar overhead right (echoes act2_b CRT/shop tubes)
  b.fillRect(268, 12, 34, 2, C.cyanBright);
  b.line(267, 11, 302, 11, C.ink);

  // 4. Concrete floor with horizon shadow & warm-to-cool Bayer dither bounce
  b.fillPoly([[0, 72], [PW, 90], [PW, PH], [0, PH]], (px, py) => {
    const horizon = 72 + (px / PW) * 18;
    const dy = (py - horizon) / (PH - horizon);
    const bounce = Math.max(0, 1 - Math.hypot((px - 150) * 0.45, py - 122) / 95) * 0.45;
    if (py < horizon + 9) return C.shadow;
    const val = Math.min(1, dy * 0.85 + bounce * 0.45);
    return bayerPick(px, py, val, floorStops);
  });
  // Warm tungsten floor wash directly under the overhead work lamp
  b.fillPoly([[24, 98], [208, 108], [244, 179], [0, 179], [0, 110]], (px, py) => {
    const d = Math.hypot((px - 115) * 0.55, (py - 140) * 0.9);
    const strength = Math.max(0, 1 - d / 110);
    if (strength <= 0.14) return null;
    return bayerPick(px, py, strength * 0.6, [C.floor, C.tungstenDeep, C.paint]);
  }, 95);

  // Crisp horizon seam
  b.line(0, 72, PW - 1, 90, C.ink);
  b.line(0, 82, 89, 92, C.ink);
  b.line(89, 92, PW - 1, 95, C.ink);

  // 5. Distant shop props in bottom corners (tool chest corner + steel stack hint)
  // Stacked steel plate corner on lower-right floor (reminiscent of act2_b right corner)
  b.fillPoly([[258, 148], [319, 145], [319, 176], [260, 176]], C.steelDark);
  b.strokePoly([[258, 148], [319, 145], [319, 176], [260, 176]], C.ink);
  for (let s = 0; s < 4; s++) {
    const sy = 151 + s * 6;
    b.line(260, sy, 318, sy - 2, C.steelLight);
    b.line(260, sy + 1, 318, sy - 1, C.ink);
  }
  // Red tool chest edge tucked on left floor
  b.fillRect(0, 134, 24, 42, C.chest);
  b.fillRect(0, 134, 24, 5, C.chestLight);
  b.strokeRect(0, 134, 24, 42, C.ink);
  for (const dy of [144, 154, 164]) {
    b.fillRect(2, dy, 19, 7, C.chestDark);
    b.line(4, dy + 2, 18, dy + 2, C.steelLight);
  }

  // 6. Subtle pixel-art concrete grain & speckles (kept crisp 1px)
  for (let i = 0; i < 220; i++) {
    const sx = Math.floor(rng() * PW);
    const sy = Math.floor(rng() * PH);
    b.setPx(sx, sy, rng() < 0.5 ? C.ink : C.edge, 55);
  }

  b.blitTo(ctx);
}

/* ------------------------------------------------------------------------------------------------
 * Visual track in the close-up (kept 100% compatible with workshop.js & Playwright tests)
 * ---------------------------------------------------------------------------------------------- */

const DEFAULT_SEAM_TRACKS = [
  [[176, 186], [312, 186], [312, 322], [500, 322], [588, 248], [696, 248]],
  [[154, 342], [278, 342], [278, 206], [428, 206], [428, 352], [588, 352], [588, 218], [762, 218]],
  [[762, 348], [646, 348], [556, 168], [398, 168], [308, 348], [158, 276]],
  [[156, 198], [292, 360], [444, 178], [586, 362], [760, 196]],
  [[402, 114], [402, 184], [568, 224], [568, 302], [356, 342], [356, 422]],
  [[156, 352], [262, 244], [382, 244], [382, 148], [532, 148], [532, 362], [656, 362], [766, 216]],
];

/** Visual track in the close-up; reads seam.track from data/act2.json or falls back to the 6 distinct shapes. */
export function weldTrack(index, seam = null) {
  const src = Array.isArray(seam?.track) && seam.track.length >= 2
    ? seam.track
    : DEFAULT_SEAM_TRACKS[((Number(index) || 0) % DEFAULT_SEAM_TRACKS.length + DEFAULT_SEAM_TRACKS.length) % DEFAULT_SEAM_TRACKS.length];
  return src.map(([x, y]) => [Number(x), Number(y)]);
}

const sc = ([x, y]) => [x / SCALE, y / SCALE];

function drawBolt(b, bx, by) {
  const x = Math.round(bx);
  const y = Math.round(by);
  b.fillEllipse(x + 1, y + 1, 2.2, 2.2, C.ink);
  b.fillEllipse(x, y, 2, 2, C.steel);
  b.setPx(x - 1, y - 1, C.edge);
  b.setPx(x, y - 1, C.edge);
}

function drawPlates(b, seam, reveal) {
  const pts = seam.pts.map(sc);
  const vertical = seam.axis === 'vertical';
  let topPoly;
  let botPoly;
  let bolts;
  let shadowPoly;
  let lipPoly = null;
  let edgeA;
  let edgeB;
  let guideA0;
  let guideA1;
  let guideB0;
  let guideB1;

  if (vertical) {
    const ordered = pts[0][1] <= pts[pts.length - 1][1] ? pts : pts.slice().reverse();
    const minX = Math.min(...ordered.map((p) => p[0]));
    const maxX = Math.max(...ordered.map((p) => p[0]));
    const y0 = Math.max(8, ordered[0][1] - 12);
    const y1 = Math.min(PH - 14, ordered[ordered.length - 1][1] + 12);
    const leftX = Math.max(30, minX - 58);
    const rightX = Math.min(PW - 30, maxX + 58);
    const joinPts = [[ordered[0][0], y0], ...ordered, [ordered[ordered.length - 1][0], y1]];
    topPoly = [...joinPts, [leftX, y1], [leftX, y0]];
    botPoly = [...joinPts, [rightX, y1], [rightX, y0]];
    edgeA = [[leftX, y0], [leftX, y1]];
    edgeB = [[rightX, y0], [rightX, y1]];
    shadowPoly = [[leftX + 5, y1], [rightX + 7, y1], [rightX + 10, y1 + 8], [leftX + 2, y1 + 8]];
    lipPoly = [[leftX, y1], [rightX, y1], [rightX, y1 + 5], [leftX, y1 + 5]];
    bolts = [
      [leftX + 13, y0 + 13],
      [leftX + 13, y1 - 13],
      [rightX - 13, y0 + 13],
      [rightX - 13, y1 - 13],
    ];
    guideA0 = [leftX + 6, y0 + 6];
    guideA1 = [leftX + 6, y1 - 6];
    guideB0 = [rightX - 6, y0 + 6];
    guideB1 = [rightX - 6, y1 - 6];
  } else {
    const ordered = pts[0][0] <= pts[pts.length - 1][0] ? pts : pts.slice().reverse();
    const minY = Math.min(...ordered.map((p) => p[1]));
    const maxY = Math.max(...ordered.map((p) => p[1]));
    const x0 = Math.max(24, ordered[0][0] - 20);
    const x1 = Math.min(PW - 24, ordered[ordered.length - 1][0] + 20);
    const topY = Math.max(10, minY - 30);
    const botY = Math.min(PH - 14, maxY + 30);
    const joinPts = [[x0, ordered[0][1]], ...ordered, [x1, ordered[ordered.length - 1][1]]];
    topPoly = [...joinPts, [x1, topY], [x0, topY]];
    botPoly = [...joinPts, [x1, botY], [x0, botY]];
    edgeA = [[x0, topY], [x1, topY]];
    edgeB = [[x0, botY], [x1, botY]];
    shadowPoly = [[x0 - 4, botY + 4], [x1 + 9, botY + 10], [x1 + 5, botY], [x0, botY]];
    lipPoly = [[x0, botY], [x1, botY], [x1, botY + 5], [x0, botY + 5]];
    bolts = [
      [x0 + 16, topY + 11],
      [x1 - 16, topY + 11],
      [x0 + 16, botY - 11],
      [x1 - 16, botY - 11],
    ];
    guideA0 = [x0 + 6, topY + 6];
    guideA1 = [x1 - 6, topY + 6];
    guideB0 = [x0 + 6, botY - 6];
    guideB1 = [x1 - 6, botY - 6];
  }

  const steelStops = [C.steelDark, C.steel, C.steelLight];
  const paintStops = [C.paintDark, C.paint, C.paintLight];

  if (reveal > 0.02) {
    // Drop shadow under plate stack
    b.fillPoly(shadowPoly, C.shadow, Math.round(reveal * 210));

    // Plate thickness bevel edge
    if (lipPoly) {
      b.fillPoly(lipPoly, C.steelDark, Math.round(reveal * 255));
      b.strokePoly(lipPoly, C.ink, true, 1, Math.round(reveal * 255));
    }

    // Top/left steel plate (cool steel Bayer ramp)
    b.fillPoly(topPoly, (px, py) => {
      const t = (py - 28) / 96 + ((px - 60) / 340) * 0.14;
      return bayerPick(px, py, 1 - Math.abs(t - 0.45) * 1.4, steelStops);
    }, Math.round(reveal * 255));

    // Bottom/right warm tungsten-lit primer plate
    b.fillPoly(botPoly, (px, py) => {
      const t = (py - 56) / 100;
      return bayerPick(px, py, 1 - Math.abs(t - 0.5) * 1.25, paintStops);
    }, Math.round(reveal * 255));

    // Crisp outer bevel highlights
    b.line(edgeA[0][0] + 1, edgeA[0][1] + 1, edgeA[1][0] - (vertical ? -1 : 1), edgeA[1][1] + (vertical ? -1 : 1), C.edge, 1, Math.round(reveal * 255));
    b.line(edgeB[0][0] - (vertical ? 1 : -1), edgeB[0][1] - (vertical ? -1 : 1), edgeB[1][0] - 1, edgeB[1][1] - 1, C.edge, 1, Math.round(reveal * 220));

    // Deterministic pixel grain / mill scratches
    const rng = rand(139);
    for (let i = 0; i < 65; i++) {
      const sx = Math.round(38 + rng() * 236);
      const sy = Math.round(32 + rng() * 124);
      const len = 3 + Math.floor(rng() * 10);
      b.line(sx, sy, sx + len, sy - (rng() > 0.6 ? 1 : 0), rng() > 0.55 ? C.edge : C.ink, 1, Math.round(reveal * 48));
    }

    b.strokePoly(topPoly, C.ink, true, 1, Math.round(reveal * 255));
    b.strokePoly(botPoly, C.ink, true, 1, Math.round(reveal * 255));

    if (reveal > 0.35) {
      for (const [bx, by] of bolts) drawBolt(b, bx, by);
    }
  }

  if (reveal < 1) {
    const bpAlpha = Math.round((1 - reveal) * 235);
    b.fillPoly(topPoly, C.paper, bpAlpha);
    b.fillPoly(botPoly, C.paper, bpAlpha);
    b.strokePoly(topPoly, C.blue, true, 1, bpAlpha);
    b.strokePoly(botPoly, C.blue, true, 1, bpAlpha);
    // Blueprint inset dashed guide lines
    const guide = (p0, p1) => {
      const steps = 16;
      for (let i = 0; i < steps; i += 2) {
        const t0 = i / steps;
        const t1 = (i + 1) / steps;
        b.line(
          p0[0] + (p1[0] - p0[0]) * t0, p0[1] + (p1[1] - p0[1]) * t0,
          p0[0] + (p1[0] - p0[0]) * t1, p0[1] + (p1[1] - p0[1]) * t1,
          C.blue, 1, Math.round(bpAlpha * 0.7)
        );
      }
    };
    guide(guideA0, guideA1);
    guide(guideB0, guideB1);
  }

  // Bend chalk marks along interior vertices + end target so the shape reads clearly before hood drops
  const markCol = reveal > 0.5 ? C.edge : C.blue;
  const markAlpha = reveal > 0.5 ? 175 : 220;
  for (let i = 1; i < pts.length - 1; i++) {
    const [vx, vy] = pts[i];
    b.line(vx - 3, vy, vx + 3, vy, markCol, 1, markAlpha);
    b.line(vx, vy - 3, vx, vy + 3, markCol, 1, markAlpha);
  }
  const [ex, ey] = pts[pts.length - 1];
  b.strokeRect(Math.round(ex) - 2, Math.round(ey) - 2, 5, 5, markCol, markAlpha);

  // Seam groove center line
  if (reveal > 0.5) b.strokePoly(pts, C.edge, false, 1, 70);
  b.strokePoly(pts, reveal > 0.5 ? C.ink : C.blue, false, 1, 255);
}

function drawHand(b, tipPx, rodPx, exchange) {
  const [tx, ty] = sc(tipPx);
  const angle = Math.atan2(550 - tipPx[1], 840 - tipPx[0]);
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const rShift = rodPx / SCALE;

  // Transform from local holder space (in pixel coords) to 320x180 buffer space
  const xform = (pts, useRod = true) => pts.map(([lx, ly]) => {
    const rx = lx + (useRod ? rShift : 0);
    return [tx + rx * cos - ly * sin, ty + rx * sin + ly * cos];
  });

  // 1. Thick rubber welder cable trailing from holder
  const cablePts = [];
  for (let i = 0; i <= 8; i++) {
    const t = i / 8;
    const lx = 46 + t * 126;
    const ly = 4 + Math.sin(t * Math.PI) * 18 + t * t * 16;
    cablePts.push([lx, ly]);
  }
  const xc = xform(cablePts, true);
  for (let i = 1; i < xc.length; i++) {
    b.line(xc[i - 1][0], xc[i - 1][1], xc[i][0], xc[i][1], C.ink, 4);
    b.line(xc[i - 1][0], xc[i - 1][1], xc[i][0], xc[i][1], C.steelDark, 2);
  }

  // 2. Canvas work sleeve
  const sleevePoly = xform([
    [43, -14], [96, -19], [270, -24], [270, 36], [101, 29], [47, 16],
  ]);
  const sleeveStops = [C.sleeveDark, C.sleeve, C.sleeveLight];
  b.fillPoly(sleevePoly, (px, py) => bayerPick(px, py, 1 - ((py - ty + 30) / 70), sleeveStops));
  b.strokePoly(sleevePoly, C.ink);

  // Sleeve cuff
  const cuffPoly = xform([[48, -15], [64, -13], [67, 18], [50, 19]]);
  b.fillPoly(cuffPoly, (px, py) => bayerPick(px, py, 0.35, [C.sleeveDark, C.sleeve]));
  b.strokePoly(cuffPoly, C.ink);

  // 3. Stinger holder & brass jaw
  const holderPoly = xform([[0, -2], [9, -4], [21, -3], [28, -5], [47, -3], [50, 3], [46, 7], [20, 6], [10, 3], [1, 3]]);
  b.fillPoly(holderPoly, C.holder);
  b.strokePoly(holderPoly, C.ink);

  const jawPoly = xform([[0, -2], [9, -3], [18, -2], [17, 2], [9, 3], [0, 2]]);
  b.fillPoly(jawPoly, C.jaw);
  b.strokePoly(jawPoly, C.ink);

  // 4. Stitched leather welding glove
  const glovePoly = xform([
    [49, -16], [56, -12], [58, 12], [49, 19], [38, 16], [25, 10],
    [22, 3], [27, -2], [28, -8], [33, -14], [42, -16],
  ]);
  const leatherStops = [C.leatherDark, C.leather, C.leatherLight];
  b.fillPoly(glovePoly, (px, py) => bayerPick(px, py, 1 - ((py - ty + 24) / 56), leatherStops));
  b.strokePoly(glovePoly, C.ink);

  // Thumb wrap across stinger
  const thumbPoly = xform([[30, -6], [44, -6], [50, 2], [47, 6], [34, 2], [29, -1]]);
  b.fillPoly(thumbPoly, (px, py) => bayerPick(px, py, 0.72, [C.leather, C.leatherLight]));
  b.strokePoly(thumbPoly, C.ink);

  // 5. Flux welding rod (tilted during rod swap)
  const rodPts = exchange === 0
    ? xform([[0, 0], [rShift + 3, 0]], false)
    : xform([[4, -7 - 20 * exchange], [rShift + 5, -2]], false);
  b.line(rodPts[0][0], rodPts[0][1], rodPts[1][0], rodPts[1][1], C.ink, 3);
  b.line(rodPts[0][0], rodPts[0][1], rodPts[1][0], rodPts[1][1], C.rod, 1);
}

function drawBead(b, beadItem, age) {
  const [bx, by] = sc([beadItem.x, beadItem.y]);
  const hotIdx = Math.min(cel.hot.length - 1, Math.floor(age * 2.2));
  const rimCol = rgb(cel.hot[hotIdx]);
  const coreCol = age < 0.9 ? rgb(cel.hot[2]) : C.steelDark;
  const r = beadItem.rate === 'slow' ? 2.1 : beadItem.rate === 'fast' ? 1.1 : 1.6;
  const x = Math.round(bx);
  const y = Math.round(by);

  if (beadItem.rate === 'slow') {
    b.fillEllipse(x + 1, y + 1, r + 0.6, r + 0.6, C.ink);
  }
  b.fillEllipse(x, y, r, r, coreCol);
  b.setPx(x - 1, y, rimCol);
  b.setPx(x, y - 1, rimCol);
  if (beadItem.rate === 'slow' && beadItem.mark < 0.32) {
    b.setPx(x, y + 1, C.ink);
  }
  if (beadItem.mark > 0.55) {
    const sx = x + Math.round(1 + beadItem.mark * 2);
    const sy = y - Math.round(2 + beadItem.mark * 4);
    b.setPx(sx, sy, age < 0.45 ? rgb(cel.hot[2]) : C.ink);
  }
}

// What a welding lens passes, darkest to brightest: nothing, then green, then the amber of the pool.
const LENS = [[2, 7, 5], [5, 20, 11], [10, 40, 18], [26, 74, 28], [70, 122, 40], [150, 176, 62], [226, 214, 110], [255, 244, 190]];
const LENS_SEAM = [196, 214, 104];
const LENS_SPARK = [214, 226, 120];

// Everything already drawn, as it looks through the hood. A dim shop gives the glass almost nothing,
// so the sheet vanishes until the arc lights a tight circle round the molten pool.
function lensPass(b, hood, arcPx) {
  const d = b.data;
  const reach = 40;
  for (let y = 0; y < b.h; y++) {
    for (let x = 0; x < b.w; x++) {
      const i = (y * b.w + x) << 2;
      if (d[i + 3] === 0) continue;
      const lum = (d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11) / 255;
      let light = 0.05;
      if (arcPx) {
        const k = 1 - Math.hypot(x - arcPx[0], y - arcPx[1]) / reach;
        if (k > 0) light += k * k * 1.25;
      }
      const col = bayerPick(x, y, Math.min(1, lum * light * 1.1), LENS);
      d[i] += (col[0] - d[i]) * hood;
      d[i + 1] += (col[1] - d[i + 1]) * hood;
      d[i + 2] += (col[2] - d[i + 2]) * hood;
      d[i + 3] = 255;
    }
  }
}

// The groove itself: invisible in darkness until the arc lights within a tight memory radius of the pool.
function seamThroughLens(b, seam, arcPx, hood) {
  if (!arcPx) return;
  const reach = 34;
  const pts = seam.pts.map(sc);
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1];
    const [x1, y1] = pts[i];
    const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0)));
    for (let s = 0; s <= steps; s++) {
      const x = x0 + ((x1 - x0) * s) / steps;
      const y = y0 + ((y1 - y0) * s) / steps;
      const k = 1 - Math.hypot(x - arcPx[0], y - arcPx[1]) / reach;
      if (k <= 0) continue;
      const a = k * k * 235;
      b.setPx(Math.round(x), Math.round(y), LENS_SEAM, Math.min(254, a * hood));
    }
  }
}

export function paintWeld(ctx, { seam, tip, rod, exchange, shade = 0, hood = 0, arc, offSeam = false, particles, time, reduced }) {
  const b = getWeldBuf();
  b.clear();

  const reveal = seam.beads.length ? Math.min(1, Math.max(0.08, (time - seam.beads[0].at) * 2.5)) : 0;
  drawPlates(b, seam, reveal);

  for (const beadItem of seam.beads) {
    drawBead(b, beadItem, time - beadItem.at);
  }

  // Start diamond marker + direction chevron before arc strikes (or while hood is up)
  if (!seam.complete && !arc) {
    const [sx, sy] = sc(tip.start);
    const ix = Math.round(sx);
    const iy = Math.round(sy);
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        const man = Math.abs(dx) + Math.abs(dy);
        if (man === 2) b.setPx(ix + dx, iy + dy, C.ink);
        else if (man === 1) b.setPx(ix + dx, iy + dy, C.edge);
        else if (man === 0) b.setPx(ix, iy, C.tungsten);
      }
    }
    if (hood < 0.5 && tip.start.length >= 3) {
      const ang = tip.start[2];
      const cx = sx + Math.cos(ang) * 7;
      const cy = sy + Math.sin(ang) * 7;
      b.line(cx, cy, cx - Math.cos(ang - 0.65) * 3, cy - Math.sin(ang - 0.65) * 3, C.edge, 1, 220);
      b.line(cx, cy, cx - Math.cos(ang + 0.65) * 3, cy - Math.sin(ang + 0.65) * 3, C.edge, 1, 220);
    }
  }

  drawHand(b, tip.point, rod, exchange);

  const lens = hood > 0.5;
  if (hood > 0.02) {
    // Hood down: dark green glass, the local pool around the groove, and whatever is still hot enough to glow.
    const arcPx = arc ? sc([arc.x, arc.y]) : null;
    lensPass(b, Math.min(1, hood), arcPx);
    seamThroughLens(b, seam, arcPx, Math.min(1, hood));
    for (const beadItem of seam.beads) {
      const age = time - beadItem.at;
      if (age >= 1.5) continue;
      drawBead(b, beadItem, age);
    }
  } else if (shade > 0.02) {
    // Dark welding helmet glass tint with Bayer 2x2 shade and hot beads glowing through
    const shadeAlpha = Math.round(Math.min(1, shade) * 195);
    const tint = [8, 22, 24];
    b.fillRect(0, 0, PW, PH, tint, shadeAlpha);
    for (const beadItem of seam.beads) {
      const age = time - beadItem.at;
      if (age >= 0.9) continue;
      drawBead(b, beadItem, age);
    }
  }

  // Dry off-seam stutter flicker under the glass (gives instant tactile feedback without lighting the groove)
  if (offSeam && !arc && lens) {
    const [tx, ty] = sc(tip.point);
    b.radialGlow(tx, ty, 4, [
      { r: 0.4, solid: 0.25, col: LENS[6], a: 185 },
      { r: 1.0, solid: 0.5, col: LENS[4], a: 95 },
    ]);
  }

  // Chunky pixel-art smoke & sparks
  for (const p of particles) {
    const left = Math.max(0, 1 - p.age / p.life);
    const [px, py] = sc([p.x, p.y]);
    if (p.kind === 'smoke') {
      if (lens) continue; // smoke does not show through the glass
      const rad = Math.max(1, (p.size + 24 * p.age) / SCALE);
      const smokeCol = [165, 185, 190];
      b.fillEllipse(px, py, rad, rad * 0.8, (gx, gy) => ((gx + gy) & 1 ? smokeCol : null), Math.round(left * 46));
    } else if (p.kind === 'spark') {
      const [px0, py0] = sc([p.x - p.vx * 0.026, p.y - p.vy * 0.026]);
      const col = lens ? LENS_SPARK : rgb(left > 0.48 ? cel.hot[1] : cel.hot[3]);
      b.line(px0, py0, px, py, col, p.size > 2.5 ? 2 : 1, Math.round(Math.min(1, left * 2.1) * 255));
      b.setPx(Math.round(px), Math.round(py), lens ? LENS[7] : rgb(cel.hot[0]), 255);
    }
  }

  // Bayer 2x2 dithered tungsten/cyan arc bloom + bright flicker core
  if (arc && lens) {
    // The pool, the only thing in the glass that is properly bright.
    const [ax, ay] = sc([arc.x, arc.y]);
    b.radialGlow(ax, ay, 15, [
      { r: 0.3, solid: 0.3, col: LENS[7], a: 255 },
      { r: 0.55, solid: 0.4, col: LENS[6], a: 240 },
      { r: 0.8, solid: 0.5, col: LENS[5], a: 190 },
      { r: 1.0, solid: 0.7, col: LENS[4], a: 120 },
    ]);
    const spread = reduced ? 2 : 2 + Math.round(Math.sin(time * 39));
    b.line(ax - spread, ay, ax + spread, ay, LENS[7], 1);
    b.line(ax, ay - spread, ax, ay + spread, LENS[7], 1);
  } else if (arc) {
    const [ax, ay] = sc([arc.x, arc.y]);
    b.radialGlow(ax, ay, 34, [
      { r: 0.14, solid: 0.14, col: rgb(cel.hot[0]), a: 255 },
      { r: 0.28, solid: 0.14, col: rgb(cel.hot[1]), a: 235 },
      { r: 0.48, solid: 0.26, col: C.tungsten, a: 185 },
      { r: 0.72, solid: 0.45, col: C.cyanBright, a: 120 },
      { r: 1.0, solid: 0.68, col: C.cyan, a: 72 },
    ]);
    const spread = reduced ? 3 : 3 + Math.round(Math.sin(time * 39));
    b.line(ax - spread, ay + 1, ax + spread, ay - 1, rgb(cel.hot[0]), 1);
    b.line(ax, ay - spread + 1, ax, ay + spread - 1, rgb(cel.hot[0]), 1);
    b.fillEllipse(ax, ay, 1.5, 1.5, rgb(cel.hot[0]));
  }

  b.blitTo(ctx);
}

/** Quantize an offscreen low-res 2D canvas into crisp 2B 16-bit Bayer-dithered pixels. */
export function quantizePixelLayer(pixCtx, { outline = false, ditherAlpha = true, levels = 7 } = {}) {
  if (!pixCtx || typeof pixCtx.getImageData !== 'function') return;
  const canvas = pixCtx.canvas;
  const w = canvas?.width || PW;
  const h = canvas?.height || PH;
  const img = pixCtx.getImageData(0, 0, w, h);
  const d = img.data;
  const step = 255 / Math.max(1, levels - 1);
  const srcAlpha = outline ? new Uint8Array(w * h) : null;

  for (let y = 0; y < h; y++) {
    const rowShift = BAYER2[y & 1];
    for (let x = 0; x < w; x++) {
      const pIdx = y * w + x;
      const i = pIdx << 2;
      let a = d[i + 3];
      if (a === 0) continue;

      const bayer = (rowShift[x & 1] + 0.5) / 4;
      if (ditherAlpha && a < 255) {
        if (a >= 210) a = 255;
        else if (a < 26) a = 0;
        else a = (a / 255) > bayer ? 255 : 0;
        d[i + 3] = a;
        if (a === 0) continue;
      }

      if (srcAlpha && a >= 255) srcAlpha[pIdx] = 255;

      const r = d[i];
      const g = d[i + 1];
      const b = d[i + 2];
      // Preserve deep #0a0d14 ink & dark blueprint base without spurious noise
      if (r <= 20 && g <= 20 && b <= 26) continue;

      const shift = (bayer - 0.5) * step;
      d[i] = Math.max(0, Math.min(255, Math.round(Math.round((r + shift) / step) * step)));
      d[i + 1] = Math.max(0, Math.min(255, Math.round(Math.round((g + shift) / step) * step)));
      d[i + 2] = Math.max(0, Math.min(255, Math.round(Math.round((b + shift) / step) * step)));
    }
  }

  if (outline && srcAlpha) {
    const ink = C.ink;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const pIdx = y * w + x;
        if (srcAlpha[pIdx] !== 0) continue;
        const touching =
          (x > 0 && srcAlpha[pIdx - 1] === 255)
          || (x + 1 < w && srcAlpha[pIdx + 1] === 255)
          || (y > 0 && srcAlpha[pIdx - w] === 255)
          || (y + 1 < h && srcAlpha[pIdx + w] === 255);
        if (!touching) continue;
        const i = pIdx << 2;
        d[i] = ink[0];
        d[i + 1] = ink[1];
        d[i + 2] = ink[2];
        d[i + 3] = 255;
      }
    }
  }

  pixCtx.putImageData(img, 0, 0);
}
