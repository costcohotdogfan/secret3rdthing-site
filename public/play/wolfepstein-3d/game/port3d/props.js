// Task 235: furniture and wall fittings from Luke's sheets (assets/tiles/tiles.js, cut by tools/gen_tiles.py),
// placed by levels.js `props`. Look only: nothing here collides or blocks sight.
//
// A prop is one of:
//   {sprite, x, y}                 standing: a quad that turns to the camera like the characters' sprites, its foot
//                                  at tile (x, y) (fractions welcome). Put it on a tile that is already solid
//                                  (a crate from levels.js: `hide` takes that crate's box out of the picture) or in
//                                  a corner nobody needs to walk through
//   {sprite, x, y, wall: 'n'|'w'|'s'|'e'}   flat against that wall of the tile, like a picture or a cabinet backed
//                                  onto it: 'n' is the wall north of the tile. up: its foot's height (0 = on the floor)
//   s: size (1 = SCALE tiles to the sheet pixel); hide: [[x, y], ...] crate tiles it covers
window.PortProps = (function () {
  'use strict';
  const SCALE = .0105;   // tiles per pixel of a packed prop (the sheets are cut at half size: about 190 sheet px to the tile)
  function create(THREE, scene, opts) {
    const {def, world} = opts, P = window.PortTiles, list = def.props || [];
    const group = new THREE.Group(); group.name = 'props'; scene.add(group);
    if (!P || !list.length) return {update() {}, group, count: 0};
    const mats = new Map();
    function material(name) {
      if (mats.has(name)) return mats.get(name);
      const d = P.props[name]; let m = null;
      if (d) {
        const img = new Image(), t = new THREE.Texture(img);
        t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false;
        img.onload = () => { t.needsUpdate = true; }; img.src = d.uri;
        // part self-lit, like the box sprite: a flat quad catches little of the lamps
        m = new THREE.MeshLambertMaterial({map: t, alphaTest: .5, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: .32});
      }
      mats.set(name, m); return m;
    }
    const TURN = {n: 0, w: Math.PI / 2, s: Math.PI, e: -Math.PI / 2};
    const standing = [], gone = new THREE.Object3D(); gone.scale.set(0, 0, 0); gone.updateMatrix();
    for (const p of list) {
      const m = material(p.sprite), d = P.props[p.sprite];
      if (!m) continue;
      const k = SCALE * (p.s || 1), w = d.w * k, h = d.h * k;
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
      if (p.wall) {   // backed onto a wall of its tile
        const tx = Math.floor(p.x), ty = Math.floor(p.y), fx = p.x - tx || .5, fy = p.y - ty || .5, up = (p.up || 0) + h / 2, off = .02;
        if (p.wall === 'n') mesh.position.set(tx + fx, up, ty + off);
        else if (p.wall === 's') mesh.position.set(tx + fx, up, ty + 1 - off);
        else if (p.wall === 'w') mesh.position.set(tx + off, up, ty + fy);
        else mesh.position.set(tx + 1 - off, up, ty + fy);
        mesh.rotation.y = TURN[p.wall];
      } else { mesh.userData.foot = [p.x, p.y, h]; standing.push(mesh); }
      mesh.renderOrder = 1; group.add(mesh);
      for (const [hx, hy] of p.hide || []) for (const b of world.renderBlocks) {   // the crate under it: out of the picture, still solid
        if (b.index != null && Math.floor(b.x) === hx && Math.floor(b.z) === hy) { b.mesh.setMatrixAt(b.index, gone.matrix); b.mesh.instanceMatrix.needsUpdate = true; }
      }
    }
    const up = new THREE.Vector3();
    function update(camera) {
      if (!camera) return;
      up.setFromMatrixColumn(camera.matrixWorld, 1);
      for (const mesh of standing) {   // upright on the screen, foot on its tile (as the characters' sprites stand)
        const [x, y, h] = mesh.userData.foot;
        mesh.quaternion.copy(camera.quaternion);
        mesh.position.set(x, 0, y).addScaledVector(up, h / 2);
      }
    }
    return {update, group, count: group.children.length};
  }
  return {create, SCALE};
}());
