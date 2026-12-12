// Task 185, death cutscene 5: the Yachtmaster (either part of his fight; cause 'finale' or anything while it runs).
// The deck goes dark, the chopper's searchlight sweeps in, overshoots, comes back and finds him on his
// knees. He goes down in the light. Then a long shadow falls across the pool: a man in a top hat, who
// tips it. If the Yachtmaster is on the deck (part 1) the old model wears one too and tips it in time.
// (deaths.js is the director.)
PortDeaths.define('boss', {
  duration: 4.95, cut: 4.6, slow: [.2, .9], line: {at: 2.8},
  T: {kneel: .7, sweep: [.45, 2.0], down: 2.5, shadow: [2.45, 3.15], tip: [3.3, 3.62], back: [4.0, 4.25]},
  setup(S) {
    const v = S.v = {};
    // the pool of light on the deck, and the shaft down to it
    v.pool = S.prop('decal', {w: 64, h: 64, size: 3.6, y: .034, additive: true, pixel: false, order: 3, color: 0xdfe8ff, draw(c, w) {
      const g = c.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
      g.addColorStop(0, 'rgba(255,255,255,.95)'); g.addColorStop(.62, 'rgba(255,255,255,.8)'); g.addColorStop(.8, 'rgba(255,255,255,.25)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g; c.fillRect(0, 0, w, w);
    }});
    const THREE = S.THREE;
    v.shaft = S.add(new THREE.Mesh(new THREE.CylinderGeometry(.25, 1.75, 11, 20, 1, true),
      new THREE.MeshBasicMaterial({color: 0xcfdcff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false})));
    v.shaft.renderOrder = 4; v.shaft.userData.glow = true;
    // the shadow: a man, and (its own decal, so it can tip) his bowler and the hand on its brim
    const ink = 'rgba(4,5,10,.82)';
    v.man = S.prop('decal', {w: 48, h: 96, size: 1.7, y: .04, order: 4, draw(c, w, h) {
      c.fillStyle = ink;
      c.beginPath(); c.ellipse(w * .5, h * .2, w * .17, h * .1, 0, 0, 7); c.fill();                 // head
      c.fillRect(w * .43, h * .28, w * .14, h * .06);                                                // neck
      c.beginPath(); c.moveTo(w * .2, h * .36); c.lineTo(w * .8, h * .36); c.lineTo(w * .88, h); c.lineTo(w * .12, h); c.closePath(); c.fill();   // the coat, down out of the light
      c.beginPath(); c.moveTo(w * .78, h * .37); c.lineTo(w * .98, h * .3); c.lineTo(w * .94, h * .22); c.lineTo(w * .84, h * .26); c.lineTo(w * .7, h * .42); c.closePath(); c.fill();   // the arm, up to his hat
      const g = c.createLinearGradient(0, h * .6, 0, h); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,1)');
      c.globalCompositeOperation = 'destination-out'; c.fillStyle = g; c.fillRect(0, h * .6, w, h * .4);
    }});
    v.hat = S.prop('decal', {w: 48, h: 24, size: 1.43, y: .045, order: 5, draw(c, w, h) {
      c.fillStyle = ink;
      c.fillRect(w * .26, h * .04, w * .4, h * .6);                                                  // the crown: a top hat, as Luke drew him
      c.fillRect(w * .1, h * .6, w * .74, h * .2);                                                   // the brim
      c.fillRect(w * .8, h * .5, w * .16, h * .34);                                                  // his hand on it
    }});
    v.bowler = S.prop('topper'); v.bowler.visible = false;
    v.boss = (S.P3.guards || []).find(g => g.boss) || null;
    v.from = {x: S.px + S.RIGHT.x * 8 - S.TOCAM.x * 3.5, z: S.pz + S.RIGHT.z * 8 - S.TOCAM.z * 3.5};
    v.at = {x: v.from.x, z: v.from.z};
  },
  update(S, t, dt) {
    const A = S.santa, v = S.v, T = S.def.T, R = S.RIGHT, C = S.TOCAM;
    A.frame = t < T.kneel ? (Math.floor(t * 9) % 2 ? 'hurt2' : 'hurt1') : t < T.down ? 'kneel' : 'down';
    if (S.once('kneel', T.kneel)) S.sfx('deathKneel', 'thunk');
    if (S.once('down', T.down)) { S.sfx('deathFall', 'slam'); S.dust(S.px, S.pz, 6); S.shake = .12; }
    for (const at of [.05, 1.05, 2.05, 3.05, 4.05]) if (S.once('rotor' + at, at)) S.sfx('deathRotor', 'rotor');
    // the searchlight: in from off the frame, past him, back, and on him
    const k = S.span(t, T.sweep[0], T.sweep[1]), e = S.ease(k), wob = Math.sin(k * Math.PI * 2.2) * 2.1 * (1 - k);
    const centre = {x: S.px + R.x * .45, z: S.pz + R.z * .45};
    v.at.x = S.lerp(v.from.x, centre.x, e) + C.x * wob - R.x * wob * .4;
    v.at.z = S.lerp(v.from.z, centre.z, e) + C.z * wob - R.z * wob * .4;
    const on = S.span(t, .25, .7), tight = S.lerp(1.2, 1, S.ease(S.span(t, T.sweep[1], T.sweep[1] + .25)));
    v.pool.position.set(v.at.x, .034, v.at.z); v.pool.scale.set(3.6 * tight, 1, 3.6 * tight); v.pool.material.opacity = .5 * on * (.94 + .06 * Math.sin(t * 31));
    v.shaft.position.set(v.at.x, 5.5, v.at.z); v.shaft.material.opacity = .07 * on;
    if (S.once('lock', T.sweep[1])) { S.sfx('deathLock', 'aim'); S.sfx('deathFound', 'ping'); }
    S.dark = .72 * S.ease(S.span(t, .1, 1.1));
    S.hole = {x: v.at.x, y: 0, z: v.at.z, r: .34 * tight};
    // the shadow across the light, and the tip of the hat
    const sh = S.ease(S.span(t, T.shadow[0], T.shadow[1]));
    const tip = S.ease(S.span(t, T.tip[0], T.tip[1])) * (1 - S.ease(S.span(t, T.back[0], T.back[1])));
    const mx = centre.x + R.x * 1.1 + C.x * .45, mz = centre.z + R.z * 1.1 + C.z * .45, slide = (1 - sh) * 1.6;
    const up = (d, o) => ({x: mx - C.x * d + R.x * (o || 0) + C.x * slide, z: mz - C.z * d + R.z * (o || 0) + C.z * slide});   // d tiles up the screen from the shadow's middle
    const man = up(0), hat = up(1.27 + tip * .32, tip * .28);
    v.man.position.set(man.x, .04, man.z); v.man.material.opacity = sh;
    v.hat.position.set(hat.x, .045, hat.z); v.hat.material.opacity = sh; v.hat.rotation.y = S.AZ - tip * .5;
    if (S.once('tip', T.tip[0])) S.sfx('deathBowler', 'parry');
    if (S.once('untip', T.back[1])) S.sfx('deathBowlerOn', 'tick');
    v.tip = tip;
    const c = S.ease(S.span(t, 0, 2.0)), c2 = S.ease(S.span(t, 2.2, 4.2));
    S.cam.x = S.px + R.x * (.3 * c + .45 * c2) - C.x * .25 * c2; S.cam.z = S.pz + R.z * (.3 * c + .45 * c2) - C.z * .25 * c2;
    S.cam.y = 0; S.cam.zoom = S.lerp(1, 1.35, c) + .35 * c2;
  },
  // part 1: he's standing on the deck, so the bowler is on his head too
  pose(S) {
    const v = S.v, i = v.boss ? S.P3.guards.indexOf(v.boss) : -1, actor = i >= 0 ? S.P3.actors[i] : null;
    // (the old model only: on his sprite sheets he has his own top hat)
    const sprite = S.spritesOn && S.P3.sprites.guards && S.P3.sprites.guards[i] && S.P3.sprites.guards[i].mesh.visible;
    const on = !!actor && (actor.group.visible || false) && !sprite && S.t >= S.def.T.shadow[0];
    v.bowler.visible = on;
    if (!on) return;
    const g = actor.group;
    v.bowler.position.set(g.position.x, 1.86 + v.tip * .24, g.position.z);
    v.bowler.rotation.set(0, g.rotation.y, 0); v.bowler.rotateX(v.tip * .6);
  },
});
