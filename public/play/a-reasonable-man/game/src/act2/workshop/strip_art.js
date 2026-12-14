// 2B 16-Bit SNES / Genesis pixel-art renderer for the Bay 2 "Strip" screw-removal puzzle stage.
// Rasterizes onto a 320x180 Bayer-dithered pixel buffer matching cel.js, blitted cleanly without
// smoothing onto the 960x540 bench canvas while preserving back-to-front layer bolt occlusion.

import {
  BAYER2,
  PH,
  PW,
  PixelBuf,
  SCALE,
  bayerPick,
  cel,
  mixRgb,
  rgb,
} from './cel.js';
import { BOLT_R, HOLE_R } from './strip.js';

const TAU = Math.PI * 2;
const MONO = '"Courier New", Consolas, monospace';

const INK = rgb(cel.ink);
const EDGE = rgb(cel.edge);
const STEEL = rgb(cel.steel);
const STEEL_LIGHT = rgb(cel.steelLight);
const STEEL_DARK = rgb(cel.steelDark);
const TUNGSTEN = rgb(cel.tungsten);
const TUNGSTEN_DEEP = rgb(cel.tungstenDeep);
const WALL_DARK = [16, 22, 34];
const BAY_TOP = [12, 17, 27];
const BAY_BOT = [22, 30, 46];
const RIB_COL = [32, 42, 61];
const BAY_LINE = [45, 58, 82];
const FLASH_EDGE = [255, 148, 77];
const FLASH_TINT = [239, 106, 53];
const SHANK_COL = [122, 136, 156];
const WASHER_COL = [58, 70, 92];
const BOSS_COL = [38, 48, 66];
const THREAD_HI = [70, 84, 108];
const THREAD_LO = [32, 40, 56];
const SEAT_RING = [255, 226, 140];
/** Edge colour of a panel while the bolt under the hand is one of the bolts holding it. */
const HOLD_EDGE = { held: [124, 214, 232], swings: [255, 196, 84], drops: [239, 106, 85] };

/** Seconds: a bolt backing out, crossing to its new hole, running down into it, and the ring as it seats. */
export const STRIP_FEEL = { out: 0.2, travel: 0.14, thread: 0.16, seat: 0.22 };

const sc = (v) => v / SCALE;

let stripBuf = null;
function getStripBuf() {
  if (!stripBuf) stripBuf = new PixelBuf(PW, PH);
  return stripBuf;
}

