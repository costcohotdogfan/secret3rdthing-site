// Pure headless Wood Nuts & Bolts–style screw-removal puzzle engine for Bay 2 ("Strip").
// Zero DOM dependencies so both src/act2/workshop.js and Node solver tests import it directly.

export const HOLE_R = 13;
export const BOLT_R = 12;
export const CLEAR_R = 11;
export const PEG_R = 12;
export const ALIGN_TOL = 4;
export const FIXED_DT = 1 / 60;

export const GRAVITY = 2600;
export const DAMPING = 5.6;
export const MAX_OMEGA = 9;

const OBB_EPS = 1e-6;
const SWING_OMEGA_EPS = 0.35;

/** Test whether a circle at (lx, ly) with radius r intersects axis-aligned rect. */
export function circleIntersectsRect(lx, ly, r, rect) {
  const nx = Math.max(rect.x, Math.min(lx, rect.x + rect.w));
  const ny = Math.max(rect.y, Math.min(ly, rect.y + rect.h));
  const dx = lx - nx;
  const dy = ly - ny;
  return dx * dx + dy * dy < r * r;
}

function plateObb(x, y, angle, rect) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const lcx = rect.x + rect.w * 0.5;
  const lcy = rect.y + rect.h * 0.5;
  return {
    cx: x + lcx * c - lcy * s,
    cy: y + lcx * s + lcy * c,
    ux: c,
    uy: s,
    vx: -s,
    vy: c,
    hx: rect.w * 0.5,
    hy: rect.h * 0.5,
  };
}

/** Exact Separating Axis Theorem overlap check between two oriented bounding boxes. */
export function obbOverlap(a, b) {
  const dx = b.cx - a.cx;
  const dy = b.cy - a.cy;
  const axes = [
    [a.ux, a.uy],
    [a.vx, a.vy],
    [b.ux, b.uy],
    [b.vx, b.vy],
  ];
  for (let i = 0; i < axes.length; i++) {
    const nx = axes[i][0];
    const ny = axes[i][1];
    const dist = Math.abs(dx * nx + dy * ny);
    const ra = a.hx * Math.abs(a.ux * nx + a.uy * ny) + a.hy * Math.abs(a.vx * nx + a.vy * ny);
    const rb = b.hx * Math.abs(b.ux * nx + b.uy * ny) + b.hy * Math.abs(b.vx * nx + b.vy * ny);
    if (dist >= ra + rb - OBB_EPS) return false;
  }
  return true;
}

/** Test whether plate A at pose (xA, yA, aA) overlaps plate B at its current pose. */
export function plateIntersectsPlate(pA, xA, yA, aA, pB) {
  for (let i = 0; i < pA.localRects.length; i++) {
    const oA = plateObb(xA, yA, aA, pA.localRects[i]);
    for (let j = 0; j < pB.localRects.length; j++) {
      const oB = plateObb(pB.x, pB.y, pB.angle, pB.localRects[j]);
      if (obbOverlap(oA, oB)) return true;
    }
  }
  return false;
}

/** Test whether a world circle (wx, wy, r) intersects any rect of plate at (x, y, angle). */
export function circleIntersectsPlateRects(wx, wy, r, plate, x, y, angle) {
  const dx = wx - x;
  const dy = wy - y;
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const lx = dx * c + dy * s;
  const ly = -dx * s + dy * c;
  for (let i = 0; i < plate.localRects.length; i++) {
    if (circleIntersectsRect(lx, ly, r, plate.localRects[i])) return true;
  }
  return false;
}

/** Pick board definition by chassis art key, falling back to the first configured board. */
export function selectStripBoardDef(stripSpec, art) {
  const boards = stripSpec?.boards;
  if (!boards || typeof boards !== 'object') return null;
  if (typeof art === 'string' && Object.prototype.hasOwnProperty.call(boards, art)) {
    return boards[art];
  }
  const first = Object.values(boards)[0];
  return first || null;
}

export class StripBoard {
  constructor(def) {
    this.def = def || { frame: { x: 140, y: 54, w: 680, h: 432 }, holes: [], plates: [] };
    this.reset();
  }

