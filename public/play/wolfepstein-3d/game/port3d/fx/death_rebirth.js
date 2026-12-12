// Task 185: the rebirth, from the saved bag (santa:rebirth; the bag's mesh comes from death.js).
// Up from black on the bag. Its tag is stamped: SANTA No. N (one more than the deaths so far). Something
// punches about inside; a glow; the hat comes out first, then Santa under it; he hops out, lands, dusts
// himself off. play.js says "New Santa, who dis?" as he gets the controls back. (deaths.js is the director.)
PortDeaths.define('rebirth', {
  duration: 4.5, fadeIn: .4,
  T: {stamp: .7, punches: [.55, .95, 1.3], hat: [1.5, 1.8], rise: [1.8, 2.45], hop: [2.45, 3.05], dust: [3.25, 4.1], out: 4.1},
  setup(S) {
    const d = S.info, v = S.v = {mesh: d.mesh || null, bag: {x: d.bag.x, z: d.bag.y}, stand: {x: d.x, z: d.y}, no: PortDeaths.santaNo, stamped: false};
    v.rot = v.mesh ? v.mesh.rotation.z : 0;
    v.glow = S.prop('glow', {color: 0xffb54e, size: 2.6});
    v.rays = S.prop('glow', {color: 0xfff3c8, size: .9});
    v.embers = Array.from({length: 16}, (_, i) => S.prop('glow', {color: i % 3 ? 0xffb643 : 0xffe9ae, size: .09}));
    v.hat = S.prop('hat'); v.hat.visible = false;
    v.hat.traverse(o => { if (o.isMesh) o.userData.glow = true; });
    // the tag: last Santa's number, then this one's stamped over it
    const tag = (n, fresh) => (c, w, h) => {
      c.clearRect(0, 0, w, h);
      c.fillStyle = '#f1e2bd'; c.beginPath(); c.moveTo(h * .32, 4); c.lineTo(w - 6, 4); c.lineTo(w - 6, h - 4); c.lineTo(h * .32, h - 4); c.lineTo(6, h / 2); c.closePath(); c.fill();
      c.strokeStyle = '#7a5b2e'; c.lineWidth = 3; c.stroke();
      c.fillStyle = '#3a2a18'; c.beginPath(); c.arc(h * .3, h / 2, 6, 0, 7); c.fill();
      c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillStyle = '#7a5b2e'; c.font = 'bold 20px monospace'; c.fillText('NORTH POLE ISSUE', w * .57, h * .24);
      c.fillStyle = fresh ? '#b3202c' : '#8d8371'; c.font = 'bold 44px monospace'; c.fillText('SANTA No. ' + n, w * .57, h * .62, w * .78);
      if (!fresh) { c.strokeStyle = '#b3202c'; c.lineWidth = 5; c.beginPath(); c.moveTo(w * .2, h * .66); c.lineTo(w * .94, h * .56); c.stroke(); }
    };
    v.tag = S.prop('label', {w: 320, h: 104, size: 1.9, draw: tag(Math.max(1, v.no - 1), v.no <= 1)});
    v.tag.center.set(0, .5);   // hung by its string end
    v.restamp = () => v.tag.userData.redraw(tag(v.no, true));
    const A = S.santa;
    A.hidden = true; A.x = v.bag.x; A.z = v.bag.z; A.face = Math.atan2(S.TOCAM.z, S.TOCAM.x) + .5;
    S.beat = 'bag';
    S.cam.x = v.bag.x; S.cam.z = v.bag.z; S.cam.zoom = 2.05;
  },
  update(S, t, dt) {
    const A = S.santa, v = S.v, T = S.def.T, R = S.RIGHT, C = S.TOCAM, m = v.mesh;
    // the bag: something moving in there, three good punches, then it settles as he's out
    let bump = 0, lean = 0;
    T.punches.forEach((at, i) => {
      if (S.once('punch' + i, at)) { S.sfx('deathBagPunch', 'thunk'); S.shake = .06; }
      const k = (t - at) / .2;
      if (k >= 0 && k < 1) { bump = Math.sin(Math.PI * k) * .3; lean = (i % 2 ? -1 : 1) * Math.sin(Math.PI * k) * .22; }
    });
    const b = S.span(t, .25, T.rise[1]), wob = Math.sin(b * Math.PI) * (.16 + .08 * Math.sin(t * 22)) + bump;
    if (m) { m.scale.set(1 + wob, 1 - wob * .3, 1 + wob); m.rotation.z = v.rot + lean; }
    const out = 1 - S.ease(S.span(t, T.hop[1], T.out + .3));
    v.glow.position.set(v.bag.x - C.x * .18, .95, v.bag.z - C.z * .18); v.glow.material.opacity = Math.min(1, t / .5) * out * (.34 + .09 * Math.sin(t * 9) + bump);
    v.glow.scale.setScalar(2.2 + 1.2 * Math.sin(Math.PI * S.span(t, 0, T.hop[1])));
    v.rays.position.set(v.bag.x, 1.15, v.bag.z); v.rays.material.opacity = S.span(t, T.hat[0] - .2, T.hat[0]) * (1 - S.span(t, T.rise[1], T.hop[1])) * .32;
    v.rays.scale.setScalar(.9 + 1.3 * S.span(t, T.hat[0] - .2, T.rise[1]));
    v.embers.forEach((spark, i) => {
      const k = (t * (.55 + (i % 3) * .09) + i / v.embers.length) % 1;
      const angle = i * 2.4 + k * 1.6, radius = .26 + .38 * k;
      spark.position.set(v.bag.x + radius * Math.cos(angle), .92 + 1.22 * k, v.bag.z + radius * Math.sin(angle));
      spark.material.opacity = out * Math.sin(Math.PI * k) * Math.min(1, t * 2);
      spark.scale.set(.065, .13, 1);
    });
    // the tag, swinging on the bag; stamped with this Santa's number
    v.tag.position.set(v.bag.x + R.x * .91, .76, v.bag.z + R.z * .91);
    v.tag.material.rotation = Math.sin(t * 4.2) * .09 * out + lean * .5 + (t >= T.stamp ? Math.max(0, .5 - (t - T.stamp) * 3) * .3 : 0);
    v.tag.material.opacity = Math.min(1, t / .3) * (1 - S.span(t, T.out, S.def.duration - .05));
    // The blackout mask can cut across the serial number. Paint the same card
    // in the overlay while the mask is active, following its world-space pin.
    v.tag.visible = !S.P3.blackout?.amount;
    if (!v.stamped && t >= T.stamp) { v.stamped = true; v.restamp(); S.sfx('deathStamp', 'stamp'); S.shake = .09; }
    // hat first
    const hk = S.ease(S.span(t, T.hat[0], T.hat[1])), rise = S.ease(S.span(t, T.rise[0], T.rise[1]));
    if (S.once('pop', T.hat[0])) { S.sfx('deathBagPop', 'poof'); S.dust(v.bag.x, v.bag.z, 5, {color: 0xffe9b0}); }
    v.hat.visible = t >= T.hat[0] && rise < .6;
    v.hat.position.set(v.bag.x, .75 + hk * .5 + rise * .7 + Math.sin(t * 20) * .02 * (1 - rise), v.bag.z);
    v.hat.rotation.set(0, S.AZ, Math.sin(t * 13) * .25 * (1 - rise));
    // then the rest of him, under it; the hop out; the landing
    const hop = S.span(t, T.hop[0], T.hop[1]), land = t - T.hop[1];
    S.player.rebirthK = t >= T.rise[0] && t <= T.hop[1] ? S.span(t, T.rise[0], T.hop[1]) : null;
    A.hidden = t < T.rise[0];
    A.squash = t < T.hop[0] ? Math.max(.12, rise) : land >= 0 && land < .22 ? 1 - .2 * Math.sin(Math.PI * land / .22) : 1;
    A.x = S.lerp(v.bag.x, v.stand.x, S.ease(hop)); A.z = S.lerp(v.bag.z, v.stand.z, S.ease(hop)); A.y = Math.sin(Math.PI * hop) * .5 + (t < T.hop[0] ? .25 * rise : 0);
    if (rise > 0) S.beat = 'climb';
    if (S.once('land', T.hop[1])) { S.sfx('deathLand', 'thunk'); S.dust(v.stand.x, v.stand.z, 6); S.shake = .1; }
    // dusting off: three pats, a puff each
    const dk = S.span(t, T.dust[0], T.dust[1]), pat = dk > 0 && dk < 1 ? Math.floor(dk * 6) : -1;
    A.frame = pat >= 0 ? (pat % 2 ? 'pat' : 'reach') : 'stand';
    A.arms = pat >= 0 ? .5 + .5 * Math.sin(dk * Math.PI * 6) : rise > 0 && hop < 1 ? Math.sin(Math.PI * S.span(t, T.rise[0], T.hop[1])) * 1.1 : 0;
    if (pat >= 0 && pat % 2 && S.once('pat' + pat, 0)) {
      S.sfx('deathDustOff', 'box');
      const side = pat % 4 === 1 ? 1 : -1;
      S.puff(v.stand.x + R.x * .3 * side, 1.05, v.stand.z + R.z * .3 * side, {vx: R.x * .5 * side, vz: R.z * .5 * side, vy: .2, life: .6, size: .22, grow: 1.6});
    }
    // the camera: close on the bag, out to him, and home (so nothing jumps when the game's camera takes over)
    const f = S.ease(S.span(t, T.hop[0], T.hop[1] + .2)), home = S.ease(S.span(t, T.hop[1], S.def.duration - .1));
    S.cam.x = S.lerp(v.bag.x, S.player.x, f); S.cam.z = S.lerp(v.bag.z, S.player.y, f);
    S.cam.y = S.lerp(.55, 0, home); S.cam.zoom = S.lerp(2.05, 1, home);
    S.bars = 1 - S.ease(S.span(t, T.out - .1, S.def.duration - .05));
  },
  over(S, ctx, w, h, fs) {
    const a = 1 - S.span(S.t, S.def.T.out, S.def.duration - .1);
    if (a <= 0) return;
    const tag = S.v.tag;
    if (!tag.visible) {
      const pin = S.project(tag.position.x, tag.position.y, tag.position.z);
      const width = Math.min(w * .25, tag.scale.x * S.ppt), height = width * tag.scale.y / tag.scale.x;
      ctx.save(); ctx.translate(Math.min(pin.x, w - width - 4), pin.y);
      ctx.rotate(-tag.material.rotation); ctx.globalAlpha = tag.material.opacity;
      ctx.drawImage(tag.material.map.image, 0, -height / 2, width, height); ctx.restore();
    }
    ctx.globalAlpha = a; ctx.font = `bold ${Math.floor(fs * 1.1)}px monospace`; ctx.fillStyle = '#83e8b0';
    ctx.fillText('NORTH POLE RECONSTITUTION · SANTA No. ' + S.v.no, w / 2, h * .07 + fs * .2, w - fs * 2);
    ctx.globalAlpha = 1;
  },
  end(S) { S.player.rebirthK = null; const m = S.v && S.v.mesh; if (m) { m.scale.set(1, 1, 1); m.rotation.z = S.v.rot; } },
});
