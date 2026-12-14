// FundView — the classifieds site, shown in a floating late-90s web browser window. Four pages:
// receipts posted for the neighbors, quick cash / credit, things for sale, and one-time gigs.
//
//   new FundView(container, engine)  container = #fund-window (starts with class "hidden")
//   render(state, engine)            visible only while state.panel === 'fund'
//
// DOM contract (tests rely on it), all inside #fund-window:
//   [data-receipt-id="<id>"] containing [data-action="post"]   -> engine.postReceipt(id)
//   [data-action="post-all"]                                   -> engine.postAllReceipts()
//   [data-action="close-panel"]                                -> engine.closePanel()
//   [data-fund-tab="<id>"]                                     -> engine.setFundTab(id)
//   [data-fund-page="<id>"]                                    one per tab; only state.fundTab is shown
//   [data-thing-id="<id>"] containing [data-action="dispose"][data-how="list|sell|repurpose"]
//                                                              -> engine.disposeThing(id, how)
//   [data-gig-id="<id>"] containing [data-action="take-gig"]   -> engine.takeGig(id)
//   [data-finance-id="<id>"] containing [data-action="take-finance"]
//                                                              -> engine.takeFinance(id)
//   [data-sponsored-id="<id>"]                                 a link on the receipts page that only
//                                                              turns to the quick cash page
//
// Which page a tab shows is its "kind" in engine.data.classifieds.tabs (relief | finance | sale | gigs;
// a tab with no kind uses its id), so tabs can be reordered or renamed in data.
//
// The browser chrome and the page are built once; after that render() only touches the parts whose
// values changed, so the page keeps its scroll position while receipts are posted.
// Site name, URL, pitch, labels, donors and comments all come from engine.data.fund and state.fund;
// listings and ads come from engine.getForSale() / getGigs() / getFinanceOptions() and
// engine.data.classifieds.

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

const NAV_BUTTONS = [
  { id: 'back', glyph: '◄', label: 'Back', disabled: true },
  { id: 'forward', glyph: '►', label: 'Forward', disabled: true },
  { id: 'reload', glyph: '↻', label: 'Reload' },
  { id: 'home', glyph: '⌂', label: 'Home' },
];
const MENUS = ['File', 'Edit', 'View', 'Go', 'Bookmarks', 'Help'];
const COUNTER_DIGITS = 6;

export class FundView {
  constructor(container, engine) {
    this.container = container;
    this.engine = engine;
    this.refs = null;
    this.receiptRows = new Map();
    this.receiptsKey = null;
    this.feedKey = null;
    this.saleRows = new Map();
    this.gigRows = new Map();
    this.financeRows = new Map();
    this.sponsoredRows = new Map();
    this.shownTab = null;
    this.isOpen = false;

    container.addEventListener('click', (e) => {
      const tab = e.target.closest('[data-fund-tab]');
      if (tab) {
        this.engine.setFundTab(tab.dataset.fundTab);
        return;
      }
      const btn = e.target.closest('[data-action]');
      if (!btn || btn.disabled) return;
      const action = btn.dataset.action;
      if (action === 'close-panel') this.engine.closePanel();
      else if (action === 'post-all') this.engine.postAllReceipts();
      else if (action === 'post') {
        const holder = btn.closest('[data-receipt-id]');
        if (holder) this.engine.postReceipt(holder.dataset.receiptId);
      } else if (action === 'dispose') {
        const holder = btn.closest('[data-thing-id]');
        if (holder) this.engine.disposeThing(holder.dataset.thingId, btn.dataset.how);
      } else if (action === 'take-gig') {
        const holder = btn.closest('[data-gig-id]');
        if (holder) this.engine.takeGig(holder.dataset.gigId);
      } else if (action === 'take-finance') {
        const holder = btn.closest('[data-finance-id]');
        if (holder) this.engine.takeFinance(holder.dataset.financeId);
      } else if (action === 'page-top' && this.refs) {
        this.refs.viewport.scrollTop = 0;
      }
    });
  }

