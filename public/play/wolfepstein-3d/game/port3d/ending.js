// Task 173: the end of floor 1 (Jamie: "once he's defeated what happens then? ... santa should put
// explosives on the boat then we have a cut scene where he's walking on to the island and the boat
// explodes in the bg"). Task 194 put the charges inside the boss fight, as its third part, on a clock
// (part3.js): this file's own three stand-on-the-ring charges and its 45 s GET OFF THE BOAT run are gone.
// After the Yachtmaster goes down:
//   1. SET THE CHARGES (part3.js, made and run from here): 30 s, four points, Space at each. A dud starts
//      it over. This file gives it the gold arrow's words (guide), the reset and the draw.
//   2. THE ROPE: four armed, and Santa goes over the rail and down a rope. That is Jamie's cutscene: hang it
//      in cutscenes.js on `when: 'trigger', trigger: 'boss:part3_won'` and it plays here; until it's there a
//      short card stands in (ROPE).
//   3. THE SHOT (173's, unchanged): the game takes the camera on the gangway. Santa walks towards it, away
//      from the yacht; behind him it goes up, charge by charge, then the whole hull. He doesn't look back.
//      Fade out, then the stats screen over the burning yacht. Space / Enter / a click skips.
// THE KEYCARD: he still drops it where he falls (a spinning gold card) and walking over it still picks it up,
// but nothing waits on it now: Santa leaves by the rope, not the gangway gate, which stays shut.
// Santa's caption is cutscene 02's own "Ho." until Luke writes the scene (TASKS.md 174).
window.PortEnding = (function () {
  'use strict';
  // The rope escape's stand-in card, until the cutscene is hung on boss:part3_won (cutscenes.js): seconds, words.
  const ROPE = {hold: 2.6, fade: .35, title: 'OVER THE RAIL. DOWN THE ROPE.', note: 'ROPE ESCAPE CUTSCENE GOES HERE'};
  const SHOT = {walk: 1.0, stop: 157.6, boom: 2.2, caption: [3.8, 6.4], title: 6.8, fade: [8.6, 9.4], end: 9.4,
    cam: [165, 2.9, 23.6], look: [146, 2.2, 18], push: .8};
  // [x, z, delay after the first, size]: the four charges first (CHARGE, where part3.js armed them), then the hull
  const CHARGE = {gap: .22, size: 5};
  const HULL = [[137, 28, .95, 7], [136, 40, 1.2, 8], [131, 18, 1.4, 9], [140, 47, 1.65, 7]];

  function create(THREE, scene, opts) {
    const {def, player, combat, flags, setFlag, say, sfx, world, cameraRig, save, kill} = opts;
    const g = combat.boss;
    const gate = (def.locks || []).find(k => k.needs === 'keycard');
    if (!g || !gate || def.id !== 'floor1_yacht') {
      return {enabled: false, update() {}, guide() { return null; }, reset() {}, draw() {}, lockText() { return ''; }, key() { return false; },
        shot: c => c, part3: null, charges: [], get cutscene() { return false; }, get showing() { return false; }, get finished() { return false; }};
    }
    g.dropsCard = true;   // combat.js: the keycard is a pickup, not a flag on the KO
    const root = new THREE.Group(); scene.add(root);
    const exit = {x: 158.5, y: gate.y + .5};

    // the gate stays shut once he's down, keycard or not: Santa leaves by the rope (task 194)
    const passDoor = world.passDoor;
    world.passDoor = (x, y, opts) => (x === gate.x && y === gate.y && flags.has('boss_down')) ? false : passDoor(x, y, opts);

    function label(text, color) {
      const cv = document.createElement('canvas'); cv.width = 512; cv.height = 64; const c = cv.getContext('2d');
      c.font = 'bold 40px monospace'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.lineWidth = 8; c.strokeStyle = '#000'; c.strokeText(text, 256, 32); c.fillStyle = color; c.fillText(text, 256, 32);
      const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
      const s = new THREE.Sprite(new THREE.SpriteMaterial({map: t, depthTest: false, transparent: true}));
      s.scale.set(1.6, .2, 1); s.renderOrder = 10; return s;
    }
    function radial(stops) {
      const cv = document.createElement('canvas'); cv.width = cv.height = 64; const c = cv.getContext('2d');
      const gr = c.createRadialGradient(32, 32, 0, 32, 32, 32);
      stops.forEach(([at, col]) => gr.addColorStop(at, col));
      c.fillStyle = gr; c.fillRect(0, 0, 64, 64);
      const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
    }
    const glowTex = radial([[0, 'rgba(255,240,170,1)'], [.4, 'rgba(255,190,60,.5)'], [1, 'rgba(255,160,0,0)']]);
    const fireTex = radial([[0, 'rgba(255,255,220,1)'], [.25, 'rgba(255,200,80,1)'], [.6, 'rgba(240,90,20,.7)'], [1, 'rgba(120,20,0,0)']]);
    const smokeTex = radial([[0, 'rgba(40,36,34,.85)'], [.6, 'rgba(30,28,28,.45)'], [1, 'rgba(20,20,20,0)']]);

    // ---- 1. the keycard
    const card = new THREE.Group(); card.visible = false; root.add(card);
    card.add(new THREE.Mesh(new THREE.BoxGeometry(.42, .27, .02), new THREE.MeshStandardMaterial({color: 0xe2b544, metalness: .7, roughness: .3, emissive: 0x4a3410})));
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(.42, .05, .025), new THREE.MeshBasicMaterial({color: 0x111111})); stripe.position.y = .06; card.add(stripe);
    const cardGlow = new THREE.Sprite(new THREE.SpriteMaterial({map: glowTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true}));
    cardGlow.scale.set(1.3, 1.3, 1); card.add(cardGlow);
    const cardTag = label('KEYCARD', '#ffe08a'); cardTag.position.y = .55; card.add(cardTag);
    let cardAt = null;

    // ---- 2. the charges: the fight's third part (part3.js). Its points are this file's `charges` (sprites3d.js
    // dresses each one's .bomb as Luke's C4), and its win is the hand-off to the rope and the shot.
    const part3 = window.PortPart3 ? PortPart3.create(THREE, scene, {...opts, root, onWon: startRope}) : null;
    const charges = part3 ? part3.markers : [];
    let clock = 0, rope = null;

    // ---- 3. the shot: its own camera, fireballs, smoke, one firelight (made now: a light added mid-game recompiles every shader)
    const cam = new THREE.PerspectiveCamera(48, 16 / 9, .1, 900);
    const fireLight = new THREE.PointLight(0xff8a30, 0, 60, 1.6); fireLight.position.set(136, 7, 24); root.add(fireLight);
    const fill = new THREE.PointLight(0xffe2c4, 0, 14, 2); fill.position.set(161.5, 2.6, 22); root.add(fill);   // Santa's face, towards the camera
    const fireballs = [], smoke = [], burners = [];
    let cut = null, shown = false, lastReal = performance.now();
    // Playtest 8 (the Yachtmaster recording, 04:56 -> 05:04: a button after FLOOR 1 CLEAR put Santa back in SET THE
    // CHARGES). The floor is finished ONE WAY: set as the ending itself sets floor_clear (the video's path and the
    // shot's). From here no load (L, the pad's B), checkpoint, death or CONTINUE brings Part 3 back: reset() keeps it
    // finished, key() keeps the keys off sack.js's load, and the browser save (the Part 3 checkpoint, which the
    // difficulty card's CONTINUE would hand straight back) is cleared so the next run is a clean one.
    let finished = false;
    function finish() {
      finished = true; shown = true; rope = null; card.visible = false;
      for (const c of charges) c.pad.visible = false;
      if (part3 && part3.finish) part3.finish();
      // a restore takes the flags back to the checkpoint's: these go back quietly (no flag event: no call, no video, no chime)
      for (const f of ['boss_down', 'charges_set', 'floor_clear']) if (!flags.has(f)) flags.add(f);
      player.moving = false;
      try { if (typeof Saves !== 'undefined' && Saves.clear) Saves.clear(); } catch (e) { /* storage blocked */ }
    }
    function blast(x, z, size) {
      for (let i = 0; i < 3; i++) {
        const s = new THREE.Sprite(new THREE.SpriteMaterial({map: fireTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true}));
        s.position.set(x + (Math.random() - .5) * 1.5, 1.5 + i * 1.2, z + (Math.random() - .5) * 1.5); root.add(s);
        fireballs.push({s, size: size * (1 - i * .2), t: -i * .08, life: 2.4 + Math.random()});
      }
      for (let i = 0; i < 6; i++) {
        const s = new THREE.Sprite(new THREE.SpriteMaterial({map: smokeTex, depthWrite: false, transparent: true, opacity: 0}));
        s.position.set(x + (Math.random() - .5) * 2, 2, z + (Math.random() - .5) * 2); root.add(s);
        smoke.push({s, t: -.4 - Math.random() * .6, vy: 1.2 + Math.random(), size: size * .6});
      }
      for (let i = 0; i < 4; i++) {   // and it keeps burning, behind the stats too
        const s = new THREE.Sprite(new THREE.SpriteMaterial({map: fireTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0}));
        const bx = x + (Math.random() - .5) * 3, bz = z + (Math.random() - .5) * 3; root.add(s);
        burners.push({s, x: bx, z: bz, size: size * (.35 + Math.random() * .25), t: -.6 - Math.random() * .8, seed: Math.random() * 10});
      }
      if (window.FX) {
        FX.spawn('fire', {x, y: 0, z}, {radius: size * .25, height: size * .5, burn: 9});
        FX.spawn('burst', {x, y: 1.5, z}, {colors: ['red', 'gold', 'white'], size: 3});
      }
      sfx.boom && sfx.boom();
      cut.shake = Math.max(cut.shake, .35);
    }
    function updateBlasts(dt) {
      for (const f of fireballs) {
        f.t += dt; const k = Math.max(0, f.t);
        const grow = Math.min(1, k / .45), fade = Math.max(0, 1 - Math.max(0, k - .5) / (f.life - .5));
        f.s.scale.setScalar(f.size * (.3 + .7 * grow) * (1 + k * .15)); f.s.material.opacity = f.t < 0 ? 0 : fade;
        f.s.position.y += dt * .8;
      }
      for (const b of burners) {
        b.t += dt; if (b.t < 0) continue;
        const f = .8 + .2 * Math.sin(clock * 9 + b.seed) + .1 * Math.sin(clock * 23 + b.seed * 3);
        b.s.material.opacity = Math.min(.9, b.t) * f;
        b.s.scale.set(b.size * .8 * f, b.size * 1.3 * f, 1); b.s.position.set(b.x, b.size * .5, b.z);
      }
      for (const s of smoke) {
        s.t += dt; if (s.t < 0) continue;
        s.s.position.y += s.vy * dt; s.s.position.x -= dt * .6;
        s.s.scale.setScalar(s.size * (1 + s.t * .5)); s.s.material.opacity = Math.min(.8, s.t * .8) * Math.max(0, 1 - s.t / 14);
      }
    }

    // ---- per frame
    function update(dt, paused) {
      const real = performance.now(), rdt = Math.min(.1, (real - lastReal) / 1000); lastReal = real;
      clock += dt;
      if (cut) { updateShot(dt); return; }
      if (rope) {   // the rope escape: the cutscene if one's hung on boss:part3_won (the game's paused under it), else the card
        if (paused) { rope.scene = true; return; }
        rope.t += rdt;
        if (rope.scene || rope.t >= ROPE.hold) startShot();
        return;
      }
      if (part3) part3.update(dt, paused);
      if (paused) return;
      // the keycard, where he fell: a pickup, and nothing waits on it
      if (flags.has('boss_down') && !flags.has('keycard')) {
        if (!cardAt) cardAt = {x: g.x, y: g.y};
        card.visible = true;
        card.position.set(cardAt.x, .6 + Math.sin(clock * 3) * .08, cardAt.y); card.rotation.y = clock * 2.5;
        if (Math.hypot(player.x - cardAt.x, player.y - cardAt.y) < .9) {
          setFlag('keycard'); card.visible = false;
          if (sfx.intel) sfx.intel(); else if (sfx.tick) sfx.tick();
        }
      } else card.visible = false;
    }

    // part3.js: four armed and the slow-mo's over. When the ending video cutscene is active in the manifest,
    // skip the redundant in-engine rope card + walk-off shot (the video shows the rope, dinghy, and yacht going up)
    // and trigger floor_clear straight into videos.js's 'ending' slot. Otherwise fall back to the in-engine staging.
    function startRope() {
      if (window.PortVideos && PortVideos.has('ending')) {
        shown = true; card.visible = false;
        for (const c of charges) c.pad.visible = false;
        if (document.pointerLockElement) document.exitPointerLock();
        player.moving = false;
        if (!flags.has('floor_clear')) setFlag('floor_clear');
        finish();
        return;
      }
      rope = {t: 0, scene: typeof Elfcom !== 'undefined' && Elfcom.active};
      shown = true; card.visible = false;
      if (document.pointerLockElement) document.exitPointerLock();
    }
    function startShot() {
      rope = null;
      // the blasts: each charge where it was armed, then the hull
      const blasts = charges.map((c, i) => [c.x, c.y, i * CHARGE.gap, CHARGE.size]).concat(HULL);
      player.x = gate.x + 1.8; player.y = gate.y + .5;   // off the rope and on the gangway, walking away
      cut = {t: 0, shake: 0, fired: 0, from: player.x, blasts};
      shown = true;
      for (const c of charges) c.pad.visible = false;
      cameraRig.firstPerson.visible = false;   // the arms and the shotgun ride on it
      if (document.pointerLockElement) document.exitPointerLock();
    }
    function updateShot(dt) {
      cut.t += dt;
      const t = cut.t;
      // Santa walks the gangway towards the camera and away from the yacht
      if (t < SHOT.end) {
        player.angle = 0;
        player.x = Math.min(SHOT.stop, player.x + SHOT.walk * dt);
        player.y += (gate.y + .5 - player.y) * Math.min(1, dt * 2);
        player.moving = player.x < SHOT.stop;
      }
      fill.intensity = 5 * Math.min(1, t / .5);
      // the blasts
      const k = t - SHOT.boom;
      while (cut.fired < cut.blasts.length && k >= cut.blasts[cut.fired][2]) { const [x, z, , size] = cut.blasts[cut.fired++]; blast(x, z, size); }
      if (k > 0) fireLight.intensity = Math.max(60, 400 * Math.exp(-k * 1.2)) * (.85 + Math.random() * .3);
      updateBlasts(dt);
      cut.shake = Math.max(0, cut.shake - dt * .6);
      if (t >= SHOT.end && !flags.has('floor_clear')) { player.moving = false; setFlag('floor_clear'); }
      if (t >= SHOT.end && !finished) finish();
    }
    // the camera for the shot (and behind the stats after it); main: the game's, for its aspect
    function shot(main) {
      if (!cut) return main;
      const t = cut.t, [cx, cy, cz] = SHOT.cam, [lx, ly, lz] = SHOT.look, push = Math.min(1, t / SHOT.end) * SHOT.push;
      cam.aspect = main.aspect; cam.updateProjectionMatrix();
      const sh = cut.shake;
      cam.position.set(cx - push + (Math.random() - .5) * sh, cy + (Math.random() - .5) * sh * .6, cz - push * .3 + (Math.random() - .5) * sh);
      cam.lookAt(lx, ly, lz);
      return cam;
    }
    function key(e) {   // skip the rope card, then the shot
      // FLOOR 1 CLEAR owns the keys (Playtest 8). index.html's own floor_clear block is the last thing in its handler:
      // sack.js's L (load the browser save), the Elfcom's C and the pause's Esc are all asked before it, and L put Santa
      // back at the Part 3 checkpoint. This is asked before all of them. R / Enter / Space go on to index.html (a clean
      // new run); a browser shortcut stays the browser's; nothing else reaches the game.
      if (finished || flags.has('floor_clear')) {
        if (e.code !== 'KeyL' && (e.ctrlKey || e.metaKey || e.altKey || /^F\d+$/.test(e.code || ''))) return false;
        return !['KeyR', 'Enter', 'NumpadEnter', 'Space'].includes(e.code);
      }
      if (rope) { if (!e.repeat && ['Space', 'Enter', 'Escape'].includes(e.code) && rope.t > .4) rope.t = ROPE.hold; return true; }
      if (!cut || cut.t >= SHOT.end) return false;
      if (['Space', 'Enter', 'Escape'].includes(e.code)) { cut.t = Math.max(cut.t, SHOT.fade[0]); while (cut.fired < cut.blasts.length) { const [x, z, , size] = cut.blasts[cut.fired++]; blast(x, z, size); } }
      return true;
    }
    // Which words a prompt uses: the pad's while it is on (gamepad.js's own pick, PortGamepad.k, when it has one).
    const padOn = () => !!(window.PortGamepad && PortGamepad.enabled);
    const keyWord = (kb, pad) => (window.PortGamepad && PortGamepad.k ? PortGamepad.k(kb, pad) : padOn() ? pad : kb);
    function draw(ctx, w, h) {
      if (part3 && !cut && !rope) part3.draw(ctx, w, h);
      if (rope && !rope.scene) {   // the stand-in card for the rope escape
        const fs = Math.max(14, Math.floor(h / 26)), a = Math.min(1, rope.t / ROPE.fade);
        ctx.save();
        ctx.fillStyle = `rgba(0,0,0,${a})`; ctx.fillRect(0, 0, w, h);
        ctx.globalAlpha = a; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        if (window.PortFrontend && PortFrontend.drawDoomText) {
          PortFrontend.drawDoomText(ctx, ROPE.title, w / 2, h * .46, fs * 2.1, {maxWidth: w - 40, letterSpacing: .05});
        } else {
          ctx.font = `bold ${Math.floor(fs * 1.6)}px monospace`; ctx.fillStyle = '#ffe08a'; ctx.fillText(ROPE.title, w / 2, h * .46, w - 40);
        }
        ctx.font = `${Math.floor(fs * .6)}px monospace`; ctx.fillStyle = 'rgba(255,255,255,.4)';
        if (document.body.classList.contains('debug')) ctx.fillText(ROPE.note, w / 2, h * .46 + fs * 1.8, w - 40);   // the stand-in's note is for us (#debug), not for a player
        ctx.textAlign = 'right'; ctx.fillText(keyWord('SPACE · SKIP', 'A · SKIP'), w - 12, h - fs);
        ctx.restore();
      }
      if (!cut) return;
      const t = cut.t, fs = Math.max(14, Math.floor(h / 26));
      const bar = h * .11 * Math.min(1, t / .6);
      ctx.save();
      ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w, bar); ctx.fillRect(0, h - bar, w, bar);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      if (t > SHOT.caption[0] && t < SHOT.caption[1]) {
        ctx.font = `bold ${fs}px monospace`; ctx.fillStyle = '#f2e6c4';
        ctx.fillText('SANTA:  Ho.', w / 2, h - bar / 2, w - 20);
      }
      if (t > SHOT.title) {
        const a = Math.min(1, (t - SHOT.title) / .6);
        const clr = String(def.name || 'FLOOR 1').toUpperCase() + ' · CLEAR';
        ctx.globalAlpha = a;
        if (window.PortFrontend && PortFrontend.drawDoomText) {
          PortFrontend.drawDoomText(ctx, clr, w / 2, bar / 2, fs * 1.65, {maxWidth: w - 20, letterSpacing: .05});
        } else {
          ctx.font = `bold ${Math.floor(fs * 1.3)}px monospace`; ctx.fillStyle = '#ffe08a';
          ctx.fillText(clr, w / 2, bar / 2, w - 20);
        }
        ctx.globalAlpha = 1;
      }
      const [f0, f1] = SHOT.fade;
      if (t > f0) { ctx.fillStyle = `rgba(0,0,0,${Math.min(.55, (t - f0) / (f1 - f0) * .55)})`; ctx.fillRect(0, 0, w, h); }
      if (t < SHOT.fade[0]) { ctx.font = `${Math.floor(fs * .6)}px monospace`; ctx.fillStyle = 'rgba(255,255,255,.45)'; ctx.textAlign = 'right'; ctx.fillText(keyWord('SPACE · SKIP', 'A · SKIP'), w - 12, h - bar / 2); }
      ctx.restore();
    }

    // the gold arrow's words and target (fps.js draws them): Part 3's, from the boss's fall to the last charge
    function guide() {
      if (!flags.has('boss_down') || cut || rope) return null;
      return part3 ? part3.guide() : null;
    }
    // what the gate says in first person (index.html's Space): it's not the way out any more
    function lockText(door) {
      if (!door || door.x !== gate.x || door.y !== gate.y) return '';
      return flags.has('boss_down') ? 'NOT THAT WAY. THE CHARGES, THEN THE ROPE.' : gate.text;
    }
    // every way back: the charges come out again and Part 3 starts over (part3.js); not once the shot's running,
    // and never once the floor is cleared (finish(): it stays finished, whatever was restored under it)
    function reset() {
      if (finished) { finish(); return; }
      if (cut) return;
      rope = null; shown = false;
      flags.delete('charges_set');
      if (part3) part3.reset();
      if (!flags.has('boss_down')) cardAt = null;
    }
    return {enabled: true, update, guide, reset, draw, key, shot, lockText, part3, charges, gate, ROPE,
      get cutscene() { return (!!cut && cut.t < SHOT.end) || !!rope; }, get showing() { return shown; }, get rope() { return rope ? rope.t : null; },
      get finished() { return finished; },
      get timer() { return part3 ? part3.timer : 0; }, get t() { return cut ? cut.t : 0; }};
  }
  return {create};
}());
