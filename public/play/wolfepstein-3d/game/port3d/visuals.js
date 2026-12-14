// Tasks 108/114: render-only study. No gameplay state, hit timing or sight rules live here.
window.PortVisuals = (function () {
  'use strict';
  // Live presentation controls: PortVisuals.SETTINGS (no gameplay effects).
  const SETTINGS = {
    silhouetteColor: 0xd92e43, // Santa red, also used for a held guard.
    silhouetteRim: 0xffe8c2,   // Crisp warm rim tint on grazing silhouette edges.
    silhouetteOpacity: .58,
    windowRadius: 2.5,        // Tiles, converted to a screen-space circle (used for dither/cutaway toggles & blackout radius).
    windowSoftness: .8,       // Tiles of feathering inside the outer radius.
    // 'off' (default): keep walls solid and rely on the rim-lit X-ray silhouette behind walls;
    // 'dither' and 'cutaway' remain available as live toggles in PortVisuals.SETTINGS.windowMode.
    windowMode: 'off',
    cutHeight: .35,           // Tiles: scenery in the window is cut here (walls are 2.4).
    cutTop: 2.6,              // Tiles: the cut climbs to this through the soft edge, so walls ramp back up.
    cutRim: .045,             // Tiles: the bright band just under the cut on the wall faces.
    cutCap: 0x1b2333,         // the cap on a textured wall: a dark architectural slate (was a flat prototype blue), so a cut wall still reads as wall beside Luke's textured art
    cutCapTint: 0xfff1d6, cutCapMix: .08, cutCapLight: 1.1,   // the cap, lifted a touch (untextured scenery uses its own colour)
    windowCut: .92,           // Dither: fraction discarded at the centre; keep a trace of the room.
    ditherScale: 1,           // Dither: drawing-buffer pixels per Bayer cell (800 default width).
    guardSilhouettes: false,  // Optional hearing-style aid (shows guards through walls even without LOS); never changes guard AI.
    guardRange: 3.5,          // Tiles from Santa.
    guardSightSilhouettes: true,      // Subtle cool-blue silhouette for nearby occluded guards when Santa has direct LOS (no wallhack).
    guardSilhouetteColor: 0x5c89b8,
    guardSilhouetteRim: 0xcfe8ff,
    guardSilhouetteOpacity: .45,
    // Task 115 animation reference. Distances are tiles, angles radians, times seconds.
    // stride is distance per FULL left/right cycle, never an independent speed.
    // Cadence = measured ground speed / stride. Stance feet stay in world space.
    sneak: {stride: .96, stance: .48, lift: .20, hover: .30, crouch: .20, lean: .24,
      arm: -.50, elbow: -1.30, out: .48, bounce: .012, toe: .38},
    careful: {stride: 1.12, stance: .43, lift: .15, hover: .52, crouch: .22, lean: .32,
      arm: -.58, elbow: -1.40, out: .55, bounce: .008, toe: .46},
    run: {stride: 1.32, stance: .34, lift: .17, hover: 0, crouch: .21, lean: .04,
      arm: 0, elbow: -.95, out: .12, bounce: .015, toe: .12},
    carefulRange: 3, carefulBlend: .10, // exponential: ~95% of change in .3 s
    poseBlend: .09, stopHold: .4, stopGlance: .55, releaseTime: .35,
    idleCrouch: .13, idleRock: .025, idleRate: 1.8,
    glanceEvery: 4.2, glanceDuration: 1.1, glanceAngle: .5,
    songRate: 3.6, songSway: .055, headTrack: .8,
    bellyLag: .075, beardLag: .10, hatLag: .14, overlap: .12,
    runPump: .85, footHalfLength: .16, footHalfHeight: .08,
    // Task 118: sack radii (x/y/z tiles), increasing weight/drop for 0..3 guards.
    // Jamie wants it iconic: big even when empty (it's his gear sack too), clearly bigger per guard.
    sackSizes: [[.44,.56,.32],[.52,.62,.40],[.60,.68,.47],[.68,.74,.54]],
    sackDrop: .065, sackBack: .40, // drop per guard; back offset from torso
    sackColor: 0x89643d, sackPatch: 0x594832, sackRope: 0xc7ad78,
    sackBounce: .025, sackRunBounce: .11, sackLag: .16, // tiles; seconds, heavier with fill
    sackWriggle: .075, // radians, damped muffled-bark jolt
    dragLean: -.18, dragReach: .85, // radians; legs retain world-space stance IK
    // Task 134: the takedowns' beats, as fractions of the gameplay clocks
    // (combat.swing.k, sack.bagging.k). A swing's `hit` key is pinned to
    // combat.js's hitAt, so contact is the frame the hitstop freezes. Tracks are
    // [k, value, ease] keys, eased into each key (0 smooth, 1 accelerating into
    // a hit, 2 settling): drop in tiles (his knees bend through the leg IK), the
    // rest radians. Bag arm angles are unwrapped: 2.3 reaches back over the
    // shoulders, 5.3 is forward and down by way of over the top.
    takedown: {
      swing: {hit: .70, grab: .10, lift: .20, twirl: .56, hold: .03, follow: .84,
        turns: 1.5, low: -.45, high: -.1, rise: .75, cord: [.2, .45], pull: .07,
        drop:  [[0,0],[.10,.07],[.20,.01,2],[.56,.03],[.64,.02],[.70,.10,1],[.80,.11],[1,0]],
        lean:  [[0,0],[.10,-.24],[.20,-.12,2],[.56,-.16],[.64,-.26],[.70,.46,1],[.80,.54,2],[.93,-.05],[1,0]],
        twist: [[0,0],[.10,.32],[.20,-.06,2],[.56,0],[.64,.14],[.70,-.24,1],[.82,-.3,2],[1,0]],
        headX: [[0,0],[.10,-.12],[.20,-.32],[.56,-.25],[.64,-.35],[.70,.28,1],[.86,.22],[1,0]],
        freeX: [[0,-.1],[.10,.45],[.20,-.1],[.56,-.2],[.64,.2],[.70,-.75,1],[.84,-.5],[1,-.2]],
        freeZ: [[0,-.35],[.10,-.55],[.20,-.75],[.56,-.8],[.70,-.35],[.84,-.45],[1,-.25]]},
      slam: {hit: .70, grab: .16, lift: .30, twirl: .54, top: .62, hold: .03, follow: .84,
        turns: 1, low: -.6, high: -.3, cord: [.15, .35], pull: .13,
        drop:  [[0,0],[.16,.15],[.30,.02,2],[.54,.04],[.62,-.03],[.70,.17,1],[.84,.14],[1,0]],
        lean:  [[0,0],[.16,.30],[.30,-.26,2],[.54,-.18],[.62,-.36,2],[.70,.62,1],[.84,.66,2],[.94,-.06],[1,0]],
        twist: [[0,0],[.16,.36],[.30,-.05],[.54,.10],[.62,.20],[.70,-.28,1],[.84,-.3],[1,0]],
        roll:  [[0,0],[.16,.08],[.30,0]],
        headX: [[0,0],[.16,.25],[.30,-.35],[.54,-.3],[.62,-.42],[.70,.35,1],[.84,.3],[1,0]],
        freeX: [[0,-.1],[.16,-.6],[.30,.3],[.54,-.1],[.62,.5],[.70,-.9,1],[.84,-.7],[1,-.2]],
        freeZ: [[0,-.35],[.16,-.3],[.30,-.9],[.54,-1.0],[.62,-.8],[.70,-.3],[.84,-.4],[1,-.25]]},
      bag: {reach: .10, down: .30, open: .38, stuffed: .80, cinch: .88, shoves: 3,   // of sack.js BAG_TIME
        drop:  [[0,0],[.10,.05],[.30,.15,1],[.38,.17],[.80,.15],[.86,.07,2],[.91,.18],[1,.02,2]],
        lean:  [[0,0],[.10,-.14],[.30,.52,1],[.38,.48],[.80,.45],[.86,.12,2],[.91,.25],[.97,-.22,2],[1,0]],
        twist: [[0,0],[.10,.25],[.30,-.1],[.80,0],[.91,.15],[1,0]],
        headX: [[0,0],[.10,-.2],[.30,.45],[.80,.4],[.86,.1],[.97,-.2],[1,0]],
        armX:  [[0,-.3],[.10,2.3],[.30,5.28,1],[.38,5.43],[.80,5.43],[.86,4.4,2],[.91,5.1],[.97,2.6],[1,-.3]],
        armZ:  [[0,.25],[.10,.15],[.30,.35],[.38,.55],[.80,.45],[.86,.15],[.91,.3],[1,.25]],
        elbow: [[0,-.2],[.10,-1.0],[.30,-.3],[.38,-.6],[.80,-.6],[.86,-1.3],[.91,-.4],[1,-.3]]},
      thud: .4, dust: .35,   // s: the sack bouncing on his back after a move; a dust ring spreading
      // Task 157: a coal / cookie toss over combat.throwing.k (.3 s; the coal leaves
      // his hand at its release, .4). Arm keys are [k, direction in torso space
      // (+z ahead), elbow]: back by his ear, whipped through ahead, follow-through low.
      toss: {in: .12, out: .3,
        drop:  [[0,0],[.30,.04],[.45,.07,1],[1,0]],
        lean:  [[0,0],[.30,-.2],[.42,.24,1],[.62,.3,2],[1,0]],
        twist: [[0,0],[.30,.38],[.45,-.32,1],[.70,-.26],[1,0]],
        headX: [[0,0],[.30,-.12],[.50,.1],[1,0]],
        arm: [[0,[-.1,-1,.25],-.3],[.30,[-.25,.7,-.65],-1.7],[.40,[-.05,.45,.9],-.25],[.65,[.15,-.5,.85],-.4],[1,[-.1,-1,.25],-.3]],
        freeZ: [[0,.45],[.30,.95],[.45,.6],[1,.45]]},
    },
    // Guards' reactions (task 134), read from stealth.js state, never written. A
    // KO beat runs over koSpin: bonk = the sack from behind (squashed, dazed,
    // faceplant), launch = a slam's shove (flies, spins once, lands on his back),
    // crumple = anything else (knees go, falls away from Santa).
    react: {flash: .06, flinch: .3, flinchBoss: .14, sway: .1, knee: .55, land: .3,
      bonk: {squash: [[0,.7],[.05,1,2],[.12,1],[.24,-.25],[.34,0]], wobble: [[0,0],[.14,0],[.24,1],[.5,.8],[.6,0]],
        knees: [[0,.5],[.06,.8,2],[.2,.4],[.45,.7],[.6,.9],[.9,0]], fall: [[0,0],[.55,0],[.95,1,1]],
        arms: [[0,1],[.12,1],[.3,.3],[.6,.5],[1,0]], turns: 2.4},
      launch: {squash: [[0,.8],[.05,1],[.14,0]], fall: [[0,0],[.08,0],[.78,1]], from: .06, to: .8, height: .5, spins: 1},
      crumple: {knees: [[0,0],[.3,1,2],[.5,1],[.85,0]], fall: [[0,0],[.3,0],[.9,1,1]]}},
    // Task 120, night (DESIGN.md: night, rain, floodlights). Moonlight comes from
    // behind the scene (rims the characters), the room lamps make warm pools,
    // and guards' cones read like torch beams.
    exposure: 1.12, sky: 0x08101c,
    ambient: .72, ambientSky: 0x5a7fc4, ambientGround: 0x1a1517,   // cooler, darker moonlit ambient
    moon: 1.65, moonColor: 0x9cb6ff, moonOffset: [-7, 13, -6],
    fill: .28, fillColor: 0x3f6f98,
    shadowMap: 1024, shadowRadius: 2.5, shadowNormalBias: .04,   // PCFSoft: radius mostly a hint
    lamp: 22, lampColor: 0xffa848, lampRange: 8.5, lampPool: 2.4, lampPoolOpacity: .26,   // warmer orange-gold pools
    flicker: [0, 2],          // which shed rooms' lamps flicker (0-based)
    // Graphics pass (Nov 2026): Santa always reads against the deck.
    santaRim: 0xff4a3a, santaRimIntensity: .22,
    // Launch polish: the GPU warmed a piece at a time, not all inside the first frame (see warmFrame). budget: ms of
    // it per frame drawn; holdBudget: per frame while the first draw is held under the title card (nothing else is
    // drawn then); hold: s at most the first draw waits; fade: s the world then fades in; window: s from the start
    // that things arriving late (sprite sheets, a level's props) are still looked for, every rescan s.
    warm: {enabled: true, budget: 3, holdBudget: 14, hold: 8, fade: .45, window: 20, rescan: 1},
    // Cheap "post" without a composer: CSS filter on the canvas + a radial vignette div.
    post: {enabled: true, filter: 'contrast(1.07) saturate(1.18) brightness(1.02)', vignette: .55},
    // PS1 grain: one shared 64x64 nearest-filtered noise map over the big flat materials.
    grain: {enabled: true, amount: .16, repeat: 1, keys: ['dock', 'yachtDeck', 'barrel', 'door']},
    // Water: slightly emissive, moving highlight (phong swap on the base plane).
    water: {color: 0x0f2a36, emissive: 0x0b2f44, emissiveMin: .35, emissiveMax: .7, pulse: .6},
    // Blob shadow disc under every character.
    blob: {radius: .36, opacity: .38, color: 0x04070c},
    // Guard vision cones by state (read from stealth.js, never written).
    coneColors: {calm: 0xa6f0b4, suspicious: 0xffd34a, alert: 0xff3b2e}, coneBlend: .18,
    // Lantern bugs / sparkle motes drifting round each lamp (additive points).
    motes: {count: 4, radius: .9, speed: .6, size: .085, color: 0xffd38a, opacity: .75},
    rain: 900, rainArea: 26, rainSpeed: 14, rainWind: 1.6, rainLength: .45, rainOpacity: .32,
    signGlow: .55,            // wall signs glow a little so they read at night
    paintOpacity: .5,         // floor stencils and footprints
    postColor: 0xeef3ff,      // floodlight beams (task 121): colour, spotlight strength, cone width, ground beam
    beamLight: 60, beamCone: .32, beamOpacity: .16,
    // Task 175, the Rudolph Protocol (blackout.js drives it with setBlackout). windowRadius above is also
    // the nose's glow: outside it the screen goes dark. What stays on top of the dark, unfogged: the
    // glow layer (every renderOrder-3 overlay: guards' and drones' cones, floodlight beams, the trail,
    // guards' eye glints) plus anything with userData.glow, and whatever is put on `layer` alone (chars3d.js's
    // edge light on the figures). The 2D marker and prompts are drawn after.
    // The dark is a deep navy night, not a void: a floor of the hemisphere light (ambient), a sliver of the moon and
    // the fill (each a share of its lit value), fog and sky going to fogColor, and a veil outside the glow that stops at
    // maxDark of veilColor, so walls, guards and a fight still read. inner: how far the veil comes in under the glow.
    blackout: {ambient: .24, moon: .16, fill: .18, fogNear: -2, fogFar: 13, fogColor: 0x050a14, inner: .22, cap: .62,
      maxDark: .78, veilColor: 0x040710, layer: 6, rescan: 1},   // task 231: ambient .04 -> .07, fogFar 7 -> 9; then .24 and 13, the moon and fill kept, the veil navy and .78 (fights, guards and walls did not read in the black)
    // Playtest 8 (Jamie & Luke: "raise the graphics of all our guys to this demon"): the old low-poly cast, the one
    // seen with the 3D figures and the sprites both off, dressed to the bar chars3d.js's gear sets: every part in an
    // ink hull (inkWidth, tiles), layered kit over it, optics and LEDs that stay lit in the Rudolph Protocol's dark
    // (idle -> alert as he chases, `down` and guttering when he is out, off when dead). lean / pump: how far the old
    // rig throws itself into a chase; tails: how far the Yachtmaster's coat tails fly. budget: how many are dressed in
    // one frame. Nothing is built until such a model is actually drawn. #gear=off (chars3d.js's switch) turns it off.
    gear: {on: true, ink: 0x0b0a12, inkWidth: .02, idle: .6, wary: .5, alert: 1.5, pulse: .2, down: .2, lean: .15, pump: .7, tails: .85, budget: 6,
      merc: {plate: 0x3d414d, plateHi: 0x565a66, cloth: 0x514c45, strap: 0x613828, visor: 0xff3b2e, led: 0xff5a4a},
      armored: {plate: 0x565a66, plateHi: 0x767a84, cloth: 0x2b2e38, strap: 0x1f1b1a, trim: 0xd9782a, visor: 0xffa848, led: 0xffc878},
      dock: {slicker: 0xf4c34f, stripe: 0xdfe8ee, hat: 0xffc81e, dark: 0x1d1a2a, leather: 0x613828, steel: 0x9a9da3, brass: 0xf4c34f, lamp: 0xfff0b0, led: 0x4dff80},
      steward: {slicker: 0xe2e0d2, stripe: 0x1d3552, hat: 0xe2e0d2, dark: 0x16263d, leather: 0xa71613, steel: 0x9a9da3, brass: 0xf4c34f, lamp: 0xfff0b0, led: 0x58c8ff},
      dog: {armor: 0x2b2e38, spike: 0xc4c5c6, saddle: 0x29222a, fur: 0x806044, furHi: 0x9a7452, tooth: 0xe8e2d0, nose: 0x0b0a12, eye: 0xff4a22, led: 0xff3b2e},
      boss: {navy: 0x282c44, navyHi: 0x353a5a, gold: 0xf4c34f, goldDk: 0xb67650, white: 0xe2e0d2, red: 0xa71613, skin: 0xd9a07e, beard: 0xc4c5c6, glow: 0xffd45a}},
    // Task 176: the overcast dusk over the yacht, after Jamie's cutscene frames. yacht.js calls
    // visuals.dusk(k, shine): k 0 is the night above, 1 is all of this. Colours and strengths of the
    // lights already in the scene; nothing is added or removed (a new light recompiles every shader).
    // sky is the horizon haze of heli.js's painted sky, so fogged scenery melts into it.
    dusk: {sky: 0x96a3ad, fogNear: 30, fogFar: 96, exposure: 1.02,
      ambient: 1.5, ambientSky: 0xb7c4d2, ambientGround: 0x4b4640,
      key: 1.15, keyColor: 0xd3dcea, fill: .5, fillColor: 0x8496a8,
      water: 0x2c3c44, waterEmissive: 0x17242a, waterShine: .5,
      rain: 0xd4dee8, rainOpacity: .36, rainFirstPerson: .22},   // rainFirstPerson: the share of the drizzle that falls in first person (0 = none, as before)
  };
  function create(THREE, scene, world, def, renderer) {
    const material = (color) => new THREE.MeshStandardMaterial({color, roughness: .88, flatShading: true});
    const palette = {red: material(0xa92336), cream: material(0xffefcd), skin: material(0xd9a07e),
      boot: material(0x17232b), brass: material(0xd5a955), navy: material(0x294955),
      trouser: material(0x25333e), vest: material(0xcf8948), white: material(0xd6d5bb)};
    // Task 127: staff and targets must read apart at a glance (a staff kill in the
    // finale ends the life). Staff: hi-vis vest with reflective bands, hard hat.
    // Mercenaries: black, balaclava, red armband. Both glow a little so they read at night.
    const glow = (color, emissive, k) => { const m = material(color); m.emissive = new THREE.Color(emissive); m.emissiveIntensity = k; return m; };
    palette.hiVis = glow(0xff6a12, 0xff5a00, .35);
    palette.reflect = glow(0xdfe8ee, 0xcfe6ff, .55);
    palette.hardHat = glow(0xffc81e, 0xffb000, .18);
    palette.merc = material(0x16181d);
    // Task 179: glossy enough to catch RUDOLF's UV sheen (rudolf.js); a tag only, nothing changes here.
    for (const m of [palette.reflect, palette.hardHat, palette.brass]) m.userData.gloss = true;
    palette.mercRed = glow(0xc0222a, 0xff2020, .45);
    // Santa's coat, trousers and hat (palette.red is his alone) get a subtle emissive rim so he
    // never sinks into a dark deck. Presentation only.
    palette.red.emissive = new THREE.Color(SETTINGS.santaRim); palette.red.emissiveIntensity = SETTINGS.santaRimIntensity;
    const cube = new THREE.BoxGeometry(1, 1, 1);
    const sphere = new THREE.IcosahedronGeometry(1, 1);
    function part(parent, geo, mat, x, y, z, sx, sy, sz) {
      const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.scale.set(sx, sy, sz);
      o.castShadow = true; o.receiveShadow = true; parent.add(o); return o;
    }
    function block(parent, mat, x, y, z, sx, sy, sz) { return part(parent, cube, mat, x,y,z,sx,sy,sz); }
    function ball(parent, mat, x,y,z,sx,sy,sz) { return part(parent,sphere,mat,x,y,z,sx,sy,sz); }
    function pivot(parent,x,y,z) { const g = new THREE.Group(); g.position.set(x,y,z); parent.add(g); return g; }
    function rope(parent, points, radius, mat) {
      return part(parent,new THREE.TubeGeometry(new THREE.CatmullRomCurve3(
        points.map(p=>new THREE.Vector3(...p))),20,radius,5,false),mat,0,0,0,1,1,1);
    }
    function carriedSack(torso) {
      const cloth=material(SETTINGS.sackColor), patch=material(SETTINGS.sackPatch), cord=material(SETTINGS.sackRope);
      const cv=document.createElement('canvas');cv.width=cv.height=64;
      const ctx=cv.getContext('2d');ctx.fillStyle='#c8b598';ctx.fillRect(0,0,64,64);
      for(let i=0;i<64;i+=4) {
        ctx.fillStyle=i%8?'#9a896e':'#e0ceb0';ctx.fillRect(i,0,1,64);ctx.fillRect(0,i,64,1);
      }
      cloth.map=new THREE.CanvasTexture(cv);cloth.map.colorSpace=THREE.SRGBColorSpace;
      const root=pivot(torso,0,.25,-SETTINGS.sackBack);root.name='santa-sack';
      const shape=pivot(root,0,0,0);
      ball(shape,cloth,0,0,0,1,1,1);
      const lumps=[[-.60,-.28,-.48],[.48,.08,-.60],[-.05,-.55,.35]].map(p=>
        ball(shape,cloth,...p,.48,.46,.46));
      for(const [x,y,z,angle] of [[-.28,.05,-.94,-.2],[.88,-.24,-.20,.4]]) {
        const seam=pivot(shape,x,y,z);seam.rotation.y=x>.5?-1.25:0;seam.rotation.z=angle;
        block(seam,patch,0,0,0,.42,.37,.035);
        for(const side of [-1,1])for(let j=0;j<4;j++)
          block(seam,cord,side*.2,-.13+j*.085,-.025,.07,.018,.025);
      }
      const neck=pivot(root,0,.4,0);
      part(neck,new THREE.CylinderGeometry(.18,.10,.20,8,1,true),cloth,0,.06,0,1,1,1);
      const tie=part(neck,new THREE.TorusGeometry(.105,.024,5,12),cord,0,0,0,1,1,1);tie.rotation.x=Math.PI/2;
      rope(neck,[[.07,0,-.06],[.17,-.10,-.10],[.12,-.25,-.13]],.018,cord);
      rope(neck,[[-.05,0,-.09],[-.15,-.08,-.13],[-.12,-.19,-.15]],.018,cord);
      const strap=rope(torso,[[-.20,.02,-.25],[-.34,.12,.06],[-.24,.24,.34],
        [.02,.43,.35],[.25,.60,.12],[.22,.54,-.24],[0,.47,-.43]],.027,cord);
      // Task 134: the drawstring he whips it round on (only out during a swing).
      const line=part(torso,new THREE.CylinderGeometry(.024,.024,1,5),cord,0,0,0,1,1,1);line.visible=false;
      return {root,shape,lumps,neck,strap,line,cloth,patch,cord,lag:0,bounce:0,time:0,jolt:0,thud:null,prevK:-1,trail:[],speed:0};
    }
    function limb(parent, x, y, width, length, mat, hands, tiptoe=false) {
      const joint = pivot(parent,x,y,0);
      block(joint,mat,0,-length/2,0,width,length,width);
      const lower = pivot(joint,0,-length,0);
      block(lower,mat,0,-length*.43,0,width*.9,length*.86,width*.9);
      if (hands) {
        block(lower,palette.cream,0,-length*.76,0,width*1.2,.10,width*1.2);
        block(lower,palette.cream,0,-length*.98,.035,width*.95,.13,width*.8);
        // Separate thumb and four short fingers read as a glove, not a sphere.
        block(lower,palette.cream,x < 0 ? .085 : -.085,-length*.97,.04,.055,.08,.07);
        for(let i=0;i<4;i++) block(lower,palette.cream,-width*.34+i*width*.23,-length*1.16,.05,width*.2,.08,.065);
      } else if(tiptoe) {
        const foot=pivot(lower,0,-length*.9,0);
        block(foot,palette.boot,0,0,0,width*1.2,.16,.32);
        joint.userData.foot=foot;
      } else block(lower,palette.boot,0,-length*.9,.065,width*1.2,.16,.32);
      joint.userData.lower = lower; return joint;
    }
    // A soft dark disc under every character: grounds them on the deck even where the moon's
    // shadow map runs thin. Shared material; not an occluder, never silhouetted, no shadows.
    const blobTex=(()=>{try{const cv=document.createElement('canvas');cv.width=cv.height=64;const c=cv.getContext('2d');
      const g=c.createRadialGradient(32,32,0,32,32,32);g.addColorStop(0,'rgba(0,0,0,1)');g.addColorStop(.6,'rgba(0,0,0,.55)');g.addColorStop(1,'rgba(0,0,0,0)');
      c.fillStyle=g;c.fillRect(0,0,64,64);return new THREE.CanvasTexture(cv);}catch(e){return null;}})();
    const blobMat=new THREE.MeshBasicMaterial({color:SETTINGS.blob.color,map:blobTex||undefined,transparent:true,opacity:SETTINGS.blob.opacity,depthWrite:false});
    const blobGeo=new THREE.CircleGeometry(1,16);
    function blob(root,scale=1) {
      const m=new THREE.Mesh(blobGeo,blobMat);m.rotation.x=-Math.PI/2;m.position.y=.02;
      m.scale.setScalar(SETTINGS.blob.radius*scale);m.renderOrder=1;m.castShadow=m.receiveShadow=false;m.name='blob';
      root.add(m);return m;
    }
    function character(type) {
      const root = new THREE.Group(); root.name = 'visual-' + type;
      blob(root, type==='dog'?.9:1);
      const body = pivot(root,0,0,0);
      const santa = type === 'santa', dog = type === 'dog';
      if (dog) {
        const fur = material(0x806044);
        block(body,fur,0,.48,0,.35,.4,.72);
        ball(body,fur,0,.69,.4,.22,.24,.25);
        block(body,palette.boot,0,.62,.62,.18,.13,.22);
        const legs = [];
        for(const x of [-.15,.15]) for(const z of [-.25,.25]) {
          const leg = pivot(body,x,.4,z); block(leg,fur,0,-.16,0,.11,.32,.12); legs.push(leg);
        }
        const tail = block(body,fur,0,.6,-.47,.08,.08,.38); tail.rotation.x=-.6;
        root.userData.rig = {body, dog:true, legs, phase:0, down:0, x:NaN,z:NaN};
        return root;
      }
      const staff = type === 'dockhand' || type === 'steward', merc = type === 'guard';
      const coat = santa ? palette.red : merc ? palette.merc : palette.navy;
      const torso = pivot(body,0,.82,0);
      const belly = santa ? pivot(torso,0,0,0) : torso;
      part(belly,new THREE.CylinderGeometry(santa?.29:.24,santa?.39:.27,.65,8),coat,0,.24,0,1,1,1);
      if(santa) {
        part(torso,new THREE.CylinderGeometry(.37,.39,.11,8),palette.cream,0,-.035,0,1,1,1);
        block(torso,palette.cream,0,.26,.30,.08,.55,.045);
        part(torso,new THREE.CylinderGeometry(.34,.35,.12,8),palette.boot,0,.13,0,1,1,1);
        block(torso,palette.brass,0,.13,.35,.16,.15,.045);
        block(torso,palette.boot,0,.13,.378,.085,.075,.015);
      } else {
        if(staff) {   // hi-vis vest all the way round, two reflective bands, shoulder straps
          part(torso,new THREE.CylinderGeometry(.262,.292,.5,10),palette.hiVis,0,.25,0,1,1,1);
          for(const y of [.14,.34]) part(torso,new THREE.CylinderGeometry(y>.2?.267:.284,y>.2?.27:.288,.055,10),palette.reflect,0,y,0,1,1,1);
          for(const x of [-.14,.14]) block(torso,palette.hiVis,x,.52,0,.08,.08,.44);
        } else {      // mercs: a black plate carrier with pouches
          block(torso,merc?palette.boot:palette.trouser,0,.25,.18,.46,.45,.17);
          for(const x of [-.14,0,.14]) block(torso,merc?palette.merc:palette.brass,x,.18,.28,.11,.12,.05);
        }
        block(torso,palette.boot,.29,.3,.02,.08,.19,.13); // radio
        block(torso,palette.boot,.29,.45,.02,.018,.17,.018);
        block(torso,palette.boot,0,.03,0,.55,.09,.38);
      }
      const head = pivot(torso,0,.72,0);
      ball(head,merc?palette.merc:palette.skin,0,0,0,.22,.24,.21);   // a merc's balaclava
      ball(head,merc?palette.merc:palette.skin,0,-.015,.21,.075,.065,.07);
      if(merc) block(head,palette.skin,0,.05,.185,.25,.065,.05);       // the eye slit
      for(const x of [-.085,.085]) block(head,palette.boot,x,.05,merc?.21:.19,.035,.025,.035);
      let beard=null, hat=null;
      if(santa) {
        beard=pivot(head,0,-.08,.15);
        ball(beard,palette.cream,0,-.10,0,.24,.23,.17);
        for(const x of [-.11,.11]) ball(head,palette.cream,x,-.05,.22,.12,.065,.07);
        part(head,new THREE.CylinderGeometry(.23,.23,.10,10),palette.cream,0,.18,0,1,1,1);
        hat=pivot(head,0,.18,0);
        const cone = part(hat,new THREE.ConeGeometry(.23,.44,8),palette.red,-.035,.24,0,1,1,1); cone.rotation.z=.22;
        ball(hat,palette.cream,-.14,.41,0,.085,.085,.085);
      } else if(staff) {   // a yellow hard hat
        const dome=part(head,new THREE.SphereGeometry(.245,12,8,0,Math.PI*2,0,Math.PI/2),palette.hardHat,0,.1,0,1,1,1); dome.scale.set(1,.85,1.05);
        part(head,new THREE.CylinderGeometry(.29,.29,.03,14),palette.hardHat,0,.1,.03,1,1,1);
      } else {
        part(head,new THREE.CylinderGeometry(.23,.23,.13,8),merc?palette.merc:palette.navy,0,.2,0,1,1,1);
        block(head,palette.boot,0,.15,.2,.36,.045,.25);
      }
      const arms = [-1,1].map(side=>limb(torso,side*.34,.47,.16,.29,coat,true));
      if(merc) part(arms[0],new THREE.CylinderGeometry(.088,.088,.07,10),palette.mercRed,0,-.08,0,1,1,1);   // red armband
      const legs = [-1,1].map(side=>limb(body,side*.16,.75,.19,.29,santa?palette.red:palette.trouser,false,santa));
      const sack=santa?carriedSack(torso):null;
      root.userData.rig = {body,torso,head,arms,legs,belly,beard,hat,sack,phase:0,down:0,x:NaN,z:NaN};
      return root;
    }

    // Playtest 8: the old cast's gear (SETTINGS.gear). For each joint of a model: one ink hull (every part that hangs
    // on the joint, and every piece of kit, swollen by the ink's width about its own middle and drawn inside out),
    // one mesh of kit, one of lit optics; the geometry is shared by everyone of that cut. The rig's joints are left
    // exactly as they were (chars3d.js's figures follow them).
    const GEAR=SETTINGS.gear, gearGeos=new Map(), flatOf=new WeakMap(), HALF=Math.PI/2;
    let gearMats=null, gemGeo=null, domeGeo=null;
    function gearMaterials() {
      if(gearMats)return gearMats;
      gemGeo=new THREE.IcosahedronGeometry(1,0);domeGeo=new THREE.SphereGeometry(1,8,3,0,Math.PI*2,0,HALF);
      const lit=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.8,flatShading:true});
      const ink=new THREE.MeshBasicMaterial({color:GEAR.ink,side:THREE.BackSide});
      const glow=new THREE.MeshBasicMaterial({vertexColors:true,toneMapped:false});
      for(const m of [lit,ink,glow]) {   // as protectVisible does: his own pixels are never x-rayed by his rear limbs
        m.stencilWrite=true;m.stencilRef=1;m.stencilFunc=THREE.AlwaysStencilFunc;m.stencilZPass=THREE.ReplaceStencilOp;protectedMaterials.add(m);
      }
      return gearMats={lit,ink,glow};
    }
    function sculptor() {
      const L={p:[],c:[]}, I=[], Gl={p:[],c:[]}, w=GEAR.inkWidth;
      const m=new THREE.Matrix4(), grown=new THREE.Matrix4(), q=new THREE.Quaternion(), e=new THREE.Euler(), P=new THREE.Vector3(),
        S=new THREE.Vector3(), v=new THREE.Vector3(), up=new THREE.Vector3(0,1,0), to=new THREE.Vector3(), col=new THREE.Color();
      const flat=geo=>{
        let b=flatOf.get(geo);
        if(!b){const f=geo.index?geo.toNonIndexed():geo;f.computeBoundingBox();
          b={pos:f.attributes.position,c:f.boundingBox.getCenter(new THREE.Vector3()),d:f.boundingBox.getSize(new THREE.Vector3())};flatOf.set(geo,b);}
        return b;
      };
      const push=(out,b,mat)=>{const a=b.pos;for(let i=0;i<a.count;i++){v.fromBufferAttribute(a,i).applyMatrix4(mat);out.push(v.x,v.y,v.z);}return a.count;};
      function hull(geo,mat) {
        const b=flat(geo);S.setFromMatrixScale(mat);
        const f=i=>{const span=b.d.getComponent(i)*S.getComponent(i);return span>1e-4?(span+2*w)/span:1;}, fx=f(0), fy=f(1), fz=f(2);
        grown.makeScale(fx,fy,fz).setPosition(b.c.x*(1-fx),b.c.y*(1-fy),b.c.z*(1-fz)).premultiply(mat);
        push(I,b,grown);
      }
      // one piece: o.rx/ry/rz turn it, o.to points its +y along a direction, o.glow puts it with the lit optics, o.ink false leaves it unlined
      function put(geo,x,y,z,sx,sy,sz,color,o) {
        o=o||{};
        if(o.to)q.setFromUnitVectors(up,to.set(o.to[0],o.to[1],o.to[2]).normalize());else q.setFromEuler(e.set(o.rx||0,o.ry||0,o.rz||0));
        m.compose(P.set(x,y,z),q,S.set(sx,sy,sz));
        const b=flat(geo), dst=o.glow?Gl:L, n=push(dst.p,b,m);
        col.setHex(color);
        for(let i=0;i<n;i++)dst.c.push(col.r,col.g,col.b);
        if(!o.glow&&o.ink!==false)hull(geo,m);
      }
      const geo=(p,c)=>{
        if(!p.length)return null;
        const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
        if(c)g.setAttribute('color',new THREE.Float32BufferAttribute(c,3));
        g.computeVertexNormals();g.computeBoundingSphere();return g;
      };
      return {
        box:(x,y,z,sx,sy,sz,c,o)=>put(cube,x,y,z,sx,sy,sz,c,o),
        gem:(x,y,z,sx,sy,sz,c,o)=>put(gemGeo,x,y,z,sx,sy,sz,c,o),
        dome:(x,y,z,sx,sy,sz,c,o)=>put(domeGeo,x,y,z,sx,sy,sz,c,o),
        cyl:(x,y,z,top,bottom,h,sides,c,o)=>put(new THREE.CylinderGeometry(top,bottom,h,sides),x,y,z,1,1,1,c,o),
        hull:o=>{o.updateMatrix();hull(o.geometry,o.matrix);},
        done:()=>({lit:geo(L.p,L.c),ink:geo(I,null),glow:geo(Gl.p,Gl.c)}),
      };
    }
    // The kits, in each joint's own space (+z his front, arm / leg 0 his right). K: the sculptor, C: the cut's colours,
    // i: which arm or leg, V: the richer cut of the two that share a kit (armoured mercenary, steward).
    const mercKit={
      torso(K,C,i,V) {
        K.box(0,.38,.275,.44,.2,.05,C.plate,{rx:-.1});K.box(0,.385,.305,.3,.11,.02,C.plateHi,{rx:-.1});   // chest plate, its raised centre
        K.box(0,.17,.275,.4,.2,.05,C.cloth);                                                                // cummerbund
        for(const x of [-.14,0,.14]){K.box(x,.13,.325,.105,.15,.05,C.plate);K.box(x,.195,.335,.11,.035,.055,C.plateHi);}   // mag pouches and their flaps
        K.box(-.02,.3,.368,.06,.6,.016,C.strap,{rz:.7});                                                    // the sling across him
        K.box(0,.3,-.275,.38,.4,.13,C.cloth);K.cyl(0,.535,-.28,.07,.07,.44,6,C.plate,{rz:HALF});          // back panel, bedroll
        K.box(.16,.46,.305,.035,.035,.014,C.led,{glow:1});K.box(.29,.37,.09,.03,.03,.014,C.led,{glow:1});   // LEDs: his chest, his radio
        if(V){K.cyl(0,.6,0,.2,.255,.1,8,C.plateHi);K.cyl(0,.55,0,.268,.268,.028,8,C.trim);K.box(0,0,.2,.3,.2,.045,C.plate,{rx:.12});}   // gorget, its trim, groin plate
      },
      head(K,C,i,V) {
        K.box(0,.05,.2,.31,.11,.04,C.cloth);                                                                // goggle frame
        K.box(0,.05,.226,.27,.05,.02,C.visor,{glow:1});                                                     // the visor
        if(V) {
          K.cyl(0,.2,0,.25,.268,.2,8,C.plate);K.cyl(0,.1,0,.28,.28,.03,8,C.trim);K.box(0,.33,-.02,.04,.09,.42,C.trim);   // pot helmet, trim, crest
          for(const s of [-1,1])K.box(s*.2,-.06,.09,.06,.22,.22,C.plate);                                    // cheek guards
          K.box(0,-.1,.245,.24,.15,.1,C.plate);K.box(0,-.07,.3,.05,.17,.02,C.visor,{glow:1});              // face plate, the T's upright
        } else {
          K.cyl(0,.21,0,.21,.252,.15,8,C.plate);K.box(0,.295,0,.09,.03,.3,C.plateHi);K.box(0,.24,.245,.11,.07,.04,C.plateHi);   // helmet shell, rail, optics mount
          for(const s of [-1,1])K.box(s*.225,.03,0,.05,.13,.13,C.plate);                                     // ear cups
          K.box(.255,.06,0,.014,.03,.03,C.led,{glow:1});
        }
      },
      arm(K,C,i,V) {
        const s=i?1:-1;
        K.dome(s*.02,-.03,0,.145,.12,.155,C.plate);K.box(s*.02,-.045,0,.25,.045,.26,C.plateHi);          // pauldron and its rim
        if(V){K.box(s*.12,.02,0,.05,.13,.14,C.trim,{rz:-s*.45});K.box(s*.01,-.17,0,.19,.1,.19,C.plate);}   // spur, upper arm plate
      },
      forearm(K,C,i,V){K.box(0,-.09,0,.18,.14,.18,C.plate);if(V)K.box(0,-.03,0,.2,.03,.2,C.trim);},      // bracer
      leg(K,C,i,V) {
        const s=i?1:-1;
        K.box(0,-.09,0,.215,.035,.215,C.strap);
        if(!i){K.box(s*.12,-.16,.01,.06,.18,.13,C.cloth);K.box(s*.155,-.12,.01,.02,.07,.09,C.plateHi);}   // drop-leg holster
        if(V)K.box(0,-.18,.1,.15,.19,.04,C.plate);
      },
      shin(K,C,i,V){K.box(0,-.02,.095,.15,.12,.06,C.plate,{rx:-.2});if(V)K.box(0,-.13,.095,.13,.14,.04,C.plateHi);},   // knee cap, shin plate
    };
    const dockKit={
      torso(K,C,i,V) {
        if(V) {   // the steward's whites over the vest: navy bands, two rows of brass buttons
          K.cyl(0,.25,0,.272,.3,.5,10,C.slicker);
          for(const y of [.14,.34])K.cyl(0,y,0,y>.2?.278:.294,y>.2?.281:.298,.05,10,C.stripe);
          for(const s of [-1,1])for(const y of [.22,.31,.4])K.cyl(s*.07,y,.265-(y-.3)*.056,.022,.022,.04,6,C.brass,{rx:HALF});
        } else {  // the slicker's zip, a chevron on his back
          K.box(0,.26,.29,.03,.46,.03,C.dark);
          K.box(-.085,.3,-.285,.05,.3,.03,C.stripe,{rz:.5});K.box(.085,.3,-.285,.05,.3,.03,C.stripe,{rz:-.5});
        }
        K.cyl(0,-.075,0,.3,.34,.1,10,C.slicker);K.cyl(0,.6,-.01,.17,.215,.09,8,C.slicker);               // hem, collar
        K.box(-.13,.42,.28,.11,.1,.04,C.dark);K.box(-.13,.455,.3,.115,.03,.03,C.steel);                  // chest pocket
        K.box(.15,.47,.28,.07,.11,.05,C.dark);K.box(.175,.56,.28,.014,.1,.014,C.dark);                   // shoulder mic...
        K.box(.135,.5,.31,.024,.024,.014,C.led,{glow:1});K.box(.29,.37,.09,.03,.03,.014,C.led,{glow:1});   // ...its LED, and the radio's
        for(const s of [-1,1]){K.box(s*.27,-.03,.07,.09,.17,.15,C.leather);K.box(s*.27,.045,.07,.1,.03,.16,C.dark);}   // belt pouches
        K.box(0,.03,.2,.1,.09,.03,C.brass);                                                                 // buckle
        K.box(-.31,-.13,-.07,.035,.26,.05,C.steel,{rx:.2});K.box(-.31,-.27,-.1,.035,.07,.11,C.steel,{rx:.2});   // the wrench on his belt
      },
      head(K,C,i,V) {
        if(V){K.dome(0,.1,0,.257,.225,.27,C.hat);K.cyl(0,.1,.03,.305,.305,.04,12,C.hat);K.cyl(0,.135,0,.262,.262,.04,10,C.stripe);   // a white cap over the hat
          K.box(0,.2,.25,.07,.07,.03,C.brass,{rz:Math.PI/4});K.box(.235,0,0,.03,.07,.06,C.dark);K.box(.252,.01,0,.012,.025,.025,C.led,{glow:1});}   // badge, earpiece
        else{K.box(0,.3,0,.05,.04,.26,C.hat);                                                               // the hard hat's ridge
          K.box(0,.2,.25,.09,.07,.05,C.dark);K.box(0,.2,.28,.055,.04,.014,C.lamp,{glow:1});               // head lamp
          for(const s of [-1,1])K.box(s*.235,0,-.01,.05,.13,.12,C.hat);}                                    // ear defenders
      },
      arm(K,C,i){const s=i?1:-1;K.box(s*.01,-.035,0,.2,.1,.2,C.slicker);K.box(0,-.2,0,.185,.045,.185,C.stripe);},   // shoulder cape, sleeve band
      forearm(K,C){K.box(0,-.19,0,.17,.05,.17,C.leather);},                                                 // glove cuff
      leg(K,C){K.box(0,-.24,0,.215,.04,.215,C.stripe);},
      shin(K,C){K.box(0,-.165,0,.2,.04,.2,C.slicker);},                                                     // boot top
    };
    const KITS={
      merc: mercKit, armored: mercKit, dock: dockKit, steward: dockKit,
      dog: {
        body(K,C) {
          K.box(0,.83,.585,.3,.07,.16,C.saddle,{rx:.7});K.box(0,.932,.38,.2,.03,.28,C.saddle);           // brow ridge, the flat of his skull
          for(const s of [-1,1]) {
            K.box(s*.205,.66,.45,.05,.22,.22,C.furHi,{ry:s*.25});                                           // cheek planes
            K.cyl(s*.14,.99,.34,0,.075,.22,4,C.saddle,{rz:-s*.2,rx:-.12});                                  // cropped ears
            K.box(s*.105,.745,.606,.09,.07,.02,C.saddle);K.box(s*.105,.745,.62,.06,.04,.02,C.eye,{glow:1});   // eye sockets, eyes
            K.cyl(s*.065,.535,.71,.018,0,.05,4,C.tooth,{ink:false});                                        // fangs
            K.gem(s*.185,.5,-.24,.1,.2,.2,C.fur);K.gem(s*.185,.52,.2,.09,.17,.15,C.fur);                  // haunches, shoulders
          }
          K.box(0,.69,.63,.13,.05,.22,C.saddle);K.box(0,.545,.61,.16,.035,.2,C.saddle,{rx:.1});K.box(0,.655,.735,.09,.06,.03,C.nose);   // muzzle, jaw, nose
          K.box(0,.39,.3,.24,.2,.16,C.furHi,{rx:-.3});                                                      // the deep chest
          K.box(0,.69,-.04,.3,.03,.56,C.saddle);                                                            // saddle
          for(const z of [.2,0,-.2]){K.box(0,.715,z,.15,.035,.15,C.armor);K.cyl(0,.775,z,0,.035,.09,4,C.spike);}   // spine plates, a spur on each
          const cy=.6, cz=.27, tilt=1.04, ay=Math.cos(tilt), az=Math.sin(tilt);                             // the collar, round his neck's own line
          K.cyl(0,cy,cz,.245,.245,.07,8,C.armor,{rx:tilt});
          for(const deg of [0,45,90,135,180]) {
            const a=deg*Math.PI/180, d=[Math.cos(a),Math.sin(a)*az,-Math.sin(a)*ay], r=.285;
            K.cyl(d[0]*r,cy+d[1]*r,cz+d[2]*r,0,.035,.09,4,C.spike,{to:d});
          }
          K.box(0,.43,.375,.05,.06,.02,C.spike);K.box(0,.43,.39,.026,.026,.012,C.led,{glow:1});          // his tag, its LED
        },
        paw(K,C){K.box(0,-.305,.03,.135,.05,.18,C.saddle);},
      },
      boss: {   // the Yachtmaster: an admiral's coat and cap over the mercenary he is built on
        torso(K,C) {
          K.box(0,.27,.3,.48,.5,.06,C.navyHi);                                                              // the double-breasted front
          for(const s of [-1,1]) {
            for(const y of [.12,.27,.42])K.cyl(s*.11,y,.335,.03,.03,.02,6,C.gold,{rx:HALF});               // two columns of brass buttons
            K.box(s*.31,.5,0,.24,.045,.22,C.gold,{rz:-s*.15});K.box(s*.435,.45,0,.03,.09,.2,C.goldDk);   // epaulette boards, their fringe
          }
          K.box(0,.3,.345,.075,.7,.02,C.red,{rz:.75});                                                      // sash
          K.cyl(0,.6,-.02,.19,.23,.1,8,C.navyHi);K.cyl(0,.655,-.02,.196,.196,.02,8,C.gold);               // stand collar, its gold edge
          K.cyl(0,-.1,0,.3,.36,.16,10,C.navy);                                                              // the coat's skirt
        },
        head(K,C) {
          K.box(0,-.03,.17,.3,.2,.08,C.skin);K.box(0,-.14,.15,.27,.14,.13,C.beard);                       // his face out of the balaclava, the beard
          K.cyl(0,.15,0,.243,.243,.03,8,C.gold);K.cyl(0,.3,-.01,.272,.236,.08,10,C.white);                 // gold braid, the cap's white crown
          K.cyl(0,.345,-.01,.03,.03,.014,6,C.gold);
          K.box(0,.24,.238,.09,.09,.02,C.gold,{rz:Math.PI/4});K.box(0,.24,.252,.045,.045,.012,C.glow,{rz:Math.PI/4,glow:1});   // badge, its lit core
        },
        arm(K,C){K.box(0,-.2,0,.185,.04,.185,C.gold);},
        forearm(K,C){for(const y of [-.14,-.2])K.box(0,y,0,.17,.035,.17,C.gold);},                         // an admiral's rings
        leg(K,C,i){K.box((i?1:-1)*.1,-.145,0,.014,.28,.06,C.gold);},                                        // the trouser stripe
        tail(K,C){K.box(0,-.25,0,.23,.5,.04,C.navy);K.box(0,-.49,0,.23,.03,.05,C.gold);K.cyl(0,-.03,-.03,.028,.028,.02,6,C.gold,{rx:HALF});},
        tails: true,
      },
    };
    const armoredGuard=g=>!!(g.armor||g.armored||/ARMORED/i.test(g.name||''));
    const gearCut=(g,r,type)=>r.dog?'dog':g.boss?'boss':type==='guard'?(armoredGuard(g)?'armored':'merc'):type==='dockhand'?'dock':type==='steward'?'steward':'plain';
    function undress(r) {
      const E=r.gear;if(!E)return;
      for(const o of E.meshes)if(o.parent)o.parent.remove(o);
      if(E.glowMat)E.glowMat.dispose();
      r.gear=null;
    }
    function dress(root,r,g,cut) {
      const M=gearMaterials(), type=root.name.slice(7), kit=KITS[cut]||null, C=GEAR[cut]||{}, rich=cut==='armored'||cut==='steward';
      const E=r.gear={cut,meshes:[],glowMat:null,tails:null,t:Math.random()*9,alert:0,tail:0};
      const add=(joint,geo,mat,name,trim)=>{
        const o=new THREE.Mesh(geo,mat);o.name=name;o.matrixAutoUpdate=false;o.castShadow=false;o.receiveShadow=!trim;
        if(trim)o.userData.trim=true;   // never x-rayed, never flashed white (mark, whiteFlash)
        joint.add(o);E.meshes.push(o);return o;
      };
      const on=(joint,part,i)=>{
        if(!joint)return;
        const key=type+':'+cut+'/'+part+(i===undefined?'':i);
        let G=gearGeos.get(key);
        if(!G) {
          const K=sculptor();
          for(const o of joint.children)if(o.isMesh&&o.name!=='blob')K.hull(o);
          if(kit&&typeof kit[part]==='function')kit[part](K,C,i,rich);
          G=K.done();gearGeos.set(key,G);
        }
        if(G.ink)add(joint,G.ink,M.ink,'gear-ink',true);
        if(G.lit)add(joint,G.lit,M.lit,'gear',false);
        if(G.glow){E.glowMat=E.glowMat||M.glow.clone();add(joint,G.glow,E.glowMat,'gear-glow',true).userData.glow=true;}
      };
      if(r.dog){on(r.body,'body');r.legs.forEach(leg=>on(leg,'paw'));}
      else {
        if(kit&&kit.tails)E.tails=[-1,1].map(s=>{const p=pivot(r.torso,s*.125,-.07,-.275);E.meshes.push(p);return p;});   // (before the torso's own hull is taken: groups are not in it)
        on(r.torso,'torso');on(r.head,'head');
        r.arms.forEach((arm,i)=>{on(arm,'arm',i);on(arm.userData.lower,'forearm',i);});
        r.legs.forEach((leg,i)=>{on(leg,'leg',i);on(leg.userData.lower,'shin',i);});
        if(E.tails)E.tails.forEach((p,i)=>on(p,'tail',i));
      }
      delete root.userData._silMarked;   // the x-ray pass takes the kit in with the rest of him
    }
    // From render(), where a model's `visible` is the truth (chars3d.js and sprites3d.js have hidden what they replace).
    function dressShown(actors,mode) {
      const C3=window.PortChars3D, off=!GEAR.on||(C3&&C3.SETTINGS&&C3.SETTINGS.gear&&C3.SETTINGS.gear.on===false);
      if((window.PortGfx&&PortGfx.sprites&&window.SpritePack&&SpritePack.ok)||(mode!=='finale'&&C3&&C3.on))return;   // the old cast isn't the look (first person: the 3D figures stand down)
      let budget=GEAR.budget;
      for(let i=0;i<actors.length&&budget>0;i++) {
        const root=actors[i].group, r=root.userData.rig, g=Stealth.guards[i];
        if(!r||!g)continue;
        if(off){if(r.gear)undress(r);continue;}
        if(!root.visible)continue;
        const probe=(r.torso||r.body).children.find(o=>o.isMesh&&!o.userData.trim);
        if(probe&&!probe.visible)continue;   // sprites3d.js has his meshes hidden one by one
        const cut=gearCut(g,r,root.name.slice(7));
        if(r.gear&&r.gear.cut===cut)continue;
        undress(r);
        try{dress(root,r,g,cut);}catch(err){console.warn('visuals gear:',err);undress(r);r.gear={cut,meshes:[],glowMat:null,tails:null,t:0,alert:0,tail:0};}
        budget--;
      }
    }
    // Each frame such a model is animated: the optics' level, and the coat tails on their own joints.
    function gearLive(r,g,dt,walking,down) {
      const E=r.gear, hot=g.state==='chase'||(g.windup||0)>0||!!(g.bossAction&&g.bossAction.state), wary=(g.suspicion||0)>.05||g.state==='search';
      E.t+=dt;E.alert+=((hot?1:wary?GEAR.wary:0)-E.alert)*(1-Math.exp(-dt*8));
      if(E.glowMat)E.glowMat.color.setScalar(g.state==='dead'?0:g.state==='ko'?GEAR.down*(.6+.4*Math.sin(E.t*31)):
        GEAR.idle+(GEAR.alert-GEAR.idle)*E.alert*(1+GEAR.pulse*Math.sin(E.t*9)));
      if(E.tails) {   // they trail behind a stride, fly on a charge, whip when he is struck
        const run=down?0:walking?(hot?1:.55):hot?.25:0, kick=(g.flinch||0)>0?.5:0;
        E.tail+=(GEAR.tails*run+kick-E.tail)*(1-Math.exp(-dt*7));
        E.tails.forEach((p,i)=>p.rotation.set(.1+E.tail+Math.sin(E.t*11+i*1.9)*.13*(run+kick),0,(i?-1:1)*(.05+.12*E.tail)));
      }
    }
    // The old rig's chase with some go in it: chest into the run, elbows bent and pumping, chin up to his man.
    function chasePose(r,g,dt,walking,still) {
      const hot=!still&&(g.state==='chase'||(g.windup||0)>0)?1:0;
      r.hot=(r.hot||0)+(hot-(r.hot||0))*(1-Math.exp(-dt*10));
      const k=r.hot;
      if(k<.01)return;
      const run=walking?1:.4;
      r.torso.rotation.x+=GEAR.lean*k*run;r.head.rotation.x-=GEAR.lean*.7*k*run;
      r.arms.forEach(arm=>{arm.rotation.x*=1+GEAR.pump*.5*k;arm.userData.lower.rotation.x-=GEAR.pump*k;});
      r.legs.forEach(leg=>{leg.rotation.x*=1+.25*k;});
    }

    // Small generated material maps keep this study self-contained and file:// compatible.
    function texture(kind) {
      const canvas=document.createElement('canvas'); canvas.width=canvas.height=128;
      const c=canvas.getContext('2d');
      c.fillStyle=kind==='wall'?'#a5b2aa':kind==='crate'?'#91744f':'#52646b'; c.fillRect(0,0,128,128);
      let seed=19; const rand=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
      for(let i=0;i<1400;i++) { c.fillStyle=`rgba(${rand()>.5?'255,255,235':'0,10,15'},.07)`;c.fillRect(rand()*128,rand()*128,1+rand()*3,1); }
      if(kind==='wall') {
        c.fillStyle='#355861';c.fillRect(0,76,128,52);c.fillStyle='#cead6b';c.fillRect(0,74,128,3);
        c.fillStyle='#203b45';c.fillRect(0,119,128,9);
      } else if(kind==='crate') {
        c.strokeStyle='#493e30';c.lineWidth=3;
        for(let x=0;x<128;x+=32){c.beginPath();c.moveTo(x,0);c.lineTo(x,128);c.stroke();}
        c.strokeStyle='#bea273';c.lineWidth=10;c.strokeRect(6,6,116,116);c.beginPath();c.moveTo(10,118);c.lineTo(118,10);c.stroke();
      } else {
        c.strokeStyle='#283b44';c.lineWidth=3;c.strokeRect(1,1,126,126);
        c.fillStyle='#77847e'; for(const x of [6,120]) for(const y of [6,120])c.fillRect(x,y,2,2);
      }
      const t=new THREE.CanvasTexture(canvas);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());return t;
    }
    for(const [key,kind] of [['stone','wall'],['wood','wall'],['concrete','floor'],['crate','crate']]) {
      world.materials[key].map=texture(kind);world.materials[key].color.set(0xffffff);world.materials[key].needsUpdate=true;
    }
    // Task 235: Luke's tiles (assets/tiles/tiles.js, window.PortTiles) on the skinned batches world.js made.
    const tileCache=new Map();
    function tileTexture(name) {
      if(tileCache.has(name))return tileCache.get(name);
      const uri=window.PortTiles&&window.PortTiles.tiles[name]; let t=null;
      if(uri){const img=new Image();t=new THREE.Texture(img);t.colorSpace=THREE.SRGBColorSpace;t.wrapS=t.wrapT=THREE.RepeatWrapping;
        t.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());img.onload=()=>{t.needsUpdate=true;};img.src=uri;}
      tileCache.set(name,t);return t;
    }
    for(const m of Object.values(world.materials)) if(m.userData&&m.userData.tile) {
      const t=tileTexture(m.userData.tile);
      if(t){m.map=t;m.color.set(0xffffff);} else if(m.userData.wall){m.map=world.materials.stone.map;m.color.set(0xffffff);}   // no tiles file: as an unskinned wall
      m.needsUpdate=true;
    }
    // Wall caps use a plain finish rather than wrapping the wall's dado stripe over the roof.
    const cap=material(0x212836);   // Wave 3: dark architectural slate (matches cutCap), not the bright blue-teal it showed under moonlight
    cap.userData.wallCap=true;   // task 162: its inside (the bottom face) shows in the cutaway, painted as the cut cap
    for(const mesh of world.root.children) if(mesh.isInstancedMesh &&
      ([world.materials.stone,world.materials.wood].includes(mesh.material)||(mesh.material.userData&&mesh.material.userData.wall))) {
      const side=mesh.material;mesh.material=[side,side,cap,cap,side,side];
    }
    // PS1 grain: a shared 64x64 nearest-filtered noise map, multiplied in at low contrast over the
    // big flat Lambert surfaces (deck planks, yacht deck, barrels, doors), so they stop reading as
    // untextured fills. The textured keys above (stone/wood/concrete/crate) already carry their own maps.
    try {
      if(SETTINGS.grain.enabled) {
        const cv=document.createElement('canvas');cv.width=cv.height=64;const c=cv.getContext('2d');
        let seed=7; const rand=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
        const img=c.createImageData(64,64), a=SETTINGS.grain.amount;
        for(let i=0;i<img.data.length;i+=4){const v=Math.round(255*(1-a/2+a*rand()));img.data[i]=img.data[i+1]=img.data[i+2]=v;img.data[i+3]=255;}
        c.putImageData(img,0,0);
        const grain=new THREE.CanvasTexture(cv);grain.magFilter=grain.minFilter=THREE.NearestFilter;grain.generateMipmaps=false;
        grain.wrapS=grain.wrapT=THREE.RepeatWrapping;grain.repeat.set(SETTINGS.grain.repeat,SETTINGS.grain.repeat);grain.colorSpace=THREE.NoColorSpace;
        for(const key of SETTINGS.grain.keys){const m=world.materials[key];if(m&&!m.map){m.map=grain;m.needsUpdate=true;}}
      }
    } catch(e) { console.warn('visuals: grain skipped', e); }
    // Water: swap the plain Lambert for a slightly emissive one whose glow breathes in update(). Same colour family.
    let waterMat=null, ripple=null;
    try {
      const W=SETTINGS.water, old=world.materials.water;
      // Lambert, not Phong: a Phong specular on the big flat plane read as a pale sky-blue sheet from overhead.
      waterMat=new THREE.MeshLambertMaterial({color:W.color,emissive:W.emissive,emissiveIntensity:W.emissiveMin});
      // Task 176: the dusk sky can lie on the water (first person only; dusk() below). Off (0) at night.
      if(window.PortHeli){
        waterMat.envMap=PortHeli.sky(THREE).env;waterMat.combine=THREE.MixOperation;waterMat.reflectivity=0;
        // wind on the water: where the sky lies (the specular map), in long ripples that drift (update())
        const cv=document.createElement('canvas');cv.width=cv.height=128;const c=cv.getContext('2d');
        let seed=31;const rand=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
        c.fillStyle='#8a8a8a';c.fillRect(0,0,128,128);
        for(let i=0;i<420;i++){const y=rand()*128,x=rand()*128,l=10+rand()*46,v=rand()>.5?255:20;c.fillStyle=`rgba(${v},${v},${v},${.10+rand()*.22})`;
          c.fillRect(x,y,l,1+rand()*2.2);c.fillRect(x-128,y,l,1+rand()*2.2);}
        ripple=new THREE.CanvasTexture(cv);ripple.wrapS=ripple.wrapT=THREE.RepeatWrapping;ripple.repeat.set(world.level.width/9,world.level.height/9);
        waterMat.specularMap=ripple;
      }
      Object.assign(waterMat,{stencilWrite:old.stencilWrite,userData:old.userData});
      world.root.traverse(o=>{if(o.isMesh&&o.material===old)o.material=waterMat;});
      world.materials.water=waterMat;
    } catch(e) { console.warn('visuals: water material skipped', e); world.materials.water.color.set(SETTINGS.water.color); }
    scene.background.set(SETTINGS.sky);scene.fog.color.set(SETTINGS.sky);
    renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=SETTINGS.exposure;
    // Cheap post: CSS filter on the canvas and a fixed radial vignette div in the canvas's exact
    // CSS box, inserted before #hud so the HUD stays on top. Guarded: a failure here can't break boot.
    try {
      const P=SETTINGS.post;
      if(P.enabled && renderer.domElement && renderer.domElement.style) {
        renderer.domElement.style.filter=P.filter;
        const v=document.createElement('div');v.id='vignette';
        v.style.cssText='position:absolute;top:50%;left:50%;width:min(100vw,177.7778vh);height:min(100vh,56.25vw);transform:translate(-50%,-50%);pointer-events:none;'+
          `background:radial-gradient(ellipse at center, rgba(0,0,0,0) 48%, rgba(0,0,0,${P.vignette}) 100%);`;
        const hud=document.querySelector('#hud');
        if(hud&&hud.parentNode)hud.parentNode.insertBefore(v,hud);else document.body.appendChild(v);
      }
    } catch(e) { console.warn('visuals: post skipped', e); }
    // Wet puddles: glossy, so the lamps and the moon catch in them.
    Object.assign(world.materials.puddle,{color:new THREE.Color(0x24414d),roughness:.08,metalness:.35});
    world.materials.puddle.needsUpdate=true;
    const hemi=new THREE.HemisphereLight(SETTINGS.ambientSky,SETTINGS.ambientGround,SETTINGS.ambient);scene.add(hemi);
    const sun=new THREE.DirectionalLight(SETTINGS.moonColor,SETTINGS.moon);sun.castShadow=true;   // the moon
    sun.shadow.mapSize.set(SETTINGS.shadowMap,SETTINGS.shadowMap);
    Object.assign(sun.shadow.camera,{left:-13,right:13,top:13,bottom:-13,near:1,far:45});
    sun.shadow.normalBias=SETTINGS.shadowNormalBias;sun.shadow.bias=-.0003;sun.shadow.radius=SETTINGS.shadowRadius;scene.add(sun,sun.target);
    const fill=new THREE.DirectionalLight(SETTINGS.fillColor,SETTINGS.fill);fill.position.set(8,7,9);scene.add(fill);
    const seaSky=new THREE.Color(0x699acb), seaKey=new THREE.Color(0x91deff);
    let seaMix=0;
    const details=new THREE.Group();scene.add(details);
    const lamps=[];
    const lampLights=Array.from({length:2},()=>{
      const light=new THREE.PointLight(SETTINGS.lampColor,0,SETTINGS.lampRange,2);
      scene.add(light);
      return light;
    });
    function label(text, x,z,width,depth) {
      const cv=document.createElement('canvas');cv.width=512;cv.height=128;
      const ctx=cv.getContext('2d');ctx.fillStyle='#bdad80';ctx.textAlign='center';ctx.font='bold 54px monospace';ctx.fillText(text,256,80);
      const tx=new THREE.CanvasTexture(cv);tx.colorSpace=THREE.SRGBColorSpace;
      const m=new THREE.Mesh(new THREE.PlaneGeometry(width,depth),new THREE.MeshBasicMaterial({map:tx,transparent:true,opacity:.7,depthWrite:false}));
      m.rotation.x=-Math.PI/2;m.position.set(x,.012,z);details.add(m);
    }
    // A soft warm disc under each lamp (additive, no lighting cost).
    const poolTex=(()=>{const cv=document.createElement('canvas');cv.width=cv.height=128;const c=cv.getContext('2d');
      const g=c.createRadialGradient(64,64,0,64,64,64);g.addColorStop(0,'rgba(255,190,110,1)');g.addColorStop(.55,'rgba(255,160,80,.35)');g.addColorStop(1,'rgba(255,140,60,0)');
      c.fillStyle=g;c.fillRect(0,0,128,128);const t=new THREE.CanvasTexture(cv);t.colorSpace=THREE.SRGBColorSpace;return t;})();
    const poolMaterial=new THREE.MeshBasicMaterial({map:poolTex,transparent:true,opacity:SETTINGS.lampPoolOpacity,blending:THREE.AdditiveBlending,depthWrite:false});
    const rooms=def.puzzle?.rooms || [];
    rooms.forEach((r,i)=>{
      const x=(r.x0+r.x1+1)/2, z=r.y0+.3;
      // Fixtures hug the rear wall, never add invisible movement obstacles.
      block(details,palette.boot,x,2.15,z,1.7,.15,.24);
      const glow=new THREE.MeshBasicMaterial({color:0xffdda2});
      const fixture=block(details,glow,x,2.06,z,1.45,.045,.19);
      fixture.userData.flicker=SETTINGS.flicker.includes(i);
      const pool=new THREE.Mesh(new THREE.CircleGeometry(SETTINGS.lampPool,32),poolMaterial);
      pool.rotation.x=-Math.PI/2;pool.position.set(x,.016,z+1.3);pool.renderOrder=2;details.add(pool);
      lamps.push({position:{x,y:1.9,z:z+.7},intensity:0,userData:{pool},fixture});
      label(String(i+1).padStart(2,'0')+' / CUSTOMS',x,r.y1-1.1,3.4,.85);
      // Recessed threshold paint; it has no collision or objective meaning.
      for(let k=0;k<7;k++) {
        const stripe=block(details,k%2?palette.boot:palette.brass,r.entry[0]+.5,.012,r.entry[1]-.3+k*.24,.16,.018,.16);
        stripe.castShadow=false;
      }
    });

    // Task 120: the Customs Shed's jokes. Wall signs only on the north and west
    // walls (behind Santa from this camera, so never in the see-through window)
    // and floor paint; nothing you can bump into, nothing that blocks sight.
    function sign(lines, x, y, z, w, h, opts={}) {
      const cv=document.createElement('canvas');cv.width=512;cv.height=Math.round(512*h/w);
      const c=cv.getContext('2d'), W=cv.width, H=cv.height;
      c.fillStyle=opts.bg||'#e8e1c9';c.fillRect(0,0,W,H);
      c.strokeStyle=opts.edge||'#2b2a28';c.lineWidth=10;c.strokeRect(5,5,W-10,H-10);
      c.fillStyle=opts.ink||'#22201c';c.textAlign='center';c.textBaseline='middle';
      const size=Math.min(H/(lines.length+.8),W/(Math.max(...lines.map(t=>t.length))*.62));
      lines.forEach((t,i)=>{c.font=`bold ${Math.floor(size*(i===0?1:.82))}px monospace`;
        if(t.includes('█')){const tw=c.measureText(t).width;c.fillText(t.replace(/█+/g,m=>' '.repeat(m.length)),W/2,H*(i+1)/(lines.length+1));
          const pre=t.split('█')[0], mw=c.measureText(pre).width, bw=c.measureText('█'.repeat((t.match(/█+/)||[''])[0].length)).width;
          c.fillRect(W/2-tw/2+mw,H*(i+1)/(lines.length+1)-size*.4,bw,size*.8);}
        else c.fillText(t,W/2,H*(i+1)/(lines.length+1));});
      const tx=new THREE.CanvasTexture(cv);tx.colorSpace=THREE.SRGBColorSpace;tx.anisotropy=4;
      const m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshStandardMaterial({map:tx,roughness:.8,
        emissive:0xffffff,emissiveMap:tx,emissiveIntensity:SETTINGS.signGlow}));
      m.position.set(x,y,z);if(opts.west)m.rotation.y=Math.PI/2;details.add(m);return m;
    }
    function paint(text, x, z, w, d, color='#d8b84a', rot=0) {
      const cv=document.createElement('canvas');cv.width=512;cv.height=Math.round(512*d/w);
      const c=cv.getContext('2d');c.fillStyle=color;c.textAlign='center';c.textBaseline='middle';
      c.font=`bold ${Math.floor(cv.height*.62)}px monospace`;c.fillText(text,256,cv.height/2);
      const tx=new THREE.CanvasTexture(cv);tx.colorSpace=THREE.SRGBColorSpace;
      // Self-lit like reflective road paint, so it reads at night from the overhead camera.
      const m=new THREE.Mesh(new THREE.PlaneGeometry(w,d),new THREE.MeshBasicMaterial({map:tx,transparent:true,opacity:SETTINGS.paintOpacity,depthWrite:false}));
      m.rotation.x=-Math.PI/2;m.rotation.z=rot;m.position.set(x,.014,z);m.renderOrder=1;details.add(m);return m;
    }
    function footprints(x, z) {   // yellow "stand here" feet
      const feet=new THREE.MeshStandardMaterial({color:0xd8b84a,roughness:.9,transparent:true,opacity:.8,depthWrite:false});
      for(const dx of [-.13,.13]){const f=new THREE.Mesh(new THREE.CircleGeometry(.09,10),feet);f.scale.set(1,1.7,1);
        f.rotation.x=-Math.PI/2;f.position.set(x+dx,.015,z);details.add(f);}
      paint('STAND HERE',x,z+.42,1.1,.22);
    }
    // Two short lines each: they have to read from the overhead camera.
    const SIGNS=[
      [['NOTHING TO DECLARE?','GREAT.'],{bg:'#1f3b4a',ink:'#f0e2b6',edge:'#d8b84a'}],
      [['WE CHECK ONCE.','— MANAGEMENT']],
      [['X-RAY: OUT OF ORDER','SINCE FOREVER'],{bg:'#d9d4c4',ink:'#8a1d22'}],
      [['VIP LANE','NO QUESTIONS ASKED'],{bg:'#2a2a2e',ink:'#e2c76a',edge:'#e2c76a'}],
      [['DO NOT FEED THE DOGS','COOKIES'],{bg:'#f2e28a'}],
      [['SMILE!','(CAMERA NOT CONNECTED)']],
      [['EMPLOYEE OF THE MONTH','████████'],{bg:'#e9e4d4'}],
      [['LOST & FOUND:','1 CONSCIENCE']],
      [["TONIGHT'S MANIFEST:",'████ ███████']],
      [['DECLARE YOUR GOODS','OR DON\'T. WHATEVER.']],
      [['DAYS SINCE SOMEONE','ASKED A QUESTION: 9999'],{bg:'#e9e4d4',ink:'#1d4a2c'}],
      [['STAFF ONLY','(AND FRIENDS OF THE BARON)']],
    ];
    // Big floor stencils: the camera looks down, so these read best of all.
    const STENCILS=['NOTHING TO DECLARE', 'VIP · NO INSPECTION', 'KEEP MOVING · NOTHING TO SEE', 'CHECKED ONCE',
      'ALL BAGS WELCOME', 'NO QUESTIONS ZONE'];
    rooms.forEach((r,i)=>{
      const north=r.y0+.012, west=r.x0+.012, cx=(r.x0+r.x1+1)/2, cz=(r.y0+r.y1+1)/2;
      const [a,b]=[SIGNS[(i*2)%SIGNS.length],SIGNS[(i*2+1)%SIGNS.length]];
      sign(a[0],cx-2.3,1.55,north,3.0,1.15,a[1]);                     // north wall, left of the lamp
      sign(b[0],west,1.5,cz-.6,2.3,.95,{...(b[1]||{}),west:true});   // west wall
      footprints(r.entry[0]+1.6,r.entry[1]+.5);
      paint(STENCILS[i%STENCILS.length],cx+.4,cz-.9,Math.min(6,r.x1-r.x0-1),.55,'#d8b84a');   // clear of the room number
    });

    // Ambient life: a few additive sparkle motes drifting round each lamp (one Points object, no lights).
    let motes=null, moteState=[];
    try {
      const M=SETTINGS.motes;
      if(M.count>0&&lamps.length) {
        for(const lamp of lamps)for(let i=0;i<M.count;i++)moteState.push({lamp,a:Math.random()*Math.PI*2,r:M.radius*(.4+.6*Math.random()),h:Math.random()*.6,w:.6+Math.random()*.8,ph:Math.random()*7});
        const pos=new Float32Array(moteState.length*3);
        const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.BufferAttribute(pos,3));
        motes=new THREE.Points(geo,new THREE.PointsMaterial({color:M.color,size:M.size,transparent:true,opacity:M.opacity,
          blending:THREE.AdditiveBlending,depthWrite:false,sizeAttenuation:true}));
        motes.frustumCulled=false;motes.renderOrder=4;scene.add(motes);
      }
    } catch(e) { console.warn('visuals: motes skipped', e); }
    function updateMotes(t) {
      if(!motes)return;
      const M=SETTINGS.motes, a=motes.geometry.attributes.position.array;
      moteState.forEach((m,i)=>{
        const lit=m.lamp.intensity>SETTINGS.lamp*.5;
        const ang=m.a+t*M.speed*m.w, k=i*3;
        a[k]=m.lamp.position.x+Math.cos(ang)*m.r+Math.sin(t*1.7+m.ph)*.08;
        a[k+1]=lit?m.lamp.position.y-.9+m.h+Math.sin(t*2.3+m.ph)*.12:-20;
        a[k+2]=m.lamp.position.z-.3+Math.sin(ang)*m.r*.7;
      });
      motes.geometry.attributes.position.needsUpdate=true;
      motes.material.opacity=M.opacity*(.7+.3*Math.sin(t*5.3));
    }
    const postPool=new THREE.MeshBasicMaterial({map:poolTex,color:0xbfd4ff,transparent:true,opacity:SETTINGS.lampPoolOpacity*.9,
      blending:THREE.AdditiveBlending,depthWrite:false});
    // Each post draws its own ground beam. Two shared spotlights follow the
    // nearest active posts, keeping the light count fixed for WebGL shaders.
    const beamLights=Array.from({length:2},()=>{
      const spot=new THREE.SpotLight(SETTINGS.postColor,0,20,SETTINGS.beamCone,.45,1.4);
      scene.add(spot,spot.target);
      return spot;
    });
    const beams=(def.floodlights||[]).map(f=>{
      const x=f.x+.5, z=f.y+.5;
      const geo=new THREE.BufferGeometry(), N=10;
      geo.setAttribute('position',new THREE.BufferAttribute(new Float32Array(N*9),3));
      const cone=new THREE.Mesh(geo,new THREE.MeshBasicMaterial({color:0xfff6dc,transparent:true,opacity:SETTINGS.beamOpacity,
        blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide}));
      cone.renderOrder=3;cone.frustumCulled=false;scene.add(cone);
      const pool=new THREE.Mesh(new THREE.CircleGeometry(1.1,24),postPool);pool.rotation.x=-Math.PI/2;
      pool.position.set(x,.017,z);pool.renderOrder=2;details.add(pool);
      const bulb=new THREE.Mesh(new THREE.IcosahedronGeometry(.2,1),new THREE.MeshBasicMaterial({color:0xf4f8ff}));
      bulb.position.set(x,2.36,z);details.add(bulb);
      return {x,z,range:f.range,cone,N,pool,bulb};
    });
    function updateBeams(play,mode,player) {
      const floods=play?.floods||[], off=play?.lightsOff||0, half=play?.FLOOD_HALF||.19;
      // the last few seconds of a blackout: buzzing back on
      const flick=off>0 && off<(play?.FLICKER_WARN||3) && Math.sin(lampTime*31)+Math.sin(lampTime*13.7)>.4;
      const on=mode==='sneak' && (off<=0 || flick);
      const active=[];
      beams.forEach((b,i)=>{
        const f=floods[i], distance=Math.hypot(b.x-player.x,b.z-player.y);
        const enabled=on&&!!f;
        b.pool.visible=enabled;b.bulb.material.color.set(enabled?0xf4f8ff:0x30343a);
        b.cone.visible=enabled&&distance<=28;
        if(enabled&&distance<22)active.push({b,f,distance});
        if(!b.cone.visible)return;
        const caught=f.catching&&f.hold>0, lit=player.lit&&f.catching;
        b.cone.material.color.set(lit?0xffc04a:caught?0xffe08a:0xfff6dc);
        b.cone.material.opacity=SETTINGS.beamOpacity*(caught||lit?1.8:1);
        const a=b.cone.geometry.attributes.position.array, start=f.angle-half;
        let reach=world.sightDistance(b.x,b.z,start,b.range);
        let px=b.x+Math.cos(start)*reach, pz=b.z+Math.sin(start)*reach, k=0;
        for(let j=1;j<=b.N;j++){
          const ang=start+2*half*j/b.N;
          reach=world.sightDistance(b.x,b.z,ang,b.range);
          const x=b.x+Math.cos(ang)*reach, z=b.z+Math.sin(ang)*reach;
          a[k++]=b.x;a[k++]=.03;a[k++]=b.z;
          a[k++]=px;a[k++]=.03;a[k++]=pz;
          a[k++]=x;a[k++]=.03;a[k++]=z;
          px=x;pz=z;
        }
        b.cone.geometry.attributes.position.needsUpdate=true;
      });
      active.sort((a,b)=>a.distance-b.distance);
      beamLights.forEach((spot,i)=>{
        const entry=active[i];
        spot.intensity=entry?SETTINGS.beamLight:0;
        if(!entry)return;
        const {b,f}=entry;
        spot.position.set(b.x,2.4,b.z);
        spot.distance=b.range+3;
        spot.target.position.set(b.x+Math.cos(f.angle)*b.range*.6,0,b.z+Math.sin(f.angle)*b.range*.6);
      });
    }

    // Rain, outdoors only (DESIGN.md: night, rain). A zone counts as roofed when
    // its ambient sounds (levels.js, task 83) have no plain 'rain'.
    const roofs=(def.ambient||[]).filter(z=>!z.sounds.includes('rain')).map(z=>z.zone);
    const roofed=(x,y)=>roofs.some(([x0,y0,x1,y1])=>x>=x0&&y>=y0&&x<x1+1&&y<y1+1);
    // Task 162: a streak high over the water showed over the yacht's cabins from the angled
    // overhead camera, so it's also hidden where it appears on the floor (camera.js offset).
    const camS=(window.PortCamera&&PortCamera.SETTINGS)||{angleDeg:42,followDistance:11.3,height:12.5}, camAz=camS.angleDeg*Math.PI/180;
    const slideX=-Math.sin(camAz)*camS.followDistance/camS.height, slideZ=-Math.cos(camAz)*camS.followDistance/camS.height;
    const roofedSeen=(x,z,y)=>roofed(x,z)||roofed(x+slideX*y,z+slideZ*y)||roofed(x+slideX*(y+SETTINGS.rainLength),z+slideZ*(y+SETTINGS.rainLength));
    const drops=new Float32Array(SETTINGS.rain*6), dropState=[];
    for(let i=0;i<SETTINGS.rain;i++)dropState.push({x:Math.random()*SETTINGS.rainArea,z:Math.random()*SETTINGS.rainArea,y:Math.random()*9});
    const rainGeo=new THREE.BufferGeometry();rainGeo.setAttribute('position',new THREE.BufferAttribute(drops,3));
    const rain=new THREE.LineSegments(rainGeo,new THREE.LineBasicMaterial({color:0xa8c6e8,transparent:true,opacity:SETTINGS.rainOpacity,depthWrite:false}));
    rain.frustumCulled=false;rain.renderOrder=5;scene.add(rain);
    function updateRain(dt,player,mode) {
      // Task 176: a share of it falls in first person too (the yacht's dusk); it was overhead only.
      const fp=mode==='finale', share=fp?SETTINGS.dusk.rainFirstPerson:1, count=Math.floor(dropState.length*share);
      rain.visible=mode==='sneak'||(fp&&count>0);
      if(!rain.visible)return;
      rainGeo.setDrawRange(0,count*2);
      const A=SETTINGS.rainArea, ox=player.x-A/2, oz=player.y-A/2, L=SETTINGS.rainLength;
      for(let i=0;i<count;i++){
        const d=dropState[i];d.y-=SETTINGS.rainSpeed*dt;d.x+=SETTINGS.rainWind*dt;
        if(d.y<0){d.y+=9;d.x=Math.random()*A;d.z=Math.random()*A;}
        if(d.x>A)d.x-=A;
        const wx=ox+d.x, wz=oz+d.z;   // a box of rain that travels with Santa
        const inside=(fp?roofed(wx,wz):roofedSeen(wx,wz,d.y))||wx<0||wz<0;   // the overhead camera's slant doesn't apply at eye height
        const k=i*6, y=inside?-20:d.y;
        drops[k]=wx;drops[k+1]=y;drops[k+2]=wz;drops[k+3]=wx-SETTINGS.rainWind*.04;drops[k+4]=y+L;drops[k+5]=wz;
      }
      rainGeo.attributes.position.needsUpdate=true;
    }

    // Only scenery receives the discard shader. Depth and collision geometry stay intact.
    const windowUniforms = {
      seeEnabled: {value: 0}, seeCenter: {value: new THREE.Vector2()},
      seeDepth: {value: 0}, seeRadius: {value: 1}, seeSoftness: {value: 1},
      seeCut: {value: SETTINGS.windowCut}, seeScale: {value: SETTINGS.ditherScale},
      seeMode: {value: 1}, seeCutH: {value: SETTINGS.cutHeight}, seeCutTop: {value: SETTINGS.cutTop}, seeRimW: {value: SETTINGS.cutRim},
      seeCapTint: {value: new THREE.Color(SETTINGS.cutCapTint)}, seeCapMix: {value: SETTINGS.cutCapMix}, seeCapLight: {value: SETTINGS.cutCapLight},
    };
    const patched = new Set(), capped = new Set(), capColor = new THREE.Color(SETTINGS.cutCap);
    function windowMaterial(mat) {
      if(patched.has(mat))return;
      patched.add(mat);
      // Scenery drawn after a character clears its visible-pixel stencil mark.
      mat.stencilWrite=true;mat.stencilRef=0;mat.stencilFunc=THREE.AlwaysStencilFunc;
      mat.stencilZPass=THREE.ReplaceStencilOp;
      if(mat.userData.solid)return;   // doors: never see-through, so you can find them
      // Cutaway: a cut box shows its inside faces; those are painted as the flat lit cap. Only
      // single-sided materials get that (they turn double-sided while the cutaway is on);
      // already double-sided ones (decals, glows) just clip.
      const capOk={value:mat.side===THREE.FrontSide?1:0};
      if(capOk.value)capped.add(mat);
      const capBase={value:mat.map||mat.userData.wallCap?capColor:(mat.color||capColor)};   // textured walls are white under their map
      mat.onBeforeCompile = shader => {
        const vs=shader.vertexShader, fs=shader.fragmentShader;
        if(!vs.includes('#include <project_vertex>')||!fs.includes('#include <clipping_planes_fragment>')||!fs.includes('#include <tonemapping_fragment>')||!/uniform vec3 diffuse;/.test(fs))return;
        Object.assign(shader.uniforms, windowUniforms, {seeCapOk: capOk, seeCapBase: capBase});
        shader.vertexShader = 'varying vec3 vSeeWorld;\n' + vs.replace('#include <project_vertex>', `#include <project_vertex>
          {
            vec4 seeP = vec4(transformed, 1.0);
            #ifdef USE_BATCHING
            seeP = batchingMatrix * seeP;
            #endif
            #ifdef USE_INSTANCING
            seeP = instanceMatrix * seeP;
            #endif
            vSeeWorld = (modelMatrix * seeP).xyz;
          }`);
        shader.fragmentShader = `
          uniform float seeEnabled, seeDepth, seeRadius, seeSoftness, seeCut, seeScale;
          uniform float seeMode, seeCutH, seeCutTop, seeRimW, seeCapMix, seeCapLight, seeCapOk;
          uniform vec3 seeCapTint, seeCapBase;
          uniform vec2 seeCenter;
          varying vec3 vSeeWorld;
          float seeCap, seeRim;
          // Ordered 4x4 Bayer screen-door pattern: deterministic, no sorting or shimmer noise.
          float bayer2(vec2 p) { return 2.0*p.x + 3.0*p.y - 4.0*p.x*p.y; }
          float threshold(vec2 p) {
            p = mod(floor(p / max(seeScale, 1.0)), 4.0);
            return (4.0*bayer2(mod(p,2.0)) + bayer2(floor(p/2.0)) + 0.5)/16.0;
          }
        ` + shader.fragmentShader;
        shader.fragmentShader = shader.fragmentShader.replace('#include <clipping_planes_fragment>', `
          #include <clipping_planes_fragment>
          seeCap = 0.0; seeRim = 0.0;
          float seeFade = seeEnabled > 0.5 ? 1.0 - smoothstep(max(0.0, seeRadius-seeSoftness), seeRadius,
            distance(gl_FragCoord.xy, seeCenter)) : 0.0;
          if (seeMode < 0.5) {
            // dither (task 114): screen-door the scenery in front of Santa
            if (seeFade > 0.0 && gl_FragCoord.z < seeDepth && threshold(gl_FragCoord.xy) < seeFade * seeCut) discard;
          } else {
            // cutaway (task 162): everything above the cut goes; the cut ramps up through the soft edge
            float seeY = mix(seeCutTop, seeCutH, seeFade);
            if (seeFade > 0.0 && vSeeWorld.y > seeY) discard;
            if (!gl_FrontFacing) { if (seeFade <= 0.0 || seeCapOk < 0.5) discard; seeCap = 1.0; }
            else if (seeFade > 0.0 && vSeeWorld.y > seeY - seeRimW) seeRim = 1.0;
          }
        `).replace('#include <tonemapping_fragment>', `
          if (seeCap > 0.5) gl_FragColor.rgb = mix(seeCapBase, seeCapTint, seeCapMix) * seeCapLight;
          else if (seeRim > 0.5) gl_FragColor.rgb = mix(gl_FragColor.rgb, mix(seeCapBase, seeCapTint, .5) * seeCapLight * 1.2, .8);
          #include <tonemapping_fragment>
        `);
      };
      mat.customProgramCacheKey = () => 'santa-window-v2';
      mat.needsUpdate = true;
    }
    // Cutaway needs the inside faces (they make the cap); dither and off keep scenery single-sided.
    let sidesFor=null;
    function applyWindowMode() {
      const mode=SETTINGS.windowMode==='cutaway'?'cutaway':'front';
      if(sidesFor===mode)return;
      sidesFor=mode;
      for(const m of capped){m.side=mode==='cutaway'?THREE.DoubleSide:THREE.FrontSide;m.needsUpdate=true;}
    }
    function addOccluders(root) {
      root.traverse(o => {
        if(o.isMesh) for(const m of Array.isArray(o.material)?o.material:[o.material]) windowMaterial(m);
      });
    }
    for(const b of world.renderBlocks) addOccluders(b.mesh);
    // Fixture materials are shared with characters; clone before applying scenery-only effects.
    const detailMaterials=new Map();
    details.traverse(o=>{
      if(!o.isMesh)return;
      if(!detailMaterials.has(o.material))detailMaterials.set(o.material,o.material.clone());
      o.material=detailMaterials.get(o.material);
    });
    addOccluders(details);

    const silhouetteLayer=7;
    const silhouette = new THREE.ShaderMaterial({
      uniforms: {color:{value:new THREE.Color()}, rim:{value:new THREE.Color()}, opacity:{value:.6}},
      vertexShader: `varying vec3 edgeNormal;
        void main() {
          edgeNormal = normalize(normalMatrix * normal);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0);
        }`,
      fragmentShader: `uniform vec3 color, rim; uniform float opacity; varying vec3 edgeNormal;
        void main() {
          float edge = smoothstep(0.45,0.9,1.0-abs(normalize(edgeNormal).z));
          gl_FragColor = vec4(mix(color,rim,edge),opacity);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
      transparent:true, depthFunc:THREE.GreaterDepth, depthWrite:false,
      // Each covered pixel blends once, even where articulated body parts overlap.
      stencilWrite:true, stencilRef:0, stencilFunc:THREE.EqualStencilFunc,
      stencilZPass:THREE.IncrementStencilOp,
    });
    const projected=new THREE.Vector3(), size=new THREE.Vector2();
    let silhouetteCount=0, boxChildCount=-1;
    const protectedMaterials=new Set(), protectedRoots=new WeakSet();
    function protectVisible(root) {
      if(protectedRoots.has(root))return;
      protectedRoots.add(root);
      root.traverse(o=>{
        if(!o.isMesh||o.name==='blob')return;
        for(const m of Array.isArray(o.material)?o.material:[o.material]) {
          if(protectedMaterials.has(m))continue;
          protectedMaterials.add(m);
          // Visible character pixels must not get x-rayed by their own rear limbs.
          m.stencilWrite=true;m.stencilRef=1;m.stencilFunc=THREE.AlwaysStencilFunc;
          m.stencilZPass=THREE.ReplaceStencilOp;
        }
      });
    }
    function mark(root, enabled) {
      if(root.userData._silMarked===enabled)return;
      root.userData._silMarked=enabled;
      root.traverse(o=>{if(o.isMesh&&o.name!=='blob'&&!o.userData.trim&&o.name!=='santa-gift-box-sprite'&&o.name!=='santa-gift-box-sprite-sil') enabled?o.layers.enable(silhouetteLayer):o.layers.disable(silhouetteLayer);});
    }
    // Task 175: the Rudolph Protocol. null = lit (everything as before, untouched); else {amount 0..1,
    // radius tiles of glow, nose, inZone(x, z)}.
    let dark=null, darkBase=null, glowAt=-1;
    const DARK_NAVY=new THREE.Color(SETTINGS.blackout.fogColor), glowSet=new Set();
    function setBlackout(state){dark=state&&state.amount>0?state:null;}
    function darkLights(camera,santa) {
      if(!dark&&!darkBase)return;
      // Task 176 merge: the lit values are dusk()'s (the night's at k 0), so the dark eases from and back to the
      // yacht's dusk rather than the night's settings, and dusk() keeps them current while it's dark.
      darkBase=litNow;
      if(!dark) {   // all the way back: exactly the values it had
        hemi.intensity=litNow.ambient;sun.intensity=litNow.moon;fill.intensity=litNow.fill;
        Object.assign(scene.fog,{near:litNow.near,far:litNow.far});scene.fog.color.copy(litNow.fog);scene.background.copy(litNow.bg);
        darkBase=null;return;
      }
      const a=dark.amount, D=SETTINGS.blackout, d=camera.position.distanceTo(santa.position);
      // a sliver of the moon and the fill stays, so a wall still has a lit face and a shaded one
      hemi.intensity=litNow.ambient*mix(1,D.ambient,a);sun.intensity=litNow.moon*mix(1,D.moon,a);fill.intensity=litNow.fill*mix(1,D.fill,a);
      scene.fog.near=mix(litNow.near,Math.max(.1,d+D.fogNear),a);scene.fog.far=mix(litNow.far,d+D.fogFar,a);   // closes in round Santa
      DARK_NAVY.set(D.fogColor);scene.fog.color.copy(litNow.fog).lerp(DARK_NAVY,a);scene.background.copy(litNow.bg).lerp(DARK_NAVY,a);   // deep navy, not black: shapes keep an edge against it
    }
    // The glow layer: on while it's dark, everything back on layer 0 the moment it's lit.
    function syncGlow(on) {
      const G=1<<SETTINGS.blackout.layer;
      if(on&&(glowAt<0||lampTime-glowAt>SETTINGS.blackout.rescan)) {
        glowAt=lampTime;
        scene.traverse(o=>{if((o.isMesh||o.isPoints||o.isLine)&&(o.renderOrder===3||o.userData.glow)&&!glowSet.has(o)){glowSet.add(o);o.layers.mask=(o.layers.mask&~1)|G;}});
      }
      if(!on&&glowSet.size){for(const o of glowSet)o.layers.mask=(o.layers.mask&~G)|1;glowSet.clear();glowAt=-1;}
    }
    // veilColor is the colour on SCREEN. The grade that follows this pass (post.js's, or the canvas's CSS filter with the
    // pass off) turns contrast about mid grey, which takes everything under about 9/255 to black: written as it is, the
    // navy and the little of the scene kept under it both arrive as black. So the veil is written as the colour that
    // grades TO veilColor (the grade is a straight line below its clip, so the one colour is right at any alpha).
    function ungraded(color,hex) {
      const G=window.PortGfx&&PortGfx.post&&window.PortPost?PortPost.SETTINGS:null;
      const k=G?G.contrast:1.07, s=G?G.saturation:1.18, b=G?G.brightness:1.02;   // (SETTINGS.post.filter's own numbers)
      color.setHex(hex,THREE.LinearSRGBColorSpace);   // display values, as typed: no conversion
      const l=.2126*color.r+.7152*color.g+.0722*color.b, un=v=>Math.max(0,((l+(v-l)/s-.5)/k+.5)/b);
      return color.setRGB(un(color.r),un(color.g),un(color.b),THREE.LinearSRGBColorSpace);
    }
    const darkScene=new THREE.Scene(), darkCam=new THREE.OrthographicCamera(-1,1,1,-1,0,1);
    const darkMat=new THREE.ShaderMaterial({
      // veil: the frame is already display-encoded when this is drawn, so the colour is written as it is (no tone map)
      uniforms:{center:{value:new THREE.Vector2()},radius:{value:1},soft:{value:1},amount:{value:0},inner:{value:0},maxDark:{value:1},veil:{value:new THREE.Color(0)}},
      vertexShader:'void main(){gl_Position=vec4(position.xy,0.0,1.0);}',
      fragmentShader:`uniform vec2 center; uniform float radius, soft, amount, inner, maxDark; uniform vec3 veil;
        void main(){
          float d=distance(gl_FragCoord.xy,center);
          float out_=smoothstep(max(0.0,radius-soft),radius,d), k=clamp(d/max(radius,1.0),0.0,1.0);
          gl_FragColor=vec4(veil,amount*maxDark*clamp(out_+inner*k*k*(1.0-out_),0.0,1.0));
        }`,
      transparent:true,depthTest:false,depthWrite:false,
    });
    const darkQuad=new THREE.Mesh(new THREE.PlaneGeometry(2,2),darkMat);darkQuad.frustumCulled=false;darkScene.add(darkQuad);
    function darkPass(camera,pixelsPerTile) {
      darkMat.uniforms.center.value.copy(windowUniforms.seeCenter.value);
      darkMat.uniforms.radius.value=Math.max(1,dark.radius*pixelsPerTile);
      darkMat.uniforms.soft.value=Math.max(1,Math.min(dark.radius,SETTINGS.windowSoftness)*pixelsPerTile);
      darkMat.uniforms.amount.value=dark.amount;darkMat.uniforms.inner.value=SETTINGS.blackout.inner;
      darkMat.uniforms.maxDark.value=clamp(SETTINGS.blackout.maxDark??1,0,1);
      ungraded(darkMat.uniforms.veil.value,SETTINGS.blackout.veilColor??0);
      const mask=camera.layers.mask, clear=renderer.autoClear, background=scene.background, fog=scene.fog, shadows=renderer.shadowMap.autoUpdate;
      try {
        renderer.autoClear=false;renderer.shadowMap.autoUpdate=false;
        renderer.render(darkScene,darkCam);
        scene.background=null;scene.fog=null;   // the glow ignores the fog
        camera.layers.set(SETTINGS.blackout.layer);
        renderer.render(scene,camera);
      } finally {
        camera.layers.mask=mask;renderer.autoClear=clear;scene.background=background;scene.fog=fog;renderer.shadowMap.autoUpdate=shadows;
      }
    }
    // Launch polish: the GPU warmed one piece at a time (SETTINGS.warm). three.js builds a material's shader the first
    // time it is drawn, so the whole world's were built inside the first frame, and its textures sent up with them.
    // Here the same work is handed over a little each frame, from inside render() (so with the frame's own target
    // bound: a program built here is the very one the draw then asks for):
    //   1. scan: one object for each (material, kind of mesh) in the scene, hidden ones too, and their textures;
    //   2. renderer.compile() on a few of them per frame. Where the browser compiles in the background
    //      (KHR_parallel_shader_compile) that only starts the work; elsewhere it is one program's worth of stall;
    //   3. once the driver has finished them all, each program is looked over (its link status, uniforms and
    //      attributes) ahead of its first draw, and the shadow pass's programs are asked for the same way;
    //   4. textures whose pictures have arrived are sent up, a few per frame.
    // Under the title or the content card (frontend.js: body.fe-cards) the world's own first draw waits for that, hold
    // seconds at most, and the storm fades in behind the card; the page never stops. With no card up (#skip, #nodrop,
    // the self-test) nothing waits: the first frame draws as it always did and the rest is topped up behind it.
    // Presentation only: no game state is read or written, and any error switches the whole thing off.
    // Only where the browser compiles shaders in the background and can say when one is done (KHR_parallel_shader_compile:
    // Chrome, Edge, Safari). Without it (Firefox) nothing here would be staged at all: the first question asked of the
    // GPU waits for every program handed over so far, and held frames then cost more than the one stall they replace
    // (measured: 6.3 s against 2.1 s in headless Firefox). There the first frame draws as it always did.
    const warmAble=()=>{try{return !!renderer.extensions.has('KHR_parallel_shader_compile');}catch(e){return false;}};
    const warm={live:!!(SETTINGS.warm&&SETTINGS.warm.enabled!==false)&&warmAble(),t0:-1,scanAt:-1,queue:[],textures:[],seen:new WeakMap(),seenTex:new WeakSet(),
      looked:new WeakSet(),geoSig:new WeakMap(),objects:new WeakMap(),outlined:new WeakSet(),rich:new WeakSet(),cast:new Set(),shadows:[],roots:[],veil:false,last:false,held:false,fadeTimer:0,was:null,
      stats:{scans:0,compiled:0,shadows:0,looked:0,textures:0,frames:0,heldFrames:0,heldMs:0,releasedAt:0,ms:0,worstMs:0,programs:0,programsAtRelease:0,pending:0,done:false,reason:''}};
    const WARM_MAPS=['map','alphaMap','aoMap','bumpMap','normalMap','emissiveMap','roughnessMap','metalnessMap','lightMap','specularMap','gradientMap','displacementMap','matcap'];
    const warmNow=()=>performance.now(), warmClear=new THREE.Color();
    // The shadow pass draws each caster with three.js's own depth material, set up from the caster's (its side, map,
    // alpha test), with no fog and into a plain target. A stand-in set up the same way and compiled the same way asks
    // for the same program, which the shadow pass then finds built. (WebGLShadowMap.getDepthMaterial, r160; the first
    // argument of compile() below is only ever walked for lights and for the objects to compile.)
    const warmDepth=new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking}), warmBare=new THREE.Scene();
    const warmSide={[THREE.FrontSide]:THREE.BackSide,[THREE.BackSide]:THREE.FrontSide,[THREE.DoubleSide]:THREE.DoubleSide};
    let warmTarget=null;
    function warmShadows(camera,budget,spent) {
      if(!warm.shadows.length)return;
      const target=renderer.getRenderTarget(), vsm=renderer.shadowMap.type===THREE.VSMShadowMap;
      warmTarget=warmTarget||new THREE.WebGLRenderTarget(1,1);
      try {
        renderer.setRenderTarget(warmTarget);
        while(warm.shadows.length&&spent()<budget) {
          const {o,m}=warm.shadows.pop(), d=o.customDepthMaterial||warmDepth, own=o.material;
          d.visible=m.visible;d.wireframe=m.wireframe;
          d.side=m.shadowSide!==null?m.shadowSide:vsm?m.side:warmSide[m.side];
          d.alphaMap=m.alphaMap;d.alphaTest=m.alphaTest;d.map=m.map;
          d.displacementMap=m.displacementMap;d.displacementScale=m.displacementScale;d.displacementBias=m.displacementBias;
          o.material=d;
          try{renderer.compile({traverseVisible:f=>scene.traverseVisible(f),traverse:f=>f(o)},camera,warmBare);}finally{o.material=own;}
          warm.stats.shadows++;
        }
      } finally { renderer.setRenderTarget(target); }
    }
    const warmCard=()=>document.body.classList.contains('fe-cards');
    // Without parallel compilation, warm only the textured instanced shadow needed
    // at the shed. Its first draw otherwise waits until the Drop camera hands over.
    let firstDraw=true;
    function warmLanding(camera) {
      for(const o of world.root.children) {
        if(!o.isInstancedMesh||!o.castShadow)continue;
        const m=Array.isArray(o.material)?o.material[0]:o.material;
        if(!m?.map||m.alphaTest||o.customDepthMaterial)continue;
        warm.shadows.push({o,m});
        warmShadows(camera,Infinity,()=>0);
        break;
      }
    }
    // What three.js keys a program on besides the material: the kind of object and what its geometry carries.
    function warmShape(o) {
      const geo=o.geometry;let sig='';
      if(geo&&geo.attributes) {
        sig=warm.geoSig.get(geo);
        if(sig===undefined){
          sig=Object.keys(geo.attributes).sort().join(',')+(geo.attributes.color?geo.attributes.color.itemSize:'')+'/'+Object.keys(geo.morphAttributes||{}).sort().join(',');
          warm.geoSig.set(geo,sig);
        }
      }
      return (o.isSkinnedMesh?'s':'')+(o.isInstancedMesh?(o.instanceColor?'ic':'i'):'')+(o.isBatchedMesh?'b':'')+(o.isPoints?'p':'')+(o.isLine?'l':'')+(o.isSprite?'q':'')+':'+sig;
    }
    function warmTexture(t) {
      if(!t||!t.isTexture||t.isRenderTargetTexture||t.isVideoTexture||t.isDepthTexture||warm.seenTex.has(t))return;
      warm.seenTex.add(t);warm.textures.push(t);
    }
    // A material's textures: its maps, its own uniforms, and the uniforms a patched material keeps in userData
    // (sprites3d.js: userData.u, handed to the shader in onBeforeCompile), two levels down at most.
    const warmPlain=v=>v&&typeof v==='object'&&(v.constructor===Object||v.isTexture);
    function warmTextures(m) {
      for(const k of WARM_MAPS)warmTexture(m[k]);
      const bag=(o,deep)=>{for(const v of Object.values(o)){if(!warmPlain(v))continue;if(v.isTexture)warmTexture(v);else if(warmPlain(v.value)&&v.value.isTexture)warmTexture(v.value);else if(deep)bag(v,false);}};
      if(m.uniforms)bag(m.uniforms,false);
      if(m.userData)bag(m.userData,true);
      // one that keeps uniforms of its own is asked again at each scan: its sheets arrive, and change, after it is made
      if(m.uniforms||(m.userData&&Object.values(m.userData).some(v=>v&&v.constructor===Object)))warm.rich.add(m);
    }
    // seen: for each material, the kinds of mesh it has been queued for
    function warmSee(o,over) {   // over: drawn with this material instead of its own (the silhouette pass)
      if(!(o.isMesh||o.isPoints||o.isLine||o.isSprite))return;
      const mats=over||o.material;
      if(!mats)return;
      const shape=warmShape(o);let fresh=false;
      for(const m of Array.isArray(mats)?mats:[mats]) {
        if(!m||!m.isMaterial)continue;
        let known=warm.seen.get(m);
        if(!known)warm.seen.set(m,known=new Set());
        if(known.has(shape))continue;   // (not by the material's version: some here are marked for update every frame)
        known.add(shape);fresh=true;
        warmTextures(m);
        if(!over&&o.castShadow&&renderer.shadowMap.enabled) {   // and the program its shadow is drawn with
          const c=o.customDepthMaterial, cast=shape+'|'+m.side+m.shadowSide+(m.map?'m'+m.map.channel:'')+(m.alphaMap?'a'+m.alphaMap.channel:'')+(m.alphaTest>0?'t':'')+(m.displacementMap?'d':'')+(m.wireframe?'w':'')+(c?'c'+c.id:'');
          if(!warm.cast.has(cast)){warm.cast.add(cast);warm.shadows.push({o,m});}
        }
      }
      if(fresh)warm.queue.push(over?{o,over}:{o});
    }
    function warmScan(now) {
      warm.scanAt=now;warm.stats.scans++;
      // an object looked at before is passed over unless its material has been changed for another (its sheet is
      // asked after all the same: a sprite changes its picture without changing its material)
      scene.traverse(o=>{
        const m=o.material;
        if(!m)return;
        if(warm.objects.get(o)===m){if(warm.rich.has(m))warmTextures(m);else if(m.map)warmTexture(m.map);return;}
        warm.objects.set(o,m);warmSee(o,null);
      });
      // the silhouette pass draws these with one material of its own, a program for each kind of mesh among them
      for(const root of warm.roots)if(root)root.traverse(o=>{if(o.isMesh&&o.name!=='blob'&&!warm.outlined.has(o)){warm.outlined.add(o);warmSee(o,silhouette);}});
    }
    // One frame's share. Returns what is still owed before the world can be drawn without a stall: objects queued,
    // programs the driver hasn't finished (or that haven't been looked over), and textures in hand but not yet sent.
    function warmStep(camera,budget) {
      const t=warmNow(), S=warm.stats, spent=()=>warmNow()-t;
      if(!warm.veil){warm.veil=true;S.compiled+=renderer.compile(darkScene,darkCam).size;}   // the blackout's veil, a program of its own
      while(warm.queue.length&&spent()<budget) {
        const q=warm.queue.pop(), o=q.o;
        if(q.over){const own=o.material;o.material=q.over;try{renderer.compile(o,camera,scene);}finally{o.material=own;}}
        else renderer.compile(o,camera,scene);
        S.compiled++;
      }
      warmShadows(camera,budget,spent);
      // Programs the driver has finished get their first look here (link status, uniforms, attributes), not inside
      // their first draw. Only once it has finished ALL of them: a look is a question the page waits on, and the answer
      // comes after everything already asked of the GPU process, so one asked mid-way waits for the lot.
      const programs=renderer.info.programs||[];let pending=0, waiting=0, unfinished=0;
      for(const p of programs)if(!warm.looked.has(p)&&typeof p.isReady==='function'&&!p.isReady())unfinished++;
      const idle=!unfinished&&!warm.queue.length&&!warm.shadows.length;
      for(const p of programs) {
        if(warm.looked.has(p))continue;
        if(!idle||spent()>=budget){pending++;continue;}
        warm.looked.add(p);S.looked++;
        if(typeof p.getUniforms==='function')p.getUniforms();
        if(typeof p.getAttributes==='function')p.getAttributes();
      }
      for(let i=warm.textures.length-1;i>=0;i--) {
        const tex=warm.textures[i], img=tex.image;
        if(!img||img.complete===false||!(img.width||img.videoWidth)||tex.version===0)continue;   // its picture hasn't arrived: asked again next frame
        if(spent()>=budget){waiting++;continue;}
        warm.textures.splice(i,1);
        renderer.initTexture(tex);S.textures++;
      }
      S.programs=programs.length;S.pending=pending;
      const ms=spent();S.ms+=ms;S.worstMs=Math.max(S.worstMs,ms);S.frames++;
      return pending+waiting+warm.queue.length+warm.shadows.length;
    }
    function warmRelease(reason) {
      if(!warm.held)return;
      warm.held=false;
      const S=warm.stats, c=renderer.domElement, W=SETTINGS.warm;
      S.reason=reason;S.releasedAt=warmNow();S.heldMs=S.releasedAt-warm.t0;S.programsAtRelease=(renderer.info.programs||[]).length;
      if(c&&c.style) {   // the storm fades in behind the card
        c.style.transition=(warm.was.transition?warm.was.transition+', ':'')+'opacity '+(W.fade||0)+'s ease-out';c.style.opacity=warm.was.opacity;
        warm.fadeTimer=setTimeout(()=>{c.style.transition=warm.was.transition;warm.fadeTimer=0;},((W.fade||0)+.1)*1000);
      }
    }
    // Once per render(), before the world is drawn. True: this frame's draw is held (the card is up and the GPU isn't ready).
    function warmFrame(camera,santa,box,actors) {
      if(!warm.live)return false;
      const W=SETTINGS.warm;
      try {
        const now=warmNow();
        if(warm.t0<0) {
          warm.t0=now;
          const c=renderer.domElement;
          if(W.hold>0&&warmCard()&&c&&c.style){warm.held=true;warm.was={opacity:c.style.opacity,transition:c.style.transition};c.style.opacity='0';}
        }
        const age=(now-warm.t0)/1000;
        warm.roots=[santa,box,...actors.map(a=>a.group)];
        if(warm.scanAt<0||(now-warm.scanAt)/1000>=W.rescan)warmScan(now);
        const left=warmStep(camera,warm.held?W.holdBudget:W.budget);
        if(warm.held) {
          // (one last look round first, once: what arrived since the last scan)
          if(!left){if(!warm.last){warm.last=true;warmScan(now);}if(!warm.queue.length&&!warm.shadows.length)warmRelease('ready');}
          else if(age>=W.hold)warmRelease('time');else if(!warmCard())warmRelease('card gone');
          if(warm.held) {
            warm.stats.heldFrames++;
            const a=renderer.getClearAlpha();renderer.getClearColor(warmClear);
            renderer.setClearColor(scene.background&&scene.background.isColor?scene.background:0x000000,1);renderer.clear();renderer.setClearColor(warmClear,a);
            return true;
          }
        }
        // after the window nothing new is looked for: what is in hand is finished (or, at twice it, left), and that is that
        if(age>W.window){warm.scanAt=Infinity;if(!left||age>W.window*2){warm.live=false;warm.stats.done=true;warm.queue.length=warm.shadows.length=warm.textures.length=0;}}
      } catch(e) {
        console.warn('visuals: GPU warm-up switched off',e);
        warmRelease('error');warm.live=false;
      }
      return false;
    }
    function render(camera,mode,player,santa,actors,combat,box) {
      camera.updateMatrixWorld();
      if(firstDraw) {
        firstDraw=false;
        if(mode==='drop'&&!warm.live&&SETTINGS.warm.enabled&&renderer.shadowMap.enabled)warmLanding(camera);
      }
      const darkOn=!!dark&&mode==='sneak';
      syncGlow(darkOn);
      let pixelsPerTile=1;
      windowUniforms.seeEnabled.value=mode==='sneak'&&SETTINGS.windowMode!=='off'?1:0;
      if(mode==='sneak') {
        renderer.getDrawingBufferSize(size);
        projected.set(santa.position.x,.85,santa.position.z).project(camera);
        windowUniforms.seeCenter.value.set((projected.x*.5+.5)*size.x,(projected.y*.5+.5)*size.y);
        windowUniforms.seeDepth.value=projected.z*.5+.5;
        pixelsPerTile=size.y*camera.zoom/(camera.top-camera.bottom);
        windowUniforms.seeRadius.value=Math.max(.01,SETTINGS.windowRadius*pixelsPerTile);
        windowUniforms.seeSoftness.value=Math.max(.01,SETTINGS.windowSoftness*pixelsPerTile);
        windowUniforms.seeCut.value=THREE.MathUtils.clamp(SETTINGS.windowCut,0,1);
        windowUniforms.seeScale.value=SETTINGS.ditherScale;
      }
      applyWindowMode();
      windowUniforms.seeMode.value=SETTINGS.windowMode==='dither'?0:1;
      windowUniforms.seeCutH.value=SETTINGS.cutHeight;windowUniforms.seeCutTop.value=SETTINGS.cutTop;windowUniforms.seeRimW.value=SETTINGS.cutRim;
      capColor.set(SETTINGS.cutCap);windowUniforms.seeCapTint.value.set(SETTINGS.cutCapTint);windowUniforms.seeCapMix.value=SETTINGS.cutCapMix;windowUniforms.seeCapLight.value=SETTINGS.cutCapLight;
      if(darkOn)windowUniforms.seeCapLight.value*=1-SETTINGS.blackout.cap*dark.amount;   // task 175: the flat cut caps go dark too
      // The gift-box sprite is attached asynchronously after its sheet loads.
      if(box.children.length!==boxChildCount){
        boxChildCount=box.children.length;
        delete box.userData._silMarked;
        protectedRoots.delete(box);
      }
      protectVisible(santa);protectVisible(box);
      for(const actor of actors)protectVisible(actor.group);
      dressShown(actors,mode);   // playtest 8: the old cast's gear, only for a model that is really drawn
      if(warmFrame(camera,santa,box,actors)){silhouetteCount=0;return false;}   // the first draw waits on the GPU, under the title card only (false: nothing drawn; post.js keeps its quad back too)
      renderer.render(scene,camera);
      if(darkOn)darkPass(camera,pixelsPerTile);
      silhouetteCount=0;
      if(mode!=='sneak')return;
      mark(santa,true);mark(box,true);
      const sack=santa.userData.rig?.sack;   // task 134: the sack off his back (a swing, a bag) isn't x-rayed with him
      if(sack){
        const onBack=(sack.off??0)<=.15;
        mark(sack.root,onBack);mark(sack.line,onBack);
      }
      Stealth.guards.forEach((g,i)=>{
        const enabled=g===combat.held || (SETTINGS.guardSilhouettes && !g.bagged && g.state!=='dead' &&
          Math.hypot(g.x-player.x,g.y-player.y)<=SETTINGS.guardRange);
        mark(actors[i].group,enabled);
        // Cones retain normal depth by default; the optional aid reveals the same nearby guards' cones.
        mark(actors[i].cone,SETTINGS.guardSilhouettes && enabled);
        if(enabled)silhouetteCount++;
      });
      if(!santa.visible&&!box.visible&&silhouetteCount===0)return;
      silhouette.uniforms.color.value.set(SETTINGS.silhouetteColor);
      silhouette.uniforms.rim.value.set(SETTINGS.silhouetteRim);
      silhouette.uniforms.opacity.value=SETTINGS.silhouetteOpacity;
      const mask=camera.layers.mask, clear=renderer.autoClear, background=scene.background;
      const override=scene.overrideMaterial, shadows=renderer.shadowMap.autoUpdate;
      try {
        renderer.autoClear=false;renderer.shadowMap.autoUpdate=false;
        scene.background=null;scene.overrideMaterial=silhouette;
        camera.layers.set(silhouetteLayer);
        renderer.render(scene,camera);
      } finally {
        camera.layers.mask=mask;renderer.autoClear=clear;scene.background=background;
        scene.overrideMaterial=override;renderer.shadowMap.autoUpdate=shadows;
      }
    }
    const mix=(a,b,t)=>a+(b-a)*t;
    const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
    const smooth=t=>{t=clamp(t,0,1);return t*t*(3-2*t);};
    const softCap=(v,m)=>m*Math.tanh(v/m);   // ~v when small, never past m
    // Task 134: keyframe tracks ([[k, value, ease], ...], see SETTINGS.takedown).
    const EASE=[smooth,t=>t*t,t=>1-(1-t)*(1-t)];
    function track(keys,k) {
      if(k<=keys[0][0])return keys[0][1];
      for(let i=1;i<keys.length;i++) if(k<=keys[i][0]) {
        const [k0,v0]=keys[i-1],[k1,v1,e=0]=keys[i];
        return mix(v0,v1,EASE[e](clamp((k-k0)/(k1-k0),0,1)));
      }
      return keys[keys.length-1][1];
    }
    // The move he's in and how far: a swing's k is remapped so gameplay's hitAt is the clip's hit key.
    function takedownClip(combat,sack) {
      const T=SETTINGS.takedown, sw=combat?.swing, bag=sack?.bagging;
      if(sw) {
        const c=sw.heavy?T.slam:T.swing, at=sw.hitAt??c.hit;
        return {c,sw,k:sw.k<at?sw.k*c.hit/at:c.hit+(sw.k-at)*(1-c.hit)/(1-at)};
      }
      return bag?{c:T.bag,bag,k:bag.k}:null;
    }
    // The twirl's angle round his fist: from behind him, faster each turn.
    const twirlAngle=(c,k)=>Math.PI+Math.pow(clamp((k-c.lift)/(c.twirl-c.lift),0,1),1.35)*c.turns*Math.PI*2;
    // The bag's three shoves (0..1 pulses) and how far in the guard is (a quick push each, then a hold).
    const shove=(c,k)=>{const u=(k-c.open)/(c.stuffed-c.open);return u>0&&u<1?Math.max(0,Math.sin(u*c.shoves*Math.PI*2)):0;};
    function stuffed(c,k) {
      const u=clamp((k-c.open)/(c.stuffed-c.open),0,1)*c.shoves, i=Math.min(c.shoves-1,Math.floor(u));
      return (i+smooth((u-i)*2.5))/c.shoves;
    }
    const thudCurve=t=>Math.exp(-t/.12)*Math.cos(t*22);
    // The body under a move: drop/lean/twist/roll/headX, and w, how much the move owns
    // the pose. animateSanta applies it before the leg IK. After a move the sack thumps
    // onto his back and he sags under it for takedown.thud s (visual only).
    function takedownPose(r,clip,dt) {
      const P=r.pose||(r.pose={}), s=r.sack, T=SETTINGS.takedown;
      Object.assign(P,{w:0,drop:0,lean:0,twist:0,roll:0,headX:0});
      if(s) {
        if(r.lastClip&&!clip)s.thud={t:0,a:r.lastClip===T.bag?1.3:r.lastClip===T.slam?1:.7};
      // The bag's arms are unwrapped (up to 5.4, over the top): wrap them once it's over, so
      // a bag cut short eases back down instead of windmilling backwards round to rest.
      if(r.lastClip===T.bag&&!clip)for(const a of r.arms)a.rotation.x=Math.atan2(Math.sin(a.rotation.x),Math.cos(a.rotation.x));
        if(s.thud&&(s.thud.t+=dt)>T.thud)s.thud=null;
        if(s.thud)P.drop=.045*s.thud.a*Math.max(0,thudCurve(s.thud.t));
      }
      r.lastClip=clip?.c||null;
      if(!clip)return P;
      const {c,k}=clip;
      P.w=smooth(k/.06)*smooth((1-k)/.08);
      for(const key of ['drop','lean','twist','roll','headX']) if(c[key])P[key]=track(c[key],k);
      if(c.turns) {   // the twirling sack tugs him round after it
        const phi=twirlAngle(c,k), on=smooth((k-c.lift)/.05)*(1-smooth((k-c.twirl)/.05));
        P.lean+=c.pull*Math.cos(phi)*on;P.roll-=c.pull*Math.sin(phi)*on;
      } else {        // the bag: he leans into each shove
        const pulse=shove(c,k);P.lean+=.12*pulse;P.drop+=.03*pulse;
      }
      return P;
    }
    function animateSanta(root,p,dt,moved,walking,held) {
      const r=root.userData.rig, S=SETTINGS, P=r.pose||{w:0,drop:0,lean:0,twist:0,roll:0,headX:0};
      const a=r.motion || (r.motion={time:0,care:0,run:0,move:0,grip:0,stop:0,
        walking:false,feet:[],lean:0,beard:0,hat:0,y:NaN,twist:0,roll:0,hatRoll:0});
      if(dt<=0)return; // Pauses/hitstop preserve the reference pose.
      const blend=1-Math.exp(-dt/S.poseBlend);
      a.time+=dt;
      let guard=null, nearest=S.carefulRange;
      for(const g of Stealth.guards) if(Stealth.unaware(g)) {
        const d=Math.hypot(g.x-p.x,g.y-p.y);
        if(d<nearest){nearest=d;guard=g;}
      }
      a.care=mix(a.care,guard&&!p.running?1:0,1-Math.exp(-dt/S.carefulBlend));
      a.run=mix(a.run,p.running?1:0,blend);
      a.grip=mix(a.grip,held||p.inBox?1:0,blend);
      const gait={};
      for(const key of Object.keys(S.sneak))gait[key]=mix(mix(S.sneak[key],S.careful[key],a.care),S.run[key],a.run);
      if(a.walking&&!walking&&!held&&!p.inBox&&!P.w)a.stop=S.stopHold;
      if(walking&&!a.walking)for(const foot of a.feet)foot.stance=true;
      if(walking||P.w)a.stop=0;   // a takedown never freezes in the stop hold
      const frozen=a.stop>0;
      a.stop=Math.max(0,a.stop-dt);
      a.move=mix(a.move,walking||frozen?1:0,blend);
      a.walking=walking;
      if(frozen && !held && !p.inBox && !p.bagging && !window.Port3D?.combat.dragging) {
        // Hold the actual last pose, including the raised foot; only the eyes/head move.
        r.head.rotation.y=mix(r.head.rotation.y,
          Math.sin((1-a.stop/S.stopHold)*Math.PI*2)*S.stopGlance,blend);
        return;
      }
      // Only travelled distance advances the cycle: walls and pauses cannot moonwalk.
      if(walking)r.phase+=moved/gait.stride*Math.PI*2;
      const wave=Math.sin(r.phase), impact=Math.cos(r.phase*2);
      const idle=Math.sin(a.time*S.idleRate);
      const song=window.WE?.quip?.kind==='song' && WE.quip.playing;
      const sway=song?Math.sin(a.time*S.songRate)*S.songSway:0;
      const crouch=mix(S.idleCrouch,gait.crouch,a.move)*(1-a.grip);
      const bounce=walking?gait.bounce*(1-impact):0;
      // Task 134: a takedown's drop goes on top, unsmoothed, before the leg IK bends the knees.
      a.y=mix(Number.isFinite(a.y)?a.y:r.body.position.y,-crouch+bounce,blend);
      r.body.position.y=a.y-P.drop;
      r.body.rotation.set(0,0,0);
      const choke=held?clamp((held.choke||0)/Stealth.CHOKE_TIME,0,1):0;
      const lean=mix(mix(mix(S.idleRock*idle,gait.lean,a.move),-.12-choke*.12,a.grip),P.lean,P.w);
      const tb=Math.max(blend,P.w);   // a takedown's pose is followed exactly
      r.torso.rotation.x=mix(r.torso.rotation.x,lean,tb);
      r.torso.position.y=mix(r.torso.position.y,.82-.12*release/S.releaseTime,blend);
      r.torso.rotation.y=mix(r.torso.rotation.y,P.twist*P.w,tb);
      r.torso.rotation.z=mix(r.torso.rotation.z,mix(sway*(1-a.move)*(1-a.grip),P.roll,P.w),tb);
      let glance=0;
      const look=a.time%S.glanceEvery;
      if(look<S.glanceDuration)glance=Math.sin(look/S.glanceDuration*Math.PI*2)*S.glanceAngle;
      if(frozen)glance=Math.sin((1-a.stop/S.stopHold)*Math.PI*2)*S.stopGlance;
      if(guard && walking) {
        const angle=Math.atan2(guard.y-p.y,guard.x-p.x)-p.angle;
        glance=-clamp(Math.atan2(Math.sin(angle),Math.cos(angle)),-S.headTrack,S.headTrack)*a.care;
      }
      r.head.rotation.y=mix(r.head.rotation.y,glance*(1-a.grip)*(1-P.w),blend);
      r.head.rotation.x=mix(r.head.rotation.x,mix(-gait.lean*.45*a.move*(1-a.grip),P.headX,P.w),tb);
      // Three separately delayed masses: belly follows the landing, beard follows torso,
      // hat follows beard. Exponential filters are frame-rate independent, including settle.
      a.lean=mix(a.lean,lean+(walking?impact*S.overlap:0),1-Math.exp(-dt/S.bellyLag));
      a.beard=mix(a.beard,a.lean,1-Math.exp(-dt/S.beardLag));
      a.hat=mix(a.hat,a.beard,1-Math.exp(-dt/S.hatLag));
      r.belly.rotation.x=(a.lean-lean)*.5;
      r.beard.rotation.x=softCap(a.beard-lean,.6);   // capped: a takedown's whip would flip them
      r.hat.rotation.x=softCap(a.hat-lean,.6);
      // Task 134: they trail the torso's twist and roll too (the twirl, the slam), the hat most.
      a.twist=mix(a.twist,r.torso.rotation.y,1-Math.exp(-dt/S.beardLag));
      a.roll=mix(a.roll,r.torso.rotation.z,1-Math.exp(-dt/S.beardLag));
      a.hatRoll=mix(a.hatRoll,a.roll,1-Math.exp(-dt/S.hatLag));
      r.beard.rotation.y=(a.twist-r.torso.rotation.y)*.8;
      r.beard.rotation.z=a.roll-r.torso.rotation.z;
      r.hat.rotation.z=(a.hatRoll-r.torso.rotation.z)*1.5;
      r.arms.forEach((arm,i)=>{
        const side=i?1:-1, pump=wave*side*S.runPump*a.run*a.move;
        const x=mix(gait.arm-pump,-1.2-choke*.16,a.grip);
        arm.rotation.x=mix(arm.rotation.x,x,blend);
        arm.rotation.y=mix(arm.rotation.y,-side*.32*a.grip,blend);
        arm.rotation.z=mix(arm.rotation.z,mix(side*gait.out,side*.25,a.grip),blend);
        arm.userData.lower.rotation.x=mix(arm.userData.lower.rotation.x,mix(gait.elbow,-.85,a.grip),blend);
        arm.userData.lower.rotation.z=mix(arm.userData.lower.rotation.z,side*.65*a.grip,blend);
      });
      const sin=Math.sin(root.rotation.y), cos=Math.cos(root.rotation.y);
      r.legs.forEach((leg,i)=>{
        const hipX=(i?1:-1)*.16;
        const phase=(r.phase/(Math.PI*2)+i*.5)%1;
        const stance=phase<gait.stance;
        const reach=gait.stride*gait.stance/2;
        let f=a.feet[i];
        if(!f || moved>=1)f=a.feet[i]={x:p.x+cos*hipX+sin*reach,
          z:p.y-sin*hipX+cos*reach,y:S.footHalfHeight,pitch:0,stance:true};
        if(walking) {
          if(!stance) {
            if(f.stance){f.startX=f.x;f.startZ=f.z;}
            const t=(phase-gait.stance)/(1-gait.stance);
            // Fast pickup, a held high knee, then a decisive toe-first plant.
            const rise=(1-gait.hover)/2;
            const lift=t<rise?smooth(t/rise):t<1-rise?1:smooth((1-t)/rise);
            const travel=smooth(Math.min(1,t/(1-gait.hover*.5)));
            const remaining=(1-phase)*gait.stride;
            const endX=p.x+cos*hipX+sin*(reach+remaining);
            const endZ=p.y-sin*hipX+cos*(reach+remaining);
            f.x=mix(f.startX??f.x,endX,travel);f.z=mix(f.startZ??f.z,endZ,travel);
            f.pitch=gait.toe*lift;
            f.y=S.footHalfHeight+gait.lift*lift;
          } else {
            // World-space contact: never smooth the horizontal stance target.
            f.pitch=mix(f.pitch,0,blend);
            f.y=S.footHalfHeight*Math.cos(f.pitch)+S.footHalfLength*Math.sin(Math.abs(f.pitch));
          }
          f.stance=stance;
        } else if(!frozen) {
          f.x=mix(f.x,p.x+cos*hipX,blend);
          f.z=mix(f.z,p.y-sin*hipX,blend);
          f.pitch=mix(f.pitch,idle*S.idleRock,blend);
          f.y=mix(f.y,S.footHalfHeight+S.footHalfLength*Math.abs(Math.sin(f.pitch)),blend);
        }
        // Two-bone IK in the hip's sagittal plane, with lateral swing for turns.
        const wx=f.x-p.x,wz=f.z-p.y;
        const upper=.29, lower=.29*.9;
        const localX=cos*wx-sin*wz,localZ=sin*wx+cos*wz;
        // During a sharp turn/start, tuck the hip under the coat instead of clamping
        // the ankle out of reach (which would drag a planted boot over the floor).
        const horizontal=Math.hypot(localX-hipX,localZ), maxHorizontal=(upper+lower)*.9;
        const tuck=Math.max(0,1-maxHorizontal/Math.max(.001,horizontal));
        leg.position.x=mix(hipX+(localX-hipX)*tuck,hipX,a.grip);
        leg.position.z=localZ*tuck*(1-a.grip);
        const x=localX-leg.position.x,z=localZ-leg.position.z;
        const hipY=Math.min(.75,f.y-r.body.position.y+Math.sqrt(Math.max(0,(upper+lower-.001)**2-x*x-z*z)));
        leg.position.y=mix(hipY,.75,a.grip);
        const y=f.y-(leg.position.y+r.body.position.y);
        const distance=clamp(Math.hypot(x,y,z),.02,upper+lower-.001);
        const knee=Math.PI-Math.acos(clamp((upper*upper+lower*lower-distance*distance)/(2*upper*lower),-1,1));
        const hip=-Math.atan2(z,Math.hypot(x,y))-Math.acos(clamp((upper*upper+distance*distance-lower*lower)/(2*upper*distance),-1,1));
        leg.rotation.set(mix(hip,0,a.grip),0,mix(Math.atan2(x,-y),0,a.grip),'ZXY');
        leg.userData.lower.rotation.x=mix(knee,0,a.grip);
        leg.userData.foot.rotation.x=mix(f.pitch-hip-knee,0,a.grip);
        leg.userData.foot.rotation.z=-leg.rotation.z;
      });
    }
    // Task 134: guard reactions, read from stealth.js state (koSpin, flinch, hitDir,
    // kbx/kby/kbT, stagger, silly) and never written to it. Beats in SETTINGS.react.
    const LEFT_SIDE=new THREE.Vector3(0,0,-1);   // the old fall, onto his left side
    const flashMat=new THREE.MeshBasicMaterial({color:0xffffff});
    Object.assign(flashMat,{stencilWrite:true,stencilRef:1,stencilFunc:THREE.AlwaysStencilFunc,stencilZPass:THREE.ReplaceStencilOp});
    const qa=new THREE.Quaternion(), yAxis=new THREE.Vector3(0,1,0), zAxis=new THREE.Vector3(0,0,1),
      dirTmp=new THREE.Vector3(), axisTmp=new THREE.Vector3();
    // A world-plane direction (dx, dy) in a character's own frame (unit, +z his front).
    function localDir(root,dx,dy,out) {
      const c=Math.cos(root.rotation.y), s=Math.sin(root.rotation.y), n=Math.hypot(dx,dy);
      return n<1e-6?out.set(1,0,0):out.set((dx*c-dy*s)/n,0,(dx*s+dy*c)/n);
    }
    function whiteFlash(root,r,on) {   // 2D's hit flash: the whole guard pure white
      if(!!r.flashing===on)return;
      r.flashing=on;
      root.traverse(o=>{if(!o.isMesh||o.name==='blob'||o.userData.trim)return;   // the blob shadow stays a shadow (and playtest 8's ink line a line)
      if(on){o.userData.lit=o.material;o.material=flashMat;}else if(o.userData.lit)o.material=o.userData.lit;});
    }
    function startKO(root,r,g,player) {
      const style=g.silly?'bonk':g.kbT>0?'launch':'crumple';
      const d=style==='launch'?localDir(root,-g.kbx,-g.kby,dirTmp):localDir(root,g.x-player.x,g.y-player.y,dirTmp);
      (r.fallAxis||(r.fallAxis=new THREE.Vector3())).set(d.z,0,-d.x);   // he tips over away from the blow
      r.ko={style,t:0,kbx:g.kbx,kby:g.kby,landed:-1,done:false};
      r.flash=SETTINGS.react.flash;
    }
    function landDust(root,r,size) {   // a puff where his body hits the deck
      const d=dirTmp.set(-r.fallAxis.z,0,r.fallAxis.x).applyAxisAngle(yAxis,root.rotation.y);
      puff(root.position.x+d.x*.75,root.position.z+d.z*.75,size);
    }
    // The KO beat, u 0 -> 1 over koSpin, then one bounce as he lands. false once it's
    // over: the plain lying pose takes over.
    function koBeat(root,r,g,dt) {
      const ko=r.ko, R=SETTINGS.react;
      if(!ko||ko.done)return false;
      ko.t+=dt;
      const B=R[ko.style], u=1-clamp((g.koSpin||0)/Stealth.KO_SPIN_TIME,0,1);
      const fall=track(B.fall,u), sq=B.squash?track(B.squash,u):0, knee=B.knees?R.knee*track(B.knees,u):0;
      let y=.23*fall-.58*(1-Math.cos(knee))*(1-fall), spin=0, tilt=0, phase=0;   // bent knees keep his boots on the deck
      if(ko.style==='bonk'){phase=(u-.14)/.46*B.turns*Math.PI*2;tilt=.16*track(B.wobble,u);}
      if(ko.style==='launch') {   // along the shove in an arc, spinning once
        const f=clamp((u-B.from)/(B.to-B.from),0,1), e=1-(1-f)*(1-f);
        root.position.x+=ko.kbx*(1-e);root.position.z+=ko.kby*(1-e);
        y+=B.height*4*f*(1-f);spin=B.spins*Math.PI*2*e;
      }
      if(fall>.97&&ko.landed<0){ko.landed=ko.t;landDust(root,r,ko.style==='launch'?1.1:.8);}
      if(ko.landed>=0) {
        const t=(ko.t-ko.landed)/R.land;
        if(t>=1&&u>=1){ko.done=true;return false;}
        y+=.09*Math.sin(clamp(t*1.6,0,1)*Math.PI)*(1-t);   // one bounce
      }
      r.down=fall;
      r.body.position.y=y;
      r.body.quaternion.setFromAxisAngle(r.fallAxis,Math.PI/2*fall);
      if(spin)r.body.quaternion.premultiply(qa.setFromAxisAngle(yAxis,spin));
      if(tilt)r.body.quaternion.multiply(qa.setFromAxisAngle(axisTmp.set(Math.cos(phase),0,Math.sin(phase)),tilt));
      r.body.scale.set(1+.12*sq,1-.24*sq,1+.12*sq);
      if(r.dog)return true;
      const rest=1-fall, flail=ko.style==='launch'?clamp(u*4,0,1)*rest:0;
      const arms=ko.style==='bonk'?track(B.arms,u):ko.style==='launch'?1:.2;
      r.legs.forEach((leg,i)=>{
        leg.rotation.x=mix(leg.rotation.x,-knee+Math.sin(ko.t*24+i*Math.PI)*.6*flail,rest);
        leg.userData.lower.rotation.x=mix(leg.userData.lower.rotation.x,2*knee,rest);
      });
      r.arms.forEach((arm,i)=>{
        arm.rotation.x=mix(arm.rotation.x,-.9*arms+Math.sin(ko.t*28+i*Math.PI)*.9*flail,rest);
        arm.rotation.z=mix(arm.rotation.z,(i?1:-1)*(.3+.5*arms),rest);
        arm.userData.lower.rotation.x=mix(arm.userData.lower.rotation.x,-.5*arms,rest);
      });
      r.head.rotation.x=mix(r.head.rotation.x,.2+.35*sq,rest);   // chin down
      if(tilt)r.head.rotation.z=.35*Math.sin(phase*.5)*track(B.wobble,u);   // lolling
      return true;
    }
    // On a hit: a recoil away from the blow with a squash, reeling while he staggers, the
    // knockback sliding instead of snapping (2D's guardOffset), white for a frame or two.
    function react(root,r,g,dt,realDt,down) {
      const R=SETTINGS.react;
      koBeat(root,r,g,dt);
      if(g.kbT>0&&r.ko?.style!=='launch') {
        const k=(g.kbT/Stealth.KNOCKBACK_TIME)**2;root.position.x+=g.kbx*k;root.position.z+=g.kby*k;
      }
      if(!down&&g.flinch>0) {
        const full=g.boss?Stealth.FLINCH_BOSS:Stealth.FLINCH_TIME, k=Math.sin(clamp(g.flinch/full,0,1)*Math.PI);
        const d=localDir(root,Math.cos(g.hitDir),Math.sin(g.hitDir),dirTmp);
        r.body.quaternion.premultiply(qa.setFromAxisAngle(axisTmp.set(d.z,0,-d.x),(g.boss?R.flinchBoss:R.flinch)*k));
        r.body.scale.set(1+.07*k,1-.1*k,1+.07*k);
      }
      r.swayT=g.stagger>0?(r.swayT||0)+dt:0;   // sim time: frozen through hitstop and pauses
      if(!down&&g.stagger>0)r.body.quaternion.multiply(qa.setFromAxisAngle(zAxis,Math.sin(r.swayT*28)*R.sway*Math.min(1,g.stagger/.3)));
      if((g.flinch||0)>(r.flinchSeen||0)+1e-4)r.flash=R.flash;   // a fresh hit
      r.flinchSeen=g.flinch||0;
      r.flash=Math.max(0,(r.flash||0)-realDt);   // real time: it shows through the hitstop
      whiteFlash(root,r,r.flash>0);
    }
    function animate(root,entity,dt,held,choking,isSanta,realDt=dt,player=null) {
      const r=root.userData.rig;
      const moved=Number.isFinite(r.x)?Math.hypot(entity.x-r.x,entity.y-r.z):0;
      r.x=entity.x;r.z=entity.y;
      const walking=dt>0 && moved>.0001 && moved<1;
      if(isSanta && entity.state!=='ko' && entity.state!=='dead') {
        animateSanta(root,entity,dt,moved,walking,held);return;
      }
      r.phase+=walking?moved*8:dt*1.6;
      const down=entity.state==='ko'||entity.state==='dead';
      // Task 134: guards react in the overhead game (player given); a fresh KO (koSpin
      // jumped up) starts his beat.
      const reacting=!isSanta&&!!player;
      if(reacting&&down&&(entity.koSpin||0)>(r.spin||0)+1e-4)startKO(root,r,entity,player);
      r.spin=entity.koSpin||0;
      if(!down)r.ko=null;
      if(!reacting&&r.flashing)whiteFlash(root,r,false);
      r.down += ((down?1:0)-r.down)*(1-Math.exp(-dt*9));
      if(!down&&r.down<.002)r.down=0;
      const swing=walking?Math.sin(r.phase)*(entity.running?.75:.42):0;
      r.body.position.y=down?.23*r.down:(walking?Math.abs(Math.sin(r.phase))*.04:Math.sin(r.phase)*.008);
      r.body.quaternion.setFromAxisAngle(r.fallAxis||LEFT_SIDE,Math.PI/2*r.down);   // down away from the blow (task 134)
      r.body.scale.set(1,1,1);
      if(r.dog) {r.legs.forEach((leg,i)=>leg.rotation.x=swing*(i%2?1:-1));if(r.gear)gearLive(r,entity,dt,walking,down);if(reacting)react(root,r,entity,dt,realDt,down);return;}
      const captive=entity.state==='held';
      const grip=isSanta&&held;
      const k=captive?Math.min(1,(entity.choke||0)/Stealth.CHOKE_TIME):grip?Math.min(1,(held.choke||0)/Stealth.CHOKE_TIME):0;
      r.torso.rotation.x=grip?-.12-k*.12:captive?-.12+k*.25:walking?.08:0;
      r.head.rotation.x=captive?k*.5:0;
      r.legs.forEach((leg,i)=>{
        leg.rotation.x=swing*(i?1:-1);leg.userData.lower.rotation.x=Math.max(0,-swing*(i?1:-1))*.7;
      });
      r.arms.forEach((arm,i)=>{
        arm.rotation.set(-swing*(i?1:-1),0,(i?-.1:.1));arm.userData.lower.rotation.set(-.18,0,0);
        if(grip) {
          arm.rotation.x=-1.2-k*.16;arm.rotation.y=i?-.32:.32;arm.rotation.z=i?.25:-.25;
          arm.userData.lower.rotation.x=-.85;arm.userData.lower.rotation.z=i?.65:-.65;
        } else if(captive) {
          arm.rotation.x=-.8;arm.rotation.z=i?.35:-.35;arm.userData.lower.rotation.x=-1.45;
          if(choking)arm.rotation.x+=Math.sin(r.phase*10)*.08*(1-k);
        } else if(down) {arm.rotation.x=-.25;arm.rotation.z=i?.4:-.4;}
      });
      r.head.rotation.z=0;
      if(down) {r.legs[0].rotation.x=.22;r.legs[1].rotation.x=-.25;}
      if(!isSanta){if(GEAR.on)chasePose(r,entity,dt,walking,down||captive);if(r.gear)gearLive(r,entity,dt,walking,down);}   // playtest 8
      if(reacting)react(root,r,entity,dt,realDt,down);
      // Task 237: the shiv in his neck (combat.js's shivved, look only): both hands up to it until he drops (a dead man only)
      if(down&&entity.shivved>0)r.arms.forEach((arm,i)=>{arm.rotation.set(-2.2,0,i?.4:-.4);arm.userData.lower.rotation.x=-1.9;});
    }
    let lastHeld=null, release=0, lampTime=0;
    // Task 131: a guard knocked silly by the sack gets stars round his head until he comes round.
    const starGeo=new THREE.OctahedronGeometry(.13,0), starMat=new THREE.MeshBasicMaterial({color:0xffe066});
    function dizzy(actor,g,t,bag) {
      let st=actor.group.userData.stars;
      const r=actor.group.userData.rig;
      const on=g.silly&&g.state==='ko'&&!g.bagged&&!(bag?.g===g&&bag.k>SETTINGS.takedown.bag.open);   // in the sack head first: gone
      if(!on){if(st)st.visible=false;return;}
      if(!st){st=new THREE.Group();for(let i=0;i<4;i++)st.add(new THREE.Mesh(starGeo,starMat));scene.add(st);actor.group.userData.stars=st;}
      st.visible=actor.group.visible!==false;
      actor.group.updateMatrixWorld(true);(r.head||actor.group).getWorldPosition(st.position);   // task 134: round his head, wherever it goes
      const pop=smooth((r.ko?r.ko.t:1)/.18), R=.38*(.25+.75*pop);   // they burst out of the bonk
      st.children.forEach((m,i)=>{const a=t*5+i*Math.PI/2;m.position.set(Math.cos(a)*R,.3+Math.sin(t*7+i)*.06,Math.sin(a)*R);m.rotation.y=t*6;m.scale.setScalar(1+.7*(1-pop));});
    }
    let barkJolt=false;
    // Called before play.update consumes the bark queue; never consumes/mutates it here.
    function observeBarks(barks) { if(barks.some(b=>b.kind==='sacked'||b.g?.bagged))barkJolt=true; }
    // Task 134: dust rings on the deck (the slam, the sack set down, a guard landing).
    const dust=[0,1,2,3,4,5].map(()=>{
      const m=new THREE.Mesh(new THREE.RingGeometry(.3,.46,24),new THREE.MeshBasicMaterial({color:0xd9c7a0,transparent:true,opacity:0,depthWrite:false,side:THREE.DoubleSide}));
      m.rotation.x=-Math.PI/2;m.renderOrder=4;m.visible=false;m.userData={t:1,size:1};scene.add(m);return m;});
    function puff(x,z,size) {
      const m=dust.reduce((a,b)=>a.userData.t>=b.userData.t?a:b);
      Object.assign(m.userData,{t:0,size});m.position.set(x,.04,z);m.visible=true;
    }
    function updateDust(dt) {
      for(const m of dust) if(m.visible) {
        const t=m.userData.t+=dt/SETTINGS.takedown.dust;
        if(t>=1){m.visible=false;continue;}
        m.scale.setScalar(m.userData.size*(.5+1.5*(1-(1-t)*(1-t))));m.material.opacity=.55*(1-t);
      }
    }
    // Afterimages of the sack while it whips round, so the twirl and the strike read at night.
    const ghosts=[.26,.15,.07].map(o=>{const m=new THREE.Mesh(sphere,new THREE.MeshBasicMaterial({color:0xc9a46a,transparent:true,opacity:o,depthWrite:false}));
      m.visible=false;m.renderOrder=3;m.userData.alpha=o;scene.add(m);return m;});
    function smear(s,dt,on) {
      if(!on){s.trail.length=0;s.speed=0;for(const m of ghosts)m.visible=false;return;}
      if(dt>0) {   // a hitstop holds the smear where it was
        s.shape.updateWorldMatrix(true,false);
        const e=s.trail.length>3?s.trail.pop():{p:new THREE.Vector3(),q:new THREE.Quaternion(),k:new THREE.Vector3()};
        s.shape.matrixWorld.decompose(e.p,e.q,e.k);s.trail.unshift(e);
        s.speed=s.trail.length>1?s.trail[0].p.distanceTo(s.trail[1].p)/dt:0;
      }
      ghosts.forEach((m,i)=>{
        const e=s.trail[i+1];m.visible=!!e&&s.speed>6;
        if(!m.visible)return;
        m.position.copy(e.p);m.quaternion.copy(e.q);m.scale.copy(e.k).multiplyScalar(.92);
        m.material.opacity=m.userData.alpha*Math.min(1,(s.speed-6)/10);
      });
    }
    const sackPoint=new THREE.Vector3(), carryPos=new THREE.Vector3(), carryQ=new THREE.Quaternion(), ropeQ=new THREE.Quaternion(),
      uprightQ=new THREE.Quaternion(), hand=new THREE.Vector3(), hitW=new THREE.Vector3(), hitP=new THREE.Vector3(),
      dir=new THREE.Vector3(), neckDir=new THREE.Vector3(), aimDir=new THREE.Vector3(), va=new THREE.Vector3(),
      vb=new THREE.Vector3(), vc=new THREE.Vector3(), vd=new THREE.Vector3(), squash=new THREE.Vector3(), up=new THREE.Vector3(0,1,0);
    const ARM_REST=new THREE.Vector3(.12,-1,.2).normalize(), ARM_UP=new THREE.Vector3(-.12,1,.16).normalize(),
      ARM_BACK=new THREE.Vector3(.05,1,-.3).normalize(), OVER_TOP=new THREE.Vector3(0,.94,-.33).normalize(),
      OVERHEAD=new THREE.Vector3(0,1,-.15).normalize();
    const nlerp=(out,a,b,t)=>out.lerpVectors(a,b,t).normalize();
    const orbit=(out,phi,beta)=>out.set(Math.sin(phi)*Math.cos(beta),Math.sin(beta),Math.cos(phi)*Math.cos(beta));
    const bezier=(out,a,b,c,t)=>out.set(0,0,0).addScaledVector(a,(1-t)*(1-t)).addScaledVector(b,2*(1-t)*t).addScaledVector(c,t*t);
    // Point a limb's upper bone along d (torso space), elbow bent by `elbow`.
    function poseArm(arm,d,elbow){arm.rotation.set(Math.atan2(-d.z,-d.y),0,Math.asin(clamp(d.x,-1,1)));arm.userData.lower.rotation.set(elbow,0,0);}
    function gripOf(arm,out) {   // the glove's palm, in torso space
      arm.updateMatrix();arm.userData.lower.updateMatrix();
      return out.set(0,-.284,.035).applyMatrix4(arm.userData.lower.matrix).applyMatrix4(arm.matrix);
    }
    // F (tasks 133/134): the sack on its drawstring. His fist comes from the arm's pose;
    // the sack hangs `cord` beyond it along `dir`, neck to the fist. He grabs its neck
    // over his shoulder, yanks it up, twirls it overhead (faster, the rope let out),
    // (slam: takes it up over the top behind him,) brings it down on the hit (the back
    // of the guard's head, or the deck) flattened through the hitstop, it bounces, and
    // he slings it back over his shoulder. Returns how far the sack is off his back.
    function swingSack(r,s,c,k,sw,santa,player) {
      const arm=r.arms[1], free=r.arms[0], heavy=sw.heavy, S0=arm.position;
      const nl=s.shape.scale.y*.86+.14;   // centre to the top of the neck
      const gx=arm.rotation.x, gz=arm.rotation.z, ge=arm.userData.lower.rotation.x;   // his pose before the move took over
      santa.updateMatrixWorld(true);
      // The back of his head only if, as the strike starts, he's in reach and still up
      // (combat.js land()'s test); otherwise it comes down on the deck: a miss reads as one.
      if(k<c.twirl||s.prevK<0)s.aimHead=null;
      if(k>=c.twirl&&s.aimHead==null){const t=heavy?null:sw.target;s.aimHead=!!t&&Math.hypot(t.x-player.x,t.y-player.y)<sw.reach&&!Stealth.isDown(t);}
      const g=s.aimHead?sw.target:null;
      if(g){const dx=g.x-player.x,dy=g.y-player.y,n=Math.hypot(dx,dy)||1;hitW.set(g.x-dx/n*.12,1.6+s.shape.scale.y*.3,g.y-dy/n*.12);}
      else{hitW.set(heavy?.1:.15,s.shape.scale.y*(heavy?.5:.62)+.02,heavy?1.25:1.1);santa.localToWorld(hitW);}
      r.torso.worldToLocal(hitP.copy(hitW));
      if(heavy&&k<c.lift)carryPos.y-=.08*(k<c.grab?smooth(k/c.grab):1-smooth((k-c.grab)/(c.lift-c.grab)));   // it sags as he takes the weight
      neckDir.set(carryPos.x,carryPos.y+nl,carryPos.z).sub(S0).normalize();
      aimDir.subVectors(hitP,S0).normalize();
      const pose=(d,e)=>{poseArm(arm,d,e);gripOf(arm,hand);};
      const toHit=out=>out.subVectors(hitP,hand).normalize(), reach=()=>clamp(hand.distanceTo(hitP)-nl,.05,c.cord[1]+.5);
      let cord=0, rope=1, stand=0, sy=1, sxz=1;
      if(k<c.grab) {                     // reaches back over his shoulder for its neck
        const t=smooth(k/c.grab);pose(nlerp(va,ARM_REST,neckDir,t),mix(-.3,-.9,t));rope=0;sy=1-.12*t;sxz=1+.08*t;
      } else if(k<c.lift) {              // yanked off his back and up
        const t=smooth((k-c.grab)/(c.lift-c.grab)), st=Math.sin(Math.PI*t);
        pose(nlerp(va,neckDir,ARM_UP,t),mix(-.9,-.2,t));
        nlerp(dir,vb.subVectors(carryPos,hand).normalize(),orbit(vc,Math.PI,c.low),t);
        cord=c.cord[0]*t;rope=t;sy=1-.12*(1-t)+.2*st;sxz=1+.08*(1-t)-.06*st;
      } else if(k<c.twirl) {             // twirled overhead, faster each turn, his fist leading it round
        const t=(k-c.lift)/(c.twirl-c.lift), phi=twirlAngle(c,k), spin=Math.pow(t,.35), v=spin*(1-smooth((t-.85)/.15))*.2;
        pose(va.set(ARM_UP.x+v*Math.cos(phi),ARM_UP.y,ARM_UP.z-v*Math.sin(phi)).normalize(),-.15);
        orbit(dir,phi,mix(c.low,c.high,smooth(t)));cord=mix(c.cord[0],c.cord[1],smooth(t));sy=1+.22*spin;sxz=1-.08*spin;
      } else if(k<c.hit) {
        if(c.top==null) {                // up in front of him, then down on the back of his head
          const t=(k-c.twirl)/(c.hit-c.twirl), a=EASE[2](clamp(t/.35,0,1)), b=EASE[1](clamp((t-.35)/.65,0,1));
          pose(t<.35?nlerp(va,ARM_UP,ARM_BACK,a):nlerp(va,ARM_BACK,aimDir,b),-.12);
          if(t<.35)nlerp(dir,orbit(vb,0,c.high),orbit(vc,0,c.rise),a);
          else nlerp(dir,orbit(vb,0,c.rise),toHit(vc),b);
          cord=mix(c.cord[1],reach(),b);sy=1+.3*b;sxz=1-.1*b;stand=b*b;
        } else if(k<c.top) {             // slam: up over the top behind him, arching back
          const t=EASE[2]((k-c.twirl)/(c.top-c.twirl));
          pose(nlerp(va,ARM_UP,ARM_BACK,t),-.2);nlerp(dir,orbit(vb,Math.PI,c.high),OVER_TOP,t);cord=c.cord[1];
        } else {                         // ...and down onto the deck
          const t=EASE[1]((k-c.top)/(c.hit-c.top));
          pose(nlerp(va,ARM_BACK,aimDir,t),-.1);nlerp(dir,OVER_TOP,toHit(vc),t);
          cord=mix(c.cord[1],reach(),t);sy=1+.3*t;sxz=1-.1*t;stand=t*t;
        }
      } else if(k<c.follow) {            // the hit, held through the hitstop; it bounces up, then drops
        const t=clamp((k-c.hit-c.hold)/(c.follow-c.hit-c.hold),0,1);
        pose(nlerp(va,aimDir,vb.copy(aimDir).setY(aimDir.y-.7).normalize(),smooth(t)),mix(-.1,-.4,t));
        const hitDir=toHit(vc), upD=vb.copy(hitDir).setY(hitDir.y+.6).normalize(), dropD=vd.copy(hitDir).setY(hitDir.y-1.3).normalize();
        if(t<.3)nlerp(dir,hitDir,upD,EASE[2](t/.3));else nlerp(dir,upD,dropD,EASE[1]((t-.3)/.7));
        cord=mix(reach(),.3,smooth(t));
        const q=k<c.hit+c.hold?1:Math.exp(-t*4)*Math.cos(t*13);   // flattened on the hit, then it wobbles back
        sy=1-(heavy?.5:.38)*q;sxz=1+(heavy?.45:.32)*q;stand=1-smooth(t/.6);
      } else {                           // slung back over his shoulder onto his back
        const t=(k-c.follow)/(1-c.follow), a=smooth(t/.5), b=smooth((t-.5)/.5);
        pose(t<.5?nlerp(va,vb.copy(aimDir).setY(aimDir.y-.7).normalize(),ARM_UP,a):nlerp(va,ARM_UP,neckDir,b),mix(-.4,-.8,t));
        const dropD=toHit(vc).setY(vc.y-1.3).normalize();
        if(t<.5)nlerp(dir,dropD,OVERHEAD,a);else nlerp(dir,OVERHEAD,vd.subVectors(carryPos,hand).normalize(),b);
        cord=.3*(1-smooth(t));rope=1-smooth((t-.55)/.45);
      }
      va.copy(hand).addScaledVector(dir,cord+nl);
      s.root.position.lerpVectors(carryPos,va,rope);
      ropeQ.setFromUnitVectors(up,vb.copy(dir).negate());   // neck to his fist
      if(stand>0)ropeQ.slerp(uprightQ.copy(r.torso.quaternion).invert(),stand);   // lands upright, flattened on the hit
      s.root.quaternion.slerpQuaternions(carryQ,ropeQ,rope);
      s.shape.scale.multiply(squash.set(sxz,sy,sxz));
      // the drawstring, fist to neck
      va.set(0,nl,0).applyQuaternion(s.root.quaternion).add(s.root.position);
      const len=hand.distanceTo(va);
      s.line.visible=rope>.5&&len>.06;
      if(s.line.visible){s.line.position.lerpVectors(hand,va,.5);s.line.quaternion.setFromUnitVectors(up,vb.subVectors(va,hand).normalize());s.line.scale.set(1,len,1);}
      // his other arm out for balance, swinging against the sack; the swing arm eases in and out
      const w=smooth(k/.06)*smooth((1-k)/.08);
      free.rotation.set(mix(free.rotation.x,track(c.freeX,k),w),0,mix(free.rotation.z,track(c.freeZ,k),w));
      free.userData.lower.rotation.set(mix(free.userData.lower.rotation.x,-.3,w),0,0);
      if(w<1){arm.rotation.set(mix(gx,arm.rotation.x,w),0,mix(gz,arm.rotation.z,w));arm.userData.lower.rotation.x=mix(ge,arm.userData.lower.rotation.x,w);}
      if(!g&&s.prevK>=0&&s.prevK<c.hit&&k>=c.hit)puff(hitW.x,hitW.z,heavy?1.7:.8);   // the slam (or a swing at nothing) hits the deck
      return rope;
    }
    // V (tasks 117/134): over his shoulder and down in front of the body, mouth held open,
    // three shoves (in he goes by the ankles, head first), the drawstring yanked shut,
    // heaved back over the shoulder. Returns how far the sack is off his back.
    function bagSack(r,s,c,k,bag,santa,actors,stuff) {
      santa.updateMatrixWorld(true);
      // World-ground target converted to torso space: the bag never floats with the hunch.
      const ground=sackPoint.set(0,s.shape.scale.y*.9,.85);santa.localToWorld(ground);r.torso.worldToLocal(ground);
      uprightQ.copy(r.torso.quaternion).invert();   // upright on the deck however he's bent
      let off=1;
      if(k<c.reach){const t=smooth(k/c.reach);off=0;s.shape.scale.multiply(squash.set(1+.06*t,1-.1*t,1+.06*t));}
      else if(k<c.down){const t=EASE[1]((k-c.reach)/(c.down-c.reach));   // up over his left shoulder, dropping onto the deck
        bezier(s.root.position,carryPos,va.set(.72,1.5,.1),ground,t);s.root.quaternion.slerpQuaternions(carryQ,uprightQ,t);off=t;}
      else if(k<c.cinch){s.root.position.copy(ground);s.root.quaternion.copy(uprightQ);}
      else{const t=smooth((k-c.cinch)/(1-c.cinch));                     // heaved back up over the shoulder
        bezier(s.root.position,ground,va.set(.66,1.7,0),carryPos,t);s.root.quaternion.slerpQuaternions(uprightQ,carryQ,t);off=1-t;}
      const land=(k-c.down)/.07;   // it lands with a squash; each shove bulges it; the drawstring jiggles it
      if(land>0&&land<1){const q=Math.sin(land*Math.PI)*(1-land);s.shape.scale.multiply(squash.set(1+.25*q,1-.3*q,1+.25*q));}
      const pulse=shove(c,k);s.shape.scale.multiply(squash.set(1+.08*pulse,1-.06*pulse,1+.08*pulse));
      const jig=(k-c.stuffed)/(c.cinch+.05-c.stuffed);
      if(jig>0&&jig<1)s.root.rotation.z+=Math.sin(jig*Math.PI*6)*.14*(1-jig);
      // the mouth: held wide for him, then snapped shut
      const mouth=k<c.down?1:track([[c.down,1],[c.open-.03,2.8,2],[c.open,2.5],[c.stuffed,2.5],[c.stuffed+.03,.7,1],[c.cinch,1]],k);
      s.neck.scale.set(mouth,1,mouth);
      if(s.prevK>=0&&s.prevK<c.down&&k>=c.down){s.root.updateWorldMatrix(true,false);s.root.getWorldPosition(vc);puff(vc.x,vc.z,.7);}
      const w=smooth(k/.06)*smooth((1-k)/.08);   // both arms (mirrored), pushing down on each shove
      r.arms.forEach((arm,i)=>{
        arm.rotation.set(mix(arm.rotation.x,track(c.armX,k)+.35*pulse,w),0,mix(arm.rotation.z,(i?1:-1)*track(c.armZ,k),w));
        arm.userData.lower.rotation.set(mix(arm.userData.lower.rotation.x,track(c.elbow,k),w),0,0);
      });
      const actor=actors[Stealth.guards.indexOf(bag.g)]?.group;
      if(actor)stuffGuard(actor,s,k,c,stuff);
      return off;
    }
    // The guard going in: yanked up by the ankles over the mouth (head down), in head
    // first a shove at a time with his legs kicking, then gone.
    function stuffGuard(actor,s,k,c,p) {
      const ar=actor.userData.rig;
      if(k<c.open) {   // the sack thumps down beside him: a twitch
        if(k>c.down)ar.body.quaternion.premultiply(qa.setFromAxisAngle(yAxis,Math.sin(k*90)*.05));
        return;
      }
      s.neck.updateWorldMatrix(true,false);s.neck.getWorldPosition(vc);   // the mouth
      const lift=smooth(p/.34), sc=p<.34?mix(1,.75,lift):p<.8?mix(.75,.62,(p-.34)/.46):mix(.62,.001,smooth((p-.8)/.2));
      const top=vc.y+1.54*sc+.1;
      if(p<.34)actor.position.set(mix(actor.position.x,vc.x,lift),top*lift+Math.sin(lift*Math.PI)*.3,mix(actor.position.z,vc.z,lift));
      else actor.position.set(vc.x,mix(top,vc.y-.2,(p-.34)/.66),vc.z);
      actor.scale.setScalar(sc);actor.visible=sc>.01;
      ar.body.position.y=.23*(1-lift);
      ar.body.quaternion.setFromAxisAngle(ar.fallAxis||LEFT_SIDE,Math.PI/2*(1+lift));   // from lying to hanging head down
      if(ar.dog)return;
      const kick=smooth((p-.2)/.15)*(1-smooth((p-.85)/.1));
      ar.legs.forEach((leg,i)=>{leg.rotation.x=Math.sin(s.time*36+i*Math.PI)*.6*kick;leg.userData.lower.rotation.x=.3+Math.sin(s.time*36+i*Math.PI+1)*.3*kick;});
      ar.arms.forEach((arm,i)=>{arm.rotation.x=mix(arm.rotation.x,-2.9,lift);arm.rotation.z=(i?1:-1)*.2;});
    }
    // Task 157: the toss. The body goes through the takedown pose (so the leg IK
    // plants his feet); his throwing arm (the right, arms[0]; the sack swings in his left) is posed over the walk.
    const tossHand=new THREE.Vector3(), tossDir=new THREE.Vector3(), tossA=new THREE.Vector3(), tossB=new THREE.Vector3();
    let handOn=false;
    const tossW=k=>{const T=SETTINGS.takedown.toss;return smooth(k/T.in)*(1-smooth((k-1+T.out)/T.out));};
    function tossPose(P,k) {
      const T=SETTINGS.takedown.toss;
      P.w=tossW(k);
      for(const key of ['drop','lean','twist','headX'])P[key]=track(T[key],k);
    }
    function tossArm(r,k) {
      const T=SETTINGS.takedown.toss, keys=T.arm, arm=r.arms[0], w=tossW(k);
      let i=0;while(i<keys.length-2&&k>keys[i+1][0])i++;
      const [k0,d0,e0]=keys[i],[k1,d1,e1]=keys[i+1], t=smooth((k-k0)/(k1-k0));
      nlerp(tossDir,tossA.set(...d0).normalize(),tossB.set(...d1).normalize(),t);
      const gx=arm.rotation.x,gy=arm.rotation.y,gz=arm.rotation.z,ge=arm.userData.lower.rotation.x;
      poseArm(arm,tossDir,mix(e0,e1,t));
      arm.rotation.set(mix(gx,arm.rotation.x,w),mix(gy,0,w),mix(gz,arm.rotation.z,w));
      arm.userData.lower.rotation.x=mix(ge,arm.userData.lower.rotation.x,w);
      r.arms[1].rotation.z=mix(r.arms[1].rotation.z,track(T.freeZ,k),w);   // the other arm out for balance
    }
    function animateSack(dt,mode,player,santa,actors,combat,state,clip) {
      const r=santa.userData.rig,s=r.sack,S=SETTINGS;
      if(!s)return;
      const sw=clip?.sw, bag=clip?.bag, c=clip?.c, k=clip?.k??0, fill=clamp(state?.fill||0,0,3);
      const stuff=bag?stuffed(c,k):0;   // task 134: he goes in a shove at a time
      const size=S.sackSizes[fill],next=S.sackSizes[Math.min(3,fill+1)];
      const n=fill+stuff;
      s.root.visible=mode==='sneak'&&!player.inBox;
      s.line.visible=false;
      s.time+=dt;
      if(barkJolt){s.jolt=1;barkJolt=false;}
      s.jolt=Math.max(0,s.jolt-dt*2.5);
      const blend=1-Math.exp(-dt/(S.sackLag*(1+fill*.3)));
      const moving=r.motion?.walking, running=r.motion?.run||0;
      s.lag=mix(s.lag,r.torso.rotation.x,blend);
      s.bounce=mix(s.bounce,moving?Math.cos(r.phase*2)*(mix(S.sackBounce,S.sackRunBounce,running)/(1+fill*.25)):0,blend);
      const wriggle=Math.sin(s.time*38)*s.jolt*S.sackWriggle;
      s.shape.scale.set(...size.map((v,i)=>mix(v,next[i],stuff)));
      s.lumps.forEach((l,i)=>{l.visible=n>i+.1;l.scale.setScalar(.32+Math.min(1,n-i)*.16);});
      s.neck.position.y=s.shape.scale.y*.86;
      s.neck.scale.set(1,1,1);
      s.cloth.color.set(S.sackColor);s.patch.color.set(S.sackPatch);s.cord.color.set(S.sackRope);
      // On his back; after a move it thumps down and bounces (task 134).
      const thud=s.thud?.07*s.thud.a*thudCurve(s.thud.t):0;
      s.root.position.set(0,.26-n*S.sackDrop+s.bounce-thud,-S.sackBack-s.shape.scale.z*.32);
      s.root.rotation.set((s.lag-r.torso.rotation.x)*.8+wriggle*.3,0,wriggle);
      carryPos.copy(s.root.position);carryQ.copy(s.root.quaternion);
      const off=sw?swingSack(r,s,c,k,sw,santa,player):bag?bagSack(r,s,c,k,bag,santa,actors,stuff):0;
      s.off=off;s.strap.visible=s.root.visible&&off<.15;
      // Loaded (three inside): it never quite stops wriggling.
      if(combat?.loaded&&!clip) s.root.rotation.z+=Math.sin(s.time*9)*.05+Math.sin(s.time*23)*.03;
      smear(s,dt,!!sw&&s.root.visible);
      s.prevK=clip?k:-1;
    }
    function update(dt,realDt,camera,mode,player,santa,actors,combat,sack,play) {
      if(lastHeld && !combat.held && lastHeld.state==='ko')release=SETTINGS.releaseTime;
      release=Math.max(0,release-dt);
      lastHeld=combat.held;
      if(combat.held) {
        const g=combat.held, distance=Math.hypot(g.x-player.x,g.y-player.y);
        const angle=Math.atan2(g.y-player.y,g.x-player.x);
        santa.rotation.y=Math.PI/2-angle;
        // A short visual reach aligns the grip. Logical player/guard positions never change.
        if(distance<1.5) {
          const reach=Math.max(0,distance-.62);
          santa.position.x+=Math.cos(angle)*Math.min(.45,reach);
          santa.position.z+=Math.sin(angle)*Math.min(.45,reach);
        }
      }
      const r=santa.userData.rig, clip=mode==='sneak'?takedownClip(combat,sack):null;
      // Task 134: bagging, he turns to face the body (visual only: player.angle stays put).
      if(clip?.bag) {
        const g=clip.bag.g, c=clip.c, w=smooth(clip.k/c.reach)*(1-smooth((clip.k-c.cinch)/(1-c.cinch)));
        const turn=Math.PI/2-Math.atan2(g.y-player.y,g.x-player.x)-santa.rotation.y;
        santa.rotation.y+=Math.atan2(Math.sin(turn),Math.cos(turn))*w;
      }
      takedownPose(r,clip,dt);
      // Task 157: a coal / cookie throw (look only; combat.throwing is its clock).
      const toss=mode==='sneak'&&!clip&&!combat.held&&!player.inBox&&!sack?.bagging?combat.throwing:null;
      // Task 237: the shiv out of a roll. The old model borrows the throw's body and arm for the stab (its release sits
      // where combat.js's SHIV.hitAt does); the 3D figure has its own clip (anim3d.js), the sprites the cane's frames.
      const stab=mode==='sneak'&&!clip&&!toss&&combat.shiv||null;
      if(toss)tossPose(r.pose,toss.k); else if(stab)tossPose(r.pose,stab.k);
      animate(santa,player,dt,combat.held,combat.choking,true);
      if(combat.dragging&&!combat.held&&!sack?.bagging) {
        r.torso.rotation.x=mix(r.torso.rotation.x,SETTINGS.dragLean,1-Math.exp(-dt/SETTINGS.poseBlend));
        r.arms[1].rotation.set(SETTINGS.dragReach,0,-.18);
        r.arms[1].userData.lower.rotation.set(-.18,0,0);
      }
      handOn=false;
      if(toss){tossArm(r,toss.k);santa.updateMatrixWorld(true);r.torso.localToWorld(gripOf(r.arms[0],tossHand));handOn=true;}
      else if(stab)tossArm(r,stab.k);
      const replacement=mode==='sneak'&&((window.PortChars3D?.on&&PortChars3D.animSettled)||
        (window.PortGfx?.sprites&&window.SpritePack?.ok));
      Stealth.guards.forEach((g,i)=>{
        const actor=actors[i], group=actor.group;
        if(group.scale.x!==1)group.scale.setScalar(1); // restores an interrupted bag on wake/restart
        if(!replacement&&Math.hypot(g.x-player.x,g.y-player.y)<=26)
          animate(group,g,dt,null,combat.choking,false,realDt,mode==='sneak'?player:null);
        if(g.state==='ko'||group.userData.stars?.visible)dizzy(actor,g,lampTime,clip?.bag);
      });
      animateSack(dt,mode,player,santa,actors,combat,sack,clip);
      updateDust(dt);
      const mo=SETTINGS.moonOffset;
      sun.position.set(player.x+mo[0],mo[1],player.y+mo[2]);sun.target.position.set(player.x,0,player.y);
      // Idle pool lights stay in the scene at zero intensity to keep shaders stable.
      lampTime+=realDt;
      const activeLamps=[];
      for(const lamp of lamps){
        const distance=Math.hypot(lamp.position.x-player.x,lamp.position.z-player.y), near=distance<13;
        let k=near?1:0;
        if(near&&lamp.fixture.userData.flicker){const f=Math.sin(lampTime*23)+Math.sin(lampTime*7.1)+Math.sin(lampTime*41.3);k=f>2.1?.15:f<-2.3?.4:1;}
        if(dark&&dark.inZone(lamp.position.x,lamp.position.z)) {   // task 175: dead, the odd dying spark
          const f=Math.sin(lampTime*17.3+lamp.position.x)+Math.sin(lampTime*5.9)+Math.sin(lampTime*29.1);
          k*=1-dark.amount+(f>2.55?.5*dark.amount:0);
        }
        lamp.intensity=SETTINGS.lamp*k;
        lamp.userData.pool.visible=k>.5||!near;
        if(lamp.intensity>0)activeLamps.push({lamp,distance});
      }
      activeLamps.sort((a,b)=>a.distance-b.distance);
      lampLights.forEach((light,i)=>{
        const lamp=activeLamps[i]?.lamp;
        light.intensity=lamp?.intensity||0;
        if(lamp)light.position.set(lamp.position.x,lamp.position.y,lamp.position.z);
      });
      updateRain(realDt,player,mode);
      updateBeams(play,mode,player);
      // A cooler back edge against the warm practicals. Start from the current dusk blend
      // every time, including the frame a cut or the blackout restores the regular lights.
      const mist=dark ? 0 : camera.userData.haze || 0;
      if(mist || seaMix) {
        const D=SETTINGS.dusk;
        blend(hemi.color,SETTINGS.ambientSky,D.ambientSky,duskK).lerp(seaSky,.65*mist);
        blend(sun.color,SETTINGS.moonColor,D.keyColor,duskK).lerp(seaKey,.68*mist);
        sun.intensity=litNow.moon*(1+.23*mist);
        seaMix=mist;
      }
      darkLights(camera,santa);
      // Graphics pass: animated water, state-coloured vision cones, lantern motes. Read-only on game state.
      try {
        if(waterMat) {
          const W=SETTINGS.water, p=.5+.5*Math.sin(lampTime*W.pulse);
          waterMat.emissiveIntensity=mix(W.emissiveMin,W.emissiveMax,p);
          if(ripple&&waterMat.reflectivity>0){ripple.offset.x=(ripple.offset.x+realDt*.035)%1;ripple.offset.y=(ripple.offset.y+realDt*.012)%1;}
        }
        const C=SETTINGS.coneColors;
        Stealth.guards.forEach((g,i)=>{
          const cone=actors[i]?.cone; if(!cone||!cone.material?.color)return;
          const alert=g.state==='chase'||Stealth.phase==='alert', wary=g.state==='suspicious'||g.state==='search'||(g.suspicion||0)>.35;
          const target=cone.userData.tint||(cone.userData.tint=new THREE.Color(C.calm));
          target.set(alert?C.alert:wary?C.suspicious:C.calm);
          cone.material.color.lerp(target,SETTINGS.coneBlend);
        });
        updateMotes(lampTime);
      } catch(e) { if(!update.warned){update.warned=true;console.warn('visuals: graphics pass update skipped', e);} }
    }
    // Task 176: night (0) to the yacht's overcast dusk (1). shine: how much sky lies on the water (0..1).
    const nightFog={near:scene.fog.near,far:scene.fog.far}, cA=new THREE.Color(), cB=new THREE.Color();
    const blend=(target,a,b,k)=>target.copy(cA.set(a)).lerp(cB.set(b),k);
    let duskK=0, duskShine=0;
    // What the scene is when it isn't blacked out (darkLights eases from and back to these): the night, then dusk()'s blend.
    const litNow={ambient:SETTINGS.ambient,moon:SETTINGS.moon,fill:SETTINGS.fill,near:scene.fog.near,far:scene.fog.far,fog:scene.fog.color.clone(),bg:scene.background.clone()};
    function dusk(k,shine=0) {
      k=Math.max(0,Math.min(1,k));
      if(Math.abs(k-duskK)<.002&&Math.abs(shine-duskShine)<.01)return;
      const D=SETTINGS.dusk;
      if(k!==duskK) {
        blend(scene.background,SETTINGS.sky,D.sky,k);scene.fog.color.copy(scene.background);
        scene.fog.near=mix(nightFog.near,D.fogNear,k);scene.fog.far=mix(nightFog.far,D.fogFar,k);
        renderer.toneMappingExposure=mix(SETTINGS.exposure,D.exposure,k);
        blend(hemi.color,SETTINGS.ambientSky,D.ambientSky,k);blend(hemi.groundColor,SETTINGS.ambientGround,D.ambientGround,k);
        hemi.intensity=mix(SETTINGS.ambient,D.ambient,k);
        blend(sun.color,SETTINGS.moonColor,D.keyColor,k);sun.intensity=mix(SETTINGS.moon,D.key,k);
        blend(fill.color,SETTINGS.fillColor,D.fillColor,k);fill.intensity=mix(SETTINGS.fill,D.fill,k);
        blend(rain.material.color,0xa8c6e8,D.rain,k);rain.material.opacity=mix(SETTINGS.rainOpacity,D.rainOpacity,k);
        if(waterMat){blend(waterMat.color,SETTINGS.water.color,D.water,k);blend(waterMat.emissive,SETTINGS.water.emissive,D.waterEmissive,k);}
        Object.assign(litNow,{ambient:hemi.intensity,moon:sun.intensity,fill:fill.intensity,near:scene.fog.near,far:scene.fog.far});
        litNow.fog.copy(scene.fog.color);litNow.bg.copy(scene.background);   // darkLights (later this frame) darkens these if it's dark
      }
      if(waterMat&&waterMat.envMap)waterMat.reflectivity=D.waterShine*shine;
      duskK=k;duskShine=shine;
    }
    return {character,update,render,addOccluders,observeBarks,setBlackout,dusk,settings:SETTINGS,gear:{kits:KITS,geos:gearGeos,cut:gearCut},get ripple(){return ripple;},
      get blackout(){return dark;}, get duskK(){return duskK;}, get lit(){return litNow;}, get glowCount(){return glowSet.size;},
      get hand(){return handOn?tossHand:null;},   // task 157: his throwing hand (world), while a toss is posed
      get warm(){return {...warm.stats,live:warm.live,held:warm.held,queued:warm.queue.length,texturesWaiting:warm.textures.length};},   // launch polish: the staged GPU warm-up
      get silhouetteCount(){return silhouetteCount;}, get windowEnabled(){return !!windowUniforms.seeEnabled.value;}};
  }
  return {create,SETTINGS};
}());
