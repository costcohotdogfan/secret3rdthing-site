// Task 188 (from 182's first pass): the generated 3D characters in the game. Santa, every guard type
// and the Yachtmaster, each a true mesh (assets/chars3d, task 182) under the pixel-art toon material
// (toon.js) with the sprites' outline (fx/toon_outline.js), in place of that actor's sprite.
//
// THE SWITCH. ON by default (task 241, Jamie 2026-11-19; it was off from the wave-1 merge, 2026-11-12, when the
// default look was Luke's sprites with 181's relief and 186's tweens). #chars3d=off in the address, or 'off' kept
// in this browser (localStorage 'wolfepstein.chars3d', which K writes), gives the sprites; K in play still toggles
// it for debugging. When on, actor by actor: an actor whose mesh is in the pack and loaded
// is drawn in 3D; one without (or while its texture is still decoding) keeps task 180's sprite, or
// the old low-poly model where 180 has no sheet either. Both kinds can stand in one frame.
//
// RENDER ONLY, AND AN OVERLAY like 180's sprites: nothing here writes gameplay, and sprites3d.js,
// visuals.js and the rest are not edited. Order each frame (index.html):
//   visuals.update poses the old rigs -> sprites.update may put a billboard over them ->
//   chars3d.update: for each actor it is drawing, the billboard and the old model sit the frame out.
//
// STATE. `stateOf` below is sprites3d.js's mapping, read from the same things it reads (player,
// combat, sack, the hold objectives, stealth.js's guards) with the guide's priority, so a 3D actor
// is in the state its sprite would be showing: Santa die > throw > swing > hook > bag > hold >
// crank > block > hurt > sneak / walk > idle; a guard down > hurt > strike > windup > aim > walk >
// idle (onState listeners hear it change).
//
// ANIMATION is task 187's: port3d/anim3d.js, a state -> clip player with key-frame events, and its
// rigs and clips (assets/chars3d/<name>/rig.js, clips.js). A character it has a rig for is skinned
// to that rig and posed by its player, which is told the state through 187's own driveSanta /
// driveGuard (the sprite system's mapping again, from the same game objects, handed over here);
// its key-frame events come out of chars3d.onFrame. A character it has nothing for, or the whole
// cast if anim3d.js isn't loaded or SETTINGS.anim is off (#anim3d=off), is posed by the first-pass
// skin in 182's pack: bones that mirror the old low-poly model's pivots, each copying its pivot
// every frame, so every move visuals.js plays is still there.
//
// FIT. A sheet is drawn from a lower viewpoint than the game's overhead camera (you see faces, not
// hat tops) and its quad is stretched upright, so a mesh simply stood on the deck looks squat and
// small beside it. Two things make the swap invisible in size: the figure is tipped back from the
// camera by SETTINGS.tilt (the difference between the two viewpoints; none in first person, and it
// goes as a body goes down), and it is scaled so its height ON SCREEN at that camera is the
// sprite's figure height in its sheet (SETTINGS.spritePx, measured off Luke's walk sheets). Feet on
// the deck at the actor's position, facing from the actor's own facing (the old root's, which
// follows velocity), snapped to whole screen pixels like the sprites. One mesh texel is about one
// screen pixel at 1600 wide, the sheets' grid, and post.js leaves both one to one.
//
// The meshes are script files (assets/chars3d/pack/<name>.js, written by tools/gen3d/fit.py), for
// the same reason 180's sheets are: nothing can be fetched when the game is opened by double-click.
window.PortChars3D = (function () {
  'use strict';
  const KEY = 'wolfepstein.chars3d', DEG = Math.PI / 180;
  const SETTINGS = {
    // stealth.js guard type -> generated character (the Yachtmaster is the guard with `boss`)
    kind: {guard: 'mercenary', officer: 'mercenary', dockhand: 'deck_hand', steward: 'deck_hand', dog: 'guard_dog'},
    boss: 'yachtmaster',
    shadow: {opacity: .5, size: {santa: [.5, .44], guard_dog: [.5, .34]}, fallback: [.44, .38]},
    // The figure's height in its 448 px sheet cell, top of the hat to the lowest boot, the four walk rows averaged.
    spritePx: {santa: 288, mercenary: 278, deck_hand: 290, guard_dog: 270, yachtmaster: 286},
    spriteView: 30,               // degrees: about where Luke's sheets are drawn from (first person scales against this)
    tilt: 20,                     // degrees the figure is tipped back from the overhead camera
    fit: {santa: 1, mercenary: 1, deck_hand: 1, guard_dog: 1.1, yachtmaster: 1},   // by eye, on top of the measured fit
    // Task 233: the 3D figures stand as tall as their sprites but slimmer; this widens each across (x and z, not up) by the
    // sprite figure's width-to-height over the mesh's own, averaged over the walk sheet's 16 cells. The dog is left alone
    // (its sheet is drawn three-quarter on, so that ratio means nothing for it).
    wide: {santa: 1.02, mercenary: 1.08, deck_hand: 1.07, guard_dog: 1, yachtmaster: 1.06},
    // Where the actor's position sits in the mesh's own space (tiles; +z is his front). 182 put the origin under the trunk;
    // a sheet is centred on the whole figure, and Santa's sack hangs a long way behind him, so he stands a little forward of it.
    stand: {santa: [0, 0, .13]},
    snap: true,                   // whole screen pixels in the overhead view
    anim: true,                   // task 187's clip player poses the meshes it has rigs for (off: the old rig poses them all)
    rebirth: 2.6,                 // s: sack.js's climb out of the bag (its countdown, for 187's `rise` clip)
    cull: 1.25,                   // an actor further off screen than this (1 = the frame's edge) is not drawn or posed (0: draw all)
    // The generated textures are darker than the sheets (the palette snap pulled them toward the night colours): each is
    // lifted in its darks and middles by about the ratio of its sheet's mean colour to its own (measured in linear light off
    // the walk sheets), a little more for the mercenary; its light colours are left as they are (toon.js).
    albedo: {santa: 1, mercenary: 1, deck_hand: 1, guard_dog: 1, yachtmaster: 1},   // task 233: the re-bake matches each texture to its sheet, so no lift to start; tuned under a frozen floodlight below
    flash: .09,                   // s: white on a fresh hit, as the sprites
    // How much of an old-rig pivot's turn a bone takes while the old rig drives the mesh (on top of the pack's own `gain`).
    // Santa's old model idles with its arms up in a guard stance, which folds a coat sleeve over his chest.
    gain: {santa: {torso: .5, head: .5, arm0: .3, arm0b: .3, arm1: .3, arm1b: .3}},
    castShadow: true, receiveShadow: false,
    // RUDOLF's disc on Santa's chest, in his mesh's own space (read off his texture: the one bright red texel), and its glow
    lamp: {santa: [.161, 1.377, .146, .062]},
    lampOut: .03,                 // tiles: rudolf.js's lens sits this far proud of the mesh's disc
    lampColor: 0xff2a22, lampOff: 0x5a0d0d,
    // blood on the mesh (the B switch): Santa by health, a guard when he's dead
    gore: {santa: [[0, .6], [25, .38], [50, .16]], dead: .5},
    // a guard's eye glints in the Rudolph Protocol's dark (blackout.js lights them; sprites3d.js draws them): where the eyes are on the mesh
    eyes: {forward: .13, dog: [0, .9, .9]},
    // The Rudolph Protocol's dark: an edge of light round each figure, drawn over the dark veil (toon.js
    // blackoutRimMaterial, on visuals.js's glow layer alone, against the frame's own depth: nobody shows through a wall).
    // santa / guard: its strength at full dark; cool: mercenaries, dogs, the boss; warm: the dock's own men.
    // A guard's fades out from `near` to `far` tiles from Santa, and a man who is down keeps `down` of his.
    darkRim: {santa: .48, guard: .7, cool: 0xa8d4ff, warm: 0xffcf88, near: 5.5, far: 9, down: .35},
    demons: true,                 // playtest 7: the sun deck's Half-Demons and Full Demons as jointed 3D figures (false: the Dock Manager sheets)
    // Playtest 8 (Jamie & Luke: "we need to raise the graphics of all our guys here to this demon -- the way these are
    // polygonically designed is what we want to inspire"): SCULPTED GEAR. Every enemy the generated meshes draw wears a
    // kit of clean, hard-edged, flat-shaded pieces over his mesh (KITS, below): plates, pauldrons, a visor, a collar,
    // a cap; each piece rides one of his bones, so it moves as he does, and a few hang on bones of their own and sway
    // (a coat's tails, an aerial, a wrench on its loop). One merged mesh a kit (the body's own toon shading, a dark
    // inked bezel under every plate, the body's dark line round it all) and one unlit one for what glows (visors, eyes,
    // LEDs: on visuals.js's glow layer in the Rudolph Protocol's dark, so they are what you see of him there).
    // #gear=off puts them away. Colours are display colours; `glow` are levels (1 = the colour as typed, over 1 runs hot).
    gear: {on: true, ink: 0x0b0a12, inkWidth: .017,
      glow: {steady: 1, idle: .55, alert: 1.55, pulse: .22, pulseRate: 9, bark: 1.35, wary: .5, rate: 8,
        blinkHz: .85, blinkDuty: .38, blinkOff: .1, down: .2},
      merc: {plate: 0x514c45, plateHi: 0x685344, dark: 0x1f1b1a, steel: 0x3d414d, visor: 0xff3b2e, led: 0xff5a4a},
      armored: {plate: 0x3d414d, plateHi: 0x565a66, dark: 0x151217, steel: 0x767a84, trim: 0xd9782a, visor: 0xffa848, led: 0xffc878},
      dock: {vest: 0xf4c34f, stripe: 0xc4c5c6, hat: 0x1f304a, hatHi: 0x324b6e, dark: 0x1d1a2a, leather: 0x613828, brass: 0xf4c34f, steel: 0x9a9da3, led: 0x4dff80},
      steward: {vest: 0xc4c5c6, stripe: 0x1d3552, hat: 0xc4c5c6, hatHi: 0xf4c34f, dark: 0x16263d, leather: 0xa71613, brass: 0xf4c34f, steel: 0x9a9da3, led: 0x58c8ff},
      dog: {armor: 0x2b2e38, armorHi: 0x3d414d, spike: 0xc4c5c6, fur: 0x9c4f1d, ear: 0x29222a, eye: 0xff4a22, led: 0xff3b2e},
      boss: {navy: 0x282c44, navyHi: 0x353a5a, gold: 0xf4c34f, goldDk: 0xb67650, white: 0xd8d6d0, black: 0x151217, red: 0xa71613, glow: 0xffd45a}},
    stride: {sneak: 1.5, walk: 2.2, hurt: 1.1, mercenary: 1.7, deck_hand: 1.7, guard_dog: 2.3, yachtmaster: 1.7},   // tiles a walk cycle (sprites3d.js)
    strike: {mercenary: .14, deck_hand: .3, guard_dog: .3, yachtmaster: .2},
    idleAfter: .45, dieKneel: .45,
    // A downed man the clips do not pose (lieDown below): degrees he is tipped onto his face, his hips' height lying (tiles
    // of his own size), and how fast he goes down or gets up when stealth.js's koSpin is not timing it (a second)
    lie: {pitch: 87, hips: .16, rate: 5},
    // Wave 3 (Jamie, 2026-11-23: "I asked for one hand swing helicopter over head and smash; we had this really good when
    // we were doing 2D sprites"): the sack he whirls on its drawstring. The mesh's own sack is one skin with his coat and
    // can't leave his back, so while a swing runs (combat.swing) this prop takes over from it, on the beats of visuals.js
    // swingSack, and anim3d.js tucks the mesh's one flat into his back (its player's `stow`). See sackProp() below.
    sackProp: {color: 0x89643d, patch: 0x594832, rope: 0xc7ad78,   // Luke's sack (visuals.js SETTINGS.sackColor / Patch / Rope)
      size: [.3, .4, .27],              // radii of the mesh's own two-man sack, in the mesh's units (times his drawn scale)
      fill: [.72, .86, 1, 1.16],        // by men in it (combat.sackLoad, 0..3), as anim3d.js's fill
      heavy: 1.14,                      // the loaded slam: the three-man wrecking ball
      back: [.4, 1.28, -.62],           // the sack's middle on his back, the mesh's own space (its own skin's centroid)
      neck: 1.26,                       // the cinched neck's top over the sack's middle, in its own radii (where the rope ties)
      grab: .14, twirl: .54, squash: .15,   // combat.swing.k: in his hand; the overhead whirl ends; the hit's squash and bounce
      turns: {sack: 1.75, slam: 2.25},  // full revolutions overhead; they end behind him, so it whips up over the top
      cord: {sack: [.55, 1.2], slam: [.55, 1.5]},   // tiles of rope let out as it spins up
      rise: [.35, .55],                 // tiles over his fist the whirl rides
      apex: 1.25,                       // tiles over his fist the whip-down peaks
      ahead: {sack: 1.25, slam: 1.55},  // tiles in front where a swing at nobody hits the deck
      stretch: [.84, 1.28], flat: [1.55, .48],      // [across, along the rope] at full spin; [across, up] on the hit
      ropeWidth: .03, burst: {sack: .9, slam: 1.5},
      stow: [.04, .06],                 // combat.swing.k the mesh's own sack takes to tuck away, and to come back at the end
      lip: 0xb89058, inside: 0x24160c, hole: 0x080504,   // the open mouth: its rolled rim, the wall inside, the dark at the bottom
      // the open mouth's cuff, in the ball's own radii (1 is its widest): its foot and top radius, the heights it runs
      // between over the ball's middle, and where the dark in it lies (just over the ball's crown)
      open: {foot: .76, top: .92, from: .5, rim: 1.2, dark: 1.04},
      // V, the bagging (Jamie's playtest, 2026-11-26: "clunky"): the same prop, on sack.js's bagging.k (0..1 of its BAG_TIME).
      // The 2D-era comedy of visuals.js bagSack / stuffGuard, which the 3D figures never had: bagSackProp() and bagGuard()
      // below, and tools/rig3d/clips.py keys Santa's `bag` clip (frame = 50 k) to these same beats.
      bag: {land: .16,                  // k it thumps down open on the deck, whipped off his shoulder from 0
        grab: .3,                       // share of land..lift before the man leaves the deck (Santa's hands get to his ankles)
        lift: .38,                      // k he hangs head down over the mouth, yanked up by the ankles
        shoves: [.42, .56, .70],        // k each of the three shoves lands: a third further in
        drop: .045, spring: .1,         // k a shove's plunge takes; how far he kicks back out between two (of a shove)
        gone: .78,                      // k the last of him is inside and the mouth snaps shut
        cinch: .88,                     // k the drawstring is tight and the heave starts
        ahead: [.52, .72],              // tiles in front of Santa it lands, towards the man (least, most)
        big: 1.55,                      // its size on the deck over the swing's: a man has to look as if he fits
        squat: [1.12, .86],             // [across, up] while its mouth is open
        mouth: 2.2, flare: 2.5,         // the mouth's width open, in the cinched neck's (the open cuff at its full width); the overshoot as it lands
        thump: [.3, .32], jolt: [.2, .16],   // squash [across, up] as it lands, and on each shove
        squirm: .16, squirms: 1.75,     // radians it rocks side to side once he is inside; rocks from gone to cinch
        hang: .06, deep: .86,           // tiles his head clears the rim as he hangs; how much of him the three shoves put in
        shrink: [.86, .72, .4],         // his size: hung over the mouth, after the third shove, as his boots go in
        flip: 176,                      // degrees he is turned over, head first
        burst: {land: .45, shove: .26}, dust: ['eggnog', 'white', 'gold'], pop: ['gold', 'white', 'red'],
        puffs: [5, .9, .5],             // dust where it lands: how many, tiles across, seconds
        stow: [.05, .06]},              // bagging.k the mesh's own sack takes to tuck away, and to come back (a man fuller) at the end
    },
    // Playtest 3 (Jamie, 2026-11-29: "the laser that Santa has looks like it's coming out of his crotch... put him with the
    // .22 pistol holding it like combat style and then the candy cane kind of slung over his shoulder"). The Silent Night
    // in his hands, up in a two-handed combat stance, whenever the gun is ready (combat.pistolUp: the sneak, on his feet,
    // hands free) and he is in one of `clips` (standing, walking, sneaking, crouched); anything else (a swing, the roll,
    // the shiv, the box, a finisher, block) blends it away. combat.js's laser and muzzle flash leave the tip of its
    // suppressor (combat.aimFrom, PortChars3D.pistolMuzzle()). While it is up the candy cane is slung on his back,
    // its crook hooked over his right shoulder; shiv.js's carry (the cane at the low ready in both hands) is held off.
    // See placePistol() below. Points are in the mesh's own space (tiles at his drawn scale 1; +z his front, -x his right).
    pistol: {on: true,
      clips: ['idle', 'sneak', 'walk', 'crouch', 'crouch_walk'],   // he holds it up in these
      fade: [.12, .08],                  // s: up into the stance, and back out of it
      grip: [-.02, 1.38, .45],           // his right wrist (the gun hand), riding his chest: out in front at shoulder height
      support: [.07, 1.35, .41],         // his left wrist, cupping the right
      pole: [[-1, -1.3, -.25], [1, -1.3, -.25]],   // which way each elbow bends (right, left): down and out
      blade: 12,                         // degrees his chest turns (left shoulder forward, a bladed stance); his head turns back
      fist: .075,                        // tiles from the wrist joint on to the middle of the fist (the gun's grip)
      size: 1.25,                        // the gun over life size, so it reads from the overhead camera
      // the gun, +z down the barrel from the middle of its grip (tiles at size 1): matte black, a steel edge, the can
      black: 0x16181c, steel: 0x6e7782, can: 0x25282e, band: 0x3c424b, emitter: 0xff2a3a,
      muzzle: [0, .062, .4],             // the tip of the suppressor: where the laser and the flash come from
      // the slung cane (shiv.js's own cane, built for it): `top` where its straight starts, behind his right shoulder;
      // `foot` the way it runs, down and back past his right hip; `front` which way the crook hooks (over the shoulder,
      // forward). On his right side, not across his back: the mesh's sack covers his back from x -.1 to .4 and would hide it.
      sling: {top: [-.22, 1.6, -.27], foot: [-.4, .88, -.42], front: [0, .3, 1],
        cane: {length: .8, back: 0, crook: .095, radius: .032, bands: 8, hook: 1, tip: .12}}},
  };
  let lastMuzzle = null;   // the Silent Night's muzzle in the world, while the 3D Santa holds it up (pistolMuzzle())
  const packs = new Map(), waiting = [];
  let state = true, toast = null, toastT = 0, fromUrl = false;   // on by default (task 241); 'off' kept by K, or #chars3d=off, gives the sprites
  try { const saved = localStorage.getItem(KEY); if (saved === 'off') state = false; else if (saved === 'on') state = true; } catch (e) { /* storage blocked */ }
  for (const part of [location.search.slice(1), location.hash.slice(1)]) {
    const q = new URLSearchParams(part);
    if (q.has('chars3d')) fromUrl = true;
    if (q.has('anim3d')) SETTINGS.anim = !['off', '0', 'false', 'no'].includes(String(q.get('anim3d')).toLowerCase());
    if (q.has('chars3d')) state = !['off', '0', 'false', 'no'].includes(String(q.get('chars3d')).toLowerCase());
    if (q.has('gear')) SETTINGS.gear.on = !['off', '0', 'false', 'no'].includes(String(q.get('gear')).toLowerCase());   // playtest 8: the sculpted gear
  }
  function say(text) {
    if (!toast) {
      toast = document.createElement('div');
      toast.style.cssText = 'position:absolute;left:50%;bottom:64px;transform:translateX(-50%);padding:6px 14px;background:rgba(7,13,21,.86);' +
        'border:2px solid #e6cc91;color:#e6cc91;font:bold 14px monospace;letter-spacing:.14em;pointer-events:none;z-index:20;display:none';
      document.body.appendChild(toast);
    }
    toast.textContent = text; toast.style.display = 'block';
    clearTimeout(toastT); toastT = setTimeout(() => { toast.style.display = 'none'; }, 1600);
  }
  function set(on, quiet) {
    state = !!on;
    if (quiet) return;
    try { localStorage.setItem(KEY, state ? 'on' : 'off'); } catch (e) { /* storage blocked */ }
    say(state ? (packs.size ? '3D CHARACTERS ON' : '3D CHARACTERS: NONE LOADED') : '3D CHARACTERS OFF (SPRITES)');
  }
  // In play only (index.html says when), like PortGfx.key.
  function key(code) { if (code !== 'KeyK') return false; set(!state); return true; }
  // A pack file calls this with its character.
  function add(name, data) { packs.set(name, data); for (const fn of waiting) try { fn(name, data); } catch (e) { console.error('chars3d add', e); } }
  // The pack: one script tag per character in the manifest.
  const manifest = window.CHARS3D_PACK || null, failed = [];
  let pending = 0, loaded = null;
  const ready = new Promise(resolve => { loaded = resolve; });
  if (manifest && manifest.characters && Object.keys(manifest.characters).length) {
    const base = (window.WE_ASSET_BASE || '') + 'assets/chars3d/pack/';
    const names = Object.keys(manifest.characters);
    pending = names.length;
    const settle = () => { if (--pending <= 0) loaded({loaded: [...packs.keys()], failed}); };
    waiting.push(settle);
    for (const name of names) {
      const tag = document.createElement('script');
      tag.src = base + manifest.characters[name].file; tag.async = true;
      tag.onerror = () => { failed.push(name); settle(); };
      document.head.appendChild(tag);
    }
  } else loaded({loaded: [], failed});

  // Task 187's rigs and clips (script tags again). Characters are not built until this has settled, so one is
  // never made on the old rig a moment before its own arrives.
  let animSettled = !window.PortAnim3D, animLoaded = [];
  if (window.PortAnim3D) PortAnim3D.load().then(r => { animLoaded = r.loaded || []; animSettled = true; }, () => { animSettled = true; });

  const bytes = b64 => { const s = atob(b64), a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a; };

  // A pack turned into geometry, a nearest-sampled texture and its toon + outline materials
  // (one per character, shared by every guard of that kind; the turntable viewer uses it too).
  function buildModel(THREE, toon, name) {
    const d = packs.get(name);
    if (!d) return null;
    const pos16 = new Uint16Array(bytes(d.pos).buffer), n = pos16.length / 3, pos = new Float32Array(n * 3);
    for (let i = 0; i < n * 3; i++) pos[i] = d.min[i % 3] + pos16[i] / 65535 * (d.max[i % 3] - d.min[i % 3]);
    const nrm8 = new Int8Array(bytes(d.nrm).buffer), nrm = new Float32Array(n * 3);
    for (let i = 0; i < n * 3; i++) nrm[i] = nrm8[i] / 127;
    const uv16 = new Uint16Array(bytes(d.uv).buffer), uv = new Float32Array(n * 2);
    for (let i = 0; i < n * 2; i++) uv[i] = uv16[i] / 65535;
    const jw8 = bytes(d.jw), jw = new Float32Array(n * 4);
    for (let i = 0; i < n * 4; i++) jw[i] = jw8[i] / 255;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(Uint16Array.from(bytes(d.ji)), 4));
    geo.setAttribute('skinWeight', new THREE.BufferAttribute(jw, 4));
    geo.setIndex(new THREE.BufferAttribute(new Uint16Array(bytes(d.idx).buffer), 1));
    geo.computeBoundingSphere();
    const tex = new THREE.Texture(); tex.flipY = false;
    const m = {name, data: d, geo, tex, ready: false, mat: toon.material(tex), outline: toon.outlineMaterial(), triangles: geo.index.count / 3, vertices: n,
      height: d.max[1], spans: new Map()};
    if (m.mat.userData.u && m.mat.userData.u.tnAlbedo) m.mat.userData.u.tnAlbedo.value = SETTINGS.albedo[name] || 1;
    const img = new Image();
    img.onload = () => { tex.image = img; tex.needsUpdate = true; m.ready = true; };
    img.onerror = () => console.warn('chars3d: texture failed', name);
    img.src = d.tex;
    return m;
  }
  // How tall the mesh stands on screen, in its own units, seen from `elev` radians above the deck: the
  // spread of (height * cos + distance from the camera along the deck * sin), averaged over the four
  // diagonal facings the sheets are drawn in.
  function screenSpan(m, elev) {
    const k = Math.round(elev * 200);
    let span = m.spans.get(k);
    if (span != null) return span;
    const p = m.geo.attributes.position.array, c = Math.cos(elev), s = Math.sin(elev);
    span = 0;
    for (let f = 0; f < 4; f++) {
      const a = Math.PI / 4 + f * Math.PI / 2, ca = Math.cos(a), sa = Math.sin(a);
      let lo = Infinity, hi = -Infinity;
      for (let i = 0; i < p.length; i += 6) {   // every other vertex is plenty
        const y = p[i + 1] * c + (p[i] * ca + p[i + 2] * sa) * s;
        if (y < lo) lo = y; if (y > hi) hi = y;
      }
      span += (hi - lo) / 4;
    }
    m.spans.set(k, span);
    return span;
  }
  // The pack's bones under `holder`, at their bind positions; returns {bones, skeleton, skinned(material, name)}.
  // extra (playtest 8, optional): bones of the caller's own after the pack's, as anim3d.js bones() takes them
  // ([{name, parent, at: [x, y, z] in the mesh's own space}]); skinnedGeo(geo, material, name) skins another geometry to them.
  function buildBones(THREE, m, holder, extra) {
    const d = m.data;
    const bones = d.bones.map(b => { const bone = new THREE.Bone(); bone.name = b.name; bone.position.fromArray(b.pos); return bone; });
    d.bones.forEach((b, i) => { if (b.parent >= 0) bones[b.parent].add(bones[i]); else holder.add(bones[i]); });
    if (extra && extra.length) {
      const at = {}, joint = i => { const b = d.bones[i]; if (!at[b.name]) { const p = b.parent >= 0 ? joint(b.parent) : [0, 0, 0]; at[b.name] = [p[0] + b.pos[0], p[1] + b.pos[1], p[2] + b.pos[2]]; } return at[b.name]; };
      d.bones.forEach((b, i) => joint(i));
      for (const e of extra) {
        let pn = e.parent, tries = 0; while (!(pn in at) && tries++ < 6) pn = boneFallback(pn);
        const parent = bones.find(b => b.name === pn) || bones[0], from = at[parent.name] || [0, 0, 0];
        const bone = new THREE.Bone(); bone.name = e.name; bone.position.set(e.at[0] - from[0], e.at[1] - from[1], e.at[2] - from[2]);
        parent.add(bone); bones.push(bone); at[e.name] = e.at.slice();
      }
    }
    holder.updateMatrixWorld(true);
    const skeleton = new THREE.Skeleton(bones), bind = holder.matrixWorld.clone();
    const skinnedGeo = (geo, mat, nm) => { const s = new THREE.SkinnedMesh(geo, mat); s.name = nm; s.frustumCulled = false; holder.add(s); s.bind(skeleton, bind); return s; };
    const skinned = (mat, nm) => skinnedGeo(m.geo, mat, nm);
    return {bones, skeleton, skinned, skinnedGeo};
  }
  // A material of this model's own for one drawn character (its own hit flash, glow and blood).
  function ownMaterial(THREE, m, toon) { return toon && toon.instanceMaterial ? toon.instanceMaterial(m.mat) : m.mat; }

  // ---- Playtest 8: SCULPTED GEAR (SETTINGS.gear) ---------------------------------------------------------------
  // A bone a kit asks for that this skeleton has not got (the pack's first-pass skeleton has no chest, hat, hands or
  // second joints; a dog's is its trunk and four legs): the nearest one it has.
  const BONE_UP = {hat: 'head', chest: 'torso', torso: 'body', head: 'torso', hand0: 'arm0b', hand1: 'arm1b', arm0: 'torso', arm1: 'torso',
    foot0: 'leg0b', foot1: 'leg1b', tailb: 'tail'};
  const boneFallback = n => BONE_UP[n] || (/^(arm|leg)\db$/.test(n) ? n.slice(0, -1) : 'body');
  const armoredGuard = g => !!g && !!(g.armor || g.armored || (typeof g.name === 'string' && g.name.indexOf('ARMORED') >= 0));   // waves.js's ARMORED MERCENARY

  // The sculptor: convex, flat-faced pieces (a box, tapered; a faceted ball or dome; a tube or ring, tapered to a
  // spike), each riding one bone, in the mesh's own space at bind (tiles at his drawn scale 1; +z his front, -x his
  // right). Triangles are wound here (every piece is convex), so a piece cannot come out inside out.
  //   box(bone, at, [w, h, d], color, {rot: [x, y, z] radians, top: [sx, sz] its +y face scaled, ink: a dark bezel
  //     under it (its own +z is the way it faces), glow: a channel (it is drawn unlit: 0 steady, 1 alert, 2 blinking)})
  //   ball(bone, at, [rx, ry, rz], color, {seg, rings, dome: -1..1 the latitude it is cut off at underneath, rot, glow})
  //   ring(bone, at, [rx, rz], h, color, {sides, top: [rx, rz] at its top, rot, glow})      about its own y
  //   tube(bone, a, b, r0, r1, color, {sides, squash, glow}); spike(bone, base, tip, r, color, {sides})
  // build(indexOf) -> {lit, ink, glow}: the lit pieces (flat normals, vertex colours); the same again with each
  // piece's normals smoothed, for the dark line's inverted hull and the dark's edge light; what glows.
  function sculptor(THREE, inkColor, inkWidth) {
    const lit = {p: [], c: [], b: [], id: []}, glo = {p: [], c: [], b: [], k: []};
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1), D = new THREE.Vector3(),
      col = new THREE.Color(), Y = new THREE.Vector3(0, 1, 0);
    let piece = 0;
    function emit(pts, bone, at, q, color, glow) {
      M.compose(V.set(at[0], at[1], at[2]), q, ONE);
      let mx = 0, my = 0, mz = 0;
      for (const p of pts) { mx += p[0]; my += p[1]; mz += p[2]; }
      mx /= pts.length; my /= pts.length; mz /= pts.length;
      const dst = glow == null ? lit : glo; col.set(color);
      for (let i = 0; i < pts.length; i += 3) {
        const a = pts[i]; let b = pts[i + 1], c = pts[i + 2];
        const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
        const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
        if (nx * nx + ny * ny + nz * nz < 1e-14) continue;   // a spike's tip, a ball's pole
        if (nx * ((a[0] + b[0] + c[0]) / 3 - mx) + ny * ((a[1] + b[1] + c[1]) / 3 - my) + nz * ((a[2] + b[2] + c[2]) / 3 - mz) < 0) { const t = b; b = c; c = t; }
        for (const p of [a, b, c]) {
          V.set(p[0], p[1], p[2]).applyMatrix4(M);
          dst.p.push(V.x, V.y, V.z); dst.c.push(col.r, col.g, col.b); dst.b.push(bone);
          if (dst === lit) dst.id.push(piece); else dst.k.push(glow);
        }
      }
      piece++;
    }
    const quad = (o, a, b, c, d) => { o.push(a, b, c, a, c, d); };
    function boxPts(w, h, d, top, shift) {
      const x = w / 2, y = h / 2, z = d / 2, tx = x * (top ? top[0] : 1), tz = z * (top ? top[1] : 1), s = shift || 0, o = [];
      const p = [[-x, -y, -z + s], [x, -y, -z + s], [x, -y, z + s], [-x, -y, z + s], [-tx, y, -tz + s], [tx, y, -tz + s], [tx, y, tz + s], [-tx, y, tz + s]];
      quad(o, p[0], p[1], p[2], p[3]); quad(o, p[4], p[5], p[6], p[7]); quad(o, p[0], p[1], p[5], p[4]);
      quad(o, p[1], p[2], p[6], p[5]); quad(o, p[2], p[3], p[7], p[6]); quad(o, p[3], p[0], p[4], p[7]);
      return o;
    }
    function cylPts(r0, r1, h, sides, sq0, sq1) {   // along its own y; the section's z over its x at each end
      const o = [], y = h / 2, loop = (r, yy, sq) => Array.from({length: sides}, (_, i) => { const a = (i + .5) / sides * Math.PI * 2; return [Math.sin(a) * r, yy, Math.cos(a) * r * sq]; });
      const A = loop(r0, -y, sq0), B = loop(r1, y, sq1), ca = [0, -y, 0], cb = [0, y, 0];
      for (let i = 0; i < sides; i++) { const j = (i + 1) % sides; quad(o, A[i], A[j], B[j], B[i]); o.push(ca, A[j], A[i], cb, B[i], B[j]); }
      return o;
    }
    function ballPts(rx, ry, rz, seg, rings, dome) {
      const o = [], lo = dome == null ? -1 : dome, p0 = Math.asin(Math.max(-1, Math.min(.95, lo)));
      const P = (i, k) => { const ph = p0 + (Math.PI / 2 - p0) * k / rings, a = (i + (k % 2) * .5) / seg * Math.PI * 2, r = Math.cos(ph); return [Math.sin(a) * r * rx, Math.sin(ph) * ry, Math.cos(a) * r * rz]; };
      for (let k = 0; k < rings; k++) for (let i = 0; i < seg; i++) { o.push(P(i, k), P(i + 1, k), P(i + (k % 2), k + 1)); o.push(P(i + (k % 2), k + 1), P(i + 1 + (k % 2), k + 1), P(i + 1, k)); }
      if (lo > -1) { const y = Math.sin(p0) * ry; for (let i = 0; i < seg; i++) o.push([0, y, 0], P(i + 1, 0), P(i, 0)); }
      return o;
    }
    const quat = rot => rot ? new THREE.Quaternion().setFromEuler(E.set(rot[0], rot[1], rot[2])) : new THREE.Quaternion();
    const S = {
      box(bone, at, size, color, o = {}) {
        const q = quat(o.rot);
        if (o.ink) { const e = o.ink === true ? inkWidth : o.ink; emit(boxPts(size[0] + 2 * e, size[1] + 2 * e, size[2], o.top, -e), bone, at, q, inkColor); }
        emit(boxPts(size[0], size[1], size[2], o.top), bone, at, q, color, o.glow);
        return S;
      },
      ball(bone, at, r, color, o = {}) {
        emit(ballPts(r[0], r[1], r[2], o.seg || 6, o.rings || (o.dome != null && o.dome > -.6 ? 2 : 4), o.dome), bone, at, quat(o.rot), color, o.glow);
        return S;
      },
      ring(bone, at, r, h, color, o = {}) {
        const t = o.top || r;
        emit(cylPts(r[0], t[0], h, o.sides || 8, r[1] / r[0], t[0] ? t[1] / t[0] : 1), bone, at, quat(o.rot), color, o.glow);
        return S;
      },
      tube(bone, a, b, r0, r1, color, o = {}) {
        D.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
        const len = D.length() || 1e-4, q = new THREE.Quaternion().setFromUnitVectors(Y, D.multiplyScalar(1 / len));
        if (o.roll) q.multiply(Q.setFromAxisAngle(Y, o.roll));
        emit(cylPts(r0, r1, len, o.sides || 6, o.squash || 1, o.squash || 1), bone, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], q, color, o.glow);
        return S;
      },
      spike(bone, base, tip, r, color, o = {}) { return S.tube(bone, base, tip, r, 0, color, {sides: 4, ...o}); },
      build(indexOf) {
        const n = lit.p.length / 3;
        if (!n) return null;
        const pos = new Float32Array(lit.p), flat = new Float32Array(n * 3), smooth = new Float32Array(n * 3);
        for (let i = 0; i < n; i += 3) {
          const a = i * 3, ux = pos[a + 3] - pos[a], uy = pos[a + 4] - pos[a + 1], uz = pos[a + 5] - pos[a + 2], vx = pos[a + 6] - pos[a], vy = pos[a + 7] - pos[a + 1], vz = pos[a + 8] - pos[a + 2];
          let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1;
          nx /= l; ny /= l; nz /= l;
          for (let k = 0; k < 3; k++) { flat[a + k * 3] = nx; flat[a + k * 3 + 1] = ny; flat[a + k * 3 + 2] = nz; }
        }
        // the hull's normals: at each corner of a piece, the mean of the faces that meet there (so the hull has no cracks)
        const corners = new Map(), mine = new Array(n);
        for (let i = 0; i < n; i++) {
          const key = lit.id[i] + ':' + Math.round(pos[i * 3] * 2000) + ',' + Math.round(pos[i * 3 + 1] * 2000) + ',' + Math.round(pos[i * 3 + 2] * 2000);
          let c = corners.get(key); if (!c) corners.set(key, c = {faces: [], s: [0, 0, 0]});
          const fx = flat[i * 3], fy = flat[i * 3 + 1], fz = flat[i * 3 + 2];
          if (!c.faces.some(f => f[0] * fx + f[1] * fy + f[2] * fz > .999)) { c.faces.push([fx, fy, fz]); c.s[0] += fx; c.s[1] += fy; c.s[2] += fz; }
          mine[i] = c;
        }
        for (let i = 0; i < n; i++) { const s = mine[i].s, l = Math.hypot(s[0], s[1], s[2]) || 1; smooth[i * 3] = s[0] / l; smooth[i * 3 + 1] = s[1] / l; smooth[i * 3 + 2] = s[2] / l; }
        const skin = names => { const ji = new Uint16Array(names.length * 4), jw = new Float32Array(names.length * 4); names.forEach((b, i) => { ji[i * 4] = indexOf(b); jw[i * 4] = 1; });
          return [new THREE.Uint16BufferAttribute(ji, 4), new THREE.BufferAttribute(jw, 4)]; };
        const P = new THREE.BufferAttribute(pos, 3), [SI, SW] = skin(lit.b);
        const geo = (attrs) => { const g = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(attrs)) g.setAttribute(k, a); g.computeBoundingSphere(); return g; };
        const out = {lit: geo({position: P, normal: new THREE.BufferAttribute(flat, 3), color: new THREE.BufferAttribute(new Float32Array(lit.c), 3), skinIndex: SI, skinWeight: SW}),
          ink: geo({position: P, normal: new THREE.BufferAttribute(smooth, 3), skinIndex: SI, skinWeight: SW}), glow: null, triangles: n / 3 + glo.p.length / 9, pieces: piece};
        if (glo.p.length) { const [GI, GW] = skin(glo.b);
          out.glow = geo({position: new THREE.BufferAttribute(new Float32Array(glo.p), 3), gcol: new THREE.BufferAttribute(new Float32Array(glo.c), 3), gk: new THREE.BufferAttribute(new Float32Array(glo.k), 1), skinIndex: GI, skinWeight: GW}); }
        return out;
      }};
    return S;
  }

  // The kits. build(s, variant, G, rigged): s the sculptor, G SETTINGS.gear, rigged: task 187's skeleton (false: the
  // pack's own, fewer bones). extra: bones of the kit's own (anim3d.js bones(), buildBones above); sway: which of them
  // swing, and how ({bone, out: the side it hangs on, rest: [pitch, roll], pitch / roll: -1 for a part that stands up,
  // gain}). bulk: limbs put some muscle on ({bone, child, scale: [x, y, z] of the bone, taken back off its child}; only on
  // task 187's skeleton). variant(guard, type): which of its builds this man wears. Every number is read off the mesh it dresses
  // (tools/gen3d's bake of Luke's sheet): a different bake of a character wants its kit looked at again.
  const HALF = Math.PI / 2;
  const KITS = {
    // THE MERCENARY: a layered ballistic plate on his chest, pauldrons, bracers, knee caps, a drop-leg rig of
    // magazines, a sling, a bedroll and a whip aerial on his pack, and a red visor across his goggles. ARMOURED
    // (waves.js): gunmetal and amber, a helmet shell with a crest and cheek guards, a faceless plate with a T visor,
    // a gorget, doubled pauldrons with a spur, shin plates.
    mercenary: {
      extra: [{name: 'aerial', parent: 'chest', at: [.045, 1.5, -.41]}],
      sway: [{bone: 'aerial', out: 1, pitch: -1, roll: -1, gain: 1.5}],
      variant: g => armoredGuard(g) ? 'armored' : 'std',
      build(s, v, G) {
        const cx = -.115, A = v === 'armored', K = A ? G.armored : G.merc;
        if (A) {
          s.ball('head', [cx, 1.73, -.105], [.175, .145, .205], K.plate, {dome: -.2, seg: 8, rings: 3});
          s.box('head', [cx, 1.875, -.12], [.045, .07, .3], K.trim, {top: [1, .7]});                       // the crest
          for (const p of [-1, 1]) s.box('head', [cx + p * .158, 1.665, -.005], [.15, .13, .03], K.plateHi, {rot: [0, p * HALF, 0], ink: true, top: [1.1, 1]});   // cheek guards
          s.box('head', [cx, 1.68, .083], [.2, .17, .05], K.plate, {ink: true, top: [1.08, 1]});            // the face plate
          s.box('head', [cx, 1.728, .098], [.2, .04, .05], K.visor, {glow: 1});                            // a T visor: its bar
          s.box('head', [cx, 1.668, .098], [.046, .085, .05], K.visor, {glow: 1});                         //   and its stem
          s.ring('chest', [cx, 1.6, -.09], [.215, .21], .1, K.plateHi, {sides: 8, top: [.195, .19]});      // the gorget
          s.ring('chest', [cx, 1.548, -.09], [.228, .222], .03, K.trim, {sides: 8});
        } else {
          s.box('head', [cx, 1.757, .052], [.25, .028, .1], K.plateHi, {rot: [-.12, 0, 0]});                // the helmet's brow, a shade over the visor
          s.box('head', [cx, 1.716, .08], [.215, .052, .05], K.visor, {glow: 1, ink: true});               // the visor
          for (const p of [-1, 1]) s.box('head', [cx + p * .122, 1.716, .045], [.03, .048, .08], K.visor, {glow: 1});
        }
        for (const p of [-1, 1]) s.tube('head', [cx + p * .128, 1.7, -.1], [cx + p * .182, 1.7, -.1], .064, .05, K.dark, {sides: 6});   // ear cups
        s.box('head', [cx + .187, 1.7, -.1], [.02, .032, .032], K.led, {glow: 2});
        // the chest: two plates, the upper one proud of the lower, an indicator on it
        const tilt = -.3;
        s.box('chest', [cx, 1.395, .088], [.35, .25, .05], K.plate, {rot: [tilt, 0, 0], ink: true, top: [.8, 1]});
        s.box('chest', [cx, 1.43, .116], [.23, .13, .04], K.plateHi, {rot: [tilt, 0, 0], ink: true, top: [.78, 1]});
        s.box('chest', [cx + .075, 1.425, .139], [.034, .03, .03], K.led, {glow: 2, rot: [tilt, 0, 0]});
        // the sling: from his rifle's stock over his right shoulder to the pack
        s.tube('chest', [-.29, 1.34, .1], [-.262, 1.605, -.09], .03, .03, K.dark, {sides: 4, squash: .45});
        s.tube('chest', [-.262, 1.605, -.09], [-.215, 1.5, -.33], .03, .03, K.dark, {sides: 4, squash: .45});
        // pauldrons (they ride the arms)
        for (const p of [-1, 1]) {
          const arm = p < 0 ? 'arm0' : 'arm1', x = p < 0 ? -.36 : .09;
          if (A) s.ball(arm, [x + p * .015, 1.455, -.14], [.16, .095, .17], K.plateHi, {dome: -.1, seg: 6, rings: 2, rot: [0, 0, -p * .42]});
          s.ball(arm, [x, 1.505, -.14], A ? [.145, .105, .16] : [.135, .09, .15], K.plate, {dome: -.15, seg: 6, rings: 2, rot: [0, 0, -p * .32]});
          if (A) s.spike(arm, [x + p * .04, 1.57, -.14], [x + p * .13, 1.71, -.14], .045, K.trim);
        }
        // bracers on his forearms
        s.tube('arm0b', [-.418, 1.037, -.224], [-.371, 1.026, -.068], .094, .084, K.plate, {sides: 6});
        s.tube('arm1b', [.14, 1.043, -.235], [.141, 1.018, -.07], .097, .084, K.plate, {sides: 6});
        if (A) { s.tube('arm0b', [-.377, 1.027, -.088], [-.368, 1.025, -.058], .1, .1, K.trim, {sides: 6}); s.tube('arm1b', [.141, 1.021, -.09], [.141, 1.017, -.06], .1, .1, K.trim, {sides: 6}); }
        // knee caps, and the armoured man's shin plates
        s.spike('leg0', [-.32, .56, .07], [-.32, .552, .15], .085, K.plateHi);
        s.spike('leg1', [.05, .555, -.02], [.05, .548, .06], .085, K.plateHi);
        if (A) { s.box('leg0b', [-.33, .3, -.015], [.14, .22, .04], K.plate, {rot: [.42, 0, 0], ink: true, top: [1.15, 1]}); s.box('leg1b', [.065, .3, -.015], [.14, .22, .04], K.plate, {rot: [.42, 0, 0], ink: true, top: [1.15, 1]}); }
        // a drop-leg rig on his left thigh: two magazines under their flaps
        for (const z of [-.105, -.2]) {
          s.box('leg1', [.225, .75, z], [.078, .17, .06], K.dark, {rot: [0, HALF, 0], ink: true});
          s.box('leg1', [.24, .815, z], [.086, .05, .05], K.plateHi, {rot: [0, HALF, 0]});
        }
        // on his pack: a bedroll across the top, and the whip aerial (it sways) with its lamp
        s.tube('chest', [cx - .17, 1.56, -.37], [cx + .17, 1.56, -.37], .062, .062, K.dark, {sides: 6});
        for (const p of [-1, 1]) s.tube('chest', [cx + p * .1, 1.56, -.37], [cx + p * .13, 1.56, -.37], .068, .068, K.plateHi, {sides: 6});
        s.tube('aerial', [.045, 1.5, -.41], [.045, 1.86, -.41], .013, .009, K.dark, {sides: 4});
        s.box('aerial', [.045, 1.875, -.41], [.036, .036, .036], K.led, {glow: 2});
      }},
    // THE DOCK'S MEN. A DECK HAND: a hi-vis slicker vest with reflective bands (front, back and over his shoulders),
    // a raised collar, a hard hat, a radio with its lamp, tool pouches and a wrench swinging on its loop. A STEWARD:
    // the same cut as a white mess jacket with navy facings and gold buttons, a white cap cover, a red cummerbund.
    deck_hand: {
      extra: [{name: 'tool', parent: 'torso', at: [.215, .9, -.315]}],
      sway: [{bone: 'tool', out: 1, gain: 1.25}],
      bulk: [{bone: 'arm0', child: 'arm0b', scale: [1.12, 1, 1.12]}, {bone: 'arm1', child: 'arm1b', scale: [1.12, 1, 1.12]}],
      variant: (g, type) => type === 'steward' ? 'steward' : 'dock',
      build(s, v, G) {
        const cx = .092, W = v === 'steward', K = W ? G.steward : G.dock;
        // the vest's front, open down the middle, a band across each half
        for (const p of [-1, 1]) {
          s.box('chest', [cx + p * .1, 1.31, .137], [.17, .4, .04], K.vest, {rot: [-.05, p * .12, 0], ink: true, top: [.86, 1]});
          s.box('chest', [cx + p * .1, 1.265, .15], [.174, .05, .034], K.stripe, {rot: [-.05, p * .12, 0]});
          if (W) for (const y of [1.2, 1.33, 1.44]) s.tube('chest', [cx + p * .06, y, .15], [cx + p * .06, y, .176], .024, .02, K.brass, {sides: 6});
          else s.box('chest', [cx + p * .1, 1.4, .15], [.16, .036, .034], K.stripe, {rot: [-.05, p * .12, 0]});
          // over his shoulders
          s.box('chest', [cx + p * .14, 1.606, -.03], [.09, .26, .03], K.vest, {rot: [-HALF, p * .42, 0], ink: true});
          s.box('chest', [cx + p * .14, 1.618, -.03], [.036, .26, .03], W ? K.brass : K.stripe, {rot: [-HALF, p * .42, 0]});
        }
        // its back, over his pack, and the collar stood up behind his neck
        s.box('chest', [cx, 1.2, -.413], [.44, .32, .03], K.vest, {rot: [0, Math.PI, 0], ink: true});
        s.box('chest', [cx, 1.2, -.424], [.44, .055, .03], K.stripe, {rot: [0, Math.PI, 0]});
        if (!W) for (const p of [-1, 1]) s.box('chest', [cx + p * .12, 1.2, -.424], [.05, .32, .03], K.stripe, {rot: [0, Math.PI, 0]});
        s.box('chest', [cx, 1.635, -.175], [.27, .1, .034], K.vest, {rot: [.2, Math.PI, 0], ink: true});
        // his head: a hard hat (a ridge, a peak), or the steward's white cap cover and its badge
        if (W) {
          s.ball('head', [cx, 1.785, .005], [.145, .078, .155], K.hat, {dome: -.05, seg: 8, rings: 2});
          s.box('head', [cx, 1.775, .15], [.07, .06, .024], K.hatHi, {rot: [-.25, 0, Math.PI / 4], ink: true});
          s.box('head', [cx - .135, 1.68, .02], [.022, .03, .03], K.led, {glow: 2});                       // his earpiece
        } else {
          // Close-fitting dark knit dock beanie (no bulky hard-hat brim/visor)
          s.ball('head', [cx, 1.755, .0], [.148, .102, .158], K.hat, {dome: -.05, seg: 8, rings: 3});
          s.ring('head', [cx, 1.72, .0], [.154, .164], .038, K.hatHi, {sides: 10});
        }
        // the radio on his chest strap, its aerial and its lamp
        s.box('chest', [.268, 1.5, .137], [.08, .16, .06], K.dark, {ink: true});
        s.box('chest', [.268, 1.47, .17], [.05, .06, .012], K.steel);
        s.tube('chest', [.292, 1.57, .13], [.292, 1.7, .12], .012, .008, K.dark, {sides: 4});
        s.box('chest', [.252, 1.553, .172], [.03, .03, .014], K.led, {glow: 2});
        // his belt: a pouch a side behind his hands (a cummerbund's knot for the steward), and the wrench on its loop
        for (const p of [-1, 1]) {
          s.box('torso', [cx + p * .262, .94, -.165], [.13, .15, .06], K.leather, {rot: [0, p * HALF, 0], ink: true, top: [1.12, 1]});
          s.box('torso', [cx + p * .296, .985, -.165], [.14, .05, .02], K.brass, {rot: [0, p * HALF, 0]});
        }
        if (!W) {
          s.box('tool', [.215, .75, -.33], [.045, .3, .03], K.steel);
          s.box('tool', [.215, .585, -.33], [.1, .07, .03], K.steel, {top: [.5, 1]});
          s.ring('tool', [.215, .9, -.33], [.04, .04], .03, K.brass, {sides: 6, rot: [HALF, 0, 0]});
        } else s.box('tool', [.215, .78, -.33], [.07, .22, .02], K.vest, {top: [.6, 1]});                    // his cloth, folded over the back of his belt
      }},
    // THE GUARD DOG: an angular armoured skull (a brow wedge, a muzzle bridge, cheek plates), cropped pointed ears,
    // eyes that burn when he has seen you, a spiked collar with a red tag lamp, plates down his spine, and muscle on
    // his haunches under a spurred guard.
    guard_dog: {
      bulk: [{bone: 'leg0', child: 'leg0b', scale: [1.3, 1, 1.12]}, {bone: 'leg2', child: 'leg2b', scale: [1.3, 1, 1.12]},
        {bone: 'leg1', child: 'leg1b', scale: [1.14, 1, 1.06]}, {bone: 'leg3', child: 'leg3b', scale: [1.14, 1, 1.06]}],
      variant: () => 'std',
      build(s, v, G, rigged) {
        const cx = -.027, K = G.dog, leg = n => rigged ? n : 'body';
        s.box('head', [cx, 1.086, .533], [.105, .085, .022], K.armor, {rot: [-HALF + .74, 0, 0], ink: .012, top: [1.3, 1]});   // brow wedge
        s.box('head', [cx, .986, .63], [.05, .085, .018], K.armorHi, {rot: [-HALF + .5, 0, 0], ink: .01, top: [1.35, 1]});     // muzzle bridge
        for (const p of [-1, 1]) {
          s.spike('head', [cx + p * .088, 1.1, .455], [cx + p * .118, 1.295, .437], .05, K.ear);            // the ear, cropped to a point
          s.box('head', [cx + p * .052, 1.014, .566], [.042, .028, .03], K.eye, {glow: 1, rot: [0, p * .6, 0]});   // the eye
        }
        // the collar: a band square to his neck, eight spikes, the tag and its lamp under his throat
        const th = .6, ca = Math.cos(th), sa = Math.sin(th), C0 = [cx, .925, .385], RX = .14, RZ = .155;
        s.ring('neck', C0, [RX, RZ], .065, K.armor, {sides: 10, rot: [th, 0, 0]});
        for (let i = 0; i < 8; i++) {
          const a = (i + .5) / 8 * Math.PI * 2, lx = Math.sin(a) * RX, lz = Math.cos(a) * RZ, at = k => [C0[0] + lx * k, C0[1] - lz * sa * k, C0[2] + lz * ca * k];
          s.spike('neck', at(.96), at(1.62), .028, K.spike);
        }
        s.box('neck', [cx, .812, .512], [.056, .06, .02], K.spike, {rot: [.25, 0, 0], ink: .01});
        s.box('neck', [cx, .812, .525], [.03, .03, .016], K.led, {glow: 2, rot: [.25, 0, 0]});
        // plates down his spine, a spur on each
        const plates = [['chest', .922, .15, .02], ['spine', .888, .01, -.05], ['body', .888, -.13, .08]];
        for (const [bone, y, z, tip] of plates) {
          s.box(bone, [cx, y, z], [.19, .125, .03], K.armor, {rot: [-HALF + tip, 0, 0], ink: true, top: [.82, 1]});
          s.spike(bone, [cx, y + .01, z], [cx, y + .1, z - .035], .034, K.spike);
        }
        // a guard on each haunch (the haunches themselves are thickened by `bulk`, above)
        for (const [bone, p] of [['leg0', -1], ['leg2', 1]]) {
          s.ball(leg(bone), [cx + p * .168, .6, -.285], [.045, .115, .1], K.armor, {seg: 6, rings: 3, rot: [.35, 0, 0]});
          s.spike(leg(bone), [cx + p * .2, .64, -.285], [cx + p * .27, .67, -.3], .028, K.spike);
        }
      }},
    // THE YACHTMASTER: an admiral. A peaked cap over his topper (white crown, black band, gold braid, a black visor,
    // a gold badge that glints in the dark), gold epaulettes with their fringe, a double-breasted front with two rows
    // of brass buttons, a red sash, a stand collar, gold cuffs, and the coat's tails on bones of their own: they fly
    // out behind him when he strides, and whip on a throw.
    yachtmaster: {
      extra: [{name: 'tailL', parent: 'torso', at: [.165, 1.0, -.335]}, {name: 'tailR', parent: 'torso', at: [-.14, 1.0, -.335]}],
      sway: [{bone: 'tailL', out: 1, rest: [.08, .05], gain: 1.15}, {bone: 'tailR', out: -1, rest: [.08, -.05], gain: 1.15}],
      variant: () => 'std',
      build(s, v, G) {
        const cx = .012, K = G.boss, hz = -.04;
        // Canonical matte black top hat on his hat bone (nods with it)
        s.ring('hat', [cx, 1.805, hz], [.34, .34], .026, K.black, {sides: 14});
        s.ring('hat', [cx, 1.945, hz], [.18, .18], .28, K.black, {sides: 14, top: [.205, .205]});
        s.ring('hat', [cx, 1.832, hz], [.187, .187], .042, K.gold, {sides: 14});
        s.ball('hat', [cx, 2.085, hz], [.205, .022, .205], K.black, {dome: 0, seg: 14, rings: 2});
        // epaulettes: a board on each shoulder, its fringe over the edge
        for (const p of [-1, 1]) {
          s.box('chest', [cx + p * .275, 1.675, -.085], [.2, .14, .035], K.gold, {rot: [-HALF, p * .2, 0], ink: true});
          s.box('chest', [cx + p * .378, 1.6, -.085], [.034, .095, .14], K.goldDk, {rot: [0, 0, -p * .2]});
          s.ring('chest', [cx + p * .2, 1.7, -.085], [.034, .034], .02, K.navy, {sides: 6});
        }
        // the double-breasted front, its buttons, the sash across it
        s.box('torso', [cx, 1.14, .152], [.31, .3, .04], K.navyHi, {ink: true, top: [1.04, 1]});
        s.box('chest', [cx, 1.39, .12], [.322, .23, .04], K.navyHi, {rot: [-.29, 0, 0], ink: true, top: [.72, 1]});
        for (const p of [-1, 1]) {
          for (const y of [1.04, 1.14, 1.24]) s.tube('torso', [cx + p * .09, y, .165], [cx + p * .09, y, .196], .026, .021, K.gold, {sides: 6});
          s.tube('chest', [cx + p * .09, 1.345, .148], [cx + p * .09, 1.354, .178], .026, .021, K.gold, {sides: 6});
          s.tube('chest', [cx + p * .08, 1.445, .118], [cx + p * .08, 1.454, .148], .026, .021, K.gold, {sides: 6});
        }
        s.tube('chest', [cx + .215, 1.515, .09], [cx + .035, 1.31, .2], .055, .055, K.red, {sides: 4, squash: .32});
        s.tube('torso', [cx + .035, 1.31, .2], [cx - .2, 1.02, .2], .055, .055, K.red, {sides: 4, squash: .32});
        // the stand collar
        s.box('chest', [cx, 1.69, -.278], [.3, .1, .03], K.navyHi, {rot: [0, Math.PI, 0], ink: true});
        s.box('chest', [cx, 1.748, -.278], [.31, .022, .04], K.gold);
        for (const p of [-1, 1]) s.box('chest', [cx + p * .17, 1.685, -.185], [.2, .09, .028], K.navyHi, {rot: [0, p * HALF, 0], ink: true});
        // gold cuffs
        s.tube('arm0b', [-.391, .906, .016], [-.401, .964, -.022], .1, .104, K.gold, {sides: 8});
        s.tube('arm1b', [.433, .917, .008], [.428, .976, -.03], .1, .104, K.gold, {sides: 8});
        // the coat's tails, each on its own bone
        for (const [bone, p] of [['tailL', 1], ['tailR', -1]]) {
          const x = cx + p * .152;
          s.box(bone, [x, .735, -.368], [.25, .53, .034], K.navy, {rot: [0, Math.PI, 0], ink: true, top: [.74, 1]});
          s.box(bone, [x, .488, -.374], [.25, .03, .04], K.gold);
          s.tube(bone, [x - p * .05, .975, -.378], [x - p * .05, .975, -.408], .028, .022, K.gold, {sides: 6});
        }
      }},
  };

  function create(THREE, scene, opts) {
    const {santa, actors, sprites, visuals, world, renderer, post, combat, player, sack, levelController, moves, keys} = opts;
    const S = SETTINGS, guards = Stealth.guards;
    const toon = PortToon.create(THREE, {palette: opts.palette});
    const stats = {drawn: 0, frames: 0, sprites: 0, culled: 0};
    const listeners = [];
    const blobTex = (() => {
      const cv = document.createElement('canvas'); cv.width = cv.height = 32; const c = cv.getContext('2d');
      const g = c.createRadialGradient(16, 16, 0, 16, 16, 16); g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(.55, 'rgba(0,0,0,.6)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g; c.fillRect(0, 0, 32, 32);
      const t = new THREE.CanvasTexture(cv); t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; return t;
    })();
    const blobMat = new THREE.MeshBasicMaterial({color: 0x03050a, map: blobTex, transparent: true, opacity: S.shadow.opacity, depthWrite: false});
    const blobGeo = new THREE.PlaneGeometry(2, 2); blobGeo.rotateX(-Math.PI / 2);

    const models = new Map();
    function model(name) {
      let m = models.get(name);
      if (m || !packs.has(name)) return m || null;
      m = buildModel(THREE, toon, name);
      models.set(name, m);
      return m;
    }

    // ---- which old pivot drives which bone. `r` is the old model's userData.rig (visuals.js).
    const SOURCE = {
      body: r => r.body, torso: r => r.torso, head: r => r.head,
      arm0: r => r.arms && r.arms[0], arm0b: r => r.arms && r.arms[0].userData.lower,
      arm1: r => r.arms && r.arms[1], arm1b: r => r.arms && r.arms[1].userData.lower,
      leg0: r => r.legs && r.legs[0], leg0b: r => r.legs && r.legs[0].userData.lower, foot0: r => r.legs && r.legs[0].userData.foot,
      leg1: r => r.legs && r.legs[1], leg1b: r => r.legs && r.legs[1].userData.lower, foot1: r => r.legs && r.legs[1].userData.foot,
      leg2: r => r.legs && r.legs[2], leg3: r => r.legs && r.legs[3],
    };
    const rests = new Map();   // old model type -> its pivots' rest positions, read off a fresh one
    function restOf(type) {
      let rest = rests.get(type);
      if (rest) return rest;
      rest = {};
      const fresh = visuals.character(type).userData.rig;
      for (const [bone, src] of Object.entries(SOURCE)) { const p = src(fresh); if (p) rest[bone] = p.position.clone(); }
      rests.set(type, rest);
      return rest;
    }

    // ---- one drawn character: a holder at the actor's feet, the mesh, its line, its see-through copy, its edge light for the dark, its shadow
    const all = [];
    const rimLayer = (visuals && visuals.settings && visuals.settings.blackout && visuals.settings.blackout.layer) ?? 6;
    function instance(name, type, root, who) {
      const m = model(name);
      if (!m) return null;
      const d = m.data, holder = new THREE.Group(); holder.name = 'char3d-' + name; holder.visible = false;
      // task 187's rig and player when it has this character (its skin on a copy of the geometry: same vertices, its weights)
      let anim = null, rigged = null;
      const A = window.PortAnim3D;
      // playtest 8: an enemy's sculpted gear, and the bones of its own that hang off him (a coat's tails, an aerial)
      const kit = GS && GS.on && who ? KITS[name] || null : null, extra = (kit && kit.extra) || null;
      if (A && S.anim && A.rigs[name] && A.clips[name]) try {
        if (m.geoAnim === undefined) { const g = m.geo.clone(); m.geoAnim = A.skin(THREE, g, name) ? g : null; }
        if (m.geoAnim) { const B = A.bones(THREE, name, holder, extra), player = A.create(name); if (B && player) { rigged = B; anim = player; } }
      } catch (e) { console.warn('chars3d: anim3d refused ' + name + ', the old rig poses it', e); anim = rigged = null; }
      const built = rigged ? {bones: rigged.bones, skeleton: rigged.skeleton, skinned: (mat2, nm) => rigged.skinned(m.geoAnim, mat2, nm), skinnedGeo: rigged.skinned} : buildBones(THREE, m, holder, extra);
      const {bones, skeleton, skinned} = built;
      const mat = ownMaterial(THREE, m, toon);
      const mesh = skinned(mat, 'char3d-body');
      mesh.castShadow = S.castShadow; mesh.receiveShadow = S.receiveShadow;
      const outline = skinned(m.outline, 'char3d-outline');
      const sil = skinned(toon.silhouetteMaterial(), 'char3d-silhouette'); sil.renderOrder = 2; sil.visible = false;
      // the blackout's edge light: the same skin and bones again, on the glow layer and no other (the main pass and the
      // see-through pass never draw it; visuals.js darkPass does, after the veil), out of sight until update() shows it.
      // Not renderOrder 3 and no userData.glow: visuals.js syncGlow would hand it back to layer 0 when the lights come up.
      const darkRim = skinned(toon.blackoutRimMaterial(), 'char3d-dark-rim'); darkRim.renderOrder = 2; darkRim.visible = false;
      darkRim.layers.set(rimLayer);
      const size = S.shadow.size[name] || S.shadow.fallback;
      const blob = new THREE.Mesh(blobGeo, blobMat); blob.renderOrder = 1; blob.scale.set(size[0], 1, size[1]); blob.name = 'char3d-shadow'; blob.visible = false;
      scene.add(blob);   // on the deck, not under the tipped holder
      scene.add(holder);
      const rest = restOf(type), rig = root.userData.rig, gain = {...(d.gain || {}), ...(S.gain[name] || {})};
      const follow = anim ? [] : d.bones.map((b, i) => {
        const src = SOURCE[b.name] && SOURCE[b.name](rig);
        return src ? {name: b.name, bone: bones[i], src, rest: rest[b.name] || src.position.clone(), bind: new THREE.Vector3().fromArray(b.pos), gain: gain[b.name] ?? 1} : null;
      }).filter(Boolean);
      const at = (...names) => { for (const n of names) { const i = bones.findIndex(b => b.name === n); if (i >= 0) return i; } return -1; };
      const boneOf = (...n) => bones[at(...n)] || null, inv = (...n) => skeleton.boneInverses[at(...n)] || null;
      const u = mat.userData.u;
      const lamp = S.lamp[name];
      if (lamp && u) u.tnEmit.value.set(lamp[0], lamp[1], lamp[2], lamp[3]);
      // the eyes: between the head joint and the crown, a little forward (a dog: its muzzle end, on the body bone)
      const J = d.joints || {}, quad = d.kind === 'quad';
      const eye = quad ? new THREE.Vector3(S.eyes.dog[0], d.max[1] * S.eyes.dog[1], d.max[2] * S.eyes.dog[2])
        : J.head && J.top ? new THREE.Vector3(J.head[0], (J.head[1] + J.top[1]) / 2, J.head[2] + S.eyes.forward) : new THREE.Vector3(0, d.max[1] * .88, S.eyes.forward);
      const c = {name, type, root, who, model: m, holder, mesh, outline, sil, darkRim, blob, bones, skeleton, follow, u, flash: 0, flinch: 0, shown: false, k: 1,
        lamp: lamp ? {at: new THREE.Vector3(lamp[0], lamp[1], lamp[2] + S.lampOut), bone: boneOf('chest', 'torso'), inv: inv('chest', 'torso')} : null,
        sackAt: name === 'santa' ? {at: new THREE.Vector3().fromArray(S.sackProp.back), bone: boneOf('chest', 'torso'), inv: inv('chest', 'torso')} : null,   // wave 3
        eye: {at: eye, bone: boneOf('head', 'body'), inv: inv('head', 'body')}, tiltK: 1, moved: 0,
        a: {x: NaN, y: NaN, dist: all.length * .37, idle: 9, gait: 'sneak', atk: who && who.attackTimer || 0, strike: 0, wind: 0, chasing: false, dieT: 0, lastHold: -1, cranking: 0, hold: null, wasHeld: false, hook: 0},
        state: {name: 'idle', phase: 0, k: 0, facing: 0, changed: false}, anim, byName: rigged ? rigged.byName : Object.fromEntries(bones.map(b => [b.name, b]))};
      if (anim) anim.on('*', e => { for (const fn of frameListeners) try { fn(e.name, c.who || 'santa', c.name, e); } catch (err) { console.error('chars3d onFrame', err); } });
      if (kit) try { c.gear = dress(c, kit, built.skinnedGeo); } catch (e) { console.warn('chars3d: no gear on ' + name, e); c.gear = null; }
      all.push(c);
      return c;
    }

    // ---- Playtest 8: the sculpted gear on one enemy (SETTINGS.gear, KITS, sculptor above) ----
    // A kit's geometry is built once for each (character, variant, skeleton) and shared by every man who wears it; what a
    // man has of his own is a material (his hit flash and his blood, as his body's), his lamps' levels and his sway.
    const GS = S.gear, gearGeos = new Map();
    let gearBase = null;
    function gearGeo(name, variant, rigged, bones) {
      const key = name + '/' + variant + '/' + (rigged ? 'rig' : 'pack');
      if (gearGeos.has(key)) return gearGeos.get(key);
      let out = null;
      try {
        const sc = sculptor(THREE, GS.ink, GS.inkWidth), index = {};
        bones.forEach((b, i) => { index[b.name] = i; });
        KITS[name].build(sc, variant, GS, rigged);
        out = sc.build(n => { let k = n, tries = 0; while (!(k in index) && tries++ < 6) k = boneFallback(k); return index[k] || 0; });
      } catch (e) { console.warn('chars3d: gear for ' + key + ' failed to build', e); out = null; }
      gearGeos.set(key, out);
      return out;
    }
    // what glows: the colour as typed by its channel's level, running to white over 1; a channel at 0 is not drawn at all
    const glowMaterial = () => {
      const mat = new THREE.ShaderMaterial({
        uniforms: {tnMark: toon.shared.tnMark, uLv: {value: new THREE.Vector3(1, 1, 1)}},
        vertexShader: `
          #include <common>
          #include <skinning_pars_vertex>
          attribute vec3 gcol; attribute float gk; uniform vec3 uLv; varying vec3 vGlow;
          void main() {
            #include <skinbase_vertex>
            #include <begin_vertex>
            #include <skinning_vertex>
            #include <project_vertex>
            float lv = gk < 0.5 ? uLv.x : (gk < 1.5 ? uLv.y : uLv.z);
            vGlow = mix(gcol * min(lv, 1.0), mix(gcol, vec3(1.0), 0.22), clamp(lv - 1.0, 0.0, 1.0));   // a hot optic keeps its own colour (0.6 went white in the dark)
            if (lv < 0.02) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          }`,
        fragmentShader: `
          uniform float tnMark; varying vec3 vGlow;
          void main() {
            gl_FragColor = vec4(vGlow, tnMark);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      });
      mat.name = 'gear-glow';
      return mat;
    };
    function dress(c, kit, skinGeo) {
      const variant = kit.variant ? kit.variant(c.who, c.type) : 'std', G = gearGeo(c.name, variant, !!c.anim, c.bones);
      if (!G || !skinGeo) return null;
      if (!gearBase) { gearBase = toon.material(null); gearBase.vertexColors = true; gearBase.name = 'toon-gear'; }
      const mat = toon.instanceMaterial ? toon.instanceMaterial(gearBase) : gearBase;
      const mesh = skinGeo(G.lit, mat, 'char3d-gear');
      const ink = skinGeo(G.ink, c.model.outline, 'char3d-gear-outline');
      const glow = G.glow ? skinGeo(G.glow, glowMaterial(), 'char3d-gear-glow') : null;
      if (glow) glow.userData.glow = true;   // visuals.js syncGlow: over the veil while it is dark
      // the dark's edge light on the gear too (the body's own material: its colour and strength are set once, in rimLight)
      const rim = skinGeo(G.ink, c.darkRim.material, 'char3d-gear-dark-rim'); rim.renderOrder = 2; rim.visible = false; rim.layers.set(rimLayer);
      const sway = (kit.sway || []).map(d => ({...d, bone: c.byName[d.bone], st: {}})).filter(d => d.bone);
      const bulk = c.anim ? (kit.bulk || []).map(d => ({bone: c.byName[d.bone], child: (d.child && c.byName[d.child]) || null, s: d.scale})).filter(d => d.bone) : [];
      return {kit, variant, mesh, ink, glow, rim, u: mat.userData.u || null, lv: glow ? glow.material.uniforms.uLv.value : null, sway, bulk,
        phase: all.length * 1.7, t: 0, alert: 0, x: NaN, y: NaN, angle: NaN, triangles: G.triangles};
    }
    // Per frame, for a man who is drawn: the kit he should be wearing (a wave can re-arm him), his lamps, his sway.
    function gearFrame(c, g, dt, realDt) {
      const E = c.gear, K = E.kit, A = window.PortAnim3D;
      const want = K.variant ? K.variant(g, c.type) : 'std';
      if (want !== E.variant) {
        const G = gearGeo(c.name, want, !!c.anim, c.bones);
        if (G) { E.mesh.geometry = G.lit; E.ink.geometry = E.rim.geometry = G.ink; if (E.glow && G.glow) E.glow.geometry = G.glow; }
        E.variant = want;
      }
      if (E.u && c.u) { E.u.tnFlash.value.w = c.u.tnFlash.value.w; E.u.tnGore.value = c.u.tnGore.value; }
      E.rim.visible = c.darkRim.visible;
      // some muscle on a limb: its bone a little wider, and its child that much narrower again (the player has just set both)
      for (const b of E.bulk) {
        b.bone.scale.x *= b.s[0]; b.bone.scale.y *= b.s[1]; b.bone.scale.z *= b.s[2];
        if (b.child) { b.child.scale.x /= b.s[0]; b.child.scale.y /= b.s[1]; b.child.scale.z /= b.s[2]; }
      }
      E.t += Math.max(0, realDt || 0);
      const down = Stealth.isDown(g), GL = GS.glow;
      if (E.lv) {
        // his visor and eyes: low on patrol, up when something has his attention, burning and pulsing when he is after
        // Santa, flaring on his own blow; guttering when he is knocked out, dark when he is dead
        const hot = down ? 0 : g.state === 'chase' || g.windup > 0 || (g.boss && g.bossAction) ? 1 : (g.suspicion > .3 || g.state === 'search' || g.state === 'investigate' || g.state === 'alert') ? GL.wary : 0;
        E.alert += (hot - E.alert) * Math.min(1, Math.max(0, realDt || 0) * GL.rate);
        const life = g.state === 'dead' ? 0 : down ? GL.down * (.6 + .4 * Math.sin(E.t * 23 + E.phase)) : 1;
        const pulse = 1 + GL.pulse * Math.sin(E.t * GL.pulseRate + E.phase) * E.alert, bark = c.state.name === 'strike' || c.state.name === 'windup' ? GL.bark : 1;
        E.lv.set(GL.steady * life, (GL.idle + (GL.alert - GL.idle) * E.alert) * pulse * bark * life, ((E.t * GL.blinkHz + E.phase) % 1 < GL.blinkDuty ? 1 : GL.blinkOff) * life);
      }
      if (E.sway.length) {
        // what hangs off him trails where he carries it: his speed in his own frame, how fast he is turning, and
        // whatever anim3d.js's punch layer says just hit him (its player's `jolt`, taken here)
        const step = Math.max(0, Math.min(.1, dt || 0));
        let fwdV = 0, sideV = 0, spin = 0;
        if (step > 0 && Number.isFinite(E.x) && Number.isFinite(g.angle)) {
          const vx = (g.x - E.x) / step, vy = (g.y - E.y) / step, ca = Math.cos(g.angle), sa = Math.sin(g.angle);
          if (Math.hypot(vx, vy) < 14) { fwdV = vx * ca + vy * sa; sideV = vx * sa - vy * ca; }
          const da = g.angle - E.angle; spin = Math.max(-8, Math.min(8, -Math.atan2(Math.sin(da), Math.cos(da)) / step));
        }
        if (step > 0) { E.x = g.x; E.y = g.y; E.angle = g.angle; }
        const jolt = c.anim ? c.anim.jolt || 0 : 0;
        if (c.anim && step > 0) c.anim.jolt = 0;
        for (const s of E.sway) {
          if (A && A.sway && step > 0) A.sway(s.st, {fwd: fwdV, side: sideV, spin, out: s.out || 0, jolt, t: E.t + E.phase, gain: s.gain}, step);
          const rest = s.rest || ZERO2;
          s.bone.rotation.set(rest[0] + (s.st.pitch || 0) * (s.pitch || 1), 0, rest[1] + (s.st.roll || 0) * (s.roll || 1));
        }
      }
    }
    const ZERO2 = [0, 0];

    // ---- the camera this frame (as sprites3d.js reads it)
    const fwd = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3(), v = new THREE.Vector3(), v2 = new THREE.Vector2();
    const tiltQ = new THREE.Quaternion(), ident = new THREE.Quaternion(), m4 = new THREE.Matrix4();
    let fold = false, elev = 0, ppt = 78, bufW = 1600, bufH = 900, cam = null;
    function cameraBasis(camera) {
      cam = camera;
      camera.updateMatrixWorld();
      camera.getWorldDirection(fwd);
      right.setFromMatrixColumn(camera.matrixWorld, 0); up.setFromMatrixColumn(camera.matrixWorld, 1);
      fold = !!camera.isOrthographicCamera && -fwd.y > .3;
      elev = Math.atan2(-fwd.y, Math.hypot(fwd.x, fwd.z));
      renderer.getDrawingBufferSize(v2); bufW = v2.x; bufH = v2.y;
      ppt = fold ? bufH * camera.zoom / (camera.top - camera.bottom) : 78;
    }
    const SP = () => window.PortSprites ? PortSprites.SETTINGS : {cellTiles: 224 / (900 / 11.5), fpCell: 3.9, scale: {}};
    // The scale that puts the figure at its sprite's height on screen (see FIT at the top).
    function fitScale(c, forceOverhead = false) {
      const sp = SP(), px = S.spritePx[c.name] || 280, per = (sp.scale && sp.scale[c.name]) || 1, own = S.fit[c.name] || 1;
      if (fold) return px / 448 * sp.cellTiles * per / screenSpan(c.model, Math.max(0, elev - S.tilt * DEG)) * own;
      if (forceOverhead) {
        const cs = window.PortCamera && PortCamera.SETTINGS || {followDistance: 11.3, height: 12.5};
        const ovElev = Math.atan2(cs.height, cs.followDistance);
        return px / 448 * sp.cellTiles * per / screenSpan(c.model, Math.max(0, ovElev - S.tilt * DEG)) * own;
      }
      return px / 448 * sp.fpCell * per / screenSpan(c.model, S.spriteView * DEG) * own;
    }
    function pose(c, dt, realDt, ctx) {
      const h = c.holder, r = c.root, rig = r.userData.rig || {}, inDrop = !!(ctx && ctx.drop);
      // on the deck (down, dying) the tip goes: a body lying flat must lie on the deck
      const flat = c.anim ? (c.state.name === 'down' || c.state.name === 'die' ? 1 : 0) : Math.max(0, Math.min(1, rig.down || 0));
      c.tiltK += Math.max(-realDt * 4, Math.min(realDt * 4, (1 - flat) - c.tiltK));
      if (!c.anim) c.tiltK = 1 - flat;
      c.k = fitScale(c, inDrop);
      h.position.copy(r.position);
      if (fold && S.tilt) { tiltQ.setFromAxisAngle(right, -S.tilt * DEG * c.tiltK); h.quaternion.copy(tiltQ).multiply(r.quaternion); }
      else h.quaternion.copy(r.quaternion);
      h.scale.copy(r.scale).multiplyScalar(c.k);
      const st = S.stand[c.name];
      if (st) h.position.add(v.set(st[0], st[1], st[2]).multiply(h.scale).applyQuaternion(r.quaternion));
      const wide = S.wide[c.name]; if (wide && wide !== 1) { h.scale.x *= wide; h.scale.z *= wide; }
      // wave 5: off the deck (the Frost Stomp's leap), he rides player.jumpY up above his shadow
      const jumpY = c === santaC && !inDrop ? Math.max(0, player.jumpY || 0) : 0;
      if (jumpY > r.position.y) h.position.y += jumpY - r.position.y;
      if (fold && S.snap && cam) {   // whole screen pixels, so texels and the line don't shimmer as the camera glides
        v.copy(h.position).project(cam);
        const px = (v.x * .5 + .5) * bufW, py = (v.y * .5 + .5) * bufH;
        h.position.addScaledVector(right, (Math.round(px) - px) / ppt).addScaledVector(up, (Math.round(py) - py) / ppt);
      }
      // task 187's clips, when it has this character; else the pack's first-pass skin follows the old rig
      if (c.anim) drive(c, inDrop ? realDt : dt, ctx);
      else for (const f of c.follow) {
        f.bone.position.copy(f.bind).add(f.src.position).sub(f.rest);
        if (f.gain === 1) f.bone.quaternion.copy(f.src.quaternion); else f.bone.quaternion.copy(ident).slerp(f.src.quaternion, f.gain);
        f.bone.scale.copy(f.src.scale);
      }
      const big = r.scale.x > .5 && (!inDrop || ctx.dropPhase === 'landed');
      c.blob.visible = big;
      if (big) { const s = c.blob.scale; c.blob.position.set(r.position.x, .021, r.position.z); const z = S.shadow.size[c.name] || S.shadow.fallback; s.set(z[0] * r.scale.x, 1, z[1] * r.scale.x); if (jumpY > 0) { s.x /= 1 + jumpY * .35; s.z /= 1 + jumpY * .35; } }
    }
    // A point of the mesh (its packed space) where the bone it rides has carried it, in the world.
    function carried(c, p, out) {
      c.holder.updateMatrixWorld(true);
      if (p.bone && p.inv) return out.copy(p.at).applyMatrix4(m4.multiplyMatrices(p.bone.matrixWorld, p.inv));
      return out.copy(p.at).applyMatrix4(c.holder.matrixWorld);
    }

    // ---- state: sprites3d.js's mapping (santaFrame / guardFrame), from the same things it reads
    const stepOf = (k, marks) => { let i = 0; while (i < marks.length && k >= marks[i]) i++; return i; };
    function emit(c, name, extra) {
      const st = c.state;
      st.changed = st.name !== name;
      st.name = name; Object.assign(st, extra);
      if (st.changed) for (const fn of listeners) try { fn(name, c.who || 'santa', c.name, st); } catch (e) { console.error('chars3d onState', e); }
    }
    function santaState(c, dt, realDt, ctx) {
      const A = c.a, health = ctx.health == null ? 100 : ctx.health;
      const moved = Number.isFinite(A.x) ? Math.hypot(player.x - A.x, player.y - A.y) : 0;
      A.x = player.x; A.y = player.y;
      const walking = dt > 0 && moved > 1e-4 && moved < 1;
      c.moved = walking ? moved : 0; c.state.walking = walking;
      const held = combat.held, swing = combat.swing, toss = combat.throwing, bag = sack && sack.bagging;
      if (held && !A.wasHeld) A.hook = 4 / 12;   // the hook's four frames at 12 fps, then he holds the man
      A.wasHeld = !!held; A.hook = Math.max(0, A.hook - dt);
      const hold = levelController && levelController.holding, hp = hold ? hold.p : -1;
      A.cranking = hp > 0 && hp !== A.lastHold ? .15 : Math.max(0, A.cranking - realDt);
      A.lastHold = hp;
      // task 241: what he is working (its prompt) and how far the bar is, kept through the cranking tail after the
      // objective completes (level.js drops `holding` that frame), so the clip fits it to the end (anim3d.js holdOn)
      if (hold && hp > 0) A.hold = {text: hold.text, p: hp}; else if (!(A.cranking > 0)) A.hold = null;
      const facing = player.angle;
      if (health <= 0) { A.dieT += realDt; return emit(c, 'die', {k: Math.min(1, A.dieT / S.dieKneel), phase: A.dieT < S.dieKneel ? 0 : 1, facing}); }
      A.dieT = 0;
      if (toss) return emit(c, 'throw', {k: toss.k, phase: stepOf(toss.k, [.16, toss.release || .4, .72]), facing});
      if (swing) return emit(c, 'swing', {k: swing.k, phase: stepOf(swing.k, [.14, swing.hitAt - .07, .88]), facing});
      if (player.roll) { const k = player.roll.t / player.roll.time; return emit(c, 'roll', {k, phase: Math.min(3, Math.floor(k * 4)), facing: player.roll.dir}); }   // task 235
      if (combat.shiv) { const sv = combat.shiv; return emit(c, 'shiv', {k: sv.k, phase: stepOf(sv.k, [.16, sv.hitAt - .06, .8]), facing}); }   // task 237: the stab out of the roll
      if (A.hook > 0) return emit(c, 'hook', {k: 1 - A.hook * 3, phase: Math.min(3, Math.floor((1 - A.hook * 3) * 4)), facing});
      if (bag) return emit(c, 'bag', {k: 0, phase: 0, facing: Math.atan2(bag.g.y - player.y, bag.g.x - player.x)});
      if (held) return emit(c, 'hold', {k: 1, phase: 3, facing});
      if (A.cranking > 0) return emit(c, 'crank', {k: hp, phase: 0, facing, hold: window.PortAnim3D ? PortAnim3D.holdKind(A.hold && A.hold.text) : null});
      if (keys && (keys.has('KeyB') || keys.has('AltLeft')) && (!moves || moves.can('fight', 'sneak')) && !walking) return emit(c, 'block', {k: 0, phase: 0, facing});
      // Low health no longer swaps his gait for the hunched hurt shuffle: he keeps his upright stride (flinch, bloody portrait and gore say it)
      if (walking) { A.idle = 0; A.dist += moved; A.gait = player.running ? 'walk' : 'sneak'; } else A.idle += dt;
      const gait = A.gait === 'hurt' || !A.gait ? 'sneak' : A.gait;
      if (!walking && player.crouch) return emit(c, 'crouch', {k: 0, phase: 0, facing});   // task 235
      if (!walking && A.idle >= S.idleAfter) return emit(c, 'idle', {k: 0, phase: 0, facing});
      const cyc = A.dist / S.stride[gait];
      return emit(c, gait, {k: cyc - Math.floor(cyc), phase: Math.floor(cyc * 4) % 4, facing});
    }
    function guardState(c, g, dt) {
      const a = c.a, kind = c.name;
      const moved = Number.isFinite(a.x) ? Math.hypot(g.x - a.x, g.y - a.y) : 0;
      a.x = g.x; a.y = g.y;
      const walking = dt > 0 && moved > 1e-4 && moved < 1;
      c.moved = walking ? moved : 0; c.state.walking = walking;
      if (walking) a.dist += moved;
      const down = Stealth.isDown(g), timer = g.attackTimer || 0;
      if (!down && g.state === 'chase' && a.chasing && timer > a.atk + .5 && !(g.stagger > 0) && (a.wind > 0 || a.atk <= .1)) a.strike = S.strike[kind] || .2;
      a.atk = timer; a.chasing = g.state === 'chase';
      a.strike = Math.max(0, a.strike - dt); a.wind = g.windup || 0;
      const facing = g.angle;
      if (down) { a.strike = 0; return emit(c, 'down', {k: 1, phase: (g.koSpin || 0) > 0 ? 0 : 1, facing}); }
      if (g.state === 'held' || g.flinch > 0 || g.stagger > 0) return emit(c, 'hurt', {k: 0, phase: 0, facing});
      if (a.strike > 0) return emit(c, 'strike', {k: 1 - a.strike / (S.strike[kind] || .2), phase: 0, facing});
      if (g.windup > 0) return emit(c, 'windup', {k: 0, phase: 0, facing});
      if (g.state === 'chase' && g.seesSanta && !walking && kind !== 'deck_hand') return emit(c, 'aim', {k: 0, phase: 0, facing});
      const cyc = a.dist / (S.stride[kind] || 1.7);
      if (walking) return emit(c, 'walk', {k: cyc - Math.floor(cyc), phase: Math.floor(cyc * 4) % 4, facing});
      return emit(c, 'idle', {k: 0, phase: 0, facing});
    }

    // ---- task 187's player: the state goes in through its own driveSanta / driveGuard (they take the game's objects, as
    // sprites3d.js does, and pick the clip, the one-shots and the clocks); the pose comes out onto the bones.
    const frameListeners = [];
    function drive(c, dt, ctx) {
      const A = window.PortAnim3D, p = c.anim, a = c.a;
      try {
        if (c.who) A.driveGuard(p, c.who, dt, c.moved, Stealth.isDown(c.who));
        else {
          // the climb out of the bag: a cutscene's own clock when the Death / Rebirth scene sets one (player.rebirthK, 0..1), else sack.js's countdown
          const health = ctx && ctx.health != null ? ctx.health : 100,
            rb = player.rebirthK != null ? player.rebirthK : (sack && sack.rebirth > 0 ? 1 - Math.min(1, sack.rebirth / S.rebirth) : null);
          const bag = (sack && sack.bagging) || null;
          // men in the sack: while he heaves a fresh one onto his shoulder it is already filling out with him, so the mesh's
          // own sack comes back from under the prop on its way to the new size (combat.js adds the man as bagging ends)
          const load = (Number(combat.sackLoad) || 0) + (bag ? smooth01((bag.k - PS.bag.cinch) / (1 - PS.bag.cinch)) : 0);
          A.driveSanta(p, {health, walking: c.state.walking, running: !!player.running, toss: combat.throwing || null, swing: combat.swing || null, held: combat.held || null,
            dragging: combat.dragging || null, bag, cranking: a.cranking > 0, aiming: false, rebirth: rb,
            roll: player.roll ? {k: player.roll.t / player.roll.time} : null, crouch: !!player.crouch,   // task 235
            shiv: combat.shiv || null,   // task 237
            hold: a.hold || null, sackLoad: combat.sackLoad == null ? combat.sackLoad : load,   // task 241: what the hold is on (the clip for it); men in the sack (its size)
            dropPhase: (ctx && ctx.dropPhase) || null,         // wave 4: skydive / chute / drop_land during The Drop
            stomp: (ctx && ctx.stomp) || player.stomp || null, melee: (ctx && ctx.melee) || (combat && combat.melee) || null,   // wave 5: the Frost Stomp, the finishers
            wall: (ctx && ctx.wall) || player.wall || null, wallKnock: (ctx && ctx.wallKnock) || player.wallKnock || 0,       // wave 5: back to the wall, the knock
            block: !!(keys && (keys.has('KeyB') || keys.has('AltLeft')) && (!moves || moves.can('fight', 'sneak'))), finale: ctx && ctx.mode === 'finale'}, dt, c.moved);
        }
        p.apply(c.bones);
      } catch (e) { console.warn('chars3d: anim3d failed on ' + c.name, e); }
    }

    // Off the frame (with room for his height and his shadow): nothing to draw, nothing to pose.
    function offscreen(root) {
      if (!S.cull || !cam) return false;
      if (fold && (Math.abs(root.position.x - santa.position.x) > 26 || Math.abs(root.position.z - santa.position.z) > 26)) return true;   // wave 4: far off the box, no projection needed
      v.copy(root.position).project(cam);
      return Math.abs(v.x) > S.cull || Math.abs(v.y) > S.cull + .15 || v.z > 1;
    }

    // ---- the one-frame check: Santa's 3D silhouette against the sheet frame his sprite is on right now.
    // The mesh is drawn alone, flat, into a small target with the game's camera, and the sheet cell's own
    // alpha is laid over it feet to feet (the sprite's anchor on the actor's position), one sheet pixel to
    // one screen pixel as the game draws it. Returns how much the two shapes overlap (intersection over
    // union), and the 3D figure's height and width as a share of the sprite's. sprites3d.js is only read.
    let maskTarget = null, maskMat = null;
    function checkSilhouette(c = santaC, sp = sprites && sprites.santa, picture = false) {
      if (!c || !cam || !sp || !sp.sheet || !window.SpritePack) return null;
      const sheet = SpritePack.sheet(sp.sheet), img = sheet && sheet.image;
      if (!img) return null;
      const count = x => Array.isArray(x) ? x.length : x, cols = count(sheet.cols), rows = count(sheet.rows);
      const cw = img.width / cols, ch = img.height / rows, kind = sp.kind;
      const SPS = SP(), anchor = (SPS.anchor && SPS.anchor[kind]) || [224, 332];
      const ax = anchor[0] / 448 * cw, ay = anchor[1] / 448 * ch;
      // the sheet cell
      const cv = document.createElement('canvas'); cv.width = cw; cv.height = ch;
      const g2 = cv.getContext('2d');
      if (sp.flip) { g2.translate(cw, 0); g2.scale(-1, 1); }
      g2.drawImage(img, sp.col * cw, sp.row * ch, cw, ch, 0, 0, cw, ch);
      const a = g2.getImageData(0, 0, cw, ch).data;
      // the mesh, alone and flat
      if (!maskTarget) { maskTarget = new THREE.WebGLRenderTarget(bufW, bufH, {depthBuffer: true}); maskMat = new THREE.MeshBasicMaterial({color: 0xffffff, fog: false}); }
      if (maskTarget.width !== bufW || maskTarget.height !== bufH) maskTarget.setSize(bufW, bufH);
      const keep = {mask: cam.layers.mask, over: scene.overrideMaterial, bg: scene.background, target: renderer.getRenderTarget(), auto: renderer.shadowMap.autoUpdate, vis: c.holder.visible, fog: scene.fog};
      const px = new Uint8Array(cw * ch * 4);
      v.copy(c.root.position).project(cam);
      const fx = Math.round((v.x * .5 + .5) * bufW), fy = Math.round((v.y * .5 + .5) * bufH), z = ppt / (bufH / 11.5) * (bufW / 1600);   // a sheet pixel in buffer pixels (1 at the game's own zoom)
      try {
        c.holder.visible = true; c.mesh.layers.set(30); cam.layers.set(30);
        scene.overrideMaterial = maskMat; scene.background = null; scene.fog = null; renderer.shadowMap.autoUpdate = false;
        renderer.setRenderTarget(maskTarget); renderer.setClearColor(0x000000, 0); renderer.clear();
        renderer.render(scene, cam);
        const w = Math.round(cw * z), h = Math.round(ch * z), x0 = Math.round(fx - ax * z), y0 = Math.round(fy - (ch - ay) * z);
        const raw = new Uint8Array(w * h * 4);
        if (x0 >= 0 && y0 >= 0 && x0 + w <= bufW && y0 + h <= bufH) renderer.readRenderTargetPixels(maskTarget, x0, y0, w, h, raw);
        for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {   // nearest, and the right way up
          const sx = Math.min(w - 1, Math.floor(x * z)), sy = Math.min(h - 1, Math.floor((ch - 1 - y) * z));
          px[(y * cw + x) * 4] = raw[(sy * w + sx) * 4];
        }
      } finally {
        c.mesh.layers.set(0); cam.layers.mask = keep.mask; scene.overrideMaterial = keep.over; scene.background = keep.bg; scene.fog = keep.fog;
        renderer.shadowMap.autoUpdate = keep.auto; renderer.setRenderTarget(keep.target); c.holder.visible = keep.vis;
      }
      let both = 0, either = 0;
      const box = () => ({x0: 1e9, x1: -1, y0: 1e9, y1: -1}), A = box(), B = box();
      const grow = (b, x, y) => { if (x < b.x0) b.x0 = x; if (x > b.x1) b.x1 = x; if (y < b.y0) b.y0 = y; if (y > b.y1) b.y1 = y; };
      for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
        const i = (y * cw + x) * 4, s2 = a[i + 3] > 127, m = px[i] > 127;
        if (s2) grow(A, x, y); if (m) grow(B, x, y);
        if (s2 && m) both++; if (s2 || m) either++;
      }
      let image = null;
      if (picture) {   // the two shapes over each other: sheet only blue, mesh only red, both white
        const im = g2.createImageData(cw, ch);
        for (let i = 0; i < cw * ch * 4; i += 4) { const s2 = a[i + 3] > 127, m = px[i] > 127; im.data[i] = m ? 255 : s2 ? 60 : 12; im.data[i + 1] = s2 && m ? 255 : s2 ? 110 : m ? 50 : 16; im.data[i + 2] = s2 ? 255 : m ? 60 : 26; im.data[i + 3] = 255; }
        g2.setTransform(1, 0, 0, 1, 0, 0); g2.putImageData(im, 0, 0); image = cv.toDataURL('image/png');
      }
      if (A.x1 < 0 || B.x1 < 0) return {iou: 0, height: 0, width: 0, frame: sp.sheet + ' col ' + sp.col + ' row ' + sp.row};
      return {iou: both / either, height: (B.y1 - B.y0 + 1) / (A.y1 - A.y0 + 1), width: (B.x1 - B.x0 + 1) / (A.x1 - A.x0 + 1),
        top: (B.y0 - A.y0) / ch, bottom: (B.y1 - A.y1) / ch, image, frame: sp.sheet + ' col ' + sp.col + ' row ' + sp.row + (sp.flip ? ' flipped' : '')};
    }

    let santaC = null;
    const guardC = guards.map(() => null);
    const kindOf = g => g.boss ? S.boss : S.kind[g.type] || null;
    const hideSpriteSilhouettes = () => { for (const o of scene.children) if (o.name === 'sprite-silhouette') o.visible = false; };
    const tint = (c, guard) => {
      const VS = visuals.settings, u = c.sil.material.uniforms;
      u.color.value.set(guard ? (VS.guardSilhouetteColor ?? 0x5c89b8) : VS.silhouetteColor);
      if (u.rim) u.rim.value.set(guard ? (VS.guardSilhouetteRim ?? 0xcfe8ff) : (VS.silhouetteRim ?? 0xffe8c2));
      u.opacity.value = guard ? (VS.guardSilhouetteOpacity ?? .45) : VS.silhouetteOpacity;
    };
    const goreOf = health => { for (const [at, amt] of S.gore.santa) if (health <= at) return amt; return 0; };
    // The blackout's edge light on one character: k its strength (0 puts it away), in `color`.
    const rimLight = (c, k, color) => {
      const on = k > .004;
      c.darkRim.visible = on;
      if (on) { const u = c.darkRim.material.uniforms; u.color.value.set(color); u.opacity.value = Math.min(1, k); }
    };

    // RUDOLF: rudolf.js places the lamp from PortRudolf.SETTINGS.chest* (one function, by design, so it
    // follows whatever is drawn). While Santa is a mesh those are the mesh's own disc, wherever his
    // torso has carried it; when he isn't, they go back to what rudolf.js shipped with.
    const R = window.PortRudolf && PortRudolf.SETTINGS, chest = R ? {chestHeight: R.chestHeight, chestForward: R.chestForward, chestSide: R.chestSide} : null;
    const lampC = new THREE.Color(), lampHot = new THREE.Color();
    function lampOn(c) {
      const b = opts.blackout || null, amount = b ? b.amount || 0 : 0;
      const lit = b && b.light === 'rudolf' && b.nose !== false ? amount : 0;
      if (c.u) { lampC.set(S.lampOff).lerp(lampHot.set(S.lampColor), lit); c.u.tnEmitColor.value.set(lampC.r, lampC.g, lampC.b, c.lamp ? 1 : 0); }
      if (!R || !c.lamp) return;
      carried(c, c.lamp, v);
      const fx = Math.cos(player.angle), fz = Math.sin(player.angle), dx = v.x - player.x, dz = v.z - player.y;
      lampMoved = true;
      R.chestHeight = v.y; R.chestForward = dx * fx + dz * fz; R.chestSide = dx * -fz + dz * fx;
    }
    let lampMoved = false;
    function lampBack() { if (R && chest && lampMoved) { Object.assign(R, chest); lampMoved = false; } }   // once, so nobody else's change to them is undone

    // ---- Wave 3: the sack on its drawstring, for the one-handed helicopter swing and smash (SETTINGS.sackProp).
    // Chunky burlap under the same toon material and dark line as the figures, so it reads the same lit or in the Rudolph
    // Protocol's dark; a taut cream rope from his left fist (the posed `hand1` bone) to its cinched neck. Visible only
    // while Santa is drawn as a rigged mesh and combat.swing runs. Beats on combat.swing.k (visuals.js swingSack's):
    //   0 .. grab        off his back, up to his raised fist, the rope going taut
    //   grab .. twirl    whirled round and round over his head, the rope let out, the sack stretched along its pull
    //   twirl .. hitAt   up over the top and whipped straight down: on the target's head (in reach, still up) or the deck
    //   hitAt .. +squash flattened through the hitstop, a burst where it lands, a bounce
    //   .. 1             arced back over his left shoulder onto his back, where the mesh's own sack takes over again
    const PS = S.sackProp, UP = new THREE.Vector3(0, 1, 0);
    const sackProp = (() => {
      const cv = document.createElement('canvas'); cv.width = cv.height = 32;
      const x2 = cv.getContext('2d'), hex = c => '#' + new THREE.Color(c).getHexString();
      x2.fillStyle = hex(PS.color); x2.fillRect(0, 0, 32, 32);
      for (let i = 0; i < 32; i += 2) { x2.fillStyle = i % 4 ? 'rgba(0,0,0,.14)' : 'rgba(255,236,200,.12)'; x2.fillRect(i, 0, 1, 32); x2.fillRect(0, i, 32, 1); }   // the weave
      x2.fillStyle = hex(PS.patch); x2.fillRect(9, 11, 9, 8);   // Luke's patch, stitched in rope
      x2.fillStyle = hex(PS.rope); for (let j = 0; j < 4; j++) { x2.fillRect(8, 12 + j * 2, 1, 1); x2.fillRect(18, 12 + j * 2, 1, 1); }
      const tex = new THREE.CanvasTexture(cv);
      const cloth = toon.material(tex), cord = toon.material(null), line = toon.outlineMaterial();
      cord.color.set(PS.rope);
      const root = new THREE.Group(); root.name = 'char3d-sack-prop'; root.visible = false; scene.add(root);
      const body = new THREE.Group(); root.add(body);
      const shape = new THREE.Group(); body.add(shape);   // squash and stretch here: local y runs up the sack to its neck
      const piece = (geo, mat, parent, at, sc) => {
        const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.frustumCulled = false;
        if (at) m.position.fromArray(at); if (sc) m.scale.fromArray(sc);
        const o = new THREE.Mesh(geo, line); o.frustumCulled = false; m.add(o);   // the dark line round it
        parent.add(m); return m;
      };
      const ball = new THREE.SphereGeometry(1, 10, 8);
      piece(ball, cloth, shape);
      // the bulges of what's in it (a man's shoulder, a knee), out with the load
      const lumps = [[-.5, -.32, -.42], [.46, .02, -.5], [-.06, -.52, .38]].map(p => piece(ball, cloth, shape, p, [.5, .48, .48]));
      const neck = new THREE.Group(); neck.position.y = .9; shape.add(neck);
      const shut = piece(new THREE.CylinderGeometry(.36, .2, .38, 8), cloth, neck, [0, .16, 0]);   // cinched: the gathered neck over the tie
      const tie = piece(new THREE.TorusGeometry(.22, .07, 5, 10), cord, neck, [0, .04, 0]); tie.rotation.x = Math.PI / 2;
      // Open (the bagging): in place of the neck, a wide cuff with no lid, nearly the sack's own width (in the ball's radii,
      // as the ball is), with a rolled lip round the top, the drawstring slack round it, a dark wall inside and the dark of
      // the sack at the bottom, so from the camera it is a hole a man goes down. Its foot is inside the ball, so ball,
      // cuff and hole close a shell. sackMouth() spreads it (PS.open has its shape; the bag's `mouth` is it at full width).
      const O = PS.open, open = new THREE.Group(); open.visible = false; shape.add(open);
      const cuffGeo = new THREE.CylinderGeometry(O.top, O.foot, O.rim - O.from, 12, 1, true), mid = (O.rim + O.from) / 2;
      piece(cuffGeo, cloth, open, [0, mid, 0]);
      const wall = new THREE.Mesh(cuffGeo, new THREE.MeshBasicMaterial({color: PS.inside, side: THREE.BackSide})); wall.frustumCulled = false;
      wall.position.y = mid; wall.scale.set(.985, 1, .985); open.add(wall);
      const hole = new THREE.Mesh(new THREE.CircleGeometry(O.foot + (O.top - O.foot) * (O.dark - O.from) / (O.rim - O.from) - .03, 12), new THREE.MeshBasicMaterial({color: PS.hole})); hole.frustumCulled = false;
      hole.rotation.x = -Math.PI / 2; hole.position.y = O.dark; open.add(hole);
      const lipMat = toon.material(null); lipMat.color.set(PS.lip);
      const lip = piece(new THREE.TorusGeometry(O.top, .07, 5, 14), lipMat, open, [0, O.rim, 0]); lip.rotation.x = Math.PI / 2;
      const slack = piece(new THREE.TorusGeometry(O.foot + (O.top - O.foot) * .55 + .03, .045, 5, 14), cord, open, [0, O.from + (O.rim - O.from) * .55, 0]); slack.rotation.x = Math.PI / 2;
      // the drawstring's two loose ends, out of the knot once it is pulled tight (they flick as the sack squirms)
      const knot = new THREE.Group(); knot.position.set(0, .93, 0); knot.visible = false; shape.add(knot);
      const tailGeo = new THREE.CylinderGeometry(.03, .045, .5, 4); tailGeo.translate(0, -.25, 0);
      const tails = [-1, 1].map(s => { const t = piece(tailGeo, cord, knot, [.07 * s, 0, .24]); t.rotation.set(.5, 0, .45 * s); return t; });
      const rope = piece(new THREE.CylinderGeometry(1, 1, 1, 5), cord, root);
      return {root, body, shape, lumps, rope, neck, shut, open, tie, knot, tails, on: false, prevK: -1, head: null, hit: new THREE.Vector3(), from: new THREE.Vector3(), shown: 0,
        // the bagging (bagSackProp): where it stands and who for; the middle of its rim in the world, how wide, and how high the dark inside it is
        bag: null, mouth: new THREE.Vector3(), rim: 0, dark: 0};
    })();
    const smooth01 = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
    const pFist = new THREE.Vector3(), pElbow = new THREE.Vector3(), pBack = new THREE.Vector3(), pAt = new THREE.Vector3(), pDir = new THREE.Vector3(),
      pCtl = new THREE.Vector3(), pEnd = new THREE.Vector3(), pNeck = new THREE.Vector3(), pQ = new THREE.Quaternion(), pQ2 = new THREE.Quaternion();
    const bez = (out, a, b, c2, t) => out.set(0, 0, 0).addScaledVector(a, (1 - t) * (1 - t)).addScaledVector(b, 2 * (1 - t) * t).addScaledVector(c2, t * t);
    // How far the mesh's own sack is tucked away (anim3d.js `stow`): before he is posed, so it is this frame's.
    function stowSack(c) {
      const sw = combat && combat.swing, bag = !sw && sack && sack.bagging, BT = PS.bag.stow;
      if (!c.anim) return;
      c.anim.stow = !c.byName.hand1 ? 0 : sw ? smooth01(sw.k / PS.stow[0]) * (1 - smooth01((sw.k - (1 - PS.stow[1])) / PS.stow[1]))
        : bag ? smooth01(bag.k / BT[0]) * (1 - smooth01((bag.k - (1 - BT[1])) / BT[1])) : 0;   // the bagging: the prop is the sack, start to finish
    }
    // The mouth, in the cinched neck's widths: 1 tied (the swing's sack), under it pulled tight, over it the open cuff
    // spread that far (PS.bag.mouth is the cuff at its own full width). `tight` 0..1: the drawstring's ends out of the knot.
    function sackMouth(m, tight) {
      const P = sackProp, wide = m > 1.12, w = m / PS.bag.mouth;
      P.open.visible = wide; P.neck.visible = !wide;
      if (wide) P.open.scale.set(w, 1, w); else P.neck.scale.set(m, 1, m);
      P.tie.scale.setScalar(1 + .22 * tight);
      P.knot.visible = !wide && tight > .02;
      if (P.knot.visible) P.knot.scale.setScalar(tight);
    }
    function hideSackProp() { const P = sackProp; P.root.visible = false; P.on = false; P.prevK = -1; P.head = null; P.bag = null; }
    function placeSackProp(c) {
      const sw = combat && combat.swing, bag = !sw && sack && sack.bagging, P = sackProp;
      if ((!sw && !bag) || !c || !c.shown || !c.anim || !c.byName.hand1 || !c.sackAt) { hideSackProp(); if (c && c.anim) c.anim.stow = 0; return; }
      if (bag) { P.on = false; P.head = null; bagSackProp(c, bag); return; }
      if (P.bag) { P.bag = null; P.prevK = -1; }
      sackMouth(1, 0);
      const k = Math.max(0, Math.min(1, sw.k)), h = sw.hitAt || .7, heavy = !!sw.heavy, kind = heavy ? 'slam' : 'sack';
      if (!P.on || k < P.prevK - .2) { P.on = true; P.prevK = -1; P.head = null; }   // a fresh swing
      const sc = c.holder.scale.y, a = player.angle, fx = Math.cos(a), fz = Math.sin(a);
      // his fist: the left hand's joint, a little on past the wrist along the forearm
      c.holder.updateMatrixWorld(true);
      c.byName.hand1.getWorldPosition(pFist); (c.byName.arm1b || c.byName.hand1).getWorldPosition(pElbow);
      pFist.addScaledVector(pDir.subVectors(pFist, pElbow).normalize(), .08 * sc);
      carried(c, c.sackAt, pBack);
      // its size: as full as it is, a touch bigger loaded
      const L = Math.max(0, Math.min(PS.fill.length - 1, Number(combat.sackLoad) || 0)), Li = Math.floor(L), Lw = L - Li;
      const fill = PS.fill[Li] + ((PS.fill[Math.min(PS.fill.length - 1, Li + 1)]) - PS.fill[Li]) * Lw, big = sc * fill * (heavy ? PS.heavy : 1);
      const rx = PS.size[0] * big, ry = PS.size[1] * big, rz = PS.size[2] * big;
      P.lumps.forEach((m, i) => m.scale.setScalar(.2 + .1 * Math.min(3, L + (heavy ? 1 : 0)) + .02 * i));
      const G = PS.grab, T = PS.twirl, Q = PS.squash, turns = PS.turns[kind], cord = PS.cord[kind];
      const phiEnd = a + Math.PI, phi0 = phiEnd - turns * Math.PI * 2;   // world angle round him; ends behind him
      const orbit = (out, phi, r, rise, sy) => out.set(pFist.x + Math.cos(phi) * (r + ry * sy * PS.neck), pFist.y + rise, pFist.z + Math.sin(phi) * (r + ry * sy * PS.neck));
      // where it comes down: locked as the whip starts (combat.js's own test is at the hit; this only aims the picture)
      if (k >= T && P.head === null) {
        const g = heavy ? null : sw.target;
        P.head = !!g && !Stealth.isDown(g) && Math.hypot(g.x - player.x, g.y - player.y) < (sw.reach || 1.45) + .3 ? g : false;
      }
      const g = P.head || null;
      if (g) { const dx = g.x - player.x, dy = g.y - player.y, n = Math.hypot(dx, dy) || 1; P.hit.set(g.x - dx / n * .12, 1.95 * sc * .92, g.y - dy / n * .12); }
      else P.hit.set(player.x + fx * PS.ahead[kind], 0, player.y + fz * PS.ahead[kind]);
      let sxz = 1, sy = 1, rope = 1, upright = 0;
      if (k < G) {                                   // off his back and up to his fist
        const t = smooth01(k / G);
        orbit(pEnd, phi0, cord[0], PS.rise[0], 1);
        pCtl.copy(pFist).addScaledVector(UP, .45 * sc);
        bez(pAt, pBack, pCtl, pEnd, t);
        sy = 1 + .14 * Math.sin(Math.PI * t); sxz = 1 - .06 * Math.sin(Math.PI * t); rope = smooth01((t - .1) / .3); upright = 1 - smooth01(t * 2);
      } else if (k < T) {                            // the helicopter: round and round over his head, faster, the rope let out
        const t = (k - G) / (T - G), u = Math.pow(t, 1.25), spin = smooth01(t * 3);
        sxz = 1 + (PS.stretch[0] - 1) * spin; sy = 1 + (PS.stretch[1] - 1) * spin;
        orbit(pAt, phi0 + (phiEnd - phi0) * u, cord[0] + (cord[1] - cord[0]) * smooth01(t), PS.rise[0] + (PS.rise[1] - PS.rise[0]) * smooth01(t), sy);
      } else if (k < h) {                            // up over the top and whipped straight down
        const t = (k - T) / Math.max(1e-4, h - T), e = t * t;
        sxz = PS.stretch[0]; sy = PS.stretch[1] + .08 * Math.sin(Math.PI * t);
        orbit(pEnd, phiEnd, cord[1], PS.rise[1], sy);
        pCtl.copy(pFist).addScaledVector(UP, PS.apex + ry).addScaledVector(pDir.set(fx, 0, fz), .2);
        pNeck.copy(P.hit).addScaledVector(UP, ry * PS.flat[1]);
        bez(pAt, pEnd, pCtl, pNeck, e);
      } else if (k < h + Q) {                        // flattened on the hit, then a bounce
        const t = (k - h) / Q, q = t < .25 ? 1 : Math.exp(-(t - .25) * 5) * Math.cos((t - .25) * 14);
        sxz = 1 + (PS.flat[0] - 1) * q; sy = 1 + (PS.flat[1] - 1) * q;
        pAt.copy(P.hit).addScaledVector(UP, ry * sy + .12 * sc * Math.sin(Math.PI * smooth01((t - .3) / .7)));
        upright = 1;
        P.from.copy(pAt);
      } else {                                        // slung back over his left shoulder onto his back
        const t = smooth01((k - h - Q) / Math.max(1e-4, 1 - PS.stow[1] - h - Q));   // on his back as the mesh's own sack comes back
        if (P.prevK < h) P.from.copy(P.hit).addScaledVector(UP, ry);   // a slow frame skipped the squash: up from where it hit
        pCtl.copy(pFist).addScaledVector(UP, .7 * sc);
        bez(pAt, P.from, pCtl, pBack, t);
        sy = 1 + .1 * Math.sin(Math.PI * t); rope = 1 - smooth01((t - .55) / .35); upright = smooth01((t - .5) / .5);
      }
      // the burst, once, as the hit time is crossed
      if (P.prevK >= 0 && P.prevK < h && k >= h && window.FX && FX.has && FX.has('burst'))
        try { FX.spawn('burst', {x: P.hit.x, y: g ? P.hit.y : .1, z: P.hit.z}, {size: PS.burst[kind], ground: 0}); } catch (e) { /* an effect is never worth a frame */ }
      P.prevK = k;
      // the sack: its neck to his fist (its local up), upright on his back or where it lands
      const B = P.body;
      B.position.copy(pAt);
      pDir.subVectors(pFist, pAt);
      if (pDir.lengthSq() > 1e-8) pQ.setFromUnitVectors(UP, pDir.normalize()); else pQ.identity();
      B.quaternion.copy(pQ).slerp(pQ2.identity(), upright);
      P.shape.scale.set(rx * sxz, ry * sy, rz * sxz);
      // the drawstring, fist to the top of its neck
      B.updateMatrixWorld(true);
      pNeck.set(0, PS.neck, 0).applyMatrix4(P.shape.matrixWorld);
      const len = pFist.distanceTo(pNeck), R = P.rope;
      R.visible = rope > .3 && len > .04;
      if (R.visible) {
        R.position.lerpVectors(pFist, pNeck, .5);
        R.quaternion.setFromUnitVectors(UP, pDir.subVectors(pNeck, pFist).normalize());
        R.scale.set(PS.ropeWidth * sc, len, PS.ropeWidth * sc);
      }
      P.root.visible = true; P.shown++;
    }

    // ---- V, the bagging, on the same prop (Jamie's playtest, 2026-11-26: "clunky"; the beats are SETTINGS.sackProp.bag's,
    // on sack.js's bagging.k). It is what visuals.js bagSack / stuffGuard played on the old models and the 3D figures never
    // had: they swung the mesh's own sack round on its bone (one skin with his coat, which went with it) and slid the man
    // along the deck. Now:
    //   0 .. land        whipped off his left shoulder by its neck and thumped down upright between him and the man: dust,
    //                    a squash and a bounce, the mouth flung wide
    //   land .. lift     it stands there open while the man is hauled up by the ankles and turned over above it (bagGuard)
    //   lift .. gone     three shoves: it jolts and fills out by a third of a man at each, a pop at the mouth
    //   gone .. cinch    the mouth snaps shut, the drawstring's ends fly out of the knot, the rope taut to his fist, and it
    //                    rocks from side to side with the man kicking inside
    //   cinch .. 1       heaved up over his left shoulder onto his back, a man plumper, where the mesh's own takes over
    const BG = PS.bag, lerp = (a, b, t) => a + (b - a) * t, clamp01 = t => Math.max(0, Math.min(1, t));
    const fillOf = L => { L = Math.max(0, Math.min(PS.fill.length - 1, L)); const i = Math.floor(L); return lerp(PS.fill[i], PS.fill[Math.min(PS.fill.length - 1, i + 1)], L - i); };
    // How far in the man is, 0..1: a third on each shove (a plunge that lands on its beat); he kicks a little way back out between two.
    function stuffedAt(k) {
      const n = BG.shoves.length; let d = 0;
      for (let i = 0; i < n; i++) {
        const at = BG.shoves[i], t = clamp01((k - (at - BG.drop)) / BG.drop);
        d += t * t / n;
        if (i < n - 1 && k > at) d -= BG.spring / n * Math.sin(Math.PI * clamp01((k - at) / (BG.shoves[i + 1] - BG.drop - at)));
      }
      return d;
    }
    // A shove landing: 1 on its beat, ringing out.
    const joltAt = k => { let j = 0; for (const at of BG.shoves) if (k >= at) j += Math.exp(-(k - at) / .03) * Math.cos((k - at) * 80); return j; };
    const burst = (at, y, size, colors) => { if (window.FX && FX.has && FX.has('burst')) try { FX.spawn('burst', {x: at.x, y, z: at.z}, {size, colors, ground: 0}); } catch (e) { /* an effect is never worth a frame */ } };
    const pBase = new THREE.Vector3(), pRoll = new THREE.Vector3(), pQ3 = new THREE.Quaternion();
    function bagSackProp(c, bag) {
      const P = sackProp, k = clamp01(bag.k), g = bag.g;
      if (!P.bag || P.bag.g !== g || k < P.prevK - .2) {   // a fresh one: where it lands is fixed now, towards the man
        const dx = g.x - player.x, dy = g.y - player.y, d = Math.hypot(dx, dy), far = d > .05;
        const ux = far ? dx / d : Math.cos(player.angle), uz = far ? dy / d : Math.sin(player.angle), ahead = Math.max(BG.ahead[0], Math.min(BG.ahead[1], d * .7));
        P.bag = {g, x: player.x + ux * ahead, z: player.y + uz * ahead, load: Math.max(0, Number(combat.sackLoad) || 0)};
        P.prevK = -1;
      }
      const B = P.bag, sc = c.holder.scale.y;
      // his left fist (as the swing's), and the sack's place on his back
      c.holder.updateMatrixWorld(true);
      c.byName.hand1.getWorldPosition(pFist); (c.byName.arm1b || c.byName.hand1).getWorldPosition(pElbow);
      pFist.addScaledVector(pDir.subVectors(pFist, pElbow).normalize(), .08 * sc);
      carried(c, c.sackAt, pBack);
      // its size: as full as it is and filling with him; bigger while it stands open on the deck
      const inK = clamp01(stuffedAt(k)), heave = clamp01((k - BG.cinch) / Math.max(1e-4, 1 - BG.stow[1] - BG.cinch));
      const onDeck = k < BG.land ? smooth01((k / BG.land - .3) / .7) : 1 - smooth01(heave);
      const big = sc * fillOf(B.load + inK) * lerp(1, BG.big, onDeck);
      const rx = PS.size[0] * big, ry = PS.size[1] * big, rz = PS.size[2] * big;
      // the men in it: the bulges out with the load, and the new one kicking once he is inside
      const kick = k > BG.gone ? 1 - .5 * smooth01(heave) : 0;
      P.lumps.forEach((l, i) => l.scale.setScalar(.2 + .1 * Math.min(3, B.load + inK) + .02 * i + .07 * kick * Math.max(0, Math.sin(k * 150 + i * 2.1))));
      // the mouth: flung wide as it lands (past its width and back), held open for him, a little wider on each shove, snapped
      // shut tighter than it ties, then tied
      const open = k < BG.land ? smooth01((k / BG.land - .5) / .5) : 1 - smooth01((k - BG.gone) / .03);
      const since = (k - BG.land) / .08, j = joltAt(k);
      const pinch = k > BG.gone ? Math.sin(Math.PI * clamp01((k - BG.gone - .015) / (BG.cinch - BG.gone - .015))) : 0;
      let m = 1 + (BG.mouth - 1) * open - .28 * pinch + .12 * Math.max(0, j) * open;
      if (since > 0 && since < 1) m += (BG.flare - BG.mouth) * (1 - since) * (1 - since);
      sackMouth(m, k > BG.gone ? smooth01((k - BG.gone) / .03) : 0);
      P.tails.forEach((tl, i) => { tl.rotation.x = .5 + .45 * kick * Math.sin(k * 130 + i * 2.4); });   // the loose ends flick as it squirms
      // the squash: squat while it stands open, flattened as it lands and on each shove, heaving once he is in
      let sxz = lerp(1, BG.squat[0], open), sy = lerp(1, BG.squat[1], open);
      if (since > 0 && since < 1) { const q = Math.sin(since * Math.PI) * (1 - since) * 1.7; sxz *= 1 + BG.thump[0] * q; sy *= 1 - BG.thump[1] * q; }
      sxz *= 1 + BG.jolt[0] * j; sy *= 1 - BG.jolt[1] * j;
      if (kick) { const w = Math.sin(k * 95) * .06 * kick; sxz *= 1 + w; sy *= 1 - w; }
      // where it is
      pBase.set(B.x, 0, B.z);
      let rope = 0, upright = 1, roll = 0, planted = false;
      if (k < BG.land) {                             // off his shoulder by its neck, over the top and down onto the deck
        const t = k / BG.land;
        pEnd.copy(pBase).addScaledVector(UP, ry * sy);
        pCtl.copy(pFist).addScaledVector(UP, .5 * sc);
        bez(pAt, pBack, pCtl, pEnd, t * t);
        rope = smooth01((t - .12) / .2) * (1 - smooth01((t - .8) / .15)); upright = t < .25 ? 1 - smooth01(t * 4) : smooth01((t - .6) / .4);
      } else if (k < BG.cinch) {                     // stood on the deck; rocking about its foot once he is inside
        planted = true;
        if (k > BG.gone) roll = BG.squirm * Math.sin(Math.PI * 2 * BG.squirms * (k - BG.gone) / (BG.cinch - BG.gone)) * smooth01((k - BG.gone) / .015);
        rope = smooth01((k - BG.gone - .02) / .03);
      } else {                                        // heaved up over his left shoulder onto his back
        const t = smooth01(heave);
        pEnd.copy(pBase).addScaledVector(UP, ry * sy);
        pCtl.copy(pFist).addScaledVector(UP, .75 * sc);
        bez(pAt, pEnd, pCtl, pBack, t);
        roll = BG.squirm * .7 * Math.sin(k * 120) * (1 - t);
        rope = 1 - smooth01((t - .6) / .3); upright = 1 - Math.sin(Math.PI * t) * .8;
      }
      const landed = P.prevK >= 0 && P.prevK < BG.land && k >= BG.land, shoved = P.prevK >= 0 && BG.shoves.some(at => P.prevK < at && k >= at);
      P.prevK = k;
      // the sack: upright (rocking across the camera's view), or hung by its neck from his fist in the air
      const body = P.body;
      pRoll.set(fwd.x, 0, fwd.z); if (pRoll.lengthSq() < 1e-6) pRoll.set(0, 0, 1);
      pQ3.setFromAxisAngle(pRoll.normalize(), roll);
      if (planted) pAt.set(0, ry * sy, 0).applyQuaternion(pQ3).add(pBase);
      body.position.copy(pAt);
      pDir.subVectors(pFist, pAt);
      if (pDir.lengthSq() > 1e-8) pQ.setFromUnitVectors(UP, pDir.normalize()); else pQ.identity();
      body.quaternion.copy(pQ).slerp(pQ2.identity(), upright).premultiply(pQ3);
      P.shape.scale.set(rx * sxz, ry * sy, rz * sxz);
      // its mouth in the world, for the man going into it (bagGuard): the middle of the rim, and how high the dark inside lies
      body.updateMatrixWorld(true);
      P.mouth.set(0, PS.open.rim, 0).applyMatrix4(P.shape.matrixWorld);
      P.dark = pEnd.set(0, PS.open.dark, 0).applyMatrix4(P.shape.matrixWorld).y;
      P.rim = PS.open.top * m / BG.mouth * rx * sxz;
      // dust where it lands; a pop at the mouth on each shove
      if (landed) {
        burst(pBase, .08, BG.burst.land, BG.dust);
        if (window.FX && FX.puff) try {
          for (let i = 0, n = BG.puffs[0]; i < n; i++) {
            const a = (i + .5) / n * Math.PI * 2, p = FX.puff('eggnog', B.x + Math.cos(a) * rx, .09, B.z + Math.sin(a) * rx, BG.puffs[1] * .5, BG.puffs[2]);
            if (p) { p.vel.set(Math.cos(a) * 1.3, .2, Math.sin(a) * 1.3); p.grow = BG.puffs[1] * .5; p.peak = .3; }
          }
        } catch (e) { /* an effect is never worth a frame */ }
      }
      if (shoved) burst(P.mouth, P.mouth.y, BG.burst.shove, BG.pop);
      // the drawstring, from the knot to his fist: as he whips it down, and from the cinch on
      pNeck.set(0, PS.neck, 0).applyMatrix4(P.shape.matrixWorld);
      const len = pFist.distanceTo(pNeck), R = P.rope;
      R.visible = rope > .3 && len > .04;
      if (R.visible) {
        R.position.lerpVectors(pFist, pNeck, .5);
        R.quaternion.setFromUnitVectors(UP, pDir.subVectors(pNeck, pFist).normalize());
        R.scale.set(PS.ropeWidth * sc, len, PS.ropeWidth * sc);
      }
      P.root.visible = true; P.shown++;
    }
    // A man the clips do not pose: anim3d.js has no rig that fits his mesh (the mercenary's pack has been re-baked since its
    // rig was made, so anim3d.skin refuses it), his bones follow the old model, and visuals.js no longer animates the old
    // models while the 3D figures are drawn. So he stood there, knocked out, bolt upright (Jamie's playtest, 2026-11-26).
    // He is laid on the deck here instead: over stealth.js's koSpin he buckles forward about his hips and lies on his
    // face, as the `die` and `down` clips have the others, and gets up the same way if he comes round. Not the boss
    // (boss.js stages him). true while he is being laid down, lying, or getting up.
    const lieQ = new THREE.Quaternion(), lieQ2 = new THREE.Quaternion(), lieAt = new THREE.Vector3(), lieHip = new THREE.Vector3();
    function lieDown(c, g, realDt) {
      const h = c.holder, hips = c.byName.body, down = Stealth.isDown(g), L = S.lie;
      if (c.anim || g.boss || !hips || hips.parent !== h || (!down && !(c.lying > 0))) { if (!down) c.lying = 0; return false; }
      const spin = g.koSpin || 0, step = Math.max(0, realDt) * L.rate, want = !down ? 0 : spin > 0 ? 1 - Math.min(1, spin / (Stealth.KO_SPIN_TIME || .45)) : 1;
      c.lying = (c.lying || 0) + Math.max(-step, Math.min(step, want - (c.lying || 0)));
      const e = c.lying * c.lying * (3 - 2 * c.lying), off = () => lieHip.copy(hips.position).multiply(h.scale).applyQuaternion(h.quaternion);
      lieAt.copy(h.position).add(off());                     // his hips as pose() has him, standing
      lieQ.copy(c.root.quaternion).multiply(lieQ2.setFromAxisAngle(X_AXIS, L.pitch * DEG));
      h.quaternion.slerp(lieQ, e);                           // from tipped to the camera, on his feet, to flat on his face
      lieAt.set(lerp(lieAt.x, c.root.position.x, e), lerp(lieAt.y, L.hips * h.scale.y, e), lerp(lieAt.z, c.root.position.z, e));
      h.position.copy(lieAt).sub(off());                     // about his hips: they come down over where he stood
      return true;
    }
    // The man going into it (sack.bagging's guard), on top of pose(), which leaves him lying where he fell. From `grab` of the
    // way from land to lift he is hauled up by the ankles and turned over, to hang head down over the mouth with his legs
    // kicking; then he drops in a third at each shove, a little smaller as he goes, and the last of him is inside by `gone`.
    // It works on the trunk (the `body` bone), so it is the same for a man the clips pose (anim3d.js: g.baggingAnim asks for
    // its `bagged` clip, written upright, for the kicking) and for one the old rig still poses (visuals.js stuffGuard kicks
    // his legs): he is placed by his hips, wherever the clip in play, the blend into it or the old rig has them, and his
    // holder is turned by whatever takes his trunk from how it lay to head down, so nothing jumps as one pose gives way
    // to the next.
    // What of him is under the dark in the sack's mouth is not drawn at all (a clipping plane on his own material: a
    // rifle, a pack or a shoulder wider than the sack would otherwise stand out through its side), nor his outline while
    // that is on (the outline's shader has no clipping, and would draw the whole of him).
    // false: not his to place (no prop out for him, no trunk to go by); the caller keeps him on the deck as before.
    const gHip = new THREE.Vector3(), gTo = new THREE.Vector3(), gQ = new THREE.Quaternion(), gQ2 = new THREE.Quaternion(), X_AXIS = new THREE.Vector3(1, 0, 0);
    const liftFrom = BG.land + (BG.lift - BG.land) * BG.grab;   // bagging.k he leaves the deck
    const bagClip = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    function clipGuard(c, on) {
      on = on && c.mesh.material !== c.model.mat;   // his own material only: the model's is every guard of his kind
      if (!!c.clipped === on) return;
      c.clipped = on;
      if (on) renderer.localClippingEnabled = true;   // three.js: per-material planes are off until asked for; nothing else has any
      c.mesh.material.clippingPlanes = on ? [bagClip] : null; c.mesh.material.needsUpdate = true;
      c.outline.visible = !on;
      if (c.gear) {   // playtest 8: his gear goes under the dark in the sack's mouth with him; its line and its lamps are put away
        const gm = c.gear.mesh.material;
        if (gm !== gearBase) { gm.clippingPlanes = on ? [bagClip] : null; gm.needsUpdate = true; }
        c.gear.ink.visible = !on; if (c.gear.glow) c.gear.glow.visible = !on;
      }
    }
    function bagGuard(c, g, k) {
      const P = sackProp, h = c.holder, hips = c.byName.body;
      if (!P.bag || P.bag.g !== g || !P.root.visible || !hips || hips.parent !== h) { clipGuard(c, false); return false; }
      const hipsOff = () => gHip.copy(hips.position).multiply(h.scale).applyQuaternion(h.quaternion);
      if (k < liftFrom || !c.bagFrom) {             // still where he fell: where his hips are, and how his trunk lies
        const F = c.bagFrom || (c.bagFrom = {at: new THREE.Vector3(), q: new THREE.Quaternion()});
        F.at.copy(h.position).add(hipsOff()); F.q.copy(h.quaternion).multiply(hips.quaternion);
        if (k < liftFrom) { clipGuard(c, false); return true; }
      }
      if (c.hipH == null) { const b = (c.anim ? c.anim.rig.bones : c.model.data.bones).find(q => q.name === 'body'); c.hipH = b ? b.pos[1] : c.model.height * .4; }
      const F = c.bagFrom, ck = c.k, wide = S.wide[c.name] || 1, last = BG.shoves[BG.shoves.length - 1];
      const t = clamp01((k - liftFrom) / (BG.lift - liftFrom)), rise = 1 - (1 - t) * (1 - t), across = smooth01(t), over = smooth01((t - .1) / .9);
      const inK = clamp01(stuffedAt(k)), tail = smooth01((k - last) / (BG.gone - last));
      const s = lerp(lerp(lerp(1, BG.shrink[0], across), BG.shrink[1], inK), BG.shrink[2], tail);
      const tall = c.model.height * ck;                           // head to boots as drawn, at his full size
      // his ankles over the rim: all of him clear of it as he hangs, most of him in after three shoves, then his boots too
      const ankle = P.mouth.y + lerp(BG.hang + tall * s * (1 - BG.deep * inK), -.2, tail);
      bagClip.constant = -P.dark; clipGuard(c, k >= BG.lift - .01);   // over the mouth: what is under the dark in it is inside
      // turned over: his trunk from how it lay to head down, writhing a little about his own length
      gQ.copy(c.root.quaternion).multiply(gQ2.setFromAxisAngle(X_AXIS, BG.flip * DEG)).multiply(gQ2.setFromAxisAngle(UP, Math.sin(k * 60) * .14 * across * (1 - tail)));
      gQ2.copy(F.q).slerp(gQ, over);
      h.quaternion.copy(gQ2).multiply(gQ.copy(hips.quaternion).invert());
      h.scale.set(ck * wide * s, ck * s, ck * wide * s);
      // his hips: from where they lay, up and across, to hang under his ankles over the middle of the mouth
      gTo.set(lerp(F.at.x, P.mouth.x, across), lerp(F.at.y, ankle - c.hipH * ck * s, rise), lerp(F.at.z, P.mouth.z, across));
      h.position.copy(gTo).sub(hipsOff());
      c.blob.visible = s > .3;
      if (c.blob.visible) { const z = S.shadow.size[c.name] || S.shadow.fallback; c.blob.position.set(gTo.x, .021, gTo.z); c.blob.scale.set(z[0] * s, 1, z[1] * s); }
      return true;
    }

    // ---- Playtest 3: the Silent Night up in a two-handed combat stance, and the candy cane slung over his shoulder
    // (SETTINGS.pistol). After the clip has posed him: his chest turns a little (bladed), both arms are reached out to
    // wrists riding his chest (two-bone IK, the elbows bent down and out), by `gun.k`, which eases in and out; the gun sits
    // in his right fist, aimed down the laser at whatever its dot is on; combat.js lays the laser from its muzzle.
    const GP = S.pistol, SIT = new Set(GP.clips);
    const gun = (() => {
      const root = new THREE.Group(); root.name = 'char3d-pistol'; root.visible = false; scene.add(root);
      const line = toon.outlineMaterial(), flat = c => { const m = toon.material(null); m.color.set(c); return m; };
      const black = flat(GP.black), steel = flat(GP.steel), can = flat(GP.can), band = flat(GP.band);
      const piece = (geo, mat, at, rot, outline = true) => {
        const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.frustumCulled = false; m.renderOrder = 3;
        m.position.fromArray(at); if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
        if (outline) { const o = new THREE.Mesh(geo, line); o.frustumCulled = false; m.add(o); }
        root.add(m); return m;
      };
      const box = (w, h, d) => new THREE.BoxGeometry(w, h, d), tube = (r, l, n = 8) => new THREE.CylinderGeometry(r, r, l, n).rotateX(Math.PI / 2);
      piece(box(.044, .115, .056), black, [0, -.035, -.012], [-.28, 0, 0]);   // the grip, raked back, in his fist
      piece(box(.05, .062, .23), black, [0, .052, .07]);                      // frame and slide
      piece(box(.052, .01, .2), steel, [0, .087, .07], null, false);          // the slide's top: a steel edge to catch the light
      piece(box(.016, .03, .06), black, [0, .006, .07], null, false);         // trigger guard
      const M = GP.muzzle, canLen = M[2] - .185;
      piece(tube(.031, canLen), can, [0, M[1], .185 + canLen / 2]);           // the suppressor
      for (const z of [.21, M[2] - .025]) piece(tube(.034, .014), band, [0, M[1], z], null, false);   // its end rings
      piece(box(.03, .028, .052), black, [0, .006, .15], null, false);        // the laser module under the barrel
      const dotMat = new THREE.MeshBasicMaterial({color: GP.emitter});
      piece(new THREE.SphereGeometry(.013, 6, 4), dotMat, [0, .006, .178], null, false);   // its red emitter
      return {root, k: 0, muzzle: new THREE.Vector3().fromArray(M)};
    })();
    let sling = null, carryBase = null, carryHeld = false;
    const gA = new THREE.Vector3(), gB = new THREE.Vector3(), gC = new THREE.Vector3(), gD = new THREE.Vector3(), gE = new THREE.Vector3(), gT = new THREE.Vector3(),
      gS = new THREE.Vector3(), gP = new THREE.Vector3(), gM = new THREE.Vector3(), gQa = new THREE.Quaternion(), gQb = new THREE.Quaternion(), gQc = new THREE.Quaternion(),
      gMat = new THREE.Matrix4(), ORIGIN = new THREE.Vector3();
    const gripPt = {at: new THREE.Vector3().fromArray(GP.grip)}, supportPt = {at: new THREE.Vector3().fromArray(GP.support)};
    const slingTop = {at: new THREE.Vector3().fromArray(GP.sling.top)}, slingFoot = {at: new THREE.Vector3().fromArray(GP.sling.foot)}, slingFront = {at: new THREE.Vector3()};
    // Turn `bone` so the point of it now at `from` (world) points at `to`, about `pivot` (its joint).
    function turnTo(bone, from, to, pivot) {
      gA.subVectors(from, pivot); gB.subVectors(to, pivot);
      if (gA.lengthSq() < 1e-10 || gB.lengthSq() < 1e-10) return;
      gQa.setFromUnitVectors(gA.normalize(), gB.normalize());
      bone.getWorldQuaternion(gQb); bone.parent.getWorldQuaternion(gQc);
      bone.quaternion.copy(gQc.invert().multiply(gQb.premultiply(gQa)));
      bone.updateMatrixWorld(true);
    }
    // Two-bone reach: shoulder `upper`, elbow `lower`, wrist `hand` to `target` (world), the elbow bent towards `pole`, by w.
    function reach(upper, lower, hand, target, pole, w) {
      upper.getWorldPosition(gS); lower.getWorldPosition(gC); hand.getWorldPosition(gD);
      const L1 = gS.distanceTo(gC), L2 = gC.distanceTo(gD);
      gT.subVectors(target, gS);
      const d = Math.max(1e-4, Math.min((L1 + L2) * .999, gT.length()));
      gT.normalize();
      const a = (L1 * L1 - L2 * L2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, L1 * L1 - a * a));
      gP.copy(pole).addScaledVector(gT, -pole.dot(gT));
      if (gP.lengthSq() < 1e-8) gP.set(0, -1, 0);
      gE.copy(gS).addScaledVector(gT, a).addScaledVector(gP.normalize(), h);   // the elbow
      gT.multiplyScalar(d).add(gS);                                            // the wrist, in reach
      gE.lerpVectors(gC, gE, w); gT.lerpVectors(gD, gT, w);
      turnTo(upper, gC, gE, gS);
      lower.getWorldPosition(gC); hand.getWorldPosition(gD);
      turnTo(lower, gD, gT, gC);
    }
    const poleR = new THREE.Vector3(), poleL = new THREE.Vector3(), bladeQ = new THREE.Quaternion();
    // The middle of fist i (on from the wrist along the forearm), at his drawn size.
    function fistAt(c, i, out) {
      const hand = c.byName['hand' + i], fore = c.byName['arm' + i + 'b'];
      hand.getWorldPosition(out); fore.getWorldPosition(gM);
      return out.addScaledVector(gM.subVectors(out, gM).normalize(), GP.fist * c.holder.scale.y);
    }
    function hidePistol(stowCane = false) {
      gun.root.visible = false; gun.k = 0; lastMuzzle = null;
      if (combat && combat.aimFrom) combat.aimFrom(null);
      if (sling) sling.visible = false;
      holdCarry(stowCane);
    }
    // shiv.js's carry (the cane in both hands at the low ready) is held off while the gun is up: its own switch, put
    // back the way it was found the moment the gun goes away.
    function holdCarry(on) {
      const C = window.PortShiv && PortShiv.SETTINGS && PortShiv.SETTINGS.carry;
      if (!C || on === carryHeld) return;
      if (on) { carryBase = C.on; C.on = false; } else C.on = carryBase == null ? true : carryBase;
      carryHeld = on;
    }
    function placePistol(c, ctx, realDt) {
      const B = c.byName, ok = GP.on && c.anim && B.arm0 && B.arm0b && B.hand0 && B.arm1 && B.arm1b && B.hand1 && B.chest;
      if (!ok) { hidePistol(); return; }
      const want = ctx.mode === 'sneak' && !ctx.drop && !ctx.ending && !!combat.pistolUp && SIT.has(c.anim.clip) &&
        !combat.melee && !combat.shiv && !combat.swing && !combat.throwing && !player.inBox;
      holdCarry(want);
      gun.k = Math.max(0, Math.min(1, gun.k + (want ? realDt / GP.fade[0] : -realDt / GP.fade[1])));
      const w = smooth01(gun.k), sc = c.holder.scale.y;
      if (w > 0) {
        c.holder.updateMatrixWorld(true);
        // where the wrists go: riding his chest as the clip has it (it bobs with his step, drops when he crouches)
        gripPt.bone = supportPt.bone = B.chest; gripPt.inv = supportPt.inv = inv0(c, 'chest');
        carried(c, gripPt, gA).toArray(gripW); carried(c, supportPt, gA).toArray(supportW);
        // bladed: the chest turns, the head turns back to the front
        bladeQ.setFromAxisAngle(UP, -GP.blade * DEG * w);
        B.chest.quaternion.premultiply(bladeQ);
        if (B.head) B.head.quaternion.premultiply(bladeQ.invert());
        B.chest.updateMatrixWorld(true);
        poleR.fromArray(GP.pole[0]).transformDirection(c.holder.matrixWorld); poleL.fromArray(GP.pole[1]).transformDirection(c.holder.matrixWorld);
        reach(B.arm0, B.arm0b, B.hand0, gB.fromArray(gripW), poleR, w);
        reach(B.arm1, B.arm1b, B.hand1, gB.fromArray(supportW), poleL, w);
      }
      // the gun in his right fist, aimed where the laser's dot is (a man, a dog, a barrel), else straight out along his facing
      const up = w > .04;
      gun.root.visible = up;
      if (!up) { lastMuzzle = null; if (combat.aimFrom) combat.aimFrom(null); }
      else {
        fistAt(c, 0, gC);
        const aim = combat.pistolAim, fx = Math.cos(player.angle), fz = Math.sin(player.angle);
        if (aim && aim.dist > .8) gD.set(aim.x - gC.x, (aim.target || aim.barrel) ? aim.h - gC.y : 0, aim.y - gC.z);
        else gD.set(fx, 0, fz);
        if (gD.lengthSq() < 1e-8) gD.set(fx, 0, fz);
        gD.normalize();
        gun.root.quaternion.setFromRotationMatrix(gMat.lookAt(gD, ORIGIN, UP));   // +z down the barrel, its top up
        gun.root.position.copy(gC);
        gun.root.scale.setScalar(sc * GP.size * (.6 + .4 * w));
        gun.root.updateMatrixWorld(true);
        const m = gM.copy(gun.muzzle).applyMatrix4(gun.root.matrixWorld);
        lastMuzzle = lastMuzzle || new THREE.Vector3(); lastMuzzle.copy(m);
        if (combat.aimFrom) combat.aimFrom(w > .5 ? m : null);   // combat.js lays the laser (and its next flash) from here
      }
      placeSling(c, want);
    }
    const gripW = [0, 0, 0], supportW = [0, 0, 0];
    const inv0 = (c, n) => { const i = c.bones.indexOf(c.byName[n]); return i >= 0 ? c.skeleton.boneInverses[i] : null; };
    // The cane slung on his back, riding his chest: from behind his right shoulder down past his right hip, its crook hooked
    // forward over the shoulder. Out whenever it is not in his hands: while the gun is up (`slung`), or while he does
    // something shiv.js's carry puts it away for (a swing, the bagging, a throw), but never during the stab.
    function placeSling(c, slung) {
      const C = window.PortShiv && PortShiv.SETTINGS && PortShiv.SETTINGS.carry, clip = c.anim && c.anim.clip;
      const inHand = !slung && C && C.on && clip && (C.two.includes(clip) || C.one.includes(clip));
      const show = !!(window.PortShiv && PortShiv.buildCarry) && !combat.shiv && !inHand;
      if (!show) { if (sling) sling.visible = false; return; }
      if (!sling) {
        sling = PortShiv.buildCarry(THREE, toon, {...PortShiv.SETTINGS, carry: {...PortShiv.SETTINGS.carry, ...GP.sling.cane}});
        sling.name = 'char3d-slung-cane'; scene.add(sling);
      }
      const bone = c.byName.chest, bInv = inv0(c, 'chest');
      for (const p of [slingTop, slingFoot, slingFront]) { p.bone = bone; p.inv = bInv; }
      slingFront.at.copy(slingTop.at).add(gC.fromArray(GP.sling.front));
      carried(c, slingTop, gA); carried(c, slingFoot, gB); carried(c, slingFront, gC);
      gD.subVectors(gB, gA).normalize();                   // +z down his back
      gE.subVectors(gC, gA); gE.addScaledVector(gD, -gE.dot(gD)).normalize();   // +y: the crook hooks forward
      gT.crossVectors(gE, gD);
      gMat.makeBasis(gT, gE, gD); sling.quaternion.setFromRotationMatrix(gMat);
      sling.position.copy(gA); sling.scale.setScalar(c.holder.scale.y);
      if (sling.userData.blunt) { const sharp = !!combat.hasShiv; sling.userData.blunt.visible = !sharp; sling.userData.sharp.visible = sharp; }
      sling.visible = true;
    }

    const batGrip = new THREE.Vector3(), batPole = new THREE.Vector3();
    function poseBossBat(c, bat) {
      const B = c.byName, {turn, weight, facing, prop} = bat, torso = turn * weight;
      c.holder.rotateY(Math.atan2(Math.sin(player.angle - facing), Math.cos(player.angle - facing)) * weight);
      c.holder.rotateZ(-.14 * torso);
      B.body?.rotateY(torso * .38);
      B.chest?.rotateY(torso * .48);
      B.chest?.rotateX(.18 * weight);
      B.head?.rotateY(-torso * .36);
      B.leg0?.rotateX(-.28 * weight);
      B.leg1?.rotateX(.24 * weight);
      c.holder.updateMatrixWorld(true);
      // Both wrists track the bat's handle after the torso turns.
      for (const i of [0, 1]) {
        const upper = B['arm' + i], lower = B['arm' + i + 'b'], hand = B['hand' + i];
        if (!upper || !lower || !hand) continue;
        batGrip.set(0, 0, i === 0 ? .035 : .24).applyMatrix4(prop.matrixWorld);
        batPole.set(i === 0 ? -.8 : .8, -.6, -.18).transformDirection(c.holder.matrixWorld);
        reach(upper, lower, hand, batGrip, batPole, weight);
      }
    }

    // ---- Playtest 7 (Jamie & Luke, the sun deck: "did we add the mercenaries turning into demons? Yeah, they do now. Oh,
    // sick. But it's still that 2D... we need some 3D models for the demons. They have to form."). The Half-Demons and
    // Full Demons waves.js turns mercs into are a true 3D articulated figure here, in place of the Dock Manager sheets:
    // a horned obsidian-and-crimson skull with burning eyes, a hunched, muscled torso with a lava heart and veins, long
    // clawed arms, reverse-jointed legs, dorsal spines and a spaded tail, jointed and posed every frame by anim3d.js's
    // demonPose from the same game state the sprites read (walking by distance, the tell, the blow, a flinch, the fall).
    // FORMING: each time a demon comes on (waves.js counts it, g.demonBorn) he tears out of the man: a brimstone burst,
    // a human-sized hunch that surges up past full height and settles, horns, spines, claws and tail growing out, his
    // skin white-hot and cooling to its veins. Sized and placed so the glowing seals fps.js draws (his weak spots) sit
    // on his head and his heart, as they sat on the sheet. RENDER ONLY: nothing here writes gameplay.
    const DEMON = {form: 1.05, start: .58, eyes: {2: 0xffb02a, 3: 0xff3a24}, lava: [0xff3a10, 0xffb040], stride: .42, flash: .09, death: 1.05};
    let demonGeo = null, crackTex = null;
    const demonShared = {};
    function demonParts() {
      if (demonGeo) return demonGeo;
      const cone = new THREE.ConeGeometry(1, 1, 5); cone.translate(0, .5, 0);
      demonGeo = {sph: new THREE.IcosahedronGeometry(1, 0), cone, box: new THREE.BoxGeometry(1, 1, 1), ring: new THREE.TorusGeometry(1, .14, 5, 12)};
      const cv = document.createElement('canvas'); cv.width = cv.height = 128;
      const c = cv.getContext('2d'); c.fillStyle = '#000'; c.fillRect(0, 0, 128, 128);
      let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      c.strokeStyle = '#ffffff'; c.lineCap = 'round';
      for (let i = 0; i < 22; i++) {   // lava cracks in the obsidian
        let x = rnd() * 128, y = rnd() * 128; c.lineWidth = .8 + rnd() * 1.8; c.beginPath(); c.moveTo(x, y);
        for (let k = 0; k < 5; k++) { x += (rnd() - .5) * 30; y += (rnd() - .5) * 30; c.lineTo(x, y); }
        c.stroke();
      }
      crackTex = new THREE.CanvasTexture(cv); crackTex.colorSpace = THREE.SRGBColorSpace;
      demonShared.flesh = new THREE.MeshLambertMaterial({color: 0x6a121c, emissive: 0x3a0408, emissiveIntensity: .5, flatShading: true});
      demonShared.bone = new THREE.MeshLambertMaterial({color: 0xd9c7a2, emissive: 0x2a1a0a, emissiveIntensity: .3, flatShading: true});
      demonShared.claw = new THREE.MeshLambertMaterial({color: 0x0c0507, emissive: 0x200306, emissiveIntensity: .4, flatShading: true});
      return demonGeo;
    }
    function buildDemon(tier) {
      const G = demonParts(), M = demonShared;
      const skin = new THREE.MeshLambertMaterial({color: 0x1c0c12, emissive: 0xff2a1a, emissiveMap: crackTex, emissiveIntensity: .7, flatShading: true});
      const eye = new THREE.MeshBasicMaterial({color: DEMON.eyes[tier] || DEMON.eyes[3]});
      const lava = new THREE.MeshBasicMaterial({color: DEMON.lava[0]});
      const grow = [];   // parts that grow out while he forms: {o, s} (its own scale when grown)
      const mesh = (geo, mat, parent, x, y, z, sx, sy, sz) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); parent.add(m); return m; };
      const ball = (mat, parent, x, y, z, sx, sy = sx, sz = sx) => mesh(G.sph, mat, parent, x, y, z, sx, sy, sz);
      const qa = new THREE.Quaternion(), yUp = new THREE.Vector3(0, 1, 0), d = new THREE.Vector3();
      function seg(parent, a, b, r, mat) {   // an ellipsoid from a to b, r thick
        d.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); const len = d.length() || 1e-3;
        const m = ball(mat, parent, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, r, len / 2 + r * .3, r);
        m.quaternion.copy(qa.setFromUnitVectors(yUp, d.normalize())); return m;
      }
      function spike(parent, x, y, z, r, h, rx, rz = 0, mat = M.bone, grows = true) {
        const m = mesh(G.cone, mat, parent, x, y, z, r, h, r); m.rotation.set(rx, 0, rz);
        if (grows) grow.push({o: m, s: m.scale.clone()}); return m;
      }
      const group = (parent, x, y, z) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };
      const root = new THREE.Group(); root.name = 'sun-deck-demon'; scene.add(root);
      const fall = group(root, 0, 0, 0), body = group(fall, 0, 0, 0);
      // hips, tail, legs
      const hips = group(body, 0, .38, 0);
      ball(skin, hips, 0, 0, -.01, .15, .095, .12);
      const tail0 = group(hips, 0, -.02, -.1); seg(tail0, [0, 0, 0], [0, -.08, -.2], .045, skin);
      const tail1 = group(tail0, 0, -.08, -.2); seg(tail1, [0, 0, 0], [0, -.13, -.2], .03, skin);
      spike(tail1, 0, -.13, -.2, .05, .1, -2.2, 0, lava);
      const legs = [];
      for (const p of [1, -1]) {
        const pivot = group(hips, p * .11, -.01, 0), thigh = group(pivot, 0, 0, 0);
        seg(thigh, [0, 0, 0], [0, -.155, .1], .068, skin); ball(M.flesh, thigh, p * .025, -.07, .06, .04, .07, .04);
        const knee = group(thigh, 0, -.155, .1); seg(knee, [0, 0, 0], [0, -.135, -.11], .048, skin);
        const hock = group(knee, 0, -.135, -.11); seg(hock, [0, 0, 0], [0, -.095, .035], .036, skin);
        for (const tz of [-.35, .35]) spike(hock, tz * .06, -.095, .04, .022, .09, 1.45, tz * .4, M.claw);
        spike(hock, 0, -.02, -.02, .018, .07, -2.3, 0, M.bone);   // the dewclaw spur
        legs.push({pivot, thigh, knee, hock});
      }
      // the torso, hunched forward
      const torso = group(body, 0, .40, 0);
      const chest = ball(skin, torso, 0, .14, 0, .25, .17, .18);
      ball(skin, torso, 0, .035, .02, .17, .1, .13);                       // the gut
      for (const p of [1, -1]) ball(M.flesh, torso, p * .1, .15, .11, .1, .085, .07);   // the pectorals, raw
      for (let i = 0; i < 3; i++) ball(M.flesh, torso, 0, .06 - i * .045, .12 - i * .01, .07 - i * .008, .022, .04);   // the abdomen's ridges
      const heart = ball(lava, torso, 0, .1, .175, .045);                  // the lava heart, under a sigil ring
      const ring = mesh(G.ring, lava, torso, 0, .1, .19, .085, .085, .085);
      seg(torso, [-.12, .2, .15], [-.02, .1, .18], .012, lava); seg(torso, [.12, .2, .15], [.02, .1, .18], .012, lava);   // veins to the heart
      seg(torso, [0, .1, .18], [0, -.03, .14], .012, lava);
      for (let i = 0; i < 5; i++) spike(torso, 0, .27 - i * .075, -.15 + i * .012, .03 - i * .003, .17 - i * .018, -1.1, 0, M.bone);   // dorsal spines, raked back
      // head
      const head = group(torso, 0, .3, .05);
      seg(head, [0, -.1, -.04], [0, 0, 0], .065, skin);                    // the neck
      mesh(G.box, skin, head, 0, .04, 0, .185, .165, .21);                  // angular skull plate
      mesh(G.box, skin, head, 0, .078, .085, .195, .042, .065).rotation.x = -.32;   // sharp brow ridge
      mesh(G.box, skin, head, 0, -.005, .11, .11, .075, .13);               // sharp snout
      for (const p of [1, -1]) ball(eye, head, p * .048, .045, .112, .026, .016, .015);
      const jaw = group(head, 0, -.03, .03);
      ball(skin, jaw, 0, -.02, .07, .065, .03, .075);
      for (const p of [1, -1]) { spike(jaw, p * .035, -.005, .12, .012, .05, 0, 0, M.bone, false); spike(head, p * .03, -.03, .14, .012, .05, Math.PI, 0, M.bone, false); }   // the fangs
      for (const p of [1, -1]) {   // the horns: out, up and curling forward
        const pts = [[.07, .07, 0], [.135, .12, -.03], [.17, .2, -.025], [.16, .28, .015], [.115, .335, .055]], rad = [.036, .029, .022, .015];
        for (let i = 0; i < 4; i++) { const m = seg(head, [p * pts[i][0], pts[i][1], pts[i][2]], [p * pts[i + 1][0], pts[i + 1][1], pts[i + 1][2]], rad[i], M.bone); grow.push({o: m, s: m.scale.clone()}); }
      }
      if (tier >= 3) for (const x of [-.04, 0, .04]) spike(head, x, .12, -.02, .014, .07 + (x ? 0 : .03), -.3, -x * 3);   // a crown of spurs
      // shoulders and arms: long, hanging past his knees, ending in claws
      const arms = [];
      for (const p of [1, -1]) {
        const shoulder = group(torso, p * .25, .22, 0);
        const pauldron = mesh(G.box, skin, shoulder, 0, .01, 0, .20, .16, .19); pauldron.rotation.z = -p * .34;
        spike(shoulder, p * .04, .07, -.01, .032, .16, -.35, -p * .85);
        seg(shoulder, [0, 0, 0], [0, -.25, .03], .057, skin);
        ball(M.flesh, shoulder, 0, -.1, .045, .042, .08, .03);              // the biceps, raw
        seg(shoulder, [p * .02, -.04, .05], [p * .01, -.2, .06], .01, lava);
        const elbow = group(shoulder, 0, -.25, .03);
        seg(elbow, [0, 0, 0], [0, -.27, .05], .047, skin);
        spike(elbow, 0, -.02, -.04, .02, .08, -2.4, 0, M.bone);           // the elbow spur
        const hand = group(elbow, 0, -.27, .05);
        ball(skin, hand, 0, -.02, 0, .05, .04, .035);
        const claws = [];
        for (const cx of [-.03, 0, .03]) { const cl = spike(hand, cx, -.04, .01, .014, .12, Math.PI - .35, cx * 3, M.claw); claws.push(cl); }
        arms.push({shoulder, elbow, hand, claws, p});
      }
      const blob = new THREE.Mesh(blobGeo, blobMat); blob.renderOrder = 1; scene.add(blob);
      root.visible = blob.visible = false;
      return {root, fall, body, hips, torso, chest, head, jaw, legs, arms, tail: [tail0, tail1], heart, ring, skin, eye, lava, grow, blob,
        tier, shown: false, born: null, form: 1, flash: 0, dead: 0, burst: false, phase: 0, walk: 0, strikeT: 0, wasWind: 0, flinch: 0, yaw: null, px: NaN, py: NaN, scale: 1};
    }
    const demonRigs = new Map();
    const isDemon = g => !!g.fpAnim && !g.boss && (g.tier || 0) >= 2 && /dock_manager/.test(g.fpAnim.base || '');
    const easeBack = k => { const c = 1.9; return 1 + (c + 1) * (k - 1) ** 3 + c * (k - 1) ** 2; };
    const REST = {bob: 0, sway: 0, roll: 0, hunch: .38, twist: 0, head: -.3, headTurn: 0, jaw: .12, chest: 1, fall: 0, tail: [0, 0],
      legs: [{thigh: 0, knee: .35, hock: -.55, splay: .06}, {thigh: 0, knee: .35, hock: -.55, splay: -.06}],
      arms: [{swing: 0, spread: .28, elbow: -.45, claw: .3}, {swing: 0, spread: -.28, elbow: -.45, claw: .3}]};
    function demonFrame(dt, realDt, ctx) {
      const live = state && S.demons !== false && !ctx.ending;
      const sp0 = SP(), fpSc = (sp0.fp && sp0.fp.scale) || .9;
      for (let i = 0; i < guards.length; i++) {
        const g = guards[i];
        let R = demonRigs.get(g);
        const down = Stealth.isDown(g);
        const want = live && !g.offstage && !g.bagged && (isDemon(g) || (!!R && R.shown && down));
        if (!want) { if (R && R.shown) { R.root.visible = R.blob.visible = false; R.shown = false; } if (R && !isDemon(g) && !down) R.dead = 0; continue; }
        if (!R) { R = buildDemon(g.tier >= 3 ? 3 : 2); demonRigs.set(g, R); }
        const born = g.demonBorn || 0;
        if (!R.shown || R.born !== born) {
          if (R.born !== born || !R.everShown) {   // he tears out of the man
            R.form = 0; R.dead = 0; R.burst = false; R.surged = false;
            if (window.FX) FX.spawn('burst', {x: g.x, y: 1.1, z: g.y}, {size: 1.7, colors: [0xff3a1a, 0x1a0306, 0xffb040]});
          }
          R.born = born; R.everShown = true; R.shown = true; R.px = g.x; R.py = g.y; R.yaw = null;
        }
        R.root.visible = R.blob.visible = true;
        // the sheet sits this frame out (and its shadow, its lamp shadow, its eye glint)
        const sp = sprites && sprites.guards[i];
        if (sp) { sp.mesh.visible = sp.shadow.visible = false; if (sp.cast) sp.cast.visible = false; if (sp.eye) sp.eye.visible = false; }
        const A = g.fpAnim;
        if (A && A.scale) R.scale = A.scale;
        const unit = (fold ? sp0.cellTiles * ((A && A.iso) || 1) : sp0.fpCell * fpSc) * R.scale / 448, H = 292 * unit;
        // across: the seals' mean offset on the sheet (its figure stands off the cell's centre), camera-right in first person
        let off = 0, n = 0;
        if (!fold && g.weakSpots) for (const s of g.weakSpots) if (s && typeof s.y === 'number') { off += (s.x - 224) * unit; n++; }
        off = n ? off / n * .85 : 0;
        // the state, read off the game
        const moved = Math.hypot(g.x - R.px, g.y - R.py); R.px = g.x; R.py = g.y;
        const walking = dt > 0 && moved > 1e-4 && moved < 1 && !down;
        if (walking) R.phase += moved / (DEMON.stride * H) * Math.PI;
        R.walk += ((walking ? 1 : 0) - R.walk) * Math.min(1, realDt * 8);
        const wind = g.windup > 0 && g.attack && g.attack.windup ? Math.min(1, 1 - g.windup / g.attack.windup) : 0;
        if (R.wasWind > .5 && wind === 0 && !(g.flinch > 0) && !down) R.strikeT = .32;   // the tell ran out: the blow
        R.wasWind = wind; R.strikeT = Math.max(0, R.strikeT - realDt);
        if ((g.flinch || 0) > R.flinch + 1e-4) { R.flash = DEMON.flash; R.side = -(R.side || 1); }
        R.flinch = g.flinch || 0; R.flash = Math.max(0, R.flash - realDt);
        if (R.form < 1) {
          // its own clock, kept up with a Half-Demon's morph (waves.js) while that runs
          const chase = A && A.morph >= 0 ? Math.min(R.form + realDt * 3, A.morph * .999) : 0;
          R.form = Math.min(1, Math.max(R.form + realDt / DEMON.form, chase));
          if (!R.surged && R.form > .42) { R.surged = true; if (window.FX) FX.spawn('glow', {x: g.x, y: H * .5, z: g.y}, {color: 'red', size: 1.8 * R.scale, life: .45, pulses: 2}); }
        }
        if (down) {
          R.dead = Math.min(1, R.dead + realDt / DEMON.death);
          if (!R.burst && R.dead > .6) { R.burst = true; if (window.FX) FX.spawn('burst', {x: g.x, y: .5, z: g.y}, {size: 1.4, colors: [0xff5fa8, 0xc8142a, 0x1a0306]}); }
        }
        const s = {t: performance.now() / 1000, phase: R.phase, walk: R.walk, windup: wind, strike: R.strikeT > 0 ? Math.sin(Math.PI * (1 - R.strikeT / .32)) : 0,
          flinch: Math.min(1, (g.flinch || 0) / .3), stagger: g.stagger > 0 ? 1 : 0, dead: R.dead, form: R.form, side: R.side || 1};
        const o = window.PortAnim3D && PortAnim3D.demonPose ? PortAnim3D.demonPose(s) : REST;
        // place him: feet on the deck at the guard, facing his way, the size of his sheet
        const fk = R.form < 1 ? DEMON.start + (1 - DEMON.start) * easeBack(R.form) : 1;
        const want2 = Math.PI / 2 - g.angle;
        if (R.yaw == null) R.yaw = want2;
        R.yaw += Math.atan2(Math.sin(want2 - R.yaw), Math.cos(want2 - R.yaw)) * Math.min(1, realDt * 10);
        const shake = R.form < 1 ? (1 - R.form) * .05 * H : 0;
        R.root.position.set(g.x + right.x * off + (Math.random() - .5) * shake, 0, g.y + right.z * off + (Math.random() - .5) * shake);
        R.root.rotation.set(0, R.yaw, 0);
        R.root.scale.setScalar(H * fk);
        R.blob.position.set(R.root.position.x, .022, R.root.position.z); R.blob.scale.setScalar(.34 * H * fk * (1 - .4 * R.dead));
        // the pose
        R.fall.rotation.x = o.fall; R.body.position.set(o.sway, o.bob, 0); R.body.rotation.z = o.roll;
        R.torso.rotation.set(o.hunch, o.twist, 0); R.chest.scale.set(.25 * o.chest, .17 * o.chest, .18 * o.chest);
        R.head.rotation.set(o.head, o.headTurn, 0); R.jaw.rotation.x = o.jaw;
        R.tail[0].rotation.y = o.tail[0]; R.tail[1].rotation.y = o.tail[1];
        R.legs.forEach((L, k) => { const p = o.legs[k]; L.pivot.rotation.z = p.splay; L.thigh.rotation.x = p.thigh; L.knee.rotation.x = p.knee; L.hock.rotation.x = p.hock; });
        R.arms.forEach((Ar, k) => {
          const p = o.arms[k];
          Ar.shoulder.rotation.set(-o.hunch * .9 - p.swing, 0, p.spread);
          Ar.elbow.rotation.x = p.elbow;
          for (const [j, c] of Ar.claws.entries()) c.rotation.set(Math.PI - .35 - p.claw * .5, 0, (j - 1) * (.15 + .35 * p.claw));
        });
        // forming: horns, spines, claws and tail grow out; the skin white-hot, cooling to its veins
        const gk = Math.max(0, Math.min(1, (R.form - .2) / .65));
        for (const q of R.grow) q.o.scale.set(q.s.x * (.3 + .7 * gk), q.s.y * gk + 1e-3, q.s.z * (.3 + .7 * gk));
        const tNow = s.t, heat = R.form < 1 ? (1 - R.form) * 3.2 : 0, pulse = .5 + .5 * Math.sin(tNow * 3.4 + i);
        R.skin.emissive.setHex(R.flash > 0 ? 0xffffff : 0xff2a1a);
        R.skin.emissiveIntensity = R.flash > 0 ? 1.6 : (.45 + .35 * pulse + heat) * (1 - .8 * R.dead);
        R.lava.color.setHex(DEMON.lava[0]).lerp(tmpColor.setHex(DEMON.lava[1]), pulse * (1 - R.dead)).multiplyScalar(1 - .75 * R.dead);
        R.eye.color.setHex(DEMON.eyes[R.tier]).multiplyScalar(1 - .85 * R.dead);
        R.ring.rotation.z = tNow * 1.3;
        stats.drawn++;
      }
    }
    const tmpColor = new THREE.Color();
    function update(dt, realDt, ctx = {}) {
      const dark = visuals.blackout ? visuals.blackout.amount : 0;
      if (ctx.camera) cameraBasis(ctx.camera);
      toon.update(renderer, {dark, marked: !!(post && post.active), camera: ctx.camera, gore: !window.PortGfx || PortGfx.gore});
      stats.drawn = 0; stats.sprites = 0; stats.culled = 0; stats.frames++;
      const on = state && animSettled;   // nobody is built until task 187's rigs have loaded (or failed to)
      const DR = S.darkRim, rimK = dark > 0 && ctx.mode === 'sneak' && !ctx.ending ? dark : 0;   // the edge light: only in the dark, only overhead
      // Santa
      if (on && !santaC && packs.has('santa')) santaC = instance('santa', 'santa', santa, null);
      let santaShown = false;
      if (santaC) {
        const c = santaC, sp = sprites && sprites.santa, was = santa.visible || !!(sp && sp.mesh.visible);
        const drop3d = !!(ctx.drop && santa.visible);
        const show = on && c.model.ready && (drop3d || (was && !ctx.drop));
        c.holder.visible = c.shown = santaShown = show;
        if (!show) { c.blob.visible = false; c.darkRim.visible = false; }
        if (show) {
          if (sp) { sp.mesh.visible = sp.shadow.visible = false; if (sp.cast) sp.cast.visible = false; }   // wave 4: the lamp-shadow quad too
          hideSpriteSilhouettes();
          santa.visible = false;
          santaState(c, dt, realDt, ctx);
          stowSack(c);   // wave 3: the mesh's own sack tucked away while the swing's prop is out
          pose(c, dt, realDt, ctx);
          placeSackProp(c);
          const bat = ctx.mode === 'finale' && !ctx.ending && (ctx.health == null || ctx.health > 0) && window.Port3D?.boss?.batPose;
          if (bat) { hidePistol(true); poseBossBat(c, bat); }
          else placePistol(c, ctx, realDt);   // playtest 3: the .22 up in a combat stance, the cane slung on his back
          if (c.u) c.u.tnGore.value = goreOf(ctx.health == null ? 100 : ctx.health);
          if (!ctx.drop) lampOn(c); else lampBack();
          c.sil.visible = ctx.mode === 'sneak' && !ctx.ending && !ctx.drop;
          tint(c, false);
          rimLight(c, ctx.drop ? 0 : DR.santa * rimK, DR.cool);
          stats.drawn++;
        }
      }
      if (!santaShown) { lampBack(); hideSackProp(); hidePistol(); if (santaC && santaC.anim) santaC.anim.stow = 0; }
      // the man going into the sack this frame, when the prop is out for him (bagSackProp, just above in placeSackProp)
      const bagNow = sackProp.bag && sackProp.root.visible && sack ? sack.bagging : null, bagK = bagNow ? bagNow.k : -1;
      // guards, dogs, deck hands, the Yachtmaster
      for (let i = 0; i < guards.length; i++) {
        const g = guards[i], root = actors[i] && actors[i].group, kind = kindOf(g);
        const mine = !!bagNow && bagNow.g === g;
        // look only, for anim3d.js driveGuard: he is off the deck, head down over the sack's mouth, kicking (the `bagged` clip)
        if (g.baggingAnim || mine) g.baggingAnim = mine && bagK >= liftFrom && bagK < BG.gone;
        if (!root || !kind) continue;
        const sp = sprites && sprites.guards[i];
        if (on && !guardC[i] && packs.has(kind)) guardC[i] = instance(kind, g.type, root, g);
        const c = guardC[i];
        if (c && !mine) { c.bagFrom = null; if (c.clipped) clipGuard(c, false); }
        // going into the sack he is drawn until the last of him is inside (visuals.js's old model, which `root` is, shrinks away
        // on a clock of its own); a body index.html does not show at all (killed, not knocked out) stays unseen
        const body = !g.bagged && !g.offstage && (g.state !== 'dead' || !!g.shivBody);
        const was = mine && body ? bagK < BG.gone : root.visible || !!(sp && sp.mesh.visible);
        // Task 241 left these on by default and they hid Luke's first-person sheets: yield to sprites3d.js for the animated
        // bosses (g.fpAnim: the Dock Manager's seven demon stages) and for every first-person guard it is drawing
        // (raise / aim / fire / fall sheets). The 3D men stay for the overhead view (fold) of everybody else.
        const yielded = !!g.fpAnim || (!fold && !!sp && sp.mesh.visible);
        const show = !!c && on && was && c.model.ready && !yielded;
        if (c) { c.holder.visible = c.shown = show; if (!show) { c.blob.visible = false; c.darkRim.visible = false; } }
        if (!show) { if (sp && sp.mesh.visible) stats.sprites++; continue; }
        if (sp) { sp.mesh.visible = sp.shadow.visible = false; if (sp.cast) sp.cast.visible = false; }   // wave 4: the lamp-shadow quad too
        root.visible = false;
        if (offscreen(root)) { c.holder.visible = c.blob.visible = false; c.sil.visible = c.darkRim.visible = false; if (sp && sp.eye) sp.eye.visible = false; guardState(c, g, dt); stats.culled++;
          if (!c.anim) c.lying = Stealth.isDown(g) && !(g.koSpin > 0) ? 1 : Stealth.isDown(g) ? c.lying || 0 : 0;   // (lieDown) already down, or up, when he comes back into view
          continue; }
        guardState(c, g, dt);
        pose(c, dt, realDt, ctx);
        // a man on the deck lies on it, never floats (one the clips do not pose is laid there: lieDown); the one going into
        // the sack is then hauled up over its mouth and fed in (bagGuard)
        if (!lieDown(c, g, realDt) && Stealth.isDown(g) && c.holder.position.y > 0) c.holder.position.y = 0;
        if (mine) bagGuard(c, g, bagK);
        if ((g.flinch || 0) > c.flinch + 1e-4) c.flash = S.flash;
        c.flinch = g.flinch || 0;
        c.flash = Math.max(0, c.flash - realDt);
        if (c.u) { c.u.tnFlash.value.w = c.flash > 0 ? 1 : 0; c.u.tnGore.value = g.state === 'dead' ? S.gore.dead : 0; }
        // his eyes in the dark: sprites3d.js put the glint where the sheet's head is; move it onto the mesh's
        if (sp && sp.eye && sp.eye.visible) { carried(c, c.eye, v); sp.eye.position.copy(v).addScaledVector(fwd, -.12); }
        const VS = visuals.settings, held = g === combat.held;
        const nearSight = !held && !g.bagged && g.state !== 'dead' &&
          Math.hypot(g.x - player.x, g.y - player.y) <= (VS.guardRange || 3.5) &&
          (VS.guardSilhouettes || (VS.guardSightSilhouettes !== false && world && world.lineOfSight(player.x, player.y, g.x, g.y)));
        c.sil.visible = !mine && ctx.mode === 'sneak' && !ctx.ending && (held || nearSight);   // (the see-through copy would show him inside the sack)
        if (c.sil.visible) tint(c, !held);
        // the edge light in the dark: everyone drawn within reach of Santa, fading out with distance; a man who is down
        // keeps a little of his; never the one in (or going into) the sack. Ice blue, and warm amber on the dock's own men.
        let edge = 0;
        if (rimK > 0 && !mine && !g.bagged && !g.offstage)
          edge = DR.guard * rimK * (1 - smooth01((Math.hypot(g.x - player.x, g.y - player.y) - DR.near) / Math.max(1e-3, DR.far - DR.near))) * (Stealth.isDown(g) ? DR.down : 1);
        rimLight(c, edge, c.name === 'deck_hand' ? DR.warm : DR.cool);
        if (c.gear) gearFrame(c, g, dt, realDt);   // playtest 8: his kit, his lamps, what hangs off him
        stats.drawn++;
      }
      demonFrame(dt, realDt, ctx);   // playtest 7: the sun deck's demons, in 3D (after the sprites and the men: it hides their sheets)
    }
    return {update, toon, demons: demonRigs, models, model, instance, pose, all, stats, settings: S, fitScale, screenSpan, carried, checkSilhouette, sackProp,
      pistol: gun, get slungCane() { return sling; }, pistolMuzzle,   // playtest 3: the .22 prop ({root, k}), the cane on his back, the muzzle in the world
      onState(fn) { listeners.push(fn); }, onFrame(fn) { frameListeners.push(fn); },
      gear: {kits: KITS, geos: gearGeos, settings: GS},   // playtest 8: the sculpted gear (each man's own is his c.gear)
      get santa() { return santaC; }, guards: guardC, kindOf,
      get fold() { return fold; }, get elevation() { return elev; }, get pixelsPerTile() { return ppt; },
      get enabled() { return state; }, get animated() { return all.filter(c => c.anim).length; }};
  }
  // Playtest 3: where the 3D Santa's .22 muzzle is in the world ({x, y, z}, a copy), or null while he isn't holding it up.
  function pistolMuzzle() { return lastMuzzle ? {x: lastMuzzle.x, y: lastMuzzle.y, z: lastMuzzle.z} : null; }
  return {create, add, key, set, ready, buildModel, buildBones, ownMaterial, screenSpan, SETTINGS, packs, pistolMuzzle,
    gearKits: KITS, sculptor, boneFallback,   // playtest 8: the sculpted gear's kits and the sculptor that builds them (a viewer, a proof sheet)
    get on() { return state; }, get animSettled() { return animSettled; }, get animLoaded() { return animLoaded; }, get manifest() { return manifest; }, get fromUrl() { return fromUrl; }};
}());
