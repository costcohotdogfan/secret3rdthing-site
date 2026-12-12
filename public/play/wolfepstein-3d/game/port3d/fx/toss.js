// Sneak-mode coal resolves on release and cookie on press. This draws the throw. combat.js spawns
// FX.spawn('toss', santaPos, {kind, to, release, treat, treats}):
//   hold    the coal / cookie sits in his hand (visuals.js's `hand`, posed by
//           combat.throwing) through the wind-up, `release` s
//   fly     it leaves his hand and arcs to `to` (the guard where he stood at the
//           throw, the barrel, the deck or the wall) in SETTINGS.toss.flight s,
//           tumbling, with a trail: soot and embers off coal, crumbs off a cookie
//   land    coal: 'coalhit' (dark sparks) and it bounces off; cookie: 'crumbs'
//           and it lies on the deck while the treat is there (stealth.js's dogs:
//           untaken, or a dog on his way to it), crumbs again when it's eaten
// FX.tosses lists the live ones ({kind, phase, pos}) for probes and the self-test.
FX.SETTINGS.toss = {flight: .35, apex: .45, apexPerTile: .1, trailEvery: .03, coal: 0x2b2e35, cookie: 0xd5aa62, crumb: 0xa8743a};
FX.tosses = [];

// Both throw types describe their flight by endpoints and height above the chord at its midpoint.
FX.throwPreview = function (THREE, scene) {
  const count = 25, geometry = new THREE.BufferGeometry();
  const positions = new THREE.Float32BufferAttribute(count * 3, 3);
  geometry.setAttribute('position', positions);
  const dots = new THREE.Points(geometry, new THREE.PointsMaterial({size: 2.6, sizeAttenuation: false, color: 0xffbd42, depthTest: false, depthWrite: false, transparent: true, toneMapped: false}));
  dots.frustumCulled = false;
  const ring = new THREE.Mesh(new THREE.RingGeometry(.29, .39, 40), new THREE.MeshBasicMaterial({depthTest: false, depthWrite: false, transparent: true, toneMapped: false}));
  dots.renderOrder = ring.renderOrder = 8;
  ring.rotation.x = -Math.PI / 2;
  const group = new THREE.Group();
  group.add(dots, ring); scene.add(group); group.visible = false;
  return {
    hide() { group.visible = false; },
    show(x, h, y, tx, th, ty, apex, power, lock) {
      group.visible = true;
      const color = dots.material.color;
      color.setHSL(lock ? .035 : .12 - .045 * power, .95, .53 + power ** 4 * .35);
      ring.material.color.copy(color);
      ring.position.set(tx, .095, ty);
      for (let i = 0; i < count; i++) {
        const u = (i + 1) / count;
        positions.setXYZ(i, x + (tx - x) * u, h + (th - h) * u + 4 * apex * u * (1 - u), y + (ty - y) * u);
      }
      positions.needsUpdate = true;
    }
  };
};
FX.coalApex = power => .35 - .28 * power;

