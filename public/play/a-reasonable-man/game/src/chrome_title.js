// 16-bit Retro Arcade Chrome Title Renderer ("A REASONABLE MAN")
// Chunky Contra / Airwolf armored military typography + military aviation wings & chevron crest,
// deep 9-step 3D pixel extrusion, 2x2 Bayer-dithered horizon chrome, and 15fps stepped 16-bit glint.

const W = 480;
const H = 198;

const BAYER2 = [
  [0, 2],
  [3, 1],
];

// Authentic 16-bit Genesis/SNES horizon-reflection chrome palette
const CHROME_BANDS = [
  { t: 0.00, rgb: [16, 26, 66] },    // deep midnight cobalt
  { t: 0.16, rgb: [38, 78, 142] },   // steel arcade blue
  { t: 0.30, rgb: [98, 172, 224] },  // icy sky cyan
  { t: 0.42, rgb: [218, 244, 255] }, // pale horizon mist
  { t: 0.47, rgb: [255, 255, 255] }, // blazing white sky lip
  { t: 0.50, rgb: [20, 12, 26] },    // razor-sharp black mountain horizon line
  { t: 0.55, rgb: [92, 28, 16] },    // dark burnt umber reflection
  { t: 0.66, rgb: [178, 56, 16] },   // deep sunset rust
  { t: 0.78, rgb: [238, 128, 24] },  // hot arcade orange
  { t: 0.90, rgb: [252, 206, 48] },  // molten sunrise gold
  { t: 1.00, rgb: [255, 248, 188] }, // bright gold bottom rim
];

// Armored military gunmetal-to-gold aviation wing palette
const WING_BANDS = [
  { t: 0.00, rgb: [24, 34, 64] },
  { t: 0.22, rgb: [72, 114, 162] },
  { t: 0.41, rgb: [196, 224, 246] },
  { t: 0.47, rgb: [255, 255, 255] },
  { t: 0.52, rgb: [26, 20, 32] },
  { t: 0.66, rgb: [122, 60, 30] },
  { t: 0.84, rgb: [218, 142, 38] },
  { t: 1.00, rgb: [254, 232, 126] },
];

// Chunkier armored Contra / Airwolf military block glyphs (thick stems, tight cuts, 45-deg chamfers)
const GLYPHS = {
  A: [
    [[0.18, 0], [0.82, 0], [1, 0.20], [1, 1], [0.64, 1], [0.64, 0.70], [0.36, 0.70], [0.36, 1], [0, 1], [0, 0.20]],
    { cut: true, pts: [[0.36, 0.26], [0.64, 0.26], [0.64, 0.48], [0.36, 0.48]] },
  ],
  R: [
    [[0, 0], [0.82, 0], [1, 0.16], [1, 0.48], [0.84, 0.60], [1, 1], [0.63, 1], [0.48, 0.64], [0.36, 0.64], [0.36, 1], [0, 1]],
    { cut: true, pts: [[0.36, 0.22], [0.64, 0.22], [0.64, 0.40], [0.36, 0.40]] },
  ],
  E: [
    [[0, 0], [1, 0], [1, 0.24], [0.38, 0.24], [0.38, 0.39], [0.88, 0.39], [0.88, 0.61], [0.38, 0.61], [0.38, 0.76], [1, 0.76], [1, 1], [0, 1]],
  ],
  S: [
    [
      [0.16, 0], [1, 0], [1, 0.24], [0.36, 0.24], [0.36, 0.38], [0.86, 0.38],
      [1, 0.54], [1, 0.84], [0.84, 1], [0, 1], [0, 0.76], [0.64, 0.76],
      [0.64, 0.62], [0.14, 0.62], [0, 0.46], [0, 0.16],
    ],
  ],
  O: [
    [[0.18, 0], [0.82, 0], [1, 0.18], [1, 0.82], [0.82, 1], [0.18, 1], [0, 0.82], [0, 0.18]],
    { cut: true, pts: [[0.36, 0.25], [0.64, 0.25], [0.64, 0.75], [0.36, 0.75]] },
  ],
  N: [
    [[0, 0], [0.38, 0], [0.64, 0.48], [0.64, 0], [1, 0], [1, 1], [0.62, 1], [0.36, 0.52], [0.36, 1], [0, 1]],
  ],
  B: [
    [
      [0, 0], [0.82, 0], [0.98, 0.16], [0.98, 0.38], [0.86, 0.49], [1, 0.60],
      [1, 0.84], [0.82, 1], [0, 1],
    ],
    { cut: true, pts: [[0.36, 0.21], [0.63, 0.21], [0.63, 0.39], [0.36, 0.39]] },
    { cut: true, pts: [[0.36, 0.61], [0.65, 0.61], [0.65, 0.79], [0.36, 0.79]] },
  ],
  L: [
    [[0, 0], [0.39, 0], [0.39, 0.74], [1, 0.74], [1, 1], [0, 1]],
  ],
  M: [
    // Heavy tank-armored military M
    [[0, 0], [0.36, 0], [0.50, 0.38], [0.64, 0], [1, 0], [1, 1], [0.67, 1], [0.67, 0.46], [0.55, 0.78], [0.45, 0.78], [0.33, 0.46], [0.33, 1], [0, 1]],
  ],
};

