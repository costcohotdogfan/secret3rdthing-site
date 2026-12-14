// Task 186: in-between frames for Luke's sprites, and a little secondary motion.
//
// Luke's cycles are four poses. tools/tween_sprites.py fills each in (RIFE optical-flow
// interpolation, with fallbacks) and writes assets/sprites_luke/tween/: one sheet per
// animation with every frame in play order, and tweens.json saying which column is what.
// This file plays them. It is loaded by the one marked block at the end of sprites3d.js
// create(), which hands over its setFrame and place; nothing else in the game knows about it.
// Render only: the frame a sprite reports (frameOf, onFrame events, b.sheet / b.col) is
// still Luke's column, so everything hung off frame changes fires exactly as before.
//
//   T, or #tweens=off / =on      the switch (kept in this browser; off by default since 2026-11-16)
//   PortTweens.SETTINGS          every number below, live
//   PortTweens.status()          {manifest, total, loaded, failed}  (all zero until the switch is first on: see load())
//
// No pack (assets/sprites_luke/tween/pack/tweens.js missing) or switch off: Luke's four
// frames, exactly as task 180 drew them.
//
// How a frame is chosen
//   * walk, sneak and the low-health limp advance by distance walked (sprites3d.js), so the
//     in-between is picked from the same distance: twelve frames a cycle instead of four,
//     and the cadence follows his speed by itself (24 a second at Santa's run).
//   * a one-shot Santa plays himself (the hook, a punch) shows every frame at SETTINGS.fps.
//   * anything timed by the gameplay clock (the throw, the sack swing, a guard's strike,
//     kneel -> down) plays its in-betweens straight after the key changes, at chaseFps.
//   * where two frames meet with nothing between them (walk -> aim, a stop), the old frame
//     is dithered over the new one for SETTINGS.blend seconds.
window.PortTweens = (function () {
  'use strict';
  const SETTINGS = {
    fps: 24,           // one-shots: frames a second (a 4-pose shot becomes 10 frames)
    oneShot: 'fps',    // 'fps': every frame at `fps` (the hook lasts .42 s, was .33); 'keep': Luke's key timing, in-betweens squeezed between (36 a second)
    chaseFps: 36,      // clock-driven moves: in-betweens a second, played after the key changes (the key lands 2 / chaseFps late)
    blend: .05,        // s: the dither cross-fade at a join with no in-betweens (0: off)
    motion: true,      // the secondary motion below
    bob: 0,            // the drawn walk poses already lift the feet; moving the whole card breaks floor contact
    lean: .045,        // rad: the most a sprite tips into its sideways movement
    leanPer: .02,      // rad per tile / s of sideways speed
    leanEase: 9,       // 1 / s: how fast the lean follows
    stillGrace: .12,   // s a guard may stand between steps before his cycle counts as stopped
    walkHold: .55,     // walk / sneak / limp loops: share of each step Luke's pose is held (feet planted) before the in-betweens play
                       // as a quick move to the next pose. 0: evenly spaced (reads as gliding, Jamie 2026-11-14); 1: Luke's 4 frames only
  };
  // a step's progress with the key held: 0 for the first walkHold of it, then 0..1 over the rest
  const held = f => { const k = Math.min(.99, Math.max(0, SETTINGS.walkHold)); return f <= k ? 0 : (f - k) / (1 - k); };
  const KEY = 'wolfepstein.tweens';
  // Off unless asked for (Luke, 2026-11-16: the blended in-betweens read as two poses laid over each other; his own four
  // poses, timed slower in sprites3d.js, look right). T or #tweens=on still turns them on, and a browser's stored choice wins.
  let on = false, fromUrl = false, dbg = false;   // dbg: #spritedebug, what Santa's sprite is showing (task 210)
  try { const v = localStorage.getItem(KEY); if (v === 'off') on = false; else if (v === 'on') on = true; } catch (e) { /* storage blocked */ }
  for (const part of [location.search.slice(1), location.hash.slice(1)]) {
    const q = new URLSearchParams(part);
    if (q.has('tweens')) { on = !['off', '0', 'false', 'no'].includes(String(q.get('tweens')).toLowerCase()); fromUrl = true; }
    if (q.has('spritedebug')) dbg = true;
    if (q.has('walkhold') && Number.isFinite(+q.get('walkhold'))) SETTINGS.walkHold = Math.min(1, Math.max(0, +q.get('walkhold')));
  }
  // [ and ] : walk timing, live (Jamie 2026-11-14). Kept in this browser like T.
  const HOLD_KEY = 'wolfepstein.walkhold';
  try { const v = parseFloat(localStorage.getItem(HOLD_KEY)); if (Number.isFinite(v) && !/walkhold/.test(location.href)) SETTINGS.walkHold = v; } catch (e) { /* storage blocked */ }

  // ---- the pack: tweens.js (tweens.json as a script), then one script per sheet
  const base = (window.WE_ASSET_BASE || '') + 'assets/sprites_luke/tween/pack/';
  const sheets = new Map(), failed = [], waiting = [];
  let manifest = null, pending = 0, settled = null;
  const ready = new Promise(r => { settled = r; });
  const status = () => ({manifest: !!manifest, total: sheets.size, loaded: [...sheets.values()].filter(s => s.ready).length, failed: failed.slice()});
  const settle = () => { if (--pending <= 0) settled(status()); };
  window.SpriteTweens = {add(key, uri) {
    const s = sheets.get(key); if (!s) return;
    const img = new Image();
    img.onload = () => { s.image = img; s.ready = true; settle(); };
    img.onerror = () => { failed.push(key); settle(); };
    img.src = uri;
  }};
  function script(src, onerror, onload) {
    const tag = document.createElement('script'); tag.src = src; tag.async = true; tag.onerror = onerror; if (onload) tag.onload = onload;
    document.head.appendChild(tag);
  }
  // Fetched only once the switch is on (2026-12-13): the pack is 40 MB and the switch has been off by default since
  // 2026-11-16, so a visitor who never presses T no longer downloads it. Turned on mid-game, each sprite keeps Luke's four
  // frames until its tween sheet is in (setFrameInner: no texture yet, the base frame), as it did while the pack was loading.
  let asked = false;
  function load() {
    if (asked) return;
    asked = true;
    script(base + 'tweens.js', () => settled(status()), () => {
      manifest = window.SPRITE_TWEENS || null;
      if (!manifest) { settled(status()); return; }
      for (const [key, d] of Object.entries(manifest.sheets)) {
        if (!d.pack || !(window.SpritePack && SpritePack.sheet(key))) { if (d.pack) waiting.push(key); continue; }   // a character the game's pack hasn't got yet (the Yachtmaster): made, not loaded
        sheets.set(key, {key, cols: d.cols, rows: d.rows, keys: d.keys, paths: d.paths, loop: d.loop || null, w: d.pack.w, h: d.pack.h, cell: d.pack.cell,
          file: d.pack.file, image: null, ready: false, tex: null});
      }
      pending = sheets.size;
      if (!pending) settled(status());
      for (const s of sheets.values()) script(base + s.file, () => { failed.push(s.key); settle(); });
    });
  }
  if (on) load();

  let toast = null, toastT = 0;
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
  function set(v, quiet) {
    on = !!v;
    if (on) load();
    if (!quiet) { try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch (e) { /* storage blocked */ } say(on ? 'SMOOTH SPRITES ON' : 'SMOOTH SPRITES OFF (LUKE\'S 4 FRAMES)'); }
  }
  window.addEventListener('keydown', e => {
    if ((e.code !== 'BracketLeft' && e.code !== 'BracketRight') || e.ctrlKey || e.metaKey || e.altKey || !h) return;
    if ((window.Elfcom && Elfcom.active) || /^(INPUT|TEXTAREA)$/.test((e.target && e.target.tagName) || '')) return;
    const v = Math.round(Math.min(1, Math.max(0, SETTINGS.walkHold + (e.code === 'BracketRight' ? .1 : -.1))) * 10) / 10;
    SETTINGS.walkHold = v;
    try { localStorage.setItem(HOLD_KEY, String(v)); } catch (err) { /* storage blocked */ }
    say('WALK ' + (v === 0 ? 'GLIDE (EVEN)' : v >= 1 ? "LUKE'S 4 POSES ONLY" : 'HOLD ' + Math.round(v * 100) + '%') + '   [ - ]  +');
  });
  window.addEventListener('keydown', e => {
    if (e.code !== 'KeyT' || e.repeat || e.ctrlKey || e.metaKey || e.altKey || !h) return;
    if ((window.Elfcom && Elfcom.active) || /^(INPUT|TEXTAREA)$/.test((e.target && e.target.tagName) || '')) return;
    set(!on);
  });

  // ---- playing them (attach: sprites3d.js hands over its internals)
  let h = null;
  const stats = {tweened: 0, joins: 0, chases: 0};
  const state = b => b.tw || (b.tw = {sheet: '', key: -1, lead: -1, path: null, t0: 0, cyc: 0, walking: false, dist: NaN, still: 0, seen: 0,
    shot: null, tex: new Map(), ghost: null, ghostEnd: 0, lean: 0, px: NaN, pz: NaN, pt: 0});
  // the in-between columns from key a to key b (a segment made the other way round is played backwards)
  function pathOf(T, a, b) {
    const p = T.paths[a + '>' + b];
    if (p) return p;
    const r = T.paths[b + '>' + a];
    return r ? (T.rev || (T.rev = {}))[b + '>' + a] || (T.rev[b + '>' + a] = r.slice().reverse()) : null;
  }
  function texture(T) {
    if (!T.tex && T.ready) {
      const THREE = h.THREE, t = new THREE.Texture(T.image);
      t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true;
      T.tex = t;
    }
    return T.tex;
  }
  // Where in its cycle is this sprite, if something continuous says so? -> {to: the next key, f: 0..1 toward it}
  function phase(b, st, key, col, T, now) {
    const S = h.S;
    if (b === h.sb) {
      const A = h.SA, sh = A.shot;
      if (sh && key === 'santa/' + sh.sheet) {
        if (st.shot !== sh) {   // a new one-shot: every frame of it at SETTINGS.fps
          st.shot = sh;
          const p = sh.frames.length > 1 && sh.frames[0] !== sh.frames[1] && pathOf(T, sh.frames[0], sh.frames[1]);
          if (p && SETTINGS.oneShot === 'fps') sh.fps = Math.min(sh.fps, SETTINGS.fps / (p.length + 1));
        }
        const x = sh.t * sh.fps, i = Math.floor(x);
        if (i < sh.frames.length - 1 && sh.frames[i] === col && sh.frames[i + 1] !== col) return {to: sh.frames[i + 1], f: x - i};
        return null;
      }
      if (!sh && T.loop && A.idle < S.idleAfter) {
        const stride = key === 'santa/sneak' ? S.stride.sneak : key === 'santa/walk' ? S.stride.walk : S.stride.hurt, n = T.loop.length;
        const p = A.dist / stride * n, i = Math.floor(p) % n;
        if (T.loop[i] === col) return {to: T.loop[(i + 1) % n], f: held(p - Math.floor(p)), cyc: (p % n) / n};
      }
      return null;
    }
    if (b.a && T.loop && key.endsWith('/walk')) {
      if (b.a.dist !== st.dist) { st.dist = b.a.dist; st.still = now; }
      if (now - st.still > SETTINGS.stillGrace) return null;
      const n = T.loop.length, p = b.a.dist / S.stride[b.kind] * n, i = Math.floor(p) % n;
      if (T.loop[i] === col) return {to: T.loop[(i + 1) % n], f: held(p - Math.floor(p)), cyc: (p % n) / n};
    }
    return null;
  }
  // the last frame, dithered over the new one for a moment (lit and shaded exactly as the sprite is)
  function ghostOf(b, st) {
    if (st.ghost) return st.ghost;
    const THREE = h.THREE, mat = h.spriteMaterial(), inner = mat.onBeforeCompile, fade = {value: 0};
    mat.onBeforeCompile = shader => {
      inner(shader);
      if (!shader.fragmentShader.includes('void main() {')) return;
      shader.uniforms.twFade = fade;
      shader.fragmentShader = 'uniform float twFade;\n' + shader.fragmentShader.replace('void main() {',
        'void main() {\n { vec2 twP = floor(gl_FragCoord.xy); if (fract(twP.x * 0.5 + twP.y * 0.75) + 0.125 > twFade) discard; }');
    };
    mat.customProgramCacheKey = () => 'luke-sprite-tween-ghost';
    mat.polygonOffset = true; mat.polygonOffsetFactor = -2; mat.polygonOffsetUnits = -2;
    const mesh = new THREE.Mesh(b.mesh.geometry, mat);
    mesh.name = 'sprite-tween-ghost'; mesh.castShadow = false; mesh.visible = false;
    b.mesh.add(mesh);     // rides the sprite: same place, same stretch, hidden when it is
    return st.ghost = {mesh, mat, fade, tex: new Map()};
  }
  function startGhost(b, st, now) {
    const src = b.mat.map;
    if (!(SETTINGS.blend > 0) || !src || !src.image || src.image.width < 2) return;
    const g = ghostOf(b, st);
    let t = g.tex.get(src.source || src.image);
    if (!t) { t = src.clone(); t.needsUpdate = true; g.tex.set(src.source || src.image, t); }
    t.repeat.copy(src.repeat); t.offset.copy(src.offset);
    g.mat.map = t;
    const gu = g.mat.userData.u;
    gu.spTexel.value.copy(b.u.spTexel.value); gu.spFlip.value = b.u.spFlip.value;
    g.mesh.geometry = b.mesh.geometry;   // task 181: the old frame's own outline mesh, relief and depth
    gu.spRelief.value = g.mat.normalMap = b.u.spRelief.value; gu.spCell.value.copy(b.u.spCell.value);
    st.ghostEnd = now + SETTINGS.blend; stats.joins++;
  }
  // Task 181's relief for a tween sheet: each column takes the normals and height of the key it is nearest
  // (an in-between is a few pixels off its key, so the light on it barely moves), laid out like the tween sheet,
  // since the shader reads the relief with the colour map's own UV. null: no relief sheet for it in the pack.
  function reliefOf(T) {
    if (T.rel !== undefined) return T.rel;
    const R = window.SpritePack && SpritePack.relief(T.key);
    if (!R || !R.ready) return T.rel = null;
    const near = new Array(T.cols).fill(-1);
    T.keys.forEach((c, i) => { near[c] = i; });
    for (const [ab, p] of Object.entries(T.paths)) {
      const [a, b] = ab.split('>').map(Number);
      p.forEach((c, j) => { near[c] = (j + 1) / (p.length + 1) < .5 ? a : b; });
    }
    for (let c = 0; c < T.cols; c++) if (near[c] < 0) {   // (not on any path: the key it sits after)
      let k = 0; T.keys.forEach((kc, i) => { if (kc <= c) k = i; }); near[c] = k;
    }
    const cv = document.createElement('canvas'); cv.width = T.w; cv.height = T.h;
    const c2 = cv.getContext('2d'); c2.imageSmoothingEnabled = false;
    const [rw] = R.cell || [R.w / SpritePack.count(SpritePack.sheet(T.key).cols)];
    // the relief sheet has every row of Luke's sheet (eight since task 202); a tween sheet made before that has four: only its rows
    const rh = Math.min(R.h, R.h * T.rows / SpritePack.count(SpritePack.sheet(T.key).rows));
    for (let c = 0; c < T.cols; c++) c2.drawImage(R.image, near[c] * rw, 0, rw, rh, c * T.cell[0], 0, T.cell[0], T.h);
    const THREE = h.THREE, t = new THREE.Texture(cv);
    t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; t.colorSpace = THREE.NoColorSpace; t.needsUpdate = true;
    return T.rel = t;
  }
  // Walk loops: Luke's sheets drift the figure across its cell through a cycle (Santa ~28 of 224 px leftward on every row,
  // then back in two frames), so in play he slid and lurched on top of his real movement (Jamie 2026-11-14: "gliding").
  // Each frame of a loop sheet is shifted so the torso (hips to shoulders) stays at the row's average place. One-shots keep
  // their drawn travel (a lunge, blast_back). SETTINGS.steady false: as drawn.
  SETTINGS.steady = true;
  function drift(T) {
    if (T.drift !== undefined) return T.drift;
    T.drift = null;
    if (!T.loop || !T.image) return null;
    try {
      const [cw, ch] = T.cell, cv = document.createElement('canvas'); cv.width = T.w; cv.height = T.h;
      const c2 = cv.getContext('2d'); c2.drawImage(T.image, 0, 0);
      const a = c2.getImageData(0, 0, T.w, T.h).data, y0 = Math.floor(ch * .25), y1 = Math.floor(ch * .6), out = [];
      for (let r = 0; r < T.rows; r++) {
        const xs = [];
        for (let c = 0; c < T.cols; c++) {
          let sw = 0, sx = 0;
          for (let y = r * ch + y0; y < r * ch + y1; y++) for (let x = 0; x < cw; x++) { const v = a[(y * T.w + c * cw + x) * 4 + 3]; sw += v; sx += v * x; }
          xs.push(sw ? sx / sw : cw / 2);
        }
        const mean = xs.reduce((p, x) => p + x, 0) / xs.length;
        out.push(xs.map(x => (x - mean) / cw));   // card widths to move left
      }
      T.drift = out;
    } catch (e) { /* unreadable image: as drawn */ }
    return T.drift;
  }
  const steadyGeos = new Map();
  function steady(T, row, col, g) {
    const d = SETTINGS.steady && drift(T), dx = d && d[row] ? d[row][col] : 0;
    if (!dx || Math.abs(dx) < .002) return g;
    let m = steadyGeos.get(g);
    if (!m) steadyGeos.set(g, m = new Map());
    const k = Math.round(dx * 1000);
    let s = m.get(k);
    if (!s) { s = g.clone(); s.translate(-k / 1000, 0, 0); s.userData = Object.assign({}, g.userData); m.set(k, s); }
    return s;
  }
  // Task 181's setFrame does the row work (the fix table, the DRAFT toward / away rows, the mirror, which it does by
  // mirroring the mesh); then the tween sheet's cell goes on in place of Luke's, with its own outline mesh.
  function draw(b, st, key, T, tcol, col, row) {
    if (!h.base.setFrame(b, key, col, row)) return false;
    b.tcol = -1;
    // Task 210: every row the tween sheet has is tweened. Rows 4 (toward) and 5 (away) come to 181's setFrame as the pack's
    // '@draft' sheet, which since task 202 is Luke's own rows 4 and 5, so in an eight-row tween sheet they are rows 4 and 5.
    const srow = b.view.includes('@draft') ? row : +b.view.slice(b.view.lastIndexOf(':') + 1);
    if (srow >= T.rows) return true;   // a tween sheet with fewer rows (made before task 202: four): Luke's frame, until tools/tween_sprites.py is re-run
    let t = st.tex.get(key);
    if (!t) { t = T.tex.clone(); t.needsUpdate = true; st.tex.set(key, t); }
    t.repeat.set(1 / T.cols, 1 / T.rows);
    t.offset.set(tcol / T.cols, 1 - (srow + 1) / T.rows);
    if (b.mat.map !== t) { b.mat.map = t; b.mesh.customDepthMaterial.map = t; }
    const rel = reliefOf(T);
    if (rel && b.u.spRelief.value !== rel) { b.u.spRelief.value = rel; b.mat.normalMap = rel; }
    b.u.spTexel.value.set(1 / T.w, 1 / T.h);
    b.mesh.geometry = steady(T, srow, tcol, h.reliefGeometry('tween:' + key, tcol * T.cell[0], srow * T.cell[1], T.cell[0], T.cell[1], T));
    b.tcol = tcol;   // b.col stays Luke's column (base setFrame set it): what the game asked for
    return true;
  }
  // #spritedebug (task 210): the sheet, row and frame Santa is on, and whether it is a tween frame or Luke's key, on screen
  // and at PortTweens.debug. Read only.
  let dbgEl = null;
  const debug = {};
  function report(b, key, col, T) {
    const A = h.SA, st = b.tw, now = h.time, dt = now - (st.dbgT || 0);
    if (dt < .1) return;
    const sheet = window.SpritePack && SpritePack.sheet(key), names = sheet && Array.isArray(sheet.rows) ? sheet.rows : [];
    const srow = b.view.includes('@draft') ? b.row : +b.view.slice(b.view.lastIndexOf(':') + 1);
    debug.sheet = key; debug.row = b.row; debug.rowName = names[b.row] || ''; debug.view = b.view; debug.flip = b.flip;
    debug.key = col; debug.tweenCol = b.tcol; debug.tweenCols = T ? T.cols : 0; debug.tweenRows = T ? T.rows : 0;
    debug.tweened = b.tcol >= 0;
    debug.why = !on ? 'tweens off (T)' : !T ? 'no tween sheet for this sheet' : srow >= T.rows ? 'tween sheet has ' + T.rows + ' rows, this is row ' + srow
      : b.tcol >= 0 ? '' : 'not loaded';
    debug.gait = A.gait; debug.idle = A.idle; debug.walking = st.walking; debug.dist = A.dist;
    debug.speed = Number.isFinite(st.dbgDist) && dt < 1 ? (A.dist - st.dbgDist) / dt : 0;
    st.dbgDist = A.dist; st.dbgT = now;
    if (!dbgEl) {
      dbgEl = document.createElement('pre');
      dbgEl.style.cssText = 'position:fixed;left:8px;top:8px;margin:0;padding:6px 10px;background:rgba(7,13,21,.86);border:2px solid #e6cc91;' +
        'color:#e6cc91;font:12px/1.35 monospace;pointer-events:none;z-index:50;white-space:pre';
      document.body.appendChild(dbgEl);
    }
    dbgEl.textContent = 'SANTA SPRITE\n' +
      'sheet  ' + key + '\n' +
      'row    ' + b.row + ' ' + debug.rowName + '  (drawn from ' + b.view + (b.flip ? ', mirrored' : '') + ')\n' +
      'frame  ' + (debug.tweened ? 'tween col ' + b.tcol + ' of ' + T.cols : 'LUKE KEY ' + col + ' of 4' + (debug.why ? '  <- ' + debug.why : '')) + '\n' +
      'state  ' + (A.shot ? 'one-shot ' + A.shot.sheet : A.idle >= h.S.idleAfter ? 'idle' : A.gait) + '  idle ' + A.idle.toFixed(2) + ' s\n' +
      'speed  ' + debug.speed.toFixed(2) + ' tiles/s   dist ' + A.dist.toFixed(2);
  }
  function setFrame(b, key, col, row) {
    const ok = setFrameInner(b, key, col, row);
    if (dbg && ok && h && b === h.sb) report(b, key, col, on && h.enabled ? sheets.get(key) : null);
    return ok;
  }
  function setFrameInner(b, key, col, row) {
    const st = state(b), now = h.time, T = on && h.enabled ? sheets.get(key) : null;
    const fresh = now - st.seen > .25;   // back on screen after a while: no transition from whatever it last showed
    st.seen = now;
    if (st.ghost) { const left = st.ghostEnd - now; st.ghost.mesh.visible = left > 0; st.ghost.fade.value = left > 0 ? Math.min(1, left / Math.max(.001, SETTINGS.blend)) : 0; }
    if (!T || !texture(T) || col >= T.keys.length) {
      st.sheet = key; st.key = col; st.path = null; st.walking = false; b.tcol = -1;
      return h.base.setFrame(b, key, col, row);
    }
    let tcol = -1, join = false;
    const ph = phase(b, st, key, col, T, now);
    if (ph) {
      const p = pathOf(T, col, ph.to), i = p ? Math.floor(ph.f * (p.length + 1)) : 0;
      tcol = i >= 1 ? p[Math.min(p.length, i) - 1] : T.keys[col];
      if (!fresh && (st.sheet !== key || (st.key !== col && st.lead !== col && !pathOf(T, st.key, col)))) join = true;
      st.path = null; st.lead = p ? ph.to : -1; st.walking = ph.cyc != null; if (st.walking) st.cyc = ph.cyc;
    } else {
      st.walking = false;
      if (st.sheet !== key) { st.path = null; join = !fresh && !!st.sheet; }
      else if (st.key !== col && !fresh) {
        const p = st.lead === col ? null : pathOf(T, st.key, col);
        st.path = p; st.t0 = now;
        if (p) stats.chases++; else if (st.lead !== col) join = true;
      }
      if (st.path) { const i = Math.floor((now - st.t0) * SETTINGS.chaseFps); if (i < st.path.length) tcol = st.path[i]; else st.path = null; }
      if (tcol < 0) tcol = T.keys[col];
      st.lead = -1;
    }
    if (join) startGhost(b, st, now);
    st.sheet = key; st.key = col;
    if (tcol !== T.keys[col]) stats.tweened++;
    return draw(b, st, key, T, tcol, col, row);
  }
  // secondary motion: a small rise on each step, and a lean into sideways movement
  function place(b, camera, x, y, z, k, squash) {
    const st = b.tw;
    let lean = 0;
    if (st && on && SETTINGS.motion && b.kind !== 'item') {
      const now = h.time, dt = now - st.pt; st.pt = now;
      if (dt > 0 && dt < .2 && Number.isFinite(st.px)) {
        const e = camera.matrixWorld.elements, side = ((x - st.px) * e[0] + (z - st.pz) * e[2]) / dt;
        const want = Math.max(-SETTINGS.lean, Math.min(SETTINGS.lean, side * SETTINGS.leanPer));
        st.lean += (want - st.lean) * Math.min(1, dt * SETTINGS.leanEase);
      } else if (dt >= .2) st.lean = 0;
      st.px = x; st.pz = z; lean = st.lean;
      if (st.walking && SETTINGS.bob) y += SETTINGS.bob / Math.max(1, h.ppt) * .5 * (1 - Math.cos(st.cyc * Math.PI * 4));
    }
    h.base.place(b, camera, x, y, z, k, squash);
    b.mesh.rotation.z = -lean;
  }
  function attach(hooks) {
    h = hooks;
    hooks.setFrame = setFrame; hooks.place = place;
    // compile the cross-fade's shader while the level loads, not on the first join
    const st = state(h.sb), g = ghostOf(h.sb, st);
    g.mat.map = h.sb.mat.map; g.mesh.visible = true; st.ghostEnd = h.time + .5;
  }
  // for port3d/selftest.js
  async function selftest() {
    load();   // (the pack is only fetched once the switch is on: the test wants it whatever the switch says)
    const st = await ready, M = manifest, bad = [];
    if (!M || !h) return {ok: false, detail: 'no tween pack (assets/sprites_luke/tween/pack/tweens.js) or not attached'};
    let frames = 0;
    for (const [key, d] of Object.entries(M.sheets)) {
      if (waiting.includes(key)) continue;
      const s = sheets.get(key), baseSheet = SpritePack.sheet(key);
      if (!s || !s.ready) { bad.push(key + ' not loaded'); continue; }
      frames += d.cols * d.rows;
      if (s.image.naturalWidth !== d.cols * d.cell[0] * M.scale || s.image.naturalHeight !== d.rows * d.cell[1] * M.scale) bad.push(key + ' size');
      if (d.frames.length !== d.cols) bad.push(key + ' frame count');
      if (!baseSheet || d.keys.length !== SpritePack.count(baseSheet.cols)) bad.push(key + ' keys');
      if (Object.values(d.paths).some(p => p.some(c => c < 0 || c >= d.cols || d.keys.includes(c)))) bad.push(key + ' paths');
    }
    const was = on, b = h.sb, T = sheets.get('santa/walk');
    set(true, true);
    const onOk = !!T && setFrame(b, 'santa/walk', 1, 1) && b.mat.map.image === T.image && b.col === 1;
    // task 181: the tween cell gets its own outline mesh and the relief laid out like the tween sheet
    const onRelief = onOk && (!h.S.relief.on || (b.mesh.geometry.userData.walls > 0 && b.mesh.geometry.userData.key === 'tween:santa/walk' && !!T.rel && b.u.spRelief.value === T.rel));
    // task 210: straight toward the camera (row 4) is a tween frame exactly when the tween sheet has that row
    const towardOk = !!T && setFrame(b, 'santa/walk', 1, 4) && (b.tcol >= 0) === (T.rows > 4);
    const toward = T && T.rows > 4 ? 'tweened' : 'Luke\'s 4 keys (tween sheet has ' + (T ? T.rows : 0) + ' rows: re-run tools/tween_sprites.py)';
    set(false, true);
    const offOk = setFrame(b, 'santa/walk', 1, 1) && b.mat.map.image === SpritePack.sheet('santa/walk').image && b.col === 1;
    window.dispatchEvent(new KeyboardEvent('keydown', {code: 'KeyT'}));
    const keyOk = on === true;
    try { localStorage.setItem(KEY, was ? 'on' : 'off'); } catch (e) { /* storage blocked */ }
    set(was, true);
    return {ok: !bad.length && !st.failed.length && st.loaded === st.total && st.total > 0 && onOk && onRelief && towardOk && offOk && keyOk,
      detail: `${st.loaded}/${st.total} tween sheets, ${frames} frames match tweens.json, failed [${st.failed}], wrong [${bad}], not in the game's pack yet [${waiting.length}], on: tween sheet ${onOk}, relief mesh + normals ${onRelief}, off: Luke's sheet ${offOk}, T toggles ${keyOk}, toward row: ${toward}`};
  }
  return {SETTINGS, attach, set, status, ready, selftest, sheets, stats, base, waiting,
    get on() { return on; }, get manifest() { return manifest; }, get fromUrl() { return fromUrl; }, get debug() { return debug; }};
}());
