// Task 188: the hard dark line round a 3D character (toon.js uses it; chars3d.js draws it).
//
// An inverted hull: the mesh drawn again inside out and pushed out along its normals. The push is in
// SCREEN pixels, not world units, so the line is the sprites' weight (sprites3d.js draws one dark pixel
// round every sheet, and Luke's own inked edge sits inside that) at any camera, any scale and any
// distance (post.js leaves it one to one, so it stays hard), and it is
// pushed a hair back in depth so a bumpy generated mesh doesn't crawl with stray line inside the figure.
// Skinned meshes work: it goes through three.js's skinning chunks. 182's meshes keep smooth welded
// normals across UV seams (assets/chars3d/README.md), so the hull has no cracks.
//
// It writes the same stencil mark and post-pass alpha as the body, so the line stays one-to-one on
// screen and Santa's see-through silhouette never draws over it.
window.PortToonOutline = (function () {
  'use strict';
  const SETTINGS = {
    width: 2,                    // screen pixels at 1600 wide. Task 233: was 1.25; beside Luke's sheets the figures had no edge (the hull loses a lot at shallow angles)
    min: 1,                      // never thinner than this many pixels
    color: 0x07060c,             // sprites3d.js SETTINGS.light.outlineColor
    push: .0006,                 // clip-space depth the hull sits behind the body's own surface
  };
  // The vertex shader both the outline and the see-through silhouette use: skinned position in clip space.
  const VERT = extra => `
    #include <common>
    #include <skinning_pars_vertex>
    ${extra.pars || ''}
    void main() {
      #include <beginnormal_vertex>
      #include <skinbase_vertex>
      #include <skinnormal_vertex>
      #include <begin_vertex>
      #include <skinning_vertex>
      vec4 tnClip = projectionMatrix * modelViewMatrix * vec4(transformed, 1.0);
      ${extra.main || ''}
      gl_Position = tnClip;
    }`;
  // shared: {tnRes (Vector2 uniform), tnMark (float uniform)} from toon.js, so one update drives both.
  function create(THREE, shared) {
    const S = SETTINGS;
    const uniforms = {tnRes: shared.tnRes, tnMark: shared.tnMark, tnWidth: {value: S.width}, tnPush: {value: S.push}, tnOutline: {value: new THREE.Color(S.color)}};
    function material() {
      const m = new THREE.ShaderMaterial({
        uniforms,
        vertexShader: VERT({pars: 'uniform vec2 tnRes; uniform float tnWidth, tnPush;', main: `
          vec3 tnN = normalize(normalMatrix * objectNormal);
          vec2 tnD = (projectionMatrix * vec4(tnN, 0.0)).xy * tnRes;
          float tnL = length(tnD);
          if (tnL > 1e-5) tnClip.xy += tnD / tnL * tnWidth * 2.0 / tnRes * tnClip.w;
          tnClip.z += tnPush * tnClip.w;`}),
        fragmentShader: 'uniform vec3 tnOutline; uniform float tnMark; void main(){ gl_FragColor = vec4(tnOutline, tnMark); }',
        side: THREE.BackSide,
      });
      Object.assign(m, {stencilWrite: true, stencilRef: 1, stencilFunc: THREE.AlwaysStencilFunc, stencilZPass: THREE.ReplaceStencilOp});
      m.name = 'toon-outline';
      return m;
    }
    // width in px for a drawing buffer `w` wide; `scale` lets a viewer thicken it for a close-up
    function update(w, scale = 1) {
      uniforms.tnWidth.value = Math.max(S.min, Math.round(S.width * w / 1600 * scale * 4) / 4);
      uniforms.tnPush.value = S.push;
      uniforms.tnOutline.value.set(S.color);
    }
    return {material, update, uniforms, settings: S};
  }
  return {create, VERT, SETTINGS};
}());
