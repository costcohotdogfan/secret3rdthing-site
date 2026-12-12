// Mrs. Claus's anchored checkpoint bags, separate from Santa's carried-body sack.
window.PortSack = (function () {
  'use strict';
  function create(THREE, scene, def, floorIndex, player, santa, level, combat, moves, onRestore, sfx) {
    const bags = def.saveBags || [];
    const kitsTaken = new Set();
    let active = null, choice = 0, saved = false, line = '', checkpoint = null;
    // Playtest 7 (Jamie: the chimney "brings you back to a quarter health and saves your progress"): the last save
    // Santa made himself at a chimney, {id, x, y, n} (n counts them). chimney.js watches it and warms him; the
    // automatic checkpoints (cp_*) never set it.
    let warmed = null, warmCount = 0;
    // Playtest 7 ("Let me out... oh, that's the guy in the sack. We need the muffled"): the sack's shouted lines
    // (flourish.js's cloud over the sack: LET ME OUT! and the rest) are heard through the burlap. update() watches
    // for a new cloud and hands its words to sound.js (WE.sackVoice: the recorded take if SACK_SHOUT has one and the
    // file exists, lowpassed at 500 Hz; a muffled grunt of the same length until then).
    const SACK_SHOUT = {
      'MY LEGS!': 'sack_shout_my_legs',
      "I CAN'T SEE!": 'sack_shout_cant_see',
      'PEPPERMINT?!': 'sack_shout_peppermint',
      'TOO TIGHT!': 'sack_shout_too_tight',
      'CLAUSTROPHOBIC!': 'sack_shout_claustrophobic',
      'DID YOU USE ME?!': 'sack_shout_hit_a_guy',
      'BOUNCING OFF HIM!': 'sack_shout_bouncing',
      'LET ME OUT!': 'sack_shout_let_me_out',
    };
    let shoutT = 0;
    // Playtest 8 (06:09, Jamie: "too many words... it blocks the action... we don't need to see the words said by the
    // muffled guys in the bag"): the sack's cloud is heard, never seen. flourish.js still runs its clock (so the
    // muffled take above fires on time), but its sprite draws at zero opacity whenever the cloud is a sack line. The
    // hook sits on the sprite's own render call, so it holds whatever order flourish.js and this file update in; the
    // SURPRISE! and action starbursts (other kinds) draw as before.
    let muteHooked = null;
    function muteSackCloud(fl) {
      const bub = fl && fl.bubble;
      if (!bub || muteHooked === bub) return;
      muteHooked = bub;
      const before = bub.onBeforeRender;
      bub.onBeforeRender = function (...args) {
        if (fl.say && fl.say.kind === 'sack' && bub.material) bub.material.opacity = 0;
        if (typeof before === 'function') before.apply(this, args);
      };
    }
    function hearSack() {
      const fl = window.Port3D && window.Port3D.flourish, b = fl && fl.say;
      muteSackCloud(fl);
      const t = b && b.kind === 'sack' ? b.t : 0;
      if (t > shoutT + .05 && window.WE && WE.sackVoice) WE.sackVoice(b.text, SACK_SHOUT[b.text]);   // its clock went up: a new cloud
      shoutT = t;
    }
    let rebirth = 0, dead = false, stored = false;
    const REBIRTH_TIME = 2.6, REBIRTH_LOCK = 1.2;   // s: the cookie rebirth (R at SANTA DOWN), and how much of it plays before a skip counts
    // Bagging (task 117, 2D's BAG_TIME): V starts it, Santa stands still for
    // BAG_TIME while the guard goes into the body sack, then it cinches shut.
    // Not interruptible: that second of standing still is the risk. The visuals
    // read sack.bagging ({g, k: 0..1}) and sack.fill / Stealth.SACK_SIZE.
    const BAG_TIME = 1.2;   // task 131: a beat longer, so the stuffing reads
    let bagging = null;
    const goo = new THREE.Mesh(new THREE.CylinderGeometry(.52, .52, .025, 12),
      new THREE.MeshBasicMaterial({color: 0x78d7a9, transparent: true, opacity: .55, depthWrite: false}));
    goo.visible = false; scene.add(goo);
    const RECORDED_SAVE_CLIPS = new Set();   // add 'mrs_claus_save_01'..'mrs_claus_save_05' once recorded in assets/audio/vo/
    function playSaveVoice(proverbLine) {
      try {
        if (sfx.intel) sfx.intel();
        const list = typeof Dialogue !== 'undefined' && Dialogue.contacts && Dialogue.contacts.mrs_claus && Dialogue.contacts.mrs_claus.saves;
        const idx = Array.isArray(list) ? list.indexOf(proverbLine) + 1 : 0;
        if (idx <= 0) return null;
        const clip = 'mrs_claus_save_' + String(idx).padStart(2, '0');
        if (!RECORDED_SAVE_CLIPS.has(clip) || !window.WE || !WE.voice) return null;
        return WE.voice(clip, 0.9, { who: 'mrs_claus', priority: 'call' });
      } catch (e) { return null; }
    }
    const tagMat = new THREE.MeshBasicMaterial({color: 0xf8dfb6, side: THREE.DoubleSide});
    function readyPose() {
      santa.scale.setScalar(1); santa.rotation.z = 0;
      if (santa.userData.arms) {
        santa.userData.arms[0].rotation.z = -.28;
        santa.userData.arms[1].rotation.z = .28;
      }
    }
    for (const bag of bags) {
      const tag = new THREE.Mesh(new THREE.PlaneGeometry(.33, .22), tagMat);
      tag.position.set(bag.x + .82, .82, bag.y + .5); tag.rotation.y = -.4; scene.add(tag);
    }
    // A held arrow in the kit pick (2026-11-27). index.html hands key() presses only, never the keyboard's own repeats,
    // so a held arrow is timed here: NAV_DELAY, then a step every NAV_RATE (update()), until its keyup. The pad sends
    // presses of its own at that pace (gamepad.js, MENU_REPEAT_*: the same numbers), so a direction it holds is left
    // to it. Space / Enter / Esc are one press a push, as ever.
    const NAV_DELAY = window.PortGamepad?.MENU_REPEAT_DELAY ?? .42, NAV_RATE = window.PortGamepad?.MENU_REPEAT_RATE ?? .12;
    const NAV = {ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1};
    let hold = null;   // {code, t}: the arrow held down in the menu, and the seconds to its next step
    function pick(i) {
      const n = Saves.KITS.length; i = ((i % n) + n) % n;
      if (i !== choice) { choice = i; if (sfx.menuHo) sfx.menuHo(); else if (sfx.tick) sfx.tick(); }
    }
    window.addEventListener('keyup', e => { if (hold && e.code === hold.code) hold = null; });
    window.addEventListener('blur', () => { hold = null; });

    // Mrs. Claus on the save screen (2026-11-27; she was three plain boxes). Luke's idle sprite off the Elfcom (FACE_SRC:
    // one file, and one that ships, so nothing that isn't there is asked for), made the first time the screen opens,
    // playing while it is up. Until it has a frame, or if it will not play, the face drawn below: bun, dark glasses,
    // scarf, half of her in shadow. Either way in a codec frame: scanlines, a slow roll, corner ticks, her name.
    const FACE_SRC = (window.WE_ASSET_BASE || '') + 'assets/elfcom/sprites/mrs_claus_idle.mp4';
    let face = null;   // the <video>; false once it has failed, or with nothing to make one in
    function faceVideo() {
      if (face === null) {
        face = false;
        try {
          const v = document.createElement('video');
          v.muted = true; v.loop = true; v.playsInline = true; v.preload = 'auto';
          v.addEventListener('error', () => { face = false; });
          v.src = FACE_SRC;
          face = v;
        } catch (e) { face = false; }
      }
      return face || null;
    }
    function faceRun(on) {
      const v = on ? faceVideo() : face;
      if (!v || v.paused !== on) return;   // already as asked
      try { if (on) v.play()?.catch?.(() => { /* draws its first frame once it can */ }); else v.pause(); } catch (e) { /* the drawn face */ }
    }
    const faceLive = () => !!face && face.readyState >= 2 && face.videoWidth > 0;
    // The drawn face, in the screen's greens, in a box of w by h (about 10 : 13).
    function drawnFace(ctx, x, y, w, h) {
      const X = u => x + u * w, Y = v => y + v * h;
      const HI = '#d3f9e3', SKIN = '#5cc490', SHADE = '#2f7d59', COAT = '#1d5a3d', DARK = '#04140c';
      const sky = ctx.createLinearGradient(0, y, 0, y + h);
      sky.addColorStop(0, '#0d2c1c'); sky.addColorStop(1, '#04110b');
      ctx.fillStyle = sky; ctx.fillRect(x, y, w, h);
      ctx.fillStyle = 'rgba(131,232,176,.07)';   // light through a blind, behind her
      for (let i = 0; i < 4; i++) {
        ctx.beginPath(); ctx.moveTo(X(-.1), Y(.1 + i * .17)); ctx.lineTo(X(1.1), Y(-.06 + i * .17));
        ctx.lineTo(X(1.1), Y(.01 + i * .17)); ctx.lineTo(X(-.1), Y(.17 + i * .17)); ctx.fill();
      }
      ctx.fillStyle = COAT;   // the coat's shoulders
      ctx.beginPath(); ctx.moveTo(X(0), Y(1)); ctx.lineTo(X(0), Y(.9));
      ctx.bezierCurveTo(X(.06), Y(.74), X(.3), Y(.72), X(.5), Y(.7));
      ctx.bezierCurveTo(X(.7), Y(.72), X(.94), Y(.74), X(1), Y(.9)); ctx.lineTo(X(1), Y(1)); ctx.fill();
      ctx.strokeStyle = DARK; ctx.lineWidth = Math.max(1, w * .016);   // lapels
      ctx.beginPath(); ctx.moveTo(X(.3), Y(.78)); ctx.lineTo(X(.5), Y(1)); ctx.lineTo(X(.7), Y(.78)); ctx.stroke();
      ctx.fillStyle = SHADE; ctx.fillRect(X(.435), Y(.55), w * .13, h * .15);   // neck
      ctx.fillStyle = '#48b07f';   // scarf: round the neck, one end hanging
      ctx.beginPath(); ctx.ellipse(X(.5), Y(.705), w * .23, h * .062, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.moveTo(X(.52), Y(.73)); ctx.lineTo(X(.66), Y(.73)); ctx.lineTo(X(.7), Y(.97)); ctx.lineTo(X(.56), Y(.97)); ctx.fill();
      ctx.strokeStyle = COAT; ctx.lineWidth = Math.max(1, w * .02);
      ctx.beginPath();
      for (const u of [.36, .46, .56, .66]) { ctx.moveTo(X(u - .03), Y(.655)); ctx.lineTo(X(u + .03), Y(.755)); }   // its stripes
      for (const v of [.8, .87, .94]) { ctx.moveTo(X(.535 + (v - .73) * .17), Y(v)); ctx.lineTo(X(.675 + (v - .73) * .17), Y(v)); }
      ctx.stroke();
      ctx.fillStyle = HI;   // silver hair: behind the head, and the bun
      ctx.beginPath(); ctx.ellipse(X(.5), Y(.36), w * .215, h * .2, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(X(.5), Y(.15), w * .105, h * .072, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = SKIN;   // the face
      ctx.beginPath(); ctx.ellipse(X(.5), Y(.42), w * .17, h * .185, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = HI;   // the hair swept across her forehead
      ctx.beginPath(); ctx.moveTo(X(.31), Y(.4)); ctx.bezierCurveTo(X(.3), Y(.2), X(.7), Y(.2), X(.69), Y(.4));
      ctx.bezierCurveTo(X(.67), Y(.31), X(.6), Y(.265), X(.46), Y(.27)); ctx.bezierCurveTo(X(.39), Y(.275), X(.34), Y(.31), X(.31), Y(.4)); ctx.fill();
      ctx.strokeStyle = SHADE; ctx.lineWidth = Math.max(1, w * .012);   // strands
      ctx.beginPath(); ctx.moveTo(X(.4), Y(.235)); ctx.quadraticCurveTo(X(.5), Y(.21), X(.6), Y(.24));
      ctx.moveTo(X(.44), Y(.13)); ctx.quadraticCurveTo(X(.5), Y(.105), X(.56), Y(.13)); ctx.stroke();
      ctx.fillStyle = DARK;   // dark glasses
      for (const u of [.345, .52]) { ctx.beginPath(); ctx.ellipse(X(u + .0675), Y(.425), w * .078, h * .05, 0, 0, Math.PI * 2); ctx.fill(); }
      ctx.strokeStyle = DARK; ctx.lineWidth = Math.max(1.5, w * .02);
      ctx.beginPath(); ctx.moveTo(X(.47), Y(.415)); ctx.lineTo(X(.53), Y(.415));   // bridge
      ctx.moveTo(X(.345), Y(.415)); ctx.lineTo(X(.3), Y(.4)); ctx.moveTo(X(.655), Y(.415)); ctx.lineTo(X(.7), Y(.4));   // arms
      ctx.moveTo(X(.36), Y(.365)); ctx.lineTo(X(.47), Y(.372)); ctx.moveTo(X(.53), Y(.372)); ctx.lineTo(X(.64), Y(.365)); ctx.stroke();   // brows, level
      ctx.strokeStyle = HI; ctx.lineWidth = Math.max(1, w * .012);   // a glint on each lens
      ctx.beginPath(); ctx.moveTo(X(.375), Y(.425)); ctx.lineTo(X(.405), Y(.4)); ctx.moveTo(X(.55), Y(.425)); ctx.lineTo(X(.58), Y(.4)); ctx.stroke();
      ctx.strokeStyle = SHADE; ctx.lineWidth = Math.max(1, w * .014);   // nose, and a mouth that is not smiling
      ctx.beginPath(); ctx.moveTo(X(.5), Y(.455)); ctx.lineTo(X(.485), Y(.515)); ctx.lineTo(X(.51), Y(.52)); ctx.stroke();
      ctx.strokeStyle = '#1f5f43'; ctx.lineWidth = Math.max(1.5, w * .018);
      ctx.beginPath(); ctx.moveTo(X(.45), Y(.562)); ctx.lineTo(X(.47), Y(.555)); ctx.lineTo(X(.53), Y(.555)); ctx.lineTo(X(.55), Y(.562)); ctx.stroke();
      const noir = ctx.createLinearGradient(x, 0, x + w, 0);   // the far side of her in shadow
      noir.addColorStop(.42, 'rgba(2,10,6,0)'); noir.addColorStop(.62, 'rgba(2,10,6,.5)'); noir.addColorStop(1, 'rgba(2,10,6,.72)');
      ctx.fillStyle = noir; ctx.fillRect(x, y, w, h);
    }
    function drawFace(ctx, x, y, w, h) {
      const t = (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;
      const live = faceLive();
      ctx.save();
      ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
      if (live) {   // cover the frame, from near the top of the clip (her face)
        const v = face, sw = Math.min(v.videoWidth, v.videoHeight * w / h), sh = sw * h / w;
        ctx.fillStyle = '#04110b'; ctx.fillRect(x, y, w, h);
        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(v, (v.videoWidth - sw) / 2, (v.videoHeight - sh) * .15, sw, sh, x, y, w, h);
      } else drawnFace(ctx, x, y, w, h);
      const line = Math.max(1, Math.round(h / 110));   // scanlines (the clip has its own: lighter over it)
      ctx.fillStyle = live ? 'rgba(2,10,6,.12)' : 'rgba(2,10,6,.2)';
      for (let sy = y; sy < y + h; sy += line * 3) ctx.fillRect(x, sy, w, line);
      const roll = y + ((t * .21) % 1.35 - .2) * h, band = ctx.createLinearGradient(0, roll, 0, roll + h * .18);   // the slow roll
      band.addColorStop(0, 'rgba(131,232,176,0)'); band.addColorStop(.5, 'rgba(131,232,176,.11)'); band.addColorStop(1, 'rgba(131,232,176,0)');
      ctx.fillStyle = band; ctx.fillRect(x, roll, w, h * .18);
      const edge = ctx.createRadialGradient(x + w / 2, y + h * .45, h * .32, x + w / 2, y + h * .45, h * .8);
      edge.addColorStop(0, 'rgba(0,6,3,0)'); edge.addColorStop(1, 'rgba(0,6,3,.72)');
      ctx.fillStyle = edge; ctx.fillRect(x, y, w, h);
      const ps = Math.max(8, h * .068), bar = ps * 1.5;   // her name, and the signal
      ctx.fillStyle = 'rgba(3,12,8,.84)'; ctx.fillRect(x, y + h - bar, w, bar);
      ctx.fillStyle = '#83e8b0'; ctx.font = `bold ${ps}px monospace`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillText('MRS. CLAUS', x + ps * .5, y + h - bar / 2);
      for (let i = 0; i < 4; i++) {
        const bh = ps * (.3 + i * .2), lit = i < 3 || Math.sin(t * 2.3) > -.3;
        ctx.globalAlpha = lit ? 1 : .3;
        ctx.fillRect(x + w - ps * (2.5 - i * .5), y + h - bar / 2 + ps * .45 - bh, ps * .32, bh);
      }
      ctx.restore();
      ctx.save();
      ctx.strokeStyle = '#83e8b0'; ctx.lineWidth = Math.max(1.5, h / 150); ctx.strokeRect(x, y, w, h);
      const k = Math.max(6, w * .1), o = Math.max(3, w * .04);   // corner ticks, just outside the frame
      ctx.lineWidth = Math.max(2, h / 100); ctx.beginPath();
      for (const [cx, cy, dx, dy] of [[x - o, y - o, 1, 1], [x + w + o, y - o, -1, 1], [x - o, y + h + o, 1, -1], [x + w + o, y + h + o, -1, -1]]) {
        ctx.moveTo(cx + dx * k, cy); ctx.lineTo(cx, cy); ctx.lineTo(cx, cy + dy * k);
      }
      ctx.stroke();
      ctx.restore();
    }
    function nearby() { return bags.find(b => Math.hypot(player.x - b.x - .5, player.y - b.y - .5) < 1.3); }
    function baggedIds() { return Stealth.guards.filter(g => g.bagged).map(g => g.id); }
    function guardState() {
      return Stealth.guards.map(g => ({id: g.id, x: g.x, y: g.y, angle: g.angle, state: g.state,
        hp: g.hp, timer: Number.isFinite(g.timer) ? g.timer : null, bagged: !!g.bagged,
        found: !!g.found, dormant: !!g.dormant}));
    }
    // Playtest 5 (Jamie: "saved at a newer chimney, died, and came back at an earlier one"). Every way a checkpoint is
    // made comes through save(): a save chimney, and the automatic ones (index.html's level checkpoints 'cp_<flag>',
    // the Doom Rooms' 'cp_doom_*' doors, the Rudolph console; waves.js's deck fights, boss.js and ending.js too). The
    // automatic 'cp_' ones fire on a flag or a trigger wherever Santa happens to be: t_sun_deck's stands him under the
    // engine-room stairs beside bag_stairs after he lit bag_deck2 on Deck 2, and an optional Doom Room cleared on the
    // way back down put him at its door. The chimney lit last (litBag) now wins: a 'cp_' checkpoint whose spot is nearest
    // a chimney earlier on the route (PortChimney.routeRank) than the one lit last is not taken. Every other save
    // (a chimney, a deck fight, the boss's, the ending's) is taken as before, and a chimney lit again resets the rule.
    // litBag rides in the snapshot (and the browser save), so it holds across deaths, loads and Continue.
    let litBag = null, resync = false;
    const isChimney = id => bags.some(b => b.id === id);
    function ensureClear(bx, by) {
      const can = window.Port3D?.world?.canOccupy;
      const offs = [[.5, 1.3], [1.65, 1.0], [1.65, 1.65], [.5, -.6], [1.8, .5]];
      if (typeof can === 'function') {
        for (const [ox, oy] of offs) {
          const tx = bx + ox, ty = by + oy;
          if (can(tx, ty, .32)) return [tx, ty];
        }
      }
      return [bx + .5, by + 1.3];
    }
    const routeRank = id => (window.PortChimney && PortChimney.routeRank) ? PortChimney.routeRank(def, id) : bags.findIndex(b => b.id === id);
    function behindLit(bag) {
      if (!litBag || !String(bag.id).startsWith('cp_') || !bags.length) return false;
      const sx = bag.x + .5, sy = bag.y + 1.3;
      let near = null, nd = Infinity;
      for (const b of bags) { const d = Math.hypot(b.x + .5 - sx, b.y + .5 - sy); if (d < nd) { nd = d; near = b; } }
      const lit = routeRank(litBag), at = near ? routeRank(near.id) : -1;
      return lit >= 0 && at >= 0 && at < lit;
    }
    function save(bag, kitId) {
      if (kitId && !kitsTaken.has(bag.id) && Saves.applyKit(combat.ammo, kitId)) kitsTaken.add(bag.id);
      if (checkpoint && behindLit(bag)) {   // behind the chimney lit last: that stays the way back
        resync = true;   // level.js's own copy (R, the last way back) goes back to it next frame, after its checkpointWhen
        return stored;
      }
      if (isChimney(bag.id)) litBag = bag.id;
      const levelState = level.snapshot();
      const [sx, sy] = ensureClear(bag.x, bag.y);
      levelState.x = sx; levelState.y = sy;
      checkpoint = {floor: floorIndex, levelState, bagId: bag.id, ammo: {...combat.ammo},
        combat: combat.snapshot(), guards: guardState(), baggedGuardIds: baggedIds(),
        kitsTaken: [...kitsTaken], heard: Elfcom.heard, moves: moves.snapshot(), ...(litBag ? {litBag} : {})};
      level.setCheckpoint(levelState);
      stored = Saves.store(checkpoint);
      sfx.checkpoint();
      return stored;
    }
    function restore(snap = checkpoint, spendCookie = false) {
      if (!snap || snap.floor !== floorIndex || !snap.levelState) return false;
      bagging = null; player.bagging = false;
      const mode = level.restore(snap.levelState);
      if (!mode) return false;
      checkpoint = snap; level.setCheckpoint(snap.levelState); resync = false;
      litBag = typeof snap.litBag === 'string' ? snap.litBag : isChimney(snap.bagId) ? snap.bagId : null;   // a save from before litBag: its own chimney, if it is one
      combat.restore(snap.combat);
      moves.restore(snap.moves);
      Object.assign(combat.ammo, snap.ammo || {});
      kitsTaken.clear(); for (const id of snap.kitsTaken || []) kitsTaken.add(id);
      const byId = new Map((snap.guards || []).map(g => [g.id, g]));
      for (const g of Stealth.guards) {
        const savedGuard = byId.get(g.id);
        if (savedGuard) {
          Object.assign(g, savedGuard, {timer: savedGuard.timer === null ? Infinity : savedGuard.timer});
          g.path = null; g.present = null; g.alarm = 0;
        }
        if ((snap.baggedGuardIds || []).includes(g.id)) Stealth.bag(g);
        else g.bagged = false;
      }
      Elfcom.restoreHeard(snap.heard);
      onRestore(mode);
      if (spendCookie) {
        combat.ammo.cookie = Math.max(0, combat.ammo.cookie - 1);
        checkpoint = {...checkpoint, ammo: {...combat.ammo}, combat: combat.snapshot()};
        Saves.store(checkpoint);
        rebirth = REBIRTH_TIME;
        const bag = bags.find(b => b.id === snap.bagId);
        goo.position.set(bag ? bag.x + .5 : player.x, .035, bag ? bag.y + .5 : player.y);
        goo.visible = true;
        sfx.poof();
      }
      dead = false; deathReason = null;
      const bag = bags.find(b => b.id === snap.bagId);
      if (bag) {
        const [cx, cy] = ensureClear(bag.x, bag.y);
        player.x = cx; player.y = cy;
      }
      return true;
    }
    // repeat: a keyboard's own repeat of a held key. index.html never sends one; if a caller does, it does nothing
    // (save and cancel are once a press; a held arrow is paced by update(), above), and the open menu still has the key.
    function key(code, mode = 'sneak', repeat = false) {
      if (repeat) return !!active || rebirth > 0;
      // playtest 5: the press that took him out of SANTA DOWN (A on the pad is Space too) can't also cut the rebirth: it
      // plays REBIRTH_LOCK s before Space or Enter skips the rest
      if (rebirth > 0 && (code === 'Space' || code === 'Enter')) {
        if (REBIRTH_TIME - rebirth >= REBIRTH_LOCK) { rebirth = 0; goo.visible = false; readyPose(); }
        return true;
      }
      if (active) {
        if (saved) {
          if (hold && code === hold.code) return true;   // an arrow still down from the pick (the pad presses it again as it is held): not the key that closes this
          active = null; saved = false; hold = null; return true;
        }
        const free = !kitsTaken.has(active.id);
        if (code in NAV) { if (free) pick(choice + NAV[code]); hold = {code, t: NAV_DELAY}; }
        else if (free && ['Digit1', 'Digit2', 'Digit3'].includes(code)) pick(Number(code.slice(5)) - 1);
        else if (['Space', 'Enter', 'Escape'].includes(code)) {
          const chosen = active;
          save(chosen, free && code !== 'Escape' ? Saves.KITS[choice].id : null);
          const [cx, cy] = ensureClear(chosen.x, chosen.y);
          player.x = cx; player.y = cy;
          saved = true;
          warmed = {id: chosen.id, x: chosen.x, y: chosen.y, n: ++warmCount};   // playtest 7: chimney.js heals him to a quarter
        }
        return true;
      }
      if (dead && code === 'KeyR' && checkpoint?.ammo?.cookie > 0) return restore(checkpoint, true);
      if (code === 'KeyL') return restore(Saves.load());
      if (code === 'KeyV' && mode === 'sneak' && moves.can('grab', mode)) {
        if (bagging || combat.held || player.inBox) return false;
        const g = combat.dragging && Stealth.canBag(combat.dragging, player) ? combat.dragging   // the body he's dragging first
          : Stealth.guards.find(q => Stealth.canBag(q, player));
        if (!g || combat.sackLoad >= Stealth.SACK_SIZE) return false;   // full: it's a weapon now (combat.js)
        combat.letGo();                     // stops the drag; he's going in the sack
        bagging = {g, t: 0}; player.bagging = true; sfx.grab(); return true;
      }
      if (code === 'Space' && mode === 'sneak' && !player.inBox && nearby()) {
        active = nearby(); choice = 0; saved = false; hold = null; line = Saves.proverb();
        sfx.checkpoint();
        playSaveVoice(line);
        return true;
      }
      return false;
    }
    function update(dt, health) {
      if (health <= 0) dead = true;
      hearSack();   // playtest 7: the men in the sack, muffled
      if (resync) { resync = false; if (checkpoint && checkpoint.levelState) level.setCheckpoint(checkpoint.levelState); }   // save(): a checkpoint behind the chimney lit last
      if (!active || saved) { if (!active) { hold = null; faceRun(false); } }
      else if (hold && !window.PortGamepad?.holds?.(hold.code) && (hold.t -= dt) <= 0) {   // the keyboard's held arrow (key(), above)
        if (!kitsTaken.has(active.id)) pick(choice + NAV[hold.code]);
        hold.t += NAV_RATE; if (hold.t <= 0) hold.t = NAV_RATE;   // a stalled frame is one step, not a burst
      }
      if (bagging) {
        if (!Stealth.isDown(bagging.g) || bagging.g.bagged || dead) { bagging = null; player.bagging = false; }   // he came round
        else if ((bagging.t += dt) >= BAG_TIME) {   // the sack cinches shut
          const g = bagging.g;
          bagging = null; player.bagging = false;
          combat.addToSack();
          Stealth.bag(g); sfx.bag();   // play.js hears the 'bag' event: the line and IN THE SACK n/3
        }
      }
      if (rebirth > 0) {
        rebirth = Math.max(0, rebirth - dt);
        const t = 1 - rebirth / REBIRTH_TIME;
        santa.scale.set(1, Math.max(.16, Math.min(1, t * 1.6)), 1);
        santa.rotation.z = t < .58 ? -.22 + t * .3 : Math.sin(t * 50) * (1 - t) * .11;
        if (santa.userData.arms) {
          const flourish = t < .6 ? .28 : Math.sin((t - .6) / .4 * Math.PI) * 1.1;
          santa.userData.arms[0].rotation.z = -.28 - flourish;
          santa.userData.arms[1].rotation.z = .28 + flourish;
        }
        goo.scale.setScalar(1 + .55 * Math.sin(t * Math.PI));
        goo.material.opacity = Math.max(0, .55 * (1 - t));
        if (!rebirth) { goo.visible = false; readyPose(); }
      }
      return dead;
    }
    function draw(ctx, w, h) {
      if (!active && !dead && !rebirth) return;
      const fs = Math.max(12, Math.floor(h / 28));
      ctx.save();
      if (rebirth) {
        ctx.fillStyle = 'rgba(4,8,12,.52)';
        ctx.fillRect(0, 0, w, h * .25); ctx.fillRect(0, h * .75, w, h * .25);
      } else {
        ctx.fillStyle = 'rgba(4,8,12,.86)'; ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = '#83e8b0'; ctx.lineWidth = 2;
        ctx.strokeRect(w * .13, h * .11, w * .74, h * .78);
      }
      ctx.fillStyle = '#83e8b0'; ctx.textAlign = 'center';
      ctx.font = `bold ${fs * 1.45}px monospace`;
      ctx.fillText(dead ? (deathReason ? 'WRONG KILL' : 'SANTA DOWN') : rebirth ? 'NORTH POLE RECONSTITUTION' : 'MRS. CLAUS · SAVE BAG', w / 2, h * .22);
      if (dead && deathReason) { ctx.fillStyle = '#e7dec6'; ctx.font = `${fs}px monospace`; ctx.fillText(deathReason, w / 2, h * .4); ctx.fillStyle = '#83e8b0'; }
      if (active) {
        ctx.fillStyle = '#e7dec6'; ctx.font = `${fs * .85}px monospace`;
        const kitLines = Saves.KITS.map((kit, i) => `${i + 1} ${kit.name} ${kit.text}`);
        // Her picture (drawFace, above): in the room left of the words, which are centred on w * .57, as big as fits.
        const wordsLeft = w * .57 - Math.max(...[line, ...kitLines].map(text => ctx.measureText(text).width)) / 2;
        const boxLeft = w * .13 + fs * .9, pw = Math.max(fs * 3.4, Math.min(fs * 7, wordsLeft - fs * .9 - boxLeft)), ph = pw * 1.3;
        faceRun(true);   // made on the first frame the screen is up, and started again if it had not loaded
        drawFace(ctx, boxLeft + Math.max(0, (wordsLeft - fs * .9 - boxLeft - pw) / 2), h * .47 - ph / 2, pw, ph);
        ctx.fillText(line, w * .57, h * .34);
        const free = !kitsTaken.has(active.id);
        kitLines.forEach((text, i) => {
          ctx.fillStyle = i === choice && free ? '#83e8b0' : '#9d9c95';
          ctx.fillText(text, w * .57, h * (.46 + i * .08));
        });
        ctx.fillStyle = '#e7dec6';
        ctx.fillText(saved ? `SAVED ${stored ? 'TO BROWSER' : 'FOR THIS SESSION'} · ANY KEY CLOSES`
          : free ? (window.PortGamepad?.enabled ? 'D-PAD PICK · A SAVE + KIT · B SAVE ONLY' : '←/→ PICK · ENTER SAVE + KIT · ESC SAVE ONLY') : (window.PortGamepad?.enabled ? 'KIT TAKEN · A SAVES' : 'KIT TAKEN · ENTER SAVES'), w / 2, h * .79);
      } else if (dead) {
        ctx.fillStyle = '#e7dec6'; ctx.font = `${fs}px monospace`;
        ctx.fillText(checkpoint?.ammo?.cookie > 0 ? (window.PortGamepad?.enabled ? 'A · SPEND 1 COOKIE TO REBIRTH' : 'R · SPEND 1 COOKIE TO REBIRTH') : (window.PortGamepad?.enabled ? 'A · BACK TO THE LAST CHECKPOINT' : 'R · BACK TO THE LAST CHECKPOINT'), w / 2, h * .55);
      } else {
        ctx.fillStyle = '#a8e6c5'; ctx.font = `${fs}px monospace`;
        ctx.fillText(rebirth > 1.4 ? 'SLIPPERY ARRIVAL…' : 'SHAKE IT OFF. READY.', w / 2, h * .56);
        ctx.fillText(window.PortGamepad?.enabled ? 'A TO SKIP' : 'SPACE TO SKIP', w / 2, h * .78);
      }
      ctx.restore();
    }
    function revive() { dead = false; deathReason = null; }   // index.html's free restart when there's no cookie (task 106)
    let deathReason = null;   // a wrong kill says so (task 124)
    return {key, update, draw, save, restore, nearby, baggedIds, revive, set deathReason(v) { deathReason = v; },
      get bagging() { return bagging && {g: bagging.g, k: Math.min(1, bagging.t / BAG_TIME)}; },
      get fill() { return combat.sackLoad; },
      get checkpoint() { return checkpoint; }, get active() { return !!active; },
      get warmed() { return warmed; },   // playtest 7: his last own save at a chimney (chimney.js)
      get rebirth() { return rebirth; }, get dead() { return dead; }};
  }
  return {create};
}());
