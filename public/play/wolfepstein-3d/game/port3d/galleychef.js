// Yacht Galley Chef Knife-Fight Mini-Boss (Playtest 7 & 8, Jamie & Luke; the Galley Overhaul, 2026-12-09)
//
// THE OVERHAUL (docs/GALLEY_CAMERA_DEBATE.md has the camera argument; HANDOFF.md the touched paths):
// - THE ROOM IS OPEN. The galley is hull-locked at 8 x 8 tiles (crew quarters west, engine aisle east, corridor north,
//   the transom south), so it cannot grow. What made it cramped was inside it: levels.js's five "galley counter" tiles
//   are full-height wall in the 3D port, and they cut the floor into one-tile passages. extend() turns those five tiles
//   to floor in THIS PAGE'S loaded level only (levels.js and the 2D game are untouched) and the counters come back as
//   what they were meant to be: waist-high stainless fixtures against the back walls (FIX below), a second prep
//   island, and the range. Nothing in the room is taller than a thrown knife flies except the walls.
// - THE ARENA CAMERA. The fight stays in the angled overhead view (its verbs are overhead verbs), but framed as an
//   arena: focus() holds the whole room in frame and leans toward the two fighters, frame() is how tight (wide for the
//   fight, a push-in on the Chef for his entrance and his fall). index.html's camera target and atmosphere.js's `galley`
//   zone read them. While Santa is in the room the two camera-side walls (the transom and the engine-aisle bulkhead)
//   are cut down to a parapet (the dollhouse cut: cutWalls), so no part of the floor is behind a wall.
// - THE CHEF. A fictional straight-to-VHS martial-arts yacht cook, nobody real: slicked-back black hair and a long
//   ponytail on a spring (it whips when he turns), tinted shades, a charcoal double-breasted coat, an oxblood wrap
//   apron cut like a hakama, a black sash and a white side towel. He stands side-on with an open guard hand and a
//   knife he cannot stop twirling. Jointed arms and legs, poses blended (POSES), shots for a cutscene (shots, pose).
// - THE KNIVES. Every thrown blade, his and Santa's, is a pooled visual: a big bright spinning blade, a glint that
//   flashes twice a turn, a swept arc, a tapered trail, a shadow on the deck under it and a fan of red lines on the
//   deck before he lets go. They end somewhere: stuck quivering in the butcher's board and the wood, clattering off
//   the stainless and the hull in sparks and skidding to rest on a counter or the deck, knocked out of the air by
//   Santa's own throw. Roll through one with empty hands and Santa CATCHES it; a blade lying on the deck can be
//   scooped up and whipped back.
//
// Kept from the launch polish (2026-12-03): the solid range island and the flaming trick shot across it, the aim line,
// the kitchen's air and noise, the Chef's synthesized voice, the receipt and its card, galley_chef_down /
// galley_receipt_found, and the #looseart preview of Luke's 4x8 sheets if assets/sprites_luke/characters/head_chef/
// {walk,action}.png are ever dropped in.
window.PortGalleyChef = (function () {
  'use strict';

  const GALLEY = {
    x0: 130, y0: 45, x1: 138, y1: 53,
    door: { x: 134, y: 44 },
    centre: { x: 134, y: 49 },
    // The Chef's mark: beyond the range from the door, so the first sight of him is across the burners.
    spawn: { x: 133.1, y: 50.6 },
    // Lit 6-burner gas stove range island in the open floor.
    // x0..y1: the flame zone over the burners (a thrown weapon inside it catches fire). The solid body is STOVE_BODY.
    stove: { x0: 131.6, x1: 134.4, y0: 48.2, y1: 49.6, cx: 133.0, cy: 48.9 },
    receiptAt: { x: 136.25, y: 45.34 },   // on the butcher's block, under his knife board
    // levels.js's "galley counters": wall tiles in the grid, floor in this page (extend)
    opened: [[131, 47], [132, 47], [133, 47], [135, 49], [136, 49]],
    // the two wall runs between the room and the camera: cut to a parapet while Santa is inside (cutWalls)
    cutH: 1.18,
  };
  // The island's body: what feet go round. w along x, d along y (the deck), h tall. THROW_H: how high a throw flies,
  // over every fixture in the room and under nothing but the walls. CHEF_R: the Chef's footprint.
  const STOVE_BODY = { w: 2.4, d: 1.05, h: 0.95 };
  const SB = { x0: GALLEY.stove.cx - STOVE_BODY.w / 2, x1: GALLEY.stove.cx + STOVE_BODY.w / 2,
    y0: GALLEY.stove.cy - STOVE_BODY.d / 2, y1: GALLEY.stove.cy + STOVE_BODY.d / 2 };
  const THROW_H = 1.05, CHEF_R = 0.32;
  // The fixtures: rectangles on the deck (x east, y south) with a height. Each is a collider (feet go round, a throw
  // goes over) and a top a clattering blade can come to rest on. All of them hug the two back walls the camera looks
  // at, except the two islands.
  const FIX = {
    hotline: { x0: 130.44, x1: 133.5, y0: 45.0, y1: 45.44, h: 0.92 },    // north wall, west of the door: the hot line
    west: { x0: 130.0, x1: 130.44, y0: 45.0, y1: 49.6, h: 0.92 },         // west wall: prep run and the sinks
    butcher: { x0: 135.5, x1: 137.0, y0: 45.0, y1: 45.56, h: 0.9 },       // north wall, east of the door: the butcher's block
    crate: { x0: 137.22, x1: 137.94, y0: 45.03, y1: 45.75, h: 0.7 },      // dry stores, under the sconce
    prep: { x0: 135.45, x1: 136.85, y0: 47.3, y1: 48.15, h: 0.92 },       // the second island: stainless, a maple top
    range: { x0: SB.x0, x1: SB.x1, y0: SB.y0, y1: SB.y1, h: STOVE_BODY.h },
  };
  const BLOCK_TOP = FIX.butcher.h;   // the butcher block's top: the receipt lies on it
  // The six burners, deck coordinates: west to east, back (north) then front of each pair.
  const BURNERS = [];
  for (let bx = -1; bx <= 1; bx++) for (const bz of [-0.24, 0.24]) BURNERS.push({ x: GALLEY.stove.cx + bx * 0.72, y: GALLEY.stove.cy + bz });
  // What floats over each pickup: short enough to read at a glance from above.
  const LABELS = { knife: 'KNIFE', pin: 'ROLLING PIN', skillet: 'SKILLET', cleaver: 'CLEAVER' };
  // Blows that land: [play.impact kind (its hitstop, shake and camera punch), slow-mo seconds on top].
  const FEEL = { tap: ['jab', 0], thrown: ['throw', 0], heavy: ['shiv', 0.2], santa: ['caught', 0], ignite: ['jab', 0], ko: ['shiv', 0.7] };
  // A weapon that crossed the range: bonus damage on top of its own, times mult, then a burn of `tick` every half
  // second for `burn` s. One flaming trick shot is a little over half his health: it puts him into phase 2, a second
  // one finishes him. (It was 2.5x, and a burn of 9 that the stagger the fire itself caused multiplied by 2.5 again:
  // 240 damage against 210 health, so the first shot across the range ended the fight. To have that back: mult 2.5,
  // tick 9, and drop {flat: true} from the burn's damageChef.)
  const FLAME = { bonus: 26, mult: 1.25, tick: 6, burn: 3.6 };
  const RECEIPT = { reach: 0.95, pin: 0.45, walkOff: 0.8, read: 2.5, rearm: 1.5 };   // tiles and seconds, see the card's notes in create()

  const MAX_HP = 290;
  const INTRO_TIME = 3.6;   // his entrance: back turned, the turn (the ponytail's moment), the stance
  // Seconds into it: when he starts to turn and how long the turn takes, when he sinks into the stance, and the last
  // flourish of the knife. CAM_AZ: where the overhead camera stands, as an angle on the deck (camera.js: 42 degrees
  // round from south), so he can turn toward it.
  // The turn waits a second and a half: the camera takes that long to come in on him.
  const INTRO = { turn: 1.55, turnFor: 0.62, stance: 1.8, flourish: 2.65 };
  const CAM_AZ = Math.PI / 2 - 42 * Math.PI / 180;
  // The arena camera. The numbers are camera.js's zone tighten (negative is wider; it clamps at -.25 / .35).
  // The fight breathes with the two of them: `near` when they are at arm's length (sepNear tiles apart) out to `far`
  // with the room between them (sepFar), and the frame's middle goes from the room's middle toward the pair by
  // leanNear .. lean. intro / ko: the push-in on the Chef for his entrance and his fall (koHold seconds of it).
  // idle: Santa alone in the room. depth: tiles inside the door over which the view passes from following Santa to
  // holding the room.
  // at: the frame's middle when it holds the room. A tile north-west of the room's own middle (up the screen), so the
  // room sits low in the frame: a head at the far corner stays out from under the boss bar, feet at the near corner
  // out from under Santa's health.
  // koUp: his fall is framed this far (tiles) up the screen from where he lies, so he is below the two lines that
  // say he is down and not under them (straight up the screen is north-west on the deck).
  const CAM = { near: 0.13, far: -0.04, sepNear: 1.6, sepFar: 7, lean: 0.34, leanNear: 0.62,
    intro: 0.35, ko: 0.3, idle: 0.04, depth: 1.6, koHold: 2.4, at: { x: 133.1, y: 48.0 }, koUp: { x: -0.85, y: -0.95 } };

  const WEAPON_KINDS = [
    { id: 'knife', name: 'BUTCHER KNIFE', dmg: 28, speed: 12.8, stun: 0.35, color: 0xe8f2fa, spin: 23, blade: true },
    { id: 'pin', name: 'ROLLING PIN', dmg: 26, speed: 10.6, stun: 1.15, color: 0xd4a36a, spin: 15, blade: false },
    { id: 'skillet', name: 'CAST-IRON SKILLET', dmg: 32, speed: 9.8, stun: 0.9, color: 0x30343c, spin: 11, blade: false },
    { id: 'cleaver', name: 'MEAT CLEAVER', dmg: 34, speed: 11.4, stun: 0.55, color: 0xf0f6ff, spin: 17, blade: true },
  ];
  const KIND = Object.fromEntries(WEAPON_KINDS.map(k => [k.id, k]));
  // What the Chef throws: steel only, a fan of knives, then a fan of cleavers.
  const CHEF_BLADES = ['knife', 'cleaver'];
  // Thrown steel after it lands. stick / rest: seconds a blade stays stuck or lying before it fades. catch: Santa
  // rolling through one of the Chef's blades with empty hands takes it out of the air. scoop: a blade lying on the deck
  // can be picked up (reach, tiles) after `arm` seconds. clash: Santa's throw knocks a Chef's blade out of the air.
  const STEEL = { stick: 7, rest: 6.5, catch: true, scoop: true, reach: 0.8, arm: 0.35, clash: 0.62 };

  // All four in the open and in plain view: clear of every fixture, more than a grab's reach from the door.
  const PICKUP_SPOTS = [
    { x: 131.3, y: 46.7, kind: 'pin' },
    { x: 136.9, y: 46.45, kind: 'knife' },
    { x: 131.2, y: 51.4, kind: 'skillet' },
    { x: 136.8, y: 51.3, kind: 'cleaver' },
  ];
  // The galley's own steward (levels.js: steward_2) walks the room until Santa comes in. His loop was drawn round
  // the old wall stubs and across the Chef's mark; this one keeps to the door end of the room, along the hot line and
  // round the prep island, clear of every fixture and well clear of the Chef, who now stands waiting by the range.
  // Tile coordinates, as levels.js writes them (extend adds the half tile): the first is where he starts.
  const STEWARD = { id: 'steward_2', points: [[130.5, 45.8], [134.35, 45.8], [134.35, 48.25], [136.9, 48.25], [136.9, 46.05]] };

  const RECEIPT_LINES = [
    'INVOICE #AB-0419   //   YACHT GALLEY PROVISIONING',
    '--------------------------------------------------',
    '  40 LB   MILK-FED VEAL (PRIME CUT)      $1,120.00',
    '   6 EA   SUCKLING PIGS (WHOLE, SMALL)     $840.00',
    '  12 CS   BABY CORN & "YOUNG GREENS"       $310.00',
    '  48 EA   "CHEESE PIZZA" (PRIVATE MENU)    $960.00',
    '  10 PK   "SPECIAL JERKY" (HOUSE CURED)    $185.00',
    '   8 TR   PIGS IN A BLANKET (VIP TRAY)     $290.00',
    '--------------------------------------------------',
    'BILLED TO: LITTLE ST. NICK HOLDINGS',
    'NOTE: "UPPER DECK VIP ONLY. NO RECEIPTS ABOVE DECK."',
  ];

  // ---- extend(level): called by index.html straight after Levels.load, before the world, the yacht's walls, the
  // minimap and Stealth are built from the level, so all of them see the same open room. It changes this page's
  // loaded level and nothing else: levels.js (Luke's) is not edited and the 2D game keeps its counters.
  let opened = 0;
  function extend(level) {
    opened = 0;
    if (!level || !level.tiles || typeof Levels === 'undefined' || !Levels.TILES) return 0;
    const floor = Levels.TILES['.'];
    if (!floor) return 0;
    // Only on the floor this room is on: the door where the galley's door is, wall where its walls are.
    const t = (x, y) => (level.tiles[y] && level.tiles[y][x]) || null;
    const door = t(GALLEY.door.x, GALLEY.door.y);
    if (!door || !door.door || !GALLEY.opened.every(([x, y]) => t(x, y))) return 0;
    for (const [x, y] of GALLEY.opened) {
      const was = t(x, y);
      if (was && was.solid && !was.door) { level.tiles[y][x] = floor; opened++; }
    }
    const steward = (level.guards || []).find(g => g.id === STEWARD.id);
    if (steward && steward.patrol && steward.patrol.points) {
      steward.patrol.points = STEWARD.points.map(([x, y]) => ({ x: x + 0.5, y: y + 0.5 }));
      steward.x = steward.patrol.points[0].x; steward.y = steward.patrol.points[0].y;
    }
    return opened;
  }

  // ---- Self-contained Web Audio SFX (blade scrape, clang, whoosh, flame ignition, sizzle, chime)
  let _ctx = null;
  function audioCtx() {
    if (_ctx) return _ctx;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) _ctx = new AC();
    } catch (_) {}
    return _ctx;
  }
  function muted() {
    return !!(window.WE && WE.sfx && WE.sfx.isMuted && WE.sfx.isMuted());
  }
  // His recorded lines (Playtest 10: chef_intro_01 at the entrance, _02 at his first lunge, _03 at half health). One
  // throat for these too, as for the synthesized voice below: the line of a later beat cuts an earlier one short, and
  // an earlier one is not begun over a later one still being said (laterChefLine). His first lunge's line waits for
  // the half-health line, and for an entrance line that came late and is being said: see its caller. A line stops
  // when he does (knocked out, the fight put back), when his entrance is skipped (the entrance's own), and when Santa
  // goes down; a hidden tab holds it, as it holds the game's own sound, and it is taken up again on return; and it
  // follows the AUDIO switch.
  let chefVo = null, chefVoRank = 0;   // the line being said, and which beat's it is (1-3)
  let chefVoAt = 0, chefVoHid = 0;     // when it last began to sound (when it was asked for, until it does), and when a hidden tab put it on hold (ms; 0: it is not on hold)
  function stopChefVo() {
    const el = chefVo;
    if (!el) return;
    chefVo = null; chefVoRank = 0; chefVoHid = 0;
    try { el.pause(); el.removeAttribute('src'); el.load(); } catch (_) {}   // emptied: nothing (a media key, say) starts it again
  }
  // Is a line of a later beat than this one still being said, to be heard? Not one the browser itself has paused or
  // that has run out, one nobody hears (AUDIO switched off under it), or one that has had its own length and four
  // seconds more since it last began to sound (since it was asked for, if it never has: a file that does not arrive
  // keeps no lunge waiting for ever). One held under a hidden tab is still being said: it goes on when the tab is
  // shown, and its seconds are not counted meanwhile.
  function laterChefLine(rank) {
    const el = chefVo;
    if (!el || chefVoRank <= rank || el.ended || el.muted || (el.paused && !chefVoHid)) return false;
    return (chefVoHid || performance.now()) - chefVoAt < ((el.duration > 0 && isFinite(el.duration) ? el.duration : 8) + 4) * 1000;
  }
  // The tab hidden: the line is held where it is. Shown again: it goes on from there (as its caption does, whose
  // clock is the game's and stood still too). One the browser itself had paused is left as it is.
  function holdChefVo(hidden) {
    const el = chefVo;
    if (!el) return;
    try {
      if (hidden) { if (!chefVoHid && !el.paused) { chefVoHid = performance.now(); el.pause(); } }
      else if (chefVoHid) { chefVoAt += performance.now() - chefVoHid; chefVoHid = 0; if (!el.ended) { const p = el.play(); if (p && p.catch) p.catch(() => {}); } }
    } catch (_) {}
  }
  function playChefVo(stem, hasB = false) {
    if (typeof window.Audio !== 'function') return;
    const P3 = window.Port3D;
    if (P3 && ((P3.death && P3.death.active) || (P3.sack && P3.sack.dead))) return;   // nothing new over his death: its slow motion, or SANTA DOWN
    const rank = +(/_(\d+)$/.exec(stem) || [])[1] || 1;
    if (laterChefLine(rank)) return;
    stopChefVo();   // (before the AUDIO test: a beat that comes with AUDIO off still ends the line before it, so no muted tail of that one comes back when AUDIO does)
    if (muted() || (typeof document !== 'undefined' && document.hidden)) return;
    try {
      const take = hasB && Math.random() < 0.5 ? 'b' : 'a';
      const el = new window.Audio((window.WE_ASSET_BASE || '') + `assets/audio/vo/${stem}_${take}.mp3`);
      el.volume = 0.9;
      const over = () => { if (chefVo === el) { chefVo = null; chefVoRank = 0; chefVoHid = 0; } };
      el.addEventListener('ended', over); el.addEventListener('error', over);
      el.addEventListener('playing', () => { if (chefVo === el) chefVoAt = performance.now(); });   // (its time is counted from when it begins to sound: a line late in arriving, or stalled, is not taken for one that has had its time)
      chefVo = el; chefVoRank = rank; chefVoAt = performance.now(); chefVoHid = 0;
      const p = el.play(); if (p && p.catch) p.catch(() => {});   // (refused or interrupted: it is still the line held, so every stop reaches it)
    } catch (_) {}
  }
  function sfxBladeScrape() {
    if (muted()) return;
    const c = audioCtx(); if (!c) return;
    if (c.state === 'suspended') c.resume().catch(() => {});
    const now = c.currentTime;
    [1680, 2520, 3940].forEach((freq, idx) => {
      const o = c.createOscillator(), g = c.createGain();
      o.type = idx === 0 ? 'sawtooth' : 'triangle';
      o.frequency.setValueAtTime(freq * 0.86, now);
      o.frequency.exponentialRampToValueAtTime(freq * 1.18, now + 0.14);
      o.frequency.exponentialRampToValueAtTime(freq * 0.94, now + 0.34);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.042 / (idx + 1), now + 0.025);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.36);
      o.connect(g); g.connect(c.destination);
      o.start(now); o.stop(now + 0.38);
    });
  }
  function sfxClang() {
    if (muted()) return;
    const c = audioCtx(); if (!c) return;
    if (c.state === 'suspended') c.resume().catch(() => {});
    const now = c.currentTime;
    [820, 1340, 2190, 3040].forEach((freq, idx) => {
      const o = c.createOscillator(), g = c.createGain();
      o.type = idx % 2 ? 'square' : 'triangle';
      o.frequency.setValueAtTime(freq, now);
      o.frequency.exponentialRampToValueAtTime(freq * 0.91, now + 0.22);
      g.gain.setValueAtTime(0.055 / (idx + 1), now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
      o.connect(g); g.connect(c.destination);
      o.start(now); o.stop(now + 0.25);
    });
  }
  function sfxWhoosh(pitch = 1) {
    if (muted()) return;
    const c = audioCtx(); if (!c) return;
    if (c.state === 'suspended') c.resume().catch(() => {});
    const now = c.currentTime;
    const len = Math.floor(c.sampleRate * 0.2);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = c.createBufferSource(); src.buffer = buf;
    const f = c.createBiquadFilter(); f.type = 'bandpass';
    f.frequency.setValueAtTime(900 * pitch, now);
    f.frequency.exponentialRampToValueAtTime(280 * pitch, now + 0.19);
    f.Q.value = 2.2;
    const g = c.createGain();
    g.gain.setValueAtTime(0.13, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.2);
    src.connect(f); f.connect(g); g.connect(c.destination);
    src.start(now);
  }
  function sfxIgnite() {
    if (muted()) return;
    const c = audioCtx(); if (!c) return;
    if (c.state === 'suspended') c.resume().catch(() => {});
    const now = c.currentTime;
    const len = Math.floor(c.sampleRate * 0.42);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 0.7);
    const src = c.createBufferSource(); src.buffer = buf;
    const f = c.createBiquadFilter(); f.type = 'lowpass';
    f.frequency.setValueAtTime(1600, now);
    f.frequency.exponentialRampToValueAtTime(340, now + 0.4);
    const g = c.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.22, now + 0.04);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);
    src.connect(f); f.connect(g); g.connect(c.destination);
    src.start(now);
  }
  function sfxCounterChime() {
    if (muted()) return;
    const c = audioCtx(); if (!c) return;
    if (c.state === 'suspended') c.resume().catch(() => {});
    const now = c.currentTime;
    [587.3, 880, 1174.7].forEach((freq, i) => {
      const o = c.createOscillator(), g = c.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(freq, now + i * 0.035);
      g.gain.setValueAtTime(0.0001, now + i * 0.035);
      g.gain.linearRampToValueAtTime(0.07, now + i * 0.035 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.035 + 0.26);
      o.connect(g); g.connect(c.destination);
      o.start(now + i * 0.035); o.stop(now + i * 0.035 + 0.28);
    });
  }
  // A running context to make noise in, or null (muted, no Web Audio, or the browser has not let it start).
  function live() {
    if (muted()) return null;
    const c = audioCtx(); if (!c) return null;
    if (c.state === 'suspended') c.resume().catch(() => {});
    return c;
  }
  const noiseBufs = new WeakMap();   // one second of white noise per context, shared by every voice and the kitchen bed
  function noiseBuf(c) {
    let b = noiseBufs.get(c);
    if (!b) {
      b = c.createBuffer(1, c.sampleRate, c.sampleRate);
      const d = b.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      noiseBufs.set(c, b);
    }
    return b;
  }
  // Grease hitting hot iron: a bright spit of noise. size 1 is a weapon catching fire, .5 a stray pop.
  function sfxSizzle(size = 1) {
    const c = live(); if (!c) return;
    const now = c.currentTime, dur = 0.16 + 0.3 * size;
    const src = c.createBufferSource(); src.buffer = noiseBuf(c); src.loop = true;
    const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 3400;
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 0.9;
    bp.frequency.setValueAtTime(7200, now); bp.frequency.exponentialRampToValueAtTime(4200, now + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.085 * size, now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    src.connect(hp); hp.connect(bp); bp.connect(g); g.connect(c.destination);
    src.start(now, Math.random() * 0.5); src.stop(now + dur + 0.02);
  }
  // A heavy body blow: a short low thud under whatever else the hit plays.
  function sfxThud(weight = 1) {
    const c = live(); if (!c) return;
    const now = c.currentTime;
    const o = c.createOscillator(), g = c.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(150, now); o.frequency.exponentialRampToValueAtTime(42, now + 0.16);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.3 * weight, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
    o.connect(g); g.connect(c.destination);
    o.start(now); o.stop(now + 0.24);
  }

  // ---- The Head Chef's voice. All synthesis, no files. A bellow is two detuned saws and a square an octave down (his
  // chest), roughened by a growl (the level wobbling at 30 to 60 Hz) and a soft clip, then shaped by three vowel
  // formants that glide from one vowel to the next. A breath of noise rides the same envelope.
  //   f: the pitch across the line, [[0..1 of it, Hz], ...]   v: its vowels, spread evenly   dur: seconds
  //   growl: [Hz, depth 0..1]   vib: [Hz, depth as a share of the pitch] (the panic's wobble)   breath: noise, 0..1
  //   sigh: the breath outlasts the voice (the KO)   snap: 0..1, how quickly it dies off (a grunt is all attack)
  const VOWEL = { AH: [730, 1090, 2440], AW: [600, 900, 2400], OH: [460, 820, 2500], UH: [380, 760, 2300], EH: [560, 1700, 2500] };
  const VOICE = {
    lunge: { dur: 0.46, gain: 0.2, f: [[0, 96], [0.3, 148], [1, 104]], v: ['UH', 'AH', 'AH'], growl: [47, 0.5], breath: 0.5 },
    throw: { dur: 0.2, gain: 0.14, f: [[0, 118], [0.5, 156], [1, 126]], v: ['UH', 'AH'], growl: [52, 0.35], breath: 0.6, snap: 0.5 },
    hurt: { dur: 0.25, gain: 0.2, f: [[0, 138], [0.25, 120], [1, 76]], v: ['AH', 'UH'], growl: [41, 0.45], breath: 0.4, snap: 0.75 },
    slam: { dur: 0.36, gain: 0.21, f: [[0, 118], [0.2, 104], [1, 62]], v: ['OH', 'UH'], growl: [36, 0.55], breath: 0.7, snap: 0.6 },
    chuckle: { dur: 0.13, gain: 0.13, f: [[0, 104], [1, 86]], v: ['EH', 'UH'], growl: [44, 0.5], breath: 0.5, snap: 0.6 },
    roar: { dur: 1.0, gain: 0.22, f: [[0, 82], [0.25, 126], [0.7, 112], [1, 74]], v: ['UH', 'AH', 'AH', 'AW'], growl: [38, 0.7], breath: 0.35 },
    panic: { dur: 1.15, gain: 0.19, f: [[0, 150], [0.2, 238], [0.55, 214], [0.75, 246], [1, 168]], v: ['AH', 'AH', 'EH', 'AH'], growl: [58, 0.3], vib: [9.5, 0.07], breath: 0.3 },
    ko: { dur: 1.6, gain: 0.22, f: [[0, 146], [0.18, 124], [0.6, 84], [1, 50]], v: ['OH', 'OH', 'UH', 'UH'], growl: [33, 0.6], breath: 0.9, sigh: true },
  };
  // Who talks over whom: he has one throat, so a grunt never cuts a roar short, and a roar does cut a grunt.
  const VOICE_RANK = { throw: 1, hurt: 1, chuckle: 1, lunge: 2, taunt: 2, slam: 3, roar: 4, panic: 4, ko: 5 };
  let clipCurve = null;
  function softClip() {
    if (!clipCurve) {
      clipCurve = new Float32Array(1024);
      for (let i = 0; i < 1024; i++) { const s = i / 511.5 - 1; clipCurve[i] = Math.tanh(s * 2.6); }
    }
    return clipCurve;
  }
  // One line of his, into `dest` at t0. pitch: a multiplier (each one lands a little differently). Works on any
  // BaseAudioContext, so a headless check can render it offline (PortGalleyChef.renderVoice).
  function bellow(c, dest, t0, spec, pitch = 1) {
    const dur = spec.dur, end = t0 + dur, at = k => t0 + k * dur;
    const stops = [];
    const mix = c.createGain(); mix.gain.value = 0.8;
    [['sawtooth', 1, 0.5], ['sawtooth', 1.011, 0.36], ['square', 0.5, 0.2]].forEach(([type, mul, level]) => {
      const o = c.createOscillator(); o.type = type;
      spec.f.forEach(([k, hz], i) => {
        const v = Math.max(20, hz * pitch * mul);
        if (i === 0) o.frequency.setValueAtTime(v, t0); else o.frequency.exponentialRampToValueAtTime(v, at(k));
      });
      const g = c.createGain(); g.gain.value = level;
      o.connect(g); g.connect(mix); stops.push(o);
    });
    if (spec.vib) {   // the wobble of a man on fire: every partial moves together, so it is one voice shaking
      const l = c.createOscillator(), lg = c.createGain();
      l.frequency.value = spec.vib[0]; lg.gain.value = 1200 * Math.log2(1 + spec.vib[1]);
      l.connect(lg); for (const o of stops) lg.connect(o.detune);
      stops.push(l);
    }
    const am = c.createGain(), depth = spec.growl ? spec.growl[1] : 0;
    am.gain.value = 1 - depth * 0.5;
    if (depth > 0) {
      const l = c.createOscillator(), lg = c.createGain();
      l.type = 'sawtooth'; l.frequency.value = spec.growl[0] * (0.92 + 0.16 * Math.random()); lg.gain.value = depth * 0.5;
      l.connect(lg); lg.connect(am.gain); stops.push(l);
    }
    const shaper = c.createWaveShaper(); shaper.curve = softClip();
    mix.connect(am); am.connect(shaper);
    const env = c.createGain();
    const attack = Math.min(0.03, dur * 0.12), hold = at(1 - (spec.snap == null ? 0.3 : spec.snap));
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.linearRampToValueAtTime(1, t0 + attack);
    env.gain.setValueAtTime(1, Math.max(t0 + attack, hold));
    env.gain.exponentialRampToValueAtTime(0.0001, end);
    // the mouth: three resonances that slide from vowel to vowel, and his chest under them
    const vowels = spec.v.map(name => VOWEL[name] || VOWEL.AH), last = Math.max(1, vowels.length - 1);
    [[7, 1], [9, 0.62], [10, 0.3]].forEach(([q, level], i) => {
      const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = q;
      vowels.forEach((vw, n) => { if (n === 0) bp.frequency.setValueAtTime(vw[i], t0); else bp.frequency.linearRampToValueAtTime(vw[i], at(n / last)); });
      const g = c.createGain(); g.gain.value = level * 2.4;
      shaper.connect(bp); bp.connect(g); g.connect(env);
    });
    const chest = c.createBiquadFilter(); chest.type = 'lowpass'; chest.frequency.value = 250;
    const chestGain = c.createGain(); chestGain.gain.value = 0.55;
    shaper.connect(chest); chest.connect(chestGain); chestGain.connect(env);
    const out = c.createBiquadFilter(); out.type = 'lowpass'; out.frequency.value = 3600;
    const level = c.createGain(); level.gain.value = spec.gain;
    env.connect(out); out.connect(level); level.connect(dest);
    if (spec.breath) {
      const n = c.createBufferSource(); n.buffer = noiseBuf(c); n.loop = true;
      const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1500; bp.Q.value = 0.7;
      const g = c.createGain(), tail = spec.sigh ? 0.45 : 0;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(spec.breath * 0.11, t0 + attack);
      g.gain.setValueAtTime(spec.breath * (spec.sigh ? 0.16 : 0.07), Math.max(t0 + attack, hold));
      g.gain.exponentialRampToValueAtTime(0.0001, end + tail);
      n.connect(bp); bp.connect(g); g.connect(out);
      n.start(t0, Math.random() * 0.5); n.stop(end + tail + 0.03);
    }
    for (const o of stops) { o.start(t0); o.stop(end + 0.04); }
    return dur;
  }
  // A line as a list of bellows: the taunt is three chuckles, each a little lower.
  function voiceParts(kind) {
    if (kind === 'taunt') return [[0, VOICE.chuckle, 1], [0.16, VOICE.chuckle, 0.93], [0.33, VOICE.chuckle, 0.86]];
    return VOICE[kind] ? [[0, VOICE[kind], 1]] : [];
  }
  let voiceUntil = 0, voiceRank = 0, voiceSaid = [];
  function chefVoice(kind) {
    voiceSaid.push(kind); if (voiceSaid.length > 24) voiceSaid.shift();   // what he was asked to say (headless checks), heard or not
    const c = live(); if (!c) return false;
    const now = c.currentTime, rank = VOICE_RANK[kind] || 1;
    if (now < voiceUntil && rank <= voiceRank) return false;
    const pitch = 0.94 + Math.random() * 0.12;
    let len = 0;
    for (const [delay, spec, mul] of voiceParts(kind)) len = Math.max(len, delay + bellow(c, c.destination, now + delay, spec, pitch * mul));
    voiceUntil = now + len * 0.8; voiceRank = rank;
    return true;
  }
  // Headless check: one line rendered offline. Resolves to {kind, seconds, peak, rms, finite}.
  function renderVoice(kind) {
    const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    const parts = voiceParts(kind);
    if (!OAC || !parts.length) return Promise.resolve(null);
    const seconds = Math.max(...parts.map(([delay, spec]) => delay + spec.dur)) + (parts.some(p => p[1].sigh) ? 0.5 : 0.1);
    const c = new OAC(1, Math.ceil(seconds * 44100), 44100);
    for (const [delay, spec, mul] of parts) bellow(c, c.destination, delay, spec, mul);
    return c.startRendering().then(buf => {
      const d = buf.getChannelData(0);
      let peak = 0, sum = 0, finite = true;
      for (let i = 0; i < d.length; i++) { const s = d[i]; if (!Number.isFinite(s)) { finite = false; break; } const a = Math.abs(s); if (a > peak) peak = a; sum += s * s; }
      return { kind, seconds, peak, rms: Math.sqrt(sum / d.length), finite, samples: d };
    });
  }

  // ---- The kitchen's own noise: grease spitting on the range and the burners' low roar, as one quiet bed whose
  // level follows how near Santa is. Built the first time it is wanted and the context is running, then only its
  // two gains ever change. Nothing plays muted, paused, out of the sneak, or with the tab hidden.
  // It is told its level by every frame of the game (tick), and by nothing else: so it is on a dead man's handle.
  // A full-screen video stops the frames altogether (index.html asks PortVideos.hold() before anything else, and the
  // CONTINUE? card after it holds them too), and this is not sound.js's context, so the video's hush never reached it:
  // Santa killed by the range, and the grease went on spitting under his death video and over the card (measured: the
  // same level as in the fight, for as long as they were up). Not told for a quarter of a second (BED_HANDLE, bedTold),
  // it goes quiet by itself; the first frame back tells it again. A frame that slow in play costs a dip nobody hears.
  const BED_HANDLE = { quiet: 250, every: 100 };   // ms without a frame before it fades; how often that is looked at
  let bed = null, bedLevel = -1, bedTold = 0;
  function kitchenBed(level) {
    bedTold = performance.now();
    level = Math.max(0, Math.min(1.5, level || 0));
    if (muted() || (typeof document !== 'undefined' && document.hidden)) level = 0;
    if (!bed) {
      if (!(level > 0)) return;
      const c = audioCtx();
      if (!c) return;
      if (c.state !== 'running') { if (c.state === 'suspended') c.resume().catch(() => {}); return; }
      // two seconds of spit: noise that swells and dies at random, so it crackles instead of hissing
      const len = c.sampleRate * 2, buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
      let pop = 0;
      for (let i = 0; i < len; i++) {
        if (Math.random() < 0.0009) pop = 0.6 + Math.random() * 0.4;
        pop *= 0.9993;
        d[i] = (Math.random() * 2 - 1) * (0.3 + 0.7 * pop);
      }
      const spit = c.createBufferSource(); spit.buffer = buf; spit.loop = true;
      const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 3600;
      const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 6400; bp.Q.value = 0.6;
      const spitGain = c.createGain(); spitGain.gain.value = 0;
      spit.connect(hp); hp.connect(bp); bp.connect(spitGain); spitGain.connect(c.destination);
      const roar = c.createBufferSource(); roar.buffer = noiseBuf(c); roar.loop = true; roar.playbackRate.value = 0.5;
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 210; lp.Q.value = 0.8;
      const roarGain = c.createGain(); roarGain.gain.value = 0;
      roar.connect(lp); lp.connect(roarGain); roarGain.connect(c.destination);
      spit.start(); roar.start();
      bed = { c, spitGain, roarGain };
    }
    if (Math.abs(level - bedLevel) < 0.02 && !(level === 0 && bedLevel !== 0)) return;
    bedLevel = level;
    const t = bed.c.currentTime;
    try {
      bed.spitGain.gain.setTargetAtTime(level * 0.022, t, 0.12);
      bed.roarGain.gain.setTargetAtTime(level * 0.05, t, 0.18);
    } catch (_) {}
  }
  if (typeof document !== 'undefined' && document.addEventListener) {
    document.addEventListener('visibilitychange', () => { if (document.hidden) kitchenBed(0); holdChefVo(document.hidden); });
  }
  if (typeof setInterval === 'function') setInterval(() => { if (bed && bedLevel > 0 && performance.now() - bedTold > BED_HANDLE.quiet) kitchenBed(0); }, BED_HANDLE.every);

  // ---- Small canvas textures for the set dressing and the aim line (drawn once, a few kilobytes each)
  function canvasTexture(THREE, w, h, draw, pixel = true) {
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    draw(cv.getContext('2d'), w, h);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    if (pixel) { tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.NearestFilter; tex.generateMipmaps = false; }
    return tex;
  }
  // Black-and-white galley tile, cols x rows checks, each a shade off its neighbours, with a brass edge and old grease.
  function checkerTexture(THREE, cols, rows) {
    const px = 24;
    return canvasTexture(THREE, cols * px, rows * px, (c, w, h) => {
      let seed = 7;
      const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
        const white = (i + j) % 2 === 0, k = Math.floor(rnd() * 14);
        c.fillStyle = white ? `rgb(${226 + k}, ${221 + k}, ${205 + k})` : `rgb(${18 + k}, ${19 + k}, ${24 + k})`;
        c.fillRect(i * px, j * px, px, px);
        c.fillStyle = white ? 'rgba(120, 110, 90, .28)' : 'rgba(0, 0, 0, .5)';   // grout: a line on two sides of each tile
        c.fillRect(i * px, j * px, px, 1); c.fillRect(i * px, j * px, 1, px);
      }
      for (let n = 0; n < 9; n++) {   // grease the mop never got
        const gx = rnd() * w, gy = rnd() * h, r = 8 + rnd() * 16;
        const g = c.createRadialGradient(gx, gy, 1, gx, gy, r);
        g.addColorStop(0, 'rgba(70, 48, 20, .34)'); g.addColorStop(1, 'rgba(70, 48, 20, 0)');
        c.fillStyle = g; c.fillRect(gx - r, gy - r, r * 2, r * 2);
      }
      c.strokeStyle = '#b3945a'; c.lineWidth = 4; c.strokeRect(2, 2, w - 4, h - 4);
      c.strokeStyle = '#3a2c14'; c.lineWidth = 1; c.strokeRect(5, 5, w - 10, h - 10);
    });
  }
  // The aim line: chevrons pointing along +u, white (the material tints them) inside a dark edge that stays dark, so
  // the line reads on dark planks and on white tile alike. It tiles along u.
  function chevronTexture(THREE) {
    const tex = canvasTexture(THREE, 32, 16, (c, w, h) => {
      c.clearRect(0, 0, w, h);
      const arrow = (ox, width, style) => {
        c.strokeStyle = style; c.lineWidth = width; c.lineJoin = 'miter'; c.lineCap = 'butt';
        c.beginPath(); c.moveTo(ox - 7, 2); c.lineTo(ox + 1, h / 2); c.lineTo(ox - 7, h - 2); c.stroke();
      };
      for (const ox of [12, 28]) { arrow(ox, 6.5, 'rgba(6, 8, 14, .9)'); arrow(ox, 3.2, '#ffffff'); }
    });
    tex.wrapS = THREE.RepeatWrapping;
    return tex;
  }
  // A soft round glow fading to nothing at its edge. hollow: a ring of light instead (round the island's foot).
  function glowTexture(THREE, hollow) {
    return canvasTexture(THREE, 64, 64, (c, w, h) => {
      const g = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
      if (hollow) { g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(255,255,255,.05)'); g.addColorStop(0.78, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)'); }
      else { g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.45, 'rgba(255,255,255,.5)'); g.addColorStop(1, 'rgba(255,255,255,0)'); }
      c.fillStyle = g; c.fillRect(0, 0, w, h);
    }, false);
  }
  // A strip lying on the deck: local x runs 0..1 along it, z -.5..+.5 across. Scale it to length and width, turn it
  // with rotation.y = -heading. u is rewritten as the length changes (stripLength) so the chevrons keep their size.
  function stripGeometry(THREE) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, -0.5, 1, 0, -0.5, 1, 0, 0.5, 0, 0, 0.5]), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2));
    g.setIndex([0, 2, 1, 0, 3, 2]);
    return g;
  }
  function stripLength(mesh, len, perTile) {
    const uv = mesh.geometry.attributes.uv, u = Math.max(0.01, len * perTile);
    if (Math.abs(uv.getX(1) - u) < 1e-3) return;
    uv.setX(1, u); uv.setX(2, u); uv.needsUpdate = true;
  }

  // ---- Thrown steel (the overhaul): what a blade sounds like in the air and where it ends up. All synthesis, no files.
  // A struck piece of metal: a handful of inharmonic partials, each with its own decay.
  function ring(c, t0, freqs, dur, gain, type = 'sine') {
    freqs.forEach((f, i) => {
      const o = c.createOscillator(), g = c.createGain(), d = dur / (1 + i * 0.45);
      o.type = i === 0 ? type : 'sine';
      o.frequency.setValueAtTime(f, t0);
      o.frequency.exponentialRampToValueAtTime(f * 0.985, t0 + d);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(gain / (1 + i * 0.6), t0 + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
      o.connect(g); g.connect(c.destination);
      o.start(t0); o.stop(t0 + d + 0.02);
    });
  }
  // A short bright knock of noise round hz.
  function noiseTick(c, t0, hz, dur, gain) {
    const src = c.createBufferSource(); src.buffer = noiseBuf(c);
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = hz; bp.Q.value = 1.4;
    const g = c.createGain();
    g.gain.setValueAtTime(gain, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(bp); bp.connect(g); g.connect(c.destination);
    src.start(t0, Math.random() * 0.8); src.stop(t0 + dur + 0.02);
  }
  // The whirr of a blade turning over in the air: a band of noise chopped at the blade's turn, a thin singing edge on top.
  function sfxWhirl(turns = 3.6, pitch = 1) {
    const c = live(); if (!c) return;
    const now = c.currentTime, dur = 0.34;
    const src = c.createBufferSource(); src.buffer = noiseBuf(c); src.loop = true;
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 3.2;
    bp.frequency.setValueAtTime(2600 * pitch, now); bp.frequency.exponentialRampToValueAtTime(1500 * pitch, now + dur);
    const chop = c.createGain(); chop.gain.value = 0.55;
    const lfo = c.createOscillator(), lg = c.createGain();
    lfo.type = 'triangle'; lfo.frequency.value = turns * 2; lg.gain.value = 0.45;
    lfo.connect(lg); lg.connect(chop.gain);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, now); g.gain.linearRampToValueAtTime(0.085, now + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    src.connect(bp); bp.connect(chop); chop.connect(g); g.connect(c.destination);
    src.start(now, Math.random() * 0.5); src.stop(now + dur + 0.03); lfo.start(now); lfo.stop(now + dur + 0.03);
    const o = c.createOscillator(), og = c.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(5200 * pitch, now); o.frequency.exponentialRampToValueAtTime(3600 * pitch, now + 0.22);
    og.gain.setValueAtTime(0.0001, now); og.gain.linearRampToValueAtTime(0.022, now + 0.012); og.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
    o.connect(og); og.connect(c.destination); o.start(now); o.stop(now + 0.26);
  }
  // Steel into wood: the thunk, then the handle singing as it quivers.
  function sfxStick() {
    const c = live(); if (!c) return;
    const now = c.currentTime;
    const o = c.createOscillator(), g = c.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(210, now); o.frequency.exponentialRampToValueAtTime(64, now + 0.09);
    g.gain.setValueAtTime(0.0001, now); g.gain.linearRampToValueAtTime(0.26, now + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
    o.connect(g); g.connect(c.destination); o.start(now); o.stop(now + 0.16);
    noiseTick(c, now, 1400, 0.05, 0.12);
    const w = c.createOscillator(), wg = c.createGain(), vib = c.createOscillator(), vg = c.createGain();
    w.type = 'triangle'; w.frequency.value = 470 + Math.random() * 90;
    vib.frequency.value = 31; vg.gain.value = 26; vib.connect(vg); vg.connect(w.frequency);
    wg.gain.setValueAtTime(0.0001, now + 0.01); wg.gain.linearRampToValueAtTime(0.05, now + 0.03); wg.gain.exponentialRampToValueAtTime(0.0001, now + 0.62);
    w.connect(wg); wg.connect(c.destination);
    w.start(now + 0.01); w.stop(now + 0.64); vib.start(now + 0.01); vib.stop(now + 0.64);
  }
  // Steel on steel, or on the deck: one bright strike. level: how hard (a bounce is a quieter one); heavy: a cleaver
  // or a skillet rings lower than a knife.
  function sfxClink(level = 1, heavy = false) {
    const c = live(); if (!c) return;
    const now = c.currentTime, k = (heavy ? 0.6 : 1) * (0.92 + Math.random() * 0.18);
    ring(c, now, [2150 * k, 3380 * k, 5210 * k, 7400 * k], 0.08 + 0.16 * level, 0.05 * level, 'triangle');
    noiseTick(c, now, 4200 * k, 0.03 + 0.02 * level, 0.07 * level);
  }
  // Two blades meeting in the air: the brightest sound in the room.
  function sfxClash() {
    const c = live(); if (!c) return;
    const now = c.currentTime;
    ring(c, now, [1760, 2890, 4310, 6130, 8200], 0.58, 0.075, 'triangle');
    noiseTick(c, now, 5200, 0.07, 0.16);
  }
  // A copper pot knocked on its hook.
  function sfxPot() {
    const c = live(); if (!c) return;
    const now = c.currentTime, k = 0.85 + Math.random() * 0.4;
    ring(c, now, [640 * k, 1212 * k, 1967 * k], 0.42, 0.034, 'triangle');
  }
  // A bottle on the shelf, gone.
  function sfxGlass() {
    const c = live(); if (!c) return;
    const now = c.currentTime;
    noiseTick(c, now, 6500, 0.2, 0.13); noiseTick(c, now + 0.05, 3800, 0.16, 0.07);
    ring(c, now, [3100, 4700, 6900], 0.13, 0.03);
  }
  // Santa takes a blade out of the air: the slap of the handle in his glove, then the steel singing.
  function sfxCatch() {
    const c = live(); if (!c) return;
    const now = c.currentTime;
    noiseTick(c, now, 900, 0.06, 0.2);
    ring(c, now + 0.03, [1320, 1980, 2640], 0.5, 0.05, 'triangle');
  }

  // ---- More small canvas textures (the overhaul's room and its steel). Drawn once.
  function seeded(seed) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
  // The galley deck: quarry tile, two to the game tile each way, dark enough that a bright blade reads over it and a
  // charcoal coat still stands off it under his lamp. Rubber mats where the cooks stand, a drain, old grease.
  function deckTexture(THREE, tiles = 8) {
    const px = 32, n = tiles * 2;
    const tex = canvasTexture(THREE, n * px, n * px, (c, w, h) => {
      const rnd = seeded(11);
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const k = Math.floor(rnd() * 12) - 6, alt = (i + j) % 2 === 0;
        c.fillStyle = alt ? `rgb(${62 + k}, ${78 + k}, ${84 + k})` : `rgb(${50 + k}, ${66 + k}, ${73 + k})`;
        c.fillRect(i * px, j * px, px, px);
        c.fillStyle = 'rgba(190, 215, 220, .07)'; c.fillRect(i * px + 2, j * px + 2, px - 5, 2);   // a wet edge on every tile
        c.fillStyle = 'rgba(16, 24, 28, .85)'; c.fillRect(i * px, j * px, px, 1); c.fillRect(i * px, j * px, 1, px);   // grout
      }
      // rubber mats: along the hot line, along the sinks, round the range (deck coordinates to canvas: 64 px a tile)
      const T = px * 2, mat = (x, y, mw, mh) => {
        c.fillStyle = 'rgba(14, 16, 20, .9)'; c.fillRect(x * T, y * T, mw * T, mh * T);
        c.strokeStyle = 'rgba(70, 78, 86, .9)'; c.lineWidth = 2; c.strokeRect(x * T + 3, y * T + 3, mw * T - 6, mh * T - 6);
        c.fillStyle = 'rgba(64, 72, 80, .55)';
        for (let yy = 8; yy < mh * T - 6; yy += 8) for (let xx = 8 + (yy % 16 ? 4 : 0); xx < mw * T - 6; xx += 8) c.fillRect(x * T + xx, y * T + yy, 3, 2);
      };
      mat(0.6, 0.5, 2.8, 0.55); mat(0.5, 1.3, 0.55, 3.2);
      // the range's apron: darker tile inside a brass inlay
      const ax = (SB.x0 - GALLEY.x0 - 0.5) * T, ay = (SB.y0 - GALLEY.y0 - 0.45) * T, aw = (STOVE_BODY.w + 1) * T, ah = (STOVE_BODY.d + 0.9) * T;
      c.fillStyle = 'rgba(10, 12, 16, .42)'; c.fillRect(ax, ay, aw, ah);
      c.strokeStyle = '#b3945a'; c.lineWidth = 3; c.strokeRect(ax + 1.5, ay + 1.5, aw - 3, ah - 3);
      c.strokeStyle = 'rgba(58, 44, 20, .9)'; c.lineWidth = 1; c.strokeRect(ax + 5.5, ay + 5.5, aw - 11, ah - 11);
      for (let s = 0; s < 22; s++) {   // grease the mop never got, and scorch round the range
        const near = s < 12, gx = near ? ax + rnd() * aw : rnd() * w, gy = near ? ay + rnd() * ah : rnd() * h, r = 10 + rnd() * 22;
        const g = c.createRadialGradient(gx, gy, 1, gx, gy, r);
        g.addColorStop(0, near ? 'rgba(20, 12, 6, .42)' : 'rgba(70, 48, 20, .22)'); g.addColorStop(1, 'rgba(20, 12, 6, 0)');
        c.fillStyle = g; c.fillRect(gx - r, gy - r, r * 2, r * 2);
      }
      // the scupper drain, mid deck toward the stern
      const dx = 4.6 * T, dy = 6.3 * T;
      c.fillStyle = '#15191d'; c.fillRect(dx - 13, dy - 13, 26, 26);
      c.fillStyle = '#8a8f8c'; for (let k = -9; k <= 9; k += 6) c.fillRect(dx - 11, dy + k - 1, 22, 2);
      c.strokeStyle = '#b3945a'; c.lineWidth = 2; c.strokeRect(dx - 13, dy - 13, 26, 26);
    });
    return tex;
  }
  // Brushed stainless: light, streaked the way the sheet was rolled, with a bright lip along the top.
  function steelTexture(THREE, dark = false) {
    return canvasTexture(THREE, 64, 64, (c, w, h) => {
      const rnd = seeded(dark ? 5 : 3), base = dark ? 96 : 168;
      c.fillStyle = `rgb(${base}, ${base + 10}, ${base + 18})`; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 90; i++) {
        const y = Math.floor(rnd() * h), a = 0.05 + rnd() * 0.12;
        c.fillStyle = rnd() > 0.5 ? `rgba(255,255,255,${a})` : `rgba(20,30,40,${a})`;
        c.fillRect(Math.floor(rnd() * w), y, 8 + rnd() * 40, 1);
      }
      c.fillStyle = 'rgba(255,255,255,.5)'; c.fillRect(0, 0, w, 3);
      c.fillStyle = 'rgba(10,16,22,.45)'; c.fillRect(0, h - 3, w, 3);
    });
  }
  // The back walls: glazed tile in the galley's sea green, a darker course along the foot. It repeats along the wall.
  function wallTileTexture(THREE) {
    const tex = canvasTexture(THREE, 128, 128, (c, w, h) => {
      const rnd = seeded(23);
      c.fillStyle = '#34443f'; c.fillRect(0, 0, w, h);
      for (let j = 0; j < 8; j++) for (let i = -1; i < 4; i++) {
        const k = Math.floor(rnd() * 16) - 8, x = i * 32 + (j % 2 ? 16 : 0), y = j * 16;
        c.fillStyle = j >= 7 ? `rgb(${44 + k}, ${60 + k}, ${58 + k})` : `rgb(${112 + k}, ${148 + k}, ${134 + k})`;
        c.fillRect(x + 1, y + 1, 30, 14);
        c.fillStyle = 'rgba(235, 255, 245, .22)'; c.fillRect(x + 2, y + 2, 28, 2);
      }
    });
    tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.ClampToEdgeWrapping;
    return tex;
  }
  // End-grain maple: the butcher's block and the prep island's top.
  function blockTexture(THREE) {
    return canvasTexture(THREE, 64, 64, (c, w, h) => {
      const rnd = seeded(31), tones = ['#c79c5e', '#b88a4c', '#d3aa6a', '#ad7f45'];
      for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) {
        c.fillStyle = tones[Math.floor(rnd() * tones.length)]; c.fillRect(i * 8, j * 8, 8, 8);
        c.fillStyle = 'rgba(70, 40, 14, .5)'; c.fillRect(i * 8, j * 8, 8, 1); c.fillRect(i * 8, j * 8, 1, 8);
      }
      for (let s = 0; s < 14; s++) { c.fillStyle = 'rgba(60, 30, 10, .35)'; c.fillRect(rnd() * w, rnd() * h, 6 + rnd() * 18, 1); }   // a thousand cuts
      c.fillStyle = 'rgba(110, 16, 22, .3)'; c.beginPath(); c.ellipse(40, 26, 12, 7, 0.4, 0, Math.PI * 2); c.fill();
    });
  }
  // A provisions crate: slats, a frame, a stencil.
  function crateTexture(THREE) {
    return canvasTexture(THREE, 64, 64, (c, w, h) => {
      const rnd = seeded(41);
      for (let j = 0; j < 4; j++) { const k = Math.floor(rnd() * 20); c.fillStyle = `rgb(${150 + k}, ${108 + k}, ${62 + k})`; c.fillRect(0, j * 16, w, 15); c.fillStyle = '#4a3018'; c.fillRect(0, j * 16 + 15, w, 1); }
      c.strokeStyle = '#6b4722'; c.lineWidth = 6; c.strokeRect(3, 3, w - 6, h - 6);
      c.fillStyle = 'rgba(30, 20, 10, .8)'; c.font = 'bold 9px monospace'; c.textAlign = 'center';
      c.fillText('PROVISIONS', w / 2, 30); c.fillText('L.S.N. GALLEY', w / 2, 42);
    });
  }
  // A four-point glint: what a turning blade throws back at the lamps.
  function glintTexture(THREE) {
    return canvasTexture(THREE, 64, 64, (c, w, h) => {
      const m = w / 2;
      const g = c.createRadialGradient(m, m, 0, m, m, m * 0.5);
      g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g; c.fillRect(0, 0, w, h);
      c.fillStyle = 'rgba(255,255,255,.95)';
      c.beginPath(); c.moveTo(m, 0); c.lineTo(m + 3, m - 3); c.lineTo(w, m); c.lineTo(m + 3, m + 3); c.lineTo(m, h); c.lineTo(m - 3, m + 3); c.lineTo(0, m); c.lineTo(m - 3, m - 3); c.closePath(); c.fill();
    }, false);
  }
  // A streak of light: nothing at u = 0 (its tail), solid from halfway to u = 1 (its head, most of which the blade
  // itself is lying on); across it (v) a hard solid core down the middle, a softer wake either side of that and a
  // short fade at the edge. It is drawn as paint, not as glow (a glow is lost on a lit counter and on the range): a
  // white crescent behind a turning blade, a white wake behind a flying one.
  function streakTexture(THREE) {
    return canvasTexture(THREE, 64, 32, (c, w, h) => {
      const img = c.createImageData(w, h);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const u = x / (w - 1), v = Math.abs((y + 0.5) / h - 0.5) * 2;
        const along = Math.pow(Math.min(1, u / 0.5), 1.4);
        const across = v < 0.26 ? 1 : v < 0.6 ? 0.7 : 0.7 * Math.max(0, 1 - (v - 0.6) / 0.4);
        const i = (y * w + x) * 4; img.data[i] = img.data[i + 1] = img.data[i + 2] = 255; img.data[i + 3] = Math.round(255 * along * across);
      }
      c.putImageData(img, 0, 0);
    }, false);
  }
  // A soft dark blot: the shadow a thing in the air throws straight down on the deck.
  function blotTexture(THREE) {
    return canvasTexture(THREE, 32, 32, (c, w, h) => {
      const g = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
      g.addColorStop(0, 'rgba(0,0,0,.85)'); g.addColorStop(0.55, 'rgba(0,0,0,.45)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g; c.fillRect(0, 0, w, h);
    }, false);
  }
  // A flat arc in the xz plane, from angle 0 back to -span: u runs 1 (the blade's edge now) to 0 (where it was), v
  // from the streak's soft edge at the inner radius to its solid middle at the outer one, so the crescent is hard
  // and bright along the path of the point and fades in toward the hand. The streak texture on it is the blade's
  // swept light.
  function arcGeometry(THREE, r0, r1, span, n = 14) {
    const pos = [], uv = [], idx = [];
    for (let i = 0; i <= n; i++) {
      const k = i / n, a = -span * k, cs = Math.cos(a), sn = Math.sin(a);
      pos.push(sn * r0, 0, cs * r0, sn * r1, 0, cs * r1);
      uv.push(1 - k, 0, 1 - k, 0.5);
      if (i < n) { const b = i * 2; idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
    g.setIndex(idx);
    return g;
  }

  // ---- Scenery materials. The engine's x-ray (visuals.js: a second pass that draws Santa, and here the Chef and his
  // blades, through whatever hides them) needs to know which pixels are scenery and which are a character's own.
  // scenery(m): solid set dressing, a character behind it shows through as a silhouette.
  // figure(m): a character's own surface, never x-rayed by his own far side.
  function scenery(THREE, m) {
    m.stencilWrite = true; m.stencilRef = 0; m.stencilFunc = THREE.AlwaysStencilFunc; m.stencilZPass = THREE.ReplaceStencilOp;
    return m;
  }
  function figure(THREE, m) {
    m.stencilWrite = true; m.stencilRef = 1; m.stencilFunc = THREE.AlwaysStencilFunc; m.stencilZPass = THREE.ReplaceStencilOp;
    return m;
  }
  const XRAY_LAYER = 7;   // visuals.js's silhouette layer
  function xray(root) { root.traverse(o => { if (o.isMesh && !o.userData.noXray) o.layers.enable(XRAY_LAYER); }); return root; }

  // ---- A set builder: boxes and cylinders gathered by material and merged, so a room full of fixtures costs a draw
  // call a material, not one a part. add(material, geometry, x, y, z, rx, ry, rz, sx, sy, sz); build(group) makes
  // the meshes. Geometries are used up (pass a fresh one each time).
  function setBuilder(THREE) {
    const lots = new Map(), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(),
      p = new THREE.Vector3(), s = new THREE.Vector3();
    function add(mat, geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
      const g = geo.index ? geo.toNonIndexed() : geo;
      if (g !== geo) geo.dispose();
      e.set(rx, ry, rz); q.setFromEuler(e); p.set(x, y, z); s.set(sx, sy, sz);
      g.applyMatrix4(m4.compose(p, q, s));
      if (!lots.has(mat)) lots.set(mat, []);
      lots.get(mat).push(g);
      return api;
    }
    const box = (mat, w, h, d, x, y, z, ry = 0, rx = 0, rz = 0) => add(mat, new THREE.BoxGeometry(w, h, d), x, y, z, rx, ry, rz);
    const cyl = (mat, rt, rb, h, x, y, z, seg = 10, rx = 0, ry = 0, rz = 0) => add(mat, new THREE.CylinderGeometry(rt, rb, h, seg), x, y, z, rx, ry, rz);
    const ball = (mat, r, x, y, z, sx = 1, sy = 1, sz = 1) => add(mat, new THREE.SphereGeometry(r, 10, 8), x, y, z, 0, 0, 0, sx, sy, sz);
    function build(group, shadows = true) {
      const out = [];
      for (const [mat, parts] of lots) {
        let n = 0; for (const g of parts) n += g.attributes.position.count;
        const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2);
        let o = 0;
        for (const g of parts) {
          pos.set(g.attributes.position.array, o * 3);
          if (g.attributes.normal) nor.set(g.attributes.normal.array, o * 3);
          if (g.attributes.uv) uv.set(g.attributes.uv.array, o * 2);
          o += g.attributes.position.count; g.dispose();
        }
        const merged = new THREE.BufferGeometry();
        merged.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        merged.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
        merged.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
        const mesh = new THREE.Mesh(merged, mat);
        mesh.castShadow = shadows && !mat.transparent && !mat.userData.noShadow; mesh.receiveShadow = !mat.isMeshBasicMaterial;
        group.add(mesh); out.push(mesh);
      }
      lots.clear();
      return out;
    }
    const api = { add, box, cyl, ball, build };
    return api;
  }

  // ---- The Head Chef (the overhaul). A fictional straight-to-VHS martial-arts yacht cook: an archetype, nobody real,
  // no real likeness. What has to read from the overhead camera, at ninety pixels tall, is the outline: jet hair
  // slicked back into a long ponytail (a chain on a spring, simulated in create()), tinted shades, a charcoal
  // double-breasted coat with the sleeves rolled, an oxblood wrap apron cut long and pleated like a hakama, a black
  // sash, a white side towel, and a knife. Local +z is the way he faces, +x his left, the root at his feet.
  // Jointed: hips and knees, shoulders and elbows, the waist, the neck. applyPose() turns a POSES entry into the rig.
  // tail: the ponytail's links, crown to tip (each one's radius), tailSeg long each: it hangs to the small of his back.
  const CHEF = { scale: 1.12, thigh: 0.43, shin: 0.49, hipY: 0.92, waistY: 0.94,
    tail: [0.062, 0.06, 0.057, 0.053, 0.048, 0.041, 0.031], tailSeg: 0.112 };
  function buildChefMesh(THREE) {
    const root = new THREE.Group();
    const inkMat = figure(THREE, new THREE.MeshBasicMaterial({ color: 0x07060c, side: THREE.BackSide }));
    function outlined(mesh, scale = 1.06) {
      const o = new THREE.Mesh(mesh.geometry, inkMat);
      o.scale.setScalar(scale);
      mesh.add(o);
      return mesh;
    }
    // 4-band stepped cel-shading gradient matching PortToon / characters on deck
    const gradData = new Uint8Array([
      118, 118, 118, 255,
      168, 168, 168, 255,
      216, 216, 216, 255,
      255, 255, 255, 255,
    ]);
    const gradTex = new THREE.DataTexture(gradData, 4, 1);
    gradTex.magFilter = gradTex.minFilter = THREE.NearestFilter;
    gradTex.generateMipmaps = false;
    gradTex.needsUpdate = true;

    const toon = (color, opts = {}) => figure(THREE, new THREE.MeshToonMaterial({ color, gradientMap: gradTex, ...opts }));
    const flat = (color, opts = {}) => figure(THREE, new THREE.MeshBasicMaterial({ color, ...opts }));
    const tex = (w, h, draw) => {
      const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
      draw(cv.getContext('2d'), w, h);
      const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
      t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false;
      return t;
    };
    // The coat, wrapped once round the chest: its middle (u = .5) is his front. Double-breasted, two rows of steel
    // buttons, oxblood piping down the flap's edge, a bandolier of throwing knives across it, a small gold crest.
    const coatTex = tex(128, 128, (c, w, h) => {
      c.fillStyle = '#2b2f3a'; c.fillRect(0, 0, w, h);
      c.fillStyle = '#232630'; c.fillRect(0, 0, 20, h); c.fillRect(108, 0, 20, h);   // the back, a shade down
      c.fillStyle = '#343a47'; c.beginPath(); c.moveTo(44, 0); c.lineTo(88, 0); c.lineTo(82, h); c.lineTo(46, h); c.closePath(); c.fill();   // the flap
      c.strokeStyle = '#a32330'; c.lineWidth = 3; c.beginPath(); c.moveTo(88, 0); c.lineTo(82, h); c.stroke();
      c.strokeStyle = '#14161c'; c.lineWidth = 2; c.beginPath(); c.moveTo(44, 0); c.lineTo(46, h); c.stroke();
      for (let r = 0; r < 4; r++) for (const bx of [55, 75]) {
        c.fillStyle = '#10121a'; c.beginPath(); c.arc(bx, 26 + r * 25, 5.5, 0, Math.PI * 2); c.fill();
        c.fillStyle = '#dfe5ee'; c.beginPath(); c.arc(bx, 26 + r * 25, 4, 0, Math.PI * 2); c.fill();
        c.fillStyle = '#ffffff'; c.fillRect(bx - 2, 24 + r * 25 - 1, 2, 2);
      }
      // the bandolier: shoulder to hip, three handles and their steel
      c.save(); c.translate(64, 64); c.rotate(-0.72);
      c.fillStyle = '#0f1014'; c.fillRect(-9, -78, 18, 156);
      c.strokeStyle = '#3c4150'; c.lineWidth = 1; c.strokeRect(-8.5, -78, 17, 156);
      for (const sy of [-34, -6, 22]) { c.fillStyle = '#5a3a22'; c.fillRect(-6, sy, 12, 9); c.fillStyle = '#eef4fb'; c.fillRect(-5, sy + 9, 10, 11); c.fillStyle = '#9aa6b4'; c.fillRect(-5, sy + 18, 10, 2); }
      c.restore();
      c.fillStyle = '#e0b85a'; c.fillRect(36, 20, 7, 2); c.fillRect(38, 16, 3, 10);   // the crest
    });
    // The wrap apron: oxblood, pleated. One turn round him, the split at his front (u = 0 / 1).
    const apronTex = tex(128, 64, (c, w, h) => {
      c.fillStyle = '#74202a'; c.fillRect(0, 0, w, h);
      for (let x = 0; x < w; x += 8) { c.fillStyle = (x / 8) % 2 ? 'rgba(40, 6, 12, .55)' : 'rgba(150, 60, 66, .28)'; c.fillRect(x, 0, 2, h); }
      c.fillStyle = 'rgba(30, 4, 8, .5)'; c.fillRect(0, h - 7, w, 7);
      c.fillStyle = '#9c3440'; c.fillRect(0, h - 9, w, 2);
      c.fillStyle = 'rgba(20, 4, 6, .6)'; c.fillRect(0, 0, w, 5);
    });

    const coat = toon(0x2b2f3a, { emissive: 0x0b0c12 });
    const coatFrontMat = figure(THREE, new THREE.MeshToonMaterial({ map: coatTex, gradientMap: gradTex, emissive: 0x0b0c12 }));
    const apronMat = figure(THREE, new THREE.MeshToonMaterial({ map: apronTex, gradientMap: gradTex, side: THREE.DoubleSide, emissive: 0x1c0508 }));
    const skin = toon(0xcf9d7c);
    const pantsMat = toon(0x15171d);
    const bootMat = toon(0x0d0e12, { emissive: 0x06070a });
    const hairMat = toon(0x10111c, { emissive: 0x06070e });
    const sheenMat = flat(0x2f3757);            // the comb lines: light caught in the gel
    // Jet hair on a charcoal coat over a dark deck is three blacks. So the hair is rimmed: a hull a little larger than
    // it, seen from inside, in the cold blue of the strip lights. It is the gel's shine, and it is what draws the
    // ponytail against his back from any side.
    const hairRim = figure(THREE, new THREE.MeshBasicMaterial({ color: 0x7088c8, side: THREE.BackSide }));
    const rimmed = (mesh, scale) => { const o = new THREE.Mesh(mesh.geometry, hairRim); o.scale.setScalar(scale); mesh.add(o); return mesh; };
    const tieMat = flat(0xe02433);              // the ponytail's band
    const sashMat = toon(0x0e0f14);
    const pipeMat = flat(0xa32330);
    const towelMat = toon(0xece7d9, { emissive: 0x2a2924 });
    const steel = flat(0xf2f8ff);               // unlit: a blade is never lost in a shadow
    const steelDim = flat(0x9aa8b6);
    const handle = toon(0x4a2c1a);
    const gold = toon(0xffd266, { emissive: 0x5c3e08 });
    const lensMat = flat(0x1c1408);             // the shades. create() turns them red when he is angry
    const glintMat = flat(0xfff6dc);
    const mouthMat = flat(0x3a1c14);

    // 3D articulated rig (hidden automatically if Luke's head_chef sprite sheets exist)
    const rig3d = new THREE.Group();
    rig3d.scale.setScalar(CHEF.scale);
    root.add(rig3d);
    const body = new THREE.Group();   // everything above the deck: sinks as his knees bend
    rig3d.add(body);

    // Legs: thigh on the hip, shin and boot on the knee.
    function makeLeg(side) {
      const leg = new THREE.Group(); leg.position.set(side * 0.115, CHEF.hipY, 0);
      const thigh = outlined(new THREE.Mesh(new THREE.CylinderGeometry(0.108, 0.09, CHEF.thigh, 10), pantsMat));
      thigh.position.y = -CHEF.thigh / 2; thigh.castShadow = true; leg.add(thigh);
      const shin = new THREE.Group(); shin.position.y = -CHEF.thigh; leg.add(shin);
      const knee = new THREE.Mesh(new THREE.SphereGeometry(0.092, 8, 6), pantsMat); shin.add(knee);
      const calf = outlined(new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.07, 0.36, 10), pantsMat));
      calf.position.y = -0.18; shin.add(calf);
      const bootShaft = outlined(new THREE.Mesh(new THREE.CylinderGeometry(0.086, 0.09, 0.13, 10), bootMat));
      bootShaft.position.set(0, -0.385, 0.006); shin.add(bootShaft);
      const bootSole = outlined(new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.15, 4, 8), bootMat));
      bootSole.rotation.x = Math.PI / 2; bootSole.scale.set(1.12, 1.0, 0.72);
      bootSole.position.set(0, -0.44, 0.06); shin.add(bootSole);
      body.add(leg);
      return { leg, shin };
    }
    const L = makeLeg(1), R = makeLeg(-1);

    // The wrap apron hangs from the waist to the shin, on the body (it stays upright while the torso leans).
    const apron = new THREE.Group(); apron.position.set(0, CHEF.waistY + 0.02, 0);
    const skirt = outlined(new THREE.Mesh(new THREE.CylinderGeometry(0.235, 0.33, 0.66, 16, 1, true, 0.2, Math.PI * 2 - 0.4), apronMat), 1.035);
    skirt.scale.set(1, 1, 0.8); skirt.position.y = -0.33; skirt.castShadow = true;
    apron.add(skirt);
    body.add(apron);

    // Torso: turns at the waist.
    const torso = new THREE.Group(); torso.position.y = CHEF.waistY;
    body.add(torso);
    const hips = outlined(new THREE.Mesh(new THREE.CylinderGeometry(0.215, 0.2, 0.14, 12), pantsMat), 1.05);
    hips.scale.set(1.02, 1.0, 0.72); hips.position.y = -0.05; torso.add(hips);
    const torsoPts = [
      new THREE.Vector2(0.01, 0.00), new THREE.Vector2(0.215, 0.00), new THREE.Vector2(0.225, 0.10),
      new THREE.Vector2(0.262, 0.26), new THREE.Vector2(0.305, 0.40), new THREE.Vector2(0.298, 0.47),
      new THREE.Vector2(0.20, 0.53), new THREE.Vector2(0.09, 0.56), new THREE.Vector2(0.01, 0.56),
    ];
    const chest = outlined(new THREE.Mesh(new THREE.LatheGeometry(torsoPts, 16, Math.PI), coatFrontMat), 1.05);   // phi starts at his back: u = .5 is his front
    chest.scale.set(1.0, 1.0, 0.7); chest.castShadow = true; torso.add(chest);
    // the sash: a wide black band, its knot on his left hip, two tails that swing
    const sash = outlined(new THREE.Mesh(new THREE.CylinderGeometry(0.236, 0.236, 0.1, 16), sashMat), 1.04);
    sash.scale.set(1.02, 1.0, 0.74); sash.position.y = 0.045; torso.add(sash);
    const sashKnot = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), sashMat);
    sashKnot.position.set(0.2, 0.04, 0.09); torso.add(sashKnot);
    const sashTails = new THREE.Group(); sashTails.position.set(0.21, 0.02, 0.09);
    for (const [dx, len, rz] of [[0, 0.3, 0.1], [0.045, 0.24, 0.3]]) {
      const tail = new THREE.Mesh(new THREE.BoxGeometry(0.055, len, 0.016), sashMat);
      tail.position.set(dx, -len / 2, 0); tail.rotation.z = rz; sashTails.add(tail);
    }
    torso.add(sashTails);
    // the side towel, tucked into the sash on his right: the one white thing on him
    const towel = new THREE.Group(); towel.position.set(-0.2, 0.03, 0.1);
    const cloth = outlined(new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.3, 0.028), towelMat), 1.08);
    cloth.position.y = -0.15; towel.add(cloth);
    for (const sy of [-0.22, -0.26]) { const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.124, 0.014, 0.032), pipeMat); stripe.position.y = sy; towel.add(stripe); }
    torso.add(towel);
    // a cleaver in a loop at the small of his back
    const hung = new THREE.Group(); hung.position.set(0.06, -0.02, -0.185); hung.rotation.z = 0.25;
    const hungBlade = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.21, 0.014), steelDim); hungBlade.position.y = -0.14; hung.add(hungBlade);
    const hungGrip = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.13, 0.03), handle); hungGrip.position.set(-0.05, 0.03, 0); hung.add(hungGrip);
    torso.add(hung);
    // the collar: a band standing off the neck, piped
    const collar = outlined(new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.115, 0.06, 12, 1, true), coat), 1.08);
    collar.position.y = 0.575; torso.add(collar);
    const collarPipe = new THREE.Mesh(new THREE.TorusGeometry(0.103, 0.01, 4, 14), pipeMat);
    collarPipe.rotation.x = Math.PI / 2; collarPipe.position.y = 0.606; torso.add(collarPipe);

    // Head: turns on the neck.
    const head = new THREE.Group(); head.position.set(0, 0.585, 0.005);
    torso.add(head);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.076, 0.1, 8), skin); neck.position.y = 0.03; head.add(neck);
    const skullAt = new THREE.Vector3(0, 0.215, 0.012);
    const skull = outlined(new THREE.Mesh(new THREE.SphereGeometry(0.185, 14, 12), skin));
    skull.scale.set(0.9, 1.06, 0.97); skull.position.copy(skullAt); skull.castShadow = true; head.add(skull);
    const jaw = new THREE.Mesh(new THREE.SphereGeometry(0.118, 10, 8), skin);
    jaw.scale.set(1.04, 0.72, 1.0); jaw.position.set(0, 0.1, 0.052); head.add(jaw);
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.034, 0.08, 6), skin);
    nose.rotation.x = Math.PI * 0.42; nose.position.set(0, 0.19, 0.2); head.add(nose);
    for (const s of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.036, 6, 5), skin); ear.scale.set(0.5, 1, 0.8); ear.position.set(s * 0.166, 0.2, 0); head.add(ear);
      const burn = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.085, 0.045), hairMat); burn.position.set(s * 0.158, 0.2, 0.062); head.add(burn);
      const brow = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.018, 0.022), hairMat);
      brow.position.set(s * 0.068, 0.262, 0.166); brow.rotation.z = s * -0.24; head.add(brow);
    }
    const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.011, 0.012), mouthMat); mouth.position.set(0, 0.105, 0.166); head.add(mouth);
    // the hair: a cap from the brow over the crown to the nape, tipped back off the forehead, with the comb's lines in it
    const hair = rimmed(new THREE.Mesh(new THREE.SphereGeometry(0.198, 14, 10, 0, Math.PI * 2, 0, 1.72), hairMat), 1.06);
    hair.scale.set(0.93, 1.07, 1.0); hair.position.copy(skullAt); hair.rotation.x = -0.46; hair.castShadow = true; head.add(hair);
    for (const [hx, r] of [[-0.075, 0.19], [0, 0.206], [0.075, 0.19]]) {
      const line = new THREE.Mesh(new THREE.TorusGeometry(r, 0.0055, 4, 12, Math.PI * 0.86), sheenMat);
      line.rotation.set(0, Math.PI / 2, 0); line.rotation.z = 0; line.scale.set(1, 1.07, 1);
      line.position.set(hx, skullAt.y + 0.004, skullAt.z - 0.035); line.rotation.x = -0.46 + 0.5; head.add(line);
    }
    const peak = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.09, 4), hairMat);
    peak.scale.set(1, 1, 0.5); peak.rotation.x = Math.PI - 0.5; peak.position.set(0, 0.345, 0.15); head.add(peak);
    // the shades: two tinted lenses under one bar, arms back to the ears, a glint in the corner of each
    const shades = new THREE.Group(); shades.position.set(0, 0.222, 0);
    const SHADES_REST = shades.position.clone();
    for (const s of [-1, 1]) {
      const lens = new THREE.Mesh(new THREE.BoxGeometry(0.092, 0.054, 0.02), lensMat);
      lens.position.set(s * 0.071, 0, 0.176); lens.rotation.y = s * 0.2; shades.add(lens);
      const rim = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.062, 0.012), inkMat.clone()); rim.material.side = THREE.FrontSide;
      rim.position.set(s * 0.071, 0, 0.17); rim.rotation.y = s * 0.2; shades.add(rim);
      const glint = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.011, 0.006), glintMat);
      glint.position.set(s * 0.071 - 0.022, 0.014, 0.188); glint.rotation.y = s * 0.2; shades.add(glint);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.014, 0.19), inkMat.clone()); arm.material.side = THREE.FrontSide;
      arm.position.set(s * 0.166, 0.012, 0.085); shades.add(arm);
    }
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.016, 0.02), inkMat.clone()); bar.material.side = THREE.FrontSide;
    bar.position.set(0, 0.03, 0.178); shades.add(bar);
    head.add(shades);
    // what is behind them, once they are knocked off: two crosses
    const koEyes = new THREE.Group(); koEyes.visible = false;
    for (const s of [-1, 1]) for (const rz of [0.75, -0.75]) {
      const x = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.014, 0.01), mouthMat);
      x.position.set(s * 0.07, 0.222, 0.172); x.rotation.z = rz; koEyes.add(x);
    }
    head.add(koEyes);
    // where the ponytail is tied: on the back of the crown, high enough to be seen over his shoulders from above
    const tailAnchor = new THREE.Object3D(); tailAnchor.position.set(0, 0.33, -0.175); head.add(tailAnchor);
    // the knot it is drawn through, on his head (the links below are the world's)
    const knot = rimmed(new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), hairMat), 1.22);
    knot.position.set(0, 0.325, -0.165); head.add(knot);
    const knotBand = new THREE.Mesh(new THREE.TorusGeometry(0.066, 0.02, 5, 12), tieMat);
    knotBand.position.set(0, 0.32, -0.172); knotBand.rotation.x = Math.PI / 2 - 0.75; head.add(knotBand);

    // The ponytail's links: world-space capsules, placed every frame by create()'s chain, each in its rim of light.
    // A red band where it is tied and another a hand from the tip.
    const tailGroup = new THREE.Group();
    const tailSegs = CHEF.tail.map((r, i) => {
      const seg = rimmed(new THREE.Mesh(new THREE.CapsuleGeometry(r * CHEF.scale, CHEF.tailSeg * CHEF.scale * 0.92, 3, 8), hairMat), 1 + 0.02 / r);
      seg.castShadow = true;
      if (i === 0 || i === CHEF.tail.length - 2) {
        const band = new THREE.Mesh(new THREE.CylinderGeometry(r * CHEF.scale * 1.42, r * CHEF.scale * 1.42, i ? 0.04 : 0.055, 8), tieMat);
        band.position.y = i ? 0 : CHEF.tailSeg * 0.34; seg.add(band);
      }
      tailGroup.add(seg);
      return seg;
    });

    // A blade for a hand: the long chef's knife he twirls, and the short throwing knives of the fan.
    function makeBlade(len, deep, withGrip = true) {
      const g = new THREE.Group();
      if (withGrip) {
        const grip = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.04, 0.14), handle); g.add(grip);
        const bolster = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.05, 0.022), steelDim); bolster.position.z = 0.078; g.add(bolster);
      }
      const shape = new THREE.Shape();
      shape.moveTo(0, deep * 0.5); shape.lineTo(len * 0.82, deep * 0.5); shape.quadraticCurveTo(len, deep * 0.4, len, 0);
      shape.quadraticCurveTo(len * 0.62, -deep * 0.62, 0, -deep * 0.5); shape.closePath();
      const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.012, bevelEnabled: false });
      geo.translate(0, 0, -0.006); geo.rotateY(-Math.PI / 2);   // length along +z, flat in the y-z plane
      const blade = new THREE.Mesh(geo, steel); blade.position.z = withGrip ? 0.088 : 0; g.add(blade);
      const spine = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.01, len * 0.8), steelDim); spine.position.set(0, deep * 0.5, (withGrip ? 0.088 : 0) + len * 0.41); g.add(spine);
      return g;
    }

    // Arms: sleeve on the shoulder, bare forearm and hand on the elbow. +1 is his left (the open guard hand, and the
    // hand the fan is thrown from), -1 his right (the knife).
    function makeArm(side) {
      const arm = new THREE.Group(); arm.position.set(side * 0.33, 0.455, 0);
      const shoulder = outlined(new THREE.Mesh(new THREE.SphereGeometry(0.108, 10, 8), coat)); shoulder.castShadow = true; arm.add(shoulder);
      const sleeve = outlined(new THREE.Mesh(new THREE.CylinderGeometry(0.094, 0.084, 0.25, 10), coat));
      sleeve.position.y = -0.125; arm.add(sleeve);
      const fore = new THREE.Group(); fore.position.y = -0.26; arm.add(fore);
      const cuff = outlined(new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.086, 0.075, 10), coat), 1.07); cuff.position.y = -0.012; fore.add(cuff);
      const cuffPipe = new THREE.Mesh(new THREE.TorusGeometry(0.089, 0.009, 4, 12), pipeMat); cuffPipe.rotation.x = Math.PI / 2; cuffPipe.position.y = -0.05; fore.add(cuffPipe);
      const forearm = outlined(new THREE.Mesh(new THREE.CapsuleGeometry(0.057, 0.17, 5, 8), skin));
      forearm.position.y = -0.16; forearm.castShadow = true; fore.add(forearm);
      const hand = outlined(new THREE.Mesh(new THREE.SphereGeometry(0.064, 8, 6), skin)); hand.position.y = -0.3; fore.add(hand);
      torso.add(arm);
      return { arm, fore };
    }
    const LA = makeArm(1), RA = makeArm(-1);
    // the guard hand: open, fingers together, a blade of its own
    const palm = outlined(new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.15, 0.092), skin), 1.1);
    palm.position.set(0, -0.385, 0.004); LA.fore.add(palm);
    // the fan: three throwing knives between the fingers of the raised hand (create() shows two or three)
    const fan = new THREE.Group(); fan.position.set(0, -0.36, 0.02); fan.visible = false;
    const fanBlades = [-0.42, 0, 0.42].map(a => {
      const b = makeBlade(0.3, 0.07, false);
      b.rotation.x = Math.PI / 2;   // length along -y: out past the hand, the way the forearm points
      const holder = new THREE.Group(); holder.rotation.x = a; holder.add(b); fan.add(holder);
      return holder;
    });
    LA.fore.add(fan);
    // the knife: on a pivot in his right fist. Pivot rotation.x: 0 hammer grip (blade forward), PI/2 in line with the
    // forearm (the thrust), PI reversed along the forearm. create() adds the twirl to it.
    const knife = new THREE.Group(); knife.position.set(0, -0.3, 0);
    knife.add(makeBlade(0.36, 0.085));
    RA.fore.add(knife);

    // Preview both loose Chef sheets with #looseart on HTTP, or directly from disk.
    const spriteState = { ready: false, walkTex: null, actionTex: null, mesh: null };
    const base = window.WE_ASSET_BASE || '../';
    const loader = new THREE.TextureLoader();
    const trySheet = (file) => new Promise(res => {
      loader.load(base + 'assets/sprites_luke/characters/head_chef/' + file, t => {
        t.colorSpace = THREE.SRGBColorSpace;
        t.magFilter = THREE.NearestFilter;
        t.minFilter = THREE.NearestFilter;
        t.repeat.set(0.25, 0.125);
        res(t);
      }, undefined, () => res(null));
    });
    if (window.WE_LOOSE_ART || location.protocol === 'file:') Promise.all([trySheet('walk.png'), trySheet('action.png')]).then(([wt, at]) => {
      if (wt && at) {
        spriteState.walkTex = wt;
        spriteState.actionTex = at;
        const sm = new THREE.SpriteMaterial({ map: wt, transparent: true, alphaTest: 0.1 });
        const sp = new THREE.Sprite(sm);
        sp.scale.set(2.35, 2.35, 1);
        sp.position.y = 1.15;
        root.add(sp);
        spriteState.mesh = sp;
        spriteState.ready = true;
        rig3d.visible = false;
        tailGroup.visible = false;
      }
    });

    // Ground ring, spotlight, stun halo, and active-fire aura!
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xff4030, transparent: true, opacity: 0.72, side: THREE.DoubleSide, depthWrite: false });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.6, 0.8, 28), ringMat);
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.04; ring.userData.noXray = true;
    root.add(ring);

    const light = new THREE.PointLight(0xffcf88, 3.2, 9);
    light.position.set(0, 2.5, 0);
    root.add(light);

    const stunHalo = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.045, 6, 18), gold);
    stunHalo.rotation.x = Math.PI / 2; stunHalo.position.set(0, 2.3, 0); stunHalo.visible = false; stunHalo.userData.noXray = true;
    root.add(stunHalo);

    // Rising fire flames group when Chef is ignited by a flaming thrown weapon!
    const fireGroup = new THREE.Group(); fireGroup.visible = false;
    const flameMats = [0xff4800, 0xff8c00, 0xffe040].map(c => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.85 }));
    const flames = [];
    for (let i = 0; i < 6; i++) {
      const f = new THREE.Mesh(new THREE.ConeGeometry(0.2 + (i % 2) * 0.08, 0.75 + (i % 3) * 0.25, 5), flameMats[i % 3]);
      f.position.set(Math.cos(i * 1.1) * 0.28, 0.85 + (i % 3) * 0.35, Math.sin(i * 1.1) * 0.28);
      f.userData.noXray = true; f.userData.glow = true;
      fireGroup.add(f);
      flames.push(f);
    }
    root.add(fireGroup);

    // The engine's x-ray: behind anything, he shows through as a silhouette, the way Santa does.
    xray(rig3d); xray(tailGroup);

    return { root, rig3d, body, spriteState, torso, head, apron, shades, SHADES_REST, koEyes, lensMat, towel, sashTails,
      leftArm: LA.arm, rightArm: RA.arm, leftFore: LA.fore, rightFore: RA.fore,
      leftLeg: L.leg, rightLeg: R.leg, leftShin: L.shin, rightShin: R.shin,
      knife, fan, fanBlades, tailAnchor, tailGroup, tailSegs, skullAt,
      ring, ringMat, light, stunHalo, fireGroup, flames };
  }

  // ---- His poses. Angles in radians on the rig's joints (three.js: a hanging limb swings FORWARD for a negative x):
  //   lean / twist / sway: the torso at the waist (x forward, y to his left, z sideways)   headY / headX: the neck
  //   lSh, lShZ, lEl: left shoulder (x swing, z out from the body), left elbow   rSh, rShZ, rEl: the right
  //   lHip, lKnee, rHip, rKnee: the legs (a knee only bends back: positive)   grip: the knife in his fist (see buildChefMesh)
  // create() blends from one to the next, so every change of mind is a movement and not a cut.
  const POSE0 = { lean: 0, twist: 0, sway: 0, headY: 0, headX: 0, lSh: 0, lShZ: 0.08, lEl: -0.12, rSh: 0, rShZ: -0.08, rEl: -0.12,
    lHip: 0, lKnee: 0.04, rHip: 0, rKnee: 0.04, grip: Math.PI };
  const POSES = {
    // at ease, his back to the door: one hand behind him, the other out at his side turning the knife over
    wait: { lSh: 0.42, lShZ: 0.12, lEl: -1.5, rSh: -0.18, rShZ: -0.5, rEl: -1.05, headX: -0.06, grip: 0 },
    // the stance: side-on, the open hand out in front, the knife low and reversed along the forearm
    stance: { lean: 0.12, twist: -0.55, headY: 0.5, lSh: -1.08, lShZ: 0.14, lEl: -0.55, rSh: -0.22, rShZ: -0.3, rEl: -1.2,
      lHip: -0.32, lKnee: 0.44, rHip: 0.28, rKnee: 0.3, grip: Math.PI },
    // coiled for the lunge: low, the guard hand pointing at Santa, the knife drawn back
    windup: { lean: -0.16, twist: -0.92, headY: 0.86, lSh: -1.36, lShZ: 0.05, lEl: -0.16, rSh: 0.55, rShZ: -0.5, rEl: -1.9,
      lHip: -0.18, lKnee: 0.6, rHip: 0.5, rKnee: 0.62, grip: Math.PI / 2 },
    // the lunge: everything behind the point
    dash: { lean: 0.62, twist: 0.55, headY: -0.42, headX: -0.3, lSh: 0.95, lShZ: 0.35, lEl: -0.3, rSh: -1.5, rShZ: -0.08, rEl: -0.06,
      lHip: 0.78, lKnee: 0.22, rHip: -0.95, rKnee: 0.7, grip: Math.PI / 2 },
    // the fan raised beside his head: this is the picture of what is about to be thrown
    fan: { lean: -0.2, twist: 0.5, headY: -0.42, lSh: -2.7, lShZ: 0.42, lEl: -0.85, rSh: -0.75, rShZ: -0.25, rEl: -1.1,
      lHip: 0.2, lKnee: 0.3, rHip: -0.3, rKnee: 0.4, grip: 0 },
    // and let go: the arm thrown straight out after them
    release: { lean: 0.38, twist: -0.62, headY: 0.5, lSh: -1.3, lShZ: 0.06, lEl: -0.04, rSh: 0.4, rShZ: -0.3, rEl: -0.6,
      lHip: -0.5, lKnee: 0.5, rHip: 0.45, rKnee: 0.25, grip: Math.PI },
    recover: { lean: 0.14, twist: -0.2, headY: 0.2, lSh: -0.45, lShZ: 0.12, lEl: -0.5, rSh: -0.3, rShZ: -0.2, rEl: -0.72,
      lHip: -0.1, lKnee: 0.2, rHip: 0.1, rKnee: 0.2, grip: Math.PI },
    // the knife swept across his body: a shot turned aside
    parry: { lean: 0.05, twist: 0.4, headY: -0.3, lSh: -0.5, lShZ: 0.2, lEl: -0.9, rSh: -1.55, rShZ: 0.55, rEl: -1.2,
      lHip: -0.25, lKnee: 0.35, rHip: 0.2, rKnee: 0.3, grip: 0 },
    stagger: { lean: 0.42, headX: 0.45, lSh: 0.25, lShZ: 0.5, lEl: -0.5, rSh: 0.3, rShZ: -0.5, rEl: -0.45,
      lHip: -0.22, lKnee: 0.5, rHip: 0.1, rKnee: 0.45, grip: Math.PI / 2 },
    // down: to his knees, then over onto his back (chefFrame lays him down)
    ko: { lean: 0.3, headX: 0.5, lSh: 0.5, lShZ: 0.7, lEl: -0.3, rSh: 0.45, rShZ: -0.7, rEl: -0.25,
      lHip: -0.75, lKnee: 1.75, rHip: -0.55, rKnee: 1.6, grip: Math.PI / 2 },
  };
  const poseOf = name => Object.assign({}, POSE0, POSES[name] || {});
  // Put a pose on the rig. He sinks by however far his bent legs no longer reach.
  function applyPose(mesh, P) {
    mesh.torso.rotation.set(P.lean, P.twist, P.sway);
    mesh.head.rotation.set(P.headX, P.headY, 0);
    mesh.leftArm.rotation.set(P.lSh, 0, P.lShZ); mesh.leftFore.rotation.x = P.lEl;
    mesh.rightArm.rotation.set(P.rSh, 0, P.rShZ); mesh.rightFore.rotation.x = P.rEl;
    mesh.leftLeg.rotation.x = P.lHip; mesh.leftShin.rotation.x = Math.max(0, P.lKnee);
    mesh.rightLeg.rotation.x = P.rHip; mesh.rightShin.rotation.x = Math.max(0, P.rKnee);
    const reach = (hip, knee) => CHEF.thigh * Math.cos(hip) + CHEF.shin * Math.cos(hip + Math.max(0, knee));
    mesh.body.position.y = Math.max(reach(P.lHip, P.lKnee), reach(P.rHip, P.rKnee)) - (CHEF.thigh + CHEF.shin);
    mesh.apron.rotation.x = P.lean * 0.35 + (P.lHip + P.rHip) * 0.12;
    mesh.apron.rotation.z = P.sway * 0.5;
    mesh.apron.scale.z = 1 + Math.min(0.55, Math.abs(P.lHip - P.rHip) * 0.3);   // the skirt opens as he strides
  }

  // ---- The galley (the overhaul). One open room. Everything in it is waist high and stands against the two back
  // walls the camera looks at (the hot line along the north one, the sinks and the walk-in along the west), except the
  // two islands: the range, and the prep island under its heat lamps. Copper hangs over the range and over the hot
  // line; steam comes off the stock pot and the sinks; the lamps are warm, the strip lights under the shelves are
  // cold, the oven is red. Static parts are merged by material (setBuilder); what moves is on its own:
  //   swingers: the hanging pots, the knives on the board and the heat lamps. They sway, and a blow sets them going.
  //   bottles:  the row at the back of the hot line. A blade that clatters in among them breaks one.
  //   steamers: where the steam comes from (create() has the pool).
  // BOARD: the knife board over the butcher's block, on the north wall. Wood: a thrown blade that reaches it stays in it.
  const BOARD = { x0: 135.55, x1: 136.95, h0: 0.94, h1: 2.14 };
  function buildKitchenSet(THREE) {
    const group = new THREE.Group(); group.name = 'galley-set';
    const S = m => scenery(THREE, m);
    const lam = (color, o = {}) => S(new THREE.MeshLambertMaterial(Object.assign({ color, flatShading: true }, o)));
    const steelTex = steelTexture(THREE, false);
    const steel = S(new THREE.MeshStandardMaterial({ map: steelTex, color: 0xdde5ec, metalness: 0.35, roughness: 0.4 }));
    const top = S(new THREE.MeshStandardMaterial({ map: steelTex, color: 0xf3f7fa, metalness: 0.25, roughness: 0.3 }));
    const steelDark = S(new THREE.MeshLambertMaterial({ map: steelTexture(THREE, true) }));
    const iron = lam(0x1b1e24);
    // Copper: no gloss (hung a hand above six burners, a glossy one burns out to white), its own warmth in the dark,
    // and a painted shine (copperShine) where a polished pan would have one.
    const copper = S(new THREE.MeshLambertMaterial({ color: 0xb46a34, emissive: 0x3e1c08 }));
    const copperShine = S(new THREE.MeshBasicMaterial({ color: 0xf2a86a }));
    const tin = lam(0xcfd8dc, { emissive: 0x20262a });
    const maple = S(new THREE.MeshLambertMaterial({ map: blockTexture(THREE) }));
    const darkWood = lam(0x5a3a1e);
    const crateMat = S(new THREE.MeshLambertMaterial({ map: crateTexture(THREE) }));
    const tile = S(new THREE.MeshLambertMaterial({ map: wallTileTexture(THREE) }));
    const white = lam(0xece7d9), sack = lam(0xcbb994), red = lam(0xb8242c), yellow = lam(0xe2b93a), herb = lam(0x4f8a3c);
    const fish = lam(0x9fb4c4, { emissive: 0x141c22 }), soup = lam(0xa8562a, { emissive: 0x2a1206 });
    const water = lam(0x3f7f8c, { emissive: 0x0c2a30 });
    const blade = S(new THREE.MeshBasicMaterial({ color: 0xf2f8ff }));
    const grip = lam(0x33200f);
    const hot = S(new THREE.MeshBasicMaterial({ color: 0xff6a22 }));       // a ring that is on
    const teal = S(new THREE.MeshBasicMaterial({ color: 0xa8fff0 }));      // the strip lights
    const led = S(new THREE.MeshBasicMaterial({ color: 0x4dff88 }));
    const redGlow = S(new THREE.MeshBasicMaterial({ color: 0xff3b20 }));
    const bulb = S(new THREE.MeshBasicMaterial({ color: 0xffe6b0 }));
    const ovenGlowMat = S(new THREE.MeshBasicMaterial({ color: 0xff3a1c })); ovenGlowMat.userData.glow = true;
    const coilMat = S(new THREE.MeshBasicMaterial({ color: 0xffb060 })); coilMat.userData.glow = true;
    const B = setBuilder(THREE);
    const bowl = r => new THREE.SphereGeometry(r, 10, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);

    // -- the deck: quarry tile wall to wall, a hair above the planks and under every shadow
    const deck = new THREE.Mesh(new THREE.PlaneGeometry(GALLEY.x1 - GALLEY.x0, GALLEY.y1 - GALLEY.y0), S(new THREE.MeshLambertMaterial({ map: deckTexture(THREE, 8) })));
    deck.rotation.x = -Math.PI / 2; deck.position.set((GALLEY.x0 + GALLEY.x1) / 2, 0.011, (GALLEY.y0 + GALLEY.y1) / 2); deck.receiveShadow = true;
    group.add(deck);

    // -- the two back walls: glazed tile, deck to deckhead (the door, x 134..135, is left alone)
    const panel = w => { const g = new THREE.PlaneGeometry(w, 2.4), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * w / 2.4); return g; };
    B.add(tile, panel(4), 132, 1.2, GALLEY.y0 + 0.006);
    B.add(tile, panel(3), 136.5, 1.2, GALLEY.y0 + 0.006);
    B.add(tile, panel(8), GALLEY.x0 + 0.006, 1.2, 49, 0, Math.PI / 2, 0);

    // -- the hot line: the north wall, west of the door
    const H = FIX.hotline, hx = (H.x0 + H.x1) / 2, hw = H.x1 - H.x0, hz = (H.y0 + H.y1) / 2, hd = H.y1 - H.y0;
    B.box(steel, hw, 0.8, hd - 0.05, hx, 0.46, hz - 0.025);
    B.box(iron, hw - 0.04, 0.07, hd - 0.12, hx, 0.035, hz - 0.03);
    B.box(top, hw, 0.06, hd + 0.03, hx + 0.03, H.h - 0.03, hz + 0.015);
    for (let i = 1; i < 5; i++) B.box(iron, 0.014, 0.7, 0.012, H.x0 + i * hw / 5, 0.46, H.y1 - 0.046);
    for (let i = 0; i < 5; i++) B.box(top, 0.22, 0.028, 0.03, H.x0 + (i + 0.5) * hw / 5, 0.76, H.y1 - 0.035);
    B.box(top, hw, 0.5, 0.02, hx, H.h + 0.27, GALLEY.y0 + 0.016);   // the splash behind it
    // the flat-top at the corner end: two rings on, the stock pot that never comes off, a copper sauteuse
    B.box(iron, 0.92, 0.03, 0.36, 131.0, H.h + 0.015, hz);
    for (const rx of [130.78, 131.22]) B.cyl(hot, 0.13, 0.13, 0.012, rx, H.h + 0.034, hz, 14);
    B.cyl(steel, 0.17, 0.165, 0.3, 130.78, H.h + 0.19, hz, 14);
    B.cyl(top, 0.18, 0.18, 0.02, 130.78, H.h + 0.34, hz, 14);
    B.cyl(soup, 0.155, 0.155, 0.012, 130.78, H.h + 0.345, hz, 14);
    for (const s of [-1, 1]) B.box(steel, 0.06, 0.02, 0.03, 130.78 + s * 0.2, H.h + 0.28, hz);
    B.cyl(copper, 0.15, 0.13, 0.07, 131.22, H.h + 0.075, hz, 12);
    B.cyl(tin, 0.135, 0.135, 0.01, 131.22, H.h + 0.108, hz, 12);
    B.box(copper, 0.04, 0.02, 0.26, 131.22, H.h + 0.1, hz + 0.26);
    // a board with the evening's tomatoes, a knife left on it, a stack of plates, the squeeze bottles
    B.box(maple, 0.5, 0.03, 0.3, 131.95, H.h + 0.015, hz + 0.06);
    B.ball(red, 0.05, 131.82, H.h + 0.07, hz + 0.02); B.ball(red, 0.045, 131.93, H.h + 0.066, hz + 0.11);
    B.box(herb, 0.12, 0.02, 0.08, 132.08, H.h + 0.04, hz);
    B.box(blade, 0.26, 0.006, 0.045, 131.98, H.h + 0.034, hz + 0.16); B.box(grip, 0.12, 0.02, 0.03, 132.17, H.h + 0.04, hz + 0.16);
    B.cyl(white, 0.13, 0.13, 0.11, 132.62, H.h + 0.055, hz + 0.05, 12);
    B.add(white, bowl(0.11), 132.62, H.h + 0.22, hz + 0.05);
    B.cyl(red, 0.03, 0.035, 0.14, 133.2, H.h + 0.07, hz + 0.1, 8); B.cyl(yellow, 0.03, 0.035, 0.14, 133.31, H.h + 0.07, hz + 0.06, 8);
    // over the flat-top: a rail of copper (the pans are swingers, below). Over the rest: a shelf of dry jars, the
    // strip light under its lip, and the ticket rail with tonight's orders
    B.box(iron, 1.5, 0.03, 0.03, 131.2, 2.0, GALLEY.y0 + 0.1);
    for (const bx of [130.5, 131.9]) B.box(iron, 0.03, 0.03, 0.1, bx, 2.0, GALLEY.y0 + 0.05);
    B.box(top, 1.5, 0.035, 0.24, 132.7, 1.6, GALLEY.y0 + 0.13);
    for (const sx of [132.0, 133.4]) B.box(iron, 0.03, 0.16, 0.2, sx, 1.51, GALLEY.y0 + 0.11);
    B.box(teal, 1.36, 0.03, 0.03, 132.7, 1.565, GALLEY.y0 + 0.235);
    for (const [jx, m, jh] of [[132.15, white, 0.2], [132.4, red, 0.16], [132.65, white, 0.22], [132.9, yellow, 0.14], [133.15, white, 0.18]]) B.cyl(m, 0.07, 0.07, jh, jx, 1.62 + jh / 2, GALLEY.y0 + 0.13, 10);
    B.box(top, 1.1, 0.03, 0.02, 132.75, 1.36, GALLEY.y0 + 0.035);
    for (let i = 0; i < 4; i++) B.box(white, 0.1, 0.15 + (i % 2) * 0.04, 0.006, 132.35 + i * 0.26, 1.27 - (i % 2) * 0.02, GALLEY.y0 + 0.04);

    // -- the west run: fish on ice, the dish rack, the two sinks
    const W = FIX.west, wz = (W.y0 + W.y1) / 2, wd = W.y1 - W.y0, wx = (W.x0 + W.x1) / 2, ww = W.x1 - W.x0;
    B.box(steel, ww - 0.05, 0.8, wd, wx - 0.025, 0.46, wz);
    B.box(iron, ww - 0.12, 0.07, wd - 0.04, wx - 0.03, 0.035, wz);
    B.box(top, ww + 0.03, 0.06, wd + 0.03, wx + 0.015, W.h - 0.03, wz + 0.015);
    for (let i = 1; i < 7; i++) B.box(iron, 0.012, 0.7, 0.014, W.x1 - 0.046, 0.46, W.y0 + i * wd / 7);
    for (let i = 0; i < 7; i++) B.box(top, 0.03, 0.028, 0.22, W.x1 - 0.035, 0.76, W.y0 + (i + 0.5) * wd / 7);
    B.box(top, 0.02, 0.5, wd, GALLEY.x0 + 0.016, W.h + 0.27, wz);
    B.box(white, 0.3, 0.03, 0.5, wx, W.h + 0.015, 45.95);
    B.add(fish, new THREE.SphereGeometry(0.06, 8, 6), wx - 0.03, W.h + 0.055, 45.84, 0, 0.2, 0, 0.8, 0.5, 2.6);
    B.add(fish, new THREE.SphereGeometry(0.06, 8, 6), wx + 0.04, W.h + 0.055, 46.05, 0, -0.25, 0, 0.8, 0.5, 2.4);
    B.ball(yellow, 0.04, wx + 0.06, W.h + 0.06, 46.26);
    B.box(iron, 0.34, 0.02, 0.62, wx, W.h + 0.01, 46.95);
    for (let i = 0; i < 6; i++) B.cyl(white, 0.12, 0.12, 0.016, wx, W.h + 0.13, 46.72 + i * 0.09, 12, Math.PI / 2 - 0.25);
    for (const sz of [47.85, 48.5]) { B.box(iron, 0.31, 0.012, 0.52, wx, W.h + 0.004, sz); B.box(water, 0.25, 0.012, 0.44, wx, W.h + 0.008, sz); }
    B.cyl(top, 0.02, 0.02, 0.3, W.x0 + 0.07, W.h + 0.15, 48.175, 8);
    B.box(top, 0.17, 0.024, 0.024, W.x0 + 0.15, W.h + 0.3, 48.175);
    B.add(steel, bowl(0.15), wx, W.h + 0.15, 49.2);
    B.cyl(water, 0.14, 0.14, 0.01, wx, W.h + 0.125, 49.2, 12);
    // on the wall over it: the knife strip, the clock, a shelf of bowls and its strip light
    B.box(iron, 0.02, 0.05, 1.3, GALLEY.x0 + 0.035, 1.5, 46.0);
    for (let i = 0; i < 6; i++) {
      const kz = 45.5 + i * 0.2, long = 0.2 + (i % 3) * 0.05;
      B.box(blade, 0.008, long, 0.03 + (i % 2) * 0.03, GALLEY.x0 + 0.05, 1.47 - long / 2, kz);
      B.box(grip, 0.022, 0.12, 0.034, GALLEY.x0 + 0.052, 1.53, kz);
    }
    B.cyl(iron, 0.19, 0.19, 0.02, GALLEY.x0 + 0.02, 2.0, 47.3, 16, 0, 0, Math.PI / 2);
    B.cyl(white, 0.17, 0.17, 0.03, GALLEY.x0 + 0.03, 2.0, 47.3, 16, 0, 0, Math.PI / 2);
    B.box(iron, 0.012, 0.11, 0.014, GALLEY.x0 + 0.05, 2.045, 47.3); B.box(iron, 0.012, 0.014, 0.09, GALLEY.x0 + 0.05, 2.0, 47.335);
    B.box(top, 0.24, 0.035, 1.7, GALLEY.x0 + 0.13, 1.6, 48.175);
    for (const sz of [47.45, 48.9]) B.box(iron, 0.2, 0.16, 0.03, GALLEY.x0 + 0.11, 1.51, sz);
    B.box(teal, 0.03, 0.03, 1.5, GALLEY.x0 + 0.235, 1.565, 48.175);
    for (const [sz, n] of [[47.6, 4], [47.95, 6], [48.35, 3]]) B.cyl(white, 0.11, 0.09, 0.035 * n, GALLEY.x0 + 0.13, 1.62 + 0.0175 * n, sz, 12);
    B.cyl(copper, 0.13, 0.11, 0.16, GALLEY.x0 + 0.13, 1.7, 48.75, 12);
    // the walk-in: two doors flush in the bulkhead, their long handles, the lamp that says it is cold. An extinguisher.
    B.box(steel, 0.05, 2.05, 1.76, GALLEY.x0 + 0.03, 1.03, 51.0);
    B.box(iron, 0.052, 2.05, 0.02, GALLEY.x0 + 0.032, 1.03, 51.0);
    B.box(iron, 0.06, 0.06, 1.82, GALLEY.x0 + 0.03, 2.09, 51.0);
    for (const dz of [50.9, 51.1]) B.box(top, 0.03, 0.6, 0.035, GALLEY.x0 + 0.075, 1.1, dz);
    B.box(iron, 0.012, 0.1, 0.24, GALLEY.x0 + 0.056, 1.85, 50.42);
    B.box(led, 0.012, 0.04, 0.09, GALLEY.x0 + 0.06, 1.86, 50.35);
    B.cyl(red, 0.07, 0.07, 0.34, GALLEY.x0 + 0.1, 0.95, 52.5, 10); B.cyl(iron, 0.025, 0.03, 0.08, GALLEY.x0 + 0.1, 1.16, 52.5, 8);
    B.box(white, 0.004, 0.12, 0.1, GALLEY.x0 + 0.172, 0.97, 52.5);

    // -- the butcher's block: the north wall, east of the door. The receipt lies on it; his knife board is over it.
    const K = FIX.butcher, kx = (K.x0 + K.x1) / 2, kw = K.x1 - K.x0, kz = (K.y0 + K.y1) / 2, kd = K.y1 - K.y0;
    B.box(maple, kw, 0.28, kd, kx, K.h - 0.14, kz);
    for (const lx of [K.x0 + 0.06, K.x1 - 0.06]) for (const lz of [K.y0 + 0.07, K.y1 - 0.07]) B.box(darkWood, 0.09, K.h - 0.28, 0.09, lx, (K.h - 0.28) / 2, lz);
    B.box(darkWood, kw - 0.1, 0.04, kd - 0.1, kx, 0.2, kz);
    B.cyl(copper, 0.16, 0.14, 0.22, K.x0 + 0.34, 0.33, kz, 12);
    B.box(crateMat, 0.42, 0.3, 0.36, K.x1 - 0.4, 0.37, kz);
    B.box(darkWood, BOARD.x1 - BOARD.x0, BOARD.h1 - BOARD.h0, 0.05, (BOARD.x0 + BOARD.x1) / 2, (BOARD.h0 + BOARD.h1) / 2, GALLEY.y0 + 0.035);
    B.box(maple, BOARD.x1 - BOARD.x0 + 0.08, 0.06, 0.07, (BOARD.x0 + BOARD.x1) / 2, BOARD.h1 + 0.01, GALLEY.y0 + 0.04);
    B.box(iron, 1.16, 0.06, 0.05, kx, 1.92, GALLEY.y0 + 0.085);
    B.box(blade, 0.2, 0.22, 0.014, K.x0 + 0.3, K.h + 0.1, kz + 0.02, 0.5);            // a cleaver left standing in the block
    B.box(grip, 0.05, 0.16, 0.035, K.x0 + 0.239, K.h + 0.27, kz + 0.054, 0.5);
    B.box(white, 0.26, 0.03, 0.2, K.x1 - 0.22, K.h + 0.015, kz + 0.04); B.box(red, 0.27, 0.032, 0.03, K.x1 - 0.22, K.h + 0.016, kz + 0.1);

    // -- dry stores in the corner under the sconce: a crate, the flour
    const C = FIX.crate, ccx = (C.x0 + C.x1) / 2, ccz = (C.y0 + C.y1) / 2;
    B.box(crateMat, C.x1 - C.x0, C.h, C.y1 - C.y0, ccx, C.h / 2, ccz);
    B.add(sack, new THREE.SphereGeometry(0.22, 8, 6), ccx - 0.04, C.h + 0.12, ccz - 0.03, 0, 0.4, 0, 1.15, 0.6, 0.9);
    B.add(sack, new THREE.SphereGeometry(0.2, 8, 6), 137.1, 0.19, 45.24, 0, 0, 0, 0.9, 0.95, 0.9);

    // -- the prep island: stainless under a maple top, the day's catch on a board, two heat lamps over it (swingers)
    const P = FIX.prep, px = (P.x0 + P.x1) / 2, pw = P.x1 - P.x0, pz = (P.y0 + P.y1) / 2, pd = P.y1 - P.y0;
    B.box(steel, pw - 0.06, 0.78, pd - 0.06, px, 0.45, pz);
    B.box(iron, pw - 0.12, 0.07, pd - 0.12, px, 0.035, pz);
    B.box(maple, pw, 0.08, pd, px, P.h - 0.04, pz);
    for (let i = 1; i < 3; i++) B.box(iron, 0.014, 0.68, 0.012, P.x0 + i * pw / 3, 0.45, P.y1 - 0.028);
    for (let i = 0; i < 3; i++) B.box(top, 0.2, 0.028, 0.03, P.x0 + (i + 0.5) * pw / 3, 0.72, P.y1 - 0.02);
    B.box(top, 0.03, 0.03, 0.6, P.x1 - 0.012, 0.7, pz);
    B.box(white, 0.02, 0.3, 0.24, P.x1 - 0.008, 0.56, pz - 0.12);
    B.box(darkWood, 0.46, 0.026, 0.32, px - 0.32, P.h + 0.013, pz - 0.02);
    B.add(fish, new THREE.SphereGeometry(0.06, 8, 6), px - 0.32, P.h + 0.055, pz - 0.02, 0, 0.5, 0, 2.6, 0.5, 0.85);
    B.ball(yellow, 0.04, px - 0.12, P.h + 0.05, pz + 0.12);
    B.add(steel, bowl(0.15), px + 0.2, P.h + 0.15, pz - 0.12);
    B.cyl(herb, 0.135, 0.135, 0.01, px + 0.2, P.h + 0.125, pz - 0.12, 12);
    B.cyl(darkWood, 0.035, 0.045, 0.2, px + 0.46, P.h + 0.1, pz + 0.22, 8); B.ball(darkWood, 0.042, px + 0.46, P.h + 0.22, pz + 0.22);
    B.cyl(white, 0.13, 0.13, 0.1, px + 0.44, P.h + 0.05, pz - 0.2, 12);

    // -- the range island: six burners, the oven in its south face, a towel rail on the end the camera sees
    const cx = GALLEY.stove.cx, cz = GALLEY.stove.cy;
    B.box(steel, STOVE_BODY.w, 0.88, STOVE_BODY.d, cx, 0.44, cz);
    B.box(iron, STOVE_BODY.w + 0.08, 0.1, STOVE_BODY.d + 0.07, cx, 0.92, cz);
    B.box(iron, 1.9, 0.52, 0.06, cx, 0.36, cz + 0.53);
    B.box(top, 1.36, 0.3, 0.03, cx, 0.33, cz + 0.565);
    B.box(ovenGlowMat, 1.24, 0.2, 0.035, cx, 0.33, cz + 0.572);
    for (const dy of [-0.045, 0.045]) B.box(coilMat, 1.1, 0.024, 0.04, cx, 0.33 + dy, cz + 0.576);
    B.box(top, 1.5, 0.05, 0.07, cx, 0.56, cz + 0.6);
    for (let i = 0; i < 6; i++) {
      B.cyl(iron, 0.05, 0.05, 0.05, cx - 0.9 + i * 0.36, 0.78, cz + 0.545, 8, Math.PI / 2);
      B.box(redGlow, 0.03, 0.03, 0.02, cx - 0.9 + i * 0.36, 0.78, cz + 0.578);
    }
    for (const b of BURNERS) {
      B.cyl(iron, 0.21, 0.23, 0.05, b.x, 0.99, b.y, 8);
      B.box(steelDark, 0.46, 0.02, 0.035, b.x, 1.022, b.y); B.box(steelDark, 0.035, 0.02, 0.46, b.x, 1.022, b.y);
    }
    for (let i = 0; i < 4; i++) B.box(iron, 0.012, 0.03, 0.7, cx + STOVE_BODY.w / 2 + 0.004, 0.3 + i * 0.09, cz);
    B.box(top, 0.03, 0.03, 0.7, cx + STOVE_BODY.w / 2 + 0.03, 0.72, cz);
    // the pot rack over it: an open frame of four bars on four hangers (from above you look through it at the burners)
    const rackY = 2.42;
    for (const rz of [-0.34, 0.34]) B.box(iron, 2.3, 0.05, 0.05, cx, rackY, cz + rz);
    for (const rx of [-1.15, 1.15]) {
      B.box(iron, 0.05, 0.05, 0.73, cx + rx, rackY, cz);
      for (const rz of [-0.34, 0.34]) B.box(iron, 0.025, 0.36, 0.025, cx + rx, rackY + 0.2, cz + rz);
    }

    const built = B.build(group);
    for (const m of built) if (m.material.userData.glow) m.userData.glow = true;

    // -- what hangs: a pivot at its hook, its parts merged below it
    const swingers = [];
    function hanger(x, y, z, axis, kind, parts) {
      const hang = new THREE.Group(); hang.position.set(x, y, z);
      const b = setBuilder(THREE); parts(b); b.build(hang);
      group.add(hang);
      const s = { hang, axis, kind, x, y: z, h: y, seed: swingers.length * 1.7 + 0.4, swing: 0 };
      swingers.push(s);
      return s;
    }
    // a copper pan on a hook: its handle up to the hook, its polished bottom turned south to the camera (the tinned
    // mouth is to the wall), with the shine a polished bottom has: a ring near the rim and a bright spot high on it
    const pan = (r, deep, drop) => b => {
      b.box(copper, 0.03, drop, 0.02, 0, -drop / 2, 0);
      b.cyl(copper, r * 0.86, r, deep, 0, -drop - r, 0, 12, Math.PI / 2);
      b.cyl(tin, r * 0.88, r * 0.88, 0.01, 0, -drop - r, -(deep / 2 + 0.004), 12, Math.PI / 2);
      b.add(copperShine, new THREE.RingGeometry(r * 0.6, r * 0.7, 12, 1, 0.5, 1.7), 0, -drop - r, deep / 2 + 0.006);
      b.add(copperShine, new THREE.CircleGeometry(r * 0.16, 8), -r * 0.3, -drop - r + r * 0.34, deep / 2 + 0.006);
    };
    [[130.6, 0.15, 0.06, 0.22], [130.9, 0.11, 0.1, 0.2], [131.2, 0.17, 0.05, 0.24], [131.5, 0.12, 0.12, 0.2], [131.8, 0.14, 0.06, 0.22]]
      .forEach(([x, r, deep, drop]) => hanger(x, 1.99, GALLEY.y0 + 0.13, 'z', 'pot', pan(r, deep, drop)));
    [[-0.92, -0.34, 0.16, 0.07, 0.2], [-0.5, 0.34, 0.13, 0.12, 0.18], [-0.08, -0.34, 0.19, 0.06, 0.22], [0.36, 0.34, 0.14, 0.1, 0.2], [0.8, -0.34, 0.17, 0.07, 0.2], [1.0, 0.34, 0.12, 0.13, 0.18]]
      .forEach(([rx, rz, r, deep, drop]) => hanger(cx + rx, rackY - 0.02, cz + rz, 'x', 'pot', pan(r, deep, drop)));
    // his knives on the board, hung by their handles
    [[0.045, 0.3], [0.13, 0.26], [0.05, 0.36], [0.16, 0.24], [0.04, 0.28]].forEach(([wide, long], i) =>
      hanger(kx - 0.4 + i * 0.2, 1.89, GALLEY.y0 + 0.1, 'z', 'knife', b => {
        b.box(grip, 0.05, 0.15, 0.035, 0, -0.08, 0);
        b.box(blade, wide, long, 0.014, (wide - 0.045) / 2, -0.155 - long / 2, 0);
      }));
    // the heat lamps: a cord, a copper shade, the bulb, and the light it throws (a cone of it, down to the maple)
    const beamMat = new THREE.MeshBasicMaterial({ color: 0xffc070, transparent: true, opacity: 0.07, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    for (const lx of [px - 0.32, px + 0.32]) {
      const s = hanger(lx, 2.62, pz, 'z', 'lamp', b => {
        b.box(iron, 0.014, 0.6, 0.014, 0, -0.3, 0);
        b.cyl(copper, 0.03, 0.05, 0.06, 0, -0.6, 0, 8);
        b.add(copper, new THREE.ConeGeometry(0.19, 0.2, 12, 1, true), 0, -0.7, 0);
        b.ball(bulb, 0.055, 0, -0.77, 0);
      });
      const beam = new THREE.Mesh(new THREE.ConeGeometry(0.6, 0.86, 16, 1, true), beamMat);
      beam.position.y = -0.77 - 0.43; beam.renderOrder = 2; s.hang.add(beam);
    }

    // -- the bottles at the back of the hot line: each its own mesh, so one can go
    const bottleGeo = new THREE.LatheGeometry([[0, 0], [0.046, 0], [0.05, 0.02], [0.05, 0.19], [0.02, 0.26], [0.018, 0.33], [0.023, 0.34], [0, 0.34]].map(([r, y]) => new THREE.Vector2(r, y)), 8);
    const glass = [[0x2f9a5c, 0x0a2a14], [0xb87424, 0x2a1404], [0x1e5a3a, 0x06180c], [0xa8d8e6, 0x10262c]].map(([c, e]) => S(new THREE.MeshLambertMaterial({ color: c, emissive: e })));
    const bottles = [];
    for (let i = 0; i < 8; i++) {
      const m = new THREE.Mesh(bottleGeo, glass[i % glass.length]);
      const bx = 131.6 + i * 0.25;
      m.position.set(bx, H.h, GALLEY.y0 + 0.075); m.scale.set(1, 0.85 + (i * 7 % 5) * 0.07, 1); m.castShadow = true;
      group.add(m);
      bottles.push({ mesh: m, x: bx, y: GALLEY.y0 + 0.075, h: H.h + 0.2, color: [0x6fe0a0, 0xffc060, 0x4fb080, 0xd8f4ff][i % 4], alive: true });
    }

    // -- the range's fire and light (as it was: create() drives all of it)
    const stove = new THREE.Group();
    stove.position.set(cx, 0, cz);
    // Six gas burners (the overhaul: they were six orange cones). Each is a blue crown at the ring, a yellow core and
    // an orange body of flame over it, and its glow on the iron. outer / inner stand on the burner (their own floor
    // is y = 0), so create() makes them taller, not fatter, when the aim line crosses the range or something catches.
    const burnerFlames = [];
    const flameBodyMat = new THREE.MeshBasicMaterial({ color: 0xff6a14, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false });
    const flameCoreMat = new THREE.MeshBasicMaterial({ color: 0xffe487 });
    const flameCrownMat = new THREE.MeshBasicMaterial({ color: 0x4cc4ff, side: THREE.DoubleSide });
    const burnerGlowMat = new THREE.MeshBasicMaterial({ map: glowTexture(THREE, false), color: 0xff8a2a, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false });
    const up = (geo, h) => geo.translate(0, h / 2, 0);   // a cone or a ring standing on y = 0
    const bodyGeo = up(new THREE.ConeGeometry(0.13, 0.4, 7), 0.4), coreGeo = up(new THREE.ConeGeometry(0.062, 0.26, 6), 0.26);
    const crownGeo = up(new THREE.CylinderGeometry(0.105, 0.135, 0.09, 10, 1, true), 0.09);
    const burnerGlowGeo = new THREE.PlaneGeometry(0.62, 0.62);
    for (let bx = -1; bx <= 1; bx++) {
      for (const bz of [-0.24, 0.24]) {
        const outer = new THREE.Group();
        outer.position.set(bx * 0.72, 1.0, bz);
        const core = new THREE.Mesh(coreGeo, flameCoreMat); core.userData.glow = true; outer.add(core);
        const body = new THREE.Mesh(bodyGeo, flameBodyMat); body.renderOrder = 3; body.userData.glow = true; outer.add(body);
        stove.add(outer);
        const inner = new THREE.Mesh(crownGeo, flameCrownMat);
        inner.position.set(bx * 0.72, 0.99, bz); inner.userData.glow = true;
        stove.add(inner);
        const glow = new THREE.Mesh(burnerGlowGeo, burnerGlowMat);
        glow.rotation.x = -Math.PI / 2; glow.position.set(bx * 0.72, 1.0, bz); glow.renderOrder = 2; glow.userData.glow = true;
        stove.add(glow);
        burnerFlames.push({ outer, inner, seed: bx * 3.1 + bz * 7.7 });
      }
    }
    const stoveLight = new THREE.PointLight(0xff7824, 5.2, 8.5);
    stoveLight.position.set(0, 1.85, 0);
    stove.add(stoveLight);
    // The oven's light stays on (only its strength moves: switching a light on or off rebuilds every lit material's
    // shader, which is a hitch in the middle of a fight).
    const glowTex = glowTexture(THREE, false);
    const ovenSpillMat = new THREE.MeshBasicMaterial({ map: glowTex, color: 0xff3418, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false });
    const ovenSpill = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 1.5), ovenSpillMat);
    ovenSpill.rotation.x = -Math.PI / 2; ovenSpill.position.set(0, 0.024, 1.05); ovenSpill.renderOrder = 2; stove.add(ovenSpill);
    const ovenLight = new THREE.PointLight(0xff3a18, 1.5, 3.4);
    ovenLight.position.set(0, 0.36, 1.0); stove.add(ovenLight);
    // IGNITE: light that lies over the burners and round the island's foot. Dark until Santa holds something to throw
    // (a faint pulse: throw it through here), blazing when his aim line crosses the range. create() drives the opacity.
    const haloMat = new THREE.MeshBasicMaterial({ map: glowTex, color: 0xffb428, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const halo = new THREE.Mesh(new THREE.PlaneGeometry(3.5, 2.2), haloMat);
    halo.rotation.x = -Math.PI / 2; halo.position.y = 1.03; halo.renderOrder = 3; halo.userData.glow = true; stove.add(halo);
    const footMat = new THREE.MeshBasicMaterial({ map: glowTexture(THREE, true), color: 0xff9a1e, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
    const foot = new THREE.Mesh(new THREE.PlaneGeometry(4.5, 3.1), footMat);
    foot.rotation.x = -Math.PI / 2; foot.position.y = 0.026; foot.renderOrder = 2; stove.add(foot);
    group.add(stove);

    // -- light that is only paint: warm under the heat lamps, cold under the shelves. And the two real lamps that go
    // with them (always on: see the oven's note), so the room has a warm side and a cold one.
    const pool = (color, opacity, w, d, x, y, z) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ map: glowTex, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false }));
      m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.renderOrder = 2; group.add(m);
      return m;
    };
    const lampPools = [pool(0xffb45a, 0.32, pw * 1.05, pd * 1.2, px, P.h + 0.012, pz), pool(0xff9a3c, 0.2, 3.4, 2.8, px, 0.027, pz)];
    pool(0x7fffe0, 0.24, 1.7, hd * 1.6, 132.7, H.h + 0.012, hz); pool(0x5fe8d0, 0.12, 3.6, 1.5, hx, 0.027, 46.0);
    pool(0x7fffe0, 0.24, ww * 1.5, 1.9, wx, W.h + 0.012, 48.175); pool(0x5fe8d0, 0.1, 1.5, 2.6, 131.0, 0.027, 48.175);
    const lampLight = new THREE.PointLight(0xffb060, 2.7, 6.5); lampLight.position.set(px, 1.7, pz); group.add(lampLight);
    const coolLight = new THREE.PointLight(0x8fe6dc, 2.6, 6.5); coolLight.position.set(131.1, 1.7, 47.4); group.add(coolLight);

    const steamers = [
      { x: 130.78, h: H.h + 0.4, y: hz, rate: 5.5, size: 0.3, grow: 2.4, peak: 0.34, life: 2.1 },   // the stock pot
      { x: wx, h: W.h + 0.1, y: 48.5, rate: 1.4, size: 0.24, grow: 1.6, peak: 0.2, life: 1.8 },      // hot water in the sink
    ];

    return { group, burnerFlames, stoveLight, ovenGlowMat, coilMat, ovenSpillMat, ovenLight, haloMat, footMat,
      swingers, knives: swingers.filter(s => s.kind === 'knife'), bottles, steamers, lampLight, lampPools, coolLight };
  }

  // ---- Thrown steel you cannot miss (the overhaul): the four weapons, and what one looks like in the air and after.
  // Each weapon is ONE mesh: its parts merged, coloured by vertex and shaded once, here (a blade in the air must never
  // go dark because a lamp is behind it). It lies flat, its length along +z (the point, or the pan), the flat of it
  // up, so a spin about y shows its whole outline to a camera overhead.
  //   mid: its balance point along z (what it turns about in the air)   tip: its point (what goes into the wood)
  //   glint: how hard it flashes as it turns (steel does, a rolling pin does not)   heavy: it rings lower when it lands
  const WEAPON_SHAPE = {
    knife: { mid: 0.15, tip: 0.64, glint: 1, arc: 0.9, heavy: false, steel: true },
    cleaver: { mid: 0.1, tip: 0.46, glint: 1.15, arc: 1, heavy: true, steel: true },
    pin: { mid: 0, tip: 0.44, glint: 0, arc: 0.3, heavy: false, steel: false },
    skillet: { mid: 0.08, tip: 0.39, glint: 0.3, arc: 0.4, heavy: true, steel: true },
  };
  const weaponGeos = {};
  function weaponGeometry(THREE, kindId) {
    if (weaponGeos[kindId]) return weaponGeos[kindId];
    const parts = [], m4 = new THREE.Matrix4(), eul = new THREE.Euler();
    const part = (geo, hex, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
      const g = geo.index ? geo.toNonIndexed() : geo;
      if (g !== geo) geo.dispose();
      g.applyMatrix4(m4.makeRotationFromEuler(eul.set(rx, ry, rz)).setPosition(x, y, z));
      parts.push({ g, hex });
    };
    const box = (w, h, d, x, y, z, hex) => part(new THREE.BoxGeometry(w, h, d), hex, x, y, z);
    // a flat plate from an outline of [across, along] points, `thick` through, its middle at y = 0
    const plate = (pts, thick, hex) => {
      const shape = new THREE.Shape(pts.map(([u, v]) => new THREE.Vector2(u, v)));
      const g = new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: false });
      g.rotateX(Math.PI / 2); g.translate(0, thick / 2, 0);
      part(g, hex);
    };
    if (kindId === 'pin') {
      part(new THREE.CylinderGeometry(0.085, 0.085, 0.56, 10), 0xdcae72, 0, 0, 0, Math.PI / 2);
      for (const s of [-1, 1]) {
        part(new THREE.CylinderGeometry(0.045, 0.04, 0.17, 8), 0x8a5a30, 0, 0, s * 0.36, Math.PI / 2);
        part(new THREE.CylinderGeometry(0.089, 0.089, 0.03, 10), 0xb88a50, 0, 0, s * 0.24, Math.PI / 2);
      }
    } else if (kindId === 'skillet') {
      part(new THREE.CylinderGeometry(0.27, 0.24, 0.075, 16), 0x2e323a, 0, 0, 0.12);
      part(new THREE.CylinderGeometry(0.235, 0.235, 0.012, 16), 0x545b66, 0, 0.034, 0.12);
      part(new THREE.TorusGeometry(0.27, 0.016, 5, 18), 0x8a93a0, 0, 0.036, 0.12, Math.PI / 2);
      box(0.08, 0.036, 0.36, 0, 0.005, -0.31, 0x2e323a);
      box(0.045, 0.04, 0.05, 0, 0.006, -0.43, 0x0c0d10);
    } else if (kindId === 'cleaver') {
      plate([[-0.07, 0], [-0.07, 0.46], [0.23, 0.46], [0.25, 0.42], [0.25, 0.02], [0.22, 0]], 0.028, 0xdfe9f3);
      plate([[0.2, 0.46], [0.23, 0.46], [0.25, 0.42], [0.25, 0.02], [0.22, 0], [0.2, 0]], 0.034, 0xffffff);   // the ground edge
      box(0.045, 0.036, 0.045, -0.02, 0, 0.39, 0x20242c);     // the hole it hangs by
      box(0.1, 0.06, 0.04, -0.02, 0, -0.012, 0xe0b85a);       // a brass ferrule
      box(0.09, 0.055, 0.3, -0.02, 0, -0.17, 0x4a2c1a);
    } else {
      plate([[-0.055, 0], [-0.055, 0.46], [-0.03, 0.57], [0.02, 0.64], [0.07, 0.5], [0.1, 0.3], [0.105, 0]], 0.024, 0xdfe9f3);   // a straight spine, a belly to the point
      plate([[0.07, 0.5], [0.1, 0.3], [0.105, 0], [0.075, 0], [0.07, 0.3], [0.045, 0.5], [0.02, 0.64]], 0.03, 0xffffff);            // the ground edge
      box(0.19, 0.04, 0.045, 0.02, 0, -0.022, 0x9aa8b6);      // the bolster
      box(0.085, 0.05, 0.3, 0, 0, -0.195, 0x4a2c1a);
      for (const rz of [-0.1, -0.19, -0.28]) box(0.03, 0.054, 0.03, 0, 0, rz, 0xe0b85a);
    }
    let count = 0;
    for (const p of parts) count += p.g.attributes.position.count;
    const pos = new Float32Array(count * 3), rgb = new Float32Array(count * 3);
    const col = new THREE.Color(), n = new THREE.Vector3(), sun = new THREE.Vector3(0.3, 0.9, 0.3).normalize();
    let o = 0;
    for (const p of parts) {
      const P = p.g.attributes.position, N = p.g.attributes.normal;
      col.setHex(p.hex);
      for (let i = 0; i < P.count; i++, o++) {
        const shade = N ? 0.6 + 0.4 * Math.max(0, n.fromBufferAttribute(N, i).dot(sun)) : 1;
        pos[o * 3] = P.getX(i); pos[o * 3 + 1] = P.getY(i); pos[o * 3 + 2] = P.getZ(i);
        rgb[o * 3] = col.r * shade; rgb[o * 3 + 1] = col.g * shade; rgb[o * 3 + 2] = col.b * shade;
      }
      p.g.dispose();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
    g.computeBoundingBox(); g.computeBoundingSphere();
    return (weaponGeos[kindId] = g);
  }
  // What every blade in the room shares: the four shapes, two materials, the textures of their light.
  function steelKit(THREE) {
    const geo = {};
    for (const k of WEAPON_KINDS) geo[k.id] = weaponGeometry(THREE, k.id);
    // the trail: its head at the blade (x = 0, half a unit wide each side), its tail a unit behind and narrow
    const trail = new THREE.BufferGeometry();
    trail.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, -0.5, 0, 0, 0.5, -1, 0, 0.12, -1, 0, -0.12]), 3));
    trail.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([1, 0, 1, 1, 0, 1, 0, 0]), 2));
    trail.setIndex([0, 1, 2, 0, 2, 3]);
    return {
      geo, trail,
      bladeMat: figure(THREE, new THREE.MeshBasicMaterial({ vertexColors: true })),
      hullMat: figure(THREE, new THREE.MeshBasicMaterial({ color: 0x07060c, side: THREE.BackSide })),
      arc: arcGeometry(THREE, 0.16, 0.72, 2.3), plane: new THREE.PlaneGeometry(1, 1), ring: new THREE.RingGeometry(0.3, 0.4, 18),
      streak: streakTexture(THREE), glint: glintTexture(THREE), blot: blotTexture(THREE), puff: glowTexture(THREE, false),
    };
  }
  // The ink round a blade: the same mesh, a little bigger about its own middle, drawn inside out.
  function hullFit(hull, geo, z = 0, out = 0.05) {
    const b = geo.boundingBox;
    const sx = 1 + out / Math.max(0.05, b.max.x - b.min.x), sy = 1 + out * 0.7 / Math.max(0.02, b.max.y - b.min.y), sz = 1 + out / Math.max(0.05, b.max.z - b.min.z);
    hull.scale.set(sx, sy, sz);
    hull.position.set((b.max.x + b.min.x) / 2 * (1 - sx), (b.max.y + b.min.y) / 2 * (1 - sy), (b.max.z + b.min.z) / 2 * (1 - sz) + z * sz);
  }
  // Give a slot ({blade, hull}) a weapon. pivot 'mid': its balance point at the slot's origin (in the air, on the
  // deck); 'tip': its point there (stuck in something).
  function dressBlade(slot, kit, kindId, pivot = 'mid') {
    const geo = kit.geo[kindId] || kit.geo.knife, shape = WEAPON_SHAPE[kindId] || WEAPON_SHAPE.knife;
    const z = pivot === 'tip' ? -shape.tip : -shape.mid;
    slot.blade.geometry = geo; slot.hull.geometry = geo;
    slot.blade.position.set(0, 0, z);
    hullFit(slot.hull, geo, z);
  }
  const bladeSprite = (THREE, map, color, opacity) => new THREE.Sprite(new THREE.SpriteMaterial({ map, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false }));
  const deckBlot = (THREE, kit) => {
    const m = new THREE.Mesh(kit.plane, new THREE.MeshBasicMaterial({ map: kit.blot, color: 0x000000, transparent: true, opacity: 0.6, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; m.renderOrder = 1; m.frustumCulled = false;
    return m;
  };
  // A pickup: the weapon turning over its ring, tipped so its flat comes round to the camera.
  function buildWeaponMesh(THREE, kindId, kit) {
    const g = new THREE.Group(), lie = new THREE.Group();
    const slot = { blade: new THREE.Mesh(kit.geo.knife, kit.bladeMat), hull: new THREE.Mesh(kit.geo.knife, kit.hullMat) };
    dressBlade(slot, kit, kindId);
    lie.add(slot.blade); lie.add(slot.hull);
    lie.rotation.x = -0.42; lie.scale.setScalar(1.08);
    g.add(lie);
    return g;
  }
  // A blade in the air: the weapon turning (spin, tilt), the arc of light its edge has just swept, a trail behind it,
  // a glint, its shadow on whatever is under it, and fire when it has crossed the range. create() keeps a pool.
  function buildFlight(THREE, kit) {
    const root = new THREE.Group(); root.visible = false;
    const spin = new THREE.Group(), tilt = new THREE.Group();
    root.add(spin); spin.add(tilt);
    const blade = new THREE.Mesh(kit.geo.knife, kit.bladeMat), hull = new THREE.Mesh(kit.geo.knife, kit.hullMat);
    tilt.add(blade); tilt.add(hull);
    // (paint, not glow: see streakTexture)
    const light = (color, opacity) => new THREE.MeshBasicMaterial({ map: kit.streak, color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide });
    const arc = new THREE.Mesh(kit.arc, light(0xffffff, 0.9)); arc.position.y = -0.02; arc.renderOrder = 4; arc.frustumCulled = false; spin.add(arc);
    const trail = new THREE.Mesh(kit.trail, light(0xcfe9ff, 0.8)); trail.position.y = -0.04; trail.renderOrder = 3; trail.frustumCulled = false; root.add(trail);
    const glint = bladeSprite(THREE, kit.glint, 0xffffff, 0); glint.renderOrder = 5; root.add(glint);
    const aura = bladeSprite(THREE, kit.puff, 0xff7a1c, 0.85); aura.scale.setScalar(1.3); aura.visible = false; root.add(aura);
    const shadow = deckBlot(THREE, kit); root.add(shadow);
    xray(tilt);
    return { root, spin, tilt, blade, hull, arc, trail, glint, aura, shadow, busy: false };
  }
  // A blade that has landed: stuck in wood and quivering, tumbling off steel, or lying where it stopped. turn: its
  // heading; tip: its pitch (a tumble, or point-down in a block). ring: it can be picked up.
  function buildDebris(THREE, kit) {
    const root = new THREE.Group(); root.visible = false;
    const turn = new THREE.Group(), tip = new THREE.Group();
    root.add(turn); turn.add(tip);
    const blade = new THREE.Mesh(kit.geo.knife, kit.bladeMat), hull = new THREE.Mesh(kit.geo.knife, kit.hullMat);
    tip.add(blade); tip.add(hull);
    const shadow = deckBlot(THREE, kit); root.add(shadow);
    const ring = new THREE.Mesh(kit.ring, new THREE.MeshBasicMaterial({ color: 0x72e6ff, transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2; ring.visible = false; root.add(ring);
    const glint = bladeSprite(THREE, kit.glint, 0xffffff, 0); glint.renderOrder = 5; root.add(glint);
    xray(tip);
    return { root, turn, tip, blade, hull, shadow, ring, glint, on: false, mode: 'rest', def: null,
      x: 0, y: 0, h: 0, vx: 0, vy: 0, vh: 0, spin: 0, flip: 0, t: 0, life: 0, bounces: 0, lean: 0 };
  }

  function buildReceiptPickup(THREE) {
    const g = new THREE.Group();
    const paper = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.02, 0.48), new THREE.MeshLambertMaterial({ color: 0xf7f2e2 }));
    paper.position.y = 0.05; g.add(paper);
    const glint = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), new THREE.MeshBasicMaterial({ color: 0xffe066 }));
    glint.position.y = 0.36; g.add(glint);
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.32, 0.42, 18),
      new THREE.MeshBasicMaterial({ color: 0xffe066, transparent: true, opacity: 0.75, side: THREE.DoubleSide, depthWrite: false })
    );
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.03; g.add(ring);
    g.userData.glint = glint;
    return g;
  }

  function buildRoastPickup(THREE) {
    const g = new THREE.Group();
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.32, 0.05, 14), new THREE.MeshLambertMaterial({ color: 0xf0eee8 }));
    plate.position.y = 0.04; g.add(plate);
    const roast = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), new THREE.MeshLambertMaterial({ color: 0xa85224, flatShading: true }));
    roast.scale.set(1.3, 0.78, 0.9); roast.position.y = 0.16; g.add(roast);
    const halo = new THREE.Mesh(
      new THREE.RingGeometry(0.4, 0.52, 20),
      new THREE.MeshBasicMaterial({ color: 0x6dff96, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false })
    );
    halo.rotation.x = -Math.PI / 2; halo.position.y = 0.03; g.add(halo);
    return g;   // (its green glow is create()'s `glow`: a light of its own in here would come and go with it)
  }

  function create(THREE, scene, opts) {
    const { player, world, level, adapter, combat, flags, setFlag, say, flash, sfx, heal, getMode, tryRoll, play, notice: hudNotice } = opts;

    const mesh = buildChefMesh(THREE);
    mesh.root.visible = false; mesh.tailGroup.visible = false;
    scene.add(mesh.root);
    scene.add(mesh.tailGroup);   // the ponytail's links live in the world: tailStep() hangs them off the back of his head
    // His light is the scene's, not his: it is always there (dark when he is not), so the number of lights never
    // changes and no shader is rebuilt when he walks on. chefFrame keeps it over him.
    scene.add(mesh.light); mesh.light.intensity = 0;

    const kitchen = buildKitchenSet(THREE);
    scene.add(kitchen.group);
    const kit = steelKit(THREE);

    // THE ISLAND IS SOLID: its body, deck to .95. world.canOccupy now turns away anything on foot (Santa's walk, roll
    // and stomp, the Chef's stalk and dash), and lets a throw at THROW_H across. Too low to block a guard's sight.
    const stoveCollider = world && world.addPropCollider
      ? world.addPropCollider(GALLEY.stove.cx, GALLEY.stove.cy, STOVE_BODY.w, STOVE_BODY.d, STOVE_BODY.h) : null;
    // So is every other fixture (the overhaul): feet go round, a throw goes over, and none is tall enough to hide anyone.
    const fixtureColliders = {};
    if (world && world.addPropCollider) for (const name of Object.keys(FIX)) {
      const f = FIX[name];
      if (name !== 'range') fixtureColliders[name] = world.addPropCollider((f.x0 + f.x1) / 2, (f.y0 + f.y1) / 2, f.x1 - f.x0, f.y1 - f.y0, f.h);
    }
    // And a guard's path goes round them too. stealth.js walks its men from tile centre to tile centre over the
    // level's grid, where all of this room is open floor (extend() opened the old counter tiles), and nothing on that
    // walk asks world.canOccupy: after the fight the men the bench gives back, and anyone who follows Santa in, went
    // straight through the range and the counters. Stealth.fixtures is where a room says what stands on its floor.
    if (window.Stealth && Array.isArray(Stealth.fixtures)) {
      for (const name of Object.keys(FIX)) { const f = FIX[name]; Stealth.fixtures.push({ x0: f.x0, x1: f.x1, y0: f.y0, y1: f.y1, name: 'galley:' + name }); }
    }
    // What a point on the deck has over it: a fixture's top, or the deck itself. wood: a blade that comes down on it
    // point first stays in it. (The range is iron.)
    const TOPS = { deck: { h: 0, name: 'deck', wood: false } };
    for (const name of Object.keys(FIX)) TOPS[name] = { h: FIX[name].h, name, wood: name === 'butcher' || name === 'prep' || name === 'crate' };
    function topAt(px, py) {
      for (const name in FIX) { const f = FIX[name]; if (px >= f.x0 && px <= f.x1 && py >= f.y0 && py <= f.y1) return TOPS[name]; }
      return TOPS.deck;
    }

    // Galley Provision Receipt Evidence slip lying on the butcher block (on its top, not inside it)
    const receiptMesh = buildReceiptPickup(THREE);
    receiptMesh.position.set(GALLEY.receiptAt.x, BLOCK_TOP, GALLEY.receiptAt.y);
    scene.add(receiptMesh);
    // The receipt and its card. Found once: galley_receipt_found, a flag like any other (saved with the checkpoint,
    // read by lights.js for the bulb's tooltip). The card never holds the game (index.html pauses for play.js's cards,
    // not this one), so it is built to be harmless instead:
    //   - it waits for the Chef to be down: nothing to read in the middle of a knife fight
    //   - Santa is held for RECEIPT.pin s as it opens (he stops to look), then is free again
    //   - Space / Enter / Esc / E close it; so does walking RECEIPT.walkOff tiles away (a pad has no Esc), an alert, a
    //     hit, or anything else taking the screen (then it is simply not drawn until that is over)
    //   - closed by walking off after less than RECEIPT.read s, the slip stays on the block to be read properly
    let receiptCollected = flags.has('galley_receipt_found');
    let showingReceipt = false, intro2Said = false;
    let receiptT = 0, receiptPin = null, receiptLeft = true, receiptHp = null;
    let heldByOther = false;   // update()'s `paused`: something else has the screen (a call, the pause drawer, a death)
    receiptMesh.visible = !receiptCollected;

    // Pick-upable kitchen weapons around the galley
    const pickups = PICKUP_SPOTS.map((spot) => {
      const def = WEAPON_KINDS.find(w => w.id === spot.kind) || WEAPON_KINDS[0];
      const holder = new THREE.Group();
      holder.position.set(spot.x, 0, spot.y);
      const wm = buildWeaponMesh(THREE, def.id, kit);
      wm.position.y = 0.52;
      holder.add(wm);
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.32, 0.44, 18),
        new THREE.MeshBasicMaterial({ color: 0x72e6ff, transparent: true, opacity: 0.78, side: THREE.DoubleSide, depthWrite: false })
      );
      ring.rotation.x = -Math.PI / 2; ring.position.y = 0.04; holder.add(ring);
      holder.visible = false;
      scene.add(holder);
      return { ...spot, def, group: holder, weaponMesh: wm, active: false, respawnT: 0 };
    });

    // Red telegraph lane for Cleaver Dash Slash
    const laneMat = new THREE.MeshBasicMaterial({ color: 0xff2820, transparent: true, opacity: 0.42, side: THREE.DoubleSide, depthWrite: false });
    const lane = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 1), laneMat);
    lane.rotation.x = -Math.PI / 2; lane.position.y = 0.05; lane.visible = false;
    scene.add(lane);

    // Victory Galley Roast health pickup
    const roast = buildRoastPickup(THREE);
    roast.visible = false;
    scene.add(roast);

    // Unmistakable corridor entrance beacon at (134.5, 43.45)
    const doorBeacon = new THREE.Group();
    doorBeacon.position.set(GALLEY.door.x + 0.5, 0, GALLEY.door.y - 0.55);
    const beaconRing = new THREE.Mesh(
      new THREE.RingGeometry(0.45, 0.66, 24),
      new THREE.MeshBasicMaterial({ color: 0xffb84d, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false })
    );
    beaconRing.rotation.x = -Math.PI / 2; beaconRing.position.y = 0.05; doorBeacon.add(beaconRing);
    const beaconArrow = new THREE.Mesh(
      new THREE.ConeGeometry(0.22, 0.45, 4),
      new THREE.MeshBasicMaterial({ color: 0xff5a3a })
    );
    beaconArrow.rotation.x = Math.PI / 2; beaconArrow.position.set(0, 0.32, 0.12); doorBeacon.add(beaconArrow);
    scene.add(doorBeacon);
    let corridorTeased = false;
    // The beacon's amber and the roast's green are ONE light, and it is the scene's (as the Chef's is): the beacon
    // stands until the fight begins and the roast lies there only once it is won, never both. It is always there, dark
    // when neither is showing, so the number of lights never changes. Each used to hold a light of its own, which
    // went in and out with it: the beacon's went out on the first frame of the Chef's entrance, and with one light
    // fewer every lit shader in view was rebuilt on the spot (45 programs linked, measured, and no picture while they
    // were). tendGlow() gives it to whichever is showing, every frame, from nothing but the two groups' own `visible`.
    const GLOW = { beacon: { color: 0xffb454, intensity: 3.0, distance: 6.5, h: 1.8, dz: 0.4 }, roast: { color: 0x70ff98, intensity: 2.2, distance: 4.5, h: 0.7, dz: 0 } };
    const glow = new THREE.PointLight(GLOW.beacon.color, 0, GLOW.beacon.distance);
    scene.add(glow);
    function tendGlow() {
      const of = roast.visible ? roast : doorBeacon.visible ? doorBeacon : null;
      if (!of) { glow.intensity = 0; return; }
      const g = of === roast ? GLOW.roast : GLOW.beacon;
      glow.color.setHex(g.color); glow.distance = g.distance; glow.intensity = g.intensity;
      glow.position.set(of.position.x, g.h, of.position.z + g.dz);
    }

    // ---- Thrown steel (the overhaul). Nothing here is built or thrown away while the fight runs: a thrown weapon
    // takes a flight from the pool, and where it lands a piece of debris takes its place (stuck, tumbling, lying).
    const projectiles = []; // thrown weapons from BOTH Santa and the Chef (can catch fire on the stove!)
    const flights = Array.from({ length: 12 }, () => { const f = buildFlight(THREE, kit); scene.add(f.root); return f; });
    const debris = Array.from({ length: 14 }, () => { const d = buildDebris(THREE, kit); scene.add(d.root); return d; });
    let debrisNext = 0;
    const sparkGeo = new THREE.BoxGeometry(0.09, 0.09, 0.09);
    const sparkMats = new Map();   // one material per colour, kept: a burn throws a spark most frames
    const sparkMat = color => { let m = sparkMats.get(color); if (!m) { m = new THREE.MeshBasicMaterial({ color }); sparkMats.set(color, m); } return m; };
    const sparks = Array.from({ length: 128 }, () => {
      const m = new THREE.Mesh(sparkGeo, sparkMat(0xffffff)); m.visible = false; scene.add(m);
      return { mesh: m, vx: 0, vy: 0, vz: 0, life: 0 };
    });
    let sparkNext = 0;
    // A white star where steel meets something: there for a tenth of a second.
    const flashes = Array.from({ length: 8 }, () => {
      const s = bladeSprite(THREE, kit.glint, 0xffffff, 0); s.visible = false; s.renderOrder = 6; scene.add(s);
      return { s, t: 0, max: 0.13, size: 1 };
    });
    let flashNext = 0;
    function impactFlash(fx, fh, fy, size = 1, color = 0xffffff) {
      const f = flashes[flashNext = (flashNext + 1) % flashes.length];
      f.s.material.color.setHex(color); f.s.position.set(fx, fh, fy); f.s.visible = true; f.t = f.max; f.size = size;
    }

    // ---- Kitchen air. Embers and grease spit are small bright cubes, steam is soft sprites; both come from pools
    // made here, so nothing is built or thrown away while the fight runs.
    const emberGeo = new THREE.BoxGeometry(0.055, 0.055, 0.055);
    const emberMats = [0xffe07a, 0xff9a26, 0xff5416, 0xfff6d8].map(c => new THREE.MeshBasicMaterial({ color: c }));
    const embers = Array.from({ length: 64 }, () => {
      const m = new THREE.Mesh(emberGeo, emberMats[0]); m.visible = false; m.userData.glow = true; scene.add(m);
      return { m, life: 0, max: 1, vx: 0, vy: 0, vz: 0, grav: 0, wob: 0, size: 1 };
    });
    let emberNext = 0;
    function ember(ex, ey, ez, vx, vy, vz, life, grav = 0, size = 1, tone = -1) {
      const e = embers[emberNext = (emberNext + 1) % embers.length];
      e.m.material = emberMats[tone >= 0 ? tone : Math.floor(Math.random() * 3)];
      e.m.position.set(ex, ey, ez); e.m.scale.setScalar(size); e.m.visible = true;
      e.vx = vx; e.vy = vy; e.vz = vz; e.grav = grav; e.size = size; e.life = e.max = life; e.wob = Math.random() * 6.28;
    }
    const puffTex = glowTexture(THREE, false);
    const wisps = Array.from({ length: 48 }, () => {   // the overhaul: the stock pot and the sinks steam too
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffTex, color: 0xdde4ec, transparent: true, opacity: 0, depthWrite: false }));
      s.visible = false; scene.add(s);
      return { s, life: 0, max: 1, vx: 0, vy: 0, vz: 0, size: 0.3, grow: 1, peak: 0.25 };
    });
    let wispNext = 0;
    function wisp(wx, wy, wz, life, size, grow, peak, warm = false) {
      const w = wisps[wispNext = (wispNext + 1) % wisps.length];
      w.s.material.color.setHex(warm ? 0xffc890 : 0xdde4ec);
      w.s.position.set(wx, wy, wz); w.s.scale.setScalar(size); w.s.material.opacity = 0; w.s.visible = true;
      w.vx = (Math.random() - 0.5) * 0.22; w.vy = 0.3 + Math.random() * 0.2; w.vz = (Math.random() - 0.5) * 0.22;
      w.size = size; w.grow = grow; w.peak = peak; w.life = w.max = life;
    }
    // A burner coughs: embers up off it and a warm puff. n: how many embers; hot: 0..1, how hard.
    function burnerBurst(b, n, hot = 1) {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * 6.28, sp = (0.3 + Math.random() * 1.1) * hot;
        ember(b.x + Math.cos(a) * 0.08, 1.15 + Math.random() * 0.25, b.y + Math.sin(a) * 0.08,
          Math.cos(a) * sp, 1.6 + Math.random() * 2.4 * hot, Math.sin(a) * sp, 0.5 + Math.random() * 0.5, 4.5, 1 + Math.random() * 0.7);
      }
      wisp(b.x, 1.35, b.y, 1.1, 0.4, 1.3, 0.34, true);
    }
    const nearestBurner = (px, py) => BURNERS.reduce((best, b) => (Math.hypot(b.x - px, b.y - py) < Math.hypot(best.x - px, best.y - py) ? b : best), BURNERS[0]);

    // ---- The aim line: the held weapon's true path, drawn on the deck (and over the range top where it crosses it)
    const AIM = { cool: 0xbfefff, hot: 0xffae1a, gold: 0xffe27a, perTile: 2.4, width: 0.2, step: 0.06, reach: 16 };
    const aimTex = chevronTexture(THREE);
    const bandTex = canvasTexture(THREE, 4, 16, (c, w, h) => {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g; c.fillRect(0, 0, w, h);
    }, false);
    function strip(opts) {
      const m = new THREE.Mesh(stripGeometry(THREE), new THREE.MeshBasicMaterial(Object.assign({ transparent: true, depthWrite: false, side: THREE.DoubleSide }, opts)));
      m.visible = false; m.renderOrder = 3; m.frustumCulled = false; scene.add(m);
      return m;
    }
    const aimBlaze = strip({ map: bandTex, color: 0xff7a14, opacity: 0.5, blending: THREE.AdditiveBlending });   // the stretch that would be burning
    const aimLine = strip({ map: aimTex, color: AIM.cool, opacity: 0.5 });
    const aimTop = strip({ map: aimTex, color: AIM.gold, opacity: 0.95 });   // the same line where it rides over the range top
    const aimRing = new THREE.Mesh(new THREE.RingGeometry(0.2, 0.3, 20),
      new THREE.MeshBasicMaterial({ color: AIM.cool, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false }));
    aimRing.rotation.x = -Math.PI / 2; aimRing.visible = false; aimRing.renderOrder = 3; scene.add(aimRing);
    // The fan's telegraph (the overhaul): a red line on the deck for every blade he is about to let go, from his hand
    // to where it will stop. With the bulkhead stubs gone there is less to hide behind, so the throw says where it is going.
    const FAN = { pair: [-0.22, 0.22], wide: [-0.28, 0, 0.28], width: 0.2 };
    const fanLanes = FAN.wide.map(() => strip({ map: bandTex, color: 0xff3a24, opacity: 0.6, blending: THREE.AdditiveBlending }));
    let aim = null;           // this frame's solved throw (aimSolve), or null with empty hands
    let aimHot = 0;           // 0..1, eased: the line is across the lit range
    let aimWasHot = false, aimHotAt = -9;
    let stoveFlare = 0;       // 0..1: the burners' jump when something catches, dying away
    let emberAcc = 0, spitAcc = 0, wispAcc = 0;

    let state = 'idle'; // idle | intro | fight | defeated
    let x = GALLEY.spawn.x, y = GALLEY.spawn.y, angle = -Math.PI / 2;
    let hp = MAX_HP;
    let introT = 0, introBarK = 0, defeatT = 0;
    let introVideoDone = false, introVideoPending = false;
    let aiState = 'stalk'; // stalk | windup | dash | recover | fanWindup | staggered
    let aiT = 0;
    let dashDirX = 0, dashDirY = 0, dashHitPlayer = false, flurryLeft = 0;
    let hitFlashT = 0;
    let chefBurnT = 0, chefBurnTick = 0;
    let playerBurnT = 0, playerBurnTick = 0;
    let heldWeapon = null; // WEAPON_KINDS item currently carried by Santa
    let callout = null;
    let attackCycle = 0;
    let wasSwingDown = false, swingHitCd = 0, throwGraceT = 0;
    let lastPadA = false, skipPadA = false;
    let lastPlayerRoll = false;
    let lastPistolAmmo = null;
    let prevCoal = null, prevPresent = null;
    let roastAt = null;
    let lockedDoorObj = null;
    let benchedGuards = [];
    let stuckT = 0, knock = null;   // knock: {vx, vy, t} a blow shoving the Chef back
    let stoveSlams = 0, flamingHits = 0, ignitions = 0;   // counted for headless checks (and the summary a test prints)
    // -- the overhaul's state
    let sticks = 0, clatters = 0, clashes = 0, catches = 0, scoops = 0, smashed = 0;   // counted like the ones above
    let introFrom = 0, introDir = 1;  // the way he is facing when Santa walks in (away), and which way round he turns
    let phase2Shown = false;          // his shades have gone red
    let shadesFly = null;             // {vx, vy, vz, t}: knocked off his face as he goes down
    let fall = null;                  // {t, from, to}: his fall once he is beaten (which way he goes over)
    let fanKind = KIND.knife, fanCount = 0, fanTime = 0.46;   // what the fan he is raising is made of, and how long he holds it
    let poseName = 'wait', parryT = 0, releaseT = 0;          // what his body is doing (POSES); short flourishes over it
    let twirl = 0, twirlT = 1.2, walkT = 0, speedNow = 0, lastX = x, lastY = y;
    let staged = null;                // {pose, angle}: a cutscene (or a proof shot) has posed him; the fight does not move him
    let shot = null;                  // a named framing a cutscene is holding (SHOTS)
    let cutK = 0, cutDone = -1, cutSet = null, cutRoot = null;   // the dollhouse cut (cutWalls)
    let arenaK = 0, koCamT = 0;       // the arena camera: 0 following Santa .. 1 holding the room; seconds left on the fallen Chef
    let potAt = -9;
    const steamAcc = kitchen.steamers.map(() => 0);
    const pose = poseOf('wait'), want = poseOf('wait');

    function inGalley(px, py, pad = 0) {
      return px >= GALLEY.x0 - pad && px <= GALLEY.x1 + pad && py >= GALLEY.y0 - pad && py <= GALLEY.y1 + pad;
    }
    function overStove(px, py) {
      return px >= GALLEY.stove.x0 && px <= GALLEY.stove.x1 && py >= GALLEY.stove.y0 && py <= GALLEY.stove.y1;
    }
    // inside the island's body, grown by r all round
    function inStoveBody(px, py, r = 0) {
      return px > SB.x0 - r && px < SB.x1 + r && py > SB.y0 - r && py < SB.y1 + r;
    }
    function showCallout(text, color = '#ffe08a', dur = 1.4) {
      callout = { text, color, t: dur, max: dur };
    }
    // The room's centre toasts (HEAD CHEF DOWN!, the roast) are the HUD's: one box over every canvas, counted down by
    // the HUD whatever is paused. The level's own Evidence card can open under one (the slip lying on the galley
    // floor, two paces from where the Chef falls), and the toast printed across the card's lines. So tick takes the
    // room's toast down while that card is up and puts it back afterwards for what it had left (the callout, which
    // runs on the game's clock, waits under the card by itself: see draw). Whether it is still up, and for how long,
    // is the HUD's to say (hudNotice: index.html's own text, seconds and place) and not this file's to remember: the
    // HUD has one slot for every notice, which anything may have taken since (JINGLE!, DODGED!), and its clock is
    // not the wall's (it stops with the frames, and runs slow under 20 fps).
    // The room's own receipt card is a card as well (cardUp). It wipes whatever toast is up as it opens (openReceipt),
    // but it does not hold the game: Santa can walk off with it still up, over the roast, and that toast waits too.
    let toastText = '', toastHeld = 0;   // the room's last toast; the seconds one that is waiting has (0: none is)
    const cardUp = () => !!(play && play.reading) || showingReceipt;
    function toast(text, secs) {
      if (!flash) return;
      toastText = text;
      if (cardUp()) { toastHeld = secs; return; }   // raised with a card already up (the roast eaten on the frame the level's opens, or under the room's own): it waits too
      toastHeld = 0;
      flash(text, secs, true);
    }
    function tendToast() {
      if (cardUp()) {
        const up = hudNotice ? hudNotice() : null;
        if (up && up.centre && toastText && up.text === toastText) { toastHeld = up.left; flash('', 0); }
      } else if (toastHeld) {
        const left = toastHeld; toastHeld = 0;
        // (under a second of it is a blink nobody reads; and a notice the HUD has put up since has the slot)
        if (left >= 1 && !(hudNotice && hudNotice())) toast(toastText, left);
      }
    }
    // A blow that lands: play.js's hitstop, shake and camera punch (and slow-mo on the big ones). kind: FEEL's.
    function thump(kind, at) {
      const f = FEEL[kind];
      if (!f || !play) return;
      try {
        if (play.impact) play.impact(f[0], at || { x, y });
        if (f[1] && play.slow) play.slow(f[1]);
      } catch (_) {}
      const big = kind === 'ko' || kind === 'heavy', p = at || { x, y };
      rattle(p.x, p.y, big ? 1 : 0.45, kind === 'ko' ? 12 : big ? 4.5 : 3);   // whatever hangs near it rattles
    }
    // Something hit something at (rx, ry): whatever hangs within reach of it swings, and the copper says so.
    function rattle(rx, ry, power = 1, reach = 2.4) {
      let rang = false;
      for (const s of kitchen.swingers) {
        const d = Math.hypot(s.x - rx, s.y - ry);
        if (d > reach) continue;
        const k = Math.min(1, power * (1 - 0.6 * d / reach));
        if (k > s.swing) { s.swing = k; if (s.kind === 'pot' && k > 0.4) rang = true; }
      }
      const t = performance.now() * 0.001;
      if (rang && t - potAt > 0.2) { potAt = t; sfxPot(); }
    }
    // A bottle near (bx, by) goes: the glass, the noise, a star of its colour.
    function breakBottleNear(bx, by, reach = 0.45) {
      for (const b of kitchen.bottles) {
        if (!b.alive || Math.hypot(b.x - bx, b.y - by) > reach) continue;
        b.alive = false; b.mesh.visible = false; smashed++;
        sfxGlass();
        spawnSparks(b.x, b.h, b.y + 0.08, b.color, 10, 2.6);
        impactFlash(b.x, b.h + 0.1, b.y + 0.1, 1, b.color);
        return true;
      }
      return false;
    }
    function resetSet() {   // the room as it was before the fight: every bottle back on the hot line, nothing swinging
      for (const b of kitchen.bottles) { b.alive = true; b.mesh.visible = true; }
      for (const s of kitchen.swingers) s.swing = 0;
    }
    // What a cutscene, the music or a capture script can listen for, on window: galley:intro, galley:fight,
    // galley:phase2 and galley:chef_down, each with where the Chef is.
    function emit(name) {
      try { window.dispatchEvent(new CustomEvent('galley:' + name, { detail: { x, y, hp, state } })); } catch (_) {}
    }

    // ---- THE DOLLHOUSE CUT. The camera looks in over the transom (the south wall) and the engine-aisle bulkhead (the
    // east one), and at full height those two hide a third of the floor: everything within a tile and a half of them.
    // While Santa is in the room they are drawn GALLEY.cutH tall instead of 2.4: a parapet he and the Chef stand head
    // and shoulders over. Only the picture changes (yacht.js's own wall instances, squashed in y, and put back exactly
    // when he leaves, the mode changes or the floor resets). The walls are as solid as ever.
    const cutM = new THREE.Matrix4();
    function findCut() {
      const P = window.Port3D, root = P && P.yacht && P.yacht.root;
      if (!root) return null;
      if (cutSet && cutRoot === root) return cutSet;
      const found = [];
      const cut = (tx, ty) => (ty === GALLEY.y1 && tx >= GALLEY.x0 && tx <= GALLEY.x1) || (tx === GALLEY.x1 && ty >= GALLEY.y0 && ty < GALLEY.y1);
      root.traverse(o => {
        const g = o.isInstancedMesh && o.geometry && o.geometry.parameters;
        if (!g || Math.abs(g.height - 2.4) > 1e-3 || Math.abs(g.width - 0.98) > 1e-3 || Math.abs(g.depth - 0.98) > 1e-3) return;
        for (let i = 0; i < o.count; i++) {
          o.getMatrixAt(i, cutM);
          const e = cutM.elements;
          if (Math.abs(e[13] - 1.2) > 1e-3 || Math.abs(e[5] - 1) > 1e-3) continue;   // a wall block exactly as yacht.js lays it
          if (cut(Math.floor(e[12]), Math.floor(e[14]))) found.push({ mesh: o, i, base: cutM.clone() });
        }
      });
      cutSet = found; cutRoot = root; cutDone = -1;
      return cutSet;
    }
    function cutWalls(k) {
      const set = findCut();
      if (!set || !set.length || Math.abs(k - cutDone) < 0.002) return;
      const s = 1 - k * (1 - GALLEY.cutH / 2.4);
      for (const c of set) {
        cutM.copy(c.base); cutM.elements[5] *= s; cutM.elements[13] = 1.2 * s;
        c.mesh.setMatrixAt(c.i, cutM); c.mesh.instanceMatrix.needsUpdate = true;
      }
      cutDone = k;
    }

    // ---- THE ARENA CAMERA (docs/GALLEY_CAMERA_DEBATE.md). index.html asks focus() what the overhead camera should
    // look at (null: Santa, as everywhere else) and atmosphere.js asks frame() how tight. Inside the door the view
    // passes from following Santa to holding the room: its middle, leaned toward the two fighters, wide enough for
    // all of it. His entrance and his fall push in on the Chef. A cutscene can hold any of SHOTS with shot(name).
    // 0 when the two are at arm's length .. 1 with the room between them
    const apart = () => Math.max(0, Math.min(1, (Math.hypot(player.x - x, player.y - y) - CAM.sepNear) / (CAM.sepFar - CAM.sepNear)));
    const SHOTS = {
      room: () => ({ x: CAM.at.x, y: CAM.at.y, tight: CAM.far }),                         // the whole galley
      duel: () => ({ x: (x + player.x) / 2, y: (y + player.y) / 2, tight: 0.12 }),         // the two of them
      chef: () => ({ x: x + 0.3, y: y - 0.1, tight: 0.35 }),                               // the Chef, as close as a zone camera goes
      santa: () => ({ x: player.x, y: player.y, tight: 0.3 }),
      range: () => ({ x: GALLEY.stove.cx, y: GALLEY.stove.cy, tight: 0.2 }),               // across the burners
      board: () => ({ x: (BOARD.x0 + BOARD.x1) / 2, y: GALLEY.y0 + 1.2, tight: 0.35 }),    // his knife board, the block and the receipt
    };
    const camAt = { x: 0, y: 0 };
    function focus() {
      if (getMode() !== 'sneak') return null;
      if (shot && SHOTS[shot]) { const s = SHOTS[shot](); camAt.x = s.x; camAt.y = s.y; return camAt; }
      const life = healthNow();
      if (arenaK <= 0.001 || (life != null && life <= 0)) return null;   // (Santa down: the camera is his, for the death shot)
      let ax, ay;
      if (state === 'intro') {
        // on him: a fifth of the way to Santa puts the Chef left of centre in the clear of the title card, Santa beyond
        ax = x + (player.x - x) * 0.2; ay = y + (player.y - y) * 0.2;
      } else if (state === 'defeated' && koCamT > 0) {
        // on where he lies (he goes over backward from his feet), and that set low in the frame (CAM.koUp): the two
        // lines that say he is down are written across the middle of the screen, and he is what they are about
        const back = fall ? Math.min(1, fall.t / 0.9) * 0.95 : 0, lie = fall ? fall.to : angle;
        ax = x - Math.cos(lie) * back + CAM.koUp.x; ay = y - Math.sin(lie) * back + CAM.koUp.y;
      } else {
        const both = state === 'fight', far = both ? apart() : 1;
        const mx = both ? (player.x + x) / 2 : player.x, my = both ? (player.y + y) / 2 : player.y;
        const lean = CAM.leanNear + (CAM.lean - CAM.leanNear) * far;
        ax = CAM.at.x + (mx - CAM.at.x) * lean; ay = CAM.at.y + (my - CAM.at.y) * lean;
      }
      camAt.x = player.x + (ax - player.x) * arenaK; camAt.y = player.y + (ay - player.y) * arenaK;
      return camAt;
    }
    function frame() {
      if (shot && SHOTS[shot]) return SHOTS[shot]().tight;
      if (state === 'intro') return CAM.intro;
      if (state === 'defeated' && koCamT > 0) return CAM.ko;
      return state === 'fight' ? CAM.near + (CAM.far - CAM.near) * apart() : CAM.idle;
    }

    // ---- THE CHEF'S BODY. poseName is what the fight says he is doing (POSES); pose is where his joints are, eased
    // toward it, so every change of mind is a movement. Over it: a walk when he is moving, his breathing, the knife
    // turned over in his fingers whenever that hand is idle, the sash and the towel trailing, and the ponytail.
    const POSE_KEYS = Object.keys(POSE0);
    const POSE_RATE = { wait: 6, stance: 11, windup: 16, dash: 26, fan: 16, release: 30, recover: 10, parry: 28, stagger: 18, ko: 9 };
    const easeIO = k => k * k * (3 - 2 * k);
    function chefFrame(dt, now) {
      mesh.root.position.set(x, 0, y);
      mesh.root.rotation.y = Math.PI / 2 - angle;
      mesh.root.scale.setScalar(state === 'fight' && hitFlashT > 0 ? 1.07 : 1);   // the pop of a blow landing
      mesh.light.position.set(x, 2.5, y);
      mesh.tailGroup.visible = mesh.root.visible && mesh.rig3d.visible;
      if (!mesh.root.visible) { tail.live = false; return; }
      if (dt > 0) {
        const moved = Math.hypot(x - lastX, y - lastY);
        speedNow += (Math.min(14, moved / dt) - speedNow) * Math.min(1, dt * 12);
        lastX = x; lastY = y;
        walkT += dt * (5 + speedNow * 2.2);
        if (parryT > 0) parryT -= dt;
        if (releaseT > 0) releaseT -= dt;
        const name = staged ? staged.pose : parryT > 0 ? 'parry' : releaseT > 0 ? 'release' : poseName;
        Object.assign(want, POSE0, POSES[name]);
        // the walk: his legs, and the shoulders against them, over the stance
        const walk = name === 'stance' ? Math.min(1, speedNow / 2.2) : 0, st = Math.sin(walkT);
        want.lHip += st * 0.5 * walk; want.rHip -= st * 0.5 * walk;
        want.lKnee += Math.max(0, -st) * 0.55 * walk; want.rKnee += Math.max(0, st) * 0.55 * walk;
        want.twist += st * 0.1 * walk;
        const breath = Math.sin(now * 2.1);
        want.lean += breath * 0.015; want.lSh += Math.sin(now * 1.7) * 0.04; want.lEl += breath * 0.03;
        if (name === 'stagger') { want.sway = Math.sin(now * 18) * 0.14; want.headY = Math.sin(now * 9) * 0.3; }
        const k = 1 - Math.exp(-dt * (POSE_RATE[name] || 12));
        for (const key of POSE_KEYS) pose[key] += (want[key] - pose[key]) * k;
        twirlT -= dt;
        if (twirlT <= 0 && twirl <= 0 && (name === 'stance' || name === 'wait' || name === 'recover')) { twirl = 1; twirlT = name === 'wait' ? 1.5 : 1.7 + Math.random() * 1.9; }
        if (twirl > 0) twirl = Math.max(0, twirl - dt * (name === 'wait' ? 1.5 : 3));
      }
      applyPose(mesh, pose);
      mesh.knife.rotation.x = pose.grip + (twirl > 0 ? easeIO(1 - twirl) * Math.PI * 2 : 0);
      const trail = Math.min(0.9, speedNow * 0.09);
      mesh.sashTails.rotation.x = trail + Math.sin(now * 3.1) * 0.05;
      mesh.towel.rotation.x = trail * 0.8 + Math.sin(now * 2.7 + 1) * 0.04;
      // his fall: over backward, onto the deck (the pose has him on his knees first). As he goes over his legs come
      // out from under him and the apron lies down over them: from above he is a man laid out flat, arms wide. (Left
      // kneeling, the skirt stood up off the deck like a barrel with his knees in it.)
      const lay = fall ? easeIO(Math.max(0, Math.min(1, (fall.t - 0.42) / 0.5))) : 0;
      mesh.body.rotation.x = -1.46 * lay;
      mesh.leftLeg.rotation.z = 0.2 * lay; mesh.rightLeg.rotation.z = -0.14 * lay;
      if (lay > 0) {
        mesh.body.position.y = mesh.body.position.y * (1 - lay) + 0.11 * lay;
        const settle = (joint, to) => { joint.rotation.x += (to - joint.rotation.x) * lay; };
        settle(mesh.leftLeg, -0.06); settle(mesh.leftShin, 0.1); settle(mesh.rightLeg, -0.12); settle(mesh.rightShin, 0.3);
        mesh.apron.rotation.x *= 1 - lay;
        mesh.apron.scale.z += (0.6 - mesh.apron.scale.z) * lay;
      }
      // the shades: red when he is angry, off his face when he is beaten
      if (shadesFly) {
        if (dt > 0) {
          shadesFly.t += dt; shadesFly.vy -= 13 * dt;
          const sp = mesh.shades.position;
          sp.x += shadesFly.vx * dt; sp.y = Math.max(-1.7, sp.y + shadesFly.vy * dt); sp.z += shadesFly.vz * dt;
          mesh.shades.rotation.x += 9 * dt; mesh.shades.rotation.z += 6 * dt;
          if (shadesFly.t > 1.6) { shadesFly = null; mesh.shades.visible = false; }
        }
      }
      tailStep(dt);
    }
    function restChef() {   // the rig as it stands before anything has happened to it
      mesh.shades.visible = true; mesh.shades.position.copy(mesh.SHADES_REST); mesh.shades.rotation.set(0, 0, 0);
      mesh.koEyes.visible = false; mesh.lensMat.color.setHex(0x1c1408);
      mesh.fan.visible = false; mesh.fireGroup.visible = false; mesh.stunHalo.visible = false; mesh.ring.visible = true;
      mesh.body.rotation.x = 0; mesh.root.scale.setScalar(1);
      shadesFly = null; fall = null; phase2Shown = false; parryT = 0; releaseT = 0; twirl = 0; twirlT = 1.2; speedNow = 0;
      lastX = x; lastY = y; poseName = 'wait';
      Object.assign(pose, POSE0, POSES.wait);
      tail.live = false;
    }

    // ---- THE PONYTAIL: six points on a string (five links), the first tied to the back of his crown. Each step the
    // rest fall, keep their distance from the one above, and are pushed out of his head, his back and the deck. So it
    // hangs when he stands, streams behind a lunge, whips round when he turns and lies where he does when he is down.
    const tail = {
      p: Array.from({ length: CHEF.tail.length + 1 }, () => new THREE.Vector3()), v: Array.from({ length: CHEF.tail.length + 1 }, () => new THREE.Vector3()),
      live: false, at: new THREE.Vector3(), was: new THREE.Vector3(), d: new THREE.Vector3(), up: new THREE.Vector3(0, 1, 0),
      balls: [{ c: new THREE.Vector3(), r: 0.21 * CHEF.scale }, { c: new THREE.Vector3(), r: 0.3 * CHEF.scale }, { c: new THREE.Vector3(), r: 0.27 * CHEF.scale }],
    };
    const TAIL = { seg: CHEF.tailSeg * CHEF.scale, grav: 12, drag: 2.6 };
    function tailStep(dt) {
      const p = tail.p, v = tail.v;
      mesh.root.updateMatrixWorld(true);
      mesh.tailAnchor.getWorldPosition(tail.at);
      if (!tail.live || tail.at.distanceToSquared(p[0]) > 2.25) {   // the first frame, or he was moved: it hangs straight down
        for (let i = 0; i < p.length; i++) { p[i].set(tail.at.x, tail.at.y - i * TAIL.seg, tail.at.z); v[i].set(0, 0, 0); }
        tail.live = true;
      }
      p[0].copy(tail.at);
      if (dt > 0) {
        mesh.head.localToWorld(tail.balls[0].c.copy(mesh.skullAt));
        mesh.torso.localToWorld(tail.balls[1].c.set(0, 0.36, -0.01));
        mesh.torso.localToWorld(tail.balls[2].c.set(0, 0.08, -0.01));
        const steps = Math.min(4, Math.max(1, Math.ceil(dt / 0.012))), h = dt / steps, drag = Math.exp(-TAIL.drag * h);
        for (let s = 0; s < steps; s++) {
          for (let i = 1; i < p.length; i++) {
            const r = CHEF.tail[i - 1] * CHEF.scale;
            v[i].y -= TAIL.grav * h; v[i].multiplyScalar(drag);
            tail.was.copy(p[i]);
            p[i].addScaledVector(v[i], h);
            tail.d.subVectors(p[i], p[i - 1]);
            p[i].copy(p[i - 1]).addScaledVector(tail.d, TAIL.seg / (tail.d.length() || 1e-6));
            for (const b of tail.balls) {
              tail.d.subVectors(p[i], b.c);
              const l = tail.d.length(), need = b.r + r;
              if (l < need) p[i].copy(b.c).addScaledVector(tail.d, need / (l || 1e-6));
            }
            if (p[i].y < r + 0.02) p[i].y = r + 0.02;
            v[i].subVectors(p[i], tail.was).divideScalar(h);
          }
        }
      }
      for (let i = 0; i < mesh.tailSegs.length; i++) {
        const seg = mesh.tailSegs[i];
        seg.position.addVectors(p[i], p[i + 1]).multiplyScalar(0.5);
        seg.quaternion.setFromUnitVectors(tail.up, tail.d.subVectors(p[i], p[i + 1]).normalize());   // its +y back up the string: the band is on that end
      }
    }

    // ---- WHERE THROWN STEEL ENDS UP. A piece of debris is a weapon that has stopped flying:
    //   stuck:  in the knife board (it flew into the wood) or standing in a maple top (it came down on it point first), quivering
    //   tumble: knocked off steel, a body or another blade: it falls, bounces, rings, and comes to rest
    //   rest:   lying on a counter or the deck. On the deck Santa can scoop it up (STEEL.scoop).
    function landDebris(def, mode, o) {
      let d = debris.find(q => !q.on);
      if (!d) {   // all in use: the one that has lain longest goes, else the next in turn
        for (const q of debris) if (q.mode === 'rest' && (!d || q.t > d.t)) d = q;
        if (!d) d = debris[debrisNext = (debrisNext + 1) % debris.length];
      }
      d.on = true; d.mode = mode; d.def = def; d.x = o.x; d.y = o.y; d.h = o.h;
      d.vx = o.vx || 0; d.vy = o.vy || 0; d.vh = o.vh || 0; d.spin = o.spin || 0; d.flip = o.flip || 0;
      d.t = 0; d.bounces = 0; d.lean = o.lean || 0; d.wall = !!o.wall; d.seed = Math.random() * 6.28;
      dressBlade(d, kit, def.id, mode === 'stuck' ? 'tip' : 'mid');
      d.root.visible = true; d.root.scale.setScalar(1); d.ring.visible = false; d.glint.material.opacity = 0;
      d.turn.rotation.set(0, o.heading || 0, 0); d.tip.rotation.set(0, 0, 0);
      d.root.position.set(d.x, d.h, d.y);
      return d;
    }
    const tumbleOff = (def, px, py, vx, vy, vh) => landDebris(def, 'tumble', { x: px, y: py, h: THROW_H, vx, vy, vh,
      spin: (Math.random() < 0.5 ? -1 : 1) * (9 + Math.random() * 9), flip: 7 + Math.random() * 9, heading: Math.random() * 6.28 });
    function clearDebris() { for (const d of debris) { d.on = false; d.root.visible = false; } }
    // A thrown weapon has reached the edge of the room. Where the knife board is, a blade goes in and stays. Anywhere
    // else it is steel on steel (or on tile): sparks, and it comes back off the wall and falls on whatever is under it.
    function endAtWall(p) {
      const shape = WEAPON_SHAPE[p.def.id], speed = Math.hypot(p.vx, p.vy) || 1;
      const north = p.y < GALLEY.y0 + 0.2, south = p.y > GALLEY.y1 - 0.2, west = p.x < GALLEY.x0 + 0.2, east = p.x > GALLEY.x1 - 0.2;
      const wx = Math.max(GALLEY.x0 + 0.05, Math.min(GALLEY.x1 - 0.05, p.x)), wy = Math.max(GALLEY.y0 + 0.05, Math.min(GALLEY.y1 - 0.05, p.y));
      if (north && p.def.blade && wx > BOARD.x0 + 0.06 && wx < BOARD.x1 - 0.06) {
        const h = THROW_H + 0.02 + Math.random() * 0.22;
        landDebris(p.def, 'stuck', { x: wx, y: GALLEY.y0 + 0.03, h, wall: true, heading: Math.atan2(p.vx, p.vy), lean: (Math.random() - 0.5) * 0.3 });
        sticks++;
        sfxStick();
        spawnSparks(wx, h, GALLEY.y0 + 0.12, 0xc79c5e, 8, 2.2);      // chips of the board
        impactFlash(wx, h + 0.05, GALLEY.y0 + 0.14, 1);
        rattle(wx, GALLEY.y0, 1, 1.7);                                 // his own knives swing on their hooks
        if (p.onFire) for (let i = 0; i < 5; i++) ember(wx, h, GALLEY.y0 + 0.15, (Math.random() - 0.5) * 0.8, 0.8 + Math.random(), 0.3 + Math.random() * 0.5, 0.5 + Math.random() * 0.4, 2, 1);
        return 'stick';
      }
      let vx = p.vx, vy = p.vy;
      if (north || south) vy = -vy;
      if (west || east) vx = -vx;
      if (!north && !south && !west && !east) { vx = -vx; vy = -vy; }   // something inside the room stopped it: straight back
      const k = 0.2 + Math.random() * 0.14, side = (Math.random() - 0.5) * 2.4;
      tumbleOff(p.def, wx + vx / speed * 0.14, wy + vy / speed * 0.14, vx * k - vy / speed * side, vy * k + vx / speed * side, 1.6 + Math.random() * 1.7);
      clatters++;
      if (shape.steel) { sfxClink(1, shape.heavy); if (shape.heavy) sfxPot(); } else sfxThud(0.5);
      spawnSparks(wx, THROW_H, wy, p.onFire ? 0xff7818 : shape.steel ? 0xfff2c8 : 0xdcae72, shape.steel ? 13 : 6, shape.steel ? 3.8 : 2.4);
      if (shape.steel) impactFlash(wx, THROW_H + 0.06, wy, 1.4, p.onFire ? 0xffb060 : 0xffffff);
      rattle(wx, wy, 0.8, 1.9);
      if (north) breakBottleNear(wx, GALLEY.y0 + 0.08, 0.5);
      return 'clatter';
    }
    function updateDebris(dt, now) {
      const empty = state === 'fight' && !heldWeapon;
      for (const d of debris) {
        if (!d.on) continue;
        const shape = WEAPON_SHAPE[d.def.id];
        d.t += dt;
        if (d.mode === 'tumble') {
          const steps = Math.max(1, Math.ceil(dt / 0.02));
          for (let s = 0; s < steps && d.mode === 'tumble' && dt > 0; s++) {
            const h = dt / steps;
            d.vh -= 17 * h; d.h += d.vh * h;
            let nx = d.x + d.vx * h, ny = d.y + d.vy * h;
            if (nx < GALLEY.x0 + 0.12 || nx > GALLEY.x1 - 0.12) { d.vx *= -0.45; nx = Math.max(GALLEY.x0 + 0.12, Math.min(GALLEY.x1 - 0.12, nx)); }
            if (ny < GALLEY.y0 + 0.12 || ny > GALLEY.y1 - 0.12) { d.vy *= -0.45; ny = Math.max(GALLEY.y0 + 0.12, Math.min(GALLEY.y1 - 0.12, ny)); }
            if (topAt(nx, ny).h > d.h + 0.05 && topAt(d.x, d.y).h <= d.h + 0.05) { d.vx *= -0.4; d.vy *= -0.4; nx = d.x; ny = d.y; }   // the side of a fixture
            d.x = nx; d.y = ny;
            const top = topAt(d.x, d.y), floor = top.h + 0.03;
            if (d.h > floor || d.vh >= 0) continue;
            const hit = -d.vh;
            d.h = floor;
            if (top.wood && d.def.blade && d.bounces === 0 && hit > 2.4) {   // point first into the maple: it stands there
              d.mode = 'stuck'; d.wall = false; d.t = 0; d.h = top.h - 0.04; d.lean = (Math.random() - 0.5) * 0.5;
              dressBlade(d, kit, d.def.id, 'tip');
              sticks++; sfxStick();
              spawnSparks(d.x, top.h + 0.05, d.y, 0xc79c5e, 6, 1.8);
            } else if (hit > 1.5 && d.bounces < 4) {
              d.bounces++; d.vh = hit * 0.36; d.vx *= 0.55; d.vy *= 0.55; d.spin *= 0.6; d.flip *= 0.55;
              if (shape.steel) sfxClink(Math.min(1, hit / 5), shape.heavy); else sfxThud(0.3);
              if (shape.steel && !top.wood) { spawnSparks(d.x, d.h + 0.04, d.y, 0xfff0c0, 3, 1.8); impactFlash(d.x, d.h + 0.08, d.y, 0.6); }
              rattle(d.x, d.y, 0.3, 1.2);
              if (top.name === 'hotline') breakBottleNear(d.x, d.y, 0.3);
            } else {
              d.mode = 'rest'; d.t = 0; d.vx = d.vy = d.vh = 0;
              if (shape.steel) sfxClink(0.22, shape.heavy);
            }
          }
        }
        const life = d.mode === 'stuck' ? STEEL.stick : d.mode === 'rest' ? STEEL.rest : 99;
        if (d.t >= life) { d.on = false; d.root.visible = false; continue; }
        // Santa scoops a blade off the deck by walking over it (the same reach-and-go as the pickups)
        if (d.mode === 'rest' && STEEL.scoop && empty && d.h < 0.3 && d.t > STEEL.arm && Math.hypot(player.x - d.x, player.y - d.y) < STEEL.reach) {
          heldWeapon = d.def; scoops++;
          d.on = false; d.root.visible = false;
          sfx && sfx.tick && sfx.tick(); sfxClink(0.5, shape.heavy);
          showCallout(`SCOOPED UP ${d.def.name}! WHIP IT BACK!`, '#8ef2ff', 1.2);
          continue;
        }
        d.root.position.set(d.x, d.h, d.y);
        d.root.scale.setScalar(Math.min(1, (life - d.t) / 0.4));   // it goes the way it came: quickly
        if (d.mode === 'tumble') { d.turn.rotation.y += d.spin * dt; d.tip.rotation.x += d.flip * dt; d.tip.rotation.z = 0; }
        else if (d.mode === 'stuck') {
          const q = Math.exp(-d.t * 5) * Math.sin(d.t * 40);   // the quiver: a hard wag that dies away
          if (d.wall) d.tip.rotation.set(-0.1 + q * 0.06, d.lean + q * 0.3, 0.45);
          else d.tip.rotation.set(Math.PI / 2 - 0.12 + q * 0.2, d.lean, d.lean * 0.6 + q * 0.12);
        } else d.tip.rotation.set(0, 0, 0);
        const onDeck = d.mode === 'rest' && d.h < 0.3;
        d.ring.visible = onDeck && state === 'fight';
        if (d.ring.visible) { d.ring.position.y = 0.012; d.ring.material.opacity = empty ? 0.55 + 0.3 * Math.sin(now * 6 + d.seed) : 0.2; }
        d.shadow.visible = d.mode === 'tumble';
        if (d.shadow.visible) { d.shadow.position.y = topAt(d.x, d.y).h + 0.02 - d.h; d.shadow.scale.setScalar(0.55); }
        const wink = shape.glint ? Math.pow(Math.max(0, Math.sin(now * 2.6 + d.seed)), 14) : 0;   // lying steel still catches a lamp now and then
        d.glint.material.opacity = d.mode === 'tumble' ? 0 : wink * 0.9;
        d.glint.scale.setScalar(0.4 + wink * 0.8); d.glint.position.set(0, 0.12, 0);
      }
    }
    // A blade in the air, drawn (the projectile loop has just moved it).
    function placeFlight(p, dt, now) {
      const fx = p.fx, shape = WEAPON_SHAPE[p.def.id], speed = Math.hypot(p.vx, p.vy) || 1;
      p.age += dt; p.spin += p.def.spin * dt;
      fx.root.position.set(p.x, THROW_H, p.y);
      fx.root.rotation.y = -Math.atan2(p.vy, p.vx);   // its own +x: the way it is going
      fx.spin.rotation.y = p.spin;
      fx.tilt.rotation.set(0.2 * Math.sin(p.spin * 0.5 + 1), 0, 0.28 * Math.cos(p.spin * 0.37));
      const g = Math.pow(Math.max(0, Math.cos(p.spin * 2 + 0.6)), 6);   // twice a turn its flat comes round to the lamps
      const reach = (shape.tip - shape.mid) * 0.75;
      fx.glint.material.opacity = Math.min(1, shape.glint) * (0.3 + 0.7 * g);
      fx.glint.scale.setScalar((0.6 + 1.5 * g) * Math.max(0.01, shape.glint));
      fx.glint.position.set(Math.sin(p.spin) * reach, 0.1, Math.cos(p.spin) * reach);
      fx.glint.material.color.setHex(p.onFire ? 0xffd28a : 0xffffff);
      fx.arc.scale.setScalar((shape.tip - shape.mid) * 1.55);   // the crescent's rim is the path of its point (arcGeometry: .72 out)
      fx.arc.material.opacity = Math.min(1, 0.95 * shape.arc) * Math.min(1, p.age * 12);
      fx.arc.material.color.setHex(p.onFire ? 0xffc060 : shape.steel ? 0xffffff : 0xf0d8a8);
      fx.trail.scale.set(Math.min(2.4, 0.5 + speed * 0.14) * Math.min(1, p.age * 9), 1, p.onFire ? 0.52 : shape.steel ? 0.4 : 0.28);
      fx.trail.material.color.setHex(p.onFire ? 0xffa23a : p.owner === 'chef' ? 0xffdccc : 0xccefff);   // his are warm, Santa's cold
      fx.trail.material.opacity = p.onFire || shape.steel ? 0.95 : 0.55;
      fx.shadow.position.y = topAt(p.x, p.y).h + 0.03 - THROW_H;
      fx.shadow.scale.setScalar(0.62 + 0.14 * Math.abs(Math.sin(p.spin)));
      fx.aura.visible = p.onFire;
      if (p.onFire) fx.aura.scale.setScalar(1.15 + 0.25 * Math.sin(now * 31));
    }
    // The fan's telegraph: lanes on the deck, redder and wider as the throw comes.
    function layFan(on, wide) {
      const spread = wide ? FAN.wide : FAN.pair, base = Math.atan2(player.y - y, player.x - x);
      const ripe = 1 - Math.max(0, Math.min(1, aiT / fanTime));
      for (let i = 0; i < fanLanes.length; i++) {
        const m = fanLanes[i];
        if (!on || i >= spread.length) { m.visible = false; continue; }
        const a = base + spread[i], dx = Math.cos(a), dy = Math.sin(a);
        let px = x + dx * 0.5, py = y + dy * 0.5, len = 0;
        for (; len < 12; len += 0.12) { px += dx * 0.12; py += dy * 0.12; if (throwBlocked(px, py)) break; }
        layStrip(m, x + dx * 0.5, y + dy * 0.5, 0.046, a, len, FAN.width * (0.6 + 0.8 * ripe));
        m.material.opacity = 0.3 + 0.55 * ripe;
      }
    }
    // The island is new: a save or a checkpoint from before it can put Santa inside it, where every step is refused.
    // Anyone standing in it is set down at the nearest free edge. Normal play never gets here (he cannot walk in).
    function clearOfStove() {
      if (!stoveCollider || !world.canOccupy || !inStoveBody(player.x, player.y, 0.3) || world.canOccupy(player.x, player.y)) return;
      const out = 0.32;
      const exits = [[player.x, SB.y1 + out], [SB.x0 - out, player.y], [SB.x1 + out, player.y], [player.x, SB.y0 - out]]
        .sort((a, b) => Math.hypot(a[0] - player.x, a[1] - player.y) - Math.hypot(b[0] - player.x, b[1] - player.y));
      for (const [ex, ey] of exits) if (world.canOccupy(ex, ey)) { player.x = ex; player.y = ey; return; }
    }
    // The other fixtures are new as well (the overhaul), and so is the open floor where the bulkhead stubs were: the
    // same for anyone a save has left standing inside a counter. Rings outward until there is somewhere to stand.
    function clearOfFixtures() {
      if (!world.canOccupy || !inGalley(player.x, player.y, -0.05) || world.canOccupy(player.x, player.y)) return;
      for (let r = 0.15; r <= 2.4; r += 0.15) for (let a = 0; a < 16; a++) {
        const ex = player.x + Math.cos(a * Math.PI / 8) * r, ey = player.y + Math.sin(a * Math.PI / 8) * r;
        if (inGalley(ex, ey, -0.3) && world.canOccupy(ex, ey)) { player.x = ex; player.y = ey; return; }
      }
    }
    // The wall hug (player.js: push into anything solid for a third of a second and he puts his back to it) is a
    // sneaking move. In a knife fight it glues him to the island he is kiting round, so while the Chef is up, and
    // always against the island itself, the hold is let go every frame and never completes. Tab still crouches.
    function noWallHug() {
      const fighting = (state === 'intro' || state === 'fight') && inGalley(player.x, player.y, 0.2);
      if (!fighting && !inStoveBody(player.x, player.y, 0.62)) return;
      const ctl = window.Port3D && window.Port3D.controller;
      if (!ctl || !ctl.detachWall) return;
      const w = player.wall;
      if (!w || fighting || inStoveBody(w.wx, w.wy, 0.05)) ctl.detachWall();
    }
    function spawnSparks(sx, sy, sz, color, n = 10, speed = 3.5) {
      const m = sparkMat(color);
      for (let i = 0; i < n; i++) {   // from the pool: the oldest spark goes if all are in the air
        const s = sparks[sparkNext = (sparkNext + 1) % sparks.length];
        s.mesh.material = m; s.mesh.position.set(sx, sy, sz); s.mesh.visible = true;
        const a = Math.random() * Math.PI * 2;
        const sp = speed * (0.4 + Math.random() * 0.9);
        s.vx = Math.cos(a) * sp; s.vy = 1.5 + Math.random() * 3.2; s.vz = Math.sin(a) * sp; s.life = 0.35 + Math.random() * 0.3;
      }
    }

    function setGalleyDoorLocked(locked) {
      const doorKey = GALLEY.door.y * level.width + GALLEY.door.x;
      const d = world.doors && world.doors.get(doorKey);
      if (d) {
        lockedDoorObj = d;
        if (locked) { d.open = false; d.t = 0; d.chefLocked = true; }
        else { d.chefLocked = false; d.open = true; }
      }
    }
    // The lock itself. world.passDoor is how anything opens a door: a guard on a path (stealth.js followPath), Santa's
    // shoulder (player.js), his running breach (combat.js). Nothing in it knew of the galley's lock: tick() shut the
    // door again every frame, which held Santa (it also stands him back from the sill) and nobody else, so a guard on
    // his trail opened it and came through into the duel a frame at a time. While the fight is on, this door answers
    // no to all of them (a guard waits at it, as at any door that has not opened yet). Wrapped as ending.js wraps it
    // for the stern gate: this one door, only from his entrance to the end of the fight; every other call goes through.
    const passDoor0 = world.passDoor;
    if (passDoor0) {
      world.passDoor = (px, py, o) =>
        px === GALLEY.door.x && py === GALLEY.door.y && (state === 'intro' || state === 'fight') ? false : passDoor0(px, py, o);
    }

    // The duel is a duel: whoever is in the room when it begins is taken off the stage and put to sleep for it (the
    // steward on his round, a body Santa laid out by the door), and so is anyone found in it after: tick() asks again
    // every frame of the fight, as doomrooms.js does for its rooms, for the one on Santa's heels when the door shut
    // behind him. (true) adds to the bench and never forgets who is on it; (false) gives every one of them back.
    // One who is in Santa's own hands (held as a shield, or a body by the collar) is let go of first: benched in them
    // he was carried through the whole fight unseen, at a carrying man's pace. And in his hands is in the room,
    // wherever the man himself lies: a body in tow is 0.7 behind Santa's back, so with Santa walking straight in it
    // was still a hair short of this reach, in the doorway, on the fight's first frame, and the fight opened with
    // Santa at a dragging man's pace and no roll until he turned or walked on. A man taken from his hands that far
    // back is set down at Santa's feet (in the room whenever this runs) before he is hidden. With the mouse or the
    // right stick Santa faces the cursor, not the way he walks, and combat.js moves a body in tow only while he can
    // see the spot behind his back: with the cursor off to one side the body hangs on the jamb, out in the corridor,
    // still in his hand. Hidden where it lay it was on the wrong side of the shut door, where the corridor's patrol
    // could still find it (stealth.js noticeBodies did not know `offstage` then): a man down called over bare deck,
    // the floor put on caution in the middle of the duel, and the win handing the body back out there. So nobody is
    // on this bench outside the room.
    // And a man on the bench says nothing, finds nothing and is in nobody's hands. That is stealth.js's own rule now
    // (the engine overhaul): its noise() and brawl() pass over a man who is dormant or offstage, so Santa's roll
    // beside where he was put to sleep no longer has him say "Sir? This deck is closed." from nowhere; noticeBodies
    // passes over a body that is offstage; canDrag (and canBag, which asks it) answers no for one, so F swings and V
    // does nothing beside a hidden body; and play.js draws no line for a man who is off the stage. This file used to
    // do each of those by hand (his "?" cooldown held at Infinity, the two Stealth functions wrapped).
    const seat = (g, offstage, dormant) => {
      benchedGuards.push({ g, offstage, dormant });
      g.offstage = true; g.dormant = true;
    };
    const unseat = (b, wake) => { b.g.offstage = b.offstage; if (wake) b.g.dormant = b.dormant; };
    function benchGalleyGuards(bench) {
      if (bench) {
        for (const g of Stealth.guards || []) {
          const inHand = !!combat && (combat.held === g || combat.dragging === g);
          if (!g.offstage && (inHand || inGalley(g.x, g.y, 0.5))) {
            if (inHand) {
              if (combat.letGo) combat.letGo();
              if (!inGalley(g.x, g.y, 0.5) && inGalley(player.x, player.y, 0.5)) { g.x = player.x; g.y = player.y; }
            }
            seat(g, g.offstage, g.dormant);
          }
        }
      } else {
        for (const b of benchedGuards) unseat(b, true);
        benchedGuards = [];
      }
    }
    // Whose room this is: the man whose post is in it (levels.js's steward_2, on the round STEWARD gives him). A
    // guard's post is where every way back stands him (play.js respawn -> stealth.js resetAll), so it is the one thing
    // about him that a save, a rewind and a cold load all agree on.
    const postedHere = g => !!(g && g.home) && inGalley(g.home.x, g.home.y, 0.5);
    // The win gives the bench back, all but the room's own man: the steward does not walk his round in on a Santa
    // reading the receipt (nor come round beside him: a sack's bonk wears off in seconds), and every way back finds
    // him asleep at his post in here, where settleBench() takes him off again. Nobody else can be left asleep past
    // this moment. A save keeps `dormant` and not `offstage` (sack.js guardState), and every way back stands a living
    // guard at his post before reset() runs: a man from outside the room who was still on this bench when a save was
    // made (the one in the doorway on Santa's heels, a hostage walked in, a man laid out by the door) came back at his
    // own post on the stage and asleep, drawn with his sight cone, never moving, turning or noticing, and nothing
    // Santa has could touch him, for the rest of the run and in every save after it. So, now, a man from outside:
    //   out for good (dead, in the sack, or knocked out with no time on his clock): he lies where he fell again;
    //   on his feet, or down only for the seconds a bonk, coal or dust lasts: he is at his post on his round, as a
    //   way back would stand him. Where he was benched he is a pace from Santa, frozen mid-chase or about to come
    //   round: the fight was his time to give that up. resetAll also forgets the floor's alert, which is not this
    //   room's to clear, so that is kept across the call (as doomrooms.js finish() keeps it across a Doom Room).
    // The man who is kept is nothing left to find (`found`, as stealth.js marks a man in the sack): noticeBodies does
    // not know `offstage` either, and with the steward laid out before the fight, a guard who looked in after it
    // called a man down over bare deck, put the floor on caution and went to search the spot.
    function releaseBench() {
      const toPost = [];
      benchedGuards = benchedGuards.filter(b => {
        const g = b.g;
        if (postedHere(g)) { g.found = true; return true; }
        unseat(b, true);
        const forGood = g.bagged || g.state === 'dead' || (g.state === 'ko' && !Number.isFinite(g.timer));
        if (!forGood && !b.dormant && !g.boss) toPost.push(g);
        return false;
      });
      if (!toPost.length) return;
      const floor = { exposure: Stealth.exposure, lit: Stealth.lit, shooter: toPost.includes(Stealth.shooter) ? null : Stealth.shooter,
        phase: Stealth.phase, phaseTimer: Stealth.phaseTimer, lastKnown: Stealth.lastKnown };
      Stealth.resetAll(g => toPost.includes(g));
      Object.assign(Stealth, floor);
    }
    // The bench after a respawn or a restore (reset). A fight that was lost gives everyone back. One that was WON
    // keeps the room's own man off (releaseBench gave the rest back as he fell): the steward does not walk back in on
    // a Santa reading the receipt, and that has to be so however this moment was reached. A save keeps each guard's
    // `dormant` and not his `offstage` (sack.js guardState), and by now the restore has put `dormant` back as it was
    // saved, so the two are put in step from the flag:
    //   the Chef still to fight: nobody is benched. This session's are on the stage and awake again.
    //   the Chef down: whoever was asleep on the bench when that save was made (in this room: his post) is off the stage.
    // The bench used to be undone only if the fight was still running. A win and then a rewind behind it (a death
    // before the next save, L, the drawer's restart) left the steward awake and off the stage: on his round, raising
    // the alarm, unseen and unhittable, and through the rematch too. A save made after the win and loaded cold stood
    // him in the room for good, drawn and asleep on his feet.
    function settleBench() {
      const down = flags.has('galley_chef_down');
      for (const b of benchedGuards) unseat(b, !down);
      benchedGuards = [];
      if (!down) return;
      for (const g of Stealth.guards || []) {
        if (g.dormant && !g.offstage && inGalley(g.x, g.y, 0.5)) { seat(g, false, false); g.found = true; }   // (found: as releaseBench leaves him)
      }
    }

    // A thrown weapon's picture is a flight from the pool: when it lands the flight goes back.
    function dropProjectile(p) {
      if (!p.fx) return;
      p.fx.busy = false; p.fx.root.visible = false; p.fx = null;
    }
    function clearProjectiles() {
      for (const p of projectiles) dropProjectile(p);
      projectiles.length = 0;
    }
    function hideAim() {
      aim = null; aimWasHot = false;
      aimLine.visible = aimTop.visible = aimBlaze.visible = aimRing.visible = false;
    }

    function activatePickups(on) {
      for (const pk of pickups) {
        pk.active = on;
        pk.respawnT = 0;
        pk.group.visible = on;
      }
    }

    function beginEncounter() {
      state = 'intro';
      introT = INTRO_TIME;
      introBarK = 0;
      defeatT = 0;
      hp = MAX_HP;
      x = GALLEY.spawn.x;
      y = GALLEY.spawn.y;
      // His entrance (the overhaul): he does not look round. His back is to Santa and the knife is turning over in
      // his fingers; then he turns (INTRO: the ponytail comes round after him) and settles into the stance.
      introFrom = Math.atan2(player.y - y, player.x - x) + Math.PI;
      introDir = Math.sin(CAM_AZ - introFrom) >= 0 ? 1 : -1;   // round by way of the camera: the turn is seen from the front
      angle = introFrom;
      aiState = 'stalk'; aiT = 0.85; flurryLeft = 0;
      hitFlashT = 0; chefBurnT = 0; playerBurnT = 0;
      wasSwingDown = false; swingHitCd = 0; throwGraceT = 0; lastPlayerRoll = false; intro2Said = false;
      heldWeapon = null; hideAim();
      stuckT = 0; knock = null; stoveSlams = 0; flamingHits = 0; ignitions = 0;
      sticks = 0; clatters = 0; clashes = 0; catches = 0; scoops = 0; smashed = 0;
      buildNav();
      attackCycle = 0; fanCount = 0; staged = null; koCamT = 0;
      restChef(); resetSet();
      mesh.root.visible = true;
      mesh.root.position.set(x, 0, y);
      mesh.root.rotation.set(0, Math.PI / 2 - angle, 0);
      lane.visible = false; roast.visible = false; roastAt = null;
      clearProjectiles(); clearDebris(); layFan(false);
      activatePickups(true);
      benchGalleyGuards(true);
      setGalleyDoorLocked(true);
      if (player.y < GALLEY.y0 + 0.45) player.y = GALLEY.y0 + 0.55;
      sfx && sfx.thunk && sfx.thunk();
      sfxBladeScrape();
      chefVoice('taunt');
      playChefVo('chef_intro_01', true);
      if (typeof Elfcom !== 'undefined' && Elfcom.event) Elfcom.event('trigger', 't_galley_intro');
      showCallout('WELCOME TO MY KITCHEN.', '#ffdf88', 2.8);
      emit('intro');
    }

    // A hit on a staggered Chef, or a counter, does 2.5x. label: words, or a function of the damage dealt.
    // feel: FEEL's kind for the blow ('tap' a jab, 'thrown' a weapon landing, 'heavy' a flaming one), or null for
    // none (the burn's ticks). Anything multiplied is at least heavy.
    // o.mult: the blow's own multiplier when he is not staggered (a flaming hit's, FLAME.mult).
    // o.flat: exactly `amount` whatever state he is in (the burn's ticks, see FLAME).
    function damageChef(amount, isCounter = false, label = null, feel = 'tap', o = {}) {
      if (state !== 'fight') return;
      const mult = o.flat ? 1 : (aiState === 'staggered' || isCounter) ? 2.5 : (o.mult || 1);
      const dealt = Math.max(1, Math.round(amount * mult));
      if (typeof label === 'function') label = label(dealt);
      hp = Math.max(0, hp - dealt);
      hitFlashT = 0.16;
      spawnSparks(x, 1.1, y, mult > 1 ? 0xffe26a : 0xff3b3b, mult > 1 ? 18 : 10, mult > 1 ? 5.2 : 3.4);
      if (mult > 1) {
        sfxClang(); sfx && sfx.hit && sfx.hit();
        showCallout(label || `COUNTER SLASH! -${dealt}`, '#ffe46a', 1.15);
      } else {
        sfx && sfx.hit && sfx.hit();
        if (label) showCallout(label, '#ff9c7a', 1.0);
      }
      if (hp <= 0) { defeatChef(); return; }
      if (feel) {
        thump(mult > 1 && feel !== 'heavy' ? 'heavy' : feel);
        if (feel !== 'tap') sfxThud(feel === 'heavy' ? 1 : 0.7);
        chefVoice('hurt');
      }
      if (hp <= MAX_HP * 0.5 && !phase2Shown) {
        phase2Shown = true;
        mesh.lensMat.color.setHex(0xff2a1c);   // behind the shades, red
        sfxBladeScrape();
        chefVoice('roar');
        playChefVo('chef_intro_03');
        showCallout('PHASE 2 · NO RELATION. TIME TO CARVE!', '#ff5a4a', 1.6);
        emit('phase2');
      }
    }

    function igniteChef() {
      chefBurnT = FLAME.burn;
      chefBurnTick = 0.45;
      mesh.fireGroup.visible = true;
      aiState = 'staggered';
      aiT = Math.max(aiT, 1.6);
      lane.visible = false;
      sfxIgnite(); sfxSizzle(1);
      chefVoice('panic');
      spawnSparks(x, 1.1, y, 0xff7014, 22, 5.2);
      for (let i = 0; i < 10; i++) ember(x + (Math.random() - 0.5) * 0.5, 0.8 + Math.random() * 0.9, y + (Math.random() - 0.5) * 0.5,
        (Math.random() - 0.5) * 1.6, 1.4 + Math.random() * 2, (Math.random() - 0.5) * 1.6, 0.6 + Math.random() * 0.5, 3.5, 1.3);
      showCallout('CHEF ON FIRE! "MY APRON! IT BURNS!"', '#ff9238', 1.9);
    }

    function defeatChef() {
      state = 'defeated';
      defeatT = 0;
      lane.visible = false;
      clearProjectiles(); layFan(false);
      activatePickups(false);
      heldWeapon = null; hideAim();
      knock = null;
      chefBurnT = 0; playerBurnT = 0;
      mesh.fireGroup.visible = false;
      mesh.stunHalo.visible = false;
      sfxClang(); sfxCounterChime(); sfxThud(1.2);
      stopChefVo();   // a man knocked out is not still boasting
      chefVoice('ko');
      thump('ko');
      for (const b of BURNERS) burnerBurst(b, 5, 1.2);   // the whole range cheers
      stoveFlare = 1;
      spawnSparks(x, 1.1, y, 0xffffff, 22, 4.5);
      spawnSparks(x, 0.9, y, 0xd81b28, 16, 4.0);
      // The shades come off his face (where the toque used to fly), and he goes over backward: away from whatever
      // hit him, or whichever way nearest that there is two tiles of clear deck to lie on.
      shadesFly = { vx: (Math.random() - 0.5) * 2.2, vy: 4.6, vz: 1.2 + Math.random() * 1.4, t: 0 };
      mesh.koEyes.visible = true; mesh.fan.visible = false;
      poseName = 'ko'; parryT = 0; releaseT = 0;
      let lie = angle;
      for (const turn of [0, 0.6, -0.6, 1.2, -1.2, 1.9, -1.9, Math.PI]) {
        const back = angle + turn + Math.PI, bx = Math.cos(back), by = Math.sin(back);
        if ([0.7, 1.3, 1.9].every(r => canChefOccupy(x + bx * r, y + by * r, 0.2))) { lie = angle + turn; break; }
      }
      fall = { t: 0, from: angle, to: lie };
      koCamT = CAM.koHold;
      emit('chef_down');
      setGalleyDoorLocked(false);
      releaseBench();   // (before any save can be made: who stays off the stage now is who every way back will find in here)
      // The roast lands on the deck in front of where he stood, not on him: toward whoever beat him if there is
      // deck there, to one side or the other if not (it is picked up from well over a pace away either way).
      roastAt = { x, y };
      for (const turn of [0, Math.PI / 2, -Math.PI / 2]) {
        const rx = x + Math.cos(lie + turn) * 0.7, ry = y + Math.sin(lie + turn) * 0.7;
        if (canChefOccupy(rx, ry, 0.3)) { roastAt = { x: rx, y: ry }; break; }
      }
      roast.position.set(roastAt.x, 0, roastAt.y); roast.visible = true;
      setFlag && setFlag('galley_chef_down');
      if (combat && combat.ammo) combat.ammo.cookie = (combat.ammo.cookie || 0) + 1;
      toast('HEAD CHEF DOWN! +1 COOKIE · GRAB THE ROAST (+40 HP) & CHECK THE COUNTER RECEIPT!', 4.2);
      showCallout('GALLEY CLEARED — CHECK THE RECEIPT & HEAD FOR THE SUN DECK!', '#7dff9e', 3.0);
    }

    function triggerPerfectDodge() {
      if (aiState === 'staggered') return;
      aiState = 'staggered'; aiT = 2.0; flurryLeft = 0; lane.visible = false;
      sfxCounterChime();
      spawnSparks(player.x, 0.9, player.y, 0xffe46a, 14, 4.2);
      play && play.slow && play.slow(0.22);
      showCallout('PERFECT DODGE! COUNTER NOW (Q / LMB / WHIP WEAPON)!', '#ffe875', 1.6);
    }

    function throwWeapon(owner, def, sx, sy, ang) {
      const fx = flights.find(f => !f.busy) || null;   // twelve in the pool: more than the two of them can have in the air
      const p = {
        owner,
        def,
        fx,
        x: sx,
        y: sy,
        vx: Math.cos(ang) * def.speed,
        vy: Math.sin(ang) * def.speed,
        life: 2.2,
        onFire: false,
        dodgedByPlayer: false,
        dead: false,
        age: 0,
        spin: Math.random() * 6.28,
      };
      if (fx) {
        fx.busy = true; fx.root.visible = true; fx.root.scale.setScalar(1.18); fx.aura.visible = false;
        dressBlade(fx, kit, def.id);
        placeFlight(p, 0, performance.now() * 0.001);
      }
      sfxWhoosh(owner === 'santa' ? 1.15 : 0.95);
      if (WEAPON_SHAPE[def.id].steel) sfxWhirl(def.spin / 6.28, owner === 'santa' ? 1.12 : 0.9);
      projectiles.push(p);
    }
    // A thrown weapon struck a body: it drops where it hit, knocked a little back the way it came.
    function dropFrom(p) {
      const speed = Math.hypot(p.vx, p.vy) || 1, side = (Math.random() - 0.5) * 3;
      tumbleOff(p.def, p.x, p.y, -p.vx * 0.22 - p.vy / speed * side, -p.vy * 0.22 + p.vx / speed * side, 2.2 + Math.random() * 1.4);
    }
    // Santa's throw has met one of the Chef's in the air: the Chef's is knocked out of it, and Santa's flies on.
    function clash(p, q) {
      clashes++;
      const mx = (p.x + q.x) / 2, my = (p.y + q.y) / 2, speed = Math.hypot(p.vx, p.vy) || 1;
      sfxClash();
      spawnSparks(mx, THROW_H, my, 0xffffff, 16, 5); spawnSparks(mx, THROW_H, my, 0xffe27a, 10, 3.6);
      impactFlash(mx, THROW_H + 0.1, my, 2.4);
      tumbleOff(q.def, q.x, q.y, p.vx / speed * 3.2 + (Math.random() - 0.5) * 2.4, p.vy / speed * 3.2 + (Math.random() - 0.5) * 2.4, 3.4);
      dropProjectile(q); q.dead = true;
      thump('tap', { x: mx, y: my });
      showCallout(WEAPON_SHAPE[p.def.id].steel ? 'STEEL ON STEEL! KNOCKED IT OUT OF THE AIR!' : 'KNOCKED HIS BLADE OUT OF THE AIR!', '#dff4ff', 1.0);
    }

    // What stops a thrown weapon: the galley's edge and anything taller than its flight. The island is not (it is
    // flown over, and the burners are what it is thrown across for); the bulkheads and the door are.
    function throwBlocked(px, py) {
      if (!inGalley(px, py, -0.15)) return true;
      if (overStove(px, py)) return false;
      return !!(world && world.canOccupy && !world.canOccupy(px, py, 0.12, THROW_H));
    }
    // Where Santa's throw goes from where he stands, facing as he faces: toward the cursor / his heading, pulled onto
    // the Chef when he is roughly faced (the same assist the throw has always had). The aim line draws this and
    // throwHeldWeapon throws it, so what the line shows is what happens.
    function throwHeading() {
      let ang = player.angle;
      const angToChef = Math.atan2(y - player.y, x - player.x);
      const diff = Math.abs(Math.atan2(Math.sin(angToChef - ang), Math.cos(angToChef - ang)));
      const locked = state === 'fight' && diff < 0.35;
      if (locked) ang = angToChef;
      return { ang, locked };
    }
    // The throw, flown ahead in AIM.step strides exactly as the projectile loop flies it: ignite over the range, hit
    // the Chef, stop at a wall. ignite: where along it the weapon would catch ({x, y, d} from the hand), or null.
    function aimSolve() {
      const { ang, locked } = throwHeading();
      const dx = Math.cos(ang), dy = Math.sin(ang);
      const sx = player.x + dx * 0.45, sy = player.y + dy * 0.45;
      let px = sx, py = sy, len = 0, ignite = null, hitsChef = false;
      for (let i = 0; len < AIM.reach; i++) {
        px += dx * AIM.step; py += dy * AIM.step; len += AIM.step;
        if (!ignite && overStove(px, py)) ignite = { x: px, y: py, d: len };
        if (Math.hypot(x - px, y - py) < 0.85) { hitsChef = true; break; }
        if (throwBlocked(px, py)) break;
      }
      return { ang, locked, sx, sy, ex: px, ey: py, len, ignite, hitsChef, flaming: !!ignite, trick: !!ignite && hitsChef };
    }
    // The stretch of a ray (from sx, sy along dx, dy, len long) that lies over the range top, as [from, to] along it.
    function overRangeTop(sx, sy, dx, dy, len) {
      const hw = 1.24, hd = 0.56;
      let t0 = 0, t1 = len;
      for (const [p, d, lo, hi] of [[sx, dx, GALLEY.stove.cx - hw, GALLEY.stove.cx + hw], [sy, dy, GALLEY.stove.cy - hd, GALLEY.stove.cy + hd]]) {
        if (Math.abs(d) < 1e-6) { if (p < lo || p > hi) return null; continue; }
        let a = (lo - p) / d, b = (hi - p) / d;
        if (a > b) { const s = a; a = b; b = s; }
        t0 = Math.max(t0, a); t1 = Math.min(t1, b);
        if (t0 >= t1) return null;
      }
      return [t0, t1];
    }
    function layStrip(mesh, sx, sy, h, ang, len, width) {
      mesh.position.set(sx, h, sy); mesh.rotation.y = -ang; mesh.scale.set(Math.max(0.01, len), 1, width);
      stripLength(mesh, len, AIM.perTile); mesh.visible = len > 0.05;
    }
    function updateAim(dt, now) {
      const holding = !!heldWeapon && state === 'fight';
      aim = holding ? aimSolve() : null;
      const hot = !!(aim && aim.flaming);
      aimHot += ((hot ? 1 : 0) - aimHot) * Math.min(1, dt * 14);
      if (hot && !aimWasHot && now - aimHotAt > 0.45) {   // the moment of finding it: the burners answer
        aimHotAt = now; stoveFlare = Math.max(stoveFlare, 0.7);
        sfxSizzle(0.55); sfx && sfx.tick && sfx.tick();
        for (const b of BURNERS) burnerBurst(b, 2, 0.7);
      }
      aimWasHot = hot;
      if (!aim) { aimLine.visible = aimTop.visible = aimBlaze.visible = aimRing.visible = false; return; }
      const pulse = 0.5 + 0.5 * Math.sin(now * 13);
      aimTex.offset.x = -((now * (hot ? 4.6 : 1.9)) % 1);
      // on the deck, hand to wherever it stops
      layStrip(aimLine, aim.sx, aim.sy, 0.04, aim.ang, aim.len, hot ? AIM.width * 1.35 : AIM.width);
      aimLine.material.color.setHex(hot ? AIM.hot : aim.locked ? 0xe8fbff : AIM.cool);
      aimLine.material.opacity = hot ? 0.9 + 0.1 * pulse : aim.locked ? 0.66 : 0.46;
      // over the range top, where the deck line is hidden under the island
      const top = overRangeTop(aim.sx, aim.sy, Math.cos(aim.ang), Math.sin(aim.ang), aim.len);
      if (top) {
        layStrip(aimTop, aim.sx + Math.cos(aim.ang) * top[0], aim.sy + Math.sin(aim.ang) * top[0], 1.035, aim.ang, top[1] - top[0], AIM.width * 1.5);
        aimTop.material.opacity = 0.8 + 0.2 * pulse;
      } else aimTop.visible = false;
      // from where it catches to where it lands: the burning stretch, wide and bright
      if (hot) {
        layStrip(aimBlaze, aim.ignite.x, aim.ignite.y, 0.036, aim.ang, Math.max(0, aim.len - aim.ignite.d), 0.62 + 0.12 * pulse);
        aimBlaze.material.opacity = 0.42 + 0.3 * pulse;
      } else aimBlaze.visible = false;
      // where it ends: on the Chef if it reaches him
      const rx = aim.hitsChef ? x : aim.ex, ry = aim.hitsChef ? y : aim.ey;
      aimRing.position.set(rx, 0.045, ry);
      aimRing.scale.setScalar(aim.hitsChef ? 3.1 + 0.35 * pulse : 1);
      aimRing.material.color.setHex(hot ? AIM.gold : aim.hitsChef ? 0xffffff : AIM.cool);
      aimRing.material.opacity = aim.hitsChef ? 0.95 : 0.6;
      aimRing.visible = true;
    }

    function throwHeldWeapon() {
      if (!heldWeapon || state !== 'fight') return false;
      const def = heldWeapon;
      heldWeapon = null;
      throwGraceT = 0.32;
      // Aim toward cursor / facing, with gentle assist toward the Chef if roughly facing him
      const { ang } = throwHeading();
      throwWeapon('santa', def, player.x + Math.cos(ang) * 0.45, player.y + Math.sin(ang) * 0.45, ang);
      showCallout(`WHIPPED ${def.name}!`, '#92ecff', 0.9);
      hideAim();
      return true;
    }

    function launchChefThrow() {
      sfxBladeScrape();
      chefVoice('throw');
      const baseAng = Math.atan2(player.y - y, player.x - x);
      const spread = hp <= MAX_HP * 0.5 ? FAN.wide : FAN.pair;
      // Steel only (the overhaul): what he raised in his hand is what he throws, a fan of knives or a fan of cleavers.
      for (const off of spread) {
        const a = baseAng + off;
        throwWeapon('chef', fanKind, x + Math.cos(a) * 0.5, y + Math.sin(a) * 0.5, a);
      }
      releaseT = 0.3;
    }

    function canChefOccupy(nx, ny, r = CHEF_R) {
      if (!inGalley(nx, ny, -0.35)) return false;
      if (world && world.canOccupy) return world.canOccupy(nx, ny, r);
      return true;
    }
    // Could he go from a to b in a straight line (a walk, or a dash) without clipping the island or a bulkhead?
    function clearRun(ax, ay, bx, by, r = CHEF_R) {
      const d = Math.hypot(bx - ax, by - ay), n = Math.max(1, Math.ceil(d / 0.12));
      for (let s = 1; s <= n; s++) { const k = s / n; if (!canChefOccupy(ax + (bx - ax) * k, ay + (by - ay) * k, r)) return false; }
      return true;
    }

    // ---- NAV: the Chef's way round the galley. The room is cut into eighth-tile cells; each is open if he could
    // stand at its middle with a hair to spare (the real collision: bulkheads, the island, anything else that gets a
    // collider). The cells are that fine, and the spare that small, because the galley's ways through are tight: the
    // one-tile passages past the bulkheads and the .8 gap between the island's east end and the bulkhead beside it
    // each leave a single column of cells, and a coarser field loses them and with them half the room.
    // A distance field is flooded out from Santa's cell, and the Chef walks down it, cutting straight to the furthest
    // cell on his route that he can reach in a line over open cells. So he rounds the island's corners instead of
    // pressing his face into it, and takes the short way round whichever side Santa is on.
    const NAV = { cell: 0.125, r: CHEF_R + 0.02, look: 40, step: 0.06 };
    const navW = Math.round((GALLEY.x1 - GALLEY.x0) / NAV.cell), navH = Math.round((GALLEY.y1 - GALLEY.y0) / NAV.cell);
    const navOpen = new Uint8Array(navW * navH), navDist = new Float32Array(navW * navH), navQueue = [];
    const NAV_DI = [1, -1, 0, 0, 1, 1, -1, -1], NAV_DJ = [0, 0, 1, -1, 1, -1, 1, -1];
    let navBuilt = false, navGoal = -1;
    const cellX = k => GALLEY.x0 + (k % navW + 0.5) * NAV.cell, cellY = k => GALLEY.y0 + (Math.floor(k / navW) + 0.5) * NAV.cell;
    function cellAt(px, py) {   // the cell a point is in, or -1 outside the room
      const i = Math.floor((px - GALLEY.x0) / NAV.cell), j = Math.floor((py - GALLEY.y0) / NAV.cell);
      return i < 0 || j < 0 || i >= navW || j >= navH ? -1 : j * navW + i;
    }
    function buildNav() {
      for (let k = 0; k < navOpen.length; k++) navOpen[k] = canChefOccupy(cellX(k), cellY(k), NAV.r) ? 1 : 0;
      navBuilt = true; navGoal = -1;
    }
    // The open cell at a point, or the nearest one to it (Santa pressed against the island; the Chef grazing a corner).
    function openCell(px, py) {
      const ci = Math.max(0, Math.min(navW - 1, Math.floor((px - GALLEY.x0) / NAV.cell)));
      const cj = Math.max(0, Math.min(navH - 1, Math.floor((py - GALLEY.y0) / NAV.cell)));
      if (navOpen[cj * navW + ci]) return cj * navW + ci;
      let best = -1, bestD = Infinity;
      for (let r = 1; r <= 10 && best < 0; r++) {
        for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
          if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
          const i = ci + di, j = cj + dj;
          if (i < 0 || j < 0 || i >= navW || j >= navH || !navOpen[j * navW + i]) continue;
          const k = j * navW + i, d = Math.hypot(cellX(k) - px, cellY(k) - py);
          if (d < bestD) { bestD = d; best = k; }
        }
      }
      return best;
    }
    function flood(goal) {
      navDist.fill(Infinity); navDist[goal] = 0;
      navQueue.length = 0; navQueue.push(goal);
      for (let h = 0; h < navQueue.length; h++) {
        const k = navQueue[h], i = k % navW, j = Math.floor(k / navW), d = navDist[k];
        for (let n = 0; n < 8; n++) {
          const ni = i + NAV_DI[n], nj = j + NAV_DJ[n];
          if (ni < 0 || nj < 0 || ni >= navW || nj >= navH) continue;
          const nk = nj * navW + ni;
          if (!navOpen[nk]) continue;
          const diag = n >= 4;
          if (diag && (!navOpen[j * navW + ni] || !navOpen[nj * navW + i])) continue;   // never cut a corner
          const nd = d + (diag ? 1.4142 : 1);
          if (nd < navDist[nk] - 1e-4) { navDist[nk] = nd; navQueue.push(nk); }
        }
      }
    }
    // A straight line that stays over open cells all the way (so a walk along it has room).
    function gridRun(ax, ay, bx, by) {
      const d = Math.hypot(bx - ax, by - ay), n = Math.max(1, Math.ceil(d / NAV.step));
      for (let s = 1; s <= n; s++) {
        const k = cellAt(ax + (bx - ax) * s / n, ay + (by - ay) * s / n);
        if (k < 0 || !navOpen[k]) return false;
      }
      return true;
    }
    // Where to walk this frame: Santa himself when nothing is between them, else a point on the way round.
    // null: no way at all (walk at him as before and let the collision sort it out).
    function steer() {
      if (!navBuilt) buildNav();
      if (clearRun(x, y, player.x, player.y, NAV.r)) return { x: player.x, y: player.y, direct: true };
      const goal = openCell(player.x, player.y);
      if (goal < 0) return null;
      if (goal !== navGoal) { flood(goal); navGoal = goal; }
      const here = cellAt(x, y);
      let k = here >= 0 && navOpen[here] ? here : openCell(x, y);
      if (k < 0 || navDist[k] === Infinity) return null;
      // off the field (pressed against the island or a bulkhead, closer than the field allows): step back onto it
      if (k !== here) return { x: cellX(k), y: cellY(k), direct: false };
      let pick = -1, first = -1;
      for (let step = 0; step < NAV.look; step++) {
        const i = k % navW, j = Math.floor(k / navW);
        let next = -1, low = navDist[k];
        for (let n = 0; n < 8; n++) {
          const ni = i + NAV_DI[n], nj = j + NAV_DJ[n];
          if (ni < 0 || nj < 0 || ni >= navW || nj >= navH) continue;
          const nk = nj * navW + ni;
          if (!navOpen[nk] || navDist[nk] >= low) continue;
          if (n >= 4 && (!navOpen[j * navW + ni] || !navOpen[nj * navW + i])) continue;
          low = navDist[nk]; next = nk;
        }
        if (next < 0) break;
        k = next;
        if (first < 0) first = k;
        if (gridRun(x, y, cellX(k), cellY(k))) pick = k; else if (pick >= 0) break;
      }
      if (pick < 0) pick = first;
      // already on the cell nearest Santa and still no line to him (he is somewhere the Chef cannot stand): lean on it
      if (pick < 0) return { x: player.x, y: player.y, direct: false };
      return { x: cellX(pick), y: cellY(pick), direct: false };
    }
    // The dash met something. Was it the island, squarely? Then he has run himself into a hot range.
    function slammedStove(blockedX, blockedY) {
      if (!stoveCollider) return false;
      const reach = CHEF_R + 0.14;
      if (blockedX && Math.abs(dashDirX) > 0.6 && inStoveBody(x + Math.sign(dashDirX) * reach, y, 0.02)) return true;
      if (blockedY && Math.abs(dashDirY) > 0.6 && inStoveBody(x, y + Math.sign(dashDirY) * reach, 0.02)) return true;
      return false;
    }
    function aimLane() {   // the red strip that says where the lunge will go
      const len = 4.6;
      lane.scale.set(1, len, 1);
      lane.position.set(x + dashDirX * (len * 0.5), 0.05, y + dashDirY * (len * 0.5));
      lane.rotation.set(-Math.PI / 2, 0, -Math.atan2(dashDirY, dashDirX) + Math.PI / 2);
      lane.visible = true;
    }
    function turnTo(want, rate, dt) {
      const d = Math.atan2(Math.sin(want - angle), Math.cos(want - angle)), step = rate * dt;
      angle = Math.abs(d) <= step ? want : angle + Math.sign(d) * step;
    }

    function updateChefSprite(now) {
      if (!mesh.spriteState.ready || !mesh.spriteState.mesh) return;
      const sp = mesh.spriteState.mesh;
      const isAction = aiState === 'windup' || aiState === 'dash' || aiState === 'staggered' || state === 'defeated';
      const tex = isAction ? mesh.spriteState.actionTex : mesh.spriteState.walkTex;
      if (sp.material.map !== tex) { sp.material.map = tex; sp.material.needsUpdate = true; }
      const col = isAction
        ? (state === 'defeated' ? 3 : aiState === 'staggered' ? 2 : aiState === 'dash' ? 1 : 0)
        : (Math.floor(now * 6) % 4);
      // Map angle to 8-dir row (0..7 matching mercenary manifest)
      const deg = ((angle * 180 / Math.PI) % 360 + 360) % 360;
      const row = deg < 22.5 || deg >= 337.5 ? 6 : deg < 67.5 ? 0 : deg < 112.5 ? 4 : deg < 157.5 ? 1 :
        deg < 202.5 ? 7 : deg < 247.5 ? 3 : deg < 292.5 ? 5 : 2;
      tex.offset.set(col * 0.25, 1 - (row + 1) * 0.125);
    }

    function readPadA() {
      try {
        const pads = window.PortGamepad && PortGamepad.pads ? PortGamepad.pads() : navigator.getGamepads && navigator.getGamepads();   // gamepad.js's list: no real pad while the page is in the background
        if (!pads) return false;
        for (let i = 0; i < pads.length; i++) {
          const p = pads[i];
          if (p && p.connected && p.buttons && p.buttons[0] && (p.buttons[0].pressed || p.buttons[0].value > 0.5)) return true;
        }
      } catch (_) {}
      return false;
    }

    function checkPlayerAttacks(dt) {
      const dist = Math.hypot(player.x - x, player.y - y);
      const angToChef = Math.atan2(y - player.y, x - player.x);
      const diff = Math.abs(Math.atan2(Math.sin(angToChef - player.angle), Math.cos(angToChef - player.angle)));

      const isRolling = !!(player.dodging || player.roll);
      if (isRolling && !lastPlayerRoll && dist < 2.6 && (aiState === 'windup' || aiState === 'dash' || aiState === 'fanWindup')) {
        triggerPerfectDodge();
      }
      if (isRolling && dist < 1.15 && aiState === 'staggered' && hitFlashT <= 0) {
        damageChef(24, true, 'ROLL SHIV COUNTER!');
      }
      lastPlayerRoll = isRolling;

      const isSwinging = !!(combat && (combat.swing || combat.melee || combat.shiv));
      if (isSwinging && !wasSwingDown && swingHitCd <= 0 && throwGraceT <= 0) {
        if (dist < 2.25 && diff < 1.45) damageChef(26, aiState === 'staggered');
        swingHitCd = 0.42;
      }
      wasSwingDown = isSwinging;

      const pAmmo = combat && combat.ammo ? combat.ammo.pistol : null;
      if (lastPistolAmmo !== null && typeof pAmmo === 'number' && pAmmo < lastPistolAmmo) {
        if (heldWeapon) {
          // Whip held kitchen weapon on LMB too!
          throwHeldWeapon();
        } else if (throwGraceT <= 0 && dist < 9.5 && diff < 0.42) {
          if (aiState === 'staggered' || (diff < 0.25 && aiState === 'recover')) {
            damageChef(20, aiState === 'staggered', aiState === 'staggered' ? 'COUNTER SHOT!' : null);
          } else {
            sfxClang(); spawnSparks(x, 1.1, y, 0xffffff, 8, 4.5);
            parryT = 0.3; impactFlash(x, 1.35, y, 1.5);   // the knife swept across him: the shot turned aside
            damageChef(10, false, 'BLADE PARRY! WHIP A WEAPON OVER THE STOVE!');
          }
        }
      }
      lastPistolAmmo = pAmmo;

      const cAmmo = combat && combat.ammo ? combat.ammo.coal : null;
      if (prevCoal !== null && typeof cAmmo === 'number' && cAmmo < prevCoal && dist < 5.5 && diff < 0.7) {
        damageChef(22, false, 'COAL STAGGER!');
        if (aiState !== 'staggered') { aiState = 'staggered'; aiT = 1.2; lane.visible = false; }
      }
      prevCoal = cAmmo;

      const gAmmo = combat && combat.ammo ? combat.ammo.present : null;
      if (throwGraceT <= 0 && prevPresent !== null && typeof gAmmo === 'number' && gAmmo < prevPresent && dist < 6.0) {
        damageChef(42, false, 'PRESENT BLAST!');
      }
      prevPresent = gAmmo;
    }

    const healthNow = () => { const P = window.Port3D; return P && typeof P.health === 'number' ? P.health : null; };
    // Santa hurt by this fight. The death director (deaths.js, task 185) casts a killer by the cause alone: a deck
    // hand and his wrench for 'melee', a mercenary's shot for anything else, drawn in beside Santa wherever he is.
    // Neither is in this room, and the man who did it is standing right there. So a death in this fight is told to
    // play death.js's own staging (Santa goes down where he stands): PortDeaths.force names the scene for the next
    // death, and a name it has no scene for stands the director down for that one. The word is good for one frame:
    // index.html starts a death at the top of the next frame, before this module's update, and update() takes the
    // word back whether it was used or not (dropHint), so it can never name a death somewhere else. (Port3D.health
    // is a frame old in here, so "did he live" cannot be asked on the spot.) DEATH_SCENE is the hook too: define a
    // scene by that name and it plays here.
    const DEATH_SCENE = 'galley_chef';
    let deathHint = false;
    function hurtSanta(amount, cause) {
      if (!adapter || !adapter.hurtPlayer) return;
      if (window.PortDeaths) { window.PortDeaths.force = DEATH_SCENE; deathHint = true; }
      adapter.hurtPlayer(amount, cause);
    }
    function dropHint() {
      if (!deathHint) return;
      if (window.PortDeaths) window.PortDeaths.force = null;
      deathHint = false;
    }
    function openReceipt() {
      showingReceipt = true; receiptT = 0; receiptLeft = false;
      receiptPin = { x: player.x, y: player.y };
      receiptHp = healthNow();
      if (!receiptCollected) {
        receiptCollected = true;
        if (setFlag) setFlag('galley_receipt_found');
        if (!flags.has('galley_receipt_found')) flags.add('galley_receipt_found');   // no level controller behind setFlag: still a flag
      }
      receiptMesh.visible = false;
      sfx && sfx.intel && sfx.intel();
      flash && flash('', 0);   // the card has the screen: a toast still up (HEAD CHEF DOWN!) would print across its lines
      toastHeld = 0;
    }
    // read: he had it up long enough, or put it down himself. Not read: the slip stays on the block for another look.
    function closeReceipt(read) {
      showingReceipt = false; receiptPin = null;
      receiptMesh.visible = !read;
    }
    function tickReceipt(dt, sneaking) {
      if (heldByOther) return;   // something else has the screen: the card waits under it, undrawn
      receiptT += dt;
      if (receiptPin && receiptT < RECEIPT.pin) { player.x = receiptPin.x; player.y = receiptPin.y; }   // he stops to look
      const moved = receiptPin ? Math.hypot(player.x - receiptPin.x, player.y - receiptPin.y) : 0;
      const hp = healthNow(), hit = hp != null && receiptHp != null && hp < receiptHp;
      if (moved > RECEIPT.walkOff || hit || !sneaking) closeReceipt(receiptT >= RECEIPT.read);
    }
    function igniteProjectile(p) {
      p.onFire = true; ignitions++;
      sfxIgnite(); sfxSizzle(1);
      stoveFlare = 1;
      burnerBurst(nearestBurner(p.x, p.y), 9, 1.2);
      spawnSparks(p.x, 1.25, p.y, 0xff7818, 14, 4.4);
      thump('ignite', { x: p.x, y: p.y });
      if (p.owner === 'santa') showCallout(`FLAMING ${p.def.name}!`, '#ff9438', 1.2);
      else showCallout(`THE CHEF'S ${p.def.name} CAUGHT FIRE! ROLL!`, '#ff5a30', 1.2);
    }

    // update: the fight's own step (tick), and then the Chef's body is put where that step left him (chefFrame),
    // whichever of its many ways out tick took.
    let timeScale = 1;   // debug.clock: the fight's own clock, for stills of things that are over in a tenth of a second
    function update(dt, paused) {
      const now = performance.now() * 0.001;
      dropHint();   // (last frame's word to the death director: see hurtSanta)
      dt *= timeScale;
      tick(dt, paused, now);
      chefFrame(dt, now);
      tendGlow();   // (after tick: whichever of its ways out that took, the beacon and the roast are as they will be drawn)
    }
    function tick(dt, paused, now) {
      const padA = readPadA();
      // A press on the first frame after something else had the screen was that something's. Most of them say so
      // through key() (skipPadA); the pause drawer cannot: its RESUME takes the pad's A in a listener of its own
      // (pause.js, capture), so the Space never arrives here, and with the Chef down and Santa beside the receipt
      // that same press opened its card as the drawer closed. (Not in his entrance: START and Escape skip that, so
      // the drawer is never up over it.) heldByOther is still last frame's word at this line.
      const padAPressed = padA && !lastPadA && !skipPadA && !heldByOther;
      skipPadA = false;
      lastPadA = padA;
      if (swingHitCd > 0) swingHitCd = Math.max(0, swingHitCd - dt);
      if (throwGraceT > 0) throwGraceT = Math.max(0, throwGraceT - dt);
      heldByOther = !!paused;
      tendToast();
      const sneaking = getMode() === 'sneak', fighting = state === 'fight';
      const stoveDist = Math.hypot(player.x - GALLEY.stove.cx, player.y - GALLEY.stove.cy);

      clearOfStove(); clearOfFixtures();
      if (!paused && sneaking) noWallHug();

      // The range, alive whether or not there is a fight: the flames flicker, stand up when the aim line crosses them
      // (aimHot) and jump when something catches (stoveFlare).
      stoveFlare = Math.max(0, stoveFlare - dt * 1.6);
      if (!(heldWeapon && fighting)) { if (aim || aimLine.visible) hideAim(); aimHot = Math.max(0, aimHot - dt * 6); }
      const heat = Math.max(aimHot, stoveFlare), tall = 1 + 0.55 * aimHot + 0.9 * stoveFlare;
      for (const bf of kitchen.burnerFlames) {
        const flick = 0.85 + 0.25 * Math.sin(now * 24 + bf.seed);
        bf.outer.scale.set(1 + 0.25 * heat, flick * tall, 1 + 0.25 * heat);
        bf.inner.scale.set(1, (0.9 + 0.18 * Math.cos(now * 31 + bf.seed)) * (1 + 0.3 * heat), 1);
      }
      kitchen.stoveLight.intensity = 3.8 + 0.7 * Math.sin(now * 19) + 3.2 * aimHot + 4 * stoveFlare;
      const ovenPulse = 0.5 + 0.5 * Math.sin(now * 2.3);
      kitchen.ovenGlowMat.color.setRGB(1, 0.16 + 0.14 * ovenPulse, 0.07 + 0.05 * ovenPulse, THREE.SRGBColorSpace);
      kitchen.coilMat.color.setRGB(1, 0.6 + 0.2 * ovenPulse, 0.3 + 0.12 * ovenPulse, THREE.SRGBColorSpace);
      kitchen.ovenSpillMat.opacity = 0.34 + 0.2 * ovenPulse;
      kitchen.ovenLight.intensity = 1.2 + 0.6 * ovenPulse;
      // IGNITE: a faint pulse over the burners while he holds something to throw, blazing when his line crosses them
      const hint = heldWeapon && fighting ? 0.1 + 0.07 * Math.sin(now * 5) : 0;
      kitchen.haloMat.opacity = Math.max(hint, aimHot * (0.62 + 0.26 * Math.sin(now * 16)), stoveFlare * 0.8);
      kitchen.footMat.opacity = Math.max(hint * 1.6, aimHot * (0.7 + 0.25 * Math.sin(now * 16)));
      // What hangs sways: his knives on the board, the copper over the range and the hot line, the heat lamps. A blow
      // sets them going (rattle) and they settle.
      for (const s of kitchen.swingers) {
        const lamp = s.kind === 'lamp', knife = s.kind === 'knife';
        s.swing = Math.max(0, s.swing - dt * (lamp ? 0.5 : 0.9));
        const a = Math.sin(now * 1.6 + s.seed) * (lamp ? 0.02 : 0.035) + Math.sin(now * (knife ? 9 : lamp ? 3.2 : 6.5) + s.seed * 2) * (knife ? 0.5 : lamp ? 0.28 : 0.42) * s.swing;
        if (s.axis === 'x') s.hang.rotation.x = a; else s.hang.rotation.z = a;
      }

      // Kitchen air: embers lifting off the burners, grease spitting off the iron, steam. Only made while Santa is
      // near enough to see it; what is already in the air always finishes.
      if (dt > 0 && stoveDist < 18) {
        const busy = fighting ? 1 : 0.5, any = () => BURNERS[Math.floor(Math.random() * BURNERS.length)];
        emberAcc += dt * (7 * busy + 16 * aimHot + 30 * stoveFlare);
        for (; emberAcc >= 1; emberAcc--) {
          const b = any();
          ember(b.x + (Math.random() - 0.5) * 0.16, 1.25 + Math.random() * 0.2, b.y + (Math.random() - 0.5) * 0.16,
            (Math.random() - 0.5) * 0.3, 0.7 + Math.random() * 0.9 + aimHot * 0.8, (Math.random() - 0.5) * 0.3, 0.7 + Math.random() * 0.7, -0.2, 0.7 + Math.random() * 0.6);
        }
        spitAcc += dt * (3.2 * busy + 5 * aimHot);
        for (; spitAcc >= 1; spitAcc--) {
          const b = any(), a = Math.random() * 6.28, sp = 0.5 + Math.random() * 1.1;
          ember(b.x, 1.04, b.y, Math.cos(a) * sp, 1.5 + Math.random() * 1.4, Math.sin(a) * sp, 0.32 + Math.random() * 0.22, 8, 0.5 + Math.random() * 0.3, 3);
        }
        wispAcc += dt * (1.7 + 1.5 * busy);
        for (; wispAcc >= 1; wispAcc--) {
          const b = any();
          wisp(b.x + (Math.random() - 0.5) * 0.2, 1.4, b.y + (Math.random() - 0.5) * 0.2, 1.7 + Math.random() * 0.9, 0.22 + Math.random() * 0.14, 1.1 + Math.random() * 0.6, 0.16 + Math.random() * 0.1);
        }
        // the stock pot on the hot line and the hot water in the sink (the overhaul): thick, slow, and always
        for (let i = 0; i < kitchen.steamers.length; i++) {
          const sm = kitchen.steamers[i];
          steamAcc[i] += dt * sm.rate;
          for (; steamAcc[i] >= 1; steamAcc[i]--) {
            wisp(sm.x + (Math.random() - 0.5) * 0.14, sm.h, sm.y + (Math.random() - 0.5) * 0.14, sm.life * (0.8 + Math.random() * 0.4), sm.size * (0.8 + Math.random() * 0.4), sm.grow, sm.peak);
          }
        }
      }
      for (const e of embers) {
        if (e.life <= 0) continue;
        e.life -= dt;
        if (e.life <= 0) { e.m.visible = false; continue; }
        e.vy -= e.grav * dt;
        const p = e.m.position;
        p.x += (e.vx + (e.grav <= 0 ? Math.sin(now * 7 + e.wob) * 0.18 : 0)) * dt; p.y += e.vy * dt; p.z += e.vz * dt;
        const rest = inStoveBody(p.x, p.z) ? 0.99 : 0.03;   // spit lands on the range top, or the deck
        if (e.grav > 0 && e.vy < 0 && p.y < rest) { p.y = rest; e.vy = 0; e.vx *= 0.4; e.vz *= 0.4; }
        e.m.scale.setScalar(e.size * Math.min(1, e.life / e.max * 1.6));
      }
      for (const w of wisps) {
        if (w.life <= 0) continue;
        w.life -= dt;
        if (w.life <= 0) { w.s.visible = false; w.s.material.opacity = 0; continue; }
        const k = 1 - w.life / w.max;
        w.s.position.x += w.vx * dt; w.s.position.y += w.vy * dt; w.s.position.z += w.vz * dt;
        w.s.scale.setScalar(w.size * (1 + w.grow * k));
        w.s.material.opacity = w.peak * Math.sin(Math.PI * k);
      }
      // the kitchen's noise, by how near he is (quieter with no fight on; nothing paused or out of the sneak). A dying
      // Santa hears none of it: his death is in slow motion, not paused, for the 0.9 s before its video cuts in, and
      // the bed has to be down by then (see kitchenBed).
      const P3 = window.Port3D, dying = !!(P3 && P3.death && P3.death.active);
      const hear = paused || dying || !sneaking ? 0 : Math.max(0, Math.min(1, 1 - (stoveDist - 2.5) / 7));
      kitchenBed(hear * (fighting ? 1 : 0.6) * (1 + 0.35 * aimHot));
      // his recorded line (playChefVo): down with Santa (dying, or SANTA DOWN with no checkpoint to climb out of), and it follows the AUDIO switch
      if (dying || (P3 && P3.sack && P3.sack.dead)) stopChefVo(); else if (chefVo) chefVo.muted = muted();

      // The receipt on the block: a glint to find it by. It can be picked up once the Chef is down (see the notes above).
      const chefDown = flags.has('galley_chef_down');
      const receiptDist = Math.hypot(player.x - GALLEY.receiptAt.x, player.y - GALLEY.receiptAt.y);
      if (receiptMesh.visible) {
        const glint = receiptMesh.userData.glint;
        glint.rotation.y = now * 2.6;
        glint.position.y = 0.36 + Math.sin(now * 3.5) * 0.06;
        glint.scale.setScalar(chefDown && !receiptCollected ? 1 : 0.55);
      }
      if (receiptDist > RECEIPT.rearm) receiptLeft = true;
      if (showingReceipt) tickReceipt(dt, sneaking);

      // Sparks, impact stars, and whatever steel has landed (all pooled: see the top of create())
      for (const s of sparks) {
        if (s.life <= 0) continue;
        s.life -= dt;
        if (s.life <= 0) { s.mesh.visible = false; continue; }
        s.mesh.position.x += s.vx * dt;
        s.mesh.position.y = Math.max(0.04, s.mesh.position.y + s.vy * dt);
        s.mesh.position.z += s.vz * dt;
        s.vy -= 12 * dt;
      }
      for (const f of flashes) {
        if (f.t <= 0) continue;
        f.t -= dt;
        if (f.t <= 0) { f.s.visible = false; continue; }
        const k = f.t / f.max;
        f.s.scale.setScalar(f.size * (1.7 - 0.9 * k)); f.s.material.opacity = k;
      }
      updateDebris(dt, now);
      if (callout) { callout.t -= dt; if (callout.t <= 0) callout = null; }

      // Victory roast pickup
      if (roastAt && roast.visible) {
        roast.rotation.y += dt * 1.8;
        if (Math.hypot(player.x - roastAt.x, player.y - roastAt.y) < 1.15) {
          roast.visible = false; roastAt = null;
          heal && heal(40);
          sfxCounterChime();
          toast('GALLEY ROAST EATEN! +40 HP', 2.4);
        }
      }

      // -- The overhaul's own ambient: the dollhouse cut, the arena camera, and the Chef's body. He is at his mark
      // before Santa ever comes in (his back to the door, the knife turning), and lies where he fell afterwards.
      const inRoom = inGalley(player.x, player.y, 0);
      const wantCut = sneaking && (state === 'intro' || fighting || inRoom) ? 1 : 0;
      if (!sneaking) cutK = 0;
      else if (dt > 0) { cutK += (wantCut - cutK) * Math.min(1, dt * 5); if (Math.abs(wantCut - cutK) < 0.004) cutK = wantCut; }
      cutWalls(cutK);
      const depth = Math.max(0, Math.min(1, (player.y - (GALLEY.y0 - 0.1)) / CAM.depth));
      const wantArena = sneaking && player.x > GALLEY.x0 - 0.3 && player.x < GALLEY.x1 + 0.3 && player.y < GALLEY.y1 + 0.3 ? easeIO(depth) : 0;
      arenaK = state === 'intro' || fighting ? Math.max(wantArena, Math.min(1, arenaK + dt * 2.5)) : wantArena;
      if (koCamT > 0 && state === 'defeated') koCamT -= dt;
      if (state === 'idle' && !staged) {
        const there = !chefDown && sneaking && stoveDist < 18;
        if (there && !mesh.root.visible) {
          x = GALLEY.spawn.x; y = GALLEY.spawn.y;
          angle = Math.atan2(GALLEY.door.y + 0.5 - y, GALLEY.door.x + 0.5 - x) + Math.PI;
          restChef();
        }
        mesh.root.visible = there; mesh.ring.visible = false;
        poseName = 'wait';
        mesh.light.intensity = 2.6;
      }
      if (!mesh.root.visible) mesh.light.intensity = 0;   // (never switched off: a light going in or out rebuilds every shader)
      if (!(state === 'fight' && aiState === 'fanWindup')) { if (mesh.fan.visible) mesh.fan.visible = false; layFan(false); }

      if (paused || showingReceipt || getMode() !== 'sneak') return;

      const targetBarK = state === 'intro' ? 1 : 0;
      introBarK += (targetBarK - introBarK) * Math.min(1, dt * 9);
      if (Math.abs(targetBarK - introBarK) < 0.002) introBarK = targetBarK;

      // Corridor entrance beacon & cleaver-shing tease
      const showBeacon = state === 'idle' && !flags.has('galley_chef_down');
      doorBeacon.visible = showBeacon;
      if (showBeacon) {
        const pulse = now * 4;
        beaconRing.scale.setScalar(0.92 + 0.16 * Math.sin(pulse));
        beaconArrow.position.z = 0.12 + 0.14 * Math.sin(pulse * 1.4);
        const dDoor = Math.hypot(player.x - (GALLEY.door.x + 0.5), player.y - (GALLEY.door.y - 0.5));
        if (!corridorTeased && dDoor < 5.2 && player.y >= 41.5 && player.y <= 44.5) {
          corridorTeased = true;
          const dk = GALLEY.door.y * level.width + GALLEY.door.x;
          const dObj = world.doors && world.doors.get(dk);
          if (dObj && !dObj.open) dObj.open = true;
          sfxBladeScrape();
          showCallout('THE GALLEY (SOUTH DOOR) — HEAD CHEF WAITING!', '#ffb85c', 2.8);
        }
      }

      if (state === 'idle' && !flags.has('galley_chef_down') && inGalley(player.x, player.y, -0.15)) {
        doorBeacon.visible = false;
        if (!introVideoDone && !introVideoPending && window.PortVideos && PortVideos.has('galley-intro')) {
          introVideoDone = true;
          introVideoPending = true;
          PortVideos.play('galley-intro', {front: true}).then(() => {
            introVideoPending = false;
            if (state === 'idle' && !flags.has('galley_chef_down')) beginEncounter();
          }, () => {
            introVideoPending = false;
            if (state === 'idle' && !flags.has('galley_chef_down')) beginEncounter();
          });
          return;
        }
        if (!introVideoPending) beginEncounter();
        return;
      }

      if ((state === 'intro' || state === 'fight') && lockedDoorObj) {
        lockedDoorObj.open = false; lockedDoorObj.t = 0;
        if (player.y < GALLEY.y0 + 0.35) player.y = GALLEY.y0 + 0.35;
      }
      if (state === 'intro' || state === 'fight') benchGalleyGuards(true);   // (anyone in the room now who was not when it began)

      if (state === 'intro') {
        if (padAPressed) { introT = 0; if (chefVoRank === 1) stopChefVo(); }   // (his entrance skipped: its line goes with it)
        introT -= dt;
        // His entrance. His back is to Santa and the knife is going over in his fingers: the camera, looking in over
        // the transom, has his face and the shades. Then he comes round by way of the camera, the ponytail a beat
        // behind him, and sinks into the stance with a last flourish of the blade.
        const e = INTRO_TIME - introT, turnK = Math.max(0, Math.min(1, (e - INTRO.turn) / INTRO.turnFor));
        if (turnK < 1) angle = introFrom + introDir * Math.PI * easeIO(turnK);
        else turnTo(Math.atan2(player.y - y, player.x - x), 5, dt);
        poseName = e >= INTRO.stance ? 'stance' : 'wait';
        if (e >= INTRO.flourish && e - dt < INTRO.flourish) { twirl = 1; twirlT = 2; sfxBladeScrape(); }
        mesh.ring.visible = e >= INTRO.stance;
        const scrapePulse = 0.5 + 0.5 * Math.sin(introT * 14), risen = Math.min(1, e / INTRO.turn);
        mesh.light.intensity = 3.2 + 3.2 * scrapePulse * risen;
        stoveFlare = Math.max(stoveFlare, (0.25 + 0.55 * scrapePulse) * risen);
        updateChefSprite(now);
        if (introT <= 0) {
          state = 'fight';
          poseName = 'stance'; mesh.ring.visible = true;
          emit('fight');
          lastPistolAmmo = combat && combat.ammo ? combat.ammo.pistol : null;
          prevCoal = combat && combat.ammo ? combat.ammo.coal : null;
          prevPresent = combat && combat.ammo ? combat.ammo.present : null;
          showCallout('GRAB KITCHEN WEAPONS & WHIP THEM OVER THE STOVE TO IGNITE!', '#ffbe66', 2.6);
        }
        return;
      }

      if (state === 'defeated') {
        defeatT += dt;
        if (padAPressed && receiptMesh.visible && chefDown && defeatT >= 1.6 && receiptDist < RECEIPT.reach) {
          openReceipt();
          return;
        }
        // He goes to his knees and over onto his back (chefFrame lays him down), turning as he drops to where there
        // is deck to lie on (defeatChef found it).
        if (fall) {
          fall.t += dt;
          const turn = Math.atan2(Math.sin(fall.to - fall.from), Math.cos(fall.to - fall.from));
          angle = fall.from + turn * easeIO(Math.min(1, fall.t / 0.4));
        }
        mesh.ring.visible = false;
        mesh.light.intensity = mesh.root.visible ? Math.max(0.4, mesh.light.intensity - dt * 1.5) : 0;
        updateChefSprite(now);
        return;
      }

      if (state !== 'fight') return;

      // Update pick-upable kitchen weapons
      for (const pk of pickups) {
        if (!pk.active) {
          pk.respawnT -= dt;
          if (pk.respawnT <= 0) { pk.active = true; pk.group.visible = true; }
          continue;
        }
        pk.weaponMesh.rotation.y = now * 2.4;
        pk.weaponMesh.position.y = 0.52 + Math.sin(now * 4 + pk.x) * 0.08;
        if (!heldWeapon && Math.hypot(player.x - pk.x, player.y - pk.y) < 0.95) {
          heldWeapon = pk.def;
          pk.active = false;
          pk.group.visible = false;
          pk.respawnT = 7.5;
          sfx && sfx.tick && sfx.tick();
          const whipBtn = window.PortGamepad && PortGamepad.enabled ? 'RB / X / RT' : 'E / F / CLICK';
          showCallout(`GRABBED ${pk.def.name}! LINE IT UP OVER THE STOVE · ${whipBtn} TO WHIP!`, '#8ef2ff', 1.8);
        }
      }

      // The aim line for whatever he is holding (after the pickups: grabbed this frame, drawn this frame)
      updateAim(dt, now);

      // Burn DoT on Chef & Santa!
      if (chefBurnT > 0) {
        chefBurnT -= dt;
        chefBurnTick -= dt;
        mesh.fireGroup.visible = true;
        mesh.flames.forEach((f, i) => {
          f.scale.set(1, 0.75 + 0.45 * Math.sin(now * 26 + i * 1.7), 1);
        });
        if (Math.random() < 0.45) spawnSparks(x, 1.3, y, 0xff7a18, 1, 2.2);
        if (chefBurnTick <= 0) {
          chefBurnTick = 0.5;
          damageChef(FLAME.tick, false, `BURNING! -${FLAME.tick}`, null, { flat: true });   // see FLAME
          if (state !== 'fight') return;
        }
        if (chefBurnT <= 0) mesh.fireGroup.visible = false;
      }
      if (playerBurnT > 0) {
        playerBurnT -= dt;
        playerBurnTick -= dt;
        if (Math.random() < 0.4) spawnSparks(player.x, 1.1, player.y, 0xff6210, 1, 2.2);
        if (playerBurnTick <= 0) {
          playerBurnTick = 0.65;
          hurtSanta(6, 'fire');
        }
      }

      // Update ALL thrown kitchen projectiles + FLAMING STOVE RANGE IGNITION!
      // Each is flown in strides of at most .12 tile, so a slow frame cannot carry one past the range without catching,
      // through the Chef, or through a bulkhead, and the aim line (aimSolve, the same order of tests) stays true.
      // Where each one ends (the overhaul): in a body, it drops there (dropFrom); at the edge of the room, it sticks
      // in the knife board or clatters back off the wall (endAtWall); met in the air by Santa's own throw, it is
      // knocked out of it (clash); and rolled through with empty hands, one of the Chef's is Santa's (the catch).
      for (let i = projectiles.length - 1; i >= 0; i--) {
        const p = projectiles[i];
        if (p.dead) { projectiles.splice(i, 1); continue; }   // knocked out of the air (clash): its flight has gone back already
        p.life -= dt;
        const strides = Math.max(1, Math.ceil(Math.hypot(p.vx, p.vy) * dt / 0.12));
        let gone = false;
        for (let s = 0; s < strides && !gone; s++) {
          p.x += p.vx * dt / strides;
          p.y += p.vy * dt / strides;

          // FLAMING STOVE RANGE CHECK! Passing right over the island stove catches fire mid-air!
          if (!p.onFire && overStove(p.x, p.y)) igniteProjectile(p);

          // Hit detection
          if (p.owner === 'santa') {
            for (const q of projectiles) {   // steel on steel
              if (q.owner === 'chef' && !q.dead && Math.hypot(q.x - p.x, q.y - p.y) < STEEL.clash) clash(p, q);
            }
            if (Math.hypot(x - p.x, y - p.y) < 0.85) {
              const speed = Math.hypot(p.vx, p.vy) || 1, shove = p.onFire ? 5.5 : 3.6;
              knock = { vx: p.vx / speed * shove, vy: p.vy / speed * shove, t: 0.12 };   // it knocks him back along the throw
              dropFrom(p);   // and falls at his feet (before the damage: it falls there too if this is the one that ends it)
              if (p.onFire) {
                flamingHits++;
                damageChef(p.def.dmg + FLAME.bonus, false, dealt => `FLAMING ${p.def.name}! -${dealt}`, 'heavy', { mult: FLAME.mult });
              } else damageChef(p.def.dmg, false, `${p.def.name} HIT!`, 'thrown');
              // The Chef went down to it: defeatChef has already cleared every projectile, this one too.
              if (state !== 'fight') return;
              if (p.onFire) igniteChef();
              else if (p.def.stun >= 0.9) { aiState = 'staggered'; aiT = p.def.stun; lane.visible = false; }
              gone = true;
            }
          } else if (Math.hypot(player.x - p.x, player.y - p.y) < 0.66) {
            if (player.dodging || player.roll) {
              if (!p.dodgedByPlayer) {
                p.dodgedByPlayer = true;
                if (STEEL.catch && !heldWeapon && !p.onFire) {
                  // THE CATCH: rolled through it with empty hands, he comes up holding it (a burning one is only dodged)
                  heldWeapon = p.def; catches++;
                  sfxCatch();
                  impactFlash(player.x, 1.2, player.y, 1.7, 0x9ff0ff);
                  spawnSparks(player.x, 1.1, player.y, 0x9ff0ff, 9, 2.6);
                  play && play.slow && play.slow(0.14);
                  showCallout(`CAUGHT HIS ${LABELS[p.def.id]}! WHIP IT BACK!`, '#8ef2ff', 1.35);
                  gone = true;
                } else {
                  sfxCounterChime();
                  showCallout('DODGED!', '#ffe875', 0.75);
                }
              }
            } else {
              hurtSanta(p.onFire ? 22 : 14, 'melee');
              if (p.onFire) { playerBurnT = 2.6; playerBurnTick = 0.6; sfxIgnite(); showCallout('BURNING! ROLL IT OFF!', '#ff6a30', 1.4); }
              sfx && sfx.hit && sfx.hit();
              thump('santa', { x: player.x, y: player.y });
              spawnSparks(player.x, 0.95, player.y, p.onFire ? 0xff7014 : 0xff2a2a, 10, 3.5);
              dropFrom(p);
              gone = true;
            }
          }

          // Note: projectiles fly OVER the stove island so you can whip them across the flames!
          if (!gone && throwBlocked(p.x, p.y)) { endAtWall(p); gone = true; }
        }
        if (!gone && p.life <= 0) { tumbleOff(p.def, p.x, p.y, p.vx * 0.25, p.vy * 0.25, 1.2); clatters++; gone = true; }   // spent in the open (it cannot happen in a room this size)
        if (gone) { dropProjectile(p); projectiles.splice(i, 1); continue; }
        if (p.fx) placeFlight(p, dt, now);
        if (p.onFire && dt > 0) {   // it trails fire
          if (Math.random() < 0.65) spawnSparks(p.x, THROW_H, p.y, 0xff6a14, 1, 1.8);
          if (Math.random() < 0.5) ember(p.x, THROW_H, p.y, (Math.random() - 0.5) * 0.6, 0.6 + Math.random() * 0.8, (Math.random() - 0.5) * 0.6, 0.35 + Math.random() * 0.3, -0.2, 0.9);
        }
      }

      // Active combat & Chef AI
      checkPlayerAttacks(dt);
      if (state !== 'fight') return;

      hitFlashT = Math.max(0, hitFlashT - dt);
      const dx = player.x - x, dy = player.y - y;
      const dist = Math.hypot(dx, dy) || 0.001;
      const phase2 = hp <= MAX_HP * 0.5;

      // A blow that landed shoves him back along it for a moment (never into the island or a wall)
      if (knock) {
        knock.t -= dt;
        const kx = x + knock.vx * dt, ky = y + knock.vy * dt;
        if (canChefOccupy(kx, y)) x = kx;
        if (canChefOccupy(x, ky)) y = ky;
        if (knock.t <= 0) knock = null;
      }

      aiT -= dt;
      if (aiState === 'stalk') {
        // He comes for Santa by the short way round the island and the bulkheads (NAV), facing where he is going
        // until Santa is in plain view, and closes to arm's length.
        const moveSpd = phase2 ? 2.85 : 2.35;
        // Arm's length only counts with nothing between them: a corner of the island or a bulkhead in the way and he
        // keeps coming round, however near Santa is as the crow flies.
        const to = steer();
        const inReach = dist <= 1.65 && (!to || to.direct);
        let moved = 0;
        if (!inReach) {
          const tx = to ? to.x - x : dx, ty = to ? to.y - y : dy, td = Math.hypot(tx, ty) || 1;
          const step = Math.min(moveSpd * dt, td), ox = x, oy = y;
          const nx = x + tx / td * step, ny = y + ty / td * step;
          if (canChefOccupy(nx, y)) x = nx;
          if (canChefOccupy(x, ny)) y = ny;
          moved = Math.hypot(x - ox, y - oy);
          turnTo(to && !to.direct ? Math.atan2(ty, tx) : Math.atan2(dy, dx), 9, dt);
          // He wants to move and cannot (it should not happen on the field; a collider that arrived since it was
          // built could do it): look at the room again and have a go at something rather than stand there.
          if (dt > 0 && moved < moveSpd * dt * 0.2) { stuckT += dt; if (stuckT > 0.5) { stuckT = 0; buildNav(); aiT = Math.min(aiT, 0); } }
          else stuckT = 0;
        } else { stuckT = 0; turnTo(Math.atan2(dy, dx), 12, dt); }
        poseName = 'stance'; mesh.stunHalo.visible = false;   // chefFrame walks his legs under the stance by how fast he is going
        mesh.ringMat.color.setHex(0xff5238);

        if (aiT <= 0) {
          // What he can do from here. A lunge needs a clear floor all the way to Santa (not across the island, not
          // through a bulkhead). A throw only needs nothing tall in the way: it goes over the range, and catches fire
          // there, so hiding behind the island is answered with flaming kitchenware.
          const ldx = player.x - x, ldy = player.y - y, ld = Math.hypot(ldx, ldy) || 0.001;
          const laneClear = clearRun(x, y, player.x, player.y);
          const sight = !world || !world.lineOfSight || world.lineOfSight(x, y, player.x, player.y);
          attackCycle++;
          if (ld > 2.1 && sight && (attackCycle % 2 === 0 || !laneClear)) {
            // The fan: steel between his fingers, raised beside his head, and a red line on the deck for each blade.
            // A beat longer than it was (.36 / .46): there is less to hide behind now, so it is there to be read.
            aiState = 'fanWindup'; aiT = fanTime = phase2 ? 0.42 : 0.54;
            fanKind = KIND[CHEF_BLADES[fanCount++ % CHEF_BLADES.length]];
            const cleavers = fanKind.id === 'cleaver';
            for (const holder of mesh.fanBlades) holder.children[0].scale.set(1, cleavers ? 2.3 : 1, cleavers ? 0.82 : 1);
            sfxBladeScrape();
            showCallout(cleavers ? 'CLEAVERS! ROLL — OR CATCH ONE!' : 'THROWING KNIVES! ROLL — OR CATCH ONE!', '#ff8c66', 0.85);
          } else if (laneClear) {
            aiState = 'windup'; aiT = phase2 ? 0.40 : 0.50; flurryLeft = phase2 ? 1 : 0;
            dashDirX = ldx / ld; dashDirY = ldy / ld; dashHitPlayer = false;
            angle = Math.atan2(dashDirY, dashDirX);
            sfxBladeScrape();
            if (!intro2Said && !laterChefLine(chefVoRank === 1 && chefVo.currentTime > 0 ? 0 : 2)) {   // (a lunge made while the half-health line is being said, or the entrance's own line where that came late and has begun to sound, does not spend this one: the next lunge made after that line has it, and a fight that is over before then goes without it)
              intro2Said = true;
              playChefVo('chef_intro_02');
              showCallout("I'M THE GREATEST CHEF IN THE WORLD — YOU'RE UNDER SIEGE.", '#ffdf88', 2.6);
            }
            aimLane();
          } else { attackCycle--; aiT = 0.3; }   // no line on him yet: keep coming round
        }
      } else if (aiState === 'windup') {
        poseName = 'windup';
        mesh.ringMat.color.setHex(0xff1818);
        laneMat.opacity = 0.35 + 0.35 * Math.sin(now * 32);
        if (aiT <= 0) { aiState = 'dash'; aiT = 0.34; lane.visible = false; sfxWhoosh(0.9); chefVoice('lunge'); }
      } else if (aiState === 'dash') {
        // The lunge, in strides of .1 tile so a slow frame cannot carry him through a corner of the island.
        const dashSpd = phase2 ? 12.2 : 10.6;
        const strides = Math.max(1, Math.ceil(dashSpd * dt / 0.1));
        let blockedX = false, blockedY = false;
        for (let s = 0; s < strides; s++) {
          const nx = x + dashDirX * dashSpd * dt / strides, ny = y + dashDirY * dashSpd * dt / strides;
          if (canChefOccupy(nx, y)) x = nx; else blockedX = true;
          if (canChefOccupy(x, ny)) y = ny; else blockedY = true;
        }
        const hitWall = blockedX || blockedY;
        poseName = 'dash';

        const hitDist = Math.hypot(player.x - x, player.y - y);
        if (!dashHitPlayer && hitDist < 1.25) {
          if (player.dodging || player.roll) { dashHitPlayer = true; triggerPerfectDodge(); }
          else {
            dashHitPlayer = true;
            hurtSanta(22, 'melee');
            sfx && sfx.hit && sfx.hit(); sfxThud(0.9);
            thump('santa', { x: player.x, y: player.y });
            spawnSparks(player.x, 0.95, player.y, 0xff2222, 12, 3.8);
          }
        }
        if (aiState === 'dash' && hitWall && slammedStove(blockedX, blockedY)) {
          // Baited into his own range: he is off it with burnt hands, and open.
          stoveSlams++;
          aiState = 'staggered'; aiT = 1.15; flurryLeft = 0; lane.visible = false;
          sfxClang(); sfxSizzle(0.9); sfxThud(1);
          chefVoice('slam');
          thump('thrown');
          stoveFlare = Math.max(stoveFlare, 0.8);
          burnerBurst(nearestBurner(x, y), 8, 1.1);
          spawnSparks(x, 1.0, y, 0xffe49a, 12, 3.6);
          knock = { vx: -dashDirX * 2.4, vy: -dashDirY * 2.4, t: 0.14 };
          showCallout('CHEF SLAMMED THE HOT RANGE! COUNTER NOW!', '#ffe46a', 1.5);
        } else if (aiState === 'dash' && (aiT <= 0 || hitWall)) {
          if (hitWall) { sfxClang(); spawnSparks(x, 1.0, y, 0xffe49a, 8, 3.0); }
          const ndx = player.x - x, ndy = player.y - y, nd = Math.hypot(ndx, ndy) || 1;
          if (flurryLeft > 0 && clearRun(x, y, player.x, player.y)) {
            flurryLeft--;
            dashDirX = ndx / nd; dashDirY = ndy / nd; angle = Math.atan2(dashDirY, dashDirX);
            dashHitPlayer = false; aiState = 'windup'; aiT = 0.34; sfxBladeScrape();
            aimLane();
          } else { flurryLeft = 0; aiState = 'recover'; aiT = phase2 ? 0.68 : 0.90; }
        }
      } else if (aiState === 'fanWindup') {
        turnTo(Math.atan2(dy, dx), 18, dt);
        poseName = 'fan';
        mesh.fan.visible = true; mesh.fanBlades[1].visible = phase2;   // two between his fingers, three once he is angry
        layFan(true, phase2);
        mesh.ringMat.color.setHex(0xffa030);
        if (aiT <= 0) { launchChefThrow(); mesh.fan.visible = false; layFan(false); aiState = 'recover'; aiT = phase2 ? 0.65 : 0.78; }
      } else if (aiState === 'recover') {
        poseName = 'recover';
        mesh.ringMat.color.setHex(0xffc966);
        if (aiT <= 0) { aiState = 'stalk'; aiT = phase2 ? 0.45 : 0.68; }
      } else if (aiState === 'staggered') {
        poseName = 'stagger';
        mesh.stunHalo.visible = true; mesh.stunHalo.rotation.z = now * 5;
        mesh.ringMat.color.setHex(0xffe855);
        if (aiT <= 0) { mesh.stunHalo.visible = false; aiState = 'stalk'; aiT = 0.55; }
      }

      // (where he stands, which way he faces and the hit pop are chefFrame's)
      mesh.light.intensity = hitFlashT > 0 ? 7.5 : (chefBurnT > 0 ? 6.5 : aiState === 'staggered' ? 5.2 : 3.2);
      updateChefSprite(now);
    }

    function key(e) {
      // Something else has the screen (an Evidence card, the Elfcom's dial or a full-screen call, a save bag): every
      // key is its own. index.html asks here BEFORE it asks them, so a key taken here never reaches them, and with the
      // game held the Chef's entrance never ends: Space / Enter / Escape stayed its skip for as long as the card was
      // up. The level's own Evidence lies five paces in from the door (yacht_receipt), so a Santa who kept walking
      // opened it under the entrance, and then E alone closed it; from a pad, which sends a card Space and Escape,
      // nothing did. heldByOther is last frame's word; play.reading is this instant's (the card is up before a frame
      // has said so). A pad's A that closes their card is not also a press in here (skipPadA).
      if (heldByOther || (play && play.reading)) { if (e.code === 'Space') skipPadA = true; return false; }
      // The receipt card takes its four closing keys and nothing else: every other key goes on to the game, so he can
      // walk off (which puts it down too), roll, fight or open the pause drawer's keys as ever. For the first third
      // of a second Space / Enter / E are swallowed, so a roll he was already mashing does not close it unseen; Escape
      // always puts it down at once.
      if (showingReceipt && ['Space', 'Enter', 'Escape', 'KeyE'].includes(e.code)) {
        if (e.code === 'Space') skipPadA = true;
        if (!e.repeat && (e.code === 'Escape' || receiptT >= 0.35)) closeReceipt(true);
        return true;
      }
      if (state === 'intro' && !e.repeat && ['Space', 'Enter', 'Escape'].includes(e.code)) {
        if (e.code === 'Space') skipPadA = true;
        introT = 0; if (chefVoRank === 1) stopChefVo(); return true;
      }
      if (state === 'defeated' && !e.repeat && ['KeyE', 'Space', 'Enter'].includes(e.code)) {
        const chefDown = flags.has('galley_chef_down');
        const receiptDist = Math.hypot(player.x - GALLEY.receiptAt.x, player.y - GALLEY.receiptAt.y);
        if (getMode() === 'sneak' && chefDown && defeatT >= 1.6 && receiptMesh.visible && receiptDist < RECEIPT.reach) {
          if (e.code === 'Space') skipPadA = true;
          openReceipt();
          return true;
        }
      }
      if (state === 'fight' && !e.repeat) {
        if ((e.code === 'KeyE' || e.code === 'KeyF') && heldWeapon) {
          return throwHeldWeapon();
        }
        if (e.code === 'Space' && tryRoll && tryRoll()) return true;
      }
      return false;
    }

    // ---- Words pinned to the world, drawn on the HUD canvas (full resolution, so they stay sharp where anything in
    // the 3D scene is pixelled by the post pass). The camera is the one the frame was just drawn with.
    const pinned = new THREE.Vector3();
    function toScreen(wx, wy, wz, w, h) {
      const P = window.Port3D, cam = P && (P.camera || (P.cameraRig && P.cameraRig.active));
      if (!cam || !cam.projectionMatrix) return null;
      pinned.set(wx, wy, wz).project(cam);
      if (!Number.isFinite(pinned.x) || !Number.isFinite(pinned.y) || !(cam.isOrthographicCamera || pinned.z < 1)) return null;
      const sx = (pinned.x + 1) / 2 * w, sy = (1 - pinned.y) / 2 * h;
      return sx < -80 || sy < -40 || sx > w + 80 || sy > h + 40 ? null : { x: sx, y: sy };
    }
    // A name on a small dark plate with a coloured foot. glow: a colour to bloom the letters with (IGNITE!).
    function tag(ctx, text, sx, sy, size, color, alpha = 1, glow = null) {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = `bold ${Math.round(size)}px monospace`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const pw = Math.round(ctx.measureText(text).width + size * 0.9), ph = Math.round(size * 1.5);
      const px = Math.round(sx - pw / 2), py = Math.round(sy - ph / 2);
      ctx.fillStyle = 'rgba(8, 10, 16, 0.84)'; ctx.fillRect(px, py, pw, ph);
      ctx.fillStyle = color; ctx.fillRect(px, py + ph - 2, pw, 2);
      if (glow) { ctx.shadowColor = glow; ctx.shadowBlur = size * 0.9; }
      ctx.fillText(text, px + pw / 2, py + ph / 2 + 1);
      ctx.restore();
    }
    let labelsDrawn = [];   // what was pinned up this frame (headless checks)
    // The boss bar's place on the HUD canvas, shared by the bar and by the tags that must keep out from under it.
    function barBox(w, h, fs) {
      const bw = Math.min(480, w * 0.45), bh = Math.max(14, Math.floor(fs * 0.85));
      return { bw, bh, bx: (w - bw) / 2, by: Math.max(96, h * 0.135) };
    }
    function drawPinned(ctx, w, h, fs) {
      labelsDrawn = [];
      const P = window.Port3D;
      if (heldByOther || getMode() !== 'sneak' || (P && P.hudMode && P.hudMode !== 'full')) return;
      const size = Math.max(10, Math.floor(fs * 0.6)), now = performance.now() * 0.001;
      // nothing is pinned under the boss bar and its hint line (or the lights string above them)
      const bar = barBox(w, h, fs), barFloor = bar.by + bar.bh + fs * 1.5, barHalf = Math.min(w / 2 - 20, fs * 16);
      const underBar = at => (state === 'intro' || state === 'fight') && at.y - size * 1.1 < barFloor && Math.abs(at.x - w / 2) < barHalf;
      if (state === 'fight') {
        // each pickup's name over it: bright while it can be grabbed, dim with hands full, counting down while it is gone
        for (const pk of pickups) {
          const at = toScreen(pk.x, 1.2, pk.y, w, h);
          if (!at || underBar(at)) continue;
          const name = LABELS[pk.def.id] || pk.def.name;
          if (pk.active) tag(ctx, name, at.x, at.y - size * 1.1, size, '#8ef2ff', heldWeapon ? 0.5 : 1);
          else tag(ctx, `${name} · ${Math.max(1, Math.ceil(pk.respawnT))}s`, at.x, at.y - size * 1.1, size * 0.9, '#6f8fa0', 0.5);
          labelsDrawn.push({ text: name, x: at.x, y: at.y, active: pk.active });
        }
        if (aimHot > 0.05) {   // the line is across the range
          const at = toScreen(GALLEY.stove.cx, 1.85, GALLEY.stove.cy, w, h);
          if (at) {
            if (underBar(at)) at.y = barFloor + size * 1.3;   // the range is up under the boss bar: the word hangs just below it
            tag(ctx, 'IGNITE!', at.x, at.y, size * (1.28 + 0.08 * Math.sin(now * 16)), '#ffd24a', Math.min(1, aimHot * 1.4), '#ff7a14');
            labelsDrawn.push({ text: 'IGNITE!', x: at.x, y: at.y, active: true });
          }
          if (aim && aim.trick) {
            const on = toScreen(x, 2.5, y, w, h);
            if (on && !underBar(on)) { tag(ctx, 'TRICK SHOT!', on.x, on.y, size * 1.05, '#ffe27a', Math.min(1, aimHot * 1.4), '#ff7a14'); labelsDrawn.push({ text: 'TRICK SHOT!', x: on.x, y: on.y, active: true }); }
          }
        }
      }
      if (receiptMesh.visible && !showingReceipt && state === 'defeated' && flags.has('galley_chef_down') && defeatT >= 1.6) {
        const at = toScreen(GALLEY.receiptAt.x, BLOCK_TOP + 0.8, GALLEY.receiptAt.y, w, h);
        if (at) {
          const label = receiptCollected ? 'RECEIPT · READ AGAIN' : 'E / A · READ RECEIPT';
          tag(ctx, label, at.x, at.y, size, '#ffe066', 0.95);
          labelsDrawn.push({ text: label, x: at.x, y: at.y, active: true });
        }
      }
    }

    function draw(ctx, w, h) {
      const fs = Math.max(12, Math.floor(h / 30));

      // The level's own Evidence card has the screen (play.js draws it on this canvas just before this, and the game
      // stands still under it): nothing of the room's goes across it. The callout, the boss bar and its hint line all
      // used to, the callout for as long as the card was up, across its title. A callout is not lost this way: its
      // clock stands still under the card too, so it is back for the rest of its seconds when the card is put down.
      if (play && play.reading) { labelsDrawn = []; return; }

      // Galley Provision Receipt Evidence Card Overlay (not drawn under another overlay: it waits)
      if (showingReceipt && heldByOther) return;
      if (showingReceipt) {
        ctx.save();
        ctx.fillStyle = 'rgba(6, 9, 14, 0.78)';
        ctx.fillRect(0, 0, w, h);
        const cw = Math.min(700, w * 0.8);
        const ch = Math.min(500, h * 0.78);
        const cx = (w - cw) / 2, cy = (h - ch) / 2;
        ctx.fillStyle = '#f5eedc';
        ctx.fillRect(cx, cy, cw, ch);
        ctx.strokeStyle = '#a89670'; ctx.lineWidth = 4;
        ctx.strokeRect(cx, cy, cw, ch);

        ctx.textAlign = 'left'; ctx.textBaseline = 'top';
        ctx.fillStyle = '#8b1e22';
        ctx.font = `bold ${Math.floor(fs * 1.1)}px monospace`;
        ctx.fillText('GALLEY PROVISION RECEIPT', cx + 28, cy + 22);

        ctx.fillStyle = '#221d16';
        ctx.font = `bold ${Math.floor(fs * 0.7)}px monospace`;
        RECEIPT_LINES.forEach((line, i) => {
          ctx.fillText(line, cx + 28, cy + 62 + i * (fs * 1.06), cw - 56);
        });

        ctx.textAlign = 'center';
        ctx.fillStyle = '#6b5e46';
        ctx.font = `bold ${Math.floor(fs * 0.68)}px monospace`;
        ctx.fillText('EVIDENCE · SPACE / ENTER / ESC TO CLOSE · OR JUST WALK AWAY', w / 2, cy + ch - 26, cw - 40);
        ctx.restore();
        return;
      }

      drawPinned(ctx, w, h, fs);
      if (state !== 'intro' && state !== 'fight' && !callout && introBarK <= 0.005) return;
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      if (introBarK > 0.005) {
        const barH = Math.round(h * 0.09 * introBarK);
        ctx.fillStyle = '#06080c';
        ctx.fillRect(0, 0, w, barH);
        ctx.fillRect(0, h - barH, w, barH);
      }

      if (state === 'intro' || state === 'fight') {
        const { bw, bh, bx, by } = barBox(w, h, fs);

        ctx.fillStyle = 'rgba(12, 10, 14, 0.84)';
        ctx.fillRect(bx - 12, by - fs * 1.45, bw + 24, bh + fs * 2.7);
        ctx.strokeStyle = chefBurnT > 0 ? '#ff7c24' : (aiState === 'staggered' ? '#ffe866' : '#e05a46');
        ctx.lineWidth = 2;
        ctx.strokeRect(bx - 12, by - fs * 1.45, bw + 24, bh + fs * 2.7);

        ctx.font = `bold ${Math.floor(fs * 0.92)}px monospace`;
        ctx.fillStyle = chefBurnT > 0 ? '#ff9c42' : (aiState === 'staggered' ? '#ffe866' : '#f4e4c4');
        ctx.fillText(
          chefBurnT > 0
            ? 'HEAD CHEF · ON FIRE! BURNING!'
            : aiState === 'staggered'
              ? 'HEAD CHEF · STAGGERED! COUNTER NOW (2.5× DMG)'
              : 'HEAD CHEF — THE GALLEY',
          w / 2, by - fs * 0.68, bw + 8   // the long ones are squeezed to the box, not spilt past it
        );

        ctx.fillStyle = '#2a1618';
        ctx.fillRect(bx, by, bw, bh);
        const pct = Math.max(0, Math.min(1, hp / MAX_HP));
        ctx.fillStyle = chefBurnT > 0 ? '#ff7b24' : (aiState === 'staggered' ? '#ffd94a' : (pct <= 0.5 ? '#ff3a2f' : '#e05844'));
        ctx.fillRect(bx, by, bw * pct, bh);
        ctx.strokeStyle = '#e6cc91'; ctx.lineWidth = 1.5; ctx.strokeRect(bx, by, bw, bh);

        // The line under the bar says what the aim line is saying: lined up over the range or not.
        // It is wider than the bar's box, so it gets a plate of its own to be read against the kitchen.
        const pad = !!(window.PortGamepad && PortGamepad.enabled);
        const whipBtn = pad ? 'RB / X / RT' : 'E / F / CLICK';
        const rollBtn = pad ? 'LB / A' : 'R-CLICK / SPACE';
        const hot = !!(heldWeapon && aim && aim.flaming);
        const hint = !heldWeapon ? `${rollBtn} ROLL (CATCHES HIS BLADES) · WALK OVER KITCHEN GEAR TO GRAB · WHIP OVER STOVE TO IGNITE`
          : hot && aim.trick ? `TRICK SHOT LINED UP · ${whipBtn}: FLAMING ${heldWeapon.name} INTO THE CHEF!`
            : hot ? `STOVE LINED UP · ${whipBtn}: FLAMING ${heldWeapon.name}!`
              : `HELD: ${heldWeapon.name} · AIM ACROSS THE STOVE, THEN ${whipBtn} TO WHIP`;
        ctx.font = `bold ${Math.floor(fs * 0.68)}px monospace`;
        const hw = Math.min(w - 40, ctx.measureText(hint).width), hy = by + bh + fs * 0.68;
        ctx.fillStyle = 'rgba(12, 10, 14, 0.78)';
        ctx.fillRect(Math.round(w / 2 - hw / 2 - fs * 0.5), Math.round(hy - fs * 0.5), Math.round(hw + fs), Math.round(fs));
        ctx.fillStyle = hot ? '#ffb43c' : heldWeapon ? '#8ef2ff' : '#d8c8a2';
        ctx.fillText(hint, w / 2, hy, w - 40);
      }

      if (state === 'intro') {
        const cw = Math.min(760, w * 0.78), ch = fs * 4.4;
        const cx = (w - cw) / 2, cy = h * 0.62;
        ctx.fillStyle = 'rgba(10, 12, 18, 0.9)'; ctx.fillRect(cx, cy, cw, ch);
        ctx.fillStyle = '#e05a46'; ctx.fillRect(cx, cy, cw, 4); ctx.fillRect(cx, cy + ch - 4, cw, 4);
        ctx.font = `bold ${Math.floor(fs * 0.85)}px monospace`; ctx.fillStyle = '#ff9d7e';
        ctx.fillText('YACHT HEAD CHEF', w / 2, cy + fs * 1.1);
        ctx.font = `bold ${Math.floor(fs * 1.15)}px monospace`; ctx.fillStyle = '#fff5dc';
        ctx.fillText('"WHAT THE MAN THOUGHT, SANTA — YOU HAVE NO IDEA."', w / 2, cy + fs * 2.5, cw - 36);
        ctx.font = `${Math.floor(fs * 0.68)}px monospace`; ctx.fillStyle = '#a8b6cc';
        ctx.fillText(window.PortGamepad && PortGamepad.enabled ? 'A TO FIGHT' : 'SPACE / ENTER TO FIGHT', w / 2, cy + fs * 3.65);
      } else if (callout && callout.t > 0) {
        const alpha = Math.min(1, callout.t * 2.5);
        ctx.globalAlpha = alpha;
        ctx.font = `bold ${Math.floor(fs * 1.0)}px monospace`;
        const tw = Math.min(w - 40, ctx.measureText(callout.text).width + fs * 2);
        const cy = h * 0.25;
        ctx.fillStyle = 'rgba(8, 10, 16, 0.8)';
        ctx.fillRect((w - tw) / 2, cy - fs * 0.85, tw, fs * 1.7);
        ctx.fillStyle = callout.color;
        ctx.fillText(callout.text, w / 2, cy, w - 60);
      }

      ctx.restore();
    }

    function reset() {
      clearProjectiles();
      activatePickups(false);
      heldWeapon = null; hideAim(); aimHot = 0; stoveFlare = 0;
      introT = 0; introBarK = 0; defeatT = 0;
      introVideoPending = false;
      wasSwingDown = false; swingHitCd = 0; throwGraceT = 0; lastPlayerRoll = false; skipPadA = false; intro2Said = false;
      knock = null; stuckT = 0;
      chefBurnT = 0; playerBurnT = 0;
      // the receipt is where the restored flags say it is: found, or back on the block
      showingReceipt = false; receiptPin = null; receiptLeft = true;
      receiptCollected = flags.has('galley_receipt_found');
      receiptMesh.visible = !receiptCollected;
      lane.visible = false; roast.visible = false; roastAt = null;
      callout = null;
      stopChefVo();
      toastHeld = 0;
      // the overhaul's: nothing in the air or on the deck, every bottle back, the Chef as he stood, the camera Santa's again
      clearDebris(); layFan(false); resetSet();
      for (const s of sparks) { s.life = 0; s.mesh.visible = false; }
      for (const f of flashes) { f.t = 0; f.s.visible = false; }
      staged = null; shot = null; koCamT = 0; arenaK = 0; aiState = 'stalk'; hitFlashT = 0;
      dropHint();   // (hurtSanta's word to the death director, if it was never used)
      if (state === 'intro' || state === 'fight') setGalleyDoorLocked(false);
      settleBench();   // (who the fight took off the stage: back for a Chef still to fight, kept off for one who is down)
      // Down: he is gone from the room (as he always was after a reload). Not down: update() stands him back at his mark.
      state = flags.has('galley_chef_down') ? 'defeated' : 'idle';
      if (state === 'idle') hp = MAX_HP;
      x = GALLEY.spawn.x; y = GALLEY.spawn.y;
      mesh.root.visible = false;
      restChef();
      tendGlow();   // (the roast is gone: its glow with it, without waiting for the next update)
    }

    // ---- CUTSCENE HOOKS (and the proof shots). None of it touches a running fight.
    // shot(name): the overhead camera holds one of `shots` until shot(null): 'room', 'duel', 'chef', 'santa', 'range', 'board'.
    // stage(pose, facing, at): stand him somewhere in one of `poses`, facing an angle on the deck (radians: 0 east,
    //   PI / 2 south) or 'camera' / 'away' (his back to it: the ponytail) / 'santa'; at {x, y}, or where he is.
    //   stage(null) hands him back to the room (at his mark, if he has not been beaten).
    function holdShot(name) { shot = name && SHOTS[name] ? name : null; return shot; }
    function stage(poseId, facing = 'camera', at = null) {
      if (state === 'intro' || state === 'fight') return false;
      if (!poseId || !POSES[poseId]) {
        if (staged) { staged = null; mesh.root.visible = false; x = GALLEY.spawn.x; y = GALLEY.spawn.y; restChef(); }
        return false;
      }
      if (at) { x = at.x; y = at.y; }
      restChef();
      angle = facing === 'camera' ? CAM_AZ : facing === 'away' ? CAM_AZ + Math.PI
        : facing === 'santa' ? Math.atan2(player.y - y, player.x - x) : +facing || 0;
      staged = { pose: poseId };
      Object.assign(pose, POSE0, POSES[poseId]);
      mesh.root.visible = true; mesh.ring.visible = false; mesh.light.intensity = 3.2;
      mesh.fan.visible = poseId === 'fan';
      return true;
    }

    return {
      update, draw, key, reset,
      // The arena camera: where the overhead view should look (null: at Santa, as everywhere else) and how tight.
      // index.html's camera target and atmosphere.js's `galley` zone ask every frame.
      focus, frame,
      shot: holdShot, shots: Object.keys(SHOTS), stage, poses: Object.keys(POSES),
      get active() { return state === 'intro' || state === 'fight' || showingReceipt; },
      get holding() { return state === 'fight' && !!heldWeapon; },
      get state() { return state; },
      get hp() { return hp; },
      get maxHp() { return MAX_HP; },
      get heldWeapon() { return heldWeapon; },
      get onFire() { return chefBurnT > 0; },
      get pos() { return { x, y }; },
      // Read-only views for headless checks and the self-test.
      get ai() { return aiState; },
      get stove() { return { collider: stoveCollider, body: Object.assign({}, SB, { h: STOVE_BODY.h }), throwHeight: THROW_H }; },
      // the aim line as solved this frame, or null with empty hands: {ang, locked, len, flaming, hitsChef, trick, ...}
      get aim() { return aim && Object.assign({}, aim, { hot: aimHot, lineVisible: aimLine.visible, color: aimLine.material.color.getHex() }); },
      get projectiles() { return projectiles.filter(p => !p.dead).map(p => ({ owner: p.owner, kind: p.def.id, x: p.x, y: p.y, onFire: p.onFire, drawn: !!(p.fx && p.fx.root.visible) })); },
      get pickups() { return pickups.map(pk => ({ kind: pk.def.id, label: LABELS[pk.def.id], x: pk.x, y: pk.y, active: pk.active })); },
      // thrown steel that has landed: stuck (in the knife board, or standing in a wooden top), tumbling, or at rest
      get loose() { return debris.filter(d => d.on).map(d => ({ kind: d.def.id, x: d.x, y: d.y, h: d.h, mode: d.mode, wall: !!d.wall })); },
      get labels() { return labelsDrawn.slice(); },
      get receipt() { return { found: receiptCollected, open: showingReceipt, onBlock: receiptMesh.visible, flag: flags.has('galley_receipt_found') }; },
      get counts() {
        return { ignitions, flamingHits, stoveSlams, sticks, clatters, clashes, catches, scoops, smashed,
          embers: embers.filter(e => e.life > 0).length, wisps: wisps.filter(q => q.life > 0).length,
          sparks: sparks.filter(s => s.life > 0).length };
      },
      get voiceLog() { return voiceSaid.slice(); },
      // The room as built, and what the overhaul's moving parts are doing (headless checks, the proof script).
      get fixtures() { return Object.keys(FIX).map(name => Object.assign({ name, collider: name === 'range' ? stoveCollider : fixtureColliders[name] || null }, FIX[name])); },
      get cut() { return { k: cutK, walls: cutSet ? cutSet.length : 0 }; },
      get camera() { const f = focus(); return { focus: f && { x: f.x, y: f.y }, tight: frame(), arena: arenaK, shot }; },
      get pose() { return staged ? staged.pose : parryT > 0 ? 'parry' : releaseT > 0 ? 'release' : poseName; },
      get facing() { return angle; },
      get chefVisible() { return mesh.root.visible; },
      get bottles() { return kitchen.bottles.filter(b => b.alive).length; },
      // Playtest / test hooks: hand Santa a weapon, stand the Chef somewhere, set his health, ask the way to Santa.
      debug: {
        give(kind) { const def = WEAPON_KINDS.find(k => k.id === kind) || WEAPON_KINDS[0]; if (state === 'fight') heldWeapon = def; return state === 'fight'; },
        chefTo(cx, cy) { if (canChefOccupy(cx, cy)) { x = cx; y = cy; mesh.root.position.set(x, 0, y); return true; } return false; },
        setHp(n) { hp = Math.max(1, Math.min(MAX_HP, n)); },
        hold(seconds) { aiState = 'recover'; aiT = seconds; lane.visible = false; },   // the Chef stands still this long
        stalk(t = 99) { aiState = 'stalk'; aiT = t; },   // he only walks for t seconds: no lunge, no throw (for timing his way round); 0: attack now
        steer() { return state === 'fight' ? steer() : null; },
        navMap() {   // the field as rows of text: '.' a cell he can stand on, '#' not
          buildNav();
          const rows = [];
          for (let j = 0; j < navH; j++) { let r = ''; for (let i = 0; i < navW; i++) r += navOpen[j * navW + i] ? '.' : '#'; rows.push(r); }
          return rows;
        },
        throwNow() { return throwHeldWeapon(); },
        canStand(cx, cy) { return canChefOccupy(cx, cy); },
        // the overhaul's: face him, raise a fan (it is thrown when its time is up), throw one now, a weapon straight
        // from a point, and the fight's own clock (1 normal, .1 a tenth speed, 0 stopped: blades hang in the air)
        face(a) { angle = a; },
        fan(kind = 'knife') {
          if (state !== 'fight') return false;
          aiState = 'fanWindup'; aiT = fanTime = 0.54; fanKind = KIND[kind] && KIND[kind].blade ? KIND[kind] : KIND.knife;
          const cleavers = fanKind.id === 'cleaver';
          for (const holder of mesh.fanBlades) holder.children[0].scale.set(1, cleavers ? 2.3 : 1, cleavers ? 0.82 : 1);
          return true;
        },
        chefThrow(kind = 'knife') { if (state !== 'fight') return false; fanKind = KIND[kind] || KIND.knife; launchChefThrow(); return true; },
        launch(owner, kind, sx, sy, ang) { if (state !== 'fight') return false; throwWeapon(owner === 'chef' ? 'chef' : 'santa', KIND[kind] || KIND.knife, sx, sy, ang); return true; },
        clock(k = 1) { timeScale = Math.max(0, +k || 0); return timeScale; },
        pose(name) { staged = name && POSES[name] ? { pose: name } : null; return !!staged; },   // hold a pose over whatever the fight says (null lets go)
        twirl() { twirl = 1; },
        topAt(px, py) { return topAt(px, py).name; },
      },
      startAtGalley() {
        flags.add('mast_cut'); flags.add('gangplank_out');
        player.x = GALLEY.door.x + 0.5;
        player.y = GALLEY.door.y - 0.7;
        player.angle = Math.PI / 2;
      },
    };
  }

  return {
    ownsGalley: true, GALLEY, WEAPON_KINDS, RECEIPT_LINES, create,
    STOVE_BODY, LABELS, FLAME, VOICES: Object.keys(VOICE).concat('taunt'), renderVoice,
    // the overhaul's: extend(level) opens the room in the loaded level (index.html calls it before anything is built
    // from the level); the rest is the room and the fight as data, for checks.
    extend, get opened() { return opened; },
    FIX, BOARD, CAM, STEEL, INTRO, CHEF_BLADES, POSES: Object.keys(POSES), THROW_H,
  };
}());
