// Bay 2, hanging plate alone: how the hoist and the bolt pattern are drawn, and where a bolt is on the sheet.
//
// The rules live in hang_logic.js; the words come from data/act2.json (workshop.hang). The machine itself is
// drawn by the bench before either painter runs. Sheet space is the bench canvas, 960 x 540.

import { cel } from './cel.js';
import { HANG_VIEW } from './hang_logic.js';
import { drawHarveyFigure, HARVEY_FIGURE_SIZE } from '../../harvey.js';

const MONO = '"Courier New", Consolas, monospace';
const TAU = Math.PI * 2;
const GOOD = '#7fe08a';
const WARN = '#f2b01e';
const BAD = '#ef6a55';

// The close-up of one pinned sheet, face on.
export const BOLT_VIEW = { cx: 392, cy: 276, level: { x: 806, y: 214, r: 78, unit: 30 } };

function plateFace(plate) {
  // A side sheet keeps its own proportions; a roof sheet is seen from above, long and narrow.
  const aspect = plate.kind === 'roof' ? 2.5 : Math.max(0.9, Math.min(1.9, plate.w / Math.max(1, plate.h)));
  const h = plate.kind === 'roof' ? 220 : 300;
  const w = Math.min(540, Math.round(h * aspect));
  return { x: BOLT_VIEW.cx - w / 2, y: BOLT_VIEW.cy - h / 2, w, h };
}

// Sheet coordinates of bolt `index` on the pinned sheet's face.
export function boltCenter(plate, index) {
  const face = plateFace(plate);
  const [px, py] = plate.bolts.positions[index] || [0, 0];
  return [BOLT_VIEW.cx + px * (face.w / 2 - 46), BOLT_VIEW.cy + py * (face.h / 2 - 44)];
}

export function boltAt(plate, x, y, reach = 30) {
  let best = -1;
  let bestD = reach;
  plate.bolts.positions.forEach((_, i) => {
    const [bx, by] = boltCenter(plate, i);
    const d = Math.hypot(x - bx, y - by);
    if (d <= bestD) { best = i; bestD = d; }
  });
  return best;
}

function poly(ctx, pts) {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
}

