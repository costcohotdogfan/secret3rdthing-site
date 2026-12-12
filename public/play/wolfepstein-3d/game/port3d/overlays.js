// Task 201: Luke's overlay effect sheets (assets/sprites_luke/fx, SPRITES.md section 9) in the 3D game,
// and Santa thrown on his back by a blast (santa/blast_back).
//
// Look only. Nothing here writes gameplay state: every overlay is hung on something the game already
// did, read off values other modules own (health, a guard's flinch, sprites3d.js's strike frame,
// flourish.js's parry count) or off PortOverlays.boom(), which the three explosion functions call
// with where they went off (boss.js explode, fps.js explode, play.js blowBarrel: one line each).
//
//   impact.png     a comic starburst over whoever a punch, cane, wrench or bite lands on: heavy_hit on a
//                  hit, knockout_hit when it puts him down, blocked_hit on a block or a parry
//   blood.png      over whoever is shot, sprayed away from the shooter (the gore switch, B / #gore=off:
//                  off, and a light starburst stands in)
//   explosion.png  the eight-frame fireball over every blast, and the ring on the deck under it
//   blast_back     Santa, when a blast is what hurt him (sprites3d.js ANIMS.blast). He isn't moved:
//                  the knockback itself is task 200.
//
// An overlay is one camera-facing quad showing one 384 px cell (192 in the pack), played once through
// its row at SETTINGS.fps, unlit, drawn at the characters' scale, then returned to the pool.
//
// FLOOR LIGHT ("effects need acting": the most convincing cue in a projectile or a spell is its light sliding
// across the floor under it). No THREE.PointLight / SpotLight is ever added for it (a new light recompiles every
// lit shader in the scene): a pre-allocated pool of soft radial light-wash decals lies flat on the deck at
// SETTINGS.floor.y, additive, unfogged, depthWrite off, renderOrder 3 and userData.glow (so it reads through the
// Rudolph Protocol's dark: visuals.js's glow layer). One shared radial CanvasTexture; nothing allocated per frame.
//   PortOverlays.flashFloor(x, z, color, radius, life, intensity)  a one-off wash that fades over `life` s
//   PortOverlays.trackLight(id, x, z, color, radius, intensity)     a pool that follows something: call it every
//                frame the thing is live (id: any key, a string or the object itself); a frame without the call
//                and it fades out over SETTINGS.floor.release s. dropLight(id) puts one out at once.
//   PortOverlays.boom() washes the deck under every blast by itself, sized to its radius, over the 8-frame fireball.
window.PortOverlays = (function () {
  'use strict';
  const SETTINGS = {
    fps: 14, pool: 16,
    cellTiles: 192 / (900 / 11.5),   // a 384 px cell at the pack's half size, in tiles of the 1600 x 900 frame (sprites3d.js cellTiles)
    fpCell: 3.3,                     // first person: a cell's side in tiles
    height: {body: .95, deck: .06},  // where on a standing figure an overlay is centred; the ring's height over the deck
    toward: .7,                      // tiles toward the camera, so the quad sits in front of the figure it is over
    scale: {impact: 1, blood: 1, explosion: 1.25, ring: 1.5},   // on top of the blast's own radius for the last two
    boomMemory: .3,                  // s a blast is remembered when deciding what just hurt someone
    boomReach: .8,                   // tiles beyond its radius that still count
    santaBlast: {hold: .55, fps: 8},
    rows: {impact: {light: 0, heavy: 1, blocked: 2, knockout: 3}, blood: {right: 0, left: 1, up: 2, burst: 3}, explosion: {fire1: 0, fire2: 1, ring: 2}},
    // The floor light. y: on the deck, under the boss's decals (.05-.085) and over the planks; flashes / tracks: the
    // pool sizes; release: s a track fades out once nobody calls trackLight for it; attack: s a wash takes to come
    // up; max: the most a wash adds (intensity is clamped to it); boom: a blast's wash, [core, outer] as {color,
    // radius (x the blast's), intensity}, its flicker, how much it spreads as it dies, and the heights over which a
    // blast high up fades out of it.
    floor: {y: .038, flashes: 14, tracks: 16, release: .09, attack: .03, max: 1.6,
      boom: {core: {color: 0xffd890, radius: .85, intensity: 1.15}, outer: {color: 0xff6a1e, radius: 1.8, intensity: .85},
        flicker: .16, grow: .45, high: [1.2, 5]}},
  };
  const queue = [];   // blasts reported before / between frames: {x, z, h, radius}
  // Called by the game's explosion functions. x, z: where on the deck; h: height; radius: the blast's reach in tiles.
  function boom(x, z, h, radius) { queue.push({x, z, h: h || 0, radius: radius || 2}); if (queue.length > 32) queue.shift(); }

  // ---- the floor light's data: fixed slots, filled in place (nothing is allocated after load). The meshes that
  // draw them are create()'s; before it runs (or without it) the calls are harmless.
  const F = SETTINGS.floor, clamp01 = v => (v < 0 ? 0 : v > 1 ? 1 : v);
  const slot = () => ({live: false, x: 0, z: 0, r: 1, g: 1, b: 1, radius: 1, intensity: 0, life: 1, t: 0, boom: 0, id: null, stamp: 0, level: 0});
  const flashes = Array.from({length: F.flashes}, slot), tracks = Array.from({length: F.tracks}, slot);
  const floorStats = {flashes: 0, tracks: 0, dropped: 0, live: 0};
  let frame = 0;
  function tint(o, color) { const c = (color >>> 0) & 0xffffff; o.r = (c >> 16) / 255; o.g = ((c >> 8) & 255) / 255; o.b = (c & 255) / 255; }
  // A one-off wash of light on the deck at (x, z): color (hex), radius (tiles), life (s), intensity (0..F.max).
  // boom (internal): 1 for a blast's wash, which flickers frame to frame with the fireball and spreads as it fades.
  function flashFloor(x, z, color = 0xffb060, radius = 2, life = .3, intensity = 1, boom = 0) {
    if (!(isFinite(x) && isFinite(z)) || !(radius > 0) || !(life > 0) || !(intensity > 0)) return;
    let o = null, oldest = null;
    for (const f of flashes) { if (!f.live) { o = f; break; } if (!oldest || f.t / f.life > oldest.t / oldest.life) oldest = f; }
    if (!o) { o = oldest; floorStats.dropped++; }   // full: the one nearest its end makes way
    o.live = true; o.x = x; o.z = z; o.radius = radius; o.life = life; o.t = 0; o.boom = boom;
    o.intensity = Math.min(F.max, intensity); tint(o, color); floorStats.flashes++;
  }
  // A pool of light that follows something over the deck. Call it every frame it should show.
  function trackLight(id, x, z, color = 0xffb060, radius = 1.5, intensity = .8) {
    if (id == null || !(isFinite(x) && isFinite(z))) return;
    let o = null, free = null, dim = null;
    for (const t of tracks) {
      if (t.live && t.id === id) { o = t; break; }
      if (!t.live) { if (!free) free = t; } else if (t.stamp !== frame && (!dim || t.level < dim.level)) dim = t;
    }
    if (!o) {
      o = free || dim;   // full: take one that's already fading
      if (!o) { floorStats.dropped++; return; }
      o.live = true; o.id = id; o.level = 0; floorStats.tracks++;
    }
    o.x = x; o.z = z; o.radius = Math.max(.05, radius); o.intensity = Math.min(F.max, Math.max(0, intensity)); tint(o, color);
    o.stamp = frame;
  }
  // Put out a tracked light at once (a grenade caught, a rocket cancelled), or every light (a reset).
  function dropLight(id) { for (const t of tracks) if (t.live && t.id === id) { t.live = false; t.id = null; } }
  function clearFloor() { for (const o of flashes) o.live = false; for (const t of tracks) { t.live = false; t.id = null; } }

  function create(THREE, scene, opts) {
    const {sprites, player, combat, getMode} = opts, S = SETTINGS, pack = window.SpritePack;
    const guards = Stealth.guards;
    const stats = {spawned: 0, live: 0, impact: 0, blood: 0, explosion: 0, santaBlasts: 0, dropped: 0};
    const fwd = new THREE.Vector3(), right = new THREE.Vector3();
    const geo = new THREE.PlaneGeometry(1, 1), flat = new THREE.PlaneGeometry(1, 1); flat.rotateX(-Math.PI / 2);
    const pool = [];
    for (let i = 0; i < S.pool; i++) {
      const mat = new THREE.MeshBasicMaterial({transparent: false, alphaTest: .5, depthWrite: false, fog: false, side: THREE.DoubleSide});
      const mesh = new THREE.Mesh(geo, mat); mesh.visible = false; mesh.renderOrder = 6; mesh.frustumCulled = false; mesh.name = 'overlay-fx';
      scene.add(mesh);
      pool.push({mesh, mat, tex: new Map(), live: false, sheet: '', row: 0, frames: 4, t: 0, size: 1, x: 0, y: 0, z: 0, lie: false, follow: null});
    }
    // ---- the floor light's meshes: one each for the flash and track slots over one shared soft radial wash
    const washTex = (() => {
      const cv = document.createElement('canvas'); cv.width = cv.height = 128; const c = cv.getContext('2d');
      const gr = c.createRadialGradient(64, 64, 0, 64, 64, 64);
      // a hot middle that falls away fast, then a long soft skirt: how a light reads on a wet deck
      gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.18, 'rgba(255,255,255,.72)'); gr.addColorStop(.45, 'rgba(255,255,255,.28)');
      gr.addColorStop(.75, 'rgba(255,255,255,.07)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = gr; c.fillRect(0, 0, 128, 128);
      const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
    })();
    const washMesh = () => {
      const mat = new THREE.MeshBasicMaterial({map: washTex, color: 0xffffff, transparent: true, opacity: 1, depthWrite: false, fog: false,
        blending: THREE.AdditiveBlending, side: THREE.DoubleSide});
      const m = new THREE.Mesh(flat, mat); m.visible = false; m.frustumCulled = false; m.renderOrder = 3; m.userData.glow = true; m.name = 'floor-light';
      m.position.y = F.y; scene.add(m); return m;
    };
    const flashMeshes = flashes.map(washMesh), trackMeshes = tracks.map(washMesh);
    clearFloor();   // a new create() starts dark
    // (additive: the colour times the level IS the brightness, so opacity stays 1)
    function wash(m, o, level, radius) {
      if (level <= .004) { m.visible = false; return; }
      m.position.set(o.x, F.y, o.z); m.scale.set(radius * 2, 1, radius * 2);
      m.material.color.setRGB(o.r * level, o.g * level, o.b * level);
      m.visible = true; floorStats.live++;
    }
    function updateFloor(dt) {
      floorStats.live = 0;
      for (let i = 0; i < flashes.length; i++) {
        const o = flashes[i], m = flashMeshes[i];
        if (!o.live) { m.visible = false; continue; }
        o.t += dt;
        const k = o.t / o.life;
        if (k >= 1) { o.live = false; m.visible = false; continue; }
        const up = F.attack > 0 ? clamp01(o.t / F.attack) : 1, fall = (1 - k) * (1 - k);
        let level = o.intensity * up * fall, radius = o.radius;
        if (o.boom) {   // a blast's: frame by frame with the fireball (S.fps), a flicker, spreading as it dies
          const f = Math.floor(o.t * S.fps);
          level *= 1 - F.boom.flicker * (f & 1) - F.boom.flicker * .5 * Math.max(0, Math.sin(o.t * 61));
          radius *= 1 + F.boom.grow * Math.sqrt(k);
        }
        wash(m, o, level, radius);
      }
      for (let i = 0; i < tracks.length; i++) {
        const o = tracks[i], m = trackMeshes[i];
        if (!o.live) { m.visible = false; continue; }
        if (o.stamp === frame) o.level = F.attack > 0 ? Math.min(1, o.level + dt / F.attack) : 1;   // (dt 0, paused: it holds)
        else if ((o.level -= F.release > 0 ? dt / F.release : 1) <= 0) { o.live = false; o.id = null; m.visible = false; continue; }
        wash(m, o, o.intensity * o.level, o.radius);
      }
      frame = (frame + 1) | 0;   // the next frame's trackLight calls stamp this
    }
    function floorBoom(b) {   // the wash under a blast, sized to it, dimmer the higher it went off
      const B = F.boom, hi = 1 - clamp01((b.h - B.high[0]) / (B.high[1] - B.high[0])), life = 8 / S.fps;
      if (hi <= 0) return;
      flashFloor(b.x, b.z, B.outer.color, b.radius * B.outer.radius, life, B.outer.intensity * hi, 1);
      flashFloor(b.x, b.z, B.core.color, b.radius * B.core.radius, life * .7, B.core.intensity * hi, 1);
    }

    function frameOf(o, i) {
      const key = 'fx/' + o.sheet, s = pack.sheet(key), base = sprites.sheetTexture(key);
      if (!s || !base) return false;
      let t = o.tex.get(key);
      if (!t) { t = base.clone(); t.needsUpdate = true; o.tex.set(key, t); }
      const cols = pack.count(s.cols), rows = pack.count(s.rows), row = o.row + Math.floor(i / cols), col = i % cols;
      t.repeat.set(1 / cols, 1 / rows); t.offset.set(col / cols, 1 - (row + 1) / rows);
      if (o.mat.map !== t) { o.mat.map = t; o.mat.needsUpdate = true; }
      return true;
    }
    // Play one row of a sheet at a point. o: {size (x the cell), frames (8 runs on into the next row), lie (flat on the deck), follow (a guard or the player)}
    function spawn(sheet, row, x, y, z, o = {}) {
      if (!sprites.enabled || !pack.ok || !pack.sheet('fx/' + sheet)) return null;
      let slot = pool.find(p => !p.live);
      if (!slot) { slot = pool.reduce((a, b) => (a.t > b.t ? a : b)); stats.dropped++; }
      Object.assign(slot, {live: true, sheet, row, frames: o.frames || 4, t: 0, size: o.size || 1, x, y, z, lie: !!o.lie, follow: o.follow || null,
        dx: o.follow ? x - o.follow.x : 0, dz: o.follow ? z - o.follow.y : 0});
      slot.mesh.geometry = slot.lie ? flat : geo;
      stats.spawned++; stats[sheet]++;
      return slot;
    }
    const over = (who, sheet, row, o) => spawn(sheet, row, who.x, S.height.body, who.y, {follow: who, ...o});
    // Which way a shot sprays on screen: away from the shooter, left or right by the camera's right vector.
    function sprayRow(from, to) {
      if (!from) return S.rows.blood.burst;
      const side = (to.x - from.x) * right.x + (to.y - from.y) * right.z;
      return Math.abs(side) < .25 ? S.rows.blood.up : side > 0 ? S.rows.blood.right : S.rows.blood.left;
    }
    function shot(who, from) {
      if (PortGfx.gore) over(who, 'blood', sprayRow(from, who));
      else over(who, 'impact', S.rows.impact.light);
    }

    // ---- what the game did since last frame
    const seen = guards.map(g => ({flinch: g.flinch || 0, hitFlash: g.hitFlash || 0, down: Stealth.isDown(g), hp: g.hp}));
    const recent = [];   // blasts still remembered
    let lastHealth = null, parries = 0, blocks = 0, time = 0;
    const blastNear = (x, z) => recent.some(b => Math.hypot(b.x - x, b.z - z) <= b.radius + S.boomReach);
    function watch(health, mode) {
      // blasts
      while (queue.length) {
        const b = queue.shift(); b.t = time; recent.push(b);
        floorBoom(b);   // the deck lights up under it, Luke's sheets on or off
        const k = Math.max(.6, b.radius / 2);
        spawn('explosion', S.rows.explosion.fire1, b.x, Math.max(S.height.body * .8, b.h + .3), b.z, {frames: 8, size: S.scale.explosion * k});
        if (b.h < 1.6) spawn('explosion', S.rows.explosion.ring, b.x, S.height.deck, b.z, {size: S.scale.ring * k, lie: true});
      }
      while (recent.length && time - recent[0].t > S.boomMemory) recent.shift();
      // Santa
      if (lastHealth != null && health < lastHealth - .01) {
        const striker = sprites.guards.findIndex((b, i) => b && b.a && b.a.strike > 0 && !Stealth.isDown(guards[i]));
        const kind = striker >= 0 ? sprites.guards[striker].kind : null;
        if (blastNear(player.x, player.y)) {
          if (health > 0 && sprites.playSanta('blast', {hold: S.santaBlast.hold, fps: S.santaBlast.fps})) stats.santaBlasts++;   // (in first person his sprite isn't drawn)
        } else if (kind === 'deck_hand' || kind === 'guard_dog') over(player, 'impact', S.rows.impact.heavy);
        else shot(player, striker >= 0 ? guards[striker] : null);   // a merc's burst, the sneak's bullets, a harpoon, the chopper's guns
      }
      lastHealth = health;
      // guards
      for (let i = 0; i < guards.length; i++) {
        const g = guards[i], s = seen[i], down = Stealth.isDown(g);
        const hit = (g.flinch || 0) > s.flinch + 1e-4 || (g.hitFlash || 0) > s.hitFlash + 1e-4;
        const fell = down && !s.down;
        s.flinch = g.flinch || 0; s.hitFlash = g.hitFlash || 0; s.down = down;
        if (!(hit || fell) || g.dormant || g.offstage || g.bagged || g.dusted) continue;
        if (blastNear(g.x, g.y)) continue;                       // the fireball is already on him
        if (mode === 'finale' && !g.boss) shot(g, player);         // the shotgun
        else over(g, 'impact', fell ? S.rows.impact.knockout : g.boss ? S.rows.impact.light : S.rows.impact.heavy);
      }
      // flourish.js counted a parry or a block: the white spark between them
      const fl = opts.flourish && opts.flourish.stats;
      if (fl) {
        if (fl.parries > parries || fl.blocks > blocks) {
          let near = null, best = 3;
          for (const g of guards) { const d = Math.hypot(g.x - player.x, g.y - player.y); if (d < best && !Stealth.isDown(g)) { best = d; near = g; } }
          const mx = near ? (near.x + player.x) / 2 : player.x, mz = near ? (near.y + player.y) / 2 : player.y;
          spawn('impact', S.rows.impact.blocked, mx, S.height.body, mz, {size: fl.parries > parries ? 1 : .7});
        }
        parries = fl.parries; blocks = fl.blocks;
      }
    }

    function update(dt, realDt, camera, ctx) {
      time += dt;
      camera.getWorldDirection(fwd); right.setFromMatrixColumn(camera.matrixWorld, 0);
      const fold = !!camera.isOrthographicCamera;
      if (dt > 0) watch(ctx.health, ctx.mode);
      updateFloor(dt);
      stats.live = 0;
      for (const o of pool) {
        if (!o.live) { o.mesh.visible = false; continue; }
        o.t += dt;
        const i = Math.floor(o.t * S.fps);
        if (i >= o.frames || !sprites.enabled || !frameOf(o, Math.min(i, o.frames - 1))) { o.live = false; o.mesh.visible = false; continue; }
        const x = o.follow ? o.follow.x + o.dx : o.x, z = o.follow ? o.follow.y + o.dz : o.z;
        const side = (fold ? S.cellTiles : S.fpCell * .5) * (o.sheet === 'explosion' ? 1 : S.scale[o.sheet]) * o.size;
        if (o.lie) { o.mesh.position.set(x, o.y, z); o.mesh.quaternion.identity(); o.mesh.scale.set(side, 1, side * .8); }
        else {
          o.mesh.position.set(x, o.y, z).addScaledVector(fwd, -S.toward);
          o.mesh.quaternion.copy(camera.quaternion); o.mesh.scale.set(side, side, 1);
        }
        o.mesh.visible = true; stats.live++;
      }
    }
    return {update, spawn, over, boom, flashFloor, trackLight, dropLight, clearFloor, floorStats, stats, settings: S, pool, sprayRow,
      floorMeshes: flashMeshes.concat(trackMeshes), get recent() { return recent; }};
  }
  return {create, boom, flashFloor, trackLight, dropLight, clearFloor, floorStats, SETTINGS};
}());
