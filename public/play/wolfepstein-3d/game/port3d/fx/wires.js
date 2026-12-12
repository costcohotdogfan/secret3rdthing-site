// Task 190: downed power lines (the look). hazards.js owns the wires (the WIRES tunables, the placed
// list, the rhythm, who gets hurt); this file draws them and lights the dark with them.
//
// Each wire: a junction box on a post (or a snapped, leaning pole) at the pier's edge, a dark cable
// snaking along the deck from it, bare copper at the frayed end. On its rhythm the end flickers blue
// (the warning), then discharges: a flash, jagged arcs to the deck and to any water near it, sparks,
// smoke, a scorch that grows under it.
//
// The light. The flash is a real point light: WIRES.lights of them (2), made once here and moved to
// whichever wires are live nearest Santa, so the scene's light count never changes after boot (a new
// light recompiles every shader). In the Rudolph Protocol's dark (visuals.js, task 175) the screen is
// black outside RUDOLF's glow, and only the glow layer draws over the black. So:
//   * everything self-lit here (the end's glow, the arcs, sparks, rings, the blue on wet tiles, the
//     box's lamp) sits on the glow layer while it's dark, and on layer 0 when it isn't;
//   * the flash lights are on both layers, and a copy of the pier round every wire (planks, edges,
//     water, crates, walls, the cable and its box: `pocket`) lives on the glow layer only, drawn
//     added-on with a material only those lights reach. Dark, it adds nothing; in a flash it is the
//     pier, seen for a moment. Guards, posts and Santa wrote depth in the main pass, so they stand
//     black against it. The pocket is weighted by the dark pass's own formula, so inside RUDOLF's
//     glow (where the real deck already takes the real light) it adds only what the dark took away.
// Nothing here reads or writes gameplay state.
//
// PortWires.create(THREE, scene, {list, settings, level, player})
//   list: hazards.js's wires, each with x, y, rad, length, kind, fx, fy (the frayed end), reach and,
//         every frame, state ('quiet' | 'warn' | 'discharge'), t, k, after, zap
//   .update(dt, {dark, camera, time})   every frame hazards.update runs
//   .discharge(w)                       the moment a wire fires: sparks, smoke, scorch
//   .lights, .pocket, .arcs, .sparks    for tuning and the self-test
window.PortWires = (function () {
  'use strict';
  const COLORS = {cable: 0x14161b, post: 0x2a2d35, box: 0x5d6570, stripe: 0xe0b020, copper: 0xd08a4a, lamp: 0xffb020,
    warn: 0x5aa0ff, flash: 0xdce8ff, ember: 0xff8a3a, wet: 0x3d8cff};
  // The pier as the pocket paints it: world.js's own colours, the water lifted so a flash finds it.
  const GROUND = {dock: 0x725a43, concrete: 0x515261, puddle: 0x3b5864, water: 0x1f5273, edge: 0x9a8262};
  const SOLID = {stone: [0x565267, 2.4], wood: [0x684942, 2.4], crate: [0x9a7048, 1.55], barrel: [0x8a4338, 1.35], door: [0x997b52, 2.25]};

  function create(THREE, scene, opts) {
    const {list, settings: W, level, player} = opts;
    const GLOW = (window.PortVisuals && PortVisuals.SETTINGS.blackout && PortVisuals.SETTINGS.blackout.layer) || 6;
    const root = new THREE.Group(); root.name = 'wires'; scene.add(root);
    const rng = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    const rand = (a, b) => a + Math.random() * (b - a);
    const lam = (color, emissive = 0, k = 0) => new THREE.MeshLambertMaterial({color, emissive, emissiveIntensity: k, flatShading: true});
    const mats = {cable: lam(COLORS.cable), post: lam(COLORS.post), box: lam(COLORS.box), stripe: lam(COLORS.stripe, 0x6a4a00, .35),
      copper: lam(COLORS.copper, 0x5a2a08, .5), lamp: new THREE.MeshBasicMaterial({color: COLORS.lamp, fog: false})};
    const glowables = [];   // everything self-lit: on the glow layer while it's dark
    const glowing = o => { glowables.push(o); return o; };

    // One chunky radial dot for every sprite here (fx.js's look).
    const dot = (() => {
      const cv = document.createElement('canvas'); cv.width = cv.height = 16;
      const c = cv.getContext('2d'), g = c.createRadialGradient(8, 8, 0, 8, 8, 8);
      g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.35, 'rgba(255,255,255,.7)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g; c.fillRect(0, 0, 16, 16);
      const t = new THREE.CanvasTexture(cv); t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false;
      return t;
    })();
    const sprite = (color, order = 7) => {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({map: dot, color, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false}));
      s.visible = false; s.renderOrder = order; root.add(s);
      return glowing(s);
    };
    // The scorch: a black blot with a ragged edge.
    const scorchTex = (() => {
      const cv = document.createElement('canvas'); cv.width = cv.height = 64;
      const c = cv.getContext('2d'), r = rng(190);
      for (let i = 0; i < 46; i++) {
        const a = r() * 6.283, d = r() * r() * 20, s = 5 + r() * 9, g = c.createRadialGradient(32 + Math.cos(a) * d, 32 + Math.sin(a) * d, 0, 32 + Math.cos(a) * d, 32 + Math.sin(a) * d, s);
        g.addColorStop(0, 'rgba(255,255,255,.5)'); g.addColorStop(1, 'rgba(255,255,255,0)');
        c.fillStyle = g; c.fillRect(0, 0, 64, 64);
      }
      return new THREE.CanvasTexture(cv);
    })();

    // ------------------------------------------------------------ the pocket's materials
    // Added-on Lambert that only the flash lights reach (it's on the glow layer), weighted on screen by
    // what the dark pass took away: visuals.js darkPass's formula, the same centre, radius and softness.
    const mask = {wireCenter: {value: new THREE.Vector2()}, wireRadius: {value: 1}, wireSoft: {value: 1}, wireAmount: {value: 0}, wireInner: {value: 0}};
    const pocketMats = new Map();
    function pocketMat(color, vertexColors = false) {
      const key = vertexColors ? 'v' : color;
      if (pocketMats.has(key)) return pocketMats.get(key);
      const m = new THREE.MeshLambertMaterial({color: vertexColors ? 0xffffff : color, vertexColors, flatShading: !vertexColors, transparent: true,
        blending: THREE.AdditiveBlending, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2});
      m.onBeforeCompile = shader => {
        if (!shader.fragmentShader.includes('#include <dithering_fragment>')) return;
        Object.assign(shader.uniforms, mask);
        shader.fragmentShader = 'uniform vec2 wireCenter; uniform float wireRadius, wireSoft, wireAmount, wireInner;\n' +
          shader.fragmentShader.replace('#include <dithering_fragment>', `#include <dithering_fragment>
          { float wd = distance(gl_FragCoord.xy, wireCenter);
            float wo = smoothstep(max(0.0, wireRadius - wireSoft), wireRadius, wd), wk = clamp(wd / max(wireRadius, 1.0), 0.0, 1.0);
            gl_FragColor.rgb *= wireAmount * clamp(wo + wireInner * wk * wk * (1.0 - wo), 0.0, 1.0); }`);
      };
      m.customProgramCacheKey = () => 'wire-pocket-v1';
      pocketMats.set(key, m);
      return m;
    }
    const pocket = new THREE.Group(); pocket.name = 'wire-pocket'; pocket.visible = false; root.add(pocket);
    const lift = (hex, k) => new THREE.Color(hex).lerp(new THREE.Color(0xffffff), k).getHex();

    // ------------------------------------------------------------ each wire's stand, cable and frayed end
    const ringGeo = new THREE.RingGeometry(.955, 1, 48); ringGeo.rotateX(-Math.PI / 2);
    const strandGeo = new THREE.ConeGeometry(.012, .16, 4); strandGeo.translate(0, .08, 0);
    // Everything that never moves (stands, cables, strands) is built here as parts, then merged below into one
    // mesh: one draw call, and one in the shadow pass, however many wires there are.
    const build = new THREE.Group(), scorchPos = [], scorchUv = [], scorchCol = [];
    list.forEach((w, i) => {
      const r = rng(1900 + i * 77), dx = Math.cos(w.rad), dz = Math.sin(w.rad), px = -dz, pz = dx;
      const stand = new THREE.Group(); stand.position.set(w.x, 0, w.y); stand.rotation.y = -w.rad; build.add(stand);
      const add = (geo, mat, x, y, z, parent = stand) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m; };
      let top;
      if (w.kind === 'pole') {   // a snapped pole, leaning off the way its line fell
        const lean = new THREE.Group(); lean.rotation.z = -.13; stand.add(lean);
        add(new THREE.CylinderGeometry(.065, .09, 2.5, 6), mats.post, 0, 1.25, 0, lean);
        add(new THREE.BoxGeometry(.09, .09, .95), mats.post, 0, 2.28, 0, lean);
        for (const s of [-.34, .34]) add(new THREE.CylinderGeometry(.045, .055, .12, 6), mats.box, 0, 2.38, s, lean);
        add(new THREE.SphereGeometry(.04, 6, 4), mats.lamp, .07, 2.05, 0, lean);
        top = 2.2;
      } else {   // a junction box on a post, its door hanging open
        add(new THREE.CylinderGeometry(.045, .06, 1, 6), mats.post, 0, .5, 0);
        add(new THREE.BoxGeometry(.2, .44, .36), mats.box, 0, 1.04, 0);
        add(new THREE.BoxGeometry(.205, .07, .365), mats.stripe, 0, .9, 0);
        const door = add(new THREE.BoxGeometry(.02, .4, .32), mats.box, .17, 1.04, .26); door.rotation.y = -1.1;
        add(new THREE.SphereGeometry(.035, 6, 4), mats.lamp, .03, 1.3, -.1);
        top = .98;
      }
      // the cable: off the stand, down to the deck, along it with a wander, the last hand's width lifted
      const at = (s, h, side = 0) => new THREE.Vector3(w.x + dx * s + px * side, h, w.y + dz * s + pz * side);
      const pts = [at(.08, top), at(.26, top * .5, (r() - .5) * .1), at(.5, .07, (r() - .5) * .16)];
      const n = Math.max(2, Math.round((w.length - .5) / .42));
      for (let j = 1; j < n; j++) pts.push(at(.5 + (w.length - .62) * j / n, .045, (r() - .5) * .34));
      pts.push(at(w.length - .12, .07), at(w.length, W.tipHeight));
      const curve = new THREE.CatmullRomCurve3(pts);
      build.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 30, .034, 5), mats.cable));
      // bare strands at the end
      const tip = new THREE.Group(); tip.position.set(w.fx, W.tipHeight, w.fy); tip.rotation.y = -w.rad; build.add(tip);
      for (let j = 0; j < 4; j++) { const s = new THREE.Mesh(strandGeo, mats.copper); s.rotation.set((r() - .5) * .9, 0, -Math.PI / 2 + (r() - .5) * .9); tip.add(s); }
      // scorch under the end: a quad of the one scorch mesh, its opacity in its vertex alpha
      { const a = r() * 6.283, S = W.scorch.size, ca = Math.cos(a) * S, sa = Math.sin(a) * S, y = .006;
        const q = [[-ca + sa, -sa - ca, 0, 0], [-ca - sa, -sa + ca, 0, 1], [ca - sa, sa + ca, 1, 1], [ca + sa, sa - ca, 1, 0]];
        for (const k of [0, 1, 2, 0, 2, 3]) { scorchPos.push(w.fx + q[k][0], y, w.fy + q[k][1]); scorchUv.push(q[k][2], q[k][3]); scorchCol.push(1, 1, 1, W.scorch.start); } }
      // its reach on the deck, shown while it warns and fires
      const ring = glowing(new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({color: COLORS.warn, transparent: true, opacity: 0, blending: THREE.AdditiveBlending,
        depthWrite: false, side: THREE.DoubleSide, fog: false})));
      ring.position.set(w.fx, .035, w.fy); ring.scale.setScalar(w.reach); ring.renderOrder = 4; ring.visible = false; root.add(ring);
      // the water it reaches: puddles and sea within the wet reach go blue with it
      const wetPos = [];
      const R = W.wetReach + .6;
      for (let ty = Math.floor(w.fy - R); ty <= Math.floor(w.fy + R); ty++) for (let tx = Math.floor(w.fx - R); tx <= Math.floor(w.fx + R); tx++) {
        const t = level.tileAt(tx, ty), cx = Math.max(tx, Math.min(w.fx, tx + 1)), cy = Math.max(ty, Math.min(w.fy, ty + 1));
        if ((t.name !== 'water' && !t.puddle) || Math.hypot(cx - w.fx, cy - w.fy) > W.wetReach) continue;
        const h = t.puddle ? .02 : -.06, a = .04;
        wetPos.push(tx + a, h, ty + a, tx + a, h, ty + 1 - a, tx + 1 - a, h, ty + a, tx + 1 - a, h, ty + a, tx + a, h, ty + 1 - a, tx + 1 - a, h, ty + 1 - a);
      }
      let wet = null;
      if (wetPos.length) {
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(wetPos, 3));
        wet = glowing(new THREE.Mesh(g, new THREE.MeshBasicMaterial({color: COLORS.wet, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false})));
        wet.renderOrder = 4; wet.visible = false; root.add(wet);
      }
      // where its arcs can land on water: the nearest point of each wet tile, a few of them, spread out
      const marks = [];
      const A = W.arc.water;
      for (let ty = Math.floor(w.fy - A); ty <= Math.floor(w.fy + A); ty++) for (let tx = Math.floor(w.fx - A); tx <= Math.floor(w.fx + A); tx++) {
        const t = level.tileAt(tx, ty);
        if (t.name !== 'water' && !t.puddle) continue;
        const cx = Math.max(tx + .2, Math.min(w.fx, tx + .8)), cy = Math.max(ty + .2, Math.min(w.fy, ty + .8)), d = Math.hypot(cx - w.fx, cy - w.fy);
        if (d <= A) marks.push({x: cx, y: t.puddle ? .03 : -.05, z: cy, d});
      }
      marks.sort((p, q) => p.d - q.d);
      const water = [];
      for (const m of marks) if (water.length < 4 && water.every(q => Math.hypot(q.x - m.x, q.z - m.z) > .9)) water.push(m);
      w.view = {index: i, ring, wet, water, glow: sprite(COLORS.warn), lum: 0, burnt: W.scorch.start};
    });
    // the merge: lit parts into one vertex-coloured mesh, the lamps into another; a paler copy is kept for the pocket
    const twinTris = {pos: [], nor: [], col: []};
    const lampAt = [];   // each stand's lamp: drawn as a point with the pin-pricks
    (function merge() {
      build.updateMatrixWorld(true);
      const lit = {pos: [], nor: [], col: []};
      const v = new THREE.Vector3(), nm = new THREE.Matrix3(), c = new THREE.Color(), t = new THREE.Color();
      build.traverse(o => {
        if (!o.isMesh) return;
        const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry, P = g.attributes.position, N = g.attributes.normal;
        const lamp = o.material === mats.lamp, into = lit;
        if (lamp) { o.getWorldPosition(v); lampAt.push(v.x, v.y, v.z); }
        nm.getNormalMatrix(o.matrixWorld); if (lamp) c.set(0x2a1c06); else c.copy(o.material.color); t.set(o.material === mats.cable ? 0x4d5058 : lift(o.material.color.getHex(), .1));
        for (let k = 0; k < P.count; k++) {
          v.fromBufferAttribute(P, k).applyMatrix4(o.matrixWorld); into.pos.push(v.x, v.y, v.z); if (!lamp) twinTris.pos.push(v.x, v.y, v.z);
          v.fromBufferAttribute(N, k).applyMatrix3(nm).normalize(); into.nor.push(v.x, v.y, v.z); if (!lamp) twinTris.nor.push(v.x, v.y, v.z);
          into.col.push(c.r, c.g, c.b); if (!lamp) twinTris.col.push(t.r, t.g, t.b);
        }
      });
      const mesh = (tris, mat) => { const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(tris.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(tris.nor, 3));
        if (mat.vertexColors) g.setAttribute('color', new THREE.Float32BufferAttribute(tris.col, 3));
        const m = new THREE.Mesh(g, mat); root.add(m); return m; };
      mesh(lit, new THREE.MeshLambertMaterial({vertexColors: true, flatShading: true})).name = 'wire-cables';   // no shadow: a pass of its own for a cable on the deck
    }());
    // every frayed end at rest: a faint blue pin-prick, so the wires can be found in the dark; and each stand's
    // amber lamp, blinking (one draw for all of them)
    const pinGeo = new THREE.BufferGeometry();
    pinGeo.setAttribute('position', new THREE.Float32BufferAttribute(list.flatMap(w => [w.fx, W.tipHeight + .03, w.fy]).concat(lampAt), 3));
    const pinCol = new Float32Array((list.length + lampAt.length / 3) * 3), cPin = new THREE.Color(0x6f9fe0), cLampOn = new THREE.Color(COLORS.lamp), cLampOff = new THREE.Color(0x3a2606);
    for (let k = 0; k < list.length; k++) cPin.toArray(pinCol, k * 3);
    pinGeo.setAttribute('color', new THREE.BufferAttribute(pinCol, 3));
    const pins = glowing(new THREE.Points(pinGeo, new THREE.PointsMaterial({vertexColors: true, size: 4, sizeAttenuation: false, transparent: true, opacity: .8,
      blending: THREE.AdditiveBlending, depthWrite: false, fog: false})));
    pins.frustumCulled = false; pins.renderOrder = 6; pins.name = 'wire-pins'; root.add(pins);
    const scorchGeo = new THREE.BufferGeometry();
    scorchGeo.setAttribute('position', new THREE.Float32BufferAttribute(scorchPos, 3)); scorchGeo.setAttribute('uv', new THREE.Float32BufferAttribute(scorchUv, 2));
    scorchGeo.setAttribute('color', new THREE.Float32BufferAttribute(scorchCol, 4));
    const scorch = new THREE.Mesh(scorchGeo, new THREE.MeshBasicMaterial({map: scorchTex, color: 0x050403, vertexColors: true, transparent: true,
      depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1}));
    scorch.renderOrder = 1; scorch.name = 'wire-scorch'; root.add(scorch);

    // ------------------------------------------------------------ the pocket: the pier round every wire
    const pocketChunks = [];
    (function buildPocket() {
      const R = W.pocket.radius, width = 10, chunks = new Map(), c = new THREE.Color(), cells = new Set();
      function chunkAt(x) {
        const index = Math.floor(x / width);
        if (!chunks.has(index)) chunks.set(index, {pos: [], nor: [], col: []});
        return chunks.get(index);
      }
      let chunk;
      const shade = (x, y, k) => { const v = Math.sin(x * 127.1 + y * 311.7 + k * 74.7) * 43758.5453; return v - Math.floor(v); };
      const quad = (a, b, d, e, n, hex, k = 1, ks = null) => {   // a-b-d-e round the face, normal n
        c.set(hex);
        const {pos, nor, col} = chunk;
        const v = [a, b, d, a, d, e], kk = ks ? [ks[0], ks[1], ks[2], ks[0], ks[2], ks[3]] : null;
        for (let j = 0; j < 6; j++) { pos.push(v[j][0], v[j][1], v[j][2]); nor.push(n[0], n[1], n[2]); const s = k * (kk ? kk[j] : 1) * W.pocket.gain; col.push(c.r * s, c.g * s, c.b * s); }
      };
      const burnt = (x, z) => {   // the deck is darker round a frayed end
        let k = 1;
        for (const w of list) k = Math.min(k, Math.max(.3, Math.min(1, (Math.hypot(x - w.fx, z - w.fy) - .15) / W.scorch.size)));
        return k;
      };
      const UP = [0, 1, 0];
      for (const w of list) for (let ty = Math.floor(w.fy - R); ty <= Math.floor(w.fy + R); ty++) for (let tx = Math.floor(w.fx - R); tx <= Math.floor(w.fx + R); tx++) {
        if (Math.hypot(tx + .5 - w.fx, ty + .5 - w.fy) > R || tx < 0 || ty < 0 || tx >= level.width || ty >= level.height) continue;
        const id = ty * level.width + tx;
        if (cells.has(id)) continue;
        cells.add(id);
        chunk = chunkAt(tx);
        const t = level.tileAt(tx, ty);
        if (t.name === 'water') {
          const h = -.07;
          quad([tx, h, ty], [tx, h, ty + 1], [tx + 1, h, ty + 1], [tx + 1, h, ty], UP, GROUND.water, .75 + .5 * shade(tx, ty, 1));
          continue;
        }
        const ground = t.name === 'dock' || t.name === 'start' ? 'dock' : t.puddle ? 'puddle' : 'concrete';
        const solid = t.solid ? SOLID[t.name] || (t.height ? SOLID.stone : null) : null;
        if (!solid) {
          const y = .004, near = list.some(q => Math.hypot(tx + .5 - q.fx, ty + .5 - q.fy) < W.scorch.size + 1.2);
          const cols = near ? 2 : 1, rr = near || ground === 'dock' ? 2 : 1;
          for (let j = 0; j < rr; j++) for (let i = 0; i < cols; i++) {
            const x0 = tx + i / cols, x1 = tx + (i + 1) / cols, z0 = ty + j / rr, z1 = ty + (j + 1) / rr;
            const plank = ground === 'dock' ? .86 + .28 * shade(tx, ty * 4 + Math.floor(j * 4 / rr), 2) : .92 + .16 * shade(tx, ty, 3);
            quad([x0, y, z0], [x0, y, z1], [x1, y, z1], [x1, y, z0], UP, GROUND[ground], plank, near ? [burnt(x0, z0), burnt(x0, z1), burnt(x1, z1), burnt(x1, z0)] : null);
          }
          // the pier's edge: a pale beam along any side that meets the water
          for (const [ex, ey] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
            if (level.tileAt(tx + ex, ty + ey).name !== 'water') continue;
            const e = .09, y2 = .008;
            if (ey) { const z0 = ey < 0 ? ty : ty + 1 - e;
              quad([tx, y2, z0], [tx, y2, z0 + e], [tx + 1, y2, z0 + e], [tx + 1, y2, z0], UP, GROUND.edge);
            } else { const x0 = ex < 0 ? tx : tx + 1 - e;
              quad([x0, y2, ty], [x0, y2, ty + 1], [x0 + e, y2, ty + 1], [x0 + e, y2, ty], UP, GROUND.edge);
            }
          }
          continue;
        }
        // a block: its top, and each side that doesn't face another block as tall
        const [hex, h] = solid, a = .01, x0 = tx + a, x1 = tx + 1 - a, z0 = ty + a, z1 = ty + 1 - a;
        const tall = (ox, oy) => { const o = level.tileAt(tx + ox, ty + oy), s = o.solid && o.name !== 'water' ? SOLID[o.name] || (o.height ? SOLID.stone : null) : null; return !!s && s[1] >= h; };
        quad([x0, h, z0], [x0, h, z1], [x1, h, z1], [x1, h, z0], UP, hex, 1.05);
        if (!tall(0, -1)) quad([x0, 0, z0], [x0, h, z0], [x1, h, z0], [x1, 0, z0], [0, 0, -1], hex);
        if (!tall(0, 1)) quad([x1, 0, z1], [x1, h, z1], [x0, h, z1], [x0, 0, z1], [0, 0, 1], hex);
        if (!tall(-1, 0)) quad([x0, 0, z1], [x0, h, z1], [x0, h, z0], [x0, 0, z0], [-1, 0, 0], hex);
        if (!tall(1, 0)) quad([x1, 0, z0], [x1, h, z0], [x1, h, z1], [x1, 0, z1], [1, 0, 0], hex);
      }
      // Each stand and cable triangle belongs to one chunk, by its centroid.
      for (let k = 0; k < twinTris.pos.length; k += 9) {
        const {pos, nor, col} = chunkAt((twinTris.pos[k] + twinTris.pos[k + 3] + twinTris.pos[k + 6]) / 3);
        for (let j = k; j < k + 9; j++) {
          pos.push(twinTris.pos[j]); nor.push(twinTris.nor[j]); col.push(twinTris.col[j] * W.pocket.gain);
        }
      }
      const m = pocketMat(0, true); m.side = THREE.DoubleSide;
      // All chunks share the dark pass's circle for this render.
      const p = new THREE.Vector3(), size = new THREE.Vector2();
      let maskFrame = -1;
      function updateMask(renderer, sc, camera) {
        const frame = renderer.info.render.frame;
        if (maskFrame === frame) return;
        maskFrame = frame;
        const V = window.Port3D && Port3D.visuals, dark = V && V.blackout;
        mask.wireAmount.value = dark ? dark.amount : 0;
        if (!dark) return;
        renderer.getDrawingBufferSize(size);
        p.set(player.x, .85, player.y).project(camera);
        mask.wireCenter.value.set((p.x * .5 + .5) * size.x, (p.y * .5 + .5) * size.y);
        const ppt = camera.isOrthographicCamera ? size.y * camera.zoom / (camera.top - camera.bottom) : size.y / 12;
        mask.wireRadius.value = Math.max(1, dark.radius * ppt);
        mask.wireSoft.value = Math.max(1, Math.min(dark.radius, V.settings.windowSoftness) * ppt);
        mask.wireInner.value = V.settings.blackout.inner;
      }
      for (const [index, {pos, nor, col}] of chunks) {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
        g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
        g.computeBoundingSphere();
        const mesh = new THREE.Mesh(g, m);
        mesh.name = 'wire-pocket-pier'; mesh.frustumCulled = true; mesh.layers.set(GLOW); mesh.renderOrder = 2; mesh.visible = false;
        mesh.onBeforeRender = updateMask;
        pocket.add(mesh);
        pocketChunks.push({mesh, minX: index * width, maxX: (index + 1) * width});
      }
      pocket.userData.pier = pocketChunks[0].mesh;
      pocket.userData.tiles = cells.size;
    }());

    // ------------------------------------------------------------ the flash lights (made once, shared)
    const lights = [];
    for (let i = 0; i < Math.max(1, Math.min(2, W.lights)); i++) {
      const light = new THREE.PointLight(W.light.color, 0, W.light.reach, W.light.decay);
      light.position.set(list[0].fx, W.light.height, list[0].fy); light.layers.enable(GLOW); root.add(light);
      const bloom = sprite(COLORS.flash, 6);
      lights.push({light, bloom, wire: null});
    }
    const cWarn = new THREE.Color(COLORS.warn), cFlash = new THREE.Color(W.light.color), cEmber = new THREE.Color(COLORS.ember);

    // ------------------------------------------------------------ arcs: ribbons that face the camera
    const ARC_MAX = 320;   // quads
    const arcPos = new Float32Array(ARC_MAX * 18), arcCol = new Float32Array(ARC_MAX * 18);
    const arcGeo = new THREE.BufferGeometry();
    arcGeo.setAttribute('position', new THREE.BufferAttribute(arcPos, 3)); arcGeo.setAttribute('color', new THREE.BufferAttribute(arcCol, 3));
    arcGeo.setDrawRange(0, 0);
    const arcs = glowing(new THREE.Mesh(arcGeo, new THREE.MeshBasicMaterial({vertexColors: true, transparent: true, blending: THREE.AdditiveBlending,
      depthWrite: false, side: THREE.DoubleSide, fog: false})));
    arcs.frustumCulled = false; arcs.renderOrder = 7; arcs.name = 'wire-arcs'; arcs.visible = false; root.add(arcs);
    let arcN = 0, arcClock = 0;
    const view = new THREE.Vector3(0, -1, 0), va = new THREE.Vector3(), vb = new THREE.Vector3(), side = new THREE.Vector3(), seg = new THREE.Vector3();
    function ribbon(a, b, width, r, g, bl) {
      if (arcN >= ARC_MAX) return;
      seg.subVectors(b, a); side.crossVectors(seg, view);
      if (side.lengthSq() < 1e-8) side.set(1, 0, 0);
      side.normalize().multiplyScalar(width / 2);
      const o = arcN * 18, P = arcPos;
      const put = (k, v, s) => { P[o + k] = v.x + side.x * s; P[o + k + 1] = v.y + side.y * s; P[o + k + 2] = v.z + side.z * s; };
      put(0, a, 1); put(3, a, -1); put(6, b, 1); put(9, b, 1); put(12, a, -1); put(15, b, -1);
      for (let k = 0; k < 18; k += 3) { arcCol[o + k] = r; arcCol[o + k + 1] = g; arcCol[o + k + 2] = bl; }
      arcN++;
    }
    // a jagged bolt from a to b: a wide blue halo under a thin white core; it may fork once
    const bolt = (ax, ay, az, bx, by, bz, bright, jitter, fork) => {
      const d = Math.hypot(bx - ax, by - ay, bz - az), n = Math.max(2, Math.min(8, Math.ceil(d / .3)));
      let x = ax, y = ay, z = az;
      for (let i = 1; i <= n; i++) {
        const t = i / n, j = i < n ? jitter : 0;
        const nx = ax + (bx - ax) * t + rand(-j, j), ny = ay + (by - ay) * t + Math.sin(t * Math.PI) * d * .12 + rand(-j, j) * .6, nz = az + (bz - az) * t + rand(-j, j);
        va.set(x, y, z); vb.set(nx, ny, nz);
        ribbon(va, vb, W.arc.halo, .16 * bright, .36 * bright, .95 * bright);
        ribbon(va, vb, W.arc.core, .85 * bright, .93 * bright, bright);
        if (fork && i === Math.ceil(n / 2) && Math.random() < .55) { const a = rand(0, 6.283), l = rand(.3, .7); bolt(nx, ny, nz, nx + Math.cos(a) * l, Math.max(.02, ny - .2), nz + Math.sin(a) * l, bright * .7, jitter * .7, false); }
        x = nx; y = ny; z = nz;
      }
    };
    const splashes = []; for (let i = 0; i < 8; i++) splashes.push(sprite(COLORS.wet, 6));
    let splashN = 0;
    const splash = (x, y, z, size, k, color) => {
      if (splashN >= splashes.length) return;
      const s = splashes[splashN++]; s.position.set(x, y, z); s.scale.setScalar(size); s.material.opacity = k; s.material.color.set(color); s.visible = true;
    };

    // ------------------------------------------------------------ sparks: one pool of points
    const SP = W.sparks.pool, spPos = new Float32Array(SP * 3).fill(-50), spCol = new Float32Array(SP * 3), spVel = new Float32Array(SP * 3), spLife = new Float32Array(SP), spMax = new Float32Array(SP);
    const spGeo = new THREE.BufferGeometry();
    spGeo.setAttribute('position', new THREE.BufferAttribute(spPos, 3)); spGeo.setAttribute('color', new THREE.BufferAttribute(spCol, 3));
    const sparks = glowing(new THREE.Points(spGeo, new THREE.PointsMaterial({size: W.sparks.size, sizeAttenuation: false, vertexColors: true, transparent: true,
      blending: THREE.AdditiveBlending, depthWrite: false, fog: false})));
    sparks.frustumCulled = false; sparks.renderOrder = 7; sparks.name = 'wire-sparks'; sparks.visible = false; root.add(sparks);
    let spNext = 0, spAlive = 0;
    function emit(x, y, z, n, speed, up, life) {
      for (let i = 0; i < n; i++) {
        const k = spNext; spNext = (spNext + 1) % SP;
        const a = rand(0, 6.283), s = rand(.35, 1) * speed;
        spPos[k * 3] = x; spPos[k * 3 + 1] = y; spPos[k * 3 + 2] = z;
        spVel[k * 3] = Math.cos(a) * s; spVel[k * 3 + 1] = rand(.4, 1) * up; spVel[k * 3 + 2] = Math.sin(a) * s;
        spLife[k] = spMax[k] = rand(.5, 1) * life;
      }
      spAlive = Math.max(spAlive, 1);
    }
    function stepSparks(dt) {
      if (!spAlive) return;
      let alive = 0;
      for (let k = 0; k < SP; k++) {
        if (spLife[k] <= 0) continue;
        spLife[k] -= dt;
        const o = k * 3;
        if (spLife[k] <= 0) { spPos[o + 1] = -50; spCol[o] = spCol[o + 1] = spCol[o + 2] = 0; continue; }
        alive++;
        spVel[o + 1] -= 9 * dt;
        spPos[o] += spVel[o] * dt; spPos[o + 1] += spVel[o + 1] * dt; spPos[o + 2] += spVel[o + 2] * dt;
        if (spPos[o + 1] < .03 && spVel[o + 1] < 0) { spPos[o + 1] = .03; spVel[o + 1] *= -.38; spVel[o] *= .6; spVel[o + 2] *= .6; }
        const q = spLife[k] / spMax[k];   // white, then blue, then a dying orange
        if (q > .6) { spCol[o] = .9; spCol[o + 1] = .95; spCol[o + 2] = 1; }
        else if (q > .3) { spCol[o] = .4; spCol[o + 1] = .66; spCol[o + 2] = 1; }
        else { const e = q / .3; spCol[o] = e; spCol[o + 1] = .5 * e; spCol[o + 2] = .16 * e; }
      }
      spAlive = alive;
      spGeo.attributes.position.needsUpdate = true; spGeo.attributes.color.needsUpdate = true;
    }

    // smoke and a few bouncing embers through fx.js (they show in the flash's own light and in RUDOLF's)
    let fxDefined = false;
    function smoke(w) {
      if (!window.FX) return;
      if (!fxDefined) {
        fxDefined = true;
        FX.define('wirezap', (pos, o, fx) => {
          for (let i = 0; i < 3; i++) {
            const m = fx.puff('mist', pos.x + fx.rand(-.15, .15), pos.y + .1 + i * .12, pos.z + fx.rand(-.15, .15), fx.rand(.45, .8), fx.rand(.9, 1.6));
            if (!m) return;
            m.peak = .09; m.grow = 1.1; m.fade = .4; m.vel.set(fx.rand(-.12, .12), fx.rand(.35, .6), fx.rand(-.12, .12));
          }
          for (let i = 0; i < 5; i++) {
            const p = fx.piece('flame', i % 2 ? 'ember' : 'gold'); if (!p) return;
            const a = fx.rand(0, 6.283), s = fx.rand(1, 2.6);
            p.pos.set(pos.x, pos.y, pos.z); p.vel.set(Math.cos(a) * s, fx.rand(1.5, 3.2), Math.sin(a) * s);
            p.size = fx.rand(.035, .06); p.life = p.max = fx.rand(.5, 1); p.bounce = .4; p.drag = 1.2; p.shrink = .3;
          }
        }, [{}]);
      }
      FX.spawn('wirezap', {x: w.fx, y: W.tipHeight, z: w.fy}, {});
    }
    // hazards.js: this wire just fired
    function discharge(w) {
      const v = w.view;
      v.burnt = Math.min(W.scorch.max, v.burnt + W.scorch.step);
      const alpha = scorchGeo.attributes.color; for (let k = 0; k < 6; k++) alpha.setW(v.index * 6 + k, v.burnt); alpha.needsUpdate = true;
      if (Math.hypot(player.x - w.fx, player.y - w.fy) > W.viewRange) return;
      emit(w.fx, W.tipHeight, w.fy, W.sparks.burst, 3.6, 4.4, .8);
      smoke(w);
    }

    // ------------------------------------------------------------ every frame
    let layer = 0, clock = 0;
    function setLayer(to) {
      if (to === layer) return;
      layer = to;
      for (const o of glowables) o.layers.set(to);
    }
    const order = [];
    let lampWas = null;
    let stamp = performance.now();
    function update(dt, ctx) {
      clock += dt; stamp = performance.now();
      setLayer(ctx.dark ? GLOW : 0);
      if (ctx.camera) ctx.camera.getWorldDirection(view);
      arcClock += dt;
      const redraw = arcClock >= W.arc.rate;
      if (redraw) { arcClock = 0; arcN = 0; splashN = 0; }
      order.length = 0;
      const lampOn = Math.floor(clock * 1.4) % 2 === 0;
      if (lampOn !== lampWas) { lampWas = lampOn; for (let k = list.length; k < pinCol.length / 3; k++) (lampOn ? cLampOn : cLampOff).toArray(pinCol, k * 3); pinGeo.attributes.color.needsUpdate = true; }
      list.forEach((w, i) => {
        const v = w.view, d = Math.hypot(player.x - w.fx, player.y - w.fy), near = d <= W.viewRange;
        v.lum = 0;
        if (!near) { v.glow.visible = false; v.ring.visible = false; if (v.wet) v.wet.visible = false; return; }
        // an uneven flicker, different on every wire
        const f = Math.sin(clock * 47 + i * 3.1) + Math.sin(clock * 31.7 + i * 1.7) + Math.sin(clock * 83.3 + i);
        let glow = 0, size = .2, ring = 0, wet = 0, color = cWarn;
        if (w.state === 'warn') {
          const on = f > .7 - 1.6 * w.k;   // more of the time as the discharge nears
          glow = on ? .6 + .4 * w.k : .14; size = on ? .5 + .55 * w.k : .26;
          ring = on ? .12 + .2 * w.k : .05; wet = on ? .1 + .16 * w.k : .03;
          v.lum = on ? W.light.warn * (.45 + .55 * w.k) : 0;
          if (redraw && on) {   // little blue jumps from the end to the deck
            for (let j = 0; j < 2; j++) { const a = rand(0, 6.283), l = rand(.18, .3 + .35 * w.k); bolt(w.fx, W.tipHeight, w.fy, w.fx + Math.cos(a) * l, .02, w.fy + Math.sin(a) * l, .8, .05, false); }
            if (Math.random() < .5) emit(w.fx, W.tipHeight, w.fy, 2, 1.4, 2.2, .35);
          }
        } else if (w.state === 'discharge') {
          const q = w.t / W.discharge;   // a hard start, a shallow strobe, a fall in the last fifth
          const e = Math.min(1, w.t / .025) * (1 - .3 * q) * (1 - W.light.strobe * (.5 + .5 * Math.sin(w.t * 6.283 * W.light.strobeHz))) * (q > .8 ? 1 - (q - .8) * 3 : 1);
          glow = .9; size = .9 + .5 * e; ring = .2 + .45 * e; wet = .26 * e + .06; color = cFlash; v.lum = e;
          if (redraw) {
            // to the water first (every mark it has, the nearest always), then to the deck inside its reach
            v.water.forEach((m, j) => {
              if (j && Math.random() < .35) return;
              bolt(w.fx, W.tipHeight, w.fy, m.x, m.y, m.z, 1, W.arc.jitter, true);
              splash(m.x, m.y + .05, m.z, .9 + .5 * Math.random(), .8 * e, COLORS.wet);
              for (let c = 0; c < 2; c++) { const a = rand(0, 6.283), l = rand(.35, .8); bolt(m.x, m.y, m.z, m.x + Math.cos(a) * l, m.y, m.z + Math.sin(a) * l, .6, .07, false); }   // it crawls on the water
            });
            for (let j = Math.min(v.water.length, 2); j < W.arc.bolts; j++) { const a = rand(0, 6.283), l = w.reach * rand(.45, 1); bolt(w.fx, W.tipHeight, w.fy, w.fx + Math.cos(a) * l, .02, w.fy + Math.sin(a) * l, .9, W.arc.jitter, true); }
            if (Math.random() < .6) emit(w.fx, W.tipHeight, w.fy, 3, 2.6, 3, .5);
          }
        } else {   // quiet: an ember after a discharge, then a pin-prick that blips now and then
          const ember = w.after < W.afterglow ? 1 - w.after / W.afterglow : 0;
          if (ember > 0) { glow = .2 + .7 * ember; size = .22 + .4 * ember; color = cEmber; v.lum = W.light.ember * ember; }
          else if (f > 2.45) { glow = .55; size = .3; }   // at rest: the pin-prick (pins), and a blip now and then
        }
        if (w.zap > 0 && redraw) {   // it has hold of Santa
          bolt(w.fx, W.tipHeight, w.fy, player.x, .85, player.y, 1, W.arc.jitter, false);
          for (let j = 0; j < 3; j++) { const a = rand(0, 6.283); bolt(player.x, rand(.3, 1.3), player.y, player.x + Math.cos(a) * .4, rand(.1, 1.4), player.y + Math.sin(a) * .4, .8, .06, false); }
          splash(player.x, .85, player.y, 1.5, .7, COLORS.flash);
        }
        v.glow.visible = glow > 0; v.glow.position.set(w.fx, W.tipHeight + .03, w.fy); v.glow.scale.setScalar(size); v.glow.material.opacity = glow; v.glow.material.color.copy(color);
        v.ring.visible = ring > 0; v.ring.material.opacity = ring; v.ring.material.color.copy(w.state === 'discharge' ? cFlash : cWarn);
        if (v.wet) { v.wet.visible = wet > 0; v.wet.material.opacity = wet; }
        if (v.lum > .004) order.push(w);
        v.color = color; v.dist = d;
      });
      if (redraw) {
        for (let i = splashN; i < splashes.length; i++) splashes[i].visible = false;
        arcs.visible = arcN > 0;
        if (arcN) { arcGeo.setDrawRange(0, arcN * 6); arcGeo.attributes.position.needsUpdate = true; arcGeo.attributes.color.needsUpdate = true; }
      }
      // the lights go to the brightest live wires, the nearer one first on a tie
      order.sort((p, q) => q.view.lum - p.view.lum || p.view.dist - q.view.dist);
      let lit = false;
      lights.forEach((L, i) => {
        const w = order[i] || null; L.wire = w;
        if (!w) { L.light.intensity = 0; L.bloom.visible = false; return; }
        const v = w.view; lit = true;
        L.light.position.set(w.fx, W.light.height, w.fy); L.light.color.copy(v.color); L.light.intensity = W.light.intensity * v.lum;
        L.bloom.visible = w.state === 'discharge'; L.bloom.position.set(w.fx, .5, w.fy);
        L.bloom.scale.setScalar(W.light.bloom * (.7 + .3 * v.lum)); L.bloom.material.opacity = .22 * v.lum;
      });
      pocket.visible = !!ctx.dark && lit;
      if (pocket.visible) {
        const reach = W.pocket.radius + 1;
        for (const {mesh, minX, maxX} of pocketChunks) {
          mesh.visible = lights.some(({light, wire}) => wire && light.intensity > 0 &&
            minX <= wire.fx + reach && maxX >= wire.fx - reach);
        }
      }
      stepSparks(dt); sparks.visible = spAlive > 0;
    }
    // everything dark and still (a respawn, or the game held: see the watch below)
    function reset() {
      arcN = 0; arcGeo.setDrawRange(0, 0); arcs.visible = false;
      for (const s of splashes) s.visible = false;
      for (const L of lights) { L.light.intensity = 0; L.bloom.visible = false; L.wire = null; }
      for (const w of list) { w.view.ring.visible = false; if (w.view.wet) w.view.wet.visible = false; w.view.glow.visible = false; }
      pocket.visible = false;
    }
    // hazards.update isn't called while the game is held (a call, the save bag, a card, the death staging), so a
    // flash caught mid-discharge would hang there, lit. The pin-pricks are drawn every frame, so they ask, and puts the
    // wires out if they haven't been updated for a moment. The next update lights them again.
    let held = false;
    pins.onBeforeRender = () => { const stale = performance.now() - stamp > W.holdAfter * 1000; if (stale && !held) reset(); held = stale; };
    return {update, discharge, reset, root, pocket, lights, arcs, sparks, glowables, mask, layer: GLOW,
      get arcCount() { return arcN; }, get sparkCount() { return spAlive; }, get onLayer() { return layer; }};
  }
  return {create, COLORS};
}());
