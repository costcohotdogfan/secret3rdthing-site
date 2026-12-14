// SupplierView — the telephone. One rolodex card per supplier, speed-dial keys, and whatever they just said.
//
//   new SupplierView(container, engine)  container = #supplier-window (starts with class "hidden")
//   render(state, engine)                visible only while state.panel === 'suppliers'
//
// DOM contract (tests rely on it), all inside #supplier-window:
//   [data-material-id="<id>"] containing
//       [data-action="order-one"]  -> engine.order(id, 1)
//       [data-action="order-max"]  -> engine.order(id, 'max')
//   [data-action="close-panel"]    -> engine.closePanel()
//   [data-supplier-id="<id>"]      -> engine.selectSupplier(id)   (speed-dial keys)
//   [data-chassis-id="<id>"] containing
//       [data-action="choose-chassis"] -> engine.chooseChassis(id)   (the base-machine auction card)
// Every card is visible at once, so any open row can be ordered without dialing first.
// Numbers you dial come first, in list order; a card with no number (your own shelf) is filed last.
// Each auction lot is a ticket: a blue-line side profile, the catalog line, and three spec bars. The
// profile and the bars come from engine.data.workshop (see workshop.js); a lot with no entry there still
// gets its name, price, and button.
// The supplier's spoken reply arrives in state.lastMessage (kind === 'supplier').
//
// Cards are built once from engine.getMaterials() (grouped by each row's supplier); after that render()
// only rewrites the numbers that changed, so focus stays on the button you are pressing.

import { formatQty } from './engine.js';
import { buildLotBlueprint } from './workshop.js';

