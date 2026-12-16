// Task 220, Doom Rooms (Jamie's idea, 2026-11-12, TASKS.md row 197): "certain rooms go first person off the
// main 3D map". The smallest real version: ONE room on Level 1.
//
// Walking into a Doom Room switches the game to first person with the finale's own machinery (index.html's
// mode 'finale': fps.js's shotgun, controls, status bar and guide, half damage, sprites3d's facing-the-viewer
// mercenaries). NO CARD AND NO PAUSE (2026-11-26): the fight is live the frame he steps in, and the room's title is
// stamped over it for a second (SETTINGS.stamp), drawn over the play, never holding a key or the clock. The door locks
// behind Santa; the room's mercenaries are the only people in the world while it lasts (waves.js's bench(), scoped to
// "not in this room"); the last one down unlocks the door, a short beat, then the overhead sneak camera again. The
// floor's own patrol guards who stood in the room, or belong in it, stay down with it (keepDown below).
// Checkpoints (sack.js's bag API, as a won deck fight or the mast cut): one at the door on the way in, so a
// death inside restarts at the door with the room as it was; one when the room is cleared, so it stays cleared.
//
// The rooms are data (ROOMS below). levels.js is Luke's and is not edited: extend() adds the room's
// mercenaries to the loaded level before Stealth.init (as PortWaves.extend does) and a door lock to def.locks
// (as PortBlackout.extend does). The lock's flag is set whenever no fight is on, so off a fight the door is
// an ordinary door.
//
// THE SWITCH: #doomrooms=on | off in the address (kept in this browser, localStorage 'wolfepstein.doomrooms');
// on by default. Off when the page loads: nothing is added to the level at all, the room is as on master.
// PortDoomRooms.set(on) flips it in play (the room's mercenaries then just stay off the stage).
// TEST LINK: index.html#nodrop&skip&all&doomroom drops Santa at the room's door (#doomroom=dark: with the
// Rudolph Protocol already on, as it is in a real run). #doomroom=<a room's id> (yacht_salon, yacht_galley,
// records_ambush, dock_manager): at that room's door, with the flag it waits for (`on`) already set.
window.PortDoomRooms = (function () {
  'use strict';
  const KEY = 'wolfepstein.doomrooms';
  const SETTINGS = {
    bossBeat: 2.6,   // the same after a boss: long enough to watch him turn back and fall
    beat: 1.4,       // real s in first person after the last mercenary falls, before the camera lifts
    stamp: 1.15,     // real s the room's title is stamped over the live fight (nothing waits for it)
    stampIn: .1, stampOut: .3,   // seconds to fade in and out
    settle: .6,      // real s a `settle` room's flag has to have been set, with no call, card or video up, before it starts
    inset: .4,       // tiles inside the room's walls Santa has to be before it starts (clear of the door tile)
    openDoor: true,  // the door swings open by itself when the room is cleared (false: unlocked, Space opens it)
    keepDown: true,  // clearing a room also takes the floor's own guards who stood in it, or belong in it, off the board
    // A boss's health, on him: a bar over his head, as wide as he is (it shrinks as he backs off). head: tiles to the top
    // of him at scale 1; width: tiles across at scale 1; min / max: its width's limits, x the HUD's font size; thick:
    // its height, x the same; top / bottom: where on the screen it stops (x font size from the top; share of the height);
    // drain: how fast the pale sliver of a fresh wound runs out, health a second.
    bar: {head: 2.35, gap: .14, width: 1.45, min: 3.2, max: 11, thick: .36, top: 4.8, bottom: .72, drain: .45},
  };
  // Per floor. Tiles; rect is [x0, y0, x1, y1] inclusive (the same shape as levels.js's zones).
  //   rect    the room's floor
  //   door    its door (locked for the fight)
  //   stand   the tile outside the door where a death brings Santa back
  //   face    which way he looks as first person starts (radians; 0 = east)
  //   title   what is stamped over the fight as it starts (else `name`, else DOOM ROOM)
  //   line    a line of the room's own (the old card's; nothing shows it now)
  //   mercs   [spawnX, spawnY, delay, rushTile, ...]; the crew waits offstage, then runs in from cover
  //   reinforceFrom  index of the first guard in the second push
  //   flanks  [guard index, fight time, tile] for a second push after the entrance
  //   tray    a MILK & COOKIES tray (fps.js's, +40), or null
  //   on      the fight waits for this flag instead of starting on the way in (an ambush: he is already inside)
  //   settle  with `on`: it also waits for the screen (see ready() below), so it never starts over a video or a call
  const ROOMS = {
    floor1_yacht: [{
      id: 'depot_office',
      name: 'DEPOT OFFICE',
      optional: true,
      rect: [86, 24, 93, 29],
      door: [85, 27],
      stand: [84, 27],
      face: 0,
      line: 'JELLYBEANS SAYS IT IS JUST AN OFFICE.',
      mercs: [
        [93, 24, .22, [91, 24], [89, 25]],
        [93, 26, .52, [92, 27], [90, 27]],
        [93, 29, .36, [91, 29], [89, 28]],
        [92, 25, .74, [90, 25], [88, 25]],
        [93, 25, 2.5, [91, 25], [88, 25]],
        [93, 28, 2.85, [92, 29], [88, 29]],
        [93, 27, 3.2, [91, 27], [89, 27]],
      ],
      reinforceFrom: 4,
      flanks: [[0, 4.1, [87, 24]], [2, 4.8, [87, 29]]],
      tray: [87, 29],
    }, {
      // The yacht's salon, north off the lower-deck corridor: merc_6's loop and steward_3's beat (keepDown).
      id: 'yacht_salon',
      title: 'THE SALON',
      optional: true,
      rect: [122, 34, 137, 41],
      door: [129, 42],
      stand: [129, 43],
      face: -Math.PI / 2,
      mercs: [
        [123, 36, .28, [124, 37], [126, 38]],
        [130, 34, .78, [130, 37]],
        [135, 35, .45, [135, 37], [133, 39]],
        [122, 41, .6, [124, 41], [126, 39]],
        [122, 34, 2.35, [125, 35], [127, 37]],
        [137, 34, 2.75, [134, 36], [133, 38]],
        [137, 40, 3.15, [135, 40], [132, 40]],
      ],
      reinforceFrom: 4,
      flanks: [[4, 4.4, [126, 40]], [5, 4.9, [133, 40]]],
      tray: [123, 40],
    }, {
      // The galley, south off the same corridor: steward_2's counter (keepDown).
      id: 'yacht_galley',
      title: 'THE GALLEY',
      optional: true,
      rect: [130, 45, 137, 52],
      door: [134, 44],
      stand: [134, 43],
      face: Math.PI / 2,
      mercs: [
        [131, 48, .22, [130, 48], [130, 46]],
        [137, 49, .45, [137, 47], [136, 46]],
        [131, 52, .82, [132, 49], [134, 48]],
        [137, 46, 2.25, [136, 46], [134, 46]],
        [130, 52, 2.65, [131, 50], [133, 48]],
        [137, 52, 3.05, [135, 51], [134, 49]],
      ],
      reinforceFrom: 3,
      tray: [136, 46],
    }, {
      // The Records Office, once all five desks are searched (levels.js `combos` sets the flag; videos.js plays the
      // flag's video first). He is inside already: the door at the foot of the passage locks and they are on him.
      id: 'records_ambush',
      on: 'records_searched',
      settle: true,
      title: 'RECORDS AMBUSH',
      rect: [25, 32, 39, 40],
      door: [32, 44],
      stand: [32, 45],
      face: Math.PI / 2,
      mercs: [
        [25, 39, .22, [26, 40], [29, 40]],
        [38, 35, .4, [37, 36], [34, 36]],
        [39, 39, .72, [39, 40], [35, 40]],
        [25, 33, 2.2, [27, 36], [30, 38]],
        [39, 33, 2.65, [36, 36], [34, 38]],
        [32, 36, 3.1, [32, 38], [32, 40]],
      ],
      reinforceFrom: 3,
      tray: [32, 32],
    }],
  };
  // Task 235, a boss's stages (index 0 = stage 1). scale: his size on screen; range, damage, every: his blow
  // (stealth.js's melee attack; windup is the tell, sprites3d's attack frames 0-2). intro: the stage he has
  // reached before the fight proper; hold / morph: s he stands in an intro stage, and s a change takes.
  const BOSS = {
    intro: 4, hold: .7, morph: .9, windup: .44,   // windup: the tell before a blow (was .5; Jamie 2026-11-22 "not threatening": a touch quicker, still readable)
    // The scene before the fight, watched from the overhead camera: he walks in along the room's `walk` tiles at
    // `pace` tiles a second, stops, says his line backwards (`says`, shown reversed), turns through the intro stages,
    // and only then is it first person. after: s the last stage is held before first person.
    pace: 1.7, pause: 1.3, after: 1.0, says: "I'M JUST THE DOCK MANAGER",
    // He walks right up to the shrine and sees what Santa did to it before anything else (Luke): `freak` lines, one
    // after another, each held `freakHold` s, while he shakes on the spot facing the idol. Then he turns on Santa.
    freak: ['NO. NO, NO, NO.', 'WHO PUT THE CANDLES OUT?!', 'DO YOU KNOW WHAT HE DOES TO ME NOW?'], freakHold: 1.25, shake: .05,
    // The red light on him (Luke: "the red light to illuminate the dock manager as he goes through the
    // transformations"): a lamp that goes where he goes. lamp: its strength standing / while he changes / in the
    // fight between changes; it flickers, and dies with him. gore: the burst when he is killed (fx burst pieces).
    lamp: {color: 0xff7254, idle: 4.5, morph: 9, fight: 5.5, reach: 6, height: 1.75},
    mark: [69, 7],   // a diagonal, with enough distance to frame him against the shrine
    gore: [0xff5fa8, 0xc8142a, 0x7a2aa8],
    iso: 1.42,   // keep the overhead scene readable at the scale required by the FP vault
    // Idle silhouettes are 292 px tall. Space the stages visibly and keep the last one under the room ceiling.
    scale: [.57, .63, .69, .76, .83, .91, .99],
    // Silhouette heights of the eight morph cells (row 3), measured from the sprite baseline.
    morphHeight: [
      [292, 291, 283, 296, 302, 286, 288, 292],
      [292, 291, 283, 296, 302, 286, 288, 292],
      [292, 291, 283, 296, 302, 286, 288, 292],
      [292, 291, 280, 296, 302, 283, 288, 292],
      [292, 291, 283, 292, 302, 286, 288, 292],
      [292, 291, 283, 296, 302, 286, 288, 292],
    ],
    // Weak-point hit zones, one list a stage (448 px cell coordinates). Playtest 7 (Jamie & Luke, 08:28-09:55): "it's
    // the first time you're seeing a demon so it should just be the demon. Get rid of the hit zones on the dock
    // manager." Every stage is empty: no sigils, no ARMORED / SEALED, a shot anywhere on him lands its full damage.
    // (The old face / chest spots were, stage 4-7: [246,185]+[244,254], [269,190]+[242,259], [267,195]+[255,244],
    // [281,202]+[273,276], radius 24 / 25, if they are ever wanted back.)
    spots: [[], [], [], [], [], [], []],
    // Playtest 7 (Luke): he walks in, he doesn't glide. A lurching, heavy stride: speed surges on each push-off
    // (min: the share of `pace` at the bottom of a step), `rate` steps a second, a thud on each footfall.
    stride: {rate: 2.1, min: .5},
    // Playtest 7 (Jamie & Luke): "he should be a little more dangerous... a tentacle whip / claw grab, and if he grabs
    // you he slams you to the ground, takes like half your health, if you get too close". From the fighting stages:
    //   near / far  tiles: the reach he lashes from (closer than near is his ordinary claw)
    //   first       s into the fight before the first lash; every: s between lashes by stage (5, 6, 7)
    //   windup      s of the tell: the tentacle coils back over his shoulder, glowing, and he stops
    //   lock        share of the windup at which it picks its spot (where Santa is then): strafe or roll after that
    //   lash        s for the claw to cross to the spot; catch: tiles from the spot that still counts as caught
    //   interrupt   damage dealt to him during the tell that snaps it back (he flinches, a short cooldown)
    //   grab / slam s held and lifted, then the slam; hold: tiles in front of him he is hauled to
    //   damage      health the slam takes (half of 100), capped at `floor` left over from a healthy Santa (over `mercy`)
    //   throw       tiles he is flung back after it, over `throwT` s
    whip: {near: 1.25, far: 5.2, first: 3.2, every: [7.5, 6.5, 5.6], windup: .9, lock: .72, lash: .24, catch: .78,
      interrupt: 34, interruptCd: 3.2, grab: .8, slam: .32, hold: 1.2, damage: 50, floor: 1, mercy: 26, throw: 2.1, throwT: .38, segments: 24},
    // Playtest 7: "the doom room is in an extra liminal dimensional space". The FP fight opens out into a round vaulted
    // chamber far wider than the office: c centre (tiles), r the floor's radius, wall / height the vault, pillars on a
    // ring at pillarRing, idol the shrine's statue (a solid round), all of it gone again when the fight is.
    liminal: {cx: 71.5, cy: 10, r: 9, wall: 9.7, height: 7.6, pillars: 8, pillarRing: 7.1, pillarR: .5, idol: [71.5, 5.35, .8], safe: [71, 11]},
    // Jamie, 2026-11-22 (07:50): "he wasn't threatening". A little more reach and a quicker blow each stage, and he
    // closes faster (chase: tiles a second, against a guard's 2.4) and keeps Santa in a wider eye (sight, degrees),
    // so standing back and pumping the shotgun isn't free. Damage is as it was (Nice still halves it in first person).
    range: [1.4, 1.4, 1.6, 1.75, 1.95, 2.15, 2.35],
    damage: [[4, 6], [4, 6], [7, 10], [8, 12], [10, 14], [12, 16], [14, 19]],
    every: [1.45, 1.45, 1.35, 1.25, 1.15, 1.05, .95],
    chase: [2.5, 2.5, 2.6, 2.75, 2.9, 3.0, 3.1],
    sight: 70,
    // Beating him (Jamie: "no reward for beating him"): score, cookies, presents, coal, .22 ammo, and Santa patched up to at
    // least `floor` health (or `heal` more, whichever is bigger) so he doesn't limp out of the room.
    reward: {score: 500, cookie: 2, present: 2, coal: 5, pistol: 6, heal: 25, floor: 60,
      text: 'THE DOCK MANAGER IS BANISHED · +500 · +2 COOKIES · +2 PRESENTS · DOOR UNLOCKED'},
  };
  const CLEAR_PISTOL = 5;   // .22 pistol rounds awarded on clearing a regular Doom Room (up to pistolMax)
  // Playtest 7, lane 4: an optional Yacht Galley Chef knife fight (galleychef.js) can take the galley over. When it says
  // so (window.PortGalleyChef.ownsGalley), the galley is no Doom Room at all: no crew, no lock, no fight, no marker.
  const galleyOwned = () => { try { return !!(window.PortGalleyChef && window.PortGalleyChef.ownsGalley); } catch (e) { return false; } };
  const skipped = r => !!r && r.id === 'yacht_galley' && galleyOwned();
  const PREFIX = 'doom_';
  const openFlag = r => PREFIX + r.id + '_open', clearFlag = r => PREFIX + r.id + '_clear';
  const mercId = (r, i) => PREFIX + r.id + '_' + (i + 1);

  let on = true, fromUrl = false, start = null;
  try { const v = localStorage.getItem(KEY); if (v === 'off') on = false; else if (v === 'on') on = true; } catch (e) { /* storage blocked */ }
  for (const part of [location.search.slice(1), location.hash.slice(1)]) {
    const q = new URLSearchParams(part);
    if (q.has('doomrooms')) { on = !['off', '0', 'false', 'no'].includes(String(q.get('doomrooms')).toLowerCase()); fromUrl = true; }
    if (q.has('doomroom')) start = q.get('doomroom') || 'door';
  }
  if (fromUrl) try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch (e) { /* storage blocked */ }
  const loaded = on;   // what the level was built with: off at load = nothing of ours in it
  function set(value, quiet) {
    on = !!value;
    if (!quiet) try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch (e) { /* storage blocked */ }
  }

  // Before Stealth.init(level) and the level controller: the rooms' mercenaries and door locks.
  function extend(level, def) {
    // Task 235: levels.js `setpieces` are rooms too (Luke's data, the same shape), with three more fields:
    //   on     the fight waits for this flag (the shrine defiled) instead of starting on the way in
    //   boss   {name, hp, look, stages}: ONE enemy, standing at `enters`, in place of `mercs`. He has no gun: he
    //          closes and claws. look names his animated first-person sheets, fp/<look>_s1 .. _s<stages>
    //          (tools/gen_dock_manager.py; sprites3d.js's animFrame plays them). He comes in as stage 1 and, once
    //          Santa has seen him, turns through the first stages by himself (BOSS.intro); after that each
    //          stage is a share of his health gone. BOSS below has the size, reach and blow of each stage
    //   opens  a door inside the room that swings open as it starts (the bookcase); sets: a flag when it's won
    const pieces = (def.setpieces || []).filter(p => p.rect && p.door).map(p => ({face: 0, tray: null, ...p,
      name: p.name || p.id.toUpperCase(), line: p.line || '', mercs: p.boss ? [p.enters] : (p.mercs || [])}));
    const rooms = loaded ? [...(ROOMS[def.id] || []), ...pieces].filter(r => !skipped(r)) : null;
    if (!rooms || !rooms.length || def.doomRooms) return [];
    def.doomRooms = rooms;
    const ids = [];
    for (const r of rooms) {
      r.mercs.forEach(([x, y], i) => {
        level.guards.push({id: mercId(r, i), type: 'guard', x: x + .5, y: y + .5, angle: Math.PI, ambush: false, patrol: null});
        ids.push(mercId(r, i));
      });
      def.locks = [...(def.locks || []), {x: r.door[0], y: r.door[1], needs: openFlag(r), text: 'LOCKED. CLEAR THE ROOM.'}];
    }
    return ids;
  }

  // The white falloff is shared by the bulb halos and the spill on the floor.
  function doorGlowTexture(THREE) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 32;
    const ctx = canvas.getContext('2d'), gradient = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
    gradient.addColorStop(0, 'rgba(255,255,255,1)');
    gradient.addColorStop(.35, 'rgba(255,255,255,.5)');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 32, 32);
    return new THREE.CanvasTexture(canvas);
  }

  function doorwayLights(THREE, scene, rooms, door) {
    const texture = doorGlowTexture(THREE);
    const glow = {map: texture, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false};
    const wire = new THREE.MeshLambertMaterial({color: 0x14372a});
    const glassOn = new THREE.MeshBasicMaterial({toneMapped: false});
    const glassOff = new THREE.MeshPhongMaterial({shininess: 65, specular: 0x24272b});
    const bulbGeo = new THREE.LatheGeometry([[0, 0], [.030, 0], [.052, .039], [.047, .083], [.024, .123], [0, .141]]
      .map(([radius, height]) => new THREE.Vector2(radius, height)), 8);
    const socketGeo = new THREE.CylinderGeometry(.033, .039, .048, 7);
    const spillGeo = new THREE.PlaneGeometry(1.34, 2.10).rotateX(-Math.PI / 2);
    const brass = new THREE.MeshLambertMaterial({color: 0xb78c42, emissive: 0x634416, emissiveIntensity: .35});
    const caseGeo = new THREE.CylinderGeometry(.032, .037, .20, 8);
    const dummy = new THREE.Object3D(), v = (x, y, z) => new THREE.Vector3(x, y, z);
    const fixtures = [];
    for (const r of rooms) {
      const d = door(r);
      if (!d) continue;
      const [x, y] = r.door, [sx, sy] = r.stand;
      const side = Math.sign(d.alongX ? sy - y : sx - x);
      // Render on the fixed frame, never on the swinging or sliding panel. The
      // secret door panel fills its tile, so its cord sits farther out.
      const depth = d.frame ? .20 : .52;
      const top = (d.frame ? 2.39 : d.h + .15) + .20;
      const root = new THREE.Group();
      root.name = 'doom-door-lights:' + r.id;
      root.position.set(x + .5, 0, y + .5);
      root.rotation.y = d.alongX ? 0 : Math.PI / 2;
      root.visible = false;
      scene.add(root);

      const cord = new THREE.CurvePath();
      const left = v(-.49, top, side * depth), right = v(.49, top, side * depth);
      const foot = side * (depth + .035);
      cord.add(new THREE.LineCurve3(v(-.46, .22, foot), left));
      cord.add(new THREE.QuadraticBezierCurve3(left, v(0, top - .25, side * (depth + .10)), right));
      cord.add(new THREE.LineCurve3(right, v(.46, .22, foot)));
      root.add(new THREE.Mesh(new THREE.TubeGeometry(cord, 36, .020, 5, false), wire));

      const count = 19;
      const bulbs = new THREE.InstancedMesh(bulbGeo, glassOff, count);
      bulbs.instanceMatrix.setUsage(THREE.StaticDrawUsage);
      const sockets = new THREE.InstancedMesh(socketGeo, wire, count);
      const haloPos = [];
      for (let i = 0; i < count; i++) {
        const p = cord.getPoint((i + .4) / count);
        dummy.position.copy(p);
        dummy.rotation.set(side * (i % 2 ? 1.95 : 1.55), 0, (i % 3 - 1) * .23);
        dummy.updateMatrix();
        sockets.setMatrixAt(i, dummy.matrix);
        dummy.translateY(.018);
        dummy.updateMatrix();
        bulbs.setMatrixAt(i, dummy.matrix);
        dummy.translateY(.052);
        haloPos.push(...dummy.position.toArray());
      }
      const haloGeo = new THREE.BufferGeometry();
      if (r.optional) {
        // Two short brass casings on the exterior threshold.
        for (const [u, z, turn] of [[.27, .85, .42], [.36, .96, -.64]]) {
          const casing = new THREE.Mesh(caseGeo, brass);
          casing.position.set(u, .038, side * z);
          casing.rotation.set(Math.PI / 2, turn, 0, 'YXZ');
          root.add(casing);
        }
      }
      haloGeo.setAttribute('position', new THREE.Float32BufferAttribute(haloPos, 3));
      const haloColor = new THREE.BufferAttribute(new Float32Array(haloPos.length), 3).setUsage(THREE.DynamicDrawUsage);
      haloGeo.setAttribute('color', haloColor);
      // Points are camera-facing glow sprites, batched into one draw per door.
      const halos = new THREE.Points(haloGeo, new THREE.PointsMaterial({...glow, size: 13, opacity: .60, vertexColors: true}));
      halos.userData.glow = true;
      halos.visible = false;
      const spill = new THREE.Mesh(spillGeo, new THREE.MeshBasicMaterial(glow));
      spill.position.set(0, .025, side * .99);
      spill.material.color.setHex(0xffb66b);
      spill.material.opacity = .25;
      spill.userData.glow = true;
      spill.visible = false;
      root.add(bulbs, sockets, halos, spill);
      fixtures.push({r, root, bulbs, halos, haloColor, spill, glassOn, glassOff, done: null, litAt: -Infinity,
        outsideX: x + .5 + (d.alongX ? 0 : side * .57),
        outsideY: y + .5 + (d.alongX ? side * .57 : 0)});
    }
    // Keep the light in the pool at zero intensity when idle to avoid shader
    // changes as Santa enters and leaves its range.
    const lamp = new THREE.PointLight(0xffbf75, 0, 2.9, 2);
    lamp.name = 'doom-door-light-pool';
    scene.add(lamp);
    return {fixtures, lamp};
  }

  // ---- Lane 2 (2026-12-08): tactical first-person mercenaries. A regular (non-boss) room's crew runs in along its
  // routes as before, then each merc is handed to this: stealth.js's 'hold' (it still turns him, takes his hits,
  // staggers him and puts him down, but no longer walks him or fires its old hitscan), and from here on he strafes
  // across Santa's view, ducks, pops up, telegraphs (g.fpAim 0 -> 1) and fires a visible burst ('guard:burst', guns.js
  // fires the tracers). Escalates room by room (tier 1 -> 3). waves.js's human mercs use the same engine (Tactics).
  // The guard fields (fpTactic, fpDuck, fpStrafeDir, fpAim, fpPop, fpArmor, fpRole, fpFiredAt) are the lanes' contract.
  const ROOM_PROFILES = {
    records_ambush: {tier: 1, hp: 95, roles: ['ducker', 'flanker', 'ducker', 'flanker', 'ducker', 'flanker'],
      burst: {rounds: 2, interval: .13, speed: 16.5, spread: .09, damage: 10, color: 0xffb84d},
      aimTime: .56, fireCd: [1.35, 2.0], duckChance: .55, duckDur: [.85, 1.3], strafeSpeed: 2.45, maxShooters: 2, shellDrops: {2: 'tinsel'}},
    depot_office: {tier: 2, hp: 110, heavyHp: 145, roles: ['ducker', 'heavy', 'flanker', 'ducker', 'flanker', 'heavy', 'ducker'],
      burst: {rounds: 3, interval: .11, speed: 18.5, spread: .08, damage: 14, color: 0xff9b3a},
      aimTime: .48, fireCd: [1.05, 1.6], duckChance: .68, duckDur: [.75, 1.15], strafeSpeed: 2.8, maxShooters: 2, shellDrops: {1: 'buck', 4: 'tinsel'}},
    yacht_salon: {tier: 3, hp: 125, heavyHp: 165, roles: ['flanker', 'heavy', 'ducker', 'heavy', 'flanker', 'ducker', 'heavy'],
      burst: {rounds: 3, interval: .095, speed: 20.5, spread: .07, damage: 18, color: 0xff5a3a}, heavyRounds: 4,
      aimTime: .42, fireCd: [.85, 1.35], duckChance: .75, duckDur: [.65, 1.05], strafeSpeed: 3.15, maxShooters: 3, shellDrops: {1: 'buck', 3: 'tinsel', 5: 'buck'}},
  };
  // range: tiles from Santa a merc likes to keep (pulled out when closer, in when farther); radius: his body for
  // canOccupy; sep: tiles two mercs keep apart; pop: s of the pop-up tween; shoutGap: s between comic shouts; reflex*:
  // the 'santa:fire' duck/juke (s between, tiles, how near his aim); manDown: s between buddy-down reactions;
  // blind: s a telegraph survives without a line on him; reach: tiles he'll start a shot from; personal: no closer.
  const TACTIC = {range: [3.2, 7.5], radius: .32, sep: 1.25, pop: .28, shoutGap: 1.1, reflexGap: .35, reflexRange: 11, reflexDot: .65,
    manDown: 1.6, blind: .6, reach: 14, personal: 1.1, duckFor: {ducker: .85, flanker: .25, heavy: .4, merc: .55}};
  const between = ([lo, hi]) => lo + Math.random() * (hi - lo);
  const emitEvent = (name, detail) => { try { window.dispatchEvent(new CustomEvent(name, {detail})); } catch (e) { /* no CustomEvent */ } };
  // Every fp* field off the guard (all: his role, armour and Doom Room shell drop too).
  function clearTactics(g, all) {
    if (!g) return;
    Object.assign(g, {fpTactic: null, fpDuck: 0, fpStrafeDir: 0, fpAim: 0, fpPop: 0, fpFiredAt: 0});
    if (all) Object.assign(g, {fpArmor: false, fpRole: null, doomShellDrop: null});
  }
  // cfg: {world, player, active(): the fight is on, crew(): the guards this engine may run, profile(g), bounds(g):
  // [x0, y0, x1, y1] a merc stays inside (or null), onDown(g): each frame a crew member is down}
  function Tactics(cfg) {
    const {player} = cfg, world = () => cfg.world;   // (read each call: the vault swaps world.canOccupy / lineOfSight)
    const down = g => Stealth.isDown(g) || g.bagged;
    const clock = () => performance.now() / 1000;
    const SHOUTS = {
      aim: ['KILL THE FAT MAN!', "HE'S TOO JOLLY!", "I DON'T BELIEVE IN YOU!", 'OPEN FIRE!', 'LIGHT HIM UP!', 'STOP BEING SO JOLLY!'],
      aimHeavy: ['KILL THE FAT MAN!', 'OPEN FIRE!', "I DON'T BELIEVE IN YOU!", "HE'S CHECKING IT TWICE!"],
      duck: ['GET DOWN!', "DUCK—IT'S SANTA!", 'HEADS DOWN!', "HE'S TOO JOLLY!"],
      flank: ['FLANK THE FAT MAN!', 'FLANKING!', 'MOVE IN!', "HE'S CHECKING IT TWICE!"],
      man_down: ["MAN DOWN—HE'S REAL!", 'MAN DOWN!', 'THE FAT MAN GOT HIM!'],
    };
    const pickShout = list => list[Math.floor(Math.random() * list.length)];
    let shoutAt = -1e9, reflexAt = -1e9, manDownAt = -1e9;
    const fallen = new Set();
    function telegraph(g, kind, text, color, force) {
      const t = clock();
      if (text && !force && t - shoutAt < TACTIC.shoutGap) text = null;
      if (text) shoutAt = t;
      emitEvent('guard:telegraph', {guard: g, kind, text: text || null, color});
    }
    // Into tactical control: stealth.js's 'hold', and a fresh plan.
    function arm(g, i = 0) {
      Object.assign(g, {state: 'hold', lost: 0, path: null, windup: 0, fpRole: g.fpRole || 'merc', fpDuck: 0, fpAim: 0, fpPop: 0,
        fpStrafeDir: i % 2 ? 1 : -1, angle: Math.atan2(player.y - g.y, player.x - g.x)});
      g.fpTactic = {mode: 'strafe', t: 0, fireCd: .45 + (i % 3) * .28 + Math.random() * .35, duckCd: .6 + Math.random() * .6,
        strafeSwap: .9 + Math.random() * .9, popT: 0, boost: 0, blind: 0, shots: 0, burst: 0, crouch: false};
    }
    const live = g => !!g.fpTactic && !down(g) && !g.offstage && !g.dormant;
    const shooting = g => g.fpTactic.mode === 'telegraph' || g.fpTactic.mode === 'burst';
    function inBounds(g, x, y) {
      const b = cfg.bounds && cfg.bounds(g);
      return !b || (x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3]);
    }
    // A step of (vx, vy): whole if it can, else along one axis. False when the whole step was blocked.
    function tryMove(g, vx, vy) {
      const W = world(), wasIn = inBounds(g, g.x, g.y), pd = Math.hypot(g.x - player.x, g.y - player.y);
      const ok = (x, y) => W.canOccupy(x, y, TACTIC.radius) && (inBounds(g, x, y) || !wasIn) &&
        (Math.hypot(x - player.x, y - player.y) >= TACTIC.personal || Math.hypot(x - player.x, y - player.y) > pd);
      if (ok(g.x + vx, g.y + vy)) { g.x += vx; g.y += vy; return true; }
      if (Math.abs(vx) > 1e-5 && ok(g.x + vx, g.y)) g.x += vx;
      else if (Math.abs(vy) > 1e-5 && ok(g.x, g.y + vy)) g.y += vy;
      return false;
    }
    // Sideways across Santa's view (fpStrafeDir: +1 his right), drawn to the range he likes, clear of his mates.
    function stepMove(g, T, P, dt, k, peers) {
      const ax = g.x - player.x, ay = g.y - player.y, d = Math.hypot(ax, ay) || .001;
      const rx = ax / d, ry = ay / d, tx = -ry, ty = rx;   // out from Santa; the viewer's right, (-sin a, cos a)
      const [near, far] = P.range || TACTIC.range;
      const radial = d < near ? Math.min(1.2, (near - d) * 1.2 + .4) : d > far ? -Math.min(1, (d - far) * .5 + .3) : 0;
      let vx = tx * g.fpStrafeDir + rx * radial * .6, vy = ty * g.fpStrafeDir + ry * radial * .6;
      for (const o of peers) {
        if (o === g) continue;
        const ox = g.x - o.x, oy = g.y - o.y, od = Math.hypot(ox, oy);
        if (od < TACTIC.sep && od > 1e-4) { const push = (TACTIC.sep - od) / TACTIC.sep * 1.4; vx += ox / od * push; vy += oy / od * push; }
      }
      const len = Math.hypot(vx, vy);
      if (len > 1) { vx /= len; vy /= len; }
      const speed = P.strafeSpeed * (T.boost > 0 ? 1.75 : 1) * k * dt;
      if (T.strafeSwap <= 0) { g.fpStrafeDir = -(g.fpStrafeDir || 1); T.strafeSwap = .9 + Math.random() * .9; }
      if (speed > 0 && !tryMove(g, vx * speed, vy * speed)) { g.fpStrafeDir = -(g.fpStrafeDir || 1); T.strafeSwap = .6 + Math.random() * .6; }
    }
    function duck(g, P, hold) {
      const T = g.fpTactic;
      T.mode = 'duck'; T.t = hold || between(P.duckDur); T.duckCd = 1.2 + T.t; g.fpAim = 0;
    }
    function startAim(g) {
      const T = g.fpTactic;
      T.mode = 'telegraph'; T.t = 0; T.blind = 0;
      T.crouch = g.fpRole === 'heavy' && g.fpDuck > .5 && Math.random() < .5;   // a heavy may fire from the crouch
      g.fpAim = .02;
      telegraph(g, 'aim', Math.random() < .62 ? pickShout(g.fpArmor ? SHOUTS.aimHeavy : SHOUTS.aim) : null, '#ff6a4a');
    }
    function fire(g, P) {
      const T = g.fpTactic, B = P.burst, rounds = g.fpRole === 'heavy' && P.heavyRounds ? P.heavyRounds : B.rounds;
      g.angle = Math.atan2(player.y - g.y, player.x - g.x);
      emitEvent('guard:burst', {guard: g, rounds, interval: B.interval, speed: B.speed, spread: B.spread, damage: B.damage, color: B.color});
      g.fpFiredAt = performance.now(); g.fpAim = 0;
      Object.assign(T, {mode: 'burst', shots: rounds - 1, burst: B.interval, t: rounds * B.interval + .08, fireCd: between(P.fireCd)});
    }
    function afterBurst(g, P) {
      const T = g.fpTactic;
      if (Math.random() < P.duckChance * (g.fpRole === 'heavy' ? .5 : 1)) duck(g, P);
      else { T.mode = 'strafe'; if (Math.random() < .5) g.fpStrafeDir = -(g.fpStrafeDir || 1); }
    }
    function reset() { fallen.clear(); manDownAt = -1e9; }
    function tick(dt) {
      if (!cfg.active()) return;
      const crew = cfg.crew() || [];
      const fresh = [];
      for (const g of crew) {
        if (!down(g)) continue;
        if (g.fpTactic || g.fpAim || g.fpDuck) Object.assign(g, {fpTactic: null, fpAim: 0, fpDuck: 0, fpStrafeDir: 0, fpPop: 0});
        if (!fallen.has(g)) { fallen.add(g); fresh.push(g); }
        cfg.onDown && cfg.onDown(g);
      }
      for (const g of fallen) if (!down(g)) fallen.delete(g);   // (stood back up: a coal stun wearing off)
      const peers = crew.filter(live);
      if (fresh.length && peers.length && clock() - manDownAt >= TACTIC.manDown) {   // a mate just fell: one of them reacts
        const body = fresh[0];
        const o = peers.reduce((a, q) => !a || Math.hypot(q.x - body.x, q.y - body.y) < Math.hypot(a.x - body.x, a.y - body.y) ? q : a, null);
        manDownAt = clock();
        telegraph(o, 'man_down', pickShout(SHOUTS.man_down), '#ff5a4a', true);
        const T = o.fpTactic, P = cfg.profile(o);
        if (!shooting(o)) {
          if (T.duckCd <= 0 && Math.random() < .5) duck(o, P);
          else { o.fpStrafeDir = -(o.fpStrafeDir || 1); T.boost = .6; T.mode = 'strafe'; }
        }
      }
      let shooters = peers.filter(shooting).length;
      for (const g of peers) {
        const T = g.fpTactic, P = cfg.profile(g);
        if (!P) continue;
        if (g.state !== 'hold') g.state = 'hold';   // (a coal stun's wake-up stands him in 'patrol')
        T.fireCd -= dt; T.duckCd -= dt; T.strafeSwap -= dt; T.boost = Math.max(0, T.boost - dt);
        g.fpPop = Math.max(0, (g.fpPop || 0) - dt / TACTIC.pop);
        const W = world(), los = !!W.lineOfSight(g.x, g.y, player.x, player.y);
        g.seesSanta = los;   // ('hold' skips stealth.js's own look: sprites3d reads this for the aiming frame)
        const d = Math.hypot(player.x - g.x, player.y - g.y);
        if (g.stagger > 0 || g.flinch > 0) {   // shot: the aim is spoiled, he reels, then gets his feet back
          if (shooting(g)) shooters--;
          g.fpAim = 0;
          if (T.mode !== 'recover') { T.mode = 'recover'; T.t = .3; }
          g.fpDuck = Math.max(0, g.fpDuck - dt * 3);
          continue;
        }
        const canShoot = () => T.fireCd <= 0 && los && d <= TACTIC.reach && shooters < P.maxShooters;
        if (T.mode === 'recover') {
          g.fpDuck = Math.max(0, g.fpDuck - dt * 3);
          if ((T.t -= dt) <= 0) T.mode = 'strafe';
        } else if (T.mode === 'strafe') {
          g.fpDuck = Math.max(0, g.fpDuck - dt * 5);
          stepMove(g, T, P, dt, 1, peers);
          if (canShoot()) { startAim(g); shooters++; }
          else if (T.duckCd <= 0 && Math.random() < dt * P.duckChance * .5) duck(g, P);
        } else if (T.mode === 'duck') {
          g.fpDuck = Math.min(1, g.fpDuck + dt / .14);
          stepMove(g, T, P, dt, .35, peers);
          if ((T.t -= dt) <= 0) {
            g.fpPop = 1;   // up he comes
            if (T.fireCd <= .25 && los && d <= TACTIC.reach && shooters < P.maxShooters) { T.fireCd = 0; startAim(g); shooters++; }
            else T.mode = 'strafe';
          }
        } else if (T.mode === 'telegraph') {
          if (T.crouch) g.fpDuck += (.55 - g.fpDuck) * Math.min(1, dt * 8);
          else g.fpDuck = Math.max(0, g.fpDuck - dt * 4);
          stepMove(g, T, P, dt, .15, peers);
          if (!los) {
            T.blind += dt; g.fpAim = Math.max(.02, g.fpAim - dt);
            if (T.blind >= TACTIC.blind) { T.mode = 'strafe'; g.fpAim = 0; T.fireCd = .35; shooters--; }
            continue;
          }
          T.blind = 0;
          g.angle = Math.atan2(player.y - g.y, player.x - g.x);
          g.fpAim = Math.min(1, g.fpAim + dt / P.aimTime);
          if (g.fpAim >= 1) fire(g, P);
        } else if (T.mode === 'burst') {   // the rounds going out: the muzzle frame on each (sprites3d reads fpFiredAt)
          if (T.shots > 0 && (T.burst -= dt) <= 0) { g.fpFiredAt = performance.now(); T.shots--; T.burst += P.burst.interval; }
          if ((T.t -= dt) <= 0) { shooters--; afterBurst(g, P); }
        }
      }
    }
    // A second push (doomrooms.js's `flanks`): he swaps sides at a run.
    function flank(g) {
      const T = g.fpTactic;
      if (!T || down(g) || shooting(g)) return;
      g.fpStrafeDir = -(g.fpStrafeDir || 1); T.boost = 1.1; T.mode = 'strafe'; T.strafeSwap = 1.4;
      telegraph(g, 'flank', pickShout(SHOUTS.flank), '#ffb873');
    }
    // Santa fires: one or two mercs near his aim duck or juke (throttled, so a held trigger doesn't spam it).
    function reflex() {
      try { if (!cfg.active()) return; } catch (e) { return; }
      const t = clock();
      if (t - reflexAt < TACTIC.reflexGap) return;
      reflexAt = t;
      const ax = Math.cos(player.angle), ay = Math.sin(player.angle);
      const picks = (cfg.crew() || []).filter(g => live(g) && !(g.stagger > 0) && g.fpTactic.duckCd <= 0 &&
        g.fpTactic.mode !== 'duck' && g.fpTactic.mode !== 'burst' && !(g.fpRole === 'heavy' && g.fpTactic.mode === 'telegraph'))
        .map(g => { const dx = g.x - player.x, dy = g.y - player.y, d = Math.hypot(dx, dy) || .001; return {g, d, dot: (dx * ax + dy * ay) / d}; })
        .filter(p => p.d <= TACTIC.reflexRange && p.dot > TACTIC.reflexDot)
        .sort((a, b) => b.dot - a.dot).slice(0, Math.random() < .4 ? 2 : 1);
      for (const {g} of picks) {
        const T = g.fpTactic, P = cfg.profile(g);
        if (!P) continue;
        g.fpAim = 0; T.fireCd = Math.max(T.fireCd, .35);
        if (Math.random() < (TACTIC.duckFor[g.fpRole] ?? .55)) {
          duck(g, P); T.duckCd = 2.0;
          telegraph(g, 'duck', pickShout(SHOUTS.duck), '#ffd260');
        } else {
          g.fpStrafeDir = -(g.fpStrafeDir || 1); T.boost = .5; T.mode = 'strafe'; T.duckCd = 1.6; T.strafeSwap = 1.1;
          telegraph(g, 'flank', pickShout(SHOUTS.flank), '#ffb873');
        }
      }
    }
    window.addEventListener('santa:fire', reflex);
    return {arm, tick, reset, flank, reflex, dispose() { window.removeEventListener('santa:fire', reflex); }};
  }

  const NONE = {update() {}, reset() {}, draw() {}, key() { return false; }, dismiss() { return false; }, guide() { return null; },
    progress() { return {cleared: 0, total: 0, rooms: []}; }, doorMarkers() { return []; },
    active: false, card: false, stamp: null, room: null, crew: null, rooms: [], mercs: [], kept: [], benched: 0};
  let current = NONE;

  function create(THREE, scene, opts) {
    const {def, player, world, flags, combat, sack, shooter, canvas, say, sfx, setFlag, getMode, setMode, health} = opts;
    const rooms = def.doomRooms || [];
    if (!rooms.length) return current = NONE;
    const guardsById = new Map(Stealth.guards.map(g => [g.id, g]));
    const crews = new Map(rooms.map(r => [r, r.mercs.map((_, i) => guardsById.get(mercId(r, i)))]));
    const mine = new Set([...crews.values()].flat());
    for (const r of rooms) if (r.boss) for (const g of crews.get(r)) {   // task 235: the one big enemy (sprites3d reads spriteScale and fpLook)
      Object.assign(g, {name: r.boss.name, maxHp: r.boss.hp, hp: r.boss.hp, unarmed: true,
        fpAnim: {base: r.boss.look + '_s', stages: r.boss.stages || BOSS.scale.length, stage: 1, morph: -1, scale: BOSS.scale[0], iso: BOSS.iso}});
      setStage(g, 1);
    }
    // A boss at a stage: its size and its blow. (hoisted: used above)
    function setStage(g, n) {
      const A = g.fpAnim, i = Math.min(BOSS.scale.length, Math.max(1, n)) - 1;
      A.stage = Math.min(A.stages, Math.max(1, n)); A.morph = -1; A.scale = BOSS.scale[i];
      g.weakSpots = BOSS.spots[i].map((spot, j) => ({...spot, to: BOSS.spots[i + 1]?.[j]}));
      g.attack = {range: BOSS.range[i], damage: BOSS.damage[i], every: BOSS.every[i], melee: true, windup: BOSS.windup};
      // his own copy of the eye (stealth.js shares one VISION entry between every guard of a type)
      if (g.vision) g.vision = {...g.vision, chase: BOSS.chase[i], halfAngle: Math.max(g.vision.halfAngle || 0, BOSS.sight * Math.PI / 180)};
    }
    function grow(g, dt) {
      const A = g.fpAnim, i = A.stage - 1;
      A.morph = Math.min(1, A.morph + dt / BOSS.morph);
      const progress = A.morph, col = Math.min(7, Math.floor(progress * 8));
      const target = THREE.MathUtils.lerp(BOSS.scale[i], BOSS.scale[i + 1], progress);
      A.scale = target * 292 / BOSS.morphHeight[i][col];
      return progress === 1;
    }
    // Every frame of his fight: the intro stages by the clock once Santa has seen him, then one stage per share of
    // health gone. He stands and shakes while he changes (stealth.js: staggered = no moving, no attacking).
    function bossTick(g, dt) {
      const A = g.fpAnim;
      if (down(g)) { if (fight.whip && fight.whip.state !== 'ready') whipEnd(g, 0); return; }
      whipTick(g, dt);   // playtest 7: the tentacle (it lets go by itself if he starts to change)
      if (A.morph >= 0) {
        g.stagger = Math.max(g.stagger || 0, .12); g.windup = 0;
        if (grow(g, dt)) {
          setStage(g, A.stage + 1);
          bossImpact(g);
          if (A.stage > BOSS.intro) say && say(`PART ${A.stage - BOSS.intro} OF ${A.stages - BOSS.intro}`, '#ff5a4a', 2.2);
        }
        return;
      }
      // the fight is in three parts, one for each stage left: he turns into the first as it starts, and into the
      // next each time a third of his health is gone
      const parts = A.stages - BOSS.intro;
      const want = Math.min(A.stages, BOSS.intro + 1 + Math.floor((1 - g.hp / g.maxHp) * parts));
      if (want > A.stage) A.morph = 0;
    }
    // Each room's tray goes in with the deck's (fps.js places any it hasn't yet on a first-person frame). Luke's
    // dock_manager tray, [67, 6], sits against the west wall (x 66): the plate filled the view before Santa was close
    // enough to eat (Jamie, 2026-11-22 06:44), so it stands one tile clear, [68, 6] (levels.js is not edited).
    for (const r of rooms) if (r.tray && shooter && shooter.TRAYS) {
      r.trayAt = r.id === 'dock_manager' && r.tray[0] === 67 && r.tray[1] === 6 ? [68, 6] : r.tray;
      shooter.TRAYS.at.push(r.trayAt);
    }
    // The room's tray full and on the table: as a fight starts (a tray eaten on an earlier run, before a checkpoint
    // put the deck's back, would otherwise stay gone)
    function armTray(r) {
      const t = r.trayAt && shooter && shooter.trays && shooter.trays.find(q => q.src === r.trayAt);
      if (t) { t.taken = false; t.full = false; }
    }
    const healBy = n => { if (opts.heal) opts.heal(n); else if (shooter && shooter.heal) shooter.heal(n); };
    const door = r => world.doors.get(r.door[1] * world.level.width + r.door[0]);
    const cleared = (r = rooms[0]) => flags.has(clearFlag(r));
    const roomName = r => r.title || r.name || r.id;
    const visible = r => on && !skipped(r) && (cleared(r) || !r.on || flags.has(r.id === 'dock_manager' ? 'bookcase_open' : r.on));
    function progress() {
      const status = rooms.filter(r => !skipped(r)).map(r => ({id: r.id, name: roomName(r), cleared: cleared(r), optional: !!r.optional}));
      return {cleared: status.filter(r => r.cleared).length, total: status.length, rooms: status};
    }
    function doorMarkers() {
      return rooms.filter(r => !skipped(r)).map(r => ({id: r.id, name: roomName(r), x: r.door[0], y: r.door[1], cleared: cleared(r), visible: visible(r)}));
    }
    const inside = (r, x, y, k = SETTINGS.inset) => x >= r.rect[0] + k && x <= r.rect[2] + 1 - k && y >= r.rect[1] + k && y <= r.rect[3] + 1 - k;
    const down = g => Stealth.isDown(g) || g.bagged;

    let fight = null;   // {room, crew, state: 'fight' | 'beat', t, was: Stealth's phase on the way in}
    let stamp = null;   // {title, at}: the room's title over the live fight; at: wall clock (the game's own dt is capped per frame, so a slow machine would hold it too long)
    let clock = 0, started = false, kept = [];   // kept: ids of the floor's guards the last cleared room took down with it
    const benched = new Map();
    const {fixtures, lamp: doorLamp} = doorwayLights(THREE, scene, rooms, door);
    const festive = [0xff2643, 0x40ef7e, 0xffd659, 0x458dff].map(hex => new THREE.Color(hex));
    const tint = [0x3a1119, 0x113822, 0x382a0f, 0x142348].map(hex => new THREE.Color(hex));
    let nextBleed = 0;

    function updateDoorLights(paused) {
      const sneak = getMode() === 'sneak';
      let nearest = 8 ** 2, optional = false;
      doorLamp.intensity = 0;
      for (const f of fixtures) {
        f.root.visible = visible(f.r);
        if (!f.root.visible) continue;
        const done = cleared(f.r);
        const dx = f.root.position.x - player.x, dy = f.root.position.z - player.y;
        const distance = dx * dx + dy * dy;
        if (done !== f.done) {
          f.litAt = f.done === false && done ? clock : -Infinity;
          f.done = done;
          f.bulbs.material = done ? f.glassOn : f.glassOff;
          f.bulbs.userData.glow = done;
          f.halos.visible = f.spill.visible = done;
          for (let i = 0; i < f.bulbs.count; i++) {
            const j = i % festive.length;
            f.bulbs.setColorAt(i, done ? festive[j] : tint[j]);
            const glow = festive[j];
            f.haloColor.setXYZ(i, glow.r, glow.g, glow.b);
          }
          f.bulbs.instanceColor.needsUpdate = f.haloColor.needsUpdate = true;
        }
        if (!sneak || distance >= 8 ** 2) continue;
        const onApproach = !done && f.r.optional && distance < 4.5 ** 2 && !optional && !paused && !fight &&
          clock >= nextBleed && health() > 0 && !sack.dead &&
          (f.outsideX - f.root.position.x) * dx + (f.outsideY - f.root.position.z) * dy < 0;
        if ((!done || distance >= nearest) && !onApproach) continue;
        if (!world.lineOfSight(player.x, player.y, f.outsideX, f.outsideY)) continue;
        if (done) {
          nearest = distance;
          const flare = Math.max(0, 1 - (clock - f.litAt) / .45);
          doorLamp.position.set(f.outsideX, .72, f.outsideY);
          doorLamp.intensity = 1.2 + flare * 2.2;
        }
        if (onApproach) optional = true;
      }
      if (!optional || screenBusy()) return;
      sfx?.step?.(false, true);   // quiet, low-pitched footfall from the recorded SFX bank
      nextBleed = clock + 14;
    }

    // A mercenary off the stage: whole and waiting (revive), or down for good (the room's been cleared).
    function hide(g, revive) {
      Object.assign(g, {offstage: true, dormant: true});
      clearTactics(g, true);   // lane 2: no fp* field outlives the fight (begin() sets them again)
      if (revive) Object.assign(g, {state: 'patrol', hp: g.maxHp, x: g.home.x, y: g.home.y, angle: g.homeAngle, koSpin: 0, path: null, held: 0, stagger: 0, windup: 0, alarm: 0, suspicion: 0});
      else if (g.state !== 'dead') Object.assign(g, {state: 'ko', timer: Infinity, hp: 0, koSpin: 0, path: null, held: 0, stagger: 0, windup: 0, alarm: 0, suspicion: 0});
    }
    // waves.js's bench(), scoped to "not in this room": everyone else is off the stage and asleep for the fight,
    // and back exactly as he was after it (re-asserted every frame, like the deck's).
    function bench(doIt) {
      if (doIt) {
        if (!benched.size) for (const g of Stealth.guards) if (!fight.crew.includes(g)) benched.set(g, {offstage: !!g.offstage, dormant: !!g.dormant});
        for (const g of benched.keys()) { g.offstage = true; g.dormant = true; }
      } else if (benched.size) {
        for (const [g, was] of benched) { g.offstage = was.offstage; g.dormant = was.dormant; }
        benched.clear();
      }
    }
    function lock(r, locked) {
      if (locked) {
        flags.delete(openFlag(r));
        const d = door(r); if (d) { d.open = false; d.mesh.visible = true; }
      } else flags.add(openFlag(r));
    }
    // sack.save stands him at (x + .5, y + 1.3): the stand tile's centre (index.html's levelCheckpoint does the same)
    const checkpoint = (r, id) => sack.save({id, x: r.stand[0], y: r.stand[1] - .8});
    // The floor's own people (a patrol mercenary, a steward: nobody's crew, no boss) who stood in the room as it
    // started, or whose post is in it, go down with it: benched for the fight, they would otherwise be back on their
    // feet behind Santa the moment the camera lifts. Down as the sack has a man down (stealth.js's bag(): knocked out
    // for good, nothing left to find, out of every view), never dead: a steward is staff. It is `bagged` because that
    // is the one state every way back keeps (sack.js saves baggedGuardIds and restores them; play.js's respawn stands
    // every other knocked-out guard back up at home), so a cleared room stays cleared through a death and a reload,
    // and a restore from before the room puts him back. Not counted in Santa's own sack (combat.sackLoad).
    function keepDown(r) {
      const [x0, y0, x1, y1] = r.rect, within = (x, y) => x >= x0 && x < x1 + 1 && y >= y0 && y < y1 + 1;
      const ids = [];
      for (const g of Stealth.guards) {
        if (mine.has(g) || g.boss || g.offstage || g.bagged || g.state === 'dead') continue;   // offstage: a deck crew waiting for its wave
        if (!within(g.x, g.y) && !(g.home && within(g.home.x, g.home.y))) continue;
        Object.assign(g, {bagged: true, state: 'ko', timer: Infinity, found: true, koSpin: 0, path: null, held: 0, stagger: 0, windup: 0, alarm: 0, suspicion: 0, gun: null, seesSanta: false});
        ids.push(g.id);
      }
      return ids;
    }
    // First person, and live at once: no card, nothing waits. The title is stamped over the fight (draw()), and the
    // mouse is asked for now: the browser gives it if a key or a click is recent (he walked in), and if it won't,
    // fps.js takes it on the first click as it always has.
    function enter(r) {
      stamp = {title: r.title || r.name || 'DOOM ROOM', at: performance.now()};
      if (window.PortGamepad && PortGamepad.enabled) return;
      try {
        const asked = canvas && canvas.requestPointerLock && document.pointerLockElement !== canvas ? canvas.requestPointerLock() : null;
        if (asked && asked.catch) asked.catch(() => {});
      } catch (e) { /* no mouse to take */ }
    }
    // Retreat/hold is Stealth's scripted movement state. It follows a path around walls while
    // keeping the guard hittable, then hands off to the normal chase and shooting AI.
    function rushTo(g, [x, y]) {
      Stealth.sendTo(g, x + .5, y + .5);
    }
    // Lane 2: the tactical engine for regular rooms (a boss room never reaches it: bossTick runs his fight).
    const tactic = Tactics({world, player,
      active: () => !!fight && fight.state === 'fight' && !fight.room.boss && getMode() === 'finale',
      crew: () => (fight ? fight.crew : []),
      profile: () => fight && fight.prof,
      bounds: () => { const q = fight && fight.room.rect; return q ? [q[0] + .35, q[1] + .35, q[2] + .65, q[3] + .65] : null; },
      // a Doom Room merc's shell box, as he goes down (its own field: fps.js counts g.shellDrop for the deck's)
      onDown: g => { if (!g.doomShellDrop) return; const drop = g.doomShellDrop; g.doomShellDrop = null; shooter?.dropBox?.(drop, g.x, g.y); }});
    function roomRush(dt) {
      const {room: r, crew, rushes} = fight;
      fight.t += dt;
      for (const [i, g] of crew.entries()) {
        if (down(g)) continue;
        const rush = rushes[i];
        if (g.offstage) {
          if (fight.t < rush.delay) continue;
          g.offstage = g.dormant = false;
          if (i === 0) (sfx.thunk || sfx.locked)?.();
          if (r.reinforceFrom === i) {
            (sfx.smash || sfx.thunk)?.();
            say && say('REINFORCEMENTS!', '#ffb873', 1.25);
          }
        } else if (g.fpTactic) {   // lane 2: his own now (tacticalTick); a flank push is a run to the other side
          if (rush.flank && fight.t >= rush.flank[1] && !(g.stagger > 0)) { rush.flank = null; tactic.flank(g); }
          continue;
        } else if (g.state === 'retreat') {
          continue;   // running his route
        } else if (!r.boss && fight.prof) {
          // at a route tile ('hold'), or back on his feet after a coal stun: on along the route, else tactical control
        } else if (rush.flank && fight.t >= rush.flank[1] && g.state === 'chase' && !(g.stagger > 0)) {
          rushTo(g, rush.flank[2]);
          rush.flank = null;
          continue;
        } else if (g.state !== 'hold') continue;
        if (rush.next < rush.route.length) {
          rushTo(g, rush.route[rush.next++]);
          continue;
        }
        if (!r.boss && !g.attack) g.attack = { range: 11, aim: .65, damage: [6, 10], every: 1.15 };
        if (!r.boss && fight.prof) {   // lane 2: off his route and into tactical FPS control ('hold': stealth.js turns, hurts and fells him, nothing more)
          g.dormant = false;
          Stealth.lastKnown = {x: player.x, y: player.y};
          g.fpRole = fight.prof.roles[i % fight.prof.roles.length];
          tactic.arm(g, i);
          continue;
        }
        Stealth.engage(g, player);
        g.lost = 0;
        g.angle = Math.atan2(player.y - g.y, player.x - g.x);
        g.attackTimer = .45 + (i % 3) * .25;
      }
    }
    // A room that waits for a flag. With `settle` (the Records Office's ambush) it also waits for the screen: whatever
    // set the flag may have something of its own to show first (videos.js starts the flag's video, beat-<flag>, a poll
    // later; a call may ring; an Evidence card may be up). So the flag has to have been set for SETTINGS.settle s in a
    // row with nothing up, and the fight starts once control is back: never over a video, a call or a card.
    const settled = new Map();
    // elfcom.js declares `const Elfcom` at the top of a plain script: a global name, but NOT window.Elfcom (that is
    // always undefined, so `window.Elfcom && ...` never sees a call). Asked for by its own name.
    const elfcom = () => (typeof Elfcom !== 'undefined' ? Elfcom : null);
    function screenBusy() {
      const E = elfcom(), V = window.PortVideos;
      return !!((E && (E.view || E.active)) || (V && (V.active || V.queued > 0 || (V.state && V.state !== 'idle'))));
    }
    function ready(r, real) {
      if (!r.on) return true;
      if (!flags.has(r.on)) { settled.delete(r); return false; }
      if (!r.settle) {
        const V = window.PortVideos;
        return !(V && (V.active || V.queued > 0 || (V.state && V.state !== 'idle')));
      }
      const t = screenBusy() ? 0 : (settled.get(r) || 0) + Math.min(real, .05);   // (a frame after a video is a long one: it counts as one frame)
      settled.set(r, t);
      return t >= SETTINGS.settle;
    }

    // The scene before a boss's fight (Luke, 2026-11-16: "the manager comes in, we watch in the isometric layout as he
    // transforms into a demon, then we switch to first person"). Overhead camera, Santa held where he stands and
    // turned to watch; the boss is moved by hand here (asleep to stealth.js) and sprites3d draws his stage sheets
    // in the overhead view too (fpAnim.iso). Steps: walk in, stop, the backwards line, stage by stage, a held beat.
    function introTick(dt) {
      const r = fight.room, g = fight.crew[0], A = g.fpAnim, it = fight.intro;
      Object.assign(g, {dormant: true, offstage: false, state: 'patrol', suspicion: 0, windup: 0, stagger: 0});
      // Santa steps to his mark (the room's `mark`), out of the manager's way, and is held there
      it.k = Math.min(1, (it.k || 0) + dt / .5);
      player.x = it.px + (it.mx - it.px) * it.k; player.y = it.py + (it.my - it.py) * it.k; player.inBox = false;
      player.angle = Math.atan2(g.y - player.y, g.x - player.x);
      if (it.step === 'walk') {
        // Playtest 7: a heavy, lurching stride, not a glide. Each step surges on the push-off and all but stops as the
        // foot comes down (a thud there); sprites3d.js bobs, sways and leans him to the same distance-driven gait.
        const to = it.path[it.at], S = BOSS.stride;
        const phase = (it.gait || 0) % 1, s2 = Math.sin(phase * Math.PI) ** 2;
        const dx = to[0] + .5 - g.x, dy = to[1] + .5 - g.y, d = Math.hypot(dx, dy), go = BOSS.pace * dt * (S.min + 2 * (1 - S.min) * s2);
        const before = Math.floor(it.gait || 0);
        it.gait = (it.gait || 0) + dt * S.rate;
        if (Math.floor(it.gait) > before) {   // a footfall
          sfx.step?.(false, true);
          if (window.FX && clock - (it.dust || -9) > .3) { it.dust = clock; FX.spawn('glow', {x: g.x, y: .08, z: g.y}, {color: '#ff5a3a', size: .55, life: .25}); }
        }
        g.gaitHold = false;
        if (d <= go) { g.x = to[0] + .5; g.y = to[1] + .5; if (++it.at >= it.path.length) { it.step = 'freak'; it.line = -1; it.t = 0; it.hx = g.x; it.hy = g.y; } }
        else { g.x += dx / d * go; g.y += dy / d * go; g.angle = Math.atan2(dy, dx); }
      } else if (it.step === 'freak') {   // at the shrine: he sees it, and loses it
        g.gaitHold = true;                 // (the shake is a tremble on the spot, not steps: sprites3d.js)
        g.angle = -Math.PI / 2;            // staring at the idol
        g.x = it.hx + Math.sin(clock * 47) * BOSS.shake; g.y = it.hy + Math.sin(clock * 31) * BOSS.shake * .6;
        if ((it.t -= dt) <= 0) {
          if (++it.line < BOSS.freak.length) { it.t = BOSS.freakHold; say && say(BOSS.freak[it.line], '#ffe08a', BOSS.freakHold + .2); }
          else { g.x = it.hx; g.y = it.hy; it.step = 'pause'; it.t = BOSS.pause; say && say([...BOSS.says].reverse().join(''), '#ff8a5a', 2.6); playDockVo(Math.random() < .5 ? 'dock_mgr_backwards_01' : 'dock_mgr_backwards_02'); }
        }
      } else {
        g.angle = Math.atan2(player.y - g.y, player.x - g.x);
        if (it.step === 'pause') { if ((it.t -= dt) <= 0) { it.step = 'turn'; A.morph = 0; } }
        else if (it.step === 'turn') {
          if (A.morph >= 0) {
            if (grow(g, dt)) { setStage(g, A.stage + 1); sfx.locked && sfx.locked(); it.t = BOSS.hold; }
          } else if (A.stage >= BOSS.intro) { it.step = 'after'; it.t = BOSS.after; }
          else if ((it.t -= dt) <= 0) A.morph = 0;
        } else if ((it.t -= dt) <= 0) {   // the scene is over: first person and the fight, at once (his name stamped over it)
          fight.intro = null; fight.state = 'fight';
          fight.whip = {state: 'ready', t: 0, cd: BOSS.whip.first};
          Object.assign(g, {dormant: false, gaitHold: false}); Stealth.engage(g, player);
          player.angle = Math.atan2(g.y - player.y, g.x - player.x); player.pitch = -.05;
          if (r.id === 'dock_manager') arena.open();   // playtest 7: the liminal vault (before first person: the first frame is in it)
          setMode('finale');
          enter(r);
          bossImpact(g);
        }
      }
    }
    // Warm face light and a violet edge light separate the moving silhouette from the back wall.
    // The lights stay in the scene at zero power outside the encounter so the shader count is stable.
    const lamp = new THREE.PointLight(BOSS.lamp.color, 0, BOSS.lamp.reach, 1.5);
    const rim = new THREE.PointLight(0xa15cff, 0, 5.5, 1.5);
    lamp.name = 'doom-boss-lamp'; rim.name = 'doom-boss-rim';
    scene.add(lamp, rim);
    const stage = new THREE.Group();
    stage.name = 'dock-manager-stage'; stage.visible = false; scene.add(stage);
    const glowCanvas = document.createElement('canvas');
    glowCanvas.width = glowCanvas.height = 64;
    const ctx = glowCanvas.getContext('2d'), radial = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    radial.addColorStop(0, 'rgba(255,255,255,1)');
    radial.addColorStop(.45, 'rgba(255,255,255,.4)');
    radial.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = radial; ctx.fillRect(0, 0, 64, 64);
    const softGlow = new THREE.CanvasTexture(glowCanvas);
    const floor = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    function pool(x, z, sx, sz, color, opacity) {
      const mesh = new THREE.Mesh(floor, new THREE.MeshBasicMaterial({map: softGlow, color, opacity,
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending}));
      mesh.position.set(x, .026, z); mesh.scale.set(sx, 1, sz); stage.add(mesh);
      return mesh;
    }
    const altarGlow = pool(71.5, 6, 3.2, 1.65, 0xff3e3e, .48);
    pool(71.5, 9.8, 1.55, 2.1, 0x8b46ff, .35);
    const underBoss = pool(0, 0, 1.6, 1.6, 0xff4844, .37);
    const shockwave = new THREE.Mesh(new THREE.RingGeometry(.88, 1, 48).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({color: 0xff9754, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending}));
    shockwave.visible = false; stage.add(shockwave);

    let lampK = 0, burst = false, impactT = 0;
    function bossImpact(g) {
      impactT = .45;
      shockwave.position.set(g.x, .035, g.y);
      (sfx.thunk || sfx.locked)?.();
      shooter?.bossImpact?.();
    }
    function bossLook(dt) {
      const g = fight?.room.boss && fight.crew[0], L = BOSS.lamp;
      stage.visible = !!g;
      if (!g) {
        lamp.intensity = rim.intensity = lampK = impactT = 0;
        burst = false;
        return;
      }
      const alive = !down(g), morph = Math.max(0, g.fpAnim.morph);
      impactT = Math.max(0, impactT - dt);
      const impact = impactT / .45;
      let want = 0;
      if (alive) {
        want = (fight.state === 'intro' ? L.idle : L.fight) + L.morph * morph * morph;
        const dx = player.x - g.x, dy = player.y - g.y, d = Math.hypot(dx, dy) || 1;
        lamp.position.set(g.x + (dx + dy * .5) / d, L.height, g.y + (dy - dx * .5) / d);
        rim.position.set(g.x - (dx + dy * .85) / d, L.height + .15, g.y - (dy - dx * .85) / d);
      } else if (!burst) {   // killed: pink, red and purple, everywhere
        burst = true;
        if (window.FX) for (const [h, size] of [[.5, 2.6], [1.1, 3.4], [1.7, 2.6]]) FX.spawn('burst', {x: g.x, y: h, z: g.y}, {size, colors: BOSS.gore});
        bossImpact(g);
        lampK = L.morph * 1.5;
      }
      lampK += (want - lampK) * Math.min(1, dt * (want > lampK ? 14 : 3));
      lamp.intensity = lampK + 13 * impact ** 3;
      rim.intensity = lampK * (.92 + .25 * morph);
      altarGlow.material.opacity = .45 + .05 * Math.sin(clock * 2.6);
      underBoss.position.set(g.x, .028, g.y);
      underBoss.material.opacity = alive ? .32 + .44 * morph : Math.min(.5, lampK * .06);
      underBoss.scale.setScalar(g.fpAnim.scale + .6);
      shockwave.visible = impact > 0;
      shockwave.material.opacity = .62 * impact ** 2;
      shockwave.scale.setScalar(.6 + 2.7 * (1 - impact));
    }
    function lights(up) {
      if (window.PortBlackout) PortBlackout.SETTINGS.suspend = up;
      if (!up) {
        bossLook(0);
        shooter?.clearBossImpact?.();
      }
    }
    // ---- Playtest 7: the liminal vault. From overhead the office stays small; the moment the fight goes first person
    // it opens out into a round, vaulted, crimson chamber (BOSS.liminal) far wider than the room, with Moloch pillars
    // to duck behind and a glowing sigil underfoot. Look AND play: while it is open the world's walkability, sight
    // and shot lines (world.js / the adapter index.html hands stealth.js and fps.js), and the level's tiles for
    // stealth.js's paths, read the chamber inside its walls and the real floor everywhere else; the office, its
    // props and the shrine's shell are hidden. Closing puts every one of those back exactly as it was and, if Santa
    // is standing somewhere the office has no floor, sets him down on the nearest floor tile of the room.
    const arena = (function () {
      const L = BOSS.liminal, level = world.level;
      const pillars = [];
      for (let i = 0; i < L.pillars; i++) {
        const a = (i + .5) / L.pillars * Math.PI * 2;
        pillars.push({x: L.cx + Math.cos(a) * L.pillarRing, y: L.cy + Math.sin(a) * L.pillarRing, r: L.pillarR, a});
      }
      const rounds = [...pillars, {x: L.idol[0], y: L.idol[1], r: L.idol[2]}];
      const d2c = (x, y) => (x - L.cx) ** 2 + (y - L.cy) ** 2;
      const near = (x, y, pad) => d2c(x, y) <= (L.r + pad) ** 2;
      const SOLID = {name: 'stone', solid: true, height: 1, texture: 'stone_wall'};
      let floorTile = {name: 'floor', solid: false, height: 0};
      let active = false, saved = null, built = null, t = 0;
      const hidden = [];
      function tileAt(x, y) {
        const cx = x + .5, cy = y + .5;
        if (!near(cx, cy, 1.5)) return saved.tileAt(x, y);
        if (d2c(cx, cy) > (L.r - .3) ** 2) return SOLID;
        for (const p of rounds) if (Math.floor(p.x) === x && Math.floor(p.y) === y) return SOLID;
        return floorTile;
      }
      function canOccupy(x, y, radius = .28) {
        if (!near(x, y, 2)) return saved.canOccupy(x, y, radius);
        if (d2c(x, y) > (L.r - radius) ** 2) return false;
        for (const p of rounds) if ((x - p.x) ** 2 + (y - p.y) ** 2 < (p.r + radius) ** 2) return false;
        return true;
      }
      function rayIn(x, y, dx, dy, p) {   // distance along (dx, dy) into round p, or Infinity
        const ox = x - p.x, oy = y - p.y, b = ox * dx + oy * dy, c = ox * ox + oy * oy - p.r * p.r;
        if (c <= 0) return Infinity;   // (starting inside one: never blind the whole room)
        const disc = b * b - c;
        if (disc < 0) return Infinity;
        const k = -b - Math.sqrt(disc);
        return k >= 0 ? k : Infinity;
      }
      function sightDistance(x, y, angle, range, eyeHeight) {
        if (!near(x, y, 1)) return saved.sightDistance(x, y, angle, range, eyeHeight);
        const dx = Math.cos(angle), dy = Math.sin(angle), ox = x - L.cx, oy = y - L.cy, b = ox * dx + oy * dy;
        const disc = b * b - (ox * ox + oy * oy - L.wall * L.wall);
        let nearest = Math.min(range == null ? 64 : range, disc > 0 ? -b + Math.sqrt(disc) : 0);
        for (const p of rounds) nearest = Math.min(nearest, rayIn(x, y, dx, dy, p));
        return Math.max(0, nearest - .015);
      }
      function lineOfSight(x0, y0, x1, y1) {
        if (!near(x0, y0, 1) || !near(x1, y1, 1)) return saved.lineOfSight(x0, y0, x1, y1);
        const distance = Math.hypot(x1 - x0, y1 - y0);
        if (distance < .02) return true;
        return sightDistance(x0, y0, Math.atan2(y1 - y0, x1 - x0), distance, 1.4) >= distance - .04;
      }
      // ---- the look (built once, the first time it opens)
      function tex(w, h, draw) {
        const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
        draw(cv.getContext('2d'), w, h);
        const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4;
        return tx;
      }
      let seed = 666;
      const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      function veins(c, w, h, n, col, width) {
        c.strokeStyle = col; c.lineCap = 'round';
        for (let i = 0; i < n; i++) {
          let x = rnd() * w, y = rnd() * h; c.lineWidth = width * (.4 + rnd());
          c.beginPath(); c.moveTo(x, y);
          for (let k = 0; k < 7; k++) { x += (rnd() - .5) * w * .12; y += (rnd() - .5) * h * .12; c.lineTo(x, y); }
          c.stroke();
        }
      }
      function sigil(c, w, glow) {   // concentric rings, a seven-point star, a ring of runes: Moloch's seal
        const m = w / 2, R = w * .46;
        c.save(); c.translate(m, m);
        c.strokeStyle = glow ? '#ffffff' : '#5a0c14'; c.lineWidth = w * .006;
        for (const k of [1, .93, .62, .55, .2]) { c.beginPath(); c.arc(0, 0, R * k, 0, Math.PI * 2); c.stroke(); }
        c.lineWidth = w * .005; c.beginPath();
        for (let i = 0; i <= 7; i++) { const a = -Math.PI / 2 + i * 3 * Math.PI * 2 / 7; const px = Math.cos(a) * R * .9, py = Math.sin(a) * R * .9; i ? c.lineTo(px, py) : c.moveTo(px, py); }
        c.stroke();
        c.font = `bold ${Math.round(w * .03)}px monospace`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = glow ? '#ffffff' : '#4a0a10';
        const runes = 'ᛗᛟᛚᛟᚲᚺᛞᚨᚷᚱᛁᛉᛟᚦᚾᛃᛇᛈᛊᛏᛒᛖ';
        for (let i = 0; i < 28; i++) { const a = i / 28 * Math.PI * 2; c.save(); c.rotate(a); c.fillText(runes[i % runes.length], 0, -R * .965); c.restore(); }
        for (let i = 0; i < 7; i++) {   // horned marks at the star's points
          const a = -Math.PI / 2 + i * Math.PI * 2 / 7, px = Math.cos(a) * R * .76, py = Math.sin(a) * R * .76;
          c.beginPath(); c.arc(px, py, w * .022, 0, Math.PI * 2); c.stroke();
          c.beginPath(); c.moveTo(px - w * .02, py - w * .01); c.quadraticCurveTo(px - w * .03, py - w * .045, px - w * .012, py - w * .05);
          c.moveTo(px + w * .02, py - w * .01); c.quadraticCurveTo(px + w * .03, py - w * .045, px + w * .012, py - w * .05); c.stroke();
        }
        c.restore();
      }
      function build() {
        const group = new THREE.Group(); group.name = 'dock-manager-liminal-vault'; group.visible = false; scene.add(group);
        const S = 1024;
        const floorMap = tex(S, S, (c, w, h) => {
          c.fillStyle = '#0c0306'; c.fillRect(0, 0, w, h);
          for (let i = 0; i < 900; i++) { c.fillStyle = `rgba(${40 + rnd() * 50 | 0},${4 + rnd() * 8 | 0},${10 + rnd() * 12 | 0},${.25 + rnd() * .4})`; c.fillRect(rnd() * w, rnd() * h, 6 + rnd() * 30, 6 + rnd() * 30); }
          for (let r = 0; r < 9; r++) { c.strokeStyle = 'rgba(0,0,0,.6)'; c.lineWidth = 3; c.beginPath(); c.arc(w / 2, h / 2, w * (.08 + r * .052), 0, Math.PI * 2); c.stroke(); }   // flagstone rings
          for (let i = 0; i < 40; i++) { const a = i / 40 * Math.PI * 2; c.beginPath(); c.moveTo(w / 2 + Math.cos(a) * w * .08, h / 2 + Math.sin(a) * h * .08); c.lineTo(w / 2 + Math.cos(a) * w * .5, h / 2 + Math.sin(a) * h * .5); c.stroke(); }
          veins(c, w, h, 40, 'rgba(120,10,20,.55)', 3);
          sigil(c, w, false);
        });
        const floorGlow = tex(S, S, (c, w, h) => {
          c.fillStyle = '#000'; c.fillRect(0, 0, w, h);
          veins(c, w, h, 26, 'rgba(255,60,40,.55)', 2.2);
          c.shadowColor = '#ff2020'; c.shadowBlur = 18; sigil(c, w, true);
        });
        const floorMat = new THREE.MeshLambertMaterial({map: floorMap, emissive: 0xff2a24, emissiveMap: floorGlow, emissiveIntensity: .9});
        const floor = new THREE.Mesh(new THREE.CircleGeometry(L.wall, 72).rotateX(-Math.PI / 2), floorMat);
        floor.position.set(L.cx, .006, L.cy); floor.renderOrder = -1; group.add(floor);
        const wallMap = tex(512, 512, (c, w, h) => {
          c.fillStyle = '#16050a'; c.fillRect(0, 0, w, h);
          for (let y = 0; y < h; y += 32) for (let x = (y / 32 % 2) * 24; x < w; x += 48) { c.fillStyle = `rgb(${30 + rnd() * 26 | 0},${6 + rnd() * 6 | 0},${12 + rnd() * 8 | 0})`; c.fillRect(x + 2, y + 2, 44, 28); }
          c.fillStyle = 'rgba(0,0,0,.55)'; for (let x = 0; x < w; x += 128) c.fillRect(x, 0, 18, h);   // ribs
          veins(c, w, h, 14, 'rgba(150,14,24,.6)', 2.5);
        });
        wallMap.wrapS = wallMap.wrapT = THREE.RepeatWrapping; wallMap.repeat.set(7, 2);
        const wallGlow = tex(512, 512, (c, w, h) => { c.fillStyle = '#000'; c.fillRect(0, 0, w, h); veins(c, w, h, 10, 'rgba(255,50,40,.8)', 2); });
        wallGlow.wrapS = wallGlow.wrapT = THREE.RepeatWrapping; wallGlow.repeat.set(7, 2);
        const wallMat = new THREE.MeshLambertMaterial({map: wallMap, emissive: 0xff2a2a, emissiveMap: wallGlow, emissiveIntensity: .7, side: THREE.BackSide});
        const wall = new THREE.Mesh(new THREE.CylinderGeometry(L.wall, L.wall, L.height, 56, 1, true), wallMat);
        wall.position.set(L.cx, L.height / 2, L.cy); group.add(wall);
        const domeMap = tex(512, 256, (c, w, h) => {
          const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#020001'); gr.addColorStop(1, '#1e060c');
          c.fillStyle = gr; c.fillRect(0, 0, w, h);
          c.strokeStyle = 'rgba(80,10,18,.9)'; c.lineWidth = 5; for (let x = 0; x < w; x += w / 16) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke(); }   // the vault's ribs
          for (let y = h * .3; y < h; y += h * .22) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); }
        });
        const domeMat = new THREE.MeshLambertMaterial({map: domeMap, emissive: 0x3a0610, emissiveIntensity: .6, side: THREE.BackSide});
        const dome = new THREE.Mesh(new THREE.SphereGeometry(L.wall, 48, 14, 0, Math.PI * 2, 0, Math.PI / 2), domeMat);
        dome.scale.y = .6; dome.position.set(L.cx, L.height - .01, L.cy); group.add(dome);
        // the Moloch pillars: a fluted obsidian shaft, a plinth, a horned capital, a brazier of embers at its foot
        const stone = new THREE.MeshLambertMaterial({color: 0x1a080c, emissive: 0x2a0408, emissiveIntensity: .5});
        const trim = new THREE.MeshLambertMaterial({color: 0x5a1a12, emissive: 0x7a1a10, emissiveIntensity: .45});
        const horn = new THREE.MeshLambertMaterial({color: 0xcfc1a0, emissive: 0x3a2010, emissiveIntensity: .35});
        const ember = new THREE.MeshBasicMaterial({color: 0xff5a24});
        const shaftGeo = new THREE.CylinderGeometry(L.pillarR * .78, L.pillarR * .92, L.height, 10);
        const plinthGeo = new THREE.BoxGeometry(L.pillarR * 2.3, .38, L.pillarR * 2.3);
        const capGeo = new THREE.CylinderGeometry(L.pillarR * 1.25, L.pillarR * .8, .5, 10);
        const hornGeo = new THREE.ConeGeometry(.11, .85, 7); hornGeo.translate(0, .42, 0);
        const bowlGeo = new THREE.CylinderGeometry(.34, .2, .26, 10), coalGeo = new THREE.SphereGeometry(.24, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2);
        const glows = [];
        for (const p of pillars) {
          const col = new THREE.Group(); col.position.set(p.x, 0, p.y); group.add(col);
          const shaft = new THREE.Mesh(shaftGeo, stone); shaft.position.y = L.height / 2; col.add(shaft);
          const plinth = new THREE.Mesh(plinthGeo, trim); plinth.position.y = .19; col.add(plinth);
          const cap = new THREE.Mesh(capGeo, trim); cap.position.y = L.height * .62; col.add(cap);
          for (const s of [-1, 1]) {   // a bull's horns, sweeping out and up off the capital, turned to the centre
            const h = new THREE.Mesh(hornGeo, horn);
            h.position.set(0, L.height * .62 + .1, 0); h.rotation.set(0, -p.a + Math.PI / 2, s * 1.05); h.translateY(.25);
            col.add(h);
          }
          const toC = {x: L.cx - p.x, y: L.cy - p.y}, n = Math.hypot(toC.x, toC.y) || 1;
          const bowl = new THREE.Mesh(bowlGeo, trim); bowl.position.set(toC.x / n * .82, .5, toC.y / n * .82); col.add(bowl);
          const coals = new THREE.Mesh(coalGeo, ember); coals.position.set(bowl.position.x, .6, bowl.position.z); col.add(coals);
          const glow = new THREE.Sprite(new THREE.SpriteMaterial({map: softGlow, color: 0xff4a1e, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending}));
          glow.position.set(p.x + bowl.position.x, .95, p.y + bowl.position.z); glow.scale.setScalar(1.6); group.add(glow); glows.push(glow);
        }
        // embers drifting up into the dark of the vault
        const N = 160, pos = new Float32Array(N * 3), seedY = new Float32Array(N);
        for (let i = 0; i < N; i++) { const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * L.r; pos[i * 3] = L.cx + Math.cos(a) * r; pos[i * 3 + 1] = rnd() * L.height; pos[i * 3 + 2] = L.cy + Math.sin(a) * r; seedY[i] = .25 + rnd() * .6; }
        const emberGeo = new THREE.BufferGeometry(); emberGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        const embers = new THREE.Points(emberGeo, new THREE.PointsMaterial({map: softGlow, color: 0xff6a2a, size: .16, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending}));
        embers.frustumCulled = false; group.add(embers);
        return {group, floorMat, wallMat, glows, embers, pos, seedY};
      }
      function hide(o) { if (o && !hidden.some(h => h.o === o)) { hidden.push({o, was: o.visible}); o.visible = false; } }
      function open() {
        if (active) return;
        active = true; t = 0;
        const A = window.Port3D && Port3D.adapter;
        saved = {tileAt: level.tileAt, canOccupy: world.canOccupy, lineOfSight: world.lineOfSight, sightDistance: world.sightDistance,
          adapter: A ? {o: A, canOccupy: A.canOccupy, lineOfSight: A.lineOfSight} : null};
        const f = saved.tileAt(Math.floor(L.safe[0]), Math.floor(L.safe[1]));
        floorTile = f && !f.solid ? f : {name: 'floor', solid: false, height: 0};
        level.tileAt = tileAt;
        world.canOccupy = canOccupy; world.lineOfSight = lineOfSight; world.sightDistance = sightDistance;
        if (A) { A.canOccupy = canOccupy; A.lineOfSight = lineOfSight; }
        if (!built) built = build();
        built.group.visible = true;
        hide(world.root); hide(scene.getObjectByName('props')); hide(scene.getObjectByName('port-atmosphere'));
        for (const f of fixtures) hide(f.root);
        const shrineSet = window.PortShrine && PortShrine.current;
        if (shrineSet && shrineSet.setLiminal) shrineSet.setLiminal(true);
        if (window.FX) FX.spawn('burst', {x: player.x, y: 1.2, z: player.y}, {size: 2.2, colors: BOSS.gore});
      }
      function close() {
        if (!active) return;
        active = false;
        level.tileAt = saved.tileAt;
        world.canOccupy = saved.canOccupy; world.lineOfSight = saved.lineOfSight; world.sightDistance = saved.sightDistance;
        if (saved.adapter) Object.assign(saved.adapter.o, {canOccupy: saved.adapter.canOccupy, lineOfSight: saved.adapter.lineOfSight});
        for (const {o, was} of hidden) o.visible = was;
        hidden.length = 0;
        if (built) built.group.visible = false;
        const shrineSet = window.PortShrine && PortShrine.current;
        if (shrineSet && shrineSet.setLiminal) shrineSet.setLiminal(false);
        // back in the real office: on its floor, wherever he was standing in the vault
        if (!world.canOccupy(player.x, player.y)) {
          const r = rooms.find(q => q.id === 'dock_manager'), rect = r ? r.rect : [L.safe[0], L.safe[1], L.safe[0], L.safe[1]];
          let best = null, bd = Infinity;
          for (let y = rect[1]; y <= rect[3]; y++) for (let x = rect[0]; x <= rect[2]; x++) {
            if (!world.canOccupy(x + .5, y + .5)) continue;
            const d = (x + .5 - player.x) ** 2 + (y + .5 - player.y) ** 2;
            if (d < bd) { bd = d; best = [x + .5, y + .5]; }
          }
          if (best) { player.x = best[0]; player.y = best[1]; }
        }
        saved = null;
      }
      function tick(dt) {
        if (!active || !built) return;
        t += dt;
        for (const h of hidden) h.o.visible = false;   // (anything that sets its own visibility each frame stays out)
        built.floorMat.emissiveIntensity = .75 + .35 * Math.sin(t * 2.1) + .15 * Math.sin(t * 7.3);
        built.wallMat.emissiveIntensity = .55 + .2 * Math.sin(t * 1.3 + 1);
        built.glows.forEach((s, i) => { s.material.opacity = .55 + .3 * Math.sin(t * 9 + i * 1.7) * Math.sin(t * 5.3 + i); s.scale.setScalar(1.4 + .25 * Math.sin(t * 6 + i)); });
        const p = built.pos;
        for (let i = 0; i < built.seedY.length; i++) { p[i * 3 + 1] += built.seedY[i] * dt; if (p[i * 3 + 1] > L.height) p[i * 3 + 1] = 0; p[i * 3] += Math.sin(t + i) * dt * .08; }
        built.embers.geometry.attributes.position.needsUpdate = true;
      }
      return {open, close, tick, canOccupy, get active() { return active; }, settings: L, pillars};
    }());

    // ---- Playtest 7: the tentacle whip and claw grab (BOSS.whip). A crimson-and-obsidian tentacle out of his chest:
    // it coils back over his shoulder glowing (the tell, he stops dead), picks its spot, lashes; if Santa is still on
    // the spot (no strafe, no roll, no shooting it back), the claw closes on him, hauls him in and up, slams him down
    // for half his health, and flings him back. Built once; one at a time; nothing of it outlives the fight.
    const W = BOSS.whip;
    const tentacle = (function () {
      const group = new THREE.Group(); group.name = 'dock-manager-tentacle'; group.visible = false; scene.add(group);
      const skin = new THREE.MeshLambertMaterial({color: 0x2a0710, emissive: 0xff1e2e, emissiveIntensity: .35});
      const beads = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), skin, W.segments);
      beads.frustumCulled = false; group.add(beads);
      const ridge = new THREE.InstancedMesh(new THREE.ConeGeometry(.5, 1.6, 5), new THREE.MeshLambertMaterial({color: 0x0c0204, emissive: 0x4a0810, emissiveIntensity: .4}), W.segments);
      ridge.frustumCulled = false; group.add(ridge);
      const clawMat = new THREE.MeshLambertMaterial({color: 0x120306, emissive: 0xff5a3a, emissiveIntensity: .6});
      const claw = new THREE.Group(); group.add(claw);
      const prongGeo = new THREE.ConeGeometry(.06, .46, 6); prongGeo.translate(0, .23, 0); prongGeo.rotateX(Math.PI / 2);   // pointing along +z
      const prongs = [];
      for (let i = 0; i < 4; i++) {
        const a = i / 4 * Math.PI * 2 + .4, m = new THREE.Mesh(prongGeo, clawMat);
        m.position.set(Math.cos(a) * .08, Math.sin(a) * .08, 0); claw.add(m);
        prongs.push({m, axis: new THREE.Vector3(-Math.sin(a), Math.cos(a), 0)});
      }
      const tipGlow = new THREE.Sprite(new THREE.SpriteMaterial({map: softGlow, color: 0xff3a2a, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending}));
      tipGlow.scale.setScalar(.9); group.add(tipGlow);
      const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), qa = new THREE.Quaternion(), one = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
      const P0 = new THREE.Vector3(), P1 = new THREE.Vector3(), P2 = new THREE.Vector3(), at = new THREE.Vector3(), prev = new THREE.Vector3(), dir = new THREE.Vector3(), side = new THREE.Vector3();
      // root, tip (THREE.Vector3s), thick (1 = full), wriggle, glow (0..1+), open (claw spread 0..1), t (clock)
      function pose(root, tip, thick, wriggle, glow, open, t) {
        group.visible = thick > .02;
        if (!group.visible) return;
        P0.copy(root); P2.copy(tip);
        dir.subVectors(P2, P0); const len = dir.length() || 1; dir.divideScalar(len);
        side.crossVectors(dir, up); if (side.lengthSq() < 1e-4) side.set(1, 0, 0); side.normalize();
        P1.addVectors(P0, P2).multiplyScalar(.5).addScaledVector(up, len * .28).addScaledVector(side, Math.sin(t * 3.1) * len * .12);
        const n = W.segments;
        for (let i = 0; i < n; i++) {
          const u = i / (n - 1), a = 1 - u;
          at.set(a * a * P0.x + 2 * a * u * P1.x + u * u * P2.x, a * a * P0.y + 2 * a * u * P1.y + u * u * P2.y, a * a * P0.z + 2 * a * u * P1.z + u * u * P2.z);
          const wig = Math.sin(u * Math.PI * 2.6 - t * 13) * wriggle * 4 * u * (1 - u);
          at.addScaledVector(side, wig * .55).addScaledVector(up, wig * .3);
          const r = (.17 - .12 * u) * thick;
          m4.compose(at, q.identity(), one.setScalar(r)); beads.setMatrixAt(i, m4);
          if (i) {   // a ridge of spines along its back, raked toward the tip
            dir.subVectors(at, prev).normalize();
            qa.setFromUnitVectors(up, dir);
            m4.compose(prev.addScaledVector(up, r * .85), qa, one.set(r * .5, r * .9, r * .5)); ridge.setMatrixAt(i, m4);
          } else { m4.makeScale(0, 0, 0); ridge.setMatrixAt(0, m4); }
          prev.copy(at);
        }
        beads.instanceMatrix.needsUpdate = ridge.instanceMatrix.needsUpdate = true;
        claw.position.copy(at); claw.lookAt(at.x + dir.x, at.y + dir.y, at.z + dir.z); claw.scale.setScalar(Math.max(.2, thick));
        for (const p of prongs) p.m.quaternion.setFromAxisAngle(p.axis, .12 + .62 * open);
        skin.emissiveIntensity = .3 + 1.6 * glow; clawMat.emissiveIntensity = .5 + 1.8 * glow;
        tipGlow.position.copy(at); tipGlow.material.opacity = Math.min(1, .25 + .8 * glow); tipGlow.scale.setScalar(.6 + 1.1 * glow);
      }
      return {pose, hide() { group.visible = false; }, group};
    }());
    const rootV = new THREE.Vector3(), tipV = new THREE.Vector3(), coilV = new THREE.Vector3();
    const easeIn = k => k * k, easeOut = k => 1 - (1 - k) * (1 - k);
    function whipRoot(g, out) {
      const s = (g.fpAnim && g.fpAnim.scale) || 1, dx = player.x - g.x, dy = player.y - g.y, d = Math.hypot(dx, dy) || 1;
      return out.set(g.x + dx / d * .3 * s - dy / d * .34 * s, 1.35 * s, g.y + dy / d * .3 * s + dx / d * .34 * s);
    }
    function whipCoil(g, w, out) {   // over his shoulder, drawn back away from Santa, writhing
      const s = (g.fpAnim && g.fpAnim.scale) || 1, dx = player.x - g.x, dy = player.y - g.y, d = Math.hypot(dx, dy) || 1;
      const k = easeOut(Math.min(1, w.t / (W.windup * .6)));
      return out.set(g.x - dx / d * .8 * k * s - dy / d * (.5 + .3 * Math.sin(clock * 5)) * s, (1.35 + 1.25 * k + .15 * Math.sin(clock * 7)) * s, g.y - dy / d * .8 * k * s + dx / d * (.5 + .3 * Math.sin(clock * 5)) * s);
    }
    const santaAt = (out, ahead = .5, h = .82) => out.set(player.x + Math.cos(player.angle) * ahead, h, player.y + Math.sin(player.angle) * ahead);
    // Half his health, in the exact amount: index.html's hurtPlayer scales by the difficulty and the first-person halving,
    // so it is measured on a first part and the rest sent to make it up. Returns the health taken.
    function slamDamage(g) {
      const A = window.Port3D && Port3D.adapter, before = health();
      if (!A || !A.hurtPlayer || !(before > 0)) return 0;
      const want = before > W.mercy ? Math.min(W.damage, before - W.floor) : Math.min(W.damage, before);
      if (want <= 0) return 0;
      player.dodging = false;
      const first = Math.max(1, Math.ceil(want * .5));
      A.hurtPlayer(first, 'melee', g);
      let took = before - health();
      if (took <= 0) return 0;
      const scale = took / first;
      for (let i = 0; i < 4 && want - took >= 1 && health() > 0; i++) {
        const h0 = health(), need = want - took;
        A.hurtPlayer(Math.max(1, Math.floor(need / scale)), 'melee', g);
        const got = h0 - health();
        if (got <= 0) break;
        took += got;
      }
      return took;
    }
    function whipEnd(g, cd) {
      const w = fight && fight.whip;
      if (w) Object.assign(w, {state: 'ready', t: 0, cd: cd == null ? W.every[0] : cd, locked: false});
      if (g) g.whip = null;
      tentacle.hide();
    }
    function playDockVo(stem) {
      if (document.hidden || sfx?.isMuted?.() || typeof window.Audio !== 'function') return;
      try {
        const el = new window.Audio((window.WE_ASSET_BASE || '') + `assets/audio/vo/${stem}_a.mp3`);
        el.volume = .9;
        const p = el.play(); if (p && p.catch) p.catch(() => {});
      } catch (e) { /* audio optional */ }
    }
    function whipTick(g, dt) {
      const w = fight.whip;
      if (!w || fight.room.id !== 'dock_manager') return;
      const A = g.fpAnim, si = Math.max(0, Math.min(W.every.length - 1, A.stage - BOSS.intro - 1));
      const dx = player.x - g.x, dy = player.y - g.y, d = Math.hypot(dx, dy) || 1;
      if (A.morph >= 0 || down(g) || getMode() !== 'finale') { if (w.state !== 'ready') whipEnd(g, 2); return; }
      w.t += dt;
      const pin = () => { g.x = w.gx; g.y = w.gy; g.angle = Math.atan2(dy, dx); g.windup = 0; g.attackTimer = Math.max(g.attackTimer || 0, .8); };
      if (w.state === 'ready') {
        w.cd -= dt;
        if (w.cd > 0 || d < W.near || d > W.far || g.stagger > .2 || player.dodging || !(health() > 0) || !world.lineOfSight(g.x, g.y, player.x, player.y)) return;
        Object.assign(w, {state: 'windup', t: 0, gx: g.x, gy: g.y, hp0: g.hp, locked: false});
        sfx.locked?.();
        playDockVo('dock_mgr_taunt_0' + (1 + Math.floor(Math.random() * 8)));
        if (!w.taught) { w.taught = true; say && say('HIS TENTACLE! STRAFE OR ROLL CLEAR, OR SHOOT IT BACK', '#ff8a5a', 2.6); }
      }
      if (w.state === 'windup') {
        pin();
        const k = w.t / W.windup;
        if (!w.locked && k >= W.lock) { w.locked = true; w.tx = player.x; w.ty = player.y; sfx.swing?.(); }   // the spot: where he is now
        if (g.hp <= w.hp0 - W.interrupt) {   // shot back: it recoils, he flinches
          g.stagger = Math.max(g.stagger || 0, .4); g.flinch = Math.max(g.flinch || 0, .3);
          say && say('TENTACLE SHOT BACK!', '#ffd27a', 1.2); sfx.parry?.();
          whipEnd(g, W.interruptCd); return;
        }
        whipCoil(g, w, coilV);
        tentacle.pose(whipRoot(g, rootV), coilV, Math.min(1, .3 + k * 1.2), .6, k < W.lock ? .4 + .6 * k : 1 + .5 * Math.sin(clock * 40), .9, clock);
        g.whip = {state: 'windup', k};
        if (w.t >= W.windup) { Object.assign(w, {state: 'lash', t: 0, fx: coilV.x, fy: coilV.y, fz: coilV.z}); }
        return;
      }
      if (w.state === 'lash') {
        pin();
        const k = Math.min(1, w.t / W.lash), e = easeIn(k);
        tipV.set(w.fx + (w.tx - w.fx) * e, w.fy + (.95 - w.fy) * e, w.fz + (w.ty - w.fz) * e);
        tentacle.pose(whipRoot(g, rootV), tipV, 1, .25, 1.2, 1, clock);
        g.whip = {state: 'lash', k};
        if (k < 1) return;
        const caught = Math.hypot(player.x - w.tx, player.y - w.ty) <= W.catch && !player.dodging && !player.roll && health() > 0;
        if (!caught) { Object.assign(w, {state: 'retract', t: 0, rx: tipV.x, ry: tipV.y, rz: tipV.z, cd: W.every[si]}); sfx.thunk?.(); return; }
        const pd = Math.hypot(player.x - g.x, player.y - g.y) || 1;
        Object.assign(w, {state: 'grab', t: 0, px: player.x, py: player.y, pitch0: player.pitch || 0,
          hx: g.x + (player.x - g.x) / pd * W.hold, hy: g.y + (player.y - g.y) / pd * W.hold});
        combat.letGo && combat.letGo();
        bossImpact(g); sfx.parry?.();
        return;
      }
      if (w.state === 'grab' || w.state === 'slam' || w.state === 'throw') {
        pin();
        player.roll = null; player.dodging = false; player.crouch = false;
        const face = Math.atan2(g.y - player.y, g.x - player.x);
        if (w.state === 'grab') {   // hauled in to his reach and lifted, the claw shut on him
          const k = Math.min(1, w.t / W.grab), e = easeOut(Math.min(1, w.t / .28));
          const nx = w.px + (w.hx - w.px) * e, ny = w.py + (w.hy - w.py) * e;
          if (world.canOccupy(nx, ny)) { player.x = nx; player.y = ny; }
          player.angle = face + Math.sin(clock * 37) * .045 * (1 - k * .4);
          player.pitch = w.pitch0 + (.34 - w.pitch0) * easeOut(k) + Math.sin(clock * 29) * .03;
          tentacle.pose(whipRoot(g, rootV), santaAt(tipV, .42, .78 + .3 * k), 1, .12, .9 + .4 * Math.sin(clock * 20), 0, clock);
          g.whip = {state: 'grab', k};
          if (k >= 1) {
            w.state = 'slam'; w.t = 0;
            const took = slamDamage(g);
            bossImpact(g); (sfx.smash || sfx.thunk)?.();
            if (window.FX) FX.spawn('burst', {x: player.x, y: .2, z: player.y}, {size: 1.6, colors: BOSS.gore});
            w.flash = 1; w.took = took;
            say && say(took > 0 ? `SLAMMED! -${Math.round(took)}` : 'SLAMMED!', '#ff5a4a', 1.6);
          }
          return;
        }
        if (w.state === 'slam') {   // the floor comes up to meet him
          const k = Math.min(1, w.t / W.slam);
          player.angle = face + Math.sin(clock * 53) * .05 * (1 - k);
          player.pitch = .34 + (-.68 - .34) * easeIn(k);
          tentacle.pose(whipRoot(g, rootV), santaAt(tipV, .42, 1.08 - .7 * k), 1, .1, 1.3, 0, clock);
          g.whip = {state: 'slam', k};
          if (k >= 1) Object.assign(w, {state: 'throw', t: 0, ax: dx / d, ay: dy / d, done: 0});   // away from him
          return;
        }
        // flung back off the claw, the view climbing back up
        const k = Math.min(1, w.t / W.throwT), step = (easeOut(k) - w.done) * W.throw; w.done = easeOut(k);
        const sx = w.ax * step, sy = w.ay * step;
        if (world.canOccupy(player.x + sx, player.y)) player.x += sx;
        if (world.canOccupy(player.x, player.y + sy)) player.y += sy;
        player.pitch = -.68 * (1 - easeOut(k)) - .05 * easeOut(k);
        tentacle.pose(whipRoot(g, rootV), santaAt(tipV, .5 + k * .6, .4 + .4 * k), 1 - k * .3, .3, .8, k, clock);
        g.whip = {state: 'throw', k};
        if (k >= 1) Object.assign(w, {state: 'retract', t: 0, rx: tipV.x, ry: tipV.y, rz: tipV.z, cd: W.every[si]});
        return;
      }
      if (w.state === 'retract') {   // back into him
        pin();
        const k = Math.min(1, w.t / .35);
        whipRoot(g, rootV);
        tipV.set(w.rx + (rootV.x - w.rx) * easeIn(k), w.ry + (rootV.y - w.ry) * easeIn(k), w.rz + (rootV.z - w.rz) * easeIn(k));
        tentacle.pose(rootV, tipV, 1 - k, .5, .4, .6, clock);
        g.whip = k < .5 ? {state: 'retract', k} : null;
        if (k >= 1) whipEnd(g, w.cd);
      }
    }
    // The screen while it has him: a red pulse at the edges through the tell, red closing in as he is lifted, a dark hit.
    function drawWhip(ctx, w, h) {
      const s = fight && fight.whip;
      if (!s || s.state === 'ready') return;
      let red = 0, dark = 0;
      if (s.state === 'windup') red = .18 + .14 * Math.sin(clock * (s.locked ? 30 : 12));
      else if (s.state === 'lash') red = .3;
      else if (s.state === 'grab') red = .35 + .3 * Math.min(1, s.t / W.grab);
      else if (s.state === 'slam') { red = .7; dark = .55 * Math.min(1, s.t / W.slam); }
      else if (s.state === 'throw') { red = .55 * (1 - Math.min(1, s.t / W.throwT)); dark = .45 * (1 - Math.min(1, s.t / W.throwT)); }
      if (red <= 0 && dark <= 0) return;
      ctx.save();
      const gr = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * .22, w / 2, h / 2, Math.max(w, h) * .72);
      gr.addColorStop(0, 'rgba(120,0,10,0)'); gr.addColorStop(1, `rgba(170,8,20,${Math.min(.85, red)})`);
      ctx.fillStyle = gr; ctx.fillRect(0, 0, w, h);
      if (dark > 0) { ctx.fillStyle = `rgba(10,0,2,${dark})`; ctx.fillRect(0, 0, w, h); }
      ctx.restore();
    }
    function begin(r) {
      checkpoint(r, 'cp_' + PREFIX + r.id + '_door');   // first, while the floor is still as he left it: a death inside comes back to this
      combat.letGo();
      fight = {room: r, crew: crews.get(r), state: 'fight', t: 0,
        was: {phase: Stealth.phase, phaseTimer: Stealth.phaseTimer, lastKnown: Stealth.lastKnown}};
      bench(true);
      lock(r, true);
      if (r.opens) world.passDoor(r.opens[0], r.opens[1]);   // task 235: the bookcase stands open for the fight
      for (const g of fight.crew) { hide(g, true); g.name = g.name || 'MERCENARY'; }
      sfx.locked && sfx.locked();
      armTray(r);
      if (r.boss) {   // a boss: the scene first, from overhead (introTick), or straight to stage 4 FP fight when Intro B video is active
        const g = fight.crew[0], mark = r.id === 'dock_manager' ? BOSS.mark : r.mark;
        const skipIntro = r.id === 'dock_manager' && window.PortVideos && PortVideos.has('beat-shrine_defiled');
        setStage(g, skipIntro ? BOSS.intro : 1);
        g.offstage = false;
        if (skipIntro) {
          const endTile = (r.walk && r.walk.length ? r.walk[r.walk.length - 1] : r.enters) || r.enters;
          g.x = endTile[0] + .5; g.y = endTile[1] + .5; g.gaitHold = false;
          g.dormant = false;
          player.x = (mark ? mark[0] : 69) + .5; player.y = (mark ? mark[1] : 7) + .5; player.inBox = false;
          lights(true);
          fight.intro = null; fight.state = 'fight';
          fight.whip = {state: 'ready', t: 0, cd: BOSS.whip.first};
          Stealth.engage(g, player);
          player.angle = Math.atan2(g.y - player.y, g.x - player.x); player.pitch = -.05;
          arena.open();
          setMode('finale');
          enter(r);
          bossImpact(g);
          return;
        }
        fight.state = 'intro';
        lights(true);   // the room's power stutters back on: the scene is watched, not guessed at in the dark
        fight.intro = {step: 'walk', at: 0, t: 0, px: player.x, py: player.y, path: r.walk && r.walk.length ? r.walk : [r.enters],
          mx: mark ? mark[0] + .5 : player.x, my: mark ? mark[1] + .5 : player.y};
        return;
      }
      // Lane 2: the room's tier. Roles, health, armour and the mid-room shell drops (doomShellDrop, never g.shellDrop).
      const prof = fight.prof = ROOM_PROFILES[r.id] || ROOM_PROFILES.records_ambush;
      fight.downCount = 0;
      tactic.reset();
      fight.crew.forEach((g, i) => {
        const role = prof.roles[i % prof.roles.length], armored = role === 'heavy', hp = armored && prof.heavyHp ? prof.heavyHp : prof.hp;
        clearTactics(g, true);
        Object.assign(g, {fpRole: role, fpArmor: armored, name: armored ? 'ARMORED MERC' : 'MERCENARY', hp, maxHp: hp,
          doomShellDrop: (prof.shellDrops && prof.shellDrops[i]) || null});
      });
      fight.rushes = r.mercs.map(([, , delay = .24, ...route], i) => ({delay, route, next: 0, flank: r.flanks?.find(f => f[0] === i)}));
      player.angle = r.face; player.pitch = 0;
      setMode('finale');
      enter(r);
    }
    // Out of the liminal vault and out of the tentacle's grip (every way a fight ends: won, switched off, a way back).
    function letGoAll() {
      if (fight) for (const g of fight.crew) g.whip = null;
      if (fight && fight.whip) fight.whip.state = 'ready';
      tentacle.hide();
      arena.close();
    }
    function finish() {
      const r = fight.room;
      letGoAll();
      for (const g of fight.crew) hide(g, false);
      bench(false);
      kept = SETTINGS.keepDown ? keepDown(r) : [];   // after the bench is undone (it knows who was on the floor), before the checkpoint (so it is kept)
      Object.assign(Stealth, fight.was);   // the floor's alert level is what it was at the door
      fight = null; stamp = null; lights(false);
      lock(r, false);
      if (SETTINGS.openDoor) world.passDoor(r.door[0], r.door[1]);
      setMode('sneak');
      setFlag(clearFlag(r));
      updateDoorLights(true);
      if (r.sets) setFlag(r.sets);
      let text = r.clearText || 'DOOM ROOM CLEAR · DOOR UNLOCKED';
      const a = combat.ammo, maxP = a.pistolMax || 10;
      if (r.boss) {   // the boss's reward, before the checkpoint so it is kept
        const W = BOSS.reward;
        if (combat.stats) combat.stats.score += W.score;
        a.cookie = (a.cookie || 0) + W.cookie; a.present = (a.present || 0) + W.present; a.coal = (a.coal || 0) + W.coal;
        const gotP = Math.max(0, Math.min(W.pistol || 6, maxP - (a.pistol || 0)));
        if (gotP > 0) a.pistol = (a.pistol || 0) + gotP;
        const hp = health();
        if (hp > 0 && hp < 100) healBy(Math.max(W.heal, W.floor - hp));
        sfx.heal && sfx.heal();
        text = gotP > 0 ? W.text.replace(/ · DOOR UNLOCKED$/, ` · +${gotP} .22 AMMO · DOOR UNLOCKED`) : W.text;
      } else {
        const gotP = Math.max(0, Math.min(CLEAR_PISTOL, maxP - (a.pistol || 0)));
        if (gotP > 0) {
          a.pistol = (a.pistol || 0) + gotP;
          sfx.intel && sfx.intel();
          text = text.replace(/ · DOOR UNLOCKED$/, '') + ` · +${gotP} .22 AMMO · DOOR UNLOCKED`;
        } else {
          sfx.unlocked && sfx.unlocked();
          text = text.replace(/ · DOOR UNLOCKED$/, '') + ' · .22 AMMO FULL · DOOR UNLOCKED';
        }
      }
      checkpoint(r, 'cp_' + PREFIX + r.id);
      say && say(text, r.boss ? '#ffe08a' : '#8ef', r.boss ? 4.5 : 3);
      tactic.reset();
      try { window.dispatchEvent(new CustomEvent('doom:clear', { detail: { id: r.id, tier: (ROOM_PROFILES[r.id] && ROOM_PROFILES[r.id].tier) || 1 } })); } catch (e) { /* no CustomEvent */ }
    }
    // Switched off mid-fight: out of it as if it never started.
    function abort() {
      const r = fight.room;
      letGoAll();
      for (const g of fight.crew) hide(g, true);   // (hide clears every fp* field)
      tactic.reset();
      bench(false); Object.assign(Stealth, fight.was);
      fight = null; stamp = null; lights(false);
      lock(r, false);
      setMode('sneak');
    }

    let lastNow = performance.now();
    function update(dt, paused) {
      clock += dt;
      bossLook(dt);
      // real seconds since the last frame, for the beat: the game's dt is capped per frame and slowed by a kill's slow-mo
      const now = performance.now(), real = Math.min(.5, (now - lastNow) / 1000); lastNow = now;
      if (!started) {   // the test link: beside the door (once, on the first frame)
        started = true;
        if (start && on) {
          const r = rooms.find(q => q.id === start) || rooms[0];
          // #doomroom=<a setpiece's id> with a `test` spot (task 235, 'dock_manager'): in front of the shrine with the bookcase open, in the dark
          if (r.on && r.test) { setFlag('bookcase_open'); setFlag('rudolph_on'); player.x = r.test[0] + .5; player.y = r.test[1] + .5; player.angle = -Math.PI / 2; }
          else {   // any other room: outside its door, looking at it, and the flag it waits for already set
            player.x = r.stand[0] + .5; player.y = r.stand[1] + .5; player.angle = Math.atan2(r.door[1] - r.stand[1], r.door[0] - r.stand[0]);
            if (r.on) setFlag(r.on);
          }
          if (start === 'dark') setFlag('rudolph_on');
        }
      }
      updateDoorLights(paused);
      // the vault is open only through the Dock Manager's first-person fight (and its closing beat); never left behind
      if (arena.active && !(fight && fight.room.id === 'dock_manager' && fight.state !== 'intro' && getMode() === 'finale')) letGoAll();
      arena.tick(paused ? 0 : real);
      if (fight) {
        if (!on || skipped(fight.room)) { abort(); return; }
        bench(true);
        if (paused || health() <= 0) return;
        if (fight.state === 'intro') { introTick(real); return; }
        if (fight.state === 'fight') {
          if (fight.room.boss) for (const g of fight.crew) bossTick(g, real);
          else {
            roomRush(dt);
            tactic.tick(dt);   // lane 2: tacticalTick (strafe, duck, pop, telegraph, burst; drops; MAN DOWN)
            fight.downCount = fight.crew.filter(down).length;
          }
          if (fight.crew.every(down)) { fight.state = 'beat'; fight.t = fight.room.boss ? SETTINGS.bossBeat : SETTINGS.beat; say && say('ROOM CLEAR', '#8ef', SETTINGS.beat); }
        } else if ((fight.t -= real) <= 0) finish();
        return;
      }
      for (const r of rooms) {
        flags.add(openFlag(r));   // an ordinary door (a restore of an older snapshot would have dropped the flag)
        for (const g of crews.get(r)) { g.offstage = true; g.dormant = true; }
      }
      if (!on || paused || getMode() !== 'sneak' || health() <= 0 || sack.dead) return;
      for (const r of rooms) if (!skipped(r) && !flags.has(clearFlag(r)) && ready(r, real) && inside(r, player.x, player.y)) { begin(r); break; }
    }
    // Every way back (a rebirth, R, a load): out of first person (index.html has already set the mode from the
    // snapshot), everyone else back as he was, the door an ordinary door, and the room's mercenaries whole
    // again, or down for good if the snapshot has the room cleared. (The floor's own guards a cleared room took down
    // need nothing here: they are in the snapshot's baggedGuardIds, or not, and sack.js has already put that back.)
    function reset() {
      stamp = null; settled.clear();
      tactic.reset();   // (hide() below clears every crew member's fp* fields)
      letGoAll();   // (sack.js has already put Santa where the snapshot has him: closing the vault leaves him there)
      if (fight) {
        bench(false);
        fight = null; lights(false);
        if (getMode() === 'finale') setMode('sneak');
      }
      for (const r of rooms) {
        lock(r, false);
        for (const g of crews.get(r)) hide(g, !flags.has(clearFlag(r)));
      }
    }

    // There is no card (it was DOOM ROOM, one line and CLICK TO START, with the game held under it): nothing here holds a
    // key, the clock or a call. key() and dismiss() stay for index.html, which still asks; `card` is always false.
    function dismiss() { return false; }
    function key() { return false; }
    const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
    // The top of a boss, in tiles: where his bar hangs, and where fps.js's chevron points (guide()'s target.h).
    const headOf = g => SETTINGS.bar.head * ((g.fpAnim && g.fpAnim.scale) || 1) + SETTINGS.bar.gap;
    // The boss's health, on him: a thin bar over his head in the world (projected through this frame's camera), as wide
    // as he is, with a notch at each part of the fight and a pale sliver where the last hit landed. Off screen or
    // behind Santa there is no bar: the guide's arrow and its percentage have him.
    const barAt = new THREE.Vector3(), barEdge = new THREE.Vector3();
    let chip = 1;
    function drawBar(ctx, w, h, fs, camera, real) {
      const g = fight.crew[0], A = g && g.fpAnim, B = SETTINGS.bar;
      if (!g || !A || down(g)) { chip = 1; return; }
      const k = clamp(g.hp / g.maxHp, 0, 1);
      chip = chip > k ? Math.max(k, chip - real * B.drain) : k;
      if (!camera || !camera.projectionMatrix) return;
      const top = headOf(g);
      barAt.set(g.x, top, g.y).project(camera);
      if (!(barAt.z > -1 && barAt.z < 1)) return;   // behind the eye
      const sx = (barAt.x + 1) / 2 * w, sy = (1 - barAt.y) / 2 * h;
      barEdge.setFromMatrixColumn(camera.matrixWorld, 0).multiplyScalar(B.width * (A.scale || 1) / 2);   // half his width, along the view's own right
      barEdge.set(g.x + barEdge.x, top + barEdge.y, g.y + barEdge.z).project(camera);
      const half = clamp(Math.abs((barEdge.x + 1) / 2 * w - sx), fs * B.min / 2, fs * B.max / 2);
      if (sx < -half || sx > w + half) return;      // off to one side
      const bh = Math.max(4, Math.round(fs * B.thick)), x = Math.round(clamp(sx, half + fs, w - half - fs) - half);
      const y = Math.round(clamp(sy + fs * .35, fs * B.top, h * B.bottom)), bw = Math.round(half * 2);
      const parts = Math.max(1, A.stages - BOSS.intro), turning = A.morph >= 0;
      ctx.save();
      ctx.fillStyle = 'rgba(4,6,12,.94)'; ctx.fillRect(x - 3, y - 3, bw + 6, bh + 6);   // a dark frame: he is red, and so is the room
      ctx.fillStyle = '#2a070b'; ctx.fillRect(x, y, bw, bh);
      if (chip > k) { ctx.fillStyle = '#ffd9c2'; ctx.fillRect(x + bw * k, y, bw * (chip - k), bh); }
      ctx.fillStyle = turning && clock % .16 < .08 ? '#ffe08a' : g.flinch > 0 ? '#ff8a6a' : '#ff3b2e';   // gold flicker while he turns
      ctx.fillRect(x, y, Math.max(k > 0 ? 2 : 0, bw * k), bh);
      ctx.fillStyle = 'rgba(255,255,255,.26)'; ctx.fillRect(x, y, bw * k, Math.max(1, Math.round(bh * .3)));
      ctx.fillStyle = 'rgba(4,6,12,.94)';
      for (let i = 1; i < parts; i++) ctx.fillRect(Math.round(x + bw * i / parts) - 1, y, 2, bh);   // a part of the fight each (he turns at every one)
      ctx.restore();
    }
    // Keep the room's name above the crosshair for SETTINGS.stamp seconds.
    function drawStamp(ctx, w, h, fs, now) {
      const t = (now - stamp.at) / 1000, T = SETTINGS.stamp;
      if (t >= T) { stamp = null; return; }
      const kin = clamp(t / SETTINGS.stampIn, 0, 1), kout = clamp((T - t) / SETTINGS.stampOut, 0, 1);
      const size = Math.floor(fs * 1.8), off = Math.max(1, Math.round(size * .06));
      ctx.save();
      ctx.globalAlpha = .92 * kin * kout;
      ctx.translate(w / 2, h * .13);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = `bold ${size}px monospace`;
      const max = w * .84;
      ctx.fillStyle = '#0a0206'; ctx.fillText(stamp.title, off, off, max);
      ctx.fillStyle = '#ff4a3a'; ctx.fillText(stamp.title, 0, 0, max);
      ctx.restore();
    }
    // index.html calls draw(ctx, w, h) every frame, after the scene and the first-person HUD. cam: this frame's camera
    // if the caller has it; otherwise the rig's own (Port3D.cameraRig.active: the one just rendered).
    let drawnAt = performance.now();
    function draw(ctx, w, h, cam) {
      const now = performance.now(), real = Math.min(.1, (now - drawnAt) / 1000); drawnAt = now;
      if (!fight) { stamp = null; chip = 1; return; }
      if (health() <= 0 || sack.dead || (elfcom() && elfcom().view)) return;   // the death's screen, or a full call, has it
      const fs = Math.max(12, Math.floor(h / 28));
      const hud = window.Port3D && Port3D.hudMode;   // the bar is HUD: a clean screen (index.html's hudMode) has none
      if (fight.room.boss && getMode() === 'finale') {
        const camera = cam || window.Port3D?.cameraRig?.active;
        const g = fight.crew[0];
        shooter?.drawBossMood?.(ctx, w, h, camera, g);
        drawWhip(ctx, w, h);   // playtest 7: the tentacle's tell and grip, on screen
        if (fight.state === 'fight' && (!hud || hud === 'full')) drawBar(ctx, w, h, fs, camera, real);
      }
      if (stamp) drawStamp(ctx, w, h, fs, now);
    }
    // What fps.js's guide says under the health bar while the room is on (index.html's setGuide asks here first): two
    // or three words and a target for its arrow. A boss's target is a point over his head (h), so fps.js's chevron sits
    // on top of his bar instead of through it.
    function guide() {
      if (!fight) return null;
      const left = fight.crew.filter(g => !down(g));
      if (!left.length) return {text: 'ROOM CLEAR', target: null, color: '#8ef'};
      const near = left.reduce((a, g) => g.offstage ? a : !a || Math.hypot(g.x - player.x, g.y - player.y) < Math.hypot(a.x - player.x, a.y - player.y) ? g : a, null);
      if (fight.room.boss) return {text: `${fight.room.boss.name.replace(/^THE /, '')} ${Math.max(1, Math.ceil(100 * near.hp / near.maxHp))}%`,
        target: {x: near.x, y: near.y, h: headOf(near)}, color: '#ff8a5a'};
      return {text: `${left.length} LEFT`, target: near, color: '#ff8a5a'};
    }

    return current = {update, reset, draw, key, guide, dismiss, rooms, progress, doorMarkers, settings: SETTINGS,
      get active() { return !!fight; }, get card() { return false; }, get room() { return fight ? fight.room : null; },
      get roomId() { return fight && fight.room ? fight.room.id : null; },
      get crew() { return fight?.state === 'fight' ? fight.crew : null; },
      get stamp() { return stamp ? stamp.title : null; }, get kept() { return kept.slice(); },
      get state() { return fight ? fight.state : null; }, get mercs() { return [...mine]; }, get benched() { return benched.size; },
      cleared: r => cleared(r || rooms[0]), openFlag, clearFlag};
  }
  return {extend, create, set, ROOMS, SETTINGS, KEY, ROOM_PROFILES, Tactics, clearTactics, get current() { return current; }, get on() { return on; }, get fromUrl() { return fromUrl; }, get loaded() { return loaded; }};
}());
