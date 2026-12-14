// Act 2 -> Act 3 dramatic slow roll-up bay door reveal cutscene.
// Renders a 16-bit SNES/Genesis low-angle threshold reveal inside Bay 2: diesel ignition,
// rotating amber beacon, slow rattling corrugated door rise, volumetric Bayer sunbeams across
// the floor, Alder Bend silhouetted against morning peaks, and the custom-built machine creeping out.

const CW = 384;
const CH = 216;

const BAYER2 = [
  [0, 2],
  [3, 1],
];

const C = {
  ink: [10, 13, 20],
  wallDk: [18, 22, 34],
  wall: [30, 38, 56],
  wallLt: [46, 58, 82],
  mortar: [12, 15, 24],
  floorDk: [16, 20, 30],
  floor: [32, 40, 54],
  floorLt: [52, 63, 82],
  doorDk: [25, 31, 43],
  door: [44, 54, 72],
  doorHi: [70, 84, 108],
  lipYel: [232, 184, 58],
  chest: [143, 45, 36],
  chestLt: [185, 68, 55],
  sky0: [70, 37, 44],
  sky1: [112, 52, 47],
  sky2: [162, 74, 42],
  sky3: [212, 118, 62],
  sky4: [242, 174, 96],
  sky5: [252, 222, 146],
  sun: [255, 248, 218],
  peak: [60, 70, 96],
  peakShade: [40, 48, 68],
  snow: [238, 232, 214],
  pine: [32, 46, 38],
  pineDk: [20, 30, 25],
  townSilhouette: [42, 49, 64],
  townLit: [88, 76, 66],
  road: [84, 79, 72],
  gravel: [138, 125, 98],
  steelDk: [34, 42, 56],
  steel: [68, 82, 102],
  steelLt: [124, 142, 168],
  steelEdge: [224, 214, 188],
  oxide: [118, 70, 46],
  oxideLt: [152, 94, 62],
  rubber: [20, 22, 26],
  amber: [255, 186, 64],
  gold: [255, 232, 150],
  smoke: [142, 152, 164],
  smokeLt: [206, 198, 182],
};

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0 || 1), 0, 1);
  return t * t * (3 - 2 * t);
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = String(text);
  return node;
}

class FrameBuf {
  constructor() {
    this.data = new Uint8ClampedArray(CW * CH * 4);
    this.off = null;
    this.octx = null;
    this.img = null;
  }

  clear() {
    this.data.fill(0);
  }

  px(x, y, col, a = 255) {
    x |= 0;
    y |= 0;
    if (x < 0 || y < 0 || x >= CW || y >= CH || a <= 0) return;
    const i = (y * CW + x) << 2;
    const d = this.data;
    if (a >= 255 || d[i + 3] === 0) {
      d[i] = col[0];
      d[i + 1] = col[1];
      d[i + 2] = col[2];
      d[i + 3] = 255;
      return;
    }
    const sa = a / 255;
    d[i] = Math.round(d[i] * (1 - sa) + col[0] * sa);
    d[i + 1] = Math.round(d[i + 1] * (1 - sa) + col[1] * sa);
    d[i + 2] = Math.round(d[i + 2] * (1 - sa) + col[2] * sa);
    d[i + 3] = 255;
  }

  rect(x, y, w, h, col, a = 255) {
    const x0 = Math.max(0, Math.round(x));
    const y0 = Math.max(0, Math.round(y));
    const x1 = Math.min(CW, Math.round(x + w));
    const y1 = Math.min(CH, Math.round(y + h));
    for (let py = y0; py < y1; py++) {
      for (let px = x0; px < x1; px++) this.px(px, py, col, a);
    }
  }

