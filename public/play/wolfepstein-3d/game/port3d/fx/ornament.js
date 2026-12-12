// Task 137: the ornament shatter, the mix Jamie picked from the bake-off.
//   FX.spawn('ornament', {x, y, z}, {size, colors, ground})
// A pixel flash on a camera-facing card shows the whole bauble for a beat and pops
// it (hitstop holds that beat); then real 3D shards burst out, lit by the deck's
// lamps. size .7 = a sack bonk, 1.4 = a slam. Drawn from code: no image files.

// The 3D half: real pieces in the scene. Each bauble is one colour, with a gold
// cap that pops off and a few see-through slivers.
const BAUBLE_BEAT = .13;   // seconds the whole bauble shows before it bursts
FX.define('ornament', (at, o, fx) => {
  const pos = {x: at.x, y: at.y, z: at.z};   // FX.spawn reuses its position object; the burst comes later
  const colors = o.colors || [fx.pick(['red', 'green', 'gold'])];
  FX.spawn('ornamentpop', pos, {size: o.size, colors});
  return {update(dt, age) {
    if (age < BAUBLE_BEAT) return;
    burst(pos, o, fx, colors);
    return false;
  }};
}, [{size: .7}, {size: 1.4}]);
function burst(pos, o, fx, colors) {
  const S = o.size ?? 1, ground = o.ground ?? 0;
  const n = Math.round(6 + 10 * S);
  for (let i = 0; i < n; i++) {
    const clear = i % 3 === 2, p = fx.piece(clear ? 'glass' : 'shard', clear ? 'glass' : colors[i % colors.length]);
    const a = fx.rand(0, Math.PI * 2), sp = fx.rand(1.6, 4.4) * (.6 + .4 * S);
    p.pos.set(pos.x, pos.y, pos.z);
    p.vel.set(Math.cos(a) * sp, fx.rand(1.5, 4.5), Math.sin(a) * sp);
    p.spin.set(fx.rand(-14, 14), fx.rand(-14, 14), fx.rand(-14, 14));
    p.size = fx.rand(.13, .24) * (.75 + .25 * S);
    p.life = p.max = fx.rand(.9, 1.5); p.bounce = .4; p.drag = .5; p.floor = ground; p.shrink = .3;
  }
  const cap = fx.piece('cube', 'gold');
  cap.pos.set(pos.x, pos.y + .1, pos.z); cap.vel.set(fx.rand(-1, 1), 5, fx.rand(-1, 1));
  cap.spin.set(fx.rand(8, 14), fx.rand(-9, 9), fx.rand(8, 14));
  cap.size = .11 + .03 * S; cap.life = cap.max = 1.3; cap.bounce = .45; cap.floor = ground; cap.shrink = .2;
  for (let i = 0, m = Math.round(3 + 3 * S); i < m; i++) {   // hot glints, gone before they land
    const p = fx.piece('flake', i % 2 ? 'white' : 'gold'), a = fx.rand(0, Math.PI * 2), sp = fx.rand(4, 7);
    p.pos.set(pos.x, pos.y, pos.z); p.vel.set(Math.cos(a) * sp, fx.rand(1, 3), Math.sin(a) * sp);
    p.spin.set(0, fx.rand(-20, 20), 0);
    p.size = .08; p.life = p.max = fx.rand(.25, .4); p.gravity = .45; p.drag = 2.2; p.land = 'vanish'; p.floor = ground; p.shrink = .15;
  }
  fx.glow(colors[0], pos.x, pos.y, pos.z, 1.6 * S + .4, .32).peak = .8;
}

