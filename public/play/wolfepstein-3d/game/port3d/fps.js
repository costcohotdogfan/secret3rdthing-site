// The first-person finale as a shooter (task 126): Santa's arms and arsenal on
// screen, projectiles you can watch fly, hit feedback, mouse aim, and a
// Wolfenstein-style status bar with Santa's face. Damage and rules are
// combat.js's (hit / caneHit); this file is the feel.
//   1 CANDY CANE (Q)        melee: the boss takes 36, anyone else is out for good
//   2 CANDY CANE SHOTGUN (W) from the elves' crate: peppermint shot, 7 pellets, best up close
//   3 PRESENT GRENADE (E)   bounces, then 65 to everyone in the blast
// Shells (task 152): deck mercs drop gift boxes, BUCKSHOT or TINSEL SPREAD. The same
// kind again powers it up (to level 3); the other kind swaps to it at level 1. Lost on death.
// Click fires the one in hand; 1-3 or the wheel switches.
// Task 168 (Jamie: too hard, nothing explained, arrows wrong for a right-hander): WASD moves and
// strafes (arrows still work), left click shoots, Q swings the cane, E lobs a present, X (or F) eats
// a cookie. The first click grabs the mouse. The shotgun's in hand from the start (it never runs
// out), and milk-and-cookies trays on the deck heal (TRAYS).
// Task 177: in the Yachtmaster's fight (boss.js) Q swings the shotgun like a bat and E / G throws a
// grenade. That fight is played from the overhead camera by default: then the arms, crosshair and status bar are
// off, and shots leave from Santa on the deck toward the mouse cursor.
// Task 192 (Jamie): first person is only the deck gauntlet, against the mercenaries on the kill list; the overhead
// camera takes over when the last one falls (boss.js `overhead`). The mouse in the Yachtmaster's fight:
//   PART 1 (the harpoon gun, then grenade tennis)  left click: the shotgun (the opener needs it) · Q or right click in reach of a lob: bat · Ctrl or right click otherwise: roll
//                                                  E, G or middle click: throw a grenade at the cursor
//   PART 2 (the chopper: nothing to shoot)         hold and release left click or E: aim and throw a grenade · Q: bat · right click: roll
// The fight starts at once. A gold chevron and a short label guide Santa to the next objective.
// One map for first person and the Yachtmaster's fight, pad / keyboard, and every prompt here says it this way:
//   B / Q cane or bat · RT / LMB shoot · RB / E throw (a present, a grenade) · LB / RMB roll · D-LEFT / X cookie
// The pump-action (first person only): every shot is racked by hand before the next (the kick, the forend yanked back
// and a spent shell out of the port, the forend slammed home: holdGun, timed to the shell's own fire rate), and the tube
// holds ten: after the tenth he reloads by himself (RELOAD_DUR: three shells thumbed in and a spin-cock).
// The shells behind the ten never run out. The cane, a present, the bat or a grenade break a
// reload off. From above (the Yachtmaster) there is no tube and no reload. Nothing here is on a key: no R.
window.PortFPS = (function () {
  'use strict';
  const WEAPONS = {
    cane: {slot: 1, name: 'CANDY CANE', short: 'CANE', melee: true, every: .45, word: 'THWACK'},
    shotgun: {slot: 2, name: 'CANDY CANE SHOTGUN', short: 'SHOTGUN', pellets: 7, dmg: 11, spread: .105, speed: 34, range: 14, falloff: 6, drop: 0, every: .7, word: 'HO', sound: 'shotgun'},
    pistol: {name: 'SILENCED PISTOL', short: '.22', ammo: 'pistol', pellets: 1, dmg: 55, spread: 0, speed: 65, range: 16, falloff: 14, every: .24, word: 'HIT!', sound: 'pistol'},
    present: {slot: 3, name: 'PRESENT GRENADE', short: 'PRESENTS', ammo: 'present', dmg: 65, radius: 2.6, speed: 9, up: 3.5, drop: 9.8, fuse: 1.3, every: .8, word: 'MERRY!', sound: 'throwIt'},
  };
  const ORDER = ['cane', 'shotgun', 'present', 'pistol'];
  // Each level is laid over WEAPONS.shotgun. Tinsel is wider, reaches further and fades less; buckshot hits harder.
  const TINSEL = {dmg: 8, spread: .3, range: 18, falloff: 12, speed: 30, word: 'SWISH', tinsel: true};
  const SHELLS = {
    // task 170: on screen as POWER / WIDE with stars (Jamie: "what is click buck I?"); the ids stay buck / tinsel
    buck: {name: 'POWER SHOT', short: 'POWER', color: 0xc8202e, ribbon: 0xd8b04a, text: '#ffd0d8',
      // task 231: a power shot has to look like one in first person: `power` scales the pellets, the streak, the flash, the kick and the word
      levels: [{}, {pellets: 9, dmg: 12, power: 1, word: 'HO HO!'}, {pellets: 9, dmg: 14, every: .55, power: 2, word: 'HO HO HO!'}]},
    tinsel: {name: 'WIDE SHOT', short: 'WIDE', color: 0x1f7a3a, ribbon: 0xd8dde6, text: '#c8ffd8',
      levels: [{...TINSEL, pellets: 9}, {...TINSEL, pellets: 11, dmg: 9, spread: .36}, {...TINSEL, pellets: 13, dmg: 10, spread: .42, every: .6}]},
  };
  const MAX_LEVEL = 3;
  // Task 168: milk-and-cookies trays on the sun deck, two to each fight's band; walk over one to heal.
  // All back on the deck after a death or a checkpoint. Tiles are nudged to free deck if a stack's there.
  const TRAYS = {heal: 40, reach: 1.25, clear: 1.6, at: [[146, 31], [128, 27], [143, 21], [126, 19], [144, 12], [127, 9]]};
  // The gun's own level, 1 to 5, from golden ornaments (ornaments.js), on top of any shell:
  // each level past 1 hits 15% harder and fires 4% faster; levels 3 and 5 add a pellet each.
  const GUN = {dmg: .15, every: .04, pelletEvery: 2};
  // Hit feedback on the enemy mesh: white flash, a shove back, and a tumble on the kill.
  const FEEDBACK = {flashMs: 80, knockback: .3, tumble: .35};
  const BOSS_IMPACT_TIME = .36;
  // Task 177, the Yachtmaster's fight (boss.js): right click / Q swings the shotgun like a bat, E / G throws a grenade.
  // time: the swing on screen; every: how soon he can swing again (shorter than boss.js's pair gap, longer than a mash).
  const BAT = {time: .32, every: .3, lob: .35};
  // The shotgun's tube, first person only: ten shots, then three shell feeds and a spin-cock.
  const MAG_SIZE = 10, RELOAD_DUR = 1.4;
  // The guide (drawGuide), in CSS px: the chevron's box, the label's type, the gap under the page's health bar.
  const GUIDE = {h: 20, type: 11, under: 7, words: 3};
  const S = {
    sens: .0026,                  // mouse look (radians per pixel)
    maxPitch: .75,                // how far he can look up or down
    bob: .04, bobRate: 9, sway: .9,
    kick: {cane: .05, shotgun: .14, present: .04, pistol: .06},
    restock: {present: 5},   // the elves' airdrop as the finale starts (task 168: was 3)
    hurtFlash: .45, hitmarker: .15,
    // The shotgun in his hands. `at`: where its pivot (the grip) is held, in the arms' own space (x right, y up, -z
    // ahead); `rot`: pitch (muzzle up), yaw (muzzle left), roll (+: sights tip toward the middle of the screen; -: its
    // belly turns in). rest is the hold; the others are added on top, each by how far into its move the gun is.
    gun: {
      rest: {at: [.301, -.169, -.681], rot: [.1, .14, 0]},
      kick: {at: [0, .01, .07], rot: [.045, 0, 0]},               // the blast: straight back, muzzle up (on top of the arms' own kick)
      rack: {at: [-.05, .05, .03], rot: [.2, .3, .26]},           // canted in while the left hand works the pump
      load: {at: [.052, .022, -.045], rot: [.14, .13, -.90]},     // muzzle up, loading gate turned inward
      travel: .19,                                                // how far the forend and the bolt slide
      light: {at: [-.08, .28, 0], power: .9},                     // the hand light while the shotgun's out: up and to the left, on the faces he sees
    },
  };

  function create(THREE, scene, opts) {
    const {cameraRig, player, combat, sfx, canvas, say} = opts;
    const cam = cameraRig.firstPerson; scene.add(cam);
    const vm = new THREE.Group(); vm.visible = false; cam.add(vm);
    const vmScale = new THREE.Group(); vmScale.scale.setScalar(.7); vmScale.position.set(0, -.02, -.02); vm.add(vmScale);   // overall size on screen
    const HAND_LIGHT = [.25, .15, .1];
    // Camera cuts hide cam and its children. Keep the light count fixed across the cut.
    const handLight = new THREE.PointLight(0xffe2c0, 0, 3, 2); scene.add(handLight);
    const flash = new THREE.PointLight(0xffb060, 0, 10, 2); scene.add(flash);   // muzzle / explosion flash (one light, always there)
    // Light on the deck under what flies (overlays.js's floor light: pooled additive washes, no new THREE lights), and
    // the one flash light above lent to a present in flight whenever no shot or blast is using it (flashT 0), so the
    // deck and the walls round it really light up as it bounces. gold / red: the present's glow, red as its fuse runs
    // out; radius / intensity: [on the deck, `high` tiles up]; bounce: s a bounce brightens it; light: the flash's
    // strength when lent, [cruising, on a bounce], and how far over the present it hangs.
    const OV = () => (window.PortOverlays && PortOverlays.flashFloor ? PortOverlays : null);
    const GLOW = {gold: 0xffc24a, red: 0xff3a30, redAt: .45, radius: [.95, 2.3], intensity: [1, .32], high: 4, bounce: .16,
      light: [2.4, 5.5], over: .45, shot: {color: 0xffc27a, radius: 2.3, life: .12, intensity: .6}, blast: {color: 0xff7531, life: .35, scale: 1.25, intensity: .85}};

    const M = c => new THREE.MeshStandardMaterial({color: c, roughness: .7});
    const red = M(0xb3202d), cream = M(0xf3ead2), glove = M(0x2b2d36), gold = M(0xd8b04a),
      brass = new THREE.MeshStandardMaterial({color: 0xe0b44c, roughness: .3, metalness: .5}),
      // (the steels are barely metal: with no environment to reflect, a metal out here on the deck at dusk draws black)
      gunmetal = new THREE.MeshStandardMaterial({color: 0x4b566c, roughness: .45, metalness: .3}),
      blued = new THREE.MeshStandardMaterial({color: 0x5f7090, roughness: .32, metalness: .4}),
      chrome = new THREE.MeshStandardMaterial({color: 0xd4dbe6, roughness: .2, metalness: .45}),
      dark = new THREE.MeshStandardMaterial({color: 0x0b0c10, roughness: .85}),
      bead = new THREE.MeshStandardMaterial({color: 0xe0203a, roughness: .3, emissive: 0x7a0c18});
    const stripes = (() => { const cv = document.createElement('canvas'); cv.width = 64; cv.height = 8; const c = cv.getContext('2d');
      for (let i = 0; i < 8; i++) { c.fillStyle = i % 2 ? '#f4efe4' : '#c8202e'; c.fillRect(i * 8, 0, 8, 8); }
      const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1, 6); return t; })();
    const caneMat = new THREE.MeshStandardMaterial({map: stripes, roughness: .35});
    // The shotgun's peppermint: a barber-pole stripe, 128 x 128, two turns to the tile so it wraps a barrel without a seam.
    // Red on warm cream, a dark pinstripe down each edge of the red. candyMat(u, v): how often it repeats round and along.
    const candy = (() => { const cv = document.createElement('canvas'); cv.width = cv.height = 128; const c = cv.getContext('2d');
      c.fillStyle = '#f7f1e3'; c.fillRect(0, 0, 128, 128);
      const band = (from, to, col) => { c.fillStyle = col;   // every pixel with x + y in [from, to] (mod 64)
        for (let k = -2; k <= 4; k++) { const a = k * 64 + from, b = k * 64 + to; c.beginPath(); c.moveTo(a, 0); c.lineTo(b, 0); c.lineTo(b - 128, 128); c.lineTo(a - 128, 128); c.closePath(); c.fill(); } };
      band(0, 28, '#c81d2c'); band(-1.5, 1.5, '#7a101a'); band(26.5, 29.5, '#7a101a');
      const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t; })();
    const candyMat = (u, v) => { const t = candy.clone(); t.repeat.set(u, v); t.needsUpdate = true; return new THREE.MeshStandardMaterial({map: t, roughness: .22, metalness: .12}); };
    const mesh = (geo, mat, x, y, z, parent) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); (parent || vm).add(m); return m; };

    // Keep the glove and weapon sockets on the original hand transforms. The
    // sleeves bend independently between wrist, elbow and shoulder.
    const UP = new THREE.Vector3(0, 1, 0);
    const sleeveRed = M(0x9f1228), seam = M(0x321219), pad = M(0x252833), plate = M(0x545b6a),
      fur = M(0xfff9ee), furShadow = M(0xd7c9b7), leatherEdge = M(0x12141b), fingertips = M(0xb97754);
    const outline = new THREE.MeshBasicMaterial({color: 0x170a12, side: THREE.BackSide});
    const sculpt = (rings, sides = 16) => new THREE.LatheGeometry(rings.map(([r, y]) => new THREE.Vector2(r, y)), sides);
    const sleeveGeo = sculpt([[.117, 0], [.133, .10], [.165, .26], [.185, .49], [.189, .67], [.179, .83], [.158, 1]]);
    const upperGeo = sculpt([[.158, 0], [.193, .24], [.222, .52], [.216, .78], [.187, .95], [.108, 1]]);
    const gloveOval = new THREE.SphereGeometry(1, 12, 8);
    const oval = (material, x, y, z, sx, sy, sz, parent) => {
      const shape = mesh(gloveOval, material, x, y, z, parent);
      shape.scale.set(sx, sy, sz);
      return shape;
    };
    const cuffCore = sculpt([[0, -.065], [.106, -.048], [.127, -.029], [.129, .024], [.119, .053], [0, .065]]);
    function arm(side) {
      const root = new THREE.Group(); root.position.set(side * .3, -.4, -.46); vmScale.add(root);
      const hand = new THREE.Group(); hand.position.set(0, .1, -.17); root.add(hand);
      const palm = new THREE.Group(); hand.add(palm);
      oval(leatherEdge, 0, -.022, .024, .092, .073, .095, palm);
      oval(glove, 0, -.007, .023, .087, .064, .088, palm);
      oval(plate, side * .035, .036, .044, .055, .027, .055, palm);
      for (let i = 0; i < 4; i++) {
        const x = (i - 1.5) * .039, z = -.060 + .007 * Math.abs(i - 1.5);
        oval(glove, x, .007, z, .025, .036, .043, palm);
        oval(plate, x, .035, z + .007, .019, .013, .023, palm);
        oval(fingertips, x, -.010, z - .022, .020, .026, .024, palm);
      }
      oval(glove, -side * .073, .013, -.005, .031, .042, .046, palm).rotation.z = side * .43;
      oval(fingertips, -side * .081, .038, -.033, .023, .025, .026, palm);

      const fore = new THREE.Group(); fore.position.copy(hand.position); root.add(fore);
      const cuff = new THREE.Group(); cuff.position.y = .09; fore.add(cuff);
      mesh(cuffCore, furShadow, 0, 0, 0, cuff);
      const puff = new THREE.Object3D();
      for (const [row, mat] of [[0, furShadow], [1, fur]]) {
        const pile = new THREE.InstancedMesh(gloveOval, mat, 12);
        for (let i = 0; i < pile.count; i++) {
          const a = (i + row * .5) * Math.PI / 6;
          puff.position.set(Math.cos(a) * .105, (row - .5) * .052 + Math.sin(i * 3) * .008, Math.sin(a) * .105);
          puff.rotation.y = -a; puff.scale.set(.045, .040, .039 + .004 * (i % 3)); puff.updateMatrix();
          pile.setMatrixAt(i, puff.matrix);
        }
        pile.instanceMatrix.needsUpdate = true;
        cuff.add(pile);
      }

      const sleeve = new THREE.Group(); sleeve.position.y = .126; fore.add(sleeve);
      mesh(sleeveGeo, outline, 0, 0, 0, sleeve).scale.set(1.07, 1, 1.07);
      mesh(sleeveGeo, sleeveRed, 0, 0, 0, sleeve);
      mesh(new THREE.CylinderGeometry(.175, .169, .087, 16, 1, true), seam, 0, .285, 0, sleeve);
      mesh(new THREE.CylinderGeometry(.194, .192, .085, 16, 1, true), seam, 0, .65, 0, sleeve);
      oval(pad, side * .148, .57, -.046, .055, .265, .094, sleeve);
      oval(plate, side * .189, .59, -.046, .020, .175, .061, sleeve);
      const upper = new THREE.Group(); root.add(upper);
      mesh(upperGeo, outline, 0, 0, 0, upper).scale.set(1.07, 1, 1.07);
      mesh(upperGeo, sleeveRed, 0, 0, 0, upper);
      return {root, hand, palm, fore, sleeve, upper, rest: root.position.clone(),
        elbow: new THREE.Vector3(side * .58, -.78, -.36), shoulder: new THREE.Vector3(side * .78, -1.10, -.38),
        stiff: new THREE.Vector3(side * .065, -.27, .24), stiffUpper: new THREE.Vector3(side * .14, -.29, .025)};
    }
    const L = arm(-1), R = arm(1);
    L.elbow.set(-.55, -.78, -.75);
    L.shoulder.z = -.58;
    L.palm.rotation.z = -.44;   // the pump hand cups the near side and underside of the forend
    L.palm.rotation.y = -.26;
    const reachInv = new THREE.Matrix4(), reachTo = new THREE.Vector3(), foreDir = new THREE.Vector3(), upperTo = new THREE.Vector3();
    function reach(a, stiff, elbow = a.elbow) {
      if (stiff) {
        reachTo.copy(a.stiff);
        upperTo.copy(a.stiffUpper);
      } else {
        a.root.updateMatrix();
        reachInv.copy(a.root.matrix).invert();
        reachTo.copy(elbow).applyMatrix4(reachInv);
        upperTo.copy(a.shoulder).applyMatrix4(reachInv).sub(reachTo);
        reachTo.sub(a.hand.position);
      }
      const len = reachTo.length();
      a.fore.quaternion.setFromUnitVectors(UP, foreDir.copy(reachTo).normalize());
      a.sleeve.scale.y = Math.max(.05, len - .113);
      a.upper.position.copy(a.hand.position).addScaledVector(reachTo, .95);
      a.upper.scale.y = upperTo.length();
      a.upper.quaternion.setFromUnitVectors(UP, upperTo.normalize());
    }

    // A candy-cane shotgun shell, .07 long at scale 1: peppermint case (+Y is its nose), brass head and rim.
    const shellGeo = [new THREE.CylinderGeometry(.0125, .0125, .05, 10), new THREE.CylinderGeometry(.0135, .0135, .017, 10), new THREE.CylinderGeometry(.0152, .0152, .004, 10)];
    const shellMat = candyMat(1, .5);
    function shellMesh(scale) {
      const g = new THREE.Group();
      mesh(shellGeo[0], shellMat, 0, .0095, 0, g); mesh(shellGeo[1], brass, 0, -.024, 0, g); mesh(shellGeo[2], brass, 0, -.033, 0, g);
      g.scale.setScalar(scale); return g;
    }

    // The weapons, each a group parented to a hand.
    const models = {};
    {   // candy cane in the right hand, resting on the shoulder
      const g = new THREE.Group(); R.hand.add(g); g.position.set(0, .02, 0);
      mesh(new THREE.CylinderGeometry(.024, .024, .62, 10), caneMat, 0, .26, 0, g);
      const hook = mesh(new THREE.TorusGeometry(.075, .024, 8, 16, Math.PI), caneMat, -.075, .57, 0, g); hook.rotation.z = 0;
      g.rotation.set(-.3, 0, .45); models.cane = g;
    }
    {   // the .22's slide and suppressor
      const g = new THREE.Group(); R.hand.add(g);
      mesh(new THREE.BoxGeometry(.055, .075, .105), dark, 0, .025, 0, g);
      mesh(new THREE.BoxGeometry(.057, .053, .22), gunmetal, 0, .085, -.057, g);
      const suppressor = mesh(new THREE.CylinderGeometry(.026, .029, .17, 10), dark, 0, .086, -.25, g);
      suppressor.rotation.x = Math.PI / 2;
      models.pistol = g;
    }
    // The shotgun: a pump-action built out of a candy cane. Its own space has the right hand at the origin, the muzzle
    // down -Z and the sights up +Y. The receiver, pump and effects share a pivot just ahead of the trigger.
    // The gun stays fixed to the right hand as the wrist cants or levels it.
    const GUN_SCALE = 1.25, GUN_AT = new THREE.Vector3(0, .03, 0), PIVOT = new THREE.Vector3(0, .035, -.09);
    // points on the gun, in its own space: where spent shells leave, where new ones go in, the muzzle, and (on the
    // forend, in the pump's space) where the left hand holds it
    const PORT = new THREE.Vector3(.03, .1, -.2), GATE = new THREE.Vector3(0, -.012, -.215), MUZZLE = new THREE.Vector3(0, .094, -.95), FOREND = new THREE.Vector3(-.026, -.012, -.615);
    const GLINT = {y: .152, from: -.33, to: -.9};   // the glint's run along the rib
    let shotgunPivot;
    {
      const g = new THREE.Group(); R.hand.add(g); g.position.copy(GUN_AT); g.scale.setScalar(GUN_SCALE);
      const pivot = new THREE.Group(); pivot.position.copy(PIVOT); g.add(pivot);
      const body = new THREE.Group(); body.position.copy(PIVOT).negate(); pivot.add(body);
      const box = (w, h, d, mat, x, y, z, parent) => mesh(new THREE.BoxGeometry(w, h, d), mat, x, y, z, parent || body);
      // a cylinder lying along the barrel; back / front: its radius toward the butt and toward the muzzle
      const rod = (back, front, len, mat, y, z, parent, sides) => { const m = mesh(new THREE.CylinderGeometry(back, front, len, sides || 14), mat, 0, y, z, parent || body); m.rotation.x = Math.PI / 2; return m; };
      const rivet = (x, y, z, r) => { mesh(new THREE.CylinderGeometry(r || .0065, r || .0065, .008, 8), brass, x, y, z, body).rotation.z = Math.PI / 2; };   // a brass pin's head on a side face
      // -- the receiver (z -.31 to .08): a steel block. The ejection port is cut out of the front of its upper half: open
      // on the right side and over the top to past the middle, so from behind the gun he looks down into it
      box(.086, .068, .39, gunmetal, 0, .034, -.115);
      box(.031, .054, .39, gunmetal, -.0275, .095, -.115);                                         // the left wall, full length
      box(.055, .054, .21, gunmetal, .0155, .095, -.025);                                          // behind the port: the bolt runs back inside this
      box(.055, .054, .02, gunmetal, .0155, .095, -.3);                                            // the port's front edge
      box(.055, .003, .16, dark, .0155, .0695, -.21); box(.003, .054, .16, dark, -.0105, .095, -.21);   // the port (z -.29 to -.13), dark inside
      const chambered = shellMesh(1); chambered.rotation.x = -Math.PI / 2; chambered.position.set(.016, .0935, -.215); body.add(chambered);   // the next shell, on the lifter: seen when the bolt is back
      const bolt = new THREE.Group(); body.add(bolt);                                               // the bolt carrier: fills the port, slides back with the forend
      box(.051, .046, .155, chrome, .016, .0945, -.2105, bolt);
      box(.012, .003, .12, brass, .016, .1188, -.2105, bolt);                                      // a brass rail along its top
      box(.003, .014, .03, brass, .0405, .094, -.262, bolt);                                       // the extractor
      box(.008, .014, .008, chrome, .035, .12, -.19, bolt); mesh(new THREE.SphereGeometry(.0115, 10, 8), brass, .035, .131, -.19, bolt);   // its handle: a brass knob that rides back along the top, in a slot
      box(.006, .002, .2, dark, .035, .1225, -.03);
      for (let i = 0; i < 4; i++) { box(.002, .03, .006, dark, .0418, .0945, -.16 - i * .016, bolt); box(.014, .002, .006, dark, .031, .1183, -.16 - i * .016, bolt); }   // serrations
      box(.05, .008, .2, gunmetal, 0, .126, -.02); box(.03, .006, .18, blued, 0, .133, -.02);     // the top strap, stepped in like a chamfer
      for (const z of [-.09, .05]) mesh(new THREE.CylinderGeometry(.006, .006, .004, 8), brass, 0, .1375, z, body);
      for (const [y, z] of [[.03, -.275], [.03, .045], [.1, .055], [.022, -.09]]) rivet(-.045, y, z);
      for (const [y, z] of [[.03, -.275], [.03, .045]]) rivet(.045, y, z);
      box(.002, .008, .36, brass, -.0435, .012, -.115);                                            // a brass line along the left side, and a peppermint set into it behind the saddle
      for (const [r, mat, x] of [[.021, brass, -.0445], [.017, candyMat(1, 1), -.0465]]) mesh(new THREE.CylinderGeometry(r, r, .004, 16), mat, x, .058, .02, body).rotation.z = Math.PI / 2;
      box(.058, .004, .13, brass, 0, -.002, -.215); box(.04, .004, .1, dark, 0, -.0035, -.215);   // the loading gate, underneath: a brass frame round the way in
      // -- the side-saddle, on the left where he can see it: four shells, brass up
      box(.01, .07, .21, dark, -.048, .074, -.185);
      for (let i = 0; i < 4; i++) { const s = shellMesh(1.3); s.rotation.z = Math.PI; s.position.set(-.07, .076, -.26 + i * .05); body.add(s); }
      box(.03, .02, .2, dark, -.064, .07, -.185);                                                   // the band that holds them
      // -- the trigger guard: a flat-bottomed D of steel tucked under the receiver, the trigger inside it
      box(.014, .006, .09, blued, 0, -.044, -.108);
      box(.014, .05, .006, blued, 0, -.021, -.152).rotation.x = .12;
      box(.014, .034, .006, blued, 0, -.03, -.066).rotation.x = -.5;
      box(.007, .03, .007, blued, 0, -.014, -.1).rotation.x = .35; box(.007, .014, .007, blued, 0, -.031, -.107).rotation.x = -.35;
      // -- the barrel: a heavy candy cane, a ventilated rib along the top to the bead, a flared brass muzzle
      rod(.03, .03, .57, candyMat(1, 3), .094, -.595, body, 18);
      rod(.037, .037, .028, gunmetal, .094, -.322); rod(.0385, .0385, .008, brass, .094, -.34);    // the barrel nut
      rod(.034, .041, .055, brass, .094, -.9075); rod(.043, .043, .008, brass, .094, -.935); rod(.024, .024, .006, dark, .094, -.9385);   // collar, lip, bore
      box(.016, .006, .56, blued, 0, .141, -.6);
      for (let i = 0; i < 8; i++) box(.008, .014, .014, blued, 0, .131, -.345 - i * .074);        // the rib's posts: daylight between them
      box(.006, .008, .006, brass, 0, .147, -.865); mesh(new THREE.SphereGeometry(.0095, 10, 8), bead, 0, .155, -.865, body);
      // -- the magazine tube under it, its knurled brass cap with a peppermint button, and the clamp that ties tube to barrel
      rod(.0245, .0245, .5, blued, .036, -.56);
      rod(.029, .029, .036, brass, .036, -.826, body, 8); mesh(new THREE.SphereGeometry(.017, 10, 8), candyMat(1, 1), 0, .036, -.846, body);
      rod(.037, .037, .03, gunmetal, .094, -.775); rod(.031, .031, .03, gunmetal, .036, -.775); box(.03, .05, .03, gunmetal, 0, .065, -.775); rivet(-.017, .065, -.775, .006);
      // -- the pump: a ribbed forend on the tube, cream with crimson ridges and brass ends; twin action bars run back
      // into the receiver, so the slide is seen to move the works
      const pump = new THREE.Group(); body.add(pump);
      rod(.044, .044, .2, cream, .034, -.615, pump, 12);
      for (let i = 0; i < 5; i++) rod(.049, .049, .017, red, .034, -.547 - i * .034, pump, 12);
      for (const z of [-.508, -.722]) rod(.047, .047, .014, brass, .034, z, pump, 12);
      for (const side of [-1, 1]) box(.006, .012, .31, blued, side * .033, .052, -.355, pump);
      // -- the grip and the stock: a candy cane, its crook the butt
      const grip = mesh(new THREE.CylinderGeometry(.027, .03, .16, 12), candyMat(1, .85), 0, -.06, .012, body); grip.rotation.x = -.4;
      mesh(new THREE.CylinderGeometry(.032, .032, .008, 12), brass, 0, -.137, .044, body).rotation.x = -.4;
      box(.06, .07, .04, gunmetal, 0, .058, .095); rod(.034, .034, .012, brass, .066, .118);       // the tang, and a brass ferrule where the cane screws in
      const shaft = mesh(new THREE.CylinderGeometry(.03, .03, .2433, 12), candyMat(1, 1.3), 0, .05, .2, body); shaft.rotation.x = 1.7355;
      const crook = mesh(new THREE.TorusGeometry(.07, .03, 10, 18, Math.PI), candyMat(1.2, 1), 0, -.04, .32, body); crook.rotation.set(0, -Math.PI / 2, -Math.PI / 2);   // over the top, round the back, down
      mesh(new THREE.SphereGeometry(.03, 10, 8), red, 0, -.11, .32, body);
      // a gold band round the barrel for each gun level past 1
      models.gunBands = [-.382, -.53, -.678, -.826].map(z => { const b = mesh(new THREE.TorusGeometry(.034, .008, 6, 16), brass, 0, .094, z, body); b.visible = false; return b; });
      models.shotgun = g; models.shotgunBody = body; models.shotgunPump = pump; models.shotgunBolt = bolt; shotgunPivot = pivot;
    }
    {   // a present in the right hand
      const g = new THREE.Group(); R.hand.add(g);
      mesh(new THREE.BoxGeometry(.16, .14, .16), red, 0, .1, -.04, g);
      mesh(new THREE.BoxGeometry(.168, .145, .03), gold, 0, .1, -.04, g);
      mesh(new THREE.BoxGeometry(.03, .145, .168), gold, 0, .1, -.04, g);
      mesh(new THREE.TorusGeometry(.03, .01, 6, 12), gold, 0, .19, -.04, g);
      models.present = g;
    }
    // The shell in the left hand during the reload (positioned in L.root's local space).
    models.reloadShell = shellMesh(1.7); models.reloadShell.visible = false; L.root.add(models.reloadShell);
    // muzzle flash sprite at the shotgun's barrel
    const flashTex = (() => { const cv = document.createElement('canvas'); cv.width = cv.height = 64; const c = cv.getContext('2d');
      const gr = c.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,250,210,1)'); gr.addColorStop(.35, 'rgba(255,170,60,.9)'); gr.addColorStop(1, 'rgba(255,90,20,0)');
      c.fillStyle = gr; c.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t; })();
    const muzzle = new THREE.Sprite(new THREE.SpriteMaterial({map: flashTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true}));
    muzzle.scale.setScalar(.34); muzzle.visible = false; muzzle.material.color.set(0xffd0dc); models.shotgunBody.add(muzzle); muzzle.position.set(0, MUZZLE.y, MUZZLE.z - .04);
    // Wave 2 lane D: from gun level 2 the brass trim holds a warm golden sheen, and a glint of light slides down the barrel now
    // and then (sooner, brighter at each level). Look only: nothing here touches damage, ammo or the fire rate.
    const glint = new THREE.Sprite(new THREE.SpriteMaterial({map: flashTex, color: 0xffe9a0, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0}));
    glint.scale.setScalar(.2); glint.visible = false; models.shotgunBody.add(glint); glint.position.set(0, GLINT.y, GLINT.from);
    let glintClock = 1.2, glintOnce = false;   // glintOnce: the reload's last beat sends one down the barrel whatever the gun's level

    // ---- state
    let current = 'cane', hasGun = false, equip = 0, fireT = 9, fireKind = null, cooldown = 0, bobPhase = 0, lastAngle = player.angle, sway = 0;
    let kick = 0, hurt = 0, lastHealth = 100, faceOuch = 0, faceGrin = 0, hitmarker = 0, hitKO = false, wasFinale = false;
    let flashT = 0, wantFire = false, hitCrit = false;
    // The pump and the tube (first person). lastShotDur: the fire rate of the shell just fired, which the rack is timed
    // to. shotEjected / shotHomed: this shot's CHK and its -CHAK have happened. reloadFree: seconds into a reload before
    // the cane or a present may break it off (what was left of the shot's own cooldown). reloadDid: the reload's one-off beats.
    let lastShotDur = WEAPONS.shotgun.every, shotEjected = true, shotHomed = true, gunPump = 0, gunCant = 0;
    let magShots = MAG_SIZE, reloading = false, reloadT = 0, reloadFree = 0, reloadFrom = {pump: 0, cant: 0, eject: false}, reloadDid = {};
    const ejectedShells = [], shellPool = [];
    // Wave 2 lane D: where the damage came from. Each hit {angle, bearing, t, dur, src}: `bearing` is the attacker's world
    // bearing (atan2(dy, dx), the same axes as player.angle), `angle` that bearing relative to where Santa faced when it landed
    // (0 = ahead, +PI/2 = his right: player.js strafes right along (-sin a, cos a)), or null for a hit with no direction (blast,
    // shock, harpoon). draw() re-reads the live bearing so the arc follows a guard and a turn of the head.
    const HIT_ARC = {dur: .75, max: 6};
    const hits = [], pendingHits = [];
    const relBearing = b => Math.atan2(Math.sin(b - player.angle), Math.cos(b - player.angle));
    function noteHit(x, y, src) {   // x, y: the attacker (world tiles), or none for a hit with no source
      const bearing = x == null || y == null ? null : Math.atan2(y - player.y, x - player.x);
      hits.push({angle: bearing == null ? null : relBearing(bearing), bearing, t: 0, dur: HIT_ARC.dur, src: src || null});
      if (hits.length > HIT_ARC.max) hits.shift();
    }
    // guns.js tells the window who shot him (santa:hit: the guard, and the bullet's heading); hurtPlayer's dodge returns before
    // the health drops, so update() only takes these when his health really fell.
    window.addEventListener('santa:hit', e => {
      const d = e.detail || {}, g = d.guard;
      if (g && g.x != null) pendingHits.push({x: g.x, y: g.y, src: g});
      else if (d.angle != null) pendingHits.push({x: player.x - Math.cos(d.angle) * 4, y: player.y - Math.sin(d.angle) * 4});
    });
    // no event (a hitscan shot, a bite, a blow): the likeliest guard, nearest first, else no direction
    function guessSource() {
      let best = null, bd = 18;
      for (const g of Stealth.guards) {
        if (Stealth.isDown(g) || g.dormant || g.bagged) continue;
        const d = Math.hypot(g.x - player.x, g.y - player.y);
        if (d < bd && (d < 2.2 || opts.world.lineOfSight(g.x, g.y, player.x, player.y))) { bd = d; best = g; }
      }
      return best;
    }
    // ---- the camera's juice (first person): trauma (a smooth shake that dies off, squared) plus three damped springs,
    // all on real time so they keep moving and settle through a hit-stop. pitch / roll in radians (+pitch looks up, +roll
    // tips his head left), fov in degrees over the camera's own. dirX / dirZ: where the last hit on him came from.
    const SPRING = {pitch: [380, .5], roll: [200, .45], fov: [420, .6]};   // [stiffness, damping ratio]
    const camShake = {trauma: 0, pitchKick: 0, pitchVel: 0, rollKick: 0, rollVel: 0, fovKick: 0, fovVel: 0, dirX: 0, dirZ: 0, fovDirty: false};
    let shakeClock = 0, fovBase = null, fovSet = null;
    const addTrauma = a => { camShake.trauma = Math.min(1, camShake.trauma + a); };
    function stepSprings(dt) {
      camShake.trauma = Math.max(0, camShake.trauma - dt * 1.5); shakeClock += dt;
      const n = Math.min(8, Math.ceil(dt / .008));
      if (!n) return;
      const h = dt / n;
      for (const [x, v, key] of [['pitchKick', 'pitchVel', 'pitch'], ['rollKick', 'rollVel', 'roll'], ['fovKick', 'fovVel', 'fov']]) {
        const [k, z] = SPRING[key], c = 2 * z * Math.sqrt(k);
        for (let i = 0; i < n; i++) { camShake[v] += (-k * camShake[x] - c * camShake[v]) * h; camShake[x] += camShake[v] * h; }
        if (Math.abs(camShake[x]) < 1e-4 && Math.abs(camShake[v]) < 1e-3) camShake[x] = camShake[v] = 0;
      }
    }
    function applyCamShake(camera) {
      const t2 = camShake.trauma * camShake.trauma, c = shakeClock;
      const n1 = Math.sin(c * 37.1) * .6 + Math.sin(c * 23.7 + 1.3) * .4, n2 = Math.sin(c * 31.3 + 2.1) * .6 + Math.sin(c * 19.9 + .4) * .4;
      const n3 = Math.sin(c * 27.7 + 4.2) * .6 + Math.sin(c * 15.1 + 3.3) * .4;
      camera.rotateX(camShake.pitchKick + t2 * .03 * n1);
      camera.rotateY(t2 * .018 * n3);
      camera.rotateZ(camShake.rollKick + t2 * .045 * n2);
    }
    // The field of view: whatever the camera's at (boss.js's push writes it too) is the base; the kick rides on top, and
    // the projection is only rebuilt while a kick is on or once more to put it back.
    function applyFov(extra) {
      if (fovSet == null || Math.abs(cam.fov - fovSet) > 1e-6) fovBase = cam.fov;   // someone else set it: that's the base now
      if (!(fovBase > 1)) fovBase = window.PortCamera?.SETTINGS?.firstPersonFov || 75;
      const on = Math.abs(extra) > .01;
      if (on || camShake.fovDirty) { cam.fov = on ? fovBase + extra : fovBase; cam.updateProjectionMatrix(); camShake.fovDirty = on; }
      fovSet = cam.fov;
    }
    function resetCamShake() {
      Object.assign(camShake, {trauma: 0, pitchKick: 0, pitchVel: 0, rollKick: 0, rollVel: 0, fovKick: 0, fovVel: 0});
      if (camShake.fovDirty && fovBase > 1) { cam.fov = fovBase; cam.updateProjectionMatrix(); fovSet = cam.fov; }
      camShake.fovDirty = false;
    }
    // Santa hurt: the head rolls away from whoever hit him (and back if it came from ahead), harder for a bigger hit.
    function hurtShake(src, amount) {
      const s = Math.max(.7, Math.min(1.4, .7 + (amount || 0) / 25));
      addTrauma(.25 + Math.min(.3, (amount || 0) * .012));
      if (!src || src.x == null) return;
      const bearing = Math.atan2(src.y - player.y, src.x - player.x), rel = relBearing(bearing);
      camShake.dirX = Math.cos(bearing); camShake.dirZ = Math.sin(bearing);
      camShake.rollVel += Math.sin(rel) * .75 * s;
      camShake.pitchVel += Math.cos(rel) * .35 * s;
    }
    // A crisp, low thump: a kill, a present going off (k: how hard, 0 to 1+).
    function thump(k) { addTrauma(.18 * k); camShake.pitchVel -= .32 * k; camShake.fovKick += .7 * k; }

    // ---- diegetic shouts (doomrooms.js / waves.js 'guard:telegraph'): a comic pill over the guard who yelled it
    const SHOUT = {dur: 1.15, max: 2, colors: {aim: '#ff5a3a', duck: '#ffd260', flank: '#ffb347', reload: '#ffe08a', man_down: '#ff4a3a'}};
    const shouts = [];
    function onShout(e) {
      const d = e && e.detail;
      if (!d || !d.text || !d.guard || !wasFinale || overhead()) return;
      const g = d.guard;
      if (!g.armor && (g.boss || g.fpAnim || g.sealDamage || (g.tier || 0) >= 3)) return;
      for (let i = shouts.length - 1; i >= 0; i--) if (shouts[i].guard === d.guard) shouts.splice(i, 1);   // one each: the newest line
      shouts.push({guard: d.guard, text: String(d.text).toUpperCase(), kind: d.kind || '', color: d.color || SHOUT.colors[d.kind] || '#ffd84a', t: 0, dur: SHOUT.dur});
      while (shouts.length > SHOUT.max) shouts.shift();
    }
    window.addEventListener('guard:telegraph', onShout);
    window.addEventListener('guard:shout', onShout);
    function updateShouts(dt) {
      for (const s of shouts) s.t += dt;
      for (let i = shouts.length - 1; i >= 0; i--) {
        const s = shouts[i];
        if (s.t >= s.dur || (s.kind !== 'man_down' && (s.guard.offstage || s.guard.bagged || Stealth.isDown(s.guard)))) shouts.splice(i, 1);
      }
    }
    // elastic pop-in, 0 -> overshoot -> 1; and a springy bounce about 1 (both by age in s)
    const popIn = t => (t <= 0 ? 0 : 1 - Math.exp(-t * 9) * Math.cos(t * 22));
    const bounce = (t, amp = .45) => 1 + amp * Math.sin(t * 26 + .9) * Math.exp(-t * 11);
    let batT = 9, batCool = 0, lobT = 9;   // task 177: the bat swing and the grenade throw (clocks for the arms)
    const bossOn = () => !!(opts.boss && opts.boss.fighting);
    // Task 177: the boss fight is played from the overhead camera by default (boss.js VIEW). The arms, the crosshair and
    // the status bar are first person's; shots, the bat and the throw still come through here, from Santa on the deck.
    const overhead = () => !!(opts.boss && opts.boss.overhead);
    let wasOverhead = false;
    // The alt-fire in the boss fight. boss.js judges it: 'hit' sent a grenade back, 'early' fumbled one, 'air' was a swing at nothing.
    // from above, Santa's own sheet plays the move (task 180's note: the bat is the cane's swing, the throw is the throw)
    const pose = name => { const sp = overhead() && window.Port3D && Port3D.sprites; if (sp && sp.playSanta) sp.playSanta(name); };
    function bat() {
      if (batCool > 0) return false;
      stopReload(); shotEjected = shotHomed = true;   // the swing takes the gun out of the reload, and out of the pump
      batCool = BAT.every; batT = 0; kick = Math.max(kick, .04); pose('hook');
      if (sfx.batswing) sfx.batswing(); else if (sfx.swing) sfx.swing();
      if (opts.boss.swing() === 'hit') { addTrauma(.3); kick = Math.max(kick, .1); mark(false); }
      return true;
    }
    function lobGrenade(source) {
      const r = source == null ? opts.boss.throwGrenade() : opts.boss.releaseCharge(source);
      if (r) { stopReload(); lobT = 0; pose('throw'); } else if (r === false && sfx.whiff) sfx.whiff();
      return !!r;
    }
    const padOn = () => !!(window.PortGamepad && PortGamepad.enabled);
    const throwClick = () => bossOn() && opts.boss.phase === 2;   // part 2: nothing to shoot, so the left button throws
    let shell = {type: 'buck', level: 1};
    const gunLevel = () => (opts.gunLevel ? opts.gunLevel() : 1);
    function shellStats() {
      const s = {...WEAPONS.shotgun, ...SHELLS[shell.type].levels[shell.level - 1]}, n = gunLevel() - 1;
      s.dmg = Math.round(s.dmg * (1 + GUN.dmg * n)); s.every *= 1 - GUN.every * n; s.pellets += Math.floor(n / GUN.pelletEvery);
      return s;
    }
    const shellLabel = () => SHELLS[shell.type].short + ' ' + '★'.repeat(shell.level);
    let backT = 0, guide = null;   // task 170: the cane and the present are quick moves, then the shotgun's back; guide() says where to go
    // Task 238: the guide's box (canvas px), for the Elfcom's live panel to keep clear of. Review: the box drawn this frame;
    // update() clears it and draw() sets it, so a frame index.html draws no HUD in (the beat, the ending, a death, SANTA DOWN)
    // has none, and reset() clears it for a way back.
    let guideBox = null;
    function setGuide(f) { guide = f; }
    let lastCookies = combat.ammo.cookie || 0, prevHealth = 100, coalSeen = null, glintT = 0;   // task 141 (fx/finale.js)
    const camAz = PortCamera.SETTINGS.angleDeg * Math.PI / 180, camSide = {x: Math.sin(camAz) * .7, z: Math.cos(camAz) * .7};
    const projectiles = [], particles = [], words = [];
    // ---- enemy hit feedback (task 152): the guard's group in the scene (index.html parks it at g.x, g.y every frame)
    const groupOf = new Map(), flashMat = new THREE.MeshBasicMaterial({color: 0xffffff}), tumbles = [];
    function findGroup(g) {
      if (groupOf.has(g)) return groupOf.get(g);
      let best = null, bd = .05;
      for (const o of scene.children) { if (!o.userData.rig || o === cam) continue; const d = Math.hypot(o.position.x - g.x, o.position.z - g.y); if (d < bd) { bd = d; best = o; } }
      if (best) groupOf.set(g, best);
      return best;
    }
    function flashWhite(root, on) {
      root.traverse(o => { if (!o.isMesh || o.name === 'blob') return;   // the soft blob shadow stays a shadow
        if (on) { if (o.material !== flashMat) { o.userData.fpsLit = o.material; o.material = flashMat; } }
        else if (o.userData.fpsLit) { o.material = o.userData.fpsLit; o.userData.fpsLit = null; } });
    }
    function feedback(g, fromX, fromZ, killed, shot) {
      const root = findGroup(g);
      if (root) {
        flashWhite(root, true); clearTimeout(root.userData.fpsFlashT);
        root.userData.fpsFlashT = setTimeout(() => flashWhite(root, false), FEEDBACK.flashMs);
        if (killed) tumbles.push({root, t: 0});
      }
      if (!g.boss && !(shot && shot.shoved.has(g))) {   // the shove: back along the shot, if the deck's free there; once a shot, not once a pellet
        if (shot) shot.shoved.add(g);
        const d = Math.hypot(g.x - fromX, g.y - fromZ) || 1, nx = g.x + (g.x - fromX) / d * FEEDBACK.knockback, ny = g.y + (g.y - fromZ) / d * FEEDBACK.knockback;
        if (opts.world3d.canOccupy(nx, ny, .3)) { g.x = nx; g.y = ny; }
      }
    }
    function updateTumbles(dt) {
      for (let i = tumbles.length - 1; i >= 0; i--) {
        const tb = tumbles[i]; tb.t += dt;
        if (tb.t >= FEEDBACK.tumble) { tb.root.rotation.x = 0; tumbles.splice(i, 1); continue; }
        tb.root.rotation.x = Math.sin(tb.t / FEEDBACK.tumble * Math.PI) * Math.PI * .5;   // over and back as he drops
      }
    }
    const tmp = new THREE.Vector3();

    function deckCrew() {
      const {waves, doom} = window.Port3D || {};
      return !overhead() && !doom?.active && waves?.live ? waves.crews[waves.stage] : null;
    }
    // Who the ray-aimed shot (shootDeck) is fired at: a Doom Room's crew while its fight is on (the boss rooms and the
    // ordinary ones alike; null before and after the fight), else the deck wave's. deckStanding() still skips the down.
    function aimedCrew() {
      if (overhead()) return null;
      const doom = window.Port3D?.doom;
      if (doom?.active) return doom.crew || null;
      return deckCrew();
    }
    const deckStanding = g => !g.offstage && !g.dormant && !g.bagged && !Stealth.isDown(g);
    const WEAK = {critical: 2.5, armored: .32, sealed: .08, front: .12};
    const sealOpen = (g, i) => !!g.sealDamage && g.sealDamage[i] >= g.weakSpots[i].strength;
    const SEAL = {body: .4, blast: 1.25};
    const activeSeal = g => g.sealDamage ? g.weakSpots.findIndex((_, i) => !sealOpen(g, i)) : -1;
    function damageSeal(g, index, amount) {
      g.sealDamage[index] += amount;
      return sealOpen(g, index);
    }
    function showSealBreak(g, index, x, y, z) {
      const marker = deckMarks.get(g)?.spots[index];
      if (marker) marker.flash = .16;
      sfx.smash?.();
      sfx.demonVoice?.('seal', {full: true, distance: Math.hypot(x - player.x, z - player.y)});
      kick = Math.max(kick, .18); addTrauma(.35); camShake.pitchKick += .015;
      word(x, y, z, 'SEAL BROKEN!', '#ffdc71', true);
      ring(x, y, z, 1.1, '#ffdc71', .32);
    }
    // Both the sigil and the shot plane use the same target position and scale.
    function weakZone(g, spot) {
      if (!g.fpAnim) return spot;
      const anim = g.fpAnim, sprites = PortSprites.SETTINGS;
      const unit = sprites.fpCell * sprites.fp.scale * anim.scale / 448;
      let {x, y} = spot;
      if (anim.morph >= 0 && (spot.to || spot.from)) {
        const [fromX, fromY] = spot.from || [x, y];
        x = THREE.MathUtils.lerp(fromX, spot.to?.x ?? x, anim.morph);
        y = THREE.MathUtils.lerp(fromY, spot.to?.y ?? y, anim.morph);
      }
      return {x: (x - 224) * unit, height: (400 - y) * unit + sprites.lift, radius: spot.radius * unit};
    }
    const deckMarks = new Map();
    let deckTime = 0, sigilTexture;
    function makeDeckMark(g) {
      if (!sigilTexture) {
        const cv = document.createElement('canvas'); cv.width = cv.height = 64;
        const c = cv.getContext('2d');
        c.strokeStyle = '#301023'; c.lineWidth = 7;
        c.beginPath(); c.arc(32, 32, 22, 0, Math.PI * 2); c.stroke();
        c.strokeStyle = '#ffcb79'; c.lineWidth = 3; c.stroke();
        c.fillStyle = '#fff1c7';
        c.beginPath(); c.moveTo(32, 23); c.lineTo(39, 32); c.lineTo(32, 41); c.lineTo(25, 32); c.closePath(); c.fill();
        sigilTexture = new THREE.CanvasTexture(cv);
        sigilTexture.colorSpace = THREE.SRGBColorSpace;
      }
      const aura = new THREE.Sprite(new THREE.SpriteMaterial({
        map: flashTex, color: !g.fpAnim ? 0x86b9e8 : g.tier === 2 ? 0xad4cfc : 0xd62c57,
        blending: THREE.AdditiveBlending, depthWrite: false, transparent: true,
      }));
      aura.name = 'sun-deck-demon-aura'; aura.renderOrder = 4;
      const spots = g.weakSpots.map(() => {
        const sigil = new THREE.Sprite(new THREE.SpriteMaterial({map: sigilTexture, depthWrite: false, transparent: true}));
        sigil.name = 'sun-deck-weak-spot'; sigil.renderOrder = 5; sigil.userData.guardId = g.id;
        return {sigil, flash: 0};
      });
      scene.add(aura, ...spots.map(({sigil}) => sigil));
      const mark = {aura, spots};
      deckMarks.set(g, mark);
      return mark;
    }
    function updateDeckMarks(dt, finale) {
      deckTime += dt;
      const crew = finale && aimedCrew();
      for (const mark of deckMarks.values()) {
        mark.aura.visible = false;
        for (const {sigil} of mark.spots) sigil.visible = false;
      }
      if (!crew) return;
      const c = Math.cos(player.angle), s = Math.sin(player.angle);
      for (const g of crew) {
        if (!g.weakSpots?.length || !deckStanding(g)) continue;
        const mark = deckMarks.get(g) || makeDeckMark(g);
        const pulse = .5 + .5 * Math.sin(deckTime * 7 + g.home.x);
        const tell = g.windup > 0 && g.attack?.windup ? 1 - g.windup / g.attack.windup : 0;
        const scale = g.fpAnim?.scale || 1;
        mark.aura.position.set(g.x + c * .16, g.fpAnim ? 1.18 * scale : 1.20, g.y + s * .16);
        mark.aura.scale.setScalar(g.fpAnim ? scale * (2.4 + .15 * pulse + .3 * tell) : 1.15 + .16 * pulse);
        mark.aura.material.opacity = .24 + .23 * pulse + .32 * tell;
        mark.aura.visible = true;
        for (const [i, {sigil}] of mark.spots.entries()) {
          if (sealOpen(g, i)) continue;
          const {x, height, radius} = weakZone(g, g.weakSpots[i]);
          const spot = mark.spots[i];
          spot.flash = Math.max(0, spot.flash - dt);
          sigil.position.set(g.x - s * x - c * WEAK.front, height, g.y + c * x - s * WEAK.front);
          sigil.scale.setScalar(radius * (2.8 + .16 * pulse));
          sigil.material.color.setHex(spot.flash ? 0xffcc52 : 0xffffff);
          sigil.visible = true;
        }
      }
    }

    function has(kind) { if (kind === 'shotgun') return hasGun; const w = WEAPONS[kind]; return !w.ammo || (combat.ammo[w.ammo] || 0) > 0; }
    function select(kind) {
      if (kind === current || !has(kind)) return;
      current = kind; equip = 0; sfx.tick && sfx.tick();
    }
    function cycle(dir) {
      let i = ORDER.indexOf(current);
      for (let n = 0; n < ORDER.length; n++) { i = (i + dir + ORDER.length) % ORDER.length; if (has(ORDER[i])) { select(ORDER[i]); return; } }
    }

    // ---- the elves' crate: drops in front of him on the first finale, walk onto it for the shotgun
    const crate = new THREE.Group(); crate.visible = false; scene.add(crate);
    mesh(new THREE.BoxGeometry(.9, .8, .9), red, 0, .4, 0, crate);
    mesh(new THREE.BoxGeometry(.94, .83, .16), gold, 0, .4, 0, crate);
    mesh(new THREE.BoxGeometry(.16, .83, .94), gold, 0, .4, 0, crate);
    mesh(new THREE.TorusGeometry(.14, .045, 6, 12), gold, 0, .9, 0, crate);
    let crateAt = null;
    function dropCrate() {
      if (crateAt) return;
      crateAt = {x: player.x, y: player.y};
      for (let d = 2.6; d >= 1; d -= .4) {
        const x = player.x + Math.cos(player.angle) * d, y = player.y + Math.sin(player.angle) * d;
        if (opts.world3d.canOccupy(x, y, .4)) { crateAt = {x, y}; break; }
      }
      crate.position.set(crateAt.x, 7, crateAt.y);
    }
    function updateCrate(dt) {
      if (hasGun || !crateAt) return;
      crate.position.y = Math.max(0, crate.position.y - dt * 9);
      if (crate.position.y > 0 || Math.hypot(player.x - crateAt.x, player.y - crateAt.y) > 1.3) return;
      hasGun = true; current = 'shotgun'; equip = 0; crate.visible = false;
      FX.spawn('giftwrap', {x: crateAt.x, y: .4, z: crateAt.y}, {radius: 1.3});
      sfx.checkpoint && sfx.checkpoint();
      say && say('CANDY CANE SHOTGUN · ' + (padOn() ? 'RT' : 'LMB'), '#ffe08a', 3);
    }

    // ---- firing
    function fire(kind) {
      if (kind === 'pistol' && (!wasFinale || !aimedCrew())) return false;
      if (kind === 'shotgun' && (!hasGun || reloading || tubeEmpty())) return false;
      // a swing or a throw breaks off a reload (once the shot before it would have let one through); nothing else beats the cooldown
      const breaks = reloading && kind !== 'shotgun';
      if (breaks ? reloadT < reloadFree : cooldown > 0) return false;
      const w = kind === 'shotgun' ? shellStats() : WEAPONS[kind];
      if (w.ammo && (combat.ammo[w.ammo] || 0) <= 0) { sfx.whiff && sfx.whiff(); say && say('OUT OF ' + w.name.split(' ').pop() + 'S', '#f93', 1); return false; }
      if (breaks) stopReload();
      if (kind !== current) { current = kind; equip = .6; }
      backT = kind === 'shotgun' ? 0 : kind === 'cane' ? .5 : .75;   // task 170: back to the shotgun after a swing or a throw
      cooldown = w.every; fireT = 0; fireKind = kind; kick = Math.max(kick, S.kick[kind]);
      if (w.melee) {
        sfx.swing && sfx.swing();
        setTimeout(() => {   // lands mid-swing
          // Cane strikes bounce off while a demon has a seal intact.
          const sealed = aimedCrew()?.find(g => deckStanding(g) && activeSeal(g) >= 0 &&
            Math.hypot(g.x - player.x, g.y - player.y) < 1.6 && opts.world.lineOfSight(player.x, player.y, g.x, g.y));
          if (sealed) {
            sfx.parry?.();
            word(sealed.x, 1.9, sealed.y, 'SEALED', '#bec6d8');
            return;
          }
          const r = combat.caneHit();
          if (r) mark(r === 'ko');
        }, 90);
        return true;
      }
      if (w.ammo) combat.ammo[w.ammo]--;
      if (kind === 'shotgun' || kind === 'pistol') {
        if (window.WE && WE.quip && WE.quip.playing && WE.quip.kind !== 'death') WE.quip.stop();
        try { window.dispatchEvent(new CustomEvent('santa:fire', { detail: { kind } })); } catch (e) { /* no CustomEvent */ }
      }
      sfx[w.sound] && sfx[w.sound]();
      if (overhead()) tmp.set(player.x + Math.cos(player.angle) * .3, 1.32, player.y + Math.sin(player.angle) * .3); else cam.getWorldPosition(tmp);
      const ang = player.angle, cx = Math.cos(ang), cz = Math.sin(ang);
      if (kind === 'shotgun') {
        lastShotDur = w.every;
        // first person: one off the tube, and the pump to work (update() racks it); from above the shot is all there is
        if (overhead()) shotEjected = shotHomed = true; else { magShots--; shotEjected = shotHomed = false; }
        shoot(w, ang); return true;
      }
      if (kind === 'pistol') {
        shootDeck(w, ang, 'pistol', aimedCrew());
        Stealth.noise(player.x, player.y, 3.5, opts.world, true);
        return true;
      }
      const p = {kind, w, x: tmp.x + cx * .5, y: tmp.y - .15, z: tmp.z + cz * .5,
        vx: cx * w.speed, vy: (w.up || 0) + Math.sin(player.pitch || 0) * w.speed, vz: cz * w.speed, life: 4, fuse: w.fuse || 0, bounces: 0, hit: new Set()};
      p.mesh = new THREE.Mesh(new THREE.BoxGeometry(.24, .2, .24), red);
      p.mesh.position.set(p.x, p.y, p.z); scene.add(p.mesh); projectiles.push(p);
      Stealth.noise(player.x, player.y, 9, opts.world, true);
      return true;
    }
    // One shell: hot buckshot / dragon's-breath incendiary streaks, spent casings out the right side.
    const pelletGeo = new THREE.IcosahedronGeometry(.045, 0);
    const pelletMat = [new THREE.MeshBasicMaterial({color: 0xff8c3a}), new THREE.MeshBasicMaterial({color: 0xffe0a0})];
    const tinselGeo = new THREE.BoxGeometry(.055, .055, .95);   // Dragon's Breath fiery incendiary streak
    const powerGeo = [new THREE.BoxGeometry(.11, .11, 1.1), new THREE.BoxGeometry(.14, .14, 1.4)];   // blazing slug streak
    const powerMat = [new THREE.MeshBasicMaterial({color: 0xff451a}), new THREE.MeshBasicMaterial({color: 0xfff0c4})];
    const tinselMat = [0xff6818, 0xffbe3b, 0xff2b14].map(c => new THREE.MeshBasicMaterial({color: c}));
    function shootDeck(w, ang, kind, crew) {
      const reach = w.range + .2;
      const blockers = opts.world3d.solids.filter(({box}) => box.min.x <= player.x + reach && box.max.x >= player.x - reach &&
        box.min.z <= player.y + reach && box.max.z >= player.y - reach);
      const shot = {said: false, shoved: new Set(), critical: new Set(), armored: new Set(), goreHits: new Map(), headHits: new Map(), c: Math.cos(ang), s: Math.sin(ang),
        hitStopDone: false, hitStopRank: 0, pelletsHit: 0, hitGuards: new Set(), impactEmitted: new Set(), duckWhiff: null, duckSaid: false};
      const roll = player.roll, dip = roll ? Math.sin(Math.PI * roll.t / roll.time) : 0;
      const pitch = (player.pitch || 0) - dip * .35;
      // The first ray is the crosshair. The rest fan out in pairs.
      for (let i = 0; i < w.pellets; i++) {
        const lane = i ? Math.ceil(i / 2) / Math.floor(w.pellets / 2) : 0;
        const yaw = ang + (i ? lane * (i % 2 ? 1 : -1) * w.spread + (Math.random() - .5) * .025 : 0);
        const up = pitch + (i ? (Math.random() - .5) * w.spread * .45 : 0);
        const dx = Math.cos(yaw) * Math.cos(up), dy = Math.sin(up), dz = Math.sin(yaw) * Math.cos(up);
        const p = {kind, w, center: i === 0, x: player.x + dx * .04, y: tmp.y + dy * .04, z: player.y + dz * .04,
          x0: player.x, z0: player.y, vx: dx * w.speed, vy: dy * w.speed, vz: dz * w.speed, life: w.range / w.speed,
          crew, blockers, shot, streak: kind === 'pistol' || !!w.tinsel || !!w.power};
        p.mesh = kind === 'pistol' ? new THREE.Mesh(tinselGeo, powerMat[1])
          : w.tinsel ? new THREE.Mesh(tinselGeo, tinselMat[i % 3])
          : w.power ? new THREE.Mesh(powerGeo[w.power - 1], powerMat[i % 2]) : new THREE.Mesh(pelletGeo, pelletMat[i % 2]);
        p.mesh.position.set(p.x, p.y, p.z); scene.add(p.mesh); projectiles.push(p);
      }
    }
    function shootLegacy(w, ang) {
      const cx = Math.cos(ang), cz = Math.sin(ang), pitch = player.pitch || 0;
      const shot = {said: false, shoved: new Set(), goreHits: new Map(), hitStopDone: false, hitStopRank: 0, pelletsHit: 0, hitGuards: new Set(), impactEmitted: new Set()};
      for (let i = 0; i < w.pellets; i++) {
        const a = ang + (i / (w.pellets - 1) - .5) * 2 * w.spread + (Math.random() - .5) * .04;
        const p = {kind: 'shotgun', w, x: tmp.x + cx * .5, y: tmp.y - .12, z: tmp.z + cz * .5, x0: tmp.x, z0: tmp.z, shot,
          vx: Math.cos(a) * Math.cos(pitch) * w.speed, vy: Math.sin(pitch) * w.speed + (Math.random() - .5) * 1.4, vz: Math.sin(a) * Math.cos(pitch) * w.speed, life: w.range / w.speed, fuse: 0, bounces: 0, hit: new Set()};
        p.mesh = w.tinsel ? new THREE.Mesh(tinselGeo, tinselMat[i % 3]) : w.power ? new THREE.Mesh(powerGeo[w.power - 1], powerMat[i % 2]) : new THREE.Mesh(pelletGeo, pelletMat[i % 2]);
        p.streak = !!w.tinsel || !!w.power;
        p.mesh.position.set(p.x, p.y, p.z); scene.add(p.mesh); projectiles.push(p);
      }
    }
    function shoot(w, ang) {
      const crew = aimedCrew();
      if (crew) shootDeck(w, ang, 'shotgun', crew);
      else shootLegacy(w, ang);
      const cx = Math.cos(ang), cz = Math.sin(ang);
      const power = w.power || 0;   // scorching orange-red fire flash (Dragon's Breath on Wide Shot)
      const dragon = !!w.tinsel;
      muzzle.material.color.set(dragon ? 0xff7b29 : power ? 0xff5a2a : 0xffb86c);
      flashT = .07 + .035 * power + (dragon ? .02 : 0); flash.intensity = 9 + 6 * power + (dragon ? 3 : 0); flash.position.copy(tmp);
      if (!overhead()) {   // the blast: a snappy pitch punch and a breath of FOV, harder on a power shot
        addTrauma(.12 + .06 * power); camShake.pitchKick += .018 * (1 + .5 * power); camShake.fovKick += 1.6 * (1 + .4 * power);
      }
      { const o = OV(), G = GLOW.shot; if (o) o.flashFloor(tmp.x + cx * 1.3, tmp.z + cz * 1.3, dragon ? 0xff6a24 : power ? 0xff5228 : G.color, G.radius * (1 + .25 * power + (dragon ? .2 : 0)), G.life + .03 * power, G.intensity * (1 + .3 * power)); }
      muzzle.scale.setScalar(.36 * (1 + .35 * power + (dragon ? .2 : 0)));
      if (power) kick = Math.max(kick, S.kick.shotgun * (1 + .45 * power));
      const up = Math.max(0, Math.min(4, gunLevel() - 1));
      flash.color.setHex(dragon ? 0xff7a28 : up ? 0xffa840 : 0xff9848);
      if (up) {
        muzzle.scale.setScalar(muzzle.scale.x * (1 + .08 * up)); flashT += .008 * up; flash.intensity += 1.4 * up;
        kick = Math.max(kick, S.kick.shotgun * (1 + .07 * up)); if (!overhead()) addTrauma(.02 * up);
      }
      // Fire & Dragon's Breath muzzle jet (replaces old coalsparkle / gold burst confetti)
      if (window.FX && FX.has && FX.has('muzzlefire')) {
        const pitch = player.pitch || 0;
        FX.spawn('muzzlefire', {x: tmp.x + cx * .85, y: tmp.y - .12, z: tmp.z + cz * .85},
          {dir: {x: cx * Math.cos(pitch), y: Math.sin(pitch), z: cz * Math.cos(pitch)}, power: Math.max(power, up >= 3 ? 1 : 0), dragonsBreath: dragon});
      }
      if (overhead()) caneShells();   // in first person they leave when the pump comes back (ejectShell)
      Stealth.noise(player.x, player.y, 12, opts.world, true);
    }
    // the spent casings on the deck (fx/finale.js), kicked out of his right side; tmp: where the shot left from
    // (first person: further out to the right and lower, so they land on the deck beside him and not across the lens)
    function caneShells() {
      const cx = Math.cos(player.angle), cz = Math.sin(player.angle), out = overhead() ? [.4, .25, .25] : [1, .7, .5];
      FX.spawn('caneshells', {x: tmp.x + cx * out[0] - cz * out[1], y: tmp.y - out[2], z: tmp.z + cz * out[0] + cx * out[1]}, {x: -cz, z: cx});
    }
    function mark(ko, crit = false) { hitmarker = S.hitmarker; hitKO = ko; hitCrit = crit; if (ko) faceGrin = 1.2; }
    // A floating combat word; big: HEADSHOT! / K.O.! / DUCKED! / ARMORED! pop in larger. Each springs in (draw()).
    function word(x, y, z, text, color, big) { words.push({x, y, z, text, color, t: .8, life: .8, big: !!big}); }
    // ---- the HUD's projected particles (drawn in draw()). kind: chunk (a square bit, the old look), spark (a bright
    // streak along its flight, added light), ember (a glowing dot that floats), smoke (a dark puff that rises and grows),
    // dust (fine chips). size: world units; drag: per s; bounce: what's left of the fall on the deck (0: it stops).
    const MAX_PARTICLES = 380;
    const PART = {
      chunk: {g: 9, drag: .6, bounce: .3, size: .05},
      spark: {g: 6, drag: 2.2, bounce: .45, size: .028},
      ember: {g: 1.6, drag: 1.4, bounce: .2, size: .035},
      smoke: {g: -.7, drag: 3.2, bounce: 0, size: .16},
      dust: {g: 7, drag: 1.8, bounce: .15, size: .03},
    };
    function particle(kind, x, y, z, vx, vy, vz, c, life, size) {
      const P = PART[kind];
      particles.push({kind, x, y, z, vx, vy, vz, c, t: life, life, size: size || P.size, g: P.g, drag: P.drag, bounce: P.bounce});
      if (particles.length > MAX_PARTICLES) particles.splice(0, particles.length - MAX_PARTICLES);
    }
    function burst(x, y, z, colors, n, speed, kind = 'chunk', size) {   // a ball of bits; the old call (chunks) still works
      for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, e = Math.random() * 1.2;
        particle(kind, x, y, z, Math.cos(a) * speed * Math.random(), e * speed, Math.sin(a) * speed * Math.random(), colors[i % colors.length],
          .5 + Math.random() * .5, size ? size * rnd(.7, 1.35) : PART[kind].size * rnd(.7, 1.4)); }
    }
    // A spray back toward the shooter off what was hit (nx, nz: the shot's heading): sparks / chips that fly off a face.
    function spray(x, y, z, nx, nz, kind, colors, n, speed, size) {
      for (let i = 0; i < n; i++) {
        const a = Math.atan2(-nz, -nx) + rnd(-1.2, 1.2), v = speed * rnd(.35, 1);
        particle(kind, x, y, z, Math.cos(a) * v, rnd(-.2, 1) * v, Math.sin(a) * v, colors[i % colors.length], rnd(.22, .5), (size || PART[kind].size) * rnd(.7, 1.4));
      }
    }
    function puff(x, y, z, n, color = '#3a3430', size = .16) {
      for (let i = 0; i < n; i++) particle('smoke', x + rnd(-.06, .06), y, z + rnd(-.06, .06), rnd(-.4, .4), rnd(.2, .6), rnd(-.4, .4), color, rnd(.45, .8), size * rnd(.8, 1.3));
    }
    function embers(x, y, z, n, speed = 2.4) {
      for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, v = speed * rnd(.3, 1);
        particle('ember', x, y, z, Math.cos(a) * v, rnd(.4, 1.3) * v, Math.sin(a) * v, i % 3 ? '#ff8a2a' : '#ffd36a', rnd(.4, .85)); }
    }
    // An expanding ring of light in the world (a kill, a close blast, a present going off).
    const rings = [];
    function ring(x, y, z, radius, color, life = .26) { rings.push({x, y, z, r: radius, color, t: 0, life}); if (rings.length > 8) rings.shift(); }
    // What a pellet struck, by look: cover (sparks, plaster / wood chips, a puff), armor (hot white-yellow ricochets).
    function wallHit(x, y, z, nx, nz, tinsel) {
      spray(x, y, z, nx, nz, 'spark', tinsel ? ['#ffcf6e', '#ff8828', '#fff2c0'] : ['#fff1c8', '#ffc060', '#ffe9a8'], 4, 4.2);
      spray(x, y, z, nx, nz, 'dust', ['#d8cfc0', '#b0a498', '#8a6a44', '#5a4632'], 5, 2.6);
      puff(x, y, z, 1, '#4a423c', .13);
    }
    function armorHit(x, y, z, nx, nz) {
      spray(x, y, z, nx, nz, 'spark', ['#ffffff', '#fff6d6', '#ffe27a', '#ffc14a'], 9, 5.6, .032);
      burst(x, y, z, ['#c8d2e2', '#ff9c38'], 3, 2.2, 'spark');
    }
    // ---- the shot's events: the 'fps:impact' window event (guns.js's sound, sprites3d.js's squash) at most once a kind a
    // shot, and play.js's hit-stop at most once a shot (a kill later in the same shot may still upgrade it).
    // First person only: from above (the Yachtmaster) nothing here fires, as before.
    function emitImpact(shot, kind, g, x, y, z, power) {
      if (overhead()) return;
      if (shot) { if (!shot.impactEmitted) shot.impactEmitted = new Set(); if (shot.impactEmitted.has(kind)) return; shot.impactEmitted.add(kind); }
      try { window.dispatchEvent(new CustomEvent('fps:impact', {detail: {kind, guard: g || null, x, y, z, power: power || 0, distance: Math.hypot(x - player.x, z - player.y)}})); } catch (e) { /* no CustomEvent */ }
    }
    const STOP_RANK = {fpsHit: 1, fpsCrit: 2, fpsKill: 3, fpsBlast: 4};
    function shotImpact(shot, kind, g) {
      if (overhead()) return;
      const rank = STOP_RANK[kind] || 1;
      if (shot) {
        if (shot.hitStopDone && !(kind === 'fpsKill' && !shot.killStopDone && (shot.hitStopRank || 0) < rank)) return;
        shot.hitStopDone = true; shot.hitStopRank = Math.max(shot.hitStopRank || 0, rank);
        if (kind === 'fpsKill') shot.killStopDone = true;
      }
      try { window.Port3D?.play?.impact?.(kind, g || {x: player.x, y: player.y}); } catch (e) { /* the juice is never worth a frame */ }
    }
    // Every pellet that lands counts; four or more on one blast inside 6 tiles is a heavy hit.
    function countPellet(shot, g) {
      shot.pelletsHit = (shot.pelletsHit || 0) + 1;
      if (shot.hitGuards) shot.hitGuards.add(g);
      if (shot.pelletsHit >= 4 && Math.hypot(g.x - player.x, g.y - player.y) < 6) shotImpact(shot, 'fpsHit', g);
    }
    // A kill: the gore goes up a size, embers, a ring of light, and a thump in the camera.
    function killJuice(g, p, shot) {
      const near = Math.hypot(g.x - player.x, g.y - player.y) < 4;
      burst(p.x, p.y, p.z, ['#d91122', '#9e0b16', '#5c040a', '#7a0a12'], near ? 12 : 8, 4.6, 'chunk', .08);
      embers(p.x, p.y, p.z, near ? 8 : 5);
      ring(g.x, Math.max(.5, p.y), g.y, .9, '#ff7a3a');
      if (!overhead()) thump(1);
      shotImpact(shot, 'fpsKill', g);
      emitImpact(shot, 'kill', g, p.x, p.y, p.z, p.w ? p.w.power : 0);
    }

    function spawnGoreBurst(g, p, optsGore) {
      if (!window.FX || !FX.has || !FX.has('eggnog')) return;
      if (window.PortGfx && PortGfx.gore === false) return;
      const map = p.shot && p.shot.goreHits;
      const prev = map ? (map.get(g) || 0) : 0;
      const big = !!optsGore.big;
      // Let up to 2 directional sprays fire per enemy per blast, plus always fire on lethal/crit eruption
      if (!big && prev >= 2) return;
      if (map) map.set(g, prev + 1);
      FX.spawn('eggnog', {x: p.x, y: Math.max(.35, p.y), z: p.z}, {
        big, gore: true, demon: !!optsGore.demon, puddle: optsGore.puddle ?? big,
        drips: optsGore.drips ?? (big ? (optsGore.demon ? 34 : 28) : 10),
        dir: {x: p.vx, y: p.vy, z: p.vz},
      });
      if ((optsGore.dragon || (optsGore.demon && big)) && FX.has('fire')) {
        FX.spawn('fire', {x: p.x, y: Math.max(.1, p.y - .35), z: p.z}, {lick: true, radius: big ? .36 : .22, height: big ? .85 : .55, burn: big ? .7 : .42, ground: 0});
      }
    }

    function hitGuard(g, p) {   // a pellet: weaker the further it flew, and one word and sound a shot
      const far = Math.min(1, Math.hypot(p.x - p.x0, p.z - p.z0) / p.w.falloff);
      const wasDown = Stealth.isDown(g);
      const r = combat.hit(g, Math.round(p.w.dmg * (1 - far * .5)), p.shot.said ? null : 'hitfinisher');
      mark(Stealth.isDown(g));
      const killed = !wasDown && Stealth.isDown(g);
      if (r) feedback(g, p.x0, p.z0, killed, p.shot);   // the KO's gore is also reinforced below
      if (!p.shot.said || Stealth.isDown(g)) word(g.x, 1.9, g.y, Stealth.isDown(g) ? 'K.O.!' : p.w.word, Stealth.isDown(g) ? '#ff5a3a' : '#ffe9b0', Stealth.isDown(g));
      p.shot.said = true;
      const isDemon = !!(g.boss || g.fpAnim || g.tier >= 2);
      spawnGoreBurst(g, p, {big: killed, demon: isDemon, dragon: !!p.w.tinsel});
      burst(p.x, p.y, p.z, p.w.tinsel ? ['#d91122', '#ff6a1a', '#5c040a', '#ffbe3b'] : ['#d91122', '#9e0b16', '#5c040a'], killed ? 14 : 6, killed ? 5.2 : 3.6);
      if (r) {
        countPellet(p.shot, g);
        if (killed) killJuice(g, p, p.shot);
        else emitImpact(p.shot, 'hit', g, p.x, p.y, p.z, p.w.power);
      }
      return r;
    }
    const deckRay = new THREE.Ray(), coverHit = new THREE.Vector3();
    function advanceDeckRound(p, dt) {
      if (dt <= 0) return;
      const step = Math.min(dt, p.life);
      const {c, s} = p.shot;
      const dir = deckRay.direction.set(p.vx, p.vy, p.vz).normalize();
      deckRay.origin.set(p.x, p.y, p.z);
      let nearest = step * p.w.speed, target, zone, targetSpot, targetHead = false, blocked = false;
      if (dir.y < 0) {
        const floor = (.08 - p.y) / dir.y;
        if (floor >= 0 && floor <= nearest) { nearest = floor; blocked = true; }
      }
      for (const solid of p.blockers) {
        if (solid.open || !deckRay.intersectBox(solid.box, coverHit)) continue;
        const d = coverHit.distanceTo(deckRay.origin);
        if (d <= nearest) { nearest = d; blocked = true; }
      }
      const ahead = dir.x * c + dir.z * s;
      if (ahead > .001) for (const g of p.crew) {
        if (!deckStanding(g)) continue;
        const dx = g.x - p.x, dz = g.y - p.z;
        const dist = (dx * c + dz * s - WEAK.front) / ahead;
        if (dist < 0 || dist >= nearest) continue;
        const x = (dir.z * dist - dz) * c - (dir.x * dist - dx) * s, y = p.y + dir.y * dist;
        const scale = g.fpAnim?.scale || 1;
        // A man ducked behind cover (doomrooms.js / waves.js g.fpDuck, 0..1) is lower: what flew over his head misses.
        const duck = Math.max(0, Math.min(1, g.fpDuck || 0));
        const baseTop = g.fpAnim ? 2.39 * scale : 1.96;
        const top = g.fpAnim ? baseTop : baseTop * (1 - .38 * duck);
        const width = (g.fpAnim && y >= .65 ? (g.fpAnim.stage >= 5 ? 1.03 : .88) : (g.fpArmor ? .42 : .38)) * scale;
        const human = !g.fpAnim && !g.weakSpots?.length;
        const spot = g.weakSpots?.findIndex((spec, i) => {
          if (sealOpen(g, i)) return false;
          const weak = weakZone(g, spec);
          return (x - weak.x) ** 2 + (y - weak.height) ** 2 <= weak.radius ** 2;
        }) ?? -1;
        if (spot < 0 && !g.fpAnim && duck > .35 && y > top && y <= baseTop && Math.abs(x) <= width) {   // clean over him: on to whoever's behind
          p.whiffed = true;
          if (p.shot && !p.shot.duckWhiff) p.shot.duckWhiff = {guard: g, x: g.x, y: top + .3, z: g.y};
          continue;
        }
        if (spot < 0 && (y < .08 || y > top || Math.abs(x) > width)) continue;
        nearest = dist; target = g; targetSpot = spot; targetHead = false;
        zone = spot >= 0 ? 'critical' : activeSeal(g) >= 0 ? 'sealed' : !g.sealDamage && g.weakSpots?.length ? 'armored' : null;
        if (!zone && human) {   // a plain merc: the top band of him is his head; an armored one shrugs off the body
          if (y >= top - .44 && Math.abs(x) <= width * .62) { zone = 'critical'; targetHead = true; }
          else if (g.fpArmor) zone = 'armored';
        }
      }
      p.x += dir.x * nearest; p.y += dir.y * nearest; p.z += dir.z * nearest;
      p.life -= step;
      if (target) hitDeckGuard(target, p, zone, targetSpot, targetHead);
      else if (blocked) {
        wallHit(p.x, p.y, p.z, dir.x, dir.z, !!p.w.tinsel);
        emitImpact(p.shot, 'wall', null, p.x, p.y, p.z, p.w.power);
      }
      p.dead = !!target || blocked || p.life <= 0;
      if (p.dead && !target && p.whiffed) duckWhiff(p);
      p.mesh.position.set(p.x, p.y, p.z);
      if (p.streak) p.mesh.lookAt(p.x + p.vx, p.y + p.vy, p.z + p.vz);
    }
    // A pellet that flew clean over a ducked man and on into nothing: DUCKED! over him, once a shot, unless the shot hit him anyway.
    function duckWhiff(p) {
      const shot = p.shot, w = shot && shot.duckWhiff;
      if (!w || shot.duckSaid || shot.hitGuards?.has(w.guard) || Stealth.isDown(w.guard)) return;
      shot.duckSaid = true;
      emitImpact(shot, 'duck_whiff', w.guard, w.x, w.y, w.z, p.w.power || 0);
      word(w.x, w.y, w.z, 'DUCKED!', '#ffd260', true);
    }
    // Human mercs (no weak spots of their own): a headshot is 1.65x, 2.2x through an armored man's helmet line; an
    // armored man's body takes .45x.
    const HUMAN = {head: 1.65, armoredHead: 2.2, armored: .45};
    function hitDeckGuard(g, p, zone, index, head) {
      const shot = p.shot;
      const human = !g.fpAnim && !g.weakSpots?.length;
      const implicitHead = zone === 'critical' && !!head && human;
      const isHeadSpot = zone === 'critical' && (implicitHead || !!(index >= 0 && g.weakSpots?.[index]?.headshot));
      let effectiveZone = zone;
      if (p.kind === 'shotgun' && isHeadSpot) {
        const count = (shot.headHits.get(g) || 0) + 1;
        shot.headHits.set(g, count);
        // Chest shots fanned vertically shouldn't yell HEADSHOT from one stray top pellet.
        if (!p.center && count < 2) effectiveZone = implicitHead ? (g.fpArmor ? 'armored' : null) : activeSeal(g) >= 0 ? 'sealed' : null;
      }
      const crit = effectiveZone === 'critical';
      const {stagger, windup, flinch} = g;
      const far = Math.min(1, Math.hypot(p.x - p.x0, p.z - p.z0) / p.w.falloff);
      const base = p.w.dmg * (1 - far * .5);
      let mult = WEAK[effectiveZone] || 1;
      if (human && crit) mult = g.fpArmor ? HUMAN.armoredHead : HUMAN.head;
      else if (human && effectiveZone === 'armored') mult = HUMAN.armored;
      let damage = Math.round(base * mult);
      const sealed = activeSeal(g);
      let popped = false;
      if (sealed >= 0) {
        if (!crit) index = sealed;
        if (crit || p.kind === 'shotgun') popped = damageSeal(g, index, base * (crit ? 1 : SEAL.body));
        // The last seal banishes him. While any seal holds, ordinary damage cannot finish him.
        damage = popped && activeSeal(g) < 0 ? g.hp : Math.min(damage, g.hp - 1);
      }
      const armor = !popped && (effectiveZone === 'armored' || effectiveZone === 'sealed');
      if (damage > 0 && !combat.hit(g, damage, shot.said || armor ? null : 'hitfinisher')) return;
      const down = Stealth.isDown(g);
      if (crit || popped) g.stagger = Math.max(g.stagger, g.tier === 3 ? .85 : .65);
      if (armor && !down) { g.stagger = Math.max(stagger, .06); g.windup = windup; g.flinch = flinch; }
      // Armored targets stay planted so a first pellet cannot shove the next one off its mark.
      if (!g.weakSpots?.length) feedback(g, p.x0, p.z0, down, shot);
      if (crit || popped || hitmarker <= 0 || !hitCrit || down) mark(down, crit || popped);
      if (popped) showSealBreak(g, index, p.x, p.y + .32, p.z);
      countPellet(shot, g);
      if ((crit || popped) && !shot.critical.has(g)) {
        shotImpact(shot, 'fpsCrit', g);
        shot.critical.add(g);
        const marker = index >= 0 ? deckMarks.get(g)?.spots[index] : null;
        if (marker) marker.flash = .16;
        kick = Math.max(kick, .18); addTrauma(.3); camShake.pitchKick += .012; camShake.fovKick += .6;
        if (!popped) word(p.x, p.y + .32, p.z, isHeadSpot ? 'HEADSHOT!' : 'WEAK SPOT!', '#ffdc71', true);
      } else if (armor && !shot.armored.has(g) && !shot.critical.has(g)) {
        shot.armored.add(g); sfx.parry?.();
        if (effectiveZone !== 'sealed' || p.kind !== 'shotgun') word(g.x, 1.9, g.y, effectiveZone === 'sealed' ? 'SEALED' : human ? 'ARMORED!' : 'ARMORED', '#bec6d8', human);
      } else if (!popped && !crit && ((!shot.said && !armor) || down)) {
        word(g.x, 1.9, g.y, down ? 'K.O.!' : p.w.word, down ? '#ff5a3a' : '#ffe9b0', down);
      }
      shot.said = true;
      if (crit || popped) emitImpact(shot, 'crit', g, p.x, p.y, p.z, p.w.power);
      else if (armor) emitImpact(shot, 'armor', g, p.x, p.y, p.z, p.w.power);
      else if (!down) emitImpact(shot, 'hit', g, p.x, p.y, p.z, p.w.power);
      const isDemon = !!(g.boss || g.fpAnim || g.tier >= 2 || g.sealDamage);
      if (isDemon && !armor && !popped) {
        sfx.demonVoice?.(down ? 'death' : 'hit', {full: g.tier === 3 || !!g.boss, distance: Math.hypot(g.x - player.x, g.y - player.y)});
      }
      if (armor) {
        // Hot white-yellow metallic ricochet sparks on armor / sealed torso, back toward the gun
        armorHit(p.x, p.y, p.z, p.vx, p.vz);
      } else {
        // Full over-the-top directional arterial gore burst (+ hellfire on demons / Dragon's Breath)
        spawnGoreBurst(g, p, {big: down || crit || popped, demon: isDemon, dragon: !!p.w.tinsel});
        const colors = popped || (isDemon && down)
          ? ['#d91122', '#ff6a1a', '#5c040a', '#ffd260']
          : crit ? ['#ff1a2c', '#9e0b16', '#5c040a', '#ff7a28']
          : p.w.tinsel ? ['#d91122', '#ff6818', '#5c040a', '#ffbe3b']
          : ['#d91122', '#9e0b16', '#5c040a'];
        burst(p.x, p.y, p.z, colors, popped ? 22 : (down || crit) ? 14 : 7, popped ? 6.8 : (down || crit) ? 5.2 : 3.8);
        // point blank: chunkier bits and a few embers, and a flash ring once a shot for the man it lands on
        if (!down && Math.hypot(g.x - player.x, g.y - player.y) < 3.2) {
          burst(p.x, p.y, p.z, ['#9e0b16', '#5c040a'], 3, 3.6, 'chunk', .075);
          embers(p.x, p.y, p.z, 2, 1.8);
          if (shot.pelletsHit === 4) ring(g.x, p.y, g.y, .7, '#ffb060', .2);
        }
      }
      if (down) killJuice(g, p, shot);
    }
    function explode(p) {
      sfx.boom && sfx.boom(); kick = Math.max(kick, .12);
      const blast = {impactEmitted: new Set()}, near = Math.max(0, 1 - Math.hypot(p.x - player.x, p.z - player.y) / 9);
      if (!overhead()) { addTrauma(.25 + .4 * near); thump(.6 + .9 * near); camShake.rollVel += (Math.random() < .5 ? -1 : 1) * .3 * near; camShake.fovKick += 1.4 * near; }
      shotImpact(null, 'fpsBlast', {x: p.x, y: p.z});
      emitImpact(blast, 'blast', null, p.x, p.y, p.z, 0);
      ring(p.x, .5, p.z, p.w.radius, '#ffb060', .36);
      embers(p.x, .6, p.z, 14, 4.2); puff(p.x, .5, p.z, 6, '#2e2622', .4);
      burst(p.x, .4, p.z, ['#ffe9a8', '#ff8a2a', '#fff6d6'], 10, 6, 'spark');
      if (window.PortOverlays) PortOverlays.boom(p.x, p.z, .4, p.w.radius);   // task 201: Luke's fireball over it
      flash.position.set(p.x, 1.2, p.z); flash.color.setHex(0xffb060); flash.intensity = 30; flashT = .25;
      const o = OV(), glow = GLOW.blast;
      if (o) {
        o.dropLight(p);
        o.flashFloor(p.x, p.z, glow.color, p.w.radius * glow.scale, glow.life, glow.intensity);
      }
      spawnGoreBurst(null, {...p, y: .48, vx: 0, vy: 0, vz: 0}, {big: true});
      for (const g of Stealth.guards) {
        if (!deckStanding(g)) continue;
        const d = Math.hypot(g.x - p.x, g.y - p.z);
        if (d > p.w.radius || !opts.world.lineOfSight(p.x, p.z, g.x, g.y)) continue;
        const amount = Math.round(p.w.dmg * (1 - d / p.w.radius * .4));
        const index = activeSeal(g);
        const popped = index >= 0 && damageSeal(g, index, amount * SEAL.blast);
        const damage = index < 0 ? amount : popped && activeSeal(g) < 0 ? g.hp : Math.min(amount, g.hp - 1);
        const r = damage > 0 && combat.hit(g, damage, 'hitkick');
        const killed = Stealth.isDown(g);
        if (popped) showSealBreak(g, index, g.x, weakZone(g, g.weakSpots[index]).height + .32, g.y);
        if (r) {
          if (index < 0 || killed) feedback(g, p.x, p.z, killed);
          spawnGoreBurst(g, {
            x: g.x, y: 1, z: g.y, vx: g.x - p.x, vy: .3, vz: g.y - p.z,
          }, {big: killed, puddle: true, drips: killed ? 22 : 13, demon: !!(g.boss || g.tier >= 2)});
        }
        mark(killed, popped);
        if (!popped) word(g.x, 2, g.y, killed ? 'K.O.!' : 'MERRY!', '#ffe08a', killed);
        if (r && killed) emitImpact(blast, 'kill', g, g.x, 1, g.y, 0);
      }
      for (const t of opts.targets ? opts.targets() : []) if (Math.hypot(t.x - p.x, t.z - p.z) < p.w.radius) t.hit(p);   // task 172
      Stealth.noise(p.x, p.z, 9, opts.world, false);
    }

    // A present in flight: its gold glow on the deck under it (tighter and brighter as it drops, a kick on each
    // bounce, red as the fuse runs out), and the flash light lent to the first one while no shot or blast has it.
    let lent = false;
    function presentGlow(p, dt) {
      const G = GLOW, up = Math.min(1, Math.max(0, p.y / G.high));
      p.bounce = Math.max(0, (p.bounce || 0) - dt);
      const kick = p.bounce / G.bounce, red = p.fuse < G.redAt && Math.sin(p.fuse * 60) > 0, color = red ? G.red : G.gold;
      const o = OV();
      if (o) o.trackLight(p, p.x, p.z, color, (G.radius[0] + (G.radius[1] - G.radius[0]) * up) * (1 + .25 * kick), (G.intensity[0] + (G.intensity[1] - G.intensity[0]) * up) * (1 + .6 * kick));
      if (!lent && flashT <= 0) {   // (shoot() and explode() set flashT: then the light is theirs, untouched)
        lent = true;
        flash.position.set(p.x, p.y + G.over, p.z); flash.color.setHex(color); flash.intensity = G.light[0] + (G.light[1] - G.light[0]) * kick;
      }
    }
    function updateProjectiles(dt) {
      lent = false;
      for (const p of projectiles) {
        if (p.crew) { advanceDeckRound(p, dt); continue; }
        p.life -= dt; if (p.kind === 'present') p.fuse -= dt;
        const px = p.x, pz = p.z;
        p.vy -= p.w.drop * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        // task 172: things to shoot that aren't guards (boss.js: the champagne tower, the bribe's briefcase),
        // before the walls, since the tower stands in its own collider
        const seg = Math.hypot(p.x - px, p.z - pz);
        for (const t of opts.targets ? opts.targets() : []) {
          if (p.hit.has(t) || Math.abs(p.y - t.y) > t.r + .35) continue;
          const k = seg > 0 ? Math.max(0, Math.min(1, ((t.x - px) * (p.x - px) + (t.z - pz) * (p.z - pz)) / (seg * seg))) : 1;
          if (Math.hypot(px + (p.x - px) * k - t.x, pz + (p.z - pz) * k - t.z) > t.r) continue;
          p.hit.add(t);
          if (p.kind === 'present') { p.fuse = 0; break; }
          t.hit(p); mark(false); burst(p.x, p.y, p.z, ['#f4efe4', '#e8c050'], 4, 3); p.dead = true; break;
        }
        if (p.dead) continue;
        // walls (and crates) between the last step and this one
        if (seg > 0 && p.y < 2.3) {
          const free = opts.world3d.sightDistance(px, pz, Math.atan2(p.z - pz, p.x - px), seg + .05, Math.max(.05, p.y));
          if (free < seg) {
            if (p.kind === 'present') { p.x = px; p.z = pz; p.vx *= -.4; p.vz *= -.4; }
            else {
              burst(px, p.y, pz, ['#e0304a', '#f4efe4'], 3, 2);
              if (!overhead()) { wallHit(px, p.y, pz, p.vx, p.vz, !!p.w.tinsel); emitImpact(p.shot, 'wall', null, px, p.y, pz, p.w.power); }
              p.dead = true; continue;
            }
          }
        }
        if (p.y <= .08) {
          if (p.kind === 'present') { if (p.vy < -1) p.bounce = GLOW.bounce; p.y = .08; p.vy = Math.abs(p.vy) * .35; p.vx *= .6; p.vz *= .6; }
          else { burst(p.x, .1, p.z, ['#e0304a', '#f4efe4'], 2, 1.5); p.dead = true; continue; }
        }
        // guards
        for (const g of Stealth.guards) {
          if (p.dead || Stealth.isDown(g) || g.dormant || g.bagged || p.hit.has(g)) continue;
          if (Math.hypot(g.x - p.x, g.y - p.z) < .48 && p.y < 2) {
            p.hit.add(g);
            if (p.kind === 'present') { p.fuse = 0; break; }
            hitGuard(g, p); p.dead = true;
          }
        }
        if (p.kind === 'present' && p.fuse <= 0 && !p.dead) { explode(p); p.dead = true; }
        if (p.life <= 0) p.dead = true;
        p.mesh.position.set(p.x, p.y, p.z);
        if (p.streak) p.mesh.lookAt(p.x + p.vx, p.y + p.vy, p.z + p.vz); else { p.mesh.rotation.x += dt * 9; p.mesh.rotation.y += dt * 6; }
        if (p.kind === 'present' && !p.dead) presentGlow(p, dt);
      }
      for (let i = projectiles.length - 1; i >= 0; i--) if (projectiles[i].dead) { scene.remove(projectiles[i].mesh); projectiles.splice(i, 1); }
    }

    // ---- shell boxes: a merc with a shellDrop (waves.js) leaves one where he falls; walk over it
    const boxes = [], droppedBy = new Set();
    function labelTexture(type) {
      const cv = document.createElement('canvas'); cv.width = 256; cv.height = 48; const c = cv.getContext('2d');
      c.font = 'bold 30px monospace'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.lineWidth = 6; c.strokeStyle = '#000'; c.strokeText(SHELLS[type].name, 128, 24);
      c.fillStyle = SHELLS[type].text; c.fillText(SHELLS[type].name, 128, 24);
      const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
    }
    const labels = {buck: labelTexture('buck'), tinsel: labelTexture('tinsel')};
    function dropBox(type, x, y) {
      const g = new THREE.Group(), s = SHELLS[type], body = M(s.color), ribbon = M(s.ribbon);
      body.emissive = new THREE.Color(s.color).multiplyScalar(.35);
      mesh(new THREE.BoxGeometry(.42, .36, .42), body, 0, .18, 0, g);
      mesh(new THREE.BoxGeometry(.44, .37, .08), ribbon, 0, .18, 0, g);
      mesh(new THREE.BoxGeometry(.08, .37, .44), ribbon, 0, .18, 0, g);
      mesh(new THREE.TorusGeometry(.07, .025, 6, 12), ribbon, 0, .4, 0, g);
      const tag = new THREE.Sprite(new THREE.SpriteMaterial({map: labels[type], transparent: true, depthWrite: false}));
      tag.scale.set(1.2, .225, 1); tag.position.y = .85; g.add(tag);
      g.position.set(x, 1.1, y); g.scale.setScalar(wasFinale ? .01 : 1); scene.add(g);
      boxes.push({type, x, y, g, vy: 2, t: 0});
    }
    function takeBox(b) {
      const s = SHELLS[b.type];
      const what = b.type === 'buck' ? 'HITS HARDER' : 'SPRAYS WIDER';   // task 170: say what the upgrade does
      if (shell.type !== b.type) { shell = {type: b.type, level: 1}; say && say(s.name + ' ★ · THE SHOTGUN ' + what, s.text, 2.6); }
      else if (shell.level < MAX_LEVEL) { shell.level++; say && say(s.name + ' ' + '★'.repeat(shell.level) + ' · ' + what + ' STILL', s.text, 2.6); }
      else { combat.ammo.present = (combat.ammo.present || 0) + 1; say && say(s.name + ' MAXED · +1 PRESENT', s.text, 2.2); }
      FX.spawn('giftwrap', {x: b.x, y: .3, z: b.y}, {radius: .9});
      sfx.checkpoint && sfx.checkpoint();
      resetGun(true);   // a box of shells: the tube is full again
      if (hasGun && current !== 'shotgun') { current = 'shotgun'; equip = .3; }
    }
    function updateBoxes(dt) {
      for (const g of Stealth.guards) if (g.shellDrop && !droppedBy.has(g.id) && Stealth.isDown(g) && !g.offstage) { droppedBy.add(g.id); dropBox(g.shellDrop, g.x, g.y); }
      for (const b of boxes) {
        b.t += dt; b.vy -= 12 * dt;
        let y = b.g.position.y + b.vy * dt;
        if (y <= 0) { y = 0; b.vy = Math.abs(b.vy) > 1 ? -b.vy * .35 : 0; }
        b.g.position.y = y;
        b.g.rotation.y += dt * 1.6;
        b.g.scale.setScalar(b.t < 1.2 ? Math.max(.01, popIn(b.t)) : 1);   // springs in: overshoots, then settles at its size
        if (b.t > .4 && Math.hypot(player.x - b.x, player.y - b.y) < .85) { b.taken = true; takeBox(b); }
      }
      for (let i = boxes.length - 1; i >= 0; i--) if (boxes[i].taken) { scene.remove(boxes[i].g); boxes.splice(i, 1); }
    }
    // Every way back (a death, a checkpoint): the shell's lost, the boxes on the deck go, and a merc who's up again can drop his again.
    // ---- milk and cookies (task 168): a silver tray, a glass of milk, three cookies; walk over it to heal
    const trays = [];
    const silver = new THREE.MeshStandardMaterial({color: 0xd8dde6, roughness: .25, metalness: .8});
    const milk = new THREE.MeshStandardMaterial({color: 0xfbfaf4, roughness: .4, emissive: 0x555550});
    const cookie = M(0xb07a3c), chip = M(0x3a2414);
    const trayTag = (() => {
      const cv = document.createElement('canvas'); cv.width = 256; cv.height = 48; const c = cv.getContext('2d');
      c.font = 'bold 28px monospace'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.lineWidth = 6; c.strokeStyle = '#000'; c.strokeText('MILK & COOKIES', 128, 24); c.fillStyle = '#fff3d6'; c.fillText('MILK & COOKIES', 128, 24);
      const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t; })();
    function freeSpot(x, y) {   // the tile's centre, or the nearest free deck within two tiles
      for (let r = 0; r <= 2; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        if (opts.world3d.canOccupy(x + dx + .5, y + dy + .5, .4)) return [x + dx + .5, y + dy + .5];
      }
      return null;
    }
    // Each entry of TRAYS.at is placed once, whenever it turns up (a Doom Room's tray can be added after the deck's)
    const placedTrays = new Set();
    function placeTrays() {
      for (const src of TRAYS.at) {
        if (placedTrays.has(src)) continue;
        placedTrays.add(src);
        const [tx, ty] = src, at = freeSpot(tx, ty); if (!at) continue;
        const g = new THREE.Group(); g.position.set(at[0], 0, at[1]); g.visible = false; scene.add(g);
        const spin = new THREE.Group(); spin.position.y = .55; g.add(spin);
        mesh(new THREE.CylinderGeometry(.34, .3, .04, 20), silver, 0, 0, 0, spin);
        mesh(new THREE.CylinderGeometry(.075, .065, .26, 12), milk, -.12, .15, -.04, spin);
        for (let k = 0; k < 3; k++) {
          const a = k * 2.1 + .6, c = mesh(new THREE.CylinderGeometry(.085, .085, .03, 12), cookie, Math.cos(a) * .17 + .05, .04 + k * .012, Math.sin(a) * .17, spin);
          for (let n = 0; n < 3; n++) mesh(new THREE.BoxGeometry(.025, .02, .025), chip, Math.cos(n * 2) * .04, .016, Math.sin(n * 2) * .04, c);
        }
        const tag = new THREE.Sprite(new THREE.SpriteMaterial({map: trayTag, transparent: true, depthWrite: false}));
        tag.scale.set(.75, .14, 1); tag.position.y = 1.05; g.add(tag);
        // a sprite halo, not a light: a new light recompiles every shader (see yacht.js)
        const glow = new THREE.Sprite(new THREE.SpriteMaterial({map: flashTex, color: 0xfff0c8, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true}));
        glow.scale.setScalar(1.3); glow.position.y = .6; g.add(glow);
        trays.push({x: at[0], y: at[1], src, g, spin, glow, taken: false, t: Math.random() * 6});
      }
    }
    function updateTrays(dt, health) {
      for (const t of trays) {
        if (t.taken) continue;
        t.t += dt; t.spin.rotation.y += dt * 1.2; t.spin.position.y = .55 + Math.sin(t.t * 2.4) * .06;
        t.glow.material.opacity = .45 + Math.sin(t.t * 3) * .2;
        if (dt <= 0 || Math.hypot(player.x - t.x, player.y - t.y) > TRAYS.reach) continue;   // reach: a tray against a wall (the Dock Manager's) fills the view before .8
        if (health >= 100) { if (!t.full) { t.full = true; say && say('HEALTH FULL · SAVE THE MILK FOR LATER', '#fff3d6', 1.4); } continue; }
        t.full = false; t.taken = true; t.g.visible = false;
        opts.heal && opts.heal(TRAYS.heal);
        FX.spawn('cookieheal', {x: player.x, y: 0, z: player.y}, {angle: player.angle});
        sfx.heal && sfx.heal(); faceGrin = 1.2;
        say && say('MILK & COOKIES · +' + TRAYS.heal + ' HEALTH', '#fff3d6', 2);
      }
      for (const t of trays) if (t.full && Math.hypot(player.x - t.x, player.y - t.y) > TRAYS.clear) t.full = false;
    }
    let bossImpactT = 0;
    function bossImpact() { bossImpactT = BOSS_IMPACT_TIME; }
    function clearBossImpact() { bossImpactT = 0; }
    function reset() {
      guideBox = null;   // task 238 (review)
      clearBossImpact();
      for (let i = projectiles.length - 1; i >= 0; i--) if (projectiles[i].crew) {
        scene.remove(projectiles[i].mesh); projectiles.splice(i, 1);
      }
      for (const mark of deckMarks.values()) for (const spot of mark.spots) spot.flash = 0;
      hitmarker = 0; hitCrit = false;
      resetCamShake(); shouts.length = 0; rings.length = 0;
      resetGun();
      hits.length = 0; pendingHits.length = 0;   // wave 2 lane D: no damage arcs carried over a death or a checkpoint
      for (const t of trays) t.taken = false;   // task 168: every tray's back after a death or a checkpoint
      shell = {type: 'buck', level: 1};
      for (const b of boxes) scene.remove(b.g);
      boxes.length = 0; droppedBy.clear();
      for (const g of Stealth.guards) if (g.shellDrop && Stealth.isDown(g)) droppedBy.add(g.id);
    }

    // ---- the shotgun's works (first person): the tube, the shells in the air, the sparkle, the reload
    const tubeEmpty = () => !overhead() && magShots <= 0;
    // A point on a part of the gun, into vmScale's space: straight up the parents' own matrices, so it is right this
    // frame whatever the camera's world matrix is doing.
    function toV(obj, v) { for (let o = obj; o && o !== vmScale; o = o.parent) { o.updateMatrix(); v.applyMatrix4(o.matrix); } return v; }
    // Soft dots in the arms' space: gold and mint sparkle (added light, falling) or a puff of smoke (drawn over, drifting).
    const softTex = (() => { const cv = document.createElement('canvas'); cv.width = cv.height = 32; const c = cv.getContext('2d');
      const gr = c.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.4, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = gr; c.fillRect(0, 0, 32, 32); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t; })();
    const sparks = [], sparkPool = [];
    function spark(at, vx, vy, vz, color, size, life, grow, smoke) {
      if (sparks.length >= 64) return;
      const q = sparkPool.pop() || {sprite: new THREE.Sprite(new THREE.SpriteMaterial({map: softTex, depthWrite: false, transparent: true})), v: new THREE.Vector3()};
      q.sprite.material.blending = smoke ? THREE.NormalBlending : THREE.AdditiveBlending; q.sprite.material.color.setHex(color);
      q.sprite.position.copy(at); q.v.set(vx, vy, vz); q.t = 0; q.life = life; q.size = size; q.grow = grow || 0; q.peak = smoke ? .5 : 1; q.fall = smoke ? 0 : 2.4;
      q.sprite.scale.setScalar(size); q.sprite.material.opacity = q.peak; vmScale.add(q.sprite); sparks.push(q);
    }
    const rnd = (a, b) => a + Math.random() * (b - a);
    function sparkle(at, n, colors, speed, size) {
      for (let i = 0; i < n; i++) spark(at, rnd(-speed, speed), rnd(.1, 1.2) * speed, rnd(-speed, speed) * .5, colors[i % colors.length], size * rnd(.7, 1.3), rnd(.22, .4), -.5);
    }
    // A spent shell out of the port: up and away to the right, tumbling, in the arms' space (gone in ~.55 s); the CHK;
    // and the casings on the deck. Once a shot, when the forend hits the back of its run.
    function ejectShell() {
      shotEjected = true; sfx.pumpBack && sfx.pumpBack();
      const q = shellPool.pop() || {mesh: shellMesh(GUN_SCALE * 1.3), v: new THREE.Vector3(), w: new THREE.Vector3()};
      toV(models.shotgunBody, q.mesh.position.copy(PORT)); q.mesh.rotation.set(rnd(0, 6), rnd(0, 6), rnd(0, 6));
      q.v.set(rnd(1.05, 1.5), rnd(1.5, 2), rnd(.15, .45)); q.w.set(rnd(-15, 15), rnd(-9, 9), rnd(-17, 17)); q.t = 0;
      vmScale.add(q.mesh); ejectedShells.push(q);
      cam.getWorldPosition(tmp); caneShells();
    }
    function updateShells(dt) {
      for (let i = ejectedShells.length - 1; i >= 0; i--) {
        const q = ejectedShells[i]; q.t += dt;
        if (q.t >= .55) { vmScale.remove(q.mesh); shellPool.push(q); ejectedShells.splice(i, 1); continue; }
        q.v.y -= 6.5 * dt; q.mesh.position.addScaledVector(q.v, dt);
        q.mesh.rotation.x += q.w.x * dt; q.mesh.rotation.y += q.w.y * dt; q.mesh.rotation.z += q.w.z * dt;
      }
      for (let i = sparks.length - 1; i >= 0; i--) {
        const q = sparks[i]; q.t += dt;
        if (q.t >= q.life) { vmScale.remove(q.sprite); sparkPool.push(q); sparks.splice(i, 1); continue; }
        const k = q.t / q.life;
        q.v.y -= q.fall * dt; q.sprite.position.addScaledVector(q.v, dt);
        q.sprite.scale.setScalar(q.size * (1 + q.grow * k)); q.sprite.material.opacity = q.peak * (1 - k) * (q.fall ? 1 : 1 - k);
      }
    }
    function clearShells() {
      for (const q of ejectedShells) { vmScale.remove(q.mesh); shellPool.push(q); }
      for (const q of sparks) { vmScale.remove(q.sprite); sparkPool.push(q); }
      ejectedShells.length = 0; sparks.length = 0;
    }
    // Reload beats use fractions of the full reload, so the poses and sounds share one clock.
    const LOAD = {at: [.17, .425, .68], reach: .11, seat: .16, reset: .24};
    const RACK = {clear: .075, flip: .85, back: .91, release: .925, home: .978};
    const TUBE_FULL_AT = LOAD.at[LOAD.at.length - 1] + LOAD.seat;
    function startReload() {
      reloadFree = cooldown; reloadFrom = {pump: gunPump, cant: gunCant, eject: !shotEjected}; reloadDid = {};
      reloading = true; reloadT = 0; shotHomed = true; cooldown = Math.max(cooldown, RELOAD_DUR);
    }
    function levelGun() { shotgunPivot.rotation.set(0, 0, 0); models.shotgun.position.copy(GUN_AT); models.reloadShell.visible = false; }
    // The cane, a present, the bat, a grenade or the overhead view can break off the reload.
    // Once the third shell seats, the tube counts as full. An empty tube resumes reloading on re-equip.
    function stopReload() {
      if (!reloading) return;
      if (reloadT >= TUBE_FULL_AT * RELOAD_DUR) magShots = MAG_SIZE;
      reloading = false; reloadT = 0; cooldown = Math.min(cooldown, .15); levelGun();
    }
    // A full tube, the gun level, nothing in the air. keepRack: leave a shot's pump in peace (a shell box picked up mid-rack).
    function resetGun(keepRack) {
      if (reloading) cooldown = Math.min(cooldown, .15);
      reloading = false; reloadT = 0; magShots = MAG_SIZE; glintOnce = false; levelGun(); clearShells();
      if (!keepRack) { shotEjected = shotHomed = true; gunPump = gunCant = 0; models.shotgunPump.position.z = models.shotgunBolt.position.z = 0; }
    }
    // For a test or a trailer: the reload now, whatever is in the tube (first person, shotgun out).
    function triggerReload() {
      if (!wasFinale || !hasGun || overhead() || reloading) return false;
      if (current !== 'shotgun') { current = 'shotgun'; equip = 1; }
      backT = 0; batT = Math.max(batT, BAT.time); lobT = Math.max(lobT, BAT.lob);
      shotEjected = false;   // the shell in the chamber goes, as the tenth would
      startReload();
      return true;
    }
    const smooth = k => { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k); };
    const cube = k => { k = Math.max(0, Math.min(1, k)); return k * k * k; };
    const outCube = k => 1 - cube(1 - k);
    const hold = {at: new THREE.Vector3(), rot: new THREE.Euler(), k: new THREE.Vector3(), grip: new THREE.Vector3(), free: new THREE.Vector3(), elbow: new THREE.Vector3(), inverse: new THREE.Quaternion(), n: new THREE.Vector3(), f: new THREE.Vector3(), v: new THREE.Vector3()};
    const REAR_HOLD = new THREE.Vector3(0, -.046, .014).sub(PIVOT);
    const GRIP = new THREE.Vector3().copy(R.hand.position).add(GUN_AT).addScaledVector(PIVOT, GUN_SCALE);   // the pivot, from the right arm's root
    const SHELL_POCKET = new THREE.Vector3(-.23, -.51, -.79);
    const LOAD_ELBOW = new THREE.Vector3(-.25, -.66, -.65);
    const SHELL_PINCH = new THREE.Vector3(.073, .041, -.039);   // from the left wrist to the thumb and forefinger
    function addPose(p, w) {
      if (!w) return;
      hold.at.x += p.at[0] * w; hold.at.y += p.at[1] * w; hold.at.z += p.at[2] * w;
      hold.rot.x += p.rot[0] * w; hold.rot.y += p.rot[1] * w; hold.rot.z += p.rot[2] * w;
    }
    // an arm's root put where its hand lands on `to` (vmScale's space), however the root is turned
    function handTo(a, to) { a.root.position.copy(hold.k.copy(a.hand.position).applyEuler(a.root.rotation)).multiplyScalar(-1).add(to); }
    // The shotgun in his hands this frame. t: seconds since its last shot (9: none to show).
    // A shot's moves are timed to its own fire rate (dur, never under .42 s, so the fastest gun still racks):
    //   0 to .22 dur     the blast: the kick back, the muzzle up
    //   .22 to .56 dur   canted in; the left hand yanks the forend back (the bolt with it): CHK, and the shell flies
    //   .56 to .88 dur   slammed home: -CHAK, and level on the crosshair again
    function holdGun(t, over) {
      const G = S.gun, T = reloadT / RELOAD_DUR, k = t / Math.max(.42, lastShotDur);
      let pump = 0, cant = 0, recoil = 0, load = 0, rack = 0, jolt = 0, dip = 0;
      let offPump = 0, lift = 0, press = 0, spin = 0, clearance = 0, feeding = false;
      if (reloading) {
        const level = smooth((T - TUBE_FULL_AT) / .045);
        load = smooth(T / LOAD.at[0]) * (1 - level);
        cant = reloadFrom.cant * (1 - smooth(T / .12));
        const close = smooth((T - RACK.clear) / (LOAD.at[0] - RACK.clear));
        offPump = close * (1 - smooth((T - RACK.home) / (1 - RACK.home)));

        // Clear the spent shell before feeding. The pump opens and closes with the flip.
        const clear = reloadFrom.eject ? smooth(T / RACK.clear) : 0;
        const initialPump = reloadFrom.pump + (1 - reloadFrom.pump) * clear;
        const flip = smooth((T - RACK.flip) / (RACK.home - RACK.flip));
        spin = -2 * Math.PI * flip;
        // Give the barrel room to turn in front of the camera. The wrist stays on the right.
        clearance = Math.sin(Math.PI * flip) ** 2;
        rack = smooth((T - RACK.flip) / (RACK.back - RACK.flip))
          * (1 - cube((T - RACK.release) / (RACK.home - RACK.release)));
        pump = initialPump * (1 - close) + rack;
        for (const at of LOAD.at) {
          const u = T - at, since = T - (at + LOAD.seat);
          if (u >= 0 && u < LOAD.reset) {
            lift = smooth(u / LOAD.reach) * (1 - smooth(since / (LOAD.reset - LOAD.seat)));
            press = smooth((u - LOAD.reach) / (LOAD.seat - LOAD.reach));
            feeding = since < 0;
          }
          if (since >= 0) jolt += smooth(since / .018) * Math.exp(-since * 19);
        }
        lift *= 1 - smooth((T - RACK.flip) / .025);
        const home = T - RACK.home;
        if (home >= 0) dip = Math.sin(Math.PI * smooth(home / (1 - RACK.home)));
      } else if (k < .22) recoil = Math.pow(1 - k / .22, 1.5);
      else if (k < .56) { const u = (k - .22) / .34; pump = outCube(u * 1.5); cant = smooth(u * 1.7); }
      else if (k < .88) { const u = (k - .56) / .32; pump = 1 - cube(u * 1.5); cant = 1 - smooth(u); }
      gunPump = pump; gunCant = cant;
      // All movement comes through the right wrist. The pump and bolt are the only sliding parts.
      hold.at.set(...G.rest.at); hold.rot.set(...G.rest.rot);
      addPose(G.kick, recoil); addPose(G.rack, cant); addPose(G.load, load);
      hold.at.z += Math.min(.1, kick * .9) + jolt * .023 + rack * .044 - clearance * .48;
      hold.at.y += jolt * .024 - rack * .037 - dip * .026;
      hold.rot.x += jolt * .05 - rack * .088 - dip * .045;
      shotgunPivot.rotation.x = spin;
      // Spin around the point inside the trigger hand, keeping the grip in his palm.
      models.shotgun.position.copy(GUN_AT)
        .addScaledVector(hold.v.copy(REAR_HOLD).applyEuler(shotgunPivot.rotation).sub(REAR_HOLD), -GUN_SCALE);
      R.root.rotation.copy(hold.rot); R.root.position.copy(hold.k.copy(GRIP).applyEuler(hold.rot)).multiplyScalar(-1).add(hold.at);
      models.shotgunPump.position.z = models.shotgunBolt.position.z = pump * G.travel;
      muzzle.visible = !reloading && t < .06; muzzle.material.rotation = Math.random() * 6;

      toV(models.shotgunPump, hold.grip.copy(FOREND));
      hold.elbow.copy(L.elbow).lerp(LOAD_ELBOW, offPump);
      models.reloadShell.visible = feeding;
      L.root.rotation.copy(hold.rot);
      if (offPump > 0) {
        L.root.rotation.set((.18 + hold.rot.x * lift) * offPump, hold.rot.y * lift, (.38 + .2 * lift) * offPump);
        hold.n.set(0, -1, 0).applyEuler(hold.rot); hold.f.set(0, 0, -1).applyEuler(hold.rot);
        // Bring the shell up under the gate, then thumb it forward and in. The wrist follows the same path.
        toV(models.shotgunBody, hold.v.copy(GATE))
          .addScaledVector(hold.n, .104 - press * .081).addScaledVector(hold.f, -.084 + press * .117)
          .sub(hold.k.copy(SHELL_PINCH).applyEuler(L.root.rotation));
        hold.free.copy(SHELL_POCKET).lerp(hold.v, lift);
        hold.free.y -= .085 * Math.sin(Math.PI * lift);
        hold.grip.lerp(hold.free, offPump);
        if (feeding) {
          models.reloadShell.position.copy(L.hand.position).add(SHELL_PINCH);
          hold.f.addScaledVector(hold.n, .32 * (1 - lift)).normalize().applyQuaternion(hold.inverse.copy(L.root.quaternion).invert());
          models.reloadShell.quaternion.setFromUnitVectors(UP, hold.f);
        }
      }
      handTo(L, hold.grip);
      if (over) return;
      // what happens once: the shell out and the pump home (a shot); the reload's beats
      if (!reloading) {
        if (fireKind !== 'shotgun') return;
        if (!shotEjected && k >= .41) ejectShell();
        if (!shotHomed && k >= .76) { shotHomed = true; sfx.pumpFwd && sfx.pumpFwd(); }
        return;
      }
      const once = (name, at) => T >= at && !reloadDid[name] && (reloadDid[name] = true);
      if (once('smoke', .05)) {   // peppermint smoke off the muzzle, a glint or two in it
        toV(models.shotgunBody, hold.v.copy(MUZZLE));
        for (let i = 0; i < 5; i++) spark(hold.v, rnd(-.12, .12), rnd(.2, .5), rnd(-.05, .05), i % 2 ? 0xe9fff2 : 0xffffff, rnd(.11, .17), rnd(.5, .8), 2.4, true);
        sparkle(hold.v, 3, [0x9dffd0, 0xffffff], .35, .05);
      }
      if (!shotEjected && T >= RACK.clear) ejectShell();
      for (let i = 0; i < LOAD.at.length; i++) if (once('shell' + i, LOAD.at[i] + LOAD.seat)) {
        sfx.shellLoad && sfx.shellLoad(i);
        sparkle(toV(models.shotgunBody, hold.v.copy(GATE)), 4, [0xffd86a, 0x9dffd0, 0xffffff], .45, .04);
      }
      if (once('back', RACK.back)) sfx.pumpBack && sfx.pumpBack();
      if (once('home', RACK.home)) { sfx.pumpFwd && sfx.pumpFwd(); glintClock = 0; glintOnce = true; faceGrin = .9; kick = Math.max(kick, .03); }
      if (T >= 1) { reloading = false; reloadT = 0; magShots = MAG_SIZE; levelGun(); }
    }

    // ---- per frame
    function update(dt, simDt, mode, health, camera) {
      guideBox = null;   // task 238 (review): draw() sets it again if the guide is drawn this frame
      const finale = mode === 'finale';
      if (finale && !wasFinale) {   // the elves' airdrop: presents and the shotgun, in hand (task 168: no crate to find)
        for (const [k, v] of Object.entries(S.restock)) combat.ammo[k] = k === 'present'
          ? Math.max(v, (combat.ammo.present || 0) + Math.max(0, v - 2))
          : Math.max(combat.ammo[k] || 0, v);
        hasGun = true; current = 'shotgun'; equip = 0; lastHealth = health;
        resetGun();
        placeTrays();
      }
      if (finale && placedTrays.size < TRAYS.at.length) placeTrays();   // one added mid-finale
      if (!finale && (wasFinale || hits.length || pendingHits.length)) { hits.length = 0; pendingHits.length = 0; }
      if (!finale && wasFinale) { resetGun(); resetCamShake(); shouts.length = 0; rings.length = 0; player.pitch = 0; if (document.pointerLockElement === canvas) document.exitPointerLock(); }
      wasFinale = finale; crate.visible = finale && !hasGun && !!crateAt;
      for (const t of trays) t.g.visible = finale && !t.taken;
      const over = finale && overhead();
      if (over && !wasOverhead && document.pointerLockElement === canvas) document.exitPointerLock();   // overhead aims with the cursor
      if (over && !wasOverhead) { stopReload(); clearShells(); shotEjected = shotHomed = true; wantFire = false; }   // from above there is no tube and no pump to work (and a button held through the change of view fires nothing)
      wasOverhead = over;
      vm.visible = finale && !over;
      handLight.intensity = !vm.visible || !cam.visible ? 0 : current === 'shotgun' ? S.gun.light.power : 1.2;
      updateDeckMarks(dt, finale);
      fxTouches(simDt, finale, health);
      if (!finale) { clearBossImpact(); return; }
      updateCrate(simDt); updateBoxes(simDt); updateTrays(simDt, health); updateTumbles(simDt);
      cooldown = Math.max(0, cooldown - simDt); batCool = Math.max(0, batCool - simDt); batT += simDt; lobT += simDt;
      if (wantFire && !throwClick()) fire(hasGun ? 'shotgun' : 'cane');   // task 170: the left button is always the shotgun (task 192: but for the chopper)
      if (backT > 0 && (backT -= simDt) <= 0 && hasGun && current !== 'shotgun') { current = 'shotgun'; equip = .5; }
      if (!has(current)) { current = hasGun ? 'shotgun' : 'cane'; equip = 0; }
      equip = Math.min(1, equip + dt * 4); fireT += simDt; kick = Math.max(0, kick - dt * .6);
      // the tube's empty and the last shot's kick is over (or the gun is just back in his hands after a swing): reload
      if (!over && hasGun && current === 'shotgun' && magShots <= 0 && !reloading && batT >= BAT.time && lobT >= BAT.lob
        && (fireKind === 'shotgun' ? fireT >= .18 : equip >= 1)) startReload();
      if (reloading) { if (over || current !== 'shotgun') stopReload(); else reloadT += simDt; }
      updateShells(simDt);
      hitmarker = Math.max(0, hitmarker - dt); faceOuch = Math.max(0, faceOuch - dt); faceGrin = Math.max(0, faceGrin - dt);
      hurt = Math.max(0, hurt - dt);
      if (health < lastHealth) {
        hurt = S.hurtFlash; faceOuch = .6;
        let src = pendingHits.length ? pendingHits[pendingHits.length - 1] : null;
        if (!over) {   // wave 2 lane D: an arc toward whoever did it (from above there's no crosshair to ring)
          if (pendingHits.length) for (const p of pendingHits) noteHit(p.x, p.y, p.src);
          else { const g = guessSource(); src = g; if (g) noteHit(g.x, g.y, g); else noteHit(); }
          hurtShake(src, lastHealth - health);   // the head knocked away from him
        }
      }
      pendingHits.length = 0;
      for (const h of hits) h.t += dt; for (let i = hits.length - 1; i >= 0; i--) if (hits[i].t >= hits[i].dur) hits.splice(i, 1);
      lastHealth = health;
      flashT = Math.max(0, flashT - dt); if (flashT <= 0) flash.intensity = 0; else flash.intensity *= .8;
      updateProjectiles(simDt);
      updateParticles(simDt);   // on game time: a hit-stop freezes the spray mid-air with everything else
      for (const w of words) w.t -= dt; for (let i = words.length - 1; i >= 0; i--) if (words[i].t <= 0) words.splice(i, 1);
      updateShouts(dt);
      stepSprings(dt);   // real time: the camera's springs settle through a hit-stop

      // the arms: equip from below, bob, sway with turning, and each weapon's fire move
      const turn = player.angle - lastAngle; lastAngle = player.angle;
      sway += (Math.atan2(Math.sin(turn), Math.cos(turn)) * S.sway - sway) * Math.min(1, dt * 8);
      if (player.moving) bobPhase += dt * S.bobRate * (player.running ? 1.4 : 1);
      const bob = player.moving ? 1 : 0;
      const rollK = player.roll ? player.roll.t / player.roll.time : 0, rollDrop = player.roll ? Math.sin(rollK * Math.PI) : 0;   // task 235: the arms drop out of frame mid-roll
      vm.position.set(Math.sin(bobPhase) * S.bob * .6 * bob - sway * .3, -.22 * (1 - easeOut(equip)) + Math.abs(Math.cos(bobPhase)) * S.bob * .5 * bob - rollDrop * .55 - (player.crouch ? .05 : 0), 0);
      vm.rotation.set(kick * 2.2 - rollDrop * .5, sway, 0);
      for (const k of ORDER) models[k].visible = k === current;
      models.gunBands.forEach((b, i) => { b.visible = i < gunLevel() - 1; });
      {   // wave 2 lane D: the golden sheen and the glint that runs down the barrel
        const lv = gunLevel(), up = Math.max(0, Math.min(4, lv - 1));
        brass.emissive.setHex(0xb07818); brass.emissiveIntensity = up ? (.12 + .1 * up) * (.85 + .15 * Math.sin(clock * 3 + 1)) : 0;
        if ((up || glintOnce) && current === 'shotgun') {
          glintClock -= dt;
          // a sweep lasts .38 s, from the receiver to the muzzle
          if (glintClock <= 0 && glintClock > -.38) {
            glint.visible = true; glint.position.z = GLINT.from + (GLINT.to - GLINT.from) * (-glintClock / .38);
            glint.material.opacity = Math.sin(Math.min(1, -glintClock / .38) * Math.PI) * (.55 + .12 * up); glint.scale.setScalar(.16 + .05 * up);
          } else { glint.visible = false; if (glintClock <= -.38) { glintOnce = false; glintClock = Math.max(.8, 3.2 - .55 * up) + Math.random() * .6; } }
        } else glint.visible = false;
      }
      L.root.position.copy(L.rest); R.root.position.copy(R.rest); R.root.rotation.set(0, 0, 0); L.root.rotation.set(0, 0, 0);
      L.root.visible = current === 'shotgun';
      const t = fireKind === current ? fireT : 9;
      if (current === 'shotgun') {   // the kick, the pump, the reload (holdGun); the bat and the throw go over the top
        holdGun(t, over);
        if (batT < BAT.time) {   // task 177: swung like a bat, wound back on the right, through to the left
          const k = batT / BAT.time, e = Math.sin(k * Math.PI), sweep = 1 - 2 * k;
          R.root.position.set(.12 + sweep * .33, -.3 + e * .1, -.5 - e * .12);
          R.root.rotation.set(.25 * e, .2 - sweep * 1.25, -.2 - 1.1 * e);
          L.root.visible = false; muzzle.visible = false;
        } else if (lobT < BAT.lob) {   // the left hand comes off the pump and throws
          const e = Math.sin(lobT / BAT.lob * Math.PI);
          L.root.rotation.set(-1.1 * e, 0, e * .5); handTo(L, hold.grip.add(hold.v.set(-e * .5, e * .32, e * .4)));
        }
      } else if (current === 'cane') {   // a big diagonal swing
        const k = t < .28 ? Math.sin(t / .28 * Math.PI) : 0;
        R.root.rotation.set(-k * .9, k * .8, -k * 1.4); R.root.position.set(.26 - k * .25, -.36 + k * .12, -.42 - k * .1);
      } else if (current === 'pistol') {
        R.root.position.set(.23, -.27, -.5 + kick * .3);
        R.root.rotation.set(kick, .14, -.07);
      } else if (current === 'present') {   // wind up and lob
        const k = t < .35 ? Math.sin(t / .35 * Math.PI) : 0;
        R.root.position.set(.24, -.36 + k * .25, -.42 - k * .2); R.root.rotation.set(-k * 1.2, 0, 0);
        models.present.visible = t > .35 && has('present');
      }
      reach(R, current !== 'shotgun'); if (L.root.visible) reach(L, false, hold.elbow);   // each sleeve, from wherever its hand is back to its elbow
      // the camera: a little bob, the kick, a shake when hit or near a blast
      if (camera) {
        camera.position.y += Math.abs(Math.sin(bobPhase)) * .035 * bob;
        camera.rotateX(kick * .6);
        applyCamShake(camera);
        if (camera === cam && bossImpactT > 0) {
          const k = bossImpactT / BOSS_IMPACT_TIME, beat = Math.sin(k * Math.PI) * k;
          camera.rotateX(.032 * beat);
          camera.rotateZ(.035 * beat * Math.cos((1 - k) * 12));
        }
        camera.updateMatrixWorld();
      }
      // Follow the final pose, including bob and shake.
      if (handLight.intensity) cam.localToWorld(handLight.position.set(...(current === 'shotgun' ? S.gun.light.at : HAND_LIGHT)));
      applyFov(camera === cam ? camShake.fovKick : 0);   // the FOV punch only on the first-person view; any other frame puts it back
      if (simDt > 0) bossImpactT = Math.max(0, bossImpactT - dt);
    }
    function updateParticles(dt) {
      if (dt <= 0) return;
      for (const q of particles) {
        q.t -= dt;
        const f = Math.exp(-q.drag * dt);
        q.vx *= f; q.vz *= f; q.vy = q.vy * (q.g < 0 ? f : 1) - q.g * dt;
        q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt;
        if (q.y < .02 && q.vy < 0) {   // the deck: a bounce, or it lies there
          q.y = .02;
          if (q.bounce > 0 && q.vy < -.6) { q.vy = -q.vy * q.bounce; q.vx *= .6; q.vz *= .6; } else { q.vy = 0; q.vx *= .3; q.vz *= .3; }
        }
      }
      for (let i = particles.length - 1; i >= 0; i--) if (particles[i].t <= 0) particles.splice(i, 1);
      for (const r of rings) r.t += dt;
      for (let i = rings.length - 1; i >= 0; i--) if (rings[i].t >= rings[i].life) rings.splice(i, 1);
    }
    function easeOut(k) { return 1 - (1 - k) * (1 - k); }

    // Task 141 (fx/finale.js), render only. Coal on the floor glints until it's
    // taken and sparkles as he takes it (if he's on it: a checkpoint restore that
    // puts pickups back or takes them away shows nothing); a cookie eaten in
    // the finale (one fewer, and he wasn't down) sends crumbs and milk up.
    function fxTouches(simDt, finale, health) {
      if (!coalSeen) coalSeen = new Set(combat.pickups.filter(s => s.taken).map(s => s.id));
      const near = s => Math.hypot(player.x - s.x - .5, player.y - s.y - .5) < 1.5;
      for (const s of combat.pickups) {
        if (s.type !== 'coal') continue;
        if (s.taken && !coalSeen.has(s.id) && near(s)) FX.spawn('coalsparkle', finale   // in front of him: on the camera's side (clear of the quip over his head); in first person, ahead
          ? {x: player.x + Math.cos(player.angle) * 1.2, y: 1.1, z: player.y + Math.sin(player.angle) * 1.2} : {x: player.x + camSide.x, y: 1.1, z: player.y + camSide.z});
        if (s.taken) coalSeen.add(s.id); else coalSeen.delete(s.id);
      }
      glintT -= simDt;
      if (glintT <= 0 && simDt > 0) {
        glintT = 1.3;
        for (const s of combat.pickups) if (s.type === 'coal' && !s.taken && Math.hypot(player.x - s.x, player.y - s.y) < 14)
          FX.spawn('coalsparkle', {x: s.x + .5, y: .34, z: s.y + .5}, {glint: true});
      }
      const cookies = combat.ammo.cookie || 0;
      if (finale && cookies === lastCookies - 1 && prevHealth > 0) FX.spawn('cookieheal', {x: player.x, y: 0, z: player.y}, {angle: player.angle});
      lastCookies = cookies; prevHealth = health;
    }

    // ---- input: keys come through combat.js's finaleKey hook; mouse here
    function key(code) {
      if (code === 'Digit4' && aimedCrew()) return fire('pistol');
      if (code.startsWith('Digit')) return false;   // task 170: no weapon switching; every weapon has its own button
      // Task 168: W A S D walk and strafe now (player.js), so they're swallowed here: no fists, no block, no coal.
      if (['KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(code)) return false;
      if (bossOn()) {   // task 177: Q bats, E or G throws a grenade (no cane, no presents: neither does anything to him)
        if (code === 'KeyQ') return bat();
        if (code === 'KeyE' || code === 'KeyG') return lobGrenade();
      }
      if (code === 'KeyQ') return fire('cane');
      if (code === 'KeyE') return fire('present');
      return undefined;   // not ours: combat.js carries on (X / F cookie)
    }
    // task 235: index.html's roll asks. Only the card-and-camera beats hold him now: there is no controls card to wait on.
    function busy() { return !!(opts.holding && opts.holding()); }
    // (index.html, videos.js and minimap.js still ask whether a controls card is up, and Enter / Space still try to close
    // one: there never is one, so `briefing` is always '' and this closes nothing)
    function dismissBriefing() { return false; }
    canvas.addEventListener('mousedown', e => {
      if (!wasFinale) return;
      if (opts.holding && opts.holding()) return;   // task 192: the card-and-camera beats take no clicks
      if (!overhead() && document.pointerLockElement !== canvas) { canvas.requestPointerLock && canvas.requestPointerLock(); return; }   // the first click grabs the mouse (first person only)
      if (e.button === 0 && !throwClick()) { wantFire = true; fire(hasGun ? 'shotgun' : 'cane'); }   // index.html handles the chopper's press/release
      if (e.button === 2) {
        if (opts.boss?.canMouseBat?.()) bat();
        else if (opts.roll) opts.roll();
      }
      if (e.button === 1 && bossOn()) { e.preventDefault(); lobGrenade(); }
    });
    window.addEventListener('mouseup', e => { if (e.button === 0) wantFire = false; });
    canvas.addEventListener('contextmenu', e => { e.preventDefault(); });
    window.addEventListener('mousemove', e => { if (wasFinale && document.pointerLockElement === canvas) {
      player.angle += e.movementX * S.sens;
      player.pitch = Math.max(-S.maxPitch, Math.min(S.maxPitch, (player.pitch || 0) - e.movementY * S.sens));
    } });

    // ---- the overlay: crosshair, hitmarker, words, damage, and the status bar
    const face = document.createElement('canvas'); face.width = face.height = 32; const fc = face.getContext('2d');
    function drawFace(health, t) {
      const c = fc; c.clearRect(0, 0, 32, 32);
      const tier = health > 80 ? 0 : health > 60 ? 1 : health > 40 ? 2 : health > 20 ? 3 : 4;
      const look = faceOuch > 0 || faceGrin > 0 ? 0 : [0, -1, 0, 1][Math.floor(t / 1.4) % 4];
      c.fillStyle = '#10182a'; c.fillRect(0, 0, 32, 32);
      c.fillStyle = '#e8b896'; c.fillRect(8, 9, 16, 12);                               // face
      c.fillStyle = tier >= 3 ? '#a81c28' : '#c8202e'; c.fillRect(7 + (tier >= 3 ? 1 : 0), 2, 18, 5);   // hat
      c.fillStyle = '#c8202e'; c.fillRect(20, 1, 6, 3); c.fillStyle = '#f4efe4'; c.fillRect(25, 0, 3, 3);   // tip and bobble
      c.fillStyle = '#f4efe4'; c.fillRect(6, 7, 20, 3);                                // trim
      c.fillStyle = '#f4efe4'; c.fillRect(6, 19, 20, 11); c.fillRect(8, 17, 16, 3);   // beard
      c.fillRect(9, 16, 6, 2); c.fillRect(17, 16, 6, 2);                               // moustache
      c.fillStyle = '#e29a9a'; c.fillRect(9, 14, 3, 2); c.fillRect(20, 14, 3, 2);      // rosy cheeks
      // eyes (a black eye per bad tier)
      for (const [x, i] of [[11, 0], [18, 1]]) {
        if (tier >= 2 + i) { c.fillStyle = '#6a3a7a'; c.fillRect(x - 1, 10, 5, 4); }
        c.fillStyle = '#fff'; c.fillRect(x, 11, 3, faceOuch > 0 ? 1 : 2);
        c.fillStyle = '#111'; c.fillRect(x + 1 + look, 11, 1, faceOuch > 0 ? 1 : 2);
      }
      c.fillStyle = '#5a3a2a'; c.fillRect(10, 9, 4, 1); c.fillRect(18, 9, 4, 1);    // brows
      c.fillStyle = '#7a1c1c';                                                          // mouth
      if (faceGrin > 0) { c.fillRect(12, 18, 8, 2); c.fillStyle = '#fff'; c.fillRect(13, 18, 6, 1); }
      else if (faceOuch > 0 || tier >= 4) c.fillRect(14, 18, 4, 2); else c.fillRect(13, 18, 6, 1);
      if (tier >= 1) { c.fillStyle = '#e8d4a8'; c.fillRect(21, 12, 3, 1); c.fillRect(22, 11, 1, 3); }   // a sticking plaster
    }
    let clock = 0;
    // The shotgun cell's header. First person: the ten-shot tube (or RELOADING!, lit) in the header, so POWER ★ and the
    // ornament pips under it keep their room. From above there is no tube: the name and the level, as it was.
    function gunHeader() {
      const lv = gunLevel();
      if (overhead()) return lv > 1 ? 'SHOTGUN · GUN LV ' + lv : 'SHOTGUN';
      if (reloading) return 'RELOADING!';
      return (lv > 1 ? 'GUN LV ' + lv : 'SHOTGUN') + ' · ' + Math.max(0, magShots) + '/' + MAG_SIZE;
    }
    // Wave 2 lane D: a crimson arc round the crosshair toward the attacker (top = ahead, right = his right, bottom = behind),
    // pulsing and fading over .75 s; a hit with no source gets a soft pulse at the screen edge instead.
    function drawHitArcs(ctx, w, h, cx, cy) {
      if (!hits.length) return;
      const R = Math.max(54, Math.min(w, h) * .17);
      ctx.save(); ctx.lineCap = 'round';
      for (const q of hits) {
        const k = Math.min(1, q.t / q.dur), fade = Math.pow(1 - k, 1.3), pulse = .78 + .22 * Math.sin(q.t * 34);
        if (q.bearing == null) {
          const g = ctx.createRadialGradient(cx, cy, h * .32, cx, cy, h * .82);
          g.addColorStop(0, 'rgba(190,10,30,0)'); g.addColorStop(1, `rgba(190,10,30,${.42 * fade * pulse})`);
          ctx.fillStyle = g; ctx.fillRect(0, 0, w, h); continue;
        }
        if (q.src && !Stealth.isDown(q.src) && q.src.x != null) q.bearing = Math.atan2(q.src.y - player.y, q.src.x - player.x);
        q.angle = relBearing(q.bearing);
        const a = -Math.PI / 2 + q.angle, r = R * (1 + .08 * k), half = .42 - .1 * k;   // it drifts out and narrows as it goes
        ctx.globalAlpha = Math.min(1, fade * pulse * 1.15);
        for (const [lw, col] of [[9, 'rgba(20,0,4,.85)'], [5, '#d3142c']]) {   // dark edge under crimson: crisp on any floor
          ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.beginPath(); ctx.arc(cx, cy, r, a - half, a + half); ctx.stroke();
        }
        ctx.fillStyle = '#ff3a4e'; ctx.strokeStyle = 'rgba(20,0,4,.85)'; ctx.lineWidth = 2;   // the chevron's tip, out at the middle of the arc
        ctx.save(); ctx.translate(cx + Math.cos(a) * (r + 9), cy + Math.sin(a) * (r + 9)); ctx.rotate(a + Math.PI / 2);
        ctx.beginPath(); ctx.moveTo(0, -7); ctx.lineTo(8, 5); ctx.lineTo(0, 1.5); ctx.lineTo(-8, 5); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
      }
      ctx.restore();
    }
    // Called only by the Dock Manager encounter, including in clean HUD mode.
    const bossScreen = new THREE.Vector3();
    function drawBossMood(ctx, w, h, camera, guard) {
      const impact = bossImpactT / BOSS_IMPACT_TIME;
      const morph = Math.max(0, guard.fpAnim.morph);
      const edge = ctx.createRadialGradient(w / 2, h * .44, h * .2, w / 2, h * .44, Math.hypot(w / 2, h * .46));
      edge.addColorStop(0, 'rgba(18,5,24,0)');
      edge.addColorStop(.6, 'rgba(18,5,24,.18)');
      edge.addColorStop(1, 'rgba(12,3,16,.56)');
      ctx.save();
      ctx.fillStyle = edge;
      ctx.fillRect(0, 0, w, h);
      if (camera && (morph > 0 || impact > 0)) {
        bossScreen.set(guard.x, 1.05 * guard.fpAnim.scale, guard.y).project(camera);
        if (bossScreen.z > -1 && bossScreen.z < 1 && Math.abs(bossScreen.x) < 1.25) {
          const x = (bossScreen.x + 1) * w / 2, y = (1 - bossScreen.y) * h / 2;
          const flare = ctx.createRadialGradient(x, y, 0, x, y, h * (.28 + .26 * (1 - impact)));
          flare.addColorStop(0, `rgba(255,121,66,${.15 * morph ** 2 + .34 * impact ** 3})`);
          flare.addColorStop(1, 'rgba(255,60,40,0)');
          ctx.fillStyle = flare;
          ctx.fillRect(0, 0, w, h);
        }
      }
      ctx.restore();
    }
    // The projected bits (particle() above) and the rings of light, sized by how far off they are.
    const camPos = new THREE.Vector3();
    function drawParticles(ctx, w, h, camera, proj) {
      if (!particles.length && !rings.length) return;
      const persp = !!camera.isPerspectiveCamera;
      const focal = persp ? h / (2 * Math.tan(camera.fov * Math.PI / 360)) : h * (camera.zoom || 1) / Math.max(1e-3, (camera.top - camera.bottom) || 1);
      camPos.setFromMatrixPosition(camera.matrixWorld);
      const pxOf = (size, x, y, z) => size * (persp ? focal / Math.max(.25, Math.hypot(x - camPos.x, y - camPos.y, z - camPos.z)) : focal);
      ctx.save(); ctx.lineCap = 'round';
      for (const q of particles) {
        const p = proj(q.x, q.y, q.z); if (!p.ok) continue;
        const px = Math.max(1, Math.min(48, pxOf(q.size, q.x, q.y, q.z))), life = Math.max(0, q.t / q.life), a = Math.min(1, life * 2);
        ctx.fillStyle = ctx.strokeStyle = q.c;
        if (q.kind === 'spark') {   // a streak back along its flight
          const tl = proj(q.x - q.vx * .035, q.y - q.vy * .035, q.z - q.vz * .035);
          ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = a; ctx.lineWidth = Math.max(1, px * .7);
          ctx.beginPath(); ctx.moveTo(tl.ok ? tl.x : p.x, tl.ok ? tl.y : p.y); ctx.lineTo(p.x + .01, p.y); ctx.stroke();
        } else if (q.kind === 'ember') {
          ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = a * (.75 + .25 * Math.sin(q.t * 40));
          ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(1, px * .6), 0, Math.PI * 2); ctx.fill();
        } else if (q.kind === 'smoke') {   // grows and thins as it rises
          ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = .34 * Math.min(1, life * 2) * Math.min(1, (1 - life) * 6 + .2);
          ctx.beginPath(); ctx.arc(p.x, p.y, px * (1 + (1 - life) * 1.6), 0, Math.PI * 2); ctx.fill();
        } else {
          ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = a;
          ctx.fillRect(p.x - px / 2, p.y - px / 2, px, px);
        }
      }
      ctx.globalCompositeOperation = 'lighter';
      for (const r of rings) {
        const p = proj(r.x, r.y, r.z); if (!p.ok) continue;
        const k = Math.min(1, r.t / r.life), rad = Math.min(w, pxOf(r.r * (.25 + .9 * outCube(k)), r.x, r.y, r.z)), squash = r.y < .7 ? .45 : 1;
        if (k < .35) {   // the flash at its heart, first
          const gr = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, Math.max(2, rad));
          gr.addColorStop(0, r.color); gr.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.globalAlpha = .55 * (1 - k / .35); ctx.fillStyle = gr;
          ctx.beginPath(); ctx.ellipse(p.x, p.y, Math.max(2, rad), Math.max(2, rad * squash), 0, 0, Math.PI * 2); ctx.fill();
        }
        ctx.globalAlpha = (1 - k) * .9; ctx.strokeStyle = r.color; ctx.lineWidth = Math.max(1.5, 1 + rad * .1 * (1 - k));
        ctx.beginPath(); ctx.ellipse(p.x, p.y, Math.max(1, rad), Math.max(1, rad * squash), 0, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.restore();
    }
    // The shouts: a dark outlined pill with comic lettering over the guard who yelled, springing in, kept on screen,
    // above the status bar, off each other and clear of the crosshair.
    function drawShouts(ctx, w, h, top, fs, cx, cy, proj) {
      if (!shouts.length) return;
      const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
      const placed = [], clearR = Math.max(60, Math.min(w, h) * .09);
      ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
      for (const s of shouts) {
        const g = s.guard, duck = clamp(g.fpDuck || 0, 0, 1);
        const head = (g.fpAnim ? 2.6 * (g.fpAnim.scale || 1) : 1.96 * (1 - .38 * duck)) + .42;
        const p = proj(g.x, head + Math.min(.15, s.t * .12), g.y); if (!p.ok) continue;
        const sc = Math.max(.05, popIn(s.t * 1.1)), fade = clamp((s.dur - s.t) / .25, 0, 1);
        const size = Math.max(8, Math.floor(Math.max(14, fs * .95) * sc));
        ctx.font = `900 ${size}px Impact, "Arial Black", "Segoe UI Black", sans-serif`;
        const pw = ctx.measureText(s.text).width + size * 1.1, ph = size * 1.55;
        let x = clamp(p.x, pw / 2 + 6, w - pw / 2 - 6), y = clamp(p.y - ph / 2, ph / 2 + 6, top - ph / 2 - 6);
        if (Math.abs(x - cx) < pw / 2 + clearR * .5 && Math.abs(y - cy) < ph / 2 + clearR) y = cy - clearR - ph / 2;
        for (const o of placed) if (Math.abs(x - o.x) < (pw + o.w) / 2 && Math.abs(y - o.y) < (ph + o.h) / 2) y = o.y - (ph + o.h) / 2 - 4;
        y = Math.max(ph / 2 + 6, y);
        placed.push({x, y, w: pw, h: ph});
        ctx.globalAlpha = fade;
        // the tail: from under the pill toward his head, short
        const tx = p.x - x, ty = p.y - (y + ph / 2), tl = Math.hypot(tx, ty);
        if (tl > 2) {
          const k = Math.min(1, size * .8 / tl), ex = x + tx * k, ey = y + ph / 2 + ty * k;
          ctx.fillStyle = 'rgba(12,8,14,.88)'; ctx.strokeStyle = '#000'; ctx.lineWidth = Math.max(2, size * .12);
          ctx.beginPath(); ctx.moveTo(x - size * .32, y + ph / 2 - 2); ctx.lineTo(ex, ey); ctx.lineTo(x + size * .32, y + ph / 2 - 2); ctx.closePath(); ctx.stroke(); ctx.fill();
        }
        ctx.save(); ctx.translate(x, y); ctx.rotate(-.04 + Math.sin(s.t * 9) * .05 * Math.exp(-s.t * 3));
        const r = ph / 2;
        ctx.beginPath(); ctx.moveTo(-pw / 2 + r, -r); ctx.lineTo(pw / 2 - r, -r); ctx.arc(pw / 2 - r, 0, r, -Math.PI / 2, Math.PI / 2);
        ctx.lineTo(-pw / 2 + r, r); ctx.arc(-pw / 2 + r, 0, r, Math.PI / 2, Math.PI * 1.5); ctx.closePath();
        ctx.fillStyle = 'rgba(12,8,14,.88)'; ctx.fill();
        ctx.strokeStyle = '#000'; ctx.lineWidth = Math.max(2.5, size * .16); ctx.stroke();
        ctx.strokeStyle = s.color; ctx.lineWidth = Math.max(1.5, size * .07); ctx.stroke();
        ctx.strokeStyle = '#000'; ctx.lineWidth = Math.max(3, size * .2); ctx.strokeText(s.text, 0, size * .04);
        ctx.fillStyle = s.color; ctx.fillText(s.text, 0, size * .04);
        ctx.restore();
      }
      ctx.restore();
    }
    function draw(ctx, w, h, camera, health) {
      clock += 1 / 60;
      const over = overhead();   // task 177: from above there's no status bar, crosshair or strip (boss.js draws that fight's HUD)
      const fs = Math.max(12, Math.floor(h / 28)), barH = over ? 0 : Math.round(h * .16), top = h - barH;
      // damage: red edges
      if (hurt > 0) {
        const g = ctx.createRadialGradient(w / 2, h / 2, h * .3, w / 2, h / 2, h * .85);
        g.addColorStop(0, 'rgba(200,0,0,0)'); g.addColorStop(1, `rgba(200,0,0,${hurt / S.hurtFlash * .55})`);
        ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      }
      if (health <= 25) { ctx.fillStyle = `rgba(160,0,0,${.12 + .08 * Math.sin(clock * 8)})`; ctx.fillRect(0, 0, w, top); }
      // particles and words, projected
      const v = new THREE.Vector3();
      const proj = (x, y, z) => { v.set(x, y, z).project(camera); return {x: (v.x + 1) / 2 * w, y: (1 - v.y) / 2 * h, ok: v.z < 1}; };
      drawParticles(ctx, w, h, camera, proj);
      ctx.globalAlpha = 1; ctx.textAlign = 'center';
      for (const q of words) { const p = proj(q.x, q.y + (.8 - q.t) * .6, q.z); if (!p.ok) continue;
        const age = (q.life || .8) - q.t, sc = Math.max(.2, popIn(age * 1.15)) * (q.big ? 1.25 : 1);   // springs in, overshoots, settles
        ctx.font = `bold ${Math.floor(fs * 1.1 * sc)}px monospace`; ctx.globalAlpha = Math.min(1, q.t * 3);
        if (q.big) { ctx.lineWidth = Math.max(3, fs * .22); ctx.strokeStyle = '#000'; ctx.lineJoin = 'round'; ctx.strokeText(q.text, p.x, p.y); }
        ctx.fillStyle = '#000'; ctx.fillText(q.text, p.x + 2, p.y + 2); ctx.fillStyle = q.color; ctx.fillText(q.text, p.x, p.y); }
      ctx.globalAlpha = 1;
      if (over) { drawGuide(ctx, w, h, top, fs, camera); ctx.textAlign = 'left'; return; }
      // crosshair: opens up on the shot, and springs back
      const cx = w / 2, cy = aimedCrew() ? h / 2 : top / 2 + h * .02, gap = (4 + Math.min(10, kick * 80)) * (fireT < .6 ? bounce(fireT, .3) : 1);
      ctx.strokeStyle = '#f5e8c8'; ctx.lineWidth = 2; ctx.beginPath();
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { ctx.moveTo(cx + dx * gap, cy + dy * gap); ctx.lineTo(cx + dx * (gap + 7), cy + dy * (gap + 7)); }
      ctx.stroke();
      if (hitmarker > 0) {   // pops big and springs to size; a crit or a K.O. a size up
        const hs = bounce(S.hitmarker - hitmarker) * (hitCrit || hitKO ? 1.2 : 1), a = 6 * hs, b = 12 * hs;
        ctx.strokeStyle = hitCrit ? '#ffd45e' : hitKO ? '#ff4a3a' : '#fff'; ctx.lineWidth = 2.5; ctx.beginPath();
        for (const [dx, dy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { ctx.moveTo(cx + dx * a, cy + dy * a); ctx.lineTo(cx + dx * b, cy + dy * b); }
        ctx.stroke();
      }
      drawShouts(ctx, w, h, top, fs, cx, cy, proj);
      drawHitArcs(ctx, w, h, cx, cy);
      // the status bar (Wolfenstein's, Santa's)
      const g = ctx.createLinearGradient(0, top, 0, h); g.addColorStop(0, '#2b3d63'); g.addColorStop(1, '#16213a');
      ctx.fillStyle = g; ctx.fillRect(0, top, w, barH);
      ctx.fillStyle = '#5d79ad'; ctx.fillRect(0, top, w, 2); ctx.fillStyle = '#0b1220'; ctx.fillRect(0, h - 2, w, 2);
      // (the labels a size up and brighter: they were hard to read in a small window. valueY: the shotgun's cell lifts
      // its value when the ornament pips are under it)
      const cell = (x, cw, label, value, color = '#f2e6c4', valueY = top + barH * .78, labelColor = '#c9d6ee') => {
        ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(x + 3, top + 5, cw - 6, barH - 10);
        ctx.fillStyle = labelColor; ctx.font = `bold ${Math.floor(fs * .62)}px monospace`; ctx.fillText(label, x + cw / 2, top + fs * .9, cw - 10);
        ctx.fillStyle = color; ctx.font = `bold ${Math.floor(fs * 1.3)}px monospace`; ctx.fillText(value, x + cw / 2, valueY, cw - 10);
      };
      const W5 = w / 7, ammoKey = WEAPONS[current].ammo;
      cell(0, W5, 'FLOOR', '1');
      cell(W5, W5, 'SCORE', String(combat.stats.score));
      cell(W5 * 2, W5, 'COOKIES', String(combat.ammo.cookie || 0));
      drawFace(health, clock);
      ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(W5 * 3 + 3, top + 5, W5 - 6, barH - 10);
      ctx.imageSmoothingEnabled = false; const fsz = barH - 14;
      // task 180: Luke's health portrait (hud.js) when it's loaded, else the drawn face
      if (!(window.Port3D && Port3D.hud && Port3D.hud.drawPortrait(ctx, W5 * 3.5 - fsz / 2, top + 7, fsz, fsz))) ctx.drawImage(face, W5 * 3.5 - fsz / 2, top + 7, fsz, fsz);
      ctx.imageSmoothingEnabled = true;
      cell(W5 * 4, W5, 'HEALTH', Math.max(0, Math.round(health)) + '%', health <= 25 ? '#ff6a5a' : '#f2e6c4');
      // task 170: the shotgun never runs out, so these two say what does (presents) and what it's powered up to
      const bh = opts.boss && opts.boss.hud && opts.boss.hud();   // task 177: grenades, not presents, while the Yachtmaster's up
      if (bh) cell(W5 * 5, W5, padOn() ? 'GRENADES (RB)' : 'GRENADES (E)', String(bh.grenades), bh.grenades ? '#b8ff9a' : '#ff6a5a');
      else cell(W5 * 5, W5, padOn() ? 'PRESENTS (RB)' : 'PRESENTS (E)', String(combat.ammo.present || 0), (combat.ammo.present || 0) ? '#f2e6c4' : '#ff6a5a');
      if (current === 'pistol') cell(W5 * 6, W5, 'SILENCED .22 (4)', String(combat.ammo.pistol || 0));
      else cell(W5 * 6, W5, gunHeader(), shellLabel(), SHELLS[shell.type].text, gunLevel() > 1 ? top + barH * .70 : undefined, reloading ? '#ffe08a' : undefined);
      if (current !== 'pistol' && gunLevel() > 1) {   // wave 2 lane D: a golden ornament pip for each gun level, a glint running along them (under the shell's name, clear of it)
        const lv = gunLevel(), pr = Math.max(2.5, barH * .045), gapX = pr * 3, x0 = W5 * 6 + W5 / 2 - gapX * 2, py = top + barH - Math.max(5, fs * .42);
        for (let i = 0; i < 5; i++) {
          const px = x0 + i * gapX, on = i < lv, sh = on ? Math.max(0, Math.sin(clock * 5 - i * 1.1)) : 0;
          ctx.fillStyle = on ? '#f0c050' : 'rgba(255,255,255,.14)'; ctx.beginPath(); ctx.arc(px, py, pr, 0, Math.PI * 2); ctx.fill();
          if (on) { ctx.fillStyle = `rgba(255,248,210,${.25 + .6 * sh})`; ctx.beginPath(); ctx.arc(px - pr * .3, py - pr * .3, pr * .38, 0, Math.PI * 2); ctx.fill(); }
          ctx.strokeStyle = on ? '#8a5a10' : 'rgba(0,0,0,.4)'; ctx.lineWidth = 1; ctx.stroke();
        }
      }
      drawGuide(ctx, w, h, top, fs, camera);
      ctx.textAlign = 'left';
    }
    // Task 170: where to go now (index.html's guide). All of it is a gold chevron, top centre, that turns toward the
    // target, with a label of two or three words beside it (FIGHT 1/3, BAT THEM BACK). A target with no words is the
    // chevron alone; words with no target are the label alone. No sentences: whoever writes a guide may still send one
    // (index.html, doomrooms.js, part3.js), and guideLabel() keeps its first clause.
    // The health bar and its portrait, the minimap, the floor's name and the phase are in the page (CSS px), not on this
    // canvas: from above the chevron sits under the health bar (first person has none: it stays at the top), on its own
    // side of whatever is beside it. It is sized in CSS px too (GUIDE): as small in a large window as in a small one.
    const gv = new THREE.Vector3();
    const hudBoxes = canvas => (window.PortHud && PortHud.domBoxes ? PortHud.domBoxes(canvas) : {});
    const cssPx = canvas => { const shown = Math.min(innerWidth, innerHeight * 16 / 9); return shown > 0 ? Math.max(.5, canvas.width / shown) : 1; };
    // "FIGHT 1 OF 3 · 5 LEFT" -> "FIGHT 1/3"; "DECK CLEAR · GO NORTH TO FIGHT 2 OF 3" -> "DECK CLEAR"
    function guideLabel(text) {
      if (!text) return '';
      const clause = String(text).split(' · ')[0].replace(/(\d+) OF (\d+)/g, '$1/$2').trim();
      return clause.split(/\s+/).slice(0, GUIDE.words).join(' ');
    }
    function drawGuide(ctx, w, h, top, fs, camera) {
      const g = guide && guide();
      guideBox = null;
      if (!g) return;
      const label = guideLabel(g.text);
      if (!g.target && !label) return;
      const u = cssPx(ctx.canvas), ln = Math.ceil(u), bh = Math.round(GUIDE.h * u), r = bh / 2, dom = hudBoxes(ctx.canvas);
      ctx.save();
      ctx.font = `bold ${Math.round(GUIDE.type * u)}px monospace`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      const arrowW = g.target ? bh : Math.round(8 * u), textW = label ? Math.ceil(ctx.measureText(label).width) + Math.round((g.target ? 9 : 8) * u) : 0, bw = arrowW + textW;
      const y = Math.round(Math.max(8 * u, dom.hp ? dom.hp.y + dom.hp.h + GUIDE.under * u : 0));
      let minX = 6 * u, maxX = w - 6 * u;
      for (const b of [dom.minimap, dom.title, dom.state]) {   // beside its line: it keeps to its own side
        if (!b || b.y >= y + bh || b.y + b.h <= y) continue;
        if (b.x + b.w / 2 > w / 2) maxX = Math.min(maxX, b.x - 6 * u); else minX = Math.max(minX, b.x + b.w + 6 * u);
      }
      const hi = maxX - bw, bx = Math.round(minX <= hi ? Math.max(minX, Math.min(hi, w / 2 - bw / 2)) : (minX + maxX) / 2 - bw / 2);   // centred, unless something beside it is in the way
      ctx.beginPath(); ctx.moveTo(bx + r, y); ctx.lineTo(bx + bw - r, y); ctx.arc(bx + bw - r, y + r, r, -Math.PI / 2, Math.PI / 2);
      ctx.lineTo(bx + r, y + bh); ctx.arc(bx + r, y + r, r, Math.PI / 2, Math.PI * 1.5); ctx.closePath();
      ctx.fillStyle = 'rgba(6,10,20,.72)'; ctx.fill();
      guideBox = {x: bx, y, w: bw, h: bh};
      if (label) {
        const tx = bx + arrowW, ty = y + r + ln * .5;
        ctx.fillStyle = '#000'; ctx.fillText(label, tx + ln, ty + ln); ctx.fillStyle = g.color || '#ffe08a'; ctx.fillText(label, tx, ty);
      }
      if (!g.target) { ctx.restore(); return; }
      const bearing = Math.atan2(g.target.y - player.y, g.target.x - player.x);
      let rel = Math.atan2(Math.sin(bearing - player.angle), Math.cos(bearing - player.angle));
      if (overhead()) {   // from above the chevron points the way it is on screen
        gv.set(player.x, 0, player.y).project(camera); const ax0 = gv.x, ay0 = gv.y;
        gv.set(g.target.x, 0, g.target.y).project(camera); rel = Math.atan2((gv.x - ax0) * w, (gv.y - ay0) * h);
      }
      const s = bh * .36;
      ctx.translate(bx + r, y + r); ctx.rotate(rel);   // pointing up = straight ahead
      ctx.fillStyle = '#ffd24a'; ctx.strokeStyle = '#000'; ctx.lineWidth = ln; ctx.lineJoin = 'miter'; ctx.beginPath();
      ctx.moveTo(0, -s); ctx.lineTo(s * .82, s * .7); ctx.lineTo(0, s * .22); ctx.lineTo(-s * .82, s * .7); ctx.closePath(); ctx.stroke(); ctx.fill();
      ctx.restore();
      if (bossOn()) return;   // the Yachtmaster and his chopper carry their own bars (boss.js): nothing more over them
      gv.set(g.target.x, g.target.h || 2.3, g.target.y).project(camera);   // h: something in the air
      const sx = (gv.x + 1) / 2 * w, sy = (1 - gv.y) / 2 * h;
      if (gv.z < 1 && Math.abs(gv.x) < .95 && sy > y + bh + 16 * u && sy < top - 6 * u) {   // in view: a small chevron over it, nothing written
        const bob = Math.sin(clock * 5) * 2 * u, c = 5 * u;
        ctx.fillStyle = '#ffd24a'; ctx.strokeStyle = '#000'; ctx.lineWidth = ln; ctx.beginPath();
        ctx.moveTo(sx - c, sy - c * 1.9 + bob); ctx.lineTo(sx + c, sy - c * 1.9 + bob); ctx.lineTo(sx, sy - c * .5 + bob); ctx.closePath(); ctx.stroke(); ctx.fill();
      }
    }

    return {update, draw, key, fire, select, reset, dismissBriefing, noteHit, bossImpact, clearBossImpact, drawBossMood, get hits() { return hits; }, busy, setGuide, bat, lobGrenade, dropBox, BAT, get batting() { return batT < BAT.time; }, get guide() { return guide && guide(); }, get guideBox() { return guideBox; }, get briefing() { return ''; }, guideLabel, get trays() { return trays; }, TRAYS, heal: n => opts.heal && opts.heal(n), shellStats, get gunLevel() { return gunLevel(); }, get shell() { return {...shell}; }, get boxes() { return boxes; }, SHELLS, get hasGun() { return hasGun; }, get crateAt() { return crateAt; }, get current() { return current; }, get projectiles() { return projectiles; }, WEAPONS, FEEDBACK, settings: S,
      // (read only, for a test or another lane: the shouts on screen, the camera's springs, the HUD's bits and rings, the shotgun's aim)
      get shouts() { return shouts.map(s => ({guard: s.guard, text: s.text, kind: s.kind, color: s.color, t: s.t, dur: s.dur})); },
      get camShake() { return {...camShake}; }, get particles() { return particles.length; }, get rings() { return rings.length; }, aimedCrew,
      MAG_SIZE, RELOAD_DUR, get magShots() { return magShots; }, get reloading() { return reloading; }, get reloadT() { return reloadT; }, triggerReload, get ejectedShells() { return ejectedShells; },
      // (for a proof shot or a test: the gun's group, its pivot and its moving parts)
      gun: {get group() { return models.shotgun; }, get pivot() { return shotgunPivot; }, get body() { return models.shotgunBody; }, get pump() { return models.shotgunPump; }, get bolt() { return models.shotgunBolt; }, get reloadShell() { return models.reloadShell; }, MUZZLE}};
  }
  return {create, GUN};   // GUN: the real per-level boost, read only
}());
