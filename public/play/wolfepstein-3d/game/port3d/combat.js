// Combat and floor pickups for the 3D view. Stealth.js remains the only guard simulation.
window.PortCombat = (function () {
  'use strict';
  const SHIV_FLAG = 'mast_cut';   // task 237: the flag that is the candy cane shiv
  // The Silent Night, Santa's silenced .22: the rounds he starts a floor with, the most he can carry, and how far a
  // round (and the laser sight) reaches, in tiles.
  const PISTOL_START = 6, PISTOL_MAX = 10, PISTOL_RANGE = 12;
  // The Silent Night Mk.II (Deck 2's vault, a levels.js supply of type 'pistol_upgrade'): what the gun becomes once the
  // flag is set. max: the rounds it holds (PISTOL_MAX before); cooldown: s between rounds (.24 before); wise / floor:
  // what a round does to a man who is onto Santa (.55 of his health and never less than 55, before). The flag IS the
  // upgrade: it rides in the level's snapshot with the other flags, so a checkpoint or a save from after the vault has
  // the Mk.II and one from before it has the plain gun, with nothing more to keep.
  const UPGRADE = {flag: 'pistol_upgraded', type: 'pistol_upgrade', max: 14, cooldown: .15, wise: .78, floor: 80,
    reach: .7, height: .46, glint: 1.1, glintIn: 14,
    banner: 'SILENT NIGHT MK.II · 14-RD MAG · FAST FIRE', bubble: 'UPGRADED!'};
  function create(THREE, scene, def, player, world, flags, setFlag, sfx, moves, feel = {}) {
    const ammo = {coal: 10, present: 2, cookie: 2, dust: 2, flare: 0, pistol: PISTOL_START, pistolMax: PISTOL_MAX};
    // Not in `pickups`: the flare gun (the shotgun replaced it, task 152) and the pistol's upgrade case, which is drawn and
    // picked up below (sprites3d.js gives every entry here a sprite, and a type it doesn't know gets the medkit).
    const pickups = (def.supplies || []).map((s, i) => ({...s, id: i, taken: false})).filter(s => s.type !== 'flaregun' && s.type !== UPGRADE.type);
    const pickupMeshes = {};   // by pickup id: ids are the supplies index, so a gap where the flare gun was filtered out
    pickups.forEach(s => {
      const color = s.type === 'flaregun' ? 0xe46b3c : s.type === 'coal' ? 0x30343b
        : s.type === 'present' ? 0xb52b45 : 0xd5aa62;
      const mesh = new THREE.Mesh(new THREE.OctahedronGeometry(.22, 0),
        new THREE.MeshLambertMaterial({color, emissive: color, emissiveIntensity: .16, flatShading: true}));
      mesh.position.set(s.x + .5, .34, s.y + .5); scene.add(mesh); pickupMeshes[s.id] = mesh;
    });
    // The Silent Night's brass: three magazines on floor 1, MAG.amount rounds each, and that is all the floor gives
    // (the rest come out of the mercs' pockets, addToSack below). They are combat.js's own, not levels.js supplies, and
    // not in `pickups`: sprites3d.js draws a sprite for every entry there, and a type it doesn't know gets the medkit.
    // Tile coordinates, centred as the supplies are (+ .5). Their ids ride in the snapshot's pickups list beside the
    // supplies' indexes (saves.js keeps that list as plain numbers), so they start well clear of them.
    // (77, 31): the tile first asked for, (76, 30), is a fuel barrel where two walls of the depot's maze meet. Of the open
    // floor round it, this is the tile the camera can see: it looks down from the south-east, so anything standing just
    // north or west of a barrel, a crate or a wall is hidden behind it. Two are hidden that way where they were asked
    // for: (63, 48) by the pier crate south of it, (126, 43) by the south wall of the yacht's corridor (which is one
    // tile wide, so nobody walks it without picking the magazine up). For those, each magazine has a ghost: its own
    // shape in brass, drawn only where something stands in front of it, as Santa and the gift box show through a wall
    // (visuals.js, giftbox.js). And a gold twinkle `glintAt` above each one every `glint` s while Santa is within
    // `glintIn` tiles, high enough to show over a crate's top.
    const MAG = {id: 1000, amount: 2, reach: .6, height: .3, spots: [[63, 48], [77, 31], [126, 43]], glint: 1.1, glintAt: 1.15, glintIn: 14};
    let magGlint = 0;
    const mags = (def.id === 'floor1_yacht' ? MAG.spots : [])
      .map(([x, y], i) => ({id: MAG.id + i, type: 'pistolmag', x, y, amount: MAG.amount, taken: false, mesh: null}));
    if (mags.length) {
      const brass = new THREE.MeshLambertMaterial({color: 0xd2a544, emissive: 0xb07a1c, emissiveIntensity: .45, flatShading: true});
      const bright = new THREE.MeshLambertMaterial({color: 0xf0cf7a, emissive: 0xd9a63a, emissiveIntensity: .55, flatShading: true});
      const steel = new THREE.MeshLambertMaterial({color: 0x2a2d33, flatShading: true});
      const glint = new THREE.MeshBasicMaterial({color: 0xe8c36a, transparent: true, opacity: .45, depthWrite: false, side: THREE.DoubleSide});
      const ghost = new THREE.MeshBasicMaterial({color: 0xf2c75c, transparent: true, opacity: .6, depthFunc: THREE.GreaterDepth, depthWrite: false});   // front faces only: in the open it draws nothing
      const bodyGeo = new THREE.BoxGeometry(.13, .3, .21), plateGeo = new THREE.BoxGeometry(.16, .045, .25);
      const roundGeo = new THREE.CylinderGeometry(.042, .042, .2, 8), ringGeo = new THREE.RingGeometry(.21, .27, 20);
      for (const s of mags) {
        // a stick magazine stood on its floor plate, leaning, the top round showing; a brass ring on the deck under it
        const mag = new THREE.Group(), stick = new THREE.Group();
        const plate = new THREE.Mesh(plateGeo, steel), round = new THREE.Mesh(roundGeo, bright), ring = new THREE.Mesh(ringGeo, glint);
        plate.position.y = -.17; round.position.y = .165; round.rotation.x = Math.PI / 2;
        const through = new THREE.Mesh(bodyGeo, ghost), throughRing = new THREE.Mesh(ringGeo, ghost);
        through.scale.setScalar(1.3); through.renderOrder = throughRing.renderOrder = 6;
        stick.add(new THREE.Mesh(bodyGeo, brass), plate, round, through); stick.rotation.z = .3; stick.scale.setScalar(1.2);
        for (const r of [ring, throughRing]) { r.rotation.x = -Math.PI / 2; r.position.y = .03 - MAG.height; }
        mag.add(stick, ring, throughRing); mag.position.set(s.x + .5, MAG.height, s.y + .5);
        mag.userData.stick = stick; mag.name = 'pistol-mag'; scene.add(mag); s.mesh = mag;
      }
    }
    // The upgrade's case: a slim gunmetal case edged in brass, lid ajar on a crimson glow, turning slowly a hand above
    // the deck over a brass ring. No light of its own (a light more or less recompiles every shader): it glows by
    // emissive, and a gold twinkle goes up from it every `glint` s while Santa is within `glintIn` tiles, as the
    // magazines' does. Gone while the flag is set, back when a restore takes the flag away.
    const upgrades = (def.supplies || []).filter(s => s.type === UPGRADE.type).map((s, i) => ({type: s.type, x: s.x, y: s.y, id: 'upgrade' + i, taken: false, mesh: null}));
    let upgradeGlint = 0;
    if (upgrades.length) {
      const gunmetal = new THREE.MeshLambertMaterial({color: 0x20242c, emissive: 0x0b0d12, flatShading: true});
      const brassM = new THREE.MeshLambertMaterial({color: 0xe2b752, emissive: 0xb07a1c, emissiveIntensity: .55, flatShading: true});
      const glowM = new THREE.MeshBasicMaterial({color: 0xff2f4a});
      const haloM = new THREE.MeshBasicMaterial({color: 0xffc85a, transparent: true, opacity: .4, depthWrite: false, side: THREE.DoubleSide});
      const ringGeo = new THREE.RingGeometry(.3, .37, 28), discGeo = new THREE.CircleGeometry(.3, 28);
      for (const u of upgrades) {
        const root = new THREE.Group(), spin = new THREE.Group();
        const put = (geo, mat, x, y, z, parent = spin) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m; };
        put(new THREE.BoxGeometry(.56, .1, .34), gunmetal, 0, 0, 0);                                    // the case
        for (const x of [-.2, .2]) put(new THREE.BoxGeometry(.05, .112, .352), brassM, x, 0, 0);        // two brass bands
        put(new THREE.BoxGeometry(.5, .012, .28), glowM, 0, .056, 0);                                   // the glow in the seam
        const lid = new THREE.Group(); lid.position.set(0, .06, -.17); lid.rotation.x = -.5; spin.add(lid);   // hinged at the back, ajar
        put(new THREE.BoxGeometry(.56, .045, .34), gunmetal, 0, .0225, .17, lid);
        put(new THREE.BoxGeometry(.57, .014, .35), brassM, 0, .05, .17, lid);
        put(new THREE.BoxGeometry(.16, .03, .03), brassM, 0, .0, .185);                                 // the handle
        for (const x of [-.14, .14]) put(new THREE.BoxGeometry(.05, .034, .012), brassM, x, .03, .172); // the latches
        const can = put(new THREE.CylinderGeometry(.034, .034, .3, 10), brassM, 0, .1, .02); can.rotation.z = Math.PI / 2;   // the suppressor, showing
        spin.rotation.x = .28; spin.position.y = UPGRADE.height;
        const ring = new THREE.Mesh(ringGeo, haloM), pool = new THREE.Mesh(discGeo, new THREE.MeshBasicMaterial({color: 0xff2f4a, transparent: true, opacity: .14, depthWrite: false}));
        for (const m of [ring, pool]) { m.rotation.x = -Math.PI / 2; m.position.y = .03; m.renderOrder = 3; }
        root.add(spin, ring, pool); root.position.set(u.x + .5, 0, u.y + .5);
        root.name = 'pistol-upgrade'; root.userData.spin = spin; scene.add(root); u.mesh = root;
      }
    }
    const boss = Stealth.guards.find(g => g.id === def.boss?.id);
    if (boss) Object.assign(boss, {boss: true, dormant: true, hp: def.boss.hp, maxHp: def.boss.hp});
    // Playtest 5 (Jamie's 21-minute run ended on KILLS: 2 after some eighty men went down): only the shiv, the finale's
    // cane and a barrel ever counted a kill; the .22, the shotgun, the grenades, the Doom Rooms and the deck fights all
    // went down as KNOCKOUTS. Now what the results screen says is what happened:
    //   kills      hostiles (the kill list, the deck crews, the Doom Rooms' men: anyone not staff, not a dog, not the boss)
    //              taken out for good by a weapon (the .22, the shotgun and every first-person gun, a grenade, a
    //              barrel, the shiv, the cane), and every real death.
    //   knockouts  the rest: fists, boots, the choke, the sack, and anyone at all who isn't a hostile (dock workers,
    //              stewards, the dogs, the boss), whatever put him down. Staff are still never a kill from a KO.
    //   lethal     real deaths only (Stealth.kill: the shiv, the cane, a barrel): what stats.js's rank goes by, as
    //              `kills` used to be, so a silent .22 run grades exactly as it did.
    // Each man is counted once a life (`tallied`): a KO finished off by a barrel moves from one column to the other.
    const stats = {time: 0, score: 0, kills: 0, knockouts: 0, alerts: 0, wrongKills: 0, lethal: 0};
    const tallied = new Map();   // guard -> 'kill' | 'ko' | 'seen' (down when a restore put him back): this life's count
    const hostile = g => !!g && !g.boss && g.type !== 'dog' && g.list !== 'staff';
    function tallyDown(g, lethal) {
      if (!g || tallied.has(g)) return;
      if (lethal && hostile(g)) { stats.kills++; tallied.set(g, 'kill'); }
      else { stats.knockouts++; tallied.set(g, 'ko'); }
    }
    // Stealth.kill went through: a death. Score and the wrong kill as before (staff dying is still the fine and the line).
    function tallyDeath(g) {
      const was = tallied.get(g);
      if (was === 'ko') stats.knockouts = Math.max(0, stats.knockouts - 1);
      if (was !== 'kill' && was !== 'seen') stats.kills++;
      tallied.set(g, 'kill');
      stats.lethal = (stats.lethal || 0) + 1;
      stats.score += g.list === 'confirmed' ? 100 : 0;
      if (g.list !== 'confirmed') { stats.wrongKills++; feel.onWrongKill?.(g); }
    }
    let seedTally = false;   // a restore just happened: the men it left down were counted in its stats already
    function pruneTally() {
      if (seedTally) { seedTally = false; for (const g of Stealth.guards) if (Stealth.isDown(g) || g.bagged) tallied.set(g, 'seen'); }
      for (const g of tallied.keys()) if (!Stealth.isDown(g) && !g.bagged) tallied.delete(g);   // up again: a new life
    }
    let lastPhase = Stealth.phase;
    let lastFire = 0;
    let held = null;
    let melee = null, riposte = null, stompCd = 0;
    // Playtest 5 (Jamie: the Jump Slam was finicky in a fast fight). It was Shift + S on the keys only (the pad had no
    // way to it at all), needed him already running, and a press a hair early (mid-roll, on the cooldown's last
    // moments) was lost. Now any melee button (A / Q / S on the keys, B on the pad) while running is the slam; a press
    // that can't go yet waits `buffer` s for its moment; the leap bends toward the nearest man on his feet in front
    // (`assist`: tiles, half-angle), and the landing always lands, even over a long frame.
    const STOMP = {cooldown: 1, buffer: .32, radius: 3.2, assist: 4.6, assistArc: 62 * Math.PI / 180};
    let stompWant = 0, stompLive = null;
    const combo = {step: 0, timer: 0}, bowling = [];

    function setMelee(kind, dur, hitAt, target, angle) {
      melee = {kind, t: 0, dur, hitAt, target, angle};
    }
    function bubble(text, style, t) {
      player.actionBubble = {text, style, t, at: performance.now()};
    }
    const available = g => !g.dormant && !g.offstage && !g.bagged && g.state !== 'held';
    const standing = g => available(g) && !Stealth.isDown(g);
    const distance = g => Math.hypot(g.x - player.x, g.y - player.y);
    const guardAngle = g => Math.atan2(g.y - player.y, g.x - player.x);
    const visible = g => world.lineOfSight(player.x, player.y, g.x, g.y);
    const toward = (angle, dist) => ({x: Math.cos(angle) * dist, y: Math.sin(angle) * dist});
    const fromSanta = () => ({x: player.x, y: player.y});
    function closest(range, eligible) {
      let target = null;
      for (const g of Stealth.guards) {
        const d = distance(g);
        if (d <= range && eligible(g) && visible(g)) { target = g; range = d; }
      }
      return target;
    }
    // Jamie's playtest, 2026-11-26 ("let the santa players just wack away"): staff (dock workers, stewards) used to be
    // held at 1 hp here, so a whacked one stood there for ever. They go down like anyone else now: out cold, not dead.
    // lethal: a weapon (the .22): a hostile it puts down for good is a kill on the results screen. Blows are knockouts.
    function strike(g, amount, push = null, lethal = false) {
      const result = Stealth.damage(g, amount, push, world);
      if (result === 'ko' || result === 'splash') {
        tallyDown(g, lethal);
        stats.score += g.boss ? 1000 : 50;
        if (g.boss) { setFlag('boss_down'); if (!g.dropsCard) setFlag('keycard'); }
      }
      return result;
    }
    function startBowling(g, distLeft, speed, wrap) {
      g.giftWrapped = wrap;
      g.windup = 0;
      g.stagger = Math.max(g.stagger || 0, distLeft / speed);
      bowling.push({g, dir: player.angle, distLeft, speed, hitSet: new Set([g]), hits: 0, zapped: false});
    }
    function updateBowling(dt) {
      for (const g of Stealth.guards) if (g.giftWrapped > 0) g.giftWrapped = Math.max(0, g.giftWrapped - dt);
      for (let i = bowling.length - 1; i >= 0; i--) {
        const b = bowling[i], g = b.g;
        if (!available(g) || g.state === 'dead') { bowling.splice(i, 1); g.giftWrapped = 0; continue; }
        let left = Math.min(b.distLeft, b.speed * dt);
        while (left > 0) {
          const step = Math.min(.25, left), delta = toward(b.dir, step);
          if (feel.barrelAt?.(g.x + delta.x, g.y + delta.y, 1.15)) { b.distLeft = 0; break; }
          if (!world.canOccupy(g.x + delta.x, g.y + delta.y)) {
            strike(g, 30);
            window.FX?.spawn?.('giftwrap', {x: g.x, y: .8, z: g.y}, {radius: 1.6});
            sfx.hitthrow?.();
            b.distLeft = 0;
            break;
          }
          g.x += delta.x; g.y += delta.y;
          left -= step; b.distLeft -= step;
          for (const o of Stealth.guards) {
            if (b.hitSet.has(o) || !standing(o) || Math.hypot(o.x - g.x, o.y - g.y) > 1.05 ||
                !world.lineOfSight(g.x, g.y, o.x, o.y)) continue;
            b.hitSet.add(o);
            strike(o, 45, toward(Math.atan2(o.y - g.y, o.x - g.x), .8));
            Stealth.stun(o, 6, {x: g.x, y: g.y});
            splat(o, true);
            feel.onBowlingHit?.(o, ++b.hits);
            bubble(b.hits > 1 ? 'STRIKE ×' + b.hits + '!' : 'STRIKE!', 'gold', 1);
          }
          const nearWire = !!feel.wireNear?.(g.x, g.y, 1.4);
          if (nearWire && !b.zapped) {
            sfx.wireZap?.(1);
            window.FX?.spawn?.('burst', {x: g.x, y: .65, z: g.y}, {size: .7, colors: ['ice', 'white', 'gold']});
          }
          b.zapped = nearWire;
        }
        if (b.distLeft <= 1e-6) {
          Stealth.stun(g, 6, fromSanta());
          bowling.splice(i, 1);
        }
      }
    }
    function frostStomp(s = player.stomp) {
      if (s) s.hit = true;
      stompLive = null;
      const affected = Stealth.guards.filter(g => standing(g) && distance(g) <= STOMP.radius && visible(g));
      for (const g of affected) {
        strike(g, 28, toward(guardAngle(g), .9));
        Stealth.stun(g, 4.5, fromSanta());
        if (g.state === 'ko') g.dusted = true;
      }
      window.FX?.spawn?.('frost', {x: player.x, y: 0, z: player.y}, {guards: affected.filter(g => g.state === 'ko' && g.dusted)});
      window.FX?.spawn?.('burst', {x: player.x, y: .2, z: player.y}, {size: 1.6, colors: ['ice', 'white', 'gold']});
      FX.glow?.('white', player.x, .25, player.y, 1.4, .18);   // playtest 5: a white flash on the deck as he lands
      feel.barrelAt?.(player.x, player.y, 1.8);
      if (sfx.slam) sfx.slam(); else sfx.hitkick();
      if (affected.length) sfx.hitkick?.();
      Stealth.brawl(player.x, player.y, 'throw', world);
      feel.onStomp?.(affected);
      bubble(affected.length > 1 ? 'HO-HO-DOWN ×' + affected.length + '!' : 'HO-HO-DOWN!', 'ice', 1.1);
    }
    // Who the leap bends toward: the nearest man on his feet in front of him, within STOMP.assist tiles and in sight.
    function stompAim() {
      let best = null, bd = STOMP.assist;
      for (const g of Stealth.guards) {
        if (!standing(g)) continue;
        const d = distance(g), off = Math.abs(Math.atan2(Math.sin(guardAngle(g) - player.angle), Math.cos(guardAngle(g) - player.angle)));
        if (d < bd && off <= STOMP.assistArc && visible(g)) { bd = d; best = g; }
      }
      return best ? guardAngle(best) : player.angle;
    }
    // Leap now if he can. False: not now (busy, cooling down); the caller may buffer the press.
    function tryStomp() {
      if (stompCd > 0 || held || player.inBox || !feel.startStomp) return false;
      if (!feel.startStomp(stompAim())) return false;
      stompCd = STOMP.cooldown; stompWant = 0; stompLive = player.stomp || null;
      sfx.swoosh?.(true);
      combo.step = combo.timer = 0;
      bubble('JUMP SLAM!', 'ice', .55);
      return true;
    }
    // A melee press while running (keys or pad): the slam, now or as soon as it can go.
    function stompPress() {
      if (tryStomp()) return true;
      if (player.stomp) return true;   // already in the air: the press is his
      stompWant = STOMP.buffer;
      return true;
    }
    const runningNow = () => !!(player.running || feel.shiftDown?.());
    function counter() {
      const g = riposte?.g;
      if (!g || riposte.t <= 0 || !standing(g) || distance(g) > 2.2 || !visible(g)) return false;
      player.angle = guardAngle(g);
      strike(g, 40, toward(player.angle, .75));
      Stealth.stun(g, 8, fromSanta());
      setMelee('counter', .34, .35, g, player.angle);
      sfx.hitcane?.();
      feel.onCounter?.(g);
      bubble('COUNTER!', 'gold', 1);
      riposte = null;
      combo.step = combo.timer = 0;
      return true;
    }
    function dominoKick() {
      const t = closest(1.75, standing);
      setMelee('boot_kick', .40, .38, t, player.angle);
      if (!t) { sfx.whiff(); return false; }
      const x = t.x, y = t.y;
      strike(t, 36, toward(player.angle, 2.8));
      Stealth.stun(t, 4.5, fromSanta());
      sfx.hitkick();
      if (Math.hypot(t.x - x, t.y - y) < 1.3 && !t.boss && !t.invuln) {
        splat(t, true);
        sfx.thunk?.();
      }
      const dx = t.x - x, dy = t.y - y, len2 = dx * dx + dy * dy;
      for (const g of Stealth.guards) {
        if (g === t || !standing(g)) continue;
        const u = len2 > 1e-4 ? Math.max(0, Math.min(1, ((g.x - x) * dx + (g.y - y) * dy) / len2)) : 1;
        const px = x + dx * u, py = y + dy * u;
        if (Math.hypot(g.x - px, g.y - py) > 1 || !world.lineOfSight(px, py, g.x, g.y)) continue;
        strike(g, 28, toward(player.angle, .65));
        Stealth.stun(g, 4.5, {x: px, y: py});
        bubble('DOMINO!', 'gold', 1);
      }
      feel.barrelAt?.(t.x, t.y, 1.15);
      feel.onFinisher?.(t);
      return true;
    }
    function punchCombo(mode) {
      if (counter()) return true;
      const attacker = closest(2.4, g => standing(g) && g.windup > 0 && g.windup <= .48);
      if (attacker) {
        player.angle = guardAngle(attacker);
        Stealth.parry(attacker);
        sfx.parry?.();
        setMelee('parry', .26, .25, attacker, player.angle);
        riposte = {g: attacker, t: 1.15};
        feel.onParry?.(attacker);
        bubble('PARRY!', 'gold', .9);
        combo.step = combo.timer = 0;
        return true;
      }
      const step = combo.timer > 0 ? Math.min(3, combo.step + 1) : 1;
      combo.step = step === 3 ? 0 : step;
      combo.timer = step === 3 ? 0 : .70;
      if (step === 3) return dominoKick();
      if (step === 1) {
        const t = closest(1.45, standing);
        setMelee('jab', .24, .38, t, player.angle);
        return blow(t, 14, 'hitpunch', mode);
      }
      const nudge = toward(player.angle, .3);
      if (world.canOccupy(player.x + nudge.x, player.y + nudge.y)) { player.x += nudge.x; player.y += nudge.y; }
      const t = closest(1.7, standing), landed = blow(t, 22, 'hitcane', mode);
      if (!landed) sfx.swoosh?.(false);
      setMelee('cane_whip', .30, .42, t, player.angle);
      return landed;
    }
    function punt() {
      const g = closest(1.9, q => available(q) && q.state !== 'dead' && !q.boss && q.type !== 'dog' &&
        !bowling.some(b => b.g === q) && Math.cos(guardAngle(q) - player.angle) > 0);
      if (!g) return false;
      player.angle = guardAngle(g);
      if (g.state === 'ko') {
        // Damage ignores KO guards. Clear the old knockout before starting the punt's recovery.
        g.state = 'patrol';
        g.koSpin = 0;
        g.silly = g.dusted = false;
        g.afterStun = null;
        g.hp = Math.max(1, g.hp);
        strike(g, Math.min(1, g.hp - 1));
      }
      startBowling(g, 4.2, 12.5, 1.25);
      setMelee('punt', .42, .35, g, player.angle);
      window.FX?.spawn?.('giftwrap', {x: g.x, y: .9, z: g.y}, {radius: 1.5});
      sfx.poof?.();
      sfx.hitkick?.();
      bubble('SPECIAL DELIVERY!', 'gold', 1.15);
      return true;
    }
    function resetCombos() {
      bowling.length = 0;
      melee = riposte = null;
      combo.step = combo.timer = stompCd = stompWant = 0; stompLive = null;
      player.wallKnock = 0;
      player.actionBubble = null;
      for (const g of Stealth.guards) g.giftWrapped = 0;
    }
    // Task 116, the 2D numbers: a held guard is carried HOLD_OFFSET in front (a human
    // shield) with Santa at HOLD_SPEED; a KO'd guard is dragged DRAG_OFFSET behind at
    // DRAG_SPEED (player.slow, read by player.js). F drops the body, V bags it (sack.js).
    const HOLD_OFFSET = .6, HOLD_SPEED = .6, DRAG_OFFSET = .7, DRAG_SPEED = .55;
    let dragging = null;
    let choking = false;   // task 106: tap A starts the choke and it plays out (2D), no need to hold
    // Task 131 (Jamie): the sack is the takedown. F behind an unaware guard swings
    // it: he's knocked silly for SILLY s (stars), then V bags him (sack.js). Fail
    // to bag him and he comes round and goes looking where he was hit. With
    // SACK_SIZE guards in it the sack is LOADED: F slams anyone in front (aware or
    // not) for SLAM.hits connecting swings, then it's delivered and empty again.
    const SWING = {time: .62, hitAt: .7, reach: 1.45, slack: .3, silly: 8};   // task 133: a twirl overhead, then down; slack: task 164
    const SLAM = {time: .8, hitAt: .7, reach: 1.8, arc: 75 * Math.PI / 180, damage: 100, boss: 45, push: 1.8, hits: 7};
    let swing = null;               // {t, heavy, hit}: the swing in progress
    let sackLoad = 0, slamHits = 0; // guards in the sack since it was last emptied; loaded swings left
    // Task 157: a coal or cookie throw you can see. Look only: the throw has already
    // resolved when this starts. `toss` is the clock visuals.js poses his arm on
    // (wind-up, release at TOSS.release, follow-through); fx/toss.js flies it.
    const TOSS = {time: .3, release: .4};
    let toss = null;
    // Task 237 (Jamie): the candy cane shiv. Santa has it once the mast is cut (the flag is the weapon, so saves carry it).
    // A dodge roll (player.js, untouched) that ends within `reach` tiles of a standing mercenary, or passed that close
    // to one and ends within `pass`, comes up into a stab to the neck: he closes to `stop` tiles over the rise, the blade
    // goes in at hitAt of `time` s and the man is dead (Stealth.kill). `stagger`: s he clutches his neck on his feet
    // before he drops (stealth.js's koSpin, which every renderer already reads as the falling beat). noise: tiles, the
    // roll's own. Who it is for (Jamie, 2026-11-19: confirmed mercs only, for now): spareStaff leaves anyone not on the
    // kill list alone (dock workers, stewards), and the dogs (the guard_dog sprites) and the boss (the Yachtmaster,
    // invulnerable through part 1 or not) are never a target either way. A roll that ends beside any of them is a roll.
    const SHIV = {spareStaff: true, flag: SHIV_FLAG, time: .5, hitAt: .45, reach: 1, pass: 1.7, stop: .62, lunge: 7, stagger: .8, noise: 2, neck: 1.38};
    let shiv = null;                // {t, g, hit}: the stab in progress
    let rolling = false;            // a roll was running last frame
    const passed = new Map();       // guard -> the nearest he came to Santa during this roll
    const hasShiv = () => flags.has(SHIV.flag);
    const shivable = g => !Stealth.isDown(g) && !g.dormant && !g.offstage && !g.bagged && g.state !== 'held' &&
      !g.boss && !g.invuln && g.type !== 'dog' && !(SHIV.spareStaff && g.list !== 'confirmed');
    function endShiv() { shiv = null; player.shiv = null; }
    // The marks the shiv leaves on a man (look only): shivved / shivFor, the clock of his reel; shivBody, his body stays
    // on the deck. Only the dead carry them, so anyone stood up again (a checkpoint, R, a load, a reset) is clean: no
    // hands at his neck, no reel, and if he dies again some other way his body goes as anyone's does.
    function unmarkLiving() {
      for (const g of Stealth.guards) if (g.state !== 'dead' && (g.shivBody || g.shivved || g.shivFor)) { g.shivBody = false; g.shivved = 0; g.shivFor = 0; }
    }
    function shivTarget() {
      let best = null, bd = Infinity;
      for (const g of Stealth.guards) {
        if (!shivable(g)) continue;
        const d = Math.hypot(g.x - player.x, g.y - player.y);
        if (d < bd && (d <= SHIV.reach || (d <= SHIV.pass && (passed.get(g) ?? Infinity) <= SHIV.reach)) && world.lineOfSight(player.x, player.y, g.x, g.y)) { bd = d; best = g; }
      }
      return best;
    }
    // Every frame: watch a roll go by, and start the stab on the frame it ends in a crouch (a roll cut short by a mode
    // change ends standing and stabs nobody). allowed: the overhead sneak and the overhead fight, never first person.
    function watchRoll(allowed) {
      if (player.roll) {
        if (!rolling) passed.clear();
        rolling = true;
        if (allowed && hasShiv()) for (const g of Stealth.guards) {
          if (!shivable(g)) continue;
          const d = Math.hypot(g.x - player.x, g.y - player.y);
          if (d < (passed.get(g) ?? Infinity)) passed.set(g, d);
        }
        return;
      }
      if (!rolling) return;
      rolling = false;
      const g = allowed && hasShiv() && player.crouch && !shiv ? shivTarget() : null;
      passed.clear();
      if (!g) return;
      shiv = {t: 0, g, hit: false};
      player.crouch = false;
      player.shiv = {g, stop: SHIV.stop, speed: SHIV.lunge, hit: false};   // player.js holds him and closes the gap
      sfx.swoosh ? sfx.swoosh(false) : sfx.whiff();
      feel.onShivStart?.(g);
    }
    function shivLand() {
      const g = shiv.g;
      shiv.hit = true; if (player.shiv) player.shiv.hit = true;
      Stealth.noise(player.x, player.y, SHIV.noise, world, true);
      // still a man it is for, still in reach, and nothing between them now (a door shut, a corner) or it goes into the air
      if (!shivable(g) || Math.hypot(g.x - player.x, g.y - player.y) > SHIV.pass || !world.lineOfSight(player.x, player.y, g.x, g.y)) { sfx.whiff(); shiv.missed = true; return; }
      if (!Stealth.kill(g)) { sfx.whiff(); shiv.missed = true; return; }
      g.koSpin = SHIV.stagger;                                   // on his feet, hands to his neck, then down
      g.shivved = g.shivFor = SHIV.stagger; g.shivBody = true; g.hitDir = Math.atan2(g.y - player.y, g.x - player.x);   // look only (visuals.js, sprites3d.js, anim3d.js)
      tallyDeath(g);
      sfx.hitcane ? sfx.hitcane() : sfx.hitpunch();
      if (window.FX && FX.has && FX.has('eggnog') && (!window.PortGfx || PortGfx.gore))
        FX.spawn('eggnog', {x: g.x, y: SHIV.neck, z: g.y}, {big: true, gore: true, dir: {x: g.x - player.x, y: .2, z: g.y - player.y}});   // arterial gore jet from the neck
      feel.onShiv?.(g);
    }
    function showToss(kind, tx, ty, height, extra) {
      toss = {t: 0, kind};
      FX.spawn('toss', {x: player.x, y: .95, z: player.y},
        {kind, angle: player.angle, to: {x: tx, y: height, z: ty}, release: TOSS.time * TOSS.release, ...extra});
    }
    // How far a throw along his heading gets before a wall (up to limit).
    function clearAlong(limit) {
      const c = Math.cos(player.angle), s = Math.sin(player.angle);
      for (let d = .5; d <= limit; d += .25) if (!world.lineOfSight(player.x, player.y, player.x + c * d, player.y + s * d)) return Math.max(.4, d - .3);
      return limit;
    }
    const coalPreview = FX.throwPreview(THREE, scene);
    const coalBarrels = [];
    for (const [y, row] of def.grid.entries()) for (let x = 0; x < row.length; x++)
      if (row[x] === 'F') coalBarrels.push({x, y});
    let charge = null;
    function cancelCoal() { charge = null; coalPreview.hide(); }
    // index.html throws W's coal when W comes up (releaseCoal). E charges the same throw (key, below) and nobody is
    // listening for it, so it is heard here. This only takes a note: update() throws on the next frame, after
    // index.html's own keyup has had its say, so a throw let go under a card or a call is cancelled there, as W's is.
    window.addEventListener('keyup', e => { if (e.code === 'KeyE' && charge && charge.key === 'KeyE') charge.up = true; });
    function coalAim() {
      const t = (performance.now() - charge.start) / 1000, quick = t < .14;
      const k = Math.min(1, Math.max(0, (t - .14) / .6));
      const power = quick ? .45 : .35 + .65 * k, range = quick ? 6.5 : 4 + 8.5 * k;
      const d = clearAlong(range), c = Math.cos(player.angle), s = Math.sin(player.angle);
      let best = range + .001, target = null, x = player.x + c * d, y = player.y + s * d, h = d < range ? .8 : .06;
      function consider(obj, tx, ty, height, barrel = false) {
        const dx = tx - player.x, dy = ty - player.y, r = Math.hypot(dx, dy);
        if (r >= best || dx * c + dy * s < r * Math.cos(.26)) return;
        const near = barrel ? Math.max(0, 1 - .72 / r) : 1;
        if (!world.lineOfSight(player.x, player.y, player.x + dx * near, player.y + dy * near)) return;
        best = r; target = obj; x = tx; y = ty; h = height;
      }
      for (const g of Stealth.guards) if (!Stealth.isDown(g) && !g.offstage && !g.dormant) consider(g, g.x, g.y, 1.45);
      const game = window.Port3D, hazards = game?.hazards;
      if (hazards) {
        for (const v of hazards.cameras) if (!v.broken) consider(v, v.x, v.y, v.height);
        for (const v of hazards.drones) if (v.alive && !v.falling) consider(v, v.x, v.y, v.h);
        for (const v of hazards.lasers) if (!v.cut) consider(v, v.x, v.y, v.height);
      }
      for (const b of coalBarrels) if (game?.level.tileAt(b.x, b.y).barrel)
        consider('barrel', b.x + .5, b.y + .5, .55, true);
      return {x, y, h, target, power, quick};
    }
    function releaseCoal() {
      if (!charge) return;
      const {x, y, h, target, power, quick} = coalAim();
      cancelCoal();
      if (ammo.coal <= 0) return;
      ammo.coal--;
      if (target === 'barrel') feel.barrelAt?.(x, y, .1);
      else if (target?.kind === 'camera') {
        target.broken = true; target.catching = target.cone.visible = target.led.visible = target.glass.visible = false;
        target.head.rotation.x = .55; sfx.smash?.();
        window.Port3D?.play.say('CAMERA OUT', '#8ef', 1.4);
      } else if (target?.kind === 'drone') {
        target.falling = true; target.vy = 1.5; target.catching = target.light.visible = target.beam.visible = target.cone.visible = false;
        sfx.thunk?.();
      } else if (target?.kind === 'panel') {
        target.cut = true; target.live = target.beams.visible = false; sfx.spark?.();
        window.Port3D?.play.say('LASERS OFF', '#8ef', 1.4);
      } else if (target && Stealth.stun(target, power >= .85 ? 6.5 : 5, fromSanta()) && power >= .85) {
        const nudge = toward(guardAngle(target), .3);
        if (world.canOccupy(x + nudge.x, y + nudge.y)) { target.x += nudge.x; target.y += nudge.y; }
      }
      Stealth.noise(player.x, player.y, 5, world, true); sfx.throwIt(); feel.onQuip?.('coal');
      showToss('coal', x, y, h, {release: 0, power, quick});
      toss.t = TOSS.release;
    }
    // ---- The Silent Night: the silenced .22, its laser sight and its brass ----
    // Sneak only. A round is a straight line from Santa's chest (height) along his heading, out to PISTOL_RANGE or
    // to whatever stops it first: a wall, a crate or a shut door (world.lineOfSight), a fuel barrel (it goes up, as
    // coal sets one off), or the nearest man on his feet within `radius` of the line. It never kills: a hit is
    // strike() (Stealth.damage), which at worst leaves a man out cold, staff included, so nothing here is ever a wrong
    // kill. A man who hasn't made Santa goes down to one round. One who is onto him (WISE, below) takes `wise` of his
    // full health a round and never less than `floor` (55 of a normal 100), so a fresh mercenary takes two at any
    // difficulty's health. The boss, if he is ever up in the sneak, takes `floor`.
    // noise: tiles the suppressed shot carries (a coal throw is 5). cooldown / dry: s between rounds, and after the
    // click of an empty gun. bag: rounds off a mercenary going into the sack. The rest is look only: muzzle, how far in
    // front of him the line starts; body, how far short of a man's middle it stops; low, the height it lands on a dog;
    // beam / halo / dot, the laser's thicknesses; tracer, s the shot's streak lasts.
    // Playtest 3 (Jamie: "looks like it's coming out of his crotch"): the line used to start at `height` .92 from the
    // middle of him, which on a 1.9-tile Santa is his belt buckle. Now it leaves the tip of the gun's suppressor:
    // chars3d.js hands that in every frame the 3D Santa holds the gun up (aimFrom); otherwise (the sprites, K off, or
    // the moment he raises it) it starts at his gun hand: `muzzle` in front of him, `side` to his right, at `chest`.
    // height: a man's chest (where the dot lands on one); barrel: the dot's height on a fuel barrel. On a wall or at
    // the end of its reach the line runs level from the muzzle.
    const PISTOL = {radius: .42, height: 1.22, cooldown: .24, dry: .22, noise: 3.5, wise: .55, floor: 55, bag: 2,
      muzzle: .5, side: .12, chest: 1.32, barrel: .55, body: .2, low: .45, beam: .016, halo: .06, dot: .05, tracer: .09,
      coneCos: Math.cos(18 * Math.PI / 180), conePad: .9, hold: .45, shotHold: 1.2};
    // The Mk.II (UPGRADE, above). The gun's numbers follow the flag, every frame and at every restore: PISTOL's own
    // cooldown / wise / floor and ammo.pistolMax are the plain gun's or the Mk.II's, never a mix, so R, a checkpoint,
    // a bag or a browser save from either side of the vault comes back right whichever order things are put back in.
    const PISTOL_PLAIN = {cooldown: PISTOL.cooldown, wise: PISTOL.wise, floor: PISTOL.floor};
    const upgraded = () => flags.has(UPGRADE.flag);
    function syncUpgrade() {
      const on = upgraded(), want = on ? UPGRADE : PISTOL_PLAIN;
      PISTOL.cooldown = want.cooldown; PISTOL.wise = want.wise; PISTOL.floor = want.floor;
      ammo.pistolMax = on ? UPGRADE.max : PISTOL_MAX;
      if (ammo.pistol > ammo.pistolMax) ammo.pistol = ammo.pistolMax;
      for (const u of upgrades) { u.taken = on; u.mesh.visible = !on; }
      return on;
    }
    // Santa opens the case: the flag, a full magazine of the new size, and the news.
    function takeUpgrade(u) {
      setFlag(UPGRADE.flag);
      syncUpgrade();
      ammo.pistol = ammo.pistolMax; pistolCd = 0;
      sfx.checkpoint?.(); sfx.heal?.();
      bubble(UPGRADE.bubble, 'gold', 2.4);
      window.Port3D?.play?.say?.(UPGRADE.banner, '#ffd76a', 3.6);
      window.FX?.spawn?.('burst', {x: u.x + .5, y: UPGRADE.height, z: u.y + .5}, {size: 1.1, colors: ['gold', 'white']});
      FX.glow?.('gold', u.x + .5, UPGRADE.height + .3, u.y + .5, .9, .6);
    }
    // saves.js keeps only the ammo it knows (coal, present, cookie, dust, flare) and a list of pickup numbers, so the
    // rounds in the gun ride in that list as PISTOL_SAVE + n and a browser save brings them back (restore, below).
    const PISTOL_SAVE = 5000;
    // Onto Santa already: the whole floor is (ALERT), or this one has seen him and is calling it in or coming for him.
    const WISE = new Set(['chase', 'spotted', 'radio', 'toalarm', 'pressing']);
    const wise = g => Stealth.phase === 'alert' || WISE.has(g.state);
    function pistolDamage(g) {
      if (g.boss) return PISTOL.floor;
      if (!wise(g)) return Math.max(1, g.hp);
      return Math.max(PISTOL.floor, Math.ceil(g.maxHp * PISTOL.wise));
    }
    let pistolCd = 0, santaDown = false;   // s until the next round; update()'s `down` (he is dying)
    // In the sneak, on his feet, hands free: the laser is on and (off its cooldown) the gun fires. Not in the gift
    // box, mid-roll or mid-stomp, not carrying or dragging anyone, not swinging the sack, bagging or stabbing.
    function pistolReady(mode) {
      return mode === 'sneak' && moves.can('pistol', mode) && !santaDown && !player.dead && !player.inBox &&
        !player.dodging && !player.roll && !player.stomp && !player.carrying && !held && !dragging &&
        !player.shiv && !shiv && !swing && !player.bagging;
    }
    // Rounds into the gun, up to what he can carry. Returns how many went in (0: it was full).
    function addRounds(n) {
      const got = Math.max(0, Math.min(n, ammo.pistolMax - ammo.pistol));
      if (got > 0) { ammo.pistol += got; bubble('+' + got + ' .22', 'gold', .9); }
      return got;
    }
    // Where a ray from (px, py) along (c, s) enters the tile at (tx, ty): the distance, or null if it misses.
    function rayTile(px, py, c, s, tx, ty) {
      let t0 = 0, t1 = Infinity;
      if (Math.abs(c) < 1e-9) { if (px < tx || px > tx + 1) return null; }
      else { const a = (tx - px) / c, b = (tx + 1 - px) / c; t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b)); }
      if (Math.abs(s) < 1e-9) { if (py < ty || py > ty + 1) return null; }
      else { const a = (ty - py) / s, b = (ty + 1 - py) / s; t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b)); }
      return t0 <= t1 ? t0 : null;
    }
    // The line, for the laser every frame and for a round: where it stops (x, y at height h, dist along it), and on
    // what (target: a man; barrel: a fuel barrel's tile; stopped: it hit something, a wall included). One object, reused.
    const ray = {c: 1, s: 0, dist: 0, x: 0, y: 0, h: PISTOL.height, target: null, barrel: null, stopped: false};
    function pistolRay() {
      const px = player.x, py = player.y, c = Math.cos(player.angle), s = Math.sin(player.angle);
      // lineOfSight holds out to the wall and no further, so the wall is found by halving (about a centimetre in ten)
      let wall = PISTOL_RANGE, stopped = false;
      if (!world.lineOfSight(px, py, px + c * wall, py + s * wall)) {
        let lo = 0;
        for (let i = 0; i < 10; i++) {
          const mid = (lo + wall) / 2;
          if (world.lineOfSight(px, py, px + c * mid, py + s * mid)) lo = mid; else wall = mid;
        }
        wall = Math.max(0, lo - .06); stopped = true;   // just proud of the wall's face
      }
      let dist = wall, target = null, barrel = null;
      for (const g of Stealth.guards) {
        if (!standing(g)) continue;
        const dx = g.x - px, dy = g.y - py, along = dx * c + dy * s, off = Math.abs(dy * c - dx * s);
        if (along <= 0 || off > PISTOL.radius) continue;
        const near = Math.max(0, along - Math.sqrt(PISTOL.radius * PISTOL.radius - off * off));
        if (near < dist && visible(g)) { dist = near; target = g; }
      }
      // a barrel stands lower than the eye line lineOfSight looks along, so the walls above never stop the line at one
      const tiles = window.Port3D?.level;
      if (tiles) for (const b of coalBarrels) {
        if (Math.abs(b.x + .5 - px) > dist + 1 || Math.abs(b.y + .5 - py) > dist + 1) continue;
        const t = rayTile(px, py, c, s, b.x, b.y);
        if (t === null || t >= dist || !tiles.tileAt(b.x, b.y).barrel) continue;
        dist = Math.max(0, t - .02); barrel = b; target = null;
      }
      if (target) dist = Math.min(wall, Math.max(dist, (target.x - px) * c + (target.y - py) * s - PISTOL.body));   // on his chest, not the air in front of him
      ray.c = c; ray.s = s; ray.dist = dist; ray.x = px + c * dist; ray.y = py + s * dist;
      ray.h = target ? (target.type === 'dog' ? PISTOL.low : PISTOL.height) : barrel ? PISTOL.barrel : PISTOL.chest;
      ray.target = target; ray.barrel = barrel; ray.stopped = stopped || !!target || !!barrel;
      return ray;
    }
    // The sight (look only): a thin crimson line from the muzzle and a dot on whatever it lands on. Unlit, see-through
    // and off the depth buffer, so the post pass draws no ink line round it.
    const laser = new THREE.Group(); laser.name = 'pistol-laser'; laser.visible = false; scene.add(laser);
    const crimson = opacity => new THREE.MeshBasicMaterial({color: 0xe0102e, transparent: true, opacity, depthWrite: false});
    const lineGeo = new THREE.BoxGeometry(1, 1, 1), dotGeo = new THREE.SphereGeometry(1, 10, 8);
    const beam = new THREE.Mesh(lineGeo, crimson(.55)), halo = new THREE.Mesh(lineGeo, crimson(.12));
    const dot = new THREE.Mesh(dotGeo, crimson(.9)), dotHalo = new THREE.Mesh(dotGeo, crimson(.22));
    for (const m of [halo, beam, dotHalo, dot]) { m.renderOrder = 4; laser.add(m); }
    // the shot's streak: the same line, pale, for a blink
    const tracer = new THREE.Mesh(lineGeo, new THREE.MeshBasicMaterial({color: 0xffe9b0, transparent: true, opacity: 0, depthWrite: false}));
    tracer.name = 'pistol-tracer'; tracer.visible = false; tracer.renderOrder = 5; scene.add(tracer);
    let tracerT = 0;
    const lineFrom = new THREE.Vector3(), lineTo = new THREE.Vector3();
    // Lay a unit box from a to b, `thick` across (its length runs down its own z, which lookAt turns onto b).
    function stretch(mesh, a, b, thick) {
      mesh.position.copy(a).add(b).multiplyScalar(.5);
      mesh.scale.set(thick, thick, Math.max(.001, a.distanceTo(b)));
      mesh.lookAt(b);
    }
    // Playtest 3: the gun's muzzle in the world while chars3d.js has the 3D Santa holding it up (null: work it out here).
    // Santa walks gun-down (candy cane in hand) and only raises the .22 + laser when aiming near a live target (or briefly after firing).
    // Playtest 6 (Jamie): keep the gun holstered in the opening room until the player presses Fire OR enters the 2nd room.
    let muzzleAt = null, pistolUpNow = false, pistolHoldT = 0;
    const firstRoom = def.puzzle && def.puzzle.rooms && def.puzzle.rooms[0];
    const inFirstRoom = () => !!(firstRoom && player.x >= firstRoom.x0 - .5 && player.x <= firstRoom.x1 + .5 && player.y >= firstRoom.y0 - .5 && player.y <= firstRoom.y1 + .5);
    let pistolUnlocked = !firstRoom;
    function pistolTargetInView() {
      const px = player.x, py = player.y, c = Math.cos(player.angle), s = Math.sin(player.angle);
      const inCone = (tx, ty) => {
        const dx = tx - px, dy = ty - py, d = Math.hypot(dx, dy);
        if (d < .05 || d > PISTOL_RANGE) return false;
        const along = dx * c + dy * s;
        if (along <= 0) return false;
        const off = Math.abs(dy * c - dx * s);
        if (along / d < PISTOL.coneCos && off > PISTOL.conePad) return false;
        return world.lineOfSight(px, py, tx, ty);
      };
      for (const g of Stealth.guards) if (standing(g) && visible(g) && inCone(g.x, g.y)) return true;
      const tiles = window.Port3D?.level;
      if (tiles) for (const b of coalBarrels) if (tiles.tileAt(b.x, b.y).barrel && inCone(b.x + .5, b.y + .5)) return true;
      const hz = window.Port3D?.hazards;
      if (hz) {
        for (const cam of hz.cameras || []) if (!cam.broken && inCone(cam.x, cam.y)) return true;
        for (const dr of hz.drones || []) if (dr.alive && !dr.falling && inCone(dr.x, dr.y)) return true;
        for (const l of hz.lasers || []) if (!l.cut && inCone(l.x, l.y)) return true;
      }
      return false;
    }
    // The two ends of the line pistolRay() found, into lineFrom / lineTo. False when it stops too close to draw.
    function lineEnds(a) {
      if (muzzleAt) lineFrom.copy(muzzleAt);
      else {   // his gun hand: out in front, a little to his right, at his chest, never short of where the line stops
        const from = Math.min(PISTOL.muzzle, a.dist);
        lineFrom.set(player.x + a.c * from - a.s * PISTOL.side, PISTOL.chest, player.y + a.s * from + a.c * PISTOL.side);
      }
      lineTo.set(a.x, a.target || a.barrel ? a.h : lineFrom.y, a.y);   // on a wall, or at the end of its reach, it runs level
      const along = (lineFrom.x - player.x) * a.c + (lineFrom.z - player.y) * a.s;
      return a.dist - along > .05;
    }
    // Lay the beam, halo and dot along the line pistolRay() found (ray).
    function layLaser(a) {
      const long = lineEnds(a);
      beam.visible = halo.visible = long;
      if (long) { stretch(beam, lineFrom, lineTo, PISTOL.beam); stretch(halo, lineFrom, lineTo, PISTOL.halo); }
      dot.visible = dotHalo.visible = a.stopped && long;   // not on his own chest, hard up against a wall
      if (!dot.visible) return;
      dot.position.copy(lineTo); dotHalo.position.copy(lineTo);
      dot.scale.setScalar(PISTOL.dot);
      dotHalo.scale.setScalar(PISTOL.dot * (2.3 + .3 * Math.sin(performance.now() / 110)));
    }
    function updateLaser(mode) {
      if (!pistolUnlocked && !inFirstRoom()) pistolUnlocked = true;
      const ready = pistolReady(mode);
      if (!ready || ammo.pistol <= 0) pistolHoldT = 0;
      else if (pistolUnlocked && pistolTargetInView()) pistolHoldT = Math.max(pistolHoldT, PISTOL.hold);
      pistolUpNow = ready && ammo.pistol > 0 && pistolHoldT > 0;
      laser.visible = pistolUpNow;
      if (pistolUpNow) layLaser(pistolRay());
    }
    // chars3d.js, after it has posed Santa this frame: the muzzle of the gun in his hands (a Vector3-like {x, y, z}), or
    // null when he isn't holding it up. The laser is laid again from it at once, so it never trails his hands by a frame.
    function aimFrom(p) {
      if (p && Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z)) (muzzleAt || (muzzleAt = new THREE.Vector3())).set(p.x, p.y, p.z);
      else if (!muzzleAt) return;
      else muzzleAt = null;
      if (laser.visible) layLaser(ray);
    }
    function hideShot() { tracerT = 0; tracer.visible = false; }
    // A round. False: not now (wrong mode, hands full, off his feet, still cycling). True: it fired, or clicked empty.
    function firePistol(mode) {
      if (!pistolReady(mode) || pistolCd > 0) return false;
      pistolUnlocked = true;
      if (ammo.pistol <= 0) {
        pistolCd = PISTOL.dry; sfx.pistolEmpty?.(); bubble('EMPTY', 'red', .6);
        return true;
      }
      ammo.pistol--; pistolCd = PISTOL.cooldown; pistolHoldT = Math.max(pistolHoldT, PISTOL.shotHold);
      if (window.WE && WE.quip && WE.quip.playing && WE.quip.kind !== 'death') WE.quip.stop();
      window.dispatchEvent(new CustomEvent('santa:fire', { detail: { kind: 'pistol' } }));
      const a = pistolRay(), g = a.target;
      sfx.pistol?.();
      feel.onShot?.();   // playtest 7: a real round is out (play.js: the first one of a game rings "Going hot." / "Damn it, Santa, no!"). Before the hit, so his line for the man it drops waits for the call.
      // look only: the streak, a pinprick of flash and a wisp at the muzzle, a spark where it stops
      if (lineEnds(a)) { stretch(tracer, lineFrom, lineTo, PISTOL.beam * 1.5); tracer.material.opacity = .5; tracer.visible = true; tracerT = PISTOL.tracer; }
      const flash = FX.glow?.('white', lineFrom.x, lineFrom.y, lineFrom.z, .2, .06), wisp = FX.puff?.('mist', lineFrom.x, lineFrom.y, lineFrom.z, .14, .32);
      if (flash) flash.grow = .2;
      if (wisp) { wisp.peak = .2; wisp.grow = .22; wisp.vel.set(a.c * .5, .35, a.s * .5); }
      if (a.stopped) FX.glow?.('gold', lineTo.x, lineTo.y, lineTo.z, .16, .08);
      if (g) {
        const result = strike(g, pistolDamage(g), null, true);   // never Stealth.kill: out cold at worst (a hostile down for good is a kill on the results)
        sfx.hitsling?.();
        if (result === 'ko' || result === 'splash') { splat(g, true); feel.onQuip?.(g.boss ? 'boss' : 'stun', g.boss); }
        else if (result === 'hit') splat(g, false);
        feel.onPistolHit?.(g, result);
      } else if (a.barrel) feel.barrelAt?.(a.barrel.x + .5, a.barrel.y + .5, .1);
      Stealth.noise(player.x, player.y, PISTOL.noise, world, true);   // after the hit: the man it dropped hears nothing
      feel.onPistolRay?.(player.x, player.y, a.x, a.y);   // index.html: a camera, a drone or a laser panel on the line breaks
      return true;
    }
    function nearest(range, aim = false) {
      return Stealth.guards.filter(g => !Stealth.isDown(g) && !g.dormant).map(g => {
        const dx = g.x - player.x, dy = g.y - player.y;
        const distance = Math.hypot(dx, dy);
        const angle = Math.atan2(dy, dx) - player.angle;
        const off = Math.abs(Math.atan2(Math.sin(angle), Math.cos(angle)));
        return {g, distance, off};
      }).filter(v => v.distance < range && (!aim || v.off < .18) && world.lineOfSight(player.x, player.y, v.g.x, v.g.y))
        .sort((a, b) => a.distance - b.distance)[0]?.g || null;
    }
    // task 138: directional arterial gore burst on hits & KOs.
    function splat(g, big) {
      if (g && window.FX && FX.has && FX.has('eggnog') && (!window.PortGfx || PortGfx.gore))
        FX.spawn('eggnog', {x: g.x, y: big ? .75 : 1.1, z: g.y}, {big, gore: !!big, demon: !!(g.boss || g.fpAnim || g.tier >= 2), dir: {x: g.x - player.x, y: .25, z: g.y - player.y}});
    }
    // lethal (playtest 5): true for the guns and grenades (fps.js, the Doom Rooms and the deck fights call this for every
    // first-person round); blow() passes false for fists and boots.
    function hit(g, amount, sound, lethal = true) {
      if (!g) { sfx.whiff(); return false; }
      if (g.boss && g.weak > 1) amount = Math.round(amount * g.weak);   // task 172: reloading or slipped, boss.js
      const result = Stealth.damage(g, amount, null, world);
      if (sound) sfx[sound]();
      if (result === 'ko' || result === 'splash') {
        splat(g, true);
        tallyDown(g, lethal); stats.score += g.boss ? 1000 : 50;
        if (g.boss) { setFlag('boss_down'); if (!g.dropsCard) setFlag('keycard'); }
        feel.onQuip?.(g.boss ? 'boss' : 'stun', g.boss);
      }
      return !!result;
    }
    // A punch or kick; a landed one in the finale breaks a small ornament (task 137).
    function blow(g, amount, sound, mode) {
      const landed = hit(g, amount, sound, false);
      if (landed && mode === 'finale') FX.spawn('ornament', {x: g.x, y: 1.2, z: g.y}, {size: .5});
      return landed;
    }
    // F with a guard held: throw him (2D's THROW: 30 damage, shoved 2.6 tiles);
    // anyone he lands on takes 18 too.
    const THROW = {damage: 30, push: 2.6, bonk: 18, reach: .8};
    function throwHeld() {
      const g = held;
      Stealth.release(g, world);
      held = null; choking = false;
      const dir = {x: Math.cos(player.angle) * THROW.push, y: Math.sin(player.angle) * THROW.push};
      const result = strike(g, THROW.damage, dir);
      sfx.hitthrow();
      Stealth.brawl(g.x, g.y, 'throw', world);
      feel.onThrow?.(g);
      startBowling(g, 3.2, 11.5, 1.1);
      if (result === 'ko' || result === 'splash') { splat(g, true); feel.onQuip?.('stun'); }
      for (const o of Stealth.guards) {
        if (o === g || !standing(o) || Math.hypot(o.x - g.x, o.y - g.y) > THROW.reach) continue;
        const r = strike(o, THROW.bonk, {x: dir.x * .25, y: dir.y * .25});
        if (r === 'ko' || r === 'splash') splat(o, true);
      }
      return true;
    }
    function fire(kind, mode) {
      if (mode !== 'finale' || !['coal', 'flare', 'present'].includes(kind) || ammo[kind] <= 0) return false;
      const now = performance.now();
      if (now - lastFire < (kind === 'flare' ? 500 : 230)) return false;
      lastFire = now; ammo[kind]--;
      let g = nearest(kind === 'present' ? 8 : 14, true);
      if (kind !== 'present' && feel.coalAt?.(player.x, player.y, player.angle, g ? Math.hypot(g.x - player.x, g.y - player.y) : 14) !== false) g = null;
      if (g || kind === 'present') hit(g, kind === 'flare' ? 85 : kind === 'present' ? 65 : 25, kind === 'flare' ? 'flare' : kind === 'present' ? 'boom' : 'shot');
      Stealth.noise(player.x, player.y, kind === 'present' ? 9 : 6, world, true);
      if (kind !== 'flare') feel.onQuip?.(kind);   // 'coal' / 'present'
      return true;
    }
    // In front of him, within reach: everyone a loaded swing would hit.
    function inArc(reach, arc) {
      return Stealth.guards.filter(g => !Stealth.isDown(g) && !g.dormant && g.state !== 'held' && !g.offstage).filter(g => {
        const dx = g.x - player.x, dy = g.y - player.y, a = Math.atan2(dy, dx) - player.angle;
        return Math.hypot(dx, dy) < reach && Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < arc && world.lineOfSight(player.x, player.y, g.x, g.y);
      });
    }
    const loaded = () => sackLoad >= Stealth.SACK_SIZE && slamHits > 0;
    function startSwing(target, corner = false) {
      swing = {t: 0, heavy: loaded(), target, hit: false, corner};
      sfx.swoosh ? sfx.swoosh(swing.heavy) : sfx.whiff();
      return true;
    }
    // The swing lands (SWING.hitAt / SLAM.hitAt of the way through).
    function land() {
      if (swing.heavy) {
        const hits = inArc(SLAM.reach, SLAM.arc);
        if (!hits.length) { sfx.whiff(); return; }
        for (const g of hits) {
          const dir = {x: Math.cos(player.angle) * SLAM.push, y: Math.sin(player.angle) * SLAM.push};
          const r = Stealth.damage(g, g.boss ? SLAM.boss : SLAM.damage, dir, world);
          if (r === 'ko' || r === 'splash') { tallyDown(g, false); stats.score += g.boss ? 1000 : 50; if (g.boss) { setFlag('boss_down'); if (!g.dropsCard) setFlag('keycard'); } }
          splat(g, true);
          feel.onSlam?.(g, r);
        }
        sfx.slam ? sfx.slam() : sfx.hitkick();
        Stealth.brawl(player.x, player.y, 'throw', world);   // a sack of three men landing is loud
        if (--slamHits <= 0) {
          sackLoad = 0; slamHits = 0; feel.onDelivered?.();
          // task 139: a chimney opens over the sack (in front of him, where the slam came down) and takes it
          FX.spawn('chimney', {x: player.x + Math.cos(player.angle) * .85, y: .45, z: player.y + Math.sin(player.angle) * .85});
        }
        return;
      }
      const g = swing.target;
      // Task 164: the target is locked at swing start (canGrab: unaware, behind or side-on, in grab range).
      // It used to be re-checked with canGrab here, .43 s later: the ring shows at the edge of GRAB_RANGE
      // and a patrolling guard walks on, so most swings missed on distance, side-on worst. Now it lands
      // if he's still unaware, still within SWING.reach + SWING.slack, and hasn't turned to look at
      // Santa (outside his vision cone). An aware guard, or one now facing him, still isn't bonked.
      const d = g ? Math.hypot(g.x - player.x, g.y - player.y) : Infinity;
      const facing = g ? Math.abs(Math.atan2(Math.sin(Math.atan2(player.y - g.y, player.x - g.x) - g.angle), Math.cos(Math.atan2(player.y - g.y, player.x - g.x) - g.angle))) : 0;
      const ambush = swing.corner && g && standing(g) && d <= 2.1 && visible(g) &&
        (Stealth.unaware(g) || g.state === 'suspicious');
      if (!ambush && (!g || !Stealth.unaware(g) || d > SWING.reach + SWING.slack || facing <= g.vision.halfAngle)) {
        if (g && !Stealth.isDown(g) && Math.hypot(g.x - player.x, g.y - player.y) < SWING.reach) { Stealth.damage(g, 5, null, world); feel.onBonkFail?.(g); }
        else sfx.whiff();
        return;
      }
      Stealth.stun(g, SWING.silly, {x: player.x, y: player.y});
      g.silly = true;
      sfx.bonk ? sfx.bonk() : sfx.hitpunch();
      splat(g, false);
      feel.onBonk?.(g);
    }
    // Wave 2 (trailer juice): F in the gift box with a man close by bursts out of it. He's knocked silly exactly as a
    // sack bonk leaves him (never lethal, so staff are never a wrong kill), giftwrap confetti, and player.boxSurprise
    // tells flourish.js to pop SURPRISE! over Santa. Nobody in reach: false, the box as it always was.
    const SURPRISE = {reach: 1.9, show: 1.1};
    function boxSurprise() {
      let g = null, bd = Infinity;
      for (const q of Stealth.guards) {
        if (Stealth.isDown(q) || q.dormant || q.bagged || q.offstage || q.state === 'held') continue;
        const d = Math.hypot(q.x - player.x, q.y - player.y);
        if (d <= SURPRISE.reach && d < bd && world.lineOfSight(player.x, player.y, q.x, q.y)) { bd = d; g = q; }
      }
      if (!g) return false;
      player.inBox = false;
      player.angle = Math.atan2(g.y - player.y, g.x - player.x);
      if (window.FX && FX.has && FX.has('giftwrap')) FX.spawn('giftwrap', {x: player.x, y: .9, z: player.y}, {radius: SURPRISE.reach});
      Stealth.stun(g, SWING.silly, {x: player.x, y: player.y});
      g.silly = true;
      sfx.poof && sfx.poof();
      sfx.bonk ? sfx.bonk() : sfx.hitpunch();
      splat(g, false);
      feel.onBonk?.(g);
      feel.onQuip?.('present');
      player.boxSurprise = {t: SURPRISE.show, x: player.x, y: player.y, at: performance.now()};
      return true;
    }
    // sack.js: one more in the sack. Full: it's loaded.
    // A mercenary going in gives up PISTOL.bag rounds. sack.js calls this a line before it marks the man bagged and
    // doesn't say who he is, so the call is only noted here: update() finds the newly bagged man and pays out if he is
    // on the kill list (staff carry nothing). A restore bags its men again without a call, so it pays nothing.
    let bagCalls = 0;
    const baggedSeen = new Set();
    function addToSack() {
      sackLoad = Math.min(Stealth.SACK_SIZE, sackLoad + 1);
      if (sackLoad >= Stealth.SACK_SIZE && slamHits <= 0) { slamHits = SLAM.hits; feel.onLoaded?.(slamHits); }
      bagCalls++;
    }
    function payBags() {
      for (const g of Stealth.guards) {
        if (!g.bagged) { baggedSeen.delete(g); continue; }
        if (baggedSeen.has(g)) continue;
        baggedSeen.add(g);
        if (bagCalls > 0 && g.list === 'confirmed') addRounds(PISTOL.bag);
      }
      bagCalls = 0;
    }

    function breachDoor(door, dx, dy) {
      if (!door || !world.passDoor?.(door.x, door.y, {from: player, breach: true})) return false;
      const len = Math.hypot(dx, dy) || 1;
      dx /= len; dy /= len;
      const ang = Math.atan2(dy, dx);
      player.angle = ang;
      setMelee('boot_kick', .34, .32, null, ang);
      sfx.hitkick?.(); sfx.thunk?.();
      Stealth.noise(door.x + .5, door.y + .5, 7, world, true);
      let slammed = 0;
      for (const g of Stealth.guards) {
        if (!standing(g) || g.boss) continue;
        const gx = g.x - (door.x + .5), gy = g.y - (door.y + .5);
        if (Math.hypot(gx, gy) > 2.1 || gx * dx + gy * dy < -.25) continue;
        strike(g, 32, {x: dx * 1.6, y: dy * 1.6});
        Stealth.stun(g, 5.5, {x: door.x + .5, y: door.y + .5});
        window.FX?.spawn?.('burst', {x: g.x, y: 1.0, z: g.y}, {size: .75, colors: ['gold', 'white']});
        bubble('DOOR SLAM!', 'gold', 1.1);
        feel.onFinisher?.(g);
        slammed++;
      }
      if (!slammed) {
        window.FX?.spawn?.('burst', {x: door.x + .5, y: 1.1, z: door.y + .5}, {size: .5, colors: ['gold', 'white']});
        bubble('BREACH!', 'gold', .8);
      }
      return true;
    }

    // ---- the cookie (playtest 5): eat or bait. COOKIE.dog: tiles a guard dog on his feet can be baited from (stealth.js's
    // DOG_TREAT_SMELL is 7: a cookie lands 1.5 in front of him); chase: a dog already after him is bait at any of `chase`.
    // heal: what eating gives (index.html adds 25 for 'heal'; said here for the HUD).
    const COOKIE = {dog: 7.5, chase: 10, heal: 25};
    function cookieDog() {
      for (const g of Stealth.guards) {
        if (g.type !== 'dog' || !standing(g)) continue;
        const d = distance(g);
        if ((d <= COOKIE.dog && visible(g)) || (d <= COOKIE.chase && (g.state === 'chase' || g.state === 'suspicious'))) return g;
      }
      return null;
    }
    const santaHealth = () => { const h = feel.health?.(); return Number.isFinite(h) ? h : 100; };
    // What X would do now: 'eat', 'bait', or null (none left).
    function cookieAction() {
      if (ammo.cookie <= 0) return null;
      return santaHealth() < 100 && !cookieDog() ? 'eat' : 'bait';
    }
    function eatCookie() {
      ammo.cookie--;
      if (sfx.cookie) sfx.cookie(); else { sfx.munch?.(); sfx.heal(); }
      bubble('NOM! +' + COOKIE.heal + ' HP', 'gold', 1.1);
      feel.onEat?.(COOKIE.heal);
      feel.onQuip?.('cookie');
      return 'heal';
    }
    // Playtest 7 (Jamie, nearly dead at the plate before the sun deck: "I feel like that cookie should have given me a
    // little health there"). Walking onto a cookie plate while he is hurt, he eats one of the two straight off it:
    // the same crunch, NOM! and green wash as X, and the health through play.js's hooks.heal (index.html's 'heal'
    // only comes back from a key). Unhurt, or with nobody to hand the health in: both go in his pocket, as before.
    // Returns the health gained.
    function eatOffPlate() {
      const hp = santaHealth();
      if (!feel.heal || !(hp > 0) || hp >= 100 || ammo.cookie <= 0) return 0;
      const gain = feel.heal(COOKIE.heal) || 0;
      if (!(gain > 0)) return 0;
      ammo.cookie--;
      if (sfx.cookie) sfx.cookie(); else { sfx.munch?.(); sfx.heal(); }
      bubble('NOM! +' + gain + ' HP', 'gold', 1.4);
      feel.onEat?.(gain);
      feel.onQuip?.('cookie');
      return gain;
    }

    function key(code, mode) {
      sfx.unlock();
      if (player.bagging) return false;   // busy stuffing a guard in the sack (sack.js)
      if (shiv) return false;             // task 237: mid-stab
      if (swing && code === 'KeyF') return true;   // mid-swing
      const galleyHolding = !!(window.Port3D && Port3D.galleyChef && Port3D.galleyChef.holding);
      if (mode === 'finale' && code === 'KeyF') code = 'KeyX';   // task 168: F eats a cookie in first person (left hand on WASD)
      if (mode === 'finale' && feel.finaleKey) { const r = feel.finaleKey(code); if (r !== undefined) return r; }   // fps.js: the arsenal
      if (code === 'Pistol') return firePistol(mode);   // not a real key: whoever owns the trigger (index.html) can send it here
      // Q in the sneak is unified melee (WASD + Mouse layout): hook first if earned & in reach,
      // choke when holding a guard, Jump Slam on the run, else jab -> cane whip -> domino kick combo (with parry).
      const slamOk = () => mode === 'sneak' && !held && !dragging && runningNow() && moves.can('fight', mode);
      if (mode === 'sneak' && code === 'KeyQ') {
        const g = !held && moves.can('hook', mode) ? Stealth.guards.find(q => Stealth.canHook(q, player, world)) : null;
        if (g && Stealth.hook(g, player, world)) { held = g; sfx.grab(); feel.onQuip?.('cane'); return true; }
        if (held?.state === 'held') { if (!choking) { choking = true; sfx.grab(); } return true; }
        if (slamOk()) return stompPress();
        if (!moves.can('fight', mode)) return 'locked:fight';
        return punchCombo(mode);
      }
      if (code === 'KeyB' || code === 'AltLeft') return moves.can('fight', mode) ? true : 'locked:fight';
      if (code === 'KeyF') {
        if (!moves.can('grab', mode)) return 'locked:grab';
        if (held?.state === 'held') return throwHeld();
        if (dragging) { dragging = null; sfx.thunk(); return true; }   // drop the body here
        if (mode === 'sneak' && player.inBox) return boxSurprise();
        if (mode !== 'sneak') return false;
        if (galleyHolding) return false;
        if (loaded()) return startSwing(null);   // the loaded sack: swing at whatever's in front
        const corner = !!player.wall?.peek;
        if (corner) feel.detachWall?.();
        const g = feel.grabTargets ? feel.grabTargets()[0] : Stealth.guards.find(q => Stealth.canGrab(q, player));
        if (g) return startSwing(g);
        if (corner) {
          const target = closest(2.1, q => standing(q) && (Stealth.unaware(q) || q.state === 'suspicious'));
          if (target) {
            player.angle = guardAngle(target);
            return startSwing(target, true);
          }
        }
        if (moves.can('fight', mode) && counter()) return true;
        if (!held && (Stealth.phase === 'alert' || player.lit) && punt()) return true;
        const body = Stealth.guards.find(q => Stealth.canDrag(q, player) && !q.silly);
        if (body) { dragging = body; sfx.grab(); feel.onDrag?.(body); return true; }
        if (feel.onGrabMiss?.()) return true;   // close to someone: the HUD says what's missing
        return startSwing(null);   // a swing at nothing: still satisfying
      }
      if (code === 'KeyG' || code === 'KeyJ') {
        if (!moves.can('lure', mode)) return 'locked:lure';
        if (mode === 'sneak' && player.wall) {
          if (sfx.thunk) sfx.thunk(); else sfx.jingle(1);
          Stealth.noise(player.x, player.y, 7, world, true);
          player.wallKnock = .45;
          feel.onWallKnock?.();
          bubble('KNOCK KNOCK!', 'gold', .85);
          return 'knock';
        }
        sfx.jingle(1); Stealth.noise(player.x, player.y, 10, world, true); return true;   // walls halve it: 5 tiles through one
      }
      // E in the sneak interrogates a held guard, else is the one throw key (present grenade in alert, coal, or dust).
      if (mode === 'sneak' && code === 'KeyE') {
        if (held?.state === 'held') { feel.onTalk?.(held, Stealth.interrogate(held)); return true; }
        if (galleyHolding) return false;
        if (Stealth.phase === 'alert' && ammo.present > 0) {
          ammo.present--;
          const target = nearest(7, true);
          const dist = target ? Math.hypot(target.x - player.x, target.y - player.y) : clearAlong(7);
          const tx = target ? target.x : player.x + Math.cos(player.angle) * dist;
          const ty = target ? target.y : player.y + Math.sin(player.angle) * dist;
          showToss('present', tx, ty, .12);
          if (window.PortOverlays) PortOverlays.boom(tx, ty, .4, 2.6);
          if (window.FX && FX.has && FX.has('giftwrap')) FX.spawn('giftwrap', {x: tx, y: .4, z: ty}, {radius: 2.6});
          for (const g of Stealth.guards) {
            if (Stealth.isDown(g) || g.dormant || g.bagged) continue;
            const d = Math.hypot(g.x - tx, g.y - ty);
            if (d > 2.6 || !world.lineOfSight(tx, ty, g.x, g.y)) continue;
            hit(g, Math.round(65 * (1 - d / 2.6 * .4)), null);
          }
          sfx.boom ? sfx.boom() : sfx.throwIt();
          Stealth.noise(tx, ty, 9, world, true);
          feel.onQuip?.('present');
          return true;
        }
        if (moves.can('coal', mode) && ammo.coal > 0) {
          charge ||= {kind: 'coal', start: performance.now(), power: 0, key: code};
          return true;
        }
        if (!moves.can('dust', mode)) return moves.can('coal', mode) ? false : 'locked:coal';
        if (ammo.dust <= 0) return false;
        ammo.dust--;
        const dx = player.x + Math.cos(player.angle) * 1.5, dy = player.y + Math.sin(player.angle) * 1.5;
        const before = Stealth.guards.filter(g => g.dusted);
        Stealth.dust(dx, dy, world); sfx.poof(); feel.onQuip?.('present');
        // task 149: the dust reads as frost; the guards it just put down freeze (fx/frost.js, look only)
        FX.spawn('frost', {x: dx, y: 0, z: dy}, {guards: Stealth.guards.filter(g => g.dusted && g.state === 'ko' && !before.includes(g))});
        return true;
      }
      if (mode === 'finale' && code === 'KeyQ') return caneHit();
      if (mode === 'finale' && code === 'KeyE') return fire('present', mode);
      // Playtest 5 (Jamie, 22 cookies and low on health in the sneak, and X only ever threw them): X / the pad's D-pad left
      // is the cookie, and it does the right thing. Hurt, with no dog close enough to bait: he eats it (+25, index.html's
      // 'heal'). A dog about (cookieDog): it's bait, as it always was. Unhurt: bait. Eating needs no move earned (the
      // cookies are his from the start); the bait is the 'cookie' move.
      if (code === 'KeyX' && mode !== 'finale' && ammo.cookie > 0 && cookieAction() === 'eat') return eatCookie();
      if (code === 'KeyX' && !moves.can('cookie', mode)) return 'locked:cookie';
      if (code === 'KeyX' && ammo.cookie > 0) {
        if (mode === 'finale') { ammo.cookie--; sfx.heal(); feel.onQuip?.('cookie'); return 'heal'; }
        ammo.cookie--;
        const treat = {x: player.x + Math.cos(player.angle) * 1.5,
          y: player.y + Math.sin(player.angle) * 1.5, dead: false};
        world.treats.push(treat); sfx.throwIt();
        showToss('cookie', treat.x, treat.y, .06, {treat, treats: world.treats});   // task 157, look only
        return true;
      }
      return false;
    }
    function update(dt, mode, keys, overhead = false, down = false) {
      if (charge && (mode !== 'sneak' || down || player.inBox)) cancelCoal();
      if (charge && charge.up) releaseCoal();   // E came up
      santaDown = down;
      pistolCd = Math.max(0, pistolCd - dt);
      pistolHoldT = Math.max(0, pistolHoldT - dt);
      if (tracerT > 0) { tracerT = Math.max(0, tracerT - dt); tracer.material.opacity = .5 * tracerT / PISTOL.tracer; tracer.visible = tracerT > 0; }
      if (charge) {
        const a = coalAim(), hand = window.Port3D?.visuals.hand;
        charge.power = a.quick ? 0 : a.power;
        coalPreview.show(hand?.x ?? player.x, hand?.y ?? .95, hand?.z ?? player.y, a.x, a.h, a.y, FX.coalApex(a.power), a.power, !!a.target);
      }
      stats.time += dt;
      stompCd = Math.max(0, stompCd - dt);
      combo.timer = Math.max(0, combo.timer - dt);
      player.wallKnock = Math.max(0, (player.wallKnock || 0) - dt);
      if (riposte && (riposte.t -= dt) <= 0) riposte = null;
      if (melee && (melee.t += dt / melee.dur) >= 1) melee = null;
      updateBowling(dt);
      pruneTally();
      // The Jump Slam lands at hitAt; a leap that player.js finished in one long frame (past hitAt and done before this
      // ran) still lands, from the leap it was (stompLive). A buffered press goes the moment it can.
      if (!down && mode === 'sneak') {
        const s = player.stomp || stompLive;
        if (s && !s.hit && (s.k >= s.hitAt || s !== player.stomp)) frostStomp(s);
        if (stompWant > 0 && !player.stomp && !player.roll && !shiv && runningNow()) tryStomp();
      } else { stompLive = null; stompWant = 0; }
      stompWant = Math.max(0, stompWant - dt);
      // task 237: the shiv out of a roll, in the overhead sneak and the overhead fight (index.html says which; down: Santa
      // is dying). A change of view or his death ends a stab where it is, checked before the blade can go in.
      const shivOk = (mode === 'sneak' || overhead) && !down;
      if (shiv && !shivOk) endShiv();
      watchRoll(shivOk);
      if (shiv) {
        const before = shiv.t;
        shiv.t += dt / SHIV.time;
        if (before < SHIV.hitAt && shiv.t >= SHIV.hitAt) shivLand();
        if (shiv.t >= 1) endShiv();
      }
      unmarkLiving();
      for (const g of Stealth.guards) if (g.shivved > 0) g.shivved = Math.max(0, g.shivved - dt);
      if (toss && (toss.t += dt / TOSS.time) >= 1) toss = null;   // task 157: the throw's pose clock, look only
      if (swing) {
        const T = swing.heavy ? SLAM : SWING, before = swing.t;
        swing.t += dt / T.time;
        if (before < T.hitAt && swing.t >= T.hitAt) land();
        if (swing.t >= 1 || mode !== 'sneak') swing = null;
      }
      for (const g of Stealth.guards) if (g.silly && g.state !== 'ko') g.silly = false;   // came round
      if (held?.state === 'held' && (choking || keys?.has('KeyQ'))) {
        choking = true;
        if (Stealth.choke(held, dt)) {
          const first = stats.knockouts === 0;
          if (tallied.has(held)) stats.knockouts++; else tallyDown(held, false);
          stats.score += 50; sfx.hitchoke(); sfx.heal();
          feel.onChokeOut?.(held, first);
          held = null; choking = false;
        }
      }
      if (held && held.state !== 'held') { held = null; choking = false; }
      if (held) {   // carried in front of Santa
        held.x = player.x + Math.cos(player.angle) * HOLD_OFFSET;
        held.y = player.y + Math.sin(player.angle) * HOLD_OFFSET;
        held.angle = player.angle;
      }
      if (dragging && (!Stealth.isDown(dragging) || dragging.bagged || player.inBox || mode !== 'sneak')) dragging = null;   // woke, bagged, boxed, finale
      if (dragging) {   // trails behind; never through a wall
        const bx = player.x - Math.cos(player.angle) * DRAG_OFFSET, by = player.y - Math.sin(player.angle) * DRAG_OFFSET;
        if (world.lineOfSight(player.x, player.y, bx, by)) { dragging.x = bx; dragging.y = by; }
      }
      player.slow = held ? HOLD_SPEED : dragging ? DRAG_SPEED : 1;
      player.shield = held || null;   // task 178: stealth.js's human shield; nobody shoots (or swings) at Santa through a buddy
      player.choking = !!(held && choking);   // 2D: the choke holds Santa still (player.js)
      // Task 171 (Jamie): no alarm in first person, neither the klaxon on a phase change nor the alert drone.
      // The stealth levels keep both.
      const quiet = mode === 'finale';
      if (Stealth.phase !== lastPhase) {
        if (Stealth.phase === 'alert') stats.alerts++;
        if (!quiet && sfx[Stealth.phase]) sfx[Stealth.phase]();
        else if (!quiet && Stealth.phase === 'infiltration') sfx.allclear();
        lastPhase = Stealth.phase;
      }
      sfx.phase(quiet ? null : Stealth.phase);
      if (boss && mode === 'finale' && boss.dormant && !boss.waiting) {   // waves.js: he waits for the deck to be cleared
        boss.dormant = false; Stealth.engage(boss, player);
      }
      for (const s of pickups) {
        if (s.taken || Math.hypot(player.x - s.x - .5, player.y - s.y - .5) > .6) continue;
        s.taken = true; if (pickupMeshes[s.id]) pickupMeshes[s.id].visible = false; sfx.intel();
        if (s.type === 'flaregun') ammo.flare += s.amount || 6;
        else if (s.type === 'cookies') { ammo.cookie += 2; eatOffPlate(); }   // playtest 7: hurt, one of them is eaten on the spot
        else ammo[s.type] = (ammo[s.type] || 0) + (s.amount || 1);
      }
      // the .22's magazines: a full gun leaves one on the deck for later
      if (mags.length && (magGlint -= dt) <= 0) {
        magGlint = MAG.glint;
        for (const s of mags) if (!s.taken && Math.hypot(player.x - s.x - .5, player.y - s.y - .5) < MAG.glintIn) FX.glow?.('gold', s.x + .5, MAG.glintAt, s.y + .5, .5, .55);
      }
      for (const s of mags) {
        if (s.taken) continue;
        s.mesh.rotation.y += dt * 1.6;
        s.mesh.userData.stick.position.y = .05 * Math.sin(stats.time * 2.4 + s.id);
        if (Math.hypot(player.x - s.x - .5, player.y - s.y - .5) > MAG.reach || !addRounds(s.amount)) continue;
        s.taken = true; s.mesh.visible = false; sfx.intel();
      }
      // the Mk.II's case: it turns and bobs until he walks into it (not from inside the gift box)
      const mk2 = syncUpgrade();
      if (!mk2 && upgrades.length) {
        const twinkle = (upgradeGlint -= dt) <= 0;
        if (twinkle) upgradeGlint = UPGRADE.glint;
        for (const u of upgrades) {
          const spin = u.mesh.userData.spin, d = Math.hypot(player.x - u.x - .5, player.y - u.y - .5);
          spin.rotation.y += dt * 1.4; spin.position.y = UPGRADE.height + .06 * Math.sin(stats.time * 2.2);
          if (twinkle && d < UPGRADE.glintIn) FX.glow?.('gold', u.x + .5, UPGRADE.height + .55, u.y + .5, .5, .55);
          if (d <= UPGRADE.reach && !down && !player.inBox) { takeUpgrade(u); break; }
        }
      }
      payBags();
      updateLaser(mode);
    }
    // shivBodies (task 237): the ids of the dead the shiv left lying on the deck, so a restore (or a load) leaves them there
    function snapshot() {
      // pickups: the supplies taken, the magazines taken (MAG.id and up) and the rounds in the gun (PISTOL_SAVE + n)
      return {ammo: {...ammo}, pickups: [...pickups, ...mags].filter(s => s.taken).map(s => s.id).concat(PISTOL_SAVE + ammo.pistol), stats: {...stats}, sackLoad, slamHits,
        shivBodies: Stealth.guards.filter(g => g.shivBody && g.state === 'dead' && typeof g.id === 'string').map(g => g.id)};
    }
    function restore(saved) {
      resetCombos();
      if (!saved) return;
      Object.assign(ammo, saved.ammo || {}); Object.assign(stats, saved.stats || {});
      // playtest 5: a save from before `lethal` had only real deaths in `kills`; whoever is down in it was counted already
      if (!Number.isFinite(saved.stats?.lethal)) stats.lethal = Number(saved.stats?.kills) || 0;
      tallied.clear(); seedTally = true;   // sack.js puts the guards back after this: update() marks the save's downed men
      sackLoad = saved.sackLoad || 0; slamHits = saved.slamHits || 0; swing = null; toss = null;
      // The rounds in the gun: the snapshot's own count; a browser save has it only as the PISTOL_SAVE number in
      // pickups (saves.js drops ammo it doesn't know); a save from before the pistol has neither, and he gets a fresh load.
      const taken = saved.pickups || [], kept = taken.find(n => n >= PISTOL_SAVE);
      const rounds = Number.isFinite(saved.ammo?.pistol) ? saved.ammo.pistol : kept !== undefined ? kept - PISTOL_SAVE : PISTOL_START;
      // The magazine's size goes by the flag (sack.js puts the level's flags back before it calls this): the Mk.II's 14
      // from a checkpoint after the vault, the plain gun's 10 from one before it.
      syncUpgrade(); ammo.pistol = Math.max(0, Math.min(ammo.pistolMax, rounds));
      for (const s of mags) { s.taken = taken.includes(s.id); s.mesh.visible = !s.taken; }
      pistolCd = 0; pistolHoldT = 0; pistolUpNow = false; pistolUnlocked = !inFirstRoom(); bagCalls = 0; baggedSeen.clear(); hideShot(); laser.visible = false;   // sack.js bags the save's men again after this: nothing is paid for them
      endShiv(); rolling = false; passed.clear();
      // task 237: nobody is mid-reel after a way back, and the bodies are the snapshot's (sack.js puts the guards' own
      // states back after this, so its dead are the ones listed). A snapshot from before the list leaves the marks to
      // unmarkLiving() (letGo, every frame), which clears whoever comes back standing.
      const bodies = Array.isArray(saved.shivBodies) ? saved.shivBodies : null;
      for (const g of Stealth.guards) { g.shivved = 0; g.shivFor = 0; if (bodies) g.shivBody = bodies.includes(g.id); }
      for (const s of pickups) { s.taken = taken.includes(s.id); if (pickupMeshes[s.id]) pickupMeshes[s.id].visible = !s.taken; }   // some pickups have no mesh
      lastPhase = Stealth.phase;
    }
    // The finale's candy cane: the boss takes 36; anyone else is out for good
    // (a wrong kill if he's staff). 'ko' when it put someone down, true on a hit.
    function caneHit() {
      feel.onQuip?.('cane');
      const g = nearest(1.6);
      if (!g) { sfx.whiff(); return false; }
      if (g.boss) { hit(g, 36, 'hitcane'); return Stealth.isDown(g) ? 'ko' : true; }
      if (Stealth.kill(g)) {
        tallyDeath(g);
        sfx.hitcane(); return 'ko';
      }
      return false;
    }
    // Every way back runs this (index.html's respawned(), after sack.js has put the guards back), and a bag or a Doom Room
    // starting: task 237's stab stops, and a man stood up again loses the shiv's marks.
    function letGo() { cancelCoal(); held = null; choking = false; dragging = null; swing = null; toss = null; player.slow = 1; player.choking = false; player.shield = null;
      resetCombos(); endShiv(); rolling = false; passed.clear(); unmarkLiving(); hideShot(); }
    return {ammo, pickups, boss, stats, key, fire, update, snapshot, restore, letGo, hit, caneHit, addToSack, inArc, breachDoor,
      // playtest 5: a death someone else caused (play.js's barrels) counted as the shiv's and the cane's are; what X would
      // do now ('eat' | 'bait' | null) and the dog that makes it bait, for the HUD; the Jump Slam's numbers and readiness
      countKill: tallyDeath, cookieAction, cookieDog, COOKIE, STOMP, get stompReady() { return stompCd <= 0 && !player.stomp; },
      // The Silent Night: firePistol(mode) is the trigger. Read only, for the HUD, the minimap and the renderers: the
      // magazines on the deck ({x, y, taken}), whether the laser is on (the gun is up and loaded), and where it lands
      firePistol, mags, PISTOL, get laserOn() { return laser.visible; },
      // The Mk.II: its cases on the deck ({x, y, taken}), whether he has it, and the numbers it brings
      upgrades, UPGRADE, get pistolUpgraded() { return upgraded(); }, get pistolMax() { return ammo.pistolMax; },
      get pistolAim() { return laser.visible ? {x: ray.x, y: ray.y, h: ray.h, dist: ray.dist, target: ray.target, barrel: ray.barrel, stopped: ray.stopped} : null; },
      // playtest 3: whether the gun is up (pistolReady this frame, loaded or not: chars3d.js puts it in his hands); where the
      // laser and the muzzle flash start (chars3d.js's aimFrom(muzzle | null)), and that start ({x, y, z}) while it is on
      get pistolUp() { return pistolUpNow; }, aimFrom, get laserFrom() { return laser.visible ? {x: lineFrom.x, y: lineFrom.y, z: lineFrom.z} : null; },
      // read only, for visuals.js (task 134): who it's aimed at and when it lands
      get swing() { return swing && {k: Math.min(1, swing.t), heavy: swing.heavy, target: swing.target, hitAt: (swing.heavy ? SLAM : SWING).hitAt, reach: (swing.heavy ? SLAM : SWING).reach}; },
      // task 157, read only for visuals.js: a coal / cookie throw's pose clock
      releaseCoal, cancelCoal, get chargeThrow() { return charge; },
      get throwing() { if (charge) return {k: .32, kind: 'coal', release: TOSS.release}; return toss && {k: Math.min(1, toss.t), kind: toss.kind, release: TOSS.release}; },
      // task 237, read only: the stab's clock for the renderers, and whether he carries the shiv (the HUD)
      get shiv() { return shiv && {k: Math.min(1, shiv.t), target: shiv.g, hitAt: SHIV.hitAt, hit: shiv.hit, missed: !!shiv.missed}; },
      get hasShiv() { return hasShiv(); }, SHIV,
      get sackLoad() { return sackLoad; }, get slamHits() { return slamHits; }, get loaded() { return loaded(); },
      slam: SLAM,
      get held() { return held?.state === 'held' ? held : null; }, get choking() { return choking; },
      get melee() { return melee && {kind: melee.kind, k: Math.min(1, melee.t), hitAt: melee.hitAt, target: melee.target, angle: melee.angle}; },
      get riposte() { return riposte; }, get bowlingCount() { return bowling.length; },
      get dragging() { return dragging; }};
  }
  return {create, SHIV_FLAG, PISTOL_START, PISTOL_MAX, PISTOL_RANGE, PISTOL_UPGRADE: UPGRADE};
}());
