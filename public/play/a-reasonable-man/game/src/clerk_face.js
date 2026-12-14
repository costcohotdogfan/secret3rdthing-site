// The clerk's smile, wearing off.
//
// Each office has one portrait and it never changes file. This draws a second, transparent layer over it that
// contains only the face, re-sampled from the portrait's own pixels with a small warp: the corners of the mouth
// come down and in, the brows lower and slant, the eyes narrow, and the skin cools a shade. `stern` runs from
// 0 (the portrait exactly as it is; the layer is left empty) to 1 (no smile left). Landmarks and distances come
// from data (bureaucracy.json -> clerkSmile.faces / pull), in the portrait's own pixels.
//
// If the browser will not let the page read the portrait's pixels the layer simply stays empty: the game is
// unchanged, the clerk just keeps the smile.

const smooth = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export class ClerkFace {
  constructor(img, canvas, cfg = {}) {
    this.img = img;
    this.canvas = canvas;
    this.cfg = cfg;
    this.ctx = canvas ? canvas.getContext('2d') : null;
    this.officeId = null;
    this.patch = null; // { x, y, w, h, src: ImageData }
    this.shown = 0; // what is on screen now
    this.target = 0;
    this.raf = null;
    this.readable = true;
    if (img) img.addEventListener('load', () => this.capture());
  }

  // Which clerk is at the window, and how much of the smile has gone (0..1). animate=false snaps to it.
  render(officeId, stern, animate = true, src = null) {
    if (!this.ctx) return;
    const k = Math.max(0, Math.min(1, Number(stern) || 0));
    if (officeId !== this.officeId) {
      this.officeId = officeId;
      this.expectedSrc = src;
      this.patch = null;
      this.shown = k;
      this.target = k;
      this.stop();
      this.clear();
      if (this.img.complete && this.img.naturalWidth) this.capture();
      return;
    }
    if (k === this.target) return;
    this.target = k;
    const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (!animate || reduced || !this.patch) {
      this.shown = k;
      this.stop();
      this.draw(k);
      return;
    }
    this.settle();
  }

  stop() {
    if (this.raf !== null) cancelAnimationFrame(this.raf);
    this.raf = null;
  }

  // The face tightens over settleMs rather than snapping, so the eye is drawn to it.
  settle() {
    this.stop();
    const from = this.shown;
    const to = this.target;
    const ms = Math.max(1, Number(this.cfg.settleMs) || 600);
    const start = performance.now();
    const step = (now) => {
      const t = Math.min(1, (now - start) / ms);
      this.shown = from + (to - from) * smooth(0, 1, t);
      this.draw(this.shown);
      this.raf = t < 1 ? requestAnimationFrame(step) : null;
    };
    this.raf = requestAnimationFrame(step);
  }

  clear() {
    if (this.ctx) this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
  }

  face() {
    return (this.cfg.faces || {})[this.officeId] || null;
  }

  // Copies the face out of the portrait once per office, so every later frame is drawn from clean pixels.
  capture() {
    const face = this.face();
    const img = this.img;
    this.patch = null;
    if (!face || !this.ctx || !img.naturalWidth) return;
    // The portrait that has just loaded must be the one for the office now at the window.
    if (this.expectedSrc && !decodeURIComponent(img.currentSrc || img.src || '').endsWith(this.expectedSrc)) return;
    const W = img.naturalWidth;
    const H = img.naturalHeight;
    if (this.canvas.width !== W || this.canvas.height !== H) {
      this.canvas.width = W;
      this.canvas.height = H;
    }
    const [e1, e2] = face.eyes;
    const span = Math.abs(e2[0] - e1[0]);
    const pad = Math.round(span * 0.9);
    const x0 = Math.max(0, Math.round(Math.min(e1[0], e2[0]) - pad));
    const x1 = Math.min(W, Math.round(Math.max(e1[0], e2[0]) + pad));
    const y0 = Math.max(0, Math.round(face.browY - span * 0.55));
    const y1 = Math.min(H, Math.round(face.mouth[1] + span * 0.75));
    try {
      const off = document.createElement('canvas');
      off.width = W;
      off.height = H;
      const octx = off.getContext('2d', { willReadFrequently: true });
      octx.drawImage(img, 0, 0);
      this.patch = { x: x0, y: y0, w: x1 - x0, h: y1 - y0, src: octx.getImageData(x0, y0, x1 - x0, y1 - y0) };
      this.readable = true;
    } catch (_) {
      this.readable = false; // pixels not readable from this origin: leave the portrait alone
      this.patch = null;
    }
    this.draw(this.shown);
  }

  draw(k) {
    const patch = this.patch;
    const face = this.face();
    this.clear();
    this.canvas.dataset.stern = k.toFixed(3);
    if (!patch || !face || k <= 0.001) return;
    const pull = this.cfg.pull || {};
    const { w, h, src } = patch;
    const out = this.ctx.createImageData(w, h);
    const S = src.data;
    const O = out.data;

    const [e1, e2] = face.eyes;
    const eyes = [e1, e2];
    const span = Math.abs(e2[0] - e1[0]);
    const midX = (e1[0] + e2[0]) / 2;
    const [mx, my] = face.mouth;
    const hw = face.mouthHalf || span * 0.45;
    const browHalf = span * 0.36;
    const faceCy = (face.browY + my) / 2;
    const faceRx = span * 1.3;
    const faceRy = (my - face.browY) * 1.05;

    const corners = (Number(pull.mouthCorners) || 0) * k;
    const centre = (Number(pull.mouthCentre) || 0) * k;
    const pinch = (Number(pull.mouthPinch) || 0) * k;
    const browDrop = (Number(pull.browDrop) || 0) * k;
    const browSlant = (Number(pull.browSlant) || 0) * k;
    const squint = Math.min(0.8, (Number(pull.eyeSquint) || 0) * k);
    const cool = (Number(pull.cool) || 0) * k;

    for (let j = 0; j < h; j++) {
      const y = patch.y + j;
      for (let i = 0; i < w; i++) {
        const x = patch.x + i;
        // Nothing moves at the rim of the patch, so its edge always matches the portrait underneath.
        const edge = Math.min(1, Math.min(i, j, w - 1 - i, h - 1 - j) / 7);
        let dx = 0; // how far the picture's content has moved at this point
        let dy = 0;

        // Mouth: corners down, middle up a touch, the whole line drawn in.
        const u = (x - mx) / hw;
        const v = (y - my) / (hw * 0.62);
        const au = Math.abs(u);
        const mw = (1 - smooth(1.15, 1.85, au)) * Math.exp(-v * v);
        if (mw > 0.002) {
          const s = Math.min(1, au) ** 2;
          dy += (corners * s - centre * (1 - s)) * mw;
          dx += -Math.sign(u) * pinch * Math.min(1, au) * mw;
        }

        // Brows: both come down, the inner ends furthest.
        for (const eye of eyes) {
          const bu = (x - eye[0]) / browHalf;
          const bv = (y - face.browY) / (browHalf * 0.55);
          const bw = (1 - smooth(1.2, 1.9, Math.abs(bu))) * Math.exp(-bv * bv);
          if (bw > 0.002) {
            const inner = Math.max(-1, Math.min(1, bu * Math.sign(midX - eye[0])));
            dy += (browDrop + browSlant * inner) * bw;
          }
        }

        let sx = x - dx * edge;
        let sy = y - dy * edge;

        // Eyes: squeezed toward their own middle line.
        for (const eye of eyes) {
          const eu = (x - eye[0]) / browHalf;
          const ev = (y - eye[1]) / (browHalf * 0.5);
          const ew = Math.exp(-(eu * eu + ev * ev)) * squint * edge;
          if (ew > 0.002) sy += (y - eye[1]) * (1 / (1 - ew) - 1);
        }

        // Bilinear sample from the clean copy.
        const fx = Math.max(0, Math.min(w - 1.001, sx - patch.x));
        const fy = Math.max(0, Math.min(h - 1.001, sy - patch.y));
        const ix = Math.floor(fx);
        const iy = Math.floor(fy);
        const tx = fx - ix;
        const ty = fy - iy;
        const a = (iy * w + ix) * 4;
        const b = a + 4;
        const c = a + w * 4;
        const d = c + 4;
        const o = (j * w + i) * 4;
        const w00 = (1 - tx) * (1 - ty);
        const w10 = tx * (1 - ty);
        const w01 = (1 - tx) * ty;
        const w11 = tx * ty;
        let r = S[a] * w00 + S[b] * w10 + S[c] * w01 + S[d] * w11;
        let g = S[a + 1] * w00 + S[b + 1] * w10 + S[c + 1] * w01 + S[d + 1] * w11;
        let bl = S[a + 2] * w00 + S[b + 2] * w10 + S[c + 2] * w01 + S[d + 2] * w11;

        // The warmth goes out of the skin.
        const fr = Math.hypot((x - midX) / faceRx, (y - faceCy) / faceRy);
        const grade = cool * (1 - smooth(0.55, 1, fr)) * edge;
        if (grade > 0.001) {
          r *= 1 - grade;
          g *= 1 - grade * 0.55;
          bl *= 1 - grade * 0.12;
        }
        O[o] = r;
        O[o + 1] = g;
        O[o + 2] = bl;
        O[o + 3] = 255;
      }
    }
    this.ctx.putImageData(out, patch.x, patch.y);
  }
}