FX.define('toss', (pos, o, fx) => {
  const S = fx.SETTINGS.toss, THREE = fx.three, cookie = o.kind === 'cookie';
  const power = o.power == null ? null : Math.max(0, Math.min(1, o.power));
  const flight = power == null ? S.flight : o.quick ? .2 : .28 - .1 * power;
  const ang = o.angle ?? 0;
  // Without a rig hand (in the box, the demo): from in front of his chest.
  const fallback = new THREE.Vector3(pos.x + Math.cos(ang) * .3, pos.y || .95, pos.z + Math.sin(ang) * .3);
  const to = o.to ? new THREE.Vector3(o.to.x, o.to.y ?? .06, o.to.z) : new THREE.Vector3(pos.x + 3, .06, pos.z);
  const hold = o.release ?? 0, start = new THREE.Vector3();
  const item = fx.piece(cookie ? 'flake' : 'drip', cookie ? S.cookie : S.coal);
  item.size = cookie ? .2 : .17; item.gravity = 0; item.drag = 0; item.shrink = .2; item.life = item.max = hold + S.flight + .5;
  item.spin.set(0, 0, 0); if (cookie) item.rot.set(0, item.rot.y, 0);
  const rec = {kind: cookie ? 'cookie' : 'coal', phase: 'hold', pos: item.pos};
  FX.tosses.push(rec);
  const handAt = out => { const h = window.Port3D && Port3D.visuals && Port3D.visuals.hand; return out.copy(h || fallback); };
  handAt(item.pos);
  // Coal is dark on a dark deck: a hot ember glow rides with it so it reads at 640.
  const hot = cookie ? null : fx.glow('ember', item.pos.x, item.pos.y, item.pos.z, .7, 1);
  if (hot) { hot.grow = 0; hot.peak = .85; }
  const follow = () => { if (hot && hot.alive) { hot.pos.copy(item.pos); hot.life = hot.max; } };
  let trail = 0, apex = 0;
  const done = () => { if (hot) fx.release(hot); const i = FX.tosses.indexOf(rec); if (i >= 0) FX.tosses.splice(i, 1); rec.phase = 'done'; return false; };
  const onDeck = () => o.treat && (!o.treats || o.treats.includes(o.treat)) &&
    (!o.treat.taken || (window.Stealth && Stealth.guards.some(g => g.treat === o.treat)));
  return {
    rec,
    update(dt, age) {
      if (!item.alive) return done();   // FX.clear, or the pool took it back
      if (rec.phase === 'hold') {
        if (age < hold) {
          handAt(item.pos);
          if (window.Port3D && Port3D.sprites && Port3D.sprites.enabled) item.pos.y = -5;   // task 180: the sprite's wind-up frame has it in his fist already
          follow(); return true;
        }
        handAt(start); item.pos.copy(start); rec.phase = 'fly';
        apex = power != null ? FX.coalApex(power) : S.apex + S.apexPerTile * Math.hypot(to.x - start.x, to.z - start.z);
        if (cookie) item.spin.set(0, 16, 0); else item.spin.set(fx.rand(-14, 14), fx.rand(-14, 14), fx.rand(-14, 14));
      }
      if (rec.phase === 'fly') {
        const u = Math.min(1, (age - hold) / flight);
        item.pos.lerpVectors(start, to, u); item.pos.y += apex * 4 * u * (1 - u);
        if (cookie) item.rot.x = Math.sin(age * 9) * .35;   // a frisbee wobble
        follow();
        for (trail += dt; trail >= S.trailEvery && u < 1; trail -= S.trailEvery) {
          const p = item.pos;
          if (cookie) {
            const c = fx.piece('cube', Math.random() < .5 ? S.cookie : S.crumb);
            c.pos.copy(p); c.vel.set(fx.rand(-.4, .4), fx.rand(-.2, .4), fx.rand(-.4, .4));
            c.size = fx.rand(.03, .05); c.life = c.max = fx.rand(.3, .5); c.bounce = .2; c.shrink = .2; c.spin.set(fx.rand(-9, 9), 0, fx.rand(-9, 9));
            fx.glow('eggnog', p.x, p.y, p.z, .28, .16).peak = .35;
          } else {
            const e = fx.piece('flame', Math.random() < .6 ? 'ember' : 'gold');
            e.pos.copy(p); e.vel.set(fx.rand(-.5, .5), fx.rand(.2, .8), fx.rand(-.5, .5));
            e.size = fx.rand(.035, .055) * (1 + (power || 0)); e.life = e.max = fx.rand(.14, .24); e.gravity = .2; e.drag = 2; e.land = 'vanish'; e.shrink = .14;
            const s = fx.piece('cube', S.coal);
            s.pos.copy(p); s.vel.set(fx.rand(-.3, .3), fx.rand(-.1, .3), fx.rand(-.3, .3));
            s.size = fx.rand(.03, .05); s.life = s.max = fx.rand(.25, .4); s.gravity = .5; s.land = 'vanish'; s.shrink = .25;
            fx.glow('ember', p.x, p.y, p.z, .4, .2).peak = .5;
          }
        }
        if (u < 1) return true;
        fx.spawn(cookie ? 'crumbs' : 'coalhit', to, {size: 1 + (power || 0) * .65});
        if (!cookie) {   // it bounces off whatever it hit and settles on the deck
          const back = Math.atan2(start.z - to.z, start.x - to.x) + fx.rand(-.6, .6);
          item.vel.set(Math.cos(back) * fx.rand(.8, 1.6), fx.rand(1.2, 2.2), Math.sin(back) * fx.rand(.8, 1.6));
          item.gravity = 1; item.drag = .4; item.bounce = .35; item.floor = 0; item.shrink = .3; item.life = item.max = 1.1;
          return done();
        }
        item.pos.set(to.x, .045, to.z); item.spin.set(0, 0, 0); item.rot.set(0, item.rot.y, 0);
        rec.phase = 'deck';
        if (!o.treat) { item.life = item.max = 1.2; return done(); }
      }
      // rec.phase === 'deck': the cookie lies there for the dogs
      if (onDeck()) { item.life = item.max = 2; item.pos.set(to.x, .045, to.z); return true; }
      fx.spawn('crumbs', to, {size: .6});
      fx.release(item);
      return done();
    }};
}, [{kind: 'coal'}, {kind: 'cookie'}]);

