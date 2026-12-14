// Task 180: Luke's sprite pack in the 3D game (assets/sprites_luke/SPRITES.md is the guide).
//
// Render only. Nothing here writes gameplay state: every frame is chosen by reading what
// index.html, stealth.js, combat.js and sack.js already decided, and the old low-poly models
// stay alive underneath (PortGfx.sprites off, key G, or #sprites=off shows them again).
//
// How a sprite stands in the 3D world
//   One quad per character, turned to the camera about the vertical axis only, so it sorts
//   against walls, crates and other sprites through the ordinary depth buffer. The overhead
//   camera looks down ~48 degrees, which would squash an upright quad, so the part of the
//   cell above the feet anchor is drawn taller by 1 / cos(elevation) and the part below it
//   (the near boot, a body lying down, blood, swing arcs) is folded flat onto the deck toward
//   the camera, longer by 1 / sin(elevation). On screen the two meet in a straight line and
//   the cell is exactly square: one sheet pixel per screen pixel at 1600 wide (the pack is
//   the sheets at half size, so that is Luke's art at 0.5, nearest neighbour). In first
//   person the quad is simply upright with the cell's baseline row on the deck.
//
// Task 181: from flat card to relief (Jamie: "obviously 2D ... how do we make these 2D things into 3D?")
//   * THICKNESS. Each frame is a mesh cut to its own silhouette (plus the one-pixel outline ring):
//     the front face stays exactly the old quad's pixels, and its edges are extruded a few pixels
//     back along the deck, bevelled, with a dark far rim. From the overhead camera that shows as
//     the tops of the hat, the shoulders and the sack; in first person as edges as he passes.
//     Meshes are built from the sheet's alpha the first time a cell is shown and kept.
//   * LIGHT. tools/pack_sprites.py estimates a normal and a height for every pixel (the relief
//     sheet). The material is a MeshStandardMaterial with map + normalMap: every lamp, floodlight,
//     RUDOLF and the dusk key light shade the figure by that normal (in the camera's frame, which
//     is the frame the art is drawn in), wrap a little round its edges, and are shadowed by the
//     figure's own height. Light baked into the art (muzzle flashes, swing arcs, RUDOLF's lens)
//     stays lit. The shadow the moon / dusk key casts is the frame's own shape, turned to face
//     the light so it is never edge-on; the soft ellipse fades as that shadow strengthens.
//   * EIGHT WAYS. The facing is picked in 45 degree bins with hysteresis: Luke's four rows, the
//     two side-on bins on the nearest of them, and two DRAFT rows (straight toward, straight
//     away) synthesised by the pack tool until Luke draws them (docs/ASK_LUKE_SPRITES.md).
//   Switches for a look: #relief=off, #normals=off, #dirs=4 (or PortSprites.SETTINGS).
//
// The animation player (the guide's section 4, with its state priority) and the facing-row
// picker (section 3) are below; gameplay moments are read off frame index changes
// (onFrame), never off timers.
window.PortSprites = (function () {
  'use strict';
  const SETTINGS = {
    // A 448 px cell is 224 px of the 1600 x 900 frame, whose 900 px show 11.5 tiles (camera.js viewHeight).
    cellTiles: 224 / (900 / 11.5),
    fpCell: 3.9,                 // tiles: a cell's side in first person (the figures stand ~1.75 tall)
    scale: {santa: 1, mercenary: 1, deck_hand: 1, guard_dog: 1, yachtmaster: 1},   // per character, on top of the pack's 0.5
    // The feet anchor in the 448 cell (the guide: about 224, 330; tuned by eye per character), and
    // the row that stands on the deck in first person.
    anchor: {santa: [224, 332], mercenary: [224, 330], deck_hand: [224, 336], guard_dog: [224, 316], yachtmaster: [224, 336]},
    baseline: {santa: 384, mercenary: 378, deck_hand: 390, guard_dog: 368, yachtmaster: 390},
    lift: .05,                   // tiles: the folded part's height over the deck (clear of cones and rings)
    shadow: {santa: [.46, .4], mercenary: [.42, .36], deck_hand: [.42, .36], guard_dog: [.5, .32], yachtmaster: [.48, .4], item: [.3, .24], opacity: .55},
    // (rim: a moon-coloured edge light; 0 = off. Tried at .42: it read as a pale halo, the dark outline alone sits better.)
    // Lighting: sprites take the scene's lights as the deck under them does (normal mostly up),
    // plus a floor of their own colour so the baked shading still reads at night. In the
    // Rudolph Protocol's dark the floor goes, so only the nose lights them.
    // Task 181: floor is how much of the art shows unlit; normal scales the relief sheet's tilt (0 = a flat card
    // facing the camera); wrap lets a light reach a little past the edge it faces; selfShadow is the figure's own
    // height shadowing itself; baked is how bright the art's own light (flashes, arcs, the lens) stays.
    light: {floor: .36, normal: 1.15, wrap: .3, selfShadow: .7, baked: 1.1, roughness: .78, outline: 1, outlineColor: 0x07060c, flash: .09},
    // The relief mesh: depth and rim in sheet pixels, how dark the extruded wall is against the face it backs.
    relief: {on: true, depth: 5, rim: 1, wall: .62, bevel: .55},
    dirs: 8, hysteresis: 7,      // facing bins (8, or 4 for Luke's rows only) and the degrees a bin holds past its edge
    draft: true,                 // use the pack's DRAFT rows for straight toward / away
    sides: true,                 // task 202: Luke's side-on rows (6 right, 7 left) for the two side bins
    // Task 205: in first person the mercenaries are Luke's facing-the-viewer sheets (assets/sprites_luke/fp, its README): rows are
    // animations (raise, fire, hurt, knockdown). scale: his figure there is ~312 px tall against 280 on the overhead sheets.
    // raise: s for the rifle to come up; recover: s on the last fire frame; fall: when the knockdown's frames change, s;
    // wounded: under this share of his health he limps when he isn't aiming; bob: tiles a walking merc bobs (the sheets have no walk).
    // task 206: stride: tiles to one walk cycle; turnHold: degrees a facing is held past its edge (no flicker between two rows).
    fp: {on: true, scale: .9, downScale: .68, downBaseline: 360, raise: .3, recover: .14, fall: [.09, .2, .34], wounded: .4, bob: .05, step: .9, stride: 1.9, turnHold: 8},
    realShadow: {on: true, faceLight: true, ellipse: .3},
    // Lamps, floodlights and RUDOLF cast no shadow map (cost), so each figure throws its own frame's shape along the deck
    // away from the strongest lamp on it: k turns the lamp's strength there into opacity (up to max), length caps it in tiles.
    lampShadow: {on: true, k: .1, max: .6, min: .06, length: 3.2, every: 90},   // the cast shadow turns to the light; the ellipse's opacity (x) under a full-strength key
    // Cycles by distance walked (tiles per full cycle), so feet don't skate.
    stride: {sneak: 1.5, walk: 2.2, hurt: 1.1, mercenary: 1.7, deck_hand: 1.7, guard_dog: 2.3, yachtmaster: 1.9},
    idleAfter: .45,              // s standing before Santa straightens up into the idle frame
    strike: {mercenary: .14, deck_hand: .3, guard_dog: .3},   // s the fire / swing / lunge frame is held
    reel: {sway: .09, back: .22},   // task 237, tiles: a shivved guard's stagger, side to side and back off the blade, before he drops
    hop: {mercenary: 0, deck_hand: .16, guard_dog: .42, height: {guard_dog: .22}},   // tiles the lunge / swing frame carries him at Santa (look only)
    dieKneel: .45,               // s on his knees before he's down
    oneShotFps: 12,
    // Row override table (the guide's mirroring fallback): sheet -> row -> [row to draw, flipped].
    rowFix: {
      'mercenary/action': {2: [3, true]},     // the guide's known case
      'santa/walk': {0: [1, true], 3: [2, true]},   // rows 0 and 1 both walk to screen-left, 2 and 3 both away to the right (seen in game)
      'yachtmaster/taunt': {1: [0, true], 3: [2, true]},   // SPRITES.md section 8: rows 0 and 1 both face screen-right
    },
    // The Rudolph Protocol's dark: a glint where each guard's eyes are (blackout.js's own glints sit on the old models' heads).
    eyes: {head: {mercenary: 116, deck_hand: 112, guard_dog: 132}, side: {guard_dog: .36}, size: [.2, .05]},
    lightHeight: .5,             // tiles: a sprite is lit as one upright thing at this height, not up its stretched quad
    item: {scale: .5, bob: .05, bobRate: 2.2},   // pickups: half the pack's size, a small bob
    silhouette: {color: 0xd92e43, opacity: .55},
    // The Yachtmaster (task 183): seconds each beat of his sheets is held
    boss: {throwSheet: 'grenade_throw',   /* task 202: his lobs are grenades; 'bottle_throw' is the champagne version */ fire: .12, recoil: .2, release: .12, follow: .3, reach: .5, laughFps: 4, blast: [.12, .45, .7], kneel: .6},
    // Playtest 2 (02:30): "the sack swing still reads a little subtle". A trail that rides the real sack (chars3d.js
    // sackProp, the 3D figure's own one-handed helicopter whirl and smash), not an idea of where it is: a fat dark band
    // under a two-tone dithered streak, so the whirl reads as a halo over his head and the whip as one blade coming down,
    // lit or in the Rudolph dark. On the hit: a flash on the deck, two shock rings chasing out and spokes of dust.
    // life: seconds a point of the trail stays (frozen through the hitstop, so the arc hangs on the frame it lands);
    // width: [tail, head] tiles; under: the dark band's width over the streak's; ring: [seconds, tiles out] by kind.
    sackTrail: {on: true, life: .2, whip: .3, max: 48, width: [.1, .46], under: 1.65, color: 0xffc85a, core: 0xfffbe8, dark: 0x1c0f06,
      ring: {life: .42, sack: 1.9, slam: 2.9, miss: 1.4}, spokes: 10, flash: .16},
  };
  const KIND = {guard: 'mercenary', officer: 'mercenary', dockhand: 'deck_hand', steward: 'deck_hand', dog: 'guard_dog'};
  const SHEETS = {
    santa: ['walk', 'sneak', 'throw', 'candy_cane_hook', 'shotgun', 'injured_down', 'injured_down_clean', 'blast_back'],
    mercenary: ['walk', 'action'], deck_hand: ['walk', 'action'], guard_dog: ['walk', 'action'],
    yachtmaster: ['walk', 'harpoon', 'bottle_throw', 'grenade_throw', 'taunt', 'injured_down', 'blast_back'],
  };
  // The guide's animation table. Clock-driven ones (a throw, a sack swing) take their frame from
  // the gameplay clock instead of fps.
  const ANIMS = {
    walk: {sheet: 'walk', frames: [0, 1, 2, 3], fps: 8, loop: true},
    sneak: {sheet: 'sneak', frames: [0, 1, 2, 3], fps: 6, loop: true},
    throw: {sheet: 'throw', frames: [0, 1, 2, 3], fps: 12, loop: false},
    hook: {sheet: 'candy_cane_hook', frames: [0, 1, 2, 3], fps: 12, loop: false},
    shoot: {sheet: 'shotgun', frames: [0, 1, 2, 3], fps: 12, loop: false},
    hurt: {sheet: 'injured_down', frames: [0, 1], fps: 5, loop: true},
    die: {sheet: 'injured_down', frames: [2, 3], fps: 4, loop: false},
    blast: {sheet: 'blast_back', frames: [0, 1, 2, 3], fps: 8, loop: false},      // task 201: thrown on his back by an explosion (overlays.js)
    // moves the pack has no sheet for (TASKS.md 180 lists each guess)
    jab: {sheet: 'candy_cane_hook', frames: [1, 2, 3], fps: 14, loop: false},     // punch / kick
    lure: {sheet: 'throw', frames: [0, 0, 0], fps: 10, loop: false},              // the sleigh bells
  };
  // Pickup and prop art by what the game calls them.
  const ITEM_FOR = {
    coal: s => (s.amount || 1) >= 8 ? 'coal_ammo_tin' : 'coal_sack',
    cookie: () => 'gingerbread_cookie', cookies: () => 'cookie_plate', present: () => 'frag_grenade',
    dust: () => 'medkit_small', medkit: () => 'medkit_small', medic: () => 'medic_bag',
  };
  const EVIDENCE_FOR = {dossier: 'evidence_folder', magazine: 'evidence_folder', email: 'secret_documents', postit: 'secret_documents',
    photo: 'evidence_bag', drawing: 'evidence_bag'};

  // The guide's section 3: the camera's forward on the ground against the unit's facing.
  // `prev` gives a little hysteresis so a unit square-on to the camera doesn't flicker between rows.
  function facingRow(fx, fz, angle, prev) {
    const n = Math.hypot(fx, fz) || 1, cx = fx / n, cz = fz / n, ax = Math.cos(angle), az = Math.sin(angle);
    const dot = cx * ax + cz * az, cross = cx * az - cz * ax;
    let away = dot > 0, right = cross > 0;
    if (prev != null && prev >= 0) {
      if (Math.abs(dot) < .09) away = prev >= 2;
      if (Math.abs(cross) < .09) right = prev % 2 === 0;
    }
    return (away ? 2 : 0) + (right ? 0 : 1);
  }
  // Task 181: eight bins. 0 is straight away from the camera, then clockwise seen from above: away-right, right,
  // toward-right, toward, toward-left, left, away-left. `prev` holds a bin until the facing is `hold` degrees past its edge.
  function facingBin(fx, fz, angle, prev, hold = 7) {
    const n = Math.hypot(fx, fz) || 1, cx = fx / n, cz = fz / n, ax = Math.cos(angle), az = Math.sin(angle);
    const deg = Math.atan2(cx * az - cz * ax, cx * ax + cz * az) * 180 / Math.PI;
    if (prev != null && prev >= 0) {
      let d = deg - prev * 45; d -= 360 * Math.round(d / 360);
      if (Math.abs(d) <= 22.5 + hold) return prev;
    }
    return ((Math.round(deg / 45) % 8) + 8) % 8;
  }
  // What each bin draws: Luke's rows 0 to 3, or the DRAFT rows 4 (toward) and 5 (away). The side-on bins (2, 6) take whichever of Luke's rows on that side is nearer (pickRow).
  const BIN_ROW = [5, 2, 0, 0, 4, 1, 1, 3];
  const BIN_NAME = ['away', 'away_right', 'right', 'toward_right', 'toward', 'toward_left', 'left', 'away_left'];
  const stepOf = (k, marks) => { let i = 0; while (i < marks.length && k >= marks[i]) i++; return i; };

  function create(THREE, scene, opts) {
    const {player, santa, actors, combat, sack, world, level, def, visuals, renderer, levelController, flags} = opts;
    const pack = window.SpritePack, S = SETTINGS, count = v => Array.isArray(v) ? v.length : v;
    const guards = Stealth.guards;
    const listeners = [];
    const stats = {drawn: 0, rows: [0, 0, 0, 0, 0, 0, 0, 0], frames: 0, meshes: 0, meshMs: 0};
    for (const [name, apply] of [['relief', v => { S.relief.on = v !== 'off'; }], ['normals', v => { if (v === 'off') { S.light.normal = 0; S.light.selfShadow = 0; } }], ['dirs', v => { S.dirs = v === '4' ? 4 : 8; }]]) {
      const q = new URLSearchParams(location.hash.slice(1)).get(name) ?? new URLSearchParams(location.search).get(name);
      if (q != null) apply(String(q).toLowerCase());
    }
    let time = 0, enabled = false, fold = true, cosE = 1, sinE = 0, yaw = 0, ppt = 78, bufW = 1600, bufH = 900, sun = null;
    const RI = pack.reliefInfo;
    const fwd = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3(), v = new THREE.Vector3(), v2 = new THREE.Vector3();

    // ---- textures: one per sheet, cloned per sprite (clones share the upload) so each has its own frame
    const baseTex = new Map();
    const blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1); blank.needsUpdate = true;
    function sheetTexture(key) {
      let t = baseTex.get(key);
      if (t) return t;
      const s = pack.sheet(key);
      if (!s || !s.ready) return null;
      t = new THREE.Texture(s.image);
      t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; t.colorSpace = THREE.SRGBColorSpace;
      t.needsUpdate = true; baseTex.set(key, t);
      return t;
    }

    // The relief sheet of a sheet (shared, never cloned: it is read with the colour map's own UV).
    const flatRelief = new THREE.DataTexture(new Uint8Array([128, 128, 0, 255]), 1, 1); flatRelief.needsUpdate = true;
    const reliefTex = new Map();
    function reliefTexture(key) {
      let t = reliefTex.get(key);
      if (t) return t;
      const s = pack.relief(key);
      if (!s || !s.ready) return flatRelief;
      t = new THREE.Texture(s.image);
      t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; t.colorSpace = THREE.NoColorSpace;
      t.needsUpdate = true; reliefTex.set(key, t);
      return t;
    }

    // ---- the shape, in the vertex shader. A mesh's position is (x across the cell, -0.5 to 0.5; y up the cell, 0 to 1;
    // z: 0 on the face, -1 at the back of the extrusion). spCell: the anchor row and the first-person baseline row
    // (both as a fraction of the cell's height, from the top), the depth in cell heights, and a lean (x per unit height).
    const SHAPE = `
      uniform vec4 spFold;   // x: 1 = folded for the overhead camera; y: 1 / cos(elevation); z: 1 / sin(elevation)
      uniform vec4 spCell;
      vec3 spShape(vec3 p) {
        float up = p.y - (1.0 - spCell.x), back = -p.z * spCell.z, y, z;
        if (spFold.x > 0.5) {
          if (up >= 0.0) { y = up * spFold.y; z = -back; }      // above the feet: upright, taller by 1 / cos
          else { y = 0.0; z = -up * spFold.z; }                 // below them: flat on the deck toward the camera
        } else { y = p.y - 1.0 + spCell.y; z = -back; }
        return vec3(p.x + y * spCell.w, y, z);
      }
`;
    const shared = {
      spFold: {value: new THREE.Vector4(1, 1, 1, 0)}, spFloor: {value: S.light.floor},
      spOutline: {value: new THREE.Vector4(0, 0, 0, 1)},
      spRel: {value: new THREE.Vector4(S.light.normal, S.light.wrap, S.relief.wall, 1)},      // normal strength, wrap, wall shade, where the far rim starts
      spRel2: {value: new THREE.Vector4(S.light.selfShadow, RI.height_max, S.light.baked, S.relief.bevel)},
      spSun: {value: new THREE.Vector2(1, 0)},   // the shadow pass: the card turned from the camera to the light (cos, sin)
      spMark: {value: 1},          // alpha written for the post pass: < 1 marks a sprite pixel (post.js)
      spCut: {value: new THREE.Vector4(0, 0, 1, 0)}, spCut2: {value: new THREE.Vector4(1, .35, 2.6, 1)},
    };
    // ---- the material: MeshStandardMaterial (map + normalMap; the scene's lights, fog and shadow pass for free) with the sprite's needs patched in
    function spriteMaterial() {
      const m = new THREE.MeshStandardMaterial({map: blank, normalMap: flatRelief, alphaTest: .5, side: THREE.DoubleSide, roughness: S.light.roughness, metalness: 0});
      // a sprite's visible pixels mark the stencil (scenery clears it, visuals.js), so Santa's see-through
      // silhouette shows behind walls but never over another sprite standing in front of him
      Object.assign(m, {stencilWrite: true, stencilRef: 1, stencilFunc: THREE.AlwaysStencilFunc, stencilZPass: THREE.ReplaceStencilOp});
      const u = m.userData.u = {spTexel: {value: new THREE.Vector2(1, 1)}, spFlip: {value: 1}, spFlash: {value: new THREE.Vector4(1, 1, 1, 0)},
        spCutOn: {value: 0}, spGlow: {value: 0}, spCell: {value: new THREE.Vector4(.74, .86, 0, 0)}, spRelief: {value: flatRelief}};
      m.onBeforeCompile = shader => {
        const fs = shader.fragmentShader, vs = shader.vertexShader;
        const need = ['#include <map_fragment>', '#include <normal_fragment_maps>', '#include <emissivemap_fragment>', '#include <opaque_fragment>', '#include <dithering_fragment>', '#include <lights_physical_pars_fragment>'];
        const lights = THREE.ShaderChunk.lights_physical_pars_fragment, dot = 'float dotNL = saturate( dot( geometryNormal, directLight.direction ) );';
        if (need.some(n => !fs.includes(n)) || !vs.includes('#include <project_vertex>') || !vs.includes('#include <begin_vertex>') || !lights.includes(dot)) {
          console.warn('sprites: shader chunks changed, plain material'); m.userData.plain = true; return; }
        Object.assign(shader.uniforms, shared, u);
        shader.vertexShader = 'attribute vec3 aN;\nvarying float vSpY;\nvarying vec4 vSpWall;\nvarying float vSpBack;\n' + SHAPE + vs
          .replace('#include <begin_vertex>', 'vec3 transformed = spShape(position);')
          .replace('#include <project_vertex>', `#include <project_vertex>
            vSpY = (modelMatrix * vec4(transformed, 1.0)).y;
            { vec3 spWn = mat3(viewMatrix) * (mat3(modelMatrix) * vec3(aN.xy, 0.0));   // a wall faces out of the silhouette, in the world
              vSpWall = vec4(dot(spWn, spWn) > 1e-8 ? normalize(spWn) : vec3(0.0, 0.0, 1.0), aN.z); vSpBack = -position.z; }`);
        shader.fragmentShader = `
          uniform float spFloor, spFlip, spMark, spCutOn, spGlow;
          uniform vec4 spOutline, spFlash, spCut, spCut2, spRel, spRel2; uniform vec2 spTexel;
          uniform sampler2D spRelief;
          varying float vSpY; varying vec4 vSpWall; varying float vSpBack;
          vec3 spN = vec3(0.0, 0.0, 1.0); vec2 spUv = vec2(0.0); float spH = 0.0, spBaked = 0.0, spFace = 1.0;
          float spHeight(vec2 uv) { return mod(floor(texture2D(spRelief, uv).b * 255.0 + 0.5), 128.0) / 127.0 * spRel2.y; }
          // A light on the figure: wrapped a little past the edge, and shadowed by the figure's own height on the way to it.
          float spLight(vec3 n, vec3 l) {
            // the figure is a body, not a card: a light behind it still reaches the side that faces it
            l = normalize(vec3(l.xy, max(l.z, 0.3)));
            float d = clamp((dot(n, l) + spRel.y) / (1.0 + spRel.y), 0.0, 1.0);
            if (d > 0.0 && spRel2.x > 0.0 && spFace > 0.5) {
              vec2 dir = vec2(l.x * spFlip, l.y); float len = length(dir);
              if (len > 0.08) {
                dir /= len; float rise = max(l.z, 0.0) / len, occ = 0.0;
                for (int i = 1; i <= 5; i++) { float t = float(i) * 1.6; occ = max(occ, spHeight(spUv + dir * t * spTexel) - spH - rise * t); }
                d *= 1.0 - spRel2.x * clamp(occ * 0.55, 0.0, 1.0);
              }
            }
            return d;
          }
        ` + fs.replace('#include <lights_physical_pars_fragment>', lights.replace(dot, 'float dotNL = dot( directLight.color, vec3( 1.0 ) ) > 0.003 ? spLight( geometryNormal, directLight.direction ) : 0.0;   // (a lamp out of range costs nothing)'))
          .replace('#include <map_fragment>', `
          // a prop in Santa's see-through window is cut down like the scenery round it (visuals.js cutaway)
          if (spCutOn > 0.5 && spCut.w > 0.5) {
            float spFade = 1.0 - smoothstep(max(0.0, spCut.z - spCut2.x), spCut.z, distance(gl_FragCoord.xy, spCut.xy));
            if (spFade > 0.0 && vSpY / spCut2.w > mix(spCut2.z, spCut2.y, spFade)) discard;
          }
          #include <map_fragment>
          {
            vec4 rl = texture2D(spRelief, vMapUv);
            float bb = floor(rl.b * 255.0 + 0.5);
            vec2 nxy = rl.rg * 2.0 - 1.0;
            float nz = sqrt(max(0.0, 1.0 - dot(nxy, nxy)));
            spN = normalize(vec3(nxy.x * spFlip * spRel.x, nxy.y * spRel.x, max(nz, 0.05)));
            spUv = vMapUv; spH = mod(bb, 128.0) / 127.0 * spRel2.y; spBaked = step(127.5, bb);
            if (vSpWall.w < 0.99) {
              // the extruded edge: the face's own colour, darker; ink where the art has none and along the far rim
              if (diffuseColor.a < 0.5 || vSpBack > spRel.w) diffuseColor = vec4(spOutline.rgb, 1.0);
              else diffuseColor = vec4(diffuseColor.rgb * spRel.z, 1.0);
              spN = normalize(mix(vSpWall.xyz, vec3(0.0, 0.0, 1.0), vSpWall.w * spRel2.w)); spBaked = 0.0; spFace = 0.0;
            } else if (diffuseColor.a < 0.5) {
              // one dark pixel round the silhouette, so the art sits on a dark deck
              float l = texture2D(map, vMapUv - vec2(spTexel.x, 0.0)).a, r = texture2D(map, vMapUv + vec2(spTexel.x, 0.0)).a;
              float t = texture2D(map, vMapUv + vec2(0.0, spTexel.y)).a, b = texture2D(map, vMapUv - vec2(0.0, spTexel.y)).a;
              if (spOutline.a > 0.5 && max(max(l, r), max(t, b)) > 0.5) { diffuseColor = vec4(spOutline.rgb, 1.0); spN = vec3(0.0, 0.0, 1.0); spBaked = 0.0; }
            }
          }
        `).replace('#include <normal_fragment_maps>', 'normal = spN;')
          .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          totalEmissiveRadiance += diffuseColor.rgb * (spFloor + spGlow + spBaked * spRel2.z);`)
          .replace('#include <opaque_fragment>', 'outgoingLight = mix(outgoingLight, spFlash.rgb, spFlash.a);\n#include <opaque_fragment>')
          .replace('#include <dithering_fragment>', '#include <dithering_fragment>\n gl_FragColor.a = spMark;');
      };
      m.customProgramCacheKey = () => 'luke-sprite-v2';
      return m;
    }
    // The shadow pass: the same shape, turned about the feet to face the light, so the moon and the dusk key cast the
    // frame's own outline whatever way the camera looks.
    function depthMaterial(u) {
      const m = new THREE.MeshDepthMaterial({depthPacking: THREE.RGBADepthPacking, map: blank, alphaTest: .5, side: THREE.DoubleSide});
      m.onBeforeCompile = shader => {
        const vs = shader.vertexShader;
        if (!vs.includes('#include <project_vertex>') || !vs.includes('#include <begin_vertex>')) return;
        Object.assign(shader.uniforms, {spFold: shared.spFold, spSun: shared.spSun, spCell: u.spCell});
        shader.vertexShader = 'uniform vec2 spSun;\n' + SHAPE + vs.replace('#include <begin_vertex>', 'vec3 transformed = spShape(position);')
          .replace('#include <project_vertex>', `vec4 mvPosition = vec4(transformed, 1.0);
            { vec4 spW = modelMatrix * mvPosition; vec3 spO = modelMatrix[3].xyz, spD = spW.xyz - spO;
              spW.xyz = spO + vec3(spSun.x * spD.x + spSun.y * spD.z, spD.y, spSun.x * spD.z - spSun.y * spD.x);
              mvPosition = viewMatrix * spW; }
            gl_Position = projectionMatrix * mvPosition;`);
      };
      m.customProgramCacheKey = () => 'luke-sprite-depth-v1';
      return m;
    }
    // A flat, unlit copy of a sprite's frame in one colour (Santa's see-through silhouette, flourish.js's afterimages and smears).
    function flatMaterial(o = {}) {
      return new THREE.ShaderMaterial({
        uniforms: {map: {value: blank}, uvT: {value: new THREE.Matrix3()}, color: {value: new THREE.Color(o.color ?? 0xffffff)}, opacity: {value: o.opacity ?? 1},
          spFold: shared.spFold, spCell: {value: new THREE.Vector4(.74, .86, 0, 0)}},
        vertexShader: SHAPE + 'uniform mat3 uvT; varying vec2 vUv; void main(){ vUv = (uvT * vec3(uv, 1.0)).xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(spShape(position), 1.0); }',
        fragmentShader: 'uniform sampler2D map; uniform vec3 color; uniform float opacity; varying vec2 vUv; void main(){ if (texture2D(map, vUv).a < 0.5) discard; gl_FragColor = vec4(color, opacity); }',
        transparent: true, depthWrite: false, side: THREE.DoubleSide, ...(o.material || {}),
      });
    }
    // Put a flat copy (mesh + flatMaterial) where sprite b is, showing b's frame as it is now.
    function copyFrame(mesh, mat, b) {
      const t = b.mat.map; if (!t || t === blank) return false;
      t.updateMatrix();
      mesh.geometry = b.mesh.geometry;
      mat.uniforms.map.value = t; mat.uniforms.uvT.value.copy(t.matrix); mat.uniforms.spCell.value.copy(b.u.spCell.value);
      mesh.position.copy(b.mesh.position); mesh.rotation.copy(b.mesh.rotation); mesh.scale.copy(b.mesh.scale);
      return true;
    }

    // ---- the mesh. Until a frame's relief is built (or with the relief off) a plain card; then the frame's own outline, extruded.
    const attr = (g, pos, uv, an, idx) => {
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
      g.setAttribute('aN', new THREE.BufferAttribute(new Float32Array(an), 3));
      g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(pos.length).map((v, i) => i % 3 === 2 ? 1 : 0), 3));
      g.setIndex(new THREE.BufferAttribute(pos.length / 3 > 65535 ? new Uint32Array(idx) : new Uint16Array(idx), 1));
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, .65, .3), 1.75);   // the shader shapes it: generous, fixed
      return g;
    };
    const card = attr(new THREE.BufferGeometry(), [-.5, 1, 0, .5, 1, 0, -.5, 0, 0, .5, 0, 0], [0, 1, 1, 1, 0, 0, 1, 0], [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], [0, 2, 1, 1, 2, 3]);
    card.userData = {card: true, quads: 1, walls: 0, tris: 2};
    // A sheet's alpha, read once (the pack's images are data URIs, so the canvas is not tainted).
    const alphaCache = new Map();
    function alphaOf(key, src) {   // src: a sheet that isn't in the pack ({image, w, h, ready}: task 186's tween sheets)
      let A = alphaCache.get(key);
      if (A !== undefined) return A;
      const s = src || pack.sheet(key);
      if (!s || !s.ready) return null;
      try {
        const cv = document.createElement('canvas'); cv.width = s.w; cv.height = s.h;
        const c = cv.getContext('2d', {willReadFrequently: true}); c.drawImage(s.image, 0, 0);
        const d = c.getImageData(0, 0, s.w, s.h).data, a = new Uint8Array(s.w * s.h);
        for (let i = 0; i < a.length; i++) a[i] = d[i * 4 + 3] > 127 ? 1 : 0;
        A = {a, w: s.w, h: s.h};
      } catch (e) { console.warn('sprites: no alpha for ' + key, e); A = null; }
      alphaCache.set(key, A);
      return A;
    }
    const reliefGeos = new Map();
    // The relief mesh of one rect of a sheet (a character cell, an item's box).
    function reliefGeometry(key, px, py, pw, ph, src) {
      if (!S.relief.on) return card;
      const id = key + '|' + px + '|' + py + '|' + pw + '|' + ph;
      let g = reliefGeos.get(id);
      if (g) return g;
      const A = alphaOf(key, src);
      if (!A) return card;
      const t0 = performance.now();
      // D: the frame's solid pixels and the one-pixel ring round them that the outline is drawn in
      const M = new Uint8Array(pw * ph), D = new Uint8Array(pw * ph);
      for (let y = 0; y < ph; y++) for (let x = 0; x < pw; x++) M[y * pw + x] = A.a[(py + y) * A.w + px + x];
      for (let y = 0; y < ph; y++) for (let x = 0; x < pw; x++) {
        const i = y * pw + x;
        D[i] = M[i] || (x > 0 && M[i - 1]) || (x < pw - 1 && M[i + 1]) || (y > 0 && M[i - pw]) || (y < ph - 1 && M[i + pw]) ? 1 : 0;
      }
      const pos = [], uv = [], an = [], idx = [];
      const vert = (x, y, z, u, v, nx, ny, f) => { pos.push(x / pw - .5, 1 - y / ph, z); uv.push(u / pw, 1 - v / ph); an.push(nx, ny, f); return pos.length / 3 - 1; };
      const tri4 = (a, b, c, d) => idx.push(a, c, b, b, c, d);
      let quads = 0, walls = 0;
      // the face: greedy rectangles (runs along a row, grown down while the next row has the same run)
      let open = new Map();
      for (let y = 0; y <= ph; y++) {
        const next = new Map();
        if (y < ph) for (let x = 0; x < pw; x++) {
          if (!D[y * pw + x]) continue;
          const x0 = x; while (x < pw && D[y * pw + x]) x++;
          const k = x0 * 4096 + x;
          next.set(k, open.has(k) ? open.get(k) : y); open.delete(k);
        }
        for (const [k, y0] of open) {
          const x0 = Math.floor(k / 4096), x1 = k % 4096;
          tri4(vert(x0, y0, 0, x0, y0, 0, 0, 1), vert(x1, y0, 0, x1, y0, 0, 0, 1), vert(x0, y, 0, x0, y, 0, 0, 1), vert(x1, y, 0, x1, y, 0, 0, 1)); quads++;
        }
        open = next;
      }
      // the walls: every edge of D that faces up, left or right, extruded back (z -1), coloured by the pixel just inside the ring
      const IN = 2;   // the art has its own ink at the edge: take the colour from a little further in
      const at = (x, y) => x >= 0 && y >= 0 && x < pw && y < ph && D[y * pw + x];
      for (let y = 0; y < ph; y++) for (let x = 0; x < pw; x++) {          // tops
        if (!at(x, y) || at(x, y - 1)) continue;
        const x0 = x; while (x < pw && at(x, y) && !at(x, y - 1)) x++;
        const v = y + 1.5 + IN;
        tri4(vert(x0, y, 0, x0, v, 0, 1, 1), vert(x, y, 0, x, v, 0, 1, 1), vert(x0, y, -1, x0, v, 0, 1, 0), vert(x, y, -1, x, v, 0, 1, 0)); walls++; x--;
      }
      for (const side of [-1, 1]) for (let x = 0; x < pw; x++) for (let y = 0; y < ph; y++) {   // lefts, rights
        if (!at(x, y) || at(x + side, y)) continue;
        const y0 = y; while (y < ph && at(x, y) && !at(x + side, y)) y++;
        const ex = side < 0 ? x : x + 1, u = side < 0 ? x + 1.5 + IN : x - .5 - IN;
        tri4(vert(ex, y0, 0, u, y0, side, 0, 1), vert(ex, y, 0, u, y, side, 0, 1), vert(ex, y0, -1, u, y0, side, 0, 0), vert(ex, y, -1, u, y, side, 0, 0)); walls++; y--;
      }
      g = attr(new THREE.BufferGeometry(), pos, uv, an, idx);
      g.userData = {key, quads, walls, tris: idx.length / 3};
      reliefGeos.set(id, g);
      stats.meshes++; stats.meshMs += performance.now() - t0;
      return g;
    }

    // ---- the soft ellipse under every sprite (the sheets have no shadows baked in)
    const blobTex = (() => {
      const cv = document.createElement('canvas'); cv.width = cv.height = 32; const c = cv.getContext('2d');
      const g = c.createRadialGradient(16, 16, 0, 16, 16, 16); g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(.55, 'rgba(0,0,0,.6)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g; c.fillRect(0, 0, 32, 32);
      const t = new THREE.CanvasTexture(cv); t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; return t;
    })();
    const blobMat = new THREE.MeshBasicMaterial({color: 0x03050a, map: blobTex, transparent: true, opacity: S.shadow.opacity, depthWrite: false});
    const blobGeo = new THREE.PlaneGeometry(2, 2); blobGeo.rotateX(-Math.PI / 2);
    function blob(size) {
      const m = new THREE.Mesh(blobGeo, blobMat); m.renderOrder = 1; m.visible = false; m.name = 'sprite-shadow';
      m.userData.size = size; scene.add(m); return m;
    }

    // ---- the shadow a lamp throws: the frame's own shape, turned to face the lamp and projected from it onto the deck
    function lampShadowMaterial() {
      return new THREE.ShaderMaterial({
        uniforms: {map: {value: blank}, uvT: {value: new THREE.Matrix3()}, spFold: shared.spFold, spCell: {value: new THREE.Vector4(.74, .86, 0, 0)},
          spLamp: {value: new THREE.Vector4(0, 2, 0, 0)}, spLen: {value: S.lampShadow.length}, color: {value: new THREE.Color(S.light.outlineColor)}},
        vertexShader: SHAPE + `uniform mat3 uvT; uniform vec4 spLamp; uniform float spLen; varying vec2 vUv; varying float vFade;
          void main(){
            vUv = (uvT * vec3(uv, 1.0)).xy;
            vec3 p = spShape(position); p.z = 0.0;                         // the upright figure, as a card facing the lamp
            vec4 w = modelMatrix * vec4(p, 1.0); vec3 feet = modelMatrix[3].xyz;
            float t = min(spLamp.y / max(spLamp.y - w.y, 0.2), 6.0);         // along the ray from the lamp through this point, to the deck
            vec2 d = spLamp.xz + (w.xz - spLamp.xz) * t - feet.xz; float l = length(d);
            if (l > spLen) d *= spLen / l;
            vFade = 1.0 - min(l, spLen) / spLen;
            gl_Position = projectionMatrix * viewMatrix * vec4(feet.x + d.x, feet.y, feet.z + d.y, 1.0);
          }`,
        fragmentShader: `uniform sampler2D map; uniform vec3 color; uniform vec4 spLamp; varying vec2 vUv; varying float vFade;
          void main(){ if (texture2D(map, vUv).a < 0.5) discard; gl_FragColor = vec4(color, spLamp.w * (0.25 + 0.75 * vFade)); }`,
        transparent: true, depthWrite: false, side: THREE.DoubleSide,
      });
    }
    let lamps = [], lampsAt = -1e9;
    const lampPos = new THREE.Vector3(), lampDir = new THREE.Vector3();
    // The strongest lamp on a point of the deck: {x, y, z, s} (s: its strength there), or null.
    function lampOn(x, z) {
      let best = null, bs = 0;
      for (const L of lamps) {
        if (!L.visible || !(L.intensity > 0) || !L.parent) continue;
        L.getWorldPosition(lampPos);
        const dx = x - lampPos.x, dz = z - lampPos.z, dy = .9 - lampPos.y, d2 = dx * dx + dz * dz + dy * dy, d = Math.sqrt(d2);
        if (L.distance > 0 && d > L.distance) continue;
        if (L.isSpotLight) { L.target.getWorldPosition(lampDir).sub(lampPos).normalize(); if ((dx * lampDir.x + dy * lampDir.y + dz * lampDir.z) / d < Math.cos(L.angle)) continue; }
        const c = L.color, s = L.intensity * Math.max(c.r, c.g, c.b) / (d2 + 1) * (L.distance > 0 ? 1 - d / L.distance : 1);
        if (s > bs) { bs = s; best = {x: lampPos.x, y: Math.max(.5, lampPos.y), z: lampPos.z, s}; }
      }
      return best;
    }
    function castFrom(b, x, y, z, k) {
      const c = b.cast, LS = S.lampShadow;
      if (!c) return;
      const lamp = LS.on && b.mat.map !== blank ? lampOn(x, z) : null, a = lamp ? Math.min(LS.max, lamp.s * LS.k) : 0;
      c.visible = a > LS.min;
      if (!c.visible) return;
      const t = b.mat.map; t.updateMatrix();
      const u = c.material.uniforms, size = (fold ? S.cellTiles : S.fpCell) * (S.scale[b.kind] || 1) * k;
      u.map.value = t; u.uvT.value.copy(t.matrix); u.spCell.value.copy(b.u.spCell.value); u.spCell.value.w = 0;
      u.spLamp.value.set(lamp.x, lamp.y, lamp.z, a); u.spLen.value = LS.length;
      c.position.set(x, y + .034, z); c.rotation.y = Math.atan2(lamp.x - x, lamp.z - z);
      c.scale.set(size * (b.flip ? -1 : 1), size, size);
      stats.lampShadows++;
    }

    // ---- a billboard: a mesh, its material, its shadow, and the frame it shows
    const all = [];
    function billboard(kind, anchor, baseline, cellW = 448, cellH = 448) {
      const mat = spriteMaterial();
      const mesh = new THREE.Mesh(card, mat);
      mat.userData.u.spCell.value.set(anchor[1] / cellH, baseline / cellH, 0, 0);
      mesh.customDepthMaterial = depthMaterial(mat.userData.u);
      mesh.castShadow = kind !== 'item'; mesh.receiveShadow = false; mesh.visible = false; mesh.name = 'sprite-' + kind;   // culled off screen like anything else
      mesh.userData.sprite = true;
      scene.add(mesh);
      const b = {kind, mesh, mat, u: mat.userData.u, shadow: blob(S.shadow[kind] || S.shadow.item), tex: new Map(), sheet: '', col: -1, row: -1, flip: false,
        w: 1, h: 1, flash: 0, view: '', lean: 0,
        pose: {sx: 1, sy: 1, lean: 0, ox: 0, oz: 0}, cast: null};   // pose: squash, stretch, lean and a lunge, set from outside (flourish.js: the swing)
      if (kind !== 'item') {
        b.cast = new THREE.Mesh(card, lampShadowMaterial()); b.cast.visible = false; b.cast.frustumCulled = false; b.cast.renderOrder = 1; b.cast.name = 'sprite-lamp-shadow';
        scene.add(b.cast);
      }
      all.push(b);
      return b;
    }
    // Show sheet / col / row (after the row override table). Rows 4 and 5 are the DRAFT rows (toward, away): drawn from the
    // pack's synthesised sheet, or from Luke's nearest row if that isn't in. false if the sheet isn't in yet.
    function setFrame(b, key, col, row) {
      let flip = false, src = key, srow = row;
      // Task 202: rows 6 (right) and 7 (left) are Luke's side-on rows, in the sheet itself; a sheet without them shows the nearer diagonal
      if (row >= 6) { const s8 = pack.sheet(key); if (!s8 || count(s8.rows) < 8) srow = row = row - 6; }
      else if (row >= 4 && !key.startsWith('fp/')) {   // (the first-person walk sheets have eight rows of their own)
        const d = S.draft && pack.draft(key);
        if (d && d.ready) { src = key + '@draft'; srow = row - 4; } else srow = row = row === 4 ? 0 : 2;
      }
      if (src === key) { const fix = S.rowFix[key] && S.rowFix[key][srow]; if (fix) { srow = fix[0]; flip = !!fix[1]; } }
      const s = pack.sheet(src), base = sheetTexture(src);
      if (!base) return false;
      let t = b.tex.get(src);
      if (!t) { t = base.clone(); t.needsUpdate = true; b.tex.set(src, t); }
      const cols = count(s.cols), rows = count(s.rows);
      t.repeat.set(1 / cols, 1 / rows);
      t.offset.set(col / cols, 1 - (srow + 1) / rows);
      const rel = reliefTexture(src);
      if (b.mat.map !== t) { b.mat.map = t; b.mesh.customDepthMaterial.map = t; }
      if (b.u.spRelief.value !== rel) { b.u.spRelief.value = rel; b.mat.normalMap = rel; }
      b.u.spTexel.value.set(1 / s.w, 1 / s.h); b.u.spFlip.value = flip ? -1 : 1;   // a mirrored row is the mesh mirrored (place), so its normals mirror too
      b.u.spCell.value.z = S.relief.on ? S.relief.depth / s.cell[1] : 0;
      b.mesh.geometry = reliefGeometry(src, col * s.cell[0], srow * s.cell[1], s.cell[0], s.cell[1]);
      b.sheet = key; b.col = col; b.row = row; b.flip = flip; b.view = src + ':' + srow;
      return true;
    }
    // Stand it at (x, y, z), `k` times its size; in the overhead view snapped to whole screen pixels so
    // nearest-neighbour sampling doesn't shimmer as the camera glides.
    function place(b, camera, x, y, z, k = 1, squash = 1) {
      const size = (fold ? S.cellTiles : S.fpCell) * (S.scale[b.kind] || 1) * k;
      y += S.lift;   // clear of the deck, the cones and the rings (the folded part lies flat)
      x += b.pose.ox; z += b.pose.oz;
      const gait = b.gait;   // playtest 7: a walking boss's sway, lean and footfall squash (animFrame)
      if (gait) { x += right.x * gait.side; z += right.z * gait.side; squash *= gait.squash; }
      b.mesh.position.set(x, y, z);
      b.mesh.rotation.y = yaw;
      const po = b.pose;
      b.mesh.scale.set(size * b.w * (b.flip ? -1 : 1) * po.sx, size * b.h * squash * po.sy, size * b.h);
      b.u.spCell.value.w = (b.lean + po.lean + (gait ? gait.lean : 0)) * (b.flip ? -1 : 1) / po.sx;   // lean: screen pixels across per pixel up, whichever way the row is mirrored
      if (fold) {
        v.set(x, y, z).project(camera);
        const px = (v.x * .5 + .5) * bufW, py = (v.y * .5 + .5) * bufH;
        const dx = (Math.round(px) - px) / ppt, dy = (Math.round(py) - py) / ppt;
        b.mesh.position.addScaledVector(right, dx).addScaledVector(up, dy);
      }
      const sh = b.shadow, [sx, sz] = sh.userData.size;
      sh.position.set(x, .021, z); sh.scale.set(sx * k, 1, sz * k);
    }
    function flashOf(b, realDt) {
      b.flash = Math.max(0, b.flash - realDt);
      b.u.spFlash.value.w = b.flash > 0 ? 1 : 0;
    }

    // ---- frame events: fire(who, kind, column name) whenever the frame index changes
    function fire(who, kind, sheet, col) {
      const s = pack.sheet(sheet), name = s && Array.isArray(s.cols) ? s.cols[col] : String(col);
      for (const fn of listeners) try { fn(name, who, kind, sheet); } catch (e) { console.error('sprites onFrame', e); }
    }

    // The row a unit facing `angle` shows (st: its animation state, which keeps the bin for the hysteresis).
    function pickRow(st, angle) {
      if (S.dirs !== 8) { st.bin = -1; return facingRow(fwd.x, fwd.z, angle, st.row >= 0 && st.row < 4 ? st.row : -1); }
      st.bin = facingBin(fwd.x, fwd.z, angle, st.bin, S.hysteresis);
      // side-on: no row of its own, so whichever of Luke's rows on that side he is nearer (held, as his four rows always were)
      if (st.bin === 2 || st.bin === 6) {
        if (S.sides && pack.manifest && pack.manifest.rows.length >= 8) return st.bin === 2 ? 6 : 7;   // task 202: Luke's own side-on rows
        return facingRow(fwd.x, fwd.z, angle, st.row >= 0 && st.row < 4 ? st.row : -1);
      }
      return BIN_ROW[st.bin];
    }

    // ---- Santa
    let oldGhosts = null;
    const kindReady = kind => SHEETS[kind].every(a => { const s = pack.sheet(kind + '/' + a); return s && s.ready; });
    const sb = billboard('santa', S.anchor.santa, S.baseline.santa);
    const SA = {x: NaN, y: NaN, dist: 0, idle: 9, gait: 'sneak', shot: null, wasHeld: false, dieT: 0, row: -1, lockRow: -1, bin: -1, key: '', face: 0, lastHold: -1, cranking: 0};
    // A one-shot Santa plays himself (the hook's grab, a punch, the bells), or one another module asks for.
    function playSanta(name, o = {}) {
      const a = ANIMS[name]; if (!a) return false;
      SA.shot = {sheet: a.sheet, frames: o.frames || a.frames, fps: o.fps || a.fps || S.oneShotFps, t: 0, hold: o.hold || 0}; SA.lockRow = -1;
      return true;
    }
    const keysDown = new Set();
    window.addEventListener('keydown', e => {
      keysDown.add(e.code);
      if (e.repeat || !enabled || opts.getMode() !== 'sneak' || player.inBox || combat.held || sack.bagging || combat.swing) return;
      const can = id => !opts.moves || opts.moves.can(id, 'sneak');
      if ((e.code === 'KeyA' || e.code === 'KeyS') && can('fight')) playSanta('jab');   // a punch or a kick: the cane's short swing
      else if (e.code === 'KeyJ' && can('lure')) playSanta('lure');
      else if (e.code === 'KeyE' && can('dust') && combat.ammo.dust > 0) playSanta('throw');
    });
    window.addEventListener('keyup', e => keysDown.delete(e.code));
    window.addEventListener('blur', () => keysDown.clear());

    function santaFrame(dt, realDt, ctx, camera) {
      const A = SA, health = ctx.health;
      const moved = Number.isFinite(A.x) ? Math.hypot(player.x - A.x, player.y - A.y) : 0;
      A.x = player.x; A.y = player.y;
      const walking = dt > 0 && moved > 1e-4 && moved < 1;
      const held = combat.held, swing = combat.swing, toss = combat.throwing, bag = sack.bagging;
      if (held && !A.wasHeld) playSanta('hook');   // Q: the candy cane's hook, then he holds the man on it
      A.wasHeld = !!held;
      const injured = PortGfx.gore ? 'injured_down' : 'injured_down_clean';
      let sheet = 'walk', col = 0, lock = false, face = player.angle;
      // the hold objectives (the mast box, the winch, the Rudolph console): is the bar filling?
      const hold = levelController.holding, hp = hold ? hold.p : -1;
      A.cranking = hp > 0 && hp !== A.lastHold ? .15 : Math.max(0, A.cranking - realDt);
      A.lastHold = hp;
      // The guide's priority: die > a one-shot in progress > hurt > sneak > walk > idle.
      if (health <= 0) {
        A.dieT += realDt; A.shot = null;
        sheet = injured; col = A.dieT < S.dieKneel ? 2 : 3; lock = true;
      } else {
        A.dieT = 0;
        if (toss) { sheet = 'throw'; col = stepOf(toss.k, [.16, toss.release || .4, .72]); lock = true; A.shot = null; }
        else if (swing) {   // the sack swing (F): the cane's swing stands in; its arc lands on combat.js's hit
          sheet = 'candy_cane_hook'; col = stepOf(swing.k, [.14, swing.hitAt - .07, .88]); lock = true; A.shot = null;
        } else if (player.roll) {   // task 235: the dodge roll; no sheet of Luke's, so the sneak's four, fast, facing the dive
          const k = player.roll.t / player.roll.time; sheet = 'sneak'; col = Math.min(3, Math.floor(k * 4)); lock = true; face = player.roll.dir; A.shot = null;
        } else if (combat.shiv) {   // task 237: the shiv out of the roll. No sheet of Luke's: the cane's four again (the sack slam's stand-in), fast, the strike on combat.js's hit, facing the man
          const sv = combat.shiv; sheet = 'candy_cane_hook'; col = stepOf(sv.k, [.16, sv.hitAt - .06, .8]); lock = true; A.shot = null;
          if (sv.target) face = Math.atan2(sv.target.y - player.y, sv.target.x - player.x);
          if (!A.shiv) { A.shiv = true; A.lockRow = -1; }   // the roll's row was the dive's: pick again, towards him
        } else if (A.shot) {
          const sh = A.shot; sh.t += dt;
          const i = Math.floor(sh.t * sh.fps);
          if (i >= sh.frames.length && sh.t > sh.frames.length / sh.fps + sh.hold) A.shot = null;
          else { sheet = sh.sheet; col = sh.frames[Math.min(i, sh.frames.length - 1)]; lock = true; }
        }
        if (!lock) {
          if (bag) {   // V: no bagging sheet; he works crouched over the body (the sneak cycle)
            sheet = 'sneak'; col = Math.floor(time * 8) % 4; face = Math.atan2(bag.g.y - player.y, bag.g.x - player.x);
          } else if (held) { sheet = 'candy_cane_hook'; col = 3; }   // the man on the hook: yank_back, held
          else if (A.cranking > 0) { sheet = 'candy_cane_hook'; col = Math.floor(time * 4) % 2 ? 3 : 0; }   // hauling on a winch / a lever
          else if (keysDown.has('KeyD') && (!opts.moves || opts.moves.can('fight', 'sneak')) && !walking) { sheet = 'candy_cane_hook'; col = 0; }   // D: the block, cane at the ready
          else {
            const hurt = health <= 25;
            if (walking) { A.idle = 0; A.dist += moved; A.gait = hurt ? 'hurt' : player.running ? 'walk' : 'sneak'; }
            else A.idle += dt;
            const gait = hurt ? 'hurt' : A.gait === 'hurt' ? 'sneak' : A.gait, n = gait === 'hurt' ? 2 : 4;
            sheet = gait === 'hurt' ? injured : gait === 'walk' ? 'walk' : 'sneak';
            col = walking || A.idle < S.idleAfter ? Math.floor(A.dist / S.stride[gait] * n) % n : 0;
            if (!walking && A.idle >= S.idleAfter && !hurt) sheet = player.crouch ? 'sneak' : 'walk';   // standing: the guide's idle frame (task 235: crouched, the sneak's)
          }
        }
      }
      if (!combat.shiv) A.shiv = false;
      // one-shots lock the facing row for their duration
      if (lock) { if (A.lockRow < 0) A.lockRow = pickRow(A, face); A.row = A.lockRow; }
      else { A.lockRow = -1; A.row = pickRow(A, face); }
      const key = sheet + ':' + col;
      if (key !== A.key) { A.key = key; fire('santa', 'santa', 'santa/' + sheet, col); }
      A.face = face;
      return setFrame(sb, 'santa/' + sheet, col, A.row);
    }

    // ---- guards, dogs, deck hands: one billboard each, bound to the stealth.js guard at the same index
    const gb = guards.map((g, i) => {
      const kind = g.boss ? (opts.boss && pack.sheet('yachtmaster/walk') ? 'yachtmaster' : null) : KIND[g.type] || null;   // the Yachtmaster: his own sheets (task 183)
      if (!kind) return null;
      const b = billboard(kind, S.anchor[kind], S.baseline[kind]);
      b.a = {x: NaN, y: NaN, dist: i * .37, atk: g.attackTimer || 0, strike: 0, flinch: 0, row: -1, lockRow: -1, bin: -1, key: '', wind: 0};
      return b;
    });
    const eyeTex = (() => { const cv = document.createElement('canvas'); cv.width = 8; cv.height = 2; const c = cv.getContext('2d');
      c.fillStyle = '#fff'; c.fillRect(1, 0, 2, 2); c.fillRect(5, 0, 2, 2);
      const t = new THREE.CanvasTexture(cv); t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; return t; })();
    const eyeMat = new THREE.MeshBasicMaterial({map: eyeTex, color: 0xfff0b8, transparent: true, opacity: 0, depthWrite: false, fog: false});
    for (const b of gb) if (b && b.kind !== 'yachtmaster') {
      b.eye = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), eyeMat); b.eye.renderOrder = 3; b.eye.visible = false; b.eye.frustumCulled = false;
      b.eye.name = 'sprite-eyes'; b.eye.scale.set(S.eyes.size[0], S.eyes.size[1], 1); scene.add(b.eye);
    }
    // ---- First-person mercs: squash-and-stretch springs (a.fpTw), and the look of waves.js / doomrooms.js's tactics
    // (g.fpTactic, fpDuck, fpStrafeDir, fpAim, fpPop, fpArmor, fpFiredAt: read only). Run on game time, so a hit-stop
    // holds the squash. Scale is about the baseline row, so the feet stay on the deck.
    const FPTW = {stiff: 260, damp: 15, step: 1 / 120, maxDt: .1, sx: [.55, 1.55], sy: [.5, 1.12], lean: .4, yOff: .06,
      duckAt: .35, duckSx: .16, duckSy: .36, strafeLean: .12, leanEase: 10, bob: .06, aimSx: .06, aimSy: .05, aimGlow: .28,
      armorK: 1.0, armorSx: 1.13, armorGlow: .14, fired: 220};
    const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
    const fpRest = (tw = {}) => Object.assign(tw, {sx: 1, sy: 1, vsx: 0, vsy: 0, lean: 0, yOff: 0, vy: 0, wasOff: true, prevDuck: 0,
      armed: false, bob: 0, wide: 1});
    function fpSpring(b, g, dt, walking, down) {
      const a = b.a, tw = a.fpTw || (a.fpTw = fpRest());
      if (g.offstage || g.dormant) fpRest(tw);
      else if (tw.wasOff) {   // in he comes: tall and thin, then settles
        tw.wasOff = false;
        if (!down) Object.assign(tw, {sx: .72, sy: 1.12, vsx: 1.4, vsy: -1.2, yOff: .04});
      }
      const duck = down ? 0 : clamp(g.fpDuck || 0, 0, 1), aim = down ? 0 : clamp(g.fpAim || 0, 0, 1);
      const strafe = down ? 0 : Math.sign(g.fpStrafeDir || 0), armor = !down && !!g.fpArmor;
      // standing up out of a duck: one elastic snap per duck (a duck eased down over several frames fires once)
      if (tw.armed && !down && ((tw.prevDuck > .45 && duck < tw.prevDuck - .05) || ((g.fpPop || 0) > .7 && tw.prevDuck > FPTW.duckAt))) {
        tw.vsy += 5.4; tw.vsx -= 3.2; tw.armed = false;
      }
      if (down) tw.armed = false;
      else if (duck > FPTW.duckAt && duck >= tw.prevDuck && !((g.fpPop || 0) > .7)) tw.armed = true;
      tw.prevDuck = duck;
      const wantSx = (1 + FPTW.duckSx * duck) * (1 + FPTW.aimSx * aim), wantSy = (1 - FPTW.duckSy * duck) * (1 - FPTW.aimSy * aim);
      if (dt > 0) {
        for (let left = Math.min(dt, FPTW.maxDt); left > 1e-6; left -= FPTW.step) {   // small steps: a long frame can't blow it up
          const h = Math.min(left, FPTW.step);
          tw.vsx += ((wantSx - tw.sx) * FPTW.stiff - tw.vsx * FPTW.damp) * h; tw.sx += tw.vsx * h;
          tw.vsy += ((wantSy - tw.sy) * FPTW.stiff - tw.vsy * FPTW.damp) * h; tw.sy += tw.vsy * h;
          tw.vy += (-tw.yOff * FPTW.stiff - tw.vy * FPTW.damp) * h; tw.yOff += tw.vy * h;
          if (tw.yOff < 0) { tw.yOff = 0; tw.vy = 0; }   // never under the deck
        }
        tw.lean += (strafe * FPTW.strafeLean - tw.lean) * (1 - Math.exp(-dt * FPTW.leanEase));
        tw.bob = walking && (strafe || duck > FPTW.duckAt) ? Math.abs(Math.sin(a.dist * Math.PI / S.fp.step)) * FPTW.bob : 0;
      }
      tw.sx = clamp(tw.sx, FPTW.sx[0], FPTW.sx[1]); tw.sy = clamp(tw.sy, FPTW.sy[0], FPTW.sy[1]);
      tw.lean = clamp(tw.lean, -FPTW.lean, FPTW.lean); tw.yOff = clamp(tw.yOff, 0, FPTW.yOff);
      tw.wide = armor ? FPTW.armorSx : 1;
      if (armor) b.fpK *= FPTW.armorK;
      if (!down) b.fpBob += tw.bob;
      // a heavy stands a little brighter; a man about to shoot brightens as he winds up
      b.u.spGlow.value = Math.max(armor ? FPTW.armorGlow : 0, FPTW.aimGlow * aim);
      b.fpLive = tw;   // update() puts it on the billboard this frame
    }
    // A shot landing on him (combat's 'fps:impact'). One listener: sprites are made once a floor.
    window.addEventListener('fps:impact', e => {
      const d = e.detail, b = d && d.guard ? gb[guards.indexOf(d.guard)] : null, tw = b && b.a.fpTw;
      if (!tw || fold || !enabled) return;
      const side = Math.random() < .5 ? -1 : 1;
      if (d.kind === 'hit') { tw.sx = Math.max(tw.sx, 1.24); tw.sy = Math.min(tw.sy, .8); tw.lean += side * .14; }
      else if (d.kind === 'crit') { tw.sx = 1.36; tw.sy = .7; tw.yOff = .05; tw.vsy = 1.8; }
      else if (d.kind === 'armor') { tw.sx = 1.14; tw.sy = .92; tw.lean += side * .08; b.flash = Math.max(b.flash, .08); }
      else if (d.kind === 'kill') { tw.sx = 1.4; tw.sy = .66; tw.yOff = .06; tw.vsy = 2.6; }
      else return;
      tw.lean = clamp(tw.lean, -FPTW.lean, FPTW.lean);
    });
    // Task 205: a mercenary in first person, from his facing-the-viewer sheet. false: that sheet isn't in (the overhead art, as before).
    function fpFrame(b, g, dt, walking, down) {
      const a = b.a, F = S.fp, info = pack.fp;
      if (!F.on || !info || !info.names.length) return false;
      if (!a.look) a.look = g.fpLook && info.names.includes(g.fpLook) ? g.fpLook : info.names[Math.max(0, gb.indexOf(b)) % info.names.length];   // task 235: fpLook, a guard's own sheet once it's in the pack
      const key = 'fp/' + a.look, s = pack.sheet(key);
      if (!s || !s.ready) return false;
      if ((g.flinch || 0) > (a.fpFlinch || 0) + 1e-4) a.hitSide = a.hitSide ? 0 : 1;   // each hit knocks him the other way
      a.fpFlinch = g.flinch || 0;
      a.downT = down ? (a.downT || 0) + dt : 0;
      const winding = !down && g.fpAim > 0;
      const aiming = winding || (!down && (g.state === 'chase' || !!g.fpTactic) && !!g.seesSanta);
      // a tactical merc's burst: each new round (g.fpFiredAt) starts the blast and kick again
      if (!down && g.fpFiredAt && g.fpFiredAt !== a.firedAt && performance.now() - g.fpFiredAt < FPTW.fired) {
        a.firedAt = g.fpFiredAt; a.strike = Math.max(a.strike, S.strike.mercenary);
      }
      a.raise = Math.max(0, Math.min(1, (a.raise || 0) + (aiming ? dt : -dt) / F.raise));
      a.after = a.strike > 0 ? F.recover : Math.max(0, (a.after || 0) - dt);
      let row = 0, col = 0;
      if (down) { row = 3; col = stepOf(a.downT, F.fall); }                                            // blown back, falling, hits the deck, down
      else if (g.flinch > 0) { row = 2; col = a.hitSide ? 1 : 0; }                                     // struck
      else if (g.state === 'held' || g.stagger > 0) { row = 2; col = 2; }                              // hunched
      else if ((g.fpDuck || 0) > FPTW.duckAt) { row = 2; col = 2; }                                    // ducked: the same crouch
      else if (a.strike > 0) { row = 1; col = a.strike > S.strike.mercenary * .5 ? 1 : 2; a.raise = 1; }   // the blast, then the kick
      else if (a.after > 0) { row = 1; col = 3; }                                                      // back on aim
      else if (!aiming && g.hp != null && g.maxHp && g.hp < g.maxHp * F.wounded) { row = 2; col = 3; } // limping
      else col = Math.min(3, Math.floor(a.raise * 4));                                                 // the rifle coming up in four stages
      // Task 206: walking, or turned away from the viewer, he is on his walk sheet: eight facings as the viewer sees him
      // (0 walking straight at us, then clockwise: front-right, right, back-right, back, back-left, left, front-left).
      let use = key, walkSheet = false;
      const ws = pack.sheet(key + '_walk');
      if (row === 0 && !winding && ws && ws.ready) {   // (winding up a shot, even on the move: the rifle stays up at us)
        const dx = player.x - g.x, dz = player.y - g.y, dn = Math.hypot(dx, dz) || 1, hx = Math.cos(g.angle), hz = Math.sin(g.angle);
        const deg = Math.atan2(hx * right.x + hz * right.z, (hx * dx + hz * dz) / dn) * 180 / Math.PI;   // 0: facing us; +90: facing screen-right
        let dir = a.fpDir;
        if (dir == null || dir < 0) dir = ((Math.round(deg / 45) % 8) + 8) % 8;
        else { let d = deg - dir * 45; d -= 360 * Math.round(d / 360); if (Math.abs(d) > 22.5 + F.turnHold) dir = ((Math.round(deg / 45) % 8) + 8) % 8; }
        a.fpDir = dir;
        if (walking || dir !== 0) { use = key + '_walk'; row = dir; col = walking ? Math.floor(a.dist / F.stride * 4) % 4 : 1; walkSheet = true; }
      }
      a.row = 0; a.lockRow = -1;
      const k2 = (walkSheet ? 'fpw:' : 'fp:') + row + ':' + col;
      if (k2 !== a.key) { a.key = k2; fire(g, 'mercenary', use, col); }
      if (!setFrame(b, use, col, row)) return false;
      const groundedDown = down && row === 3 && col >= 2;
      b.fpK = down && row === 3 ? (col >= 3 ? F.downScale : col === 2 ? (F.scale + F.downScale) * .5 : F.scale) : F.scale;
      b.fpBob = walking && !down && !walkSheet ? Math.abs(Math.sin(a.dist * Math.PI / F.step)) * F.bob : 0;
      b.u.spCell.value.y = (groundedDown ? F.downBaseline : info.baseline) / info.cell[1];
      fpSpring(b, g, dt, walking, down);
      return true;
    }
    // Task 235: an animated first-person figure (the dock manager): g.fpAnim = {base, stages, stage, morph, scale}, set and
    // advanced by doomrooms.js. One sheet a stage, fp/<base><stage>, 8 frames a row: idle loop / attack (0-2 the tell while
    // stealth.js winds the blow up, 3-7 the lunge and back) / hit (left 0-3, right 4-7) / morph into the next stage, or,
    // on the last stage's sheet, his end. false: the sheets aren't in the pack (he is drawn as a mercenary, as before).
    const ANIM = {fps: 6.5, hit: .32, lunge: .55, death: 1.25, bob: 0};   // bob 0: the hop while he walked read as a stutter
    // Playtest 7 (Luke, 08:28): "he slides along the floor". A heavy two-legged gait while he walks, driven by the
    // distance he covers (doomrooms.js surges his pace on each push-off to match): stride tiles a step; bob tiles he
    // rises over each step (x his size); sway tiles side to side; lean shear of the top over each planted foot; squash
    // the drop as a foot lands; cycle steps to one run through the idle row's 8 frames (his arms and head keep moving).
    const GAIT = {stride: .8, bob: .07, sway: .05, lean: .06, squash: .045, cycle: 2};
    function animFrame(b, g, dt, walking, down) {
      const a = b.a, A = g.fpAnim, info = pack.fp;
      const key = 'fp/' + A.base + (down ? A.stages : A.stage), s = pack.sheet(key);
      if (!S.fp.on || !info || !s || !s.ready) return false;
      a.animT = (a.animT || 0) + dt;
      if ((g.flinch || 0) > (a.fpFlinch || 0) + 1e-4) { a.hitSide = a.hitSide ? 0 : 1; a.hitT = 0; }   // each hit knocks him the other way
      a.fpFlinch = g.flinch || 0; a.hitT = (a.hitT == null ? 9 : a.hitT) + dt;
      a.downT = down ? (a.downT || 0) + dt : 0;
      if (a.strike > 0) { if (!a.lunged) { a.lunged = true; a.lunge = ANIM.lunge; } } else a.lunged = false;
      a.lunge = Math.max(0, (a.lunge || 0) - dt);
      let row = 0, col = 0;
      if (down) { row = 3; col = Math.min(7, Math.floor(a.downT / ANIM.death * 8)); }
      else if (A.morph >= 0) { row = 3; col = Math.min(7, Math.floor(A.morph * 8)); }
      else if (a.hitT < ANIM.hit) { row = 2; col = (a.hitSide ? 4 : 0) + Math.min(3, Math.floor(a.hitT / ANIM.hit * 4)); }
      else if (g.whip) {   // playtest 7: the tentacle (doomrooms.js): the tell, the lash and hold, the slam
        const w = g.whip, k = Math.max(0, Math.min(.999, w.k || 0));
        row = 1; col = w.state === 'windup' ? Math.floor(k * 3) : w.state === 'lash' || w.state === 'grab' ? 3 + Math.floor(k * 3) : w.state === 'retract' ? 2 : 6 + (k < .5 ? 0 : 1);
      }
      else if (a.lunge > 0) { row = 1; col = 3 + Math.min(4, Math.floor((1 - a.lunge / ANIM.lunge) * 5)); }
      else if (g.windup > 0) { row = 1; col = Math.min(2, Math.floor((1 - g.windup / ((g.attack && g.attack.windup) || .5)) * 3)); }
      else if (walking && !g.gaitHold) col = Math.floor(a.dist / (GAIT.stride * GAIT.cycle) * 8) % 8;   // the stride's own frame cycle
      else col = Math.floor(a.animT * ANIM.fps) % 8;
      a.row = 0; a.lockRow = -1; a.key = 'fpa:' + key + ':' + row + ':' + col; a.animRow = row; a.animCol = col;
      if (!setFrame(b, key, col, row)) return false;
      b.fpK = (fold ? A.iso || 1 : S.fp.scale) * (A.scale || 1); b.fpBob = walking && !down ? Math.abs(Math.sin(a.dist * Math.PI / S.fp.step)) * ANIM.bob : 0;
      b.u.spCell.value.y = info.baseline / info.cell[1];
      // the gait: eased in as he sets off and out as he stops (a.gaitK), so a stop isn't a snap
      const striding = walking && !down && !g.gaitHold && A.morph < 0 && row === 0;
      a.gaitK = Math.max(0, Math.min(1, (a.gaitK || 0) + (striding ? dt * 5 : -dt * 4)));
      if (a.gaitK > 0) {
        const ph = a.dist / GAIT.stride * Math.PI, k = a.gaitK * (A.scale || 1) * (fold ? A.iso || 1 : 1);
        const lift = Math.abs(Math.sin(ph)), foot = 1 - lift;   // up over the planted leg, down as the other lands
        b.gait = {bob: lift * GAIT.bob * k, side: Math.sin(ph) * GAIT.sway * k, lean: Math.cos(ph) * GAIT.lean * a.gaitK, squash: 1 - foot * foot * GAIT.squash * a.gaitK};
        b.fpBob += b.gait.bob;
      }
      return true;
    }
    function guardFrame(b, g, dt, realDt, drop) {
      const a = b.a, kind = b.kind;
      b.gait = null;   // (animFrame sets it for a walking boss: place() reads it)
      b.fpLive = null; b.u.spGlow.value = 0;   // (fpSpring sets both for a first-person merc)
      if (fold) a.fpTw = null;                 // overhead: no spring left over
      const moved = Number.isFinite(a.x) ? Math.hypot(g.x - a.x, g.y - a.y) : 0;
      a.x = g.x; a.y = g.y;
      const walking = dt > 0 && moved > 1e-4 && moved < 1;
      if (walking) a.dist += moved;
      const down = Stealth.isDown(g);
      // an attack: stealth.js resets attackTimer to the attack's `every` the moment a shot goes or a swing lands
      const timer = g.attackTimer || 0;
      // (mid-chase only, and only from a finished wind-up or a timer that had run out: engaging, a radio call and a
      // parry also set the timer)
      if (!down && g.state === 'chase' && a.chasing && timer > a.atk + .5 && !(g.stagger > 0) && (a.wind > 0 || a.atk <= .1)) a.strike = S.strike[kind];
      a.atk = timer; a.chasing = g.state === 'chase';
      a.strike = Math.max(0, a.strike - dt);
      if ((g.flinch || 0) > a.flinch + 1e-4) b.flash = S.light.flash;   // a fresh hit: white for a frame or two
      a.flinch = g.flinch || 0;
      // The Drop also uses perspective, even behind Title. Its distant guards use
      // the ordinary sheets. Only an actual room or fight should demand FP art.
      if (!drop && g.fpAnim && (!fold || g.fpAnim.iso) && animFrame(b, g, dt, walking, down)) return true;   // iso: his sheets in the overhead view too (the scene before his fight)
      if (!drop && !fold && kind === 'mercenary' && fpFrame(b, g, dt, walking, down)) return true;
      b.fpK = 1; b.fpBob = 0; b.u.spCell.value.y = S.baseline[kind] / 448;
      let sheet = 'walk', col = 0, lock = false;
      if (down) { sheet = 'action'; col = (g.koSpin || 0) > 0 ? 2 : 3; lock = true; a.strike = 0; }
      else if (g.state === 'held' || g.flinch > 0 || g.stagger > 0) { sheet = 'action'; col = 2; }
      else if (a.strike > 0) { sheet = 'action'; col = 1; lock = true; }                 // fire / swing / lunge
      else if (g.windup > 0) { sheet = 'action'; col = 0; lock = true; }                 // the tell: wrench up, the dog's snarl
      else if (g.state === 'chase' && g.seesSanta && !walking && kind !== 'deck_hand') { sheet = 'action'; col = 0; }   // aiming / snarling at him
      else if (walking) { col = Math.floor(a.dist / S.stride[kind] * 4) % 4; }
      if (lock) { if (a.lockRow < 0) a.lockRow = pickRow(a, g.angle); a.row = fold ? a.lockRow : pickRow(a, g.angle); }
      else { a.lockRow = -1; a.row = pickRow(a, g.angle); }
      // a wind-up starting counts as a frame change even when the dog was already snarling (the tell hangs off it)
      const wound = g.windup > 0 && !(a.wind > 0); a.wind = g.windup || 0;
      const key = sheet + ':' + col;
      if (key !== a.key || wound) { a.key = key; fire(g, kind, kind + '/' + sheet, col); }
      return setFrame(b, kind + '/' + sheet, col, a.row);
    }

    // ---- the Yachtmaster (task 183): frames read off boss.js's state and timers, nothing written back.
    // SPRITES.md section 8: harpoon aim / fire / recoil / reload for the opener; bottle_throw for his lobs (the art
    // is a champagne bottle, the thing in the air is still boss.js's grenade); taunt's laugh between throws;
    // blast_back when a returned grenade lands on him; injured_down for a flinch and for the end.
    function bossFrame(b, g, dt, realDt) {
      const a = b.a, B = opts.boss, T = S.boss, st = B.state, tm = B.timers;
      const moved = Number.isFinite(a.x) ? Math.hypot(g.x - a.x, g.y - a.y) : 0;
      a.x = g.x; a.y = g.y;
      const walking = dt > 0 && moved > 1e-4 && moved < 1;
      if (walking) a.dist += moved;
      const down = Stealth.isDown(g) || st === 'down', fell = st === 'fall';   // fell: task 192, on the deck as part 1 ends
      // beats: a harpoon leaving (the clip drops), a lob leaving (throwIn jumps back up), a returned grenade landing (hits rises)
      if (st === 'opener' && a.clip != null && B.clip < a.clip) a.fired = T.fire + T.recoil;
      a.clip = B.clip;
      if (st === 'tennis' && a.throwIn != null && tm.throwIn > a.throwIn + .3 && a.throwIn <= tm.windup) a.threw = T.release + T.follow;
      a.throwIn = tm.throwIn;
      if (a.hits != null && B.hits > a.hits) { a.blast = 0; b.flash = S.light.flash; }
      a.hits = B.hits;
      if ((g.flinch || 0) > a.flinch + 1e-4 || (g.hitFlash || 0) > (a.hitFlash || 0) + 1e-4) b.flash = S.light.flash;
      a.flinch = g.flinch || 0; a.hitFlash = g.hitFlash || 0;
      a.fired = Math.max(0, (a.fired || 0) - dt); a.threw = Math.max(0, (a.threw || 0) - dt);
      if (a.blast != null) { a.blast += dt; if (a.blast > T.blast[2] && !(g.stagger > 0)) a.blast = null; }
      a.downT = down ? (a.downT || 0) + dt : 0;
      let sheet = 'walk', col = 0, lock = false;
      if (down) { sheet = 'injured_down'; col = a.downT < T.kneel ? 2 : 3; lock = true; }
      else if (fell && !(a.blast != null && a.blast <= T.blast[2])) { sheet = 'injured_down'; col = 3; lock = true; }   // task 192: the seventh blew him over; he lies there, then runs
      else if (a.blast != null) { sheet = 'blast_back'; col = stepOf(a.blast, T.blast); lock = true; }
      else if (g.stagger > 0 || g.flinch > 0) { sheet = 'injured_down'; col = 0; lock = true; }
      else if (tm.taunt > 0 && (st === 'opener' || st === 'tennis') && !(tm.reload > 0)) { sheet = 'taunt'; col = tm.taunt > tm.point ? 2 : 3; }   // task 192: he's just hurt Santa: twirl, point
      else if (st === 'opener') {
        sheet = 'harpoon';
        if (tm.reload > 0) col = 3;
        else if (a.fired > T.recoil) { col = 1; lock = true; }
        else if (a.fired > 0) { col = 2; lock = true; }
        else if (walking && tm.shot > tm.aimFor) { sheet = 'walk'; col = Math.floor(a.dist / S.stride.yachtmaster * 4) % 4; }
        else col = 0;
      } else if (st === 'tennis') {
        if (a.threw > T.follow) { sheet = T.throwSheet; col = 2; lock = true; }
        else if (a.threw > 0) { sheet = T.throwSheet; col = 3; lock = true; }
        else if (tm.throwIn <= tm.windup) { sheet = T.throwSheet; col = 1; lock = true; }
        else if (tm.throwIn <= tm.windup + T.reach) { sheet = T.throwSheet; col = 0; }
        else if (walking) col = Math.floor(a.dist / S.stride.yachtmaster * 4) % 4;
        else { sheet = 'taunt'; col = Math.floor(time * T.laughFps) % 2; }   // between throws he laughs at him
      } else if (walking) col = Math.floor(a.dist / S.stride.yachtmaster * 4) % 4;
      // (task 181: the same eight-way pick as everyone else, DRAFT rows straight toward / away)
      if (lock) { if (a.lockRow < 0) a.lockRow = pickRow(a, g.angle); a.row = fold ? a.lockRow : pickRow(a, g.angle); }
      else { a.lockRow = -1; a.row = pickRow(a, g.angle); }
      const key = sheet + ':' + col;
      if (key !== a.key) { a.key = key; fire(g, 'yachtmaster', 'yachtmaster/' + sheet, col); }
      // the sheets draw the harpoon gun and the thing he's about to throw in his hands: boss.js's own two props sit out
      // (the gun still flies off as a model when it's shot away, and its hitbox is untouched)
      const pr = B.props;
      if (pr) { if (!pr.gunFlying) pr.gun.visible = false; pr.inHand.visible = false; }
      return setFrame(b, 'yachtmaster/' + sheet, col, a.row);
    }

    // ---- Santa seen through scenery: the same frame in flat red wherever something is in front of him
    function silhouette(owner) {
      const mat = flatMaterial({color: S.silhouette.color, opacity: S.silhouette.opacity,
        material: {depthFunc: THREE.GreaterDepth, stencilWrite: true, stencilRef: 0, stencilFunc: THREE.EqualStencilFunc}});
      const mesh = new THREE.Mesh(owner.mesh.geometry, mat); mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = 2; mesh.name = 'sprite-silhouette';
      scene.add(mesh);
      return {mesh, mat};
    }
    const santaSil = silhouette(sb), heldSil = silhouette(sb);
    function showSilhouette(sil, b, on) {
      sil.mesh.visible = on && b.mesh.visible && !!b.mat.map && b.mat.map !== blank;
      if (!sil.mesh.visible) return;
      copyFrame(sil.mesh, sil.mat, b);
      sil.mat.uniforms.color.value.set(visuals.settings.silhouetteColor); sil.mat.uniforms.opacity.value = visuals.settings.silhouetteOpacity;
    }

    // ---- items: pickups, evidence, barrels. One quad each from the items sheet, anchored on the item's base.
    const items = [];
    function addItem(name, x, z, o = {}) {
      const r = pack.item(name);
      if (!r) return null;
      const anchorV = o.anchor ?? .8;   // where its base centre sits, down its own height
      const b = billboard('item', [0, anchorV], 1, 1, 1);
      b.u.spCell.value.set(anchorV, 1, 0, 0);
      b.shadow.userData.size = o.shadow || [Math.max(.2, r.w * (o.scale || S.item.scale) / 78.26 * .5), Math.max(.16, r.w * (o.scale || S.item.scale) / 78.26 * .36)];
      const it = {name, b, x, z, y: o.y || 0, rect: r, scale: o.scale || S.item.scale, bob: o.bob ?? 1, phase: (x * 7.3 + z * 3.1) % 6.28,
        visible: o.visible || (() => true), follow: o.follow || null, hide: o.hide || null, cut: !!o.cut, ok: false, fpScale: o.fpScale || 1};
      b.u.spCutOn.value = it.cut ? 1 : 0;
      items.push(it);
      return it;
    }
    function itemFrame(it) {
      if (it.ok) return true;
      const base = sheetTexture('items'), s = pack.sheet('items');
      if (!base) return false;
      const t = base.clone(); t.needsUpdate = true;
      const r = it.rect;
      t.repeat.set(r.w / s.w, r.h / s.h); t.offset.set(r.x / s.w, 1 - (r.y + r.h) / s.h);
      it.b.mat.map = t; it.b.mesh.customDepthMaterial.map = t; it.b.u.spTexel.value.set(1 / s.w, 1 / s.h);
      const rel = reliefTexture('items'); it.b.u.spRelief.value = rel; it.b.mat.normalMap = rel;
      it.b.u.spCell.value.z = S.relief.on ? S.relief.depth * .6 / r.h : 0;   // props are half size on screen: a thinner edge
      it.b.mesh.geometry = reliefGeometry('items', r.x, r.y, r.w, r.h);
      it.ok = true;
      return true;
    }
    const removeItem = it => { const i = items.indexOf(it); if (i >= 0) items.splice(i, 1); it.b.mesh.removeFromParent(); it.b.shadow.removeFromParent(); const j = all.indexOf(it.b); if (j >= 0) all.splice(j, 1); };
    // Hide / show an old prop's own meshes (its root's visibility stays its owner's to set).
    const hidden = new Map();
    function hideMeshes(root, hide) {
      if (!root) return;
      if (hide) { if (!hidden.has(root)) { const list = []; root.traverse(o => { if ((o.isMesh || o.isPoints || o.isLine) && o.visible) { o.visible = false; list.push(o); } }); hidden.set(root, list); } }
      else if (hidden.has(root)) { for (const o of hidden.get(root)) o.visible = true; hidden.delete(root); }
    }
    const shownInScene = o => { for (let p = o; p; p = p.parent) { if (!p.visible) return false; if (p === scene) return true; } return false; };

    // supplies on the floor (combat.js draws an octahedron for each: found by where it is)
    for (const s of combat.pickups) {
      const mesh = scene.children.find(o => o.isMesh && o.geometry && o.geometry.type === 'OctahedronGeometry' &&
        Math.abs(o.position.x - s.x - .5) < .01 && Math.abs(o.position.z - s.y - .5) < .01);
      const name = (ITEM_FOR[s.type] || ITEM_FOR.medkit)(s);
      addItem(name, s.x + .5, s.y + .5, {visible: () => !s.taken, hide: mesh});
    }
    // Evidence: the card on the floor becomes a folder, a clipped sheaf or a bagged exhibit; its gold glint stays
    for (const a of def.artifacts || []) {
      const group = levelController.evidence.get(a.id);
      if (!group) continue;
      addItem(a.redacted ? 'secret_documents' : EVIDENCE_FOR[a.type] || 'evidence_folder', a.x + .5, a.y + .5,
        {visible: () => group.visible, hide: group.children[0], bob: 0});
    }
    // Fuel barrels: Luke's drum for each barrel tile, until it's blown (world.clearTile turns the tile to floor)
    const barrelMesh = world.root.children.find(o => o.isInstancedMesh && o.material === world.materials.barrel) || null;
    // Task 231: the see-through window cut a barrel down to a stump whenever Santa came near it (Jamie: they clip at the edge
    // of his view). A drum is 1.35 tiles and hides nobody: it is never cut (the crates and walls round it still are).
    for (let y = 0; y < level.height; y++) for (let x = 0; x < level.width; x++) {
      if (!level.tileAt(x, y).barrel) continue;
      addItem('explosive_barrel', x + .5, y + .5, {scale: 1, anchor: .86, bob: 0, cut: false, shadow: [.5, .42], fpScale: .62,
        visible: () => !!level.tileAt(x, y).barrel});
    }
    // Things other modules make while the game runs: milk-and-cookies trays, shell boxes, the charges
    const proxies = new Map();
    function proxy(root, name, o = {}) {
      if (!root || proxies.has(root)) return;
      const it = addItem(name, root.position.x, root.position.z, {...o, follow: root, hide: root, visible: () => shownInScene(root)});
      if (it) proxies.set(root, it);
    }
    function syncProxies() {
      const sh = opts.shooter, en = opts.ending;
      if (sh) {
        for (const t of sh.trays || []) proxy(t.g, 'cookie_plate', {bob: 0, scale: .75});
        for (const bx of sh.boxes || []) proxy(bx.g, bx.type === 'buck' ? 'candy_cane_shell_box' : 'candy_cane_shells', {scale: .6});
      }
      if (en && en.charges) for (const c of en.charges) proxy(c.bomb, 'c4_charge', {bob: 0, scale: .6});
      for (const [root, it] of proxies) if (!root.parent) { hideMeshes(root, false); proxies.delete(root); removeItem(it); }
    }

    // ---- crates: Luke's wooden crate on the 3D crate boxes (lid, left and right faces from the pack)
    const crateMesh = world.root.children.find(o => o.isInstancedMesh && o.material === world.materials.crate) || null;
    let crateArt = null;
    function dressCrates(on) {
      if (!crateMesh) return;
      if (on && !crateArt) {
        const base = sheetTexture('faces/crate_wood');
        if (!base) return;
        const face = i => { const t = base.clone(); t.repeat.set(1 / 3, 1); t.offset.set(i / 3, 0); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.needsUpdate = true;
          return new THREE.MeshLambertMaterial({map: t, flatShading: true}); };
        const lid = face(0), left = face(1), rightF = face(2);
        crateArt = [rightF, rightF, lid, lid, left, left];
        crateMesh.userData.plain = crateMesh.material;
        crateMesh.material = crateArt;
        visuals.addOccluders(crateMesh);   // the see-through window cuts them like any scenery
      }
      if (crateArt) crateMesh.material = on ? crateArt : crateMesh.userData.plain;
    }

    // ---- Playtest 2: the sack swing, bold (SETTINGS.sackTrail). Look only: it reads combat.swing and chars3d.js's sackProp.
    const ST = S.sackTrail, trail = {pts: [], prevK: -1, on: false, rings: [], flash: 0, hitAt: null};
    const BAYER = 'float fbayer(vec2 p){ vec2 q = mod(floor(p), 4.0); float i = q.x + q.y * 4.0;' +
      'float b = i < 1.0 ? 0.0 : i < 2.0 ? 8.0 : i < 3.0 ? 2.0 : i < 4.0 ? 10.0 : i < 5.0 ? 12.0 : i < 6.0 ? 4.0 : i < 7.0 ? 14.0 : i < 8.0 ? 6.0 :' +
      'i < 9.0 ? 3.0 : i < 10.0 ? 11.0 : i < 11.0 ? 1.0 : i < 12.0 ? 9.0 : i < 13.0 ? 15.0 : i < 14.0 ? 7.0 : i < 15.0 ? 13.0 : 5.0; return (b + .5) / 16.0; }';
    function trailRibbon(name, order, two) {
      const n = ST.max, g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 6), 3));
      g.setAttribute('aA', new THREE.BufferAttribute(new Float32Array(n * 2), 1));
      const idx = []; for (let i = 0; i < n - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
      g.setIndex(idx); g.setDrawRange(0, 0);
      const mat = new THREE.ShaderMaterial({
        uniforms: {color: {value: new THREE.Color(two ? ST.color : ST.dark)}, core: {value: new THREE.Color(two ? ST.core : ST.dark)}},
        vertexShader: 'attribute float aA; varying float vA; void main(){ vA = aA; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: 'uniform vec3 color, core; varying float vA;' + BAYER +
          'void main(){ if (vA <= fbayer(gl_FragCoord.xy)) discard; gl_FragColor = vec4(vA > 0.62 ? core : color, 1.0); }',
        side: THREE.DoubleSide, depthWrite: false, depthTest: false, fog: false});
      const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.visible = false; m.renderOrder = order; m.name = name; scene.add(m);
      return {m, g};
    }
    const trailUnder = trailRibbon('sack-trail-under', 5, false), trailOver = trailRibbon('sack-trail', 6, true);
    const ringGeo = new THREE.RingGeometry(.82, 1, 40); ringGeo.rotateX(-Math.PI / 2);
    const spokeGeo = new THREE.PlaneGeometry(1, 1); spokeGeo.rotateX(-Math.PI / 2); spokeGeo.translate(.5, 0, 0);
    const shockMat = c => new THREE.MeshBasicMaterial({color: c, transparent: true, opacity: 0, depthWrite: false, depthTest: false, side: THREE.DoubleSide, fog: false});
    const shock = [0xfff4cf, 0xffb347].map((c, i) => { const m = new THREE.Mesh(ringGeo, shockMat(c)); m.visible = false; m.renderOrder = 6 - i; m.frustumCulled = false; m.name = 'sack-shock'; scene.add(m); return m; });
    const flashDisc = new THREE.Mesh(new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2), shockMat(0xffffff));
    flashDisc.visible = false; flashDisc.renderOrder = 6; flashDisc.frustumCulled = false; flashDisc.name = 'sack-flash'; scene.add(flashDisc);
    const spokes = [];
    for (let i = 0; i < ST.spokes; i++) { const m = new THREE.Mesh(spokeGeo, shockMat(0xf1d6a2)); m.visible = false; m.renderOrder = 5; m.frustumCulled = false; m.name = 'sack-dust'; scene.add(m); spokes.push(m); }
    const tA = new THREE.Vector3(), tB = new THREE.Vector3(), tS = new THREE.Vector3();
    function sackTrail(dt, realDt, mode) {
      const sw = mode === 'sneak' && ST.on ? combat.swing : null;
      const C3 = window.Port3D && Port3D.chars3d, P = C3 && C3.sackProp, live = !!(sw && P && P.root.visible && P.on);
      if (sw) {
        const k = Math.max(0, Math.min(1, sw.k)), h = sw.hitAt || .7, kind = sw.heavy ? 'slam' : 'sack';
        if (!trail.on || k < trail.prevK - .2) { trail.on = true; trail.pts.length = 0; trail.prevK = -1; }
        if (live) {
          // the sack's middle, this frame (chars3d.js posed it last frame: a frame behind is still the arc)
          const p = P.body.position, last = trail.pts[trail.pts.length - 1];
          if (!last || Math.hypot(p.x - last.x, p.y - last.y, p.z - last.z) > .015) trail.pts.push({x: p.x, y: p.y, z: p.z, age: 0, whip: k >= ((C3.settings && C3.settings.sackProp && C3.settings.sackProp.twirl) || .54)});
          while (trail.pts.length > ST.max) trail.pts.shift();
        }
        // the hit: once, as combat.js's hit time is crossed (where chars3d.js aims it, or a reach in front)
        if (trail.prevK >= 0 && trail.prevK < h && k >= h) {
          const at = live ? {x: P.hit.x, z: P.hit.z, up: P.head ? 1 : 0} : {x: player.x + Math.cos(player.angle) * 1.25, z: player.y + Math.sin(player.angle) * 1.25, up: 0};
          const hitSomeone = !!(sw.target && (sw.target.silly || sw.target.flinch > 0)) || !!P && !!P.head;
          trail.hitAt = at; trail.flash = ST.flash;
          trail.rings.push({x: at.x, z: at.z, t: 0, size: sw.heavy ? ST.ring.slam : hitSomeone ? ST.ring.sack : ST.ring.miss, kind});
          const a0 = Math.random() * Math.PI * 2;
          spokes.forEach((m, i) => { m.userData.t = 0; m.userData.a = a0 + i / spokes.length * Math.PI * 2 + (Math.random() - .5) * .35; m.userData.x = at.x; m.userData.z = at.z;
            m.userData.len = (sw.heavy ? 1.5 : 1) * (.7 + Math.random() * .6); });
          stats.sackHits = (stats.sackHits || 0) + 1;
        }
        trail.prevK = k;
      } else if (trail.on) { trail.on = false; trail.prevK = -1; }
      // age the trail on game time (the hitstop holds the arc on screen), and drop what's spent
      for (const q of trail.pts) q.age += dt;
      while (trail.pts.length && trail.pts[0].age > (trail.pts[0].whip ? ST.whip : ST.life)) trail.pts.shift();
      const n = trail.pts.length;
      trailUnder.m.visible = trailOver.m.visible = n >= 2 && mode === 'sneak';
      if (trailOver.m.visible) {
        const pu = trailUnder.g.attributes.position.array, au = trailUnder.g.attributes.aA.array;
        const po = trailOver.g.attributes.position.array, ao = trailOver.g.attributes.aA.array;
        for (let i = 0; i < n; i++) {
          const q = trail.pts[i], a = trail.pts[Math.max(0, i - 1)], b = trail.pts[Math.min(n - 1, i + 1)];
          tA.set(b.x - a.x, b.y - a.y, b.z - a.z);
          tS.crossVectors(tA, fwd); if (tS.lengthSq() < 1e-8) tS.copy(right); tS.normalize();   // across the path, as the camera sees it
          const life = q.whip ? ST.whip : ST.life, f = Math.max(0, 1 - q.age / life), head = i / Math.max(1, n - 1);   // 1 at the sack
          const w = ST.width[0] + (ST.width[1] - ST.width[0]) * head * f, wu = w * ST.under;
          tB.set(q.x, q.y, q.z);
          po.set([tB.x - tS.x * w * .5, tB.y - tS.y * w * .5, tB.z - tS.z * w * .5, tB.x + tS.x * w * .5, tB.y + tS.y * w * .5, tB.z + tS.z * w * .5], i * 6);
          pu.set([tB.x - tS.x * wu * .5, tB.y - tS.y * wu * .5, tB.z - tS.z * wu * .5, tB.x + tS.x * wu * .5, tB.y + tS.y * wu * .5, tB.z + tS.z * wu * .5], i * 6);
          const al = Math.min(1, (.15 + .95 * head * head) * (.35 + .65 * f));
          ao[i * 2] = ao[i * 2 + 1] = al; au[i * 2] = au[i * 2 + 1] = al * .85;
        }
        for (const r of [trailUnder, trailOver]) { r.g.attributes.position.needsUpdate = r.g.attributes.aA.needsUpdate = true; r.g.setDrawRange(0, (n - 1) * 6); }
      }
      // the landing: flash, two shock rings (the second a beat behind), spokes of dust thrown out flat along the deck
      trail.flash = Math.max(0, trail.flash - realDt);
      flashDisc.visible = trail.flash > 0 && !!trail.hitAt;
      if (flashDisc.visible) { const u = trail.flash / ST.flash; flashDisc.position.set(trail.hitAt.x, .06, trail.hitAt.z); flashDisc.scale.setScalar(.55 + .5 * (1 - u)); flashDisc.material.opacity = .9 * u; }
      for (const r of trail.rings) r.t += realDt;
      while (trail.rings.length && trail.rings[0].t > ST.ring.life + .1) trail.rings.shift();
      const r = trail.rings[trail.rings.length - 1];
      shock.forEach((m, i) => {
        const t = r ? (r.t - i * .07) / ST.ring.life : -1;
        m.visible = t > 0 && t < 1 && mode === 'sneak';
        if (!m.visible) return;
        const e = 1 - (1 - t) * (1 - t) * (1 - t);
        m.position.set(r.x, .055 + i * .004, r.z); m.scale.setScalar(r.size * (i ? .8 : 1) * (.15 + .85 * e)); m.material.opacity = (i ? .7 : .95) * (1 - t);
      });
      for (const m of spokes) {
        const d = m.userData, t = d.t == null ? 2 : (d.t += realDt) / (ST.ring.life * .8);
        m.visible = t < 1 && mode === 'sneak';
        if (!m.visible) continue;
        const e = 1 - (1 - t) * (1 - t), from = .25 + d.len * .9 * e;
        m.position.set(d.x + Math.cos(d.a) * from, .05, d.z + Math.sin(d.a) * from); m.rotation.y = -d.a;
        m.scale.set(d.len * .45 * (1 - t * .6), 1, .07 + .05 * (1 - t)); m.material.opacity = .85 * (1 - t);
      }
    }

    // ---- per frame
    function cameraBasis(camera) {
      camera.updateMatrixWorld();
      camera.getWorldDirection(fwd);
      right.setFromMatrixColumn(camera.matrixWorld, 0); up.setFromMatrixColumn(camera.matrixWorld, 1);
      fold = !!camera.isOrthographicCamera && -fwd.y > .3;
      cosE = Math.hypot(fwd.x, fwd.z); sinE = -fwd.y;
      yaw = Math.atan2(-fwd.x, -fwd.z);
      renderer.getDrawingBufferSize(v2); bufW = v2.x; bufH = v2.y;
      ppt = fold ? bufH * camera.zoom / (camera.top - camera.bottom) : 78;
      shared.spFold.value.set(fold ? 1 : 0, 1 / Math.max(.3, cosE), 1 / Math.max(.3, sinE), 0);
    }
    function update(dt, realDt, camera, ctx) {
      time += realDt;
      const mode = ctx.mode, dark = visuals.blackout ? visuals.blackout.amount : 0;
      enabled = PortGfx.sprites && pack.ok;
      cameraBasis(camera);
      // light: the relief sheet's normals do the shading; the floor (the art, unlit) goes with the blackout
      const L = S.light, R = S.relief;
      shared.spFloor.value = L.floor * (1 - dark * .97);
      shared.spRel.value.set(L.normal, L.wrap, R.wall, R.depth > 0 ? 1 - R.rim / R.depth : 2);
      shared.spRel2.value.set(L.selfShadow, RI.height_max, L.baked, R.bevel);
      // the shadow pass turns every card from the camera to the light that casts (visuals.js's moon / dusk key)
      if (!sun) sun = scene.children.find(o => o.isDirectionalLight && o.castShadow) || null;
      const RS = S.realShadow, cast = !!(RS.on && sun && sun.visible && sun.intensity > .01 && renderer.shadowMap.enabled);
      if (cast && RS.faceLight) { const d = Math.atan2(sun.position.x - sun.target.position.x, sun.position.z - sun.target.position.z) - yaw; shared.spSun.value.set(Math.cos(d), Math.sin(d)); }
      else shared.spSun.value.set(1, 0);
      // the soft ellipse gives way to that shadow as the light strengthens (all of it stays in the Rudolph dark, where nothing casts)
      blobMat.opacity = S.shadow.opacity * (cast ? 1 - (1 - RS.ellipse) * Math.min(1, sun.intensity / 2.2) : 1);
      stats.cast = cast;
      const oc = new THREE.Color(L.outlineColor); shared.spOutline.value.set(oc.r, oc.g, oc.b, L.outline ? 1 : 0);
      shared.spMark.value = opts.post && opts.post.active ? .5 : 1;
      // the see-through window, as visuals.js draws it for scenery (props only)
      const VS = visuals.settings, cut = shared.spCut.value, cut2 = shared.spCut2.value;
      if (mode === 'sneak' && fold && VS.windowMode === 'cutaway' && !ctx.drop) {
        v.set(santa.position.x, .85, santa.position.z).project(camera);
        cut.set((v.x * .5 + .5) * bufW, (v.y * .5 + .5) * bufH, Math.max(.01, VS.windowRadius * ppt), 1);
        cut2.set(Math.max(.01, VS.windowSoftness * ppt), VS.cutHeight, VS.cutTop, 1 / Math.max(.3, cosE));
      } else cut.w = 0;
      stats.drawn = 0; stats.lampShadows = 0;
      // Wave 4: in the overhead game with 3D characters on, chars3d.js draws everybody it has a pack for, so the sprite work
      // (frames, lamp shadows, placing) is skipped for them. The sprites stay as the fallback, and for the first-person bosses.
      const c3d = !!(window.PortChars3D && PortChars3D.on && PortChars3D.animSettled);
      if (!(c3d && fold) && stats.frames - lampsAt >= S.lampShadow.every) {   // the scene's lamps (they come and go rarely: looked up now and then)
        lampsAt = stats.frames; lamps = [];
        scene.traverse(o => { if (o.isPointLight || o.isSpotLight) lamps.push(o); });
      }

      // Santa (the overhead game and the walk off the yacht; never mid-Drop, in the box or in first person)
      const santa3D = c3d && fold && !ctx.drop && PortChars3D.packs.has('santa');   // chars3d.js has him: no frame, no cast, no silhouette
      const santaOn = !santa3D && enabled && santa.visible && !ctx.drop && kindReady('santa') && santaFrame(dt, realDt, ctx, camera);
      sb.mesh.visible = sb.shadow.visible = !!santaOn;
      if (!santaOn) sb.cast.visible = false;
      if (santa3D) {
        santaSil.mesh.visible = false;   // (santa.visible stays as index.html set it: chars3d.js reads it as "he is here")
        const old = santa.visible && santa.userData.rig && santa.userData.rig.sack;   // the old 3D sack stays away from his back, as it did under the sprite
        if (old) {
          old.root.visible = false; if (old.line) old.line.visible = false;
          if (!oldGhosts) oldGhosts = scene.children.filter(o => o.isMesh && o.material && o.material.isMeshBasicMaterial && o.material.transparent && o.material.color && o.material.color.getHex() === 0xc9a46a);
          for (const m of oldGhosts) m.visible = false;
        }
      }
      if (santaOn) {
        castFrom(sb, santa.position.x, Math.max(0, santa.position.y), santa.position.z, santa.scale.x);
        place(sb, camera, santa.position.x, Math.max(0, santa.position.y), santa.position.z, santa.scale.x, santa.scale.y / (santa.scale.x || 1));
        flashOf(sb, realDt);
        santa.visible = false;   // the old model sits this frame out (index.html decides again next frame)
        const old = santa.userData.rig && santa.userData.rig.sack;   // task 181: and its 3D sack, which leaves his back for a swing (visuals.js shows it again every frame)
        if (old) {
          old.root.visible = false; if (old.line) old.line.visible = false;
          // (and the three see-through copies visuals.js trails behind it: its own smear, found once by their colour)
          if (!oldGhosts) oldGhosts = scene.children.filter(o => o.isMesh && o.material && o.material.isMeshBasicMaterial && o.material.transparent && o.material.color && o.material.color.getHex() === 0xc9a46a);
          for (const m of oldGhosts) m.visible = false;
        }
        stats.drawn++; stats.rows[SA.row]++;
      }
      if (!santa3D) showSilhouette(santaSil, sb, !!santaOn && mode === 'sneak' && !ctx.ending);

      let heldB = null;
      for (let i = 0; i < guards.length; i++) {
        const b = gb[i], g = guards[i], root = actors[i] && actors[i].group;
        if (!b || !root) continue;
        if (b.a.fpTw && (g.offstage || g.dormant)) fpRest(b.a.fpTw);   // (an offstage man is hidden, so fpFrame never sees him go): he bounces in next time
        // chars3d.js draws him (the overhead view, a pack for his kind, not a first-person boss): no frame, no placing, no cast shadow.
        // root.visible is left as index.html set it, which chars3d.js reads as "he is here" and then hides itself.
        const ownedBy3D = c3d && fold && !g.fpAnim && !!b.kind && PortChars3D.packs.has(b.kind);
        if (ownedBy3D) {
          b.mesh.visible = b.shadow.visible = b.cast.visible = false;
          // the blackout's eye glints still go on: the same facing test the sheet rows make (toward the camera), chars3d.js moves the glint onto the head
          const be = opts.blackout && opts.blackout.eyes && opts.blackout.eyes[i];
          let lit = false;
          if (b.eye) {
            if (enabled && root.visible && fold && be && be.pair[0].visible) {
              const n = Math.hypot(fwd.x, fwd.z) || 1;
              lit = (fwd.x * Math.cos(g.angle) + fwd.z * Math.sin(g.angle)) / n < (S.dirs === 8 ? -.38 : 0);
            }
            b.eye.visible = lit;
            if (lit) {
              eyeMat.opacity = be.pair[0].material.opacity; eyeMat.color.copy(be.pair[0].material.color);
              b.eye.quaternion.copy(camera.quaternion);
            }
          }
          continue;
        }
        const on = enabled && root.visible && kindReady(b.kind) && (b.kind === 'yachtmaster' ? bossFrame(b, g, dt, realDt) : guardFrame(b, g, dt, realDt, ctx.drop));
        b.mesh.visible = !!on; b.shadow.visible = !!on && root.scale.x > .5;
        // eyes in the dark: when blackout.js lights this guard's glints, and he's facing the camera
        const be = opts.blackout && opts.blackout.eyes && opts.blackout.eyes[i], lit = !!on && fold && !!be && !!b.eye && be.pair[0].visible && (b.a.row < 2 || b.a.row === 4);
        if (b.eye) b.eye.visible = lit;
        if (lit) {
          eyeMat.opacity = be.pair[0].material.opacity; eyeMat.color.copy(be.pair[0].material.color);
          const hy = (S.anchor[b.kind][1] - S.eyes.head[b.kind]) / 448 * S.cellTiles / Math.max(.3, cosE), side = b.a.row === 4 ? 0 : (S.eyes.side[b.kind] || 0) * (b.a.row === 0 ? 1 : -1);
          b.eye.position.set(root.position.x + right.x * side - fwd.x * .08, hy, root.position.z + right.z * side - fwd.z * .08);
          b.eye.quaternion.copy(camera.quaternion);
        }
        if (!on || root.scale.x <= .5 || (fold && (Math.abs(root.position.x - santa.position.x) > 26 || Math.abs(root.position.z - santa.position.z) > 26))) b.cast.visible = false; else castFrom(b, root.position.x, Math.max(0, root.position.y - .2), root.position.z, root.scale.x);
        if (!on) continue;
        // the strike frame hops at Santa and back (the sprite only: the guard's own position is stealth.js's)
        const hop = b.a.strike > 0 && S.strike[b.kind] && !Stealth.isDown(g) ? Math.sin(Math.PI * (1 - b.a.strike / S.strike[b.kind])) : 0;
        const reach = hop * (S.hop[b.kind] || 0);
        // task 237: the shiv in his neck (combat.js's g.shivved, look only): he reels from foot to foot and back off the blade, then drops (a dead man only)
        let reelX = 0, reelZ = 0;
        if (g.shivved > 0 && Stealth.isDown(g)) {
          const u = 1 - g.shivved / (g.shivFor || g.shivved), sway = Math.sin(u * Math.PI * 5) * S.reel.sway * (1 - u * .4), back = S.reel.back * Math.sqrt(u);
          reelX = right.x * sway + Math.cos(g.hitDir || 0) * back; reelZ = right.z * sway + Math.sin(g.hitDir || 0) * back;
        }
        // a first-person merc's spring goes on over b.pose for this one placing, and comes off again (b.pose is others' to set)
        const spring = !fold && b.kind === 'mercenary' ? b.fpLive : null, po = b.pose, kept = spring && {sx: po.sx, sy: po.sy, lean: po.lean};
        if (spring) { po.sx *= spring.sx * spring.wide; po.sy *= spring.sy; po.lean += spring.lean; }
        place(b, camera, root.position.x + Math.cos(g.angle) * reach + reelX, Math.max(0, root.position.y - .2) + hop * (S.hop.height[b.kind] || 0) + (b.fpBob || 0) + (spring ? spring.yOff : 0),
          root.position.z + Math.sin(g.angle) * reach + reelZ, root.scale.x * (b.fpK || 1) * (mode === 'finale' && g.spriteScale || 1));   // task 235: a boss-sized placeholder
        if (spring) Object.assign(po, kept);
        flashOf(b, realDt);
        root.visible = false;
        stats.drawn++; stats.rows[b.a.row]++;
        if (g === combat.held) heldB = b;
      }
      showSilhouette(heldSil, heldB || sb, !!heldB && mode === 'sneak');

      // items and props
      syncProxies();
      dressCrates(enabled);
      if (barrelMesh) barrelMesh.visible = !(enabled && sheetTexture('items'));
      const bobOn = dt > 0;
      for (const it of items) {
        const want = enabled && it.visible() && itemFrame(it);
        it.b.mesh.visible = it.b.shadow.visible = !!want;
        if (it.hide) hideMeshes(it.hide, !!(enabled && it.ok));
        if (!want) continue;
        let x = it.x, y = it.y, z = it.z;
        if (it.follow) { it.follow.getWorldPosition(v); x = v.x; z = v.z; y = Math.max(0, v.y - .3); }
        const bob = it.bob ? (S.item.bob * (1 + Math.sin(time * S.item.bobRate + it.phase))) * it.bob : 0;
        // an item's quad is its own rect, not a 448 cell: sized in screen pixels of the 1600 frame (78.26 to the tile)
        const b = it.b, k = it.scale * (fold ? 1 : it.fpScale * 1.35);
        const wT = it.rect.w / 78.26 * k, hT = it.rect.h / 78.26 * k;
        y += S.lift;
        b.mesh.position.set(x, y + bob, z); b.mesh.rotation.y = yaw;
        b.mesh.scale.set(wT, hT, hT);
        if (fold) {
          v.set(x, y + bob, z).project(camera);
          const px = (v.x * .5 + .5) * bufW, py = (v.y * .5 + .5) * bufH;
          b.mesh.position.addScaledVector(right, (Math.round(px) - px) / ppt).addScaledVector(up, (Math.round(py) - py) / ppt);
        }
        const [sx, sz] = b.shadow.userData.size;
        b.shadow.position.set(x, .02, z); b.shadow.scale.set(sx, 1, sz);
        b.u.spGlow.value = it.bob && bobOn ? .1 + .1 * Math.sin(time * 4 + it.phase) : 0;   // pickups catch the eye a little
        flashOf(b, realDt);
        stats.drawn++;
      }
      try { sackTrail(dt, realDt, mode); } catch (e) { console.warn('sprites3d: sack trail', e); }   // Playtest 2: the bold swing
      stats.frames++;
    }

    // ==== TASK 186 BEGIN: tweened sheets and secondary motion. The whole of it is port3d/tweens.js; this block only
    // hands it setFrame and place, and loads it. T or #tweens=off turns it off; delete the block and nothing else changes.
    {
      const tw = {THREE, S, pack, sb, SA, gb, spriteMaterial, reliefGeometry, base: {setFrame, place}, setFrame: null, place: null,
        get time() { return time; }, get ppt() { return ppt; }, get enabled() { return enabled; }};
      setFrame = (b, key, col, row) => tw.setFrame ? tw.setFrame(b, key, col, row) : tw.base.setFrame(b, key, col, row);
      place = (b, camera, x, y, z, k, squash) => tw.place ? tw.place(b, camera, x, y, z, k, squash) : tw.base.place(b, camera, x, y, z, k, squash);
      const go = () => window.PortTweens && PortTweens.attach(tw);
      if (window.PortTweens) go();
      else {
        const me = [...document.scripts].find(s => /sprites3d\.js/.test(s.src)), tag = document.createElement('script');
        tag.src = me ? me.src.replace(/sprites3d\.js.*$/, 'tweens.js') : 'tweens.js'; tag.onload = go; document.head.appendChild(tag);
      }
    }
    // ==== TASK 186 END ====

    return {update, settings: S, stats, playSanta, addItem, removeItem, facingRow, facingBin, pickRow, reliefGeometry, reliefTexture, flatMaterial, copyFrame, place, card,
      reliefGeos, shared, BIN_ROW, BIN_NAME, get sun() { return sun; },
      lampOn, get lamps() { return lamps; },
      aimX(angle) { return Math.cos(angle) * right.x + Math.sin(angle) * right.z; },   // how far to screen-right a heading points (-1..1)
      onFrame(fn) { listeners.push(fn); },
      get enabled() { return enabled; }, get fold() { return fold; },
      santa: sb, santaAnim: SA, guards: gb, items, all, kindReady, setFrame, sheetTexture, KIND, ANIMS,
      // for the self-test: the frame a guard / Santa is showing
      frameOf(b) { return b && {sheet: b.sheet, col: b.col, row: b.row, flip: b.flip, view: b.view, visible: b.mesh.visible}; }};
  }
  return {create, SETTINGS, facingRow, facingBin, BIN_ROW, BIN_NAME, KIND, ANIMS, SHEETS};
}());
