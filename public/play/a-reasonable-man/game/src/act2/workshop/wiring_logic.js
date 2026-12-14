// Bay 2 junction board: the rules of the wiring puzzle, with no drawing and no DOM.
//
// The board is an N x N terminal block. Every cell belongs to one circuit (a colored region). One lug goes
// on every row, every column and every circuit, and no two lugs may sit on touching terminals, corners
// included, because two live lugs that close together arc across. Nothing here knows what a circuit is called
// or what colour it is: boards, names and colours all come from data/act2.json (workshop.wiring).
//
// The page uses WiringBoard; tests and tools/gen_wiring.cjs use the validators and solvers.

const key = (r, c) => `${r},${c}`;

// A board definition is { id, rows: ["AABBC", ...] }: one letter per terminal, naming its circuit.
export function parseWiringBoard(def) {
  const rows = (def && Array.isArray(def.rows) ? def.rows : []).map((row) => String(row));
  const n = rows.length;
  const circuitIds = [];
  const grid = rows.map((row) => [...row].map((ch) => {
    let idx = circuitIds.indexOf(ch);
    if (idx < 0) { idx = circuitIds.length; circuitIds.push(ch); }
    return idx;
  }));
  return { id: (def && def.id) || '', n, grid, circuitIds };
}

function touches(r1, c1, r2, c2) {
  return Math.abs(r1 - r2) <= 1 && Math.abs(c1 - c2) <= 1 && !(r1 === r2 && c1 === c2);
}

// Two terminals "see" each other when a lug on one rules out a lug on the other.
function sees(board, r1, c1, r2, c2) {
  if (r1 === r2 && c1 === c2) return false;
  return r1 === r2 || c1 === c2 || board.grid[r1][c1] === board.grid[r2][c2] || touches(r1, c1, r2, c2);
}

// Every complete wiring of the board, up to `limit` of them. A sound board has exactly one.
export function solveWiringBoard(boardOrDef, limit = 2) {
  const board = boardOrDef.grid ? boardOrDef : parseWiringBoard(boardOrDef);
  const { n, grid } = board;
  const out = [];
  const cols = new Array(n).fill(-1);
  const colUsed = new Array(n).fill(false);
  const circuitUsed = new Array(n).fill(false);
  const walk = (r) => {
    if (out.length >= limit) return;
    if (r === n) { out.push(cols.slice()); return; }
    for (let c = 0; c < n; c++) {
      if (colUsed[c] || circuitUsed[grid[r][c]]) continue;
      if (r > 0 && Math.abs(cols[r - 1] - c) <= 1) continue;
      colUsed[c] = true; circuitUsed[grid[r][c]] = true; cols[r] = c;
      walk(r + 1);
      colUsed[c] = false; circuitUsed[grid[r][c]] = false; cols[r] = -1;
    }
  };
  walk(0);
  return out;
}

// Problems with a board definition, as plain sentences. An empty list means it can ship.
export function validateWiringBoard(def) {
  const errors = [];
  const board = parseWiringBoard(def);
  const { n, grid, circuitIds } = board;
  if (n < 4) errors.push(`board ${board.id || '?'} is ${n} rows; it needs at least 4`);
  grid.forEach((row, r) => { if (row.length !== n) errors.push(`row ${r + 1} has ${row.length} terminals, expected ${n}`); });
  if (errors.length) return errors;
  if (circuitIds.length !== n) errors.push(`${circuitIds.length} circuits on a ${n} x ${n} board; it needs exactly ${n}`);

  // Each circuit is one connected run of terminals (edge to edge, not corner to corner).
  for (let id = 0; id < circuitIds.length; id++) {
    const cells = [];
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (grid[r][c] === id) cells.push([r, c]);
    const seen = new Set([key(...cells[0])]);
    const queue = [cells[0]];
    while (queue.length) {
      const [r, c] = queue.pop();
      for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const rr = r + dr, cc = c + dc;
        if (rr < 0 || cc < 0 || rr >= n || cc >= n || grid[rr][cc] !== id || seen.has(key(rr, cc))) continue;
        seen.add(key(rr, cc));
        queue.push([rr, cc]);
      }
    }
    if (seen.size !== cells.length) errors.push(`circuit ${circuitIds[id]} is in ${cells.length - seen.size + 1 > 1 ? 'more than one piece' : 'one piece'}`);
  }
  if (errors.length) return errors;

  const solutions = solveWiringBoard(board, 2);
  if (solutions.length === 0) errors.push('no wiring satisfies the board');
  if (solutions.length > 1) errors.push('more than one wiring satisfies the board');
  return errors;
}