  poly(pts, colOrFn, a = 255) {
    let minY = CH;
    let maxY = 0;
    for (const [, py] of pts) {
      if (py < minY) minY = py;
      if (py > maxY) maxY = py;
    }
    const ya = Math.max(0, Math.floor(minY));
    const yb = Math.min(CH - 1, Math.ceil(maxY));
    const pick = typeof colOrFn === 'function' ? colOrFn : () => colOrFn;
    for (let py = ya; py <= yb; py++) {
      const sy = py + 0.5;
      const xs = [];
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const [x1, y1] = pts[j];
        const [x2, y2] = pts[i];
        if ((y1 <= sy && y2 > sy) || (y2 <= sy && y1 > sy)) {
          xs.push(x1 + ((sy - y1) * (x2 - x1)) / (y2 - y1));
        }
      }
      xs.sort((u, v) => u - v);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const x0 = Math.max(0, Math.round(xs[k]));
        const x1 = Math.min(CW - 1, Math.round(xs[k + 1]));
        for (let px = x0; px <= x1; px++) {
          const out = pick(px, py);
          if (out) this.px(px, py, out, a);
        }
      }
    }
  }

  ell(cx, cy, rx, ry, col, a = 255) {
    const x0 = Math.max(0, Math.floor(cx - rx));
    const x1 = Math.min(CW - 1, Math.ceil(cx + rx));
    const y0 = Math.max(0, Math.floor(cy - ry));
    const y1 = Math.min(CH - 1, Math.ceil(cy + ry));
    const rx2 = Math.max(0.5, rx * rx);
    const ry2 = Math.max(0.5, ry * ry);
    for (let py = y0; py <= y1; py++) {
      const dy = py - cy;
      for (let px = x0; px <= x1; px++) {
        const dx = px - cx;
        if ((dx * dx) / rx2 + (dy * dy) / ry2 <= 1) this.px(px, py, col, a);
      }
    }
  }

  line(x0, y0, x1, y1, col, a = 255) {
    let ix0 = Math.round(x0);
    let iy0 = Math.round(y0);
    const ix1 = Math.round(x1);
    const iy1 = Math.round(y1);
    const dx = Math.abs(ix1 - ix0);
    const dy = -Math.abs(iy1 - iy0);
    const sx = ix0 < ix1 ? 1 : -1;
    const sy = iy0 < iy1 ? 1 : -1;
    let err = dx + dy;
    for (let guard = 0; guard < 1200; guard++) {
      this.px(ix0, iy0, col, a);
      if (ix0 === ix1 && iy0 === iy1) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; ix0 += sx; }
      if (e2 <= dx) { err += dx; iy0 += sy; }
    }
  }

  blitTo(ctx, targetW, targetH) {
    if (typeof document === 'undefined') return;
    if (!this.off) {
      this.off = document.createElement('canvas');
      this.off.width = CW;
      this.off.height = CH;
      this.octx = this.off.getContext('2d');
      this.img = this.octx.createImageData(CW, CH);
    }
    this.img.data.set(this.data);
    this.octx.putImageData(this.img, 0, 0);
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(this.off, 0, 0, CW, CH, 0, 0, targetW, targetH);
    ctx.restore();
  }
}

const DOOR_BOX = { x0: 42, x1: 342, yTop: 18, yFloor: 152 };

