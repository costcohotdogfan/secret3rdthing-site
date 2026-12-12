// Task 140: the snow globe (shield). The boss's invulnerable phase puts him
// under a glass dome on a red and gold base, with snow drifting inside it.
// Each blocked hit cracks it a stage further (white crack shards stuck on the
// glass round where it was hit, the glass frosting over, the snow stirred up);
// when he comes back it shatters into glass and snow.
// const globe = FX.spawn('snowglobe', {x, y, z}, {radius})
//   x/z his feet, y the deck; radius 2 (he's 1.8 tall)
//   globe.follow(x, z)   keep it round him as he walks to the helipad
//   globe.crack(angle)   a blocked hit from that direction (radians, deck x/z)
//   globe.shatter()      he's back: it bursts
//   globe.remove()       gone with no burst (a checkpoint restart)
//   {demo: true} runs it all in 1.55 s on its own (#fxdemo)
// Timing after Sprite Fusion's shield: forms over ~.65 s, a hit ripples ~.7 s.
FX.define('snowglobe', (pos, o, fx) => {
  const R = o.radius ?? 2, STAGES = 4, FORM = .65, RIPPLE = .7;
  const c = {x: pos.x, y: pos.y, z: pos.z};
  const dome = fx.ring('glass', c.x, c.y, c.z, .001, Infinity); dome.isDome = true; dome.opacity = .3;
  const base = fx.ring('red', c.x, c.y + .02, c.z, .001, Infinity); base.opacity = .75;
  const trim = fx.ring('gold', c.x, c.y + .03, c.z, .001, Infinity); trim.opacity = .75;
  // Held pieces (life Infinity) are never recycled for others while alive;
  // one that was (life no longer Infinity) isn't ours any more.
  const mine = p => p && p.alive && p.max === Infinity;
  function hold(shape, colour, size) {
    const p = fx.piece(shape, colour);
    p.gravity = 0; p.drag = 0; p.floor = -10; p.life = p.max = Infinity; p.size = size;
    return p;
  }
  // On the glass: a direction (yaw round the deck, pitch up from it) to a
  // point just outside the dome, and the Euler that lays a flat piece on it.
  function onGlass(out, yaw, pitch, rad) {
    out.x = c.x + Math.cos(pitch) * Math.cos(yaw) * rad; out.y = c.y + Math.sin(pitch) * rad; out.z = c.z + Math.cos(pitch) * Math.sin(yaw) * rad;
  }
  function lay(p, yaw, pitch) {   // the shard's thin axis (local z) onto the dome's normal
    const nx = Math.cos(pitch) * Math.cos(yaw), ny = Math.sin(pitch), nz = Math.cos(pitch) * Math.sin(yaw);
    p.rot.set(Math.atan2(-ny, nz), Math.asin(Math.max(-1, Math.min(1, nx))), fx.rand(0, Math.PI * 2));
  }
  const cracks = [];   // {p, yaw, pitch}
  const snow = [];     // {p, yaw, r, h, fall}
  for (let i = 0; i < 10; i++) {
    const s = {p: hold('flake', 'white', fx.rand(.09, .13)), yaw: fx.rand(0, Math.PI * 2), r: fx.rand(.2, .85), h: fx.rand(.1, 1), fall: fx.rand(.12, .22)};
    s.p.spin.set(fx.rand(-3, 3), fx.rand(-3, 3), fx.rand(-3, 3));
    snow.push(s);
  }
  let stage = 0, age = 0, hitAt = -9, stir = 0, done = false;
  const tmp = {x: 0, y: 0, z: 0};
  const script = o.demo ? [.7, .9, 1.1, 1.3, 1.55] : [];   // #fxdemo: four hits, then he's back

  function place() {
    const grow = age < FORM ? fx.ease.outBack(age / FORM) : 1;
    const ripple = age - hitAt < RIPPLE ? 1 + .06 * Math.sin((age - hitAt) / RIPPLE * Math.PI * 3) * (1 - (age - hitAt) / RIPPLE) : 1;
    const rad = R * Math.max(.001, grow) * ripple;
    dome.pos.set(c.x, c.y, c.z); dome.radius = rad;
    base.pos.set(c.x, c.y + .02, c.z); base.radius = Math.max(.001, R * 1.06 * grow);
    trim.pos.set(c.x, c.y + .03, c.z); trim.radius = Math.max(.001, R * .92 * grow);
    for (const k of cracks) if (mine(k.p)) { onGlass(k.p.pos, k.yaw, k.pitch, rad * 1.015); }
    for (const s of snow) {
      if (!mine(s.p)) continue;
      const hh = s.h * R * .95, rr = s.r * Math.sqrt(Math.max(0, 1 - s.h * s.h)) * rad;   // inside the dome's curve
      s.p.pos.set(c.x + Math.cos(s.yaw) * rr, c.y + hh, c.z + Math.sin(s.yaw) * rr);
    }
  }
  function release() {
    fx.release(dome); fx.release(base); fx.release(trim);
    for (const k of cracks) if (mine(k.p)) fx.release(k.p);
    for (const s of snow) if (mine(s.p)) fx.release(s.p);
    done = true;
  }
  place();

  const globe = {
    follow(x, z) { c.x = x; c.z = z; },
    crack(angle) {
      if (done) return;
      hitAt = age; stir = 1;
      const yaw = (angle ?? fx.rand(0, Math.PI * 2)) + fx.rand(-.35, .35), pitch = fx.rand(.3, .75);
      onGlass(tmp, yaw, pitch, R);
      fx.glow('white', tmp.x, tmp.y, tmp.z, .9, .18).grow = .2;
      for (let i = 0; i < 3; i++) {   // chips of glass knocked off
        const p = fx.piece('glass', i % 2 ? 'white' : 'glass');
        p.pos.set(tmp.x, tmp.y, tmp.z); p.vel.set(Math.cos(yaw) * fx.rand(1, 2.2) + fx.rand(-.8, .8), fx.rand(.5, 2), Math.sin(yaw) * fx.rand(1, 2.2) + fx.rand(-.8, .8));
        p.spin.set(fx.rand(-12, 12), fx.rand(-12, 12), fx.rand(-12, 12)); p.size = fx.rand(.09, .14);
        p.life = p.max = fx.rand(.6, .9); p.floor = c.y; p.land = 'vanish'; p.shrink = .2;
      }
      if (stage >= STAGES) return;
      stage++;
      // the crack: a star of white shards round the hit, longer each stage
      const arms = 3 + stage, reach = .16 + .05 * stage;
      for (let i = 0; i < arms; i++) {
        const a = i / arms * Math.PI * 2 + fx.rand(-.3, .3), d = reach * fx.rand(.6, 1.2);
        const k = {yaw: yaw + Math.cos(a) * d / Math.cos(pitch), pitch: pitch + Math.sin(a) * d};
        k.p = hold('shard', 'white', fx.rand(.11, .16) + .02 * stage);
        lay(k.p, k.yaw, k.pitch);
        cracks.push(k);
      }
      dome.opacity = .3 + .07 * stage;   // frosting over
      dome.dome.material.color.set(fx.color(stage >= 3 ? 0xdcefff : 'glass'));
    },
    shatter() {
      if (done) return;
      const top = c.y + R * .55;
      fx.glow('white', c.x, top, c.z, R * 2.2, .25).grow = .3;
      fx.glow('glass', c.x, top, c.z, R * 3, .5).peak = .8;
      fx.ring('glass', c.x, c.y + .04, c.z, R * 1.6, .35).opacity = .8;
      for (let i = 0; i < 22; i++) {   // the glass, flung off the dome's surface
        const yaw = fx.rand(0, Math.PI * 2), pitch = fx.rand(.05, 1.3), p = fx.piece('glass', i % 3 ? 'glass' : 'white');
        onGlass(p.pos, yaw, pitch, R);
        const sp = fx.rand(2.5, 5);
        p.vel.set(Math.cos(pitch) * Math.cos(yaw) * sp, Math.sin(pitch) * sp + 1.5, Math.cos(pitch) * Math.sin(yaw) * sp);
        p.spin.set(fx.rand(-14, 14), fx.rand(-14, 14), fx.rand(-14, 14));
        p.size = fx.rand(.16, .28); p.life = p.max = fx.rand(1, 1.5); p.bounce = .3; p.drag = .5; p.floor = c.y; p.shrink = .3;
      }
      for (const k of [...cracks, ...snow]) {   // cracks and snow go with it
        if (!mine(k.p)) continue;
        const p = k.p, dx = p.pos.x - c.x, dz = p.pos.z - c.z, d = Math.hypot(dx, dz) || 1, sp = fx.rand(2, 4);
        p.vel.set(dx / d * sp, fx.rand(1.5, 3.5), dz / d * sp); p.gravity = .7; p.drag = .8; p.floor = c.y;
        p.spin.set(fx.rand(-10, 10), fx.rand(-10, 10), fx.rand(-10, 10));
        p.life = p.max = fx.rand(.8, 1.3); p.land = 'vanish'; p.shrink = .3;
      }
      cracks.length = snow.length = 0;
      release();
    },
    remove() { if (!done) release(); },
    get stage() { return stage; },
    update(dt) {
      if (done) return false;
      if (!dome.alive) { release(); return false; }   // FX.clear took it
      age += dt; stir = Math.max(0, stir - dt * .8);
      while (script.length && age >= script[0]) { script.shift(); if (script.length) globe.crack(age * 2.3); else { globe.shatter(); return false; } }
      for (const s of snow) {   // drifting down and round; a hit stirs it up
        s.h -= s.fall * dt * (1 + 2 * stir); s.yaw += dt * (.4 + 3 * stir);
        if (s.h < .04) { s.h = fx.rand(.75, 1); s.yaw = fx.rand(0, Math.PI * 2); }
      }
      place();
      return true;
    },
  };
  return globe;
}, [{demo: true}]);
