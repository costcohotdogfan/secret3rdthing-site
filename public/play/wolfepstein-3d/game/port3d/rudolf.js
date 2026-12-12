// Task 179, RUDOLF: Red Ultraviolet Dark Operational Light Fixture (Jamie, 2026-11-11). The glowing
// red disc on Santa's chest rig in every cutscene frame is the light he sees by once the Rudolph
// Protocol (task 175, blackout.js) puts the lights out. blackout.js still owns the dark, the zone, the
// N toggle and the light's range; this file owns the lamp itself:
//   - the disc (housing, bezel, emissive core), a flare and bloom sprite, and blackout's one red point
//     light (drop.js's, reused: no new light, so no shader recompiles; same range and pulse as 175's)
//   - the look: the red wash, a faint UV sheen on glossy materials, dust and breath in the beam, and a
//     rim of light round his shoulders when he has his back to the camera
//   - the acronym card, typed out the first time it comes on in the dark (sound.js rudolf /
//     rudolfTick, dialogue.js moments.rudolf_card for Santa's hushed line)
//   - the cost: in the blackout zone, with the lamp on, any guard within SETTINGS.costRadius tiles makes
//     player.lit true (stealth.js's floodlight flag: seen LIT_RANGE further off). SETTINGS.cost or
//     #rudolfcost=0 turns it off. Nothing else here touches gameplay.
//
// Everything is placed from one function, PortRudolf.anchor(playerPos, facing), so the lamp follows the
// player's world position, not a rig bone (task 180 swaps Santa's rig for billboard sprites).
window.PortRudolf = (function () {
  'use strict';
  const hash = new URLSearchParams(location.hash.slice(1));
  const SETTINGS = {
    // the anchor: where the disc sits on the rig, from Santa's feet (tiles / world units)
    chestHeight: 1.14, chestForward: .335, chestSide: .1,
    lightForward: .7,          // the point light, .7 tile out along the beam (on the lens it blows out his front)
    discRadius: .062,
    colorOn: 0xff2a22, colorOff: 0x3a0a0a,
    flare: .42, bloom: 1.9, bloomOpacity: .5, streak: 1.2,   // sprite sizes (world units) and the bloom's strength
    rim: 1.25, rimOpacity: .85, // the shoulder rim from behind: a ring at his chest that only shows past his outline
    sheen: 0x6a3cff, sheenAmount: .16,   // UV: a violet emissive on glossy materials inside the glow
    dust: 34, dustReach: 1.9, dustSize: 3.2,   // motes in the beam (px: the overhead camera is orthographic)
    breathEvery: [3.2, 4.6], breathLife: 1.7,  // seconds
    card: true, cardType: 34, cardHold: 4.2,   // letters a second; seconds on screen once typed
    // the cost (task 179 item 3): the light that lets you see is the light they shoot at
    cost: hash.get('rudolfcost') !== '0',
    costRadius: Number(hash.get('rudolfradius')) || 2.5,
  };
  const ACRONYM = 'R.U.D.O.L.F.', NAME = 'Red Ultraviolet Dark Operational Light Fixture';
  const CARD_TEXT = ACRONYM + ' — ' + NAME;

  // The one placement function: Santa's world position (x, y on the tile grid) and facing (radians, the
  // player.angle convention) to the lamp's world position and the directions round it (three.js x / z).
  function anchor(playerPos, facing, out = {}) {
    const fx = Math.cos(facing), fz = Math.sin(facing), sx = -fz, sz = fx;   // forward and his right
    const S = SETTINGS;
    out.x = playerPos.x + fx * S.chestForward + sx * S.chestSide;
    out.y = S.chestHeight;
    out.z = playerPos.y + fz * S.chestForward + sz * S.chestSide;
    out.fx = fx; out.fz = fz; out.sx = sx; out.sz = sz;
    out.lx = out.x + fx * S.lightForward; out.lz = out.z + fz * S.lightForward;   // the light
    return out;
  }

  function glowTexture(THREE, draw, w = 128, h = 128) {
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    draw(cv.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
  }

  function create(THREE, scene, opts) {
    const {player, santa, light, sfx, world, hud} = opts;
    const S = SETTINGS;
    const additive = (map, extra = {}) => new THREE.SpriteMaterial({map, color: 0xffffff, transparent: true, depthWrite: false,
      blending: THREE.AdditiveBlending, fog: false, ...extra});

    // The disc: a dark housing, a steel bezel and the lens (self-lit, so it burns through the dark pass).
    const lamp = new THREE.Group(); lamp.name = 'rudolf'; scene.add(lamp);
    const housing = new THREE.Mesh(new THREE.CylinderGeometry(S.discRadius * 1.25, S.discRadius * 1.3, .05, 18),
      new THREE.MeshLambertMaterial({color: 0x17191e}));
    housing.rotation.x = Math.PI / 2; lamp.add(housing);
    const bezel = new THREE.Mesh(new THREE.TorusGeometry(S.discRadius * 1.08, .011, 6, 20),
      new THREE.MeshLambertMaterial({color: 0xb9c0c8, emissive: 0x2a2f36}));
    bezel.position.z = .026; lamp.add(bezel);
    const coreMat = new THREE.MeshBasicMaterial({color: S.colorOff, fog: false});
    const core = new THREE.Mesh(new THREE.CircleGeometry(S.discRadius, 20), coreMat);
    core.position.z = .027; core.userData.glow = true; lamp.add(core);
    const hot = new THREE.Mesh(new THREE.CircleGeometry(S.discRadius * .45, 14), new THREE.MeshBasicMaterial({color: 0xffd2c8, fog: false, transparent: true, opacity: 0}));
    hot.position.z = .029; hot.userData.glow = true; lamp.add(hot);
    const tab = new THREE.Mesh(new THREE.BoxGeometry(.05, .03, .03), new THREE.MeshLambertMaterial({color: 0x9aa2ab}));
    tab.position.set(0, S.discRadius * 1.35, 0); lamp.add(tab);   // the switch on top, as in the reference frames
    for (const m of [housing, bezel, tab]) { m.castShadow = false; m.receiveShadow = true; }

    // Flare and bloom: a hot point with a short anamorphic streak, and a wide soft bloom whose edges spill
    // past his silhouette (it depth-tests, so from behind only the spill shows).
    const flareTex = glowTexture(THREE, (c, w, h) => {
      const g = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
      g.addColorStop(0, 'rgba(255,240,235,1)'); g.addColorStop(.12, 'rgba(255,120,100,.95)');
      g.addColorStop(.35, 'rgba(255,40,30,.35)'); g.addColorStop(1, 'rgba(255,0,0,0)');
      c.fillStyle = g; c.fillRect(0, 0, w, h);
      const s = c.createLinearGradient(0, 0, w, 0);
      s.addColorStop(0, 'rgba(255,40,30,0)'); s.addColorStop(.5, 'rgba(255,170,150,.8)'); s.addColorStop(1, 'rgba(255,40,30,0)');
      c.fillStyle = s; c.fillRect(0, h / 2 - 1.5, w, 3);
    });
    const bloomTex = glowTexture(THREE, (c, w, h) => {
      const g = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
      g.addColorStop(0, 'rgba(255,60,45,.9)'); g.addColorStop(.3, 'rgba(255,30,20,.35)'); g.addColorStop(1, 'rgba(255,0,0,0)');
      c.fillStyle = g; c.fillRect(0, 0, w, h);
    });
    // The rim: the lamp's light spilling round his shoulders when his back is to the camera. A tight
    // bright ring at the chest, depth-tested: his body hides the middle, so only a red edge round his
    // outline shows (where the light would catch the fur trim and the sack).
    const rimTex = glowTexture(THREE, (c, w, h) => {
      const g = c.createRadialGradient(w / 2, h / 2, w * .1, w / 2, h / 2, w / 2);
      g.addColorStop(0, 'rgba(255,110,90,1)'); g.addColorStop(.42, 'rgba(255,60,40,.9)'); g.addColorStop(.62, 'rgba(255,30,20,.25)'); g.addColorStop(1, 'rgba(255,0,0,0)');
      c.fillStyle = g; c.fillRect(0, 0, w, h);
    });
    const flare = new THREE.Sprite(additive(flareTex)); flare.scale.set(S.flare * S.streak, S.flare, 1);
    const bloom = new THREE.Sprite(additive(bloomTex, {opacity: S.bloomOpacity})); bloom.scale.set(S.bloom, S.bloom, 1);
    const rim = new THREE.Sprite(additive(rimTex)); rim.scale.set(S.rim, S.rim * .9, 1);
    for (const sp of [flare, bloom, rim]) { sp.userData.glow = true; sp.renderOrder = 4; sp.visible = false; sp.frustumCulled = false; scene.add(sp); }
    rim.renderOrder = 5;

    // Dust and breath: one additive point cloud, coloured (and so faded) per point.
    const N = S.dust, B = 18, total = N + B;
    const pos = new Float32Array(total * 3), col = new Float32Array(total * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const motes = new THREE.Points(geo, new THREE.PointsMaterial({size: S.dustSize, sizeAttenuation: false, vertexColors: true, transparent: true,
      depthWrite: false, blending: THREE.AdditiveBlending, fog: false}));
    motes.frustumCulled = false; motes.visible = false; motes.renderOrder = 2; scene.add(motes);
    // dust in Santa's frame: [forward, side, height, phase]
    const dust = Array.from({length: N}, () => [.25 + Math.random() * S.dustReach, (Math.random() - .5) * 1.4, .25 + Math.random() * 1.4, Math.random() * 7]);
    const breath = Array.from({length: B}, () => ({t: 99, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0}));
    let breathIn = S.breathEvery[0];

    // UV sheen: glossy things (wet puddles, painted barrels, brass, staff vests' reflective bands, hard hats)
    // get a faint violet emissive while the lamp's on. The dark pass blacks out all but the glow round
    // Santa, so it only reads near him. Uniform changes only (no recompiles); restored exactly.
    const glossy = new Map();
    const wm = (world && world.materials) || {};
    const gloss = m => m && m.emissive && (m.userData.gloss || m === wm.puddle || m === wm.barrel || (m.roughness !== undefined && m.roughness < .4));
    scene.traverse(o => { if (o.isMesh) for (const m of [].concat(o.material)) if (gloss(m) && !glossy.has(m)) glossy.set(m, null); });
    const violet = new THREE.Color(S.sheen), tmp = new THREE.Color();
    let sheenOn = 0;
    function setSheen(k) {
      if (k <= 0 && !sheenOn) return;
      for (const [m, base] of glossy) {
        if (k <= 0) { if (base) { m.emissive.setHex(base.c); m.emissiveIntensity = base.k; } continue; }
        const b = base || {c: m.emissive.getHex(), k: m.emissiveIntensity};
        if (!base) glossy.set(m, b);
        m.emissive.setHex(b.c).multiplyScalar(b.k).add(tmp.copy(violet).multiplyScalar(k)); m.emissiveIntensity = 1;
      }
      sheenOn = k > 0 ? k : 0;
      if (!sheenOn) for (const m of glossy.keys()) glossy.set(m, null);
    }

    // The acronym card: once per game, the first time the lamp's on in the dark (after any call).
    const card = document.createElement('div');
    Object.assign(card.style, {position: 'absolute', left: '50%', top: '17%', transform: 'translateX(-50%)', width: 'max-content', maxWidth: '92%', display: 'none',
      padding: '10px 18px 9px', background: 'rgba(14,3,4,.86)', border: '1px solid #ff3a2c', boxShadow: '0 0 18px rgba(255,40,30,.45), inset 0 0 12px rgba(255,40,30,.18)',
      color: '#ffd9d2', font: 'bold 17px monospace', letterSpacing: '.06em', textAlign: 'center', whiteSpace: 'pre-wrap', pointerEvents: 'none', zIndex: 3});
    const cardTitle = document.createElement('div'), cardLine = document.createElement('div');
    Object.assign(cardLine.style, {marginTop: '7px', font: 'italic 13px monospace', color: '#ff9c8c', letterSpacing: '.02em', minHeight: '1em'});
    card.append(cardTitle, cardLine);
    (hud || document.body).appendChild(card);
    const moment = () => (typeof Dialogue !== 'undefined' && Dialogue.moments && Dialogue.moments.rudolf_card) || ['santa', '', null];
    const cs = {state: 'waiting', t: 0, typed: '', shown: false, voice: null};
    // Playtest 7 (the 12-minute Elfcom lock): this card's line went out the moment the card was typed, straight over
    // the first line of the live call the blackout itself had just started (rudolph_protocol); `ready` only knew about
    // full-screen calls (Elfcom.active), so a live one did not hold it. sound.js paused the call's voice to make room
    // and elfcom.js waited for ever for it to end. Now: the card waits for ANY call to finish (and anything queued),
    // and its line is only said into a free channel: if a call starts while it types, the line waits for the call
    // while the card is still up, and is dropped (the words stay on the card) if the card goes first. sound.js and
    // elfcom.js are both fixed as well; this is the third lock on the same door.
    const onCall = () => { try { return !!(window.Elfcom && (Elfcom.live || Elfcom.active)); } catch (e) { return false; } };
    function sayLine() {
      if (!cs.voice || onCall()) return;
      const clip = cs.voice; cs.voice = null;
      if (window.WE && WE.voice) WE.voice(clip, .7);   // a quip's rank on the channel: refused (null) if a call's line has it after all
    }
    function updateCard(dt, ready) {
      if (cs.state === 'waiting') {
        if (!S.card || !ready || onCall()) return;
        cs.state = 'typing'; cs.t = 0; cs.shown = true; card.style.display = 'block'; card.style.opacity = '1';
        cardTitle.textContent = ''; cardLine.textContent = '';
        sfx && sfx.rudolf && sfx.rudolf();
      }
      if (cs.state === 'typing') {
        cs.t += dt;
        const n = Math.min(CARD_TEXT.length, Math.floor(Math.max(0, cs.t - .45) * S.cardType));   // after the power-up click
        if (n > cs.typed.length) {
          cs.typed = CARD_TEXT.slice(0, n);
          // the untyped rest is laid out but hidden, so the card is its full size from the first letter
          const rest = document.createElement('span'); rest.style.visibility = 'hidden'; rest.textContent = CARD_TEXT.slice(n + 1);
          cardTitle.textContent = cs.typed + (n < CARD_TEXT.length ? '█' : ''); cardTitle.appendChild(rest);
          if (CARD_TEXT[n - 1] !== ' ' && sfx && sfx.rudolfTick) sfx.rudolfTick();
        }
        if (n >= CARD_TEXT.length) {
          cs.state = 'holding'; cs.t = 0;
          const [, text, clip] = moment();
          cardLine.textContent = text ? '“' + text + '”' : '';
          cs.voice = clip || null; sayLine();
        }
      } else if (cs.state === 'holding') {
        cs.t += dt;
        if (cs.voice && cs.t <= S.cardHold) sayLine(); else cs.voice = null;   // a call came up while it typed: after the call, or not at all
        if (cs.t > S.cardHold) card.style.opacity = String(Math.max(0, 1 - (cs.t - S.cardHold) / .6));
        if (cs.t > S.cardHold + .6) { cs.state = 'done'; card.style.display = 'none'; }
      }
    }

    const at = {}, cam = new THREE.Vector3();
    let time = 0, exposed = false, floodLit = false;
    // state: {dark (0..1), on, visible (Santa's on screen in the sneak view), reach, intensity, pulse, camera,
    // ready (the card may start: no call or pause), inZone}
    function update(dt, st) {
      time += dt;
      anchor(player, player.angle, at);
      const show = st.visible, k = st.dark * (st.on ? 1 : 0);
      lamp.visible = show;
      lamp.position.set(at.x, at.y, at.z);
      lamp.rotation.set(0, Math.PI / 2 - player.angle, 0);
      coreMat.color.setHex(k > 0 ? S.colorOn : S.colorOff);
      hot.material.opacity = k * st.pulse;
      // the light: blackout's, moved to the lens (its range, decay and intensity are set by blackout.js)
      if (st.dark > 0) light.position.set(at.lx, at.y, at.lz);   // only while it's blackout's (drop.js lands with it)
      const glow = show && k > 0;
      flare.visible = bloom.visible = glow;
      if (glow) {
        const p = .85 + .15 * st.pulse;
        flare.position.set(at.x + at.fx * .04, at.y, at.z + at.fz * .04); flare.material.opacity = k * p;
        bloom.position.copy(flare.position); bloom.material.opacity = S.bloomOpacity * k * p;
      }
      // from behind: how much his back is to the camera (0 side-on or facing it, 1 straight away)
      let away = 0;
      if (st.camera) { st.camera.getWorldPosition(cam); const dx = player.x - cam.x, dz = player.y - cam.z, l = Math.hypot(dx, dz) || 1; away = (dx * at.fx + dz * at.fz) / l; }
      rim.visible = glow && away > .05;
      if (rim.visible) { rim.position.set(player.x + at.fx * .3, 1.2, player.y + at.fz * .3); rim.material.opacity = S.rimOpacity * k * Math.min(1, away * 1.6); }
      // dust and breath
      motes.visible = glow;
      if (glow) {
        let i = 0;
        for (const d of dust) {
          d[3] += dt * .35;
          const f = d[0] + Math.sin(d[3] * 1.3) * .05, s = d[1] + Math.sin(d[3] * .9 + 2) * .08, h = d[2] + Math.sin(d[3] * .7) * .1;
          pos[i * 3] = player.x + at.fx * f + at.sx * s; pos[i * 3 + 1] = h; pos[i * 3 + 2] = player.y + at.fz * f + at.sz * s;
          // brightest in the beam: near the lens's line, near the lamp; a slow twinkle
          const off = Math.hypot(s - S.chestSide, h - S.chestHeight) / (.25 + f * .45);
          const b = k * Math.max(0, 1 - off) * Math.max(0, 1 - f / (S.dustReach + .3)) * (.55 + .45 * Math.sin(d[3] * 5.3)) * .9;
          col[i * 3] = b; col[i * 3 + 1] = b * .3; col[i * 3 + 2] = b * .26; i++;
        }
        breathIn -= dt;
        if (breathIn <= 0) {
          breathIn = S.breathEvery[0] + Math.random() * (S.breathEvery[1] - S.breathEvery[0]);
          breath.forEach((b, j) => {
            b.t = -j * .025; b.x = player.x + at.fx * .3; b.y = 1.52; b.z = player.y + at.fz * .3;
            const sp = .35 + Math.random() * .25, a = (Math.random() - .5) * .7;
            b.vx = (at.fx * Math.cos(a) - at.fz * Math.sin(a)) * sp; b.vz = (at.fz * Math.cos(a) + at.fx * Math.sin(a)) * sp; b.vy = -.05 + Math.random() * .12;
          });
        }
        for (const b of breath) {
          b.t += dt;
          const live = b.t > 0 && b.t < S.breathLife;
          if (live) { b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.vx *= .985; b.vz *= .985; }
          const a = live ? k * Math.sin(Math.PI * b.t / S.breathLife) * .42 : 0;
          pos[i * 3] = b.x; pos[i * 3 + 1] = b.y; pos[i * 3 + 2] = b.z;
          col[i * 3] = a; col[i * 3 + 1] = a * .55; col[i * 3 + 2] = a * .52; i++;
        }
        geo.attributes.position.needsUpdate = true; geo.attributes.color.needsUpdate = true;
      }
      setSheen(glow ? S.sheenAmount * k * (.9 + .1 * Math.sin(time * 1.7)) : 0);
      updateCard(dt, glow && st.dark >= .99 && st.ready);
      // the cost: the lit flag stealth.js already reads (floodlights), set after play.js has set it for
      // the floodlights this frame; unlight() hands play.js its own value back before it looks again
      floodLit = !!player.lit;
      exposed = S.cost && k > 0 && st.inZone && st.sneak && !player.inBox && guardWithin(S.costRadius);
      if (exposed) player.lit = true;
      return exposed;
    }
    function guardWithin(r) {
      for (const g of Stealth.guards) {
        if (g.state === 'ko' || g.state === 'dead' || g.bagged || g.offstage) continue;
        if (Math.hypot(g.x - player.x, g.y - player.y) <= r) return true;
      }
      return false;
    }
    // Called straight after Stealth.update: the guards have had their look; the floodlights' own state back.
    function unlight() { if (exposed) { player.lit = floodLit; exposed = false; } }
    function off() {   // lights back on, or the nose option: everything RUDOLF draws goes
      flare.visible = bloom.visible = rim.visible = motes.visible = false;
      coreMat.color.setHex(S.colorOff); hot.material.opacity = 0; setSheen(0);
    }
    return {update, unlight, off, anchor: (p, f) => anchor(p, f), lamp, core, flare, bloom, rim, motes, glossy,
      card: Object.assign(cs, {el: card, text: CARD_TEXT}),
      get exposed() { return exposed; }, get sheen() { return sheenOn; }};
  }
  return {create, anchor, SETTINGS, CARD_TEXT};
}());
