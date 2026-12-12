// Task 136 stock effect: a coloured shard burst (the shape task 137's ornament
// shatter builds on). FX.spawn('burst', {x, y, z}, {colors, size, glass, ground})
//   colors  palette names or hex, default red/green/gold; size 1 = a sack bonk
//   glass   bauble-glass shards instead of solid ones; ground = deck height (0)
// Timing after Sprite Fusion's impact: a hot pop for ~2 frames, a ring easing
// out over ~.2 s, fast glints gone in .25-.4 s, shards that bounce and settle.
FX.define('burst', (pos, o, fx) => {
  const S = o.size ?? 1, colors = o.colors || ['red', 'green', 'gold'], ground = o.ground ?? 0;
  const n = Math.round(4 + 8 * S);
  for (let i = 0; i < n; i++) {
    const p = fx.piece(o.glass ? 'glass' : 'shard', colors[i % colors.length]);
    const a = fx.rand(0, Math.PI * 2), sp = fx.rand(1.5, 4) * (.6 + .4 * S);
    p.pos.set(pos.x, pos.y, pos.z);
    p.vel.set(Math.cos(a) * sp, fx.rand(2, 4.5), Math.sin(a) * sp);
    p.spin.set(fx.rand(-12, 12), fx.rand(-12, 12), fx.rand(-12, 12));
    p.size = fx.rand(.14, .22) * (.75 + .25 * S);
    p.life = p.max = fx.rand(.9, 1.4); p.bounce = .35; p.drag = .5; p.floor = ground; p.shrink = .3;
  }
  for (let i = 0, m = Math.round(2 + 3 * S); i < m; i++) {   // hot glints, gone before they land
    const p = fx.piece('flake', i % 2 ? 'white' : 'gold');
    const a = fx.rand(0, Math.PI * 2), sp = fx.rand(4, 6.5);
    p.pos.set(pos.x, pos.y, pos.z);
    p.vel.set(Math.cos(a) * sp, fx.rand(1, 3), Math.sin(a) * sp);
    p.spin.set(0, fx.rand(-20, 20), 0);
    p.size = .08; p.life = p.max = fx.rand(.25, .4); p.gravity = .45; p.drag = 2.2; p.land = 'vanish'; p.floor = ground; p.shrink = .15;
  }
  const pop = fx.glow('white', pos.x, pos.y, pos.z, .9 * S + .3, .12); pop.grow = .2;
  fx.glow(colors[0], pos.x, pos.y, pos.z, 1.6 * S + .4, .32).peak = .8;
  fx.ring('gold', pos.x, ground + .03, pos.z, .9 * S + .2, .22);
}, [{size: .6}, {size: 1.4}, {size: .8, glass: true, colors: ['glass', 'white']}]);
