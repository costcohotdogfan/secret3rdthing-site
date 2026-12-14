// Sheet2View — the CalcPro 98 workbook in Act 2's right pane.
//
//   new Sheet2View(els, engine)      els = the element map built in src/act2/main.js
//   render(state, engine)            called on every engine emit
//
// In Act 1 this workbook reddened. Here it is cold and orderly: rows fill in as things arrive,
// a finished row goes quietly gray, and when the bay door comes down one more tab is simply there.
// No meter, no banner, no announcement of any kind.
//
// DOM contract (tests rely on it):
//   #tab-forms (read-only Act 1 receipts), #tab-materials, #tab-cash, and (only once state.ended)
//   #tab-ending, inside #sheet-tabs. Tab changes go through engine.setTab(id).
//   Materials rows: tr[data-material-id="<id>"] with data-complete="true|false", in #sheet-body.
//   The base-machine row is tr[data-chassis-row] with data-complete (it is not a material row).
//
// Everything shown comes from engine getters and data; only column headers and status-bar chrome live here.
// The table is rebuilt only when what it shows has changed, so scroll position survives unrelated emits.

import { formatClock, formatQty } from './engine.js';

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const FORM_COLUMNS = ['Form #', 'Office', 'Status', 'Fee Paid', 'Notes'];
const MATERIAL_COLUMNS = ['Item', 'Specification', 'Need', 'Have', 'Supplier', 'Unit Cost', 'Still to Buy', 'Notes'];
const LEDGER_COLUMNS = ['Day', 'Item', 'In', 'Out', 'Balance', 'Notes'];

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

/** A row of cells behind a row-number gutter. Each cell: { text, cls, span, sub, lines }. */
function row(number, className, cells) {
  const tr = el('tr', className);
  tr.appendChild(el('td', 'row-num', number));
  for (const cell of cells) {
    const td = el('td', cell.cls || '', cell.text ?? '');
    if (cell.span) td.colSpan = cell.span;
    if (cell.sub) td.appendChild(el('span', 's2-sub', cell.sub));
    for (const line of cell.lines || []) td.appendChild(el('span', 's2-sub', line));
    tr.appendChild(td);
  }
  return tr;
}

