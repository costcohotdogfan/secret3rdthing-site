// Shared Alder Bend town map renderer (reads data/map.json).
// Act 1 shows Alder Bend as a 3/4 illustrated storybook tourist-board map from the Marrow County Tourism
// Council. It mirrors the Act 3 planning-model town (same parcels, roads, creek, roof colours and street
// landmarks) and stays 100% driven by data/map.json geometry & office bindings. Every office keeps the DOM
// hooks main.js, styles.css and tests/playthrough.cjs rely on: .parcel-office[data-office-id], rect.parcel-box,
// rect.parcel-ring, .office-status-dot, .office-clerk-label, .office-hours-label and .parcel-target-tag.
//
// Art direction: sunlight from the upper left, soft shadows to the lower right, warm ink outlines, and
// north-to-south draw order so nearer things overlap farther ones. Like Act 3, the town has no people
// and no animals in it: everything decorative is scenery, and only offices take clicks.

const SVG_NS = 'http://www.w3.org/2000/svg';
const FONT_UI = 'Tahoma, Verdana, Arial, sans-serif';
const FONT_TITLE = '"Trebuchet MS", Tahoma, Arial, sans-serif';
const FONT_MONO = '"Courier New", Courier, monospace';
const FONT_STORY = 'Georgia, "Times New Roman", serif';
const INK = '#4a3b2c';

const r2 = (n) => Math.round(n * 100) / 100;

function el(tag, attrs = {}, text = null) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null) continue;
    node.setAttribute(k, typeof v === 'number' ? String(r2(v)) : String(v));
  }
  if (text !== null) node.textContent = text;
  return node;
}

function add(parent, tag, attrs = {}, text = null) {
  const node = el(tag, attrs, text);
  parent.appendChild(node);
  return node;
}

// Tagged template for path data: rounds every interpolated number so the markup stays compact.
const D = (strings, ...vals) => strings.reduce(
  (acc, s, i) => acc + s + (i < vals.length ? (typeof vals[i] === 'number' ? r2(vals[i]) : vals[i]) : ''),
  ''
);

const pts = (list) => list.map(([x, y]) => `${r2(x)},${r2(y)}`).join(' ');

function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Darken (f < 1) or lighten toward white (f > 1) a #rrggbb colour.
function shade(hex, f) {
  if (typeof hex !== 'string' || !/^#[0-9a-f]{6}$/i.test(hex)) return hex;
  const n = parseInt(hex.slice(1), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => {
    const v = f <= 1 ? c * f : c + (255 - c) * (f - 1);
    return Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  });
  return `#${ch.join('')}`;
}

function smoothPath(points) {
  if (!points || points.length < 2) return '';
  let d = `M ${r2(points[0][0])} ${r2(points[0][1])}`;
  for (let i = 1; i < points.length - 1; i++) {
    const mx = (points[i][0] + points[i + 1][0]) / 2;
    const my = (points[i][1] + points[i + 1][1]) / 2;
    d += ` Q ${r2(points[i][0])} ${r2(points[i][1])} ${r2(mx)} ${r2(my)}`;
  }
  const last = points[points.length - 1];
  return `${d} L ${r2(last[0])} ${r2(last[1])}`;
}

// Samples exactly the curve smoothPath() draws, so bridges, pebbles and the pond sit on the water.
function sampleSmoothPath(points, step = 4) {
  const out = [];
  if (!points || points.length < 2) return out;
  let cur = points[0];
  out.push([cur[0], cur[1]]);
  const run = (fn, len) => {
    const steps = Math.max(2, Math.ceil(len / step));
    for (let s = 1; s <= steps; s++) out.push(fn(s / steps));
  };
  for (let i = 1; i < points.length - 1; i++) {
    const a = cur;
    const c = points[i];
    const end = [(points[i][0] + points[i + 1][0]) / 2, (points[i][1] + points[i + 1][1]) / 2];
    run((t) => {
      const u = 1 - t;
      return [u * u * a[0] + 2 * u * t * c[0] + t * t * end[0], u * u * a[1] + 2 * u * t * c[1] + t * t * end[1]];
    }, Math.hypot(c[0] - a[0], c[1] - a[1]) + Math.hypot(end[0] - c[0], end[1] - c[1]));
    cur = end;
  }
  const a = cur;
  const last = points[points.length - 1];
  run((t) => [a[0] + (last[0] - a[0]) * t, a[1] + (last[1] - a[1]) * t], Math.hypot(last[0] - a[0], last[1] - a[1]));
  return out;
}

function yAt(samples, x) {
  if (!samples.length) return 0;
  if (x <= samples[0][0]) return samples[0][1];
  for (let i = 1; i < samples.length; i++) {
    const [x1, y1] = samples[i];
    if (x <= x1) {
      const [x0, y0] = samples[i - 1];
      return x1 === x0 ? y1 : y0 + ((x - x0) / (x1 - x0)) * (y1 - y0);
    }
  }
  return samples[samples.length - 1][1];
}

// Catmull-Rom spline through points as cubic Beziers (closed for blobs, open for winding paths).
function splinePath(points, closed = false) {
  const n = points.length;
  if (n < 2) return '';
  const at = (i) => (closed ? points[(i + n) % n] : points[Math.max(0, Math.min(n - 1, i))]);
  let d = `M ${r2(points[0][0])} ${r2(points[0][1])}`;
  const segs = closed ? n : n - 1;
  for (let i = 0; i < segs; i++) {
    const p0 = at(i - 1);
    const p1 = at(i);
    const p2 = at(i + 1);
    const p3 = at(i + 2);
    d += D` C ${p1[0] + (p2[0] - p0[0]) / 6} ${p1[1] + (p2[1] - p0[1]) / 6} ${p2[0] - (p3[0] - p1[0]) / 6} ${p2[1] - (p3[1] - p1[1]) / 6} ${p2[0]} ${p2[1]}`;
  }
  return closed ? `${d} Z` : d;
}

function blobPath(cx, cy, rx, ry, rand, n = 10, jitter = 0.12) {
  const list = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const k = 1 + (rand() * 2 - 1) * jitter;
    list.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]);
  }
  return splinePath(list, true);
}

const textWidth = (text, size, k = 0.56) => String(text).length * size * k;

// Squeezes a label into maxWidth only when the real rendered text would overflow its sign.
// Returns false when the text could not be measured yet (not laid out), so the caller can retry.
function fitText(node, maxWidth) {
  if (!node || !(maxWidth > 0) || !node.textContent) return true;
  node.removeAttribute('textLength');
  node.removeAttribute('lengthAdjust');
  let w = 0;
  try { w = node.getComputedTextLength(); } catch (_) { return false; }
  if (!(w > 0)) return false;
  if (w > maxWidth) {
    node.setAttribute('textLength', String(r2(maxWidth)));
    node.setAttribute('lengthAdjust', 'spacingAndGlyphs');
  }
  return true;
}

// ---------- Storybook scenery primitives (decorative; their layers never take pointer events) ----------

const PINE_TONES = [
  ['#2f7d4e', '#3e9660', '#58b072', '#1e5636'],
  ['#2b6f5a', '#3a876e', '#52a285', '#1b4d3d'],
  ['#3a8547', '#4c9e57', '#69ba6c', '#285f32'],
];

function drawPine(parent, x, y, s = 1, tone = 0) {
  const [c1, c2, c3, ink] = PINE_TONES[tone % PINE_TONES.length];
  const g = add(parent, 'g', { transform: `translate(${r2(x)} ${r2(y)}) scale(${r2(s)})` });
  add(g, 'ellipse', { cx: 5, cy: 0.6, rx: 11, ry: 3.4, fill: '#2d5a22', opacity: 0.26 });
  add(g, 'rect', { x: -1.7, y: -6.5, width: 3.4, height: 7, rx: 1, fill: '#7b4b26', stroke: ink, 'stroke-width': 0.6 });
  const tiers = [[-17, -4, 10.5, c1], [-24, -11.5, 8.3, c2], [-30.5, -18.5, 6, c3]];
  for (const [top, bot, hw, col] of tiers) {
    const mid = top + (bot - top) * 0.38;
    add(g, 'path', {
      d: D`M 0 ${top} C ${hw * 0.3} ${mid} ${hw * 0.82} ${bot - 3} ${hw} ${bot} Q 0 ${bot + 4.2} ${-hw} ${bot} C ${-hw * 0.82} ${bot - 3} ${-hw * 0.3} ${mid} 0 ${top} Z`,
      fill: col, stroke: ink, 'stroke-width': 0.9, 'stroke-linejoin': 'round',
    });
    add(g, 'path', {
      d: D`M 0.4 ${top + 1} C ${hw * 0.32} ${mid} ${hw * 0.8} ${bot - 3} ${hw - 0.6} ${bot - 0.2} Q ${hw * 0.45} ${bot + 2.6} 0.4 ${bot + 2.9} Z`,
      fill: ink, opacity: 0.18,
    });
  }
  add(g, 'path', {
    d: 'M -1.2 -28.6 Q -3 -24.4 -4.4 -20.8 M -2.2 -21.6 Q -4.8 -17 -6.9 -13.4 M -3 -14.4 Q -6.4 -9.4 -8.8 -5.8',
    fill: 'none', stroke: '#eefadc', 'stroke-width': 0.9, 'stroke-linecap': 'round', opacity: 0.5,
  });
  return g;
}

const LEAF_TONES = {
  oak: { fill: '#4f9c45', mid: '#66b153', hi: '#94d06e', ink: '#2c632a', trunk: '#7b4b26' },
  aspen: { fill: '#7cbc4b', mid: '#94cf5a', hi: '#c6ea85', ink: '#3d7a2a', trunk: '#f1eee4' },
  golden: { fill: '#d6ab36', mid: '#e5c14b', hi: '#f6e08c', ink: '#86661b', trunk: '#f1eee4' },
};

function drawLeafTree(parent, x, y, s = 1, kind = 'oak') {
  const t = LEAF_TONES[kind] || LEAF_TONES.oak;
  const slim = kind !== 'oak';
  const g = add(parent, 'g', { transform: `translate(${r2(x)} ${r2(y)}) scale(${r2(s)})` });
  add(g, 'ellipse', { cx: 5, cy: 0.6, rx: slim ? 9 : 12, ry: 3.4, fill: '#2d5a22', opacity: 0.26 });
  if (slim) {
    add(g, 'rect', { x: -1.25, y: -15, width: 2.5, height: 15.5, rx: 1, fill: t.trunk, stroke: '#6b6458', 'stroke-width': 0.6 });
    add(g, 'path', { d: 'M -1.2 -5 L 0.4 -5.6 M -1.2 -9.5 L 0.6 -9 M 1.2 -7.2 L -0.2 -7.6', stroke: '#4b463e', 'stroke-width': 0.6 });
  } else {
    add(g, 'path', { d: 'M -1.9 0.4 L -1.4 -10 L -4.6 -14 M 1.4 -10 L 4.4 -13.6 M -1.4 -10 L 1.4 -10 L 1.9 0.4 Z', fill: t.trunk, stroke: '#4e2f16', 'stroke-width': 0.7, 'stroke-linejoin': 'round' });
  }
  const lobes = slim
    ? [[0, -27, 6], [-4.3, -21, 5.8], [4.3, -21.5, 5.8], [0, -16.5, 5.4]]
    : [[-6.2, -14.5, 7.2], [6.2, -15, 7.2], [0, -20.5, 8.4], [0, -12, 6.6]];
  for (const [cx, cy, rr] of lobes) add(g, 'circle', { cx, cy, r: rr + 1, fill: t.ink });
  for (const [cx, cy, rr] of lobes) add(g, 'circle', { cx, cy, r: rr, fill: t.fill });
  for (const [cx, cy, rr] of lobes) add(g, 'circle', { cx: cx - rr * 0.22, cy: cy - rr * 0.24, r: rr * 0.66, fill: t.mid });
  for (const [cx, cy, rr] of lobes) add(g, 'circle', { cx: cx - rr * 0.38, cy: cy - rr * 0.42, r: rr * 0.26, fill: t.hi, opacity: 0.9 });
  return g;
}

function drawShrub(parent, x, y, r = 5, base = '#4f9a44', bloom = null) {
  const g = add(parent, 'g', {});
  add(g, 'ellipse', { cx: x + r * 0.55, cy: y + 0.5, rx: r * 1.35, ry: r * 0.42, fill: '#2d5a22', opacity: 0.24 });
  const lobes = [[x - r * 0.62, y - r * 0.55, r * 0.72], [x + r * 0.62, y - r * 0.55, r * 0.72], [x, y - r * 0.95, r * 0.82]];
  for (const [cx, cy, rr] of lobes) add(g, 'circle', { cx, cy, r: rr + 0.8, fill: shade(base, 0.55) });
  for (const [cx, cy, rr] of lobes) add(g, 'circle', { cx, cy, r: rr, fill: base });
  for (const [cx, cy, rr] of lobes) add(g, 'circle', { cx: cx - rr * 0.3, cy: cy - rr * 0.32, r: rr * 0.42, fill: shade(base, 1.3) });
  if (bloom) {
    for (const [cx, cy, rr] of lobes) add(g, 'circle', { cx: cx + rr * 0.3, cy: cy - rr * 0.05, r: 0.95, fill: bloom });
  }
  return g;
}

const BLOOMS = ['#f9a8d4', '#fde047', '#ffffff', '#c4b5fd', '#fb7185', '#fdba74'];

function drawFlowers(parent, x, y, rand, n = 6, spread = 7) {
  const g = add(parent, 'g', {});
  for (let i = 0; i < 3; i++) {
    add(g, 'ellipse', {
      cx: x + (rand() - 0.5) * spread, cy: y + (rand() - 0.5) * spread * 0.35 + 0.8,
      rx: 2.4, ry: 1, fill: '#4a8a3a', opacity: 0.75,
    });
  }
  for (let i = 0; i < n; i++) {
    const fx = x + (rand() - 0.5) * spread * 1.4;
    const fy = y + (rand() - 0.5) * spread * 0.55;
    const col = BLOOMS[Math.floor(rand() * BLOOMS.length)];
    add(g, 'circle', { cx: fx, cy: fy, r: 1.4, fill: col, stroke: shade(col, 0.72), 'stroke-width': 0.35 });
    add(g, 'circle', { cx: fx, cy: fy, r: 0.45, fill: '#b45309' });
  }
  return g;
}

function drawTuft(parent, x, y, col = '#5d9c45') {
  add(parent, 'path', {
    d: D`M ${x - 2.8} ${y} Q ${x - 2.3} ${y - 2.8} ${x - 1.2} ${y - 4} M ${x} ${y} L ${x + 0.2} ${y - 4.8} M ${x + 2.8} ${y} Q ${x + 2.3} ${y - 2.8} ${x + 1.3} ${y - 3.8}`,
    fill: 'none', stroke: col, 'stroke-width': 0.9, 'stroke-linecap': 'round',
  });
}

function drawBoulder(parent, x, y, s = 1) {
  const g = add(parent, 'g', { transform: `translate(${r2(x)} ${r2(y)}) scale(${r2(s)})` });
  add(g, 'ellipse', { cx: 2.5, cy: 0.6, rx: 8.5, ry: 2.4, fill: '#2d4a22', opacity: 0.24 });
  add(g, 'path', { d: 'M -7 0 C -8 -3 -6 -6.5 -2.5 -7.6 C 1.5 -8.8 6 -6.8 7.2 -3.2 C 8 -1 7 0.4 5 0.6 Z', fill: '#aaa39b', stroke: '#5c5650', 'stroke-width': 0.9, 'stroke-linejoin': 'round' });
  add(g, 'path', { d: 'M -5.2 -2.4 C -5.4 -4.6 -3.6 -6.2 -1.2 -6.6 C 1 -7 2.8 -6.2 3.4 -5.2 C 0.8 -5.2 -2.6 -4.4 -5.2 -2.4 Z', fill: '#dad6d2', opacity: 0.9 });
  add(g, 'path', { d: 'M 2.2 -1.2 C 4.2 -1.6 5.6 -2.6 6.2 -3.8', fill: 'none', stroke: '#6b6560', 'stroke-width': 0.7, opacity: 0.7 });
  return g;
}

// Split-rail fence running east-west.
function drawRailFence(parent, x1, x2, y) {
  const g = add(parent, 'g', {});
  for (const ry of [y - 7.2, y - 3.6]) {
    add(g, 'line', { x1, y1: ry, x2, y2: ry, stroke: '#5e3d1d', 'stroke-width': 2.6, 'stroke-linecap': 'round' });
    add(g, 'line', { x1, y1: ry - 0.3, x2, y2: ry - 0.3, stroke: '#c38d55', 'stroke-width': 1.4, 'stroke-linecap': 'round' });
  }
  const n = Math.max(1, Math.round((x2 - x1) / 12));
  for (let i = 0; i <= n; i++) {
    const px = x1 + ((x2 - x1) * i) / n;
    add(g, 'rect', { x: px - 1.3, y: y - 10, width: 2.6, height: 10.5, rx: 0.8, fill: '#a06c3a', stroke: '#5e3d1d', 'stroke-width': 0.7 });
  }
  return g;
}

