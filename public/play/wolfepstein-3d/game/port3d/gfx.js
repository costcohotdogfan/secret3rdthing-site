// Task 180: the graphics switches. Presentation only; nothing here is read by gameplay.
//
//   sprites  Luke's pixel sprites for Santa, the guards, the dogs, the deck hands, pickups and props
//            (off: the old low-poly models, exactly as before)
//   post     the pixel post pass: world pixelated and pulled toward the sprites' palette, grain
//            (off: the frame straight to the screen, as before)
//   gore     blood: the bloody Santa sheets and portraits, blood pools and drips
//            (off: Luke's clean sets, no pools)
//
// Each is on by default, kept in this browser (localStorage 'wolfepstein.gfx'), and can be set for a
// test in the address: #sprites=off, #post=off, #gore=off (or =on). In play: G sprites, P post, B blood.
window.PortGfx = (function () {
  'use strict';
  const KEY = 'wolfepstein.gfx', NAMES = ['sprites', 'post', 'gore'];
  const KEYS = {KeyG: 'sprites', KeyP: 'post', KeyB: 'gore'};
  const LABEL = {sprites: ['PIXEL SPRITES', 'OLD MODELS'], post: ['PIXEL POST PASS ON', 'PIXEL POST PASS OFF'], gore: ['BLOOD ON', 'BLOOD OFF']};
  const state = {sprites: true, post: true, gore: true};
  const listeners = [];
  let toast = null, toastT = 0;
  try { const saved = JSON.parse(localStorage.getItem(KEY)); for (const n of NAMES) if (saved && typeof saved[n] === 'boolean') state[n] = saved[n]; } catch (e) { /* storage blocked */ }
  const fromUrl = new Set();
  for (const part of [location.search.slice(1), location.hash.slice(1)]) {
    const q = new URLSearchParams(part);
    for (const n of NAMES) if (q.has(n)) { state[n] = !['off', '0', 'false', 'no'].includes(String(q.get(n)).toLowerCase()); fromUrl.add(n); }
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* storage blocked */ }
  }
  function set(name, on, quiet) {
    if (!NAMES.includes(name) || state[name] === !!on) return;
    state[name] = !!on;
    if (!quiet) { save(); say(LABEL[name][on ? 0 : 1]); }
    for (const fn of listeners) try { fn(name, state[name]); } catch (e) { console.error('gfx listener', e); }
  }
  function say(text) {
    if (!toast) {
      toast = document.createElement('div');
      toast.style.cssText = 'position:absolute;left:50%;bottom:64px;transform:translateX(-50%);padding:6px 14px;background:rgba(7,13,21,.86);' +
        'border:2px solid #e6cc91;color:#e6cc91;font:bold 14px monospace;letter-spacing:.14em;pointer-events:none;z-index:20;display:none';
      document.body.appendChild(toast);
    }
    toast.textContent = text; toast.style.display = 'block';
    clearTimeout(toastT); toastT = setTimeout(() => { toast.style.display = 'none'; }, 1600);
  }
  // In play only: not over a call, a keypad, a menu or the opening (index.html says when).
  function key(code) {
    const name = KEYS[code];
    if (!name) return false;
    set(name, !state[name]);
    return true;
  }
  return {key, set, on(fn) { listeners.push(fn); }, NAMES, KEYS,
    get sprites() { return state.sprites; }, get post() { return state.post; }, get gore() { return state.gore; }};
}());
