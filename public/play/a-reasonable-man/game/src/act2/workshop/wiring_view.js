// Bay 2 junction board: how the wiring puzzle is drawn, and where its terminals are on the sheet.
//
// The rules live in wiring_logic.js. Everything named or coloured here comes from data/act2.json
// (workshop.wiring): this file only knows that a circuit has a label, a tag and a colour.
//
// Sheet space is the bench canvas, 960 x 540.

const INK = '#05080c';
const PAPER = '#eaf6fb';
const DIM = 'rgba(169, 217, 234, 0.55)';
const MONO = '"Courier New", Consolas, monospace';
const TAU = Math.PI * 2;

export const WIRING_VIEW = { x: 262, y: 62, size: 420, legendX: 716, legendW: 222 };

export function selectWiringBoardDef(cfg, art) {
  const boards = (cfg && cfg.boards) || {};
  const id = boards[art] ? art : Object.keys(boards)[0];
  return id ? { id, ...boards[id] } : null;
}

export function wiringCellAt(x, y, n) {
  const g = WIRING_VIEW;
  const cell = g.size / n;
  const c = Math.floor((x - g.x) / cell);
  const r = Math.floor((y - g.y) / cell);
  return r >= 0 && c >= 0 && r < n && c < n ? [r, c] : null;
}

export function wiringCellCenter(r, c, n) {
  const g = WIRING_VIEW;
  const cell = g.size / n;
  return [g.x + (c + 0.5) * cell, g.y + (r + 0.5) * cell];
}

// "C4": column letter, row number, the way the hints name a terminal.
export function wiringCellName(r, c) {
  return `${String.fromCharCode(65 + c)}${r + 1}`;
}

function hexToRgb(hex) {
  const h = String(hex || '#888888').replace('#', '');
  const v = h.length === 3 ? h.split('').map((ch) => ch + ch).join('') : h.padEnd(6, '8');
  return [parseInt(v.slice(0, 2), 16), parseInt(v.slice(2, 4), 16), parseInt(v.slice(4, 6), 16)];
}

function mix(hex, toHex, t) {
  const a = hexToRgb(hex);
  const b = hexToRgb(toHex);
  return `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(', ')})`;
}

function disc(ctx, x, y, r, fill) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
}

function ring(ctx, x, y, r, stroke, width) {
  ctx.strokeStyle = stroke;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.stroke();
}

function seg(ctx, x0, y0, x1, y1, stroke, width) {
  ctx.strokeStyle = stroke;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();
}

function drawTerminal(ctx, cx, cy, cell) {
  const r = cell * 0.17;
  disc(ctx, cx, cy, r + 3, INK);
  disc(ctx, cx, cy, r, '#7d8996');
  disc(ctx, cx - 1, cy - 1, r * 0.72, '#a9b5c1');
  seg(ctx, cx - r * 0.62, cy + r * 0.3, cx + r * 0.62, cy - r * 0.3, '#2a323c', 2.4);
}

// A ring terminal crimped on a length of coloured wire, seated on the screw.
function drawLug(ctx, cx, cy, cell, colour, lit) {
  const r = cell * 0.27;
  ctx.lineCap = 'round';
  seg(ctx, cx - cell * 0.44, cy - cell * 0.44, cx - r * 0.5, cy - r * 0.5, INK, cell * 0.2);
  seg(ctx, cx - cell * 0.44, cy - cell * 0.44, cx - r * 0.5, cy - r * 0.5, colour, cell * 0.13);
  seg(ctx, cx - r * 1.05, cy - r * 1.05, cx - r * 0.55, cy - r * 0.55, '#8d99a6', cell * 0.15);
  disc(ctx, cx, cy, r + 3, INK);
  disc(ctx, cx, cy, r, lit ? '#f4dc86' : '#d9b24a');
  ring(ctx, cx, cy, r - 3, lit ? '#fff7cf' : '#f1d27a', 2);
  disc(ctx, cx, cy, r * 0.45, '#161c24');
  disc(ctx, cx, cy, r * 0.32, '#aeb9c4');
  seg(ctx, cx - r * 0.22, cy + r * 0.1, cx + r * 0.22, cy - r * 0.1, '#2a323c', 2);
}

