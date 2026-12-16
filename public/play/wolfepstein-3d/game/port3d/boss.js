// The Yachtmaster, floor 1's boss (task 177, Jamie's rulings 2026-11-11; task 172's harpoon / corks / bribe fight
// is replaced). Two parts, each won by counted hits, not a health bar. His body shrugs off the shotgun throughout.
//   PART 1, GRENADE TENNIS (7 returned grenades hit him)
//     Opener: the harpoon gun (task 172's). Shoot the gun out of his hands (the gun is its own hitbox; HARPOON.gunHp
//     pellets). Six shots, a reload, six more, until it's shot away; then it's gone for good and the grenades start.
//     He lobs a grenade at Santa. Right click / Q swings the shotgun like a bat (fps.js): inside the last TENNIS.window
//     seconds of its flight the swing sends it back along Santa's aim. It explodes on him for one of the seven, or on
//     a crate. Swing too early and it's fumbled; miss and it lands: it rolls and blows after TENNIS.fuse (Nice, or
//     while he has more than half his pips), or blows on contact (Court, or below half). Faster as he's hit; two at
//     once in his last third.
//   PART 2, THE CHOPPER (5 cancelled rockets)
//     He runs to the helipad and takes off (the checkpoint: the flag boss_part2). The chopper orbits the deck, its
//     height rising and falling. Guns: a red line across the deck through Santa, then bullets along it; behind a
//     crate is safe. Rockets: a 2 s charge (glow, rising whine) at the pod, then it flies at Santa. Left click (or
//     E / G) throws a grenade at the cursor; one that reaches the charging rocket cancels it AND counts as one of the
//     five (task 192, Jamie: "cancelling a rocket with a grenade counts as a hit. Just five hits"; task 177's
//     open / closed pairing is gone). Five cancels and the chopper comes down.
//     A rocket that misses Santa goes on into a crate and blows it: grenades and limited health. A reserve belt refills when empty.
//     Buzz saw: he marks a fixed swath, tips his rotor down to deck height and sweeps it end to end between volleys.
//   ONE ON ONE (task 192): nobody else is on the deck in either part. waves.js stands every other guard down and
//     clears the gauntlet's bodies before he wakes; nothing spawns here.
//   GRENADES YOU CAN SEE (task 192, LOOK): twice the size, Luke's frag_grenade sprite when task 180's sprites are on,
//     a fuse glow, a trail, a shadow under it and a marker where it lands. His are RED, Santa's (thrown or batted
//     back) are GREEN. A white-gold ring flashes on the deck for the perfect bat moment.
//   THE MOUSE (task 192): from above, the cursor's point on the deck is where a grenade lands (clamped to
//     GRENADE.range; a ring round Santa shows the range, a marker the landing spot). Part 1: left click is the
//     shotgun (the harpoon opener needs it), E / G / middle click throws. Part 2: left click throws too.
//   CRATES: six supply crates on the sun deck, boss.js's own prop colliders (the level grid is untouched). Any grenade
//     or rocket that explodes next to one breaks it open.
// Cutscene hooks: every beat fires a window CustomEvent and opts.onEvent(name, detail): boss:part1_start,
//   boss:gun_shot_away, boss:tennis_hit n, boss:part1_won, boss:part2_start, boss:rocket_cancel n, boss:chopper_hit n
//   (the last two fire together now), boss:part2_won. For now each scored hit is a short slow-mo and a camera push.
// THE VIEW (Jamie, 2026-11-11): the fight is played in the OVERHEAD camera, the rest of the game's view, not first
//   person: Luke's sprites are isometric, and tennis and the orbiting chopper are read-the-arc games. VIEW.default is
//   'overhead' | 'firstperson'; #bossview=firstperson or V during the fight switches (task 192: V is a debug toggle
//   only, off the HUD). The game mode stays 'finale' (rules, waves, the ending); index.html only swaps the camera,
//   Santa's rig and the controls. Task 192: the overhead camera is the game, so it takes over the moment the deck
//   gauntlet's last merc falls (opts.afterGauntlet) and keeps the ending too; first person is only the gauntlet.
//   Overhead, Santa aims at the mouse cursor (the point under it at chest height): the shotgun, the bat's return and
//   the grenade all go that way. Everything to read is on the deck as well as in the air: the chopper's shadow, a ring
//   under it while a rocket charges, a red reticle where the rocket will land, a closing ring where a lob comes down.
//   A scored hit pushes the camera in (zoom overhead, field of view in first person). The HUD keeps VIEW.portrait
//   (bottom left) empty for task 180's Santa health portrait.
// Looks live in four small functions (chopperModel, crateModel, gunModel, pickupModel) so the art pass (task 176:
//   heli.js's PortHeli, dressed crates) can swap models in with no gameplay change.
// Stealth only walks him (HOLD: stand off at range, facing Santa; sendTo: the run to the helipad).
window.PortBoss = (function () {
  'use strict';
  const HOLD = {range: 7.5, damage: [0, 0], every: 1e9, aim: 0, lob: true, hold: true};   // Stealth's part: stand off and face him
  // The opener. gunHp: pellets on the gun to knock it out of his hands; gunR: the gun's hitbox; after: the beat before the first grenade.
  const HARPOON = {clip: 6, every: .85, speed: 13, damage: 14, radius: .5, reload: 3, range: 11, first: 1.4, gunHp: 4, gunR: .45, after: 1.6};
  // Part 1. [a, b] pairs run from his first pip to his last. window: the swing's timing window (the last n seconds of the
  // lob); early: a swing this long before the window fumbles that grenade; reach: how far from where it's coming down Santa
  // can be and still bat it; back: the return's speed; hitRadius / splash: how close a return must pass / burst to count.
  const TENNIS = {hits: 7, window: .3, early: .45, reach: 1.9, flight: [1.3, .85], every: [2.8, 1.6], first: 1.2, windup: .45,
    double: 1 / 3, doubleGap: .5, height: 2.4, back: 22, hitRadius: .95, splash: 1.3,
    fuse: 1.5, roll: 2.2, blast: 1.9, damage: 18, stagger: 1.1, slowmo: .45, push: .5, fall: .8};   // fall: he's down for this long after the seventh, then up and running (task 192; 1.5 felt like a stall)
  // Part 1 on the move (Jamie, 2026-11-22: standing still and tapping the bat won). After each lob he walks to a new
  // spot on the north deck (band: tiles either side of where he started, inside spec.strafeX; north / south: rows
  // from his start), `step` tiles from where he is, at `speed`. He's planted for his own throw's tell and from
  // `settle` s before a lob of his lands (so the return Santa lines up still finds him), and while a return is on its way.
  const MOVE = {speed: 2.4, band: [-7, 7], north: -3, south: 1.5, step: [2.5, 5.5], settle: .95, r: .4, tries: 10, near: 3};
  // ...and a quick spare-harpoon snap shot between lobs: a red glint for `aim` s at the muzzle, then one spear
  // straight at Santa (sidestep or roll). Every [first pip, last pip] s, `campFast` times as often while Santa has
  // stayed within `camp` tiles of one spot for `campAfter` s. Never with a lob of his in the air (the bat's window is
  // its own), and it holds his next throw back if it has to so the spear's out first.
  const POKE = {every: [5, 3.6], first: 3, aim: .55, damage: 8, camp: 1.2, campAfter: 1.5, campFast: 2.2, gap: .35};
  // Santa's grenades (E / G). assist: within this many radians of a charging rocket the throw is solved to meet it
  // (the skill is the timing and facing it, not the arc); lead: the flight time's limits; fly: its speed when assisted;
  // arm: it can't go off on the crate he's hiding behind for this long after it leaves his hand.
  // range: the furthest a cursor throw lands (task 192); air: its flight time, [point blank, at range].
  const GRENADE = {start: 5, max: 9, speed: 21, up: 3.2, gravity: 12, blast: 2, damage: 18, every: .45, assist: .3, assistRange: 18, lead: [.3, .85], fly: 19, arm: .12,
    range: 11, near: .9, air: [.36, .62], reserve: 3, refill: .45};
  // Task 192, how a grenade reads from above. size: the mesh, times the old one (2 was a touch big, Jamie 2026-11-22: 1.45); sprite: Luke's frag_grenade, in the
  // pack's units (pickups are .5); his / santa: whose it is, by colour (glow, trail, marker); trail: [life s, gap s, size];
  // blob: the shadow under it, [radius on the deck, radius at 4 tiles up]; perfect: the bat's perfect moment, as a share
  // of TENNIS.window either side of its middle (the ring on the deck shows for exactly that long).
  const LOOK = {size: 1.45, sprite: .78, his: 0xff2a14, santa: 0x2cff7a, glow: 2.3, trail: [.5, .02, .95], blob: [.46, .22], perfect: .28};
  const BAT = {time: .4, contact: .42, recovery: .72, knockback: 1.45, blast: 1.4, damage: 1.55};
  const POWER = {tap: .12, good: .34, sweet: .56, over: .72, end: 1.08, boost: 1.36};
  const TIMING = {gold: '#ffe08a', cyan: '#8ef1ff', red: '#ff8063', trail: 0xffdc72, hold: .68};
  // All three yacht timing challenges share one canvas plate.
  function drawTimingMeter(ctx, w, h, meter, now, avoid = []) {
    const shown = Math.min(innerWidth, innerHeight * 16 / 9);
    const px = shown > 0 ? ctx.canvas.width / shown : 1;
    const scale = Math.min(px, w / 680, h / 420);
    const bw = 635 * scale, bh = 128 * scale, gap = 16 * scale;
    const cx = (w - bw) / 2, cy = h * .76 - bh / 2;
    const candidates = [[cx, cy], [cx, h * .65 - bh / 2], [cx, h * .85 - bh / 2],
      [gap, cy], [w - bw - gap, cy], [cx, h * .31 - bh / 2]];
    const fits = ([x, y]) => avoid.every(r => !r || x + bw + gap <= r.x || x - gap >= r.x + r.w ||
      y + bh + gap <= r.y || y - gap >= r.y + r.h);
    const [x, y] = candidates.find(fits) || candidates[0];
    const barX = x + 25 * scale, barY = y + 56 * scale, barW = bw - 50 * scale, barH = 25 * scale;
    const ink = meter.color;
    ctx.save();
    ctx.fillStyle = '#090e18';
    ctx.shadowColor = '#000'; ctx.shadowBlur = 18 * scale;
    ctx.fillRect(x, y, bw, bh);
    ctx.shadowBlur = 0;
    ctx.strokeStyle = meter.until || ink === TIMING.gold ? ink : '#708299';
    ctx.lineWidth = 4 * scale; ctx.strokeRect(x, y, bw, bh);
    ctx.fillStyle = '#02050a'; ctx.fillRect(barX - 5 * scale, barY - 5 * scale, barW + 10 * scale, barH + 10 * scale);

    let from = 0;
    for (const [end, color] of meter.zones) {
      const left = barX + barW * from, right = barX + barW * end;
      ctx.fillStyle = color; ctx.fillRect(left, barY, right - left, barH);
      if (color === TIMING.gold) {
        ctx.fillStyle = '#fff6d6'; ctx.shadowColor = '#ffc843'; ctx.shadowBlur = 12 * scale;
        ctx.globalAlpha = .77 + .23 * Math.sin(now * 16);
        for (const tick of [left, right]) ctx.fillRect(tick - 2 * scale, barY - 5 * scale, 4 * scale, barH + 10 * scale);
        ctx.globalAlpha = 1; ctx.shadowBlur = 0;
      }
      from = end;
    }
    const needle = barX + barW * Math.max(0, Math.min(1, meter.at));
    ctx.fillStyle = '#02050a'; ctx.fillRect(needle - 7 * scale, barY - 8 * scale, 14 * scale, barH + 16 * scale);
    ctx.fillStyle = '#fff'; ctx.shadowColor = ink; ctx.shadowBlur = 10 * scale;
    ctx.fillRect(needle - 3 * scale, barY - 8 * scale, 6 * scale, barH + 16 * scale);

    ctx.textBaseline = 'middle';
    ctx.font = `bold ${Math.round(30 * scale)}px monospace`;
    ctx.textAlign = 'right'; ctx.fillStyle = ink; ctx.fillText(meter.label, barX + barW, y + 27 * scale, barW * .47);
    ctx.shadowBlur = 0;
    ctx.font = `bold ${Math.round(23 * scale)}px monospace`;
    ctx.textAlign = 'left'; ctx.fillStyle = '#f3f7ff'; ctx.fillText(meter.title, barX, y + 27 * scale, barW * .49);
    if (meter.hint) {
      ctx.textAlign = 'center'; ctx.fillStyle = '#e1e8f5'; ctx.fillText(meter.hint, x + bw / 2, y + 105 * scale, barW);
    }
    ctx.restore();
    return {x: x - gap / 2, y: y - gap / 2, w: bw + gap, h: bh + gap};
  }

  // Part 2. The orbit is an ellipse over the deck; guns and rockets ramp from his first pip to his last.
  // rocket.lock: the fraction of the charge after which its target stops following Santa (the reticle goes solid),
  // so there is lock-to-impact time to walk out of the blast; skip: how far a miss will carry on to a crate.
  // Task 192: five cancels win, so the cadence is a little quicker than 177's ten rockets (every was [6, 4.2], first 4)
  // and the guns may open up during a charge from his second hit (guns.overlapAt; two lines from the third, as before).
  // Jamie, 2026-11-22: quicker again once the timing's learnt (guns [3.6, 2.4] -> [3, 2], rockets [5.5, 3.8] -> [4.8, 3.2],
  // overlap from the first hit). The hand-over from part 1 was a stall: takeoff 2.6 -> 1.7, runMax 7 -> 2.2, and a
  // Yachtmaster who stops making ground on the run (less than stuckMove tiles in `stuck` s) boards there and then.
  const CHOPPER = {hits: 5, centre: [136.5, 13], radius: [12, 7.5], speed: .3, height: 5.2, bob: 1.3, takeoff: 1.7, runMax: 2.2, stuck: .5, stuckMove: .15,
    guns: {every: [2.6, 1.85], first: 2.1, warn: 1, sweep: .72, length: 14, half: 1.15, damage: 23, cover: 2.6, twoAt: 2, overlapAt: 1},
    rocket: {every: [4.1, 2.75], first: 3, charge: 2, lock: .6, hitR: 1.5, speed: 15, blast: 2.65, damage: 43, skip: 16},
    saw: {first: 7.2, every: [10, 6.6], warn: [1.65, 1.25], pass: [1.58, 1.25], recover: 1.2, clear: .65,
      rows: [6.8, 30], half: [1.5, 2.05], bite: .8, damage: [22, 32], height: 1.62, pitch: -.32, tilt: -1.05, reach: 1.05},
    slowmo: .5, push: .6, crash: 2.6, save: [130.5, 20.5]};
  // The supply crates. respawn: seconds, [part 1, part 2]; near: an explosion this close breaks one; life: a drop lies this long.
  const CRATES = {at: [[125, 6], [137, 6], [147, 7], [131, 18], [143, 18], [137, 10]], size: 1, height: 1.5, near: 1.7,
    respawn: [20, 4.5], clear: 1.6, grenades: 6, p1Grenades: 2, heal: 25, p2Heal: 15, life: 14, p2Life: 4.5, drops: ['grenade', 'shell', 'health']};
  const PUSH = {fov: 13, zoom: .22, time: .55};
  const FINALE_WATCH = 1.2;   // playtest 7: s Santa stands in a spent t_sun_deck, still in the sneak, before it fires again
  // The view. zoom: the overhead camera's, [part 1, part 2] (1 is the sneaking game's; smaller sees more deck);
  // focus: how far the camera leans from Santa toward [him, the chopper as drawn]; lean: the most it leans, in tiles;
  // aimH: the height of the plane the cursor aims on; assistR: a throw aimed this close to the charging rocket (as
  // drawn, or its ring on the deck) is solved to meet it; portrait: screen fractions left clear for the health portrait.
  const VIEW = {default: 'overhead', zoom: [.8, .55], focus: [.35, .5], lean: 7, aimH: 1, assistR: 2.6,
    portrait: {x: .012, y: .6, w: .17, h: .38}};

  function create(THREE, scene, opts) {
    const {def, player, world, world3d, combat, sfx} = opts;
    const g = combat.boss, spec = def.boss;
    // The fight's own words: a call of two or three (GOOD!, +2 GRENADES, 3/5), small, over Santa's head for a moment
    // (draw()). No sentences and nothing that explains a key: what to do is the guide's label (guide()), what is left of
    // him is the bar over his head, and neither sits in the middle of the screen.
    let call = null;
    function pop(text, color = '#8ef', t = .9) { call = {text, color, t, life: t}; }
    // Playtest 2 (16:30-18:40): a cancelled rocket has to read as a HIT, at a glance, mid-dodge. HITFX: the chopper flashes
    // white-hot (held through the hitstop), a shock ring goes out round it in the air and another on the deck under it,
    // a big HIT! n/5 bursts over the chopper itself (where the eye is), the screen blinks, and the camera jolts (play.js's
    // own hitstop / shake / punch). A throw that passes close and misses says CLOSE! over the chopper, so a near thing
    // reads as one. flash, ring, label, screen: seconds; ringSize: [in the air, on the deck] tiles out; near: hitR times.
    const HITFX = {flash: .32, color: 0xfff1cc, ring: .55, ringSize: [4.8, 3.4], label: 1.3, labelSize: 30, screen: .18, near: 2.1, closeSize: 18};
    let hitLabel = null, screenFlash = 0, chopFlash = 0, flashMats = null;
    function chopLabel(text, color, size, life) { hitLabel = {text, color, size, t: life, life}; }
    function jolt() { try { const p = window.Port3D && Port3D.play; if (p && p.impact) p.impact('shiv', {x: chop.x, y: chop.y}); } catch (e) { /* the juice is never worth a frame */ } }   // 'shiv': hitstop .13 + shake + camera punch, and nothing spawned on the deck
    const root = new THREE.Group(); scene.add(root);
    // Light sliding across the deck under what flies (overlays.js's floor light: pooled additive washes, no new
    // THREE lights). floorLight follows something while it's called each frame; floorFlash is a one-off.
    const OV = () => (window.PortOverlays && PortOverlays.trackLight ? PortOverlays : null);
    function floorLight(id, x, y, color, radius, intensity) { const o = OV(); if (o) o.trackLight(id, x, y, color, radius, intensity); }
    function floorFlash(x, y, color, radius, life, intensity) { const o = OV(); if (o) o.flashFloor(x, y, color, radius, life, intensity); }
    function floorOut(id) { const o = OV(); if (o && o.dropLight) o.dropLight(id); }
    // FLOOR: how the deck lights up under each thing. A grenade's pool is tight and bright near the deck and wide and
    // faint up high ([at the deck, at `high` tiles up]); his are crimson, Santa's emerald.
    const FLOOR = {his: 0xff1c2c, santa: 0x1cff6a, nade: {radius: [1.05, 2.7], intensity: [1.1, .28], high: 5},
      rocket: {color: 0xff8a24, hot: 0xffb84a, radius: [1.3, 2.9], intensity: [.3, 1.15], high: 7, near: 8},
      spear: {color: 0xff5a3a, radius: .85, intensity: .32}, guns: {color: 0xffd76a, radius: 1.35, intensity: .6},
      fuse: {radius: [.8, 1.4], intensity: [.2, .7]}};
    if (!g || !spec) {
      return {update() {}, lob() {}, reset() {}, draw() {}, targets: () => [], guide: () => null, swing: () => null, throwGrenade: () => null,
        focus: () => null, hud: () => null, get phase() { return 0; }, get fighting() { return false; }, get overhead() { return false; }, view: 'firstperson'};
    }
    const flags = opts.flags || new Set(), setFlag = opts.setFlag || (name => flags.add(name));
    const play = (name, ...a) => { if (sfx[name]) sfx[name](...a); };
    const lerp = (a, b, k) => a + (b - a) * Math.max(0, Math.min(1, k));
    const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
    const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
    const fx = (name, at, o) => { if (window.FX) FX.spawn(name, at, o); };
    g.attack = HOLD;
    const home = {x: g.x, y: g.y, angle: g.angle};
    const fpFov = opts.cameraRig ? opts.cameraRig.firstPerson.fov : 68;
    const pad = {x: spec.helipad[0] + .5, y: spec.helipad[1] + .5};

    // ---- state
    let state = 'idle';   // idle (asleep) | opener | tennis | fall | run | takeoff | orbit | crash | down
    let clock = 0, lastReal = performance.now();
    const said = new Set(), events = [];
    // part 1
    let clip = HARPOON.clip, shotT = HARPOON.first, reloadT = 0, spears = [], gunHp = HARPOON.gunHp, gunFly = null;
    let hits = 0, throwT = 0, nades = [], swings = {hit: 0, early: 0, air: 0}, lastSwing = null;
    let recovery = 0;
    let moveTo = null, wantMove = false, pokeT = POKE.first, pokeAim = 0, campAt = null, campT = 0, runAt = null, runStuck = 0;
    // part 2
    let chopHits = 0, theta = 0, stateT = 0, gunT = 0, rocketT = 0, rocket = null, lines = [], tossT = 0;
    let refillT = 0, medkitLeft = true;
    const chopperFight = () => state === 'takeoff' || state === 'orbit';
    let sawT = 0, saw = null, rotorT = 0, spin = 0, wobble = 0, kick = 0, exhaustT = 0, washT = 0;
    const flight = {tilt: 0, saw: 0, damage: 0, gun: 0, rocket: 0};
    // the bars (draw()). barLag: what the Yachtmaster's bar still shows, draining to what he has left; armourAt: when the
    // chopper last lost a segment (it flashes); barAt: draw()'s own clock, real time
    let barLag = 1, armourAt = -9, barAt = 0;
    const SKIDS = 1.13;   // the flying model's origin is at the centre of the craft
    let chop = {x: pad.x, y: pad.y, h: SKIDS, heading: 0};
    // crates and drops
    let pickups = [], dropN = 0, booms = [], puffs = [], shards = [], trails = [], lastLanding = null;
    let push = 0;
    let view = opts.view === 'firstperson' || opts.view === 'overhead' ? opts.view : VIEW.default, zoomNow = 1, batAnim = 9;
    let batFacing = 0, batResult = 'air', batPose = null, timingResult = null, timingBox = null;
    let lastSantaX = player.x, lastSantaY = player.y, moveX = 0, moveY = 0;
    // from above: the fight, and (task 192) everything after the gauntlet's last merc, the ending included
    const overhead = () => view === 'overhead' && (fighting() || !!(opts.afterGauntlet && opts.afterGauntlet()));
    const SP = () => (opts.sprites && opts.sprites()) || null;   // task 180's sprite system, made after this (index.html): Luke's frag_grenade for the grenades

    function emit(name, n) {
      const detail = {name, n: n == null ? null : n, t: clock};
      events.push(detail);
      try { window.dispatchEvent(new CustomEvent(name, {detail})); } catch (e) { /* no CustomEvent: the callback still fires */ }
      if (opts.onEvent) opts.onEvent(name, detail);
    }
    const part = () => (state === 'idle' || state === 'down' ? 0 : state === 'opener' || state === 'tennis' || state === 'fall' ? 1 : 2);
    const fighting = () => state !== 'idle' && state !== 'down';
    const onStage = () => !g.dormant && !g.offstage && !g.waiting && !Stealth.isDown(g);
    const k1 = () => hits / (TENNIS.hits - 1), k2 = () => chopHits / (CHOPPER.hits - 1);
    const difficulty = () => (opts.difficulty ? opts.difficulty().id : 'naughty');
    // How a missed grenade lands: Nice always rolls, Court always blows on contact, Naughty by his pips.
    function landing() {
      const d = difficulty();
      if (d === 'nice') return 'roll';
      if (d === 'court') return 'contact';
      return TENNIS.hits - hits > TENNIS.hits / 2 ? 'roll' : 'contact';
    }
    function slow(t, p) { if (opts.slowmo) opts.slowmo(t); push = Math.max(push, PUSH.time * (p / .5)); }

    // =====================================================================================================
    // LOOKS. Everything the art pass may want to replace is in these four functions and nowhere else.
    // =====================================================================================================
    const dark = new THREE.MeshStandardMaterial({color: 0x1b2129, roughness: .6});
    const steel = new THREE.MeshStandardMaterial({color: 0xb8c2cc, roughness: .3, metalness: .8});
    // The chopper: nose along +x, with the craft's centre at the group's origin.
    function chopperModel() {
      if (window.PortHeli && PortHeli.create) {
        const h = PortHeli.create(THREE);
        if (h.root && h.craft) h.root.position.y = -h.craft.position.y;   // task 176: the craft's centre at the group's origin
        return {group: h.root, update: h.update};
      }
      const group = new THREE.Group();
      const glass = new THREE.MeshStandardMaterial({color: 0x9fc3e0, roughness: .1, metalness: .4, emissive: 0x16222c});
      const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); group.add(m); return m; };
      add(new THREE.BoxGeometry(3.2, 1, 1.3), dark, 0, 0, 0);
      add(new THREE.BoxGeometry(.9, .6, 1.1), glass, 1.5, .1, 0);
      add(new THREE.BoxGeometry(2.6, .25, .25), dark, -2.6, .2, 0);
      add(new THREE.BoxGeometry(.2, .7, .1), dark, -3.8, .5, 0);
      add(new THREE.BoxGeometry(1.1, .22, .22), steel, .5, -.62, .5); add(new THREE.BoxGeometry(1.1, .22, .22), steel, .5, -.62, -.5);   // rocket pods
      const rotor = add(new THREE.CylinderGeometry(2.6, 2.6, .03, 24), new THREE.MeshBasicMaterial({color: 0x8a96a4, transparent: true, opacity: .35}), 0, .75, 0);
      for (const [z, c] of [[.66, 0x33ff66], [-.66, 0xff3333]]) add(new THREE.SphereGeometry(.08, 8, 6), new THREE.MeshBasicMaterial({color: c}), 0, -.2, z);
      return {group, update(dt, spin, flight) { rotor.rotation.y += dt * 30 * spin; rotor.rotation.z = flight.tilt; }};
    }
    // A supply crate, its base on the deck at the group's origin, CRATES.size square and CRATES.height tall.
    function crateModel() {
      const group = new THREE.Group(), s = CRATES.size, h = CRATES.height;
      const wood = new THREE.MeshStandardMaterial({color: 0x5d6b4a, roughness: .85}), band = new THREE.MeshStandardMaterial({color: 0x2e3626, roughness: .7});
      const body = new THREE.Mesh(new THREE.BoxGeometry(s, h, s), wood); body.position.y = h / 2; body.castShadow = true; group.add(body);
      for (const y of [.18, h - .18]) { const b = new THREE.Mesh(new THREE.BoxGeometry(s + .04, .12, s + .04), band); b.position.y = y; group.add(b); }
      const mark = new THREE.Mesh(new THREE.BoxGeometry(s + .02, .3, .3), new THREE.MeshStandardMaterial({color: 0xd8b04a, roughness: .5, emissive: 0x3a2a08}));
      mark.position.y = h * .55; group.add(mark);
      return group;
    }
    // The harpoon gun in his hands: the muzzle along +x, up +y, the grip (his right fist) at the group's origin and the
    // fore-end (his left) .3 along it. userData.tip: the spear's head at the muzzle while one is loaded;
    // userData.ram: the next spear, standing out of the muzzle as he rams it home (the reload).
    function gunModel() {
      const group = new THREE.Group(), add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); group.add(m); return m; };
      const brass = new THREE.MeshStandardMaterial({color: 0xc9a24a, roughness: .35, metalness: .7, emissive: 0x2a1c04});
      const band = new THREE.MeshStandardMaterial({color: 0xe02a36, roughness: .5, emissive: 0x6a1010});
      // (its own pale steel and walnut, lit a little from within: `steel` and `dark` go near black against his coat from above)
      const pale = new THREE.MeshStandardMaterial({color: 0xd4dde6, roughness: .45, metalness: .25, emissive: 0x39424c});
      const wood = new THREE.MeshStandardMaterial({color: 0x8a5a34, roughness: .7, emissive: 0x2a1808});
      add(new THREE.BoxGeometry(.6, .08, .08), pale, .2, .05, 0);        // the barrel
      add(new THREE.BoxGeometry(.24, .11, .09), wood, -.14, .03, 0);     // the stock, back to his shoulder
      add(new THREE.BoxGeometry(.08, .17, .07), wood, 0, -.07, 0);       // the grip
      add(new THREE.BoxGeometry(.14, .07, .1), wood, .3, -.01, 0);       // the fore-end
      add(new THREE.CylinderGeometry(.06, .06, .05, 10), brass, .14, -.04, 0).rotation.x = Math.PI / 2;   // the line's reel
      for (const z of [.055, -.055]) add(new THREE.BoxGeometry(.34, .025, .02), band, .3, .06, z);       // the power bands
      const tip = add(new THREE.ConeGeometry(.05, .18, 6), pale, .58, .05, 0); tip.rotation.z = -Math.PI / 2;
      const ram = add(new THREE.BoxGeometry(.4, .035, .035), pale, .7, .05, 0); ram.visible = false;
      group.userData = {tip, ram};
      return group;
    }
    // A drop on the deck: 'grenade' or 'health'.
    function pickupModel(kind) {
      const group = new THREE.Group();
      if (kind === 'grenade') {
        const mat = new THREE.MeshStandardMaterial({color: 0x3f6b3a, roughness: .5, emissive: 0x143010});
        for (const [x, z] of [[-.12, 0], [.12, 0], [0, .14]]) { const m = new THREE.Mesh(new THREE.SphereGeometry(.12, 10, 8), mat); m.position.set(x, .14, z); group.add(m); }
      } else {
        const m = new THREE.Mesh(new THREE.BoxGeometry(.4, .28, .3), new THREE.MeshStandardMaterial({color: 0xf4efe4, roughness: .6, emissive: 0x555550}));
        m.position.y = .16; group.add(m);
        const red = new THREE.MeshBasicMaterial({color: 0xd8202e});
        const a = new THREE.Mesh(new THREE.BoxGeometry(.22, .07, .31), red), b = new THREE.Mesh(new THREE.BoxGeometry(.07, .22, .31), red);
        a.position.y = b.position.y = .16; group.add(a, b);
      }
      return group;
    }

    // ---- textures and sprites (additive glows; no new lights: a new light recompiles every shader, see yacht.js)
    function radial(inner, outer, ring) {
      const cv = document.createElement('canvas'); cv.width = cv.height = 64; const c = cv.getContext('2d');
      if (ring) { c.strokeStyle = inner; c.lineWidth = 5; c.beginPath(); c.arc(32, 32, 26, 0, Math.PI * 2); c.stroke(); }
      else { const gr = c.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, inner); gr.addColorStop(1, outer); c.fillStyle = gr; c.fillRect(0, 0, 64, 64); }
      const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
    }
    const glowTex = radial('rgba(255,255,255,1)', 'rgba(255,255,255,0)'), ringTex = radial('#ffffff', null, true);
    const sprite = (tex, color, additive = true) => new THREE.Sprite(new THREE.SpriteMaterial({map: tex, color, transparent: true, depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, opacity: 0}));

    // ---- the chopper and what hangs off it
    const model = chopperModel();
    const chopper = new THREE.Group(); chopper.visible = false; root.add(chopper); chopper.add(model.group);
    chopper.rotation.order = 'YZX';   // yaw around the deck, pitch around the skids, bank around the fuselage
    // An additive beam and a deck wash keep the same shader light count through take-off and the fight.
    const BEAM_ANGLE = .45, BEAM_COLOR = 0xdce8ff;
    const beamGeo = new THREE.ConeGeometry(Math.tan(BEAM_ANGLE), 1, 28, 1, true);
    beamGeo.translate(0, -.5, 0);   // apex at the origin, widening along -Y
    {   // bright at the lamp, fading out toward the deck (additive: darker = fainter)
      const pos = beamGeo.attributes.position, col = new Float32Array(pos.count * 3);
      for (let i = 0; i < pos.count; i++) { const f = .42 * Math.pow(1 + pos.getY(i), 1.4) + .05; col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = f; }
      beamGeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    }
    const beamMat = new THREE.MeshBasicMaterial({color: BEAM_COLOR, vertexColors: true, transparent: true, opacity: 0, depthWrite: false,
      blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false});
    const beam = new THREE.Mesh(beamGeo, beamMat); beam.visible = false; beam.renderOrder = 3; root.add(beam);
    const SL_DIR = new THREE.Vector3(), SL_DOWN = new THREE.Vector3(0, -1, 0);
    function aimSearchlight(intensity) {
      beam.visible = intensity > .05;
      if (!beam.visible) { floorOut('boss-searchlight'); return; }
      beamMat.opacity = intensity * .75;
      beam.position.set(1.27, -.63, .22).applyQuaternion(chopper.quaternion).add(chopper.position);
      SL_DIR.set(.14 * Math.cos(chop.heading), -1, .14 * Math.sin(chop.heading)).normalize();
      const length = Math.max(.25, (beam.position.y - .05) / -SL_DIR.y);
      beam.scale.setScalar(length); beam.quaternion.setFromUnitVectors(SL_DOWN, SL_DIR);
      floorLight('boss-searchlight', beam.position.x + SL_DIR.x * length, beam.position.z + SL_DIR.z * length,
        BEAM_COLOR, Math.tan(BEAM_ANGLE) * length, .53 * intensity);
    }
    const podGlow = sprite(glowTex, 0xff5a20); root.add(podGlow);
    const tracerGeo = new THREE.BufferGeometry(), tracerCount = 5;
    const tracerPos = new Float32Array(2 * tracerCount * 6), tracerColor = new Float32Array(tracerPos.length);
    for (let i = 0; i < tracerColor.length; i += 6) tracerColor.set([.48, .17, .025, 1, .72, .25], i);
    tracerGeo.setAttribute('position', new THREE.BufferAttribute(tracerPos, 3).setUsage(THREE.DynamicDrawUsage));
    tracerGeo.setAttribute('color', new THREE.BufferAttribute(tracerColor, 3));
    const tracers = new THREE.LineSegments(tracerGeo, new THREE.LineBasicMaterial({vertexColors: true, transparent: true, opacity: .9,
      blending: THREE.AdditiveBlending, depthWrite: false}));
    tracers.frustumCulled = false; tracers.visible = false; tracers.renderOrder = 4; root.add(tracers);
    const muzzleAt = new THREE.Vector3();
    const stripes = ['boss-guns', 'boss-guns-cross'].map(id => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(CHOPPER.guns.length, CHOPPER.guns.half * 2),
        new THREE.MeshBasicMaterial({color: 0xff2a2a, transparent: true, opacity: 0, depthWrite: false}));
      m.rotation.order = 'YXZ'; m.rotation.x = -Math.PI / 2; m.position.y = .05; m.visible = false; root.add(m); return {m, id};
    });
    const rocketMesh = new THREE.Group(); rocketMesh.visible = false; root.add(rocketMesh);
    // HITFX's shock rings: [0] in the air round the chopper, [1] flat on the deck under it
    const shockGeo = new THREE.RingGeometry(.84, 1, 48); shockGeo.rotateX(-Math.PI / 2);
    const shocks = [0xfff2c4, 0xffa040].map(c => {
      const m = new THREE.Mesh(shockGeo, new THREE.MeshBasicMaterial({color: c, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false}));
      m.visible = false; m.renderOrder = 5; m.frustumCulled = false; root.add(m); return {m, t: 9};
    });
    function shockAt(x, h, y) { shocks.forEach((s, i) => { s.t = -i * .05; s.m.position.set(x, i ? .06 : h, y); s.m.visible = false; }); }
    // the chopper's own materials, warmed to white by k (0..1); each one's own emissive is kept to come back to
    const flashColor = new THREE.Color(HITFX.color);
    function flashChopper(k) {
      if (!flashMats) {
        flashMats = [];
        model.group.traverse(o => { for (const m of [].concat(o.material || [])) if (m && m.emissive && !flashMats.some(f => f.m === m)) flashMats.push({m, e: m.emissive.clone(), i: m.emissiveIntensity ?? 1}); });
      }
      for (const f of flashMats) { f.m.emissive.copy(f.e).lerp(flashColor, k); f.m.emissiveIntensity = f.i + (1.4 - f.i) * k; }
    }
    { const body = new THREE.Mesh(new THREE.CylinderGeometry(.07, .07, .7, 8), steel); body.rotation.z = Math.PI / 2; rocketMesh.add(body);
      const nose = new THREE.Mesh(new THREE.ConeGeometry(.07, .2, 8), new THREE.MeshBasicMaterial({color: 0xd8202e})); nose.rotation.z = -Math.PI / 2; nose.position.x = .45; rocketMesh.add(nose);
      const flame = sprite(glowTex, 0xffa040); flame.material.opacity = .9; flame.scale.setScalar(.7); flame.position.x = -.5; rocketMesh.add(flame); }

    // ---- on the deck, to read from above: the chopper's shadow, the charging rocket's ring, where it will land, the aim line
    const flat = (geo, color, opacity = 0) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide}));
      m.rotation.x = -Math.PI / 2; m.position.y = .06; m.visible = false; m.renderOrder = 2; root.add(m); return m; };
    const shadow = flat(new THREE.CircleGeometry(1.7, 28), 0x000000, .3);
    const washGeo = new THREE.PlaneGeometry(2, 2);
    const downwash = [0, .5].map(offset => {
      const m = flat(washGeo, 0xacc7d7); m.material.map = ringTex; m.material.blending = THREE.AdditiveBlending;
      return {m, offset};
    });

    // Solid edge marks show the exact width. Repeating chevrons show which end the blades approach from.
    const sawTex = (() => {
      const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 128;
      const c = cv.getContext('2d');
      c.fillStyle = 'rgba(61,29,7,.66)'; c.fillRect(0, 0, 1024, 128);
      c.fillStyle = '#ffc35d'; c.fillRect(0, 0, 1024, 7); c.fillRect(0, 121, 1024, 7);
      c.fillStyle = '#fff4c3';
      for (let x = 20; x < 985; x += 123) {
        c.beginPath(); c.moveTo(x, 28); c.lineTo(x + 16, 28); c.lineTo(x + 49, 64);
        c.lineTo(x + 16, 100); c.lineTo(x, 100); c.lineTo(x + 33, 64); c.closePath(); c.fill();
      }
      const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
    })();
    const sawLane = flat(new THREE.PlaneGeometry(1, 2), 0xffffff);
    sawLane.material.map = sawTex; sawLane.rotation.order = 'YXZ'; sawLane.renderOrder = 3;
    const sawCut = flat(new THREE.PlaneGeometry(1, 2), 0xffda78, .92);
    sawCut.material.blending = THREE.AdditiveBlending; sawCut.renderOrder = 4;
    const podRing = flat(new THREE.RingGeometry(1.75, 2.15, 36), 0xff7a20), podFill = flat(new THREE.CircleGeometry(1.75, 28), 0xff7a20);
    const reticle = flat(new THREE.RingGeometry(CHOPPER.rocket.blast - .22, CHOPPER.rocket.blast, 40), 0xff2a2a), reticleIn = flat(new THREE.RingGeometry(.86, 1, 40), 0xff2a2a);
    const lobRingGeo = new THREE.RingGeometry(.84, 1, 36), lobSpotGeo = new THREE.RingGeometry(.5, .62, 28);
    const aimLine = new THREE.Mesh(new THREE.PlaneGeometry(3.2, .07), new THREE.MeshBasicMaterial({color: 0xffe08a, transparent: true, opacity: .4, depthWrite: false, side: THREE.DoubleSide}));
    aimLine.rotation.order = 'YXZ'; aimLine.rotation.x = -Math.PI / 2; aimLine.visible = false; root.add(aimLine);
    // The swinging bat and slash move to world space so they survive the sprite/mesh swap.
    const santaGun = new THREE.Group();
    santaGun.name = 'boss-santa-bat';
    { const stick = new THREE.Mesh(new THREE.BoxGeometry(.11, .11, 1.15), new THREE.MeshStandardMaterial({color: 0xe8e2d4, roughness: .4, emissive: 0x402020})); stick.position.z = .55; santaGun.add(stick);
      for (const z of [.2, .5, .8, 1.05]) { const b = new THREE.Mesh(new THREE.BoxGeometry(.12, .12, .12), new THREE.MeshStandardMaterial({color: 0xc8202e, roughness: .4, emissive: 0x400808})); b.position.z = z; santaGun.add(b); }
      santaGun.visible = false; (opts.santa || root).add(santaGun); }
    const batArcGeo = new THREE.BufferGeometry(), batArcPoints = [], batArcColors = [], batArcFaces = [];
    for (let i = 0; i <= 24; i++) {
      const k = i / 24, a = (k - 1) * 1.6, width = Math.sin(k * Math.PI * .85) * .43;
      // Narrow bright edge, translucent-looking colored body and a tapered trailing point.
      for (const [r, light] of [[1.64 - width, .12], [1.6, 1], [1.64, .55]]) {
        batArcPoints.push(Math.sin(a) * r, (k - .65) * .32, Math.cos(a) * r);
        batArcColors.push(light, light, light);
      }
      if (i < 24) for (let j = 0; j < 2; j++) {
        const v = i * 3 + j;
        batArcFaces.push(v, v + 3, v + 1, v + 1, v + 3, v + 4);
      }
    }
    batArcGeo.setAttribute('position', new THREE.Float32BufferAttribute(batArcPoints, 3));
    batArcGeo.setAttribute('color', new THREE.Float32BufferAttribute(batArcColors, 3));
    batArcGeo.setIndex(batArcFaces);
    const batArc = new THREE.Mesh(batArcGeo, new THREE.MeshBasicMaterial({vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false}));
    batArc.name = 'boss-bat-arc'; batArc.visible = false; batArc.renderOrder = 5; root.add(batArc);
    function drawBat(over, dt, paused) {
      const before = batAnim / BAT.time;
      if (!paused) batAnim += dt;
      const k = batAnim / BAT.time, active = fighting() && part() === 1 && k < 1;
      // Time the very short freeze to the extension of the bat. The return is judged on press.
      if (active && before < BAT.contact && k >= BAT.contact && (batResult === 'perfect' || batResult === 'good')) {
        window.Port3D?.play?.impact?.(batResult === 'perfect' ? 'grab' : 'jab', {x: player.x, y: player.y});
      }
      const draw = over && active && !player.roll;
      santaGun.visible = over && fighting() && !player.roll;
      batArc.visible = draw && k > .28 && k < .9;
      batPose = null;
      if (!draw) {
        const idleParent = opts.santa || root;
        if (santaGun.parent !== idleParent) idleParent.add(santaGun);
        santaGun.position.set(.3, 1.05, .1);
        santaGun.rotation.set(-.08, 0, 0);
        return;
      }
      if (santaGun.parent !== root) root.add(santaGun);
      const turn = k < .22 ? lerp(0, -1.45, smooth(0, .22, k))
        : k < .63 ? lerp(-1.45, 1.79, smooth(.22, .63, k)) : lerp(1.79, 0, smooth(.63, 1, k));
      const yaw = Math.PI / 2 - batFacing + turn;
      const weight = smooth(0, .14, k) * (1 - smooth(.69, 1, k));
      santaGun.position.set(player.x + Math.sin(yaw) * .43, 1.12 + weight * (.13 - turn * .1) + (player.jumpY || 0), player.y + Math.cos(yaw) * .43);
      santaGun.rotation.set(-.24 + turn * .19, yaw, 0, 'YXZ');
      santaGun.updateMatrixWorld(true);
      batPose = {turn, weight, facing: batFacing, prop: santaGun};
      if (batArc.visible) {
        batArc.position.set(player.x, santaGun.position.y, player.y);
        batArc.rotation.y = yaw;
        batArc.material.color.set(batResult === 'perfect' ? '#fff0ad' : batResult === 'good' ? TIMING.cyan : TIMING.red);
        batArc.material.opacity = smooth(.28, .43, k) * (1 - smooth(.59, .9, k)) * (batResult === 'air' || batResult === 'early' ? .37 : 1);
      }
    }

    // task 192: the mouse throw's reticle: how far he can throw (a ring round Santa), where it will land (a ring and a dot)
    const rangeRing = flat(new THREE.RingGeometry(GRENADE.range - .08, GRENADE.range + .08, 96), LOOK.santa, .4);
    const aimRing = flat(new THREE.RingGeometry(.5, .66, 32), LOOK.santa, .95), aimDot = flat(new THREE.CircleGeometry(.16, 14), LOOK.santa, .95);
    aimRing.renderOrder = aimDot.renderOrder = 4;
    let aimNow = null;

    // ---- Luke's Yachtmaster sheets are task 198's: sprites3d.js's `yachtmaster` kind and bossFrame read this file's
    // state and timers. Task 192 adds two things for it to read: the 'fall' state (down on the deck as part 1 ends)
    // and timers.taunt (he points, after a twirl of the harpoon while he has it, when he's just hurt Santa).
    const TAUNT = {twirl: .4, point: .9};
    let tauntT = 0, lastHp = null;
    function tauntTick(dt) {
      tauntT = Math.max(0, tauntT - dt);
      const hp = opts.health ? opts.health() : null;
      if (hp != null && lastHp != null && hp < lastHp && hp > 0 && part() === 1 && state !== 'fall' && onStage()) tauntT = TAUNT.point + (state === 'opener' ? TAUNT.twirl : 0);
      lastHp = hp;
    }

    // ---- his gun, his grenade in hand, harpoons
    // ACT: how long a beat holds on the rigged mesh (act(), below). fire / threw: the harpoon's kick, the throw's
    // follow-through; go: once he is off to a new spot the follow-through gives way to his legs after this long; moving:
    // tiles a second that count as walking; flinch: how much of the stagger's clip a mere flinch plays; draw: the spare
    // gun coming out of his coat.
    // HANDS: the gun on the rig's bones. size: the model, times what it was; muzzle: its length from the grip; palm: the
    // fist's middle, past the wrist along the forearm; reload: the line it lies on while he reloads, in his own frame
    // (+x his left, +y up, +z his front: clips.py RELOAD's, which puts his left hand on it); turn: how fast it swings onto
    // a new line, a second; join: seconds for a spear to come off the muzzle as drawn onto its own flight line.
    // BEAM: the aim line, muzzle to Santa's chest. core / halo: radius [tracking, about to fire]; faint: how bright it is
    // while he only tracks him (the opener); dot: the glow on Santa, [size, size at the shot].
    const ACT = {fire: .32, threw: .38, go: .2, moving: .5, flinch: .4, draw: .12};
    const HANDS = {size: 1.2, muzzle: .66, palm: .06, reload: [.84, .42, .34], turn: 14, join: .25};
    const BEAM = {color: 0xff1638, hot: 0xff5a48, core: [.02, .036], halo: [.06, .13], faint: .2, dot: [.34, .8]};
    const gun = gunModel(); gun.visible = false; root.add(gun);
    const spare = gunModel(); spare.visible = false; root.add(spare);   // the spare he snaps a shot off with between lobs (poke)
    const aimGeo = new THREE.CylinderGeometry(1, 1, 1, 6, 1, true); aimGeo.rotateZ(-Math.PI / 2); aimGeo.translate(.5, 0, 0);   // from the origin, along +x
    const beamMesh = (color, order) => { const m = new THREE.Mesh(aimGeo, new THREE.MeshBasicMaterial({color, transparent: true, opacity: 0, depthWrite: false,
      blending: THREE.AdditiveBlending, fog: false})); m.visible = false; m.frustumCulled = false; m.renderOrder = order; root.add(m); return m; };
    const aimHalo = beamMesh(BEAM.color, 4), aimCore = beamMesh(BEAM.hot, 5);
    // what he is doing, for the rig (act()), and where the gun in his hands is
    const action = {state: '', k: null, t: 0};
    let fireT = 0, threwT = 0, pokeShot = false, aimK = 0, aimTrack = false, gait = 'walk', moveT = 9, lastAt = null;
    let stagFor = 0, flinchFor = 0, lastStag = 0, lastFlinch = 0, rigged = false, sheetAt = -9, drawT = 0, fuseT = 0;
    const muzzle = new THREE.Vector3(), gunDir = new THREE.Vector3(1, 0, 0), XAXIS = new THREE.Vector3(1, 0, 0);
    const hv = [0, 1, 2, 3, 4, 5, 6].map(() => new THREE.Vector3()), hq = new THREE.Quaternion(), hm = new THREE.Matrix4();
    let gunMode = '', gunSince = -9;
    // task 192: twice the size, and whose it is by colour: his red, Santa's green; gold-white in the bat's window
    const nadeGeo = new THREE.SphereGeometry(.13 * LOOK.size, 12, 9);
    const hisMat = new THREE.MeshStandardMaterial({color: 0x5a1c16, roughness: .5, emissive: LOOK.his, emissiveIntensity: .6});
    const santaMat = new THREE.MeshStandardMaterial({color: 0x1f6a48, roughness: .5, emissive: LOOK.santa, emissiveIntensity: .6});
    const hotMat = new THREE.MeshStandardMaterial({color: 0xfff0c0, roughness: .5, emissive: 0xffd24a, emissiveIntensity: 1.2});
    const inHand = new THREE.Mesh(nadeGeo, hisMat); inHand.visible = false; root.add(inHand);
    const inHandGlow = sprite(glowTex, LOOK.his); inHandGlow.scale.setScalar(LOOK.glow * .8); inHandGlow.material.opacity = .9; inHand.add(inHandGlow);
    const inHandHot = sprite(glowTex, 0xfff2c0); inHandHot.position.y = .17; inHandHot.scale.setScalar(.4); inHand.add(inHandHot);   // the fuse, burning
    const blobGeo = new THREE.CircleGeometry(1, 20), markGeo = new THREE.RingGeometry(.5, .66, 32), dotGeo = new THREE.CircleGeometry(.16, 14), perfectGeo = new THREE.RingGeometry(1, 1.42, 44);
    const shaftGeo = new THREE.CylinderGeometry(.025, .025, .9, 6); shaftGeo.rotateZ(Math.PI / 2);
    const tipGeo = new THREE.ConeGeometry(.07, .22, 6); tipGeo.rotateZ(-Math.PI / 2); tipGeo.translate(.55, 0, 0);
    const ropeMat = new THREE.LineBasicMaterial({color: 0xd8c9a0, transparent: true, opacity: .7});
    function spearMesh() {
      const m = new THREE.Group(); m.add(new THREE.Mesh(shaftGeo, steel), new THREE.Mesh(tipGeo, steel));
      const rope = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), ropeMat);
      rope.frustumCulled = false; root.add(m, rope); return {m, rope};
    }
    const glint = sprite(glowTex, 0xff4030); glint.scale.set(.6, .6, 1); root.add(glint);   // the tell before each harpoon
    const beamDot = sprite(glowTex, BEAM.color); beamDot.visible = false; beamDot.renderOrder = 5; root.add(beamDot);   // where the beam ends: on Santa
    const shardGeo = new THREE.BufferGeometry(); const shardArr = new Float32Array(80 * 3);
    shardGeo.setAttribute('position', new THREE.BufferAttribute(shardArr, 3));
    const shardPts = new THREE.Points(shardGeo, new THREE.PointsMaterial({color: 0xc8b890, size: .12, transparent: true, opacity: .95}));
    shardPts.frustumCulled = false; root.add(shardPts);
    function scatter(x, y, h, n = 14, sp = 3) {
      for (let i = 0; i < n; i++) shards.push({x, y, h, vx: (Math.random() - .5) * sp * 2, vy: (Math.random() - .5) * sp * 2, vh: 1 + Math.random() * sp, t: .7});
    }

    // =====================================================================================================
    // CRATES and drops
    // =====================================================================================================
    const crates = CRATES.at.map(([tx, ty]) => {
      const x = tx + .5, y = ty + .5, m = crateModel(); m.position.set(x, 0, y); root.add(m);
      return {x, y, model: m, up: true, t: 0, col: world3d.addPropCollider(x, y, CRATES.size, CRATES.size, CRATES.height)};
    });
    function standCrate(c, up) { c.up = up; c.model.visible = up; c.col.open = !up; c.col.blockWalk = up; }
    function drop(kind, x, y, n, crate) {
      const m = pickupModel(kind); m.position.set(x, .9, y); root.add(m);
      const glow = sprite(glowTex, kind === 'grenade' ? 0x8aff70 : 0xfff0c8); glow.scale.setScalar(1.1); glow.position.y = .25; m.add(glow);
      const p = {kind, x, y, n, m, glow, vh: 2.5, t: 0, crate, item: null};
      const sp = SP();   // task 192: Luke's frag_grenade / medkit over the little model, when the sprites are on
      if (sp && sp.addItem) p.item = sp.addItem(kind === 'grenade' ? 'frag_grenade' : 'medkit_small', x, y, {follow: m, scale: kind === 'grenade' ? .7 : .6, bob: 0, visible: () => !!m.parent});
      pickups.push(p);
    }
    function unpick(p) { root.remove(p.m); if (p.item) { const sp = SP(); if (sp) sp.removeItem(p.item); p.item = null; } }
    // src: 'rocket' | 'saw' | 'back' (a returned grenade) | 'thrown' (Santa's) | 'enemy' (his, landed)
    function breakCrate(c, src) {
      if (!c.up) return;
      standCrate(c, false); c.t = CRATES.respawn[part() === 2 ? 1 : 0];
      scatter(c.x, c.y, .8, 22, 3.5); fx('burst', {x: c.x, y: .8, z: c.y}, {colors: ['white', 'gold'], size: 1.2});
      play('cratebreak');
      if (part() === 2) {
        drop('grenade', c.x - .3, c.y, CRATES.grenades, c);
        if (src === 'rocket' && medkitLeft) {
          medkitLeft = false;
          drop('health', c.x + .3, c.y, CRATES.p2Heal, c);
        }
        return;
      }
      const kind = CRATES.drops[dropN++ % CRATES.drops.length];
      if (kind === 'shell' && opts.dropShell) opts.dropShell(dropN % 2 ? 'tinsel' : 'buck', c.x, c.y);
      else drop(kind === 'shell' ? 'grenade' : kind, c.x, c.y, kind === 'health' ? CRATES.heal : CRATES.p1Grenades, c);
    }
    function updateCrates(dt) {
      for (const c of crates) {
        if (c.up || (c.t -= dt) > 0) continue;
        if (dist(player.x, player.y, c.x, c.y) < CRATES.clear || pickups.some(p => p.crate === c)) continue;   // not on top of Santa or its own drop
        if (onStage() && dist(g.x, g.y, c.x, c.y) < 1.2) continue;
        standCrate(c, true); fx('burst', {x: c.x, y: .8, z: c.y}, {colors: ['white'], size: .7});
      }
      for (const p of pickups) {
        p.t += dt; p.vh -= 12 * dt;
        let h = p.m.position.y + p.vh * dt;
        if (h <= 0) { h = 0; p.vh = Math.abs(p.vh) > 1 ? -p.vh * .35 : 0; }
        p.m.position.y = h; p.m.rotation.y += dt * 2;
        const drawn = !!(p.item && p.item.b.mesh.visible);
        p.m.traverse(o => { if (o.isMesh) o.visible = !drawn; });
        const left = (part() === 2 ? CRATES.p2Life : CRATES.life) - p.t;
        p.glow.material.opacity = left < 3 ? (Math.sin(p.t * 16) > 0 ? .7 : .1) : .5 + Math.sin(p.t * 4) * .2;
        if (left <= 0) p.gone = true;
        else if (p.t > .35 && dist(player.x, player.y, p.x, p.y) < .85) take(p);
      }
      for (const p of pickups) if (p.gone) unpick(p);
      pickups = pickups.filter(p => !p.gone);
    }
    function take(p) {
      if (p.kind === 'grenade') {
        if ((combat.ammo.grenade || 0) >= GRENADE.max) return;
        combat.ammo.grenade = Math.min(GRENADE.max, (combat.ammo.grenade || 0) + p.n);
        pop('+' + p.n + ' GRENADES', '#b8ff9a', 1.1);
      } else {
        if (opts.health && opts.health() >= 100) return;
        if (opts.heal) opts.heal(p.n);
        pop('+' + p.n + ' HEALTH', '#fff3d6', 1.1); play('heal');
      }
      p.gone = true; play('intel');
    }
    function clearPickups() { for (const p of pickups) unpick(p); pickups = []; }

    // =====================================================================================================
    // EXPLOSIONS
    // =====================================================================================================
    function fireball(x, y, h, size, color = 0xffa040) {
      const s = sprite(glowTex, color); s.position.set(x, h, y); s.material.opacity = 1; root.add(s);
      booms.push({s, t: 0, size});
    }
    function smoke(x, y, h, size = 1, vx = 0, vz = 0) {
      if (puffs.length > 40) return;
      const s = sprite(glowTex, 0x15181c, false); s.position.set(x, h, y); s.material.opacity = .7; root.add(s);
      puffs.push({s, t: 0, size, vx: vx + (Math.random() - .5) * .6, vz: vz + (Math.random() - .5) * .6});
    }
    // task 192: a grenade's trail, in its owner's colour (a pool: one sprite a puff)
    const trailPool = [];
    function trail(x, h, y, color) {
      if (trails.length > 160) return;
      const s = trailPool.pop() || sprite(glowTex, color);
      s.material.color.setHex(color); s.position.set(x, h, y); s.visible = true;
      if (!s.parent) root.add(s);
      trails.push({s, t: 0});
    }
    // Sparks: small hot glows that fly, fall and die (the harpoon's muzzle, the fuse of the grenade in his hand). A pool.
    const sparkPool = []; let sparks = [];
    function spark(x, h, y, vx, vh, vy, life, size, color) {
      if (sparks.length > 80) return;
      const s = sparkPool.pop() || sprite(glowTex, color);
      s.material.color.setHex(color); s.position.set(x, h, y); s.scale.setScalar(size); s.material.opacity = 1; s.visible = true;
      if (!s.parent) root.add(s);
      sparks.push({s, vx, vh, vy, t: 0, life, size});
    }
    function clearSparks() { for (const p of sparks) { p.s.visible = false; sparkPool.push(p.s); } sparks = []; }
    function updateFx(dt) {
      for (const p of sparks) { p.t += dt; const k = p.t / p.life; p.vh -= 7 * dt;
        p.s.position.set(p.s.position.x + p.vx * dt, Math.max(.03, p.s.position.y + p.vh * dt), p.s.position.z + p.vy * dt);
        p.s.material.opacity = Math.max(0, 1 - k * k); p.s.scale.setScalar(p.size * (1 - .6 * k));
        if (k >= 1) { p.s.visible = false; sparkPool.push(p.s); } }
      sparks = sparks.filter(p => p.t < p.life);
      for (const t of trails) { t.t += dt; const k = t.t / LOOK.trail[0]; t.s.material.opacity = Math.max(0, .85 * (1 - k)); t.s.scale.setScalar(LOOK.trail[2] * (1 - k * .65));
        if (k >= 1) { t.s.visible = false; trailPool.push(t.s); } }
      trails = trails.filter(t => t.t < LOOK.trail[0]);
      for (const b of booms) { b.t += dt; const k = b.t / .45; b.s.scale.setScalar(b.size * (.5 + k * 1.6)); b.s.material.opacity = Math.max(0, 1 - k); if (k >= 1) root.remove(b.s); }
      booms = booms.filter(b => b.t < .45);
      shocks.forEach((s, i) => {
        if (s.t > HITFX.ring) { s.m.visible = false; return; }
        s.t += dt; const k = s.t / HITFX.ring; s.m.visible = k > 0 && k < 1;
        if (!s.m.visible) return;
        const e = 1 - (1 - k) * (1 - k) * (1 - k);
        s.m.scale.setScalar(HITFX.ringSize[i] * (.12 + .88 * e)); s.m.material.opacity = (i ? .75 : 1) * (1 - k);
      });
      if (chopFlash > 0) { chopFlash = Math.max(0, chopFlash - dt); const k = chopFlash / HITFX.flash; flashChopper(k > .55 ? 1 : k / .55); }
      if (hitLabel && (hitLabel.t -= dt) <= 0) hitLabel = null;
      for (const p of puffs) { p.t += dt; const k = p.t / 1.6; p.s.position.x += p.vx * dt; p.s.position.z += p.vz * dt; p.s.position.y += dt * .9;
        p.s.scale.setScalar(p.size * (.6 + k * 1.8)); p.s.material.opacity = Math.max(0, .7 * (1 - k));
        if (k >= 1) { root.remove(p.s); p.s.material.dispose(); } }
      puffs = puffs.filter(p => p.t < 1.6);
      for (const s of shards) { s.t -= dt; s.vh -= 9 * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.h = Math.max(.02, s.h + s.vh * dt); }
      shards = shards.filter(s => s.t > 0).slice(-80);
      for (let i = 0; i < 80; i++) { const s = shards[i]; shardArr[i * 3] = s ? s.x : 0; shardArr[i * 3 + 1] = s ? s.h : -50; shardArr[i * 3 + 2] = s ? s.y : 0; }
      shardGeo.attributes.position.needsUpdate = true;
    }
    // A blast on the deck. Hurts Santa inside it, breaks crates beside it, counts on the Yachtmaster if it's a return.
    function explode(x, y, h, src, perfect, offBalance = false) {
      const R = src === 'rocket' ? CHOPPER.rocket : src === 'thrown' ? GRENADE : TENNIS;
      const blast = R.blast * (offBalance ? BAT.blast : 1);
      play('boom'); fireball(x, Math.max(.5, h), y, blast * 1.5); scatter(x, y, Math.max(.1, h), 10, 3); smoke(x, y, .6, 1.4);
      if (window.PortOverlays) PortOverlays.boom(x, y, h, blast);   // task 201: Luke's fireball over it
      const broke = [];
      if (h < 3.2) {
        if (dist(player.x, player.y, x, y) < blast) {
          hurtSanta(offBalance ? R.damage * BAT.damage : R.damage, src === 'rocket' ? 'boss_chopper' : 'boss_grenade');
          if (offBalance && !player.dodging) {
            const a = dist(player.x, player.y, x, y) > .05 ? Math.atan2(player.y - y, player.x - x) : player.angle + Math.PI;
            const dx = Math.cos(a) * BAT.knockback / 6, dy = Math.sin(a) * BAT.knockback / 6;
            for (let i = 0; i < 6; i++) {
              if (!world3d.canOccupy(player.x + dx, player.y + dy)) break;
              player.x += dx; player.y += dy;
            }
            window.Port3D?.play?.impact?.('jab', player);
          }
        } else if (src === 'enemy' && player.dodging && dist(player.x, player.y, x, y) < blast + 2.2) {
          window.Port3D?.play?.quip?.('bossDodge');
        }
        if (src === 'thrown') lastLanding = {x, y, t: clock};
        for (const c of crates) if (c.up && dist(c.x, c.y, x, y) < CRATES.near) { breakCrate(c, src); broke.push(c); }
        if (onStage() && dist(g.x, g.y, x, y) < TENNIS.splash) {
          if (src === 'back' && state === 'tennis') tennisHit(perfect);
          else { g.flinch = Math.max(g.flinch || 0, .3); g.hitFlash = .12; }
        }
      }
      return broke;
    }

    // =====================================================================================================
    // PART 1: the harpoon gun, then grenade tennis
    // =====================================================================================================
    function startPart1() {
      state = 'opener'; g.invuln = true; g.attack = HOLD;
      clip = HARPOON.clip; shotT = HARPOON.first; reloadT = 0; gunHp = HARPOON.gunHp; hits = 0; barLag = 1;
      emit('boss:part1_start');
    }
    // A boss fight: he always knows where Santa is, and turns to him while he has a clear line.
    function inSight() {
      Stealth.lastKnown = {x: player.x, y: player.y};
      if (!world.lineOfSight(g.x, g.y, player.x, player.y)) return false;
      g.angle += wrap(Math.atan2(player.y - g.y, player.x - g.x) - g.angle) * .2;
      return true;
    }
    const hand = () => ({x: g.x + Math.cos(g.angle) * .45, y: 1.2, z: g.y + Math.sin(g.angle) * .45});
    function fireSpear(damage) {
      const a = Math.atan2(player.y - g.y, player.x - g.x) + (Math.random() - .5) * .06;
      const {m, rope} = spearMesh(), x = g.x + Math.cos(a) * .5, y = g.y + Math.sin(a) * .5;
      // off: from the muzzle as drawn (the rigged mesh's hands) to where the spear really starts; it closes over HANDS.join
      spears.push({x, y, a, life: HARPOON.range / HARPOON.speed, m, rope, damage, age: 0, off: rigged ? [muzzle.x - x, muzzle.y - 1.2, muzzle.z - y] : null});
      play('thunk');
      fireT = ACT.fire; pokeShot = state === 'tennis'; if (action.state === 'harpoon_fire') action.t = 0;   // the kick (act())
      muzzleFlash();
    }
    // A crisp flash at the muzzle, sparks thrown down the line of the shot, a puff of smoke hanging where it was.
    function muzzleFlash() {
      const m = muzzle, d = gunDir, at = {x: m.x, y: m.y, z: m.z}, j = () => (Math.random() - .5) * 2.6;
      fx('glow', at, {color: 'ember', size: .5, life: .16});   // (not fx 'burst': its shards lie about the deck for a second after)
      fireball(m.x, m.z, m.y, .6, 0xffe2a8);
      floorFlash(m.x + d.x * .3, m.z + d.z * .3, 0xffc27a, 1.9, .18, .85);   // the shot lights the deck under the muzzle
      for (let i = 0; i < 16; i++) { const sp = 3 + Math.random() * 7.5;
        spark(m.x, m.y, m.z, d.x * sp + j(), d.y * sp + .8 + Math.random() * 1.8, d.z * sp + j(), .14 + Math.random() * .26, i % 3 ? .2 : .3, i % 2 ? 0xffe9a8 : 0xff8a30); }
      smoke(m.x + d.x * .12, m.z + d.z * .12, m.y, .42); smoke(m.x, m.z, m.y + .08, .3);
    }
    function updateSpears(dt) {
      for (const s of spears) {
        const step = HARPOON.speed * dt, free = world3d.sightDistance(s.x, s.y, s.a, step + .05, 1.2);
        s.x += Math.cos(s.a) * Math.min(step, free); s.y += Math.sin(s.a) * Math.min(step, free);
        s.life -= dt;
        if (free < step || s.life <= 0) s.dead = true;
        else if (dist(player.x, player.y, s.x, s.y) < HARPOON.radius) { s.dead = true; hurtSanta(s.damage || HARPOON.damage, 'boss_harpoon'); }
        s.age += dt;
        const w = s.off ? Math.max(0, 1 - s.age / HANDS.join) : 0, o = s.off || [0, 0, 0];
        s.m.position.set(s.x + o[0] * w, 1.2 + o[1] * w, s.y + o[2] * w); s.m.rotation.y = -s.a;
        if (!s.dead) floorLight(s, s.m.position.x, s.m.position.z, FLOOR.spear.color, FLOOR.spear.radius, FLOOR.spear.intensity);   // its glint along the deck
        const held = rigged && ((gun.visible && !gunFly) || spare.visible);   // the line runs back to the gun in his hands
        const p = s.rope.geometry.attributes.position; p.array.set([held ? muzzle.x : g.x, held ? muzzle.y : 1.25, held ? muzzle.z : g.y, s.m.position.x, s.m.position.y, s.m.position.z]); p.needsUpdate = true;
        if (s.dead) { root.remove(s.m); root.remove(s.rope); floorOut(s); floorFlash(s.x, s.y, 0xffb07a, 1, .14, .55); }   // the spear strikes: a spark of light where it stops
      }
      spears = spears.filter(s => !s.dead);
    }
    function clearSpears() { for (const s of spears) { root.remove(s.m); root.remove(s.rope); } spears = []; glint.material.opacity = 0; aimK = 0; aimTrack = false; }
    // the opener: aim (the beam flares, a red glint at the muzzle), shoot, six times, reload, again, until the gun's shot away.
    // The gun itself, the beam and the glint are act()'s: this only says how far into the tell he is (aimK, 0..1) and
    // whether he has Santa in his sights at all (aimTrack).
    function updateGun(dt) {
      Object.assign(gunTarget, hand());
      aimK = 0; aimTrack = false;
      if (!onStage()) return;
      if (reloadT > 0) {
        if ((reloadT -= dt) <= 0) { clip = HARPOON.clip; shotT = .6; }
        return;
      }
      if (g.stagger > 0 || !inSight() || dist(player.x, player.y, g.x, g.y) > HARPOON.range) return;
      if (!said.has('harpoon')) { said.add('harpoon'); shotT = Math.max(shotT, 1); }   // (a beat before his first spear, the first time he has Santa in his sights)
      shotT -= dt; aimTrack = true;
      const aimFor = HARPOON.every * .4;
      if (shotT > aimFor) return;
      aimK = 1 - Math.max(0, shotT) / aimFor;
      if (shotT > 0) return;
      aimK = 0; fireSpear(); clip--; shotT = HARPOON.every;
      if (clip <= 0) reloadT = HARPOON.reload;
    }
    // fps.js's pellets and presents hit this (opts.targets): the gun, and the hand holding it
    const gunTarget = {x: 0, y: 1.2, z: 0, r: HARPOON.gunR, hit: p => gunHit(p && p.kind === 'present' ? 2 : 1)};
    function gunHit(n = 1) {
      if (state !== 'opener') return;
      gunHp -= n; play('hitcane'); scatter(gunTarget.x, gunTarget.z, 1.2, 5, 2); g.hitFlash = .12;
      if (gunHp <= 0) gunAway();
    }
    function gunAway() {
      const h = gun.visible ? gun.position : hand(), a = g.angle + Math.PI / 2;   // from his hands, as drawn
      gunFly = {x: h.x, y: h.z, h: h.y, vx: Math.cos(a) * 3.5, vy: Math.sin(a) * 3.5, vh: 4.5, t: 0};
      clearSpears(); reloadT = 0;
      state = 'tennis'; throwT = HARPOON.after; g.stagger = Math.max(g.stagger || 0, .8); g.flinch = .35;
      moveTo = null; wantMove = true; pokeT = POKE.first; pokeAim = 0; campAt = null; campT = 0;
      play('gundrop'); emit('boss:gun_shot_away');
      pop('GUN\'S GONE!', '#ffe08a', 1.2);
    }
    // =====================================================================================================
    // WHAT HE IS DOING, for the rigged mesh. stealth.js only walks him, so nothing it sets says he is firing or
    // throwing: chars3d.js would stand him there with his arms at his sides. Every frame this says it instead,
    // g.bossAction = {state, k, t}, and anim3d.js's driveGuard plays tools/rig3d/clips.py's boss clips by those names
    // (k: a clip run by this fight's own clock; t: seconds in the state, back to 0 when a one-shot goes again).
    // The things in his hands ride that mesh's own bones (HANDS), so they kick, tip up and come down with him.
    // =====================================================================================================
    // The mesh chars3d.js is drawing him as (index.html makes it after this, and hangs it on Port3D), when it is one
    // anim3d.js poses: its bones are where his hands are. Not in first person, where Luke's sheets draw him.
    let rigI = -1;
    function rig() {
      const C = window.Port3D && Port3D.chars3d;
      if (!C || !C.guards) return null;
      if (rigI < 0) rigI = Stealth.guards.indexOf(g);
      const c = C.guards[rigI];
      return c && c.shown && c.anim && c.byName && c.byName.hand0 && c.byName.hand1 && c.byName.arm0b && c.byName.arm1b ? c : null;
    }
    // His fist's middle (0 his right, 1 his left) in the world, as last posed, carried by `by` (how far he has moved since).
    function fist(c, i, out, by) {
      c.byName['hand' + i].getWorldPosition(out); c.byName['arm' + i + 'b'].getWorldPosition(hv[6]);
      out.addScaledVector(hv[6].subVectors(out, hv[6]).normalize(), HANDS.palm * c.holder.scale.y);
      if (by) { out.x += by[0]; out.z += by[1]; }
      return out;
    }
    // A harpoon gun in his hands. mode: 'two' (aimed: it lies from his right fist through his left), 'reload' (swung
    // across his front on HANDS.reload, the left hand ramming the next spear down it), 'carry' (along his forearm).
    // Sets muzzle and gunDir. No rigged mesh: out in front of him at chest height, as it always was.
    function holdGun(m, c, mode, dt, by) {
      const u = m.userData, loading = mode === 'reload';
      if (mode !== gunMode) { gunMode = mode; gunSince = clock; }
      u.tip.visible = !loading && fireT < ACT.fire - .2;   // the next spear is up a moment after the last one left
      u.ram.visible = false;
      if (!c) {
        const h = hand();
        m.position.set(h.x, h.y, h.z); m.rotation.set(0, -g.angle, loading ? Math.sin(clock * 18) * .25 : 0); m.scale.setScalar(1);
        gunDir.set(Math.cos(g.angle), 0, Math.sin(g.angle)); muzzle.set(h.x + gunDir.x * HANDS.muzzle, h.y + .05, h.z + gunDir.z * HANDS.muzzle);
        return;
      }
      const sc = c.holder.scale.y * HANDS.size, grip = fist(c, 0, hv[0], by), to = hv[1], up = hv[2], side = hv[3];
      c.holder.getWorldQuaternion(hq);
      if (mode === 'two') fist(c, 1, to, by).sub(grip);
      else if (loading) to.fromArray(HANDS.reload).applyQuaternion(hq);
      else { c.byName.arm0b.getWorldPosition(to); if (by) { to.x += by[0]; to.z += by[1]; } to.subVectors(grip, to); }
      if (to.lengthSq() < 1e-6) to.copy(gunDir);
      to.normalize();
      // a new line is swung onto; a held one is followed exactly (the kick is the clip's own, in his hands)
      gunDir.lerp(to, Math.min(1, dt * (clock - gunSince < .18 ? HANDS.turn : 90))).normalize();
      up.set(0, 1, 0).applyQuaternion(hq); up.addScaledVector(gunDir, -up.dot(gunDir));
      if (up.lengthSq() < 1e-4) up.set(0, 0, -1).applyQuaternion(hq).addScaledVector(gunDir, -up.dot(gunDir));
      up.normalize(); side.crossVectors(gunDir, up);
      m.quaternion.setFromRotationMatrix(hm.makeBasis(gunDir, up, side)); m.position.copy(grip); m.scale.setScalar(sc);
      muzzle.copy(grip).addScaledVector(gunDir, HANDS.muzzle * sc).addScaledVector(up, .05 * sc);
      if (loading && c.anim.state === 'harpoon_reload') {   // the next spear stands out of the muzzle: driven home as his hand slams in, the one after drawn out as it comes back (clips.py reload())
        const ph = (c.anim.frame / 18) % 1, e = Math.max(0, (ph - .4) / .6), out = ph < .22 ? 1 - (ph / .22) * (ph / .22) : ph < .4 ? 0 : e * e * (3 - 2 * e);
        u.ram.visible = out > .03; u.ram.position.x = .46 + .4 * out;   // .46: all the way down the barrel
      }
    }
    function act(dt) {
      fireT = Math.max(0, fireT - dt); threwT = Math.max(0, threwT - dt);
      const on = onStage(), p1 = on && (state === 'opener' || state === 'tennis');
      // is he on the move, and which way against the way he faces (stealth.js walks him in the opener, strafe() between lobs)
      const mx = lastAt ? g.x - lastAt.x : 0, my = lastAt ? g.y - lastAt.y : 0, step = Math.hypot(mx, my), by = step < 1 ? [mx, my] : null;
      lastAt = lastAt || {x: 0, y: 0}; lastAt.x = g.x; lastAt.y = g.y;
      if (dt > 0 && step < 1 && step / dt > ACT.moving) {
        const c0 = Math.cos(g.angle), s0 = Math.sin(g.angle), ahead = Math.abs(mx * c0 + my * s0), left = mx * s0 - my * c0;
        gait = Math.abs(left) > ahead * (gait === 'walk' ? 1.3 : .75) ? (left > 0 ? 'strafe_l' : 'strafe_r') : 'walk';
        moveT = 0;
      } else moveT += dt;
      const moving = moveT < .09;
      // a stagger (a returned grenade, the gun shot out of his hands) runs its clip over its own length; a flinch, its start
      const stag = g.stagger || 0, fl = g.flinch || 0;
      if (stag > lastStag + 1e-3) stagFor = stag;
      if (fl > lastFlinch + 1e-3) flinchFor = fl;
      lastStag = stag; lastFlinch = fl;
      let st = null, k = null;
      if (!on) st = null;
      else if (state === 'fall') st = 'down';
      else if (state === 'run') st = 'run';
      else if (!p1) st = null;
      else if (stag > 0) { st = 'boss_stagger'; k = 1 - stag / Math.max(stag, stagFor); }
      else if (state === 'opener') st = fireT > 0 ? 'harpoon_fire' : reloadT > 0 ? 'harpoon_reload' : moving && aimK <= 0 ? 'harpoon_walk' : 'harpoon_aim';
      else if (fl > 0) { st = 'boss_stagger'; k = ACT.flinch * (1 - fl / Math.max(fl, flinchFor)); }
      else if (throwT <= TENNIS.windup && throwT > 0) { st = 'grenade_windup'; k = 1 - throwT / TENNIS.windup; }
      else if (fireT > 0 && pokeShot) st = 'harpoon_fire';
      else if (pokeAim > 0) st = 'harpoon_aim';
      else if (threwT > 0 && !(moving && threwT < ACT.threw - ACT.go)) st = 'grenade_throw';
      else st = moving ? gait : 'boss_idle';
      if (st !== action.state) { action.state = st || ''; action.t = 0; } else action.t += dt;
      action.k = k;
      g.bossAction = st ? action : null;
      // the guns in his hands
      const c = rig(), sheets = !c && clock - sheetAt < .12;   // Luke's sheets are drawing him: the gun is in the drawing
      rigged = !!c;
      if (state === 'opener' && !gunFly) {
        gun.visible = on;
        holdGun(gun, c, reloadT > 0 ? 'reload' : stag > 0 ? 'carry' : 'two', dt, by);
      }
      const poking = p1 && state === 'tennis' && !(stag > 0) && (pokeAim > 0 || (fireT > 0 && pokeShot));
      if (poking && drawT === 0) { gunSince = clock; gunDir.set(Math.cos(g.angle), 0, Math.sin(g.angle)); }   // drawn pointing at Santa, then onto his hands as they close on it
      drawT = poking ? drawT + dt : 0;
      spare.visible = poking && !sheets;
      if (poking) {
        holdGun(spare, c, 'two', dt, by);
        if (c) spare.scale.multiplyScalar(Math.min(1, drawT / ACT.draw, pokeAim > 0 ? 1 : fireT / ACT.draw));   // out of his coat, and away again
      }
      // the aim: a crimson beam from the muzzle to Santa's chest. Faint while he only tracks him; over the tell before
      // each spear it thickens, brightens and flickers faster, and the glint at the muzzle swells.
      const k1a = p1 ? aimK : 0, lit = p1 && (k1a > 0 || (aimTrack && state === 'opener' && reloadT <= 0)) && (gun.visible || spare.visible || sheets);
      aimCore.visible = aimHalo.visible = beamDot.visible = lit;
      glint.material.opacity = k1a > 0 ? .95 * k1a : 0;
      if (k1a > 0) { glint.position.copy(muzzle); glint.scale.setScalar(.5 + .7 * k1a); }
      if (lit) {
        const to = santaChest(hv[4]), d = hv[5].subVectors(to, muzzle), len = d.length(), hot = k1a * k1a;
        hq.setFromUnitVectors(XAXIS, d.multiplyScalar(1 / Math.max(1e-6, len)));
        // only while the gun is on him: it fades as the barrel swings off Santa (still turning to him, kicked up by the shot)
        const on1 = Math.max(0, Math.min(1, (gunDir.dot(d) - .84) / .1));
        const flick = on1 * (1 - (.12 + .2 * hot) * (.5 + .5 * Math.sin(clock * (38 + 90 * k1a))));
        for (const [m, r, o] of [[aimCore, lerp(BEAM.core[0], BEAM.core[1], hot), lerp(BEAM.faint + .15, 1, k1a)], [aimHalo, lerp(BEAM.halo[0], BEAM.halo[1], hot), lerp(BEAM.faint * .5, .55, hot)]]) {
          m.position.copy(muzzle); m.quaternion.copy(hq); m.scale.set(len, r, r); m.material.opacity = o * flick;
        }
        beamDot.position.copy(to).addScaledVector(d, -.12); beamDot.scale.setScalar(lerp(BEAM.dot[0], BEAM.dot[1], hot) * (1 + .15 * Math.sin(clock * 40)));
        beamDot.material.opacity = lerp(BEAM.faint + .2, 1, k1a) * flick;
      }
    }
    // Santa's chest as he is drawn (his own rigged mesh, when chars3d.js has one up), for the beam to end on.
    function santaChest(out) {
      const C = window.Port3D && Port3D.chars3d, s = C && C.santa;
      if (s && s.shown && s.byName && s.byName.chest) { s.byName.chest.getWorldPosition(out); out.y += .1; return out; }
      return out.set(player.x, overhead() ? 1.1 : .95, player.y);
    }
    // Every way back (reset()): nothing in his hands, nothing mid-move.
    function calm() {
      g.bossAction = null; action.state = ''; action.t = 0; action.k = null;
      fireT = threwT = 0; aimK = 0; aimTrack = false; pokeShot = false; lastAt = null; moveT = 9; lastStag = lastFlinch = 0; drawT = 0;
      aimCore.visible = aimHalo.visible = beamDot.visible = spare.visible = false; glint.material.opacity = 0;
      clearSparks();
    }
    // The gun every frame (update() calls this whatever the state): in his hands (act()), or shot away and in the air.
    function updateGunFly(dt) {
      act(dt);
      if (!gunFly) { if (state !== 'opener') gun.visible = false; return; }
      const f = gunFly; f.t += dt; f.vh -= 12 * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.h += f.vh * dt;
      if (f.h <= .06) { f.h = .06; f.vh = 0; f.vx *= .8; f.vy *= .8; } else { gun.rotation.z += dt * 14; gun.rotation.y += dt * 9; }
      gun.visible = true; gun.position.set(f.x, f.h, f.y);
      if (f.t > 4) { gunFly = null; gun.visible = false; }
    }

    // ---- grenades: his lobs, Santa's returns and throws, the ones rolling on the deck
    // owner: 'his' | 'santa'. The ball (or Luke's frag_grenade over it, when the sprites are on), a fuse glow, a shadow
    // blob on the deck under it; the trail and the markers are dress()'s.
    function nadeMesh(owner, ring) {
      const m = new THREE.Group(), ball = new THREE.Mesh(nadeGeo, owner === 'his' ? hisMat : santaMat); m.add(ball);
      const glow = sprite(glowTex, LOOK[owner]); glow.scale.setScalar(LOOK.glow); glow.material.opacity = .9; m.add(glow);
      const out = {m, ball, glow, owner, blob: flat(blobGeo, 0x000000, .5), trailT: 0, item: null, mark: null};
      if (ring) { out.ring = sprite(ringTex, 0xffe08a); out.ring.scale.setScalar(1.3); m.add(out.ring); }
      root.add(m);
      const sp = SP();
      if (sp && sp.addItem) out.item = sp.addItem('frag_grenade', 0, 0, {follow: m, scale: LOOK.sprite, bob: 0, shadow: [.01, .01], visible: () => m.visible && !!m.parent});
      return out;
    }
    // Every frame, for a grenade in play: the glow's pulse, the shadow, the trail, the landing marker.
    function dress(n, dt) {
      const shown = n.m.visible, pulse = Math.sin(clock * 34);
      n.ball.visible = !(n.item && n.item.b.mesh.visible);
      n.glow.material.color.setHex(n.powerLob ? TIMING.trail : LOOK[n.owner]); n.glow.material.opacity = .78 + .22 * pulse; n.glow.scale.setScalar(LOOK.glow * (1 + .16 * pulse));
      const k = Math.min(1, n.h / 4);
      n.blob.visible = shown; n.blob.position.set(n.x, .055, n.y); n.blob.scale.setScalar(lerp(LOOK.blob[0], LOOK.blob[1], k)); n.blob.material.opacity = lerp(.6, .3, k);
      if (shown && (n.trailT -= dt) <= 0) { n.trailT = LOOK.trail[1]; trail(n.x, n.h, n.y, n.perfectReturn || n.powerLob ? TIMING.trail : LOOK[n.owner]); }
      if (n.mark) { n.mark[0].visible = n.mark[1].visible = shown; n.mark[0].scale.setScalar(1.35 + .15 * Math.sin(clock * 14)); }
      // its light on the deck under it: tighter and brighter as it comes down, beating with the glow (and with the
      // fuse, hot, as a rolling one of his ticks down)
      if (shown) {
        const N = FLOOR.nade, up = Math.min(1, Math.max(0, n.h / N.high)), hot = n.ball.material === hotMat ? 1.25 : 1;
        floorLight(n, n.x, n.y, FLOOR[n.owner], lerp(N.radius[0], N.radius[1], up), lerp(N.intensity[0], N.intensity[1], up) * hot * (.88 + .12 * pulse));
      }
    }
    // where one of Santa's throws will come down: a ring and a dot on the deck, his colour
    function landMark(x, y) {
      const ring = flat(markGeo, LOOK.santa, .9), dot = flat(dotGeo, LOOK.santa, .9);
      ring.position.set(x, .08, y); dot.position.set(x, .08, y); ring.visible = dot.visible = true; dot.scale.setScalar(1.3);
      return [ring, dot];
    }
    function lob(delay = 0) {
      const v = nadeMesh('his', true);
      v.m.visible = delay <= 0;
      // on the deck where it's coming down: a red spot (his) and its disc, a ring that closes on it as the window opens,
      // and (task 192) a white-gold ring that flashes for the perfect moment
      v.spot = flat(lobSpotGeo, LOOK.his, .8); v.fill = flat(blobGeo, LOOK.his, .2); v.closing = flat(lobRingGeo, 0xffffff, .8);
      v.perfect = flat(perfectGeo, 0xfff6d0, 0); v.perfect.material.blending = THREE.AdditiveBlending; v.perfect.renderOrder = 4;
      nades.push({kind: 'lob', x0: g.x, y0: g.y, x1: player.x, y1: player.y, x: g.x, y: g.y, h: 1.4, t: -delay, dur: lerp(TENNIS.flight[0], TENNIS.flight[1], k1()), fumbled: false, ...v});
      if (delay <= 0) play('lob');
    }
    function updateThrows(dt) {
      inHand.visible = false;
      if (!onStage() || g.stagger > 0) return;
      inSight();
      const before = throwT; throwT -= dt;
      if (throwT <= TENNIS.windup && throwT > 0) {   // the tell: the grenade comes up over his shoulder, its fuse spitting
        const k = 1 - throwT / TENNIS.windup, c = rig();
        inHand.visible = true;
        if (c) inHand.position.copy(fist(c, 0, hv[0])).y += .04;   // in his fist, hoisted behind his head (grenade_windup)
        else inHand.position.set(g.x - Math.cos(g.angle) * .25 * k, 1.5 + k * .5, g.y - Math.sin(g.angle) * .25 * k);
        fuse(k, dt);
        if (before > TENNIS.windup) play('pin');
      }
      if (throwT > 0) return;
      threwT = ACT.threw;   // the whip and its follow-through (act())
      lob();
      if ((TENNIS.hits - hits) / TENNIS.hits < TENNIS.double) lob(TENNIS.doubleGap);
      throwT = lerp(TENNIS.every[0], TENNIS.every[1], k1());
      wantMove = true;   // and off to a new spot (strafe)
    }
    // The primed grenade in his hand: the red glow beats harder and faster as the throw comes (k, 0..1), a white-hot
    // point at the fuse, and sparks spitting up off it.
    function fuse(k, dt) {
      const at = inHand.position, beat = Math.sin(clock * (26 + 46 * k)), r = n => (Math.random() - .5) * n;
      inHandGlow.material.color.setHex(beat > .3 ? 0xff5a30 : LOOK.his);
      inHandGlow.material.opacity = .62 + .38 * beat; inHandGlow.scale.setScalar(LOOK.glow * (.75 + .6 * k) * (1 + .22 * beat));
      inHandHot.material.opacity = (.4 + .6 * k) * (.6 + .4 * Math.sin(clock * 91)); inHandHot.scale.setScalar(.34 + .3 * k);
      floorLight('boss-fuse', at.x, at.z, beat > .3 ? 0xff4a26 : FLOOR.his, lerp(FLOOR.fuse.radius[0], FLOOR.fuse.radius[1], k), lerp(FLOOR.fuse.intensity[0], FLOOR.fuse.intensity[1], k) * (.75 + .25 * beat));
      fuseT -= dt;
      for (let n = 0; fuseT <= 0 && n < 6; n++) {
        fuseT += .03 - .014 * k;
        spark(at.x + r(.06), at.y + .17, at.z + r(.06), r(1.8), 1.5 + Math.random() * 2.4, r(1.8), .18 + Math.random() * .22, .2 + .1 * k, Math.random() < .5 ? 0xfff0b8 : 0xff8a2a);
      }
      if (fuseT < 0) fuseT = 0;
    }
    // A lob of his that's still coming down (the bat's turn), within `t` s of landing
    const landing2 = t => nades.some(n => n.kind === 'lob' && !n.fumbled && n.dur - n.t < t);
    const inAir = () => nades.some(n => n.kind === 'lob' || n.kind === 'back' || n.kind === 'roll');   // (a rolling one: he's already running from it)
    // A new spot on the north deck: inside the band, `step` from here, clear, not in Santa's face, in sight of him.
    function pickSpot() {
      const sx = spec.strafeX || [-1e9, 1e9];
      const x0 = Math.max(sx[0] + .5, home.x + MOVE.band[0]), x1 = Math.min(sx[1] + .5, home.x + MOVE.band[1]);
      const y0 = home.y + MOVE.north, y1 = home.y + MOVE.south;
      for (let i = 0; i < MOVE.tries; i++) {
        const x = lerp(x0, x1, Math.random()), y = lerp(y0, y1, Math.random()), d = dist(x, y, g.x, g.y);
        if (d < MOVE.step[0] || d > MOVE.step[1] || dist(x, y, player.x, player.y) < MOVE.near) continue;
        if (!world3d.canOccupy(x, y, MOVE.r) || !world.lineOfSight(x, y, player.x, player.y)) continue;
        return {x, y};
      }
      return null;
    }
    function strafe(dt) {
      if (!onStage() || g.stagger > 0 || pokeAim > 0 || throwT <= TENNIS.windup + .1) return;   // planted: staggered, aiming, his throw's tell
      if (nades.some(n => n.kind === 'back') || landing2(MOVE.settle)) return;   // planted: Santa's turn with the bat
      if (wantMove && !moveTo) { wantMove = false; moveTo = pickSpot(); }
      if (!moveTo) return;
      const dx = moveTo.x - g.x, dy = moveTo.y - g.y, d = Math.hypot(dx, dy), step = Math.min(d, MOVE.speed * dt);
      if (d < .05) { moveTo = null; return; }
      const nx = g.x + dx / d * step, ny = g.y + dy / d * step;
      if (!world3d.canOccupy(nx, ny, MOVE.r)) { moveTo = null; return; }   // something in the way: stop here
      g.x = nx; g.y = ny;
      if (d - step < .05) moveTo = null;
    }
    // The spare harpoon: Santa can't camp one tile.
    function poke(dt) {
      aimK = 0;
      if (!onStage() || g.stagger > 0) { pokeAim = 0; return; }
      if (!campAt || dist(player.x, player.y, campAt.x, campAt.y) > POKE.camp) { campAt = {x: player.x, y: player.y}; campT = 0; } else campT += dt;
      if (pokeAim <= 0) {
        pokeT -= dt * (campT > POKE.campAfter ? POKE.campFast : 1);
        if (pokeT > 0 || inAir() || !world.lineOfSight(g.x, g.y, player.x, player.y)) return;
        throwT = Math.max(throwT, TENNIS.windup + POKE.aim + POKE.gap);   // the spear's away before his next throw's tell
        pokeAim = POKE.aim; moveTo = null;   // (the tell is the spare's own: out of his coat, its beam flaring)
      }
      pokeAim -= dt;
      if (pokeAim > 0) { aimK = Math.max(.02, 1 - pokeAim / POKE.aim); return; }   // the tell: the spare is out, its beam flaring (act())
      fireSpear(POKE.damage);
      pokeT = lerp(POKE.every[0], POKE.every[1], k1());
    }
    function incomingLob() {
      let best = null;
      for (const n of nades) if (n.kind === 'lob' && !n.dead && n.t >= 0 && !n.fumbled && (!best || n.dur - n.t < best.dur - best.t)) best = n;
      return best;
    }
    const inBatReach = n => !!n && dist(player.x, player.y, n.x1, n.y1) < TENNIS.reach;
    function closingOnLob(n) {
      if (!n) return false;
      const dx = n.x1 - player.x, dy = n.y1 - player.y;
      return Math.hypot(dx, dy) < TENNIS.reach + 1.4 && dx * moveX + dy * moveY > .001;
    }
    function canMouseBat() {
      if (state !== 'tennis') return false;
      const n = incomingLob();
      return inBatReach(n) || closingOnLob(n);
    }
    const sweetWidth = () => TENNIS.window * LOOK.perfect;
    const perfectSwing = r => Math.abs(r - TENNIS.window / 2) < sweetWidth();
    function swingMeter(n, r) {
      const span = n?.dur || TENNIS.flight[0], center = 1 - TENNIS.window / (2 * span), band = sweetWidth() / span;
      const good = 1 - TENNIS.window / span, at = Number.isFinite(r) ? 1 - r / span : 0;
      const sweet = perfectSwing(r);
      return {title: 'SWING TIMING', hint: window.PortGamepad?.enabled ? 'RB / RT  SWING' : 'Q / RIGHT CLICK  SWING', at,
        label: r > TENNIS.window ? 'WAIT' : sweet ? 'PERFECT!' : 'SWING!',
        color: sweet ? TIMING.gold : r > TENNIS.window ? TIMING.red : TIMING.cyan,
        zones: [[good, '#84322c'], [center - band, '#2a8593'], [center + band, TIMING.gold], [1, '#2a8593']]};
    }
    // 'hit': sent back. 'early': fumbled (it will land). 'air': nothing there. null: not his turn.
    function swing() {
      if (!fighting()) return null;
      const best = incomingLob(), r = best ? best.dur - best.t : Infinity;
      if (state === 'tennis' && recovery > 0) {
        swings.air++; lastSwing = {out: 'air', r: Number.isFinite(r) ? r : null, t: clock};
        return 'air';
      }
      const late = !best && nades.some(n => n.kind === 'roll' && n.fuse > TENNIS.fuse - .35 &&
        dist(player.x, player.y, n.x, n.y) < TENNIS.reach);
      const early = inBatReach(best) && r > TENNIS.window;
      let out = 'air', result = late ? 'LATE!' : early ? 'EARLY!' : 'WHIFF!', color = TIMING.red;
      batResult = 'air';
      if (inBatReach(best) && r <= TENNIS.window) {
        const perfect = perfectSwing(r);
        sendBack(best, perfect); out = 'hit'; batResult = perfect ? 'perfect' : 'good';
        result = perfect ? 'PERFECT!' : 'GOOD!'; color = perfect ? TIMING.gold : TIMING.cyan;
      } else if (inBatReach(best) && r <= TENNIS.window + TENNIS.early) {
        best.fumbled = true; out = batResult = 'early';
      }
      if (state === 'tennis') {
        if (out !== 'hit') {
          recovery = BAT.recovery;
          window.Port3D?.play?.impact?.('jab', player);
        }
        lockTiming(swingMeter(best, late ? 0 : r), result, color, best);
      }
      batAnim = 0; batFacing = player.angle;
      swings[out]++; lastSwing = {out, r: Number.isFinite(r) ? r : null, t: clock};
      return out;
    }
    function sendBack(n, perfect) {
      const a = player.angle, p = player.pitch || 0, speed = TENNIS.back * (perfect ? 1.25 : 1);
      Object.assign(n, {kind: 'back', x: player.x + Math.cos(a) * .6, y: player.y + Math.sin(a) * .6, h: 1.25, perfectReturn: perfect,
        vx: Math.cos(a) * Math.cos(p) * speed, vy: Math.sin(a) * Math.cos(p) * speed, vh: Math.sin(p) * speed + (perfect ? 0 : .6), grav: perfect ? .75 : 2, life: 1.6});
      if (n.ring) n.ring.material.opacity = 0;
      n.spot.visible = n.closing.visible = n.fill.visible = n.perfect.visible = false; n.isPerfect = false;
      n.owner = 'santa'; n.ball.material = santaMat;
      n.m.position.set(n.x, n.h, n.y);
      n.glow.material.color.setHex(LOOK.santa);
      const color = perfect ? 0xffe097 : 0xfff0b0;
      fireball(n.x, n.y, n.h, perfect ? 1.6 : .8, color); play('batcrack');
      floorFlash(n.x, n.y, color, perfect ? 2.6 : 1.7, .22, perfect ? 1.15 : .75);
      for (let i = 0; i < (perfect ? 22 : 9); i++) {
        const angle = i * 2.4, v = 2 + Math.random() * (perfect ? 6 : 3);
        spark(n.x, n.h, n.y, Math.cos(angle) * v, 1 + Math.random() * 3, Math.sin(angle) * v,
          .15 + Math.random() * .22, perfect ? .34 : .22, i % 3 ? color : 0xffffff);
      }
    }
    function tennisHit(perfect) {
      hits++;
      const stagger = TENNIS.stagger + (perfect ? .3 : 0);
      g.stagger = Math.max(g.stagger || 0, stagger); g.flinch = perfect ? .7 : .5; g.hitFlash = perfect ? .4 : .25;
      throwT = Math.max(throwT, stagger + .5);
      slow(TENNIS.slowmo, TENNIS.push * (perfect ? 1.24 : 1)); play('chopperhit');
      emit('boss:tennis_hit', hits);
      if (hits >= TENNIS.hits) { winPart1(); return; }
      pop(hits + '/' + TENNIS.hits, '#8ef', 1.1);
    }
    function winPart1() {
      for (const n of nades) if (n.kind === 'lob' || n.kind === 'roll') { n.dead = true; fx('burst', {x: n.x, y: n.h, z: n.y}, {colors: ['white'], size: .5}); }   // nothing of his left to blow up in Santa's face
      emit('boss:part1_won');
      state = 'fall'; stateT = 0; g.stagger = TENNIS.fall; g.invuln = true; inHand.visible = false;   // down on the deck for a beat (Luke's down frame), then he runs
      pop('HE\'S DOWN!', '#8ef', 1.2);
    }
    function getUp() {
      state = 'run'; stateT = 0; g.stagger = 0; g.invuln = true; runAt = null; runStuck = 0; moveTo = null; pokeAim = 0; glint.material.opacity = 0;
      Stealth.sendTo(g, pad.x, pad.y);   // (no words: the chevron follows him to the pad)
    }
    // closest approach of the step (ax,ay)->(bx,by) to (tx,ty), and where along it
    function near2(ax, ay, bx, by, tx, ty) {
      const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
      const k = l2 > 0 ? Math.max(0, Math.min(1, ((tx - ax) * dx + (ty - ay) * dy) / l2)) : 0;
      return {d: Math.hypot(ax + dx * k - tx, ay + dy * k - ty), k};
    }
    const nadeRay = new THREE.Ray(), nadeHit = new THREE.Vector3();
    function grenadeObstacle(x, y, h, n) {
      // Test the actual sloped segment against the same solid boxes that provide cover.
      nadeRay.origin.set(x, h, y);
      const d = nadeRay.direction.set(n.x - x, n.h - h, n.y - y);
      const length = d.length();
      if (length === 0) return null;
      d.multiplyScalar(1 / length);
      let nearest = length, hit = null;
      const minX = Math.min(x, n.x), maxX = Math.max(x, n.x), minY = Math.min(y, n.y), maxY = Math.max(y, n.y);
      const minH = Math.min(h, n.h);
      for (const solid of world3d.solids) {
        const box = solid.box;
        if (solid.open || box.max.y < minH || box.max.x < minX || box.min.x > maxX || box.max.z < minY || box.min.z > maxY) continue;
        const at = box.containsPoint(nadeRay.origin) ? nadeRay.origin : nadeRay.intersectBox(box, nadeHit);
        if (!at) continue;
        const distance = nadeRay.origin.distanceTo(at);
        if (distance <= nearest) {
          nearest = distance;
          hit = {x: at.x, y: at.z, h: at.y, k: distance / length};
        }
      }
      return hit;
    }
    function updateNades(dt) {
      for (const n of nades) {
        if (n.dead) continue;
        if (n.kind === 'lob') {
          const before = n.t; n.t += dt;
          if (n.t < 0) continue;
          if (before < 0) { n.x0 = g.x; n.y0 = g.y; n.x1 = player.x; n.y1 = player.y; n.m.visible = true; play('lob'); }   // the second of a pair leaves his hand now
          const k = Math.min(1, n.t / n.dur), r = n.dur - n.t;
          n.x = lerp(n.x0, n.x1, k); n.y = lerp(n.y0, n.y1, k); n.h = lerp(1.5, 1.2, k) + Math.sin(Math.PI * k) * TENNIS.height;
          const live = r <= TENNIS.window && !n.fumbled;
          n.spot.visible = n.closing.visible = n.fill.visible = !n.fumbled;
          n.spot.position.set(n.x1, .06, n.y1); n.closing.position.set(n.x1, .07, n.y1); n.fill.position.set(n.x1, .058, n.y1); n.fill.scale.setScalar(.56);
          // the perfect moment: a ring on the deck round the spot, for as long as a swing would be PERFECT
          const off = Math.abs(r - TENNIS.window / 2) / sweetWidth();
          n.isPerfect = live && perfectSwing(r); n.perfect.visible = n.isPerfect;
          if (n.isPerfect) { n.perfect.position.set(n.x1, .085, n.y1); n.perfect.scale.setScalar(.8 + .5 * off); n.perfect.material.opacity = 1; }
          n.closing.scale.setScalar(live ? .62 + Math.sin(clock * 40) * .06 : .62 + Math.min(3, (r - TENNIS.window) * 3));
          n.closing.material.color.setHex(live ? 0xffd24a : 0xffffff); n.spot.material.opacity = live ? 1 : .6;
          if (live && !n.pinged) { n.pinged = true; play('ping'); }
          n.ring.material.opacity = live ? .95 : 0; n.ring.scale.setScalar(live ? 1.2 + Math.sin(clock * 40) * .2 : 1.3);
          n.ball.material = live ? hotMat : hisMat;
          if (k >= 1) {   // not batted: it's on the deck
            n.ring.material.opacity = 0; n.h = .13 * LOOK.size; n.spot.visible = n.closing.visible = n.fill.visible = n.perfect.visible = false; n.isPerfect = false;
            n.offBalance = recovery > 0 && dist(player.x, player.y, n.x, n.y) < TENNIS.blast * BAT.blast;
            if (landing() === 'contact') { n.dead = true; explode(n.x, n.y, .2, 'enemy', false, n.offBalance); }
            else { const a = Math.atan2(n.y1 - n.y0, n.x1 - n.x0); Object.assign(n, {kind: 'roll', vx: Math.cos(a) * TENNIS.roll, vy: Math.sin(a) * TENNIS.roll, fuse: TENNIS.fuse});
              n.ball.material = hotMat; pop('GET CLEAR!', '#f93', 1); }
          }
        } else if (n.kind === 'roll') {
          n.fuse -= dt;
          const nx = n.x + n.vx * dt, ny = n.y + n.vy * dt;
          if (world3d.canOccupy(nx, ny, .15)) { n.x = nx; n.y = ny; } else { n.vx *= -.4; n.vy *= -.4; }
          n.vx *= 1 - dt * 1.2; n.vy *= 1 - dt * 1.2;
          n.m.rotation.z -= dt * 9;
          const beat = Math.floor((TENNIS.fuse - n.fuse) * (4 + (TENNIS.fuse - n.fuse) * 5));
          if (beat !== n.beat) { n.beat = beat; play('fusetick'); }
          n.ball.material = beat % 2 ? hotMat : hisMat;
          if (n.fuse <= 0) { n.dead = true; explode(n.x, n.y, .2, 'enemy', false, n.offBalance || recovery > 0); continue; }
        } else {   // 'back' (a return) or 'thrown' (Santa's own)
          const px = n.x, py = n.y, ph = n.h;
          n.vh -= n.grav * dt; n.x += n.vx * dt; n.y += n.vy * dt; n.h += n.vh * dt; n.life -= dt;
          n.age = (n.age || 0) + dt;
          const armed = n.kind === 'back' || n.age > GRENADE.arm;
          let stop = armed ? grenadeObstacle(px, py, ph, n) : null;
          // A charging rocket or the Yachtmaster can only be hit before the first solid contact.
          if (n.kind === 'thrown' && rocket && rocket.state === 'charge') {
            const P = podAt(0), c = near2(px, py, n.x, n.y, P.x, P.y);
            const miss = Math.hypot(c.d, lerp(ph, n.h, c.k) - P.h);
            const radius = CHOPPER.rocket.hitR * (n.powerLob ? 1.2 : 1);
            if (miss < radius && (!stop || c.k < stop.k)) { n.dead = true; intercept(P); continue; }
            if (miss < radius * HITFX.near) n.close = true;   // a near thing: CLOSE! if it goes on to miss
          }
          if (n.kind === 'back' && state === 'tennis' && onStage() && n.h < 2.6) {
            const c = near2(px, py, n.x, n.y, g.x, g.y);
            if (c.d < TENNIS.hitRadius && (!stop || c.k < stop.k)) { n.dead = true; explode(g.x, g.y, 1.1, 'back', n.perfectReturn); continue; }
          }
          if (!stop && (n.h <= .1 || n.life <= 0)) stop = n.land && n.h <= .1 && dist(n.x, n.y, n.land.x, n.land.y) < .7 ? n.land : {x: n.x, y: n.y};   // a cursor throw comes down on its marker
          if (stop) { n.dead = true; if (n.close && rocket) chopLabel('CLOSE!', '#ffb347', HITFX.closeSize, .8); explode(stop.x, stop.y, Math.max(.1, stop.h ?? n.h), n.kind, n.perfectReturn); continue; }
          n.m.rotation.x += dt * 12;
        }
        n.m.position.set(n.x, n.h, n.y);
        dress(n, dt);
      }
      for (const n of nades) if (n.dead) unmesh(n);
      nades = nades.filter(n => !n.dead);
    }
    function unmesh(n) {
      root.remove(n.m, n.blob); if (n.spot) root.remove(n.spot, n.closing, n.fill, n.perfect); if (n.mark) root.remove(...n.mark);
      if (n.item) { const sp = SP(); if (sp) sp.removeItem(n.item); n.item = null; }
    }
    function clearNades() { for (const n of nades) unmesh(n); nades = []; inHand.visible = false; }

    // Task 192, the mouse throw. The cursor's point on the DECK (index.html's player.aim is on the chest-height plane;
    // this carries it down the camera's view to the boards).
    const preview = FX.throwPreview(THREE, scene);
    let bossCharge = null;
    const chargeDuration = () => part() === 2 ? POWER.end : .65;
    const heldTime = () => bossCharge ? Math.min(chargeDuration(), (performance.now() - bossCharge.start) / 1000) : 0;
    const heldPower = () => heldTime() / chargeDuration();
    function powerMeter(t) {
      const zones = [[POWER.good / POWER.end, '#84322c'], [POWER.sweet / POWER.end, '#2a8593'],
        [POWER.over / POWER.end, TIMING.gold], [1, '#84322c']];
      const sweet = powerLob(t);
      const late = t > POWER.over;
      const color = sweet ? TIMING.gold : t < POWER.good || late ? TIMING.red : TIMING.cyan;
      return {title: 'GRENADE POWER', hint: 'RELEASE TO THROW', at: t / POWER.end, zones, label: sweet || late ? 'RELEASE!' : 'HOLD', color};
    }
    function throwStrength(t) {
      if (t < POWER.tap) return 1;
      if (t < POWER.good) return lerp(.66, .94, (t - POWER.tap) / (POWER.good - POWER.tap));
      if (t < POWER.sweet) return lerp(.94, POWER.boost, (t - POWER.good) / (POWER.sweet - POWER.good));
      return lerp(POWER.boost, .72, (t - POWER.over) / (POWER.end - POWER.over));
    }
    const powerLob = t => part() === 2 && t >= POWER.sweet && t <= POWER.over;
    function throwProfile(t) {
      const range = GRENADE.range;
      if (part() === 2) {
        const speed = throwStrength(t), reach = range * speed;
        return {range: reach, reach, speed, assist: powerLob(t) ? 1.2 : 1, held: t >= POWER.tap};
      }
      // Crate grenades in Part 1 keep their original hold behavior.
      if (t < .14) return {range, reach: range, speed: 1, lead: 1, assist: 1, held: false};
      const p = t / .65;
      return {range: lerp(range, 15, p), reach: lerp(4.5, 15, (t - .14) / (.65 - .14)),
        speed: 1 / lerp(1, .42, p), lead: 1 + .5 * p, assist: 1 + .25 * p, held: true};
    }
    function startCharge(source) {
      if (!fighting() || tossT > 0 || bossCharge || state === 'crash') return;
      if (!combat.ammo.grenade) { pop(chopperFight() ? 'BELT REFILL' : 'NO GRENADES', '#f93', 1); return; }
      timingResult = null;
      bossCharge = {source, start: performance.now(), phase: part()};
    }
    function cancelCharge() { bossCharge = null; preview.hide(); }
    function releaseCharge(source) {
      if (bossCharge?.source !== source) return;
      const phase = bossCharge.phase, t = heldTime();
      cancelCharge();
      if (phase !== part() || state === 'crash') return;
      const thrown = launchGrenade(t);
      if (thrown && phase === 2 && t >= POWER.tap) {
        const meter = powerMeter(t);
        const result = powerLob(t) ? 'PERFECT!' : t < POWER.good ? 'EARLY!' : t > POWER.over ? 'LATE!' : 'GOOD!';
        lockTiming(meter, result, meter.color);
      }
      return thrown;
    }
    function groundAim() {
      const aim = window.PortGamepad?.directionAim ? null : player.aim; if (!aim) return null;
      const d = opts.viewDir && opts.viewDir();
      if (!d || d.y > -.05) return {x: aim.x, y: aim.y};
      const t = VIEW.aimH / -d.y;
      return {x: aim.x + d.x * t, y: aim.y + d.z * t};
    }
    // Where a throw would go now, from above: the cursor's point on the deck, pulled in to GRENADE.range (clamped).
    // lock: a rocket is charging and the cursor is on the chopper as drawn, or on its ring on the deck, so the throw is
    // solved to meet the pod instead.
    function throwTarget({range, reach, assist, held} = throwProfile(heldTime())) {
      if (!overhead() && !held) return null;
      const mouse = overhead() && groundAim();
      const G = mouse || {x: player.x + Math.cos(player.angle) * reach, y: player.y + Math.sin(player.angle) * reach};
      const dx = G.x - player.x, dy = G.y - player.y, d = Math.hypot(dx, dy) || 1, r = Math.max(GRENADE.near, Math.min(range, d));
      const target = {x: player.x + dx / d * r, y: player.y + dy / d * r, d: r, clamped: d > range + .01, lock: false, cursor: G};
      if (rocket && rocket.state === 'charge') {
        const P = podAt(0), A = seenAt(P, 0);
        const onPod = mouse
          ? Math.min(dist(G.x, G.y, P.x, P.y), dist(G.x, G.y, A.x, A.y)) < VIEW.assistR * assist
          : Math.abs(wrap(Math.atan2(P.y - player.y, P.x - player.x) - player.angle)) < GRENADE.assist * assist;
        target.lock = onPod && dist(P.x, P.y, player.x, player.y) < GRENADE.assistRange;
      }
      return target;
    }
    // Left click (part 2), E / G / middle click in fps.js: true (thrown), false (none left, or still throwing the last), null (not in this fight)
    function flightPlan(profile) {
      const p = player.pitch || 0, oblique = part() === 2 && !overhead() && p > .1;
      const T = oblique ? null : throwTarget(profile);
      const a = T ? Math.atan2(T.y - player.y, T.x - player.x) : player.angle;
      const sx = player.x + Math.cos(a) * .5, sy = player.y + Math.sin(a) * .5, top = .1;
      const hand = 1.35, airHand = 1.72;   // overhead release clears supply and deck crates
      let sh = oblique ? airHand : hand;
      const speed = GRENADE.speed * (oblique ? profile.speed : 1);
      let vx = Math.cos(a) * Math.cos(p) * speed, vy = Math.sin(a) * Math.cos(p) * speed, vh = Math.sin(p) * speed + GRENADE.up, assisted = false, land = null;
      let air;
      if (T) {   // from above: the arc is solved to come down on the cursor's point on the deck
        air = lerp(GRENADE.air[0], GRENADE.air[1], Math.min(1, T.d / GRENADE.range)) / profile.speed;
        vx = (T.x - sx) / air; vy = (T.y - sy) / air; vh = (top - sh) / air + .5 * GRENADE.gravity * air;
        land = {x: T.x, y: T.y};
      }
      if (rocket && rocket.state === 'charge') {
        const P = podAt(0), d = dist(P.x, P.y, sx, sy);
        // first person (V, the debug view): facing it. From above: the cursor on the chopper as drawn, or on its ring on the deck.
        const onIt = T ? T.lock : Math.abs(wrap(Math.atan2(P.y - sy, P.x - sx) - a)) < GRENADE.assist;
        if (d < GRENADE.assistRange && onIt) {
          if (part() === 2) sh = airHand;
          const travel = Math.hypot(d, P.h - sh) / GRENADE.fly, [soon, late] = GRENADE.lead;
          air = part() === 2 ? Math.max(soon, Math.min(late, travel)) / profile.speed
            : Math.max(soon, Math.min(late, travel / profile.lead));
          const F = podAt(air);
          vx = (F.x - sx) / air; vy = (F.y - sy) / air; vh = (F.h - sh) / air + .5 * GRENADE.gravity * air; assisted = true; land = null;
        }
      }
      if (!land && !assisted) {   // first person: where the plain arc comes down
        air = (vh + Math.sqrt(vh * vh + 2 * GRENADE.gravity * (sh - top))) / GRENADE.gravity;
        land = {x: sx + vx * air, y: sy + vy * air};
      }
      return {sx, sy, sh, vx, vy, vh, assisted, land, air};
    }
    function throwGrenade() { return launchGrenade(0); }
    function launchGrenade(t) {
      if (!fighting()) return null;
      if (tossT > 0) return false;
      if ((combat.ammo.grenade || 0) <= 0) { pop(chopperFight() ? 'BELT REFILL' : 'NO GRENADES', '#f93', 1); return false; }
      combat.ammo.grenade--; tossT = GRENADE.every;
      const {sx, sy, sh, vx, vy, vh, assisted, land} = flightPlan(throwProfile(t));
      const v = nadeMesh('santa', false);
      if (land) v.mark = landMark(land.x, land.y);
      nades.push({kind: 'thrown', x: sx, y: sy, h: sh, vx, vy, vh, grav: GRENADE.gravity, life: 2.6, assisted, land, powerLob: powerLob(t), ...v});
      play('throwIt');
      return true;
    }

    // =====================================================================================================
    // PART 2: the chopper
    // =====================================================================================================
    // Where something in the air appears to be from the overhead camera: its point carried down the view direction to the aim plane.
    function seenAt(P, plane = VIEW.aimH) {
      const d = opts.viewDir && opts.viewDir();
      if (!d || d.y > -.05) return {x: P.x, y: P.y};
      const t = (plane - P.h) / d.y;
      return {x: P.x + d.x * t, y: P.y + d.z * t};
    }
    // What the overhead camera follows: Santa, leaning toward the Yachtmaster (part 1) or the chopper (part 2), so both stay in the shot.
    function focus() {
      if (!overhead() || state === 'down') return null;   // after the fight (the ending, from above): just Santa
      const p2 = part() === 2, to = p2 ? seenAt({x: chop.x, y: chop.y, h: chop.h}) : onStage() ? g : player, k = VIEW.focus[p2 ? 1 : 0];
      let dx = (to.x - player.x) * k, dy = (to.y - player.y) * k;
      const l = Math.hypot(dx, dy); if (l > VIEW.lean) { dx *= VIEW.lean / l; dy *= VIEW.lean / l; }
      return {x: player.x + dx, y: player.y + dy, angle: player.angle};
    }
    function chopAt(th) {
      const [cx, cy] = CHOPPER.centre, [rx, ry] = CHOPPER.radius;
      return {x: cx + Math.cos(th) * rx, y: cy + Math.sin(th) * ry, h: CHOPPER.height + Math.sin(th * 2 + 1) * CHOPPER.bob,
        heading: Math.atan2(Math.cos(th) * ry, -Math.sin(th) * rx)};
    }
    const theta0 = Math.atan2((pad.y - CHOPPER.centre[1]) / CHOPPER.radius[1], (pad.x - CHOPPER.centre[0]) / CHOPPER.radius[0]);
    const podOffset = new THREE.Vector3(), podRotation = new THREE.Euler(0, 0, 0, 'YZX');
    // Aim assistance leads the same pod that lights up. Only the regular orbit can fire a rocket.
    function podAt(T) {
      const c = state === 'orbit' && !saw && T > 0 ? chopAt(theta + CHOPPER.speed * T) : chop;
      podRotation.set(chopper.rotation.x, -c.heading, chopper.rotation.z);
      podOffset.set(1, -.49, 1.38).applyEuler(podRotation);
      return {x: c.x + podOffset.x, y: c.y + podOffset.z, h: c.h + podOffset.y};
    }
    const hide = () => Object.assign(g, {offstage: true, dormant: true, waiting: true, invuln: true, x: pad.x, y: pad.y, bossAction: null});
    // He's aboard. The checkpoint is here: the flag, then the save (flags travel in the snapshot).
    function takeOff(fresh) {
      state = 'takeoff'; stateT = 0; hide();
      chopHits = 0; theta = theta0; armourAt = -9; medkitLeft = true; refillT = 0;
      gunT = CHOPPER.guns.first; rocketT = CHOPPER.rocket.first; sawT = CHOPPER.saw.first;
      rotorT = spin = wobble = kick = exhaustT = washT = 0;
      flight.tilt = flight.saw = flight.damage = flight.gun = flight.rocket = 0;
      chop = {x: pad.x, y: pad.y, h: SKIDS, heading: Math.PI};
      chopper.rotation.set(0, -chop.heading, 0);
      combat.ammo.grenade = Math.max(combat.ammo.grenade || 0, GRENADE.start);
      for (const c of crates) standCrate(c, true);
      if (fresh) {
        setFlag('boss_part2');
        if (opts.save) opts.save('boss_part2', ...CHOPPER.save);
      }
      emit('boss:part2_start');
    }
    function covered() {   // a crate (or anything that tall) between Santa and the chopper, close by
      const a = Math.atan2(chop.y - player.y, chop.x - player.x);
      return world3d.sightDistance(player.x, player.y, a, CHOPPER.guns.cover, 1) < CHOPPER.guns.cover - .05;
    }
    function gunLine(extra) {
      const a = chop.heading + (extra ? 1.1 : 0);
      lines.push({x: player.x, y: player.y, a, t: 0, hit: false, safe: false, fired: false});
    }
    function updateGuns(dt, canStart = true) {
      gunT -= dt;
      const charging = rocket && rocket.state === 'charge';
      if (canStart && gunT <= 0 && !lines.length && !(charging && chopHits < CHOPPER.guns.overlapAt)) {
        gunT = lerp(CHOPPER.guns.every[0], CHOPPER.guns.every[1], k2());
        gunLine(false); if (chopHits >= CHOPPER.guns.twoAt) gunLine(true);   // (the red line on the deck is the warning)
      }
      const G = CHOPPER.guns;
      let segments = 0;
      lines.forEach((l, i) => {
        l.t += dt;
        const {m, id} = stripes[i];
        m.visible = true; m.position.set(l.x, .05, l.y); m.rotation.y = -l.a;
        m.material.opacity = l.t < G.warn ? .36 + .18 * Math.sin(l.t * 16) : .36;
        if (l.t < G.warn) return;
        if (!l.fired) { l.fired = true; l.nextSpark = G.warn; if (i === 0) play('strafe'); }
        const along = -G.length / 2 + G.length * Math.min(1, (l.t - G.warn) / G.sweep);
        const c = Math.cos(l.a), s = Math.sin(l.a), x = l.x + c * along, y = l.y + s * along;
        l.head = {x, y};
        const dx = player.x - l.x, dy = player.y - l.y, pa = dx * c + dy * s, pp = Math.abs(-dx * s + dy * c);
        if (!l.hit && pp <= G.half && Math.abs(pa - along) < 1.3) {
          l.hit = true;
          if (covered()) { l.safe = true; pop('SAFE!', '#8ef', .8); } else hurtSanta(G.damage, 'boss_chopper');
        }
        if (l.t >= l.nextSpark) {
          l.nextSpark += .072;
          flight.gun = 1; kick = Math.max(kick, .27);
          scatter(x, y, .05, 3, 2.2);
          for (const side of [-1, 1]) spark(x, .08, y, c * 1.8 - s * side, 1.5 + Math.random(), s * 1.8 + c * side, .22, .31, 0xffc46c);
        }
        floorLight(id, x, y, FLOOR.guns.color, FLOOR.guns.radius, FLOOR.guns.intensity * (.35 + .65 * flight.gun));
        muzzleAt.set(2, -.76, 0).applyQuaternion(chopper.quaternion).add(chopper.position);
        for (let j = 0; j < tracerCount; j++) {
          const t = (j / tracerCount + (l.t - G.warn) * 7) % 1, tail = Math.max(0, t - .22), offset = (j - 2) * .19;
          const tx = x - s * offset, ty = y + c * offset;
          tracerPos.set([lerp(muzzleAt.x, tx, tail), lerp(muzzleAt.y, .05, tail), lerp(muzzleAt.z, ty, tail),
            lerp(muzzleAt.x, tx, t), lerp(muzzleAt.y, .05, t), lerp(muzzleAt.z, ty, t)], segments++ * 6);
        }
      });
      lines = lines.filter(l => l.t < G.warn + G.sweep);
      stripes.forEach(({m, id}, i) => { if (!lines[i]) { m.visible = false; floorOut(id); } });
      tracers.visible = segments > 0;
      if (tracers.visible) {
        tracerGeo.setDrawRange(0, segments * 2);
        tracerGeo.attributes.position.needsUpdate = true;
      }
    }
    function updateRocket(dt) {
      const R = CHOPPER.rocket;
      if (!rocket) {
        podGlow.material.opacity = 0;
        if ((rocketT -= dt) > 0) return;
        rocket = {state: 'charge', t: 0};
        play('rocketcharge', R.charge);   // (and the strip under the chopper's bar fills: draw())
        return;
      }
      if (rocket.state === 'charge') {
        rocket.t += dt;
        const k = rocket.t / R.charge, P = podAt(0);
        podGlow.position.set(P.x, P.h, P.y); podGlow.material.opacity = .5 + .5 * k; podGlow.scale.setScalar(.6 + k * 2.6 + Math.sin(clock * 30) * .15 * k);
        {   // the charge glows on the deck under the pod, swelling as it fills; locked, it burns hotter and stutters
          const L = FLOOR.rocket, kk = Math.min(1, k), lockBeat = rocket.lock ? (Math.sin(clock * 30) > 0 ? 1.3 : 1) : 1;
          floorLight('boss-rocket', P.x, P.y, rocket.lock ? L.hot : L.color, lerp(L.radius[0], L.radius[1], kk), lerp(L.intensity[0], L.intensity[1] * .8, kk) * lockBeat);
        }
        // it will go at Santa, or at the crate he's hiding behind
        let tx = player.x, ty = player.y;
        const cover = crates.find(c => c.up && dist(c.x, c.y, player.x, player.y) < CRATES.near && (c.x - player.x) * (chop.x - player.x) + (c.y - player.y) * (chop.y - player.y) > 0);
        if (cover) { tx = cover.x; ty = cover.y; }
        if (!rocket.lock && k >= R.lock) rocket.lock = {x: tx, y: ty};   // locked: from here he can walk out from under it
        if (rocket.lock) { tx = rocket.lock.x; ty = rocket.lock.y; }
        // on the deck: the ring under the chopper fills as it charges; the reticle on its target tightens, then locks
        podRing.visible = podFill.visible = reticle.visible = reticleIn.visible = true;
        podRing.position.set(chop.x, .07, chop.y); podFill.position.set(chop.x, .065, chop.y);
        podRing.material.opacity = .65 + .3 * Math.sin(clock * (8 + k * 22)); podFill.material.opacity = .4; podFill.scale.setScalar(Math.max(.02, k));
        reticle.position.set(tx, .07, ty); reticleIn.position.set(tx, .075, ty);
        reticle.material.opacity = rocket.lock ? (Math.sin(clock * 30) > 0 ? .95 : .5) : .35 + .4 * k;
        reticleIn.visible = !rocket.lock; reticleIn.material.opacity = .8; reticleIn.scale.setScalar(CHOPPER.rocket.blast * (2.2 - 1.2 * Math.min(1, k / R.lock)));
        if (k < 1) return;
        podRing.visible = podFill.visible = false; reticleIn.visible = false; reticle.material.opacity = .85;
        Object.assign(rocket, {state: 'fly', x: P.x, y: P.y, h: P.h, tx, ty, th: .3, leg: 1});
        podGlow.material.opacity = 0; play('rocketfire');
        flight.rocket = 1; kick = 1;
        pop('INCOMING!', '#f93', 1);
        rocketT = lerp(R.every[0], R.every[1], k2());
        return;
      }
      // in flight
      const r = rocket, dx = r.tx - r.x, dy = r.ty - r.y, dh = r.th - r.h, d = Math.hypot(dx, dy, dh), step = R.speed * dt;
      rocketMesh.visible = true; reticle.visible = true; reticle.position.set(r.tx, .07, r.ty); reticle.material.opacity = Math.sin(clock * 40) > 0 ? .9 : .4;
      if (d > step) {
        r.x += dx / d * step; r.y += dy / d * step; r.h += dh / d * step;
        rocketMesh.position.set(r.x, r.h, r.y); rocketMesh.rotation.set(0, -Math.atan2(dy, dx), Math.asin(Math.max(-1, Math.min(1, dh / d))));
        {   // its flame's light races over the deck under it: tighter as it dives, brighter the nearer it is to impact
          const L = FLOOR.rocket, up = Math.min(1, Math.max(0, r.h / L.high)), near = 1 - Math.min(1, d / L.near);
          floorLight('boss-rocket', r.x, r.y, near > .5 ? L.hot : L.color, lerp(L.radius[0], L.radius[1], up) * (1 + .1 * Math.sin(clock * 47)),
            lerp(L.intensity[1], L.intensity[0] + .3, up) * (.75 + .4 * near));
        }
        if (Math.random() < .6) smoke(r.x, r.y, r.h, .35);
        return;
      }
      const onSanta = dist(player.x, player.y, r.tx, r.ty) < R.blast, onCrate = crates.some(c => c.up && dist(c.x, c.y, r.tx, r.ty) < CRATES.near);
      if (!onSanta && r.leg === 1 && dist(player.x, player.y, r.tx, r.ty) < R.blast + 3.0) window.Port3D?.play?.quip?.('bossDodge');
      if (!onSanta && !onCrate && r.leg === 1) {   // it missed him: it skips off the deck into the nearest crate
        const c = crates.filter(q => q.up && dist(q.x, q.y, r.tx, r.ty) < R.skip).sort((a, b) => dist(a.x, a.y, r.tx, r.ty) - dist(b.x, b.y, r.tx, r.ty))[0];
        if (c) { scatter(r.tx, r.ty, .1, 8, 3); play('hitcane'); floorFlash(r.tx, r.ty, FLOOR.rocket.hot, 1.6, .2, .9); Object.assign(r,{x: r.tx, y: r.ty, h: .5, tx: c.x, ty: c.y, th: .7, leg: 2}); return; }
      }
      rocketMesh.visible = false; rocket = null; reticle.visible = false;
      floorOut('boss-rocket');   // (the blast's own wash, PortOverlays.boom, takes over)
      explode(r.tx, r.ty, .3, 'rocket');
    }

    // The blade edge is the moving front of the marked lane. Test the distance it covered this frame so
    // the damage and crate contact stay in sync with it, even on a slow frame.
    const SAW = CHOPPER.saw, SAW_COLOR = 0xffad42, bladeTip = new THREE.Vector3();
    const smooth = (a, b, v) => { const k = lerp(0, 1, (v - a) / (b - a)); return k * k * (3 - 2 * k); };
    function startSaw() {
      const [left, right] = spec.strafeX, dir = chop.x < (left + right + 1) / 2 ? 1 : -1;
      const start = (dir > 0 ? left : right) + .5, end = (dir > 0 ? right : left) + .5;
      const row = Math.max(SAW.rows[0], Math.min(SAW.rows[1], player.y));
      const exitTheta = Math.atan2((row - CHOPPER.centre[1]) / CHOPPER.radius[1], (end - CHOPPER.centre[0]) / CHOPPER.radius[0]);
      const half = lerp(...SAW.half, k2()), heading = dir > 0 ? 0 : Math.PI;
      const warn = lerp(...SAW.warn, k2()), pass = lerp(...SAW.pass, k2());
      saw = {phase: 'warn', t: 0, from: {...chop}, start, end, row, heading, dir, half, exitTheta,
        warn, pass, speed: (end - start) / pass, head: start, hit: false, nextSpark: 0};
      sawT = lerp(...SAW.every, k2());
      sawLane.visible = true; sawLane.position.set((start + end) / 2, .082, row);
      sawLane.rotation.y = -heading; sawLane.scale.set(Math.abs(end - start), half, 1);
      sawLane.material.opacity = .85;
      flight.saw = .24; rotorT = 0; play('helisawwarn');
    }
    function hideSawLane() {
      sawLane.visible = sawCut.visible = false;
      floorOut('boss-saw');
    }
    function clearSaw() {
      saw = null; hideSawLane(); flight.saw = flight.tilt = 0;
    }
    function cutDeck(a, previous) {
      const left = Math.min(a.start, a.end), right = Math.max(a.start, a.end);
      const x0 = Math.max(left, a.head - SAW.bite), x1 = Math.min(right, a.head + SAW.bite);
      sawCut.visible = true; sawCut.position.set((x0 + x1) / 2, .091, a.row); sawCut.scale.set(x1 - x0, a.half, 1);
      const lo = Math.max(left, Math.min(previous, a.head) - SAW.bite), hi = Math.min(right, Math.max(previous, a.head) + SAW.bite);
      const clips = (x, y, r = 0) => x + r >= lo && x - r <= hi && Math.abs(y - a.row) <= a.half + r;
      if (!a.hit && clips(player.x, player.y)) {
        a.hit = true;
        hurtSanta(lerp(...SAW.damage, k2()), 'buzzsaw');
      }
      for (const c of crates) if (c.up && clips(c.x, c.y, CRATES.size / 2)) {
        breakCrate(c, 'saw'); floorFlash(c.x, c.y, SAW_COLOR, 2.6, .28, 1.1);
      }
      floorLight('boss-saw', a.head, a.row, SAW_COLOR, a.half + .8, 1.1 + .36 * Math.sin(a.t * 53));
      if (a.t < a.nextSpark) return;
      a.nextSpark += .067;
      scatter(a.head, a.row, .08, 6, 4);
      for (let i = -1; i <= 1; i++) spark(a.head, .12, a.row + i * a.half * .66, -a.dir * (2 + Math.random() * 3),
        1.4 + Math.random() * 2, i * 2.6, .22 + Math.random() * .18, .44, i === 0 ? 0xfff1c2 : SAW_COLOR);
    }
    function updateSaw(dt) {
      const a = saw, entry = a.start - a.dir * SAW.reach;
      a.t += dt;
      if (a.phase === 'warn') {
        const k = Math.min(1, a.t / a.warn), move = smooth(0, 1, k), dive = smooth(.22, 1, k);
        // Reach the first mark already travelling at sweep speed.
        chop.x = lerp(a.from.x, entry, move) - a.speed * a.warn * k * k * (1 - k);
        chop.y = lerp(a.from.y, a.row, move);
        chop.h = lerp(a.from.h, SAW.height, dive) + .67 * Math.sin(Math.PI * k);
        chop.heading = a.from.heading + wrap(a.heading - a.from.heading) * move;
        flight.saw = .24 + .66 * k; flight.tilt = SAW.tilt * dive;
        sawLane.material.opacity = .71 + .18 * Math.sin(a.t * (11 + 5 * k));
        poseChopper(dt, -.18 * a.dir * Math.sin(k * Math.PI), SAW.pitch * dive, .55 * (1 - k));
        if (k > .5 && a.t >= a.nextSpark) {
          a.nextSpark = a.t + .092;
          bladeTip.set(-.12 + 2.8 * Math.cos(flight.tilt), 1.93 + 2.8 * Math.sin(flight.tilt), .55 * Math.sin(clock * 65))
            .applyQuaternion(chopper.quaternion).add(chopper.position);
          spark(bladeTip.x, bladeTip.y, bladeTip.z, -a.dir * 2, -.35, Math.sin(clock * 35) * 6, .24, .36, 0xffdd8a);
        }
        if (k >= 1) {
          a.phase = 'sweep'; a.t -= a.warn; a.nextSpark = 0; sawLane.material.opacity = .48;
          play('helisawpass');
        }
        return;
      }
      if (a.phase === 'sweep') {
        const previous = a.head;
        a.head = lerp(a.start, a.end, a.t / a.pass);
        chop.x = a.head - a.dir * SAW.reach; chop.y = a.row; chop.h = SAW.height;
        chop.heading = a.heading;
        flight.saw = 1; flight.tilt = SAW.tilt;
        poseChopper(dt, 0, SAW.pitch, 0);
        cutDeck(a, previous);
        if (a.t >= a.pass) { if (!a.hit) window.Port3D?.play?.quip?.('bossDodge'); a.phase = 'recover'; a.t -= a.pass; hideSawLane(); }
        return;
      }
      const k = Math.min(1, a.t / SAW.recover), e = smooth(0, 1, k);
      theta = a.exitTheta + CHOPPER.speed * a.t;
      const to = chopAt(theta);
      chop.x = lerp(a.end - a.dir * SAW.reach, to.x, e) + a.speed * SAW.recover * k * (1 - k) ** 2;
      chop.y = lerp(a.row, to.y, e); chop.h = lerp(SAW.height, to.h, 1 - (1 - k) ** 2);
      chop.heading = a.heading + wrap(to.heading - a.heading) * e;
      flight.saw = (1 - k) ** 2; flight.tilt = SAW.tilt * (1 - e);
      poseChopper(dt, orbitBank() * e, lerp(SAW.pitch, -.15, e) + .44 * Math.sin(Math.PI * k), e);
      if (k >= 1) {
        clearSaw();
        // Cooldowns can run while the blades are out. Allow a beat to reposition before the next tell.
        const gunGap = chopHits < CHOPPER.guns.overlapAt ? CHOPPER.rocket.charge : .45;
        rocketT = Math.max(rocketT, SAW.clear); gunT = Math.max(gunT, SAW.clear + gunGap);
      }
    }

    // Santa's grenade reached the charging rocket.
    function intercept(P) {
      rocket = null; podGlow.material.opacity = 0; rocketMesh.visible = false; hideDecals();
      play('rocketstop'); fireball(P.x, P.y, P.h, 2.7); wobble = kick = 1;
      floorOut('boss-rocket'); floorFlash(P.x, P.y, 0xffb050, 4.2, .55, 1.05); floorFlash(P.x, P.y, 0xfff0c0, 1.8, .3, .8);   // the air burst lights the deck under the chopper
      for (let i = 0; i < 5; i++) smoke(P.x + (Math.random() - .5), P.y + (Math.random() - .5), P.h, 1.3);
      for (let i = 0; i < 12; i++) spark(P.x, P.h, P.y, (Math.random() - .5) * 9, Math.random() * 3,
        (Math.random() - .5) * 9, .25 + Math.random() * .48, .38, i % 3 === 0 ? 0xfff2c4 : SAW_COLOR);
      // Task 192 (Jamie): the cancel IS the hit. One of five, every time; no open / closed pairing.
      chopHits++; armourAt = clock;
      rocketT = lerp(CHOPPER.rocket.every[0], CHOPPER.rocket.every[1], k2());
      slow(CHOPPER.slowmo, CHOPPER.push); play('helihit');
      // HITFX: white-hot chopper, shock rings, HIT! over it, a screen blink and the jolt
      chopFlash = HITFX.flash; screenFlash = HITFX.screen; shockAt(P.x, P.h, P.y); jolt();
      fireball(chop.x, chop.y, chop.h, 2.2, 0xfff4d8);
      for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; spark(chop.x, chop.h, chop.y, Math.cos(a) * 7, 1.5 + Math.random() * 2, Math.sin(a) * 7, .35 + Math.random() * .2, .5, i % 2 ? 0xffffff : 0xffc860); }
      emit('boss:rocket_cancel', chopHits); emit('boss:chopper_hit', chopHits);
      const last = chopHits >= CHOPPER.hits;
      chopLabel(last ? 'CHOPPER DOWN!' : chopHits === CHOPPER.hits - 1 ? 'HIT! ONE MORE!' : 'HIT! ' + chopHits + '/' + CHOPPER.hits, last ? '#ffe08a' : '#fff2c4', HITFX.labelSize, HITFX.label);
      if (last) { winPart2(); return; }
      pop('ROCKET STOPPED ' + chopHits + '/' + CHOPPER.hits, '#8ef', 1.3);
    }
    function winPart2() {
      clearChopperAttacks();
      emit('boss:part2_won');
      state = 'crash'; stateT = 0;
      chop.from = {...chop};
      pop('CHOPPER DOWN!', '#ffe08a', 1.6);
    }
    function hideDecals() { podRing.visible = podFill.visible = reticle.visible = reticleIn.visible = false; }
    function clearChopperAttacks() {
      rocket = null; lines = []; sawT = 0;
      rocketMesh.visible = false; podGlow.material.opacity = 0; tracers.visible = false;
      for (const {m, id} of stripes) { m.visible = false; floorOut(id); }
      flight.gun = flight.rocket = 0;
      hideDecals(); clearSaw(); floorOut('boss-rocket');
      play('rocketstop');
    }
    function orbitBank() {
      const [rx, ry] = CHOPPER.radius;
      const turn = rx * ry / ((rx * Math.sin(theta)) ** 2 + (ry * Math.cos(theta)) ** 2);
      return .16 * turn;
    }
    function updateDownwash(dt) {
      const low = (1 - smooth(SKIDS, 3.9, chop.h)) * Math.min(1, spin), next = washT + dt;
      for (const {m, offset} of downwash) {
        m.visible = low > .07;
        if (!m.visible) continue;
        const k = (next * 1.7 + offset) % 1;
        m.position.set(chop.x, .048, chop.y); m.scale.setScalar(lerp(1.45, 5, k));
        m.material.opacity = .47 * low * Math.sin(Math.PI * k);
      }
      if (low > .55 && Math.floor(next * 9) > Math.floor(washT * 9)) {
        const a = next * 20;
        scatter(chop.x + Math.cos(a) * 2, chop.y + Math.sin(a) * 2, .07, 3, 1.45);
      }
      washT = next;
    }
    const exhaustAt = new THREE.Vector3();
    function updateExhaust(dt) {
      if (!chopHits || (exhaustT -= dt) > 0) return;
      const wear = chopHits / CHOPPER.hits, c = Math.cos(chop.heading), s = Math.sin(chop.heading);
      exhaustT = lerp(.46, .079, wear);
      exhaustAt.set(-1.66, .9, .43).applyQuaternion(chopper.quaternion).add(chopper.position);
      smoke(exhaustAt.x, exhaustAt.z, exhaustAt.y, lerp(.52, 1.64, wear), -c * wear, -s * wear);
      if (chopHits >= 2) spark(exhaustAt.x, exhaustAt.y, exhaustAt.z, -c * 3 - s, 1.9 + Math.random(), -s * 3 + c,
        lerp(.26, .62, wear), lerp(.26, .45, wear), chopHits > 3 ? 0xff6b26 : 0xffbe60);
    }
    function poseChopper(dt, bank, pitch, light) {
      const gain = 1 - Math.exp(-dt * (wobble > .5 ? 15 : 9)), wear = chopHits / CHOPPER.hits;
      const rock = Math.sin(clock * 13) * wobble, drift = Math.sin(clock * 5.2) * wear * wear;
      chopper.visible = shadow.visible = true; chopper.position.set(chop.x, chop.h, chop.y);
      chopper.rotation.set(lerp(chopper.rotation.x, bank + .34 * rock + .19 * drift, gain), -chop.heading,
        lerp(chopper.rotation.z, pitch + .32 * kick + .17 * wobble - .14 * rock, gain));
      shadow.position.set(chop.x, .05, chop.y); shadow.scale.setScalar(.65 + chop.h * .088);
      shadow.material.opacity = lerp(.45, .24, chop.h / 7);
      const dip = Math.sin(clock * 21) + .55 * Math.sin(clock * 38) > .45;
      aimSearchlight(light * (1 - wear * (dip ? .98 : .37)));
      flight.damage = wear;
      model.update(dt, spin, flight);
      updateDownwash(dt); updateExhaust(dt);
      if ((rotorT -= dt) <= 0) {
        const range = dist(player.x, player.y, chop.x, chop.y);
        play('heliMotor', spin, lerp(1, .35, range / 23), wear, flight.saw);
        rotorT = .075;
      }
      wobble = Math.max(0, wobble - dt * 1.6); kick *= Math.exp(-dt * 10);
      flight.gun *= Math.exp(-dt * 26); flight.rocket *= Math.exp(-dt * 11);
    }
    function updateChopper(dt) {
      stateT += dt; hide();
      if (state === 'takeoff') {
        const k = Math.min(1, stateT / CHOPPER.takeoff), to = chopAt(theta0);
        const lift = smooth(.17, .9, k), move = smooth(.36, 1, k);
        spin = smooth(0, .64, k);
        chop.x = lerp(pad.x, to.x, move); chop.y = lerp(pad.y, to.y, move); chop.h = lerp(SKIDS, to.h, lift);
        chop.heading = Math.PI + wrap(to.heading - Math.PI) * smooth(.29, 1, k);
        poseChopper(dt, orbitBank() * move + .15 * Math.sin(move * Math.PI), .16 * Math.sin(lift * Math.PI) - .15 * move, .3 + .55 * lift);
        if (k >= 1) { state = 'orbit'; stateT = 0; }
        return;
      }
      if (saw) {
        rocketT -= dt; gunT -= dt;
        spin = 1 + .21 * flight.saw;
        updateSaw(dt);
        return;
      }
      theta += CHOPPER.speed * dt;
      Object.assign(chop, chopAt(theta));
      spin = 1;
      // Finish any rocket flight and gun sweep, then give the saw its own window. A rocket charge is never cut short.
      const nextSaw = (sawT -= dt) <= 0 && !rocket && wobble < .2;
      updateGuns(dt, !nextSaw);
      if (nextSaw) { if (!lines.length) startSaw(); }
      else updateRocket(dt);
      poseChopper(dt, orbitBank(), -.15 + .065 * Math.cos(theta * 2 + 1), .83);
    }
    function updateCrash(dt) {
      stateT += dt; hide();
      if (!chop.landed) {
        const k = Math.min(1, stateT / (CHOPPER.crash - .45)), f = chop.from;
        const slide = smooth(0, 1, k), drift = 3.3 * Math.sin(k * Math.PI) * (1 - k);
        chop.x = lerp(f.x, pad.x, slide) + Math.cos(f.heading) * drift;
        chop.y = lerp(f.y, pad.y, slide) + Math.sin(f.heading) * drift;
        chop.h = lerp(f.h, SKIDS, k * k) + .75 * Math.sin(k * Math.PI);
        chop.heading = f.heading + 2 * Math.PI * (k + .27 * Math.sin(k * Math.PI));
        spin = lerp(1, .09, k);
        poseChopper(dt, .12 + .52 * Math.sin(k * Math.PI), -.07 + .47 * Math.sin(k * 4.1), .65 * (1 - k));
        if (k < 1) return;
        chop.landed = true;
        play('heliMotorStop'); play('helicrash'); rotorT = spin = 0;
        fireball(pad.x, pad.y, 1.1, 4.8); fireball(pad.x - 1.2, pad.y + .6, 1.8, 2.6, 0xffeacc);
        scatter(pad.x, pad.y, .6, 42, 5);
        if (window.PortOverlays) PortOverlays.boom(pad.x, pad.y, .45, 3.6);
        for (const {m} of downwash) m.visible = false;
        model.update(0, 0, flight); aimSearchlight(0);
      }
      // A beat for the impact to read before the Yachtmaster drops and the Part 3 card comes up.
      if (stateT < CHOPPER.crash) return;
      state = 'down';
      let at = [pad.x - 2.2, pad.y + 1.5];
      for (const [dx, dy] of [[-2.2, 1.5], [-2.5, 0], [0, 2.5], [2.5, 0], [0, -2.5], [-3, 2.5]]) if (world3d.canOccupy(pad.x + dx, pad.y + dy, .35)) { at = [pad.x + dx, pad.y + dy]; break; }
      Object.assign(g, {offstage: false, dormant: false, waiting: false, invuln: false, x: at[0], y: at[1], stagger: 0});
      combat.hit(g, 99999, null);
    }

    // =====================================================================================================
    // per frame
    // =====================================================================================================
    // Playtest 7 (delayed deaths on the sun deck): his fight only hurts Santa in his fight. A spear, a grenade, a gun run or a
    // rocket still out when the game has left the finale (a load, a stairs run, a Doom Room's own first person) does nothing.
    let modeNow = 'sneak', stuckT = 0;
    function hurtSanta(...args) {
      if (modeNow !== 'finale' || window.Port3D?.doom?.active) return;
      world.hurtPlayer(...args);
    }
    // Playtest 7: the finale must fire. t_sun_deck already in the triggered set while the game is still in the sneak (and
    // nothing is queued to turn it, no call playing) with Santa standing in it: it is let go, so index.html's trigger loop
    // fires it again (checkpoint, the call, pendingFinale, the beat), rather than leave him on a quiet deck for good.
    function watchFinale(dt, mode) {
      const fin = def.finale, P3 = window.Port3D, trig = fin && (def.triggers || []).find(t => t.id === fin.trigger);
      const stuck = trig && P3 && P3.triggered && mode === 'sneak' && P3.triggered.has(fin.trigger) && !flags.has(fin.until || 'boss_down') &&
        !Stealth.isDown(g) && !(window.Elfcom && Elfcom.active) && !(P3.doom && P3.doom.active) && !P3.beat &&
        player.x >= trig.x && player.y >= trig.y && player.x < trig.x + trig.w && player.y < trig.y + trig.h;
      stuckT = stuck ? stuckT + dt : 0;
      if (stuckT < FINALE_WATCH) return;
      stuckT = 0;
      P3.triggered.delete(fin.trigger);
      console.warn('boss.js: ' + fin.trigger + ' was spent with the game still in the sneak; firing it again');
    }
    function update(dt, mode, paused) {
      modeNow = mode;
      const real = performance.now(), rdt = Math.min(.1, (real - lastReal) / 1000); lastReal = real;
      // the cameras: the overhead one sees more deck during the fight; a scored hit pushes in and back out, in real time
      const rig = opts.cameraRig, over = overhead();
      if (rig) {
        push = Math.max(0, push - rdt);
        const curve = push > 0 ? Math.sin(Math.min(1, push / PUSH.time) * Math.PI) : 0;
        const fov = fpFov - (over ? 0 : PUSH.fov * curve);
        if (rig.firstPerson.fov !== fov) { rig.firstPerson.fov = fov; rig.firstPerson.updateProjectionMatrix(); }
        const want = !over || state === 'down' ? 1 : VIEW.zoom[part() === 2 ? 1 : 0];
        zoomNow += (want - zoomNow) * Math.min(1, rdt * 2.5); if (Math.abs(want - zoomNow) < .003) zoomNow = want;
        const zoom = zoomNow * (1 + (over ? PUSH.zoom * curve : 0));
        if (rig.overhead.zoom !== zoom) { rig.overhead.zoom = zoom; rig.overhead.updateProjectionMatrix(); }
      }
      timingBox = null;
      if (!paused) {
        moveX = player.x - lastSantaX; moveY = player.y - lastSantaY;
        lastSantaX = player.x; lastSantaY = player.y;
      }
      const fight = over && fighting();
      drawBat(over, dt, paused);
      aimLine.visible = fight && !paused;
      // task 192: the throw's reticle on the deck: the range ring round Santa, the landing spot under the cursor
      if (bossCharge && (paused || mode !== 'finale' || !fighting() || state === 'crash' || bossCharge.phase !== part())) cancelCharge();
      const p2 = part() === 2, held = heldTime(), profile = throwProfile(held);
      const T = fight && !paused && state !== 'crash' && state !== 'fall' ? throwTarget(profile) : null, has = (combat.ammo.grenade || 0) > 0;
      if (profile.held) {
        const f = flightPlan(profile), t = f.air, drop = .5 * GRENADE.gravity * t * t;
        preview.show(f.sx, f.sh, f.sy, f.sx + f.vx * t, f.sh + f.vh * t - drop, f.sy + f.vy * t, drop / 4, p2 ? profile.speed / POWER.boost : held / .65, f.assisted);
      }
      const showAim = !!T && (p2 || has);
      rangeRing.visible = showAim && p2 && !bossCharge; aimRing.visible = aimDot.visible = showAim && !bossCharge;
      if (showAim) {
        rangeRing.position.set(player.x, .045, player.y); rangeRing.material.opacity = T.clamped ? .7 : .4;
        const at = T.lock ? {x: chop.x, y: chop.y} : T, c = !has ? 0xff5a4a : T.lock ? 0xffd24a : T.clamped ? 0xffa030 : LOOK.santa;
        aimRing.position.set(at.x, .078, at.y); aimDot.position.set(at.x, .078, at.y);
        aimRing.material.color.setHex(c); aimDot.material.color.setHex(c); rangeRing.material.color.setHex(T.clamped ? 0xffa030 : LOOK.santa);
        aimRing.scale.setScalar(T.lock ? 4 + .3 * Math.sin(lastReal / 60) : 1.35 + .1 * Math.sin(lastReal / 120)); aimDot.scale.setScalar(1.35);
      }
      aimNow = showAim ? {...T, shown: true} : T;
      if (fight) {
        aimLine.position.set(player.x + Math.cos(player.angle) * 2.3, VIEW.aimH, player.y + Math.sin(player.angle) * 2.3); aimLine.rotation.y = -player.angle;
      }
      if (paused) {
        if (rotorT > 0) { play('heliMotorStop'); rotorT = 0; }
        return;
      }
      watchFinale(dt, mode);
      if (mode !== 'finale' && (spears.length || nades.length)) { clearSpears(); clearNades(); }   // nothing of his left in the air once it's over
      clock += dt; tossT = Math.max(0, tossT - dt); recovery = Math.max(0, recovery - dt);
      if (chopperFight() && !(combat.ammo.grenade > 0)) {
        refillT += dt;
        if (refillT >= GRENADE.refill) {
          combat.ammo.grenade = GRENADE.reserve; refillT = 0;
          pop('+' + GRENADE.reserve + ' BELT REFILL', '#8aff70', 1);
          play('intel');
        }
      } else refillT = 0;
      if (call && (call.t -= dt) <= 0) call = null;
      tauntTick(dt);
      updateFx(dt); updateCrates(dt); updateSpears(dt); updateNades(dt); updateGunFly(dt);
      if (state === 'down') { if (chopper.visible && Math.random() < dt * 5) smoke(pad.x, pad.y, 1.2, 1.6); return; }
      if (Stealth.isDown(g)) { quiet(); state = 'down'; return; }   // put down some other way (a test link)
      if (state === 'idle') {
        if (mode === 'finale' && onStage()) startPart1();
        return;
      }
      if (state === 'opener') updateGun(dt);
      else if (state === 'tennis') { g.invuln = true; poke(dt); updateThrows(dt); strafe(dt); }
      else if (state === 'fall') { stateT += dt; g.invuln = true; g.stagger = Math.max(g.stagger || 0, .05); if (stateT >= TENNIS.fall) getUp(); }
      else if (state === 'run') {
        stateT += dt; g.invuln = true;
        // stalled on the way (no path, a crate, Santa in the way): aboard now, not when runMax runs out
        if (!runAt || dist(g.x, g.y, runAt.x, runAt.y) > CHOPPER.stuckMove) { runAt = {x: g.x, y: g.y}; runStuck = 0; } else runStuck += dt;
        if (dist(g.x, g.y, pad.x, pad.y) < 1.3 || stateT > CHOPPER.runMax || runStuck >= CHOPPER.stuck) takeOff(true);
      }
      else if (state === 'takeoff' || state === 'orbit') updateChopper(dt);
      else if (state === 'crash') updateCrash(dt);
    }
    // everything of the fight's off the deck (not the crates)
    function quiet() {
      cancelCharge(); timingResult = timingBox = batPose = null; batAnim = BAT.time; recovery = refillT = 0;
      batArc.visible = santaGun.visible = false;
      clearSpears(); clearNades(); clearPickups();
      gunFly = null; gun.visible = false; floorOut('boss-fuse');
      clearChopperAttacks();
      if (chopper.visible) {
        chopper.visible = shadow.visible = false; aimSearchlight(0);
        for (const {m} of downwash) m.visible = false;
        for (const {s} of [...booms, ...puffs]) { root.remove(s); s.material.dispose(); }
        booms = []; puffs = []; shards = []; clearSparks();
      }
      play('heliMotorStop'); rotorT = spin = 0;
    }
    // Every way back (a death, a checkpoint, a load). Part 2 restarts at take-off if its flag is in the restored
    // snapshot; otherwise the whole fight restarts from the harpoon gun. Down, he stays down.
    function reset() {
      call = null;
      if (Stealth.isDown(g)) {
        if (chopper.visible && state !== 'down') { quiet(); state = 'down'; }
        return;
      }
      quiet(); push = 0; calm();
      for (const c of crates) standCrate(c, true);
      hits = 0; chopHits = 0; dropN = 0; throwT = 0; said.clear(); tauntT = 0; lastHp = null; barLag = 1; armourAt = -9;
      chopFlash = 0; screenFlash = 0; hitLabel = null; if (flashMats) flashChopper(0); for (const sh of shocks) { sh.t = 9; sh.m.visible = false; }   // Playtest 2: HITFX off
      moveTo = null; wantMove = false; pokeT = POKE.first; pokeAim = 0; campAt = null; campT = 0; runAt = null; runStuck = 0;
      combat.ammo.grenade = 0;
      if (flags.has('boss_part2')) { takeOff(false); return; }
      state = 'idle';
      Object.assign(g, {invuln: false, attack: HOLD, x: home.x, y: home.y, angle: home.angle, stagger: 0});
      if (!g.dormant && !g.waiting && !g.offstage) Stealth.engage(g, player);
    }

    // What to do now, for fps.js's gold chevron: where to look, and a label of two or three words (or none: the chevron
    // alone). fps.js draws no sentences; which key does what is its own strip's business.
    function guide() {
      if (state === 'opener') return {text: 'SHOOT HIS GUN', target: g, color: '#ff8a5a'};
      if (state === 'tennis') return {text: 'BAT THEM BACK', target: g, color: '#ff5a4a'};
      if (state === 'fall' || state === 'run') return {text: '', target: g, color: '#ffe08a'};
      if (state === 'takeoff' || state === 'orbit') {
        const t = {x: chop.x, y: chop.y, h: chop.h + 1.2};
        if (saw && saw.phase !== 'recover') return {text: 'DODGE THE BLADES', target: t, color: '#ffce73'};
        if (!(combat.ammo.grenade > 0)) {
          const p = pickups.find(q => q.kind === 'grenade');
          return {text: p ? 'GRAB GRENADES' : 'BELT REFILL', target: p || t, color: '#f93'};
        }
        return {text: 'GRENADE THE ROCKET', target: t, color: '#ff8a5a'};
      }
      if (state === 'crash') return {text: '', target: {x: pad.x, y: pad.y}, color: '#ffe08a'};
      return null;
    }

    // ---- the HUD. Nothing of it sits in the middle of the screen (the pip box, its title and the line of words under it
    // came down over the fight): each target carries its own bar, in the world, where the player is already looking.
    //   PART 1   over the Yachtmaster's head, a slim crimson bar: a seventh a hit, a pale chip draining after each one;
    //            while he has the harpoon gun, a thin strip under it for the gun itself (HARPOON.gunHp)
    //   PART 2   over the chopper's rotor, an armour bar: a segment for each hit still to land. While a rocket charges
    //            the strip under it fills, and the segment a grenade would take now beats amber
    //   Santa's throw, while it is held: a slim bar under him (first person: under the crosshair)
    //   his calls (pop()): a word or two over his head, small, for a moment
    //   bottom right, from above: a small dark pill, a pip a grenade. No keys, no hints.
    // Sizes are CSS px, as the page's own health bar is: index.html lays the 1600-wide canvas out to fit the window, so
    // anything sized on the canvas shrinks with it. up: tiles above the deck (him), above the chopper's middle (it).
    // The page's own THROW POWER plate (index.html's throwMeter, a box low in the middle of the screen) is not fed from
    // here any more: it reads `chargeThrow`, which is null now, and the held throw is `charge` and the bar under Santa.
    const HUD = {
      boss: {w: 96, h: 7, up: 2.25, upFp: 2.85, tag: 'YACHTMASTER'},   // upFp: first person, where Luke's sheet has his top hat on
      chopper: {w: 116, h: 8, up: 2.45, tag: 'CHOPPER'},
      strip: 3, tagSize: 8, gold: 'rgba(230,204,145,.85)', back: 'rgba(12,7,11,.88)', cream: '#f2e6c4', amber: '#ffb050',
      pill: {h: 18, pip: 3, step: 9, margin: 10},
      call: {size: 11, up: 2.7, rise: 9},
    };
    const cssPx = canvas => { const shown = Math.min(innerWidth, innerHeight * 16 / 9); return shown > 0 ? Math.max(.5, canvas.width / shown) : 1; };
    const pv = new THREE.Vector3();
    // A point in the world on the HUD canvas, or null: behind the camera (pv.z > 1; past its far plane too) or more than
    // `slack` of the screen off an edge. A bar is drawn for something that is there to be seen, never parked at an edge
    // for something that is not: fps.js's chevron says which way that is.
    function onScreen(camera, x, hh, z, w, h, slack = .08) {
      pv.set(x, hh, z).project(camera);
      if (!Number.isFinite(pv.x + pv.y + pv.z) || pv.z > 1 || Math.abs(pv.x) > 1 + slack || Math.abs(pv.y) > 1 + slack) return null;
      return {x: (pv.x + 1) / 2 * w, y: (1 - pv.y) / 2 * h};
    }
    // A bar's plate, the middle of its bottom edge wanted at s (canvas px). It is held on the canvas, and under whatever
    // of the page's own HUD it would lie on (hud.js domBoxes: the health bar and its portrait, the minimap, the floor's
    // name, the phase). Draws the dark backing, the gold hairline round it and the tag over its left end; returns the
    // inside, for the fill. below: canvas px to keep free under it (a strip).
    function plate(ctx, w, h, u, s, B, tag, tagColor, below) {
      const ln = Math.ceil(u), bw = Math.round(B.w * u), bh = Math.round(B.h * u), ts = Math.round(HUD.tagSize * u), m = Math.round(6 * u);
      const over = ts + ln * 4, under = below + ln * 2;
      const x = Math.round(Math.max(m, Math.min(w - m - bw, s.x - bw / 2)));
      let y = Math.round(Math.max(m + over, Math.min(h - m - bh - under, s.y - bh)));
      const dom = window.PortHud && PortHud.domBoxes ? PortHud.domBoxes(ctx.canvas) : {};
      for (const b of [dom.hp, dom.minimap, dom.title, dom.state]) if (b && x < b.x + b.w && x + bw > b.x && y - over < b.y + b.h && y + bh + under > b.y) y = Math.round(b.y + b.h + m + over);
      ctx.fillStyle = 'rgba(0,0,0,.5)'; ctx.fillRect(x - ln * 2, y - ln * 2, bw + ln * 4, bh + ln * 4);   // a dark edge: the hairline reads on a pale deck
      ctx.fillStyle = HUD.gold; ctx.fillRect(x - ln, y - ln, bw + ln * 2, bh + ln * 2);
      ctx.fillStyle = HUD.back; ctx.fillRect(x, y, bw, bh);
      ctx.font = `bold ${ts}px monospace`; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = '#000'; ctx.fillText(tag, x, y - ln * 3 + ln); ctx.fillStyle = tagColor; ctx.fillText(tag, x - ln, y - ln * 3);
      return {x, y, w: bw, h: bh, ln};
    }
    const crimson = (ctx, b) => { const gr = ctx.createLinearGradient(0, b.y, 0, b.y + b.h); gr.addColorStop(0, '#ff5a6c'); gr.addColorStop(.45, '#e0203c'); gr.addColorStop(1, '#9c0c22'); return gr; };
    // The thin strip under a plate: n cells, `lit` of them (a part of one too) in `color`.
    function strip(ctx, u, b, n, lit, color) {
      const sh = Math.round(HUD.strip * u), y = b.y + b.h + b.ln * 2, gap = n > 1 ? b.ln : 0, cw = (b.w - gap * (n - 1)) / n;
      ctx.fillStyle = HUD.back; ctx.fillRect(b.x - b.ln, y, b.w + b.ln * 2, sh + b.ln);
      for (let i = 0; i < n; i++) {
        const x0 = b.x + Math.round(i * (cw + gap)), x1 = i === n - 1 ? b.x + b.w : b.x + Math.round(i * (cw + gap) + cw), k = Math.max(0, Math.min(1, lit - i));
        ctx.fillStyle = 'rgba(255,255,255,.1)'; ctx.fillRect(x0, y, x1 - x0, sh);
        if (k > 0) { ctx.fillStyle = color; ctx.fillRect(x0, y, Math.round((x1 - x0) * k), sh); }
      }
    }
    // Small words with a hard shadow, centred on x.
    function word(ctx, u, text, color, x, y, size, alpha = 1) {
      const ln = Math.ceil(u);
      ctx.font = `bold ${Math.round(size * u)}px monospace`; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.globalAlpha = alpha;
      ctx.fillStyle = '#000'; ctx.fillText(text, x + ln, y + ln); ctx.fillStyle = color; ctx.fillText(text, x, y);
      ctx.globalAlpha = 1;
    }
    function lockTiming(meter, label, color, lob = null) {
      timingResult = {...meter, label, color, lob, hint: '', until: performance.now() / 1000 + TIMING.hold, phase: part()};
    }
    function drawTiming(ctx, w, h, u, now, camera) {
      const feedback = timingResult?.phase === part() && (timingResult.until > now || recovery > 0) ? timingResult : null;
      const n = state === 'tennis' ? incomingLob() : null;
      const live = n && (inBatReach(n) || closingOnLob(n));
      const left = n ? n.dur - n.t : Infinity;
      // The next lob in a double throw takes over once Santa can swing again.
      const next = live && feedback && n !== feedback.lob && recovery <= 0 && left <= TENNIS.window + .1;
      let meter = bossCharge && part() === 2 ? powerMeter(heldTime())
        : (!next && feedback) || (live ? swingMeter(n, left) : null);
      if (!meter) return;
      if (recovery > 0) meter = {...meter, hint: 'RECOVERING'};
      const dom = window.PortHud?.domBoxes?.(ctx.canvas) || {};
      const target = part() === 2 ? chop : g;
      const head = onScreen(camera, target.x, part() === 2 ? chop.h + 1.6 : 3.2, target.y, w, h, .3);
      const body = onScreen(camera, target.x, part() === 2 ? chop.h : 1.1, target.y, w, h, .3);
      const avoid = [dom.hp, dom.minimap, window.Port3D?.shooter?.guideBox];
      if (body && head) {
        const rx = (part() === 2 ? 140 : 75) * u, y = Math.min(body.y, head.y) - 34 * u;
        avoid.push({x: Math.min(body.x, head.x) - rx, y, w: Math.abs(body.x - head.x) + 2 * rx, h: Math.abs(body.y - head.y) + 88 * u});
      }
      if (!overhead()) avoid.push({x: 0, y: h * .84, w, h: h * .16});
      timingBox = drawTimingMeter(ctx, w, h, meter, now, avoid);
    }
    function draw(ctx, w, h, camera) {
      const u = cssPx(ctx.canvas), ln = Math.ceil(u), fs = Math.max(12, Math.floor(h / 28)), over = overhead();
      const now = performance.now() / 1000, rdt = Math.min(.1, Math.max(0, now - barAt)); barAt = now;
      const aimY = h * .44;   // first person: fps.js's crosshair
      ctx.save();
      if (call) {   // (his last words outlast the fight by a moment)
        const s = over ? onScreen(camera, player.x, HUD.call.up, player.y, w, h) : null, k = 1 - call.t / call.life;
        word(ctx, u, call.text, call.color, s ? Math.max(40 * u, Math.min(w - 40 * u, s.x)) : w / 2, (s ? Math.max(30 * u, s.y) : aimY - 30 * u) - HUD.call.rise * u * k, HUD.call.size, Math.min(1, call.t * 4));
      }
      // HITFX: the screen blinks on a cancel, and HIT! n/5 bursts over the chopper (where the eye already is)
      if (screenFlash > 0) {
        screenFlash = Math.max(0, screenFlash - rdt);
        ctx.globalAlpha = .28 * screenFlash / HITFX.screen; ctx.fillStyle = '#fff4dc'; ctx.fillRect(0, 0, w, h); ctx.globalAlpha = 1;
      }
      if (hitLabel && chopper.visible) {
        const s = over ? onScreen(camera, chop.x, chop.h + 1.6, chop.y, w, h) : null, k = 1 - hitLabel.t / hitLabel.life;
        const pop1 = k < .12 ? 1.6 - 4.5 * k : 1 + .06 * Math.sin(k * 30) * (1 - k);   // slams in big, settles with a shiver
        const x = s ? Math.max(80 * u, Math.min(w - 80 * u, s.x)) : w / 2, y = (s ? Math.max(40 * u, Math.min(h - 40 * u, s.y)) : h * .3) - 14 * u * k;
        word(ctx, u, hitLabel.text, hitLabel.color, x, y, hitLabel.size * pop1, Math.min(1, hitLabel.t * 3));
      }
      if (!fighting()) { ctx.restore(); return; }
      // PART 1: the Yachtmaster's bar, over his head
      if (part() === 1 && onStage()) {
        const s = onScreen(camera, g.x, over ? HUD.boss.up : HUD.boss.upFp, g.y, w, h), left = 1 - hits / TENNIS.hits, gunUp = state === 'opener' && !gunFly;
        barLag = left >= barLag ? left : Math.max(left, barLag - rdt * .55);
        if (s) {
          const b = plate(ctx, w, h, u, s, HUD.boss, HUD.boss.tag, HUD.cream, gunUp ? Math.round(HUD.strip * u) + ln * 2 : 0);
          ctx.fillStyle = '#ffe9c4'; ctx.fillRect(b.x, b.y, Math.round(b.w * barLag), b.h);
          ctx.fillStyle = crimson(ctx, b); ctx.fillRect(b.x, b.y, Math.round(b.w * left), b.h);
          ctx.fillStyle = 'rgba(12,7,11,.55)';   // a notch a hit
          for (let i = 1; i < TENNIS.hits; i++) ctx.fillRect(b.x + Math.round(b.w * i / TENNIS.hits) - Math.floor(ln / 2), b.y, ln, b.h);
          if (gunUp) strip(ctx, u, b, HARPOON.gunHp, gunHp, HUD.amber);   // the harpoon gun: a cell for each pellet it still takes
        }
      }
      // PART 2: the chopper's armour, with the active attack and its tell under it.
      const charging = !!rocket && rocket.state === 'charge', k = charging ? Math.min(1, rocket.t / CHOPPER.rocket.charge) : 0;
      const sawing = saw && saw.phase !== 'recover';
      if (part() === 2 && chopper.visible && state !== 'crash') {
        const s = onScreen(camera, chop.x, chop.h + HUD.chopper.up, chop.y, w, h);
        if (s) {
          const locked = charging && !!(aimNow && aimNow.lock), n = CHOPPER.hits, left = n - chopHits;
          const tag = sawing ? 'BUZZ SAW' : locked ? 'LOCKED' : charging ? 'ROCKET' : HUD.chopper.tag;
          const b = plate(ctx, w, h, u, s, HUD.chopper, tag, sawing ? '#ffce73' : locked ? '#ffd24a' : charging ? HUD.amber : HUD.cream, Math.round(HUD.strip * u) + ln * 2);
          const gap = Math.max(ln, Math.round(2 * u)), cw = (b.w - gap * (n - 1)) / n, lost = Math.max(0, 1 - (clock - armourAt) / .45), red = crimson(ctx, b);
          for (let i = 0; i < n; i++) {
            const x0 = b.x + Math.round(i * (cw + gap)), x1 = i === n - 1 ? b.x + b.w : b.x + Math.round(i * (cw + gap) + cw);
            const next = charging && i === left - 1 && Math.sin(clock * (10 + 18 * k)) > 0;   // the one a grenade takes now
            ctx.fillStyle = i < left ? (next ? HUD.amber : red) : 'rgba(255,255,255,.09)'; ctx.fillRect(x0, b.y, x1 - x0, b.h);
            if (i === left && lost > 0) { ctx.fillStyle = `rgba(255,244,214,${lost})`; ctx.fillRect(x0, b.y, x1 - x0, b.h); }   // the one just lost
            if (i < n - 1) { ctx.fillStyle = HUD.gold; ctx.fillRect(x1, b.y, gap, b.h); }   // the frame's own gold between the plates
          }
          if (charging) strip(ctx, u, b, 1, k, k > .75 ? '#ff4a3a' : HUD.amber);
          if (sawing) strip(ctx, u, b, 1, saw.phase === 'warn' ? saw.t / saw.warn : 1 - saw.t / saw.pass, '#ffce73');
        }
      }
      if (charging) {   // a ring closing on the pod, where the grenade has to go
        const P = podAt(0), s = onScreen(camera, P.x, P.h, P.y, w, h, 0);
        if (s) { ctx.beginPath(); ctx.arc(s.x, s.y, (26 - 13 * k) * u, 0, Math.PI * 2); ctx.lineWidth = 2 * u; ctx.strokeStyle = k > .75 ? '#ff4a3a' : '#ff8a3a'; ctx.stroke(); }
      }
      if (state === 'tennis') {
        for (const n of nades) {
          if (n.kind !== 'lob' || n.t < 0 || n.fumbled) continue;
          const left = n.dur - n.t, live = left <= TENNIS.window, s = onScreen(camera, n.x, n.h, n.y, w, h, .1);
          if (!s) continue;
          // a ring closing on the grenade: it reaches it as the window opens, then flashes gold
          const rr = fs * (1.1 + (live ? 0 : Math.min(3.2, (left - TENNIS.window) * 3.4)));
          ctx.beginPath(); ctx.arc(s.x, s.y, rr, 0, Math.PI * 2);
          ctx.lineWidth = live ? 6 : 3; ctx.strokeStyle = live ? (Math.sin(clock * 50) > 0 ? '#ffe08a' : '#fff') : 'rgba(255,255,255,.75)'; ctx.stroke();
          if (!live) { ctx.beginPath(); ctx.arc(s.x, s.y, fs * 1.1, 0, Math.PI * 2); ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,224,138,.6)'; ctx.stroke(); }
        }
      }
      drawTiming(ctx, w, h, u, now, camera);
      if (over) {
        // the cursor's crosshair, where Santa is aiming (chest height)
        if (player.aim) {
          const s = onScreen(camera, player.aim.x, VIEW.aimH, player.aim.y, w, h, .1);
          if (s) { ctx.strokeStyle = '#f5e8c8'; ctx.lineWidth = 2; ctx.beginPath();
            for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { ctx.moveTo(s.x + dx * 5, s.y + dy * 5); ctx.lineTo(s.x + dx * 13, s.y + dy * 13); }
            ctx.stroke(); }
        }
        // bottom right: the grenades, a pip each (first person has them in its status bar). Bottom left (VIEW.portrait)
        // is task 180's health portrait's.
        const n = combat.ammo.grenade || 0, P = HUD.pill, ph = Math.round(P.h * u), r = ph / 2, step = P.step * u;
        const pw = Math.round(r + 13 * u + (GRENADE.max - 1) * step + P.pip * u + r * .9), px = Math.round(w - pw - P.margin * u), py = Math.round(h - ph - P.margin * u);
        ctx.beginPath(); ctx.moveTo(px + r, py); ctx.lineTo(px + pw - r, py); ctx.arc(px + pw - r, py + r, r, -Math.PI / 2, Math.PI / 2);
        ctx.lineTo(px + r, py + ph); ctx.arc(px + r, py + r, r, Math.PI / 2, Math.PI * 1.5); ctx.closePath();
        ctx.fillStyle = 'rgba(6,10,20,.8)'; ctx.fill();
        ctx.lineWidth = ln; ctx.strokeStyle = n ? 'rgba(230,204,145,.4)' : (Math.sin(now * 9) > 0 ? '#ff6a5a' : 'rgba(255,106,90,.35)'); ctx.stroke();
        const gx = px + r + 2 * u, gy = py + r + 1.2 * u;   // the grenade: its body, its cap, its lever
        ctx.fillStyle = n ? '#9fe08a' : '#ff6a5a';
        ctx.beginPath(); ctx.arc(gx, gy, 3.9 * u, 0, Math.PI * 2); ctx.fill();
        ctx.fillRect(gx - 1.7 * u, gy - 6.6 * u, 3.4 * u, 3 * u); ctx.fillRect(gx + 1.2 * u, gy - 6.6 * u, 3 * u, 1.3 * u);
        for (let i = 0; i < GRENADE.max; i++) { ctx.beginPath(); ctx.arc(px + r + 13 * u + i * step, py + r, P.pip * u, 0, Math.PI * 2);
          ctx.fillStyle = i < n ? '#6fbf5a' : 'rgba(255,255,255,.15)'; ctx.fill(); }
      }
      ctx.restore();
    }

    // fps.js's pellets and presents can hit these (opts.targets): only the harpoon gun
    function targets() { return state === 'opener' && onStage() && !gunFly ? [gunTarget] : []; }
    // fps.js: the grenade count for the status bar and the strip, while the fight's on
    function hud() { return fighting() ? {grenades: combat.ammo.grenade || 0, part: part()} : null; }

    return {startCharge, cancelCharge, releaseCharge, get charge() { return bossCharge ? {power: heldPower()} : null; }, get chargeThrow() { return null; }, update, reset, draw, guide, hud, targets, swing, throwGrenade, lob() {}, chopAt, podAt, seenAt, landing, focus, groundAim, throwTarget,
      HARPOON, TENNIS, GRENADE, CHOPPER, CRATES, VIEW, LOOK, canMouseBat,
      get batPose() { return batPose; },
      // the view: 'overhead' (the default) or 'firstperson'; overhead is true while the fight is being played from above
      get view() { return view; }, set view(v) { if (v === 'overhead' || v === 'firstperson') view = v; }, get overhead() { return overhead(); },
      get zoom() { return zoomNow; }, get decals() { return {shadow: shadow.visible, podRing: podRing.visible, reticle: reticle.visible, aimLine: aimLine.visible, santaGun: santaGun.visible, rangeRing: rangeRing.visible, aimRing: aimRing.visible, aimAt: {x: aimRing.position.x, y: aimRing.position.z}, sawLane: sawLane.visible, sawCut: sawCut.visible}; },
      // task 192, read only: where a throw would land now, the last one that did, the trail's puffs, and what Luke's Yachtmaster is showing
      get aim() { return aimNow; }, get lastLanding() { return lastLanding; }, get trails() { return trails.length; }, get taunting() { return tauntT > 0; },
      // read only, for the HUD, waves.js and the self-test
      get state() { return state; }, get phase() { return part(); }, get fighting() { return fighting(); },
      get hits() { return hits; }, get chopperHits() { return chopHits; },
      get clip() { return clip; }, get reloading() { return reloadT > 0; }, get gunHp() { return gunHp; }, get spears() { return spears; },
      get grenades() { return nades; }, get rocket() { return rocket; }, get lines() { return lines; },
      get chopper() { return {...chop, visible: chopper.visible, spin, pitch: chopper.rotation.z, bank: chopper.rotation.x}; },
      get saw() {
        if (!saw) return null;
        const {phase, t, warn, pass, start, end, dir, row, half, head, hit} = saw;
        return {phase, t, warn, pass, start, end, dir, row, half, head, hit};
      },
      // task 183, for sprites3d.js (read only): his timers, and the two 3D props his sprite sheets already draw in his hands
      get timers() { return {shot: shotT, aimFor: HARPOON.every * .4, reload: reloadT, throwIn: throwT, windup: TENNIS.windup, taunt: tauntT, point: TAUNT.point}; },   // taunt, point: task 192
      // (sprites3d.js hides them every frame it draws his sheet, which it does before chars3d.js swaps the rigged mesh in for
      // it: while that mesh is what's drawn it gets stand-ins, and the gun and the grenade stay in the mesh's hands)
      get props() { sheetAt = clock; return rigged ? {gun: {visible: false}, inHand: {visible: false}, gunFlying: !!gunFly} : {gun, inHand, gunFlying: !!gunFly}; },
      get action() { return g.bossAction; },   // read only: what act() has him doing (anim3d.js driveGuard)
      get crates() { return crates; }, get pickups() { return pickups; }, get events() { return events; }, get swings() { return {...swings, last: lastSwing}; },
      get hudBox() { return timingBox; },   // Elfcom avoids the timing meter
      // the self-test's levers: timers only, so a step doesn't wait out a real cadence
      poke(o) { if ('throwT' in o) throwT = o.throwT; if ('rocketT' in o) rocketT = o.rocketT; if ('gunT' in o) gunT = o.gunT; if ('sawT' in o) sawT = o.sawT; if ('theta' in o) theta = o.theta; if ('shotT' in o) shotT = o.shotT; }};
  }
  return {create, drawTimingMeter, HARPOON, TENNIS, GRENADE, CHOPPER, CRATES, VIEW, LOOK};
}());
