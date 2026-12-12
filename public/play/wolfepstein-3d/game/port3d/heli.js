// The Yachtmaster's helicopter (task 176). Render only: no collision, no sight, no timing lives here.
// A black executive egg after Jamie's cutscene frames (refs/boss_cutscenes_2026-11-11): a glass
// bubble cockpit with a pilot inside, skids, a long tail boom with a T-tail and a tail rotor, a
// five-blade main rotor, weapon pods, a chin turret and nav lights. An invented type.
//   const heli = PortHeli.create(THREE);      // heli.root is a Group: +x is the nose, the skids' feet are at y = 0
//   heli.update(dt, spin);                    // spin 0 (parked, blades drooped) .. 1 (flying, blurred disc)
// boss.js flies one (the strafe); yacht.js parks one on the helipad until the deck fight reaches it.
// Also here, because both of those want it: PortHeli.sky(THREE), the overcast dusk sky as a small
// cube map (reflections on wet teak, glass and paint) and as a colour function (the painted horizon),
// and PortHeli.merge (several geometries into one draw call). Tune live: PortHeli.SETTINGS.
window.PortHeli = (function () {
  'use strict';
  const SETTINGS = {
    body: 0x202b35, bodyShine: .46,      // gloss black paint and how much sky it carries
    glass: 0x163141, glassOpacity: .66, glassShine: .62,
    matte: 0x242d35, rim: 0x738798, blade: 0x252c36, pod: 0x4b5a50, podTip: 0x191f21,
    interior: 0x2a2f37, helmet: 0xd8dbe0, hub: 0x8996a0, line: 0xd0aa52, tips: 0xf0c76e,
    rotorSpeed: 30, tailSpeed: 55,       // rad/s at full spin (boss.js's old rotor turned at 30)
    disc: .38, droop: .045,              // the blur disc's opacity at full spin; the blades' sag (rad)
    rotorRadius: 3.1, pods: true, pilot: true,
    beacon: 1.1,                         // s between the red beacon's flashes
    sky: {   // the overcast dusk (sRGB 0..255): horizon haze, the cloud deck, the sea, three ranks of cliffs
      haze: [150, 163, 173], low: [116, 130, 143], high: [78, 90, 104], dark: [58, 68, 80],
      glow: [44, 30, 12], glowAz: 2.5,   // a little warmth low in the west-south-west
      sea: [58, 72, 80], deep: [26, 36, 42],
      cliffs: [[104, 118, 128], [70, 88, 90], [44, 62, 56]],   // far to near: slate in the haze, green up close
    },
  };

  // ------------------------------------------------------------------ geometry helper
  // merge([[geometry, matrix | null, colour?], ...]) -> one non-indexed geometry (position, normal, uv,
  // and a vertex colour if any part names one: a hex, for materials with vertexColors)
  function merge(THREE, parts) {
    const pos = [], nor = [], uv = [], col = [], tinted = parts.some(p => p[2] != null), c = new THREE.Color();
    for (const [geo, m, hex] of parts) {
      const g = geo.index ? geo.toNonIndexed() : geo.clone();
      if (m) g.applyMatrix4(m);
      if (!g.attributes.normal) g.computeVertexNormals();
      const p = g.attributes.position.array, n = g.attributes.normal.array, u = g.attributes.uv && g.attributes.uv.array;
      for (let i = 0; i < p.length; i++) { pos.push(p[i]); nor.push(n[i]); }
      for (let i = 0; i < p.length / 3; i++) uv.push(u ? u[i * 2] : 0, u ? u[i * 2 + 1] : 0);
      if (tinted) { c.set(hex == null ? 0xffffff : hex); for (let i = 0; i < p.length / 3; i++) col.push(c.r, c.g, c.b); }
      g.dispose();
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    if (tinted) out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    return out;
  }
  // place(x, y, z, rx, ry, rz, sx, sy, sz) -> Matrix4
  function placer(THREE) {
    const o = new THREE.Object3D();
    return (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => {
      o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.scale.set(sx, sy, sz); o.updateMatrix(); return o.matrix.clone();
    };
  }

  // ------------------------------------------------------------------ the sky
  // Value noise, tiled round the compass so the panorama has no seam.
  function hash(i, j) { let h = (i * 374761393 + j * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
  function noise(x, y, wrap) {
    const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
    const w = v => ((v % wrap) + wrap) % wrap, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const a = hash(w(xi), yi), b = hash(w(xi + 1), yi), c = hash(w(xi), yi + 1), d = hash(w(xi + 1), yi + 1);
    return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
  }
  function fbm(x, y, wrap, oct) { let v = 0, a = .5, s = 0; for (let o = 0; o < oct; o++) { v += a * noise(x, y, wrap); s += a; x *= 2; y *= 2; wrap *= 2; a *= .5; } return v / s; }
  const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v, smooth = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
  // A rank of cliffs: its skyline (radians of elevation) at a compass bearing. Fjord walls: steep
  // shoulders, flat-ish tops, a gap or two down to the water.
  function ridge(az, rank) {
    const u = az / (Math.PI * 2) * 16;
    const big = fbm(u * .5 + rank * 7.3, rank * 3.1, 8, 3), fine = fbm(u * 3 + rank * 11.7, 9.2 + rank, 48, 3);
    const tall = [.12, .21, .33][rank], base = [.03, .035, .02][rank];
    // steep shoulders and flat-ish tops (a plateau cut by the water), crags along the skyline
    let h = base + tall * (.25 * smooth(.2, .5, big) + .75 * smooth(.42, .62, big)) + .05 * (fine - .5) * (.6 + rank * .5);
    // the sound opens to the sea in the south-east, and the island's own low hills take the north
    const open = Math.exp(-Math.pow(Math.atan2(Math.sin(az - .9), Math.cos(az - .9)) / (.34 + rank * .1), 2));
    const north = Math.exp(-Math.pow(Math.atan2(Math.sin(az + Math.PI / 2), Math.cos(az + Math.PI / 2)) / .5, 2));
    return h * (1 - .92 * open) * (1 - (rank === 2 ? .75 : .3) * north);
  }
  // The colour of the sky (or cliffs, or sea) in a world direction. az = atan2(z, x), el = elevation.
  // tops: the three ranks' skylines at this bearing, if the caller has them already (a painted column).
  function skyColor(az, el, detail = 5, tops = null) {
    const S = SETTINGS.sky;
    if (el < 0) return lerp3(lerp3(S.haze, S.sea, smooth(0, .05, -el)), S.deep, smooth(.05, .7, -el));
    const u = az / (Math.PI * 2) * 16;
    // the cloud deck: slow rolls, streaked along the horizon, brighter low down
    const roll = fbm(u + 3.7, el * 9 + 1.3, 16, detail), wisp = fbm(u * 2.2 + 9.1, el * 26 + 4.2, 32, Math.max(2, detail - 1));
    let c = lerp3(S.haze, S.low, smooth(0, .22, el));
    c = lerp3(c, S.high, smooth(.12, .85, el));
    c = lerp3(c, S.dark, smooth(.42, .78, roll) * smooth(.04, .3, el) * .85);
    c = lerp3(c, S.haze, smooth(.55, .9, wisp) * .28 * (1 - smooth(.5, 1.2, el)));
    const g = Math.exp(-Math.pow(Math.atan2(Math.sin(az - S.glowAz), Math.cos(az - S.glowAz)) / .7, 2)) * Math.exp(-el * 5);
    c = [c[0] + S.glow[0] * g, c[1] + S.glow[1] * g, c[2] + S.glow[2] * g];
    // cliffs, far rank first, each sunk in mist at its foot and greyer with distance
    for (let rank = 0; rank < 3; rank++) {
      const top = tops ? tops[rank] : ridge(az, rank);
      if (el >= top) continue;
      const depth = (top - el) / Math.max(.02, top), rock = fbm(u * 14 + rank * 5, el * 14 + fbm(u * 3, 1.5, 48, 2) * 3, 224, 3);   // gullies run down the face
      let k = lerp3(S.cliffs[rank], [S.cliffs[rank][0] * .72, S.cliffs[rank][1] * .78, S.cliffs[rank][2] * .74], smooth(.35, .75, rock));
      k = lerp3(k, [k[0] * 1.16 + 8, k[1] * 1.14 + 8, k[2] * 1.08 + 8], smooth(.0, .16, 1 - depth) * .6);   // a paler brow along the top
      const mist = (1 - smooth(0, [.05, .07, .1][rank], el)) * [.95, .85, .7][rank];
      c = lerp3(lerp3(k, S.haze, mist), c, smooth(top - .006, top, el) * .9);
    }
    return c;
  }
  let skyCache = null;
  function sky(THREE) {
    if (skyCache) return skyCache;
    // cube faces: the direction of each texel (GL convention), mirrored in x as three.js samples cube textures
    const N = 128, faces = [
      (s, t) => [1, -t, -s], (s, t) => [-1, -t, s], (s, t) => [s, 1, t],
      (s, t) => [s, -1, -t], (s, t) => [s, -t, 1], (s, t) => [-s, -t, -1]];
    const images = faces.map(dir => {
      const cv = document.createElement('canvas'); cv.width = cv.height = N;
      const c = cv.getContext('2d'), img = c.createImageData(N, N);
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const d = dir(2 * (i + .5) / N - 1, 2 * (j + .5) / N - 1), len = Math.hypot(d[0], d[1], d[2]);
        const col = skyColor(Math.atan2(d[2], -d[0]), Math.asin(d[1] / len), 3), k = (j * N + i) * 4;
        img.data[k] = col[0]; img.data[k + 1] = col[1]; img.data[k + 2] = col[2]; img.data[k + 3] = 255;
      }
      c.putImageData(img, 0, 0); return cv;
    });
    const env = new THREE.CubeTexture(images); env.colorSpace = THREE.SRGBColorSpace; env.needsUpdate = true;
    const hex = ([r, g, b]) => (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(b);
    skyCache = {env, color: skyColor, ridge, haze: hex(SETTINGS.sky.haze), sea: hex(SETTINGS.sky.sea)};
    return skyCache;
  }

  // ------------------------------------------------------------------ the helicopter
  // Merge the fixed detail by material. Only the rotors and a few emissive effects animate separately.
  let blurTex, glowTex;
  const noFlight = {}, scorched = 0x131317;
  function create(THREE, opts = {}) {
    const S = SETTINGS, env = sky(THREE).env, at = placer(THREE);
    const root = new THREE.Group(); root.name = 'heli';
    const craft = new THREE.Group(); craft.position.y = 1.13; root.add(craft);   // the egg's centre; skid feet at root y = 0
    const M = {
      body: new THREE.MeshPhongMaterial({color: S.body, envMap: env, reflectivity: S.bodyShine, combine: THREE.MixOperation,
        specular: 0xa0bdd0, shininess: 65, emissive: 0x0b141b}),
      glass: new THREE.MeshPhongMaterial({color: S.glass, envMap: env, reflectivity: S.glassShine, combine: THREE.MixOperation,
        specular: 0xb8d4e3, shininess: 100, transparent: true, opacity: S.glassOpacity, depthWrite: false}),
      trim: new THREE.MeshLambertMaterial({vertexColors: true, flatShading: true, emissive: 0x080c10}),
      lamp: new THREE.MeshBasicMaterial({vertexColors: true, toneMapped: false}),
    };
    const mesh = (geo, mat, parent = craft, shadow = true) => { const m = new THREE.Mesh(geo, mat); m.castShadow = shadow; parent.add(m); return m; };

    // the egg: poles fore and aft, pinched and lifted towards the tail where the boom leaves it
    const A = 1.75, B = 1.02, C = .98, SEAM = 1.42;
    const pinch = (x, y, z) => {
      if (x < 0) { const t = -x / A, q = t * t; y = y * (1 - .34 * q) + .24 * q; z *= 1 - .46 * q; }
      if (y < 0) y *= .93;   // a flatter belly
      return [x, y, z];
    };
    function egg(t0, t1, grow = 1) {
      const g = new THREE.SphereGeometry(1, 30, 16, 0, Math.PI * 2, t0, t1 - t0);
      g.rotateZ(-Math.PI / 2);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const [x, y, z] = pinch(p.getX(i) * A, p.getY(i) * B, p.getZ(i) * C); p.setXYZ(i, x * grow, y * grow, z * grow); }
      g.computeVertexNormals(); return g;
    }
    const shell = pt => {   // a point on the egg, by angle from the nose and angle round the axis (0 = top)
      const r = Math.sin(pt[0]), [x, y, z] = pinch(Math.cos(pt[0]) * A, Math.cos(pt[1]) * r * B, Math.sin(pt[1]) * r * C);
      return new THREE.Vector3(x, y, z).multiplyScalar(pt[2] || 1.012);
    };
    const strip = (pts, r = .028) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(shell)), pts.length * 3, r, 5, false);
    const arc = (fn, n = 12) => Array.from({length: n + 1}, (_, i) => fn(i / n));

    // paint: the rear of the egg, the engine cowl, the boom, the fin and the T-tail
    const finShape = new THREE.Shape([[-.02, 0], [.62, 0], [.98, 1.22], [.62, 1.22]].map(([x, y]) => new THREE.Vector2(-x, y)));
    const ventral = new THREE.Shape([[.1, 0], [.56, 0], [.84, -.62], [.62, -.62]].map(([x, y]) => new THREE.Vector2(-x, y)));
    const fin = s => { const g = new THREE.ExtrudeGeometry(s, {depth: .07, bevelEnabled: false}); g.translate(0, 0, -.035); return g; };
    const plate = new THREE.Shape([[0, -.2], [.34, -.2], [.46, .2], [.1, .2]].map(([x, y]) => new THREE.Vector2(-x, y)));
    const BOOM = {x: -5.0, y: .6};   // where the fin stands
    mesh(merge(THREE, [
      [egg(SEAM, Math.PI), null],
      [new THREE.SphereGeometry(1, 16, 10), at(-.5, .93, 0, 0, 0, 0, 1.05, .4, .6)],                    // the engine cowl
      [new THREE.BoxGeometry(.81, .25, .57), at(-.51, -.32, 1.03, -.12)],
      [new THREE.BoxGeometry(.81, .25, .57), at(-.51, -.32, -1.03, .12)],                               // broad shoulder pylons
      [new THREE.CylinderGeometry(.16, .2, .28, 12), at(-.12, 1.25, 0)],                                 // the mast fairing
      [new THREE.CylinderGeometry(.085, .25, 3.9, 12), at(-3.2, .47, 0, 0, 0, Math.PI / 2 - .07)],       // the boom (thin end aft)
      [fin(finShape), at(BOOM.x, BOOM.y, 0)], [fin(ventral), at(BOOM.x, BOOM.y, 0)],
      [new THREE.BoxGeometry(.5, .045, 1.56), at(BOOM.x - .78, BOOM.y + 1.22, 0)],                       // the T-tail
      [fin(plate), at(BOOM.x - .56, BOOM.y + 1.22, .78)], [fin(plate), at(BOOM.x - .56, BOOM.y + 1.22, -.78)],
      [new THREE.SphereGeometry(1, 12, 8), at(1.1, -.66, 0, 0, 0, 0, .44, .26, .33)],                 // chin turret fairing
    ]), M.body);

    // the bubble
    const bubble = mesh(egg(0, SEAM, 1.004), M.glass, craft, false); bubble.renderOrder = 2;

    // everything matte, in one mesh: canopy frames and door pillars, skids and struts, the mast, the
    // exhaust, the cheat line, the cabin (floor, seats, console, pilot), the rocket pods
    const side = (a, s) => arc(k => [a, s * (.12 + k * 2.6)]);
    const trim = [
      [strip(arc(k => [.05 + k * (SEAM - .05), 0]), .035), null, S.rim],                  // canopy spine
      [strip(arc(k => [.05 + k * (SEAM - .05), Math.PI]), .034), null, S.matte],          // and the keel
      [strip(arc(k => [SEAM, k * Math.PI * 2], 24), .043), null, S.rim],                  // the seam between glass and paint
      [strip(side(.86, 1)), null, S.matte], [strip(side(.86, -1)), null, S.matte],        // door pillars
      [strip(arc(k => [.3 + k * .56, 1.15])), null, S.matte], [strip(arc(k => [.3 + k * .56, -1.15])), null, S.matte],   // windscreen bows
      [new THREE.CylinderGeometry(.06, .075, .62, 8), at(-.12, 1.6, 0), S.matte],         // the mast
      [new THREE.CylinderGeometry(.02, .02, .5, 5), at(BOOM.x - .7, BOOM.y - .78, 0, 0, 0, .5), S.matte],   // the tail skid
      [new THREE.CylinderGeometry(.045, .045, .34, 8), at(BOOM.x - .38, BOOM.y + .1, -.14, Math.PI / 2), S.matte],   // the tail rotor gearbox
      // inside the bubble: the floor, the console, the bulkhead behind the seats
      [new THREE.BoxGeometry(2.0, .06, 1.5), at(.35, -.7, 0), S.interior],
      [new THREE.BoxGeometry(.5, .46, .5), at(.62, -.34, 0, 0, 0, -.18), S.interior],
      [new THREE.BoxGeometry(.2, .5, .26), at(.74, -.62, 0), S.interior],
      [new THREE.BoxGeometry(.16, 1.5, 1.5), at(-.28, .0, 0, 0, 0, .1), S.interior],
      [new THREE.SphereGeometry(.25, 12, 8), at(1.36, -.75, 0), S.hub],                   // chin gimbal
      [new THREE.CylinderGeometry(.13, .18, .45, 10), at(1.63, -.76, 0, 0, 0, Math.PI / 2), S.matte],
      [new THREE.CylinderGeometry(.09, .12, .18, 10), at(1.89, -.76, 0, 0, 0, Math.PI / 2), S.rim],
      [new THREE.CircleGeometry(.064, 10), at(1.984, -.76, 0, 0, Math.PI / 2), S.podTip],
    ];
    for (const s of [1, -1]) {
      trim.push([strip(arc(k => [.52 + k * 2.18, s * 1.42, 1.012]), .023), null, S.line]);
      trim.push([new THREE.BoxGeometry(.88, .036, .15), at(-.63, 1.21, s * .32), S.rim]);       // raised vent rails
      for (let i = 0; i < 5; i++) trim.push([new THREE.BoxGeometry(.055, .045, .19), at(-.3 - i * .15, 1.238, s * .32), S.matte]);
      trim.push([new THREE.CylinderGeometry(.16, .19, .54, 12, 1, true), at(-1.38, .95, s * .45, 0, 0, Math.PI / 2 + .19), S.hub]);
      trim.push([new THREE.CylinderGeometry(.12, .12, .08, 12), at(-1.61, .90, s * .45, 0, 0, Math.PI / 2 + .19), S.podTip]);
      trim.push([new THREE.BoxGeometry(.44, .035, .62), at(BOOM.x - .8, BOOM.y + 1.25, s * .47), S.rim]);
    }
    for (const z of [-.9, .9]) {
      trim.push([new THREE.CylinderGeometry(.05, .05, 3.0, 8), at(.05, -1.08, z, 0, 0, Math.PI / 2), S.rim]);
      trim.push([new THREE.CylinderGeometry(.05, .05, .5, 8), at(1.75, -.98, z, 0, 0, Math.PI / 2 + .42), S.matte]);   // the toe turns up
      trim.push([new THREE.SphereGeometry(.05, 6, 4), at(1.55, -1.08, z), S.matte]);
      for (const x of [-.7, .8]) trim.push([new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(x, -.66, z * .42), new THREE.Vector3(x, -.74, z * .98), new THREE.Vector3(x, -1.06, z)), 8, .042, 6, false), null, S.matte]);
    }
    for (const z of [-.42, .42]) {   // two seats
      trim.push([new THREE.BoxGeometry(.5, .12, .5), at(-.02, -.46, z), S.interior]);
      trim.push([new THREE.BoxGeometry(.12, .78, .5), at(-.26, -.08, z, 0, 0, .14), S.interior]);
    }
    if (S.pilot) {   // nobody in particular: a flight suit, a helmet, a dark visor
      trim.push([new THREE.BoxGeometry(.3, .56, .44), at(-.05, -.12, .42, 0, 0, .1), S.interior]);
      trim.push([new THREE.BoxGeometry(.42, .12, .12), at(.2, -.2, .24, 0, .25, -.5), S.interior]);
      trim.push([new THREE.BoxGeometry(.42, .12, .12), at(.2, -.2, .6, 0, -.25, -.5), S.interior]);
      trim.push([new THREE.SphereGeometry(.19, 12, 8), at(-.02, .31, .42), S.helmet]);
      trim.push([new THREE.SphereGeometry(.2, 10, 6, -1.0, 2.0, 1.05, .8), at(-.01, .31, .42), S.body]);
    }
    if (S.pods) {
      for (const z of [-1.38, 1.38]) {
        trim.push([new THREE.CylinderGeometry(.32, .28, 1.62, 8), at(-.03, -.4, z, 0, 0, -Math.PI / 2), S.pod]);
        trim.push([new THREE.CylinderGeometry(.32, .32, .12, 8), at(.55, -.4, z, 0, 0, -Math.PI / 2), S.line]);
        trim.push([new THREE.CylinderGeometry(.29, .32, .14, 8), at(.83, -.4, z, 0, 0, -Math.PI / 2), S.rim]);
        for (const [dy, dz] of [[-.09, -.12], [-.09, .12], [.12, 0]]) {
          trim.push([new THREE.CylinderGeometry(.098, .11, .08, 10), at(.93, -.4 + dy, z + dz, 0, 0, -Math.PI / 2), S.podTip]);
        }
      }
    }
    mesh(merge(THREE, trim), M.trim, craft, false);   // no shadow of its own: the paint and the rotor throw the helicopter's

    // the main rotor: the hub and five blades, sagging a little, as one mesh; the blur disc when it turns
    const R = S.rotorRadius, HUB = 1.93;
    const rotorTilt = new THREE.Group(), rotor = new THREE.Group();
    rotorTilt.position.set(-.12, HUB, 0); craft.add(rotorTilt); rotorTilt.add(rotor);
    const spinner = [[new THREE.CylinderGeometry(.17, .2, .16, 12), null, S.hub], [new THREE.CylinderGeometry(.3, .3, .03, 12), at(0, -.1, 0), S.hub], [new THREE.SphereGeometry(.12, 8, 6), at(0, .1, 0), S.hub]];
    for (let k = 0; k < 5; k++) {
      const a = k * Math.PI * 2 / 5;
      spinner.push([new THREE.BoxGeometry(.5, .07, .12), at(Math.cos(a) * .3, 0, -Math.sin(a) * .3, 0, a, 0), S.hub]);
      const b = new THREE.BoxGeometry(R - .5, .028, .2); b.translate((R - .5) / 2 + .5, 0, 0);
      spinner.push([b, at(0, 0, 0, 0, a, -S.droop), S.blade]);
      const tip = new THREE.BoxGeometry(.3, .034, .2); tip.translate(R - .16, 0, 0);
      spinner.push([tip, at(0, 0, 0, 0, a, -S.droop), S.tips]);
    }
    mesh(merge(THREE, spinner), M.trim, rotor);
    if (!blurTex) blurTex = (() => {   // streaks round a disc, clear at the hub
      const cv = document.createElement('canvas'); cv.width = cv.height = 256; const c = cv.getContext('2d');
      c.translate(128, 128);
      const g = c.createRadialGradient(0, 0, 10, 0, 0, 128);
      g.addColorStop(0, 'rgba(180,190,205,0)'); g.addColorStop(.35, 'rgba(180,190,205,.3)');
      g.addColorStop(.85, 'rgba(185,200,215,.4)'); g.addColorStop(.95, 'rgba(220,231,242,.88)'); g.addColorStop(1, 'rgba(220,231,242,0)');
      c.fillStyle = g; c.beginPath(); c.arc(0, 0, 128, 0, Math.PI * 2); c.fill();
      c.globalCompositeOperation = 'destination-out';
      for (let k = 0; k < 40; k++) { c.rotate(Math.PI * 2 / 40 + (k % 3) * .02); c.fillStyle = `rgba(0,0,0,${.25 + (k % 4) * .12})`; c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, 130, 0, .07 + (k % 5) * .012); c.fill(); }
      const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
    })();
    const discMat = new THREE.MeshBasicMaterial({map: blurTex, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide});
    const disc = mesh(new THREE.CircleGeometry(R, 48), discMat, rotor, false); disc.rotation.x = -Math.PI / 2; disc.renderOrder = 3; disc.visible = false;
    const sawMat = new THREE.MeshBasicMaterial({color: 0xffae38, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending, toneMapped: false});
    const sawEdge = mesh(new THREE.RingGeometry(R * .946, R * 1.01, 60), sawMat, rotorTilt, false);
    sawEdge.rotation.x = -Math.PI / 2; sawEdge.renderOrder = 4; sawEdge.visible = false;

    // the tail rotor, on the port side of the fin
    const tail = new THREE.Group(); tail.position.set(BOOM.x - .38, BOOM.y + .1, -.3); craft.add(tail);
    mesh(merge(THREE, [[new THREE.BoxGeometry(.09, 1.3, .02), null, S.blade], [new THREE.BoxGeometry(1.3, .09, .02), null, S.blade], [new THREE.CylinderGeometry(.06, .06, .08, 8), at(0, 0, 0, Math.PI / 2), S.hub]]), M.trim, tail, false);
    const tailMat = discMat.clone();
    const tailDisc = mesh(new THREE.CircleGeometry(.67, 24), tailMat, craft, false); tailDisc.position.copy(tail.position); tailDisc.renderOrder = 3; tailDisc.visible = false;

    // lamps, one mesh: green to starboard (+z), red to port, a white tail light, the landing lamp, the panel
    const ball = r => new THREE.SphereGeometry(r, 8, 6);
    const lamps = [
      [ball(.095), at(-.62, -.23, 1.57), 0x33ff66], [ball(.095), at(-.62, -.23, -1.57), 0xff3333],
      [ball(.065), at(BOOM.x - .95, BOOM.y + 1.26, 0), 0xf4f8ff], [ball(.104), at(1.27, -.63, .22), 0xfff2d0],
    ];
    [0xff3b30, 0xff3b30, 0x35ff6a, 0xffb020, 0x35ff6a, 0x7fd0ff].forEach((c, i) => lamps.push([new THREE.BoxGeometry(.012, .028, .028), at(.372, -.17 - (i % 2) * .05, -.17 + i * .068), c]));
    mesh(merge(THREE, lamps), M.lamp, craft, false);
    // the red beacon on the fin: a lamp and a halo, there only while it flashes
    if (!glowTex) glowTex = (() => {
      const cv = document.createElement('canvas'); cv.width = cv.height = 64; const c = cv.getContext('2d');
      const g = c.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.3, 'rgba(255,255,255,.45)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g; c.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
    })();
    const glow = (color, x, y, z, size) => {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({map: glowTex, color, blending: THREE.AdditiveBlending,
        depthWrite: false, transparent: true, toneMapped: false}));
      s.position.set(x, y, z); s.scale.setScalar(size); s.visible = false; s.renderOrder = 4; craft.add(s); return s;
    };
    const beacon = mesh(ball(.07), new THREE.MeshBasicMaterial({color: 0xff2a20}), craft, false); beacon.position.set(BOOM.x - .5, BOOM.y + 1.3, 0);
    const beaconGlow = glow(0xff3224, beacon.position.x, beacon.position.y, 0, 1.3);
    const exhaust = glow(0xffa968, -1.82, .94, 0, 1.6);
    const muzzle = glow(0xffe3a2, 2.0, -.76, 0, 1);
    const flare = glow(0xff992c, 1.0, -.49, 1.38, 1.9);

    const paint = new THREE.Color(), burnt = new THREE.Color(scorched), discTint = new THREE.Color(0xffab6a);
    const healthyHeat = new THREE.Color(0xffbb8a), damagedHeat = new THREE.Color(0xff4a21);

    let spin = opts.spin ?? 1, clock = Math.random() * 3;
    function update(dt, s = spin, flight = noFlight) {
      spin = s; clock += dt;
      const saw = flight.saw || 0, damage = flight.damage || 0;
      const flicker = Math.sin(clock * 29) + .6 * Math.sin(clock * 47) > .55 ? 1 - .87 * damage : 1 - .26 * damage;
      rotorTilt.rotation.z = flight.tilt || 0;
      rotor.rotation.y += dt * S.rotorSpeed * spin;
      tail.rotation.z += dt * S.tailSpeed * spin;
      const blurK = clamp01((spin - .23) / .6);
      disc.visible = tailDisc.visible = blurK > .01;
      discMat.color.setHex(0xffffff).lerp(discTint, saw);
      discMat.opacity = (S.disc + .42 * saw + .035 * Math.sin(clock * 27)) * blurK;
      tailMat.opacity = S.disc * blurK;
      sawEdge.visible = saw > .08;
      sawMat.opacity = saw * (.74 + .14 * Math.sin(clock * 43));
      M.body.color.copy(paint.setHex(S.body).lerp(burnt, damage * .85));
      M.body.reflectivity = S.bodyShine * (1 - .52 * damage);
      M.lamp.color.setScalar((.91 + .09 * Math.sin(clock * 8)) * flicker);
      const beat = clock % S.beacon;
      beacon.visible = beaconGlow.visible = flicker > .3 && (beat < .066 || (beat > .15 && beat < .2));
      exhaust.visible = spin > .2;
      exhaust.material.opacity = spin * (.16 + .22 * damage + .07 * Math.sin(clock * 25));
      exhaust.material.color.copy(healthyHeat).lerp(damagedHeat, damage);
      exhaust.scale.set(1.5 + .44 * spin + .18 * Math.sin(clock * 34), .56 + damage * .37, 1);
      muzzle.visible = flight.gun > .03;
      if (muzzle.visible) { muzzle.scale.setScalar(.7 + .8 * flight.gun); muzzle.material.opacity = flight.gun; }
      flare.visible = flight.rocket > .03;
      if (flare.visible) flare.material.opacity = flight.rocket;
    }
    update(0);
    return {root, craft, rotor, tail, beacon, materials: M, update, settings: S,
      get spin() { return spin; }, set spin(v) { spin = v; }};
  }
  return {create, sky, merge, placer, SETTINGS};
}());