function drawOutsideStreet(b, sunLift) {
  const { x0, x1, yTop, yFloor } = DOOR_BOX;
  const skyStops = [C.sky0, C.sky1, C.sky2, C.sky3, C.sky4, C.sky5];
  const horizon = 122;

  // Dawn gradient sky
  for (let py = yTop; py < horizon; py++) {
    const t = clamp((py - yTop) / Math.max(1, horizon - yTop), 0, 0.9999) * (skyStops.length - 1);
    const i = Math.floor(t);
    const f = t - i;
    const row = BAYER2[py & 1];
    for (let px = x0; px < x1; px++) {
      const th = (row[px & 1] + 0.5) / 4;
      b.px(px, py, skyStops[Math.min(skyStops.length - 1, i + (f > th ? 1 : 0))]);
    }
  }

  // Morning sun cresting over Marrow County peaks
  const sunX = 162;
  const sunY = Math.round(108 - sunLift * 6);
  b.ell(sunX, sunY, 17, 17, C.sky5, 190);
  b.ell(sunX, sunY, 10, 10, C.sun, 255);

  // Far mountain ridge + snow caps
  const peaks = [
    [x0, horizon], [x0 + 28, 76], [x0 + 58, 92], [x0 + 96, 66], [x0 + 132, 88],
    [x0 + 168, 60], [x0 + 204, 86], [x0 + 244, 70], [x1, 90], [x1, horizon],
  ];
  b.poly(peaks, C.peak);
  b.poly([[x0 + 96, 66], [x0 + 92, 92], [x0 + 106, 95]], C.peakShade);
  b.poly([[x0 + 168, 60], [x0 + 161, 92], [x0 + 178, 96]], C.peakShade);
  b.poly([[x0 + 244, 70], [x0 + 238, 95], [x0 + 252, 96]], C.peakShade);
  for (const [px, py] of [[x0 + 28, 76], [x0 + 96, 66], [x0 + 168, 60], [x0 + 244, 70]]) {
    b.poly([[px, py], [px - 6, py + 7], [px + 5, py + 8]], C.snow);
  }

  // Water tower & Marrow Ready-Mix silo silhouette against horizon
  b.rect(x0 + 44, 86, 12, 10, C.townSilhouette);
  b.rect(x0 + 46, 96, 2, 16, C.townSilhouette);
  b.rect(x0 + 52, 96, 2, 16, C.townSilhouette);
  b.rect(x0 + 266, 78, 10, 32, C.townSilhouette);
  b.rect(x0 + 265, 76, 12, 2, C.peak);

  // Pine treeline + municipal roofs along Main St.
  b.rect(x0, horizon - 14, x1 - x0, 16, C.pine);
  for (let px = x0; px < x1; px += 3) {
    const h = 3 + ((px * 13) % 7);
    b.rect(px, horizon - 14 - h, 2, h + 4, C.pineDk);
  }
  const roofs = [
    [x0 + 24, 12, 16], [x0 + 62, 24, 14], [x0 + 114, 18, 18], [x0 + 188, 22, 15], [x0 + 224, 28, 20],
  ];
  for (const [rx, rw, rh] of roofs) {
    b.rect(rx, horizon - rh + 4, rw, rh, C.townSilhouette);
    b.rect(rx, horizon - rh + 4, rw, 2, C.townLit);
    b.rect(rx + 4, horizon - rh + 9, 4, 4, C.sky4);
  }

  // Sunlit Mill Rd & gravel apron outside the bay threshold
  b.rect(x0, horizon, x1 - x0, 12, C.road);
  b.rect(x0, horizon + 12, x1 - x0, yFloor - (horizon + 12), C.gravel);
  b.line(x0, horizon, x1 - 1, horizon, C.ink);
  b.line(x0, horizon + 12, x1 - 1, horizon + 12, C.peakShade);
}

