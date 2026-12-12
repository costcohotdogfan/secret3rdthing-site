// Task 185: Santa's death cutscenes and the rebirth (Jamie: "cutscenes of Santa dying are really
// hilarious ... Santa can always be reborn in the sack once it's saved, and that's also a funny cutscene").
//
// death.js (task 178) still owns the flow: santa:death, the keys, Space to skip, the restore, santa:rebirth,
// santa:reborn. This file is the director it hands the staging to (one hook there, PortDeaths.direct), and
// each scene is its own small file in fx/death_<name>.js:
//
//   #  scene    plays when                                    punchline
//   1  shot     shot by a mercenary (cause 'shot'; default)   the RUDOLF lamp flickers out last, one "ho"
//   2  dog      a dog's bite (cause 'bite')                   the dog trots off with the hat
//   3  wrench   a deck hand's wrench (cause 'melee')          the hat spins off, a present rolls to the camera
//   4  blast    a barrel or a grenade ('barrel', 'blast')     his silhouette on the flash, a beard-shaped scorch
//   5  boss     anything in the Yachtmaster's fight           the searchlight finds him, the bowler tips
//      rebirth  santa:rebirth, from the saved bag             the bag bulges, hat first, dusts off, SANTA No. N
//   A wrong kill (the citation) keeps death.js's own short staging.
//
// Every scene: 3 to 5 s in the game's camera, slow-mo, a push in, one line from Santa, a hard cut to black.
// Render only: the sim gets no more time than task 178's staging gave it (SETTINGS.simBudget), nothing in
// stealth.js, sack.js or the grid is written, and a guard "cast" in a scene is only drawn somewhere else.
// Sprites on (task 180): Luke's injured / kneel / down frames, picked here after sprites3d has drawn.
// Sprites off: the old rig, staggered, squashed and tipped over as death.js did. Blood follows PortGfx.gore.
//
// Santa's line: dialogue.js `dying`, the entry tagged with the scene's name: ['santa', text, clip, scene].
//   The words are placeholders. Jamie's take plays the moment assets/audio/vo/<clip>_a.mp3 exists
//   (vo-san-death-shot, -dog, -wrench, -blast, -boss): no code change. The rebirth's line is the respawn quip
//   sound.js already has ("New Santa, who dis?", riff-116), said by play.js as he gets the controls back.
// Luke's later art (master bd8fcdd): Santa's blast_back sheet (scene 4) comes from the sprite pack; the overlay
//   sheets fx/impact, fx/blood and fx/explosion aren't in the pack yet, so tools/pack_death_fx.py packs them
//   into fx/death_fx_<name>.js (PortDeaths.sheet). S.fx() plays one: unlit, over the character, 4 frames.
// Sounds: WE.sfx.<cue> if sound.js has one by that name, else the existing sound named as the fallback.
// Review: #die=1..5 dies that way a moment after the floor loads; with #die in the address, keys 1 to 5
//   die on the spot and 6 saves a bag where he stands (so the rebirth plays). #deathtest runs the self-test.
//   #deaths=off switches the director off (death.js's own staging, as before this file).
window.PortDeaths = (function () {
  'use strict';
  const SETTINGS = {
    order: ['shot', 'dog', 'wrench', 'blast', 'boss'],   // #die=1..5
    files: ['shot', 'dog', 'wrench', 'blast', 'boss', 'rebirth', 'fx_impact', 'fx_blood', 'fx_explosion'],
    fx: {cell: 384, fps: 14},   // SPRITES.md section 9: 384 px cells, 4 x 4, played once at about 14 fps
    bars: .11, barsIn: .4,
    simBudget: .29,            // s of game time a death may run in slow-mo (task 178's: 1.3 s at .22)
    fpCam: {dist: 5.2, height: 3.1, look: .7},   // first person: the cutscene's own camera, behind and above
    counterKey: 'wolfepstein.santas',
    voVolume: .85,
  };
  const clamp = k => Math.max(0, Math.min(1, k));
  const ease = k => { k = clamp(k); return k * k * (3 - 2 * k); };
  const span = (t, a, b) => clamp((t - a) / (b - a));
  const lerp = (a, b, k) => a + (b - a) * k;
  const AZ = ((window.PortCamera && PortCamera.SETTINGS.angleDeg) || 42) * Math.PI / 180;
  // on the ground: toward the overhead camera (down the screen) and to the screen's right
  const TOCAM = {x: Math.sin(AZ), z: Math.cos(AZ)}, RIGHT = {x: Math.cos(AZ), z: -Math.sin(AZ)};
  const hash = new URLSearchParams(location.hash.slice(1)), query = new URLSearchParams(location.search);
  const param = n => query.get(n) ?? hash.get(n);

  // ---- the scenes (fx/death_*.js call define)
  const defs = new Map();
  function define(id, def) { defs.set(id, def); }
  const here = (document.currentScript && document.currentScript.src || '').replace(/[^/]*$/, '');
  function load(file) { const s = document.createElement('script'); s.src = here + file; s.async = false; document.head.appendChild(s); }

  // ---- Luke's overlay sheets (fx/death_fx_*.js call sheet; the sprite pack's own copy wins once it has one)
  const fxSheets = new Map(), fxTex = new Map();
  function sheet(key, uri) {
    const s = {key, image: null, ready: false};
    fxSheets.set(key, s);
    const img = new Image();
    img.onload = () => { s.image = img; s.ready = true; };
    img.src = uri;
  }
  function fxImage(key) {
    const p = window.SpritePack && SpritePack.sheet(key);
    if (p && p.ready) return p.image;
    const s = fxSheets.get(key);
    return s && s.ready ? s.image : null;
  }

  // ---- how many Santas so far (kept in this browser, like the save)
  let deaths = 0;
  try { deaths = Math.max(0, Math.floor(Number(localStorage.getItem(SETTINGS.counterKey)) || 0)); } catch (e) { /* storage blocked */ }
  const keep = () => { try { localStorage.setItem(SETTINGS.counterKey, String(deaths)); } catch (e) { /* storage blocked */ } };
  window.addEventListener('santa:death', () => { deaths++; keep(); });

  // ---- which scene for this death
  let forced = null;
  function sceneFor(info) {
    if (forced) { const id = forced; forced = null; return id; }
    const P3 = window.Port3D || {}, g = info.guard, c = info.cause;
    if (c === 'wrong_kill') return null;
    if ((g && g.boss) || c === 'finale' || (P3.boss && P3.boss.fighting)) return 'boss';
    if (c === 'bite' || (c === 'melee' && g && g.type === 'dog')) return 'dog';
    if (c === 'melee') return 'wrench';
    if (c === 'barrel' || c === 'blast' || c === 'grenade') return 'blast';
    return 'shot';
  }
  const lineFor = id => {
    const list = (typeof Dialogue !== 'undefined' && Dialogue.dying) || [];
    const l = list.find(q => q[3] === id);
    return l ? {text: l[1] || '', clip: l[2] || null} : {text: '', clip: null};
  };

  // ---- props, built once and reused (low-poly, flat shaded, like the rig; the post pass pixelates them with the world)
  let kitFor = null, kit = null;
  function makeKit(THREE) {
    if (kitFor === THREE) return kit;
    // lit by the scene, with a floor of their own colour like the sprites' (sprites3d light.floor), so they read at night
    const lam = color => new THREE.MeshLambertMaterial({color, emissive: color, emissiveIntensity: .42, flatShading: true});
    const M = {red: lam(0xc0283a), cream: lam(0xf1e6d0), green: lam(0x2f8f4e), gold: lam(0xe3c264), black: lam(0x17181d), band: lam(0x6e1220)};
    const mesh = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; return m; };
    const canvas = (w, h, draw) => { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; draw(cv.getContext('2d'), w, h); return cv; };
    const tex = (cv, pixel) => { const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
      if (pixel) { t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; } return t; };
    const dotTex = tex(canvas(64, 64, (c, w) => { const g = c.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
      g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.4, 'rgba(255,255,255,.5)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, w, w); }));
    const puffTex = tex(canvas(32, 32, (c, w) => { const g = c.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
      g.addColorStop(0, 'rgba(255,255,255,.9)'); g.addColorStop(.6, 'rgba(255,255,255,.45)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, w, w); }), true);
    const flatGeo = new THREE.PlaneGeometry(1, 1); flatGeo.rotateX(-Math.PI / 2);
    kitFor = THREE;
    kit = {
      // Santa's hat: origin at the middle of the brim's underside
      hat() {
        const g = new THREE.Group();
        g.add(mesh(new THREE.CylinderGeometry(.21, .22, .09, 10), M.cream, 0, .045, 0));
        const cone = mesh(new THREE.ConeGeometry(.19, .42, 8), M.red, -.03, .29, 0); cone.rotation.z = .22; g.add(cone);
        g.add(mesh(new THREE.SphereGeometry(.075, 8, 6), M.cream, -.13, .47, 0));
        return g;
      },
      // a present: green paper, gold ribbon, a bow; origin at its centre
      present() {
        const g = new THREE.Group(), s = .42;
        g.add(mesh(new THREE.BoxGeometry(s, s, s), M.green, 0, 0, 0));
        g.add(mesh(new THREE.BoxGeometry(s * 1.03, s * 1.03, s * .2), M.gold, 0, 0, 0));
        g.add(mesh(new THREE.BoxGeometry(s * .2, s * 1.03, s * 1.03), M.gold, 0, 0, 0));
        for (const x of [-.07, .07]) { const b = mesh(new THREE.SphereGeometry(.07, 6, 5), M.gold, x, s / 2 + .04, 0); b.scale.set(1.2, .7, .8); g.add(b); }
        g.userData.size = s;
        return g;
      },
      // the Yachtmaster's top hat (Luke's sheets settle it: a topper, not a bowler): origin at the middle of the brim's underside
      topper() {
        const g = new THREE.Group();
        g.add(mesh(new THREE.CylinderGeometry(.31, .31, .03, 14), M.black, 0, .015, 0));
        g.add(mesh(new THREE.CylinderGeometry(.2, .19, .34, 12), M.black, 0, .2, 0));
        g.add(mesh(new THREE.CylinderGeometry(.2, .2, .06, 12), M.band, 0, .06, 0));
        return g;
      },
      // one of Luke's overlay sheets, one cell showing: unlit, always facing the camera, over everything
      fx(key) {
        const img = fxImage(key);
        if (!img) return null;
        let base = fxTex.get(key);
        if (!base || base.image !== img) { base = tex(img, true); base.needsUpdate = true; fxTex.set(key, base); }
        const t = base.clone(); t.needsUpdate = true; t.repeat.set(.25, .25);
        const s = new THREE.Sprite(new THREE.SpriteMaterial({map: t, transparent: true, alphaTest: .5, depthTest: false, depthWrite: false, fog: false}));
        s.renderOrder = 8; s.userData.glow = true;
        s.userData.cell = (col, row) => t.offset.set(col / 4, 1 - (row + 1) / 4);
        return s;
      },
      // a soft additive light (the lamp, the bag's glow, embers)
      glow(o = {}) {
        const s = new THREE.Sprite(new THREE.SpriteMaterial({map: dotTex, color: o.color ?? 0xffffff, blending: THREE.AdditiveBlending, depthWrite: false,
          depthTest: o.depthTest ?? false, transparent: true, opacity: 0, fog: false}));
        s.scale.setScalar(o.size || 1); s.renderOrder = 6; s.userData.glow = true; return s;
      },
      // something painted on the deck (a scorch, a pool of light, a shadow): o.draw(ctx, w, h) on a canvas, laid
      // flat and turned so the canvas's top is the top of the screen
      decal(o) {
        const m = new THREE.Mesh(flatGeo, new THREE.MeshBasicMaterial({map: tex(canvas(o.w || 64, o.h || 64, o.draw), o.pixel !== false), transparent: true, opacity: 0,
          depthWrite: false, fog: !o.additive, blending: o.additive ? THREE.AdditiveBlending : THREE.NormalBlending, color: o.color ?? 0xffffff}));
        m.rotation.y = AZ; m.position.y = o.y ?? .03; m.renderOrder = o.order ?? 2; m.scale.set(o.size || 1, 1, (o.size || 1) * (o.h || 64) / (o.w || 64));
        if (o.additive) m.userData.glow = true;
        return m;
      },
      // a card that always faces the camera (the bag's tag)
      label(o) {
        const cv = canvas(o.w || 256, o.h || 96, o.draw);
        const s = new THREE.Sprite(new THREE.SpriteMaterial({map: tex(cv), transparent: true, depthTest: false, depthWrite: false, fog: false}));
        s.scale.set(o.size || 1.5, (o.size || 1.5) * cv.height / cv.width, 1); s.renderOrder = 7; s.userData.glow = true;
        s.userData.redraw = draw => { draw(cv.getContext('2d'), cv.width, cv.height); s.material.map.needsUpdate = true; };
        return s;
      },
      puff() {
        const s = new THREE.Sprite(new THREE.SpriteMaterial({map: puffTex, color: 0xb8b2a8, transparent: true, depthWrite: false, opacity: 0}));
        s.renderOrder = 5; return s;
      },
    };
    return kit;
  }

  // ---- after sprites3d has picked this frame's art: the scene's own frames for Santa and its cast
  let live = null, hooked = null;
  function hookSprites(SP) {
    if (!SP || hooked === SP || typeof SP.update !== 'function') return;
    hooked = SP;
    const update = SP.update;
    SP.update = function (dt, realDt, camera, ctx) {
      const r = update.apply(this, arguments);
      if (live) live.afterSprites(camera);
      return r;
    };
  }
  // Luke's "down" frame has Santa's hat lying beside him. When a scene has taken the hat (the dog, the
  // wrench), the same frame with the hat rubbed out: a copy of the sheet, the hat's own pixels cleared
  // (flood-filled from a point inside it, per facing row; 448-cell pixels), swapped in for that frame only.
  const HAT_AT = [[285, 366], [112, 395], [342, 330], [38, 285]], HAT_BOX = [62, 46];
  const hatlessTex = new Map();
  function hatless(THREE, key) {
    if (hatlessTex.has(key)) return hatlessTex.get(key);
    let tex = null;
    try {
      const sh = window.SpritePack && SpritePack.sheet(key), img = sh && sh.ready && sh.image;
      if (img) {
        const cv = document.createElement('canvas'); cv.width = img.naturalWidth; cv.height = img.naturalHeight;
        const c = cv.getContext('2d', {willReadFrequently: true}); c.drawImage(img, 0, 0);
        const cell = cv.width / 4, k = cell / 448;
        HAT_AT.forEach(([hx, hy], row) => {
          const x0 = Math.round(cell * 3 + (hx - HAT_BOX[0]) * k), y0 = Math.round(cell * row + (hy - HAT_BOX[1]) * k);
          const w = Math.round(HAT_BOX[0] * 2 * k), h = Math.round(HAT_BOX[1] * 2 * k);
          const x = Math.max(cell * 3, x0), y = Math.max(cell * row, y0), ww = Math.min(w, cell * 4 - x), hh = Math.min(h, cell * (row + 1) - y);
          const d = c.getImageData(x, y, ww, hh), a = d.data, at = (i, j) => (j * ww + i) * 4 + 3;
          let sx = Math.round(ww / 2), sy = Math.round(hh / 2), found = a[at(sx, sy)] > 0;
          for (let r = 1; r < 8 && !found; r++) for (let j = -r; j <= r && !found; j++) for (let i = -r; i <= r && !found; i++)
            if (a[at(sx + i, sy + j)] > 0) { sx += i; sy += j; found = true; }
          if (!found) return;
          const stack = [[sx, sy]];
          while (stack.length) {
            const [i, j] = stack.pop();
            if (i < 0 || j < 0 || i >= ww || j >= hh || !a[at(i, j)]) continue;
            a[at(i, j)] = 0;
            stack.push([i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]);
          }
          c.putImageData(d, x, y);
        });
        tex = new THREE.Texture(cv); tex.magFilter = tex.minFilter = THREE.NearestFilter; tex.generateMipmaps = false; tex.colorSpace = THREE.SRGBColorSpace; tex.needsUpdate = true;
      }
    } catch (e) { console.warn('deaths: no hatless frame', e); }
    hatlessTex.set(key, tex);
    return tex;
  }
  const ELEV = Math.atan2((window.PortCamera && PortCamera.SETTINGS.height) || 12.5, (window.PortCamera && PortCamera.SETTINGS.followDistance) || 11.3);
  const SANTA_FRAMES = {stand: ['walk', 0], sneak: ['sneak', 0], hurt1: ['inj', 0], hurt2: ['inj', 1], kneel: ['inj', 2], down: ['inj', 3],
    reach: ['throw', 0], pat: ['throw', 3],
    // thrown back by a blast (Luke's blast_back: blast_hit, airborne, crash, sprawl); [the sheet, the column, what to show without it]
    blast0: ['blast_back', 0, 'hurt2'], blast1: ['blast_back', 1, 'hurt2'], blast2: ['blast_back', 2, 'down'], blast3: ['blast_back', 3, 'down']};

  // ---- one scene, running
  function run(id, def, half, detail, host) {
    const {THREE, scene, opts} = host, player = opts.player, santa = opts.santa;
    const K = makeKit(THREE), P3 = () => window.Port3D || {};
    const owned = [], puppets = [], puffs = [], fired = new Set(), hidden = [], overlays = [];
    const v3 = new THREE.Vector3(), fwd = new THREE.Vector3();
    let failed = false, ended = false, cam = null, camWas = null, W = 1, H = 1, kneelK = 0, fallK = 0, tinted = false, spoken = false;
    const line = half === 'death' ? lineFor(id) : {text: '', clip: null};
    const sprites = () => { const SP = P3().sprites; return SP && SP.enabled && SP.santa ? SP : null; };
    const guard = fn => { if (failed) return; try { fn(); } catch (e) { failed = true; console.error('deaths: scene ' + id, e); } };

    const S = {
      id, half, def, info: detail, THREE, scene, t: 0, dt: 0, TOCAM, RIGHT, AZ, ease, span, lerp, clamp,
      px: player.x, pz: player.y, angle: player.angle, player,
      get P3() { return P3(); }, get gore() { return !window.PortGfx || PortGfx.gore; }, get spritesOn() { return !!sprites(); },
      get firstPerson() { return !!cam && !cam.isOrthographicCamera; },
      // Santa: where and how he's drawn this frame (frame: stand | hurt1 | hurt2 | kneel | down | reach | pat)
      santa: {frame: half === 'death' ? 'hurt1' : 'stand', face: null, x: player.x, z: player.y, y: 0, size: 1, squash: 1, hidden: false, hat: true, tint: null, arms: 0, row: null},
      cam: {x: player.x, y: 0, z: player.y, zoom: 1},
      dark: 0, hole: null, shake: 0, beat: null, bars: 1,
      once(key, at) { if (S.t < at || fired.has(key)) return false; fired.add(key); return true; },
      // WE.sfx.<cue> when sound.js has it, else the existing sound `fallback`
      sfx(cue, fallback, ...args) { const fx = window.WE && WE.sfx; if (!fx) return; const f = fx[cue] || fx[fallback]; if (f) f(...args); },
      add(obj) { scene.add(obj); owned.push(obj); return obj; },
      prop(kind, o) { return S.add(K[kind](o)); },
      // One of Luke's overlays (fx/impact, fx/blood, fx/explosion) at a point in the world: `row` of the sheet,
      // its 4 columns once (o.frames: [[col, row], ...] for the 8-frame fireball), then gone. o.scale on top of
      // the characters' own scale. Blood obeys the B switch. Returns null when the sheet isn't in (or blood's off).
      fx(key, row, x, y, z, o = {}) {
        if (key === 'fx/blood' && !S.gore) return null;
        const s = K.fx(key);
        if (!s) return null;
        S.add(s);
        const f = {s, t: -(o.delay || 0), fps: o.fps || SETTINGS.fx.fps, frames: o.frames || [0, 1, 2, 3].map(c => [c, row]), x, y, z, scale: o.scale || 1, hold: o.hold || 0, key};
        s.visible = false; overlays.push(f);
        return f;
      },
      get overlays() { return overlays; },
      // a little cloud: dust where something lands, smoke, his breath
      puff(x, y, z, o = {}) {
        const s = puffs.find(p => p.t >= p.life) || (() => { const n = {s: S.add(K.puff()), t: 9, life: 1}; puffs.push(n); return n; })();
        Object.assign(s, {t: 0, life: o.life || .7, x, y, z, vx: o.vx || 0, vy: o.vy ?? .5, vz: o.vz || 0, size: o.size || .4, grow: o.grow ?? 1.2, alpha: o.alpha ?? .55});
        s.s.material.color.set(o.color ?? 0xb8b2a8);
      },
      dust(x, z, n = 5, o = {}) { for (let i = 0; i < n; i++) { const a = i / n * 6.283 + x; S.puff(x + Math.cos(a) * .25, .12, z + Math.sin(a) * .25, {vx: Math.cos(a) * .7, vz: Math.sin(a) * .7, vy: .25, life: .55, size: .32, ...o}); } },
      // world to the overlay's pixels (this frame's camera, pushed in)
      project(x, y, z) { if (!cam) return {x: W / 2, y: H / 2}; v3.set(x, y, z).project(cam); return {x: (v3.x + 1) / 2 * W, y: (1 - v3.y) / 2 * H}; },
      get ppt() { if (!cam) return 78; return cam.isOrthographicCamera ? H * cam.zoom / (cam.top - cam.bottom) : H / (2 * Math.tan(cam.fov * Math.PI / 360) * (SETTINGS.fpCam.dist / S.cam.zoom + 2)); },
      // A point on a billboard sprite standing at (x, z): r tiles to the screen's right of its feet and u
      // tiles up the screen (the art is a picture from the overhead camera, so it has no true heights).
      // In front of the quad by `pull`. For hanging a prop on a sprite: a hat on the dog's head.
      onSprite(x, z, r, u, pull = .12) {
        if (S.firstPerson) { const k = 1.36; return {x: x + RIGHT.x * r * k + TOCAM.x * pull, y: u * k, z: z + RIGHT.z * r * k + TOCAM.z * pull}; }
        return {x: x + RIGHT.x * r + TOCAM.x * pull, y: u / Math.cos(ELEV) + pull * Math.tan(ELEV), z: z + RIGHT.z * r + TOCAM.z * pull};
      },
      free(x, z) { const w = P3().world; return !w || !w.canOccupy || w.canOccupy(x, z); },
      // how far it's clear from (x, z) along (dx, dz), up to max tiles
      runway(x, z, dx, dz, max = 5) { let d = 0; while (d < max && S.free(x + dx * (d + .5), z + dz * (d + .5))) d += .5; return d; },
      // A guard to act in the scene: the killer if he's the right type, else the nearest one of that type on
      // the floor. He is only DRAWN where the scene puts him (his model and sprite); stealth.js's guard never moves.
      cast(types, prefer) {
        const guards = P3().guards || [], actors = P3().actors || [];
        const d = q => Math.hypot(q.x - player.x, q.y - player.y), ok = q => types.includes(q.type) && !q.boss;
        let g = prefer && ok(prefer) ? prefer : null;
        if (!g) {
          const list = guards.filter(ok), up = list.filter(q => q.state !== 'dead' && q.state !== 'ko' && !q.bagged);
          const near = arr => arr.reduce((a, q) => !a || d(q) < d(a) ? q : a, null);
          g = near(up) || near(list);
        }
        const i = guards.indexOf(g);
        if (!g || !actors[i]) return null;
        const p = {g, i, group: actors[i].group, cone: actors[i].cone, kind: (window.PortSprites && PortSprites.KIND[g.type]) || null,
          x: g.x, z: g.y, y: 0, angle: g.angle, frame: null, on: true, stride: 0, row: null, own: g === prefer};
        puppets.push(p);
        return p;
      },
    };

    const api = {
      id, line: line.text, clip: line.clip,
      get duration() { return failed ? 0 : def.duration; },
      get failed() { return failed; },
      stage: S,
      update(dt, t) {
        S.dt = dt; S.t = t;
        guard(() => def.update && def.update(S, t, dt));
        const f = S.santa.frame, flat = f === 'down' || f === 'blast2' || f === 'blast3', tk = f === 'kneel' || flat ? 1 : 0, tf = flat ? 1 : 0;
        // the overlays: the characters' scale (a 384 px cell beside their 448), one cell at a time
        const tiles = SETTINGS.fx.cell / 448 * ((window.PortSprites && PortSprites.SETTINGS.cellTiles) || 2.86) * (S.firstPerson ? 1.36 : 1);
        for (const o of overlays) {
          o.t += dt;
          const i = Math.floor(o.t * o.fps), on = o.t >= 0 && o.t < o.frames.length / o.fps + o.hold;
          o.s.visible = on;
          if (!on) continue;
          const c = o.frames[Math.min(i, o.frames.length - 1)];
          o.s.userData.cell(c[0], c[1]); o.s.position.set(o.x, o.y, o.z); o.s.scale.setScalar(tiles * o.scale);
        }
        kneelK += (tk - kneelK) * (1 - Math.exp(-dt * 10)); fallK += (tf - fallK) * (1 - Math.exp(-dt * 8));
        if (tf && fallK > .985) fallK = 1;
        if (line.text && def.line && !spoken && t >= def.line.at) { spoken = true; if (line.clip && window.WE && WE.voice) WE.voice(line.clip, SETTINGS.voVolume); }
        for (const p of puffs) {
          p.t += dt;
          const k = p.t / p.life, on = k < 1;
          p.s.visible = on;
          if (!on) continue;
          p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vx *= .94; p.vz *= .94;
          p.s.position.set(p.x, p.y, p.z); p.s.scale.setScalar(p.size * (1 + p.grow * k)); p.s.material.opacity = p.alpha * Math.sin(Math.PI * Math.sqrt(k));
        }
        S.shake = Math.max(0, S.shake - dt * 1.1);
      },
      // After visuals.update, before sprites3d and the render: Santa and the cast where the scene has them.
      pose() {
        if (failed) return;
        hookSprites(P3().sprites);
        const A = S.santa, sp = !!sprites(), rig = santa.userData.rig;
        santa.visible = !A.hidden && !player.inBox;   // in first person too: this shot has its own camera
        santa.position.set(A.x, A.y + (sp ? 0 : .2 * fallK), A.z);
        if (A.face != null) santa.rotation.y = Math.PI / 2 - A.face;
        santa.rotation.order = 'YXZ';   // topple about his own shoulders, whichever way he's facing
        santa.rotation.z = A.frame === 'hurt1' || A.frame === 'hurt2' ? Math.sin(S.t * 40) * .09 : 0;
        santa.rotation.x = -Math.PI / 2 * fallK;
        if (!sp && (A.frame === 'blast0' || A.frame === 'blast1')) santa.rotation.x = -.9;   // the old rig, in the air: tipped back, feet first
        santa.scale.set(A.size, A.size * A.squash * (sp ? 1 : 1 - .3 * kneelK * (1 - fallK)), A.size);
        if (rig && rig.hat) rig.hat.visible = A.hat;
        if (rig && rig.arms) { rig.arms[0].rotation.z = -.28 - A.arms; rig.arms[1].rotation.z = .28 + A.arms; }
        for (const p of puppets) {
          p.group.visible = p.on;
          if (p.cone) p.cone.visible = false;
          if (!p.on) continue;
          p.group.position.set(p.x, p.y + (sp && p.y > 0 ? .2 : 0), p.z);
          p.group.rotation.y = Math.PI / 2 - p.angle;
          const r = p.group.userData.rig;
          if (r && !sp) {   // the old rig: on his feet whatever stealth.js says, legs going when the scene walks him
            r.body.quaternion.identity(); r.body.position.y = 0;
            const sw = Math.sin(p.stride * 9) * .6;
            if (r.legs) r.legs.forEach((leg, i) => { leg.rotation.x = p.stride ? sw * (r.dog ? (i % 2 ? 1 : -1) : (i ? 1 : -1)) : 0; });
          }
        }
        guard(() => def.pose && def.pose(S));
      },
      afterSprites(camera) {
        const SP = sprites();
        if (failed || ended || !SP || !window.PortSprites) return;
        camera.getWorldDirection(fwd);
        const A = S.santa, sb = SP.santa;
        if (sb.mesh.visible) {
          let f = SANTA_FRAMES[A.frame] || SANTA_FRAMES.stand;
          if (f[2]) { const bs = window.SpritePack && SpritePack.sheet('santa/' + f[0]); if (!bs || !bs.ready) f = SANTA_FRAMES[f[2]]; }   // no blast_back sheet: the injured frames
          A.row = PortSprites.facingRow(fwd.x, fwd.z, A.face != null ? A.face : player.angle, A.row == null ? SP.santaAnim.row : A.row);
          const key = 'santa/' + (f[0] === 'inj' ? (S.gore ? 'injured_down' : 'injured_down_clean') : f[0]);
          SP.setFrame(sb, key, f[1], A.row);
          if (A.frame === 'down' && !A.hat) {   // the hat's gone: the frame without the one lying beside him
            const bare = hatless(THREE, key), t = sb.mat.map;
            if (bare && t) { bare.repeat.copy(t.repeat); bare.offset.copy(t.offset); sb.mat.map = bare; }
          }
          if (A.tint) { sb.u.spFlash.value.set(A.tint[0], A.tint[1], A.tint[2], A.tint[3]); tinted = true; }
          else if (tinted) { sb.u.spFlash.value.set(1, 1, 1, 0); tinted = false; }
        }
        for (const p of puppets) {
          const b = SP.guards && SP.guards[p.i];
          if (!p.on || !p.frame || !b || !b.mesh.visible || !p.kind) continue;
          p.row = PortSprites.facingRow(fwd.x, fwd.z, p.angle, p.row == null ? b.a.row : p.row);
          SP.setFrame(b, p.kind + '/' + p.frame[0], p.frame[1], p.row);
        }
      },
      // The camera for this render only: the push in on whatever the scene is looking at.
      shot(camera) {
        if (failed) return;
        cam = camera;
        const c = S.cam, sh = S.shake;
        const jx = (Math.random() - .5) * sh, jy = (Math.random() - .5) * sh;
        if (camera.isOrthographicCamera) {
          camWas = {x: camera.position.x, y: camera.position.y, z: camera.position.z, zoom: camera.zoom};
          camera.position.x += c.x - player.x + RIGHT.x * jx; camera.position.y += (c.y || 0) + jy; camera.position.z += c.z - player.y + RIGHT.z * jx;
          camera.zoom *= c.zoom; camera.updateProjectionMatrix();
        } else {   // first person: the rig sets it afresh every frame; only the arms it carries need putting back
          const F = SETTINGS.fpCam, w = P3().world, want = F.dist / c.zoom;
          let d = want;   // indoors: in until there's no wall between the lens and him, and under the ceiling
          if (w && w.lineOfSight) while (d > 1 && !w.lineOfSight(c.x, c.z, c.x + TOCAM.x * d, c.z + TOCAM.z * d)) d -= .4;
          const h = d < want - .01 ? Math.min(1.9, .9 + d * .4) : F.height / c.zoom + .4;
          camera.position.set(c.x + TOCAM.x * d + RIGHT.x * jx, (c.y || 0) + h + jy, c.z + TOCAM.z * d + RIGHT.z * jx);
          camera.lookAt(c.x, (c.y || 0) + F.look, c.z);
          for (const o of camera.children) if (o.visible) { o.visible = false; hidden.push(o); }
        }
        camera.updateMatrixWorld();
      },
      unshot(camera) {
        while (hidden.length) hidden.pop().visible = true;
        if (!camWas) return;
        camera.position.set(camWas.x, camWas.y, camWas.z); camera.zoom = camWas.zoom; camera.updateProjectionMatrix(); camera.updateMatrixWorld();
        camWas = null;
      },
      draw(ctx, w, h) {
        if (failed) return;
        W = w; H = h;
        const t = S.t, fs = Math.max(12, Math.floor(h / 28)), cut = def.cut != null && t >= def.cut;
        ctx.save();
        ctx.textAlign = 'center';
        if (!cut) {
          guard(() => def.draw && def.draw(S, ctx, w, h));
          if (half === 'death' && def.hit !== false) {   // the blow that did it
            const hit = Math.max(0, 1 - t / .5);
            if (hit > 0) {
              const g = ctx.createRadialGradient(w / 2, h / 2, h * .2, w / 2, h / 2, h * .75), c = S.gore ? '160,0,0' : '255,236,200';
              g.addColorStop(0, `rgba(${c},0)`); g.addColorStop(1, `rgba(${c},${(S.gore ? .6 : .4) * hit})`);
              ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
            }
          }
          if (S.dark > 0) {   // the world going dark, but for what the scene keeps lit
            if (S.hole) {
              const p = S.project(S.hole.x, S.hole.y || 0, S.hole.z), r = Math.max(4, S.hole.r * h);
              const g = ctx.createRadialGradient(p.x, p.y, r * .45, p.x, p.y, r);
              g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,0,${S.dark})`);
              ctx.fillStyle = g;
            } else ctx.fillStyle = `rgba(0,0,0,${S.dark})`;
            ctx.fillRect(0, 0, w, h);
          }
        } else { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w, h); }   // the hard cut
        if (def.fadeIn) { const dk = 1 - span(t, .05, def.fadeIn); if (dk > 0) { ctx.fillStyle = `rgba(0,0,0,${dk})`; ctx.fillRect(0, 0, w, h); } }
        const bar = h * SETTINGS.bars * S.bars * (half === 'death' ? ease(span(t, 0, SETTINGS.barsIn)) : 1);
        ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w, bar); ctx.fillRect(0, h - bar, w, bar);
        guard(() => def.over && def.over(S, ctx, w, h, fs));
        if (line.text && def.line && t >= def.line.at && !cut) {
          ctx.globalAlpha = Math.min(1, (t - def.line.at) * 4);
          ctx.font = `italic ${Math.floor(fs * .95)}px monospace`;
          ctx.fillStyle = '#000'; ctx.fillText('SANTA: ' + line.text, w / 2 + 1, h * .82 + 2, w - fs * 2);
          ctx.fillStyle = '#f2e6c4'; ctx.fillText('SANTA: ' + line.text, w / 2, h * .82, w - fs * 2);
          ctx.globalAlpha = 1;
        }
        if (!cut && (half !== 'rebirth' || t >= ((window.PortDeath && PortDeath.REBIRTH_LOCK) || 0))) { ctx.font = `${Math.floor(fs * .7)}px monospace`;   // playtest 5: no skip line while the rebirth can't be skipped (death.js)
          ctx.fillStyle = 'rgba(233,220,194,.7)'; ctx.fillText(window.PortGamepad && PortGamepad.k ? PortGamepad.k('SPACE TO SKIP', 'A TO SKIP') : window.PortGamepad && PortGamepad.enabled ? 'A TO SKIP' : 'SPACE TO SKIP', w / 2, h * .955, w - fs * 2); }
        ctx.restore();
      },
      // the sim's speed: slow-mo for def.slow = [scale, seconds], then stopped
      scale() { const [k, until] = def.slow || [.22, 1]; return half === 'death' && !failed && S.t < until ? k : 0; },
      beat() {
        if (half === 'rebirth') return S.beat || 'bag';
        return fallK >= .93 ? 'down' : kneelK > .5 ? 'kneel' : 'stagger';
      },
      end() {
        if (ended) return;
        ended = true;
        try { if (def.end) def.end(S); } catch (e) { console.error('deaths: scene ' + id, e); }
        for (const o of owned) {
          scene.remove(o);
          if (o.isSprite) {
            // Glow and puff maps belong to the kit. Labels and atlas clones own their map.
            if (o.userData.redraw || o.userData.cell) o.material.map.dispose();
            o.material.dispose();
          }
        }
        const rig = santa.userData.rig, SP = P3().sprites;
        if (rig && rig.hat) rig.hat.visible = true;
        if (SP && SP.santa && SP.santa.u) SP.santa.u.spFlash.value.set(1, 1, 1, 0);
        if (live === api) live = null;
      },
    };
    guard(() => def.setup && def.setup(S));
    if (failed) { api.end(); return null; }
    live = api;
    return api;
  }

  // death.js's one hook. half: 'death' (detail: santa:death's) or 'rebirth' (santa:rebirth's, plus mesh: the bag).
  // Returns the scene to stage, or null: then death.js stages it itself, as it did before this file.
  function direct(half, detail, host) {
    try {
      if (live) live.end();
      if (!window.Port3D || off) return null;
      let id = half === 'rebirth' ? 'rebirth' : sceneFor(detail), def = id && defs.get(id);
      if (def && def.ready && !def.ready(detail, window.Port3D)) { id = 'shot'; def = defs.get(id); }   // nobody on the floor to play it
      if (!def) return null;
      if (half === 'death' && (def.slow || [.22, 1])[0] * (def.slow || [.22, 1])[1] > SETTINGS.simBudget + 1e-6) console.warn('deaths: ' + id + ' runs the sim longer than the budget');
      return run(id, def, half, detail, host);
    } catch (e) { console.error('deaths:', e); return null; }
  }

  // ---- review: #die=1..5, and with #die in the address keys 1..5 (die) and 6 (save a bag here)
  const CAUSE = {shot: ['shot', ['guard', 'officer']], dog: ['bite', ['dog']], wrench: ['melee', ['dockhand', 'steward']], blast: ['barrel', null], boss: ['finale', null]};
  function die(which) {
    const P3 = window.Port3D, id = typeof which === 'number' ? SETTINGS.order[which - 1] : which;
    if (!P3 || !CAUSE[id] || !defs.has(id) || P3.death.active || P3.sack.dead || P3.health <= 0) return false;
    const [cause, types] = CAUSE[id];
    const near = types && P3.guards.filter(g => types.includes(g.type) && !g.boss && g.state !== 'dead' && !g.bagged)
      .reduce((a, g) => !a || Math.hypot(g.x - P3.player.x, g.y - P3.player.y) < Math.hypot(a.x - P3.player.x, a.y - P3.player.y) ? g : a, null);
    forced = id;
    P3.adapter.hurtPlayer(1e6, cause, near);
    return true;
  }
  function saveHere() {
    const P3 = window.Port3D;
    if (!P3 || P3.death.active) return false;
    P3.sack.save({id: 'cp_die_review', x: P3.player.x - .5, y: P3.player.y - 1.3});
    return true;
  }
  const off = ['off', '0', 'false', 'no'].includes(String(param('deaths')).toLowerCase());   // #deaths=off: task 178's staging, for comparison
  const review = param('die');
  if (review !== null) {
    window.addEventListener('keydown', e => {
      const P3 = window.Port3D;
      if (e.repeat || !P3 || P3.death.active || (window.Elfcom && Elfcom.active) || P3.sack.active || P3.drop.active) return;
      const n = /^Digit([1-6])$/.exec(e.code);
      if (!n) return;
      if (n[1] === '6') { if (saveHere()) P3.play.say('BAG SAVED HERE · 1-5 TO DIE', '#8ef', 2); } else die(Number(n[1]));
    });
    const n = Number(review);
    if (n >= 1 && n <= 5) {
      let waited = 0;
      const tick = setInterval(() => {
        const P3 = window.Port3D;
        if (!P3 || !P3.player || P3.drop.active || (window.Elfcom && Elfcom.active) || !defs.has(SETTINGS.order[n - 1])) return;
        if ((waited += .2) < 1.6) return;
        clearInterval(tick);
        if (param('bag') !== null) saveHere();
        die(n);
      }, 200);
    }
  }

  for (const f of SETTINGS.files) load('fx/death_' + f + '.js');
  if (param('deathtest') !== null) load('fx/death_selftest.js');

  return {define, sheet, fxImage, direct, die, saveHere, sceneFor, lineFor, SETTINGS, TOCAM, RIGHT, defs,
    get scene() { return live; }, get deaths() { return deaths; }, get santaNo() { return deaths + 1; },
    resetCount() { deaths = 0; keep(); }, set force(id) { forced = id; }};
}());
