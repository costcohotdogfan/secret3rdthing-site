// Task 138 (overhauled for dark gore direction): visceral directional arterial blood & gore bursts.
// Keeps the 'eggnog' registry key for full backwards compatibility across all callers.
//   FX.spawn('eggnog', {x, y, z}, {big, drips, puddle, ground, dir, gore, demon})
//     big:   true on kills, headshots, slams, shivs — massive arterial spray, gibs, mist & wide pool
//     dir:   optional {x, y, z} impact direction — jets blood spray & gibs away from the blast
//     gore:  extra chunky flesh gibs & arterial mist even on non-fatal hits
//     demon: adds blackened-crimson ichor + scorching hellfire flame shards & embers
FX.SETTINGS.eggnog = {
  small: 10, big: 28, puddleIn: .22, puddleLife: 9.5,
  color: 0xa60c18, bright: 0xd91122, dark: 0x5c040a, nutmeg: 0x3b0308,
};
FX.define('eggnog', (at, o, fx) => {
  const S = FX.SETTINGS.eggnog, big = !!o.big, gore = o.gore ?? big, demon = !!o.demon, ground = o.ground ?? 0;
  const pos = {x: at.x, y: at.y, z: at.z};
  const n = o.drips ?? (big ? S.big : S.small), puddle = o.puddle ?? big;
  const BLOOD = demon ? [S.dark, S.color, 0x380207, 0x8a0814] : [S.color, S.bright, S.dark, S.color];

  // Optional directional blast vector (normalized in XZ) so shotgun hits blow gore out the back
  let dx = 0, dz = 0, hasDir = false;
  if (o.dir) {
    const dl = Math.hypot(o.dir.x || 0, o.dir.z || 0);
    if (dl > 1e-4) { dx = o.dir.x / dl; dz = o.dir.z / dl; hasDir = true; }
  }

  // 1) High-velocity arterial blood spray & heavy droplets that stick flat on the floor
  for (let i = 0; i < n; i++) {
    const p = fx.piece('drip', BLOOD[i % BLOOD.length]);
    if (!p) return null;
    const directed = hasDir && i < n * .72;
    const a = directed ? Math.atan2(dz, dx) + fx.rand(-.58, .58) : fx.rand(0, Math.PI * 2);
    const sp = directed ? fx.rand(2.4, 6.2) * (big ? 1.35 : 1) : fx.rand(1.0, 3.6) * (big ? 1.3 : 1);
    p.pos.set(pos.x + fx.rand(-.14, .14), pos.y + fx.rand(-.18, .22), pos.z + fx.rand(-.14, .14));
    p.vel.set(Math.cos(a) * sp, fx.rand(.8, big ? 4.4 : 2.9), Math.sin(a) * sp);
    p.size = fx.rand(.08, .17) * (big ? 1.3 : 1);
    p.life = p.max = fx.rand(6.0, 9.5); p.drag = .55; p.gravity = 1.15;
    p.floor = ground; p.land = 'stick'; p.stretch = true; p.shrink = 1.6;
  }

  // 2) Chunky visceral gore gibs (tumbling dark-crimson cubes & flat jagged shards)
  const gibCount = big ? (demon ? 22 : 16) : (gore ? 7 : 3);
  for (let i = 0; i < gibCount; i++) {
    const shape = i % 3 === 0 ? 'shard' : 'cube';
    const col = i % 4 === 0 ? S.nutmeg : BLOOD[i % BLOOD.length];
    const p = fx.piece(shape, col);
    if (!p) break;
    const directed = hasDir && i < gibCount * .65;
    const a = directed ? Math.atan2(dz, dx) + fx.rand(-.75, .75) : fx.rand(0, Math.PI * 2);
    const sp = fx.rand(1.4, big ? 5.6 : 3.4);
    p.pos.set(pos.x + fx.rand(-.12, .12), pos.y + fx.rand(-.12, .18), pos.z + fx.rand(-.12, .12));
    p.vel.set(Math.cos(a) * sp, fx.rand(1.4, big ? 4.8 : 2.8), Math.sin(a) * sp);
    p.spin.set(fx.rand(-16, 16), fx.rand(-16, 16), fx.rand(-16, 16));
    p.size = fx.rand(.05, big ? .13 : .085);
    p.life = p.max = fx.rand(4.5, 8.0); p.bounce = .28; p.drag = .45;
    p.floor = ground + .018; p.shrink = 1.1;
  }

  // 3) Wet crimson blood-mist flash & expanding mid-air mist puffs
  const gPop = fx.glow(demon ? 'ember' : 'arterial', pos.x, pos.y, pos.z, big ? 1.65 : .85, big ? .24 : .14);
  if (gPop) { gPop.peak = big ? .72 : .48; gPop.grow = .45; }
  const mistN = big ? 3 : 1;
  for (let i = 0; i < mistN; i++) {
    const pf = fx.puff(S.color, pos.x + fx.rand(-.2, .2), pos.y + fx.rand(-.1, .25), pos.z + fx.rand(-.2, .2), big ? fx.rand(.7, 1.2) : .55, big ? .65 : .4);
    if (pf) {
      pf.peak = big ? .36 : .24; pf.grow = 1.15; pf.fade = .25;
      pf.vel.set((hasDir ? dx * 1.4 : 0) + fx.rand(-.4, .4), fx.rand(.2, .6), (hasDir ? dz * 1.4 : 0) + fx.rand(-.4, .4));
    }
  }

  // 4) Demon bonus: searing hellfire flame shards & hot embers erupting from the wound
  if (demon) {
    const fn = big ? 14 : 6;
    for (let i = 0; i < fn; i++) {
      const p = fx.piece('flame', i % 3 === 0 ? 'firecore' : i % 2 ? 'ember' : 'red');
      if (!p) break;
      const a = fx.rand(0, Math.PI * 2), sp = fx.rand(1.2, big ? 4.4 : 2.6);
      p.pos.set(pos.x + fx.rand(-.18, .18), pos.y + fx.rand(-.1, .25), pos.z + fx.rand(-.18, .18));
      p.vel.set(Math.cos(a) * sp, fx.rand(1.5, big ? 4.6 : 2.8), Math.sin(a) * sp);
      p.spin.set(fx.rand(-12, 12), fx.rand(-12, 12), fx.rand(-12, 12));
      p.size = fx.rand(.1, big ? .22 : .14);
      p.gravity = -.18; p.drag = 1.1; p.floor = -10;
      p.life = p.max = fx.rand(.35, .75); p.shrink = p.max;
    }
  }

  if (!puddle) return null;

  // 5) Wide layered glossy blood pool spreading on the floor
  const blobs = [];
  for (let i = 0, m = 5; i < m; i++) {
    const p = fx.piece('drip', i === 0 ? S.dark : S.color);
    if (!p) break;
    const a = i / m * Math.PI * 2 + fx.rand(-.4, .4), r = i ? fx.rand(.12, .38) : 0;
    const ox = hasDir ? dx * .22 : 0, oz = hasDir ? dz * .22 : 0;
    p.pos.set(pos.x + ox + Math.cos(a) * r, ground + .012 + i * .001, pos.z + oz + Math.sin(a) * r);
    p.rot.set(0, fx.rand(0, 6.3), 0); p.flat = true; p.vel.set(0, 0, 0);
    p.life = p.max = S.puddleLife + S.puddleIn; p.shrink = S.puddleLife * .75;
    blobs.push({p, size: (i ? fx.rand(.28, .44) : fx.rand(.48, .62)) * (big ? 1.1 : .75)});
    p.size = 0;
  }
  const rim = fx.ring(S.color, pos.x, ground + .02, pos.z, .92 * (big ? 1 : .7), S.puddleLife + S.puddleIn);
  if (rim) { rim.opacity = .36; rim.from = .18; rim.ease = k => fx.ease.outCubic(Math.min(1, k * (S.puddleLife + S.puddleIn) / S.puddleIn)); }
  return {update(dt, age) {
    const k = fx.ease.outCubic(Math.min(1, age / S.puddleIn));
    for (const b of blobs) if (b.p.alive) b.p.size = b.size * k;
    return age < S.puddleIn;
  }};
}, [{big: false}, {big: true, gore: true}, {big: true, demon: true}]);