function drawMachineSilhouette(b, { chassisArt, plowId, estatePlates, rollX, u, doorLift }) {
  // Backlit armored dozer slightly right of center looking past its right/front quarter
  const cx = Math.round(234 - rollX);
  const gy = 154;
  const shake = u > 0.14 ? Math.round(Math.sin(u * 140) * (u > 0.72 ? 1.4 : 0.7)) : 0;
  const by = gy + shake;
  const edge = doorLift > 0.1 ? C.gold : C.steelLt;

  // Ground shadow under tracks/tires
  b.ell(cx, gy + 3, 66, 6, C.ink, 210);

  // Running gear (tracks vs giant wheels)
  if (chassisArt === 'crawler') {
    b.rect(cx - 52, by - 22, 102, 22, C.ink);
    b.rect(cx - 50, by - 20, 98, 18, C.steelDk);
    b.line(cx - 48, by - 20, cx + 44, by - 20, edge, Math.round(80 + 150 * doorLift));
    for (let sx = cx - 44; sx <= cx + 38; sx += 12) b.ell(sx, by - 11, 5, 5, C.rubber);
  } else {
    for (const wx of [cx - 32, cx + 24]) {
      b.ell(wx, by - 14, 15, 15, C.ink);
      b.ell(wx, by - 14, 13, 13, C.rubber);
      b.ell(wx, by - 14, 7, 7, C.steelDk);
      b.ell(wx, by - 14, 3, 3, edge, Math.round(90 + 130 * doorLift));
    }
  }

  // Main armored casemate body
  const hull = [
    [cx - 54, by - 22], [cx - 48, by - 58], [cx - 10, by - 64],
    [cx + 42, by - 56], [cx + 50, by - 22],
  ];
  b.poly(hull, C.steelDk);
  b.poly([[cx - 48, by - 58], [cx - 10, by - 64], [cx + 42, by - 56], [cx + 42, by - 51], [cx - 46, by - 53]], C.steel);
  // Roof cab casemate
  const cab = [[cx - 28, by - 62], [cx - 22, by - 86], [cx + 12, by - 86], [cx + 20, by - 60]];
  b.poly(cab, C.steelDk);
  b.rect(cx - 24, by - 88, 38, 3, C.steel);
  b.line(cx - 24, by - 88, cx + 14, by - 88, edge, Math.round(120 + 135 * doorLift));

  // Twin exhaust stacks + dark diesel smoke
  for (const sx of [cx - 40, cx - 32]) {
    b.rect(sx, by - 94, 3, 34, C.ink);
    b.rect(sx + 1, by - 93, 1, 32, C.steel);
    if (u > 0.08) {
      const phase = ((u * 8) % 1);
      const col = doorLift > 0.35 ? C.smokeLt : C.smoke;
      b.ell(sx - Math.round(phase * 10), by - 98 - Math.round(phase * 14), 5, 4, col, 145);
      b.ell(sx - 5 - Math.round(phase * 18), by - 106 - Math.round(phase * 18), 7, 5, col, 105);
    }
  }

  // Welded estate steel patchwork plates on the flank & prow when present
  if (estatePlates > 0) {
    b.rect(cx - 40, by - 50, 56, 22, C.oxide);
    b.line(cx - 40, by - 50, cx + 16, by - 50, C.oxideLt, 220);
    b.line(cx - 40, by - 29, cx + 16, by - 29, C.ink, 255);
    b.line(cx - 40, by - 50, cx - 40, by - 29, C.ink, 255);
    if (estatePlates >= 3) {
      b.poly([[cx + 18, by - 52], [cx + 44, by - 46], [cx + 46, by - 26], [cx + 18, by - 26]], C.oxide);
      b.line(cx + 18, by - 52, cx + 44, by - 46, C.oxideLt, 230);
    }
  }

  // Heavy front plow / blade
  if (plowId === 'v_wedge') {
    b.poly([[cx + 42, by - 4], [cx + 52, by - 42], [cx + 76, by - 20], [cx + 68, by]], C.steelDk);
    b.line(cx + 52, by - 42, cx + 76, by - 20, edge, 235);
  } else if (plowId === 'loader_scoop') {
    b.poly([[cx + 42, by], [cx + 44, by - 46], [cx + 62, by - 44], [cx + 74, by - 10], [cx + 70, by]], C.steelDk);
    b.line(cx + 44, by - 46, cx + 62, by - 44, edge, 235);
  } else {
    b.poly([[cx + 44, by], [cx + 46, by - 40], [cx + 66, by - 38], [cx + 70, by]], C.steelDk);
    b.line(cx + 46, by - 40, cx + 66, by - 38, edge, 235);
  }

  // Outline crispness
  b.line(cx - 54, by - 22, cx - 48, by - 58, edge, Math.round(90 + 165 * doorLift));
  b.line(cx - 48, by - 58, cx - 10, by - 64, edge, Math.round(90 + 165 * doorLift));

  // Rotating roof beacon + bright twin headlight beams
  const bx = cx - 4;
  const byBeacon = by - 91;
  b.rect(bx - 2, byBeacon, 5, 4, C.amber);
  const sweep = Math.sin(u * 28);
  const beamW = Math.round(28 + Math.abs(sweep) * 38);
  b.ell(bx + Math.round(sweep * 24), byBeacon - 1, beamW, 6, C.amber, 55);
  b.ell(bx, byBeacon, 4, 4, C.gold, 210);

  // Headlight glow & cones reaching toward the bay door lip
  if (u > 0.06) {
    const hx = cx + 44;
    const hy = by - 46;
    b.ell(hx, hy, 4, 4, C.sun, 240);
    b.poly([[hx, hy - 2], [hx + 95, hy + 28], [hx + 95, hy - 8]], C.gold, 42);
  }
}

