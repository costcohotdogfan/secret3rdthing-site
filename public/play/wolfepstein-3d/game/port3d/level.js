// Floor details and checkpoint state, all driven by the existing levels.js data.
window.PortLevel = (function () {
  'use strict';
  // opts.onStairs(trip): takes a companionway trip instead of PortStairs (see `stairs` below).
  function create(THREE, scene, def, level, world, player, flags, triggered, onFlag, opts = {}) {
    const props = new THREE.Group(); scene.add(props);
    const material = (color, emissive = 0x000000) => new THREE.MeshLambertMaterial({color, emissive, flatShading: true});
    const gold = material(0xd8ad62), red = material(0xae353e), dark = material(0x312e39);
    function mesh(geo, mat, x, h, y) {
      const obj = new THREE.Mesh(geo, mat);
      obj.position.set(x, h, y); obj.castShadow = true; obj.receiveShadow = true;
      props.add(obj); return obj;
    }
    function cylinder(x, z, r, h, mat, sides = 6) {
      return mesh(new THREE.CylinderGeometry(r, r, h, sides), mat, x, h / 2, z);
    }
    function box(x, z, w, h, d, mat) {
      return mesh(new THREE.BoxGeometry(w, h, d), mat, x, h / 2, z);
    }
    const evidence = new Map();
    const SUN_DECK_SKIP = new Set(['yacht_hostess_scarf']);   // Playtest 8 (Jamie): remove Hostess Scarf from the Yachtmaster final boss deck
    const RECORDS_DESKS = new Set(['records_file_lights', 'records_file_depot', 'records_file_gangplank', 'records_file_yachtmaster']);
    for (const a of def.artifacts || []) {
      const group = new THREE.Group(); group.position.set(a.x + .5, .11, a.y + .5); props.add(group);
      const card = new THREE.Mesh(new THREE.BoxGeometry(.42, .025, .30), material(0xe6d3aa));
      card.rotation.y = (a.x + a.y) % 3 * .55; group.add(card);
      const glint = new THREE.Mesh(new THREE.OctahedronGeometry(.08, 0), gold);
      glint.position.y = .27; group.add(glint);
      if (a.redacted) for (let i = 0; i < 4; i++) {   // task 160: black bars across the printout
        const bar = new THREE.Mesh(new THREE.BoxGeometry(.3 * (i === 3 ? .5 : 1), .006, .035), material(0x111111));
        bar.position.set(0, .016, -.09 + i * .06); card.add(bar);
      }
      if (SUN_DECK_SKIP.has(a.id)) group.visible = false;
      evidence.set(a.id, group);
    }
    for (const b of def.boxes || []) {
      const x = b.x + .5, z = b.y + .5;
      box(x, z, .72, .66, .72, material(b.bow ? 0xbd3247 : 0x956f4e));
      box(x, z, .12, .7, .74, gold);
      // Task 166: walk-through, like the 2D engine (its boxes never blocked). A solid .72 box sealed
      // the 1-tile lower-deck corridor at box_3 (131,43), the only way to the engine room.
      world.addPropCollider(x, z, .72, .72, .66, false);
    }
    for (const f of def.floodlights || []) {
      cylinder(f.x + .5, f.y + .5, .11, 2.3, dark);
      mesh(new THREE.IcosahedronGeometry(.26, 0), gold, f.x + .5, 2.36, f.y + .5);
    }
    if (def.breaker) {
      const x = def.breaker.x + .5, z = def.breaker.y + .5;
      box(x, z, .58, .85, .2, dark);
      mesh(new THREE.BoxGeometry(.15, .22, .04), red, x, .67, z + .11);
    }
    for (const h of def.hatches || []) for (const [x, y] of [h.a, h.b]) {
      box(x + .5, y + .5, .75, .025, .75, dark);
      box(x + .5, y + .5, .56, .032, .56, gold);
    }
    // Companionways (levels.js `stairs`): stairs.js draws them; without it, a gold-edged tread on each end.
    for (const st of window.PortStairs ? [] : def.stairs || []) for (const [x, y] of [st.a, st.b]) {
      box(x + .5, y + .5, .8, .03, .8, gold);
      box(x + .5, y + .5, .62, .04, .62, dark);
    }
    // Task 189: the save point is the SAVE CHIMNEY (chimney.js draws it and carries saveBagId); this cone is the fallback without that file.
    for (const b of window.PortChimney ? [] : def.saveBags || []) {
      const x = b.x + .5, z = b.y + .5;
      const sack = mesh(new THREE.ConeGeometry(.45, 1.05, 6), material(0xb62948, 0x3b0d20), x, .53, z);
      sack.userData.saveBagId = b.id;
      mesh(new THREE.TorusGeometry(.32, .06, 5, 8), gold, x, 1.04, z).rotation.x = Math.PI / 2;
    }
    // The radio mast: a big uplink dish, tilted up so it reads from the overhead camera.
    let dish = null;
    const RING_SEGS = 40, HOLD_RANGE = 2.0;   // task 156: 2.0 (was 1.35) so the red control box counts
    function uplink(x, z) {
      box(x, z, 1.5, .12, 1.5, dark);
      mesh(new THREE.CylinderGeometry(.13, .32, 2.6, 8), dark, x, 1.3, z);
      const head = new THREE.Group(); head.position.set(x, 2.65, z); head.rotation.z = -.5; props.add(head);
      const bowl = new THREE.Mesh(new THREE.SphereGeometry(1.5, 16, 6, 0, Math.PI * 2, Math.PI * .62, Math.PI * .38),
        new THREE.MeshLambertMaterial({color: 0xc9ced6, flatShading: true, side: THREE.DoubleSide}));
      bowl.position.y = 1.45; bowl.castShadow = true; head.add(bowl);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(1.2, .05, 5, 20), gold);
      rim.rotation.x = Math.PI / 2; rim.position.y = .5; head.add(rim);
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(.03, .03, 1, 5), dark);
      arm.position.y = .6; head.add(arm);
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(.12, 8, 6), new THREE.MeshBasicMaterial({color: 0xff3030}));
      beacon.position.y = 1.15; head.add(beacon);
      box(x + .55, z + .55, .5, .8, .3, red);
      // Task 156: the hold reads in-world, a gold ring filling round the dish's base (outside
      // props, so the see-through window leaves it alone). drawRange counts 6 indices a segment.
      const ringMat = o => new THREE.MeshBasicMaterial({color: 0xffcc33, transparent: true, opacity: o, depthWrite: false, side: THREE.DoubleSide});
      const back = new THREE.Mesh(new THREE.RingGeometry(1.05, 1.3, RING_SEGS), ringMat(.22));
      const fill = new THREE.Mesh(new THREE.RingGeometry(1.05, 1.3, RING_SEGS, 1, Math.PI / 2, -Math.PI * 2), ringMat(.9));
      for (const r of [back, fill]) { r.rotation.x = -Math.PI / 2; r.position.set(x, .15, z); r.visible = false; r.renderOrder = 4; scene.add(r); }
      return {head, beacon, x, z, fall: 0, time: 0, back, fill, sparkAt: 0};
    }
    // Deck 2's security override: a console desk backed onto whichever wall stands beside its tile (the tile itself
    // stays open floor: Santa holds Space within HOLD_RANGE of it). Its screen and lamp are red until the flag, then green.
    let override = null;
    function securityConsole(o) {
      const solid = (tx, ty) => { const t = level.tileAt(tx, ty); return t.solid && !t.door; };
      const face = [[0, -1], [-1, 0], [0, 1], [1, 0]].find(([dx, dy]) => solid(o.x + dx, o.y + dy)) || [0, 0];   // north or west first: the camera looks from the south-east and hides the other two
      const g = new THREE.Group(); g.position.set(o.x + .5 + face[0] * .3, 0, o.y + .5 + face[1] * .3);
      g.rotation.y = face[0] ? (face[0] > 0 ? Math.PI / 2 : -Math.PI / 2) : face[1] < 0 ? Math.PI : 0;   // local -z looks out into the room
      props.add(g);
      const part = (geo, mat, px, py, pz) => { const m = new THREE.Mesh(geo, mat); m.position.set(px, py, pz); m.castShadow = true; m.receiveShadow = true; g.add(m); return m; };
      const navy = material(0x1b2a4a), lit = new THREE.MeshBasicMaterial({color: 0xff3a3a});
      part(new THREE.BoxGeometry(.92, .78, .34), navy, 0, .39, 0);
      part(new THREE.BoxGeometry(.98, .05, .4), gold, 0, .8, 0);
      part(new THREE.BoxGeometry(.98, .05, .4), gold, 0, .03, 0);
      part(new THREE.BoxGeometry(.8, .04, .3), dark, 0, .86, -.02).rotation.x = .35;
      part(new THREE.BoxGeometry(.58, .38, .04), dark, 0, 1.14, .15).rotation.x = .18;
      part(new THREE.BoxGeometry(.5, .3, .03), lit, 0, 1.14, .12).rotation.x = .18;
      part(new THREE.SphereGeometry(.06, 8, 6), lit, .34, .93, -.1);
      return {flag: o.sets, lit, time: 0};
    }
    for (const objective of def.objectives || []) {
      if (objective.x === undefined) continue;
      const x = objective.x + .5, z = objective.y + .5;
      if (objective.sets === 'mast_cut') { dish = uplink(x, z); continue; }
      if (objective.sets === 'gangplank_out') continue;   // task 165: the winch is yacht.js's (with its collider)
      if (objective.sets === 'rudolph_on') continue;   // task 175: the Rudolph Protocol console is blackout.js's
      if (objective.sets === 'bookcase_open' || objective.sets === 'shrine_defiled') continue;   // task 235: the lever and the idol are shrine.js's
      if (objective.sets === 'deck2_bridge_open') { override = securityConsole(objective); continue; }   // Deck 2: a desk console, not a mast
      cylinder(x, z, .15, 3.8, dark, 8);
      mesh(new THREE.BoxGeometry(.9, .22, .22), gold, x, 3.72, z);
    }
    if (def.boss?.helipad) {
      const [x, y] = def.boss.helipad;
      const ring = mesh(new THREE.TorusGeometry(1.3, .08, 5, 24), gold, x + .5, .04, y + .5);
      ring.rotation.x = -Math.PI / 2;
    }
    let checkpoint = null;
    let objectiveHold = 0;
    const holds = new Map();   // objective -> seconds held so far
    let prompt = '';
    let holding = null;   // task 156: {text, p} while Santa's in range of a hold objective, for play.js's big prompt
    let actionHeld = false;
    // Companionways (levels.js `stairs`, which has the fields): Space within STAIR_RANGE tiles of either end of a pair
    // carries Santa to the other end, facing the way that end says. The trip itself is PortStairs's (stairs.js: the
    // fade, the move at its darkest, the camera snap, the deck's name) through its travel(trip); with no stairs.js,
    // or one that turns the trip down, he is moved here at once, as a hatch moves him.
    //   trip = {stair, from, to, face, stamp, goingUp}   from / to: the two [x, y] tiles; face: radians on arrival;
    //          stamp: the deck he is going to; goingUp: he left the lower end (a). trip.arrive() does the move.
    // Not in the first-person finale (cp_boss stands him on a lower end), in the gift box, or with a man held or dragged.
    const STAIR_RANGE = 1.25, STAIR_BUSY = 3, STAIR_COOLDOWN = .85;   // tiles; s a trip may take before the stairs answer again
    const stairs = def.stairs || [];
    let stairPrompt = '', stairLocked = false, stairHere = null, stairBusy = null, stairCooldown = 0;
    const inFinale = () => !!def.finale && triggered.has(def.finale.trigger) && !flags.has(def.finale.until);
    const stairsDriver = () => { const S = window.PortStairs; return S && (S.current || S); };
    function nearStairs() {
      let best = null, bd = STAIR_RANGE;
      for (const stair of stairs) for (const at of [0, 1]) {
        const end = at ? stair.b : stair.a, d = Math.hypot(player.x - end[0] - .5, player.y - end[1] - .5);
        if (d < bd) { bd = d; best = {stair, at}; }
      }
      return best;
    }
    // Santa leaves end `at` (0: a, 1: b) of a pair for the other. False: not now.
    function takeStairs(stair, at) {
      const driver = stairsDriver();
      if (stairBusy || stairCooldown > 0 || (driver && driver.busy)) return false;
      const from = at ? stair.b : stair.a, to = at ? stair.a : stair.b, face = at ? stair.aFace : stair.bFace, goingUp = at === 0;
      const arrive = () => {
        let ax = to[0] + .5, ay = to[1] + .5;
        if (Number.isFinite(face)) {
          player.angle = face;
          const sx = ax + Math.cos(face) * .55, sy = ay + Math.sin(face) * .55;
          if (world.canOccupy(sx, sy)) { ax = sx; ay = sy; }
        }
        player.x = ax; player.y = ay;
        stairCooldown = STAIR_COOLDOWN;
      };
      const trip = {stair, from, to, face, stamp: goingUp ? stair.aStamp : stair.bStamp, goingUp, arrive};
      const travel = opts.onStairs || (driver && typeof driver.travel === 'function' ? info => driver.travel(info) : null);
      let taken = false;
      try { taken = travel ? travel(trip) !== false : false; } catch (err) { console.error('stairs:', err); }
      if (!taken) arrive();
      stairBusy = {to, t: STAIR_BUSY};
      return true;
    }
    function updateStairs(dt, pressed) {
      stairPrompt = ''; stairLocked = false; stairHere = null;
      if (stairCooldown > 0) stairCooldown = Math.max(0, stairCooldown - dt);
      if (stairBusy) {   // until he has landed and let go of Space, or the trip never came off
        const there = Math.hypot(player.x - stairBusy.to[0] - .5, player.y - stairBusy.to[1] - .5) < STAIR_RANGE;
        if ((there && !pressed && !actionHeld) || (stairBusy.t -= dt) <= 0) {
          if (there) stairCooldown = Math.max(stairCooldown, STAIR_COOLDOWN);
          stairBusy = null;
        }
        return;
      }
      if (stairCooldown > 0 || !stairs.length || holding || inFinale() || player.inBox || player.bagging || player.dead) return;
      const near = nearStairs();
      if (!near) return;
      const {stair, at} = near;
      stairHere = {stair, end: at ? 'b' : 'a'};
      if (stair.needs && !flags.has(stair.needs)) { stairLocked = true; stairPrompt = stair.lockedText || 'LOCKED'; return; }
      if (player.slow != null && player.slow < 1) { stairLocked = true; stairPrompt = 'HANDS FULL · PUT HIM DOWN FIRST'; return; }   // combat.js: a man held or dragged
      stairPrompt = (window.PortGamepad?.enabled ? 'A' : 'SPACE') + ' · ' + ((at ? stair.bLabel : stair.aLabel) || 'STAIRS');
      if (pressed && takeStairs(stair, at)) stairPrompt = '';
    }
    world.setLocks(def.locks, flags);
    world.setCodes(def.codes);

    function snapshot(at) {
      const finale = def.finale;
      return {
        floor: level.id, x: at ? at.x + .5 : player.x, y: at ? at.y + .5 : player.y,
        flags: [...flags], triggered: [...triggered], doors: world.snapshotDoors(),
        codes: world.snapshotCodes(),
        evidence: [...evidence.keys()].filter(id => !evidence.get(id).visible),
        mode: finale && triggered.has(finale.trigger) && !flags.has('floor_clear') && (!flags.has(finale.until) || flags.has('boss_down')) ? 'finale' : 'sneak',
      };
    }
    function checkpointWhen(when) {
      const at = (def.checkpoints || []).find(c => c.when === when);
      if (at) checkpoint = snapshot(at);
      return checkpoint;
    }
    function setCheckpoint(saved) { checkpoint = saved; }
    function restore(saved = checkpoint) {
      if (!saved || saved.floor !== level.id) return null;
      player.x = saved.x; player.y = saved.y;
      flags.clear(); for (const flag of saved.flags || []) flags.add(flag);
      triggered.clear(); for (const id of saved.triggered || []) triggered.add(id);
      world.restoreDoors(saved.doors);
      world.restoreCodes(saved.codes);
      if (level.syncBridges) level.syncBridges(flags);   // task 165: the gangplank goes with its flag
      for (const [id, obj] of evidence) obj.visible = !SUN_DECK_SKIP.has(id) && !(saved.evidence || []).includes(id);
      objectiveHold = 0;
      actionHeld = false;
      stairBusy = null; stairPrompt = ''; stairLocked = false; stairHere = null;
      return saved.mode || 'sneak';
    }
    function setFlag(name) {
      if (flags.has(name)) return;
      flags.add(name);
      onFlag(name);
      checkpointWhen(name);
    }
    let fog = null;   // task 147: ground fog over the outdoor decks (fx/fog.js), on a floor with weather.fog
    function update(dt, keys) {
      if (def.weather?.fog && window.FX && !(fog && fog.alive)) fog = FX.spawn('fog', {x: player.x, y: 0, z: player.y}, {ambient: def.ambient});
      prompt = ''; holding = null;
      if (level.syncBridges) level.syncBridges(flags);   // task 165: water until gangplank_out, then planks
      for (const skip of def.implies || []) {   // levels.js `implies`: beats that count as done once a later one has happened, quietly
        if (!triggered.has(skip.when) && !flags.has(skip.when)) continue;
        for (const id of skip.triggers || []) triggered.add(id);
        for (const flag of skip.flags || []) flags.add(flag);
      }
      const action = keys.has('Space'), pressed = action && !actionHeld;
      let hatched = false;
      if (!inFinale()) {
        for (const a of def.artifacts || []) {   // walk over it (as in 2D), or Space from a step away — never mid-boss fight!
          if (SUN_DECK_SKIP.has(a.id)) continue;
          if (a.id === 'yacht_receipt' && window.Port3D?.galleyChef && !flags.has('galley_chef_down')) continue;
          const obj = evidence.get(a.id), d = Math.hypot(player.x - a.x - .5, player.y - a.y - .5);
          if (obj.visible && (d < .7 || (d < 1.25 && action && !actionHeld))) {
            obj.visible = false; onFlag('evidence:' + a.id);
            if (RECORDS_DESKS.has(a.id) && !flags.has('records_first_desk')) setFlag('records_first_desk');
            break;
          }
        }
      }
      for (const c of def.combos || []) {   // Luke, 2026-11-16: a flag for a set of things all done (every desk in the Records Office searched)
        if (!flags.has(c.sets) && (c.evidence || []).every(id => evidence.has(id) && !evidence.get(id).visible) &&
            (c.triggers || []).every(id => triggered.has(id)) && (c.flags || []).every(f => flags.has(f))) setFlag(c.sets);
      }
      if (action && !actionHeld) {
        for (const hatch of def.hatches || []) {
          if (!flags.has(hatch.needs)) continue;
          const ends = [hatch.a, hatch.b];
          const at = ends.findIndex(([x, y]) => Math.hypot(player.x - x - .5, player.y - y - .5) < 1.1);
          if (at >= 0) { player.x = ends[1 - at][0] + .5; player.y = ends[1 - at][1] + .5; hatched = true; break; }
        }
      }
      actionHeld = action;
      for (const objective of def.objectives || []) {
        if (dish && objective.sets === 'mast_cut') {   // the beacon blinks until it's cut, then the dish topples
          const cut = flags.has('mast_cut');
          dish.time += dt; dish.beacon.visible = !cut && dish.time % 1 < .5;
          if (cut && !dish.fall && window.FX) FX.spawn('burst', {x: dish.x, y: 2.8, z: dish.z}, {size: 1.6});
          dish.fall = cut ? Math.min(1, dish.fall + dt * 1.2 + .001) : 0;
          dish.head.rotation.z = -.5 - dish.fall * dish.fall * 1.05;
        }
        if (objective.x === undefined || flags.has(objective.sets)) continue;
        if (objective.after && !flags.has(objective.after)) continue;   // task 165: the winch does nothing before the mast
        // Each console keeps its own hold (task 235: one shared timer was zeroed every frame by any earlier console
        // Santa wasn't at, so only the first unfinished one on the floor could ever fill). keep: the hold stays
        // where it was when Space is let go or he steps away (the shrine: ten seconds of spraying, in all).
        const reach = objective.reach || HOLD_RANGE;
        if (Math.hypot(player.x - objective.x - .5, player.y - objective.y - .5) > reach) { if (!objective.keep) holds.delete(objective); continue; }
        objectiveHold = keys.has('Space') ? (holds.get(objective) || 0) + dt : objective.keep ? holds.get(objective) || 0 : 0;
        holds.set(objective, objectiveHold);
        const spraying = keys.has('Space');
        const p = Math.min(1, objectiveHold / objective.hold), held = Math.round(10 * p);
        prompt = objective.text.toUpperCase() + ' · HOLD SPACE ' + (held ? '█'.repeat(held) + '░'.repeat(10 - held) : '');
        holding = {text: objective.text.toUpperCase(), p, active: spraying};
        if (dish && objective.sets === 'mast_cut' && objectiveHold > 0 && window.FX && (dish.sparkAt -= dt) <= 0) {
          dish.sparkAt = .5;   // sparks off the control box every half second while Santa works it
          FX.spawn('burst', {x: dish.x + .55, y: .85, z: dish.z + .55}, {size: .45, colors: ['gold', 'white']});
        }
        if (objectiveHold >= objective.hold) { setFlag(objective.sets); objectiveHold = 0; holds.delete(objective); holding = null; prompt = ''; }   // task 175: no stale HOLD SPACE under the call
        break;
      }
      updateStairs(dt, pressed && !hatched);   // after the consoles: a hold in reach keeps Space
      if (!prompt && stairPrompt) prompt = stairPrompt;
      if (override) {
        override.time += dt;
        override.lit.color.setHex(flags.has(override.flag) ? 0x3dff86 : override.time % 1 < .55 ? 0xff3a3a : 0x5a1010);
      }
      if (dish) {
        const show = !!holding && !flags.has('mast_cut');
        dish.back.visible = dish.fill.visible = show;
        if (!objectiveHold) dish.sparkAt = 0;
        dish.fill.geometry.setDrawRange(0, 6 * Math.round(RING_SEGS * (holding ? holding.p : 0)));
      }
      world.blinkLocks(dt);
      if (level.tileAt(Math.floor(player.x), Math.floor(player.y)).exit) setFlag('floor_clear');
    }
    checkpoint = snapshot();
    return {props, evidence, update, setFlag, checkpointWhen, setCheckpoint, restore, snapshot,
      // Companionways, read only: the line for the HUD ('' when he is at neither end), whether it is a refusal (locked,
      // hands full), which end he is at ({stair, end: 'a' | 'b'}) and whether a trip is under way. takeStairs(stair, at)
      // starts one from end at (0: a, 1: b) whatever the key.
      stairs, takeStairs, get stairPrompt() { return stairPrompt; }, get stairLocked() { return stairLocked; },
      get stairHere() { return stairHere; }, get stairBusy() { return !!stairBusy; },
      get checkpoint() { return checkpoint; }, get prompt() { return prompt; }, get holding() { return holding; }};
  }
  return {create};
}());
