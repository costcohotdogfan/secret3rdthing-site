// Act 2 state machine: liquidation, receipts posted for the neighbors (who send very little),
// classifieds (listings, one-time gigs, and four large one-time cash exits), the base-machine lot,
// parts ordering, and the build the Bay 2 bench hands to Act 3.
// Pure and data-driven. No item IDs, supplier IDs, prices, or lines are hardcoded here:
// everything comes from data/act2.json plus the Materials rows in data/bureaucracy.json.
// No DOM access — safe to run under Node for tests.

import { formatClock } from '../engine.js';

export { formatClock };

/** Act 2 deals in four-figure sums, so money gets thousands separators: $4,480.00 */
export function formatMoney(amount) {
  const n = Number(amount) || 0;
  const abs = Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${n < 0 ? '-' : ''}$${abs}`;
}

/** "1 sheet", "2 sheets" — singular forms come from the Materials rows (unitSingular). */
function unitFor(row, qty) {
  return Number(qty) === 1 && row.unitSingular ? row.unitSingular : row.unit;
}

const EPS = 1e-9;

function round2(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

function interpolate(str, vars) {
  if (!str) return '';
  return String(str).replace(/\{(\w+)\}/g, (_, k) => (vars[k] !== undefined ? vars[k] : `{${k}}`));
}

/** A line in data may be a string or an array of strings; arrays rotate so repeats do not sound the same. */
function variant(value, n = 0) {
  if (Array.isArray(value)) return value.length ? value[((n % value.length) + value.length) % value.length] : '';
  return value || '';
}

export function formatQty(n) {
  const v = round2(n);
  return Number.isInteger(v) ? String(v) : v.toFixed(2);
}

export class Act2Engine {
  /**
   * @param {object} data           data/act2.json
   * @param {object[]} materialRows data/bureaucracy.json -> materialsTab.rows (id, need, unit, unitCost, supplierId...)
   * @param {object|null} handoff   Act 1 snapshot (see src/act2/handoff.js); falls back to data.meta.defaultHandoff
   */
  constructor(data, materialRows, handoff = null) {
    this.data = data;
    this.materialRows = materialRows;
    this.handoff = handoff && Array.isArray(handoff.receipts) ? handoff : data.meta.defaultHandoff;
    this.listeners = new Set();
    this.sfxListeners = new Set();
    this.reset();
  }

  reset() {
    const m = this.data.meta;
    const items = {};
    // Room things and listing-only keepsakes share one status map: present | sold | repurposed
    for (const id of this.thingIds()) items[id] = 'present';
    const materials = {};
    for (const row of this.materialRows) materials[row.id] = { have: 0 };
    // Whatever the mail left him in Act 1 is already leaning on the wall of the bay. It can only
    // ever cover part of a row: nobody inherits their way out of the whole order.
    const inherited = [];
    for (const gift of Array.isArray(this.handoff.inherited) ? this.handoff.inherited : []) {
      const row = this.materialRows.find((r) => r.id === gift?.item);
      const quantity = Math.floor(Number(gift?.quantity));
      if (!row || !(quantity > 0)) continue;
      const credited = Math.min(quantity, Math.max(0, Math.ceil(row.need) - 1 - materials[row.id].have));
      if (credited <= 0) continue;
      materials[row.id].have = round2(materials[row.id].have + credited);
      inherited.push({ item: row.id, quantity: credited, note: String(gift.note || '') });
    }

    this.state = {
      day: m.startDay,
      minute: m.startMinute,
      cash: round2(m.startingCash),
      room: m.startRoom,
      panel: null, // null | 'fund' | 'suppliers'
      activeTab: 'materials',
      items,
      flags: new Set(),
      materials,
      inherited, // [{ item, quantity, note }] credited to the Materials rows before anything is bought
      focus: null, // { itemId, options: [{ id, label, enabled }] }
      fund: { posted: new Set(), raised: 0, feed: [] },
      fundTab: this.data.classifieds?.tabs?.[0]?.id || null,
      gigsDone: new Set(),
      marks: [],
      pendingPhoto: null,
      financeTaken: new Set(),
      chassis: null,
      build: null, // what the Bay 2 bench has set so far; see getBuild()
      supplierId: null,
      ledger: [],
      jobsDone: 0,
      jobCounts: {},
      salvageDone: 0,
      ordersPlaced: 0,
      lookCounts: {},
      benchBails: [],
      ended: false,
      lastMessage: { speaker: m.narrator || '', text: m.openingLine || '', outcome: null, kind: 'look' },
    };
    this.logLedger(this.data.ledger?.openingLabel || 'Cash on hand', this.state.cash, 0, '');
    for (const gift of inherited) {
      const row = this.materialRows.find((r) => r.id === gift.item);
      const label = interpolate(this.data.ledger?.inheritedLabel || '{item} × {qty} {unit}', {
        item: row.item, qty: formatQty(gift.quantity), unit: unitFor(row, gift.quantity),
      });
      this.logLedger(label, 0, 0, gift.note);
    }
    this.emit();
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  onSfx(fn) {
    this.sfxListeners.add(fn);
    return () => this.sfxListeners.delete(fn);
  }

  triggerSfx(kind) {
    for (const fn of this.sfxListeners) fn(kind);
  }

  emit() {
    for (const fn of this.listeners) fn(this.state, this);
  }

  // ---------- Clock & ledger ----------

  advanceClock(minutes) {
    const m = this.data.meta;
    this.state.minute += Math.max(0, Number(minutes) || 0);
    while (this.state.minute >= m.dayEndMinute) {
      this.state.day += 1;
      this.state.minute = m.dayStartMinute + (this.state.minute - m.dayEndMinute);
    }
  }

  logLedger(label, cashIn, cashOut, note) {
    this.state.ledger.push({
      day: this.state.day,
      minute: this.state.minute,
      label,
      in: round2(cashIn),
      out: round2(cashOut),
      balance: round2(this.state.cash),
      note: note || '',
    });
  }

  say(text, { speaker = '', outcome = null, kind = 'look' } = {}) {
    this.state.lastMessage = { speaker, text, outcome, kind };
  }

  // ---------- Receipts (Act 1 handoff) & local relief ----------

  /**
   * What the neighbors send for one posted receipt: fund.relief.base, plus perDollar for every
   * dollar of the fee, plus citationBonus on a citation, rounded to the nearest roundTo.
   * A bigger Act 1 bill still raises more. It is not much more.
   */
  reliefFor(receipt) {
    const cfg = this.data.fund.relief || {};
    const num = (v) => Number(v) || 0;
    const raw = num(cfg.base) + num(receipt.feePaid) * num(cfg.perDollar) + (receipt.isCitation ? num(cfg.citationBonus) : 0);
    const step = num(cfg.roundTo) > 0 ? num(cfg.roundTo) : 0.01;
    return round2(Math.max(0, Math.round(raw / step + EPS) * step));
  }

  getReceipts() {
    return this.handoff.receipts.map((r) => {
      const posted = this.state.fund.posted.has(r.id);
      return { ...r, posted, raises: this.reliefFor(r) };
    });
  }

  postReceipt(receiptId, { silent = false } = {}) {
    if (this.state.ended) return false;
    const receipt = this.getReceipts().find((r) => r.id === receiptId);
    if (!receipt || receipt.posted) return false;
    const fund = this.data.fund;
    const n = this.state.fund.posted.size;
    const donor = fund.donors.length ? fund.donors[n % fund.donors.length] : { name: '', gesture: '', comment: '' };

    this.state.fund.posted.add(receipt.id);
    this.state.fund.raised = round2(this.state.fund.raised + receipt.raises);
    this.state.cash = round2(this.state.cash + receipt.raises);

    const vars = {
      donor: donor.name,
      gesture: donor.gesture || '',
      amount: formatMoney(receipt.raises),
      receipt: receipt.id,
      receiptName: receipt.name,
      office: receipt.office,
    };
    const line = interpolate(receipt.isCitation ? fund.citationPostedLine || fund.receiptPostedLine : fund.receiptPostedLine, vars);
    this.state.fund.feed.unshift({
      receiptId: receipt.id,
      amount: receipt.raises,
      donor: donor.name,
      gesture: donor.gesture || '',
      comment: donor.comment,
      line,
    });
    this.logLedger(interpolate(fund.ledgerNote || '{receipt}', vars), receipt.raises, 0, interpolate(fund.ledgerDetail || '{donor}', vars));
    this.say(line, { speaker: fund.siteName, outcome: `+${formatMoney(receipt.raises)}`, kind: 'fund' });
    this.triggerSfx('cash');
    if (!silent) this.emit();
    return true;
  }

  postAllReceipts() {
    let any = false;
    for (const r of this.getReceipts()) {
      if (!r.posted && this.postReceipt(r.id, { silent: true })) any = true;
    }
    if (any) this.emit();
    return any;
  }

  // ---------- Materials & ordering ----------

  getMaterial(materialId) {
    const row = this.materialRows.find((r) => r.id === materialId);
    if (!row) return null;
    const have = this.state.materials[materialId].have;
    const remaining = Math.max(0, round2(row.need - have));
    return {
      ...row,
      have,
      remaining,
      // You can only order whole units; a hammered-flat medal does not get you out of a sheet of plate.
      orderQty: remaining > EPS ? Math.ceil(remaining - EPS) : 0,
      complete: have + EPS >= row.need,
      supplier: this.data.suppliers[row.supplierId] || null,
    };
  }

  getMaterials() {
    return this.materialRows.map((r) => this.getMaterial(r.id));
  }

  /** Everything still to buy. Until a base machine is chosen, the cheapest lot is counted. */
  remainingCost() {
    const materials = this.getMaterials().reduce((sum, m) => sum + m.orderQty * m.unitCost, 0);
    return round2(materials + (this.chassisPending() ? this.chassisFloorCost() : 0));
  }

  /** The Materials rows only. See readyToClose() for what the bay door asks. */
  materialsComplete() {
    return this.getMaterials().every((m) => m.complete);
  }

  readyToClose() {
    return this.materialsComplete() && !(this.data.chassis?.required && this.chassisPending());
  }

  // ---------- Base machine ----------

  getChassisOptions() {
    const cfg = this.data.chassis;
    if (!cfg) return [];
    return Object.values(cfg.options).map((o) => ({
      ...o,
      chosen: this.state.chassis === o.id,
      available: !this.state.ended && !this.state.chassis,
      affordable: this.state.cash + EPS >= o.cost,
    }));
  }

  getChassis() {
    return this.state.chassis ? this.data.chassis.options[this.state.chassis] : null;
  }

  chassisPending() {
    return Boolean(this.data.chassis) && !this.state.chassis;
  }

  chassisFloorCost() {
    const costs = Object.values(this.data.chassis?.options || {}).map((o) => o.cost);
    return costs.length ? Math.min(...costs) : 0;
  }

  /** Buy one base machine. One per act; there is no trading it back. */
  chooseChassis(chassisId) {
    if (this.state.ended) return false;
    const cfg = this.data.chassis;
    if (!cfg || !Object.prototype.hasOwnProperty.call(cfg.options, chassisId)) return false;
    const option = cfg.options[chassisId];
    const supplier = this.data.suppliers[cfg.supplierId] || {};
    const speaker = supplier.contact || supplier.name || '';
    this.state.supplierId = cfg.supplierId;
    const vars = { item: option.name, cost: formatMoney(option.cost), cash: formatMoney(this.state.cash) };

    const refusal = this.state.chassis ? supplier.alreadyLine : this.state.cash + EPS < option.cost ? supplier.cantAffordLine : null;
    if (refusal !== null) {
      this.say(interpolate(variant(refusal, this.state.ordersPlaced), vars), { speaker, kind: 'supplier' });
      this.emit();
      return false;
    }

    this.state.cash = round2(this.state.cash - option.cost);
    this.state.chassis = option.id;
    this.advanceClock(cfg.minutes ?? 30);
    this.logLedger(`${cfg.rowLabel}: ${option.name}`, 0, option.cost, supplier.name || '');
    this.say(interpolate(option.line, vars), {
      speaker,
      outcome: `${cfg.rowLabel}: ${option.name} · −${formatMoney(option.cost)}`,
      kind: 'supplier',
    });
    this.triggerSfx('order');
    this.emit();
    return true;
  }

  // ---------- The Bay 2 bench: what goes onto the base machine ----------

  /**
   * Bench options: front rigs, plate layouts, camera ports, and which repurposed things get mounted.
   * Read from data.workshop. Nothing about them is known here; with no such block the build still
   * has its shape, with the two choices left null.
   */
  buildSpec() {
    return this.data.workshop || null;
  }

  /**
   * The build as it stands, always in the shape Act 3 reads. Whatever the bench has not set falls
   * back to the spec: the machine's own default front rig, the default plate layout, and the work
   * counted as finished (every seam, every bag, every port). So pulling the door down and walking
   * away still hands over a whole machine.
   */
  getBuild() {
    const spec = this.buildSpec() || {};
    const set = this.state.build || {};
    const has = (table, id) => Boolean(table) && typeof id === 'string' && Object.prototype.hasOwnProperty.call(table, id);
    const firstOf = (table) => (table ? Object.keys(table)[0] ?? null : null);
    const pick = (table, ...ids) => ids.find((id) => has(table, id)) ?? firstOf(table);
    const share = (value) => (Number.isFinite(value) ? Math.round(Math.min(1, Math.max(0, value)) * 1000) / 1000 : 1);
    const lot = has(spec.chassis, this.state.chassis) ? spec.chassis[this.state.chassis] : null;
    const ports = spec.ports || [];
    const defaultType = pick(spec.cameraTypes, spec.defaultCameraType);
    const count = Number.isFinite(set.camerasWired) ? Math.round(set.camerasWired) : ports.length;
    const types = new Map((set.cameras || []).map(({ port, type }) => [port, type]));
    const cameras = ports.map(({ id }, index) => {
      const type = types.has(id) ? types.get(id) : index < count ? defaultType : null;
      return { port: id, type: has(spec.cameraTypes, type) ? type : null };
    });
    const wired = cameras.filter(({ type }) => type !== null);
    return {
      chassis: this.state.chassis,
      plow: pick(spec.plows, set.plow, lot?.defaultPlow, spec.defaults?.plow),
      armorProfile: pick(spec.armor, set.armorProfile, spec.defaults?.armorProfile),
      panelsStripped: share(set.panelsStripped),
      weldQuality: share(set.weldQuality),
      concreteFill: share(set.concreteFill),
      camerasWired: wired.length,
      cameras,
      mainView: wired.find(({ port }) => port === set.mainView)?.port ?? wired[0]?.port ?? null,
      mountedFlags: Object.keys(spec.mounts || {}).filter((flag) => this.state.flags.has(flag)),
    };
  }

  /**
   * Record choices and progress from the bench: any of plow, armorProfile, weldQuality (0..1),
   * concreteFill (0..1), cameras, mainView, or the legacy camerasWired count.
   * Unknown rigs, layouts, ports and camera types are refused. The base machine and
   * the mounted pieces are not the bench's to set. Returns the build as it now stands.
   */
  setBuild(patch = {}) {
    const spec = this.buildSpec() || {};
    const has = (table, id) => Boolean(table) && typeof id === 'string' && Object.prototype.hasOwnProperty.call(table, id);
    const next = { ...(this.state.build || {}) };
    if (has(spec.plows, patch.plow)) next.plow = patch.plow;
    if (has(spec.armor, patch.armorProfile)) next.armorProfile = patch.armorProfile;
    for (const key of ['panelsStripped', 'weldQuality', 'concreteFill']) {
      if (Number.isFinite(patch[key])) next[key] = patch[key];
    }
    const ports = new Set((spec.ports || []).map(({ id }) => id));
    if (Array.isArray(patch.cameras)) {
      const ids = new Set();
      const valid = patch.cameras.every((camera) => {
        if (!camera || !ports.has(camera.port) || ids.has(camera.port)) return false;
        ids.add(camera.port);
        return camera.type === null || has(spec.cameraTypes, camera.type);
      });
      if (valid) {
        const types = new Map(this.getBuild().cameras.map(({ port, type }) => [port, type]));
        for (const { port, type } of patch.cameras) types.set(port, type);
        next.cameras = Array.from(types, ([port, type]) => ({ port, type }));
      }
    } else if (Number.isFinite(patch.camerasWired)) {
      next.camerasWired = patch.camerasWired;
      delete next.cameras;
    }
    if (patch.mainView === null || ports.has(patch.mainView)) next.mainView = patch.mainView;
    this.state.build = next;
    this.emit();
    return this.getBuild();
  }

  // ---------- Classifieds: listings and one-time gigs ----------

  setFundTab(tabId) {
    if (!(this.data.classifieds?.tabs || []).some((t) => t.id === tabId)) return false;
    this.state.fundTab = tabId;
    this.emit();
    return true;
  }

  thingIds() {
    return [...Object.keys(this.data.items), ...Object.keys(this.data.classifieds?.keepsakes || {})];
  }

  /** A room item, or a keepsake that only exists as a listing. */
  getThing(id) {
    return this.data.items[id] || this.data.classifieds?.keepsakes?.[id] || null;
  }

  /** Everything with a listing, with live status, in data order (keepsakes first). */
  getForSale() {
    const ids = [...Object.keys(this.data.classifieds?.keepsakes || {}), ...Object.keys(this.data.items)];
    return ids
      .map((id) => this.getThing(id))
      .filter((it) => it.list)
      .map((it) => ({ ...it, status: this.state.items[it.id] }));
  }

  /** Get rid of a thing from the For Sale page. how = 'list' | 'sell' | 'repurpose'. */
  disposeThing(id, how) {
    if (this.state.ended) return false;
    const it = this.getThing(id);
    if (!it || !it.list || this.state.items[id] !== 'present') return false;
    if (!['list', 'sell', 'repurpose'].includes(how) || !it[how]) return false;
    this.state.focus = null;
    if (how === 'repurpose') this.applyRepurpose(it);
    else this.applySale(it, how);
    this.emit();
    return true;
  }

  applySale(it, how = 'sell') {
    const s = it[how];
    const listed = how === 'list';
    const cfg = this.data.classifieds?.forSale || {};
    this.state.items[it.id] = 'sold';
    this.state.cash = round2(this.state.cash + s.cash);
    this.advanceClock(s.minutes ?? (listed ? cfg.minutes : undefined) ?? 20);
    this.logLedger(`${listed ? cfg.ledgerPrefix || 'Listed' : 'Sold'}: ${it.name}`, s.cash, 0, s.note || s.buyer || '');
    this.say(s.line, { speaker: s.buyer || it.name, outcome: `+${formatMoney(s.cash)} · ${s.note || `Sold ${it.name}`}`, kind: 'sold' });
    this.triggerSfx('cash');
  }

  applyRepurpose(it) {
    const r = it.repurpose;
    this.state.items[it.id] = 'repurposed';
    if (r.flag) this.state.flags.add(r.flag);
    let outcome = r.note || `Repurposed ${it.name}`;
    if (r.materialId && this.state.materials[r.materialId]) {
      const mat = this.state.materials[r.materialId];
      mat.have = round2(mat.have + (Number(r.qty) || 0));
      const after = this.getMaterial(r.materialId);
      outcome = `${after.item}: ${formatQty(after.have)} / ${formatQty(after.need)} ${after.unit} · ${outcome}`;
    }
    this.advanceClock(r.minutes ?? 20);
    this.logLedger(`Repurposed: ${it.name}`, 0, 0, r.note || '');
    this.say(r.line, { speaker: it.name, outcome, kind: 'repurposed' });
    this.triggerSfx('hammer');
  }

  getGigs() {
    return (this.data.classifieds?.gigs?.list || []).map((g) => ({ ...g, filled: this.state.gigsDone.has(g.id) }));
  }

  /** Answer an ad. Pays once; the ad is marked filled. */
  takeGig(gigId) {
    if (this.state.ended) return false;
    const gig = this.getGigs().find((g) => g.id === gigId);
    if (!gig || gig.filled) return false;
    const cfg = this.data.classifieds.gigs;
    this.state.gigsDone.add(gig.id);
    this.state.focus = null;
    this.state.cash = round2(this.state.cash + gig.cash);
    this.advanceClock(gig.minutes ?? 90);
    if (gig.photo) {
      const extra = Number(gig.photo.extraMinutes) || 0;
      if (extra > 0) this.advanceClock(extra);
      if (gig.photo.mark && !this.state.marks.some((m) => m.id === gig.photo.mark.id)) {
        this.state.marks.push({
          gigId: gig.id,
          id: gig.photo.mark.id,
          label: gig.photo.mark.label,
          note: gig.photo.mark.note || '',
        });
      }
      this.state.pendingPhoto = {
        gigId: gig.id,
        title: gig.title,
        where: gig.where || '',
        cash: gig.cash,
        scene: gig.photo.scene,
        caption: gig.photo.caption || '',
        extraMinutes: extra,
        mark: gig.photo.mark ? { ...gig.photo.mark } : null,
      };
    }
    this.logLedger(`${cfg.ledgerPrefix || 'Gig'}: ${gig.note || gig.title}`, gig.cash, 0, gig.where || '');
    this.say([].concat(gig.vignette || []).join(' '), { speaker: gig.where || '', outcome: `+${formatMoney(gig.cash)}`, kind: 'gig' });
    this.triggerSfx('cash');
    this.emit();
    return true;
  }

  dismissPhoto() {
    if (!this.state.pendingPhoto) return false;
    this.state.pendingPhoto = null;
    this.emit();
    return true;
  }

  // ---------- Quick cash: large one-time exits. Each one is a plain yes. ----------

  /** Every listing under classifieds.finance, with whether it has already paid out. */
  getFinanceOptions() {
    return (this.data.classifieds?.finance?.list || []).map((f) => ({ ...f, taken: this.state.financeTaken.has(f.id) }));
  }

  canTakeFinance(financeId) {
    if (this.state.ended) return false;
    const option = this.getFinanceOptions().find((f) => f.id === financeId);
    return Boolean(option) && !option.taken;
  }

  /** Take one. It pays once, asks for nothing, and cannot be handed back. */
  takeFinance(financeId) {
    if (!this.canTakeFinance(financeId)) return false;
    const cfg = this.data.classifieds.finance;
    const option = cfg.list.find((f) => f.id === financeId);
    const vars = { amount: formatMoney(option.cash), lender: option.lender || '', title: option.title || '' };
    this.state.financeTaken.add(option.id);
    if (option.flag) this.state.flags.add(option.flag);
    this.state.focus = null;
    this.state.cash = round2(this.state.cash + option.cash);
    this.advanceClock(option.minutes ?? cfg.minutes ?? 60);
    this.logLedger(`${cfg.ledgerPrefix || 'Quick cash'}: ${option.lender || option.title}`, option.cash, 0, option.note || '');
    this.say(interpolate([].concat(option.line || []).join(' '), vars), {
      speaker: option.lender || option.title || '',
      outcome: `+${formatMoney(option.cash)}${option.note ? ` · ${option.note}` : ''}`,
      kind: 'finance',
    });
    this.triggerSfx('cash');
    this.emit();
    return true;
  }

  // ---------- The repeatable job, which does not stay repeatable at that rate ----------

  /** The job as it stands today: the regular rate until job.max is used up, then job.after. */
  currentJob(itemId) {
    const job = this.getItem(itemId)?.job;
    if (!job) return null;
    const done = this.state.jobCounts[itemId] || 0;
    const dried = Boolean(job.after) && Number.isFinite(job.max) && done >= job.max;
    return {
      ...(dried ? job.after : job),
      dried,
      done,
      regularLeft: Number.isFinite(job.max) ? Math.max(0, job.max - done) : Infinity,
    };
  }

  maxAffordable(materialId) {
    const m = this.getMaterial(materialId);
    if (!m || m.complete) return 0;
    if (m.unitCost <= 0) return m.orderQty;
    return Math.min(m.orderQty, Math.floor((this.state.cash + EPS) / m.unitCost));
  }

  /** Order `qty` whole units of a material from its supplier. qty = 'max' orders as many as cash allows. */
  order(materialId, qty = 'max') {
    if (this.state.ended) return false;
    const m = this.getMaterial(materialId);
    if (!m || !m.supplier) return false;
    const supplier = m.supplier;
    this.state.supplierId = supplier.id;
    const affordable = this.maxAffordable(materialId);
    const want = qty === 'max' ? affordable : Math.min(Math.max(0, Math.floor(Number(qty) || 0)), m.orderQty);
    const vars = {
      item: m.item,
      unit: unitFor(m, want),
      qty: formatQty(want),
      cost: formatMoney(want * m.unitCost),
      cash: formatMoney(this.state.cash),
      contact: supplier.contact,
    };

    if (m.complete) {
      this.say(interpolate(variant(supplier.completeLine, this.state.ordersPlaced), vars), { speaker: supplier.contact || supplier.name, kind: 'supplier' });
      this.emit();
      return false;
    }
    if (want < 1 || want > affordable) {
      const short = qty === 'max' ? 1 : want;
      vars.qty = formatQty(short);
      vars.unit = unitFor(m, short);
      vars.cost = formatMoney(short * m.unitCost);
      this.say(interpolate(variant(supplier.cantAffordLine, this.state.ordersPlaced), vars), { speaker: supplier.contact || supplier.name, kind: 'supplier' });
      this.emit();
      return false;
    }

    const cost = round2(want * m.unitCost);
    this.state.cash = round2(this.state.cash - cost);
    this.state.materials[materialId].have = round2(this.state.materials[materialId].have + want);
    this.advanceClock(supplier.minutesPerOrder ?? 10);
    this.logLedger(`${m.item} × ${formatQty(want)} ${unitFor(m, want)}`, 0, cost, supplier.name);
    const after = this.getMaterial(materialId);
    const nth = this.state.ordersPlaced;
    this.state.ordersPlaced += 1;
    const line = interpolate(variant(supplier.orderLine, nth), vars) +
      (after.complete && supplier.completeLine ? ` ${interpolate(variant(supplier.completeLine, nth), vars)}` : '');
    this.say(line, {
      speaker: supplier.contact || supplier.name,
      outcome: `${m.item}: ${formatQty(after.have)} / ${formatQty(m.need)} ${m.unit} · −${formatMoney(cost)}`,
      kind: 'supplier',
    });
    this.triggerSfx('order');
    this.emit();
    return true;
  }

  // ---------- Rooms, hotspots, and what you do with the things you own ----------

  getItem(itemId) {
    return this.data.items[itemId] || null;
  }

  /** Items placed in a room, with live status. Room art should hide/replace anything not 'present'. */
  getRoomItems(roomId = this.state.room) {
    return Object.values(this.data.items)
      .filter((it) => it.room === roomId)
      .map((it) => ({ ...it, status: this.state.items[it.id] }));
  }

  optionsFor(itemId) {
    const it = this.getItem(itemId);
    if (!it) return [];
    const present = this.state.items[itemId] === 'present';
    const opts = [];
    if (this.state.ended) return opts;
    if (present && it.sell) {
      opts.push({ id: 'sell', label: `${it.sell.label} (+${formatMoney(it.sell.cash)})`, enabled: true });
    }
    if (present && it.repurpose) {
      opts.push({ id: 'repurpose', label: it.repurpose.label, enabled: true });
    }
    if (it.job) {
      const job = this.currentJob(itemId);
      opts.push({ id: 'job', label: `${job.label} (+${formatMoney(job.cash)})`, enabled: true });
    }
    if (it.opens) {
      opts.push({ id: 'open', label: it.opens.label, enabled: true });
    }
    if (it.exitTo) {
      opts.push({ id: 'exit', label: it.exitTo.label, enabled: true });
    }
    if (it.endsAct) {
      const ready = this.readyToClose();
      opts.push({ id: 'end', label: ready ? it.endsAct.label : it.endsAct.lockedLabel || it.endsAct.label, enabled: ready });
    }
    if (opts.length) {
      opts.push({ id: 'leave', label: it.leaveLabel || this.data.meta.leaveLabel || 'Leave it', enabled: true });
    }
    return opts;
  }

  /** Look at a hotspot. Sets state.focus (with options) and the narration line. */
  interact(itemId) {
    const it = this.getItem(itemId);
    if (!it || it.room !== this.state.room) return false;
    const present = this.state.items[itemId] === 'present';
    this.state.panel = null;
    const options = this.optionsFor(itemId);
    this.state.focus = options.length ? { itemId, options } : null;
    const looks = this.state.lookCounts[itemId] || 0;
    this.state.lookCounts[itemId] = looks + 1;
    let look = present ? it.look : it.goneLook || it.look;
    if (it.job && this.currentJob(itemId).dried) look = it.job.after.look || look;
    if (it.showsChassis) look = this.getChassis()?.underTarpLook || look;
    this.say(variant(look, looks), { speaker: it.name, kind: 'look' });
    this.emit();
    return true;
  }

  /** Choose one of state.focus.options by id. */
  choose(optionId) {
    const focus = this.state.focus;
    if (!focus) return false;
    const opt = focus.options.find((o) => o.id === optionId);
    const it = this.getItem(focus.itemId);
    if (!opt || !it) return false;

    if (!opt.enabled) {
      if (optionId === 'end' && it.endsAct?.lockedLine) {
        const line = this.materialsComplete() ? this.data.chassis?.lockedLine || it.endsAct.lockedLine : it.endsAct.lockedLine;
        this.say(line, { speaker: it.name, kind: 'look' });
        this.emit();
      }
      return false;
    }

    this.state.focus = null;

    if (optionId === 'leave') {
      this.emit();
      return true;
    }

    if (optionId === 'sell') {
      this.applySale(it, 'sell');
    } else if (optionId === 'repurpose') {
      this.applyRepurpose(it);
    } else if (optionId === 'job') {
      const j = this.currentJob(it.id);
      this.state.jobCounts[it.id] = j.done + 1;
      this.state.jobsDone += 1;
      if (j.dried) this.state.salvageDone += 1;
      this.state.cash = round2(this.state.cash + j.cash);
      this.advanceClock(j.minutes ?? 60);
      this.logLedger(j.note || it.name, j.cash, 0, `#${this.state.jobsDone}`);
      let line = variant(j.line, j.dried ? j.done - it.job.max : j.done);
      if (!j.dried && j.regularLeft === 1 && it.job.after && it.job.dryLine) line = `${line} ${it.job.dryLine}`;
      this.say(line, { speaker: it.name, outcome: `+${formatMoney(j.cash)}`, kind: 'job' });
      this.triggerSfx('cash');
    } else if (optionId === 'open') {
      this.state.panel = it.opens.panel;
    } else if (optionId === 'exit') {
      this.goToRoom(it.exitTo.room, { silent: true });
    } else if (optionId === 'end') {
      this.state.ended = true;
      this.state.panel = null;
      this.state.pendingPhoto = null;
      this.say(it.endsAct.line, { speaker: it.name, kind: 'ended' });
      this.triggerSfx('door');
    }

    this.emit();
    return true;
  }

  clearFocus() {
    if (!this.state.focus) return;
    this.state.focus = null;
    this.emit();
  }

  /**
   * Walk to a room by id (doors use this; so can a map). Closes any panel or hotspot choice.
   * Returns false for an unknown room or once the act has ended. Going where you already are
   * costs no time.
   */
  goToRoom(roomId, { silent = false } = {}) {
    if (this.state.ended || !Object.prototype.hasOwnProperty.call(this.data.rooms, roomId)) return false;
    const room = this.data.rooms[roomId];
    const moved = this.state.room !== roomId;
    this.state.focus = null;
    this.state.panel = null;
    if (moved) {
      this.state.room = roomId;
      this.advanceClock(2);
      this.say(room.enterLine || room.name, { speaker: room.name, kind: 'look' });
    }
    if (!silent) this.emit();
    return true;
  }

  openPanel(panel) {
    if (this.state.ended) return;
    this.state.panel = panel;
    this.state.focus = null;
    this.emit();
  }

  closePanel() {
    if (!this.state.panel) return;
    this.state.panel = null;
    this.emit();
  }

  selectSupplier(supplierId) {
    if (!this.data.suppliers[supplierId]) return;
    this.state.supplierId = supplierId;
    const s = this.data.suppliers[supplierId];
    this.say(variant(s.greeting, this.state.ordersPlaced), { speaker: s.contact || s.name, kind: 'supplier' });
    this.emit();
  }

  setTab(tab) {
    if (tab === 'ending' && !this.state.ended) return;
    this.state.activeTab = tab;
    this.emit();
  }

  /** Every action currently available, as a flat list. Used by the no-dead-end test. */
  availableActions() {
    if (this.state.ended) return [];
    const actions = [];
    for (const r of this.getReceipts()) if (!r.posted) actions.push({ type: 'post', receiptId: r.id });
    for (const m of this.getMaterials()) {
      if (!m.complete && this.maxAffordable(m.id) >= 1) actions.push({ type: 'order', materialId: m.id });
    }
    for (const c of this.getChassisOptions()) {
      if (c.available && c.affordable) actions.push({ type: 'chassis', chassisId: c.id });
    }
    for (const g of this.getGigs()) if (!g.filled) actions.push({ type: 'gig', gigId: g.id });
    for (const f of this.getFinanceOptions()) if (!f.taken) actions.push({ type: 'finance', financeId: f.id });
    for (const t of this.getForSale()) {
      if (t.status !== 'present') continue;
      for (const how of ['list', 'sell', 'repurpose']) {
        if (t[how]) actions.push({ type: 'dispose', itemId: t.id, how });
      }
    }
    for (const it of Object.values(this.data.items)) {
      const present = this.state.items[it.id] === 'present';
      if (present && it.sell) actions.push({ type: 'item', itemId: it.id, optionId: 'sell' });
      if (present && it.repurpose) actions.push({ type: 'item', itemId: it.id, optionId: 'repurpose' });
      if (it.job) actions.push({ type: 'item', itemId: it.id, optionId: 'job' });
      if (it.endsAct && this.readyToClose()) actions.push({ type: 'item', itemId: it.id, optionId: 'end' });
    }
    return actions;
  }

  /** Same list, under the name the other getters use. */
  getAvailableActions() {
    return this.availableActions();
  }

  /** Perform an action from availableActions(), walking between rooms as needed. */
  perform(action) {
    if (action.type === 'post') return this.postReceipt(action.receiptId);
    if (action.type === 'order') return this.order(action.materialId, 'max');
    if (action.type === 'chassis') return this.chooseChassis(action.chassisId);
    if (action.type === 'gig') return this.takeGig(action.gigId);
    if (action.type === 'finance') return this.takeFinance(action.financeId);
    if (action.type === 'dispose') return this.disposeThing(action.itemId, action.how);
    if (action.type === 'item') {
      const it = this.getItem(action.itemId);
      if (!it) return false;
      if (this.state.room !== it.room) this.goToRoom(it.room);
      if (!this.interact(it.id)) return false;
      return this.choose(action.optionId);
    }
    return false;
  }

  /** Snapshot handed to Act 3 (and shown on the quiet ending tab). */
  result() {
    return {
      version: 1,
      day: this.state.day,
      cash: this.state.cash,
      raised: this.state.fund.raised,
      jobsDone: this.state.jobsDone,
      salvageDone: this.state.salvageDone,
      gigs: [...this.state.gigsDone],
      marks: this.state.marks.map((m) => ({ ...m })),
      finance: [...this.state.financeTaken],
      chassis: this.state.chassis,
      flags: [...this.state.flags],
      sold: Object.keys(this.state.items).filter((id) => this.state.items[id] === 'sold'),
      repurposed: Object.keys(this.state.items).filter((id) => this.state.items[id] === 'repurposed'),
      kept: Object.keys(this.state.items).filter(
        (id) => this.state.items[id] === 'present' && (this.getThing(id).sell || this.getThing(id).repurpose)
      ),
      materials: this.getMaterials().map((m) => ({ id: m.id, have: m.have, need: m.need })),
      // What the mail left him in Act 1 and the bay took in. It rides beside the build, not inside it
      // (the shape of getBuild() is fixed), so Act 3 can show the estate's steel on the machine.
      inherited: this.state.inherited.map((gift) => ({
        item: String(gift.item), quantity: Number(gift.quantity) || 0, note: String(gift.note || ''),
      })),
      benchBails: (this.state.benchBails || []).map((b) => ({
        stage: String(b.stage || ''),
        id: String(b.id || ''),
        fullName: String(b.fullName || ''),
        role: String(b.role || ''),
      })),
      build: this.getBuild(),
    };
  }

  /** Record a puzzle bailout where a friend finished a bench stage and walked away from Harv. */
  recordBenchBail({ stage, id, fullName, role }) {
    if (!id) return false;
    this.state.benchBails ??= [];
    if (this.state.benchBails.some((b) => b.id === id)) return false;
    this.state.benchBails.push({
      stage: String(stage || ''),
      id: String(id),
      fullName: String(fullName || id),
      role: String(role || ''),
    });
    return true;
  }

  /**
   * Write result() under data.meta.resultStorageKey for Act 3. `storage` is anything with setItem
   * (window.localStorage in the page); the engine never reaches for one itself. Returns whether it was written.
   */
  saveResult(storage) {
    const key = this.data.meta.resultStorageKey;
    if (!key || !storage || typeof storage.setItem !== 'function') return false;
    try {
      storage.setItem(key, JSON.stringify(this.result()));
      return true;
    } catch (_) {
      return false; // storage is optional
    }
  }

  // ---------- Coming back to the bench (Act 3 -> "Rebuild in Bay 2") ----------

  /** The whole finished state as plain JSON. Only a finished Act 2 is ever snapshotted. */
  snapshot() {
    const s = this.state;
    return {
      version: 1,
      state: {
        ...s,
        panel: null,
        focus: null,
        pendingPhoto: null,
        flags: [...s.flags],
        fund: { ...s.fund, posted: [...s.fund.posted] },
        gigsDone: [...s.gigsDone],
        financeTaken: [...s.financeTaken],
        benchBails: (s.benchBails || []).map((b) => ({ ...b })),
      },
    };
  }

  /**
   * Put a snapshot() back. Anything missing, malformed, unfinished, or from different data is
   * refused and the engine is left exactly as it was, so the caller simply carries on from the
   * start. Returns whether it was restored.
   */
  restore(snap) {
    const saved = snap && snap.version === 1 ? snap.state : null;
    const isRecord = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
    if (!isRecord(saved) || saved.ended !== true || !isRecord(saved.items) || !isRecord(saved.materials)) return false;
    if (saved.chassis && !Object.hasOwn(this.data.chassis?.options || {}, saved.chassis)) return false;
    const list = (value) => (Array.isArray(value) ? value : []);
    const before = this.state;
    const listeners = this.listeners;
    this.listeners = new Set(); // rebuild quietly; subscribers hear about it once, at the end
    this.reset();
    const fresh = this.state;
    const statuses = new Set(['present', 'sold', 'repurposed']);
    const items = { ...fresh.items };
    for (const id of Object.keys(items)) if (statuses.has(saved.items[id])) items[id] = saved.items[id];
    const materials = { ...fresh.materials };
    for (const id of Object.keys(materials)) {
      const have = Number(saved.materials[id]?.have);
      if (Number.isFinite(have) && have >= 0) materials[id] = { have };
    }
    this.state = {
      ...fresh,
      ...saved,
      items,
      materials,
      panel: null,
      focus: null,
      pendingPhoto: null,
      activeTab: 'ending',
      flags: new Set(list(saved.flags)),
      fund: { posted: new Set(list(saved.fund?.posted)), raised: Number(saved.fund?.raised) || 0, feed: list(saved.fund?.feed) },
      gigsDone: new Set(list(saved.gigsDone)),
      financeTaken: new Set(list(saved.financeTaken)),
      marks: list(saved.marks),
      ledger: list(saved.ledger),
      // A run saved before the estate existed has no such list: keep what this arrival was given.
      inherited: Array.isArray(saved.inherited) ? saved.inherited.filter(isRecord) : fresh.inherited,
      benchBails: list(saved.benchBails).filter(isRecord),
      ended: true,
    };
    // A finished Act 2 has every row on hand and a machine in the bay. If the data has moved on
    // since it was saved, that may no longer be true: carry on from the start instead.
    const sound = this.materialsComplete() && !this.chassisPending();
    this.listeners = listeners;
    if (!sound) {
      this.state = before;
      return false;
    }
    this.emit();
    return true;
  }

  /** Write snapshot() under data.meta.stateStorageKey once Act 2 is finished. */
  saveState(storage) {
    const key = this.data.meta.stateStorageKey;
    if (!key || !this.state.ended || !storage || typeof storage.setItem !== 'function') return false;
    try {
      storage.setItem(key, JSON.stringify(this.snapshot()));
      return true;
    } catch (_) {
      return false; // storage is optional
    }
  }

  loadState(storage) {
    const key = this.data.meta.stateStorageKey;
    if (!key || !storage || typeof storage.getItem !== 'function') return false;
    try {
      return this.restore(JSON.parse(storage.getItem(key)));
    } catch (_) {
      return false;
    }
  }
}