// The pixel half: a chunky flipbook, drawn pixel by pixel at 15 fps onto a small
// canvas. The whole bauble, then the hot pop, a breaking ring and sparks.
(function () {
  const W = 64, WORLD = 4.2, FPS = 15, cards = [];
  const RAMP = {   // dark, mid, light
    red: [[0x7a, 0x12, 0x20], [0xd4, 0x2a, 0x3c], [0xff, 0x8f, 0x8a]],
    green: [[0x10, 0x55, 0x2c], [0x23, 0x93, 0x4a], [0x8e, 0xe6, 0x9a]],
    gold: [[0x9a, 0x6a, 0x18], [0xf4, 0xc3, 0x4f], [0xff, 0xf0, 0xb0]],
  };
  const WHITE = [0xff, 0xf8, 0xec];
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  const dither = (x, y) => BAYER[(y & 3) * 4 + (x & 3)];
  function card(fx) {
    let c = cards.find(k => !k.busy);
    if (!c) {
      const THREE = fx.three, cv = document.createElement('canvas'); cv.width = cv.height = W;
      const ctx = cv.getContext('2d'), tex = new THREE.CanvasTexture(cv);
      tex.magFilter = tex.minFilter = THREE.NearestFilter; tex.generateMipmaps = false; tex.colorSpace = THREE.SRGBColorSpace;
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({map: tex, transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false}));
      sprite.scale.setScalar(WORLD); sprite.renderOrder = 7; sprite.name = 'fx-ornamentcard'; fx.scene.add(sprite);
      c = {ctx, tex, sprite, img: ctx.createImageData(W, W), busy: false}; cards.push(c);
    }
    c.busy = true; c.sprite.visible = true;
    return c;
  }
  FX.define('ornamentpop', (pos, o, fx) => {
    const S = o.size ?? 1, names = o.colors || [fx.pick(['red', 'green', 'gold'])], c = card(fx), d = c.img.data;
    const ramp = RAMP[names[0]] || RAMP.red, m = W / 2, R = 3.5 + 2.5 * S, HOLD = 2, LIFE = 7;
    c.sprite.position.set(pos.x, pos.y, pos.z);
    const put = (x, y, rgb, a = 255) => {
      x |= 0; y |= 0; if (x < 0 || y < 0 || x >= W || y >= W) return;
      const i = (y * W + x) * 4; d[i] = rgb[0]; d[i + 1] = rgb[1]; d[i + 2] = rgb[2]; d[i + 3] = a;
    };
    const sparks = [];
    for (let i = 0, n = Math.round(6 + 6 * S); i < n; i++) {
      const a = fx.rand(0, Math.PI * 2), sp = fx.rand(3, 5);
      sparks.push({x: m, y: m, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, t: fx.rand(2, 4)});
    }
    function bauble() {
      for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) {
        if (x * x + y * y > R * R) continue;
        const lit = x * -.6 + y * -.8;
        put(m + x, m + y, lit > R * .55 ? ramp[2] : lit > -R * .4 ? ramp[1] : ramp[0]);
      }
      for (let x = -1; x <= 1; x++) { put(m + x, m - R - 1, RAMP.gold[1]); put(m + x, m - R, RAMP.gold[2]); }
      put(m, m - R - 2, WHITE);
    }
    function step(f) {
      d.fill(0);
      if (f < HOLD) bauble();
      else {
        const k = f - HOLD;
        if (k < 2) for (let y = -R - 2; y <= R + 2; y++) for (let x = -R - 2; x <= R + 2; x++) {   // the hot pop
          if (x * x + y * y < (R + 2) * (R + 2)) put(m + x, m + y, WHITE);
        }
        if (k < 6) {   // the ring, breaking up as it goes
          const r = R + k * (1.6 + S);
          for (let a = 0; a < 6.28; a += .5 / r) {
            const x = m + Math.cos(a) * r, y = m + Math.sin(a) * r;
            if (dither(x | 0, y | 0) > k * 2.4) put(x, y, RAMP.gold[2]);
          }
        }
        for (const s of sparks) {
          if (k >= s.t) continue;
          put(s.x, s.y, WHITE); put(s.x - s.vx * .4, s.y - s.vy * .4, RAMP.gold[1]);
          s.x += s.vx; s.y += s.vy; s.vx *= .8; s.vy *= .8;
        }
      }
      c.ctx.putImageData(c.img, 0, 0); c.tex.needsUpdate = true;
    }
    let frame = 0, acc = 0;
    step(0);
    return {update(dt) {
      acc += dt;
      while (acc >= 1 / FPS) {
        acc -= 1 / FPS; frame++;
        if (frame > HOLD + LIFE) { c.busy = false; c.sprite.visible = false; return false; }
        step(frame);
      }
    }};
  }, [{size: .7}, {size: 1.4}]);
}());
