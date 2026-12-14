// Task 189, the SAVE CHIMNEY (Jamie, 2026-11-12: "it's hard to see the save tree, which needs to be
// better. It's becoming a save chimney, with stocking sprites incoming later").
//
// Mrs. Claus's save point is a brick chimney now. Wave 4: a true-3D build after Luke's save_chimney.png: pixel-art mossy
// brick and carved stone (NearestFilter canvas textures), a stepped plinth, a deep sooted firebox with crossed logs, a
// roaring layered-flame fire and rising sparks, an evergreen mantel garland with four knit stockings, a tapered flue with
// a terracotta pot, and spiralling golden fairy lights, plus a soft column of light off the flue. Static masonry is baked
// into a few merged, shared geometries (one set for every chimney). Every part is a glow-layer object (visuals.js:
// userData.glow), so it shows through the Rudolph Protocol's black the way the breadcrumbs do, and
// one small warm light sits in the hearth of whichever chimney is nearest Santa. It pulses while a
// save is on offer (this chimney isn't the checkpoint he'd come back to) and burns steady once it is.
//
// Look only. The save itself is still sack.js (def.saveBags, the bag API, the Mrs. Claus screen):
// this file never saves, loads or touches a guard. level.js leaves its red cone out when this file
// is loaded; the chimney carries the cone's userData.saveBagId, so death.js's rebirth finds it.
//
// THE HOOK FOR LUKE'S STOCKINGS. The stockings and the brickwork are placeholders:
//   chimney.useSheet(image, {replace: 'stocking' | 'all', frames, fps, height})
//     swaps the placeholder for a sheet (an Image, a canvas or a THREE.Texture; `frames` cells side
//     by side, played at `fps`). 'stocking': the sheet hangs on the mantel in place of the two
//     boxes. 'all': the sheet is the whole chimney and only the glow is kept. useSheet(null) puts
//     the placeholder back.
//   chimney.usePack()
//     checks SpritePack.item once the pack has loaded. On HTTP with #looseart it also looks for loose PNGs in
//     assets/sprites_luke/items. File launches use the packed atlas (tools/pack_sprites.py).
//     Wave 3: only stockings auto-apply; a packed/loose whole-chimney image ('all') is NOT swapped onto a flat billboard,
//     so the 3D brick chimney stays (Jamie: the billboard looked "2-dimensional in a 3-dimensional space"). Call
//     useSheet(img, {replace: 'all'}) yourself to opt in. Names: PortChimney.SPRITES.
//
// MORE CHIMNEYS (PortChimney.extend(def), before the level is built, as PortRedacted.extend / PortBlackout.extend are):
// levels.js is Luke's and is not edited; EXTRA below is this file's own list of save chimneys, by floor, added to
// def.saveBags in place (so sack.js, the minimap and death.js, which all read that list, have them too). Safe to call
// twice. create() calls it as well, for a page that never did.
window.PortChimney = (function () {
  'use strict';
  const NAME = 'SAVE CHIMNEY';
  const SPRITES = {
    all: ['save_chimney', 'chimney', 'fireplace', 'hearth', 'save_fireplace', 'save_hearth'],
    stocking: ['stocking', 'stockings', 'christmas_stocking', 'christmas_stockings', 'save_stocking', 'save_stockings', 'chimney_stocking', 'chimney_stockings'],
  };
  // Save chimneys this file adds, by floor (tiles, the same shape as levels.js's saveBags). sack.js stands Santa at
  // (x + .5, y + 1.3) after a save or a rebirth, so the tile SOUTH of each must be floor.
  //   bag_yacht_entry  just inside the yacht door (121,48), against the crew quarters' west wall: he comes back at
  //                    (122.5, 50.3), aboard, with the gangplank behind him
  const EXTRA = {
    floor1_yacht: [{id: 'bag_yacht_entry', x: 122, y: 50}],
  };
  // Playtest 5: the order Santa meets the chimneys in, by floor (EXTRA's are pushed on the end of def.saveBags, so the
  // list's own order isn't the route). sack.js's rule that the chimney lit last wins goes by it. A floor not listed
  // goes by def.saveBags' order.
  const ROUTE = {
    floor1_yacht: ['bag_pier', 'bag_walkway', 'bag_yacht_entry', 'bag_stairs', 'bag_deck2'],
  };
  // Where chimney `id` comes on the floor's route (0 first), or -1 if it isn't one of the floor's.
  function routeRank(def, id) {
    const route = def && ROUTE[def.id];
    const at = route ? route.indexOf(id) : -1;
    if (at >= 0) return at;
    const list = (def && def.saveBags) || [];
    const i = list.findIndex(b => b.id === id);
    return i < 0 ? -1 : (route ? route.length : 0) + i;
  }
  // The floor's extra chimneys into def.saveBags (in place: the list is shared). Returns the ids it added.
  function extend(def) {
    if (!def || !Array.isArray(def.saveBags)) return [];
    const added = [];
    for (const bag of EXTRA[def.id] || []) {
      if (def.saveBags.some(b => b.id === bag.id)) continue;
      def.saveBags.push({...bag}); added.push(bag.id);
    }
    return added;
  }
  const padOn = () => !!(window.PortGamepad && PortGamepad.enabled);
  const MANTEL = 1.02, TOP = 2.3;
  const SETTINGS = {
    ember: 0xffa23c,           // the hearth's colour: the ember, its light, the pool on the floor, the column
    light: {intensity: 7, distance: 3.6, decay: 1.5, height: .45, out: .62},   // the one real light, at the nearest hearth
    column: {height: 5, top: .62, bottom: .24, lit: .22, dark: .95},           // opacity in the light / in the blackout
    pool: {radius: 1.6, lit: .3, dark: 1},
    brick: {lit: .35, dark: 2.4},                                               // the brickwork's own glow (emissiveIntensity)
    pulse: {rate: 2.6, near: 6, low: .5, saved: .62},   // a save on offer breathes low..1; at the chimney it quickens; saved: steady
    range: 1.3,                // sack.js's reach (nearby): where the pulse quickens
    sheet: {stocking: .62, all: TOP},   // a swapped-in sheet's height, tiles
  };

  // A soft round blob (the pool, the hearth's halo) and an upward fade (the column), white, tinted by the material.
  function blobTexture(THREE) {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.45, 'rgba(255,255,255,.7)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  }
  function fadeTexture(THREE) {
    const c = document.createElement('canvas'); c.width = 4; c.height = 64;
    const x = c.getContext('2d'), g = x.createLinearGradient(0, 64, 0, 0);   // canvas bottom = the column's foot
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.45, 'rgba(255,255,255,.6)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, 4, 64);
    return new THREE.CanvasTexture(c);
  }
  // ---- Wave 4: pixel-art masonry (Luke's save_chimney.png palette), drawn once on 64x64 canvases and shared by every chimney.
  function mulberry(seed) {
    return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  }
  function shade(hex, f) {
    const n = parseInt(hex.slice(1), 16), c = v => Math.max(0, Math.min(255, Math.round(v * f)));
    return 'rgb(' + c(n >> 16) + ',' + c((n >> 8) & 255) + ',' + c(n & 255) + ')';
  }
  function pixelTexture(THREE, draw) {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    draw(c.getContext('2d'));
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestMipmapLinearFilter;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  }
  const wrap64 = v => ((v % 64) + 64) % 64;
  // Weathered terracotta and grey-brown brick, deep mortar, moss creeping in the joints and the lower courses.
  function brickTexture(THREE) {
    return pixelTexture(THREE, ctx => {
      const rnd = mulberry(1225), MORTAR = '#2a1c18', tones = ['#7e493b', '#945844', '#663a2f', '#5a5652'], MOSS = ['#3e6835', '#528243'];
      const dot = (x, y, color) => { ctx.fillStyle = color; ctx.fillRect(wrap64(x), y, 1, 1); };
      ctx.fillStyle = MORTAR; ctx.fillRect(0, 0, 64, 64);
      for (let row = 0; row < 8; row++) for (let col = -1; col < 5; col++) {
        const x0 = col * 16 + (row % 2) * 8, y0 = row * 8, base = tones[rnd() < .16 ? 3 : (rnd() * 3 | 0)], low = row >= 6;
        for (let y = 0; y < 7; y++) for (let x = 0; x < 15; x++) {
          let f = 1; if (y === 0) f *= 1.16; else if (y === 6) f *= .78; if (x === 0) f *= 1.06; else if (x === 14) f *= .86;
          const r = rnd(); if (r < .2) f *= .86; else if (r > .92) f *= 1.12;
          dot(x0 + x, y0 + y, shade(base, f));
          if (low && y >= 4 && rnd() < .24) dot(x0 + x, y0 + y, MOSS[rnd() < .5 ? 0 : 1]);
          else if (rnd() < .012) dot(x0 + x, y0 + y, MORTAR);
        }
        for (let x = 0; x < 16; x++) if (rnd() < (low ? .45 : .06)) dot(x0 + x, y0 + 7, MOSS[rnd() < .5 ? 0 : 1]);   // moss in the joints
        for (let y = 0; y < 7; y++) if (rnd() < (low ? .4 : .05)) dot(x0 + 15, y0 + y, MOSS[rnd() < .5 ? 0 : 1]);
      }
    });
  }
  // Carved limestone / slate blocks: the plinth, the mantel, the corbels. Hairline cracks and a little moss.
  function stoneTexture(THREE) {
    return pixelTexture(THREE, ctx => {
      const rnd = mulberry(4077), MORTAR = '#4a443c', tones = ['#a79e8d', '#bfb6a4', '#7d7569'], MOSS = ['#3e6835', '#528243'];
      const dot = (x, y, color) => { ctx.fillStyle = color; ctx.fillRect(wrap64(x), wrap64(y), 1, 1); };
      ctx.fillStyle = MORTAR; ctx.fillRect(0, 0, 64, 64);
      for (let row = 0; row < 4; row++) for (let col = -1; col < 3; col++) {
        const x0 = col * 32 + (row % 2) * 16, y0 = row * 16, base = tones[rnd() * 3 | 0];
        for (let y = 0; y < 15; y++) for (let x = 0; x < 31; x++) {
          let f = 1; if (y === 0) f *= 1.12; else if (y === 14) f *= .82; if (x === 0) f *= 1.06; else if (x === 30) f *= .88;
          const r = rnd(); if (r < .22) f *= .9; else if (r > .93) f *= 1.1;
          dot(x0 + x, y0 + y, shade(base, f));
          if (y >= 11 && rnd() < .06) dot(x0 + x, y0 + y, MOSS[rnd() < .5 ? 0 : 1]);
        }
      }
      for (let k = 0; k < 5; k++) {   // cracks: short random walks, a green speck where they end
        let x = rnd() * 64 | 0, y = rnd() * 64 | 0;
        for (let i = 0; i < 9 + (rnd() * 6 | 0); i++) { dot(x, y, '#5a5348'); x += (rnd() * 3 | 0) - 1; y += rnd() < .7 ? 1 : 0; }
        if (rnd() < .6) dot(x, y, MOSS[0]);
      }
    });
  }

  // opts: {def, player, sack, dark: () => 0..1 (blackout.amount)}
  function create(THREE, scene, opts) {
    const {def, player} = opts;
    extend(def);   // a page that didn't call PortChimney.extend(def) itself still gets this floor's extra chimneys
    const S = SETTINGS, blob = blobTexture(THREE), fade = fadeTexture(THREE);
    const lam = (color, emissive) => new THREE.MeshLambertMaterial({color, emissive, emissiveIntensity: S.brick.lit, flatShading: true, fog: false});
    const basic = color => new THREE.MeshBasicMaterial({color, fog: false});
    const additive = (map, o = {}) => new THREE.MeshBasicMaterial({color: S.ember, map, transparent: true, opacity: 0, depthWrite: false,
      blending: THREE.AdditiveBlending, fog: false, ...o});
    // fog: false on everything: the same shader in the lit pass and the blackout's glow pass (no recompile as the lights die)
    const brick = lam(0xffffff, 0x4a1a0e), stone = lam(0xffffff, 0x4a4030), soot = lam(0x2a2422, 0x100c0a);
    const firebrick = lam(0x7a6a66, 0x24100a), pot = lam(0xb0592f, 0x4a1e0e);   // the firebox's sooted brick; the terracotta chimney pot
    brick.map = brickTexture(THREE); firebrick.map = brick.map; stone.map = stoneTexture(THREE);
    const tinted = color => lam(color, new THREE.Color(color).multiplyScalar(.3));
    const greens = [tinted(0x2f6b3a), tinted(0x1f4f2c), tinted(0x4a9a52)];
    const stock = {crimson: tinted(0xc8283a), cream: tinted(0xf2ead8), green: tinted(0x1f7a3d), gold: tinted(0xe0b035), white: tinted(0xf4f4f4), berry: tinted(0x8a2352)};
    const lit = [brick, stone, soot, firebrick, pot, ...greens, ...Object.values(stock)];
    const berryMat = basic(0xc8283a), goldMat = basic(0xe6b43a), wireMat = basic(0x1c261c);
    const flameMat = {outer: basic(0xe63e12), mid: basic(0xff8c24), core: basic(0xfff29c)}, sparkMat = basic(0xffd27a);

    // ---- build helpers (set-up time only): a part is a geometry with its transform; merge() bakes parts into one geometry
    const up = new THREE.Vector3(0, 1, 0);
    const part = (g, x, y, z, rx = 0, ry = 0, rz = 0) => ({g, m: new THREE.Matrix4().compose(new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1))});
    const along = (g, x, y, z, dx, dy, dz) => ({g, m: new THREE.Matrix4().compose(new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromUnitVectors(up, new THREE.Vector3(dx, dy, dz).normalize()), new THREE.Vector3(1, 1, 1))});
    const bx = (list, w, h, d, x, y, z, rx, ry, rz) => list.push(part(new THREE.BoxGeometry(w, h, d), x, y, z, rx, ry, rz));
    // tile: world units per texture repeat (box-projected UVs, so every block face carries the same brick size)
    function merge(parts, tile) {
      const pos = [], nor = [], uv = [];
      for (const {g, m} of parts) {
        const n = g.index ? g.toNonIndexed() : g.clone(); n.applyMatrix4(m);
        const p = n.attributes.position, nn = n.attributes.normal;
        for (let i = 0; i < p.count; i++) {
          const x = p.getX(i), y = p.getY(i), z = p.getZ(i), ax = Math.abs(nn.getX(i)), ay = Math.abs(nn.getY(i)), az = Math.abs(nn.getZ(i));
          pos.push(x, y, z); nor.push(nn.getX(i), nn.getY(i), nn.getZ(i));
          if (tile) { if (ax >= ay && ax >= az) uv.push(z / tile, y / tile); else if (ay >= az) uv.push(x / tile, z / tile); else uv.push(x / tile, y / tile); }
        }
        n.dispose();
      }
      const out = new THREE.BufferGeometry();
      out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
      if (tile) out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      return out;
    }
    function tapered(w, h, d, topScale) {
      const g = new THREE.BoxGeometry(w, h, d), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) p.setXYZ(i, p.getX(i) * topScale, p.getY(i), p.getZ(i) * topScale);
      g.computeVertexNormals();
      return g;
    }

    // ---- the masonry. The mouth faces +z, where sack.js stands Santa after a save. Brick, firebox brick, carved stone.
    const BR = [], FB = [], ST = [];
    bx(BR, .80, .90, .26, 0, .54, -.15); bx(BR, .07, .90, .54, -.405, .54, -.01); bx(BR, .07, .90, .54, .405, .54, -.01);   // back mass, side cheeks
    bx(BR, .80, .30, .46, 0, .83, -.05);                                                                                       // the panel over the lintel
    bx(BR, .76, .12, .50, 0, 1.14, -.02); bx(BR, .64, .10, .42, 0, 1.25, -.03); bx(BR, .54, .10, .36, 0, 1.35, -.03);          // corbelled shoulder
    BR.push(part(tapered(.50, .64, .40, .72), 0, 1.72, -.03));                                                                 // the tapered flue, 1.40 .. 2.04
    bx(FB, .42, .49, .04, 0, .34, 0); bx(FB, .04, .49, .26, -.20, .34, .14); bx(FB, .04, .49, .26, .20, .34, .14); bx(FB, .42, .04, .26, 0, .56, .14);   // deep firebox
    bx(ST, .92, .05, .72, 0, .025, .03); bx(ST, .80, .045, .66, 0, .0725, .03); bx(ST, .62, .03, .20, 0, .015, .49);           // stepped plinth, hearth apron (sill)
    for (const s of [-1, 1]) {
      bx(ST, .18, .07, .26, s * .29, .13, .14); bx(ST, .14, .40, .22, s * .29, .365, .14); bx(ST, .18, .06, .26, s * .29, .595, .14);   // jamb pilasters: base, shaft, capital
      bx(ST, .10, .10, .26, s * .21, .575, .14, 0, 0, Math.PI / 4);                                                              // the beveled arch corner
      bx(ST, .09, .08, .16, s * .385, .91, .25);                                                                                 // mantel corbels
    }
    bx(ST, .86, .08, .50, 0, .64, 0); bx(ST, .12, .13, .05, 0, .64, .275);                                                      // lintel beam and keystone
    bx(ST, .80, .04, .54, 0, .98, .03); bx(ST, .88, .06, .62, 0, 1.03, .03); bx(ST, .92, .02, .66, 0, 1.07, .03);               // the molded mantel: cove, shelf, bead
    bx(ST, .80, .03, .54, 0, 1.195, -.02); bx(ST, .68, .03, .46, 0, 1.295, -.03); bx(ST, .58, .03, .40, 0, 1.395, -.03);          // ledges between the shoulder steps
    bx(ST, .44, .04, .36, 0, 2.06, -.03); ST.push(part(tapered(.42, .06, .34, 1.25), 0, 2.11, -.03)); bx(ST, .54, .03, .44, 0, 2.155, -.03);   // flared crown
    const potParts = [part(new THREE.CylinderGeometry(.095, .11, .09, 10), 0, 2.215, -.03), part(new THREE.CylinderGeometry(.115, .115, .04, 10), 0, 2.28, -.03)];
    const sootParts = [part(new THREE.CircleGeometry(.085, 10), 0, TOP + .002, -.03, -Math.PI / 2)];

    // ---- the garland: spruce tufts along the mantel, an end-drape each side, holly berries and gold ornaments
    const rnd = mulberry(77), G = [[], [], []], BERRY = [], GOLD = [];
    const tuftA = new THREE.ConeGeometry(.052, .17, 5), tuftB = new THREE.ConeGeometry(.066, .22, 5); tuftA.translate(0, .085, 0); tuftB.translate(0, .11, 0);
    for (let i = 0; i < 13; i++) for (let k = 0; k < 2; k++) {
      const x = -.42 + i * .07 + (rnd() - .5) * .03;
      G[(i + k) % 3].push(part(tuftA, x, 1.09 + k * .012, .27 + k * .045 + (rnd() - .5) * .03, .5 + rnd() * .7, 0, (rnd() - .5) * 1.3));
    }
    for (let i = 0; i < 8; i++) G[i % 3].push(part(tuftB, -.38 + i * .109, 1.085, .16 + (rnd() - .5) * .06, .1 + rnd() * .3, 0, (rnd() - .5) * .8));
    for (const s of [-1, 1]) for (let j = 0; j < 4; j++) G[(j + 1) % 3].push(part(tuftA, s * (.44 - j * .012), 1.09 - j * .004, .24 + j * .045, 0, 0, Math.PI + (rnd() - .5) * .7));
    G[1].push(part(new THREE.CylinderGeometry(.028, .028, .92, 6), 0, 1.09, .30, 0, 0, Math.PI / 2));
    for (let i = 0; i < 14; i++) BERRY.push(part(new THREE.IcosahedronGeometry(.02, 0), -.4 + rnd() * .8, 1.115 + rnd() * .04, .29 + rnd() * .06));
    const ornX = [-.37, -.22, -.07, .1, .25, .38], ball = new THREE.SphereGeometry(.026, 6, 5);
    ornX.forEach((x, i) => GOLD.push(part(ball, x, 1.12 + (i % 2) * .01, .325)));
    GOLD.push(part(ball, -.45, .95, .30), part(ball, .45, .95, .32));
    const stockingX = [-.30, -.10, .10, .30], hook = new THREE.SphereGeometry(.016, 5, 4);
    for (const x of stockingX) GOLD.push(part(hook, x, 1.04, .355));

    // ---- the fairy lights: a dark wire spiral round the flue and shoulder (2.5 turns), another down the right side, 21 gold bulbs
    const rectPt = (cx, cz, hw, hd, a, y) => {
      const c = Math.cos(a), s = Math.sin(a), r = 1 / Math.max(Math.abs(c) / hw, Math.abs(s) / hd);
      return new THREE.Vector3(cx + c * r, y, cz + s * r);
    };
    const flueExt = y => {   // half width/depth of the masonry at height y, plus the wire's stand-off
      let w, d;
      if (y >= 1.40) { const s = 1 - .28 * Math.min(1, (y - 1.40) / .64); w = .25 * s; d = .20 * s; } else if (y >= 1.30) { w = .27; d = .18; } else if (y >= 1.20) { w = .32; d = .21; } else { w = .38; d = .25; }
      return [w + .02, d + .02];
    };
    const pathA = [], pathB = [];
    for (let i = 0; i <= 60; i++) { const u = i / 60, y = 2.02 - .88 * u, [w, d] = flueExt(y); pathA.push(rectPt(0, -.03, w, d, .9 + Math.PI * 5 * u, y)); }
    for (let i = 0; i <= 36; i++) { const u = i / 36; pathB.push(rectPt(.335, -.005, .12, .29, 2.2 + Math.PI * 4 * u, .96 - .79 * u)); }
    const WIRE = [], wireUp = up;
    for (const path of [pathA, pathB]) for (let i = 0; i < path.length - 1; i++) {
      const a = path[i], b = path[i + 1], len = a.distanceTo(b), mid = a.clone().add(b).multiplyScalar(.5), q = new THREE.Quaternion();
      q.setFromRotationMatrix(new THREE.Matrix4().lookAt(a, b, wireUp));
      WIRE.push({g: new THREE.BoxGeometry(.012, .012, len + .004), m: new THREE.Matrix4().compose(mid, q, new THREE.Vector3(1, 1, 1))});
    }
    const bulbGeo = new THREE.IcosahedronGeometry(.027, 0), haloGeo = new THREE.IcosahedronGeometry(.066, 1), BULB = [[], [], [], [], []], HALO = [[], [], [], [], []];
    let bulbN = 0;
    const bulbAt = p => { const g = bulbN++ % 5; BULB[g].push(part(bulbGeo, p.x, p.y - .02, p.z)); HALO[g].push(part(haloGeo, p.x, p.y - .02, p.z)); };
    for (let i = 0; i < 14; i++) bulbAt(pathA[i * 4 + 2]);
    for (let i = 0; i < 7; i++) bulbAt(pathB[i * 5 + 2]);

    // ---- the stockings: four knit stockings, each (material, merged geometry) pairs hung from a tilting pivot
    const stockingDefs = [   // [material, w, h, d, x, y, z, rz]: cuffed top, leg, heel, foot, toe, and each one's own trim
      [[stock.cream, .17, .07, .08, 0, -.035, 0], [stock.crimson, .13, .23, .062, 0, -.185, 0], [stock.cream, .136, .03, .066, 0, -.19, 0],
        [stock.cream, .05, .07, .066, -.04, -.33, 0], [stock.crimson, .22, .10, .062, .045, -.33, 0], [stock.cream, .07, .10, .066, .13, -.33, 0]],
      [[stock.gold, .17, .07, .08, 0, -.035, 0], [stock.green, .13, .23, .062, 0, -.185, 0], [stock.gold, .05, .05, .066, 0, -.185, 0, Math.PI / 4],
        [stock.gold, .05, .07, .066, -.04, -.33, 0], [stock.green, .22, .10, .062, .045, -.33, 0], [stock.gold, .07, .10, .066, .13, -.33, 0]],
      [[stock.white, .17, .07, .08, 0, -.035, 0], [stock.crimson, .13, .0575, .062, 0, -.0985, 0], [stock.white, .13, .0575, .062, 0, -.156, 0],
        [stock.crimson, .13, .0575, .062, 0, -.2135, 0], [stock.white, .13, .0575, .062, 0, -.271, 0],
        [stock.white, .05, .07, .066, -.04, -.33, 0], [stock.crimson, .22, .10, .062, .045, -.33, 0], [stock.white, .07, .10, .066, .13, -.33, 0]],
      [[stock.gold, .17, .07, .08, 0, -.035, 0], [stock.berry, .13, .23, .062, 0, -.185, 0], [stock.gold, .06, .06, .066, 0, -.19, 0, Math.PI / 4], [stock.gold, .06, .06, .067, 0, -.19, 0],
        [stock.gold, .05, .07, .066, -.04, -.33, 0], [stock.berry, .22, .10, .062, .045, -.33, 0], [stock.gold, .07, .10, .066, .13, -.33, 0]],
    ].map(spec => {
      const byMat = new Map();
      for (const [m, w, h, d, x, y, z, rz] of spec) { if (!byMat.has(m)) byMat.set(m, []); bx(byMat.get(m), w, h, d, x, y, z, 0, 0, rz || 0); }
      return [...byMat].map(([mat, parts]) => ({mat, geo: merge(parts)}));
    });
    const stockTilt = [.09, -.07, .06, -.10];

    // ---- shared geometry (one of each, every chimney reuses it)
    const geo = {
      brick: merge(BR, .6), firebrick: merge(FB, .6), stone: merge(ST, .64), pot: merge(potParts), soot: merge(sootParts),
      green: G.map(l => merge(l)), berry: merge(BERRY), gold: merge(GOLD), wire: merge(WIRE),
      bulb: BULB.map(l => merge(l)), halo: HALO.map(l => merge(l)),
      logs: merge([along(new THREE.CylinderGeometry(.034, .038, .38, 6), 0, .175, .10, 1, .12, .16), along(new THREE.CylinderGeometry(.034, .038, .36, 6), 0, .20, .14, .35, .18, 1),
        along(new THREE.CylinderGeometry(.03, .034, .34, 6), 0, .17, .05, -.4, .1, 1)]),
      coalBed: new THREE.BoxGeometry(.36, .05, .40), ember: new THREE.IcosahedronGeometry(.05, 0), spark: new THREE.IcosahedronGeometry(.017, 0),
      bounce: new THREE.PlaneGeometry(.4, .5), halo1: new THREE.PlaneGeometry(.7, .7), pool: new THREE.CircleGeometry(S.pool.radius, 20),
      column: new THREE.CylinderGeometry(S.column.top, S.column.bottom, S.column.height, 14, 1, true),
    };
    geo.pool.rotateX(-Math.PI / 2);
    const flameGeo = (r, h) => { const g = new THREE.ConeGeometry(r, h, 6, 1); g.translate(0, h / 2, 0); return g; };
    const tongues = [   // [geometry, material, x, z, phase]: outer red x2, orange mid, pale-yellow core
      [flameGeo(.085, .38), flameMat.outer, -.07, .10, 0], [flameGeo(.08, .34), flameMat.outer, .065, .13, 1.7],
      [flameGeo(.065, .31), flameMat.mid, 0, .15, 3.1], [flameGeo(.04, .21), flameMat.core, .01, .19, 4.6],
    ];

    const bulbBase = new THREE.Color(0xffc65a), BR_ = bulbBase.r, BG_ = bulbBase.g, BB_ = bulbBase.b;
    const list = (def.saveBags || []).map((bag, i) => {
      const group = new THREE.Group(); group.position.set(bag.x + .5, 0, bag.y + .5); group.name = 'save-chimney';
      group.userData.saveBagId = bag.id;   // death.js: the rebirth shakes whatever carries the checkpoint's id
      const placeholder = [], stockings = new THREE.Group();
      const add = (g, m, x, y, z, parent = group, solid = true) => {
        const mesh = new THREE.Mesh(g, m); mesh.position.set(x, y, z); mesh.castShadow = solid; mesh.userData.glow = true;
        parent.add(mesh); return mesh;
      };
      const still = (g, m, solid = true) => placeholder.push(add(g, m, 0, 0, 0, group, solid));
      // the masonry, the garland, the lights' wire: baked, shared, castShadow only on the big masses
      still(geo.brick, brick); still(geo.firebrick, firebrick); still(geo.stone, stone); still(geo.pot, pot); still(geo.soot, soot, false);
      geo.green.forEach((g, n) => still(g, greens[n], false)); still(geo.berry, berryMat, false); still(geo.gold, goldMat, false); still(geo.wire, wireMat, false);
      still(geo.logs, soot, false);
      // four stockings (Luke's sprites replace them: useSheet)
      const pivots = stockingX.map((x, n) => {
        const pivot = new THREE.Group(); pivot.position.set(x, 1.025, .385); pivot.rotation.z = stockTilt[n]; stockings.add(pivot);
        for (const {mat, geo: g} of stockingDefs[n]) add(g, mat, 0, 0, 0, pivot, false);
        return pivot;
      });
      stockings.name = 'stocking-placeholder'; group.add(stockings);
      // the fire: a coal bed with a few embers, a halo over it, a pool on the floor, a column off the flue
      const emberMat = basic(S.ember);
      placeholder.push(add(geo.coalBed, emberMat, 0, .12, .16, group, false));
      const embers = [[-.10, .15, .30], [.10, .15, .31], [0, .16, .24], [-.12, .15, .12], [.11, .15, .08]].map(([x, y, z]) => add(geo.ember, emberMat, x, y, z, group, false));
      placeholder.push(...embers);
      const flames = tongues.map(([g, m, x, z, ph]) => { const f = add(g, m, x, .15, z, group, false); placeholder.push(f); return {mesh: f, ph}; });
      const sparks = [];
      for (let n = 0; n < 7; n++) {
        const s = add(geo.spark, sparkMat, 0, 0, 0, group, false); placeholder.push(s);
        sparks.push({mesh: s, off: n / 7 + rnd() * .1, rate: .3 + rnd() * .22, x0: (rnd() - .5) * .22, dx: (rnd() - .5) * .16});
      }
      const bounce = add(geo.bounce, additive(blob), 0, .34, .032, group, false); bounce.renderOrder = 3; placeholder.push(bounce);
      const bulbMats = [], haloMats = [];
      for (let n = 0; n < 5; n++) {
        const bm = basic(0xffc65a), hm = additive(blob, {color: 0xffb84a, map: null, opacity: .25});
        bulbMats.push(bm); haloMats.push(hm);
        placeholder.push(add(geo.bulb[n], bm, 0, 0, 0, group, false));
        const h = add(geo.halo[n], hm, 0, 0, 0, group, false); h.renderOrder = 3; placeholder.push(h);
      }
      const halo = add(geo.halo1, additive(blob), 0, .3, .34, group, false);
      const pool = add(geo.pool, additive(blob), 0, .055, .5, group, false);
      const column = add(geo.column, additive(fade, {side: THREE.DoubleSide}), 0, TOP + S.column.height / 2, 0, group, false);
      for (const m of [halo, pool, column]) m.renderOrder = 3;
      scene.add(group);
      return {id: bag.id, bag, x: bag.x + .5, y: bag.y + .5, group, placeholder, stockings, embers, emberMat, halo, pool, column, flames, sparks, bounce, pivots, bulbMats, haloMats,
        phase: i * 1.7, k: 0, available: true, near: false, sheet: null};
    });

    // The ember light: one for the floor, at the hearth nearest Santa. Always on (a light switched off and on recompiles every shader).
    const light = new THREE.PointLight(S.ember, 0, S.light.distance, S.light.decay);
    light.position.set(0, -50, 0); scene.add(light);

    // The nearest chimney to (x, y), further than `beyond` tiles off (he may be standing at one).
    function nearest(x, y, beyond = 0) {
      let best = null, bd = Infinity;
      for (const c of list) { const d = Math.hypot(c.x - x, c.y - y); if (d >= beyond && d < bd) { bd = d; best = c; } }
      return best;
    }

    // ---- the sprite hook
    let sheet = null;   // {texture, frames, fps, replace, owned}
    function useSheet(image, o = {}) {
      for (const c of list) {
        if (c.sheet) { c.group.remove(c.sheet); c.sheet.geometry.dispose(); c.sheet.material.dispose(); c.sheet = null; }
        c.stockings.visible = true; for (const m of c.placeholder) m.visible = true;
        c.column.position.y = TOP + S.column.height / 2;
      }
      if (sheet && sheet.owned) sheet.texture.dispose();
      sheet = null;
      if (!image) return false;
      const owned = !image.isTexture, texture = owned ? new THREE.Texture(image) : image;
      if (owned) { texture.colorSpace = THREE.SRGBColorSpace; texture.magFilter = THREE.NearestFilter; texture.needsUpdate = true; }
      const frames = Math.max(1, o.frames || 1), replace = o.replace === 'all' ? 'all' : 'stocking';
      const src = texture.image || {width: 1, height: 1};
      const aspect = ((src.naturalWidth || src.width) / frames) / (src.naturalHeight || src.height || 1);
      const h = o.height || S.sheet[replace], w = h * aspect;
      texture.repeat.set(1 / frames, 1);
      sheet = {texture, frames, fps: o.fps || 6, replace, owned};
      for (const c of list) {
        const g = new THREE.PlaneGeometry(w, h); g.translate(0, h / 2, 0);   // anchored on its foot
        const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({map: texture, transparent: true, alphaTest: .05, fog: false, side: THREE.DoubleSide}));
        m.name = 'chimney-sheet'; m.userData.glow = true; m.frustumCulled = false;
        m.position.set(0, replace === 'all' ? 0 : MANTEL - h, replace === 'all' ? 0 : .37);   // a stocking hangs from the mantel's lip
        c.group.add(m); c.sheet = m;
        c.stockings.visible = false;
        if (replace === 'all') {
          for (const p of c.placeholder) p.visible = false;
          c.column.position.y = h + S.column.height / 2;
        }
      }
      return true;
    }
    // Loose art can be previewed on a local HTTP server before it's added to the atlas.
    let looseChecked = false;
    async function useLooseSprites() {
      looseChecked = true;
      for (const name of SPRITES.stocking) {   // Wave 3: only stockings auto-apply; a flat 'all' billboard never replaces the 3D brick chimney
        const replace = 'stocking';
        const img = new Image();
        img.src = (window.WE_ASSET_BASE || '') + 'assets/sprites_luke/items/' + name + '.png';
        try { await img.decode(); } catch { continue; }
        if (!sheet) useSheet(img, {replace});
        return;
      }
    }
    // Crop the packed item's actual rectangle so its proportions match the source art.
    function usePack(pack = window.SpritePack) {
      const items = pack?.sheet?.('items');
      if (items?.ready) for (const name of SPRITES.stocking) {   // Wave 3: only stockings auto-apply (see useLooseSprites)
        const replace = 'stocking', r = pack.item?.(name);
        if (!(r?.w > 0 && r.h > 0)) continue;
        const c = document.createElement('canvas'); c.width = r.w; c.height = r.h;
        c.getContext('2d').drawImage(items.image, r.x, r.y, r.w, r.h, 0, 0, r.w, r.h);
        useSheet(c, {replace});
        return name;
      }
      if (window.WE_LOOSE_ART && !sheet && !looseChecked && pack === window.SpritePack && /^https?:$/.test(location.protocol)) useLooseSprites();
      return null;
    }
    if (window.SpritePack && SpritePack.ready) SpritePack.ready.then(() => { if (!sheet) usePack(); });

    let time = 0;
    // Every frame, before the render. camera: for a swapped-in sheet, which faces it.
    // Playtest 7 (Jamie: "treat the chimney like a safe one... get into the warm bath... brings you back to like a
    // quarter health and saves your progress"). A save Santa makes himself at a chimney (sack.js `warmed`) warms him:
    // under a quarter of full health he is brought up to it (play.js healTo: Math.max(hp, ceil(maxHp * .25)), so
    // anything higher is left alone), the fire flares for HEARTH.flare s, and once the save screen is out of the way
    // a small "+HEARTH WARMTH" rises over him. At a quarter or more: nothing is said and nothing changes.
    // The first look after the page loads only notes where the count stands (a restore is not a save).
    const HEARTH = {share: .25, flare: 1.6, boost: .9};
    let warmSeen = null, warmToast = 0;
    function hearth(dt) {
      const sack = opts.sack, w = sack && sack.warmed, n = w ? w.n : 0;
      if (warmSeen === null) warmSeen = n;
      if (n !== warmSeen) {
        warmSeen = n;
        const P = window.PortPlay && window.PortPlay.current;
        const gain = P && P.healTo ? P.healTo(HEARTH.share) : 0;
        if (gain > 0) {
          warmToast = gain;
          const c = list.find(q => q.id === w.id);
          if (c) c.flare = HEARTH.flare;
        }
      }
      if (warmToast && !(sack && sack.active)) {   // the Mrs. Claus screen has gone: say it where he can see it
        const P = window.PortPlay && window.PortPlay.current;
        if (P && P.hearthWarmth) P.hearthWarmth(warmToast);
        warmToast = 0;
      }
      for (const c of list) if (c.flare > 0) c.flare = Math.max(0, c.flare - dt);
    }

    function update(dt, camera) {
      time += dt;
      hearth(dt);
      const d = Math.max(0, Math.min(1, opts.dark ? opts.dark() : 0));
      const cp = opts.sack && opts.sack.checkpoint, at = opts.sack && opts.sack.nearby();
      const flick = .9 + .1 * Math.sin(time * 17) * Math.sin(time * 7.3);
      const glowK = S.brick.lit + (S.brick.dark - S.brick.lit) * d;
      for (const m of lit) m.emissiveIntensity = glowK;
      for (const c of list) {
        c.available = !(cp && cp.bagId === c.id);
        c.near = !!at && at.id === c.id;
        const beat = .5 + .5 * Math.sin(time * (c.near ? S.pulse.near : S.pulse.rate) + c.phase);
        c.k = c.available ? S.pulse.low + (1 - S.pulse.low) * beat : S.pulse.saved;
        if (c.flare > 0) c.k += HEARTH.boost * (c.flare / HEARTH.flare);   // playtest 7: the fire leaps as it warms him
        const k = c.k * flick;
        c.column.material.opacity = (S.column.lit + (S.column.dark - S.column.lit) * d) * k;
        c.pool.material.opacity = (S.pool.lit + (S.pool.dark - S.pool.lit) * d) * k;
        c.halo.material.opacity = .5 * k;
        c.halo.scale.setScalar(.8 + .35 * k);
        c.bounce.material.opacity = .4 * k;
        c.pool.scale.setScalar(.85 + .2 * c.k);
        c.emberMat.color.set(S.ember).multiplyScalar(.6 + .5 * k);
        for (let n = 0; n < c.embers.length; n++) c.embers[n].scale.setScalar(.8 + .4 * k + .1 * Math.sin(time * 11 + n * 2));
        // the roaring fire: layered tongues that dance with time and swell with the pulse
        for (const f of c.flames) {
          const ph = f.ph, m = f.mesh, grow = .82 + .3 * k;
          m.scale.set((1 + .08 * Math.sin(time * 11 + ph)) * (.9 + .15 * k), (1 + .16 * Math.sin(time * 9 + ph) + .1 * Math.sin(time * 15.7 + ph * 2.3)) * grow, (1 + .08 * Math.sin(time * 10 + ph * 1.4)) * (.9 + .15 * k));
          m.rotation.z = .08 * Math.sin(time * 5.1 + ph); m.rotation.x = .06 * Math.sin(time * 4.3 + ph * 1.3);
        }
        // sparks drifting up out of the firebox, shrinking to nothing at the top of their climb
        for (const s of c.sparks) {
          const t = (time * s.rate + s.off) % 1;
          s.mesh.position.set(s.x0 + s.dx * t + Math.sin(time * 2.2 + s.off * 9) * .04, .30 + .62 * t, .12 + .30 * t);
          s.mesh.scale.setScalar(Math.max(.001, Math.sin(Math.PI * t) * (.7 + .5 * k)));
        }
        // the fairy lights twinkle and brighten with the pulse
        for (let n = 0; n < 5; n++) {
          const tw = (.55 + .55 * c.k) * (.8 + .2 * Math.sin(time * (2.1 + n * .7) + n * 1.9 + c.phase)), b = Math.min(1.25, tw);
          c.bulbMats[n].color.setRGB(BR_ * b, BG_ * b, BB_ * b);
          c.haloMats[n].opacity = .15 * b;
        }
        for (let n = 0; n < c.pivots.length; n++) c.pivots[n].rotation.z = stockTilt[n] + .03 * Math.sin(time * 1.4 + c.phase + n * 1.3);
        if (c.sheet && camera) c.sheet.quaternion.copy(camera.quaternion);
      }
      if (sheet && sheet.frames > 1) sheet.texture.offset.x = Math.floor(time * sheet.fps) % sheet.frames / sheet.frames;
      const n = nearest(player.x, player.y);
      if (n) {
        light.position.set(n.x, S.light.height, n.y + S.light.out);
        light.intensity = S.light.intensity * n.k * flick;
      } else light.intensity = 0;
    }

    // sack.js's Mrs. Claus screen says SAVE BAG and isn't this task's file: its title is renamed on the way to the canvas.
    // And its saved card's ANY KEY CLOSES is said in two words: A CLOSES on a pad (the one prompt there sack.js has no pad
    // wording for; its SPACE and ESC lines already swap to A and B themselves), ESC CLOSES on the keys (any key still
    // does). Only that prompt is rewritten, never Mrs. Claus's own words.
    function titled(ctx, draw) {
      const fill = ctx.fillText, closes = padOn() ? 'A CLOSES' : 'ESC CLOSES';
      ctx.fillText = function (text, ...rest) {
        if (typeof text === 'string') text = text.replace('SAVE BAG', NAME).replace('ANY KEY CLOSES', closes);
        return fill.call(this, text, ...rest);
      };
      try { draw(); } finally { delete ctx.fillText; }
    }

    return {update, nearest, useSheet, usePack, titled, list, light, settings: S, NAME,
      get sheet() { return sheet; },
      // the HUD's line at a chimney, two words (it was 'SAVE CHIMNEY · SPACE: SAVE / LOADOUT'): the key, and what it does
      get prompt() { return (padOn() ? 'A' : 'SPACE') + ' · SAVE'; }};
  }
  return {create, extend, routeRank, ROUTE, EXTRA, SETTINGS, SPRITES, NAME};
}());
