// Task 191: the minimap (Jamie, 2026-11-12: "a map that loads with your experience of the level, a
// map that grows in a corner ... so players can see where they're going, because the level is dark
// now and it's difficult to negotiate").
//
// A fog-of-war map on its own small canvas in the HUD. It starts as a small box round Santa and
// grows as he explores: the frame is the bounding box of what he has seen, up to a largest size,
// and from there it follows him.
//
//   Reveal   a tile is inked in once Santa has had line of sight to it inside what he can see:
//            in the blackout the RUDOLF glow (visuals' blackout radius; lamp off, almost nothing),
//            otherwise the see-through window radius; in first person a cone ahead of him as well.
//            Walls, crates and doors are inked with the floor beside them. Kept for the floor.
//   Drawn    walls, floors (concrete, dock, deck, puddles), water, doors (gold; red while locked;
//            dim once open), save chimneys (the save bags: task 189 renames them, so 'chimney'
//            here), objectives once found (until they're done), Santa as an arrow, his breadcrumb trail, and guards
//            only while he can see them (they fade out after).
//   Feel     new tiles ink in outward from Santa over half a second; the first tile of a room he
//            has never seen gives a faint ping and a flash of the frame.
//   Saved    with the save: every time the sack's checkpoint changes (a chimney, a level
//            checkpoint, a won deck fight) the map is written beside the save, under
//            Saves.SAVE_KEY + '.map', stamped with that save's savedAt. A rebirth keeps the map in
//            memory; L (load the browser save) brings the stored one back; a new game starts empty.
//   Keys     M: small / large / off (remembered). #map=off|small|large, #mapcorner=tl|tr|br.
//            OFF until M is pressed (2026-11-26: a clean screen first). It still inks in while it is off, so the
//            first M shows everything he has walked. The first press is the small corner map; large is the next.
//
// Presentation only: tile reads, world.lineOfSight and guard positions (read only). Nothing here
// writes to the level, the guards or the save. Reveal and drawing run at SETTINGS.hz (10 Hz), not
// every frame; `stats` counts the time spent (the self-test holds it under 3% of the frame).
//
// Wiring (index.html): the script tag, PortMinimap.create(...) and minimap.update(dt) in the frame.
// The instance is PortMinimap.instance (Port3D is rebuilt every frame; this is not in it).
window.PortMinimap = (function () {
  'use strict';
  const SETTINGS = {
    // Where it sits. Picked by rule (audit() below, run in the dark pier, on the yacht deck and in
    // the first-person finale): never over the health portrait or the exposure bar, never in the
    // aim reticle lane; then the fewest other HUD items touched, upper corners first (Jamie:
    // "upper left or right"). top-right wins: see TASKS.md 191.
    corner: 'top-right',
    size: 'off',                   // 'small' | 'large' | 'off': how it starts. Off: M brings up the small corner map
    px: {small: 2, large: 3},      // canvas pixels a tile (Luke's chunky pixels: the canvas is shown at `zoom` x, nearest neighbour)
    zoom: 450,                     // preferred whole zoom steps by game height, limited by the available HUD space
    hz: 10,                        // reveal and redraw rate
    litRadius: 1, darkRadius: 1,   // x the window radius / the glow radius
    fpRange: 8, fpHalf: 50 * Math.PI / 180,   // first person: the cone he looks down, tiles and half-angle
    guardLit: 8, guardFP: 12, guardFade: 1.5, // how far a guard counts as seen in the light / in first person; s to fade
    ink: .5, ripple: .06,          // s for a tile to ink in; s of delay a tile out from Santa
    pad: 2, snap: 4, min: [28, 18],   // the frame, in tiles: margin round what's seen, growth step, smallest
    max: {small: [60, 34], large: [72, 32]},   // and largest: past that it stops growing and follows Santa (sized to stay above the reticle lane)
    trail: 400,                    // breadcrumbs kept (one a tile)
    room: 8,                       // tiles: a smaller pocket is not a room (no ping)
    pingGap: .6, pingVol: .035,
    margin: 20, top: 70, bottom: 44,   // CSS px: the HUD's side margin; under #state / #exposure / #info; over #ammo
    prefKey: 'we_map_v2',          // v2: off by default (a 'small' kept under the old key was only ever the old default)
  };
  const CORNERS = {tl: 'top-left', tr: 'top-right', br: 'bottom-right', 'top-left': 'top-left', 'top-right': 'top-right', 'bottom-right': 'bottom-right'};
  const SIZES = ['small', 'large', 'off'];
  // What each thing is drawn in: the nearest colour in Luke's palette (SpritePack.palette) to these.
  const INK = {
    stone: 0x9a9da3, wood: 0xa78c73, crate: 0xb77a54, barrel: 0x963f2e,
    floor: 0x3d414d, dock: 0x673d2b, deck: 0x745947, puddle: 0x35607f, water: 0x124558, exit: 0x5fd27a,
    door: 0xf4c34f, locked: 0xff3b2e, open: 0x5b554a,
    wet: 0xfff8ec,                 // a tile as it inks in
    chimney: 0x5fd27a, chimneyLit: 0xa6f0b4, objective: 0xf4c34f, objectiveLit: 0xffe2ae,
    doomDoor: 0xe62e53, doomCleared: 0x48e79a,
    santa: 0xfff8ec, santaLit: 0xffe2ae, crumb: 0xffc878, guard: 0xff5a4a, dog: 0xffa848, down: 0x767a84, outline: 0x05070c,
  };

  const params = () => { const q = new URLSearchParams(location.search), h = new URLSearchParams(location.hash.slice(1)); return n => q.get(n) ?? h.get(n); };
  const hexOf = n => '#' + n.toString(16).padStart(6, '0');
  const b64 = bytes => { let s = ''; for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]); return btoa(s); };
  const unb64 = text => { const s = atob(text), out = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i); return out; };
  // An arrow pointing along `angle`, rasterised into an n x n grid of 0 / 1.
  function arrowBits(n, angle) {
    const r = n / 2, c = Math.cos(angle), s = Math.sin(angle);
    const pts = [[r, 0], [-r * .8, -r * .78], [-r * .35, 0], [-r * .8, r * .78]].map(([x, y]) => [x * c - y * s, x * s + y * c]);
    const inTri = (px, py, a, b, d) => {
      const e = (p, q) => (px - q[0]) * (p[1] - q[1]) - (p[0] - q[0]) * (py - q[1]);
      const d1 = e(a, b), d2 = e(b, d), d3 = e(d, a);
      return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0));
    };
    const rows = [];
    for (let j = 0; j < n; j++) { const row = []; for (let i = 0; i < n; i++) {
      const x = i + .5 - r, y = j + .5 - r;
      row.push(inTri(x, y, pts[0], pts[1], pts[2]) || inTri(x, y, pts[0], pts[2], pts[3]) ? 1 : 0);
    } rows.push(row); }
    return rows;
  }

  function create(opts = {}) {
    const S = SETTINGS, {def, level, world, player, flags} = opts;
    const W = level.width, H = level.height, N = W * H;
    const param = params();
    const getMode = opts.getMode || (() => 'sneak');
    const viewOf = opts.view || (() => getMode() === 'finale' ? 'firstperson' : 'overhead');

    // ---- colours: Luke's palette
    const pal = (window.SpritePack && SpritePack.palette) || [];
    const nearest = hex => {
      const r = hex >> 16 & 255, g = hex >> 8 & 255, b = hex & 255;
      let best = hex, bd = Infinity;
      for (const p of pal) { const d = ((p >> 16 & 255) - r) ** 2 + ((p >> 8 & 255) - g) ** 2 + ((p & 255) - b) ** 2; if (d < bd) { bd = d; best = p; } }
      return best;
    };
    const C = {}, CSS = {};
    for (const [k, v] of Object.entries(INK)) { C[k] = nearest(v); CSS[k] = hexOf(C[k]); }

    // ---- the level, read once
    const key = (x, y) => y * W + x;
    const yachtX = (def.locks || []).find(l => l.needs === 'gangplank_out' || l.needs === 'mast_cut')?.x ?? Infinity;   // world.js's rule for the deck planks
    const doorAt = (x, y) => world.doors && world.doors.get(key(x, y));
    const lockedAt = (x, y) => (def.locks || []).some(k => k.x === x && k.y === y && k.needs && !flags.has(k.needs)) ||
      !!(world.codeAt && world.codeAt(x, y) && !world.snapshotCodes().includes(world.codeAt(x, y).id));
    // Stops his eye: walls, crates, barrels and shut doors. Water is 'solid' to walk on but he sees across it.
    const blocks = (x, y) => { const t = level.tileAt(x, y); return t.solid && t.name !== 'water' && !(t.door && doorAt(x, y) && doorAt(x, y).open); };
    function inkOf(x, y) {
      const t = level.tileAt(x, y);
      if (t.door) return lockedAt(x, y) ? C.locked : doorAt(x, y) && doorAt(x, y).open ? C.open : C.door;
      if (t.name === 'water') return C.water;
      if (t.solid) return C[t.name] ?? C.stone;
      if (t.exit) return C.exit;
      if (t.name === 'dock' || t.name === 'start') return C.dock;
      if (t.name === 'puddle') return C.puddle;
      return x >= yachtX ? C.deck : C.floor;
    }
    // Rooms: floor joined 4-ways; doors and walls part them. A pocket under S.room tiles is no room.
    const roomOf = new Int32Array(N).fill(-1), roomSize = [];
    for (let i = 0; i < N; i++) {
      if (roomOf[i] !== -1 || level.tileAt(i % W, (i - i % W) / W).solid) continue;
      const id = roomSize.length, queue = [i]; roomOf[i] = id;
      for (let q = 0; q < queue.length; q++) {
        const c = queue[q], cx = c % W, cy = (c - cx) / W;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = cx + dx, ny = cy + dy, n = ny * W + nx;
          if (nx < 0 || ny < 0 || nx >= W || ny >= H || roomOf[n] !== -1 || level.tileAt(nx, ny).solid) continue;
          roomOf[n] = id; queue.push(n);
        }
      }
      roomSize.push(queue.length);
    }
    // Tiles whose ink can change: doors (shut, locked, open), the gangplank's cells, fuel barrels.
    const dynamic = [];
    for (let i = 0; i < N; i++) { const t = level.tileAt(i % W, (i - i % W) / W); if (t.door || t.barrel) dynamic.push(i); }
    for (const b of def.bridges || []) for (const [x, y] of b.cells) dynamic.push(key(x, y));
    const chimneys = (def.saveChimneys || def.saveBags || []).map(b => ({id: b.id, x: b.x, y: b.y}));
    const objectives = (def.objectives || []).map(o => {
      const at = o.x != null ? o : o.marker || null;
      return at ? {o, x: at.x, y: at.y} : null;
    }).filter(Boolean);
    const objDone = o => (o.sets && flags.has(o.sets)) || (o.done && (flags.has(o.done) || (opts.triggered && opts.triggered.has(o.done))));

    // ---- the map itself
    const seen = new Uint8Array(N), born = new Float32Array(N);
    let count = 0, box = null;                 // box: [x0, y0, x1, y1] of what's seen, inclusive
    let inking = [], trail = [], rooms = new Set(), guardsSeen = new Map();
    let clock = 0, acc = 0, quiet = true, lastPing = -9, flash = 0, lastTrail = -1;
    const stats = {ticks: 0, draws: 0, ms: 0, los: 0, pings: 0, revealed: 0};
    // The base layer: one pixel a tile, redrawn only where a tile changed.
    const base = document.createElement('canvas'); base.width = W; base.height = H;
    const bctx = base.getContext('2d'), img = bctx.createImageData(W, H);
    let baseDirty = true;
    function setPixel(i, color, alpha = 255) {
      const o = i * 4, d = img.data;
      if (d[o] === (color >> 16 & 255) && d[o + 1] === (color >> 8 & 255) && d[o + 2] === (color & 255) && d[o + 3] === alpha) return;
      d[o] = color >> 16 & 255; d[o + 1] = color >> 8 & 255; d[o + 2] = color & 255; d[o + 3] = alpha; baseDirty = true;
    }
    function grow(x, y) {
      if (!box) box = [x, y, x, y];
      else { if (x < box[0]) box[0] = x; if (y < box[1]) box[1] = y; if (x > box[2]) box[2] = x; if (y > box[3]) box[3] = y; }
    }
    // Ink one tile. delay < 0: at once (a load); otherwise it inks in after `delay` s.
    function mark(x, y, delay) {
      const i = key(x, y);
      if (seen[i]) return false;
      seen[i] = 1; count++; stats.revealed++; grow(x, y);
      if (delay < 0) { born[i] = -1e6; setPixel(i, inkOf(x, y)); }
      else { born[i] = clock + delay; inking.push(i); }
      return true;
    }
    function reveal(x, y, delay) {
      if (x < 0 || y < 0 || x >= W || y >= H || !mark(x, y, delay)) return;
      const room = roomOf[key(x, y)];
      if (room >= 0 && !rooms.has(room)) {   // a room he has never seen
        rooms.add(room);
        if (!quiet && delay >= 0 && roomSize[room] >= S.room && clock - lastPing >= S.pingGap) { lastPing = clock; flash = .35; stats.pings++; ping(); }
      }
      // the walls, crates and doors round a seen floor tile are seen with it
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx, ny = y + dy;
        if ((dx || dy) && nx >= 0 && ny >= 0 && nx < W && ny < H && !seen[key(nx, ny)] && blocks(nx, ny)) mark(nx, ny, delay < 0 ? -1 : delay + S.ripple);
      }
    }
    // What he can see now: {r, cone} in tiles.
    function sight() {
      const view = viewOf(), dark = opts.visuals && opts.visuals.blackout;
      const windowR = opts.visuals ? opts.visuals.settings.windowRadius : 2.5;
      if (dark && dark.amount > .5) return {r: dark.radius * S.darkRadius, cone: 0, dark: true};
      return {r: windowR * S.litRadius, cone: view === 'firstperson' ? S.fpRange : 0, dark: false};
    }
    const angleDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
    function look() {
      const {r, cone, dark} = sight(), px = player.x, py = player.y, reach = Math.max(r, cone);
      const hx = Math.floor(px), hy = Math.floor(py);
      if (hx >= 0 && hy >= 0 && hx < W && hy < H && !blocks(hx, hy)) reveal(hx, hy, 0);   // where he stands
      for (let y = Math.max(0, Math.floor(py - reach)); y <= Math.min(H - 1, Math.floor(py + reach)); y++)
        for (let x = Math.max(0, Math.floor(px - reach)); x <= Math.min(W - 1, Math.floor(px + reach)); x++) {
          if (seen[key(x, y)] || blocks(x, y)) continue;
          const cx = x + .5, cy = y + .5, d = Math.hypot(cx - px, cy - py);
          if (!(d <= r + .2 || (cone && d <= cone && Math.abs(angleDiff(Math.atan2(cy - py, cx - px), player.angle)) <= S.fpHalf))) continue;
          // its centre, or failing that the part of it nearest him (a tile half behind a corner)
          stats.los++;
          let ok = world.lineOfSight(px, py, cx, cy);
          if (!ok && d > .01) { stats.los++; ok = world.lineOfSight(px, py, cx + (px - cx) / d * .3, cy + (py - cy) / d * .3); }
          if (ok) reveal(x, y, d * S.ripple);
        }
      // guards: only the ones he can see right now
      const range = dark ? r : cone ? S.guardFP : S.guardLit;
      for (const g of (window.Stealth && Stealth.guards) || []) {
        if (g.state === 'dead' || g.bagged || g.offstage) { guardsSeen.delete(g); continue; }
        const d = Math.hypot(g.x - px, g.y - py);
        if (d > range || (cone && d > r && Math.abs(angleDiff(Math.atan2(g.y - py, g.x - px), player.angle)) > S.fpHalf * 1.2)) continue;
        stats.los++;
        if (world.lineOfSight(px, py, g.x, g.y)) guardsSeen.set(g, {x: g.x, y: g.y, t: clock, dog: g.type === 'dog', down: g.state === 'ko'});
      }
      for (const [g, v] of guardsSeen) if (clock - v.t > S.guardFade) guardsSeen.delete(g);
      // breadcrumbs: one a tile; a jump (a hatch, a respawn) breaks the line
      const here = key(hx, hy);
      if (here !== lastTrail && hx >= 0 && hy >= 0 && hx < W && hy < H) {
        if (lastTrail >= 0 && Math.hypot(lastTrail % W - hx, Math.floor(lastTrail / W) - hy) > 2.5) trail.push(-1);
        trail.push(here); lastTrail = here;
        if (trail.length > S.trail) trail.splice(0, trail.length - S.trail);
      }
      quiet = false;
    }

    // ---- the ping: a faint high blip, its own (sound.js has no master volume to join)
    let actx = null;
    function ping() {
      if (opts.mute) return;
      try {
        actx = actx || new (window.AudioContext || window.webkitAudioContext)();
        if (actx.state === 'suspended') actx.resume();
        const t = actx.currentTime, o = actx.createOscillator(), g = actx.createGain();
        o.type = 'sine'; o.frequency.setValueAtTime(1568, t); o.frequency.exponentialRampToValueAtTime(2093, t + .09);
        g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(S.pingVol, t + .012); g.gain.exponentialRampToValueAtTime(.0001, t + .24);
        o.connect(g).connect(actx.destination); o.start(t); o.stop(t + .26);
      } catch (e) { /* no audio: the frame still flashes */ }
    }

    // ---- the canvas in the HUD
    const host = opts.host === null ? null : opts.host || document.querySelector('#hud');
    const frame = document.createElement('div'); frame.id = 'minimap';
    frame.style.cssText = 'position:absolute;display:none;line-height:0;pointer-events:none';
    const canvas = document.createElement('canvas'); canvas.id = 'minimap-canvas'; canvas.width = canvas.height = 2;
    canvas.style.cssText = 'display:block;box-sizing:content-box;border:2px solid #e6cc91;background:rgba(7,13,21,.78);box-shadow:1px 2px #080a10;image-rendering:pixelated';
    const caption = document.createElement('div');
    caption.style.cssText = 'margin-top:4px;font:10px/1 monospace;letter-spacing:.15em;color:#e6cc91;text-shadow:1px 1px #080a10';
    caption.textContent = 'M · MAP';
    frame.append(canvas, caption);
    if (host) host.appendChild(frame);
    const ctx = canvas.getContext('2d');
    const BORDER = 2, CAPTION = 14;
    // A pad has no M: no caption on one, and no room kept for it (the map sits that much tighter to what is under it).
    const padOn = () => !!(window.PortGamepad && PortGamepad.enabled);
    const capH = () => (padOn() ? 0 : CAPTION);

    let pref = {};
    try { pref = JSON.parse(localStorage.getItem(S.prefKey)) || {}; } catch (e) { pref = {}; }
    let size = SIZES.includes(param('map')) ? param('map') : SIZES.includes(pref.size) ? pref.size : S.size;
    let corner = CORNERS[param('mapcorner')] || S.corner;
    let view = {x: 0, y: 0, w: S.min[0], h: S.min[1]}, zoom = 1, placed = '', shown = false, placeAt = 0;

    // The frame, in tiles: what's seen plus a margin, grown in steps, never smaller than S.min; past
    // S.max it stops growing and follows Santa.
    function frameTiles() {
      const b = box || [Math.floor(player.x), Math.floor(player.y), Math.floor(player.x), Math.floor(player.y)];
      const span = (lo, hi, min, max, limit, at) => {
        let a = Math.floor((lo - S.pad) / S.snap) * S.snap, z = Math.ceil((hi + 1 + S.pad) / S.snap) * S.snap;
        if (z - a < min) { const mid = (lo + hi + 1) / 2; a = Math.round(mid - min / 2); z = a + min; }
        if (z - a > max) { a = Math.round(at - max / 2); a = Math.max(lo - S.pad, Math.min(hi + 1 + S.pad - max, a)); z = a + max; }
        if (z - a >= limit) return [0, limit];
        if (a < 0) { z -= a; a = 0; } if (z > limit) { a -= z - limit; z = limit; }
        return [Math.max(0, a), Math.min(limit, z)];
      };
      const cap = S.max[size] || S.max.small;
      const [x0, x1] = span(b[0], b[2], Math.min(S.min[0], W), cap[0], W, player.x), [y0, y1] = span(b[1], b[3], Math.min(S.min[1], H), cap[1], H, player.y);
      view = {x: x0, y: y0, w: x1 - x0, h: y1 - y0};
    }

    // ---- placement: where a w x h (CSS px, with the border and the caption) map sits in each corner
    const rectOf = el => { if (!el) return null; const r = el.getBoundingClientRect(); return r.width && r.height ? {x: r.left, y: r.top, w: r.width, h: r.height} : null; };
    const hits = (a, b) => !!a && !!b && a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
    const gameRect = () => rectOf(opts.canvas || document.querySelector('#game')) || {x: 0, y: 0, w: innerWidth, h: innerHeight};
    function rectFor(where, w, h) {
      const hud = rectOf(host) || {x: 0, y: 0, w: innerWidth, h: innerHeight}, game = gameRect();
      let x, y;
      if (where === 'top-left') { const help = rectOf(document.querySelector('#help')); x = hud.x + S.margin; y = help ? help.y + help.h + 8 : hud.y + 48; }
      else if (where === 'bottom-right') {
        // first person: over the status bar and its key strip (fps.js: the bottom 16%, and a strip 1.25 x fs tall)
        const bar = viewOf() === 'firstperson' ? (hud.y + hud.h - (game.y + game.h)) + game.h * (.16 + 1.25 * 32 / 900) + 10 : S.bottom;
        x = hud.x + hud.w - S.margin - w; y = hud.y + hud.h - bar - h;
      } else { x = hud.x + hud.w - S.margin - w; y = hud.y + S.top; }
      const r = {x, y, w, h};
      // a narrow window: never over the health portrait and its bar; drop under them
      const hp = rectOf(document.querySelector('#hp'));
      if (where !== 'bottom-right' && hits(r, hp)) r.y = hp.y + hp.h + 8;
      return r;
    }
    function place(force) {
      if (!host || !shown) return;
      caption.style.display = padOn() ? 'none' : '';
      const w = canvas.width * zoom + BORDER * 2, h = canvas.height * zoom + BORDER * 2 + capH();
      const sig = [corner, w, h, innerWidth, innerHeight, viewOf(), getMode()].join();
      if (!force && sig === placed && clock < placeAt) return;
      placed = sig; placeAt = clock + 1;   // and once a second anyway: the help card changes height as moves are earned
      const hud = rectOf(host); if (!hud) return;
      const r = rectFor(corner, w, h);
      frame.style.left = Math.round(r.x - hud.x) + 'px'; frame.style.top = Math.round(r.y - hud.y) + 'px';
      caption.style.textAlign = corner === 'top-left' ? 'left' : 'right';
    }
    // The placement rule, for one corner or all three, with the map at its current size (or `full`:
    // as large as this floor can make it). hard: what it must never cover; soft: other HUD items.
    function audit(full) {
      const game = gameRect(), fp = viewOf() === 'firstperson';
      const px = S.px[size] || S.px.small, cap = S.max[size] || S.max.small;
      const w = (full ? Math.min(W, cap[0]) * px : canvas.width) * zoom + BORDER * 2, h = (full ? Math.min(H, cap[1]) * px : canvas.height) * zoom + BORDER * 2 + capH();
      const ex = document.querySelector('#exposure');
      let exposure = rectOf(ex);
      if (ex && !exposure) { const was = ex.style.display; ex.style.display = 'block'; exposure = rectOf(ex); ex.style.display = was; }   // it only shows while he's lit
      const hard = {
        portrait: rectOf(document.querySelector('#hp')),
        exposure,
        // the aim reticle lane: the band the first-person crosshair sits in (fps.js: 44% down), side to
        // side, and the column under and over it, down to the status bar
        'reticle row': {x: game.x, y: game.y + game.h * .32, w: game.w, h: game.h * .24},
        'reticle column': {x: game.x + game.w * .4, y: game.y, w: game.w * .2, h: game.h * .84},
      };
      const soft = {};
      for (const id of ['title', 'state', 'info', 'help', 'objective', 'ammo', 'notice']) soft[id] = rectOf(document.querySelector('#' + id));
      if (fp) {
        soft['status bar'] = {x: game.x, y: game.y + game.h * (.84 - 1.25 * 32 / 900), w: game.w, h: game.h * (.16 + 1.25 * 32 / 900)};
        soft['santa cam'] = {x: game.x, y: game.y + game.h * .52, w: game.w * .2, h: game.h * .28};   // flourish.js, over the bar's left end
      }
      const out = {};
      for (const where of ['top-right', 'top-left', 'bottom-right']) {
        const r = rectFor(where, w, h);
        out[where] = {rect: r, hard: Object.keys(hard).filter(k => hits(r, hard[k])), soft: Object.keys(soft).filter(k => hits(r, soft[k]))};
      }
      return out;
    }

    // ---- drawing
    const arrows = {};
    function arrow(n, angle) {
      const dir = ((Math.round(angle / (Math.PI / 8)) % 16) + 16) % 16, id = n + ':' + dir;
      return arrows[id] || (arrows[id] = arrowBits(n, dir * Math.PI / 8));
    }
    // A bitmap with a dark outline, centred on (cx, cy), each cell u px.
    function stamp(rows, cx, cy, u, color) {
      const n = rows.length, m = rows[0].length, x0 = Math.round(cx - m * u / 2), y0 = Math.round(cy - n * u / 2);
      ctx.fillStyle = CSS.outline;
      for (let j = 0; j < n; j++) for (let i = 0; i < m; i++) if (rows[j][i]) ctx.fillRect(x0 + i * u - 1, y0 + j * u - 1, u + 2, u + 2);
      ctx.fillStyle = color;
      for (let j = 0; j < n; j++) for (let i = 0; i < m; i++) if (rows[j][i]) ctx.fillRect(x0 + i * u, y0 + j * u, u, u);
    }
    const DOT = [[1, 1], [1, 1]], BLOCK = [[1, 1, 1], [1, 1, 1], [1, 1, 1]], PLUS = [[0, 1, 0], [1, 1, 1], [0, 1, 0]];
    const mix = (a, b, k) => ((a >> 16 & 255) + ((b >> 16 & 255) - (a >> 16 & 255)) * k) << 16 | ((a >> 8 & 255) + ((b >> 8 & 255) - (a >> 8 & 255)) * k) << 8 | ((a & 255) + ((b & 255) - (a & 255)) * k);
    function stepInk() {
      // tiles inking in: nothing, then wet (pale), then drying to their own colour
      let live = 0;
      for (let n = 0; n < inking.length; n++) {
        const i = inking[n], k = (clock - born[i]) / S.ink, x = i % W, y = (i - x) / W;
        if (k >= 1) { setPixel(i, inkOf(x, y)); continue; }
        if (k < 0) setPixel(i, 0, 0);
        else setPixel(i, k < .34 ? C.wet : mix(C.wet, inkOf(x, y), k < .67 ? .5 : .8));
        inking[live++] = i;
      }
      inking.length = live;
      for (const i of dynamic) if (seen[i] && clock - born[i] >= S.ink) setPixel(i, inkOf(i % W, (i - i % W) / W));
    }
    function draw() {
      const px = S.px[size], u = Math.max(1, px - 1);
      frameTiles();
      const game = gameRect(), large = size === 'large';
      const [maxW, maxH] = S.max[size];
      const fit = Math.min((game.w * (large ? .26 : .16) - BORDER * 2) / (Math.min(W, maxW) * px),
        (game.h * (large ? .32 : .20) - BORDER * 2 - capH()) / (Math.min(H, maxH) * px));
      const nextZoom = Math.max(.01, Math.min(large ? 3 : 2, Math.max(2, Math.round(game.h / S.zoom)), fit >= 1 ? Math.floor(fit) : fit));
      const cw = view.w * px, ch = view.h * px;
      if (canvas.width !== cw || canvas.height !== ch || zoom !== nextZoom) {
        zoom = nextZoom;
        canvas.width = cw; canvas.height = ch;
        canvas.style.width = cw * zoom + 'px'; canvas.style.height = ch * zoom + 'px';
        place(true);
      } else ctx.clearRect(0, 0, cw, ch);
      stepInk();
      if (baseDirty) { bctx.putImageData(img, 0, 0); baseDirty = false; }
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(base, view.x, view.y, view.w, view.h, 0, 0, cw, ch);
      const sx = x => (x - view.x) * px, sy = y => (y - view.y) * px;
      const inView = (x, y) => x >= view.x && y >= view.y && x < view.x + view.w && y < view.y + view.h;
      const blink = Math.floor(clock * 2.5) % 2 === 0;
      // breadcrumbs: every other tile, fainter the older
      ctx.fillStyle = CSS.crumb;
      for (let n = 0; n < trail.length; n++) {
        const i = trail[n];
        if (i < 0 || (n + trail.length) % 2 || n === trail.length - 1) continue;
        ctx.globalAlpha = .3 + .6 * (n / trail.length);
        ctx.fillRect(Math.floor(sx(i % W + .5) - u / 2), Math.floor(sy(Math.floor(i / W) + .5) - u / 2), u, u);
      }
      ctx.globalAlpha = 1;
      // save chimneys and objectives, once he has found them
      const last = opts.sack && opts.sack.checkpoint && opts.sack.checkpoint.bagId;
      for (const c of chimneys) if (seen[key(c.x, c.y)] && inView(c.x, c.y)) stamp(BLOCK, sx(c.x + .5), sy(c.y + .5), u, c.id === last && blink ? CSS.chimneyLit : CSS.chimney);
      const now = opts.play && opts.play.objective;
      for (const q of objectives) {
        if (!seen[key(q.x, q.y)] || !inView(q.x, q.y) || objDone(q.o)) continue;   // done: off the map
        stamp(PLUS, sx(q.x + .5), sy(q.y + .5), u, q.o === now && blink ? CSS.objectiveLit : CSS.objective);
      }
      // where the game's own gold marker points, when it's off the map or not yet found: a pip on the frame's edge
      const m = opts.play && opts.play.marker;
      if (m && blink && !(inView(Math.floor(m.x), Math.floor(m.y)) && seen[key(Math.floor(m.x), Math.floor(m.y))])) {
        const ex = Math.max(u, Math.min(cw - u * 2, sx(m.x) - u)), ey = Math.max(u, Math.min(ch - u * 2, sy(m.y) - u));
        stamp(DOT, ex + u, ey + u, u, CSS.objectiveLit);
      }
      // guards he can see; the ones he has just lost fade
      for (const v of guardsSeen.values()) {
        if (!inView(Math.floor(v.x), Math.floor(v.y))) continue;
        ctx.globalAlpha = Math.max(0, Math.min(1, 1 - (clock - v.t - 1 / S.hz) / S.guardFade));
        stamp(BLOCK, sx(v.x), sy(v.y), 1, v.down ? CSS.down : v.dog ? CSS.dog : CSS.guard);
      }
      ctx.globalAlpha = 1;
      // Doom Room doors are signposts once the surrounding floor has been explored.
      for (const door of window.PortDoomRooms?.current?.doorMarkers?.() || []) {
        if (!door.visible || !seen[key(door.x, door.y)] || !inView(door.x, door.y)) continue;
        ctx.globalAlpha = door.cleared ? 1 : .84 + .16 * Math.cos(clock * 5);
        stamp(door.cleared ? DOT : PLUS, sx(door.x + .5), sy(door.y + .5), 1, door.cleared ? CSS.doomCleared : CSS.doomDoor);
      }
      ctx.globalAlpha = 1;
      // Santa
      stamp(arrow(px > 2 ? 9 : 7, player.angle), sx(player.x), sy(player.y), 1, blink ? CSS.santa : CSS.santaLit);
      // scanlines, like a little CRT (every other row a shade darker)
      ctx.fillStyle = 'rgba(5,7,12,.22)';
      for (let y = 1; y < ch; y += 2) ctx.fillRect(0, y, cw, 1);
      const edge = flash > 0 ? '#fff8ec' : '#e6cc91';
      if (canvas.style.borderColor !== edge) canvas.style.borderColor = edge;
      stats.draws++;
    }

    // ---- saving: beside the save, stamped with it
    const storeKey = () => (window.Saves && Saves.SAVE_KEY ? Saves.SAVE_KEY : 'wolfepstein.save.3d') + '.map';
    const saveStamp = () => { try { return JSON.parse(localStorage.getItem(Saves.SAVE_KEY)).savedAt ?? null; } catch (e) { return null; } };
    function snapshot() {
      const bits = new Uint8Array(Math.ceil(N / 8));
      for (let i = 0; i < N; i++) if (seen[i]) bits[i >> 3] |= 1 << (i & 7);
      return {v: 1, floor: def.id, w: W, h: H, seen: b64(bits), trail: trail.slice(-S.trail)};
    }
    function wipe() {
      seen.fill(0); born.fill(0); img.data.fill(0); baseDirty = true;
      count = 0; box = null; inking = []; trail = []; rooms = new Set(); guardsSeen = new Map(); lastTrail = -1; quiet = true; flash = 0;
    }
    // Put a snapshot back (no ink-in, no pings). False, and nothing changed, if it isn't this floor's.
    function restore(snap) {
      if (!snap || snap.v !== 1 || snap.floor !== def.id || snap.w !== W || snap.h !== H || typeof snap.seen !== 'string') return false;
      let bits; try { bits = unb64(snap.seen); } catch (e) { return false; }
      if (bits.length !== Math.ceil(N / 8)) return false;
      wipe();
      for (let i = 0; i < N; i++) if (bits[i >> 3] & 1 << (i & 7)) {
        const x = i % W, y = (i - x) / W;
        seen[i] = 1; count++; born[i] = -1e6; grow(x, y); setPixel(i, inkOf(x, y));
        if (roomOf[i] >= 0) rooms.add(roomOf[i]);
      }
      trail = Array.isArray(snap.trail) ? snap.trail.filter(i => Number.isInteger(i) && i >= -1 && i < N).slice(-S.trail) : [];
      return true;
    }
    function persist() {
      try { localStorage.setItem(storeKey(), JSON.stringify({...snapshot(), savedAt: saveStamp()})); return true; } catch (e) { return false; }
    }
    function stored() { try { return JSON.parse(localStorage.getItem(storeKey())); } catch (e) { return null; } }
    function loadStored(stamp) {
      const snap = stored();
      if (!snap || (stamp !== undefined && snap.savedAt !== stamp)) return false;
      return restore(snap);
    }
    function newGame() { wipe(); lastCp = opts.sack ? opts.sack.checkpoint : null; }
    // The sack's checkpoint changed. A snapshot read back from the browser (it carries a savedAt this
    // session hasn't seen) is a load: the stored map replaces this one. Anything else is a save just made.
    let lastCp = opts.sack ? opts.sack.checkpoint : null;
    const stamps = new Set();
    function watchSave() {
      const cp = opts.sack ? opts.sack.checkpoint : null;
      if (cp === lastCp) return;
      lastCp = cp;
      if (!cp) return;
      if (cp.savedAt != null && !stamps.has(cp.savedAt)) { stamps.add(cp.savedAt); loadStored(cp.savedAt); return; }
      persist();
      const at = saveStamp(); if (at != null) stamps.add(at);
    }

    // ---- every frame (index.html): reveal and redraw at S.hz
    function hidden() {
      const o = opts;
      return viewOf() === 'firstperson' || (o.hudVisible && !o.hudVisible()) || (o.drop && o.drop.active) || (window.Elfcom && Elfcom.active) || (o.sack && (o.sack.active || o.sack.dead || o.sack.rebirth > 0)) ||
        (o.keypad && o.keypad.active) || flags.has('floor_clear') || (o.ending && o.ending.showing) || (o.death && o.death.active) ||
        (o.play && o.play.reading) || (o.shooter && o.shooter.briefing);
    }
    function update(dt) {
      clock += dt; acc += dt; flash = Math.max(0, flash - dt);
      const show = size !== 'off' && !!host && !hidden();
      const visibilityChanged = show !== shown;
      if (visibilityChanged) { shown = show; frame.style.display = show ? 'block' : 'none'; placed = ''; }
      if (acc < 1 / S.hz && !(visibilityChanged && show)) return;
      acc = Math.max(0, Math.min(acc - 1 / S.hz, 1 / S.hz));
      const t0 = performance.now();
      stats.ticks++;
      watchSave();
      const away = (opts.drop && opts.drop.active) || (opts.sack && opts.sack.dead) || (opts.death && opts.death.active);
      if (!away) look();   // he still sees while a call or a card is up
      if (show) { draw(); place(); }
      stats.ms += performance.now() - t0;
    }
    function setSize(v, remember = true) {
      if (!SIZES.includes(v)) return size;
      size = v; placed = '';
      if (remember) try { localStorage.setItem(S.prefKey, JSON.stringify({size})); } catch (e) { /* storage blocked */ }
      return size;
    }
    function setCorner(v) { if (CORNERS[v]) { corner = CORNERS[v]; placed = ''; if (shown) place(true); } return corner; }
    // M: small, large, off (from off, the small corner map first).
    function onKey(e) {
      if (e.code !== 'KeyM' || e.repeat || e.ctrlKey || e.metaKey || e.altKey || hidden()) return;
      setSize(SIZES[(SIZES.indexOf(size) + 1) % SIZES.length]);
      if (opts.say) opts.say('MAP: ' + size.toUpperCase() + ' · M', '#e6cc91', 1.1);
    }
    window.addEventListener('keydown', onKey);

    const api = {update, draw, audit, place, rectFor, setSize, setCorner, snapshot, restore, persist, loadStored, stored, newGame, sight,
      canvas, frame, base, settings: S, stats, colors: C, roomOf, roomSize, chimneys, objectives,
      isSeen: (x, y) => x >= 0 && y >= 0 && x < W && y < H && !!seen[key(x, y)],
      // the tile's pixel on the map canvas (its centre), or null if it's outside the frame
      pixelOf: (x, y) => x >= view.x && y >= view.y && x < view.x + view.w && y < view.y + view.h ? {x: (x - view.x + .5) * S.px[size], y: (y - view.y + .5) * S.px[size]} : null,
      get count() { return count; }, get size() { return size; }, get corner() { return corner; }, get shown() { return shown; },
      get view() { return {...view}; }, get box() { return box && box.slice(); }, get inking() { return inking.length; },
      get trail() { return trail.slice(); }, get rooms() { return rooms.size; }, get guards() { return [...guardsSeen.values()]; },
      get zoom() { return zoom; }, get clock() { return clock; },
      // the share of real time the map costs (reveal + draw), since `mark` (stats.ms and the clock then)
      share(since) { const s = since || {ms: 0, clock: 0}; return (stats.ms - s.ms) / Math.max(1, (clock - s.clock) * 1000); }};
    PortMinimap.instance = api;
    return api;
  }

  // The self-test's steps (selftest.js calls this once, after the rebirth steps; #selftest&only=minimap runs them alone).
  async function selftest(T) {
    const {step, tp, waitFor, s, frames, tap, key, sleepAll, quiet} = T;
    const M = PortMinimap.instance, P3 = window.Port3D, P = P3.player, S = SETTINGS, def = Levels.LEVELS[0];
    const ticks = async (n = 2) => { const t = M.stats.ticks; await waitFor(() => M.stats.ticks >= t + n, 3000); };
    const keep = {x: P.x, y: P.y, angle: P.angle, size: M.size, corner: M.corner, flags: [...P3.flags], pref: localStorage.getItem(S.prefKey)};
    const calm = async () => { quiet(); sleepAll(); await frames(2); };
    const free = (x, y) => { for (let r = 0; r < 6; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (P3.world.canOccupy(x + dx, y + dy)) return [x + dx, y + dy]; return [x, y]; };
    M.newGame();   // the walk so far has inked half the floor: these steps start from a blank map
    // a clear stretch of the pier to walk east along
    let lane = null;
    for (let y = 46; y < 53 && !lane; y++) for (let x = 100; x < 108 && !lane; x++) {
      let ok = true; for (let d = 0; d <= 9 && ok; d += .5) ok = P3.world.canOccupy(x + .5 + d, y + .5);
      if (ok) lane = {x: x + .5, y: y + .5};
    }
    lane = lane || {x: 100.5, y: 48.5};

    await step('minimap: its own canvas in the HUD, pixelated, in palette colours, and the default corner passes the placement rule', async () => {
      M.setSize('small', false); M.setCorner(S.corner); await calm(); await ticks(3);
      const c = document.querySelector('#hud #minimap canvas'), pal = new Set(SpritePack.palette);
      const inPal = Object.values(M.colors).every(v => pal.has(v));
      const a = M.audit(true), mine = a[S.corner], px = c && c.width / M.view.w;
      return {ok: !!c && c === M.canvas && M.shown && getComputedStyle(c).imageRendering === 'pixelated' && px === S.px.small && inPal && !mine.hard.length && M.count > 0,
        detail: `canvas ${c && c.width}x${c && c.height} (${px} px a tile), shown ${M.shown}, palette ${inPal}, ${S.corner} at full size: hard [${mine.hard}] soft [${mine.soft}]; ` +
          Object.entries(a).filter(([k]) => k !== S.corner).map(([k, v]) => `${k}: hard [${v.hard}] soft [${v.soft}]`).join('; ')};
    });
    await step('minimap: the reveal grows as Santa walks, never beyond his radius; tiles ink in; the trail follows; the frame grows', async () => {
      tp(lane.x, lane.y, 0); await calm(); M.newGame(); await ticks(8);   // a blank map: only this walk is on it
      const n0 = M.count, w0 = M.canvas.width, trail0 = M.trail.length, r = M.sight().r, stood = [[P.x, P.y]];
      key('keydown', 'ArrowRight'); let inked = 0;
      const t0 = performance.now(); while (performance.now() - t0 < 1800) { inked = Math.max(inked, M.inking); stood.push([P.x, P.y]); await s(30); }
      key('keyup', 'ArrowRight'); await ticks(8); stood.push([P.x, P.y]);
      const moved = Math.hypot(P.x - lane.x, P.y - lane.y), n1 = M.count, b = M.box;
      // every tile on the map lies within his radius of somewhere he stood (walls and doors one tile further)
      let stray = 0;
      for (let y = b[1]; y <= b[3]; y++) for (let x = b[0]; x <= b[2]; x++) {
        if (!M.isSeen(x, y)) continue;
        const d = Math.min(...stood.map(([px, py]) => Math.hypot(x + .5 - px, y + .5 - py)));
        if (d > r + 2.2) stray++;
      }
      const settled = await waitFor(() => M.inking === 0, 2000);
      return {ok: moved > 2 && n1 > n0 + 10 && inked > 0 && settled && !stray && M.trail.length > trail0 + 1 && M.canvas.width >= w0,
        detail: `walked ${moved.toFixed(1)} tiles: ${n0} -> ${n1} tiles seen (radius ${r}), ${inked} inking at once then settled ${settled}, beyond the radius ${stray}, trail ${trail0} -> ${M.trail.length}, canvas ${w0} -> ${M.canvas.width} px wide`};
    });
    await step('minimap: line of sight: a shut door hides the room behind it; open, the room inks in (and pings once)', async () => {
      let pick = null;
      for (const d of P3.world.doors.values()) {
        if (pick || d.open || d.x < 62 || d.x > 118 || def.locks.some(k => k.x === d.x && k.y === d.y)) continue;
        for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]])
          if (!pick && P3.world.canOccupy(d.x + .5 + dx, d.y + .5 + dy) && P3.world.canOccupy(d.x + .5 - dx, d.y + .5 - dy)) pick = {d, dx, dy};
      }
      const {d, dx, dy} = pick, bx = d.x - dx, by = d.y - dy;
      tp(d.x + .5 + dx, d.y + .5 + dy, Math.atan2(-dy, -dx)); await calm(); await ticks(8);
      const door = M.isSeen(d.x, d.y), hid = !M.isSeen(bx, by), pings0 = M.stats.pings, rooms0 = M.rooms;
      d.open = true; await ticks(8);
      const through = M.isSeen(bx, by), pings = M.stats.pings - pings0, big = M.roomSize[M.roomOf[by * P3.level.width + bx]];
      d.open = false; await ticks(2);
      return {ok: door && hid && through && M.rooms === rooms0 + 1 && pings === (big >= S.room ? 1 : 0),
        detail: `door ${d.x},${d.y} from ${dx},${dy}: on the map ${door}, the floor behind hidden ${hid}; opened: seen ${through}, rooms ${rooms0} -> ${M.rooms} (${big} tiles), pings ${pings}`};
    });
    await step('minimap: in the blackout the reveal is the RUDOLF glow: lamp off, nothing new; lamp on, it grows', async () => {
      const BO = P3.blackout, lit = M.sight(), boarded = P3.triggered.has('t_lower_decks');
      P3.flags.delete('rudolph_off'); P3.flags.add('rudolph_on'); P3.triggered.delete('t_lower_decks');   // as before he boarded: the zone is dark
      tp(...free(lane.x - 14, lane.y), 0); await calm();
      const dark = await waitFor(() => BO.amount > .95, 4000);
      BO.nose = false; await ticks(3);
      const off = M.sight(), n0 = M.count;
      tp(...free(lane.x - 22, lane.y + 1), 0); await ticks(4);
      const n1 = M.count;
      BO.nose = true; await ticks(4);
      const on = M.sight(), n2 = M.count;
      P3.flags.clear(); for (const f of keep.flags) P3.flags.add(f);
      if (boarded) P3.triggered.add('t_lower_decks');
      if (!keep.flags.includes('rudolph_on')) await waitFor(() => BO.amount === 0, 5000);
      return {ok: dark && off.dark && off.r < 1 && n1 - n0 <= 12 && on.dark && on.r === PortVisuals.SETTINGS.windowRadius && n2 - n1 > 8 && !lit.dark,
        detail: `dark ${dark}; lamp off: radius ${off.r}, +${n1 - n0} tiles in a fresh spot; lamp on: radius ${on.r}, +${n2 - n1}; lit radius ${lit.r}`};
    });
    await step('minimap: doors (shut gold, locked red, open dim), a save chimney and an objective are drawn once found; guards only while seen, then fade', async () => {
      const C = M.colors, hex = n => n.toString(16).padStart(6, '0');
      const at = (x, y) => { const d = M.base.getContext('2d').getImageData(x, y, 1, 1).data; return d[3] ? hex(d[0] << 16 | d[1] << 8 | d[2]) : 'none'; };
      const lock = def.locks.find(k => k.needs === 'keycard'), bag = def.saveBags.find(b => b.id === 'bag_walkway'), mast = def.objectives.find(o => o.sets === 'mast_cut');
      let door = null; for (const d of P3.world.doors.values()) if (!door && M.isSeen(d.x, d.y) && !d.open) door = d;   // the last step's
      const before = [M.isSeen(bag.x, bag.y), M.isSeen(mast.x, mast.y)];
      const shut = at(door.x, door.y);
      door.open = true; await ticks(3); const open = at(door.x, door.y); door.open = false; await ticks(2);
      tp(lock.x - .7, lock.y + .5, 0); await calm(); await ticks(8); const locked = at(lock.x, lock.y);
      tp(bag.x + .5, bag.y + 1.3); await calm(); await ticks(8); const chimney = M.isSeen(bag.x, bag.y) && !!M.pixelOf(bag.x, bag.y);
      tp(...free(mast.x - 1.5, mast.y + .5)); await calm(); await ticks(8); const obj = M.isSeen(mast.x, mast.y) && !!M.pixelOf(mast.x, mast.y);
      // a guard: beside Santa he's on the map; taken away, his dot stays where he was last seen and fades in S.guardFade
      const g = Stealth.guards.filter(q => !q.boss && q.state !== 'dead' && !q.bagged && !q.offstage)
        .sort((a, b) => Math.hypot(b.x - P.x, b.y - P.y) - Math.hypot(a.x - P.x, a.y - P.y))[0], was = {x: g.x, y: g.y};
      const [gx, gy] = free(P.x - 1.2, P.y + .4), on = () => M.guards.some(v => Math.abs(v.x - gx) < .01 && Math.abs(v.y - gy) < .01);
      const none = on();
      g.x = gx; g.y = gy; await ticks(3); const shown = on();
      g.x = was.x; g.y = was.y; await ticks(2); const fading = on();
      await s((S.guardFade + .5) * 1000); const gone = on();
      return {ok: shut === hex(C.door) && open === hex(C.open) && locked === hex(C.locked) && chimney && obj && !none && shown && fading && !gone,
        detail: `door ${door.x},${door.y} shut #${shut}, open #${open}; keycard gate #${locked}; chimney (${M.chimneys.length} on the floor) found ${before[0]} -> ${chimney}; mast objective ${before[1]} -> ${obj}; guard on the map: before ${none}, beside him ${shown}, just lost ${fading}, after the fade ${gone}`};
    });
    await step('minimap: saved with the save and kept through a death and rebirth; L brings the stored map back; a new game starts empty', async () => {
      const bag = def.saveBags.find(b => b.id === 'bag_walkway'), mapKey = Saves.SAVE_KEY + '.map';
      tp(bag.x + .5, bag.y + 1.3); await calm(); await ticks(8);
      const store0 = localStorage.getItem(mapKey);
      P3.sack.save(bag); await ticks(3);                          // a chimney save: the map is written beside it
      const saved = M.stored(), nSave = M.count;
      tp(lane.x + 12, lane.y, 0); await calm(); await ticks(8);   // seen after the save
      const nDeath = M.count, trailN = M.trail.length;
      P3.adapter.hurtPlayer(100000, 'shot');
      await waitFor(() => P3.death.active || P3.sack.dead, 3000);
      const hid = await waitFor(() => !M.shown, 2000);
      for (let i = 0; i < 40 && (P3.death.active || P3.sack.dead || P3.sack.rebirth > 0); i++) { await tap(P3.sack.dead ? 'KeyR' : 'Space'); await s(150); }
      const up = await waitFor(() => !P3.death.active && !P3.sack.dead && window.Port3D.health === 100, 8000);
      await calm(); await ticks(4);
      const nBack = M.count, atBag = Math.hypot(P.x - bag.x - .5, P.y - bag.y - 1.3) < 1;
      M.newGame(); const empty = M.count; await ticks(2);
      const fresh = M.count;                                      // just what he sees where he stands
      // L, as index.html does it: sack.restore(a snapshot read back from the browser, so it carries the save's savedAt)
      localStorage.setItem(mapKey, JSON.stringify({...saved, savedAt: 191191}));
      tp(lane.x, lane.y); await ticks(3);
      const loaded = P3.sack.restore({...P3.sack.checkpoint, savedAt: 191191}); await calm(); await ticks(4);
      const nLoad = M.count;
      const bad = M.restore({v: 1, floor: 'nope', w: 1, h: 1, seen: ''}) || M.loadStored(42);
      if (store0 === null) localStorage.removeItem(mapKey); else localStorage.setItem(mapKey, store0);
      return {ok: !!saved && saved.floor === def.id && nSave > 30 && nDeath > nSave && hid && up && atBag && nBack >= nDeath && empty === 0 && fresh > 0 && fresh < 80 && loaded && nLoad === nSave && !bad,
        detail: `saved ${nSave} tiles (${saved && saved.seen.length} chars) at ${bag.id}; ${nDeath} at death, trail ${trailN}; hidden during it ${hid}; reborn at the bag ${up && atBag} with ${nBack}; new game ${empty}, then ${fresh} where he stands; L: stored map back ${loaded}, ${nLoad}; wrong floor / wrong save refused ${!bad}`};
    });
    await step('minimap: the corner setting applies (top-left, top-right, bottom-right); M goes small, large, off; draws at 10 Hz for under 3% of the frame', async () => {
      await calm(); M.setSize('small', false); await ticks(3);
      const game = document.querySelector('#game').getBoundingClientRect(), at = {};
      for (const c of ['top-left', 'top-right', 'bottom-right']) { M.setCorner(c); await ticks(2); const r = M.frame.getBoundingClientRect(); at[c] = {l: r.left < game.left + game.width * .4, t: r.top < game.top + game.height * .5, x: Math.round(r.left), y: Math.round(r.top)}; }
      const corners = at['top-left'].l && at['top-left'].t && !at['top-right'].l && at['top-right'].t && !at['bottom-right'].l && !at['bottom-right'].t;
      M.setCorner(keep.corner);
      const w = M.canvas.width / M.view.w, seq = [];
      for (let i = 0; i < 3; i++) { await tap('KeyM'); await ticks(2); seq.push(M.size + (M.shown ? ':' + M.canvas.width / M.view.w : ':hidden')); }
      // cost: its own time against real time over three seconds of walking with the map up
      tp(lane.x, lane.y + 1, 0); await calm();
      const mark = {ms: M.stats.ms, clock: M.clock, draws: M.stats.draws};
      key('keydown', 'ArrowRight'); await s(1500); key('keyup', 'ArrowRight'); key('keydown', 'ArrowLeft'); await s(1500); key('keyup', 'ArrowLeft');
      const share = M.share(mark), rate = (M.stats.draws - mark.draws) / (M.clock - mark.clock);
      if (keep.pref === null) localStorage.removeItem(S.prefKey); else localStorage.setItem(S.prefKey, keep.pref);
      M.setSize(keep.size, false); tp(keep.x, keep.y, keep.angle); await calm();
      return {ok: corners && w === S.px.small && seq.join() === `large:${S.px.large},off:hidden,small:${S.px.small}` && share < .03 && rate > 5 && rate <= S.hz + .5,
        detail: `corners ${Object.entries(at).map(([k, v]) => `${k} ${v.x},${v.y}`).join(' · ')}; M: ${seq.join(' -> ')}; ${rate.toFixed(1)} draws a second, ${(share * 100).toFixed(2)}% of real time (${((M.stats.ms - mark.ms) / Math.max(1, M.stats.draws - mark.draws)).toFixed(2)} ms a draw)`};
    });
  }
  return {create, selftest, SETTINGS, INK, instance: null};
}());
