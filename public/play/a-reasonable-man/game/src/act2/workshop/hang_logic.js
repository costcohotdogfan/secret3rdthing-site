// Bay 2, hanging plate alone: the rules of the one-man hoist and of running bolts in, with no drawing and
// no DOM. Numbers (speeds, tolerances, how far a sheet may cock before a nut binds) and the list of sheets
// come from data/act2.json (workshop.hang); nothing here knows what a sheet is called.
//
//   HoistRig     a trolley on a beam, a chain, and whatever hangs from it. The load swings when the trolley
//                moves and only time (or a careful hand on the trolley) settles it.
//   BoltPattern  bolts round a sheet, each run down in a number of pulls. Pull one side down too far ahead
//                of the other and the sheet cocks on its studs and the nut binds.
//   HangJob      the whole stage: each sheet in turn comes off the rack on the hook, is brought to its
//                outline on the machine, pinned, and bolted.

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// Where things are on the bench sheet (960 x 540).
export const HANG_VIEW = {
  beamY: 42, minX: 96, maxX: 884, rackX: 806, floorY: 395, minL: 24,
  sling: { side: 16, roof: 34 },
};

export class HoistRig {
  // bounds: { minX, maxX, minL, maxL, beamY }. physics: { trolleySpeed, trolleyAccel, chainSpeed, gravity, damping }.
  constructor(physics = {}, bounds = {}) {
    this.p = {
      trolleySpeed: Number(physics.trolleySpeed) || 130,
      trolleyAccel: Number(physics.trolleyAccel) || 430,
      chainSpeed: Number(physics.chainSpeed) || 64,
      gravity: Number(physics.gravity) || 900,
      damping: Number(physics.damping) || 1,
    };
    this.b = { minX: 70, maxX: 890, minL: 24, maxL: 330, beamY: 42, ...bounds };
    this.reset();
  }

  reset() {
    this.x = this.b.maxX - 60;
    this.vx = 0;
    this.L = this.b.minL + 30;
    this.vL = 0;
    this.theta = 0; // radians from straight down, positive swings toward +x
    this.omega = 0;
    this.offset = 0; // from the hook down to the middle of what hangs on it
    this.linksRun = 0; // chain paid in or out, in sheet units, for the ratchet sound
  }

  get reach() { return this.L + this.offset; }

  hook() {
    return [this.x + Math.sin(this.theta) * this.L, this.b.beamY + Math.cos(this.theta) * this.L];
  }

  // The middle of the load (or the hook itself when nothing hangs on it).
  load() {
    const r = this.reach;
    return [this.x + Math.sin(this.theta) * r, this.b.beamY + Math.cos(this.theta) * r];
  }

  // How fast the load is moving, sheet units per second.
  speed() {
    return Math.hypot(this.vx + this.omega * this.reach * Math.cos(this.theta), this.vL);
  }

  // input: { dir: -1 | 0 | 1 (trolley), chain: -1 (up) | 0 | 1 (down) }
  step(dt, input = {}) {
    const dir = clamp(Math.round(Number(input.dir) || 0), -1, 1);
    const chain = clamp(Math.round(Number(input.chain) || 0), -1, 1);
    let left = clamp(dt, 0, 0.25);
    while (left > 1e-6) {
      const h = Math.min(1 / 120, left);
      left -= h;
      const p = this.p;
      const want = dir * p.trolleySpeed;
      let ax = clamp((want - this.vx) / h, -p.trolleyAccel, p.trolleyAccel);
      let nx = this.x + (this.vx + ax * h) * h;
      if (nx <= this.b.minX || nx >= this.b.maxX) {
        // The end stop: the trolley stops dead and the load keeps going.
        nx = clamp(nx, this.b.minX, this.b.maxX);
        ax = -this.vx / h;
      }
      this.vx += ax * h;
      if (Math.abs(this.vx) < 0.01 && dir === 0) this.vx = 0;
      this.x = nx;
      const before = this.L;
      this.L = clamp(this.L + chain * p.chainSpeed * h, this.b.minL, this.b.maxL);
      this.vL = (this.L - before) / h;
      this.linksRun += Math.abs(this.L - before);
      const r = Math.max(20, this.reach);
      const alpha = -(p.gravity / r) * Math.sin(this.theta) - (ax / r) * Math.cos(this.theta) - p.damping * this.omega;
      this.omega += alpha * h;
      this.theta += this.omega * h;
    }
  }
}