function parseColorRgb(colorStr) {
  const s = String(colorStr || '').trim();
  if (s.startsWith('#')) {
    const clean = s.slice(1);
    const full = clean.length === 3 ? clean.replace(/(.)/g, '$1$1') : clean;
    const n = parseInt(full, 16);
    if (Number.isFinite(n)) return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  const m = s.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
  if (m) return [Number(m[1]), Number(m[2]), Number(m[3])];
  return [226, 167, 58];
}

function toHex([r, g, b]) {
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

function seeded(seed) {
  let a = (seed >>> 0) || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Resolve a plate's mid swatch color against the chosen chassis accent & 2B cel palette. */
export function stripToneColor(tone, accent) {
  const baseRgb = parseColorRgb(accent || '#e2a73a');
  switch (tone) {
    case 'body': return toHex(baseRgb);
    case 'bodyDark': return toHex(mixRgb(baseRgb, INK, 0.42));
    case 'primer': return cel.tungstenDeep; // #9e4425 warm oxide primer
    case 'hazard': return '#d49538';
    case 'steel':
    default:
      return cel.steel;
  }
}

const rampCache = new Map();
function toneRamp(tone, accent) {
  const key = `${tone}|${accent || ''}`;
  let cached = rampCache.get(key);
  if (!cached) {
    const mid = parseColorRgb(stripToneColor(tone, accent));
    cached = {
      light: mixRgb(mid, EDGE, 0.34),
      mid,
      dark: mixRgb(mid, INK, 0.38),
    };
    rampCache.set(key, cached);
  }
  return cached;
}

const scratchCache = new Map();
function plateScratches(plate) {
  const key = `${plate.id}|${plate.localRects.length}`;
  let out = scratchCache.get(key);
  if (out) return out;

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const r of plate.localRects) {
    if (r.x < minX) minX = r.x;
    if (r.y < minY) minY = r.y;
    if (r.x + r.w > maxX) maxX = r.x + r.w;
    if (r.y + r.h > maxY) maxY = r.y + r.h;
  }
  let seed = 0;
  for (let i = 0; i < plate.id.length; i++) seed = (seed * 31 + plate.id.charCodeAt(i)) >>> 0;
  const rng = seeded(seed || 17);
  out = [];
  for (let i = 0; i < 10; i++) {
    const sx = minX + rng() * Math.max(8, maxX - minX - 18);
    const sy = minY + rng() * Math.max(6, maxY - minY - 4);
    const len = 8 + rng() * 20;
    const slope = (rng() - 0.5) * 0.25;
    out.push({ sx, sy, len, slope, hi: rng() > 0.55 });
  }
  scratchCache.set(key, out);
  return out;
}

function drawMachineryInterior(b, frame) {
  const ix = Math.round(sc(frame.x + 18));
  const iy = Math.round(sc(frame.y + 28));
  const iw = Math.round(sc(frame.w - 36));
  const ih = Math.round(sc(frame.h - 46));
  const style = frame.style;

  // Recessed chassis bay background with subtle Bayer depth gradient
  b.ditherRect(ix, iy, iw, ih, [BAY_TOP, BAY_BOT], (_px, py) => (py - iy) / Math.max(1, ih));

  // Structural ribs behind the factory panels
  for (let rx = ix + 32; rx < ix + iw - 18; rx += 54) {
    b.fillRect(rx, iy, 5, ih, RIB_COL);
    b.line(rx, iy, rx, iy + ih - 1, INK);
    b.line(rx + 4, iy, rx + 4, iy + ih - 1, INK);
  }
  const midRibY = Math.round(iy + ih * 0.48 - 2);
  b.fillRect(ix, midRibY, iw, 5, RIB_COL);
  b.line(ix, midRibY, ix + iw - 1, midRibY, INK);
  b.line(ix, midRibY + 4, ix + iw - 1, midRibY + 4, INK);

  // Chassis-specific pixel machinery silhouettes clipped inside bay
  const box = (rx, ry, rw, rh, col, strokeCol = INK) => {
    const x0 = Math.max(ix + 1, Math.round(rx));
    const y0 = Math.max(iy + 1, Math.round(ry));
    const x1 = Math.min(ix + iw - 1, Math.round(rx + rw));
    const y1 = Math.min(iy + ih - 1, Math.round(ry + rh));
    if (x1 <= x0 || y1 <= y0) return;
    b.fillRect(x0, y0, x1 - x0, y1 - y0, col);
    if (strokeCol) b.strokeRect(x0, y0, x1 - x0, y1 - y0, strokeCol);
  };

  if (style === 'wheelLoader') {
    box(ix + 15, iy + 12, 50, 32, [38, 48, 66]);
    for (let k = 0; k < 4; k++) {
      box(ix + 21 + k * 11, iy + 16, 7, 22, BAY_LINE);
    }
    b.line(ix + 65, iy + 24, ix + 143, iy + 24, BAY_LINE, 2);
    b.line(ix + 143, iy + 24, ix + 143, iy + 86, BAY_LINE, 2);
    b.line(ix + 65, iy + 35, ix + 132, iy + 35, BAY_LINE, 2);
    b.line(ix + 132, iy + 35, ix + 132, iy + 97, BAY_LINE, 2);
    for (let rx = ix + 13; rx < ix + iw - 14; rx += 14) {
      box(rx, iy + ih - 29, 9, 25, [30, 38, 52], null);
    }
  } else if (style === 'backhoe') {
    box(ix + 12, iy + 63, 49, 42, [36, 46, 62]);
    box(ix + 18, iy + 69, 17, 29, BAY_LINE);
    box(ix + 38, iy + 69, 17, 29, BAY_LINE);
    box(ix + 113, iy + 16, 70, 25, [44, 56, 76]);
    for (let i = 0; i < 3; i++) {
      const hx = ix + 126 + i * 17;
      const hy = iy + 89 + i * 5;
      b.line(hx, iy + 41, hx, hy, BAY_LINE, 2);
      b.line(hx, hy, ix + iw - 2, hy, BAY_LINE, 2);
    }
  } else {
    box(ix + 13, iy + 15, 45, 80, [34, 43, 58]);
    for (let fy = iy + 19; fy < iy + 92; fy += 3) {
      b.line(ix + 16, fy, ix + 54, fy, INK);
    }
    box(ix + 86, iy + 21, 90, 56, [40, 52, 70]);
    for (let c = 0; c < 4; c++) {
      box(ix + 93 + c * 20, iy + 26, 15, 17, [50, 65, 86]);
    }
  }

  // Bayer-dithered top and left recess shadows
  for (let dy = 0; dy < 9; dy++) {
    const t = 1 - dy / 9;
    for (let px = ix + 1; px < ix + iw - 1; px++) {
      const thr = (BAYER2[(iy + dy) & 1][px & 1] + 0.5) / 4;
      if (t * 0.72 > thr) b.setPx(px, iy + 1 + dy, INK, 165);
    }
  }
  for (let dx = 0; dx < 8; dx++) {
    const t = 1 - dx / 8;
    for (let py = iy + 1; py < iy + ih - 1; py++) {
      const thr = (BAYER2[py & 1][(ix + dx) & 1] + 0.5) / 4;
      if (t * 0.58 > thr) b.setPx(ix + 1 + dx, py, INK, 145);
    }
  }

  // Crisp 1px inner bay border
  b.strokeRect(ix, iy, iw, ih, INK);
}

function drawBulkheadFrame(b, board) {
  const frame = board.frame;
  const fx = Math.round(sc(frame.x));
  const fy = Math.round(sc(frame.y));
  const fw = Math.round(sc(frame.w));
  const fh = Math.round(sc(frame.h));

  // Bayer-dithered shadow cast onto Bay 2 backdrop
  for (let py = fy + 3; py < fy + fh + 3; py++) {
    for (let px = fx + 3; px < fx + fw + 3; px++) {
      if ((px + py) & 1) b.setPx(px, py, INK, 190);
    }
  }

  // Outer steel bulkhead flange with Bayer ramp
  b.ditherRect(fx, fy, fw, fh, [STEEL_LIGHT, STEEL, STEEL_DARK], (_px, py) => (py - fy) / Math.max(1, fh));
  b.strokeRect(fx, fy, fw, fh, INK);
  b.line(fx + 1, fy + 1, fx + fw - 2, fy + 1, EDGE);

  // Corner bench clamps / pixel rivets
  for (const [rx, ry] of [
    [fx + 3, fy + 4],
    [fx + fw - 4, fy + 4],
    [fx + 3, fy + fh - 4],
    [fx + fw - 4, fy + fh - 4],
  ]) {
    b.fillRect(rx - 1, ry - 1, 3, 3, INK);
    b.setPx(rx, ry, STEEL_LIGHT);
  }

  drawMachineryInterior(b, frame);
}

function drawThreadedHole(b, h) {
  const hx = Math.round(sc(h.x));
  const hy = Math.round(sc(h.y));
  const hr = sc(HOLE_R); // ~4.33

  // Raised steel boss + ink border
  b.fillEllipse(hx, hy, hr + 1.2, hr + 1.2, BOSS_COL);
  b.strokeCircle(hx, hy, hr + 1.1, INK);

  // Dark threaded socket
  b.fillEllipse(hx, hy, hr - 0.1, hr - 0.1, INK);

  // Concentric pixel threads + chamfer highlight
  b.strokeCircle(hx, hy, Math.max(1.8, hr - 1.3), THREAD_HI);
  b.strokeCircle(hx, hy, Math.max(1.0, hr - 2.5), THREAD_LO);
  b.setPx(hx + 2, hy + 2, STEEL_LIGHT, 160);
}

function drawHexHead(b, cx, cy, r, spinAngle, isHighlighted) {
  const pts = [];
  for (let i = 0; i < 6; i++) {
    const a = spinAngle + (i * TAU) / 6;
    pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
  }
  const hi = isHighlighted ? rgb('#fff2be') : EDGE;
  const mid = isHighlighted ? TUNGSTEN : [168, 178, 194];
  const lo = isHighlighted ? TUNGSTEN_DEEP : STEEL_DARK;

  b.fillPoly(pts, (px, py) => {
    const u = ((px - cx) / Math.max(1, r) + (py - cy) / Math.max(1, r)) * 0.25 + 0.5;
    return bayerPick(px, py, u, [hi, mid, lo]);
  });
  b.strokePoly(pts, INK, true, 1);
  b.setPx(Math.round(cx), Math.round(cy), INK);
}

function drawSeatedBolt(b, h, isHovered, accent) {
  const hx = Math.round(sc(h.x));
  const hy = Math.round(sc(h.y));
  const br = sc(BOLT_R); // 4

  // Cast shadow onto plate
  b.fillEllipse(hx + 1, hy + 1, br + 0.8, br + 0.8, INK, 165);

  // Steel washer collar
  b.fillEllipse(hx, hy, br + 0.7, br + 0.7, WASHER_COL);
  b.strokeCircle(hx, hy, br + 0.7, INK);

  if (isHovered) {
    b.strokeCircle(hx, hy, br + 1.7, accent ? parseColorRgb(accent) : TUNGSTEN);
  }

  drawHexHead(b, hx, hy, br - 0.35, 0.22, isHovered);
}

/** As much threaded shank as is out of the hole, hanging under the head. */
function drawShank(b, fx, fy, len) {
  if (len <= 0) return;
  b.fillRect(fx - 2, fy + 1, 4, len, SHANK_COL);
  for (let ty = 2; ty < len; ty += 2) b.line(fx - 2, fy + ty, fx + 1, fy + ty + 1, INK);
  b.strokeRect(fx - 2, fy + 1, 4, len, INK);
}

function drawFloatingBolt(b, h, time, reduced, age = 9) {
  // It backs out before it floats: a fifth of a second of thread, anticlockwise, and then it is in the hand.
  const k = reduced ? 1 : Math.min(1, Math.max(0, age) / STRIP_FEEL.out);
  const lift = 1 - (1 - k) * (1 - k);
  const bob = reduced || k < 1 ? 0 : Math.sin(time * 6) * 1.2;
  const spin = reduced ? 0.5 : k < 1 ? -age * 30 : (time * 2.2) % TAU;
  const hx = sc(h.x);
  const hy = sc(h.y);
  const fx = Math.round(sc(h.x + 6 * lift));
  const fy = Math.round(sc(h.y - 12 * lift + bob));
  const br = sc(BOLT_R);

  // Socket shadow beneath floating bolt
  b.fillEllipse(hx + 0.5, hy + 0.5, br + 0.5, br - 0.3, INK, 175);

  drawShank(b, fx, fy, Math.round(5 * lift));

  // Tungsten selection ring
  b.strokeCircle(fx, fy, br + 1.6, TUNGSTEN);

  drawHexHead(b, fx, fy, br, spin, true);
}

/** A bolt on its way: across to the new hole in the hand, then run down into the thread. */
function drawFlyingBolt(b, from, to, age) {
  const br = sc(BOLT_R);
  const { travel, thread } = STRIP_FEEL;
  let x;
  let y;
  let spin;
  let depth = 0;
  if (age < travel) {
    const k = age / travel;
    const e = k * k * (3 - 2 * k);
    x = from.x + 6 + (to.x - from.x) * e;
    y = from.y - 12 + (to.y - from.y) * e - Math.sin(k * Math.PI) * 16;
    spin = 0.5 + k * 1.2;
  } else {
    const k = Math.min(1, (age - travel) / thread);
    x = to.x + 6 * (1 - k);
    y = to.y - 12 * (1 - k);
    spin = 1.7 + k * k * 9.5;
    depth = k;
  }
  const fx = Math.round(sc(x));
  const fy = Math.round(sc(y));
  drawShank(b, fx, fy, Math.round(5 * (1 - depth)));
  b.strokeCircle(fx, fy, br + 1.6, TUNGSTEN);
  drawHexHead(b, fx, fy, br, spin, true);
}

/** Every third pixel, from the bolt in the hand to the thread it is about to take. */
function dottedLine(b, x0, y0, x1, y1, col) {
  const steps = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0)));
  for (let i = 2; i < steps - 4; i += 3) {
    const t = i / steps;
    b.setPx(Math.round(x0 + (x1 - x0) * t), Math.round(y0 + (y1 - y0) * t), col, 220);
  }
}

