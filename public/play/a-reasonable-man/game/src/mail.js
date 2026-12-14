// The mail on the kitchen table: reading a letter, and writing a reasonable reply.
//
// The Mail worksheet tab lists the letters (src/sheet.js draws that table). This draws the two things that lie
// across the left of the screen when he picks one up:
//
//   the letter itself   letterhead, body, fine print, his pencilled note in the margin
//   the writing desk    "WritePro 98": the notice's requirements on one side, the letter taking shape on the
//                       other. Each part of the letter offers a few lines; exactly one of them meets every
//                       requirement. It is a reading puzzle, not a guessing one: the requirements are on screen.
//
// Every word comes from the engine (bureaucracy.json -> mail). Nothing here decides whether a letter was good.

import { formatMoney } from './engine.js';
import { harveyBustCanvas } from './harvey.js';

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function button(className, text, onClick) {
  const b = el('button', className, text);
  b.type = 'button';
  b.addEventListener('click', (e) => {
    e.stopPropagation();
    onClick(e);
  });
  return b;
}

export class MailView {
  constructor(host, engine, hooks = {}) {
    this.host = host;
    this.engine = engine;
    this.hooks = hooks;
    this.root = null;
    this.key = null;
    this.activeSlot = null;
  }

  get isOpen() { return Boolean(this.root); }

  render(state) {
    const cfg = this.engine.data.mail;
    if (!cfg) return;
    const draft = state.draft ? this.engine.getDraft() : null;
    const letter = !draft && state.openLetterId ? this.engine.readLetter(state.openLetterId) : null;
    const key = draft
      ? `desk:${draft.letterId}:${draft.slots.map((s) => (s.picked === null ? '-' : s.picked)).join('')}:${this.activeSlot}`
      : letter ? `letter:${letter.id}:${letter.status}` : null;
    if (key === this.key) return;
    const wasOpen = Boolean(this.root);
    this.key = key;
    if (this.root) this.root.remove();
    this.root = null;
    if (draft) this.root = this.buildDesk(draft, cfg);
    else if (letter) this.root = this.buildLetter(letter, cfg);
    if (this.root) this.host.appendChild(this.root);
    if (wasOpen !== Boolean(this.root)) this.hooks.onChange?.(Boolean(this.root));
    if (!wasOpen && this.root) this.hooks.sfx?.('paper');
  }

  buildLetter(letter, cfg) {
    const root = el('section', 'home-layer letter-layer');
    root.id = 'letter-view';
    root.dataset.letter = letter.id;
    root.setAttribute('aria-label', `Letter from ${letter.from}`);

    const sheet = el('article', `letter-paper${letter.hand ? ' is-hand' : ''}${letter.isReply ? ' is-reply' : ''}`);
    if (letter.letterhead) sheet.appendChild(el('div', 'letter-head', letter.letterhead));
    const meta = el('div', 'letter-meta');
    meta.appendChild(el('span', '', `Day ${letter.day}`));
    meta.appendChild(el('span', 'letter-subject', letter.subject));
    sheet.appendChild(meta);
    const body = el('div', 'letter-body');
    for (const para of letter.body) body.appendChild(el('p', '', para));
    sheet.appendChild(body);
    if (letter.finePrint) sheet.appendChild(el('p', 'letter-fine', letter.finePrint));
    if (letter.amount > 0) sheet.appendChild(el('div', 'letter-stamp', `COLLECTED ${formatMoney(letter.amount)}`));
    if (letter.marginNote) sheet.appendChild(el('div', 'letter-margin', letter.marginNote));
    if (letter.appealed) {
      const done = cfg.status || {};
      sheet.appendChild(el('div', 'letter-filed', letter.appealed.answered ? (done.answered || 'ANSWERED') : (done.mailed || 'REPLY MAILED')));
    }
    root.appendChild(sheet);

    const actions = el('div', 'home-actions');
    actions.appendChild(button('btn-98 letter-back', cfg.backLabel || 'Back', () => this.engine.closeLetter()));
    if (letter.canAppeal) {
      actions.appendChild(button('btn-98 btn-primary letter-write', cfg.writeLabel || 'Write a reply', () => {
        this.activeSlot = null;
        this.engine.beginAppeal(letter.id);
      }));
    }
    root.appendChild(actions);
    return root;
  }