function drawCross(ctx, cx, cy, cell, colour) {
  const d = cell * 0.2;
  ctx.lineCap = 'round';
  seg(ctx, cx - d, cy - d, cx + d, cy + d, INK, 7);
  seg(ctx, cx + d, cy - d, cx - d, cy + d, INK, 7);
  seg(ctx, cx - d, cy - d, cx + d, cy + d, colour, 3.4);
  seg(ctx, cx + d, cy - d, cx - d, cy + d, colour, 3.4);
}

/**
 * view: {
 *   board,            WiringBoard
 *   circuits,         [{ id, label, tag, color }] in the board's circuit order
 *   labels,           { title, fuses, hints, closed, legend }
 *   time, reduced,
 *   hover, cursor,    [r, c] | null   (mouse, keyboard)
 *   hint,             { place | remove | lift | clear, at } | null
 *   shorts,           [{ r, c, at, conflicts }]  recent shorts, for the flash
 *   dead,             [{ kind, index }]  rows / columns / circuits with nowhere left to land
 *   solvedAt          bench time when the last lug went down, or 0
 * }
 */
export function paintWiring(ctx, view) {
  const { board, circuits, labels = {}, time = 0 } = view;
  const n = board.n;
  const g = WIRING_VIEW;
  const cell = g.size / n;
  const grid = board.board.grid;
  const landed = new Set(board.lugs.map(([r, c]) => grid[r][c]));
  const solved = board.isSolved();
  const pulse = view.reduced ? 1 : 0.5 + 0.5 * Math.sin(time * 6);

  // The box: a steel enclosure with the door off.
  ctx.fillStyle = '#080c11';
  ctx.fillRect(0, 0, 960, 540);
  ctx.fillStyle = '#18212c';
  ctx.fillRect(14, 14, 932, 512);
  ctx.strokeStyle = '#2c3a4c';
  ctx.lineWidth = 3;
  ctx.strokeRect(15.5, 15.5, 929, 509);
  for (const [bx, by] of [[30, 30], [930, 30], [30, 510], [930, 510]]) {
    disc(ctx, bx, by, 7, INK);
    disc(ctx, bx, by, 4.5, '#5b6875');
  }

  // The harness: one wire per circuit, brighter once that circuit has its lug. It comes in through the side of
  // the box to a terminal strip of its own, well clear of the block, and one grey loom carries it down and in.
  // No wire lines up with a row: on the board, colour alone says which terminal is on which circuit, and a
  // coloured wire beside a row would read as a clue that is not there.
  const strip = { x: 112, y: g.y + 2, w: 22, pitch: 22 };
  const stripH = circuits.length * strip.pitch;
  const loomX = strip.x + strip.w / 2;
  const entry = g.y + g.size - 8;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(loomX, strip.y + stripH);
  ctx.lineTo(loomX, entry - 26);
  ctx.quadraticCurveTo(loomX, entry, loomX + 26, entry);
  ctx.lineTo(g.x - 7, entry);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 20;
  ctx.stroke();
  ctx.strokeStyle = '#2c3a4c';
  ctx.lineWidth = 13;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(169, 217, 234, 0.14)';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = INK;
  ctx.fillRect(strip.x - 3, strip.y - 3, strip.w + 6, stripH + 6);
  ctx.fillStyle = '#2c3a4c';
  ctx.fillRect(strip.x, strip.y, strip.w, stripH);
  circuits.forEach((circuit, i) => {
    const y = strip.y + (i + 0.5) * strip.pitch;
    const on = landed.has(i);
    ctx.lineCap = 'butt';
    seg(ctx, 14, y, strip.x - 3, y, INK, 11);
    seg(ctx, 14, y, strip.x - 3, y, on ? circuit.color : mix(circuit.color, '#18212c', 0.45), 6);
    ctx.fillStyle = INK;
    ctx.fillRect(strip.x + 3, y - 7, 16, 14);
    ctx.fillStyle = on ? '#f4dc86' : '#8d99a6';
    ctx.fillRect(strip.x + 5, y - 5, 12, 10);
    ctx.font = `bold 12px ${MONO}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = on ? PAPER : DIM;
    ctx.fillText(circuit.tag, strip.x + strip.w + 10, y);
  });

  // Terminals
  ctx.fillStyle = INK;
  ctx.fillRect(g.x - 7, g.y - 7, g.size + 14, g.size + 14);
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const id = grid[r][c];
      const x = g.x + c * cell;
      const y = g.y + r * cell;
      const cx = x + cell / 2;
      const cy = y + cell / 2;
      const lug = board.hasLug(r, c);
      const shadowed = !lug && board.isShadowed(r, c);
      ctx.fillStyle = mix(circuits[id].color, '#121920', solved ? 0.72 : shadowed ? 0.78 : 0.5);
      ctx.fillRect(x, y, cell, cell);
      if (shadowed) {
        // Ruled out by a lug that is already down: hatched, so it reads at a glance.
        ctx.save();
        ctx.beginPath();
        ctx.rect(x, y, cell, cell);
        ctx.clip();
        ctx.strokeStyle = 'rgba(5, 8, 12, 0.5)';
        ctx.lineWidth = 3;
        for (let k = -cell; k < cell; k += 9) {
          ctx.beginPath();
          ctx.moveTo(x + k, y + cell);
          ctx.lineTo(x + k + cell, y);
          ctx.stroke();
        }
        ctx.restore();
      }
      if (!lug) drawTerminal(ctx, cx, cy, cell);
      if (board.isMarked(r, c)) drawCross(ctx, cx, cy, cell, shadowed ? '#8c98a5' : '#e8edf2');
    }
  }

  // Bars between terminals: thin inside a circuit, heavy where two circuits meet.
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const x = g.x + c * cell;
      const y = g.y + r * cell;
      const right = c + 1 < n ? grid[r][c + 1] : -1;
      const below = r + 1 < n ? grid[r + 1][c] : -1;
      if (c + 1 < n) {
        const heavy = right !== grid[r][c];
        seg(ctx, x + cell, y, x + cell, y + cell, heavy ? INK : 'rgba(5, 8, 12, 0.42)', heavy ? 6 : 1.5);
      }
      if (r + 1 < n) {
        const heavy = below !== grid[r][c];
        seg(ctx, x, y + cell, x + cell, y + cell, heavy ? INK : 'rgba(5, 8, 12, 0.42)', heavy ? 6 : 1.5);
      }
    }
  }

  // Each circuit's tag, once, in its first terminal.
  const tagged = new Set();
  ctx.font = `bold 13px ${MONO}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const id = grid[r][c];
      if (tagged.has(id)) continue;
      tagged.add(id);
      ctx.fillStyle = INK;
      ctx.fillText(circuits[id].tag, g.x + c * cell + 6, g.y + r * cell + 6);
      ctx.fillStyle = mix(circuits[id].color, '#ffffff', 0.45);
      ctx.fillText(circuits[id].tag, g.x + c * cell + 5, g.y + r * cell + 5);
    }
  }

  // Row numbers and column letters, for the hints.
  ctx.font = `12px ${MONO}`;
  ctx.fillStyle = DIM;
  ctx.textBaseline = 'middle';
  for (let i = 0; i < n; i++) {
    ctx.textAlign = 'right';
    ctx.fillText(String(i + 1), g.x - 14, g.y + (i + 0.5) * cell);
    ctx.textAlign = 'center';
    ctx.fillText(String.fromCharCode(65 + i), g.x + (i + 0.5) * cell, g.y - 20);
  }
  ctx.textAlign = 'left';

  // A circuit, row or column with nowhere left to land: outlined in red until a lug comes back off.
  for (const unit of view.dead || []) {
    ctx.strokeStyle = `rgba(232, 88, 70, ${0.55 + 0.45 * pulse})`;
    ctx.lineWidth = 4;
    if (unit.kind === 'row') ctx.strokeRect(g.x + 2, g.y + unit.index * cell + 2, g.size - 4, cell - 4);
    else if (unit.kind === 'col') ctx.strokeRect(g.x + unit.index * cell + 2, g.y + 2, cell - 4, g.size - 4);
    else {
      for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
        if (grid[r][c] === unit.index) ctx.strokeRect(g.x + c * cell + 5, g.y + r * cell + 5, cell - 10, cell - 10);
      }
    }
  }

  // Lugs
  for (const [r, c] of board.lugs) {
    const [cx, cy] = wiringCellCenter(r, c, n);
    drawLug(ctx, cx, cy, cell, circuits[grid[r][c]].color, solved);
  }

  // What a hint is pointing at
  const hint = view.hint;
  if (hint) {
    const mark = (cellRef, colour) => {
      const [cx, cy] = wiringCellCenter(cellRef[0], cellRef[1], n);
      ring(ctx, cx, cy, cell * 0.4, INK, 7);
      ring(ctx, cx, cy, cell * 0.4, colour, 3 + 2 * pulse);
    };
    if (hint.place) mark(hint.place, '#7fe3f0');
    if (hint.lift) mark(hint.lift, '#ef6a55');
    if (hint.clear) mark(hint.clear, '#ef6a55');
    for (const cellRef of hint.remove || []) {
      const [cx, cy] = wiringCellCenter(cellRef[0], cellRef[1], n);
      drawCross(ctx, cx, cy, cell, pulse > 0.5 ? '#f2b01e' : '#e8edf2');
    }
  }

  // The mouse, and the keyboard's place on the board
  const outline = (cellRef, dashed) => {
    if (!cellRef) return;
    ctx.save();
    if (dashed) ctx.setLineDash([6, 5]);
    ctx.strokeStyle = PAPER;
    ctx.lineWidth = 2.5;
    ctx.strokeRect(g.x + cellRef[1] * cell + 4, g.y + cellRef[0] * cell + 4, cell - 8, cell - 8);
    ctx.restore();
  };
  if (!solved) {
    outline(view.hover, false);
    outline(view.cursor, true);
  }

  // A short: the lug jumps, and it arcs to whatever it was too close to.
  for (const s of view.shorts || []) {
    const age = time - s.at;
    if (age < 0 || age > 0.55) continue;
    const k = 1 - age / 0.55;
    const [cx, cy] = wiringCellCenter(s.r, s.c, n);
    for (const [lr, lc] of s.conflicts || []) {
      const [tx, ty] = wiringCellCenter(lr, lc, n);
      const mx = (cx + tx) / 2 + Math.sin(age * 90 + lr) * 9;
      const my = (cy + ty) / 2 + Math.cos(age * 70 + lc) * 9;
      ctx.strokeStyle = `rgba(255, 244, 200, ${k})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(mx, my);
      ctx.lineTo(tx, ty);
      ctx.stroke();
    }
    disc(ctx, cx, cy, cell * (0.2 + 0.4 * (1 - k)), `rgba(255, 250, 220, ${k})`);
    ring(ctx, cx, cy, cell * (0.3 + 0.5 * (1 - k)), `rgba(255, 190, 80, ${k})`, 4);
  }

  // The legend: what each colour feeds, and whether it is landed.
  const lx = g.legendX;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = `bold 12px ${MONO}`;
  ctx.fillStyle = DIM;
  ctx.fillText((labels.legend || '').toUpperCase(), lx, g.y - 20);
  circuits.forEach((circuit, i) => {
    const y = g.y + 16 + i * 38;
    const on = landed.has(i);
    ctx.fillStyle = INK;
    ctx.fillRect(lx - 3, y - 14, 28, 28);
    ctx.fillStyle = circuit.color;
    ctx.fillRect(lx, y - 11, 22, 22);
    ctx.font = `bold 13px ${MONO}`;
    ctx.fillStyle = INK;
    ctx.textAlign = 'center';
    ctx.fillText(circuit.tag, lx + 11, y + 1);
    ctx.textAlign = 'left';
    ctx.font = `13px ${MONO}`;
    ctx.fillStyle = on ? PAPER : DIM;
    ctx.fillText(circuit.label.toUpperCase(), lx + 34, y + 1);
    disc(ctx, lx + g.legendW - 14, y, 7, INK);
    disc(ctx, lx + g.legendW - 14, y, 4.5, on ? (solved ? '#7fe08a' : '#f4dc86') : '#2c3a4c');
  });
  const tallyY = g.y + 16 + circuits.length * 38 + 14;
  ctx.font = `12px ${MONO}`;
  ctx.fillStyle = DIM;
  ctx.fillText(`${(labels.fuses || '').toUpperCase()}  ${board.shorts}`, lx, tallyY);
  ctx.fillText(`${(labels.hints || '').toUpperCase()}  ${board.hintsUsed}`, lx, tallyY + 20);
  if (solved) {
    ctx.font = `bold 13px ${MONO}`;
    ctx.fillStyle = '#7fe08a';
    ctx.fillText((labels.closed || '').toUpperCase(), lx, tallyY + 48);
  }

  // Title along the bottom of the box
  ctx.font = `12px ${MONO}`;
  ctx.fillStyle = DIM;
  ctx.textAlign = 'left';
  ctx.fillText((labels.title || '').toUpperCase(), g.x, g.y + g.size + 26);
}