// Where the bolts go on a sheet, in sheet units: x and y each run -1 .. 1 from the middle to the edges.
export function boltLayout(count) {
  const n = Math.max(4, Math.round(Number(count) || 6));
  if (n === 4) return [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  if (n === 6) return [[-1, -1], [0, -1], [1, -1], [1, 1], [0, 1], [-1, 1]];
  if (n === 8) return [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]];
  // Anything else: evenly round the edge of the sheet.
  const out = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 - Math.PI * 0.75;
    const m = Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a)));
    out.push([Math.cos(a) / m, Math.sin(a) / m]);
  }
  return out;
}

export class BoltPattern {
  // positions: [[x, y], ...] in sheet units. rules: { pulls, limit }.
  constructor(positions, rules = {}) {
    this.positions = positions.map(([x, y]) => [Number(x), Number(y)]);
    this.pulls = Math.max(1, Math.round(Number(rules.pulls) || 2));
    this.limit = Number(rules.limit) > 0 ? Number(rules.limit) : 1.5;
    this.reset();
  }

  reset() {
    this.tension = this.positions.map(() => 0);
    this.binds = 0;
    this.order = []; // bolt index of every pull that went in, in order
  }

  // Which way the sheet is cocked, and how far: the sum of every pull so far, each at its bolt.
  imbalance(tension = this.tension) {
    let x = 0;
    let y = 0;
    this.positions.forEach(([px, py], i) => { x += px * tension[i]; y += py * tension[i]; });
    return [x, y];
  }

  lean() {
    const [x, y] = this.imbalance();
    return Math.hypot(x, y);
  }

  // Where the level would sit after one more pull on this bolt.
  imbalanceAfter(index) {
    const [x, y] = this.imbalance();
    const [px, py] = this.positions[index] || [0, 0];
    return [x + px, y + py];
  }

  leanAfter(index) {
    const [x, y] = this.imbalanceAfter(index);
    return Math.hypot(x, y);
  }

  isFull(index) { return this.tension[index] >= this.pulls; }

  // Every bolt that would take a pull right now. If none of them would sit within the limit, the one that
  // cocks the sheet least is allowed anyway, so there is always something to turn.
  legalPulls() {
    const open = this.positions.map((_, i) => i).filter((i) => !this.isFull(i));
    const within = open.filter((i) => this.leanAfter(i) <= this.limit + 1e-9);
    if (within.length || !open.length) return within;
    const least = Math.min(...open.map((i) => this.leanAfter(i)));
    return open.filter((i) => this.leanAfter(i) <= least + 1e-9);
  }

  canPull(index) {
    if (!this.positions[index]) return { ok: false, reason: 'none' };
    if (this.isFull(index)) return { ok: false, reason: 'full' };
    return this.legalPulls().includes(index) ? { ok: true } : { ok: false, reason: 'bind' };
  }

  // One pull on the wrench. { ok, torqued (this bolt is now done), done (so is the sheet) } or { ok: false, reason }.
  pull(index) {
    const check = this.canPull(index);
    if (!check.ok) {
      if (check.reason === 'bind') this.binds += 1;
      return check;
    }
    this.tension[index] += 1;
    this.order.push(index);
    return { ok: true, torqued: this.isFull(index), done: this.isDone() };
  }

