// 16-bit procedural scared-friend bust portrait for Bay 2 puzzle bailouts.
// Draws crisp pixel art onto an offscreen 64x64 buffer and upscales with smoothing off.

const W = 64;
const H = 64;

const BAYER2 = [
  [0, 2],
  [3, 1],
];

function hexRgb(hex) {
  const n = parseInt(String(hex || '#d9a37c').replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function shadeRgb([r, g, b], f) {
  return [
    Math.max(0, Math.min(255, Math.round(r * f))),
    Math.max(0, Math.min(255, Math.round(g * f))),
    Math.max(0, Math.min(255, Math.round(b * f))),
  ];
}

class Buf64 {
  constructor() {
    this.data = new Uint8ClampedArray(W * H * 4);
  }

  px(x, y, col) {
    x |= 0;
    y |= 0;
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    const i = (y * W + x) << 2;
    this.data[i] = col[0];
    this.data[i + 1] = col[1];
    this.data[i + 2] = col[2];
    this.data[i + 3] = 255;
  }

  rect(x, y, w, h, col) {
    const x0 = Math.max(0, Math.round(x));
    const y0 = Math.max(0, Math.round(y));
    const x1 = Math.min(W, Math.round(x + w));
    const y1 = Math.min(H, Math.round(y + h));
    for (let py = y0; py < y1; py++) {
      for (let px = x0; px < x1; px++) this.px(px, py, col);
    }
  }

  ell(cx, cy, rx, ry, col) {
    const rx2 = Math.max(0.5, rx * rx);
    const ry2 = Math.max(0.5, ry * ry);
    for (let dy = -Math.ceil(ry); dy <= Math.ceil(ry); dy++) {
      for (let dx = -Math.ceil(rx); dx <= Math.ceil(rx); dx++) {
        if ((dx * dx) / rx2 + (dy * dy) / ry2 <= 1) this.px(Math.round(cx + dx), Math.round(cy + dy), col);
      }
    }
  }

  frameRect(x, y, w, h, col) {
    this.rect(x, y, w, 1, col);
    this.rect(x, y + h - 1, w, 1, col);
    this.rect(x, y, 1, h, col);
    this.rect(x + w - 1, y, 1, h, col);
  }
}

/** Draw a terrified friend peering past Harv at what is taking shape in Bay 2. */
export function paintFriendPortrait(canvas, look = {}) {
  if (!canvas || typeof canvas.getContext !== 'function') return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const b = new Buf64();
  const INK = [10, 13, 20];
  const WALL_DK = [19, 25, 38];
  const WALL = [30, 39, 58];
  const WALL_LT = [46, 61, 86];
  const TUNGSTEN = [235, 168, 92];
  const SWEAT = [132, 224, 236];
  const SWEAT_HI = [232, 252, 255];

  const skin = hexRgb(look.skin || '#d9a37c');
  const skinDark = shadeRgb(skin, 0.78);
  const skinLight = shadeRgb(skin, 1.14);
  const hair = hexRgb(look.hair || '#6b5a4a');
  const hairDark = shadeRgb(hair, 0.72);
  const shirt = hexRgb(look.shirt || '#486b58');
  const shirtDark = shadeRgb(shirt, 0.72);
  const shirtLight = shadeRgb(shirt, 1.24);

  // 1. Dark Bay 2 cinderblock corner behind him, warm shop lamp top-right rim
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const glow = Math.max(0, 1 - Math.hypot(x - 52, y - 10) / 48);
      const thr = (BAYER2[y & 1][x & 1] + 0.5) / 4;
      let col = glow > 0.62 + thr * 0.2 ? WALL_LT : glow > 0.25 + thr * 0.25 ? WALL : WALL_DK;
      if (y % 12 === 0 || (x + (Math.floor(y / 12) & 1) * 10) % 20 === 0) {
        if (Math.random() > 0.1) col = shadeRgb(col, 0.72);
      }
      b.px(x, y, col);
    }
  }
  b.frameRect(0, 0, W, H, INK);

  // Subtle amber shop bounce on top-right wall corner
  b.ell(53, 8, 7, 4, WALL_LT);
  b.rect(50, 5, 6, 2, TUNGSTEN);

  // 2. Hunched shoulders & collar (backing away slightly)
  b.ell(32, 60, 22, 14, INK);
  b.ell(32, 60, 20, 12, shirt);
  b.ell(37, 56, 12, 7, shirtLight);
  b.ell(22, 57, 9, 8, shirtDark);
  // Collar opening & undershirt
  b.rect(25, 43, 14, 7, INK);
  b.rect(26, 43, 12, 6, skinDark);
  b.rect(27, 49, 10, 4, [218, 214, 198]);
  b.rect(23, 47, 5, 6, shirtLight);
  b.rect(36, 47, 5, 6, shirtDark);

  // 3. Ears & head silhouette
  b.rect(17, 27, 4, 8, INK);
  b.rect(18, 28, 2, 6, skinDark);
  b.rect(43, 27, 4, 8, INK);
  b.rect(44, 28, 2, 6, skin);

  b.ell(32, 29, 13, 15, INK);
  b.ell(32, 29, 12, 14, skin);
  b.ell(36, 25, 6, 8, skinLight);
  b.ell(24, 34, 4, 7, skinDark);
  b.rect(26, 40, 12, 3, skinDark);

  // 4. Hair or cap pushed slightly back
  if (look.cap) {
    const cap = hexRgb(look.cap);
    const capDk = shadeRgb(cap, 0.72);
    const capLt = shadeRgb(cap, 1.2);
    b.ell(32, 16, 14, 7, INK);
    b.ell(32, 17, 12, 6, cap);
    b.rect(25, 13, 14, 4, capLt);
    b.rect(22, 19, 20, 2, capDk);
    b.rect(20, 20, 24, 2, INK);
    b.rect(21, 20, 22, 1, capDk);
    // Little hair tuft peeking at temples
    b.rect(20, 22, 2, 6, hair);
    b.rect(42, 22, 2, 6, hair);
  } else {
    b.ell(32, 17, 13, 7, INK);
    b.ell(32, 18, 12, 6, hair);
    b.rect(23, 14, 12, 3, shadeRgb(hair, 1.25));
    b.rect(20, 20, 3, 7, hairDark);
    b.rect(41, 20, 3, 7, hairDark);
  }

  // 5. Raised, terrified eyebrows & forehead worry lines
  b.rect(27, 21, 10, 1, skinDark);
  b.rect(24, 23, 5, 1, hairDark);
  b.rect(23, 24, 2, 1, hairDark);
  b.rect(35, 23, 5, 1, hairDark);
  b.rect(39, 24, 2, 1, hairDark);

  // 6. Wide-open whites of eyes staring anxiously toward the steel machine
  for (const ex of [26, 37]) {
    b.rect(ex - 3, 26, 7, 6, INK);
    b.rect(ex - 2, 27, 5, 4, [246, 248, 252]);
    // Pinpoint dark pupil shifted toward edge (looking at Harv & the bay)
    b.rect(ex + 1, 28, 2, 2, INK);
    b.px(ex + 1, 28, [255, 255, 255]);
  }

  if (look.glasses) {
    const frameCol = [66, 74, 92];
    b.frameRect(22, 26, 9, 6, frameCol);
    b.frameRect(33, 26, 9, 6, frameCol);
    b.rect(31, 28, 2, 1, frameCol);
    b.rect(20, 28, 2, 1, frameCol);
    b.rect(42, 28, 2, 1, frameCol);
  }

  // 7. Nose & tense open-grimace / dry-swallow mouth
  b.rect(31, 29, 2, 4, skinDark);
  b.rect(30, 32, 4, 2, skinLight);
  if (look.mustache) {
    b.rect(27, 34, 10, 3, hairDark);
    b.rect(28, 34, 8, 2, hair);
  }
  b.rect(27, 37, 10, 3, INK);
  b.rect(28, 38, 8, 1, [224, 218, 206]);

  // 8. Prominent 16-bit nervous sweat drops on temple
  b.rect(40, 21, 3, 4, INK);
  b.rect(41, 22, 1, 2, SWEAT);
  b.px(41, 22, SWEAT_HI);
  b.rect(20, 24, 2, 3, SWEAT);
  b.px(20, 24, SWEAT_HI);

  // Upscale crisply onto the target canvas
  if (typeof document !== 'undefined') {
    const off = document.createElement('canvas');
    off.width = W;
    off.height = H;
    const octx = off.getContext('2d');
    const img = octx.createImageData(W, H);
    img.data.set(b.data);
    octx.putImageData(img, 0, 0);
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(off, 0, 0, W, H, 0, 0, canvas.width, canvas.height);
    ctx.restore();
  }
}