function drawCorrugatedDoor(b, doorLift, u) {
  const { x0, x1, yTop, yFloor } = DOOR_BOX;
  const bottomY = Math.round(yFloor - doorLift * (yFloor - yTop - 6));

  // Mechanical shutter jitter while climbing
  const jitter = doorLift > 0.02 && doorLift < 0.96 ? (Math.sin(u * 170) > 0.55 ? 1 : 0) : 0;
  const lipY = bottomY - jitter;

  if (lipY > yTop) {
    // Solid corrugated slats from header down to lipY
    for (let y = yTop; y < lipY - 5; y++) {
      const slat = (y + Math.round(doorLift * 110)) % 9;
      const col = slat < 2 ? C.doorHi : slat < 6 ? C.door : slat < 8 ? C.doorDk : C.ink;
      b.rect(x0, y, x1 - x0, 1, col);
    }
    // Vertical steel reinforcement mullions
    for (const mx of [x0 + 74, x0 + 150, x0 + 226]) {
      b.rect(mx, yTop, 2, Math.max(0, lipY - 5 - yTop), C.doorDk);
    }
    // Bottom hazard lip
    b.rect(x0, Math.max(yTop, lipY - 6), x1 - x0, 4, C.steelDk);
    for (let hx = x0 + 6; hx < x1 - 12; hx += 16) {
      b.rect(hx, Math.max(yTop, lipY - 5), 8, 2, C.lipYel);
    }
    b.rect(x0, Math.max(yTop, lipY - 2), x1 - x0, 3, C.ink);
  }

  // Coiling drum overhead grows thicker as door rolls up
  const drumH = Math.round(8 + doorLift * 9);
  b.rect(x0 - 4, yTop - 6, x1 - x0 + 8, drumH, C.doorDk);
  b.line(x0 - 4, yTop - 6 + drumH, x1 + 4, yTop - 6 + drumH, C.ink);
  b.rect(x1 + 3, yTop - 3, 7, 10, C.steel);
  // Hoist pull chain on right jamb (links animate downward while door rises)
  const linkShift = Math.round((u * 90) % 4);
  for (let cy = yTop + 4 + linkShift; cy < yFloor - 18; cy += 4) {
    b.px(x1 + 6, cy, C.steelLt);
    b.px(x1 + 6, cy + 1, C.steelDk);
  }
}

function drawSunbeamsAndDust(b, doorLift, u) {
  if (doorLift <= 0.02) return;
  const { x0, x1, yTop, yFloor } = DOOR_BOX;
  const lipY = Math.round(yFloor - doorLift * (yFloor - yTop - 6));
  const spread = Math.round(40 + doorLift * 70);
  const colLight = doorLift < 0.25 ? C.gold : C.sun;

  // Volumetric Bayer-dithered floor & air sunbeams spilling in under the rising door
  const poly = [
    [x0 + 4, lipY],
    [x1 - 4, lipY],
    [Math.min(CW - 1, x1 + spread), CH - 1],
    [Math.max(0, x0 - spread), CH - 1],
  ];
  b.poly(poly, (px, py) => {
    if (py < lipY) return null;
    const dist = clamp((py - lipY) / Math.max(18, CH - lipY), 0, 1);
    const edgeFade = 1 - Math.abs((px - CW / 2) / ((x1 - x0) * 0.55 + spread * dist));
    const strength = clamp((0.25 + doorLift * 0.65) * (1 - dist * 0.65) * clamp(edgeFade * 1.4, 0, 1), 0, 1);
    const th = (BAYER2[py & 1][px & 1] + 0.5) / 4;
    return strength > th ? colLight : null;
  }, 115);

  // Floating golden dust motes in the sunbeam
  for (let i = 0; i < 26; i++) {
    const px = Math.round(48 + ((i * 73 + Math.round(u * 40)) % 288));
    const py = Math.round(Math.max(lipY + 3, yFloor - 22 + ((i * 37) % 66)));
    if (py < CH - 6) b.px(px, py, C.sun, 210);
  }
}

