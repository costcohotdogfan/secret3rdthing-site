// Task 149: frozen guards. Santa's E dust reads as freezing: a frost nova where
// it lands (a pale ring the dust's size, a puff of frost on the deck, ice
// flakes flung out low), and every guard it put down gets a crust of ice
// crystals along his body (glass and white, growing in as he falls) with a
// glassy sheen and the odd glint. In the last moments of his sleep the crust
// creaks and drips; when he comes round it shatters off him and the bits drop
// and settle on the deck. Look only: Stealth's dust (radius, sleep, rules) is
// untouched; this just watches each guard's state.
// FX.spawn('frost', {x, y, z}, {guards, ground})   (combat.js, on the E throw)
//   x/z where the dust landed, y the deck; guards = the ones it just put down
// A guard's crust lasts while he's down from the dust (Stealth sets g.dusted
// with g.state 'ko' and clears it just before he wakes): stealth.js is only
// read. Bagged: the crust breaks off quietly. Moved a long way at once (a
// checkpoint restart put him back at his post): it just goes.
//   {demo: true}  one pretend guard frozen beside the #fxdemo spot, creaking at .8 s, thawed at 1.5 s
FX.SETTINGS.frost = {
  nova: 1.6,                  // ring radius: Stealth's DUST_RADIUS (look only)
  crystals: 14, flakes: 8,    // per guard: glass crystals, white frost flakes
  thaw: 1.5,                  // s of his sleep left when the crust starts to creak and drip
};
FX.define('frost', (pos, o, fx) => {
  const S = FX.SETTINGS.frost, ground = o.ground ?? pos.y, demo = !!o.demo, THAW = demo ? .7 : S.thaw;
  // The nova.
  const ring = fx.ring('ice', pos.x, ground + .03, pos.z, S.nova, .45); ring.opacity = .85; ring.from = .15;
  const inner = fx.ring('white', pos.x, ground + .04, pos.z, S.nova * .6, .3); inner.opacity = .7; inner.from = .1;
  fx.glow('white', pos.x, ground + .5, pos.z, 1.2, .14).grow = .2;
  const g0 = fx.glow('glass', pos.x, ground + .5, pos.z, S.nova * 2.2, .45); g0.peak = .7; g0.grow = .5;
  const rime = fx.puff('ice', pos.x, ground + .02, pos.z, S.nova * 1.1, 2.4); rime.grow = .6; rime.peak = .22; rime.fade = .15;
  for (let i = 0; i < 14; i++) {   // ice flakes flung out low across the deck
    const p = fx.piece('flake', ['ice', 'white', 'glass'][i % 3]), a = i / 14 * Math.PI * 2 + fx.rand(-.2, .2), sp = fx.rand(3, 4.5);
    p.pos.set(pos.x, ground + .25, pos.z); p.vel.set(Math.cos(a) * sp, fx.rand(.3, 1.2), Math.sin(a) * sp);
    p.spin.set(fx.rand(-10, 10), fx.rand(-10, 10), fx.rand(-10, 10));
    p.size = fx.rand(.08, .12); p.gravity = .35; p.drag = 2.5; p.floor = ground; p.land = 'vanish';
    p.life = p.max = fx.rand(.5, .8); p.shrink = .25;
  }

  // The guards. In his own frame lying down: t along his body (feet .15 to
  // head 1.7, the way visuals.js lays him: (sin a, -cos a)), round its top half.
  const mine = p => p && p.alive && p.max === Infinity;   // pieces and puffs we still hold
  const fake = demo ? {x: pos.x - .9, y: pos.z - .3, angle: 0, state: 'ko', dusted: true, timer: 1.5, bagged: false} : null;
  const list = (demo ? [fake] : o.guards || []).map(g => {
    const bits = [];
    const n = S.crystals + S.flakes;
    for (let i = 0; i < n; i++) {
      const glass = i < S.crystals, p = fx.piece(glass ? 'glass' : 'flake', glass ? fx.pick(['ice', 'glass', 'glass', 'white']) : 'white');
      p.gravity = 0; p.drag = 0; p.floor = -10; p.life = p.max = Infinity; p.size = 0;
      bits.push({p, t: fx.rand(.15, 1.7), phi: fx.rand(.15, Math.PI - .15), r: fx.rand(.26, .36),
        size: glass ? fx.rand(.17, .25) : fx.rand(.08, .12), at: .08 + i * .018});
    }
    const sheen = fx.puff('glass', g.x, ground + .62, g.y, 1.3, Infinity); sheen.aspect = 2; sheen.peak = 0;
    return {g, bits, sheen, x: g.x, z: g.y, age: 0, glintIn: .3, dripIn: 0, done: false};
  });
  function place(c, wob) {
    const a = c.g.angle, sx = Math.sin(a), sz = -Math.cos(a), fx_ = Math.cos(a), fz = Math.sin(a);
    for (const b of c.bits) {
      if (!mine(b.p)) continue;
      const k = Math.min(1, Math.max(0, (c.age - b.at) / .25));
      const across = Math.cos(b.phi) * b.r, up = .28 + Math.sin(b.phi) * b.r;
      b.p.pos.set(c.x + sx * b.t + fx_ * across + (wob ? fx.rand(-wob, wob) : 0), ground + up, c.z + sz * b.t + fz * across + (wob ? fx.rand(-wob, wob) : 0));
      b.p.size = b.size * (k > 0 ? Math.max(0, fx.ease.outBack(k)) : 0);
    }
    if (mine(c.sheen)) {
      c.sheen.pos.set(c.x + sx * .9, ground + .62, c.z + sz * .9); c.sheen.angle = Math.PI / 2 - a;
    }
  }
  function drop(c, loud) {   // the crust comes off: crystals fall and settle, glass shards fly
    for (const b of c.bits) {
      if (!mine(b.p)) continue;
      const p = b.p, dx = p.pos.x - c.x, dz = p.pos.z - c.z, d = Math.hypot(dx, dz) || 1, sp = loud ? fx.rand(.8, 2.2) : fx.rand(.3, .8);
      p.vel.set(dx / d * sp * .6, fx.rand(.5, 1.8) * (loud ? 1 : .4), dz / d * sp * .6); p.gravity = 1; p.drag = .5; p.bounce = .3;
      p.spin.set(fx.rand(-12, 12), fx.rand(-12, 12), fx.rand(-12, 12)); p.floor = ground;
      p.life = p.max = fx.rand(.8, 1.3); p.shrink = .3;
    }
    if (mine(c.sheen)) fx.release(c.sheen);
    if (loud) {
      const a = c.g.angle, mx = c.x + Math.sin(a) * .9, mz = c.z - Math.cos(a) * .9;
      fx.glow('white', mx, ground + .5, mz, 1.3, .15).grow = .2;
      fx.ring('ice', mx, ground + .03, mz, 1.1, .3).opacity = .6;
      for (let i = 0; i < 8; i++) {   // the crack: glass shards off him
        const p = fx.piece('glass', i % 2 ? 'ice' : 'white'), q = fx.rand(0, Math.PI * 2), t = fx.rand(.2, 1.6);
        p.pos.set(c.x + Math.sin(a) * t, ground + fx.rand(.25, .6), c.z - Math.cos(a) * t);
        p.vel.set(Math.cos(q) * fx.rand(1.5, 3), fx.rand(1.5, 3), Math.sin(q) * fx.rand(1.5, 3));
        p.spin.set(fx.rand(-14, 14), fx.rand(-14, 14), fx.rand(-14, 14));
        p.size = fx.rand(.08, .13); p.drag = .6; p.bounce = .3; p.floor = ground; p.life = p.max = fx.rand(.6, 1); p.shrink = .25;
      }
    }
    c.done = true;
  }
  function vanish(c) {
    for (const b of c.bits) if (mine(b.p)) fx.release(b.p);
    if (mine(c.sheen)) fx.release(c.sheen);
    c.done = true;
  }
  return {update(dt) {
    let live = 0;
    for (const c of list) {
      if (c.done) continue;
      const g = c.g;
      if (demo) { g.timer -= dt; if (g.timer <= 0) { g.dusted = false; g.state = 'patrol'; } }
      if (!c.bits.some(b => mine(b.p))) { vanish(c); continue; }   // FX.clear took it
      if (Math.hypot(g.x - c.x, g.y - c.z) > 1.5) { vanish(c); continue; }   // put back at his post
      c.x = g.x; c.z = g.y;   // dragged: the crust goes with him
      if (g.bagged || g.state === 'dead') { drop(c, false); continue; }
      if (g.state !== 'ko' || !g.dusted) { drop(c, true); continue; }   // he's come round
      c.age += dt;
      const thawing = g.timer < THAW;
      place(c, thawing ? .012 * (1 - g.timer / THAW) : 0);
      if (mine(c.sheen)) {
        const want = Math.min(1, c.age / .5) * (thawing ? .2 * g.timer / THAW : .2);
        c.sheen.peak += (want - c.sheen.peak) * Math.min(1, dt * 6);
      }
      if ((c.glintIn -= dt) <= 0 && !thawing) {   // a glint off the ice
        c.glintIn = fx.rand(.5, 1.1);
        const b = fx.pick(c.bits);
        if (mine(b.p)) { const gl = fx.glow('white', b.p.pos.x, b.p.pos.y + .05, b.p.pos.z, .45, .3); gl.grow = .1; gl.peak = .9; }
      }
      if (thawing && (c.dripIn -= dt) <= 0) {   // melting: drips off the crust
        c.dripIn = fx.rand(.08, .16);
        const b = fx.pick(c.bits);
        if (mine(b.p)) {
          const p = fx.piece('drip', 'ice'); p.pos.copy(b.p.pos); p.size = fx.rand(.04, .06); p.stretch = true;
          p.floor = ground; p.land = 'stick'; p.life = p.max = 1.2; p.shrink = .4;
        }
      }
      live++;
    }
    return live > 0;
  }};
}, [{demo: true, ground: 0}]);