  render(state, engine) {
    this.engine = engine;
    const open = state.panel === 'fund';
    if (open !== this.isOpen || this.container.classList.contains('hidden') === open) {
      this.container.classList.toggle('hidden', !open);
      this.isOpen = open;
    }
    if (!open) return;
    if (!this.refs) this.build(engine);
    this.update(state, engine);
  }

  // ---------- One-time construction ----------

  build(engine) {
    const fund = engine.data.fund || {};
    const c = this.container;
    c.classList.add('win98-window', 'nv-window');
    c.setAttribute('role', 'dialog');
    c.setAttribute('aria-label', fund.siteName || '');
    c.textContent = '';
    const classifieds = engine.data.classifieds || {};

    const title = el('div', 'win98-titlebar');
    title.appendChild(el('span', 'title-text nv-title', fund.browserTitle || fund.siteName || ''));
    const close = el('button', 'btn-98 float-close', '×');
    close.type = 'button';
    close.dataset.action = 'close-panel';
    close.setAttribute('aria-label', 'Close');
    title.appendChild(close);

    const menubar = el('div', 'nv-menubar');
    menubar.setAttribute('aria-hidden', 'true');
    for (const m of MENUS) {
      const item = el('span');
      item.appendChild(el('u', '', m[0]));
      item.appendChild(document.createTextNode(m.slice(1)));
      menubar.appendChild(item);
    }

    const toolbar = el('div', 'nv-toolbar');
    for (const nav of NAV_BUTTONS) {
      const b = el('button', 'nv-nav');
      b.type = 'button';
      b.disabled = Boolean(nav.disabled);
      if (!nav.disabled) b.dataset.action = 'page-top';
      b.appendChild(el('span', 'nv-nav-glyph', nav.glyph));
      b.appendChild(el('span', 'nv-nav-label', nav.label));
      toolbar.appendChild(b);
    }
    toolbar.appendChild(el('span', 'nv-toolbar-spacer'));
    const throbber = el('span', 'nv-throbber', (fund.browserTitle || fund.siteName || ' ').trim().charAt(0));
    throbber.setAttribute('aria-hidden', 'true');
    toolbar.appendChild(throbber);

    const location = el('div', 'nv-location');
    location.appendChild(el('span', 'nv-location-label', 'Location:'));
    location.appendChild(el('span', 'nv-location-field', fund.url || ''));

    const viewport = el('div', 'nv-viewport');
    viewport.tabIndex = 0;
    const page = el('div', 'np-page');
    viewport.appendChild(page);

    // --- The page itself: sincere, slightly amateur, 1998. ---
    const banner = el('div', 'np-banner');
    banner.appendChild(el('div', 'np-logo', fund.siteName || ''));
    if (first(fund.tagline)) banner.appendChild(el('div', 'np-tagline', first(fund.tagline)));
    page.appendChild(banner);

    const tabBar = el('div', 'np-tabs');
    tabBar.setAttribute('role', 'tablist');
    const tabs = new Map();
    const tabOfKind = {};
    for (const def of classifieds.tabs || []) {
      const kind = def.kind || def.id;
      const b = el('button', `np-tab np-tab-${kind}`, def.label);
      b.type = 'button';
      b.dataset.fundTab = def.id;
      b.setAttribute('role', 'tab');
      tabBar.appendChild(b);
      tabs.set(def.id, b);
      if (!(kind in tabOfKind)) tabOfKind[kind] = def.id;
    }
    page.appendChild(tabBar);

    // One block per tab. The receipts page is always built (its parts are what update() fills in);
    // the others only if the data has a tab of that kind.
    const pages = new Map();
    const addPage = (id) => {
      const block = el('div', 'np-tabpage');
      if (id) {
        block.dataset.fundPage = id;
        pages.set(id, block);
      }
      page.appendChild(block);
      return block;
    };
    const relief = addPage(tabOfKind.relief);

    relief.appendChild(el('h1', 'np-headline', first(fund.pitchHeadline)));
    if (first(fund.organizerLine)) relief.appendChild(el('p', 'np-organizer', first(fund.organizerLine)));

    const counter = el('div', 'np-counter');
    counter.appendChild(el('span', 'np-counter-label', first(fund.hitCounterLabel) || 'Visitors:'));
    const digits = el('span', 'np-digits');
    for (let i = 0; i < COUNTER_DIGITS; i++) digits.appendChild(el('i', '', '0'));
    counter.appendChild(digits);
    relief.appendChild(counter);

    relief.appendChild(el('div', 'np-pitch', first(fund.pitchBody)));

    const totals = el('table', 'np-table np-totals');
    const totalsBody = el('tbody');
    const totalRow = (label) => {
      const tr = el('tr');
      tr.appendChild(el('th', '', label));
      const value = el('td', 'np-money');
      tr.appendChild(value);
      totalsBody.appendChild(tr);
      return value;
    };
    const raised = totalRow('Raised so far');
    const goal = totalRow(first(fund.goalLabel) || 'Goal');
    const short = first(fund.shortLabel) ? totalRow(first(fund.shortLabel)) : null;
    const posted = totalRow('Receipts posted');
    totals.appendChild(totalsBody);
    relief.appendChild(totals);

    this.sponsoredRows.clear();
    if (tabOfKind.finance) this.buildSponsored(relief, engine, tabOfKind.finance);

    relief.appendChild(el('hr', 'np-rule'));
    relief.appendChild(el('h2', 'np-heading', 'Receipts'));

    const receipts = el('table', 'np-table np-receipts');
    const head = el('thead');
    const headRow = el('tr');
    for (const [label, cls] of [['Receipt', ''], ['Office', ''], ['Fee paid', 'np-money'], ['Will raise', 'np-money'], ['', '']]) {
      headRow.appendChild(el('th', cls, label));
    }
    head.appendChild(headRow);
    receipts.appendChild(head);
    const receiptBody = el('tbody');
    receipts.appendChild(receiptBody);
    relief.appendChild(receipts);

    const postAllWrap = el('div', 'np-postall');
    const postAll = el('button', 'np-btn', first(fund.postAllLabel));
    postAll.type = 'button';
    postAll.dataset.action = 'post-all';
    postAllWrap.appendChild(postAll);
    relief.appendChild(postAllWrap);

    relief.appendChild(el('hr', 'np-rule'));
    relief.appendChild(el('h2', 'np-heading', 'Guestbook'));
    const feed = el('div', 'np-feed');
    relief.appendChild(feed);

    this.saleRows.clear();
    this.gigRows.clear();
    this.financeRows.clear();
    if (tabOfKind.finance) this.buildFinance(addPage(tabOfKind.finance), engine);
    if (tabOfKind.sale) this.buildForSale(addPage(tabOfKind.sale), engine);
    if (tabOfKind.gigs) this.buildGigs(addPage(tabOfKind.gigs), engine);

    if (first(fund.footerLine)) {
      page.appendChild(el('hr', 'np-rule'));
      page.appendChild(el('p', 'np-footer', first(fund.footerLine)));
    }

    const status = el('div', 'nv-status');
    const statusText = el('span', 'nv-status-cell nv-status-grow', 'Document: Done');
    const statusCash = el('span', 'nv-status-cell');
    status.appendChild(statusText);
    status.appendChild(statusCash);

    c.append(title, menubar, toolbar, location, viewport, status);
    this.refs = { viewport, digits, raised, goal, short, posted, receiptBody, postAll, feed, statusCash, tabs, pages };
  }