// Coal landing: dark sparks. FX.spawn('coalhit', {x, y, z}, {size})
FX.define('coalhit', (pos, o, fx) => {
  const S = o.size ?? 1, coal = fx.SETTINGS.toss.coal;
  for (let i = 0; i < Math.round(4 + 3 * S); i++) {   // coal chips
    const p = fx.piece('shard', coal), a = fx.rand(0, Math.PI * 2), sp = fx.rand(1, 2.6);
    p.pos.set(pos.x, pos.y, pos.z); p.vel.set(Math.cos(a) * sp, fx.rand(1.2, 3), Math.sin(a) * sp);
    p.spin.set(fx.rand(-12, 12), fx.rand(-12, 12), fx.rand(-12, 12));
    p.size = fx.rand(.06, .1) * S; p.life = p.max = fx.rand(.6, 1); p.bounce = .3; p.shrink = .25;
  }
  for (let i = 0; i < Math.round(5 + 3 * S); i++) {   // sparks, gone before they land
    const p = fx.piece('flame', i % 3 ? 'ember' : 'gold'), a = fx.rand(0, Math.PI * 2), sp = fx.rand(2.5, 4.5);
    p.pos.set(pos.x, pos.y, pos.z); p.vel.set(Math.cos(a) * sp, fx.rand(.5, 2.5), Math.sin(a) * sp);
    p.size = fx.rand(.04, .07); p.life = p.max = fx.rand(.15, .3); p.gravity = .4; p.drag = 2.2; p.land = 'vanish'; p.shrink = .12;
  }
  fx.glow('ember', pos.x, pos.y, pos.z, .9 * S, .18).peak = .8;
  fx.glow('white', pos.x, pos.y, pos.z, .35 * S, .07);
  const soot = fx.puff(0x5a5e66, pos.x, Math.max(.05, pos.y - .2), pos.z, .5 * S, .45); soot.grow = 1; soot.peak = .22;
}, [{}, {size: 1.5}]);

// Cookie landing (and eaten): a crumb puff. FX.spawn('crumbs', {x, y, z}, {size})
FX.define('crumbs', (pos, o, fx) => {
  const S = o.size ?? 1, T = fx.SETTINGS.toss;
  for (let i = 0; i < Math.round(5 + 5 * S); i++) {
    const p = fx.piece('cube', i % 3 ? T.cookie : T.crumb), a = fx.rand(0, Math.PI * 2), sp = fx.rand(.6, 1.8);
    p.pos.set(pos.x, pos.y + .05, pos.z); p.vel.set(Math.cos(a) * sp, fx.rand(1, 2.4), Math.sin(a) * sp);
    p.spin.set(fx.rand(-10, 10), fx.rand(-10, 10), fx.rand(-10, 10));
    p.size = fx.rand(.035, .06); p.life = p.max = fx.rand(.5, .9); p.bounce = .25; p.shrink = .2;
  }
  const dust = fx.puff('eggnog', pos.x, .06, pos.z, .5 * S, .5); dust.grow = 1.2; dust.peak = .3;
  fx.glow('gold', pos.x, pos.y + .1, pos.z, .5 * S, .2).peak = .5;
}, [{}, {size: .6}]);
