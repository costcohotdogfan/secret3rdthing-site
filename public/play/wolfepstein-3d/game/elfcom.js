// elfcom.js — the Elfcom (Metal Gear's Codec) and the cutscene player.
//
// The words live in Luke's files: Dialogue.contacts and Dialogue.calls in
// dialogue.js, Cutscenes.scenes in cutscenes.js. This file only plays them.
// engine.js tells it what happened (floor start, first Evidence, a trigger
// zone, floor clear) and draws whatever this file has on screen.
//
// A line is ['who', 'text'] or ['who', 'text', 'vo']. vo is a path, or a
// clip name like 'cs02_01_jellybeans', which plays
// assets/audio/vo/cs02_01_jellybeans_a.mp3 (the take is Cutscenes.take).
// Cutscene beats are lines or objects:
//   { focus: 'yachtmaster' }       camera eases to a guard id, 'santa' or [x, y]
//   { heading: 'THE DECK' }        small scene label in the letterbox
//   { card: 'THE YACHTMASTER', hold: 1.5 }   gold name card
//   { image: 'assets/stills/x.png', hold: 4 } a still with a slow push in
//   { video: 'assets/video/x.mp4' }          a clip, any key skips
//   { wait: 1 }                    a beat of silence
//
// C opens the dial: Left/Right tune, Space calls, Esc leaves. During a call
// or cutscene Space finishes the line or moves on, Esc hangs up / skips.
// Esc during an opening call (when: 'newgame' or 'start') skips it and every
// other opening call queued for this floor.
//
// Testing: index.html?skip (or #skip, which works from file://) suppresses
// automatic calls and cutscenes so playtests enter and stay in gameplay.
//
// Live calls (task 236, Jamie 2026-11-18: "the game is not stopping"): a
// call plays in a corner panel over the game while Santa keeps moving. The
// caller's sprite, name and line; VO as before; lines advance on their own
// and no key is eaten (C skips a line). Cutscenes, the C dial and a call with
// hold: true in dialogue.js still take the screen. #elfcom=full in the
// address plays every call the old full-screen way. #elfcom=off hides live panels.
//
// Task 238: the panel keeps clear of the HUD (the page says what is where:
// host.liveAvoid) and of Santa in the middle of the screen; a line too long
// for it pages (at most LIVE_PAGE lines on screen, fewer if that's all the
// room under the HUD; C turns the page); one portrait slot for the whole call,
// so the text stays put between speakers. A page with VO stays up until the
// voice gets to its end. The page can hold a live call under a card of its
// own (Elfcom.hold): it waits there, voice and all, and carries on after.
//
// Task 240: the speaker's talk clip or sprite stays up for the whole of a
// line while it's being said (speaking), and the idle one once it is; the
// 3.5-a-second mouth flap is for the drawn face only. Fed to the sprites, it
// cut Luke's talk and idle videos in and out of each other ("zooms in and
// out"); their framing now matches too (assets/elfcom/sprites/README.md).

