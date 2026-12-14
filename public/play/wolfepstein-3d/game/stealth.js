// stealth.js — guard AI: patrols, vision, hearing and the alert phases.
//
// The engine calls Stealth.init(level) once per floor, then
// Stealth.update(dt, world) every frame, where world is:
//   player              { x, y, running, moving, inBox }
//   lineOfSight(x0, y0, x1, y1) -> bool
//   passDoor(tx, ty)    opens a closed door; returns true once it's open
//   presents            [{ x, y }] gifts lying on the floor
//   pickUp(present, g)  a greedy guard reached a present
//   hurtPlayer(damage, cause, g)  a guard's shot landed
//   shoot(g, round)     optional (task 178): fly a real bullet; with it (and world.guns
//                       not false) armed guards aim and fire bursts instead of rolling dice
//   meleeHit(damage, g) a punch or bite reached Santa (the engine checks his block)
//   boxFound(g, how)    a guard kicked ('kick') or lifted ('lift') the box with Santa in it
//   treats              [{ x, y }] cookies thrown for the dogs
//   eatTreat(t)         a dog finished one
// player.lit is true while a floodlight is on him (engine.js); call
// Stealth.spotlight(world) the moment he steps into a beam.
// Takedowns (decision 13): Stealth.grab / choke / interrogate / release; while
// Santa holds a guard, world.player.shield is that guard and nobody shoots.
// Weapons and sounds come in through Stealth.noise, Stealth.kill,
// Stealth.stun, Stealth.damage (fists and boots) and Stealth.parry.
// Stealth.events collects 'huh', 'spot', 'radio', 'alert', 'evasion', 'caution',
// 'allclear', 'box', 'boxkick', 'body', 'shot', 'aim'
// and 'windup' for the
// engine's sound effects; the engine empties it every frame.
// Task 178 also fires window events anyone can listen for (Stealth.emit):
// 'santa:aimed_at', 'guard:aim_broken', 'guard:fire', 'guard:injured', 'guard:down'.
//
// Phases, Metal Gear style:
//   a glimpse or a noise -> "?": the guard stops, turns, then walks over to check
//   suspicion fills -> "!!": he freezes, then radios in -> alert: guards chase
//     (KO him, or get out of sight and hide before the call ends, and only he chases)
//   alert   -> nobody sees Santa for ALERT_LOSE_TIME -> evasion: guards search
//   evasion -> caution: guards go home but see further -> infiltration

