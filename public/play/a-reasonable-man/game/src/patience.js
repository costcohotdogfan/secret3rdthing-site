// The patience bar, the plain progress readout, and the one place that decides whether a click did anything.
//
// The bar is the game's single authorised meter (AGENTS.md, Content rule 3). It stays hidden for the first
// days; after that it sits along the bottom of the screen, flickering with the red glow. The engine owns the
// numbers (bureaucracy.json -> patienceBar): this only draws them, and tells the engine when the player has
// clicked on something that does nothing, which is what poisons it.
//
// What counts as doing something: anything matching LIVE below. Decorative chrome, blank desktop, a greyed-out
// button, the clerk's portrait: none of those do anything, and from the day the bar appears each such click
// costs a little patience at once and a little more that drains away afterwards.

import { drawHarveyBust, HARVEY_BUST_SIZE } from './harvey.js';

// Things a click is for. Kept as selectors so the audit is one list, not a rule scattered through the page.
const LIVE = [
  'button:not(:disabled)',
  'a[href]',
  'input',
  'select',
  'textarea',
  'label',
  '[role="tab"]',
  '[role="button"]',
  'tr.sheet-row',
  'tr.mail-row',
  '.parcel-office',
  '.gazette',
  '.home-layer',
  '#intro-overlay',
  '#tourism-map-overlay',
  '#noir-interstitial',
  '#patience-bar',
  '[data-live]',
].join(', ');

export class PatienceView {
  // els: { app, bar, track, fill, poison, label, note, bust, nextStep, progressCell }
  constructor(els, engine) {
    this.els = els;
    this.engine = engine;
    this.shownMood = null;
    this.shownFruitless = 0;
    this.noteTimer = null;
    const look = (engine.data.protagonist || {}).look;
    this.look = look || null;
    if (els.bust) {
      this.bustScale = 1;
      els.bust.width = HARVEY_BUST_SIZE.w * this.bustScale;
      els.bust.height = HARVEY_BUST_SIZE.h * this.bustScale;
      els.bust.setAttribute('role', 'img');
    }
  }

  // Was that click on something that does anything? `blocked` is true while an opening or a cutscene owns the screen.
  static isLive(target) {
    return Boolean(target && target.closest && target.closest(LIVE));
  }

  // A press on an element's own scrollbar lands outside its client box (the box that excludes the bars).
  static onScrollbar(e) {
    for (let el = e.target; el && el.getBoundingClientRect; el = el.parentElement) {
      const overflows = el.scrollHeight > el.clientHeight || el.scrollWidth > el.clientWidth;
      if (!overflows) continue;
      const box = el.getBoundingClientRect();
      const x = e.clientX - box.left - el.clientLeft;
      const y = e.clientY - box.top - el.clientTop;
      if (x >= 0 && y >= 0 && x <= box.width && y <= box.height && (x > el.clientWidth || y > el.clientHeight)) return true;
    }
    return false;
  }

  // Wire the page: every press that lands on nothing is reported to the engine.
  watch(isBusy = () => false) {
    let lastLive = -Infinity;
    document.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || isBusy()) return;
      if (PatienceView.isLive(e.target)) {
        lastLive = e.timeStamp;
        return;
      }
      if (PatienceView.onScrollbar(e)) return; // dragging a scrollbar is reading, not clicking at nothing
      // The second half of a double-click, or a press on the spot a button has just slid or greyed out
      // from under, still belongs to the click that did something.
      const grace = Number(this.engine.data.patienceBar?.fruitless?.graceMs);
      if (e.timeStamp - lastLive < (Number.isFinite(grace) ? grace : 400)) return;
      this.engine.noteFruitless(this.describe(e.target));
    }, true);
  }

  describe(target) {
    if (!target || !target.closest) return 'nothing';
    if (target.closest('button:disabled')) return 'disabled';
    if (target.closest('.sheet-menubar, .sheet-toolbar, .win98-controls, .win98-titlebar')) return 'chrome';
    if (target.closest('.office-visual')) return 'portrait';
    if (target.closest('.map-container')) return 'map';
    if (target.closest('.sheet-scroll')) return 'cell';
    return 'nothing';
  }

  render(state) {
    const engine = this.engine;
    const els = this.els;
    const bar = engine.getPatienceBar();

    // The numbers and the next step are always on screen; the bar only once its day has come.
    const progress = engine.getProgress();
    if (els.progressCell && els.progressCell.textContent !== progress.cell) els.progressCell.textContent = progress.cell;
    if (els.nextStep) {
      const text = progress.next ? `${progress.label} ${progress.next}`.trim() : '';
      if (els.nextStep.textContent !== text) els.nextStep.textContent = text;
      els.nextStep.classList.toggle('hidden', !text);
    }

    if (!els.bar) return;
    els.bar.classList.toggle('hidden', !bar.visible);
    els.app?.classList.toggle('has-patience', bar.visible);
    if (!bar.visible) return;

    const solid = Math.max(0, bar.pct - bar.poisonPct);
    els.fill.style.width = `${solid.toFixed(2)}%`;
    els.poison.style.left = `${solid.toFixed(2)}%`;
    els.poison.style.width = `${bar.poisonPct.toFixed(2)}%`;
    els.bar.classList.toggle('is-low', bar.low);
    els.bar.classList.toggle('is-draining', bar.draining);
    els.bar.classList.toggle('is-empty', bar.value <= 0);
    els.bar.dataset.zone = bar.zone || 'red';
    els.bar.dataset.value = String(Math.ceil(bar.value));
    els.bar.dataset.poison = bar.poison.toFixed(2);
    els.track.setAttribute('aria-valuenow', String(Math.ceil(bar.value)));
    els.track.setAttribute('aria-valuemax', String(bar.max));
    if (els.label.textContent !== bar.label) els.label.textContent = bar.label;

    // His face along with it.
    const mood = bar.value <= 0 ? 'gritted' : bar.low ? 'gritted' : bar.pct < 60 ? 'weary' : 'steady';
    if (els.bust && mood !== this.shownMood) {
      this.shownMood = mood;
      const ctx = els.bust.getContext('2d');
      ctx.clearRect(0, 0, els.bust.width, els.bust.height);
      drawHarveyBust(ctx, 0, 0, this.bustScale, this.look, mood);
      els.bust.setAttribute('aria-label', `${(engine.data.protagonist || {}).first || 'He'} looks ${mood}`);
    }

    // A click that did nothing: the bar jolts and says so, briefly.
    const last = state.lastFruitless;
    if (last && last.n !== this.shownFruitless) {
      this.shownFruitless = last.n;
      els.note.textContent = last.line || '';
      els.bar.classList.remove('is-hit');
      void els.bar.offsetWidth;
      els.bar.classList.add('is-hit');
      if (this.noteTimer) clearTimeout(this.noteTimer);
      this.noteTimer = setTimeout(() => {
        els.note.textContent = '';
        els.bar.classList.remove('is-hit');
      }, 2200);
    }
  }

  // The bar flickers on the same beat as the red glow.
  beat(peak) {
    this.els.bar?.classList.toggle('is-beat-peak', Boolean(peak));
  }
}
