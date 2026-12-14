// Pure data-driven bureaucracy state machine.
// Zero form IDs, stamp IDs, office IDs, or rejection rules are hardcoded here. Everything comes from
// data/bureaucracy.json: the dialogue trees, Harvey's patience tiers, the polite funnel that narrows early
// choices down to one compliance line, met-clerk continuity, decorum citations, kick-out rules, crisscross
// referral sequences, the rage lock, municipal taxes, living expenses, and the town clock.

export function formatClock(totalMinutes) {
  const mins = Math.floor(((totalMinutes % 1440) + 1440) % 1440);
  const h24 = Math.floor(mins / 60);
  const m = mins % 60;
  const ampm = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${ampm}`;
}

export function formatClock24(totalMinutes) {
  const mins = Math.floor(((totalMinutes % 1440) + 1440) % 1440);
  return `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;
}

export function formatMoney(amount) {
  return `$${Number(amount || 0).toFixed(2)}`;
}

function capitalizeFirst(str) {
  return str ? str.charAt(0).toUpperCase() + str.slice(1) : str;
}

// {refOffice} fills in a variable; {RefOffice} fills in the same variable with a capital first letter,
// for lines that open a sentence with one ("{RefOffice}. I know the way.").
function interpolate(str, vars) {
  if (!str) return '';
  return str.replace(/\{(\w+)\}/g, (_, k) => {
    if (vars[k] !== undefined) return vars[k];
    const lower = k.charAt(0).toLowerCase() + k.slice(1);
    if (lower !== k && vars[lower] !== undefined) return capitalizeFirst(String(vars[lower]));
    return `{${k}}`;
  });
}

function roundCents(n) {
  return Math.round(Number(n || 0) * 100) / 100;
}

