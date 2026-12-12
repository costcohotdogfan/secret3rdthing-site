// Task 148: fire and embers. A fuel barrel that goes up (task 23) burns where
// it stood: flames lick up its outline (chunky full-colour shards, white and
// gold low, ember orange, red at the tips, rising and shrinking), the flames
// burn down over a couple of seconds, and embers and cinders keep drifting up
// for a few seconds after. The flare gun's hit gets the same flame lick, short
// and small.
// FX.spawn('fire', {x, y, z}, {radius, height, burn, lick, ground})
//   x/z the barrel's middle, y its foot (or ground: the deck, 0); radius (.42)
//   and height (1.35) its outline (world.js's barrel); burn (2.4) s of flames
//   lick: true  the flare's: .5 s round a small outline (radius .2, height .5
//               unless given), a few embers
// One runner burns every site, so a chain of barrels (the depot's rows go up
// together) takes one effect slot: each site burns thinner when many do, and
// only the newest few throw firelight, so neighbours don't stack to white.
FX.SETTINGS.fire = {
  flames: 60, embers: 10,      // per second each, at full fuel, one site on its own
  emberTime: 4.5,              // s embers keep coming after it goes up
  burn: 2.4,
  sites: 12, lights: 4,        // most sites burning at once; most of them giving off light
};
FX.define('fire', (() => {
  const sites = [];
  let runner = null, recent = 0;
  const FLAME_LOW = ['white', 'gold', 'gold', 'ember'], FLAME_HIGH = ['ember', 'red', 'red', 'gold'];
  const CINDER = [0x2a1d1c, 0x5a2a1c, 0x8e3526];

  function flame(s, fuel, fx) {
    const {pos, R, H, lick} = s, a = fx.rand(0, Math.PI * 2), r = R * fx.rand(.7, 1.05), up = fx.rand(0, .35) * H * (.4 + .6 * fuel);
    const p = fx.piece('flame', fx.pick(up < H * .18 ? FLAME_LOW : FLAME_HIGH));
    p.pos.set(pos.x + Math.cos(a) * r, pos.y + up, pos.z + Math.sin(a) * r);
    const rise = fx.rand(1.6, 2.8) * (lick ? .7 : 1) * (.55 + .45 * fuel);
    p.vel.set(-Math.cos(a) * fx.rand(.1, .4), rise, -Math.sin(a) * fx.rand(.1, .4));   // up and leaning in: licking the outline
    p.spin.set(fx.rand(-5, 5), fx.rand(-9, 9), fx.rand(-5, 5));
    p.size = fx.rand(.16, .28) * (lick ? .75 : 1) * (.6 + .4 * fuel);
    p.gravity = -.15; p.drag = 1.2; p.floor = -10;
    p.life = p.max = fx.rand(.35, .6) * (H / 1.35 * .5 + .5); p.shrink = p.max;   // shrinks the whole way up
  }
  function ember(s, fuel, fx) {
    const {pos, R, H, lick} = s, cinder = Math.random() < .35, a = fx.rand(0, Math.PI * 2), r = R * fx.rand(0, .9);
    const p = fx.piece(cinder ? 'cube' : 'flame', cinder ? fx.pick(CINDER) : fx.pick(['gold', 'ember', 'ember', 'red']));
    p.pos.set(pos.x + Math.cos(a) * r, pos.y + H * fx.rand(.4, .9) * (.5 + .5 * fuel), pos.z + Math.sin(a) * r);
    p.vel.set(fx.rand(-.5, .5), fx.rand(.8, 1.8) * (cinder ? .7 : 1), fx.rand(-.5, .5));
    p.spin.set(fx.rand(-8, 8), fx.rand(-8, 8), fx.rand(-8, 8));
    p.size = cinder ? fx.rand(.05, .08) : fx.rand(.045, .07);
    p.gravity = cinder ? -.02 : -.06; p.drag = .7; p.floor = -10;
    p.life = p.max = fx.rand(1.1, 2) * (lick ? .6 : 1); p.shrink = .6;
  }

  return (pos, o, fx) => {
    const S = FX.SETTINGS.fire, lick = !!o.lick;
    const s = {pos: {x: pos.x, y: o.ground ?? pos.y, z: pos.z}, lick,
      R: o.radius ?? (lick ? .2 : .42), H: o.height ?? (lick ? .5 : 1.35),
      burn: o.burn ?? (lick ? .5 : S.burn), emberTime: lick ? .9 : S.emberTime,
      age: 0, flameAcc: 0, emberAcc: 0, glowIn: 0};
    // The flash as it catches; a chain goes up several at a tick, so only the
    // first couple pop white and the first few bloom.
    const mid = s.pos.y + s.H * .5;
    if (recent < 2) fx.glow('white', s.pos.x, mid, s.pos.z, lick ? .7 : 1.6, .12).grow = .2;
    if (recent < 4) { const bloom = fx.glow('ember', s.pos.x, mid, s.pos.z, lick ? 1.4 : 3.2, lick ? .35 : .6); bloom.peak = recent < 2 ? .8 : .5; bloom.grow = .5; }
    recent++;
    if (sites.length >= S.sites) sites.shift();
    sites.push(s);
    if (runner && fx.running(runner)) return null;
    runner = {update(dt) {
      recent = Math.max(0, recent - dt * 6);
      const share = 1 / Math.max(1, sites.length / 2);   // a chain of barrels: thinner each
      for (let i = sites.length - 1; i >= 0; i--) {
        const q = sites[i];
        q.age += dt;
        const fuel = q.age < q.burn ? 1 - fx.ease.inQuad(q.age / q.burn) : 0;
        if (fuel > 0) {
          q.flameAcc += dt * S.flames * (q.lick ? .8 : 1) * share * (.35 + .65 * fuel);
          while (q.flameAcc >= 1) { q.flameAcc -= 1; flame(q, fuel, fx); }
          q.glowIn -= dt;
          if (q.glowIn <= 0 && i >= sites.length - S.lights) {   // the fire's light, flickering (the newest few)
            q.glowIn = fx.rand(.09, .16);
            const g = fx.glow(Math.random() < .5 ? 'ember' : 'gold', q.pos.x + fx.rand(-.1, .1), q.pos.y + q.H * fx.rand(.35, .6), q.pos.z + fx.rand(-.1, .1),
              (q.lick ? 1.1 : 2.6) * (.6 + .4 * fuel), .2);
            g.peak = (.45 + .25 * fuel) * (sites.length > 2 ? .65 : 1); g.grow = .15;
          }
        }
        if (q.age < q.emberTime) {
          q.emberAcc += dt * S.embers * (q.lick ? .6 : 1) * share * (.3 + .7 * (1 - q.age / q.emberTime));
          while (q.emberAcc >= 1) { q.emberAcc -= 1; ember(q, fuel, fx); }
        }
        if (q.age >= Math.max(q.burn, q.emberTime)) sites.splice(i, 1);
      }
      if (sites.length) return true;
      runner = null;
      return false;
    }};
    return runner;
  };
})(), [{ground: 0}, {lick: true}]);
