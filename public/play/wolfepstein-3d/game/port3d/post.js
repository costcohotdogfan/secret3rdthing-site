// Task 180: the pixel post pass, so the 3D world sits with Luke's pixel sprites.
//
// The whole frame (visuals.js's render, its dark pass and its silhouette pass, untouched) is drawn
// into one off-screen target at the game's resolution, then put on screen by one shader that:
//   * pixelates the WORLD into blocks (2 x 2 at 1600 wide: the chunkiness the game had at 800),
//   * pulls the world's colours toward the sprites' palette (read off the sheets by
//     tools/pack_sprites.py, plus the night's own blues and lamp oranges), choosing between the two
//     nearest palette colours with an ordered 4 x 4 dither on the block grid,
//   * adds a little grain on the same grid,
//   * and leaves SPRITE pixels alone: sprites3d.js writes alpha 0.5 where a sprite is, so they
//     stay one sheet pixel to one screen pixel, undithered.
// The target holds the frame exactly as the screen would have: tone mapped and sRGB encoded by the
// materials themselves, so every see-through thing (cones, fog, rain, glows, the dark pass) blends
// as it always did. three.js only does that for the screen or an XR target, hence the flag on the
// target below. The grade (what visuals.js did with a CSS filter) happens here, once, for both.
// Off (P, #post=off): the frame goes straight to the screen as it did before.
//
// Task 181, one medium: the world is drawn like the sprites, not beside them.
//   * One world pixel is one sprite pixel: the block is 1 (it was 2 x 2 at 1600 wide), so the deck's
//     dither and the art's pixels sit on the same grid.
//   * World geometry gets the sprites' outline: one dark pixel, the same ink colour, wherever the depth
//     buffer steps (a silhouette: the line is on the nearer thing, as a sprite's is) or bends (a crease
//     between two faces). Read off the target's depth texture; sprite pixels and their neighbours are
//     left alone, their outline is their own. O toggles it (PortPost.SETTINGS.outline, #outline=off).
//   * Sprites take the same grain as the world and a light pull onto the same palette, now that the
//     lamps shade them off Luke's exact colours. They stay one sheet pixel to one screen pixel.
window.PortPost = (function () {
  'use strict';
  const SETTINGS = {
    block: 1,            // world pixel size in frame pixels (task 181: 1, the sprites' own grid; 0 = the old 2 at 1200 wide and up)
    palette: .64,        // 0..1: how far the world is pulled onto the palette
    spritePalette: .22,  // and the sprites (their own colours are 40 of the palette's 71)
    // the ink line on world geometry: strength, colour, and how big a step / bend in depth draws it
    outline: .82, outlineColor: 0x07060c,
    edge: {step: .0035, bend: .0011, stepFP: .035, bendFP: .012},   // overhead: depth buffer units (the view is 100 deep); first person: relative
    dither: .85,         // 0..1: how much of the gap to the second colour is dithered in
    grain: .035,         // +- this much, in display space
    grainRate: 12,       // grain frames per second
    contrast: 1.08, saturation: 1.2, brightness: 1.03,   // the grade (was a CSS filter on the canvas)
    spriteContrast: 1.04, spriteSaturation: 1.08,        // sprites: a lighter hand, Luke's colours stay his
    lut: 32,             // palette lookup: 32 levels a channel
    lutFirst: 8,         // and the coarse table the first frames draw with, while that one is filled
    lutSlices: 4,        // rows of green (of `lut`) filled per step: about a millisecond each step
    wait: 1.5,           // s at most the first frames wait for the pass's own shader to be built (see programReady)
  };
  function create(THREE, renderer, opts = {}) {
    const S = SETTINGS, size = new THREE.Vector2();
    renderer.getDrawingBufferSize(size);
    const gl = renderer.getContext();
    const float = !!(renderer.capabilities.isWebGL2 && gl.getExtension('EXT_color_buffer_float'));
    let target = null;
    if (float) try {
      target = new THREE.WebGLRenderTarget(size.x, size.y, {type: THREE.HalfFloatType,
        minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: true, stencilBuffer: true});
      // task 181: the depth is kept as a texture, for the ink line on world geometry
      target.depthTexture = new THREE.DepthTexture(size.x, size.y);
      target.depthTexture.format = THREE.DepthStencilFormat; target.depthTexture.type = THREE.UnsignedInt248Type;
      target.depthTexture.minFilter = target.depthTexture.magFilter = THREE.NearestFilter;
      // Materials tone map and encode into this target as they do for the screen (three.js r160 keys both
      // on this flag; a half-float texture takes the encoded values as they are).
      target.isXRRenderTarget = true; target.texture.colorSpace = THREE.SRGBColorSpace;
    } catch (e) { console.warn('post: no render target, pass off', e); target = null; }
    // The palette lookup: for each of N^3 display colours, the nearest palette colour and the next
    // nearest, and how far between them the colour sits (0 = on the first, 1 = half way).
    //
    // Launch polish, the start-up stall: the 32^3 table was 2.3 million distance tests in one go, inside create(),
    // on the main thread before the first frame. Now:
    //   * each channel's share of the distance is tabled once (n x palette), so a test is two adds. The three terms
    //     are the old expression's and are summed in its order, so the table comes out byte for byte the old one;
    //   * a coarse lutFirst^3 table is made here, whole, so tNear / tNext / uLut are valid on frame 1 (the shader
    //     reads its size from uLut: the same lookup, on a coarser grid);
    //   * the full table is filled lutSlices rows of green at a time, between frames (and one step per frame drawn,
    //     should timers be held back), and swapped in, with uLut, the moment it is whole.
    const pal = (opts.palette && opts.palette.length ? opts.palette : [0x000000, 0xffffff]).map(h => [(h >> 16) & 255, (h >> 8) & 255, h & 255]);
    function lutFiller(n) {
      const P = pal.length, near = new Uint8Array(n * n * n * 4), next = new Uint8Array(n * n * n * 4);
      const tr = new Float64Array(n * P), tg = new Float64Array(n * P), tb = new Float64Array(n * P);
      for (let v = 0; v < n; v++) {
        const V = v * 255 / (n - 1);
        for (let i = 0; i < P; i++) { const dr = V - pal[i][0], dg = V - pal[i][1], db = V - pal[i][2]; tr[v * P + i] = dr * dr * .3; tg[v * P + i] = dg * dg * .59; tb[v * P + i] = db * db * .11; }
      }
      let row = 0;   // rows of green filled so far (a row of the texture is one green level)
      function fill(rows) {
        const end = Math.min(n, row + rows);
        for (let g = row; g < end; g++) for (let b = 0; b < n; b++) for (let r = 0; r < n; r++) {
          const or = r * P, og = g * P, ob = b * P;
          let d1 = Infinity, d2 = Infinity, i1 = 0, i2 = 0;
          for (let i = 0; i < P; i++) {
            const d = tr[or + i] + tg[og + i] + tb[ob + i];
            if (d < d1) { d2 = d1; i2 = i1; d1 = d; i1 = i; } else if (d < d2) { d2 = d; i2 = i; }
          }
          const at = ((g * n * n) + b * n + r) * 4, a = Math.sqrt(d1), c = Math.sqrt(d2), p1 = pal[i1], p2 = pal[i2];
          near[at] = p1[0]; near[at + 1] = p1[1]; near[at + 2] = p1[2]; near[at + 3] = Math.round(255 * Math.min(1, 2 * a / Math.max(1e-6, a + c)));
          next[at] = p2[0]; next[at + 1] = p2[1]; next[at + 2] = p2[2]; next[at + 3] = 255;
        }
        row = end;
        return row >= n;
      }
      return {n, near, next, fill};
    }
    const now = () => (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());
    const N = Math.max(2, S.lut | 0), first = Math.min(N, Math.max(2, S.lutFirst | 0));
    const lut = (data, n) => { const t = new THREE.DataTexture(data, n * n, n); t.magFilter = t.minFilter = THREE.NearestFilter; t.needsUpdate = true; return t; };
    let lutMs = 0, lutFirstMs = now(), lutTimer = 0;
    const coarse = lutFiller(first); coarse.fill(first);
    let full = first < N ? lutFiller(N) : null;   // null: the table in the uniforms is the full one
    lutFirstMs = lutMs = now() - lutFirstMs;
    const material = new THREE.ShaderMaterial({
      uniforms: {tScene: {value: target ? target.texture : null}, tNear: {value: lut(coarse.near, first)}, tNext: {value: lut(coarse.next, first)}, uRes: {value: size.clone()},
        uBlock: {value: 2}, uPalette: {value: S.palette}, uDither: {value: S.dither}, uGrain: {value: S.grain}, uTime: {value: 0},
        uGrade: {value: new THREE.Vector3()}, uSpriteGrade: {value: new THREE.Vector3()}, uLut: {value: first},
        uMist: {value: new THREE.Vector3()},
        tDepth: {value: target ? target.depthTexture : null}, uEdge: {value: new THREE.Vector4()}, uInk: {value: new THREE.Color(S.outlineColor)}},
      vertexShader: 'void main(){ gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `
        precision highp float;
        uniform sampler2D tScene, tNear, tNext, tDepth; uniform vec2 uRes; uniform vec3 uGrade, uSpriteGrade, uInk; uniform vec4 uEdge;
        uniform float uBlock, uPalette, uDither, uGrain, uTime, uLut;
        uniform vec3 uMist; // strength, depth at deck centre, depth scale
        vec3 display(vec3 c){ return clamp(c, 0.0, 1.0); }   // the target is already tone mapped and sRGB
        vec3 grade(vec3 c, float contrast, float saturation){
          c = (c - 0.5) * contrast + 0.5;
          float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
          return clamp(mix(vec3(l), c, saturation), 0.0, 1.0);
        }
        float bayer2(vec2 p){ return 2.0 * p.x + 3.0 * p.y - 4.0 * p.x * p.y; }
        float bayer(vec2 p){ p = mod(floor(p), 4.0); return (4.0 * bayer2(mod(p, 2.0)) + bayer2(floor(p / 2.0)) + 0.5) / 16.0; }
        float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
        vec3 onPalette(vec3 w, vec2 cell, float amount){
          vec3 q = floor(w * (uLut - 1.0) + 0.5);
          vec2 at = vec2((q.b * uLut + q.r + 0.5) / (uLut * uLut), (q.g + 0.5) / uLut);
          vec4 n1 = texture2D(tNear, at); vec3 n2 = texture2D(tNext, at).rgb;
          vec3 p = bayer(cell) < n1.a * 0.5 * uDither ? n2 : n1.rgb;
          float lum = dot(w, vec3(0.2126, 0.7152, 0.0722));
          return mix(w, p, amount * smoothstep(0.0, 0.06, lum));        // black stays black: no sparkle in the dark
        }
        // The ink line: 1 where this world pixel is the near side of a step in depth, or sits on a bend in it.
        // uEdge: strength, step, bend, first person (the depth buffer is then 1 / z, so both are taken relative).
        float ink(vec2 px, float c){
          vec2 e = 1.0 / uRes, uv = px * e;
          if (c >= 0.99999) return 0.0;
          float l = texture2D(tDepth, uv - vec2(e.x, 0.0)).r, r = texture2D(tDepth, uv + vec2(e.x, 0.0)).r;
          float d = texture2D(tDepth, uv - vec2(0.0, e.y)).r, u = texture2D(tDepth, uv + vec2(0.0, e.y)).r;
          // a sprite's own outline is its own: nothing on it or against it
          float marks = min(min(texture2D(tScene, uv - vec2(e.x, 0.0)).a, texture2D(tScene, uv + vec2(e.x, 0.0)).a),
            min(texture2D(tScene, uv - vec2(0.0, e.y)).a, texture2D(tScene, uv + vec2(0.0, e.y)).a));
          if (marks < 0.75) return 0.0;
          float scale = uEdge.w > 0.5 ? max(1.0 - c, 1e-6) : 1.0;
          float far = (max(max(l, r), max(u, d)) - c) / scale, near = (c - min(min(l, r), min(u, d))) / scale;
          float bend = (abs(l + r - 2.0 * c) + abs(u + d - 2.0 * c)) / scale;
          if (far > uEdge.y) return 1.0;                       // a silhouette, drawn on the nearer thing
          if (near > uEdge.y) return 0.0;                      // (its far side stays clean)
          return step(uEdge.z, bend);                          // a crease
        }
        void main(){
          vec2 px = gl_FragCoord.xy, cell = floor(px / uBlock);
          vec4 raw = texture2D(tScene, px / uRes);
          vec4 blk = texture2D(tScene, (cell + 0.5) * uBlock / uRes);
          float sprite = clamp((1.0 - raw.a) * 2.0, 0.0, 1.0);          // sprites wrote alpha 0.5
          // the world, one colour to the block (a block whose centre is a sprite keeps this pixel's own colour)
          vec3 w = (1.0 - blk.a) * 2.0 > 0.5 ? raw.rgb : blk.rgb;
          w = grade(display(w) * uGrade.z, uGrade.x, uGrade.y);
          float lum = dot(w, vec3(0.2126, 0.7152, 0.0722));
          w = onPalette(w, cell, uPalette);
          if ((uEdge.x > 0.0 || uMist.x > 0.0) && sprite < 0.5) {
            vec2 at = (cell + 0.5) * uBlock;
            float depth = texture2D(tDepth, at / uRes).r;
            // Cool the unlit faces and scatter light behind the focal plane. Ink goes on last.
            float air = smoothstep(0.0, 1.0, (depth - uMist.y) * uMist.z);
            float shade = 1.0 - smoothstep(0.03, 0.48, lum);
            w += uMist.x * (shade * vec3(0.002, 0.025, 0.042) + air * (vec3(0.046, 0.095, 0.133) - 0.16 * w));
            if (uEdge.x > 0.0) w = mix(w, uInk, uEdge.x * ink(at, depth));
          }
          float g = (hash(cell + floor(uTime) * 17.0) - 0.5) * 2.0 * uGrain;
          w += g * (0.35 + lum);
          vec3 s = grade(display(raw.rgb) * uGrade.z, uSpriteGrade.x, uSpriteGrade.y);
          s = onPalette(s, px, uSpriteGrade.z);                          // the same palette, lightly, on the sprite's own pixel grid
          s += (hash(px + floor(uTime) * 17.0) - 0.5) * 2.0 * uGrain * (0.35 + dot(s, vec3(0.2126, 0.7152, 0.0722)));   // and the same grain
          gl_FragColor = vec4(mix(w, s, sprite), 1.0);
        }`,
      depthTest: false, depthWrite: false, toneMapped: false,
    });
    // One step of the full table: `rows` more rows of green. When the last is in, the uniforms take the full table
    // (textures and uLut together, between two draws) and the coarse one is let go. True once the full one is in.
    function lutStep(rows = S.lutSlices) {
      if (!full) return true;
      const t = now(), done = full.fill(Math.max(1, rows | 0));
      lutMs += now() - t;
      if (!done) return false;
      const u = material.uniforms, was = [u.tNear.value, u.tNext.value];
      u.tNear.value = lut(full.near, N); u.tNext.value = lut(full.next, N); u.uLut.value = N;
      for (const tex of was) tex.dispose();
      full = null;
      if (lutTimer) { clearTimeout(lutTimer); lutTimer = 0; }
      return true;
    }
    function finishLut() { while (!lutStep(N)) { /* the rest, now */ } return true; }
    (function later() { lutTimer = full ? setTimeout(() => { lutTimer = 0; if (!lutStep()) later(); }, 0) : 0; }());
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material); quad.frustumCulled = false;
    const scene = new THREE.Scene(); scene.add(quad);
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const canvas = renderer.domElement, cssFilter = canvas.style.filter;
    let active = false, time = 0, frames = 0;
    // The ink line's own switch (O, #outline=off), kept in this browser like the other graphics switches.
    let outlineOn = true;
    try { if (localStorage.getItem('wolfepstein.outline') === '0') outlineOn = false; } catch (e) { /* storage blocked */ }
    for (const part of [location.search.slice(1), location.hash.slice(1)]) { const q = new URLSearchParams(part); if (q.has('outline')) outlineOn = !['off', '0', 'false', 'no'].includes(String(q.get('outline')).toLowerCase()); }
    function setOutline(on, quiet) {
      outlineOn = !!on;
      if (!quiet) try { localStorage.setItem('wolfepstein.outline', outlineOn ? '1' : '0'); } catch (e) { /* storage blocked */ }
    }
    // Launch polish: the pass's own program. Its first draw built it there and then, which on Windows held frame 1
    // for the time ANGLE takes to make the HLSL. It is asked for ahead of that draw instead (renderer.compile only
    // starts it where the browser compiles in the background), and the quad waits for it: S.wait seconds at most, a
    // frame or three in practice, during which the canvas keeps what it had (nothing, at the start). Where the
    // browser can't say when a program is done, the quad is drawn at once, as before.
    let quadReady = false, quadProgram = null, quadAsked = 0, quadWaited = 0;
    function programReady(camera) {
      try {
        if (!quadAsked) {
          quadAsked = now(); renderer.compile(scene, camera);
          const props = renderer.properties && renderer.properties.get(material);
          quadProgram = (props && props.currentProgram) || null;
        }
        quadReady = !quadProgram || typeof quadProgram.isReady !== 'function' || quadProgram.isReady() || now() - quadAsked > S.wait * 1000;
      } catch (e) { quadReady = true; }
      if (!quadReady) quadWaited++;
      return quadReady;
    }
    const want = () => !!target && !!window.PortGfx && PortGfx.post;
    // fn draws the frame (visuals.render). realDt runs the grain.
    // camera: the one the frame is drawn with (the ink line reads its depth differently in first person).
    function render(fn, realDt = 0, camera = null) {
      active = want();
      if (canvas.style) canvas.style.filter = active ? '' : cssFilter;   // the grade is in the shader when the pass is on
      if (!active) { fn(); return; }
      if (full) lutStep();   // the full palette table, a few rows a frame until it is in
      time += realDt; frames++;
      renderer.getDrawingBufferSize(size);
      if (target.width !== size.x || target.height !== size.y) target.setSize(size.x, size.y);
      const u = material.uniforms;
      u.uRes.value.copy(size); u.uBlock.value = S.block || (size.x >= 1200 ? 2 : 1);
      u.uPalette.value = S.palette; u.uDither.value = S.dither; u.uGrain.value = S.grain; u.uTime.value = time * S.grainRate;
      u.uGrade.value.set(S.contrast, S.saturation, S.brightness);
      u.uSpriteGrade.value.set(S.spriteContrast, S.spriteSaturation, S.spritePalette);
      const fp = !!(camera && camera.isPerspectiveCamera), E = S.edge;
      u.uEdge.value.set(outlineOn && target.depthTexture ? S.outline : 0, fp ? E.stepFP : E.step, fp ? E.bendFP : E.bend, fp ? 1 : 0);
      u.uInk.value.set(S.outlineColor);
      const clear = renderer.autoClear;
      renderer.setRenderTarget(target);
      let drew;   // false: visuals.js held the world's first draw back (its GPU warm-up, under the title card): nothing to put on screen
      try { drew = fn(); } finally { renderer.setRenderTarget(null); renderer.autoClear = clear; }
      // Orthographic depth is linear. Follow the rig's zoom without moving the camera.
      const haze = camera?.isOrthographicCamera && camera.userData.haze;
      if (haze) {
        const span = camera.far - camera.near;
        const focus = camera.position.y / camera.matrixWorld.elements[9];
        u.uMist.value.set(haze, (focus - camera.near) / span, span * camera.zoom / 5);
      } else u.uMist.value.set(0, 0, 0);
      if ((quadReady || programReady(camera)) && drew !== false) renderer.render(scene, camera);
    }
    return {render, settings: S, target, paletteSize: pal.length, setOutline, material,
      lutStep, finishLut, get lutReady() { return !full; }, get lutSize() { return material.uniforms.uLut.value; }, get lutMs() { return {first: lutFirstMs, total: lutMs}; },
      get programReady() { return quadReady; }, get programWaited() { return quadWaited; },
      get outline() { return outlineOn; }, get outlineDrawn() { return active && material.uniforms.uEdge.value.x > 0; }, get active() { return want(); }, get drawn() { return active; }, get frames() { return frames; }};
  }
  return {create, SETTINGS};
}());
