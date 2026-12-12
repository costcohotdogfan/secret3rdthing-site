// The sun deck run-and-gun (task 152; task 126 had these as waves tied to the boss).
// Santa comes up the stairs at the deck's south-east corner and fights his way
// north in three fights. A wall of stacked presents closes off the rest of the deck
// until each fight is won, then it bursts and he moves up. After the third fight
// the Yachtmaster steps out, the second half of Luke's cutscene 02 plays (the
// stairwell half still plays at the top of the stairs), and the boss fight starts.
// Each won fight is a checkpoint. (Task 177: the chopper no longer brings bodyguards; that fight is boss.js's alone.)
// Task 192 (Jamie, 2026-11-12): this gauntlet is the game's only first-person section, and it is "against the rest of
// the mercenaries only, no dockhands or dogs, because they're on the kill list". So:
//   * every crew member is a kill-list mercenary (stealth.js type 'guard', list 'confirmed'), even after mutating;
//   * while the game is in the finale, every OTHER guard on the floor (the pier's dock hands and dogs, the stewards
//     and mercs below decks, who used to run up the stairs at the first shot or ALERT) is stood down: dormant and
//     offstage. They come back exactly as they were if a load puts the game back in the sneak;
//   * "all dock hands and added enemies should be gone by the time you reach the Yachtmaster: that's a one-on-one boss
//     fight": when the last merc falls the deck is swept (sweep(): the crews' bodies go too), and from then on
//     nothing but the Yachtmaster is on stage. Nothing spawns after that.
// The mercs are real stealth.js guards, added to the level before Stealth.init
// (PortWaves.extend) and kept offstage until their fight. Also the deck's party lights.
window.PortWaves = (function () {
  'use strict';
  // Tile rows: band 1 is rows 25-32 (the stairs come up at 149,33), band 2 is 17-23, band 3 (the boss's) is 5-15.
  const FIGHTS = [
    {text: 'YACHT SECURITY! CLEAR THE AFT DECK', drops: ['tinsel', null, 'buck', null, 'tinsel'], start: 99,
      at: [[124, 27], [128, 31], [134, 26], [138, 32], [125, 31], [131, 27], [142, 27]], save: [148.5, 25.5]},
    {text: 'ARMORED MERCS & HALF-DEMONS! AIM FOR THE GLOW', drops: ['tinsel', null, 'buck', null, 'tinsel', null, 'buck'], start: 24,
      at: [[124, 17, 2, 'head'], [132, 18, 2, 'crown'], [140, 17, 2, 'head'], [148, 18, 2, 'chest'], [127, 21, 2, 'chest'], [136, 21, 2, 'head'], [144, 18, 2, 'crown']], save: [148.5, 17.5]},
    {text: 'FULL DEMONS! BREAK BOTH GLOWING SEALS', drops: ['buck', null, 'tinsel', null, 'buck', null, 'tinsel'], start: 16,
      at: [[123, 6, 3], [131, 6, 3], [139, 6, 3], [147, 6, 3], [148, 13, 3], [126, 9, 3], [135, 9, 3], [143, 9, 3]]},
  ];
  const GATES = [24, 16];   // the rows walled off with presents until the fight south of them is won
  const DECK_X = [122, 151];   // the deck between its rails
  // Present stacks to hide behind: tall enough to block a shot (stealth.js sees at 1.4) and the chopper counts them.
  const COVER = [[145, 28], [133, 30], [126, 29], [130, 22], [139, 19], [147, 21], [139, 14], [147, 10], [131, 13]];
  const BOSS_SAVE = [147.5, 14.5];
  const BOSS_SCENE = 't_deck_boss';   // the Elfcom trigger for the second half of cutscene 02
  const PREFIX = 'sec_';
  const ROSTER = {type: 'guard', list: 'confirmed', name: 'MERCENARY'};   // task 192: who the gauntlet is against, and nobody else
  const STACK_H = 1.75;
  // An emergency refill gives a few throws, with a gap before the next delivery.
  const RESUPPLY = {low: 1, refill: 3, every: 8};
  const STANDOFF_ANGLES = [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5].map(step => step * Math.PI / 6);
  const TIERS = {
    1: {name: ROSTER.name},
    2: {name: 'HALF-DEMON', hp: 150, stage: 4, scale: 1.18, chase: 3.35, standoff: 2.05, damage: [12, 16], every: 1.05, windup: .32, morph: .65},
    3: {name: 'FULL DEMON', hp: 235, stage: 7, scale: 1.40, chase: 3.65, standoff: 2.75, damage: [18, 24], every: 1.10, windup: .42},
  };
  const ARMORED = {name: 'ARMORED MERCENARY', hp: 130};   // lane 2 (2026-12-08): 105 -> 130, a helmeted tactical heavy now
  // Lane 2: the deck's human mercs fight like the Doom Rooms' (doomrooms.js's Tactics engine): strafe, duck, pop up,
  // telegraph, fire a visible burst. Wave 1's YACHT SECURITY and Wave 2's ARMORED MERCENARY only (never a demon).
  // handoff: tiles at which a chasing merc is handed over (or `sight` with a clear line on Santa).
  const TACTICS = {
    merc: {hp: 100, roles: ['ducker', 'flanker'], burst: {rounds: 2, interval: .12, speed: 18, spread: .085, damage: 12, color: 0xffb84d},
      aimTime: .50, fireCd: [1.25, 1.9], duckChance: .6, duckDur: [.8, 1.2], strafeSpeed: 2.6, maxShooters: 2},
    armored: {hp: ARMORED.hp, roles: ['heavy'], armor: true, burst: {rounds: 3, interval: .10, speed: 19.5, spread: .075, damage: 16, color: 0xff9b3a},
      aimTime: .46, fireCd: [1.1, 1.6], duckChance: .5, duckDur: [.7, 1.1], strafeSpeed: 2.7, maxShooters: 2},
    handoff: 8.5, sight: 12.5,
    bands: [[25.4, 32.6], [17.4, 23.6]],   // rows each fight's mercs keep to (inside the gates), by fight
  };
  const kitFor = (tier, spot) => spot === 'head' ? ARMORED : TIERS[tier];
  // Where to place the targets on the 448 px Dock Manager cells, measured from the left and top.
  // The Half-Demon targets move from the stage 3 position to the stage 4 position during the morph.
  const SPOTS = {
    crown: {x: 244, y: 158, from: [244, 142], radius: 15, headshot: true},
    chest: {x: 247, y: 264, from: [241, 255], radius: 23},
    head: {x: 0, height: 1.74, radius: .15, headshot: true},
    eye: {x: 284, y: 194, radius: 19, strength: 48},
    heart: {x: 275, y: 279, radius: 22, strength: 48},
  };

  // Before Stealth.init(level): add every fight's mercs to the level's guards.
  function extend(level, def) {
    if (!def.boss || def.id !== 'floor1_yacht') return [];
    const ids = [];
    FIGHTS.forEach((w, wi) => w.at.forEach(([x, y, tier = 1], i) => {
      const id = PREFIX + (wi + 1) + '_' + (i + 1);
      level.guards.push({id, type: ROSTER.type, list: ROSTER.list, tier, x: x + .5, y: y + .5, angle: Math.PI / 2, ambush: false, patrol: null});
      ids.push(id);
    }));
    return ids;
  }

  // Cutscene 02 in two halves: stairwell + deck entry at the top of the stairs, the confrontation when the Yachtmaster steps out.
  // Splits at its "3. THE YACHTMASTER" heading when the game loads.
  function splitScene() {
    const scenes = typeof Cutscenes !== 'undefined' && Cutscenes.scenes, sc = scenes && scenes.cs02_welcome_friends;   // a const global, not on window
    if (!sc || scenes.cs02_the_deck || sc.trigger !== 't_sun_deck') return;
    const at = sc.beats.findIndex(b => b && b.heading && /THE YACHTMASTER/i.test(b.heading));
    if (at > 0) { scenes.cs02_the_deck = {...sc, trigger: BOSS_SCENE, beats: sc.beats.slice(at)}; sc.beats = sc.beats.slice(0, at); }
    else sc.trigger = BOSS_SCENE;
  }

  function create(THREE, scene, opts) {
    const {player, combat, boss, say, sfx, world, flags, setFlag, save} = opts;
    const getMode = opts.getMode || (() => 'finale');
    const crews = FIGHTS.map((w, wi) => Stealth.guards.filter(g => g.id.startsWith(PREFIX + (wi + 1) + '_')));
    const all = crews.flat();
    const tactical = new Map();   // lane 2: guard -> {prof, role, wave}: the deck's human mercs
    FIGHTS.forEach((fight, wi) => fight.at.forEach(([, , tier = 1, spot], i) => {
      const g = crews[wi].find(guard => guard.id === PREFIX + (wi + 1) + '_' + (i + 1));
      if (!g) return;
      const kit = kitFor(tier, spot);
      Object.assign(g, {tier, name: kit.name, shellDrop: fight.drops[i]});
      if (tier === 1 || spot === 'head') {   // lane 2: a human merc, run by the tactical engine once he's close
        const prof = tier === 1 ? TACTICS.merc : TACTICS.armored;
        tactical.set(g, {prof, role: prof.roles[i % prof.roles.length], wave: wi});
      }
      if (tier === 1) { Object.assign(g, {hp: TACTICS.merc.hp, maxHp: TACTICS.merc.hp}); return; }
      const weakSpots = tier === 3 ? [SPOTS.eye, SPOTS.heart] : spot === 'chest' ? [SPOTS.crown, SPOTS.chest] : [SPOTS[spot]];
      Object.assign(g, {hp: kit.hp, maxHp: kit.hp, weakSpots});
      if (!kit.stage) return;
      Object.assign(g, {
        unarmed: true,
        vision: {...g.vision, chase: kit.chase, range: 24, halfAngle: Math.PI / 2},
        attack: {melee: true, range: kit.standoff + .25, damage: kit.damage, every: kit.every, windup: kit.windup},
      });
    }));
    const yachtmaster = Stealth.guards.find(g => g.boss) || null;
    if (!all.length) return {update() {}, reset() {}, sweep() {}, onDeck: () => [], standing: () => [], others: [], get stage() { return 0; }, get over() { return false; }, crews, gates: []};
    splitScene();
    let stage = 0, live = false, waitingScene = 0, sceneIn = 0, swept = false;
    let resupplyT = 0;
    let videoFirst = false, videoDone = false;   // the boss-enter video is up: his waking (and the controls card) wait for it
    // ---- task 192: who is allowed on the deck
    const crewSet = new Set(all);
    const others = Stealth.guards.filter(g => !g.boss && !crewSet.has(g));
    // Everyone who isn't in a crew, off the stage for as long as the finale lasts.
    function standDown() {
      bench(true);   // task 205's bench first (merge 221), so the two unwind in order: standUp(), then bench(false)
      for (const g of others) {
        if (g.stoodDown || g.bagged || g.state === 'dead') continue;
        g.stoodDown = {dormant: !!g.dormant, offstage: !!g.offstage};
        Object.assign(g, {dormant: true, offstage: true, alarm: 0, suspicion: 0, windup: 0, gun: null});
      }
    }
    function standUp() { for (const g of others) if (g.stoodDown) { Object.assign(g, g.stoodDown); delete g.stoodDown; } bench(false); }
    // The gauntlet's over: its bodies leave the deck (a puff each), so the Yachtmaster's fight is one on one on a clear deck.
    function sweep() {
      if (swept) return;
      swept = true;
      for (const g of all) {
        if (!g.offstage && g.state !== 'dead' && window.FX) FX.spawn('burst', {x: g.x, y: .5, z: g.y}, {colors: ['white'], size: .6});
        hide(g, false);
      }
      standDown();
    }
    // Anyone on stage who isn't the Yachtmaster and isn't down (the self-test and the HUD read it; it must be empty in his fight).
    const onDeck = () => Stealth.guards.filter(g => !g.boss && !g.offstage && !g.dormant && !g.bagged && !Stealth.isDown(g));
    const standing = () => Stealth.guards.filter(g => !g.boss && !g.offstage && !g.bagged && g.state !== 'dead');   // bodies included

    // ---- presents: one instanced mesh for the boxes, one for their ribbons
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const COLORS = [0xc8202e, 0x1f7a3a, 0xd8b04a, 0xf3ead2, 0x2d5fa8, 0x8a3a8a];
    const box = new THREE.BoxGeometry(1, 1, 1);
    const lambert = () => new THREE.MeshLambertMaterial({flatShading: true});
    function pile(pieces) {
      const boxes = new THREE.InstancedMesh(box, lambert(), pieces.length);
      const ribbons = new THREE.InstancedMesh(box, lambert(), pieces.length);
      const color = new THREE.Color();
      pieces.forEach((p, i) => {
        boxes.setColorAt(i, color.setHex(p.color));
        ribbons.setColorAt(i, color.setHex(p.color === 0xd8b04a || p.color === 0xf3ead2 ? 0xc8202e : 0xd8b04a));
      });
      for (const m of [boxes, ribbons]) { m.castShadow = m.receiveShadow = true; scene.add(m); }
      const group = {boxes, ribbons, pieces};
      place(group);
      return group;
    }
    const o = new THREE.Object3D();
    function place(group, f = 1) {
      group.pieces.forEach((p, i) => {
        const s = p.s * Math.max(.001, f);
        o.position.set(p.x, p.h, p.z); o.rotation.set(p.rx || 0, p.ry, p.rz || 0);
        o.scale.set(s * p.k, s, s); o.updateMatrix(); group.boxes.setMatrixAt(i, o.matrix);
        o.scale.set(s * p.k * 1.03, s * 1.03, s * .2); o.updateMatrix(); group.ribbons.setMatrixAt(i, o.matrix);
      });
      group.boxes.instanceMatrix.needsUpdate = group.ribbons.instanceMatrix.needsUpdate = true;
    }
    const pick = () => COLORS[Math.floor(rnd() * COLORS.length)];
    // a stack of three, biggest at the bottom
    function stack(x, z, out) {
      let h = 0;
      for (const s of [.95, .72, .5]) {
        out.push({x: x + (rnd() - .5) * .08, z: z + (rnd() - .5) * .08, h: h + s / 2, s, k: 1, ry: (rnd() - .5) * .5, color: pick()});
        h += s;
      }
    }
    const coverPieces = [];
    for (const [x, y] of COVER) {
      stack(x + .5, y + .5, coverPieces);
      world.addPropCollider(x + .5, y + .5, .95, .95, STACK_H);
    }
    pile(coverPieces);
    world.cover = COVER.map(([x, y]) => ({x: x + .5, y: y + .5}));   // boss.js: the chopper can't hit him behind one

    // the walls: two rows of presents across the deck, the back row taller
    const gates = GATES.map(row => {
      const pieces = [], z = row + .5;
      for (let x = DECK_X[0] + .5; x < DECK_X[1]; x += .9 + rnd() * .25) {
        let h = 0;
        while (h < STACK_H - .2) {
          const s = .55 + rnd() * .4;
          pieces.push({x: x + (rnd() - .5) * .15, z: z + (rnd() - .5) * .3, h: h + s / 2, s, k: .9 + rnd() * .3, ry: (rnd() - .5) * .4, color: pick()});
          h += s;
        }
      }
      for (const p of pieces) Object.assign(p, {home: {x: p.x, h: p.h, z: p.z, ry: p.ry}});
      const collider = world.addPropCollider((DECK_X[0] + DECK_X[1]) / 2, z, DECK_X[1] - DECK_X[0], .9, STACK_H + .2);
      const g = pile(pieces);
      return Object.assign(g, {row, collider, t: -1});
    });
    function setGate(gate, open) {
      gate.collider.open = open; gate.collider.blockWalk = !open;
      gate.t = -1;
      for (const p of gate.pieces) Object.assign(p, p.home, {rx: 0, rz: 0});
      place(gate);
      gate.boxes.visible = gate.ribbons.visible = !open;
    }
    function burst(gate) {
      setGate(gate, false);
      gate.collider.open = true; gate.collider.blockWalk = false;
      gate.t = 0;
      for (const p of gate.pieces) Object.assign(p, {vx: (rnd() - .5) * 3, vy: 3 + rnd() * 4, vz: (rnd() - .5) * 5, spin: (rnd() - .5) * 12});
      if (window.FX) for (let x = DECK_X[0] + 3; x < DECK_X[1]; x += 6) FX.spawn('giftwrap', {x, y: .8, z: gate.row + .5}, {radius: 1.6});
      sfx.poof && sfx.poof();
    }
    function animate(dt) {
      for (const gate of gates) {
        if (gate.t < 0) continue;
        gate.t += dt;
        const shrink = Math.max(0, 1 - Math.max(0, gate.t - 1.1) / .5);
        for (const p of gate.pieces) {
          p.vy -= 14 * dt; p.x += p.vx * dt; p.z += p.vz * dt; p.h = Math.max(p.s * .5 * shrink, p.h + p.vy * dt);
          p.ry += p.spin * dt; p.rx = (p.rx || 0) + p.spin * .6 * dt;
          if (p.h <= p.s * .5 * shrink) { p.vy *= -.25; p.vx *= .6; p.vz *= .6; p.spin *= .5; }
        }
        place(gate, shrink);
        if (gate.t > 1.6) { gate.t = -1; gate.boxes.visible = gate.ribbons.visible = false; }
      }
    }

    // ---- the fights
    const down = g => Stealth.isDown(g) || g.bagged;
    // Lane 2: doomrooms.js's tactical engine for this fight's human mercs (none: they chase and shoot as before).
    const Tactics = window.PortDoomRooms && PortDoomRooms.Tactics;
    const tactic = Tactics ? Tactics({world, player,
      active: () => live && getMode() === 'finale',
      crew: () => (crews[stage] || []).filter(g => tactical.has(g)),
      profile: g => tactical.get(g)?.prof,
      bounds: g => { const band = TACTICS.bands[tactical.get(g)?.wave]; return band ? [DECK_X[0] + .4, band[0], DECK_X[1] - .4, band[1]] : null; },
    }) : null;
    // A chasing merc close enough (or with a clear line on Santa) is handed over: stealth.js's 'hold' from then on.
    function handOff() {
      for (const [i, g] of (crews[stage] || []).entries()) {
        if (!tactical.has(g) || g.fpTactic || g.fpAnim || g.boss || down(g) || g.offstage || g.dormant || g.state !== 'chase' || g.stagger > 0) continue;
        const d = Math.hypot(player.x - g.x, player.y - g.y);
        if (d > TACTICS.handoff && !(d <= TACTICS.sight && world.lineOfSight(g.x, g.y, player.x, player.y))) continue;
        g.fpRole = tactical.get(g).role;
        tactic.arm(g, i);
      }
    }
    function hide(g, revive) {
      Object.assign(g, {offstage: true, dormant: true, fpAnim: null});
      Object.assign(g, {fpTactic: null, fpDuck: 0, fpStrafeDir: 0, fpAim: 0, fpPop: 0, fpFiredAt: 0, fpArmor: false, fpRole: null});   // lane 2: every fp* field (send() arms them again)
      if (revive) Object.assign(g, {state: 'patrol', hp: g.maxHp, x: g.home.x, y: g.home.y, koSpin: 0, path: null, held: 0, stagger: 0, windup: 0});
      else if (g.state !== 'dead') Object.assign(g, {state: 'ko', timer: Infinity, hp: 0, koSpin: 0, path: null, held: 0, stagger: 0, windup: 0, alarm: 0, suspicion: 0});
    }
    function send(crew, text) {
      for (const g of crew) {
        const kit = g.weakSpots?.[0] === SPOTS.head ? ARMORED : TIERS[g.tier];
        if (g.tier === 3) g.sealDamage = [0, 0];
        if (kit.stage) {
          g.fpAnim = {base: 'dock_manager_s', stages: kit.stage, stage: kit.morph ? kit.stage - 1 : kit.stage,
            morph: kit.morph ? 0 : -1, scale: kit.scale};
          // playtest 7: a new arrival for chars3d.js's 3D demon, which tears out of the man each time this goes up (look only)
          g.demonBorn = (g.demonBorn || 0) + 1;
        }
        g.offstage = false;
        g.angle = Math.atan2(player.y - g.y, player.x - g.x);
        Stealth.engage(g, player);
        const t = tactical.get(g);   // lane 2: his role and armour (the helmet), for sprites3d and the tactical engine
        if (t && tactic) Object.assign(g, {fpRole: t.role, fpArmor: !!t.prof.armor, fpTactic: null, fpDuck: 0, fpStrafeDir: 0, fpAim: 0, fpPop: 0, fpFiredAt: 0});
      }
      tactic && tactic.reset();
      say && say(text + ' · ' + crew.length, '#ff8a5a', 2.6);
      if (stage > 0) window.Port3D?.play?.quip?.('doom');
      const hasRealDemons = crew.some(g => !g.armor && (g.fpAnim || g.tier >= 3));
      if (hasRealDemons) {
        sfx?.demonVoice?.('growl', {full: crew.some(g => g.tier === 3)});
        if (!document.hidden && !sfx?.isMuted?.() && typeof window.Audio === 'function') {
          try {
            const clip = 'demon_roar_0' + (1 + Math.floor(Math.random() * 3));
            const el = new window.Audio((window.WE_ASSET_BASE || '') + `assets/audio/vo/${clip}_a.mp3`);
            el.volume = .88;
            const p = el.play(); if (p && p.catch) p.catch(() => {});
          } catch (e) { /* audio optional */ }
        }
      }
      // task 171: no klaxon when a fight starts (Jamie found it annoying); the banner says it
    }
    function holdStandoff(g, dt) {
      const {standoff} = TIERS[g.tier];
      const peers = (crews[stage] || []).filter(o => !down(o) && !o.offstage && !o.dormant && o.fpAnim);
      const slot = peers.indexOf(g);
      const fanStep = slot > 0 ? Math.ceil(slot / 2) * (slot % 2 ? 1 : -1) * .46 : 0;
      const dx = g.x - player.x, dy = g.y - player.y;
      const distance = Math.hypot(dx, dy);
      if (dt > 0 && distance > standoff + .2 && distance < 14 && world.lineOfSight(g.x, g.y, player.x, player.y)) {
        const juke = Math.sin(performance.now() * .005 + g.x * 1.7 + slot) * (g.tier === 3 ? 1.55 : 1.15) * dt;
        const nx = g.x + (-dy / distance) * juke, ny = g.y + (dx / distance) * juke;
        if (world.canOccupy(nx, ny)) { g.x = nx; g.y = ny; }
      }
      // Push demons apart even near standoff so Wave 3 never stacks 3 monsters into the camera lens.
      const crowded = peers.some(o => o !== g && Math.hypot(o.x - g.x, o.y - g.y) < 1.1 && Math.hypot(o.x - player.x, o.y - player.y) < standoff + .6);
      if (distance >= standoff && !crowded) return;
      const away = (distance > .001 ? Math.atan2(dy, dx) : g.angle + Math.PI) + fanStep;
      for (const checkSep of [true, false]) {
        for (const radius of [standoff, standoff * .86, standoff * .72]) {
          for (const offset of STANDOFF_ANGLES) {
            const x = player.x + Math.cos(away + offset) * radius;
            const y = player.y + Math.sin(away + offset) * radius;
            if (!world.canOccupy(x, y) || !world.lineOfSight(g.x, g.y, x, y)) continue;
            if (checkSep && peers.some(o => o !== g && Math.hypot(o.x - x, o.y - y) < 1.15)) continue;
            g.x = x; g.y = y;
            return;
          }
        }
      }
    }
    function clear(i) {
      live = false; stage = i + 1;
      setFlag('deck_' + stage);
      combat.ammo.present = Math.max(combat.ammo.present || 0, 5);   // task 170: the elves refill the presents after each won fight (Jamie kept running dry)
      if (i < GATES.length) {
        burst(gates[i]);
        say && say('DECK CLEAR! PRESENTS REFILLED · HEAD NORTH', '#8ef', 3);
        save && save('deck_' + stage, ...FIGHTS[i].save);
        return;
      }
      // the last fight: the Yachtmaster steps out and has his say, then he fights
      if (yachtmaster) {
        yachtmaster.offstage = false;
        if (window.FX) FX.spawn('burst', {x: yachtmaster.x, y: 1.2, z: yachtmaster.y}, {size: 1.4});
      }
      // task 192: first the beat out of first person (index.html: the camera lifts off, THE YACHTMASTER card; the game is
      // paused under it, so this clock only starts once it's done), then the scene, then he fights
      sceneIn = .08;
      if (opts.onGauntletEnd) opts.onGauntletEnd();
    }
    // Task 205 (Luke): first person is mercenaries only. Anyone who isn't one of the deck's mercs or the Yachtmaster
    // (stewards, dock workers, dogs, officers left alive below) is off the stage while the game is in first person,
    // and back exactly as he was when it isn't (a save from before the stairs, the ending's walk off the yacht).
    const benched = new Map();
    function bench(on) {
      if (on && !benched.size) {
        for (const g of Stealth.guards) if (!g.boss && !all.includes(g)) { benched.set(g, {offstage: !!g.offstage, dormant: !!g.dormant}); g.offstage = true; g.dormant = true; }
      } else if (on) { for (const g of benched.keys()) { g.offstage = true; g.dormant = true; }   // (a respawn's Stealth.resetAll may have stood them up)
      } else if (!on && benched.size) {
        for (const [g, was] of benched) { g.offstage = was.offstage; g.dormant = was.dormant; }
        benched.clear();
      }
    }
    function update(mode, dt = 0) {
      const near = player.x > 105;
      if (near) {
        for (const anchor of lampAnchors) anchor.distance = (anchor.x - player.x) ** 2 + (anchor.z - player.y) ** 2;
        lampAnchors.sort((a, b) => a.distance - b.distance);
      }
      lamps.forEach((light, i) => {
        light.intensity = near ? 16 : 0;
        if (near) light.position.set(lampAnchors[i].x, 3.2, lampAnchors[i].z);
      });
      animate(dt);
      if (mode !== 'finale') { standUp(); return; }   // (standUp / standDown run task 205's bench() too, in the order that unwinds)
      standDown();
      const startBossScene = () => { videoFirst = false; waitingScene = .5; Elfcom.event('trigger', BOSS_SCENE); };
      if (sceneIn > 0 && (sceneIn -= dt) <= 0) {
        sceneIn = 0; sweep();
        // Play boss-enter video BEFORE the Elfcom/cutscene Deck confrontation (Playtest 10 B3).
        if (!videoDone && window.PortVideos && PortVideos.has('boss-enter')) {
          videoFirst = videoDone = true; waitingScene = .5;
          PortVideos.play('boss-enter').then(startBossScene, startBossScene);
        } else startBossScene();
      }
      if (stage >= FIGHTS.length && !sceneIn) { sweep(); for (const g of onDeck()) hide(g, false); }   // nobody joins his fight, ever
      if (stage < FIGHTS.length) {
        if (!live && player.y < FIGHTS[stage].start) {
          live = true; resupplyT = 0; send(crews[stage], FIGHTS[stage].text);
        }
        if (live) {
          if (stage > 0) {
            resupplyT = Math.max(0, resupplyT - dt);
            if (resupplyT === 0 && (combat.ammo.present || 0) <= RESUPPLY.low) {
              combat.ammo.present = RESUPPLY.refill;
              resupplyT = RESUPPLY.every;
            }
          }
          if (tactic) { handOff(); tactic.tick(dt); }   // lane 2: the human mercs strafe, duck, telegraph and burst
          for (const g of crews[stage]) {
            if (!g.fpAnim) continue;
            if (down(g)) { if (g.tier === 2) g.fpAnim = null; continue; }
            if (g.offstage || g.dormant) continue;
            holdStandoff(g, dt);
            if (g.fpAnim.morph < 0) continue;
            const kit = TIERS[g.tier];
            g.fpAnim.morph += dt / kit.morph;
            if (g.fpAnim.morph >= 1) { g.fpAnim.stage = kit.stage; g.fpAnim.morph = -1; }
          }
          if (crews[stage].every(down)) clear(stage);
        }
        return;
      }
      if (waitingScene && (waitingScene = Math.max(.001, waitingScene - dt)) <= .001 && !Elfcom.active && !videoFirst) {   // the scene's over: he's awake (combat.js wakes him)
        waitingScene = 0; save && save('deck_boss', ...BOSS_SAVE); if (yachtmaster) yachtmaster.waiting = false;
      }
    }
    // Every way back (a restart, a checkpoint, a save): the fights already won stay won.
    // play.respawn's Stealth.resetAll stands every non-boss 'ko' guard back up at home first,
    // so a won fight's mercs are put down again here, out of the way (offstage), for good.
    function reset() {
      stage = FIGHTS.findIndex((f, i) => !flags.has('deck_' + (i + 1)));
      if (stage < 0) stage = FIGHTS.length;
      live = false; resupplyT = 0; waitingScene = 0; sceneIn = 0; swept = stage >= FIGHTS.length;
      if (getMode() === 'finale') standDown(); else standUp();
      crews.forEach((crew, i) => { if (i < FIGHTS.length) for (const g of crew) hide(g, i >= stage); });
      gates.forEach((gate, i) => setGate(gate, i < stage));
      if (yachtmaster && !Stealth.isDown(yachtmaster)) {
        const waiting = stage < FIGHTS.length;
        yachtmaster.offstage = waiting; yachtmaster.waiting = waiting;
        if (waiting) yachtmaster.dormant = true;
      }
    }
    reset();

    // The sun deck's party lights: warm lamps over it, coloured bulbs along its rails.
    const lampAnchors = [[128, 10], [145, 10], [128, 25], [145, 25]].map(([x, z]) => ({x, z, distance: 0}));
    const lamps = Array.from({length: 2}, () => {
      const light = new THREE.PointLight(0xffc27a, 0, 13, 2);
      scene.add(light);
      return light;
    });
    const glowCanvas = document.createElement('canvas');
    glowCanvas.width = glowCanvas.height = 64;
    const glowContext = glowCanvas.getContext('2d');
    const gradient = glowContext.createRadialGradient(32, 32, 0, 32, 32, 32);
    gradient.addColorStop(0, 'rgba(255,194,122,1)');
    gradient.addColorStop(.5, 'rgba(255,170,90,.3)');
    gradient.addColorStop(1, 'rgba(255,150,70,0)');
    glowContext.fillStyle = gradient;
    glowContext.fillRect(0, 0, 64, 64);
    const glowMap = new THREE.CanvasTexture(glowCanvas);
    glowMap.colorSpace = THREE.SRGBColorSpace;
    const glowMat = new THREE.MeshBasicMaterial({map: glowMap, transparent: true, opacity: .24,
      blending: THREE.AdditiveBlending, depthWrite: false});
    const glowGeo = new THREE.CircleGeometry(4, 32);
    glowGeo.rotateX(-Math.PI / 2);
    for (const {x, z} of lampAnchors) {
      const glow = new THREE.Mesh(glowGeo, glowMat);
      glow.position.set(x, .014, z);
      glow.renderOrder = 2;
      scene.add(glow);
    }
    const bulbGeo = new THREE.SphereGeometry(.09, 8, 6), colors = [0xff4040, 0x40ff70, 0xffd040, 0x50a0ff];
    const bulbs = new THREE.Group(); scene.add(bulbs);
    const rail = [];
    for (let x = 122; x <= 150; x += 1.5) rail.push([x, 5.2]);
    for (let y = 6; y <= 32; y += 1.5) { rail.push([122.2, y]); rail.push([150.8, y]); }
    rail.forEach(([x, z], i) => { const b = new THREE.Mesh(bulbGeo, new THREE.MeshBasicMaterial({color: colors[i % 4]})); b.position.set(x, 2.5 + Math.sin(i * .9) * .12, z); bulbs.add(b); });

    return {update, reset, sweep, get benched() { return benched.size; }, crews, gates, lamps, others, onDeck, standing, ROSTER,
      get stage() { return stage; }, get live() { return live; }, get over() { return stage >= FIGHTS.length; }, get swept() { return swept; }};
  }
  return {extend, create, FIGHTS, GATES, COVER, BOSS_SCENE, ROSTER};
}());
