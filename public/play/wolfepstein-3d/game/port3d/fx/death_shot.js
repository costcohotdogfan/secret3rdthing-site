// Task 185, death cutscene 1: shot by a mercenary while lit (cause 'shot'; also the default).
// Luke's impact starburst and blood spray (fx/impact, fx/blood; blood by the B switch) where the round lands.
// He staggers back off the round, kneels, goes down. The world goes dark round RUDOLF, the lamp on his
// chest rig; he gets a single "ho" out on the exhale; the lamp flickers and is the last thing to go out.
// The lamp going out IS the cut to black. (deaths.js is the director; this file is only this scene.)
PortDeaths.define('shot', {
  duration: 4.35, cut: 3.9, slow: [.22, 1.0], line: {at: 2.5},
  T: {kneel: .95, down: 1.55, dim: [1.15, 2.6], out: 3.9,
    // the lamp's last moments: [time, brightness]
    flicker: [[2.95, .3], [3.03, 1], [3.2, .12], [3.27, .9], [3.42, 0], [3.5, .7], [3.57, .05], [3.68, 1.25], [3.8, .5], [3.9, 0]]},
  setup(S) {
    const g = S.info.guard, a = g ? Math.atan2(S.pz - g.y, S.px - g.x) : S.angle + Math.PI;
    const back = Math.min(.3, S.runway(S.px, S.pz, Math.cos(a), Math.sin(a), 1));
    // Luke's overlays where the round lands: the impact starburst, and (blood on) a spray the way the round was going
    const sx = Math.cos(a) * S.RIGHT.x + Math.sin(a) * S.RIGHT.z, up = -(Math.cos(a) * S.TOCAM.x + Math.sin(a) * S.TOCAM.z);
    const chest = S.onSprite(S.px, S.pz, 0, .95, .3);
    S.fx('fx/impact', 1, chest.x, chest.y, chest.z, {scale: .8, fps: 12});
    S.fx('fx/blood', Math.abs(up) > Math.abs(sx) * 1.3 && up > 0 ? 2 : sx >= 0 ? 0 : 1, chest.x, chest.y, chest.z, {scale: .9, fps: 10, delay: .06});
    S.v = {kx: Math.cos(a) * back, kz: Math.sin(a) * back, level: -1,
      bloom: S.prop('glow', {color: 0xff2a22, size: 2.2}), lamp: S.prop('glow', {color: 0xff5a48, size: .7}), hot: S.prop('glow', {color: 0xffe0d8, size: .2}),
      pool: S.gore ? S.prop('decal', {w: 32, h: 32, size: 1.5, y: .026, color: 0x7a0d12, draw(c, w, h) {
        c.fillStyle = '#fff';
        for (const [x, y, r] of [[16, 16, 9], [9, 13, 5], [22, 19, 6], [14, 23, 4], [24, 11, 3]]) { c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); }
      }}) : null};
  },
  update(S, t, dt) {
    const A = S.santa, v = S.v, T = S.def.T, k = S.ease(S.span(t, 0, .9));
    A.x = S.px + v.kx * k; A.z = S.pz + v.kz * k;   // knocked back off the round
    A.frame = t < T.kneel ? (Math.floor(t * 9) % 2 ? 'hurt2' : 'hurt1') : t < T.down ? 'kneel' : 'down';
    if (S.once('kneel', T.kneel)) S.sfx('deathKneel', 'thunk');
    if (S.once('down', T.down)) { S.sfx('deathFall', 'slam'); S.dust(A.x, A.z, 6); S.shake = .14; }
    // RUDOLF: on his chest while he's up, low over the deck once he's down
    const h = t < T.kneel ? 1.14 : t < T.down ? S.lerp(1.14, .8, S.span(t, T.kneel, T.kneel + .2)) : S.lerp(.8, .3, S.ease(S.span(t, T.down, T.down + .3)));
    const fx = Math.cos(S.angle), fz = Math.sin(S.angle), f = t < T.down ? .3 : .1;
    v.at = {x: A.x + fx * f, y: h, z: A.z + fz * f};
    // its light: it comes up as everything else goes, breathes, then flickers out
    let level = S.ease(S.span(t, .5, 1.7)) * (.9 + .1 * Math.sin(t * 5));
    let step = -1;
    T.flicker.forEach(([at, b], i) => { if (t >= at) { level = b; step = i; } });
    if (step !== v.level) { v.level = step; if (step >= 0) S.sfx('deathLampTick', step === T.flicker.length - 1 ? 'relay' : 'rudolfTick'); }
    v.b = level;
    for (const [s, o] of [[v.bloom, .5], [v.lamp, .95], [v.hot, .9]]) { s.position.set(v.at.x, v.at.y, v.at.z); s.material.opacity = Math.min(1, o * level); }
    if (v.pool) { v.pool.position.x = A.x; v.pool.position.z = A.z; v.pool.material.opacity = .8 * S.ease(S.span(t, T.down, T.down + 1.6));
      const r = 1.5 * (.35 + .65 * S.ease(S.span(t, T.down, T.down + 2))); v.pool.scale.set(r, 1, r); }
    if (S.once('ho', S.def.line.at)) {   // the exhale, red in the lamp's light
      S.sfx('deathExhale', 'box');
      for (let i = 0; i < 4; i++) S.puff(A.x + S.TOCAM.x * .1, .3, A.z + S.TOCAM.z * .1, {vx: -S.TOCAM.x * (.25 + i * .12), vz: -S.TOCAM.z * (.25 + i * .12), vy: .32 + i * .05, life: 1.1, size: .16, grow: 2.2, alpha: .5, color: 0xff9c8c});
    }
    S.dark = .97 * S.ease(S.span(t, T.dim[0], T.dim[1]));
    S.hole = {x: v.at.x, y: v.at.y, z: v.at.z, r: S.lerp(.5, .2, S.ease(S.span(t, T.dim[0], 3.6))) * (.35 + .65 * Math.min(1, level))};
    if (t >= T.flicker[4][0] && level < .06) S.dark = 1, S.hole = null;   // lamp out: nothing left to see by
    const c = S.ease(S.span(t, .15, 3.3));
    S.cam.x = S.lerp(S.px, v.at.x, c); S.cam.z = S.lerp(S.pz, v.at.z, c); S.cam.y = S.lerp(0, .25, c); S.cam.zoom = S.lerp(1, 2.25, c);
  },
  // In the blackout the real lamp is on: its flare stays with him and dies with ours.
  pose(S) {
    const bo = S.P3.blackout, ru = bo && bo.rudolf, v = S.v;
    if (!ru || !v.at) return;
    for (const s of [ru.flare, ru.bloom, ru.rim, ru.motes]) if (s) s.visible = false;
    if (ru.lamp) ru.lamp.visible = false;
  },
});
