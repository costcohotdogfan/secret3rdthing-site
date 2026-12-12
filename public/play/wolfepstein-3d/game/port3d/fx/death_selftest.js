// Task 185: the death cutscenes' self-test. port3d/index.html#nodrop&skip&all&deathtest
// Dies each of the five ways (the real route: the adapter's hurtPlayer with that cause and killer, so
// index.html, death.js and the director pick the scene themselves), checks each scene's beats, its line,
// its length, the slow-mo budget and the hard cut, then the rebirth from a saved bag with the counter.
// Then once more with the sprites off (the old rig) and blood off, and that Space skips both halves.
// Results: an on-screen panel and window.__deathtest {done, passed, failed, steps}. Saves.store is stubbed,
// so the browser's save is not touched. #deathtest=shot (dog, wrench, blast, boss, rebirth, rig, skip) runs one part.
(function () {
  'use strict';
  Saves.store = () => true;
  const s = ms => new Promise(r => setTimeout(r, ms));
  const frame = () => new Promise(r => requestAnimationFrame(() => r()));
  const key = (type, code) => window.dispatchEvent(new KeyboardEvent(type, {code, key: code, bubbles: true}));
  const tap = async code => { key('keydown', code); await frame(); await frame(); await s(60); key('keyup', code); await frame(); await frame(); };
  async function waitFor(cond, ms = 4000) { const t0 = performance.now(); while (performance.now() - t0 < ms) { if (cond()) return true; await s(30); } return cond(); }
  const out = window.__deathtest = {done: false, passed: 0, failed: 0, steps: []};
  const which = new URLSearchParams(location.hash.slice(1)).get('deathtest') || new URLSearchParams(location.search).get('deathtest') || '';
  const panel = document.createElement('pre');
  Object.assign(panel.style, {position: 'fixed', left: '8px', bottom: '8px', margin: 0, padding: '8px 10px', maxHeight: '70vh', maxWidth: '96vw', overflow: 'auto', whiteSpace: 'pre-wrap',
    background: 'rgba(0,0,0,.82)', color: '#cfe', font: '12px monospace', zIndex: 99, pointerEvents: 'none'});
  document.body.appendChild(panel);
  const show = () => { panel.textContent = 'DEATH CUTSCENES SELF-TEST ' + (out.done ? 'DONE' : '...') + `  ${out.passed} passed, ${out.failed} failed\n` +
    out.steps.map(st => (st.ok ? 'ok   ' : 'FAIL ') + st.name + (st.detail ? '  ' + st.detail : '')).join('\n'); };
  async function step(name, part, fn) {
    if (which && which !== part) return;
    let ok = false, detail = '';
    try { const r = await fn(); ok = r === true || (r && r.ok); detail = r && r.detail ? r.detail : ''; } catch (e) { detail = String(e && e.stack || e).slice(0, 300); }
    const err = document.querySelector('#error');
    if (err && err.style.display === 'block') { ok = false; detail += ' | page error: ' + err.textContent.slice(0, 160); }
    out.steps.push({name, ok, detail}); ok ? out.passed++ : out.failed++; show();
  }

  async function run() {
    await waitFor(() => window.Port3D && Port3D.player && PortDeaths.defs.size >= 6 && !Port3D.drop.active, 20000);
    await s(800);
    const P3 = Port3D, P = P3.player, W = P3.world, D = PortDeaths, def = Levels.LEVELS[0];
    const heard = [];
    for (const n of ['santa:death', 'santa:rebirth', 'santa:reborn', 'santa:gameover']) window.addEventListener(n, e => heard.push({name: n, d: e.detail, at: performance.now()}));
    const got = (name, since) => heard.filter(h => h.name === name && h.at >= since);
    const hp = () => window.Port3D.health;
    const quiet = () => { if (window.Elfcom && Elfcom.view) { key('keydown', 'Escape'); key('keyup', 'Escape'); } };
    const sleepAll = () => { for (const g of Stealth.guards) if (!g.boss) g.dormant = true; };
    const gfx = {sprites: PortGfx.sprites, post: PortGfx.post, gore: PortGfx.gore};
    // an open stretch of the pier, clear of the save bags
    let spot = null, best = -1;
    for (let y = 40; y <= 52; y++) for (let x = 62; x <= 80; x++) {
      if (!W.canOccupy(x + .5, y + .5) || def.saveBags.some(b => Math.hypot(b.x - x, b.y - y) < 3.5)) continue;
      let c = 0;
      for (let a = 0; a < 8; a++) for (let d = .5; d <= 4; d += .5) { if (!W.canOccupy(x + .5 + Math.cos(a * Math.PI / 4) * d, y + .5 + Math.sin(a * Math.PI / 4) * d)) break; c++; }
      if (c > best) { best = c; spot = {x: x + .5, y: y + .5}; }
    }
    const place = async () => { sleepAll(); Stealth.resetAll(); sleepAll(); P.x = spot.x; P.y = spot.y; P.angle = .6; P.inBox = false; quiet(); await s(700); quiet(); };
    const nearest = types => Stealth.guards.filter(g => types.includes(g.type) && !g.boss && g.state !== 'dead' && !g.bagged)
      .reduce((a, g) => !a || Math.hypot(g.x - P.x, g.y - P.y) < Math.hypot(a.x - P.x, a.y - P.y) ? g : a, null);
    // the overlay's middle: black after the hard cut
    const overlayBlack = () => { const c = document.querySelector('#elfcom'), d = c.getContext('2d').getImageData(c.width / 2 - 4, c.height / 2 - 4, 8, 8).data;
      let m = 0, a = 255; for (let i = 0; i < d.length; i += 4) { m = Math.max(m, d[i], d[i + 1], d[i + 2]); a = Math.min(a, d[i + 3]); } return m < 8 && a > 250; };

    // One death: kill him with `cause` by `by`, follow the scene to its end, and report what happened on the way.
    async function die(cause, by, want, checks) {
      await place();
      if (!P3.sack.checkpoint) P3.sack.save({id: 'cp_deathtest', x: P.x - .5, y: P.y - 1.3});
      const t0 = performance.now(), before = D.deaths, positions = Stealth.guards.map(g => g.x + ',' + g.y);
      P3.adapter.hurtPlayer(1e6, cause, by);
      const started = await waitFor(() => P3.death.stage === 'dying', 2000);
      const cut = P3.death.cut, ev = (got('santa:death', t0)[0] || {d: {}}).d;
      const id = cut && cut.id, S = cut && cut.stage, sdef = cut && cut.stage.def;
      const seen = {frames: new Set(), slow: 0, sim: 0, zoom: 1, beats: new Set(), extra: {}};
      let last = performance.now(), black = false, line = false;
      const camBase = P3.cameraRig.overhead.zoom;
      while (P3.death.stage === 'dying' && performance.now() - t0 < 9000) {
        await frame();
        const now = performance.now(), dt = (now - last) / 1000; last = now;
        if (P3.death.stage !== 'dying' || !S) break;
        const sc = P3.death.scale;
        if (sc > 0) { seen.slow += dt; seen.sim += dt * sc; }
        seen.frames.add(S.santa.frame); seen.beats.add(P3.death.beat); seen.zoom = Math.max(seen.zoom, S.cam.zoom);
        if (sdef.cut != null && S.t >= sdef.cut + .05) black = black || overlayBlack();
        if (S.t >= sdef.line.at) line = true;
        if (checks) checks(S, seen.extra);
      }
      const secs = (performance.now() - t0) / 1000;
      const moved = Stealth.guards.some((g, i) => positions[i] !== g.x + ',' + g.y);   // the cast is only drawn elsewhere
      const tagged = D.lineFor(id), res = {
        started, id, right: id === want, cause: ev.cause, scene: ev.scene, rebirth: ev.rebirth,
        length: sdef ? sdef.duration : 0, inRange: !!sdef && sdef.duration >= 3 && sdef.duration <= 5, ran: secs,
        slowmo: seen.slow > .2, budget: seen.sim <= D.SETTINGS.simBudget + .03, sim: seen.sim, push: seen.zoom >= 1.5, zoom: seen.zoom,
        cutBlack: black, line: line && !!tagged.text && P3.death.line === tagged.text && ev.line === tagged.text, clip: tagged.clip, text: tagged.text,
        counted: D.deaths === before + 1, frames: [...seen.frames], beats: [...seen.beats], extra: seen.extra, still: !moved, failed: cut && cut.failed};
      res.ok = res.started && res.right && res.scene === want && res.inRange && Math.abs(secs - res.length) < .6 && res.slowmo && res.budget && res.push && res.cutBlack && res.line &&
        /^vo-san-death-/.test(res.clip || '') && res.counted && res.still && !res.failed;
      res.detail = `scene ${id} (cause ${res.cause}), ${res.length} s (ran ${secs.toFixed(2)}), slow-mo ${seen.slow.toFixed(2)} s = ${seen.sim.toFixed(2)} s of game time (budget ${D.SETTINGS.simBudget}), ` +
        `push in x${seen.zoom.toFixed(2)}, hard cut to black ${black}, line "${res.text}" (${res.clip}) ${res.line}, frames ${res.frames.join('>')}, deaths counted ${res.counted}, guards untouched ${res.still}`;
      return res;
    }
    // ...and the second half: let the rebirth play, or skip it
    async function reborn(skip) {
      const t0 = performance.now();
      const on = await waitFor(() => P3.death.stage === 'rebirth', 3000);
      if (skip) await tap('Space');
      const done = await waitFor(() => !P3.death.active, 8000);
      return on && done && hp() === 100 && !P3.sack.dead && !document.querySelector('#error').textContent;
    }

    await step('the director is loaded: five scenes and the rebirth, each with a tagged line and a vo clip name', 'load', () => {
      const ids = D.SETTINGS.order, lines = ids.map(id => D.lineFor(id));
      const ok = ids.every(id => D.defs.has(id)) && D.defs.has('rebirth') && lines.every(l => l.text && /^vo-san-death-/.test(l.clip)) && !!spot;
      return {ok, detail: `${[...D.defs.keys()].join(', ')}; lines ${lines.map(l => '"' + l.text + '"').join(' ')}; spot ${spot && spot.x + ',' + spot.y}`};
    });
    for (const n of PortGfx.NAMES) PortGfx.set(n, true, true);

    await step('1 shot by a mercenary: stagger, kneel, down; RUDOLF the last light, flickering out; "ho"', 'shot', async () => {
      const merc = nearest(['guard', 'officer']);
      const r = await die('shot', merc, 'shot', (S, x) => { x.fx = S.overlays.map(o => o.key).join(','); x.lamp = Math.max(x.lamp || 0, S.v.b || 0); if (S.t > 2.7 && S.t < 2.9) x.dark = Math.max(x.dark || 0, S.dark); x.hole = x.hole || !!S.hole; });
      const beats = ['hurt1', 'kneel', 'down'].every(f => r.frames.includes(f)) && r.beats.includes('down');
      const lamp = r.extra.lamp > 1 && r.extra.dark > .9 && r.extra.hole && r.extra.fx === 'fx/impact,fx/blood';
      await reborn(true);
      return {ok: r.ok && beats && lamp, detail: r.detail + `; overlays ${r.extra.fx}; lamp peak ${(r.extra.lamp || 0).toFixed(2)}, world dark ${(r.extra.dark || 0).toFixed(2)} round the lamp ${r.extra.hole}`};
    });
    await step('2 the dog: lunge, Santa down under it, it trots off with the hat and ends up wearing it', 'dog', async () => {
      const dog = nearest(['dog']);
      const r = await die('bite', dog, 'dog', (S, x) => {
        const d = S.v.dog, T = S.def.T;
        if (S.t > T.lunge[0] && S.t < T.lunge[1]) x.air = Math.max(x.air || 0, d.y);
        if (S.t > 1 && S.t < 1.9) x.onTop = Math.hypot(d.x - S.px, d.z - S.pz) < .5 && S.santa.frame === 'down';
        if (S.t > T.stop) { x.away = Math.hypot(d.x - S.px, d.z - S.pz); x.hatUp = S.v.hat.visible && S.v.hat.position.y; x.bare = S.santa.hat === false; x.hatFar = Math.hypot(S.v.hat.position.x - S.px, S.v.hat.position.z - S.pz); }
        x.cast = d.g.type; x.own = d.own;
      });
      const x = r.extra, ok = r.ok && x.cast === 'dog' && x.own && x.air > .4 && x.onTop && x.away > 1.2 && x.bare && x.hatFar > 1 && x.hatUp > .8;
      await reborn(true);
      return {ok, detail: r.detail + `; cast ${x.cast} (the killer ${x.own}), lunge ${(x.air || 0).toFixed(2)} up, on top of him ${x.onTop}, trotted ${(x.away || 0).toFixed(1)} tiles with the hat (${(x.hatFar || 0).toFixed(1)} from Santa, ${(x.hatUp || 0).toFixed(2)} up), Santa bare-headed ${x.bare}`};
    });
    await step('3 the deck hand\'s wrench: the hat spins off, the sack spills a present that rolls to the camera', 'wrench', async () => {
      const hand = nearest(['dockhand', 'steward']);
      const r = await die('melee', hand, 'wrench', (S, x) => {
        const v = S.v, T = S.def.T;
        if (S.t > T.down && S.t < T.down + 1.2 && v.hat.visible) x.hatHigh = Math.max(x.hatHigh || 0, v.hat.position.y);
        if (S.t > T.roll[1] && v.at) { x.rolled = (v.at.x - S.px) * S.TOCAM.x + (v.at.z - S.pz) * S.TOCAM.z; x.grown = v.at.grow; }
        if (S.t > T.hatBack[1] + .2 && v.at) x.hatOn = v.hat.visible && Math.hypot(v.hat.position.x - v.at.x, v.hat.position.z - v.at.z) < .1 && Math.abs(v.hat.position.y - v.at.top) < .15;
        x.cast = v.hand && v.hand.g.type;
      });
      const x = r.extra, ok = r.ok && x.hatHigh > 4 && x.rolled > 1.2 && x.grown > 1.2 && x.hatOn && !!x.cast;
      await reborn(true);
      return {ok, detail: r.detail + `; cast ${x.cast}, hat ${(x.hatHigh || 0).toFixed(1)} up, present rolled ${(x.rolled || 0).toFixed(1)} tiles toward the camera (x${(x.grown || 0).toFixed(2)}), the hat lands on it ${x.hatOn}`};
    });
    await step('4 a barrel or grenade: his silhouette on the flash, thrown back on blast_back with the fireball, a beard-shaped scorch fading in', 'blast', async () => {
      const cv = document.querySelector('#elfcom');
      const r = await die('barrel', null, 'blast', (S, x) => {
        const T = S.def.T;
        if (S.t < T.white) {   // white with something black standing on it
          const p = S.project(S.px, 1, S.pz), c = cv.getContext('2d'), d = c.getImageData(Math.max(0, p.x - 60), Math.max(0, p.y - 80), 120, 120).data;
          let w = 0, b = 0; for (let i = 0; i < d.length; i += 4) { if (d[i] > 240 && d[i + 1] > 240) w++; else if (d[i] < 20 && d[i + 3] > 240) b++; }
          x.white = Math.max(x.white || 0, w); x.black = Math.max(x.black || 0, b);
        }
        if (S.t < T.white) x.gone = S.santa.hidden;
        x.thrown = S.v.thrown; x.ball = !!S.v.ball && !!S.v.ring && S.overlays.length === 2;
        if (S.v.ball && S.v.ball.s.visible) x.burning = true;
        if (S.t > 1.3 && S.t < 1.5) x.early = S.v.scorch.material.opacity;
        if (S.t > T.scorch[1]) x.late = S.v.scorch.material.opacity;
      });
      const x = r.extra, ok = r.ok && x.white > 3000 && x.black > 300 && x.gone && x.early < .2 && x.late > .9 && x.thrown > .45 && x.ball && x.burning &&
        ['blast0', 'blast1', 'blast2', 'blast3'].every(f => r.frames.includes(f)) && !!SpritePack.sheet('santa/blast_back').ready && r.beats.includes('down');
      await reborn(true);
      return {ok, detail: r.detail + `; flash: ${x.white} white px with ${x.black} black (the silhouette), he's the silhouette ${x.gone}, thrown ${(x.thrown || 0).toFixed(1)} tiles on ${r.frames.filter(f => /blast/.test(f)).join('>')}, fireball and ring ${x.ball && x.burning}, scorch ${(x.early || 0).toFixed(2)} -> ${(x.late || 0).toFixed(2)}`};
    });
    await step('5 the boss: the searchlight sweeps in and finds him, the shadow in the bowler tips it', 'boss', async () => {
      const boss = Stealth.guards.find(g => g.boss);
      const r = await die('finale', boss, 'boss', (S, x) => {
        const v = S.v, T = S.def.T, d = Math.hypot(v.at.x - S.px, v.at.z - S.pz);
        if (S.t > .5 && S.t < .7) x.far = d;
        if (S.t > T.sweep[1] + .1) { x.on = d; x.lit = v.pool.material.opacity; }
        x.tip = Math.max(x.tip || 0, v.tip || 0);
        if (S.t > T.tip[1]) x.shadow = Math.min(v.man.material.opacity, v.hat.material.opacity);
        if (S.t > 1.2 && S.t < 1.9) x.dark = S.dark;
      });
      const x = r.extra, ok = r.ok && x.far > 4 && x.on < .8 && x.lit > .3 && x.tip > .95 && x.shadow > .9 && x.dark > .5;
      await reborn(true);
      return {ok, detail: r.detail + `; light from ${(x.far || 0).toFixed(1)} tiles off to ${(x.on || 0).toFixed(2)} from him, deck dark ${(x.dark || 0).toFixed(2)}, shadow ${(x.shadow || 0).toFixed(2)}, bowler tip ${(x.tip || 0).toFixed(2)}`};
    });
    await step('causes map to scenes; a wrong kill keeps death.js\'s own staging', 'load', () => {
      const dog = nearest(['dog']), hand = nearest(['dockhand', 'steward']), merc = nearest(['guard', 'officer']), boss = Stealth.guards.find(g => g.boss);
      const m = [['shot', merc, 'shot'], ['bite', dog, 'dog'], ['melee', dog, 'dog'], ['melee', hand, 'wrench'], ['barrel', null, 'blast'], ['blast', null, 'blast'], ['finale', null, 'boss'], ['shot', boss, 'boss'], ['hit', null, 'shot'], ['wrong_kill', null, null]]
        .map(([cause, guard, want]) => [cause, D.sceneFor({cause, guard}), want]);
      return {ok: m.every(q => q[1] === q[2]), detail: m.map(q => q[0] + '>' + q[1]).join(' ')};
    });
    await step('rebirth: the bag bulges, a glow, hat first, he climbs out and dusts off; SANTA No. N on the bag; "New Santa, who dis?"', 'rebirth', async () => {
      const said = [], play0 = WE.quip.play; WE.quip.play = k => { said.push(k); return play0(k); };
      const r = await die('shot', nearest(['guard', 'officer']), 'shot');
      const t0 = performance.now(), no = D.santaNo;
      const on = await waitFor(() => P3.death.stage === 'rebirth', 3000), cut = P3.death.cut, S = cut && cut.stage, T = S && S.def.T, ev = (got('santa:rebirth', t0 - 500)[0] || {d: {}}).d;
      const x = {bulge: 0, glow: 0, frames: new Set()};
      while (P3.death.stage === 'rebirth' && performance.now() - t0 < 9000) {
        await frame();
        if (P3.death.stage !== 'rebirth' || !S) break;
        const v = S.v, t = S.t;
        if (v.mesh) x.bulge = Math.max(x.bulge, v.mesh.scale.x);
        x.glow = Math.max(x.glow, v.glow.material.opacity);
        if (t > T.hat[1] - .05 && t < T.rise[0]) x.hatFirst = v.hat.visible && S.santa.hidden;                   // the hat's out, he isn't
        if (t > T.rise[0] + .1 && t < T.hop[0]) x.rising = !S.santa.hidden && S.santa.squash < 1 && P3.death.beat === 'climb';
        if (t > T.stamp + .1) x.tag = x.tag || v.stamped && v.tag.material.opacity > .5 && v.no === no;
        if (t > T.hop[1] + .1) x.out = Math.hypot(S.santa.x - v.stand.x, S.santa.z - v.stand.z) < .05;
        x.frames.add(S.santa.frame);
        x.home = S.cam.zoom;
      }
      const done = !P3.death.active, secs = (performance.now() - t0) / 1000;
      const bag = ev.bag || {}, at = Math.hypot(P.x - ev.x, P.y - ev.y) < .05, posed = P3.santa.scale.y === 1 && P3.santa.rotation.x === 0;
      const quip = await waitFor(() => said.includes('respawn'), 10000); WE.quip.play = play0;
      const ok = r.ok && on && cut.id === 'rebirth' && ev.scene === 'rebirth' && x.bulge > 1.15 && x.glow > .4 && x.hatFirst && x.rising && x.tag && no >= 2 && x.out && x.frames.has('pat') && x.frames.has('reach') &&
        done && secs > 3 && secs < 5.2 && Math.abs(x.home - 1) < .05 && at && posed && hp() === 100 && got('santa:reborn', t0 - 500).length === 1 && quip && !(P3.respawnErrors || []).length;
      return {ok, detail: `${secs.toFixed(2)} s; bag bulged x${x.bulge.toFixed(2)}, glow ${x.glow.toFixed(2)}, hat out first ${x.hatFirst}, climbing under it ${x.rising}, tag stamped SANTA No. ${no} ${x.tag}, ` +
        `hopped out ${x.out}, dusted off ${x.frames.has('pat')}, camera home x${(x.home || 0).toFixed(2)}, stood at the bag ${at}, pose reset ${posed}, health ${hp()}, quip ${quip}`};
    });
    await step('sprites off and blood off: the same five on the old rig (hat off the rig, on his back), then reborn', 'rig', async () => {
      PortGfx.set('sprites', false, true); PortGfx.set('gore', false, true); await s(300);
      const rows = [];
      for (const [cause, types, want] of [['shot', ['guard', 'officer'], 'shot'], ['bite', ['dog'], 'dog'], ['melee', ['dockhand', 'steward'], 'wrench'], ['barrel', null, 'blast'], ['finale', null, 'boss']]) {
        const r = await die(cause, types ? nearest(types) : null, want, (S, x) => {
          const rig = window.Port3D.santa.userData.rig;
          x.rig = !S.spritesOn && !window.Port3D.sprites.santa.mesh.visible;
          if (S.santa.frame === 'down' && S.t > 2.4) x.flat = window.Port3D.santa.rotation.x < -1.4;
          if (S.santa.hat === false) x.hatOff = rig.hat.visible === false;
          x.clean = !S.gore;
        });
        const need = want === 'blast' ? true : r.extra.flat;
        rows.push({want, ok: r.ok && r.extra.rig && need && r.extra.clean && (r.extra.hatOff !== false), d: `${want}: ${r.ok} rig ${r.extra.rig} flat ${r.extra.flat} hat ${r.extra.hatOff}`});
        const back = await reborn(false);
        const hatBack = P3.santa.userData.rig.hat.visible === true;
        rows[rows.length - 1].ok = rows[rows.length - 1].ok && back && hatBack;
        rows[rows.length - 1].d += ` reborn ${back} hat back ${hatBack}`;
      }
      for (const n of PortGfx.NAMES) PortGfx.set(n, true, true);
      return {ok: rows.every(q => q.ok), detail: rows.map(q => q.d).join(' | ')};
    });
    await step('Space skips both halves; nothing of a scene is left in the world', 'skip', async () => {
      await place();
      const t0 = performance.now();
      P3.adapter.hurtPlayer(1e6, 'melee', nearest(['dockhand', 'steward']));
      await waitFor(() => P3.death.stage === 'dying', 2000); await s(400); await tap('Space');
      const cutShort = await waitFor(() => P3.death.stage === 'rebirth', 1500), tDeath = (performance.now() - t0) / 1000;
      await s(300); await tap('Space');
      const back = await waitFor(() => !P3.death.active, 1500);
      let left = 0; P3.scene.traverse(o => { if (o.isSprite && o.material && o.material.map && o.parent === P3.scene && o.renderOrder === 7) left++; });
      const clean = !D.scene && left === 0 && P3.santa.userData.rig.hat.visible && P3.cameraRig.overhead.zoom === 1;
      return {ok: cutShort && tDeath < 2.5 && back && clean && hp() === 100, detail: `death skipped at ${tDeath.toFixed(2)} s, rebirth skipped ${back}, scene cleared ${clean}, health ${hp()}`};
    });
    for (const n of PortGfx.NAMES) PortGfx.set(n, gfx[n], true);
    out.done = true; show();
  }
  run().catch(e => { out.steps.push({name: 'death self-test crashed', ok: false, detail: String(e && e.stack || e)}); out.failed++; out.done = true; show(); });
}());
