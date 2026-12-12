// Task 194: the boss fight's third part (Jamie, 2026-11-12: "Santa has 30 seconds to place the charges, four
// spots around the final boss map area; he runs and presses Space to place each charge, much to the dismay of
// Jellybeans. Before Santa escapes down the rope, which we have as a cutscene.").
//
//   boss.js says boss:part2_won (the chopper's coming down). Once it's down, the Yachtmaster is out and any
//   cutscene hung on boss_down is over, Part 3 starts: a card (SET THE CHARGES), then the clock. Four charge
//   points round the sun deck, each a gold ring and a beam with its name and distance, a gold breadcrumb from
//   Santa to the nearest one, the gold arrow at the top (fps.js, through ending.js's guide). Run to each and hold
//   Space until it arms, or release in the gold window to arm it early for bonus points. Jellybeans objects on the radio the whole way
//   (dialogue.js `part3`; drawn here in the Elfcom's colours with her Elfcom portrait, and it never stops play:
//   an Elfcom call would pause the clock).
//   The clock runs out short of four: the charges are a dud, and Part 3 starts over from its checkpoint.
//   Four armed: slow-mo on the last press, the fuse, and ending.js takes it from there (the rope, the yacht).
//
// Played from the overhead camera (PART3.view), like the fight before it: boss.js's `overhead` getter is wrapped
// from here so index.html and fps.js keep the view they had for the fight.
//
// Events, as window CustomEvents and Elfcom triggers (the same two ways boss.js's go out), for cutscenes:
//   boss:part3_start (n = the attempt), boss:charge_armed (n = 1..4, also boss:charge_armed:n),
//   boss:part3_fail (n = the attempt), boss:part3_won (n = 4; its Elfcom trigger fires when the slow-mo is over,
//   so a scene hung on it, the rope escape, plays between the last press and the yacht going up).
// For the minimap (task 191): PortPart3.points, and Port3D.ending.part3.points / Port3D.part3.points, a plain
// list of {id, name, x, y, done}.
window.PortPart3 = (function () {
  'use strict';
  const PART3 = {
    time: {easy: 30, normal: 26, hard: 22},   // seconds, by Saves.difficulty().level (Nice / Naughty / Court)
    hold: .65,             // sustained hold arms normally
    timing: {open: .24, close: .42, retry: .25, feedback: .65, bonus: 100},
    reach: 1.3,            // tiles from a point's centre
    card: [2.4, 1.2],      // seconds the card holds before the clock starts: the first time, a retry
    slowmo: 1.5,           // real seconds of slow-mo on the last press (play.js runs the world at .3)
    wonHold: 1.9,          // real seconds from the last press to the hand-off (ending.js)
    failHold: 2.6,         // real seconds on the dud before it starts over
    start: [136.5, 15.5],  // where a retry (and the checkpoint) stands him
    view: 'overhead',      // 'overhead' | 'asis' (whatever view the game is in after the fight)
    zoom: [.6, .95],       // the overhead camera's: during the run (smaller sees more deck), the push on the last press
    bounds: [121, 4, 152, 33],   // tiles the routes are searched in: the sun deck
    crumbs: {n: 40, gap: .7, every: .2, color: 0xffcc33},
    objections: [.05, .3, .55, .78],   // Jellybeans objects when this much of the clock has gone
    // Playtest 2 (16:30-18:40): tighter radio. A line types faster and clears sooner, one waits at most, and an objection
    // never steps on an armed line (gap: seconds after an urgent line before she objects again; a missed objection is
    // dropped, not stacked, so what she says is about now). Was {min: 2.4, cps: 42, after: 1.2, queue: 2}.
    radio: {min: 1.8, cps: 54, after: .7, queue: 1, gap: 1.6},
    // Playtest 2: punchier charge spots. next: the nearest one still to arm (the one the arrow and crumbs go to) is drawn
    // this much bigger, pulsing at `pulse`, its beam `beam` times taller and bright; the others sit back at `other`.
    // In reach its ring goes white-hot. armed: seconds of the shock ring as a charge goes on; stamp: seconds of
    // CHARGE n/4 big on screen.
    look: {next: 1.35, other: .8, pulse: 7, beam: 1.7, armed: .55, stamp: 1.1},
    // Four structural spots, the deck's corners: off the grid's crates, boss.js's supply crates, waves.js's
    // present stacks, the hot tub and the milk-and-cookies tray. In code, not in the grid.
    points: [
      {id: 'helipad', name: 'HELIPAD EDGE', x: 141.5, y: 9.5},
      {id: 'hot_tub', name: 'HOT TUB HEATER', x: 129.5, y: 11.5},
      {id: 'fuel', name: 'FUEL LINE', x: 126.5, y: 21.5},
      {id: 'stairs', name: 'STAIR HEAD', x: 148.5, y: 30.5},
    ],
  };
  // What Jellybeans says if dialogue.js has no `part3` (it does: the words live there, for Luke and Jamie).
  const FALLBACK = {object: [['jellybeans', 'Charges? Santa. No.']], armed: [['jellybeans', "That's ONE."], ['jellybeans', "That's TWO."], ['jellybeans', "That's THREE."], ['jellybeans', "That's FOUR."]],
    fail: [['jellybeans', 'A dud. Again.']], won: [['jellybeans', 'Oh no.']]};
  const live = {points: PART3.points.map(p => ({...p, done: false}))};   // before the game is up: the spots, none armed

  function create(THREE, scene, opts) {
    const {player, flags, setFlag, world, cameraRig} = opts;
    const sfx = opts.sfx || {};
    const play = (name, ...a) => { if (sfx[name]) sfx[name](...a); };
    const root = new THREE.Group(); (opts.root || scene).add(root);
    const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
    const lines = () => (typeof Dialogue !== 'undefined' && Dialogue.part3) || FALLBACK;   // a const global, not on window
    const level = () => (window.Stealth && Stealth.difficulty) || (window.Saves && Saves.difficulty().level) || 'normal';

    // ---- state
    let stage = 'idle';   // idle | card | run | won | fail | done
    let pending = false, attempts = 0, timer = 0, total = PART3.time.normal, stageT = 0, clock = 0, last = performance.now();
    let beepAt = 0, objN = 0, armedN = 0, space = false, near = null, zoom = 1, fuseT = 0, hooked = false, routeT = 0, route = [], stamp = null;
    let pressPending = false, arming = null, armFeedback = null, retryT = 0, attemptBonus = 0;
    // Playtest 8: `closed` is the floor cleared (ending.js's finish()): one way, nothing starts Part 3 again.
    // `tickT` is the second tick's timeout under ten seconds: it goes with everything else on a reset, a dud or a win.
    let closed = false, tickT = 0, held = false, part2VideoDone = false;   // held: paused, or Santa going down (update())
    const events = [];
    const gold = '#ffe08a', red = '#ff8063';

    function emit(name, n, elf = true) {
      const detail = {name, n: n == null ? null : n, t: clock, left: Math.max(0, timer)};
      events.push(detail);
      try { window.dispatchEvent(new CustomEvent(name, {detail})); } catch (e) { /* no CustomEvent */ }
      if (elf && typeof Elfcom !== 'undefined') { Elfcom.event('trigger', name); if (n != null) Elfcom.event('trigger', name + ':' + n); }
      if (opts.onEvent) opts.onEvent(name, detail);
    }

    // =====================================================================================================
    // LOOKS: a point is a gold ring, a ring that fills while Space is held, a ripple, a beam, its name; once
    // armed, the charge (ending.js's red present; sprites3d.js swaps in Luke's C4) under a blinking red LED.
    // =====================================================================================================
    function radial(stops) {
      const cv = document.createElement('canvas'); cv.width = cv.height = 64; const c = cv.getContext('2d');
      const gr = c.createRadialGradient(32, 32, 0, 32, 32, 32);
      stops.forEach(([at, col]) => gr.addColorStop(at, col));
      c.fillStyle = gr; c.fillRect(0, 0, 64, 64);
      const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
    }
    function label(text, color) {
      const cv = document.createElement('canvas'); cv.width = 512; cv.height = 64; const c = cv.getContext('2d');
      c.font = 'bold 40px monospace'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.lineWidth = 8; c.strokeStyle = '#000'; c.strokeText(text, 256, 32); c.fillStyle = color; c.fillText(text, 256, 32);
      const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
      const s = new THREE.Sprite(new THREE.SpriteMaterial({map: t, depthTest: false, transparent: true}));
      s.scale.set(2.2, .275, 1); s.renderOrder = 10; return s;
    }
    const glowTex = radial([[0, 'rgba(255,240,170,1)'], [.4, 'rgba(255,190,60,.5)'], [1, 'rgba(255,160,0,0)']]);
    const beamTex = (() => {   // bright at the deck, gone at the top
      const cv = document.createElement('canvas'); cv.width = 4; cv.height = 64; const c = cv.getContext('2d');
      const gr = c.createLinearGradient(0, 64, 0, 0); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = gr; c.fillRect(0, 0, 4, 64);
      const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
    })();
    const SEGS = 40;
    const ringGeo = new THREE.RingGeometry(.56, .82, SEGS); ringGeo.rotateX(-Math.PI / 2);
    const rippleGeo = new THREE.RingGeometry(.9, 1, SEGS); rippleGeo.rotateX(-Math.PI / 2);
    const beamGeo = new THREE.CylinderGeometry(.16, .34, 3.4, 12, 1, true); beamGeo.translate(0, 1.7, 0);
    const bombGeo = new THREE.BoxGeometry(.42, .34, .42), bombMat = new THREE.MeshStandardMaterial({color: 0x9a1b28, roughness: .6});
    const wireMat = new THREE.MeshBasicMaterial({color: 0x222222});
    const flat = (color, opacity) => new THREE.MeshBasicMaterial({color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, fog: false});
    const points = PART3.points.map(p => {
      const pad = new THREE.Group(); pad.position.set(p.x, 0, p.y); pad.visible = false; root.add(pad);
      const ring = new THREE.Mesh(ringGeo, flat(0xffe066, .9)); ring.position.y = .04; ring.renderOrder = 3; pad.add(ring);
      const fillGeo = new THREE.RingGeometry(.2, .58, SEGS); fillGeo.rotateX(-Math.PI / 2);   // its own: the draw range is the hold
      const fill = new THREE.Mesh(fillGeo, flat(0xff5a3a, .85)); fill.position.y = .05; fill.renderOrder = 3; fill.visible = false; pad.add(fill);
      const ripple = new THREE.Mesh(rippleGeo, flat(0xffd04a, 0)); ripple.position.y = .035; ripple.renderOrder = 3; pad.add(ripple);
      const beam = new THREE.Mesh(beamGeo, new THREE.MeshBasicMaterial({map: beamTex, color: 0xffc23a, transparent: true, opacity: .5, depthWrite: false,
        side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false}));
      beam.renderOrder = 4; pad.add(beam);
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({map: glowTex, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, transparent: true, fog: false}));
      glow.scale.set(2.4, 2.4, 1); glow.position.y = .5; glow.renderOrder = 9; pad.add(glow);
      const tag = label(p.name, '#ffe08a'); tag.position.y = 2.1; tag.visible = false; pad.add(tag);   // first person only (pose)
      const bomb = new THREE.Group(); bomb.visible = false; pad.add(bomb);
      const box = new THREE.Mesh(bombGeo, bombMat); box.position.y = .17; bomb.add(box);
      const wire = new THREE.Mesh(new THREE.BoxGeometry(.44, .04, .06), wireMat); wire.position.y = .3; bomb.add(wire);
      const led = new THREE.Sprite(new THREE.SpriteMaterial({map: glowTex, color: 0xff2020, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, transparent: true}));
      led.scale.set(.9, .9, 1); led.position.y = .5; led.renderOrder = 11; led.visible = false; pad.add(led);
      return {...p, home: {x: p.x, y: p.y}, pad, ring, fill, ripple, beam, glow, tag, bomb, led, done: false, hold: 0};
    });
    // the breadcrumb: gold dots on the deck from Santa to the nearest point still to arm
    const crumbGeo = new THREE.CircleGeometry(.1, 10); crumbGeo.rotateX(-Math.PI / 2);
    const crumbs = [];
    for (let i = 0; i < PART3.crumbs.n; i++) {
      const m = new THREE.Mesh(crumbGeo, flat(PART3.crumbs.color, .8));
      m.renderOrder = 3; m.visible = false; m.frustumCulled = false; root.add(m); crumbs.push(m);
    }

    // =====================================================================================================
    // ROUTES: the shortest walk over the deck's tiles (8 ways, no cut corners), by what Santa can stand on
    // right now (world.canOccupy: the grid, the crates, the present stacks). The breadcrumb and the path check.
    // =====================================================================================================
    const [bx0, by0, bx1, by1] = PART3.bounds, GW = bx1 - bx0 + 1, GH = by1 - by0 + 1;
    const cost = new Float32Array(GW * GH), prev = new Int32Array(GW * GH);
    const free = (tx, ty) => tx >= bx0 && ty >= by0 && tx <= bx1 && ty <= by1 && world.canOccupy(tx + .5, ty + .5, .3);
    const NB = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2]];
    // every tile's walking distance from (sx, sy); the tile under the start counts even if he's squeezed against something
    function flood(sx, sy) {
      cost.fill(Infinity); prev.fill(-1);
      const tx = Math.floor(sx), ty = Math.floor(sy);
      if (tx < bx0 || ty < by0 || tx > bx1 || ty > by1) return false;
      const open = [(ty - by0) * GW + tx - bx0]; cost[open[0]] = 0;
      while (open.length) {
        let bi = 0; for (let i = 1; i < open.length; i++) if (cost[open[i]] < cost[open[bi]]) bi = i;
        const c = open[bi]; open[bi] = open[open.length - 1]; open.pop();
        const cx = c % GW + bx0, cy = (c - c % GW) / GW + by0;
        for (const [dx, dy, w] of NB) {
          const nx = cx + dx, ny = cy + dy;
          if (!free(nx, ny) || (dx && dy && (!free(cx + dx, cy) || !free(cx, cy + dy)))) continue;
          const n = (ny - by0) * GW + nx - bx0, k = cost[c] + w;
          if (k < cost[n] - 1e-6) { if (cost[n] === Infinity) open.push(n); cost[n] = k; prev[n] = c; }
        }
      }
      return true;
    }
    const steps = (x, y) => { const tx = Math.floor(x), ty = Math.floor(y); return tx < bx0 || ty < by0 || tx > bx1 || ty > by1 ? Infinity : cost[(ty - by0) * GW + tx - bx0]; };
    // after flood(from): the walk to (x, y), as points from Santa to it; [] if there's no way
    function trace(x, y, from) {
      if (steps(x, y) === Infinity) return [];
      const out = [[x, y]];
      for (let c = prev[(Math.floor(y) - by0) * GW + Math.floor(x) - bx0]; c !== -1 && prev[c] !== -1; c = prev[c]) out.push([c % GW + bx0 + .5, (c - c % GW) / GW + by0 + .5]);
      out.push([from.x, from.y]);
      return out.reverse();
    }
    // is there a walk from `from` (Santa by default) to every point: [{id, name, ok, steps}]
    function reachable(from = player) {
      flood(from.x, from.y);
      return points.map(p => ({id: p.id, name: p.name, x: p.x, y: p.y, ok: steps(p.x, p.y) < Infinity && world.canOccupy(p.x, p.y, .3), steps: Math.round(steps(p.x, p.y) * 10) / 10}));
    }
    // Nothing may block a point: one that can't be stood on or walked to (a crate's come back on it, a wall of
    // presents never came down) moves to the nearest tile that can, and goes home again when the way is clear.
    function settle() {
      flood(player.x, player.y);
      for (const p of points) {
        p.x = p.home.x; p.y = p.home.y;
        if (steps(p.x, p.y) === Infinity || !world.canOccupy(p.x, p.y, .3)) {
          let best = null, bd = Infinity;
          for (let ty = by0; ty <= by1; ty++) for (let tx = bx0; tx <= bx1; tx++) {
            const d = dist(tx + .5, ty + .5, p.home.x, p.home.y);
            if (d < bd && steps(tx + .5, ty + .5) < Infinity && !points.some(q => q !== p && dist(q.x, q.y, tx + .5, ty + .5) < 3)) { bd = d; best = [tx + .5, ty + .5]; }
          }
          if (best) { p.x = best[0]; p.y = best[1]; }
        }
        p.pad.position.set(p.x, 0, p.y);
      }
    }
    const nearest = () => points.filter(p => !p.done).reduce((a, p) => !a || dist(p.x, p.y, player.x, player.y) < dist(a.x, a.y, player.x, player.y) ? p : a, null);

    // =====================================================================================================
    // JELLYBEANS, live on the radio. Not an Elfcom call (that would stop the clock): one line at a time in a
    // strip, typed out; an urgent line (a charge armed, the dud, the last one) cuts in over an objection.
    // The VO clip, once recorded, is assets/audio/vo/<clip>_a.mp3, the Elfcom's own naming.
    // =====================================================================================================
    const radio = {cur: null, queue: [], said: [], urgentAt: -9};
    const noClip = new Set();   // her takes that aren't recorded yet (the file's a 404): the typed line stands in, and it isn't fetched again
    const base = window.WE_ASSET_BASE || '';
    function hush() {
      const c = radio.cur;
      if (c && c.audio) {
        if (window.WE && WE.comms && WE.comms.stop) WE.comms.stop(c.audio, false);
        else { try { c.audio.pause(); } catch (e) { /* gone */ } }
      }
      radio.cur = null;
      if (window.Elfcom && Elfcom.spritePause) Elfcom.spritePause('jellybeans');
    }
    function radioSay(line, urgent = false) {
      if (!line || !line[1]) return;
      const item = {who: line[0], text: line[1], vo: line[2] || null, urgent, t: 0, shown: 0, audio: null, ended: false};
      if (urgent) { hush(); radio.queue = radio.queue.filter(q => q.urgent); radio.urgentAt = clock; }
      else if (radio.queue.length >= PART3.radio.queue) return;
      radio.queue.push(item);
    }
    function radioUpdate(dt) {
      if (!radio.cur && radio.queue.length) {
        const c = radio.cur = radio.queue.shift();
        radio.said.push(c.text); play('radio');
        if (c.vo && !noClip.has(c.vo)) {   // (a take that isn't recorded is asked for once a page, not once a retry: no 404 a line, every dud)
          const take = (typeof Cutscenes !== 'undefined' && Cutscenes.take) || 'a';
          const url = base + 'assets/audio/vo/' + c.vo + '_' + take + '.mp3';
          try {
            if (window.WE && WE.comms && WE.comms.play) {
              c.audio = WE.comms.play(url, {
                who: c.who || 'jellybeans',
                radio: true,
                vol: .90,
                onEnded: () => { c.ended = true; },
                onError: () => { c.audio = null; noClip.add(c.vo); },
              });
            } else {
              const a = new Audio(url);
              a.addEventListener('ended', () => { c.ended = true; });
              a.addEventListener('error', () => { c.audio = null; noClip.add(c.vo); });   // not recorded yet: the typed line stands in
              c.audio = a; const p = a.play(); if (p && p.catch) p.catch(() => { c.audio = null; });
            }
          } catch (e) { c.audio = null; }
        }
      }
      const c = radio.cur; if (!c) return;
      c.t += dt;
      const before = Math.floor(c.shown);
      c.shown = Math.min(c.text.length, c.shown + dt * PART3.radio.cps);
      if (!c.audio && Math.floor(c.shown) > before && Math.floor(c.shown) % 4 === 0 && c.shown < c.text.length) play('radioStatic');
      const typed = c.text.length / PART3.radio.cps + PART3.radio.after;
      if (c.audio && !c.ended && c.t < 12) return;   // her take runs to its end
      if (c.t >= Math.max(PART3.radio.min, typed) || (c.audio && c.ended)) hush();
    }
    const pick = (list, i) => (list && list.length ? list[Math.min(i, list.length - 1)] : null);
    const cycle = (list, i) => (list && list.length ? list[i % list.length] : null);

    // =====================================================================================================
    // THE RUN
    // =====================================================================================================
    function clearPoints() {
      armedN = 0; near = null; arming = armFeedback = null; retryT = attemptBonus = 0; pressPending = false;
      for (const p of points) { p.done = false; p.hold = 0; p.boom = 0; p.bomb.visible = false; p.led.visible = false; p.fill.visible = false; p.ring.visible = p.beam.visible = p.glow.visible = p.ripple.visible = true; p.ripple.material.color.setHex(0xffd04a); }
      stamp = null;
    }
    // The checkpoint's mode. level.js's snapshot says 'sneak' from the moment boss_down is set (def.finale.until, from
    // before Part 3 was part of the fight), while index.html keeps floor 1 in 'finale' to the end. So every way back to
    // this checkpoint (R, the pause's restart, a death, L, CONTINUE) put Santa in the SNEAK under the fight's camera: its
    // controls and HUD, no gold arrow, the sneak's death videos and CONTINUE? card. Part 3 is the fight's: 'finale'.
    function fightCheckpoint() {
      try {
        const P3 = window.Port3D, cp = P3 && P3.sack && P3.sack.checkpoint;
        if (!cp || cp.bagId !== 'boss_part3' || !cp.levelState || cp.levelState.mode === 'finale') return;
        cp.levelState.mode = 'finale';   // (sack.js's checkpoint and level.js's own are this one object)
        if (typeof Saves !== 'undefined' && Saves.store) Saves.store(cp);   // and the browser's copy
      } catch (e) { /* never worth the fight */ }
    }
    function begin() {
      if (closed) return;
      clearTimeout(tickT);
      attempts++; stage = 'card'; stageT = 0; pending = false;
      total = timer = PART3.time[level()] || PART3.time.normal; beepAt = Math.ceil(timer); objN = 0;
      clearPoints(); settle(); routeT = 0;
      hush(); radio.queue = [];
      if (!flags.has('boss_part3')) {   // the checkpoint, like take-off was: the flag, then the save (flags travel in the snapshot)
        setFlag('boss_part3');
        let at = PART3.start; if (!world.canOccupy(at[0], at[1], .3)) at = [player.x, player.y];
        if (opts.save) opts.save('boss_part3', at[0], at[1]);
      }
      fightCheckpoint();
      emit('boss:part3_start', attempts);
    }
    function arm(p, perfect) {
      p.done = true; p.hold = 0; armedN++;
      p.ring.visible = p.beam.visible = p.glow.visible = p.tag.visible = p.fill.visible = false; p.bomb.visible = true; p.led.visible = true;
      play('unlocked');   // the beep
      if (window.FX) FX.spawn('burst', {x: p.x, y: .6, z: p.y}, {colors: perfect ? ['white', 'gold'] : ['red', 'gold'], size: perfect ? 1.75 : 1.2});
      if (perfect) {
        if (opts.combat?.stats) {
          opts.combat.stats.score += PART3.timing.bonus;
          attemptBonus += PART3.timing.bonus;
        }
        play('spark');
      }
      // Playtest 2: it lands like a hit. A red shock ring off the charge (the ripple, pose()), a jolt (play.js's hitstop and
      // shake: a short one, the last a heavier one with its camera punch), and CHARGE n/4 big on screen.
      p.boom = PART3.look.armed; p.ripple.visible = true; p.ripple.material.color.setHex(perfect ? 0xffdf72 : 0xff4a2a);
      stamp = {text: armedN >= points.length ? 'ALL FOUR!' : 'CHARGE ' + armedN + '/' + points.length, t: PART3.look.stamp};
      try { const pl = window.Port3D && Port3D.play; if (pl && pl.impact) pl.impact(armedN >= points.length ? 'shiv' : 'jab', {x: p.x, y: p.y}); } catch (e) { /* never worth a frame */ }
      emit('boss:charge_armed', armedN);
      radioSay(pick(lines().armed, armedN - 1), true);
      if (armedN >= points.length) win();
    }
    function win() {
      clearTimeout(tickT);
      stage = 'won'; stageT = 0; fuseT = 0;
      setFlag('charges_set');
      const P3 = window.Port3D;
      if (opts.slowmo) opts.slowmo(PART3.slowmo); else if (P3 && P3.play && P3.play.slow) P3.play.slow(PART3.slowmo);
      play('spark');   // the fuse catches
      emit('boss:part3_won', armedN, false);   // the Elfcom trigger waits for the slow-mo (handOff)
    }
    function fail() {
      clearTimeout(tickT);
      stage = 'fail'; stageT = 0; timer = 0;
      if (attemptBonus) opts.combat.stats.score -= attemptBonus;
      attemptBonus = 0;
      for (const p of points) { p.led.visible = false; p.hold = 0; p.fill.visible = false; }
      play('powerdown'); play('locked');
      emit('boss:part3_fail', attempts);
      radioSay(cycle(lines().fail, attempts - 1), true);
    }
    function restart() {
      const [x, y] = PART3.start;
      if (world.canOccupy(x, y, .3)) { player.x = x; player.y = y; }
      begin();
    }
    function handOff() {
      clearTimeout(tickT);
      stage = 'done';
      for (const p of points) p.pad.visible = false;
      for (const m of crumbs) m.visible = false;
      if (typeof Elfcom !== 'undefined') { Elfcom.event('trigger', 'boss:part3_won'); Elfcom.event('trigger', 'boss:part3_won:' + armedN); }
      if (opts.onWon) opts.onWon();
    }

    // The view: boss.js's `overhead` says so too while Part 3 is on, so index.html's camera, controls and
    // Santa's rig, and fps.js's HUD, carry on as they were for the fight.
    const wantOverhead = () => PART3.view === 'overhead' && stage !== 'done' && flags.has('boss_down') && !flags.has('floor_clear');
    function hookBoss() {
      const P3 = window.Port3D, b = P3 && P3.boss;
      if (hooked || !b) return;
      hooked = true;
      const d = Object.getOwnPropertyDescriptor(b, 'overhead');
      if (!d || !d.get || !d.configurable) return;
      Object.defineProperty(b, 'overhead', {configurable: true, enumerable: d.enumerable, get() { return d.get.call(b) || wantOverhead(); }});
    }
    // Port3D.part3, for the minimap and the self-test. index.html makes a new Port3D object every frame, so the
    // name is put on each one as it's assigned (one accessor on window, instead of a second line in index.html).
    function exportPart3() {
      const d = Object.getOwnPropertyDescriptor(window, 'Port3D');
      if (d && (d.get || !d.configurable)) return;
      let cur = d ? d.value : undefined;
      if (cur && !cur.part3) cur.part3 = api;
      Object.defineProperty(window, 'Port3D', {configurable: true, enumerable: true, get() { return cur; },
        set(v) { if (v && typeof v === 'object' && !('part3' in v)) v.part3 = api; cur = v; }});
    }

    window.addEventListener('boss:part2_won', () => { pending = true; });
    window.addEventListener('keydown', e => {
      if (e.code !== 'Space') return;
      if (!space && !e.repeat) pressPending = true;
      space = true;
    });
    window.addEventListener('keyup', e => { if (e.code === 'Space') space = false; });
    function cancelArm() {
      if (arming) arming.hold = 0;
      arming = null; pressPending = false;
    }
    window.addEventListener('blur', () => { space = false; cancelArm(); });

    // dt: the game's (0 while it's paused; slowed in slow-mo). The card, the dud and the last press run in real time.
    function update(dt, paused) {
      const now = performance.now(), rdt = Math.min(.1, (now - last) / 1000); last = now;
      hookBoss();
      clock += rdt;
      // Santa going down holds it like a pause does: the death's slow-mo is still game time, and a clock that ran out
      // under it was a dud and a restart (a second card, Santa moved) on top of the death's own way back.
      const P3 = window.Port3D, dying = !!(P3 && ((P3.death && P3.death.active) || P3.health <= 0));
      if (dying) paused = true;
      held = !!paused;
      if (!paused) radioUpdate(rdt); else cancelArm();
      const on = !closed && flags.has('boss_down') && !flags.has('floor_clear');
      if (stage !== 'idle' && stage !== 'done' && stage !== 'won' && (!on || flags.has('charges_set'))) reset();   // a load from before the fight
      if (!paused) {
        if (stage === 'idle') {
          if (on && !flags.has('charges_set') && !(typeof Elfcom !== 'undefined' && Elfcom.active)) {
            if (!part2VideoDone && window.PortVideos && PortVideos.has('boss-part2-won')) {
              part2VideoDone = true; stage = 'video';
              PortVideos.play('boss-part2-won').then(() => { stage = 'idle'; begin(); }, () => { stage = 'idle'; begin(); });
            } else begin();
          }
        } else if (stage === 'card') {
          stageT += rdt;
          if (stageT >= PART3.card[attempts > 1 ? 1 : 0]) { stage = 'run'; stageT = 0; play('checkpoint'); }
        } else if (stage === 'run') run(dt);
        else if (stage === 'won') {
          stageT += rdt;
          if ((fuseT -= rdt) <= 0) { fuseT = Math.max(.07, .3 - stageT * .13); play('fusetick'); }   // the fuse, quickening
          if (stageT >= PART3.wonHold) handOff();
        } else if (stage === 'fail') {
          stageT += rdt;
          if (stageT >= PART3.failHold) restart();
        }
      }
      pose(rdt, paused);
    }
    function run(dt) {
      timer -= dt;
      const sec = Math.ceil(timer);
      if (sec !== beepAt && timer > 0) {
        beepAt = sec; play('tick');
        if (timer < 10) { clearTimeout(tickT); tickT = setTimeout(() => { if (stage === 'run' && timer > 0 && !held) play('tick'); }, 150); }   // (not after a dud, a win, a death, a pause or a reset)
      }
      const obj = lines().object || [];
      // her objections: one at a time, never over an armed line; any that came due while she was talking are skipped to the latest
      let due = objN;
      while (due < PART3.objections.length && due < obj.length && 1 - timer / total >= PART3.objections[due]) due++;
      if (due > objN && !radio.cur && !radio.queue.length && clock - radio.urgentAt >= PART3.radio.gap) { radioSay(obj[due - 1]); objN = due; }
      // Catch the contact in gold or stay on the switch for a normal arm.
      if (timer <= 0) { cancelArm(); fail(); return; }
      const p = nearest();
      near = p && dist(p.x, p.y, player.x, player.y) < PART3.reach ? p : null;
      if (arming && arming !== near) cancelArm();
      retryT = Math.max(0, retryT - dt);
      // A press inside the retry beat (after EARLY! / LATE!, .25 s) is kept for as long as Space stays down at the point and
      // starts the hold when the beat is over. It used to be dropped: holding Space then did nothing at all, on the clock,
      // until he let go and pressed again (the self-test's tap-then-hold found it).
      if (pressPending && space && near && !arming) {
        if (retryT <= 0) { arming = near; armFeedback = null; pressPending = false; }
      } else pressPending = false;
      if (arming) {
        if (space) arming.hold = Math.min(PART3.hold, arming.hold + dt);
        if (!space || arming.hold >= PART3.hold) {
          const at = arming.hold, {open, close, retry, feedback} = PART3.timing;
          const perfect = !space && at >= open && at <= close;
          const armed = perfect || at >= PART3.hold;
          const label = perfect ? 'PERFECT!' : armed ? 'ARMED!' : at < open ? 'EARLY!' : 'LATE!';
          armFeedback = {at: at / PART3.hold, label, color: armed ? gold : red, until: clock + feedback};
          if (armed) { arm(arming, perfect); near = null; }
          else {
            retryT = retry;
            play('spark'); play('locked');
            if (window.FX) FX.spawn('burst', {x: arming.x, y: .45, z: arming.y}, {colors: ['red', 'white'], size: .55});
          }
          cancelArm();
          if (stage !== 'run') return;
        }
      }
      // the breadcrumb to the nearest one, now and then
      if ((routeT -= dt) <= 0) {
        routeT = PART3.crumbs.every;
        const to = nearest();
        route = to && flood(player.x, player.y) ? trace(to.x, to.y, player) : [];
      }
    }
    // the markers, the camera and the crumbs, every frame
    function pose(rdt, paused) {
      const show = stage === 'card' || stage === 'run' || stage === 'won' || stage === 'fail' || (pending && stage === 'idle');
      const quick = stage === 'run' && timer < 10, fp = !!cameraRig && cameraRig.active === cameraRig.firstPerson, LK = PART3.look;
      const next = stage === 'card' || stage === 'run' ? nearest() : null;
      if (stamp && (stamp.t -= rdt) <= 0) stamp = null;
      for (const p of points) {
        p.pad.visible = show;
        if (!show) continue;
        if (p.done) {
          const blink = stage === 'won' ? clock % .16 < .08 : clock % (quick ? .3 : .8) < (quick ? .15 : .4);
          p.led.visible = stage !== 'fail'; p.led.material.opacity = blink ? 1 : .2;
          // the shock ring as it went on (arm())
          if (p.boom > 0) {
            p.boom = Math.max(0, p.boom - rdt); const k = 1 - p.boom / LK.armed, e = 1 - (1 - k) * (1 - k);
            p.ripple.visible = p.boom > 0; p.ripple.scale.setScalar(.6 + 4.2 * e); p.ripple.material.opacity = .95 * (1 - k);
          } else p.ripple.visible = false;
          continue;
        }
        const dim = stage === 'fail' || (pending && stage === 'idle') ? .35 : 1, hot = p === next, there = hot && p === near;
        // the next one shouts, the rest sit back; in reach, white-hot
        const beat = hot ? 1 + .14 * Math.max(0, Math.sin(clock * LK.pulse)) : 1;
        p.ring.scale.setScalar((hot ? LK.next : LK.other) * beat); p.ring.material.color.setHex(there ? 0xffffff : hot ? 0xffe066 : 0xc9a24a);
        p.fill.scale.setScalar(hot ? LK.next : LK.other);
        p.ring.material.opacity = (hot ? .85 + .15 * Math.sin(clock * LK.pulse) : .5) * dim;
        p.beam.scale.set(hot ? 1.3 : .8, hot ? LK.beam : .7, hot ? 1.3 : .8);
        p.beam.material.opacity = (hot ? .85 + .15 * Math.sin(clock * 4) : .32) * dim;
        p.glow.scale.setScalar(hot ? 3.4 * beat : 1.7);
        p.glow.material.opacity = (hot ? .75 + .25 * Math.sin(clock * LK.pulse) : .35) * dim;
        p.tag.visible = fp;   // from above the HUD names it (drawHud); in first person the name floats over it
        const k = (clock * (hot ? 1.5 : .6) + p.x * .13) % 1;   // the ping: a ring running out from the point (quicker on the next one)
        p.ripple.scale.setScalar((.8 + k * (hot ? 3 : 1.6)) * (hot ? LK.next : LK.other)); p.ripple.material.opacity = (1 - k) * (hot ? .85 : .3) * dim;
        const h = Math.min(1, p.hold / PART3.hold);
        p.fill.visible = h > 0; if (h > 0) p.fill.geometry.setDrawRange(0, 6 * Math.max(1, Math.round(SEGS * h)));
      }
      // the camera: sees more of the deck for the run; pushes in on the last press. boss.js sets the zoom each frame before this.
      const rig = cameraRig;
      if (rig && PART3.view === 'overhead' && stage !== 'idle' && stage !== 'done') {
        const want = stage === 'won' ? PART3.zoom[1] : PART3.zoom[0];
        if (zoom === 1 && rig.overhead.zoom !== 1) zoom = rig.overhead.zoom;   // carry on from the fight's
        zoom += (want - zoom) * Math.min(1, rdt * (stage === 'won' ? 4 : 2.5));
        if (rig.overhead.zoom !== zoom) { rig.overhead.zoom = zoom; rig.overhead.updateProjectionMatrix(); }
      } else zoom = 1;
      // crumbs along the route, evenly, running toward the point
      let n = 0;
      if (stage === 'run' && route.length > 1 && !paused) {
        let carry = PART3.crumbs.gap * (1 - (clock * 1.6) % 1) + .5;
        for (let i = 1; i < route.length && n < crumbs.length; i++) {
          const [ax, ay] = route[i - 1], [cx, cy] = route[i], len = dist(ax, ay, cx, cy);
          while (carry <= len && n < crumbs.length) {
            const m = crumbs[n], k = carry / len;
            m.position.set(ax + (cx - ax) * k, .045, ay + (cy - ay) * k); m.visible = true;
            m.material.opacity = .85 * Math.max(.25, 1 - n / crumbs.length);
            n++; carry += PART3.crumbs.gap;
          }
          carry -= len;
        }
      }
      for (let i = n; i < crumbs.length; i++) crumbs[i].visible = false;
    }

    // What to do now, for fps.js's gold arrow (through ending.js): the nearest point still to arm, and how far.
    function guide() {
      if (stage === 'idle' || stage === 'done') return null;
      const p = nearest();
      if (stage === 'won') return {text: 'ALL FOUR ARMED · GET OFF THIS BOAT', target: null, color: '#ff5a4a'};
      if (stage === 'fail') return {text: 'A DUD · AGAIN', target: null, color: '#ff5a4a'};
      return {text: `SET THE CHARGES · ${armedN}/${points.length}` + (p ? ' · ' + p.name : ''), target: p ? {x: p.x, y: p.y, h: 3.2, id: p.id} : null, color: '#ffe08a'};
    }

    // ---- the HUD: the card, the big clock, the four LEDs, each point's name and distance, the Space (A on a pad) prompt, the radio
    const pv = new THREE.Vector3();
    function wrap(ctx, text, width) {
      const out = []; let line = '';
      for (const word of text.split(' ')) {
        const t = line ? line + ' ' + word : word;
        if (line && ctx.measureText(t).width > width) { out.push(line); line = word; } else line = t;
      }
      if (line) out.push(line);
      return out;
    }
    function draw(ctx, w, h) {
      if (typeof Elfcom !== 'undefined' && Elfcom.view) return;   // a cutscene or a call has the screen
      const fs = Math.max(12, Math.floor(h / 28));
      ctx.save();
      if (stage !== 'idle' && stage !== 'done') drawHud(ctx, w, h, fs);
      drawRadio(ctx, w, h, fs);
      ctx.restore();
    }
    // Which words a prompt uses: the pad's while it is on (gamepad.js's own pick, PortGamepad.k, when it has one).
    const padOn = () => !!(window.PortGamepad && PortGamepad.enabled);
    const keyWord = (kb, pad) => (window.PortGamepad && PortGamepad.k ? PortGamepad.k(kb, pad) : padOn() ? pad : kb);
    function drawHud(ctx, w, h, fs) {
      const camera = cameraRig.active;
      const text = (t, x, y, size, color, align = 'center', max) => {
        ctx.font = `bold ${Math.floor(fs * size)}px monospace`; ctx.textAlign = align;
        ctx.fillStyle = '#000'; ctx.fillText(t, x + 2, y + 2, max); ctx.fillStyle = color; ctx.fillText(t, x, y, max);
      };
      ctx.textBaseline = 'alphabetic';
      // The clock's box: top centre, under the gold arrow's line (fps.js's guide, drawn just before this on the same
      // canvas), wherever that is: in a small window it drops under the health bar and its portrait.
      const gb = window.Port3D && Port3D.shooter && Port3D.shooter.guideBox;
      const y0 = Math.max(fs * 6.3, gb ? gb.y + gb.h + fs * 2.85 : 0), cw = fs * 8.4, chh = fs * 4.2, clockEnd = y0 - fs * 2.5 + chh;
      // What a point's label keeps clear of (canvas px): the clock, the guide's bar, and the health bar and the minimap,
      // which are in the page (hud.js). One that would sit on any of them slides to the nearest free place, under it or
      // to either side, and gets the arrow back to its point. A label is its name over its metres; its arrow reaches
      // fs * 2.3 from the middle.
      const dom = window.PortHud && PortHud.domBoxes ? PortHud.domBoxes(ctx.canvas) : {};
      const keep = [{x: w / 2 - cw / 2, y: y0 - fs * 2.5, w: cw, h: chh}, gb, dom.hp, dom.minimap].filter(Boolean);
      const halfOf = name => { ctx.font = `bold ${Math.floor(fs * .62)}px monospace`; return Math.max(fs * 2.3, ctx.measureText(name).width / 2 + fs * .3); };
      const on = (x, y, hw, up, r) => x + hw > r.x && x - hw < r.x + r.w && y + fs * 1.1 > r.y && y - up < r.y + r.h;
      function clearOf(x, y, hw, lo, hi, top, bot) {
        for (let pass = 0; pass < 4; pass++) {
          const r = keep.find(q => on(x, y, hw, fs * 2.3, q));
          if (!r) break;
          const to = [[x, r.y + r.h + fs * 2.35], [r.x - hw - 1, y], [r.x + r.w + hw + 1, y]].filter(q => q[0] >= lo && q[0] <= hi && q[1] >= top && q[1] <= bot)
            .sort((a, b) => Math.hypot(a[0] - x, a[1] - y) - Math.hypot(b[0] - x, b[1] - y))[0];
          if (!to) break;
          [x, y] = to;
        }
        return [x, y];
      }
      // the points: name and metres over each one in the shot; at the screen's edge with an arrow when it's out of it
      if (stage === 'card' || stage === 'run') for (const p of points) {
        if (p.done) continue;
        pv.set(p.x, 0, p.y).project(camera);   // under the ring: the gold arrow's own chevron (fps.js) rides over the nearest
        const behind = pv.z > 1, d = Math.round(dist(p.x, p.y, player.x, player.y));
        let sx = (pv.x + 1) / 2 * w, sy = (1 - pv.y) / 2 * h + fs * 1.5;
        if (behind) { sx = w - sx; sy = h * 2; }
        const mx = fs * 4, top = fs * 5, bot = (camera === cameraRig.firstPerson ? h * .78 : h) - fs * 2.2, hw = halfOf(p.name);
        const inside = !behind && sx > mx && sx < w - mx && sy > top && sy < bot && !keep.some(r => on(sx, sy, hw, fs * .8, r));   // (in the shot, and not under the HUD)
        const hot = p === nearest();
        if (inside) {
          text(p.name, sx, sy, .62, hot ? '#ffe08a' : '#d9c48a');
          text(d + 'm', sx, sy + fs * .8, .8, hot ? '#fff' : '#f2e6c4');
        } else {
          const [cx, cy] = clearOf(Math.max(mx, Math.min(w - mx, sx)), Math.max(top, Math.min(bot, sy)), hw, mx, w - mx, top, bot);
          const a = Math.atan2(sy - cy, sx - cx);
          ctx.save(); ctx.translate(cx + Math.cos(a) * fs * 1.5, cy + Math.sin(a) * fs * 1.5 - fs * .2); ctx.rotate(a);
          ctx.fillStyle = hot ? '#ffd24a' : '#c9a94a'; ctx.strokeStyle = '#000'; ctx.lineWidth = 2; ctx.beginPath();
          ctx.moveTo(fs * .6, 0); ctx.lineTo(-fs * .3, fs * .42); ctx.lineTo(-fs * .3, -fs * .42); ctx.closePath(); ctx.fill(); ctx.stroke();
          ctx.restore();
          text(p.name, cx, cy - fs * .15, .55, hot ? '#ffe08a' : '#d9c48a');
          text(d + 'm', cx, cy + fs * .65, .75, hot ? '#fff' : '#f2e6c4');
        }
      }
      // the clock, top centre under the gold arrow's line (its box: y0, cw and chh, above)
      const low = stage === 'run' && timer < 10;
      const t = Math.max(0, timer), shownT = stage === 'card' ? total : t;
      const clockText = shownT >= 10 ? '0:' + String(Math.ceil(shownT)).padStart(2, '0') : shownT.toFixed(1);
      const beat = low ? 1 + .12 * Math.max(0, 1 - (t % 1) * 3) : 1;
      ctx.fillStyle = 'rgba(6,10,20,.78)'; ctx.fillRect(w / 2 - cw / 2, y0 - fs * 2.5, cw, chh);
      ctx.strokeStyle = stage === 'fail' ? '#7a2a22' : low && clock % .5 < .25 ? '#fff' : '#ff5a4a'; ctx.lineWidth = 3; ctx.strokeRect(w / 2 - cw / 2, y0 - fs * 2.5, cw, chh);
      text(stage === 'fail' ? 'DUD' : stage === 'won' ? 'ARMED' : clockText, w / 2, y0, 2.6 * beat,
        stage === 'fail' ? '#8a8a8a' : stage === 'won' ? '#ffe08a' : low ? (clock % .5 < .25 ? '#fff' : '#ff5a4a') : '#ffd9d2', 'center', cw - fs);
      // four LEDs and the count
      const r = fs * .34, gap = fs * 1.15, lx = w / 2 - (points.length - 1) * gap / 2 - fs * 1.1, ly = y0 + fs * .95;
      for (let i = 0; i < points.length; i++) {
        ctx.beginPath(); ctx.arc(lx + i * gap, ly, r, 0, Math.PI * 2);
        const lit = i < armedN && stage !== 'fail';
        ctx.fillStyle = lit ? (clock % .6 < .3 ? '#ff3a2a' : '#b01a12') : 'rgba(0,0,0,.55)'; ctx.fill();
        ctx.strokeStyle = lit ? '#ffd9d2' : '#7f8aa0'; ctx.lineWidth = 2; ctx.stroke();
      }
      text(armedN + '/' + points.length, lx + points.length * gap + fs * .5, ly + fs * .3, .9, '#f2e6c4');
      if (stage === 'card') {
        const a = Math.min(1, stageT / .25);
        ctx.globalAlpha = a;
        const bh = fs * 6.4, by = Math.max(h * .4 - bh / 2, clockEnd + fs * .4);   // (under the clock, when the clock has come down)
        ctx.fillStyle = 'rgba(40,8,12,.86)'; ctx.fillRect(0, by, w, bh);
        ctx.fillStyle = '#ff5a4a'; ctx.fillRect(0, by, w, 3); ctx.fillRect(0, by + bh - 3, w, 3);
        text(attempts > 1 ? 'AGAIN · SET THE CHARGES' : 'SET THE CHARGES', w / 2, by + fs * 2.9, 2.5, '#ffe08a', 'center', w - 40);
        text(`${Math.round(total)} SECONDS · ${points.length} CHARGES · ${keyWord('RUN (SHIFT)', 'RUN (LT)')} TO EACH MARKER · ${keyWord('HOLD SPACE', 'HOLD A')} TO ARM`, w / 2, by + fs * 4.7, .85, '#ffd9d2', 'center', w - 40);
        ctx.globalAlpha = 1;
      }
      if (stage === 'run' || stage === 'won') {
        const feedback = armFeedback?.until > clock ? armFeedback : null;
        if (near || feedback) {
          const {open, close, bonus} = PART3.timing;
          const at = arming?.hold || 0, sweet = arming && at >= open && at <= close;
          const hint = feedback?.label === 'PERFECT!' ? '+' + bonus + ' POINTS'
            : retryT > 0 ? 'RETRY IN A MOMENT' : feedback?.label === 'ARMED!' ? ''
              : arming ? 'RELEASE IN GOLD OR KEEP HOLDING'
              : keyWord('HOLD SPACE', 'HOLD A') + ' TO ARM';
          const meter = {title: 'ARM CHARGE', at: at / PART3.hold, label: sweet ? 'RELEASE!' : 'HOLD', color: sweet ? gold : '#8ef1ff',
            zones: [[open / PART3.hold, '#84322c'], [close / PART3.hold, gold], [1, '#2a8593']], ...feedback, hint};
          if (camera === cameraRig.firstPerson) keep.push({x: 0, y: h * .84, w, h: h * .16});
          if (radio.cur) {
            const bottom = camera === cameraRig.firstPerson ? h * .84 : h;
            keep.push({x: fs * .7, y: bottom - fs * 6.3, w: Math.min(w * .46, fs * 22), h: fs * 6.3});
          }
          if (near) {
            pv.set(near.x, .6, near.y).project(camera);
            if (pv.z <= 1) keep.push({x: (pv.x + 1) / 2 * w - fs * 2, y: (1 - pv.y) / 2 * h - fs * 2, w: fs * 4, h: fs * 4});
          }
          window.PortBoss.drawTimingMeter(ctx, w, h, meter, clock, keep);
        }
      }
      const wordsY = Math.max(h * .42, clockEnd + fs * 2.7);   // the big words: clear of the clock
      if (stamp && stage === 'run') {   // Playtest 2: CHARGE n/4, slammed on and settling
        const k = 1 - stamp.t / PART3.look.stamp, sc = k < .1 ? 2.6 - 6 * k : 2 + .08 * Math.sin(k * 26) * (1 - k);
        ctx.globalAlpha = Math.min(1, stamp.t * 4); text(stamp.text, w / 2, wordsY, sc, k < .15 || clock % .2 < .1 ? '#fff' : '#ff5a4a', 'center', w - 40); ctx.globalAlpha = 1;
      }
      if (stage === 'won') {
        text('ALL FOUR ARMED', w / 2, wordsY, 2.4, clock % .3 < .15 ? '#fff' : '#ffe08a', 'center', w - 40);
        text(Math.max(0, timer).toFixed(1) + ' s TO SPARE', w / 2, wordsY + fs * 1.6, 1, '#ffd9d2');
      }
      if (stage === 'fail') {
        const a = Math.min(1, stageT / .3), out = Math.max(0, (stageT - (PART3.failHold - .5)) / .5);
        ctx.fillStyle = `rgba(0,0,0,${.45 * a + .55 * out})`; ctx.fillRect(0, 0, w, h);
        text('A DUD.', w / 2, wordsY, 3, '#ff5a4a', 'center', w - 40);
        text(`${armedN} OF ${points.length} ARMED WHEN THE CLOCK RAN OUT · FROM THE TOP`, w / 2, wordsY + fs * 1.7, .9, '#ffd9d2', 'center', w - 40);
      }
    }
    function drawRadio(ctx, w, h, fs) {
      if (window.Elfcom && Elfcom.active) return;
      const c = radio.cur; if (!c) return;
      const G = '#5f6', DIM = '#1d4a28';
      const ph = fs * 4.6, pw = ph, pad = fs * .45;
      const fp = cameraRig.active === cameraRig.firstPerson;   // first person: above fps.js's status bar
      const bw = Math.min(w * .46, fs * 22), bh = ph + pad * 2, bx = fs * .7;
      let by = (fp ? h * .84 : h) - bh - fs * .8;
      const avoid = (window.Elfcom && Elfcom.avoidRects) ? Elfcom.avoidRects() : [];
      for (let pass = 0, moved = true; moved && pass <= avoid.length; pass++) {
        moved = false;
        for (const r of avoid) {
          if (r && r.w > 0 && r.h > 0 && r.x < bx + bw && r.x + r.w > bx &&
              r.y < by + bh + pad && r.y + r.h + pad > by) { by = r.y - pad - bh; moved = true; }
        }
      }
      by = Math.max(pad, by);
      const a = Math.min(1, c.t / .15);
      ctx.globalAlpha = a;
      ctx.fillStyle = 'rgba(2,10,4,.9)'; ctx.fillRect(bx, by, bw, bh);
      ctx.strokeStyle = G; ctx.lineWidth = 2; ctx.strokeRect(bx, by, bw, bh);
      const talking = c.audio ? (!c.ended && !c.audio.paused) : (c.shown < c.text.length);
      ctx.fillStyle = '#000'; ctx.fillRect(bx + pad, by + pad, pw, ph);
      if (typeof Elfcom !== 'undefined' && Elfcom.sprite) c.drawn = Elfcom.sprite(ctx, c.who, bx + pad, by + pad, pw, ph, talking);
      else if (typeof Elfcom !== 'undefined' && Elfcom.portrait) { Elfcom.portrait(ctx, c.who, bx + pad, by + pad, pw, ph, {green: true, live: true, talk: talking}); c.drawn = 'portrait'; }
      ctx.strokeStyle = DIM; ctx.lineWidth = 1; ctx.strokeRect(bx + pad, by + pad, pw, ph);
      const tx = bx + pad * 2 + pw, tw = bw - pw - pad * 3;
      const contact = (typeof Dialogue !== 'undefined' && Dialogue.contacts && Dialogue.contacts[c.who]) || {};
      ctx.textAlign = 'left'; ctx.textBaseline = 'top';
      ctx.font = `bold ${Math.floor(fs * .62)}px monospace`; ctx.fillStyle = G;
      ctx.fillText((contact.name || String(c.who).toUpperCase()) + ' · ' + (contact.freq || '---.--') + ' · LIVE', tx, by + pad, tw - fs * 3.4);
      const loud = talking ? .4 + Math.random() * .6 : .15, bars = 8, bw1 = fs * .34;   // signal bars jump while she talks
      for (let i = 0; i < bars; i++) { ctx.fillStyle = i / bars < loud ? G : DIM; const hh = fs * .2 + i * fs * .07; ctx.fillRect(bx + bw - pad - (bars - i) * bw1, by + pad + fs * .7 - hh, bw1 * .7, hh); }
      ctx.font = `${Math.floor(fs * .78)}px monospace`; ctx.fillStyle = G;
      wrap(ctx, c.text.slice(0, Math.floor(c.shown)), tw).slice(0, 4).forEach((t, i) => ctx.fillText(t, tx, by + pad + fs * 1.05 + i * fs * .98));
      ctx.fillStyle = 'rgba(0,0,0,.22)';
      for (let y = by; y < by + bh; y += 3) ctx.fillRect(bx, y, bw, 1);   // scanlines, the Elfcom's
      ctx.globalAlpha = 1; ctx.textBaseline = 'alphabetic';
    }

    // Every way back (a death, a load, a checkpoint): the charges come out; Part 3 starts over if he's still down.
    // Not once the floor is cleared (finish()): then it stays done.
    function reset() {
      if (closed) { finish(); return; }
      clearTimeout(tickT);
      stage = 'idle'; pending = false; timer = 0; stageT = 0; route = []; zoom = 1;
      if (!flags.has('boss_down')) part2VideoDone = false;
      clearPoints(); hush(); radio.queue = [];
      for (const p of points) p.pad.visible = false;
      for (const m of crumbs) m.visible = false;
    }
    // Playtest 8: the floor is cleared (ending.js). Done, for good: no card, no clock, no tick, no markers; a load,
    // a death or a checkpoint restored under FLOOR 1 CLEAR never starts SET THE CHARGES again.
    function finish() {
      closed = true; clearTimeout(tickT);
      stage = 'done'; pending = false; stageT = 0; route = []; zoom = 1; near = null; stamp = null; armFeedback = null;
      cancelArm();
      hush(); radio.queue = [];
      for (const p of points) p.pad.visible = false;
      for (const m of crumbs) m.visible = false;
    }

    const list = () => points.map(p => ({id: p.id, name: p.name, x: p.x, y: p.y, done: p.done}));
    const api = {update, draw, guide, reset, finish, reachable, settle, PART3, emit,
      trace(x, y, from = player) { return flood(from.x, from.y) ? trace(x, y, from) : []; },
      say: radioSay,
      get points() { return list(); },           // for the minimap: plain {id, name, x, y, done}
      get markers() { return points; },           // the live ones (ending.js's `charges`: sprites3d.js dresses each .bomb)
      get stage() { return stage; }, get active() { return stage !== 'idle' && stage !== 'done'; }, get pending() { return pending; }, get closed() { return closed; },
      get timer() { return Math.max(0, timer); }, get total() { return total; }, get armed() { return armedN; }, get attempts() { return attempts; },
      get near() { return near; }, get space() { return space; }, get route() { return route; }, get crumbs() { return crumbs; },
      get radio() { return {line: radio.cur ? radio.cur.text : null, drawn: radio.cur ? radio.cur.drawn || null : null, queued: radio.queue.length, said: radio.said}; },
      get events() { return events; }, get overhead() { return wantOverhead(); }, get zoom() { return zoom; },
      // the self-test's lever: the clock only
      poke(o) { if ('timer' in o) { timer = o.timer; beepAt = Math.ceil(timer); } }};
    live.api = api; exportPart3();
    return api;
  }
  return {create, PART3, get points() { return live.api ? live.api.points : live.points; }, get live() { return live.api || null; }};
}());