  /** Restore the board to its exact initial layout and attachments. */
  reset() {
    this.frame = { ...(this.def.frame || { x: 140, y: 54, w: 680, h: 432 }) };
    this.holes = (this.def.holes || []).map((h) => ({
      id: h.id,
      x: Number(h.x),
      y: Number(h.y),
      bolt: Boolean(h.bolt),
      topLayer: 0,
    }));
    this.holesById = new Map(this.holes.map((h) => [h.id, h]));

    this.plates = (this.def.plates || []).map((p) => {
      const rects = Array.isArray(p.rects) ? p.rects : [];
      let area = 0;
      let mx = 0;
      let my = 0;
      for (const r of rects) {
        const a = r.w * r.h;
        area += a;
        mx += a * (r.x + r.w * 0.5);
        my += a * (r.y + r.h * 0.5);
      }
      const originX = area > 0 ? mx / area : 0;
      const originY = area > 0 ? my / area : 0;
      const localRects = rects.map((r) => ({
        x: r.x - originX,
        y: r.y - originY,
        w: r.w,
        h: r.h,
      }));
      let iCm = 0;
      for (const r of localRects) {
        const a = r.w * r.h;
        const rcx = r.x + r.w * 0.5;
        const rcy = r.y + r.h * 0.5;
        iCm += a * ((r.w * r.w + r.h * r.h) / 12 + rcx * rcx + rcy * rcy);
      }
      const localHoles = (p.holes || [])
        .map((hid) => {
          const h = this.holesById.get(hid);
          return h ? { id: hid, lx: h.x - originX, ly: h.y - originY } : null;
        })
        .filter(Boolean);

      return {
        id: p.id,
        label: p.label || p.id,
        layer: Number(p.layer) || 0,
        tone: p.tone || 'steel',
        tiltBias: Number(p.tiltBias) || 1,
        mass: Math.max(1, area),
        iCm: Math.max(1, iCm),
        originX,
        originY,
        x: originX,
        y: originY,
        angle: 0,
        vx: 0,
        vy: 0,
        omega: 0,
        localRects,
        localHoles,
        state: 'active',
        attached: [],
        settled: true,
        stillSteps: 0,
      };
    });

    this.selectedHole = null;
    this.moves = 0;
    this._acc = 0;
    this.events = [];
    this.refreshAttachments(false);
  }

  /** Recompute attached bolts per active plate and update hole topLayer heights. */
  refreshAttachments(allowDrop = true) {
    for (const p of this.plates) {
      if (p.state !== 'active') {
        p.attached = [];
        continue;
      }
      const c = Math.cos(p.angle);
      const s = Math.sin(p.angle);
      const attached = [];
      for (const h of this.holes) {
        if (!h.bolt) continue;
        const dx = h.x - p.x;
        const dy = h.y - p.y;
        const lx = dx * c + dy * s;
        const ly = -dx * s + dy * c;
        for (const lh of p.localHoles) {
          if (Math.hypot(lx - lh.lx, ly - lh.ly) <= ALIGN_TOL) {
            attached.push({ hole: h, localHole: lh });
            break;
          }
        }
      }
      p.attached = attached;

      if (attached.length === 0 && allowDrop) {
        p.state = 'falling';
        p.vx = (p.tiltBias || 1) * 28;
        p.vy = 45;
        p.omega = (p.tiltBias || 1) * 1.4;
        p.settled = true;
        p.stillSteps = 0;
        this.events.push({ type: 'drop', plateId: p.id });
      } else if (attached.length >= 2) {
        p.omega = 0;
        p.settled = true;
        p.stillSteps = 0;
      } else if (attached.length === 1) {
        // Wake 1-bolt plates whenever bolts move or another plate changes state.
        p.settled = false;
        p.stillSteps = 0;
      }
    }

    for (const h of this.holes) {
      if (!h.bolt) {
        h.topLayer = 0;
        continue;
      }
      let maxL = 0;
      for (const p of this.plates) {
        if (p.state !== 'active') continue;
        if (p.attached.some((a) => a.hole.id === h.id) && p.layer > maxL) {
          maxL = p.layer;
        }
      }
      h.topLayer = maxL;
    }
  }

  /** Whether an active plate's solid metal covers world point (hx, hy). */
  doesPlateBlockPoint(p, hx, hy) {
    if (p.state !== 'active') return false;
    const dx = hx - p.x;
    const dy = hy - p.y;
    const c = Math.cos(p.angle);
    const s = Math.sin(p.angle);
    const lx = dx * c + dy * s;
    const ly = -dx * s + dy * c;
    for (const lh of p.localHoles) {
      if (Math.hypot(lx - lh.lx, ly - lh.ly) <= ALIGN_TOL) return false;
    }
    for (const rect of p.localRects) {
      if (circleIntersectsRect(lx, ly, CLEAR_R, rect)) return true;
    }
    return false;
  }

