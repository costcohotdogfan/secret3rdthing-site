// Task 235: the set for the Dock Manager's Office and the shrine behind its bookcase (Luke's rooms, levels.js;
// the look follows Luke's reference painting of 2026-11-16: a dockside office of crates, filing cabinets and
// shipping posters, a bookcase on floor rails, and behind it a candle-lit shrine: red drapes, skulls, a winged,
// bull-headed, crowned idol with a furnace in its belly).
//
// Look only: nothing here collides, blocks sight or changes a flag. Everything is drawn in code as chunky pixel
// textures (PLACEHOLDER art: any of it can be swapped for Luke's own). Dressing goes on the floor, on the north
// and west walls (behind Santa from the overhead camera, as visuals.js's shed signs) and over tiles that are
// already solid in levels.js: the desk and the filing cabinets are shells over its crates.
// For the first-person fight (Luke's second reference, the office seen at eye level with the shrine through
// the open bookcase): wood panelling on all four walls, DOCK 4 and SAFETY FIRST notices, a tiled ceiling with
// two strip lights, a rug; the shrine in brick with a brick vault, fire in the idol's palms, bones on the
// floor. The south and east walls and the ceilings face inward, so the overhead camera (behind them) never
// draws them: only first person sees them. The strip lights stutter on when the shrine is defiled.
//
// It reads two flags: bookcase_open (the bookcase slides along its rails, the lever is down) and
// shrine_defiled (the idol is knocked askew, its furnace is out, the candles are out).
// Defiling it (Luke, 2026-11-16): while Space is held at the idol, Santa turns his back to the camera and one
// long stream of water arcs from waist height (a squeeze bottle, held out of sight in front of him) onto the
// candles, swinging along them; they go out one by one with a puff of steam as the hold fills. The hold is
// about ten seconds of spraying in all and is kept if he lets go (levels.js: hold, keep).
window.PortShrine = (function () {
  'use strict';
  const PX = 32;   // texture pixels to the tile
  // Tiles. office / shrine: the two floors [x0, y0, x1, y1] inclusive; bookcase: its door tile; lever, idol: the
  // tiles levels.js's two consoles stand on (level.js leaves their posts out; the lever and the idol are here).
  const SETS = {
    floor1_yacht: {
      office: [67, 9, 75, 14], shrine: [67, 5, 75, 7], bookcase: [71, 8], lever: [67, 14], idol: [71, 5],
      desk: [69, 11, 70, 11], cabinets: [[68, 13], [68, 14]],
    },
  };
  const SETTINGS = {slide: .9, candle: 4.2, candleLow: 1.1, flicker: .22, strip: 4.5,
    stream: {beads: 26, waist: .82, reach: .2, rise: 1.0, sweep: 1.1, wobble: .03, swing: 1.7, near: 1.1, far: 3.6, thick: .055}};   // the squeeze-bottle stream: tiles

  function create(THREE, scene, opts) {
    const {def, flags, player} = opts, S = SETS[def.id];
    if (!S) return current = {update() {}, group: null, setLiminal() {}};
    const group = new THREE.Group(); group.name = 'shrine-set'; scene.add(group);
    const H = 2.4;   // world.js's wall height

    // ---- pixel canvases
    function canvas(w, h, draw) {
      const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
      const c = cv.getContext('2d'); c.imageSmoothingEnabled = false; draw(c, w, h);
      const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
      t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false;
      return t;
    }
    let seed = 235;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const pick = list => list[Math.floor(rnd() * list.length)];
    const R = (c, col, x, y, w, h) => { c.fillStyle = col; c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
    const lit = (map, extra = {}) => new THREE.MeshLambertMaterial({map, flatShading: true, ...extra});
    const TURN = {south: 0, east: Math.PI / 2, north: Math.PI, west: -Math.PI / 2};   // which way a wall's cladding faces
    function plane(w, h, mat, x, y, z, face) {   // face: 'up' (a floor), 'down' (a ceiling), or the way a wall panel looks
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
      if (face === 'up') m.rotation.x = -Math.PI / 2; else if (face === 'down') m.rotation.x = Math.PI / 2; else m.rotation.y = TURN[face];
      m.position.set(x, y, z); m.receiveShadow = true; group.add(m); return m;
    }
    // One wall of a room, tile by tile (so a doorway stays open): rect is the room's floor, side the wall it is on
    // ('n', 'w', 's', 'e'), tex one texture drawn across the whole wall, read left to right by someone facing it.
    function wall(rect, side, tex, extra) {
      const [x0, y0, x1, y1] = rect, across = side === 'n' || side === 's', n = across ? x1 - x0 + 1 : y1 - y0 + 1;
      const face = {n: 'south', s: 'north', w: 'east', e: 'west'}[side];
      for (let i = 0; i < n; i++) {
        const tx = across ? x0 + i : side === 'w' ? x0 - 1 : x1 + 1, ty = across ? (side === 'n' ? y0 - 1 : y1 + 1) : y0 + i;
        if (opts.world.level.tileAt(tx, ty).door) continue;
        const t = tex.clone(); t.repeat.set(1 / n, 1); t.offset.set((side === 'n' || side === 'e' ? i : n - 1 - i) / n, 0); t.needsUpdate = true;
        const m = lit(t, extra);
        if (across) plane(1, H, m, x0 + i + .5, H / 2, side === 'n' ? y0 + .012 : y1 + 1 - .012, face);
        else plane(1, H, m, side === 'w' ? x0 + .012 : x1 + 1 - .012, H / 2, y0 + i + .5, face);
      }
    }
    function box(w, h, d, mat, x, y, z, parent = group) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m;
    }
    const flat = color => new THREE.MeshLambertMaterial({color, flatShading: true});

    // ---- textures
    function planks(c, w, h) {
      R(c, '#3a2418', 0, 0, w, h);
      const rows = Math.round(h / 8);
      for (let r = 0; r < rows; r++) {
        let x = -Math.floor(rnd() * 40);
        while (x < w) {
          const len = 36 + Math.floor(rnd() * 44);
          R(c, pick(['#5a3a26', '#523322', '#61402a', '#4b2f20', '#57382a']), x, r * 8, len - 1, 7);
          if (rnd() < .5) R(c, 'rgba(0,0,0,.18)', x + 4 + rnd() * (len - 12), r * 8 + 2 + Math.floor(rnd() * 3), 6 + rnd() * 10, 1);
          if (rnd() < .25) R(c, 'rgba(255,220,170,.08)', x + 3, r * 8 + 1, len - 8, 1);
          x += len;
        }
      }
    }
    function bricks(c, w, h, cols, mortar) {
      R(c, mortar, 0, 0, w, h);
      for (let r = 0; r * 10 < h; r++) for (let x = (r % 2 ? -10 : 0); x < w; x += 20) {
        R(c, pick(cols), x + 1, r * 10 + 1, 18, 8);
        if (rnd() < .3) R(c, 'rgba(0,0,0,.2)', x + 3 + rnd() * 10, r * 10 + 3 + rnd() * 3, 4, 2);
      }
    }
    function poster(c, x, y, w, h, kind) {
      R(c, '#1b1a1c', x - 1, y - 1, w + 2, h + 2); R(c, '#d9cfb4', x, y, w, h);
      if (kind === 'anchor') {
        R(c, '#3f6f96', x + 2, y + h * .62, w - 4, h * .38 - 2); R(c, '#e7e2d2', x + 3, y + h * .7, w - 6, 1);
        const cx = x + w / 2; c.fillStyle = '#263850';
        R(c, '#263850', cx - 1, y + 6, 3, h * .55); R(c, '#263850', cx - 5, y + 9, 11, 2);
        c.beginPath(); c.arc(cx + .5, y + 5, 3, 0, 7); c.fill(); R(c, '#d9cfb4', cx - .5, y + 4, 2, 2);
        c.lineWidth = 2; c.strokeStyle = '#263850'; c.beginPath(); c.arc(cx + .5, y + h * .42, w * .3, .1 * Math.PI, .9 * Math.PI); c.stroke();
      } else if (kind === 'cargo') {
        R(c, '#8fb7d6', x + 2, y + 2, w - 4, h * .5); R(c, '#3f6f96', x + 2, y + h * .5, w - 4, h * .22);
        R(c, '#5a2d24', x + 5, y + h * .4, w - 10, 6);
        [['#b4442f', 7], ['#3c6fa8', 14], ['#c9952e', 21]].forEach(([col, dx]) => R(c, col, x + dx, y + h * .4 - 7, 6, 7));
        R(c, '#b4442f', x + 11, y + h * .4 - 13, 6, 6);
        R(c, '#27496b', x + 2, y + h * .72, w - 4, h * .28 - 2);
        c.fillStyle = '#f1ead6'; c.font = 'bold 9px monospace'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('CARGO', x + w / 2, y + h * .86);
      } else {   // the calendar
        R(c, '#6f93b4', x + 2, y + 2, w - 4, h * .4); R(c, '#5a2d24', x + w * .3, y + h * .22, w * .4, 4); R(c, '#e7e2d2', x + w * .45, y + h * .1, 2, 6);
        for (let r = 0; r < 4; r++) for (let q = 0; q < 6; q++) R(c, '#8c8674', x + 4 + q * ((w - 8) / 6), y + h * .5 + r * 5, (w - 8) / 6 - 1, 4);
        R(c, '#b4442f', x + 4 + 3 * ((w - 8) / 6), y + h * .5 + 10, (w - 8) / 6 - 1, 4);   // one day ringed
      }
    }
    function notice(c, x, y, w, h, kind) {
      R(c, '#1b1a1c', x - 1, y - 1, w + 2, h + 2); R(c, '#e6e1d0', x, y, w, h);
      c.textAlign = 'center'; c.textBaseline = 'middle';
      if (kind === 'dock4') {
        c.fillStyle = '#1b1a1c'; c.font = 'bold 9px monospace'; c.fillText('DOCK 4', x + w / 2, y + 7);
        c.font = 'bold 5px monospace'; c.fillText('SHIFT SCHEDULES', x + w / 2, y + 14);
        for (let r = 0; r < 9; r++) R(c, '#3a3a3c', x + 3, y + 19 + r * 4, w - 6, 1);
        for (let q = 0; q < 5; q++) R(c, '#3a3a3c', x + 3 + q * ((w - 6) / 4), y + 19, 1, 33);
      } else if (kind === 'safety') {
        R(c, '#2f8a3c', x, y, w, 14); c.fillStyle = '#f1ead6'; c.font = 'bold 6px monospace'; c.fillText('SAFETY', x + w / 2, y + 4); c.fillText('FIRST', x + w / 2, y + 10);
        R(c, '#2f8a3c', x + w / 2 - 5, y + 18, 10, 9); R(c, '#e6e1d0', x + w / 2 - 2, y + 22, 2, 2); R(c, '#e6e1d0', x + w / 2, y + 20, 2, 4);
        for (let r = 0; r < 3; r++) R(c, '#3a3a3c', x + 3, y + 31 + r * 3, w - 6 - r * 4, 1);
      } else for (let r = 0; r * 4 < h - 6; r++) R(c, r % 3 === 1 ? '#1b1a1c' : '#8c8674', x + 3, y + 3 + r * 4, (w - 6) * (r % 3 === 1 ? .8 : .5 + rnd() * .5), 2);   // a memo, some of it blacked out
    }
    function panelling(notices) {
      return (c, w, h) => {
        R(c, '#4a2f20', 0, 0, w, h);
        for (let x = 0; x < w; x += 11) {                                              // vertical boards
          R(c, pick(['#5b3a27', '#54341f', '#623f29', '#4f3021']), x, 0, 10, h);
          for (let k = 0; k < 5; k++) R(c, 'rgba(0,0,0,.13)', x + 2 + rnd() * 6, rnd() * h, 1, 6 + rnd() * 16);
        }
        R(c, '#3b2217', 0, 0, w, 5); R(c, '#3b2217', 0, h - 9, w, 9); R(c, '#6a4630', 0, h - 9, w, 1);   // rail and skirting
        if (notices) notices(c, w, h);
      };
    }
    function ceilingTiles(c, w, h) {
      R(c, '#6f6a62', 0, 0, w, h);
      for (let y = 0; y < h; y += 32) for (let x = 0; x < w; x += 32) { R(c, pick(['#8a857b', '#857f76', '#8f8a80']), x + 1, y + 1, 30, 30); for (let k = 0; k < 14; k++) R(c, 'rgba(0,0,0,.14)', x + 2 + rnd() * 27, y + 2 + rnd() * 27, 1, 1); }
    }
    function rug(c, w, h) {
      R(c, '#5a1f22', 0, 0, w, h); R(c, '#c9a45a', 2, 2, w - 4, h - 4); R(c, '#5a1f22', 4, 4, w - 8, h - 8);
      for (let y = 8; y < h - 8; y += 8) for (let x = 8 + (y / 8 % 2) * 4; x < w - 8; x += 8) R(c, (x + y) % 16 ? '#2f4a5e' : '#c9a45a', x, y, 4, 4);
    }
    function drapes(c, w, h) {
      bricks(c, w, h, ['#3a3038', '#33292f', '#40343a', '#2c2429'], '#1a1418');
      for (let x = 0; x < w; x += 38) {                                               // swags of dark red cloth
        for (let i = 0; i < 38; i++) {
          const sag = Math.sin(i / 38 * Math.PI) * 18, col = i % 6 < 3 ? '#4d1f24' : '#3d171c';
          R(c, col, x + i, 0, 1, 12 + sag); if (i % 6 === 0) R(c, '#27090d', x + i, 0, 1, 12 + sag);
        }
        R(c, '#3d171c', x - 3, 0, 7, h * .8); R(c, '#27090d', x - 3, 0, 1, h * .8);     // the tails between them
        for (let k = 0; k < 3; k++) { const dx = x + 6 + rnd() * 26, len = 6 + rnd() * 16; R(c, '#c8642a', dx, 14 + rnd() * 10, 2, len); R(c, '#e08a3c', dx, 14, 1, 3); }   // wax runs
      }
    }
    function flagstones(c, w, h) {
      R(c, '#17131a', 0, 0, w, h);
      for (let y = 0; y < h; y += 16) for (let x = (y / 16 % 2 ? -12 : 0); x < w; x += 24) R(c, pick(['#2c2630', '#28222b', '#312a33', '#241f27']), x + 1, y + 1, 22, 14);
      for (let i = 0; i < 26; i++) { const x = rnd() * w, y = rnd() * h; R(c, 'rgba(120,16,22,.55)', x, y, 3 + rnd() * 9, 2 + rnd() * 4); }   // old stains
      R(c, 'rgba(70,14,22,.75)', w * .36, 0, w * .28, h);                              // the runner up to the idol
      R(c, 'rgba(150,110,40,.6)', w * .36, 0, 2, h); R(c, 'rgba(150,110,40,.6)', w * .64 - 2, 0, 2, h);
    }
    function shelves(c, w, h) {
      R(c, '#3b2217', 0, 0, w, h); R(c, '#55331f', 2, 2, w - 4, h - 4); R(c, '#1c100b', 4, 5, w - 8, h - 9);
      R(c, '#55331f', w / 2 - 1, 2, 3, h - 4);
      for (let r = 0; r < 5; r++) {
        const y = 5 + r * ((h - 9) / 5), sh = (h - 9) / 5;
        R(c, '#55331f', 2, y + sh - 2, w - 4, 2);
        for (const x0 of [5, w / 2 + 3]) {
          let x = x0; const end = x0 + w / 2 - 9;
          while (x < end - 2) {
            if (rnd() < .2) { R(c, '#cfc6ad', x, y + sh - 5, 7, 3); x += 9; continue; }   // an open book lying flat
            const bw = 2 + Math.floor(rnd() * 2), bh = sh * (.55 + rnd() * .3);
            R(c, pick(['#5b6470', '#3d5878', '#6b6a5a', '#8a3a30', '#4a5560', '#2f4a3e']), x, y + sh - 2 - bh, bw, bh); R(c, '#d9d2bf', x, y + sh - 2 - bh * .7, bw, 2);   // binders, labelled
            x += bw + (rnd() < .2 ? 2 : 0);
          }
        }
      }
    }
    function drawers(c, w, h) {
      R(c, '#59626e', 0, 0, w, h); R(c, '#3f4650', 0, 0, w, 2);
      for (let r = 0; r < 3; r++) { const y = 3 + r * ((h - 4) / 3), dh = (h - 4) / 3 - 2; R(c, '#6b7684', 2, y, w - 4, dh); R(c, '#454c57', 2, y + dh - 1, w - 4, 1); R(c, '#2a2e35', w / 2 - 4, y + dh * .45, 8, 2); R(c, '#cfc6ad', w / 2 - 3, y + 3, 6, 3); }
    }
    function deskTop(c, w, h) {
      R(c, '#4c2c1e', 0, 0, w, h); for (let y = 0; y < h; y += 6) R(c, 'rgba(0,0,0,.12)', 0, y, w, 1);
      R(c, '#e3dcc8', 8, 6, 12, 15); R(c, '#d6cfb9', 11, 9, 12, 15); for (let i = 0; i < 4; i++) R(c, '#8c8674', 13, 12 + i * 3, 8, 1);   // paperwork
      R(c, '#e3dcc8', 34, 12, 11, 14); for (let i = 0; i < 4; i++) R(c, '#8c8674', 36, 15 + i * 3, 7, 1);
      R(c, '#d9d9d9', 50, 8, 6, 6); R(c, '#3a2318', 51, 9, 4, 4);                         // a mug
      R(c, '#2a4d7a', 26, 6, 6, 2);                                                       // a pen
    }
    // The idol, after Luke's eye-level reference: a huge horned, crowned, bull-headed figure on a throne, wings fanned
    // behind it, a barred furnace burning in its belly, fire in its open palms, lit from below. 160 x 144 px.
    function idol(c, w, h, glow) {
      const cx = w / 2, st = '#5b4b46', lt = '#8a6b5a', dk = '#3a2e2e', sh = '#1f181c', hot = '#d8672a';
      const P = (col, pts) => { c.fillStyle = col; c.beginPath(); pts.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.closePath(); c.fill(); };
      const E = (col, x, y, rx, ry, rot = 0) => { c.fillStyle = col; c.beginPath(); c.ellipse(x, y, rx, ry, rot, 0, 7); c.fill(); };
      for (const s of [-1, 1]) for (let i = 8; i >= 0; i--) {                              // wings: nine feathers a side, fanned
        const a = (8 + i * 15) * Math.PI / 180, len = 70 - Math.abs(i - 3) * 5, bx = cx + s * 16, by = 56;
        const tx = bx + s * Math.sin(a) * len, ty = by - Math.cos(a) * len, nx = Math.cos(a) * 5, ny = Math.sin(a) * 5;
        P(i % 2 ? dk : '#4a3d3c', [[bx - s * nx, by - ny], [tx - s * nx * .4, ty - ny * .4], [tx + s * nx, ty + ny], [bx + s * nx, by + ny]]);
        P(sh, [[bx + s * nx * .6, by + ny * .6], [tx + s * nx * .6, ty + ny * .6], [tx + s * nx, ty + ny], [bx + s * nx, by + ny]]);
      }
      R(c, dk, cx - 34, 44, 68, 84); R(c, sh, cx - 34, 44, 4, 84); R(c, sh, cx + 30, 44, 4, 84);   // the throne's back
      R(c, '#4a3d3c', cx - 44, 112, 88, 32); R(c, st, cx - 44, 112, 88, 3); for (let i = 0; i < 9; i++) R(c, sh, cx - 38 + i * 9, 120, 4, 9);   // its seat, carved
      for (const s of [-1, 1]) {                                                           // legs
        E(st, cx + s * 20, 106, 15, 11); E(lt, cx + s * 20, 102, 11, 5);
        R(c, st, cx + s * 22 - 7, 108, 14, 26); R(c, sh, cx + s * 22 + (s > 0 ? 4 : -7), 110, 3, 24);
        R(c, dk, cx + s * 23 - 9, 132, 18, 9); R(c, sh, cx + s * 23 - 1, 136, 2, 5);        // cloven hooves
      }
      P(st, [[cx - 30, 50], [cx + 30, 50], [cx + 20, 100], [cx - 20, 100]]);              // torso
      E(lt, cx - 13, 62, 13, 9); E(lt, cx + 13, 62, 13, 9); R(c, dk, cx - 1, 54, 2, 18);   // chest
      for (let i = 0; i < 2; i++) { R(c, dk, cx - 14, 74 + i * 7, 28, 1); }
      P(dk, [[cx - 22, 96], [cx + 22, 96], [cx + 16, 112], [cx - 16, 112]]);              // the cloth at its waist
      E('#120808', cx, 86, 14, 13);                                                        // the furnace
      if (glow) { E('#b8401a', cx, 87, 12, 11); E('#f08a2a', cx, 88, 9, 8); E('#ffd66a', cx, 89, 5, 5); }
      for (let i = 0; i < 5; i++) R(c, sh, cx - 11 + i * 5.2, 74, 2, 25);                  // its bars
      c.strokeStyle = sh; c.lineWidth = 2; c.beginPath(); c.ellipse(cx, 86, 14, 13, 0, 0, 7); c.stroke();
      for (const s of [-1, 1]) {                                                           // arms out, palms up
        E(st, cx + s * 36, 60, 11, 13, s * .5); E(lt, cx + s * 37, 55, 8, 5, s * .5);       // shoulder, upper arm
        P(st, [[cx + s * 38, 62], [cx + s * 46, 56], [cx + s * 68, 78], [cx + s * 60, 86]]);   // forearm
        E(lt, cx + s * 66, 82, 9, 5); for (let k = 0; k < 4; k++) R(c, st, cx + s * (60 + k * 4) - 1, 76, 3, 5);   // open hand, fingers
        if (glow) { P('#c8401c', [[cx + s * 60, 78], [cx + s * 66, 56], [cx + s * 72, 78]]); P('#f08a2a', [[cx + s * 62, 78], [cx + s * 66, 63], [cx + s * 70, 78]]); P('#ffd66a', [[cx + s * 64, 78], [cx + s * 66, 70], [cx + s * 68, 78]]); }
      }
      P(dk, [[cx - 15, 40], [cx + 15, 40], [cx + 10, 62], [cx, 68], [cx - 10, 62]]);       // mane and beard
      E(st, cx, 32, 14, 15); E(lt, cx, 26, 10, 5);                                          // the bull's head
      E(dk, cx, 42, 9, 8); E('#150808', cx, 44, 6, 6);                                      // muzzle, roaring
      R(c, '#e6dfcf', cx - 4, 39, 2, 3); R(c, '#e6dfcf', cx + 2, 39, 2, 3); R(c, '#e6dfcf', cx - 3, 47, 2, 2); R(c, '#e6dfcf', cx + 1, 47, 2, 2);
      R(c, glow ? '#ff8a2a' : '#150808', cx - 9, 29, 4, 3); R(c, glow ? '#ff8a2a' : '#150808', cx + 5, 29, 4, 3);
      for (const s of [-1, 1]) {                                                           // horns, sweeping out and up
        P('#cfc6ad', [[cx + s * 11, 24], [cx + s * 26, 22], [cx + s * 34, 10], [cx + s * 30, 3], [cx + s * 27, 14], [cx + s * 12, 30]]);
        P('#8c8674', [[cx + s * 12, 28], [cx + s * 26, 24], [cx + s * 27, 14], [cx + s * 12, 30]]);
        E(dk, cx + s * 15, 31, 5, 3, s * .4);                                               // ears
      }
      R(c, '#c9952e', cx - 9, 12, 18, 6); for (let i = 0; i < 5; i++) P('#e3b23c', [[cx - 9 + i * 4, 12], [cx - 7 + i * 4, 5], [cx - 5 + i * 4, 12]]);   // the crown
      if (glow) { c.globalAlpha = .22; E(hot, cx, 96, 46, 40); c.globalAlpha = .16; E(hot, cx - 66, 84, 16, 20); E(hot, cx + 66, 84, 16, 20); c.globalAlpha = 1; }   // lit from its own fires
    }

    // ---- the office
    const [ox0, oy0, ox1, oy1] = S.office, ow = ox1 - ox0 + 1, od = oy1 - oy0 + 1;
    // (walls and floor: world.js's skins put Luke's panelling and boards on them; levels.js `skins`)
    const HP = Math.round(H * PX);
    const P = window.PortTiles || {tiles: {}, props: {}};
    const picture = (uri, pixel) => { const img = new Image(), t = new THREE.Texture(img); t.colorSpace = THREE.SRGBColorSpace;
      if (pixel) { t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; } img.onload = () => { t.needsUpdate = true; }; img.src = uri; return t; };
    plane(ow, od, lit(canvas(ow * PX, od * PX, ceilingTiles)), ox0 + ow / 2, H - .01, oy0 + od / 2, 'down');
    plane(2.6, 2.6, lit(P.tiles.mgr_rug ? picture(P.tiles.mgr_rug) : canvas(76, 48, rug)), ox0 + 6.2, .016, oy0 + 3.2, 'up');   // Luke's rug
    // two strip lights under the ceiling: dark until the shrine is defiled
    const tubeMat = new THREE.MeshBasicMaterial({color: 0x30302c}), tubes = [];
    for (const [tx, tz] of [[ox0 + 2.5, oy0 + 3], [ox0 + 6.5, oy0 + 3]]) {
      box(.5, .06, 1.9, flat(0x9a9a94), tx, H - .05, tz).castShadow = false;
      for (const dx of [-.11, .11]) { const t = box(.07, .05, 1.7, tubeMat, tx + dx, H - .1, tz); t.castShadow = false; tubes.push(t); }
    }
    const strip = new THREE.PointLight(0xdfe8ff, 0, 9, 1.4); strip.position.set(ox0 + ow / 2, H - .35, oy0 + od / 2); group.add(strip);
    // the bookcase's doorway: its two jambs, in the shrine's brick
    {
      const [jx, jy] = S.bookcase, jm = lit(canvas(PX, HP, (c, w, h) => bricks(c, w, h, ['#4a3230', '#42292a', '#523a34', '#3a2426'], '#1a1012')));
      plane(1, H, jm, jx + .012, H / 2, jy + .5, 'east'); plane(1, H, jm, jx + 1 - .012, H / 2, jy + .5, 'west');
      plane(1, 1, jm, jx + .5, H - .01, jy + .5, 'down');
    }
    // the bookcase, on its rails
    const [bx, by] = S.bookcase;
    const wood = flat(0x3b2217);
    const caseFront = P.props.mgr_bookcase ? lit(picture(P.props.mgr_bookcase.uri, true)) : lit(canvas(40, 72, shelves));   // Luke's bookcase, on the side the office sees
    const caseMat = [wood, wood, wood, wood, caseFront, wood];
    const bookcase = box(1.12, 2.25, .34, caseMat, bx + .5, 1.125, by + 1 + .2);
    const rail = flat(0x3a3d45);
    box(2.5, .03, .05, rail, bx + 1.1, .03, by + 1 + .08); box(2.5, .03, .05, rail, bx + 1.1, .03, by + 1 + .32);
    // (the desk and the filing cabinets are Luke's sprites now: levels.js `props`, props.js)
    // the lever, on the west wall behind the cabinets
    const [lx, ly] = S.lever;
    box(.06, .34, .2, flat(0x2a2e35), lx + .04, 1.15, ly + .5);
    const handle = new THREE.Group(); handle.position.set(lx + .08, 1.15, ly + .5); group.add(handle);
    box(.3, .05, .05, flat(0x8a8f99), .15, 0, 0, handle); box(.07, .09, .09, flat(0xb4442f), .31, 0, 0, handle);

    // ---- the shrine
    const [sx0, sy0, sx1, sy1] = S.shrine, sw = sx1 - sx0 + 1, sd = sy1 - sy0 + 1;
    plane(sw, sd, lit(canvas(sw * PX, sd * PX, flagstones)), sx0 + sw / 2, .012, sy0 + sd / 2, 'up');
    const brick = (c, w, h) => bricks(c, w, h, ['#4a3230', '#42292a', '#523a34', '#3a2426'], '#1a1012');
    wall(S.shrine, 'n', canvas(sw * PX, HP, drapes));
    wall(S.shrine, 'w', canvas(sd * PX, HP, drapes));
    plane(sw, sd, lit(canvas(sw * PX, sd * PX, brick)), sx0 + sw / 2, H - .01, sy0 + sd / 2, 'down');   // the vault
    // Playtest 7: everything so far is the rooms' shell (office ceiling, rug, strip lights, jambs, bookcase, rails, lever,
    // the shrine's floor, drapes and vault); the idol, its dais, candles and bones below are the shrine itself. In the
    // Dock Manager's liminal vault (doomrooms.js) the shell goes and the shrine stands in the open. (Lights stay put:
    // hiding one would recompile every material.)
    const shell = group.children.filter(o => !o.isLight);
    const [ix, iy] = S.idol;
    const idolOn = canvas(160, 144, (c, w, h) => idol(c, w, h, true)), idolOut = canvas(160, 144, (c, w, h) => idol(c, w, h, false));
    const idolMat = new THREE.MeshLambertMaterial({map: idolOn, transparent: true, alphaTest: .5, emissive: 0xffffff, emissiveMap: idolOn, emissiveIntensity: .5, side: THREE.DoubleSide});
    const DAIS = .3, statue = new THREE.Mesh(new THREE.PlaneGeometry(2.32, 2.09), idolMat);
    statue.position.set(ix + .5, DAIS + 1.045, iy + .2); group.add(statue);
    const slab = flat(0x2c2428), slabLit = flat(0x3a2e2e);
    box(3.3, DAIS / 2, .84, slab, ix + .5, DAIS / 4, iy + .43);                              // the dais: two steps
    box(2.5, DAIS / 2, .56, slabLit, ix + .5, DAIS * .75, iy + .3);
    for (const s of [-1, 1]) for (let k = 0; k < 7; k++) {                                   // rubble heaped either side of it
      const r = box(.2 + rnd() * .3, .12 + rnd() * .26, .2 + rnd() * .25, rnd() < .5 ? slab : slabLit, ix + .5 + s * (1.75 + rnd() * .9), .1 + rnd() * .12, iy + .2 + rnd() * .5);
      r.rotation.set(rnd() * .5, rnd() * 3, rnd() * .5);
    }
    // candles, skulls and bowls: against the north wall and round the step, out of the way of feet
    const wax = [flat(0xb4442f), flat(0x9c2f28), flat(0xd9c9a3)], flameMat = new THREE.MeshBasicMaterial({color: 0xffc04a});
    const flames = [];
    function candle(x, z, h, base = 0) {
      box(.07, h, .07, pick(wax), x, base + h / 2, z);
      const f = box(.045, .09, .045, flameMat, x, base + h + .05, z); f.castShadow = false; flames.push(f);
    }
    for (let i = 0; i < 26; i++) {
      const x = sx0 + .25 + rnd() * (sw - .5);
      if (Math.abs(x - (ix + .5)) < 1.6) { candle(x, sy0 + .64 + rnd() * .16, .14 + rnd() * .22, DAIS / 2); continue; }   // on the lower step
      candle(x, sy0 + .12 + rnd() * .3, .16 + rnd() * .34);
    }
    for (const s of [-1, 1]) for (let i = 0; i < 5; i++) candle(ix + .5 + s * (.5 + i * .28), sy0 + .92 + (i % 2) * .16, .34 - i * .04);   // and a row on the flags in front
    const bone = flat(0xd9d2bf);
    for (const [x, z] of [[ix - .7, sy0 + 1.05], [ix + 1.75, sy0 + 1.0], [ix + 2.0, sy0 + 1.2], [sx0 + 1.4, sy0 + .5], [sx1 - .2, sy0 + .7], [ix - 1.1, sy0 + 1.3]]) { box(.2, .17, .2, bone, x, .085, z); box(.14, .07, .14, bone, x, .03, z + .06); }
    for (const [x, z] of [[ix + .15, sy0 + .7], [ix + .9, sy0 + .72]]) { box(.2, .06, .2, flat(0x3a2a22), x, DAIS / 2 + .03, z); box(.14, .03, .14, flat(0x8a1820), x, DAIS / 2 + .065, z); }
    for (let i = 0; i < 9; i++) {   // bones on the flags
      const x = sx0 + .5 + rnd() * (sw - 1), z = sy0 + 1.1 + rnd() * 1.5, b = box(.34 + rnd() * .2, .05, .06, bone, x, .04, z);
      b.rotation.y = rnd() * Math.PI; b.castShadow = false;
    }
    const light = new THREE.PointLight(0xff6a2a, SETTINGS.candle, 7.5, 1.6);
    light.position.set(ix + .5, 1.25, sy0 + 1.0); group.add(light);

    // ---- the stream
    const ST = SETTINGS.stream, water = new THREE.MeshBasicMaterial({color: 0xe4f3ff});
    const beads = [], drops = [], puffs = [];
    for (let i = 0; i < ST.beads; i++) { const b = box(ST.thick, ST.thick, .12, water, 0, -5, 0); b.castShadow = false; b.visible = false; beads.push(b); }
    for (let i = 0; i < 10; i++) { const d = box(.03, .03, .03, water, 0, -5, 0); d.castShadow = false; d.visible = false; drops.push({m: d, t: 0, vx: 0, vz: 0}); }
    const steam = new THREE.MeshBasicMaterial({color: 0xb9b4b0, transparent: true, opacity: .5});
    for (let i = 0; i < 12; i++) { const m = box(.09, .09, .09, steam, 0, -5, 0); m.castShadow = false; m.visible = false; puffs.push({m, t: 0}); }
    const order = flames.map((f, i) => i).sort((a, b) => Math.abs(flames[a].position.x - ix - .5) - Math.abs(flames[b].position.x - ix - .5));   // doused from the middle outwards
    const doused = new Set();
    const a3 = new THREE.Vector3(), b3 = new THREE.Vector3();
    let dropAt = 0;
    function puff(f) { const p = puffs.find(q => q.t <= 0); if (p) { p.t = .9; p.m.position.copy(f.position); p.m.visible = true; } }
    function spray(dt, p) {
      // where it lands: swung side to side along the candles, wider as the hold fills, so the arc shows past him
      const reach = ST.near + (ST.far - ST.near) * Math.min(1, p * ST.sweep);
      const tx = Math.max(sx0 + .3, Math.min(sx1 + .7, ix + .5 + Math.sin(clock * ST.swing) * reach)), tz = sy0 + .72, ty = .32;
      const ang = Math.atan2(tz - player.y, tx - player.x);
      player.angle = -Math.PI / 2;   // his back to the camera, squarely at the idol: whatever he is holding stays out of sight
      a3.set(player.x + Math.cos(ang) * ST.reach, ST.waist, player.y + Math.sin(ang) * ST.reach); b3.set(tx, ty, tz);
      for (let i = 0; i < beads.length; i++) {
        const u = (i + (clock * 9 % 1)) / beads.length, m = beads[i];
        m.visible = true;
        m.position.lerpVectors(a3, b3, u); m.position.y += ST.rise * 4 * u * (1 - u) + Math.sin(clock * 30 + i) * ST.wobble * u;
        m.rotation.y = -ang + Math.PI / 2;
      }
      if ((dropAt -= dt) <= 0) {   // the splash where it lands
        dropAt = .04; const d = drops.find(q => q.t <= 0);
        if (d) { d.t = .35; d.m.position.copy(b3); d.vx = (Math.random() - .5) * 1.6; d.vz = Math.random() * .9; d.m.visible = true; }
      }
      const out = Math.floor(Math.min(1, p * ST.sweep) * order.length);
      for (let k = 0; k < out; k++) if (!doused.has(order[k])) { doused.add(order[k]); puff(flames[order[k]]); }
    }

    // ---- per frame
    let slid = flags.has('bookcase_open') ? 1 : 0, clock = 0, out = false;
    let liminal = false;   // playtest 7: in the Dock Manager's vault (setLiminal below)
    function update(dt) {
      clock += dt;
      const open = flags.has('bookcase_open'), defiled = flags.has('shrine_defiled');
      slid = Math.max(0, Math.min(1, slid + (open ? dt : -dt) / SETTINGS.slide));
      const e = slid * slid * (3 - 2 * slid);
      bookcase.position.x = bx + .5 + e * 1.18;                                          // along the rails, clear of the doorway
      handle.rotation.z = open ? -.7 : .7;
      if (defiled !== out) {
        out = defiled;
        idolMat.map = idolMat.emissiveMap = defiled ? idolOut : idolOn; idolMat.emissiveIntensity = defiled ? .14 : .5; idolMat.needsUpdate = true;
        statue.rotation.z = defiled ? .1 : 0; statue.position.x = ix + .5 + (defiled ? .1 : 0);
        light.color.set(defiled ? 0xc81a1a : 0xff6a2a);
      }
      // the stream, while Space is held on the idol's prompt (level.js's `holding`); let go early and the candles relight
      const hold = !defiled && opts.holding ? opts.holding() : null, p = hold && /SHRINE/.test(hold.text) ? hold.p : 0;
      if (p > 0 && hold.active !== false) spray(dt, p);   // only while Space is down; the doused candles stay out (the hold is kept)
      else {
        for (const m of beads) m.visible = false;
        if (defiled) for (const k of order) doused.add(k); else if (!(p > 0)) doused.clear();
      }
      for (const d of drops) if (d.t > 0) { d.t -= dt; d.m.position.x += d.vx * dt; d.m.position.z += d.vz * dt; d.m.position.y = Math.max(.03, d.m.position.y + (d.t - .2) * 3 * dt); d.m.visible = d.t > 0; }
      for (const q of puffs) if (q.t > 0) { q.t -= dt; q.m.position.y += dt * .7; q.m.scale.setScalar(1 + (.9 - q.t) * 1.6); q.m.visible = q.t > 0; }
      const lit = 1 - doused.size / Math.max(1, flames.length);
      const base = (defiled ? SETTINGS.candleLow : SETTINGS.candle) * (defiled ? 1 : .25 + .75 * lit);
      light.intensity = base * (1 + SETTINGS.flicker * (Math.sin(clock * 11.3) * .5 + Math.sin(clock * 23.7) * .3 + Math.sin(clock * 5.1) * .2));
      // the strip lights: off, then stuttering once the shrine is defiled (never steady: it is that kind of room)
      const on = defiled ? (Math.sin(clock * 37) + Math.sin(clock * 5.3) + Math.sin(clock * 13.1) > -1.1 ? 1 : .12) : 0;
      strip.intensity = liminal ? 0 : SETTINGS.strip * on; tubeMat.color.setScalar(defiled ? .2 + .8 * on : .19);
      for (let i = 0; i < flames.length; i++) { const k = 1 + .35 * Math.sin(clock * 14 + i * 2.4); flames[i].scale.set(1, k, 1); flames[i].visible = !doused.has(i); }
    }
    update(0);
    function setLiminal(v) {
      v = !!v;
      if (v === liminal) return;
      liminal = v;
      for (const o of shell) o.visible = !v;
    }
    return current = {update, group, bookcase, statue, light, settings: SETTINGS, setLiminal, get liminal() { return liminal; }};
  }
  let current = null;   // the set made last (doomrooms.js asks it to step into the liminal vault)
  return {create, SETS, SETTINGS, get current() { return current; }};
}());