function drawPlate(b, p, accent, flashAmount, alpha = 1, edge = null) {
  if (!p.localRects.length || alpha <= 0.02) return;
  const ramp = toneRamp(p.tone, accent);

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const r of p.localRects) {
    if (r.x < minX) minX = r.x;
    if (r.y < minY) minY = r.y;
    if (r.x + r.w > maxX) maxX = r.x + r.w;
    if (r.y + r.h > maxY) maxY = r.y + r.h;
  }

  const cos = Math.cos(p.angle);
  const sin = Math.sin(p.angle);
  const corners = [
    [minX, minY],
    [maxX, minY],
    [maxX, maxY],
    [minX, maxY],
  ];
  let wMinX = Infinity;
  let wMinY = Infinity;
  let wMaxX = -Infinity;
  let wMaxY = -Infinity;
  for (const [lx, ly] of corners) {
    const wx = p.x + lx * cos - ly * sin;
    const wy = p.y + lx * sin + ly * cos;
    if (wx < wMinX) wMinX = wx;
    if (wy < wMinY) wMinY = wy;
    if (wx > wMaxX) wMaxX = wx;
    if (wy > wMaxY) wMaxY = wy;
  }

  const x0 = Math.max(0, Math.floor(sc(wMinX)) - 2);
  const y0 = Math.max(0, Math.floor(sc(wMinY)) - 2);
  const x1 = Math.min(PW - 1, Math.ceil(sc(wMaxX)) + 2);
  const y1 = Math.min(PH - 1, Math.ceil(sc(wMaxY)) + 2);
  const bw = x1 - x0 + 1;
  const bh = y1 - y0 + 1;
  if (bw <= 0 || bh <= 0) return;

  const mask = new Uint8Array(bw * bh);
  const holeCutR2 = (HOLE_R - 1.2) * (HOLE_R - 1.2);
  const localXs = new Float32Array(bw * bh);
  const localYs = new Float32Array(bw * bh);

  for (let my = 0; my < bh; my++) {
    const py = y0 + my;
    const wy = py * SCALE + 1.5;
    const dy = wy - p.y;
    for (let mx = 0; mx < bw; mx++) {
      const px = x0 + mx;
      const wx = px * SCALE + 1.5;
      const dx = wx - p.x;
      const lx = dx * cos + dy * sin;
      const ly = -dx * sin + dy * cos;
      const idx = my * bw + mx;
      localXs[idx] = lx;
      localYs[idx] = ly;

      let inside = false;
      for (let i = 0; i < p.localRects.length; i++) {
        const r = p.localRects[i];
        if (lx >= r.x && lx <= r.x + r.w && ly >= r.y && ly <= r.y + r.h) {
          inside = true;
          break;
        }
      }
      if (!inside) continue;

      let inHole = false;
      for (let i = 0; i < p.localHoles.length; i++) {
        const lh = p.localHoles[i];
        const hdx = lx - lh.lx;
        const hdy = ly - lh.ly;
        if (hdx * hdx + hdy * hdy <= holeCutR2) {
          inHole = true;
          break;
        }
      }
      if (!inHole) mask[idx] = 1;
    }
  }

  // 1. Directional Bayer-dithered drop shadow onto lower layers (+2px down-right in buffer)
  for (let my = 0; my < bh; my++) {
    const py = y0 + my + 2;
    if (py >= PH) continue;
    for (let mx = 0; mx < bw; mx++) {
      const idx = my * bw + mx;
      if (mask[idx] === 0) continue;
      const px = x0 + mx + 2;
      if (px >= PW) continue;
      if (((px + py) & 1) === 0 && (alpha >= 0.99 || alpha > ((BAYER2[py & 1][px & 1] + 0.5) / 4))) {
        b.setPx(px, py, INK, 165);
      }
    }
  }

  const scratches = plateScratches(p);
  const stops = [ramp.light, ramp.mid, ramp.dark];
  const heightSpan = Math.max(1, maxY - minY);
  const bevelLight = mixRgb(ramp.light, EDGE, 0.42);
  const hazardStripe = [20, 25, 34];

  // 2. Interior pixel shading (Bayer tonal ramp, hazard stripes, top bevels, local scratches)
  for (let my = 0; my < bh; my++) {
    const py = y0 + my;
    const rowShift = BAYER2[py & 1];
    for (let mx = 0; mx < bw; mx++) {
      const idx = my * bw + mx;
      if (mask[idx] === 0) continue;
      const px = x0 + mx;
      const bayer = (rowShift[px & 1] + 0.5) / 4;
      if (alpha < 0.99 && alpha <= bayer) continue;

      const lx = localXs[idx];
      const ly = localYs[idx];
      const t = (ly - minY) / heightSpan;
      let col = bayerPick(px, py, t, stops);

      if (p.tone === 'hazard') {
        const stripePos = (((lx - ly * 0.48) % 28) + 28) % 28;
        if (stripePos < 13) col = bayerPick(px, py, 0.78, [ramp.dark, hazardStripe]);
      }

      // Crisp 1px upward bevel highlight underneath top plate edges / hole lower rims
      if (my > 0 && mask[idx - bw] === 0) {
        col = bevelLight;
      } else {
        for (let i = 0; i < scratches.length; i++) {
          const scLine = scratches[i];
          if (lx >= scLine.sx && lx <= scLine.sx + scLine.len) {
            const expectedY = scLine.sy + (lx - scLine.sx) * scLine.slope;
            if (Math.abs(ly - expectedY) < 1.55) {
              col = scLine.hi ? bevelLight : ramp.dark;
              break;
            }
          }
        }
      }

      if (flashAmount > 0) {
        col = mixRgb(col, FLASH_TINT, Math.min(0.65, flashAmount * 0.55));
      }

      b.setPx(px, py, col, 255);
    }
  }

  // 3. Unified 1px outer & punched-hole pixel outline (zeros out internal rect joints cleanly)
  const outlineCol = flashAmount > 0 ? FLASH_EDGE : edge || INK;
  for (let my = 0; my < bh; my++) {
    const py = y0 + my;
    const rowShift = BAYER2[py & 1];
    for (let mx = 0; mx < bw; mx++) {
      const idx = my * bw + mx;
      if (mask[idx] !== 0) continue;
      const touches =
        (mx > 0 && mask[idx - 1] === 1)
        || (mx + 1 < bw && mask[idx + 1] === 1)
        || (my > 0 && mask[idx - bw] === 1)
        || (my + 1 < bh && mask[idx + bw] === 1);
      if (!touches) continue;
      const px = x0 + mx;
      if (alpha < 0.99 && alpha <= ((rowShift[px & 1] + 0.5) / 4)) continue;
      b.setPx(px, py, outlineCol, 255);
    }
  }
}