// Zig-zag split-rail ("worm") fence running north-south along the outskirts.
function drawZigFence(parent, x, y1, y2) {
  const g = add(parent, 'g', {});
  const list = [];
  let flip = -1;
  for (let y = y1; y <= y2 + 0.1; y += 9) {
    list.push([x + flip * 3, y]);
    flip *= -1;
  }
  for (const lift of [7, 3.6]) {
    const p = pts(list.map(([px, py]) => [px, py - lift]));
    add(g, 'polyline', { points: p, fill: 'none', stroke: '#5e3d1d', 'stroke-width': 2.4, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' });
    add(g, 'polyline', { points: p, fill: 'none', stroke: '#c38d55', 'stroke-width': 1.3, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' });
  }
  for (const [px, py] of list) {
    add(g, 'rect', { x: px - 1.2, y: py - 9.5, width: 2.4, height: 10, rx: 0.8, fill: '#a06c3a', stroke: '#5e3d1d', 'stroke-width': 0.6 });
  }
  return g;
}

function xOnSlope(path, y) {
  for (let i = 1; i < path.length; i++) {
    const [x0, y0] = path[i - 1];
    const [x1, y1] = path[i];
    if (y >= y0 && y <= y1) return y1 === y0 ? x1 : x0 + ((y - y0) / (y1 - y0)) * (x1 - x0);
  }
  return path[path.length - 1][0];
}

// Cartoon Rocky Mountain peak: sunlit west face, shaded east face, zig-zag snow cap.
function drawPeak(parent, px, py, hw, base, tone) {
  const h = base - py;
  const left = [[px, py], [px - hw * 0.22, py + h * 0.17], [px - hw * 0.56, py + h * 0.53], [px - hw, base]];
  const right = [[px, py], [px + hw * 0.3, py + h * 0.23], [px + hw * 0.64, py + h * 0.58], [px + hw, base]];
  const g = add(parent, 'g', {});
  add(g, 'polygon', { points: pts([...left.slice().reverse(), ...right.slice(1)]), fill: tone.dark, stroke: tone.ink, 'stroke-width': 1, 'stroke-linejoin': 'round' });
  add(g, 'polygon', { points: pts([...left.slice().reverse(), [px + hw * 0.05, py + h * 0.42], [px + hw * 0.16, base]]), fill: tone.light });
  const ys = py + h * 0.36;
  const xl = xOnSlope(left, ys);
  const xr = xOnSlope(right, ys);
  const teeth = [];
  const n = 5;
  for (let k = 1; k < n; k++) teeth.push([xr + ((xl - xr) * k) / n, ys + (k % 2 ? 4.8 : -0.6)]);
  const capRight = right.filter(([, y]) => y < ys);
  const capLeft = left.filter(([, y]) => y < ys).reverse();
  add(g, 'polygon', { points: pts([...capRight, [xr, ys], ...teeth, [xl, ys], ...capLeft]), fill: '#ffffff', stroke: '#c8d5ea', 'stroke-width': 0.7, 'stroke-linejoin': 'round' });
  add(g, 'polygon', { points: pts([[px, py], ...capRight.slice(1), [xr, ys], [px + hw * 0.06, ys + 2.4]]), fill: '#d9e4f3' });
  return g;
}

function drawCloud(parent, x, y, s = 1) {
  const g = add(parent, 'g', { transform: `translate(${r2(x)} ${r2(y)}) scale(${r2(s)})`, opacity: 0.96 });
  const puffs = [[-11, 0, 5.6], [-4, -4, 7.4], [5, -3.2, 6.6], [12, 0.4, 5]];
  for (const [cx, cy, r] of puffs) add(g, 'circle', { cx, cy, r: r + 1.1, fill: '#bcd5e6' });
  add(g, 'rect', { x: -17.4, y: -0.5, width: 34.4, height: 6.6, rx: 3.3, fill: '#bcd5e6' });
  for (const [cx, cy, r] of puffs) add(g, 'circle', { cx, cy, r, fill: '#ffffff' });
  add(g, 'rect', { x: -16.4, y: 0, width: 32.4, height: 5.4, rx: 2.7, fill: '#ffffff' });
  add(g, 'path', { d: 'M -14 4.2 L 14.5 4.2', stroke: '#dde9f2', 'stroke-width': 1.4, 'stroke-linecap': 'round' });
  return g;
}

// ---------- Vehicles (all parked, all empty) ----------

const CAR_STYLES = {
  coupe: { body: '#88d9b1', trim: '#e8efe9', dark: '#4f9c7a', len: 34, cab: [-7.5, 5.5], roofH: 13.6, whitewall: true },
  brassSedan: { body: '#c4974a', trim: '#f3d590', dark: '#8a6224', len: 36, cab: [-11, 9], roofH: 14.6, whitewall: false },
};

// Side-view storybook car; (x, y) is the middle of the kerb line it is parked on.
function drawSideCar(parent, x, y, kind = 'coupe', facing = 1) {
  const st = CAR_STYLES[kind] || CAR_STYLES.coupe;
  const g = add(parent, 'g', { transform: `translate(${r2(x)} ${r2(y)}) scale(${facing} 1)` });
  const half = st.len / 2;
  add(g, 'ellipse', { cx: 2, cy: 0.4, rx: half + 3, ry: 2.4, fill: '#1f2937', opacity: 0.28 });
  const [c0, c1] = st.cab;
  add(g, 'path', {
    d: D`M ${c0 - 3} -9.4 L ${c0 + 1.5} ${-st.roofH} L ${c1 - 2} ${-st.roofH} L ${c1 + 3.5} -9.4 Z`,
    fill: st.body, stroke: INK, 'stroke-width': 1, 'stroke-linejoin': 'round',
  });
  add(g, 'path', {
    d: D`M ${c0 - 1.4} -9.8 L ${c0 + 2.3} ${-st.roofH + 1.4} L ${c1 - 2.6} ${-st.roofH + 1.4} L ${c1 + 1.6} -9.8 Z`,
    fill: '#cfeaf5', stroke: st.trim, 'stroke-width': 0.6,
  });
  add(g, 'line', { x1: (c0 + c1) / 2, y1: -9.8, x2: (c0 + c1) / 2, y2: -st.roofH + 1.4, stroke: st.dark, 'stroke-width': 1.2 });
  add(g, 'path', {
    d: D`M ${-half} -3 L ${-half} -7.6 Q ${-half} -10 ${-half + 3} -10 L ${half - 4} -10 Q ${half} -9.6 ${half} -6.8 L ${half} -3 Z`,
    fill: st.body, stroke: INK, 'stroke-width': 1, 'stroke-linejoin': 'round',
  });
  add(g, 'line', { x1: -half + 1.5, y1: -6.6, x2: half - 1.5, y2: -6.6, stroke: st.trim, 'stroke-width': 1.2 });
  add(g, 'rect', { x: -half - 1, y: -4.6, width: 3.2, height: 2.4, rx: 1, fill: st.trim, stroke: INK, 'stroke-width': 0.5 });
  add(g, 'rect', { x: half - 2.2, y: -4.6, width: 3.2, height: 2.4, rx: 1, fill: st.trim, stroke: INK, 'stroke-width': 0.5 });
  add(g, 'circle', { cx: half - 1.2, cy: -8, r: 1, fill: '#fef9c3' });
  add(g, 'rect', { x: -half + 0.2, y: -9, width: 1.3, height: 2.2, fill: '#ef4444' });
  for (const wx of [-half + 7.5, half - 7.5]) {
    add(g, 'circle', { cx: wx, cy: -3, r: 3.5, fill: '#1f2329' });
    add(g, 'circle', { cx: wx, cy: -3, r: st.whitewall ? 2.2 : 1.5, fill: st.whitewall ? '#f8fafc' : st.trim });
    add(g, 'circle', { cx: wx, cy: -3, r: 1, fill: '#9ca3af' });
  }
  return g;
}

// Top-down municipal sedan for parking stalls (nose up unless rotated). Every one has a polite ticket.
function drawTopCar(parent, cx, cy, body, rot = 0, ticket = true) {
  const g = add(parent, 'g', { transform: `translate(${r2(cx)} ${r2(cy)}) rotate(${rot})` });
  add(g, 'rect', { x: -6.2, y: -10.6, width: 14.4, height: 23, rx: 4, fill: '#111827', opacity: 0.22 });
  add(g, 'rect', { x: -7.4, y: -12, width: 14.8, height: 24, rx: 4.2, fill: body, stroke: INK, 'stroke-width': 0.9 });
  add(g, 'rect', { x: -5.6, y: -7.4, width: 11.2, height: 5, rx: 1.4, fill: '#bfe3f3', stroke: shade(body, 0.7), 'stroke-width': 0.5 });
  add(g, 'rect', { x: -5.4, y: -2.2, width: 10.8, height: 8.6, rx: 1.6, fill: shade(body, 1.12), stroke: shade(body, 0.78), 'stroke-width': 0.5 });
  add(g, 'rect', { x: -5.2, y: 6.8, width: 10.4, height: 3.2, rx: 1, fill: '#bfe3f3' });
  add(g, 'rect', { x: -8.6, y: -6.4, width: 1.6, height: 2.2, rx: 0.6, fill: shade(body, 0.7) });
  add(g, 'rect', { x: 7, y: -6.4, width: 1.6, height: 2.2, rx: 0.6, fill: shade(body, 0.7) });
  add(g, 'circle', { cx: 0, cy: 2.1, r: 1.6, fill: '#fbbf24', stroke: '#92400e', 'stroke-width': 0.4 });
  if (ticket) {
    add(g, 'rect', { x: 1.2, y: -7, width: 3.4, height: 2.6, fill: '#ffffff', stroke: '#9ca3af', 'stroke-width': 0.3 });
    add(g, 'line', { x1: 1.6, y1: -5.6, x2: 4.2, y2: -5.6, stroke: '#dc2626', 'stroke-width': 0.5 });
  }
  return g;
}

// Top-down works pickup (Act 3 intersection prop), parked empty.
function drawTopPickup(parent, cx, cy, rot = 0) {
  const body = '#4b8e86';
  const g = add(parent, 'g', { transform: `translate(${r2(cx)} ${r2(cy)}) rotate(${rot})` });
  add(g, 'rect', { x: -6, y: -11.4, width: 14.4, height: 25, rx: 3, fill: '#111827', opacity: 0.22 });
  add(g, 'rect', { x: -7.2, y: -13, width: 14.4, height: 26, rx: 3, fill: body, stroke: INK, 'stroke-width': 0.9 });
  add(g, 'rect', { x: -5.6, y: -9.6, width: 11.2, height: 4, rx: 1.2, fill: '#bfe3f3' });
  add(g, 'rect', { x: -5.4, y: -5.2, width: 10.8, height: 5, rx: 1.2, fill: shade(body, 1.15) });
  add(g, 'rect', { x: -5.6, y: 1.2, width: 11.2, height: 10.4, rx: 0.8, fill: shade(body, 0.72), stroke: '#fcf0cb', 'stroke-width': 0.9 });
  add(g, 'rect', { x: -3.2, y: 4.2, width: 6.4, height: 2.6, fill: '#fcf0cb', opacity: 0.85 });
  return g;
}

// Side-view Ready-Mix drum truck (Act 3 palette), facing east by default.
function drawMixer(parent, x, y, facing = 1) {
  const g = add(parent, 'g', { transform: `translate(${r2(x)} ${r2(y)}) scale(${facing} 1)` });
  add(g, 'ellipse', { cx: 2, cy: 0.4, rx: 22, ry: 2.6, fill: '#1f2937', opacity: 0.28 });
  add(g, 'rect', { x: -19.5, y: -8.2, width: 38, height: 3.4, rx: 1, fill: '#3f3f46', stroke: INK, 'stroke-width': 0.6 });
  add(g, 'path', { d: 'M 8 -8 L 8 -19 L 14.6 -19 L 19 -13.2 L 19.4 -8 Z', fill: '#e9ae58', stroke: INK, 'stroke-width': 0.9, 'stroke-linejoin': 'round' });
  add(g, 'path', { d: 'M 10 -17.4 L 14 -17.4 L 17.2 -13.4 L 10 -13.4 Z', fill: '#cfeaf5' });
  add(g, 'rect', { x: 8, y: -11.4, width: 11.4, height: 1.6, fill: '#ffecd0' });
  add(g, 'path', { d: 'M -16.6 -8.4 L -14 -12 M 4 -8.4 L 2.6 -11.6', stroke: '#52525b', 'stroke-width': 1.3 });
  const drum = add(g, 'g', { transform: 'rotate(-13 -5 -15)' });
  add(drum, 'ellipse', { cx: -5, cy: -15, rx: 13, ry: 7.6, fill: '#e9ae58', stroke: INK, 'stroke-width': 1 });
  add(drum, 'path', { d: 'M -14 -20 Q -9 -14 -13 -8.6 M -6 -22.4 Q 0 -15 -5 -7.6 M 2 -21.4 Q 7 -15.4 3.4 -9', fill: 'none', stroke: '#b86f22', 'stroke-width': 1.3 });
  add(drum, 'ellipse', { cx: -5, cy: -15, rx: 13, ry: 7.6, fill: 'none', stroke: '#ffecd0', 'stroke-width': 0.9, 'stroke-dasharray': '2 3', opacity: 0.7 });
  add(drum, 'ellipse', { cx: -9.5, cy: -18.5, rx: 4.5, ry: 1.6, fill: '#fde7bd', opacity: 0.7 });
  add(g, 'path', { d: 'M -18.6 -11 L -23 -6.4', stroke: '#6b7280', 'stroke-width': 1.8, 'stroke-linecap': 'round' });
  for (const wx of [-14, -6, 13.2]) {
    add(g, 'circle', { cx: wx, cy: -3.4, r: 3.5, fill: '#292d36' });
    add(g, 'circle', { cx: wx, cy: -3.4, r: 1.4, fill: '#ffecd0' });
  }
  return g;
}

// Little round roof emblem for each office sign.
function drawEmblem(parent, cx, cy, r, kind, style) {
  const g = add(parent, 'g', { transform: `translate(${r2(cx)} ${r2(cy)}) scale(${r2(r / 9)})` });
  add(g, 'circle', { r: 9, fill: '#fffaf0', stroke: style.roofDark, 'stroke-width': 1.6 });
  if (kind === 'plan') {
    add(g, 'polygon', { points: '-5.2,4.6 5.4,4.6 -5.2,-5.8', fill: '#f59e0b', stroke: '#78350f', 'stroke-width': 1.1, 'stroke-linejoin': 'round' });
    add(g, 'polygon', { points: '-3,2.6 0.6,2.6 -3,-1.4', fill: '#fffaf0', stroke: '#78350f', 'stroke-width': 0.6 });
    add(g, 'line', { x1: 2.6, y1: -5.6, x2: 6, y2: -2.2, stroke: '#1e40af', 'stroke-width': 1.4, 'stroke-linecap': 'round' });
  } else if (kind === 'drop') {
    add(g, 'path', { d: 'M0,-6 C3.4,-1.4 4.6,1.4 4.6,3 A4.6,4.6 0 1,1 -4.6,3 C-4.6,1.4 -3.4,-1.4 0,-6 Z', fill: '#0ea5e9', stroke: '#075985', 'stroke-width': 1 });
    add(g, 'ellipse', { cx: -1.6, cy: 2, rx: 1, ry: 1.8, fill: '#e0f2fe', opacity: 0.9 });
  } else if (kind === 'seal') {
    add(g, 'polygon', { points: '-3,2.6 -4.6,7 -1,5 0.2,5 4.2,7 2.8,2.6', fill: '#f43f5e', stroke: '#881337', 'stroke-width': 0.7 });
    add(g, 'circle', { cx: 0, cy: -1, r: 4.8, fill: '#e11d48', stroke: '#881337', 'stroke-width': 1 });
    add(g, 'circle', { cx: 0, cy: -1, r: 2.4, fill: 'none', stroke: '#fecdd3', 'stroke-width': 0.8 });
  } else if (kind === 'coin') {
    add(g, 'circle', { cx: 0, cy: 0, r: 6.4, fill: '#fbbf24', stroke: '#a16207', 'stroke-width': 1.1 });
    add(g, 'circle', { cx: 0, cy: 0, r: 4.8, fill: 'none', stroke: '#fde68a', 'stroke-width': 0.7 });
    add(g, 'text', { x: 0, y: 3.6, 'text-anchor': 'middle', fill: '#14532d', 'font-size': 10, 'font-weight': 900, 'font-family': FONT_STORY }, '$');
  } else {
    add(g, 'polygon', { points: '0,-5 1.5,-1.5 5,-1.5 2.2,0.8 3.2,4.5 0,2.3 -3.2,4.5 -2.2,0.8 -5,-1.5 -1.5,-1.5', fill: '#f59e0b' });
  }
  return g;
}

function clockHands(minuteOfDay) {
  const m = ((Number(minuteOfDay) % 1440) + 1440) % 1440;
  return { hour: ((m / 60) % 12) * 30, minute: (m % 60) * 6 };
}

function drawMiniPine(parent, x, y, s = 1, col = '#3d7f4b') {
  add(parent, 'path', { d: D`M ${x} ${y - 9 * s} L ${x + 3.6 * s} ${y - 1.2 * s} L ${x - 3.6 * s} ${y - 1.2 * s} Z`, fill: col, stroke: '#2a5d35', 'stroke-width': 0.6, 'stroke-linejoin': 'round' });
  add(parent, 'line', { x1: x, y1: y - 1.4 * s, x2: x, y2: y, stroke: '#6b4423', 'stroke-width': 1 });
}

function roundRectPath(x, y, w, h, r) {
  return D`M ${x + r} ${y} H ${x + w - r} A ${r} ${r} 0 0 1 ${x + w} ${y + r} V ${y + h - r} A ${r} ${r} 0 0 1 ${x + w - r} ${y + h} H ${x + r} A ${r} ${r} 0 0 1 ${x} ${y + h - r} V ${y + r} A ${r} ${r} 0 0 1 ${x + r} ${y} Z`;
}

// Per-office storybook styling (presentation only; every rule and binding still comes from the JSON).
// Roof colours, awnings and landmarks match the Act 3 planning-model town.
const OFFICE_STYLES = {
  planning: {
    roof: '#d97706', roofDark: '#92400e', awningA: '#f59e0b', awningB: '#fff8e7', facade: '#fbf1d6',
    door: '#7c4a1e', emblem: 'plan', material: 'block', flowerBoxes: true, extraShrubs: true, chimney: 0.86,
  },
  sanitation: {
    roof: '#0284c7', roofDark: '#075985', awningA: '#0ea5e9', awningB: '#ffffff', facade: '#f9ede3',
    door: '#0c4a6e', emblem: 'drop', material: 'brick', clockMonument: true, chimney: 0.86,
  },
  assessor: {
    roof: '#6d28d9', roofDark: '#4c1d95', awningA: '#a78bfa', awningB: '#fdf8ee', facade: '#f4f0e6',
    door: '#3b1d6b', emblem: null, cupola: true, material: 'limestone', columns: true, chimney: 0.08,
  },
  records: {
    roof: '#be123c', roofDark: '#881337', awningA: '#e11d48', awningB: '#fff8e7', facade: '#fbf1e4',
    door: '#7f1d1d', emblem: 'seal', material: 'masonry', flowerBoxes: true, chimney: 0.86, car: 'coupe', carDx: -47.5,
  },
  treasurer: {
    roof: '#15803d', roofDark: '#14532d', awningA: '#22c55e', awningB: '#fff8e7', facade: '#f2efe6',
    door: '#14532d', emblem: 'coin', material: 'concrete', columns: true, chimney: 0.14, car: 'brassSedan', carDx: 47.5,
  },
};

const FALLBACK_STYLE = {
  roof: '#475569', roofDark: '#1e293b', awningA: '#64748b', awningB: '#f8fafc', facade: '#f8fafc',
  door: '#334155', emblem: 'star', material: 'block', chimney: 0.86,
};

const POSTCARD_IMAGE = 'assets/maps/map_act1_postcard.png';
const POSTCARD_W = 1200;
const POSTCARD_H = 896;

// Exact 1200x896 building footprints in assets/maps/map_act1_postcard.png
// (presentation placement only; office bindings and rules remain 100% data-driven from data/map.json).
const POSTCARD_OFFICES = {
  planning:   { x: 348, y: 342, w: 174, h: 120, dotX: 508, dotY: 358, tagX: 352, tagY: 346 },
  sanitation: { x: 572, y: 340, w: 233, h: 122, dotX: 790, dotY: 356, tagX: 706, tagY: 318 },
  assessor:   { x: 858, y: 306, w: 190, h: 156, dotX: 1032, dotY: 322, tagX: 862, tagY: 310 },
  records:    { x: 348, y: 516, w: 174, h: 131, dotX: 508, dotY: 532, tagX: 352, tagY: 520 },
  treasurer:  { x: 574, y: 504, w: 231, h: 143, dotX: 790, dotY: 520, tagX: 578, tagY: 508 },
};

export class TownMapView {
  constructor(container, mapData, onSelectOffice) {
    this.container = container;
    this.mapData = mapData;
    this.onSelectOffice = onSelectOffice;
    this.officeGroups = new Map();
    this.fitQueue = [];
    this.fitted = false;
    this.cupolaHands = null;
    this.monument = null;
    this.usePostcard = true;
    this.lastState = null;
    this.lastEngine = null;
    this.build();
  }

  build() {
    const { width, height } = this.mapData.bounds;
    this.W = width;
    this.H = height;
    this.roads = this.mapData.roads || [];
    this.parcels = this.mapData.parcels || [];
    this.creekSamples = this.mapData.creek?.points ? sampleSmoothPath(this.mapData.creek.points, 3) : [];
    this.keepOut = [];
    this.fitQueue = [];
    this.officeGroups.clear();
    this.cupolaHands = null;
    this.monument = null;

    const viewW = this.usePostcard ? POSTCARD_W : width;
    const viewH = this.usePostcard ? POSTCARD_H : height;
    if (viewW > 0 && viewH > 0) {
      this.container.style.setProperty('--map-aspect', String(viewW / viewH));
    }

    const svg = el('svg', {
      viewBox: `0 0 ${viewW} ${viewH}`,
      class: this.usePostcard ? 'town-svg is-postcard' : 'town-svg',
      role: 'img',
      'aria-label': `Welcome to ${this.mapData.townName}! Illustrated municipal tourist map`,
    });

    this.buildDefs(svg);
    // Everything is clipped to the viewBox, so peaks and meadows never spill into the letterbox
    // when the map pane is wider or taller than the map.
    add(add(this.defs, 'clipPath', { id: 'ab-viewbox' }), 'rect', { x: 0, y: 0, width: viewW, height: viewH });
    const map = add(svg, 'g', { class: 'ab-map', 'clip-path': 'url(#ab-viewbox)' });

    const renderProceduralScene = (target, includeOffices) => {
      this.buildBackdrop(target);
      if (this.creekSamples.length) this.buildCreek(target, this.mapData.creek);
      this.buildRoads(target);
      this.buildSewerMain(target);
      this.buildRoadLabels(target);

      // Street props are collected first so the countryside planting keeps clear of them.
      const props = this.collectStreetProps();
      this.buildOutskirts(target);

      // Parcels row by row, north to south, with each street's props drawn between the rows so nearer
      // things overlap farther ones (3/4 storybook depth).
      const rows = [...new Set(this.parcels.map((p) => p.y))].sort((a, b) => a - b);
      for (const rowY of rows) {
        this.flushProps(target, props, rowY);
        const row = this.parcels.filter((p) => p.y === rowY).sort((a, b) => a.x - b.x);
        for (const p of row) {
          if (!includeOffices && p.kind === 'office') continue;
          this.buildParcel(target, p);
        }
      }
      this.flushProps(target, props, Infinity);

      // Cheerful Tourism Council ribbon on top (y 8..62, clear of County Line Rd), then the map frame.
      this.buildBanner(target, width);
      this.buildFrame(target);
    };

    if (this.usePostcard) {
      // Subtle procedural backdrop beneath the vintage postcard image (no duplicate clickable offices).
      const fallbackLayer = add(map, 'g', {
        class: 'ab-procedural-fallback',
        transform: `scale(${r2(POSTCARD_W / width)} ${r2(POSTCARD_H / height)})`,
        'pointer-events': 'none',
      });
      renderProceduralScene(fallbackLayer, false);

      const postcard = add(map, 'image', {
        class: 'ab-postcard-image',
        href: POSTCARD_IMAGE,
        x: 0,
        y: 0,
        width: POSTCARD_W,
        height: POSTCARD_H,
        preserveAspectRatio: 'xMidYMid slice',
        'pointer-events': 'none',
      });
      postcard.addEventListener('error', () => {
        if (!this.usePostcard) return;
        this.usePostcard = false;
        this.build();
        if (this.lastState && this.lastEngine) {
          this.render(this.lastState, this.lastEngine);
        }
      });

      const officesLayer = add(map, 'g', { class: 'ab-postcard-offices' });
      const officeParcels = this.parcels
        .filter((p) => p.kind === 'office' && p.officeId)
        .sort((a, b) => (a.y - b.y) || (a.x - b.x));
      for (const p of officeParcels) {
        this.buildPostcardOfficeOverlay(officesLayer, p);
      }
    } else {
      renderProceduralScene(map, true);
    }

    // Replace only the SVG so siblings like TownClockView (#town-clock) stay mounted inside container.
    const prev = this.container.querySelector('svg.town-svg');
    if (prev) prev.replaceWith(svg);
    else this.container.prepend(svg);
    this.applyFits();
  }

  // Fits every queued label that can be measured now; anything not laid out yet is retried next render.
  applyFits() {
    this.fitQueue = this.fitQueue.filter(([node, max]) => !fitText(node, max));
  }

  // ---------- Lookups ----------

  roadById(id) {
    return this.roads.find((r) => r.id === id) || null;
  }

  // Horizontal road whose bottom kerb is closest above (and adjacent to) a parcel.
  roadAbove(p) {
    let best = null;
    for (const r of this.roads) {
      if (r.orientation !== 'h' || r.y + r.h > p.y + 1) continue;
      if (r.x > p.x + p.w || r.x + r.w < p.x) continue;
      if (!best || r.y > best.y) best = r;
    }
    return best;
  }

  // Horizontal road whose top kerb is closest below a parcel.
  roadBelow(p) {
    let best = null;
    for (const r of this.roads) {
      if (r.orientation !== 'h' || r.y < p.y + p.h - 1) continue;
      if (r.x > p.x + p.w || r.x + r.w < p.x) continue;
      if (!best || r.y < best.y) best = r;
    }
    return best;
  }

  crossing(hId, vId) {
    const h = this.roadById(hId);
    const v = this.roadById(vId);
    if (!h || !v) return null;
    return { x: v.x + v.w / 2, y: h.y + h.h / 2, h, v };
  }

  creekY(x) {
    return this.creekSamples.length ? yAt(this.creekSamples, x) : this.H + 100;
  }

  // Is there room for a decoration occupying [x-hw, x+hw] x [y-h, y+2] (y is where it stands)?
  isFree(x, y, hw = 8, h = 24) {
    const top = y - h;
    if (x - hw < 9 || x + hw > this.W - 9 || y > this.H - 3 || top < 66) return false;
    for (const p of this.parcels) {
      if (x + hw > p.x - 5 && x - hw < p.x + p.w + 5 && y + 2 > p.y - 8 && top < p.y + p.h + 5) return false;
    }
    for (const r of this.roads) {
      if (x + hw > r.x - 4 && x - hw < r.x + r.w + 4 && y + 2 > r.y - 4 && top < r.y + r.h + 4) return false;
    }
    if (this.creekSamples.length) {
      const cy = this.creekY(x);
      if (y > cy - 25 && y < cy + 25) return false;
      if (y <= cy - 25 && y + 2 > cy - 26) return false;
    }
    for (const k of this.keepOut) {
      if (x + hw > k.x0 && x - hw < k.x1 && y + 2 > k.y0 && top < k.y1) return false;
    }
    return true;
  }

  // ---------- Shared defs ----------

  buildDefs(svg) {
    const defs = add(svg, 'defs');
    this.defs = defs;
    const lin = (id, stops, attrs = {}) => {
      const gr = add(defs, 'linearGradient', { id, x1: '0%', y1: '0%', x2: '0%', y2: '100%', ...attrs });
      for (const [offset, color, op] of stops) add(gr, 'stop', { offset, 'stop-color': color, 'stop-opacity': op ?? 1 });
    };
    const rad = (id, stops, attrs = {}) => {
      const gr = add(defs, 'radialGradient', { id, ...attrs });
      for (const [offset, color, op] of stops) add(gr, 'stop', { offset, 'stop-color': color, 'stop-opacity': op ?? 1 });
    };
    lin('ab-sky', [['0%', '#93d1ee'], ['58%', '#cdeaf3'], ['100%', '#e4f3d2']]);
    lin('ab-meadow', [['0%', '#c3e48e'], ['48%', '#b1da7c'], ['100%', '#a2d16e']]);
    const ys = this.creekSamples.map(([, y]) => y);
    const cMin = ys.length ? Math.min(...ys) : this.H - 60;
    const cMax = ys.length ? Math.max(...ys) : this.H - 20;
    lin('ab-water', [['0%', '#a8eaf5'], ['40%', '#4fc2df'], ['100%', '#1a8cb6']], {
      gradientUnits: 'userSpaceOnUse', x1: 0, y1: cMin - 15, x2: 0, y2: cMax + 15,
    });
    rad('ab-pond', [['0%', '#9be5f2'], ['55%', '#45b8d9'], ['100%', '#1b88b2']], { cx: '40%', cy: '38%', r: '64%' });
    lin('ab-ribbon', [['0%', '#ef4444'], ['100%', '#b91c1c']]);
    lin('ab-silo', [['0%', '#f8fafc'], ['36%', '#dde3ea'], ['100%', '#8a98aa']], { x2: '100%', y2: '0%' });
    lin('ab-glass', [['0%', '#eef9fd'], ['100%', '#b3d9ec']]);
    rad('alder-dust', [['0%', '#f1f5f9', 0.94], ['60%', '#d5dce4', 0.78], ['100%', '#a7b3c1', 0.16]], { cx: '45%', cy: '42%', r: '56%' });

    const shadow = add(defs, 'filter', { id: 'ab-shadow', x: '-12%', y: '-14%', width: '132%', height: '136%' });
    add(shadow, 'feDropShadow', { dx: 3, dy: 3.6, stdDeviation: 1.7, 'flood-color': '#203a1c', 'flood-opacity': 0.3 });
    const soft = add(defs, 'filter', { id: 'ab-soft', x: '-10%', y: '-25%', width: '120%', height: '160%' });
    add(soft, 'feDropShadow', { dx: 0, dy: 3, stdDeviation: 2.2, 'flood-color': '#1e3a1e', 'flood-opacity': 0.26 });
  }

  // ---------- Countryside backdrop: sky, Rocky Mountain skyline, foothills, terraced meadows ----------

  buildBackdrop(svg) {
    const { W, H } = this;
    const g = add(svg, 'g', { class: 'ab-backdrop', 'pointer-events': 'none' });
    add(g, 'rect', { x: 0, y: 0, width: W, height: H, fill: 'url(#ab-meadow)' });
    add(g, 'rect', { x: 0, y: 0, width: W, height: 74, fill: 'url(#ab-sky)' });

    // Morning sun rising between the western peaks (echoes the intro sunrise)
    this.drawSun(g, 63, 22);
    drawCloud(g, 118, 9, 0.62);
    drawCloud(g, W - 107, 9, 0.62);

    const far = { light: '#bfcbe2', dark: '#9eabcb', ink: '#7d8bab' };
    const near = { light: '#a6b6d5', dark: '#7a8db3', ink: '#56688e' };
    for (let i = 0, x = -24; x < W + 60; i++, x += 88) {
      drawPeak(g, x + (i % 2) * 16, 25 + (i % 3) * 5, 62, 70, far);
    }
    drawPeak(g, -8, 21, 34, 71, near);
    drawPeak(g, 86, 15, 44, 71, near);
    drawPeak(g, 28, 3, 54, 71, near);
    drawPeak(g, W + 8, 21, 34, 71, near);
    drawPeak(g, W - 86, 16, 44, 71, near);
    drawPeak(g, W - 28, 4, 54, 71, near);
    drawCloud(g, 40, 50, 0.52);
    drawCloud(g, W - 44, 48, 0.52);

    // Forested foothills between the ribbon and County Line Rd
    const hills = (baseY, seed, minH, maxH, fill, ink) => {
      const rnd = seeded(seed);
      const list = [];
      for (let x = -30, up = true; x < W + 50; x += 20 + rnd() * 18, up = !up) {
        list.push([x, baseY - (up ? minH + rnd() * (maxH - minH) : minH * 0.35)]);
      }
      const d = `${splinePath(list)} L ${W + 60} ${baseY + 24} L -40 ${baseY + 24} Z`;
      add(g, 'path', { d, fill, stroke: ink, 'stroke-width': 1.1, 'stroke-linejoin': 'round' });
    };
    hills(63, 7, 7, 14, '#6dab5c', '#4c8a45');
    hills(71, 9, 4, 9, '#8bc46a', '#5e9c4c');
    const prnd = seeded(13);
    for (let x = 6; x < W - 4; x += 15 + prnd() * 10) {
      drawMiniPine(g, x, 70 - prnd() * 2.5, 0.85 + prnd() * 0.35, prnd() > 0.5 ? '#3f8a4f' : '#356f4a');
    }

    // Terraced meadow contours (lime / sage / sunlit chartreuse): each tier casts a shaded lower edge
    // and carries a sunlit rim, like a hand-painted relief map.
    const pal = ['#a9d477', '#bde38a', '#cfeb9d', '#ddf2b0'];
    const terrace = (cx, cy, rx, ry, seed, tiers) => {
      const rnd = seeded(seed);
      for (let i = 0; i < tiers; i++) {
        const k = 1 - i * 0.24;
        const d = blobPath(cx, cy - i * ry * 0.12, rx * k, ry * k, rnd, 12, 0.1);
        add(g, 'path', { d, fill: '#5e9a43', opacity: 0.62, transform: 'translate(3 7)' });
        add(g, 'path', { d, fill: pal[i % pal.length], stroke: '#f1fbd8', 'stroke-width': 1.6, 'stroke-opacity': 0.9 });
        add(g, 'path', { d: blobPath(cx - rx * k * 0.08, cy - i * ry * 0.12 - ry * k * 0.1, rx * k * 0.86, ry * k * 0.8, seeded(seed * 7 + i), 12, 0.08), fill: 'none', stroke: '#93c766', 'stroke-width': 0.9, 'stroke-dasharray': '7 5', opacity: 0.7 });
      }
    };
    terrace(W / 2, H * 0.5, W * 0.5, H * 0.43, 11, 2);
    terrace(-8, 190, 56, 92, 21, 3);
    terrace(-8, 372, 56, 78, 23, 3);
    terrace(W + 8, 196, 58, 96, 31, 3);
    terrace(W + 8, 380, 58, 80, 33, 3);
    terrace(112, 512, 108, 50, 41, 3);
    terrace(W - 26, 512, 46, 40, 51, 2);
    terrace(W * 0.3, H + 22, W * 0.28, 44, 61, 2);
    terrace(W * 0.78, H + 24, W * 0.3, 46, 71, 2);
  }

  drawSun(parent, x, y) {
    const s = add(parent, 'g', { transform: `translate(${x} ${y})` });
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6;
      add(s, 'line', {
        x1: Math.cos(a) * 14.5, y1: Math.sin(a) * 14.5, x2: Math.cos(a) * 20.5, y2: Math.sin(a) * 20.5,
        stroke: '#f59e0b', 'stroke-width': 2.4, 'stroke-linecap': 'round',
      });
    }
    add(s, 'circle', { r: 12.5, fill: '#fde047', stroke: '#d97706', 'stroke-width': 1.8 });
    add(s, 'circle', { cx: -3.4, cy: -3.6, r: 4.6, fill: '#fef9c3', opacity: 0.65 });
    add(s, 'circle', { cx: -4, cy: -1.8, r: 1.5, fill: '#78350f' });
    add(s, 'circle', { cx: 4, cy: -1.8, r: 1.5, fill: '#78350f' });
    add(s, 'circle', { cx: -7, cy: 2.2, r: 1.7, fill: '#fb923c', opacity: 0.5 });
    add(s, 'circle', { cx: 7, cy: 2.2, r: 1.7, fill: '#fb923c', opacity: 0.5 });
    add(s, 'path', { d: 'M -4.4 2.4 Q 0 6.6 4.4 2.4', fill: 'none', stroke: '#78350f', 'stroke-width': 1.6, 'stroke-linecap': 'round' });
  }

  // ---------- Alder Creek: pebbled banks, turquoise water, pond bend, stepping stones, footbridges ----------

  buildCreek(svg, creek) {
    const { W } = this;
    const S = this.creekSamples;
    const d = smoothPath(creek.points);
    const g = add(svg, 'g', { class: 'alder-creek', 'pointer-events': 'none' });
    const rand = seeded(580);

    // Scenic pond bulge on the southeast bend (same spot as the Act 3 pond, ~84% of the way east)
    const pondX = W * 0.84;
    const pondY = this.creekY(pondX) + 2;
    const pondRx = 62;
    const pondRy = 24;
    const pondD = blobPath(pondX, pondY, pondRx, pondRy, seeded(84), 12, 0.07);
    this.pond = { x: pondX, y: pondY, rx: pondRx, ry: pondRy };

    const line = (attrs) => add(g, 'path', { d, fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', ...attrs });
    const pond = (attrs) => add(g, 'path', { d: pondD, 'stroke-linejoin': 'round', ...attrs });

    // Sandy banks with a soft darker lip where they meet the meadow
    line({ stroke: '#c9b583', 'stroke-width': 54 });
    pond({ fill: '#c9b583', stroke: '#c9b583', 'stroke-width': 26 });
    line({ stroke: '#eaddad', 'stroke-width': 50 });
    pond({ fill: '#eaddad', stroke: '#eaddad', 'stroke-width': 24 });

    // Pebbles scattered along both banks
    const pebbleCols = ['#b8a77c', '#9c8f70', '#d9ccaa', '#a8a29e', '#c7bfb2'];
    for (let i = 2; i < S.length - 2; i += 3) {
      const [x, y] = S[i];
      if (Math.abs(x - pondX) < pondRx + 14) continue;
      const [x2, y2] = S[i + 1];
      const len = Math.hypot(x2 - x, y2 - y) || 1;
      const nx = -(y2 - y) / len;
      const ny = (x2 - x) / len;
      for (const side of [-1, 1]) {
        if (rand() < 0.3) continue;
        const off = 17 + rand() * 7.5;
        add(g, 'ellipse', {
          cx: x + nx * off * side + (rand() - 0.5) * 4, cy: y + ny * off * side,
          rx: 1.1 + rand() * 1.6, ry: 0.8 + rand() * 0.9,
          fill: pebbleCols[Math.floor(rand() * pebbleCols.length)], stroke: '#8a7b5e', 'stroke-width': 0.35,
        });
      }
    }
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2 + rand() * 0.2;
      const k = 1.13 + rand() * 0.12;
      add(g, 'ellipse', {
        cx: pondX + Math.cos(a) * pondRx * k, cy: pondY + Math.sin(a) * pondRy * (k + 0.12),
        rx: 1.3 + rand() * 1.5, ry: 0.9 + rand() * 0.8,
        fill: pebbleCols[Math.floor(rand() * pebbleCols.length)], stroke: '#8a7b5e', 'stroke-width': 0.35,
      });
    }

    // Wet sand, then layered turquoise-to-sky water
    line({ stroke: '#d5c08a', 'stroke-width': 39 });
    pond({ fill: '#d5c08a', stroke: '#d5c08a', 'stroke-width': 12 });
    line({ stroke: '#1c7ea5', 'stroke-width': 33 });
    pond({ fill: '#1c7ea5', stroke: '#1c7ea5', 'stroke-width': 4 });
    line({ stroke: 'url(#ab-water)', 'stroke-width': 30 });
    pond({ fill: 'url(#ab-pond)' });
    line({ stroke: '#c9f4fb', 'stroke-width': 8, opacity: 0.32 });
    add(g, 'path', { d: blobPath(pondX - 8, pondY - 5, pondRx * 0.62, pondRy * 0.5, seeded(85), 10, 0.08), fill: '#bff0f9', opacity: 0.32 });

    // White water ripples
    line({ stroke: '#e6f9ff', 'stroke-width': 1.6, 'stroke-dasharray': '9 21', transform: 'translate(0 -5.5)', opacity: 0.85 });
    line({ stroke: '#ffffff', 'stroke-width': 1.2, 'stroke-dasharray': '5 27', 'stroke-dashoffset': 13, transform: 'translate(0 5.5)', opacity: 0.7 });
    for (let i = 8; i < S.length; i += 17) {
      const [x, y] = S[i];
      if (Math.abs(x - pondX) < pondRx + 6) continue;
      add(g, 'path', {
        d: D`M ${x - 4} ${y + 1} Q ${x - 2} ${y - 1.4} ${x} ${y + 0.6} Q ${x + 2} ${y - 1.4} ${x + 4} ${y + 1}`,
        fill: 'none', stroke: '#ffffff', 'stroke-width': 0.9, opacity: 0.75,
      });
    }
    for (const [dx, dy, rx] of [[-30, 8, 7], [8, 10, 9], [-46, -4, 5]]) {
      add(g, 'ellipse', { cx: pondX + dx, cy: pondY + dy, rx, ry: rx * 0.34, fill: 'none', stroke: '#ffffff', 'stroke-width': 0.8, opacity: 0.6 });
    }

    // Lily pads with a few pink blossoms
    const pads = [[20, -9, 5.4, 0.4], [33, 1, 4.6, 2.2], [13, 8, 4.2, 4], [-9, -11, 4, 5.4], [42, -8, 3.6, 1.2], [-22, 7, 4.4, 3], [2, -2, 3.2, 0.9]];
    for (const [dx, dy, r, rot] of pads) {
      const cx = pondX + dx;
      const cy = pondY + dy;
      const ry = r * 0.6;
      add(g, 'path', {
        d: D`M ${cx} ${cy} L ${cx + r * Math.cos(rot)} ${cy + ry * Math.sin(rot)} A ${r} ${ry} 0 1 1 ${cx + r * Math.cos(rot + 0.65)} ${cy + ry * Math.sin(rot + 0.65)} Z`,
        fill: '#4caf50', stroke: '#2e7d32', 'stroke-width': 0.7, 'stroke-linejoin': 'round',
      });
      add(g, 'line', { x1: cx, y1: cy, x2: cx - r * 0.7 * Math.cos(rot + 0.3), y2: cy - ry * 0.7 * Math.sin(rot + 0.3), stroke: '#8fd18f', 'stroke-width': 0.6 });
    }
    for (const [dx, dy] of [[21, -10], [-21, 6], [34, 0]]) {
      add(g, 'circle', { cx: pondX + dx, cy: pondY + dy - 1.2, r: 2, fill: '#f9a8d4', stroke: '#db2777', 'stroke-width': 0.5 });
      add(g, 'circle', { cx: pondX + dx, cy: pondY + dy - 1.4, r: 0.8, fill: '#fef9c3' });
    }

    // Stepping stones across the creek just west of the pond
    const sx = pondX - pondRx - 20;
    const sy = this.creekY(sx);
    [[-16, 0], [-8, 3], [0, -1], [8, 3], [16, 0]].forEach(([dy, dx], i) => {
      const cx = sx + dx;
      const cy = sy + dy;
      add(g, 'ellipse', { cx: cx + 1, cy: cy + 1.2, rx: 5, ry: 2.6, fill: '#0b4f6c', opacity: 0.25 });
      add(g, 'ellipse', { cx, cy, rx: 4.8, ry: 2.7, fill: '#cfd6dd', stroke: '#6b7785', 'stroke-width': 0.8 });
      add(g, 'ellipse', { cx: cx - 1, cy: cy - 0.8, rx: 2.4, ry: 1, fill: '#f1f4f7' });
      if (i % 2 === 0) add(g, 'path', { d: D`M ${cx - 6.5} ${cy + 1.6} Q ${cx} ${cy + 4.4} ${cx + 6.5} ${cy + 1.6}`, fill: 'none', stroke: '#ffffff', 'stroke-width': 0.7, opacity: 0.7 });
    });
    this.keepOut.push({ x0: sx - 10, x1: sx + 10, y0: sy - 30, y1: sy + 30 });

    // Reeds and cattails along both banks
    const reeds = (x, y, n = 4) => {
      for (let i = 0; i < n; i++) {
        const rx = x + (i - (n - 1) / 2) * 2.6 + (rand() - 0.5);
        const h = 7 + rand() * 5;
        const tipX = rx + (rand() - 0.5) * 2.4;
        add(g, 'path', { d: D`M ${rx} ${y} Q ${rx + (rand() - 0.5) * 3} ${y - h * 0.6} ${tipX} ${y - h}`, fill: 'none', stroke: '#4d7c2f', 'stroke-width': 1, 'stroke-linecap': 'round' });
        if (i % 2 === 0) add(g, 'rect', { x: tipX - 1, y: y - h + 0.5, width: 2, height: 4, rx: 1, fill: '#8b5a2b' });
      }
    };

    // Footbridges continue the streets just west and east of town centre; culverts take the rest
    const bridges = this.bridgeSpots();
    for (const bx of bridges) {
      this.drawFootbridge(g, bx, this.creekY(bx));
      this.keepOut.push({ x0: bx - 16, x1: bx + 16, y0: this.creekY(bx) - 40, y1: this.H });
    }
    const clear = [...bridges.map((x) => [x, 24]), [sx, 16], [pondX, pondRx + 16]];
    for (const r of this.roads) {
      if (r.orientation !== 'v') continue;
      const cx = r.x + r.w / 2;
      const end = r.y + r.h;
      if (bridges.some((bx) => Math.abs(bx - cx) < 2)) continue;
      if (Math.abs(this.creekY(cx) - end) < 42) {
        this.drawCulvert(g, cx, end);
        clear.push([cx, 18]);
      }
    }
    const isClear = (x) => clear.every(([cx, w]) => Math.abs(x - cx) > w);
    for (let x = 34; x < W - 20; x += 58 + rand() * 30) {
      if (isClear(x)) reeds(x, this.creekY(x) - 19, 3 + Math.floor(rand() * 3));
    }
    for (let x = 70; x < W - 20; x += 84 + rand() * 40) {
      if (isClear(x)) reeds(x, this.creekY(x) + 25, 3 + Math.floor(rand() * 2));
    }
    reeds(pondX + pondRx - 4, pondY - pondRy + 4, 5);
    reeds(pondX - pondRx + 12, pondY + pondRy + 2, 4);

    // Creek name following the water
    add(this.defs, 'path', { id: 'ab-creek-line', d });
    const label = add(g, 'text', {
      fill: '#ffffff', 'font-size': 13.5, 'font-weight': 700, 'font-style': 'italic', 'font-family': FONT_STORY,
      stroke: '#0b6b94', 'stroke-width': 3, 'paint-order': 'stroke', 'stroke-linejoin': 'round',
      'letter-spacing': '0.05em', 'dominant-baseline': 'central',
    });
    add(label, 'textPath', { href: '#ab-creek-line', startOffset: '28%' }, creek.name);
  }

  bridgeSpots() {
    const mid = this.W / 2;
    const xs = this.roads.filter((r) => r.orientation === 'v').map((r) => r.x + r.w / 2);
    const west = xs.filter((x) => x < mid).sort((a, b) => b - a)[0];
    const east = xs.filter((x) => x > mid).sort((a, b) => a - b)[0];
    return [west ?? this.W * 0.38, east ?? this.W * 0.64];
  }

  // Cute arched wooden footbridge crossing the creek north-south.
  drawFootbridge(g, bx, by) {
    const top = by - 28;
    const bot = by + 28;
    const half = 7;
    const hump = (y) => 1 - ((y - by) / 28) ** 2;
    const edge = (y, side) => bx + side * (half + 1.7 * hump(y));
    for (const ay of [top - 2, bot - 3]) {
      add(g, 'rect', { x: bx - 11.5, y: ay, width: 23, height: 5.4, rx: 2, fill: '#d8d1c4', stroke: '#8a8173', 'stroke-width': 0.8 });
    }
    add(g, 'path', { d: D`M ${bx - half + 5} ${top + 9} L ${bx + half + 7} ${top + 9} L ${bx + half + 7} ${bot - 6} L ${bx - half + 5} ${bot - 6} Z`, fill: '#0b4f6c', opacity: 0.28 });
    const L = [];
    const R = [];
    for (let y = top; y <= bot + 0.01; y += 4) {
      L.push([edge(y, -1), y]);
      R.push([edge(y, 1), y]);
    }
    add(g, 'polygon', { points: pts([...L, ...R.reverse()]), fill: '#c68b4f', stroke: '#6b4423', 'stroke-width': 1, 'stroke-linejoin': 'round' });
    for (let y = top + 3; y < bot - 1; y += 3.4) {
      add(g, 'line', { x1: edge(y, -1) + 0.7, y1: y, x2: edge(y, 1) - 0.7, y2: y, stroke: '#94612f', 'stroke-width': 0.7 });
    }
    add(g, 'ellipse', { cx: bx - 1, cy: by - 3, rx: 5, ry: 10, fill: '#efc690', opacity: 0.45 });
    for (const side of [-1, 1]) {
      const posts = [top + 1.5, top + 14, by, bot - 14, bot - 1.5];
      const rail = posts.map((y) => [edge(y, side) + side * 0.6, y - 5.5 - 2.4 * hump(y)]);
      for (let i = 0; i < posts.length; i++) {
        add(g, 'line', { x1: rail[i][0], y1: rail[i][1], x2: edge(posts[i], side), y2: posts[i], stroke: '#5e3d1d', 'stroke-width': 2.3, 'stroke-linecap': 'round' });
        add(g, 'line', { x1: rail[i][0], y1: rail[i][1], x2: edge(posts[i], side), y2: posts[i], stroke: '#b97a3f', 'stroke-width': 1.1, 'stroke-linecap': 'round' });
      }
      add(g, 'polyline', { points: pts(rail), fill: 'none', stroke: '#5e3d1d', 'stroke-width': 2.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
      add(g, 'polyline', { points: pts(rail), fill: 'none', stroke: '#dba468', 'stroke-width': 1.2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
      for (const i of [0, posts.length - 1]) {
        add(g, 'circle', { cx: rail[i][0], cy: rail[i][1] - 1, r: 1.6, fill: '#fde68a', stroke: '#92400e', 'stroke-width': 0.5 });
      }
    }
  }

  // Concrete storm culvert where a street dead-ends at the creek (Act 3's Storm Culvert #12).
  drawCulvert(g, x, roadEnd) {
    const y = roadEnd + 3;
    add(g, 'rect', { x: x - 12, y: y - 2, width: 24, height: 7.5, rx: 1.5, fill: '#c2bcb0', stroke: '#6b665c', 'stroke-width': 0.9 });
    add(g, 'line', { x1: x - 11, y1: y + 0.4, x2: x + 11, y2: y + 0.4, stroke: '#e2ddd3', 'stroke-width': 0.9 });
    add(g, 'path', { d: D`M ${x - 6} ${y + 5.5} A 6 5 0 0 1 ${x + 6} ${y + 5.5} Z`, fill: '#2d3436' });
    add(g, 'path', { d: D`M ${x} ${y + 5.5} Q ${x + 1.4} ${y + 10} ${x - 0.6} ${y + 15}`, fill: 'none', stroke: '#c4f1fa', 'stroke-width': 2, opacity: 0.85 });
  }

  // ---------- Roads: cream sidewalks, warm asphalt, golden centre dashes, zebra crosswalks ----------

  buildRoads(svg) {
    const g = add(svg, 'g', { class: 'alder-roads', 'pointer-events': 'none' });
    const roads = this.roads;
    for (const r of roads) add(g, 'rect', { x: r.x - 4.2, y: r.y - 4.2, width: r.w + 8.4, height: r.h + 8.4, rx: 5.5, fill: '#cdb98c' });
    for (const r of roads) add(g, 'rect', { x: r.x - 3.4, y: r.y - 3.4, width: r.w + 6.8, height: r.h + 6.8, rx: 4.6, fill: '#f2e7ca' });
    for (const r of roads) add(g, 'rect', { x: r.x, y: r.y, width: r.w, height: r.h, rx: 2, fill: '#737a84' });
    for (const r of roads) {
      if (r.orientation === 'h') add(g, 'rect', { x: r.x + 2, y: r.y + 0.8, width: r.w - 4, height: 1.6, fill: '#8c939c' });
      else add(g, 'rect', { x: r.x + 0.8, y: r.y + 2, width: 1.6, height: r.h - 4, fill: '#8c939c' });
    }
    for (const r of roads) {
      if (r.orientation === 'h') {
        const cy = r.y + r.h / 2;
        add(g, 'line', { x1: r.x + 8, y1: cy, x2: r.x + r.w - 8, y2: cy, stroke: '#ffd75e', 'stroke-width': 1.8, 'stroke-dasharray': '10 9', opacity: 0.9 });
      } else {
        const cx = r.x + r.w / 2;
        add(g, 'line', { x1: cx, y1: r.y + 8, x2: cx, y2: r.y + r.h - 8, stroke: '#ffd75e', 'stroke-width': 1.6, 'stroke-dasharray': '9 9', opacity: 0.85 });
      }
    }
    const hs = roads.filter((r) => r.orientation === 'h');
    const vs = roads.filter((r) => r.orientation === 'v');
    for (const h of hs) {
      for (const v of vs) {
        const ix = Math.max(h.x, v.x);
        const iy = Math.max(h.y, v.y);
        const iw = Math.min(h.x + h.w, v.x + v.w) - ix;
        const ih = Math.min(h.y + h.h, v.y + v.h) - iy;
        if (iw <= 0 || ih <= 0) continue;
        add(g, 'rect', { x: ix, y: iy, width: iw, height: ih, fill: '#737a84' });
        const zebraH = (x0) => {
          for (let y = h.y + 3; y < h.y + h.h - 3; y += 4.4) add(g, 'rect', { x: x0, y, width: 6, height: 2.2, fill: '#f8fafc', opacity: 0.88 });
        };
        const zebraV = (y0) => {
          for (let x = v.x + 3; x < v.x + v.w - 3; x += 4.4) add(g, 'rect', { x, y: y0, width: 2.2, height: 6, fill: '#f8fafc', opacity: 0.88 });
        };
        if (h.x < ix - 12) zebraH(ix - 8.5);
        if (h.x + h.w > ix + iw + 12) zebraH(ix + iw + 2.5);
        if (v.y < iy - 12) zebraV(iy - 8.5);
        if (v.y + v.h > iy + ih + 12) zebraV(iy + ih + 2.5);
      }
    }
  }

  buildRoadLabels(svg) {
    const g = add(svg, 'g', { class: 'alder-road-labels', 'pointer-events': 'none' });
    for (const r of this.roads) {
      if (r.orientation === 'h') {
        const labelX = r.x + r.w * 0.55;
        const cy = r.y + r.h / 2;
        const pillW = r.name.length * 7.6 + 20;
        add(g, 'rect', { x: labelX - pillW / 2, y: cy - 8.5, width: pillW, height: 17, rx: 8.5, fill: '#174c49', stroke: '#e2b657', 'stroke-width': 1.2 });
        add(g, 'text', {
          x: labelX, y: cy + 3.7, 'text-anchor': 'middle', fill: '#fff6d4',
          'font-size': 10.5, 'font-weight': 700, 'font-family': FONT_UI, 'letter-spacing': '0.06em',
        }, r.name);
      } else {
        const cx = r.x + r.w / 2;
        const labelY = r.y + 114;
        const pillH = r.name.length * 7.2 + 18;
        add(g, 'rect', { x: cx - 8.5, y: labelY - pillH / 2, width: 17, height: pillH, rx: 8, fill: '#174c49', stroke: '#e2b657', 'stroke-width': 1.1 });
        add(g, 'text', {
          x: cx, y: labelY + 3.5, fill: '#fff6d4', 'font-size': 9.5, 'font-weight': 700, 'font-family': FONT_UI,
          'text-anchor': 'middle', 'letter-spacing': '0.05em', transform: `rotate(-90 ${r2(cx)} ${r2(labelY)})`,
        }, r.name);
      }
    }
  }

  // Active municipal sewer main (the shop's unapproved stub is drawn later, on top of the shop).
  buildSewerMain(svg) {
    const sewer = this.mapData.sewerMain;
    if (!sewer?.points || sewer.points.length < 2) return;
    const g = add(svg, 'g', { class: 'alder-sewer', 'pointer-events': 'none' });
    const [[x1, y1], [x2, y2]] = sewer.points;
    add(g, 'line', { x1, y1, x2, y2, stroke: '#0c4a6e', 'stroke-width': 6.4, opacity: 0.3, 'stroke-linecap': 'round' });
    add(g, 'line', { x1, y1, x2, y2, stroke: '#0284c7', 'stroke-width': 4.5, 'stroke-dasharray': '10 5' });
    const len = Math.hypot(x2 - x1, y2 - y1) || 1;
    for (let dd = 45; dd < len; dd += 110) {
      const mx = x1 + ((x2 - x1) * dd) / len;
      const my = y1 + ((y2 - y1) * dd) / len;
      add(g, 'circle', { cx: mx, cy: my, r: 5, fill: '#7dd3fc', stroke: '#0c4a6e', 'stroke-width': 1.4 });
      add(g, 'path', { d: D`M ${mx - 3} ${my} L ${mx + 3} ${my} M ${mx} ${my - 3} L ${mx} ${my + 3}`, stroke: '#0c4a6e', 'stroke-width': 0.8 });
    }
  }

  // ---------- Countryside: storybook groves, split-rail fences, boulders, wildflowers, compass rose ----------

  buildOutskirts(svg) {
    const { W } = this;
    const g = add(svg, 'g', { class: 'alder-outskirts', 'pointer-events': 'none' });
    const rand = seeded(1979);
    const items = [];
    const trees = [];

    // Vintage compass rose in the southwest meadow, below the last avenue
    const lowest = this.roads.filter((r) => r.orientation === 'h').sort((a, b) => b.y - a.y)[0];
    const roseY = lowest ? (lowest.y + lowest.h + this.creekY(46) - 24) / 2 + 2 : this.H - 110;
    const rose = { x: 46, y: roseY, r: 16 };
    this.keepOut.push({ x0: rose.x - rose.r - 5, x1: rose.x + rose.r + 5, y0: rose.y - rose.r - 16, y1: rose.y + rose.r + 4 });

    // Split-rail fences: pasture corners under the peaks and worm fences along the town limits
    drawRailFence(g, 12, 78, 67);
    drawRailFence(g, W - 78, W - 12, 67);
    const hs = this.roads.filter((r) => r.orientation === 'h').sort((a, b) => a.y - b.y);
    for (let i = 0; i < hs.length - 1; i++) {
      const y1 = hs[i].y + hs[i].h + 14;
      const y2 = hs[i + 1].y - 12;
      if (y2 - y1 < 30) continue;
      drawZigFence(g, 13, y1, y2);
      drawZigFence(g, W - 13, y1, y2);
    }

    const kinds = ['pine', 'aspen', 'pine', 'oak', 'golden', 'pine', 'aspen', 'oak'];
    let kindIx = 0;
    const tryTree = (x, y, s, kind = kinds[kindIx++ % kinds.length]) => {
      const hw = (kind === 'pine' ? 10.5 : kind === 'oak' ? 12.5 : 8.5) * s;
      const h = (kind === 'pine' ? 31 : kind === 'oak' ? 28 : 33) * s;
      if (!this.isFree(x, y, hw * 0.8, h)) return false;
      for (const t of trees) {
        if (Math.abs(t.x - x) < (t.hw + hw) * 0.6 && Math.abs(t.y - y) < 9) return false;
      }
      trees.push({ x, y, hw });
      const tone = Math.floor(rand() * 3);
      items.push({ y, draw: () => (kind === 'pine' ? drawPine(g, x, y, s, tone) : drawLeafTree(g, x, y, s, kind)) });
      return true;
    };

    // Dense mixed groves along the west and east town limits
    for (let y = 126; y < this.H; y += 12 + rand() * 6) {
      tryTree(22 + rand() * 17, y, 0.78 + rand() * 0.26);
      tryTree(W - 22 - rand() * 17, y, 0.78 + rand() * 0.26);
    }
    // Alder grove filling the meadow between the last avenue and the creek (left of Mill Rd)
    const mill = this.roads.filter((r) => r.orientation === 'v').sort((a, b) => a.x - b.x)[0];
    const groveRight = mill ? mill.x - 10 : 196;
    if (lowest) {
      for (let y = lowest.y + lowest.h + 36; y < this.H; y += 12.5) {
        for (let x = 74 + rand() * 6; x < groveRight; x += 15 + rand() * 5) tryTree(x, y + rand() * 3, 0.72 + rand() * 0.3);
      }
    }
    // Slim aspens and shrubs in the narrow gaps between lots and streets
    for (const v of this.roads.filter((r) => r.orientation === 'v')) {
      for (const side of [-1, 1]) {
        const x = side < 0 ? v.x - 9.5 : v.x + v.w + 9.5;
        for (let y = v.y + 28; y < v.y + v.h; y += 22 + rand() * 12) {
          if (this.isFree(x, y, 4.4, 9)) items.push({ y, draw: () => drawShrub(g, x, y, 3.6, rand() > 0.5 ? '#4f9a44' : '#5aa64a', rand() > 0.6 ? '#fde047' : null) });
        }
      }
    }

    // Boulders, wildflower clusters and grass tufts wherever the meadow is open
    for (let i = 0; i < 70; i++) {
      const x = 14 + rand() * (W - 28);
      const y = 96 + rand() * (this.H - 100);
      const s = 0.7 + rand() * 0.5;
      if (this.isFree(x, y, 8 * s, 9 * s) && i % 3 === 0) items.push({ y, draw: () => drawBoulder(g, x, y, s) });
    }
    for (let i = 0; i < 260; i++) {
      const x = 12 + rand() * (W - 24);
      const y = 96 + rand() * (this.H - 100);
      if (this.isFree(x, y, 6, 5)) items.push({ y, draw: () => drawFlowers(g, x, y, rand, 4 + Math.floor(rand() * 4), 7) });
    }
    for (let i = 0; i < 320; i++) {
      const x = 12 + rand() * (W - 24);
      const y = 96 + rand() * (this.H - 100);
      if (this.isFree(x, y, 3, 5)) items.push({ y, draw: () => drawTuft(g, x, y, rand() > 0.5 ? '#5d9c45' : '#78b356') });
    }

    items.push({ y: rose.y, draw: () => this.drawCompass(g, rose.x, rose.y, rose.r) });
    items.sort((a, b) => a.y - b.y);
    for (const it of items) it.draw();
  }

  drawCompass(parent, cx, cy, r) {
    const g = add(parent, 'g', { transform: `translate(${r2(cx)} ${r2(cy)})` });
    add(g, 'circle', { cx: 2, cy: 2.6, r: r + 2.5, fill: '#2d5a22', opacity: 0.2 });
    add(g, 'circle', { r: r + 2, fill: '#fdf6df', stroke: '#92400e', 'stroke-width': 1.5 });
    add(g, 'circle', { r: r - 2.5, fill: 'none', stroke: '#d6b77a', 'stroke-width': 0.9, 'stroke-dasharray': '1.6 2' });
    const point = (a, len, half, light, dark) => {
      const tip = [Math.cos(a) * len, Math.sin(a) * len];
      const l = [Math.cos(a - Math.PI / 2) * half, Math.sin(a - Math.PI / 2) * half];
      const rr = [Math.cos(a + Math.PI / 2) * half, Math.sin(a + Math.PI / 2) * half];
      add(g, 'polygon', { points: pts([[0, 0], l, tip]), fill: light, stroke: '#5b3a1a', 'stroke-width': 0.5, 'stroke-linejoin': 'round' });
      add(g, 'polygon', { points: pts([[0, 0], tip, rr]), fill: dark, stroke: '#5b3a1a', 'stroke-width': 0.5, 'stroke-linejoin': 'round' });
    };
    for (let i = 0; i < 4; i++) point(Math.PI / 4 + (i * Math.PI) / 2, r * 0.62, 2.4, '#fde68a', '#d4a72c');
    for (let i = 0; i < 4; i++) {
      const north = i === 3;
      point((i * Math.PI) / 2, r - 1, 3.6, north ? '#f87171' : '#cbd5e1', north ? '#b91c1c' : '#64748b');
    }
    add(g, 'circle', { r: 1.8, fill: '#fde68a', stroke: '#92400e', 'stroke-width': 0.7 });
    add(g, 'text', {
      x: 0, y: -r - 4.5, 'text-anchor': 'middle', fill: '#7f1d1d', 'font-size': 10.5, 'font-weight': 700,
      'font-family': FONT_STORY, stroke: '#fdf6df', 'stroke-width': 2.4, 'paint-order': 'stroke',
    }, 'N');
  }

  // ---------- Street props (drawn between parcel rows for depth; never clickable) ----------

  collectStreetProps() {
    const items = [];
    const push = (y, draw, box = null) => {
      items.push({ y, draw });
      if (box) this.keepOut.push(box);
    };
    const hRoads = this.roads.filter((r) => r.orientation === 'h');
    const main = this.roadById('main_st') || hRoads.slice().sort((a, b) => b.h - a.h)[0] || null;

    for (const p of this.parcels) {
      if (p.kind !== 'office') continue;
      const style = OFFICE_STYLES[p.officeId] || FALLBACK_STYLE;
      const geo = this.officeGeometry(p);
      const below = this.roadBelow(p);
      const kerb = below ? below.y - 3.4 : p.y + p.h + 12;
      push(geo.fBot + 1, (layer) => this.drawFrontGarden(layer, p, geo, style, kerb),
        { x0: p.x - 3, x1: p.x + p.w + 3, y0: p.y + p.h - 2, y1: kerb });
      if (style.clockMonument) {
        const mx = p.x + p.w + 9.5;
        const my = p.y + p.h + 6;
        push(my, (layer) => this.drawClockMonument(layer, mx, my, p.officeId), { x0: mx - 7.5, x1: mx + 7.5, y0: my - 28, y1: my + 2 });
      }
      if (style.car) {
        const road = this.roadAbove(p);
        if (road) {
          const cx = p.x + p.w / 2 + (style.carDx || 0);
          const ky = road.y + road.h - 1;
          push(ky, (layer) => drawSideCar(layer, cx, ky, style.car, 1));
        }
      }
    }

    // Timber welcome arch on Main St by Mill Rd (same spot as the Act 3 Welcome Arch)
    const arch = this.crossing(main?.id, 'mill_rd');
    if (arch) {
      const ax = arch.x - 40;
      const ay = arch.h.y + arch.h.h + 4;
      push(ay, (layer) => this.drawWelcomeArch(layer, ax, ay), { x0: ax - 33, x1: ax + 33, y0: ay - 52, y1: ay + 3 });
    }

    // Main St lamp posts on both kerbs, just east of every cross street
    if (main) {
      for (const v of this.roads.filter((r) => r.orientation === 'v')) {
        if (v.y > main.y || v.y + v.h < main.y + main.h) continue;
        const lx = v.x + v.w + 7.5;
        for (const ly of [main.y - 4, main.y + main.h + 7]) {
          push(ly, (layer) => this.drawLamp(layer, lx, ly), { x0: lx - 4.5, x1: lx + 4.5, y0: ly - 27, y1: ly + 2 });
        }
      }
    }

    // Polite road-work sawhorses and a parked works pickup (Act 3 intersection props)
    for (const [hId, vId] of [['main_st', 'third_st'], ['north_rd', 'second_st']]) {
      const c = this.crossing(hId, vId);
      if (!c) continue;
      const sy = c.h.y + c.h.h + 15;
      push(sy, (layer) => this.drawSawhorse(layer, c.x, sy));
    }
    const pk = this.crossing('cedar_ave', 'third_st');
    if (pk) {
      const px = pk.x + pk.v.w / 4;
      const py = pk.h.y - 22;
      push(py + 13, (layer) => drawTopPickup(layer, px, py, 0));
    }

    // The 22 ft stub nobody has approved, and the plant's dust drifting onto Lot 14B
    const shop = this.parcels.find((p) => p.kind === 'shop');
    const stub = this.mapData.sewerMain?.shopStub;
    if (stub?.from && stub?.to) {
      push(shop ? shop.y + shop.h + 0.5 : stub.from[1], (layer) => this.drawSewerStub(layer, stub));
    }
    const plant = this.parcels.find((p) => p.id === 'parcel_concrete');
    if (plant && shop) push(shop.y + shop.h + 1, (layer) => this.drawDustCloud(layer, plant, shop));

    return items;
  }

  flushProps(svg, props, limit) {
    const ready = props.filter((it) => it.y < limit).sort((a, b) => a.y - b.y);
    if (!ready.length) return;
    const layer = add(svg, 'g', { class: 'alder-street-props', 'pointer-events': 'none' });
    for (const it of ready) {
      it.draw(layer);
      props.splice(props.indexOf(it), 1);
    }
  }

  // Flagstone front walk, clipped boxwood hedges and a few blooms between an office and its kerb.
  drawFrontGarden(layer, p, geo, style, kerb) {
    const rand = seeded(p.x * 7 + p.y);
    const doorCx = geo.fR - 17;
    const top = geo.fBot + 2.6;
    if (kerb - top > 2) {
      add(layer, 'rect', { x: doorCx - 7, y: top, width: 14, height: kerb - top + 1, fill: '#eadfc6', stroke: '#b9a47a', 'stroke-width': 0.8 });
      for (let y = top + 4.5; y < kerb; y += 4.6) {
        add(layer, 'line', { x1: doorCx - 6.4, y1: y, x2: doorCx + 6.4, y2: y, stroke: '#c9b68c', 'stroke-width': 0.7 });
      }
    }
    const hedgeY = geo.fBot + 2.4;
    const hedge = (x1, x2) => {
      if (x2 - x1 < 8) return;
      add(layer, 'rect', { x: x1 + 1.4, y: hedgeY + 1.6, width: x2 - x1, height: 7, rx: 3.5, fill: '#2d5a22', opacity: 0.22 });
      add(layer, 'rect', { x: x1, y: hedgeY, width: x2 - x1, height: 7, rx: 3.5, fill: '#4c9443', stroke: '#2f6b2a', 'stroke-width': 0.9 });
      for (let x = x1 + 3.5; x < x2 - 2; x += 5) {
        add(layer, 'circle', { cx: x, cy: hedgeY + 2.2, r: 2, fill: '#6db35a' });
      }
      const n = Math.floor((x2 - x1) / 16);
      for (let i = 0; i < n; i++) {
        const fx = x1 + 6 + rand() * (x2 - x1 - 12);
        const col = BLOOMS[Math.floor(rand() * BLOOMS.length)];
        add(layer, 'circle', { cx: fx, cy: hedgeY + 2 + rand() * 3, r: 1.1, fill: col });
      }
    };
    hedge(geo.fx + 1, doorCx - 10);
    hedge(doorCx + 10, geo.fR + 8);
    if (style.extraShrubs) {
      drawShrub(layer, geo.fx + 3, hedgeY + 8, 5.4, '#4f9a44', '#fde047');
      drawShrub(layer, geo.fR + 8, hedgeY + 8, 5, '#5aa64a', '#f9a8d4');
    }
    if (kerb - hedgeY > 12) {
      for (let i = 0; i < 3; i++) {
        const fx = geo.fx + 10 + rand() * (geo.fw - 50);
        drawFlowers(layer, fx, hedgeY + 11 + rand() * 3, rand, 4, 6);
      }
    }
  }

  drawClockMonument(layer, x, y, officeId) {
    const g = add(layer, 'g', { class: 'alder-clock-monument' });
    add(g, 'ellipse', { cx: x + 2.5, cy: y + 0.6, rx: 8.5, ry: 2.2, fill: '#1f2937', opacity: 0.25 });
    add(g, 'rect', { x: x - 6, y: y - 7.5, width: 12, height: 7.8, rx: 1, fill: '#d6cfc2', stroke: '#6b6458', 'stroke-width': 0.9 });
    add(g, 'rect', { x: x - 7, y: y - 9.2, width: 14, height: 2.4, rx: 0.8, fill: '#ece6da', stroke: '#6b6458', 'stroke-width': 0.7 });
    add(g, 'rect', { x: x - 4, y: y - 5.6, width: 8, height: 3.4, rx: 0.6, fill: '#a16207', stroke: '#713f12', 'stroke-width': 0.5 });
    add(g, 'rect', { x: x - 1.5, y: y - 15.5, width: 3, height: 6.6, fill: '#a16207', stroke: '#713f12', 'stroke-width': 0.6 });
    const cy = y - 21;
    add(g, 'circle', { cx: x, cy, r: 6.8, fill: '#b7791f', stroke: '#713f12', 'stroke-width': 1 });
    add(g, 'circle', { cx: x, cy, r: 5.2, fill: '#fdf6df', stroke: '#8a5a14', 'stroke-width': 0.6 });
    for (let i = 0; i < 12; i += 3) {
      const a = (i * Math.PI) / 6;
      add(g, 'line', { x1: x + Math.sin(a) * 4, y1: cy - Math.cos(a) * 4, x2: x + Math.sin(a) * 4.9, y2: cy - Math.cos(a) * 4.9, stroke: '#3b2a1a', 'stroke-width': 0.7 });
    }
    const hour = add(g, 'line', { x1: x, y1: cy, x2: x, y2: cy - 2.7, stroke: '#3b2a1a', 'stroke-width': 1.1, 'stroke-linecap': 'round' });
    const minute = add(g, 'line', { x1: x, y1: cy, x2: x, y2: cy - 4.2, stroke: '#3b2a1a', 'stroke-width': 0.8, 'stroke-linecap': 'round' });
    add(g, 'circle', { cx: x, cy, r: 0.8, fill: '#3b2a1a' });
    add(g, 'circle', { cx: x, cy: cy - 8, r: 1.3, fill: '#d69e2e', stroke: '#713f12', 'stroke-width': 0.5 });
    this.monument = { officeId, hour, minute, cx: x, cy, set: false };
  }

  drawWelcomeArch(layer, x, y) {
    const g = add(layer, 'g', { class: 'alder-welcome-arch' });
    const post = '#306e62';
    const ink = '#1d4a41';
    for (const px of [x - 25, x + 25]) {
      add(g, 'ellipse', { cx: px + 3, cy: y + 0.8, rx: 6, ry: 1.8, fill: '#1f2937', opacity: 0.26 });
      add(g, 'rect', { x: px - 3.2, y: y - 41, width: 6.4, height: 41.4, rx: 1, fill: post, stroke: ink, 'stroke-width': 1 });
      add(g, 'line', { x1: px - 1, y1: y - 39, x2: px - 1, y2: y - 2, stroke: '#4e9484', 'stroke-width': 1.1 });
      add(g, 'rect', { x: px - 4.6, y: y - 44.6, width: 9.2, height: 4, rx: 1, fill: '#fff6de', stroke: ink, 'stroke-width': 0.9 });
      add(g, 'circle', { cx: px, cy: y - 46.4, r: 1.9, fill: '#f4c56c', stroke: ink, 'stroke-width': 0.6 });
      add(g, 'circle', { cx: px, cy: y - 14, r: 3, fill: '#4f9a44', stroke: '#2f6b2a', 'stroke-width': 0.6 });
      add(g, 'circle', { cx: px - 1, cy: y - 15, r: 1, fill: '#f9a8d4' });
      add(g, 'circle', { cx: px + 1.2, cy: y - 13.4, r: 0.9, fill: '#fde047' });
    }
    add(g, 'rect', { x: x - 29, y: y - 26, width: 58, height: 3, rx: 1, fill: post, stroke: ink, 'stroke-width': 0.8 });
    add(g, 'path', {
      d: D`M ${x - 31} ${y - 28} L ${x - 31} ${y - 39} Q ${x} ${y - 47.5} ${x + 31} ${y - 39} L ${x + 31} ${y - 28} Z`,
      fill: '#ac4639', stroke: '#f4c56c', 'stroke-width': 1.7, 'stroke-linejoin': 'round',
    });
    add(g, 'text', {
      x, y: y - 31.2, 'text-anchor': 'middle', fill: '#fff6de', 'font-size': 9, 'font-weight': 800,
      'font-family': FONT_TITLE, 'letter-spacing': '0.05em',
    }, String(this.mapData.townName || 'Alder Bend').toUpperCase());
    for (const dx of [-26, 26]) add(g, 'circle', { cx: x + dx, cy: y - 36, r: 1.2, fill: '#f4c56c' });
  }

  drawLamp(layer, x, y) {
    const g = add(layer, 'g', {});
    const iron = '#1f4d3a';
    add(g, 'ellipse', { cx: x + 2, cy: y + 0.5, rx: 3.6, ry: 1.2, fill: '#1f2937', opacity: 0.25 });
    add(g, 'circle', { cx: x, cy: y - 22.5, r: 5.6, fill: '#fef3c7', opacity: 0.42 });
    add(g, 'rect', { x: x - 2.2, y: y - 3, width: 4.4, height: 3.2, rx: 0.8, fill: iron });
    add(g, 'rect', { x: x - 0.9, y: y - 19, width: 1.8, height: 16.5, fill: iron });
    add(g, 'path', { d: D`M ${x - 2.6} ${y - 19} L ${x + 2.6} ${y - 19} L ${x + 3.2} ${y - 25} L ${x - 3.2} ${y - 25} Z`, fill: '#fde68a', stroke: iron, 'stroke-width': 0.9, 'stroke-linejoin': 'round' });
    add(g, 'path', { d: D`M ${x - 4} ${y - 25} L ${x} ${y - 28.4} L ${x + 4} ${y - 25} Z`, fill: iron });
  }

  drawSawhorse(layer, x, y) {
    const g = add(layer, 'g', {});
    add(g, 'ellipse', { cx: x + 2, cy: y + 0.5, rx: 10, ry: 1.6, fill: '#1f2937', opacity: 0.22 });
    for (const lx of [-7, 7]) {
      add(g, 'path', { d: D`M ${x + lx - 2.2} ${y} L ${x + lx} ${y - 8.4} L ${x + lx + 2.2} ${y}`, fill: 'none', stroke: '#7c5a36', 'stroke-width': 1.3, 'stroke-linejoin': 'round' });
    }
    add(g, 'rect', { x: x - 10.5, y: y - 11, width: 21, height: 4, rx: 0.8, fill: '#ffffff', stroke: '#9a3412', 'stroke-width': 0.8 });
    for (let i = 0; i < 4; i++) {
      const sx = x - 9.5 + i * 5.4;
      add(g, 'path', { d: D`M ${sx} ${y - 7.2} L ${sx + 2.6} ${y - 10.8} L ${sx + 4.6} ${y - 10.8} L ${sx + 2} ${y - 7.2} Z`, fill: '#f97316' });
    }
    add(g, 'circle', { cx: x - 8.6, cy: y - 12.6, r: 1.5, fill: '#fbbf24', stroke: '#92400e', 'stroke-width': 0.5 });
  }

  drawSewerStub(layer, stub) {
    const [x1, y1] = stub.from;
    const [x2, y2] = stub.to;
    const g = add(layer, 'g', { class: 'alder-sewer-stub' });
    add(g, 'line', { x1, y1, x2, y2, stroke: '#7f1d1d', 'stroke-width': 7, 'stroke-linecap': 'round', opacity: 0.3 });
    add(g, 'line', { x1, y1, x2, y2, stroke: '#dc2626', 'stroke-width': 4.6, 'stroke-dasharray': '5 3' });
    add(g, 'circle', { cx: x2, cy: y2, r: 3.3, fill: '#ffffff', stroke: '#dc2626', 'stroke-width': 1.7 });
    add(g, 'circle', { cx: x1, cy: y1, r: 2.2, fill: '#dc2626' });
    const tx = (x1 + x2) / 2 + 11;
    const ty = y1 - 26;
    add(g, 'line', { x1: tx - 6, y1: ty + 12, x2: (x1 + x2) / 2, y2: y1 - 2, stroke: '#7f1d1d', 'stroke-width': 0.9 });
    add(g, 'rect', { x: tx - 27, y: ty - 10.5, width: 54, height: 23, rx: 4, fill: '#dc2626', stroke: '#ffffff', 'stroke-width': 1.4, filter: 'url(#ab-soft)' });
    add(g, 'circle', { cx: tx - 22.5, cy: ty - 6, r: 1.2, fill: '#ffffff' });
    const feet = stub.lengthFeet != null ? `${stub.lengthFeet} FT` : 'STUB';
    add(g, 'text', { x: tx, y: ty + 0.6, 'text-anchor': 'middle', fill: '#ffffff', 'font-size': 10.5, 'font-weight': 700, 'font-family': FONT_MONO }, feet);
    const status = add(g, 'text', { x: tx, y: ty + 9.2, 'text-anchor': 'middle', fill: '#fee2e2', 'font-size': 8, 'font-weight': 700, 'font-family': FONT_MONO }, String(stub.status || ''));
    this.fitQueue.push([status, 49]);
  }

  // Pale cement dust drifting from the Ready-Mix silos, south across Main St and onto Lot 14B.
  drawDustCloud(layer, plant, shop) {
    const g = add(layer, 'g', { class: 'alder-dust-cloud' });
    const sx = plant.x + 30;
    const sy = plant.y + plant.h + 9;
    const ex = shop.x + 52;
    const ey = shop.y + 12;
    const rand = seeded(1991);
    const puffs = [];
    const n = 6;
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      const r = 7.5 + Math.sin(t * Math.PI) * 6 + rand() * 2;
      const cx = sx + (ex - sx) * t + (i % 2 ? 7 : -6);
      const cy = sy + (ey - sy) * t;
      puffs.push([cx, cy, r], [cx + r * 0.75, cy + r * 0.3, r * 0.62]);
    }
    // Little wisps rising off the silo tops
    for (const [dx, dy, r] of [[14, -1, 3.4], [20, -7, 4.4], [36, -4, 3], [43, -10, 4]]) puffs.push([plant.x + dx, plant.y + dy, r]);
    for (const [cx, cy, r] of puffs) add(g, 'circle', { cx, cy, r: r + 1, fill: '#b8c2cf', opacity: 0.55 });
    for (const [cx, cy, r] of puffs) add(g, 'circle', { cx, cy, r, fill: 'url(#alder-dust)', opacity: 0.95 });
    for (const [cx, cy, r] of puffs) add(g, 'circle', { cx: cx - r * 0.3, cy: cy - r * 0.35, r: r * 0.38, fill: '#ffffff', opacity: 0.35 });
    for (let i = 0; i < 26; i++) {
      add(g, 'circle', { cx: shop.x + 30 + rand() * 70, cy: shop.y + 8 + rand() * 26, r: 0.5 + rand() * 0.8, fill: '#94a3b8', opacity: 0.7 });
    }
    const main = this.roads.find((r) => r.orientation === 'h' && r.y > plant.y + plant.h - 2 && r.y + r.h < shop.y + 2);
    const ly = main ? main.y + main.h / 2 + 3 : plant.y + plant.h + 24;
    add(g, 'text', {
      x: sx - 31, y: ly, 'text-anchor': 'middle', fill: '#475569', 'font-size': 9.5,
      'font-style': 'italic', 'font-weight': 700, 'font-family': FONT_STORY,
      stroke: '#f8fafc', 'stroke-width': 2.6, 'paint-order': 'stroke', 'stroke-linejoin': 'round',
    }, 'cement dust');
  }

  // ---------- Parcels ----------

  buildParcel(svg, p) {
    if (p.kind === 'office' && p.officeId) return this.buildOfficeParcel(svg, p);
    if (p.kind === 'shop') return this.buildShopParcel(svg, p);
    if (p.kind === 'civic') return this.buildCivicGreenParcel(svg, p);
    if (p.kind === 'lot') return this.buildParkingParcel(svg, p);
    if (p.id === 'parcel_concrete') return this.buildConcreteParcel(svg, p);
    return this.buildIndustrialParcel(svg, p);
  }

  // Shared 3/4 building geometry: south facade, east side wall receding up-right, side-gable roof.
  officeGeometry(p) {
    const tall = p.h >= 110;
    const sideW = 12;
    const rise = 8;
    const fx = p.x + 4;
    const fw = p.w - 20;
    const fR = fx + fw;
    const fBot = p.y + p.h - 4;
    const bands = tall ? [6, 38, 36, 39, 53, 59, 70, 73] : [5, 33, 31, 34, 46, 52, 63, 66];
    const [ridge, eave, fTop, upTop, upBot, awnBot, valBot, gTop] = bands.map((v) => p.y + v);
    return {
      tall, sideW, rise, fx, fw, fR, fBot, ridge, eave, fTop, upTop, upBot,
      awnTop: upBot, awnBot, valBot, gTop, eL: fx - 5, eR: fR + 4, sh: 6,
    };
  }

  materialPath(kind, x, y, w, h) {
    const spec = { brick: [4.2, 8.4], masonry: [5.4, 11], block: [6.4, 13], limestone: [7.6, 18], concrete: [h / 2, 26] }[kind] || [6.4, 13];
    const [course, unit] = spec;
    let d = '';
    let row = 0;
    for (let yy = y + course; yy < y + h - 0.5; yy += course, row++) {
      d += D`M ${x + 1} ${yy} H ${x + w - 1} `;
      for (let xx = x + (row % 2 ? unit / 2 : unit); xx < x + w - 1; xx += unit) d += D`M ${xx} ${yy - course} V ${yy} `;
    }
    return d;
  }

  drawChimney(parent, cx, ridge) {
    add(parent, 'polygon', { points: pts([[cx + 4.5, ridge - 9], [cx + 7.5, ridge - 11], [cx + 7.5, ridge + 2.6], [cx + 4.5, ridge + 4.6]]), fill: '#8c3f28', stroke: INK, 'stroke-width': 0.8, 'stroke-linejoin': 'round' });
    add(parent, 'rect', { x: cx - 4.5, y: ridge - 9, width: 9, height: 13.6, fill: '#b45a3c', stroke: INK, 'stroke-width': 0.9 });
    add(parent, 'path', { d: D`M ${cx - 4.5} ${ridge - 4.5} H ${cx + 4.5} M ${cx - 4.5} ${ridge} H ${cx + 4.5} M ${cx - 1} ${ridge - 9} V ${ridge - 4.5} M ${cx + 1.6} ${ridge - 4.5} V ${ridge}`, stroke: '#7a3520', 'stroke-width': 0.6 });
    add(parent, 'polygon', { points: pts([[cx - 5.8, ridge - 9], [cx + 5.8, ridge - 9], [cx + 8.6, ridge - 11], [cx - 3, ridge - 11]]), fill: '#5b3a2e', stroke: INK, 'stroke-width': 0.7, 'stroke-linejoin': 'round' });
  }

  drawArchWindow(parent, x, y, w, h, style) {
    const r = w / 2;
    const d = D`M ${x} ${y + h} V ${y + r} A ${r} ${r} 0 0 1 ${x + w} ${y + r} V ${y + h} Z`;
    add(parent, 'path', { d, fill: 'url(#ab-glass)', stroke: '#fffaf0', 'stroke-width': 2.2 });
    add(parent, 'path', { d, fill: 'none', stroke: INK, 'stroke-width': 0.8 });
    add(parent, 'path', { d: D`M ${x + r} ${y + 0.8} V ${y + h} M ${x} ${y + r + 1.2} H ${x + w}`, stroke: '#fffaf0', 'stroke-width': 1 });
    add(parent, 'rect', { x: x - 1.3, y: y + h - 0.4, width: w + 2.6, height: 1.9, fill: shade(style.roofDark, 1.15) });
  }

  // White clock cupola standing on the ridge (its hands follow the in-game clock).
  drawCupola(parent, cx, ridge, style) {
    const base = ridge + 3;
    const k = 1.22;
    const g = add(parent, 'g', { class: 'alder-cupola', transform: `translate(${r2(cx * (1 - k))} ${r2(base * (1 - k))}) scale(${k})` });
    add(g, 'polygon', { points: pts([[cx + 9, base - 15], [cx + 13, base - 17.6], [cx + 13, base - 2.6], [cx + 9, base]]), fill: '#e2dacb', stroke: INK, 'stroke-width': 0.9, 'stroke-linejoin': 'round' });
    add(g, 'rect', { x: cx - 9, y: base - 15, width: 18, height: 15, fill: '#fdfaf3', stroke: INK, 'stroke-width': 1.1 });
    add(g, 'polygon', { points: pts([[cx - 11, base - 14.6], [cx + 2, base - 25.5], [cx + 15.4, base - 17.4], [cx + 11, base - 14.6]]), fill: style.roof, stroke: INK, 'stroke-width': 1, 'stroke-linejoin': 'round' });
    add(g, 'polygon', { points: pts([[cx + 2, base - 25.5], [cx + 15.4, base - 17.4], [cx + 11, base - 14.6]]), fill: style.roofDark, opacity: 0.85 });
    add(g, 'line', { x1: cx + 2, y1: base - 25.5, x2: cx + 2, y2: base - 30, stroke: '#a16207', 'stroke-width': 1.2 });
    add(g, 'circle', { cx: cx + 2, cy: base - 30.6, r: 1.6, fill: '#fbbf24', stroke: '#92400e', 'stroke-width': 0.6 });
    const cy = base - 7.4;
    add(g, 'circle', { cx, cy, r: 5.8, fill: '#fffdf5', stroke: style.roofDark, 'stroke-width': 1.3 });
    for (let i = 0; i < 12; i += 3) {
      const a = (i * Math.PI) / 6;
      add(g, 'line', { x1: cx + Math.sin(a) * 4.1, y1: cy - Math.cos(a) * 4.1, x2: cx + Math.sin(a) * 5, y2: cy - Math.cos(a) * 5, stroke: INK, 'stroke-width': 0.7 });
    }
    const hour = add(g, 'line', { x1: cx, y1: cy, x2: cx, y2: cy - 2.8, stroke: '#3b2a1a', 'stroke-width': 1.15, 'stroke-linecap': 'round' });
    const minute = add(g, 'line', { x1: cx, y1: cy, x2: cx, y2: cy - 4.4, stroke: '#3b2a1a', 'stroke-width': 0.8, 'stroke-linecap': 'round' });
    add(g, 'circle', { cx, cy, r: 0.8, fill: '#3b2a1a' });
    this.cupolaHands = { hour, minute, cx, cy, last: null };
  }

  buildOfficeParcel(svg, p) {
    const style = OFFICE_STYLES[p.officeId] || FALLBACK_STYLE;
    const G = this.officeGeometry(p);
    const { x, y, w, h } = p;
    const { fx, fw, fR, fBot, sideW, rise, eL, eR, sh } = G;

    const g = add(svg, 'g', {
      class: 'parcel-office', 'data-parcel-id': p.id, 'data-office-id': p.officeId,
      tabindex: '0', role: 'button', 'aria-label': p.name,
    });
    g.addEventListener('click', () => this.onSelectOffice(p.officeId));
    g.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter' || ev.key === ' ') {
        ev.preventDefault();
        this.onSelectOffice(p.officeId);
      }
    });

    // Selection / target glow ring around the lot
    add(g, 'rect', { class: 'parcel-ring', x: x - 6, y: y - 7, width: w + 12, height: h + 12, rx: 10, fill: 'none', stroke: 'transparent', 'stroke-width': 3.5 });

    const body = add(g, 'g', { class: 'office-building', filter: 'url(#ab-shadow)' });

    // East side wall (shaded) with two small windows
    const side = add(body, 'polygon', {
      points: pts([[fR, G.fTop], [fR + sideW, G.fTop - rise], [fR + sideW, fBot - rise], [fR, fBot]]),
      fill: shade(style.facade, 0.82), stroke: INK, 'stroke-width': 1.3, 'stroke-linejoin': 'round',
    });
    for (const [wy, wh] of [[G.upTop + 1, G.upBot - G.upTop - 3], [G.gTop + 3, fBot - G.gTop - 12]]) {
      add(body, 'polygon', { points: pts([[fR + 3, wy], [fR + 9, wy - 4], [fR + 9, wy - 4 + wh], [fR + 3, wy + wh]]), fill: '#9cc6da', stroke: INK, 'stroke-width': 0.8, 'stroke-linejoin': 'round' });
    }

    // South facade (rect.parcel-box keeps the hover / selected / clerk-colour rules working)
    const box = add(body, 'rect', { class: 'parcel-box', x: fx, y: G.fTop, width: fw, height: fBot - G.fTop, fill: style.facade, stroke: INK, 'stroke-width': 1.6 });
    add(body, 'path', { d: this.materialPath(style.material, fx, G.fTop, fw, fBot - G.fTop), fill: 'none', stroke: INK, 'stroke-width': 0.6, opacity: 0.15 });
    add(body, 'rect', { x: fx + 1, y: G.fTop + 1, width: fw - 2, height: 3, fill: INK, opacity: 0.12 });

    // Gable end, rake boards and the front roof slope with fish-scale shingles
    const ridgeL = eL + sh;
    const ridgeR = eR + sh;
    const backX = fR + sideW + 3;
    const gable = add(body, 'polygon', {
      points: pts([[eR, G.eave], [ridgeR, G.ridge + 1.5], [backX, G.fTop - rise + 1]]),
      fill: shade(style.facade, 0.74), stroke: INK, 'stroke-width': 1, 'stroke-linejoin': 'round',
    });
    const vx = (eR + ridgeR + backX) / 3 + 0.8;
    const vy = (G.eave + G.ridge + G.fTop - rise) / 3 + 1.5;
    add(body, 'circle', { cx: vx, cy: vy, r: 2.3, fill: shade(style.roofDark, 1.1), stroke: INK, 'stroke-width': 0.6 });
    add(body, 'path', { d: D`M ${vx - 1.6} ${vy - 0.7} H ${vx + 1.6} M ${vx - 1.7} ${vy + 0.7} H ${vx + 1.7}`, stroke: '#fdf6df', 'stroke-width': 0.5 });
    add(body, 'polyline', { points: pts([[eR, G.eave], [ridgeR, G.ridge], [backX + 1.5, G.fTop - rise + 1.6]]), fill: 'none', stroke: style.roofDark, 'stroke-width': 3.2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });

    const slope = [[eL, G.eave], [eR, G.eave], [ridgeR, G.ridge], [ridgeL, G.ridge]];
    add(body, 'polygon', { points: pts(slope), fill: style.roof, stroke: INK, 'stroke-width': 1.3, 'stroke-linejoin': 'round' });
    const clipId = `ab-roof-${p.id}`;
    add(add(this.defs, 'clipPath', { id: clipId }), 'polygon', { points: pts(slope) });
    const shingles = add(body, 'g', { 'clip-path': `url(#${clipId})` });
    add(shingles, 'rect', { x: eL, y: G.ridge, width: ridgeR - eL + 2, height: 6, fill: shade(style.roof, 1.3), opacity: 0.45 });
    add(shingles, 'rect', { x: eL, y: G.eave - 5, width: ridgeR - eL + 2, height: 5, fill: style.roofDark, opacity: 0.25 });
    const sr = 3.1;
    for (let yy = G.ridge + 6, row = 0; yy < G.eave + 2; yy += 5.2, row++) {
      const x0 = eL - 4 - (row % 2 ? sr : 0);
      let d = D`M ${x0} ${yy}`;
      for (let xx = x0; xx < ridgeR + 4; xx += sr * 2) d += D` A ${sr} ${sr * 0.9} 0 0 0 ${xx + sr * 2} ${yy}`;
      add(shingles, 'path', { d, fill: 'none', stroke: style.roofDark, 'stroke-width': 0.9, opacity: 0.5 });
    }
    add(body, 'line', { x1: eL - 0.5, y1: G.eave + 0.6, x2: eR + 0.5, y2: G.eave + 0.6, stroke: style.roofDark, 'stroke-width': 2.8, 'stroke-linecap': 'round' });
    add(body, 'line', { x1: ridgeL, y1: G.ridge, x2: ridgeR, y2: G.ridge, stroke: style.roofDark, 'stroke-width': 3.2, 'stroke-linecap': 'round' });
    add(body, 'line', { x1: ridgeL + 2, y1: G.ridge - 0.9, x2: ridgeR - 2, y2: G.ridge - 0.9, stroke: shade(style.roof, 1.4), 'stroke-width': 0.9, 'stroke-linecap': 'round' });

    const chimneyX = style.chimney != null ? ridgeL + (ridgeR - ridgeL) * style.chimney : null;
    if (chimneyX != null) this.drawChimney(body, chimneyX, G.ridge);
    if (style.cupola) this.drawCupola(body, (ridgeL + ridgeR) / 2, G.ridge, style);

    // Rooftop name board (emblem + short name), kept clear of the chimney
    const signH = G.tall ? 21 : 19.5;
    const fontSize = G.tall ? 16.5 : 15.5;
    const midY = (G.ridge + G.eave) / 2 + 1;
    const midShift = sh * ((G.eave - midY) / (G.eave - G.ridge));
    let lo = eL + midShift + 8;
    let hi = eR + midShift - 8;
    const slopeCx = (lo + hi) / 2;
    if (chimneyX != null && chimneyX > slopeCx) hi = Math.min(hi, chimneyX - 9);
    else if (chimneyX != null) lo = Math.max(lo, chimneyX + 11);
    const emblemW = style.emblem ? signH - 3 : 0;
    const want = textWidth(p.shortName, fontSize, 0.58) + emblemW + 16;
    const bw = Math.min(want, hi - lo);
    const bcx = Math.max(lo + bw / 2, Math.min(hi - bw / 2, slopeCx));
    const bx = bcx - bw / 2;
    const by = midY - signH / 2;
    add(body, 'path', { d: D`M ${bx + 8} ${by + signH} V ${by + signH + 3} M ${bx + bw - 8} ${by + signH} V ${by + signH + 3}`, stroke: style.roofDark, 'stroke-width': 1.6 });
    add(body, 'rect', { x: bx + 1.6, y: by + 2, width: bw, height: signH, rx: 4, fill: INK, opacity: 0.28 });
    add(body, 'rect', { x: bx, y: by, width: bw, height: signH, rx: 4, fill: '#fffaf0', stroke: style.roofDark, 'stroke-width': 1.5 });
    add(body, 'rect', { x: bx + 2, y: by + 2, width: bw - 4, height: signH - 4, rx: 3, fill: 'none', stroke: shade(style.roof, 1.45), 'stroke-width': 0.8 });
    if (style.emblem) drawEmblem(body, bx + 4 + emblemW / 2, midY, emblemW / 2 - 0.4, style.emblem, style);
    const textLeft = bx + 7 + emblemW;
    const textRight = bx + bw - 7;
    const nameTxt = add(body, 'text', {
      x: (textLeft + textRight) / 2, y: midY + fontSize * 0.35, 'text-anchor': 'middle', fill: '#3b2a1a',
      'font-size': fontSize, 'font-weight': 700, 'font-family': FONT_TITLE,
    }, p.shortName);
    this.fitQueue.push([nameTxt, textRight - textLeft]);

    // Upper storey: lot plaque and arched mullioned windows
    const upH = G.upBot - G.upTop;
    const plaqueW = 44;
    add(body, 'rect', { x: fx + 5, y: G.upTop + 1, width: plaqueW, height: upH - 2.4, rx: 2.2, fill: '#fffaf0', stroke: style.roofDark, 'stroke-width': 1.1 });
    const lotTxt = add(body, 'text', {
      x: fx + 5 + plaqueW / 2, y: G.upTop + upH / 2 + 2.9, 'text-anchor': 'middle', fill: INK,
      'font-size': G.tall ? 9.5 : 9, 'font-weight': 700, 'font-family': FONT_MONO,
    }, p.lotCode || '');
    this.fitQueue.push([lotTxt, plaqueW - 4]);
    const winX0 = fx + plaqueW + 14;
    const winX1 = fR - 7;
    const nWin = Math.max(1, Math.floor((winX1 - winX0 + 8) / 20));
    const gap = nWin > 1 ? (winX1 - winX0 - nWin * 12) / (nWin - 1) : 0;
    for (let i = 0; i < nWin; i++) this.drawArchWindow(body, winX0 + i * (12 + gap), G.upTop + 1.4, 12, upH - 3.4, style);

    // Classical corner pilasters
    if (style.columns) {
      for (const px of [fx + 0.6, fR - 5.6]) {
        add(body, 'rect', { x: px, y: G.upTop - 2, width: 5, height: fBot - G.upTop + 2, fill: '#fbf8f1', stroke: INK, 'stroke-width': 0.8 });
        add(body, 'line', { x1: px + 2.5, y1: G.upTop, x2: px + 2.5, y2: fBot - 3, stroke: '#d8d0c0', 'stroke-width': 0.9 });
        add(body, 'rect', { x: px - 1, y: G.upTop - 3.6, width: 7, height: 2.6, fill: '#ece6da', stroke: INK, 'stroke-width': 0.6 });
        add(body, 'rect', { x: px - 1, y: fBot - 2.8, width: 7, height: 2.8, fill: '#ece6da', stroke: INK, 'stroke-width': 0.6 });
      }
    }

    // Candy-striped awning with a valance that carries the posted hours
    const ax0 = fx + 1.5;
    const ax1 = fR - 1.5;
    const spread = 3.5;
    const stripes = Math.max(6, Math.round((ax1 - ax0) / 10));
    for (let i = 0; i < stripes; i++) {
      const t0 = i / stripes;
      const t1 = (i + 1) / stripes;
      const top0 = ax0 + (ax1 - ax0) * t0;
      const top1 = ax0 + (ax1 - ax0) * t1;
      const bot0 = ax0 - spread + (ax1 - ax0 + 2 * spread) * t0;
      const bot1 = ax0 - spread + (ax1 - ax0 + 2 * spread) * t1;
      add(body, 'polygon', { points: pts([[top0, G.awnTop], [top1, G.awnTop], [bot1, G.awnBot], [bot0, G.awnBot]]), fill: i % 2 ? style.awningB : style.awningA });
    }
    add(body, 'polygon', { points: pts([[ax0, G.awnTop], [ax1, G.awnTop], [ax1 + spread, G.awnBot], [ax0 - spread, G.awnBot]]), fill: 'none', stroke: INK, 'stroke-width': 1, 'stroke-linejoin': 'round' });
    const vx0 = ax0 - spread;
    const vx1 = ax1 + spread;
    add(body, 'rect', { x: vx0, y: G.awnBot, width: vx1 - vx0, height: G.valBot - G.awnBot, fill: style.roofDark, stroke: INK, 'stroke-width': 1 });
    const scW = (vx1 - vx0) / stripes;
    for (let i = 0; i < stripes; i++) {
      const sx0 = vx0 + i * scW;
      add(body, 'path', { d: D`M ${sx0} ${G.valBot} A ${scW / 2} 2.8 0 0 0 ${sx0 + scW} ${G.valBot} Z`, fill: i % 2 ? style.awningB : style.awningA, stroke: INK, 'stroke-width': 0.7 });
    }
    const hoursTxt = add(body, 'text', {
      class: 'office-hours-label', x: (vx0 + vx1) / 2, y: (G.awnBot + G.valBot) / 2 + 3.7, 'text-anchor': 'middle',
      fill: '#fff8e1', 'font-size': 10.5, 'font-weight': 700, 'font-family': FONT_MONO,
    }, '');

    // Ground floor: display window lettered with the clerk's name, arched door with the open/closed porthole
    const doorW = 20;
    const doorX = fR - (style.columns ? 30 : 27);
    const wx0 = fx + (style.columns ? 8 : 6);
    const wx1 = doorX - 6;
    const wy0 = G.gTop + 3;
    const wy1 = fBot - 9;
    add(body, 'rect', { x: wx0, y: wy0, width: wx1 - wx0, height: wy1 - wy0, rx: 1.5, fill: 'url(#ab-glass)', stroke: '#fffaf0', 'stroke-width': 2.4 });
    add(body, 'rect', { x: wx0, y: wy0, width: wx1 - wx0, height: wy1 - wy0, rx: 1.5, fill: 'none', stroke: INK, 'stroke-width': 0.9 });
    add(body, 'line', { x1: wx0, y1: wy0 + 6, x2: wx1, y2: wy0 + 6, stroke: '#fffaf0', 'stroke-width': 1.3 });
    for (let xx = wx0 + 12; xx < wx1 - 4; xx += 12) add(body, 'line', { x1: xx, y1: wy0, x2: xx, y2: wy0 + 6, stroke: '#fffaf0', 'stroke-width': 1 });
    add(body, 'path', { d: D`M ${wx0 + 5} ${wy1 - 1.5} L ${wx0 + 14} ${wy0 + 7.5} M ${wx0 + 10} ${wy1 - 1.5} L ${wx0 + 17} ${wy0 + 9.5} M ${wx1 - 16} ${wy1 - 1.5} L ${wx1 - 9} ${wy0 + 8}`, stroke: '#ffffff', 'stroke-width': 1.3, opacity: 0.5 });
    // Behind the glass: the service counter, a potted fern and the little brass bell
    add(body, 'rect', { x: wx0 + 1.4, y: wy1 - 7, width: wx1 - wx0 - 2.8, height: 6, fill: '#c8a27a', opacity: 0.6 });
    add(body, 'line', { x1: wx0 + 1.4, y1: wy1 - 7, x2: wx1 - 1.4, y2: wy1 - 7, stroke: '#8a6a48', 'stroke-width': 0.9, opacity: 0.8 });
    add(body, 'rect', { x: wx0 + 4, y: wy1 - 11.2, width: 4.6, height: 4.2, rx: 0.6, fill: '#b45a3c' });
    add(body, 'circle', { cx: wx0 + 6.3, cy: wy1 - 13.2, r: 3.1, fill: '#4f9a44' });
    add(body, 'circle', { cx: wx0 + 5.4, cy: wy1 - 14.2, r: 1.2, fill: '#7cc46a' });
    add(body, 'path', { d: D`M ${wx1 - 11} ${wy1 - 7} A 2.5 2.5 0 0 1 ${wx1 - 6} ${wy1 - 7} Z`, fill: '#fbbf24', stroke: '#92400e', 'stroke-width': 0.5 });
    add(body, 'rect', { x: wx0 - 2, y: wy1, width: wx1 - wx0 + 4, height: 2.4, fill: '#fffaf0', stroke: INK, 'stroke-width': 0.6 });
    const clerkTxt = add(body, 'text', {
      class: 'office-clerk-label', x: (wx0 + wx1) / 2, y: (wy0 + 6 + wy1) / 2 + 4.4, 'text-anchor': 'middle',
      fill: '#16324f', 'font-size': 12.5, 'font-weight': 700, 'font-family': FONT_UI,
      stroke: '#f8fcff', 'stroke-width': 3, 'paint-order': 'stroke', 'stroke-linejoin': 'round',
    }, '');
    if (style.flowerBoxes) {
      const rand = seeded(p.x + p.y * 3);
      add(body, 'rect', { x: wx0 + 4, y: wy1 + 2.4, width: wx1 - wx0 - 8, height: 4, rx: 0.8, fill: style.door, stroke: INK, 'stroke-width': 0.6 });
      for (let xx = wx0 + 7; xx < wx1 - 6; xx += 4.4) {
        add(body, 'circle', { cx: xx, cy: wy1 + 2.2, r: 1.9, fill: '#4f9a44' });
        add(body, 'circle', { cx: xx + 0.6, cy: wy1 + 1.4, r: 1, fill: BLOOMS[Math.floor(rand() * BLOOMS.length)] });
      }
    }

    const dTop = G.gTop + 1;
    const dr = doorW / 2;
    add(body, 'path', { d: D`M ${doorX - 2.4} ${fBot} V ${dTop + dr} A ${dr + 2.4} ${dr + 2.4} 0 0 1 ${doorX + doorW + 2.4} ${dTop + dr} V ${fBot} Z`, fill: '#fffaf0', stroke: INK, 'stroke-width': 0.9 });
    add(body, 'path', { d: D`M ${doorX} ${fBot} V ${dTop + dr} A ${dr} ${dr} 0 0 1 ${doorX + doorW} ${dTop + dr} V ${fBot} Z`, fill: style.door, stroke: INK, 'stroke-width': 1 });
    const panelTop = G.gTop + 19;
    for (const px of [doorX + 3, doorX + doorW - 8.5]) {
      add(body, 'rect', { x: px, y: panelTop, width: 5.5, height: Math.max(4, fBot - panelTop - 3), rx: 0.8, fill: 'none', stroke: shade(style.door, 1.45), 'stroke-width': 0.8 });
    }
    add(body, 'circle', { cx: doorX + doorW - 3.4, cy: (panelTop + fBot) / 2, r: 1.1, fill: '#fbbf24' });
    add(body, 'circle', { cx: doorX + dr, cy: G.gTop + 12, r: 6.7, fill: '#fffaf0', stroke: INK, 'stroke-width': 0.9 });
    const statusDot = add(body, 'circle', { class: 'office-status-dot', cx: doorX + dr, cy: G.gTop + 12, r: 5, fill: '#22c55e', stroke: '#14532d', 'stroke-width': 1.4 });
    add(body, 'circle', { cx: doorX + dr - 1.6, cy: G.gTop + 10.3, r: 1.4, fill: '#ffffff', opacity: 0.7 });
    add(body, 'rect', { x: doorX - 4, y: fBot - 0.6, width: doorW + 8, height: 3.4, rx: 0.8, fill: '#d6d3cc', stroke: INK, 'stroke-width': 0.7 });

    // Target badge (visible via CSS when this office is the selected form's destination)
    const tag = add(g, 'g', { class: 'parcel-target-tag', 'pointer-events': 'none' });
    add(tag, 'rect', { x: x + w - 58, y: y - 14, width: 54, height: 15, rx: 7, fill: '#f59e0b', stroke: '#78350f', 'stroke-width': 1.2 });
    add(tag, 'text', { x: x + w - 31, y: y - 3, 'text-anchor': 'middle', fill: '#3b1d06', 'font-size': 9, 'font-weight': 900, 'font-family': FONT_UI }, '★ FORM');

    this.officeGroups.set(p.officeId, {
      g, box, side, gable, clerkTxt, statusDot, hoursTxt,
      baseFill: style.facade, clerkMax: wx1 - wx0 - 6, hoursMax: vx1 - vx0 - 8,
      clerkShown: null, hoursShown: null, fillShown: null,
    });
  }

  buildPostcardOfficeOverlay(parent, p) {
    const pos = POSTCARD_OFFICES[p.officeId];
    const sx = POSTCARD_W / this.W;
    const sy = POSTCARD_H / this.H;
    const bx = pos ? pos.x : p.x * sx;
    const by = pos ? pos.y : p.y * sy;
    const bw = pos ? pos.w : p.w * sx;
    const bh = pos ? pos.h : p.h * sy;
    const dotX = pos ? pos.dotX : bx + bw - 14;
    const dotY = pos ? pos.dotY : by + 16;
    const tagX = pos ? pos.tagX : bx + 4;
    const tagY = pos ? pos.tagY : by + 4;

    const g = add(parent, 'g', {
      class: 'parcel-office parcel-office-postcard',
      'data-parcel-id': p.id,
      'data-office-id': p.officeId,
      tabindex: '0',
      role: 'button',
      'aria-label': p.name,
    });
    g.addEventListener('click', () => this.onSelectOffice(p.officeId));
    g.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter' || ev.key === ' ') {
        ev.preventDefault();
        this.onSelectOffice(p.officeId);
      }
    });

    // Selection / target glow ring around the postcard building footprint
    add(g, 'rect', {
      class: 'parcel-ring',
      x: bx - 5,
      y: by - 5,
      width: bw + 10,
      height: bh + 10,
      rx: 11,
      fill: 'none',
      stroke: 'transparent',
      'stroke-width': 4,
      'pointer-events': 'none',
    });

    // Translucent cardstock hit area & subtle clerk color-coding overlay
    const box = add(g, 'rect', {
      class: 'parcel-box',
      x: bx,
      y: by,
      width: bw,
      height: bh,
      rx: 8,
      fill: '#fffaf0',
      stroke: 'rgba(74, 59, 44, 0.24)',
      'stroke-width': 1.8,
      'pointer-events': 'all',
    });

    // Open/Closed status dot inside a crisp cream postcard bezel
    const statusWrap = add(g, 'g', { 'pointer-events': 'none' });
    add(statusWrap, 'circle', {
      cx: dotX,
      cy: dotY,
      r: 10.5,
      fill: '#fffaf0',
      stroke: INK,
      'stroke-width': 1.8,
      filter: 'url(#ab-soft)',
    });
    const statusDot = add(statusWrap, 'circle', {
      class: 'office-status-dot',
      cx: dotX,
      cy: dotY,
      r: 7.2,
      fill: '#22c55e',
      stroke: '#14532d',
      'stroke-width': 1.8,
    });
    add(statusWrap, 'circle', {
      cx: dotX - 2.2,
      cy: dotY - 2.2,
      r: 2,
      fill: '#ffffff',
      opacity: 0.75,
    });

    // Clerk name pill (hidden until the clerk has been met)
    const cx = bx + bw / 2;
    const clerkW = Math.min(bw - 12, 156);
    const clerkY = by + bh - 39;
    const clerkPill = add(g, 'g', { class: 'office-clerk-pill hidden', 'pointer-events': 'none' });
    const clerkBg = add(clerkPill, 'rect', {
      class: 'office-clerk-bg',
      x: cx - clerkW / 2,
      y: clerkY,
      width: clerkW,
      height: 18,
      rx: 9,
      fill: 'rgba(255, 250, 240, 0.93)',
      stroke: INK,
      'stroke-width': 1.3,
      filter: 'url(#ab-soft)',
    });
    const clerkTxt = add(clerkPill, 'text', {
      class: 'office-clerk-label',
      x: cx,
      y: clerkY + 12.8,
      'text-anchor': 'middle',
      fill: '#1e293b',
      'font-size': 11.5,
      'font-weight': 700,
      'font-family': FONT_UI,
    }, '');

    // Hours badge tucked neatly on the lower sidewalk edge so building art stays clear
    const hoursW = Math.min(bw - 6, 162);
    const hoursY = by + bh - 18;
    const hoursPill = add(g, 'g', { class: 'office-hours-pill', 'pointer-events': 'none' });
    add(hoursPill, 'rect', {
      class: 'office-hours-bg',
      x: cx - hoursW / 2,
      y: hoursY,
      width: hoursW,
      height: 18,
      rx: 4,
      fill: 'rgba(34, 24, 16, 0.86)',
      stroke: '#f6ecd0',
      'stroke-width': 1.2,
    });
    const hoursTxt = add(hoursPill, 'text', {
      class: 'office-hours-label',
      x: cx,
      y: hoursY + 12.6,
      'text-anchor': 'middle',
      fill: '#fff8e1',
      'font-size': 11,
      'font-weight': 700,
      'font-family': FONT_MONO,
    }, '');

    // Target badge (visible via CSS when this office is the selected form's destination)
    const tag = add(g, 'g', { class: 'parcel-target-tag', 'pointer-events': 'none' });
    add(tag, 'rect', {
      x: tagX,
      y: tagY,
      width: 68,
      height: 20,
      rx: 10,
      fill: '#f59e0b',
      stroke: '#78350f',
      'stroke-width': 1.8,
      filter: 'url(#ab-soft)',
    });
    add(tag, 'text', {
      x: tagX + 34,
      y: tagY + 13.8,
      'text-anchor': 'middle',
      fill: '#3b1d06',
      'font-size': 11,
      'font-weight': 900,
      'font-family': FONT_UI,
    }, '★ FORM');

    this.officeGroups.set(p.officeId, {
      isPostcard: true,
      g,
      box,
      clerkPill,
      clerkBg,
      clerkTxt,
      statusDot,
      hoursTxt,
      clerkMax: clerkW - 12,
      hoursMax: hoursW - 10,
      clerkShown: null,
      hoursShown: null,
    });
  }

  // Lot 14B: the player's cream & butter-gold muffler shop (scenery only; it is not an office).
  buildShopParcel(svg, p) {
    const { x, y, w, h } = p;
    const g = add(svg, 'g', { class: 'parcel-shop', 'data-parcel-id': p.id, 'pointer-events': 'none' });
    const sideW = 9;
    const rise = 6;
    const fx = x + 4;
    const fw = w - 17;
    const fR = fx + fw;
    const fBot = y + h - 5;
    const fTop = y + 28;
    const eave = y + 30;
    const ridge = y + 6;
    const eL = fx - 4;
    const eR = fR + 3;
    const sh = 4.5;
    const facade = '#fff3d4';
    const roof = '#f2c14e';
    const roofDark = '#b7791f';

    add(g, 'rect', { x: fx + 28, y: fBot - 1, width: fw - 26, height: y + h - fBot + 4, rx: 1.5, fill: '#d6d2ca', stroke: '#a8a29e', 'stroke-width': 0.7 });
    add(g, 'ellipse', { cx: fx + fw - 22, cy: fBot + 3.4, rx: 7, ry: 1.6, fill: '#57534e', opacity: 0.35 });

    const body = add(g, 'g', { filter: 'url(#ab-shadow)' });
    add(body, 'polygon', { points: pts([[fR, fTop], [fR + sideW, fTop - rise], [fR + sideW, fBot - rise], [fR, fBot]]), fill: shade(facade, 0.8), stroke: INK, 'stroke-width': 1.2, 'stroke-linejoin': 'round' });
    add(body, 'polygon', { points: pts([[fR + 2.5, fTop + 14], [fR + 6.5, fTop + 11.3], [fR + 6.5, fTop + 21], [fR + 2.5, fTop + 23.7]]), fill: '#9cc6da', stroke: INK, 'stroke-width': 0.7 });
    add(body, 'rect', { x: fx, y: fTop, width: fw, height: fBot - fTop, fill: facade, stroke: INK, 'stroke-width': 1.5 });
    let ribs = '';
    for (let xx = fx + 3.5; xx < fR - 1; xx += 3.5) ribs += D`M ${xx} ${fTop + 1} V ${fBot - 1} `;
    add(body, 'path', { d: ribs, stroke: INK, 'stroke-width': 0.5, opacity: 0.09 });

    const ridgeL = eL + sh;
    const ridgeR = eR + sh;
    const backX = fR + sideW + 2;
    add(body, 'polygon', { points: pts([[eR, eave], [ridgeR, ridge + 1.5], [backX, fTop - rise + 1]]), fill: shade(facade, 0.72), stroke: INK, 'stroke-width': 1, 'stroke-linejoin': 'round' });
    add(body, 'polyline', { points: pts([[eR, eave], [ridgeR, ridge], [backX + 1.5, fTop - rise + 1.5]]), fill: 'none', stroke: roofDark, 'stroke-width': 3, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
    add(body, 'polygon', { points: pts([[eL, eave], [eR, eave], [ridgeR, ridge], [ridgeL, ridge]]), fill: roof, stroke: INK, 'stroke-width': 1.3, 'stroke-linejoin': 'round' });
    for (let xx = eL + 5; xx < eR - 1; xx += 6.5) {
      add(body, 'line', { x1: xx, y1: eave - 0.6, x2: xx + sh, y2: ridge + 0.6, stroke: roofDark, 'stroke-width': 0.8, opacity: 0.5 });
    }
    add(body, 'line', { x1: eL, y1: eave + 0.5, x2: eR, y2: eave + 0.5, stroke: roofDark, 'stroke-width': 2.6, 'stroke-linecap': 'round' });
    add(body, 'line', { x1: ridgeL, y1: ridge, x2: ridgeR, y2: ridge, stroke: roofDark, 'stroke-width': 3, 'stroke-linecap': 'round' });
    const plateCx = eL + (eR - eL) * 0.72 + sh / 2;
    const plateY = (ridge + eave) / 2 - 6;
    add(body, 'rect', { x: plateCx - 23, y: plateY, width: 46, height: 12.5, rx: 2, fill: '#fffaf0', stroke: roofDark, 'stroke-width': 1.2 });
    const lot = add(body, 'text', { x: plateCx, y: plateY + 9.3, 'text-anchor': 'middle', fill: INK, 'font-size': 9.5, 'font-weight': 700, 'font-family': FONT_MONO }, p.lotCode || '');
    this.fitQueue.push([lot, 42]);

    // Sign band: YOUR SHOP (14B) / Muffler & Body
    const sTop = fTop + 2;
    const sBot = fTop + 24;
    add(body, 'rect', { x: fx + 3, y: sTop, width: fw - 6, height: sBot - sTop, rx: 3, fill: '#fffaf0', stroke: '#b91c1c', 'stroke-width': 1.6 });
    const t1 = add(body, 'text', { x: fx + fw / 2, y: sTop + 12.4, 'text-anchor': 'middle', fill: '#7f1d1d', 'font-size': 12.5, 'font-weight': 800, 'font-family': FONT_TITLE }, p.shortName);
    this.fitQueue.push([t1, fw - 14]);
    add(body, 'text', { x: fx + fw / 2, y: sBot - 2.8, 'text-anchor': 'middle', fill: '#92400e', 'font-size': 8.5, 'font-style': 'italic', 'font-weight': 700, 'font-family': FONT_STORY }, 'Muffler & Body');

    // Red & white garage awning
    const aTop = sBot + 1.5;
    const aBot = aTop + 5.5;
    const n = 12;
    for (let i = 0; i < n; i++) {
      const t0 = i / n;
      const t1x = (i + 1) / n;
      const top0 = fx + 2 + (fw - 4) * t0;
      const top1 = fx + 2 + (fw - 4) * t1x;
      const bot0 = fx - 1 + (fw + 2) * t0;
      const bot1 = fx - 1 + (fw + 2) * t1x;
      add(body, 'polygon', { points: pts([[top0, aTop], [top1, aTop], [bot1, aBot], [bot0, aBot]]), fill: i % 2 ? '#ffffff' : '#dc2626' });
      add(body, 'path', { d: D`M ${bot0} ${aBot} A ${(bot1 - bot0) / 2} 2.6 0 0 0 ${bot1} ${aBot} Z`, fill: i % 2 ? '#ffffff' : '#dc2626', stroke: INK, 'stroke-width': 0.6 });
    }
    add(body, 'polygon', { points: pts([[fx + 2, aTop], [fR - 2, aTop], [fR + 1, aBot], [fx - 1, aBot]]), fill: 'none', stroke: INK, 'stroke-width': 0.9 });

    // Office door + window, Bay 1 (closed) and Bay 2 (open, a muffler hanging on the lift)
    const gTop = aBot + 3;
    add(body, 'rect', { x: fx + 5, y: gTop + 2, width: 11, height: fBot - gTop - 2, fill: '#b91c1c', stroke: INK, 'stroke-width': 0.9 });
    add(body, 'rect', { x: fx + 7, y: gTop + 4.5, width: 7, height: 7, fill: '#cfeaf5', stroke: INK, 'stroke-width': 0.5 });
    add(body, 'circle', { cx: fx + 14, cy: gTop + 20, r: 0.9, fill: '#fbbf24' });
    add(body, 'rect', { x: fx + 18.5, y: gTop + 3, width: 9, height: 10, fill: 'url(#ab-glass)', stroke: INK, 'stroke-width': 0.8 });
    const bayW = (fw - 36) / 2;
    const bay1 = fx + 32;
    const bay2 = bay1 + bayW + 3;
    add(body, 'rect', { x: bay1, y: gTop, width: bayW, height: fBot - gTop, fill: '#e5e7eb', stroke: INK, 'stroke-width': 1 });
    for (let yy = gTop + 3.4; yy < fBot - 1; yy += 3.4) add(body, 'line', { x1: bay1 + 1, y1: yy, x2: bay1 + bayW - 1, y2: yy, stroke: '#9ca3af', 'stroke-width': 0.7 });
    add(body, 'rect', { x: bay1 + bayW / 2 - 4, y: fBot - 5, width: 8, height: 2, rx: 1, fill: '#6b7280' });
    add(body, 'rect', { x: bay2, y: gTop, width: bayW, height: fBot - gTop, fill: '#3f3f46', stroke: INK, 'stroke-width': 1 });
    add(body, 'rect', { x: bay2 + 2, y: gTop + 2, width: bayW - 4, height: fBot - gTop - 2, fill: '#52525b' });
    add(body, 'rect', { x: bay2 + 3, y: gTop + 3, width: bayW - 6, height: 9, fill: '#6b7280', opacity: 0.6 });
    for (let i = 0; i < 5; i++) add(body, 'circle', { cx: bay2 + 6 + i * 6, cy: gTop + 7.5, r: 0.9, fill: '#d4d4d8' });
    add(body, 'rect', { x: bay2 + 4, y: gTop + 14, width: 2.2, height: fBot - gTop - 14, fill: '#a1a1aa' });
    add(body, 'rect', { x: bay2 + bayW - 6.2, y: gTop + 14, width: 2.2, height: fBot - gTop - 14, fill: '#a1a1aa' });
    const my = gTop + 21;
    add(body, 'path', { d: D`M ${bay2 + 11} ${gTop + 2} L ${bay2 + 12.5} ${my - 2.6} M ${bay2 + bayW - 11} ${gTop + 2} L ${bay2 + bayW - 12.5} ${my - 2.6}`, stroke: '#d4d4d8', 'stroke-width': 0.6 });
    add(body, 'path', { d: D`M ${bay2 + 5} ${my + 1} H ${bay2 + 10} M ${bay2 + bayW - 10} ${my + 1} Q ${bay2 + bayW - 6} ${my + 1} ${bay2 + bayW - 5} ${my + 4}`, stroke: '#cbd5e1', 'stroke-width': 1.6, 'stroke-linecap': 'round', fill: 'none' });
    add(body, 'rect', { x: bay2 + 9, y: my - 2.8, width: bayW - 18, height: 7.4, rx: 3.6, fill: '#d4d4d8', stroke: '#18181b', 'stroke-width': 0.8 });
    add(body, 'line', { x1: bay2 + 11, y1: my - 0.8, x2: bay2 + bayW - 11, y2: my - 0.8, stroke: '#f4f4f5', 'stroke-width': 0.8 });
    add(body, 'rect', { x: bay2 + 1, y: fBot - 2, width: bayW - 2, height: 2, fill: '#fbbf24', opacity: 0.8 });

    // Stack of tyres by the door
    for (let i = 0; i < 3; i++) {
      add(g, 'ellipse', { cx: x + 9, cy: fBot + 2 - i * 3.2, rx: 5.2, ry: 2.1, fill: '#27272a', stroke: '#52525b', 'stroke-width': 0.6 });
    }
    add(g, 'ellipse', { cx: x + 9, cy: fBot + 2 - 2 * 3.2 - 0.2, rx: 2.2, ry: 0.8, fill: '#71717a' });
  }

  // Lot 12A: Marrow Ready-Mix, twin silver silos, corrugated batch shed, drum truck on the Mill Rd side.
  buildConcreteParcel(svg, p) {
    const { x, y, w, h } = p;
    const g = add(svg, 'g', { class: 'parcel-industrial parcel-concrete', 'data-parcel-id': p.id, 'pointer-events': 'none' });
    const rand = seeded(1212);
    add(g, 'rect', { x: x + 1, y: y + 1, width: w - 2, height: h - 2, rx: 7, fill: '#ddd6c7', stroke: '#a39a86', 'stroke-width': 1.2 });
    for (let i = 0; i < 90; i++) {
      add(g, 'circle', { cx: x + 5 + rand() * (w - 10), cy: y + 5 + rand() * (h - 10), r: 0.5 + rand() * 0.7, fill: rand() > 0.5 ? '#b8ae98' : '#efe9dc' });
    }
    add(g, 'path', { d: D`M ${x + 60} ${y + h - 2} Q ${x + 86} ${y + 84} ${x + 122} ${y + 90}`, fill: 'none', stroke: '#beb39c', 'stroke-width': 6, opacity: 0.55, 'stroke-dasharray': '3 2' });

    // Batch shed (corrugated, 3/4)
    const sx = x + 52;
    const sw = 64;
    const sTop = y + 26;
    const sBot = y + 62;
    const body = add(g, 'g', { filter: 'url(#ab-shadow)' });
    add(body, 'polygon', { points: pts([[sx + sw, sTop], [sx + sw + 9, sTop - 6], [sx + sw + 9, sBot - 6], [sx + sw, sBot]]), fill: '#8fa3b5', stroke: INK, 'stroke-width': 1.1, 'stroke-linejoin': 'round' });
    add(body, 'rect', { x: sx, y: sTop, width: sw, height: sBot - sTop, fill: '#bccad6', stroke: INK, 'stroke-width': 1.2 });
    let ribs = '';
    for (let xx = sx + 3; xx < sx + sw - 1; xx += 3.2) ribs += D`M ${xx} ${sTop + 1} V ${sBot - 1} `;
    add(body, 'path', { d: ribs, stroke: '#64748b', 'stroke-width': 0.6, opacity: 0.45 });
    add(body, 'polygon', { points: pts([[sx - 2.5, sTop + 0.5], [sx + sw + 2.5, sTop + 0.5], [sx + sw + 11.5, sTop - 6.5], [sx + 6.5, sTop - 6.5]]), fill: '#7d8d9c', stroke: INK, 'stroke-width': 1.1, 'stroke-linejoin': 'round' });
    for (let xx = sx + 2; xx < sx + sw + 2; xx += 5) add(body, 'line', { x1: xx, y1: sTop, x2: xx + 9, y2: sTop - 6, stroke: '#5c6b79', 'stroke-width': 0.6 });
    add(body, 'rect', { x: sx + 8, y: sTop + 11, width: 24, height: sBot - sTop - 11, fill: '#3f3f46', stroke: INK, 'stroke-width': 0.9 });
    add(body, 'rect', { x: sx + 38, y: sTop + 6, width: 20, height: 6, fill: '#cfeaf5', stroke: INK, 'stroke-width': 0.6 });

    // Conveyor up to the silo tops
    add(g, 'path', { d: D`M ${sx + 4} ${sTop - 2} L ${x + 43} ${y + 9} M ${sx + 6} ${sTop + 1.5} L ${x + 44} ${y + 12.5}`, stroke: '#475569', 'stroke-width': 1.4 });
    for (let t = 0.1; t < 1; t += 0.18) {
      const ax = sx + 4 + (x + 43 - sx - 4) * t;
      const ay = sTop - 2 + (y + 9 - sTop + 2) * t;
      add(g, 'line', { x1: ax, y1: ay, x2: ax + 2, y2: ay + 3.5, stroke: '#475569', 'stroke-width': 0.8 });
    }

    // Twin silver silos on legs
    for (const [sx0, lift] of [[x + 7, 0], [x + 28, 4]]) {
      const cx = sx0 + 9.5;
      const top = y + 12 - lift;
      add(g, 'ellipse', { cx: cx + 6, cy: y + 69, rx: 13, ry: 3, fill: '#1f2937', opacity: 0.18 });
      add(g, 'path', { d: D`M ${sx0 + 2} ${y + 53} L ${sx0 + 1} ${y + 68} M ${sx0 + 17} ${y + 53} L ${sx0 + 18} ${y + 68} M ${sx0 + 1.6} ${y + 62} L ${sx0 + 17.4} ${y + 62}`, stroke: '#64748b', 'stroke-width': 1.6 });
      add(g, 'polygon', { points: pts([[sx0, y + 52], [sx0 + 19, y + 52], [cx + 2.6, y + 61], [cx - 2.6, y + 61]]), fill: '#9aa8ba', stroke: INK, 'stroke-width': 1 });
      add(g, 'rect', { x: sx0, y: top, width: 19, height: y + 52 - top, fill: 'url(#ab-silo)', stroke: INK, 'stroke-width': 1.1 });
      for (let by = top + 9; by < y + 50; by += 9) add(g, 'line', { x1: sx0 + 0.6, y1: by, x2: sx0 + 18.4, y2: by, stroke: '#94a3b8', 'stroke-width': 0.9 });
      add(g, 'path', { d: D`M ${sx0} ${top} Q ${cx} ${top - 7.5} ${sx0 + 19} ${top} Z`, fill: '#e8edf3', stroke: INK, 'stroke-width': 1 });
      add(g, 'rect', { x: cx - 2, y: top - 6.8, width: 4, height: 3, fill: '#94a3b8', stroke: INK, 'stroke-width': 0.6 });
      add(g, 'rect', { x: sx0 + 3, y: top + 3, width: 2.4, height: y + 48 - top, fill: '#ffffff', opacity: 0.55 });
    }
    add(g, 'path', { d: D`M ${x + 44} ${y + 12} V ${y + 50} M ${x + 46.6} ${y + 12} V ${y + 50}`, stroke: '#475569', 'stroke-width': 0.7 });
    for (let ly = y + 15; ly < y + 50; ly += 3.2) add(g, 'line', { x1: x + 44, y1: ly, x2: x + 46.6, y2: ly, stroke: '#475569', 'stroke-width': 0.6 });

    // Aggregate pile
    const pcx = x + 76;
    const pcy = y + 71;
    add(g, 'path', { d: D`M ${pcx - 17} ${pcy} Q ${pcx - 7} ${pcy - 13} ${pcx + 1} ${pcy - 12.5} Q ${pcx + 10} ${pcy - 11.5} ${pcx + 19} ${pcy} Z`, fill: '#e2c690', stroke: '#a8874f', 'stroke-width': 0.9 });
    for (let i = 0; i < 14; i++) add(g, 'circle', { cx: pcx - 12 + rand() * 26, cy: pcy - 1.5 - rand() * 8, r: 0.6, fill: '#a8874f' });

    // Yard sign
    const sgx = x + 4;
    const sgy = y + 74;
    const sgw = 80;
    add(g, 'path', { d: D`M ${sgx + 10} ${sgy + 24} V ${sgy + 28} M ${sgx + sgw - 10} ${sgy + 24} V ${sgy + 28}`, stroke: '#5e3d1d', 'stroke-width': 1.8 });
    add(g, 'rect', { x: sgx + 1.4, y: sgy + 1.8, width: sgw, height: 24, rx: 3, fill: INK, opacity: 0.25 });
    add(g, 'rect', { x: sgx, y: sgy, width: sgw, height: 24, rx: 3, fill: '#fffaf0', stroke: '#c2410c', 'stroke-width': 1.5 });
    add(g, 'text', { x: sgx + 5, y: sgy + 8.6, fill: INK, 'font-size': 8.5, 'font-weight': 700, 'font-family': FONT_MONO }, p.lotCode || '');
    const nm = add(g, 'text', { x: sgx + sgw / 2, y: sgy + 20.4, 'text-anchor': 'middle', fill: '#7c2d12', 'font-size': 14, 'font-weight': 800, 'font-family': FONT_TITLE }, p.shortName);
    this.fitQueue.push([nm, sgw - 8]);

    drawMixer(g, x + 113, y + 97, 1);

    if (p.sewerNote) {
      add(g, 'rect', { x: x + 4, y: y + 101, width: w - 8, height: 12.5, rx: 3, fill: '#dcfce7', stroke: '#15803d', 'stroke-width': 1.1 });
      const note = add(g, 'text', { x: x + w / 2, y: y + 110.2, 'text-anchor': 'middle', fill: '#14532d', 'font-size': 8.5, 'font-weight': 700, 'font-family': FONT_UI }, `✓ ${p.sewerNote}`);
      this.fitQueue.push([note, w - 14]);
    }
  }

  // Lot 06: Civic Green with gravel paths, benches, flowerbeds, the Founders Gazebo and the pennant flagpole.
  buildCivicGreenParcel(svg, p) {
    const { x, y, w, h } = p;
    const g = add(svg, 'g', { class: 'parcel-civic', 'data-parcel-id': p.id, 'pointer-events': 'none' });
    const rand = seeded(1906);
    const clipId = `ab-lawn-${p.id}`;
    add(add(this.defs, 'clipPath', { id: clipId }), 'rect', { x: x + 1, y: y + 1, width: w - 2, height: h - 2, rx: 9 });
    add(g, 'rect', { x: x + 1, y: y + 1, width: w - 2, height: h - 2, rx: 9, fill: '#9fd46f', stroke: '#6fa84f', 'stroke-width': 1.2 });
    const stripes = add(g, 'g', { 'clip-path': `url(#${clipId})` });
    for (let xx = x + 12; xx < x + w; xx += 24) add(stripes, 'rect', { x: xx, y, width: 12, height: h, fill: '#b5e087', opacity: 0.5 });
    add(g, 'rect', { x: x + 4, y: y + 4, width: w - 8, height: h - 8, rx: 7, fill: 'none', stroke: '#fffaf0', 'stroke-width': 2.8, 'stroke-dasharray': '1.4 2.2' });
    add(g, 'rect', { x: x + 4, y: y + 4, width: w - 8, height: h - 8, rx: 7, fill: 'none', stroke: '#cdbf9f', 'stroke-width': 0.6 });

    const cx = x + w / 2;
    const deckY = y + h / 2 + 14;
    const paths = [
      D`M ${x + 4} ${deckY - 4} Q ${x + 50} ${deckY - 12} ${cx - 32} ${deckY - 3}`,
      D`M ${cx + 32} ${deckY - 3} Q ${x + w - 50} ${deckY - 12} ${x + w - 4} ${deckY - 4}`,
    ];
    for (const d of paths) add(g, 'path', { d, fill: 'none', stroke: '#cdb98e', 'stroke-width': 10, 'stroke-linecap': 'round' });
    for (const d of paths) add(g, 'path', { d, fill: 'none', stroke: '#efe3c4', 'stroke-width': 8, 'stroke-linecap': 'round' });
    add(g, 'ellipse', { cx, cy: deckY + 1, rx: 38, ry: 15, fill: '#efe3c4', stroke: '#cdb98e', 'stroke-width': 1.1 });
    for (let i = 0; i < 40; i++) {
      const a = rand() * Math.PI * 2;
      const k = Math.sqrt(rand());
      add(g, 'circle', { cx: cx + Math.cos(a) * 34 * k, cy: deckY + 1 + Math.sin(a) * 13 * k, r: 0.5, fill: '#bfa979' });
    }

    for (const [fx, fy, rx, ry] of [[x + 30, y + h - 19, 16, 7], [x + w - 34, y + h - 19, 16, 7], [x + 40, y + 24, 14, 6]]) {
      add(g, 'ellipse', { cx: fx, cy: fy, rx: rx + 1.6, ry: ry + 1.6, fill: '#8a5a32', stroke: '#6b4423', 'stroke-width': 0.8 });
      add(g, 'ellipse', { cx: fx, cy: fy - 0.6, rx, ry, fill: '#5b3a1f' });
      drawFlowers(g, fx, fy - 1, rand, 14, rx * 1.05);
    }

    // Sign in the Act 3 lot-sign colours
    const sw = 78;
    const sx = x + w - sw - 6;
    const sy = y + 6;
    add(g, 'path', { d: D`M ${sx + 12} ${sy + 31} V ${sy + 35} M ${sx + sw - 12} ${sy + 31} V ${sy + 35}`, stroke: '#5e3d1d', 'stroke-width': 1.8 });
    add(g, 'rect', { x: sx + 1.4, y: sy + 1.8, width: sw, height: 31, rx: 4, fill: INK, opacity: 0.25 });
    add(g, 'rect', { x: sx, y: sy, width: sw, height: 31, rx: 4, fill: '#174c49', stroke: '#e2b657', 'stroke-width': 1.5 });
    add(g, 'text', { x: sx + sw / 2, y: sy + 9, 'text-anchor': 'middle', fill: '#e2b657', 'font-size': 8.5, 'font-weight': 700, 'font-family': FONT_MONO }, p.lotCode || '');
    const nm = add(g, 'text', { x: sx + sw / 2, y: sy + 20.5, 'text-anchor': 'middle', fill: '#fff6d4', 'font-size': 12.5, 'font-weight': 800, 'font-family': FONT_TITLE }, p.shortName);
    this.fitQueue.push([nm, sw - 8]);
    const tagline = add(g, 'text', { x: sx + sw / 2, y: sy + 28, 'text-anchor': 'middle', fill: '#cfe7d9', 'font-size': 7.5, 'font-style': 'italic', 'font-family': FONT_STORY }, 'A Very Orderly Town');
    this.fitQueue.push([tagline, sw - 8]);

    // Back-to-front: corner pine, flagpole, gazebo, benches, aspen
    drawPine(g, x + 13, y + 46, 0.74, 1);
    this.drawFlagpole(g, cx - 40, deckY - 20);
    this.drawGazebo(g, cx, deckY);
    for (const [dx, dy] of [[-30, 22], [0, 25], [30, 22]]) this.drawBench(g, cx + dx, deckY + dy);
    drawLeafTree(g, x + w - 8, y + h - 23, 0.68, 'golden');
  }

  drawFlagpole(parent, x, y) {
    add(parent, 'ellipse', { cx: x + 3, cy: y + 1, rx: 5, ry: 1.6, fill: '#1e3a1e', opacity: 0.25 });
    add(parent, 'rect', { x: x - 3.5, y: y - 2, width: 7, height: 3, rx: 1, fill: '#d6d3cc', stroke: INK, 'stroke-width': 0.6 });
    add(parent, 'line', { x1: x, y1: y - 1, x2: x, y2: y - 36, stroke: '#94a3b8', 'stroke-width': 1.7 });
    add(parent, 'line', { x1: x - 0.45, y1: y - 1, x2: x - 0.45, y2: y - 36, stroke: '#eef2f6', 'stroke-width': 0.5 });
    add(parent, 'circle', { cx: x, cy: y - 37.2, r: 1.9, fill: '#fbbf24', stroke: '#92400e', 'stroke-width': 0.6 });
    add(parent, 'path', { d: D`M ${x + 0.8} ${y - 35} Q ${x + 10} ${y - 34.2} ${x + 21} ${y - 30.4} Q ${x + 10} ${y - 29.6} ${x + 0.8} ${y - 25.8} Z`, fill: '#fbbf24', stroke: '#b45309', 'stroke-width': 0.8, 'stroke-linejoin': 'round' });
    add(parent, 'path', { d: D`M ${x + 3} ${y - 31.4} Q ${x + 7} ${y - 31.6} ${x + 11} ${y - 30.8}`, fill: 'none', stroke: '#fff7d6', 'stroke-width': 0.8 });
  }

  // White octagonal Founders Gazebo with a red roof, red cupola and a gold finial.
  drawGazebo(parent, cx, by) {
    const g = add(parent, 'g', { class: 'alder-gazebo' });
    const oct = (r, ry, yy) => Array.from({ length: 8 }, (_, i) => {
      const a = Math.PI / 8 + (i * Math.PI) / 4;
      return [cx + Math.cos(a) * r, yy + Math.sin(a) * ry];
    });
    add(g, 'ellipse', { cx: cx + 6, cy: by + 5, rx: 27, ry: 10, fill: '#1e3a1e', opacity: 0.22 });
    const deck = oct(23, 9, by);
    add(g, 'polygon', { points: pts(deck.map(([px, py]) => [px, py + 4])), fill: '#d8cfc0', stroke: INK, 'stroke-width': 0.9, 'stroke-linejoin': 'round' });
    add(g, 'polygon', { points: pts(deck), fill: '#f6f0e4', stroke: INK, 'stroke-width': 1, 'stroke-linejoin': 'round' });
    add(g, 'rect', { x: cx - 6.5, y: by + 8, width: 13, height: 5.5, rx: 1, fill: '#ebe4d6', stroke: INK, 'stroke-width': 0.7 });
    add(g, 'line', { x1: cx - 6.5, y1: by + 10.7, x2: cx + 6.5, y2: by + 10.7, stroke: '#c9bfae', 'stroke-width': 0.6 });
    const postH = 23;
    const posts = oct(21, 8, by);
    const drawPost = ([px, py]) => {
      add(g, 'rect', { x: px - 1.2, y: py - postH, width: 2.4, height: postH, fill: '#ffffff', stroke: INK, 'stroke-width': 0.55 });
    };
    const rail = (i) => {
      const [ax, ay] = posts[i];
      const [bx, bby] = posts[(i + 1) % 8];
      add(g, 'line', { x1: ax, y1: ay - 6.5, x2: bx, y2: bby - 6.5, stroke: '#ffffff', 'stroke-width': 1.7 });
      add(g, 'line', { x1: ax, y1: ay - 6.5, x2: bx, y2: bby - 6.5, stroke: INK, 'stroke-width': 0.4, opacity: 0.6 });
      for (let t = 0.25; t < 1; t += 0.25) {
        const qx = ax + (bx - ax) * t;
        const qy = ay + (bby - ay) * t;
        add(g, 'line', { x1: qx, y1: qy - 6.5, x2: qx, y2: qy, stroke: '#ffffff', 'stroke-width': 0.8 });
      }
    };
    const backIx = [3, 4, 5, 6, 7];
    for (const i of backIx) drawPost(posts[i]);
    for (const i of [3, 4, 5, 6]) rail(i);
    for (const i of [7, 0, 2]) rail(i);
    for (const i of [0, 1, 2]) drawPost(posts[i]);

    const eaveY = by - postH;
    const eave = oct(27, 10.5, eaveY);
    const apex = [cx, eaveY - 17];
    const faces = eave.map((pt, i) => ({ a: pt, b: eave[(i + 1) % 8], mid: Math.PI / 8 + (i + 0.5) * (Math.PI / 4) }));
    faces.sort((f1, f2) => Math.sin(f1.mid) - Math.sin(f2.mid));
    for (const f of faces) {
      const lit = Math.cos(f.mid) < -0.2 ? 1.08 : Math.cos(f.mid) > 0.2 ? 0.78 : 0.92;
      add(g, 'polygon', { points: pts([apex, f.a, f.b]), fill: shade('#dc2626', lit), stroke: '#7f1d1d', 'stroke-width': 0.8, 'stroke-linejoin': 'round' });
    }
    add(g, 'polyline', { points: pts([eave[7], eave[0], eave[1], eave[2], eave[3], eave[4]]), fill: 'none', stroke: '#ffffff', 'stroke-width': 1.8, 'stroke-linejoin': 'round' });
    add(g, 'polyline', { points: pts([eave[7], eave[0], eave[1], eave[2], eave[3], eave[4]]), fill: 'none', stroke: INK, 'stroke-width': 0.5, 'stroke-linejoin': 'round', opacity: 0.6 });
    add(g, 'rect', { x: cx - 4.2, y: apex[1] - 6, width: 8.4, height: 6.6, fill: '#ffffff', stroke: INK, 'stroke-width': 0.7 });
    add(g, 'rect', { x: cx - 1.4, y: apex[1] - 4.6, width: 2.8, height: 3.6, fill: '#9cc6da' });
    add(g, 'polygon', { points: pts([[cx - 5.8, apex[1] - 5.6], [cx, apex[1] - 12], [cx + 5.8, apex[1] - 5.6]]), fill: '#dc2626', stroke: '#7f1d1d', 'stroke-width': 0.7, 'stroke-linejoin': 'round' });
    add(g, 'line', { x1: cx, y1: apex[1] - 12, x2: cx, y2: apex[1] - 15.5, stroke: '#a16207', 'stroke-width': 1 });
    add(g, 'circle', { cx, cy: apex[1] - 16.2, r: 1.5, fill: '#fbbf24', stroke: '#92400e', 'stroke-width': 0.5 });
  }

  drawBench(parent, x, y) {
    const g = add(parent, 'g', {});
    add(g, 'ellipse', { cx: x + 2, cy: y + 0.8, rx: 9.5, ry: 1.6, fill: '#1e3a1e', opacity: 0.22 });
    add(g, 'path', { d: D`M ${x - 6.5} ${y} V ${y - 4.6} M ${x + 6.5} ${y} V ${y - 4.6}`, stroke: '#3f3f46', 'stroke-width': 1.1 });
    add(g, 'rect', { x: x - 8.5, y: y - 5.6, width: 17, height: 2.4, rx: 0.6, fill: '#a0693a', stroke: '#5e3d1d', 'stroke-width': 0.6 });
    add(g, 'rect', { x: x - 8.5, y: y - 10.2, width: 17, height: 2, rx: 0.6, fill: '#b97a3f', stroke: '#5e3d1d', 'stroke-width': 0.5 });
    add(g, 'rect', { x: x - 8.5, y: y - 7.8, width: 17, height: 1.7, rx: 0.6, fill: '#b97a3f', stroke: '#5e3d1d', 'stroke-width': 0.5 });
    add(g, 'path', { d: D`M ${x - 8.8} ${y - 10.4} V ${y - 3.6} M ${x + 8.8} ${y - 10.4} V ${y - 3.6}`, stroke: '#3f3f46', 'stroke-width': 1.2 });
  }

  // Lot 08: Civic Parking with ticketed municipal sedans and polite meters.
  buildParkingParcel(svg, p) {
    const { x, y, w, h } = p;
    const g = add(svg, 'g', { class: 'parcel-lot', 'data-parcel-id': p.id, 'pointer-events': 'none' });
    const rand = seeded(808);
    add(g, 'rect', { x: x + 1.5, y: y + 2.5, width: w, height: h, rx: 6, fill: '#1f2937', opacity: 0.16 });
    add(g, 'rect', { x, y, width: w, height: h, rx: 6, fill: '#efe3c4', stroke: '#cdb98e', 'stroke-width': 1.2 });
    add(g, 'rect', { x: x + 3, y: y + 3, width: w - 6, height: h - 6, rx: 4, fill: '#7d848e' });
    for (let i = 0; i < 140; i++) {
      add(g, 'circle', { cx: x + 5 + rand() * (w - 10), cy: y + 5 + rand() * (h - 10), r: 0.45, fill: rand() > 0.5 ? '#6b7280' : '#959ba4' });
    }

    const cw = 118;
    add(g, 'rect', { x: x + 8.4, y: y + 8.8, width: cw, height: h - 14, rx: 5, fill: INK, opacity: 0.25 });
    add(g, 'rect', { x: x + 7, y: y + 7, width: cw, height: h - 14, rx: 5, fill: '#fffaf0', stroke: '#174c49', 'stroke-width': 1.5 });
    add(g, 'rect', { x: x + 13, y: y + 13, width: 25, height: 25, rx: 4, fill: '#1d4ed8', stroke: '#ffffff', 'stroke-width': 1.3 });
    add(g, 'text', { x: x + 25.5, y: y + 32, 'text-anchor': 'middle', fill: '#ffffff', 'font-size': 19, 'font-weight': 900, 'font-family': FONT_UI }, 'P');
    const nm = add(g, 'text', { x: x + 43, y: y + 23.5, fill: '#174c49', 'font-size': 12.5, 'font-weight': 800, 'font-family': FONT_TITLE }, p.shortName);
    this.fitQueue.push([nm, cw - 40]);
    const limit = (String(p.name || '').match(/\(([^)]+)\)/) || [])[1] || '';
    if (limit) add(g, 'text', { x: x + 43, y: y + 36, fill: '#b91c1c', 'font-size': 10.5, 'font-weight': 700, 'font-family': FONT_UI }, limit);
    add(g, 'line', { x1: x + 13, y1: y + 45, x2: x + cw + 1, y2: y + 45, stroke: '#d6c7a6', 'stroke-width': 0.8 });
    add(g, 'text', { x: x + 13, y: y + 57, fill: INK, 'font-size': 9.5, 'font-weight': 700, 'font-family': FONT_MONO }, p.lotCode || '');
    add(g, 'text', { x: x + cw + 1, y: y + 57, 'text-anchor': 'end', fill: '#64748b', 'font-size': 8, 'font-style': 'italic', 'font-family': FONT_STORY }, 'permits only');

    const sx0 = x + 134;
    const stall = 24;
    const n = Math.max(0, Math.floor((x + w - 6 - sx0) / stall));
    const top0 = y + 6;
    const mid = y + h / 2;
    const bot1 = y + h - 6;
    let lines = '';
    for (let i = 0; i <= n; i++) {
      const lx = sx0 + i * stall;
      lines += D`M ${lx} ${top0} V ${mid - 2.5} M ${lx} ${mid + 2.5} V ${bot1} `;
    }
    lines += D`M ${sx0} ${mid - 1.2} H ${sx0 + n * stall} M ${sx0} ${mid + 1.2} H ${sx0 + n * stall}`;
    add(g, 'path', { d: lines, stroke: '#f8fafc', 'stroke-width': 1.3, opacity: 0.9 });
    const colors = ['#f8fafc', '#dbeafe', '#e5e7eb', '#fef3c7', '#d1fae5', '#ede9fe'];
    const topCars = [0, 1, 3, 5, 6, 8];
    const botCars = [1, 2, 4, 7, 9, 10];
    let k = 0;
    for (const i of topCars) if (i < n) drawTopCar(g, sx0 + i * stall + stall / 2, (top0 + mid) / 2, colors[k++ % colors.length], 180, true);
    for (const i of botCars) if (i < n) drawTopCar(g, sx0 + i * stall + stall / 2, (mid + bot1) / 2, colors[k++ % colors.length], 0, true);
    for (let i = 0; i < n; i++) {
      const mx = sx0 + i * stall + stall / 2;
      add(g, 'line', { x1: mx, y1: y + 1.5, x2: mx, y2: y - 5, stroke: '#52525b', 'stroke-width': 1 });
      add(g, 'rect', { x: mx - 1.9, y: y - 9.4, width: 3.8, height: 4.8, rx: 1.5, fill: '#9ca3af', stroke: '#3f3f46', 'stroke-width': 0.6 });
      add(g, 'rect', { x: mx - 1.1, y: y - 8.4, width: 2.2, height: 1.6, fill: topCars.includes(i) ? '#dc2626' : '#e5e7eb' });
    }
  }

  // Lot 19: Tri-County Metal & Salvage, corrugated shed and bundles of 4x8 steel plate.
  buildIndustrialParcel(svg, p) {
    const { x, y, w, h } = p;
    const g = add(svg, 'g', { class: 'parcel-industrial', 'data-parcel-id': p.id, 'pointer-events': 'none' });
    const rand = seeded(1919);
    add(g, 'rect', { x: x + 1, y: y + 1, width: w - 2, height: h - 2, rx: 6, fill: '#d3cab8', stroke: '#9a8f78', 'stroke-width': 1.2 });
    for (let i = 0; i < 110; i++) {
      add(g, 'circle', { cx: x + 5 + rand() * (w - 10), cy: y + 5 + rand() * (h - 10), r: 0.5 + rand() * 0.6, fill: rand() > 0.5 ? '#ada38f' : '#e6dfd0' });
    }
    add(g, 'rect', { x: x + 3.5, y: y + 3.5, width: w - 7, height: h - 7, rx: 4, fill: 'none', stroke: '#8b96a3', 'stroke-width': 1, 'stroke-dasharray': '2.2 1.4' });
    for (let px = x + 6; px < x + w - 4; px += 22) {
      add(g, 'circle', { cx: px, cy: y + 3.5, r: 1.2, fill: '#64748b' });
      add(g, 'circle', { cx: px, cy: y + h - 3.5, r: 1.2, fill: '#64748b' });
    }

    const fx = x + 7;
    const fw = 112;
    const fR = fx + fw;
    const sideW = 8;
    const rise = 5;
    const fTop = y + 18;
    const fBot = y + h - 5;
    const eave = y + 19;
    const ridge = y + 5;
    const body = add(g, 'g', { filter: 'url(#ab-shadow)' });
    add(body, 'polygon', { points: pts([[fR, fTop], [fR + sideW, fTop - rise], [fR + sideW, fBot - rise], [fR, fBot]]), fill: '#8195a8', stroke: INK, 'stroke-width': 1.1, 'stroke-linejoin': 'round' });
    add(body, 'rect', { x: fx, y: fTop, width: fw, height: fBot - fTop, fill: '#b7c4d1', stroke: INK, 'stroke-width': 1.3 });
    let ribs = '';
    for (let xx = fx + 3; xx < fR - 1; xx += 3.2) ribs += D`M ${xx} ${fTop + 1} V ${fBot - 1} `;
    add(body, 'path', { d: ribs, stroke: '#5f7186', 'stroke-width': 0.6, opacity: 0.4 });
    add(body, 'polygon', { points: pts([[fR + 3, eave], [fR + 7, ridge + 1.5], [fR + sideW + 2, fTop - rise + 1]]), fill: '#7387a0', stroke: INK, 'stroke-width': 0.9, 'stroke-linejoin': 'round' });
    add(body, 'polygon', { points: pts([[fx - 3, eave], [fR + 3, eave], [fR + 7, ridge], [fx + 1, ridge]]), fill: '#a4603f', stroke: INK, 'stroke-width': 1.2, 'stroke-linejoin': 'round' });
    for (let xx = fx; xx < fR + 2; xx += 4.4) add(body, 'line', { x1: xx, y1: eave - 0.6, x2: xx + 4, y2: ridge + 0.6, stroke: '#7c4429', 'stroke-width': 0.7 });
    add(body, 'line', { x1: fx - 3, y1: eave + 0.5, x2: fR + 3, y2: eave + 0.5, stroke: '#6b3a23', 'stroke-width': 2.2, 'stroke-linecap': 'round' });

    const sb = { x: fx + 5, y: fTop + 3, w: fw - 10, h: 23 };
    add(body, 'rect', { x: sb.x, y: sb.y, width: sb.w, height: sb.h, rx: 3, fill: '#1e3a5f', stroke: '#e2e8f0', 'stroke-width': 1.3 });
    const nm = add(body, 'text', { x: sb.x + sb.w / 2, y: sb.y + 11.8, 'text-anchor': 'middle', fill: '#fff6d4', 'font-size': 12.5, 'font-weight': 800, 'font-family': FONT_TITLE }, p.shortName);
    this.fitQueue.push([nm, sb.w - 8]);
    const sub = add(body, 'text', { x: sb.x + sb.w / 2, y: sb.y + 20, 'text-anchor': 'middle', fill: '#bfdbfe', 'font-size': 8, 'font-weight': 700, 'font-family': FONT_UI }, 'Steel & Salvage Yard');
    this.fitQueue.push([sub, sb.w - 8]);
    add(body, 'rect', { x: fx + 5, y: fBot - 15, width: 38, height: 11, rx: 2, fill: '#fffaf0', stroke: '#1e3a5f', 'stroke-width': 1 });
    const lot = add(body, 'text', { x: fx + 24, y: fBot - 6.8, 'text-anchor': 'middle', fill: INK, 'font-size': 8.5, 'font-weight': 700, 'font-family': FONT_MONO }, p.lotCode || '');
    this.fitQueue.push([lot, 34]);
    const bayX = fx + 50;
    const bayW = fw - 56;
    const bayTop = sb.y + sb.h + 3;
    add(body, 'rect', { x: bayX, y: bayTop, width: bayW, height: fBot - bayTop, fill: '#374151', stroke: INK, 'stroke-width': 0.9 });
    for (let i = 0; i < 4; i++) add(body, 'rect', { x: bayX + 6, y: fBot - 3 - i * 2.4, width: bayW - 12, height: 2, fill: i % 2 ? '#94a3b8' : '#7b8a9c' });

    // Bundles of 4x8 plate on dunnage, orange straps
    const bundle = (bx, by, len, hgt) => {
      add(g, 'ellipse', { cx: bx + len / 2 + 4, cy: by + 1.6, rx: len / 2 + 6, ry: 2.6, fill: '#1f2937', opacity: 0.22 });
      add(g, 'rect', { x: bx + 3, y: by - 2, width: 3.6, height: 2.6, fill: '#7c4a1e' });
      add(g, 'rect', { x: bx + len - 6.6, y: by - 2, width: 3.6, height: 2.6, fill: '#7c4a1e' });
      const b0 = by - 2;
      add(g, 'polygon', { points: pts([[bx + len, b0 - hgt], [bx + len + 5, b0 - hgt - 4], [bx + len + 5, b0 - 4], [bx + len, b0]]), fill: '#64748b', stroke: INK, 'stroke-width': 0.8, 'stroke-linejoin': 'round' });
      add(g, 'polygon', { points: pts([[bx, b0 - hgt], [bx + len, b0 - hgt], [bx + len + 5, b0 - hgt - 4], [bx + 5, b0 - hgt - 4]]), fill: '#c3cfdb', stroke: INK, 'stroke-width': 0.8, 'stroke-linejoin': 'round' });
      add(g, 'rect', { x: bx, y: b0 - hgt, width: len, height: hgt, fill: '#8a99ab', stroke: INK, 'stroke-width': 0.9 });
      for (let yy = b0 - hgt + 1.6; yy < b0 - 0.5; yy += 1.6) add(g, 'line', { x1: bx + 0.6, y1: yy, x2: bx + len - 0.6, y2: yy, stroke: '#cbd5e1', 'stroke-width': 0.45 });
      for (const t of [0.24, 0.72]) {
        const sx = bx + len * t;
        add(g, 'rect', { x: sx, y: b0 - hgt, width: 2.2, height: hgt, fill: '#f97316' });
        add(g, 'polygon', { points: pts([[sx, b0 - hgt], [sx + 2.2, b0 - hgt], [sx + 7.2, b0 - hgt - 4], [sx + 5, b0 - hgt - 4]]), fill: '#fb923c' });
      }
    };
    const yard = fR + sideW + 6;
    bundle(yard + 2, y + h - 8, 30, 8);
    bundle(yard + 4, y + h - 19, 27, 6);
    bundle(yard + 40, y + h - 9, 30, 7);

    const signX = x + w - 30;
    add(g, 'line', { x1: signX + 14, y1: y + 34, x2: signX + 14, y2: y + 46, stroke: '#5e3d1d', 'stroke-width': 1.6 });
    add(g, 'rect', { x: signX, y: y + 12, width: 26, height: 22, rx: 2.5, fill: '#fffaf0', stroke: '#1e3a5f', 'stroke-width': 1.1 });
    const s1 = add(g, 'text', { x: signX + 13, y: y + 21, 'text-anchor': 'middle', fill: '#1e3a5f', 'font-size': 7.5, 'font-weight': 800, 'font-family': FONT_UI }, '4×8 PLATE');
    const s2 = add(g, 'text', { x: signX + 13, y: y + 30, 'text-anchor': 'middle', fill: '#15803d', 'font-size': 7, 'font-weight': 800, 'font-family': FONT_UI }, 'IN STOCK');
    this.fitQueue.push([s1, 23], [s2, 23]);
  }

  // ---------- Tourism Council ribbon and the map frame ----------

  buildBanner(svg, width) {
    const cx = width / 2;
    const x0 = cx - 372;
    const x1 = cx + 372;
    const g = add(svg, 'g', { class: 'tourist-banner', 'pointer-events': 'none' });
    const tail = (edge, dir) => {
      const inner = edge + dir * -16;
      const outer = edge + dir * 50;
      add(g, 'polygon', { points: pts([[inner, 20], [outer, 20], [outer - dir * 15, 41], [outer, 62], [inner, 62]]), fill: '#991b1b', stroke: '#7f1d1d', 'stroke-width': 1.4, 'stroke-linejoin': 'round' });
      add(g, 'path', { d: D`M ${outer - dir * 3} 24 L ${outer - dir * 13} 41 L ${outer - dir * 3} 58`, fill: 'none', stroke: '#fca5a5', 'stroke-width': 0.9, 'stroke-dasharray': '3 2.4' });
      add(g, 'polygon', { points: pts([[edge, 58], [inner, 62], [inner, 54]]), fill: '#5f1212' });
    };
    tail(x0, -1);
    tail(x1, 1);
    add(g, 'path', { d: D`M ${x0} 12 Q ${cx} 4 ${x1} 12 L ${x1} 58 Q ${cx} 50 ${x0} 58 Z`, fill: 'url(#ab-ribbon)', stroke: '#fde68a', 'stroke-width': 2.2, filter: 'url(#ab-soft)' });
    add(g, 'path', { d: D`M ${x0 + 5} 16 Q ${cx} 8.2 ${x1 - 5} 16 M ${x0 + 5} 54 Q ${cx} 46.2 ${x1 - 5} 54`, fill: 'none', stroke: '#fecaca', 'stroke-width': 1, 'stroke-dasharray': '4 3', opacity: 0.9 });
    const town = String(this.mapData.townName || 'Alder Bend').toUpperCase();
    add(g, 'text', {
      x: cx, y: 31.5, 'text-anchor': 'middle', fill: '#fff8e1', 'font-size': 21, 'font-weight': 800,
      'font-family': FONT_TITLE, 'letter-spacing': '0.06em', stroke: '#7f1d1d', 'stroke-width': 3, 'paint-order': 'stroke', 'stroke-linejoin': 'round',
    }, `★  WELCOME TO ${town}!  ★`);
    add(g, 'text', {
      x: cx, y: 46.5, 'text-anchor': 'middle', fill: '#fde68a', 'font-size': 12.5, 'font-weight': 700,
      'font-family': FONT_UI, 'letter-spacing': '0.02em',
    }, `A Friendly Place to Grow Your Business! · ${this.mapData.countyName} Tourism Council`);
  }

  buildFrame(svg) {
    const { W, H } = this;
    const g = add(svg, 'g', { class: 'ab-frame', 'pointer-events': 'none' });
    add(g, 'path', { d: `M 0 0 H ${W} V ${H} H 0 Z ${roundRectPath(5, 5, W - 10, H - 10, 9)}`, fill: '#fbf1d4', 'fill-rule': 'evenodd' });
    add(g, 'path', { d: roundRectPath(5, 5, W - 10, H - 10, 9), fill: 'none', stroke: '#8a6a3c', 'stroke-width': 1.2 });
    add(g, 'path', { d: roundRectPath(8, 8, W - 16, H - 16, 7), fill: 'none', stroke: '#b08d57', 'stroke-width': 0.8, opacity: 0.8 });
  }

  // ---------- Live state ----------

  // Alias kept for callers that use the older name; main.js calls render().
  update(state, engine) {
    this.render(state, engine);
  }

  render(state, engine) {
    this.lastState = state;
    this.lastEngine = engine;
    if (this.fitQueue.length) this.applyFits();
    const selectedRow = engine.getRow(state.selectedFormId);
    const targetOfficeId = selectedRow && !selectedRow.voided && !selectedRow.accidentalApproved && !selectedRow.isCitation && !selectedRow.isTax
      ? selectedRow.office
      : null;
    const stage = engine.getStage();
    const hasMetCheck = typeof engine.hasMetClerk === 'function';

    for (const [officeId, refs] of this.officeGroups.entries()) {
      const office = engine.data.offices[officeId];
      if (!office) continue;
      const open = engine.isOfficeOpen(officeId);
      const isSelected = state.selectedOfficeId === officeId;
      const isTarget = targetOfficeId === officeId;
      const showClerk = hasMetCheck ? Boolean(engine.hasMetClerk(officeId)) : true;

      refs.g.classList.toggle('is-selected', isSelected);
      refs.g.classList.toggle('is-target', isTarget);
      refs.g.classList.toggle('is-open', open);
      refs.g.classList.toggle('is-closed', !open);
      refs.g.classList.toggle('is-color-coded', Boolean(stage.colorCodeClerks));

      const clerk = showClerk ? office.clerk : '';
      if (refs.clerkPill) refs.clerkPill.classList.toggle('hidden', !clerk);
      if (refs.clerkShown !== clerk) {
        refs.clerkTxt.textContent = clerk;
        refs.clerkShown = clerk;
        if (!fitText(refs.clerkTxt, refs.clerkMax)) this.fitQueue.push([refs.clerkTxt, refs.clerkMax]);
      }
      const hours = office.hours.label;
      if (refs.hoursShown !== hours) {
        refs.hoursTxt.textContent = hours;
        refs.hoursShown = hours;
        if (!fitText(refs.hoursTxt, refs.hoursMax)) this.fitQueue.push([refs.hoursTxt, refs.hoursMax]);
      }
      refs.statusDot.setAttribute('fill', open ? '#22c55e' : '#dc2626');
      refs.statusDot.setAttribute('stroke', open ? '#14532d' : '#7f1d1d');

      if (refs.isPostcard) {
        refs.g.style.setProperty('--clerk-color', office.clerkColor);
        refs.box.setAttribute('fill', stage.colorCodeClerks ? office.clerkColor : (isSelected ? '#dbeafe' : '#fffaf0'));
        if (refs.clerkBg) {
          refs.clerkBg.setAttribute('fill', stage.colorCodeClerks ? office.clerkColor : 'rgba(255, 250, 240, 0.93)');
        }
        continue;
      }

      if (stage.colorCodeClerks) refs.box.setAttribute('fill', office.clerkColor);
      else refs.box.setAttribute('fill', isSelected ? '#e8f2ff' : refs.baseFill);
      const fill = refs.box.getAttribute('fill');
      if (refs.fillShown !== fill) {
        refs.fillShown = fill;
        refs.side.setAttribute('fill', shade(fill, 0.82));
        refs.gable.setAttribute('fill', shade(fill, 0.74));
      }
    }

    // Assessor's cupola clock keeps the in-game time; the bronze monument always reads closing time.
    const hands = this.cupolaHands;
    if (hands && Number.isFinite(state.minute) && hands.last !== state.minute) {
      const a = clockHands(state.minute);
      hands.hour.setAttribute('transform', `rotate(${r2(a.hour)} ${r2(hands.cx)} ${r2(hands.cy)})`);
      hands.minute.setAttribute('transform', `rotate(${r2(a.minute)} ${r2(hands.cx)} ${r2(hands.cy)})`);
      hands.last = state.minute;
    }
    const mon = this.monument;
    if (mon && !mon.set) {
      const close = engine.data.offices?.[mon.officeId]?.hours?.close;
      if (Number.isFinite(close)) {
        const a = clockHands(close);
        mon.hour.setAttribute('transform', `rotate(${r2(a.hour)} ${r2(mon.cx)} ${r2(mon.cy)})`);
        mon.minute.setAttribute('transform', `rotate(${r2(a.minute)} ${r2(mon.cx)} ${r2(mon.cy)})`);
        mon.set = true;
      }
    }
  }
}
