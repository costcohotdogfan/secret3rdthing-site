// Task 227, the cutscene pipeline (Jamie, 2026-11-14: "this is a cutscene game"; Luke is making a video for
// every kind of Santa death, several for the boss fight, and more). This file is the director: it plays the
// videos tools/pack_videos.py found in assets/video/ (window.WE_VIDEOS, assets/video/manifest.js) at the
// moments their file names say. No code edit per video: drop the mp4 in, run the tool, reload.
//
//   SLOTS (the full list: python3 tools/pack_videos.py --slots, and assets/video/README.md)
//     death-<cause>     on 'santa:death' (death.js). The in-engine staging (deaths.js) keeps its first beat, the
//                       slow-mo hit (SETTINGS.deathLead s), then the video plays in place of the rest and
//                       detail.skip() hands back to death.js: the restore, then the rebirth, 'santa:reborn'.
//                       Which slot: the same rule as deaths.js's sceneFor (boss fight > bite > melee > blast >
//                       shot), then death-any. A wrong kill only ever plays death-wrong-kill.
//     rebirth           on 'santa:rebirth', in place of the climb out of the bag; then 'santa:reborn' as always.
//     gameover          on 'santa:gameover', before SANTA DOWN.
//     boss-*            boss.js's window events (boss:tennis_hit n -> boss-tennis-hit-<n>, else boss-tennis-hit).
//                       Queued to a quiet moment: nothing of his or Santa's in the air (bossQuiet), after the
//                       hit's own slow-mo; after SETTINGS.safeWait s it plays anyway.
//     beat-<name>       a level flag or trigger zone, the first time it is set (mast_cut, t_sun_deck ...).
//     ending            the flag floor_clear: after the walk off the yacht, before the stats screen.
//     cold-open, intro  nothing here plays them: the front end does (frontend.js), cold-open before the difficulty
//                       pick and intro after it.
//   No video for a slot: nothing happens, the game runs exactly as it did before this file.
//
//   PortVideos.play(slot, opts) -> Promise<{played, reason, slot, file}>. reason: 'ended' | 'skipped' |
//     'error' (missing file, or a codec this browser can't show) | 'stall' (no progress for SETTINGS.stall s) |
//     'none' (no video in that slot) | 'off' | 'cancelled'. It never rejects and never hangs the game.
//   PortVideos.has(slot). PortVideos.SETTINGS.deaths: 'every' (default) | 'first' (each video once in this
//     browser, then the in-engine staging) | 'off'. #videos=first / #videos=every set it from the address.
//   Variants: a shuffle bag per slot, no repeat until every variant has been seen; kept in localStorage, so a
//     reload carries on through the bag.
//   THE PAUSE: index.html's frame() asks PortVideos.hold() first and skips the whole frame while a video is
//     up. That is the game's own clock stopped (nothing gets a dt), not a second one: the `paused` flag the
//     Elfcom and the cards use would not do, because death.js runs in real time through it.
//   SOUND: sound.js has no music or master volume; WE.sfx.hush(true) (one line there) suspends its
//     AudioContext, which silences every synthesised cue and the room tone, and the recorded quip is stopped.
//   An Elfcom call, an Evidence card, the save screen, the keypad or the briefing card on screen: the video
//     waits for it. It never draws over one.
//   Skip: Space / Enter / Esc, a click, or any pad button, after SETTINGS.guard s (a held fire key can't skip).
//   #skip, #selftest and #videos=off switch all of it off (PortVideos.setEnabled(true) is the self-test's lever).
window.PortVideos = (function () {
  'use strict';
  const SETTINGS = {
    deaths: 'first',     // 'every' | 'first' | 'off' — first-time-only per death clip by default (2026-12-14)
    guard: .4,           // s before a skip counts
    stall: 3,            // s without progress (or without starting) before the game carries on
    deathLead: .9,       // s of the in-engine death (the slow-mo hit, on death.js's clock) before the cut to the video
    hitLead: .6,         // s after a scored boss hit (its slow-mo and camera push) before its video
    safeWait: 6,         // s a boss video waits for a quiet moment before playing anyway
    volume: 1,
    padRelease: .6,      // s to wait for the pad button that skipped to come up, so it isn't the game's next press
    coverFrames: 2,      // frames the black stays up after a video, while the game draws where it has got to
    storeKey: 'wolfepstein.videos',
  };
  const hash = new URLSearchParams(location.hash.slice(1)), query = new URLSearchParams(location.search);
  const param = n => query.get(n) ?? hash.get(n);
  const want = String(param('videos') || '').toLowerCase();
  let off = /[?&#](skip|selftest)\b/.test(location.search + location.hash) || ['off', '0', 'false', 'no'].includes(want);
  if (want === 'first' || want === 'every') SETTINGS.deaths = want;
  const now = () => performance.now();
  const P3 = () => window.Port3D || null;
  const problems = [], log = [];

  // ---- the manifest
  const injected = {};   // the self-test's entries, over the manifest's
  const manifest = () => window.WE_VIDEOS || {slots: {}};
  const entries = slot => (injected[slot] || (manifest().slots || {})[slot] || []).filter(e => e && e.file && !e.off);
  const has = slot => !off && entries(slot).length > 0;
  const urlOf = e => e.url || (window.WE_ASSET_BASE || '') + (manifest().base || 'assets/video/') + e.file;

  // ---- the shuffle bags (and what has been seen, for SETTINGS.deaths 'first')
  let store = {bags: {}, last: {}, seen: {}};
  function loadStore() {
    store = {bags: {}, last: {}, seen: {}};
    try { const s = JSON.parse(localStorage.getItem(SETTINGS.storeKey) || '{}'); for (const k of ['bags', 'last', 'seen']) if (s[k] && typeof s[k] === 'object') store[k] = s[k]; } catch (e) { /* storage blocked */ }
  }
  const saveStore = () => { try { localStorage.setItem(SETTINGS.storeKey, JSON.stringify(store)); } catch (e) { /* storage blocked */ } };
  loadStore();
  function shuffled(list) {
    const a = list.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
  // The next variant of a slot, or null. unseenOnly: only one never played in this browser.
  function pick(slot, unseenOnly) {
    const list = entries(slot), files = list.map(e => e.file);
    if (!files.length) return null;
    if (unseenOnly && files.every(f => store.seen[f])) return null;
    let bag = (store.bags[slot] || []).filter(f => files.includes(f));
    if (unseenOnly) bag = bag.filter(f => !store.seen[f]);
    if (!bag.length) {
      bag = shuffled(unseenOnly ? files.filter(f => !store.seen[f]) : files);
      if (bag.length > 1 && bag[0] === store.last[slot]) bag.push(bag.shift());   // a new bag doesn't open on the one just played
    }
    const file = bag.shift();
    store.bags[slot] = bag; store.last[slot] = file; store.seen[file] = 1; saveStore();
    return list.find(e => e.file === file);
  }
  const anyLeft = (slot, unseenOnly) => entries(slot).some(e => !unseenOnly || !store.seen[e.file]);

  // ---- what is on screen that a video must wait for
  function elfcomBusy() { return !!(window.Elfcom && Elfcom.active); }
  function screenBusy() {
    if (elfcomBusy()) return true;
    const P = P3(); if (!P) return false;
    const pad = document.querySelector('#keypad');
    return !!((P.sack && P.sack.active) || (P.play && P.play.reading) || (P.shooter && P.shooter.briefing) || (P.drop && P.drop.active) ||
      (pad && pad.style.display && pad.style.display !== 'none'));
  }
  const dying = () => { const P = P3(); return !!(P && ((P.death && P.death.active) || (P.sack && (P.sack.dead || P.sack.rebirth > 0)))); };
  // The boss fight: nothing in the air. His lobs and rollers, Santa's returns and throws, a charging or flying
  // rocket, the chopper's gun lines, harpoons. A video that cut in over one of those would hand the player back
  // a grenade mid-arc with their timing gone.
  let testBusy = null;   // the self-test's lever
  function bossQuiet() {
    if (testBusy) return !testBusy();
    const B = P3() && P3().boss; if (!B) return true;
    try { return !(B.grenades || []).some(n => !n.dead) && !B.rocket && !(B.lines || []).length && !(B.spears || []).some(s => !s.dead); } catch (e) { return true; }
  }

  // ---- the queue and the player
  const queue = [];
  let state = 'idle';   // 'idle' | 'playing' | 'release' (ended, waiting for the pad button to come up) | 'cover' (black, the game running under it)
  let cur = null, overlay = null, hint = null, coverLeft = 0, coverAt = 0, padWas = false;

  function enqueue(item, front) {
    item.at = now();
    return new Promise(resolve => { item.resolve = resolve; front ? queue.unshift(item) : queue.push(item); tick(); });
  }
  function settle(item, result) {
    log.push({...result, t: now()}); if (log.length > 200) log.shift();
    try { if (item.after) item.after(result); } catch (e) { console.error('videos:', e); }
    item.resolve(result);
  }
  // (gamepad.js's list where it is loaded: no real pad while the page is in the background, so a press meant for another window skips nothing here)
  const padDown = () => { try { return [...(window.PortGamepad && PortGamepad.pads ? PortGamepad.pads() : navigator.getGamepads ? navigator.getGamepads() : [])].some(p => p && p.connected && p.buttons.some(b => b.pressed)); } catch (e) { return false; } };

  function ensureOverlay() {
    if (overlay) return;
    overlay = document.createElement('div'); overlay.id = 'we-video';
    Object.assign(overlay.style, {position: 'fixed', inset: '0', background: '#000', zIndex: 50, cursor: 'none'});
    hint = document.createElement('div');
    Object.assign(hint.style, {position: 'absolute', right: '20px', bottom: '18px', color: '#e6cc91', font: 'bold 13px monospace', letterSpacing: '.18em',
      textShadow: '1px 2px #080a10', opacity: '0', transition: 'opacity .3s', pointerEvents: 'none', zIndex: 2});
    overlay.appendChild(hint);
    document.body.appendChild(overlay);
  }
  function dropOverlay() { if (overlay) { overlay.remove(); overlay = hint = null; } }
  const hush = on => { try { if (window.WE && WE.sfx && WE.sfx.hush) WE.sfx.hush(on); if (on && window.WE && WE.quip) WE.quip.stop(); } catch (e) { /* sound is optional */ } };

  function start(item, slot, entry) {
    ensureOverlay();
    const el = document.createElement('video');
    el.playsInline = true; el.setAttribute('playsinline', ''); el.controls = false; el.preload = 'auto'; el.disablePictureInPicture = true;
    el.volume = Math.max(0, Math.min(1, SETTINGS.volume)); el.muted = !!entry.muted;
    Object.assign(el.style, {position: 'absolute', inset: '0', width: '100%', height: '100%', objectFit: 'contain', background: '#000', pointerEvents: 'none'});
    cur = {item, slot, entry, el, t0: now(), lastTime: 0, lastMove: now(), began: false};
    padWas = padDown();
    hint.textContent = (window.PortGamepad && PortGamepad.enabled ? 'A' : 'SPACE') + ' · SKIP'; hint.style.opacity = '0';
    const mine = cur;
    el.addEventListener('ended', () => { if (cur === mine) finish('ended'); });
    el.addEventListener('error', () => { if (cur === mine) { problems.push('video will not play: ' + entry.file + ' (missing, or not H.264 / AAC)'); finish('error'); } });
    el.addEventListener('loadedmetadata', () => {   // HEVC in a browser without it: the sound plays over black
      if (cur === mine && !el.videoWidth) { problems.push('no picture this browser can decode: ' + entry.file + ' (needs H.264: tools/pack_videos.py --encode)'); finish('error'); }
    });
    el.addEventListener('playing', () => { mine.began = true; });
    el.src = urlOf(entry);
    overlay.insertBefore(el, hint);
    state = 'playing'; hush(true);
    const tryPlay = again => {
      let p; try { p = el.play(); } catch (e) { p = Promise.reject(e); }
      if (p && p.catch) p.catch(err => {
        if (cur !== mine) return;
        if (!again && err && err.name === 'NotAllowedError') { el.muted = true; tryPlay(true); }   // no key pressed on this page yet: silent beats nothing
        else if (!err || err.name !== 'AbortError') { problems.push('video would not start: ' + entry.file + ' (' + (err && err.name) + ')'); finish('error'); }
      });
    };
    tryPlay(false);
  }
  function finish(reason) {
    if (!cur || state !== 'playing') return;
    const el = cur.el;
    try { el.pause(); el.removeAttribute('src'); el.load(); } catch (e) { /* gone */ }
    el.remove();
    cur.result = {played: reason === 'ended' || reason === 'skipped', reason, slot: cur.slot, file: cur.entry.file, watched: (now() - cur.t0) / 1000};
    cur.endedAt = now(); state = 'release';
    if (hint) hint.style.opacity = '0';
    tick();
  }
  function skip() {
    if (state !== 'playing' || !cur || now() - cur.t0 < SETTINGS.guard * 1000) return false;
    finish('skipped'); return true;
  }

  function tick() {
    const t = now();
    if (state === 'playing' && cur) {
      const el = cur.el;
      if (hint && t - cur.t0 >= SETTINGS.guard * 1000) hint.style.opacity = '.85';
      const down = padDown();
      if (down && !padWas) skip();
      padWas = down;
      if (state !== 'playing') return;
      if (el.currentTime !== cur.lastTime || document.hidden) { cur.lastTime = el.currentTime; cur.lastMove = t; }
      else if (t - cur.lastMove > SETTINGS.stall * 1000) { problems.push('video stalled: ' + cur.entry.file); finish('stall'); }
      return;
    }
    if (state === 'release' && cur) {
      if (padDown() && t - cur.endedAt < SETTINGS.padRelease * 1000) return;
      const done = cur; cur = null;
      hush(false);
      state = 'cover'; coverLeft = SETTINGS.coverFrames; coverAt = t;
      settle(done.item, done.result);
    }
    if (state === 'cover' && (coverLeft <= 0 || t - coverAt > 400) && !startNext(t)) { dropOverlay(); state = 'idle'; }
    if (state === 'idle') startNext(t);
  }
  // Starts the head of the queue if its moment has come. True if a video is now playing.
  function startNext(t) {
    while (queue.length) {
      const item = queue[0];
      if (off) { queue.shift(); settle(item, {played: false, reason: 'off', slot: item.slots[0], file: null}); continue; }
      if (item.valid && !item.valid()) { queue.shift(); settle(item, {played: false, reason: 'cancelled', slot: item.slots[0], file: null}); continue; }
      if (t - item.at < (item.lead || 0) * 1000 || (item.due && !item.due())) return false;
      if ((item.busy || elfcomBusy)()) return false;
      if (item.ready && !item.ready() && t - item.at < ((item.lead || 0) + SETTINGS.safeWait) * 1000) return false;
      queue.shift();
      let slot = null, entry = null;
      for (const s of item.slots) { entry = pick(s, item.unseenOnly); if (entry) { slot = s; break; } }
      if (!entry) { settle(item, {played: false, reason: 'none', slot: item.slots[0], file: null}); continue; }
      start(item, slot, entry);
      return true;
    }
    return false;
  }

  // index.html, first thing in frame(): true while the game must not move (a video is up).
  function hold() {
    const t = now();
    pollBeats(t);
    if (state === 'cover') coverLeft--;
    tick();
    return state === 'playing' || state === 'release' || !!(window.PortContinue && PortContinue.active);   // the CONTINUE? card holds the game too
  }
  setInterval(tick, 100);   // the watchdog doesn't depend on the game's frames

  // ---- keys and clicks while a video is up: nothing reaches the game
  window.addEventListener('keydown', e => {
    if (state !== 'playing' && state !== 'release') return;
    if (e.ctrlKey || e.metaKey || e.altKey || /^F\d+$/.test(e.code)) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (!e.repeat && ['Space', 'Enter', 'NumpadEnter', 'Escape'].includes(e.code)) skip();
  }, true);
  for (const type of ['pointerdown', 'mousedown', 'click']) window.addEventListener(type, e => {
    if (state !== 'playing' && state !== 'release') return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (type === 'pointerdown') skip();
  }, true);

  // ---- public: play a slot now (after any Elfcom call)
  function play(slot, opts = {}) {
    if (off) return Promise.resolve({played: false, reason: 'off', slot, file: null});
    if (!entries(slot).length) return Promise.resolve({played: false, reason: 'none', slot, file: null});
    return enqueue({slots: [slot], lead: opts.lead || 0, busy: opts.wait || null, ready: opts.ready || null, valid: opts.valid || null, after: opts.after || null}, !!opts.front);
  }

  // ---- deaths & area-strict first-time routing
  const mode = () => (['every', 'first', 'off'].includes(SETTINGS.deaths) ? SETTINGS.deaths : 'every');
  function legacyDeathSlots(d) {   // selftest / legacy fallback slots
    const P = P3() || {}, g = d.guard, c = d.cause;
    if (c === 'wrong_kill') return ['death-wrong-kill'];
    if ((g && g.boss) || c === 'finale' || (P.boss && P.boss.fighting)) return ['death-boss', 'death-any'];
    if (c === 'bite' || (c === 'melee' && g && g.type === 'dog')) return ['death-bite', 'death-any'];
    if (c === 'melee' && g && g.fpAnim) return ['death-any'];   // task 235: the dock manager's demon is not a dock worker's wrench
    if (c === 'melee') return ['death-melee', 'death-any'];
    if (c === 'barrel' || c === 'blast' || c === 'grenade') return ['death-blast', 'death-any'];
    return ['death-shot', 'death-any'];
  }
  function areaDeathSlots(d) {   // area-strict routing: deaths only play the clip for the exact area/cause
    const P = P3() || {}, g = d.guard, c = d.cause || 'shot';
    if (c === 'wrong_kill') return [];
    const inBoss = !!(d.bossFighting || (g && g.boss) || (P.boss && P.boss.fighting));
    if (inBoss) {
      if (c === 'boss_harpoon') return ['death-boss-harpoon'];
      if (c === 'boss_grenade') return ['death-boss-grenade'];
      if (c === 'boss_chopper') return ['death-boss-chopper'];
      return [];
    }
    const inGalley = !!(d.galleyFighting || (P.galleyChef && P.galleyChef.active && P.galleyChef.state === 'fight'));
    if (inGalley) return ['death-chef'];
    const doomId = d.doomId ?? (P.doom && P.doom.roomId) ?? null;
    if (doomId === 'dock_manager') return ['death-dock-manager'];
    if (doomId === 'records_ambush' || doomId === 'depot_office' || doomId === 'yacht_salon') return ['death-doom-room'];
    const wStage = typeof d.wavesStage === 'number' ? d.wavesStage : ((d.mode === 'finale' && P.waves && !(P.boss && P.boss.fighting)) ? P.waves.stage : -1);
    if (wStage >= 1) return ['death-top-deck-swarm'];
    if (wStage === 0) return [];
    const inYacht = d.inYacht !== undefined ? !!d.inYacht : !!(P.player && (P.player.x >= 121 || (P.player.x >= 5 && P.player.x <= 46 && P.player.y >= 5 && P.player.y <= 25)));
    if (inYacht) {
      if (c === 'laser_shock') return [];
      const alert = d.wasAlert !== undefined ? !!d.wasAlert : (d.phase === 'alert' || (window.Stealth && Stealth.phase === 'alert'));
      if (c === 'melee') return [alert ? 'death-yacht-alarm-melee' : 'death-yacht-melee'];
      if (c === 'shot' || c === 'hit' || c === 'finale') return [alert ? 'death-yacht-alarm-shot' : 'death-yacht-shot'];
      return [];
    }
    const dark = d.dark !== undefined ? !!d.dark : !!(P.blackout && P.blackout.engaged && P.player && P.blackout.inZone && P.blackout.inZone(P.player.x, P.player.y));
    const isDog = c === 'bite' || (c === 'melee' && g && g.type === 'dog');
    if (dark) {
      if (isDog) return ['death-rudolf-bite'];
      if (c === 'melee') return ['death-rudolf-melee'];
      if (c === 'shock') return ['death-rudolf-shock'];
      if (c === 'barrel' || c === 'blast' || c === 'grenade') return ['death-rudolf-blast'];
      if (c === 'shot' || c === 'hit') return ['death-rudolf-shot'];
      return [];
    }
    if (isDog) return ['death-lit-pier-bite'];
    if (c === 'melee') return ['death-lit-pier-melee'];
    if (c === 'shock') return ['death-lit-pier-shock'];
    if (c === 'shot' || c === 'hit') return ['death-lit-pier-shot'];
    return [];
  }
  function deathSlots(d = {}) {
    const out = areaDeathSlots(d);
    if (Object.keys(injected).length) {
      const extra = legacyDeathSlots(d).filter(s => injected[s] && injected[s].length);
      if (extra.length) return [...new Set([...extra, ...out])];
    }
    return out;
  }
  function areaRebirthSlot(born = {}) {
    if (born.wasBoss || born.restart) return 'rebirth-boss';
    if (typeof born.wasWavesStage === 'number' && born.wasWavesStage >= 1) return 'rebirth-top-deck-demons';
    if (born.wasWavesStage === 0) return null;
    if (born.bagId === 'cp_deck_1' || born.bagId === 'cp_deck_2') return 'rebirth-top-deck-demons';
    const inYacht = born.wasInYacht || ['bag_yacht_entry', 'bag_stairs', 'bag_deck2', 'cp_deck2_entry'].includes(born.bagId);
    if (inYacht) return born.wasAlert ? 'rebirth-yacht-alarm' : 'rebirth-yacht-interior';
    const dark = !!(born.wasRespawnDark || born.wasDark || born.bagId === 'cp_rudolph_on');
    if (dark) return 'rebirth-rudolf';
    return 'rebirth-lit-pier';
  }
  function rebirthSlots(born = {}) {
    const area = areaRebirthSlot(born);
    const out = area ? ['rebirth-first', area] : ['rebirth-first'];
    if (injected['rebirth'] && injected['rebirth'].length) out.unshift('rebirth');
    return out;
  }
  function willPlayRebirth(born) {
    if (off || mode() === 'off') return false;
    return rebirthSlots(born).some(s => anyLeft(s, !(injected[s] && injected[s].length)));
  }
  function lifeBeat(slots, lead, stage, d) {
    if (off || mode() === 'off') return;
    const unseenOnly = stage === 'rebirth' ? !slots.some(s => injected[s] && injected[s].length) : (mode() === 'first');
    if (!slots.some(s => anyLeft(s, unseenOnly))) return;   // no video: the in-engine staging, untouched
    const live = () => { const D = P3() && P3().death; return !stage || !!(D && D.stage === stage); };
    // the lead is on death.js's own clock, not the wall's: a slow frame can't eat the hit
    const due = () => { const D = P3() && P3().death; return !lead || !D || D.t >= lead; };
    enqueue({slots, lead: 0, due, unseenOnly, busy: screenBusy, valid: live,
      // death.js's documented way out of the staging. A video that didn't play (missing, stalled) leaves the staging to run on.
      after: r => {
        const go = () => { if (stage && live() && d && typeof d.skip === 'function') d.skip(stage === 'rebirth'); };
        if (!r.played) return;
        // Luke, 2026-11-16: after a death's video, CONTINUE? (continue.js). Y: the rebirth, as before; N: out to the title.
        if (stage === 'dying' && window.PortContinue) PortContinue.ask().then(yes => {
          if (!yes) { PortContinue.quit(); return; }
          go();
          // he said yes: if there is no bag to climb out of, the game stops at SANTA DOWN and asks for R. Answer it for
          // him (the same key, as if pressed), so Y always puts him back at the last checkpoint.
          let tries = 0; const again = setInterval(() => {
            const P = P3(), dead = P && P.sack && P.sack.dead;
            if (dead) { clearInterval(again); window.dispatchEvent(new KeyboardEvent('keydown', {code: 'KeyR', key: 'r', bubbles: true})); }
            else if (++tries > 40) clearInterval(again);
          }, 100);
        });
        else go();
      }}, true);
  }
  window.addEventListener('santa:death', e => lifeBeat(deathSlots(e.detail || {}), SETTINGS.deathLead, 'dying', e.detail));
  window.addEventListener('santa:rebirth', e => lifeBeat(rebirthSlots(e.detail || {}), 0, 'rebirth', e.detail));
  window.addEventListener('santa:gameover', () => lifeBeat(['gameover'], 0, null, null));

  // ---- boss beats and level beats: once each per page load
  const fired = new Set();
  function beat(key, slots, lead, ready) {
    if (off || fired.has(key) || !slots.some(s => entries(s).length)) return;
    fired.add(key);
    enqueue({slots, lead, busy: () => screenBusy() || dying(), ready});
  }
  // part2_won is driven by part3.js right when the chopper falls and before SET THE CHARGES begins
  const BOSS = {part1_start: 0, gun_shot_away: 0, tennis_hit: 1, part1_won: 0, part2_start: 0, rocket_cancel: 0, chopper_hit: 1};   // 1: a scored hit (slow-mo first)
  for (const name of Object.keys(BOSS)) window.addEventListener('boss:' + name, e => {
    const n = e.detail && e.detail.n, slot = 'boss-' + name.replace(/_/g, '-');
    beat('boss:' + name + (n != null ? ':' + n : ''), n != null ? [slot + '-' + n, slot] : [slot], BOSS[name] ? SETTINGS.hitLead : 0, bossQuiet);
  });
  let known = null, knownAt = 0;
  function ensureKnown() {
    if (known) return;
    known = new Set(); knownAt = now();
    const P = P3();
    if (P) { for (const set of [P.flags, P.triggered]) if (set) for (const n of set) known.add(n); }
  }
  function markFired(key) { fired.add(key); }
  function onBeat(name) {
    if (!name) return;
    ensureKnown();
    known.add(name);
    if (name === 'records_first_desk') {
      const fireSigilCall = () => { if (typeof Elfcom !== 'undefined' && Elfcom.event) Elfcom.event('trigger', 'records_first_desk_done'); };
      const key = 'beat:records_first_desk';
      if (off || fired.has(key) || !entries('beat-records_first_desk').length) {
        fired.add(key);
        fireSigilCall();
        return;
      }
      fired.add(key);
      enqueue({slots: ['beat-records_first_desk'], lead: 0, busy: () => screenBusy() || dying(), ready: null, after: () => fireSigilCall()});
      return;
    }
    if (off || dying()) return;
    beat('beat:' + name, [name === 'floor_clear' ? 'ending' : 'beat-' + name], name === 'galley_chef_down' ? .8 : 0, null);
  }
  function pollBeats(t) {
    const P = P3(); if (!P || !P.flags || !P.triggered) return;
    if (!known) { known = new Set(); knownAt = t; }
    const fresh = [];
    for (const set of [P.flags, P.triggered]) for (const n of set) if (!known.has(n)) { known.add(n); fresh.push(n); }
    // what was already set as the floor loaded (a test link), or came back in a lump (a loaded save, a restore), is not a beat
    if (off || !fresh.length || t - knownAt < 1000 || fresh.length >= 3 || dying()) return;
    for (const n of fresh) beat('beat:' + n, [n === 'floor_clear' ? 'ending' : 'beat-' + n], n === 'galley_chef_down' ? .8 : 0, null);
  }

  return {play, has, hold, skip, pick, entries, SETTINGS, problems, log,
    get enabled() { return !off; }, setEnabled(v) { off = !v; },
    get active() { return state === 'playing' || state === 'release'; }, get state() { return state; }, get queued() { return queue.length; },
    get playing() { return cur && state === 'playing' ? {slot: cur.slot, file: cur.entry.file, time: cur.el.currentTime, began: cur.began, muted: cur.el.muted, width: cur.el.videoWidth} : null; },
    // the self-test's levers: entries over the manifest's, the bags as a reload would find them, a busy boss fight
    inject(slot, list) { if (list) injected[slot] = list; else delete injected[slot]; },
    reloadBags: loadStore, resetBags() { store = {bags: {}, last: {}, seen: {}}; saveStore(); fired.clear(); },
    set busyBoss(fn) { testBusy = fn; }, bossQuiet, deathSlots, rebirthSlots, willPlayRebirth, onBeat, markFired};
}());
