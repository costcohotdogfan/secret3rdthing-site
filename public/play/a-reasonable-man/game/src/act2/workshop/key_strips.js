// Bay 2 key strips: short lengths of embossed label tape stuck round the bench, one for each key or mouse
// button that does something on the sheet that is up. Which strips are showing is worked out here from where
// the bench is. The words on them come from data/act2.json (workshop.keys); nothing is spelled in this file.
//
// No DOM. The painter takes a canvas context in sheet space (the bench canvas, 960 x 540).

const MONO = '"Courier New", Consolas, monospace';
const INK = '#05080c';
const TAPE = '#131b26';
const TAPE_EDGE = '#3a4a60';
const CAP = '#26344a';
const CAP_EDGE = '#5d7190';
const EMBOSS = '#f1eee2';
const SAYS = 'rgba(217, 227, 238, 0.84)';

export const KEY_STRIP = { h: 15, pad: 5, gap: 7, size: 11 };

/**
 * Which list of strips goes with what is on the bench right now, or null for none.
 *
 *   where: {
 *     stage,        the sheet that is up ('spec' | 'strip' | 'hang' | 'weld' | 'pour' | 'wire')
 *     stripDone,    the frame is bare
 *     hangPhase,    'hoist' | 'bolt' | 'done' while the sheet is Hang & bolt
 *     welding,      a seam is under the rod (not the overview of the finished shell)
 *     pourDone,     every bag is in
 *     boardLive,    the junction board is on the sheet and still has lugs to land
 *   }
 *
 * The spec sheet has no keys of its own, and neither has anything that is finished.
 */
export function keyStripId(where = {}) {
  const { stage } = where;
  if (stage === 'strip') return where.stripDone ? null : 'strip';
  if (stage === 'hang') return where.hangPhase === 'hoist' ? 'hoist' : where.hangPhase === 'bolt' ? 'bolt' : null;
  if (stage === 'weld') return where.welding ? 'weld' : null;
  if (stage === 'pour') return where.pourDone ? null : 'pour';
  if (stage === 'wire') return where.boardLive ? 'board' : null;
  return null;
}

/**
 * The strips of one list, as [{ key, does, when }], with {name} filled from `vars`. `when` names the moment a
 * strip's job can be done ("ready": the sheet will pin), or is null. Anything malformed is left off.
 */
export function keyStripsFor(keys, id, vars = {}) {
  const list = id && keys && Array.isArray(keys[id]) ? keys[id] : [];
  const fill = (text) => String(text).replace(/\{(\w+)\}/g, (whole, name) => (name in vars ? String(vars[name]) : whole));
  return list
    .filter((strip) => strip && typeof strip.key === 'string' && strip.key.trim() && typeof strip.does === 'string' && strip.does.trim())
    .map((strip) => ({
      key: fill(strip.key).trim(),
      does: fill(strip.does).trim(),
      when: typeof strip.when === 'string' && strip.when ? strip.when : null,
    }));
}

/** The same strips as one plain sentence, for the sheet's label: "A / D: Trolley. W / S: Chain." */
export function keyStripText(strips) {
  return (strips || []).map(({ key, does }) => `${key}: ${does}.`).join(' ');
}

function measure(ctx, strip) {
  ctx.font = `bold ${KEY_STRIP.size}px ${MONO}`;
  const keyW = Math.ceil(ctx.measureText(strip.key.toUpperCase()).width) + 8;
  const doesW = Math.ceil(ctx.measureText(strip.does.toUpperCase()).width);
  return { keyW, doesW, w: KEY_STRIP.pad + keyW + 6 + doesW + KEY_STRIP.pad };
}

/**
 * Where each strip goes. `at` is the top-left of the first one. In a row they run left to right and wrap
 * before `maxX`; in a column they stack. Returns [{ ...strip, x, y, w, h, keyW }].
 */
export function layoutKeyStrips(ctx, strips, at = {}) {
  const { x = 0, y = 0, column = false, maxX = 948 } = at;
  const out = [];
  let cx = x;
  let cy = y;
  for (const strip of strips || []) {
    const m = measure(ctx, strip);
    if (!column && cx > x && cx + m.w > maxX) {
      cx = x;
      cy += KEY_STRIP.h + 4;
    }
    out.push({ ...strip, x: cx, y: cy, w: m.w, h: KEY_STRIP.h, keyW: m.keyW });
    if (column) cy += KEY_STRIP.h + 4;
    else cx += m.w + KEY_STRIP.gap;
  }
  return out;
}

/**
 * Draws the strips. view: {
 *   strips,        [{ key, does, when }]
 *   at,            { x, y, column, maxX } as layoutKeyStrips
 *   alpha,         0..1, how much of them is there (default 1)
 *   now,           the moments that are true right now (['ready']): a strip whose `when` is one of them lights
 *   litColour,     what it lights in
 * }
 */
export function paintKeyStrips(ctx, view = {}) {
  const { strips = [], alpha = 1, now = [], litColour = '#7fe08a' } = view;
  if (!strips.length || alpha <= 0.01) return [];
  const placed = layoutKeyStrips(ctx, strips, view.at);
  const { h, pad, size } = KEY_STRIP;
  ctx.save();
  ctx.globalAlpha *= Math.min(1, alpha);
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.font = `bold ${size}px ${MONO}`;
  ctx.lineJoin = 'miter';
  const column = Boolean(view.at && view.at.column);
  placed.forEach((s, i) => {
    const on = Boolean(s.when) && now.includes(s.when);
    // Stuck down by hand: no two of them sit quite in line (off the row, or off the column's edge).
    const x = s.x + (column && i % 2 ? 2 : 0);
    const y = s.y + (!column && i % 2 ? 1 : 0);
    ctx.fillStyle = INK;
    ctx.fillRect(x - 2, y - 2, s.w + 4, h + 4);
    ctx.fillStyle = TAPE;
    ctx.fillRect(x, y, s.w, h);
    // The gloss along the top of the tape, and the bite the cutter leaves at each end.
    ctx.fillStyle = on ? litColour : TAPE_EDGE;
    ctx.fillRect(x, y, s.w, 1);
    ctx.fillStyle = INK;
    ctx.fillRect(x, y + h - 3, 2, 3);
    ctx.fillRect(x + s.w - 2, y, 2, 3);
    // The key itself stands proud, the way the letters do.
    ctx.fillStyle = CAP_EDGE;
    ctx.fillRect(x + pad - 1, y + 2, s.keyW + 2, h - 4);
    ctx.fillStyle = CAP;
    ctx.fillRect(x + pad, y + 3, s.keyW, h - 6);
    ctx.fillStyle = on ? litColour : EMBOSS;
    ctx.fillText(s.key.toUpperCase(), x + pad + 4, y + h / 2 + 0.5);
    ctx.fillStyle = on ? litColour : SAYS;
    ctx.fillText(s.does.toUpperCase(), x + pad + s.keyW + 6, y + h / 2 + 0.5);
  });
  ctx.restore();
  return placed;
}
