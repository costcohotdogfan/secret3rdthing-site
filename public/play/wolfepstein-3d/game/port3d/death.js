// Santa's death and rebirth, staged in the engine (task 178, "lit too long"; Jamie: "cutscenes of
// Santa dying are hilarious ... Santa can always be reborn in the sack once it's saved, which is
// also a funny cutscene").
//   DEATH: health hits zero -> 'santa:death' {cause, ...}. Slow-mo for DEATH.slow s (the sim runs
//     at DEATH.scale, Santa can't move, nobody shoots a dead man), the camera pushes in, Santa
//     staggers, kneels and goes down, he gets one line out (dialogue.js `dying`, a placeholder
//     until Jamie records them; a 'death' kind in sound.js's quips is played and shown instead once
//     it exists), then the fade.
//   REBIRTH: with a checkpoint saved (sack.js: a save chimney, a level checkpoint, a won deck fight) he
//     comes back from it: 'santa:rebirth', a glow, the chimney shudders (task 189: chimney.js carries
//     the bag's id; a checkpoint with no chimney, the Rudolph Protocol console among them, gets a bag
//     sent for the occasion), Santa climbs out, then 'santa:reborn' {bagId, dark} and play.js's
//     respawn (RESPAWN_GRACE, "New Santa, who dis?"). No cookie spent.
//   THE BOSS FIGHT (opts.restart() true when he dies): the same death staging, then straight back
//     into the current part of the fight (boss.js's checkpoint: the gun, or take-off), with no bag
//     and no climb: 'santa:reborn' {restart: true}. 177's rule, kept through 178's staging.
//   No checkpoint, a wrong kill or the ending's blast: 'santa:gameover' and the SANTA DOWN screen
//     as before (sack.js; R).
// Space / Enter skips either half. Placeholder staging: the pose here is a tilt and a squash. Task
// 180 swaps in the kneel / down frames off the events (detail.timeline has the beats) or
// Port3D.death.beat ('stagger' | 'kneel' | 'down' | 'bag' | 'climb'). The events carry enough for
// cutscenes.js to play a video or a scripted scene instead, later: listen for 'santa:death', read
// detail.cause / by / floor / mode, and call detail.skip() to cut the staging short.
// Task 185: deaths.js is that scripted scene (five death cutscenes by cause, and the rebirth). It is
// loaded from here, and `cut` below is the one hook: the scene it's staging, or null, when all of the
// placeholder staging in this file runs exactly as it did.
(function () {
  const me = document.currentScript;
  if (!me || !me.src || window.PortDeaths) return;
  const s = document.createElement('script'); s.src = me.src.replace(/death\.js(?=$|\?)/, 'deaths.js'); s.async = false;
  document.head.appendChild(s);
}());
window.PortDeath = (function () {
  'use strict';
  const DEATH = {slow: 1.3, scale: .22, kneel: .3, down: .75, flat: 1.2, line: .45, fade: 2.0, end: 2.9, push: .32, eye: .32, roll: .5};
  const REBIRTH = {end: 2.6, fadeIn: .5, bulge: [.25, 1.3], climb: [1.15, 2.2], bag: .8};
  const REBIRTH_LOCK = 2.4;   // s of the rebirth that play before a skip counts (deaths.js's: he is out of the bag by 2.45)
  const ease = k => { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k); };
  const span = (t, a, b) => Math.max(0, Math.min(1, (t - a) / (b - a)));

  function reconstitutionSack(THREE) {
    const sack = new THREE.Group();
    const cloth = (color, emissive) => new THREE.MeshLambertMaterial({color, emissive, side: THREE.DoubleSide});
    const burlap = cloth(0xaf7950, 0x895535), velvet = cloth(0xc42141, 0x921c3a);
    const snow = cloth(0xfff4db, 0xb6a99e), gold = cloth(0xffc352, 0xb67320);
    function part(geo, material, x = 0, y = 0, z = 0) {
      const mesh = new THREE.Mesh(geo, material);
      mesh.position.set(x, y, z);
      mesh.renderOrder = 3; mesh.userData.glow = true;
      sack.add(mesh);
      return mesh;
    }
    // Each horizontal course gathers more tightly at the foot and neck.
    function fabric(rows, material) {
      const p = [], indices = [], sides = 64;
      rows.forEach(([y, radius, gather, ruffle], j) => {
        for (let i = 0; i < sides; i++) {
          const a = i * 2 * Math.PI / sides, fold = Math.cos(9 * a + y) + .35 * Math.sin(5 * a - y);
          const r = radius + gather * fold;
          p.push(r * Math.sin(a), y + ruffle * fold, .87 * r * Math.cos(a));
          if (j) {
            const lo = (j - 1) * sides + i, next = (j - 1) * sides + (i + 1) % sides;
            indices.push(lo, next, lo + sides, next, next + sides, lo + sides);
          }
        }
      });
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
      geo.setIndex(indices); geo.computeVertexNormals(); part(geo, material);
    }
    fabric([[.02,.36,.03,0],[.12,.53,.035,.012],[.3,.59,.023,.01],[.52,.56,.016,.012],
      [.67,.45,.03,.008],[.81,.30,.025,0],[.89,.31,.025,.009],[1,.43,.055,.045],
      [.97,.39,.05,.045],[.87,.27,.02,0]], burlap);
    fabric([[.018,.38,.034,0],[.055,.46,.038,.012],[.105,.52,.037,.024]], snow);
    fabric([[.735,.368,.032,.006],[.805,.34,.026,.005]], velvet);
    for (let strand = 0; strand < 2; strand++) {
      const points = [];
      for (let i = 0; i < 144; i++) {
        const a = i * Math.PI / 72, twist = 16 * a + strand * Math.PI, r = .332 + .012 * Math.cos(twist);
        points.push(new THREE.Vector3(r * Math.sin(a), .83 + .012 * Math.sin(twist), .87 * r * Math.cos(a)));
      }
      part(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points, true), 144, .015, 5, true), gold);
    }
    // Pinched velvet loops and forked tails, folded away from the knot.
    for (const side of [-1, 1]) {
      const loop = new THREE.Shape();
      loop.moveTo(0,0); loop.bezierCurveTo(.11,.09,.23,.19,.25,.09);
      loop.bezierCurveTo(.31,-.09,.16,-.09,0,0);
      const tail = new THREE.Shape();
      tail.moveTo(0,0); tail.lineTo(.10,0); tail.lineTo(.24,-.27);
      tail.lineTo(.16,-.23); tail.lineTo(.12,-.32); tail.closePath();
      for (const shape of [tail, loop]) {
        const ribbon = part(new THREE.ExtrudeGeometry(shape, {depth:.028, bevelSize:.013, bevelThickness:.013, bevelSegments:2}), velvet, 0,.82,.32);
        ribbon.scale.x = side; ribbon.rotation.x = -.42;
      }
    }
    const knot = part(new THREE.SphereGeometry(.075,12,8), velvet, 0,.82,.36);
    knot.scale.x = .8;
    const label = document.createElement('canvas'); label.width = 192; label.height = 96;
    const c = label.getContext('2d');
    c.fillStyle = '#fae7b9'; c.fillRect(0,0,192,96);
    c.strokeStyle = '#97613d'; c.lineWidth = 3; c.setLineDash([7,4]); c.strokeRect(6,6,180,84);
    c.textAlign = 'center'; c.fillStyle = '#822e31'; c.font = 'bold 32px serif';
    c.fillText('NORTH',96,43); c.fillText('POLE',96,77);
    const texture = new THREE.CanvasTexture(label); texture.colorSpace = THREE.SRGBColorSpace;
    const patch = part(new THREE.PlaneGeometry(.41,.205), new THREE.MeshBasicMaterial({map:texture}), -.16,.53,.49);
    patch.rotation.set(-.42, -.21, -.1);
    const opening = document.createElement('canvas'); opening.width = opening.height = 64;
    const paint = opening.getContext('2d'), hearth = paint.createRadialGradient(32,32,1,32,32,32);
    hearth.addColorStop(0, '#ffe8a0'); hearth.addColorStop(.55, '#ffb441'); hearth.addColorStop(1, '#9e391c');
    paint.fillStyle = hearth; paint.fillRect(0,0,64,64);
    const hearthMap = new THREE.CanvasTexture(opening); hearthMap.colorSpace = THREE.SRGBColorSpace;
    const portal = part(new THREE.CircleGeometry(.34,48), new THREE.MeshBasicMaterial({map:hearthMap}), 0,.925,0);
    portal.rotation.x = -Math.PI / 2; portal.scale.y = .85;
    sack.rotation.y = Math.atan2(window.PortDeaths?.TOCAM.x ?? .67, window.PortDeaths?.TOCAM.z ?? .74);
    return sack;
  }

  function create(THREE, scene, opts) {
    const {player, santa, sfx, def, getMode} = opts;
    let stage = null, t = 0, info = null, line = '', bag = null, stand = null, cpBag = null, tempBag = null, bornFrom = null;
    let unzoom = 0, restartPending = false;
    const inYachtPos = (x, y) => x >= 121 || (x >= 5 && x <= 46 && y >= 5 && y <= 25);
    let cut = null;   // task 185: the cutscene staging this half (deaths.js), or null
    const direct = (half, detail) => {
      if (cut) { cut.end(); cut = null; }
      cut = window.PortDeaths && PortDeaths.direct ? PortDeaths.direct(half, detail, {THREE, scene, opts, DEATH, REBIRTH}) : null;
      return cut;
    };
    const endOf = () => cut ? cut.duration : stage === 'dying' ? DEATH.end : REBIRTH.end;
    const emit = (name, detail) => Stealth.emit(name, detail);

    // the glow over the bag
    const dot = document.createElement('canvas'); dot.width = dot.height = 64;
    const dc = dot.getContext('2d'), grd = dc.createRadialGradient(32, 32, 0, 32, 32, 32);
    grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(.4, 'rgba(255,255,255,.5)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
    dc.fillStyle = grd; dc.fillRect(0, 0, 64, 64);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({map: new THREE.CanvasTexture(dot), color: 0xffd76a, blending: THREE.AdditiveBlending,
      depthWrite: false, depthTest: false, transparent: true, opacity: 0}));
    glow.renderOrder = 6; glow.userData.glow = true; glow.visible = false; scene.add(glow);

    function dyingLine() {
      const said = window.WE && WE.quip && WE.quip.play('death');   // Jamie's recorded takes, once sound.js has the kind
      if (said) return said;
      const lines = typeof Dialogue !== 'undefined' && Dialogue.dying;
      const any = (lines || []).filter(q => !q[3]);   // task 185: a line tagged with a scene is that cutscene's own
      const l = any.length ? any[Math.floor(Math.random() * any.length)] : null;
      return l ? l[1] : '';
    }

    // index.html: health just hit zero. cause: 'shot' | 'melee' | 'bite' | 'barrel' | 'hit' | 'finale' | 'wrong_kill' | 'blast' | 'shock' | 'laser_shock' | 'boss_harpoon' | 'boss_grenade' | 'boss_chopper'.
    function begin(cause, by, canRebirth) {
      if (stage) return;
      const cp = opts.checkpoint();
      const P3 = window.Port3D || {};
      restartPending = false;
      stage = 'dying'; t = 0; line = dyingLine();
      info = {cause, by: by ? by.id : null, guard: by || null, guardType: by ? by.type : null, x: player.x, y: player.y, angle: player.angle,
        floor: def.id, mode: getMode(), phase: Stealth.phase, bagId: cp ? cp.bagId : null, rebirth: !!(cp && canRebirth), line,
        restart: !!(cp && canRebirth && opts.restart && opts.restart()),
        wasAlert: Stealth.phase === 'alert',
        dark: !!(opts.dark && opts.dark()),
        inYacht: inYachtPos(player.x, player.y),
        doomId: (P3.doom && P3.doom.roomId) || null,
        galleyFighting: !!(P3.galleyChef && P3.galleyChef.active && P3.galleyChef.state === 'fight'),
        wavesStage: (P3.waves && !(P3.boss && P3.boss.fighting) && getMode() === 'finale' && !(P3.doom && P3.doom.active)) ? P3.waves.stage : -1,
        bossFighting: !!(P3.boss && P3.boss.fighting),
        duration: DEATH.end, timeline: {...DEATH}, skip};
      if (direct('death', info)) { info.scene = cut.id; info.duration = cut.duration; info.line = line = cut.line || line; }
      (sfx.santadown || sfx.thunk)();
      emit('santa:death', info);
    }

    function toRebirth() {
      const preMeta = {
        wasAlert: !!(info && info.wasAlert),
        wasDark: !!(info && info.dark),
        wasInYacht: !!(info && info.inYacht) || inYachtPos(player.x, player.y),
        wasBoss: !!(info && (info.bossFighting || info.restart)),
        wasWavesStage: info && typeof info.wavesStage === 'number' ? info.wavesStage : -1,
      };
      const cp = info.rebirth ? opts.rebirth() : null;   // sack.restore: the floor, the guards, his kit, health; play.respawn runs inside it
      if (cut) { cut.end(); cut = null; }
      resetPose();
      if (!cp) { stage = null; emit('santa:gameover', {cause: info.cause, by: info.by}); opts.gameOver(); return; }
      const bornMeta = {
        ...preMeta,
        wasRespawnDark: !!(opts.dark && opts.dark()),
      };
      if (info.restart) {
        const restartBorn = {
          bagId: cp.bagId, x: player.x, y: player.y, cause: info.cause, floor: def.id, mode: getMode(),
          ...bornMeta, restart: true, duration: REBIRTH.end, timeline: {...REBIRTH}, skip,
        };
        if (window.PortVideos && PortVideos.willPlayRebirth && PortVideos.willPlayRebirth(restartBorn)) {
          bag = null; stand = null;
          stage = 'rebirth'; t = 0; bornFrom = cp.bagId; restartPending = true;
          emit('santa:rebirth', restartBorn);
          return;
        }
        stage = null; emit('santa:reborn', {x: player.x, y: player.y, restart: true, grace: opts.grace ? opts.grace() : null}); return;
      }   // the boss part again, no bag
      stage = 'rebirth'; t = 0; bornFrom = cp.bagId; restartPending = false;
      stand = {x: cp.levelState.x, y: cp.levelState.y};
      const placed = (def.saveBags || []).find(b => b.id === cp.bagId);
      bag = placed ? {x: placed.x + .5, y: placed.y + .5} : {x: stand.x, y: stand.y - REBIRTH.bag};
      cpBag = null; scene.traverse(o => { if (o.userData && o.userData.saveBagId === cp.bagId) cpBag = o; });
      if (!cpBag) {   // a level checkpoint or a deck fight: Mrs. Claus sends a bag for the occasion
        tempBag = reconstitutionSack(THREE);
        tempBag.position.set(bag.x, 0, bag.y); scene.add(tempBag);
      }
      glow.visible = true; glow.position.set(bag.x, .9, bag.y);
      (sfx.rebirth || sfx.checkpoint)();
      const born = {bagId: cp.bagId, placed: !!placed, bag: {...bag}, x: stand.x, y: stand.y, cause: info.cause, floor: def.id, mode: getMode(),
        ...bornMeta, duration: REBIRTH.end, timeline: {...REBIRTH}, skip};
      if (direct('rebirth', {...born, mesh: cpBag || tempBag, glow})) { born.scene = cut.id; born.duration = cut.duration; }
      emit('santa:rebirth', born);
    }

    function finish() {
      if (restartPending) {
        restartPending = false;
        if (cut) { cut.end(); cut = null; }
        stage = null; resetPose();
        glow.visible = false; glow.material.opacity = 0;
        emit('santa:reborn', {x: player.x, y: player.y, restart: true, grace: opts.grace ? opts.grace() : null});
        return;
      }
      if (cut) { cut.end(); cut = null; }
      stage = null; resetPose();
      glow.visible = false; glow.material.opacity = 0;
      if (cpBag) cpBag.scale.set(1, 1, 1);
      if (tempBag) {
        scene.remove(tempBag);
        const materials = new Set(), geometries = new Set();
        tempBag.traverse(o => {
          if (o.geometry) geometries.add(o.geometry);
          if (o.material) for (const mat of [].concat(o.material)) materials.add(mat);
        });
        for (const geo of geometries) geo.dispose();
        for (const mat of materials) { mat.map?.dispose(); mat.dispose(); }
        tempBag = null;
      }
      // task 189: bagId: the checkpoint he came out of (cp_rudolph_on: the console); dark: reborn in the blackout
      emit('santa:reborn', {x: player.x, y: player.y, grace: opts.grace ? opts.grace() : null, bagId: bornFrom, dark: !!(opts.dark && opts.dark())});
    }

    // Playtest 5 (Jamie: the rebirth out of the save chimney was missing): Space / Enter / A skips either half, and
    // a player cutting the death short pressed again (or kept mashing through a death video and the CONTINUE? card,
    // where A is Space too) and cut the rebirth off before it had begun. The rebirth now plays REBIRTH_LOCK s, out of
    // the chimney and onto his feet, before a skip counts; the death half skips at once, as before.
    function skip(force) {
      if (!stage) return;
      if (!force && stage === 'rebirth' && t < Math.min(REBIRTH_LOCK, endOf() - .2)) return;
      t = endOf();
    }

    // Real time. Call once a frame.
    function update(dt) {
      if (!stage) return;
      t += dt;
      if (cut) cut.update(dt, t);
      if (stage === 'dying' && t >= endOf()) toRebirth();
      else if (stage === 'rebirth' && t >= endOf()) finish();
    }

    function resetPose() {
      santa.rotation.order = 'XYZ'; santa.rotation.x = 0; santa.rotation.z = 0; santa.scale.setScalar(1); santa.position.y = 0;
      if (santa.userData.arms) { santa.userData.arms[0].rotation.z = -.28; santa.userData.arms[1].rotation.z = .28; }
    }

    // After visuals.update, before the render: where Santa is in the staging.
    function pose() {
      if (cut) { if (stage) cut.pose(); return; }
      if (stage === 'dying') {
        const kneel = ease(span(t, DEATH.kneel, DEATH.down)), fall = ease(span(t, DEATH.down, DEATH.flat));
        santa.rotation.order = 'YXZ';   // topple about his own shoulders, whichever way he's facing
        santa.rotation.z = t < DEATH.kneel ? Math.sin(t * 40) * .09 : 0;   // the hit
        santa.scale.set(1, 1 - .3 * kneel * (1 - fall), 1);
        santa.rotation.x = -Math.PI / 2 * fall;   // onto his back
        santa.position.y = .2 * fall;
      } else if (stage === 'rebirth' && bag) {
        const k = ease(span(t, REBIRTH.climb[0], REBIRTH.climb[1])), b = span(t, REBIRTH.bulge[0], REBIRTH.bulge[1]);
        santa.visible = santa.visible && t >= REBIRTH.climb[0];
        santa.position.set(bag.x + (stand.x - bag.x) * k, .35 * Math.sin(Math.PI * k), bag.y + (stand.y - bag.y) * k);
        santa.scale.set(1, Math.max(.15, k), 1);
        santa.rotation.z = k < 1 ? Math.sin(t * 30) * (1 - k) * .12 : 0;
        if (santa.userData.arms) { const up = Math.sin(Math.PI * k) * 1.1; santa.userData.arms[0].rotation.z = -.28 - up; santa.userData.arms[1].rotation.z = .28 + up; }
        // the bag bulges (something's moving in there), then settles as he's out
        const wob = Math.sin(b * Math.PI) * (.22 + .1 * Math.sin(t * 22));
        const m = cpBag || tempBag;
        if (m) m.scale.set(1 + wob, 1 - wob * .35, 1 + wob);
        glow.material.opacity = Math.min(1, t / .3) * (1 - span(t, REBIRTH.climb[1], REBIRTH.end)) * (.45 + .2 * Math.sin(t * 9));
        glow.scale.setScalar(1.3 + .9 * Math.sin(Math.PI * span(t, 0, REBIRTH.climb[1])));
      }
    }

    // The camera, for this render only (after play.shakeCamera; undo with unshot before play.unshakeCamera).
    function shot(camera) {
      if (cut) { if (stage) cut.shot(camera); return; }
      if (stage !== 'dying') return;
      const k = ease(span(t, 0, DEATH.flat));
      if (camera.isOrthographicCamera) { unzoom = camera.zoom; camera.zoom *= 1 + DEATH.push * k; camera.updateProjectionMatrix(); }
      else {   // first person: down he goes (the rig sets it afresh every frame)
        camera.position.y += (DEATH.eye - camera.position.y) * k; camera.rotateZ(DEATH.roll * k); camera.updateMatrixWorld();
      }
    }
    function unshot(camera) { if (cut) cut.unshot(camera); if (unzoom) { camera.zoom = unzoom; camera.updateProjectionMatrix(); unzoom = 0; } }

    function draw(ctx, w, h) {
      if (!stage) return;
      if (cut) { cut.draw(ctx, w, h); return; }
      const fs = Math.max(12, Math.floor(h / 28));
      ctx.save();
      ctx.textAlign = 'center';
      if (stage === 'dying') {
        const hit = Math.max(0, 1 - t / .5);
        if (hit > 0) {   // the round that did it
          const g = ctx.createRadialGradient(w / 2, h / 2, h * .2, w / 2, h / 2, h * .75);
          g.addColorStop(0, 'rgba(160,0,0,0)'); g.addColorStop(1, `rgba(160,0,0,${.6 * hit})`);
          ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
        }
        const bars = ease(span(t, 0, .5)) * h * .11;
        ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w, bars); ctx.fillRect(0, h - bars, w, bars);
        if (line && t >= DEATH.line) {
          ctx.globalAlpha = Math.min(1, (t - DEATH.line) * 3);
          ctx.font = `italic ${Math.floor(fs * .95)}px monospace`;
          ctx.fillStyle = '#000'; ctx.fillText('SANTA: ' + line, w / 2 + 1, h * .82 + 2, w - fs * 2);
          ctx.fillStyle = '#f2e6c4'; ctx.fillText('SANTA: ' + line, w / 2, h * .82, w - fs * 2);
          ctx.globalAlpha = 1;
        }
        const fade = span(t, DEATH.fade, DEATH.end - .15);
        if (fade > 0) { ctx.fillStyle = `rgba(0,0,0,${fade})`; ctx.fillRect(0, 0, w, h); }
      } else {
        const dark = 1 - span(t, 0, REBIRTH.fadeIn);
        if (dark > 0) { ctx.fillStyle = `rgba(0,0,0,${dark})`; ctx.fillRect(0, 0, w, h); }
        const bars = (1 - ease(span(t, REBIRTH.climb[1], REBIRTH.end))) * h * .11;
        ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w, bars); ctx.fillRect(0, h - bars, w, bars);
        ctx.font = `bold ${Math.floor(fs * 1.1)}px monospace`; ctx.fillStyle = '#83e8b0';
        ctx.fillText('NORTH POLE RECONSTITUTION', w / 2, h * .07 + fs * .2, w - fs * 2);
      }
      ctx.font = `${Math.floor(fs * .7)}px monospace`; ctx.fillStyle = 'rgba(233,220,194,.7)';
      if (stage !== 'rebirth' || t >= REBIRTH_LOCK) ctx.fillText(window.PortGamepad?.enabled ? 'A TO SKIP' : 'SPACE TO SKIP', w / 2, h * .955, w - fs * 2);
      ctx.restore();
    }

    return {begin, update, pose, shot, unshot, draw, skip, DEATH, REBIRTH,
      get active() { return !!stage; }, get stage() { return stage; }, get t() { return t; }, get info() { return info; }, get line() { return line; },
      // the sim's speed while he dies: slow-mo, then stopped. 1 otherwise.
      get cut() { return cut; },
      get scale() { return cut ? cut.scale() : stage === 'dying' ? (t < DEATH.slow ? DEATH.scale : 0) : stage === 'rebirth' ? 0 : 1; },
      get beat() {
        if (cut && stage) return cut.beat();
        if (stage === 'dying') return t < DEATH.kneel ? 'stagger' : t < DEATH.down ? 'kneel' : 'down';
        if (stage === 'rebirth') return t < REBIRTH.climb[0] ? 'bag' : 'climb';
        return null;
      }};
  }
  return {create, DEATH, REBIRTH, REBIRTH_LOCK};
}());
