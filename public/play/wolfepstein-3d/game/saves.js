// saves.js — Mrs. Claus's save bags: the save itself, the kits, the proverbs.
//
// GAME_SPEC decision 14. No drawing and no game state of its own: engine.js
// hands it a snapshot to keep and asks for one back, so the 3D port can use
// this file as it is (PORT3D.md, "Two sack actions"). A save snapshot holds
// where Santa respawns (the bag), the floor's progress, his loadout and his
// Cookies, and the Elfcom calls already heard (heard: ids; explanations play
// once per game, so Continue mustn't replay them). Guards stuffed in Santa's
// body sack are their own list
// (baggedGuardIds): restoring re-bags them; a guard is never stored in a save
// bag and a save never brings a bagged guard back.
//
// Loaded before engine.js; sets window.Saves.

window.Saves = (function () {
  'use strict';

  const IS_3D = /\/port3d\/[^/]*$/.test(location.pathname);
  const SAVE_KEY = 'wolfepstein.save.' + (IS_3D ? '3d' : '2d');
  const SAVE_VERSION = 1;

  // Moves Santa earns (decision 15). Moving, running, the gift box, doors,
  // the Elfcom and restarting are always his; everything here is earned.
  // Levels grant them (levels.js: moves at a floor's start, unlocks in
  // trigger zones); a save keeps the set (snapshot.moves); New Game empties it.
  // group / key / name are for the controls card. The finale's first-person
  // weapons come with the finale, earned or not.
  const MOVES = {
    lure: { group: 'SNEAK', key: 'J', name: 'jingle (lure)' },
    coal: { group: 'SNEAK', key: 'W', name: 'coal (lob)' },
    cookie: { group: 'SNEAK', key: 'X', name: 'cookie (dogs)' },
    dust: { group: 'SNEAK', key: 'E', name: 'sleep dust' },
    grab: { group: 'TAKEDOWN', key: 'F', name: 'swing the sack (from behind)   V bag   3 bagged: F slam' },
    hook: { group: 'TAKEDOWN', key: 'Q', name: 'hook' },
    fight: { group: 'FIGHT', key: 'A S D', name: 'punch, kick, block   F throw   (loud)' },
  };
  const ALL_MOVES = Object.keys(MOVES);

  // The loadout Mrs. Claus packs at a bag: pick one. Each bag gives its kit once.
  const KITS = [
    { id: 'present', name: 'FESTIVE', item: 'present', amount: 2, text: '+2 PRESENT GRENADES' },
    { id: 'scrappy', name: 'SCRAPPY', item: 'coal', amount: 10, text: '+10 COAL · NOISE BAIT' },
    { id: 'snacky', name: 'SNACKY', item: 'cookie', amount: 3, text: '+3 COOKIES · DOGS & REBIRTHS' },
  ];

  // Add a kit to an ammo object; returns the kit, or null for an unknown id.
  function applyKit(ammo, id) {
    const kit = KITS.find((k) => k.id === id);
    if (!kit) return null;
    ammo[kit.item] = (ammo[kit.item] || 0) + kit.amount;
    return kit;
  }

  // Difficulty (task 153), picked on the select screen: how hard Santa is hit, how
  // much guards take, how fast they notice him, how many cookies he starts with.
  // level (task 178): 'easy' | 'normal' | 'hard', the one shared setting other systems key their own
  // tables on: Saves.difficulty().level (stealth.js's exposure and guns via Stealth.difficulty; task 177's boss).
  const DIFFICULTIES = [
    { id: 'nice', name: 'NICE', blurb: "You've been good. They go easy on you.", level: 'easy', damage: 0.6, guardHp: 0.75, notice: 0.75, cookies: 4 },
    { id: 'naughty', name: 'NAUGHTY', blurb: 'Coal in your stocking. The real thing.', level: 'normal', damage: 1, guardHp: 1, notice: 1, cookies: 2 },
    { id: 'court', name: 'INTERNATIONAL CRIMINAL COURT', blurb: 'Nobody talks their way past this judge.', level: 'hard', damage: 1.4, guardHp: 1.25, notice: 1.3, cookies: 1 },
  ];
  const DIFFICULTY_KEY = 'we_difficulty';
  function difficulty(id) {
    let want = id;
    if (!want) try { want = localStorage.getItem(DIFFICULTY_KEY); } catch (e) { /* storage blocked */ }
    return DIFFICULTIES.find(d => d.id === want) || DIFFICULTIES[0];
  }
  function setDifficulty(id) {
    try { localStorage.setItem(DIFFICULTY_KEY, difficulty(id).id); } catch (e) { /* storage blocked */ }
  }

  // Golden ornaments found (port3d/ornaments.js): kept apart from the save, so a death or a load never loses one.
  const ORNAMENTS_KEY = 'we_ornaments';
  function ornaments() {
    try { const list = JSON.parse(localStorage.getItem(ORNAMENTS_KEY)); return Array.isArray(list) ? list : []; } catch (e) { return []; }
  }
  function addOrnament(id) {
    const list = ornaments();
    if (!list.includes(id)) list.push(id);
    try { localStorage.setItem(ORNAMENTS_KEY, JSON.stringify(list)); } catch (e) { /* storage blocked */ }
    return list;
  }
  function clearOrnaments() {
    try { localStorage.removeItem(ORNAMENTS_KEY); } catch (e) { /* storage blocked */ }
  }

  // Validate the entire external snapshot before handing anything to a restore
  // function. Rebuild each record so Object.assign in callers sees known fields
  // only, including guards, ammo and combat stats.
  const record = x => x !== null && typeof x === 'object' && !Array.isArray(x);
  const number = x => typeof x === 'number' && Number.isFinite(x);
  const count = x => Number.isSafeInteger(x) && x >= 0;
  const string = x => typeof x === 'string';
  const boolean = x => typeof x === 'boolean';
  const list = check => x => Array.isArray(x) && x.every(check);
  function fields(source, schema) {
    if (!record(source)) throw new Error('Invalid save record');
    const out = {};
    for (const [key, check] of Object.entries(schema)) {
      if (!Object.hasOwn(source, key)) continue;
      if (!check(source[key])) throw new Error('Invalid save field: ' + key);
      out[key] = source[key];
    }
    return out;
  }
  function required(source, keys) {
    if (!record(source) || keys.some(key => !Object.hasOwn(source, key))) throw new Error('Incomplete save');
  }
  const strings = list(string);
  const ammoSchema = {coal: count, present: count, cookie: count, dust: count, flare: count};
  function clean(snap) {
    required(snap, ['v', 'floor']);
    if (snap.v !== SAVE_VERSION || IS_3D !== Object.hasOwn(snap, 'levelState')) throw new Error('Wrong save schema');
    const out = fields(snap, {v: x => x === SAVE_VERSION, savedAt: count, floor: count,
      difficulty: x => DIFFICULTIES.some(d => d.id === x),
      bagId: string, baggedGuardIds: strings, kitsTaken: strings, heard: strings,
      litBag: string,   // playtest 5 (3D): the save chimney lit last, which a level checkpoint behind it may not displace
      moves: list(x => ALL_MOVES.includes(x)), banked: strings,
      x: number, y: number, score: number, lives: count,
      flags: strings, triggered: strings, found: strings, complete: strings});
    if (typeof Levels !== 'undefined' && out.floor >= Levels.LEVELS.length) throw new Error('Unknown floor');
    if (Object.hasOwn(snap, 'ammo')) out.ammo = fields(snap.ammo, ammoSchema);
    if (IS_3D) {
      required(snap.levelState, ['floor', 'x', 'y']);
      out.levelState = fields(snap.levelState, {floor: string, x: number, y: number,
        flags: strings, triggered: strings, codes: strings, evidence: strings,
        doors: list(x => Array.isArray(x) && x.length === 2 && x.every(count)),
        mode: x => ['sneak', 'finale'].includes(x)});
      if (Object.hasOwn(snap, 'combat')) {
        out.combat = fields(snap.combat, {pickups: list(count), sackLoad: count, slamHits: count,
          shivBodies: strings});   // task 237: the guard ids the candy cane shiv left dead on the deck (their bodies stay)
        if (Object.hasOwn(snap.combat, 'ammo')) out.combat.ammo = fields(snap.combat.ammo, ammoSchema);
        if (Object.hasOwn(snap.combat, 'stats')) out.combat.stats = fields(snap.combat.stats,
          {time: number, score: number, kills: count, knockouts: count, alerts: count, wrongKills: count,
            lethal: count});   // playtest 5: real deaths only (the rank's); `kills` is every hostile taken out for good
      }
      if (Object.hasOwn(snap, 'guards')) {
        if (!Array.isArray(snap.guards)) throw new Error('Invalid guards');
        out.guards = snap.guards.map(g => {
          required(g, ['id', 'x', 'y', 'angle', 'state', 'hp', 'timer', 'bagged', 'found', 'dormant']);
          return fields(g, {id: string, x: number, y: number, angle: number, hp: number,
            state: x => ['patrol', 'eating', 'greedy', 'spotted', 'radio', 'chase', 'held', 'ko', 'dead',
              'suspicious', 'retreat', 'search', 'boxcheck', 'investigate', 'toalarm', 'pressing', 'hold', 'returning'].includes(x),
            timer: x => x === null || number(x), bagged: boolean, found: boolean, dormant: boolean});
        });
      }
    } else {
      required(snap, ['x', 'y', 'score', 'lives', 'flags', 'triggered', 'found', 'complete']);
    }
    return out;
  }

  // Invalid data never replaces a good save. Legacy saves are read only by
  // their matching game; new writes always use separate slots.
  function store(snap) {
    try {
      const saved = clean({...snap, difficulty: difficulty().id, v: SAVE_VERSION, savedAt: Date.now()});
      localStorage.setItem(SAVE_KEY, JSON.stringify(saved));
      return true;
    } catch (e) { return false; }
  }

  function load() {
    try {
      const raw = localStorage.getItem(SAVE_KEY) ?? localStorage.getItem('wolfepstein.save');
      const snap = clean(JSON.parse(raw));
      if (snap.difficulty) setDifficulty(snap.difficulty);   // a loaded game keeps the difficulty it was played on
      return snap;
    } catch (e) { return null; }
  }

  function clear() {
    try {
      localStorage.removeItem(SAVE_KEY);
      // Clear a matching legacy slot too, so Continue cannot resurrect it.
      try { clean(JSON.parse(localStorage.getItem('wolfepstein.save'))); localStorage.removeItem('wolfepstein.save'); }
      catch (e) { /* absent or belongs to the other game */ }
    } catch (e) { /* storage blocked */ }
  }
  // Console hook for players: run clearWolfepsteinSave() to forget this game's save.
  window.clearWolfepsteinSave = clear;

  // Mrs. Claus's line for this save (dialogue.js, contacts.mrs_claus.saves).
  let said = 0;
  function proverb() {
    const lines = (typeof Dialogue !== 'undefined' && Dialogue.contacts && Dialogue.contacts.mrs_claus &&
      Dialogue.contacts.mrs_claus.saves) || ['Sit up straight. Then pick a kit.'];
    return lines[said++ % lines.length];
  }

  return { MOVES, ALL_MOVES, KITS, DIFFICULTIES, difficulty, setDifficulty, ornaments, addOrnament, clearOrnaments, applyKit, store, load, clear, proverb, SAVE_KEY };
})();