  /** IDs of active plates above bolt.topLayer physically blocking this seated bolt. */
  getBoltBlockers(holeId) {
    const h = this.holesById.get(holeId);
    if (!h || !h.bolt) return [];
    const out = [];
    for (const p of this.plates) {
      if (p.state === 'active' && p.layer > h.topLayer && this.doesPlateBlockPoint(p, h.x, h.y)) {
        out.push(p.id);
      }
    }
    return out;
  }

  isBoltAccessible(holeId) {
    const h = this.holesById.get(holeId);
    return Boolean(h && h.bolt && this.getBoltBlockers(holeId).length === 0);
  }

  /** IDs of active plates at any layer covering this empty frame hole. */
  getHoleBlockers(holeId) {
    const h = this.holesById.get(holeId);
    if (!h || h.bolt) return [];
    const out = [];
    for (const p of this.plates) {
      if (p.state === 'active' && this.doesPlateBlockPoint(p, h.x, h.y)) {
        out.push(p.id);
      }
    }
    return out;
  }

  isHoleOpen(holeId) {
    const h = this.holesById.get(holeId);
    return Boolean(h && !h.bolt && this.getHoleBlockers(holeId).length === 0);
  }

  isSwinging() {
    for (const p of this.plates) {
      if (p.state === 'active' && p.attached.length === 1 && (!p.settled || Math.abs(p.omega) > SWING_OMEGA_EPS)) {
        return true;
      }
    }
    return false;
  }

  isWon() {
    return this.plates.every((p) => p.state !== 'active');
  }

  availableMoves() {
    if (this.isWon()) return [];
    const bolts = this.holes.filter((h) => h.bolt && this.isBoltAccessible(h.id));
    const open = this.holes.filter((h) => !h.bolt && this.isHoleOpen(h.id));
    const out = [];
    for (const b of bolts) {
      for (const o of open) out.push([b.id, o.id]);
    }
    return out;
  }

  isDeadlocked() {
    return !this.isWon() && !this.isSwinging() && this.availableMoves().length === 0;
  }

  /** Click/interaction entry point for selecting or placing a bolt at holeId. */
  pickHole(holeId) {
    if (!holeId) {
      const had = Boolean(this.selectedHole);
      this.selectedHole = null;
      return { ok: true, action: had ? 'deselect' : 'none' };
    }
    if (this.isWon()) return { ok: false, reason: 'won' };
    if (this.isSwinging()) return { ok: false, reason: 'busy' };
    const hole = this.holesById.get(holeId);
    if (!hole) return { ok: false, reason: 'invalid' };

    if (hole.bolt) {
      const blockers = this.getBoltBlockers(holeId);
      if (blockers.length) return { ok: false, reason: 'blocked', holeId, blockers };
      if (this.selectedHole === holeId) {
        this.selectedHole = null;
        return { ok: true, action: 'deselect', holeId };
      }
      this.selectedHole = holeId;
      return { ok: true, action: 'select', holeId };
    }

    if (this.selectedHole) {
      return this.placeBolt(holeId);
    }
    const blockers = this.getHoleBlockers(holeId);
    if (blockers.length) return { ok: false, reason: 'blocked', holeId, blockers };
    return { ok: false, reason: 'no-selection', holeId };
  }

  placeBolt(toHoleId) {
    if (!this.selectedHole) return { ok: false, reason: 'no-selection', holeId: toHoleId };
    return this.moveBolt(this.selectedHole, toHoleId);
  }

  moveBolt(fromHoleId, toHoleId) {
    if (this.isWon()) return { ok: false, reason: 'won' };
    if (this.isSwinging()) return { ok: false, reason: 'busy' };
    const from = this.holesById.get(fromHoleId);
    const to = this.holesById.get(toHoleId);
    if (!from || !to || !from.bolt || to.bolt || fromHoleId === toHoleId) {
      return { ok: false, reason: 'invalid' };
    }
    const boltBlockers = this.getBoltBlockers(fromHoleId);
    if (boltBlockers.length) return { ok: false, reason: 'blocked', holeId: fromHoleId, blockers: boltBlockers };
    const holeBlockers = this.getHoleBlockers(toHoleId);
    if (holeBlockers.length) return { ok: false, reason: 'blocked', holeId: toHoleId, blockers: holeBlockers };

    from.bolt = false;
    to.bolt = true;
    this.selectedHole = null;
    this.moves += 1;
    this.refreshAttachments(true);
    const events = this.events;
    this.events = [];
    return { ok: true, action: 'move', from: fromHoleId, to: toHoleId, events };
  }