/**
 * Paint the complete Bay 2 Strip puzzle board in 960 x 540 sheet coordinates.
 *   anim   { kind: 'out', holeId, at } while a bolt backs out, { kind: 'in', from, to, at } while one is moved
 *   hold   Map of plate id -> 'held' | 'swings' | 'drops': what the bolt under the hand is holding up
 */
export function paintStrip(ctx, {
  board, accent, time = 0, reduced = false, hoverHole = null, flashMap = null, anim = null, hold = null,
}) {
  if (!board) return;
  const b = getStripBuf();
  b.clear();
  const flight = anim && anim.kind === 'in' && !reduced ? time - anim.at : -1;
  const landing = STRIP_FEEL.travel + STRIP_FEEL.thread;
  const flying = flight >= 0 && flight < landing;
  const flyTo = flying ? anim.to : null;

  drawBulkheadFrame(b, board);

  // Frame holes at chassis depth
  for (const h of board.holes) {
    drawThreadedHole(b, h);
  }

  // Layers 0 -> 1 -> 2 back-to-front so upper plates physically occlude buried lower bolts
  for (let layer = 0; layer <= 2; layer++) {
    for (const p of board.plates) {
      if (p.state === 'active' && p.layer === layer) {
        const flash = flashMap ? (flashMap.get(p.id) || 0) : 0;
        drawPlate(b, p, accent, flash, 1, hold ? HOLD_EDGE[hold.get(p.id)] || null : null);
      }
    }
    for (const h of board.holes) {
      if (!h.bolt || h.id === board.selectedHole || h.id === flyTo || h.topLayer !== layer) continue;
      const isHovered = hoverHole === h.id && board.isBoltAccessible(h.id);
      drawSeatedBolt(b, h, isHovered, accent);
    }
  }

  // Open target rings when a bolt is lifted and ready to be seated elsewhere
  if (board.selectedHole) {
    const pulse = reduced ? 0.85 : 0.65 + 0.35 * Math.sin(time * 7);
    const hr = sc(HOLE_R);
    for (const h of board.holes) {
      if (h.bolt || !board.isHoleOpen(h.id)) continue;
      const isHovered = hoverHole === h.id;
      const hx = Math.round(sc(h.x));
      const hy = Math.round(sc(h.y));
      b.fillEllipse(hx, hy, hr - 0.5, hr - 0.5, (px, py) => ((px + py) & 1 ? TUNGSTEN : null), isHovered ? 130 : Math.round(70 * pulse));
      b.strokeCircle(hx, hy, hr + (isHovered ? 1.8 : 1.4), isHovered ? rgb('#ffe28c') : TUNGSTEN, {
        dashed: !isHovered,
        dashPeriod: 3,
        a: isHovered ? 255 : Math.round(160 + 95 * pulse),
      });
      if (isHovered) {
        const sel = board.holesById.get(board.selectedHole);
        if (sel) dottedLine(b, sc(sel.x + 6), sc(sel.y - 12), hx, hy, TUNGSTEN);
      }
    }
  }

  // Falling freed panels on top
  for (const p of board.plates) {
    if (p.state === 'falling') {
      const fade = Math.max(0, Math.min(1, 1 - Math.max(0, p.y - 420) / 260));
      if (fade > 0.02) drawPlate(b, p, accent, 0, fade);
    }
  }

  // A bolt being moved: in the hand across the frame, down the thread, and a ring as it seats
  if (flying) {
    const from = board.holesById.get(anim.from);
    const to = board.holesById.get(anim.to);
    if (from && to) drawFlyingBolt(b, from, to, flight);
  } else if (flight >= landing && flight < landing + STRIP_FEEL.seat) {
    const to = board.holesById.get(anim.to);
    if (to && to.bolt) {
      const k = (flight - landing) / STRIP_FEEL.seat;
      b.strokeCircle(Math.round(sc(to.x)), Math.round(sc(to.y)), sc(BOLT_R) + 1.5 + k * 4, SEAT_RING, {
        a: Math.round(255 * (1 - k)),
      });
    }
  }

  // Lifted/selected bolt floats above everything
  if (board.selectedHole) {
    const sel = board.holesById.get(board.selectedHole);
    const backing = anim && anim.kind === 'out' && anim.holeId === sel?.id ? time - anim.at : 9;
    if (sel && sel.bolt) drawFloatingBolt(b, sel, time, reduced, backing);
  }

  b.blitTo(ctx);

  // Sharp top-flange stencil title over the pixel buffer
  const title = String(board.def?.title || '').toUpperCase();
  if (title) {
    const { x, y, w } = board.frame;
    ctx.font = `700 11px ${MONO}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = cel.ink;
    ctx.fillText(title, x + w * 0.5 + 1, y + 15);
    ctx.fillStyle = cel.edge;
    ctx.fillText(title, x + w * 0.5, y + 14);
    ctx.textAlign = 'left';
  }
}
