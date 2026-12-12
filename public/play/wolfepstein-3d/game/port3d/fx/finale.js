// Task 141: finale touch-ups, three small effects fps.js fires.

// The present grenade goes off: heavy incendiary detonation — blazing fireball flash,
// rising flame tongues, scorching shrapnel, dark charred soot/cinders, and just a handful
// of tiny smoldering red-gold scraps (replacing the old bright party-paper confetti).
// FX.spawn('giftwrap', {x, y, z}, {radius, ground})
FX.define('giftwrap', (pos, o, fx) => {
  const ground = o.ground ?? 0, radius = o.radius ?? 2.6;
  const flash = fx.glow('ember', pos.x, pos.y + .35, pos.z, 5.6, .48); if (flash) { flash.grow = .55; flash.peak = .95; }
  const core = fx.glow('firecore', pos.x, pos.y + .3, pos.z, 2.3, .16); if (core) { core.grow = .25; core.peak = 1; }
  const ring = fx.ring('ember', pos.x, ground + .03, pos.z, radius * 1.08, .32); if (ring) ring.opacity = .9;
  // Blazing flame tongues erupting upward & outward
  const FLAMES = ['firecore', 'ember', 'ember', 'red', 'gold'];
  for (let i = 0; i < 20; i++) {
    const p = fx.piece('flame', FLAMES[i % FLAMES.length]);
    if (!p) break;
    const a = fx.rand(0, Math.PI * 2), sp = fx.rand(1.8, 5.6);
    p.pos.set(pos.x + fx.rand(-.2, .2), pos.y + fx.rand(0, .25), pos.z + fx.rand(-.2, .2));
    p.vel.set(Math.cos(a) * sp, fx.rand(2.4, 6.2), Math.sin(a) * sp);
    p.spin.set(fx.rand(-12, 12), fx.rand(-12, 12), fx.rand(-12, 12));
    p.size = fx.rand(.2, .38); p.gravity = -.12; p.drag = 1.5; p.floor = -10;
    p.life = p.max = fx.rand(.38, .72); p.shrink = p.max;
  }
  // Dark charred shrapnel, hot cinders & soot debris skidding across the deck
  const DEBRIS = ['char', 'soot', 'char', 'ember', 'blood'];
  for (let i = 0; i < 16; i++) {
    const p = fx.piece(i % 2 ? 'shard' : 'cube', DEBRIS[i % DEBRIS.length]);
    if (!p) break;
    const a = fx.rand(0, Math.PI * 2), sp = fx.rand(3.8, 8.8);
    p.pos.set(pos.x, pos.y + .12, pos.z);
    p.vel.set(Math.cos(a) * sp, fx.rand(1.8, 5.4), Math.sin(a) * sp);
    p.spin.set(fx.rand(-20, 20), fx.rand(-20, 20), fx.rand(-20, 20));
    p.size = fx.rand(.07, .15); p.drag = .55; p.bounce = .32; p.floor = ground;
    p.life = p.max = fx.rand(.9, 1.7); p.shrink = .35;
  }
  // Fast scorching sparks & a few tiny smoldering crimson-gold shrapnel strips
  for (let i = 0; i < 10; i++) {
    const p = fx.piece('flame', i < 5 ? 'spark' : (i % 2 ? 'red' : 'gold'));
    if (!p) break;
    const a = fx.rand(0, Math.PI * 2), sp = fx.rand(6, 10.5);
    p.pos.set(pos.x, pos.y + .2, pos.z);
    p.vel.set(Math.cos(a) * sp, fx.rand(1.2, 4.2), Math.sin(a) * sp);
    p.size = fx.rand(.06, .11); p.gravity = .55; p.drag = 2.0; p.land = 'vanish';
    p.floor = ground; p.life = p.max = fx.rand(.22, .42); p.shrink = .16;
  }
  // Short ground flame lick if fire effect is loaded
  if (fx.has('fire')) fx.spawn('fire', {x: pos.x, y: ground, z: pos.z}, {lick: true, radius: .42, height: .9, burn: .75, ground});
}, [{}]);