function drawBayFraming(b, doorLift) {
  const { x0, x1, yTop, yFloor } = DOOR_BOX;
  const warm = doorLift * 0.6;

  // Dark Bay 2 interior concrete floor & cinderblock jamb walls framing the doorway
  for (let py = yFloor; py < CH; py++) {
    const t = (py - yFloor) / Math.max(1, CH - yFloor);
    const row = BAYER2[py & 1];
    for (let px = 0; px < CW; px++) {
      const th = (row[px & 1] + 0.5) / 4;
      const inGap = px > x0 - 16 && px < x1 + 16;
      const lvl = clamp(t * 0.65 + (inGap ? warm * 0.55 : 0), 0, 1);
      b.px(px, py, lvl > 0.62 + th * 0.2 ? C.floorLt : lvl > 0.25 + th * 0.25 ? C.floor : C.floorDk);
    }
  }
  b.line(0, yFloor, CW - 1, yFloor, C.ink);

  // Side jamb walls + header lintel
  b.rect(0, 0, x0, yFloor, C.wallDk);
  b.rect(x1, 0, CW - x1, yFloor, C.wallDk);
  b.rect(0, 0, CW, yTop, C.wallDk);

  for (let y = 0; y < yFloor; y += 14) {
    b.line(0, y, x0 - 1, y, C.mortar);
    b.line(x1, y, CW - 1, y, C.mortar);
  }
  b.rect(x0 - 4, yTop, 4, yFloor - yTop, C.steelDk);
  b.rect(x1, yTop, 4, yFloor - yTop, C.steelDk);
  b.line(x0 - 1, yTop, x0 - 1, yFloor, C.ink);
  b.line(x1, yTop, x1, yFloor, C.ink);

  // Foreground red chest corner on left bay wall
  b.rect(2, 118, 22, 54, C.chest);
  b.rect(2, 118, 22, 6, C.chestLt);
  b.line(24, 118, 24, 172, C.ink);
  for (const dy of [129, 141, 153]) b.rect(4, dy, 17, 7, C.wallDk);
}

/**
 * Play the dramatic slow roll-up bay door cutscene and call `onDone()` when morning light fills the bay.
 */
