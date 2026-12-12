// Task 136 stock effect: a glow that swells and fades (pickups, heals, the
// grenade's gold flash). FX.spawn('glow', {x, y, z}, {color, size, life, pulses})
//   color  palette name or hex (gold); size 1 is about a tile across;
//   life   seconds (.7); pulses > 1 throbs that many times while it fades
FX.define('glow', (pos, o, fx) => {
  const S = o.size ?? 1, life = o.life ?? .7, pulses = o.pulses ?? 1;
  const outer = fx.glow(o.color || 'gold', pos.x, pos.y, pos.z, 2 * S, life);
  outer.grow = .5; outer.pulses = pulses; outer.peak = 1;
  const core = fx.glow('white', pos.x, pos.y, pos.z, .7 * S, life * .7);
  core.grow = .3; core.pulses = pulses; core.peak = .6;
}, [{}, {color: 'green', pulses: 3, life: 1.3}, {color: 'red', size: 1.6}]);