  // The pull a careful hand would make next: whichever leaves the sheet sitting flattest.
  bestPull() {
    const legal = this.legalPulls();
    if (!legal.length) return -1;
    return legal.reduce((best, i) => (this.leanAfter(i) < this.leanAfter(best) - 1e-9 ? i : best), legal[0]);
  }

  isDone() { return this.tension.every((t) => t >= this.pulls); }

  pullsDone() { return this.tension.reduce((a, b) => a + b, 0); }

  pullsNeeded() { return this.positions.length * this.pulls; }

  progress() {
    const total = this.pullsNeeded();
    return total ? this.pullsDone() / total : 1;
  }
}

// ---------- The sheets themselves, cut from the machine's armour outline ----------

// The part of a polygon on one side of the vertical line at x.
export function clipPolyX(poly, x, keepLeft) {
  const inside = (p) => (keepLeft ? p[0] <= x + 1e-9 : p[0] >= x - 1e-9);
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const ia = inside(a);
    const ib = inside(b);
    if (ia) out.push([a[0], a[1]]);
    if (ia !== ib && Math.abs(b[0] - a[0]) > 1e-9) {
      const t = (x - a[0]) / (b[0] - a[0]);
      out.push([x, a[1] + (b[1] - a[1]) * t]);
    }
  }
  return out.filter((p, i) => {
    const q = out[(i + out.length - 1) % out.length];
    return Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-6;
  });
}

export function polyBox(poly) {
  const xs = poly.map((p) => p[0]);
  const ys = poly.map((p) => p[1]);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}

// The sheets a machine takes, in machine space (240 x 120, facing right), from the outline the bench already
// draws: `shell` is { RB, RT, R0, R1, G1, D1, N0, N1 } and `joint` is the x where the two side sheets meet.
export function plateShapes(machine = {}) {
  const s = machine.shell || {};
  const pt = (k, fallback) => (Array.isArray(s[k]) ? s[k] : fallback);
  const RB = pt('RB', [56, 80]);
  const RT = pt('RT', [56, 30]);
  const R0 = pt('R0', [62, 22]);
  const R1 = pt('R1', [114, 22]);
  const G1 = pt('G1', [132, 44]);
  const D1 = pt('D1', [176, 44]);
  const N0 = pt('N0', [182, 50]);
  const N1 = pt('N1', [182, 80]);
  const outline = [RB, RT, R0, R1, G1, D1, N0, N1];
  const joint = Number.isFinite(Number(machine.joint)) ? Number(machine.joint) : R1[0];
  return {
    cab: { kind: 'side', poly: clipPolyX(outline, joint, true) },
    engine: { kind: 'side', poly: clipPolyX(outline, joint, false) },
    roof: { kind: 'roof', poly: [[R0[0] - 2, R0[1] - 3.4], [R1[0] + 2, R0[1] - 3.4], [R1[0] + 2, R0[1] - 0.2], [R0[0] - 2, R0[1] - 0.2]] },
  };
}

export class HangJob {
  // cfg: workshop.hang. machine: { shell, joint }. side: machine space -> sheet space { ox, oy, s }.
  constructor(cfg = {}, machine = {}, side = { ox: 84, oy: 66, s: 3.1 }, view = HANG_VIEW) {
    this.cfg = cfg;
    this.view = view;
    const tol = cfg.tolerance || {};
    this.tol = {
      distance: Number(tol.distance) > 0 ? Number(tol.distance) : 9,
      speed: Number(tol.speed) > 0 ? Number(tol.speed) : 26,
      angle: Number(tol.angle) > 0 ? Number(tol.angle) : 0.07,
    };
    const shapes = plateShapes(machine);
    this.plates = (cfg.plates || []).map((p) => {
      const shape = shapes[p.zone] || shapes.cab;
      const onSheet = shape.poly.map(([x, y]) => [side.ox + x * side.s, side.oy + y * side.s]);
      const box = polyBox(onSheet);
      const cx = box.x + box.w / 2;
      const cy = box.y + box.h / 2;
      return {
        id: p.id,
        label: p.label || p.id,
        zone: p.zone,
        kind: shape.kind,
        poly: onSheet.map(([x, y]) => [x - cx, y - cy]), // about its own middle
        w: box.w,
        h: box.h,
        target: [cx, cy],
        sling: Number(view.sling?.[shape.kind]) || 16,
        bolts: new BoltPattern(boltLayout(p.bolts), cfg.torque || {}),
        state: 'racked',
        assisted: false,
      };
    });
    this.rig = new HoistRig(cfg.physics || {}, { minX: view.minX, maxX: view.maxX, minL: view.minL, maxL: 330, beamY: view.beamY });
    this.index = 0;
    this.phase = this.plates.length ? 'hoist' : 'done';
    this.beat = 0;
    this.sets = 0;
    if (this.plates.length) this.sling(0);
  }