// ---------- Working a board out the way a person does (for hints, and to grade a board) ----------

function units(board) {
  const { n, grid } = board;
  const list = [];
  for (let r = 0; r < n; r++) list.push({ kind: 'row', index: r, cells: Array.from({ length: n }, (_, c) => [r, c]) });
  for (let c = 0; c < n; c++) list.push({ kind: 'col', index: c, cells: Array.from({ length: n }, (_, r) => [r, c]) });
  for (let id = 0; id < n; id++) {
    const cells = [];
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (grid[r][c] === id) cells.push([r, c]);
    list.push({ kind: 'circuit', index: id, cells });
  }
  return list;
}

// open[r][c]: could a lug still go here, given the lugs already down and the terminals ruled out?
function openGrid(board, lugs, ruledOut = null) {
  const { n } = board;
  const open = Array.from({ length: n }, () => new Array(n).fill(true));
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (ruledOut && ruledOut[r][c]) { open[r][c] = false; continue; }
      for (const [lr, lc] of lugs) {
        if (lr === r && lc === c) continue;
        if (sees(board, lr, lc, r, c)) { open[r][c] = false; break; }
      }
    }
  }
  return open;
}

const isLug = (lugs, r, c) => lugs.some(([lr, lc]) => lr === r && lc === c);
const unitDone = (unit, lugs) => unit.cells.some(([r, c]) => isLug(lugs, r, c));
const openCells = (unit, open) => unit.cells.filter(([r, c]) => open[r][c]);

// The next thing a careful person would notice. Returns null when nothing follows without guessing.
//   { technique: 'single',  place: [r, c], unit }                     one terminal left on a row/column/circuit
//   { technique: 'confined', remove: [[r, c], ...], unit, line }       a circuit only fits on one row/column (or the reverse)
//   { technique: 'starved', remove: [[r, c]], unit }                   a lug here would leave some unit with nowhere to go
//   { technique: 'counted', remove: [[r, c], ...], lines, circuits }   k circuits share k rows/columns between them
export function nextWiringDeduction(board, lugs, ruledOut, maxTechnique = 'counted') {
  const { n, grid } = board;
  const open = openGrid(board, lugs, ruledOut);
  const all = units(board);
  const pending = all.filter((u) => !unitDone(u, lugs));
  const order = ['single', 'confined', 'starved', 'counted'];
  const allowed = (t) => order.indexOf(t) <= order.indexOf(maxTechnique);

  // single: one open terminal left in a row, column or circuit
  for (const u of pending) {
    const cells = openCells(u, open);
    if (cells.length === 1) return { technique: 'single', place: cells[0], unit: { kind: u.kind, index: u.index } };
  }
  if (!allowed('confined')) return null;

  // confined: every open terminal of one unit lies inside another unit, so the rest of that other unit is out
  for (const u of pending) {
    const cells = openCells(u, open);
    if (cells.length < 2) continue;
    for (const v of pending) {
      if (v === u || v.kind === u.kind) continue;
      const inside = (r, c) => (v.kind === 'row' ? r === v.index : v.kind === 'col' ? c === v.index : grid[r][c] === v.index);
      if (!cells.every(([r, c]) => inside(r, c))) continue;
      const mine = new Set(cells.map(([r, c]) => key(r, c)));
      const remove = openCells(v, open).filter(([r, c]) => !mine.has(key(r, c)));
      if (remove.length) return { technique: 'confined', remove, unit: { kind: u.kind, index: u.index }, line: { kind: v.kind, index: v.index } };
    }
  }
  if (!allowed('starved')) return null;

  // starved: a lug on this terminal would leave some other row, column or circuit with no open terminal at all
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (!open[r][c] || isLug(lugs, r, c)) continue;
      for (const u of pending) {
        if (u.cells.some(([ur, uc]) => ur === r && uc === c)) continue;
        const cells = openCells(u, open);
        if (cells.length && cells.every(([ur, uc]) => sees(board, r, c, ur, uc))) {
          return { technique: 'starved', remove: [[r, c]], unit: { kind: u.kind, index: u.index } };
        }
      }
    }
  }
  if (!allowed('counted')) return null;

  // counted: k circuits whose open terminals all lie on the same k rows (or columns) use those lines up
  const circuits = pending.filter((u) => u.kind === 'circuit');
  for (const lineKind of ['row', 'col']) {
    const lineOf = ([r, c]) => (lineKind === 'row' ? r : c);
    const spans = circuits.map((u) => ({ u, lines: [...new Set(openCells(u, open).map(lineOf))].sort((a, b) => a - b) }));
    for (let k = 2; k <= 3; k++) {
      const groups = new Map();
      for (const s of spans) {
        if (s.lines.length > k) continue;
        for (const other of spans) {
          const union = [...new Set([...s.lines, ...other.lines])].sort((a, b) => a - b);
          if (union.length === k) groups.set(union.join(','), union);
        }
      }
      for (const lines of groups.values()) {
        const members = spans.filter((s) => s.lines.length && s.lines.every((l) => lines.includes(l)));
        if (members.length !== k) continue;
        const ids = new Set(members.map((m) => m.u.index));
        const remove = [];
        for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
          if (open[r][c] && lines.includes(lineOf([r, c])) && !ids.has(grid[r][c]) && !isLug(lugs, r, c)) remove.push([r, c]);
        }
        if (remove.length) return { technique: 'counted', remove, lines: { kind: lineKind, indexes: lines }, circuits: [...ids] };
      }
    }
  }
  return null;
}