const Elfcom = (function () {
  'use strict';

  const TYPE_SPEED = 42;          // characters a second when there's no VO
  // ASSET_BASE: '../' for a page in a subfolder (port3d/index.html sets window.WE_ASSET_BASE).
  const ASSET_BASE = window.WE_ASSET_BASE || '';
  const asset = (path) => (path && /^assets\//.test(path) ? ASSET_BASE + path : path);
  const VO_DIR = ASSET_BASE + 'assets/audio/vo/';
  const PORTRAIT_DIR = ASSET_BASE + 'assets/portraits/';
  const CONNECT_TIME = 0.55;      // static before the caller's face comes up
  const AFTER_VO = 0.45;          // pause after a clip ends before the next line
  const AFTER_VO_INTERRUPT = 0.02;  // tight handoff when a line breaks off on an em-dash ("Proceed with—")
  // Playtest (Luke, 2026-12-09): Elfcom dialogue sat ~20 dB over stealth music and ~10 dB over Doom/Boss music.
  // Pull dialogue down ~8 dB so it balances cleanly with music & SFX; override via #elfcomvol=0..1 or Elfcom.setVoVolume(v).
  const VO_VOL_DEFAULT = 0.42;
  const VO_VOL_SCENE_RATIO = 1.05;  // non-earpiece cutscene lines lack the radio presence boost
  let voVol = VO_VOL_DEFAULT;
  (function () {
    const m = /[?&#]elfcomvol=([0-9]*\.?[0-9]+)/i.exec(location.search + location.hash);
    if (m) { const v = parseFloat(m[1]); if (Number.isFinite(v)) voVol = Math.max(0, Math.min(1, v)); }
  })();
  // Playtest 7 (the 12-minute lock): a line's voice is watched (voiceWatch). If it is paused by anyone but this file,
  // never starts, stops moving, or runs on past its own length, the line gives the voice up and carries on typed, as a
  // line with no VO does. Seconds:
  const VO_PAUSE_GRACE = 0.35;    // paused from outside for this long (not our own hold, not its natural end)
  const VO_START = 6;             // no sound out of it this long after it was asked to play (a slow fetch gets this much)
  const VO_STALL = 4;             // its playhead stopped mid-line for this long
  const VO_OVERRUN = 3;           // still not ended this long past its own length
  const VO_LOST_HOLD = 1.5;       // a full-screen line that lost its voice stays up at least this long once typed...
  const VO_LOST_PER_CHAR = 0.04;  // ...and this much a character, then moves on by itself as it would have with VO
  const SCENE_SKIP_GUARD = 0.15;
  const CAM_EASE = 2.5;
  const PW = 40, PH = 48;         // portrait pixel size
  const CLIP_DIR = ASSET_BASE + 'assets/elfcom/';
  const TALK_HOLD = 0.15;         // seconds a talk clip stays up after the line is said
  const OPENING = new Set(['newgame', 'start']);   // the calls Esc can skip all of
  const SEEN_KEY = 'wolfepstein.openingSeen';       // localStorage: watched the opening once

  // The live receiver sits above the gameplay prompts.
  const LIVE = !/[?&#]elfcom=full\b/.test(location.search + location.hash);
  const LIVE_CORNER = 'bl';
  let hidden = /[?&#]elfcom=off\b/.test(location.search + location.hash);
  // Wave 3 (Jamie 2026-11-23, "these voices are too slow"): text-only live lines type and turn faster. Lines with VO are untouched.
  const LIVE_TYPE_SPEED = 54;      // characters a second for a live line with no VO
  const LIVE_HOLD = 1.3;           // seconds a typed line (no VO) stays up once it has all appeared...
  const LIVE_HOLD_MAX = 1.8;       // ...up to this, growing with the line's length (liveDwell)
  const LIVE_PER_CHAR = 0.02;      // a long line's earlier pages stay up this much per character while they are read
  const liveDwell = (n) => Math.min(LIVE_HOLD_MAX, LIVE_HOLD + n * 0.005);
  const LIVE_FADE = 0.25;          // seconds the panel takes to come up
  const LIVE_PAGE = 4;             // task 238: most lines of text on screen at once; a longer line pages (row 230: the briefing)
  const LIVE_SPAN = 0.30;          // task 238: the panel stays in this much of the screen's width, clear of Santa in the middle
  const SPRITE_DIR = ASSET_BASE + 'assets/elfcom/sprites/';   // Luke's live-call sprites (README there)
  const SPRITE_FPS = 8;

  // ?skip or #skip in the address: no automatic calls or cutscenes.
  const SKIP = /[?&#]skip\b/.test(location.search + location.hash);
  let openingSeen = false;
  try { openingSeen = localStorage.getItem(SEEN_KEY) === '1'; } catch (e) { /* storage blocked */ }

  let host = null;
  let played = new Set();
  let queue = [];
  let current = null;   // { kind: 'call'|'scene', id, beats, i, beat, contact, connect, cardSeen, camFocus, fromDial }
  let dial = null;      // { index, t }
  let ringing = null;   // an incoming call waiting for C
  let ringTimer = 0;
  let floorId = null;
  let camera = null;
  let time = 0;
  let videoEl = null;
  let held = false;     // task 238 (review): the host has a card of its own up; a live call waits under it (Elfcom.hold)
  let preloaded = null; // next beat's preloaded Audio ({ url, el }) for tight VO handoffs
  const problems = [];

  const D = () => (typeof Dialogue !== 'undefined' ? Dialogue : {});
  const S = () => (typeof Cutscenes !== 'undefined' ? Cutscenes : {});
  const contacts = () => D().contacts || {};
  const contactList = () => Object.keys(contacts());

  function nameOf(who) {
    const c = contacts()[who] || (D().speakers || {})[who];
    return (c && c.name) || String(who).replace(/_/g, ' ').toUpperCase();
  }
  const onEarpiece = (who) => !!contacts()[who];

  function voSrc(vo) {
    if (!vo) return null;
    if (vo.includes('/') || vo.includes('.')) return vo;
    return VO_DIR + vo + '_' + (S().take || 'a') + '.mp3';
  }

  // Lines as arrays, beats as objects; both come out as beat objects.
  function beatsOf(list) {
    return (list || []).map((b) => (Array.isArray(b)
      ? { line: true, who: b[0], text: b[1] || '', vo: b[2], ...(b[3] && typeof b[3] === 'object' ? b[3] : {}) }
      : b));
  }
  function afterPause(src) {
    if (src && typeof src.after === 'number' && isFinite(src.after)) return Math.max(0, src.after);
    if (src && typeof src.text === 'string' && /[\u2014—]\s*$/.test(src.text)) return AFTER_VO_INTERRUPT;
    return AFTER_VO;
  }
  function clearPreload() {
    if (!preloaded) return;
    try { preloaded.el.pause(); preloaded.el.removeAttribute('src'); preloaded.el.load(); } catch (e) { /* gone */ }
    preloaded = null;
  }
  function preloadNext() {
    if (!current || !current.beats) return;
    const nxt = current.beats[current.i + 1];
    const url = nxt && nxt.line && nxt.vo ? voSrc(nxt.vo) : null;
    if (!url) { clearPreload(); return; }
    if (preloaded && preloaded.url === url) return;
    clearPreload();
    try {
      const el = new Audio();
      if (typeof location !== 'undefined' && location.protocol !== 'file:') el.crossOrigin = 'anonymous';
      el.preload = 'auto';
      el.src = url;
      el.load();
      preloaded = { url, el };
    } catch (e) { preloaded = null; }
  }

  // ------------------------------------------------------------------ sound

  let actx = null;
  function audio() {
    try {
      if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)();
      if (actx.state === 'suspended') actx.resume();
    } catch (e) { actx = null; }
    return actx;
  }
  function beep(freq, dur, type, vol, delay, slide) {
    if (window.WE && WE.sfx && WE.sfx.muted) return;
    const a = audio();
    if (!a) return;
    const t0 = a.currentTime + (delay || 0);
    const o = a.createOscillator(), g = a.createGain();
    o.type = type || 'square';
    o.frequency.setValueAtTime(freq, t0);
    if (slide) o.frequency.linearRampToValueAtTime(freq + slide, t0 + dur);
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(a.destination);
    o.start(t0);
    o.stop(t0 + dur + 0.02);
  }
  // Playtest 8 (14:10, Jamie: "The beeps are bad, sounds like an alarm clock"): the incoming-call ring was a 1500 Hz
  // square pip-pip every 1.4 s, and the connect chirp 1200/1800 Hz: a bedside alarm. Now a ship's comms pulse: two
  // detuned saws and a sub an octave down, swept up a fourth through a resonant lowpass that opens and shuts with it.
  // Warm, low-mid, nothing above about 1.2 kHz. pulse(from, to, dur, vol, delay): Hz at the start and top of the sweep.
  function pulse(from, to, dur, vol, delay) {
    if (window.WE && WE.sfx && WE.sfx.muted) return;
    const a = audio();
    if (!a || typeof a.createBiquadFilter !== 'function') return;
    const t0 = a.currentTime + (delay || 0), t1 = t0 + dur;
    const lp = a.createBiquadFilter(), g = a.createGain();
    lp.type = 'lowpass'; lp.Q.value = 5;
    lp.frequency.setValueAtTime(320, t0);
    lp.frequency.linearRampToValueAtTime(1150, t0 + dur * 0.45);
    lp.frequency.linearRampToValueAtTime(380, t1);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + Math.min(0.04, dur * 0.25));
    g.gain.setValueAtTime(vol, t0 + dur * 0.6);
    g.gain.exponentialRampToValueAtTime(0.0001, t1);
    lp.connect(g).connect(a.destination);
    for (const [type, k, level] of [['sawtooth', 1, 0.45], ['sawtooth', 1.011, 0.45], ['sine', 0.5, 0.8]]) {
      const o = a.createOscillator(), og = a.createGain();
      o.type = type;
      o.frequency.setValueAtTime(from * k, t0);
      o.frequency.exponentialRampToValueAtTime(to * k, t0 + dur * 0.55);
      og.gain.value = level;
      o.connect(og).connect(lp);
      o.start(t0);
      o.stop(t1 + 0.03);
    }
  }
  const sfx = {
    chirp() { pulse(196, 262, 0.13, 0.05, 0); pulse(262, 330, 0.16, 0.045, 0.12); },   // the line opens: up a step
    ring() { pulse(147, 196, 0.22, 0.055, 0); pulse(147, 196, 0.22, 0.05, 0.3); },     // incoming: a low double pulse
    blip() { beep(700 + Math.random() * 200, 0.025, 'square', 0.02, 0); },
    tune() { beep(400, 0.04, 'triangle', 0.05, 0, 200); },
    hang() { pulse(247, 165, 0.18, 0.045, 0); },                                         // the line drops: down a fifth
  };

  // -------------------------------------------------------------- portraits
  //
  // Calls and cutscenes play Luke's animated clips (CLIPS, below) where they
  // exist. Otherwise drawn in code until Luke's art lands: drop
  // assets/portraits/<who>.png (any size, roughly 5:6) and it's used instead,
  // tinted green on the Elfcom. The save screen always uses these stills.

  const pngs = {};
  function png(who) {
    if (!(who in pngs)) {
      pngs[who] = null;
      const img = new Image();
      img.onload = () => { pngs[who] = img; };
      img.src = PORTRAIT_DIR + who + '.png';
    }
    return pngs[who];
  }

  function hexRgb(h) {
    const n = parseInt(h.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  // Green CRT: keep the brightness, lose the colour.
  function crt(h) {
    const [r, g, b] = hexRgb(h);
    const l = (0.3 * r + 0.59 * g + 0.11 * b) / 255;
    return 'rgb(' + Math.round(20 + 60 * l) + ',' + Math.round(40 + 215 * l) + ',' + Math.round(30 + 80 * l) + ')';
  }

  const PAINTERS = {
    santa(r, o) {
      r('#a8121f', 0, 40, 40, 8);                      // coat
      r('#f2f2f2', 0, 40, 6, 8); r('#f2f2f2', 34, 40, 6, 8);
      r('#c0182a', 9, 4, 22, 9); r('#c0182a', 27, 2, 8, 6);   // hat
      r('#ffffff', 33, 1, 5, 5);                       // bobble
      r('#f2f2f2', 7, 12, 26, 4);                      // trim
      r('#f0c09a', 11, 16, 18, 12);                    // face
      r('#ffffff', 12, 17, 6, 2); r('#ffffff', 22, 17, 6, 2);   // brows
      if (o.blink) { r('#c89878', 14, 21, 3, 1); r('#c89878', 23, 21, 3, 1); }
      else { r('#2a1a10', 14, 20, 3, 2); r('#2a1a10', 23, 20, 3, 2); }
      r('#e89a8a', 12, 23, 3, 2); r('#e89a8a', 25, 23, 3, 2);  // cheeks
      r('#e08870', 18, 22, 4, 4);                      // nose
      r('#eeeeee', 9, 25, 22, 13); r('#eeeeee', 11, 38, 18, 4); r('#eeeeee', 14, 42, 12, 3);   // beard
      r('#d0d0d0', 10, 35, 20, 1);
      r('#ffffff', 13, 26, 14, 3);                     // moustache
      if (o.mouth) r('#3a1010', 17, 29, 6, 3); else r('#7a3a30', 17, 30, 6, 1);
    },
    mistletoe(r, o) {
      r('#2f5a2a', 4, 37, 32, 11);                     // fatigues
      r('#244a20', 13, 34, 14, 4);
      r('#d4af37', 8, 41, 4, 2); r('#d4af37', 28, 41, 4, 2);
      r('#e2b48c', 4, 15, 3, 4); r('#e2b48c', 33, 15, 3, 4);  // ear tips
      r('#e2b48c', 6, 18, 5, 6); r('#e2b48c', 29, 18, 5, 6);  // ears
      r('#e2b48c', 10, 12, 20, 21);                    // head
      r('#e8e8e8', 10, 9, 20, 5); r('#e8e8e8', 9, 11, 2, 6); r('#e8e8e8', 29, 11, 2, 6);   // buzz cut
      r('#b89878', 11, 27, 18, 5);                     // stubble
      r('#111111', 10, 16, 20, 1);                     // patch strap
      r('#111111', 13, 18, 6, 5);                      // eyepatch
      r('#bbbbbb', 21, 17, 7, 2);                      // brow
      if (o.blink) r('#a07858', 23, 20, 3, 1); else r('#1a1a1a', 23, 19, 3, 2);
      r('#c99470', 19, 22, 3, 4);                      // nose
      if (o.mouth) r('#300000', 15, 28, 8, 3); else r('#5a2a20', 15, 29, 8, 1);
      for (let i = 0; i < 5; i++) r(i % 2 ? '#ffffff' : '#d01020', 23 + i * 2, 29, 2, 2);   // candy cane
      r('#d01020', 32, 26, 2, 3); r('#ffffff', 32, 25, 2, 1); r('#d01020', 30, 24, 2, 2);
    },
    jellybeans(r, o) {
      r('#5a3d8a', 2, 36, 36, 12);                     // hoodie
      r('#5a3d8a', 6, 6, 28, 31);                      // hood
      r('#46306e', 8, 9, 24, 3);
      r('#efc8a0', 4, 14, 3, 6); r('#efc8a0', 33, 14, 3, 6);   // ears through the hood
      r('#efc8a0', 11, 13, 18, 20);                    // face
      r('#7a4a2a', 11, 12, 18, 4); r('#7a4a2a', 11, 16, 3, 2);   // fringe
      if (o.blink) { r('#c8a080', 14, 21, 3, 1); r('#c8a080', 23, 21, 3, 1); }
      else { r('#2a1a10', 14, 20, 3, 2); r('#2a1a10', 23, 20, 3, 2); }
      r('#a8889a', 13, 22, 5, 2); r('#a8889a', 22, 22, 5, 2);   // dark circles
      r('#d8a888', 19, 23, 2, 3);
      if (o.mouth) r('#3a1010', 17, 27, 6, 3); else r('#8a5040', 17, 28, 6, 1);
      r('#eeeeee', 15, 37, 1, 6); r('#eeeeee', 24, 37, 1, 6);   // drawstrings
      r('#f4f4f4', 26, 38, 9, 9); r('#f4f4f4', 35, 40, 2, 4);   // NOTHING MATTERS mug
      r('#333333', 27, 40, 7, 1); r('#333333', 27, 42, 5, 1);
    },
    mrs_claus(r, o) {
      r('#b0202c', 4, 36, 32, 12);                     // dress
      r('#f4f4f4', 12, 34, 16, 4);                     // collar
      r('#cfcfd6', 15, 3, 10, 6);                      // bun
      r('#cfcfd6', 9, 8, 22, 9); r('#cfcfd6', 8, 14, 4, 13); r('#cfcfd6', 28, 14, 4, 13);
      r('#f2c8a8', 12, 14, 16, 19);                    // face
      r('#cfcfd6', 12, 13, 16, 3);
      r('#888888', 13, 19, 6, 4); r('#888888', 21, 19, 6, 4); r('#888888', 19, 20, 2, 1);   // glasses
      r('#dfe8ef', 14, 20, 4, 2); r('#dfe8ef', 22, 20, 4, 2);
      if (!o.blink) { r('#2a1a10', 15, 20, 2, 2); r('#2a1a10', 23, 20, 2, 2); }
      r('#d4af37', 12, 23, 1, 11); r('#d4af37', 27, 23, 1, 11);   // glasses chain
      r('#eaa0a0', 13, 25, 3, 2); r('#eaa0a0', 24, 25, 3, 2);
      if (o.mouth) r('#5a1818', 17, 28, 6, 3); else r('#a04040', 17, 29, 6, 1);
      r('#cccccc', 3, 44, 12, 1); r('#cccccc', 6, 41, 1, 7);    // knitting needles
      r('#3a8a3a', 29, 40, 7, 6); r('#2a6a2a', 30, 42, 5, 1);   // yarn
    },
    yachtmaster(r, o) {
      r('#f2efe6', 2, 36, 36, 12);                     // white dinner jacket
      r('#d8d4c8', 12, 36, 4, 12); r('#d8d4c8', 24, 36, 4, 12);
      r('#ffffff', 16, 36, 8, 12);
      r('#111111', 17, 36, 6, 3);                      // bow tie
      r('#d9a07a', 11, 14, 18, 20);                    // face
      r('#2a1e14', 10, 14, 2, 8); r('#2a1e14', 28, 14, 2, 8);   // slicked sides
      r('#f6f6f6', 8, 4, 24, 8);                       // captain's hat
      r('#1a1a1a', 8, 12, 24, 3);
      r('#d4af37', 18, 6, 4, 4);
      r('#2a1e14', 13, 18, 5, 1); r('#2a1e14', 22, 17, 5, 1);   // one brow raised
      if (o.blink) { r('#b88060', 14, 21, 3, 1); r('#b88060', 23, 21, 3, 1); }
      else { r('#1a1a1a', 14, 20, 3, 2); r('#1a1a1a', 23, 20, 3, 2); }
      r('#d4af37', 22, 19, 5, 1); r('#d4af37', 22, 23, 5, 1); r('#d4af37', 22, 19, 1, 5); r('#d4af37', 26, 19, 1, 5);   // monocle
      r('#d4af37', 27, 23, 1, 12);
      r('#c08a64', 19, 22, 3, 4);
      r('#2a1e14', 15, 27, 10, 1);                     // pencil moustache
      if (o.mouth) r('#3a1010', 17, 29, 6, 3); else r('#7a3a30', 18, 30, 6, 1);
    },
  };
  function genericPainter(r, o) {
    r('#555555', 4, 36, 32, 12);
    r('#777777', 11, 10, 18, 24);
    if (!o.blink) { r('#222222', 14, 20, 3, 2); r('#222222', 23, 20, 3, 2); }
    if (o.mouth) r('#222222', 17, 28, 6, 3); else r('#333333', 17, 29, 6, 1);
  }

  const portraitCache = new Map();
  function portrait(who, mouth, blink, green) {
    const key = who + (mouth ? 1 : 0) + (blink ? 1 : 0) + (green ? 1 : 0);
    let c = portraitCache.get(key);
    if (c) return c;
    c = document.createElement('canvas');
    c.width = PW;
    c.height = PH;
    const g = c.getContext('2d');
    const r = (col, x, y, w, h) => { g.fillStyle = green ? crt(col) : col; g.fillRect(x, y, w, h); };
    (PAINTERS[who] || genericPainter)(r, { mouth, blink });
    portraitCache.set(key, c);
    return c;
  }

  // Luke's PNG, tinted for the CRT when it needs to be.
  const tinted = new Map();
  function pngFor(who, green) {
    const img = png(who);
    if (!img || !green) return img;
    let c = tinted.get(who);
    if (c) return c;
    c = document.createElement('canvas');
    c.width = img.naturalWidth;
    c.height = img.naturalHeight;
    const g = c.getContext('2d');
    g.drawImage(img, 0, 0);
    g.globalCompositeOperation = 'color';
    g.fillStyle = '#30ff60';
    g.fillRect(0, 0, c.width, c.height);
    g.globalCompositeOperation = 'destination-in';
    g.drawImage(img, 0, 0);
    tinted.set(who, c);
    return c;
  }

  const noise = document.createElement('canvas');
  noise.width = PW;
  noise.height = PH;
  function drawStatic(ctx, x, y, w, h) {
    const g = noise.getContext('2d');
    const img = g.createImageData(PW, PH);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = Math.random() * 160;
      img.data[i] = v * 0.3; img.data[i + 1] = v; img.data[i + 2] = v * 0.4; img.data[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    ctx.drawImage(noise, x, y, w, h);
  }

  // Luke's animated portraits (assets/elfcom/README.md): a looping talk and
  // listen clip per caller, drawn behind frame.png. [talk, listen] is how
  // many variants each has; one of each is picked at random per call.
  // Anyone not listed here (the Yachtmaster) keeps the drawn face.
  const CLIPS = { santa: [1, 2], mistletoe: [1, 1], jellybeans: [2, 2], mrs_claus: [1, 2] };
  const FRAME_W = 896, FRAME_H = 1344;                       // frame.png
  const WIN_X = 118, WIN_Y = 160, WIN_W = 656, WIN_H = 1010; // its see-through window

  let clips = {};   // who -> { talk, listen, failed, talkUntil }
  let bezel = null;

  function makeClip(src, c) {
    const v = document.createElement('video');
    v.muted = true;
    v.loop = true;
    v.playsInline = true;
    v.preload = 'auto';
    v.addEventListener('error', () => {
      if (c.gone) return;
      c.failed = true;
      problems.push('Elfcom clip will not play: ' + src + ' (needs H.264)');
    });
    v.src = src;
    v.play().catch(() => { /* still draws its first frame */ });
    return v;
  }

  // The caller's clips, started on first ask; null means draw the face instead.
  function clipFor(who) {
    if (!CLIPS[who]) return null;
    let c = clips[who];
    if (!c) {
      if (!bezel) { bezel = new Image(); bezel.src = ASSET_BASE + 'assets/elfcom/frame.png'; }   // task 238: loads with the clips, not on the first frame drawn
      const pick = (n) => 1 + Math.floor(Math.random() * n);
      c = clips[who] = { failed: false, gone: false, talkUntil: -1 };
      c.talk = makeClip(CLIP_DIR + who + '_talk_' + pick(CLIPS[who][0]) + '.mp4', c);
      c.listen = makeClip(CLIP_DIR + who + '_listen_' + pick(CLIPS[who][1]) + '.mp4', c);
    }
    return c.failed ? null : c;
  }

  function stopClips() {
    for (const c of Object.values(clips)) {
      c.gone = true;
      for (const v of [c.talk, c.listen]) { v.pause(); v.removeAttribute('src'); v.load(); }
    }
    clips = {};
  }

  const tint = document.createElement('canvas');
  function drawClip(ctx, c, x, y, w, h, opts) {
    if (opts.talk || opts.mouth) c.talkUntil = time + TALK_HOLD;   // talk: steady (task 240); mouth: an older caller's flap, which the hold bridges
    let v = time < c.talkUntil ? c.talk : c.listen;
    if (v.readyState < 2) v = v === c.talk ? c.listen : c.talk;
    if (v.readyState < 2) return drawStatic(ctx, x, y, w, h);
    if (!bezel) { bezel = new Image(); bezel.src = ASSET_BASE + 'assets/elfcom/frame.png'; }
    // The bezel is 2:3 and the slot 5:6: fit it to the slot, centred.
    const s = Math.min(w / FRAME_W, h / FRAME_H);
    const bx = x + (w - FRAME_W * s) / 2, by = y + (h - FRAME_H * s) / 2;
    const wx = bx + WIN_X * s, wy = by + WIN_Y * s, ww = WIN_W * s, wh = WIN_H * s;
    ctx.imageSmoothingEnabled = true;
    if (opts.green) {
      tint.width = Math.max(1, Math.round(ww));
      tint.height = Math.max(1, Math.round(wh));
      const g = tint.getContext('2d');
      g.drawImage(v, 0, 0, tint.width, tint.height);
      g.globalCompositeOperation = 'color';
      g.fillStyle = '#30ff60';
      g.fillRect(0, 0, tint.width, tint.height);
      ctx.drawImage(tint, wx, wy, ww, wh);
    } else ctx.drawImage(v, wx, wy, ww, wh);
    if (bezel.complete && bezel.naturalWidth) ctx.drawImage(bezel, bx, by, FRAME_W * s, FRAME_H * s);
  }

  // opts: green (Elfcom tint), dim, live (play the clips if there are any), talk (task 240: steady while the line is
  // being said, speaking() below; it picks the talk clip), mouth (the drawn face's mouth open; left out, it flaps
  // while talk is on: the flap is for the drawn face and a still PNG's bob only, never a clip or a sprite).
  function drawPortrait(ctx, who, x, y, w, h, opts) {
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    if (opts.dim) ctx.globalAlpha = 0.5;
    const c = opts.live && clipFor(who);
    if (c) { drawClip(ctx, c, x, y, w, h, opts); ctx.restore(); return; }
    const mouth = opts.mouth !== undefined ? !!opts.mouth : !!opts.talk && flap();
    const img = pngFor(who, opts.green);
    if (img) {
      ctx.imageSmoothingEnabled = true;
      const bob = mouth ? h * 0.01 : 0;
      ctx.drawImage(img, x, y - bob, w, h);
    } else {
      const blink = (time + who.length * 0.7) % 3.7 < 0.12;
      ctx.drawImage(portrait(who, mouth, blink, opts.green), x, y, w, h);
    }
    ctx.restore();
  }

  // ------------------------------------------------------- live sprites
  //
  // Luke's art for the corner panel, assets/elfcom/sprites/<who>.png (one
  // frame) or <who>_talk.png and <who>_idle.png (a horizontal strip of square
  // frames, as many as fit; played at SPRITE_FPS). Missing files fall back to
  // the animated clips, then to the drawn face.

  const sprites = {};
  function spriteImg(name) {
    const img = new Image();
    img.onerror = () => { img.failed = true; };
    img.src = SPRITE_DIR + name + '.png';
    return img;
  }
  // A looping silent video sprite (Luke's placeholder devices, 2026-11-18): <who>_talk.mp4 / <who>_idle.mp4.
  function spriteVid(name) {
    const v = document.createElement('video');
    v.muted = true; v.loop = true; v.playsInline = true; v.preload = 'auto';
    v.addEventListener('error', () => { v.failed = true; });
    v.src = SPRITE_DIR + name + '.mp4';
    v.play().catch(() => { /* draws its first frame once it can */ });
    return v;
  }
  function spriteFor(who) {
    if (!sprites[who]) {
      sprites[who] = { single: spriteImg(who), talk: spriteImg(who + '_talk'), idle: spriteImg(who + '_idle'),
        talkV: spriteVid(who + '_talk'), idleV: spriteVid(who + '_idle') };
    }
    return sprites[who];
  }
  const spriteOk = (img) => !!(img && !img.failed && img.complete && img.naturalWidth > 0);
  const vidOk = (v) => !!(v && !v.failed && v.readyState >= 2 && v.videoWidth > 0);
  function spriteVids(run) {
    for (const s of Object.values(sprites)) for (const v of [s.talkV, s.idleV]) {
      if (v.failed) continue;
      if (run) v.play().catch(() => { /* not yet */ }); else v.pause();
    }
  }
  // Width over height of what will be drawn for `who` (video sprites keep their own shape; strips are square).
  // With no sprite: the old clip in its bezel, frame.png's 2:3 (task 238: it was letterboxed in a 5:6 box), else the drawn face's 5:6.
  function spriteAspect(who) {
    const s = spriteFor(who);
    if (spriteOk(s.talk) || spriteOk(s.idle) || spriteOk(s.single)) return spriteOk(s.single) && !spriteOk(s.talk) && !spriteOk(s.idle) ? s.single.naturalWidth / s.single.naturalHeight : 1;
    const v = vidOk(s.talkV) ? s.talkV : vidOk(s.idleV) ? s.idleV : null;
    if (v) return v.videoWidth / v.videoHeight;
    return CLIPS[who] && !(clips[who] && clips[who].failed) ? FRAME_W / FRAME_H : PW / PH;
  }
  // What was drawn: 'talk', 'idle' or 'still' (one frame), or null when there's no sprite. talk: speaking() (task 240),
  // steady for the whole line, so the talk strip or video stays up while it's said and the idle one comes back once it
  // is (the mouth's flap cut between them 3.5 times a second).
  function drawSprite(ctx, who, x, y, w, h, talk) {
    const s = spriteFor(who);
    const strip = talk && spriteOk(s.talk) ? s.talk : spriteOk(s.idle) ? s.idle : spriteOk(s.talk) ? s.talk : null;
    ctx.imageSmoothingEnabled = false;
    if (strip) {
      const fh = strip.naturalHeight, n = Math.max(1, Math.floor(strip.naturalWidth / fh));
      const f = Math.floor(time * SPRITE_FPS) % n;
      ctx.drawImage(strip, f * fh, 0, fh, fh, x, y, w, h);
      return strip === s.talk ? 'talk' : 'idle';
    }
    if (spriteOk(s.single)) { ctx.drawImage(s.single, x, y, w, h); return 'still'; }
    const v = talk && vidOk(s.talkV) ? s.talkV : vidOk(s.idleV) ? s.idleV : vidOk(s.talkV) ? s.talkV : null;
    if (v) { ctx.imageSmoothingEnabled = true; ctx.drawImage(v, x, y, w, h); return v === s.talkV ? 'talk' : 'idle'; }
    return null;
  }

  // ------------------------------------------------------------ what plays

  const keyOf = (kind, item, i) => kind + ':' + (item.id || i);
  // Plays over the game (task 236) rather than taking the screen.
  const isLive = (kind, item) => LIVE && kind === 'call' && !item.hold;

  function items() {
    const out = [];
    const sc = S().scenes || {};
    for (const id of Object.keys(sc)) out.push({ kind: 'scene', item: { id, ...sc[id] } });
    (D().calls || []).forEach((c, i) => out.push({ kind: 'call', item: { id: c.id || 'call' + i, ...c } }));
    return out;
  }

  function matches(item, when, arg) {
    if (item.off) return false;   // switched off, with the reason in the data
    if (item.floor && item.floor !== floorId) return false;
    if (item.when !== when) return false;
    if (when === 'trigger' && item.trigger !== arg) return false;
    if (when === 'flag' && item.flag !== arg) return false;
    return true;
  }

  // Something happened in the game; queue whatever was written for it.
  // Returns how many calls and scenes this event started (queued, or set ringing): 0 when it had none left to play.
  // (Playtest 7: port3d/play.js holds Santa's own quip back for the first-shot call only when there is one coming.)
  const KEEP_ON_MOVE = new Set(['first_shot', 'shrine_defiled', 'mast_cut']);
  function event(when, arg) {
    const before = queue.length;
    let newLive = false, started = 0, newLiveId = null;
    for (const it of items()) {
      const key = keyOf(it.kind, it.item);
      if (played.has(key) || !matches(it.item, when, arg)) continue;
      played.add(key);
      if (SKIP) continue;   // testing: triggers must not interrupt play, including the spawn-room lessons
      started++;
      if (it.kind === 'call' && it.item.ring) { ringing = it.item; ringTimer = 0; }
      else {
        queue.push(it);
        if ((when === 'trigger' || when === 'flag') && isLive(it.kind, it.item)) {
          newLive = true;
          if (!newLiveId) newLiveId = it.item.id;
        }
      }
    }
    // Santa has moved into a new room/zone: drop ALL stale queued live calls from earlier rooms so
    // Mistletoe and Jellybeans talk about where he is now instead of lagging two rooms behind.
    if (newLive) {
      queue = queue.filter((q, i) => i >= before || !isLive(q.kind, q.item) || OPENING.has(q.item.when));
      // If a stale live room call is still playing after Santa moved into another room, hand off cleanly.
      if (current && current.live && current.kind === 'call' && !current.opening && !current.fromDial &&
          current.id !== newLiveId && !KEEP_ON_MOVE.has(current.id) &&
          (current.t >= 1.5 || /^op_/.test(current.id))) {
        finish();
      }
    }
    return started;
  }

  function pickVariant(item) {
    if (!item || !Array.isArray(item.alternates) || !item.alternates.length) return item;
    const altKey = 'wolfepstein.alt.' + (item.id || 'call');
    let idx = 0;
    try {
      const raw = parseInt(localStorage.getItem(altKey) || '0', 10);
      if (Number.isFinite(raw) && raw >= 0) idx = raw;
      localStorage.setItem(altKey, String((idx + 1) % item.alternates.length));
    } catch (e) { /* storage blocked */ }
    const v = item.alternates[idx % item.alternates.length];
    return v ? { ...item, who: v.who || item.who, lines: v.lines || item.lines } : item;
  }

  function begin(kind, item, fromDial) {
    const resolved = kind === 'call' ? pickVariant(item) : item;
    const beats = beatsOf(kind === 'scene' ? resolved.beats : resolved.lines);
    const firstOther = beats.find((b) => b.line && b.who !== 'santa');
    current = {
      kind, id: resolved.id, beats, i: -1, beat: null, fromDial: !!fromDial,
      contact: resolved.who || (firstOther && firstOther.who) || contactList()[0],
      connect: kind === 'call' ? CONNECT_TIME : 0,
      cardSeen: false,
      opening: OPENING.has(resolved.when),
      live: isLive(kind, resolved),
      t: 0,
    };
    // Task 238: everyone who speaks in it, for the live panel's one portrait slot.
    current.speakers = [...new Set([current.contact, ...beats.filter((b) => b.line).map((b) => b.who)])];
    if (kind === 'scene') camera = null;
    stopClips();   // fresh variants for every call
    // Stop any running Santa quip, drop line or standalone voice so nothing overlaps this call/scene.
    if (window.WE && WE.comms && WE.comms.stopAll) WE.comms.stopAll();
    else if (window.WE && WE.quip && WE.quip.stop) WE.quip.stop();
    if (kind === 'call') { sfx.chirp(); clipFor('santa'); clipFor(current.contact); }   // load under the static
    if (current.live) {
      if (fromDial && host && host.onClose) host.onClose();   // leaving the dial screen for play
      dial = null;
      for (const b of beats) if (b.line) spriteFor(b.who);
      spriteFor(current.contact);
      spriteVids(true);
    }
    else if (host && host.onOpen) host.onOpen();
    next();
  }

  function stopBeat() {
    const b = current && current.beat;
    if (!b) return;
    b.pendingAudio = null;
    if (b.audio) {
      if (window.WE && WE.comms && WE.comms.stop) WE.comms.stop(b.audio, false);
      else { try { b.audio.pause(); } catch (e) { /* gone */ } }
    }
    if (b.el) { b.el.pause(); b.el.remove(); videoEl = null; }
  }

  function startBeatAudio(b) {
    if (!b || !b.pendingAudio || !current) return;
    const url = b.pendingAudio;
    b.pendingAudio = null;
    const src = b.src;
    const isRadio = current.kind === 'call' || onEarpiece(src.who);
    const vol = isRadio ? voVol : Math.min(1, voVol * VO_VOL_SCENE_RATIO);
    let preEl = null;
    if (preloaded && preloaded.url === url) {
      if (!preloaded.el.error) preEl = preloaded.el;
      preloaded = null;
    }
    b.vt = 0; b.vct = 0; b.vstall = 0; b.vpaused = 0;   // voiceWatch's clocks
    if (window.WE && WE.comms && WE.comms.play) {
      // Playtest 7: priority 'elfcom', so no quip, one-off line or radio strip can take the channel from a call
      // (sound.js, WE.comms). Only Santa's dying line outranks it, and then onPreempt says so: the line carries on typed.
      let a = null;
      a = WE.comms.play(url, {
        el: preEl,
        who: src.who,
        radio: isRadio,
        vol,
        priority: 'elfcom',
        onEnded: () => { if (b.audio === a) b.ended = true; },
        onError: () => { if (b.audio === a || !b.audio) { b.audio = null; problems.push('missing VO ' + url); } },
        onPreempt: (why) => { if (b.audio === a) voiceLost(b, 'cut off (' + (why || 'preempted') + ')'); },
      });
      b.audio = a || null;   // null: refused (the dying line has the channel); typed, as a line with no VO
    } else {
      const a = preEl || new Audio(url);
      a.volume = vol;
      b.audio = a;
      a.addEventListener('ended', () => { b.ended = true; });
      a.addEventListener('error', () => { b.audio = null; problems.push('missing VO ' + url); });
      a.play().catch(() => { b.audio = null; });
    }
  }

  // The line gives its voice up and carries on typed (update(): a live line then stays up long enough to read and
  // moves on by itself; a full-screen one does too, b.voLost). Never leaves a paused <audio> behind in b.audio.
  function voiceLost(b, why) {
    const a = b && b.audio;
    if (!a) return;
    b.audio = null;
    b.pendingAudio = null;
    b.voLost = why || 'lost';
    b.wait = 0; b.full = 0;
    try {
      if (window.WE && WE.comms && WE.comms.stop) WE.comms.stop(a, false);
      else a.pause();
    } catch (e) { /* gone */ }
    problems.push('VO ' + b.voLost + ': ' + (b.src && b.src.vo ? b.src.vo : '?'));
  }

  // Every frame a line with VO is on and not held (update()). Whatever happens to the <audio> from outside this file,
  // the line ends: 'ended' missed, paused by someone else, never started, stalled, or run on past its own length.
  function voiceWatch(b, dt) {
    const a = b.audio;
    if (!a || b.ended) return;
    if (a.ended) { b.ended = true; return; }   // it finished and the event never reached us
    dt = Math.min(dt, 0.1);   // one long frame (the tab was away) is not four seconds of silence
    b.vt = (b.vt || 0) + dt;
    const ct = Number(a.currentTime) || 0;
    if (ct > (b.vct || 0) + 0.0005) { b.vct = ct; b.vstall = 0; } else b.vstall = (b.vstall || 0) + dt;
    if (a.paused) {
      b.vpaused = (b.vpaused || 0) + dt;
      if (b.vpaused >= VO_PAUSE_GRACE) return voiceLost(b, 'paused from outside');
    } else b.vpaused = 0;
    if (b.vstall >= (ct > 0 ? VO_STALL : VO_START)) return voiceLost(b, ct > 0 ? 'stalled' : 'never started');
    const d = a.duration;
    if (d && isFinite(d) && b.vt >= d + VO_OVERRUN) return voiceLost(b, 'ran past its length');   // (b.vt does not run while the call is held)
  }

  function next() {
    current.i++;
    if (current.i >= current.beats.length) return finish();
    stopBeat();
    const src = current.beats[current.i];
    const b = { src, t: 0, shown: 0, ended: false, audio: null, pendingAudio: null, el: null, img: null };
    current.beat = b;
    if (src.line) {
      if (src.who !== 'santa' && onEarpiece(src.who)) current.contact = src.who;
      const url = voSrc(src.vo);
      if (url) {
        b.pendingAudio = url;
        // Wait for the connect chirp/static to finish before starting Beat 0 audio so nothing overlaps.
        if (!(current.connect > 0)) startBeatAudio(b);
      }
      preloadNext();
    } else if (src.focus !== undefined) {
      current.camFocus = src.focus;
      return next();
    } else if (src.heading !== undefined) {
      current.heading = { text: src.heading, t: 0 };
      return next();
    } else if (src.image) {
      b.img = new Image();
      b.img.src = asset(src.image);
    } else if (src.video) {
      const v = document.createElement('video');
      v.src = asset(src.video);
      v.playsInline = true;
      Object.assign(v.style, { position: 'fixed', left: 0, top: 0, width: '100vw', height: '100vh', background: '#000', objectFit: 'contain', zIndex: 10 });
      v.addEventListener('ended', () => { b.ended = true; });
      v.addEventListener('error', () => { b.ended = true; problems.push('video will not play: ' + src.video + ' (needs H.264)'); });
      document.body.appendChild(v);
      v.play().catch(() => { b.ended = true; });
      b.el = v;
      videoEl = v;
    }
  }

  // Esc on an opening call: drop it and every other opening call waiting.
  function skipOpening() {
    queue = queue.filter((q) => !OPENING.has(q.item.when));
    if (ringing && OPENING.has(ringing.when)) ringing = null;
    finish();
  }

  // Watched an opening call to the end with no more queued: remember it, so
  // next time the call screen offers "ESC skip all".
  function noteOpeningSeen() {
    if (queue.some((q) => OPENING.has(q.item.when))) return;
    openingSeen = true;
    try { localStorage.setItem(SEEN_KEY, '1'); } catch (e) { /* storage blocked */ }
  }

  function finish() {
    clearPreload();
    stopBeat();
    stopClips();
    const was = current;
    if (was.opening && was.i >= was.beats.length) noteOpeningSeen();
    current = null;
    camera = null;
    if (was.kind === 'call') sfx.hang();
    if (was.live) { spriteVids(false); return; }
    if (was.fromDial && !queue.length) { dial = dial || { index: 0 }; return; }
    if (!queue.length && host && host.onClose) host.onClose();
  }

  // Which optional call a contact makes right now: the most specific one
  // that fits where Santa is, new ones first.
  function pickCall(who) {
    const fits = (D().calls || []).map((c, i) => ({ id: c.id || 'call' + i, ...c }))
      .filter((c) => c.when === 'call' && c.who === who && !c.off && (!c.floor || c.floor === floorId))
      .filter((c) => !c.near || (host && host.near(c.near[0], c.near[1], c.near[2])));
    const score = (c) => (c.near ? 2 : 0) + (c.floor ? 1 : 0);
    fits.sort((a, b) => score(b) - score(a));
    const fresh = fits.find((c) => !played.has(keyOf('call', c)));
    const pick = fresh || fits[0];
    if (pick) { played.add(keyOf('call', pick)); return pick; }
    const idle = (contacts()[who] || {}).idle || ['...'];
    return { id: 'idle_' + who, who, lines: [[who, idle[Math.floor(Math.random() * idle.length)]]] };
  }

  // ---------------------------------------------------------------- update

  function lineSpeed(b) {
    const a = b.audio;
    if (a && a.duration && isFinite(a.duration)) return Math.max(10, b.src.text.length / Math.max(0.5, a.duration * 0.85));
    return current && current.live ? LIVE_TYPE_SPEED : TYPE_SPEED;
  }

  // Task 238 (review): Elfcom.hold(on). The host has a card of its own up over the game (port3d: the KILL LIST /
  // THE YACHTMASTER beat, the first-person briefing, the DOOM ROOM card). A live call waits under it: its clock, its voice
  // and its sprite videos stop, draw() leaves the panel off, and no live call starts until the card goes; then it carries
  // on where it was (a voice that won't start again: the line carries on typed, as if it had none). Full-screen calls,
  // cutscenes and the dial don't wait. The host sets it just before draw(), once it knows this frame's cards.
  function holdLive(on) {
    if (on === held) return;
    held = on;
    if (!current || !current.live) return;
    const b = current.beat;
    if (b && b.audio && !b.ended) {
      const a = b.audio;
      try {
        if (on) a.pause();
        else {
          b.vpaused = 0; b.vstall = 0;   // voiceWatch: our own pause, not someone else's
          const p = a.play();
          if (p && p.catch) p.catch(() => { if (b.audio === a) voiceLost(b, 'would not start again'); });
        }
      } catch (e) { if (b.audio === a) voiceLost(b, 'would not start again'); }
    }
    spriteVids(!on);
  }

  // Returns true while the game should stay paused.
  function update(dt) {
    time += dt;
    if (current && current.heading) current.heading.t += dt;
    if (!current && !dial && queue.length && !(held && isLive(queue[0].kind, queue[0].item))) {
      const it = queue.shift();
      begin(it.kind, it.item, false);
    }
    if (ringing && !current && !dial) {
      ringTimer -= dt;
      if (ringTimer <= 0) { sfx.ring(); ringTimer = 1.4; }
    }
    if (dial) dial.t = (dial.t || 0) + dt;
    if (!current) return !!dial;
    if (held && current.live) return false;   // waiting under the host's card (Elfcom.hold)
    current.t += dt;

    if (current.kind === 'scene') {
      const target = locate(current.camFocus);
      if (target) {
        if (!camera) camera = { x: target.x, y: target.y };
        const k = Math.min(1, dt * CAM_EASE);
        camera.x += (target.x - camera.x) * k;
        camera.y += (target.y - camera.y) * k;
      }
    }

    const holds = !current.live;   // a live call never pauses the game
    if (current.connect > 0) {
      current.connect -= dt;
      if (current.connect > 0) return holds;
      current.connect = 0;
      if (current.beat && current.beat.pendingAudio) startBeatAudio(current.beat);
    }
    const b = current.beat;
    if (!b) return holds;
    b.t += dt;
    const src = b.src;
    if (src.line) {
      const len = src.text.length;
      const before = Math.floor(b.shown);
      // Task 238: a live line too long for the panel pages (livePage says where each page starts). The typing stops at
      // the end of every page but the last; with no VO that page then stays up while it's read, and that time comes off
      // the hold at the end, so the line takes as long as it always did. With VO the page turns when the voice gets there.
      const pg = livePageNow(b);
      if (b.wait > 0) {
        b.wait -= dt;
        if (b.wait <= 0) { b.wait = 0; b.page = pg.page + 1; }
      } else {
        b.shown = Math.min(pg.end, b.shown + dt * lineSpeed(b));
        if (b.shown >= pg.end && pg.end < len) {
          if (!b.audio) b.wait = Math.max(dt, (pg.end - pg.start) * LIVE_PER_CHAR);
          // Task 238 (review): with VO the page stays up until the voice has got to its end, and for AFTER_VO at least once
          // it's all typed. It turned the moment the typing got there, with no time on it; and until the clip's length is
          // known the typing runs at TYPE_SPEED, well ahead of the voice, so page 1 could go before a word of it was said.
          else if ((b.full = (b.full || 0) + dt) >= AFTER_VO && voiceAt(b) >= pg.end) { b.full = 0; b.page = pg.page + 1; }
        }
      }
      if (!b.audio && !b.voLost && Math.floor(b.shown) > before && Math.floor(b.shown) % 2 === 0 && b.shown < len) sfx.blip();
      voiceWatch(b, dt);   // Playtest 7: a voice that was cut off, never started or stalled is given up here (b.audio goes null)
      if (b.audio && b.ended) {
        b.shown = len;
        b.wait = 0;
        b.page = pg.pages - 1;
        const gap = afterPause(src);
        b.after = (b.after || 0) + dt;
        if (gap <= 0 || b.after >= gap) next();
      } else if (!b.audio && current.live && b.shown >= len) {
        // No VO: the line stays up long enough to read, then moves on by itself.
        b.after = (b.after || 0) + dt;
        if (b.after >= liveDwell(len - pg.last)) next();
      } else if (!b.audio && (b.voLost || current.kind === 'scene') && b.shown >= len) {
        // Unvoiced cutscene lines (or lines that lost their voice) advance automatically after readable dwell.
        b.after = (b.after || 0) + dt;
        const hold = b.voLost ? Math.max(VO_LOST_HOLD, len * VO_LOST_PER_CHAR) : Math.min(3.2, Math.max(1.6, len * 0.018));
        if (b.after >= hold) next();
      }
    } else if (src.card !== undefined) {
      if (b.t >= (src.hold || 1.5) + 0.6) { current.cardSeen = true; next(); }
    } else if (src.wait !== undefined) {
      if (b.t >= src.wait) next();
    } else if (src.image) {
      if (src.hold && b.t >= src.hold) next();
    } else if (src.video) {
      if (b.ended) next();
    }
    return holds;
  }

  function locate(focus) {
    if (focus === undefined || focus === null || !host) return null;
    if (Array.isArray(focus)) return { x: focus[0] + 0.5, y: focus[1] + 0.5 };
    return host.locate(focus);
  }

  // ----------------------------------------------------------------- input

  function canSkipScene() {
    return current.cardSeen || current.t > SCENE_SKIP_GUARD;
  }

  // The dial under a held arrow (2026-11-27): the press tunes; held, it tunes again after DIAL_REPEAT_DELAY and then
  // every DIAL_REPEAT_RATE, off the keyboard's own repeats (they come about 30 a second; the rest are dropped). Only an
  // arrow pressed with the dial open counts (dial.nav): one held on the way in tunes nothing, as before (task 240).
  // A pad's repeats are never taken: it sends presses of its own at the same pace (port3d/gamepad.js, MENU_REPEAT_*).
  const DIAL_REPEAT_DELAY = 0.42, DIAL_REPEAT_RATE = 0.12;
  const clock = () => (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now()) / 1000;
  function dialTunes(code, repeat) {
    const now = clock();
    if (!repeat) { dial.nav = { code, next: now + DIAL_REPEAT_DELAY }; return true; }
    const nav = dial.nav;
    if (!nav || nav.code !== code || now < nav.next) return false;
    if (window.PortGamepad && window.PortGamepad.holds && window.PortGamepad.holds(code)) return false;
    nav.next = Math.max(nav.next, now - 0.04) + DIAL_REPEAT_RATE;   // by the schedule, so the pace holds between the keyboard's repeats; never more than one of them behind (a keyboard slow to start repeating would rush to catch up)
    return true;
  }

  // engine.js hands every key here first; true means it was used.
  function key(code, repeat) {
    if (current && current.live) {
      // The game keeps every key. C skips: the rest of the page typed at once, then the next page (task 238), then the
      // next line. A line with VO skips whole. Held under the host's card (Elfcom.hold), C leaves it alone.
      if (code !== 'KeyC') return false;
      if (repeat || current.connect > 0 || held) return true;
      const b = current.beat;
      // Task 238 (review): the line laid out here if the panel hasn't drawn it yet (a C straight after next(): it typed the
      // whole line as one page), and the next page as soon as this one is all up, not only once update() has started its
      // read time (two quick Cs went on to the next line, past page 2).
      const pg = b && b.src.line && !b.audio ? livePageNow(b) : null;
      if (pg && b.shown < pg.end) b.shown = pg.end;
      else if (pg && pg.end < b.src.text.length) { b.wait = 0; b.page = pg.page + 1; }
      else next();
      return true;
    }
    if (current) {
      if (repeat) return true;
      if (code === 'Escape') {
        if (current.opening) skipOpening();
        else if (current.kind === 'call' || canSkipScene()) {
          if (current.kind === 'scene') queue = queue.filter((q) => q.kind !== 'scene' || q.item.id !== current.id);
          finish();
        }
        return true;
      }
      if (code === 'Space' || code === 'Enter' || code === 'KeyC') {
        if (current.connect > 0) return true;
        const b = current.beat;
        if (b && b.src.line && b.shown < b.src.text.length) b.shown = b.src.text.length;
        else if (b && b.src.card !== undefined) { if (current.cardSeen || b.t > 0.8) { current.cardSeen = true; next(); } }
        else next();
      }
      return true;
    }
    if (dial) {
      const list = contactList();
      if (code === 'ArrowLeft' || code === 'ArrowRight') {
        if (list.length && dialTunes(code, repeat)) {
          dial.index = (dial.index + (code === 'ArrowLeft' ? -1 : 1) + list.length) % list.length;
          sfx.tune();
        }
        return true;
      }
      if (repeat) return true;   // call and hang up: once a press
      if (code === 'Space' || code === 'Enter' || code === 'KeyC') {
        if (list.length) begin('call', pickCall(list[dial.index]), true);
      } else if (code === 'Escape' || code === 'Tab') {
        dial = null;
        stopClips();
        sfx.hang();
        if (host && host.onClose) host.onClose();
      }
      return true;
    }
    if (code === 'KeyC') {
      if (ringing) {
        const r = ringing;
        ringing = null;
        begin('call', r, false);
      } else {
        dial = { index: 0, t: 0 };
        sfx.chirp();
        if (host && host.onOpen) host.onOpen();
      }
      return true;
    }
    return false;
  }

  // ------------------------------------------------------------------ draw

  function wrap(ctx, text, width) {
    const out = [];
    for (const para of text.split('\n')) {
      let line = '';
      for (const word of para.split(' ')) {
        const tryLine = line ? line + ' ' + word : word;
        if (ctx.measureText(tryLine).width > width && line) { out.push(line); line = word; } else line = tryLine;
      }
      out.push(line);
    }
    return out;
  }

  // wrap(), as [start, end] offsets into the text (task 238: the live panel wraps the whole line once, so words don't
  // jump lines as it types, and pages and types by these).
  function wrapSpans(ctx, text, width) {
    const out = [];
    let at = 0;
    for (const para of text.split('\n')) {
      let s = at, e = at, i = at;   // the line so far is text.slice(s, e); the next word starts at i
      for (const word of para.split(' ')) {
        const end = i + word.length;
        if (e > s && ctx.measureText(text.slice(s, end)).width > width) { out.push([s, e]); s = i; }
        e = end;
        i = end + 1;
      }
      out.push([s, e]);
      at += para.length + 1;
    }
    return out;
  }

  // Task 238: a live line, wrapped at the panel's text width and cut into pages of at most LIVE_PAGE lines, as even
  // as they go (10 lines: 5 and 5, not 8 and 2). Kept on the beat until the width or the font changes; b.pageAt (where
  // each page starts in the text) is what update() and key() go by, b.page the page on screen. max (review): lines a
  // page, fewer than LIVE_PAGE when that's all the room under the HUD (drawLive).
  function livePage(ctx, b, width, max) {
    max = Math.max(1, Math.min(LIVE_PAGE, max || LIVE_PAGE));
    if (!b.wrap || b.wrap.width !== width || b.wrap.font !== ctx.font || b.wrap.max !== max) {
      const again = !!b.wrap;
      const spans = wrapSpans(ctx, b.src.text, width);
      const per = Math.ceil(spans.length / Math.max(1, Math.ceil(spans.length / max)));
      b.pageAt = [];
      for (let i = 0; i < spans.length; i += per) b.pageAt.push(i ? spans[i][0] : 0);
      const pages = b.pageAt.length;
      b.wrap = { width, font: ctx.font, max, spans, per, pages };
      if (again) {   // wrapped again (the window changed size): the page with the cursor on it
        let p = 0;
        while (p + 1 < pages && b.pageAt[p + 1] < b.shown) p++;
        b.page = p;
        b.wait = 0;
      }
    }
    const { spans, per } = b.wrap, pg = livePageAt(b);
    return { ...pg, per, spans, lines: spans.slice(pg.page * per, pg.page * per + per) };
  }
  // The page on screen, from b.pageAt: where it starts and ends in the text; last is where the last page starts. One
  // page until the line has been laid out (livePage), and always on the full-screen Elfcom.
  function livePageAt(b) {
    const len = b.src.text.length, at = current && current.live && b.pageAt && b.pageAt.length > 1 ? b.pageAt : null;
    if (!at) return { page: 0, pages: 1, start: 0, end: len, last: 0 };
    const page = Math.min(b.page || 0, at.length - 1);
    return { page, pages: at.length, start: at[page], end: page + 1 < at.length ? at[page + 1] : len, last: at[at.length - 1] };
  }
  // Task 238 (review): livePageAt for update() and key(), which can come before the panel has drawn the line (a C straight
  // after next(), or the pad's BACK at the top of the next frame): the line is laid out here, with the text width, font and
  // page size the panel last drew with (current.lay). One page if the panel has never been drawn.
  function livePageNow(b) {
    const lay = current && current.live && current.lay;
    if (lay && b.src.line && !b.pageAt) {
      lay.ctx.save();
      lay.ctx.font = lay.font;
      livePage(lay.ctx, b, lay.width, lay.max);
      lay.ctx.restore();
    }
    return livePageAt(b);
  }
  // Task 238 (review): how far the voice has got into its line, in characters (0 until the clip's length is known).
  function voiceAt(b) {
    const a = b.audio, d = a && a.duration;
    return d && isFinite(d) ? b.src.text.length * Math.min(1, a.currentTime / d) : 0;
  }

  // Task 240: who is saying the line, steadily: it's theirs and it is still being said (typing, or its VO playing). It picks
  // the talk clip or sprite and lights the signal bars. The 3.5-a-second mouth flap (flap) is only for the drawn face and a
  // still PNG (drawPortrait): fed to drawSprite, it cut Luke's talk and idle videos in and out of each other mid-line
  // (Jamie, 2026-11-19: "Jelly Bean Sprite zooms in and out, weirdly, as he's talking").
  // A key prompt: the keyboard's words, or the pad's while it is the controls (port3d's gamepad.js; the 2D page has none).
  // In a full-screen call or scene the pad is on its menu mapping: A is Space, B and START are Esc, BACK is C.
  const padOn = () => !!(window.PortGamepad && PortGamepad.enabled);
  const keyText = (kb, pad) => (padOn() ? pad : kb);

  const speaking = (b, who) => !!(b && b.src.line && b.src.who === who &&
    (b.audio ? !b.ended && !b.audio.paused : b.shown < b.src.text.length && !(b.wait > 0)));
  function flap() { return Math.sin(time * 22) > -0.2; }

  function drawCodec(ctx, L, fs) {
    const G = '#5f6', DIM = '#1d4a28';
    ctx.save();
    ctx.fillStyle = '#020a04';
    ctx.fillRect(L.x, L.y, L.w, L.h);

    const pw = Math.min(L.h * 0.34, L.w * 0.24), ph = pw * (PH / PW);
    const py = L.y + L.h * 0.07;
    const gap = L.w * 0.15;
    const lx = L.x + L.w / 2 - gap - pw, rx = L.x + L.w / 2 + gap;
    const b = current && current.beat;
    const connecting = !current || current.connect > 0;
    const who = dial && !current ? contactList()[dial.index] : current.contact;
    const speaker = b && b.src.line ? b.src.who : null;

    // Frames and faces.
    const frame = (x) => {
      ctx.fillStyle = '#000';
      ctx.fillRect(x - 4, py - 4, pw + 8, ph + 8);
      ctx.strokeStyle = G;
      ctx.lineWidth = 2;
      ctx.strokeRect(x - 4, py - 4, pw + 8, ph + 8);
    };
    // A clip brings its own bezel, so the drawn box is only for the drawn faces.
    if (!clipFor('santa')) frame(lx);
    if (connecting || !clipFor(who)) frame(rx);
    drawPortrait(ctx, 'santa', lx, py, pw, ph, { green: true, live: true, talk: speaking(b, 'santa'), dim: speaker && speaker !== 'santa' });
    if (connecting) drawStatic(ctx, rx, py, pw, ph);
    else drawPortrait(ctx, who, rx, py, pw, ph, { green: true, live: true, talk: speaking(b, who), dim: speaker === 'santa' });

    ctx.font = 'bold ' + Math.floor(fs * 0.9) + 'px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillStyle = G;
    ctx.fillText('SANTA', lx + pw / 2, py + ph + 10);
    ctx.fillText(who ? nameOf(who) : '', rx + pw / 2, py + ph + 10);

    // The dial between them.
    const cx = L.x + L.w / 2, cy = py + ph * 0.45;
    const freq = (contacts()[who] || {}).freq || '---.--';
    ctx.font = Math.floor(fs * 0.8) + 'px monospace';
    ctx.fillStyle = G;
    ctx.fillText('PTT', cx, py + ph * 0.05);
    ctx.shadowColor = G;
    ctx.shadowBlur = fs * 0.6;
    ctx.font = 'bold ' + Math.floor(fs * 2.3) + 'px monospace';
    ctx.textBaseline = 'middle';
    ctx.fillText(freq, cx, cy);
    ctx.shadowBlur = 0;
    // Signal bars jump while anyone talks.
    const loud = speaker && speaking(b, speaker) ? 0.4 + Math.random() * 0.6 : 0.15;
    const bars = 12, bw = (gap * 1.5) / bars;
    for (let i = 0; i < bars; i++) {
      ctx.fillStyle = i / bars < loud ? G : DIM;
      const bh = fs * 0.4 + i * fs * 0.12;
      ctx.fillRect(cx - gap * 0.75 + i * bw, cy + fs * 2.6 - bh, bw * 0.7, bh);
    }
    ctx.textBaseline = 'top';
    ctx.font = Math.floor(fs * 0.8) + 'px monospace';
    if (dial && !current) {
      ctx.fillText((Math.floor(time * 2) % 2 ? '◀  ' : '◁  ') + 'TUNE' + (Math.floor(time * 2) % 2 ? '  ▶' : '  ▷'), cx, cy + fs * 3);
    } else ctx.fillText('ELFCOM', cx, cy + fs * 3);

    // Subtitles.
    const sy = py + ph + fs * 2.6, sh = L.y + L.h - sy - fs * 1.6;
    const sx = L.x + L.w * 0.1, sw = L.w * 0.8;
    ctx.strokeStyle = DIM;
    ctx.strokeRect(sx, sy, sw, sh);
    ctx.textAlign = 'left';
    ctx.font = Math.floor(fs * 1.05) + 'px monospace';
    ctx.fillStyle = G;
    if (dial && !current) {
      const lines = ['Call ' + nameOf(who) + ' on ' + freq + '?', '', keyText('LEFT/RIGHT tune   SPACE call   ESC leave', 'D-PAD tune   A call   B leave')];
      lines.forEach((t, i) => ctx.fillText(t, sx + fs, sy + fs * 0.8 + i * fs * 1.35));
    } else if (b && b.src.line) {
      const full = (speaker !== 'santa' && speaker !== who ? nameOf(speaker) + ': ' : '') + b.src.text;
      const shown = full.slice(0, full.length - b.src.text.length + Math.floor(b.shown));
      wrap(ctx, shown, sw - fs * 2).forEach((t, i) => ctx.fillText(t, sx + fs, sy + fs * 0.8 + i * fs * 1.35));
      if (b.shown >= b.src.text.length && !b.audio && Math.floor(time * 3) % 2) {
        ctx.textAlign = 'right';
        ctx.fillText('▼', sx + sw - fs, sy + sh - fs * 1.4);
      }
    }
    ctx.textAlign = 'right';
    ctx.font = Math.floor(fs * 0.7) + 'px monospace';
    ctx.fillStyle = DIM;
    if (current) ctx.fillText(current.opening && openingSeen ? keyText('SPACE next   ESC skip all', 'A next   B/START skip all')
      : keyText('SPACE next   ESC hang up', 'A next   B/START hang up'), sx + sw, sy + sh + fs * 0.4);

    // Scanlines over everything.
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    for (let y = L.y; y < L.y + L.h; y += 3) ctx.fillRect(L.x, y, L.w, 1);
    ctx.restore();
  }

  function drawScene(ctx, L, fs) {
    const b = current.beat;
    const bar = L.h * 0.13;
    ctx.save();
    if (b && b.src.image && b.img && b.img.complete && b.img.naturalWidth) {
      const z = 1.08 - Math.min(1, b.t / (b.src.hold || 6)) * 0.08;
      const s = Math.max(L.w / b.img.naturalWidth, L.h / b.img.naturalHeight) * z;
      const w = b.img.naturalWidth * s, h = b.img.naturalHeight * s;
      ctx.fillStyle = '#000';
      ctx.fillRect(L.x, L.y, L.w, L.h);
      ctx.drawImage(b.img, L.x + (L.w - w) / 2, L.y + (L.h - h) / 2, w, h);
    }
    ctx.fillStyle = '#000';
    ctx.fillRect(L.x, L.y, L.w, bar);
    if (!b || !b.src.line) ctx.fillRect(L.x, L.y + L.h - bar, L.w, bar);

    if (current.heading && current.heading.t < 4) {
      ctx.globalAlpha = Math.min(1, current.heading.t * 2, 4 - current.heading.t);
      ctx.fillStyle = '#c9b27a';
      ctx.font = Math.floor(fs * 0.85) + 'px monospace';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(current.heading.text, L.x + fs, L.y + bar / 2);
      ctx.globalAlpha = 1;
    }
    if (canSkipScene()) {
      ctx.fillStyle = '#777';
      ctx.font = Math.floor(fs * 0.7) + 'px monospace';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(keyText('ESC skip', 'START skip'), L.x + L.w - fs, L.y + bar / 2);
    }

    if (b && b.src.card !== undefined) {
      const hold = b.src.hold || 1.5;
      const a = Math.max(0, Math.min(1, b.t * 3, (hold + 0.6 - b.t) * 3));
      ctx.globalAlpha = a * 0.75;
      ctx.fillStyle = '#000';
      ctx.fillRect(L.x, L.y + bar, L.w, L.h - bar * 2);
      ctx.globalAlpha = a;
      ctx.font = 'bold italic ' + Math.floor(fs * 3) + 'px Georgia, "Times New Roman", serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const tw = ctx.measureText(b.src.card).width;
      ctx.fillStyle = '#d4af37';
      ctx.fillRect(L.x + L.w / 2 - tw / 2, L.y + L.h / 2 - fs * 2.4, tw, 2);
      ctx.fillRect(L.x + L.w / 2 - tw / 2, L.y + L.h / 2 + fs * 2.2, tw, 2);
      ctx.shadowColor = '#000';
      ctx.shadowBlur = fs;
      ctx.fillStyle = '#f0d070';
      ctx.fillText(b.src.card, L.x + L.w / 2, L.y + L.h / 2);
      ctx.shadowBlur = 0;
      ctx.globalAlpha = 1;
    }

    if (b && b.src.line) {
      const who = b.src.who, ear = onEarpiece(who);
      const ps = Math.min(bar * 1.5, L.w * 0.25), pw = ps * (PW / PH);
      const px = L.x + fs, py = L.y + L.h - ps - fs * 0.4;
      const tx = px + pw + fs, tw = Math.max(1, L.x + L.w - tx - fs * 2);
      ctx.font = Math.floor(fs * 0.95) + 'px monospace';
      if (!b.wrap || b.wrap.width !== tw || b.wrap.font !== ctx.font) {
        b.wrap = { width: tw, font: ctx.font, spans: wrapSpans(ctx, b.src.text, tw) };
      }
      const lines = b.wrap.spans;
      // Reserve room for the whole speech so the box stays put while it types.
      const size = Math.min(fs, (L.h - bar) / (1.65 + lines.length * 1.15 + 0.5));
      const lh = size * 1.15;
      const boxH = Math.max(bar, size * 1.65 + lines.length * lh + size * 0.5);
      const boxY = L.y + L.h - boxH;
      ctx.fillStyle = '#000';
      ctx.fillRect(L.x, boxY, L.w, boxH);
      ctx.fillRect(px - 3, py - 3, pw + 6, ps + 6);
      ctx.strokeStyle = ear ? '#5f6' : '#d4af37';
      ctx.lineWidth = 2;
      ctx.strokeRect(px - 3, py - 3, pw + 6, ps + 6);
      drawPortrait(ctx, who, px, py, pw, ps, { green: ear, live: true, talk: speaking(b, who) });
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.font = 'bold ' + (size * 0.8) + 'px monospace';
      ctx.fillStyle = ear ? '#5f6' : '#d4af37';
      ctx.fillText(nameOf(who) + (ear ? '  (ELFCOM)' : ''), tx, boxY + size * 0.3, tw);
      ctx.font = Math.min(Math.floor(fs * 0.95), size * 0.95) + 'px monospace';
      ctx.fillStyle = '#eee';
      const top = boxY + size * 1.35, shown = Math.floor(b.shown);
      lines.forEach(([start, end], i) => {
        if (start < shown) ctx.fillText(b.src.text.slice(start, Math.min(end, shown)), tx, top + i * lh, tw);
      });
      if (b.shown >= b.src.text.length && !b.audio && Math.floor(time * 3) % 2) {
        ctx.textAlign = 'right';
        ctx.fillText('▼', L.x + L.w - fs, L.y + L.h - fs * 1.2);
      }
    }
    ctx.restore();
  }

  function drawRinging(ctx, L, fs) {
    if (Math.floor(time * 2.5) % 2) return;
    const text = 'ELFCOM ' + ((contacts()[ringing.who] || {}).freq || '') + '  —  PRESS ' + keyText('C', 'BACK');   // the pad's BACK (button 8) is C
    ctx.save();
    ctx.font = 'bold ' + Math.floor(fs * 0.9) + 'px monospace';
    const w = ctx.measureText(text).width + fs * 1.6, h = fs * 1.6;
    const x = L.x + (L.w - w) / 2, y = L.y + L.h * 0.14;
    ctx.fillStyle = 'rgba(0,20,6,0.85)';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = '#5f6';
    ctx.strokeRect(x, y, w, h);
    ctx.fillStyle = '#5f6';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x + w / 2, y + h / 2);
    ctx.restore();
  }

  function liveAvoid() {
    try { return (host && host.liveAvoid && host.liveAvoid()) || []; } catch (e) { return []; }
  }
  // Walk upward from the prompt strip to the lowest clear space in this column. Every pass lifts the panel over each
  // box it touches; it goes round again until a pass moves nothing, so boxes stacked in the corner (the objective line,
  // the sack's count over it, the controls list) are all cleared whatever order they come in. One pass was enough only
  // when they came sorted from the bottom up and none was taller than the gap to the next.
  function liveTop(x, bottom, pw, ph, gap, avoid) {
    let y = bottom - ph;
    for (let pass = 0, moved = true; moved && pass <= avoid.length; pass++) {
      moved = false;
      for (const r of avoid) {
        if (r && r.w > 0 && r.h > 0 && r.x < x + pw && r.x + r.w > x &&
            r.y < y + ph + gap && r.y + r.h + gap > y) { y = r.y - gap - ph; moved = true; }
      }
    }
    return y;
  }

  // The corner panel of a live call: the speaker, the name, the line.
  let livePanel = null;   // what it drew last, for headless checks (Elfcom.panel)
  function drawLive(ctx, L, fs) {
    if (hidden) return;
    const statusHeight = window.Port3D?.view === 'firstperson' ? Math.round(L.h * 0.16) : 0;
    const bottom = L.y + L.h - fs * 2 - statusHeight;
    fs = Math.max(12, Math.round(fs * 0.8));
    const b = current.beat;
    const connecting = current.connect > 0;
    const speaker = b && b.src.line ? b.src.who : current.contact;
    const who = connecting ? current.contact : speaker;
    const G = '#5f6', DIM = '#1d4a28';
    const pad = fs * 0.45, ps = fs * 3.6;                          // padding, portrait height
    // Task 238: one portrait slot for the whole call, as wide as its widest speaker's picture (it only grows), so the
    // text column stays put when the speaker changes; each picture is drawn at its own shape in the middle of it.
    const shape = (w) => Math.min(1.2, Math.max(0.5, spriteAspect(w)));
    current.slot = Math.max(current.slot || 0, ...current.speakers.map(shape), shape(who));
    const sw = ps * current.slot;
    const pw = Math.min(L.w - fs * 2, fs * 26, Math.max(fs * 15, L.w * LIVE_SPAN));   // panel width: the outer part of the screen
    const tx = sw + pad * 2, tw = pw - tx - pad;                   // text column
    const lh = fs * 1.2, head = pad + fs * 1.1, foot = fs * 0.75;  // a line; the name above the text, the skip line under it
    const x = LIVE_CORNER === 'bl' ? L.x + fs : L.x + L.w - pw - fs;
    const avoid = liveAvoid().filter(Boolean).sort((a, b) => b.y - a.y);
    const heightFor = rows => Math.max(ps + pad * 2, head + rows * lh + foot);
    const topFor = rows => liveTop(x, bottom, pw, heightFor(rows), pad, avoid);
    let fit = LIVE_PAGE;
    while (fit > 1 && topFor(fit) < L.y) fit--;
    ctx.save();
    ctx.globalAlpha = Math.min(1, current.t / LIVE_FADE);
    ctx.font = Math.floor(fs * 0.95) + 'px monospace';
    current.lay = { ctx, width: tw, font: ctx.font, max: fit };   // what livePageNow lays a line out with before it's drawn
    const pg = b && b.src.line && !connecting ? livePage(ctx, b, tw, fit) : null;
    const typed = b ? Math.floor(b.shown) : 0;
    // Tall enough for the lines typed so far, with the skip line under the last of them. It grows as the line types and
    // never shrinks before the next line (a page turn keeps the height), unless its pages got shorter (review: above).
    if (pg) b.rows = Math.min(pg.per, Math.max(b.rows || 1, pg.lines.filter(([s]) => typed > s).length));
    const rows = pg ? b.rows : 0, ph = heightFor(rows);
    const top = topFor(rows), squeezed = top < L.y;
    const y = Math.max(L.y, top);
    ctx.fillStyle = 'rgba(0, 12, 4, 0.78)';
    ctx.fillRect(x, y, pw, ph);
    ctx.strokeStyle = G;
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, pw, ph);
    // The speaker: Luke's sprite, else the clip (in its bezel), else the drawn face.
    const px = x + pad, py = y + pad;
    const own = ps * shape(who), ox = px + (sw - own) / 2;
    ctx.fillStyle = '#000';
    ctx.fillRect(px, py, sw, ps);
    // Static only while the call connects (task 240: never mid-line; the talk videos' own static is cut out of them now).
    const says = speaking(b, who);
    let shows = 'static';
    if (connecting) drawStatic(ctx, px, py, sw, ps);
    else if (!(shows = drawSprite(ctx, who, ox, py, own, ps, says))) {
      shows = 'portrait';
      drawPortrait(ctx, who, ox, py, own, ps, { green: true, live: true, talk: says });
    }
    ctx.strokeStyle = DIM;
    ctx.lineWidth = 1;
    ctx.strokeRect(px, py, sw, ps);
    // Name, and the page of the line under it, typed so far.
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = 'bold ' + Math.floor(fs * 0.85) + 'px monospace';
    ctx.fillStyle = G;
    ctx.fillText(connecting ? 'ELFCOM  ' + ((contacts()[who] || {}).freq || '') : nameOf(who), x + tx, y + pad);
    ctx.font = Math.floor(fs * 0.95) + 'px monospace';
    ctx.fillStyle = '#eee';
    if (pg) pg.lines.forEach(([s, e], i) => { if (typed > s) ctx.fillText(b.src.text.slice(s, Math.min(e, typed)), x + tx, y + pad + fs * 1.1 + i * lh); });
    // Signal bars along the bottom of the portrait while anyone talks.
    const loud = speaker && speaking(b, speaker) ? 0.4 + Math.random() * 0.6 : 0.15;
    const bars = 6, bw = sw / bars;
    for (let i = 0; i < bars; i++) {
      ctx.fillStyle = i / bars < loud ? G : DIM;
      const bh = fs * 0.15 + i * fs * 0.06;
      ctx.fillRect(px + i * bw, py + ps - fs * 0.1 - bh, bw * 0.6, bh);
    }
    // C skip (the pad's BACK when it's the controls), and which page of how many when the line has more than one.
    const skip = (window.PortGamepad && PortGamepad.enabled ? 'BACK' : 'C') + ' skip';
    ctx.font = Math.floor(fs * 0.65) + 'px monospace';
    ctx.textAlign = 'right';
    ctx.fillStyle = '#87ad90';
    ctx.fillText(skip, x + pw - pad * 0.6, y + ph - fs * 0.85);
    if (pg && pg.pages > 1) {
      ctx.fillStyle = G;
      ctx.fillText((pg.page + 1) + '/' + pg.pages, x + pw - pad * 0.6 - ctx.measureText(skip + '   ').width, y + ph - fs * 0.85);
    }
    ctx.restore();
    livePanel = { x, y, w: pw, h: ph, slot: sw, rows: pg ? b.rows : 0, beat: current.i, page: pg ? pg.page : 0, pages: pg ? pg.pages : 0, per: pg ? pg.per : 0,
      typed, pageEnd: pg ? pg.end : 0, lines: pg ? pg.lines.map(([s, e]) => b.src.text.slice(s, e)) : [],
      all: pg ? pg.spans.map(([s, e]) => b.src.text.slice(s, e)) : [], skip, squeezed, who, says, shows };
  }

  function draw(ctx, L, fs) {
    if (current && current.live) { if (!held) drawLive(ctx, L, fs); return; }   // held: under the host's card (Elfcom.hold)
    if (current && current.kind === 'scene') return drawScene(ctx, L, fs);
    if (current || dial) return drawCodec(ctx, L, fs);
    if (ringing) drawRinging(ctx, L, fs);
  }

  // ------------------------------------------------------------------- api

  return {
    attach(h) { host = h; },
    // A character's portrait, for other screens (the save screen).
    portrait(ctx, who, x, y, w, h, opts) { drawPortrait(ctx, who, x, y, w, h, opts || {}); },
    newGame() {
      clearPreload();
      if (current) { stopBeat(); current = null; }
      stopClips();
      played = new Set();
      queue = [];
      dial = null;
      ringing = null;
      camera = null;
    },
    clear() {
      clearPreload();
      if (current) { stopBeat(); current = null; }
      stopClips();
      spriteVids(false);
      queue = [];
      dial = null;
      ringing = null;
      camera = null;
      held = false;
      livePanel = null;
    },
    sprite(ctx, who, x, y, w, h, talk) {
      const s = spriteFor(who);
      for (const v of [s.talkV, s.idleV]) if (!v.failed && v.paused) v.play().catch(() => {});
      const aspect = Math.min(1.2, Math.max(0.5, spriteAspect(who)));
      const ownW = Math.min(w, h * aspect), ownH = ownW / aspect;
      const ox = x + (w - ownW) / 2, oy = y + (h - ownH) / 2;
      const drawn = drawSprite(ctx, who, ox, oy, ownW, ownH, !!talk);
      if (drawn) return drawn;
      drawPortrait(ctx, who, ox, oy, ownW, ownH, { green: true, live: true, talk: !!talk });
      return 'portrait';
    },
    spritePause(who) {
      if (current && current.live) return;
      const s = who ? sprites[who] : null;
      if (!s) return;
      for (const v of [s.talkV, s.idleV]) if (v && !v.failed && !v.paused) v.pause();
    },
    avoidRects() { return liveAvoid(); },
    enterFloor(id) { floorId = id; ringing = null; },
    // Everything already heard this game (calls and scenes play once per
    // game, across floors). Saves keep it so Continue doesn't replay them.
    get heard() { return [...played]; },
    restoreHeard(ids) { for (const id of ids || []) played.add(id); },
    event,
    update,
    key,
    draw,
    // 'call' (full screen), 'scene' (letterboxed over the game) or null. A
    // live call is null: the game draws and plays as if nothing were up.
    get view() { return current ? (current.live ? null : current.kind) : dial ? 'call' : null; },
    // True while something holds the game: a full-screen call, a cutscene, the
    // dial, or one of those waiting its turn. Live calls don't count.
    get active() { return !!((current && !current.live) || dial || queue.some((q) => !isLive(q.kind, q.item))); },
    get live() { return !!(current && current.live); },
    // A cutscene is on screen, letterboxed over the game (its black bars, heading and skip line): the page's own HUD
    // comes off while it is. Not a live call (the HUD stays), not the full-screen Elfcom or the dial.
    get letterbox() { return !!(current && !current.live && current.kind === 'scene'); },
    setHidden(on) { hidden = !!on; if (hidden) livePanel = null; },
    get hidden() { return hidden; },
    // For headless checks (task 238): the live panel as last drawn, in the canvas's pixels (x, y, w, h, slot), and its
    // page of the line (page, pages, per: lines a page; lines: this page's, all: the whole line's, wrapped; typed, pageEnd).
    // Review: squeezed, no clear space in the column for even the shortest panel.
    // Task 240: who is in the portrait, says (speaking(): their line is being said) and shows, what the portrait drew:
    // 'static' (connecting), 'talk' / 'idle' / 'still' (a sprite), or 'portrait' (the old clip or the drawn face).
    get panel() { return current && current.live && !hidden && !held ? livePanel : null; },
    // Task 238 (review): a live call waits under a card of the host's own while this is on (holdLive, above); held: it is on.
    hold(on) { holdLive(!!on); },
    get held() { return held; },
    // For headless checks: the load state of every clip and sprite video.
    get media() {
      const out = [];
      const add = (who, kind, v) => v && out.push({ who, kind, rs: v.readyState, err: v.error && v.error.code, w: v.videoWidth, failed: !!v.failed, paused: v.paused });
      for (const [who, c] of Object.entries(clips)) { add(who, 'talk', c.talk); add(who, 'listen', c.listen); }
      for (const [who, sp] of Object.entries(sprites)) { add(who, 'sprite_talk', sp.talkV); add(who, 'sprite_idle', sp.idleV); }
      return out;
    },
    get camera() { return camera; },
    get problems() { return problems; },
    get ringing() { return ringing; },
    get skip() { return SKIP; },
    get openingSeen() { return openingSeen; },
    get playing() { return current ? { kind: current.kind, id: current.id, beat: current.i, of: current.beats.length } : null; },
    get voVolume() { return voVol; },
    setVoVolume(v) {
      const n = Number(v);
      if (Number.isFinite(n)) voVol = Math.max(0, Math.min(1, n));
      return voVol;
    },
  };
})();
if (typeof window !== 'undefined') window.Elfcom = Elfcom;
