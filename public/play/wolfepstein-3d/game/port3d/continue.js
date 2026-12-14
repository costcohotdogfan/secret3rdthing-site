// "Continue?" (Luke, 2026-11-16): after a death cutscene, his blackletter CONTINUE? fades up, then the same card
// with Yes / No under it, and the game waits for a choice.
//   Y   carry on: the normal rebirth out of the saved bag
//   N   stop: back to the title (the page is loaded again)
// On a pad, A is yes and B is no (and a small line at the bottom says so while the pad is the controls).
// videos.js asks for it when a death video has played (lifeBeat) and holds the
// game's clock while it is up (hold()); a death with no video has the in-engine staging and no card, as before.
// Luke drew the cards on white; they are cut out and shown over black here (SETTINGS.background to change that).
// The backing is solid from the card's first frame to its last: only the lettering fades in and out, so the frozen
// death tableau under it never shows through (it did, on the way in and again on the way out after a Yes).
window.PortContinue = (function () {
  'use strict';
  const SETTINGS = {
    background: '#000',   // behind the lettering ('#fff' for the cards as Luke drew them)
    fadeIn: .9,           // s: CONTINUE? coming up
    alone: 1.4,           // s it stands by itself before Yes / No comes up under it
    choices: .6,          // s: Yes / No fading in; Y and N count from when it starts
    fadeOut: .35,         // s: the lettering going, once he has chosen (the backing goes with the card, at the end)
    padHint: 'A · YES   B · NO',
    quitTo: null,         // where N goes (null: this page again, at its title)
  };
  const base = (window.WE_ASSET_BASE || '') + 'assets/ui/';
  let root = null, a = null, b = null, hint = null, resolve = null, open = false, ready = false, timers = [];
  const padOn = () => !!(window.PortGamepad && PortGamepad.enabled);
  function syncHint() { if (hint) hint.style.display = padOn() ? '' : 'none'; }
  function build() {
    if (root) return;
    root = document.createElement('div');
    root.style.cssText = 'position:fixed;inset:0;z-index:9000;display:none;align-items:center;justify-content:center;pointer-events:auto;';
    const img = src => { const i = new Image(); i.src = base + src; i.alt = '';
      i.style.cssText = 'position:absolute;max-width:92vw;max-height:88vh;opacity:0;image-rendering:auto;'; root.appendChild(i); return i; };
    a = img('continue.png'); b = img('continue_yes_no.png');
    hint = document.createElement('div'); hint.dataset.padHint = ''; hint.textContent = SETTINGS.padHint;
    hint.style.cssText = 'position:absolute;left:0;right:0;bottom:6%;text-align:center;white-space:pre;font:bold 13px monospace;letter-spacing:.22em;color:rgba(233,220,194,.55);opacity:0;pointer-events:none;';
    root.appendChild(hint);
    root.addEventListener('click', e => {
      e.preventDefault(); e.stopPropagation();
      if (!open || !ready) return;
      const rect = b.getBoundingClientRect();
      answer(e.clientX < (rect.width ? rect.left + rect.width / 2 : window.innerWidth / 2));
    });
    document.body.appendChild(root);
  }
  const later = (fn, s) => timers.push(setTimeout(fn, s * 1000));
  function ask() {
    build();
    if (open) return new Promise(r => { const was = resolve; resolve = v => { was && was(v); r(v); }; });
    open = true; ready = false;
    root.style.background = SETTINGS.background; root.style.display = 'flex';
    a.style.transition = b.style.transition = hint.style.transition = 'none';
    a.style.opacity = '0'; b.style.opacity = '0'; hint.style.opacity = '0'; syncHint();
    void root.offsetWidth;   // so the fades below start from here
    a.style.transition = `opacity ${SETTINGS.fadeIn}s ease`;
    a.style.opacity = '1';
    later(() => {   // the same card with Yes / No: laid over the first, which goes as it arrives
      b.style.transition = a.style.transition = hint.style.transition = `opacity ${SETTINGS.choices}s ease`;
      b.style.opacity = '1'; a.style.opacity = '0'; hint.style.opacity = '1'; ready = true;
      root.style.cursor = 'pointer';
    }, SETTINGS.fadeIn + SETTINGS.alone);
    return new Promise(r => { resolve = r; });
  }
  function answer(yes) {
    if (!open || !ready) return;
    ready = false; timers.forEach(clearTimeout); timers = [];
    root.style.cursor = '';
    const done = resolve; resolve = null;
    if (!yes) { done && done(false); return; }   // N: the card stays up over the reload
    a.style.transition = b.style.transition = hint.style.transition = `opacity ${SETTINGS.fadeOut}s ease`;   // Y: the lettering goes, the backing stays
    a.style.opacity = b.style.opacity = hint.style.opacity = '0';
    setTimeout(() => { root.style.display = 'none'; open = false; done && done(true); }, SETTINGS.fadeOut * 1000);
  }
  function quit() { if (SETTINGS.quitTo) location.href = SETTINGS.quitTo; else location.reload(); }
  // the card has the keyboard while it is up: nothing under it hears a key
  window.addEventListener('keydown', e => {
    if (!open) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (e.repeat) return;
    if (e.code === 'KeyY') answer(true); else if (e.code === 'KeyN') answer(false);
  }, true);
  window.addEventListener('keyup', e => { if (open) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
  let padWas = 0;
  setInterval(() => {   // a pad: A yes, B no
    if (!open) return;
    syncHint();
    if (!navigator.getGamepads) return;
    // gamepad.js's list: not a real pad while the page is hidden or behind another window
    const p = (window.PortGamepad && PortGamepad.pads ? PortGamepad.pads() : [...navigator.getGamepads()]).find(Boolean), now = p ? (p.buttons[0] && p.buttons[0].pressed ? 1 : 0) + (p.buttons[1] && p.buttons[1].pressed ? 2 : 0) : 0;
    if (now && !padWas) answer(now === 1);
    padWas = now;
  }, 60);
  return {ask, answer, quit, SETTINGS, get active() { return open; }, get ready() { return ready; }};
}());
