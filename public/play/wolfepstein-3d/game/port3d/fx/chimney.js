// Task 139: the chimney portal. A loaded sack's last slam delivers it to the
// North Pole: a sooty chimney mouth opens in the air over the sack (black in
// the middle, soot, then a rim of red bricks), snow and ornament cubes spiral
// in and up into it, the sack goes up after them, and it shuts on a gold pop.
// FX.spawn('chimney', {x, y, z}, {ground, height, radius})
//   x/z where the sack is, y its height; ground = deck height (0); the mouth
//   opens `height` (2.5) above the deck, `radius` (.8) across
// The mouth faces the overhead camera (camera.js's fixed angle), so it reads
// as a round hole from the sneak view and things going in stay in front of it.
// Timing after Sprite Fusion's black hole: forms in .4 s (overshoot), holds
// while the swirl goes in, collapses in .42 s.
FX.define('chimney', (pos, o, fx) => {
  const ground = o.ground ?? 0, R = o.radius ?? .8, top = ground + (o.height ?? 2.5);
  const sackY = pos.y, FORM = .4, HOLD = 1.05, CLOSE = .42, END = FORM + HOLD + CLOSE;
  const SOOT = [0x0a0608, 0x2a1d1c, 0x8e3526], BRICK = [0xa33e2b, 0x7a2b1f], SACK = 0x89643d;   // SACK: visuals.js sackColor
  // n: toward the overhead camera; u, v span the mouth (u level, v mostly up).
  const cam = window.PortCamera ? PortCamera.SETTINGS : {angleDeg: 42, height: 12.5, followDistance: 11.3};
  const az = cam.angleDeg * Math.PI / 180, nl = Math.hypot(cam.followDistance, cam.height);
  const n = {x: Math.sin(az) * cam.followDistance / nl, y: cam.height / nl, z: Math.cos(az) * cam.followDistance / nl};
  const ul = Math.hypot(n.z, n.x), u = {x: -n.z / ul, y: 0, z: n.x / ul};
  const v = {x: n.y * u.z - n.z * u.y, y: n.z * u.x - n.x * u.z, z: n.x * u.y - n.y * u.x};
  // A flattened piece's thin axis (local y) turned onto n.
  const tiltX = Math.atan2(n.z, n.y), tiltZ = -Math.asin(n.x);
  const C = {x: pos.x, y: top, z: pos.z};
  // The camera is orthographic: sliding a piece along n changes only its depth,
  // so whatever is flying in is kept in front of the mouth's discs.
  const inFront = (q, min) => { const d = (q.x - C.x) * n.x + (q.y - C.y) * n.y + (q.z - C.z) * n.z;
    if (d < min) { q.x += n.x * (min - d); q.y += n.y * (min - d); q.z += n.z * (min - d); } };
  const at = (out, r, a, front) => out.set(C.x + r * (Math.cos(a) * u.x + Math.sin(a) * v.x) + front * n.x,
    C.y + r * (Math.cos(a) * u.y + Math.sin(a) * v.y) + front * n.y, C.z + r * (Math.cos(a) * u.z + Math.sin(a) * v.z) + front * n.z);

  // Pieces stay ours while alive with the max we gave them (a full pool may
  // hand one to another effect; then we leave it alone).
  const own = [];
  function take(shape, c, life) {
    const p = fx.piece(shape, c);
    p.gravity = 0; p.drag = 0; p.floor = -10; p.shrink = .05; p.size = 0;
    p.life = p.max = life + Math.random() * 1e-3;
    const rec = {p, max: p.max}; own.push(rec);
    return rec;
  }
  const mine = r => r && r.p.alive && r.p.max === r.max;
  // The mouth: three flat discs, back to front: brick rim, soot, black.
  const discs = SOOT.slice().reverse().map((c, i) => {
    const r = take('drip', c, END + .1); r.p.flat = true; r.p.rot.set(tiltX, 0, tiltZ); at(r.p.pos, 0, 0, i * .03);
    return {r, scale: [1.2, 1, .7][i]};
  });
  const bricks = [];
  for (let i = 0; i < 12; i++) {
    const r = take('cube', BRICK[i % 2], END + .1); r.p.rot.set(tiltX, 0, tiltZ);
    bricks.push({r, a: i / 12 * Math.PI * 2});
  }
  // The swirl: each flake or cube starts wide and low round the sack, then
  // spirals in (faster as it closes in) and up, and shrinks into the black.
  const swirl = [];
  for (let i = 0; i < 20; i++) {
    const a = fx.rand(0, Math.PI * 2), r0 = fx.rand(1, 1.9);
    swirl.push({shape: i % 2 ? 'flake' : 'cube', color: i % 2 ? 'white' : ['red', 'green', 'gold'][(i >> 1) % 3],
      at: .12 + fx.rand(0, .75), dur: fx.rand(.7, .95), a0: fx.rand(0, Math.PI * 2), turns: fx.rand(1.2, 1.8),
      sx: pos.x + Math.cos(a) * r0, sy: ground + fx.rand(.1, .8), sz: pos.z + Math.sin(a) * r0,
      size: i % 2 ? fx.rand(.13, .18) : fx.rand(.12, .16), rec: null});
  }
  // The sack itself: a brown bundle off the deck, up the middle, in last.
  const sack = {at: .5, dur: .85, rec: null};
  let popped = false, glinted = false;
  const tmp = {x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }};

  return {update(dt, age) {
    const form = age < FORM ? Math.max(0, fx.ease.outBack(age / FORM))
      : age < FORM + HOLD ? 1 : Math.max(0, 1 - fx.ease.outBack(Math.min(1, (age - FORM - HOLD) / CLOSE)));
    const wobble = 1 + .05 * Math.sin(age * 17);
    for (const d of discs) if (mine(d.r)) d.r.p.size = R * d.scale / 1.7 * form * wobble;
    for (const b of bricks) {
      if (!mine(b.r)) continue;
      at(b.r.p.pos, R * 1.08 * form, b.a + age * 2.2, .08);
      b.r.p.size = .17 * form;
    }
    for (const s of swirl) {
      const k = (age - s.at) / s.dur;
      if (k < 0) continue;
      if (!s.rec) { s.rec = take(s.shape, s.color, s.dur + .05); s.rec.p.spin.set(fx.rand(-9, 9), fx.rand(-9, 9), fx.rand(-9, 9)); }
      if (!mine(s.rec)) continue;
      const p = s.rec.p;
      if (k >= 1) { p.life = Math.min(p.life, .02); continue; }
      // along a line from its start to the mouth, round a shrinking orbit in the mouth's plane
      const e = Math.pow(k, 1.5), orbit = R * 1.5 * (1 - k) * Math.min(1, k * 4);
      at(tmp, orbit, s.a0 + Math.PI * 2 * s.turns * Math.pow(k, 1.6), .12);
      p.pos.set(s.sx + (tmp.x - s.sx) * e, s.sy + (tmp.y - s.sy) * e, s.sz + (tmp.z - s.sz) * e); inFront(p.pos, .12);
      p.size = s.size * (k < .12 ? k / .12 : 1 - .7 * k);
    }
    const k = (age - sack.at) / sack.dur;
    if (k >= 0 && !sack.rec) { sack.rec = take('drip', SACK, sack.dur + .05); sack.rec.p.spin.set(2, 8, 3); }
    if (mine(sack.rec)) {
      const p = sack.rec.p;
      if (k >= 1) p.life = Math.min(p.life, .02);
      else {
        at(tmp, R * .5 * (1 - k), age * 10, .2);
        const e = fx.ease.inQuad(k);
        p.pos.set(pos.x + (tmp.x - pos.x) * e, sackY + (tmp.y - sackY) * e, pos.z + (tmp.z - pos.z) * e); inFront(p.pos, .2);
        p.size = .32 * (k < .1 ? k / .1 : 1 - .6 * k);
      }
    }
    if (k >= 1 && !glinted) { glinted = true; fx.glow('gold', C.x + n.x * .3, C.y + n.y * .3, C.z + n.z * .3, .8, .2).grow = .2; }
    if (!popped && age >= FORM + HOLD + CLOSE * .55) {   // the gold pop as it shuts
      popped = true;
      const g = fx.glow('gold', C.x, C.y, C.z, 2.6, .5); g.grow = .6;
      fx.glow('white', C.x, C.y, C.z, 1, .22).grow = .3;
      for (let i = 0; i < 7; i++) {   // a few sparks of gold drift back down
        const p = fx.piece('flake', 'gold'), a = i / 7 * Math.PI * 2;
        p.pos.set(C.x, C.y, C.z); p.vel.set(Math.cos(a) * 1.8, fx.rand(.5, 1.8), Math.sin(a) * 1.8);
        p.spin.set(0, fx.rand(-12, 12), 0); p.size = .09; p.gravity = .35; p.drag = 1.6;
        p.floor = ground; p.land = 'vanish'; p.life = p.max = fx.rand(.6, .9); p.shrink = .3;
      }
    }
    if (age < END) return true;
    for (const r of own) if (mine(r)) fx.release(r.p);
    return false;
  }};
}, [{}, {height: 3, radius: 1}]);
