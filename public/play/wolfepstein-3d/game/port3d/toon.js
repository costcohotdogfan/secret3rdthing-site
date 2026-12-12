// Task 188 (from 182's first pass): the pixel-art toon material for the generated 3D characters
// (chars3d.js), for three.js r160.
//
// A true 3D mesh that reads as one of Luke's sheets and sits in the same frame as them:
//   * LIGHT IN FOUR HARD BANDS. three.js's toon material with a stepped ramp, so the scene's own
//     lights do the work, each quantised on its own: the moon / the dusk key, the floodlight cones,
//     the pier lamps, RUDOLF's red lamp, the cast shadows. The ramp is read against N.L * .5 + .5, so
//     a light WRAPS: the red lamp on Santa's chest reaches round a guard's side instead of stopping
//     dead at the terminator. The band levels are the steps Luke's own ramps take (the usual ratio
//     between a palette colour and the next darker one of its hue), so a band down lands on his shade.
//   * LIT AS THE SPRITES ARE. A sheet is lit as the deck under it is (sprites3d.js: Lambert on one
//     normal, mostly up and a little at the camera, every light measured from one point half a tile
//     over the feet, plus a floor of the sheet's own colour that goes in the Rudolph Protocol's dark).
//     The mesh takes exactly that answer from every light (same normal, same point, same floor), so
//     under the same lamp a sprite and a mesh come out at the same level and the same tint; the band
//     its own surface falls in then multiplies it (the lit bands a little over 1, the shaded under),
//     which carves the form without changing how bright the figure is as a whole.
//   * NO SPECULAR. Diffuse only; nothing shines.
//   * THE PALETTE. The finished colour is snapped onto Luke's palette (SpritePack.palette, the 32^3
//     lookup post.js builds), undithered like the sheets (SETTINGS.dither brings a little back).
//   * TEXELS. The character's small texture is sampled nearest, about a texel to the screen pixel at
//     1600 wide, which is the sheets' own grid; SETTINGS.texels makes it coarser.
//   * THE LINE. fx/toon_outline.js: an inverted hull, the sprite outline's weight in screen pixels.
//   * ALBEDO LIFT. The generated textures are darker than the sheets; each character's is lifted in its
//     darks and middles (chars3d.js SETTINGS.albedo) and left alone in its lights.
//   * EMISSIVE. A lit patch in the mesh's own space (centre, radius): RUDOLF's disc on Santa's chest
//     glows with the lamp, with a hot core, and is not darkened by the bands.
//   * GORE. A blood tint in texel-sized spatters, per character (0..1), and nothing at all when the
//     blood switch (PortGfx.gore, key B) is off.
//   * Alpha .5 where the character is, as sprites3d.js writes, so post.js leaves those pixels one to
//     one instead of blocking and re-dithering them with the world.
// Skinned meshes work as they are. Nothing here reads or writes gameplay.
window.PortToon = (function () {
  'use strict';
  const SETTINGS = {
    bands: 4,                    // 3 or 4
    levels: null,                // each band's share of the sprite's light, dark to lit; null = from the palette's own ramps (see `steps`)
    steps: 2,                    // palette shades a band is apart
    top: 1.16,                   // the brightest band (the one below it is 1: the sprite's own level)
    lightHeight: .5,             // tiles over the feet every light is measured from (sprites3d.js lightHeight)
    edges: [.36, .53, .7],       // where N.L * .5 + .5 steps up a band (one fewer than bands); low numbers wrap the light further round
    floor: (window.PortSprites && PortSprites.SETTINGS.light.floor) ?? .42,   // own colour added unlit: the sprites' own (sprites3d.js light.floor, .36 since task 181); most of it goes with the blackout (floorDark)
    floorDark: .74,              // 0..1: how much of that floor the blackout takes (.97 before the navy dark: a guard out of the lamp was a hole in the black)
    liftUp: .85, liftToward: .5, // task 180's one sprite normal (its light.up / light.toward); since task 181 the sprites take a normal per pixel from their relief sheets, so the mesh keeps 180's
    palette: 1,                  // 0..1: how far the lit colour is pulled onto the palette
    snapFrom: [.03, .2],         // display luminance where the pull onto the palette starts, and where it is whole
    ceiling: .8,                 // linear light: the brightest a lit colour's strongest channel gets (above it the whole colour is scaled back)
    dither: 0,                   // 0..1: how much of the gap to the second-nearest colour is dithered in (the sheets have none)
    texels: 0,                   // 0 = the texture's own grid; else texels across the texture (64, 96...)
    rim: .38,                    // 0..1: a hard cool-moonlight edge on the camera's upper left, so beard, suit and guards part from dark docks (characters only: the floor and walls never carry it)
    rimColor: 0xb4ccff, rimWidth: .35,
    rimDark: .55, rimDarkColor: 0x9ec8ff,   // the same edge in the blackout: stronger and colder (it faded out there before the navy dark, and took the figures with it)
    // The blackout's own edge light (blackoutRimMaterial; chars3d.js draws it on the glow layer, over the dark veil)
    blackoutRim: {color: 0xa8d4ff, opacity: .7},
    emitHot: .45,                // 0..1: how much of the emissive patch's middle goes to its hot colour
    emitHotColor: 0xffd2c8,
    blood: 0x7a0a12, bloodDark: 0x3d040a,
    lut: 32,
    silhouette: {color: 0xd92e43, opacity: .55},
  };
  const lum = c => c[0] * .3 + c[1] * .59 + c[2] * .11;
  // The step Luke's ramps take: for every palette colour with some colour in it, the nearest darker
  // colour of about the same hue; the middle of all those ratios.
  function paletteStep(pal) {
    const hue = c => { const mx = Math.max(...c), mn = Math.min(...c), d = mx - mn; if (d < 24) return null;
      const h = mx === c[0] ? ((c[1] - c[2]) / d + 6) % 6 : mx === c[1] ? (c[2] - c[0]) / d + 2 : (c[0] - c[1]) / d + 4; return h * 60; };
    const ratios = [];
    for (const a of pal) {
      const ha = hue(a), la = lum(a); if (ha == null || la < 50) continue;
      let best = 0;
      for (const b of pal) {
        const hb = hue(b), lb = lum(b); if (hb == null || lb >= la * .95 || lb < la * .35) continue;
        const dh = Math.abs(ha - hb); if (Math.min(dh, 360 - dh) > 18) continue;
        if (lb > best) best = lb;
      }
      if (best) ratios.push(best / la);
    }
    ratios.sort((x, y) => x - y);
    return ratios.length >= 5 ? Math.max(.6, Math.min(.86, ratios[ratios.length >> 1])) : .74;
  }
  function create(THREE, opts = {}) {
    const S = SETTINGS;
    // ---- the palette lookup (as post.js: nearest, next nearest, and how far between)
    const pal = (opts.palette && opts.palette.length ? opts.palette : [0x000000, 0xffffff]).map(h => [(h >> 16) & 255, (h >> 8) & 255, h & 255]);
    const N = S.lut, near = new Uint8Array(N * N * N * 4), next = new Uint8Array(N * N * N * 4);
    for (let b = 0; b < N; b++) for (let g = 0; g < N; g++) for (let r = 0; r < N; r++) {
      const R = r * 255 / (N - 1), G = g * 255 / (N - 1), B = b * 255 / (N - 1);
      let d1 = Infinity, d2 = Infinity, i1 = 0, i2 = 0;
      for (let i = 0; i < pal.length; i++) {
        const p = pal[i], dr = R - p[0], dg = G - p[1], db = B - p[2], d = dr * dr * .3 + dg * dg * .59 + db * db * .11;
        if (d < d1) { d2 = d1; i2 = i1; d1 = d; i1 = i; } else if (d < d2) { d2 = d; i2 = i; }
      }
      const at = ((g * N * N) + b * N + r) * 4, a = Math.sqrt(d1), c = Math.sqrt(d2);
      near.set([pal[i1][0], pal[i1][1], pal[i1][2], Math.round(255 * Math.min(1, 2 * a / Math.max(1e-6, a + c)))], at);
      next.set([pal[i2][0], pal[i2][1], pal[i2][2], 255], at);
    }
    const lutTex = data => { const t = new THREE.DataTexture(data, N * N, N); t.magFilter = t.minFilter = THREE.NearestFilter; t.needsUpdate = true; return t; };
    // ---- the bands
    const step = paletteStep(pal), count = S.bands === 3 ? 3 : 4, down = Math.pow(step, S.steps);
    // the second band from the top is the sprite's own level (1); the top is a little over, the rest step down Luke's ramp
    const levels = S.levels && S.levels.length === count ? S.levels.slice() : Array.from({length: count}, (_, i) => i === count - 1 ? S.top : +Math.pow(down, count - 2 - i).toFixed(3));
    const gain = Math.max(...levels);
    const edges = S.edges.slice(S.edges.length - (count - 1));
    const bandIndex = x => { let k = 0; while (k < edges.length && x >= edges[k]) k++; return Math.min(k, count - 1); };
    const gradientMap = (() => {
      const n = 128, d = new Uint8Array(n * 4);
      for (let i = 0; i < n; i++) { const v = Math.round(255 * levels[bandIndex((i + .5) / n)] / gain); d.set([v, v, v, 255], i * 4); }
      const t = new THREE.DataTexture(d, n, 1); t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true;
      return t;
    })();
    const shared = {
      tnNear: {value: lutTex(near)}, tnNext: {value: lutTex(next)}, tnLut: {value: N},
      tnPalette: {value: S.palette}, tnDither: {value: S.dither}, tnFloor: {value: S.floor},
      tnMark: {value: 1}, tnLean: {value: new THREE.Vector3(0, 1, 0)}, tnGain: {value: gain}, tnLightY: {value: S.lightHeight}, tnRes: {value: new THREE.Vector2(1600, 900)},
      tnGoreOn: {value: 1}, tnBlood: {value: new THREE.Color(S.blood)}, tnBloodDark: {value: new THREE.Color(S.bloodDark)},
      tnRim: {value: new THREE.Vector4(0, 0, 0, 0)}, tnRimW: {value: S.rimWidth}, tnTexels: {value: S.texels},
      tnHot: {value: new THREE.Vector4(1, .82, .78, S.emitHot)}, tnSnapFrom: {value: new THREE.Vector2(.03, .2)}, tnCeil: {value: S.ceiling},
    };
    const outline = window.PortToonOutline ? PortToonOutline.create(THREE, shared) : null;
    const stencil = {stencilWrite: true, stencilRef: 1, stencilFunc: THREE.AlwaysStencilFunc, stencilZPass: THREE.ReplaceStencilOp};
    const SNAP = `
      {
        vec3 tnC = clamp(gl_FragColor.rgb, 0.0, 1.0);
        vec3 tnQ = floor(tnC * (tnLut - 1.0) + 0.5);
        vec2 tnAt = vec2((tnQ.b * tnLut + tnQ.r + 0.5) / (tnLut * tnLut), (tnQ.g + 0.5) / tnLut);
        vec4 tnA = texture2D(tnNear, tnAt); vec3 tnB = texture2D(tnNext, tnAt).rgb;
        vec2 tnP = mod(floor(gl_FragCoord.xy), 4.0), tnH = mod(tnP, 2.0), tnI = floor(tnP / 2.0);
        float tnBayer = (4.0 * (2.0 * tnH.x + 3.0 * tnH.y - 4.0 * tnH.x * tnH.y) + (2.0 * tnI.x + 3.0 * tnI.y - 4.0 * tnI.x * tnI.y) + 0.5) / 16.0;
        vec3 tnPick = tnBayer < tnA.a * 0.5 * tnDither ? tnB : tnA.rgb;
        float tnLum = dot(tnC, vec3(0.2126, 0.7152, 0.0722));
        // dim colours keep their own shade (a sheet's dark reds under the lamp are not on the palette either; snapped, they go to black)
        gl_FragColor.rgb = mix(tnC, tnPick, tnPalette * smoothstep(tnSnapFrom.x, tnSnapFrom.y, tnLum));
        gl_FragColor.a = tnMark;
      }`;
    // What every character's material carries of its own: the hit flash, the emissive patch, the blood.
    const own = () => ({
      tnFlash: {value: new THREE.Vector4(1, 1, 1, 0)},
      tnEmit: {value: new THREE.Vector4(0, 0, 0, 0)},            // centre (the mesh's own space, as packed) and radius; radius 0 = none
      tnEmitColor: {value: new THREE.Vector4(1, .16, .13, 0)},   // colour and strength
      tnGore: {value: 0},                                        // 0..1
      tnAlbedo: {value: 1},                                      // the texture's dark and middle colours lifted by this much; its lights hardly at all
    });
    function patch(m, u) {
      m.onBeforeCompile = shader => {
        const fs = shader.fragmentShader, vs = shader.vertexShader;
        const need = ['#include <map_fragment>', '#include <normal_fragment_maps>', '#include <emissivemap_fragment>', '#include <opaque_fragment>', '#include <dithering_fragment>'];
        need.push('#include <lights_toon_pars_fragment>');
        if (need.some(n => !fs.includes(n)) || !vs.includes('#include <begin_vertex>') || !vs.includes('#include <fog_vertex>')) { console.warn('toon: shader chunks changed, plain toon material'); return; }
        Object.assign(shader.uniforms, shared, u);
        shader.vertexShader = 'uniform float tnLightY;\nvarying vec3 vTnBind;\n' + vs.replace('#include <begin_vertex>', '#include <begin_vertex>\n vTnBind = position;')
          // every light sees the whole figure from one height over its feet, as it sees a sprite (sprites3d.js)
          .replace('#include <fog_vertex>', '#include <fog_vertex>\n { vec4 tnW = modelMatrix * vec4(transformed, 1.0); tnW.y = tnLightY; vViewPosition = -(viewMatrix * tnW).xyz; }');
        shader.fragmentShader = `
          uniform vec2 tnSnapFrom; uniform sampler2D tnNear, tnNext; uniform float tnLut, tnPalette, tnDither, tnFloor, tnMark, tnGain, tnGoreOn, tnGore, tnRimW, tnTexels, tnAlbedo, tnCeil;
          uniform vec3 tnLean, tnBlood, tnBloodDark; uniform vec4 tnFlash, tnEmit, tnEmitColor, tnRim, tnHot;
          varying vec3 vTnBind;
          float tnHash(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
          float tnGlow = 0.0, tnRimAmt = 0.0;
          vec3 tnOwnN = vec3(0.0, 0.0, 1.0);
        ` + fs.replace('#include <lights_toon_pars_fragment>', `
          varying vec3 vViewPosition;
          struct ToonMaterial { vec3 diffuseColor; };
          // geometryNormal is the sprites' one normal here (set below), so three.js's own Lambert term is the
          // sprite's answer to this light; the band is where the mesh's own normal sits against it.
          void RE_Direct_Toon( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in ToonMaterial material, inout ReflectedLight reflectedLight ) {
            float tnBand = texture2D( gradientMap, vec2( dot( tnOwnN, directLight.direction ) * 0.5 + 0.5, 0.0 ) ).r * tnGain;
            vec3 irradiance = saturate( dot( geometryNormal, directLight.direction ) ) * tnBand * directLight.color;
            reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
          }
          void RE_IndirectDiffuse_Toon( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in ToonMaterial material, inout ReflectedLight reflectedLight ) {
            reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
          }
          #define RE_Direct RE_Direct_Toon
          #define RE_IndirectDiffuse RE_IndirectDiffuse_Toon
        `).replace('#include <map_fragment>', `
          #ifdef USE_MAP
            if (tnTexels > 0.5) diffuseColor *= texture2D(map, (floor(vMapUv * tnTexels) + 0.5) / tnTexels);
            else diffuseColor *= texture2D(map, vMapUv);
          #endif
          // a too-dark texture brought up to its sheet: darks by tnAlbedo, lights left alone (skin and fur trim must not blow out)
          diffuseColor.rgb *= tnAlbedo / (1.0 + (tnAlbedo - 1.0) * max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)));
          if (tnGoreOn * tnGore > 0.0) {
            // blood: spatters the size of a few texels, thicker lower down where it runs
            vec3 tnCell = floor(vTnBind * 26.0), tnBig = floor(vTnBind * 9.0);
            float tnWet = tnGoreOn * tnGore * (0.55 + 0.9 * tnHash(tnBig));
            float tnH = tnHash(tnCell);
            if (tnH < tnWet) diffuseColor.rgb = mix(diffuseColor.rgb * tnBlood * 2.2, tnH < tnWet * 0.45 ? tnBloodDark : tnBlood, 0.72);
          }
          if (tnEmit.w > 0.0) tnGlow = step(distance(vTnBind, tnEmit.xyz), tnEmit.w) * tnEmitColor.a;
        `).replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          tnRimAmt = step(1.0 - tnRimW, 1.0 - abs(normal.z)) * step(0.0, -normal.x + normal.y);
          tnOwnN = normal; normal = tnLean;`)
          .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          totalEmissiveRadiance += diffuseColor.rgb * tnFloor + tnRim.rgb * tnRim.a * tnRimAmt;`)
          .replace('#include <opaque_fragment>', `
          if (tnGlow > 0.0) {   // the lamp's lens: its own light, the bands don't touch it
            float tnCore = step(distance(vTnBind, tnEmit.xyz), tnEmit.w * 0.5);
            outgoingLight = mix(outgoingLight, mix(tnEmitColor.rgb, tnHot.rgb, tnCore * tnHot.a), min(1.0, tnGlow));
          }
          // too much light keeps its colour: scaled back as a whole, not clipped channel by channel to white
          outgoingLight /= max(1.0, max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b)) / tnCeil);
          outgoingLight = mix(outgoingLight, tnFlash.rgb, tnFlash.a);
          #include <opaque_fragment>`)
          .replace('#include <dithering_fragment>', '#include <dithering_fragment>\n' + SNAP);
        m.userData.patched = true;
      };
      m.customProgramCacheKey = () => 'toon188-v4';
    }
    // The body. map: the character's small texture (nearest). `userData.u` holds its own uniforms (own()).
    function material(map) {
      if (map) { map.magFilter = map.minFilter = THREE.NearestFilter; map.generateMipmaps = false; map.colorSpace = THREE.SRGBColorSpace; map.needsUpdate = true; }
      const m = new THREE.MeshToonMaterial({map: map || null, gradientMap});
      Object.assign(m, stencil);
      m.name = 'toon';
      m.userData.u = own(); m.userData.patched = false;
      patch(m, m.userData.u);
      return m;
    }
    // One character's copy of a model's material: same program, its own flash, glow and blood.
    function instanceMaterial(base) {
      const m = base.clone();
      m.userData = {u: own(), patched: false};
      if (base.userData.u) m.userData.u.tnAlbedo.value = base.userData.u.tnAlbedo.value;
      patch(m, m.userData.u);
      return m;
    }
    function outlineMaterial() {
      if (outline) return outline.material();
      console.warn('toon: fx/toon_outline.js not loaded, no outline');
      return new THREE.MeshBasicMaterial({visible: false});
    }
    // Santa seen through scenery: rim-lit X-ray silhouette wherever something is in front of him.
    function silhouetteMaterial() {
      const VERT = window.PortToonOutline
        ? PortToonOutline.VERT({pars: 'varying vec3 vSilN;', main: 'vSilN = normalize(normalMatrix * objectNormal);'})
        : 'varying vec3 vSilN; void main(){ vSilN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
      return new THREE.ShaderMaterial({
        uniforms: {
          color: {value: new THREE.Color(S.silhouette.color)},
          rim: {value: new THREE.Color(0xffe8c2)},
          opacity: {value: S.silhouette.opacity},
        },
        vertexShader: VERT,
        fragmentShader: `
          uniform vec3 color, rim; uniform float opacity; varying vec3 vSilN;
          void main(){
            float edge = smoothstep(0.28, 0.80, 1.0 - abs(normalize(vSilN).z));
            vec3 col = mix(color, rim, edge * 0.88);
            float alpha = clamp(mix(opacity * 0.52, min(0.95, opacity * 1.48), edge), 0.0, 1.0);
            gl_FragColor = vec4(col, alpha);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
        transparent: true, depthFunc: THREE.GreaterDepth, depthWrite: false,
        stencilWrite: true, stencilRef: 0, stencilFunc: THREE.EqualStencilFunc, stencilZPass: THREE.IncrementStencilOp,
      });
    }
    // The figures in the Rudolph Protocol's dark: a cool edge of light round each, drawn after the dark veil (visuals.js
    // darkPass draws the glow layer then, with the frame's own depth), so a guard out of the lamp's pool is a rim-lit
    // shape and not a hole in the night. It is the body's own skinned surface again, tested against the depth the body
    // itself wrote, so it lies on him and on nothing in front of him: it shows no one through a wall.
    //   * The vertex shader is three.js's own chunks in the body's own order (skinning, then project_vertex), so its
    //     depth is the body's to the bit; fx/toon_outline.js's VERT multiplies the matrices together first, which is not.
    //   * The bias toward the camera is a constant hair (polygonOffsetUnits) and nothing by slope: a slope-scaled bias
    //     is largest on the faces seen edge-on, which is where the rim is, and there it reached through the deck under
    //     a paw (and would through a crate or a wall's corner a man is pressed against).
    //   * The colour blends as any see-through thing does (source alpha), but the frame's alpha is left as it was:
    //     post.js reads alpha .5 there as "a sprite's pixel, leave it one to one", and a rim that wrote its own alpha
    //     would hand those pixels back to the world's dither and ink line in a ring.
    function blackoutRimMaterial() {
      const m = new THREE.ShaderMaterial({
        uniforms: {
          color: {value: new THREE.Color(S.blackoutRim.color)},
          opacity: {value: S.blackoutRim.opacity},
        },
        vertexShader: `
          #include <common>
          #include <skinning_pars_vertex>
          varying vec3 vRimN;
          void main() {
            #include <beginnormal_vertex>
            #include <skinbase_vertex>
            #include <skinnormal_vertex>
            #include <begin_vertex>
            #include <skinning_vertex>
            #include <project_vertex>
            vRimN = normalize(normalMatrix * objectNormal);
          }`,
        fragmentShader: `
          uniform vec3 color; uniform float opacity; varying vec3 vRimN;
          void main(){
            float edge = smoothstep(0.30, 0.84, 1.0 - abs(normalize(vRimN).z));
            float alpha = clamp(opacity * edge, 0.0, 1.0);
            if (alpha < 0.004) discard;
            gl_FragColor = vec4(color, alpha);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
        transparent: true, depthTest: true, depthFunc: THREE.LessEqualDepth, depthWrite: false,
        polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: -2,
        blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
        blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor,   // the colour: as NormalBlending
        blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,          // the alpha: the frame's own (post.js's sprite mark)
      });
      m.name = 'toon-blackout-rim';
      return m;
    }
    const size = new THREE.Vector2(), fwd = new THREE.Vector3(), v = new THREE.Vector3(), rimC = new THREE.Color(), rimD = new THREE.Color();
    // Per frame. dark: the blackout's amount 0..1; marked: is the post pass on (alpha .5 marks our pixels);
    // gore: the blood switch; outlineScale: a viewer's close-up.
    function update(renderer, o = {}) {
      renderer.getDrawingBufferSize(size);
      const dark = o.dark || 0;
      if (o.camera) {
        // the sprites' one normal (sprites3d.js update): mostly up, a little toward the camera, in view space
        o.camera.getWorldDirection(fwd);
        v.set(-fwd.x, 0, -fwd.z);
        if (v.lengthSq() > 1e-6) v.normalize();
        v.multiplyScalar(S.liftToward).y += S.liftUp;
        shared.tnLean.value.copy(v.normalize().transformDirection(o.camera.matrixWorldInverse));
      }
      shared.tnLightY.value = S.lightHeight;
      shared.tnRes.value.copy(size);
      shared.tnFloor.value = S.floor * (1 - dark * S.floorDark);
      shared.tnPalette.value = S.palette; shared.tnDither.value = S.dither; shared.tnTexels.value = S.texels; shared.tnCeil.value = S.ceiling; shared.tnSnapFrom.value.set(S.snapFrom[0], S.snapFrom[1]);
      shared.tnMark.value = o.marked ? .5 : 1;
      shared.tnGoreOn.value = o.gore === false ? 0 : 1;
      shared.tnBlood.value.set(S.blood); shared.tnBloodDark.value.set(S.bloodDark);
      // the moonlit edge stays in the blackout, colder and stronger (it is most of what is left of a figure there)
      rimC.set(S.rimColor).lerp(rimD.set(S.rimDarkColor), dark); shared.tnRim.value.set(rimC.r, rimC.g, rimC.b, S.rim + (S.rimDark - S.rim) * dark); shared.tnRimW.value = S.rimWidth;
      rimC.set(S.emitHotColor); shared.tnHot.value.set(rimC.r, rimC.g, rimC.b, S.emitHot);
      if (outline) outline.update(size.x, o.outlineScale || 1);
    }
    return {material, instanceMaterial, outlineMaterial, silhouetteMaterial, blackoutRimMaterial, update, shared, outline, gradientMap, settings: S, paletteSize: pal.length,
      levels, edges, step,
      // for the self-test: the palette colour a display colour (0..255 each) snaps to, and a band's level
      snap(r, g, b) { const q = x => Math.round(x / 255 * (N - 1)), at = ((q(g) * N * N) + q(b) * N + q(r)) * 4; return [near[at], near[at + 1], near[at + 2]]; },
      bandOf(x) { return levels[bandIndex(x)]; }};
  }
  return {create, SETTINGS};
}());
