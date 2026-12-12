// Golden ornaments (task 152): hidden off the main route, one each raises the candy
// cane shotgun a level, 1 to 5 (fps.js reads level). Found stays found through
// deaths, checkpoints and closing the browser (saves.js, we_ornaments).
// Spots are per floor and safe to move: any open tile. Luke, move them freely.
//   #gunlevel=N    play at that level without saving (testing)
//   #ornaments=reset  forget every ornament found on this browser
window.PortOrnaments = (function () {
  'use strict';
  const PLACES = {
    floor1_yacht: [
      {id: 'go_depot', x: 72, y: 31},    // in the depot's barrel maze
      {id: 'go_mast', x: 117, y: 18},    // the mast yard's south-east corner, on merc_4's beat
      {id: 'go_salon', x: 124, y: 37},   // the lower-deck salon, behind merc_6's loop
      {id: 'go_engine', x: 149, y: 51},  // the engine room's far corner
    ],
  };
  const MAX = 5, REACH = .7;

  function create(THREE, scene, opts) {
    const {def, player, say, sfx, param} = opts;
    if (param && param('ornaments') === 'reset') Saves.clearOrnaments();
    const forced = param && Number(param('gunlevel'));
    let found = new Set(Saves.ornaments());
    const gold = new THREE.MeshStandardMaterial({color: 0xf0c050, emissive: 0xb07818, metalness: .6, roughness: .3});
    const brass = new THREE.MeshStandardMaterial({color: 0xb08a3a, metalness: .7, roughness: .4});
    const ball = new THREE.SphereGeometry(.2, 16, 12), cap = new THREE.CylinderGeometry(.06, .06, .07, 10), hook = new THREE.TorusGeometry(.04, .012, 6, 12);
    const total = Object.values(PLACES).flat().length;
    // a soft gold halo round it, so it reads from the overhead camera
    const halo = (() => { const cv = document.createElement('canvas'); cv.width = cv.height = 64; const c = cv.getContext('2d');
      const gr = c.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,220,120,.9)'); gr.addColorStop(.4, 'rgba(255,190,60,.35)'); gr.addColorStop(1, 'rgba(255,170,40,0)');
      c.fillStyle = gr; c.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t; })();
    const list = (PLACES[def.id] || []).map(p => {
      const g = new THREE.Group(); g.position.set(p.x + .5, .7, p.y + .5); g.scale.setScalar(1.5); scene.add(g);
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({map: halo, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true}));
      glow.scale.setScalar(1.1); g.add(glow);
      const b = new THREE.Mesh(ball, gold); b.castShadow = true; g.add(b);
      const c = new THREE.Mesh(cap, brass); c.position.y = .22; g.add(c);
      const h = new THREE.Mesh(hook, brass); h.position.y = .29; g.add(h);
      // three ridges round it, so it reads as a Christmas bauble and not a coin
      for (const y of [-.07, 0, .07]) { const r = new THREE.Mesh(new THREE.TorusGeometry(Math.sqrt(.04 - y * y) + .004, .008, 5, 20), brass); r.rotation.x = Math.PI / 2; r.position.y = y; g.add(r); }
      return {...p, g, glow, t: Math.random() * 6};
    });
    // a festive gold sparkle burst, only if the FX files are loaded
    function celebrate(o) {
      if (!window.FX || !FX.has) return;
      const at = {x: o.x + .5, y: .9, z: o.y + .5};
      if (FX.has('coalsparkle')) { FX.spawn('coalsparkle', at); FX.spawn('coalsparkle', {...at, y: 1.5}); }
      if (FX.has('burst')) FX.spawn('burst', {...at, y: 1.1}, {size: 1.2, colors: ['gold', 'white', 'gold']});
    }
    function show() { for (const o of list) o.g.visible = !found.has(o.id); }
    show();
    const level = () => forced >= 1 ? Math.min(MAX, Math.floor(forced)) : Math.min(MAX, 1 + found.size);
    let glint = 0;
    function update(dt) {
      glint -= dt;
      for (const o of list) {
        if (found.has(o.id)) continue;
        o.t += dt; o.g.position.y = .7 + Math.sin(o.t * 2) * .08; o.g.rotation.y += dt * 1.4;
        o.glow.scale.setScalar(1 + Math.sin(o.t * 4) * .15);
        if (glint <= 0 && window.FX && Math.hypot(player.x - o.x - .5, player.y - o.y - .5) < 12) FX.spawn('coalsparkle', {x: o.x + .5, y: .9, z: o.y + .5}, {glint: true});
        if (Math.hypot(player.x - o.x - .5, player.y - o.y - .5) > REACH) continue;
        const before = level();
        found.add(o.id); Saves.addOrnament(o.id); o.g.visible = false;
        if (window.FX) FX.spawn('burst', {x: o.x + .5, y: .8, z: o.y + .5}, {size: .9});
        celebrate(o);
        sfx.checkpoint && sfx.checkpoint();
        say && say(`GOLDEN ORNAMENT ${found.size}/${total} · ` + (level() > before ? `SHOTGUN LV ${level()}` : 'SHOTGUN MAXED'), '#ffd860', 3);   // (short: with the boost spelled out, +DMG / +FIRE RATE / +PELLET, it ran off both ends of a small window; the status bar's GUN LV and its pips show the level)
      }
      if (glint <= 0) glint = 1.5;
    }
    function reset() { found = new Set(Saves.ornaments()); show(); }
    return {update, reset, list, get level() { return level(); }, get found() { return found.size; }, total, MAX};
  }
  return {create, PLACES};
}());
