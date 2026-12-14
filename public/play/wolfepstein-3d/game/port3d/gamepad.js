// Standard Gamepad API adapter. Button events pass through the game's normal key handlers.
//
// Task 240: a held stick direction (and LT, run) also repeats its keydown with repeat: true, as a key held down on a
// keyboard does: every REPEAT seconds, and straight away when the context changes (a menu, the keypad, SANTA DOWN, the
// Drop or a call handing back to play). Before, the stick sent one keydown when pushed, and whatever took the keys while
// it was held (the Drop steering with its own, a full-screen call or the dial eating them, controller.keys.clear() on a
// call opening or closing or the beat) left Santa standing until the stick went back to centre and out again (Jamie,
// 2026-11-19: "I can't move when the script is going on ... it became unstuck quickly"). Every handler already takes a
// repeat as "still held": no menu moves on one and no one-shot action fires (the keyboard sends them the same way).
//
// Menus (2026-11-27): a direction held in a menu or on the keypad moves again after MENU_REPEAT_DELAY and then every
// MENU_REPEAT_RATE, as a press each time (repeat: false; the keypad's is its Tab), so the difficulty pick, the save
// chimney's kits, the Elfcom's dial and the pause menu scroll under a held stick or D-pad with no change to how they
// read a key. Only a direction pushed in the menu does it: one held on the way in (out of play, or off a press-any-key
// screen: ANY_KEY) sends task 240's repeats and nothing else until it is let go, so no menu moves by itself as it
// opens. A, B and the rest are one press a push, as before. context.menuRepeat === false turns it off for a screen.
// A menu that paces the keyboard's own repeats itself (elfcom.js's dial) asks holds(code) first and leaves the pad's alone.
//
// One layout in every mode (the sneak, the first-person gauntlet, the fight from above), so a button never changes its job:
//   A Space (act / open / save / arm / skip) · B Q (candy cane / melee / the bat) · X F (grab / sack swing / drag) · Y V (bag him)
//   LB and L3 Ctrl (dodge roll) · RB E (the throwable: held and let go, as the key is) · LT Shift (run)
//   RT the silenced pistol in the sneak (once a pull: context.pistol) and the gun in the finale (context.fire)
//   D-pad left X (cookie) · BACK C (Elfcom) · START Esc; in the sneak only: D-pad up J (lure / knock), D-pad right N (nose), R3 Z (gift box)
// The right stick: first person, it looks; the fight from above, it aims (context.aim); the sneak, it turns Santa to face
// along it and slides the view up to LOOK.reach tiles that way (player.lookAhead, {x, z} in tiles; camera.js reads it).
window.PortGamepad = (function () {
  'use strict';
  const DEAD = .24;
  // The sneak's right stick. aim: how far over it turns him; reach: tiles of look-ahead at full push; ease: per second.
  const LOOK = {aim: .25, reach: 2.8, ease: 10};
  const HELD = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Comma', 'Period', 'ShiftLeft']);   // holds that mean something: walk, turn, strafe, run
  const REPEAT = .05;   // s between repeats of a held direction (a keyboard's are about .033)
  const MENU_REPEAT_DELAY = .42, MENU_REPEAT_RATE = .12;   // a direction held in a menu: s before it moves again, then s between moves
  const NAV = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
  const ANY_KEY = new Set(['title', 'frontend', 'video']);   // context.opening's press-any-key screens: a held direction is one press there
  const menuNav = new Map();   // a direction pushed in the menu -> s to its next press
  const keys = new Set();
  let enabled = false, lastPad = null, navDir = null, navTimer = 0, ctxWas = null, repeatIn = 0;
  let directionAim = false, rtWas = false, stickAim = null;
  window.addEventListener('mousemove', () => { directionAim = false; });
  function event(type, code, shiftKey = false, repeat = false) {
    window.dispatchEvent(new KeyboardEvent(type, {code, key: code, shiftKey, repeat, bubbles: true}));
  }
  // True when it changed (and sent the keydown or keyup).
  function set(code, down) {
    if (down === keys.has(code)) return false;
    if (down) keys.add(code); else keys.delete(code);
    event(down ? 'keydown' : 'keyup', code);
    return true;
  }
  function release() {
    if (keys.has('KeyW') || keys.has('KeyE')) window.Port3D?.combat.cancelCoal?.();   // a held throw is dropped, not thrown, by the keyup below
    if (keys.has('KeyE')) window.Port3D?.boss.cancelCharge?.();
    for (const code of [...keys]) set(code, false);
    menuNav.clear();
    directionAim = false; rtWas = false; stickAim = null;
  }
  // The buttons that mean the same thing everywhere (the header's table).
  function layout(want, down) {
    want('Space', down(0)); want('KeyQ', down(1)); want('KeyF', down(2)); want('KeyV', down(3));
    want('ControlLeft', down(4) || down(10)); want('KeyE', down(5)); want('ShiftLeft', down(6));
    want('KeyC', down(8)); want('Escape', down(9)); want('KeyX', down(14));
  }
  // The stick as a direction on the deck (game x, y): context.toWorld's, off the camera as it stands; else the overhead
  // rig's own azimuth (camera.js), which is the same thing while nothing else has the camera.
  function stickWorld(context, sx, sy) {
    const w = context.toWorld?.(sx, sy);
    if (w) return w;
    const az = (window.PortCamera?.SETTINGS.angleDeg || 0) * Math.PI / 180;
    return [Math.cos(az) * sx + Math.sin(az) * sy, -Math.sin(az) * sx + Math.cos(az) * sy];
  }
  // The sneak's right stick: past LOOK.aim he faces along it, and the view slides out that way (eased, so it never snaps).
  function sneakLook(dt, context, p, firing) {
    const player = context.player; stickAim = null;
    if (!player) return;
    const sx = p.axes[2] || 0, sy = p.axes[3] || 0, mag = Math.min(1, Math.hypot(sx, sy));
    const pushed = mag > LOOK.aim;
    if (pushed || firing) directionAim = true;   // the pad is aiming: the cursor's last place stops counting (index.html)
    if (!directionAim) return;                   // the mouse has it
    let tx = 0, tz = 0;
    if (pushed) {
      const [wx, wy] = stickWorld(context, sx, sy), len = Math.hypot(wx, wy) || 1;
      player.angle = stickAim = Math.atan2(wy, wx);
      tx = wx / len * LOOK.reach * mag; tz = wy / len * LOOK.reach * mag;
    }
    const look = player.lookAhead || (player.lookAhead = {x: 0, z: 0}), k = 1 - Math.exp(-dt * LOOK.ease);
    look.x += (tx - look.x) * k; look.z += (tz - look.z) * k;
    if (!pushed && Math.hypot(look.x, look.z) < .01) look.x = look.z = 0;
  }
  function axis(n) { return Math.abs(n || 0) >= DEAD ? n : 0; }
  // A controller belongs to the window in front. Browsers go on handing its state to a page that is hidden or behind
  // another window, so a game left open in a background tab played itself (and held the pad's Start, A and sticks down)
  // while the player was in another game with the same controller. So a real pad is not read while this page is hidden
  // or without the keyboard's focus: pad() answers null, and update() lets go of every key it held, as it does for a
  // pad that was unplugged. Embedded (the site's iframe), the page around it having the focus still counts as in
  // front: a click on the site's own buttons does not take the pad away. Another origin's page around it (a portal)
  // cannot be asked, and there only this frame's own focus counts.
  // Only the browser's own Gamepad objects are held to this. A stand-in (tools/test_gamepad.cjs's and selftest.js's
  // plain objects, a headless run with no focus to speak of) is always read.
  const real = p => typeof Gamepad === 'function' && p instanceof Gamepad;
  function away() {
    if (typeof document === 'undefined') return false;
    if (document.hidden) return true;
    if (typeof document.hasFocus !== 'function' || document.hasFocus()) return false;
    try { if (window.top && window.top !== window && window.top.document.hasFocus()) return false; } catch (e) { /* another origin's page: not ours to ask */ }
    return true;
  }
  // Every pad this page may read right now (for the files that read buttons themselves: frontend.js's press-any-button,
  // continue.js's A / B, galleychef.js's A).
  function pads() {
    let list = [];
    try { list = [...(navigator.getGamepads?.() || [])].filter(Boolean); } catch (e) { list = []; }
    if (!list.some(real) || !away()) return list;
    return list.filter(p => !real(p));
  }
  const pick = list => list.find(p => p && p.connected && p.mapping === 'standard')
    || list.find(p => p && p.connected && p.buttons && p.buttons.length >= 4) || null;
  function pad() { return pick(pads()); }
  // Plugged in, whether or not this page may read it right now (the CONTROLS button's "(CONNECT IT)").
  function plugged() { try { return !!pick([...(navigator.getGamepads?.() || [])]); } catch (e) { return false; } }
  // The screen stays awake while the pad is the controls and one is connected: a pad's buttons and sticks don't count as
  // activity to the OS, so the display can dim and sleep mid-game. Asked for once (wakePending: a request in the air; wakeFailed:
  // no Wake Lock API here, or it said no, so it isn't asked again every frame) and let go when the pad is switched off or
  // unplugged. The browser drops the lock itself when the tab is hidden; coming back into view asks again.
  let wakeLock = null, wakePending = false, wakeFailed = false;
  function wakeAcquire() {
    if (wakeLock || wakePending || wakeFailed) return;
    let asked = null;
    try { asked = navigator.wakeLock?.request?.('screen'); } catch (e) { asked = null; }
    if (!asked || typeof asked.then !== 'function') { wakeFailed = true; return; }
    wakePending = true;
    asked.then(lock => {
      wakePending = false;
      if (!enabled || !lastPad) { try { lock.release?.()?.catch?.(() => {}); } catch (e) { /* already gone */ } return; }   // switched off while it was being asked for
      wakeLock = lock;
      lock.addEventListener?.('release', () => { if (wakeLock === lock) wakeLock = null; });
    }, () => { wakePending = false; wakeFailed = true; });   // refused (hidden tab, battery saver, permissions policy): carry on without it
  }
  function wakeRelease() {
    const lock = wakeLock; wakeLock = null; wakeFailed = false;
    if (!lock) return;
    try { lock.release?.()?.catch?.(() => {}); } catch (e) { /* already gone */ }
  }
  if (typeof document !== 'undefined' && document.addEventListener) document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && enabled && (lastPad || pad())) { wakeFailed = false; wakeAcquire(); }
  });
  function setEnabled(value) { enabled = !!value; if (!enabled) { release(); wakeRelease(); } }
  let streamed = false;
  function update(dt, context) {
    const p = pad(); lastPad = p;
    const input = p && (!enabled || !streamed) && (p.buttons.some(b => b && (b.pressed || b.value > .5)) || p.axes.slice(0, 2).some(a => Math.abs(a) > .6));
    if (input && !streamed && window.SpritePack?.stream) { window.SpritePack.stream(); streamed = true; }
    if (!enabled && input) { enabled = true; context.onAuto?.(); }   // any button or a firm push, on any screen (#skip has no title screen; Jamie lost the pad there 2026-11-14)
    if (!enabled || !p) { wakeRelease(); release(); navDir = null; ctxWas = null; if (context.overhead) context.aim(null, null); return; }
    wakeAcquire();
    const down = i => !!(p.buttons[i]?.pressed || p.buttons[i]?.value > .5);
    const rt = down(7), rtPulled = rt && !rtWas; rtWas = rt;   // the trigger's pull, once: held through a menu it is not a pull on the way out
    stickAim = null;
    const x = axis(p.axes[0]), y = axis(p.axes[1]);
    const wanted = new Set();
    const want = (code, pressed) => { if (pressed) wanted.add(code); };
    let navPulse = null;
    if (context.dead || context.completed) {
      want('KeyR', down(0) || down(9)); want('KeyL', down(1));
    } else if (context.keypad) {
      // The keypad focuses its first button on open. D-pad cycles buttons, A activates, Start submits.
      const dir = down(12) || y < -.45 ? 'up' : down(13) || y > .45 ? 'down' :
        down(14) || x < -.45 ? 'left' : down(15) || x > .45 ? 'right' : null;
      if (dir !== navDir) { navDir = dir; navTimer = MENU_REPEAT_DELAY; if (dir) navPulse = dir; }
      else if (dir && (navTimer -= dt) <= 0) { navPulse = dir; navTimer += MENU_REPEAT_RATE; if (navTimer <= 0) navTimer = MENU_REPEAT_RATE; }   // +=: a late frame is made up, so the pace holds; a long stall is one move, not a burst
      want('Space', down(0)); want('Escape', down(1)); want('Enter', down(9));
    } else if (context.menu) {
      want('ArrowLeft', x < -.45 || down(14)); want('ArrowRight', x > .45 || down(15));
      want('ArrowUp', y < -.45 || down(12)); want('ArrowDown', y > .45 || down(13));
      want('Space', down(0)); want('Escape', down(1) || (context.opening !== 'difficulty' && down(9)));
      want('KeyC', down(8));
    } else if (context.finale) {
      want('ArrowUp', y < -.45); want('ArrowDown', y > .45);
      want('ArrowLeft', context.overhead && x < -.45); want('ArrowRight', context.overhead && x > .45);
      want('Comma', context.firstPerson && x < -.45); want('Period', context.firstPerson && x > .45);
      layout(want, down);
      const bossState = window.Port3D?.boss?.state;
      const tennisBats = bossState === 'tennis';
      const triggerThrows = window.Port3D?.boss?.phase === 2;
      if (tennisBats) {
        wanted.delete('KeyE');   // Part 1 tennis has no grenades to throw: RB and RT both bat the incoming grenade (B still bats too)
        if (down(5) || rt) want('KeyQ', true);
      } else if (triggerThrows && rt) {
        want('KeyE', true);   // Phase 2: RB (universal throw) or RT both charge & release Boss Grenade
      }
      const rx = axis(p.axes[2]), ry = axis(p.axes[3]);
      if (context.firstPerson) {
        context.player.angle += rx * dt * 2.8;
        context.player.pitch = Math.max(-1.2, Math.min(1.2, (context.player.pitch || 0) - ry * dt * 2.1));
      } else if (context.overhead && (rx || ry || down(5) || rt || directionAim)) {   // the stick, or a throw or a shot off the pad: the pad aims
        directionAim = true;
        context.aim(rx || ry ? rx : null, rx || ry ? ry : null);
      }
      if (!triggerThrows && !tennisBats && rt) context.fire();   // held: the gun's own cooldown paces it
    } else {
      want('ArrowLeft', x < -.45); want('ArrowRight', x > .45);
      want('ArrowUp', y < -.45); want('ArrowDown', y > .45);
      layout(want, down);
      want('KeyJ', down(12)); want('KeyN', down(15)); want('KeyZ', down(11));   // the sneak's own: lure / knock, the nose, the gift box
      sneakLook(dt, context, p, down(5) || rt);
      if (rtPulled) context.pistol?.();   // the silenced pistol: one round a pull
    }
    if (!context.keypad || context.dead || context.completed) navDir = null;
    if (context.menu && context.overhead) context.aim(null, null);
    // Release old context keys first, so a held button cannot carry a combat action into a menu.
    for (const code of [...keys]) if (!wanted.has(code)) set(code, false);
    if (navPulse) { event('keydown', 'Tab', navPulse === 'up' || navPulse === 'left'); event('keyup', 'Tab'); }
    const pressed = new Set();
    for (const code of wanted) if (set(code, true)) pressed.add(code);
    const ctx = context.dead || context.completed ? 'dead' : context.keypad ? 'keypad' : context.menu ? 'menu' : context.finale ? 'finale' : 'play';
    // A menu's held directions (the header): pushed here, a press again after MENU_REPEAT_DELAY, then every MENU_REPEAT_RATE.
    if (ctx === 'menu' && context.menuRepeat !== false && !ANY_KEY.has(context.opening)) {
      for (const code of NAV) {
        if (!keys.has(code)) menuNav.delete(code);
        else if (pressed.has(code)) menuNav.set(code, MENU_REPEAT_DELAY);
        else if (menuNav.has(code)) {
          let left = menuNav.get(code) - dt;
          if (left <= 0) { event('keydown', code); pressed.add(code); left += MENU_REPEAT_RATE; if (left <= 0) left = MENU_REPEAT_RATE; }
          menuNav.set(code, left);
        }
      }
    } else menuNav.clear();
    // Task 240: the held directions again, as repeats (above); at once on a new context, so play has them the frame it's back.
    if (ctx !== ctxWas) { ctxWas = ctx; repeatIn = 0; }
    if ((repeatIn -= dt) <= 0) {
      repeatIn = REPEAT;
      for (const code of keys) if (HELD.has(code) && !pressed.has(code)) event('keydown', code, false, true);
    }
  }
  return {update, setEnabled, get directionAim() { return directionAim && enabled && !!lastPad; }, get enabled() { return enabled; }, get connected() { return !!lastPad || plugged(); }, HELD, REPEAT, LOOK,
    pads, get away() { return away(); },   // the pads this page may read now; true while a real pad is being left alone (hidden, or behind another window)
    MENU_REPEAT_DELAY, MENU_REPEAT_RATE,
    holds(code) { return keys.has(code); },   // the pad has this key down: a menu pacing the keyboard's own repeats leaves the pad's to the pad
    get stickAim() { return enabled && lastPad ? stickAim : null; },   // the sneak's right stick this frame: the way he faces (radians), or null (index.html holds him to it after the walk)
    k(kb, padText) { return enabled ? padText : kb; },   // a prompt's text: the keyboard's, or the pad's while it is the controls
    get wake() { return wakeLock ? 'held' : wakePending ? 'pending' : wakeFailed ? 'unavailable' : 'off'; }};   // for headless checks
}());
