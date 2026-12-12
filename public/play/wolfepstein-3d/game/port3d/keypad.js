// Level-data password doors. Codes are stored with the level, never in UI text.
window.PortKeypad = (function () {
  'use strict';
  function create(def, world, element, onNudge = () => {}) {
    const codes = def.codes || [];
    const ids = new Set((def.artifacts || []).map(a => a.id));
    const seen = new Set();
    for (const code of codes) {
      if (!code.id || seen.has(code.id) || !Number.isInteger(code.x) || !Number.isInteger(code.y) ||
          typeof code.answer !== 'string' || !/^[a-z0-9]{1,32}$/i.test(code.answer) ||
          !world.level.tileAt(code.x, code.y).door)
        throw new Error('Invalid level code door: ' + (code.id || '?'));
      seen.add(code.id);
      if ((code.evidence || []).some(id => !ids.has(id)) ||
          (code.answer.toUpperCase() !== 'FIDELIO' && ![2, 3].includes((code.evidence || []).length)) ||
          (code.answer.toUpperCase() === 'FIDELIO' && (code.evidence || []).length))
        throw new Error('Code ' + code.id + ' needs valid Evidence (two or three cards; none for the party)');
    }
    const attempts = new Map(), nudged = new Set();
    let active = null, entry = '', previousFocus = null;
    element.setAttribute('role', 'dialog');
    element.setAttribute('aria-modal', 'true');
    element.setAttribute('aria-labelledby', 'keypad-title');
    const title = document.createElement('div'); title.id = 'keypad-title';
    const display = document.createElement('div'); display.setAttribute('aria-label', 'Password entry');
    const message = document.createElement('div'); message.setAttribute('role', 'status');
    const grid = document.createElement('div'); grid.className = 'keypad-keys';
    const buttons = [];
    function button(label, value) {
      const b = document.createElement('button'); b.type = 'button'; b.textContent = label;
      b.addEventListener('click', () => press(value)); buttons.push(b); grid.appendChild(b);
    }
    for (const c of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789') button(c, c);
    button('DELETE', 'Backspace'); button('ENTER', 'Enter'); button('CLOSE', 'Escape');
    element.replaceChildren(title, display, message, grid);
    function draw() {
      element.style.display = active ? 'block' : 'none';
      if (!active) return;
      title.textContent = active.label || 'DOOR PASSWORD';
      display.textContent = entry ? '•'.repeat(entry.length) : 'ENTER PASSWORD';
    }
    function open(code) {
      if (!codes.includes(code)) return;
      previousFocus = document.activeElement;
      if (document.pointerLockElement) document.exitPointerLock();
      active = code; entry = ''; message.textContent = window.PortGamepad?.enabled ? 'D-PAD SELECT · A PRESS · START CONFIRM · B CLOSE' : 'TYPE OR CLICK · ENTER CONFIRM · ESC CLOSE';
      draw(); buttons[0].focus();
    }
    function close() {
      active = null; entry = ''; draw();
      if (previousFocus && previousFocus.focus) previousFocus.focus();
    }
    function press(value) {
      if (!active) return;
      if (value === 'Escape') { close(); return; }
      if (value === 'Backspace') entry = entry.slice(0, -1);
      else if (value === 'Enter') {
        if (!entry) return;
        if (entry.toUpperCase() === active.answer.toUpperCase()) {
          world.unlockCode(active.id); world.passDoor(active.x, active.y); close(); return;
        }
        const failures = (attempts.get(active.id) || 0) + 1;
        attempts.set(active.id, failures); entry = ''; message.textContent = 'ACCESS DENIED';
        if (!nudged.has(active.id) && active.hintAfter && failures >= active.hintAfter) {
          nudged.add(active.id); onNudge(active);
          message.textContent = active.hint || message.textContent;
        }
      } else if (/^[A-Z0-9]$/.test(value) && entry.length < 32) {
        entry += value; message.textContent = '';
      }
      draw();
    }
    function key(e) {
      if (!active) return false;
      if (e.code === 'Tab') {
        const i = buttons.indexOf(document.activeElement);
        buttons[(i + (e.shiftKey ? buttons.length - 1 : 1)) % buttons.length].focus();
      } else if (!e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) {
        // Enter always submits; Space activates the focused on-screen key.
        if (e.code === 'Space') { if (buttons.includes(document.activeElement)) document.activeElement.click(); }
        else {
          const value = e.key && e.key.length === 1 ? e.key.toUpperCase() :
            /^Key[A-Z]$/.test(e.code) ? e.code.slice(3) :
            /^(Digit|Numpad)[0-9]$/.test(e.code) ? e.code.slice(-1) : e.code;
          press(value === 'NumpadEnter' ? 'Enter' : value);
        }
      }
      return true;
    }
    draw();
    return {open, close, key, get active() { return !!active; }};
  }
  return {create};
}());
