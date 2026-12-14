// How the 3D floor plays, matched to the 2D game (task 106): the Customs Shed's
// puzzle rooms, sleigh bells while running, a fair respawn, and task 105's
// takedown feel (hints, ring, choke prompt, hitstop / shake / slow-mo, sparks)
// plus the objective marker. Gameplay only: models, lighting, camera and
// animation belong to the visual pass. Numbers are the 2D engine.js values.
window.PortPlay = (function () {
  'use strict';
  // Sleigh bells (engine.js): running fills the meter, a jingle every
  // BELL_RING_EVERY s carries BELL_MIN..MAX tiles by how full it is.
  const BELL_FILL = .55, BELL_DRAIN = .35, BELL_RING_EVERY = .3, BELL_MIN = 1.5, BELL_MAX = 7.5;
  // Grabbing (task 105): face him within GRAB_ARC; within GRAB_HINT_RANGE of
  // an unaware guard the HUD says what's missing.
  const GRAB_ARC = 80 * Math.PI / 180, GRAB_HINT_RANGE = 2.6;
  // Juice: HITSTOP s frozen, SHAKE [world units, s], sparks, slow-mo on a KO.
  const HITSTOP = {grab: .07, chokeout: .12, throw: .09, bonk: .1, slam: .14, jab: .045, shiv: .13,   // jab: task 181, a punch or kick that lands (flourish.js); shiv: task 237
    // first person (fps.js, through Port3D.play.impact): a heavy close blast, a headshot / weak spot / seal, a kill, a present's blast
    fpsHit: .032, fpsCrit: .052, fpsKill: .058, fpsBlast: .068};
  const SHAKE = {grab: [.06, .12], chokeout: [.09, .2], caught: [.08, .25], throw: [.12, .22], bonk: [.08, .16], slam: [.2, .3], jab: [.05, .1], shiv: [.1, .18],
    // first person: only a whisper of the world-unit nudge (fps.js's own spring shake does the real work on the view)
    fpsHit: [.008, .06], fpsCrit: [.012, .08], fpsKill: [.016, .1], fpsBlast: [.03, .14]};
  const BURST = {grab: 6, chokeout: 14, throw: 18};   // the sack's hits shatter an ornament instead (task 137)
  // Task 134: the sack's hits throw burlap-coloured bits from where it landed
  // (BURST_LOOK [colour, height in tiles]; the rest stay cyan at 1.1) and punch
  // the overhead camera in, easing out: PUNCH [zoom, s].
  const BURST_LOOK = {bonk: ['#ffe2a0', 1.7], slam: ['#e0c99a', .35]};
  const ORNAMENT = {bonk: {size: .7}, slam: {size: 1.4, colors: ['red', 'green', 'gold']}};
  const PUNCH = {bonk: [.025, .14], slam: [.06, .22], shiv: [.045, .18]};
  const SLOWMO_TIME = .5, SLOWMO_SCALE = .3;
  const RESPAWN_GRACE = 3;   // s after a respawn when guards can't build suspicion
  const QUIP_TIME = 2.6;
  // Guard barks (dialogue.js barks[kind][voice], 2D's sayBarks): a line over the
  // guard for BARK_TIME; one inside Santa's sack talks from the sack, muffled.
  const BARK_TIME = 2.4;
  const OBJ_HINT_AFTER = 20, OBJ_HINT_COLOR = '#ffcc33';
  // Task 162: the breadcrumb trail (trail.js) is a stuck-rescue, not always on. Under a roof
  // with a marker up, if Santa's walking distance to it hasn't dropped below its best for
  // trailAfter s, the dots show for trailShow s and fade. Getting closer restarts the clock
  // (a trail already showing finishes its time). Never in the Customs Shed.
  const trailAfter = 25, trailShow = 6;
  // Santa's lines (task 119, 2D's QUIP rules in engine.js): the chance each moment
  // gets one; never two within QUIP_GAP s or over a call. lowhp as health drops
  // to QUIP_LOWHP; idle after QUIP_IDLE s and a song after QUIP_SONG s without
  // input (any key stops the song); random every QUIP_RANDOM s of calm play.
  const QUIP_CHANCE = {
    stun: .5, takedown: .6, coal: .22, present: .6, cane: .6, box: 1, spotted: .7,
    clear: .8, lowhp: 1, cookie: .7, boss: 1, bossDodge: .8, enter: 1, doom: 1, idle: 1, random: .8, respawn: 1, song: 1,
  };
  const QUIP_GAP = 22, QUIP_GAP_OPEN = 8.5, QUIP_SETTLE = 2, QUIP_LOWHP = 25, QUIP_IDLE = 25, QUIP_SONG = 50, QUIP_RANDOM = [100, 200], QUIP_RANDOM_YACHT = [38, 65];
  // Playtest 8 (03:16, Jamie: "a lot of lines right up front, it's way too busy... we're just spamming his catchphrases
  // and tutorial text"): QUIP_GAP went 6 -> 14 s, and nothing of his own and no teaching call comes in the first
  // LANDING_GRACE s of play after the Drop hands over (or the level starts), nor within CALL_QUIET s of an Elfcom call
  // ending, so a call's last line ("Who's we?") lands on its own. The opening entry line is the Drop's when it ran
  // (drop.js speak(): he has already said one on the way down). The first-shot call's own follow-up is exempt: Jamie
  // asked for that one.
  const LANDING_GRACE = 12, CALL_QUIET = 4;
  const TIP_TIME = 5;
  // Floodlights (task 121, 2D's updateLights / useBreaker): each beam swings
  // FLOOD_HALF either side of its angle between levels.js sweep[0] and sweep[1]
  // degrees over `period` s (a 360 sweep spins). In a beam, with the lamp in
  // view and not in the box, Santa is caught: the beam holds on him for
  // CATCH_BEAT s ("!"), then he's lit (Stealth.spotlight calls nearby guards,
  // and he's seen LIT_RANGE further). CATCH_BEAT 0 = 2D, lit at once. The
  // breaker (Space within BREAKER_RANGE) kills every light for its duration
  // (30 s), then needs its cooldown (90 s); they flicker back for the last
  // FLICKER_WARN s.
  const FLOOD_HALF = 11 * Math.PI / 180, CATCH_BEAT = .5, BREAKER_RANGE = 1.4, FLICKER_WARN = 3;
  // Hazards (task 124, 2D's values). Puddles: a splash every PUDDLE_STEP s
  // walking (PUDDLE_STEP_RUN running) that guards hear PUDDLE_NOISE tiles off.
  // Fuel barrels: coal sets one off; everyone within BARREL_RADIUS who can see
  // it dies (staff dying = a wrong kill), Santa takes BARREL_SELF_DAMAGE once a
  // chain, BARREL_NOISE tiles of racket, barrels in range go BARREL_CHAIN s later.
  const PUDDLE_NOISE = 6, PUDDLE_STEP = .4, PUDDLE_STEP_RUN = .25;
  const FOOT_STEP = .42, FOOT_STEP_RUN = .27, FOOT_STEP_SNEAK = .54;   // task 236: seconds between Santa's recorded footsteps
  const BARREL_RADIUS = 2, BARREL_SELF_DAMAGE = 45, BARREL_NOISE = 10, BARREL_CHAIN = .15, BARREL_HURT_ONCE = 1;
  // Evidence card colours (sprites.js ARTIFACT_TYPES, which the 3D page doesn't load).
  const CARD = {
    magazine: {name: 'MAGAZINE', paper: '#f4e9ee', ink: '#5a1030', edge: '#d0306a'},
    postit: {name: 'POST-IT NOTE', paper: '#f7e463', ink: '#3a3410', edge: '#d8c440'},
    drawing: {name: 'OCCULT DRAWING', paper: '#e8dcc0', ink: '#5a1010', edge: '#a08860'},
    photo: {name: 'MEETING PHOTO', paper: '#f2f2ee', ink: '#222222', edge: '#bbbbb4'},
    dossier: {name: 'REDACTED LIST', paper: '#d9c08a', ink: '#2a2010', edge: '#a88a50'},
    email: {name: 'PRINTED EMAIL', paper: '#fbfbf8', ink: '#1a1a1a', edge: '#c8c8c0'},
  };
  const TEACH_GAP = 30;   // playtest 8: was 15. teach() also waits out LANDING_GRACE, CALL_QUIET and the shed's lesson rooms
  // Task 189: back from a death in the Rudolph Protocol's dark, an ember-coloured arrow (and trail.js's
  // dots, indoors) points from where he stands to the nearest SAVE CHIMNEY for GUIDE_TIME s of play.
  // Not when he's come back at that chimney (within GUIDE_SKIP tiles); gone once he's GUIDE_DONE from it.
  const GUIDE_TIME = 10, GUIDE_SKIP = 2.5, GUIDE_DONE = 1.3, GUIDE_COLOR = '#ff9a3a', GUIDE_TEXT = 'SAVE CHIMNEY';
  // In an alert, with a man on his feet within BAG_THREAT tiles, the BAG HIM prompts stay off (bagging is 1.2 s stood still; V still does it).
  const BAG_THREAT = 4;
  // A prompt's words: the keyboard's, or the pad's while it is the controls (gamepad.js's one layout: A Space, B Q, X F, Y V).
  const k = (kb, pad) => window.PortGamepad?.k ? PortGamepad.k(kb, pad) : (window.PortGamepad?.enabled ? pad : kb);
  // Every prompt is a cue of two words, the button and the verb (F SWING, Y BAG): read at a glance, mid-fight. KEY is each
  // action's button, [keyboard, pad]; cue('grab', 'SWING') is "F SWING" or "X SWING". Two cues on one line go ' · ' apart.
  const KEY = {act: ['SPACE', 'A'], melee: ['Q', 'B'], grab: ['F', 'X'], bag: ['V', 'Y']};
  const cue = (action, verb) => k(KEY[action][0], KEY[action][1]) + ' ' + verb;
  // Alert chatter is cut: the lines that go with an alarm (he's seen, the radio call, the human shield), and anything said
  // while the floor is in ALERT, are not written over the guards' heads (a wall of text over a fight). The guard who spots
  // him gets one mark instead (BARK_MARK: [text, colour]), as the floodlights' catch has.
  const ALERT_BARKS = new Set(['spotted', 'radio', 'shield']);
  const BARK_MARK = {spotted: ['!', '#ff5a4a']};
  // The minimap's box (minimap.js: #minimap, a DOM box in the page's HUD, over the overlay canvas) in that canvas's pixels,
  // or null while it isn't shown. What's drawn under it can't be seen, so text and markers keep off it.
  let mapEl = null;
  function minimapBox(ctx, w, h) {
    mapEl = mapEl || document.querySelector('#minimap');
    const c = mapEl && ctx.canvas && ctx.canvas.getBoundingClientRect();
    if (!c || !c.width || !c.height) return null;
    const r = mapEl.getBoundingClientRect();
    if (!r.width || !r.height) return null;
    const kx = w / c.width, ky = h / c.height;
    return {x: (r.left - c.left) * kx, y: (r.top - c.top) * ky, w: r.width * kx, h: r.height * ky};
  }
  // One line as two: broken at the ' · ' (else the space) that leaves the longer half shortest. A ' · ' break wins if it fits in maxW.
  function splitTwo(ctx, text, maxW) {
    const cut = sep => {
      let best = null;
      for (let at = text.indexOf(sep); at >= 0; at = text.indexOf(sep, at + 1)) {
        const a = text.slice(0, at).trimEnd(), b = text.slice(at + sep.length).trimStart();
        if (!a || !b) continue;
        const wide = Math.max(ctx.measureText(a).width, ctx.measureText(b).width);
        if (!best || wide < best.wide) best = {wide, lines: [a, b]};
      }
      return best;
    };
    const dot = cut(' · '), word = cut(' ');
    const pick = dot && dot.wide <= maxW ? dot : word && (!dot || word.wide < dot.wide) ? word : dot;
    return pick ? pick.lines : [text];
  }

  function create(THREE, scene, opts) {
    const {def, player, world, combat, moves, sfx, flags, triggered, getMode} = opts;
    const floorTuning = Stealth.tuning;
    const puzzle = def.puzzle || null;
    // List status and display names from levels.js (2D's tagGuards): Levels.load
    // drops them, so 3D guards had none and every finale kill counted as wrong.
    // Untagged guards default to confirmed, dogs to staff. Same order as def.guards.
    Stealth.guards.forEach((g, i) => {
      const d = (def.guards || [])[i] || {};
      g.list = d.list || (g.type === 'dog' ? 'staff' : 'confirmed');
      if (d.name && !g.name) g.name = d.name;
    });
    Stealth.quiet = (def.quiet || []).map(q => ({zone: q.zone, factor: q.factor ?? .5}));
    const exits = [];
    (def.grid || []).forEach((row, y) => { for (let x = 0; x < row.length; x++) if (row[x] === 'E') exits.push({x: x + .5, y: y + .5}); });

    let room = null, bellTimer = 0, grace = 0, stepTimer = 0;
    const sfxSeen = new WeakMap();   // task 236: each guard's last state, for the recorded sounds
    let hitStop = 0, slowMo = 0, shake = 0, shakeDur = 1, shakeAmp = 0;
    let punch = 0, punchDur = 1, punchAmp = 0, unzoom = 0;
    let time = 0, playTime = 0, objNow = null, objSince = 0, lastTaught = -TEACH_GAP;
    let banner = null, quip = null, hint = null;
    // What draw() put on screen last, for the page and for headless checks: the sack's count, bottom left, as a box in the
    // overlay canvas's pixels (index.html's liveAvoid: the Elfcom's live panel sits above it), and the centre prompt's words.
    let sackBox = null, promptShown = '';
    let mapSeen;   // this frame's minimap box, measured once and only if something needs it (undefined: not yet)
    const mapBox = (ctx, w, h) => (mapSeen !== undefined ? mapSeen : (mapSeen = minimapBox(ctx, w, h)));
    // A box centred on x (hw either side; `up` above y, `down` below it) moved off the minimap: beside it, or under it when
    // that is the shorter move or there's no room beside. clamp: also kept on screen (fs/2 in from the sides, fs from the top).
    function clearOfMap(ctx, x, y, hw, up, down, w, h, fs, clamp = true) {
      const inX = v => (clamp ? Math.max(fs * .5 + hw, Math.min(w - fs * .5 - hw, v)) : v);
      const inY = v => (clamp ? Math.max(fs + up, Math.min(h - fs * .5 - down, v)) : v);
      x = inX(x); y = inY(y);
      const map = mapBox(ctx, w, h), gap = fs * .4;
      if (map && x + hw > map.x - gap && x - hw < map.x + map.w + gap && y - up < map.y + map.h + gap && y + down > map.y - gap) {
        const beside = map.x + map.w / 2 > w / 2 ? map.x - hw - gap : map.x + map.w + hw + gap, under = map.y + map.h + gap + up;
        const room = beside - hw >= fs * .5 && beside + hw <= w - fs * .5;
        if (room && Math.abs(beside - x) <= under - y) x = beside; else y = inY(under);
      }
      return {x, y};
    }
    let speech = [];   // guard barks on screen: {g, text, t}
    let quipAt = -QUIP_GAP, quipNext = null, lastInputAt = 0, idleSaid = false, songSung = false;
    let randomAt = QUIP_RANDOM[0], lastHealth = 100, lastMode = 'sneak', blocked = false, lowSaid = false;
    let reading = null, tip = null, tipsGiven = 0;
    let graceFrom = 0, lastCallAt = -1e9;   // playtest 8: playTime the Drop last ran at; time a call was last on the air
    const dropOn = () => { try { const d = window.Port3D && window.Port3D.drop; return !!(d && d.active); } catch (e) { return false; } };
    const dropRan = () => { try { const d = window.Port3D && window.Port3D.drop; return !!(d && (d.active || d.phase === 'done')); } catch (e) { return false; } };
    const settling = () => playTime - graceFrom < LANDING_GRACE || time - lastCallAt < CALL_QUIET;
    // Playtest 5: Santa's health as index.html last handed it in (combat.js's cookie asks), and the green wash of a
    // cookie eaten (s left). The HUD cues under the centre prompt: the cookie while he's hurt (LOW_HP and under: big and
    // pulsing), the present grenade while it's armed (an alert, gifts left), the Jump Slam on the run near a man.
    const HEAL_FLASH = .7, LOW_HP = 45, SLAM_NEAR = 4.2;
    let curHealth = 100, healFlash = 0;
    // Playtest 7 (Jamie, nearly dead by the cookie plate under the sun deck: "that cookie should have given me a little
    // health"; and the save chimney "brings you back to a quarter health and saves your progress"). Two things heal
    // him from outside index.html now: a cookie plate picked up while he is hurt (combat.js, through hooks.heal) and a
    // save at a chimney (chimney.js, through PortPlay.current.healTo).
    //
    // HOW, and why it looks odd. Santa's health is a private number in index.html; it is handed in to update() each
    // frame and nothing in this file can write it. The proper door is one line on index.html's adapter:
    //     healPlayer(n) { if (health > 0) health = Math.min(100, health + n); }
    // and healSanta uses it the moment it exists. Until then the only door is adapter.hurtPlayer, which takes a
    // number OFF: a negative hit puts it back. hurtPlayer scales what it is given (the difficulty's damage, HEAL.finale
    // in first person) and rounds up, so the hit is sized to land on a whole number (the + .5), never past HEAL.max,
    // and checked on the next frame: short of the mark (a D block halves it) the rest goes in again, HEAL.tries
    // times at most. No gain at all (he is going down, or the ending is on): it is dropped.
    const HEAL = {max: 100, tries: 5, finale: .5, hearth: .25};   // hearth: a chimney save brings him up to this share of full health
    let mend = null;   // a heal on its way in: {from, to, tries}
    function hurtScale() {
      const P3 = window.Port3D, list = (window.Saves && Saves.DIFFICULTIES) || [];
      const d = list.find(q => P3 && q.id === P3.difficulty) || list.find(q => q.level === Stealth.difficulty);
      return ((d && d.damage) || 1) * (getMode() === 'finale' ? HEAL.finale : 1);
    }
    function pushHeal(n) {
      if (!(n > 0)) return;
      if (world.healPlayer) world.healPlayer(n);
      else if (world.hurtPlayer) world.hurtPlayer(-(n + .5) / hurtScale());
    }
    // n points of health, now. Returns what he gains: 0 if he is down, already full, or n is nothing.
    function healSanta(n) {
      n = Math.round(Number(n));
      if (!(n > 0) || !(curHealth > 0)) return 0;
      const from = curHealth, to = Math.min(HEAL.max, from + n);
      if (to <= from) return 0;
      pushHeal(to - from);
      mend = {from, to, tries: HEAL.tries};
      curHealth = to;   // what the rest of this frame should take him to have
      return to - from;
    }
    // Up to at least `floor` (a share of full health, or points over 1). Above it already: untouched, 0 back.
    function healTo(floor) {
      const want = Math.ceil(floor <= 1 ? HEAL.max * floor : floor);
      return curHealth > 0 && curHealth < want ? healSanta(want - curHealth) : 0;
    }
    // The save chimney's warmth, on screen (chimney.js, once the save screen is out of the way): subtle, over his head.
    function hearthWarmth(gain) {
      popup(player, '+HEARTH WARMTH', '#ffb45e', 1.9);
      healFlash = Math.max(healFlash, HEAL_FLASH * .6);
      sfx.heal && sfx.heal();
      return gain;
    }
    if (window.PortPlay) window.PortPlay.current = {heal: healSanta, healTo, hearthWarmth, HEAL, get health() { return curHealth; }};
    // Playtest 7 (Jamie: "the first shot Santa fires activates the voice: 'Going hot.' ... 'Damn it, Santa, no.' And
    // then, 'Dream of sugarplums.'"). The first round out of the .22 (combat.js firePistol, hooks.onShot) rings a
    // short live call, once a game as every call is (Elfcom remembers, and the save carries it): Santa says it,
    // Mistletoe hates it (it is her "we don't need a trail of bodies on the docks" he just ignored). If that round
    // put a man down, his line for it waits for her to finish and is the one Jamie asked for (SHOT.line, in
    // sound.js's QUIPS.stun). With a call already on the air the shot says nothing and the next one gets its chance.
    // first_shot_01_santa is recorded; first_shot_02_mistletoe awaits pickup so Elfcom plays line 2 typed without 404.
    const SHOT = {trigger: 't_first_shot', start: 1.2, kind: 'stun', line: 4,
      call: {id: 'first_shot', when: 'trigger', trigger: 't_first_shot', who: 'mistletoe', lines: [
        ['santa', 'Going hot.', 'first_shot_01_santa'],
        ['mistletoe', 'Damn it, Santa, no!', 'first_shot_02_mistletoe'],
      ]}};
    if (typeof Dialogue !== 'undefined' && Array.isArray(Dialogue.calls) && !Dialogue.calls.some(c => c.id === SHOT.call.id)) Dialogue.calls.push(SHOT.call);
    let shotFired = false, shot = null;   // shot: the call on its way or on the air: {until, seen, quip}
    function interruptQuip() {
      if (window.WE && WE.quip && WE.quip.playing && WE.quip.kind !== 'death') {
        WE.quip.stop();
        quip = null;
      }
    }
    function firstShot() {
      if (shotFired || getMode() !== 'sneak' || Elfcom.active || Elfcom.live) return;
      shotFired = true;
      interruptQuip();
      if (Elfcom.event('trigger', SHOT.trigger) > 0) shot = {until: time + SHOT.start, seen: false, quip: false};
    }
    // Task 156: the card ignores keys for its first half second and closes only on
    // Space, Enter, Escape or E, so a held arrow (or a fresh one mid-run) can't
    // shut it the frame it opens. The first-evidence call waits until it closes:
    // it used to draw over the card and eat the closing key press.
    const CARD_GRACE = 500, CARD_CLOSE = ['Space', 'Enter', 'NumpadEnter', 'Escape', 'KeyE'];
    let readingAt = 0, evidenceCall = false;
    let hurry = null;   // task 156: the objective a locked door just pointed at; its marker shows at once
    // Task 162: the stuck-rescue clock for the breadcrumb trail.
    const shedRoom = puzzle && puzzle.rooms[0];
    const shed = shedRoom && (def.ambient || []).find(z => shedRoom.x0 >= z.zone[0] && shedRoom.y0 >= z.zone[1] && shedRoom.x0 <= z.zone[2] && shedRoom.y0 <= z.zone[3]);
    const inShed = (x, y) => !!shed && x >= shed.zone[0] && y >= shed.zone[1] && x < shed.zone[2] + 1 && y < shed.zone[3] + 1;
    const onYacht = () => player.x >= 120 || (player.x <= 46 && player.y <= 25);
    const quipGap = () => (inShed(player.x, player.y) && !onYacht() ? QUIP_GAP : QUIP_GAP_OPEN);
    let stuckFor = 0, bestDist = Infinity, rescueLeft = 0, rescueTarget = '';
    function trailRescue(dt, dist, live, target) {
      if (!live || room || inShed(player.x, player.y) || target !== rescueTarget) {
        stuckFor = 0; bestDist = live ? dist : Infinity; rescueLeft = 0; rescueTarget = live ? target : ''; return false;
      }
      if (dist < bestDist) { bestDist = dist; stuckFor = 0; }
      else if ((stuckFor += dt) >= trailAfter) { stuckFor = 0; rescueLeft = trailShow; }
      rescueLeft = Math.max(0, rescueLeft - dt);
      return rescueLeft > 0;
    }
    let mastHinted = false;
    // Task 189: the way to the nearest save chimney after a rebirth in the dark: {x, y, id, t} or null.
    let guide = null;
    const dark = (x, y) => { const B = def.blackout; return !!B && flags.has(B.on) && !flags.has(B.off) &&
      B.zones.some(([x0, y0, x1, y1]) => x >= x0 && y >= y0 && x < x1 + 1 && y < y1 + 1); };
    function chimneyGuide() {
      if (!dark(player.x, player.y) || getMode() !== 'sneak') return null;
      let best = null, bd = Infinity;
      for (const b of def.saveBags || []) {
        const d = Math.hypot(b.x + .5 - player.x, b.y + .5 - player.y);
        if (d >= GUIDE_SKIP && d < bd) { bd = d; best = b; }
      }
      return best && {x: best.x + .5, y: best.y + .5, id: best.id, t: GUIDE_TIME};
    }
    const floods = (def.floodlights || []).map(f => ({...f, x: f.x + .5, y: f.y + .5, t: 0,
      angle: f.sweep[0] * Math.PI / 180, hold: 0, catching: false}));
    const breaker = def.breaker ? {duration: 30, cooldown: 90, ...def.breaker, x: def.breaker.x + .5, y: def.breaker.y + .5, cool: 0} : null;
    let lightsOff = 0;
    player.lit = false;
    let splashTimer = 0, fuses = [], barrelHurtAt = -9, wrongKill = null;
    const blasts = [];   // {x, y, t}: fireballs for the overlay
    // Any key: Santa's not idle any more, and stops singing.
    window.addEventListener('keydown', e => {
      if (e.code === 'Space' && !e.repeat && !reading && !combat.shiv) useBreaker();   // task 237: not mid-stab
      lastInputAt = time; idleSaid = false; songSung = false;
      if (WE.quip && WE.quip.kind === 'song') { WE.quip.stop(); quip = null; }
    });
    let finaleKills = 0;
    window.addEventListener('santa:fire', interruptQuip);
    window.addEventListener('doom:clear', () => quipFor('takedown', true));
    window.addEventListener('guard:down', e => {
      if (getMode() !== 'finale') return;
      const g = e && e.detail && e.detail.guard;
      if (g && g.boss) return;
      finaleKills++;
      if (finaleKills % 4 === 0 && time - quipAt >= 9) quipFor('doom', true);
    });
    const popups = [], sparks = [];
    player.bells = 0;

    // A pulsing ring on the ground under whoever F would grab.
    const ring = new THREE.Mesh(new THREE.RingGeometry(.42, .52, 24),
      new THREE.MeshBasicMaterial({color: 0x88eeff, transparent: true, opacity: .8, depthWrite: false, side: THREE.DoubleSide}));
    ring.rotation.x = -Math.PI / 2; ring.renderOrder = 4; ring.visible = false; scene.add(ring);

    const inRoom = (q, x, y) => x >= q.x0 && x < q.x1 + 1 && y >= (q.y0 ?? -Infinity) && y < (q.y1 ?? Infinity) + 1;
    const angleDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
    const offAim = g => Math.abs(angleDiff(Math.atan2(g.y - player.y, g.x - player.x), player.angle));

    function grabbable() {
      if (player.inBox || !moves.can('grab', getMode())) return [];
      return Stealth.guards.filter(g => Stealth.canGrab(g, player) && offAim(g) <= GRAB_ARC)
        .sort((a, b) => Math.hypot(a.x - player.x, a.y - player.y) - Math.hypot(b.x - player.x, b.y - player.y));
    }
    // The nearest unaware guard he's close to but can't grab yet, and why.
    function grabHint() {
      if (combat.held || combat.dragging || combat.loaded || player.inBox || getMode() !== 'sneak' || !moves.can('grab') || grabbable().length) return null;
      let best = null, bd = GRAB_HINT_RANGE;
      for (const g of Stealth.guards) {
        if (!Stealth.unaware(g)) continue;
        const d = Math.hypot(g.x - player.x, g.y - player.y);
        if (d < bd) { bd = d; best = g; }
      }
      if (!best) return null;
      if (Math.abs(angleDiff(Math.atan2(player.y - best.y, player.x - best.x), best.angle)) <= Stealth.GRAB_BEHIND) return 'GET BEHIND';
      if (bd > Stealth.GRAB_RANGE) return null;   // task 229: the CLOSER... prompt is cut (Jamie, playtest 1)
      return 'FACE HIM';
    }
    // Someone up and after him, close, in an alert: everyone who can stand chases then (stealth.js spotted()), dock workers
    // and mercs alike. Not a dog.
    function bagThreat() {
      return Stealth.phase === 'alert' && Stealth.guards.some(g => g.state !== 'ko' && g.state !== 'dead' && !g.bagged && !g.offstage && !g.dormant &&
        g.type !== 'dog' && Math.hypot(g.x - player.x, g.y - player.y) < BAG_THREAT);
    }
    // Whether to offer V: BAG HIM (here and on index.html's objective line): there's a man down in reach that V would bag
    // (sack.js key()), the sack has room, and nobody is on him.
    function sackCanBagPrompt() {
      return getMode() === 'sneak' && !combat.held && !player.inBox && !player.bagging && moves.can('grab') && combat.sackLoad < Stealth.SACK_SIZE &&
        Stealth.guards.some(g => Stealth.canBag(g, player) && (g.state !== 'dead' || !!g.shivBody)) && !bagThreat();
    }

    function popup(g, text, color, life = .9) { popups.push({x: g.x, y: g.y, text, color, t: life, life}); }
    function addShake(kind) {
      const [amp, dur] = SHAKE[kind] || [0, 1];
      if (shake > 0 && shakeAmp * (shake / shakeDur) >= amp) return;
      shakeAmp = amp; shakeDur = dur; shake = dur;
    }
    function impact(kind, g) {
      hitStop = Math.max(hitStop, HITSTOP[kind] || 0);
      addShake(kind);
      if (PUNCH[kind]) { punchAmp = PUNCH[kind][0]; punch = punchDur = PUNCH[kind][1]; }
      const [color, h = 1.1] = BURST_LOOK[kind] || [];
      if (ORNAMENT[kind] && window.FX) {   // a slam has already knocked him back: it shatters where the sack landed
        const at = kind === 'slam' ? {x: player.x + Math.cos(player.angle) * 1.35, y: player.y + Math.sin(player.angle) * 1.35} : g;
        FX.spawn('ornament', {x: at.x, y: h, z: at.y}, ORNAMENT[kind]);
      }
      for (let i = 0; i < (BURST[kind] || 0); i++) {
        const a = Math.random() * Math.PI * 2, v = 1.5 + Math.random() * 2.5;
        sparks.push({x: g.x, y: g.y, h, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vh: 1 + Math.random() * 2, t: .3 + Math.random() * .15, color});
      }
    }
    function say(text, color = '#8ef', t = 1.6) { banner = {text, color, t}; }
    function sayQuip(kind, want, keep) {   // want: one line of that kind by its id (sound.js quip.play); keep: shown even next to a call
      const text = WE.quip && WE.quip.play(kind, want);
      if (text) { quip = {text, t: QUIP_TIME, keep: !!keep}; quipAt = time; }
    }
    // Santa's line for this moment, maybe. wait: one that matters (entering, the
    // boss) holds until a call or a card is out of the way instead of being dropped.
    function quipFor(kind, wait) {
      if (!WE.quip) return;
      const onCall = !!(Elfcom.active || Elfcom.live);
      if (blocked || onCall || time - quipAt < quipGap() || (!wait && settling())) { if (wait) quipNext = kind; return; }
      const p = (QUIP_CHANCE[kind] ?? 1) * (!onYacht() && !wait ? .55 : 1);
      if (Math.random() >= p) return;
      sayQuip(kind);
    }
    function updateQuips(health) {
      if (health > 0 && health <= QUIP_LOWHP && lastHealth > QUIP_LOWHP && !lowSaid) { lowSaid = true; quipFor('lowhp'); }   // task 229: once a life
      lastHealth = health;
      const mode = getMode();
      if (mode !== lastMode) {
        if (mode === 'finale') { finaleKills = 0; quipFor('doom', true); }
        lastMode = mode;
      }   // into the boss's arena or Doom Room
      if (shot) {   // playtest 7: the first shot's call has the air; his line for the man it dropped comes after her
        const on = Elfcom.playing && Elfcom.playing.id === SHOT.call.id;
        if (on) shot.seen = true;
        else if (!Elfcom.active && !Elfcom.live && !blocked && (shot.seen || time >= shot.until)) {
          if (shot.seen && shot.quip) sayQuip(SHOT.kind, SHOT.line, true);
          shot = null;
        }
        return;
      }
      if (quipNext) {
        if (playTime >= QUIP_SETTLE && !blocked && !Elfcom.active && !Elfcom.live) {
          const k = quipNext; quipNext = null;
          if (k === 'enter' && getMode() === 'sneak' && dropRan()) return;   // playtest 8: the Drop said his entry line already
          quipFor(k, true);
        }
        return;
      }
      const calm = Stealth.phase === 'infiltration' && !player.inBox && !combat.held && mode === 'sneak';
      if (!idleSaid && time - lastInputAt >= QUIP_IDLE && calm) { idleSaid = true; quipFor('idle'); }
      if (!songSung && time - lastInputAt >= QUIP_SONG && calm) { songSung = true; quipFor('song'); }
      const yacht = onYacht();
      const [rMin, rMax] = yacht ? QUIP_RANDOM_YACHT : QUIP_RANDOM;
      if (yacht && randomAt > playTime + rMax) randomAt = playTime + rMin + Math.random() * (rMax - rMin);
      if (playTime >= randomAt) {
        randomAt = playTime + rMin + Math.random() * (rMax - rMin);
        if (calm) quipFor('random');
      }
    }

    // combat.js calls these.
    const hooks = {
      grabTargets: grabbable,
      onGrab(g) { popup(g, 'GOTCHA', '#8ef'); impact('grab', g); },
      onChokeOut(g, first) {
        popup(g, 'ZZZ', '#8ef'); impact('chokeout', g); slowMo = SLOWMO_TIME;
        // (playtest 8: no SILENT TAKEDOWN banner over the ZZZ: one word on screen for it is enough)
        quipFor('takedown');
      },
      // combat.js: coal thrown at `angle`; a barrel in the way (before `limit`) goes up instead.
      coalAt(x, y, angle, limit) { const b = barrelAlong(x, y, angle, limit); if (!b) return false; blowBarrel(b.tx, b.ty); return b.d; },
      barrelAt,
      onBowlingHit(g, hits) {
        popup(g, hits > 1 ? 'STRIKE ×' + hits + '!' : 'STRIKE!', '#ffe080');
        impact('throw', g);
        slow(SLOWMO_TIME * .35);
      },
      onStomp(list) {
        impact('slam', list[0] || player);
        if (list.length) slow(SLOWMO_TIME * .45);
      },
      onParry(g) { popup(g, 'PARRY!', '#ffe080'); impact('jab', g); },
      onCounter(g) { popup(g, 'COUNTER!', '#ffe080'); impact('bonk', g); slow(SLOWMO_TIME * .4); },
      onFinisher(g) { popup(g, 'WHAM!', '#ffb050'); impact('throw', g); slow(SLOWMO_TIME * .35); },
      onWallKnock() { impact('jab', player); },
      onWrongKill(g) { wrongKill = g; },
      onThrow(g) { popup(g, 'HO HO HO!', '#ffe080'); impact('throw', g); slowMo = SLOWMO_TIME; },
      onQuip(kind, wait) {
        if (shot && kind === SHOT.kind) { shot.quip = true; return; }   // playtest 7: held for the end of the first-shot call
        quipFor(kind, wait);
      },
      onShot() { interruptQuip(); firstShot(); },   // playtest 7: a real round left the .22 (combat.js firePistol)
      // S while holding: he gives up one tip from the floor's list, once (2D).
      onTalk(g, talked) {
        if (!talked) { popup(g, '...', '#aaa'); return; }
        const tips = def.tips || [];
        const text = tips.length ? tips[tipsGiven++ % tips.length] : "I don't know nothing!";
        const who = labelOf(g);
        tip = {text: who + ': "' + text + '"', t: TIP_TIME};
        popup(g, 'TALK!', '#8ef');
      },
      onGrabMiss() { const h = grabHint(); if (h) say(h, '#9ab'); return !!h; },
      // task 131: the sack
      onBonk(g) { popup(g, 'BONK!', '#ffe080'); impact('bonk', g); quipFor('stun'); },
      onBonkFail(g) { popup(g, 'HE TURNED!', '#f93'); },
      onSlam(g, r) { popup(g, r === 'ko' || r === 'splash' ? 'WHUMP!' : 'THUD', '#ffb050'); impact('slam', g); if (r === 'ko') slowMo = SLOWMO_TIME * .6; },
      // task 237: the candy cane shiv goes in (combat.js shivLand; a merc, never the boss) and he's dead.
      // Hit-stop, shake and the camera punch as the sack's hits have them; a short slow-mo while he clutches his neck.
      onShiv(g) { popup(g, 'SHHK!', '#ff5a4a'); impact('shiv', g); slowMo = Math.max(slowMo, SLOWMO_TIME * .5); quipFor('cane'); },
      onLoaded(n) { say(cue('grab', 'SLAM') + ' ×' + n, '#ffd060', 2.6); },
      onDelivered() { say('SACK DELIVERED', '#8ef', 2.4); sfx.checkpoint && sfx.checkpoint(); },
      // playtest 5: combat.js asks how he is (the cookie eats when he's hurt), and says when he ate one: a green wash
      // over the screen and +HP over his head.
      health() { return curHealth; },
      onEat(n) { healFlash = HEAL_FLASH; popup(player, '+' + n + ' HP', '#6eff8e'); },
      // playtest 7: n points of health, now (healSanta, above): a cookie eaten off a plate. Returns what he gained.
      heal(n) { return healSanta(n); },
    };

    // Back from a checkpoint, a rebirth or a load: everyone who isn't bagged
    // or dead is back at his post, calm and whole (2D rebuilds the floor),
    // and nobody can spot Santa for RESPAWN_GRACE seconds.
    function respawn() {
      Stealth.resetAll(g => !g.boss);
      for (const g of Stealth.guards) if (!g.boss && !g.bagged && g.state !== 'dead') g.hp = g.maxHp;
      Stealth.events.length = 0;
      player.bells = 0; bellTimer = 0;
      room = null; Stealth.tuning = floorTuning;
      grace = RESPAWN_GRACE; Stealth.safe = true;   // task 178: nobody shoots a Santa just out of the bag
      hitStop = 0; slowMo = 0; punch = 0; finaleKills = 0;
      quipNext = 'respawn'; lowSaid = false;   // "New Santa, who dis?"
      lightsOff = 0; if (breaker) breaker.cool = 0; player.lit = false;
      wrongKill = null; fuses = [];
      for (const f of floods) { f.hold = 0; f.catching = false; }
      tip = null; reading = null;
      if (evidenceCall) { evidenceCall = false; Elfcom.event('evidence'); }
      guide = chimneyGuide();   // task 189: sack.restore has put him and the flags back before this runs
    }

    // Evidence (2D's collectArtifacts / drawReading): picking one up opens its
    // card (dialogue.js artifacts) and pauses the game until a key closes it.
    function onFlag(name) {
      if (!name.startsWith('evidence:')) return;
      reading = (def.artifacts || []).find(a => a.id === name.slice(9)) || null;
      readingAt = performance.now();
      sfx.intel();
      if (!(reading && reading.redacted)) evidenceCall = true;   // task 160: a redacted email goes unexplained
    }
    function key(e) {
      if (!reading) return false;
      if (e.repeat || performance.now() - readingAt < CARD_GRACE || !CARD_CLOSE.includes(e.code)) return true;
      reading = null;
      if (evidenceCall) { evidenceCall = false; Elfcom.event('evidence'); }
      return true;
    }
    // Space on a locked door (index.html): if an objective opens it, point at that now and have Mistletoe say so.
    function lockedDoor(lock) {
      let o = (def.objectives || []).find(q => q.sets === lock.needs && !objectiveDone(q));
      // task 165: the gangplank opens the door, but its winch waits for the mast: point at the mast first
      for (let n = 0; o && o.after && !flags.has(o.after) && n < 4; n++)
        o = (def.objectives || []).find(q => q.sets === o.after && !objectiveDone(q)) || o;
      if (!o) return;
      hurry = o;
      if (o.sets === 'mast_cut' && !mastHinted) { mastHinted = true; Elfcom.event('trigger', 't_mast_hint'); }
    }

    // Seen in a puzzle room: no alarm, no damage; back to the room's door.
    function caughtInRoom() {
      Stealth.events.length = 0;
      Stealth.barks.length = 0;
      Stealth.resetAll(g => puzzle.rooms.some(q => inRoom(q, g.home.x, g.home.y)));
      player.x = room.entry[0] + .5; player.y = room.entry[1] + .5;
      player.inBox = false; player.bells = 0;
      addShake('caught');
      sfx.spot();
      say('SPOTTED · RESET', '#fd3');
    }

    function updateRoom() {
      if (!puzzle) return;
      const r = puzzle.rooms.find(q => inRoom(q, player.x, player.y)) || null;
      if (r === room) return;
      room = r;
      Stealth.tuning = r ? {...floorTuning, ...(puzzle.tuning || {})} : floorTuning;
    }

    const objectiveDone = o => (o.sets && flags.has(o.sets)) || (o.done && (flags.has(o.done) || triggered.has(o.done)));
    function objectiveTarget(o) {
      if (o.x != null) return {x: o.x + .5, y: o.y + .5};
      if (o.marker) return {x: o.marker.x + .5, y: o.marker.y + .5};   // task 162: a door to head for
      const t = (def.triggers || []).find(q => q.id === o.done);
      if (t) return {x: t.x + t.w / 2, y: t.y + t.h / 2};
      if (o.done === 'boss_down') return combat.boss && !Stealth.isDown(combat.boss) ? combat.boss : null;
      if (o.done === 'floor_clear') {
        const shut = (def.locks || []).find(k => k.needs && !k.optional && !flags.has(k.needs));   // task 235: a side room's lock isn't the way out
        if (shut) return {x: shut.x + .5, y: shut.y + .5};
        let best = null, bd = Infinity;
        for (const e of exits) { const d = Math.hypot(e.x - player.x, e.y - player.y); if (d < bd) { bd = d; best = e; } }
        return best;
      }
      return null;
    }
    function marker() {
      if (!objNow || (playTime - objSince < OBJ_HINT_AFTER && hurry !== objNow && !objNow.now) || room || getMode() !== 'sneak') return null;
      return objectiveTarget(objNow);
    }

    function teach() {
      if (time - lastTaught < TEACH_GAP || getMode() !== 'sneak' || player.inBox || room || settling()) return;   // playtest 8: room: its own lesson call
      const fire = id => { lastTaught = time; Elfcom.event('trigger', id); };
      if (moves.can('grab') && grabbable().length) fire('t_teach_grab');
      else if (moves.can('grab') && Stealth.guards.some(g => Stealth.canBag(g, player) && (g.state !== 'dead' || !!g.shivBody))) fire('t_teach_sack');   // task 131: bag before drag
      else if (moves.can('grab') && Stealth.guards.some(g => Stealth.canDrag(g, player) && (g.state !== 'dead' || !!g.shivBody))) fire('t_teach_drag');
    }

    // Real-time dt in, simulation dt out: hitstop freezes, slow-mo slows.
    function slow(t) { slowMo = Math.max(slowMo, t); }   // task 177: boss.js's scored hits
    function scale(dt) {
      if (hitStop > 0) { hitStop = Math.max(0, hitStop - dt); return 0; }
      if (slowMo > 0) { slowMo = Math.max(0, slowMo - dt); return dt * SLOWMO_SCALE; }
      return dt;
    }

    // After Stealth.update, before its events are cleared.
    function voiceOf(g) {
      if (g.type === 'guard' || g.type === 'officer') return 'mercenary';
      if (g.type === 'steward' || /^steward/i.test(g.id) || /^STEWARD/.test(g.name || '')) return 'steward';
      return g.type === 'dockhand' ? 'dockhand' : null;
    }
    // This frame's barks become lines on screen; the queue is emptied every frame
    // (visuals.observeBarks reads it first, for the sack's wriggle).
    function sayBarks(dt) {
      for (const sp of speech) sp.t -= dt;
      const alert = Stealth.phase === 'alert';
      speech = alert ? [] : speech.filter(sp => sp.t > 0);   // an alert clears what was being said, too
      const all = typeof Dialogue !== 'undefined' && Dialogue.barks;
      for (const {g, kind} of Stealth.barks) {
        if (alert || ALERT_BARKS.has(kind)) {   // no line: his one mark, if the moment has one
          speech = speech.filter(sp => sp.g !== g);
          const mark = BARK_MARK[kind];
          if (mark && !g.bagged && !g.offstage && getMode() === 'sneak') popup(g, mark[0], mark[1]);
          continue;
        }
        const lines = all && all[kind] && all[kind][voiceOf(g)];
        if (!lines || !lines.length) continue;
        speech = speech.filter(sp => sp.g !== g);
        const n = Math.floor(Math.random() * lines.length);
        // playtest 8 (06:09): the man in the sack is heard, not read. And a man some set piece has off the stage
        // (g.offstage: the galley's bench, a wave still below decks) is not there to be read over either.
        if (!g.bagged && !g.offstage) speech.push({g, text: lines[n], t: BARK_TIME});
        // Playtest 7 (Jamie and Luke, reading a line and only then seeing it was the man in the sack: "We need the
        // muffled"): whatever he says from in there is heard through the burlap (sound.js WE.sackVoice: his take if
        // assets/audio/vo/sack_<voice>_<nn>_a.mp3 is recorded, lowpassed at 500 Hz; a muffled grunt until then).
        // Only the lines written for the sack (dialogue.js barks.sacked) have a clip name; anything else he says in there is the grunt.
        if (g.bagged && getMode() === 'sneak' && WE.sackVoice) WE.sackVoice(lines[n], kind === 'sacked' ? 'sack_' + voiceOf(g) + '_' + String(n + 1).padStart(2, '0') : undefined);
      }
      Stealth.barks.length = 0;
    }

    // Space next to the breaker: every floodlight off for breaker.duration.
    function nearBreaker() {
      return breaker && getMode() === 'sneak' && !player.inBox && Math.hypot(breaker.x - player.x, breaker.y - player.y) <= BREAKER_RANGE;
    }
    function useBreaker() {
      if (!nearBreaker()) return;
      if (breaker.cool > 0) { say('RECHARGING ' + Math.ceil(breaker.cool), '#f93'); sfx.locked(); return; }
      lightsOff = breaker.duration; breaker.cool = breaker.cooldown;
      player.lit = false;
      for (const f of floods) { f.hold = 0; f.catching = false; }
      sfx.spark(); addShake('caught');
      for (let i = 0; i < 16; i++) {
        const a = Math.random() * Math.PI * 2, v = 1 + Math.random() * 3;
        sparks.push({x: breaker.x, y: breaker.y, h: .8, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vh: 1.5 + Math.random() * 2.5, t: .35 + Math.random() * .3, color: '#ffd76a'});
      }
      say('FLOODLIGHTS DOWN', '#8ef');   // task 229: in the blackout the lights are already out
    }
    // Swing the beams; is one on Santa? (2D's updateLights, plus the catch beat.)
    function updateLights(dt) {
      lightsOff = Math.max(0, lightsOff - dt);
      if (breaker) breaker.cool = Math.max(0, breaker.cool - dt);
      let lit = false;
      for (const f of floods) {
        const inBeam = !lightsOff && !player.inBox && getMode() === 'sneak' &&
          Math.hypot(player.x - f.x, player.y - f.y) <= f.range &&
          Math.abs(angleDiff(Math.atan2(player.y - f.y, player.x - f.x), f.angle)) <= FLOOD_HALF &&
          world.lineOfSight(f.x, f.y, player.x, player.y);
        if (inBeam && !f.catching && !player.lit) {   // caught: the beam stops on him
          f.catching = true; f.hold = CATCH_BEAT;
          if (CATCH_BEAT > 0) { sfx.huh(); popup(player, '!', '#ffd76a'); }
        }
        if (!inBeam) f.catching = false;
        if (f.catching && f.hold > 0) f.hold -= dt;   // frozen on him for the beat
        else {
          f.t += dt;
          const [a0, a1] = f.sweep, k = f.t / f.period;
          const deg = a1 - a0 >= 360 ? a0 + 360 * k : a0 + (a1 - a0) * (.5 - .5 * Math.cos(2 * Math.PI * k));
          f.angle = deg * Math.PI / 180;
        }
        if (inBeam && f.hold <= 0) lit = true;
      }
      if (lit && !player.lit) { Stealth.spotlight(world); sfx.spot(); }
      player.lit = lit;
    }

    // A barrel at tile (tx, ty) goes up (2D's blowBarrel).
    function blowBarrel(tx, ty) {
      const map = opts.world3d;
      if (!map || !map.level.tileAt(tx, ty).barrel) return false;
      map.clearTile(tx, ty);
      const x = tx + .5, y = ty + .5;
      sfx.boom(); addShake('blast'); hitStop = Math.max(hitStop, .06);
      if (window.PortOverlays) PortOverlays.boom(x, y, .4, BARREL_RADIUS);   // task 201: Luke's fireball over it
      blasts.push({x, y, t: .55});
      for (let i = 0; i < 26; i++) { const a = Math.random() * Math.PI * 2, v = 2 + Math.random() * 5;
        sparks.push({x, y, h: .6, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vh: 2 + Math.random() * 4, t: .4 + Math.random() * .4, color: i % 3 ? '#ff9a3a' : '#ffe08a'}); }
      for (const g of Stealth.guards) {
        if (g.state === 'dead' || g.bagged) continue;
        if (Math.hypot(g.x - x, g.y - y) <= BARREL_RADIUS && world.lineOfSight(x, y, g.x, g.y)) killGuard(g);
      }
      if (Math.hypot(player.x - x, player.y - y) <= BARREL_RADIUS && world.lineOfSight(x, y, player.x, player.y) && time - barrelHurtAt > BARREL_HURT_ONCE) {
        barrelHurtAt = time; world.hurtPlayer(BARREL_SELF_DAMAGE, 'barrel');
      }
      Stealth.noise(x, y, BARREL_NOISE, world, false);
      for (let dy = -BARREL_RADIUS; dy <= BARREL_RADIUS; dy++) for (let dx = -BARREL_RADIUS; dx <= BARREL_RADIUS; dx++) {
        if (Math.hypot(dx, dy) <= BARREL_RADIUS && map.level.tileAt(tx + dx, ty + dy).barrel && !fuses.some(f => f.x === tx + dx && f.y === ty + dy))
          fuses.push({x: tx + dx, y: ty + dy, t: BARREL_CHAIN});
      }
      return true;
    }
    function barrelAt(x, y, radius) {
      for (let ty = Math.floor(y - radius); ty <= Math.floor(y + radius); ty++) {
        for (let tx = Math.floor(x - radius); tx <= Math.floor(x + radius); tx++) {
          if (Math.hypot(tx + .5 - x, ty + .5 - y) <= radius && blowBarrel(tx, ty)) return true;
        }
      }
      return false;
    }
    // The first fuel barrel along a throw, closer than `limit` and before any wall.
    function barrelAlong(x, y, angle, limit) {
      const map = opts.world3d; if (!map) return null;
      for (let d = .4; d <= limit; d += .2) {
        const tx = Math.floor(x + Math.cos(angle) * d), ty = Math.floor(y + Math.sin(angle) * d), t = map.level.tileAt(tx, ty);
        if (t.barrel) return {tx, ty, d};
        if (t.solid) return null;
      }
      return null;
    }
    // A guard's name for the HUD: his levels.js name, else what he is.
    function labelOf(g, article = false) {
      if (g.name) return g.name;
      const what = {dockhand: 'DOCK WORKER', steward: 'STEWARD', guard: 'MERCENARY', officer: 'MERCENARY', dog: 'GUARD DOG'}[g.type] || 'GUARD';
      return article ? 'A ' + what : what;
    }
    // A death that counts (2D's killGuard): staff = a wrong kill. It was game over for this life; since Jamie's playtest
    // (2026-11-26, "let the santa players just wack away") it is a small fine and a line on the HUD (index.html), and
    // he carries on. clearWrongKill hands index.html the man once and forgets him.
    function clearWrongKill() { const g = wrongKill; wrongKill = null; return g; }
    function killGuard(g) {
      if (!Stealth.kill(g)) return;
      if (g.list !== 'confirmed') sfx.stamp && sfx.stamp();
      if (combat.countKill) { combat.countKill(g); return; }   // playtest 5: one tally for every death (combat.js); onWrongKill sets wrongKill
      combat.stats.kills++;
      if (g.list !== 'confirmed') { combat.stats.wrongKills++; wrongKill = g; }
      else combat.stats.score += 100;
    }

    function update(dt, paused, health = 100) {
      curHealth = Number.isFinite(health) ? health : 100;
      if (mend) {   // playtest 7: did the heal land? (healSanta, above)
        if (curHealth >= mend.to || curHealth <= mend.from || curHealth <= 0 || --mend.tries < 0) mend = null;
        else { pushHeal(mend.to - curHealth); mend.from = curHealth; curHealth = mend.to; }   // short: the rest, again
      }
      healFlash = Math.max(0, healFlash - dt);
      sayBarks(dt);
      blocked = paused || !!reading;
      if (Elfcom.active || Elfcom.live) { lastCallAt = time; if (quip && !quip.keep) quip = null; }   // playtest 8: no bubble over Santa next to a call
      if (dropOn()) graceFrom = playTime;
      if (tip && (tip.t -= dt) <= 0) tip = null;
      time += dt;
      shake = Math.max(0, shake - dt);
      punch = Math.max(0, punch - dt);
      for (const p of popups) { p.t -= dt; }
      for (const s of sparks) { s.t -= dt; s.x += s.vx * dt; s.y += s.vy * dt; s.h += s.vh * dt; s.vh -= 9 * dt; }
      for (let i = blasts.length - 1; i >= 0; i--) if ((blasts[i].t -= dt) <= 0) blasts.splice(i, 1);
      for (const list of [popups, sparks]) for (let i = list.length - 1; i >= 0; i--) if (list[i].t <= 0) list.splice(i, 1);
      if (banner && (banner.t -= dt) <= 0) banner = null;
      if (quip && (quip.t -= dt) <= 0) quip = null;
      if (paused) return;
      playTime += dt;
      const cur = (def.objectives || []).find(o => !objectiveDone(o)) || null;
      if (cur !== objNow) { objNow = cur; objSince = playTime; }
      if (cur && cur.sets === 'mast_cut' && !mastHinted && cur.x != null &&
          Math.hypot(player.x - cur.x - .5, player.y - cur.y - .5) < 6) { mastHinted = true; Elfcom.event('trigger', 't_mast_hint'); }
      updateRoom();
      if (guide && ((guide.t -= dt) <= 0 || getMode() !== 'sneak' || !dark(player.x, player.y) ||
          Math.hypot(guide.x - player.x, guide.y - player.y) < GUIDE_DONE)) guide = null;
      if (grace > 0) {
        grace = Math.max(0, grace - dt);
        for (const g of Stealth.guards) if (g.state === 'patrol' || g.state === 'returning' || g.state === 'suspicious') g.suspicion = 0;
      }
      Stealth.safe = !!room || grace > 0;   // task 178: no exposure and no gunfire in the shed's puzzle rooms or the respawn grace
      if (room && Stealth.events.includes('spot')) { caughtInRoom(); return; }
      if (Stealth.events.includes('spot')) { Elfcom.event('spotted'); quipFor('spotted'); }
      else if (Stealth.events.includes('allclear')) quipFor('clear');
      else if (Stealth.events.includes('huh') && player.inBox) quipFor('box');   // whispered from inside
      if (Stealth.events.includes('boxbump')) {   // playtest 5: a guard walked into the gift box (stealth.js bumpBox)
        for (const g of Stealth.guards) if (g.boxBumped) {
          g.boxBumped = false;
          popup(g, g.type === 'dog' ? 'SNIFF... SNIFF?!' : 'WHAT THE—?!', '#ffd76a'); addShake('jab');   // playtest 7: dogs bump the box too (stealth.js)
          sfx.thunk && sfx.thunk();   // his shins on the cardboard
        }
        quipFor('box');
      }
      if (Stealth.events.includes('bag')) {   // the sack just cinched shut (sack.js)
        // (playtest 8: no BAGGED n/3 banner: the sack's count, bottom left, already says it)
        quipFor('takedown');
      }
      updateLights(dt);
      for (const f of fuses.filter(q => (q.t -= dt) <= 0)) blowBarrel(f.x, f.y);
      fuses = fuses.filter(q => q.t > 0);
      // splashy footsteps on puddles
      splashTimer -= dt;
      const here = opts.world3d && opts.world3d.level.tileAt(Math.floor(player.x), Math.floor(player.y));
      if (here && here.puddle && player.moving && !player.inBox && splashTimer <= 0) {
        splashTimer = player.running ? PUDDLE_STEP_RUN : PUDDLE_STEP;
        sfx.puddle && sfx.puddle();
        Stealth.noise(player.x, player.y, PUDDLE_NOISE, world, true);
      }
      updateQuips(health);
      player.bells = Math.max(0, Math.min(1, player.bells + (player.running ? BELL_FILL : -BELL_DRAIN) * dt));
      bellTimer -= dt;
      if (player.running && bellTimer <= 0) {
        bellTimer = BELL_RING_EVERY;
        sfx.jingle(player.bells);
        Stealth.noise(player.x, player.y, BELL_MIN + (BELL_MAX - BELL_MIN) * player.bells, world, true);
      }
      // Task 236, recorded sounds only (no noise, no gameplay): Santa's footsteps,
      // and off each guard's change of state the dog's growl / bark and a body hitting the floor.
      stepTimer -= dt;
      if (player.moving && !player.inBox && stepTimer <= 0) {
        const sneaking = !player.running && (!!player.crouch || !!player.wall);
        stepTimer = player.running ? FOOT_STEP_RUN : sneaking ? FOOT_STEP_SNEAK : FOOT_STEP;
        sfx.step && sfx.step(player.running, sneaking);
      }
      for (const g of Stealth.guards) {
        const was = sfxSeen.get(g);
        if (was === g.state) continue;
        sfxSeen.set(g, g.state);
        if (was === undefined) continue;
        if (g.state === 'ko') { sfx.bodyfall && sfx.bodyfall(); }
        else if (g.type === 'dog' && g.state === 'suspicious') { sfx.growl && sfx.growl(); }
        else if (g.type === 'dog' && g.state === 'chase') { sfx.bark && sfx.bark(); }
      }
      hint = grabHint();
      teach();
    }

    // Shake: nudge the camera for this render only. A sack hit also punches it in (task 134).
    const nudge = new THREE.Vector3();
    function shakeCamera(camera) {
      if (punch > 0 && camera.isOrthographicCamera) {
        unzoom = camera.zoom; camera.zoom *= 1 + punchAmp * (punch / punchDur) ** 2; camera.updateProjectionMatrix();
      }
      if (shake <= 0) { nudge.set(0, 0, 0); return; }
      const a = shakeAmp * (shake / shakeDur);
      nudge.set((Math.random() * 2 - 1) * a, 0, (Math.random() * 2 - 1) * a);
      camera.position.add(nudge);
      camera.updateMatrixWorld();
    }
    function unshakeCamera(camera) {
      camera.position.sub(nudge); nudge.set(0, 0, 0);
      if (unzoom) { camera.zoom = unzoom; camera.updateProjectionMatrix(); unzoom = 0; }
    }

    // The ring follows whoever F would grab.
    function updateRing() {
      const g = combat.held || combat.dragging ? null : grabbable()[0];
      ring.visible = !!g && getMode() === 'sneak';
      if (!g) return;
      const p = .5 + .5 * Math.sin(time * 10);
      ring.position.set(g.x, .03, g.y);
      ring.scale.setScalar(1 + .15 * p);
      ring.material.opacity = .55 + .4 * p;
    }

    const v = new THREE.Vector3();
    function project(camera, x, h, y, w, hgt) {
      v.set(x, h, y).project(camera);
      return {x: (v.x + 1) / 2 * w, y: (1 - v.y) / 2 * hgt, front: camera.isOrthographicCamera || v.z < 1};
    }

    // The overlay: prompts, popups, sparks, choke meter, marker, bells.
    function draw(ctx, w, h, camera, hidden) {
      sackBox = null; promptShown = ''; mapSeen = undefined; cuesShown = [];   // each is this frame's, or nothing
      if (reading) { drawCard(ctx, w, h); return; }
      if (hidden) return;
      const fs = Math.max(12, Math.floor(h / 28));
      const mode = getMode();
      ctx.save();
      ctx.textAlign = 'center';
      // Centred text with its shadow. Wider than the room it has, it breaks into two lines (splitTwo). In the top half the
      // room stops short of the minimap (a DOM box over this canvas: text under it is lost); if that leaves too little
      // round the middle, the text is centred in the room that's left. opts: maxW, the widest a line may be; anchor,
      // 'bottom' (a second line goes above y: the last line stays on it) or the lines sit round y; pill, a backing colour.
      const centerText = (text, y, size, color, alpha = 1, opts = {}) => {
        const px = Math.floor(fs * size), lh = px * 1.18;
        ctx.font = `bold ${px}px monospace`;
        const full = ctx.measureText(text).width;
        let left = fs * 1.5, right = w - fs * 1.5;
        const map = y < h / 2 ? mapBox(ctx, w, h) : null;
        if (map && map.y < y + lh && map.y + map.h > y - lh * 2) {
          if (map.x + map.w / 2 > w / 2) right = Math.min(right, map.x - fs * .5); else left = Math.max(left, map.x + map.w + fs * .5);
        }
        let cx = w / 2, maxW = 2 * Math.min(cx - left, right - cx);
        if (maxW < Math.min(full, fs * 16)) { cx = (left + right) / 2; maxW = right - left; }
        if (opts.maxW) maxW = Math.min(maxW, opts.maxW);
        const lines = full <= maxW ? [text] : splitTwo(ctx, text, maxW), n = lines.length;
        const y0 = y - (n - 1) * lh * (opts.anchor === 'bottom' ? 1 : .5);
        ctx.globalAlpha = alpha;
        if (opts.pill) {
          const tw = Math.min(maxW, Math.max(...lines.map(t => ctx.measureText(t).width))) + px * 1.3;
          ctx.fillStyle = opts.pill; ctx.fillRect(cx - tw / 2, y0 - px * 1.1, tw, (n - 1) * lh + px * 1.55);
        }
        lines.forEach((t, i) => {
          ctx.fillStyle = '#000'; ctx.fillText(t, cx + 1, y0 + i * lh + 2, maxW);
          ctx.fillStyle = color; ctx.fillText(t, cx, y0 + i * lh, maxW);
        });
        ctx.globalAlpha = 1;
      };
      // The centre prompt: what a key does right now (promptShown keeps its words).
      const prompt = (text, ...at) => { promptShown = promptShown ? promptShown + '\n' + text : text; centerText(text, ...at); };
      const pulse = .8 + .2 * Math.sin(time * 10);
      const by = h * .7;
      const held = combat.held;
      if (mode === 'sneak') {
        const full = combat.sackLoad >= Stealth.SACK_SIZE;
        if (held && !combat.choking) {
          const slip = Stealth.HOLD_MAX - (held.held || 0) < 2;   // he's about to get loose: the cue goes orange
          prompt(cue('melee', slip ? 'CHOKE!' : 'CHOKE'), by - fs * 1.2, 1.1, slip ? '#f93' : '#8ef', pulse);
          prompt(cue('grab', 'THROW'), by, .75, '#ccc');
        } else if (player.bagging) {
          prompt('BAGGING…', by, .85, '#8ef');
        } else if (combat.swing) {
          // mid-swing: no prompt
        } else if (combat.dragging) {
          prompt(full ? cue('grab', 'DROP') + ' · SACK FULL' : bagThreat() ? cue('grab', 'DROP') : cue('grab', 'DROP') + ' · ' + cue('bag', 'BAG'), by, .85, '#8ef');
        } else if (!held && combat.loaded && combat.inArc(combat.slam.reach, combat.slam.arc).length) {
          prompt(cue('grab', 'SLAM'), by, 1.1, '#ffd060', pulse);
        } else if (!held && grabbable().length) {
          prompt(cue('grab', 'SWING'), by, 1.1, '#8ef', pulse);
        } else if (sackCanBagPrompt()) {
          prompt(cue('bag', 'BAG'), by, 1.1, '#8ef', pulse);
        } else if (!held && !player.inBox && moves.can('grab') && Stealth.guards.some(g => Stealth.canDrag(g, player) && (g.state !== 'dead' || !!g.shivBody))) {
          prompt(full ? cue('grab', 'DRAG') + ' · SACK FULL' : bagThreat() ? cue('grab', 'DRAG') : cue('grab', 'DRAG') + ' · ' + cue('bag', 'BAG'), by, .9, '#8ef');
        } else if (!held && hint) {
          prompt(hint, by, .8, '#9ab');
        }
      }
      if (mode === 'sneak' && !player.bagging && !held) drawCues(ctx, w, h, fs, centerText);
      if (healFlash > 0) {   // a cookie eaten: a green wash in from the edges
        const a = .38 * healFlash / HEAL_FLASH, g = ctx.createRadialGradient(w / 2, h / 2, h * .25, w / 2, h / 2, h * .8);
        g.addColorStop(0, 'rgba(80,255,130,0)'); g.addColorStop(1, `rgba(80,255,130,${a})`);
        ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      }
      if (held && combat.choking) {
        const k = Math.min(1, (held.choke || 0) / Stealth.CHOKE_TIME);
        const p = project(camera, held.x, .9, held.y, w, h);
        ctx.strokeStyle = '#8ef'; ctx.lineWidth = Math.max(2, fs * .25);
        ctx.beginPath(); ctx.arc(p.x, p.y, fs * 1.4, -Math.PI / 2, -Math.PI / 2 + k * Math.PI * 2); ctx.stroke();
      }
      for (const b of blasts) {   // barrel fireballs
        const p = project(camera, b.x, .7, b.y, w, h), k = b.t / .55, r = fs * (2.2 + (1 - k) * 2.5);
        const grd = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
        grd.addColorStop(0, `rgba(255,240,180,${k})`); grd.addColorStop(.45, `rgba(255,140,40,${k * .8})`); grd.addColorStop(1, 'rgba(120,30,10,0)');
        ctx.fillStyle = grd; ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
      }
      for (const s of sparks) {
        const p = project(camera, s.x, s.h, s.y, w, h);
        ctx.globalAlpha = Math.min(1, s.t * 4);
        ctx.fillStyle = s.color || '#8ef'; ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
      }
      ctx.globalAlpha = 1;
      for (const q of popups) {
        const p = project(camera, q.x, 1.9 + ((q.life || .9) - q.t) * .8, q.y, w, h);
        ctx.font = `bold ${Math.floor(fs * .9)}px monospace`;
        ctx.globalAlpha = Math.min(1, q.t * 3);
        ctx.fillStyle = '#000'; ctx.fillText(q.text, p.x + 1, p.y + 2);
        ctx.fillStyle = q.color; ctx.fillText(q.text, p.x, p.y);
      }
      ctx.globalAlpha = 1;
      ctx.font = `${Math.floor(fs * .75)}px monospace`;
      for (const sp of speech) {   // guard barks. Playtest 8: a bagged guard is heard (WE.sackVoice), never drawn
        if (mode !== 'sneak' && !sp.g.boss) continue;
        if (sp.g.bagged || sp.g.offstage) continue;   // (offstage: taken off the stage with a line half said; it does not hang over bare deck)
        const p = project(camera, sp.g.x, 2.1, sp.g.y, w, h), text = sp.text;
        const tw = Math.min(w - fs, ctx.measureText(text).width + fs);
        // Behind the camera, or wholly off screen: not drawn (as before). Partly on it: brought on, and off the minimap.
        if (!p.front || p.x + tw / 2 < 0 || p.x - tw / 2 > w || p.y + fs * .3 < 0 || p.y - fs > h) continue;
        const at = clearOfMap(ctx, p.x, p.y, tw / 2, fs, fs * .3, w, h, fs);
        ctx.globalAlpha = Math.min(1, sp.t * 3);
        ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(at.x - tw / 2, at.y - fs, tw, fs * 1.3);
        ctx.fillStyle = '#ffe9b0'; ctx.fillText(text, at.x, at.y, tw - fs * .5);
        ctx.globalAlpha = 1;
      }
      // First person: no Santa to float it over. On a dark pill at 70% down, a second line going up from there, so it
      // stays off fps.js's status bar and the key strip over it (it sat on the strip at 82%).
      if (quip && mode === 'finale') centerText(quip.text, h * .7, .8, '#fff', Math.min(1, quip.t * 3), {maxW: w - fs * 4, pill: 'rgba(0,0,0,.72)', anchor: 'bottom'});
      if (tip) {   // what the held guard gave up
        ctx.font = `${Math.floor(fs * .85)}px monospace`;
        const tw = Math.min(w - fs * 2, ctx.measureText(tip.text).width + fs * 1.5);
        ctx.globalAlpha = Math.min(1, tip.t * 2);
        ctx.fillStyle = 'rgba(0,0,0,.75)'; ctx.fillRect((w - tw) / 2, h * .76, tw, fs * 1.6);
        ctx.fillStyle = '#fff'; ctx.fillText(tip.text, w / 2, h * .76 + fs * 1.1, w - fs * 3);
        ctx.globalAlpha = 1;
      }
      if (quip && mode === 'sneak') {
        const p = project(camera, player.x, 2.3, player.y, w, h);
        ctx.font = `${Math.floor(fs * .8)}px monospace`;
        const tw = Math.min(w - fs, ctx.measureText(quip.text).width + fs);
        const at = clearOfMap(ctx, p.x, p.y, tw / 2, fs, fs * .4, w, h, fs);   // on screen, and off the minimap
        ctx.globalAlpha = Math.min(1, quip.t * 3);
        ctx.fillStyle = 'rgba(0,0,0,.65)'; ctx.fillRect(at.x - tw / 2, at.y - fs, tw, fs * 1.4);
        ctx.fillStyle = '#fff'; ctx.fillText(quip.text, at.x, at.y, tw - fs * .5);
        ctx.globalAlpha = 1;
      }
      // The banner: a line lower than it was (34% down), clear of the health bar's portrait and, at a small window, of most
      // of the minimap; a second line goes up from there, so it never comes down onto the page's centred notice (36%).
      if (banner) centerText(banner.text, h * .34, 1.2, banner.color, Math.min(1, banner.t * 3), {anchor: 'bottom'});
      if (mode === 'sneak') {
        if (lightsOff > 0) centerText('FLOODLIGHTS DOWN ' + Math.ceil(lightsOff), h * .1, .9, '#8ef');
        else if (player.lit) centerText("YOU'RE LIT!", h * .1, 1, '#ffd76a', pulse);
        else if (floods.some(f => f.catching && f.hold > 0)) centerText('!', h * .1, 1.3, '#ffd76a', pulse);
        if (nearBreaker()) centerText(breaker.cool > 0 ? 'RECHARGING ' + Math.ceil(breaker.cool) : cue('act', 'BREAKER'),
          h * .62, .85, breaker.cool > 0 ? '#f93' : '#8ef');
      }
      const holdObj = opts.levelController && opts.levelController.holding;
      if (holdObj && mode === 'sneak') {   // task 156: the hold objective (the mast), big and centred with its bar
        centerText(k('HOLD SPACE', 'HOLD A'), h * .7, 1.1, '#ffe08a', .8 + .2 * Math.sin(time * 6));   // what it does is the objective line's (index.html)
        const bw = w * .3, bh = fs * .55, bx = (w - bw) / 2, by = h * .7 + fs * .7;
        ctx.fillStyle = 'rgba(0,0,0,.65)'; ctx.fillRect(bx - 3, by - 3, bw + 6, bh + 6);
        ctx.fillStyle = '#ffcc33'; ctx.fillRect(bx, by, bw * holdObj.p, bh);
      }
      const m = marker();
      if (m) drawMarker(ctx, project(camera, m.x, 1.6, m.y, w, h), w, h, fs);
      if (guide && mode === 'sneak') drawMarker(ctx, project(camera, guide.x, 2.5, guide.y, w, h), w, h, fs, GUIDE_COLOR, GUIDE_TEXT, Math.min(1, guide.t));
      if (mode === 'sneak' && (player.bells > .02 || player.running)) {   // the bell meter, bottom centre
        const bw = w * .16, bh = fs * .35, bx = (w - bw) / 2, bty = h - fs * 1.6;
        ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(bx, bty, bw, bh);
        ctx.fillStyle = player.bells > .66 ? '#f33' : player.bells > .33 ? '#fd3' : '#6e8';
        ctx.fillRect(bx, bty, bw * player.bells, bh);
        ctx.font = `bold ${Math.floor(fs * .65)}px monospace`;
        ctx.fillStyle = '#e9dcc2'; ctx.fillText('BELLS', w / 2, bty - fs * .3);
      }
      if (mode === 'sneak' && combat.sackLoad > 0) {   // task 131: the sack, bottom left: who's in it, and slams left once loaded
        // Three lines up from the bottom: over the page's objective line (#objective, bottom left; it sat on it at 1.4).
        const x0 = fs, y0 = h - fs * 3;
        ctx.textAlign = 'left'; ctx.font = `bold ${Math.floor(fs * .7)}px monospace`;
        const label = combat.loaded ? cue('grab', 'SLAM') : 'SACK ' + combat.sackLoad + '/' + Stealth.SACK_SIZE;
        ctx.fillStyle = combat.loaded ? '#ffd060' : '#e9dcc2';
        ctx.fillText(label, x0, y0 - fs * .5);
        const n = combat.loaded ? combat.slam.hits : Stealth.SACK_SIZE, on = combat.loaded ? combat.slamHits : combat.sackLoad;
        for (let i = 0; i < n; i++) {
          ctx.fillStyle = i < on ? (combat.loaded ? '#ffb040' : '#c9a36a') : 'rgba(255,255,255,.18)';
          ctx.fillRect(x0 + i * fs * .75, y0, fs * .55, fs * .55);
        }
        sackBox = {x: x0 - fs * .2, y: y0 - fs * 1.3, w: Math.max(ctx.measureText(label).width, n * fs * .75) + fs * .4, h: fs * 2};
        ctx.textAlign = 'center';
      }
      ctx.restore();
    }

    // Playtest 5: the cues for what he carries, one pill a line going up from 86% down (under the centre prompt and the
    // tip, over the bell meter), so a button is never something to remember mid-fight:
    //   the cookie, once he is down to LOW_HP: X / D-LEFT EAT COOKIE (+25 HP), or DOG BAIT while a dog is about;
    //   the present grenade, while an alert has it armed: E / RB PRESENT GRENADE ×n;
    //   the Jump Slam, on the run with a man on his feet close in front and the slam ready: A / B JUMP SLAM.
    // cues (the words, for headless checks) is this frame's.
    let cuesShown = [];
    function drawCues(ctx, w, h, fs, centerText) {
      const lines = [], pulse = .75 + .25 * Math.sin(time * 9);
      const cookies = combat.ammo.cookie || 0, act = cookies > 0 && combat.cookieAction ? combat.cookieAction() : null;
      if (cookies > 0 && curHealth > 0 && curHealth <= LOW_HP && act) {
        if (act === 'eat') lines.push([k('[X]', 'D-LEFT') + ' EAT COOKIE (+' + ((combat.COOKIE && combat.COOKIE.heal) || 25) + ' HP) ×' + cookies, '#6eff8e', 1, pulse]);
        else if (moves.can('cookie')) lines.push([k('[X]', 'D-LEFT') + ' COOKIE · DOG BAIT (DOG CLOSE)', '#ffcf6a', .8, 1]);
      }
      if (Stealth.phase === 'alert' && (combat.ammo.present || 0) > 0 && !player.inBox)
        lines.push([k('[E]', 'RB') + ' PRESENT GRENADE ×' + combat.ammo.present, '#ff8a7a', .85, 1]);
      if (!player.inBox && player.running && combat.stompReady && moves.can('fight') &&
          Stealth.guards.some(g => !Stealth.isDown(g) && !g.dormant && !g.offstage && !g.bagged && g.state !== 'held' &&
            Math.hypot(g.x - player.x, g.y - player.y) <= SLAM_NEAR && offAim(g) <= Math.PI / 3))
        lines.push([k('[A]', 'B') + ' JUMP SLAM!', '#aeeeff', .85, pulse]);
      cuesShown = lines.map(l => l[0]);
      lines.forEach(([text, color, size, alpha], i) => centerText(text, h * .76 - i * fs * 1.35, size, color, alpha, {pill: 'rgba(0,0,0,.62)'}));
    }

    // Gold chevron over the objective, or on the screen's edge pointing at it. Task 189: the save
    // chimney's is ember-coloured with its name beside it (fades out over its last second).
    function drawMarker(ctx, p, w, h, fs, color = OBJ_HINT_COLOR, label = '', fade = 1) {
      const pad = fs * (label ? 2.6 : 1.5), bob = Math.sin(time * 4) * fs * .3;
      const inside = p.front && p.x > pad && p.x < w - pad && p.y > pad && p.y < h - pad;
      let px = p.x, py = p.y + bob, a = Math.PI / 2;
      if (!inside) {
        const cx = w / 2, cy = h / 2;
        a = Math.atan2(p.y - cy, p.x - cx);
        if (!p.front) a += Math.PI;
        const k = Math.min((w / 2 - pad) / Math.abs(Math.cos(a) || 1e-6), (h / 2 - pad) / Math.abs(Math.sin(a) || 1e-6));
        px = cx + Math.cos(a) * (k + bob); py = cy + Math.sin(a) * (k + bob);
      }
      const r = fs * .8;
      // Under the minimap it can't be seen: it goes beside the map (or under it) and points at the place from there.
      const off = clearOfMap(ctx, px, py, r, r, r, w, h, fs, false);
      if (off.x !== px || off.y !== py) { px = off.x; py = off.y; if (p.front) a = Math.atan2(p.y - py, p.x - px); }
      ctx.save();
      ctx.translate(px, py); ctx.rotate(a);
      ctx.globalAlpha = (.75 + .25 * Math.sin(time * 6)) * fade;
      ctx.fillStyle = color; ctx.strokeStyle = '#000'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(r, 0); ctx.lineTo(-r * .6, -r * .8); ctx.lineTo(-r * .2, 0); ctx.lineTo(-r * .6, r * .8);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.restore();
      if (label) {   // its name, on the side of the arrow away from where it points, kept on screen
        ctx.save();
        ctx.font = `bold ${Math.floor(fs * .7)}px monospace`; ctx.textAlign = 'center'; ctx.globalAlpha = fade;
        const half = ctx.measureText(label).width / 2 + 4;
        const {x: lx, y: ly} = clearOfMap(ctx, px - Math.cos(a) * fs * 1.9, py - Math.sin(a) * fs * 1.9 + fs * .25, half, fs * .7, fs * .25, w, h, fs);
        ctx.fillStyle = '#000'; ctx.fillText(label, lx + 1, ly + 2);
        ctx.fillStyle = color; ctx.fillText(label, lx, ly);
        ctx.restore();
      }
    }

    // The Evidence card, on top of everything (drawn by draw() last).
    function drawCard(ctx, w, h) {
      const fs = Math.max(12, Math.floor(h / 28));
      const type = CARD[reading.type] || CARD.email;
      const written = typeof Dialogue !== 'undefined' && Dialogue.artifacts && Dialogue.artifacts[reading.id];
      const title = (written && written.title) || type.name;
      const lines = reading.redacted ? [] : (written && written.lines) || ['[ CONTENT TBD ]', '', 'slot: ' + reading.id];
      ctx.save();
      ctx.fillStyle = 'rgba(0,0,0,.7)'; ctx.fillRect(0, 0, w, h);
      const cw = Math.min(w * .6, fs * 26), ch = h * .62, x = (w - cw) / 2, y = (h - ch) / 2;
      ctx.translate(x + cw / 2, y + ch / 2); ctx.rotate(-.02);
      ctx.fillStyle = type.edge; ctx.fillRect(-cw / 2 - 6, -ch / 2 - 6, cw + 12, ch + 12);
      ctx.fillStyle = type.paper; ctx.fillRect(-cw / 2, -ch / 2, cw, ch);
      ctx.fillStyle = type.ink; ctx.textAlign = 'left'; ctx.textBaseline = 'top';
      ctx.font = `bold ${Math.floor(fs * 1.2)}px monospace`; ctx.fillText(title, -cw / 2 + fs, -ch / 2 + fs, cw - fs * 2);
      ctx.font = `${Math.floor(fs * .9)}px monospace`;
      lines.forEach((t, i) => ctx.fillText(t, -cw / 2 + fs, -ch / 2 + fs * (3.2 + i * 1.3), cw - fs * 2));
      // task 160 (redacted.js): a black bar over every printed line, nothing readable
      if (reading.redacted) {
        const bars = reading.bars || [], step = Math.min(1.3, (ch / fs - 4.4) / Math.max(1, bars.length));   // fit the card
        bars.forEach((k, i) => { if (k) ctx.fillRect(-cw / 2 + fs, -ch / 2 + fs * (3.2 + i * step), (cw - fs * 2) * k, fs * step * .8); });
      }
      ctx.restore();
      if (reading.redacted) {
        ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.fillStyle = '#ddd';
        ctx.font = `${Math.floor(fs * .8)}px monospace`; ctx.fillText(cue('act', 'CLOSE'), w / 2, y + ch + fs);
        ctx.restore(); return;
      }
      const all = (def.artifacts || []).filter(a => !a.redacted && a.id !== 'yacht_hostess_scarf'), found = all.filter(a => flags.has('evidence:' + a.id) || (opts.levelController &&
        opts.levelController.evidence.get(a.id) && !opts.levelController.evidence.get(a.id).visible)).length;
      ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.fillStyle = '#ddd';
      ctx.font = `${Math.floor(fs * .8)}px monospace`;
      ctx.fillText('EVIDENCE ' + found + '/' + all.length + ' · ' + cue('act', 'CLOSE'), w / 2, y + ch + fs);
      ctx.restore();
    }

    return {hooks, impact, update, scale, slow, respawn, onFlag, key, lockedDoor, closeCard() { reading = null; }, quip: quipFor,   // task 178: he died with a card open
      heal: healSanta, healTo, hearthWarmth, get firstShot() { return {fired: shotFired, pending: !!shot}; },   // playtest 7 (and for headless checks)
       prepareRender: updateRing, draw, shakeCamera, unshakeCamera, grabHint, cue, KEY,
      get speech() { return speech.map(sp => ({guard: sp.g.id, text: sp.text})); },   // the guards' lines on screen now, for headless checks
      get reading() { return reading; },
      get sackBox() { return sackBox; },   // the sack's count as drawn this frame (canvas px), or null: index.html's liveAvoid
      get sackCanBagPrompt() { return sackCanBagPrompt(); }, get bagThreat() { return bagThreat(); },   // the BAG HIM prompt, shared with index.html's objective line
      get prompt() { return promptShown; },   // the centre prompt's words as drawn this frame, for headless checks
      get cues() { return cuesShown; },       // playtest 5: the cookie / present grenade / Jump Slam cues drawn this frame
      minimapBox, k,
      floods, get lightsOff() { return lightsOff; }, FLOOD_HALF, FLICKER_WARN,
      get wrongKill() { return wrongKill; }, clearWrongKill, say, killGuard, labelOf,
      get room() { return room; }, get grace() { return grace; }, get marker() { return marker(); }, get objective() { return objNow; },
      get guide() { return guide; }, GUIDE_TIME,   // task 189: the arrow to the nearest save chimney after a rebirth in the dark
      get target() { return objNow ? objectiveTarget(objNow) : null; },   // where the marker would point, in any mode (self-test)
      trailRescue, trailAfter, trailShow, get stuckFor() { return stuckFor; },
      forceStuck() { stuckFor = trailAfter; },   // self-test: as if trailAfter s went by without getting closer
      get hitStop() { return hitStop; }, get slowMo() { return slowMo; }};
  }
  return {create};
}());
