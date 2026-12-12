// Task 237: the candy cane shiv you can see. Look only: combat.js owns the move (combat.shiv is its clock, 0..1, the
// blade going in at hitAt); nothing here is read back by the game.
//
// The prop is built in code: a red-and-white striped cane, the crook for a grip, the long end ground to a point. It is
// in the scene only while the stab runs. It sits in Santa's hand and always points at the guard's neck:
//   3D figure (chars3d.js, K)   the rig's hand0 bone, wherever the `shiv` clip (tools/rig3d/clips.py) has carried it
//   sprites / the old model     a hand worked out from his position: drawn back by his hip, thrust, lodged, ripped out
// A second, smaller splash of red when the blade comes back out (the first is combat.js's, on the hit). Blood off (B)
// skips it.
//
// THE CARRY (Jamie, 2026-11-25, before the trailer: "does he need to be holding his candy cane like a weapon?"). He does:
// the same cane, whole, in his hands whenever the 3D Santa (chars3d.js) is on his feet with nothing else to do with them.
// Look only, as the stab's: nothing reads it back. Which anim3d clip he is in (tools/rig3d/clips.py) says how he has it:
//   idle, sneak, walk, run, crouch   both hands on it, at the low ready like a carbine: the clips put his palms on it
//                                    (clips.py low_ready) and it is drawn from his right fist through his left
//   block, hook, jab, the finishers  in his right fist alone, pointing out of it the way a held stick does
//   anything else                    put away: a throw (the coal is in that hand), the sack swing, bagging, a man on the
//                                    hook, a hold (winch, lever, console), the roll, the wall, the bells, dying, the Drop
// and not at all while he is not drawn in 3D (the sprites carry Luke's own; first person; the gift box), or while the
// stab's own cane is out. Its tip is whole until the mast is cut (combat.hasShiv), ground to a point after.
// Toon-shaded and lined like the figure (chars3d's own toon.js), so it reads as part of him, lit or in the dark.
window.PortShiv = (function () {
  'use strict';
  const SETTINGS = {
    shaft: .34, tip: .15, radius: .03, stripes: 6, crook: .055,   // tiles
    red: 0xd3202e, white: 0xf6efe6, glow: .45,
    // the worked-out hand, as [k, forward of him, to his right, height] (tiles), eased between; `hit` is combat's hitAt
    coil: .2, out: .74, hip: [-.22, .2, .78], thrust: [.34, .04, 1.3], back: [.1, .2, 1.02],
    neck: 1.38, sink: .16,       // the neck's height; how far past his skin the point goes at the hit
    rip: .74, ripSplash: true,
    // Wave 2 (trailer juice): the stab lands with a peppermint crescent slashed across his neck (red and white bands),
    // sweeping `sweep` rad and fading over `life` s, with a red-and-white candy burst. Look only.
    slash: {life: .24, inner: .36, outer: .56, arc: 2.3, bands: 10, sweep: 1.3, grow: [.7, 1.3], tilt: .5, burst: .55},
    // The carry: the cane in his hands (tiles, at his drawn scale 1). length: the straight of it, of which `back` is behind
    // his right fist (then the crook, a half ring of radius `crook`); bands: red stripes along it.
    // hook: 1 the crook curls up over his fist (it is what says candy cane, so it shows by his shoulder), -1 down.
    carry: {on: true, length: .8, back: .13, radius: .027, crook: .06, hook: 1, tip: .12, bands: 8,
      two: ['idle', 'sneak', 'walk', 'run', 'crouch', 'crouch_walk'],                    // clips with both hands on it
      one: ['block', 'hook', 'jab', 'hurt', 'flinch', 'cane_whip', 'parry_counter'],     // clips with it in his right fist alone
      aim: [0, -.45, 1],        // one hand: the way it points out of his fist, in the hand bone's own frame (the mesh's: +z his front)
      fist: .07,                // tiles from a wrist joint on to the middle of the fist
      swap: .12, grow: .09},    // s: from one hold to the other; to come out or go away
  };
  // The prop, pointing along +Z from the grip at the origin (Object3D.lookAt aims +Z).
  function build(THREE, S = SETTINGS) {
    const g = new THREE.Group(); g.name = 'candy-cane-shiv';
    const mat = c => new THREE.MeshLambertMaterial({color: c, emissive: c, emissiveIntensity: S.glow, flatShading: true});
    const red = mat(S.red), white = mat(S.white), seg = S.shaft / S.stripes;
    for (let i = 0; i < S.stripes; i++) {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(S.radius, S.radius, seg, 7), i % 2 ? white : red);
      m.rotation.x = Math.PI / 2; m.position.z = seg * (i + .5); g.add(m);
    }
    const tip = new THREE.Mesh(new THREE.ConeGeometry(S.radius, S.tip, 7), white);   // sharpened: the stripes are ground off
    tip.rotation.x = Math.PI / 2; tip.position.z = S.shaft + S.tip / 2; g.add(tip);
    const crook = new THREE.Mesh(new THREE.TorusGeometry(S.crook, S.radius, 5, 8, Math.PI), red);   // the hook, behind his fist
    crook.rotation.y = Math.PI / 2; crook.position.set(0, -S.crook, 0); g.add(crook);
    g.traverse(o => { if (o.isMesh) { o.castShadow = false; o.renderOrder = 3; } });
    g.userData.length = S.shaft + S.tip;
    return g;
  }
  // The carried cane, pointing along +Z from his right fist at the origin, its crook curling to +Y (or -Y). toon: chars3d's
  // toon.js (the figure's own material and line); without it (a viewer, a test) the stab's glowing look stands in.
  function buildCarry(THREE, toon, S = SETTINGS) {
    const C = S.carry, g = new THREE.Group(); g.name = 'candy-cane-carry';
    const hex = c => '#' + new THREE.Color(c).getHexString();
    const cv = document.createElement('canvas'); cv.width = cv.height = 16;
    const x2 = cv.getContext('2d');
    x2.fillStyle = hex(S.white); x2.fillRect(0, 0, 16, 16);
    x2.fillStyle = hex(S.red);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if ((x + y) % 16 < 8) x2.fillRect(x, y, 1, 1);   // a band that winds once round per band along
    const tex = new THREE.CanvasTexture(cv); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(C.bands, 1);
    const flat = c => { const m = toon ? toon.material(null) : new THREE.MeshLambertMaterial({emissive: c, emissiveIntensity: S.glow, flatShading: true}); m.color.set(c); return m; };
    const striped = toon ? toon.material(tex) : new THREE.MeshLambertMaterial({map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: S.glow});
    if (!toon) { tex.magFilter = tex.minFilter = THREE.NearestFilter; tex.generateMipmaps = false; }
    const line = toon ? toon.outlineMaterial() : null;
    const piece = (geo, mat) => {
      const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.frustumCulled = false;
      if (line) { const o = new THREE.Mesh(geo, line); o.frustumCulled = false; m.add(o); }   // the dark line round it, as round him
      g.add(m); return m;
    };
    // the crook's end, round the half ring and up the straight to the tip
    const arc = Math.PI * C.crook, total = arc + C.length;
    class Path extends THREE.Curve {
      getPoint(t, out = new THREE.Vector3()) {
        const d = t * total;
        if (d >= arc) return out.set(0, 0, -C.back + d - arc);
        const a = Math.PI * (1 - d / arc);
        return out.set(0, C.hook * C.crook * (1 - Math.cos(a)), -C.back - C.crook * Math.sin(a));
      }
    }
    piece(new THREE.TubeGeometry(new Path(), 26, C.radius, 6, false), striped);
    const knob = new THREE.SphereGeometry(C.radius * 1.02, 6, 4);
    piece(knob, flat(S.red)).position.set(0, C.hook * 2 * C.crook, -C.back);         // the crook's end
    const blunt = piece(knob, flat(S.white)); blunt.position.set(0, 0, C.length - C.back);
    const sharp = piece(new THREE.ConeGeometry(C.radius, C.tip, 6), flat(S.white));   // ground to a point: the shiv
    sharp.rotation.x = Math.PI / 2; sharp.position.set(0, 0, C.length - C.back + C.tip / 2);
    g.userData = {blunt, sharp, length: C.length - C.back};
    return g;
  }
  const ease = u => u * u * (3 - 2 * u), clamp = u => Math.max(0, Math.min(1, u));
  function create(THREE, scene, opts) {
    const {player, combat} = opts, S = SETTINGS;
    const prop = build(THREE); prop.visible = false; scene.add(prop);
    const hand = new THREE.Vector3(), neck = new THREE.Vector3(), tmp = new THREE.Vector3();
    let lastK = -1, source = 'none';
    // the slash: a ring sector, coloured per band (non-indexed, so each band is solid red or white)
    const SL = S.slash, slashGeo = new THREE.RingGeometry(SL.inner, SL.outer, SL.bands * 2, 1, -SL.arc / 2, SL.arc).toNonIndexed();
    {
      const pos = slashGeo.attributes.position, col = new Float32Array(pos.count * 3), red = new THREE.Color(S.red), white = new THREE.Color(0xffffff);
      for (let i = 0; i < pos.count; i += 3) {
        let cx = 0, cy = 0; for (let j = 0; j < 3; j++) { cx += pos.getX(i + j); cy += pos.getY(i + j); }
        const band = Math.floor((Math.atan2(cy, cx) + SL.arc / 2) / SL.arc * SL.bands), c = band % 2 ? white : red;
        for (let j = 0; j < 3; j++) c.toArray(col, (i + j) * 3);
      }
      slashGeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    }
    const slash = new THREE.Mesh(slashGeo, new THREE.MeshBasicMaterial({vertexColors: true, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide}));
    slash.name = 'candy-cane-slash'; slash.visible = false; slash.renderOrder = 5; slash.frustumCulled = false; scene.add(slash);
    let slashAt = -1, slashSpin = 0, hitSeen = false;
    const slashYaw = new THREE.Quaternion(), slashRoll = new THREE.Quaternion(), yAxis = new THREE.Vector3(0, 1, 0), zAxis = new THREE.Vector3(0, 0, 1);
    function startSlash(g, angle) {
      slashAt = performance.now(); slashSpin = Math.random() < .5 ? 1 : -1;
      slash.position.set(g.x, S.neck, g.y);
      slash.userData.angle = angle;
      slash.visible = true;
      if (window.FX && FX.has && FX.has('burst')) FX.spawn('burst', {x: g.x, y: S.neck, z: g.y}, {size: SL.burst, colors: ['arterial', 'blood', 'gore']});
      if (opts.play && opts.play.impact) opts.play.impact('shiv', g);   // when the page hands this its play.js (combat.js's onShiv already shakes it)
    }
    function updateSlash() {
      if (slashAt < 0) return;
      const u = (performance.now() - slashAt) / 1000 / SL.life;
      if (u >= 1) { hideSlash(); return; }
      const e = 1 - (1 - u) * (1 - u);
      // the plane stands across the stab (its normal along Santa -> him), tilted, and sweeps round that normal
      slashYaw.setFromAxisAngle(yAxis, Math.PI / 2 - slash.userData.angle);
      slashRoll.setFromAxisAngle(zAxis, slashSpin * (SL.tilt + (e - .5) * SL.sweep));
      slash.quaternion.copy(slashYaw).multiply(slashRoll);
      slash.scale.setScalar(SL.grow[0] + (SL.grow[1] - SL.grow[0]) * e);
      slash.material.opacity = u < .15 ? 1 : 1 - (u - .15) / .85;
    }
    function hideSlash() { slashAt = -1; slash.visible = false; slash.material.opacity = 0; }
    // where his fist is when no rig says: hip, thrust, back, by the move's clock
    function workedHand(k, hitAt, angle, reach) {
      let p;
      const mix = (a, b, u) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];
      const thrust = [Math.max(S.thrust[0], reach - (prop.userData.length - S.sink)), S.thrust[1], S.thrust[2]];   // far enough that the point is in his neck
      if (k < S.coil) p = S.hip;
      else if (k < hitAt) { const u = clamp((k - S.coil) / (hitAt - S.coil)); p = mix(S.hip, thrust, u * u); }   // accelerating in
      else if (k < S.out) p = thrust;
      else p = mix(thrust, S.back, ease(clamp((k - S.out) / (1 - S.out))));
      const c = Math.cos(angle), s = Math.sin(angle);
      return hand.set(player.x + c * p[0] - s * p[1], p[2], player.y + s * p[0] + c * p[1]);
    }
    // ---- the carry: in his hands by the clip he is in (see the top)
    const C = S.carry, TWO = new Set(C.two), ONE = new Set(C.one), UP = new THREE.Vector3(0, 1, 0), ORIGIN = new THREE.Vector3();
    const fistA = new THREE.Vector3(), fistB = new THREE.Vector3(), along = new THREE.Vector3(), alone = new THREE.Vector3(), handQ = new THREE.Quaternion(), turned = new THREE.Matrix4();
    let cane = null, caneK = 0, caneTwo = 1, caneAt = performance.now(), caneHold = 'none';
    // the middle of fist i: on from the wrist joint the way the hand bone points (the rig's own fingertip), at his drawn size
    function fistOf(sc, i, out) {
      const hand = sc.byName['hand' + i], J = window.PortAnim3D && PortAnim3D.rigs.santa && PortAnim3D.rigs.santa.joints;
      hand.getWorldPosition(out);
      if (J && J['tip' + i] && J['hand' + i]) tmp.set(J['tip' + i][0] - J['hand' + i][0], J['tip' + i][1] - J['hand' + i][1], J['tip' + i][2] - J['hand' + i][2]).normalize().applyQuaternion(hand.getWorldQuaternion(handQ));
      else tmp.set(0, -1, 0).applyQuaternion(hand.getWorldQuaternion(handQ));
      return out.addScaledVector(tmp, C.fist * sc.holder.scale.y);
    }
    function updateCarry() {
      const now = performance.now(), dt = Math.min(.1, Math.max(0, (now - caneAt) / 1000)); caneAt = now;
      const c3 = opts.chars3d && opts.chars3d(), sc = c3 && c3.santa;
      const live = !!(C.on && sc && sc.shown && sc.anim && sc.byName && sc.byName.hand0 && sc.byName.hand1 && !combat.shiv);
      const clip = live ? sc.anim.clip : null, hold = !clip ? 'none' : TWO.has(clip) ? 'two' : ONE.has(clip) ? 'one' : 'none';
      if (hold !== 'none' && !cane) { cane = buildCarry(THREE, c3.toon || null); cane.visible = false; scene.add(cane); }
      if (!cane) return;
      caneK = clamp(caneK + (hold === 'none' ? -1 : 1) * dt / C.grow);
      if (!live || caneK <= 0) { cane.visible = false; caneK = live ? caneK : 0; return; }
      if (hold !== 'none') { if (caneHold === 'none') caneTwo = hold === 'two' ? 1 : 0; caneHold = hold; }   // going away, it keeps the hold it had
      caneTwo = clamp(caneTwo + (caneHold === 'two' ? 1 : -1) * dt / C.swap);
      sc.holder.updateMatrixWorld(true);
      fistOf(sc, 0, fistA); fistOf(sc, 1, fistB);
      along.subVectors(fistB, fistA).normalize();                                             // both hands: from his right fist through his left
      alone.fromArray(C.aim).normalize().applyQuaternion(sc.byName.hand0.getWorldQuaternion(handQ));   // one: out of his right fist
      along.lerpVectors(alone, along, ease(caneTwo));
      if (along.lengthSq() < 1e-6) along.copy(alone);
      cane.quaternion.setFromRotationMatrix(turned.lookAt(along.normalize(), ORIGIN, UP));    // +Z along it, the crook hanging
      cane.position.copy(fistA);
      cane.scale.setScalar(sc.holder.scale.y * (.25 + .75 * ease(caneK)));
      const shiv = !!combat.hasShiv;
      cane.userData.blunt.visible = !shiv; cane.userData.sharp.visible = shiv;
      cane.visible = true;
    }
    function update() {
      const sh = combat.shiv;
      updateSlash();
      updateCarry();
      if (!sh || !sh.target) { prop.visible = false; lastK = -1; source = 'none'; hitSeen = false; return; }
      const g = sh.target, angle = Math.atan2(g.y - player.y, g.x - player.x), reach = Math.hypot(g.x - player.x, g.y - player.y);
      if (sh.hit && !hitSeen) { hitSeen = true; if (!sh.missed) { startSlash(g, angle); updateSlash(); } }
      else if (!sh.hit) hitSeen = false;
      neck.set(g.x, S.neck, g.y);
      const c3 = opts.chars3d && opts.chars3d(), sc = c3 && c3.santa, bone = sc && sc.shown && sc.anim && sc.byName && sc.byName.hand0;
      if (bone) { sc.holder.updateMatrixWorld(true); fistOf(sc, 0, hand); source = 'bone'; }   // in his fist, not at his wrist (the rig's hand joint)
      else { workedHand(sh.k, sh.hitAt, angle, reach); source = 'worked'; }
      prop.position.copy(hand);
      if (tmp.copy(neck).sub(hand).lengthSq() < 1e-4) neck.y += .05;
      prop.lookAt(neck);
      prop.visible = true;
      // the blade comes back out: a little more red (look only)
      if (S.ripSplash && lastK >= 0 && lastK < S.rip && sh.k >= S.rip && sh.hit && !sh.missed && window.FX && FX.has && FX.has('eggnog') && (!window.PortGfx || PortGfx.gore))
        FX.spawn('eggnog', {x: g.x, y: S.neck, z: g.y}, {big: false, gore: true, drips: 14, dir: {x: Math.cos(angle), y: .2, z: Math.sin(angle)}});
      lastK = sh.k;
    }
    function reset() { prop.visible = false; lastK = -1; source = 'none'; hitSeen = false; hideSlash(); caneK = 0; if (cane) cane.visible = false; }
    return {update, reset, prop, slash, settings: S, get source() { return source; }, get visible() { return prop.visible; }, get slashing() { return slash.visible; },
      get cane() { return cane; }, get carried() { return !!(cane && cane.visible) && caneHold; }};   // the carry: its prop; 'two' / 'one' while it is out, else false
  }
  return {create, build, buildCarry, SETTINGS};
}());