// Shotgun muzzle fire & Dragon's Breath cone (replaces old muzzle sparkle/confetti).
// FX.spawn('muzzlefire', {x, y, z}, {dir: {x, y, z}, power, dragonsBreath})
FX.define('muzzlefire', (pos, o, fx) => {
  const dir = o.dir || {x: 1, y: 0, z: 0};
  const dl = Math.hypot(dir.x || 0, dir.y || 0, dir.z || 0) || 1;
  const dx = dir.x / dl, dy = (dir.y || 0) / dl, dz = dir.z / dl;
  const power = o.power || 0, dragon = !!o.dragonsBreath;
  const count = dragon ? 16 : 9 + power * 4;
  const COLS = dragon ? ['firecore', 'ember', 'red', 'gold', 'ember'] : ['firecore', 'spark', 'ember', 'red'];
  for (let i = 0; i < count; i++) {
    const p = fx.piece('flame', COLS[i % COLS.length]);
    if (!p) break;
    const spread = dragon ? .48 : .26 + power * .08;
    const sp = fx.rand(4.5, dragon ? 11.5 : 8.5 + power * 2);
    const vx = dx + fx.rand(-spread, spread), vy = dy + fx.rand(-spread * .6, spread * .7), vz = dz + fx.rand(-spread, spread);
    p.pos.set(pos.x + dx * .15, pos.y + dy * .15, pos.z + dz * .15);
    p.vel.set(vx * sp, vy * sp, vz * sp);
    p.spin.set(fx.rand(-18, 18), fx.rand(-18, 18), fx.rand(-18, 18));
    p.size = fx.rand(.055, dragon ? .15 : .11 + power * .025);
    p.gravity = dragon ? -.05 : .25; p.drag = 3.2; p.land = 'vanish'; p.floor = -10;
    p.life = p.max = fx.rand(.12, dragon ? .34 : .22 + power * .04); p.shrink = p.max;
  }
  const g = fx.glow(dragon ? 'ember' : 'firecore', pos.x + dx * .22, pos.y + dy * .22, pos.z + dz * .22, dragon ? 1.55 : 1.05 + power * .3, dragon ? .16 : .11);
  if (g) { g.peak = .88; g.grow = .35; }
  // Brief dark gunsmoke / soot wisp
  const sm = fx.puff('char', pos.x + dx * .45, pos.y + dy * .25, pos.z + dz * .45, dragon ? .75 : .5, .42);
  if (sm) { sm.peak = .16; sm.grow = 1.2; sm.vel.set(dx * 1.4, .45, dz * 1.4); }
}, [{dir: {x: 1, y: 0, z: 0}, dragonsBreath: true}]);