export function runBayDoorReveal(root, {
  spec = {},
  buildInfo = {},
  reduced = false,
  fast = false,
  audio = null,
  onDone,
} = {}) {
  const cfg = spec.doorCutscene || {};
  const totalMs = fast ? 1250 : reduced ? 900 : 5200;

  const overlay = el('div', 'ws-door-cutscene');
  overlay.setAttribute('aria-label', cfg.eyebrow || 'Bay door opening');

  const stage = el('div', 'ws-cutscene-stage');
  const canvas = document.createElement('canvas');
  canvas.className = 'ws-cutscene-canvas';
  canvas.width = CW;
  canvas.height = CH;

  const topBar = el('div', 'ws-cutscene-top');
  const tagText = (buildInfo.friendsLost || 0) > 0
    ? String(buildInfo.friendsLost === 1 ? cfg.friendsLostTag : cfg.friendsLostPluralTag || '{n} FRIENDSHIPS LEFT BEHIND')
      .replace('{n}', String(buildInfo.friendsLost))
    : String(cfg.soloTag || 'BUILT SOLO · ALL {total} FRIENDSHIPS INTACT')
      .replace('{total}', String(buildInfo.friendsTotal || 5));
  topBar.append(
    el('span', 'ws-cutscene-eyebrow', `${cfg.eyebrow || 'LOT 14B · BAY 2'} · ${tagText}`),
    el('span', 'ws-cutscene-skip-wrap'),
  );
  const skipBtn = el('button', 'ws-cutscene-skip', cfg.skipLabel || spec.skipLabel || 'Skip to daylight →');
  skipBtn.type = 'button';
  topBar.lastChild.appendChild(skipBtn);

  const lower = el('div', 'ws-cutscene-lower');
  const rigLabel = [buildInfo.machine, buildInfo.plow, buildInfo.armor].filter(Boolean).join(' · ');
  lower.append(
    el('div', 'ws-cutscene-rig', rigLabel),
    el('p', 'ws-cutscene-line', cfg.line || 'The door is up. The street is quiet.'),
    el('span', 'ws-cutscene-hint', cfg.hint || 'Click or press Esc to skip'),
  );

  const bloom = el('div', 'ws-cutscene-bloom');
  stage.append(canvas, topBar, lower, bloom);
  overlay.appendChild(stage);
  root.appendChild(overlay);

  const ctx = canvas.getContext('2d');
  const fb = new FrameBuf();
  const started = performance.now();
  let raf = 0;
  let clunked = false;
  let finished = false;

  try {
    const doorSec = fast ? 0.85 : reduced ? 0.55 : 2.9;
    audio?.doorUp?.(doorSec);
    audio?.diesel?.(fast ? 1.1 : 3.4);
  } catch (_) { /* silent */ }

  const cleanup = () => {
    cancelAnimationFrame(raf);
    window.removeEventListener('keydown', onKey, true);
    overlay.remove();
  };

  const complete = () => {
    if (finished) return;
    finished = true;
    cleanup();
    if (typeof onDone === 'function') onDone();
  };

  const drawFrame = (now) => {
    if (finished) return;
    const u = clamp((now - started) / totalMs, 0, 1);
    const doorLift = reduced ? smoothstep(0.1, 0.65, u) : smoothstep(0.16, 0.76, u);
    const rollX = u > 0.72 ? smoothstep(0.72, 1.0, u) * 26 : 0;

    if (!clunked && u >= 0.72) {
      clunked = true;
      try { audio?.plateClunk?.(1.8); } catch (_) { /* silent */ }
    }

    fb.clear();
    drawOutsideStreet(fb, doorLift);
    drawMachineSilhouette(fb, {
      chassisArt: buildInfo.chassisArt || 'crawler',
      plowId: buildInfo.plowId || 'ribbed_blade',
      estatePlates: Number(buildInfo.estatePlates) || 0,
      rollX,
      u,
      doorLift,
    });
    drawCorrugatedDoor(fb, doorLift, u);
    drawBayFraming(fb, doorLift);
    drawSunbeamsAndDust(fb, doorLift, u);
    fb.blitTo(ctx, CW, CH);

    lower.classList.toggle('is-visible', u >= 0.52);
    const whiteout = u >= 0.84 ? smoothstep(0.84, 1.0, u) : 0;
    bloom.style.opacity = whiteout.toFixed(3);

    if (u >= 1) {
      complete();
      return;
    }
    raf = requestAnimationFrame(drawFrame);
  };

  const onKey = (e) => {
    if (finished) return;
    if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      e.stopPropagation();
      complete();
    }
  };

  skipBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    complete();
  });
  stage.addEventListener('click', () => {
    if (performance.now() - started > 300) complete();
  });
  window.addEventListener('keydown', onKey, true);
  skipBtn.focus({ preventScroll: true });
  raf = requestAnimationFrame(drawFrame);

  return {
    cancel() {
      if (finished) return;
      finished = true;
      cleanup();
    },
  };
}
