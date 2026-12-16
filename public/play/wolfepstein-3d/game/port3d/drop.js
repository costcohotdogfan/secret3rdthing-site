// The Drop (task 123): after the HALO video, Santa freefalls over the island in
// the 3D world. Arrows steer, the compound's searchlights sweep the sky (stay
// out of them), holly wreaths pay out supplies as he flies through, and Space pulls the
// chute against an altimeter. He comes in through the Customs Shed's skylight
// into room 1 and the camera hands over to the normal view. No way to fail; a
// perfect drop (chute in the green, never spotted) earns a 1UP cookie. Esc
// skips. Only on floor 1 from a fresh start; #nodrop turns it off for testing.
window.PortDrop = (function () {
  'use strict';
  const S = {
    alt0: 95, fall: 7, steer: 7.5,          // start height, fall and steer speed (tiles/s)
    start: [34, -10],                       // start offset from the landing spot (x, z tiles)
    pull: 1.2,                              // gentle drift toward the shed so hands-off still lands
    rings: [78, 60, 44, 30], ringRadius: 2.4,   // heights; the hit area stays generous
    wreath: 1.4,                            // Jamie: subtle and Christmassy, not giant rings: small holly wreaths
    // What the 1st, 2nd, 3rd and 4th wreath through pays (Jamie): all four is the cookie.
    wreathPay: [['coal', 3, '+3 COAL'], ['dust', 1, '+1 FROST DUST'], ['present', 2, '+2 PRESENTS'], ['cookie', 1, 'ALL FOUR! +1 COOKIE']],
    lights: [[8, 8], [24, -12], [40, 4]],   // searchlight bases, offsets from the landing spot
    beamRadius: 7, beamHeight: 120,         // beam cone: radius at the top, length
    green: [15, 24],                        // the chute's perfect window (altitude)
    lateAt: 4,                              // no chute by here: OOF
    chuteFall: 2.6, earlyFall: 1.7,         // falling speed under the canopy
    landHold: 2.2, fadeTime: .35,           // the landing beat, then the cut to the normal camera
    vistaUntil: 50,                         // above this the camera looks out over the island
    // The descent (task 129, Jamie): before the game, a wordless fall from high up
    // through storm clouds with lightning in them, the island glimpsed below.
    introAlt: 270, introTime: 7.5,          // start height; seconds down to alt0, where THE DROP starts
    // Wave 4: three cloud decks he falls through, the storm alive the whole way down (intro, fall, chute).
    // [lowest, highest altitude, sprites]: high anvils and thunderheads, the mid storm bank (a clear
    // window toward Little St. Nick), and low mist wisps he plunges right past.
    clouds: {high: [95, 155, 28], mid: [45, 100, 30], low: [25, 65, 22]},
    lightning: [1.2, 2.6],                  // seconds between strikes
    strikeReach: 75,                        // how far through the bank a strike lights the clouds
    rain: {count: 120, intro: 40, fall: 30, chute: 9},   // wind-rush streaks round him, and how fast they rush past (tiles/s)
    // Task 132 (Jamie): read as Santa from up high. No carried sack (he has it again on
    // landing): a small sack-style chute pack, a spread jumping-jack pose, the suit
    // flapping in the wind, a warm emissive lift on the suit and canopy so the red reads
    // against the night (wave 4: no per-Santa PointLight, so no shader recompile mid-drop).
    santaScale: 1.3, flapRate: 26,
    // Task 207: Luke's art (assets/sprites_luke/drop, its README), with the sprites switch (G / #sprites=off gives the models back).
    // santa: tiles across his 448 px cell; lift: the cell's centre over his feet; wreath: tiles across a wreath's 384 px cell
    // (Luke: larger wreaths; the hit area, ringRadius, is unchanged); lean: s on a steer before the hard-bank frame;
    // pull: when the ripcord and chute-out frames end, s; crash: s on the crash frame before he's down; fps: freefall, collect.
    art: {santa: 5.6, lift: .6, wreath: 6.2, lean: .25, pull: [.14, .3], crash: .28, fps: 10, collectFps: 12, tint: 0xe6e6e6},
  };
  const VO = (n) => (window.WE_ASSET_BASE || '') + 'assets/audio/vo-radio/vo-san-act-' + n + '_a.mp3';
  // The canvas title card. The front end's own (frontend.js) is the one a player sees; this one stands in when that is off
  // (index.html#frontend=off), and wears the same things (Playtest 8): the title is one word, Wolfepstein, in red
  // blackletter with a crisp 3D beside it, and every other word is phosphor green terminal type, on a green tube under
  // scanlines. The two faces are frontend.js's (FE Blackletter, FE Terminal: it loads them whether or not its cards are
  // shown); without them the stacks fall back to a local blackletter and the system's monospace.
  const TITLE = {
    word: 'WOLFEPSTEIN', tail: '3D',
    file: '[ NORTH POLE SPECIAL ACTIVITIES // FILE 01 · LITTLE ST. NICK ]',
    sub: 'SANTA vs. BARON JEFFREY VON WOLFEPSTEIN',
    black: "'FE Blackletter', 'UnifrakturCook', 'Old English Text MT', 'Engravers Old English BT', Luminari, Georgia, serif",
    mono: "'FE Terminal', 'VT323', 'Lucida Console', Consolas, 'Courier New', monospace",
    doom: "'FE Doom', Impact, Haettenschweiler, 'Arial Narrow Bold', sans-serif",
    heavy: "Impact, Haettenschweiler, 'Arial Narrow Bold', 'Arial Black', sans-serif",
    red: '#f2200c', p: '#52ff88', p2: '#38d868', dim: '#2a9d58',
  };
  let logoImg = null;
  function getLogoImg() {
    if (!logoImg) { logoImg = new Image(); logoImg.src = (window.WE_ASSET_BASE || '') + 'assets/ui/wolfepstein3d_logo_doom.png'; }
    return logoImg.complete && logoImg.naturalWidth > 0 ? logoImg : null;
  }
  let scanTile = null;   // one dark row in three, for the scanlines (made once)
  function scanlines(ctx, w, h, alpha) {
    if (!scanTile) { scanTile = document.createElement('canvas'); scanTile.width = 2; scanTile.height = 3; const c = scanTile.getContext('2d'); c.fillStyle = '#000'; c.fillRect(0, 0, 2, 1); }
    const p = ctx.createPattern(scanTile, 'repeat'); if (!p) return;
    ctx.save(); ctx.globalAlpha *= alpha; ctx.fillStyle = p; ctx.fillRect(0, 0, w, h); ctx.restore();
  }
  // a: how far the card has faded up (0..1); t: seconds it has been up (the prompt's cursor); pad: the pad is the controls.
  function titleCard(ctx, w, h, fs, a, t, pad) {
    const T = TITLE;
    ctx.save();
    ctx.globalAlpha = a; ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'center';
    // the glass: the storm seen through a green tube, dark at its corners
    const g = ctx.createRadialGradient(w / 2, h * .46, 0, w / 2, h * .46, Math.hypot(w, h) * .56);
    g.addColorStop(0, 'rgba(2,16,9,.34)'); g.addColorStop(.48, 'rgba(2,12,7,.56)'); g.addColorStop(.78, 'rgba(1,8,4,.84)'); g.addColorStop(1, 'rgba(0,3,1,.96)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    // the terminal face is narrow and small on its body: set larger when it is the one in use
    ctx.font = `100px ${T.mono}`;
    const k = Math.max(1, Math.min(1.4, 56 / Math.max(1, ctx.measureText('0').width)));
    const mono = size => `${Math.max(8, Math.round(fs * size * k))}px ${T.mono}`;
    const spaced = (em, size) => { if ('letterSpacing' in ctx) ctx.letterSpacing = (fs * size * k * em).toFixed(1) + 'px'; };
    const glow = (color, blur) => { ctx.shadowColor = color; ctx.shadowBlur = blur; ctx.shadowOffsetX = ctx.shadowOffsetY = 0; };
    // the file line, a red lamp before it
    ctx.font = mono(.74); spaced(.16, .74); glow('rgba(82,255,136,.55)', fs * .3);
    ctx.fillStyle = T.p2; ctx.fillText(T.file, w / 2, h * .2, w - fs * 4);
    const fw = Math.min(w - fs * 4, ctx.measureText(T.file).width);
    if (Math.sin(t * 5.7) > 0) { glow('#ff4054', fs * .4); ctx.fillStyle = '#ff2a1a'; ctx.fillRect(w / 2 - fw / 2 - fs * .9, h * .2 - fs * .5, fs * .4, fs * .4); }
    // the title: Option A 1993 DOOM-chrome WOLFEPSTEIN 3D logo (falling back to chrome text until decoded)
    const logo = getLogoImg();
    let y0 = h * .46;
    if (logo) {
      const lw = Math.min(w - fs * 3, fs * 16.5, h * .82), lh = lw * (logo.naturalHeight / logo.naturalWidth);
      const lx = (w - lw) / 2, ly = h * .24;
      glow('rgba(0,0,0,.9)', fs * 1.1);
      ctx.drawImage(logo, lx, ly, lw, lh);
      glow('transparent', 0);
      y0 = ly + lh + fs * .6;
    } else if (window.PortFrontend && PortFrontend.drawDoomText) {
      ctx.textAlign = 'center';
      PortFrontend.drawDoomText(ctx, T.word, w / 2, h * .40, fs * 4.4, {maxWidth: w - fs * 3, letterSpacing: .03});
      PortFrontend.drawDoomText(ctx, T.tail, w / 2, h * .51, fs * 2.2, {theme: 'crimson', letterSpacing: .04});
      y0 = h * .53;
    } else {
      ctx.font = `900 ${Math.floor(fs * 4)}px ${T.doom}`; ctx.fillStyle = '#bfeaff'; ctx.fillText(T.word + ' ' + T.tail, w / 2, y0, w - fs * 3);
    }
    // who it is against
    ctx.textAlign = 'center'; ctx.font = mono(.86); spaced(.2, .86); glow('rgba(82,255,136,.55)', fs * .3);
    ctx.fillStyle = T.p2; ctx.fillText('// ' + T.sub, w / 2, y0 + fs * 1.2, w - fs * 3);
    // the prompt: a lit box, a cursor
    const press = '> ' + (pad ? 'PRESS A' : 'PRESS ANY KEY');
    ctx.font = mono(.95); spaced(.2, .95);
    const pw = ctx.measureText(press).width + fs * 2.6, ph = fs * 1.75, px = w / 2 - pw / 2, py = h * .66 - ph / 2;
    glow('rgba(56,216,104,.3)', fs * .7); ctx.fillStyle = 'rgba(3,20,11,.78)'; ctx.fillRect(px, py, pw, ph);
    glow('transparent', 0); ctx.strokeStyle = T.p2; ctx.lineWidth = Math.max(1, Math.round(fs / 22)); ctx.strokeRect(px + .5, py + .5, pw - 1, ph - 1);
    glow('rgba(82,255,136,.6)', fs * .35); ctx.fillStyle = T.p; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText(press, px + fs * .9, py + ph / 2 + 1);
    if (Math.floor(t * 2) % 2 === 0) ctx.fillRect(px + fs * 1.1 + ctx.measureText(press).width, py + ph * .24, fs * .5 * k, ph * .52);
    spaced(0, 1); glow('transparent', 0);
    scanlines(ctx, w, h, .34);   // over the type as well as the glass
    ctx.restore();
  }
  const LINES = {perfect: [113, 'Who needs a chimney.'], early: [114, "Honey, I'm home."], late: [73, "I've survived worse chimneys."]};

  function create(THREE, scene, opts) {
    const {player, santa, sfx, combat, enabled, onDone} = opts;
    const target = {x: player.x, z: player.y};
    const camera = new THREE.PerspectiveCamera(50, 16 / 9, .5, 500);
    const az = 42 * Math.PI / 180;
    const back = new THREE.Vector3(Math.sin(az), 1.55, Math.cos(az)).normalize();   // the game camera's side, steeper
    const right = new THREE.Vector3(Math.cos(az), 0, -Math.sin(az)), fwd = new THREE.Vector3(-Math.sin(az), 0, -Math.cos(az));
    const root = new THREE.Group(); scene.add(root);
    const keys = new Set();
    const steerX = () => Math.max(-1, Math.min(1, (keys.has('ArrowRight') || keys.has('KeyD') ? 1 : 0) - (keys.has('ArrowLeft') || keys.has('KeyA') ? 1 : 0)));
    const steerY = () => Math.max(-1, Math.min(1, (keys.has('ArrowUp') || keys.has('KeyW') ? 1 : 0) - (keys.has('ArrowDown') || keys.has('KeyS') ? 1 : 0)));
    let active = !!enabled, phase = 'intro', t = 0, alt = S.introAlt, x = target.x + S.start[0], z = target.z + S.start[1];
    let strikeIn = 1.4, strike = 0, thunderAt = 0, flashA = 0;
    // The opening (task 130): index.html holds him at the top of the storm for the
    // title card ('title') and the briefing call ('call'); the storm keeps going.
    let hold = null, holdT = 0;
    let chute = null, spotted = false, spottedFlash = 0, ringsHit = 0, banner = null, line = null;
    let partBTriggered = false;
    function triggerPartB() {
      if (partBTriggered || !window.PortVideos || !PortVideos.has('intro-part-b')) return false;
      partBTriggered = true;
      windOff();
      PortVideos.play('intro-part-b', {front: true, wait: () => !!(typeof Elfcom !== 'undefined' && Elfcom.active)})
        .then(() => { if (active) finish(); }, () => { if (active) finish(); });
      return true;
    }
    let fadeOut = 0, fadeIn = 0, nose = 0, outcome = null, savedFog = null;
    let hudBox = null;   // task 238 (review): the WREATHS count and its wreaths, top left, as last drawn (canvas px), for the Elfcom's live panel
    const shards = [];

    function stripes(a, b, n) {
      const cv = document.createElement('canvas'); cv.width = 128; cv.height = 16; const c = cv.getContext('2d');
      for (let i = 0; i < n; i++) { c.fillStyle = i % 2 ? b : a; c.fillRect(i * 128 / n, 0, 128 / n + 1, 16); }
      const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace; tx.wrapS = THREE.RepeatWrapping; return tx;
    }
    const cane = stripes('#c8202e', '#f6efe0', 12);

    // Rings along the way down, a little off the straight line so they take steering.
    // Holly wreaths to fly through: dark green, red berries and a bow, a few warm
    // fairy lights that sparkle when he goes through. Small and quiet, so the
    // island stays the thing you look at.
    // Task 207: Luke's sheets for the HUD and the 2D character option.
    const pack = window.SpritePack || null;
    const artOn = () => !!pack && pack.ok && (!window.PortGfx || PortGfx.sprites);
    function sheetTex(key) {
      const s = pack && pack.sheet(key);
      if (!s || !s.ready) return null;
      const tx = new THREE.Texture(s.image);
      tx.magFilter = tx.minFilter = THREE.NearestFilter; tx.generateMipmaps = false; tx.colorSpace = THREE.SRGBColorSpace; tx.needsUpdate = true;
      tx.userData = {cols: pack.count(s.cols), rows: pack.count(s.rows)};
      return tx;
    }
    const cellOf = (tx, col, row) => { const {cols, rows} = tx.userData; tx.repeat.set(1 / cols, 1 / rows); tx.offset.set(col / cols, 1 - (row + 1) / rows); };
    const wreathGeo = new THREE.PlaneGeometry(1, 1); wreathGeo.rotateX(-Math.PI / 2);   // flat, to fall through
    // Soft canvas glows, made once: a round halo, a ring-shaped aura, a crisp shockwave ring.
    function glowTex(stops, size = 64) {
      const cv = document.createElement('canvas'); cv.width = cv.height = size; const c = cv.getContext('2d');
      const g = c.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
      for (const [at, col] of stops) g.addColorStop(at, col);
      c.fillStyle = g; c.fillRect(0, 0, size, size);
      const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace; return tx;
    }
    const haloTex = glowTex([[0, 'rgba(255,255,255,1)'], [.18, 'rgba(255,255,255,.7)'], [.45, 'rgba(255,255,255,.18)'], [1, 'rgba(255,255,255,0)']]);
    const auraTex = glowTex([[0, 'rgba(255,255,255,0)'], [.38, 'rgba(255,255,255,.06)'], [.6, 'rgba(255,255,255,.55)'], [.7, 'rgba(255,255,255,.8)'], [.82, 'rgba(255,255,255,.3)'], [1, 'rgba(255,255,255,0)']], 128);
    const shockTex = glowTex([[0, 'rgba(255,255,255,0)'], [.72, 'rgba(255,255,255,0)'], [.86, 'rgba(255,255,255,1)'], [.93, 'rgba(255,255,255,.4)'], [1, 'rgba(255,255,255,0)']], 128);
    const additive = (extra) => Object.assign({transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false}, extra);

    // Wave 4: the wreath built up. A thick evergreen torus, angled spruce frond clusters in two
    // greens, glossy holly berry trios, a velvet bow with trailing tails, 14 warm fairy lights with
    // soft halos that twinkle from high above, and a pulsing golden aura to line the dive up on.
    // Geometry and the shared materials are made once; each wreath only owns what it animates.
    const R = S.wreath;
    const baseGeo = new THREE.TorusGeometry(R, .34, 8, 24);
    const frondGeo = new THREE.ConeGeometry(.15, .62, 4); frondGeo.translate(0, .31, 0); frondGeo.rotateX(Math.PI / 2);   // tip along +z
    const leafGeo = new THREE.OctahedronGeometry(.2, 0); leafGeo.scale(.55, .12, 1.25);                                  // a holly leaf
    const berryGeo = new THREE.SphereGeometry(.1, 8, 6), bulbGeo = new THREE.SphereGeometry(.065, 6, 5);
    const loopGeo = new THREE.TorusGeometry(.2, .085, 6, 14), knotGeo = new THREE.SphereGeometry(.12, 8, 6);
    const tailGeo = new THREE.BoxGeometry(.13, .035, .55); tailGeo.translate(0, 0, .27);
    const spruce = new THREE.MeshLambertMaterial({color: 0x1a4d28, emissive: 0x0a2212, flatShading: true});
    const spruce2 = new THREE.MeshLambertMaterial({color: 0x2a6d38, emissive: 0x0a2212, flatShading: true});
    const berry = new THREE.MeshStandardMaterial({color: 0xcf1828, emissive: 0x52050a, roughness: .22, metalness: .1});
    const velvet = new THREE.MeshStandardMaterial({color: 0xb3121f, emissive: 0x2e040a, roughness: .92, flatShading: true});
    const FAIRY = 14, FRONDS = 22, BERRY_TRIOS = 7;
    const dummy = new THREE.Object3D(), tmpV = new THREE.Vector3(), tmpW = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
    function placeAt(inst, n, px, py, pz, tx, ty, tz, roll, sx, sy, sz) {
      dummy.position.set(px, py, pz); dummy.lookAt(tx, ty, tz); dummy.rotateZ(roll); dummy.scale.set(sx, sy, sz);
      dummy.updateMatrix(); inst.setMatrixAt(n, dummy.matrix);
    }
    function buildWreath(mesh) {
      const base = new THREE.Mesh(baseGeo, spruce); base.rotation.x = Math.PI / 2; mesh.add(base);
      // frond clusters: three needle sprays fanned along the ring, tilted up and out, alternating greens
      const needles = [new THREE.InstancedMesh(frondGeo, spruce, FRONDS * 3), new THREE.InstancedMesh(frondGeo, spruce2, FRONDS * 3)];
      const used = [0, 0];
      for (let f = 0; f < FRONDS; f++) {
        const a = f / FRONDS * Math.PI * 2 + Math.sin(f * 7.3) * .08, ca = Math.cos(a), sa = Math.sin(a);
        const off = Math.sin(f * 4.1) * .2, px = ca * (R + off), pz = sa * (R + off), py = .12 + (f % 3) * .05;
        for (let k = 0; k < 3; k++) {
          const fan = (k - 1) * .6, tg = -sa * Math.cos(fan) + ca * Math.sin(fan) * .7, tz = ca * Math.cos(fan) + sa * Math.sin(fan) * .7;
          const m = needles[(f + k) % 2];
          placeAt(m, used[(f + k) % 2]++, px, py, pz, px + tg, py + .35 + k * .08, pz + tz, f * 1.7 + k, 1, .55, .9 + (k === 1 ? .25 : 0));
        }
      }
      needles.forEach((m, i) => { m.count = used[i]; m.instanceMatrix.needsUpdate = true; mesh.add(m); });
      // holly leaves and glossy berry trios
      const leaves = new THREE.InstancedMesh(leafGeo, spruce2, BERRY_TRIOS * 2), berries = new THREE.InstancedMesh(berryGeo, berry, BERRY_TRIOS * 3);
      for (let b = 0; b < BERRY_TRIOS; b++) {
        const a = b / BERRY_TRIOS * Math.PI * 2 + .45, ca = Math.cos(a), sa = Math.sin(a), px = ca * R, pz = sa * R;
        for (let k = 0; k < 2; k++) { const s = k ? 1 : -1;
          placeAt(leaves, b * 2 + k, px, .36, pz, px - sa * s + ca * .3, .48, pz + ca * s + sa * .3, .3 * s, 1, 1, 1); }
        for (let k = 0; k < 3; k++) { const q = k / 3 * Math.PI * 2 + a;
          dummy.position.set(px + Math.cos(q) * .1, .46 + (k === 0 ? .04 : 0), pz + Math.sin(q) * .1); dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(1);
          dummy.updateMatrix(); berries.setMatrixAt(b * 3 + k, dummy.matrix); }
      }
      leaves.instanceMatrix.needsUpdate = berries.instanceMatrix.needsUpdate = true; mesh.add(leaves, berries);
      // the velvet bow on the near side: puffed loops, a knot, two angled tails
      const bowG = new THREE.Group(); bowG.position.set(0, .42, R + .08); mesh.add(bowG);
      for (const sx of [-1, 1]) {
        const loop = new THREE.Mesh(loopGeo, velvet); loop.position.set(sx * .24, .06, 0); loop.scale.set(1.25, .85, 1.1);
        loop.rotation.set(-1.05, sx * .35, sx * .5); bowG.add(loop);
        const tail = new THREE.Mesh(tailGeo, velvet); tail.position.set(sx * .06, -.02, .05); tail.rotation.set(.55, sx * .5, sx * .25); bowG.add(tail);
      }
      const knot = new THREE.Mesh(knotGeo, velvet); knot.scale.set(1, .8, .9); knot.position.y = .05; bowG.add(knot);
      // fairy lights: tiny bulbs and their soft additive halos (one Points set, coloured per frame)
      const fairy = new THREE.MeshBasicMaterial({color: 0xd9a040});
      const bulbs = new THREE.InstancedMesh(bulbGeo, fairy, FAIRY);
      const haloPos = new Float32Array(FAIRY * 3), haloCol = new Float32Array(FAIRY * 3);
      for (let f = 0; f < FAIRY; f++) {
        const a = f / FAIRY * Math.PI * 2 + .12, px = Math.cos(a) * (R + .22), pz = Math.sin(a) * (R + .22), py = f % 2 ? .4 : .3;
        dummy.position.set(px, py, pz); dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(1); dummy.updateMatrix(); bulbs.setMatrixAt(f, dummy.matrix);
        haloPos[f * 3] = px; haloPos[f * 3 + 1] = py; haloPos[f * 3 + 2] = pz;
      }
      bulbs.instanceMatrix.needsUpdate = true; mesh.add(bulbs);
      const hg = new THREE.BufferGeometry();
      hg.setAttribute('position', new THREE.BufferAttribute(haloPos, 3));
      hg.setAttribute('color', new THREE.BufferAttribute(haloCol, 3).setUsage(THREE.DynamicDrawUsage));
      const halos = new THREE.Points(hg, new THREE.PointsMaterial(additive({map: haloTex, vertexColors: true, size: 1.05, sizeAttenuation: true})));
      halos.renderOrder = 4; mesh.add(halos);
      // the guide aura: a pulsing golden ring round it, to line the dive up from far above
      const aura = new THREE.Mesh(wreathGeo, new THREE.MeshBasicMaterial(additive({map: auraTex, color: 0xffb640, opacity: .6, side: THREE.DoubleSide})));
      aura.scale.set(R * 3, 1, R * 3); aura.position.y = .05; aura.renderOrder = 3; mesh.add(aura);
      return {fairy, halos, haloCol, aura};
    }
    const rings = S.rings.map((h, i) => {
      const k = (S.alt0 - h) / S.alt0, side = (i % 2 ? 1 : -1) * 3.5;
      const rx = x + (target.x - x) * k + right.x * side, rz = z + (target.z - z) * k + right.z * side;
      const mesh = new THREE.Group(); mesh.position.set(rx, h, rz); root.add(mesh);
      const built = buildWreath(mesh);
      const old = mesh.children.slice();
      const art = new THREE.Mesh(wreathGeo, new THREE.MeshBasicMaterial({alphaTest: .5, side: THREE.DoubleSide, fog: false, color: S.art.tint}));
      art.visible = false; art.scale.set(S.art.wreath, 1, S.art.wreath); mesh.add(art);
      // its fly-through shockwave, in the world (not the spinning, swelling wreath)
      const shock = new THREE.Mesh(wreathGeo, new THREE.MeshBasicMaterial(additive({map: shockTex, color: 0xffd070, opacity: 0, side: THREE.DoubleSide})));
      shock.position.set(rx, h, rz); shock.visible = false; shock.renderOrder = 4; root.add(shock);
      return {x: rx, z: rz, h, mesh, fairy: built.fairy, halos: built.halos, haloCol: built.haloCol, aura: built.aura, shock, shockT: 0, flare: 0,
        hit: false, art, old, tex: null, gone: 0, sparkle: 0, seed: i * 2.3};
    });

    // The fly-through payoff: one pre-made Points set, 24 gold, red, green and white sparks a wreath.
    const BURST = 24, sparkN = BURST * rings.length;
    const sparkPos = new Float32Array(sparkN * 3), sparkCol = new Float32Array(sparkN * 3), sparkBase = new Float32Array(sparkN * 3), sparkVel = new Float32Array(sparkN * 3);
    const sparkLife = new Float32Array(rings.length);
    const SPARK_COLS = [[1, .78, .3], [1, .86, .45], [.95, .16, .18], [.25, .9, .38], [1, 1, 1], [1, .7, .22]];
    for (let i = 0; i < sparkN; i++) sparkPos[i * 3 + 1] = -999;
    const sparkGeo = new THREE.BufferGeometry();
    sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3).setUsage(THREE.DynamicDrawUsage));
    sparkGeo.setAttribute('color', new THREE.BufferAttribute(sparkCol, 3).setUsage(THREE.DynamicDrawUsage));
    const sparks = new THREE.Points(sparkGeo, new THREE.PointsMaterial(additive({map: haloTex, vertexColors: true, size: .75, sizeAttenuation: true})));
    sparks.frustumCulled = false; sparks.renderOrder = 6; root.add(sparks);
    function burst(ri, fallV) {
      const r = rings[ri]; sparkLife[ri] = 1.1;
      for (let j = 0; j < BURST; j++) {
        const i = ri * BURST + j, a = j / BURST * Math.PI * 2 + Math.random() * .3, up = (Math.random() - .3) * 1.2, sp = 4 + Math.random() * 4.5;
        sparkPos[i * 3] = r.x + Math.cos(a) * R; sparkPos[i * 3 + 1] = r.h + .2; sparkPos[i * 3 + 2] = r.z + Math.sin(a) * R;
        sparkVel[i * 3] = Math.cos(a) * sp; sparkVel[i * 3 + 1] = up * sp - fallV * .55; sparkVel[i * 3 + 2] = Math.sin(a) * sp;
        const c = SPARK_COLS[j % SPARK_COLS.length]; sparkBase[i * 3] = c[0]; sparkBase[i * 3 + 1] = c[1]; sparkBase[i * 3 + 2] = c[2];
      }
      r.shock.visible = true; r.shockT = 0; r.flare = 1;
    }
    function tickWreaths(dt) {
      const now = performance.now() / 1000;
      for (let ri = 0; ri < rings.length; ri++) {
        const r = rings[ri];
        r.mesh.rotation.y += dt * .3;
        if (r.sparkle > 0) { r.sparkle -= dt; r.mesh.scale.setScalar(1 + Math.max(0, r.sparkle) * .4); }
        if (r.flare > 0) r.flare = Math.max(0, r.flare - dt * .9);
        // fairy halos: a warm gold twinkle before, blazing gold once he's through
        const c = r.haloCol;
        for (let f = 0; f < FAIRY; f++) {
          const tw = .5 + .5 * Math.sin(now * (2.3 + (f % 5) * .45) + f * 1.9 + r.seed);
          const k = r.hit ? 1.15 + r.flare * 1.6 + tw * .25 : .42 + tw * .5;
          c[f * 3] = k; c[f * 3 + 1] = k * (r.hit ? .82 : .68); c[f * 3 + 2] = k * (r.hit ? .46 : .26);
        }
        r.halos.geometry.attributes.color.needsUpdate = true;
        r.halos.material.size = r.hit ? 1.25 + r.flare * 1.4 : 1.05;
        // the guide aura pulses until he's through, then fades away
        const pulse = .5 + .5 * Math.sin(now * 3.1 + r.seed);
        if (!r.hit) { r.aura.material.opacity = .4 + pulse * .38; r.aura.scale.set(R * (2.85 + pulse * .45), 1, R * (2.85 + pulse * .45)); }
        else if (r.aura.visible) { r.aura.material.opacity = Math.max(0, r.aura.material.opacity - dt * 1.4); if (r.aura.material.opacity <= 0) r.aura.visible = false; }
        // the golden shockwave: out and gone in under a second
        if (r.shock.visible) {
          r.shockT += dt; const q = r.shockT / .8;
          if (q >= 1) { r.shock.visible = false; r.shock.material.opacity = 0; }
          else { const s = R * (2.4 + q * 7.5); r.shock.scale.set(s, 1, s); r.shock.material.opacity = (1 - q) * (1 - q); }
        }
        // its sparks
        if (sparkLife[ri] > 0) {
          const L = sparkLife[ri] = Math.max(0, sparkLife[ri] - dt), drag = Math.exp(-dt * 1.6), f = L / 1.1;
          for (let j = 0; j < BURST; j++) {
            const i = (ri * BURST + j) * 3;
            if (L <= 0) { sparkPos[i + 1] = -999; continue; }
            sparkVel[i] *= drag; sparkVel[i + 1] = sparkVel[i + 1] * drag - 3 * dt; sparkVel[i + 2] *= drag;
            sparkPos[i] += sparkVel[i] * dt; sparkPos[i + 1] += sparkVel[i + 1] * dt; sparkPos[i + 2] += sparkVel[i + 2] * dt;
            const tw = .75 + .25 * Math.sin(now * 30 + j * 2.1), k = f * tw * 1.6;
            sparkCol[i] = sparkBase[i] * k; sparkCol[i + 1] = sparkBase[i + 1] * k; sparkCol[i + 2] = sparkBase[i + 2] * k;
          }
          sparkGeo.attributes.position.needsUpdate = sparkGeo.attributes.color.needsUpdate = true;
        }
      }
    }

    // Searchlights: open cones from the ground, tilting and turning. Wave 4: a vertical fade
    // (bright at the ground apex, melting into the storm sky) and an inner core beam.
    const beamFade = (() => { const cv = document.createElement('canvas'); cv.width = 4; cv.height = 128; const c = cv.getContext('2d');
      const g = c.createLinearGradient(0, 0, 0, 128);   // canvas top = the cone's apex (uv v = 1, on the ground)
      g.addColorStop(0, '#ffffff'); g.addColorStop(.25, '#b8b8b8'); g.addColorStop(.6, '#3a3a3a'); g.addColorStop(1, '#000000');
      c.fillStyle = g; c.fillRect(0, 0, 4, 128);
      const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace; return tx; })();
    const beamGeo = new THREE.ConeGeometry(S.beamRadius, S.beamHeight, 24, 1, true);
    beamGeo.translate(0, -S.beamHeight / 2, 0); beamGeo.rotateX(Math.PI);   // apex on the ground, opening upward
    const coreGeo = new THREE.ConeGeometry(S.beamRadius * .3, S.beamHeight, 16, 1, true);
    coreGeo.translate(0, -S.beamHeight / 2, 0); coreGeo.rotateX(Math.PI);
    const BEAM = 0xfff3d0, BEAM_HOT = 0xffb050;
    const lights = S.lights.map(([ox, oz], i) => {
      const mesh = new THREE.Mesh(beamGeo, new THREE.MeshBasicMaterial({color: BEAM, map: beamFade, transparent: true, opacity: .2,
        blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide}));
      mesh.position.set(target.x + ox, 0, target.z + oz); root.add(mesh);
      const core = new THREE.Mesh(coreGeo, new THREE.MeshBasicMaterial({color: BEAM, map: beamFade, transparent: true, opacity: .28,
        blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide}));
      mesh.add(core);
      return {mesh, core, i, dir: new THREE.Vector3(0, 1, 0)};
    });

    // The candy-cane parachute: a striped dome and its lines (a warm emissive lift on the stripes).
    const canopy = new THREE.Group(); root.add(canopy); canopy.visible = false;
    const dome = new THREE.Mesh(new THREE.SphereGeometry(1.7, 24, 8, 0, Math.PI * 2, 0, Math.PI / 2.2),
      new THREE.MeshStandardMaterial({map: cane, side: THREE.DoubleSide, roughness: .7, emissive: 0x6a3a28, emissiveMap: cane, emissiveIntensity: .55}));
    dome.position.y = 4.65; canopy.add(dome);
    const cordGeo = new THREE.BufferGeometry();
    const cordPts = [];
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2, rx = Math.cos(a) >= 0 ? .36 : -.36; cordPts.push(Math.cos(a) * 1.65, 4.88, Math.sin(a) * 1.65, rx, 3.35, .05); }
    cordGeo.setAttribute('position', new THREE.Float32BufferAttribute(cordPts, 3));
    canopy.add(new THREE.LineSegments(cordGeo, new THREE.LineBasicMaterial({color: 0xe8dcc0})));

    // The storm (wave 4): painted cumulonimbus sprites in three decks, lit from inside when lightning
    // strikes. Four textures: 0 a towering thunderhead, 1 an anvil, 2 a long storm bank, 3 a mist wisp.
    // Storm-indigo underbellies, slate midtones, moonlit silver-blue crests.
    function stormTex(kind) {
      const W = kind === 3 ? 128 : 256, H = 128, wisp = kind === 3;
      const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d');
      const puffs = [], n = wisp ? 16 : 32;
      for (let i = 0; i < n; i++) {
        let px, py, r; const u = Math.random();
        if (kind === 0) { py = 100 - u * 62; px = W / 2 + (Math.random() - .5) * (170 - u * 100); r = 20 + Math.random() * 14 - u * 6; }
        else if (kind === 1) {
          if (i % 2) { py = 30 + Math.random() * 14; px = 20 + Math.random() * (W - 40); r = 11 + Math.random() * 11; }   // the flat spreading top
          else { py = 54 + Math.random() * 46; px = W / 2 + (Math.random() - .5) * 100; r = 16 + Math.random() * 15; } }   // the column under it
        else if (kind === 2) { px = 20 + Math.random() * (W - 40); py = 82 - Math.sin(px / W * Math.PI) * 26 + (Math.random() - .5) * 22; r = 14 + Math.random() * 18; }
        else { px = 18 + Math.random() * (W - 36); py = 58 + (Math.random() - .5) * 26; r = 10 + Math.random() * 14; }
        r = Math.min(r, 30); px = Math.max(r + 1, Math.min(W - r - 1, px)); py = Math.max(r + 1, Math.min(H - r - 1, py));
        puffs.push([px, py, r]);
      }
      const blob = (px, py, r, col, a) => { if (r < 1 || a <= 0) return;
        const g = c.createRadialGradient(px, py, 0, px, py, r);
        g.addColorStop(0, `rgba(${col},${a})`); g.addColorStop(.55, `rgba(${col},${a * .62})`); g.addColorStop(1, `rgba(${col},0)`);
        c.fillStyle = g; c.fillRect(px - r, py - r, r * 2, r * 2); };
      const belly = '12,22,46', mid = '36,66,98', crest = '126,177,207';
      for (const [px, py, r] of puffs) blob(px, py + r * .14, r, belly, wisp ? .3 : .8);
      for (const [px, py, r] of puffs) blob(px, py - r * .12, r * .8, mid, wisp ? .3 : .62);
      for (const [px, py, r] of puffs) blob(px - r * .12, py - r * .4, r * .5, crest, (wisp ? .24 : .5) * (1.15 - py / H));
      const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace; return tx;
    }
    const cloudTex = [0, 1, 2, 3].map(stormTex);
    const cloudDark = new THREE.Color(.92, .95, 1), cloudLit = new THREE.Color(2.7, 2.95, 3.5);   // a tint over the painted texture; lit runs hot
    const clouds = new THREE.Group(); root.add(clouds);
    const stormClouds = [], wisps = [];
    const x0 = x, z0 = z, pathAt = (h, out) => { const k = Math.max(0, Math.min(1, (S.alt0 - h) / S.alt0));
      out.x = x0 + (target.x - x0) * k; out.z = z0 + (target.z - z0) * k; return out; };
    const pp = {x: 0, z: 0};
    function cloud(deck, texI, sc, aspect, opacity, a, d, h, base) {
      pathAt(h, pp);
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({map: cloudTex[texI], color: base, transparent: true, opacity, depthWrite: false, fog: false}));
      sp.scale.set(sc, sc * aspect, 1);   // each its own material, so a strike lights only its part of the bank
      sp.position.set(pp.x + Math.cos(a) * d, h, pp.z + Math.sin(a) * d);
      sp.userData = {lit: 0, base: base.clone()};
      clouds.add(sp); (deck === 'low' ? wisps : stormClouds).push(sp);
    }
    const rnd = (lo, hi) => lo + Math.random() * (hi - lo);
    { const [lo, hi, n] = S.clouds.high;   // high anvils and thunderheads round the top of the drop
      for (let i = 0; i < n; i++) cloud('high', i % 3 ? 0 : 1, rnd(55, 110), rnd(.5, .65), rnd(.78, .92), rnd(0, Math.PI * 2), rnd(8, 170), rnd(lo, hi), cloudDark); }
    { const [lo, hi, n] = S.clouds.mid;    // the storm bank, with a clear window north toward Little St. Nick
      for (let i = 0; i < n; i++) {
        const a = rnd(0, Math.PI * 2); let d = rnd(26, 175);
        if (Math.cos(a + Math.PI / 2) > .7 && d < 120) d += 95;   // -z (north) is the island: keep the sightline open
        cloud('mid', i % 3 === 2 ? 0 : 2, rnd(42, 88), rnd(.4, .52), rnd(.72, .88), a, d, rnd(lo, hi), cloudDark);
      } }
    { const [lo, hi, n] = S.clouds.low, mist = new THREE.Color(1.15, 1.2, 1.3);   // wisps right by his path
      for (let i = 0; i < n; i++) {
        const h = rnd(lo, hi); let d = rnd(5, 34); const a = rnd(0, Math.PI * 2);
        if (rings.some(r => Math.abs(r.h - h) < 7)) d += 9;   // never a wisp across a wreath
        cloud('low', 3, rnd(14, 30), rnd(.38, .5), rnd(.4, .58), a, d, h, mist);
      } }
    // The storm group hides at handoff. Keep its light in the shader set even on a mid-strike skip.
    const bolt = new THREE.PointLight(0xc8d8ff, 0, 500, 1.2); scene.add(bolt);

    // Wave 4: real branching sky lightning. One pre-made ribbon buffer (camera-facing quads, a wide
    // cyan-blue glow under a thin blue-white core), refilled when a strike fires: a jagged main bolt
    // between clouds plus 2-3 forks. A bloom sprite lights the thunderhead it comes out of.
    const BOLT_SEG = 48, MAIN_SEG = 14;
    const segA = new Float32Array(BOLT_SEG * 3), segB = new Float32Array(BOLT_SEG * 3), segW = new Float32Array(BOLT_SEG), segK = new Float32Array(BOLT_SEG);
    const mainPts = new Float32Array((MAIN_SEG + 1) * 3);
    let nSeg = 0;
    const boltPos = new Float32Array(BOLT_SEG * 12 * 3), boltCol = new Float32Array(BOLT_SEG * 12 * 3);
    const boltGeo = new THREE.BufferGeometry();
    boltGeo.setAttribute('position', new THREE.BufferAttribute(boltPos, 3).setUsage(THREE.DynamicDrawUsage));
    boltGeo.setAttribute('color', new THREE.BufferAttribute(boltCol, 3).setUsage(THREE.DynamicDrawUsage));
    boltGeo.setDrawRange(0, 0);
    const boltMesh = new THREE.Mesh(boltGeo, new THREE.MeshBasicMaterial(additive({vertexColors: true, side: THREE.DoubleSide})));
    boltMesh.frustumCulled = false; boltMesh.visible = false; boltMesh.renderOrder = 5; root.add(boltMesh);
    const CORE = new THREE.Color(0xeef8ff), GLOW = new THREE.Color(0x6bb8ff);
    const bloom = new THREE.Sprite(new THREE.SpriteMaterial(additive({map: haloTex, color: 0x9cc8ff, opacity: 0})));
    bloom.visible = false; bloom.renderOrder = 4; root.add(bloom);
    let flash = 0;
    function pushSeg(ax, ay, az, bx, by, bz, w, k) {
      if (nSeg >= BOLT_SEG) return;
      const i = nSeg * 3; segA[i] = ax; segA[i + 1] = ay; segA[i + 2] = az; segB[i] = bx; segB[i + 1] = by; segB[i + 2] = bz;
      segW[nSeg] = w; segK[nSeg] = k; nSeg++;
    }
    // a jagged polyline from a to b in n steps, the kinks largest mid-way
    function jag(ax, ay, az, bx, by, bz, n, amp, w, k, keep) {
      let px = ax, py = ay, pz = az;
      if (keep) { keep[0] = ax; keep[1] = ay; keep[2] = az; }
      for (let s = 1; s <= n; s++) {
        const q = s / n, e = s === n ? 0 : Math.sin(q * Math.PI) * amp;
        const nx = ax + (bx - ax) * q + (Math.random() - .5) * 2 * e, ny = ay + (by - ay) * q + (Math.random() - .5) * e, nz = az + (bz - az) * q + (Math.random() - .5) * 2 * e;
        pushSeg(px, py, pz, nx, ny, nz, w * (1 - q * .55), k);
        if (keep) { keep[s * 3] = nx; keep[s * 3 + 1] = ny; keep[s * 3 + 2] = nz; }
        px = nx; py = ny; pz = nz;
      }
    }
    function makeBolt(c) {
      nSeg = 0;
      const sx = c.position.x + rnd(-8, 8), sy = c.position.y - c.scale.y * .12, sz = c.position.z + rnd(-8, 8);
      // aim at another cloud 25-90 away if there is one, else down and out through the bank
      let ex = sx + rnd(-24, 24), ey = sy - rnd(30, 52), ez = sz + rnd(-24, 24);
      for (let tries = 0; tries < 6; tries++) {
        const o = stormClouds[Math.floor(Math.random() * stormClouds.length)];
        const dd = o.position.distanceTo(c.position);
        if (o !== c && dd > 25 && dd < 90) { ex = o.position.x; ey = o.position.y - o.scale.y * .1; ez = o.position.z; break; }
      }
      const len = Math.hypot(ex - sx, ey - sy, ez - sz);
      jag(sx, sy, sz, ex, ey, ez, MAIN_SEG, len * .09, 1.1, 1, mainPts);
      const forks = 2 + (Math.random() < .5 ? 1 : 0);
      for (let f = 0; f < forks; f++) {
        const at = 3 + Math.floor(Math.random() * (MAIN_SEG - 6)), j = at * 3;
        const bx = mainPts[j], by = mainPts[j + 1], bz = mainPts[j + 2];
        const fl = len * rnd(.3, .5), dx = ex - sx, dy = ey - sy, dz = ez - sz;
        jag(bx, by, bz, bx + dx / len * fl * .5 + rnd(-.6, .6) * fl, by + dy / len * fl * .5 - rnd(.2, .6) * fl, bz + dz / len * fl * .5 + rnd(-.6, .6) * fl,
          7, fl * .12, .6, .7, null);
      }
      bloom.position.set(sx, sy + 3, sz); bloom.scale.setScalar(c.scale.x * 1.15);
    }
    // refill the ribbons to face the camera, at this frame's brightness
    let bo = 0;   // write head into the ribbon buffers
    function quad(cp, ax, ay, az, bx, by, bz, half, col, k) {
      const P = boltPos, C = boltCol;
      tmpV.set(bx - ax, by - ay, bz - az);
      tmpW.set(cp.x - (ax + bx) * .5, cp.y - (ay + by) * .5, cp.z - (az + bz) * .5);
      tmpV.cross(tmpW); const l = tmpV.length() || 1; tmpV.multiplyScalar(half / l);
      const sx = tmpV.x, sy = tmpV.y, sz = tmpV.z, r = col.r * k, g = col.g * k, bl = col.b * k, o = bo;
      // (a-, a+, b+) (a-, b+, b-)
      P[o] = ax - sx; P[o + 1] = ay - sy; P[o + 2] = az - sz;
      P[o + 3] = ax + sx; P[o + 4] = ay + sy; P[o + 5] = az + sz;
      P[o + 6] = bx + sx; P[o + 7] = by + sy; P[o + 8] = bz + sz;
      P[o + 9] = ax - sx; P[o + 10] = ay - sy; P[o + 11] = az - sz;
      P[o + 12] = bx + sx; P[o + 13] = by + sy; P[o + 14] = bz + sz;
      P[o + 15] = bx - sx; P[o + 16] = by - sy; P[o + 17] = bz - sz;
      for (let v = 0; v < 6; v++) { C[o + v * 3] = r; C[o + v * 3 + 1] = g; C[o + v * 3 + 2] = bl; }
      bo += 18;
    }
    // refill the ribbons to face the camera, at this frame's brightness
    function drawBolt(cam, b) {
      const cp = cam.position; bo = 0;
      for (let s = 0; s < nSeg; s++) {
        const i = s * 3, w = segW[s], k = segK[s] * b;
        quad(cp, segA[i], segA[i + 1], segA[i + 2], segB[i], segB[i + 1], segB[i + 2], w * 2.2, GLOW, k * .5);
        quad(cp, segA[i], segA[i + 1], segA[i + 2], segB[i], segB[i + 1], segB[i + 2], w * .45, CORE, k * 1.3);
      }
      boltGeo.setDrawRange(0, bo / 3);
      boltGeo.attributes.position.needsUpdate = boltGeo.attributes.color.needsUpdate = true;
    }
    // The storm, every frame from the top of the descent to the chute (it stops only when the Drop's root hides)
    function storm(dt) {
      strikeIn -= dt;
      if (strikeIn <= 0) {
        strikeIn = S.lightning[0] + Math.random() * (S.lightning[1] - S.lightning[0]);
        strike = .32; thunderAt = .25 + Math.random() * .6;
        const c = stormClouds[Math.floor(Math.random() * stormClouds.length)];
        bolt.position.copy(c.position).y += 5;
        for (const cl of clouds.children) { const q = Math.max(0, 1 - cl.position.distanceTo(c.position) / S.strikeReach); cl.userData.lit = q * q * (3 - 2 * q); }
        makeBolt(c);
      }
      if (strike > 0) {
        strike -= dt;
        // One soft attack and a continuous decay, including on slow frames.
        const age = .32 - strike;
        flash = Math.min(1, age / .065) * Math.exp(-Math.max(0, age - .065) * 10);
        bolt.intensity = 580 * flash * flash; flashA = .028 * flash;
      } else { flash *= Math.exp(-dt * 12); bolt.intensity = 0; flashA *= .85; }
      if (flash > .004) { for (const cl of clouds.children) cl.material.color.copy(cl.userData.base).lerp(cloudLit, (cl.userData.lit || 0) * flash); }
      else if (flash > 0) { flash = 0; for (const cl of clouds.children) cl.material.color.copy(cl.userData.base); }
      boltMesh.visible = flash > .02; bloom.visible = flash > .02; bloom.material.opacity = flash * .85;
      if (thunderAt > 0 && (thunderAt -= dt) <= 0 && !hold) sfx.thunder ? sfx.thunder() : sfx.boom();
      for (const c of clouds.children) c.position.x += dt * 2.5;   // drifting
    }
    function stormCalm(dt) {   // landed: the last flash dies away, no new strikes
      strike = 0; flash *= Math.exp(-dt * 12); bolt.intensity = 0; flashA *= .85;
      if (flash > .004) { for (const cl of clouds.children) cl.material.color.copy(cl.userData.base).lerp(cloudLit, (cl.userData.lit || 0) * flash); }
      else if (flash > 0) { flash = 0; for (const cl of clouds.children) cl.material.color.copy(cl.userData.base); }
      boltMesh.visible = bloom.visible = flash > .02; bloom.material.opacity = flash * .85;
    }

    // Wave 4: rain and wind rush, 120 streaks in a box round him, rushing up past him as he falls.
    const RAIN = S.rain.count, rainOff = new Float32Array(RAIN * 3), rainPos = new Float32Array(RAIN * 6);
    for (let i = 0; i < RAIN; i++) { rainOff[i * 3] = rnd(-17, 17); rainOff[i * 3 + 1] = rnd(-22, 22); rainOff[i * 3 + 2] = rnd(-17, 17); }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3).setUsage(THREE.DynamicDrawUsage));
    const rain = new THREE.LineSegments(rainGeo, new THREE.LineBasicMaterial({color: 0xa8bedf, transparent: true, opacity: .3, depthWrite: false, fog: false}));
    rain.frustumCulled = false; rain.visible = false; root.add(rain);
    function rush(dt, speed, opacity) {
      rain.visible = speed > 0; if (!rain.visible) return;
      rain.material.opacity = opacity;
      const len = .5 + speed * .09, lean = .04 * speed * .1;
      for (let i = 0; i < RAIN; i++) {
        const j = i * 3; let oy = rainOff[j + 1] + speed * dt;
        if (oy > 22) oy -= 44; rainOff[j + 1] = oy;
        const px = x + rainOff[j], py = alt + oy, pz = z + rainOff[j + 2], k = i * 6;
        rainPos[k] = px; rainPos[k + 1] = py; rainPos[k + 2] = pz;
        rainPos[k + 3] = px + lean * len * 4; rainPos[k + 4] = py - len; rainPos[k + 5] = pz + lean * len * 2;
      }
      rainGeo.attributes.position.needsUpdate = true;
    }

    // Task 207: Santa as Luke's skydiving sheet, a quad that always faces the camera (which is above and behind him, as the art is drawn).
    const diver = new THREE.Sprite(new THREE.SpriteMaterial({alphaTest: .5, fog: false, color: S.art.tint}));
    diver.visible = false; diver.scale.set(S.art.santa, S.art.santa, 1); root.add(diver);
    let diverTex = null, steerT = 0, steerSide = 0, chuteT = 0, artFrame = '';
    function drawArt(dt) {
      const sprites = window.PortChars3D?.on === false && artOn();
      const on = sprites && !!(diverTex || (diverTex = sheetTex('drop/santa_skydive')));
      santa.visible = !on;
      canopy.visible = !on && phase === 'chute';
      diver.visible = on;
      if (on) {
        if (diver.material.map !== diverTex) { diver.material.map = diverTex; diver.material.needsUpdate = true; }
        const side = steerX();
        steerT = side && side === steerSide ? steerT + dt : 0; steerSide = side;
        chuteT = phase === 'chute' ? chuteT + dt : 0;
        let row = 0, col = Math.floor(performance.now() / 1000 * S.art.fps) % 4;                                  // the freefall loop
        if (phase === 'landed') { row = 3; col = t < S.art.crash ? 2 : 3; }                                     // through the glass, then down in a crouch
        else if (phase === 'chute') {
          if (chuteT < S.art.pull[0]) { row = 2; col = 2; } else if (chuteT < S.art.pull[1]) { row = 2; col = 3; }   // the ripcord, the chute streaming out
          else { row = 3; col = Math.floor(t * 2) % 2; }                                                        // under the canopy
        } else if (phase === 'fall' && side) { row = 1; col = (side < 0 ? 0 : 2) + (steerT > S.art.lean ? 1 : 0); }   // banking
        cellOf(diverTex, col, row); artFrame = row + ':' + col;
        diver.position.set(x, (phase === 'landed' ? 0 : alt) + S.art.lift, z);
      } else { artFrame = ''; }
      for (const r of rings) {
        const w = sprites && !!(r.tex || (r.tex = sheetTex('drop/wreath')));
        for (const c of r.old) c.visible = !w;
        r.art.visible = w;
        if (!w) continue;
        if (r.art.material.map !== r.tex) { r.art.material.map = r.tex; r.art.material.needsUpdate = true; }
        if (r.hit) { r.gone += dt; const i = Math.floor(r.gone * S.art.collectFps); if (i > 3) r.art.visible = false; else cellOf(r.tex, i, 3); }   // the collect burst, once
        else cellOf(r.tex, Math.min(3, ringsHit), 2);                                                           // the payout the next one through gets
      }
    }

    let suit = null;
    function dress(r) {
      const burlap = new THREE.MeshLambertMaterial({color: 0x9a7246, flatShading: true});
      const strap = new THREE.MeshLambertMaterial({color: 0x3a2a1c});
      const red = new THREE.MeshLambertMaterial({color: 0xb3212d, emissive: 0x5a0c10, side: THREE.DoubleSide, flatShading: true});   // a warm lift, no light
      const handle = new THREE.MeshLambertMaterial({color: 0xf6efe0, emissive: 0x302820});
      const pack = new THREE.Group(); pack.position.set(0, .34, -.3); r.torso.add(pack);
      const bag = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), burlap); bag.scale.set(.24, .27, .14); pack.add(bag);
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(.05, .09, .1, 8), burlap); neck.position.y = .27; pack.add(neck);
      const tie = new THREE.Mesh(new THREE.TorusGeometry(.065, .018, 5, 10), strap); tie.rotation.x = Math.PI / 2; tie.position.y = .25; pack.add(tie);
      for (const sx of [-1, 1]) {   // shoulder straps over the coat, and the ripcord handle
        const band = new THREE.Mesh(new THREE.BoxGeometry(.055, .5, .03), strap); band.position.set(sx * .13, .06, .14); band.rotation.x = .12; pack.add(band);
      }
      const grip = new THREE.Mesh(new THREE.TorusGeometry(.05, .016, 5, 10), handle); grip.position.set(.2, -.12, .05); grip.rotation.y = Math.PI / 2; pack.add(grip);
      // coat tails and sleeve cuffs that snap in the wind
      const flapGeo = new THREE.PlaneGeometry(.2, .26); flapGeo.translate(0, -.13, 0);
      const flaps = [];
      for (const sx of [-.11, .11]) { const f = new THREE.Mesh(flapGeo, red); f.position.set(sx, .02, -.17); r.torso.add(f); flaps.push({m: f, base: -.5}); }
      for (const sx of [-.15, .15]) { const f = new THREE.Mesh(flapGeo, red); f.scale.set(1.1, .8, 1); f.position.set(sx, .02, .14); r.torso.add(f); flaps.push({m: f, base: .4}); }
      for (const arm of r.arms) { const f = new THREE.Mesh(flapGeo, red); f.scale.set(.7, .8, 1); f.position.set(0, -.2, -.05); arm.add(f); flaps.push({m: f, base: -.4, arm: true}); }
      suit = {parts: [pack, ...flaps.map(f => f.m)], flaps};
    }
    function undress() {
      if (!suit) return;
      for (const m of suit.parts) m.parent && m.parent.remove(m);
      suit = null;
    }

    // Rudolph's nose, blinking on once he's down (DESIGN.md's opening).
    const noseLight = new THREE.PointLight(0xff2a2a, 0, 4, 2); scene.add(noseLight);
    const noseBall = new THREE.Mesh(new THREE.SphereGeometry(.07, 10, 8), new THREE.MeshBasicMaterial({color: 0xff3030}));
    noseBall.visible = false; scene.add(noseBall);

    // Glass from the skylight.
    const shardGeo = new THREE.BufferGeometry(); shardGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(90), 3));
    const shardPts = new THREE.Points(shardGeo, new THREE.PointsMaterial({color: 0xd8f0ff, size: .12, transparent: true, opacity: .9}));
    shardPts.frustumCulled = false; root.add(shardPts);

    if (active) {
      savedFog = {near: scene.fog.near, far: scene.fog.far, color: scene.fog.color.clone(), sky: scene.background.clone()};
      scene.fog.color.set(0x1c4664); scene.background.set(0x0e243e);
      scene.fog.near = 160; scene.fog.far = 700;   // the descent; it closes to 70-260 as he comes down
    }

    function say(text, color = '#8ef', time = 2) { banner = {text, color, t: time}; }
    function speak(kind) {
      const [n, text] = LINES[kind];
      window.WE && WE.quip && WE.quip.said && WE.quip.said(n);   // task 229: the entry quip doesn't say it again
      try {
        if (window.WE && WE.comms && WE.comms.play) WE.comms.play(VO(n), {who: 'santa', radio: true, baked: true, vol: .9});
        else { const a = new Audio(VO(n)); a.volume = .85; a.play().catch(() => {}); }
      } catch (e) { /* audio is optional */ }
      line = {text, t: 3};
    }
    function smash() {
      sfx.smash && sfx.smash();
      for (let i = 0; i < 30; i++) shards.push({x: x, y: 2.4, z: z, vx: (Math.random() - .5) * 4, vy: Math.random() * 2, vz: (Math.random() - .5) * 4, t: .9});
    }

    // Playtest 7 (Jamie, in the fall: "Love some more wind sounds here... rushing wind"): the wind in his ears, all
    // the way down. sound.js skyWind(level, speed) is a bed that follows whatever it was last told, so step() tells
    // it every frame where he is: [level 0..1 how loud, speed 0..1 how hard the air is going by].
    //   held at the top   soft, under the title card and the briefing call (nothing under the menus or the video)
    //   through the clouds  swelling as THE DROP comes up
    //   freefall            full, a beat after the game starts (WIND.rise s)
    //   under the canopy    drops to a low wash the moment the chute opens; softer still after an early pull
    //   landed, or skipped  0: it fades out and stops (windOff, from land() and finish())
    // If step() stops being called (the pause menu), sound.js lets it fade by itself and it picks up again after.
    // Playtest 8 (02:34, "tone those down a little bit"): these are the shape only; the bed's overall level is sound.js's
    // WIND.vol (0.4 -> 0.17), so it sits under PortMusic's Drop track (music.js dropTrack) and the radio lines.
    const WIND = {held: {title: [.26, .3], call: [.2, .3]}, clouds: [.5, .55], top: [.85, .9], fall: [1, 1], chute: [.42, .3], early: [.36, .22], rise: 1.2};
    function wind() {
      if (!sfx.skyWind) return;
      let w;
      if (phase === 'intro') {
        if (hold) w = WIND.held[hold] || null;
        else {
          const k = Math.max(0, Math.min(1, (alt - S.alt0) / (S.introAlt - S.alt0)));   // 1 at the top, 0 at the game
          w = [WIND.top[0] + (WIND.clouds[0] - WIND.top[0]) * k, WIND.top[1] + (WIND.clouds[1] - WIND.top[1]) * k];
        }
      } else if (phase === 'fall') {
        const k = Math.min(1, t / WIND.rise);
        w = [WIND.top[0] + (WIND.fall[0] - WIND.top[0]) * k, WIND.top[1] + (WIND.fall[1] - WIND.top[1]) * k];
      } else if (phase === 'chute') w = chute === 'early' ? WIND.early : WIND.chute;
      if (w) sfx.skyWind(w[0], w[1]); else sfx.skyWind(0);
    }
    const windOff = () => { sfx.skyWind && sfx.skyWind(0); };

    // Out of the clouds: THE DROP starts.
    function startGame() {
      phase = 'fall'; t = 0; alt = Math.min(alt, S.alt0);
      scene.fog.near = 70; scene.fog.far = 260;   // the storm carries on: he dives on through the clouds and the lightning
    }

    function pullChute() {
      if (phase !== 'fall') return;
      chute = alt > S.green[1] ? 'early' : alt >= S.green[0] ? 'perfect' : 'late-ish';
      phase = 'chute'; canopy.visible = true; sfx.poof();
      say(chute === 'perfect' ? 'PERFECT PULL!' : chute === 'early' ? 'A BIT EARLY...' : 'CUTTING IT FINE!', chute === 'perfect' ? '#8f8' : '#fd3', 1.6);
      if (chute === 'perfect' && !spotted && window.PortVideos && PortVideos.has('intro-part-b')) {
        combat.ammo.cookie = (combat.ammo.cookie || 0) + 1;
        say('PERFECT DROP · 1UP COOKIE', '#8f8', 2.6);
      }
      triggerPartB();
    }

    function land() {
      if (partBTriggered) { phase = 'landed'; t = 0; canopy.visible = false; windOff(); return; }
      phase = 'landed'; t = 0; canopy.visible = false;
      windOff();   // playtest 7: the wind dies as he comes through the glass
      outcome = !chute ? 'late' : chute === 'perfect' && !spotted ? 'perfect' : chute === 'early' ? 'early' : 'ok';
      if (outcome === 'late') { smash(); sfx.thunk(); say('OOF!', '#f93', 2.2); speak('late'); }
      else { sfx.thunk(); speak(outcome === 'early' ? 'early' : 'perfect'); }
      if (outcome === 'perfect') {
        combat.ammo.cookie = (combat.ammo.cookie || 0) + 1;
        sfx.checkpoint && sfx.checkpoint();
        say('PERFECT DROP · 1UP COOKIE', '#8f8', 2.6);
      } else if (outcome !== 'late') say(spotted ? 'THROUGH THE SKYLIGHT (THEY SAW A BLUR)' : 'THROUGH THE SKYLIGHT', '#8ef', 2.2);
      nose = 1.6;
      triggerPartB();
    }

    function finish() {
      active = false; phase = 'done';
      windOff();   // playtest 7: and on the way out by Esc / Start, from any height
      player.x = target.x; player.y = target.z;
      bolt.intensity = 0;
      root.visible = false; canopy.visible = false;
      if (savedFog) {
        scene.fog.near = savedFog.near; scene.fog.far = savedFog.far;
        scene.fog.color.copy(savedFog.color); scene.background.copy(savedFog.sky);
      }
      santa.rotation.order = 'XYZ'; santa.rotation.set(0, santa.rotation.y, 0);
      santa.scale.setScalar(1); undress();   // the sack's back on his shoulder (visuals.js shows it again)
      diver.visible = false; santa.visible = true;
      fadeIn = S.fadeTime;
      // Task 146: the storm carries on over the pier for his first stretch outdoors (fx/rain.js)
      if (window.FX) FX.spawn('rain', {x: target.x, y: 0, z: target.z}, {ambient: Levels.LEVELS[0].ambient});
      onDone && onDone();
    }

    // Returns true when the key was the drop's.
    function key(e) {
      if (!active) return false;
      if (hold) return false;   // the title and the briefing have the keys
      if (e.code === 'Escape') {
        if (phase === 'fall' || phase === 'chute') return false;
        finish(); return true;
      }
      if (e.code === 'Tab' && !e.repeat) { finish(); return true; }
      if (phase === 'intro') { if (!e.repeat) startGame(); return true; }   // any key: straight to the game
      keys.add(e.code);
      if (e.code === 'Space' && !e.repeat) pullChute();
      return true;
    }
    function keyUp(e) { keys.delete(e.code); }

    const v = new THREE.Vector3();
    function step(dt) {
      if (!active) return;
      t += dt;
      wind();   // playtest 7: the wind bed follows the fall
      if (banner && (banner.t -= dt) <= 0) banner = null;
      if (line && (line.t -= dt) <= 0) line = null;
      spottedFlash = Math.max(0, spottedFlash - dt);
      if (phase === 'intro') {
        if (hold) { t = 0; holdT += dt; } else alt -= (S.introAlt - S.alt0) / S.introTime * dt;
        const k = Math.max(0, Math.min(1, (alt - S.alt0) / (S.introAlt - S.alt0)));   // 1 at the top, 0 at the game
        scene.fog.near = 70 + 90 * k; scene.fog.far = 260 + 440 * k;
        // lightning: a forked bolt somewhere in the storm, thunder a beat later
        storm(dt);
        rush(dt, hold ? S.rain.intro * .45 : S.rain.intro, .3);
        tickWreaths(dt);
        if (alt <= S.alt0) startGame();
        player.x = x; player.y = z; player.moving = false; player.running = false;
        return;
      }
      if (phase === 'fall' || phase === 'chute') {
        storm(dt);   // the storm goes on round him all the way down
        const up = steerY(), side = steerX();
        const steer = phase === 'fall' ? S.steer : S.steer * .5;
        x += (right.x * side + fwd.x * up) * steer * dt;
        z += (right.z * side + fwd.z * up) * steer * dt;
        // a gentle pull toward the shed; much stronger near the ground so every drop ends in room 1
        const pull = alt < 25 ? Math.min(1, dt * (phase === 'chute' ? 2.2 : 1.4)) : 0;
        x += (target.x - x) * pull; z += (target.z - z) * pull;
        if (alt >= 25) { const dx = target.x - x, dz = target.z - z, d = Math.hypot(dx, dz) || 1; x += dx / d * S.pull * dt; z += dz / d * S.pull * dt; }
        const prev = alt;
        alt -= (phase === 'fall' ? S.fall : chute === 'early' ? S.earlyFall : S.chuteFall) * dt;
        for (const r of rings) if (!r.hit && prev >= r.h && alt < r.h && Math.hypot(x - r.x, z - r.z) < S.ringRadius) {
          r.hit = true; ringsHit++; sfx.unlocked && sfx.unlocked(); r.fairy.color.set(0xffe6a0); r.sparkle = .6;   // the lights come on
          if (!r.art.visible) burst(rings.indexOf(r), phase === 'fall' ? S.fall : S.chuteFall);   // the 3D payoff (Luke's sheet has its own)
          const [kind, amount, text] = S.wreathPay[ringsHit - 1];
          combat.ammo[kind] = (combat.ammo[kind] || 0) + amount; say(text, '#ffe08a', 1.8);
        }
        // searchlights
        lights.forEach(L => {
          const tilt = .34 + .16 * Math.sin(t * .7 + L.i * 2.1), a = t * (L.i % 2 ? .45 : -.38) + L.i * 1.9;
          L.dir.set(Math.sin(tilt) * Math.cos(a), Math.cos(tilt), Math.sin(tilt) * Math.sin(a)).normalize();
          L.mesh.quaternion.setFromUnitVectors(UP, L.dir);
          v.set(x - L.mesh.position.x, alt + 1, z - L.mesh.position.z);
          const along = v.dot(L.dir);
          const caught = along > 0 && v.addScaledVector(L.dir, -along).length() < along * S.beamRadius / S.beamHeight * 1.1;
          L.mesh.material.color.setHex(caught ? BEAM_HOT : BEAM); L.core.material.color.setHex(caught ? BEAM_HOT : BEAM);
          if (caught && spottedFlash <= 0 && phase === 'fall') { spotted = true; spottedFlash = 1.2; sfx.spot(); say('SPOTTED! NO 1UP THIS TIME', '#f66', 1.4); }
        });
        if (phase === 'fall' && alt <= S.lateAt) { alt = 0; land(); }
        else if (alt <= 0) { alt = 0; land(); }
        if (prev > 2.4 && alt <= 2.4 && chute && chute !== 'perfect') smash();
        if (phase === 'landed') rush(dt, 0, 0); else rush(dt, phase === 'fall' ? S.rain.fall : S.rain.chute, phase === 'fall' ? .32 : .2);
      } else if (phase === 'landed') {
        stormCalm(dt); rush(dt, 0, 0);
        if (t > S.landHold && !fadeOut && !partBTriggered) fadeOut = S.fadeTime;
      }
      if (fadeOut > 0 && (fadeOut -= dt) <= 0) { fadeOut = 0; finish(); return; }
      tickWreaths(dt);
      // shards
      const a = shardGeo.attributes.position.array;
      for (let i = 0; i < 30; i++) {
        const s = shards[shards.length - 30 + i];
        if (!s) { a[i * 3 + 1] = -50; continue; }
        s.t -= dt; s.vy -= 9 * dt; s.x += s.vx * dt; s.y = Math.max(.02, s.y + s.vy * dt); s.z += s.vz * dt;
        a[i * 3] = s.x; a[i * 3 + 1] = s.t > 0 ? s.y : -50; a[i * 3 + 2] = s.z;
      }
      shardGeo.attributes.position.needsUpdate = true;
      player.x = x; player.y = z; player.moving = false; player.running = false;
    }

    // After visuals.update has posed Santa for the ground: lift him into the sky and pose the fall.
    let bank = 0, pitch = 0;
    function pose(dt) {
      if (!active) return;
      santa.position.y = alt;
      const r = santa.userData.rig;
      if (r && r.sack) { r.sack.root.visible = false; if (r.sack.strap) r.sack.strap.visible = false; }   // no sack in the sky
      if (r && !suit && phase !== 'landed') dress(r);
      const air = phase === 'fall' || phase === 'intro' || phase === 'chute';
      const steer = phase === 'fall' ? 1 : phase === 'chute' ? .5 : 0;
      const blend = 1 - Math.exp(-8 * dt);
      bank += (steerX() * steer * .36 - bank) * blend;
      pitch += (steerY() * steer * .18 - pitch) * blend;
      santa.scale.setScalar(air ? S.santaScale : 1);
      const ft = performance.now() / 1000 * S.flapRate, wind = phase === 'chute' ? .35 : 1;
      if (suit) {
        suit.flaps.forEach((f, i) => { f.m.rotation.x = f.base * wind + Math.sin(ft + i * 1.7) * .45 * wind + Math.sin(ft * 2.3 + i) * .15 * wind; f.m.visible = air; });
      }
      if (phase === 'fall' || phase === 'intro') {
        santa.rotation.order = 'YXZ';
        santa.rotation.x = 1.3 + pitch + Math.sin(t * 3) * .05; santa.rotation.z = bank + Math.sin(t * 1.7) * .1;   // yaw set after the camera, below
        if (r) {   // spread-eagle: a jumping jack, arms high and wide, legs apart, all of it buffeted
          r.arms.forEach((arm, i) => { const sd = i ? 1 : -1;   // outward: arm 1 is on +x
            arm.rotation.set(-.35 + Math.sin(ft * .5 + i) * .05, 0, sd * (2.05 + Math.sin(ft * .7 + i * 2) * .07));
            arm.userData.lower && arm.userData.lower.rotation.set(-.3, 0, 0); });
          r.legs.forEach((leg, i) => { const sd = i ? 1 : -1;
            leg.rotation.set(.25 + Math.sin(ft * .6 + i * 3) * .05, 0, sd * (.62 + Math.sin(ft * .8 + i) * .05));
            leg.userData.lower && leg.userData.lower.rotation.set(.35, 0, 0); });
          if (r.hat) r.hat.rotation.x = -.5 + Math.sin(ft * 1.1) * .25;     // the hat streams back
          if (r.beard) r.beard.rotation.x = -.35 + Math.sin(ft * 1.3) * .12; // and so does the beard
        }
      } else if (phase === 'chute') {
        santa.rotation.order = 'YXZ';
        santa.rotation.x = pitch; santa.rotation.z = bank + Math.sin(t * (chute === 'early' ? 2.2 : 1.3)) * (chute === 'early' ? .22 : .08);
        if (r) { r.arms.forEach(arm => arm.rotation.set(-2.7, 0, 0)); r.legs.forEach((leg, i) => leg.rotation.set(i ? .25 : -.1, 0, 0)); }
        canopy.position.set(x, alt, z);
        canopy.rotation.order = 'YXZ'; canopy.rotation.y = Math.atan2(x - camera.position.x, z - camera.position.z);
        canopy.rotation.x = pitch * .5; canopy.rotation.z = santa.rotation.z;
      } else if (phase === 'landed') {
        santa.rotation.x = outcome === 'late' ? Math.max(0, 1.4 - t * 1.6) : 0; santa.rotation.z = 0;
        santa.position.y = 0;
      }
      // Rudolph's nose: three red blinks once he's down
      if (nose > 0) {
        nose -= dt;
        const on = Math.sin(nose * 12) > 0;
        noseLight.position.set(x, .9, z); noseLight.intensity = on ? 3 : 0;
        noseBall.position.set(x + .35, .85, z + .35); noseBall.visible = on;
      } else { noseLight.intensity = 0; noseBall.visible = false; }
      // the camera: early in the fall it looks out over the island (north, task 128)
      // from behind him, then swings round to above and behind on the game camera's
      // side, closer as he nears the roof.
      const dist = phase === 'landed' ? 13 : Math.max(10, 9 + alt * .12);
      const vista = phase === 'fall' || phase === 'intro' ? Math.min(1, Math.max(0, (alt - S.vistaUntil) / (S.alt0 - 8 - S.vistaUntil))) : 0;
      const k = vista * vista * (3 - 2 * vista);
      const nearX = x + back.x * dist, nearY = alt + .8 + back.y * dist, nearZ = z + back.z * dist;
      camera.position.set(nearX + (x + 3 - nearX) * k, nearY + (alt + 7 - nearY) * k, nearZ + (z + 15 - nearZ) * k);
      camera.lookAt(x + (-6) * k, alt * .92 + (alt - 30 - alt * .92) * k, z + (-55) * k);
      if (phase === 'intro') {   // higher and steeper: the island below, him a speck falling into it
        const q = Math.max(0, Math.min(1, (alt - S.alt0) / (S.introAlt - S.alt0)));
        camera.position.set(x + 3, alt + 7 + 9 * q, z + 15 + 6 * q);
        camera.lookAt(x - 6 - 4 * q, alt - 30 - 60 * q, z - 55 + 25 * q);
      }
      camera.updateMatrixWorld();
      if (boltMesh.visible) drawBolt(camera, flash);   // the bolt's ribbons face this frame's camera
      // head (his local +z once he's pitched forward) points away from the camera
      if (phase === 'fall' || phase === 'chute' || phase === 'intro') santa.rotation.y = Math.atan2(x - camera.position.x, z - camera.position.z);
      drawArt(dt);
    }

    // The HUD: altimeter, rings, prompts, outcome, and the fades.
    function draw(ctx, w, h) {
      const fs = Math.max(12, Math.floor(h / 28));
      hudBox = null;
      ctx.save(); ctx.textAlign = 'center';
      const text = (s, y, size, color) => { ctx.font = `bold ${Math.floor(fs * size)}px monospace`; ctx.fillStyle = '#000';
        ctx.fillText(s, w / 2 + 1, y + 2); ctx.fillStyle = color; ctx.fillText(s, w / 2, y); };
      if (active && phase === 'intro' && hold === 'title') {   // the title card, over the storm (only with the front end's own off: see TITLE)
        titleCard(ctx, w, h, fs, Math.min(1, holdT / 1.5), holdT, !!window.PortGamepad?.enabled);
        if (flashA > .01) { ctx.fillStyle = `rgba(200,215,255,${flashA})`; ctx.fillRect(0, 0, w, h); }
      }
      if (active && phase === 'intro' && hold === 'call' && flashA > .01) { ctx.fillStyle = `rgba(200,215,255,${flashA})`; ctx.fillRect(0, 0, w, h); }
      if (active && phase === 'intro' && !hold) {
        const q = Math.max(0, Math.min(1, (S.introAlt - alt) / (S.introAlt - S.alt0)));   // 0 at the top, 1 at the game
        const a = Math.min(1, Math.max(0, (q - .15) * 4)) * Math.min(1, Math.max(0, (.92 - q) * 6));
        if (a > 0) {
          ctx.globalAlpha = a;
          if (window.PortFrontend && PortFrontend.drawDoomText) {
            ctx.textBaseline = 'alphabetic';
            PortFrontend.drawDoomText(ctx, 'LITTLE ST. NICK', w / 2, h * .8, fs * 2.4, {maxWidth: w - fs * 3, letterSpacing: .06});
          } else {
            ctx.font = `900 ${Math.floor(fs * 2.1)}px ${TITLE.doom}`; ctx.fillStyle = '#bfeaff'; ctx.fillText('LITTLE ST. NICK', w / 2, h * .8);
          }
          ctx.font = `${Math.floor(fs * .7)}px monospace`; ctx.fillStyle = '#9aa7bd'; ctx.fillText('THE DEEP CARIBBEAN  ·  CHRISTMAS EVE  ·  02:00', w / 2, h * .8 + fs * 1.4);
          ctx.globalAlpha = 1;
        }
        if (flashA > .01) { ctx.fillStyle = `rgba(200,215,255,${flashA})`; ctx.fillRect(0, 0, w, h); }
        if (t > 1.5) { ctx.font = `${Math.floor(fs * .6)}px monospace`; ctx.fillStyle = 'rgba(200,210,230,.5)'; ctx.fillText(window.PortGamepad?.enabled ? 'A: START · START: SKIP' : 'ANY KEY: START · ESC: SKIP', w / 2, h - fs); }
      }
      if (active && phase !== 'intro') {
        if (t < 2.5 && phase === 'fall') {
          if (window.PortFrontend && PortFrontend.drawDoomText) {
            ctx.textBaseline = 'middle';
            PortFrontend.drawDoomText(ctx, 'THE DROP', w / 2, h * .16, fs * 2.2, {maxWidth: w - fs * 4, letterSpacing: .08});
          } else text('THE DROP', h * .16, 1.6, '#f6efe0');
        }
        if (phase === 'fall') text(window.PortGamepad?.enabled ? 'LEFT STICK STEER · A: PULL THE CHUTE · START: PAUSE' : 'WASD / ARROWS STEER · STAY OUT OF THE LIGHTS · SPACE: PULL THE CHUTE · ESC: PAUSE · TAB: SKIP', h - fs * 1.4, .7, '#cfd8e0');
        // altimeter
        const bx = w - fs * 3, by = h * .18, bh = h * .6, bw = fs * .8;
        const Y = a => by + bh * (1 - a / S.alt0);
        ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillRect(bx, by, bw, bh);
        ctx.fillStyle = 'rgba(80,220,110,.75)'; ctx.fillRect(bx, Y(S.green[1]), bw, Y(S.green[0]) - Y(S.green[1]));
        ctx.fillStyle = 'rgba(240,80,60,.75)'; ctx.fillRect(bx, Y(S.lateAt + 6), bw, Y(0) - Y(S.lateAt + 6));
        ctx.fillStyle = '#fff'; ctx.fillRect(bx - fs * .3, Y(alt) - 2, bw + fs * .6, 4);
        ctx.font = `bold ${Math.floor(fs * .7)}px monospace`; ctx.fillText(Math.round(alt * 10) + ' FT', bx + bw / 2, by - fs * .5);
        if (phase === 'fall' && alt <= S.green[1] && alt >= S.green[0]) text('PULL!', h * .3, 1.4, '#8f8');
        ctx.textAlign = 'left'; ctx.font = `bold ${Math.floor(fs * .8)}px monospace`; ctx.fillStyle = '#f6efe0';
        const count = 'WREATHS ' + ringsHit + '/' + rings.length;
        ctx.fillText(count, fs, fs * 1.6);
        let right = fs + ctx.measureText(count).width, bottom = fs * 2.4;   // task 238 (review): what this corner holds (hudBox)
        const big = artOn() && pack.sheet('drop/wreath_large');   // task 207: Luke's large wreath, one a wreath: lit once he's been through it
        if (big && big.ready) {
          const c = big.cell[0], sz = fs * 1.8; ctx.imageSmoothingEnabled = false;
          for (let i = 0; i < rings.length; i++) ctx.drawImage(big.image, i < ringsHit ? c : 0, 0, c, c, fs + i * sz * 1.05, fs * 2, sz, sz);
          right = Math.max(right, fs + (rings.length - 1) * sz * 1.05 + sz); bottom = fs * 2 + sz;
        }
        hudBox = {x: fs, y: fs * .6, w: right - fs, h: bottom - fs * .6};
        ctx.textAlign = 'center';
        if (spottedFlash > 0) { ctx.fillStyle = `rgba(255,80,40,${spottedFlash * .18})`; ctx.fillRect(0, 0, w, h); }
        if (phase !== 'landed' && flashA > .01) { ctx.fillStyle = `rgba(200,215,255,${flashA * .7})`; ctx.fillRect(0, 0, w, h); }   // the storm's flashes, all the way down
        const nextRing = (phase === 'fall' || phase === 'chute') ? rings.find(r => !r.hit && r.h < alt + 2) : null;
        if (nextRing && camera) {
          camera.updateMatrixWorld();
          const proj = new THREE.Vector3(nextRing.x, nextRing.h, nextRing.z).project(camera);
          let vx = proj.x * (w * .5), vy = -proj.y * (h * .5);
          if (proj.z > 1) { vx = -vx; vy = -vy; }
          const dist2 = Math.hypot(vx, vy), minR = Math.min(w, h) * .14;
          if (dist2 > minR) {
            const ang = Math.atan2(vy, vx), rad = Math.min(minR * 1.15, dist2 * .45);
            const cx = w * .5 + Math.cos(ang) * rad, cy = h * .5 + Math.sin(ang) * rad, sz = Math.max(7, fs * .55);
            ctx.save();
            ctx.translate(cx, cy); ctx.rotate(ang);
            ctx.globalAlpha = .72;
            ctx.fillStyle = 'rgba(225, 42, 54, .88)'; ctx.strokeStyle = 'rgba(12, 8, 10, .85)'; ctx.lineWidth = 2;
            ctx.beginPath(); ctx.moveTo(sz, 0); ctx.lineTo(-sz * .65, -sz * .72); ctx.lineTo(-sz * .25, 0); ctx.lineTo(-sz * .65, sz * .72); ctx.closePath();
            ctx.fill(); ctx.stroke();
            ctx.restore();
          }
        }
      }
      if (banner) text(banner.text, h * .38, 1.15, banner.color);
      if (line) { ctx.font = `${Math.floor(fs * .85)}px monospace`; const tw = ctx.measureText(line.text).width + fs;
        ctx.fillStyle = 'rgba(0,0,0,.65)'; ctx.fillRect(w / 2 - tw / 2, h * .7 - fs, tw, fs * 1.4); ctx.fillStyle = '#fff'; ctx.fillText(line.text, w / 2, h * .7); }
      const fade = fadeOut > 0 ? 1 - fadeOut / S.fadeTime : fadeIn > 0 ? fadeIn / S.fadeTime : 0;
      if (fade > 0) { ctx.fillStyle = `rgba(0,0,0,${fade})`; ctx.fillRect(0, 0, w, h); }
      ctx.restore();
    }
    // fades and lingering banners keep drawing for a moment after the hand-over
    function tick(dt) {
      if (active) return;
      if (fadeIn > 0) fadeIn = Math.max(0, fadeIn - dt);
      if (banner && (banner.t -= dt) <= 0) banner = null;
      if (line && (line.t -= dt) <= 0) line = null;
    }

    if (!active) root.visible = false;
    return {key, keyUp, step, pose, draw, tick, camera, finish,
      get active() { return active; }, get showing() { return active || fadeIn > 0 || !!banner || !!line; },
      get hudBox() { return active ? hudBox : null; },   // task 238 (review): for index.html's liveAvoid (draw() runs every frame the Drop does)
      get phase() { return phase; }, get alt() { return alt; }, get outcome() { return outcome; }, get spotted() { return spotted; },
      get ringsHit() { return ringsHit; }, settings: S, get art() { return {on: diver.visible, frame: artFrame, wreaths: rings.map(r => r.art.visible)}; },
      noseLight, noseBall,   // task 175: the Rudolph Protocol's nose (blackout.js) once the Drop's done
      get hold() { return hold; }, set hold(v) { if (v !== hold) holdT = 0; hold = v || null; }};
  }
  return {create, TITLE, titleCard};
}());
