// Task 185, death cutscene 2: the dog (cause 'bite').
// The snarl, the lunge, Santa goes down under it; the dog worries at him, comes up with the hat and trots
// off with it. Last beat: it flips the hat onto its own head. (deaths.js is the director.)
PortDeaths.define('dog', {
  duration: 4.75, cut: 4.4, slow: [.2, .5], line: {at: 2.55},
  T: {lunge: [.4, .78], hat: 2.05, off: [2.05, 2.45], trot: 2.45, stop: 3.75, flip: [3.8, 4.1]},
  // where the dog sprite's mouth and the top of its head are, per facing row: tiles right and up the screen from its feet
  MOUTH: [[.6, .84], [-.47, .87], [.67, 1.06], [-.54, 1.06]], HEAD: [[.5, 1.14], [-.4, 1.17], [.49, 1.33], [-.37, 1.36]],
  ready(info, P3) { return (P3.guards || []).some(g => g.type === 'dog' && !g.boss); },
  setup(S) {
    const dog = S.cast(['dog'], S.info.guard), v = S.v = {dog, hat: S.prop('hat')};
    v.hat.visible = false; v.hat.scale.setScalar(1.05);
    // where it comes from: its own side if it's the killer and close, else in from the screen's left
    let a = Math.atan2(S.pz - dog.g.y, S.px - dog.g.x);
    if (!dog.own || Math.hypot(S.pz - dog.g.y, S.px - dog.g.x) > 3) a = Math.atan2(S.RIGHT.z, S.RIGHT.x);
    v.a = a; v.from = {x: S.px - Math.cos(a) * 1.7, z: S.pz - Math.sin(a) * 1.7};
    // where it goes with the hat: whichever way is clear for longest, the screen's right for choice
    const R = S.RIGHT, C = S.TOCAM;
    let best = [R.x, R.z], run = -1, score = -1;
    for (let i = 0; i < 12; i++) {
      const an = i / 12 * Math.PI * 2, w = [R.x * Math.cos(an) + C.x * Math.sin(an), R.z * Math.cos(an) + C.z * Math.sin(an)];
      const d = S.runway(S.px, S.pz, w[0], w[1], 4.5), sc = d + .9 * Math.cos(an);   // across the screen reads best; to the right for choice
      if (sc > score) { score = sc; run = d; best = w; }
    }
    v.e = {x: best[0], z: best[1]}; v.ea = Math.atan2(best[1], best[0]); v.run = Math.max(1.2, run - .6);
    S.santa.face = a + Math.PI;   // he turns to it, too late
  },
  update(S, t, dt) {
    const A = S.santa, v = S.v, d = v.dog, T = S.def.T, C = S.TOCAM, e = v.e;
    const on = {x: S.px + C.x * .2, z: S.pz + C.z * .2};   // on top of him, a touch toward the camera so it's drawn in front
    let hat = null;
    if (t < T.lunge[0]) {            // the snarl
      d.x = v.from.x; d.z = v.from.z; d.y = 0; d.angle = v.a; d.frame = ['action', 0]; d.stride = 0;
      A.frame = Math.floor(t * 9) % 2 ? 'hurt2' : 'hurt1';
      if (S.once('snarl', .05)) S.sfx('deathSnarl', 'windup');
    } else if (t < T.lunge[1]) {     // the lunge
      const k = S.span(t, T.lunge[0], T.lunge[1]);
      d.x = S.lerp(v.from.x, on.x, k); d.z = S.lerp(v.from.z, on.z, k); d.y = Math.sin(Math.PI * k) * .6 + .3 * k; d.frame = ['action', 1];
      A.frame = 'hurt2';
    } else if (t < T.off[0]) {       // on him, worrying at the hat
      if (S.once('hit', T.lunge[1])) { const at = S.onSprite(S.px, S.pz, 0, .7, .35); S.fx('fx/impact', 1, at.x, at.y, at.z, {scale: .9, fps: 12}); S.sfx('deathBite', 'bite'); S.sfx('deathFall', 'slam'); S.dust(S.px, S.pz, 7); S.shake = .22; }
      const s = Math.sin(t * 26);
      d.x = on.x + S.RIGHT.x * s * .07; d.z = on.z + S.RIGHT.z * s * .07; d.y = .3 + Math.abs(s) * .05;
      d.angle = v.a + (Math.floor(t * 5) % 2 ? .5 : -.5); d.frame = ['walk', Math.floor(t * 11) % 4]; d.stride = t;
      A.frame = 'down'; A.squash = 1 - .05 * Math.abs(s);
      if (S.once('worry1', 1.15)) S.sfx('deathBite', 'bite');
      if (S.once('worry2', 1.6)) S.sfx('deathWorry', 'munch');
    } else {
      A.frame = 'down'; A.squash = 1; A.hat = false;
      if (S.once('pop', T.hat)) { S.sfx('deathHatPop', 'breakfree'); v.hat.visible = true; S.puff(S.px, .5, S.pz, {size: .3, life: .4}); }
      let x, z, y = 0, moving = true;
      if (t < T.off[1]) {            // hops down off him, hat in its teeth
        const k = S.span(t, T.off[0], T.off[1]);
        x = S.lerp(on.x, S.px + e.x * .9, k); z = S.lerp(on.z, S.pz + e.z * .9, k); y = .3 * (1 - k) + Math.sin(Math.PI * k) * .25;
      } else {                       // and trots off
        const dist = Math.min(v.run, .9 + (Math.min(t, T.stop) - T.trot) * 1.75);
        x = S.px + e.x * dist; z = S.pz + e.z * dist; moving = t < T.stop && dist < v.run;
        y = moving ? Math.abs(Math.sin(t * 13)) * .07 : 0;
        if (moving && S.once('pad' + Math.floor(t * 6), 0)) S.sfx('deathPaws', 'tick');
      }
      d.x = x; d.z = z; d.y = y; d.angle = v.ea; d.stride = moving ? t : 0;
      d.frame = ['walk', moving ? Math.floor(t * 10) % 4 : 0];
      // the hat: in its teeth, then flipped up onto its head
      const f = S.ease(S.span(t, T.flip[0], T.flip[1]));
      let m, hd;
      if (S.spritesOn && d.row != null) {   // on the sprite: by where its mouth and head are on the screen
        const M = S.def.MOUTH[d.row], Hd = S.def.HEAD[d.row];
        m = S.onSprite(x, z, M[0], M[1]); hd = S.onSprite(x, z, Hd[0], Hd[1]); m.y += y; hd.y += y;
      } else {                              // on the old model: its snout and the top of its head
        m = {x: x + e.x * .66, y: y + .56, z: z + e.z * .66}; hd = {x: x + e.x * .4, y: y + .93, z: z + e.z * .4};
      }
      hat = {x: S.lerp(m.x, hd.x, f), z: S.lerp(m.z, hd.z, f), y: S.lerp(m.y - .12, hd.y, f) + Math.sin(Math.PI * f) * .5, tilt: S.lerp(1.25, .12, f), spin: f * Math.PI * 2};
      if (S.once('flip', T.flip[0])) S.sfx('deathHatFlip', 'swoosh');
      if (S.once('land', T.flip[1])) S.sfx('deathHatLand', 'tick');
    }
    if (hat) { v.hat.position.set(hat.x, hat.y, hat.z); v.hat.rotation.set(0, S.AZ, 0); v.hat.rotateZ((S.RIGHT.x * e.x + S.RIGHT.z * e.z >= 0 ? -1 : 1) * hat.tilt); v.hat.rotateX(hat.spin); }
    // the camera: in on the pile, then after the dog
    const c = S.ease(S.span(t, 0, .8)), f = S.ease(S.span(t, T.off[0], T.stop)) * .7;
    S.cam.x = S.lerp(S.px, d.x, f); S.cam.z = S.lerp(S.pz, d.z, f); S.cam.y = .2;
    S.cam.zoom = S.lerp(1, 1.6, c) + .5 * S.ease(S.span(t, T.trot, T.flip[1]));
  },
});
