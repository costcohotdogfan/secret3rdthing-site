// Task 147: ground fog. Low soft banks drifting across the dock and pier at
// ankle height, in front of guards and Santa: they hide boots and sell the
// night, never a body (a bank lies flat at .1-.3 tiles, so anything standing
// above it draws in front of it, and it only adds a little light, so even
// three overlapping can't white anything out). A box of banks travels with
// Santa; one that drifts out of one side comes back in at the other.
// FX.spawn('fog', {x, y, z}, {ambient})   (level.js, on a floor with weather.fog)
//   ambient  the level's ambient zones: a bank fades out wherever it touches a
//            roofed one (fx.roofs: the shed, the depot, the yacht's lower decks
//            and engine room), and in the first-person finale
//   {demo: true}  a few banks round the #fxdemo spot for 1.6 s, drifting faster
// The handle: alive, stop().
FX.SETTINGS.fog = {
  banks: 9, area: 26,               // banks in the box round Santa, and the box (tiles)
  size: [3, 5], aspect: [1.6, 2.4], // a bank's width (tiles), and length / width
  height: [.12, .3],                // ankle height
  drift: .3,                        // tiles/s, a slow breeze along the pier
  peak: .26,                        // each bank's light; overlapping banks still show a guard's boots
  fade: .7,                         // per second, toward its target as it drifts in or out of shelter
};
FX.define('fog', (pos, o, fx) => {
  const S = FX.SETTINGS.fog, demo = !!o.demo, A = demo ? 7 : S.area, END = 1.6;
  const roofed = demo ? () => false : fx.roofs(o.ambient);
  // The breeze: roughly across the overhead view, off the rain's line (camera.js's azimuth).
  const az = (window.PortCamera ? PortCamera.SETTINGS.angleDeg : 42) * Math.PI / 180 + .35;
  const dx = Math.cos(az), dz = -Math.sin(az), yaw = Math.atan2(-dz, dx);
  const speed = S.drift * (demo ? 4 : 1);
  let cx = pos.x, cz = pos.z, age = 0, done = false;
  const banks = [];
  for (let i = 0, n = demo ? 5 : S.banks; i < n; i++) {
    const m = fx.puff('mist', cx + fx.rand(-A / 2, A / 2), fx.rand(S.height[0], S.height[1]), cz + fx.rand(-A / 2, A / 2),
      fx.rand(S.size[0], S.size[1]) * (demo ? .6 : 1), Infinity);
    m.aspect = fx.rand(S.aspect[0], S.aspect[1]); m.angle = yaw + fx.rand(-.3, .3); m.peak = 0;
    m.vel.set(dx * speed * fx.rand(.6, 1.2), 0, dz * speed * fx.rand(.6, 1.2));
    banks.push({m, phase: fx.rand(0, 6.3), rate: fx.rand(.15, .3)});
  }
  const mine = m => m && m.alive && m.max === Infinity;
  // sheltered if its middle or any side touches a roof
  const sheltered = (x, z, r) => roofed(x, z) || roofed(x + r, z) || roofed(x - r, z) || roofed(x, z + r) || roofed(x, z - r);
  function release() { for (const b of banks) if (mine(b.m)) fx.release(b.m); done = true; }
  return {
    get alive() { return !done; },
    stop() { if (!done) release(); },
    update(dt) {
      if (done) return false;
      if (!banks.some(b => mine(b.m))) { release(); return false; }   // FX.clear took them
      age += dt;
      const P = window.Port3D && Port3D.player;
      if (!demo && P) { cx = P.x; cz = P.y; }
      const show = demo || !window.Port3D || Port3D.mode === 'sneak';
      for (const b of banks) {
        const m = b.m;
        if (!mine(m)) continue;
        const half = A / 2 + m.size;
        if (Math.abs(m.pos.x - cx) > half || Math.abs(m.pos.z - cz) > half) {   // off one side: in again at the other, faded
          m.pos.x = fx.wrap(m.pos.x, cx, half); m.pos.z = fx.wrap(m.pos.z, cz, half); m.peak = 0;
        }
        const breathe = .75 + .25 * Math.sin(age * b.rate * 6.3 + b.phase);
        let want = show && !sheltered(m.pos.x, m.pos.z, m.size * .45) ? S.peak * breathe : 0;
        if (demo) want *= Math.min(1, age / .4, (END - age) / .4);
        m.peak += (want - m.peak) * Math.min(1, dt * (demo ? 8 : S.fade));
      }
      if (demo && age >= END) { release(); return false; }
      return true;
    },
  };
}, [{demo: true}]);