  get plate() { return this.plates[this.index] || null; }

  // Chain length that puts this sheet's middle at height y.
  chainFor(plate, y) {
    return y - this.view.beamY - (plate.sling + plate.h / 2);
  }

  // Take the next sheet off the rack: it starts on the hook, just clear of the floor.
  sling(index) {
    const plate = this.plates[index];
    if (!plate) return;
    const { rig, view } = this;
    plate.state = 'slung';
    rig.b.maxL = Math.max(view.minL + 8, this.chainFor(plate, view.floorY - 3 - plate.h / 2));
    rig.x = view.rackX;
    rig.vx = 0;
    rig.theta = 0;
    rig.omega = 0;
    rig.vL = 0;
    rig.offset = plate.sling + plate.h / 2;
    rig.L = clamp(this.chainFor(plate, view.floorY - 12 - plate.h / 2), view.minL, rig.b.maxL);
  }

  // Where the trolley and chain have to be for the sheet on the hook to sit on its outline.
  aim() {
    const plate = this.plate;
    if (!plate) return null;
    return { x: plate.target[0], L: this.chainFor(plate, plate.target[1]) };
  }

  // What stands between the sheet on the hook and a pin. `near`, `still` and `ready` are the rule set() goes
  // by. `aligned`, `level` and `settled` are the same rule read out one part at a time for the gauge under the
  // beam: on the outline, hanging plumb, not moving. Nothing here has a tolerance of its own:
  // near = aligned, still = level and settled, ready = all three.
  status() {
    const plate = this.plate;
    if (!plate || this.phase !== 'hoist') {
      return { distance: 0, speed: 0, angle: 0, near: false, still: false, ready: false, aligned: false, level: false, settled: false, dx: 0, dy: 0 };
    }
    const [lx, ly] = this.rig.load();
    const distance = Math.hypot(lx - plate.target[0], ly - plate.target[1]);
    const speed = this.rig.speed();
    const angle = Math.abs(this.rig.theta);
    const near = distance <= this.tol.distance;
    const level = angle <= this.tol.angle;
    const settled = speed <= this.tol.speed;
    const still = settled && level;
    return {
      distance, speed, angle, near, still, ready: near && still,
      aligned: near, level, settled,
      dx: lx - plate.target[0], dy: ly - plate.target[1],
    };
  }

  // input: { dir, chain }. Returns what happened: [{ type: 'next' | 'done' }].
  step(dt, input = {}) {
    const events = [];
    if (this.phase === 'hoist') {
      this.rig.step(dt, input);
    } else {
      // Nothing on the hook: it runs back up out of the way on its own.
      this.rig.step(dt, { dir: 0, chain: -1 });
      if (this.phase === 'bolt' && this.plate && this.plate.state === 'torqued') {
        this.beat -= dt;
        if (this.beat <= 0) events.push(this.advance());
      }
    }
    return events;
  }