  buildDesk(draft, cfg) {
    const desk = cfg.desk || {};
    const root = el('section', 'home-layer desk-layer');
    root.id = 'letter-desk';
    root.dataset.letter = draft.letterId;
    root.setAttribute('aria-label', 'Writing a reply');

    const firstOpen = draft.slots.find((s) => s.picked === null);
    const active = draft.slots.find((s) => s.id === this.activeSlot) || firstOpen || null;
    this.activeSlot = active ? active.id : null;

    const win = el('div', 'win98-window desk-window');
    const bar = el('div', 'win98-titlebar');
    bar.appendChild(el('span', 'title-text', desk.title || 'WritePro 98'));
    win.appendChild(bar);

    const body = el('div', 'desk-body');

    // Left: the requirements, copied off the notice, and the lines on offer for the part he is working on.
    const side = el('div', 'desk-side');
    const rules = el('div', 'desk-rules');
    rules.appendChild(el('h3', '', desk.rulesHeading || 'A reply must'));
    const list = el('ol', '');
    for (const rule of draft.rules) list.appendChild(el('li', '', rule));
    rules.appendChild(list);
    side.appendChild(rules);
    side.appendChild(el('p', 'desk-hint', desk.pickHint || ''));
    const options = el('div', 'desk-options');
    options.setAttribute('role', 'group');
    if (active) {
      options.setAttribute('aria-label', active.label);
      options.appendChild(el('h3', '', active.label));
      active.options.forEach((text, idx) => {
        const b = button(`phrase-btn${active.picked === idx ? ' is-picked' : ''}`, text, () => {
          const next = draft.slots.find((s) => s.id !== active.id && s.picked === null);
          this.activeSlot = next ? next.id : active.id;
          this.hooks.sfx?.('type');
          this.engine.pickPhrase(active.id, idx);
        });
        b.dataset.slot = active.id;
        b.dataset.option = String(idx);
        options.appendChild(b);
      });
    }
    side.appendChild(options);
    body.appendChild(side);

    // Right: the letter itself, taking shape.
    const paper = el('article', 'letter-paper desk-paper');
    paper.appendChild(el('div', 'desk-to', draft.to));
    for (const slot of draft.slots) {
      const line = button(`desk-line${slot.picked === null ? ' is-empty' : ''}${active && active.id === slot.id ? ' is-active' : ''}`, '', () => {
        this.activeSlot = slot.id;
        this.key = null;
        this.render(this.engine.state);
      });
      line.dataset.slot = slot.id;
      line.appendChild(el('span', 'desk-line-label', slot.label));
      line.appendChild(el('span', 'desk-line-text', slot.picked === null ? '' : slot.options[slot.picked]));
      paper.appendChild(line);
      if (slot.id !== 'signature' && slot === draft.slots.filter((s) => s.id !== 'signature').slice(-1)[0]) {
        paper.appendChild(el('div', 'desk-signoff', draft.signoff));
      }
    }
    if (draft.signature) {
      const sig = el('div', 'desk-signature');
      sig.appendChild(el('span', 'desk-signature-name', draft.signature));
      paper.appendChild(sig);
    }
    try {
      const look = (this.engine.data.protagonist || {}).look;
      const bust = harveyBustCanvas(2, look, 'steady');
      bust.className = 'desk-bust';
      bust.setAttribute('role', 'img');
      bust.setAttribute('aria-label', `${(this.engine.data.protagonist || {}).name || 'The writer'}, writing`);
      paper.appendChild(bust);
    } catch (_) { /* no canvas: the letter does without his picture */ }
    body.appendChild(paper);
    win.appendChild(body);

    const actions = el('div', 'home-actions desk-actions');
    actions.appendChild(button('btn-98 letter-back', cfg.backLabel || 'Back', () => this.engine.closeLetter()));
    actions.appendChild(button('btn-98 desk-clear', desk.clearLabel || 'Start over', () => {
      this.activeSlot = null;
      this.engine.clearDraft();
    }));
    const mail = button('btn-98 btn-primary desk-mail', (desk.mailLabel || 'Mail it ({postage})').replace('{postage}', formatMoney(draft.postage)), () => {
      this.activeSlot = null;
      this.engine.mailAppeal();
    });
    mail.disabled = !draft.complete;
    if (!draft.complete) mail.title = desk.mailBlocked || '';
    actions.appendChild(mail);
    win.appendChild(actions);
    root.appendChild(win);
    return root;
  }
}