  collidesAt(p, angle, pivotHole, localPivot) {
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const cx = pivotHole.x - (localPivot.lx * c - localPivot.ly * s);
    const cy = pivotHole.y - (localPivot.lx * s + localPivot.ly * c);

    for (const h of this.holes) {
      if (!h.bolt || h.id === pivotHole.id || h.topLayer < p.layer) continue;
      if (circleIntersectsPlateRects(h.x, h.y, PEG_R, p, cx, cy, angle)) return true;
    }
    for (const q of this.plates) {
      if (q === p || q.state !== 'active' || q.layer !== p.layer) continue;
      if (plateIntersectsPlate(p, cx, cy, angle, q)) return true;
    }
    return false;
  }

  _stepFixed(dt) {
    for (const p of this.plates) {
      if (p.state === 'falling') {
        p.vy += 1200 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.angle += p.omega * dt;
        if (p.y > 700) p.state = 'removed';
        continue;
      }
      if (p.state !== 'active' || p.attached.length !== 1 || p.settled) continue;

      const { hole: pivot, localHole: lp } = p.attached[0];
      const c0 = Math.cos(p.angle);
      const s0 = Math.sin(p.angle);
      p.x = pivot.x - (lp.lx * c0 - lp.ly * s0);
      p.y = pivot.y - (lp.lx * s0 + lp.ly * c0);

      const rx = p.x - pivot.x;
      const ry = p.y - pivot.y;
      const rxEff = Math.abs(rx) < 1.5 && ry < 0 ? (p.tiltBias || 1) * 24 : rx;
      const iPivot = p.iCm + p.mass * (lp.lx * lp.lx + lp.ly * lp.ly);
      const alpha = (p.mass * GRAVITY * rxEff) / iPivot;
      let omega = (p.omega + alpha * dt) * Math.exp(-DAMPING * dt);
      omega = Math.max(-MAX_OMEGA, Math.min(MAX_OMEGA, omega));

      const prevAngle = p.angle;
      const candAngle = prevAngle + omega * dt;
      let hit = false;

      if (this.collidesAt(p, candAngle, pivot, lp)) {
        hit = true;
        let lo = prevAngle;
        let hi = candAngle;
        for (let k = 0; k < 6; k++) {
          const mid = (lo + hi) * 0.5;
          if (this.collidesAt(p, mid, pivot, lp)) hi = mid;
          else lo = mid;
        }
        p.angle = lo;
        const speed = Math.abs(omega);
        if (speed > 0.6) this.events.push({ type: 'clunk', plateId: p.id, speed });
        p.omega = speed > 0.5 ? -omega * 0.14 : 0;
      } else {
        p.angle = candAngle;
        p.omega = omega;
      }

      const c1 = Math.cos(p.angle);
      const s1 = Math.sin(p.angle);
      p.x = pivot.x - (lp.lx * c1 - lp.ly * s1);
      p.y = pivot.y - (lp.lx * s1 + lp.ly * c1);

      const dAng = Math.abs(p.angle - prevAngle);
      if (dAng > 0.005) {
        for (const q of this.plates) {
          if (q !== p && q.state === 'active' && q.layer === p.layer && q.attached.length === 1 && q.settled) {
            q.settled = false;
            q.stillSteps = 0;
          }
        }
      }

      const nearStill = (hit && dAng < 0.002 && Math.abs(p.omega) < 0.2)
        || (dAng < 0.003 && Math.abs(p.omega) < 0.22 && Math.abs(alpha) < 3.5);
      if (nearStill) {
        p.stillSteps += 1;
        if (p.stillSteps >= 3) {
          p.omega = 0;
          p.settled = true;
        }
      } else {
        p.stillSteps = 0;
      }
    }
  }

  /** Advance physics using deterministic fixed steps; returns emitted events. */
  step(dt) {
    this._acc += Math.min(0.1, Math.max(0, Number(dt) || 0));
    while (this._acc >= FIXED_DT) {
      this._stepFixed(FIXED_DT);
      this._acc -= FIXED_DT;
    }
    const events = this.events;
    this.events = [];
    return events;
  }

  /** Advance deterministically until all active 1-bolt plates settle (or maxSteps reached). */
  settle(maxSteps = 300) {
    let steps = 0;
    while (steps < maxSteps && this.isSwinging()) {
      this._stepFixed(FIXED_DT);
      steps += 1;
    }
    this._acc = 0;
    const events = this.events;
    this.events = [];
    return { steps, settled: !this.isSwinging(), events };
  }

