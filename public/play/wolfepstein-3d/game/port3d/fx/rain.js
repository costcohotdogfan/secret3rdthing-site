// Task 146: the storm after The Drop. Santa comes down through a storm; it
// keeps raining hard on the pier and decks for his first stretch outdoors,
// then eases off. Slanted streaks in a box that travels with him, a splash
// (two flecks and a ripple) where a drop hits the deck, a puddle or the water,
// and a little mist blowing through. Few, thin and dim, so it never gets in
// the way at 640 wide. Task 120's light drizzle (visuals.js) carries on after.
// FX.spawn('rain', {x, y, z}, {ambient})   (drop.js, when Santa has landed)
//   ambient  the level's ambient zones: no rain under a roof (fx.roofs)
//   {demo: true}  a short shower round the #fxdemo spot that eases off in 1.6 s
// Indoors: a streak over a roofed tile is hidden, and the storm clock only
// runs while Santa is outdoors, so the shed tutorial doesn't use it up.
// One storm at a time: spawning again restarts it. The handle's `intensity`
// (1 at full, 0 clear) is also left in FX.SETTINGS.rain.intensity.
FX.SETTINGS.rain = {
  hold: 45, ease: 45,       // s of outdoor play at full storm, then s easing off to nothing: 90 s in all
  streaks: 60,              // drops in the box at full storm
  area: 24, top: 6,         // the box round Santa (tiles across, tiles high)
  speed: 13, wind: 5.5,     // tiles/s down, and sideways across the overhead view (the slant)
  width: .04, length: .7,   // a streak: about a pixel wide at 640, .7 tile long
  splash: .5,               // share of drops that splash where they land
  mist: 4,                  // soft mist puffs blowing through
  intensity: 0,
};
FX.define('rain', (() => {
  let current = null;
  return (pos, o, fx) => {
    if (current) current.stop();
    const S = FX.SETTINGS.rain, demo = !!o.demo;
    const hold = demo ? .6 : S.hold, ease = demo ? 1 : S.ease, A = demo ? 8 : S.area;
    const roofed = demo ? () => false : fx.roofs(o.ambient);
    const seenRoofed = demo ? () => false : fx.roofsSeen(o.ambient);   // task 162: no streak drawn over a roof either
    // The slant runs across the screen: the overhead camera's right (camera.js's azimuth).
    const az = (window.PortCamera ? PortCamera.SETTINGS.angleDeg : 42) * Math.PI / 180;
    const wx = Math.cos(az) * S.wind, wz = -Math.sin(az) * S.wind;
    // What a drop lands on: deck (0), a puddle, the water (ripple only), or a crate or wall top.
    const TOPS = {door: 2.25, crate: 1.55, barrel: 1.35};
    function landing(x, z) {
      const W = window.Port3D && Port3D.world, t = W && W.level.tileAt(Math.floor(x), Math.floor(z));
      if (!t || t.name === 'water') return {y: -.08, wet: true};
      if (t.solid) return {y: TOPS[t.name] ?? (t.height ? 2.4 : 0), wet: false};
      return {y: 0, wet: !!t.puddle};
    }
    let cx = pos.x, cz = pos.z, clock = 0, k = 1, done = false;
    function centre() {
      const P = window.Port3D && Port3D.player;
      if (demo || !P) return;
      cx = P.x; cz = P.y;
    }
    const drops = [];
    function drop(d, fill) {
      d.x = cx + fx.rand(-A / 2, A / 2) - wx * .3; d.z = cz + fx.rand(-A / 2, A / 2) - wz * .3;
      d.land = landing(d.x + wx * .4, d.z + wz * .4);
      d.p.pos.set(d.x, d.land.y + (fill ? fx.rand(0, S.top) : S.top + fx.rand(0, 1)), d.z);
      d.on = Math.random() < k && !roofed(d.x, d.z);
    }
    for (let i = 0; i < S.streaks; i++) {
      const p = fx.piece('streak', 'mist');
      p.gravity = 0; p.drag = 0; p.floor = -10; p.life = p.max = Infinity; p.stretch = S.length / S.width; p.size = 0;
      p.vel.set(wx, -S.speed, wz);
      const d = {p, x: 0, z: 0, land: null, on: false};
      drops.push(d);
    }
    centre();
    for (const d of drops) drop(d, true);
    const mine = p => p && p.alive && p.max === Infinity;
    const mist = [];
    for (let i = 0; i < S.mist; i++) {
      const m = fx.puff('mist', cx + fx.rand(-A / 2, A / 2), fx.rand(.8, 1.6), cz + fx.rand(-A / 2, A / 2), fx.rand(5, 7), Infinity);
      m.peak = 0; m.vel.set(wx * .3, 0, wz * .3); m.spin = fx.rand(-.1, .1);
      mist.push(m);
    }
    const minePuff = m => m && m.alive && m.max === Infinity;
    function splash(d) {
      const y = d.land.y;
      if (y > -.05) for (let i = 0; i < 2; i++) {   // two flecks kicked up off the deck
        const f = fx.piece('streak', 'mist'), a = fx.rand(0, Math.PI * 2);
        f.pos.set(d.p.pos.x, y + .02, d.p.pos.z); f.vel.set(Math.cos(a) * .7, fx.rand(.9, 1.5), Math.sin(a) * .7);
        f.size = .028; f.stretch = 3; f.gravity = .9; f.drag = 0; f.floor = y; f.land = 'vanish';
        f.life = f.max = .24; f.shrink = .1;
      }
      const r = fx.puff('mist', d.p.pos.x, y + .015, d.p.pos.z, d.land.wet ? .26 : .18, d.land.wet ? .45 : .3);   // the ripple
      r.grow = 1.6; r.peak = d.land.wet ? .2 : .16; r.fade = .25;
    }
    function release() {
      for (const d of drops) if (mine(d.p)) fx.release(d.p);
      for (const m of mist) if (minePuff(m)) fx.release(m);
      done = true; S.intensity = 0;
      if (current === handle) current = null;
    }
    const handle = {
      stop() { if (!done) release(); },
      get intensity() { return done ? 0 : k; },
      update(dt) {
        if (done) return false;
        if (!drops.some(d => mine(d.p))) { release(); return false; }   // FX.clear took it
        centre();
        const mode = window.Port3D ? Port3D.mode : 'sneak', show = demo || mode === 'sneak';
        if (demo || (show && !roofed(cx, cz))) clock += dt;   // the clock runs outdoors only
        k = clock < hold ? 1 : Math.max(0, 1 - (clock - hold) / ease);
        S.intensity = k;
        let left = 0;
        for (const d of drops) {
          if (!mine(d.p)) continue;
          const p = d.p;
          if (p.pos.y <= d.land.y) {
            if (d.on && show && Math.random() < S.splash * (.4 + .6 * k)) splash(d);
            drop(d, false);
          }
          // off the box (Santa walked on): move it back in at the same height
          if (Math.abs(p.pos.x - cx) > A * .6 || Math.abs(p.pos.z - cz) > A * .6) {
            const y = p.pos.y - d.land.y; drop(d, false); p.pos.y = d.land.y + Math.min(y, S.top);
          }
          p.size = d.on && show && !seenRoofed(p.pos.x, p.pos.z, p.pos.y) ? S.width : 0;
          if (d.on) left++;
        }
        for (const m of mist) {
          if (!minePuff(m)) continue;
          if (Math.abs(m.pos.x - cx) > A * .6 || Math.abs(m.pos.z - cz) > A * .6) {   // off one side: in at the other
            m.pos.x = fx.wrap(m.pos.x, cx, A * .6); m.pos.z = fx.wrap(m.pos.z, cz, A * .6); m.peak = 0;
          }
          const want = show && !roofed(m.pos.x, m.pos.z) ? .07 * k : 0;
          m.peak += (want - m.peak) * Math.min(1, dt * 2);
        }
        if (k <= 0 && !left) { release(); return false; }
        return true;
      },
    };
    current = handle;
    return handle;
  };
})(), [{demo: true}]);