  /** Under the totals on the receipts page: the paid listings, as links to the quick cash page. */
  buildSponsored(block, engine, financeTabId) {
    const cfg = engine.data.classifieds.finance || {};
    const options = engine.getFinanceOptions();
    if (!options.length) return;
    const box = el('div', 'np-sponsored');
    if (first(cfg.sponsoredHeading)) box.appendChild(el('div', 'np-sponsored-head', first(cfg.sponsoredHeading)));
    const list = el('ul', 'np-sponsored-list');
    for (const f of options) {
      const li = el('li');
      li.dataset.sponsoredId = f.id;
      const link = el('button', 'np-link', f.title || f.lender);
      link.type = 'button';
      link.dataset.fundTab = financeTabId;
      li.appendChild(link);
      li.appendChild(el('span', 'np-sponsored-cash', money(f.cash)));
      list.appendChild(li);
      this.sponsoredRows.set(f.id, { li, taken: null });
    }
    box.appendChild(list);
    block.appendChild(box);
  }

  buildFinance(block, engine) {
    const cfg = engine.data.classifieds.finance || {};
    block.appendChild(el('h1', 'np-headline', first(cfg.heading)));
    block.appendChild(el('p', 'np-organizer', first(cfg.intro)));
    for (const f of engine.getFinanceOptions()) {
      const ad = el('div', 'np-ad np-finance');
      ad.dataset.financeId = f.id;
      const head = el('div', 'np-finance-head');
      head.appendChild(el('div', 'np-ad-title', f.title));
      head.appendChild(el('div', 'np-finance-cash', money(f.cash)));
      ad.appendChild(head);
      const who = [f.lender, f.phone].filter(Boolean).join(' · ');
      if (who) ad.appendChild(el('div', 'np-finance-lender', who));
      if (f.terms) ad.appendChild(el('div', 'np-ad-meta', f.terms));
      if (f.body) ad.appendChild(el('div', 'np-ad-body', f.body));
      const actions = el('div', 'np-ad-actions');
      ad.appendChild(actions);
      block.appendChild(ad);
      this.financeRows.set(f.id, { ad, actions, taken: null });
    }
  }