function label(ctx, text, x, y, colour, size = 12, align = 'left', bold = false) {
  ctx.font = `${bold ? 'bold ' : ''}${size}px ${MONO}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = cel.ink;
  ctx.fillText(text, x + 1, y + 1);
  ctx.fillStyle = colour;
  ctx.fillText(text, x, y);
}

function insidePoly(pts, x, y) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i];
    const [xj, yj] = pts[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

// Where the bolt holes sit on a sheet as it hangs on the machine. A cut corner pulls its hole in toward the
// middle until the hole (and a little steel round it) is on the sheet.
function sheetHoles(plate) {
  if (plate.holes) return plate.holes;
  plate.holes = plate.bolts.positions.map(([px, py]) => {
    for (let k = 1; k > 0.1; k -= 0.06) {
      const x = px * (plate.w / 2 - 12) * k;
      const y = py * (plate.h / 2 - 11) * k;
      const clear = [[0, 0], [7, 0], [-7, 0], [0, 7], [0, -7]].every(([dx, dy]) => insidePoly(plate.poly, x + dx, y + dy));
      if (clear) return [x, y];
    }
    return [0, 0];
  });
  return plate.holes;
}

// A steel sheet: cut outline, a light top edge, mill scale, and the holes round its edge.
function drawSheet(ctx, plate, { lit = 0, bolts = 'none', dim = false } = {}) {
  const pts = plate.poly;
  ctx.save();
  poly(ctx, pts);
  const top = -plate.h / 2;
  const grad = ctx.createLinearGradient(0, top, 0, plate.h / 2);
  grad.addColorStop(0, dim ? '#7f91a8' : cel.steelLight);
  grad.addColorStop(0.2, cel.steel);
  grad.addColorStop(1, cel.steelDark);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.clip();
  // Mill scale, the same every frame.
  let seed = (plate.id.length * 7919 + Math.round(plate.w)) >>> 0;
  const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  ctx.strokeStyle = 'rgba(16, 22, 30, 0.3)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  const streaks = Math.max(6, Math.round((plate.w * plate.h) / 1300));
  for (let i = 0; i < streaks; i++) {
    const x = -plate.w / 2 + rnd() * plate.w;
    const y = -plate.h / 2 + rnd() * plate.h;
    ctx.moveTo(x, y);
    ctx.lineTo(x + 10 + rnd() * 46, y);
  }
  ctx.stroke();
  if (lit > 0) {
    ctx.fillStyle = `rgba(255, 244, 200, ${0.5 * lit})`;
    ctx.fillRect(-plate.w / 2, -plate.h / 2, plate.w, plate.h);
  }
  ctx.restore();
  ctx.lineJoin = 'round';
  poly(ctx, pts);
  ctx.strokeStyle = cel.ink;
  ctx.lineWidth = 3;
  ctx.stroke();
  // The top edge catches the bulb.
  ctx.strokeStyle = 'rgba(217, 227, 238, 0.7)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-plate.w / 2 + 4, -plate.h / 2 + 3);
  ctx.lineTo(plate.w / 2 - 6, -plate.h / 2 + 3);
  if (plate.kind !== 'roof') ctx.stroke();

  if (bolts === 'none' || plate.kind === 'roof') return;
  // Bolt holes round the sheet, where the close-up has them.
  sheetHoles(plate).forEach(([x, y], i) => {
    const full = plate.bolts.isFull(i);
    const some = plate.bolts.tension[i] > 0;
    ctx.fillStyle = cel.ink;
    ctx.beginPath();
    ctx.arc(x, y, 4.2, 0, TAU);
    ctx.fill();
    ctx.fillStyle = bolts === 'all' || full ? '#c9d4df' : some ? '#8d99a6' : '#1b2330';
    ctx.beginPath();
    ctx.arc(x, y, 2.6, 0, TAU);
    ctx.fill();
  });
}

function drawBeam(ctx, labels) {
  const g = HANG_VIEW;
  const y = g.beamY;
  // Wall brackets and the I-beam.
  for (const bx of [g.minX - 52, g.maxX + 30]) {
    ctx.fillStyle = cel.ink;
    ctx.fillRect(bx - 3, y - 30, 28, 40);
    ctx.fillStyle = cel.steelDark;
    ctx.fillRect(bx, y - 27, 22, 34);
  }
  ctx.fillStyle = cel.ink;
  ctx.fillRect(g.minX - 44, y - 17, g.maxX - g.minX + 88, 20);
  ctx.fillStyle = cel.steel;
  ctx.fillRect(g.minX - 42, y - 15, g.maxX - g.minX + 84, 4);
  ctx.fillStyle = cel.steelDark;
  ctx.fillRect(g.minX - 42, y - 11, g.maxX - g.minX + 84, 8);
  ctx.fillStyle = cel.steelLight;
  ctx.fillRect(g.minX - 42, y - 3, g.maxX - g.minX + 84, 4);
  // End stops
  ctx.fillStyle = cel.tungstenDeep;
  ctx.fillRect(g.minX - 22, y - 2, 8, 10);
  ctx.fillRect(g.maxX + 14, y - 2, 8, 10);
  label(ctx, String(labels.hoistLabel || '').toUpperCase(), g.minX - 36, y - 30, 'rgba(217, 227, 238, 0.62)', 11);
}

function drawChain(ctx, x0, y0, x1, y1) {
  const len = Math.hypot(x1 - x0, y1 - y0);
  const links = Math.max(2, Math.round(len / 9));
  ctx.lineCap = 'round';
  ctx.strokeStyle = cel.ink;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();
  for (let i = 0; i < links; i++) {
    const a = i / links;
    const b = (i + 0.72) / links;
    ctx.strokeStyle = i % 2 ? '#9aa7b6' : '#c9d4df';
    ctx.lineWidth = i % 2 ? 1.6 : 2.6;
    ctx.beginPath();
    ctx.moveTo(x0 + (x1 - x0) * a, y0 + (y1 - y0) * a);
    ctx.lineTo(x0 + (x1 - x0) * b, y0 + (y1 - y0) * b);
    ctx.stroke();
  }
}

function drawHook(ctx, x, y, angle) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = cel.ink;
  ctx.fillRect(-6, -9, 12, 11);
  ctx.fillStyle = cel.tungsten;
  ctx.fillRect(-4, -7, 8, 7);
  ctx.strokeStyle = cel.ink;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(0, 6, 6, -Math.PI * 0.5, Math.PI * 0.95);
  ctx.stroke();
  ctx.strokeStyle = '#c9d4df';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.arc(0, 6, 6, -Math.PI * 0.5, Math.PI * 0.95);
  ctx.stroke();
  ctx.restore();
}

function drawRack(ctx, job, labels) {
  const g = HANG_VIEW;
  const x = g.rackX + 58;
  const floor = g.floorY;
  // An A-frame against the wall, with the sheets still to hang leaning on it.
  ctx.strokeStyle = cel.ink;
  ctx.lineWidth = 9;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - 4, floor);
  ctx.lineTo(x + 24, floor - 190);
  ctx.lineTo(x + 52, floor);
  ctx.moveTo(x + 6, floor - 70);
  ctx.lineTo(x + 42, floor - 70);
  ctx.stroke();
  ctx.strokeStyle = cel.paintDark;
  ctx.lineWidth = 5;
  ctx.stroke();
  const waiting = job.plates.filter((p) => p.state === 'racked');
  waiting.forEach((p, i) => {
    const tall = Math.min(176, p.kind === 'roof' ? p.w : p.h);
    const bx = x - 10 - i * 9;
    ctx.fillStyle = cel.ink;
    poly(ctx, [[bx - 3, floor + 2], [bx + 5, floor + 2], [bx + 5 + tall * 0.13, floor - tall - 2], [bx - 3 + tall * 0.13, floor - tall - 2]]);
    ctx.fill();
    ctx.fillStyle = i % 2 ? cel.steel : cel.steelLight;
    poly(ctx, [[bx - 1, floor], [bx + 3, floor], [bx + 3 + tall * 0.13, floor - tall], [bx - 1 + tall * 0.13, floor - tall]]);
    ctx.fill();
  });
  label(ctx, String(labels.rackLabel || '').toUpperCase(), x + 24, floor + 16, 'rgba(217, 227, 238, 0.62)', 11, 'center');
}

// The gauge that hangs off the beam: three lamps, one for each thing a sheet has to be before it will pin.
// Which of them are lit is HangJob.status() and nothing else, so the gauge can never disagree with the pin.
export const GATE_VIEW = { x: 98, y: 63, h: 22, lamp: 12, text: 22, tail: 9 };
// [the lamp's name in workshop.hang.gate, the part of HangJob.status() that lights it]
const GATE_PARTS = [['aligned', 'aligned'], ['level', 'level'], ['still', 'settled']];

/** The three lamps left to right: [{ id, flag, text, x, w }], each as wide as its caption needs. */
export function gateCells(ctx, labels) {
  const names = labels.gate || {};
  ctx.font = `bold 11px ${MONO}`;
  let x = GATE_VIEW.x;
  return GATE_PARTS.map(([id, flag]) => {
    const text = String(names[id] || id).toUpperCase();
    const w = GATE_VIEW.text + Math.ceil(ctx.measureText(text).width) + GATE_VIEW.tail;
    const cell = { id, flag, text, x, w };
    x += w;
    return cell;
  });
}

// The straps go on before the trolley, so it runs in front of them. The plate goes on last, over everything.
function drawGateStraps(ctx, cells) {
  const g = GATE_VIEW;
  const right = cells[cells.length - 1].x + cells[cells.length - 1].w;
  const top = HANG_VIEW.beamY + 3;
  for (const sx of [g.x + 14, right - 14]) {
    ctx.fillStyle = cel.ink;
    ctx.fillRect(sx - 3, top, 6, g.y - top);
    ctx.fillStyle = cel.steelDark;
    ctx.fillRect(sx - 1, top, 2, g.y - top);
  }
}

/** The gauge itself. `st` is HangJob.status(); `pulse` is 0..1 for the border when all three are lit. */
export function drawGate(ctx, cells, st, pulse = 1) {
  const g = GATE_VIEW;
  const w = cells[cells.length - 1].x + cells[cells.length - 1].w - g.x;
  const mid = g.y + g.h / 2;
  ctx.fillStyle = cel.ink;
  ctx.fillRect(g.x - 3, g.y - 3, w + 6, g.h + 6);
  ctx.fillStyle = '#141c27';
  ctx.fillRect(g.x, g.y, w, g.h);
  ctx.fillStyle = 'rgba(217, 227, 238, 0.2)';
  ctx.fillRect(g.x, g.y, w, 1);
  cells.forEach((cell, i) => {
    const on = Boolean(st[cell.flag]);
    if (i) {
      ctx.fillStyle = cel.ink;
      ctx.fillRect(cell.x - 1, g.y + 3, 2, g.h - 6);
    }
    const lx = cell.x + g.lamp;
    ctx.fillStyle = cel.ink;
    ctx.beginPath(); ctx.arc(lx, mid, 6.5, 0, TAU); ctx.fill();
    ctx.fillStyle = on ? GOOD : '#27303c';
    ctx.beginPath(); ctx.arc(lx, mid, 4.6, 0, TAU); ctx.fill();
    if (on) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
      ctx.beginPath(); ctx.arc(lx - 1.5, mid - 1.5, 1.4, 0, TAU); ctx.fill();
    } else {
      // A lamp that is out is barred as well as dark: the gauge reads without its colours.
      ctx.fillStyle = '#5a6a80';
      ctx.fillRect(lx - 3, mid - 0.75, 6, 1.5);
    }
    label(ctx, cell.text, cell.x + g.text, mid + 0.5, on ? GOOD : 'rgba(217, 227, 238, 0.52)', 11, 'left', true);
  });
  if (st.ready) {
    ctx.strokeStyle = `rgba(127, 224, 138, ${0.45 + 0.55 * pulse})`;
    ctx.lineWidth = 2;
    ctx.strokeRect(g.x - 1, g.y - 1, w + 2, g.h + 2);
  }
}

/**
 * view: {
 *   job,                 HangJob
 *   labels,              workshop.hang
 *   time, reduced,
 *   input,               { dir, chain } what is held right now
 *   manX,                where he is standing (sheet x)
 *   look,                colours for the figure, or null
 *   pinnedAt,            bench time the last sheet was pinned or torqued (for the flash)
 * }
 */
export function paintHoist(ctx, view) {
  const { job, labels = {}, time = 0 } = view;
  const g = HANG_VIEW;
  const rig = job.rig;
  const plate = job.phase === 'hoist' ? job.plate : null;
  const st = job.status();
  const pulse = view.reduced ? 1 : 0.5 + 0.5 * Math.sin(time * 5);
  const gate = plate ? gateCells(ctx, labels) : null;

  drawRack(ctx, job, labels);

  // Sheets that are already on the machine.
  for (const p of job.plates) {
    if (p.state !== 'set' && p.state !== 'torqued') continue;
    const since = time - (p.shownAt || 0);
    ctx.save();
    ctx.translate(p.target[0], p.target[1]);
    drawSheet(ctx, p, { bolts: p.state === 'torqued' ? 'all' : 'some', lit: Math.max(0, 1 - since * 2.2) });
    ctx.restore();
  }

  // Where the sheet on the hook has to go.
  if (plate) {
    const colour = st.ready ? GOOD : st.near ? WARN : 'rgba(164, 238, 240, 0.9)';
    ctx.save();
    ctx.translate(plate.target[0], plate.target[1]);
    ctx.setLineDash([9, 7]);
    ctx.lineDashOffset = view.reduced ? 0 : -time * 14;
    poly(ctx, plate.poly);
    ctx.strokeStyle = cel.ink;
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.strokeStyle = colour;
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = st.ready ? 'rgba(127, 224, 138, 0.14)' : 'rgba(164, 238, 240, 0.07)';
    ctx.fill();
    // A plumb mark in the middle of the outline, and one on the sheet: bring them together.
    ctx.strokeStyle = colour;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-9, 0); ctx.lineTo(9, 0);
    ctx.moveTo(0, -9); ctx.lineTo(0, 9);
    ctx.stroke();
    ctx.restore();
  }

  drawBeam(ctx, labels);
  if (gate) drawGateStraps(ctx, gate);

  // Trolley, chain, hook.
  const [hx, hy] = rig.hook();
  drawChain(ctx, rig.x, g.beamY + 8, hx, hy - 8);
  ctx.fillStyle = cel.ink;
  ctx.fillRect(rig.x - 20, g.beamY - 6, 40, 20);
  ctx.fillStyle = cel.tungstenDeep;
  ctx.fillRect(rig.x - 18, g.beamY - 4, 36, 16);
  ctx.fillStyle = cel.tungsten;
  ctx.fillRect(rig.x - 18, g.beamY - 4, 36, 4);
  for (const wx of [rig.x - 12, rig.x + 12]) {
    ctx.fillStyle = cel.ink;
    ctx.beginPath(); ctx.arc(wx, g.beamY - 6, 5.5, 0, TAU); ctx.fill();
    ctx.fillStyle = '#9aa7b6';
    ctx.beginPath(); ctx.arc(wx, g.beamY - 6, 3, 0, TAU); ctx.fill();
  }

  if (plate) {
    const [lx, ly] = rig.load();
    // The two legs of the sling, from the hook to the top of the sheet.
    const cos = Math.cos(-rig.theta);
    const sin = Math.sin(-rig.theta);
    const corner = (dx) => [lx + dx * cos - (-plate.h / 2) * sin, ly + dx * sin + (-plate.h / 2) * cos];
    const spread = Math.min(plate.w * 0.36, 70);
    for (const dx of [-spread, spread]) {
      const [cx, cy] = corner(dx);
      ctx.strokeStyle = cel.ink;
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(hx, hy + 6); ctx.lineTo(cx, cy); ctx.stroke();
      ctx.strokeStyle = '#d8c27a';
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(hx, hy + 6); ctx.lineTo(cx, cy); ctx.stroke();
    }
    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(-rig.theta);
    drawSheet(ctx, plate, { bolts: 'none' });
    ctx.strokeStyle = st.ready ? GOOD : cel.ink;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-7, 0); ctx.lineTo(7, 0);
    ctx.moveTo(0, -7); ctx.lineTo(0, 7);
    ctx.stroke();
    ctx.restore();
  }
  drawHook(ctx, hx, hy, -rig.theta);

  // The man on the pendant: the only other thing in the bay that moves.
  const scale = 4;
  const manX = Number.isFinite(view.manX) ? view.manX : rig.x + 90;
  const feet = 520;
  const mx = Math.round(manX - (HARVEY_FIGURE_SIZE.w * scale) / 2);
  const my = feet - HARVEY_FIGURE_SIZE.h * scale;
  const facingLeft = rig.x < manX;
  const handX = manX + (facingLeft ? -22 : 22);
  const handY = my + 62;
  // Pendant cable from the trolley down to his hand.
  ctx.strokeStyle = cel.ink;
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(rig.x + 14, g.beamY + 10);
  // It is festooned off the beam, so it leaves the trolley sideways and reaches his hand from above.
  ctx.quadraticCurveTo(handX + (handX > rig.x ? 8 : -8), g.beamY + 40, handX, handY);
  ctx.stroke();
  ctx.strokeStyle = '#d6c64a';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.fillStyle = 'rgba(8, 10, 16, 0.45)';
  ctx.beginPath();
  ctx.ellipse(manX, feet + 2, 34, 7, 0, 0, TAU);
  ctx.fill();
  drawHarveyFigure(ctx, mx, my, scale, view.look || null, { flip: facingLeft });
  // The pendant box, with whichever button he has down lit.
  ctx.fillStyle = cel.ink;
  ctx.fillRect(handX - 7, handY - 4, 14, 24);
  ctx.fillStyle = '#d6c64a';
  ctx.fillRect(handX - 5, handY - 2, 10, 20);
  const held = view.input || {};
  const lamp = (dy, on) => {
    ctx.fillStyle = on ? '#ff5a3c' : '#3a2f12';
    ctx.fillRect(handX - 3, handY + dy, 6, 3);
  };
  lamp(0, held.chain < 0);
  lamp(5, held.chain > 0);
  lamp(10, held.dir < 0);
  lamp(15, held.dir > 0);

  // What the job needs to hear from him next.
  if (plate) {
    const text = st.ready ? labels.readyNote : st.near ? labels.swingNote : null;
    if (text) {
      label(ctx, String(text).toUpperCase(), plate.target[0], Math.max(96, plate.target[1] - plate.h / 2 - 34), st.ready ? GOOD : WARN, 12, 'center', true);
    }
    if (st.ready) {
      ctx.strokeStyle = `rgba(127, 224, 138, ${0.4 + 0.6 * pulse})`;
      ctx.lineWidth = 3;
      ctx.save();
      ctx.translate(plate.target[0], plate.target[1]);
      poly(ctx, plate.poly);
      ctx.stroke();
      ctx.restore();
    }
  }

  // Aligned, level, still: lit one at a time as each comes true. All three, and it will pin.
  if (gate) drawGate(ctx, gate, st, pulse);
}

function hexHead(ctx, x, y, r, angle, fill, edge) {
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = angle + (i / 6) * TAU;
    const px = x + Math.cos(a) * r;
    const py = y + Math.sin(a) * r;
    if (i) ctx.lineTo(px, py);
    else ctx.moveTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = edge;
  ctx.lineWidth = 2.5;
  ctx.stroke();
}

function drawWrench(ctx, x, y, angle, colour) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.lineCap = 'round';
  ctx.strokeStyle = cel.ink;
  ctx.lineWidth = 17;
  ctx.beginPath(); ctx.moveTo(30, 0); ctx.lineTo(132, 0); ctx.stroke();
  ctx.strokeStyle = colour;
  ctx.lineWidth = 11;
  ctx.beginPath(); ctx.moveTo(30, 0); ctx.lineTo(132, 0); ctx.stroke();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(34, -3); ctx.lineTo(124, -3); ctx.stroke();
  // Box end: a ring round the hex, so the head it is turning stays in view. Then the rubber grip.
  ctx.strokeStyle = cel.ink;
  ctx.lineWidth = 13;
  ctx.beginPath(); ctx.arc(0, 0, 22, 0, TAU); ctx.stroke();
  ctx.strokeStyle = colour;
  ctx.lineWidth = 7;
  ctx.beginPath(); ctx.arc(0, 0, 22, 0, TAU); ctx.stroke();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.4)';
  ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.arc(0, 0, 23.5, Math.PI * 1.05, Math.PI * 1.55); ctx.stroke();
  ctx.fillStyle = cel.ink;
  ctx.fillRect(92, -9, 46, 18);
  ctx.fillStyle = cel.chest;
  ctx.fillRect(94, -7, 42, 14);
  ctx.restore();
}

/**
 * view: {
 *   job, labels, time, reduced,
 *   hover,          bolt index under the mouse or the keyboard, or -1
 *   pull,           { index, at, kind: 'pull' | 'bind' | 'seat' } the last thing the wrench did
 * }
 */
export function paintBolting(ctx, view) {
  const { job, labels = {}, time = 0 } = view;
  const plate = job.plate;
  if (!plate) return;
  const bolts = plate.bolts;
  const face = plateFace(plate);
  const pull = view.pull || null;
  const age = pull ? time - pull.at : 9;
  const [ix, iy] = bolts.imbalance();
  const lean = Math.hypot(ix, iy);

  // The bay falls away behind the work.
  ctx.fillStyle = 'rgba(6, 9, 14, 0.82)';
  ctx.fillRect(0, 0, 960, 540);

  // The sheet, cocked a little the way it is being pulled.
  const bindKick = pull && pull.kind === 'bind' && age < 0.3 && !view.reduced ? Math.sin(age * 70) * (1 - age / 0.3) * 5 : 0;
  ctx.save();
  ctx.translate(BOLT_VIEW.cx + ix * 2.4 + bindKick, BOLT_VIEW.cy + iy * 2.4);
  ctx.rotate(ix * 0.006);
  const x0 = -face.w / 2;
  const y0 = -face.h / 2;
  ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
  ctx.fillRect(x0 + 10, y0 + 12, face.w, face.h);
  ctx.fillStyle = cel.ink;
  ctx.fillRect(x0 - 4, y0 - 4, face.w + 8, face.h + 8);
  const grad = ctx.createLinearGradient(0, y0, 0, y0 + face.h);
  grad.addColorStop(0, cel.steelLight);
  grad.addColorStop(0.16, cel.steel);
  grad.addColorStop(1, cel.steelDark);
  ctx.fillStyle = grad;
  ctx.fillRect(x0, y0, face.w, face.h);
  let seed = 977 + plate.id.length * 131;
  const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  ctx.strokeStyle = 'rgba(14, 20, 28, 0.26)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  for (let i = 0; i < 70; i++) {
    const sx = x0 + rnd() * face.w;
    const sy = y0 + rnd() * face.h;
    const len = 14 + rnd() * 70;
    ctx.moveTo(sx, sy);
    ctx.lineTo(Math.min(x0 + face.w, sx + len), sy);
  }
  ctx.stroke();
  ctx.fillStyle = 'rgba(217, 227, 238, 0.5)';
  ctx.fillRect(x0 + 4, y0 + 4, face.w - 8, 3);
  ctx.restore();

  label(ctx, String(plate.label || '').toUpperCase(), BOLT_VIEW.cx, face.y - 26, cel.edge, 14, 'center', true);

  // Bolts
  const legal = new Set(bolts.legalPulls());
  bolts.positions.forEach((_, i) => {
    const [bx, by] = boltCenter(plate, i);
    const t = bolts.tension[i];
    const full = bolts.isFull(i);
    const turning = pull && pull.index === i && pull.kind !== 'bind' && age < 0.2 && !view.reduced ? (1 - age / 0.2) : 0;
    const angle = (t - turning) * (TAU / 6) * 1.5 + i * 0.4;
    // Washer, head, the thread still standing proud.
    ctx.fillStyle = cel.ink;
    ctx.beginPath(); ctx.arc(bx, by, 27, 0, TAU); ctx.fill();
    ctx.fillStyle = full ? '#aab7c4' : '#7d8996';
    ctx.beginPath(); ctx.arc(bx, by, 23, 0, TAU); ctx.fill();
    hexHead(ctx, bx, by, 15, angle, full ? '#e2e9ef' : t > 0 ? '#b3bfcb' : '#8996a3', cel.ink);
    ctx.fillStyle = cel.ink;
    ctx.beginPath(); ctx.arc(bx, by, 4.2 - Math.min(2.2, t * 1.1), 0, TAU); ctx.fill();
    // One pip for every pull it has had.
    for (let k = 0; k < bolts.pulls; k++) {
      const px = bx - (bolts.pulls - 1) * 7 + k * 14;
      ctx.fillStyle = cel.ink;
      ctx.fillRect(px - 6, by + 31, 12, 8);
      ctx.fillStyle = k < t ? (full ? GOOD : WARN) : '#27303c';
      ctx.fillRect(px - 4, by + 33, 8, 4);
    }
    label(ctx, String(i + 1), bx - 30, by - 28, full ? GOOD : cel.edge, 13, 'center', true);
    if (i === view.hover && !full) {
      ctx.strokeStyle = legal.has(i) ? cel.cyanBright : BAD;
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(bx, by, 32, 0, TAU); ctx.stroke();
    }
  });

  // The wrench, on whichever bolt he last put it on (or is about to).
  const on = pull && age < 0.42 ? pull.index : view.hover;
  if (on >= 0 && bolts.positions[on] && !(bolts.isFull(on) && !(pull && pull.index === on && age < 0.42))) {
    const [bx, by] = boltCenter(plate, on);
    const rest = bx < BOLT_VIEW.cx ? Math.PI * 0.82 : Math.PI * 0.18;
    let swing = 0;
    if (pull && pull.index === on && age < 0.3 && !view.reduced) {
      const k = Math.min(1, age / 0.16);
      swing = pull.kind === 'bind' ? Math.sin(k * Math.PI) * 0.12 : (1 - k) * -0.9;
    }
    drawWrench(ctx, bx, by, rest + swing * (bx < BOLT_VIEW.cx ? -1 : 1), pull && pull.kind === 'bind' && age < 0.3 ? '#c7705f' : '#b9c4cf');
  }

  // What the last pull did, drawn over the wrench so it is never hidden by it.
  if (pull && bolts.positions[pull.index]) {
    const [bx, by] = boltCenter(plate, pull.index);
    if (pull.kind === 'bind' && age < 0.5) {
      const k = 1 - age / 0.5;
      ctx.lineCap = 'round';
      ctx.strokeStyle = `rgba(13, 17, 23, ${k})`;
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.moveTo(bx - 20, by - 20); ctx.lineTo(bx + 20, by + 20);
      ctx.moveTo(bx + 20, by - 20); ctx.lineTo(bx - 20, by + 20);
      ctx.stroke();
      ctx.strokeStyle = `rgba(239, 106, 85, ${k})`;
      ctx.lineWidth = 5;
      ctx.stroke();
    }
    if (pull.kind === 'seat' && age < 0.45) {
      const k = 1 - age / 0.45;
      ctx.strokeStyle = `rgba(127, 224, 138, ${k})`;
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(bx, by, 28 + (1 - k) * 22, 0, TAU); ctx.stroke();
    }
  }

  // The level: which way the sheet is cocked, and how far it will go before a nut binds.
  const lv = BOLT_VIEW.level;
  ctx.fillStyle = cel.ink;
  ctx.beginPath(); ctx.arc(lv.x, lv.y, lv.r + 8, 0, TAU); ctx.fill();
  ctx.fillStyle = '#16202b';
  ctx.beginPath(); ctx.arc(lv.x, lv.y, lv.r, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(127, 224, 138, 0.09)';
  ctx.beginPath(); ctx.arc(lv.x, lv.y, bolts.limit * lv.unit, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(169, 217, 234, 0.32)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(lv.x - lv.r, lv.y); ctx.lineTo(lv.x + lv.r, lv.y);
  ctx.moveTo(lv.x, lv.y - lv.r); ctx.lineTo(lv.x, lv.y + lv.r);
  ctx.stroke();
  ctx.setLineDash([6, 5]);
  ctx.strokeStyle = lean > bolts.limit ? BAD : 'rgba(239, 106, 85, 0.75)';
  ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.arc(lv.x, lv.y, bolts.limit * lv.unit, 0, TAU); ctx.stroke();
  ctx.setLineDash([]);
  const at = ([vx, vy]) => {
    const m = Math.hypot(vx, vy) * lv.unit;
    const k = m > lv.r - 9 ? (lv.r - 9) / m : 1;
    return [lv.x + vx * lv.unit * k, lv.y + vy * lv.unit * k];
  };
  // Where the bubble would go with a pull on the bolt under the wrench.
  if (view.hover >= 0 && bolts.positions[view.hover] && !bolts.isFull(view.hover)) {
    const [gx, gy] = at(bolts.imbalanceAfter(view.hover));
    ctx.strokeStyle = legal.has(view.hover) ? cel.cyanBright : BAD;
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 4]);
    ctx.beginPath(); ctx.arc(gx, gy, 9, 0, TAU); ctx.stroke();
    ctx.setLineDash([]);
  }
  const [bx, by] = at([ix, iy]);
  ctx.fillStyle = cel.ink;
  ctx.beginPath(); ctx.arc(bx, by, 12, 0, TAU); ctx.fill();
  ctx.fillStyle = lean > bolts.limit ? BAD : lean < 0.01 ? GOOD : WARN;
  ctx.beginPath(); ctx.arc(bx, by, 9, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
  ctx.beginPath(); ctx.arc(bx - 3, by - 3, 2.6, 0, TAU); ctx.fill();
  label(ctx, String(labels.levelLabel || '').toUpperCase(), lv.x, lv.y - lv.r - 24, cel.edge, 13, 'center', true);

  // Tallies under the level.
  const pulls = String(labels.pullsLabel || '{have} / {need}')
    .replace('{have}', bolts.pullsDone()).replace('{need}', bolts.pullsNeeded());
  label(ctx, pulls.toUpperCase(), lv.x, lv.y + lv.r + 32, cel.edge, 13, 'center');
  label(ctx, `${String(labels.bindsLabel || '').toUpperCase()}  ${bolts.binds}`, lv.x, lv.y + lv.r + 54, bolts.binds ? BAD : 'rgba(217, 227, 238, 0.6)', 13, 'center');
}
