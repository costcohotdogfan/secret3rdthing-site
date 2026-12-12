// Santa's hiding box (Luke, 2026-11-16: "use this image whenever Santa is hidden inside his camouflage box"):
// a tall present in red-and-white diagonal candy stripes, a green ribbon up every side and across the lid, a big
// green bow, and a tag that says "No Peeking!". Built in code to match Luke's picture (PLACEHOLDER for the
// picture itself: a 3D box reads from every camera, the overhead one and first person alike).
// Look only: index.html shows it where Santa stands while player.inBox, exactly as the old red box.
window.PortGiftBox = (function () {
  'use strict';
  const SIZE = {w: .8, h: 1.5};
  function create(THREE) {
    const g = new THREE.Group(); g.name = 'santa-gift-box';
    const tex = (w, h, draw) => {
      const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
      const c = cv.getContext('2d'); c.imageSmoothingEnabled = false; draw(c, w, h);
      const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
      t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; return t;
    };
    const stripes = (c, w, h) => {   // 45 degree stripes, drawn a pixel at a time so they stay crisp
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const k = (((x + y) % 16) + 16) % 16;
        c.fillStyle = k < 8 ? (k === 0 ? '#a82a22' : '#c8382c') : (k === 8 ? '#cfc8ba' : '#ece7dc');
        c.fillRect(x, y, 1, 1);
      }
      c.fillStyle = 'rgba(60,20,20,.25)'; c.fillRect(0, 0, 1, h); c.fillRect(w - 1, 0, 1, h); c.fillRect(0, h - 1, w, 1);   // the outline at each edge
    };
    const lam = o => new THREE.MeshLambertMaterial({flatShading: true, ...o});
    const side = lam({map: tex(48, 90, stripes)}), lid = lam({map: tex(48, 48, stripes)});
    const body = new THREE.Mesh(new THREE.BoxGeometry(SIZE.w, SIZE.h, SIZE.w), [side, side, lid, lid, side, side]);
    body.position.y = SIZE.h / 2 + .01; body.castShadow = true; g.add(body);
    const green = lam({color: 0x2f7d32}), dark = lam({color: 0x226027});
    const part = (w, h, d, m, x, y, z, ry = 0, rz = 0) => { const p = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); p.position.set(x, y, z); p.rotation.set(0, ry, rz); p.castShadow = true; g.add(p); return p; };
    const e = SIZE.w / 2 + .006;
    for (const s of [-1, 1]) {   // the ribbon: a band up each side
      part(.14, SIZE.h, .012, green, 0, SIZE.h / 2 + .01, s * e);
      part(.012, SIZE.h, .14, green, s * e, SIZE.h / 2 + .01, 0);
    }
    const top = SIZE.h + .018;
    part(.14, .012, SIZE.w + .02, green, 0, top, 0); part(SIZE.w + .02, .012, .14, green, 0, top, 0);   // and a cross on the lid
    for (let i = 0; i < 4; i++) {   // the bow: four loops, a knot, two tails
      const a = Math.PI / 4 + i * Math.PI / 2;
      const loop = new THREE.Mesh(new THREE.TorusGeometry(.13, .045, 5, 10), i % 2 ? green : dark);
      loop.position.set(Math.cos(a) * .15, top + .09, Math.sin(a) * .15); loop.rotation.set(Math.PI / 2 - .5, 0, 0); loop.rotation.y = -a + Math.PI / 2;
      loop.scale.set(1, 1.25, .8); loop.castShadow = true; g.add(loop);
    }
    part(.1, .08, .1, dark, 0, top + .06, 0);
    part(.09, .012, .3, green, .1, top + .012, .34, .35); part(.09, .012, .3, green, -.12, top + .012, .33, -.4);
    const tag = new THREE.Mesh(new THREE.PlaneGeometry(.26, .12), lam({side: THREE.DoubleSide, map: tex(52, 24, (c, w, h) => {
      c.fillStyle = '#3a2a1a'; c.fillRect(0, 0, w, h); c.fillStyle = '#e8d9b0'; c.fillRect(1, 1, w - 2, h - 2);
      c.fillStyle = '#3a2a1a'; c.font = 'bold 8px monospace'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText('No', w / 2, 7); c.fillText('Peeking!', w / 2, 16);
    })}));
    tag.position.set(.14, top + .03, e + .12); tag.rotation.set(-1.1, 0, .25); g.add(tag);
    // Wave 3 (Jamie, 2026-11-23: "the present looks two-dimensional when you put it by the wall"): the built 3D present
    // above is the box now, in the world with real depth. All of it lives in `shell`, so it can lift and sway as one.
    const shell = new THREE.Group(); shell.name = 'santa-gift-box-3d';
    for (const c of [...g.children]) shell.add(c);
    g.add(shell);
    const solid = [shell];
    // Cute chunky Santa boots under it that only appear while he's moving: dark leather, a white fur cuff, a fat toe.
    const leather = lam({color: 0x2a1a14}), fur = lam({color: 0xf2ead8}), sole = lam({color: 0x120c0a});
    const boots = new THREE.Group(); boots.name = 'santa-gift-box-boots'; boots.visible = false;
    const bootPair = [];
    for (const s of [-1, 1]) {
      const b = new THREE.Group(); b.position.x = s * .17;
      const bp = (w, h, d, m, x, y, z) => { const p = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); p.position.set(x, y, z); p.castShadow = true; b.add(p); return p; };
      bp(.17, .15, .17, leather, 0, .095, 0);      // the shaft
      bp(.17, .09, .27, leather, 0, .045, .05);    // the foot, a fat toe
      bp(.18, .03, .29, sole, 0, .015, .05);       // the sole
      bp(.2, .055, .2, fur, 0, .165, 0);           // the white fur cuff, up into the box
      boots.add(b); bootPair.push(b);
    }
    g.add(boots);
    // Luke's own picture of it, walking (tools/gen_box_walk.py -> assets/sprites_luke/box/santa_box_walk.js): a
    // camera-facing sprite with his boots under it, 8 frames in each of four screen directions, and the box set
    // down with no boots while he stands still. It is the fallback now, for when 3D characters are switched OFF
    // (window.PortChars3D && !PortChars3D.enabled): the 3D present and its boots hide and the sprite shows.
    // g.tick (index.html, each frame he is in it) picks the mode, and the sprite row from the way he moves across the screen.
    // still: s without moving before the box is set down (long enough that a change of direction never sets it
    // down for a frame); turn: the share of his speed a screen axis needs before the row changes on that axis
    // (so walking dead level or dead upright on the screen holds the row it had instead of flickering between two).
    const SPR = {height: 2.3, fps: 11, still: .28, glow: .55, turn: .38, smooth: 14};   // height: tiles on screen for the 320 px cell
    // the 3D box's walk: lift: tiles the present rises off the deck on boots; stride: distance per full left/right step
    const STEP = {lift: .14, stride: .75, hop: .028, sway: .05, foot: .07, ease: 18, turn: 12};
    let sprite = null, spriteSil = null, map = null, sheet = null, dir = 0, walked = 0, idle = 1, last = null, vx = 0, vz = 0;
    let rise = 0, face = 0;
    const use3D = () => !window.PortChars3D || !!(PortChars3D.on ?? PortChars3D.enabled);
    const spriteMode = () => !!sprite && !use3D();
    function load() {
      sheet = window.PortGiftBoxSheet;
      if (!sheet || sprite) return;
      const img = new Image();
      img.onload = () => {
        map = new THREE.Texture(img); map.colorSpace = THREE.SRGBColorSpace; map.magFilter = map.minFilter = THREE.NearestFilter;
        map.generateMipmaps = false; map.repeat.set(1 / sheet.cols, 1 / sheet.rows); map.needsUpdate = true;
        sprite = new THREE.Mesh(new THREE.PlaneGeometry(SPR.height * sheet.cell[0] / sheet.cell[1], SPR.height),
          new THREE.MeshLambertMaterial({map, alphaTest: .5, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: SPR.glow}));   // part self-lit: a quad facing the camera catches little of the lamps
        sprite.name = 'santa-gift-box-sprite'; sprite.visible = false; g.add(sprite);
        spriteSil = new THREE.Mesh(sprite.geometry, new THREE.ShaderMaterial({
          uniforms: {map: {value: map}, repeat: {value: new THREE.Vector2(1 / sheet.cols, 1 / sheet.rows)}, offset: {value: new THREE.Vector2()}, color: {value: new THREE.Color(0xd92e43)}, opacity: {value: .58}},
          vertexShader: 'uniform vec2 repeat, offset; varying vec2 vUv; void main(){ vUv = uv * repeat + offset; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
          fragmentShader: 'uniform sampler2D map; uniform vec3 color; uniform float opacity; varying vec2 vUv; void main(){ if (texture2D(map, vUv).a < 0.5) discard; gl_FragColor = vec4(color, opacity);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',
          transparent: true, side: THREE.DoubleSide, depthFunc: THREE.GreaterDepth, depthWrite: false,
          stencilWrite: true, stencilRef: 0, stencilFunc: THREE.EqualStencilFunc, stencilZPass: THREE.IncrementStencilOp,
        }));
        spriteSil.name = 'santa-gift-box-sprite-sil'; spriteSil.renderOrder = 2; spriteSil.visible = false; g.add(spriteSil);
        show();
      };
      img.src = sheet.uri;
    }
    // which one is on: the 3D present (3D characters on, or no sprite sheet yet) or Luke's flat sprite (3D characters off)
    function show() {
      const flat = spriteMode();
      for (const m of solid) m.visible = !flat;
      if (sprite) sprite.visible = flat;
      if (spriteSil) spriteSil.visible = flat;
      if (flat) boots.visible = false;
    }
    const loader = document.createElement('script');
    loader.src = (window.WE_ASSET_BASE || '') + 'assets/sprites_luke/box/santa_box_walk.js'; loader.onload = load;
    document.head.appendChild(loader);
    const right = new THREE.Vector3(), up = new THREE.Vector3(), q = new THREE.Quaternion(), rollQ = new THREE.Quaternion(), zAxis = new THREE.Vector3(0, 0, 1);
    // Wave 2 (trailer juice): with a man close by (or one curious about the box) the present comes alive: a cheeky
    // wobble and a little hop, squashing as it lands. Look only. Nobody near, it eases back to sitting dead still.
    const WOB = {near: 2.8, curious: 4.5, rate: 6, roll: .085, hop: .05, squash: .06, ease: 5};
    const curious = ['suspicious', 'investigate', 'boxcheck', 'search'];
    let wob = 0, wobT = 0, wobLast = 0, roll = 0, squash = 1;
    // Playtest 5: a guard walking into the box (stealth.js bumpBox sets player.boxBumpAt) jolts it: a hard rattle that
    // dies away over BUMP.time s. Look only.
    const BUMP = {time: .5, roll: .17, rate: 46, squash: .1};
    function alive(player) {
      const S = window.Stealth;
      if (!S || !S.guards) return false;
      for (const q of S.guards) {
        if (q.dormant || q.bagged || q.offstage || (S.isDown && S.isDown(q))) continue;
        const d = Math.hypot(q.x - player.x, q.y - player.y);
        if (d <= WOB.near || (d <= WOB.curious && (curious.includes(q.state) || q.boxCheck))) return true;
      }
      return false;
    }
    function clean() {
      wob = 0; wobT = 0; roll = 0; squash = 1;
      g.rotation.z = 0; g.scale.set(1, 1, 1);
      if (sprite) sprite.scale.set(1, 1, 1);
      if (spriteSil) spriteSil.scale.set(1, 1, 1);
    }
    function settle() {   // the 3D box flat on the deck, the boots tucked away
      rise = 0; shell.position.y = 0; shell.rotation.set(0, 0, 0); boots.visible = false;
      for (const b of bootPair) { b.position.y = 0; b.position.z = 0; b.scale.y = 1; }
    }
    g.reset = () => { clean(); settle(); idle = 1; last = null; vx = vz = 0; show(); };
    function wobble(dt, player) {
      const now = performance.now();
      if (now - wobLast > 500) g.reset();   // back in the box after a while out of it: start still
      wobLast = now;
      if (dt > 0) {
        wob += ((alive(player) ? 1 : 0) - wob) * Math.min(1, dt * WOB.ease);
        wobT += dt;
      }
      // Playtest 7 (Jamie: "I disappeared while I was at the present... it disappeared again"): with a man or a dog
      // close and no shove yet, the time since the shove was Infinity, and Math.sin(Infinity) * 0 is NaN, not 0. That
      // NaN went into the box's tilt and scale, and three.js draws nothing for a mesh with a NaN transform: the box
      // vanished for as long as anyone stood near it. The shove's terms are only worked out while a shove is live
      // now, and nothing that is not a finite number ever reaches the mesh.
      const bt = player.boxBumpAt ? (Date.now() - player.boxBumpAt) / 1000 : -1;
      const jolt = bt >= 0 && bt < BUMP.time ? 1 - bt / BUMP.time : 0;
      if (!(wob >= 1e-3) && !jolt) { if (wob !== wob) wob = 0; if (roll || squash !== 1 || g.rotation.z) clean(); return; }
      const ph = wobT * WOB.rate, bounce = Math.abs(Math.sin(ph));
      const shoveRoll = jolt ? Math.sin(bt * BUMP.rate) * BUMP.roll * jolt : 0;
      const shoveSquash = jolt ? BUMP.squash * jolt * Math.abs(Math.sin(bt * BUMP.rate * .5)) : 0;
      roll = Math.sin(ph * 1.5) * WOB.roll * wob + shoveRoll;
      squash = 1 - (1 - bounce) * WOB.squash * wob - shoveSquash;   // squashed at the bottom of each hop (and by the shove)
      const hop = bounce * WOB.hop * wob;
      if (!Number.isFinite(roll) || !Number.isFinite(hop) || !(squash > .5 && squash < 1.5)) { clean(); return; }   // never hand the mesh a bad number
      g.position.y += hop;
      if (spriteMode()) {
        g.rotation.z = 0; g.scale.set(1, 1, 1); sprite.scale.set(2 - squash, squash, 1);
        if (spriteSil) spriteSil.scale.copy(sprite.scale);
      } else {
        g.rotation.z = roll; g.scale.set(2 - squash, squash, 2 - squash);
        if (sprite) sprite.scale.set(1, 1, 1);
        if (spriteSil) spriteSil.scale.set(1, 1, 1);
      }
    }
    // The 3D box on his boots: up ~STEP.lift off the deck while he walks (boots alternate, a little hop and sway),
    // then the boots tuck away and it settles flat SPR.still s after he stops.
    function walk3D(dt) {
      const want = idle < SPR.still ? 1 : 0;
      rise += (want - rise) * Math.min(1, dt * STEP.ease);
      if (!want && rise < .01) { if (rise || boots.visible) settle(); return; }
      const ph = walked / STEP.stride * Math.PI * 2, s = Math.sin(ph);
      shell.position.y = rise * (STEP.lift + Math.abs(s) * STEP.hop);
      shell.rotation.z = s * STEP.sway * rise;
      const sp = Math.hypot(vx, vz);
      if (sp > .05) {   // the toes point where he's going
        const a = Math.atan2(vx, vz); let d = a - face; d = Math.atan2(Math.sin(d), Math.cos(d));
        face += d * Math.min(1, dt * STEP.turn);
      }
      boots.rotation.y = face; boots.visible = rise > .02;
      bootPair[0].position.y = Math.max(0, s) * STEP.foot * rise; bootPair[0].position.z = s * .06 * rise;
      bootPair[1].position.y = Math.max(0, -s) * STEP.foot * rise; bootPair[1].position.z = -s * .06 * rise;
      for (const b of bootPair) b.scale.y = Math.max(.05, rise);   // tucked up under it as it settles
    }
    g.tick = function (dt, player, camera) {
      if (!(dt >= 0) || dt > 1) dt = 0;   // a bad frame time is a still frame, not a NaN
      show();
      wobble(dt, player);
      right.setFromMatrixColumn(camera.matrixWorld, 0); up.setFromMatrixColumn(camera.matrixWorld, 1);
      const dx = last ? player.x - last.x : 0, dz = last ? player.y - last.y : 0, moved = Math.hypot(dx, dz);
      last = {x: player.x, y: player.y};
      if (dt > 0 && moved < 1) {   // his velocity, smoothed over a few frames (one frame's step is noisy at a turn or along a wall)
        const k = Math.min(1, dt * SPR.smooth);
        vx += (dx / dt - vx) * k; vz += (dz / dt - vz) * k;
      }
      if (dt > 0 && moved > 1e-4 && moved < 1) {
        const sx = vx * right.x + vz * right.z, sy = vx * up.x + vz * up.z, sp = Math.hypot(vx, vz) || 1;   // across and up the screen
        let left = dir & 1, upw = dir & 2;
        if (Math.abs(sx) > sp * SPR.turn) left = sx < 0 ? 1 : 0;      // each axis changes only on a clear move that way
        if (Math.abs(sy) > sp * SPR.turn) upw = sy > 0 ? 2 : 0;
        dir = upw + left;                                             // rows: right-down, left-down, right-up, left-up
        walked += moved; idle = 0;
      } else if (dt > 0) idle += dt;
      if (!spriteMode()) { if (dt > 0) walk3D(dt); return; }
      boots.visible = false;
      const still = idle > SPR.still, col = still ? dir : Math.floor(walked * SPR.fps / .75) % sheet.cols, row = still ? 4 : dir;
      map.offset.set(col / sheet.cols, 1 - (row + 1) / sheet.rows);
      // upright on the screen, its feet where he stands
      g.getWorldQuaternion(q).invert(); sprite.quaternion.copy(q).multiply(camera.quaternion);
      if (roll) sprite.quaternion.multiply(rollQ.setFromAxisAngle(zAxis, roll));   // the wobble, as a tilt on the screen
      const lift = SPR.height * (.5 - (sheet.cell[1] - sheet.baseline) / sheet.cell[1]);
      sprite.position.copy(up).multiplyScalar(lift * sprite.scale.y).applyQuaternion(q);
      if (spriteSil) {
        spriteSil.position.copy(sprite.position);
        spriteSil.quaternion.copy(sprite.quaternion);
        spriteSil.scale.copy(sprite.scale);
        spriteSil.material.uniforms.offset.value.copy(map.offset);
      }
    };
    return g;
  }
  return {create, SIZE};
}());