function escapeRegExp(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const asList = (v) => (Array.isArray(v) ? v : [v]);
const flag = (key) => (want, ctx) => Boolean(ctx[key]) === Boolean(want);

// Every condition a line of dialogue (or the rage lock) can be gated on in data, via "when": { ... }.
// All keys in one "when" must pass. An unknown key fails closed, so a typo hides a line instead of
// letting it out early.
const WHEN_TESTS = {
  minTier: (n, ctx) => ctx.tier >= n,
  maxTier: (n, ctx) => ctx.tier <= n,
  minRejections: (n, ctx) => ctx.rejections >= n,
  maxRejections: (n, ctx) => ctx.rejections <= n,
  minVisits: (n, ctx) => ctx.visits >= n,
  maxVisits: (n, ctx) => ctx.visits <= n,
  minOfficesVisited: (n, ctx) => ctx.officesVisited >= n,
  minLoops: (n, ctx) => ctx.loops >= n,
  firstVisit: (want, ctx) => (ctx.visits <= 1) === Boolean(want),
  allOfficesVisited: flag('allOfficesVisited'),
  citedHere: flag('citedHere'),
  fined: flag('fined'),
  refMet: flag('refMet'),
  refIsHere: flag('refIsHere'),
  refRepeat: flag('refRepeat'),
  sentHere: flag('sentHere'),
  sentHereJust: flag('sentHereJust'),
  loopBack: flag('loopBack'),
  met: (ids, ctx, engine) => asList(ids).every((id) => engine.hasMetClerk(id)),
  unmet: (ids, ctx, engine) => asList(ids).every((id) => !engine.hasMetClerk(id)),
  office: (ids, ctx) => asList(ids).includes(ctx.officeId),
  notOffice: (ids, ctx) => !asList(ids).includes(ctx.officeId),
  reason: (ids, ctx) => asList(ids).includes(ctx.reasonId),
  // Things a clerk has actually told Harvey: "sentBy" = those offices have referred him to this window;
  // "referred" = those exact "fromOffice>toOffice" referrals have happened anywhere in town.
  sentBy: (ids, ctx, engine) => asList(ids).every((id) => Boolean(engine.state.referralPairs[`${id}>${ctx.officeId}`])),
  referred: (pairs, ctx, engine) => asList(pairs).every((pair) => Boolean(engine.state.referralPairs[pair])),
  minAnger: (n, ctx) => ctx.anger >= n,
  minCitationsHere: (n, ctx) => ctx.citationsHere >= n,
  materialsUnlocked: flag('materialsUnlocked'),
  minPostUnlockTurns: (n, ctx) => ctx.postUnlockTurns >= n,
  minPostUnlockDays: (n, ctx) => ctx.postUnlockDays >= n,
  minFines: (n, ctx) => ctx.fines >= n,
  anyOf: (list, ctx, engine) => asList(list).some((w) => engine.checkWhen(w, ctx)),
  not: (w, ctx, engine) => !engine.checkWhen(w, ctx),
};

export class BureaucracyEngine {
  constructor(data, mapData) {
    this.data = data;
    this.mapData = mapData;
    this.listeners = new Set();
    this.sfxListeners = new Set();
    this.clockListeners = new Set();
    this.queueTimer = null;
    this.reset();
  }

  reset() {
    this.clearQueueTimer();
    const m = this.data.meta;
    this.state = {
      day: m.startDay,
      minute: m.startMinute,
      rejections: 0,
      totalPaid: 0,
      finesCount: 0,
      stampsHeld: new Set(),
      rows: [],
      selectedFormId: null,
      selectedOfficeId: null,
      activeTab: 'forms',
      materialsUnlocked: false,
      postUnlockTurns: 0,
      postUnlockDays: 0,
      endCause: null, // 'threshold' | 'lockout' | 'patience' once the Materials tab has appeared
      clerkSmile: {}, // officeId -> what is left of that clerk's smile (absent = a whole one)
      gazette: null, // { day, index, id } while this morning's paper lies open across the sheet
      gazettesDelivered: 0,
      mail: [], // letters on the kitchen table, oldest first
      mailDue: [], // replies on their way: { day, replyTo }
      openLetterId: null, // the letter he is holding
      draft: null, // { letterId, picks: { slotId: optionIndex } } while he is writing a reply
      inherited: [], // things the mail has left him that travel to Act 2: { item, quantity, note }
      patienceSpent: 0, // patience that clicks which did nothing have cost him
      patiencePoison: 0, // patience still draining away from those clicks
      fruitlessClicks: 0,
      lastFruitless: null, // { n, line } for the status bar
      accidentalApprovalFired: false,
      kickedOutOffices: {}, // officeId -> day number banned
      lastTalkedOfficeId: null,
      choicePickCount: {}, // slotKey -> times chosen (a used line is replaced by his next one)
      choiceLastLabel: {}, // slotKey -> the exact line Harvey said last time (never shown again next visit)
      choiceUsedLabels: {}, // slotKey -> every raw line already said in that slot
      referralsTo: {}, // officeId -> latest referral Harvey was given that points at that office
      referralPairs: {}, // "fromOffice>toOffice" -> latest referral between that pair
      referralSeq: 0,
      lastReferral: null,
      loopsClosed: 0, // times a clerk has sent Harvey back to an office that had sent him there
      visitedOffices: [], // offices whose window the player has actually stood at (talked or filed)
      officeVisitCount: {}, // officeId -> number of window visits
      officeCitations: {}, // officeId -> Ord. 4-F citations earned at that window
      referralCursor: {}, // officeId -> how many referrals that clerk has handed out
      taxTriggerCount: {}, // "newDay" (each morning) | "kickOut" -> times that trigger has fired
      ticketCounter: 38,
      queue: null,
      dialogue: null, // active Baldur's Gate-style response node
      lastMessage: null,
    };

    for (const formId of m.initialForms) {
      this.addFormRow(formId);
    }
    const firstFormId = m.initialForms[0];
    if (firstFormId && this.data.forms[firstFormId]) {
      this.state.selectedFormId = firstFormId;
      this.state.selectedOfficeId = this.data.forms[firstFormId].office;
      const office = this.data.offices[this.state.selectedOfficeId];
      this.state.lastMessage = {
        officeId: office.id,
        clerk: office.clerk,
        clerkTitle: office.clerkTitle,
        text: office.greeting,
        kind: 'greeting',
        outcome: null,
      };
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
    const msg = this.state.lastMessage;
    if (msg && msg.text) msg.text = this.maskUnmetNames(msg.text, msg.officeId);
    for (const fn of this.listeners) fn(this.state, this);
  }

  // ---------- Progressive discovery: buildings first, names once you've stood at their window ----------

  recordVisit(officeId) {
    if (!this.data.offices[officeId]) return;
    const counts = this.state.officeVisitCount;
    counts[officeId] = (counts[officeId] || 0) + 1;
    if (!this.state.visitedOffices.includes(officeId)) this.state.visitedOffices.push(officeId);
  }

  hasMetClerk(officeId) {
    return (this.state.officeVisitCount[officeId] || 0) >= 1;
  }

  // ---------- Harvey's patience: which lines he is ready to say (never a meter, only his choices) ----------

  getPatience() {
    const tiers = (this.data.patience && Array.isArray(this.data.patience.tiers)) ? this.data.patience.tiers : [];
    let active = tiers[0] || { tier: 0, minRejections: 0 };
    for (const t of tiers) {
      if (this.state.rejections >= (t.minRejections || 0)) active = t;
    }
    return active;
  }

  getPatienceTier() {
    return this.getPatience().tier || 0;
  }

  // Facts about the run that dialogue conditions can read. Nothing here is specific to any one office.
  stateContext(officeId) {
    const s = this.state;
    return {
      officeId,
      tier: this.getPatienceTier(),
      rejections: s.rejections,
      visits: s.officeVisitCount[officeId] || 0,
      officesVisited: s.visitedOffices.length,
      allOfficesVisited: Object.keys(this.data.offices).every((id) => this.hasMetClerk(id)),
      citedHere: (s.officeCitations[officeId] || 0) > 0,
      citationsHere: s.officeCitations[officeId] || 0,
      anger: this.getClerkAngerLevel(officeId),
      fined: s.finesCount > 0,
      fines: s.finesCount,
      materialsUnlocked: Boolean(s.materialsUnlocked),
      postUnlockTurns: s.postUnlockTurns || 0,
      postUnlockDays: s.postUnlockDays || 0,
      loops: s.loopsClosed,
    };
  }

  checkWhen(when, ctx) {
    if (!when) return true;
    for (const [key, want] of Object.entries(when)) {
      const test = WHEN_TESTS[key];
      if (!test || !test(want, ctx, this)) return false;
    }
    return true;
  }

  // The Ord. 4-F curse line stays locked until the rule in data.rageLock.unlock is met at this window.
  isRageUnlocked(officeId) {
    const rule = this.data.rageLock && this.data.rageLock.unlock;
    if (!rule) return this.getPatienceTier() > 0;
    return this.checkWhen(rule, this.stateContext(officeId));
  }

  getClerkAngerLevel(officeId) {
    const cfg = this.data.clerkAnger || {};
    const citations = this.state.officeCitations[officeId] || 0;
    const stage = this.getStage().stage;
    const stageBonus = (cfg.stageBonus || []).filter((minStage) => stage >= minStage).length;
    return Math.max(0, Math.min(cfg.maxLevel ?? 3, citations + stageBonus));
  }

  // How the player can refer to an office right now: clerk first names only once met.
  officeRef(officeId) {
    const o = this.data.offices[officeId];
    if (!o) return { clerk: '', clerkFull: '', office: '', officeName: '', met: false };
    const met = this.hasMetClerk(officeId);
    const unmetClerk = o.unmetClerkRef || `the ${o.clerkTitle}`;
    const unmetOffice = o.unmetOfficeRef || o.name;
    return {
      clerk: met ? o.clerk.split(' ')[0] : unmetClerk,
      clerkFull: met ? o.clerk : unmetClerk,
      office: met ? o.shortName : unmetOffice,
      officeName: met ? o.name : unmetOffice,
      met,
    };
  }

  // Safety net for hand-written lines: any clerk the player hasn't met yet is spoken of by job title.
  maskUnmetNames(text, exceptOfficeId = null) {
    if (!text) return text;
    let out = text;
    for (const o of Object.values(this.data.offices)) {
      if (o.id === exceptOfficeId || this.hasMetClerk(o.id)) continue;
      const alias = o.unmetClerkRef || `the ${o.clerkTitle}`;
      const first = o.clerk.split(' ')[0];
      const pattern = new RegExp(`\\b(?:${escapeRegExp(o.clerk)}|${escapeRegExp(first)})\\b`, 'g');
      out = out.replace(pattern, (match, offset, whole) => {
        const before = whole.slice(0, offset).replace(/\s+$/, '');
        const sentenceStart = before === '' || /[.!?:"“—(]$/.test(before);
        return sentenceStart ? capitalizeFirst(alias) : alias;
      });
    }
    return out;
  }

  // ---------- Municipal taxes & shop overhead (logged as spreadsheet rows, never as a meter) ----------

  applyMunicipalTaxes(trigger) {
    const taxes = Array.isArray(this.data.municipalTaxes) ? this.data.municipalTaxes : [];
    const counts = this.state.taxTriggerCount;
    counts[trigger] = (counts[trigger] || 0) + 1;
    const n = counts[trigger];
    const charged = [];
    for (const tax of taxes) {
      if (!Array.isArray(tax.on) || !tax.on.includes(trigger)) continue;
      const every = Math.max(1, tax.every || 1);
      const firstAt = Math.max(1, tax.firstAt || 1);
      if (n < firstAt || (n - firstAt) % every !== 0) continue;
      const officeId = this.data.offices[tax.office] ? tax.office : Object.keys(this.data.offices)[0];
      let row = this.getRow(tax.formId);
      const timesBefore = row ? row.attempts : 0;
      const amount = roundCents((tax.amount || 0) + (tax.growth || 0) * timesBefore);
      if (amount <= 0) continue;
      const notes = Array.isArray(tax.notes) && tax.notes.length ? tax.notes : [tax.note || tax.name];
      const note = interpolate(notes[timesBefore % notes.length], {
        day: this.state.day,
        amount: formatMoney(amount),
        times: timesBefore + 1,
      });
      if (!row) {
        row = {
          formId: tax.formId,
          name: tax.name,
          office: officeId,
          status: tax.statusLabel || 'ASSESSED',
          attempts: 0,
          feePaid: 0,
          note: '',
          whoDecided: '',
          lastReasonId: tax.id || 'municipal_tax',
          voided: false,
          accidentalApproved: false,
          isCitation: false,
          isTax: true,
        };
        this.state.rows.push(row);
      }
      row.attempts += 1;
      row.feePaid = roundCents(row.feePaid + amount);
      row.status = row.attempts > 1 ? `${tax.statusLabel || 'ASSESSED'} ×${row.attempts}` : (tax.statusLabel || 'ASSESSED');
      row.note = note;
      row.whoDecided = tax.whoDecided || 'Municipal fee schedule';
      this.state.totalPaid = roundCents(this.state.totalPaid + amount);
      charged.push({ formId: tax.formId, name: tax.name, amount });
    }
    return charged;
  }

  // What the morning ledger (or a kick-out) just posted, for the outcome strip.
  taxOutcome(charged) {
    if (!charged || !charged.length) return null;
    const taxes = charged.filter((c) => !c.living && !c.mail);
    const living = charged.filter((c) => c.living);
    const mail = charged.filter((c) => c.mail);
    const sum = (list) => formatMoney(roundCents(list.reduce((t, c) => t + c.amount, 0)));
    const parts = [];
    if (taxes.length) parts.push(`Assessed: ${taxes.map((c) => c.formId).join(', ')} (+${sum(taxes)})`);
    if (living.length) {
      const tpl = (this.data.livingExpenses && this.data.livingExpenses.outcome) || '{name}: +{amount}';
      parts.push(interpolate(tpl, { amount: sum(living), name: living[0].name }));
    }
    if (mail.length) parts.push(`In the mail: ${[...new Set(mail.map((c) => c.formId))].join(', ')} (+${sum(mail)})`);
    return parts.join(' · ') || null;
  }

  // ---------- Living expenses: what a day costs him, posted as one plain ledger row each morning ----------

  postLivingExpenses() {
    const cfg = this.data.livingExpenses;
    const items = cfg && Array.isArray(cfg.items) ? cfg.items.filter((i) => Number(i.amount) > 0) : [];
    if (!items.length || !cfg.formId) return [];
    const amount = roundCents(items.reduce((t, i) => t + Number(i.amount), 0));
    let row = this.getRow(cfg.formId);
    const timesBefore = row ? row.attempts : 0;
    const notes = Array.isArray(cfg.notes) && cfg.notes.length ? cfg.notes : ['Day {day}. {Items}.'];
    const status = cfg.statusLabel || 'PAID';
    if (!row) {
      row = {
        formId: cfg.formId,
        name: cfg.name || cfg.formId,
        office: cfg.payee || '', // not a municipal office: the sheet prints officeLabel
        officeLabel: cfg.payee || '',
        status,
        attempts: 0,
        feePaid: 0,
        note: '',
        whoDecided: '',
        lastReasonId: 'living_expenses',
        voided: false,
        accidentalApproved: false,
        isCitation: false,
        isTax: true, // a ledger row like the assessments: paid, never filed
        isLiving: true,
      };
      this.state.rows.push(row);
    }
    row.attempts += 1;
    row.feePaid = roundCents(row.feePaid + amount);
    row.status = row.attempts > 1 ? `${status} ×${row.attempts}` : status;
    row.note = interpolate(notes[timesBefore % notes.length], {
      day: this.state.day,
      amount: formatMoney(amount),
      times: timesBefore + 1,
      items: items.map((i) => `${i.label} ${formatMoney(i.amount)}`).join(', '),
    });
    row.whoDecided = cfg.whoDecided || '';
    this.state.totalPaid = roundCents(this.state.totalPaid + amount);
    return [{ formId: row.formId, name: row.name, amount, living: true }];
  }

  // Every morning: the municipal assessments that fall due on a new day, then what the day itself costs,
  // then the paper on the step and whatever the mail has brought.
  postMorningLedger() {
    return [...this.applyMunicipalTaxes('newDay'), ...this.postLivingExpenses(), ...this.deliverMorning()];
  }

  // ---------- Everything that prints a name reads it from data ----------

  // Variables any piece of home-side text may use: the day, the running totals, Harvey's name, and for every
  // office id its clerk and office ({recordsClerk}, {recordsFirst}, {recordsLast}, {recordsTitle}, {recordsOffice}).
  textVars(extra = {}) {
    const s = this.state;
    const who = this.data.protagonist || {};
    const name = who.name || '';
    const vars = {
      day: s.day,
      totalPaid: formatMoney(s.totalPaid),
      rejections: s.rejections,
      forms: s.rows.length,
      name,
      first: who.first || name.split(' ')[0] || '',
      last: name.split(' ').slice(1).join(' ') || name,
      lot: who.lot || '',
    };
    for (const o of Object.values(this.data.offices)) {
      const parts = o.clerk.split(' ');
      vars[`${o.id}Clerk`] = o.clerk;
      vars[`${o.id}First`] = parts[0];
      vars[`${o.id}Last`] = parts.slice(1).join(' ') || parts[0];
      vars[`${o.id}Title`] = o.clerkTitle;
      vars[`${o.id}Office`] = o.name;
    }
    return { ...vars, ...extra };
  }

  fillText(str, extra) {
    return interpolate(str || '', this.textVars(extra));
  }

  // One more row on the ledger for money somebody has simply taken: a bill in the mail, a stamp. Repeat
  // charges under the same form number add up on the one row, the way the assessments do.
  postLedgerCharge(charge, vars = {}) {
    const amount = roundCents(charge && charge.amount);
    if (!charge || !charge.formId || !(amount > 0)) return null;
    const s = this.state;
    let row = this.getRow(charge.formId);
    if (!row) {
      row = {
        formId: charge.formId,
        name: charge.name || charge.formId,
        office: charge.payee || '', // not a municipal office: the sheet prints officeLabel
        officeLabel: charge.payee || '',
        status: '',
        attempts: 0,
        feePaid: 0,
        note: '',
        whoDecided: '',
        lastReasonId: 'mail',
        voided: false,
        accidentalApproved: false,
        isCitation: false,
        isTax: true, // a ledger row like the assessments: paid, never filed
        isMail: true,
      };
      s.rows.push(row);
    }
    const status = charge.statusLabel || 'COLLECTED';
    row.attempts += 1;
    row.feePaid = roundCents(row.feePaid + amount);
    row.status = row.attempts > 1 ? `${status} ×${row.attempts}` : status;
    row.note = interpolate(charge.note || '', { ...this.textVars(vars), amount: formatMoney(amount) });
    row.whoDecided = charge.whoDecided || row.whoDecided || '';
    s.totalPaid = roundCents(s.totalPaid + amount);
    return { formId: row.formId, name: row.name, amount, mail: true };
  }

  // ---------- Morning: the Gazette on the step, the mail on the kitchen table ----------

  // Runs each time the morning ledger posts. Returns whatever the mail collected, for the outcome strip.
  deliverMorning() {
    const s = this.state;
    if (s.materialsUnlocked) s.postUnlockDays += 1;
    const gz = this.data.gazette;
    const first = gz ? (gz.startDay ?? 2) : Infinity;
    if (gz && Array.isArray(gz.editions) && gz.editions.length && s.day >= first) {
      const index = (s.day - first) % gz.editions.length;
      s.gazette = { day: s.day, index, id: gz.editions[index].id || String(index) };
      s.gazettesDelivered += 1;
      this.triggerSfx('rooster');
    }
    return this.deliverMail();
  }

  // The edition lying open on the sheet, with every name and number filled in. null when it is folded.
  getGazette() {
    const s = this.state;
    const gz = this.data.gazette;
    if (!gz || !s.gazette) return null;
    const edition = (gz.editions || [])[s.gazette.index];
    if (!edition) return null;
    const vars = this.textVars({ day: s.gazette.day });
    const fill = (str) => interpolate(str || '', vars);
    return {
      id: s.gazette.id,
      day: s.gazette.day,
      masthead: gz.masthead || '',
      motto: gz.motto || '',
      price: gz.price || '',
      ear: fill(edition.ear),
      dateline: fill(gz.dateline || 'Day {day}'),
      kicker: fill(edition.kicker),
      headline: fill(edition.headline),
      deck: fill(edition.deck),
      vignette: edition.vignette || '',
      caption: fill(edition.caption),
      body: (edition.body || []).map(fill),
      items: (edition.items || []).map((i) => ({ head: fill(i.head), body: fill(i.body) })),
      briefs: (edition.briefs || []).map((b) => ({ head: fill(b.head), body: fill(b.body) })),
      weather: fill(edition.weather),
      readSeconds: Math.max(1, Number(gz.readSeconds) || 10),
      foldGuardMs: Math.max(0, Number(gz.foldGuardMs) || 0),
      foldHint: gz.foldHint || '',
      timerLabel: gz.timerLabel || '',
    };
  }

  // He folds the paper (or its ten seconds are up) and is back at the spreadsheet.
  foldGazette() {
    if (!this.state.gazette) return false;
    this.state.gazette = null;
    this.emit();
    this.emitClock();
    return true;
  }

  getLetter(id) {
    return this.state.mail.find((m) => m.id === id) || null;
  }

  allLetterDefs() {
    const cfg = this.data.mail || {};
    return [
      ...(Array.isArray(cfg.letters) ? cfg.letters : []),
      ...(Array.isArray(cfg.rageLetters) ? cfg.rageLetters : []),
    ];
  }

  letterDef(letter) {
    if (!letter) return null;
    const source = this.allLetterDefs().find((l) => l.id === (letter.replyTo || letter.id));
    if (!source) return null;
    if (!letter.replyTo) return source;
    const reply = ((source.appeal || {}).replies || {})[letter.replyKind] || {};
    return { ...reply, id: letter.id, from: source.from, letterhead: source.letterhead };
  }

  unreadMail() {
    return this.state.mail.filter((m) => !m.read).length;
  }

  // Puts one letter on the table. Whatever it charges is collected there and then.
  receiveLetter(record, def) {
    const s = this.state;
    const amount = roundCents(def.charge && def.charge.amount);
    const vars = this.textVars({ charge: formatMoney(amount), faults: record.faults || '' });
    const letter = {
      id: record.id,
      day: s.day,
      read: false,
      replyTo: record.replyTo || null,
      replyKind: record.replyKind || null,
      amount,
      vars, // the numbers as they stood the morning it was written
      appeal: null, // { picks, faults, perfect, day } once he has answered it
    };
    s.mail.push(letter);
    const posted = this.postLedgerCharge(def.charge, vars);
    if (def.grant && def.grant.item) {
      s.inherited.push({ item: def.grant.item, quantity: Number(def.grant.quantity) || 1, note: def.grant.note || '', from: record.id });
    }
    return posted ? [posted] : [];
  }

  deliverRageMail({ silent = false } = {}) {
    const cfg = this.data.mail;
    const s = this.state;
    const posted = [];
    if (!cfg || !Array.isArray(cfg.rageLetters)) return posted;
    const ctx = this.stateContext(s.selectedOfficeId);
    const before = s.mail.length;
    for (const def of cfg.rageLetters) {
      if (!def || !def.id || this.getLetter(def.id)) continue;
      if (def.when && !this.checkWhen(def.when, ctx)) continue;
      posted.push(...this.receiveLetter({ id: def.id }, def));
    }
    if (!silent && s.mail.length > before) this.triggerSfx('mail');
    return posted;
  }

  deliverMail() {
    const cfg = this.data.mail;
    const s = this.state;
    const posted = [];
    if (!cfg || !Array.isArray(cfg.letters)) return posted;
    const before = s.mail.length;
    const allDefs = this.allLetterDefs();
    for (const due of s.mailDue.filter((d) => d.day <= s.day)) {
      const original = this.getLetter(due.replyTo);
      const source = allDefs.find((l) => l.id === due.replyTo);
      const kind = original && original.appeal && original.appeal.perfect ? 'perfect' : 'flawed';
      const def = source && source.appeal && source.appeal.replies ? source.appeal.replies[kind] : null;
      if (!def) continue;
      const faults = original && original.appeal ? original.appeal.faults.join(' ') : '';
      posted.push(...this.receiveLetter({ id: `${due.replyTo}_reply`, replyTo: due.replyTo, replyKind: kind, faults }, def));
      if (original && original.appeal) original.appeal.answered = true;
    }
    s.mailDue = s.mailDue.filter((d) => d.day > s.day);
    let room = Math.max(0, Number(cfg.perMorning ?? 2));
    for (const def of cfg.letters) {
      if (room <= 0) break;
      if ((def.day ?? 1) > s.day || this.getLetter(def.id)) continue;
      posted.push(...this.receiveLetter({ id: def.id }, def));
      room -= 1;
    }
    posted.push(...this.deliverRageMail({ silent: true }));
    if (s.mail.length > before) this.triggerSfx('mail');
    return posted;
  }

  // A letter as the page should print it: every paragraph filled in with the numbers of the morning it came.
  readLetter(id) {
    const letter = this.getLetter(id);
    const def = this.letterDef(letter);
    if (!letter || !def) return null;
    const cfg = this.data.mail || {};
    const fill = (str) => interpolate(str || '', letter.vars);
    const source = this.allLetterDefs().find((l) => l.id === (letter.replyTo || letter.id)) || {};
    const appeal = !letter.replyTo && def.appeal ? def.appeal : null;
    const labels = cfg.status || {};
    let status = letter.read ? (labels.read || 'READ') : (labels.unread || 'UNOPENED');
    if (letter.appeal) status = letter.appeal.answered ? (labels.answered || 'ANSWERED') : (labels.mailed || 'REPLY MAILED');
    else if (this.state.draft && this.state.draft.letterId === id) status = labels.drafting || 'DRAFT';
    return {
      id,
      day: letter.day,
      read: letter.read,
      isReply: Boolean(letter.replyTo),
      from: fill(def.from || source.from),
      subject: fill(def.subject),
      letterhead: fill(def.letterhead || ''),
      hand: Boolean(def.hand),
      body: (def.body || []).map(fill),
      finePrint: fill(def.finePrint),
      marginNote: fill(def.marginNote),
      amount: letter.amount,
      status,
      canAppeal: Boolean(appeal) && !letter.appeal,
      appealed: letter.appeal,
    };
  }

  openLetter(id) {
    const letter = this.getLetter(id);
    if (!letter) return false;
    letter.read = true;
    this.state.openLetterId = id;
    this.state.draft = null;
    this.emit();
    return true;
  }

  closeLetter() {
    const s = this.state;
    if (!s.openLetterId && !s.draft) return false;
    s.openLetterId = null;
    s.draft = null;
    this.emit();
    return true;
  }

  // The letter-writing desk: the notice's requirements, and for each part of the letter the lines he could use.
  getDraft() {
    const s = this.state;
    const letter = s.draft ? this.getLetter(s.draft.letterId) : null;
    const def = this.letterDef(letter);
    const appeal = def && def.appeal;
    if (!appeal) return null;
    const cfg = this.data.mail || {};
    const fill = (str) => interpolate(str || '', letter.vars);
    const slots = (appeal.slots || []).map((slot) => ({
      id: slot.id,
      label: slot.label || slot.id,
      picked: s.draft.picks[slot.id] ?? null,
      options: (slot.options || []).map((o) => fill(o.text)),
    }));
    const postage = roundCents((cfg.postage || {}).amount);
    return {
      letterId: letter.id,
      to: fill(appeal.to),
      rules: (appeal.rules || []).map(fill),
      slots,
      signoff: fill(appeal.signoff),
      // A letter that makes him choose how to sign it has no signature until he chooses.
      signature: slots.some((slot) => slot.id === 'signature') ? '' : letter.vars.name,
      complete: slots.every((slot) => slot.picked !== null),
      postage,
    };
  }

  beginAppeal(id) {
    const letter = this.getLetter(id);
    const def = this.letterDef(letter);
    if (!letter || letter.replyTo || letter.appeal || !def || !def.appeal) return false;
    letter.read = true;
    this.state.openLetterId = id;
    this.state.draft = { letterId: id, picks: {} };
    this.emit();
    return true;
  }

  pickPhrase(slotId, optionIndex) {
    const s = this.state;
    const def = s.draft ? this.letterDef(this.getLetter(s.draft.letterId)) : null;
    const slot = def && def.appeal ? (def.appeal.slots || []).find((x) => x.id === slotId) : null;
    if (!slot || !slot.options[optionIndex]) return false;
    s.draft.picks[slotId] = optionIndex;
    this.emit();
    return true;
  }

  clearDraft() {
    if (!this.state.draft) return false;
    this.state.draft.picks = {};
    this.emit();
    return true;
  }

  // Signs it, stamps it and walks it to the box. The stamp goes on the ledger; the answer comes with a later
  // morning's mail. A letter that meets every requirement steadies him, whatever the answer turns out to be.
  mailAppeal() {
    const s = this.state;
    const draft = this.getDraft();
    if (!draft || !draft.complete) return false;
    const cfg = this.data.mail || {};
    const letter = this.getLetter(draft.letterId);
    const def = this.letterDef(letter);
    const faults = [];
    for (const slot of def.appeal.slots || []) {
      const option = slot.options[s.draft.picks[slot.id]];
      if (option && !option.ok && option.fault && !faults.includes(option.fault)) faults.push(option.fault);
      else if (option && !option.ok && !option.fault) faults.push(`${slot.label || slot.id} was not acceptable.`);
    }
    const perfect = faults.length === 0;
    letter.appeal = { picks: { ...s.draft.picks }, faults, perfect, day: s.day, answered: false };
    s.mailDue.push({ day: s.day + Math.max(1, Number(cfg.replyDelayDays) || 1), replyTo: letter.id });
    this.postLedgerCharge(cfg.postage, { subject: interpolate((def.subject || ''), letter.vars) });
    const calm = cfg.calm || {};
    this.steady(Number(perfect ? calm.perfect : calm.flawed) || 0, perfect && Boolean(calm.perfectCuresPoison));
    s.draft = null;
    s.openLetterId = null;
    this.triggerSfx('post');
    this.emit();
    return true;
  }

  // ---------- The clerks' smiles: the same face, a little less pleased each time he pushes back ----------

  getClerkSmile(officeId) {
    const cfg = this.data.clerkSmile || {};
    const start = cfg.start ?? 100;
    const left = this.state.clerkSmile[officeId];
    return left === undefined ? start : left;
  }

  // 0 = a whole smile, 1 = none of it left.
  getClerkStern(officeId) {
    const cfg = this.data.clerkSmile || {};
    const start = cfg.start ?? 100;
    const floor = cfg.floor ?? 0;
    if (start <= floor) return 0;
    return Math.max(0, Math.min(1, (start - this.getClerkSmile(officeId)) / (start - floor)));
  }

  // What a line in that tone costs: the clerk he said it to, and (for some tones) a little off everyone else.
  wearSmile(officeId, tone) {
    const cfg = this.data.clerkSmile;
    if (!cfg || !this.data.offices[officeId]) return false;
    const floor = cfg.floor ?? 0;
    const lower = (id, by) => {
      if (!(by > 0)) return;
      this.state.clerkSmile[id] = Math.max(floor, this.getClerkSmile(id) - by);
    };
    const key = tone || 'polite';
    const cost = Number((cfg.toneCost || {})[key]) || 0;
    const talk = Number((cfg.townTalk || {})[key]) || 0;
    lower(officeId, cost);
    if (talk > 0) for (const id of Object.keys(this.data.offices)) if (id !== officeId) lower(id, talk);
    return cost > 0 || talk > 0;
  }

  // ---------- The patience bar: hidden for the first days, then draining like poison when he clicks at nothing ----------

  isPatienceBarShown() {
    const cfg = this.data.patienceBar;
    return Boolean(cfg) && this.state.day > (cfg.showAfterDay ?? 2);
  }

  getPatienceBar() {
    const cfg = this.data.patienceBar || {};
    const s = this.state;
    const max = Math.max(1, Number(cfg.max) || 100);
    const threshold = Math.max(1, Number(this.data.meta.endThreshold) || 1);
    // What the windows have already cost him: the bar empties with the last rejection, however he clicks.
    const worn = max * Math.min(1, s.rejections / threshold);
    const value = s.materialsUnlocked ? 0 : Math.max(0, max - worn - s.patienceSpent);
    const poison = s.materialsUnlocked ? 0 : Math.min(value, Math.max(0, s.patiencePoison));
    const pct = (value / max) * 100;
    const lowAt = Number(cfg.lowAt) || 0;
    const zones = cfg.zones || {};
    const greenMin = Number(zones.green ?? 68);
    const yellowMin = Number(zones.yellow ?? 46);
    const orangeMin = Number(zones.orange ?? 31);
    const zone = (value <= 0 || value <= lowAt)
      ? 'red'
      : pct >= greenMin
        ? 'green'
        : pct >= yellowMin
          ? 'yellow'
          : pct >= orangeMin
            ? 'orange'
            : 'red';
    return {
      visible: this.isPatienceBarShown() && !(s.activeTab === 'materials' && s.materialsUnlocked),
      label: cfg.label || 'PATIENCE',
      max,
      value,
      poison, // the part of what is left that is already on its way out
      pct,
      poisonPct: (poison / max) * 100,
      zone,
      low: value <= lowAt,
      draining: poison > 0,
    };
  }

  // The page calls this for a click that did nothing. Before the bar has shown up it costs him nothing.
  noteFruitless(kind = 'click') {
    const cfg = this.data.patienceBar;
    const s = this.state;
    if (!cfg || !this.isPatienceBarShown() || s.materialsUnlocked) return false;
    const f = cfg.fruitless || {};
    s.fruitlessClicks += 1;
    s.patienceSpent += Math.max(0, Number(f.now) || 0);
    s.patiencePoison = Math.min(Math.max(0, Number(f.maxPoison) || Infinity), s.patiencePoison + Math.max(0, Number(f.poison) || 0));
    const lines = Array.isArray(cfg.idle) ? cfg.idle : [];
    s.lastFruitless = { n: s.fruitlessClicks, kind, line: lines.length ? lines[(s.fruitlessClicks - 1) % lines.length] : '' };
    this.triggerSfx('patience');
    this.checkActOneEnd();
    this.emit();
    return true;
  }

  // Poison runs on real seconds while the clock runs. Returns true when the bar has visibly moved.
  drainPoison(realSeconds) {
    const cfg = this.data.patienceBar;
    const s = this.state;
    if (!cfg || !(s.patiencePoison > 0) || s.materialsUnlocked) return false;
    const rate = Math.max(0, Number((cfg.fruitless || {}).poisonPerSecond) || 0);
    const taken = Math.min(s.patiencePoison, rate * realSeconds);
    if (!(taken > 0)) return false;
    const before = Math.ceil(this.getPatienceBar().value);
    s.patiencePoison = Math.max(0, s.patiencePoison - taken);
    s.patienceSpent += taken;
    if (s.patiencePoison < 1e-6) s.patiencePoison = 0;
    const after = Math.ceil(this.getPatienceBar().value);
    if (after < before) this.triggerSfx('poison');
    const ended = this.checkActOneEnd();
    return ended || after !== before || s.patiencePoison === 0;
  }

  // A careful letter gives back some of what fruitless clicking took (never what the windows took).
  steady(amount, curePoison = false) {
    const s = this.state;
    if (curePoison) s.patiencePoison = 0;
    s.patienceSpent = Math.max(0, s.patienceSpent - Math.max(0, Number(amount) || 0));
  }

  // ---------- Where he stands: plain numbers, and the one useful thing to do next ----------

  getProgress() {
    const s = this.state;
    const cfg = this.data.progress || {};
    const windowsTotal = Object.keys(this.data.offices).length;
    const filings = s.rows.reduce((t, r) => t + (r.isTax || r.isCitation ? 0 : r.attempts), 0);
    const vars = { filings, windows: s.visitedOffices.length, windowsTotal, forms: s.rows.length, rejections: s.rejections, day: s.day };
    return { ...vars, cell: interpolate(cfg.cell || '', vars), label: cfg.label || '', next: this.nextStep() };
  }

  nextStep() {
    return this.nextStepInfo().text;
  }

  // The same advice with its working parts showing: { key, text, formId?, officeId? }. "key" names the line in
  // progress.next; formId / officeId are what the advice points at, so a caller can simply do what it says.
  nextStepInfo() {
    const s = this.state;
    const lines = (this.data.progress && this.data.progress.next) || {};
    const say = (key, vars = {}, extra = {}) => ({ key, text: interpolate(lines[key] || '', vars), ...extra });
    if (s.gazette) return say('gazette');
    if (s.draft) return say('desk');
    if (s.openLetterId) return say('letter');
    if (s.materialsUnlocked) return say(s.activeTab === 'materials' ? 'home' : 'materials');
    if (s.queue) return say('queue', { ticket: s.queue.ticket, serving: s.queue.serving });
    if (s.dialogue) {
      const office = this.data.offices[s.dialogue.officeId];
      const n = s.dialogue.choices.length;
      return say(n === 1 ? 'answerOne' : 'answer', { clerk: office ? office.clerk.split(' ')[0] : '', n }, { officeId: s.dialogue.officeId });
    }
    const check = this.canSubmitSelected();
    const row = this.getRow(s.selectedFormId);
    const form = row ? row.formId : '';
    if (check.ok) return say('file', { form, fee: formatMoney(check.def ? check.def.fee : 0) }, { formId: form, officeId: s.selectedOfficeId });
    if (check.wrongOffice) return say('go', { form, office: this.officeRef(check.wrongOffice.id).officeName }, { formId: form, officeId: check.wrongOffice.id });
    const office = this.data.offices[s.selectedOfficeId];
    if (!office && this.isActionableRow(row)) {
      return say('go', { form, office: this.officeRef(row.office).officeName }, { formId: form, officeId: row.office });
    }
    if (check.closed && office) {
      const vars = { office: capitalizeFirst(this.officeRef(office.id).office), opens: formatClock(office.hours.open) };
      const extra = { formId: form, officeId: office.id };
      if (check.kicked) return say('kicked', vars, extra);
      return say(s.minute < office.hours.open ? 'opensLater' : 'closedToday', vars, extra);
    }
    const next = this.nextActionableFormId();
    return next ? say('pickRow', { form: next }, { formId: next }) : say('nothing');
  }

  // ---------- The town clock: one real-time clock that never stops and that every office reads ----------

  onClock(fn) {
    this.clockListeners.add(fn);
    return () => this.clockListeners.delete(fn);
  }

  emitClock() {
    for (const fn of this.clockListeners) fn(this.state, this);
  }

  // The working day runs from the first office opening to the last office closing. The rest is night.
  getDayBounds() {
    if (!this.dayBounds) {
      const hours = Object.values(this.data.offices).map((o) => o.hours);
      const m = this.data.meta;
      this.dayBounds = {
        firstOpen: hours.length ? Math.min(...hours.map((h) => h.open)) : m.dayStartMinute,
        lastClose: hours.length ? Math.max(...hours.map((h) => h.close)) : m.dayEndMinute,
      };
    }
    return this.dayBounds;
  }

  isNight(minute = this.state.minute) {
    const { firstOpen, lastClose } = this.getDayBounds();
    return minute >= lastClose || minute < firstOpen;
  }

  // Game minutes that pass per real second right now. Night is compressed into data.clock.nightRealSeconds.
  getClockRate() {
    const cfg = this.data.clock || {};
    if (!this.isNight()) return Math.max(0.001, Number(cfg.dayMinutesPerRealSecond) || 1);
    const { firstOpen, lastClose } = this.getDayBounds();
    return (firstOpen + 1440 - lastClose) / Math.max(1, Number(cfg.nightRealSeconds) || 40);
  }

  // Real seconds in one whole day and night, for anything that wants to think in days.
  getCycleSeconds() {
    const cfg = this.data.clock || {};
    const { firstOpen, lastClose } = this.getDayBounds();
    return (lastClose - firstOpen) / Math.max(0.001, Number(cfg.dayMinutesPerRealSecond) || 1) + Math.max(1, Number(cfg.nightRealSeconds) || 40);
  }

  // Moves the clock forward by game minutes. The day number turns over at midnight, and the morning ledger
  // posts when the clock reaches meta.dayStartMinute. Returns whatever was posted on the way.
  passMinutes(minutes) {
    const s = this.state;
    const morning = this.data.meta.dayStartMinute;
    const posted = [];
    let left = Math.max(0, Number(minutes) || 0);
    while (left > 0) {
      const next = s.minute < morning ? morning : 1440;
      const span = next - s.minute;
      // (A hair's breadth short of the mark counts as reaching it, so rounding can never skip a morning.)
      if (left < span - 1e-7) {
        s.minute += left;
        break;
      }
      left -= span;
      if (next === 1440) {
        s.minute = 0;
        s.day += 1;
        if (morning <= 0) posted.push(...this.postMorningLedger());
      } else {
        s.minute = morning;
        posted.push(...this.postMorningLedger());
      }
    }
    return posted;
  }

  // What a person could see change without touching anything: the day, and which windows are open.
  clockSignature() {
    const s = this.state;
    return `${s.day}|${Object.keys(this.data.offices).map((id) => (this.isOfficeOpen(id) ? 1 : 0)).join('')}`;
  }

  // After the clock has moved by itself: a window opening or closing, a new day, or a ledger posting redraws
  // the whole screen; an ordinary tick only moves the clock.
  afterClockMoved(before, posted = [], redraw = false) {
    const s = this.state;
    if (before.signature !== this.clockSignature() || posted.length || redraw) {
      if (!s.queue && !s.dialogue && this.data.offices[s.selectedOfficeId]) {
        const flipped = before.selectedOpen !== this.isOfficeOpen(s.selectedOfficeId);
        const ledger = posted.length ? [`Day ${s.day}`, this.taxOutcome(posted)].filter(Boolean).join(' · ') : null;
        if (flipped) {
          // The shade he is standing at has just come down, or gone up.
          const msg = this.officeMessage(s.selectedOfficeId);
          s.lastMessage = { ...msg, outcome: msg.outcome || ledger };
        } else if (ledger && s.lastMessage) {
          s.lastMessage = { ...s.lastMessage, outcome: ledger };
        }
      }
      this.emit();
    }
    this.emitClock();
  }

  clockSnapshot() {
    return { signature: this.clockSignature(), selectedOpen: this.isOfficeOpen(this.state.selectedOfficeId) };
  }

  // Real time drives the clock. Call with the real seconds that have passed: the page does this every
  // animation frame, and tests call it directly. It never stops for a conversation, a queue or a closed window.
  tick(realSeconds) {
    let remaining = Math.max(0, Number(realSeconds) || 0);
    if (!remaining) return;
    const s = this.state;
    const before = this.clockSnapshot();
    const { firstOpen, lastClose } = this.getDayBounds();
    const posted = [];
    while (remaining > 1e-9) {
      // Run at one rate as far as the next change of rate (nightfall, or the first window opening).
      const rate = this.getClockRate();
      const boundary = this.isNight() ? firstOpen : lastClose;
      const toBoundary = (((boundary - s.minute) % 1440) + 1440) % 1440 || 1440;
      const reaches = remaining * rate >= toBoundary;
      posted.push(...this.passMinutes(reaches ? toBoundary : remaining * rate));
      if (reaches) s.minute = boundary % 1440;
      remaining -= reaches ? toBoundary / rate : remaining;
    }
    const barMoved = this.drainPoison(Math.max(0, Number(realSeconds) || 0));
    this.afterClockMoved(before, posted, barMoved);
  }

  // What filing a form costs on the clock: the wait in line, scaled by data.clock.visitWaitScale.
  getVisitWaitMinutes(office) {
    const scale = Number((this.data.clock || {}).visitWaitScale);
    return Math.max(0, (Number(office.minutesPerVisit) || 0) * (Number.isFinite(scale) ? scale : 1));
  }

  // The wait for one filing: the ordinary wait in line, or, for the few scripted rejections that keep him in
  // line until a set time of day, however long it is until then.
  plannedWaitMinutes(office, step) {
    const base = this.getVisitWaitMinutes(office);
    const until = step && typeof step.forceClockTo === 'number' ? step.forceClockTo - this.state.minute : 0;
    return Math.max(base, until);
  }

  // Spends whatever part of a filing's wait has not already run while the ticket counter was counting.
  spendVisit(office, step, alreadyWaited = 0) {
    const s = this.state;
    const until = step && typeof step.forceClockTo === 'number' ? step.forceClockTo : null;
    const posted = this.passMinutes(Math.max(0, this.getVisitWaitMinutes(office) - alreadyWaited));
    if (until !== null && until > s.minute) {
      posted.push(...this.passMinutes(until - s.minute));
      s.minute = until;
    }
    // The wait was spent in slices while the ticket counter counted; tidy the sum so 10:00 reads 10:00.
    s.minute = Math.round(s.minute * 1e6) / 1e6;
    return posted;
  }

  clearQueueTimer() {
    if (this.queueTimer !== null) {
      clearTimeout(this.queueTimer);
      this.queueTimer = null;
    }
  }

  getStage() {
    const stages = this.data.frustrationStages;
    let active = stages[0];
    for (const s of stages) {
      if (this.state.rejections >= s.minRejections) active = s;
    }
    return active;
  }

  getRow(formId) {
    return this.state.rows.find((r) => r.formId === formId) || null;
  }

  addFormRow(formId) {
    const def = this.data.forms[formId];
    if (!def || this.getRow(formId)) return false;
    this.state.rows.push({
      formId: def.id,
      name: def.name,
      office: def.office,
      status: 'PENDING',
      attempts: 0,
      feePaid: 0,
      note: def.initialNote || '',
      whoDecided: '',
      lastReasonId: null,
      voided: false,
      accidentalApproved: false,
      isCitation: false,
    });
    return true;
  }

  isKickedOutToday(officeId) {
    return this.state.kickedOutOffices[officeId] === this.state.day;
  }

  isOfficeOpen(officeId) {
    const o = this.data.offices[officeId];
    if (!o) return false;
    if (this.isKickedOutToday(officeId)) return false;
    return this.state.minute >= o.hours.open && this.state.minute < o.hours.close;
  }

  selectForm(formId) {
    if (this.state.queue) return;
    const row = this.getRow(formId);
    if (!row) return;
    this.state.dialogue = null;
    this.state.selectedFormId = formId;
    this.state.activeTab = 'forms';
    this.state.openLetterId = null;
    this.state.draft = null;
    this.emit();
  }

  selectOffice(officeId) {
    if (this.state.queue) return;
    const office = this.data.offices[officeId];
    if (!office) return;
    this.state.dialogue = null;
    this.state.selectedOfficeId = officeId;
    this.state.lastMessage = this.officeMessage(officeId);
    this.emit();
  }

  // What the window says when he is simply standing at it: a greeting, or the shade.
  officeMessage(officeId) {
    const office = this.data.offices[officeId];
    const kicked = this.isKickedOutToday(officeId);
    const open = this.isOfficeOpen(officeId);
    const anger = this.getClerkAngerLevel(officeId);
    const citedHere = (this.state.officeCitations[officeId] || 0) > 0;
    const greetingPool = citedHere && Array.isArray(office.citedGreetings) && office.citedGreetings.length
      ? office.citedGreetings
      : (Array.isArray(office.angerGreetings) ? office.angerGreetings : null);
    const angerLine = anger > 0 && greetingPool
      ? greetingPool[Math.min(Math.max(1, anger), greetingPool.length) - 1]
      : null;
    const text = kicked
      ? (this.data.decorumCitation?.kickedOutLine || office.closedLine)
      : open
        ? (angerLine || office.greeting)
        : office.closedLine;
    return {
      officeId,
      clerk: office.clerk,
      clerkTitle: office.clerkTitle,
      text,
      kind: open ? 'greeting' : 'closed',
      outcome: kicked ? (this.data.decorumCitation?.closedBanner || 'KICKED OUT FOR THE DAY') : null,
    };
  }

  talkToClerk(officeId) {
    if (this.state.queue) return false;
    const office = this.data.offices[officeId || this.state.selectedOfficeId];
    if (!office || !this.isOfficeOpen(office.id)) return false;
    const treeKey = `office_${office.id}`;
    const defaultFormId = (this.data.meta.initialForms && this.data.meta.initialForms[0]) || '';
    this.recordVisit(office.id);
    this.openDialogue(treeKey, office, this.state.selectedFormId || defaultFormId, [], 'walk_in');
    const dlg = this.state.dialogue;
    const root = dlg && dlg.tree.root;
    // The clerk's opening line knows whether this is a first visit or whether another window just sent Harvey over.
    const openingSrc = root ? (this.pickText(root.openings, this.dialogueContext(dlg)) || root.opening) : null;
    const opening = openingSrc ? interpolate(openingSrc, dlg.vars) : office.greeting;
    this.state.lastTalkedOfficeId = office.id;
    this.state.lastMessage = {
      officeId: office.id,
      clerk: office.clerk,
      clerkTitle: office.clerkTitle,
      text: opening,
      kind: 'greeting',
      outcome: `Speaking with ${office.clerk} (${office.shortName})`,
    };
    this.emit();
    return true;
  }

  setTab(tab) {
    if (tab === 'materials' && !this.state.materialsUnlocked) return;
    if (tab === 'mail' && !this.data.mail) return;
    if (tab !== 'mail') {
      this.state.openLetterId = null;
      this.state.draft = null;
    }
    this.state.activeTab = tab;
    this.emit();
  }

  // The skip: jump the clock straight to this office's next opening (later today, or tomorrow morning).
  // Left alone, the clock gets there by itself.
  waitUntilOpen(officeId) {
    if (this.state.queue || this.state.dialogue) return;
    const office = this.data.offices[officeId || this.state.selectedOfficeId];
    if (!office || this.isOfficeOpen(office.id)) return;
    const s = this.state;
    const untilOpen = (((office.hours.open - s.minute) % 1440) + 1440) % 1440 || 1440;
    const charged = this.passMinutes(untilOpen);
    s.minute = office.hours.open;
    s.lastMessage = {
      ...this.officeMessage(office.id),
      outcome: [`Advanced to Day ${s.day} · ${formatClock(s.minute)}`, this.taxOutcome(charged)]
        .filter(Boolean)
        .join(' · '),
    };
    this.emit();
    this.emitClock();
  }

  canSubmitSelected() {
    if (this.state.queue) return { ok: false, reason: 'In queue...' };
    if (this.state.dialogue) return { ok: false, reason: 'Respond to the clerk first.' };
    const row = this.getRow(this.state.selectedFormId);
    if (!row) return { ok: false, reason: 'Select a form row first.' };
    if (row.isLiving) {
      return { ok: false, reason: (this.data.livingExpenses && this.data.livingExpenses.selectedReason) || 'Already paid. Select a permit form.' };
    }
    if (row.isMail) {
      return { ok: false, reason: (this.data.mail && this.data.mail.selectedReason) || 'Collected by mail. Select a permit form.' };
    }
    if (row.isCitation) return { ok: false, reason: 'Decorum citation already paid. Select a permit form.' };
    if (row.isTax) return { ok: false, reason: 'Municipal assessment already paid. Select a permit form.' };
    if (row.voided) return { ok: false, reason: 'This form is VOIDED. Select another row.' };
    if (row.accidentalApproved) return { ok: false, reason: 'Already approved by mistake. Select another row.' };
    const office = this.data.offices[this.state.selectedOfficeId];
    if (!office) return { ok: false, reason: 'Select an office on the map.' };
    if (row.office !== office.id) {
      const target = this.data.offices[row.office];
      return { ok: false, wrongOffice: target, reason: `Submit ${row.formId} at ${target.shortName}.` };
    }
    if (this.isKickedOutToday(office.id)) {
      return { ok: false, closed: true, kicked: true, reason: `Kicked out of ${office.shortName} until tomorrow.` };
    }
    if (!this.isOfficeOpen(office.id)) {
      return { ok: false, closed: true, reason: `${office.shortName} is closed (${office.hours.label}).` };
    }
    return { ok: true, row, office, def: this.data.forms[row.formId] };
  }

  isActionableRow(r) {
    return Boolean(r) && !r.voided && !r.accidentalApproved && !r.isCitation && !r.isTax;
  }

  nextActionableFormId(preferIds = []) {
    for (const id of preferIds) {
      const r = this.getRow(id);
      if (this.isActionableRow(r)) return r.formId;
    }
    const pending = this.state.rows.find((r) => this.isActionableRow(r) && r.attempts === 0);
    if (pending) return pending.formId;
    const any = this.state.rows.find((r) => this.isActionableRow(r));
    return any ? any.formId : null;
  }

  // Crisscross referrals: each clerk walks through their own `referralSequence` (data), so the same
  // window sends you somewhere different on each visit, each for a perfectly reasonable cross-purpose.
  // Entries tagged with `reasons` take priority when that rejection reason is the one being discussed.
  pickReferral(currentOfficeId, addedForms = [], reasonId = null) {
    const current = this.data.offices[currentOfficeId];
    const seq = (current && Array.isArray(current.referralSequence) ? current.referralSequence : [])
      .filter((e) => e && this.data.offices[e.office]);
    if (seq.length) {
      const tagged = reasonId ? seq.filter((e) => Array.isArray(e.reasons) && e.reasons.includes(reasonId)) : [];
      const general = seq.filter((e) => !Array.isArray(e.reasons) || !e.reasons.length);
      const pool = tagged.length ? tagged : (general.length ? general : seq);
      const cursor = this.state.referralCursor[currentOfficeId] || 0;
      this.state.referralCursor[currentOfficeId] = cursor + 1;
      const entry = pool[cursor % pool.length];
      return { office: this.data.offices[entry.office], entry, stated: tagged.length > 0 };
    }
    return { office: this.pickReferralOffice(currentOfficeId, addedForms), entry: null, stated: false };
  }

  pickReferralOffice(currentOfficeId, addedForms = []) {
    for (const fid of addedForms) {
      const f = this.data.forms[fid];
      if (f && f.office !== currentOfficeId && this.data.offices[f.office]) {
        return this.data.offices[f.office];
      }
    }
    const current = this.data.offices[currentOfficeId];
    if (current && current.referralOffice && this.data.offices[current.referralOffice]) {
      return this.data.offices[current.referralOffice];
    }
    const other = Object.values(this.data.offices).find((o) => o.id !== currentOfficeId);
    return other || current;
  }

  hashString(str) {
    let h = 0;
    for (let i = 0; i < str.length; i++) {
      h = ((h << 5) - h + str.charCodeAt(i)) | 0;
    }
    return Math.abs(h);
  }

  // ---------- Dialogue: patience tiers, the polite funnel, continuity, and used lines ----------

  // A node is the tree's "root", a "bottleneck" (every way out ends the conversation), or a "route" between them.
  nodeKind(tree, nodeId) {
    const node = (tree && tree[nodeId]) || {};
    if (node.kind) return node.kind;
    if (nodeId === 'root') return 'root';
    const leadsOn = (node.choices || []).some((c) => c.next && tree[c.next]);
    return leadsOn ? 'route' : 'bottleneck';
  }

  dialogueContext(dlg) {
    return {
      ...this.stateContext(dlg.officeId),
      ...dlg.flags,
      rage: this.isRageUnlocked(dlg.officeId),
    };
  }

  // First variant whose conditions pass. Accepts a plain string, or [{ when, tier, untilTier, text }, ...].
  pickText(source, ctx) {
    if (!source) return '';
    if (typeof source === 'string') return source;
    const hit = source.find((v) => this.variantEligible(v, ctx));
    return hit ? hit.text || '' : '';
  }

  minTierOf(choice) {
    const floors = (this.data.patience && this.data.patience.toneMinTier) || {};
    return Math.max(choice.tier || 0, floors[choice.tone || 'polite'] || 0);
  }

  variantEligible(v, ctx) {
    if (v.tier !== undefined && ctx.tier < v.tier) return false;
    if (v.untilTier !== undefined && ctx.tier > v.untilTier) return false;
    return this.checkWhen(v.when, ctx);
  }

  // Would Harvey say this line right now? Patience tier, tone floor, rage lock, and continuity all have to agree.
  choiceEligible(c, ctx) {
    if (ctx.tier < this.minTierOf(c)) return false;
    if (c.untilTier !== undefined && ctx.tier > c.untilTier) return false;
    if (c.tone === 'curse' && !ctx.rage) return false;
    return this.checkWhen(c.when, ctx);
  }

  // The polite funnel: each patience tier caps how many lines a root / route / bottleneck may offer, so early
  // conversations narrow down to a single compliance line. Lines marked "keep" in data win a place first, then
  // newly unlocked and state-specific lines; one civil way out is always kept, and the Ord. 4-F line rides on
  // top of the cap.
  applyFunnel(eligible, kind, patience) {
    const cfg = this.data.patience || {};
    const civilTones = cfg.civilTones || ['comply', 'polite'];
    const isCivil = (e) => civilTones.includes(e.c.tone || 'polite');
    const cap = (patience.maxChoices && patience.maxChoices[kind] !== undefined) ? patience.maxChoices[kind] : Infinity;
    const curses = eligible.filter((e) => e.c.tone === 'curse').slice(0, cfg.maxCurseChoices === undefined ? 1 : cfg.maxCurseChoices);
    let normal = eligible.filter((e) => e.c.tone !== 'curse');
    if (normal.length > cap) {
      const ranked = normal.map((e, order) => ({
        e,
        order,
        score: (e.c.keep ? 1000 : 0) + this.minTierOf(e.c) * 2 + (e.c.when ? 1 : 0),
      }));
      ranked.sort((a, b) => b.score - a.score || a.order - b.order);
      const keep = ranked.slice(0, Math.max(1, cap));
      if (!keep.some((k) => isCivil(k.e))) {
        const civil = ranked.find((k) => isCivil(k.e));
        if (civil) keep[keep.length - 1] = civil;
      }
      keep.sort((a, b) => a.order - b.order);
      normal = keep.map((k) => k.e);
    }
    return normal.concat(curses);
  }

  materializeNode(dlg, nodeId) {
    const node = dlg.tree[nodeId] || {};
    const kind = this.nodeKind(dlg.tree, nodeId);
    const ctx = this.dialogueContext(dlg);
    const defaults = (this.data.dialogueDefaults || {})[kind];

    // Lines every node of this kind shares (the dutiful ways out of a bottleneck) keep one running record
    // across all trees, so the compliance line Harvey used last time is replaced wherever he is.
    const entries = [];
    if (defaults && Array.isArray(defaults.choices) && node.shared !== false) {
      defaults.choices.forEach((c, i) => entries.push({ c, slotKey: `shared|${kind}|${c.id || i}` }));
    }
    (node.choices || []).forEach((c, i) => entries.push({ c, slotKey: `${dlg.scope}|${nodeId}|${c.id || i}` }));

    // A line marked "once" (an apology, say) is never offered again after Harvey has said it.
    const spent = (e) => Boolean(e.c.once) && (this.state.choicePickCount[e.slotKey] || 0) > 0;
    let shown = this.applyFunnel(entries.filter((e) => !spent(e) && this.choiceEligible(e.c, ctx)), kind, this.getPatience());
    if (!shown.length) {
      const exit = (this.data.dialogueDefaults || {}).emergencyExit;
      if (exit) shown = [{ c: exit, slotKey: `shared|${kind}|exit` }];
    }

    const fill = (str) => this.maskUnmetNames(interpolate(str || '', dlg.vars), dlg.officeId);
    // Lines that are still fresh keep their place; replacements for used lines must not collide with them.
    const taken = new Set();
    for (const e of shown) {
      const said = this.state.choiceUsedLabels[e.slotKey] || [];
      if (!said.includes(e.c.label)) taken.add(fill(e.c.label));
    }
    return shown.map((e) => this.resolveSlot(e, ctx, dlg, fill, taken));
  }

  // One response slot. A line Harvey has already used is quietly replaced by the next line he would say at his
  // current patience tier: the slot's own alternates first, then the shared pool for its tone. The swap happens
  // behind the scenes; the panel only ever shows the clean current line (retiredLabel is bookkeeping, never drawn).
  resolveSlot({ c, slotKey }, ctx, dlg, fill, taken) {
    const s = this.state;
    const picked = s.choicePickCount[slotKey] || 0;
    const saidBefore = s.choiceUsedLabels[slotKey] || [];
    const lastSaid = s.choiceLastLabel[slotKey] || null;
    const asVariant = (v) => ({
      label: v.label || c.label,
      reply: v.reply ?? c.reply ?? '',
      note: v.note ?? c.note ?? '',
      whoDecided: v.whoDecided ?? c.whoDecided ?? '',
      outcome: v.outcome ?? c.outcome ?? '',
    });

    let active = asVariant(c);
    if (saidBefore.includes(c.label)) {
      const alts = (Array.isArray(c.alt) ? c.alt : []).filter((v) => this.variantEligible(v, ctx));
      const pool = ((this.data.repeatDialogueFallbacks || {})[c.tone || 'polite'] || []).filter((v) => this.variantEligible(v, ctx));
      const offset = pool.length ? this.hashString(slotKey) % pool.length : 0;
      const candidates = [...alts, ...pool.slice(offset), ...pool.slice(0, offset), c].map(asVariant);
      const free = (v) => !taken.has(fill(v.label));
      let next = candidates.find((v) => free(v) && !saidBefore.includes(v.label));
      if (!next) {
        // Everything for this slot has been said at least once: cycle, but never hand back the line just used.
        const start = picked % candidates.length;
        for (let i = 0; i < candidates.length && !next; i++) {
          const v = candidates[(start + i) % candidates.length];
          if (free(v) && fill(v.label) !== lastSaid) next = v;
        }
      }
      active = next || candidates.find(free) || active;
    }

    const label = fill(active.label);
    taken.add(label);
    return {
      ...c,
      slotKey,
      rawLabel: active.label,
      tier: this.minTierOf(c),
      timesPicked: picked,
      retiredLabel: picked > 0 && lastSaid && lastSaid !== label ? lastSaid : null,
      label,
      reply: fill(active.reply),
      note: fill(active.note),
      whoDecided: interpolate(active.whoDecided, dlg.vars),
      outcome: fill(active.outcome),
    };
  }

  // Remember who sent Harvey where, and for what, so the next window he stands at can know about it.
  noteReferral(dlg) {
    if (!dlg || dlg.referralNoted) return;
    dlg.referralNoted = true;
    const from = dlg.officeId;
    const to = dlg.vars.refOfficeId;
    if (!to || to === from) return;
    const s = this.state;
    s.referralSeq += 1;
    const record = { from, to, purpose: dlg.vars.refPurpose, seq: s.referralSeq, day: s.day };
    if (s.referralPairs[`${to}>${from}`]) s.loopsClosed += 1;
    s.referralsTo[to] = record;
    s.referralPairs[`${from}>${to}`] = record;
    s.lastReferral = record;
  }

  openDialogue(treeKey, office, formId, addedForms = [], reasonId = treeKey, opts = {}) {
    const trees = this.data.dialogueTrees;
    if (!trees) return;
    const resolvedKey = trees[treeKey] ? treeKey : 'default';
    const tree = trees[resolvedKey];
    if (!tree || !tree.root) return;
    const s = this.state;
    const defaults = this.data.dialogueDefaults || {};

    // Where this clerk is about to send Harvey. A forced referral (data) wins over the clerk's own sequence.
    const forced = opts.referral && this.data.offices[opts.referral.office] ? opts.referral : null;
    const picked = forced
      ? { office: this.data.offices[forced.office], entry: forced, stated: false }
      : this.pickReferral(office.id, addedForms, reasonId);
    const refOffice = picked.office;
    const refEntry = picked.entry;
    const ref = this.officeRef(refOffice.id);

    // Continuity: who (if anyone) sent Harvey to this window, and has the next office already sent him here?
    const sent = s.referralsTo[office.id];
    const sentHere = Boolean(sent && sent.from !== office.id && this.data.offices[sent.from]);
    const back = s.referralPairs[`${refOffice.id}>${office.id}`];
    const loopBack = Boolean(back) && refOffice.id !== office.id;
    // Has this same clerk already sent him to that same office before today's conversation?
    const refRepeat = Boolean(s.referralPairs[`${office.id}>${refOffice.id}`]);
    const sender = sentHere ? this.officeRef(sent.from) : null;

    const reason = this.data.rejectionReasons[reasonId] || {};
    const form = this.data.forms[formId];
    const farewells = Array.isArray(office.farewells) ? office.farewells : [];
    const visits = s.officeVisitCount[office.id] || 0;
    const baseVars = {
      clerk: office.clerk.split(' ')[0],
      clerkFull: office.clerk,
      clerkTitle: office.clerkTitle,
      office: office.shortName,
      officeName: office.name,
      pal: office.endearment || defaults.endearment || '',
      refClerk: ref.clerk,
      refClerkFull: ref.clerkFull,
      refOffice: ref.office,
      refOfficeName: ref.officeName,
      refOfficeId: refOffice.id,
      refMet: ref.met,
      refHours: refOffice.hours.label,
      refOpens: formatClock(refOffice.hours.open),
      refCloses: formatClock(refOffice.hours.close),
      sentByClerk: sender ? sender.clerk : '',
      sentByOffice: sender ? sender.office : '',
      sentPurpose: sentHere ? sent.purpose : '',
      loopPurpose: loopBack ? back.purpose : '',
      formId,
      formFee: form ? formatMoney(form.fee) : '',
      fixPlan: reason.fixPlan || defaults.fixPlan || '',
      ruleName: reason.ruleName || defaults.ruleName || '',
      totalPaid: formatMoney(s.totalPaid),
      rejections: s.rejections,
      day: s.day,
    };
    const refPurpose = interpolate((refEntry && refEntry.purpose) || defaults.refPurpose || '', baseVars);
    const vars = {
      ...baseVars,
      refPurpose,
      refWhy: refEntry ? interpolate(refEntry.why || '', baseVars) : '',
      farewell: farewells.length
        ? interpolate(farewells[Math.max(0, visits - 1) % farewells.length], { ...baseVars, refPurpose })
        : '',
    };

    const dlg = {
      treeKey: resolvedKey,
      // The catch-all tree serves many rejection reasons, so each reason keeps its own record of used lines.
      scope: resolvedKey === treeKey ? resolvedKey : `${resolvedKey}:${reasonId}`,
      tree,
      nodeId: 'root',
      officeId: office.id,
      formId,
      reasonId,
      vars,
      flags: {
        reasonId,
        refMet: ref.met,
        refIsHere: refOffice.id === office.id,
        refRepeat,
        sentHere,
        sentHereJust: sentHere && sent.from === s.lastTalkedOfficeId,
        loopBack,
      },
      referralNoted: false,
      choices: [],
    };
    // When the rejection itself is about a missing prerequisite, the clerk has already named the other office.
    if (picked.stated) this.noteReferral(dlg);
    dlg.choices = this.materializeNode(dlg, 'root');
    s.dialogue = dlg;
  }

  chooseDialogue(choiceIndex) {
    const dlg = this.state.dialogue;
    if (!dlg || !dlg.choices[choiceIndex]) return false;
    const choice = dlg.choices[choiceIndex];
    const office = this.data.offices[dlg.officeId];
    const vars = dlg.vars;

    // Remember the chosen line so future visits replace it with a fresh one
    if (choice.slotKey) {
      const s = this.state;
      s.choicePickCount[choice.slotKey] = (s.choicePickCount[choice.slotKey] || 0) + 1;
      s.choiceLastLabel[choice.slotKey] = choice.label;
      const said = s.choiceUsedLabels[choice.slotKey] || (s.choiceUsedLabels[choice.slotKey] = []);
      if (!said.includes(choice.rawLabel)) said.push(choice.rawLabel);
    }

    // Pushing back costs the clerk a little of their smile (data.clerkSmile), and it does not come back.
    this.wearSmile(office.id, choice.tone);

    // Profanity / Decorum Citation & Kicked Out for the Day!
    if (choice.fine || choice.kickOutForDay) {
      const cite = this.data.decorumCitation || { fine: 35, formId: '4-F', formName: 'Municipal Decorum Citation', statusLabel: 'FINED ($35)', kickedOutLine: 'Please leave for the day.' };
      const fine = Number(choice.fine || cite.fine || 35);
      this.state.totalPaid = roundCents(this.state.totalPaid + fine);
      this.state.finesCount += 1;
      this.state.officeCitations[office.id] = (this.state.officeCitations[office.id] || 0) + 1;
      if (choice.countsAsRejection) this.state.rejections += 1;
      if (choice.kickOutForDay) {
        this.state.kickedOutOffices[office.id] = this.state.day;
        this.triggerSfx('blind');
      }
      this.triggerSfx('fine');
      const wasUnlocked = this.state.materialsUnlocked;
      this.checkActOneEnd();
      let ragePosted = [];
      if (wasUnlocked) {
        this.state.postUnlockTurns += 1;
        ragePosted = this.deliverRageMail();
      }

      // Log or update the Decorum Citation row in the spreadsheet so the player sees the fine tally!
      let citeRow = this.getRow(cite.formId);
      if (!citeRow) {
        citeRow = {
          formId: cite.formId,
          name: cite.formName,
          office: office.id,
          status: cite.statusLabel || `FINED (${formatMoney(fine)})`,
          attempts: 1,
          feePaid: fine,
          note: choice.note || `Cursed at ${office.clerk.split(' ')[0]}. Kicked out for the day.`,
          whoDecided: choice.whoDecided || cite.ordinance || 'Ord. 4-F',
          lastReasonId: 'decorum_fine',
          voided: false,
          accidentalApproved: false,
          isCitation: true,
        };
        this.state.rows.push(citeRow);
      } else {
        citeRow.attempts += 1;
        citeRow.office = office.id;
        citeRow.feePaid += fine;
        citeRow.status = `FINED ×${citeRow.attempts}`;
        citeRow.note = choice.note || citeRow.note;
        citeRow.whoDecided = choice.whoDecided || cite.ordinance || 'Ord. 4-F';
      }

      const taxed = choice.kickOutForDay ? this.applyMunicipalTaxes('kickOut') : [];
      this.state.dialogue = null;
      this.state.lastMessage = {
        officeId: office.id,
        clerk: office.clerk,
        clerkTitle: office.clerkTitle,
        text: cite.kickedOutLine,
        kind: 'fined',
        outcome: [
          `DECORUM CITATION (${cite.ordinance}): +${formatMoney(fine)} · KICKED OUT OF ${office.shortName.toUpperCase()} FOR DAY ${this.state.day}`,
          this.taxOutcome([...taxed, ...ragePosted]),
        ].filter(Boolean).join(' · '),
      };
      this.emit();
      return true;
    }

    // Branch to next conversational node (multi-step routes -> bottleneck)
    if (choice.next && dlg.tree[choice.next]) {
      const nextNode = dlg.tree[choice.next];
      dlg.nodeId = choice.next;
      // Reaching the bottleneck is the moment the clerk actually says "you'll need to see the other office".
      if (this.nodeKind(dlg.tree, choice.next) === 'bottleneck') this.noteReferral(dlg);
      const lead = interpolate(this.pickText(nextNode.lead, this.dialogueContext(dlg)), vars);
      const combinedReply = [choice.reply, lead].filter(Boolean).join(' ');
      dlg.choices = this.materializeNode(dlg, choice.next);
      this.state.lastMessage = {
        ...this.state.lastMessage,
        text: combinedReply || this.state.lastMessage.text,
      };
      this.emit();
      return true;
    }

    // Terminal closing line: Harvey agrees, and the outcome strip notes where he has just been sent.
    this.state.dialogue = null;
    const sentOn = dlg.referralNoted && !dlg.flags.refIsHere
      ? interpolate((this.data.dialogueDefaults || {}).referralOutcome || '', vars)
      : '';
    const outcome = [choice.outcome || this.state.lastMessage.outcome, sentOn].filter(Boolean).join(' · ');
    if (choice.reply || outcome) {
      this.state.lastMessage = {
        ...this.state.lastMessage,
        text: choice.reply || this.state.lastMessage.text,
        outcome: outcome || this.state.lastMessage.outcome,
      };
    }
    this.emit();
    return true;
  }

  submitSelected() {
    const check = this.canSubmitSelected();
    if (!check.ok) {
      if (check.wrongOffice) {
        const office = this.data.offices[this.state.selectedOfficeId];
        this.state.lastMessage = {
          officeId: office.id,
          clerk: office.clerk,
          clerkTitle: office.clerkTitle,
          text: `Oh, Form ${this.state.selectedFormId} actually belongs across the street at ${check.wrongOffice.name}. Lovely folks over there!`,
          kind: 'greeting',
          outcome: `Wrong window — go to ${check.wrongOffice.shortName}`,
        };
        this.emit();
      }
      return false;
    }

    const { row, office } = check;
    const stage = this.getStage();
    const stepsAhead = Math.max(1, office.queueBase - stage.stage);
    const servingStart = this.state.ticketCounter;
    const ticket = servingStart + stepsAhead;
    this.state.ticketCounter = ticket + 1;
    // The wait in line runs on the town clock in plain view, a share of it each time the counter moves.
    const waitPerCall = this.plannedWaitMinutes(office, this.peekStep(row)) / (stepsAhead + 1);

    this.state.queue = {
      officeId: office.id,
      formId: row.formId,
      serving: servingStart,
      ticket,
      waited: 0,
    };
    this.state.lastMessage = {
      officeId: office.id,
      clerk: office.clerk,
      clerkTitle: office.clerkTitle,
      text: `Please take a number and have a seat! You're ticket #${ticket}—we're serving #${servingStart} now.`,
      kind: 'queue',
      outcome: `Waiting in queue at ${office.shortName}...`,
    };
    this.emit();

    const tick = () => {
      if (!this.state.queue) return;
      this.passMinutes(waitPerCall);
      this.state.queue.waited += waitPerCall;
      if (this.state.queue.serving < this.state.queue.ticket) {
        this.state.queue.serving += 1;
        this.emit();
        this.emitClock();
        this.queueTimer = setTimeout(tick, stage.queueTickMs);
      } else {
        const queued = this.state.queue;
        this.state.queue = null;
        this.queueTimer = null;
        this.resolveSubmission(queued.formId, queued.officeId, queued.waited);
        this.emitClock();
      }
    };

    this.queueTimer = setTimeout(tick, stage.queueTickMs);
    return true;
  }

  // Act 1 ends quietly: at the rejection threshold, or the moment every office in town has shown him out on
  // the same day, or (once the patience bar is on screen) when clicking at nothing has emptied it. Offices are
  // counted from data. The Materials tab appears; nothing announces it but the tab.
  checkActOneEnd() {
    const s = this.state;
    if (s.materialsUnlocked) return false;
    const officeIds = Object.keys(this.data.offices);
    let cause = null;
    if (s.rejections >= this.data.meta.endThreshold) cause = 'threshold';
    else if (officeIds.length && officeIds.every((id) => this.isKickedOutToday(id))) cause = 'lockout';
    else if (this.isPatienceBarShown() && this.getPatienceBar().value <= 0) cause = 'patience';
    if (!cause) return false;
    s.materialsUnlocked = true;
    s.endCause = cause;
    this.triggerSfx('materials');
    return true;
  }

  // Will the next filing of this row be the once-per-run accidental approval?
  willApproveByAccident(row) {
    const acc = this.data.accidentalApproval;
    return Boolean(acc)
      && !this.state.accidentalApprovalFired
      && this.state.rejections >= acc.triggerAtRejection
      && !new Set(acc.voidsForms || []).has(row.formId);
  }

  // The rejection this row gets on its next filing (null when the accidental approval is due instead).
  peekStep(row) {
    const def = this.data.forms[row.formId];
    if (!def || this.willApproveByAccident(row)) return null;
    const sequence = def.sequence || [];
    if (row.attempts < sequence.length) return sequence[row.attempts];
    const loop = def.loopRejections && def.loopRejections.length
      ? def.loopRejections
      : Object.keys(this.data.rejectionReasons);
    return { reason: loop[(row.attempts - sequence.length) % loop.length] };
  }

  // waitedMinutes: how much of the wait in line already ran on the clock while the ticket counter counted.
  resolveSubmission(formId, officeId, waitedMinutes = 0) {
    const row = this.getRow(formId);
    const def = this.data.forms[formId];
    const office = this.data.offices[officeId];
    if (!row || !def || !office) return;

    if (this.willApproveByAccident(row)) {
      this.applyAccidentalApproval(row, def, office, this.data.accidentalApproval, waitedMinutes);
      return;
    }

    const step = this.peekStep(row);
    const reason = this.data.rejectionReasons[step.reason];
    const fee = step.fee !== undefined ? step.fee : def.fee;

    this.recordVisit(office.id);
    const taxed = this.spendVisit(office, step, waitedMinutes);
    this.triggerSfx('stamp');

    row.attempts += 1;
    row.status = 'REJECTED';
    row.feePaid = roundCents(row.feePaid + fee);
    row.lastReasonId = step.reason;
    this.state.totalPaid = roundCents(this.state.totalPaid + fee);
    this.state.rejections += 1;

    const stage = this.getStage();
    const noteStages = reason.notesByStage || [reason.label];
    const stageIdx = Math.min(stage.stage, noteStages.length - 1);
    row.note = step.note || noteStages[stageIdx];
    row.whoDecided = step.whoDecided || reason.whoDecided || 'Municipal binder';

    const addedForms = [];
    for (const fid of step.addForms || []) {
      if (this.addFormRow(fid)) addedForms.push(fid);
    }

    let stampNote = null;
    if (step.grantStamp && this.data.stamps[step.grantStamp]) {
      this.state.stampsHeld.add(step.grantStamp);
      stampNote = `Stamp received: ${this.data.stamps[step.grantStamp].code}`;
    }
    if (step.expireStamps) {
      for (const sid of step.expireStamps) {
        if (this.state.stampsHeld.delete(sid)) {
          stampNote = `Stamp expired: ${this.data.stamps[sid]?.code || sid}`;
        }
      }
    }

    const wasUnlocked = this.state.materialsUnlocked;
    // Quiet Act 1 end: the Materials tab simply appears (one soft chime, a green blink on the tab itself).
    this.checkActOneEnd();
    let ragePosted = [];
    if (wasUnlocked) {
      this.state.postUnlockTurns += 1;
      ragePosted = this.deliverRageMail();
    }

    const outcomeParts = [`REJECTED (${reason.label})`];
    if (fee > 0) outcomeParts.push(`Fee paid: ${formatMoney(fee)}`);
    if (addedForms.length) outcomeParts.push(`Added: ${addedForms.join(', ')}`);
    if (stampNote) outcomeParts.push(stampNote);
    const taxNote = this.taxOutcome([...taxed, ...ragePosted]);
    if (taxNote) outcomeParts.push(taxNote);

    const clerkLine = (office.lines && office.lines[step.reason]) || reason.label;
    this.state.lastMessage = {
      officeId: office.id,
      clerk: office.clerk,
      clerkTitle: office.clerkTitle,
      text: clerkLine,
      kind: 'rejected',
      outcome: outcomeParts.join(' · '),
    };

    // Open the response tree for this rejection (how many lines Harvey gets depends on his patience tier)
    this.openDialogue(step.reason, office, row.formId, addedForms, step.reason);
    this.state.lastTalkedOfficeId = office.id;
    this.emit();
  }

  applyAccidentalApproval(row, def, office, acc, waitedMinutes = 0) {
    this.state.accidentalApprovalFired = true;
    this.recordVisit(office.id);
    const taxed = this.spendVisit(office, null, waitedMinutes);
    this.triggerSfx('stamp');

    const fee = def.fee;
    row.attempts += 1;
    row.feePaid = roundCents(row.feePaid + fee);
    this.state.totalPaid = roundCents(this.state.totalPaid + fee);
    row.accidentalApproved = true;
    row.status = acc.approvedStatusLabel || 'APPROVED (MISTAKE)';
    row.note = acc.approvedNote;
    row.whoDecided = acc.whoDecided || office.clerk;

    const voidedIds = [];
    for (const vid of acc.voidsForms || []) {
      if (acc.ensureVoidTargetsAdded) this.addFormRow(vid);
      const targetRow = this.getRow(vid);
      if (targetRow && targetRow.formId !== row.formId) {
        targetRow.voided = true;
        targetRow.status = acc.voidStatusLabel || 'VOIDED';
        targetRow.note = acc.voidNote;
        targetRow.whoDecided = acc.whoDecided || office.clerk;
        voidedIds.push(vid);
      }
    }

    const unlocked = [];
    for (const uid of acc.unlocksForms || []) {
      if (this.addFormRow(uid)) unlocked.push(uid);
    }

    const nextId = this.nextActionableFormId(unlocked);
    if (nextId) this.state.selectedFormId = nextId;

    const parts = [
      `ACCIDENTAL APPROVAL on ${row.formId} (${formatMoney(fee)})`,
      voidedIds.length ? `VOIDED: ${voidedIds.join(', ')}` : null,
      unlocked.length ? `Added: ${unlocked.join(', ')}` : null,
      this.taxOutcome(taxed),
    ].filter(Boolean);

    this.state.lastMessage = {
      officeId: office.id,
      clerk: office.clerk,
      clerkTitle: office.clerkTitle,
      text: acc.clerkLine,
      kind: 'accidental',
      outcome: parts.join(' · '),
    };

    // The reinstatement form has to be filed at its own office (which may be this very window).
    const reinstate = this.data.forms[(acc.unlocksForms || [])[0]];
    const referral = acc.referral && reinstate ? { ...acc.referral, office: reinstate.office } : null;
    this.openDialogue('accidental_approval', office, row.formId, unlocked, 'accidental_approval', { referral });
    this.emit();
  }
}