  buildForSale(block, engine) {
    const cfg = engine.data.classifieds.forSale || {};
    block.appendChild(el('h1', 'np-headline', first(cfg.heading)));
    block.appendChild(el('p', 'np-organizer', first(cfg.intro)));
    for (const it of engine.getForSale()) {
      const ad = el('div', 'np-ad');
      ad.dataset.thingId = it.id;
      ad.appendChild(el('div', 'np-ad-title', it.name));
      if (it.blurb) ad.appendChild(el('div', 'np-ad-body', it.blurb));
      const actions = el('div', 'np-ad-actions');
      ad.appendChild(actions);
      block.appendChild(ad);
      this.saleRows.set(it.id, { ad, actions, status: null });
    }
    const empty = el('p', 'np-empty', first(cfg.emptyLine));
    empty.hidden = true;
    block.appendChild(empty);
    this.saleEmpty = empty;
  }

  buildGigs(block, engine) {
    const cfg = engine.data.classifieds.gigs || {};
    block.appendChild(el('h1', 'np-headline', first(cfg.heading)));
    block.appendChild(el('p', 'np-organizer', first(cfg.intro)));
    for (const gig of engine.getGigs()) {
      const ad = el('div', 'np-ad');
      ad.dataset.gigId = gig.id;
      ad.appendChild(el('div', 'np-ad-title', gig.title));
      ad.appendChild(el('div', 'np-ad-meta', [money(gig.cash), gig.where].filter(Boolean).join(' · ')));
      if (gig.body) ad.appendChild(el('div', 'np-ad-body', gig.body));
      const actions = el('div', 'np-ad-actions');
      ad.appendChild(actions);
      block.appendChild(ad);
      this.gigRows.set(gig.id, { ad, actions, filled: null });
    }
  }

  // ---------- Per-emit updates (text only, unless receipts or the guestbook changed) ----------

