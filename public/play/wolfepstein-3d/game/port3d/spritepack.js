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
//   SpritePack.manifest            sprites.json
//   SpritePack.sheet('santa/walk') {key, image, w, h, cell: [w, h], cols, rows, ready}
//   SpritePack.cell(sheet, col, row)        the frame's rect in the packed sheet, pixels
//   SpritePack.col(sheet, 'release')        a column by its sprites.json name
//   SpritePack.item('coal_lump')            {x, y, w, h} in the 'items' sheet
//   SpritePack.ready                        a promise: every sheet loaded or failed
//   SpritePack.status()                     {total, loaded, failed: [keys]}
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
  let pending = 0, done = null;
  const ready = new Promise(resolve => { done = resolve; });
  const settle = () => { if (--pending <= 0) done(status()); };
  function status() { return {total: sheets.size, loaded: [...sheets.values()].filter(s => s.ready).length, failed: failed.slice()}; }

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
    sheets.set(key, {key, file: s.file, w: s.w, h: s.h, cell: s.cell, ...describe(key), image: null, ready: false, failed: false});
  }
  // A pack file calls this with its sheet.
  function add(key, uri) {
    const s = sheets.get(key);
    if (!s) return;
    const img = new Image();
    img.onload = () => { s.image = img; s.ready = true; settle(); };
    img.onerror = () => { s.failed = true; failed.push(key); settle(); };
    img.src = uri;
  }
  function load() {
    if (!P) { done(status()); return; }
    const first = ['santa/walk', 'santa/sneak'], rank = k => first.includes(k) ? 0 : k.includes('@') ? 2 : 1;   // Santa, then the art, then relief and DRAFT rows
    const keys = [...sheets.keys()].sort((a, b) => rank(a) - rank(b));
    pending = keys.length;
    for (const key of keys) {
      const s = sheets.get(key), tag = document.createElement('script');
      tag.src = base + 'pack/' + s.file; tag.async = true;
      tag.onerror = () => { s.failed = true; failed.push(key); settle(); };
      document.head.appendChild(tag);
    }
  }
  const sheet = key => sheets.get(key) || null;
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
  const relief = key => sheets.get(key + '@n') || null, draft = key => sheets.get(key + '@draft') || null;
  return {add, load, sheet, cell, col, item, status, ready, base, count, relief, draft,
    get fp() { return P && P.fp ? {...P.fp, names: Object.keys(P.fp.sheets)} : null; },
    get reliefInfo() { return (P && P.relief) || {height_max: 12, normal_step: 8}; }, get draftInfo() { return (P && P.draft) || null; },
    get ok() { return !!P; }, get manifest() { return P ? P.manifest : null; }, get scale() { return P ? P.scale : .5; },
    get palette() { return P ? P.palette.map(h => parseInt(h, 16)) : []; }, get keys() { return [...sheets.keys()]; }};
}());
SpritePack.load();