// Works a board from empty using only those techniques. solved === false means it needs a guess somewhere.
export function rateWiringBoard(boardOrDef) {
  const board = boardOrDef.grid ? boardOrDef : parseWiringBoard(boardOrDef);
  const { n } = board;
  const lugs = [];
  const ruledOut = Array.from({ length: n }, () => new Array(n).fill(false));
  const used = { single: 0, confined: 0, starved: 0, counted: 0 };
  const steps = [];
  for (let guard = 0; guard < n * n * 4 && lugs.length < n; guard++) {
    const step = nextWiringDeduction(board, lugs, ruledOut);
    if (!step) break;
    used[step.technique] += 1;
    steps.push(step);
    if (step.place) lugs.push(step.place);
    else for (const [r, c] of step.remove) ruledOut[r][c] = true;
  }
  const solved = lugs.length === n;
  const hardest = used.counted ? 'counted' : used.starved ? 'starved' : used.confined ? 'confined' : 'single';
  return { solved, hardest, used, steps: steps.length, lugs };
}

// ---------- The live board the player works on ----------

export class WiringBoard {
  constructor(def) {
    this.def = def;
    this.board = parseWiringBoard(def);
    this.n = this.board.n;
    this.solution = solveWiringBoard(this.board, 1)[0] || null;
    this.reset();
  }

  reset() {
    const n = this.n;
    this.lugs = []; // [[r, c], ...] in the order they went down
    this.marks = Array.from({ length: n }, () => new Array(n).fill(false)); // terminals the player has ruled out by hand
    this.proven = Array.from({ length: n }, () => new Array(n).fill(false)); // terminals a hint has shown cannot take a lug
    this.shorts = 0;
    this.hintsUsed = 0;
    this.moves = 0;
  }

  circuitAt(r, c) { return this.board.circuitIds[this.board.grid[r][c]]; }
  hasLug(r, c) { return isLug(this.lugs, r, c); }
  isMarked(r, c) { return this.marks[r][c]; }

  // The lugs already down that a lug on this terminal would arc or double up against.
  conflictsAt(r, c) {
    return this.lugs.filter(([lr, lc]) => sees(this.board, lr, lc, r, c));
  }

  // Shaded by the lugs already down: no lug can go here any more. (The player's own marks are separate.)
  isShadowed(r, c) {
    return !this.hasLug(r, c) && this.conflictsAt(r, c).length > 0;
  }

  // Why a terminal is shadowed, for the status line: 'row' | 'col' | 'circuit' | 'touch'.
  shadowReason(r, c) {
    const hit = this.conflictsAt(r, c)[0];
    if (!hit) return null;
    const [lr, lc] = hit;
    if (lr === r) return 'row';
    if (lc === c) return 'col';
    if (this.board.grid[lr][lc] === this.board.grid[r][c]) return 'circuit';
    return 'touch';
  }

  toggleMark(r, c) {
    if (this.hasLug(r, c)) return { ok: false, reason: 'lug' };
    this.marks[r][c] = !this.marks[r][c];
    this.moves += 1;
    return { ok: true, marked: this.marks[r][c] };
  }

  setMark(r, c, on) {
    if (this.hasLug(r, c) || this.marks[r][c] === Boolean(on)) return { ok: false };
    this.marks[r][c] = Boolean(on);
    return { ok: true, marked: this.marks[r][c] };
  }

