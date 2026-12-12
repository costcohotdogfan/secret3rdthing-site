// The yacht, dressed (task 165, absorbs 163). Render only: nothing here changes collision, sight,
// stealth or the level grid, apart from the winch's own prop collider (it's a thing on the pier).
//  - Outside: a dark hull with a gold boot stripe on the waterline, a pointed bow out past the
//    sun deck (north), a rounded stern with a swim platform and the name on the transom (south,
//    the face the camera sees from the pier), white superstructure with portholes and a tinted
//    window band, low bulwarks and rails round the sun deck so the water shows past them, a radar
//    arch with a dome, a mast and nav lights.
//  - Inside the hull: teak soles, white bulkheads over teak wainscot with a brass chair rail,
//    portholes on the outer walls, a rope rail and a runner down the main corridor, brass sconces,
//    a compass-rose rug and a ship's wheel in the salon. The engine room keeps the industrial walls
//    and gets a diamond-plate floor.
//  - The gangplank: a winch on the pier (Hold Space, levels.js obj_gangplank), and the plank that
//    runs out across the gap to door L when gangplank_out is set (~1.5 s, sound.js `gangplank`).
// Scenery that can stand between the camera and Santa goes through visuals.addOccluders, so the
// cutaway (and dither) window cuts it like any wall. Tune live: PortYacht.SETTINGS.
//
// Task 176, the look of Jamie's cutscene frames (refs/boss_cutscenes_2026-11-11). Still render only:
//  - A dark hull under a white superstructure: the cabins' outer walls are navy to above the portholes,
//    and three more decks stand on them, each stepped back, with a tinted window band, brows, rails,
//    loungers, liferafts, a tender in davits, satcom domes, a radar mast and funnels. Those upper decks
//    lift off (a dither) while Santa sneaks below them, so the cabin maze still reads from above.
//  - The bow flares and its bulwark rises to the stem; anchors in hawse pockets; fenders down the
//    pier side; a rib tender alongside each side; stern lights under the swim platform.
//  - Wet teak: one planked sun deck that carries the overcast sky (a small cube map, heli.js), puddled.
//  - The helipad on the sun deck where levels.js has it: painted, lit round the rim, with the
//    Yachtmaster's helicopter (heli.js) parked on it until the second deck fight is won; then it
//    lifts off, before Santa can reach it, and comes back as boss.js's strafe.
//  - The yacht's crates dressed: hard cases stacked two high, some with red-cross med packs, some
//    with grenades (same tiles, same colliders; what they do is another task).
//  - Overcast dusk near and on the yacht (visuals.dusk), a painted sky with fjord cliffs behind the
//    first-person view, grey sea, and the rain (fx/rain.js) comes on again for the sun deck.
window.PortYacht = (function () {
  'use strict';
  const SETTINGS = {
    name: 'HIS SERENE IMPUNITY', port: 'LITTLE ST. NICK',   // invented; nobody real
    plankTime: 1.5,          // s: the gangplank running out
    bow: 10,                 // tiles the bow reaches north of the sun deck's rail
    bulwark: .62,            // tiles: the sun deck's low wall, so the water shows past the rails
    rail: 1.12,              // tiles: top rail
    lamp: 0, lampRange: 6.5, lampColor: 0xffb46a,   // real lights below decks: off (shader cost, see below)
    selfLit: .38,            // how bright the walls' own glow maps are (cabin lighting; the moon lights the far side)
    hullColor: 0x13243a, stripeColor: 0xd2a84e, whiteColor: 0xeeece4,
    // ---- task 176
    hullTop: 1.24,           // tiles: the dark hull reaches this high up the cabins' outer walls (white above)
    flare: .62, sheer: 1.0,  // tiles: how far the bow leans out, and how high its bulwark climbs, at the stem
    decks: true,             // the upper decks (off: the task 165 yacht with the arch on the cabin roof)
    deckA: [2.4, 2.56], deckB: [4.5, 4.63], deckC: [6.3, 6.42],   // each upper deck: its house's top, then its slab's top
    roofFade: .35,           // s: the upper decks dissolving as Santa goes below (and back)
    roofSoft: .9,            // playtest 7: tiles inside the cabin edge over which the dissolve ramps in (not a hard switch at the line)
    boardOpen: 2.6,          // playtest 7: tiles out along the plank where the yacht door swings open ahead of him
    glass: 0x0c1a26, glassShine: .28, whiteShine: .07,
    wet: .34,                // how much sky the wet teak carries in its puddles (0 = dry)
    teak: ['#76533d', '#7e5940', '#6d4c38', '#846148', '#684834', '#7a5741'], caulk: '#1d1612',
    helipad: {r: 3.5, lights: 16, color: '#3b4347'},
    heli: {parked: true, yaw: 3.02, idle: .55, climb: 7, until: 'deck_2'},   // parked until this flag; idle: rotor spin while the fight before it is on
    crates: true, tenders: true, fenders: true, deckLights: true,
    dusk: {from: 99, to: 117, sneak: .85, rate: .9},   // x where the night starts to lift, where it's dusk; how much of it while sneaking; blend per s
    dome: true, rain: true,  // the painted sky behind first person; fx/rain.js restarted on the sun deck
    seaColor: 0x2c3c44,
    precompile: true,        // compile every shader once at load, so the first look at the yacht doesn't hitch
  };

  function create(THREE, scene, opts) {
    const {def, level, world, visuals, flags, sfx, player, island, renderer} = opts;
    const getMode = opts.getMode || (() => 'sneak');
    const door = (def.locks || []).find(l => l.needs === 'gangplank_out');
    const stub = {root: null, update() {}, onFlag() {}, plank: 0, settings: SETTINGS};
    if (!door) return stub;
    const Heli = window.PortHeli;   // the sky, the merge helper and the helicopter (heli.js, loaded before this file)
    if (!Heli) { console.warn('yacht.js: heli.js is not loaded; the yacht stays as the plain level blocks'); return stub; }

    // ------------------------------------------------------------- where the yacht is
    let x0 = Infinity, x1 = -1, y0 = Infinity, y1 = -1;
    for (let y = 0; y < level.height; y++) for (let x = door.x; x < level.width; x++)
      if (level.tileAt(x, y).name === 'wood') { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    if (x1 < 0) return stub;
    const hullZone = (def.ambient || []).find(z => z.zone[0] === x0 && !z.sounds.includes('rain'));
    const cabinTop = hullZone ? hullZone.zone[1] : Math.floor((y0 + y1) / 2);   // the row where the cabins start (33)
    const eng = (def.quiet && def.quiet[0] && def.quiet[0].zone) || [Infinity, Infinity, -Infinity, -Infinity];
    const inside = (x, y) => x >= x0 && x <= x1 && y >= y0 && y <= y1;
    const inEngine = (x, y) => x >= eng[0] && x <= eng[2] && y >= eng[1] && y <= eng[3];
    const sunDeck = y => y < cabinTop;
    const perimeter = (x, y) => x === x0 || x === x1 || y === y0 || y === y1;
    const tile = (x, y) => level.tileAt(x, y);
    const wall = (x, y) => tile(x, y).name === 'wood';
    const solid = (x, y) => tile(x, y).solid && tile(x, y).name !== 'water';
    const mid = (x0 + x1 + 1) / 2;

    const root = new THREE.Group(); root.name = 'yacht'; scene.add(root);
    const deco = new THREE.Group(); root.add(deco);   // cut by Santa's window
    const flat = new THREE.Group(); root.add(flat);   // floors and decals: never cut
    const upper = new THREE.Group(); upper.name = 'yacht-upper'; root.add(upper);   // task 176: the decks above the cabins; cut by the window, lifted off while he's below
    const SKY = Heli.sky(THREE), ENV = SKY.env;
    const at = Heli.placer(THREE), merge = parts => Heli.merge(THREE, parts);

    // ------------------------------------------------------------- generated textures
    let seed = 165; const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    function canvasTex(w, h, draw, repeat) {
      const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
      draw(cv.getContext('2d'), w, h);
      const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
      if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
      return t;
    }
    const WALL_H = 2.4, Y = (h, H) => H * (1 - h / WALL_H);   // tiles above the floor -> canvas row
    function grain(c, x, y, w, h, n, light, dark) {
      for (let i = 0; i < n; i++) { c.fillStyle = rand() > .5 ? light : dark; c.fillRect(x + rand() * w, y + rand() * h, 3 + rand() * 18, 1); }
    }
    function porthole(c, cx, cy, r, glass, ring = '#caa24c') {
      const g = c.createRadialGradient(cx - r * .3, cy - r * .3, r * .1, cx, cy, r);
      g.addColorStop(0, glass[0]); g.addColorStop(1, glass[1]);
      c.fillStyle = g; c.beginPath(); c.arc(cx, cy, r, 0, Math.PI * 2); c.fill();
      c.strokeStyle = ring; c.lineWidth = r * .32; c.beginPath(); c.arc(cx, cy, r * 1.08, 0, Math.PI * 2); c.stroke();
      c.fillStyle = '#7d6427'; for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; c.fillRect(cx + Math.cos(a) * r * 1.08 - 1, cy + Math.sin(a) * r * 1.08 - 1, 2, 2); }
    }
    const navy = '#13243a', gold = '#d2a84e', white = '#eeece4';
    // the outer face of the cabins: hull band, boot line, white, a porthole and the tinted window band
    // A glow map is the face itself, dimmed (the camera always sees the moon's shadow side, so without it
    // the finishes go black), with the lit glass bright on top. SETTINGS.selfLit sets how dim.
    function dimmed(c, w, h, draw) { draw(c, w, h, false); c.fillStyle = `rgba(0,0,0,${1 - SETTINGS.selfLit})`; c.fillRect(0, 0, w, h); }
    // Task 176: the hull is dark to above the portholes (SETTINGS.hullTop), then a gold line, then white
    // with the tinted window band; rain has run grime down the white and a weep under each porthole.
    function hullFace(c, w, h, glow) {
      if (glow) dimmed(c, w, h, hullFace);
      const HT = SETTINGS.hullTop;
      c.fillStyle = white; if (!glow) c.fillRect(0, 0, w, h);
      if (!glow) {
        for (let i = 0; i < 26; i++) { const x = rand() * w, l = 6 + rand() * 40; c.fillStyle = `rgba(70,84,96,${.03 + rand() * .07})`; c.fillRect(x, Y(1.5, h), 1 + rand() * 2, l); c.fillRect(x, 0, 1 + rand() * 2, l * .5); }
        c.fillStyle = navy; c.fillRect(0, Y(HT, h), w, h - Y(HT, h));
        const g = c.createLinearGradient(0, Y(HT, h), 0, h); g.addColorStop(0, 'rgba(120,150,190,.10)'); g.addColorStop(.5, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.28)');
        c.fillStyle = g; c.fillRect(0, Y(HT, h), w, h - Y(HT, h));
        c.fillStyle = gold; c.fillRect(0, Y(HT + .055, h), w, Y(HT, h) - Y(HT + .055, h));
        c.fillStyle = 'rgba(0,0,0,.10)'; c.fillRect(0, 0, 2, h);   // plate seam
        c.fillStyle = '#b9c0c6'; c.fillRect(0, Y(1.93, h), w, 3); c.fillRect(0, Y(1.47, h), w, 3);
        c.fillStyle = 'rgba(190,200,210,.16)'; c.fillRect(0, Y(.3, h), w, 3);   // the rubbing strake
        for (let i = 0; i < 5; i++) { c.fillStyle = `rgba(150,110,70,${.10 + rand() * .1})`; c.fillRect(w / 2 - 6 + rand() * 12, Y(.6, h), 1.5, 14 + rand() * 26); }
      }
      const wy0 = Y(1.9, h), wy1 = Y(1.5, h);
      if (glow) { c.fillStyle = '#20160a'; c.fillRect(0, wy0, w, wy1 - wy0); }
      else { const g = c.createLinearGradient(0, wy0, 0, wy1); g.addColorStop(0, '#2a4256'); g.addColorStop(.5, '#0b1721'); g.addColorStop(1, '#172836'); c.fillStyle = g; c.fillRect(0, wy0, w, wy1 - wy0);
        c.fillStyle = 'rgba(255,255,255,.12)'; c.beginPath(); c.moveTo(w * .15, wy0); c.lineTo(w * .35, wy0); c.lineTo(w * .1, wy1); c.lineTo(-w * .1, wy1); c.fill();
        c.fillStyle = '#b9c0c6'; c.fillRect(0, wy0, 2, wy1 - wy0); }
      porthole(c, w / 2, Y(.76, h), w * .15, glow ? ['#ffd890', '#a0601a'] : ['#ffe2a0', '#c27a22'], glow ? '#000' : '#aeb6bd');
    }
    const hullTex = canvasTex(128, 256, (c, w, h) => hullFace(c, w, h, false));
    const hullGlow = canvasTex(128, 256, (c, w, h) => hullFace(c, w, h, true));
    // the superstructure's front, on the sun deck: white, a teak skirting, a big tinted window
    function frontFace(c, w, h, glow) {
      if (glow) dimmed(c, w, h, frontFace);
      c.fillStyle = white; if (!glow) c.fillRect(0, 0, w, h);
      if (!glow) { c.fillStyle = '#8a5a32'; c.fillRect(0, Y(.16, h), w, h - Y(.16, h)); c.fillStyle = '#c9ccd0'; c.fillRect(0, Y(2.0, h), w, 4); c.fillRect(0, Y(.84, h), w, 4); }
      const a = Y(1.98, h), b = Y(.86, h);
      if (glow) { c.fillStyle = '#251808'; c.fillRect(6, a, w - 12, b - a); return; }
      const g = c.createLinearGradient(0, a, w, b); g.addColorStop(0, '#2a4256'); g.addColorStop(.6, '#0c1822'); g.addColorStop(1, '#1d3242'); c.fillStyle = g; c.fillRect(6, a, w - 12, b - a);
      c.fillStyle = '#c9ccd0'; c.fillRect(w / 2 - 2, a, 4, b - a);
    }
    const frontTex = canvasTex(128, 256, (c, w, h) => frontFace(c, w, h, false));
    const frontGlow = canvasTex(128, 256, (c, w, h) => frontFace(c, w, h, true));
    // below decks: white bulkhead over teak wainscot, brass chair rail, dark skirting, crown moulding
    function bulkheadFace(c, w, h, port, glow) {
      if (glow) dimmed(c, w, h, (cc, ww, hh) => bulkheadFace(cc, ww, hh, port, false));
      c.fillStyle = '#ebe5d6'; if (!glow) c.fillRect(0, 0, w, h);
      if (!glow) {
        c.fillStyle = 'rgba(120,100,70,.10)'; c.fillRect(0, 0, 2, Y(.95, h)); c.fillRect(w / 2, Y(2.3, h), 1, Y(.95, h) - Y(2.3, h));
        const top = Y(.92, h), bot = Y(.08, h);
        for (let x = 0; x < w; x += 16) { c.fillStyle = (x / 16) % 2 ? '#7b4a26' : '#87542c'; c.fillRect(x, top, 16, bot - top); c.fillStyle = '#4a2a14'; c.fillRect(x, top, 2, bot - top); }
        grain(c, 0, top, w, bot - top, 120, 'rgba(255,220,170,.10)', 'rgba(40,20,5,.14)');
        c.fillStyle = '#d6aa52'; c.fillRect(0, Y(.97, h), w, Y(.9, h) - Y(.97, h)); c.fillStyle = '#f3d68a'; c.fillRect(0, Y(.97, h), w, 2);
        c.fillStyle = '#3a2414'; c.fillRect(0, bot, w, h - bot);
        c.fillStyle = '#d9cfb6'; c.fillRect(0, 0, w, Y(2.32, h)); c.fillStyle = '#b8ab8c'; c.fillRect(0, Y(2.32, h), w, 2);
      }
      if (port) porthole(c, w / 2, Y(1.42, h), w * .19, glow ? ['#1a3048', '#06101a'] : ['#2f5577', '#0b1a2a'], glow ? '#000' : undefined);
      if (port && !glow) { c.fillStyle = 'rgba(220,235,255,.55)'; c.beginPath(); c.arc(w / 2 - w * .06, Y(1.42, h) - w * .06, w * .035, 0, Math.PI * 2); c.fill(); }
    }
    const bulkTex = canvasTex(128, 256, (c, w, h) => bulkheadFace(c, w, h, false, false));
    const portTex = canvasTex(128, 256, (c, w, h) => bulkheadFace(c, w, h, true, false));
    const portGlow = canvasTex(128, 256, (c, w, h) => bulkheadFace(c, w, h, true, true));
    const bulkGlow = canvasTex(128, 256, (c, w, h) => bulkheadFace(c, w, h, false, true));
    // the sun deck's bulwark: hull band and boot line outside, white inside with a teak scupper strip
    const BH = SETTINGS.bulwark;
    const bulwarkOutTex = canvasTex(128, 64, (c, w, h) => {
      const y = v => h * (1 - v / BH);
      c.fillStyle = navy; c.fillRect(0, 0, w, h);   // task 176: dark to the rail
      const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(120,150,190,.12)'); g.addColorStop(1, 'rgba(0,0,0,.25)'); c.fillStyle = g; c.fillRect(0, 0, w, h);
      c.fillStyle = gold; c.fillRect(0, y(BH - .05), w, y(BH - .1) - y(BH - .05));
      c.fillStyle = 'rgba(190,200,210,.16)'; c.fillRect(0, y(.3), w, 3);
      c.fillStyle = 'rgba(0,0,0,.10)'; c.fillRect(0, 0, 2, h);
    });
    const bulwarkInTex = canvasTex(128, 64, (c, w, h) => {
      c.fillStyle = '#e8e4d8'; c.fillRect(0, 0, w, h); c.fillStyle = '#8a5a32'; c.fillRect(0, h * .82, w, h * .18);
      c.fillStyle = 'rgba(0,0,0,.08)'; c.fillRect(0, 0, 1, h);
    });
    // teak planking, four planks a tile, black caulk, staggered butt joints
    function teak(c, w, h, cols, caulk) {
      const n = 4, ph = h / n;
      for (let i = 0; i < n; i++) {
        c.fillStyle = cols[i % cols.length]; c.fillRect(0, i * ph, w, ph);
        grain(c, 0, i * ph + 2, w, ph - 4, 60, 'rgba(255,230,190,.10)', 'rgba(40,20,5,.16)');
        c.fillStyle = caulk; c.fillRect(0, i * ph, w, 2.5);
        const bx = ((i * 37) % 4) * w / 4 + w / 8; c.fillRect(bx, i * ph, 2, ph);
      }
    }
    const cabinTeakTex = canvasTex(128, 128, (c, w, h) => teak(c, w, h, ['#7a4626', '#86502c', '#713f22', '#8a5430'], '#1c120b'));
    const plateTex = canvasTex(128, 128, (c, w, h) => {
      c.fillStyle = '#5a6066'; c.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 16) for (let x = (y / 16) % 2 ? 8 : 0; x < w; x += 16) {
        c.fillStyle = '#8b939b'; c.save(); c.translate(x + 4, y + 4); c.rotate(Math.PI / 4); c.fillRect(-5, -1.5, 10, 3); c.restore();
      }
      c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(0, 0, w, 2); c.fillRect(0, 0, 2, h);
      c.fillStyle = '#e1b43a'; for (let x = 0; x < w; x += 24) { c.save(); c.translate(x, h - 6); c.rotate(-.6); c.fillRect(0, 0, 10, 4); c.restore(); }
    });
    // Task 176. Wet teak: planks run fore and aft, two tiles to a texture, dark where the rain sits in them.
    const plankTex = canvasTex(512, 512, (c, w, h) => {
      const n = 8, pw = w / n, cols = SETTINGS.teak;
      for (let i = 0; i < n; i++) {
        let y = -rand() * h * .6;
        while (y < h) {   // each run of plank its own shade, butted end to end
          const len = h * (.45 + rand() * .5);
          c.fillStyle = cols[Math.floor(rand() * cols.length)]; c.fillRect(i * pw, y, pw, len);
          c.fillStyle = `rgba(20,12,8,${.05 + rand() * .12})`; c.fillRect(i * pw, y, pw, len);
          c.fillStyle = SETTINGS.caulk; c.fillRect(i * pw, y + len - 2, pw, 2.5);
          y += len;
        }
        for (let k = 0; k < 90; k++) { c.fillStyle = rand() > .5 ? 'rgba(255,225,190,.07)' : 'rgba(25,12,5,.13)'; c.fillRect(i * pw + 3 + rand() * (pw - 6), rand() * h, 1, 6 + rand() * 40); }
        c.fillStyle = SETTINGS.caulk; c.fillRect(i * pw - 1.5, 0, 3, h);
      }
      c.fillRect(w - 1.5, 0, 1.5, h);
    }, true);
    // where the water lies on the deck: bright = a puddle that carries the sky (the teak's specular map)
    const blotch = (c, w, h, cells, lo, hi) => {
      const img = c.createImageData(w, h), g = [];
      for (let i = 0; i < cells * cells; i++) g.push(rand());
      const at2 = (x, y) => g[((y % cells) + cells) % cells * cells + ((x % cells) + cells) % cells];
      const val = (x, y) => { const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
        return at2(xi, yi) * (1 - sx) * (1 - sy) + at2(xi + 1, yi) * sx * (1 - sy) + at2(xi, yi + 1) * (1 - sx) * sy + at2(xi + 1, yi + 1) * sx * sy; };
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const u = x / w * cells, v = y / h * cells;
        let n = val(u, v) * .6 + val(u * 2 + 5.3, v * 2 + 1.7) * .28 + val(u * 4 + 2.1, v * 4 + 7.9) * .12;
        n = Math.max(0, Math.min(1, (n - lo) / (hi - lo))); n = n * n * (3 - 2 * n);
        const k = (y * w + x) * 4, q = Math.round(40 + 215 * n); img.data[k] = img.data[k + 1] = img.data[k + 2] = q; img.data[k + 3] = 255;
      }
      c.putImageData(img, 0, 0);
    };
    const wetTex = canvasTex(256, 256, (c, w, h) => blotch(c, w, h, 8, .38, .66), true); wetTex.colorSpace = THREE.NoColorSpace;
    // brushed white with grime: panel seams, rain streaks from the top edge, a little rust
    const whiteTex = canvasTex(256, 256, (c, w, h) => {
      c.fillStyle = '#dfe3e6'; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 900; i++) { c.fillStyle = rand() > .5 ? 'rgba(255,255,255,.06)' : 'rgba(90,104,116,.05)'; c.fillRect(rand() * w, rand() * h, 8 + rand() * 30, 1); }   // the brushing
      for (let i = 0; i < 46; i++) { const x = rand() * w, l = 20 + rand() * 120; const g = c.createLinearGradient(0, 0, 0, l); g.addColorStop(0, `rgba(84,98,110,${.10 + rand() * .12})`); g.addColorStop(1, 'rgba(84,98,110,0)'); c.fillStyle = g; c.fillRect(x, 0, 1.5 + rand() * 3, l); }
      for (let i = 0; i < 6; i++) { const x = rand() * w, l = 16 + rand() * 50; const g = c.createLinearGradient(0, 0, 0, l); g.addColorStop(0, 'rgba(150,96,52,.22)'); g.addColorStop(1, 'rgba(150,96,52,0)'); c.fillStyle = g; c.fillRect(x, 0, 2, l); }
      c.fillStyle = 'rgba(60,72,84,.16)'; c.fillRect(0, 0, 2, h); c.fillRect(w / 2, 0, 1, h); c.fillRect(0, h - 2, w, 2);
    }, true);
    // an upper deck's wall, four tiles to a texture: white below and above a band of tinted glass, a pane or two lit
    function houseFace(c, w, h, kind, o) {
      const y0 = h * (1 - o.head), y1 = h * (1 - o.sill), n = 8, pw = w / n;
      if (kind === 'map') {
        c.drawImage(whiteTex.image, 0, 0, w / 2, h); c.drawImage(whiteTex.image, w / 2, 0, w / 2, h);
        c.fillStyle = '#aeb6bd'; c.fillRect(0, y0 - 5, w, 5); c.fillRect(0, y1, w, 4);
        c.fillStyle = 'rgba(40,52,64,.22)'; c.fillRect(0, y1 + 4, w, 3);
      } else { c.fillStyle = '#000'; c.fillRect(0, 0, w, h); }
      for (let i = 0; i < n; i++) {
        const x = i * pw + 5, ww = pw - 10, lit = o.lit.includes(i);
        if (kind === 'spec') { c.fillStyle = '#fff'; c.fillRect(x, y0, ww, y1 - y0); continue; }
        if (kind === 'glow') { if (lit) { const g = c.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, '#6e4a1c'); g.addColorStop(1, '#c08a3a'); c.fillStyle = g; c.fillRect(x, y0, ww, y1 - y0); } continue; }
        const g = c.createLinearGradient(x, y0, x + ww, y1); g.addColorStop(0, '#24394b'); g.addColorStop(.55, '#0a151e'); g.addColorStop(1, '#16283a');
        c.fillStyle = g; c.fillRect(x, y0, ww, y1 - y0);
        if (lit) { c.fillStyle = 'rgba(214,160,84,.55)'; c.fillRect(x, y0, ww, y1 - y0); c.fillStyle = 'rgba(40,24,8,.5)'; c.fillRect(x + ww * .2, y0 + (y1 - y0) * .55, ww * .5, (y1 - y0) * .45); }
        c.fillStyle = 'rgba(255,255,255,.10)'; c.beginPath(); c.moveTo(x + ww * .2, y0); c.lineTo(x + ww * .5, y0); c.lineTo(x + ww * .25, y1); c.lineTo(x - ww * .05, y1); c.fill();
      }
      if (kind === 'map') for (let i = 0; i < 30; i++) { const x = rand() * w, l = 8 + rand() * 30; c.fillStyle = `rgba(70,84,96,${.06 + rand() * .1})`; c.fillRect(x, y1 + 6, 1 + rand() * 2, l); }
    }
    const houseSet = o => ['map', 'glow', 'spec'].map(kind => { const t = canvasTex(1024, 256, (c, w, h) => houseFace(c, w, h, kind, o), true); t.repeat.set(.25, 1); if (kind === 'spec') t.colorSpace = THREE.NoColorSpace; return t; });
    const runnerTex = canvasTex(64, 128, (c, w, h) => {
      c.fillStyle = '#1b2d52'; c.fillRect(0, 0, w, h);
      c.fillStyle = '#d0a64e'; c.fillRect(4, 0, 3, h); c.fillRect(w - 7, 0, 3, h);
      c.fillStyle = '#8a1f2c'; c.fillRect(9, 0, 2, h); c.fillRect(w - 11, 0, 2, h);
      c.fillStyle = 'rgba(208,166,78,.55)'; for (let y = 8; y < h; y += 32) { c.beginPath(); c.moveTo(w / 2, y); c.lineTo(w / 2 + 8, y + 8); c.lineTo(w / 2, y + 16); c.lineTo(w / 2 - 8, y + 8); c.fill(); }
    }, true);
    const ropeTex = canvasTex(32, 64, (c, w, h) => {
      c.fillStyle = '#c4a575'; c.fillRect(0, 0, w, h);
      c.strokeStyle = '#8a6c43'; c.lineWidth = 3;
      for (let y = -w; y < h + w; y += 8) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y + w * .7); c.stroke(); }
    }, true);
    const compassTex = canvasTex(256, 256, (c, w) => {
      const r = w / 2; c.translate(r, r);
      c.fillStyle = '#16294a'; c.beginPath(); c.arc(0, 0, r - 2, 0, Math.PI * 2); c.fill();
      c.strokeStyle = '#d0a64e'; c.lineWidth = 6; c.beginPath(); c.arc(0, 0, r - 10, 0, Math.PI * 2); c.stroke();
      c.lineWidth = 2; c.beginPath(); c.arc(0, 0, r - 24, 0, Math.PI * 2); c.stroke();
      for (let k = 0; k < 32; k++) { const a = k * Math.PI / 16; c.beginPath(); c.moveTo(Math.cos(a) * (r - 24), Math.sin(a) * (r - 24)); c.lineTo(Math.cos(a) * (r - (k % 4 ? 32 : 40)), Math.sin(a) * (r - (k % 4 ? 32 : 40))); c.stroke(); }
      for (let k = 0; k < 8; k++) {
        const a = k * Math.PI / 4 - Math.PI / 2, L = k % 2 ? r * .45 : r * .78, s = k % 2 ? 9 : 16;
        for (const side of [-1, 1]) {
          c.fillStyle = side < 0 ? '#f0e2bd' : '#c8963c';
          c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(a) * L, Math.sin(a) * L); c.lineTo(Math.cos(a + side * Math.PI / 2) * s, Math.sin(a + side * Math.PI / 2) * s); c.fill();
        }
      }
      c.fillStyle = '#f0e2bd'; c.font = 'bold 26px serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('N', 0, -r * .86 + 4);
    });

    // ------------------------------------------------------------- materials
    // Flat Lambert, the world's own family, so these share its compiled programs. Standard (physical)
    // materials added ~10 programs, and every light change recompiles them all at once (a hitch).
    // Task 176: `shine` lays heli.js's overcast sky on a surface (a cube map: one more program per
    // family, no lighting cost). Wet teak, tinted glass, paint.
    const std = ({roughness, metalness, shine, ...o}) => {
      void roughness; void metalness;
      const m = new THREE.MeshLambertMaterial({flatShading: true, ...o});
      if (shine && ENV) { m.envMap = ENV; m.reflectivity = shine; m.combine = THREE.MixOperation; }
      return m;
    };
    const M = {
      hull: std({map: hullTex, emissive: 0xffffff, emissiveMap: hullGlow, emissiveIntensity: 1}),
      front: std({map: frontTex, emissive: 0xffffff, emissiveMap: frontGlow, emissiveIntensity: 1}),
      bulkhead: std({map: bulkTex, emissive: 0xfff0dc, emissiveMap: bulkGlow, emissiveIntensity: 1}),
      port: std({map: portTex, emissive: 0xfff0dc, emissiveMap: portGlow, emissiveIntensity: 1}),
      engine: world.materials.wood,   // the engine room stays industrial: the floor's own wall finish
      cap: std({color: 0xcfc6b2}),                  // white tops on the hull's outer walls
      trim: std({color: 0x6e4126, emissive: 0x2a1408, emissiveIntensity: .6}),   // varnished tops on the walls below decks
      bulwarkOut: std({map: bulwarkOutTex, roughness: .55}),
      bulwarkIn: std({map: bulwarkInTex, roughness: .6}),
      teakCap: std({color: 0x6b4630, roughness: .6}),   // task 176: wet varnish (was 0x9a6c43)
      rail: std({color: 0xe4e9ee, roughness: .3, metalness: .25, emissive: 0x2a3540, emissiveIntensity: .5}),
      brass: std({color: 0xd6a94e, roughness: .35, metalness: .4, emissive: 0x5a3a0c, emissiveIntensity: .45}),
      navy: std({color: SETTINGS.hullColor, roughness: .45}),
      white: std({color: SETTINGS.whiteColor, roughness: .5}),
      stripe: std({color: SETTINGS.stripeColor, roughness: .4, emissive: 0x5a3a0c, emissiveIntensity: .4}),
      steel: std({color: 0x3a4048, roughness: .5, metalness: .3}),
      rope: std({map: ropeTex, roughness: .95}),
      mahogany: std({color: 0x6a2c18, roughness: .45, emissive: 0x1a0904, emissiveIntensity: .5}),
      glowWarm: new THREE.MeshBasicMaterial({color: 0xffd9a0}),
      red: new THREE.MeshBasicMaterial({color: 0xff2a2a}), green: new THREE.MeshBasicMaterial({color: 0x30ff6a}),
      whiteLight: new THREE.MeshBasicMaterial({color: 0xf6fbff}),
    };
    M.cap.userData.wallCap = true; M.teakCap.userData.wallCap = true; M.trim.userData.wallCap = true;
    const hullDouble = M.hull.clone(); hullDouble.side = THREE.DoubleSide;
    plankTex.repeat.set(.5, .5);
    const wetTeak = std({map: plankTex, specularMap: wetTex, shine: SETTINGS.wet});   // task 176: the sun deck, the foredeck, the platform
    const floorMat = {
      cabin: std({map: cabinTeakTex, roughness: .5}),
      engine: std({map: plateTex, roughness: .55, metalness: .25}),
    };

    // ------------------------------------------------------------- out with the old: the yacht's plain walls and deck
    const dummy = new THREE.Object3D(), zero = new THREE.Matrix4().makeScale(0, 0, 0), m4 = new THREE.Matrix4();
    const touched = new Set(), crateCells = [];
    for (const b of world.renderBlocks) {
      if (b.index == null || b.removed) continue;
      const tx = Math.floor(b.x), ty = Math.floor(b.z);
      if (!inside(tx, ty)) continue;
      const mats = [].concat(b.mesh.material);
      if (SETTINGS.crates && tile(tx, ty).name === 'crate' && mats.includes(world.materials.crate)) {   // task 176: dressed below
        crateCells.push([tx, ty]); b.mesh.setMatrixAt(b.index, zero); b.removed = true; touched.add(b.mesh); continue;
      }
      if (!wall(tx, ty) || !mats.includes(world.materials.wood)) continue;
      b.mesh.setMatrixAt(b.index, zero); b.removed = true; touched.add(b.mesh);
    }
    const floorCells = {sun: [], cabin: [], engine: []};
    for (const mesh of world.root.children) {
      if (!mesh.isInstancedMesh || mesh.material !== world.materials.yachtDeck) continue;
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, m4);
        const tx = Math.floor(m4.elements[12]), ty = Math.floor(m4.elements[14]);
        if (!inside(tx, ty)) continue;
        floorCells[inEngine(tx, ty) ? 'engine' : sunDeck(ty) ? 'sun' : 'cabin'].push([tx, ty]);
        mesh.setMatrixAt(i, zero); touched.add(mesh);
      }
    }
    for (const mesh of touched) mesh.instanceMatrix.needsUpdate = true;
    function instances(geo, mat, cells, place, group = deco, shadows = true) {
      if (!cells.length) return null;
      const mesh = new THREE.InstancedMesh(geo, mat, cells.length);
      cells.forEach((c, i) => { place(dummy, c); dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix); dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, 1); });
      mesh.instanceMatrix.needsUpdate = true;
      mesh.castShadow = shadows; mesh.receiveShadow = true; group.add(mesh); return mesh;
    }
    const tileBox = new THREE.BoxGeometry(1, .08, 1);
    for (const kind of ['cabin', 'engine'])
      instances(tileBox, floorMat[kind], floorCells[kind], (d, [x, y]) => d.position.set(x + .5, -.04, y + .5), flat, false);
    {   // task 176: the sun deck is one wet planked sheet, so the puddles don't repeat tile by tile
      const w = x1 + 1 - x0, d = cabinTop - y0;
      const g = new THREE.PlaneGeometry(w, d); g.rotateX(-Math.PI / 2);
      const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w, uv.getY(i) * d);
      const sheet = new THREE.Mesh(g, wetTeak); sheet.position.set(x0 + w / 2, 0, y0 + d / 2); sheet.receiveShadow = true; flat.add(sheet);
      wetTex.repeat.set(1 / 22, 1 / 22);   // puddles a few tiles across (the planks' own repeat is two tiles)
    }

    // ------------------------------------------------------------- walls: each face by what it looks onto
    const DIRS = [[1, 0], [-1, 0], null, null, [0, 1], [0, -1]];   // BoxGeometry's material slots: +x, -x, +y, -y, +z, -z
    const sternCorners = [[x0, y1], [x1, y1]];
    const isCorner = (x, y) => sternCorners.some(([a, b]) => a === x && b === y);
    function faceClass(x, y, [dx, dy]) {
      const nx = x + dx, ny = y + dy;
      if (!inside(nx, ny)) return 'hull';
      if (solid(nx, ny) && !tile(nx, ny).door) return 'bulkhead';   // hidden against another wall
      if (inEngine(nx, ny)) return 'engine';
      if (sunDeck(ny)) return 'front';
      return perimeter(x, y) ? 'port' : 'bulkhead';
    }
    const groups = new Map(), bulwarks = new Map();
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      if (!wall(x, y) || isCorner(x, y)) continue;
      const low = sunDeck(y) && perimeter(x, y);
      const classes = DIRS.map(d => {
        if (!d) return low ? 'teakCap' : perimeter(x, y) ? 'cap' : 'trim';
        if (low) return inside(x + d[0], y + d[1]) ? 'bulwarkIn' : 'bulwarkOut';
        return faceClass(x, y, d);
      });
      const into = low ? bulwarks : groups, k = classes.join();
      if (!into.has(k)) into.set(k, {classes, cells: []});
      into.get(k).cells.push([x, y]);
    }
    const wallGeo = new THREE.BoxGeometry(.98, WALL_H, .98), bulGeo = new THREE.BoxGeometry(.98, BH, .98);
    // Task 176: a box's faces regrouped by the finish they share, so a run of wall draws once per finish
    // (two or three times) instead of once per face (six). The same faces, the same materials.
    function faced(box, classes) {
      const g = box.clone(), idx = box.index.array, order = [...new Set(classes)], out = [];
      g.clearGroups();
      order.forEach((c, mi) => {
        const start = out.length;
        classes.forEach((k, f) => { if (k === c) for (let i = 0; i < 6; i++) out.push(idx[f * 6 + i]); });
        g.addGroup(start, out.length - start, mi);
      });
      g.setIndex(out);
      return [g, order.map(c => M[c])];
    }
    for (const {classes, cells} of groups.values()) { const [g, mats] = faced(wallGeo, classes); instances(g, mats, cells, (d, [x, y]) => d.position.set(x + .5, WALL_H / 2, y + .5)); }
    for (const {classes, cells} of bulwarks.values()) { const [g, mats] = faced(bulGeo, classes); instances(g, mats, cells, (d, [x, y]) => d.position.set(x + .5, BH / 2, y + .5)); }
    // the stern's rounded quarters, in place of the two square corner blocks
    for (const [cx, cy, theta, ct] of [[x0 + 1, y1, -Math.PI / 2, Math.PI], [x1, y1, 0, Math.PI * 1.5]]) {
      const q = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, WALL_H, 12, 1, true, theta, Math.PI / 2), hullDouble);
      q.position.set(cx, WALL_H / 2, cy); q.castShadow = q.receiveShadow = true; deco.add(q);
      const top = new THREE.Mesh(new THREE.CircleGeometry(1, 12, ct, Math.PI / 2), M.cap);
      top.rotation.x = -Math.PI / 2; top.position.set(cx, WALL_H + .001, cy); deco.add(top);
    }
    // the yacht's doors in varnished mahogany (still solid in the window, so you can find them)
    M.mahogany.userData.solid = true;
    for (const d of world.doors.values()) if (inside(d.x, d.y) && d.mesh) { d.mesh.material = M.mahogany; if (visuals && visuals.addOccluders) visuals.addOccluders(d.mesh); }

    // ------------------------------------------------------------- rails: posts and two rails along a line of points
    const posts = [], bars = [], upperPosts = [], upperBars = [];
    function railLine(points, base, closed = false, top = SETTINGS.rail, set = [posts, bars]) {
      for (const p of points) set[0].push([p[0], p[1], base, top]);
      for (let i = 0; i < points.length - (closed ? 0 : 1); i++) {
        const a = points[i], b = points[(i + 1) % points.length];
        for (const h of [top, (top + base) / 2 + .02]) set[1].push([a, b, h]);
      }
    }
    // a closed outline walked at an even pace (rail posts)
    function paced(pts, step) {
      const out = []; let carry = 0;
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i], b = pts[(i + 1) % pts.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
        for (let d = carry; d < len; d += step) out.push([a[0] + (b[0] - a[0]) * d / len, a[1] + (b[1] - a[1]) * d / len]);
        carry = (carry - len) % step; if (carry < 0) carry += step;
      }
      return out;
    }
    // the sun deck's rail runs along the bulwarks, broken at the gangway gate
    const railTile = (x, y) => inside(x, y) && sunDeck(y) && perimeter(x, y) && wall(x, y);
    for (let y = y0; y < cabinTop; y++) for (let x = x0; x <= x1; x++) {
      if (!railTile(x, y)) continue;
      posts.push([x + .5, y + .5, BH, SETTINGS.rail]);
      for (const [dx, dy] of [[1, 0], [0, 1]]) if (railTile(x + dx, y + dy))
        for (const h of [SETTINGS.rail, (SETTINGS.rail + BH) / 2 + .02]) bars.push([[x + .5, y + .5], [x + dx + .5, y + dy + .5], h]);
    }
    // ...and on up to the cabin front
    for (const x of [x0, x1]) for (const h of [SETTINGS.rail, (SETTINGS.rail + BH) / 2 + .02]) bars.push([[x + .5, cabinTop - .5], [x + .5, cabinTop], h]);

    // ------------------------------------------------------------- the hull: outline in plan, bow north, stern south
    const BOW = SETTINGS.bow;
    function outline(pad) {
      const W = x0 - pad, E = x1 + 1 + pad, S = y1 + 1 + pad, N = y0, tip = y0 - BOW - pad, pts = [];
      const r = 1 + pad, arc = (cx, cz, a0, a1) => { for (let k = 0; k <= 8; k++) { const a = a0 + (a1 - a0) * k / 8; pts.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]); } };
      arc(x0 + 1, y1, Math.PI / 2, Math.PI);   // stern, west quarter, from the transom round to the side
      const bez = (p0, p1, p2, p3, t) => { const u = 1 - t; return [0, 1].map(i => u * u * u * p0[i] + 3 * u * u * t * p1[i] + 3 * u * t * t * p2[i] + t * t * t * p3[i]); };
      const westBow = [[W, N + .02], [W, N - BOW * .45], [mid - 2.6, tip + 1.7], [mid, tip]];
      for (let k = 0; k <= 16; k++) pts.push(bez(...westBow, k / 16));
      for (let k = 15; k >= 0; k--) { const p = bez(...westBow, k / 16); pts.push([2 * mid - p[0], p[1]]); }
      arc(x1, y1, 0, Math.PI / 2);   // stern, east quarter
      void E; void S;
      return pts;
    }
    const shapeOf = pts => new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z)));
    function extrude(shape, bottom, top, mats) {
      const g = new THREE.ExtrudeGeometry(shape, {depth: top - bottom, bevelEnabled: false, curveSegments: 4});
      g.rotateX(-Math.PI / 2); g.translate(0, bottom, 0);
      const m = new THREE.Mesh(g, mats); m.castShadow = true; m.receiveShadow = true; return m;
    }
    // the waterline: a navy band with a gold boot stripe round the whole hull
    {
      const ring = shapeOf(outline(.12)); ring.holes.push(new THREE.Path(outline(0).map(([x, z]) => new THREE.Vector2(x, -z))));
      flat.add(extrude(ring, -.5, .045, [M.stripe, M.navy]));
    }
    // the bow: a raised foredeck past the sun deck's front rail, navy below, white above, teak on top
    {
      const all = outline(0), bow = all.filter(([, z]) => z <= y0 + .03);   // (all: the whole outline, for task 176's flare)
      bow.push([x1 + 1, y0 + .05], [x0, y0 + .05]);
      const shape = shapeOf(bow);
      flat.add(extrude(shape, -.5, .34, [M.navy, M.navy]));
      flat.add(extrude(shape, .34, .38, [M.stripe, M.stripe]));
      const deck = extrude(shape, .38, BH - .012, [wetTeak, M.white]);
      deck.castShadow = false; flat.add(deck);
      const tipZ = y0 - BOW;
      const sheer = b => SETTINGS.sheer * Math.pow(b, 1.5), flare = b => SETTINGS.flare * Math.pow(b, 1.2);
      const bowness = z => Math.max(0, Math.min(1, (y0 - z) / BOW));
      // the bow pulpit follows the deck edge, inset a little (task 176: only where the bulwark hasn't risen past it)
      const edge = outline(-.18).filter(([, z]) => z <= y0 - .2 && sheer(bowness(z)) < .12);
      for (const half of [edge.filter(p => p[0] < mid), edge.filter(p => p[0] >= mid)]) {
        const pts = []; let last = null;
        for (const p of half) if (!last || Math.hypot(p[0] - last[0], p[1] - last[1]) > 1.1) { pts.push(p); last = p; }
        if (pts.length > 1) railLine(pts, BH);
      }
      {
        // Task 176: the topsides lean out as they run forward and the bulwark climbs to the stem. Lofted
        // strips round the bow's outline: navy topsides, a gold sheer line, a white inner face, a teak cap.
        const ring = all.map((q, i) => ({q, i})).filter(({q}) => q[1] <= y0 + .03);
        const pts = ring.map(({q, i}) => {
          const a = all[Math.max(0, i - 1)], c = all[Math.min(all.length - 1, i + 1)];
          let nx = c[1] - a[1], nz = -(c[0] - a[0]); const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l;
          if (nx * (q[0] - mid) + nz * (q[1] - (y0 + 6)) < 0) { nx = -nx; nz = -nz; }
          return {x: q[0], z: q[1], nx, nz, b: bowness(q[1])};
        });
        const line = (off, y) => pts.map(q => new THREE.Vector3(q.x + q.nx * off(q.b), y(q.b), q.z + q.nz * off(q.b)));
        const bowParts = [];   // one draw call for the lot: each strip and fitting carries its own vertex colour
        const loft = (A, B, hex) => {
          const pos = [], uv = [], idx = [];
          let run = 0;
          for (let i = 0; i < A.length; i++) {
            if (i) run += A[i].distanceTo(A[i - 1]);
            pos.push(A[i].x, A[i].y, A[i].z, B[i].x, B[i].y, B[i].z); uv.push(run, 0, run, 1);
            if (i) { const k = i * 2; idx.push(k - 2, k - 1, k, k, k - 1, k + 1); }
          }
          const g = new THREE.BufferGeometry();
          g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
          g.setIndex(idx); g.computeVertexNormals();
          bowParts.push([g, null, hex]);
        };
        const NAVY = SETTINGS.hullColor, GOLD = SETTINGS.stripeColor, WHITE = SETTINGS.whiteColor, TEAK = 0x6b4630;
        const top = b => BH + sheer(b);
        loft(line(() => .125, () => -.3), line(b => .125 + flare(b) * .96, b => top(b) - .13), NAVY);
        loft(line(b => .125 + flare(b) * .96, b => top(b) - .13), line(b => .13 + flare(b), b => top(b) - .05), GOLD);
        loft(line(b => .13 + flare(b), b => top(b) - .05), line(b => .13 + flare(b), b => top(b)), WHITE);
        loft(line(b => .13 + flare(b), b => top(b)), line(b => flare(b) - .06, b => top(b)), TEAK);          // the cap rail
        loft(line(b => flare(b) - .06, b => top(b)), line(() => -.04, () => BH - .02), WHITE);               // the inside face
        // anchors in their hawse pockets, either bow
        const anchorGeo = merge([
          [new THREE.BoxGeometry(.09, .86, .07), at(0, .06, .06)],                                    // shank
          [new THREE.BoxGeometry(.6, .12, .09), at(0, -.4, .06)],                                     // crown
          [new THREE.BoxGeometry(.11, .34, .08), at(-.27, -.26, .06, 0, 0, -.32)], [new THREE.BoxGeometry(.11, .34, .08), at(.27, -.26, .06, 0, 0, .32)],   // flukes
          [new THREE.TorusGeometry(.07, .02, 5, 10), at(0, .52, .06)],
        ]);
        for (const side of [-1, 1]) {
          const q = pts.reduce((best, c) => (c.x - mid) * side > 0 && Math.abs(c.b - .56) < Math.abs(best.b - .56) ? c : best, {b: 9});
          const f = .58, off = .125 + flare(q.b) * .96 * f, y = -.3 + (top(q.b) - .13 + .3) * f;
          const o = new THREE.Object3D(); o.position.set(q.x + q.nx * (off + .03), y, q.z + q.nz * (off + .03));
          o.lookAt(o.position.x + q.nx, y + .3, o.position.z + q.nz); o.updateMatrix();
          const on = m => o.matrix.clone().multiply(m);
          bowParts.push([new THREE.CircleGeometry(.36, 18), on(at(0, 0, 0, 0, 0, 0, 1, 1.35, 1)), 0x05080d]);              // the pocket
          bowParts.push([new THREE.TorusGeometry(.37, .035, 5, 18), on(at(0, 0, 0, 0, 0, 0, 1, 1.35, 1)), 0xc9d0d6]);      // its rim
          bowParts.push([anchorGeo, on(at(0, -.12, 0)), 0x444b52]);
        }
        const bowMesh = new THREE.Mesh(merge(bowParts), new THREE.MeshLambertMaterial({vertexColors: true, side: THREE.DoubleSide}));
        bowMesh.material.userData.wallCap = true;
        bowMesh.receiveShadow = true; deco.add(bowMesh);
      }
      // windlasses, chain to the hawse pipes, a breakwater, bitts, a hatch, a jackstaff with the Baron's pennant
      const wz = y0 - 4.4;
      for (const sx of [-.9, .9]) {
        const drum = new THREE.Mesh(new THREE.CylinderGeometry(.22, .22, .42, 10), M.steel);
        drum.rotation.z = Math.PI / 2; drum.position.set(mid + sx, BH + .25, wz); drum.castShadow = true; deco.add(drum);
        const chain = new THREE.Mesh(new THREE.BoxGeometry(.08, .03, 2.6), M.steel); chain.position.set(mid + sx * 1.5, BH + .02, wz - 1.3); chain.rotation.y = sx * .5; deco.add(chain);
      }
      {
        const bits = [[new THREE.BoxGeometry(1.6, .5, .5), at(mid, BH + .25, wz + .1)]];
        for (const sx of [-1, 1]) {
          bits.push([new THREE.BoxGeometry(3.4, .34, .08), at(mid + sx * 1.62, BH + .17, y0 - 1.9, 0, sx * .42, 0)]);   // the breakwater, a shallow V
          for (const dz of [0, .34]) bits.push([new THREE.CylinderGeometry(.07, .08, .34, 8), at(mid + sx * 5.2, BH + .17, y0 - 1.1 - dz)]);
          bits.push([new THREE.BoxGeometry(.5, .05, .1), at(mid + sx * 5.2, BH + .3, y0 - 1.27, 0, Math.PI / 2, 0)]);
        }
        bits.push([new THREE.BoxGeometry(1.1, .1, 1.1), at(mid - 3.2, BH + .05, y0 - 3.1)]);                // a deck hatch
        const m = new THREE.Mesh(merge(bits), M.white); m.castShadow = true; deco.add(m);
      }
      const staffY = BH + SETTINGS.sheer * .8;
      const staff = new THREE.Mesh(new THREE.CylinderGeometry(.025, .03, 1.6, 6), M.brass); staff.position.set(mid, staffY + .8, tipZ + .9); deco.add(staff);
      const flag = new THREE.Mesh(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -.42, 0), new THREE.Vector3(.75, -.21, 0)]),
        new THREE.MeshBasicMaterial({color: 0xb0102a, side: THREE.DoubleSide}));
      flag.geometry.computeVertexNormals(); flag.position.set(mid + .03, staffY + 1.58, tipZ + .9); deco.add(flag);
      const nav = new THREE.Mesh(new THREE.SphereGeometry(.07, 8, 6), M.whiteLight); nav.position.set(mid, staffY + 1.64, tipZ + .9); deco.add(nav);
    }
    // the stern: swim platform, ladder, and the name on the transom (the face the camera sees from the pier)
    let sternGlow = null;
    {
      const plat = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0 - 3, .1, .9), wetTeak);
      plat.position.set(mid, .06, y1 + 1.45); plat.receiveShadow = true; flat.add(plat);
      const lip = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0 - 3, .05, .06), M.rail); lip.position.set(mid, .12, y1 + 1.9); flat.add(lip);
      for (const sx of [-.25, .25]) { const r = new THREE.Mesh(new THREE.CylinderGeometry(.025, .025, .9, 6), M.rail); r.position.set(mid + 9 + sx, .1, y1 + 1.95); r.rotation.x = .5; deco.add(r); }
      const name = canvasTex(1024, 96, (c, w, h) => {
        c.fillStyle = navy; c.fillRect(0, 0, w, h);
        c.strokeStyle = gold; c.lineWidth = 3; c.strokeRect(6, 6, w - 12, h - 12);
        c.fillStyle = '#e3bf66'; c.textAlign = 'center'; c.textBaseline = 'middle';
        c.font = 'bold 52px Georgia, "Times New Roman", serif'; c.fillText(SETTINGS.name.split('').join(String.fromCharCode(8202)), w / 2, h * .42);
        c.font = 'bold 18px Georgia, serif'; c.fillText(SETTINGS.port.split('').join(' '), w / 2, h * .82);
      });
      const nameGlow = canvasTex(1024, 96, (c, w, h) => {
        c.fillStyle = '#000'; c.fillRect(0, 0, w, h); c.fillStyle = '#b08840'; c.textAlign = 'center'; c.textBaseline = 'middle';
        c.font = 'bold 52px Georgia, "Times New Roman", serif'; c.fillText(SETTINGS.name.split('').join(String.fromCharCode(8202)), w / 2, h * .42);
        c.font = 'bold 18px Georgia, serif'; c.fillText(SETTINGS.port.split('').join(' '), w / 2, h * .82);
      });
      const plate = new THREE.Mesh(new THREE.PlaneGeometry(11.4, 1.07), std({map: name, emissive: 0xffffff, emissiveMap: nameGlow, emissiveIntensity: .9, roughness: .4}));
      plate.position.set(mid, .62, y1 + 1.012); deco.add(plate);   // in the dark of the hull
      {   // task 176: underwater lights off the platform, and steps down to it either side
        const glow = canvasTex(64, 64, (c, w) => { const g = c.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); g.addColorStop(0, 'rgba(120,255,235,1)'); g.addColorStop(.4, 'rgba(60,200,210,.4)'); g.addColorStop(1, 'rgba(30,150,190,0)'); c.fillStyle = g; c.fillRect(0, 0, w, w); });
        const lights = [];
        for (let x = x0 + 4; x <= x1 - 3; x += 4.6) lights.push([x, y1 + 2.5]);
        const g = new THREE.PlaneGeometry(2.6, 2.2); g.rotateX(-Math.PI / 2);
        sternGlow = instances(g, new THREE.MeshBasicMaterial({map: glow, transparent: true, opacity: .5, blending: THREE.AdditiveBlending, depthWrite: false}), lights, (d, [x, z]) => d.position.set(x, -.06, z), flat, false);
        sternGlow.renderOrder = 2;
        const steps = [];
        for (const sx of [-1, 1]) for (let k = 0; k < 3; k++) steps.push([new THREE.BoxGeometry(1.4, .12, .3), at(mid + sx * 11.2, .1 + k * .14, y1 + 1.75 - k * .28)]);
        const st = new THREE.Mesh(merge(steps), M.white); deco.add(st);
      }
    }
    // mooring lines from bollards on the pier to the hull: moored, but a gap apart
    {
      const pierX = door.x - 2.06, lines = [[pierX - .45, y1 + .5 - 10.1], [pierX - .45, y1 + .55]];
      for (const [bx, bz] of lines) {
        const b = new THREE.Mesh(new THREE.CylinderGeometry(.13, .16, .32, 10), M.steel); b.position.set(bx, .16, bz); b.castShadow = true; deco.add(b);
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(.19, .19, .06, 10), M.steel); cap.position.set(bx, .34, bz); deco.add(cap);
        const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(bx, .3, bz), new THREE.Vector3((bx + x0) / 2, -.02, bz + (bz < door.y ? .4 : -.4)), new THREE.Vector3(x0 + .05, .55, bz + (bz < door.y ? .9 : -.9)));
        const rope = new THREE.Mesh(new THREE.TubeGeometry(curve, 12, .03, 5, false), M.rope); rope.castShadow = true; deco.add(rope);
      }
    }
    // Task 176: three more decks on the cabins, each stepped back from the one below: a slab with a brow
    // and a rail, a house with a band of tinted glass, and on top the hardtop with the radar mast, the
    // satcom domes, whip aerials and the funnels. All in `upper`: no collision, cut by Santa's window,
    // and lifted off while he sneaks below (the per-frame code at the bottom).
    let radar = null, strobe = null;
    const U = {};   // the upper decks' own materials: they fade as one
    function roundRect(xa, xb, za, zb, rf, ra, seg = 6) {   // plan outline, the front (north) corners rounder
      const pts = [], arc = (cx, cz, r, a0) => { for (let k = 0; k <= seg; k++) { const a = a0 + k / seg * Math.PI / 2; pts.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]); } };
      arc(xb - ra, zb - ra, ra, 0); arc(xa + ra, zb - ra, ra, Math.PI / 2); arc(xa + rf, za + rf, rf, Math.PI); arc(xb - rf, za + rf, rf, Math.PI * 1.5);
      return pts;
    }
    if (SETTINGS.decks) {
      const [aH, aT] = SETTINGS.deckA, [bH, bT] = SETTINGS.deckB, [cH, cT] = SETTINGS.deckC;
      const zF = cabinTop, zS = y1 + 1, basic = color => new THREE.MeshBasicMaterial({color});
      Object.assign(U, {
        white: std({map: whiteTex, shine: SETTINGS.whiteShine}), teak: std({map: plankTex, specularMap: wetTex, shine: SETTINGS.wet}),
        rail: M.rail.clone(), light: basic(0xf6fbff),
        paint: std({vertexColors: true}),                                                        // all the dressing: each piece its own vertex colour
        glow: new THREE.MeshBasicMaterial({vertexColors: true, side: THREE.DoubleSide}),         // lamps, lights, the ensign
      });
      U.paint.userData.wallCap = true;
      const TINT = {white: 0xdfe3e6, dark: 0x10151c, cushion: 0x22344f, cream: 0xcfc8b6, teak: 0x6b4630, gold: SETTINGS.stripeColor, navy: SETTINGS.hullColor, warm: 0xf2c98e};
      const houseMat = o => { const [map, glow, spec] = houseSet(o); return std({map, emissive: 0xffffff, emissiveMap: glow, emissiveIntensity: 1, specularMap: spec, shine: SETTINGS.glassShine}); };
      // slabs and house tops merge into one white mesh, deck surfaces into one teak mesh; a house's glazed sides stay its own
      const whiteParts = [], teakParts = [];
      const slice = (g, grp) => {
        const out = new THREE.BufferGeometry();
        for (const k of ['position', 'normal', 'uv']) { const q = g.attributes[k]; out.setAttribute(k, new THREE.BufferAttribute(q.array.slice(grp.start * q.itemSize, (grp.start + grp.count) * q.itemSize), q.itemSize)); }
        return out;
      };
      function block(pts, yb, yt, side, deckTop) {
        const g = new THREE.ExtrudeGeometry(shapeOf(pts), {depth: yt - yb, bevelEnabled: false, curveSegments: 4});
        const uv = g.attributes.uv, grp = g.groups[1];   // the sides: v from the foot (0) to the top (1), u in tiles
        for (let i = grp.start; i < grp.start + grp.count; i++) uv.setY(i, (1 - uv.getY(i)) / (yt - yb));
        g.rotateX(-Math.PI / 2); g.translate(0, yb, 0);
        if (side) { whiteParts.push([slice(g, g.groups[0]), null]); const m = new THREE.Mesh(slice(g, grp), side); m.receiveShadow = true; upper.add(m); }
        else whiteParts.push([g, null]);
        if (deckTop) { const t = new THREE.ShapeGeometry(shapeOf(pts)); t.rotateX(-Math.PI / 2); t.translate(0, yt + .004, 0); teakParts.push([t, null]); }
      }
      const slabA = roundRect(x0 - .2, x1 + 1.2, zF - .62, zS + .25, .7, 1.25);
      const houseB = roundRect(x0 + 3, x1 - 2, zF + 3.3, zS - 3.6, 2.4, .9);
      const slabB = roundRect(x0 + 2.3, x1 - 1.3, zF + 2.4, zS - 2.7, 2.8, 1.1);
      const houseC = roundRect(x0 + 6.5, x1 - 5.5, zF + 5.8, zS - 7.2, 2.8, .9);
      const slabC = roundRect(x0 + 5.6, x1 - 4.6, zF + 4.8, zS - 6.3, 3.1, 1.2);
      block(slabA, aH, aT, null, true);
      block(houseB, aT, bH, houseMat({sill: .3, head: .22, lit: [1, 6]}));
      block(slabB, bH, bT, null, true);
      block(houseC, bT, cH, houseMat({sill: .34, head: .14, lit: []}));   // the bridge: taller glass, dark
      block(slabC, cH, cT, null);
      for (const [parts, mat] of [[whiteParts, U.white], [teakParts, U.teak]]) { const m = new THREE.Mesh(merge(parts), mat); m.receiveShadow = true; upper.add(m); }
      {   // the hardtop from above (The Drop, the overhead camera): solar panels, a skylight, non-slip walkways
        const xa = x0 + 5.6, xb = x1 - 4.6, za = zF + 4.8, zb = zS - 6.3, w = xb - xa, d = zb - za;
        const tex = canvasTex(1024, 512, (c, W, H) => {
          c.drawImage(whiteTex.image, 0, 0, W, H);
          c.fillStyle = 'rgba(96,108,120,.5)'; c.fillRect(W * .47, 0, W * .06, H); c.fillRect(0, H * .46, W, H * .08);   // walkways
          for (const [px, py] of [[.07, .1], [.27, .1], [.57, .1], [.77, .1], [.07, .6], [.27, .6], [.57, .6], [.77, .6]]) {
            c.fillStyle = '#14233a'; c.fillRect(W * px, H * py, W * .16, H * .3);
            c.strokeStyle = 'rgba(120,150,190,.5)'; c.lineWidth = 1.5;
            for (let k = 1; k < 6; k++) { c.beginPath(); c.moveTo(W * (px + .16 * k / 6), H * py); c.lineTo(W * (px + .16 * k / 6), H * (py + .3)); c.stroke(); }
            for (let k = 1; k < 3; k++) { c.beginPath(); c.moveTo(W * px, H * (py + .1 * k)); c.lineTo(W * (px + .16), H * (py + .1 * k)); c.stroke(); }
            c.strokeStyle = '#aeb6bd'; c.lineWidth = 3; c.strokeRect(W * px, H * py, W * .16, H * .3);
          }
          c.fillStyle = '#0c1a26'; c.fillRect(W * .44, H * .06, W * .12, H * .1); c.strokeStyle = '#aeb6bd'; c.lineWidth = 3; c.strokeRect(W * .44, H * .06, W * .12, H * .1);   // the bridge skylight
        });
        const g = new THREE.ShapeGeometry(shapeOf(slabC)); const uv = g.attributes.uv;
        for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) - xa) / w, 1 - (-uv.getY(i) - za) / d);
        g.rotateX(-Math.PI / 2); g.translate(0, cT + .004, 0);
        const top = new THREE.Mesh(g, std({map: tex, shine: SETTINGS.whiteShine})); top.receiveShadow = true; upper.add(top);
      }
      const inset = (pts, d) => { const cx = pts.reduce((a, q) => a + q[0], 0) / pts.length, cz = pts.reduce((a, q) => a + q[1], 0) / pts.length; return pts.map(([x, z]) => [x + Math.sign(cx - x) * Math.min(d, Math.abs(cx - x)), z + Math.sign(cz - z) * Math.min(d, Math.abs(cz - z))]); };
      railLine(paced(inset(slabA, .14), 1.45), aT, true, aT + .95, [upperPosts, upperBars]);
      railLine(paced(inset(slabB, .14), 1.45), bT, true, bT + .9, [upperPosts, upperBars]);

      // dressing, merged by material: a handful of draw calls for the lot
      const bits = {paint: [], glow: []};
      const put = (kind, geo, local, where) => bits[kind === 'warm' ? 'glow' : 'paint'].push([geo, where ? where.clone().multiply(local) : local, TINT[kind]]);
      const box = (w, h, d) => new THREE.BoxGeometry(w, h, d), cyl = (r0, r1, h, n = 10) => new THREE.CylinderGeometry(r0, r1, h, n);
      function lounger(x, y, z, yaw = 0) {
        const W = at(x, y, z, 0, yaw, 0);
        put('white', box(.64, .06, 1.72), at(0, .26, 0), W);
        for (const [lx, lz] of [[-.26, -.7], [.26, -.7], [-.26, .5], [.26, .5]]) put('white', box(.05, .26, .05), at(lx, .13, lz), W);
        put('cushion', box(.56, .08, 1.08), at(0, .33, -.3), W);
        put('cushion', box(.56, .08, .6), at(0, .5, .55, -.62, 0, 0), W);
      }
      function sofa(x, y, z, yaw, w) {
        const W = at(x, y, z, 0, yaw, 0);
        put('cream', box(w, .3, .8), at(0, .2, 0), W); put('cream', box(w, .46, .2), at(0, .5, .32), W);
        for (const sx of [-1, 1]) put('cream', box(.18, .42, .8), at(sx * (w / 2 - .09), .4, 0), W);
        for (let k = 0; k < Math.round(w / .8); k++) put('cushion', box(.5, .12, .5), at(-w / 2 + .55 + k * .8, .4, -.08, 0, 0, 0), W);
      }
      function table(x, y, z, r = .6) { put('teak', cyl(r, r, .05, 16), at(x, y + .56, z)); put('white', cyl(.06, .2, .56, 8), at(x, y + .28, z)); }
      function parasol(x, y, z) { put('white', cyl(.035, .035, 2.3, 6), at(x, y + 1.15, z)); put('navy', cyl(.03, .16, 1.25, 8), at(x, y + 1.55, z)); }
      function liferaft(x, y, z) {
        put('white', cyl(.3, .3, 1.15, 12), at(x, y + .42, z, Math.PI / 2, 0, 0)); put('navy', cyl(.305, .305, .12, 12), at(x, y + .42, z, Math.PI / 2, 0, 0));
        for (const dz of [-.36, .36]) put('dark', box(.66, .12, .1), at(x, y + .08, z + dz));
      }
      // the forward terrace over the cabin front: loungers in a row, facing the bow
      for (let i = 0; i < 8; i++) lounger(mid - 10.5 + i * 3, aT, zF + 1.25, 0);
      for (const sx of [-1, 1]) parasol(mid + sx * 12.6, aT, zF + 1.2);
      // the aft terrace: a sofa set round a table, two loungers looking over the stern
      sofa(mid, aT, zS - 1.2, 0, 4.2); sofa(mid - 3.2, aT, zS - 2.3, Math.PI / 2, 2.4); sofa(mid + 3.2, aT, zS - 2.3, -Math.PI / 2, 2.4); table(mid, aT, zS - 2.5, .75);
      for (const sx of [-1, 1]) { lounger(mid + sx * 8, aT, zS - 1.9, Math.PI); lounger(mid + sx * 10, aT, zS - 1.9, Math.PI); }
      // the bridge deck aft: a table, parasols
      table(mid - 5, bT, zS - 4.2); table(mid + 5, bT, zS - 4.2); for (const sx of [-1, 1]) parasol(mid + sx * 8.5, bT, zS - 4.2);
      for (const z of [zF + 6, zF + 15]) for (const x of [x0 + .5, x1 + .5]) liferaft(x, aT, z);
      // a tender in davits on the pier side
      const TX = x0 + 1.45, TZ = zF + 10.5;
      for (const dz of [-1.5, 1.5]) { put('white', box(.14, 1.55, .14), at(TX + .95, aT + .78, TZ + dz)); put('white', box(1.5, .1, .1), at(TX + .25, aT + 1.6, TZ + dz, 0, 0, .1)); put('dark', box(.02, .7, .02), at(TX - .2, aT + 1.2, TZ + dz)); }
      for (const dz of [-1.1, 1.1]) put('dark', box(1.3, .16, .14), at(TX - .1, aT + .08, TZ + dz));
      {
        const W = at(TX - .1, aT + .2, TZ, 0, 0, 0);
        for (const sx of [-1, 1]) put('white', new THREE.CapsuleGeometry(.2, 2.3, 4, 10), at(sx * .5, .2, .25, Math.PI / 2, 0, 0), W);
        put('white', new THREE.TorusGeometry(.5, .2, 8, 12, Math.PI), at(0, .2, -.9, -Math.PI / 2, 0, 0), W);
        put('cream', box(.84, .1, 2.7), at(0, .08, .3), W); put('cushion', box(.5, .26, 1.5), at(0, .36, .2), W);   // under its cover
        put('dark', box(.3, .5, .34), at(0, .42, 1.72), W);
      }
      // the top: mast, radar, domes, aerials, funnels
      const TOPZ = zF + 9.6, mastW = at(mid, cT, TOPZ, -.12, 0, 0);
      put('white', cyl(.2, .42, 2.7, 4), at(0, 1.35, 0, 0, Math.PI / 4, 0), mastW);
      put('white', box(3.2, .09, .16), at(0, 1.9, 0), mastW); put('white', box(1.6, .07, .12), at(0, 2.5, 0), mastW);
      put('white', box(.8, .06, .9), at(0, 1.25, -.45), mastW);                         // the radar's shelf
      put('white', cyl(.26, .26, .2, 12), at(0, 2.8, 0), mastW); put('white', new THREE.SphereGeometry(.26, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), at(0, 2.9, 0), mastW);
      for (const sx of [-1, 1]) {
        put('white', cyl(.22, .3, .55, 10), at(mid + sx * 6, cT + .27, TOPZ + 1.6)); put('white', new THREE.SphereGeometry(.72, 16, 12), at(mid + sx * 6, cT + 1.1, TOPZ + 1.6));   // satcom
        put('white', cyl(.16, .2, .3, 8), at(mid + sx * 3.4, cT + .15, TOPZ + .2)); put('white', new THREE.SphereGeometry(.4, 12, 8), at(mid + sx * 3.4, cT + .62, TOPZ + .2));
        put('dark', cyl(.014, .022, 3.4, 5), at(mid + sx * 1.8, cT + 1.7, TOPZ + 2.4, .06, 0, 0)); put('dark', cyl(.012, .02, 2.6, 5), at(mid + sx * 4.6, cT + 1.3, TOPZ + 2.9, .1, 0, 0));
        put('navy', box(.9, 1.5, 2.3), at(mid + sx * 10.2, bT + .7, zS - 5.3, .16, 0, 0)); put('gold', box(.93, .12, 2.33), at(mid + sx * 10.2, bT + 1.15, zS - 5.38, .16, 0, 0));   // funnels
        put('dark', box(.7, .1, 1.7), at(mid + sx * 10.2, bT + 1.47, zS - 5.42, .16, 0, 0));
        put('warm', box(.5, .03, .12), at(mid + sx * 9, cH - .02, zF + 5.3));           // bridge wing lamps
      }
      // lamps under the brows: the warm line along each deck edge at dusk
      put('warm', box(x1 - x0 - 2, .035, .07), at(mid, aH - .02, zF - .38));
      put('warm', box(x1 - x0 - 9, .03, .06), at(mid, bH - .02, zF + 2.75));
      put('warm', box(x1 - x0 - 6, .03, .06), at(mid, aH - .02, zS + .02));
      for (const sx of [-1, 1]) for (let z = zF + 3; z < zS - 1; z += 4.2) put('warm', box(.07, .03, .5), at(sx > 0 ? x1 + 1.02 : x0 - .02, aH - .02, z));
      // lights that don't blink, and the ensign staff at the stern with the Baron's colours (nobody's flag)
      const ball = r => new THREE.SphereGeometry(r, 8, 6);
      bits.glow.push([ball(.08), mastW.clone().multiply(at(0, 3.2, 0)), 0xf6fbff]);
      bits.glow.push([ball(.09), at(x0 + 5.4, cT + .1, zF + 6.2), 0xff2a2a], [ball(.09), at(x1 - 4.4, cT + .1, zF + 6.2), 0x30ff6a]);   // port is the west side (the bow points north)
      const ens = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -.62, 0), new THREE.Vector3(1.15, -.5, 0), new THREE.Vector3(0, 0, 0), new THREE.Vector3(1.15, -.5, 0), new THREE.Vector3(1.15, -.12, 0)]);
      ens.computeVertexNormals(); bits.glow.push([ens, at(mid + .03, aT + 1.8, zS + .33), 0x8f1226]);
      bits.paint.push([new THREE.CylinderGeometry(.025, .03, 1.9, 6), at(mid, aT + .95, zS + .1, .25, 0, 0), TINT.gold]);
      upper.add(new THREE.Mesh(merge(bits.paint), U.paint), new THREE.Mesh(merge(bits.glow), U.glow));
      // what moves or blinks stays its own mesh
      radar = new THREE.Mesh(new THREE.BoxGeometry(2.0, .1, .16), U.white); radar.position.set(0, 1.42, -.5).applyMatrix4(mastW); upper.add(radar);
      strobe = new THREE.Mesh(ball(.07), U.light); strobe.position.set(.8, 2.56, 0).applyMatrix4(mastW); upper.add(strobe);
    } else {
        const arch = new THREE.Group(); arch.position.set(mid, WALL_H, cabinTop + .5); deco.add(arch);
        const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; arch.add(m); return m; };
        for (const sx of [-6, 6]) add(new THREE.BoxGeometry(.3, 1.1, .5), M.white, sx, .55, 0);
        add(new THREE.BoxGeometry(12.3, .26, .55), M.white, 0, 1.18, 0);
        add(new THREE.BoxGeometry(12.3, .05, .58), M.stripe, 0, 1.06, 0);
        add(new THREE.SphereGeometry(.48, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), M.white, 3, 1.31, 0);
        add(new THREE.CylinderGeometry(.48, .48, .22, 14), M.white, 3, 1.2, 0);
        add(new THREE.CylinderGeometry(.08, .1, .3, 8), M.steel, -3, 1.45, 0);
        radar = add(new THREE.BoxGeometry(1.7, .1, .16), M.white, -3, 1.65, 0);
        add(new THREE.CylinderGeometry(.06, .09, 3, 8), M.white, 0, 2.7, 0);
        add(new THREE.BoxGeometry(1.4, .06, .06), M.white, 0, 3.4, 0);
        add(new THREE.SphereGeometry(.08, 8, 6), M.whiteLight, 0, 4.25, 0);
        strobe = add(new THREE.SphereGeometry(.07, 8, 6), M.whiteLight, .65, 3.47, 0);
        add(new THREE.SphereGeometry(.09, 8, 6), M.red, -6.2, 1.18, 0);     // port, red: the west side (the bow points north)
        add(new THREE.SphereGeometry(.09, 8, 6), M.green, 6.2, 1.18, 0);    // starboard, green
        const pennant = add(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -.3, 0), new THREE.Vector3(.9, -.15, 0)]),
          new THREE.MeshBasicMaterial({color: 0x101010, side: THREE.DoubleSide}), .65, 3.3, .05);
        pennant.geometry.computeVertexNormals(); pennant.castShadow = false;
    }
    // Task 176: the small fittings (tub rims, rope rails and their brackets, life rings, the wheel, the
    // sconces) used to be a mesh a piece, five a sconce. Now they're gathered by material and merged.
    const brassParts = [], bulbParts = [], ropeParts = [], fitParts = [];   // fitParts: vertex colours
    const fitMat = std({vertexColors: true}); fitMat.userData.wallCap = true;
    // the sun deck's hot tub, lit
    let tubWater = null;
    {
      let tx0 = Infinity, tx1 = -1, ty0 = Infinity, ty1 = -1;
      for (let y = y0 + 1; y < cabinTop; y++) for (let x = x0 + 1; x < x1; x++) if (tile(x, y).name === 'water') { tx0 = Math.min(tx0, x); tx1 = Math.max(tx1, x); ty0 = Math.min(ty0, y); ty1 = Math.max(ty1, y); }
      if (tx1 >= 0) {
        const w = tx1 - tx0 + 1, d = ty1 - ty0 + 1, cx = tx0 + w / 2, cz = ty0 + d / 2, rims = [], tops = [];
        for (const [px, pz, sw, sd] of [[cx, ty0 + .1, w + .2, .2], [cx, ty1 + .9, w + .2, .2], [tx0 + .1, cz, .2, d], [tx1 + .9, cz, .2, d]]) {
          rims.push([new THREE.BoxGeometry(sw, .42, sd), at(px, .21, pz)]);
          tops.push([new THREE.BoxGeometry(sw + .02, .04, sd + .02), at(px, .43, pz)]);
        }
        const rim = new THREE.Mesh(merge(rims), M.white); rim.castShadow = true; deco.add(rim, new THREE.Mesh(merge(tops), M.teakCap));
        tubWater = new THREE.Mesh(new THREE.PlaneGeometry(w - .2, d - .2), std({color: 0x2fc6d6, emissive: 0x1aa6c4, emissiveIntensity: .9}));
        tubWater.rotation.x = -Math.PI / 2; tubWater.position.set(cx, .3, cz); flat.add(tubWater);
      }
    }

    // ------------------------------------------------------------- below decks: corridor, sconces, salon
    // the main corridor: the longest run of floor with a wall either side
    let corridor = null;
    for (let y = cabinTop + 1; y < y1; y++) {
      let n = 0, from = null;
      for (let x = x0 + 1; x < Math.min(x1, eng[0] - 1); x++) {
        const ok = !solid(x, y) && solid(x, y - 1) && solid(x, y + 1);
        if (ok) { if (from == null) from = x; n++; } else if (from != null) break;
      }
      if (!corridor || n > corridor.n) corridor = {y, from, n};
    }
    const sconceAt = [];
    if (corridor && corridor.n > 3) {
      const {y, from, n} = corridor;
      const runner = new THREE.Mesh(new THREE.PlaneGeometry(.64, n), std({map: runnerTex}));
      runnerTex.repeat.set(1, n / 1.2); runner.rotation.set(-Math.PI / 2, 0, Math.PI / 2); runner.position.set(from + n / 2, .006, y + .5); flat.add(runner);
      // rope rails along both walls, broken at the doors, with brass brackets
      ropeTex.repeat.set(1, 6);
      for (const [side, z] of [[-1, y + .09], [1, y + .91]]) {
        let a = null;
        for (let x = from; x <= from + n; x++) {
          const ok = x < from + n && wall(x, y + side);
          if (ok && a == null) a = x;
          if (!ok && a != null) {
            const len = x - a - .2;
            ropeParts.push([new THREE.CylinderGeometry(.032, .032, len, 6), at(a + .1 + len / 2, .95, z, 0, 0, Math.PI / 2)]);
            for (let bx = a + .25; bx < x - .1; bx += 2) brassParts.push([new THREE.BoxGeometry(.06, .14, .1), at(bx, .95, z + side * .03)]);
            a = null;
          }
        }
      }
      // life rings on the corridor's north wall
      for (let x = from + 1; x < from + n - 1; x += 8) if (wall(x, y - 1)) {
        fitParts.push([new THREE.TorusGeometry(.24, .07, 6, 16), at(x + .5, 1.45, y + .03), 0xd23a2c]);
        for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + Math.PI / 4; fitParts.push([new THREE.BoxGeometry(.08, .17, .17), at(x + .5 + Math.cos(a) * .24, 1.45 + Math.sin(a) * .24, y + .03, 0, 0, a), SETTINGS.whiteColor]); }
      }
      sconceAt.push({light: [from + n / 2, 1.7, y + .5]});
    }
    // the salon: the room between the cabin front and the corridor; a compass rug and the ship's wheel
    const salonZ = corridor ? (cabinTop + 1 + corridor.y - 1) / 2 + .5 : cabinTop + 4;
    const salonX = (x0 + 1 + Math.min(x1, eng[0] - 1)) / 2;
    {
      const rug = new THREE.Mesh(new THREE.CircleGeometry(1.7, 40), std({map: compassTex}));
      rug.rotation.x = -Math.PI / 2; rug.position.set(salonX, .007, salonZ); flat.add(rug);
      const W = at(salonX, 1.45, cabinTop + 1.04), on = m => W.clone().multiply(m), WOOD = 0x6e3a1c;
      fitParts.push([new THREE.TorusGeometry(.36, .045, 6, 20), W, WOOD]);
      brassParts.push([new THREE.CylinderGeometry(.08, .08, .08, 10), on(at(0, 0, 0, Math.PI / 2))]);
      for (let k = 0; k < 8; k++) {
        const a = k * Math.PI / 4;
        fitParts.push([new THREE.CylinderGeometry(.022, .03, .98, 5), on(at(0, 0, 0, 0, 0, a)), WOOD]);
        fitParts.push([new THREE.SphereGeometry(.04, 6, 4), on(at(Math.cos(a + Math.PI / 2) * .49, Math.sin(a + Math.PI / 2) * .49, 0)), WOOD]);
      }
      sconceAt.push({light: [salonX, 1.8, salonZ]});
    }
    // low brass sconces on every lit (north) wall below decks, evenly spaced, each with a warm pool
    const poolTex = canvasTex(64, 64, (c, w) => { const g = c.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); g.addColorStop(0, 'rgba(255,196,120,1)'); g.addColorStop(.5, 'rgba(255,170,90,.3)'); g.addColorStop(1, 'rgba(255,150,70,0)'); c.fillStyle = g; c.fillRect(0, 0, w, w); });
    const poolMat = new THREE.MeshBasicMaterial({map: poolTex, transparent: true, opacity: .32, blending: THREE.AdditiveBlending, depthWrite: false});
    const sconces = [];
    for (let y = cabinTop; y < y1; y++) for (let x = x0 + 1; x < x1; x++) {
      if (x % 4 !== 1 || !wall(x, y) || !wall(x - 1, y) || !wall(x + 1, y)) continue;
      if (solid(x, y + 1) || inEngine(x, y + 1) || !inside(x, y + 1) || sunDeck(y + 1)) continue;
      if (Math.abs(x + .5 - salonX) < 1.2 && y === cabinTop) continue;   // the wheel's there
      sconces.push([x + .5, y + 1]);
    }
    for (const [sx, sz] of sconces) {
      brassParts.push([new THREE.BoxGeometry(.16, .26, .06), at(sx, 1.18, sz + .03)], [new THREE.BoxGeometry(.04, .04, .16), at(sx, 1.2, sz + .1)],
        [new THREE.CylinderGeometry(.07, .11, .14, 8, 1, true), at(sx, 1.3, sz + .18)]);
      bulbParts.push([new THREE.SphereGeometry(.065, 8, 6), at(sx, 1.25, sz + .18)]);
    }
    {
      const disc = new THREE.CircleGeometry(.9, 20); disc.rotateX(-Math.PI / 2);
      const pools = instances(disc, poolMat, sconces, (d, [sx, sz]) => d.position.set(sx, .012, sz + .55), flat, false);
      if (pools) pools.renderOrder = 2;
      for (const [parts, mat] of [[brassParts, M.brass], [bulbParts, M.glowWarm], [ropeParts, M.rope], [fitParts, fitMat]]) if (parts.length) deco.add(new THREE.Mesh(merge(parts), mat));
    }
    // The sconces always have additive pools. When enabled, one real light
    // follows the nearest sconce anchor without changing the shader's light count.
    const lights = [];
    const sconceLight = SETTINGS.lamp > 0 && sconceAt.length
      ? new THREE.PointLight(SETTINGS.lampColor, 0, SETTINGS.lampRange, 2) : null;
    if (sconceLight) { root.add(sconceLight); lights.push(sconceLight); }

    // ------------------------------------------------------------- task 176: the helipad and the helicopter
    // Paint and lamps only, flush with the deck where levels.js marks the pad (level.js's gold ring is its
    // touchdown circle). The helicopter stands on it with no collider, so it's gone before Santa can
    // get there: it starts up during the fight below the pad and lifts off as that fight is won.
    let heli = null, padLamp = null, padGlow = null; const padAt = {x: 0, z: 0};
    const fly = {state: 'parked', t: 0, spin: 0, seen: false, yaw: 0, x: 0, z: 0, v: 0};
    if (def.boss && def.boss.helipad) {
      const R = SETTINGS.helipad.r, cx = padAt.x = def.boss.helipad[0] + .5, cz = padAt.z = def.boss.helipad[1] + .5;
      const tex = canvasTex(512, 512, (c, w) => {
        const r = w / 2, px = v => v / R * r;
        c.fillStyle = SETTINGS.helipad.color; c.fillRect(0, 0, w, w);
        for (let i = 0; i < 5000; i++) { c.fillStyle = rand() > .5 ? 'rgba(255,255,255,.035)' : 'rgba(0,0,0,.07)'; c.fillRect(rand() * w, rand() * w, 1 + rand() * 2, 1 + rand() * 2); }   // non-slip
        for (let i = 0; i < 14; i++) { c.strokeStyle = `rgba(12,14,16,${.08 + rand() * .1})`; c.lineWidth = 3 + rand() * 5; c.beginPath(); const a = rand() * 6.3, d = px(.4 + rand() * 1.4); c.moveTo(r + Math.cos(a) * d, r + Math.sin(a) * d); c.lineTo(r + Math.cos(a) * d + (rand() - .5) * 120, r + Math.sin(a) * d + (rand() - .5) * 120); c.stroke(); }   // skid scuffs
        c.translate(r, r);
        c.strokeStyle = '#e9edf0'; c.lineWidth = px(.16); c.beginPath(); c.arc(0, 0, px(R - .2), 0, Math.PI * 2); c.stroke();
        c.lineWidth = px(.05); c.beginPath(); c.arc(0, 0, px(R - .42), 0, Math.PI * 2); c.stroke();
        c.strokeStyle = '#d9b441'; c.lineWidth = px(.14); c.beginPath(); c.arc(0, 0, px(1.3), 0, Math.PI * 2); c.stroke();   // under level.js's gold ring
        c.fillStyle = '#e9edf0'; const hw = px(.52), hh = px(.72), t = px(.2);
        c.fillRect(-hw, -hh, t, hh * 2); c.fillRect(hw - t, -hh, t, hh * 2); c.fillRect(-hw, -t / 2, hw * 2, t);   // the H
        for (let k = 0; k < 8; k++) { c.save(); c.rotate(k * Math.PI / 4 + Math.PI / 8); c.fillRect(-px(.07), -px(R - .46), px(.14), px(.5)); c.restore(); }
        c.beginPath(); c.moveTo(0, -px(2.55)); c.lineTo(px(.3), -px(2.05)); c.lineTo(-px(.3), -px(2.05)); c.fill();   // which way is forward
        c.font = `bold ${Math.round(px(.34))}px Arial, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillText('MAX 3.2t', 0, px(2.2)); c.fillText('D 11', px(2.1), 0); c.fillText('LSN', -px(2.1), 0);
      });
      const padWet = wetTex.clone(); padWet.repeat.set(.34, .34); padWet.offset.set(.2, .5); padWet.needsUpdate = true;
      const disc = new THREE.Mesh(new THREE.CircleGeometry(R, 56), std({map: tex, specularMap: padWet, shine: SETTINGS.wet * 1.15, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2}));
      disc.rotation.x = -Math.PI / 2; disc.position.set(cx, .008, cz); disc.receiveShadow = true; flat.add(disc);
      // rim lamps: studs and a soft pool each, no real lights
      const n = SETTINGS.helipad.lights, spots = Array.from({length: n}, (_, i) => { const a = (i + .5) / n * Math.PI * 2; return [cx + Math.cos(a) * (R + .16), cz + Math.sin(a) * (R + .16)]; });
      padLamp = new THREE.MeshBasicMaterial({color: 0x58ffa0});
      instances(new THREE.CylinderGeometry(.06, .075, .05, 8), padLamp, spots, (d, [x, z]) => d.position.set(x, .03, z), flat, false);
      const glow = canvasTex(64, 64, (c, w) => { const g = c.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.35, 'rgba(255,255,255,.35)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, w, w); });
      padGlow = new THREE.MeshBasicMaterial({map: glow, color: 0x58ffa0, transparent: true, opacity: .5, blending: THREE.AdditiveBlending, depthWrite: false});
      const pg = new THREE.PlaneGeometry(1.1, 1.1); pg.rotateX(-Math.PI / 2);
      const pools = instances(pg, padGlow, spots, (d, [x, z]) => d.position.set(x, .02, z), flat, false); pools.renderOrder = 2;
      if (SETTINGS.heli.parked) {
        heli = Heli.create(THREE, {spin: 0});
        heli.root.position.set(cx, .012, cz); heli.root.rotation.y = SETTINGS.heli.yaw; root.add(heli.root);
        fly.x = cx; fly.z = cz; fly.yaw = SETTINGS.heli.yaw;
      }
    }

    // ------------------------------------------------------------- task 176: the yacht's crates, dressed
    // Each crate tile aboard: a hard case with a smaller case on it, and on that either red-cross med
    // packs, grenades, or a coil of line. One atlas, one material, one merged mesh. The tile, its 1.55
    // collider and what the boss fight makes of crates are untouched; everything stays inside the tile.
    if (crateCells.length) {
      const CELL = 128, cellAt = (cx, cy) => [cx * CELL, cy * CELL];
      const atlas = canvasTex(512, 512, c => {
        const frame = (x, y, base, edge, ribs) => {
          c.fillStyle = base; c.fillRect(x, y, CELL, CELL);
          for (let i = 0; i < 260; i++) { c.fillStyle = rand() > .5 ? 'rgba(255,255,255,.04)' : 'rgba(0,0,0,.08)'; c.fillRect(x + rand() * CELL, y + rand() * CELL, 1 + rand() * 5, 1); }
          c.strokeStyle = edge; c.lineWidth = 9; c.strokeRect(x + 4.5, y + 4.5, CELL - 9, CELL - 9);
          c.fillStyle = 'rgba(0,0,0,.22)'; if (ribs) for (let k = 1; k < ribs; k++) c.fillRect(x + 10, y + k * CELL / ribs - 1.5, CELL - 20, 3);
          c.fillStyle = '#9aa2a8'; for (const [dx, dy] of [[3, 3], [CELL - 15, 3], [3, CELL - 15], [CELL - 15, CELL - 15]]) c.fillRect(x + dx, y + dy, 12, 12);   // corner irons
          c.fillStyle = 'rgba(0,0,0,.35)'; for (const [dx, dy] of [[7, 7], [CELL - 11, 7], [7, CELL - 11], [CELL - 11, CELL - 11]]) c.fillRect(x + dx, y + dy, 4, 4);
        };
        const stencil = (x, y, text, color, size = 17, dy = 0) => { c.fillStyle = color; c.font = `bold ${size}px "Courier New", monospace`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, x + CELL / 2, y + CELL / 2 + dy); };
        const latch = (x, y) => { c.fillStyle = '#b8bfc5'; for (const dx of [30, CELL - 42]) { c.fillRect(x + dx, y + 12, 12, 16); c.fillStyle = '#5c6369'; c.fillRect(x + dx + 3, y + 20, 6, 5); c.fillStyle = '#b8bfc5'; } };
        const cross = (x, y, s, bg) => { if (bg) { c.fillStyle = bg; c.fillRect(x + CELL / 2 - s * .9, y + CELL / 2 - s * .9, s * 1.8, s * 1.8); } c.fillStyle = '#c8202a'; c.fillRect(x + CELL / 2 - s * .22, y + CELL / 2 - s * .7, s * .44, s * 1.4); c.fillRect(x + CELL / 2 - s * .7, y + CELL / 2 - s * .22, s * 1.4, s * .44); };
        let [x, y] = cellAt(0, 0); frame(x, y, '#59645a', '#3d463f', 4); latch(x, y); stencil(x, y, 'LSN-07', '#c9d0c4', 17, 8); stencil(x, y, 'THIS WAY UP', '#c9d0c4', 9, 30);      // the lower case, side
        [x, y] = cellAt(1, 0); frame(x, y, '#515c53', '#3d463f', 0); c.fillStyle = 'rgba(0,0,0,.18)'; for (let k = 0; k < 5; k++) c.fillRect(x + 18 + k * 20, y + 16, 8, CELL - 32);            // its lid
        [x, y] = cellAt(2, 0); frame(x, y, '#8a6a46', '#5e4630', 0); c.fillStyle = 'rgba(40,24,10,.45)'; for (let k = 1; k < 5; k++) c.fillRect(x + 8, y + k * CELL / 5, CELL - 16, 2); stencil(x, y, 'FRAGILE', '#2a1c10', 15); // a wooden box, side
        [x, y] = cellAt(3, 0); frame(x, y, '#7f6140', '#5e4630', 0); c.fillStyle = 'rgba(40,24,10,.45)'; for (let k = 1; k < 5; k++) c.fillRect(x + k * CELL / 5, y + 8, 2, CELL - 16);                // its top
        [x, y] = cellAt(0, 1); frame(x, y, '#d9dcd6', '#9ea49d', 0); latch(x, y); cross(x, y, 30); stencil(x, y, 'MEDICAL', '#59605c', 11, 46);                                      // the med case, side
        [x, y] = cellAt(1, 1); frame(x, y, '#d9dcd6', '#9ea49d', 0); cross(x, y, 34);                                                                                              // its lid
        [x, y] = cellAt(2, 1); frame(x, y, '#4a5536', '#333c26', 0); latch(x, y); stencil(x, y, 'GRENADES', '#e0c23a', 16, 2); stencil(x, y, '12 × HAND', '#e0c23a', 10, 22);
        c.fillStyle = '#e0c23a'; c.save(); c.translate(x + CELL / 2, y + 34); c.rotate(Math.PI / 4); c.fillRect(-9, -9, 18, 18); c.restore(); c.fillStyle = '#222'; c.font = 'bold 13px Arial'; c.fillText('!', x + CELL / 2, y + 35);   // the ammo box, side
        [x, y] = cellAt(3, 1); frame(x, y, '#465133', '#333c26', 0); c.fillStyle = '#e0c23a'; c.fillRect(x + 16, y + CELL / 2 - 4, CELL - 32, 8);                                    // its lid: a yellow band
        [x, y] = cellAt(0, 2); c.fillStyle = '#b3202a'; c.fillRect(x, y, CELL, CELL); cross(x, y, 34, '#f1f1ec'); c.strokeStyle = '#7c1219'; c.lineWidth = 6; c.strokeRect(x + 3, y + 3, CELL - 6, CELL - 6);   // a med pack
        [x, y] = cellAt(1, 2); c.fillStyle = '#39452b'; c.fillRect(x, y, CELL, CELL); c.fillStyle = 'rgba(0,0,0,.3)'; for (let k = 0; k < 4; k++) { c.fillRect(x, y + k * 32, CELL, 4); c.fillRect(x + k * 32, y, 4, CELL); } // grenade body
        [x, y] = cellAt(2, 2); c.fillStyle = '#343a40'; c.fillRect(x, y, CELL, CELL);                                                                                                // dark steel
        [x, y] = cellAt(3, 2); c.fillStyle = '#c4a575'; c.fillRect(x, y, CELL, CELL); c.strokeStyle = '#8a6c43'; c.lineWidth = 5; for (let k = -CELL; k < CELL * 2; k += 14) { c.beginPath(); c.moveTo(x + k, y); c.lineTo(x + k + 60, y + CELL); c.stroke(); }  // rope
      });
      const rect = (cx, cy) => { const e = 3 / 512; return [cx / 4 + e, 1 - (cy + 1) / 4 + e, (cx + 1) / 4 - e, 1 - cy / 4 - e]; };
      const into = (g, r) => { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, r[0] + uv.getX(i) * (r[2] - r[0]), r[1] + uv.getY(i) * (r[3] - r[1])); return g; };
      const cased = (w, h, d, side, lid) => {   // a box: four sides from one atlas cell, top and bottom from another
        const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv;
        for (let f = 0; f < 6; f++) { const r = f === 2 || f === 3 ? lid : side; for (let i = f * 4; i < f * 4 + 4; i++) uv.setXY(i, r[0] + uv.getX(i) * (r[2] - r[0]), r[1] + uv.getY(i) * (r[3] - r[1])); }
        return g;
      };
      const KIND = {med: {side: rect(0, 1), lid: rect(1, 1), size: [.7, .5, .56]}, grenade: {side: rect(2, 1), lid: rect(3, 1), size: [.74, .4, .5]}, cargo: {side: rect(2, 0), lid: rect(3, 0), size: [.64, .54, .64]}};
      const order = ['med', 'grenade', 'cargo'], parts = [];
      crateCells.sort((p, q) => p[1] - q[1] || p[0] - q[0]);
      const kinds = [];
      crateCells.forEach(([tx, ty], i) => {
        const kind = order[i % 3], K = KIND[kind], h = (tx * 7 + ty * 13) % 5, yaw = (h - 2) * .05, W = at(tx + .5, 0, ty + .5);
        kinds.push({x: tx, y: ty, kind});
        const put = (g, m) => parts.push([g, W.clone().multiply(m)]);
        put(cased(.95, .92, .95, rect(0, 0), rect(1, 0)), at(0, .46, 0));
        const [w, hh, d] = K.size, ox = (h % 2 ? .07 : -.07), oz = (h > 2 ? .08 : -.08), top = .92 + hh;
        put(cased(w, hh, d, K.side, K.lid), at(ox, .92 + hh / 2, oz, 0, yaw, 0));
        if (kind === 'med') {
          put(into(new THREE.BoxGeometry(.3, .11, .22), rect(0, 2)), at(ox - .14, top + .055, oz - .05, 0, yaw + .3, 0));
          put(into(new THREE.BoxGeometry(.3, .11, .22), rect(0, 2)), at(ox + .17, top + .055, oz + .1, 0, yaw - .5, 0));
        } else if (kind === 'grenade') {
          for (let k = 0; k < 4; k++) {
            const gx = ox - .24 + k * .16, gz = oz + (k % 2 ? .08 : -.06), tip = k === 3;
            put(into(new THREE.IcosahedronGeometry(.07, 1), rect(1, 2)), at(gx, top + (tip ? .07 : .095), gz, tip ? 1.4 : 0, k, 0, 1, 1.3, 1));
            put(into(new THREE.BoxGeometry(.035, .05, .035), rect(2, 2)), at(gx, top + (tip ? .07 : .2), gz + (tip ? .11 : 0)));
            put(into(new THREE.BoxGeometry(.02, .12, .05), rect(2, 2)), at(gx + .05, top + (tip ? .12 : .13), gz + (tip ? .04 : 0), tip ? 1.4 : 0, 0, .25));
          }
        } else {
          put(into(new THREE.TorusGeometry(.16, .045, 6, 14), rect(3, 2)), at(ox, top + .045, oz, Math.PI / 2, 0, 0));
          for (const sx of [-.24, .24]) put(into(new THREE.BoxGeometry(.035, hh + .01, d + .01), rect(2, 2)), at(ox + sx * w * Math.cos(yaw), .92 + hh / 2, oz - sx * w * Math.sin(yaw), 0, yaw, 0));   // steel bands
        }
      });
      const crates = new THREE.Mesh(merge(parts), std({map: atlas})); crates.castShadow = crates.receiveShadow = true; deco.add(crates);
      root.userData.crates = kinds;
    }

    // ------------------------------------------------------------- task 176: tenders, fenders, deck lamps
    const ribs = [], hullBits = [];   // hullBits: fenders and mooring lines, one mesh in vertex colours
    const hullPaint = std({vertexColors: true}); hullPaint.userData.wallCap = true;   // cut in the window, its cap is the walls' (its own colour is in the vertices)
    if (SETTINGS.tenders) {
      // a rib: two tubes and a bow, a grey hull, a console, an outboard. Bow to the north (-z). It sits on water tiles.
      const RUBBER = 0x22262b, GREY = 0x7f878d;
      const boat = merge([
        [new THREE.CapsuleGeometry(.24, 2.5, 4, 10), at(-.6, .2, .3, Math.PI / 2, 0, 0), RUBBER], [new THREE.CapsuleGeometry(.24, 2.5, 4, 10), at(.6, .2, .3, Math.PI / 2, 0, 0), RUBBER],
        [new THREE.TorusGeometry(.6, .24, 8, 14, Math.PI), at(0, .2, -.95, -Math.PI / 2, 0, 0), RUBBER],
        [new THREE.BoxGeometry(.36, .62, .42), at(0, .5, 1.9), 0x15181c], [new THREE.BoxGeometry(.16, .5, .2), at(0, .02, 2.0), 0x15181c], [new THREE.BoxGeometry(.3, .08, .5), at(0, .84, 1.86), 0x15181c],   // the outboard
        [new THREE.BoxGeometry(.5, .05, .42), at(0, .95, .32, -.5, 0, 0), 0x15181c],   // the wheel's cowl
        [new THREE.BoxGeometry(1.02, .12, 3.0), at(0, .06, .2), GREY], [new THREE.BoxGeometry(.52, .62, .5), at(0, .43, .45), GREY], [new THREE.BoxGeometry(.62, .3, .5), at(0, .27, 1.15), GREY],
        [new THREE.BoxGeometry(.9, .06, .5), at(0, .42, -.7), GREY], [new THREE.TorusGeometry(.2, .02, 4, 10, Math.PI), at(0, .74, .45), 0xc9d0d6],
      ]);
      for (const [x, z, yaw] of [[x0 - 1.1, y1 - 2.4, 0], [x1 + 2.6, y0 + 23.5, Math.PI]]) {
        if (!(tile(Math.floor(x), Math.floor(z)).name === 'water')) continue;
        const g = new THREE.Mesh(boat, hullPaint); g.position.set(x, -.02, z); g.rotation.y = yaw; flat.add(g);   // low in the water: never cut by the window
        const lx = x < mid ? x0 : x1 + 1;
        hullBits.push([new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(new THREE.Vector3(x, .4, z - 1.4 * Math.cos(yaw)), new THREE.Vector3((x + lx) / 2, .0, z - 2 * Math.cos(yaw)), new THREE.Vector3(lx, .5, z - 2.4 * Math.cos(yaw))), 8, .02, 4, false), null, 0xc4a575]);
        ribs.push({g, y: -.02, seed: ribs.length * 2.1});
      }
    }
    if (SETTINGS.fenders) {   // down the pier side, and one each side of the gangway gate
      const fender = (x, z) => {
        hullBits.push([new THREE.CapsuleGeometry(.15, .42, 4, 10), at(x, .42, z), 0xe6e8ea]);
        hullBits.push([new THREE.CylinderGeometry(.155, .155, .08, 10), at(x, .68, z), SETTINGS.hullColor], [new THREE.CylinderGeometry(.155, .155, .08, 10), at(x, .16, z), SETTINGS.hullColor]);
        hullBits.push([new THREE.CylinderGeometry(.014, .014, .62, 4), at(x, 1.02, z), 0xc4a575]);
      };
      for (let z = cabinTop + 2.5; z < y1; z += 3.7) if (Math.abs(z - door.y - .5) > 1.4) fender(x0 - .17, z);
      for (let z = y0 + 3.5; z < cabinTop - 1; z += 5.5) fender(x0 - .17, z);
      for (const z of [door.y - 1.1, door.y + 2.1]) fender(x0 - .17, z);
    }
    if (hullBits.length) deco.add(new THREE.Mesh(merge(hullBits), hullPaint));
    if (SETTINGS.deckLights) {   // courtesy lamps low on the bulwarks, each with a warm pool on the wet deck
      const lamps = [];
      for (let y = y0 + 2; y < cabinTop - 1; y += 3) { lamps.push([x0 + 1.0, y + .5, 1, 0]); lamps.push([x1, y + .5, -1, 0]); }
      for (let x = x0 + 3; x < x1 - 1; x += 3) lamps.push([x + .5, y0 + 1.0, 0, 1]);
      instances(new THREE.BoxGeometry(.2, .06, .2), M.glowWarm, lamps, (d, [x, z, dx, dz]) => d.position.set(x + dx * .012, .3, z + dz * .012), flat, false);
      const pg = new THREE.PlaneGeometry(1.9, 1.9); pg.rotateX(-Math.PI / 2);
      const pools = instances(pg, new THREE.MeshBasicMaterial({map: poolTex, transparent: true, opacity: .2, blending: THREE.AdditiveBlending, depthWrite: false}), lamps, (d, [x, z, dx, dz]) => d.position.set(x + dx * .7, .013, z + dz * .7), flat, false);
      pools.renderOrder = 2;
    }

    // ------------------------------------------------------------- task 176: the sky behind first person
    // A painted dome that rides on the camera: the overcast, the fjord cliffs sunk in mist, the same sky
    // the wet surfaces carry (heli.js). Only drawn for the perspective cameras, faded in with the dusk.
    let dome = null, seaRipple = null;
    if (SETTINGS.dome) {
      const TW = 2048, TH = 512, HORIZON = .6, LOW = -.12, MID = .5;
      const elOf = v => v <= HORIZON ? LOW + v / HORIZON * (MID - LOW) : MID + (v - HORIZON) / (1 - HORIZON) * (Math.PI / 2 - MID);
      const tex = canvasTex(TW, TH, (c, w, h) => {
        const img = c.createImageData(w, h), d = img.data;
        for (let i = 0; i < w; i++) {
          const az = (i + .5) / w * Math.PI * 2, tops = [0, 1, 2].map(r => SKY.ridge(az, r));
          for (let j = 0; j < h; j++) {
            const el = elOf(1 - (j + .5) / h), col = SKY.color(az, el, el > .8 ? 3 : 5, tops), k = (j * w + i) * 4;
            d[k] = col[0]; d[k + 1] = col[1]; d[k + 2] = col[2]; d[k + 3] = 255;
          }
        }
        c.putImageData(img, 0, 0);
      });
      tex.wrapS = THREE.RepeatWrapping; tex.anisotropy = 1;
      const SEG = 48, VS = [0, .1, .2, .3, .4, .5, .6, .7, .8, .9, 1], RAD = 86, pos = [], uv = [], idx = [];
      VS.forEach(v => { const el = elOf(v); for (let i = 0; i <= SEG; i++) { const az = i / SEG * Math.PI * 2; pos.push(Math.cos(az) * Math.cos(el) * RAD, Math.sin(el) * RAD, Math.sin(az) * Math.cos(el) * RAD); uv.push(i / SEG, v); } });
      for (let r = 0; r < VS.length - 1; r++) for (let i = 0; i < SEG; i++) { const a = r * (SEG + 1) + i, b = a + SEG + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
      dome = new THREE.Mesh(g, new THREE.MeshBasicMaterial({map: tex, side: THREE.DoubleSide, fog: false, transparent: true, opacity: 0, depthWrite: false}));
      dome.frustumCulled = false; dome.renderOrder = -10; dome.visible = false; dome.name = 'yacht-sky';
      dome.onBeforeRender = (r, sc, camera) => { dome.position.setFromMatrixPosition(camera.matrixWorld); dome.updateMatrixWorld(); };
      scene.add(dome);
    }
    if (island && island.sea && ENV) {
      const m = island.sea.material; m.envMap = ENV; m.combine = THREE.MixOperation; m.reflectivity = 0;
      if (visuals && visuals.ripple) { seaRipple = visuals.ripple.clone(); seaRipple.repeat.set(1400 / 9, 1400 / 9); seaRipple.needsUpdate = true; m.specularMap = seaRipple; }
    }   // the far sea carries the same sky as the near

    // ------------------------------------------------------------- the winch and the gangplank
    const winchObj = (def.objectives || []).find(o => o.sets === 'gangplank_out');
    let drum = null, lamp = null;
    if (winchObj) {
      const wx = winchObj.x + .5, wz = winchObj.y + .5;
      const g = new THREE.Group(); g.position.set(wx, 0, wz); deco.add(g);
      const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; g.add(m); return m; };
      add(new THREE.BoxGeometry(.86, .08, .7), M.steel, 0, .04, 0);
      for (const sz of [-.27, .27]) add(new THREE.BoxGeometry(.5, .62, .08), std({color: 0x2c4a6a, roughness: .5}), 0, .39, sz);
      drum = new THREE.Group(); drum.position.set(0, .5, 0); g.add(drum);
      const core = new THREE.Mesh(new THREE.CylinderGeometry(.2, .2, .46, 12), M.rope); core.rotation.x = Math.PI / 2; drum.add(core);
      for (const sz of [-.22, .22]) { const f = new THREE.Mesh(new THREE.CylinderGeometry(.27, .27, .03, 12), M.steel); f.rotation.x = Math.PI / 2; f.position.z = sz; drum.add(f); }
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(.5, .05, .05), M.brass); spoke.position.z = .25; drum.add(spoke);
      add(new THREE.BoxGeometry(.22, .95, .22), std({color: 0xd7b23c, roughness: .5}), .36, .48, .26);   // the control post, safety yellow
      add(new THREE.BoxGeometry(.24, .05, .24), M.steel, .36, .97, .26);
      lamp = add(new THREE.SphereGeometry(.07, 8, 6), new THREE.MeshBasicMaterial({color: 0xff3030}), .36, 1.06, .26);
      const lever = add(new THREE.CylinderGeometry(.02, .02, .3, 5), M.brass, .36, 1.1, .12); lever.rotation.x = -.5;
      world.addPropCollider(wx, wz, .8, .7, 1.05);   // low enough to see over (sight starts at 1.4)
    }
    const span = 2.25, plankRoot = new THREE.Group();
    plankRoot.position.set(door.x - 2.13, 0, door.y + .5); deco.add(plankRoot);
    const gangTex = canvasTex(128, 32, (c, w, h) => {
      c.fillStyle = '#8d6a45'; c.fillRect(0, 0, w, h); grain(c, 0, 0, w, h, 40, 'rgba(255,230,190,.12)', 'rgba(40,20,5,.18)');
      c.fillStyle = '#3a2a1a'; for (let x = 0; x < w; x += 14) c.fillRect(x, 0, 3, h);   // cleats
    });
    const deckBoard = new THREE.Mesh(new THREE.BoxGeometry(span, .07, .8), [M.rail, M.rail, std({map: gangTex, roughness: .8}), M.steel, M.rail, M.rail]);
    deckBoard.geometry.translate(span / 2, 0, 0); deckBoard.position.y = .06; deckBoard.castShadow = deckBoard.receiveShadow = true; plankRoot.add(deckBoard);
    const plankRopes = [];
    for (const sz of [-.37, .37]) {
      const r = new THREE.Mesh(new THREE.CylinderGeometry(.025, .025, span, 5), M.rope); r.geometry.rotateZ(Math.PI / 2); r.geometry.translate(span / 2, 0, 0);
      r.position.set(0, .82, sz); plankRoot.add(r); plankRopes.push(r);
    }
    const plankPosts = [];
    for (let k = 0; k <= 4; k++) for (const sz of [-.37, .37]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(.025, .025, .78, 6), M.brass); p.position.set(.08 + k * (span - .16) / 4, .45, sz); plankRoot.add(p); plankPosts.push(p);
    }

    // rails, now that the bow's added its own
    {
      const postGeo = new THREE.CylinderGeometry(.03, .03, 1, 6), barGeo = new THREE.BoxGeometry(1, .045, .045);
      const post = (d, [x, z, base, top]) => { d.position.set(x, (base + top) / 2, z); d.scale.set(1, top - base, 1); };
      const bar = (d, [a, b, h]) => {
        d.position.set((a[0] + b[0]) / 2, h, (a[1] + b[1]) / 2); d.rotation.y = -Math.atan2(b[1] - a[1], b[0] - a[0]); d.scale.set(Math.hypot(b[0] - a[0], b[1] - a[1]) + .04, 1, 1);
      };
      instances(postGeo, M.rail, posts, post, deco, false);
      instances(barGeo, M.rail, bars, bar, deco, false);
      if (upperPosts.length) { instances(postGeo, U.rail, upperPosts, post, upper, false); instances(barGeo, U.rail, upperBars, bar, upper, false); }
    }
    if (visuals && visuals.addOccluders) { visuals.addOccluders(deco); visuals.addOccluders(upper); }
    // Task 176: the upper decks dissolve (the window shader's own Bayer screen-door, so no transparency
    // and no second program) while Santa sneaks below them. One uniform for every material up there.
    const roofFade = {value: 0};
    {
      const seen = new Set();
      upper.traverse(o => {
        if (!o.isMesh) return;
        o.castShadow = o.receiveShadow = false;   // above everything that casts: no shadow lookups on these big faces
        for (const m of [].concat(o.material)) {
          if (seen.has(m)) continue; seen.add(m);
          const patch = m.onBeforeCompile, key = m.customProgramCacheKey;
          m.onBeforeCompile = (shader, r) => {
            if (patch) patch(shader, r);
            if (!shader.fragmentShader.includes('float threshold(')) return;   // not a window material (a solid one)
            shader.uniforms.roofFade = roofFade;
            shader.fragmentShader = 'uniform float roofFade;\n' + shader.fragmentShader.replace('seeCap = 0.0; seeRim = 0.0;',
              'seeCap = 0.0; seeRim = 0.0;\n          if (roofFade > 0.0 && threshold(gl_FragCoord.xy + 2.0) <= roofFade) discard;');
          };
          m.customProgramCacheKey = () => (key ? key.call(m) : '') + '+roof';
          m.needsUpdate = true;
        }
      });
    }

    // Task 176: the yacht stands still, so its scenery skips the per-frame matrix update (the few
    // things that move, the plank, the winch drum, the radar, the tenders, keep theirs).
    {
      const moving = new Set([plankRoot, drum, radar, ...ribs.map(r => r.g)].filter(Boolean));
      const still = o => { if (moving.has(o)) return; o.updateMatrix(); o.matrixAutoUpdate = false; for (const c of o.children) still(c); };
      root.updateMatrixWorld(true);
      for (const g of [deco, flat, upper]) for (const c of g.children) still(c);
    }

    // ------------------------------------------------------------- per frame
    let plank = flags.has('gangplank_out') ? 1 : 0, running = false, t = 0;
    function onFlag(name) {
      if (name !== 'gangplank_out') return;
      running = true; plank = 0;
      if (sfx && sfx.gangplank) sfx.gangplank();
    }
    const ease = k => 1 - Math.pow(1 - k, 3);
    function update(dt, holding) {
      t += dt;
      if (sconceLight) {
        const near = player && player.x >= x0 - 14;
        sconceLight.intensity = near ? SETTINGS.lamp : 0;
        if (near) {
          let nearest = Infinity;
          for (const {light: [x, y, z]} of sconceAt) {
            const distance = (x - player.x) ** 2 + (z - player.y) ** 2;
            if (distance < nearest) {
              nearest = distance;
              sconceLight.position.set(x, y, z);
            }
          }
        }
      }
      const out = flags.has('gangplank_out');
      if (running && out) { plank = Math.min(1, plank + dt / SETTINGS.plankTime); if (plank >= 1) { running = false; if (window.FX) FX.spawn('burst', {x: door.x + .1, y: .2, z: door.y + .5}, {size: .5, colors: ['white', 'gold']}); } }
      else { running = false; plank = out ? 1 : 0; }   // a checkpoint restore: no replay
      const k = ease(plank);
      plankRoot.visible = plank > 0;
      plankRoot.scale.x = Math.max(.001, k);
      plankRoot.rotation.z = running ? (1 - k) * .09 : 0;   // tips up as it runs, drops level on the hull
      for (const p of plankPosts) p.scale.set(1 / Math.max(.05, k), 1, 1);
      if (drum) drum.rotation.z -= dt * (running ? 9 : holding && /GANGPLANK/.test(holding.text || '') ? 2.5 : 0);
      if (lamp) lamp.material.color.set(out ? 0x30ff6a : flags.has(winchObj.after || '') && t % 1 < .5 ? 0xff3030 : 0x5a1010);
      if (radar) radar.rotation.y += dt * 2.2;
      if (strobe) strobe.visible = t % 2.4 < .08;
      if (tubWater) tubWater.material.emissiveIntensity = .75 + .2 * Math.sin(t * 1.7);
      board();
      look(dt);
    }
    // Playtest 7: boarding. Walking up the run-out plank toward door L opens it ahead of him, so he doesn't stop dead
    // on the plank against a closed door (the lock is the plank itself: passDoor refuses while it is still locked).
    const yachtDoor = [...world.doors.values()].find(d => d.x === door.x && d.y === door.y) || null;
    function board() {
      if (!yachtDoor || yachtDoor.open || plank < 1 || running || getMode() !== 'sneak' || !player) return;
      const ahead = door.x - player.x, off = Math.abs(player.y - door.y - .5);
      if (ahead < -.2 || ahead > SETTINGS.boardOpen || off > .9 || Math.cos(player.angle) < .25) return;
      world.passDoor(door.x, door.y, {from: player});   // world.updateDoors swings it open
    }

    // ------------------------------------------------------------- task 176, per frame: the look only
    let duskK = 0, lastNow = performance.now(), wasFinale = false, compiled = false, roofK = 0, roofRaw = 0;
    const smooth = (a, b, v) => { const k = Math.max(0, Math.min(1, (v - a) / (b - a))); return k * k * (3 - 2 * k); };
    const seaNight = island && island.sea ? island.sea.material.color.clone() : null;
    function look(dt) {
      const now = performance.now(), real = Math.min(.05, (now - lastNow) / 1000); lastNow = now;
      const P3 = window.Port3D, mode = getMode(), showing = !!(P3 && P3.ending && P3.ending.showing), dropping = !!(P3 && P3.drop && P3.drop.active);
      const fp = mode === 'finale' || showing;   // the perspective cameras
      // shaders, once: everything in the scene compiled now rather than at the first look at it
      if (!compiled && P3 && SETTINGS.precompile && renderer && renderer.compile) { compiled = true; try { renderer.compile(scene, P3.camera); } catch (e) { console.warn('yacht: precompile skipped', e); } }
      // the dusk: nearer the yacht, lighter; all of it in first person
      if (player) {
        const D = SETTINGS.dusk, want = dropping ? 0 : fp ? 1 : smooth(D.from, D.to, player.x) * D.sneak;
        duskK += Math.max(-D.rate * real, Math.min(D.rate * real, want - duskK));
        if (visuals && visuals.dusk) visuals.dusk(duskK, fp ? duskK : 0);
        const w = world.materials.water, sea = island && island.sea && island.sea.material;
        if (sea && w) { sea.color.copy(seaNight).lerp(w.color, duskK); sea.reflectivity = w.reflectivity || 0; sea.emissive.copy(w.emissive); sea.emissiveIntensity = w.emissiveIntensity * duskK; }
        if (dome) { dome.visible = fp && duskK > .02; dome.material.opacity = duskK; }
        if (seaRipple && visuals.ripple) seaRipple.offset.copy(visuals.ripple.offset);
        // the upper decks: off while he sneaks below them
        if (upper.children.length) {
          // playtest 7: a soft target (how far inside the cabins he is, eased over roofSoft tiles), chased smoothly, so
          // the decks melt away as he steps aboard instead of snapping at the line
          const inside = Math.min(player.x - x0, x1 + 1 - player.x, player.y - cabinTop, y1 + 1 - player.y);
          const want = mode === 'sneak' && !showing && !dropping ? smooth(-.15, SETTINGS.roofSoft, inside) : 0;
          roofRaw += (want - roofRaw) * (1 - Math.exp(-real / Math.max(.01, SETTINGS.roofFade * .5)));
          if (Math.abs(want - roofRaw) < .002) roofRaw = want;
          roofK = roofRaw * roofRaw * (3 - 2 * roofRaw);
          roofFade.value = roofK; upper.visible = roofK < .999;
        }
        // the rain comes on again for the sun deck (fx/rain.js: one storm at a time), and keeps coming
        const inDoom = !!(P3 && P3.doom && P3.doom.active);   // playtest 7: not over a doom room's fight (its own arena)
        if (SETTINGS.rain && window.FX && FX.has && FX.has('rain') && mode === 'finale' && !showing && !inDoom && dt > 0) {
          if (!wasFinale || (FX.SETTINGS.rain && FX.SETTINGS.rain.intensity < .35)) FX.spawn('rain', {x: player.x, y: 0, z: player.y}, {ambient: def.ambient});
        }
        wasFinale = mode === 'finale';
      }
      // the helicopter on the pad: parked, starting up, away
      if (heli) {
        const H = SETTINGS.heli, phase = P3 && P3.boss ? P3.boss.phase : 1, gone = flags.has(H.until) || flags.has('boss_down') || phase !== 1;
        if (!gone) {
          if (fly.state !== 'parked') Object.assign(fly, {state: 'parked', t: 0, spin: 0, v: 0, x: padAt.x, z: padAt.z, yaw: H.yaw});
          const starting = !!(P3 && P3.waves && P3.waves.live && P3.waves.stage === 1);   // the fight below the pad: the pilot starts her up
          fly.spin += ((starting ? H.idle : 0) - fly.spin) * Math.min(1, dt * .45);
          if (mode === 'finale' && dt > 0) fly.seen = true;
          heli.root.visible = true; heli.root.position.set(padAt.x, .012, padAt.z); heli.root.rotation.set(0, H.yaw, 0);
        } else if (fly.state === 'parked') { fly.state = fly.seen ? 'up' : 'away'; fly.t = 0; }
        if (fly.state === 'up') {   // lift, turn out over the rail, nose down and away
          fly.t += dt; const k = fly.t;
          fly.spin += (1 - fly.spin) * Math.min(1, dt * 3.5);
          const turn = smooth(.5, 3.2, k), goal = .38, yaw = H.yaw + (goal - H.yaw) * turn;
          fly.v = Math.max(0, k - 1.5) * 4.2;
          fly.x += Math.cos(yaw) * fly.v * dt; fly.z -= Math.sin(yaw) * fly.v * dt;
          heli.root.position.set(fly.x, .012 + Math.min(26, 1.5 * Math.pow(Math.max(0, k - .35), 2)), fly.z);
          heli.root.rotation.set(0, yaw, -.2 * smooth(1.5, 3, k));
          if (k > H.climb) { fly.state = 'away'; }
        }
        if (fly.state === 'away') heli.root.visible = false;
        heli.update(dt, fly.spin);
        if (padLamp) {   // the rim: steady green; amber and flashing once the rotor's turning
          const live = fly.spin > .06 && fly.state !== 'away', on = !live || t % .5 < .28;
          padLamp.color.set(live ? 0xffb030 : 0x58ffa0); padGlow.color.copy(padLamp.color); padGlow.opacity = on ? .5 : .12;
        }
      }
      for (const r of ribs) { r.g.position.y = r.y + Math.sin(t * 1.1 + r.seed) * .035; r.g.rotation.z = Math.sin(t * .8 + r.seed) * .04; r.g.rotation.x = Math.sin(t * .6 + r.seed * 2) * .02; }
      if (sternGlow) sternGlow.material.opacity = .42 + .1 * Math.sin(t * .9);
    }
    return {root, update, onFlag, lights, settings: SETTINGS, bounds: {x0, x1, y0, y1, cabinTop}, upper, heli, fly,
      get dusk() { return duskK; }, get roof() { return roofK; },
      get plank() { return plank; }, get running() { return running; }};
  }
  return {create, SETTINGS};
}());