function money(amount) {
  const n = Number(amount) || 0;
  const abs = Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${n < 0 ? '-' : ''}$${abs}`;
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = String(text);
  return node;
}

function setText(node, text) {
  if (node && node.textContent !== text) node.textContent = text;
}

/** A data line may be a string or an array of strings; show the first. */
function first(value) {
  if (Array.isArray(value)) return value.length ? String(value[0]) : '';
  return value ? String(value) : '';
}

const ITEM_COLUMNS = ['Item', 'Have / Need', 'Unit cost', 'Left to buy', ''];

export class SupplierView {
  constructor(container, engine) {
    this.container = container;
    this.engine = engine;
    this.refs = null;
    this.rows = new Map(); // materialId -> cell refs
    this.keys = new Map(); // supplierId -> speed-dial key + card
    this.lots = new Map(); // chassisId -> cell refs
    this.layoutKey = null;
    this.isOpen = false;

    container.addEventListener('click', (e) => {
      const actionEl = e.target.closest('[data-action]');
      if (actionEl) {
        if (actionEl.disabled) return;
        const action = actionEl.dataset.action;
        if (action === 'close-panel') {
          this.engine.closePanel();
          return;
        }
        if (action === 'choose-chassis') {
          const lot = actionEl.closest('[data-chassis-id]');
          if (lot) this.engine.chooseChassis(lot.dataset.chassisId);
          return;
        }
        const holder = actionEl.closest('[data-material-id]');
        if (!holder) return;
        if (action === 'order-one') this.engine.order(holder.dataset.materialId, 1);
        else if (action === 'order-max') this.engine.order(holder.dataset.materialId, 'max');
        return;
      }
      const key = e.target.closest('[data-supplier-id]');
      if (key) {
        this.engine.selectSupplier(key.dataset.supplierId);
        const entry = this.keys.get(key.dataset.supplierId);
        if (entry && entry.card.scrollIntoView) entry.card.scrollIntoView({ block: 'nearest' });
      }
    });
  }

  render(state, engine) {
    this.engine = engine;
    const open = state.panel === 'suppliers';
    if (open !== this.isOpen || this.container.classList.contains('hidden') === open) {
      this.container.classList.toggle('hidden', !open);
      this.isOpen = open;
    }
    if (!open) return;

    const materials = engine.getMaterials();
    const layoutKey = materials.map((m) => `${m.supplierId || ''}/${m.id}`).join('\u0001');
    if (!this.refs || layoutKey !== this.layoutKey) {
      this.layoutKey = layoutKey;
      this.build(materials);
    }
    this.update(state, engine, materials);
  }

  // ---------- One-time construction ----------

  build(materials) {
    const c = this.container;
    c.classList.add('win98-window', 'tel-window');
    c.setAttribute('role', 'dialog');
    c.textContent = '';
    this.rows.clear();
    this.keys.clear();
    this.lots.clear();

    // Group the list by who carries it, in the order the Materials tab lists them.
    const groups = [];
    for (const m of materials) {
      const id = m.supplierId || '';
      let group = groups.find((g) => g.id === id);
      if (!group) {
        group = { id, supplier: m.supplier || {}, materials: [] };
        groups.push(group);
      }
      group.materials.push(m);
    }

    const title = el('div', 'win98-titlebar');
    title.appendChild(el('span', 'title-text', 'Telephone'));
    const close = el('button', 'btn-98 float-close', '×');
    close.type = 'button';
    close.dataset.action = 'close-panel';
    close.setAttribute('aria-label', 'Hang up');
    title.appendChild(close);

    // The set: speed-dial keys with a line lamp each, and what is coming out of the receiver.
    const set = el('div', 'tel-set');
    const keys = el('div', 'tel-keys');
    keys.setAttribute('role', 'group');
    keys.setAttribute('aria-label', 'Speed dial');
    const line = el('div', 'tel-line');
    line.setAttribute('aria-live', 'polite');
    const who = el('div', 'tel-line-who');
    const text = el('div', 'tel-line-text');
    const outcome = el('div', 'tel-line-outcome');
    line.append(who, text, outcome);
    set.append(keys, line);

    const cards = el('div', 'tel-cards');

    // Rolodex order: numbers you dial, then anything without one. The auction is a number you dial.
    const auction = this.auctionSupplier();
    const entries = groups.map((group) => ({ group, dialed: Boolean(first(group.supplier.phone)) }));
    if (auction) entries.push({ auction, dialed: Boolean(first(auction.phone)) });
    entries.sort((x, y) => Number(y.dialed) - Number(x.dialed));
    entries.forEach((entry, index) => {
      const number = String(index + 1);
      if (entry.auction) this.buildAuction(entry.auction, number, keys, cards);
      else this.buildSupplierCard(entry.group, number, keys, cards);
    });

    const status = el('div', 'tel-status');
    const cash = el('span', 'tel-status-cell tel-status-grow');
    const still = el('span', 'tel-status-cell');
    status.append(cash, still);

    c.append(title, set, cards, status);
    this.refs = { who, text, outcome, line, cash, still };
  }

  /** One supplier: its speed-dial key and its rolodex card, a row per material it carries. */
  buildSupplierCard(group, number, keys, cards) {
    const s = group.supplier;

    const key = el('button', 'tel-key');
    key.type = 'button';
    key.dataset.supplierId = group.id;
    key.disabled = !s.id;
    key.appendChild(el('span', 'tel-lamp'));
    key.appendChild(el('span', 'tel-key-num', number));
    key.appendChild(el('span', 'tel-key-name', s.name || ''));
    keys.appendChild(key);

    const card = el('section', 'tel-card');
    card.dataset.supplierCard = group.id;
    const header = el('header', 'tel-card-head');
    header.appendChild(el('span', 'tel-card-index', number));
    header.appendChild(el('span', 'tel-card-name', s.name || ''));
    const contact = [s.contact, first(s.phone)].filter(Boolean).join(' · ');
    if (contact) header.appendChild(el('span', 'tel-card-contact', contact));
    card.appendChild(header);

    const blurb = el('div', 'tel-card-blurb');
    if (first(s.tagline)) blurb.appendChild(el('span', 'tel-card-tagline', first(s.tagline)));
    if (first(s.greeting)) blurb.appendChild(el('span', 'tel-card-greeting', `“${first(s.greeting)}”`));
    if (blurb.childNodes.length) card.appendChild(blurb);

    const table = el('table', 'tel-items');
    const head = el('thead');
    const headRow = el('tr');
    ITEM_COLUMNS.forEach((label, i) => headRow.appendChild(el('th', i >= 1 && i <= 3 ? 'tel-num' : '', label)));
    head.appendChild(headRow);
    const body = el('tbody');
    for (const m of group.materials) {
      const tr = el('tr', 'tel-item');
      tr.dataset.materialId = m.id;
      const name = el('td', 'tel-item-name');
      name.appendChild(el('span', 'tel-item-title', m.item));
      if (m.spec) name.appendChild(el('span', 'tel-item-spec', m.spec));
      const have = el('td', 'tel-num tel-item-have');
      const left = el('td', 'tel-num tel-item-left');
      const leftCost = el('span', 'tel-left-cost');
      const leftQty = el('span', 'tel-left-qty');
      left.append(leftCost, leftQty);
      const actions = el('td', 'tel-item-actions');
      const one = el('button', 'btn-98', 'Order 1');
      one.type = 'button';
      one.dataset.action = 'order-one';
      const max = el('button', 'btn-98', 'Order all I can');
      max.type = 'button';
      max.dataset.action = 'order-max';
      actions.append(one, max);
      tr.append(name, have, el('td', 'tel-num', money(m.unitCost)), left, actions);
      body.appendChild(tr);
      this.rows.set(m.id, { tr, have, leftCost, leftQty, one, max });
    }
    table.append(head, body);
    card.appendChild(table);
    cards.appendChild(card);

    this.keys.set(group.id, { key, card, supplier: s });
  }

  auctionSupplier() {
    const cfg = this.engine.data.chassis;
    return (cfg && this.engine.data.suppliers[cfg.supplierId]) || null;
  }

  /** One more card: the heavy-equipment lots, three tickets side by side. He gets one of them. */
  buildAuction(s, number, keys, cards) {
    const cfg = this.engine.data.chassis;
    const spec = this.engine.data.workshop || {};

    const key = el('button', 'tel-key');
    key.type = 'button';
    key.dataset.supplierId = s.id;
    key.appendChild(el('span', 'tel-lamp'));
    key.appendChild(el('span', 'tel-key-num', number));
    key.appendChild(el('span', 'tel-key-name', s.name));
    keys.appendChild(key);

    const card = el('section', 'tel-card');
    card.dataset.supplierCard = s.id;
    const header = el('header', 'tel-card-head');
    header.appendChild(el('span', 'tel-card-index', number));
    header.appendChild(el('span', 'tel-card-name', s.name));
    header.appendChild(el('span', 'tel-card-contact', [s.contact, first(s.phone)].filter(Boolean).join(' · ')));
    card.appendChild(header);

    const blurb = el('div', 'tel-card-blurb');
    if (first(s.tagline)) blurb.appendChild(el('span', 'tel-card-tagline', first(s.tagline)));
    if (cfg.cardNote) blurb.appendChild(el('span', 'tel-card-greeting', cfg.cardNote));
    card.appendChild(blurb);

    const lots = el('div', 'tel-lots');
    for (const lot of this.engine.getChassisOptions()) {
      const ticket = el('article', 'tel-lot');
      ticket.dataset.chassisId = lot.id;

      // The drawing, with the lot number and the price tagged to its corners.
      const art = el('div', 'tel-lot-art');
      if (spec.chassis?.[lot.id]) art.appendChild(buildLotBlueprint(spec, lot.id, { title: lot.name }));
      if (lot.lot) art.appendChild(el('span', 'tel-lot-tag', lot.lot));
      art.appendChild(el('span', 'tel-lot-price', money(lot.cost)));
      const mark = el('span', 'tel-lot-mark');
      art.appendChild(mark);
      ticket.appendChild(art);

      ticket.appendChild(el('div', 'tel-lot-name', lot.name));
      if (lot.spec) ticket.appendChild(el('div', 'tel-lot-spec', lot.spec));

      // Catalog bars, out of ten.
      const stats = spec.chassis?.[lot.id]?.stats;
      if (stats) {
        const bars = el('div', 'tel-lot-bars');
        for (const barId of spec.lotBars || []) {
          const value = Math.min(10, Math.max(0, Math.round(Number(stats[barId]) || 0)));
          const row = el('div', 'tel-lot-bar');
          row.appendChild(el('span', 'tel-lot-bar-label', spec.bars?.[barId] || barId));
          const track = el('span', 'tel-lot-bar-track');
          track.setAttribute('role', 'img');
          track.setAttribute('aria-label', `${value} / 10`);
          for (let i = 0; i < 10; i++) track.appendChild(el('i', i < value ? 'is-on' : ''));
          row.appendChild(track);
          bars.appendChild(row);
        }
        ticket.appendChild(bars);
      }

      const foot = el('div', 'tel-lot-foot');
      const buy = el('button', 'btn-98', cfg.buyLabel);
      buy.type = 'button';
      buy.dataset.action = 'choose-chassis';
      foot.appendChild(buy);
      ticket.appendChild(foot);

      lots.appendChild(ticket);
      this.lots.set(lot.id, { tr: ticket, buy, mark });
    }
    card.appendChild(lots);
    cards.appendChild(card);

    this.keys.set(s.id, { key, card, supplier: s });
  }

  /** Once one lot is his, the buttons go and each ticket is stamped: his, or passed. */
  updateLots(state, engine) {
    const cfg = engine.data.chassis;
    for (const lot of engine.getChassisOptions()) {
      const r = this.lots.get(lot.id);
      if (!r) continue;
      const decided = Boolean(state.chassis);
      r.buy.hidden = decided;
      r.buy.disabled = !lot.available;
      setText(r.mark, decided ? (lot.chosen ? cfg.boughtLabel : cfg.passedLabel) : '');
      r.tr.classList.toggle('is-complete', lot.chosen);
      r.tr.classList.toggle('is-passed', decided && !lot.chosen);
    }
  }

  // ---------- Per-emit updates (text and disabled state only) ----------

  update(state, engine, materials) {
    const refs = this.refs;
    const msg = state.lastMessage && state.lastMessage.kind === 'supplier' ? state.lastMessage : null;
    const onLine = msg ? this.keys.get(state.supplierId) : null;

    if (msg) {
      const supplier = onLine ? onLine.supplier : null;
      const names = [msg.speaker, supplier && supplier.name !== msg.speaker ? supplier.name : ''].filter(Boolean);
      setText(refs.who, names.join(' — '));
      setText(refs.text, msg.text ? `“${msg.text}”` : '');
      setText(refs.outcome, msg.outcome || '');
    } else {
      setText(refs.who, '');
      setText(refs.text, 'Dial tone.');
      setText(refs.outcome, '');
    }
    refs.line.classList.toggle('is-idle', !msg);

    for (const [id, entry] of this.keys) {
      const live = Boolean(msg) && id === state.supplierId;
      entry.key.classList.toggle('is-live', live);
      entry.card.classList.toggle('is-live', live);
    }

    for (const m of materials) {
      const r = this.rows.get(m.id);
      if (!r) continue;
      setText(r.have, `${formatQty(m.have)} / ${formatQty(m.need)} ${m.unit}`);
      setText(r.leftCost, m.complete ? 'On hand' : money(m.orderQty * m.unitCost));
      setText(r.leftQty, m.complete ? '' : `${formatQty(m.orderQty)} ${m.unit}`);
      r.tr.classList.toggle('is-complete', m.complete);
      if (r.one.disabled !== m.complete) r.one.disabled = m.complete;
      if (r.max.disabled !== m.complete) r.max.disabled = m.complete;
    }

    this.updateLots(state, engine);

    setText(refs.cash, `Cash on hand: ${money(state.cash)}`);
    setText(refs.still, `List still costs: ${money(engine.remainingCost())}`);
  }
}