  clearedCount() {
    return this.plates.filter((p) => p.state !== 'active').length;
  }

  progress() {
    const total = this.plates.length;
    return total ? this.clearedCount() / total : 1;
  }

  holeAt(x, y, radius = HOLE_R + 7) {
    let best = null;
    let bestDist = radius;
    for (const h of this.holes) {
      const d = Math.hypot(x - h.x, y - h.y);
      if (d <= bestDist) {
        best = h;
        bestDist = d;
      }
    }
    return best;
  }

  snapshot() {
    return {
      title: this.def.title || '',
      moves: this.moves,
      selectedHole: this.selectedHole,
      swinging: this.isSwinging(),
      won: this.isWon(),
      deadlocked: this.isDeadlocked(),
      cleared: this.clearedCount(),
      total: this.plates.length,
      availableMoves: this.availableMoves().length,
      holes: this.holes.map((h) => ({ id: h.id, x: h.x, y: h.y, bolt: h.bolt, topLayer: h.topLayer })),
      plates: this.plates.map((p) => ({
        id: p.id,
        label: p.label,
        layer: p.layer,
        state: p.state,
        attachedCount: p.attached.length,
        angle: Math.round(p.angle * 1000) / 1000,
      })),
    };
  }

  stateKey() {
    const hBits = this.holes.map((h) => (h.bolt ? '1' : '0')).join('');
    const pState = this.plates.map((p) => (p.state !== 'active' ? 'X' : String(Math.round(p.angle * 30)))).join(',');
    return `${hBits}|${pState}`;
  }

  clone() {
    const c = new StripBoard(this.def);
    for (let i = 0; i < this.holes.length; i++) {
      c.holes[i].bolt = this.holes[i].bolt;
      c.holes[i].topLayer = this.holes[i].topLayer;
    }
    for (let i = 0; i < this.plates.length; i++) {
      const sp = this.plates[i];
      const dp = c.plates[i];
      dp.x = sp.x;
      dp.y = sp.y;
      dp.angle = sp.angle;
      dp.vx = sp.vx;
      dp.vy = sp.vy;
      dp.omega = sp.omega;
      dp.state = sp.state;
      dp.settled = sp.settled;
      dp.stillSteps = sp.stillSteps;
    }
    c.selectedHole = this.selectedHole;
    c.moves = this.moves;
    c._acc = this._acc;
    c.refreshAttachments(false);
    for (let i = 0; i < this.plates.length; i++) {
      c.plates[i].settled = this.plates[i].settled;
      c.plates[i].omega = this.plates[i].omega;
      c.plates[i].stillSteps = this.plates[i].stillSteps;
    }
    return c;
  }
}

/** Validate initial board geometry, hole bounds, plate pins, and layer intersections. */
export function validateStripBoard(def) {
  const errs = [];
  if (!def || !def.frame || !Array.isArray(def.holes) || !Array.isArray(def.plates)) {
    return ['Board definition missing frame, holes, or plates'];
  }
  const holeIds = new Set();
  for (const h of def.holes) {
    if (!h.id) errs.push('Hole missing id');
    else if (holeIds.has(h.id)) errs.push(`Duplicate hole id: ${h.id}`);
    holeIds.add(h.id);
    if (
      h.x < def.frame.x + HOLE_R || h.x > def.frame.x + def.frame.w - HOLE_R
      || h.y < def.frame.y + HOLE_R || h.y > def.frame.y + def.frame.h - HOLE_R
    ) {
      errs.push(`Hole ${h.id} sits outside frame bounds`);
    }
  }

  const plateIds = new Set();
  for (const p of def.plates) {
    if (!p.id) errs.push('Plate missing id');
    else if (plateIds.has(p.id)) errs.push(`Duplicate plate id: ${p.id}`);
    plateIds.add(p.id);
    if (![0, 1, 2].includes(p.layer)) errs.push(`Plate ${p.id} has invalid layer ${p.layer}`);
    if (!Array.isArray(p.rects) || !p.rects.length) errs.push(`Plate ${p.id} has no rects`);
    for (const hid of p.holes || []) {
      if (!holeIds.has(hid)) errs.push(`Plate ${p.id} references unknown hole ${hid}`);
    }
  }

  const board = new StripBoard(def);
  for (const p of board.plates) {
    if (p.attached.length < 2) {
      errs.push(`Plate ${p.id} starts with ${p.attached.length} attached bolts (< 2)`);
    }
    for (const lh of p.localHoles) {
      const inside = p.localRects.some(
        (r) => lh.lx >= r.x + 8 && lh.lx <= r.x + r.w - 8 && lh.ly >= r.y + 8 && lh.ly <= r.y + r.h - 8,
      );
      if (!inside) errs.push(`Plate ${p.id} hole ${lh.id} lacks 8px margin inside plate rects`);
    }
  }

  for (let i = 0; i < board.plates.length; i++) {
    for (let j = i + 1; j < board.plates.length; j++) {
      const a = board.plates[i];
      const b = board.plates[j];
      if (a.layer === b.layer && plateIntersectsPlate(a, a.x, a.y, a.angle, b)) {
        errs.push(`Same-layer intersection at t=0: ${a.id} vs ${b.id}`);
      }
    }
  }

  for (const h of board.holes) {
    if (!h.bolt) continue;
    for (const p of board.plates) {
      if (p.attached.some((a) => a.hole.id === h.id)) continue;
      if (h.topLayer >= p.layer && circleIntersectsPlateRects(h.x, h.y, PEG_R, p, p.x, p.y, p.angle)) {
        errs.push(`Bolt ${h.id} (topLayer ${h.topLayer}) intersects solid plate ${p.id} (layer ${p.layer})`);
      }
    }
  }
  return errs;
}

