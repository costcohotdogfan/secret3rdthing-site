// Task 185, death cutscene 3: the deck hand's wrench (cause 'melee').
// The clang; his hat spins up and out of the top of the frame; stars; he kneels and goes down, and the
// sack spills one present, which rolls all the way to the camera. Last beat: the hat comes back down and
// lands on it. (deaths.js is the director.)
PortDeaths.define('wrench', {
  duration: 4.75, cut: 4.4, slow: [.16, 1.2], line: {at: 2.2},
  T: {kneel: .8, down: 1.2, pop: 1.3, roll: [1.65, 3.35], hatBack: [3.45, 3.82]},
  setup(S) {
    const g = S.info.guard, v = S.v = {hand: S.cast(['dockhand', 'steward'], g), hat: S.prop('hat'), box: S.prop('present'), stars: 0};
    v.box.visible = false;
    if (v.hand) {   // beside him, mid-swing: where he is if he's the killer and in reach, else at Santa's shoulder
      const h = v.hand, near = h.own && Math.hypot(h.g.x - S.px, h.g.y - S.pz) < 1.7;
      if (!near) { h.x = S.px - S.RIGHT.x * .95 - S.TOCAM.x * .15; h.z = S.pz - S.RIGHT.z * .95 - S.TOCAM.z * .15; }
      h.angle = Math.atan2(S.pz - h.z, S.px - h.x);
      S.santa.face = h.angle + Math.PI * .75;
    }
    // the present's road to the camera
    const C = S.TOCAM;
    v.len = Math.max(1.4, Math.min(S.runway(S.px, S.pz, C.x, C.z, 4.5) - .3, 3.4));
    S.sfx('deathClang', 'bonk');
    const head = S.onSprite(S.px, S.pz, 0, 1.45, .3);
    v.star = S.fx('fx/impact', 3, head.x, head.y, head.z, {scale: 1, fps: 11});   // Luke's knockout_hit; without the sheet, the star drawn below
  },
  update(S, t, dt) {
    const A = S.santa, v = S.v, T = S.def.T, C = S.TOCAM, fp = S.firstPerson;
    A.hat = t < T.down;   // it stays on through the blow; it's the deck that knocks it off
    A.frame = t < T.kneel ? (Math.floor(t * 8) % 2 ? 'hurt2' : 'hurt1') : t < T.down ? 'kneel' : 'down';
    if (S.once('kneel', T.kneel)) S.sfx('deathKneel', 'thunk');
    if (S.once('down', T.down)) { S.sfx('deathFall', 'slam'); S.dust(S.px, S.pz, 6); S.shake = .16; }
    if (v.hand) { const h = v.hand; h.frame = t < .55 ? ['action', 1] : t < 1.3 ? ['action', 0] : ['walk', 0]; }
    // the present: out of the sack, a hop, then the long roll at the lens (bigger as it comes: the overhead camera has no perspective)
    const len = fp ? Math.min(v.len, 2.4) : v.len, size = v.box.userData.size;
    if (t >= T.pop) {
      v.box.visible = true;
      if (S.once('pop', T.pop)) { S.sfx('deathSpill', 'breakfree'); S.puff(S.px, .6, S.pz, {size: .3, life: .4}); }
      const hop = S.span(t, T.pop, T.roll[0]), k = 1 - Math.pow(1 - S.span(t, T.roll[0], T.roll[1]), 2.2);
      const dist = .15 + .55 * hop + (len - .7) * k, grow = fp ? 1 + .25 * k : 1 + 1.3 * k;
      const full = (len + .0) / (size * .5) * .9, whole = Math.max(1, Math.round(full / (Math.PI * 2))) * Math.PI * 2;   // it comes to rest bow up
      const turn = dist / len * whole, bump = Math.abs(Math.sin(turn * 2)) * .05 * grow;
      const settle = t > T.roll[1] ? Math.sin((t - T.roll[1]) * 14) * .12 * Math.exp(-(t - T.roll[1]) * 5) : 0;
      v.box.position.set(S.px + C.x * dist, size / 2 * grow + bump + Math.sin(Math.PI * hop) * .45 * (hop < 1 ? 1 : 0), S.pz + C.z * dist);
      v.box.scale.setScalar(grow);
      v.box.rotation.set(0, S.AZ, 0); v.box.rotateX(turn + settle);
      const q = Math.floor(turn / (Math.PI / 2));
      if (t > T.roll[0] && q !== v.q) { v.q = q; S.sfx('deathRoll', 'tick'); }
      v.at = {x: v.box.position.x, y: v.box.position.y, z: v.box.position.z, top: v.box.position.y + size / 2 * grow, grow};
    }
    // the hat: off his head as he hits the deck, spinning up and out of the top of the frame; back down onto the present
    if (t < T.hatBack[0]) {
      const k = S.span(t, T.down, T.down + 1.3), up = .5 + 8.5 * (1 - Math.pow(1 - k, 2));
      v.hat.position.set(S.px - C.x * .5 * k, up, S.pz - C.z * .5 * k);
      v.hat.rotation.set(t * 15, 0, t * 9);
      v.hat.visible = k > 0 && k < 1;
      if (S.once('hatoff', T.down)) S.sfx('deathHatPop', 'swoosh');
    } else if (v.at) {
      const k = S.span(t, T.hatBack[0], T.hatBack[1]), land = k >= 1;
      v.hat.visible = true;
      const s = v.at.grow * .85, bounce = land ? Math.max(0, Math.sin((t - T.hatBack[1]) * 16)) * .08 * Math.exp(-(t - T.hatBack[1]) * 6) : 0;
      v.hat.scale.setScalar(s);
      v.hat.position.set(v.at.x, v.at.top + (1 - k * k) * 6 + bounce, v.at.z);
      v.hat.rotation.set((1 - k) * 9, S.AZ + .5, (1 - k) * 5 + (land ? -.18 : 0));
      if (S.once('hatland', T.hatBack[1])) { S.sfx('deathHatLand', 'thunk'); S.shake = .05; }
    }
    // the camera: in on the blow, then it goes with the present
    const c = S.ease(S.span(t, 0, 1.1)), f = v.at ? S.ease(S.span(t, T.roll[0], T.roll[1])) : 0;
    S.cam.x = S.lerp(S.px, v.at ? v.at.x : S.px, f * .92); S.cam.z = S.lerp(S.pz, v.at ? v.at.z : S.pz, f * .92);
    S.cam.y = S.lerp(.5, .35, f); S.cam.zoom = S.lerp(1, 1.5, c) + .45 * f;
  },
  // the blow, and the stars round his head while he's still up
  draw(S, ctx, w, h) {
    const t = S.t, T = S.def.T, head = S.project(S.santa.x, 1.75, S.santa.z), u = S.ppt;
    if (t < .32 && !S.v.star) {
      const k = t / .32, r = u * (.35 + .75 * k);
      ctx.save(); ctx.translate(head.x, head.y); ctx.rotate(.3); ctx.globalAlpha = 1 - k * k;
      ctx.fillStyle = S.gore ? '#ff4a3a' : '#ffe08a'; ctx.strokeStyle = '#fff'; ctx.lineWidth = Math.max(2, u * .04);
      ctx.beginPath();
      for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, q = i % 2 ? r * .45 : r; ctx.lineTo(Math.cos(a) * q, Math.sin(a) * q); }
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.restore();
    }
    if (t > .2 && t < T.down) {
      const a = Math.min(1, (t - .2) * 5) * (1 - S.span(t, T.down - .25, T.down));
      ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = '#ffe08a';
      for (let i = 0; i < 4; i++) {
        const an = t * 7 + i * Math.PI / 2, x = head.x + Math.cos(an) * u * .42, y = head.y + Math.sin(an) * u * .13, s = u * .09 * (.8 + .3 * Math.sin(an));
        ctx.beginPath();
        for (let j = 0; j < 10; j++) { const b = j / 10 * Math.PI * 2 + t * 3, q = j % 2 ? s * .45 : s; ctx.lineTo(x + Math.cos(b) * q, y + Math.sin(b) * q); }
        ctx.closePath(); ctx.fill();
      }
      ctx.restore();
    }
  },
});
