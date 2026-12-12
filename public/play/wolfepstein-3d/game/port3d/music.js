// Background music (Luke, 2026-11-16): the tracks in assets/audio/music, "very light behind the action". Plain
// <audio>, so it plays from file:// too. Nothing else in the game knows about it: it starts on the first key or
// click (browsers allow no sound before one), fades each track in and out, goes quiet while the tab is hidden,
// ducks under an Elfcom call and is silent under a cutscene video.
//
// The files keep the names they were given (SETTINGS.tracks, SETTINGS.bossTrack); one that is missing is skipped,
// and with none there the game is simply as it was.
//
//   PortMusic.SETTINGS.volume    how loud, 0..1 (default .1: under the rain, the voices and every effect)
//   #music=off | on | 0..1       off, on, or a volume, kept in this browser (localStorage 'wolfepstein.music')
//   PortMusic.set(v)             the same from the console: false, true or a number
//
// Playtest 2 (2026-11-28), two things, both read off Port3D (nothing here depends on it being there):
//   ZONES. Santa walking into a new zone crossfades to that zone's music: the Customs Shed and the fuel depot,
//   the dark pier (with the walkway and the mast yard), and the yacht (Deck 2 included). Each zone leads with a
//   different track and, if he stays, takes turns between its own two, so no track follows itself. He has to be in
//   the new zone for SETTINGS.zoneHold s, so a step back and forth through a doorway changes nothing. A track left
//   part way carries on from there the next time.
//   THE YACHTMASTER. All three parts (Port3D.boss.fighting: grenade tennis and the chopper; Port3D.part3: the
//   charges) get SETTINGS.bossTrack, looped, from the top, at SETTINGS.bossGain times the volume. It also dips
//   under Santa's one-liners and Jellybeans' Part 3 radio, which no other track needs to. It stays for
//   SETTINGS.bossHold s after the fight reads as over, so a handover between parts or a quick retry doesn't restart it.
//
// Playtest 8 (2026-12-02, Jamie at 00:00-00:31: the skydive's calm stealth music "too chill for jumping out of a
// plane"): THE DROP (Port3D.drop.active, from the descent to touchdown) gets the heavy ostinato track, SETTINGS.dropTrack
// (the boss file, the only action track there is), looped from the top at SETTINGS.dropGain times the volume and under
// the same voice dip as the fight, so Santa's radio lines on the way down stay on top. The moment he comes through the
// skylight (drop.phase 'landed') it crossfades over SETTINGS.dropOut s into the zone's stealth music. Esc out of the
// Drop does the same. The Yachtmaster fight starts the track fresh from the top later, as before.
//
// Levels: the boss file is about -14.6 LUFS with a -4 dBFS true peak, the voice clips about -18.5 LUFS and played
// at .8 or more. At the default .1 x 2.6 the boss music sits some 6 dB under a voice line before any duck, and its
// peaks are near -16 dBFS, so there is plenty of room for the effects on top.
window.PortMusic = (function () {
  'use strict';
  const KEY = 'wolfepstein.music';
  const TENSION = 'Silent Night Tension.mp3', BELLS = 'Silent sleigh bells.mp3', TENSION_2 = 'Silent Night Tension (1).mp3';
  const SETTINGS = {
    volume: .1,        // the whole point is that it is barely there
    duck: .35,         // its share of that volume under a call (a video silences it)
    fade: 2.5,         // s in and out at each end of a track
    gap: 1.2,          // s of quiet between a track ending and the next
    crossfade: 3,      // s from one zone's music to the next
    zoneHold: 2.5,     // s in a new zone before the music follows him
    tracks: [TENSION, BELLS, TENSION_2],
    // Each zone's own music, its lead first. Neighbouring zones lead with different tracks.
    zones: {
      shed: [TENSION, BELLS],      // the Customs Shed, the Records Office, the fuel depot
      pier: [BELLS, TENSION_2],    // the dark pier and what opens off it
      yacht: [TENSION_2, TENSION], // aboard: lower decks, engine room, Deck 2, sun deck
    },
    // Where those are, in levels.js's tiles [x0, y0, x1, y1], both ends included (floor 1; its `ambient` and
    // `skins` lists draw the same lines). The first rect holding Santa wins.
    zoneRects: [
      ['yacht', [6, 6, 45, 24]],     // Deck 2: drawn out in the water north of the shed, so before it
      ['yacht', [121, 0, 160, 55]],
      ['shed', [0, 0, 60, 55]],
      ['shed', [65, 22, 95, 42]],    // the fuel depot
      ['pier', [61, 0, 120, 55]],
    ],
    bossTrack: 'Nemo Evadet (WE3D Boss Fight).mp3',   // Jamie's, for the Yachtmaster
    bossGain: 2.6,     // its volume, as a multiple of SETTINGS.volume
    bossIn: .9,        // s to cut across to it: quick, it's the start of a fight
    bossOut: 3,        // s back to the zone's music
    bossHold: 2.5,     // s the fight has to read as over before it goes
    voiceDuck: .6,     // its share under a one-liner or a radio line
    dropTrack: 'Nemo Evadet (WE3D Boss Fight).mp3',   // playtest 8: the Drop's action ostinato
    dropGain: 2.2,     // its volume, as a multiple of SETTINGS.volume (a touch under the fight's, the wind and radio are on it)
    dropIn: 1.2,       // s up to it, if anything was playing before
    dropOut: 4,        // s from it to the stealth music once he's down
    doomTrack: 'Doom Room Guitar Phonk.mp3',          // Doom Rooms: heavy guitar phonk
    doomGain: 2.7,     // its volume, as a multiple of SETTINGS.volume
    doomIn: .55,       // s to cut across to it at room start
    doomOut: 2.2,      // s back to the zone's music when leaving a Doom Room
    doomHold: 1.5,     // s the room has to read as over before it fades out
  };
  let on = true;
  function read(v) {
    if (v == null) return;
    const s = String(v).toLowerCase();
    if (['off', 'false', 'no'].includes(s)) on = false;
    else if (['on', 'true', 'yes', ''].includes(s)) on = true;
    else if (Number.isFinite(parseFloat(s))) { SETTINGS.volume = Math.max(0, Math.min(1, parseFloat(s))); on = SETTINGS.volume > 0; }
  }
  try { read(localStorage.getItem(KEY)); } catch (e) { /* storage blocked */ }
  for (const part of [location.search.slice(1), location.hash.slice(1)]) {
    const q = new URLSearchParams(part);
    if (q.has('music')) { read(q.get('music')); try { localStorage.setItem(KEY, on ? String(SETTINGS.volume) : 'off'); } catch (e) { /* storage blocked */ } }
  }
  const base = (window.WE_ASSET_BASE || '') + 'assets/audio/music/';

  // Two decks, so one track can fade up as the other fades down. decks[cur] is the music that's wanted; the other is
  // on its way out. fade: 0..1, how far in; secs: how long its fade takes, either way.
  const decks = [0, 1].map(() => {
    const el = new Audio(); el.preload = 'auto'; el.volume = 0;
    return {el, track: null, kind: 'zone', zone: null, fade: 0, secs: SETTINGS.fade};
  });
  const bad = new Set();        // tracks that would not load
  const resume = new Map();     // zone track -> where it was left, s
  let cur = 0, started = false, waiting = 0, last = performance.now();
  let zone = null, nextZone = null, dwell = 0;   // the zone whose music it is, and the one he's just walked into
  let boss = false, bossLeft = 0, doom = false, doomLeft = 0, skydive = false, demonWave = false, blackoutMode = false;
  let duck = 1, voice = 1, intensity = 0;   // intensity: 0..1 how far into the boss music
  const bossBad = () => bad.has(SETTINGS.bossTrack);
  const dropBad = () => bad.has(SETTINGS.dropTrack);
  const doomBad = () => bad.has(SETTINGS.doomTrack);
  const good = list => list.filter(t => !bad.has(t));
  const dead = () => !good(SETTINGS.tracks).length && bossBad() && doomBad();   // no files at all: stop asking

  // ---- what the game is doing, if it is there
  const video = () => [...document.querySelectorAll('video')].some(v => !v.paused && !v.ended);   // a cutscene has its own sound: silent under it
  const called = () => !!(window.Elfcom && (Elfcom.active || Elfcom.live));
  function speaking() {
    try { return !!((window.WE && WE.quip && WE.quip.playing) || (window.Port3D && Port3D.part3 && Port3D.part3.radio.line)); } catch (e) { return false; }
  }
  // THE DROP, in the air: from the descent to the moment he's through the skylight (playtest 8).
  function diving() {
    try { const d = window.Port3D && Port3D.drop; return !!(d && d.active && d.phase !== 'landed' && d.phase !== 'done'); } catch (e) { return false; }
  }
  function inDoom() {
    try {
      const P = window.Port3D;
      return !!(P && P.doom && P.doom.active && !P.flags?.has('floor_clear') && !(P.boss && P.boss.fighting));
    } catch (e) { return false; }
  }
  // Any part of the Yachtmaster fight (plus Head Chef arena). Part 3 is `pending` from the chopper going down until its card is up.
  function fighting() {
    try {
      const P = window.Port3D;
      if (!P || (P.flags && P.flags.has('floor_clear'))) return false;
      return !!((P.boss && P.boss.fighting) ||
        (P.part3 && (P.part3.active || P.part3.pending)) ||
        (P.galleyChef && (P.galleyChef.state === 'intro' || P.galleyChef.state === 'fight')));
    } catch (e) { return false; }
  }
  function inDemonWave() {
    try {
      const P = window.Port3D;
      return !!(P && P.mode === 'finale' && !P.flags?.has('floor_clear') && !(P.boss && P.boss.fighting) &&
        Array.isArray(P.guards) && P.guards.some(g => !g.offstage && !g.dormant && !g.bagged && g.hp > 0 && !g.armor && (g.fpAnim || g.sealDamage || g.tier >= 3)));
    } catch (e) { return false; }
  }
  function inBlackout() {
    try {
      const P = window.Port3D;
      return !!(P && P.flags?.has('rudolph_on') && !P.flags?.has('floor_clear') && P.mode !== 'finale' && !(P.doom && P.doom.active));
    } catch (e) { return false; }
  }
  function zoneAt(x, y) {
    const hit = SETTINGS.zoneRects.find(([, [x0, y0, x1, y1]]) => x >= x0 && x < x1 + 1 && y >= y0 && y < y1 + 1);
    return hit ? hit[0] : null;
  }
  function zoneNow() {
    try { const p = window.Port3D && Port3D.player; return p ? zoneAt(p.x, p.y) : null; } catch (e) { return null; }
  }
  function watch(dt) {
    if (fighting()) { boss = true; bossLeft = SETTINGS.bossHold; }
    else if (boss && (bossLeft -= dt) <= 0) boss = false;
    if (inDoom()) { doom = true; doomLeft = SETTINGS.doomHold; }
    else if (doom && (doomLeft -= dt) <= 0) doom = false;
    skydive = diving();
    demonWave = inDemonWave();
    blackoutMode = inBlackout();
    const z = zoneNow();
    if (!z || z === zone) { nextZone = null; return; }
    if (z !== nextZone) { nextZone = z; dwell = 0; }
    if ((dwell += dt) >= SETTINGS.zoneHold || !zone) { zone = z; nextZone = null; }
  }

  // ---- choosing
  const zoneList = () => { const own = good(SETTINGS.zones[zone || 'shed'] || SETTINGS.tracks); return own.length ? own : good(SETTINGS.tracks); };
  // Into a zone (or out of the fight): its lead, unless that is what's playing, so the change is always heard.
  function pickZone() { const list = zoneList(); return list.find(t => t !== decks[cur].track) || list[0] || null; }
  // A track ended and he's still here: the next in the zone's list.
  function pickNext(after) { const list = zoneList(); return list[(list.indexOf(after) + 1) % list.length] || null; }

  // ---- the decks
  function drop(d) { d.track = null; d.fade = 0; try { d.el.pause(); } catch (e) { /* gone */ } }
  function play(d) {
    const p = d.el.play();
    // refused (no gesture yet): the next key tries again. Any other rejection is a file (the error event) or a pause.
    if (p && p.catch) p.catch(err => { if (err && err.name === 'NotAllowedError') { started = false; decks.forEach(drop); } });
  }
  function remember(d) {
    if (d.kind !== 'zone' || !d.track || d.el.ended) return;
    const at = d.el.currentTime, len = d.el.duration;
    if (at > 10 && (!Number.isFinite(len) || len - at > 30)) resume.set(d.track, at); else resume.delete(d.track);
  }
  // Move over to `track` in `secs`. kind: 'boss', 'doom' or 'drop' (looped, from the top) or 'zone'.
  let lastTrack = null;
  function switchTo(track, kind, secs) {
    if (!track) return;
    waiting = 0;
    const old = decks[cur];
    remember(old);
    const sounding = d => d.track === track && !d.el.ended;
    if (!sounding(old)) {
      cur = 1 - cur;
      const d = decks[cur];
      if (!sounding(d)) {   // (still fading out: it just comes back up, where it is)
        drop(d);
        d.track = track;
        d.el.loop = kind !== 'zone';
        d.el.src = base + encodeURIComponent(track);
        const at = kind === 'zone' ? resume.get(track) : 0;
        if (at) try { d.el.currentTime = at; } catch (e) { /* from the top */ }
        d.el.volume = 0;
        play(d);
      }
    }
    const d = decks[cur];
    d.kind = kind; d.zone = zone; d.el.loop = kind !== 'zone';
    d.secs = secs; decks[1 - cur].secs = secs;
    lastTrack = track;
  }
  for (const d of decks) {
    d.el.addEventListener('ended', () => {
      if (!d.track) return;
      resume.delete(d.track);
      if (d === decks[cur]) waiting = SETTINGS.gap;
    });
    d.el.addEventListener('error', () => {
      if (!d.track) return;
      bad.add(d.track);
      const wasCurrent = d === decks[cur];
      drop(d);
      if (wasCurrent) waiting = .5;
    });
  }
  // The music that should be on: the Drop's, the fight's, the Doom Room's, else the zone's.
  function steer(dt) {
    const d = decks[cur];
    if (skydive && !dropBad()) {
      if (d.kind !== 'drop' || d.track !== SETTINGS.dropTrack) switchTo(SETTINGS.dropTrack, 'drop', SETTINGS.dropIn);
    } else if (boss && !bossBad()) {
      if (d.kind !== 'boss' || d.track !== SETTINGS.bossTrack) {
        if (d.track === SETTINGS.bossTrack) drop(d);   // the Drop's copy of it, still fading: the fight starts it from the top
        switchTo(SETTINGS.bossTrack, 'boss', SETTINGS.bossIn);
      }
    } else if (demonWave && !doomBad()) {
      if (d.kind !== 'demon' || d.track !== SETTINGS.doomTrack) switchTo(SETTINGS.doomTrack, 'demon', SETTINGS.doomIn);
    } else if (doom && !(doomBad() && bossBad())) {
      const want = doomBad() ? SETTINGS.bossTrack : SETTINGS.doomTrack;
      if (d.kind !== 'doom' || d.track !== want) switchTo(want, 'doom', SETTINGS.doomIn);
    } else if (blackoutMode && !bad.has(TENSION)) {
      if (d.kind !== 'blackout' || d.track !== TENSION) switchTo(TENSION, 'blackout', SETTINGS.crossfade);
    } else if (d.kind === 'drop') switchTo(pickZone(), 'zone', SETTINGS.dropOut);   // down on the pier: into the stealth music
    else if (d.kind === 'boss') switchTo(pickZone(), 'zone', SETTINGS.bossOut);
    else if (d.kind === 'doom' || d.kind === 'demon') switchTo(pickZone(), 'zone', SETTINGS.doomOut);
    else if (d.kind === 'blackout') switchTo(pickZone(), 'zone', SETTINGS.crossfade);
    else if (zone && d.zone !== zone) switchTo(pickZone(), 'zone', SETTINGS.crossfade);
    else if (waiting > 0 && (waiting -= dt) <= 0) switchTo(pickNext(lastTrack), 'zone', SETTINGS.fade);
  }
  function start() {
    if (started || dead() || !on) return;
    started = true;
    decks.forEach(drop);
    zone = zoneNow() || zone || 'shed'; boss = fighting(); bossLeft = SETTINGS.bossHold; doom = inDoom(); doomLeft = SETTINGS.doomHold; skydive = diving(); demonWave = inDemonWave(); blackoutMode = inBlackout();
    if (skydive && !dropBad()) switchTo(SETTINGS.dropTrack, 'drop', SETTINGS.fade);
    else if (boss && !bossBad()) switchTo(SETTINGS.bossTrack, 'boss', SETTINGS.bossIn);
    else if (demonWave && !doomBad()) switchTo(SETTINGS.doomTrack, 'demon', SETTINGS.doomIn);
    else if (doom && !(doomBad() && bossBad())) switchTo(doomBad() ? SETTINGS.bossTrack : SETTINGS.doomTrack, 'doom', SETTINGS.doomIn);
    else if (blackoutMode && !bad.has(TENSION)) switchTo(TENSION, 'blackout', SETTINGS.fade);
    else switchTo(pickZone(), 'zone', SETTINGS.fade);
    // the idle deck is loaded inside the same gesture, for browsers that unlock audio one element at a time
    const idle = decks[1 - cur];
    if (!idle.track) try { idle.el.load(); } catch (e) { /* audio is optional */ }
  }
  for (const ev of ['keydown', 'pointerdown', 'gamepadconnected']) window.addEventListener(ev, start, {passive: true});

  const ease = (from, to, dt, down, up) => from + (to - from) * Math.min(1, dt / (to < from ? down : up));
  function tick() {
    const now = performance.now(), dt = Math.min(.25, (now - last) / 1000); last = now;
    watch(dt);
    if (started && !dead()) {
      steer(dt);
      const masterMuted = !!(window.WE && WE.sfx && WE.sfx.isMuted && WE.sfx.isMuted());
      duck = ease(duck, !on || masterMuted || document.hidden || video() ? 0 : called() ? SETTINGS.duck : 1, dt, .3, .85);
      voice = ease(voice, speaking() ? SETTINGS.voiceDuck : 1, dt, .15, .6);
      intensity = ease(intensity, decks[cur].kind === 'boss' ? 1 : 0, dt, SETTINGS.bossIn, SETTINGS.bossIn);
      decks.forEach((d, i) => {
        if (!d.track) { d.el.volume = 0; return; }
        const wanted = i === cur, step = dt / Math.max(.05, d.secs);
        d.fade = Math.max(0, Math.min(1, d.fade + (wanted ? step : -step)));
        if (!wanted && d.fade <= 0) { drop(d); d.el.volume = 0; return; }
        const left = Number.isFinite(d.el.duration) && !d.el.loop ? d.el.duration - d.el.currentTime : 99;
        const loud = d.kind === 'boss' ? SETTINGS.volume * SETTINGS.bossGain * voice
          : (d.kind === 'doom' || d.kind === 'demon') ? SETTINGS.volume * SETTINGS.doomGain * voice
          : d.kind === 'drop' ? SETTINGS.volume * SETTINGS.dropGain * voice
          : d.kind === 'blackout' ? SETTINGS.volume * .95 : SETTINGS.volume;
        const wantRate = d.kind === 'demon' ? .86 : d.kind === 'blackout' ? .90 : 1.0;
        try {
          if ('preservesPitch' in d.el) d.el.preservesPitch = wantRate === 1.0;
          if (Math.abs((d.el.playbackRate || 1) - wantRate) > .01) d.el.playbackRate = wantRate;
        } catch (e) { /* rate optional */ }
        // sin: equal power through a crossfade, so the middle of it doesn't sag
        d.el.volume = Math.max(0, Math.min(1, loud * Math.sin(d.fade * Math.PI / 2) * duck * Math.max(0, Math.min(1, left / SETTINGS.fade))));
        d.el.muted = masterMuted;   // both decks: sound.js's mute only reaches `audio`, the current one
        if (!on && duck < .02) { if (!d.el.paused) d.el.pause(); }
        else if (on && d.el.paused && !d.el.ended) play(d);
      });
    }
    setTimeout(tick, 100);   // a timer, not the frame loop: it keeps fading when the game is paused
  }
  tick();
  function set(v) {
    read(v === true ? 'on' : v === false ? 'off' : v);
    try { localStorage.setItem(KEY, on ? String(SETTINGS.volume) : 'off'); } catch (e) { /* storage blocked */ }
    if (on) start();
  }
  return {SETTINGS, set, zoneAt, get audio() { return decks[cur].el; }, get decks() { return decks; },
    get on() { return on; }, get started() { return started; }, get dead() { return dead(); },
    get track() { return decks[cur].track; }, get zone() { return zone; }, get fighting() { return boss; }, get inDoom() { return doom; }, get skydive() { return skydive; },
    get level() { return decks[cur].el.volume; }, get intensity() { return intensity; }};
}());
