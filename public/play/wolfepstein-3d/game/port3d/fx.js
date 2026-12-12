// Task 136: Christmas FX foundation. Every effect (tasks 137-145) is a file in
// port3d/fx/<name>.js that calls FX.define, plus a one-line FX.spawn hook where
// it fires. Render only: nothing here touches gameplay state or timing.
//
// Three pooled kinds of thing, all in world space, all built once on the first
// FX.update and recycled (oldest first when a pool is full), so nothing is
// allocated per frame after warm-up:
//   pieces  low-poly shards / glass / drips / flakes / cubes (instanced, gravity,
//           bounce or stick, spin, shrink out at the end of their life)
//   glows   additive billboards on a chunky 16 px texture (pixel look at 640)
//   rings   a flat ring on the deck or a low-poly glass dome, short-lived or held
//   puffs   soft additive discs lying flat: mist, ground fog, smoke (task 146)
// FX.update gets the main loop's sim dt (0 while paused, scaled by hitstop and
// slow-mo), so menus, calls and hitstop freeze effects the same way visuals.js
// freezes its dust rings and afterimages.
//
// Motion reference: Sprite Fusion's MIT pixel-art VFX (impact, blood, shield,
// black hole), read for timings only; no code or art from it is used here.
//   impact  6+12*S sparks living .1-.3 s, drag 2.2/s, bounce .45; 3+5*S chips
//           living .8-1.4 s, bounce .3 then settle and go within .5 s; a ring
//           easing out (cubic) over ~.2 s; a hot pop for the first 2-3 frames
//   blood   drips at ~.27, ~.7 and ~1.25 s; stains last 6 s; mist .35-.6 s
//   shield  cells cascade in over ~.65 s, hold ~2.75 s; a hit ripples for .7 s
//   portal  forms in .4 s (overshoot 1+1.7(k-1)^3+.7(k-1)^2), collapses in .42 s
// Counts here are lower than theirs: at 640 wide a few chunky pieces read
// better than many small ones.
window.FX = (function () {
  'use strict';
  // The one palette every effect reads by name (FX.color('gold') or FX.PALETTE.gold).
  const PALETTE = {
    red: 0xd42a3c,     // ornament / Santa red
    green: 0x23934a,   // holly green
    gold: 0xf4c34f,    // tinsel gold
    white: 0xfff8ec,   // snow white (warm, never pure)
    eggnog: 0xf1e2bd,  // eggnog off-white (task 138)
    glass: 0xb9e4f5,   // glass tint: bauble glass, the snow globe (tasks 137, 140)
    mist: 0x9fb4c8,    // rain, splashes, mist and ground fog (tasks 146, 147)
    ember: 0xf07a2a,   // flame orange, between red and gold (task 148)
    ice: 0xdff4ff,     // frost: the frozen guard's crust (task 149)
    blood: 0x9e0b16,   // deep arterial crimson
    arterial: 0xd91122,// bright wet arterial spray
    gore: 0x5c040a,    // dark visceral chunks / clots
    char: 0x241c1b,    // charred shrapnel / soot
    soot: 0x161213,    // dark gunsmoke / ash
    spark: 0xffcf6e,   // hot metallic spark
    firecore: 0xfff2c6,// white-hot muzzle / fireball core
  };
  const SETTINGS = {
    gravity: 9,                  // tiles/s/s (play.js's sparks use the same)
    settleSpeed: 1.1,            // below this landing speed a piece stops bouncing
    settleLife: .45,             // s a settled piece lingers before it shrinks out
    selfLight: .55,              // share of a piece's colour it shows unlit
    pieces: {shard: 180, glass: 48, drip: 240, flake: 64, cube: 160, streak: 140, flame: 200},
    glows: 64, rings: 16, puffs: 88, active: 32,
  };
  const defs = new Map();        // name -> {fn, demo}
  let THREE = null, scene = null, ready = false;
  const shapes = {}, glows = [], rings = [], puffs = [], active = [];
  let puffMesh = null, puffDirty = false;
  let time = 0;

  const color = c => typeof c === 'string' ? (PALETTE[c] ?? 0xff00ff) : c;
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = list => list[Math.floor(Math.random() * list.length)];
  const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;
  // v kept within `half` of c, wrapping round (weather in a box that travels with Santa)
  const wrap = (v, c, half) => c - half + ((((v - c + half) % (2 * half)) + 2 * half) % (2 * half));
  const ease = {
    outCubic: k => 1 - (1 - k) * (1 - k) * (1 - k),
    inQuad: k => k * k,
    outBack: k => 1 + 1.7 * Math.pow(k - 1, 3) + .7 * Math.pow(k - 1, 2),   // the portal's form curve
    pulse: k => Math.sin(Math.PI * clamp01(k)),
  };

  let tmpObj, tmpColor, tmpV, tmpUp;
  function build(three, sc) {
    THREE = three; scene = sc;
    tmpObj = new THREE.Object3D(); tmpColor = new THREE.Color(); tmpV = new THREE.Vector3(); tmpUp = new THREE.Vector3(0, 1, 0);
    // Faceted Lambert, plus a share of each piece's own colour as glow so the
    // red/green/gold still read on a dark night deck at 640 wide.
    const lit = (extra) => {
      const m = new THREE.MeshLambertMaterial({flatShading: true, ...extra});
      m.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\n#ifdef USE_COLOR\n totalEmissiveRadiance += vColor.rgb * ' + SETTINGS.selfLight.toFixed(2) + ';\n#endif'); };
      return m;
    };
    const tri = new THREE.TetrahedronGeometry(1, 0); tri.scale(1, 1, .35);   // a flat chunky shard
    const flake = new THREE.OctahedronGeometry(1, 0); flake.scale(1, .3, 1);
    const geo = {
      shard: [tri, lit()],
      glass: [tri, lit({transparent: true, opacity: .62, depthWrite: false})],
      drip: [new THREE.IcosahedronGeometry(1, 0), lit()],
      flake: [flake, lit()],
      cube: [new THREE.BoxGeometry(1, 1, 1), lit()],
      // a thin unlit see-through stick: rain streaks and splash flecks (task 146)
      streak: [new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({transparent: true, opacity: .45, depthWrite: false})],
      // a shard at full colour whatever the light: flames and hot embers (task 148)
      flame: [tri, new THREE.MeshBasicMaterial()],
    };
    for (const [name, [g, m]] of Object.entries(geo)) {
      const n = SETTINGS.pieces[name], mesh = new THREE.InstancedMesh(g, m, n);
      mesh.name = 'fx-' + name; mesh.frustumCulled = false; mesh.renderOrder = name === 'glass' || name === 'streak' ? 5 : 1;
      tmpObj.scale.setScalar(0); tmpObj.updateMatrix();
      const list = [];
      for (let i = 0; i < n; i++) {
        mesh.setMatrixAt(i, tmpObj.matrix); mesh.setColorAt(i, tmpColor.set(0xffffff));
        list.push({kind: 'piece', shape: name, i, alive: false, pos: new THREE.Vector3(), vel: new THREE.Vector3(),
          rot: new THREE.Euler(), spin: new THREE.Vector3(), size: .1, life: 0, max: 0, bounce: .35, drag: .4, gravity: 1,
          floor: 0, land: 'bounce', shrink: .25, stretch: false, flat: false});
      }
      scene.add(mesh);
      shapes[name] = {mesh, list, dirty: true};
    }
    // Glows: one 16 px radial dot, nearest-filtered so it stays chunky when big.
    const cv = document.createElement('canvas'); cv.width = cv.height = 16;
    const c = cv.getContext('2d'), grd = c.createRadialGradient(8, 8, 0, 8, 8, 8);
    grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(.35, 'rgba(255,255,255,.75)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = grd; c.fillRect(0, 0, 16, 16);
    const tex = new THREE.CanvasTexture(cv); tex.magFilter = tex.minFilter = THREE.NearestFilter; tex.generateMipmaps = false;
    for (let i = 0; i < SETTINGS.glows; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({map: tex, color: 0xffffff, transparent: true, opacity: 0,
        blending: THREE.AdditiveBlending, depthWrite: false, fog: false}));
      s.visible = false; s.renderOrder = 6; s.name = 'fx-glow'; scene.add(s);
      glows.push({kind: 'glow', sprite: s, alive: false, pos: s.position, life: 0, max: 0, size: 1, grow: .4, peak: 1, pulses: 1});
    }
    // Rings and domes share a record; `dome` picks which mesh shows.
    const ringGeo = new THREE.RingGeometry(.82, 1, 20), domeGeo = new THREE.SphereGeometry(1, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2);
    for (let i = 0; i < SETTINGS.rings; i++) {
      const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({color: 0xffffff, transparent: true, opacity: 0,
        depthWrite: false, side: THREE.DoubleSide, fog: false}));
      ring.rotation.x = -Math.PI / 2; ring.renderOrder = 4; ring.visible = false; ring.name = 'fx-ring';
      const dome = new THREE.Mesh(domeGeo, new THREE.MeshLambertMaterial({color: 0xffffff, emissive: 0x1d2a30, flatShading: true,
        transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide}));
      dome.renderOrder = 5; dome.visible = false; dome.name = 'fx-dome';
      scene.add(ring, dome);
      rings.push({kind: 'ring', ring, dome, alive: false, isDome: false, pos: new THREE.Vector3(), life: 0, max: 0,
        radius: 1, from: .3, opacity: .7, ease: ease.outCubic});
    }
    // Puffs: one instanced mesh of flat soft discs, added light, so a puff's
    // opacity is just its instance colour scaled down (one draw call for all).
    const pv = document.createElement('canvas'); pv.width = pv.height = 32;
    const pc = pv.getContext('2d'), pg = pc.createRadialGradient(16, 16, 0, 16, 16, 16);
    pg.addColorStop(0, 'rgba(255,255,255,1)'); pg.addColorStop(.5, 'rgba(255,255,255,.55)'); pg.addColorStop(1, 'rgba(255,255,255,0)');
    pc.fillStyle = pg; pc.fillRect(0, 0, 32, 32);
    const ptex = new THREE.CanvasTexture(pv);
    const pgeo = new THREE.PlaneGeometry(1, 1); pgeo.rotateX(-Math.PI / 2);
    puffMesh = new THREE.InstancedMesh(pgeo, new THREE.MeshBasicMaterial({map: ptex, transparent: true, depthWrite: false,
      blending: THREE.AdditiveBlending, fog: false}), SETTINGS.puffs);
    puffMesh.name = 'fx-puff'; puffMesh.frustumCulled = false; puffMesh.renderOrder = 2;
    tmpObj.scale.setScalar(0); tmpObj.updateMatrix();
    for (let i = 0; i < SETTINGS.puffs; i++) {
      puffMesh.setMatrixAt(i, tmpObj.matrix); puffMesh.setColorAt(i, tmpColor.set(0));
      puffs.push({kind: 'puff', i, alive: false, pos: new THREE.Vector3(), vel: new THREE.Vector3(), color: new THREE.Color(),
        life: 0, max: 0, size: 1, aspect: 1, grow: 0, peak: .1, fade: .3, angle: 0, spin: 0});
    }
    scene.add(puffMesh);
    for (let i = 0; i < SETTINGS.active; i++) active.push({alive: false, name: '', handle: null, age: 0, life: 0});
    ready = true;
  }

  // Oldest-first reuse: the live record with the least life left goes.
  function take(list) {
    let best = list[0];
    for (const r of list) { if (!r.alive) { best = r; break; } if (r.life < best.life) best = r; }
    best.alive = true;
    return best;
  }

  // Low-level spawners for effect files. Each returns the pooled record; set
  // its fields (pos, vel, spin, size, life...) directly, no options object.
  function piece(shape, c) {
    if (!ready) return null;
    const pool = shapes[shape] || shapes.shard, p = take(pool.list);
    p.pos.set(0, 0, 0); p.vel.set(0, 0, 0); p.rot.set(rand(0, 6.3), rand(0, 6.3), rand(0, 6.3)); p.spin.set(0, 0, 0);
    p.size = .1; p.life = p.max = 1; p.bounce = .35; p.drag = .4; p.gravity = 1; p.floor = 0; p.land = 'bounce';
    p.shrink = .25; p.stretch = false; p.flat = false;
    pool.mesh.setColorAt(p.i, tmpColor.set(color(c)));
    pool.mesh.instanceColor.needsUpdate = true;
    return p;
  }
  function glow(c, x, y, z, size, life) {
    if (!ready) return null;
    const g = take(glows);
    g.pos.set(x, y, z); g.size = size; g.life = g.max = life; g.grow = .4; g.peak = 1; g.pulses = 1;
    g.sprite.material.color.set(color(c)); g.sprite.visible = true;
    return g;
  }
  function ring(c, x, y, z, radius, life) {
    if (!ready) return null;
    const r = take(rings);
    r.pos.set(x, y, z); r.radius = radius; r.life = r.max = life; r.isDome = false; r.from = .3; r.opacity = .7; r.ease = ease.outCubic;
    r.ring.material.color.set(color(c)); r.dome.material.color.set(color(c));
    return r;
  }
  // A soft flat disc. Set peak (opacity), fade (share of its life spent fading
  // in and out), grow (size gained by the end), vel (drift), spin, aspect
  // (length / width: a bank of fog), angle (its yaw). Held puffs
  // (life Infinity) show at peak; their effect changes peak as it likes.
  function puff(c, x, y, z, size, life) {
    if (!ready) return null;
    const r = take(puffs);
    r.pos.set(x, y, z); r.vel.set(0, 0, 0); r.size = size; r.life = r.max = life;
    r.grow = 0; r.peak = .1; r.fade = .3; r.aspect = 1; r.angle = Math.random() * 6.3; r.spin = 0; r.color.set(color(c));
    return r;
  }
  function release(rec) {
    if (!rec || !rec.alive) return;
    rec.alive = false; rec.life = 0;
    if (rec.kind === 'piece') { hide(shapes[rec.shape].mesh, rec.i); shapes[rec.shape].dirty = true; }
    else if (rec.kind === 'glow') rec.sprite.visible = false;
    else if (rec.kind === 'puff') { hide(puffMesh, rec.i); puffDirty = true; }
    else { rec.ring.visible = rec.dome.visible = false; }
  }
  function hide(mesh, i) { tmpObj.position.set(0, -50, 0); tmpObj.scale.setScalar(0); tmpObj.updateMatrix(); mesh.setMatrixAt(i, tmpObj.matrix); }

  // The registry. fn(pos, opts, FX) spawns pieces/glows/rings; it may return
  // {update(dt, age) -> false when done, ...} for effects that keep running
  // (a portal, a held dome). FX.spawn returns that handle, or null.
  function define(name, fn, demo) { defs.set(name, {fn, demo: demo || [{}]}); }
  const has = name => defs.has(name);   // is an effect file loaded (guards optional hooks)
  const spawnPos = {x: 0, y: 0, z: 0};
  function spawn(name, pos, opts) {
    const def = defs.get(name);
    if (!def || !ready) return null;
    spawnPos.x = pos.x; spawnPos.y = pos.y ?? 0; spawnPos.z = pos.z;
    const handle = def.fn(spawnPos, opts || {}, api);
    if (handle && typeof handle.update === 'function') {
      const slot = take(active);
      slot.name = name; slot.handle = handle; slot.age = 0; slot.life = 1e9;
      return handle;
    }
    return handle || null;
  }

  function update(dt, sc, three) {
    if (!ready) { if (!sc || !three) return; build(three, sc); }
    if (demo) demoTick(dt);
    if (!(dt > 0)) return;
    time += dt;
    for (const slot of active) if (slot.alive) {
      slot.age += dt;
      if (slot.handle.update(dt, slot.age) === false) { slot.alive = false; slot.handle = null; }
    }
    const g = SETTINGS.gravity;
    for (const key in shapes) {
      const pool = shapes[key], mesh = pool.mesh;
      let dirty = pool.dirty; pool.dirty = false;
      for (const p of pool.list) {
        if (!p.alive) continue;
        p.life -= dt;
        if (p.life <= 0) { p.alive = false; hide(mesh, p.i); dirty = true; continue; }
        if (!p.flat) {
          p.vel.y -= g * p.gravity * dt;
          const k = Math.max(0, 1 - p.drag * dt);
          p.vel.x *= k; p.vel.z *= k; p.vel.y *= Math.max(0, 1 - p.drag * .5 * dt);
          p.pos.addScaledVector(p.vel, dt);
          p.rot.x += p.spin.x * dt; p.rot.y += p.spin.y * dt; p.rot.z += p.spin.z * dt;
          const bottom = p.floor + p.size * .5;
          if (p.pos.y < bottom && p.vel.y < 0) {
            p.pos.y = bottom;
            if (p.land === 'vanish') { p.life = Math.min(p.life, .06); }
            else if (p.land === 'stick') {   // a drip lands as a flat splat
              p.flat = true; p.vel.set(0, 0, 0); p.spin.set(0, 0, 0); p.rot.set(0, p.rot.y, 0); p.pos.y = p.floor + .012;
            } else if (-p.vel.y > SETTINGS.settleSpeed) {
              p.vel.y *= -p.bounce; p.vel.x *= .6; p.vel.z *= .6; p.spin.multiplyScalar(.5);
            } else {
              p.vel.set(0, 0, 0); p.spin.set(0, 0, 0); p.life = Math.min(p.life, SETTINGS.settleLife);
            }
          }
        }
        const s = p.size * (p.life < p.shrink ? p.life / p.shrink : 1);
        tmpObj.position.copy(p.pos);
        if (p.flat) { tmpObj.rotation.copy(p.rot); tmpObj.scale.set(s * 1.7, s * .14, s * 1.7); }
        else if (p.stretch) {   // drips stretch along their fall; a number stretches that many times (rain)
          const v = p.vel.length();
          tmpObj.quaternion.setFromUnitVectors(tmpUp, v > .01 ? tmpV.copy(p.vel).divideScalar(v) : tmpUp);
          tmpObj.scale.set(s, s * (p.stretch === true ? 1 + Math.min(1.6, v * .12) : p.stretch), s);
        } else { tmpObj.rotation.copy(p.rot); tmpObj.scale.setScalar(s); }
        tmpObj.updateMatrix(); mesh.setMatrixAt(p.i, tmpObj.matrix); dirty = true;
      }
      if (dirty) mesh.instanceMatrix.needsUpdate = true;
    }
    for (const r of glows) {
      if (!r.alive) continue;
      r.life -= dt;
      if (r.life <= 0) { release(r); continue; }
      const k = 1 - r.life / r.max, wave = r.pulses > 1 ? .55 + .45 * Math.cos(k * r.pulses * Math.PI * 2) : 1;
      r.sprite.material.opacity = r.peak * (1 - k) * (1 - k) * wave;
      r.sprite.scale.setScalar(r.size * (1 - r.grow + r.grow * ease.outCubic(k)));
    }
    for (const r of rings) {
      if (!r.alive) continue;
      r.life -= dt;
      if (r.life <= 0) { release(r); continue; }
      const held = r.max === Infinity, k = held ? 1 : 1 - r.life / r.max;
      const m = r.isDome ? r.dome : r.ring;
      (r.isDome ? r.ring : r.dome).visible = false;
      m.visible = true; m.position.copy(r.pos);
      m.scale.setScalar(r.radius * (r.from + (1 - r.from) * r.ease(k)));
      m.material.opacity = r.opacity * (held ? 1 : 1 - k);
    }
    let pd = puffDirty; puffDirty = false;
    for (const r of puffs) {
      if (!r.alive) continue;
      r.life -= dt;
      if (r.life <= 0) { r.alive = false; hide(puffMesh, r.i); pd = true; continue; }
      r.pos.addScaledVector(r.vel, dt); r.angle += r.spin * dt;
      const held = r.max === Infinity, k = held ? 0 : 1 - r.life / r.max;
      const env = held ? 1 : Math.min(1, k / r.fade, (1 - k) / r.fade);
      const sz = r.size * (1 + r.grow * k);
      tmpObj.position.copy(r.pos); tmpObj.rotation.set(0, r.angle, 0); tmpObj.scale.set(sz * r.aspect, 1, sz);
      tmpObj.updateMatrix(); puffMesh.setMatrixAt(r.i, tmpObj.matrix);
      puffMesh.setColorAt(r.i, tmpColor.copy(r.color).multiplyScalar(Math.max(0, r.peak * env)));
      pd = true;
    }
    if (pd) { puffMesh.instanceMatrix.needsUpdate = true; puffMesh.instanceColor.needsUpdate = true; }
  }

  function clear() {
    for (const key in shapes) for (const p of shapes[key].list) release(p);
    for (const r of glows) release(r);
    for (const r of rings) release(r);
    for (const r of puffs) release(r);
    for (const s of active) { s.alive = false; s.handle = null; }
  }

  // #fxdemo: every registered effect in turn at a fixed spot beside Santa's
  // start. 1-9 picks one (it repeats), Shift+0-9 the 10th-19th, 0 goes back to cycling. Start with
  // #fxdemo&nodrop&skip so nothing pauses the sim.
  const hash = new URLSearchParams(location.hash.slice(1)), query = new URLSearchParams(location.search);
  const demo = hash.has('fxdemo') || query.has('fxdemo') ? {at: null, next: .5, i: 0, variant: 0, locked: -1, label: null, shown: ''} : null;
  function demoTick(dt) {
    if (!demo.at) {
      const P = window.Port3D && window.Port3D.player;
      if (!P) return;
      demo.at = {x: P.x + 2.6, y: .9, z: P.y + 1};
      demo.label = document.createElement('div');
      demo.label.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:50;font:bold 14px monospace;color:#fff8ec;' +
        'background:rgba(0,0,0,.55);padding:4px 8px;pointer-events:none;white-space:pre';
      document.body.appendChild(demo.label);
      window.addEventListener('keydown', e => {
        const n = /^Digit([0-9])$/.exec(e.code);
        if (!n) return;
        demo.locked = Number(n[1]) + (e.shiftKey ? 10 : 0) - 1; demo.next = 0; demo.variant = 0;
        if (demo.locked >= 0) demo.i = Math.min(demo.locked, defs.size - 1);
      });
    }
    const names = [...defs.keys()];
    if (!names.length) return;
    demo.next -= dt;
    if (demo.next <= 0) {
      if (demo.locked < 0 && demo.variant === 0 && demo.shown) demo.i = (demo.i + 1) % names.length;
      const def = defs.get(names[demo.i]), opts = def.demo[demo.variant % def.demo.length];
      spawn(names[demo.i], demo.at, opts);
      demo.shown = names[demo.i];
      demo.variant = (demo.variant + 1) % def.demo.length;
      demo.next = 1.6;
      demo.label.textContent = 'FX DEMO  ' + names.map((n, i) => (i === demo.i ? '[' : ' ') + (i + 1) + ' ' + n + (i === demo.i ? ']' : ' ')).join(' ') +
        '  0 cycle · shift +10\n' + names[demo.i] + ' ' + JSON.stringify(opts);
    }
  }

  // Task 120's indoor rule, for weather: a level's ambient zone (levels.js,
  // task 83) is roofed when its sounds have no plain 'rain'. Returns (x, z) -> bool.
  function roofs(ambient) {
    const zones = (ambient || []).filter(z => !z.sounds.includes('rain')).map(z => z.zone);
    return (x, z) => zones.some(([x0, y0, x1, y1]) => x >= x0 && z >= y0 && x < x1 + 1 && z < y1 + 1);
  }
  // Task 162: rain over the water at head height drew over the yacht's cabins from the
  // angled overhead camera. (x, z, y) -> roofed where it falls OR where it shows on the
  // floor: the point a height y slides to along the overhead view (camera.js).
  function roofsSeen(ambient) {
    const roofed = roofs(ambient), C = (window.PortCamera && PortCamera.SETTINGS) || {angleDeg: 42, followDistance: 11.3, height: 12.5};
    const az = C.angleDeg * Math.PI / 180, kx = -Math.sin(az) * C.followDistance / C.height, kz = -Math.cos(az) * C.followDistance / C.height;
    return (x, z, y = 0) => roofed(x, z) || (y > 0 && roofed(x + kx * y, z + kz * y));
  }

  const api = {PALETTE, SETTINGS, define, has, spawn, update, clear, color, piece, glow, ring, puff, release, rand, pick, ease, roofs, roofsSeen, wrap,
    running: h => active.some(s => s.alive && s.handle === h),   // is a handle FX.spawn returned still being updated
    get names() { return [...defs.keys()]; }, get three() { return THREE; }, get scene() { return scene; }, get time() { return time; },
    get demoAt() { return demo && demo.at; },
    stats() {   // live counts, for probes and the self-test
      const live = list => list.reduce((n, r) => n + (r.alive ? 1 : 0), 0);
      const out = {glows: live(glows), rings: live(rings), puffs: live(puffs), active: live(active)};
      for (const key in shapes) out[key] = live(shapes[key].list);
      return out;
    }};
  return api;
})();