  update(state, engine) {
    const fund = engine.data.fund || {};
    const refs = this.refs;
    this.updateTabs(state);
    this.updateForSale(engine);
    this.updateGigs(engine);
    this.updateFinance(engine);
    const receipts = engine.getReceipts();
    const postedCount = receipts.filter((r) => r.posted).length;

    setText(refs.raised, money(state.fund.raised));
    const goalNow = engine.remainingCost();
    setText(refs.goal, money(goalNow));
    if (refs.short) setText(refs.short, money(Math.max(0, goalNow - state.cash)));
    setText(refs.posted, `${postedCount} of ${receipts.length}`);
    setText(refs.statusCash, `Cash on hand: ${money(state.cash)}`);

    const hits = String(this.hitCount(state, engine)).padStart(COUNTER_DIGITS, '0').slice(-COUNTER_DIGITS);
    [...refs.digits.children].forEach((d, i) => setText(d, hits[i]));

    // Receipt rows: rebuilt only if the set of receipts is different; otherwise updated in place.
    const receiptsKey = receipts.map((r) => r.id).join('\u0001');
    if (receiptsKey !== this.receiptsKey) {
      this.receiptsKey = receiptsKey;
      this.receiptRows.clear();
      refs.receiptBody.textContent = '';
      for (const r of receipts) {
        const tr = el('tr');
        tr.dataset.receiptId = r.id;
        const name = el('td', 'np-receipt-name');
        name.appendChild(el('b', '', r.id));
        name.appendChild(el('span', '', r.name));
        const raises = el('td', 'np-money');
        const action = el('td', 'np-action');
        tr.append(name, el('td', '', r.office), el('td', 'np-money', money(r.feePaid)), raises, action);
        refs.receiptBody.appendChild(tr);
        this.receiptRows.set(r.id, { tr, raises, action, posted: null });
      }
    }
    for (const r of receipts) {
      const rowRef = this.receiptRows.get(r.id);
      if (!rowRef) continue;
      setText(rowRef.raises, money(r.raises));
      if (rowRef.posted === r.posted) continue;
      rowRef.posted = r.posted;
      rowRef.tr.classList.toggle('is-posted', r.posted);
      rowRef.action.textContent = '';
      if (r.posted) {
        rowRef.action.appendChild(el('span', 'np-posted', first(fund.postedLabel)));
      } else {
        const btn = el('button', 'np-btn', first(fund.postLabel));
        btn.type = 'button';
        btn.dataset.action = 'post';
        rowRef.action.appendChild(btn);
      }
    }
    const allPosted = postedCount === receipts.length;
    if (refs.postAll.disabled !== allPosted) refs.postAll.disabled = allPosted;

    // Guestbook, newest first.
    const feed = state.fund.feed;
    const feedKey = `${feed.length}|${feed.length ? feed[0].receiptId : ''}`;
    if (feedKey !== this.feedKey) {
      this.feedKey = feedKey;
      refs.feed.textContent = '';
      if (!feed.length) {
        refs.feed.appendChild(el('p', 'np-empty', first(fund.emptyLine)));
      }
      for (const entry of feed) {
        const item = el('div', 'np-entry');
        const head = el('div', 'np-entry-head');
        head.appendChild(el('b', '', entry.donor));
        head.appendChild(el('span', 'np-entry-re', `re: ${entry.receiptId}`));
        head.appendChild(el('span', 'np-entry-amount', `+${money(entry.amount)}`));
        item.appendChild(head);
        if (first(entry.comment)) item.appendChild(el('div', 'np-entry-comment', `“${first(entry.comment)}”`));
        if (entry.line) item.appendChild(el('div', 'np-entry-line', entry.line));
        refs.feed.appendChild(item);
      }
    }
  }

