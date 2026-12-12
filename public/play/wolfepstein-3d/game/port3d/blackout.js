// Task 175, the Rudolph Protocol (Phase A, Jamie 2026-11-09): the Level 1 opening as a horror sneak.
// At the Customs Shed exit Santa holds Space at a console and kills the lights. From then on, inside
// the blackout zone (the shed's exit, the pier, the fuel depot, the mast and the walkways between),
// the world is dark outside the red glow of Rudolph's nose (a deep navy night, not a void: visuals.js
// SETTINGS.blackout keeps a floor of light, and chars3d.js edges the figures). Boarding the yacht brings
// the light back. N turns the nose off and on.
//
// Render, camera, audio and the console only. Nothing here reads or writes guard perception,
// stealth.js, sack.js or any gameplay timing: with the nose off the guards see Santa exactly as they
// would with it on (Phase B, the nose as a "shoot here" sign, is a separate yes from Jamie).
//
// Task 179: the light is RUDOLF now, the red lamp on Santa's chest rig (rudolf.js); the nose is an option
// (SETTINGS.source, #nose). RUDOLF carries the one gameplay line: in the zone, lit, with a guard close,
// it sets player.lit (rudolf.js, PortRudolf.SETTINGS.cost); this file still never touches the guards.
//
// Task 189: the console is a checkpoint. extend(def) adds a levels.js-style checkpoint on the console's
// flag (FLOORS.stand, the tile beside it), so index.html's levelCheckpoint saves it through sack.js's bag
// API like the mast cut: from then on every way back (the rebirth, R, a cookie, L) is at or after the
// console, never before it. reset() (every respawn) puts the lights out at once and the lamp on.
//
// Wiring: extend(def) before the level controller is made (adds the zone, the console objective,
// the shed-door lock and Jellybeans' call, so levels.js and dialogue.js stay as Luke wrote them);
// create(...) once the scene exists; update() every frame before visuals.render; key() for N.
window.PortBlackout = (function () {
  'use strict';
  const SETTINGS = {
    fadeIn: .9,          // s: lights dying after the console
    fadeOut: 1.6,        // s: the yacht's lights coming up on boarding
    noseOff: 1.8,        // tiles: what's left of the glow with the nose off (no light, just Santa and what's at arm's length); .55 before task 231, .7 before the navy dark
    reach: 1.22,         // x visuals' windowRadius: how far the lamp's pool reaches, the light and the clear circle alike
    noseHeight: 1.55,    // the nose light's height (world units)
    noseIntensity: 19,   // the nose light; its reach comes from visuals' windowRadius x reach. 16 before the navy dark: the warm pool has to carry against a cool floor now
    noseColor: 0xff2a2a, // drop.js's landing-blink nose
    tighten: .11,        // the overhead camera sees 11% less of the world in the dark (25% before task 231: Jamie couldn't see in it; 18% before the navy dark)
    eyeColor: 0xfff0b8, eyeSize: .04, eyeBlink: [2.5, 6],   // guards' eye glint; seconds between blinks
    crumbBoost: 2.2,     // the breadcrumb trail's opacity in the dark (they fade along the path; black eats the faint end)
    // Task 179: where the light comes from. 'rudolf' (default): the chest lamp, RUDOLF (rudolf.js);
    // 'nose': 175's nose. Same light, range, toggle and pulse either way. #nose in the URL picks the nose.
    source: /(^|[#&])nose(&|$)/.test(location.hash) ? 'nose' : 'rudolf',
    // Task 235 (Luke, 2026-11-16): rooms where the light is stronger. While Santa is inside `zone` the light is
    // `k` times as bright and what it shows reaches `k` times as far; boostEase: 1 / s it grows and shrinks at the door.
    boostEase: 3,
    // Wave 2 (atmosphere): distance cues that stay lit in the dark (userData.glow, so visuals.js draws them over the black).
    // Render only: they reveal no guard and touch no stealth state.
    beacon: {color: 0xff1f3a, size: .8, height: 3.95, period: 2.6, floor: .1},   // the radio mast's aircraft-warning light: a slow crimson blink
    pins: {color: 0xffb04a, size: .07, height: 2.05, opacity: .3, max: 24},     // doorways: tiny, dim, warm amber
  };
  // Per floor: the zone rects ([x0, y0, x1, y1], tiles, inclusive, the same shape as levels.js's
  // ambient zones), the console, the door it unlocks and the boarding that ends it.
  const FLOORS = {
    floor1_yacht: {
      zones: [
        [51, 43, 60, 54],   // the shed's exit: room 6 (the bell) and its corridor to door (60,49)
        [61, 0, 120, 55],   // the pier, the fuel depot, the radio mast and the walkways between
      ],
      // room 6's east wall, three tiles up from the corridor: out of the bell dockhand's cone at (57,49)
      // the Dock Manager's Office and its shrine: twice the light, twice the reach (they were too dark to read)
      bright: [{zone: [66, 4, 76, 15], k: 2}],
      console: {x: 55, y: 46},
      stand: {x: 54, y: 46},   // task 189: where a death after the console brings Santa back, beside it
      door: {x: 60, y: 49},
      // boarding: on the gangplank (once it's out) or inside the hull
      boarded: (p, flags, triggered) => triggered.has('t_lower_decks') ||
        (flags.has('gangplank_out') && p.x >= 119 && p.y >= 47.5 && p.y < 49.5),
    },
  };
  const ON = 'rudolph_on', OFF = 'rudolph_off';
  // Jellybeans, as the lights go: Luke & Jamie's takes of 2026-11-29 (assets/audio/vo/rudolph_protocol_*).
  const CALL = {id: 'rudolph_protocol', when: 'flag', flag: ON, who: 'jellybeans',
    lines: [
      ['jellybeans', "Lights out. The nose is your flashlight now.", 'rudolph_protocol_01_jellybeans'],
      ['santa', "Rudolph protocol activated.", 'rudolph_protocol_02_santa'],
      ['jellybeans', "It's also a giant red \"shoot here\" sign. Careful, Santa.", 'rudolph_protocol_03_jellybeans'],
      ['jellybeans', "N switches it off. Use it sparingly. Like hope.", 'rudolph_protocol_04_jellybeans'],
    ]};

  function extend(def) {
    const F = FLOORS[def.id];
    if (!F || def.blackout) return;
    def.blackout = {zones: F.zones, console: F.console, on: ON, off: OFF, checkpoint: 'cp_' + ON};
    def.checkpoints = [...(def.checkpoints || []), {when: ON, x: F.stand.x, y: F.stand.y}];   // task 189: sack.js saves it as cp_rudolph_on
    def.objectives = [{id: 'obj_rudolph', text: 'Rudolph protocol', verb: 'kill the lights', x: F.console.x, y: F.console.y,
      hold: 2, sets: ON, doneText: 'LIGHTS OUT', now: true}, ...(def.objectives || [])];
    def.locks = [...(def.locks || []), {x: F.door.x, y: F.door.y, needs: ON, text: 'TOO BRIGHT OUT THERE. THE RUDOLPH PROTOCOL CONSOLE, BY THE DOOR.'}];
    // dialogue.js's Dialogue is a top-level const: a global, but not on window
    if (typeof Dialogue !== 'undefined' && Array.isArray(Dialogue.calls) && !Dialogue.calls.some(c => c.id === CALL.id))
      Dialogue.calls.push({...CALL, floor: def.id});
  }

  function create(THREE, scene, opts) {
    const {def, player, flags, triggered, visuals, cameraRig, drop, actors, levelController, sfx, world} = opts;
    const rudolf = window.PortRudolf ? PortRudolf.create(THREE, scene, {player, santa: opts.santa, light: drop.noseLight, sfx, world, hud: opts.hud}) : null;
    const useRudolf = () => !!rudolf && SETTINGS.source !== 'nose';
    const B = def.blackout, F = FLOORS[def.id];
    const inZone = (x, y) => !!B && B.zones.some(([x0, y0, x1, y1]) => x >= x0 && y >= y0 && x < x1 + 1 && y < y1 + 1);
    let level = 0, amount = 0, nose = true, wasDark = false, soundOn = false, time = 0, boost = 1;
    // Task 189: the shed door as Santa left it (open or shut), kept across a death once the console's been used.
    const shedDoor = () => F && world.doors ? world.doors.get(F.door.y * world.level.width + F.door.x) : null;
    let doorOpen = false;

    // The console: a grey cabinet against the corridor wall, a red mushroom switch, a little screen.
    let consoleGroup = null, screen = null, button = null;
    let consoleRing = null, consolePad = null, consoleLight = null, consoleSign = null;
    const C_CRIMSON = new THREE.Color(0xff3838), C_GOLD = new THREE.Color(0xffd24a);
    if (B) {
      const cx = B.console.x + .5, cz = B.console.y + .5;
      consoleGroup = new THREE.Group(); consoleGroup.position.set(cx + .22, 0, cz); scene.add(consoleGroup);
      const lam = (c, e = 0, k = 0) => new THREE.MeshLambertMaterial({color: c, emissive: e, emissiveIntensity: k, flatShading: true});
      const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; consoleGroup.add(m); return m; };
      add(new THREE.BoxGeometry(.42, 1.05, .7), lam(0x4a4f58), 0, .525, 0);
      const cv = document.createElement('canvas'); cv.width = 128; cv.height = 96;
      const c = cv.getContext('2d'); c.fillStyle = '#0a1a10'; c.fillRect(0, 0, 128, 96);
      c.fillStyle = '#7dffa0'; c.font = 'bold 19px monospace'; c.textAlign = 'center';
      c.fillText('RUDOLPH', 64, 40); c.fillText('PROTOCOL', 64, 66);
      const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace;
      // the screen on the top, facing up (the overhead camera never sees the face toward the room)
      screen = add(new THREE.PlaneGeometry(.38, .3), new THREE.MeshBasicMaterial({map: tx}), 0, 1.056, .12);
      screen.rotation.x = -Math.PI / 2; screen.castShadow = false;
      button = add(new THREE.CylinderGeometry(.07, .07, .06, 10), new THREE.MeshBasicMaterial({color: 0xff3030}), 0, 1.08, -.22);
      add(new THREE.CylinderGeometry(.095, .095, .03, 10), lam(0xd8b84a), 0, 1.06, -.22);
      // Not a see-through occluder: it's knee-to-chest high and the cut would take its screen off.

      // Visual cues making the (55,46) console unmistakable before activation:
      // (a) Glowing floor pad + pulsing ring west of the cabinet toward `stand` (54,46).
      const padCv = document.createElement('canvas'); padCv.width = padCv.height = 64;
      const padCtx = padCv.getContext('2d'), padGrad = padCtx.createRadialGradient(32, 32, 2, 32, 32, 32);
      padGrad.addColorStop(0, 'rgba(255,255,255,1)');
      padGrad.addColorStop(0.45, 'rgba(255,220,180,0.75)');
      padGrad.addColorStop(1, 'rgba(255,200,160,0)');
      padCtx.fillStyle = padGrad; padCtx.fillRect(0, 0, 64, 64);
      const padTex = new THREE.CanvasTexture(padCv); padTex.colorSpace = THREE.SRGBColorSpace;
      consolePad = new THREE.Mesh(
        new THREE.PlaneGeometry(1.55, 1.55),
        new THREE.MeshBasicMaterial({map: padTex, color: 0xff3838, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide})
      );
      consolePad.rotation.x = -Math.PI / 2;
      consolePad.position.set(-0.85, 0.032, 0);
      consolePad.renderOrder = 3;
      consolePad.userData.glow = true;
      consoleGroup.add(consolePad);

      consoleRing = new THREE.Mesh(
        new THREE.RingGeometry(.45, .72, 28),
        new THREE.MeshBasicMaterial({color: 0xff3838, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false})
      );
      consoleRing.rotation.x = -Math.PI / 2;
      consoleRing.position.set(-0.85, 0.035, 0);
      consoleRing.renderOrder = 3;
      consoleRing.userData.glow = true;
      consoleGroup.add(consoleRing);

      // (b) Pulsing crimson PointLight (set intensity = 0 immediately once flags.has(ON) so zero light leaks into blackout).
      consoleLight = new THREE.PointLight(0xff3838, flags.has(ON) ? 0 : 3.8, 5.5);
      consoleLight.position.set(-0.4, 1.5, 0);
      consoleGroup.add(consoleLight);

      // (c) Floating bobbing overhead sprite sign while !flags.has(ON).
      const signCv = document.createElement('canvas'); signCv.width = 256; signCv.height = 144;
      const sc = signCv.getContext('2d');
      sc.fillStyle = 'rgba(12, 10, 18, 0.92)';
      sc.fillRect(10, 8, 236, 94);
      sc.strokeStyle = '#ff3838';
      sc.lineWidth = 6;
      sc.strokeRect(10, 8, 236, 94);
      sc.fillStyle = '#ffd24a';
      sc.font = 'bold 34px monospace';
      sc.textAlign = 'center';
      sc.textBaseline = 'middle';
      sc.fillText('RUDOLPH', 128, 38);
      sc.fillStyle = '#ffffff';
      sc.fillText('SWITCH', 128, 74);
      sc.fillStyle = '#ff3838';
      sc.beginPath();
      sc.moveTo(106, 108);
      sc.lineTo(150, 108);
      sc.lineTo(128, 138);
      sc.closePath();
      sc.fill();
      sc.strokeStyle = '#ffd24a';
      sc.lineWidth = 3;
      sc.stroke();
      const signTex = new THREE.CanvasTexture(signCv); signTex.colorSpace = THREE.SRGBColorSpace;
      consoleSign = new THREE.Sprite(new THREE.SpriteMaterial({map: signTex, transparent: true, depthTest: false, depthWrite: false, fog: false}));
      consoleSign.position.set(-0.45, 2.15, 0);
      consoleSign.scale.set(1.5, 0.84, 1);
      consoleSign.renderOrder = 3;
      consoleSign.userData.glow = true;
      consoleSign.visible = !flags.has(ON);
      consoleGroup.add(consoleSign);
    }
    function syncConsoleVisuals() {
      if (!consoleGroup) return;
      const on = flags.has(ON);
      if (button) button.material.color.setHex(on ? (time % 1.2 < .6 ? 0x30ff6a : 0x0d4a1e) : (time % 1 < .5 ? 0xff3030 : 0x5a1010));
      if (consolePad) {
        consolePad.visible = !on;
        if (!on) {
          const pulse = 0.5 + 0.5 * Math.sin(time * 5.2);
          consolePad.material.color.copy(C_CRIMSON).lerp(C_GOLD, pulse);
          consolePad.material.opacity = 0.58 + 0.32 * pulse;
          consolePad.scale.setScalar(0.95 + 0.12 * pulse);
        }
      }
      if (consoleRing) {
        if (on) {
          consoleRing.material.color.setHex(0x30ff6a);
          consoleRing.material.opacity = 0.25;
          consoleRing.scale.setScalar(1);
        } else {
          const pulse = 0.5 + 0.5 * Math.sin(time * 5.2);
          consoleRing.material.color.copy(C_CRIMSON).lerp(C_GOLD, pulse);
          consoleRing.material.opacity = 0.72 + 0.26 * pulse;
          consoleRing.scale.setScalar(0.94 + 0.1 * pulse);
        }
      }
      if (consoleLight) consoleLight.intensity = on ? 0 : 3.8 + 1.1 * Math.sin(time * 5.2);
      if (consoleSign) {
        consoleSign.visible = !on;
        if (!on) consoleSign.position.y = 2.15 + Math.sin(time * 3.2) * 0.1;
      }
    }
    syncConsoleVisuals();

    // Rudolph's nose: drop.js's landing light and ball, reused (no extra light, so no shader recompiles).
    const noseLight = drop.noseLight, noseBall = drop.noseBall;
    const head = new THREE.Vector3(), fwd = new THREE.Vector3();
    noseBall.userData.glow = true;   // drawn over the black, like the cones (visuals.js glow layer)
    // Evidence: the gold glint over each card burns in the dark (a self-lit copy, swapped back with the light).
    const glints = [];
    const glintMat = new THREE.MeshBasicMaterial({color: 0xffd36a, fog: false});
    for (const group of levelController.evidence.values()) group.traverse(o => {
      if (o.isMesh && o.geometry && o.geometry.type === 'OctahedronGeometry') glints.push({mesh: o, lit: o.material});
    });

    // Guards' eyes: a glint on each head (a dog's muzzle), seen in the dark before the guard is.
    const eyeMat = new THREE.MeshBasicMaterial({color: SETTINGS.eyeColor, transparent: true, opacity: 0, depthWrite: false, fog: false});
    const eyeGeo = new THREE.SphereGeometry(SETTINGS.eyeSize, 6, 4);
    const eyes = actors.map((a, i) => {
      const r = a.group.userData.rig, host = r && (r.head || r.body);
      if (!host) return null;
      const pair = [];
      for (const sx of [-.085, .085]) {
        const m = new THREE.Mesh(eyeGeo, eyeMat);
        if (r.head) m.position.set(sx, .05, .225); else m.position.set(sx * .9, .74, .63);
        m.renderOrder = 3; m.visible = false; m.frustumCulled = false; host.add(m); pair.push(m);
      }
      return {pair, next: SETTINGS.eyeBlink[0] + Math.random() * SETTINGS.eyeBlink[1] + i * .37, shut: 0};
    });

    const engaged = () => !!B && flags.has(ON) && !flags.has(OFF);

    // Wave 2: the atmosphere cues. Points (not sprites) so visuals.js's glow-layer scan picks them up; each is built only if
    // the level says where (the mast objective, or opts.mast; world.doors), and the rest of the file never needs them.
    const cueTex = (() => {
      const cv = document.createElement('canvas'); cv.width = cv.height = 64;
      const c = cv.getContext('2d'), g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.25, 'rgba(255,255,255,.7)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g; c.fillRect(0, 0, 64, 64);
      const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
    })();
    const cuePoints = (list, color, size) => {
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(list.flat(), 3));
      const mat = new THREE.PointsMaterial({map: cueTex, color, size, sizeAttenuation: true, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false});
      const pts = new THREE.Points(geo, mat);
      pts.userData.glow = true; pts.visible = false; pts.frustumCulled = false; pts.renderOrder = 3; scene.add(pts);
      return pts;
    };
    const mastAt = (() => {
      const o = ((def.objectives || []).find(q => q.id === 'mast_cut' || q.sets === 'mast_cut')) || opts.mast;
      return o && Number.isFinite(o.x) && Number.isFinite(o.y) ? [o.x + .5, SETTINGS.beacon.height, o.y + .5] : null;
    })();
    const beaconPts = mastAt && B ? cuePoints([mastAt], SETTINGS.beacon.color, SETTINGS.beacon.size) : null;
    const pinList = [];
    if (B && world && world.doors) for (const d of world.doors.values()) {
      if (pinList.length >= SETTINGS.pins.max) break;
      if (d && Number.isFinite(d.x) && Number.isFinite(d.y) && inZone(d.x, d.y)) pinList.push([d.x + .5, SETTINGS.pins.height, d.y + .5]);
    }
    const pinPts = pinList.length ? cuePoints(pinList, SETTINGS.pins.color, SETTINGS.pins.size) : null;
    function cues(on, a) {
      if (beaconPts) {
        const k = Math.max(0, Math.sin(time * Math.PI * 2 / SETTINGS.beacon.period)), cut = flags.has('mast_cut');   // the dish is dead once it is cut
        beaconPts.material.opacity = on && !cut ? a * (SETTINGS.beacon.floor + (1 - SETTINGS.beacon.floor) * k * k * k) : 0;
        beaconPts.visible = beaconPts.material.opacity > .004;
      }
      if (pinPts) { pinPts.material.opacity = on ? a * SETTINGS.pins.opacity * (.85 + .15 * Math.sin(time * 1.7)) : 0; pinPts.visible = on; }
    }
    function update(dt, mode, paused) {
      time += dt;
      if (B && !paused && engaged()) { const d = shedDoor(); doorOpen = !!d && d.open; }
      if (B && !paused && flags.has(ON) && !flags.has(OFF) && F.boarded(player, flags, triggered)) levelController.setFlag(OFF);
      const want = engaged() && mode === 'sneak' && inZone(player.x, player.y) && !SETTINGS.suspend ? 1 : 0;   // suspend (task 235): doomrooms.js has the lights up for a boss's scene
      // level ramps steadily; what's shown (amount) stutters as the lights die, without holding the ramp back
      level = want > level ? Math.min(want, level + dt / SETTINGS.fadeIn) : Math.max(want, level - dt / SETTINGS.fadeOut);
      amount = level > 0 && level < 1 && want && Math.sin(time * 37) + Math.sin(time * 13.3) > 1.3 ? level * .4 : level;
      const dark = amount > 0;
      // the nose: on with the lights out, pulsing gently; off when N says so
      const lit = ((F && F.bright) || []).find(b => player.x >= b.zone[0] && player.y >= b.zone[1] && player.x < b.zone[2] + 1 && player.y < b.zone[3] + 1);
      boost += ((lit ? lit.k : 1) - boost) * Math.min(1, dt * SETTINGS.boostEase);
      const reach = visuals.settings.windowRadius * SETTINGS.reach * boost;
      const radius = nose ? reach : SETTINGS.noseOff;
      const pulse = .9 + .1 * Math.sin(time * 2.2);
      const chest = useRudolf();
      if (dark || wasDark) {
        noseLight.color.set(SETTINGS.noseColor);
        noseLight.distance = Math.hypot(reach, SETTINGS.noseHeight) * 1.12;   // the same reach from the chest (175's rule)
        noseLight.decay = 1.4;
        noseLight.intensity = dark && nose ? SETTINGS.noseIntensity * boost * amount * pulse : 0;
        if (chest) noseBall.visible = false;   // rudolf.update below puts the light on the lens
        else {
          const r = opts.santa.userData.rig;
          if (r && r.head) { r.head.getWorldPosition(head); } else head.set(player.x, SETTINGS.noseHeight, player.y);
          fwd.set(Math.cos(player.angle), 0, Math.sin(player.angle));
          noseLight.position.set(head.x + fwd.x * .3, SETTINGS.noseHeight, head.z + fwd.z * .3);
          noseBall.position.set(head.x + fwd.x * .26, head.y - .02, head.z + fwd.z * .26);
          noseBall.visible = dark && opts.santa.visible;
          noseBall.material.color.set(nose ? 0xff3030 : 0x3a0a0a);
        }
      }
      // RUDOLF: the disc is on his rig in every sneak shot; it lights only in the dark, and costs him (rudolf.js)
      if (rudolf) {
        if (chest) rudolf.update(dt, {dark: dark ? amount : 0, on: nose, pulse, visible: mode === 'sneak' && opts.santa.visible,
          camera: cameraRig.overhead, ready: !paused && !Elfcom.active, inZone: inZone(player.x, player.y) && engaged(), sneak: mode === 'sneak' && !paused});
        else { rudolf.lamp.visible = false; rudolf.off(); }
      }
      visuals.setBlackout(dark ? {amount, radius, nose, inZone} : null);
      cameraRig.tighten(want ? SETTINGS.tighten : 0);
      // eyes: open in the dark, blinking now and then; never on a guard who's down or bagged
      eyes.forEach((e, i) => {
        if (!e) return;
        const g = Stealth.guards[i];
        e.next -= dt; if (e.next <= 0) { e.shut = .14; e.next = SETTINGS.eyeBlink[0] + Math.random() * SETTINGS.eyeBlink[1]; }
        e.shut = Math.max(0, e.shut - dt);
        const on = dark && g && g.state !== 'ko' && g.state !== 'dead' && !g.bagged && !g.offstage && !e.shut;
        for (const m of e.pair) m.visible = on;
      });
      eyeMat.opacity = amount;
      cues(dark, amount);
      if (dark && opts.trail) for (const m of opts.trail.dots) if (m.visible) m.material.opacity = Math.min(.95, m.material.opacity * (1 + (SETTINGS.crumbBoost - 1) * amount));
      for (const gl of glints) {
        gl.mesh.material = dark ? glintMat : gl.lit;
        gl.mesh.userData.glow = dark;
      }
      syncConsoleVisuals();
      // sound: heavier rain and the depot generator's hum while it's dark (the 3D port has no room tone otherwise)
      const wantSound = amount > .5;
      const ducked = !!(Elfcom.active || Elfcom.live);
      if (wantSound !== soundOn || (wantSound && ducked !== update.ducked)) {
        soundOn = wantSound; update.ducked = ducked;
        if (sfx.ambient) sfx.ambient(wantSound ? ['rain_heavy', 'generator_hum'] : null, ducked);
      }
      wasDark = dark;
    }
    function onFlag(name) {
      if (name === ON) { nose = true; syncConsoleVisuals(); sfx.powerdown && sfx.powerdown(); }
      if (name === OFF) { sfx.relay && sfx.relay(); }
    }
    // 2 / N: the nose off and on, while it's dark. Visual only (Phase A).
    function key(code, mode) {
      if ((code !== 'KeyN' && code !== 'Digit2') || amount <= 0 || mode !== 'sneak') return false;
      nose = !nose; sfx.relay && sfx.relay();
      return true;
    }
    // Every respawn (index.html's respawned, after the checkpoint's flags and Santa's place are back). The lamp
    // comes back on; and if he's back in the dark (task 189: at the console, or a chimney on the pier), the
    // lights are already out: no second power-down, no fade. The shed door he'd opened is open again
    // (the checkpoint's snapshot has it shut, as it was at the console; the flag keeps it unlocked either way).
    function reset() {
      nose = true;
      cues(false, 0);
      syncConsoleVisuals();
      if (!engaged()) { doorOpen = false; return; }
      if (inZone(player.x, player.y)) level = amount = 1;
      if (doorOpen && world.passDoor) world.passDoor(F.door.x, F.door.y);
    }
    // Straight after Stealth.update: RUDOLF's lit flag (the cost) is cleared again for play.js's floodlights.
    function unlight() { if (rudolf) rudolf.unlight(); }
    return {update, onFlag, key, reset, unlight, inZone, settings: SETTINGS, rudolf,
      get light() { return useRudolf() ? 'rudolf' : 'nose'; },
      get amount() { return amount; }, get nose() { return nose; }, set nose(v) { nose = !!v; },
      get engaged() { return engaged(); }, get console() { return consoleGroup; }, get eyes() { return eyes; }};
  }
  return {extend, create, SETTINGS, FLOORS};
}());
