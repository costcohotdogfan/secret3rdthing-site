// Task 180: the wet deck. The pier's planks (and the puddle tiles) get standing water: darker
// patches that pick up the night sky, a slow shimmer, and pin-prick glints where the rain lands.
// A patch on the existing materials' shaders, driven by one uniform, so with the post pass off
// (P, #post=off) the amount is 0 and the deck is exactly what it was. In the Rudolph Protocol's
// dark the sky reflection goes with the lights. The yacht's own teak is task 176's (yacht.js).
window.PortLook = (function () {
  'use strict';
  const SETTINGS = {keys: ['dock', 'puddle'], sky: 0x12202f, darken: .45, shimmer: .35, glint: 1.6, glintRate: 9, scale: .55};
  function create(THREE, opts) {
    const {world, visuals} = opts, S = SETTINGS;
    const uniforms = {uWet: {value: new THREE.Vector2(0, 0)}, uWetSky: {value: new THREE.Color(S.sky)}};
    const sky = new THREE.Color(S.sky);
    let patched = 0, time = 0;
    for (const key of S.keys) {
      const mat = world.materials[key];
      if (!mat || mat.userData.wet) continue;
      mat.userData.wet = true;
      const prev = mat.onBeforeCompile, prevKey = mat.customProgramCacheKey;
      mat.onBeforeCompile = (shader, renderer) => {
        if (prev) prev.call(mat, shader, renderer);
        const vs = shader.vertexShader, fs = shader.fragmentShader;
        if (!vs.includes('#include <project_vertex>') || !fs.includes('#include <map_fragment>') || !fs.includes('#include <emissivemap_fragment>')) return;
        Object.assign(shader.uniforms, uniforms);
        shader.vertexShader = 'varying vec3 vWetPos;\n' + vs.replace('#include <project_vertex>', `#include <project_vertex>
          { vec4 wetP = vec4(transformed, 1.0);
            #ifdef USE_INSTANCING
            wetP = instanceMatrix * wetP;
            #endif
            vWetPos = (modelMatrix * wetP).xyz; }`);
        shader.fragmentShader = `
          uniform vec2 uWet; uniform vec3 uWetSky; varying vec3 vWetPos;
          float wetK = 0.0;
          float wetHash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
          float wetNoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
            return mix(mix(wetHash(i), wetHash(i + vec2(1.0, 0.0)), f.x), mix(wetHash(i + vec2(0.0, 1.0)), wetHash(i + vec2(1.0, 1.0)), f.x), f.y); }
        ` + fs.replace('#include <map_fragment>', `#include <map_fragment>
          { vec2 wp = vWetPos.xz;
            float n = wetNoise(wp * ${S.scale.toFixed(2)}) * 0.65 + wetNoise(wp * 1.7 + 7.0) * 0.35;
            wetK = smoothstep(0.52, 0.7, n) * uWet.x;
            diffuseColor.rgb *= 1.0 - ${S.darken.toFixed(2)} * wetK; }`)
          .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          { vec2 wp = vWetPos.xz;
            float glint = step(0.993, wetHash(floor(wp * 10.0) + floor(uWet.y * ${S.glintRate.toFixed(1)}) * 3.7));
            totalEmissiveRadiance += uWetSky * wetK * (${(1 - S.shimmer).toFixed(2)} + ${S.shimmer.toFixed(2)} * sin(wp.x * 3.0 + wp.y * 2.0 + uWet.y * 1.3))
              + uWetSky * ${S.glint.toFixed(1)} * glint * (0.3 + wetK) * uWet.x; }`);
      };
      mat.customProgramCacheKey = () => (prevKey ? prevKey.call(mat) : '') + '|wet-deck-v1';
      mat.needsUpdate = true;
      patched++;
    }
    function update(realDt) {
      time += realDt;
      const on = window.PortGfx ? PortGfx.post : true, dark = visuals.blackout ? visuals.blackout.amount : 0;
      uniforms.uWet.value.set(on ? 1 : 0, time);
      uniforms.uWetSky.value.copy(sky).multiplyScalar(1 - dark);
    }
    return {update, settings: S, uniforms, get patched() { return patched; }};
  }
  return {create, SETTINGS};
}());
