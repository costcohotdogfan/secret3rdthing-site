// Task 185, death cutscene 4: a barrel or a grenade (cause 'barrel', 'blast').
// A white flash with Santa a black star-jump silhouette on it. As it clears: Luke's fireball and shockwave
// ring (fx/explosion) where the blast was, and Santa thrown backwards a few tiles on his blast_back frames
// (blast_hit, airborne, crash, sprawl). Where he was standing, smoke, embers, and a scorch mark the exact
// shape of his beard fades in. Last beat: a cough of smoke from the sprawl. (deaths.js is the director.)
// Sprites off, or no blast_back sheet: the old rig / the injured frames are thrown the same way.
PortDeaths.define('blast', {
  duration: 4.35, cut: 4.0, slow: [.1, 1.0], hit: false, line: {at: 2.35},
  T: {white: .16, clear: .62, fly: [.16, .95], sprawl: 1.3, scorch: [1.25, 3.0]},
  FIREBALL: [[0, 0], [1, 0], [2, 0], [3, 0], [0, 1], [1, 1], [2, 1], [3, 1]],   // fx/explosion rows 0 then 1
  // the silhouette, one character a pixel: arms and legs flung out, the hat leaving
  FIGURE: [
    '.................##...',
    '..............######..',
    '...........#######....',
    '..........######......',
    '.........#######......',
    '#........#######.....#',
    '##.......#######....##',
    '.##......#######...##.',
    '..##....#########.##..',
    '...###.###########....',
    '....###############...',
    '.....#############....',
    '......###########.....',
    '......###########.....',
    '......###########.....',
    '......###########.....',
    '.......#########......',
    '.......####.####......',
    '......####...####.....',
    '.....####.....####....',
    '....####.......####...',
    '...####.........####..',
    '..#####.........#####.',
    '..####...........####.'],
  setup(S) {
    const v = S.v = {hat: S.prop('hat'), embers: []};
    v.hat.visible = false;
    // the beard: moustache, a mouth's gap, three curls down to a point
    v.scorch = S.prop('decal', {w: 96, h: 96, size: 2.3, y: .028, pixel: true, draw(c, w, h) {
      const beard = () => {
        c.beginPath();
        c.moveTo(.13 * w, .27 * h); c.quadraticCurveTo(.06 * w, .5 * h, .22 * w, .66 * h); c.quadraticCurveTo(.23 * w, .8 * h, .35 * w, .78 * h);
        c.quadraticCurveTo(.37 * w, .92 * h, .5 * w, .98 * h); c.quadraticCurveTo(.63 * w, .92 * h, .65 * w, .78 * h);
        c.quadraticCurveTo(.77 * w, .8 * h, .78 * w, .66 * h); c.quadraticCurveTo(.94 * w, .5 * h, .87 * w, .27 * h);
        c.quadraticCurveTo(.5 * w, .42 * h, .13 * w, .27 * h); c.closePath();
      };
      const tache = s => { c.beginPath(); c.ellipse((.5 + s * .17) * w, .2 * h, .2 * w, .085 * h, s * .3, 0, 7); };
      const all = paint => { beard(); paint(); tache(-1); paint(); tache(1); paint(); };
      c.filter = 'blur(4px)'; c.fillStyle = 'rgba(8,7,9,.6)'; all(() => c.fill());                       // the soot round it
      c.filter = 'none'; c.strokeStyle = 'rgba(255,122,40,.95)'; c.lineWidth = 3; all(() => c.stroke());   // the edge, still smouldering
      c.fillStyle = 'rgba(9,8,10,.96)'; all(() => c.fill());
      c.globalCompositeOperation = 'destination-out'; c.fillStyle = 'rgba(0,0,0,.8)';
      c.beginPath(); c.ellipse(.5 * w, .315 * h, .075 * w, .03 * h, 0, 0, 7); c.fill();                    // the mouth
      c.globalCompositeOperation = 'source-over'; c.strokeStyle = 'rgba(96,90,86,.75)'; c.lineWidth = 1.5; // the curls, in ash
      for (const [x, y, r, a0, a1] of [[.3, .5, .09, .3, 3.6], [.5, .56, .1, .2, 3.4], [.7, .5, .09, -.4, 2.9], [.4, .72, .07, .4, 3.8], [.6, .72, .07, -.6, 2.8], [.5, .86, .05, .2, 3.5]]) {
        c.beginPath(); c.arc(x * w, y * h, r * w, a0, a1); c.stroke(); }
      for (const s of [-1, 1]) { c.beginPath(); c.arc((.5 + s * .2) * w, .17 * h, .1 * w, s > 0 ? .5 : 1.2, s > 0 ? 1.9 : 2.6); c.stroke(); }
    }});
    v.scorch.position.set(S.px, .028, S.pz);
    for (let i = 0; i < 9; i++) v.embers.push({s: S.prop('glow', {color: i % 3 ? 0xff9a3a : 0xffe08a, size: .09}), a: i * 2.4, r: .2 + (i % 4) * .22, sp: .5 + (i % 3) * .35, at: .2 + i * .09});
    // Which way he goes: backwards, away from what he was facing (the blast is put in front of him); if that way's
    // walled, the nearest way round that's clear. He always flies back-first, so he's turned to face the blast.
    let way = S.angle + Math.PI, run = 0;
    for (const off of [0, .6, -.6, 1.2, -1.2, 1.9, -1.9, Math.PI]) {
      const an = S.angle + Math.PI + off, d = S.runway(S.px, S.pz, Math.cos(an), Math.sin(an), 3);
      if (d > run + .01) { run = d; way = an; }
      if (d >= 2) break;
    }
    v.way = {x: Math.cos(way), z: Math.sin(way)}; v.dist = Math.max(.5, Math.min(2.4, run - .35));
    v.blast = {x: S.px - v.way.x * .9, z: S.pz - v.way.z * .9};
    S.santa.face = way + Math.PI;
    S.santa.hidden = true;   // he's the silhouette until the flash lets go of him
    S.shake = .5;
    S.sfx('deathBlast', 'flare');   // the bang itself was play.js's or boss.js's
    // Luke's explosion over the blast point: the 8-frame fireball, and the shockwave ring low on the deck
    v.ball = S.fx('fx/explosion', 0, v.blast.x, 1.0, v.blast.z, {frames: S.def.FIREBALL, fps: 9, scale: 1.5, delay: .08});
    v.ring = S.fx('fx/explosion', 2, v.blast.x, .15, v.blast.z, {fps: 8, scale: 1.7, delay: .12});
  },
  update(S, t, dt) {
    const A = S.santa, v = S.v, T = S.def.T, C = S.TOCAM;
    // thrown: off his feet, through the air, the crash, the sprawl
    const k = S.span(t, T.fly[0], T.fly[1]), e = 1 - Math.pow(1 - k, 1.8);
    A.hidden = t < T.white;
    A.x = S.px + v.way.x * v.dist * e; A.z = S.pz + v.way.z * v.dist * e; A.y = Math.sin(Math.PI * k) * .85;
    A.frame = k < .3 ? 'blast0' : k < 1 ? 'blast1' : t < T.sprawl ? 'blast2' : 'blast3';
    A.hat = false;   // the old rig's: it went with the bang (Luke's sprawl frame has it lying by him)
    if (S.once('crash', T.fly[1])) { S.sfx('deathFall', 'slam'); S.dust(A.x, A.z, 8); S.shake = .22; }
    v.thrown = Math.hypot(A.x - S.px, A.z - S.pz);
    if (t > .25 && t < 2.6 && S.once('smoke' + Math.floor(t * 7), 0)) {
      const a = t * 9;
      S.puff(S.px + Math.cos(a) * .3, .25, S.pz + Math.sin(a) * .3, {vx: Math.cos(a) * .2, vz: Math.sin(a) * .2, vy: .9, life: 1.5, size: .45, grow: 2.4, alpha: .5 * (1 - S.span(t, 1.2, 2.6)), color: 0x2b2a2e});
    }
    for (const em of v.embers) {
      const q = S.span(t, em.at, em.at + 2.6);
      em.s.position.set(S.px + Math.cos(em.a + t * em.sp) * em.r * (1 + q), .3 + q * 2.2 * em.sp, S.pz + Math.sin(em.a + t * em.sp) * em.r * (1 + q));
      em.s.material.opacity = q > 0 && q < 1 ? (1 - q) * (.6 + .4 * Math.sin(t * 30 + em.a)) : 0;
    }
    if (S.once('sizzle', T.scorch[0])) S.sfx('deathSizzle', 'spark');
    v.scorch.material.opacity = .95 * S.ease(S.span(t, T.scorch[0], T.scorch[1]));
    if (S.once('cough', S.def.line.at)) {   // the line comes out of the sprawl with a cough of smoke
      S.sfx('deathCough', 'box');
      for (let i = 0; i < 3; i++) S.puff(A.x, .35, A.z, {vx: -C.x * .15 * i, vz: -C.z * .15 * i, vy: .45 + i * .12, life: 1.1, size: .2, grow: 2, alpha: .5, color: 0x3a383c});
    }
    // the camera: snapped in on the flash, then out a little to hold the scorch and what's left of him
    const c = S.ease(S.span(t, .5, 3.2)), mid = .5 * S.ease(S.span(t, .2, 1.3));
    S.cam.x = S.px + v.way.x * v.dist * mid; S.cam.z = S.pz + v.way.z * v.dist * mid; S.cam.y = 0;
    S.cam.zoom = S.lerp(1.3, 1.7, c);
  },
  draw(S, ctx, w, h) {
    const t = S.t, T = S.def.T;
    const vg = document.getElementById('vignette');   // the game's own corner shading would grey the flash
    if (vg) vg.style.opacity = t < T.clear ? String(S.span(t, T.white, T.clear)) : '';
    if (t >= T.clear) return;
    // the flash: white, then the fire's colour, then gone
    const a = t < T.white ? 1 : 1 - S.span(t, T.white, T.clear), hot = S.span(t, T.white, T.white + .35);
    ctx.fillStyle = `rgba(255,${Math.round(S.lerp(255, 176, hot))},${Math.round(S.lerp(255, 84, hot))},${a})`;
    ctx.fillRect(0, 0, w, h);
    // Santa on it, in black, coming apart as it fades
    const sa = 1 - S.span(t, T.white + .12, T.white + .5);
    if (sa <= 0) return;
    const F = S.def.FIGURE, feet = S.project(S.px, 0, S.pz), px = Math.max(2, Math.round(S.ppt * 2.3 / F.length)), lift = (1 - sa) * px * 5;
    const x0 = Math.round(feet.x - F[0].length * px / 2), y0 = Math.round(feet.y - F.length * px + px * 2);
    ctx.fillStyle = `rgba(0,0,0,${sa})`;
    F.forEach((row, j) => { for (let i = 0; i < row.length; i++) if (row[i] === '#' && (sa > .6 || (i * 7 + j * 13) % 10 < sa * 14)) ctx.fillRect(x0 + i * px, y0 + j * px - lift * (1 - j / F.length), px, px); });
  },
  end() { const vg = document.getElementById('vignette'); if (vg) vg.style.opacity = ''; },
});