function samplePalette(bands, t, x, y) {
  const clamped = Math.max(0, Math.min(1, t));
  let i = 0;
  while (i < bands.length - 2 && clamped > bands[i + 1].t) i++;
  const a = bands[i];
  const b = bands[i + 1];
  const span = Math.max(0.0001, b.t - a.t);
  const frac = (clamped - a.t) / span;
  const threshold = (BAYER2[y & 1][x & 1] + 0.5) / 4;
  return frac > threshold ? b.rgb : a.rgb;
}

function fillPoly(ctx, pts, ox, oy, w, h, skewX) {
  ctx.beginPath();
  pts.forEach(([px, py], idx) => {
    const x = ox + px * w + (1 - py) * skewX;
    const y = oy + py * h;
    if (idx === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.closePath();
  ctx.fill();
}

function drawGlyph(ctx, ch, x, y, w, h, skewX) {
  const shapes = GLYPHS[ch];
  if (!shapes) return;
  for (const s of shapes) {
    if (Array.isArray(s)) {
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = '#ffffff';
      fillPoly(ctx, s, x, y, w, h, skewX);
    } else if (s.cut) {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = '#000000';
      fillPoly(ctx, s.pts, x, y, w, h, skewX);
    }
  }
  ctx.globalCompositeOperation = 'source-over';
}

function drawWordMask(ctx, text, centerX, y, glyphW, glyphH, gap, skewX, wideMap = {}) {
  const items = [...text].map((ch) => {
    if (ch === ' ') return { ch, w: Math.round(glyphW * 0.52) };
    const mul = wideMap[ch] || 1;
    return { ch, w: Math.round(glyphW * mul) };
  });
  const totalW = items.reduce((s, it) => s + it.w, 0) + gap * (items.length - 1);
  let curX = Math.round(centerX - totalW / 2);
  for (const it of items) {
    if (it.ch !== ' ') {
      drawGlyph(ctx, it.ch, curX, y, it.w, glyphH, skewX);
    }
    curX += it.w + gap;
  }
}

// Chunky Airwolf / Contra armored military aviation wings + central tactical crest backing
function drawMilitaryWingsMask(ctx) {
  ctx.fillStyle = '#ffffff';
  const cx = W / 2;

  // Armored center chevron crest/shield plate behind MAN (Airwolf insignia center)
  const crest = [
    [cx - 108, 86],
    [cx + 108, 86],
    [cx + 114, 152],
    [cx + 88, 168],
    [cx, 176],
    [cx - 88, 168],
    [cx - 114, 152],
  ];
  ctx.beginPath();
  crest.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
  ctx.closePath();
  ctx.fill();

  // Chunky stepped military pilot wings flaring left & right
  const drawSide = (dir) => {
    const innerX = cx + dir * 102;
    const blades = [
      // Heavy armored upper shoulder spar (Airwolf swept wing top)
      [
        [innerX - dir * 2, 84],
        [innerX + dir * 130, 62],
        [innerX + dir * 124, 78],
        [innerX + dir * 116, 86],
        [innerX + dir * 6, 105],
      ],
      // Chunky middle combat feather 1
      [
        [innerX + dir * 2, 108],
        [innerX + dir * 114, 92],
        [innerX + dir * 106, 108],
        [innerX + dir * 6, 124],
      ],
      // Chunky middle combat feather 2
      [
        [innerX + dir * 4, 127],
        [innerX + dir * 94, 116],
        [innerX + dir * 84, 132],
        [innerX + dir * 8, 142],
      ],
      // Lower tactical chevron winglet
      [
        [innerX + dir * 4, 145],
        [innerX + dir * 68, 138],
        [innerX + dir * 56, 153],
        [innerX + dir * 4, 158],
      ],
    ];
    for (const poly of blades) {
      ctx.beginPath();
      poly.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
      ctx.closePath();
      ctx.fill();
    }
  };
  drawSide(-1);
  drawSide(1);
}

function toHardMask(canvas) {
  const ctx = canvas.getContext('2d');
  const img = ctx.getImageData(0, 0, W, H).data;
  const mask = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) {
    mask[i] = img[i * 4 + 3] >= 120 ? 1 : 0;
  }
  return mask;
}

export class ChromeTitleRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.ctx.imageSmoothingEnabled = false;
    this.rafId = null;
    this.startTime = 0;
    this.lastQuantTick = -1;
    this.paused = false;
    this.reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || false;

    this.baseImageData = null;
    this.textMask = null;
    this.wingMask = null;
    this.buildStaticArtwork();
    this.renderFrame(this.reducedMotion ? 1.55 : 0);
  }

  buildStaticArtwork() {
    const wingC = document.createElement('canvas');
    wingC.width = W; wingC.height = H;
    drawMilitaryWingsMask(wingC.getContext('2d'));
    this.wingMask = toHardMask(wingC);

    const topC = document.createElement('canvas');
    topC.width = W; topC.height = H;
    // Chunkier "A REASONABLE" armored military header
    drawWordMask(topC.getContext('2d'), 'A REASONABLE', W / 2 - 2, 16, 28, 43, 4, 5, {
      A: 1.02, R: 1.0, E: 0.94, S: 0.96, O: 1.0, N: 1.0, B: 0.98, L: 0.88,
    });
    const topMask = toHardMask(topC);

    const manC = document.createElement('canvas');
    manC.width = W; manC.height = H;
    // Massive chunky armored "MAN" centerpiece
    drawWordMask(manC.getContext('2d'), 'MAN', W / 2 - 5, 72, 62, 90, 9, 9, {
      M: 1.24, A: 1.04, N: 1.02,
    });
    const manMask = toHardMask(manC);

    this.textMask = new Uint8Array(W * H);
    const combinedMask = new Uint8Array(W * H);
    for (let i = 0; i < W * H; i++) {
      if (topMask[i] || manMask[i]) this.textMask[i] = 1;
      if (this.textMask[i] || this.wingMask[i]) combinedMask[i] = 1;
    }

    const out = this.ctx.createImageData(W, H);
    const px = out.data;

    const setPx = (x, y, r, g, b, a = 255) => {
      if (x < 0 || x >= W || y < 0 || y >= H) return;
      const o = (y * W + x) * 4;
      px[o] = r; px[o + 1] = g; px[o + 2] = b; px[o + 3] = a;
    };

    // 1. Crisp 16-bit silhouette drop shadow
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        if (!combinedMask[y * W + x]) continue;
        setPx(x + 11, y + 13, 8, 6, 14, 215);
        setPx(x + 10, y + 12, 8, 6, 14, 220);
      }
    }

    // 2. Heavy 9-step 3D metallic block extrusion (pure 16-bit armored thickness!)
    const extrudeColors = [
      [12, 10, 22],
      [22, 18, 38],
      [36, 28, 54],
      [54, 34, 46],
      [82, 44, 32],
      [114, 58, 28],
      [148, 78, 30],
      [178, 104, 38],
      [208, 134, 50],
    ];
    for (let d = extrudeColors.length; d >= 1; d--) {
      const [er, eg, eb] = extrudeColors[extrudeColors.length - d];
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          if (!combinedMask[y * W + x]) continue;
          const nx = x + Math.round(d * 0.85);
          const ny = y + d;
          setPx(nx + 1, ny + 1, 10, 8, 16, 255);
          setPx(nx, ny, er, eg, eb, 255);
        }
      }
    }

    // 3. Hard 1px pixel ink border around entire winged emblem
    const outlineOffsets = [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]];
    for (let y = 1; y < H - 1; y++) {
      for (let x = 1; x < W - 1; x++) {
        if (!combinedMask[y * W + x]) continue;
        for (const [ox, oy] of outlineOffsets) {
          if (!combinedMask[(y + oy) * W + (x + ox)]) {
            setPx(x + ox, y + oy, 10, 8, 14, 255);
          }
        }
      }
    }

    // 4. Paint Military Aviation Wings & Chevron Shield with 16-bit Bayer-dithered gunmetal chrome
    for (let y = 1; y < H - 1; y++) {
      for (let x = 1; x < W - 1; x++) {
        if (!this.wingMask[y * W + x] || this.textMask[y * W + x]) continue;
        const isCenterCrest = Math.abs(x - W / 2) < 104 && y >= 86;
        const t = (y - 62) / 102;
        let [r, g, b] = samplePalette(WING_BANDS, t, x, y);
        if (isCenterCrest) {
          // Darker armored gunmetal crest backing behind MAN so chrome letters pop with maximum contrast!
          r = Math.round(r * 0.52);
          g = Math.round(g * 0.54);
          b = Math.round(b * 0.62);
        }
        const up = this.wingMask[(y - 1) * W + x];
        const dn = this.wingMask[(y + 1) * W + x];
        const lt = this.wingMask[y * W + (x - 1)];
        const rt = this.wingMask[y * W + (x + 1)];
        if (!up || !lt) {
          r = 248; g = 252; b = 255;
        } else if (!dn || !rt) {
          r = 22; g = 16; b = 28;
        }
        setPx(x, y, r, g, b, 255);
      }
    }

    // Bold 2px dark steel seam separating the letters from the armored crest behind MAN
    for (let y = 2; y < H - 2; y++) {
      for (let x = 2; x < W - 2; x++) {
        if (!this.textMask[y * W + x]) continue;
        for (const [ox, oy] of outlineOffsets) {
          if (!this.textMask[(y + oy) * W + (x + ox)]) {
            setPx(x + ox, y + oy, 12, 8, 16, 255);
          }
        }
      }
    }

    // 5. Paint chunky "A REASONABLE" & "MAN" faces with 2x2 Bayer horizon chrome + crisp 2px inner bevels
    const paintTextMask = (mask, yStart, yHeight) => {
      for (let y = 2; y < H - 2; y++) {
        for (let x = 2; x < W - 2; x++) {
          if (!mask[y * W + x]) continue;
          const wave = Math.sin((x / W) * Math.PI * 2) * 0.025;
          const t = (y - yStart) / yHeight + wave;
          let [r, g, b] = samplePalette(CHROME_BANDS, t, x, y);

          const up = mask[(y - 1) * W + x];
          const up2 = mask[(y - 2) * W + x];
          const dn = mask[(y + 1) * W + x];
          const lt = mask[y * W + (x - 1)];
          const rt = mask[y * W + (x + 1)];

          if (!up || !lt) {
            r = 255; g = 255; b = 255;
          } else if (!up2) {
            r = Math.min(255, r + 60); g = Math.min(255, g + 60); b = Math.min(255, b + 50);
          } else if (!dn || !rt) {
            r = 30; g = 16; b = 16;
          }
          setPx(x, y, r, g, b, 255);
        }
      }
    };

    paintTextMask(topMask, 16, 43);
    paintTextMask(manMask, 72, 90);

    // Armored rivets on the military wing mounts & lower chevron crest
    for (const [rx, ry] of [
      [W / 2 - 102, 96], [W / 2 - 102, 122], [W / 2 - 102, 148],
      [W / 2 + 102, 96], [W / 2 + 102, 122], [W / 2 + 102, 148],
      [W / 2, 169],
    ]) {
      setPx(rx, ry, 255, 250, 210, 255);
      setPx(rx + 1, ry, 224, 210, 150, 255);
      setPx(rx, ry + 1, 20, 14, 24, 255);
      setPx(rx + 1, ry + 1, 14, 10, 20, 255);
    }

    this.baseImageData = out;
  }

  // Crisp 16-bit stepped pixel starburst sun glint
  drawPixelGlint(cx, cy, radius, intensity) {
    if (intensity <= 0.08 || radius < 2) return;
    const ctx = this.ctx;
    // Quantize radius to chunky 2px retro steps
    const r = Math.max(2, Math.round(radius / 2) * 2);
    const diag = Math.round(r * 0.52);

    ctx.save();
    ctx.globalAlpha = Math.min(1, Math.round(intensity * 5) / 5);

    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(cx - r, cy - 1, r * 2 + 1, 3);
    ctx.fillRect(cx - 1, cy - r, 3, r * 2 + 1);

    for (let i = -diag; i <= diag; i += 2) {
      ctx.fillRect(cx + i, cy + i, 2, 2);
      ctx.fillRect(cx + i, cy - i, 2, 2);
    }

    const ir = Math.max(2, Math.round(r * 0.68));
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(cx - ir, cy, ir * 2 + 1, 1);
    ctx.fillRect(cx, cy - ir, 1, ir * 2 + 1);

    const core = Math.max(2, Math.round(r * 0.26));
    for (let dy = -core; dy <= core; dy++) {
      const span = core - Math.abs(dy);
      ctx.fillRect(cx - span, cy + dy, span * 2 + 1, 1);
    }
    ctx.restore();
  }

  renderFrame(elapsedSec) {
    // 15fps retro 16-bit hardware cadence for authentic console animation feel
    const qt = Math.floor(elapsedSec * 15) / 15;
    this.ctx.putImageData(this.baseImageData, 0, 0);

    // Chunky pixel-stepped diagonal chrome sheen sweep across letters & wings (0.45s -> 1.95s)
    if (qt >= 0.45 && qt <= 2.0) {
      const p = (qt - 0.45) / 1.55;
      const sweepX = Math.round((-70 + p * (W + 170)) / 4) * 4;
      const img = this.ctx.getImageData(0, 0, W, H);
      const data = img.data;
      for (let y = 12; y < 178; y++) {
        const lineCenter = sweepX - Math.round((y - 16) * 0.44);
        for (let dx = -16; dx <= 16; dx++) {
          const x = lineCenter + dx;
          if (x < 0 || x >= W) continue;
          const idx = y * W + x;
          if (!this.textMask[idx] && !this.wingMask[idx]) continue;
          const dist = Math.abs(dx);
          const boost = dist < 5 ? 196 : dist < 11 ? 110 : 48;
          const o = idx * 4;
          data[o] = Math.min(255, data[o] + boost);
          data[o + 1] = Math.min(255, data[o + 1] + Math.round(boost * 0.94));
          data[o + 2] = Math.min(255, data[o + 2] + Math.round(boost * 0.72));
        }
      }
      this.ctx.putImageData(img, 0, 0);
    }

    // Sun glint #1 off the top-right armored bevel of "MAN"
    if (qt >= 0.9) {
      const gt = qt - 0.9;
      let size = 0;
      let alpha = 0;
      if (gt < 0.45) {
        const k = gt / 0.45;
        size = 6 + k * 24;
        alpha = k;
      } else if (gt < 1.35) {
        const k = (gt - 0.45) / 0.9;
        size = 30 - k * 14;
        alpha = 1 - k * 0.42;
      } else {
        const pulse = 0.5 + 0.5 * Math.sin((gt - 1.35) * 2.2);
        size = 12 + pulse * 6;
        alpha = 0.45 + pulse * 0.30;
      }
      this.drawPixelGlint(340, 74, size, alpha);
    }

    // Sun glint #2 off the upper-right Airwolf military wing tip
    if (qt >= 1.3) {
      const gt2 = qt - 1.3;
      const k = Math.min(1, gt2 / 0.35);
      const decay = gt2 > 0.35 ? Math.max(0.35, 1 - (gt2 - 0.35) * 0.65) : 1;
      this.drawPixelGlint(462, 66, 4 + k * 15 * decay, k * decay);
    }
  }

  start() {
    this.stop();
    if (this.reducedMotion) {
      this.renderFrame(1.45);
      return;
    }
    this.startTime = performance.now();
    this.lastQuantTick = -1;
    const loop = (now) => {
      if (!this.paused) {
        const elapsedSec = (now - this.startTime) / 1000;
        const tick = Math.floor(elapsedSec * 15);
        if (tick !== this.lastQuantTick) {
          this.lastQuantTick = tick;
          this.renderFrame(elapsedSec);
        }
      }
      this.rafId = requestAnimationFrame(loop);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  setPaused(p) {
    this.paused = Boolean(p);
  }

  stop() {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }
}
