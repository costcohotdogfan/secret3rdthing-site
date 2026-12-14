// Act 2 -> Act 3 late-80s Neon-Noir welding montage interstitial.
// Runs before the corrugated bay door rises into daylight. Skippable on click/key; fast under reduced motion.

const DEFAULT_SHOTS = [
  {
    file: 'noir_03_montage_hoist.png',
    label: '01 / 03 · CHAIN HOIST',
    caption: 'Half-inch plate on the chain hoist. Measure twice. Tack the top-left corner first.',
  },
  {
    file: 'noir_04_montage_closeup.png',
    label: '02 / 03 · 220V ARC',
    caption: 'Fourteen sheets, forty-two bags between them. A quiet bead all the way down the seam.',
  },
  {
    file: 'noir_05_montage_rollout.png',
    label: '03 / 03 · BAY 2',
    caption: 'Monitors warm. Air nozzles clear. The bay door goes up into the morning.',
  },
];

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = String(text);
  return node;
}

function setShotSrc(img, file) {
  img.hidden = false;
  img.classList.remove('is-loaded');
  img.onerror = () => {
    img.hidden = true;
  };
  img.onload = () => {
    img.classList.add('is-loaded');
  };
  img.src = `assets/cutscenes/${file}`;
}

export function runWeldingMontage(root, { spec = {}, reduced = false, audio = null, onDone }) {
  const cfg = spec.montage || {};
  const shots = Array.isArray(cfg.shots) && cfg.shots.length ? cfg.shots : DEFAULT_SHOTS;
  const durationMs = reduced ? 240 : 1100;

  let index = 0;
  let timer = 0;
  let finished = false;

  const overlay = el('div', 'ws-interstitial');
  overlay.setAttribute('aria-label', cfg.eyebrow || 'Welding montage');

  const head = el('div', 'ws-interstitial-head');
  head.appendChild(el('span', '', cfg.eyebrow || 'LOT 14B · BAY 2 · OVERNIGHT'));
  const skipBtn = el('button', 'ws-interstitial-skip', cfg.skipLabel || spec.skipLabel || 'Skip to daylight →');
  skipBtn.type = 'button';
  head.appendChild(skipBtn);

  const stage = el('div', 'ws-interstitial-stage');
  const img = document.createElement('img');
  img.className = 'ws-interstitial-img';
  img.alt = '';

  const bar = el('div', 'ws-interstitial-bar');
  const copy = el('div', 'ws-interstitial-copy');
  const labelEl = el('div', 'ws-interstitial-label');
  const captionEl = el('p', 'ws-interstitial-caption');
  copy.append(labelEl, captionEl);

  const pipsEl = el('div', 'ws-interstitial-pips');
  const pips = shots.map(() => {
    const pip = el('span', 'ws-interstitial-pip');
    pipsEl.appendChild(pip);
    return pip;
  });

  bar.append(copy, pipsEl);
  stage.append(img, bar);

  const hint = el('div', 'ws-interstitial-hint', cfg.hint || 'Click or press any key · Esc to skip');
  overlay.append(head, stage, hint);
  root.appendChild(overlay);

  const cleanup = () => {
    if (timer) {
      clearTimeout(timer);
      timer = 0;
    }
    window.removeEventListener('keydown', onKey, true);
    overlay.remove();
  };

  const complete = () => {
    if (finished) return;
    finished = true;
    cleanup();
    if (typeof onDone === 'function') onDone();
  };

  const show = (i) => {
    if (finished) return;
    if (i >= shots.length) {
      complete();
      return;
    }
    index = i;
    const shot = shots[i];
    labelEl.textContent = shot.label || '';
    captionEl.textContent = shot.caption || '';
    img.alt = shot.caption || shot.label || '';
    pips.forEach((pip, idx) => {
      pip.classList.toggle('is-done', idx < i);
      pip.classList.toggle('is-current', idx === i);
    });
    setShotSrc(img, shot.file);
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => show(index + 1), durationMs);
  };

  const advance = () => {
    if (finished) return;
    if (index + 1 >= shots.length) {
      complete();
    } else {
      try { audio?.choice?.(); } catch (_) {}
      show(index + 1);
    }
  };

  const onKey = (e) => {
    if (finished) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.key === 'Escape') complete();
    else advance();
  };

  skipBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    complete();
  });
  stage.addEventListener('click', advance);
  window.addEventListener('keydown', onKey, true);

  show(0);
  skipBtn.focus({ preventScroll: true });

  return {
    cancel() {
      if (finished) return;
      finished = true;
      cleanup();
    },
  };
}