// A cookie heals Santa: crumbs and drops of milk rise off him and shrink away.
// FX.spawn('cookieheal', {x, y, z}, {angle})
//   x/z Santa, y the deck; angle = where he's looking: first person, so the
//   crumbs rise through the bottom of his view, about a tile in front
FX.define('cookieheal', (pos, o, fx) => {
  const CRUMB = [0xc98d4b, 0xa8692f, 0xd9a865, 0x4a2a18];
  const ahead = o.angle != null, ax = ahead ? Math.cos(o.angle) : 0, az = ahead ? Math.sin(o.angle) : 0;
  const spot = (p, h0, h1) => {
    const a = ahead ? o.angle + fx.rand(-.75, .75) : fx.rand(0, Math.PI * 2), d = ahead ? fx.rand(1.1, 1.6) : fx.rand(.15, .5);
    p.pos.set(pos.x + Math.cos(a) * d, pos.y + fx.rand(h0, h1), pos.z + Math.sin(a) * d);
  };
  const lo = ahead ? 1 : .5, hi = ahead ? 1.35 : 1.2, S = ahead ? .5 : 1;   // first person: a tile away, so smaller
  for (let i = 0; i < 10; i++) {   // crumbs, tumbling up
    const p = fx.piece('cube', CRUMB[i % CRUMB.length]); spot(p, lo, hi);
    p.vel.set(fx.rand(-.3, .3), fx.rand(.4, .9), fx.rand(-.3, .3));
    p.spin.set(fx.rand(-6, 6), fx.rand(-6, 6), fx.rand(-6, 6));
    p.size = fx.rand(.05, .09) * S; p.gravity = -.22; p.drag = 1; p.floor = -10;
    p.life = p.max = fx.rand(1, 1.5); p.shrink = .55;
  }
  for (let i = 0; i < 7; i++) {   // milk drops, stretched along their rise
    const p = fx.piece('drip', 'white'); spot(p, lo - .05, hi);
    p.vel.set(fx.rand(-.2, .2), fx.rand(.6, 1.1), fx.rand(-.2, .2));
    p.size = fx.rand(.05, .08) * S; p.gravity = -.3; p.drag = .8; p.floor = -10; p.stretch = true;
    p.life = p.max = fx.rand(.9, 1.3); p.shrink = .5;
  }
  const g = fx.glow('gold', pos.x + ax * 1.4, pos.y + (ahead ? 1.2 : .9), pos.z + az * 1.4, ahead ? 1 : 1.4, .7);
  g.peak = .35; g.grow = .5;
}, [{}, {angle: 0}]);

// Coal: a glint while it lies there to be picked up ({glint: true}), and a
// small sparkle when Santa takes it (fps.js puts that in front of him: on
// the coal itself he'd hide it).
// FX.spawn('coalsparkle', {x, y, z}, {glint})
FX.define('coalsparkle', (pos, o, fx) => {
  if (o.glint) {
    const g = fx.glow('white', pos.x + fx.rand(-.1, .1), pos.y + fx.rand(.05, .2), pos.z + fx.rand(-.1, .1), .4, .35);
    g.grow = .1; g.peak = .9;
    return;
  }
  const g = fx.glow('gold', pos.x, pos.y, pos.z, 1.5, .6); g.pulses = 2; g.grow = .4;
  fx.glow('white', pos.x, pos.y, pos.z, .7, .3).grow = .2;
  for (let i = 0; i < 8; i++) {   // a few glints popping out of it
    const p = fx.piece('flake', i % 2 ? 'gold' : 'white'), a = i / 8 * Math.PI * 2;
    p.pos.set(pos.x, pos.y, pos.z); p.vel.set(Math.cos(a) * 1.2, fx.rand(1.5, 2.5), Math.sin(a) * 1.2);
    p.spin.set(0, fx.rand(-14, 14), 0); p.size = .1; p.gravity = .4; p.drag = 1.5;
    p.floor = pos.y - .6; p.land = 'vanish'; p.life = p.max = fx.rand(.45, .65); p.shrink = .2;
  }
}, [{}, {glint: true}]);

// Task 152: the shotgun's spent shells, three tiny red and white candy canes
// kicked out of the right side. {x, z}: which way is his right.
FX.define('caneshells', (pos, o, fx) => {
  for (let i = 0; i < 3; i++) {
    const p = fx.piece('cube', i % 2 ? 'white' : 'red');
    p.pos.set(pos.x, pos.y, pos.z);
    p.vel.set((o.x || 0) * fx.rand(1.4, 2.6), fx.rand(1.6, 2.8), (o.z || 0) * fx.rand(1.4, 2.6));
    p.spin.set(fx.rand(-16, 16), fx.rand(-16, 16), fx.rand(-16, 16));
    p.size = .05; p.life = p.max = .9; p.bounce = .35; p.floor = 0; p.shrink = .3;
  }
}, [{x: 1, z: 0}]);
