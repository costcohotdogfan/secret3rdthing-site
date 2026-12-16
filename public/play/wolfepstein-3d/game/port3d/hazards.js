// Task 14: cameras, drones and laser grids (GAME_SPEC step 6) for the 3D port.
// Three stealth hazards a floor's data places; all three raise the guards' own
// ALERT through Stealth.raiseAlarm (the NAUGHTY-mode path in stealth.js), so
// there is one alarm system: the floor goes to ALERT, everyone comes running,
// and it winds down to EVASION and CAUTION as usual. stealth.js is only read.
//
//   cameras: [{id, x, y, sweep: [deg0, deg1], period, range}]
//     A wall camera on a pole at tile (x, y), lens at CAMERA.height. It sweeps
//     between the two angles (engine degrees: 0 east, 90 south; 360 spins) over
//     `period` s like the floodlights (play.js). Santa in its cone, in view and
//     not in the box: the red light holds on him for CAMERA.catchBeat s ("!"),
//     then the alarm. W coal at it (aimed, within COAL_RANGE) shatters the lens
//     for good; E dust landing within FROST_REACH ices it over for CAMERA.frost s.
//   drones: [{id, points: [[x, y], ...], speed, range, half}]
//     A patrol drone flying a loop of tile waypoints at DRONE.height with a
//     spotlight cone ahead of it. Same catch beat, same alarm. During ALERT a
//     drone that can see Santa follows him with the light turned red. Coal
//     knocks it out of the air (it crashes and burns where it lands); dust
//     freezes it in place, light off, for DRONE.frost s.
//   lasers: [{id, door: [x, y], panel: [x, y], on, off}]
//     A laser grid across doorway tile `door` (three beams, post to post).
//     Beams cycle: LASER.on s on, LASER.off s off, blinking a warning before
//     they return ("time the sweep"); `on`/`off` override per grid. Crossing a
//     live beam, in the box or not (DESIGN.md: the gift box can't cross it),
//     trips the alarm. Space at the panel (Santa standing on floor tile `panel`,
//     the box drawn on the wall beside it) or coal into the panel cuts the grid
//     until the next checkpoint restart.
//
// Test range (index.html#nodrop&skip&all&hazards): the fuel depot dressed with
// one of each (TEST below), Santa starting inside its yard. `hazards` adds
// them to the floor's own lists, so a level without any still gets the range.
// PortHazards.create(THREE, scene, {def, player, world, world3d, combat, moves, sfx, say, getMode, test})
//   .update(simDt, mode)  each frame after Stealth.update (skipped while paused)
//   .key(code, mode)      before combat.key: Space at a panel, W coal at a
//                         hazard, E dust (peeks, never consumes: combat throws)
//   .prompt()             the HUD's SPACE line when Santa's at a live panel
//   .reset()              every respawn: all armed again, drones back on station
//   .addTest()            the depot range at runtime (selftest.js)
//
// Task 190, live wires (Jamie: "loose wires sparking that give some illumination but also create a
// hazard for Santa when he's running near the water, or the top or bottom of the screen").
//   wires: [{id, x, y, length, angle, rhythm: [quiet, offset], kind}]   (WIRE_SETS below, or a floor's own def.wires)
//     A downed line from a junction box (kind 'pole': a snapped pole) at (x, y), tiles, running
//     `length` tiles along `angle` (engine degrees) to a frayed end. Each on its own rhythm:
//     quiet `quiet` s, a blue warning crackle WIRES.warn s, a discharge WIRES.discharge s; `offset`
//     staggers them. In a discharge, Santa within WIRES.reach of the frayed end and not behind
//     cover takes WIRES.damage, is stunned and thrown back; with wet feet (a puddle tile, or within
//     WIRES.wetEdge of the sea) the reach is WIRES.wetReach, cover is no help and it is
//     WIRES.wetDamage. One hit a discharge. Guards are not hurt and do not path round them
//     (stealth.js is only read): the wires sit off every patrol line instead (.wires.patrolGap()).
//   The look, the flash lights and the lit pocket of pier are fx/wires.js. #wires=off: none at all.
//   .wires                {list, settings, hits, last, stun, force(w, state), wetAt(x, y), patrolGap(), view}, or null
window.PortHazards = (function () {
  'use strict';
  // fx/wires.js is this file's other half. Written into the page from here (it runs straight after
  // this script, before the next one) so index.html's script list stays as the other branches have it.
  if (!window.PortWires && document.readyState === 'loading') document.write('<script src="fx/wires.js"><\/script>');
  const deg = d => d * Math.PI / 180;
  const CAMERA = {half: deg(16), range: 8, period: 6, catchBeat: .6, height: 2.05, frost: 20, turn: 3};
  const DRONE = {speed: 1.6, height: 2.2, half: deg(26), range: 5.5, catchBeat: .5, frost: 20, chase: 1.35, turn: 2.5};   // under a door's 2.25: no seeing through doors
  // barrier: tiles a live grid keeps him off its beams (playtest 7: it is solid); stun / knock: the push off a grid that
  // only raises the alarm (the depot's; Deck 2's are DECK2_LASER's, and hurt)
  const LASER = {on: 4, off: 1.6, warn: .8, heights: [.35, .8, 1.25], panelRange: 1.4, retrip: 2, barrier: .3, stun: .18, knock: .55};
  const COAL_RANGE = 5, COAL_AIM = .18;   // combat.js's aimed throw: nearest(5, true)
  const FROST_REACH = 1.6;                // fx/frost.js's nova: Stealth's DUST_RADIUS, read not changed
  const DECK2_LASER = {
    damage: 28, stun: .32, knock: .85, strobe: .9, flash: .45,   // flash: s of red over the screen as it bites (playtest 7)
    routes: {
      laser_deck2_a: [[12, 14], [12, 11]],
      laser_deck2_b: [[22, 15], [24, 15]],
      laser_deck2_c: [[28, 12], [31, 12]],
    },
  };
  const REALARM = 2;                      // s between repeat alarms while a hazard keeps Santa in view
  const SEGMENTS = 10;                    // cone fan, as index.html draws the guards'

  // Task 190: every live-wire number. Damage is before the difficulty's multiplier, as a bullet's is.
  const wiresOff = ['hash', 'search'].some(k => new URLSearchParams(location[k].slice(1)).get('wires') === 'off');
  const WIRES = {
    enabled: !wiresOff,                       // #wires=off (or ?wires=off): no wires, no lights, the level as it was
    quiet: 3, warn: .6, discharge: .4,        // s: the cycle. A wire's rhythm [quiet, offset] gives its own quiet (2-4 s)
    reach: 1.5, damage: 30,                   // tiles from the frayed end, in the open (a crate between is cover)
    wetReach: 2, wetDamage: 45,               // with wet feet: further, through cover, twice as hard
    wetEdge: .75,                             // tiles from the sea that count as wet (a puddle tile always does)
    stun: .35, knock: .8,                     // s he can't move; tiles he's thrown back from the end
    wetStun: .6, wetKnock: 1.1, knockDrag: 12,
    noise: 0,                                 // tiles of noise a hit makes for the guards (0: none; guard behaviour unchanged)
    hear: 13,                                 // tiles: the crackle and the zap fade out by here
    tip: true, tipText: 'LIVE WIRE. BLUE FLICKER, THEN IT ARCS.',   // once, the first warning near him (placeholder words)
    // The look (fx/wires.js). lights: 1 or 2 real point lights, made once and moved to the live wires nearest Santa.
    lights: 2,
    light: {color: 0xbcd4ff, intensity: 26, reach: 8.5, decay: 1.1, height: 1.5,
      warn: .14,                              // the warning flicker, as a share of the flash
      strobe: .25, strobeHz: 9,               // the flash's own flutter: depth 0..1 and rate (kept shallow)
      ember: 0,                               // the afterglow as light (0: the ember only glows; any light here keeps the pocket drawn, ~2% of a frame)
      bloom: 4.2},
    afterglow: .7,                            // s the end glows orange after a discharge
    viewRange: 18,                            // tiles from Santa past which a wire isn't drawn live
    holdAfter: .2,                            // s without an update (the game held: a call, a card) before the wires go dark
    tipHeight: .2,                            // the frayed end, off the deck
    arc: {rate: .05, bolts: 3, water: 2.6, jitter: .16, core: .04, halo: .12},   // redraw s; bolts a frame; tiles an arc jumps to water
    sparks: {pool: 192, burst: 26, size: 5},  // size in screen pixels
    scorch: {size: .8, start: .3, step: .1, max: .78},   // tiles; opacity at first, per discharge, at most
    pocket: {radius: 8.5, gain: 1.2},         // the pier copied round each wire for the dark (tiles; brightness)
  };
  // Where they are. Along the water's edge and the top and bottom rows of the pier run, so the safe
  // way is the middle, lit now and then; one on the mast walkway's seaward edge. Frayed ends are
  // clear of the depot door, the save bags, the pickups, the winch and every patrol line.
  const WIRE_SETS = {
    floor1_yacht: [
      // the pier's top row: the north water edge, then the depot's wall
      {id: 'wire_n1', x: 61.4, y: 43.3, length: 1.8, angle: 8, rhythm: [2.4, 0]},
      {id: 'wire_n2', x: 75.3, y: 43.2, length: 1.7, angle: 20, rhythm: [3.2, 1.1], kind: 'pole'},
      {id: 'wire_n3', x: 85.2, y: 43.25, length: 2.1, angle: 169, rhythm: [2.8, 2.3]},   // the puddle at (82,45) is in its wet reach
      {id: 'wire_n4', x: 104.5, y: 43.2, length: 2.2, angle: 12, rhythm: [3.6, .6], kind: 'pole'},
      // the bottom row: water all along it
      {id: 'wire_s1', x: 72.5, y: 53.75, length: 2, angle: 345, rhythm: [3, 1.7]},
      {id: 'wire_s2', x: 83.4, y: 53.75, length: 1.9, angle: 350, rhythm: [2.2, .3], kind: 'pole'},   // the puddle at (85,51) too
      {id: 'wire_s3', x: 91.5, y: 53.75, length: 1.9, angle: 185, rhythm: [3.8, 2.9]},
      {id: 'wire_s4', x: 105.6, y: 53.75, length: 1.7, angle: 355, rhythm: [2.6, 1.4]},
      // the walkway to the mast: its west (sea) edge
      {id: 'wire_w1', x: 77.25, y: 20.6, length: 1.8, angle: 275, rhythm: [3.4, 2]},
    ],
  };

  // The depot as a test range (levels.js floor 1): the camera in the north
  // yard's NE corner sweeping south to west, the drone looping the barrel
  // rows, the grid in the north door (79,22) with its panel on the wall by
  // (81,23). Santa starts in the yard's west end, facing the camera's reach.
  const TEST = {
    at: {x: 67.5, y: 28.5, angle: 0},
    cameras: [{id: 'cam_depot', x: 84, y: 23, sweep: [100, 170], period: 6, range: 9}],
    drones: [{id: 'drone_depot', points: [[72, 25], [82, 25], [82, 38], [72, 38]], speed: 1.6}],
    lasers: [{id: 'laser_depot', door: [79, 22], panel: [81, 23]}],
  };

  function create(THREE, scene, opts) {
    const {def, player, world, world3d, combat, moves, sfx, getMode} = opts;
    const say = opts.say || (() => {});
    const level = world3d.level;
    const angleDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
    const lambert = (color, emissive = 0, intensity = .5) => new THREE.MeshLambertMaterial({color, emissive, emissiveIntensity: intensity, flatShading: true});
    const plain = (color, opacity = 1) => new THREE.MeshBasicMaterial({color, transparent: opacity < 1, opacity, depthWrite: opacity >= 1});
    const dark = lambert(0x2a2d35), steel = lambert(0x6c7280), gold = lambert(0xe0b45c, 0x6a4612);
    const root = new THREE.Group(); root.name = 'hazards'; scene.add(root);
    const cameras = [], drones = [], lasers = [];
    let alarms = 0, trips = 0, lastAlarm = -9, time = 0, droneHintShown = false;
    let responseDrone = null;
    const shock = {t: 0, x: 0, y: 0, dx: 0, dy: 0, v: 0};
    // Playtest 7/8: the red flash over the screen when a live grid bites (s left); a plain DOM wash, made on first use.
    // CRITICAL: set opacity '0' + display 'none' when done — setting '' reverts opacity to CSS default 1 (solid red forever!).
    let laserFlash = 0, laserGrace = 0, flashEl = null;
    function clearFlash() {
      laserFlash = 0;
      if (flashEl) { flashEl.style.opacity = '0'; flashEl.style.display = 'none'; }
    }
    function drawFlash(dt) {
      if (laserFlash <= 0) {
        if (flashEl && flashEl.style.display !== 'none') clearFlash();
        return;
      }
      laserFlash = Math.max(0, laserFlash - dt);
      if (!flashEl && typeof document !== 'undefined' && document.body) {
        flashEl = document.createElement('div');
        flashEl.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:40;display:none;background:radial-gradient(ellipse at center, rgba(255,40,30,.14) 30%, rgba(200,0,0,.62) 100%);opacity:0';
        document.body.appendChild(flashEl);
      }
      if (!flashEl) return;
      if (laserFlash <= 0) { clearFlash(); return; }
      const k = laserFlash / DECK2_LASER.flash;
      flashEl.style.display = 'block';
      flashEl.style.opacity = String(Math.min(0.85, k * (.75 + .25 * Math.sin(time * 60))));
    }

    // Playtest 8: visible laser tracer bolts fired by hunting drones so the player actually sees the Hunter Drone shooting!
    const droneBolts = [];
    const boltGeo = new THREE.BoxGeometry(.09, .09, .78);
    const boltMat = new THREE.MeshBasicMaterial({color: 0xff3b2f});
    const boltCoreGeo = new THREE.BoxGeometry(.045, .045, .72);
    const boltCoreMat = new THREE.MeshBasicMaterial({color: 0xfff0b8});
    function spawnDroneBolt(d) {
      const ang = Math.atan2(player.y - d.y, player.x - d.x);
      const g = new THREE.Group();
      g.add(new THREE.Mesh(boltGeo, boltMat));
      g.add(new THREE.Mesh(boltCoreGeo, boltCoreMat));
      const sx = d.x + Math.cos(ang) * .45, sy = d.y + Math.sin(ang) * .45;
      g.position.set(sx, 1.05, sy);
      g.rotation.y = Math.PI / 2 - ang;
      root.add(g);
      droneBolts.push({mesh: g, x: sx, y: sy, vx: Math.cos(ang) * 13.5, vy: Math.sin(ang) * 13.5, life: 1.6});
      if (window.FX) FX.spawn('glow', {x: sx, y: d.h - .1, z: sy}, {color: 'red', size: .85, life: .22});
      sfx.spark && sfx.spark();
    }
    function updateDroneBolts(dt, mode) {
      for (let i = droneBolts.length - 1; i >= 0; i--) {
        const b = droneBolts[i];
        b.life -= dt;
        const nx = b.x + b.vx * dt, ny = b.y + b.vy * dt;
        const hitWall = !world3d.canOccupy(nx, ny, .08);
        b.x = nx; b.y = ny;
        b.mesh.position.set(b.x, 1.05, b.y);
        if (mode === 'sneak' && !player.inBox && Math.hypot(player.x - b.x, player.y - b.y) < .52) {
          world.hurtPlayer(12, 'shot');
          if (window.FX) FX.spawn('glow', {x: b.x, y: 1.0, z: b.y}, {color: 'red', size: .9, life: .25});
          root.remove(b.mesh); droneBolts.splice(i, 1);
          continue;
        }
        if (b.life <= 0 || hitWall) {
          if (hitWall && window.FX) FX.spawn('glow', {x: b.x, y: 1.0, z: b.y}, {color: 'gold', size: .55, life: .18});
          root.remove(b.mesh); droneBolts.splice(i, 1);
        }
      }
    }
    function clearDroneBolts() {
      for (const b of droneBolts) root.remove(b.mesh);
      droneBolts.length = 0;
    }

    // A cone on the deck, clipped by walls like the guards' (index.html), from (x, y) looking `angle`.
    function fan(color) {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SEGMENTS * 9), 3));
      const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({color, transparent: true, opacity: .2, depthWrite: false, side: THREE.DoubleSide}));
      mesh.renderOrder = 3; root.add(mesh);
      return mesh;
    }
    function shapeFan(mesh, x, y, angle, half, range, eye) {
      const a = mesh.geometry.attributes.position.array;
      let at = 0;
      for (let j = 0; j < SEGMENTS; j++) {
        for (const ang of [angle - half + 2 * half * j / SEGMENTS, angle - half + 2 * half * (j + 1) / SEGMENTS]) {
          if (at % 9 === 0) { a[at++] = x; a[at++] = .03; a[at++] = y; }
          const reach = world3d.sightDistance(x, y, ang, range, eye);
          a[at++] = x + Math.cos(ang) * reach; a[at++] = .03; a[at++] = y + Math.sin(ang) * reach;
        }
      }
      mesh.geometry.attributes.position.needsUpdate = true;
      mesh.geometry.computeBoundingSphere();
    }
    // Santa in a cone from (x, y) at eye height `eye`, looking `angle`?
    function sees(x, y, angle, half, range, eye) {
      if (getMode() !== 'sneak' || player.inBox) return false;
      const dx = player.x - x, dy = player.y - y, d = Math.hypot(dx, dy);
      if (d > range || Math.abs(angleDiff(Math.atan2(dy, dx), angle)) > half) return false;
      return world3d.sightDistance(x, y, Math.atan2(dy, dx), d, eye) >= d - .04;
    }
    // The alarm: the guards' own ALERT (stealth.js spotted, via raiseAlarm), a
    // klaxon, a red flash where it came from. Repeats keep lastKnown on Santa.
    function alarm(x, y, h, text, force = false) {
      if (!force && time - lastAlarm < REALARM) return;
      lastAlarm = time; alarms++;
      Stealth.raiseAlarm(player);
      sfx.alarmbell && sfx.alarmbell();
      say(text, '#ff665b', 2);
      if (window.FX) FX.spawn('glow', {x, y: h, z: y}, {color: 'red', size: 1.4, life: 1.2, pulses: 3});
    }

    // ------------------------------------------------------------ cameras
    function addCamera(c) {
      const x = c.x + .5, y = c.y + .5, group = new THREE.Group();
      group.position.set(x, 0, y); root.add(group);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(.05, .07, CAMERA.height - .1, 6), dark); pole.position.y = (CAMERA.height - .1) / 2; group.add(pole);
      const head = new THREE.Group(); head.position.y = CAMERA.height; group.add(head);
      const body = new THREE.Mesh(new THREE.BoxGeometry(.42, .2, .26), steel); body.position.x = .08; head.add(body);
      const lens = new THREE.Mesh(new THREE.CylinderGeometry(.08, .1, .12, 8), dark); lens.rotation.z = -Math.PI / 2; lens.position.x = .34; head.add(lens);
      const glass = new THREE.Mesh(new THREE.CircleGeometry(.06, 8), plain(0x9fd8ff)); glass.rotation.y = Math.PI / 2; glass.position.x = .405; head.add(glass);
      const led = new THREE.Mesh(new THREE.SphereGeometry(.035, 6, 4), plain(0xff3030)); led.position.set(.1, .14, .1); head.add(led);
      const cam = {...c, x, y, half: c.half != null ? deg(c.half) : CAMERA.half, range: c.range ?? CAMERA.range, period: c.period ?? CAMERA.period,
        sweep: c.sweep || [0, 360], t: 0, angle: deg((c.sweep || [0])[0]), catching: false, hold: 0, broken: false, frost: 0,
        group, head, led, glass, cone: fan(0xffd37b), kind: 'camera', height: CAMERA.height};
      cameras.push(cam);
      return cam;
    }
    function updateCamera(c, dt) {
      c.frost = Math.max(0, c.frost - dt);
      const blind = c.broken || c.frost > 0;
      const inCone = !blind && sees(c.x, c.y, c.angle, c.half, c.range, 1.4);
      if (inCone && !c.catching) { c.catching = true; c.hold = CAMERA.catchBeat; sfx.tick && sfx.tick(); }
      if (!inCone) c.catching = false;
      if (c.catching) {   // the lens turns onto him and holds
        const want = Math.atan2(player.y - c.y, player.x - c.x);
        c.angle += angleDiff(want, c.angle) * Math.min(1, dt * CAMERA.turn * 2);
        c.hold -= dt;
        if (c.hold <= 0) alarm(c.x, c.y, c.height, 'CAMERA! ALARM RAISED');
      } else if (!c.broken) {
        c.t += dt;
        const [a0, a1] = c.sweep, k = c.t / c.period;
        const d = a1 - a0 >= 360 ? a0 + 360 * k : a0 + (a1 - a0) * (.5 - .5 * Math.cos(2 * Math.PI * k));
        c.angle = deg(d);
      }
      c.head.rotation.y = -c.angle;
      const hot = c.catching || (Stealth.phase === 'alert' && !blind);
      c.led.visible = !c.broken && (c.catching || Math.floor(time * (hot ? 8 : 1.5)) % 2 === 0);
      c.led.material.color.setHex(c.frost > 0 ? 0xbfe8ff : 0xff3030);
      c.glass.material.color.setHex(c.frost > 0 ? 0xeaf8ff : 0x9fd8ff);
      c.cone.visible = !blind;
      if (!blind) {
        c.cone.material.color.setHex(hot ? 0xff6a5a : 0xffd37b);
        c.cone.material.opacity = c.catching ? .34 : .18;
        shapeFan(c.cone, c.x, c.y, c.angle, c.half, c.range, 1.4);
      }
    }
    function breakCamera(c) {
      if (c.broken) return;
      c.broken = true; c.catching = false; c.cone.visible = false; c.led.visible = false;
      c.head.rotation.x = .55; c.glass.visible = false;   // the head sags, the lens is gone
      if (window.FX) FX.spawn('ornament', {x: c.x + Math.cos(c.angle) * .4, y: c.height, z: c.y + Math.sin(c.angle) * .4}, {size: .6, colors: ['red', 'glass']});
      sfx.smash && sfx.smash();
      say('CAMERA OUT', '#8ef');
    }

    // ------------------------------------------------------------ drones
    // Reserve the response beam at load too. Its first deployment must not add a shader variant.
    function droneSpot(d) {
      const spot = new THREE.SpotLight(0xffe0a0, 0, (d.range ?? DRONE.range) + 2, (d.half != null ? deg(d.half) : DRONE.half) + .15, .5, 1.1);
      root.add(spot, spot.target);
      return spot;
    }
    const responseSpot = def.lasers?.some(l => DECK2_LASER.routes[l.id]) ? droneSpot({}) : null;
    function addDrone(d, spot = droneSpot(d)) {
      const points = d.points.map(([x, y]) => ({x: x + .5, y: y + .5}));
      const group = new THREE.Group(); root.add(group);
      const body = new THREE.Mesh(new THREE.BoxGeometry(.5, .16, .5), dark); group.add(body);
      const trim = new THREE.Mesh(new THREE.BoxGeometry(.54, .04, .54), gold); trim.position.y = -.06; group.add(trim);
      const rotors = [];
      for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        const arm = new THREE.Mesh(new THREE.BoxGeometry(.3, .04, .06), steel); arm.position.set(sx * .3, .04, sz * .3); arm.rotation.y = sx * sz * Math.PI / 4; group.add(arm);
        const r = new THREE.Mesh(new THREE.CylinderGeometry(.19, .19, .015, 10), plain(0xb9c2d0, .55)); r.position.set(sx * .42, .09, sz * .42); group.add(r); rotors.push(r);
      }
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(.09, 8, 6), plain(0xffe2a0)); lamp.position.set(.18, -.12, 0); group.add(lamp);
      const led = new THREE.Mesh(new THREE.SphereGeometry(.035, 6, 4), plain(0xff3030)); led.position.set(-.22, .1, 0); group.add(led);
      // The hit handlers also switch drone.light.visible. Keep that switch off the Three object.
      const light = {
        get visible() { return spot.intensity > 0; },
        set visible(on) { spot.intensity = on ? 14 : 0; },
      };
      const beam = new THREE.Mesh(new THREE.ConeGeometry(1, 1, 12, 1, true), new THREE.MeshBasicMaterial({color: 0xffd37b, transparent: true, opacity: .1, depthWrite: false, side: THREE.DoubleSide}));
      beam.renderOrder = 3; root.add(beam);
      group.position.set(points[0].x, DRONE.height, points[0].y);
      const drone = {...d, points, x: points[0].x, y: points[0].y, h: DRONE.height, angle: 0, wp: 1, speed: d.speed ?? DRONE.speed,
        half: d.half != null ? deg(d.half) : DRONE.half, range: d.range ?? DRONE.range, catching: false, hold: 0, frozen: 0,
        alive: true, falling: false, vy: 0, spin: 0, group, rotors, lamp, led, light, spot, beam, cone: fan(0xffd37b), kind: 'drone', height: DRONE.height};
      drones.push(drone);
      return drone;
    }
    function updateDrone(d, dt) {
      if (d.falling) {   // knocked down: it drops, spinning, and burns where it lands
        d.vy -= 9 * dt; d.h += d.vy * dt; d.spin += dt * 9;
        d.group.rotation.set(d.spin * .6, d.spin, d.spin * .3);
        if (d.h <= .12) {
          d.h = .12; d.falling = false; d.alive = false; d.group.visible = false; d.light.visible = false; d.beam.visible = false; d.cone.visible = false;
          if (window.FX) { FX.spawn('ornament', {x: d.x, y: .3, z: d.y}, {size: 1, colors: ['gold', 'red']}); FX.spawn('fire', {x: d.x, y: 0, z: d.y}, {lick: true, radius: .3, height: .6}); }
          sfx.smash && sfx.smash();
          Stealth.noise(d.x, d.y, 6, world, false);   // the crash is heard: guards come to look
          say('DRONE DOWN', '#8ef');
        }
        d.group.position.set(d.x, d.h, d.y);
        return;
      }
      if (!d.alive) return;
      d.frozen = Math.max(0, d.frozen - dt);
      const iced = d.frozen > 0;
      const inCone = !iced && sees(d.x, d.y, d.angle, d.half, d.range, d.h);
      const hunting = !iced && Stealth.phase === 'alert' && getMode() === 'sneak' && Math.hypot(player.x - d.x, player.y - d.y) <= d.range * 1.6 &&
        world3d.sightDistance(d.x, d.y, Math.atan2(player.y - d.y, player.x - d.x), Math.hypot(player.x - d.x, player.y - d.y), d.h) >= Math.hypot(player.x - d.x, player.y - d.y) - .04;
      if (inCone && !d.catching) { d.catching = true; d.hold = DRONE.catchBeat; sfx.tick && sfx.tick(); }
      if (!inCone) d.catching = false;
      let want;
      if (d.catching) {   // the light stops on him
        want = Math.atan2(player.y - d.y, player.x - d.x);
        d.hold -= dt;
        if (d.hold <= 0) alarm(d.x, d.y, d.h, 'DRONE! ALARM RAISED');
      }
      if (hunting) {   // ALERT and he's in view: follow him and fire visible red laser bolts even if he stands still in the cone
        if (!droneHintShown && !player.inBox) {
          droneHintShown = true;
          say('HUNTER DRONE! HIT WITH COAL OR .22 TO DOWN IT', '#ffd96a', 3.2);
        }
        want = Math.atan2(player.y - d.y, player.x - d.x);
        const gap = Math.hypot(player.x - d.x, player.y - d.y);
        if (!d.catching && gap > 2.4) { d.x += Math.cos(want) * d.speed * DRONE.chase * dt; d.y += Math.sin(want) * d.speed * DRONE.chase * dt; }
        d.fireCool = (d.fireCool ?? .9) - dt;
        if (d.fireCool <= 0 && !player.inBox && gap < d.range * 1.4) {
          d.fireCool = d.id === 'drone_deck2_response' ? 1.35 : 1.75;
          spawnDroneBolt(d);
        }
      } else if (!d.catching && !iced) {   // the loop
        const p = d.points[d.wp], dx = p.x - d.x, dy = p.y - d.y, gap = Math.hypot(dx, dy), step = d.speed * dt;
        want = Math.atan2(dy, dx);
        if (gap <= step) { d.x = p.x; d.y = p.y; d.wp = (d.wp + 1) % d.points.length; }
        else { d.x += dx / gap * step; d.y += dy / gap * step; }
      }
      if (want != null) d.angle += angleDiff(want, d.angle) * Math.min(1, dt * DRONE.turn);
      d.h += (DRONE.height + Math.sin(time * 2.1) * .06 - d.h) * Math.min(1, dt * 4);
      d.group.position.set(d.x, d.h, d.y);
      d.group.rotation.set(0, -d.angle, 0);
      if (!iced) for (const r of d.rotors) r.rotation.y += dt * 40;
      const hot = d.catching || hunting;
      d.led.visible = iced || Math.floor(time * (hot ? 8 : 2)) % 2 === 0;
      d.led.material.color.setHex(iced ? 0xbfe8ff : 0xff3030);
      d.lamp.material.color.setHex(iced ? 0xdff4ff : hot ? 0xff6a5a : 0xffe2a0);
      d.light.visible = d.beam.visible = d.cone.visible = !iced;
      if (iced) return;
      // The spotlight: at the drone, aimed at the deck ahead; the beam cone drawn down to that spot.
      const ahead = d.range * .45, tx = d.x + Math.cos(d.angle) * ahead, ty = d.y + Math.sin(d.angle) * ahead;
      d.spot.position.set(d.x, d.h - .1, d.y); d.spot.target.position.set(tx, 0, ty);
      d.spot.color.setHex(hot ? 0xff7a6a : 0xffe0a0);
      const mid = new THREE.Vector3((d.x + tx) / 2, d.h / 2, (d.y + ty) / 2), dir = new THREE.Vector3(tx - d.x, -d.h, ty - d.y), len = dir.length();
      d.beam.position.copy(mid); d.beam.scale.set(ahead * .75, len, ahead * .75);
      d.beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir.normalize());
      d.beam.material.color.setHex(hot ? 0xff6a5a : 0xffd37b);
      d.cone.material.color.setHex(hot ? 0xff6a5a : 0xffd37b);
      d.cone.material.opacity = d.catching ? .34 : .16;
      shapeFan(d.cone, d.x, d.y, d.angle, d.half, d.range, d.h);
    }
    function downDrone(d) {
      if (!d.alive || d.falling) return;
      d.falling = true; d.catching = false; d.vy = 1.5; d.light.visible = false; d.beam.visible = false; d.cone.visible = false;
      if (window.FX) FX.spawn('glow', {x: d.x, y: d.h, z: d.y}, {color: 'gold', size: .9, life: .4});
      sfx.thunk && sfx.thunk();
    }

    // ------------------------------------------------------------ laser grids
    function addLaser(l) {
      const [tx, ty] = l.door, solid = (x, y) => { const t = level.tileAt(x, y); return t && t.solid && !t.door; };
      const alongX = solid(tx - 1, ty) && solid(tx + 1, ty) || !(solid(tx, ty - 1) && solid(tx, ty + 1));
      const a = alongX ? {x: tx + .08, y: ty + .5} : {x: tx + .5, y: ty + .08};
      const b = alongX ? {x: tx + .92, y: ty + .5} : {x: tx + .5, y: ty + .92};
      const len = Math.hypot(b.x - a.x, b.y - a.y), angle = Math.atan2(b.y - a.y, b.x - a.x);
      const group = new THREE.Group(); root.add(group);
      for (const p of [a, b]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(.05, .06, 1.5, 6), dark); post.position.set(p.x, .75, p.y); group.add(post);
        for (const h of LASER.heights) { const e = new THREE.Mesh(new THREE.BoxGeometry(.07, .06, .07), steel); e.position.set(p.x, h, p.y); group.add(e); }
      }
      const beams = new THREE.Group(); group.add(beams);
      for (const h of LASER.heights) {
        const core = new THREE.Mesh(new THREE.BoxGeometry(len, .025, .025), plain(0xff3030, .95));
        const halo = new THREE.Mesh(new THREE.BoxGeometry(len, .1, .1), plain(0xff5050, .22));
        for (const m of [core, halo]) { m.position.set((a.x + b.x) / 2, h, (a.y + b.y) / 2); m.rotation.y = -angle; m.renderOrder = 4; beams.add(m); }
      }
      // The panel: on whichever wall stands beside floor tile `panel` (else on a post there).
      const [px, py] = l.panel; let face = null;
      for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) if (solid(px + dx, py + dy)) { face = [dx, dy]; break; }
      const panel = new THREE.Group(); group.add(panel);
      const pos = face ? {x: px + .5 + face[0] * .43, y: py + .5 + face[1] * .43} : {x: px + .5, y: py + .5};
      if (!face) { const post = new THREE.Mesh(new THREE.CylinderGeometry(.04, .05, 1.1, 6), dark); post.position.set(pos.x, .55, pos.y); panel.add(post); }
      const box = new THREE.Mesh(new THREE.BoxGeometry(.42, .5, .1), dark); box.position.set(pos.x, 1.05, pos.y); if (face && face[0]) box.rotation.y = Math.PI / 2; panel.add(box);
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(.05, 6, 4), plain(0xff3030)); lamp.position.set(pos.x - (face ? face[0] : 0) * .07, 1.2, pos.y - (face ? face[1] : 0) * .07); panel.add(lamp);
      const laser = {...l, a, b, px: px + .5, py: py + .5, on: l.on ?? LASER.on, off: l.off ?? LASER.off, t: 0, live: true, cut: false, tripAt: -9,
        beams, lamp, kind: 'panel', x: pos.x, y: pos.y, height: 1.05};
      lasers.push(laser);
      return laser;
    }
    const cross = (p, q, a, b) => {   // segments p-q and a-b meet?
      const d = (q.x - p.x) * (b.y - a.y) - (q.y - p.y) * (b.x - a.x);
      if (Math.abs(d) < 1e-9) return false;
      const u = ((a.x - p.x) * (b.y - a.y) - (a.y - p.y) * (b.x - a.x)) / d, v = ((a.x - p.x) * (q.y - p.y) - (a.y - p.y) * (q.x - p.x)) / d;
      return u >= 0 && u <= 1 && v >= 0 && v <= 1;
    };
    // One extra hunter per checkpoint, even if all three grids trip or the hunter is shot down.
    function deployHunter(route) {
      if (responseDrone && drones.includes(responseDrone)) return false;
      if (responseDrone) {
        const points = route.map(([x, y]) => ({x: x + .5, y: y + .5}));
        Object.assign(responseDrone, {points, alive: true, x: points[0].x, y: points[0].y, wp: 1});
        drones.push(responseDrone);
      } else responseDrone = addDrone({id: 'drone_deck2_response', points: route, speed: 2.05}, responseSpot || undefined);
      const d = responseDrone;
      d.angle = Math.atan2(player.y - d.y, player.x - d.x);
      d.group.position.set(d.x, d.h, d.y);
      d.group.visible = true;
      if (window.FX) FX.spawn('glow', {x: d.x, y: d.h, z: d.y}, {color: 'red', size: 1, life: .65, pulses: 2});
      return true;
    }
    function updateLaser(l, dt, prev, mode) {
      if (l.cut) { l.live = false; l.beams.visible = false; l.lamp.material.color.setHex(0x40ff70); return; }
      l.t = (l.t + dt) % (l.on + l.off);
      l.live = l.t < l.on;
      const route = DECK2_LASER.routes[l.id], tripped = time - l.tripAt;
      const warn = !l.live && l.on + l.off - l.t < LASER.warn && Math.floor(time * 12) % 2 === 0;
      const strobe = route && tripped < DECK2_LASER.strobe && Math.floor(tripped * 8) % 2 === 0;
      l.beams.visible = l.live || warn;
      const pulse = .8 + .2 * Math.sin(time * 9);
      l.beams.children.forEach((m, i) => {
        m.material.opacity = (i % 2 ? (strobe ? .44 : .22) : .95) * (warn ? .5 : pulse);
        if (route) m.material.color.setHex(strobe ? 0xb5e1ff : i % 2 ? 0xff5050 : 0xff3030);
      });
      l.lamp.material.color.setHex(strobe ? 0xfffcdb : l.live ? 0xff3030 : 0xffd040);
      // Playtest 7 (14:14-14:20, Jamie ran straight through Deck 2's live grids): a live grid is a wall of current. He can
      // not be in it or get across it: touch it (or cross it in one frame) and he is put back on the side he came from,
      // clear of the beams, and the first touch zaps him (below). Timing the gap or cutting the panel are the ways through.
      const touched = l.live && mode === 'sneak' && barrier(l, prev);
      if (!l.live || tripped <= LASER.retrip || laserGrace > 0 || !(touched || cross(prev, player, l.a, l.b))) {
        if (touched && time - (l.buzzAt || -9) > .35) { l.buzzAt = time; sfx.spark?.(); if (window.FX) FX.spawn('glow', {x: player.x, y: .8, z: player.y}, {color: 'red', size: .5, life: .18}); }
        return;
      }
      if (route && (mode !== 'sneak' || player.inBox || shock.t > 0 || window.Port3D?.play?.grace > 0)) return;
      l.tripAt = time; trips++;
      const x = (l.a.x + l.b.x) / 2, y = (l.a.y + l.b.y) / 2;
      if (route) {
        const dx = l.b.y - l.a.y, dy = l.a.x - l.b.x, normal = Math.hypot(dx, dy);
        // thrown back the way he came: away from the beams, on the side barrier() has put him
        const side = (dx * (player.x - l.a.x) + dy * (player.y - l.a.y)) >= 0 ? 1 : -1;
        startShock(DECK2_LASER.damage, DECK2_LASER.stun, DECK2_LASER.knock, side * dx / normal, side * dy / normal, 'laser_shock');
        laserGrace = 0.75;
        laserFlash = DECK2_LASER.flash;
        const deployed = deployHunter(route);
        alarm(x, y, .8, deployed ? 'LASER SHOCK! HUNTER DRONE DEPLOYED' : 'LASER SHOCK! ALARM RAISED', true);
      } else {
        const dx = l.b.y - l.a.y, dy = l.a.x - l.b.x, normal = Math.hypot(dx, dy), side = (dx * (player.x - l.a.x) + dy * (player.y - l.a.y)) >= 0 ? 1 : -1;
        startShock(0, LASER.stun, LASER.knock, side * dx / normal, side * dy / normal);   // no harm, but he is thrown off it
        laserGrace = 0.75;
        laserFlash = DECK2_LASER.flash * .6;
        alarm(x, y, .8, 'LASER GRID TRIPPED');
      }
      if (window.FX) FX.spawn('glow', {x, y: .8, z: y}, {color: route ? '#b5e1ff' : 'white', size: route ? 1.6 : .8, life: .35});
    }
    // Playtest 7: a live grid is solid. Is he touching it (within LASER.barrier of the beams, between its posts), or did he
    // cross it since last frame? Then he goes back to his own side of it, LASER.barrier clear (to where he was, if that
    // spot is blocked). True when it stopped him.
    function barrier(l, prev) {
      const ax = l.a.x, ay = l.a.y, ex = l.b.x - ax, ey = l.b.y - ay, len = Math.hypot(ex, ey) || 1;
      const ux = ex / len, uy = ey / len, nx = -uy, ny = ux, B = LASER.barrier;
      const along = (player.x - ax) * ux + (player.y - ay) * uy;
      if (along < -.12 || along > len + .12) return false;   // not in the doorway between the posts
      const now = (player.x - ax) * nx + (player.y - ay) * ny, was = (prev.x - ax) * nx + (prev.y - ay) * ny;
      const crossed = was !== 0 && Math.sign(now) !== Math.sign(was) && cross(prev, player, l.a, l.b);
      if (Math.abs(now) >= B && !crossed) return false;
      const side = Math.abs(was) > 1e-4 ? Math.sign(was) : Math.sign(now) || 1;
      const push = side * B - now;
      let x = player.x + nx * push, y = player.y + ny * push;
      if (!world3d.canOccupy(x, y)) {
        let found = false;
        for (const dist of [B + 0.14, B + 0.34, B + 0.58, -B - 0.18, -B - 0.38]) {
          for (const lat of [0, 0.25, -0.25, 0.45, -0.45]) {
            const cx = ax + ux * (along + lat) + nx * (side * dist);
            const cy = ay + uy * (along + lat) + ny * (side * dist);
            if (world3d.canOccupy(cx, cy)) { x = cx; y = cy; found = true; break; }
          }
          if (found) break;
        }
        if (!found && Math.abs(was) >= B + 0.05 && world3d.canOccupy(prev.x, prev.y)) { x = prev.x; y = prev.y; }
      }
      player.x = x; player.y = y;
      if (shock.t > 0) { shock.x = player.x; shock.y = player.y; }
      return true;
    }
    function cutLaser(l) {
      if (l.cut) return;
      l.cut = true; l.live = false; l.beams.visible = false;
      sfx.spark && sfx.spark();
      if (window.FX) FX.spawn('glow', {x: l.x, y: l.height, z: l.y}, {color: 'green', size: .7, life: .8, pulses: 2});
      say('LASERS OFF', '#8ef');
    }
    // ------------------------------------------------------------ live wires (task 190)
    const wires = [];
    let wireView = null, wireTime = 0, wireHits = 0, wireLast = null, wireTip = false;
    function addWire(c) {
      const rad = deg(c.angle || 0), [quiet, offset] = c.rhythm || [WIRES.quiet, wires.length * .7];
      const w = {...c, kind: c.kind || 'box', rad, fx: c.x + Math.cos(rad) * c.length, fy: c.y + Math.sin(rad) * c.length, reach: c.reach ?? WIRES.reach,
        quiet, offset, get cycle() { return this.quiet + WIRES.warn + WIRES.discharge; },
        state: 'quiet', t: 0, k: 0, after: Infinity, fired: 0, hit: false, zap: 0, view: null};
      wires.push(w);
      return w;
    }
    // Wet feet: on a puddle tile, or within WIRES.wetEdge of the sea.
    function wetAt(x, y) {
      if (level.tileAt(Math.floor(x), Math.floor(y)).puddle) return true;
      const e = WIRES.wetEdge;
      for (let ty = Math.floor(y - e); ty <= Math.floor(y + e); ty++) for (let tx = Math.floor(x - e); tx <= Math.floor(x + e); tx++) {
        if (level.tileAt(tx, ty).name !== 'water') continue;
        if (Math.hypot(x - Math.max(tx, Math.min(x, tx + 1)), y - Math.max(ty, Math.min(y, ty + 1))) <= e) return true;
      }
      return false;
    }
    // Put a wire at the start of a state now (selftest.js, tuning): 'quiet' | 'warn' | 'discharge'.
    function forceWire(w, state = 'discharge') {
      const at = state === 'quiet' ? 0 : state === 'warn' ? w.quiet : w.quiet + WIRES.warn;
      w.offset = at - wireTime % w.cycle;
    }
    // The nearest any patrol line comes to a frayed end's reach (the guards are kept clear by placement).
    function patrolGap() {
      let best = {gap: Infinity, wire: null, guard: null};
      for (const g of def.guards || []) {
        const pts = (g.patrol && g.patrol.points || [[g.x, g.y]]).map(([x, y]) => ({x: x + .5, y: y + .5}));
        const legs = g.patrol && g.patrol.mode === 'loop' ? pts.length : Math.max(1, pts.length - 1);
        for (let i = 0; i < legs; i++) {
          const a = pts[i], b = pts[(i + 1) % pts.length], dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy;
          for (const w of wires) {
            const t = l2 ? Math.max(0, Math.min(1, ((w.fx - a.x) * dx + (w.fy - a.y) * dy) / l2)) : 0;
            const gap = Math.hypot(w.fx - a.x - dx * t, w.fy - a.y - dy * t) - w.reach;
            if (gap < best.gap) best = {gap, wire: w.id, guard: g.id};
          }
        }
      }
      return best;
    }
    function startShock(damage, stun, knock, dx, dy, cause = 'shock') {
      if (damage > 0) world.hurtPlayer(damage, cause);   // the depot grid only throws him off
      Object.assign(shock, {t: stun, x: player.x, y: player.y, dx, dy, v: knock * WIRES.knockDrag});
      sfx.wireShock?.();
    }
    function zap(w, wet) {
      const d = Math.hypot(player.x - w.fx, player.y - w.fy), damage = wet ? WIRES.wetDamage : WIRES.damage;
      w.hit = true; w.zap = .3; wireHits++;
      wireLast = {wire: w.id, wet, damage, x: player.x, y: player.y};
      // thrown back from the end (straight back the way he faces if he's standing on it), and held there
      const away = d > .05 ? {x: (player.x - w.fx) / d, y: (player.y - w.fy) / d} : {x: -Math.cos(player.angle), y: -Math.sin(player.angle)};
      startShock(damage, wet ? WIRES.wetStun : WIRES.stun, wet ? WIRES.wetKnock : WIRES.knock, away.x, away.y);
      say(wet ? 'ZAPPED! WET FEET: DOUBLE' : 'ZAPPED!', '#9cd0ff', 1.6);
      if (WIRES.noise > 0) Stealth.noise(player.x, player.y, WIRES.noise, world, false);
      window.dispatchEvent(new CustomEvent('santa:shocked', {detail: {...wireLast}}));
    }
    function updateWires(dt, mode) {
      wireTime += dt;
      const P3 = window.Port3D, sneak = mode === 'sneak';
      const safe = !sneak || !!(P3 && P3.play && P3.play.grace > 0);   // not in first person; not just out of the bag
      for (const w of wires) {
        const cycle = w.cycle, u = (((wireTime + w.offset) % cycle) + cycle) % cycle, was = w.state;
        if (u < w.quiet) { w.state = 'quiet'; w.t = u; w.k = u / w.quiet; }
        else if (u < w.quiet + WIRES.warn) { w.state = 'warn'; w.t = u - w.quiet; w.k = w.t / WIRES.warn; }
        else { w.state = 'discharge'; w.t = u - w.quiet - WIRES.warn; w.k = w.t / WIRES.discharge; }
        w.after = w.fired && w.state === 'quiet' ? w.t : Infinity;
        w.zap = Math.max(0, w.zap - dt);
        const d = Math.hypot(player.x - w.fx, player.y - w.fy);
        if (w.state !== was) {
          const loud = sneak ? Math.pow(Math.max(0, 1 - d / WIRES.hear), 2) : 0;
          if (w.state === 'warn') {
            if (loud > .02 && sfx.wireCrackle) sfx.wireCrackle(loud);
            if (WIRES.tip && !wireTip && sneak && d < 7) { wireTip = true; say(WIRES.tipText, '#9cd0ff', 2.8); }
          } else if (w.state === 'discharge') {
            w.fired++; w.hit = false;
            if (loud > .02 && sfx.wireZap) sfx.wireZap(loud);
            if (wireView) wireView.discharge(w);
          }
        }
        if (w.state !== 'discharge' || w.hit || safe || shock.t > 0) continue;   // one hit a discharge, one wire at a time
        if (d <= WIRES.wetReach && wetAt(player.x, player.y)) zap(w, true);
        else if (d <= w.reach && world3d.lineOfSight(w.fx, w.fy, player.x, player.y)) zap(w, false);
      }
    }
    function updateShock(dt) {
      if (shock.t > 0) {
        if (Math.hypot(player.x - shock.x, player.y - shock.y) > 1.5) shock.t = 0;   // a restart or a hatch moved him: let go
        else {
          const elapsed = Math.min(dt, shock.t);
          shock.t -= elapsed;
          const step = shock.v * elapsed, nx = shock.x + shock.dx * step, ny = shock.y + shock.dy * step;
          shock.v *= Math.exp(-WIRES.knockDrag * elapsed);
          if (world3d.canOccupy(nx, shock.y)) shock.x = nx;
          if (world3d.canOccupy(shock.x, ny)) shock.y = ny;
          player.x = shock.x; player.y = shock.y;
        }
      }
    }

    const panelNear = () => getMode() === 'sneak' && !player.inBox ?
      lasers.find(l => !l.cut && Math.hypot(l.px - player.x, l.py - player.y) <= LASER.panelRange) : null;

    // ------------------------------------------------------------ Santa's answers
    // What W coal would hit: the nearest camera lens, drone or live panel in
    // the aim, closer than any guard combat.js would pick instead.
    function aimed() {
      const targets = [...cameras.filter(c => !c.broken), ...drones.filter(d => d.alive && !d.falling), ...lasers.filter(l => !l.cut)];
      const dist = t => Math.hypot(t.x - player.x, t.y - player.y);
      const inAim = t => dist(t) < COAL_RANGE && Math.abs(angleDiff(Math.atan2(t.y - player.y, t.x - player.x), player.angle)) < COAL_AIM &&
        world3d.lineOfSight(player.x, player.y, t.x, t.y);
      const best = targets.filter(inAim).sort((p, q) => dist(p) - dist(q))[0];
      if (!best) return null;
      const guard = Stealth.guards.filter(g => !Stealth.isDown(g) && !g.dormant && !g.offstage).filter(inAim).sort((p, q) => dist(p) - dist(q))[0];
      return guard && dist(guard) < dist(best) ? null : best;
    }
    function hit(t) {
      if (t.kind === 'camera') breakCamera(t);
      else if (t.kind === 'drone') downDrone(t);
      else cutLaser(t);
    }
    // E dust landing at (x, y): lenses and drones within the nova ice over.
    function frostAt(x, y) {
      for (const c of cameras) if (!c.broken && Math.hypot(c.x - x, c.y - y) <= FROST_REACH && world3d.lineOfSight(x, y, c.x, c.y)) {
        c.frost = CAMERA.frost; c.catching = false;
        if (window.FX) FX.spawn('glow', {x: c.x, y: c.height, z: c.y}, {color: 'ice', size: .7, life: 1});
      }
      for (const d of drones) if (d.alive && !d.falling && Math.hypot(d.x - x, d.y - y) <= FROST_REACH) {
        d.frozen = DRONE.frost; d.catching = false;
        if (window.FX) FX.spawn('glow', {x: d.x, y: d.h, z: d.y}, {color: 'ice', size: .9, life: 1});
      }
    }
    function key(code, mode) {
      if (code === 'Space') { const l = panelNear(); if (l) { cutLaser(l); return true; } return false; }
      if (mode !== 'sneak' || player.inBox) return false;
      if (code === 'KeyW' && moves.can('coal', mode) && combat.ammo.coal > 0) {
        const t = aimed();
        if (!t) return false;
        combat.ammo.coal--; sfx.throwIt && sfx.throwIt();
        Stealth.noise(player.x, player.y, 5, world, true);   // combat.js's coal: the throw is heard
        hit(t);
        return true;
      }
      if (code === 'KeyE' && moves.can('dust', mode) && combat.ammo.dust > 0) {   // combat.js throws it 1.5 ahead
        frostAt(player.x + Math.cos(player.angle) * 1.5, player.y + Math.sin(player.angle) * 1.5);
      }
      return false;
    }
    function prompt() { return panelNear() ? 'SPACE · LASER PANEL' : ''; }

    const prev = {x: player.x, y: player.y};
    function update(dt, mode) {
      time += dt;
      laserGrace = Math.max(0, laserGrace - dt);
      if (mode !== 'sneak') clearFlash();
      for (const c of cameras) updateCamera(c, dt);
      for (const d of drones) updateDrone(d, dt);
      updateDroneBolts(dt, mode);
      const jump = Math.hypot(player.x - prev.x, player.y - prev.y) > 4;   // a restart or a hatch, not a step
      for (const l of lasers) updateLaser(l, dt, jump ? player : prev, mode);
      if (wires.length) updateWires(dt, mode);
      updateShock(dt);
      drawFlash(dt);
      const P3 = window.Port3D;
      wireView?.update(dt, {dark: mode === 'sneak' && !!P3?.visuals?.blackout, camera: P3?.camera});
      prev.x = player.x; prev.y = player.y;
    }
    function reset() {
      for (const c of cameras) { c.broken = false; c.frost = 0; c.catching = false; c.t = 0; c.angle = deg(c.sweep[0]); c.head.rotation.x = 0; c.glass.visible = true; c.led.visible = true; }
      for (const d of drones) { d.alive = true; d.falling = false; d.frozen = 0; d.catching = false; d.fireCool = .9; d.wp = 1; d.x = d.points[0].x; d.y = d.points[0].y; d.h = DRONE.height; d.angle = 0; d.spin = 0; d.group.visible = true; d.group.rotation.set(0, 0, 0); }
      clearDroneBolts();
      if (responseDrone && drones.includes(responseDrone)) {
        drones.splice(drones.indexOf(responseDrone), 1);
        responseDrone.alive = false;
        responseDrone.group.visible = responseDrone.light.visible = responseDrone.beam.visible = responseDrone.cone.visible = false;
      }
      for (const l of lasers) { l.cut = false; l.live = true; l.t = 0; l.tripAt = -9; }
      prev.x = player.x; prev.y = player.y; lastAlarm = -9; droneHintShown = false;
      laserGrace = 0;
      clearFlash();
      shock.t = 0; for (const w of wires) { w.zap = 0; w.hit = w.state === 'discharge'; }   // the wires keep their rhythm; one mid-flash won't catch him as he lands
      if (wireView) wireView.reset();
    }
    function add(set) {
      for (const c of set.cameras || []) addCamera(c);
      for (const d of set.drones || []) addDrone(d);
      for (const l of set.lasers || []) addLaser(l);
    }
    function addTest() { add(TEST); }

    add(def);
    if (WIRES.enabled) for (const c of def.wires || WIRE_SETS[def.id] || []) addWire(c);
    if (wires.length && window.PortWires) wireView = PortWires.create(THREE, scene, {list: wires, settings: WIRES, level, player});
    const wireApi = wires.length ? {list: wires, settings: WIRES, force: forceWire, wetAt, patrolGap,
      get view() { return wireView; }, get hits() { return wireHits; }, get last() { return wireLast; }, get stun() { return shock.t; }} : null;
    if (opts.test) { addTest(); Object.assign(player, TEST.at); prev.x = player.x; prev.y = player.y; }

    return {update, key, prompt, reset, clearFlash, add, addTest, cameras, drones, lasers, TEST, wires: wireApi,
      get count() { return cameras.length + drones.length + lasers.length; },
      get alarms() { return alarms; }, get trips() { return trips; },
      get laserGrace() { return laserGrace; }};
  }
  return {create, TEST, WIRES, WIRE_SETS};
}());