  updateTabs(state) {
    const { tabs, pages, viewport } = this.refs;
    for (const [id, btn] of tabs) {
      const active = id === state.fundTab;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', String(active));
    }
    for (const [id, block] of pages) block.hidden = id !== state.fundTab;
    if (state.fundTab !== this.shownTab) {
      this.shownTab = state.fundTab;
      viewport.scrollTop = 0;
    }
  }

  updateForSale(engine) {
    const cfg = engine.data.classifieds?.forSale || {};
    let present = 0;
    for (const it of engine.getForSale()) {
      if (it.status === 'present') present += 1;
      const row = this.saleRows.get(it.id);
      if (!row || row.status === it.status) continue;
      row.status = it.status;
      row.ad.classList.toggle('is-filled', it.status !== 'present');
      row.actions.textContent = '';
      if (it.status !== 'present') {
        row.actions.appendChild(el('span', 'np-posted', it.status === 'sold' ? cfg.listedLabel : cfg.goneLabel));
        continue;
      }
      const add = (how, label) => {
        const btn = el('button', 'np-btn', label);
        btn.type = 'button';
        btn.dataset.action = 'dispose';
        btn.dataset.how = how;
        row.actions.appendChild(btn);
      };
      add('list', `${cfg.listLabel} (+${money(it.list.cash)})`);
      if (it.sell) add('sell', `${cfg.localLabel} (+${money(it.sell.cash)})`);
      if (it.repurpose) add('repurpose', it.repurpose.label || cfg.hammerFallbackLabel);
    }
    if (this.saleEmpty) this.saleEmpty.hidden = present > 0;
  }

  updateGigs(engine) {
    const cfg = engine.data.classifieds?.gigs || {};
    for (const gig of engine.getGigs()) {
      const row = this.gigRows.get(gig.id);
      if (!row || row.filled === gig.filled) continue;
      row.filled = gig.filled;
      row.ad.classList.toggle('is-filled', gig.filled);
      row.actions.textContent = '';
      if (gig.filled) {
        row.actions.appendChild(el('span', 'np-posted', cfg.filledLabel));
        const story = el('div', 'np-vignette');
        for (const line of [].concat(gig.vignette || [])) story.appendChild(el('p', '', line));
        row.actions.appendChild(story);
      } else {
        const btn = el('button', 'np-btn', cfg.replyLabel);
        btn.type = 'button';
        btn.dataset.action = 'take-gig';
        row.actions.appendChild(btn);
      }
    }
  }

  updateFinance(engine) {
    const cfg = engine.data.classifieds?.finance || {};
    for (const f of engine.getFinanceOptions()) {
      const link = this.sponsoredRows.get(f.id);
      if (link && link.taken !== f.taken) {
        link.taken = f.taken;
        link.li.classList.toggle('is-taken', f.taken);
      }
      const row = this.financeRows.get(f.id);
      if (!row || row.taken === f.taken) continue;
      row.taken = f.taken;
      row.ad.classList.toggle('is-filled', f.taken);
      row.actions.textContent = '';
      if (f.taken) {
        row.actions.appendChild(el('span', 'np-posted', cfg.takenLabel));
        const story = el('div', 'np-vignette');
        for (const line of [].concat(f.line || [])) story.appendChild(el('p', '', line.replace(/\{amount\}/g, money(f.cash))));
        row.actions.appendChild(story);
      } else {
        const btn = el('button', 'np-btn np-btn-finance', `${f.takeLabel || cfg.takeLabel} (+${money(f.cash)})`);
        btn.type = 'button';
        btn.dataset.action = 'take-finance';
        row.actions.appendChild(btn);
      }
    }
  }

  /** The page's hit counter: his own visits, plus the neighbors each posted receipt brought by. */
  hitCount(state, engine) {
    const start = Number(engine.data.fund?.hitCounterStart ?? engine.handoff?.rejections) || 0;
    return state.fund.feed.reduce((sum, entry) => sum + Math.max(1, Math.ceil(entry.amount / 5)), start);
  }
}
