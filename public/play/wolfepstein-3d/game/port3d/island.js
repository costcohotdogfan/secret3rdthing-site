// Little St. Nick seen from the sky (task 128, overhauled): Level 1 is the docks, so the island
// proper lies north of the map. Everything The Drop looks at from 2,700 ft down to the skylight:
//   * the ground: a drawn coastline (coves, limestone headlands, crescent beaches), stepped cliffs,
//     terraced ridges and a plateau for the compound, as one mesh under a painted, moon-shaded texture;
//   * the sea: the plain plane yacht.js greys for the dusk (returned as `sea`), and over it the night's
//     own layers: deep water matched to the map's, turquoise shallows hugging every shore, surf that
//     rolls in, and moonlit crests seen from the air. They fade out as the dusk comes up;
//   * the estate: the cream villa with its terracotta wings, arcade and gold dome, the lit infinity
//     pool, cabanas on the spurs, the striped temple on its hill (DESIGN.md's opening), a candy-cane
//     lighthouse with a turning beam, the helipad on the ridge, the lit drive down past the guardhouse
//     to the harbour quay, cranes and tenders, and the channel buoys;
//   * palms and jungle canopy, sea stacks and satellite cays.
// Scenery only: nothing here collides or blocks sight, and nothing stands inside the map (z >= 0).
// No lights at all (a PointLight is a recompile of every lit material mid-drop): windows and lamps are
// emissive, their glow is additive sprites and points, and what moves is driven from onBeforeRender.
window.PortIsland = (function () {
  'use strict';
  const S = {
    land: {x: 80, z: -103.25, w: 410, d: 257.5, cell: 1.25},   // the scenery's region (world units; the map runs z 0..56) and its grid
    compound: [74, -44], temple: [128, -96], templeHill: 19, plateau: 6, garden: 3.2,
    helipad: [30, -77], lighthouse: [-37, -18],
    palms: 420, canopy: 780, rocks: 90, seed: 7,
    texel: 3.2, shallowTexel: 2,        // painted ground and shallows, px per world unit
    night: .24,                       // how much of its own colour the land keeps in the dark (the moon alone leaves it black)
    sea: {tile: 110, patch: 340, drift: [.011, .004], shimmer: .8, from: 26, full: 80, lift: [120, 260, .7], reach: [16, 50], color: 0xb4dcff},   // crests: tile sizes, drift (tiles/s), strength, camera heights they fade in over, and brighten again over (the high haze eats them); heights the blue reach round the island fades in over
    shallows: .64,                    // brightness of the turquoise ring at night
    surf: {depth: 1.25, speed: .09, bands: 1.6},
    beam: {period: 18, reach: 58, opacity: .1},     // the lighthouse: seconds a turn, beam length
    twinkle: [2.4, 3.9],              // buoys: seconds between flashes
    cutters: [[-150, -225, 2.2], [130, -285, .8]],   // the Coast Guard standing off (DESIGN.md): x, z, heading
  };

  function create(THREE, scene, opts) {
    const {level} = opts;
    const root = new THREE.Group(); root.name = 'island'; scene.add(root);
    const heavy = [];   // the meshes with real geometry in them: put away while the overhead camera's nowhere near (see the ticker)
    let seed = S.seed; const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const rnd = (a, b) => a + rand() * (b - a), TAU = Math.PI * 2;
    const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t;
    const sm = (a, b, v) => { let t = (v - a) / (b - a); t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); };   // smoothstep; a > b gives the falling edge
    const hash = (x, z) => { let n = (Math.imul(x | 0, 374761393) + Math.imul(z | 0, 668265263)) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
    const vnoise = (x, z) => { const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz, u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
      const a = hash(ix, iz), b = hash(ix + 1, iz), c = hash(ix, iz + 1), d = hash(ix + 1, iz + 1); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; };
    const fbm = (x, z, oct) => { let s = 0, a = .5, n = 0; for (let o = 0; o < oct; o++) { s += vnoise(x, z) * a; n += a; x = x * 2.03 + 17.1; z = z * 2.03 - 9.7; a *= .5; } return s / n; };
    const pnoise = (x, z, px, pz) => { const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz, u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);   // the same, tiling every px by pz
      const X = i => ((i % px) + px) % px, Z = i => ((i % pz) + pz) % pz;
      const a = hash(X(ix), Z(iz)), b = hash(X(ix + 1), Z(iz)), c = hash(X(ix), Z(iz + 1)), d = hash(X(ix + 1), Z(iz + 1)); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; };
    const cr = (a, b, c, d, t) => .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);   // Catmull-Rom
    const canvasOf = (w, h) => { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; return cv; };
    const texOf = (cv, o = {}) => { const t = new THREE.CanvasTexture(cv); t.colorSpace = o.data ? THREE.NoColorSpace : THREE.SRGBColorSpace; t.flipY = false;
      if (o.repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = o.aniso || 1; return t; };
    const mapW = level.width, mapH = level.height;
    const rectDist = (x, z) => Math.hypot(Math.max(0, -x, x - mapW), Math.max(0, -z, z - mapH));   // how far outside the map

    // ------------------------------------------------------------------ the lie of the land
    // The coast, clockwise from the lighthouse headland in the south-west: [x, z, cliff], cliff 0 a
    // beach and 1 a rock face. Heights come off the signed distance from this line.
    const COAST = [
      [-40, -9, 1], [-28, -7, 1], [-17, -13, .7], [-8, -23, .1], [6, -30, 0], [22, -31, 0], [36, -25, 0], [44, -14, .15],          // the south-west head and Sleigh Bay
      [50, -6.5, .3], [75, -4.6, .2], [105, -4.4, .2], [136, -4.8, .25], [150, -8, .6], [166, -6, 1], [186, -7, 1], [200, -14, 1], // the harbour front, the south-east point
      [203, -27, .6], [196, -41, .05], [193, -56, 0], [199, -70, .05], [212, -80, .6], [230, -86, 1], [240, -97, 1], [233, -111, 1], [216, -124, .8], [198, -137, .7],   // the east beach and head
      [180, -148, .9], [166, -144, 1], [158, -130, .9], [146, -121, .2], [132, -124, .3], [124, -137, 1], [118, -152, 1], [100, -163, 1], [80, -160, .9],                // the cove under the temple, the north head
      [62, -148, .4], [44, -141, 0], [24, -144, .1], [8, -154, .7], [-12, -161, 1], [-34, -157, 1],                                                                       // the north-west bay
      [-50, -142, .9], [-58, -124, .7], [-52, -108, .3], [-40, -98, 0], [-46, -86, .3], [-62, -80, .9], [-72, -68, 1], [-68, -52, 1], [-56, -40, .8], [-52, -24, 1]];    // the west cove and point
    // Cays and sea stacks round it: x, z, radius, cliff, peak, and for a stack how tall its spire stands.
    const ISLES = [
      [48, -192, 14, .08, 2.6, 0], [-96, -150, 11, 1, 7.5, 0], [-108, -70, 8, 1, 6, 0], [262, -140, 12, .9, 8.5, 0], [252, -50, 10, .15, 1.5, 0], [236, -10, 8, .8, 4.5, 0],
      [-58, 2, 3.2, 1, 2, 9], [-66, 12, 2.4, 1, 1.6, 6.5], [-51, 14, 2.8, 1, 1.8, 7.5], [108, -176, 3, 1, 2, 10], [96, -181, 2.4, 1, 1.6, 6], [252, -104, 3, 1, 2, 9], [258, -93, 2.2, 1, 1.5, 5.5],
      [-86, -74, 2.8, 1, 1.8, 7], [-79, -86, 2.2, 1, 1.5, 5], [214, -2, 2.6, 1, 1.8, 6.5]];
    // Hills: x, z, radius along and across, turn, height. The temple's, the long west ridge (the helipad on
    // its south end), the benches the cabanas sit on, the headland knolls, and two valleys cut between.
    const [tx, tz] = S.temple, [cx, cz] = S.compound, cy = S.plateau;
    const HILLS = [
      [tx, tz, 23, 21, 0, S.templeHill], [8, -96, 44, 15, .675, 17], [-14, -112, 12, 12, 0, 5], [26, -80, 11, 11, 0, 4], [72, -124, 34, 13, .1, 12],
      [172, -76, 22, 24, 0, 13], [208, -106, 18, 16, 0, 9], [-20, -142, 20, 13, .3, 9], [-56, -66, 13, 16, 0, 8], [182, -17, 15, 8, 0, 6], [-37, -19, 12, 9, .3, 6.5],
      [10, -62, 40, 10, -.05, 7], [150, -52, 34, 10, .12, 5.5], [126, -25, 13, 9, 0, 3.2], [70, -92, 40, 12, .05, -3.5], [150, -62, 12, 18, 0, -1.5]];
    const CABANAS = [[36, -55], [16, -54], [0, -58], [-17, -51], [131, -47], [158, -43], [177, -59]];
    for (const [x, z] of CABANAS) HILLS.push([x, z, 6.5, 6.5, 0, 1.8]);
    for (const h of HILLS) { h[6] = Math.cos(h[4]); h[7] = Math.sin(h[4]); }
    // The ways about: the drive climbs to set heights; the footpaths follow the ground.
    const WAYS = {
      drive: [[158, -7.8, .3], [150, -10, .5], [140, -11.3, .6], [132, -13, 1.1], [126, -17, 2.1], [124, -23, 3.3], [129, -28, 4.5], [125, -33, 5.4], [115, -34.5, 5.9], [105, -34, 6]],
      temple: [[101, -52], [110, -62], [122, -68], [134, -74], [126, -80], [118, -86], [123, -91]],
      pad: [[48, -50], [42, -58], [36, -66], [32, -72]],
      west: [[48, -42], [40, -49], [30, -51], [20, -50], [8, -52], [-4, -51], [-14, -47], [-24, -38], [-31, -27], [-35, -21]],
      beach: [[8, -52], [6, -43], [3, -35], [1, -30]],
      east: [[102, -42], [114, -41], [126, -43], [140, -41], [152, -39], [164, -42], [174, -50], [184, -55]],
    };

    const {x: LX, z: LZ, w: W, d: D, cell: cs} = S.land, X0 = LX - W / 2, Z0 = LZ - D / 2;
    const NX = Math.round(W / cs), NZ = Math.round(D / cs), GX = NX + 1, GZ = NZ + 1, GN = GX * GZ;
    const H = new Float32Array(GN), Cg = new Float32Array(GN), Pg = new Float32Array(GN), road = new Float32Array(GN), keep = new Uint8Array(GN);
    const grid = (a, x, z) => { const fx = clamp((x - X0) / cs, 0, NX - 1e-4), fz = clamp((z - Z0) / cs, 0, NZ - 1e-4), ix = fx | 0, iz = fz | 0, u = fx - ix, v = fz - iz, q = iz * GX + ix;
      return (a[q] * (1 - u) + a[q + 1] * u) * (1 - v) + (a[q + GX] * (1 - u) + a[q + GX + 1] * u) * v; };
    const heightAt = (x, z) => x < X0 || x > X0 + W || z < Z0 || z > Z0 + D ? -3 : grid(H, x, z);

    // the coast as a smooth closed line, then how far every point of a coarse grid is from it (+ inside)
    const segs = (() => { const n = COAST.length, out = [];
      for (let i = 0; i < n; i++) { const p0 = COAST[(i + n - 1) % n], p1 = COAST[i], p2 = COAST[(i + 1) % n], p3 = COAST[(i + 2) % n];
        for (let k = 0; k < 5; k++) out.push(cr(p0[0], p1[0], p2[0], p3[0], k / 5), cr(p0[1], p1[1], p2[1], p3[1], k / 5), lerp(p1[2], p2[2], k / 5)); }
      return new Float32Array(out); })();
    const CG = 3, CX = Math.ceil(W / CG) + 1, CZ = Math.ceil(D / CG) + 1, cDist = new Float32Array(CX * CZ), cCliff = new Float32Array(CX * CZ);
    { const n = segs.length / 3;
      for (let j = 0; j < CZ; j++) for (let i = 0; i < CX; i++) {
        const px = X0 + i * CG, pz = Z0 + j * CG; let best = 1e12, bc = 0, inside = false;
        for (let k = 0; k < n; k++) { const a = k * 3, b = ((k + 1) % n) * 3, ax = segs[a], az = segs[a + 1], bx = segs[b], bz = segs[b + 1];
          if ((az > pz) !== (bz > pz) && px < (bx - ax) * (pz - az) / (bz - az) + ax) inside = !inside;
          const dx = bx - ax, dz = bz - az; let t = ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz); t = t < 0 ? 0 : t > 1 ? 1 : t;
          const ex = ax + dx * t - px, ez = az + dz * t - pz, d2 = ex * ex + ez * ez;
          if (d2 < best) { best = d2; bc = segs[a + 2] + (segs[b + 2] - segs[a + 2]) * t; } }
        cDist[j * CX + i] = (inside ? 1 : -1) * Math.sqrt(best); cCliff[j * CX + i] = bc; } }
    const coarse = (a, x, z) => { const fx = clamp((x - X0) / CG, 0, CX - 1.001), fz = clamp((z - Z0) / CG, 0, CZ - 1.001), ix = fx | 0, iz = fz | 0, u = fx - ix, v = fz - iz, q = iz * CX + ix;
      return (a[q] * (1 - u) + a[q + 1] * u) * (1 - v) + (a[q + CX] * (1 - u) + a[q + CX + 1] * u) * v; };
    const hills = (x, z) => { let h = 2.3 + (fbm(x * .028 + 3, z * .028 + 7, 4) - .46) * 5 + (fbm(x * .1 + 40, z * .1 - 13, 2) - .5) * 1.3;
      for (const b of HILLS) { const dx = x - b[0], dz = z - b[1], u = (dx * b[6] + dz * b[7]) / b[2], v = (dz * b[6] - dx * b[7]) / b[3], e = u * u + v * v; if (e < 9) h += b[5] * Math.exp(-e); }
      return Math.max(.7, h); };
    const terrace = (h, s) => { const k = Math.floor(h / s); return (k + sm(.22, .78, h / s - k)) * s; };   // treads and risers

    for (let j = 0; j < GZ; j++) for (let i = 0; i < GX; i++) {
      const x = X0 + i * cs, z = Z0 + j * cs, q = j * GX + i;
      let d = coarse(cDist, x, z), c = coarse(cCliff, x, z), isle = null;
      for (const b of ISLES) { const dx = x - b[0], dz = z - b[1], dist = Math.hypot(dx, dz); if (dist > b[2] * 1.35 + 26) continue;
        const a = Math.atan2(dz, dx), db = b[2] * (1 + .16 * Math.sin(a * 3 + b[0]) + .09 * Math.sin(a * 5 + b[1])) - dist;
        if (db > d) { d = db; c = b[3]; isle = b; } }
      d += (fbm(x * .12 + 3.1, z * .12 - 7.7, 3) - .5) * 2 * (.5 + 2.8 * c) * (isle ? Math.min(1, isle[2] / 12) : 1);   // rock crinkles the line, sand doesn't
      let h, p = 0;
      if (d <= 0) {   // under water: a wide sandy shelf off a beach, a quick drop off rock, dredged deep along the quay
        const dd = -d, harbour = isle ? 0 : sm(42, 52, x) * sm(170, 156, x) * sm(-14, -8, z);
        const shelf = dd * .09 + Math.max(0, dd - 14) * .22, drop = Math.min(dd, 2) * .5 + Math.max(0, dd - 2) * .3;
        h = -Math.min(3, lerp(lerp(shelf, drop, c), dd, harbour));
      } else if (isle) {
        h = lerp(Math.min(d * .075, 1.15), 2.2 * (.42 * sm(0, 1.3, d) + .58 * sm(2.8, 4.8, d)), c) + isle[4] * sm(0, isle[2] * .8, d);
      } else {
        const tall = 3.2 + 4.8 * fbm(x * .021 + 11, z * .021 + 5, 2);   // the cliff: two steps up with a ledge between
        const shore = lerp(Math.min(d * .075, 1.15), tall * (.42 * sm(0, 1.3, d) + .58 * sm(2.8, 4.8, d)), c);
        h = lerp(shore, hills(x, z), sm(lerp(6, 3, c), lerp(40, 22, c), d));
        p = 1 - sm(0, 9, Math.hypot(Math.max(0, Math.abs(x - 74) - 28), Math.max(0, Math.abs(z + 42) - 24)));   // the compound's plateau
        h = lerp(h, cy, p);
        const steps = Math.max(.85 * sm(36, 22, Math.hypot(x - tx, z - tz)), .9 * sm(40, 50, x) * sm(114, 104, x) * sm(-24, -19, z), .42) * sm(1.8, 3.6, h);
        h = lerp(h, terrace(h, 2), steps);
      }
      if (z > -3 && x > -6 && x < mapW + 6) h = Math.min(h, -.6);   // never land in the map
      H[q] = h; Cg[q] = c; Pg[q] = p;
    }

    // roads cut into the slope, and level ground for everything that stands on it
    const tmpW = new Float32Array(GN), tmpH = new Float32Array(GN);
    const cells = (x, z, r, fn) => { const i0 = Math.max(0, Math.floor((x - r - X0) / cs)), i1 = Math.min(NX, Math.ceil((x + r - X0) / cs)), j0 = Math.max(0, Math.floor((z - r - Z0) / cs)), j1 = Math.min(NZ, Math.ceil((z + r - Z0) / cs));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) fn(j * GX + i, X0 + i * cs, Z0 + j * cs); };
    function way(pts) { const out = [], n = pts.length;
      for (let i = 0; i < n - 1; i++) { const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(n - 1, i + 2)], steps = Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / .7);
        for (let k = 0; k < steps; k++) out.push([cr(p0[0], p1[0], p2[0], p3[0], k / steps), cr(p0[1], p1[1], p2[1], p3[1], k / steps), p1[2] == null ? null : lerp(p1[2], p2[2], k / steps)]); }
      out.push(pts[n - 1].slice()); return out; }
    function carve(pts, rIn, rOut, mark) {   // returns the line on the ground: [x, y, z]
      const hs = pts.map(p => p[2] == null ? grid(H, p[0], p[1]) : p[2]);
      if (pts[0][2] == null) for (let pass = 0; pass < 8; pass++) for (let k = 1; k < hs.length - 1; k++) hs[k] = (hs[k - 1] + hs[k] * 2 + hs[k + 1]) / 4;
      const touched = [];
      pts.forEach((p, k) => cells(p[0], p[1], rOut, (q, x, z) => { const w = 1 - sm(rIn, rOut, Math.hypot(x - p[0], z - p[1]));
        if (w > tmpW[q]) { if (!tmpW[q]) touched.push(q); tmpW[q] = w; tmpH[q] = hs[k]; } }));
      for (const q of touched) { H[q] = lerp(H[q], tmpH[q], tmpW[q]); road[q] = Math.max(road[q], tmpW[q] * mark); if (tmpW[q] > .25) keep[q] = 1; tmpW[q] = 0; }
      return pts.map((p, k) => [p[0], hs[k], p[1]]);
    }
    function pad(x, z, rIn, rOut, h = grid(H, x, z)) { cells(x, z, rOut, (q, px, pz) => { const w = 1 - sm(rIn, rOut, Math.hypot(px - x, pz - z)); if (w > 0) { H[q] = lerp(H[q], h, w); if (w > .3) keep[q] = 1; } }); return h; }
    for (let q = 0; q < GN; q++) if (Pg[q] > .5) keep[q] = 1;
    const flatten = (x0, x1, z0, z1, blend, h) => cells((x0 + x1) / 2, (z0 + z1) / 2, Math.max(x1 - x0, z1 - z0) / 2 + blend, (q, x, z) => {
      const w = 1 - sm(0, blend, Math.hypot(Math.max(0, x0 - x, x - x1), Math.max(0, z0 - z, z - z1))); if (w > 0) { H[q] = lerp(H[q], h, w); if (w > .3) keep[q] = 1; } });
    flatten(52, 137, -13.6, -5.4, 2.5, .5);       // the harbour's apron
    flatten(49, 99, -17.2, -14.6, .9, S.garden);  // and the garden terrace stepped between it and the plateau, a wall above and below (built further down)
    const lines = {}; for (const k in WAYS) lines[k] = carve(way(WAYS[k]), k === 'drive' ? 1.7 : .8, k === 'drive' ? 4.2 : 2.4, k === 'drive' ? 1 : .5);
    const ty = pad(tx, tz, 7.5, 13), [hx, hz] = S.helipad, hy = pad(hx, hz, 7.5, 15), [lx, lz] = S.lighthouse, ly = pad(lx, lz, 4, 8);
    const cabanaY = CABANAS.map(([x, z]) => pad(x, z, 4.2, 7.5));
    pad(105, -34, 5.5, 8.5, cy); pad(144, -14.6, 3, 5.5, .6); pad(2.5, -28.6, 3.5, 6, .9);

    // what the painted ground needs of it: slope, the moon's shading (with the hills' own shadows), a patchwork
    const Sg = new Float32Array(GN), Lg = new Float32Array(GN), Ng = new Float32Array(GN), Hb = new Float32Array(GN);
    { const blur = (src, dst) => { const R = 5;   // box blur, both ways: the hollows are where this sits above the ground
        for (let j = 0; j < GZ; j++) { let s = 0; for (let i = -R; i <= R; i++) s += src[j * GX + clamp(i, 0, NX)];
          for (let i = 0; i < GX; i++) { tmpW[j * GX + i] = s / (R * 2 + 1); s += src[j * GX + clamp(i + R + 1, 0, NX)] - src[j * GX + clamp(i - R, 0, NX)]; } }
        for (let i = 0; i < GX; i++) { let s = 0; for (let j = -R; j <= R; j++) s += tmpW[clamp(j, 0, NZ) * GX + i];
          for (let j = 0; j < GZ; j++) { dst[j * GX + i] = s / (R * 2 + 1); s += tmpW[clamp(j + R + 1, 0, NZ) * GX + i] - tmpW[clamp(j - R, 0, NZ) * GX + i]; } }
        tmpW.fill(0); };
      blur(H, Hb);
      for (let j = 0; j < GZ; j++) for (let i = 0; i < GX; i++) {
        const q = j * GX + i, x = X0 + i * cs, z = Z0 + j * cs;
        const gx = (H[j * GX + Math.min(NX, i + 1)] - H[j * GX + Math.max(0, i - 1)]) / (2 * cs), gz = (H[Math.min(NZ, j + 1) * GX + i] - H[Math.max(0, j - 1) * GX + i]) / (2 * cs);
        let sh = clamp(.42 + .58 * (.439 * gx + .815 + .376 * gz) / Math.sqrt(gx * gx + gz * gz + 1) / .815, .46, 1.3);   // the moon's in the north-west (visuals.js moonOffset)
        if (H[q] > -.3) { let occ = 0; for (let k = 1; k <= 10; k++) { const s = k * 1.6, over = heightAt(x - .76 * s, z - .65 * s) - (H[q] + 1.41 * s + .25); if (over > occ) occ = over; } sh *= 1 - .3 * sm(0, 1.6, occ); }
        const hollow = Hb[q] - H[q]; sh *= (1 - .22 * sm(.2, 3, hollow)) * (1 + .1 * sm(.2, 2.5, -hollow));
        Sg[q] = Math.hypot(gx, gz); Lg[q] = sh; Ng[q] = fbm(x * .055 + 5, z * .055 + 9, 3);
      } }

    // ------------------------------------------------------------------ the painted ground
    // What's laid on the land (paving, courts, the drive) is drawn in world units and shaded with the rest.
    const TW = Math.round(W * S.texel), TH = Math.round(D * S.texel);
    const paint = canvasOf(TW, TH), P = paint.getContext('2d', {willReadFrequently: true});
    P.setTransform(S.texel, 0, 0, S.texel, -X0 * S.texel, -Z0 * S.texel); P.lineJoin = P.lineCap = 'round';
    const fillRect = (c, x0, z0, x1, z1) => { P.fillStyle = c; P.fillRect(x0, z0, x1 - x0, z1 - z0); };
    const disc = (c, x, z, r) => { P.fillStyle = c; P.beginPath(); P.arc(x, z, r, 0, TAU); P.fill(); };
    const stroke = (c, w, pts, dash) => { P.strokeStyle = c; P.lineWidth = w; P.setLineDash(dash || []); P.beginPath(); pts.forEach((p, i) => i ? P.lineTo(p[0], p[1]) : P.moveTo(p[0], p[1])); P.stroke(); P.setLineDash([]); };
    fillRect('#8a8982', 52, -13.6, 137, -5); stroke('#c9b458', .3, [[54, -9.4], [135, -9.4]], [2, 2]);                 // the apron and its lane
    for (let x = 95.2; x < 112; x += 5.6) { P.strokeStyle = '#d8d2b8'; P.lineWidth = .2; P.strokeRect(x, -12.9, 5.4, 5.2); }
    fillRect('#9f957f', 50, -53, 98, -29); fillRect('#a59a84', 52.5, -31, 95.5, -18.2); fillRect('#9c7f5c', 59.5, -27.2, 88.5, -18.2);   // round the villa, the terrace, the pool deck
    fillRect('#aca28c', 61, -37, 87, -30); disc('#a89f8c', 105, -34, 6); disc('#3f6f3c', 105, -34, 2);                     // the courtyard, the turning circle
    fillRect('#4c7a3c', 49, -17.3, 99, -14.5); for (let x = 51; x < 97; x += 4) fillRect('#3a6030', x, -16.8, x + 2.2, -15); fillRect('#a59a84', 72.5, -17.3, 75.5, -13.6);   // the garden terrace: beds, the steps' landing
    fillRect('#3f7a6c', 51, -65.6, 77, -53.4); fillRect('#4a86a8', 52.1, -65, 75.9, -54);                                  // the tennis court
    P.strokeStyle = '#f2efe4'; P.lineWidth = .3; P.strokeRect(52.1, -65, 23.8, 11); P.strokeRect(52.1, -63.63, 23.8, 8.26);
    stroke('#f2efe4', .3, [[57.6, -63.63], [57.6, -55.37]]); stroke('#f2efe4', .3, [[70.4, -63.63], [70.4, -55.37]]); stroke('#f2efe4', .3, [[57.6, -59.5], [70.4, -59.5]]); stroke('#dfe6ea', .4, [[64, -65.4], [64, -53.6]]);
    fillRect('#5a7a3c', 80, -65, 99, -54); for (let z = -64.3; z < -54; z += 1.4) stroke('#3f5f2c', .5, [[80.6, z], [98.4, z]]); stroke('#b8a888', .8, [[89.5, -65], [89.5, -54]]);   // the kitchen garden
    disc('#5b5d61', hx, hz, 8.6); disc('#a9a08c', tx, tz, 9.6); disc('#958d7a', tx, tz, 6.2); disc('#9a927e', lx, lz, 5.2); disc('#8f8a7c', 144, -14.6, 4.4);
    for (const [x, z] of CABANAS) disc('rgba(170,150,112,.8)', x, z, 4);
    for (const k in lines) { const pts = lines[k].map(p => [p[0], p[2]]);
      if (k === 'drive') { stroke('#5f5b53', 3.6, pts); stroke('#9a9382', 2.9, pts); stroke('#d2c8a0', .2, pts, [1.2, 1.8]); } else stroke('rgba(176,158,122,.92)', 1.3, pts); }
    const pd = P.getImageData(0, 0, TW, TH).data;

    const landCv = canvasOf(TW, TH), landCtx = landCv.getContext('2d'), landImg = landCtx.createImageData(TW, TH), lpx = landImg.data;
    for (let py = 0; py < TH; py++) {
      const z = Z0 + (py + .5) / S.texel, fz = Math.min(NZ - 1e-3, (z - Z0) / cs), iz = fz | 0, v = fz - iz;
      for (let pxi = 0; pxi < TW; pxi++) {
        const x = X0 + (pxi + .5) / S.texel, fx = Math.min(NX - 1e-3, (x - X0) / cs), ix = fx | 0, u = fx - ix, q = iz * GX + ix, o = (py * TW + pxi) * 4;
        const w00 = (1 - u) * (1 - v), w10 = u * (1 - v), w01 = (1 - u) * v, w11 = u * v;
        const h = H[q] * w00 + H[q + 1] * w10 + H[q + GX] * w01 + H[q + GX + 1] * w11;
        lpx[o + 3] = 255;
        if (h < -.6) { lpx[o] = 104; lpx[o + 1] = 98; lpx[o + 2] = 82; continue; }   // sea bed, never seen: keeps the shoreline's mips clean
        const s = Sg[q] * w00 + Sg[q + 1] * w10 + Sg[q + GX] * w01 + Sg[q + GX + 1] * w11, c = Cg[q] * w00 + Cg[q + 1] * w10 + Cg[q + GX] * w01 + Cg[q + GX + 1] * w11;
        const sh = Lg[q] * w00 + Lg[q + 1] * w10 + Lg[q + GX] * w01 + Lg[q + GX + 1] * w11, n2 = Ng[q] * w00 + Ng[q + 1] * w10 + Ng[q + GX] * w01 + Ng[q + GX + 1] * w11;
        const pl = Pg[q] * w00 + Pg[q + 1] * w10 + Pg[q + GX] * w01 + Pg[q + GX + 1] * w11;
        const n1 = vnoise(x * .45 + 31, z * .45 - 12), n3 = vnoise(x * 1.9 + 7, z * 1.9 + 3);
        // jungle: deep and mid greens in big patches, the crowns picked out, dark gaps between them
        const jm = sm(.3, .7, n2), crown = sm(.45, .8, n1) * .7, gap = 1 - .28 * sm(.3, .1, n1);
        let r = lerp(lerp(22, 38, jm), 70, crown) * gap, g = lerp(lerp(62, 94, jm), 136, crown) * gap, b = lerp(lerp(44, 50, jm), 60, crown) * gap;
        const scrub = sm(2.7, 1.3, h) * .8; r = lerp(r, 122, scrub); g = lerp(g, 130, scrub); b = lerp(b, 78, scrub);          // scrub behind the beach
        const lawn = sm(.5, .9, pl), mow = .95 + .1 * (Math.sin((x + z) * 1.1) > 0 ? 1 : 0);                                // the plateau's mown lawns
        r = lerp(r, 70 * mow, lawn); g = lerp(g, 128 * mow, lawn); b = lerp(b, 62 * mow, lawn);
        const inland = coarse(cDist, x, z), sand = sm(1.4, .8, h) * sm(.8, .4, s) * (1 - lawn) * (inland > 0 ? sm(30, 16, inland) : 1), dry = sm(.05, .55, h), rip = .94 + .12 * n3;   // sand is the shore's: low ground inland stays scrub
        r = lerp(r, lerp(150, 216, dry) * rip, sand); g = lerp(g, lerp(138, 200, dry) * rip, sand); b = lerp(b, lerp(112, 162, dry) * rip, sand);
        // rock: limestone in bands wherever it's steep, grey on the tops, dark and wet at the waterline
        const rock = Math.max(sm(.62, 1.05, s), sm(15.5, 19.5, h) * .75), band = .5 + .5 * Math.sin(h * 4.6 + n2 * 9), wet = 1 - .45 * sm(.6, 0, h) * c;
        const lime = (.72 + .28 * band) * (.9 + .2 * n3) * wet * lerp(.72, 1, Math.max(sm(.45, .8, c) * sm(9, 3, h), sm(15.5, 19.5, h)));   // pale on the sea cliffs, darker stone on the steps inland
        r = lerp(r, 200 * lime, rock); g = lerp(g, 192 * lime, rock); b = lerp(b, 170 * lime, rock);
        const pa = pd[o + 3] / 255; if (pa > 0) { r = lerp(r, pd[o], pa); g = lerp(g, pd[o + 1], pa); b = lerp(b, pd[o + 2], pa); }
        lpx[o] = Math.min(255, r * sh); lpx[o + 1] = Math.min(255, g * sh); lpx[o + 2] = Math.min(255, b * sh);
      }
    }
    landCtx.putImageData(landImg, 0, 0);
    const landTex = texOf(landCv, {aniso: 4});

    // Everything of the island's keeps a little of its own colour in the dark: emissive, by vertex colour.
    const dimmed = [];
    const nightly = (mat, k = 1) => { mat.emissive = new THREE.Color(0xffffff); mat.emissiveIntensity = S.night * k; mat.userData.night = S.night * k; dimmed.push(mat);
      if (!mat.emissiveMap) { mat.onBeforeCompile = shader => { shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n\ttotalEmissiveRadiance *= vColor.rgb;'); }; mat.customProgramCacheKey = () => 'island-night'; }
      return mat; };

    // the land itself: only the cells that reach the surface
    { const vid = new Int32Array(GN).fill(-1), pos = [], uv = [], idx = [];
      const vert = q => { if (vid[q] < 0) { const i = q % GX, j = (q / GX) | 0; vid[q] = pos.length / 3; pos.push(X0 + i * cs, H[q], Z0 + j * cs); uv.push(i / NX, j / NZ); } return vid[q]; };
      for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const q = j * GX + i; if (Math.max(H[q], H[q + 1], H[q + GX], H[q + GX + 1]) < -.3) continue;
        const a = vert(q), b = vert(q + GX), c = vert(q + GX + 1), d = vert(q + 1); idx.push(a, b, c, a, c, d); }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
      const land = new THREE.Mesh(geo, nightly(new THREE.MeshLambertMaterial({map: landTex, emissiveMap: landTex})));
      land.name = 'island-land'; land.receiveShadow = true; root.add(land); heavy.push(land); }

    // ------------------------------------------------------------------ the sea
    // sea to the horizon, under the map's own water: yacht.js tints this one for the dusk (task 176)
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(1400, 1400), new THREE.MeshLambertMaterial({color: 0x0c2531}));
    sea.rotation.x = -Math.PI / 2; sea.position.set(80, -.14, 0); sea.material.emissiveIntensity = 0; root.add(sea);
    // Over it, the night. Each layer sits a hair above the last and draws in order (no depth written),
    // pulled toward the camera so none of them fights the plane from 2,700 ft.
    const over = (o, extra) => Object.assign({transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 - o}, extra);
    const flat = (xs, zs, skip, fn) => {   // a flat grid of quads on given lines, facing up; fn gives each vertex its extras
      const pos = [], nor = [], uv = [], col = [], idx = [], nx = xs.length;
      for (const z of zs) for (const x of xs) { pos.push(x, 0, z); nor.push(0, 1, 0); uv.push(x / S.sea.tile, z / S.sea.tile); fn(x, z, col); }
      for (let j = 0; j < zs.length - 1; j++) for (let i = 0; i < nx - 1; i++) { if (skip && skip((xs[i] + xs[i + 1]) / 2, (zs[j] + zs[j + 1]) / 2)) continue;
        const a = j * nx + i; idx.push(a, a + nx, a + nx + 1, a, a + nx + 1, a + 1); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));   // lit: a missing normal is NaN, and black
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); if (col.length) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); g.setIndex(idx); return g; };
    // the moon's road on the water: a long bright reach running out west-north-west of the island
    const moonRoad = (x, z, col) => { const ax = x + 62, az = z + 88, along = ax * -.92 + az * -.39, across = Math.abs(ax * .39 - az * .92);
      const k = Math.exp(-Math.pow(across / (40 + Math.max(0, along) * .22), 2)) * sm(-20, 50, along) * sm(640, 360, along);
      col.push(.75 + 1.5 * k, .75 + 1.5 * k, .75 + 1.5 * k, .5 + .5 * k); };
    const lineSet = (a, b, n, extra) => [...new Set([...Array.from({length: n + 1}, (_, i) => a + (b - a) * i / n), ...extra])].sort((p, q) => p - q);
    const frameGeo = flat(lineSet(-620, 780, 30, [0, mapW]), lineSet(-700, 700, 30, [0, mapH]), (x, z) => x > 0 && x < mapW && z > 0 && z < mapH, moonRoad);   // all the sea but the map's rectangle
    // deep water: the map's own water material, copied every frame (it pulses), so the rectangle has no edge
    const nightMat = new THREE.MeshLambertMaterial(over(0, {color: 0x0f2a36, emissive: 0x0b2f44, emissiveIntensity: .5}));
    const night = new THREE.Mesh(frameGeo, nightMat); night.position.y = -.13; night.renderOrder = -8; night.name = 'island-sea-night'; root.add(night);

    // Bluer water for a long way out from the island and the bigger cays, dying into the open sea. Seen
    // from the air only (it fades with the camera's height, as the crests do), so on the ground the sea
    // round the docks is the docks' own water and nothing changes at the map's edge.
    // It has a wide, coarse sheet of its own (4 units a texel), past the land's region on every side, so it
    // dies away by distance and never at a straight edge (the palette pass would band that into a box).
    const RE = {x0: -165, z0: -275, w: 500, d: 355, nx: 125, nz: 89}, reachUv = (x, z) => [(x - RE.x0) / RE.w, (z - RE.z0) / RE.d];
    const reachMat = (() => { const cv = canvasOf(RE.nx, RE.nz), c = cv.getContext('2d'), img = c.createImageData(RE.nx, RE.nz), px = img.data;
      for (let j = 0; j < RE.nz; j++) for (let i = 0; i < RE.nx; i++) { const x = RE.x0 + (i + .5) / RE.nx * RE.w, z = RE.z0 + (j + .5) / RE.nz * RE.d, o = (j * RE.nx + i) * 4;
        let far = sm(-74, -6, coarse(cDist, x, z) - Math.hypot(Math.max(0, X0 - x, x - X0 - W), Math.max(0, Z0 - z, z - Z0 - D)));   // past the surveyed region: that much further again
        for (const b of ISLES) if (b[2] > 7) far = Math.max(far, .8 * sm(b[2] * 4, b[2], Math.hypot(x - b[0], z - b[1])));
        px[o] = 14; px[o + 1] = 74; px[o + 2] = 128; px[o + 3] = 255 * .52 * far * sm(0, 3, Math.min(i, j, RE.nx - 1 - i, RE.nz - 1 - j)); }
      c.putImageData(img, 0, 0); return new THREE.MeshBasicMaterial(over(.5, {map: texOf(cv), opacity: 0})); })();
    const reach = (() => { const xs = [RE.x0, 0, mapW, RE.x0 + RE.w], zs = [RE.z0, 0, mapH, RE.z0 + RE.d], uv = [], g = flat(xs, zs, (x, z) => x > 0 && x < mapW && z > 0 && z < mapH, () => {});   // not under the map: its own piece is laid over the water there
      for (const z of zs) for (const x of xs) uv.push(...reachUv(x, z)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      const m = new THREE.Mesh(g, reachMat); m.position.y = -.127; m.renderOrder = -7.5; m.name = 'island-sea-reach'; root.add(m); return m; })();

    // turquoise shallows, painted from the depth of the water: wide over sand, a thin rim under rock
    const SW = Math.round(W * S.shallowTexel), SH = Math.round(D * S.shallowTexel); let shallows;
    { const cv = canvasOf(SW, SH), ctx = cv.getContext('2d'), img = ctx.createImageData(SW, SH), px = img.data, G = S.shallows;
      for (let py = 0; py < SH; py++) for (let pxi = 0; pxi < SW; pxi++) {
        const x = X0 + (pxi + .5) / S.shallowTexel, z = Z0 + (py + .5) / S.shallowTexel, h = grid(H, x, z), o = (py * SW + pxi) * 4;
        if (h < -2.9 || h > .3) { px[o] = 12 * G; px[o + 1] = 84 * G; px[o + 2] = 122 * G; px[o + 3] = 0; continue; }
        const dep = Math.max(0, -h), t1 = sm(0, 1.1, dep), t2 = sm(1.1, 2.3, dep);
        let r = lerp(lerp(96, 28, t1), 12, t2), g = lerp(lerp(222, 170, t1), 84, t2), b = lerp(lerp(204, 176, t1), 122, t2), a = lerp(lerp(.9, .74, t1), .4, t2) * (1 - sm(2.2, 2.85, dep));
        const reef = sm(.52, .72, fbm(x * .13 + 2, z * .13 + 8, 2)) * sm(.35, .8, dep) * sm(2.4, 1.6, dep);   // dark reef and weed in the green
        r = lerp(r, 14, reef * .8); g = lerp(g, 74, reef * .8); b = lerp(b, 88, reef * .8); a = Math.min(1, a + reef * .12);
        const lace = sm(.16, .02, dep) * (.55 + .45 * vnoise(x * 1.3, z * 1.3));                                // the wet white edge
        r = lerp(r, 226, lace); g = lerp(g, 246, lace); b = lerp(b, 238, lace);
        const sand = G * (.93 + .14 * vnoise(x * .8 + 4, z * .8));
        px[o] = Math.min(255, r * sand); px[o + 1] = Math.min(255, g * sand); px[o + 2] = Math.min(255, b * sand); px[o + 3] = 255 * a * sm(0, 10, rectDist(x, z));   // and none of it up against the map
      }
      ctx.putImageData(img, 0, 0);
      const g = flat([X0, X0 + W], [Z0, Z0 + D], null, () => {}); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 1, 1], 2));
      shallows = new THREE.Mesh(g, new THREE.MeshBasicMaterial(over(1, {map: texOf(cv, {aniso: 2})})));
      shallows.position.y = -.125; shallows.renderOrder = -7; shallows.name = 'island-shallows'; root.add(shallows); heavy.push(shallows); }

    // moonlit crests: short bright streaks (their alpha) times slow drifting patches, so they come and go
    const crestTex = (() => { const n = 512, cv = canvasOf(n, n), c = cv.getContext('2d'); c.lineCap = 'round';
      for (let i = 0; i < 330; i++) { const x = rand() * n, y = rand() * n, len = 8 + rand() * rand() * 46, a = (rand() - .5) * .5, w = 1 + rand() * 2.2, al = .25 + rand() * .75, bow = (rand() - .5) * len * .3;
        const dx = Math.cos(a) * len / 2, dy = Math.sin(a) * len / 2; c.strokeStyle = `rgba(255,255,255,${al.toFixed(3)})`; c.lineWidth = w;
        for (const ox of [-n, 0, n]) for (const oy of [-n, 0, n]) { if (x + ox < -60 || x + ox > n + 60 || y + oy < -60 || y + oy > n + 60) continue;
          c.beginPath(); c.moveTo(x + ox - dx, y + oy - dy); c.quadraticCurveTo(x + ox, y + oy + bow, x + ox + dx, y + oy + dy); c.stroke(); } }
      c.fillStyle = 'rgba(255,255,255,.9)'; for (let i = 0; i < 420; i++) { const x = rand() * n, y = rand() * n, r = .6 + rand() * 1.1; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); }
      return texOf(cv, {repeat: true, aniso: 4}); })();
    const patchTex = (() => { const n = 256, cv = canvasOf(n, n), c = cv.getContext('2d'), img = c.createImageData(n, n), px = img.data;
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const u = x / n, v = y / n, o = (y * n + x) * 4;
        const k = .12 + .88 * sm(.36, .7, pnoise(u * 4, v * 4, 4, 4) * .55 + pnoise(u * 8 + .5, v * 8, 8, 8) * .3 + pnoise(u * 16, v * 16 + .5, 16, 16) * .15);
        px[o] = px[o + 1] = px[o + 2] = 255 * k; px[o + 3] = 255; }
      c.putImageData(img, 0, 0); const t = texOf(cv, {repeat: true, data: true}); t.repeat.setScalar(S.sea.tile / S.sea.patch); t.rotation = .5; return t; })();
    const shimmerMat = new THREE.MeshBasicMaterial(over(2, {map: crestTex, alphaMap: patchTex, color: S.sea.color, vertexColors: true, opacity: 0}));
    const shimmer = new THREE.Mesh(frameGeo, shimmerMat); shimmer.position.y = -.12; shimmer.renderOrder = -6; shimmer.name = 'island-sea-crests'; root.add(shimmer);
    // The same crests (and the blue reach) over the map's own water, only while he's in the air: from up there it's one sea.
    const dropSea = (() => { const pos = [], uv = [], uv2 = [], col = [], idx = [];
      for (let y = 0; y < mapH; y++) for (let x = 0; x < mapW;) {
        if (level.tileAt(x, y).name !== 'water') { x++; continue; }
        let x1 = x; while (x1 < mapW && level.tileAt(x1, y).name === 'water') x1++;
        const a = pos.length / 3; for (const [px, pz] of [[x, y], [x, y + 1], [x1, y + 1], [x1, y]]) { pos.push(px, 0, pz); uv.push(px / S.sea.tile, pz / S.sea.tile); uv2.push(...reachUv(px, pz)); moonRoad(px, pz, col); }
        idx.push(a, a + 1, a + 2, a, a + 2, a + 3); x = x1; }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); g.setIndex(idx);
      const m = new THREE.Mesh(g, shimmerMat); m.position.y = -.04; m.renderOrder = -6; m.visible = false; m.name = 'island-sea-crests-map'; root.add(m);
      const g2 = new THREE.BufferGeometry(); g2.setAttribute('position', g.attributes.position); g2.setAttribute('uv', new THREE.Float32BufferAttribute(uv2, 2)); g2.setIndex(idx);
      const m2 = new THREE.Mesh(g2, reachMat); m2.position.y = -.05; m2.renderOrder = -7.5; m2.visible = false; m2.name = 'island-sea-reach-map'; root.add(m2); return {crests: m, reach: m2}; })();

    // surf: foam lines that run up the shelf to the shore (v is the depth of the water, the texture scrolls along it)
    const foamTex = (() => { const fw = 256, fh = 128, cv = canvasOf(fw, fh), c = cv.getContext('2d'), img = c.createImageData(fw, fh), px = img.data;
      for (let y = 0; y < fh; y++) for (let x = 0; x < fw; x++) { let a = 0;
        for (const [t0, amp] of [[.22, 1], [.72, .8]]) {
          const yb = t0 * fh + 5 * Math.sin(x / fw * TAU * 2 + t0 * 9) + 2.5 * Math.sin(x / fw * TAU * 5 + 1.7); let dy = y - yb; dy -= Math.round(dy / fh) * fh;   // + is seaward
          const brk = pnoise(x / fw * 8, y / fh * 4 + t0 * 3, 8, 4), front = dy < 0 ? sm(-1.6, 0, dy) : Math.exp(-dy / (3 + 5 * brk));
          const lace = dy > 0 ? Math.exp(-dy / 16) * sm(.5, .75, pnoise(x / fw * 32, y / fh * 16, 32, 16)) * .55 : 0;
          a = Math.max(a, amp * (front * sm(.22, .5, brk) + lace)); }
        const o = (y * fw + x) * 4; px[o] = px[o + 1] = px[o + 2] = 255; px[o + 3] = 255 * Math.min(1, a); }
      c.putImageData(img, 0, 0); return texOf(cv, {repeat: true, aniso: 2}); })();
    const surfMat = new THREE.MeshBasicMaterial(over(3, {map: foamTex, vertexColors: true, color: 0xdff4f2}));
    { const sid = new Int32Array(GN).fill(-1), pos = [], uv = [], col = [], idx = [], SD = S.surf.depth;
      const vert = q => { if (sid[q] < 0) { const x = X0 + (q % GX) * cs, z = Z0 + ((q / GX) | 0) * cs, v = clamp(-H[q] / SD, 0, 1); sid[q] = pos.length / 3; pos.push(x, 0, z); uv.push((x + z * .37) / 22, v * S.surf.bands);
        col.push(1, 1, 1, Math.pow(1 - v, 1.15) * sm(0, 10, rectDist(x, z)) * (.6 + .4 * Cg[q])); } return sid[q]; };
      for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const q = j * GX + i, a = H[q], b = H[q + 1], c = H[q + GX], d = H[q + GX + 1];
        if (Math.min(a, b, c, d) > 0 || Math.max(a, b, c, d) < -SD) continue;
        const v0 = vert(q), v1 = vert(q + GX), v2 = vert(q + GX + 1), v3 = vert(q + 1); idx.push(v0, v1, v2, v0, v2, v3); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); g.setIndex(idx);
      const surf = new THREE.Mesh(g, surfMat); surf.position.y = -.11; surf.renderOrder = -5; surf.name = 'island-surf'; root.add(surf); heavy.push(surf); }

    // ------------------------------------------------------------------ building: three merged meshes
    // solid (lit by the moon, coloured by vertex), lit (windows, pools, lanterns: their own light) and gilt.
    const bucket = () => ({pos: [], col: [], idx: [], n: 0}), solid = bucket(), lit = bucket(), gilt = bucket();
    const tM = new THREE.Matrix4(), tQ = new THREE.Quaternion(), tE = new THREE.Euler(), tP = new THREE.Vector3(), tS = new THREE.Vector3(), tV = new THREE.Vector3(), tC = new THREE.Color();
    function put(b, geo, color, x, y, z, sx = 1, sy = 1, sz = 1, ry = 0, rx = 0, rz = 0, gain = 1) {
      tM.compose(tP.set(x, y, z), tQ.setFromEuler(tE.set(rx, ry, rz, 'YXZ')), tS.set(sx, sy, sz));
      const A = geo.attributes.position, I = geo.index, base = b.n; tC.set(color);
      for (let i = 0; i < A.count; i++) { tV.fromBufferAttribute(A, i).applyMatrix4(tM); b.pos.push(tV.x, tV.y, tV.z); b.col.push(tC.r * gain, tC.g * gain, tC.b * gain); }
      if (I) for (let i = 0; i < I.count; i++) b.idx.push(base + I.getX(i)); else for (let i = 0; i < A.count; i++) b.idx.push(base + i);
      b.n += A.count;
    }
    const geoOf = b => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(b.col, 3)); g.setIndex(b.idx); return g; };
    const GEO = {box: new THREE.BoxGeometry(1, 1, 1), pane: new THREE.PlaneGeometry(1, 1), dome: new THREE.SphereGeometry(1, 16, 8, 0, TAU, 0, Math.PI / 2),
      ring: new THREE.RingGeometry(.88, 1, 28).rotateX(-Math.PI / 2), rock: new THREE.IcosahedronGeometry(1, 0)};
    const cyls = {}, cylGeo = (n, ratio) => cyls[n + ':' + ratio.toFixed(3)] || (cyls[n + ':' + ratio.toFixed(3)] = new THREE.CylinderGeometry(ratio, 1, 1, n));
    const hips = {}, hipGeo = inset => { const k = inset.toFixed(3); if (!hips[k]) { const g = new THREE.BufferGeometry();   // a hipped roof on a unit base, ridge along x
      g.setAttribute('position', new THREE.Float32BufferAttribute([-.5, 0, -.5, .5, 0, -.5, .5, 0, .5, -.5, 0, .5, -.5 + inset, 1, 0, .5 - inset, 1, 0], 3)); g.setIndex([3, 2, 5, 3, 5, 4, 1, 0, 4, 1, 4, 5, 0, 3, 4, 2, 1, 5]); hips[k] = g; } return hips[k]; };
    const arcade = (len, bays, high, spring, deep) => { const sh = new THREE.Shape(), pitch = len / bays, r = pitch / 2 - .36;   // a wall of round arches, as one outline
      sh.moveTo(0, 0); sh.lineTo(0, high); sh.lineTo(len, high); sh.lineTo(len, 0);
      for (let i = bays - 1; i >= 0; i--) { const c = (i + .5) * pitch; sh.lineTo(c + r, 0); sh.lineTo(c + r, spring); sh.absarc(c, spring, r, 0, Math.PI, false); sh.lineTo(c - r, 0); }
      sh.lineTo(0, 0); return new THREE.ExtrudeGeometry(sh, {depth: deep, bevelEnabled: false, curveSegments: 5}); };
    const WARM = 0xffc77a, AMBER = 0xffab52, COOL = 0xcfe4ff, CREAM = 0xd9cfb6, CREAM2 = 0xbfb49b, TRIM = 0xefe7d2, TERRA = 0xa84e2c, TERRA2 = 0x8c3f24, STONE = 0x8f897c, TIMBER = 0x6e563c,
      CONC = 0x74757a, DARK = 0x2a2d33, WHITE = 0xe9e6dc, RED = 0xb8322a, YELLOW = 0xd6a021, STEEL = 0x8a8c90, POOL = 0x14c4c2;
    // the little lights, gathered as they're built: [x, y, z]
    const paneGlow = [], lamps = [], smalls = [], floods = [], tints = [], tintCol = [], blinks = [];
    const tint = (x, y, z, color, k = 1) => { tints.push([x, y, z]); tC.set(color); tintCol.push(tC.r * k, tC.g * k, tC.b * k); };
    const litColor = () => rand() < .14 ? COOL : rand() < .5 ? WARM : AMBER;
    // A place to build at: local x east, z south, y up from its ground, turned by rot.
    function frame(ox, oy, oz, rot = 0) {
      const c = Math.cos(rot), s = Math.sin(rot), wx = (x, z) => ox + x * c + z * s, wz = (x, z) => oz - x * s + z * c;
      const F = {wx, wz,
        at: (x, y, z) => [wx(x, z), oy + y, wz(x, z)],
        box(b, col, x, y, z, w, h, d, ry = 0, gain = 1, rx = 0) { put(b, GEO.box, col, wx(x, z), oy + y + h / 2, wz(x, z), w, h, d, rot + ry, rx, 0, gain); },
        cyl(b, col, x, y, z, rTop, rBot, h, n = 8, gain = 1) { put(b, cylGeo(n, rTop / rBot), col, wx(x, z), oy + y + h / 2, wz(x, z), rBot, h, rBot, rot, 0, 0, gain); },
        roof(b, col, x, y, z, w, h, d, ry = 0) { put(b, hipGeo(Math.min(.5, d / w / 2)), col, wx(x, z), oy + y, wz(x, z), w, h, d, rot + ry); },
        dome(b, col, x, y, z, r, squash = 1) { put(b, GEO.dome, col, wx(x, z), oy + y, wz(x, z), r, r * squash, r); },
        pane(x, y, z, ry = 0, w = .9, h = 1.2, col = WARM, glow = true) { put(lit, GEO.pane, col, wx(x, z), oy + y, wz(x, z), w, h, 1, rot + ry); if (glow) paneGlow.push([wx(x, z), oy + y, wz(x, z)]); },
        panes(a, b, n, y, ry, w, h, chance = .8) { for (let k = 0; k < n; k++) if (rand() < chance) F.pane(n > 1 ? lerp(a[0], b[0], k / (n - 1)) : a[0], y, n > 1 ? lerp(a[1], b[1], k / (n - 1)) : a[1], ry, w, h, litColor()); },
      };
      return F;
    }
    // soft pools of light lying on level ground (no light: an additive quad)
    const dec = {pos: [], uv: [], col: [], idx: []};
    const decal = (x, y, z, w, d, color, k) => { const a = dec.pos.length / 3; tC.set(color); dec.pos.push(x - w / 2, y, z - d / 2, x - w / 2, y, z + d / 2, x + w / 2, y, z + d / 2, x + w / 2, y, z - d / 2); dec.uv.push(0, 0, 0, 1, 1, 1, 1, 0);
      for (let i = 0; i < 4; i++) dec.col.push(tC.r * k, tC.g * k, tC.b * k); dec.idx.push(a, a + 1, a + 2, a, a + 2, a + 3); };

    // the compound: the long cream villa under terracotta, its wings, the arcade, the gold dome
    const V = frame(cx, cy, cz);
    V.box(solid, CREAM, 0, -.5, 0, 30, 8, 14); V.box(solid, TRIM, 0, 7.3, 0, 30.9, .32, 14.9); V.roof(solid, TERRA, 0, 7.62, 0, 31.8, 2.5, 15.8);
    V.cyl(solid, CREAM, 0, 7.6, 0, 5.2, 5.5, 3.7, 16); V.cyl(solid, TRIM, 0, 11.2, 0, 5.6, 5.6, .25, 16);
    V.dome(gilt, 0xffffff, 0, 11.4, 0, 5.2); V.cyl(gilt, 0xffffff, 0, 16.4, 0, .7, .9, .9, 8); V.cyl(gilt, 0xffffff, 0, 17.3, 0, .001, .45, 2.3, 8);
    for (const sx of [-1, 1]) {
      V.box(solid, CREAM, sx * 16, -.5, -6, 5, 10.6, 5); V.box(solid, TRIM, sx * 16, 10, -6, 5.5, .28, 5.5); V.roof(solid, TERRA, sx * 16, 10.26, -6, 6.2, 2.7, 6.2);   // the corner towers
      V.pane(sx * 16, 8.3, -3.44, 0, .9, 1.4); V.pane(sx * 18.56, 8.3, -6, sx * Math.PI / 2, .9, 1.4);
      V.box(solid, CREAM, sx * 17.5, -.5, 4.5, 9, 6.1, 19); V.box(solid, TRIM, sx * 17.5, 5.5, 4.5, 9.6, .25, 19.6); V.roof(solid, TERRA, sx * 17.5, 5.74, 4.5, 20.4, 2.1, 10.2, Math.PI / 2);   // the wings
      V.panes([sx * 22.06, -3.2], [sx * 22.06, 12.4], 6, 1.7, sx * Math.PI / 2, .9, 1.3); V.panes([sx * 22.06, -3.2], [sx * 22.06, 12.4], 6, 4.1, sx * Math.PI / 2, .9, 1.1, .6);
      V.panes([sx * 12.94, 10.9], [sx * 12.94, 13.1], 2, 2, -sx * Math.PI / 2, .9, 2.2, 1); V.panes([sx * 17.5 - 2.2, 14.06], [sx * 17.5 + 2.2, 14.06], 2, 1.7, 0, 1, 1.5, 1); V.panes([sx * 17.5 - 2.2, 14.06], [sx * 17.5 + 2.2, 14.06], 2, 4.1, 0, .9, 1.1);
      V.box(solid, TRIM, sx * 17.5, 3.1, 14.5, 5.4, .18, 1); V.box(solid, CREAM2, sx * 9, 8.3, sx * 3, 1.1, 2.7, 1.1); V.cyl(solid, TERRA2, sx * 9, 11, sx * 3, .3, .4, .5, 6);       // a balcony; a chimney (who needs one)
    }
    put(solid, arcade(26, 9, 4.4, 2.4, .55), CREAM, V.wx(-13, 9.4), cy, V.wz(-13, 9.4));                 // the arcade across the court
    V.box(solid, TERRA2, 0, 4.5, 8.3, 26.6, .22, 3.2, 0, 1, .2);                                         // and its lean-to roof
    V.panes([-11.55, 7.06], [11.55, 7.06], 9, 2, 0, 1.1, 2.3, .9); V.panes([-11.55, 7.06], [11.55, 7.06], 9, 5.9, 0, .9, 1.2); V.panes([-12, -7.06], [12, -7.06], 9, 5.4, Math.PI, .9, 1.2, .55);
    for (let a = 0; a < 12; a++) { const t = a / 12 * TAU; V.pane(Math.cos(t) * 5.56, 9.5, Math.sin(t) * 5.56, -t + Math.PI / 2, .8, 1.3); }   // round the drum
    V.box(solid, CREAM2, 3, -.5, -10.5, 14, 4.2, 6); V.box(solid, STONE, 3, 3.7, -10.5, 14.6, .25, 6.6); V.box(solid, STEEL, 0, 3.95, -10.5, 1.4, .7, 1.2); V.box(solid, STEEL, 6, 3.95, -11, 1.4, .7, 1.2);   // the service block
    V.cyl(solid, STONE, 0, 0, 12, 1.7, 1.8, .5, 12); V.cyl(lit, 0x56d8d0, 0, .5, 12, 1.4, 1.4, .05, 12, .8); V.cyl(solid, STONE, 0, .5, 12, .22, .3, 1.2, 6);                                                    // the fountain
    decal(cx, cy + .25, cz + 9, 60, 30, 0xffa858, .24); decal(cx, cy + .25, cz - 16, 54, 26, 0xffa858, .18);

    // the infinity pool on the plateau's rim, its terrace and pavilions
    const Pl = frame(cx, cy, -22.05);
    Pl.box(solid, TRIM, 0, 0, -3.75, 27.2, .22, .6); Pl.box(solid, TRIM, -13.3, 0, 0, .6, .22, 6.9); Pl.box(solid, TRIM, 13.3, 0, 0, .6, .22, 6.9);
    Pl.box(lit, POOL, 0, .02, .55, 26, .12, 8);   // out over the terrace wall
    for (let k = 0; k < 6; k++) Pl.cyl(lit, 0xbffcf4, -10.5 + k * 4.2, .1, -1.5 + (k % 2) * 3, .55, .55, .06, 10, 1.5);       // the lights under the water
    Pl.box(lit, 0x4fe6da, 0, S.garden - cy + .1, 4.68, 26, cy - S.garden, .1, 0, .8); Pl.box(solid, CREAM2, 0, S.garden - cy - .05, 5.4, 27, .45, 1.3); Pl.box(lit, 0x2fb8b4, 0, S.garden - cy + .38, 5.4, 26.2, .06, .9, 0, .7);   // over the edge, down the wall, into the trough
    // the terrace walls: the plateau's over the garden, the garden's over the quay; steps up each, lights along the tops
    { const G = S.garden, Wl = frame(0, 0, 0);
      Wl.box(solid, CREAM2, 74, G - .6, -17.9, 55, cy - G + .65, .9); for (const sx of [-1, 1]) Wl.box(solid, TRIM, 74 + sx * 20.5, cy + .05, -17.9, 14.4, .14, 1.1);
      Wl.box(solid, CREAM2, 74, 0, -14.25, 51, G + .05, .9); Wl.box(solid, TRIM, 74, G + .05, -14.25, 51.4, .14, 1.1);
      for (let k = 0; k < 6; k++) { Wl.box(solid, TRIM, 74, .5, -12.3 - k * .42, 3.2, (k + 1) * (G - .5) / 6, .42);                    // quay to garden
        for (const sx of [-1, 1]) Wl.box(solid, TRIM, 74 + sx * (19.6 - k * .55), G, -16.85, .55, (k + 1) * (cy - G) / 6, 1.2); }           // garden to terrace, either side of the pool
      for (let x = 48; x <= 100; x += 6.5) if (Math.abs(x - 74) > 13.5) { Wl.box(lit, 0xffd9a0, x, cy + .19, -17.9, .2, .32, .2); smalls.push([x, cy + .75, -17.9]); }
      for (let x = 51; x <= 97; x += 9.2) { Wl.box(lit, 0xffd9a0, x, G + .19, -14.25, .2, .32, .2); smalls.push([x, G + .75, -14.25]); } }
    for (let k = 0; k < 8; k++) { const x = -10.5 + k * 3; Pl.box(solid, WHITE, x, 0, -5.6, .75, .28, 1.9);
      if (k % 2) { Pl.cyl(solid, STEEL, x + 1.5, 0, -6.4, .05, .05, 2.1, 5); Pl.cyl(solid, k % 4 === 1 ? 0xf2eee2 : TERRA, x + 1.5, 2, -6.4, .001, 1.5, .55, 8); } }
    for (const sx of [-1, 1]) { const Pv = frame(cx + sx * 17.5, cy, -22.05);
      for (const [px, pz] of [[-1.9, -1.9], [1.9, -1.9], [1.9, 1.9], [-1.9, 1.9]]) Pv.cyl(solid, TRIM, px, 0, pz, .14, .14, 2.7, 6);
      Pv.roof(solid, TERRA, 0, 2.7, 0, 5.2, 1.4, 5.2); Pv.box(lit, AMBER, 0, 2.2, 0, .3, .3, .3); smalls.push(Pv.at(0, 2.1, 0));
      Pl.box(solid, TRIM, sx * 18.2, 0, 3.75, 8.6, .85, .3); Pl.box(solid, TRIM, sx * 22.4, 0, -1.2, .3, .85, 9.6); }
    decal(cx, cy + .3, -22, 46, 22, 0x39e6d8, .2);

    // the striped temple on its hill (DESIGN.md): blue and white bands, a gold dome
    const stripes = (() => { const cv = canvasOf(8, 64), c = cv.getContext('2d');
      for (let i = 0; i < 8; i++) { c.fillStyle = i % 2 ? '#e8e2d2' : '#2f5b9a'; c.fillRect(0, i * 8, 8, 8); }
      const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t; })();
    const T = frame(tx, ty, tz);
    T.box(solid, 0x8a8478, 0, -.7, 0, 12, 1, 12); T.box(solid, 0x9a9486, 0, 0, 0, 9, 1, 9); T.box(solid, 0x9a9486, 0, -.3, 5.4, 3.4, .65, 1.6); T.box(solid, 0x9a9486, 0, -.55, 6.7, 3.4, .5, 1.3);
    const body = new THREE.Mesh(new THREE.BoxGeometry(7, 6, 7), new THREE.MeshLambertMaterial({map: stripes, emissive: 0xffffff, emissiveMap: stripes, emissiveIntensity: S.night}));
    body.material.userData.night = S.night; dimmed.push(body.material); body.position.set(tx, ty + 4, tz); body.name = 'island-temple'; root.add(body); heavy.push(body);
    T.dome(gilt, 0xffffff, 0, 7, 0, 3.2);
    for (const [px, pz] of [[-3.9, -3.9], [3.9, -3.9], [3.9, 3.9], [-3.9, 3.9]]) { T.cyl(solid, CREAM, px, 1, pz, .22, .26, 5.2, 6); T.cyl(gilt, 0xffffff, px, 6.2, pz, .001, .32, .8, 6); }
    T.pane(0, 2.5, 3.56, 0, 1.1, 2.4); T.pane(-3.56, 3, 0, -Math.PI / 2); T.pane(3.56, 3, 0, Math.PI / 2);
    for (const sx of [-1, 1]) { T.cyl(solid, STONE, sx * 2.6, 1, 5.2, .3, .2, .9, 6); T.box(lit, 0xff8a3a, sx * 2.6, 1.9, 5.2, .35, .35, .35, 0, 1.3); floods.push(T.at(sx * 2.6, 2.3, 5.2)); }   // braziers by the door
    decal(tx, ty + .2, tz + 3, 26, 26, 0xffa050, .3);

    // the lighthouse on the south-west head, candy-striped, and the keeper's cottage
    const Lh = frame(lx, ly, lz); let lampY = .8;
    Lh.cyl(solid, STONE, 0, -.6, 0, 2.7, 3, 1.4, 12);
    for (const [rTop, rBot, h, col] of [[1.78, 2, 3.4, WHITE], [1.6, 1.78, 2.6, RED], [1.4, 1.6, 3.4, WHITE], [1.25, 1.4, 2.6, RED]]) { Lh.cyl(solid, col, 0, lampY, 0, rTop, rBot, h, 12); lampY += h; }
    Lh.cyl(solid, DARK, 0, lampY, 0, 2, 1.7, .35, 12); Lh.cyl(lit, 0xfff2c4, 0, lampY + .35, 0, 1.05, 1.05, 1.5, 10, 1.5); Lh.cyl(solid, RED, 0, lampY + 1.85, 0, .001, 1.4, 1.2, 10);
    Lh.pane(0, 4.4, 1.86, 0, .45, .8); Lh.pane(0, 8.6, 1.6, 0, .45, .8);
    lampY += ly + 1.1;
    const Kc = frame(lx + 5.2, ly, lz + 1.4, .3); Kc.box(solid, CREAM, 0, -.4, 0, 4.6, 3, 3.4); Kc.roof(solid, TERRA, 0, 2.6, 0, 5.4, 1.4, 4.2); Kc.pane(-.9, 1.3, 1.72, 0, .9, 1.1); Kc.pane(1, 1.3, 1.72, 0, .9, 1.1, AMBER);

    // the helipad on the ridge: an octagon, the ring and the H, green edge lights, a red beacon on its mast
    const Hp = frame(hx, hy, hz);
    Hp.cyl(solid, 0x4a4d52, 0, -.5, 0, 6.6, 6.9, .85, 8); put(solid, GEO.ring, 0xe8e4d8, hx, hy + .37, hz, 4.7, 1, 4.7);
    Hp.box(solid, 0xe8e4d8, -1.2, .35, 0, .5, .04, 3.4); Hp.box(solid, 0xe8e4d8, 1.2, .35, 0, .5, .04, 3.4); Hp.box(solid, 0xe8e4d8, 0, .35, 0, 2.4, .04, .5);
    for (let a = 0; a < 8; a++) { const t = (a + .5) / 8 * TAU, px = Math.cos(t) * 6.2, pz = Math.sin(t) * 6.2; Hp.box(lit, 0x5dff9a, px, .35, pz, .25, .18, .25); tint(hx + px, hy + .7, hz + pz, 0x5dff9a, .9); }
    Hp.cyl(solid, STEEL, 6.8, 0, -3.4, .08, .1, 4.6, 6); Hp.box(lit, 0xff3a30, 6.8, 4.6, -3.4, .3, .3, .3); blinks.push({at: Hp.at(6.8, 4.9, -3.4), color: 0xff3a30, rate: 1.1, phase: 0, beacon: true});
    Hp.cyl(solid, STEEL, -6.6, 0, 3.6, .06, .08, 3.2, 5); Hp.box(solid, 0xff7a2a, -5.8, 2.9, 3.6, 1.6, .34, .34);
    decal(hx, hy + .45, hz, 24, 24, 0x9fffd0, .2);

    // guest cabanas on the spurs: each turned to look down its own slope, a deck on stilts, a plunge pool
    CABANAS.forEach(([x, z], i) => {
      const gx = heightAt(x + 4, z) - heightAt(x - 4, z), gz = heightAt(x, z + 4) - heightAt(x, z - 4), Cb = frame(x, cabanaY[i], z, Math.atan2(-gx, -gz));
      Cb.box(solid, CREAM, 0, -.4, -.4, 5, 3, 3.8); Cb.roof(solid, i % 3 === 2 ? TERRA2 : TERRA, 0, 2.6, -.4, 6.2, 1.5, 5);
      Cb.box(solid, TIMBER, 0, -.22, 3, 5.6, .22, 3.2); Cb.box(solid, 0x4a3a28, 0, .55, 4.5, 5.6, .08, .08);
      for (const sx of [-1, 1]) Cb.cyl(solid, 0x4a3a28, sx * 2.5, -3, 4.3, .12, .12, 2.9, 5);
      Cb.pane(-1.2, 1.3, 1.52, 0, 1, 1.4, WARM); if (rand() < .75) Cb.pane(1.2, 1.3, 1.52, 0, 1, 1.4, AMBER);
      Cb.box(lit, 0x35d6cc, 1.5, 0, 3.2, 1.7, .06, 1.5, 0, .9); tint(...Cb.at(1.5, .3, 3.2), 0x35d6cc, .5); smalls.push(Cb.at(-2.3, 2.1, 1.7));
    });

    // the guardhouse where the drive leaves the shore: a barrier across it, a floodlight
    const Gd = frame(144, heightAt(144, -14.6), -14.6);
    Gd.box(solid, CREAM, 0, -.3, 0, 3.6, 2.9, 3); Gd.box(solid, DARK, 0, 2.6, .4, 4.6, .22, 4.4); Gd.pane(0, 1.5, 1.52, 0, 1.6, .9, COOL); Gd.pane(1.82, 1.5, 0, Math.PI / 2, 1.2, .9, COOL);
    Gd.cyl(solid, STEEL, 2.3, 0, 2.3, .14, .14, 1.2, 6); for (let k = 0; k < 5; k++) Gd.box(solid, k % 2 ? WHITE : RED, 2.3, 1, 2.9 + k * .85, .14, .14, .85);
    Gd.cyl(solid, STEEL, -1.6, 0, 2.2, .07, .09, 4.2, 6); floods.push(Gd.at(-1.6, 4.3, 2.2)); decal(144, .75, -11.4, 18, 13, 0xffb46a, .3);

    // the harbour: the quay along the south shore, a warehouse, fuel, boxes, two cranes, and the
    // causeway that carries the map's east walkway on to the island
    const Qy = frame(0, 0, 0);
    Qy.box(solid, CONC, 94, -1.4, -5, 88, 1.9, 3.6); Qy.box(solid, 0xc9b458, 94, .5, -3.36, 88, .1, .28);
    for (let x = 51.5; x < 138; x += 3.6) Qy.cyl(solid, 0x3d3026, x, -1.4, -3.05, .2, .2, 2.1, 6);
    for (let x = 54; x < 138; x += 7.2) Qy.cyl(solid, DARK, x, .5, -3.9, .16, .22, .4, 6);
    for (let x = 56; x < 136; x += 13) { Qy.cyl(solid, STEEL, x, .5, -6.5, .06, .09, 3.6, 5); Qy.box(solid, STEEL, x, 4, -6.1, .1, .1, .9); Qy.box(lit, AMBER, x, 3.82, -5.75, .3, .16, .4); floods.push([x, 4.1, -5.8]); }
    const Wh = frame(62, .5, -10.6); Wh.box(solid, 0xa7a294, 0, -.2, 0, 13, 3.6, 5.2); Wh.roof(solid, 0x55676a, 0, 3.4, 0, 13.8, 1.3, 6); Wh.box(solid, DARK, 2, 0, 2.62, 3.4, 2.6, .1); Wh.pane(-3.5, 2.2, 2.66, 0, 2.6, .6, WARM); Wh.pane(2, 2.9, 2.7, 0, 3, .3, AMBER);
    for (const x of [84, 88.2]) { Qy.cyl(solid, WHITE, x, .5, -11.2, 1.5, 1.5, 2.8, 12); Qy.dome(solid, WHITE, x, 3.3, -11.2, 1.5, .35); } Qy.box(solid, STEEL, 86.1, 1.2, -11.2, 1.4, .18, .18);
    [0x9a3b2e, 0x2f5d7a, 0x3d6b4a, 0xb58a2c, 0x7a7d82, 0x9a3b2e].forEach((col, k) => { const x = 98 + (k % 3) * 5.6, z = -11.7 + Math.floor(k / 3) * 2.6; Qy.box(solid, col, x, .5, z, 5.2, 2.3, 2.25);
      if (k === 0 || k === 4) Qy.box(solid, k ? 0x2f5d7a : 0xb58a2c, x + .2, 2.8, z, 5.2, 2.3, 2.25); });
    for (const [x, slew] of [[72, -1.15], [120, 1.15]]) { const Cn = frame(x, .5, -5.2, slew);   // slewed along the quay: the jib never hangs over the map
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) Cn.box(solid, YELLOW, sx * 1.3, 0, sz * 1.1, .32, 4.2, .32);
      Cn.box(solid, YELLOW, 0, 4.2, 0, 3.3, .3, 2.9); Cn.box(solid, 0x343840, 0, 4.5, -.2, 2, 1.7, 2.2); Cn.pane(0, 5.4, .92, 0, 1.4, .6, WARM, false);
      Cn.box(solid, YELLOW, 0, 6.2, -.7, .5, 4.6, .5); Cn.box(solid, YELLOW, 0, 8.9, 4.4, .4, .4, 12, 0, 1, -.36); Cn.box(solid, 0x343840, 0, 6.3, -2.1, 1.7, 1.3, 1.3);
      Cn.box(solid, DARK, 0, 6.2, 9.9, .06, 5, .06); Cn.box(solid, YELLOW, 0, 5.8, 9.9, .5, .5, .5);
      blinks.push({at: Cn.at(0, 11, -.7), color: 0xff3a30, rate: .8, phase: x}); }
    Qy.box(solid, TIMBER, 158, -.32, -3.9, 2.6, .32, 7.8);
    for (const z of [-7, -5, -3, -1]) for (const x of [156.85, 159.15]) Qy.cyl(solid, 0x3d3026, x, -1.4, z, .16, .16, 2, 6);
    for (const z of [-7.2, -1.6]) { Qy.cyl(solid, STEEL, 159.1, 0, z, .05, .06, 1.3, 5); smalls.push([159.1, 1.4, z]); }
    for (const x of [156.8, 159.2]) Qy.cyl(solid, STEEL, x, 0, -.45, .09, .09, 2, 6);                                                  // a shut gate where the map's walkway ends: the way on is closed
    for (const y of [.55, 1.25]) for (let k = 0; k < 4; k++) Qy.box(solid, k % 2 ? WHITE : RED, 157.1 + k * .6, y, -.45, .6, .16, .1);
    Qy.box(lit, 0xff3a30, 158, 2, -.45, .22, .22, .22); tint(158, 2.15, -.45, 0xff3a30, .8);
    decal(94, .62, -8.4, 96, 14, 0xffa860, .26);

    // the tender jetty: from the beach of Sleigh Bay out west of the map, a boathouse at its root
    let jettyHead = null;
    { const J = [[-2.5, -26.8], [-6, -14], [-10, 0], [-12.5, 14]]; let last = null;
      for (let i = 0; i < J.length - 1; i++) { const [ax, az] = J[i], [bx, bz] = J[i + 1], len = Math.hypot(bx - ax, bz - az), Jf = frame((ax + bx) / 2, 0, (az + bz) / 2, Math.atan2(bx - ax, bz - az));
        Jf.box(solid, TIMBER, 0, .42, 0, 1.9, .18, len + .4);
        for (let s = -len / 2 + .6; s < len / 2; s += 2.8) { for (const sx of [-1, 1]) Jf.cyl(solid, 0x3d3026, sx * .85, -1.3, s, .13, .13, 2.05, 5);
          if (Math.round(s / 2.8) % 2 === 0) { Jf.cyl(solid, 0x3d3026, .85, .6, s, .05, .05, 1, 4); smalls.push(Jf.at(.85, 1.75, s)); } }
        last = frame(bx, 0, bz, Math.atan2(bx - ax, bz - az)); }
      last.box(solid, TIMBER, 0, .42, 1.2, 7.5, .18, 2.2); for (const sx of [-1, 1]) { last.cyl(solid, 0x3d3026, sx * 3.5, -1.3, 1.2, .14, .14, 2.3, 5); smalls.push(last.at(sx * 3.5, 1.5, 1.2)); }
      jettyHead = last;
      const Bh = frame(2.5, .9, -28.6, -.2); Bh.box(solid, 0x7a5e42, 0, -.4, 0, 5.4, 3.1, 4); Bh.roof(solid, 0x4f5d58, 0, 2.7, 0, 6.2, 1.4, 4.8); Bh.box(solid, DARK, 0, 0, 2.02, 3, 2.1, .1); Bh.pane(2, 1.5, 2.04, 0, .7, .8); smalls.push(Bh.at(-2.2, 2.2, 2.3)); }

    for (let k = 0; k < 5; k++) { const x = 13 + k * 4.4, z = -33.6 - Math.sin(k * 1.3) * .8, Bp = frame(x, heightAt(x, z), z, .1 * k - .2);   // parasols and loungers on the bay's beach
      Bp.cyl(solid, STEEL, 0, 0, 0, .05, .05, 2, 5); Bp.cyl(solid, k % 2 ? 0xf2eee2 : TERRA, 0, 1.9, 0, .001, 1.4, .5, 8); Bp.box(solid, WHITE, -.9, 0, .9, .7, .26, 1.8); Bp.box(solid, WHITE, .9, 0, .9, .7, .26, 1.8); }

    // sea stacks: a spire of limestone on each little mound, and boulders under the cliffs
    for (const [x, z, r, , , spire] of ISLES) if (spire) { const St = frame(x, 0, z, rand() * TAU); let y = -.6, rr = r * .9, ox = 0, oz = 0;
      [[.36, .8, 0x57534a], [.3, .72, 0x8f8876], [.2, .66, 0xa69e88], [.14, .45, 0xb0a88f]].forEach(([f, taper, col]) => { St.cyl(solid, col, ox, y, oz, rr * taper, rr, spire * f, 6); y += spire * f; rr *= taper; ox += rnd(-.3, .3) * rr; oz += rnd(-.3, .3) * rr; });
      St.cyl(solid, 0x3f6a3a, ox, y - .1, oz, .001, rr * 1.1, .5, 6); }
    for (let n = 0, tries = 0; n < S.rocks && tries < 6000; tries++) { const x = X0 + rand() * W, z = Z0 + rand() * D, h = heightAt(x, z);
      if (h > .35 || h < -1.5 || grid(Cg, x, z) < .6 || rectDist(x, z) < 6) continue;
      const s = rnd(.5, 1.7); put(solid, GEO.rock, rand() < .5 ? 0x5a554c : 0x7d776a, x, h + s * .25, z, s, s * rnd(.55, .85), s * rnd(.8, 1.2), rand() * TAU, rand(), rand()); n++; }

    // lamps down the drive (warm, on posts, on alternate sides) and low lights along the footpaths
    const flatDist = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]);
    const along = (line, gap, fn) => { let acc = gap / 2, n = 0; for (let k = 1; k < line.length; k++) { acc += flatDist(line[k], line[k - 1]); if (acc < gap) continue; acc = 0;
      const dx = line[k][0] - line[k - 1][0], dz = line[k][2] - line[k - 1][2], l = Math.hypot(dx, dz) || 1; fn(line[k], -dz / l, dx / l, n++); } };
    const palmSpots = [];
    along(lines.drive, 4.4, (p, nx, nz, n) => { const sd = n % 2 ? 1 : -1, x = p[0] + nx * sd * 2.1, z = p[2] + nz * sd * 2.1, y = heightAt(x, z);
      put(solid, cylGeo(5, .7), 0x55585c, x, y + .95, z, .07, 1.9, .07); put(lit, GEO.box, 0xffe2a8, x, y + 2, z, .26, .26, .26); lamps.push([x, y + 2.05, z]);
      if (n % 3 === 1) palmSpots.push([p[0] - nx * sd * 3.3, p[2] - nz * sd * 3.3, 1.25]); });
    for (const k in lines) if (k !== 'drive') along(lines[k], 6.5, (p, nx, nz, n) => { const sd = n % 2 ? 1 : -1, x = p[0] + nx * sd * 1.1, z = p[2] + nz * sd * 1.1, y = heightAt(x, z);
      put(lit, GEO.box, 0xffd9a0, x, y + .35, z, .18, .3, .18); smalls.push([x, y + .55, z]); });
    for (const [x, z] of [[53, -19.5], [95, -19.5], [53, -30], [95, -30], [105, -34], [47, -36], [101, -47], [60.5, -29], [87.5, -29], [112, -8], [130, -8.4], [56, -8.2], [-1, -29], [6, -32], [53.6, -15.9], [61.6, -15.9], [69.6, -15.9], [78.4, -15.9], [86.4, -15.9], [94.4, -15.9]]) palmSpots.push([x, z, 1.35]);

    // ------------------------------------------------------------------ growing things
    const dummy = new THREE.Object3D();
    // Crowns and palms draw after the solid world and write no depth, so the post pass inks no line round
    // each of them (through cloud and fog those lines were all that showed). They're laid down back to
    // front for a camera anywhere south of the island, which is every camera there is.
    const treeMat = side => nightly(new THREE.MeshLambertMaterial({vertexColors: true, flatShading: true, side, transparent: true, depthWrite: false}), 1.15);
    const backToFront = list => list.sort((a, b) => (a.z + a.x * .4) - (b.z + b.x * .4));
    const clear = (x, z) => { const q = clamp(Math.round((z - Z0) / cs), 0, NZ) * GX + clamp(Math.round((x - X0) / cs), 0, NX); return !keep[q] && road[q] < .1; };
    // jungle canopy: squashed crowns in clumps, four greens
    { const geo = new THREE.DodecahedronGeometry(1, 0), A = geo.attributes.position, col = new Float32Array(A.count * 3);
      for (let i = 0; i < A.count; i++) { const k = .55 + .45 * (A.getY(i) + 1) / 2; col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = k; }
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      const greens = [0x2f7a3e, 0x3f8f48, 0x2a6a44, 0x4f9a4a].map(c => new THREE.Color(c)), list = [];
      for (let tries = 0; tries < 60000 && list.length < S.canopy; tries++) {
        const x = X0 + rand() * W, z = Z0 + rand() * D, h = heightAt(x, z);
        if (h < 1.9 || h > 17 || !clear(x, z) || grid(Sg, x, z) > .8 || rand() > sm(.36, .6, fbm(x * .035 + 9, z * .035 + 2, 3)) + .12) continue;
        const s = rnd(1.5, 3.3); dummy.position.set(x, h + s * .34, z); dummy.rotation.set(rnd(-.2, .2), rand() * TAU, rnd(-.2, .2)); dummy.scale.set(s, s * rnd(.5, .72), s); dummy.updateMatrix();
        list.push({x, z, m: dummy.matrix.clone(), c: greens[(rand() * 4) | 0].clone().multiplyScalar(rnd(.8, 1.15))}); }
      const canopy = new THREE.InstancedMesh(geo, treeMat(THREE.FrontSide), list.length);
      backToFront(list).forEach((t, i) => { canopy.setMatrixAt(i, t.m); canopy.setColorAt(i, t.c); });
      canopy.renderOrder = -3; canopy.name = 'island-canopy'; root.add(canopy); heavy.push(canopy); }
    // palms: a leaning trunk and a crown of drooping fronds; along the beaches, lining the drive, loose in the jungle, on the cays
    { const trunkGeo = new THREE.CylinderGeometry(.1, .19, 1, 5, 3); trunkGeo.translate(0, .5, 0);
      { const A = trunkGeo.attributes.position, col = new Float32Array(A.count * 3); for (let i = 0; i < A.count; i++) { const y = A.getY(i); A.setX(i, A.getX(i) + .14 * y * y); col[i * 3] = .42 + .1 * y; col[i * 3 + 1] = .32 + .08 * y; col[i * 3 + 2] = .2 + .05 * y; }
        trunkGeo.setAttribute('color', new THREE.BufferAttribute(col, 3)); }
      const frondGeo = (() => { const pos = [], col = [], idx = [], N = 8;
        for (let f = 0; f < N; f++) { const a = f / N * TAU + (f % 2) * .2, L = 1.9 + (f % 3) * .22, ca = Math.cos(a), sa = Math.sin(a), base = pos.length / 3;
          for (let k = 0; k <= 3; k++) { const t = k / 3, r = L * t, y = .36 * Math.sin(t * 2.2) - .95 * t * t, w = .38 * Math.sin(Math.PI * (.12 + .82 * t)), sh = .62 + .38 * t;
            pos.push(ca * r - sa * w, y, sa * r + ca * w, ca * r + sa * w, y, sa * r - ca * w); col.push(sh, sh, sh, sh, sh, sh); }
          for (let k = 0; k < 3; k++) { const o = base + k * 2; idx.push(o, o + 1, o + 3, o, o + 3, o + 2); } }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); return g; })();
      const greens = [0x3f9a4a, 0x58a84a, 0x2f8a52].map(c => new THREE.Color(c)), list = [];
      const plant = (x, z, big = 1) => { if (list.length >= S.palms) return; const h = heightAt(x, z), s = rnd(.85, 1.3) * big, tall = rnd(3.2, 5.4) * big;
        dummy.position.set(x, h - .15, z); dummy.rotation.set(rnd(-.14, .14), rand() * TAU, rnd(-.14, .14)); dummy.scale.set(s, tall, s); dummy.updateMatrix(); const trunk = dummy.matrix.clone();
        tV.set(.14, 1, 0).applyMatrix4(dummy.matrix); dummy.position.copy(tV); dummy.rotation.set(rnd(-.2, .2), rand() * TAU, rnd(-.2, .2)); dummy.scale.setScalar(s * rnd(.95, 1.25)); dummy.updateMatrix();
        list.push({x, z, trunk, m: dummy.matrix.clone(), c: greens[(rand() * 3) | 0].clone().multiplyScalar(rnd(.85, 1.15))}); };
      for (const [x, z, big] of palmSpots) plant(x, z, big);
      for (let tries = 0; tries < 40000 && list.length < S.palms; tries++) {
        const x = X0 + rand() * W, z = Z0 + rand() * D, h = heightAt(x, z);
        if (h < .7 || h > 10 || !clear(x, z) || grid(Sg, x, z) > .6) continue;
        const shore = h < 2.4 && grid(Cg, x, z) < .5; if (!shore && rand() > .05) continue;
        plant(x, z); if (shore) for (let k = rand() * 3 | 0; k > 0; k--) { const px = x + rnd(-3, 3), pz = z + rnd(-3, 3), ph = heightAt(px, pz); if (ph > .6 && ph < 3 && clear(px, pz)) plant(px, pz); } }
      const trunks = new THREE.InstancedMesh(trunkGeo, treeMat(THREE.FrontSide), list.length), fronds = new THREE.InstancedMesh(frondGeo, treeMat(THREE.DoubleSide), list.length);
      backToFront(list).forEach((t, i) => { trunks.setMatrixAt(i, t.trunk); fronds.setMatrixAt(i, t.m); fronds.setColorAt(i, t.c); });
      trunks.renderOrder = -2.6; fronds.renderOrder = -2.2; trunks.name = 'island-palm-trunks'; fronds.name = 'island-palm-fronds'; root.add(trunks, fronds); heavy.push(trunks, fronds); }

    // ------------------------------------------------------------------ boats and buoys
    // tenders: one small launch, instanced; along the quay, at the jetty's head, one at anchor in the bay
    const boats = (() => { const b = bucket();
      const use = (col, x, y, z, w, h, d, ry = 0) => put(b, GEO.box, col, x, y + h / 2, z, w, h, d, ry);
      use(WHITE, 0, -.25, 0, 1.7, .85, 4.4); use(WHITE, 0, -.25, 2.2, 1.2, .85, 1.2, Math.PI / 4); use(0x1f3550, 0, .52, 0, 1.76, .1, 4.46); use(0x1f3550, 0, .52, 2.2, 1.24, .1, 1.24, Math.PI / 4);
      use(0xe8e2d0, 0, .6, -.3, 1.3, .7, 1.6); use(0x1b2836, 0, .75, .55, 1.2, .45, .1); use(WHITE, 0, 1.3, -.3, 1.45, .08, 1.8); use(DARK, 0, .3, -2.35, .5, .7, .35);
      const j1 = jettyHead.at(-2.7, 0, 3.4), j2 = jettyHead.at(2.8, 0, 3.5);   // x, z, heading, size
      const at = [[58, -2.25, Math.PI / 2, 1], [80, -2.3, -Math.PI / 2, 1], [96.5, -2.2, Math.PI / 2, 1.15], [150.5, -3.4, Math.PI / 2 + .2, 1], [24, -15.5, .9, 1.7], [j1[0], j1[2], 1.4, 1], [j2[0], j2[2], 1.5, 1],
        ...S.cutters.map(([x, z, ry]) => [x, z, ry, 3.4])].map(([x, z, ry, s]) => ({x, z, ry, s}));
      const m = new THREE.InstancedMesh(geoOf(b), nightly(new THREE.MeshLambertMaterial({vertexColors: true, flatShading: true})), at.length); m.name = 'island-tenders'; m.frustumCulled = false; root.add(m);   // they're spread the length of the island
      at.forEach((p, i) => { dummy.position.set(p.x, 0, p.z); dummy.rotation.set(0, p.ry, 0); dummy.scale.setScalar(p.s); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix); });
      for (const p of at) tint(p.x, 1.7 * p.s, p.z, 0xfff4d6, .7);
      for (const [x, z] of S.cutters) blinks.push({at: [x, 7.5, z], color: 0x3f8cff, rate: 1.7, phase: x});
      return {mesh: m, at}; })();
    // channel buoys: red to port and green to starboard, in from the open sea on either side of the map
    // (and, far out, the Coast Guard standing by as the briefing has it: a blue flash on each cutter, no more)
    const buoys = [];
    for (const [line, half] of [[[[-86, 104], [-70, 78], [-54, 54], [-40, 34], [-28, 18]], 5], [[[196, 84], [190, 58], [186, 32], [183, 10], [178, -4]], 5]])
      line.forEach(([x, z], i) => { const nx = i < line.length - 1 ? line[i + 1][0] - x : x - line[i - 1][0], nz = i < line.length - 1 ? line[i + 1][1] - z : z - line[i - 1][1], l = Math.hypot(nx, nz);
        for (const sd of [-1, 1]) { const bx = x - nz / l * half * sd, bz = z + nx / l * half * sd, col = sd < 0 ? 0xff4038 : 0x40ff7a;
          put(solid, cylGeo(8, .8), sd < 0 ? RED : 0x2f8f4a, bx, .35, bz, .55, .9, .55); put(solid, cylGeo(4, .2), DARK, bx, 1.3, bz, .3, 1, .3);
          buoys.push({at: [bx, 2, bz], color: col, every: rnd(S.twinkle[0], S.twinkle[1]), phase: rand()}); } });

    const structMat = nightly(new THREE.MeshLambertMaterial({vertexColors: true, flatShading: true, side: THREE.DoubleSide}));
    const structure = new THREE.Mesh(geoOf(solid), structMat); structure.name = 'island-built'; root.add(structure);
    const litMesh = new THREE.Mesh(geoOf(lit), new THREE.MeshBasicMaterial({vertexColors: true, side: THREE.DoubleSide})); litMesh.name = 'island-lit'; root.add(litMesh);
    const gold = new THREE.MeshLambertMaterial({color: 0xd8a83a, flatShading: true, emissive: 0xffb020, emissiveIntensity: .65});
    const giltMesh = new THREE.Mesh(geoOf(gilt), gold); giltMesh.geometry.deleteAttribute('color'); giltMesh.name = 'island-gilt'; root.add(giltMesh); heavy.push(structure, litMesh, giltMesh);

    // ------------------------------------------------------------------ light without lights
    // Wave 4: zero-light sky beacons. Nothing here is a light: the gold and the lamps glow with additive
    // halos, so they read through the cloud breaks on the title screen and the HALO jump. No fog on
    // them either: lights carry through the murk the land fades into.
    const glow = (() => { const cv = canvasOf(64, 64), c = cv.getContext('2d');
      const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.2, 'rgba(255,255,255,.6)'); g.addColorStop(.5, 'rgba(255,255,255,.16)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g; c.fillRect(0, 0, 64, 64);
      const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t; })();
    const additive = extra => Object.assign({transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false}, extra);
    const halo = (x, y, z, size, color, opacity) => {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial(additive({map: glow, color, opacity})));
      sp.position.set(x, y, z); sp.scale.set(size, size, 1); root.add(sp); return sp;
    };
    halo(cx, cy + 13.5, cz, 26, 0xffc060, .6);    // the gold dome
    halo(cx, cy + 10, cz, 70, 0xff9a40, .2);      // its warm bloom over the compound, read from altitude
    halo(cx, cy + 19.4, cz, 6, 0xffe0a0, .8);     // the spire
    halo(tx, ty + 8, tz, 16, 0xffc060, .6);       // the temple's dome
    halo(tx, ty + 6, tz, 38, 0xff9a40, .18);      // and its glow on the hill
    halo(cx, cy + 1.5, -22, 26, 0x39e6d8, .12);   // the pool, from far off
    const glowPoints = (list, size, color, opacity, colors) => {
      const pts = new Float32Array(list.length * 3);
      list.forEach(([x, y, z], i) => { pts[i * 3] = x; pts[i * 3 + 1] = y; pts[i * 3 + 2] = z; });
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pts, 3));
      if (colors) g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      const p = new THREE.Points(g, new THREE.PointsMaterial(additive({map: glow, color, size, opacity, sizeAttenuation: true, vertexColors: !!colors})));
      root.add(p); return p;
    };
    glowPoints(lamps, 3.2, 0xffc070, .75); glowPoints(paneGlow, 2.4, 0xffb860, .4); glowPoints(smalls, 1.9, 0xffd49a, .7); glowPoints(floods, 5.5, 0xffb060, .6);
    glowPoints(tints, 2.4, 0xffffff, .8, new Float32Array(tintCol));
    // the ones that flash: buoys and beacons, their colours rewritten each frame
    const flashers = [...buoys, ...blinks], flashCol = new Float32Array(flashers.length * 3), flashBase = flashers.map(f => new THREE.Color(f.color));
    const flashPts = glowPoints(flashers.map(f => f.at), 3, 0xffffff, .9, flashCol);
    const beacon = halo(...blinks.find(b => b.beacon).at, 7, 0xff3a30, .5);
    { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(dec.pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(dec.uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(dec.col, 3)); g.setIndex(dec.idx);
      const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial(additive({map: glow, vertexColors: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -6}))); m.renderOrder = -3.5; m.name = 'island-light-pools'; root.add(m); }   // before the trees that stand over them

    // the lighthouse's beam: two long soft cones turning with the lamp, a brighter core in each, and the
    // patch of sea each one lights. Level and slow, nothing like the docks' searchlights he has to dodge.
    const turn = new THREE.Group(); turn.position.set(lx, lampY, lz); root.add(turn);
    { const B = S.beam, parts = [];
      const cone = (len, r0, r1, bright, flip) => { const g = new THREE.CylinderGeometry(r1, r0, len, 14, 8, true); g.translate(0, len / 2, 0); g.rotateZ(-Math.PI / 2);
        const A = g.attributes.position, col = new Float32Array(A.count * 3);
        for (let i = 0; i < A.count; i++) { const t = clamp(A.getX(i) / len, 0, 1), k = bright * Math.pow(1 - t, 1.7) * (.35 + .65 * sm(0, .08, t)); col[i * 3] = k; col[i * 3 + 1] = k * .95; col[i * 3 + 2] = k * .8; }
        g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.deleteAttribute('normal'); g.deleteAttribute('uv'); g.rotateZ(-.09); if (flip) g.rotateY(Math.PI); return g; };
      for (const flip of [false, true]) parts.push(cone(B.reach, .5, 5.2, 1, flip), cone(B.reach * .92, .22, 1.7, 1.3, flip));
      const b = bucket(); for (const g of parts) { const A = g.attributes.position, C = g.attributes.color, I = g.index, base = b.n;
        for (let i = 0; i < A.count; i++) { b.pos.push(A.getX(i), A.getY(i), A.getZ(i)); b.col.push(C.getX(i), C.getY(i), C.getZ(i)); } for (let i = 0; i < I.count; i++) b.idx.push(base + I.getX(i)); b.n += A.count; }
      const beam = new THREE.Mesh(geoOf(b), new THREE.MeshBasicMaterial(additive({vertexColors: true, color: 0xfff1c9, opacity: B.opacity, side: THREE.DoubleSide}))); beam.name = 'island-beam'; beam.frustumCulled = false; turn.add(beam);
      const pg = new THREE.PlaneGeometry(26, 9, 1, 1); pg.rotateX(-Math.PI / 2); const pools = new THREE.Group();
      for (const sd of [-1, 1]) { const m = new THREE.Mesh(pg, new THREE.MeshBasicMaterial(additive({map: glow, color: 0xfff1c9, opacity: .16, polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: -10})));
        m.position.set(sd * 29, -lampY - .1, 0); m.renderOrder = -4; m.frustumCulled = false; pools.add(m); }
      turn.add(pools); }
    const lamp = halo(lx, lampY, lz, 9, 0xfff0c0, .7);

    // ------------------------------------------------------------------ what moves, once a frame
    // A mesh that draws nothing and is never culled runs first among the see-through things: it sets the
    // night layers by the dusk (read back off `sea`, which yacht.js drives) and by how high the camera is.
    const ticker = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3)),
      new THREE.MeshBasicMaterial({transparent: true, colorWrite: false, depthWrite: false, depthTest: false}));
    ticker.frustumCulled = false; ticker.renderOrder = -1000; ticker.name = 'island-ticker'; root.add(ticker);
    let lastTick = -1, ticks = 0, away = false;
    ticker.onBeforeRender = (renderer, sc, camera) => {
      const now = performance.now() / 1000; if (now === lastTick) return; lastTick = now;
      // The overhead camera sees ten tiles round Santa: south of the top third of the map none of the island
      // can be in it, so its geometry isn't sent at all. (Not for the first frames: yacht.js compiles every
      // shader in the scene then, and anything hidden would compile later, in play.)
      const far = ++ticks > 30 && !!camera.isOrthographicCamera && camera.position.z > 48;
      if (far !== away) { away = far; for (const m of heavy) m.visible = !far; }
      const P3 = window.Port3D, water = P3 && P3.world && P3.world.materials && P3.world.materials.water;
      let dusk = clamp(sea.material.emissiveIntensity / .35, 0, 1);
      if (water && water.isMeshLambertMaterial) {   // the map's water as it is this frame
        nightMat.color.copy(water.color); nightMat.emissive.copy(water.emissive); nightMat.emissiveIntensity = water.emissiveIntensity;
        if (water.emissiveIntensity > 1e-3) dusk = clamp(sea.material.emissiveIntensity / water.emissiveIntensity, 0, 1);
      }
      const dropping = P3 && P3.drop ? !!P3.drop.active : !!camera.isPerspectiveCamera && camera.position.y > 20;
      const high = camera.isPerspectiveCamera ? sm(S.sea.from, S.sea.full, camera.position.y) : 0, dark = 1 - dusk;
      nightMat.opacity = dark; night.visible = dark > .004;
      shimmerMat.opacity = Math.min(1, S.sea.shimmer * high * dark * (1 + S.sea.lift[2] * sm(S.sea.lift[0], S.sea.lift[1], camera.position.y))); shimmer.visible = shimmerMat.opacity > .01; dropSea.crests.visible = shimmer.visible && dropping;
      reachMat.opacity = dark * (camera.isPerspectiveCamera ? sm(S.sea.reach[0], S.sea.reach[1], camera.position.y) : 0); reach.visible = reachMat.opacity > .01; dropSea.reach.visible = reach.visible && dropping;
      crestTex.offset.set((now * S.sea.drift[0]) % 1, (now * S.sea.drift[1]) % 1); patchTex.offset.set((now * -.0031) % 1, (now * .0043) % 1);
      shallows.material.opacity = 1 - .5 * dusk;
      foamTex.offset.y = (now * S.surf.speed) % 1; surfMat.opacity = (.8 + .2 * Math.sin(now * .8)) * (1 - .4 * dusk);
      for (const m of dimmed) m.emissiveIntensity = m.userData.night * (1 - .85 * dusk);
      // the lighthouse: the lamp flares as a beam swings through the camera
      const a = -now * TAU / S.beam.period; turn.rotation.y = a; turn.updateMatrixWorld(true);
      const dx = camera.position.x - lx, dz = camera.position.z - lz, l = Math.hypot(dx, dz) || 1, flare = Math.pow(Math.abs((Math.cos(a) * dx - Math.sin(a) * dz) / l), 28);
      lamp.scale.setScalar(9 + 16 * flare); lamp.material.opacity = .55 + .45 * flare;
      flashers.forEach((f, i) => { let k;
        if (f.every) { const u = (now / f.every + f.phase) % 1; k = .3 + .7 * (u < .16 ? Math.sin(u / .16 * Math.PI) : 0); }     // a buoy: a short flash, each on its own count
        else k = .15 + .85 * Math.pow(.5 + .5 * Math.sin(now * f.rate * 2 + f.phase), 6);                                          // a beacon: a slow pulse
        flashCol[i * 3] = flashBase[i].r * k; flashCol[i * 3 + 1] = flashBase[i].g * k; flashCol[i * 3 + 2] = flashBase[i].b * k;
        if (f.beacon) { beacon.material.opacity = .08 + .6 * k; beacon.scale.setScalar(5 + 5 * k); } });
      flashPts.geometry.attributes.color.needsUpdate = true;
      boats.at.forEach((p, i) => { dummy.position.set(p.x, .05 * Math.sin(now * 1.1 + i * 1.7) - .02, p.z); dummy.rotation.set(.03 * Math.sin(now * .8 + i), p.ry, .045 * Math.sin(now * .9 + i * 2.3)); dummy.scale.setScalar(p.s); dummy.updateMatrix(); boats.mesh.setMatrixAt(i, dummy.matrix); });
      boats.mesh.instanceMatrix.needsUpdate = true;
    };

    return {root, heightAt, sea, settings: S};   // sea: yacht.js greys it for the dusk (task 176)
  }
  return {create};
}());