export class Sheet2View {
  constructor(els, engine) {
    this.els = els;
    this.engine = engine;
    this.scroller = els.table.parentElement;
    this.tabButtons = new Map();
    this.tabsKey = null;
    this.bodyKey = null;
    this.shownTab = null;
    this.ledgerShown = 0;

    els.sheetTabs.textContent = '';
    els.sheetTabs.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-tab]');
      if (btn) this.engine.setTab(btn.dataset.tab);
    });
  }

  render(state, engine) {
    this.engine = engine;
    const builders = {
      forms: () => this.formsSheet(state, engine),
      materials: () => this.materialsSheet(state, engine),
      cash: () => this.cashSheet(state, engine),
      ending: () => this.endingSheet(state, engine),
    };
    let tab = builders[state.activeTab] ? state.activeTab : 'materials';
    if (tab === 'ending' && !state.ended) tab = 'materials';

    this.renderTabs(state, engine, tab);

    setText(this.els.toolbarLeft, `Raised: ${money(state.fund.raised)}`);
    setText(this.els.toolbarRight, `Cash: ${money(state.cash)}`);

    const sheet = builders[tab]();
    setText(this.els.cellRef, sheet.cellRef);
    if (this.els.formulaInput.value !== sheet.formula) this.els.formulaInput.value = sheet.formula;
    setText(this.els.statusLeft, sheet.status[0]);
    setText(this.els.statusMid, sheet.status[1]);
    setText(this.els.statusRight, sheet.status[2]);

    if (sheet.key === this.bodyKey) return;
    this.bodyKey = sheet.key;
    const tabChanged = tab !== this.shownTab;
    this.shownTab = tab;

    if (this.els.table.className !== sheet.tableClass) this.els.table.className = sheet.tableClass;
    if (tabChanged) this.renderHead(sheet.columns);
    const body = document.createDocumentFragment();
    for (const tr of sheet.rows()) body.appendChild(tr);
    this.els.body.replaceChildren(body);

    // A new tab starts at the top; the ledger follows its newest line, the way you would read it.
    if (tab === 'cash') {
      if (tabChanged || state.ledger.length > this.ledgerShown) this.scroller.scrollTop = this.scroller.scrollHeight;
      this.ledgerShown = state.ledger.length;
    } else if (tabChanged) {
      this.scroller.scrollTop = 0;
    }
  }

  renderTabs(state, engine, active) {
    const defs = [
      { id: 'forms', label: 'Forms' },
      { id: 'materials', label: 'Materials' },
      { id: 'cash', label: engine.data.ledger?.tabName || 'Cash' },
    ];
    // The ending tab is simply present once the door is down. Nothing announces it.
    if (state.ended && engine.data.ending) defs.push({ id: 'ending', label: engine.data.ending.tabName || '' });

    const key = `${defs.map((d) => `${d.id}:${d.label}`).join('|')}>${active}`;
    if (key === this.tabsKey) return;
    this.tabsKey = key;

    const wanted = new Set(defs.map((d) => d.id));
    for (const [id, btn] of this.tabButtons) {
      if (!wanted.has(id)) {
        btn.remove();
        this.tabButtons.delete(id);
      }
    }
    for (const def of defs) {
      let btn = this.tabButtons.get(def.id);
      if (!btn) {
        btn = el('button', 'sheet-tab');
        btn.id = `tab-${def.id}`;
        btn.type = 'button';
        btn.dataset.tab = def.id;
        btn.setAttribute('role', 'tab');
        this.tabButtons.set(def.id, btn);
        this.els.sheetTabs.appendChild(btn);
      }
      setText(btn, def.label);
      const isActive = def.id === active;
      btn.classList.toggle('active', isActive);
      btn.classList.toggle('is-new-tab', def.id === 'ending' && !isActive);
      btn.setAttribute('aria-selected', String(isActive));
    }
  }

  renderHead(columns) {
    const tr = el('tr');
    tr.appendChild(el('th', 'row-num'));
    columns.forEach((label, i) => {
      const th = el('th');
      th.appendChild(el('span', 'col-letter', LETTERS[i] || ''));
      th.appendChild(document.createTextNode(label));
      tr.appendChild(th);
    });
    this.els.head.replaceChildren(tr);
  }

  // ---------- Forms: what Act 1 left behind. Frozen, read-only, still red. ----------

  formsSheet(state, engine) {
    const receipts = engine.getReceipts();
    const fund = engine.data.fund || {};
    const total = receipts.reduce((sum, r) => sum + (Number(r.feePaid) || 0), 0);
    const totalRow = receipts.length + 2;
    return {
      key: `forms|${receipts.map((r) => `${r.id}${r.posted ? '+' : '-'}`).join(',')}`,
      tableClass: 'sheet-table sheet-stage-3 s2-forms',
      columns: FORM_COLUMNS,
      cellRef: `D${totalRow}`,
      formula: `=SUM(D2:D${Math.max(2, totalRow - 1)})`,
      status: ['Ready', `SUM=${money(total)}`, 'APPROVALS=0'],
      rows: () => {
        const out = receipts.map((r, i) => {
          const tr = row(i + 2, r.isCitation ? 'row-citation' : 'row-rejected', [
            { cls: 'cell-form', text: r.id, sub: r.name },
            { cls: 'cell-office', text: r.office },
            { cls: 'cell-status', text: r.isCitation ? 'FINED' : 'REJECTED' },
            { cls: 'cell-fee', text: money(r.feePaid) },
            { cls: 'cell-notes', text: r.posted ? [fund.postedLabel, fund.siteName, `+${money(r.raises)}`].filter(Boolean).join(' · ') : '' },
          ]);
          tr.children[1].lastChild.className = 'cell-form-sub';
          return tr;
        });
        out.push(row(totalRow, 'row-total', [
          { span: 3, text: `TOTAL (${receipts.length} receipts)` },
          { cls: 'cell-fee s2-selected', text: money(total) },
          { text: '' },
        ]));
        return out;
      },
    };
  }

  // ---------- Materials: the list, filling in. ----------

  materialsSheet(state, engine) {
    const mats = engine.getMaterials();
    const remaining = engine.remainingCost();
    const short = Math.max(0, Math.round((remaining - state.cash) * 100) / 100);
    const reused = this.reusedNotes(state, engine);
    const cfg = engine.data.chassis;
    const totalRow = mats.length + (cfg ? 3 : 2);
    return {
      key: `materials|${mats.map((m) => `${m.id}=${m.have}`).join(',')}|${state.cash}|${remaining}|${reused.count}|${state.chassis}`,
      tableClass: 'sheet-table s2-table s2-materials',
      columns: MATERIAL_COLUMNS,
      cellRef: `G${totalRow}`,
      formula: `=SUM(G2:G${Math.max(2, totalRow - 1)})`,
      status: ['Ready', `CASH=${money(state.cash)}`, `STILL NEEDED=${money(remaining)}`],
      rows: () => {
        const out = mats.map((m, i) => {
          const tr = row(i + 2, `s2-row${m.complete ? ' is-complete' : ''}`, [
            { cls: 's2-item', text: m.item },
            { cls: 's2-spec', text: m.spec },
            { cls: 's2-need', text: `${formatQty(m.need)} ${m.unit}` },
            { cls: 's2-num s2-have', text: formatQty(m.have) },
            { cls: 's2-supplier', text: m.supplier ? m.supplier.name : '' },
            { cls: 's2-num', text: money(m.unitCost) },
            m.complete
              ? { cls: 's2-num s2-onhand', text: 'ON HAND' }
              : { cls: 's2-num', text: money(m.orderQty * m.unitCost), sub: `${formatQty(m.orderQty)} ${m.unit}` },
            { cls: 's2-notes', text: m.notes, lines: reused.byMaterial.get(m.id) || [] },
          ]);
          tr.dataset.materialId = m.id;
          tr.dataset.complete = String(m.complete);
          return tr;
        });
        if (cfg) out.push(this.chassisRow(totalRow - 1, state, engine));
        out.push(row(totalRow, 's2-total', [
          { span: 6, text: 'TOTAL STILL TO BUY' },
          { cls: 's2-num s2-selected', text: money(remaining) },
          { text: '' },
        ]));
        out.push(row(totalRow + 1, 's2-sum', [
          { span: 6, text: 'Cash on hand' },
          { cls: 's2-num', text: money(state.cash) },
          { text: '' },
        ]));
        out.push(row(totalRow + 2, 's2-sum', [
          { span: 6, text: 'Short' },
          { cls: 's2-num', text: money(short) },
          { text: '' },
        ]));
        return out;
      },
    };
  }

  chassisRow(number, state, engine) {
    const cfg = engine.data.chassis;
    const chosen = engine.getChassis();
    const floor = engine.chassisFloorCost();
    const tr = row(number, `s2-row${chosen ? ' is-complete' : ''}`, [
      { cls: 's2-item', text: cfg.rowLabel, sub: chosen ? chosen.name : '' },
      { cls: 's2-spec', text: chosen ? chosen.spec : cfg.openSpec },
      { cls: 's2-need', text: cfg.openQuantity },
      { cls: 's2-num s2-have', text: chosen ? '1' : '0' },
      { cls: 's2-supplier', text: engine.data.suppliers[cfg.supplierId]?.name || '' },
      { cls: 's2-num', text: chosen ? money(chosen.cost) : money(floor), sub: chosen ? '' : 'and up' },
      chosen ? { cls: 's2-num s2-onhand', text: 'ON HAND' } : { cls: 's2-num', text: money(floor), sub: 'at least' },
      { cls: 's2-notes', text: chosen ? chosen.lot : cfg.openNotes },
    ]);
    tr.dataset.chassisRow = 'true';
    tr.dataset.complete = String(Boolean(chosen));
    return tr;
  }

  /** Things from the house and shop that went onto the list instead of to a buyer, noted on their row. */
  reusedNotes(state, engine) {
    const byMaterial = new Map();
    let count = 0;
    for (const it of Object.values(engine.data.items || {})) {
      const r = it.repurpose;
      if (!r || !r.materialId || state.items[it.id] !== 'repurposed') continue;
      if (!byMaterial.has(r.materialId)) byMaterial.set(r.materialId, []);
      byMaterial.get(r.materialId).push(r.note || it.name);
      count += 1;
    }
    return { byMaterial, count };
  }

  // ---------- Cash: a plain running ledger. ----------

  cashSheet(state, engine) {
    const ledger = state.ledger;
    const columns = engine.data.ledger?.columns || LEDGER_COLUMNS;
    const last = ledger.length + 1;
    return {
      key: `cash|${ledger.length}|${state.cash}`,
      tableClass: 'sheet-table s2-table s2-cash',
      columns,
      cellRef: `E${Math.max(2, last)}`,
      formula: last > 2 ? `=E${last - 1}+C${last}-D${last}` : '=C2-D2',
      status: ['Ready', `CASH=${money(state.cash)}`, `STILL NEEDED=${money(engine.remainingCost())}`],
      rows: () => {
        let totalIn = 0;
        let totalOut = 0;
        const out = ledger.map((l, i) => {
          totalIn += l.in;
          totalOut += l.out;
          const isLast = i === ledger.length - 1;
          return row(i + 2, 's2-row', [
            { cls: 's2-day', text: `${l.day} · ${formatClock(l.minute)}` },
            { cls: 's2-item', text: l.label },
            { cls: 's2-num', text: l.in ? money(l.in) : '' },
            { cls: 's2-num', text: l.out ? money(l.out) : '' },
            { cls: `s2-num${isLast ? ' s2-selected' : ''}`, text: money(l.balance) },
            { cls: 's2-notes', text: l.note },
          ].slice(0, columns.length));
        });
        out.push(row(last + 1, 's2-total', [
          { span: 2, text: 'TOTAL' },
          { cls: 's2-num', text: money(totalIn) },
          { cls: 's2-num', text: money(totalOut) },
          { cls: 's2-num', text: money(state.cash) },
          { text: '' },
        ].slice(0, Math.max(1, columns.length - 1))));
        return out;
      },
    };
  }

  // ---------- The tab that is there afterwards. ----------

  endingSheet(state, engine) {
    const ending = engine.data.ending || {};
    const columns = ending.columns || [];
    const rows = ending.rows || [];
    return {
      key: `ending|${rows.length}`,
      tableClass: 'sheet-table s2-table s2-ending',
      columns,
      cellRef: 'A2',
      formula: ending.formulaBar || '',
      status: [ending.statusText || 'Ready', `CASH=${money(state.cash)}`, `STILL NEEDED=${money(engine.remainingCost())}`],
      rows: () => rows.map((r, i) => {
        const values = Array.isArray(r) ? r : Object.values(r);
        return row(i + 2, 's2-row', columns.map((_, c) => ({
          cls: c === 0 ? `s2-item${i === 0 ? ' s2-selected' : ''}` : '',
          text: values[c] ?? '',
        })));
      }),
    };
  }
}