  // Pin the sheet where it hangs. It has to be on the outline, and it has to have stopped.
  set() {
    if (this.phase !== 'hoist' || !this.plate) return { ok: false, reason: 'phase' };
    const st = this.status();
    if (!st.near) return { ok: false, reason: 'far', distance: st.distance };
    if (!st.still) return { ok: false, reason: 'swinging', speed: st.speed };
    this.pin();
    return { ok: true, plate: this.plate.id };
  }

  pin() {
    this.plate.state = 'set';
    this.phase = 'bolt';
    this.sets += 1;
    this.rig.offset = 0;
    this.rig.b.maxL = 330;
  }

  // One pull on a bolt of the pinned sheet.
  pull(index) {
    const plate = this.plate;
    if (this.phase !== 'bolt' || !plate || plate.state !== 'set') return { ok: false, reason: 'phase' };
    const res = plate.bolts.pull(index);
    if (res.ok && res.done) {
      plate.state = 'torqued';
      this.beat = 0.9; // long enough to see the last bolt seat before the next sheet comes off the rack
    }
    return res;
  }

  advance() {
    if (!this.plate || this.plate.state !== 'torqued') return { type: 'none' };
    this.index += 1;
    this.beat = 0;
    if (this.index < this.plates.length) {
      this.phase = 'hoist';
      this.sling(this.index);
      return { type: 'next', plate: this.plate.id };
    }
    this.phase = 'done';
    return { type: 'done' };
  }

  // The way through for a hand that cannot work the hoist: carry the sheet across and run its bolts down in
  // a sound order. It is recorded on the sheet.
  finishCurrent() {
    const plate = this.plate;
    if (!plate || this.phase === 'done') return { ok: false, reason: 'done' };
    if (this.phase === 'hoist') {
      const aim = this.aim();
      this.rig.x = clamp(aim.x, this.rig.b.minX, this.rig.b.maxX);
      this.rig.L = clamp(aim.L, this.rig.b.minL, this.rig.b.maxL);
      this.rig.vx = 0;
      this.rig.vL = 0;
      this.rig.theta = 0;
      this.rig.omega = 0;
      this.pin();
    }
    plate.assisted = true;
    for (let guard = 0; guard < 200 && plate.state === 'set'; guard++) {
      const next = plate.bolts.bestPull();
      if (next < 0) break;
      this.pull(next);
    }
    const event = this.advance();
    return { ok: true, plate: plate.id, event };
  }

  isDone() { return this.phase === 'done'; }

  doneCount() { return this.plates.filter((p) => p.state === 'torqued').length; }

  binds() { return this.plates.reduce((sum, p) => sum + p.bolts.binds, 0); }

  // 0 .. 1: a pinned sheet is half the job, its bolts the other half.
  share() {
    if (!this.plates.length) return 1;
    const each = this.plates.map((p) => (p.state === 'torqued' ? 1 : p.state === 'set' ? 0.5 + 0.5 * p.bolts.progress() : 0));
    return each.reduce((a, b) => a + b, 0) / this.plates.length;
  }

  snapshot() {
    const st = this.status();
    const aim = this.phase === 'hoist' ? this.aim() : null;
    const round = (v) => Math.round(v * 100) / 100;
    return {
      phase: this.phase,
      index: this.index,
      done: this.doneCount(),
      total: this.plates.length,
      binds: this.binds(),
      plates: this.plates.map((p) => ({ id: p.id, state: p.state, assisted: p.assisted, tension: p.bolts.tension.slice(), binds: p.bolts.binds })),
      rig: { x: round(this.rig.x), L: round(this.rig.L), theta: round(this.rig.theta), omega: round(this.rig.omega), vx: round(this.rig.vx) },
      load: this.rig.load().map(round),
      aim: aim ? { x: round(aim.x), L: round(aim.L) } : null,
      distance: round(st.distance),
      speed: round(st.speed),
      ready: st.ready,
      // The three lamps of the gauge, as they are lit right now.
      gate: { aligned: st.aligned, level: st.level, still: st.settled },
    };
  }
}