  // Seat a lug. A lug that sees another lug shorts: it does not stay, and the short is counted.
  placeLug(r, c) {
    if (this.hasLug(r, c)) return { ok: false, reason: 'lug' };
    this.moves += 1;
    const conflicts = this.conflictsAt(r, c);
    if (conflicts.length) {
      this.shorts += 1;
      return { ok: false, reason: 'short', why: this.shadowReason(r, c), conflicts, shorts: this.shorts };
    }
    this.marks[r][c] = false;
    this.lugs.push([r, c]);
    return { ok: true, solved: this.isSolved(), circuit: this.circuitAt(r, c) };
  }

  removeLug(r, c) {
    const i = this.lugs.findIndex(([lr, lc]) => lr === r && lc === c);
    if (i < 0) return { ok: false, reason: 'empty' };
    this.lugs.splice(i, 1);
    this.moves += 1;
    return { ok: true };
  }

  // Circuits, rows and columns that have no lug and no terminal left to take one: the board cannot be
  // finished from here until a lug comes back off.
  deadUnits() {
    const open = openGrid(this.board, this.lugs, this.marksIgnored());
    return units(this.board)
      .filter((u) => !unitDone(u, this.lugs) && openCells(u, open).length === 0)
      .map((u) => ({ kind: u.kind, index: u.index, id: u.kind === 'circuit' ? this.board.circuitIds[u.index] : u.index }));
  }

  // Hand marks are the player's notes; they never decide whether the board is still solvable.
  marksIgnored() { return null; }

  liveCircuits() {
    return this.lugs.map(([r, c]) => this.circuitAt(r, c));
  }

  isSolved() {
    return this.lugs.length === this.n; // lugs never coexist in conflict, so n of them is the wiring
  }

  // Does every lug on the board belong to the finished wiring?
  onTrack() {
    return Boolean(this.solution) && this.lugs.every(([r, c]) => this.solution[r] === c);
  }

  // One step of help, and it always moves the board on.
  //   { technique: 'wrong', lift: [r, c] }      a lug that is down cannot stay
  //   { technique: 'badmark', clear: [r, c] }   one of his own crosses is on a terminal that is needed
  //   { technique: 'single', place: [r, c] }    the only terminal left for a row, column or circuit
  //   { technique: 'confined' | 'starved' | 'counted', remove: [[r, c], ...] }  terminals that cannot take a lug;
  //        they are crossed off for him and remembered, so the next hint goes on from there
  // Hand marks are his notes and are not trusted; what earlier hints proved is.
  hint() {
    if (this.isSolved()) return null;
    this.hintsUsed += 1;
    const wrong = this.solution ? this.lugs.find(([r, c]) => this.solution[r] !== c) : null;
    if (wrong) return { technique: 'wrong', lift: wrong };
    if (this.solution) {
      const r = this.solution.findIndex((c, row) => this.marks[row][c]);
      if (r >= 0) return { technique: 'badmark', clear: [r, this.solution[r]] };
    }
    const step = nextWiringDeduction(this.board, this.lugs, this.proven);
    if (step && step.remove) {
      for (const [r, c] of step.remove) {
        this.proven[r][c] = true;
        if (!this.hasLug(r, c)) this.marks[r][c] = true;
      }
      return step;
    }
    if (step) return step;
    // Nothing follows without a guess (never the case on a board that rateWiringBoard() can finish).
    const r = this.solution ? this.solution.findIndex((c, row) => !this.hasLug(row, c)) : -1;
    return r >= 0 ? { technique: 'given', place: [r, this.solution[r]] } : null;
  }

  snapshot() {
    return { id: this.board.id, lugs: this.lugs.map((l) => l.slice()), marks: this.marks.map((row) => row.slice()), shorts: this.shorts, hintsUsed: this.hintsUsed, moves: this.moves };
  }

  restore(snap) {
    if (!snap || snap.id !== this.board.id) return false;
    this.reset();
    for (const [r, c] of snap.lugs || []) {
      if (r >= 0 && c >= 0 && r < this.n && c < this.n && !this.conflictsAt(r, c).length && !this.hasLug(r, c)) this.lugs.push([r, c]);
    }
    (snap.marks || []).forEach((row, r) => row.forEach((on, c) => { if (r < this.n && c < this.n && !this.hasLug(r, c)) this.marks[r][c] = Boolean(on); }));
    this.shorts = Number(snap.shorts) || 0;
    this.hintsUsed = Number(snap.hintsUsed) || 0;
    this.moves = Number(snap.moves) || 0;
    return true;
  }
}
