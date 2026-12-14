// Task 180: the loader for Luke's sprite pack (assets/sprites_luke, SPRITES.md).
//
// It reads sprites.json: the copy tools/pack_sprites.py puts, verbatim, in
// pack/manifest.js (window.SPRITE_PACK.manifest), because fetch() and WebGL
// textures from PNG files don't work when the game is opened by double-click
// (file://). Each sheet is a pack/<name>.js holding a data URI; they are added
// as <script> tags here, Santa's walk first. Nothing waits on the pack: a sheet
// that hasn't arrived (or failed) simply isn't drawn yet, and sprites3d.js keeps
// the old models for that character until its sheets are in.
//
// Not every sheet comes with the page (2026-12-13, the web build's cold load). The first-person
// sheets ('fp/...': the mercenaries' looks and walks, the Dock Manager's seven stages, and their
// relief) are 40% of the pack and nothing draws them before the first first-person room, so they
// are LATE: fetched one at a time in the background from the player's first key, click, touch or
// pad press, and at once, a whole look together, if the game asks for one sooner (sheet(), relief()
// or draft() on its key: sprites3d.js asks every frame it wants to draw one, and draws the
// overhead art until it is in, as it always has for a sheet that is still loading).
// #pack=all in the address fetches everything with the page, as before.
//
//   SpritePack.manifest            sprites.json
//   SpritePack.sheet('santa/walk') {key, image, w, h, cell: [w, h], cols, rows, ready}
//   SpritePack.cell(sheet, col, row)        the frame's rect in the packed sheet, pixels
//   SpritePack.col(sheet, 'release')        a column by its sprites.json name
//   SpritePack.item('coal_lump')            {x, y, w, h} in the 'items' sheet
//   SpritePack.ready                        a promise: every sheet that comes with the page loaded or failed
//   SpritePack.all()                        fetches the late sheets now; a promise: every sheet loaded or failed
//   SpritePack.stream()                     starts the late sheets coming in the background (the first input does)
//   SpritePack.status()                     {total, loaded, failed: [keys], late, asked}
//
// Task 181: beside each sheet the pack carries a relief sheet ('santa/walk@n': a normal in red and
// green, height and a baked-light bit in blue) and two DRAFT rows ('santa/walk@draft': straight
// toward the camera, straight away; stand-ins until Luke draws them), each with its own relief.
//   SpritePack.relief('santa/walk')         the relief sheet, or null
//   SpritePack.draft('santa/walk')          the DRAFT rows' sheet, or null
//   SpritePack.reliefInfo                   {height_max, normal_step}
window.SpritePack = (function () {
  'use strict';
  const P = window.SPRITE_PACK || null;
  const base = (window.WE_ASSET_BASE || '') + 'assets/sprites_luke/';
  const sheets = new Map(), failed = [];
  let done = null, doneAll = null, streaming = false, inFlight = null;
  const ready = new Promise(resolve => { done = resolve; }), everything = new Promise(resolve => { doneAll = resolve; });
  // Which sheets wait (see the top of the file), and the look each belongs to: 'fp/merc_beard_nvg_walk@n' -> 'fp/merc_beard_nvg',
  // 'fp/dock_manager_s3' -> 'fp/dock_manager'. Asking for one fetches its whole look, so a walk or the next stage is never a step behind.
  const EAGER = /[?&#]pack=all\b/.test(location.search + location.hash);
  const isLate = key => !EAGER && key.startsWith('fp/');
  const lookOf = key => key.split('@')[0].replace(/_walk$/, '').replace(/_s\d+$/, '');
  function status() {
    const all = [...sheets.values()];
    return {total: all.length, loaded: all.filter(s => s.ready).length, failed: failed.slice(), late: all.filter(s => s.late).length, asked: all.filter(s => s.asked).length};
  }
  function settle(s) {
    if (s.settled) return;
    s.settled = true;
    let page = true, every = true;
    for (const o of sheets.values()) if (!o.settled) { every = false; if (!o.late) page = false; }
    if (page) done(status());
    if (every) doneAll(status());
    if (s === inFlight) { inFlight = null; pump(); }
  }
  function fail(s) { if (s.settled) return; s.failed = true; failed.push(s.key); settle(s); }
  function fetchSheet(s) {
    if (s.asked) return;
    s.asked = true;
    const tag = document.createElement('script');
    tag.src = base + 'pack/' + s.file; tag.async = true;
    tag.onerror = () => fail(s);
    document.head.appendChild(tag);
  }
  // the late sheets, one at a time, art before relief: quiet enough to share the line with a video or the music
  function pump() {
    if (!streaming || inFlight) return;
    const rest = [...sheets.values()].filter(s => !s.asked);
    if (!rest.length) return;
    inFlight = rest.find(s => !s.key.includes('@')) || rest[0];
    fetchSheet(inFlight);
  }
  function stream() { if (!streaming) { streaming = true; pump(); } }
  function all() { for (const s of sheets.values()) fetchSheet(s); return everything; }

  // sprites.json's own description of a sheet: column and row names.
  function describe(key) {
    const M = P.manifest, [char, anim] = key.split('/'), extra = P.sheets[key];
    if (extra && extra.of) {   // a relief sheet or the DRAFT rows: laid out like the sheet it belongs to
      const of = describe(extra.of);
      return {...of, rows: extra.rows || of.rows, source: null, of: extra.of, kind: extra.kind};
    }
    const d = M.characters[char] && M.characters[char][anim];
    if (d) return {cols: d.cols, rows: d.rows, source: d.file, sourceCell: d.cell};
    if (char === 'fp' && P.fp && P.fp.walk_sheets && anim.endsWith('_walk') && P.fp.walk_sheets[anim.slice(0, -5)])   // task 206: the walk in eight facings
      return {cols: P.fp.walk.cols, rows: P.fp.walk.rows, source: P.fp.walk_sheets[anim.slice(0, -5)].file, sourceCell: P.fp.cell};
    if (char === 'fp' && P.fp && P.fp.anim_sheets && P.fp.anim_sheets[anim]) return {cols: P.fp.anim.cols, rows: P.fp.anim.rows, source: P.fp.anim_sheets[anim].file, sourceCell: P.fp.cell};   // task 235: animated sheets (the dock manager)
    if (char === 'fp' && P.fp && P.fp.sheets[anim]) return {cols: P.fp.cols, rows: P.fp.rows, source: P.fp.sheets[anim].file, sourceCell: P.fp.cell};   // task 205: the first-person sheets (rows are animations)
    if (char === 'drop' && P.drop && P.drop[anim] && P.drop[anim].file) return {cols: P.drop[anim].cols, rows: P.drop[anim].rows, source: P.drop[anim].file, sourceCell: P.drop[anim].cell};   // task 207: The Drop's art
    if (char === 'fx' && M.fx && M.fx[anim]) return {cols: M.fx[anim].cols, rows: M.fx[anim].rows, source: M.fx[anim].file, sourceCell: M.fx[anim].cell};   // task 201: overlay effects
    if (key === 'items') return {cols: M.items_sheet.cols, rows: M.items_sheet.rows, source: M.items_sheet.file, sourceCell: M.items_sheet.cell};
    return {cols: 3, rows: 1, source: null, sourceCell: null};   // the crates' faces: top, left, right
  }
  if (P) for (const [key, s] of Object.entries(P.sheets)) {
    sheets.set(key, {key, file: s.file, w: s.w, h: s.h, cell: s.cell, ...describe(key), image: null, ready: false, failed: false,
      late: isLate(key), look: lookOf(key), asked: false, settled: false});
  }
  // A pack file calls this with its sheet.
  function add(key, uri) {
    const s = sheets.get(key);
    if (!s) return;
    const img = new Image();
    img.onload = () => { s.image = img; s.ready = true; settle(s); };
    img.onerror = () => fail(s);
    img.src = uri;
  }
  function load() {
    if (!P || !sheets.size) { done(status()); doneAll(status()); return; }
    const first = ['santa/walk', 'santa/sneak'], rank = k => first.includes(k) ? 0 : k.includes('@') ? 2 : 1;   // Santa, then the art, then relief and DRAFT rows
    const keys = [...sheets.keys()].filter(k => !sheets.get(k).late).sort((a, b) => rank(a) - rank(b));
    if (!keys.length) done(status());
    for (const key of keys) fetchSheet(sheets.get(key));
    // A connected pad can be idle or in another tab. gamepad.js signals actual input.
    for (const type of ['keydown', 'pointerdown', 'touchstart']) window.addEventListener(type, stream, {capture: true, passive: true});
  }
  // A late sheet the game asks for before its turn: its whole look, now.
  function sheet(key) {
    const s = sheets.get(key) || null;
    if (s && s.late && !s.demanded) {
      s.demanded = true;   // the stream may already have asked for this one, but not its companions
      for (const o of sheets.values()) if (o.look === s.look) fetchSheet(o);
    }
    return s;
  }
  const count = v => Array.isArray(v) ? v.length : v;
  function cell(s, col, row) {
    if (!s || col < 0 || row < 0 || col >= count(s.cols) || row >= count(s.rows)) return null;
    return {x: col * s.cell[0], y: row * s.cell[1], w: s.cell[0], h: s.cell[1]};
  }
  const col = (s, name) => s && Array.isArray(s.cols) ? s.cols.indexOf(name) : -1;
  function item(name) {
    const r = P && P.items[name];
    return r ? {x: r[0], y: r[1], w: r[2], h: r[3]} : null;
  }
  const relief = key => sheet(key + '@n'), draft = key => sheet(key + '@draft');
  return {add, load, sheet, cell, col, item, status, ready, all, stream, base, count, relief, draft,
    get fp() { return P && P.fp ? {...P.fp, names: Object.keys(P.fp.sheets)} : null; },
    get reliefInfo() { return (P && P.relief) || {height_max: 12, normal_step: 8}; }, get draftInfo() { return (P && P.draft) || null; },
    get ok() { return !!P; }, get manifest() { return P ? P.manifest : null; }, get scale() { return P ? P.scale : .5; },
    get palette() { return P ? P.palette.map(h => parseInt(h, 16)) : []; }, get keys() { return [...sheets.keys()]; }};
}());
SpritePack.load();