/** Deterministic A* / best-first solver over settled board states. */
export function solveStripBoard(def, maxStates = 6000) {
  const start = new StripBoard(def);
  const visited = new Set([start.stateKey()]);
  const score = (b, depth) => {
    const active = b.plates.filter((p) => p.state === 'active');
    const pinnedBolts = new Set();
    let totalPins = 0;
    for (const p of active) {
      totalPins += p.attached.length;
      for (const a of p.attached) pinnedBolts.add(a.hole.id);
    }
    return depth + active.length * 1.5 + pinnedBolts.size * 1.2 + totalPins * 0.35;
  };

  const heap = [];
  const push = (item) => {
    heap.push(item);
    let i = heap.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (heap[parent].f <= heap[i].f) break;
      [heap[parent], heap[i]] = [heap[i], heap[parent]];
      i = parent;
    }
  };
  const pop = () => {
    const top = heap[0];
    const last = heap.pop();
    if (heap.length) {
      heap[0] = last;
      let i = 0;
      while (true) {
        const l = 2 * i + 1;
        const r = 2 * i + 2;
        let m = i;
        if (l < heap.length && heap[l].f < heap[m].f) m = l;
        if (r < heap.length && heap[r].f < heap[m].f) m = r;
        if (m === i) break;
        [heap[i], heap[m]] = [heap[m], heap[i]];
        i = m;
      }
    }
    return top;
  };

  push({ board: start, path: [], f: score(start, 0) });
  let explored = 0;
  while (heap.length && explored < maxStates) {
    const { board, path } = pop();
    explored += 1;
    if (board.isWon()) return { moves: path, explored };
    if (path.length >= 20) continue;

    for (const [fromId, toId] of board.availableMoves()) {
      const next = board.clone();
      const res = next.moveBolt(fromId, toId);
      if (!res.ok) continue;
      next.settle(300);
      if (next.isSwinging() || next.isDeadlocked()) continue;
      const key = next.stateKey();
      if (visited.has(key)) continue;
      visited.add(key);
      push({ board: next, path: [...path, [fromId, toId]], f: score(next, path.length + 1) });
    }
  }
  return { moves: null, explored };
}

/** Deterministic BFS up to maxDepth to locate a reachable deadlock/trap state. */
export function findStripTrap(def, maxDepth = 5, maxStates = 6000) {
  const start = new StripBoard(def);
  const visited = new Set([start.stateKey()]);
  const queue = [{ board: start, path: [] }];
  let head = 0;
  let explored = 0;

  while (head < queue.length && explored < maxStates) {
    const { board, path } = queue[head++];
    explored += 1;
    if (board.isDeadlocked()) return { moves: path, explored };
    if (path.length >= maxDepth) continue;

    for (const [fromId, toId] of board.availableMoves()) {
      const next = board.clone();
      const res = next.moveBolt(fromId, toId);
      if (!res.ok) continue;
      next.settle(300);
      if (next.isSwinging()) continue;
      const key = next.stateKey();
      if (visited.has(key)) continue;
      visited.add(key);
      queue.push({ board: next, path: [...path, [fromId, toId]] });
    }
  }
  return { moves: null, explored };
}