(function (root) {
  'use strict';

  const DEG = Math.PI / 180;

  // Per guard type: how far and how wide it sees, walking and chasing speed.
  const VISION = {
    guard:   { range: 7, halfAngle: 35 * DEG, speed: 1.1, chase: 2.4 },
    officer: { range: 8, halfAngle: 40 * DEG, speed: 1.1, chase: 2.4 },
    dog:     { range: 3, halfAngle: 60 * DEG, speed: 1.8, chase: 3.4 },   // short sight, long ears (below)
    dockhand: { range: 6, halfAngle: 35 * DEG, speed: 1.2, chase: 2.6 },
    steward: { range: 3, halfAngle: 35 * DEG, speed: 1.2, chase: 2.6 },   // task 219: the short cone (yacht_pier.level.json: cone 3); the rest is the dock worker's
  };
  // Yacht stewards (task 219; LEVEL_DESIGN.md: "short cone, wanders"). levels.js places them as type
  // 'dockhand' with a steward_ id, so a steward is told by his id (or a type of 'steward'); g.kind says
  // which, g.type stays what the level gave him (fists, health, sprite and name all go by type).
  // He keeps to his route but wanders it: at each waypoint he dawdles STEWARD_PAUSE seconds (somewhere
  // between the two, by chance), looking STEWARD_GLANCE radians either way at STEWARD_GLANCE_RATE, and
  // STEWARD_TURN_BACK of the time he then heads back the way he came instead of on round.
  const isSteward = (g) => g.type === 'steward' || /^steward/i.test(g.id || '');
  const STEWARD_PAUSE = [1.5, 4];
  const STEWARD_GLANCE = 0.9;
  const STEWARD_GLANCE_RATE = 1.6;
  const STEWARD_TURN_BACK = 0.3;

  // Hit points, for fists and boots. The cane and presents ignore these.
  const HEALTH = { guard: 80, officer: 100, dog: 40, dockhand: 60, steward: 60 };
  const STAGGER = 0.35, SHOVE_STAGGER = 0.6, PARRY_STAGGER = 1.2;
  // How a hit reads (task 60; the engine draws it from these timers).
  // FLINCH: recoil away from the blow. KNOCKBACK_TIME: a shove slides over
  // this long instead of snapping. KO_SPIN_TIME: spin and drop when downed.
  const FLINCH_TIME = 0.15, FLINCH_BOSS = 0.3;
  const KNOCKBACK_TIME = 0.18;
  const KO_SPIN_TIME = 0.45;
  const HIT_FLASH = 0.02;   // a hit turns him pure white for about a frame (held through the hit-stop)
  const ALARM_DELAY = 1.2;      // seconds a hit guard takes to raise the alarm

  // How each type fights during an alert. Types with no entry (staff) don't
  // attack: they stay put and keep the alarm going.
  const ATTACKS = {
    guard:   { range: 6,   damage: [8, 14],  every: 1.1, aim: 0.85 },
    officer: { range: 7,   damage: [10, 16], every: 1.0, aim: 0.9 },
    dog:     { range: 1.1, damage: [6, 10],  every: 0.9, melee: true, windup: 0.25 },
    dockhand: { range: 1.2, damage: [8, 12], every: 1.5, melee: true, windup: 0.45 },
    steward: { range: 1.2, damage: [8, 12], every: 1.5, melee: true, windup: 0.45 },   // as the dock worker (only for a level that types him 'steward')
  };
  const AIM_FALLOFF = 0.07;     // per tile of distance, for shooters
  const RUNNING_DODGE = 0.75;   // a running Santa is harder to hit

  const TURN_RATE = 3.5;        // radians per second
  const WAYPOINT_PAUSE = 0.8;   // seconds a guard stands at each waypoint

  // Stationary guards look around instead of staring at one spot, which
  // opens timing windows to slip past them. Offsets are from their facing.
  const LOOK_PATTERN = [0, 1.1, 0, -1.1];
  const LOOK_HOLD = 2.2;        // seconds held at each look direction
  const LOOK_TURN_RATE = 1.6;

  const TOUCH_RANGE = 0.9;      // bumping into a guard is seen from any angle
  const BOSS_STUN = 1.5;        // coal only staggers a boss
  const SUSPICION_DECAY = 0.2;  // per second while out of sight
  const RUNNING_FACTOR = 1.6;   // a running Santa is noticed faster
  const CROUCH_FACTOR = 0.5;    // task 235: a Santa crouched after a dodge roll (player.crouch) is noticed at half speed

  const ALERT_LOSE_TIME = 6;    // seconds unseen before alert drops to evasion
  const ALERT_WAVE1_RADIUS = 16, ALERT_WAVE1_MAX = 4, ALERT_WAVE2_RADIUS = 28, ALERT_WAVE2_DELAY = 3.8, ALERT_WAVE3_RADIUS = 42, ALERT_WAVE3_DELAY = 8.0;
  const EVASION_TIME = 12;
  const CAUTION_TIME = 15;
  const WARY_RANGE = 1.3;       // vision range multiplier in evasion and caution
  // Weather (Stealth.weather, from the level): in rain or fog guards see
  // WEATHER_VISION as far. (yacht_pier.level.json: vision_cone_multiplier.)
  const WEATHER_VISION = 0.8;
  const REACT_TIME = 0.8;       // the "!" beat before guards start running
  const REPATH_TIME = 0.4;      // chasers re-plan this often
  const INVESTIGATE_TIME = 3;   // seconds spent looking around a noise

  // The "?" beat. A guard who glimpses Santa (or hears something) stops,
  // says "huh?" and turns to look for HUH_TIME. If Santa's out of sight by
  // then, he walks over to check, looks around for INVESTIGATE_TIME and goes
  // back. If Santa's still in view, suspicion keeps filling.
  const HUH_TIME = 0.8;
  const HUH_REPEAT = 2.5;       // seconds before the same guard says "huh?" again

  // The "!!" beat. Suspicion full: the guard freezes facing Santa for
  // SPOT_FREEZE (the escape window), then radios in for RADIO_TIME. Only when
  // the call ends with Santa still in sight does the floor go to ALERT. KO
  // him first, or be out of his sight when it ends, and he chases alone; a
  // lone chaser who sees Santa again radios again, and gives up after
  // SOLO_GIVE_UP seconds without a sighting.
  const SPOT_FREEZE = 1.0;
  const RADIO_TIME = 1.5;
  const SOLO_GIVE_UP = 4;
  // During EVASION guards are already hunting: a glimpse gets a short "!"
  // (no radio). Still in sight when it ends: back to ALERT.
  const EVASION_SPOT = 0.4;
  // Alarm panels (Stealth.alarms, set by engine.js from the level): a guard
  // inside a panel's zone runs to it after his "!!" instead of radioing,
  // and presses it for ALARM_PRESS. Only then: ALERT. KO him on the way and
  // nobody else hears a thing.
  const ALARM_PRESS = 0.6;

  // Grab from behind. Santa can grab a guard within GRAB_RANGE who isn't
  // onto him and is facing more than GRAB_BEHIND away from him. Held, the
  // guard is a human shield (no one fires at Santa); CHOKE_TIME of choking
  // puts him to sleep, silently; after HOLD_MAX he breaks free, "!!".
  const GRAB_RANGE = 1.35;        // task 105: was 1.1, and 100 deg; the first grabs were too fiddly
  const GRAB_BEHIND = 85 * DEG;    // side-on counts; only his front ~170 deg is off limits
  const CHOKE_TIME = 1.0;   // the choke takedown (engine.js plays it as a ~1 s animation)
  const HOLD_MAX = 6;
  // Barks (dialogue.js barks[kind][voice]): Stealth.barks collects { g, kind }
  // for the engine to say. BARK_COOLDOWN per guard keeps the chatter down;
  // the takedown barks always get through.
  const BARK_COOLDOWN = 4;
  const ALWAYS_BARK = new Set(['grabbed', 'choked', 'sacked', 'hooked', 'waking']);
  // Bodies: Santa can drag a downed guard within DRAG_RANGE. A body any
  // guard can see gets found (CAUTION); one hidden behind cover doesn't.
  const DRAG_RANGE = 1.1;
  // Santa's sack: a downed guard (not a dog, not a boss) bagged is gone for
  // good: never found, never wakes. It holds SACK_SIZE on floor 1.
  const SACK_SIZE = 3;
  // Sleep dust: a cloud of DUST_RADIUS puts every guard in it (in the open)
  // to sleep for DUST_SLEEP, quietly. Candy-cane hook: yank an unaware guard
  // within HOOK_RANGE (in sight) straight into Santa's grip.
  const DUST_RADIUS = 1.6;
  const DUST_SLEEP = 30;
  const HOOK_RANGE = 2.6;
  const ALARM_REACH = 1.0;
  const SEARCH_RADIUS = 4;      // tiles around the last known position

  // The gift box: standing still in it is invisible. Moving draws a "?" and a
  // closer look (below); during ALERT a moving box is just seen, more weakly.
  // (Until playtest 7 officers also checked any box they got close to and dogs
  // smelled Santa through it: see BOX_STILL_* below.)
  const BOX_MOVING_FACTOR = 0.35;
  const OFFICER_BOX_RANGE = 1.6;
  const DOG_SMELL_RANGE = 2.5;
  // Playtest 7 (Jamie, sitting still in the box with a dog beside it: "The dog can see me"). Sitting still in the
  // box is a real hiding place now, from every pair of eyes and every nose. The two things that used to find a box
  // that never moved are off by default:
  //   BOX_STILL_OFFICER_CHECK  an officer gave any carried box within OFFICER_BOX_RANGE a second look and lifted it
  //   BOX_STILL_DOG_SMELL      tiles a dog's nose reaches through the wrapping paper while he sits still
  //                            (it was DOG_SMELL_RANGE). 0 = never. In the open, or with the box moving, the nose is
  //                            as good as ever.
  // What still gives him away: moving the box where someone is looking (BOX_SEEN, and seen outright during ALERT),
  // anyone on his feet or on four paws walking straight into it (BOX_BUMP), the bow box trap, and whatever he does
  // from inside it (combat.js opens the box to strike).
  const BOX_STILL_OFFICER_CHECK = false;
  const BOX_STILL_DOG_SMELL = 0;
  // Floodlights. A lit Santa is seen LIT_RANGE times further off, and the
  // moment a beam catches him every calm guard within LIT_CALL tiles who
  // can see the spot gets a "?" and comes to look.
  const LIT_RANGE = 1.6;
  const LIT_CALL = 9;
  // Rudolph's nose (task 219; DESIGN.md: it "blinds night-vision guards for 3 sec" and is "a giant red
  // 'shoot here' sign"). Stealth.flash(world): a guard within NOSE_RANGE who is looking at Santa (in his
  // cone's angle, in line of sight) sees nothing for NOSE_BLIND s (a bump still finds him); every other
  // calm guard within NOSE_CALL who has line of sight to the flash gets a "?" and comes to look. Dogs go
  // by nose and ears and bosses have their own rules: neither is blinded. NOSE_COOLDOWN is for the caller.
  const NOSE_BLIND = 3;
  const NOSE_RANGE = 5;
  const NOSE_CALL = 9;
  const NOSE_COOLDOWN = 8;

  // Lit too long (task 178). Guards who fight with guns (ARMED; not staff, not
  // dogs, not bosses) shoot a Santa who stays in the light. He's in the light in
  // a floodlight (player.lit) or in an armed guard's torch: that guard's own
  // cone out to TORCH_RANGE x his everyday sight. While he's lit and an armed
  // guard can see him, EXPOSURE fills in EXPOSURE_TIME s (by Stealth.difficulty);
  // lit but unseen it holds; out of the light it drains in EXPOSURE_COOL s.
  // During ALERT, or with exposure full in any phase, the nearest armed guard
  // within GUN_RANGE who can see him stops and aims for AIM_TIME (the tell: a red
  // glint and 'santa:aimed_at'), then fires BURST rounds BURST_GAP apart, and
  // again every BURST_EVERY. Each round is a real bullet (world.shoot) aimed at
  // Santa, led by LEAD of his movement and off by up to BULLET.spread radians.
  // Cover (out of the guard's sight) or leaving the light (exposure under full,
  // outside ALERT) breaks the aim. The first shot is heard: the floor goes to ALERT.
  const ARMED = new Set(['guard', 'officer']);
  const EXPOSURE_TIME = { easy: 4, normal: 2.5, hard: 1.5 };
  const EXPOSURE_COOL = 2;
  const TORCH_RANGE = 1;
  const GUN_RANGE = 9;
  const AIM_TIME = { easy: 1.1, normal: 0.8, hard: 0.55 };
  const BURST = { easy: 2, normal: 3, hard: 4 };
  const BURST_GAP = 0.13;
  const BURST_EVERY = { easy: 1.6, normal: 1.2, hard: 0.9 };
  const LEAD = { easy: 0, normal: 0.5, hard: 0.85 };
  const BULLET = { damage: 12, speed: 15, spread: 0.06, radius: 0.4, range: 13 };   // damage is before the difficulty's own multiplier

  // Guard dogs see only DOG vision range but hear Santa moving: running
  // within DOG_HEARING tiles, walking within DOG_HEAR_WALK (half that through
  // walls), and come to check. A thrown cookie within DOG_TREAT_SMELL wins:
  // the dog trots over and eats for DOG_EAT_TIME, blind to Santa meanwhile.
  const DOG_HEARING = 8;
  const DOG_HEAR_WALK = 3;
  const DOG_TREAT_SMELL = 7;
  const DOG_EAT_TIME = 8;

  const BOX_SEEN = -1;          // visibility(): he's looking at a suspicious box
  // A guard who sees a box move (or an officer who sees one up close) gets a
  // "?" and walks over. Within BOX_CHECK_RANGE he winds up for BOX_CHECK_TIME,
  // then kicks it (or an officer lifts it). Santa inside: out he comes, "!!".
  const BOX_CHECK_RANGE = 1.2;
  // Placed boxes (level data) are scenery: guards don't give them a second
  // look, officers included, while Santa sits still in one (player.fixedBox).
  // Except the bow box, a trap: climb in and the nearest calm guard within
  // BOW_CALL tiles comes over to open it.
  const BOW_CALL = 12;
  const BOX_CHECK_TIME = 0.8;
  // Playtest 5 (Jamie: guards walked right through the gift box like ghosts). A guard on his feet who walks into the
  // box Santa is in (within BOX_BUMP tiles, the box roughly ahead of him: BOX_BUMP_ARC either side of his heading)
  // bumps it: he is stopped at the box's edge, "What the--?!" (the 'boxbump' event; play.js says it), stands and stares
  // for BOX_BUMP_BEAT s, then kicks it (an officer lifts it), as a box check ends. Santa still in it: found. A box parked
  // beside his lane is never touched: BOX_BUMP is the box's half-width and his shoulder, not a tile. The boss goes by
  // his own rules and never bumps. Playtest 7: a dog bumps like anyone now (its nose no longer reaches through a
  // still box, BOX_STILL_DOG_SMELL, so without this it would trot clean through the wrapping paper): snout into the
  // cardboard, a sniff, and Santa is found if he is still in it. BOX_BUMP_COOL: s before the same man bumps again.
  const BOX_BUMP = 0.72;
  const BOX_BUMP_ARC = 75 * Math.PI / 180;
  const BOX_BUMP_BEAT = 1.0;
  const BOX_BUMP_COOL = 2.5;
  const BOX_BUMPERS = new Set(['patrol', 'returning', 'search', 'investigate', 'suspicious', 'chase']);

  const PICKUP_RANGE = 0.5;
  // Brawling is plan B (task 97). Every landed blow is heard: BRAWL_NOISE[kind]
  // is how far, in tiles (a choke, a grab and a drag make none). Whoever hears
  // it comes to look ("?") already BRAWL_SUSPICION of the way to "!!", so a
  // glimpse of Santa there spots him at once. Floors scale both (tuning).
  const BRAWL_NOISE = { punch: 5, finisher: 6.5, kick: 6, throw: 7 };
  const BRAWL_SUSPICION = 0.6;
  const NEIGHBOURS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

  const Stealth = {
    VISION,
    guards: [],
    phase: 'infiltration', // 'infiltration' | 'alert' | 'evasion' | 'caution'
    phaseTimer: 0,         // seconds left in the phase (alert: until evasion)
    lastKnown: null,       // where the guards last saw or heard Santa
    events: [],
    init,
    update,
    noise,
    brawl,
    kill,
    stun,
    damage,
    parry,
    raiseAlarm,
    spotlight,
    flash,
    NOSE: { blind: NOSE_BLIND, range: NOSE_RANGE, call: NOSE_CALL, cooldown: NOSE_COOLDOWN },
    STEWARD: { pause: STEWARD_PAUSE, glance: STEWARD_GLANCE, glanceRate: STEWARD_GLANCE_RATE, turnBack: STEWARD_TURN_BACK },
    resetAll,
    // Per-floor difficulty (level data `tuning`, set by engine.js): suspicion
    // fills at `suspicion` x the usual rate; guards walk (patrol, investigate,
    // search) at `patrolSpeed` x. Chases are unchanged. Brawling (task 97):
    // a landed blow is heard `brawlNoise` x as far, and puts `brawlSuspicion`
    // x BRAWL_SUSPICION into everyone who hears it. 1 = as designed.
    tuning: { suspicion: 1, patrolSpeed: 1, brawlNoise: 1, brawlSuspicion: 1 },
    noticing: 1,        // the chosen difficulty's speed of noticing, on top of the floor's tuning
    barks: [],          // { g, kind } lines to say this frame (engine.js empties it)
    sightRange,
    weather: {},        // { rain, fog } on this floor (engine.js sets it)
    bowTrap,
    FLINCH_TIME,
    FLINCH_BOSS,
    KNOCKBACK_TIME,
    KO_SPIN_TIME,
    canGrab,
    grab,
    choke,
    interrogate,
    release,
    canDrag,
    canBag,
    bag,
    dust,
    canHook,
    hook,
    SACK_SIZE,
    CHOKE_TIME,
    GRAB_RANGE,
    GRAB_BEHIND,
    HOLD_MAX,
    unaware: (g) => unaware(g),   // defined further down
    alarms: [],         // [{ x, y, zone: [x0, y0, x1, y1] }] alarm panels on this floor
    quiet: [],          // [{ zone: [x0, y0, x1, y1], factor }] loud rooms: Santa's sounds carry factor x as far (task 76)
    // Furniture the tile grid knows nothing of: [{ x0, x1, y0, y1 }] rectangles on the deck, in tiles, that feet go
    // round. Whoever builds them says so here after init() (port3d/galleychef.js: the galley's counters, islands and
    // range, which stand on open floor tiles). walkable() keeps a guard's path off any tile whose middle is in one or
    // within FIXTURE_CLEAR of it. Empty (the 2D game, every other room): paths are the grid's own, as before.
    fixtures: [],
    isDown,
    // Task 178 (lit too long): the HUD and the art read these.
    exposure: 0,        // 0..1; at 1 the guns come out
    lit: false,         // in a floodlight or an armed guard's torch right now
    shooter: null,      // the guard aiming or firing at Santa (g.gun: 'aim' | 'fire', g.gunT: seconds left, g.aimFor: this aim's length)
    safe: false,        // set by the game: no exposure and no gunfire (respawn grace, puzzle rooms)
    difficulty: 'normal',   // 'easy' | 'normal' | 'hard' (Saves.difficulty().level)
    armed: (g) => armed(g),
    emit,
    EXPOSURE_TIME, EXPOSURE_COOL, GUN_RANGE, AIM_TIME, BURST, BURST_GAP, BURST_EVERY, LEAD, BULLET,
    PHASE_TIME: null,   // set below: seconds each phase lasts, for the HUD
    sendTo,
    engage,
    HEALTH,
  };

  Stealth.PHASE_TIME = { alert: ALERT_LOSE_TIME, evasion: EVASION_TIME, caution: CAUTION_TIME };

  let level = null;
  let unseen = 0;

  function init(lv) {
    level = lv;
    Stealth.guards = lv.guards.map((g, i) => ({
      id: g.id,
      type: g.type,
      kind: isSteward(g) ? 'steward' : g.type,
      x: g.x,
      y: g.y,
      angle: g.angle,
      home: { x: g.x, y: g.y },
      homeAngle: g.angle,
      ambush: g.ambush,
      patrol: g.patrol,
      vision: (isSteward(g) ? VISION.steward : VISION[g.type]) || VISION.guard,
      wp: 1,        // index of the waypoint being walked to (spawn is point 0)
      wpStep: 1,    // pingpong direction
      pause: 0,
      look: 0,
      lookTimer: LOOK_HOLD + i * 0.7, // stagger so guards don't look in sync
      lookBase: 0,
      suspicion: 0,
      // 'patrol' | 'suspicious' | 'investigate' | 'returning' | 'chase' |
      // 'search' | 'greedy' | 'ko' (stunned, wakes up) | 'dead'
      state: 'patrol',
      offRoute: false, // left its patrol route and must walk back to it
      lastSeen: null,
      path: null,
      repath: 0,
      timer: 0,
      present: null,
      afterStun: null, // where a stunned guard goes to look once it wakes
      hp: HEALTH[g.type] || 70,
      maxHp: HEALTH[g.type] || 70,
      stagger: 0,      // reeling from a hit: no moving, no attacking
      windup: 0,       // a melee swing on its way
      alarm: 0,        // a hit guard shouting for help
      hitFlash: 0,
      attackTimer: 0,
      seesSanta: false,
      found: false,    // a downed guard someone has already discovered
      // Bosses (set up by engine.js): asleep until their intro, scripted
      // moves ('retreat' to a spot, then 'hold'), hits that don't land.
      huh: 0,          // the "?" beat: seconds left standing and looking
      huhCooldown: 0,
      checked: false,  // already walked over to check this "?"
      boxCheck: false, // the "?" is a suspicious box: check it up close
      beat: 0,         // "!!" freeze or radio call: seconds left
      lost: 0,         // a lone chaser: seconds since he last saw Santa
      flinch: 0,       // seconds left recoiling from a hit
      hitDir: 0,       // which way the blow pushed him
      kbx: 0, kby: 0, kbT: 0,   // knockback still to slide (drawn as an offset)
      koSpin: 0,       // seconds left spinning to the floor
      boss: false,
      dormant: false,
      invuln: false,
      attack: null,    // overrides ATTACKS[type]
      target: null,
      gun: null,       // task 178: 'aim' | 'fire' while he's the shooter
      gunT: 0,
      aimFor: 0,
      rounds: 0,
      waveDelay: 0,
    }));
    Stealth.alarms = [];
    Stealth.quiet = [];
    Stealth.fixtures = [];
    Stealth.tuning = { suspicion: 1, patrolSpeed: 1, brawlNoise: 1, brawlSuspicion: 1 };
    Stealth.barks = [];
    Stealth.weather = {};
    Stealth.phase = 'infiltration';
    Stealth.phaseTimer = 0;
    Stealth.lastKnown = null;
    Stealth.events = [];
    unseen = 0;
    Stealth.exposure = 0; Stealth.lit = false; Stealth.shooter = null; Stealth.safe = false;
    lastPos = null;
  }

  function update(dt, world) {
    const p = world.player;
    let seenNow = false;

    for (const g of Stealth.guards) {
      if (Stealth.phase !== 'alert') g.waveDelay = 0;
      g.flinch = Math.max(0, g.flinch - dt);
      g.kbT = Math.max(0, g.kbT - dt);
      g.koSpin = Math.max(0, g.koSpin - dt);
      g.barkCool = Math.max(0, (g.barkCool || 0) - dt);
      g.blind = Math.max(0, (g.blind || 0) - dt);   // task 219: the nose's flash wearing off
      if (g.state === 'dead' || g.dormant) continue;
      if (g.state === 'ko') {
        g.timer -= dt;
        if (g.timer <= 0) { if (g.dusted) { g.dusted = false; bark(g, 'waking'); } wakeUp(g, world.player, world); }
        continue;
      }
      g.hitFlash = Math.max(0, g.hitFlash - dt);
      g.huhCooldown = Math.max(0, g.huhCooldown - dt);
      if (g.alarm > 0) {
        g.alarm -= dt;
        if (g.alarm <= 0 && Stealth.phase !== 'alert') { spotted(p); seenNow = true; }
      }
      if (g.stagger > 0) { g.stagger -= dt; continue; }
      if (g.state === 'held') { holdStruggle(g, dt, world); continue; }   // in Santa's grip
      if (g.state === 'retreat' || g.state === 'hold' || g.state === 'eating') { act(g, dt, world); continue; }   // scripted or busy eating
      if (g.type === 'dog' && smellTreat(g, world)) { act(g, dt, world); continue; }
      g.bumpCool = Math.max(0, (g.bumpCool || 0) - dt);
      if (bumpBox(g, p, world)) { act(g, dt, world); continue; }

      const v = visibility(g, p, world);
      g.seesSanta = v > 0;
      if (v === BOX_SEEN) {
        g.lastSeen = { x: p.x, y: p.y };
        if (Stealth.phase !== 'alert' && !g.boxCheck) {
          if (g.state === 'patrol' || g.state === 'returning' || g.state === 'search') {
            g.boxCheck = true;
            huh(g);   // "?" at the box; act() walks him over and checks it
          } else if (g.state === 'suspicious' || g.state === 'investigate') {
            g.boxCheck = true;   // already curious: now it's the box he's after
            if (g.state === 'investigate') setPath(g, g.lastSeen);
            else g.checked = false;
          }
        }
      } else if (onTheRadio(g)) {
        if (v > 0) g.lastSeen = { x: p.x, y: p.y };   // the beat (or the run to the alarm) plays out in act()
      } else if (v > 0) {
        g.lastSeen = { x: p.x, y: p.y };
        if (Stealth.phase === 'alert') {
          seenNow = true;
          Stealth.lastKnown = g.lastSeen;
        } else if (Stealth.phase === 'evasion') {
          spot(g, EVASION_SPOT);   // a quick "!", then ALERT if he still sees Santa
        } else {
          g.suspicion += dt * (0.5 + 2.5 * v) * (p.running ? RUNNING_FACTOR : p.crouch ? CROUCH_FACTOR : 1) * Stealth.tuning.suspicion * Stealth.noticing;
          if (g.state === 'chase') {
            Stealth.lastKnown = g.lastSeen;   // chasing alone: call it in again
            if (!g.alarm && !g.boss) radio(g);
          } else if (g.suspicion >= 1) {
            spot(g);
          } else if (g.state !== 'suspicious') {
            huh(g);
          }
        }
      } else {
        g.suspicion = Math.max(0, g.suspicion - dt * SUSPICION_DECAY);
      }

      if (g.type === 'dog' && Stealth.phase !== 'alert') hearSanta(g, p, world);
      if (Stealth.phase !== 'alert' && !onTheRadio(g)) {
        noticeBodies(g, world);
        noticePresents(g, world);
      }
      if (Stealth.phase === 'alert' && g.waveDelay > 0) {
        if (g.seesSanta) g.waveDelay = 0;
        else g.waveDelay -= dt;
        if (g.waveDelay <= 0) {
          g.waveDelay = 0;
          if (!isDown(g) && !g.dormant && !g.offstage && !g.bagged &&
              g.state !== 'held' && g.state !== 'retreat' && g.state !== 'hold') {
            g.state = 'chase';
            g.offRoute = true;
            g.repath = 0;
            g.timer = 0.25;
            g.attackTimer = 0.4;
            bark(g, 'spotted');
          }
        }
      }
      act(g, dt, world);
    }
    gunplay(dt, world);
    advancePhase(dt, seenNow);
  }

  // ------------------------------------------------------------ senses

  // 0 = can't see Santa; otherwise 0..1, stronger the closer he is.
  // BOX_SEEN = he's looking at a box that moved (or an officer at one close up).
  function visibility(g, p, world) {
    const range = sightRange(g) * (p.lit ? LIT_RANGE : 1);
    const dx = p.x - g.x, dy = p.y - g.y;
    const d = Math.hypot(dx, dy);
    if (d > range) return 0;
    if (g.blind > 0 && d > TOUCH_RANGE) return 0;   // task 219: dazzled by the nose
    if (!world.lineOfSight(g.x, g.y, p.x, p.y)) return 0;
    const strength = Math.max(0.05, 1 - d / range);
    const stillBox = !!p.inBox && !p.moving;   // playtest 7: sat still in the box, he is hidden (see BOX_STILL_*)
    if (g.type === 'dog' && d < (stillBox ? BOX_STILL_DOG_SMELL : DOG_SMELL_RANGE)) return strength;  // nose, not eyes
    if (d > TOUCH_RANGE && Math.abs(angleDiff(Math.atan2(dy, dx), g.angle)) > g.vision.halfAngle) return 0;
    if (!p.inBox) return strength;
    if (p.moving && Stealth.phase === 'alert') return strength * BOX_MOVING_FACTOR;
    if (p.moving || (BOX_STILL_OFFICER_CHECK && g.type === 'officer' && d < OFFICER_BOX_RANGE && !p.fixedBox)) return BOX_SEEN;
    return 0;
  }

  // Playtest 5: a guard walking into Santa's gift box (BOX_BUMP, above). True when he just bumped it.
  function bumpBox(g, p, world) {
    if (!p.inBox || g.boss || g.offstage || g.bagged || g.bumpCool > 0 || !BOX_BUMPERS.has(g.state)) return false;
    const dx = p.x - g.x, dy = p.y - g.y, d = Math.hypot(dx, dy);
    if (d >= BOX_BUMP || Math.abs(angleDiff(Math.atan2(dy, dx), g.angle)) > BOX_BUMP_ARC) return false;
    const ex = d > 1e-3 ? p.x - dx / d * BOX_BUMP : g.x, ey = d > 1e-3 ? p.y - dy / d * BOX_BUMP : g.y;
    if (!world.canOccupy || world.canOccupy(ex, ey)) { g.x = ex; g.y = ey; }   // stopped at the box's edge, not inside it
    g.bumpCool = BOX_BUMP_COOL;
    g.boxBumped = true;   // play.js: "What the--?!" over him
    p.boxBumpAt = Date.now();   // giftbox.js: the box jolts (look only)
    g.lastSeen = { x: p.x, y: p.y };
    g.boxCheck = false;
    g.state = 'boxcheck';
    g.beat = BOX_BUMP_BEAT;
    g.path = null;
    g.angle = Math.atan2(dy, dx);
    Stealth.events.push('boxbump');
    if (g.huhCooldown <= 0) { Stealth.events.push('huh'); g.huhCooldown = HUH_REPEAT; }
    bark(g, 'question');
    return true;
  }

  function canSeePoint(g, pt, world) {
    const range = sightRange(g);
    const dx = pt.x - g.x, dy = pt.y - g.y;
    const d = Math.hypot(dx, dy);
    if (d > range || g.blind > 0) return false;
    if (Math.abs(angleDiff(Math.atan2(dy, dx), g.angle)) > g.vision.halfAngle) return false;
    return world.lineOfSight(g.x, g.y, pt.x, pt.y);
  }

  // How fast g walks when he isn't chasing: his type, times the floor's tuning.
  function walkSpeed(g) { return g.vision.speed * (Stealth.tuning.patrolSpeed || 1); }

  // How far g can see right now: his type, the alert phase and the weather.
  function sightRange(g) {
    const w = Stealth.weather || {};
    return g.vision.range * (wary() ? WARY_RANGE : 1) * (w.rain || w.fog ? WEATHER_VISION : 1);
  }

  function wary() { return Stealth.phase === 'evasion' || Stealth.phase === 'caution'; }

  function noticeBodies(g, world) {
    if (g.state === 'greedy') return;
    for (const h of Stealth.guards) {
      if (h === g || !isDown(h) || h.found || h.offstage) continue;   // off the stage: nobody is lying there to find
      if (!canSeePoint(g, h, world)) continue;
      h.found = true;
      Stealth.events.push('body');
      bark(g, 'buddy_down');
      startInvestigate(g, h.x, h.y);
      if (Stealth.phase === 'infiltration') setPhase('caution', CAUTION_TIME);
      return;
    }
  }

  // Guards are greedy: a present in plain sight beats whatever they were doing.
  // A dog hears Santa moving nearby (running carries further).
  function hearSanta(g, p, world) {
    if (!p.moving || (g.state !== 'patrol' && g.state !== 'returning')) return;
    const r = (p.running ? DOG_HEARING : DOG_HEAR_WALK) * (world.lineOfSight(g.x, g.y, p.x, p.y) ? 1 : 0.5) * muffle(p.x, p.y);
    if (Math.hypot(p.x - g.x, p.y - g.y) > r) return;
    g.lastSeen = { x: p.x, y: p.y };
    huh(g);
  }

  // A cookie on the floor within reach: the dog goes for it.
  function smellTreat(g, world) {
    if (isDown(g) || g.dormant || onTheRadio(g) || !world.treats) return false;
    for (const t of world.treats) {
      if (t.taken || Math.hypot(t.x - g.x, t.y - g.y) > DOG_TREAT_SMELL) continue;
      const path = findPath(g, t);
      if (!path) continue;
      t.taken = true;   // one dog per cookie
      g.state = 'eating';
      g.treat = t;
      g.timer = 0;
      g.path = path;
      g.offRoute = true;
      g.suspicion = 0;
      return true;
    }
    return false;
  }

  function noticePresents(g, world) {
    if (g.state === 'greedy' || g.state === 'chase') return;
    for (const pr of world.presents) {
      if (!canSeePoint(g, pr, world)) continue;
      const path = findPath(g, pr);
      if (!path) continue;   // can see it but can't walk to it
      g.state = 'greedy';
      g.present = pr;
      g.offRoute = true;
      g.path = path;
      return;
    }
  }

  // How far Santa's sounds carry at (x, y): a quiet zone's factor (the engine
  // room's racket covers him), else 1.
  function muffle(x, y) {
    const q = Stealth.quiet.find((z) => x >= z.zone[0] && y >= z.zone[1] && x < z.zone[2] + 1 && y < z.zone[3] + 1);
    return q ? q.factor : 1;
  }

  // A sound at (x, y). Walls muffle it to half the radius.
  // fromSanta: the guards learn where he is (sleigh bells), and a quiet zone
  // shrinks it. Coal landing and barrels going up are not his, so they don't.
  // A man who is asleep (dormant) or off the stage (offstage: a set piece has him out of the scene, as the galley's
  // bench does for its duel) hears nothing: update() never acts on him, so all a sound could do was make him say
  // his "?" over the spot where he is not, and leave him 'suspicious' for whenever he is woken.
  function noise(x, y, radius, world, fromSanta) {
    if (Stealth.phase === 'alert' && fromSanta) Stealth.lastKnown = { x, y };
    if (fromSanta) radius *= muffle(x, y);
    for (const g of Stealth.guards) {
      if (isDown(g) || g.dormant || g.offstage || g.state === 'greedy' || g.state === 'chase' || onTheRadio(g)) continue;
      const d = Math.hypot(x - g.x, y - g.y);
      const r = world.lineOfSight(g.x, g.y, x, y) ? radius : radius * 0.5;
      if (d > r) continue;
      if (g.state === 'patrol' || g.state === 'returning') {
        g.lastSeen = { x, y };
        huh(g);
      } else if (g.state === 'suspicious') {
        g.lastSeen = { x, y };
        g.checked = false;
      } else {
        startInvestigate(g, x, y);
      }
    }
  }

  // A blow landed at x, y (engine.js: punches, kicks, throws). Noise, plus
  // suspicion for everyone who heard it and isn't fighting already.
  function brawl(x, y, kind, world) {
    const radius = (BRAWL_NOISE[kind] || 0) * (Stealth.tuning.brawlNoise ?? 1) * muffle(x, y);
    if (radius <= 0) return;
    const bump = BRAWL_SUSPICION * (Stealth.tuning.brawlSuspicion ?? 1);
    const heard = Stealth.guards.filter((g) => !isDown(g) && !g.dormant && !g.offstage && g.state !== 'chase' && !onTheRadio(g) &&
      Math.hypot(x - g.x, y - g.y) <= (world.lineOfSight(g.x, g.y, x, y) ? radius : radius * 0.5));
    noise(x, y, radius / muffle(x, y), world, true);   // noise() muffles it once itself
    for (const g of heard) g.suspicion = Math.min(1, g.suspicion + bump);
  }

  // Something worth saying out loud. Dogs and bosses don't bark lines.
  function bark(g, kind) {
    if (g.type === 'dog' || g.boss) return;
    if (!ALWAYS_BARK.has(kind) && g.barkCool > 0) return;
    g.barkCool = BARK_COOLDOWN;
    Stealth.barks.push({ g, kind });
  }

  // "!!": freeze facing Santa, then radio() unless he's knocked out first.
  // quick: the short EVASION version, which skips the radio call.
  function spot(g, quick) {
    g.state = 'spotted';
    g.beat = quick || SPOT_FREEZE;
    g.quick = !!quick;
    g.path = null;
    g.suspicion = 1;
    Stealth.events.push('spot');
    bark(g, 'spotted');
  }

  // Busy calling it in, one way or the other: nothing else distracts him.
  const onTheRadio = (g) => g.state === 'spotted' || g.state === 'radio' || g.state === 'toalarm' || g.state === 'pressing';

  function alarmFor(g) {
    return Stealth.alarms.find((a) => g.x >= a.zone[0] && g.y >= a.zone[1] && g.x < a.zone[2] + 1 && g.y < a.zone[3] + 1) || null;
  }

  function radio(g) {
    g.state = 'radio';
    g.beat = RADIO_TIME;
    g.path = null;
    Stealth.events.push('radio');
    bark(g, 'radio');
  }

  // The call is through. Santa still in sight: the whole floor goes to
  // ALERT. Out of sight or boxed: only this guard comes after him.
  function callEnds(g, world) {
    if (g.seesSanta && Stealth.phase !== 'alert') { spotted(world.player); return; }
    g.state = 'chase';
    g.waveDelay = 0;
    g.offRoute = true;
    g.repath = 0;
    g.timer = 0;
    g.lost = 0;
    g.attackTimer = 0.4;
    if (g.lastSeen) Stealth.lastKnown = g.lastSeen;
  }

  // ------------------------------------------------------------ takedowns

  const unaware = (g) => !isDown(g) && !g.dormant && !g.boss && g.type !== 'dog' &&
    !onTheRadio(g) && g.state !== 'chase' && g.state !== 'held' && g.state !== 'boxcheck';

  // Can Santa (at p) grab g from behind right now?
  function canGrab(g, p) {
    if (!unaware(g) || Math.hypot(p.x - g.x, p.y - g.y) > GRAB_RANGE) return false;
    return Math.abs(angleDiff(Math.atan2(p.y - g.y, p.x - g.x), g.angle)) > GRAB_BEHIND;
  }

  function grab(g, p) {
    if (!canGrab(g, p)) return false;
    g.state = 'held';
    g.held = 0;
    g.choke = 0;
    g.path = null;
    g.suspicion = 0;
    g.windup = 0;
    Stealth.events.push('grab');
    bark(g, 'grabbed');
    return true;
  }

  // dt seconds of choking; true once he's out.
  function choke(g, dt) {
    if (g.state !== 'held') return false;
    if (g.choke < CHOKE_TIME * 0.4 && g.choke + dt >= CHOKE_TIME * 0.4) bark(g, 'choked');   // going under
    g.choke += dt;
    if (g.choke < CHOKE_TIME) return false;
    g.koSpin = KO_SPIN_TIME;
    g.state = 'ko';
    g.timer = Infinity;   // asleep for the rest of the floor, and nobody heard a thing
    g.found = false;
    g.afterStun = null;
    return true;
  }

  // He talks once. Returns true the first time.
  function interrogate(g) {
    if (g.state !== 'held' || g.talked) return false;
    g.talked = true;
    return true;
  }

  // A sleep-dust cloud at (x, y). Returns how many dropped.
  function dust(x, y, world) {
    let n = 0;
    for (const g of Stealth.guards) {
      if (isDown(g) || g.dormant || Math.hypot(g.x - x, g.y - y) > DUST_RADIUS || !world.lineOfSight(x, y, g.x, g.y)) continue;
      if (g.boss) { stun(g, DUST_SLEEP, null); continue; }   // bosses just stagger
      g.koSpin = KO_SPIN_TIME;
      g.state = 'ko';
      g.timer = DUST_SLEEP;
      g.dusted = true;   // says something groggy when he comes round
      g.afterStun = null;
      g.path = null;
      g.suspicion = 0;
      g.found = false;
      n++;
    }
    Stealth.events.push('poof');
    return n;
  }

  function canHook(g, p, world) {
    return unaware(g) && Math.hypot(p.x - g.x, p.y - g.y) <= HOOK_RANGE && world.lineOfSight(p.x, p.y, g.x, g.y);
  }

  // Yank him in: held, as if grabbed from behind.
  function hook(g, p, world) {
    if (!canHook(g, p, world)) return false;
    g.state = 'held';
    g.held = 0;
    g.choke = 0;
    g.path = null;
    g.suspicion = 0;
    g.windup = 0;
    Stealth.events.push('grab');
    bark(g, 'hooked');
    return true;
  }

  function canBag(h, p) {
    return canDrag(h, p) && h.type !== 'dog' && !h.boss;
  }

  function bag(h) {
    h.bagged = true;
    h.state = 'ko';
    h.timer = Infinity;
    h.found = true;   // nothing left to find
    Stealth.events.push('bag');
    bark(h, 'sacked');
  }

  // A man who is down, not in the sack, and within reach. Not one who is off the stage (offstage): he is out of
  // Santa's hands as much as out of sight, so F does not take an unseen body by the collar and V (canBag asks this
  // first) does not stuff one in the sack. Everything that offers or starts a drag or a bag asks here: combat.js's F,
  // sack.js's V, play.js's prompts and lessons.
  function canDrag(h, p) {
    return isDown(h) && !h.bagged && !h.offstage && Math.hypot(p.x - h.x, p.y - h.y) <= DRAG_RANGE;
  }

  // Let go (thrown, or Santa just lets him go): he turns round, "!!".
  function release(g, world) {
    if (g.state !== 'held') return;
    g.lastSeen = { x: world.player.x, y: world.player.y };
    spot(g);
  }

  function holdStruggle(g, dt, world) {
    g.held += dt;
    if (g.held >= HOLD_MAX) { Stealth.events.push('breakfree'); release(g, world); }
  }

  // Santa climbed into the bow box: someone always wants to know what's in it.
  function bowTrap(world, x, y) {
    let best = null, bestD = BOW_CALL;
    for (const g of Stealth.guards) {
      if (!unaware(g) || g.type === 'dog' || !['patrol', 'returning', 'suspicious', 'investigate'].includes(g.state)) continue;
      const d = Math.hypot(g.x - x, g.y - y);
      if (d < bestD && findPath(g, { x, y })) { best = g; bestD = d; }
    }
    if (!best) return null;
    best.lastSeen = { x, y };
    best.boxCheck = true;
    if (best.state === 'patrol' || best.state === 'returning') huh(best);
    else if (best.state === 'investigate') setPath(best, best.lastSeen);   // already curious: now it's the box
    else best.checked = false;
    return best;
  }

  // Puzzle rooms (decision 15): getting caught just starts the room over.
  // Every standing guard goes back to where and how he started; the floor
  // forgets it ever saw Santa. which(g): only the guards it says yes to (a
  // floor that's only part puzzle resets just the puzzle's guards).
  function resetAll(which) {
    for (const g of Stealth.guards) {
      if (g.state === 'dead' || g.bagged || (which && !which(g))) continue;
      Object.assign(g, {
        x: g.home.x, y: g.home.y, angle: g.homeAngle, state: 'patrol', wp: 1, wpStep: 1, pause: 0, look: 0,
        suspicion: 0, offRoute: false, lastSeen: null, path: null, timer: 0, beat: 0, huh: 0, checked: false,
        boxCheck: false, quick: false, alarm: 0, stagger: 0, windup: 0, held: 0, choke: 0, lost: 0,
        gun: null, gunT: 0, rounds: 0, seesSanta: false, blind: 0, waveDelay: 0,
      });
    }
    Stealth.exposure = 0; Stealth.lit = false; Stealth.shooter = null;
    Stealth.phase = 'infiltration';
    Stealth.phaseTimer = 0;
    Stealth.lastKnown = null;
    unseen = 0;
  }

  // A floodlight just caught Santa: nearby calm guards look over and come check.
  function spotlight(world) {
    const p = world.player;
    for (const g of Stealth.guards) {
      if (isDown(g) || g.dormant || (g.state !== 'patrol' && g.state !== 'returning')) continue;
      if (Math.hypot(p.x - g.x, p.y - g.y) > LIT_CALL || !world.lineOfSight(g.x, g.y, p.x, p.y)) continue;
      g.lastSeen = { x: p.x, y: p.y };
      huh(g);
    }
  }

  // Rudolph's nose flashed where Santa stands (task 219, NOSE_* above). Returns how many it blinded
  // and how many it called over.
  function flash(world) {
    const p = world.player;
    let blinded = 0, called = 0;
    for (const g of Stealth.guards) {
      if (isDown(g) || g.dormant || g.boss || g.state === 'held') continue;
      const d = Math.hypot(p.x - g.x, p.y - g.y);
      if (d > NOSE_CALL || !world.lineOfSight(g.x, g.y, p.x, p.y)) continue;
      const looking = Math.abs(angleDiff(Math.atan2(p.y - g.y, p.x - g.x), g.angle)) <= g.vision.halfAngle;
      if (g.type !== 'dog' && d <= NOSE_RANGE && looking) { g.blind = NOSE_BLIND; g.seesSanta = false; blinded++; continue; }
      if (g.state !== 'patrol' && g.state !== 'returning') continue;
      g.lastSeen = { x: p.x, y: p.y };
      huh(g);
      called++;
    }
    return { blinded, called };
  }

  // "?": stop, say huh, turn toward g.lastSeen. act() walks him over after.
  function huh(g) {
    g.state = 'suspicious';
    g.huh = HUH_TIME;
    g.checked = false;
    g.path = null;
    if (g.huhCooldown <= 0) { Stealth.events.push('huh'); g.huhCooldown = HUH_REPEAT; bark(g, 'question'); }
  }

  // ------------------------------------------------------------ weapons

  function isDown(g) { return g.state === 'ko' || g.state === 'dead'; }

  // The candy cane and the present grenade. Returns true if g was standing.
  function kill(g) {
    if (g.state === 'dead' || g.invuln) return false;
    if (!isDown(g)) g.koSpin = KO_SPIN_TIME;
    g.state = 'dead';
    g.hp = 0;
    g.windup = 0;
    g.alarm = 0;
    g.suspicion = 0;
    g.path = null;
    emit('guard:down', { guard: g, id: g.id, how: 'dead' });
    return true;
  }

  // Coal: down for a while, then up and looking. from: where to go and look.
  function stun(g, seconds, from) {
    if (isDown(g) || g.invuln) return false;
    if (!g.boss) g.koSpin = KO_SPIN_TIME;
    if (g.boss) { g.stagger = Math.max(g.stagger, BOSS_STUN); g.hitFlash = HIT_FLASH; g.flinch = FLINCH_BOSS; return true; }
    g.state = 'ko';
    g.timer = seconds;
    g.afterStun = from;
    g.suspicion = 0;
    g.path = null;
    g.found = false;
    return true;
  }

  // Fists and boots. push: { x, y } in tiles, or null. A guard shoved into
  // the water is out of the fight. Returns 'ko', 'splash' or 'hit'.
  function damage(g, amount, push, world) {
    if (isDown(g)) return null;
    if (g.invuln) { g.hitFlash = HIT_FLASH; return 'shrug'; }
    if (g.boss) push = null;   // too heavy to shove off the deck
    const p = world.player, x0 = g.x, y0 = g.y;
    g.hitDir = Math.atan2(g.y - p.y, g.x - p.x);
    g.flinch = g.boss ? FLINCH_BOSS : FLINCH_TIME;
    g.hp -= amount;
    g.hitFlash = HIT_FLASH;
    g.windup = 0;
    const wet = push && shove(g, push.x, push.y);
    if (push) { g.kbx = x0 - g.x; g.kby = y0 - g.y; g.kbT = KNOCKBACK_TIME; }
    if (g.hp <= 0 || wet) {
      g.koSpin = KO_SPIN_TIME;
      g.state = 'ko';
      g.timer = Infinity;   // out cold for the rest of the floor
      g.path = null;
      g.suspicion = 0;
      g.found = false;
      g.afterStun = null;
      g.alarm = 0;
      emit('guard:down', { guard: g, id: g.id, how: wet ? 'splash' : 'ko' });
      return wet ? 'splash' : 'ko';
    }
    emit('guard:injured', { guard: g, id: g.id, hp: g.hp, maxHp: g.maxHp });
    g.stagger = Math.max(g.stagger, push ? SHOVE_STAGGER : STAGGER);
    Stealth.lastKnown = { x: world.player.x, y: world.player.y };
    if (g.state !== 'chase' && g.state !== 'retreat' && g.state !== 'hold') {
      // He fights back at once, but it takes a moment to yell for help:
      // finish him quickly and nobody else comes.
      g.state = 'chase';
      g.waveDelay = 0;
      g.offRoute = true;
      g.repath = 0;
      g.timer = 0;
      g.attackTimer = 0.3;
      if (Stealth.phase !== 'alert') g.alarm = ALARM_DELAY;
    }
    return 'hit';
  }

  // Santa blocked at the last moment: the attacker reels.
  function parry(g) {
    g.windup = 0;
    g.stagger = PARRY_STAGGER;
    g.attackTimer = (ATTACKS[g.type] || {}).every || 1;
  }

  // Slide a guard along (dx, dy) until something solid stops him. Returns
  // true if he went off the edge into the water.
  function shove(g, dx, dy) {
    const len = Math.hypot(dx, dy);
    const steps = Math.ceil(len / 0.1);
    for (let i = 0; i < steps; i++) {
      const nx = g.x + dx / steps, ny = g.y + dy / steps;
      const t = level.tileAt(Math.floor(nx), Math.floor(ny));
      if (t.solid && t.height === 0) {   // water
        g.x = Math.floor(nx) + 0.5;
        g.y = Math.floor(ny) + 0.5;
        return true;
      }
      if (t.solid) return false;
      g.x = nx;
      g.y = ny;
    }
    return false;
  }

  // Bosses: walk somewhere and stand there (immune to the usual senses),
  // then come back to the fight.
  function sendTo(g, x, y) {
    g.state = 'retreat';
    g.windup = 0;
    g.stagger = 0;
    g.alarm = 0;
    setPath(g, { x, y });
  }

  function engage(g, p) {
    g.dormant = false;
    g.state = 'chase';
    g.waveDelay = 0;
    g.offRoute = true;
    g.repath = 0;
    g.timer = 0;
    g.attackTimer = 1;
    Stealth.lastKnown = { x: p.x, y: p.y };
  }

  function wakeUp(g, p, world) {
    g.state = 'patrol';
    g.offRoute = true;
    g.waveDelay = 0;
    if (p && Math.hypot(p.x - g.x, p.y - g.y) <= 3.5 && ((world && canSeePoint(g, p, world)) || Math.hypot(p.x - g.x, p.y - g.y) < 1.8)) {
      g.angle = angleTo(g, p);
      g.state = 'chase';
      g.offRoute = true;
      g.repath = 0;
      g.timer = 0.2;
      g.attackTimer = 0.35;
      g.suspicion = 1;
      g.lost = 0;
      g.lastSeen = { x: p.x, y: p.y };
      Stealth.lastKnown = g.lastSeen;
      bark(g, 'spotted');
    } else if (Stealth.phase === 'alert') {
      g.state = 'chase'; g.repath = 0; g.timer = 0;
    } else if (g.afterStun) startInvestigate(g, g.afterStun.x, g.afterStun.y);
    else startReturn(g);
  }

  // ------------------------------------------------------------ phases

  function spotted(p) {
    if (Stealth.phase !== 'alert') Stealth.events.push('alert');
    setPhase('alert', ALERT_LOSE_TIME);
    Stealth.lastKnown = { x: p.x, y: p.y };
    unseen = 0;
    const pool = [];
    for (const o of Stealth.guards) {
      o.suspicion = 0;
      o.alarm = 0;
      o.waveDelay = 0;
      if (isDown(o) || o.dormant || o.offstage ||
          o.state === 'retreat' || o.state === 'hold' || o.state === 'held' || o.bagged) continue;
      const immediate = o.boss ||
        (typeof o.id === 'string' && (/^doom_/.test(o.id) || /^sec_/.test(o.id))) ||
        o.seesSanta ||
        o.state === 'chase' ||
        onTheRadio(o);
      if (immediate) {
        o.state = 'chase';
        o.waveDelay = 0;
        o.beat = 0;
        o.offRoute = true;
        o.repath = 0;
        o.timer = REACT_TIME;
        o.attackTimer = 0.4;
      } else {
        pool.push({ o, d: Math.hypot(o.x - p.x, o.y - p.y) });
      }
    }
    pool.sort((a, b) => a.d - b.d);
    let wave1 = 0;
    for (const { o, d } of pool) {
      if (d <= ALERT_WAVE1_RADIUS && wave1 < ALERT_WAVE1_MAX) {
        wave1++;
        o.state = 'chase';
        o.waveDelay = 0;
        o.beat = 0;
        o.offRoute = true;
        o.repath = 0;
        o.timer = REACT_TIME;
        o.attackTimer = 0.4;
      } else if (d <= ALERT_WAVE2_RADIUS) {
        o.waveDelay = ALERT_WAVE2_DELAY + Math.random() * 1.2;
        o.state = 'suspicious';
        o.lastSeen = { x: p.x, y: p.y };
        o.beat = 0;
        o.huh = 0;
        o.checked = true;
        o.boxCheck = false;
        o.path = null;
      } else if (d <= ALERT_WAVE3_RADIUS) {
        o.waveDelay = ALERT_WAVE3_DELAY + Math.random() * 1.5;
        o.state = 'suspicious';
        o.lastSeen = { x: p.x, y: p.y };
        o.beat = 0;
        o.huh = 0;
        o.checked = true;
        o.boxCheck = false;
        o.path = null;
      }
    }
  }

  // Santa went loud on purpose (NAUGHTY mode): everyone knows where he is.
  function raiseAlarm(p) {
    spotted(p);
  }

  function setPhase(phase, seconds) {
    // The floor's mood changed: tell the engine (ALERT has its own 'alert' event).
    if (phase !== Stealth.phase && phase !== 'alert') Stealth.events.push(phase === 'infiltration' ? 'allclear' : phase);
    Stealth.phase = phase;
    Stealth.phaseTimer = seconds || 0;
  }

  function advancePhase(dt, seenNow) {
    if (Stealth.phase === 'alert') {
      unseen = seenNow ? 0 : unseen + dt;
      Stealth.phaseTimer = ALERT_LOSE_TIME - unseen;
      if (unseen < ALERT_LOSE_TIME) return;
      setPhase('evasion', EVASION_TIME);
      for (const g of Stealth.guards) {
        if (g.state !== 'chase' || g.boss) continue;   // a boss doesn't give up
        g.state = 'search';
        g.timer = 0;
        setPath(g, Stealth.lastKnown);
      }
    } else if (Stealth.phase === 'evasion' || Stealth.phase === 'caution') {
      Stealth.phaseTimer -= dt;
      if (Stealth.phaseTimer > 0) return;
      if (Stealth.phase === 'evasion') {
        setPhase('caution', CAUTION_TIME);
        for (const g of Stealth.guards) if (g.state === 'search') startReturn(g);
      } else {
        setPhase('infiltration');
      }
    }
  }

  // ------------------------------------------------------------ behaviour

  function act(g, dt, world) {
    const p = world.player;
    if (g.gun) { turnToward(g, angleTo(g, p), dt, TURN_RATE * 2); return; }   // task 178: aiming or firing, he stands and tracks Santa (gunplay)
    if (g.boxCheck && (g.state === 'suspicious' || g.state === 'investigate') && g.huh <= 0) {
      if (!p.inBox) g.boxCheck = false;   // he's out of it: normal eyes take over
      else if (Math.hypot(p.x - g.x, p.y - g.y) < BOX_CHECK_RANGE) {
        g.state = 'boxcheck';
        g.beat = BOX_CHECK_TIME;
        g.path = null;
      }
    }
    switch (g.state) {
      case 'patrol':
        walkPatrol(g, dt);
        break;

      case 'boxcheck':
        turnToward(g, angleTo(g, p), dt, TURN_RATE * 2);
        if ((g.beat -= dt) > 0) break;
        g.boxCheck = false;
        if (p.inBox && Math.hypot(p.x - g.x, p.y - g.y) < BOX_CHECK_RANGE + 0.4) {
          const how = g.type === 'officer' ? 'lift' : 'kick';
          Stealth.events.push(how === 'kick' ? 'boxkick' : 'box');
          if (world.boxFound) world.boxFound(g, how); else p.inBox = false;
          g.lastSeen = { x: p.x, y: p.y };
          spot(g);   // there you are: "!!", then the radio
        } else {
          g.state = 'investigate';   // empty, or he slipped away: look around, go back
          g.timer = INVESTIGATE_TIME;
          g.lookBase = g.angle;
        }
        break;

      case 'spotted':
        turnToward(g, angleTo(g, g.lastSeen || world.player), dt, TURN_RATE * 2);
        if ((g.beat -= dt) > 0) break;
        if (!g.quick) {
          const panel = alarmFor(g);
          if (panel && setPath(g, panel)) { g.state = 'toalarm'; g.panel = panel; Stealth.events.push('runalarm'); }
          else radio(g);
          break;
        }
        g.quick = false;
        if (g.seesSanta) { spotted(world.player); break; }
        g.state = 'search';   // lost him again: keep hunting where he was
        g.timer = 0;
        setPath(g, g.lastSeen);
        break;

      case 'toalarm':
        if (followPath(g, g.vision.chase, dt, world) || Math.hypot(g.panel.x - g.x, g.panel.y - g.y) < ALARM_REACH) {
          g.state = 'pressing';
          g.beat = ALARM_PRESS;
          g.path = null;
        }
        break;

      case 'pressing':
        turnToward(g, angleTo(g, g.panel), dt);
        if ((g.beat -= dt) <= 0) { Stealth.events.push('alarmbell'); spotted(world.player); }
        break;

      case 'radio':
        if (g.lastSeen) turnToward(g, angleTo(g, g.lastSeen), dt);
        if ((g.beat -= dt) <= 0) callEnds(g, world);
        break;

      case 'suspicious':
        if (g.lastSeen) turnToward(g, angleTo(g, g.lastSeen), dt);
        if (g.waveDelay > 0) break;
        if (g.huh > 0) { g.huh -= dt; break; }
        if (!g.seesSanta && g.lastSeen && !g.checked) {
          g.checked = true;
          startInvestigate(g, g.lastSeen.x, g.lastSeen.y);   // stays 'suspicious' if he can't get there
          break;
        }
        if (g.suspicion <= 0 && !g.seesSanta) {
          g.lastSeen = null;
          if (g.offRoute) startReturn(g);
          else g.state = 'patrol';
        }
        break;

      case 'investigate':
        if (g.timer > 0) {
          lookAbout(g, dt);
          if (g.timer <= 0) { bark(g, 'gave_up'); startReturn(g); }
        } else if (followPath(g, walkSpeed(g), dt, world)) {
          g.timer = INVESTIGATE_TIME;
          g.lookBase = g.angle;
        }
        break;

      case 'returning':
        if (followPath(g, walkSpeed(g), dt, world)) {
          g.offRoute = false;
          g.state = 'patrol';
          g.pause = WAYPOINT_PAUSE;
        }
        break;

      case 'chase': {
        const p = world.player;
        if (g.timer > 0) { g.timer -= dt; turnToward(g, angleTo(g, p), dt); break; }
        if (Stealth.phase !== 'alert' && !g.boss) {   // chasing alone, no backup called
          g.lost = g.seesSanta ? 0 : g.lost + dt;
          if (g.lost >= SOLO_GIVE_UP && !g.alarm) {
            g.state = 'patrol';   // let startInvestigate take him
            startInvestigate(g, Stealth.lastKnown ? Stealth.lastKnown.x : g.x, Stealth.lastKnown ? Stealth.lastKnown.y : g.y);
            break;
          }
        }
        const atk = g.attack || ATTACKS[g.type];
        if (!atk) { turnToward(g, angleTo(g, p), dt); break; }   // staff hold their ground
        const d = Math.hypot(p.x - g.x, p.y - g.y);
        if (atk.melee && g.windup > 0) {
          turnToward(g, angleTo(g, p), dt, TURN_RATE * 2);
          g.windup -= dt;
          if (g.windup <= 0) {
            g.attackTimer = atk.every;
            if (d <= atk.range + 0.3) {
              const [lo, hi] = atk.damage;
              world.meleeHit(Math.round(lo + Math.random() * (hi - lo)), g);
            }
          }
          break;
        }
        if (p.shield && !isDown(p.shield)) {   // won't hit his buddy
          turnToward(g, angleTo(g, p), dt);
          if (g.seesSanta) bark(p.shield, 'shield');   // and the buddy has views on that
          break;
        }
        if (g.seesSanta && d <= atk.range) {
          turnToward(g, angleTo(g, p), dt, TURN_RATE * 2);
          g.attackTimer -= dt;
          if (g.attackTimer > 0) break;
          if (atk.melee) { g.windup = atk.windup; Stealth.events.push('windup'); }
          else if (gunsLive(g, world)) {
            if (d <= 1.35 && g.gun !== 'fire') {
              const [lo, hi] = atk.damage || [6, 10];
              world.meleeHit?.(Math.round(Math.max(4, lo * 0.6) + Math.random() * 4), g);
              g.attackTimer = 1.1;
              Stealth.events.push('windup');
            }
          } else attack(g, atk, d, world);   // task 178: with real bullets, gunplay() does the shooting; the rest cover him
          break;
        }
        g.repath -= dt;
        if (g.repath <= 0) { setPath(g, Stealth.lastKnown); g.repath = REPATH_TIME; }
        if (followPath(g, g.vision.chase, dt, world)) turnToward(g, angleTo(g, p), dt);
        break;
      }

      case 'eating':
        if (g.timer > 0) {   // munching
          g.timer -= dt;
          if (g.timer <= 0) { if (world.eatTreat) world.eatTreat(g.treat); g.treat = null; startReturn(g); }
        } else if (followPath(g, g.vision.chase * 0.8, dt, world) || Math.hypot(g.treat.x - g.x, g.treat.y - g.y) < PICKUP_RANGE) {
          g.path = null;
          g.timer = DOG_EAT_TIME;
          Stealth.events.push('munch');
        }
        break;

      case 'retreat':
        if (followPath(g, g.vision.chase * 1.2, dt, world)) g.state = 'hold';
        break;

      case 'hold':
        turnToward(g, angleTo(g, world.player), dt);
        break;

      case 'search':
        if (g.timer > 0) {
          lookAbout(g, dt);
          if (g.timer <= 0) pickSearchSpot(g);
        } else if (followPath(g, walkSpeed(g) * 1.5, dt, world)) {
          g.timer = 2;
          g.lookBase = g.angle;
        }
        break;

      case 'greedy': {
        const pr = g.present;
        if (!world.presents.includes(pr)) { g.present = null; startReturn(g); break; }
        const arrived = followPath(g, g.vision.chase * 0.8, dt, world);
        if (arrived || Math.hypot(pr.x - g.x, pr.y - g.y) < PICKUP_RANGE) world.pickUp(pr, g);
        break;
      }
    }
  }

  function attack(g, atk, d, world) {
    g.attackTimer = atk.every;
    if (atk.lob) {   // a thrown bottle: engine.js flies it, so it can be dodged
      Stealth.events.push('lob');
      for (let i = 0; i < (atk.volley || 1); i++) world.lob(g, atk, i);
      return;
    }
    let chance = atk.aim - d * AIM_FALLOFF;
    if (world.player.running) chance *= RUNNING_DODGE;
    Stealth.events.push('shot');
    emit('guard:shot', { guard: g, id: g.id, x: g.x, y: g.y, d });
    if (Math.random() < Math.max(0.15, chance)) {
      const [lo, hi] = atk.damage;
      world.hurtPlayer(Math.round(lo + Math.random() * (hi - lo)), 'shot', g);
    }
  }

  // ------------------------------------------------------------ lit too long (task 178)

  let lastPos = null;   // Santa a frame ago, for leading the shot

  function emit(name, detail) {
    if (typeof root.dispatchEvent !== 'function' || typeof root.CustomEvent !== 'function') return;
    try { root.dispatchEvent(new root.CustomEvent(name, { detail })); } catch (e) { /* a listener's problem, not the guards' */ }
  }

  function armed(g) { return ARMED.has(g.type) && !g.boss && !g.unarmed; }   // unarmed (task 235): claws only, the dock manager
  function gunsLive(g, world) { return armed(g) && typeof world.shoot === 'function' && world.guns !== false; }
  const byDifficulty = (table) => table[Stealth.difficulty] ?? table.normal;

  function lowerGun(g, why) {
    if (!g.gun) return;
    g.gun = null; g.gunT = 0; g.rounds = 0;
    if (Stealth.shooter === g) Stealth.shooter = null;
    emit('guard:aim_broken', { guard: g, id: g.id, why });
  }

  function takeAim(g, seconds, first) {
    g.gun = 'aim'; g.gunT = g.aimFor = seconds; g.path = null;
    Stealth.shooter = g;
    if (first) Stealth.events.push('aim');
    emit('santa:aimed_at', { guard: g, id: g.id, x: g.x, y: g.y, aimTime: seconds, first: !!first, phase: Stealth.phase, exposure: Stealth.exposure });
  }

  function fireRound(g, p, vel, world) {
    const flight = Math.hypot(p.x - g.x, p.y - g.y) / BULLET.speed, lead = byDifficulty(LEAD);
    const angle = Math.atan2(p.y + vel.y * flight * lead - g.y, p.x + vel.x * flight * lead - g.x) + (Math.random() * 2 - 1) * BULLET.spread;
    const round = { x: g.x + Math.cos(angle) * 0.5, y: g.y + Math.sin(angle) * 0.5, angle, speed: BULLET.speed, damage: BULLET.damage,
      radius: BULLET.radius, range: BULLET.range, n: byDifficulty(BURST) - g.rounds + 1, of: byDifficulty(BURST) };
    Stealth.events.push('shot');
    emit('guard:fire', { guard: g, id: g.id, ...round });
    world.shoot(g, round);
    if (Stealth.phase !== 'alert') spotted(p);   // gunfire: everyone heard that
    g.lastSeen = { x: p.x, y: p.y };
    Stealth.lastKnown = g.lastSeen;
  }

  function gunplay(dt, world) {
    const p = world.player;
    const vel = lastPos && dt > 0 ? { x: (p.x - lastPos.x) / dt, y: (p.y - lastPos.y) / dt } : { x: 0, y: 0 };
    if (Math.hypot(vel.x, vel.y) > 8) vel.x = vel.y = 0;   // a teleport (respawn, a hatch), not a run
    lastPos = { x: p.x, y: p.y };
    const live = typeof world.shoot === 'function' && world.guns !== false && !Stealth.safe;
    // armed guards with eyes on him right now, and whether one's torch is on him
    const watchers = [];
    let torch = false;
    if (live) for (const g of Stealth.guards) {
      if (!armed(g) || isDown(g) || g.dormant || g.offstage || g.stagger > 0 || !g.seesSanta ||
        g.state === 'held' || g.state === 'retreat' || g.state === 'hold' || g.state === 'eating') continue;
      const d = Math.hypot(p.x - g.x, p.y - g.y);
      watchers.push({ g, d });
      const w = Stealth.weather || {};
      if (d <= g.vision.range * (w.rain || w.fog ? WEATHER_VISION : 1) * TORCH_RANGE) torch = true;
    }
    Stealth.lit = live && (!!p.lit || torch);
    if (Stealth.lit && watchers.length) Stealth.exposure = Math.min(1, Stealth.exposure + dt / byDifficulty(EXPOSURE_TIME));
    else if (!Stealth.lit) Stealth.exposure = Math.max(0, Stealth.exposure - dt / EXPOSURE_COOL);

    const shielded = p.shield && !isDown(p.shield);
    const pointBlank = watchers.some(w => w.d <= 2.2 && !isDown(w.g));
    const hot = live && !shielded && (Stealth.phase === 'alert' || Stealth.exposure >= 1 || pointBlank);
    const cur = Stealth.shooter;
    let pick = null;
    if (hot) for (const w of watchers) {
      if (w.d > GUN_RANGE) continue;
      if (w.g === cur) { pick = w; break; }   // he keeps the shot while he has it
      if (!pick || w.d < pick.d) pick = w;
    }
    for (const g of Stealth.guards) {
      if (g.gun && (!pick || g !== pick.g)) lowerGun(g, isDown(g) || g.stagger > 0 ? 'down' : !live || shielded ? 'held' : !g.seesSanta ? 'cover' : !hot ? 'dark' : 'range');
    }
    if (!pick) return;
    const g = pick.g;
    if (!g.gun) { takeAim(g, byDifficulty(AIM_TIME) * (pick.d <= 2.2 ? 0.45 : 1), true); return; }
    g.gunT -= dt;
    if (g.gunT > 0) return;
    if (g.gun === 'aim') { g.gun = 'fire'; g.rounds = byDifficulty(BURST); }
    fireRound(g, p, vel, world);
    if (--g.rounds > 0) g.gunT = BURST_GAP;
    else takeAim(g, byDifficulty(BURST_EVERY), false);
  }

  function startInvestigate(g, x, y) {
    if (isDown(g) || g.state === 'chase' || g.state === 'greedy') return;
    g.offRoute = true;
    g.timer = 0;
    g.lastSeen = { x, y };
    if (setPath(g, { x, y })) {
      g.state = 'investigate';
    } else {
      // Can't walk there (across water, say): stop and stare instead.
      g.state = 'suspicious';
      g.suspicion = Math.max(g.suspicion, 0.3);
    }
  }

  function startReturn(g) {
    g.state = 'returning';
    g.boxCheck = false;
    setPath(g, g.patrol ? g.patrol.points[g.wp] : g.home);
  }

  function pickSearchSpot(g) {
    const c = Stealth.lastKnown || g;
    for (let i = 0; i < 12; i++) {
      const x = Math.floor(c.x + (Math.random() * 2 - 1) * SEARCH_RADIUS) + 0.5;
      const y = Math.floor(c.y + (Math.random() * 2 - 1) * SEARCH_RADIUS) + 0.5;
      if (walkable(Math.floor(x), Math.floor(y)) && setPath(g, { x, y })) return;
    }
    g.timer = 2;
  }

  function lookAbout(g, dt) {
    g.timer -= dt;
    g.angle = g.lookBase + Math.sin(g.timer * 2.2) * 1.1;
  }

  function walkPatrol(g, dt) {
    if (!g.patrol) { lookAround(g, dt); return; }
    if (g.pause > 0) { g.pause -= dt; if (g.kind === 'steward') stewardGlance(g, dt); return; }

    const t = g.patrol.points[g.wp];
    const dx = t.x - g.x, dy = t.y - g.y;
    const d = Math.hypot(dx, dy);
    if (d < 0.02) {
      g.x = t.x; g.y = t.y;
      nextWaypoint(g);
      g.pause = g.kind === 'steward' ? STEWARD_PAUSE[0] + Math.random() * (STEWARD_PAUSE[1] - STEWARD_PAUSE[0]) : WAYPOINT_PAUSE;
      return;
    }
    const want = Math.atan2(dy, dx);
    turnToward(g, want, dt);
    if (Math.abs(angleDiff(want, g.angle)) > 0.3) return; // finish turning before walking
    const step = Math.min(d, walkSpeed(g) * dt);
    g.x += (dx / d) * step;
    g.y += (dy / d) * step;
  }

  function nextWaypoint(g) {
    const n = g.patrol.points.length;
    if (g.kind === 'steward') {   // task 219: he may double back along the stretch he just walked (wpStep: which way round)
      if (Math.random() < STEWARD_TURN_BACK) g.wpStep = -g.wpStep;
      if (g.patrol.mode === 'loop') { g.wp = (g.wp + g.wpStep + n) % n; return; }
    }
    if (g.patrol.mode === 'loop') { g.wp = (g.wp + 1) % n; return; }
    if (g.wp + g.wpStep < 0 || g.wp + g.wpStep >= n) g.wpStep = -g.wpStep;
    g.wp += g.wpStep;
  }

  // A steward standing at a waypoint looks about. It starts over from wherever he is facing whenever
  // something else has turned him since (g.glanceAngle is the angle this last left him at).
  function stewardGlance(g, dt) {
    if (g.glanceAngle !== g.angle) { g.glanceT = 0; g.glanceBase = g.angle; }
    g.glanceT += dt;
    g.angle = g.glanceAngle = g.glanceBase + Math.sin(g.glanceT * STEWARD_GLANCE_RATE) * STEWARD_GLANCE;
  }

  function lookAround(g, dt) {
    const target = g.homeAngle + LOOK_PATTERN[g.look];
    if (Math.abs(angleDiff(target, g.angle)) > 0.02) { turnToward(g, target, dt, LOOK_TURN_RATE); return; }
    g.lookTimer -= dt;
    if (g.lookTimer <= 0) {
      g.look = (g.look + 1) % LOOK_PATTERN.length;
      g.lookTimer = LOOK_HOLD;
    }
  }

  // ------------------------------------------------------------ paths

  // The grid's own answer: open floor, or a door.
  function openTile(x, y) {
    const t = level.tileAt(x, y);
    return !t.solid || !!t.door;
  }

  // Is the point (x, y) in a fixture (Stealth.fixtures), or within `clear` tiles of one?
  function inFixture(x, y, clear) {
    for (const f of Stealth.fixtures) {
      if (x > f.x0 - clear && x < f.x1 + clear && y > f.y0 - clear && y < f.y1 + clear) return true;
    }
    return false;
  }

  // A tile a guard may walk through: the grid's answer, less any tile with furniture over its middle. A path goes
  // from tile centre to tile centre, so a tile whose centre is in a fixture, or closer to one than a man's half
  // width (FIXTURE_CLEAR), would walk him through it or along it with a shoulder in the steel.
  const FIXTURE_CLEAR = 0.25;
  function walkable(x, y) {
    if (!openTile(x, y)) return false;
    return !Stealth.fixtures.length || !inFixture(x + 0.5, y + 0.5, FIXTURE_CLEAR);
  }

  // Breadth-first search over the tile grid; guards open doors on the way.
  // The path is a list of tile centres ending exactly at the target.
  // The target's own tile only has to be open floor: Santa can stand against a counter, and a man sent to where he
  // was seen has to get there. If the target itself is inside a fixture (coal that came down on the range), the path
  // stops a tile short of it, beside the fixture, instead of walking into its body.
  function findPath(from, to) {
    const w = level.width, h = level.height;
    const sx = Math.floor(from.x), sy = Math.floor(from.y);
    const tx = Math.floor(to.x), ty = Math.floor(to.y);
    if (!openTile(tx, ty)) return null;
    const start = sy * w + sx, goal = ty * w + tx;
    const prev = new Int32Array(w * h).fill(-1);
    prev[start] = start;
    const queue = [start];
    for (let qi = 0, pass = 0; pass < 2; pass++) {
      for (; qi < queue.length && prev[goal] === -1; qi++) {
        const cur = queue[qi];
        const cx = cur % w, cy = (cur / w) | 0;
        for (const [dx, dy] of NEIGHBOURS) {
          const nx = cx + dx, ny = cy + dy;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          const n = ny * w + nx;
          if (prev[n] !== -1 || !(n === goal || walkable(nx, ny))) continue;
          prev[n] = cur;
          queue.push(n);
        }
      }
      // The same pocket from the inside: a man standing where two counters meet has no neighbour to step to,
      // so every path out of it came back empty and he stood there for good. He leaves by the open diagonal,
      // never through a wall or a closed door. Only then, and only with fixtures on the floor.
      if (pass || queue.length > 1 || prev[goal] !== -1 || !Stealth.fixtures.length || !inFixture(sx + .5, sy + .5, FIXTURE_CLEAR)) break;
      for (const dx of [-1, 1]) for (const dy of [-1, 1]) {
        const x = sx + dx, y = sy + dy;
        if (x < 0 || y < 0 || x >= w || y >= h || !walkable(x, y)) continue;
        if (level.tileAt(x, sy).solid || level.tileAt(sx, y).solid) continue;
        prev[y * w + x] = start;
        queue.push(y * w + x);
      }
    }
    const blocked = Stealth.fixtures.length && inFixture(to.x, to.y, 0);
    let end = goal;
    if (prev[goal] === -1 && Stealth.fixtures.length && inFixture(tx + .5, ty + .5, FIXTURE_CLEAR)) {
      // Where two counters meet, both neighbouring tile centres can be blocked.
      // Approach from the open diagonal, never through a wall or a closed door.
      for (const dx of [-1, 1]) for (const dy of [-1, 1]) {
        const x = tx + dx, y = ty + dy;
        if (x < 0 || y < 0 || x >= w || y >= h || prev[y * w + x] === -1) continue;
        if (level.tileAt(x, ty).solid || level.tileAt(tx, y).solid) continue;
        if (!blocked && ((to.x - tx - .5) * dx < 0 || (to.y - ty - .5) * dy < 0)) continue;
        end = y * w + x;
      }
    }
    if (prev[end] === -1) return null;
    const path = [];
    for (let c = end; c !== start; c = prev[c]) path.push({ x: (c % w) + 0.5, y: ((c / w) | 0) + 0.5 });
    path.reverse();
    if (blocked) { if (end === goal) path.pop(); return path; }
    if (end !== goal) { path.push({ x: to.x, y: to.y }); return path; }
    if (path.length) path[path.length - 1] = { x: to.x, y: to.y };
    else path.push({ x: to.x, y: to.y });
    return path;
  }

  function setPath(g, target) {
    g.path = target ? findPath(g, target) : null;
    return !!g.path;
  }

  // Walk along g.path. Returns true once there is nowhere left to go.
  function followPath(g, speed, dt, world) {
    if (!g.path || g.path.length === 0) return true;
    const node = g.path[0];
    const tx = Math.floor(node.x), ty = Math.floor(node.y);
    if (level.tileAt(tx, ty).door && !world.passDoor(tx, ty)) {
      turnToward(g, angleTo(g, node), dt);
      return false;
    }
    const dx = node.x - g.x, dy = node.y - g.y;
    const d = Math.hypot(dx, dy);
    if (d > 0.001) turnToward(g, Math.atan2(dy, dx), dt, TURN_RATE * 2);
    const step = Math.min(d, speed * dt);
    if (d > 0.001) {
      g.x += (dx / d) * step;
      g.y += (dy / d) * step;
    }
    if (d - step < 0.02) g.path.shift();
    return g.path.length === 0;
  }

  // ------------------------------------------------------------ angles

  function angleTo(g, pt) { return Math.atan2(pt.y - g.y, pt.x - g.x); }

  function turnToward(g, target, dt, rate = TURN_RATE) {
    const diff = angleDiff(target, g.angle);
    const max = rate * dt;
    g.angle += Math.max(-max, Math.min(max, diff));
  }

  function angleDiff(a, b) {
    let d = (a - b) % (2 * Math.PI);
    if (d > Math.PI) d -= 2 * Math.PI;
    if (d < -Math.PI) d += 2 * Math.PI;
    return d;
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = Stealth;
  else root.Stealth = Stealth;
})(typeof globalThis !== 'undefined' ? globalThis : this);
