// Task 180, "even more": action the sprite sheets suggested. Every piece is presentation hung
// on something the game already does; none of it changes a timing, a hit, stealth or the sack.
//
//   1. THE LUNGE, WITH A TELL. A dog's bite and a deck hand's wrench already have a wind-up in
//      stealth.js (0.25 s and 0.45 s) and already miss if Santa is out of reach when it ends.
//      Now it reads: the wind-up frame (the snarl, the wrench overhead) comes with a ring on the
//      deck that closes in on the attacker over exactly the wind-up, then the lunge / swing frame
//      hops at Santa trailing afterimages. Step back while the ring closes and it whiffs.
//   2. THE PARRY BEAT. D within a quarter second of a melee hit was already a parry (index.html).
//      Now it lands: gold sparks between them, both flash white, PARRY! on screen, and Santa
//      snaps to the cane's guard frame. A plain block throws a few dull sparks.
//   3. BLOOD (the gore switch). The injured sheets bleed, so: a pool spreads under anyone who is
//      dead (not the knocked-out, who are only asleep), and a wounded Santa (25% and under) leaves
//      drips where he walks. Blood off: none of it.
//   4. BARRELS THAT CHAIN, VISIBLY. The chain was already in play.js (0.15 s fuses). Now every
//      drum in the blast flashes white-hot until it goes, and each one leaves a scorch.
//   5. SANTA CAM. First person never shows Santa, so the shotgun sheet had nowhere to play: a
//      small picture-in-picture over the status bar shows him from behind, aim / fire / recoil /
//      pump on every shot (fired off the frame, not a timer), walking when he walks, hurt when hurt.
//   6. THE SACK SWING, BIG (task 181). F's swing and the loaded slam: squash and stretch, a smear along
//      the swing, a sweep on the deck, a ring where it lands; the cane's punch, kick and hook the same,
//      smaller. See the block below.
window.PortFlourish = (function () {
  'use strict';
  const SETTINGS = {
    tell: {dog: 0xff5a4a, hand: 0xffc04a, from: 1.25, to: .42, opacity: .85},
    ghosts: {count: 6, every: .045, life: .2, opacity: .38, tint: 0xffd0c0},
    parry: {flash: .12, window: 'index.html'},
    blood: {pools: 14, grow: 2.6, radius: [.42, .6], drips: 28, dripEvery: .55, dripLife: 9, color: 0x7a0d12},
    scorch: {max: 24, radius: .62, chainFlash: .16, chainRadius: 2.05},
    // size, margin: of the canvas's height (.19 was a fifth of the screen up the left side: it is a corner's worth now);
    // label: the least its caption is set in, CSS px
    cam: {size: .12, margin: .012, fps: 12, label: 8},
    // Task 181: the swing's look. from / to: where the smear starts and ends round him, radians from his aim (+ is the
    // side it comes round); lead: how much of the move's clock the swing itself takes, ending on combat.js's hit time;
    // radius and height: the path, start to end, tiles; amount: squash and stretch; lunge: tiles he leans his body in.
    swing: {segments: 18, side: 1, arc: .85, fade: .16, flash: .12,
      sack: {from: 3.5, to: -.55, lead: .3, tail: .68, radius: [.55, 1.35], height: [1.8, .2], width: .8, amount: 1, lunge: .26, color: 0xf4d296, core: 0xfffbea, ground: 0xe8b066,   // wave 2: wider, brighter
        // Wave 3 (Jamie: "one hand swing helicopter over head and smash"): the sack and the slam trace the whirl over his
        // head first, a ring of smear chasing the sack round (chars3d.js sackProp's own beats: from / to of the clock,
        // turns, ending behind him), then the whip straight up over the top and down in front onto the hit
        // (whip: tiles behind him and up where it starts, ahead and up its peak, and down where it lands).
        heli: {from: .14, to: .54, turns: 1.75, radius: [.95, 1.25], height: [2.0, 2.2], span: 5.2, width: .75},
        whip: {back: .3, start: 2.2, over: [.5, 3.0], end: .2}},
      slam: {from: 4.4, to: -.7, lead: .34, tail: .76, radius: [.6, 1.7], height: [2.05, .15], width: 1.02, amount: 1.25, lunge: .34, color: 0xf6d69c, core: 0xfffbea, ground: 0xf09a44,
        heli: {from: .14, to: .54, turns: 2.25, radius: [1.05, 1.35], height: [2.0, 2.2], span: 5.8, width: .8},
        whip: {back: .35, start: 2.2, over: [.55, 3.2], end: .15}},
      cane: {from: 1.9, to: -.75, lead: .4, tail: .7, radius: [.5, 1.0], height: [1.15, .75], width: .26, amount: .7, lunge: .2, reach: 1.25, arc: .6, color: 0xff8ad8, core: 0xffe0f6, ground: 0xff8ad8},
      ring: {life: .32, hit: 1.1, miss: .7, slam: 1.9, cane: .6}},
    // Wave 2 (trailer juice): a comic bubble over Santa. SURPRISE! when he bursts out of the gift box (combat.js's
    // player.boxSurprise); and with men in the sack, now and then while he walks outside an alert, a muffled line from it.
    bubble: {surprise: {text: 'SURPRISE!', life: 1.1, height: 2.75, size: 1.9},
      sack: {lines: ['MY LEGS!', "I CAN'T SEE!", 'PEPPERMINT?!', 'TOO TIGHT!', 'CLAUSTROPHOBIC!', 'DID YOU USE ME?!', 'BOUNCING OFF HIM!', 'LET ME OUT!'], every: [9, 14], life: 2.1, height: 2.25, size: 1.35, behind: .45}},
  };
  function create(THREE, scene, opts) {
    const {sprites, player, adapter, combat, shooter, play, getMode} = opts, S = SETTINGS;
    const stats = {tells: 0, lunges: 0, parries: 0, blocks: 0, pools: 0, drips: 0, scorches: 0, chains: 0, camShots: 0, swings: 0, sackSwings: 0, smears: 0, contacts: 0, bubbles: 0};
    const pixelBlob = (seed, hole) => {   // an irregular pixel blot on a 24 x 24 grid
      const cv = document.createElement('canvas'); cv.width = cv.height = 24; const c = cv.getContext('2d');
      let s = seed; const rand = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
      const lobes = [0, 1, 2, 3, 4, 5, 6].map(() => ({a: rand() * 6.28, r: .55 + rand() * .4}));
      for (let y = 0; y < 24; y++) for (let x = 0; x < 24; x++) {
        const dx = (x - 11.5) / 11.5, dy = (y - 11.5) / 11.5, d = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
        let edge = .62; for (const l of lobes) edge += .1 * l.r * Math.cos((a - l.a) * 3);
        if (d < edge && !(hole && d < .18 && rand() > .4)) { c.fillStyle = d > edge - .16 ? 'rgba(255,255,255,.7)' : '#fff'; c.fillRect(x, y, 1, 1); }
      }
      const t = new THREE.CanvasTexture(cv); t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; return t;
    };
    const flatGeo = new THREE.PlaneGeometry(2, 2); flatGeo.rotateX(-Math.PI / 2);
    const decal = (tex, color, lit = true) => {
      const mat = lit ? new THREE.MeshLambertMaterial({map: tex, color, transparent: true, depthWrite: false})
        : new THREE.MeshBasicMaterial({map: tex, color, transparent: true, depthWrite: false});
      const m = new THREE.Mesh(flatGeo, mat); m.visible = false; m.renderOrder = 1; m.name = 'flourish-decal'; scene.add(m); return m;
    };

    // ---- 1. the tell and the lunge
    const ringGeo = new THREE.RingGeometry(.86, 1, 28); ringGeo.rotateX(-Math.PI / 2);
    const tells = [0, 1, 2, 3].map(() => {
      const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide}));
      m.visible = false; m.renderOrder = 4; m.name = 'flourish-tell'; scene.add(m); return {m, g: null, total: 1};
    });
    function tell(g, kind) {
      const t = tells.find(q => !q.g) || tells[0];
      t.g = g; t.total = Math.max(.05, g.windup || .25); t.m.material.color.set(kind === 'guard_dog' ? S.tell.dog : S.tell.hand);
      stats.tells++;
    }
    function updateTells() {
      for (const t of tells) {
        const g = t.g;
        if (!g || !(g.windup > 0) || Stealth.isDown(g)) { t.g = null; t.m.visible = false; continue; }
        const k = 1 - g.windup / t.total;   // 0 -> 1 over stealth.js's own wind-up
        t.m.visible = true; t.m.position.set(g.x, .06, g.y);
        t.m.scale.setScalar(S.tell.from + (S.tell.to - S.tell.from) * k);
        t.m.material.opacity = S.tell.opacity * (.35 + .65 * k);
      }
    }
    const ghosts = [];
    for (let i = 0; i < S.ghosts.count; i++) {
      const mat = sprites.flatMaterial({color: S.ghosts.tint, opacity: 0});   // task 181: the sprite's own relief mesh, flat and tinted
      const m = new THREE.Mesh(sprites.card, mat); m.visible = false; m.frustumCulled = false; m.renderOrder = 2; m.name = 'flourish-ghost'; scene.add(m);
      ghosts.push({m, t: 0});
    }
    const trails = [];   // {b, left, next}
    function ghost(b) {
      const gh = ghosts.reduce((a, q) => q.t < a.t ? q : a);
      if (!sprites.copyFrame(gh.m, gh.m.material, b)) return;
      gh.t = S.ghosts.life; gh.m.visible = true;
    }
    function updateGhosts(dt) {
      for (let i = trails.length - 1; i >= 0; i--) {
        const tr = trails[i]; tr.left -= dt; tr.next -= dt;
        if (tr.next <= 0 && tr.b.mesh.visible) { ghost(tr.b); tr.next = S.ghosts.every; }
        if (tr.left <= 0) trails.splice(i, 1);
      }
      for (const gh of ghosts) {
        if (gh.t <= 0) continue;
        gh.t -= dt; gh.m.visible = gh.t > 0;
        gh.m.material.uniforms.opacity.value = S.ghosts.opacity * Math.max(0, gh.t / S.ghosts.life);
      }
    }
    sprites.onFrame((name, who, kind) => {
      if (who === 'santa') { if (name === 'hook_swing') trails.push({b: sprites.santa, left: .12, next: 0}); return; }
      const b = sprites.guards[Stealth.guards.indexOf(who)];
      if (!b) return;
      if ((name === 'combat_snarl' || name === 'combat_windup') && who.windup > 0) tell(who, kind);
      if (name === 'combat_lunge' || name === 'combat_swing') { trails.push({b, left: sprites.settings.strike[kind] * .7, next: 0}); stats.lunges++; }
      if (name === 'down' && who.state === 'dead') pool(who);
    });

    // ---- 2. the parry beat: watch the adapter's meleeHit (index.html decides; this only looks)
    const meleeHit = adapter.meleeHit.bind(adapter);
    adapter.meleeHit = function (damage, g) {
      const before = g.stagger || 0, blocking = opts.keys && (opts.keys.has('KeyB') || opts.keys.has('AltLeft')) && opts.moves && opts.moves.can('fight', getMode());
      meleeHit(damage, g);
      const mx = (g.x + player.x) / 2, mz = (g.y + player.y) / 2;
      if ((g.stagger || 0) > before + 1e-4) {   // Stealth.parry reeled him
        stats.parries++;
        if (window.FX) FX.spawn('burst', {x: mx, y: 1.1, z: mz}, {size: .7, colors: ['gold', 'white']});
        const b = sprites.guards[Stealth.guards.indexOf(g)];
        if (b) b.flash = S.parry.flash;
        sprites.santa.flash = S.parry.flash;
        sprites.playSanta('hook', {frames: [0, 0], fps: 8});   // the cane across, on guard
        play.say && play.say('PARRY!', '#ffe08a', .7);
      } else if (blocking) {
        stats.blocks++;
        if (window.FX) FX.spawn('burst', {x: mx, y: 1.0, z: mz}, {size: .3, colors: ['white', 'mist']});
        sprites.playSanta('hook', {frames: [0], fps: 6});
      }
    };

    // ---- 3. blood
    const bloodTex = [pixelBlob(11), pixelBlob(29), pixelBlob(47)], dripTex = pixelBlob(5);
    const pools = [], drips = [];
    for (let i = 0; i < S.blood.pools; i++) pools.push({m: decal(bloodTex[i % 3], S.blood.color), t: 0, r: .5, g: null, on: false});
    for (let i = 0; i < S.blood.drips; i++) drips.push({m: decal(dripTex, S.blood.color), t: 0});
    function pool(g) {
      if (!PortGfx.gore || pools.some(p => p.on && p.g === g)) return;
      const p = pools.find(q => !q.on) || pools[0];
      Object.assign(p, {on: true, g, t: 0, r: S.blood.radius[0] + Math.random() * (S.blood.radius[1] - S.blood.radius[0])});
      p.m.rotation.y = Math.random() * 6.28; p.m.position.set(g.x, .026, g.y);
      stats.pools++;
    }
    let dripDist = 0, lastX = NaN, lastY = NaN, lastHealth = 100;
    function updateBlood(dt, health, mode) {
      const gore = PortGfx.gore;
      for (const g of Stealth.guards) if (g.state === 'dead' && !g.bagged && !g.offstage && !g.boss) pool(g);
      for (const p of pools) {
        if (p.on && (!gore || !p.g || p.g.state !== 'dead' || p.g.bagged)) p.on = false;   // bagged, back up after a restore, or blood off
        p.m.visible = p.on;
        if (!p.on) continue;
        p.t = Math.min(1, p.t + dt / S.blood.grow);
        const k = 1 - (1 - p.t) * (1 - p.t);
        p.m.scale.set(p.r * (.25 + .75 * k), 1, p.r * (.25 + .75 * k) * .8);
        p.m.position.set(p.g.x, .026, p.g.y);
      }
      // a wounded Santa drips as he walks (the injured sheet's own blood)
      const moved = Number.isFinite(lastX) ? Math.hypot(player.x - lastX, player.y - lastY) : 0;
      lastX = player.x; lastY = player.y;
      if (health > lastHealth + 30 || health <= 0) for (const d of drips) d.t = 0;   // a respawn: a clean deck
      lastHealth = health;
      if (gore && mode === 'sneak' && health > 0 && health <= 25 && moved < 1 && !player.inBox) {
        dripDist += moved;
        if (dripDist >= S.blood.dripEvery) {
          dripDist = 0;
          const d = drips.reduce((a, q) => q.t < a.t ? q : a);
          d.t = S.blood.dripLife; d.m.position.set(player.x + (Math.random() - .5) * .3, .027, player.y + (Math.random() - .5) * .3);
          const r = .05 + Math.random() * .06; d.m.scale.set(r, 1, r); d.m.rotation.y = Math.random() * 6.28;
          stats.drips++;
        }
      }
      for (const d of drips) {
        if (d.t > 0) d.t -= dt;
        d.m.visible = gore && d.t > 0;
        if (d.m.visible) d.m.material.opacity = Math.min(1, d.t / 2);
      }
    }

    // ---- 4. barrels: the chain flashes, the blast leaves a scorch
    const scorchTex = pixelBlob(71, true), scorches = [];
    const barrels = sprites.items.filter(it => it.name === 'explosive_barrel').map(it => ({it, alive: true}));
    function updateBarrels() {
      for (const b of barrels) {
        const alive = b.it.visible();
        if (b.alive && !alive) {
          if (scorches.length < S.scorch.max) {
            const m = decal(scorchTex, 0x08080a); m.visible = true; m.position.set(b.it.x, .024, b.it.z);
            m.scale.set(S.scorch.radius, 1, S.scorch.radius * .85); m.rotation.y = Math.random() * 6.28; m.material.opacity = .78;
            scorches.push(m); stats.scorches++;
          }
          for (const o of barrels) if (o !== b && o.it.visible() && Math.hypot(o.it.x - b.it.x, o.it.z - b.it.z) <= S.scorch.chainRadius) {
            o.it.b.flash = Math.max(o.it.b.flash, S.scorch.chainFlash); stats.chains++;   // next in the chain: white-hot until it goes
          }
        }
        b.alive = alive;
      }
    }

    // ---- 5. Santa cam (first person): the shotgun sheet, from behind
    const cam = {anim: 'idle', t: 0, frame: 0, dist: 0, shots: 0, seen: 0, row: 2, x: NaN, y: NaN, lastAngle: 0, sheet: 'santa/shotgun', col: 0};
    function updateCam(dt, health) {
      const n = shooter.projectiles ? shooter.projectiles.length : 0;
      // a shotgun shell puts pellets in the air: that's the trigger pull (the frame then does the rest)
      if (shooter.current === 'shotgun' && n > cam.seen) { cam.anim = 'shoot'; cam.t = 1 / S.cam.fps; cam.shots++; stats.camShots++; }   // starts on `fire`
      cam.seen = n;
      const moved = Number.isFinite(cam.x) ? Math.hypot(player.x - cam.x, player.y - cam.y) : 0;
      cam.x = player.x; cam.y = player.y;
      let turn = player.angle - cam.lastAngle; turn = Math.atan2(Math.sin(turn), Math.cos(turn)); cam.lastAngle = player.angle;
      if (Math.abs(turn) > .004) cam.row = turn > 0 ? 2 : 3;   // he turns his shoulder the way the view turns
      if (cam.anim === 'shoot') {
        cam.t += dt;
        const i = Math.floor(cam.t * S.cam.fps);
        if (i > 3) cam.anim = 'idle'; else { cam.sheet = 'santa/shotgun'; cam.col = i; }
      }
      if (cam.anim !== 'shoot') {
        if (moved > 1e-4 && moved < 1) cam.dist += moved;
        if (health <= 25) { cam.sheet = PortGfx.gore ? 'santa/injured_down' : 'santa/injured_down_clean'; cam.col = Math.floor(cam.dist / 1.1 * 2) % 2; }
        else if (moved > 1e-4) { cam.sheet = 'santa/walk'; cam.col = Math.floor(cam.dist / 2.2 * 4) % 4; }
        else { cam.sheet = 'santa/shotgun'; cam.col = 0; }   // standing: the aim frame, held
      }
    }
    // In the bottom left corner, on the status bar's left end, drawn on the HUD canvas after fps.js's own draw: small,
    // and out of the fight's way. While fps.js's strip of keys is up it rides over that, and comes down onto the bar as
    // the strip fades (shooter.strip.shown, 1 to 0).
    function drawCam(ctx, w, h) {
      if (window.Port3D && Port3D.view !== 'firstperson') return false;   // from above (the Yachtmaster's fight, the charges) Santa is in the shot: no second one in a box
      const s = SpritePack.sheet(cam.sheet);
      if (!s || !s.ready || !PortGfx.sprites) return false;
      let row = cam.row, flip = false;
      const fix = sprites.settings.rowFix[cam.sheet] && sprites.settings.rowFix[cam.sheet][row];
      if (fix) { row = fix[0]; flip = !!fix[1]; }
      const size = Math.round(h * S.cam.size), barH = Math.round(h * .16), fs = Math.max(12, Math.floor(h / 28));
      const strip = shooter.strip ? Math.round(Math.round(fs * 1.25) * shooter.strip.shown) : 0, m = Math.round(h * S.cam.margin);
      const x = m, y = h - barH - strip - size - m;
      // one CSS px on this canvas (index.html lays it out to fit the window): the caption stays readable in a small one
      const shown = Math.min(innerWidth, innerHeight * 16 / 9), u = shown > 0 ? Math.max(.5, ctx.canvas.width / shown) : 1;
      ctx.save();
      ctx.fillStyle = 'rgba(7,13,21,.78)'; ctx.fillRect(x, y, size, size);
      ctx.strokeStyle = '#5d79ad'; ctx.lineWidth = 2; ctx.strokeRect(x + 1, y + 1, size - 2, size - 2);
      ctx.imageSmoothingEnabled = false;
      // the figure fills the box: the middle 60% of the cell
      const c = s.cell[0], crop = Math.round(c * .62), cx = cam.col * c + Math.round((c - crop) / 2), cy = row * s.cell[1] + Math.round(c * .12);
      if (flip) { ctx.translate(x + size, y); ctx.scale(-1, 1); ctx.drawImage(s.image, cx, cy, crop, crop, 3, 3, size - 6, size - 6); }
      else ctx.drawImage(s.image, cx, cy, crop, crop, x + 3, y + 3, size - 6, size - 6);
      ctx.restore();
      const type = Math.max(Math.floor(fs * .4), Math.round(S.cam.label * u));
      ctx.save(); ctx.font = `bold ${type}px monospace`; ctx.fillStyle = '#9fb3d6'; ctx.textAlign = 'left'; ctx.textBaseline = 'top';
      ctx.fillText('SANTA CAM', x + 5, y + 5, size - 10); ctx.restore();
      return true;
    }

    // ---- 6. THE SACK SWING and the bigger cane (task 181; task 183 folded in). Jamie: "Santa lost his sack swing and just
    // has cane punching, and the motion's not big enough." Look and sound only: combat.js's swing clock, hit time, reach
    // and damage are read, never written. Until Luke's sack sheet exists the cane sheet plays, made big:
    //   * squash and stretch on Santa's relief mesh: he sinks into the wind-up, stretches up through it, and flattens
    //     forward as it comes down, leaning into the blow and lunging a little toward it;
    //   * a smear: a dithered ribbon along the swing's path, from behind his shoulder round and down to the deck;
    //   * a ground sweep: the wedge of deck the swing covers (the loaded slam's is wider), bright at its leading edge;
    //   * on contact the target flashes and a ring bursts on the deck where it landed; play.js's own hitstop and
    //     shake for a bonk and a slam are as they were. A punch or a kick that lands gets a short hitstop and shake too.
    // The cane (A, S, and its hook): the same, smaller and pink like the arcs in Luke's frames.
    const SW = S.swing, bayer = `
      float fbayer2(vec2 p){ return 2.0 * p.x + 3.0 * p.y - 4.0 * p.x * p.y; }
      float fbayer(vec2 p){ p = mod(floor(p), 4.0); return (4.0 * fbayer2(mod(p, 2.0)) + fbayer2(floor(p / 2.0)) + 0.5) / 16.0; }`;
    function ribbon(segments, name) {
      const n = segments + 1, g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 6), 3));
      g.setAttribute('aA', new THREE.BufferAttribute(new Float32Array(n * 2), 1));
      const idx = []; for (let i = 0; i < segments; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
      g.setIndex(idx);
      // a pixel smear, not a glow: every pixel is solid or absent (an ordered dither on the screen's own grid), two tones
      const mat = new THREE.ShaderMaterial({
        uniforms: {color: {value: new THREE.Color(0xffffff)}, core: {value: new THREE.Color(0xffffff)}, opacity: {value: 1}},
        vertexShader: 'attribute float aA; varying float vA; void main(){ vA = aA; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: 'uniform vec3 color, core; uniform float opacity; varying float vA;' + bayer +
          'void main(){ float a = vA * opacity; if (a <= fbayer(gl_FragCoord.xy)) discard; gl_FragColor = vec4(a > 0.55 ? core : color, 1.0); }',
        side: THREE.DoubleSide, depthWrite: false,
      });
      const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.visible = false; m.renderOrder = 3; m.name = name; scene.add(m);
      return {m, g, mat, n};
    }
    const smear = ribbon(SW.segments, 'flourish-smear'), sweep = ribbon(SW.segments, 'flourish-sweep');
    const ringOut = new THREE.RingGeometry(.8, 1, 32); ringOut.rotateX(-Math.PI / 2);
    const impactRing = new THREE.Mesh(ringOut, new THREE.MeshBasicMaterial({color: 0xfff2c8, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide}));
    impactRing.visible = false; impactRing.renderOrder = 4; impactRing.name = 'flourish-impact'; scene.add(impactRing);
    const ease = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
    // The move in progress: {kind: 'sack' | 'slam' | 'cane', k (0..1 through it), hitAt, aim, reach, arc}
    const move = {on: false, heli: false, kind: '', k: 0, e: 0, hitAt: .7, aim: 0, reach: 1.4, arc: 1, fade: 0, last: null, prevK: -1, contact: false, ring: 0, ringAt: null, pose: {sx: 1, sy: 1, lean: 0, ox: 0, oz: 0}};
    const peppermint = {...SW.cane, lead: .25, color: 0xc8102e, core: 0xffffff, ground: 0xc8102e};
    const isCane = kind => kind === 'cane' || kind === 'cane_whip' || kind === 'counter';
    const swingStyle = kind => kind === 'cane' ? SW.cane : isCane(kind) ? peppermint : kind === 'slam' ? SW.slam : SW.sack;
    function currentMove() {
      const sw = combat.swing;
      if (sw) return {kind: sw.heavy ? 'slam' : 'sack', k: sw.k, hitAt: sw.hitAt, reach: sw.reach, arc: sw.heavy && combat.slam ? combat.slam.arc : SW.arc, target: sw.target};
      const melee = combat.melee;
      if (melee && isCane(melee.kind)) return {...melee, aim: melee.angle, reach: 1.7, arc: SW.cane.arc};
      // the cane: a one-shot off its sheet (a punch, a kick, the hook's grab), on the animation's own clock
      const A = sprites.enabled ? sprites.santaAnim : null;   // the cane is a sprite-sheet move; the sack and slam are not
      if (A && A.shot && A.shot.sheet === 'candy_cane_hook' && A.shot.frames.length > 1) {
        const len = A.shot.frames.length / A.shot.fps;
        return {kind: 'cane', k: Math.min(1, A.shot.t / len), hitAt: .45, reach: SW.cane.reach, arc: SW.cane.arc, target: null};
      }
      return null;
    }
    function shapeSwing(mv) {
      const C = swingStyle(mv.kind), side = SW.side, HE = !isCane(mv.kind) && C.heli;
      // e: 0 as the swing starts to come round, 1 as it lands (combat.js's own hit time). The sack and the slam (wave 3)
      // start coming round as the helicopter whirl ends, so the whip down is its own short, violent stroke.
      const e = HE ? ease((mv.k - HE.to) / Math.max(.04, mv.hitAt - HE.to)) : ease((mv.k - (mv.hitAt - C.lead)) / C.lead);
      const a0 = mv.aim + side * C.from, a1 = mv.aim + side * C.to;
      const at = t => { const u = Math.max(0, Math.min(1, t)), th = a0 + (a1 - a0) * u, r = C.radius[0] + (C.radius[1] - C.radius[0]) * u;
        return [player.x + Math.cos(th) * r, C.height[0] + (C.height[1] - C.height[0]) * u * u, player.y + Math.sin(th) * r, th]; };
      // the whip (wave 3): from behind and over his head, up over the top, straight down in front onto the hit; the
      // band lies across his aim, so it reads from above as a blade coming down the line he faces
      const fx = Math.cos(mv.aim), fz = Math.sin(mv.aim), W = HE && C.whip, land = mv.reach * .85;
      const whipAt = t => { const u = Math.max(0, Math.min(1, t)), v = 1 - u, d = -W.back * v * v + W.over[0] * 2 * v * u + land * u * u;
        return [player.x + fx * d, W.start * v * v + W.over[1] * 2 * v * u + W.end * u * u, player.y + fz * d, mv.aim + Math.PI / 2]; };
      // the smear: the last `tail` of the path, wide at the head, gone at the tail
      const p = smear.g.attributes.position.array, al = smear.g.attributes.aA.array, n = smear.n;
      const ht = HE ? (mv.k - HE.from) / (HE.to - HE.from) : -1;
      move.heli = !!HE && ht > 0 && ht < 1 && e <= 0;
      if (move.heli) {
        // the helicopter halo: a ring of smear over his head chasing the sack round, its tail growing as it spins up
        const u = Math.pow(ht, 1.25), head = mv.aim + Math.PI - HE.turns * Math.PI * 2 * (1 - u);
        const r = HE.radius[0] + (HE.radius[1] - HE.radius[0]) * ease(ht), y = HE.height[0] + (HE.height[1] - HE.height[0]) * ease(ht);
        const span = HE.span * (.3 + .7 * ease(ht * 2.5)), on = ease(ht * 6);
        for (let i = 0; i < n; i++) {
          const f = i / (n - 1), th = head - span * f, w = C.width * HE.width * (1 - f * .7), cx = Math.cos(th), cz = Math.sin(th);
          const x = player.x + cx * r, z = player.y + cz * r;
          p.set([x - cx * w * .5, y, z - cz * w * .5, x + cx * w * .5, y, z + cz * w * .5], i * 6);
          al[i * 2] = al[i * 2 + 1] = ((1 - f) * (1 - f) + .1) * on;
        }
      } else for (let i = 0; i < n; i++) {
        const f = i / (n - 1), t = e - C.tail * f, [x, y, z, th] = HE ? whipAt(t) : at(t), w = C.width * (1 - f * .85) * (t < 0 ? 0 : 1);
        const cx = Math.cos(th), cz = Math.sin(th);
        p.set([x - cx * w * .5, y, z - cz * w * .5, x + cx * w * .5, y, z + cz * w * .5], i * 6);
        al[i * 2] = al[i * 2 + 1] = t < 0 ? 0 : (1 - f) * (1 - f) + .08;
      }
      smear.g.attributes.position.needsUpdate = smear.g.attributes.aA.needsUpdate = true;
      smear.mat.uniforms.color.value.set(C.color); smear.mat.uniforms.core.value.set(C.core);
      // the ground sweep: the wedge of deck covered so far, out to the swing's reach
      const q = sweep.g.attributes.position.array, ql = sweep.g.attributes.aA.array, half = mv.arc, s0 = mv.aim + side * half, s1 = mv.aim - side * half;
      for (let i = 0; i < n; i++) {
        const f = i / (n - 1), th = s0 + (s1 - s0) * f * e, edge = 1 - Math.min(1, (1 - f) * 3.5);   // brightest where the swing is now
        q.set([player.x + Math.cos(th) * .32, .045, player.y + Math.sin(th) * .32, player.x + Math.cos(th) * mv.reach, .045, player.y + Math.sin(th) * mv.reach], i * 6);
        ql[i * 2] = .12 + .2 * edge; ql[i * 2 + 1] = .3 + .55 * edge;
      }
      sweep.g.attributes.position.needsUpdate = sweep.g.attributes.aA.needsUpdate = true;
      sweep.mat.uniforms.color.value.set(C.ground); sweep.mat.uniforms.core.value.set(C.core);
      return e;
    }
    // Santa's own shape through the move: [k, squash across, stretch up, lean] keys, in screen terms.
    function poseSwing(mv) {
      const P = move.pose, C = swingStyle(mv.kind), h = mv.hitAt, k = mv.k, amt = C.amount;
      const keys = [[0, 0, 0, 0, 0], [.12, .09, -.11, -.05, -.25], [Math.max(.2, h - C.lead), -.05, .1, -.14, -.4], [h, .16, -.15, .26, 1], [Math.min(.97, h + .16), .05, -.04, .12, .6], [1, 0, 0, 0, 0]];
      let i = 1; while (i < keys.length - 1 && k > keys[i][0]) i++;
      const a = keys[i - 1], b = keys[i], t = ease((k - a[0]) / Math.max(1e-4, b[0] - a[0])), mix = j => a[j] + (b[j] - a[j]) * t;
      const sx = sprites.aimX ? sprites.aimX(mv.aim) : 1, dir = sx >= 0 ? 1 : -1;
      P.sx = 1 + mix(1) * amt; P.sy = 1 + mix(2) * amt; P.lean = mix(3) * amt * dir * Math.max(.35, Math.abs(sx));
      const lunge = mix(4) * C.lunge;
      P.ox = Math.cos(mv.aim) * lunge; P.oz = Math.sin(mv.aim) * lunge;
    }
    function updateSwing(dt, realDt, mode) {
      const mv = mode === 'sneak' ? currentMove() : null, P = move.pose;   // wave 2: the sack's smear shows with the 3D figures too
      if (mv) {
        if (!move.on || mv.kind !== move.kind || mv.k < move.prevK - .2) { move.on = true; move.contact = false; move.aim = mv.aim ?? player.angle; stats.swings++; if (!isCane(mv.kind)) stats.sackSwings++; move.prevK = -1; }
        mv.aim = move.aim;
        move.kind = mv.kind; move.k = mv.k; move.hitAt = mv.hitAt; move.reach = mv.reach;
        move.e = shapeSwing(mv); poseSwing(mv);
        smear.m.visible = move.e > 0 || move.heli; sweep.m.visible = move.e > 0 && !isCane(mv.kind) || move.e > .2;   // wave 3: the halo first
        smear.mat.uniforms.opacity.value = 1; sweep.mat.uniforms.opacity.value = isCane(mv.kind) ? .6 : 1;
        if ((move.e > 0 || move.heli) && !move.smeared) { move.smeared = true; stats.smears++; }
        // contact: the frame combat.js's hit time is crossed, did it land on someone? (stunned by the sack, or freshly hurt)
        if (move.prevK < mv.hitAt && mv.k >= mv.hitAt && !move.contact) {
          const hit = isCane(mv.kind) ? null : mv.kind === 'slam'
            ? Stealth.guards.find(g => !g.bagged && (g.flinch || 0) > .01 && Math.hypot(g.x - player.x, g.y - player.y) < mv.reach + 2.2)
            : (mv.target && (mv.target.silly || mv.target.flinch > 0) ? mv.target : null);
          const cx = hit ? hit.x : player.x + Math.cos(move.aim) * mv.reach * .8, cz = hit ? hit.y : player.y + Math.sin(move.aim) * mv.reach * .8;
          move.ring = SW.ring.life; move.ringAt = {x: cx, z: cz, size: mv.kind === 'slam' ? SW.ring.slam : hit ? SW.ring.hit : SW.ring.miss};
          if (hit) { move.contact = true; stats.contacts++; const b = sprites.guards && sprites.guards[Stealth.guards.indexOf(hit)]; if (b) b.flash = Math.max(b.flash || 0, SW.flash); }
        }
        move.prevK = mv.k; move.fade = SW.fade; move.last = mv;
      } else {
        if (move.on) { move.on = false; move.smeared = false; move.heli = false; }
        move.fade = Math.max(0, move.fade - realDt);
        const f = move.fade / SW.fade;
        smear.m.visible = sweep.m.visible = f > 0 && !!move.last && mode === 'sneak';
        smear.mat.uniforms.opacity.value = f * f; sweep.mat.uniforms.opacity.value = f * (move.last && isCane(move.last.kind) ? .6 : 1);
        P.sx += (1 - P.sx) * Math.min(1, realDt * 14); P.sy += (1 - P.sy) * Math.min(1, realDt * 14);
        P.lean *= Math.max(0, 1 - realDt * 14); P.ox *= Math.max(0, 1 - realDt * 14); P.oz *= Math.max(0, 1 - realDt * 14);
      }
      // the cane landing a punch or a kick (stealth.js sets the guard's flinch): a short hitstop and shake, like the sack's
      for (const g of Stealth.guards) {
        const was = g.flinch181 || 0, now = g.flinch || 0;
        if (now > was + 1e-4 && move.on && isCane(move.kind) && !move.contact && Math.hypot(g.x - player.x, g.y - player.y) < 2.2) {
          move.contact = true; stats.contacts++;
          if (play.impact) play.impact('jab', g);
          move.ring = SW.ring.life; move.ringAt = {x: g.x, z: g.y, size: SW.ring.cane};
        }
        g.flinch181 = now;
      }
      // Santa's sprite takes the pose (sprites3d.js place)
      if (sprites.santa && sprites.santa.pose) Object.assign(sprites.santa.pose, P);
      // the ring on the deck where it landed
      move.ring = Math.max(0, move.ring - realDt);
      impactRing.visible = move.ring > 0 && !!move.ringAt;
      if (impactRing.visible) {
        const t = 1 - move.ring / SW.ring.life;
        impactRing.position.set(move.ringAt.x, .05, move.ringAt.z); impactRing.scale.setScalar(move.ringAt.size * (.25 + .75 * (1 - (1 - t) * (1 - t))));
        impactRing.material.opacity = .8 * (1 - t);
      }
    }

    // ---- 7. comic bubbles over Santa (wave 2, trailer juice). One camera-facing sprite on a canvas, redrawn only when
    // its line changes. Look only: it reads player.boxSurprise (combat.js) and combat.sackLoad, writes nothing back.
    const BB = S.bubble, bubbleCv = document.createElement('canvas'); bubbleCv.width = 256; bubbleCv.height = 128;
    const bubbleTex = new THREE.CanvasTexture(bubbleCv); bubbleTex.colorSpace = THREE.SRGBColorSpace;
    const bubble = new THREE.Sprite(new THREE.SpriteMaterial({map: bubbleTex, transparent: true, depthTest: false, depthWrite: false}));
    bubble.name = 'flourish-bubble'; bubble.visible = false; bubble.renderOrder = 9; bubble.center.set(.5, 0); scene.add(bubble);
    const say = {kind: '', text: '', t: 0, life: 1, seen: null, next: BB.sack.every[0] + Math.random() * (BB.sack.every[1] - BB.sack.every[0]), last: -1};
    const bubbleColors = {ice: ['#aeeeff', '#194b82'], red: ['#c8102e', '#50111e'], gold: ['#ffd23a', '#c8102e']};
    function drawBubble(kind, text) {
      const c = bubbleCv.getContext('2d'), w = bubbleCv.width, h = bubbleCv.height;
      c.clearRect(0, 0, w, h); c.lineJoin = 'round';
      if (kind !== 'sack') {
        const [fill, ink] = bubbleColors[kind] || bubbleColors.gold;
        c.beginPath();
        for (let i = 0; i < 28; i++) { const a = i / 28 * Math.PI * 2, r = i % 2 ? .78 : 1; c.lineTo(w / 2 + Math.cos(a) * r * w * .48, h * .47 + Math.sin(a) * r * h * .44); }
        c.closePath(); c.fillStyle = fill; c.fill(); c.lineWidth = 6; c.strokeStyle = ink; c.stroke();
        c.font = 'bold 44px Impact, "Arial Black", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
        c.lineWidth = 8; c.strokeStyle = '#ffffff'; c.strokeText(text, w / 2, h * .48, w * .79); c.fillStyle = ink; c.fillText(text, w / 2, h * .48, w * .79);
      } else {   // a muffled line from the sack: a lumpy white cloud with a tail, wobbly dark letters
        c.fillStyle = '#fffdf4'; c.strokeStyle = '#2a1a14'; c.lineWidth = 5;
        c.beginPath(); c.ellipse(w / 2, h * .42, w * .44, h * .3, 0, 0, Math.PI * 2); c.fill(); c.stroke();
        c.beginPath(); c.moveTo(w * .42, h * .68); c.lineTo(w * .36, h * .95); c.lineTo(w * .53, h * .7); c.closePath(); c.fill(); c.stroke();
        c.fillStyle = '#fffdf4'; c.fillRect(w * .43, h * .64, w * .1, h * .07);   // the tail joins the cloud
        c.font = 'bold 30px "Comic Sans MS", "Arial Black", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#3a2a22';
        let x = w / 2 - c.measureText(text).width / 2;
        for (let i = 0; i < text.length; i++) { const ch = text[i], cw = c.measureText(ch).width; c.fillText(ch, x + cw / 2, h * .42 + Math.sin(i * 1.7) * 3); x += cw; }
      }
      bubbleTex.needsUpdate = true;
    }
    function showBubble(kind, text, life) { say.kind = kind; say.text = text; say.t = say.life = life; drawBubble(kind, text); stats.bubbles++; }
    function updateBubble(dt, realDt, mode) {
      const cutscene = !!(window.Elfcom && Elfcom.active), ok = mode === 'sneak' && !player.inBox && !cutscene;
      const bs = player.boxSurprise;
      if (bs && bs !== say.seen) { say.seen = bs; if (ok) showBubble('surprise', BB.surprise.text, bs.t || BB.surprise.life); }
      const action = player.actionBubble;
      if (action && action !== say.action) {
        say.action = action;
        if (ok) showBubble(action.style, action.text, action.t);
      }
      // the sack talks back: only with men in it, walking, outside an alert, and never over the SURPRISE!
      const chatty = ok && combat.sackLoad > 0 && player.moving && Stealth.phase !== 'alert' && !(say.t > 0 && say.kind !== 'sack');
      if (chatty && dt > 0) {
        say.next -= realDt;
        if (say.next <= 0) {
          const L = BB.sack.lines; let i = Math.floor(Math.random() * L.length); if (i === say.last) i = (i + 1) % L.length;
          say.last = i; showBubble('sack', L[i], BB.sack.life);
          say.next = BB.sack.every[0] + Math.random() * (BB.sack.every[1] - BB.sack.every[0]);
        }
      }
      if (say.t > 0) say.t = Math.max(0, say.t - realDt);
      if (say.t <= 0 && say.kind === 'surprise' && player.boxSurprise === say.seen) player.boxSurprise = null;   // spent
      bubble.visible = ok && say.t > 0;
      if (!bubble.visible) return;
      const starburst = say.kind !== 'sack';
      const C = starburst ? BB.surprise : BB.sack, age = say.life - say.t, k = Math.min(1, age / .18);
      const pop = k < 1 ? 1 - Math.pow(1 - k, 3) * Math.cos(k * 7) : 1, bob = Math.sin(age * (starburst ? 18 : 6)) * (starburst ? .03 : .06);
      const fade = Math.min(1, say.t / .2), back = say.kind === 'sack' ? BB.sack.behind : 0;
      bubble.position.set(player.x - Math.cos(player.angle) * back, C.height + (player.jumpY || 0) + bob, player.y - Math.sin(player.angle) * back);
      bubble.scale.set(C.size * pop, C.size * .5 * pop, 1);
      bubble.material.opacity = fade;
    }
    function resetBubble() { say.t = 0; say.kind = ''; say.seen = player.boxSurprise || null; say.action = player.actionBubble; bubble.visible = false; }

    const wrap = new THREE.MeshLambertMaterial({color: 0xb71034});
    const giftRibbon = new THREE.MeshLambertMaterial({color: 0xffc63e, emissive: 0x8e5100, emissiveIntensity: .3});
    const wrapGeo = new THREE.BoxGeometry(1, 1.15, 1);
    const bandX = new THREE.BoxGeometry(1.015, 1.165, .18);
    const bandZ = new THREE.BoxGeometry(.18, 1.165, 1.015);
    const loopGeo = new THREE.TorusGeometry(.2, .042, 8, 16);
    const knotGeo = new THREE.SphereGeometry(.09, 10, 8);
    const gifts = Array.from({length: 2}, () => {
      const box = new THREE.Group();
      box.name = 'bowling-gift';
      box.add(new THREE.Mesh(wrapGeo, wrap), new THREE.Mesh(bandX, giftRibbon), new THREE.Mesh(bandZ, giftRibbon));
      for (const side of [-1, 1]) {
        const loop = new THREE.Mesh(loopGeo, giftRibbon);
        loop.scale.set(1.15, .55, 1);
        loop.position.set(side * .18, .69, 0);
        loop.rotation.z = side * .42;
        box.add(loop);
      }
      const knot = new THREE.Mesh(knotGeo, giftRibbon);
      knot.position.y = .65;
      box.add(knot);
      box.visible = false;
      scene.add(box);
      return {box, guard: null, puff: 0};
    });
    const ripple = new THREE.Mesh(new THREE.RingGeometry(.87, 1, 24),
      new THREE.MeshBasicMaterial({color: 0xffd15a, transparent: true, depthWrite: false, side: THREE.DoubleSide}));
    ripple.name = 'wall-knock-ripple';
    ripple.visible = false;
    scene.add(ripple);

    function updateActionFx(dt, realDt, mode) {
      const wrapped = mode === 'sneak'
        ? Stealth.guards.filter(g => g.giftWrapped > 0 && !g.bagged && !g.offstage && g.state !== 'dead') : [];
      for (const gift of gifts) {
        const g = wrapped.shift(), box = gift.box;
        box.visible = !!g;
        if (gift.guard !== g) { gift.guard = g; gift.puff = 0; }
        if (!g) continue;
        box.rotation.y += realDt * 14;
        box.position.set(g.x, .62 + Math.sin(box.rotation.y) * .04, g.y);
        if (dt > 0 && (gift.puff -= dt) <= 0) {
          window.FX?.spawn?.('burst', {x: g.x, y: .7, z: g.y}, {size: .32, colors: ['gold']});
          gift.puff = .17;
        }
      }
      ripple.visible = mode === 'sneak' && player.wallKnock > 0;
      if (ripple.visible) {
        const left = Math.min(1, player.wallKnock / .45), wall = player.wall;
        ripple.position.set(wall ? player.x - wall.nx * .22 : player.x, 1.15, wall ? player.y - wall.ny * .22 : player.y);
        ripple.rotation.set(wall ? 0 : -Math.PI / 2, wall ? Math.atan2(wall.nx, wall.ny) : 0, 0);
        ripple.scale.setScalar(.15 + (1 - left) * .97);
        ripple.material.opacity = left * .85;
      }
    }
    function update(dt, realDt, ctx) {
      updateTells(); updateGhosts(dt);
      updateActionFx(dt, realDt, ctx.mode);
      updateBubble(dt, realDt, ctx.mode);
      updateBlood(dt, ctx.health, ctx.mode);
      updateBarrels();
      updateSwing(dt, realDt, ctx.mode);
      if (ctx.mode === 'finale') updateCam(dt, ctx.health);
    }
    return {update, drawCam, stats, settings: S, cam, pools, drips, scorches, tells, ghosts, move, smear: smear.m, sweep: sweep.m, impactRing, bubble, say, resetBubble};
  }
  return {create, SETTINGS};
}());
