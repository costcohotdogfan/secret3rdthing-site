// pause.js: sleek ESC pause & utility drawer matching frontend.js tactical-noir aesthetic.
// Opens only during live gameplay when no other modal or cutscene owns Escape.
window.PortPause = (function () {
  'use strict';

  const CSS = `
    #pause-drawer {
      position: fixed; inset: 0; z-index: 25; display: none; align-items: center; justify-content: center;
      padding: clamp(14px, 3vh, 32px) clamp(14px, 3vw, 32px);
      background: radial-gradient(ellipse at 50% 44%, rgba(8, 14, 24, .74) 0%, rgba(4, 8, 15, .9) 100%);
      backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px);
      color: #efe3c8; font-family: monospace; user-select: none; overflow-y: auto;
    }
    #pause-drawer.open { display: flex; }
    #pause-drawer .pd-card {
      position: relative; width: min(1140px, 96vw); max-height: 92vh; overflow: hidden;
      display: flex; flex-direction: column;
      background: linear-gradient(180deg, rgba(14, 22, 36, .95) 0%, rgba(9, 14, 24, .98) 100%);
      border: 1px solid rgba(216, 173, 98, .44); border-top: 3px solid #c4243a; border-radius: 3px;
      padding: clamp(16px, 2.6vh, 28px) clamp(16px, 2.6vw, 30px);
      box-shadow: 0 28px 70px rgba(0, 0, 0, .78), 0 0 0 1px rgba(255, 240, 200, .05) inset;
      animation: pd-enter 200ms cubic-bezier(.22, 1, .36, 1) both;
    }
    #pause-drawer .pd-card::before, #pause-drawer .pd-card::after {
      content: ''; position: absolute; width: 13px; height: 13px; pointer-events: none;
      border-color: #e6c278; border-style: solid;
    }
    #pause-drawer .pd-card::before { left: 8px; top: 8px; border-width: 2px 0 0 2px; }
    #pause-drawer .pd-card::after { right: 8px; bottom: 8px; border-width: 0 2px 2px 0; }
    #pause-drawer .pd-top { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 8px 16px;
      padding-bottom: 12px; margin-bottom: 16px; border-bottom: 1px solid rgba(216, 173, 98, .25); flex-shrink: 0; }
    #pause-drawer .pd-eyebrow {
      display: inline-flex; align-items: center; gap: 8px; font: bold 10px monospace; letter-spacing: .28em; color: #c7b48b;
    }
    #pause-drawer .pd-eyebrow i { width: 6px; height: 6px; border-radius: 50%; background: #d62839; box-shadow: 0 0 8px #ff4054; display: inline-block; }
    #pause-drawer .pd-title {
      margin: 4px 0 0; font-family: 'Palatino Linotype', 'Book Antiqua', Georgia, serif; font-weight: 700;
      font-size: clamp(20px, 2.8vw, 32px); letter-spacing: .16em; color: #f4d998;
      text-shadow: 0 2px 0 #6b1220, 0 8px 18px rgba(0, 0, 0, .75);
    }
    #pause-drawer .pd-grid {
      display: grid; grid-template-columns: minmax(225px, 260px) minmax(0, 1fr); gap: clamp(16px, 2.4vw, 26px);
      min-height: 0; flex: 1;
    }
    @media (max-width: 820px) {
      #pause-drawer .pd-card { overflow-y: auto; }
      #pause-drawer .pd-grid { grid-template-columns: 1fr; }
    }
    #pause-drawer .pd-actions { display: flex; flex-direction: column; gap: 9px; }
    #pause-drawer .pd-btn {
      display: flex; align-items: center; justify-content: space-between; gap: 10px; width: 100%;
      padding: 11px 14px; border-radius: 3px; cursor: pointer; text-align: left;
      font: bold 12px monospace; letter-spacing: .16em; text-transform: uppercase;
      background: rgba(16, 25, 41, .86); color: #e4d8bd; border: 1px solid rgba(216, 173, 98, .3);
      transition: background 120ms ease, border-color 120ms ease, transform 120ms ease, color 120ms ease;
    }
    #pause-drawer .pd-btn:hover, #pause-drawer .pd-btn.sel, #pause-drawer .pd-btn:focus-visible {
      outline: none; border-color: #f0cf85; background: rgba(30, 44, 68, .96); color: #fff6df; transform: translateX(2px);
    }
    #pause-drawer .pd-btn-primary {
      background: linear-gradient(180deg, #b82238, #7e1323); color: #fff6e0; border-color: #f0cf85;
      box-shadow: 0 0 18px rgba(214, 40, 57, .3);
    }
    #pause-drawer .pd-btn-primary:hover, #pause-drawer .pd-btn-primary.sel, #pause-drawer .pd-btn-primary:focus-visible {
      background: linear-gradient(180deg, #cf2942, #92172a); border-color: #fff0c2; color: #fff;
    }
    #pause-drawer .pd-btn-danger { border-color: rgba(255, 110, 96, .42); color: #ffd0c9; }
    #pause-drawer .pd-btn-danger:hover, #pause-drawer .pd-btn-danger.sel { border-color: #ff6e60; background: rgba(74, 19, 28, .94); color: #fff; }
    #pause-drawer .pd-badge {
      font: bold 10px monospace; letter-spacing: .16em; padding: 3px 7px; border-radius: 2px;
      background: rgba(6, 10, 18, .66); border: 1px solid rgba(216, 173, 98, .28); color: #e6c278; flex-shrink: 0;
    }
    #pause-drawer .pd-badge.on { color: #8ff0b0; border-color: rgba(143, 240, 176, .45); }
    #pause-drawer .pd-badge.off { color: #ff9c92; border-color: rgba(255, 110, 96, .45); }
    #pause-drawer .pd-ref {
      background: rgba(7, 12, 22, .72); border: 1px solid rgba(216, 173, 98, .24); border-radius: 3px;
      padding: 12px 14px; display: flex; flex-direction: column; min-height: 0; overflow: hidden;
    }
    #pause-drawer .pd-ref-head {
      display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 12px;
      font: bold 11px monospace; letter-spacing: .2em; color: #e6c278;
      padding-bottom: 9px; margin-bottom: 8px; border-bottom: 1px solid rgba(216, 173, 98, .2); flex-shrink: 0;
    }
    #pause-drawer .pd-tabs { display: inline-flex; gap: 4px; }
    #pause-drawer .pd-tab {
      font: bold 9px monospace; letter-spacing: .16em; padding: 4px 8px; border-radius: 2px; cursor: pointer;
      background: rgba(14, 22, 36, .8); color: #96aac9; border: 1px solid rgba(216, 173, 98, .22);
      transition: border-color 120ms ease, color 120ms ease, background 120ms ease;
    }
    #pause-drawer .pd-tab:hover { border-color: rgba(230, 194, 120, .55); color: #f4e6c7; }
    #pause-drawer .pd-tab.active {
      background: rgba(184, 34, 56, .28); border-color: #e6c278; color: #fff4d2;
    }
    #pause-drawer .pd-col-hdr {
      display: grid; grid-template-columns: minmax(0, 1.35fr) minmax(130px, .82fr) minmax(130px, .82fr);
      gap: 8px 12px; padding: 0 4px 6px; margin-bottom: 4px;
      border-bottom: 1px solid rgba(216, 173, 98, .18); flex-shrink: 0;
      font: bold 9px monospace; letter-spacing: .2em; color: #8ea4c7; text-transform: uppercase;
    }
    #pause-drawer .pd-col-hdr.single { grid-template-columns: minmax(0, 1.55fr) minmax(150px, .9fr); }
    #pause-drawer .pd-col-hdr span.live { color: #8ff0b0; }
    #pause-drawer .pd-ref-scroll {
      overflow-y: auto; padding-right: 4px; min-height: 0; flex: 1;
      scrollbar-width: thin; scrollbar-color: rgba(216, 173, 98, .4) rgba(7, 12, 22, .4);
    }
    #pause-drawer .pd-sec {
      font: bold 9px monospace; letter-spacing: .24em; color: #d8ad62; text-transform: uppercase;
      margin: 10px 0 5px; padding: 3px 6px; background: rgba(216, 173, 98, .08);
      border-left: 2px solid #c4243a;
    }
    #pause-drawer .pd-sec:first-child { margin-top: 2px; }
    #pause-drawer .pd-row {
      display: grid; grid-template-columns: minmax(0, 1.35fr) minmax(130px, .82fr) minmax(130px, .82fr);
      gap: 6px 12px; align-items: center; padding: 5px 4px;
      border-bottom: 1px solid rgba(216, 173, 98, .09);
    }
    #pause-drawer .pd-row.single { grid-template-columns: minmax(0, 1.55fr) minmax(150px, .9fr); }
    #pause-drawer .pd-row:last-child { border-bottom: none; }
    #pause-drawer .pd-act { display: flex; flex-direction: column; gap: 1px; min-width: 0; }
    #pause-drawer .pd-act-name { font: bold 11px monospace; color: #f4e6c7; letter-spacing: .06em; }
    #pause-drawer .pd-act-desc { font: normal 10px monospace; color: #9db0ce; letter-spacing: .02em; line-height: 1.3; }
    #pause-drawer .pd-bind { display: flex; flex-wrap: wrap; align-items: center; gap: 4px; }
    #pause-drawer .pd-k {
      font: bold 10px monospace; letter-spacing: .06em; color: #d9c89d;
      padding: 2px 6px; border: 1px solid rgba(216, 173, 98, .28); background: rgba(18, 28, 46, .72);
      border-radius: 2px; white-space: nowrap;
    }
    #pause-drawer .pd-bind.live .pd-k {
      color: #fff3cf; border-color: rgba(143, 240, 176, .52); background: rgba(20, 40, 44, .78);
    }
    #pause-drawer .pd-bind-note { font: normal 9px monospace; color: #8ea4c7; letter-spacing: .03em; }
    #pause-drawer .pd-foot {
      margin-top: 14px; padding-top: 10px; border-top: 1px solid rgba(216, 173, 98, .16); flex-shrink: 0;
      font: normal 10px monospace; letter-spacing: .18em; color: #8ea4c7; text-align: center;
    }
    @keyframes pd-enter { from { opacity: 0; transform: translateY(8px) scale(.985); } to { opacity: 1; transform: translateY(0) scale(1); } }
  `;

  // Complete control reference across Stealth, First-Person Doom Rooms / Kill List, and Yachtmaster Boss.
  // Each item: { name, desc, kb: [keys...], kbNote?, pad: [buttons...], padNote? }
  const CONTROL_SECTIONS = [
    {
      title: 'MOVEMENT & COVER',
      items: [
        { name: 'Move', desc: 'Walk around (Arrows also work as fallback)', kb: ['WASD', 'ARROWS'], pad: ['L-STICK'] },
        { name: 'Run / Sprint', desc: 'Hold to move faster (louder footsteps)', kb: ['SHIFT'], kbNote: 'hold', pad: ['LT'], padNote: 'hold' },
        { name: 'Aim / Look', desc: 'Turn Santa, lean camera, aim weapons & FP look', kb: ['MOUSE'], pad: ['R-STICK'] },
        { name: 'Sneak / Wall Cover', desc: 'Crouch quietly or hug a wall to peek & knock', kb: ['TAB'], kbNote: 'or push wall', pad: ['PUSH WALL'] },
        { name: 'Dodge Roll / Shiv', desc: 'Evade gunfire; roll into a merc after mast cut to shiv', kb: ['R-CLICK', 'CTRL'], pad: ['LB', 'L3'] },
      ],
    },
    {
      title: 'WEAPONS & COMBAT',
      items: [
        { name: 'Fire Weapon', desc: 'Silent Night .22 in sneak · Candy-Cane Shotgun in FP · Harpoon in Boss P1', kb: ['L-CLICK'], pad: ['RT'] },
        { name: 'Reload Shotgun', desc: 'Top off the Candy-Cane Shotgun tube in First Person', kb: ['R'], kbNote: 'in FP', pad: ['—'] },
        { name: 'Sack Swing / Grab', desc: 'Bonk guards, corner ambush, drag bodies & Loaded Sack Slam', kb: ['F'], pad: ['X'] },
        { name: 'Bag Downed Guard', desc: 'Pack knocked-out guards (3 bagged = Loaded Sack Slam)', kb: ['V'], pad: ['Y'] },
        { name: 'Candy Cane / Block', desc: 'Q melee, hook, choke or bat grenades · B / Left Alt blocks & parries', kb: ['Q', 'B', 'ALT'], pad: ['B'], padNote: 'Boss P1: B/RB/RT' },
        { name: 'Throwable', desc: 'Hold to charge Coal · Frost Dust · Present Grenade (or interrogate held guard)', kb: ['E'], kbNote: 'hold', pad: ['RB'], padNote: 'Boss P2: RB/RT' },
      ],
    },
    {
      title: 'STEALTH, GADGETS & RADIO',
      items: [
        { name: 'Act / Interact', desc: 'Doors, Save Chimney, hold for objectives & planting C4 charges', kb: ['SPACE'], pad: ['A'] },
        { name: 'Gift Box', desc: 'Hide inside box; press Sack near a guard for Box Surprise', kb: ['Z'], pad: ['R3'], padNote: 'click stick' },
        { name: 'Jingle Lure / Knock', desc: 'Draw a guard over, or knock while pressed on wall cover', kb: ['G', 'J'], pad: ['D-PAD UP'] },
        { name: 'Gingerbread Cookie', desc: 'Toss to distract guard dogs in sneak · Eat (+25 HP) in FP & Boss', kb: ['X'], pad: ['D-PAD LEFT'] },
        { name: 'R.U.D.O.L.F. Lamp', desc: 'Toggle red chest lamp in blackout · 1 / H fires blinding Nose Flash', kb: ['2 / N', '1 / H'], pad: ['D-PAD RIGHT'], padNote: 'lamp' },
        { name: 'Elfcom Radio', desc: 'Advance live call or open frequency dial', kb: ['C'], pad: ['BACK'] },
      ],
    },
    {
      title: 'SYSTEM & HUD',
      items: [
        { name: 'Pause / Back', desc: 'Open or close this Field Manual & Pause menu', kb: ['ESC'], pad: ['START'] },
        { name: 'Reload Checkpoint', desc: 'Restart from last Save Chimney or checkpoint', kb: ['BACKSPACE', 'SHIFT+R'], pad: ['—'] },
        { name: 'Minimap & HUD', desc: 'M Minimap · F1/? Controls · F9 HUD mode · F8 Rain audio', kb: ['M', 'F1/?', 'F9', 'F8'], pad: ['—'] },
      ],
    },
  ];

  const esc = s => String(s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));

  function renderCaps(list, note, isLive) {
    const caps = (list || []).map(k => `<span class="pd-k">${esc(k)}</span>`).join('');
    const tail = note ? `<span class="pd-bind-note">${esc(note)}</span>` : '';
    return `<div class="pd-bind${isLive ? ' live' : ''}">${caps}${tail}</div>`;
  }

  function create(o) {
    o = o || {};
    let active = false, sel = 0, viewFilter = 'all';   // 'all' | 'kb' | 'pad'

    const style = document.createElement('style'); style.textContent = CSS; document.head.appendChild(style);
    const root = document.createElement('div'); root.id = 'pause-drawer'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true');
    document.body.appendChild(root);

    function buttons() { return [...root.querySelectorAll('.pd-btn')]; }
    function highlight() {
      const list = buttons();
      if (!list.length) return;
      sel = ((sel % list.length) + list.length) % list.length;
      list.forEach((b, i) => b.classList.toggle('sel', i === sel));
    }

    function isMuted() { return !!(o.sfx && o.sfx.isMuted && o.sfx.isMuted()); }
    function toggleAudio() {
      if (o.sfx && o.sfx.setMuted) o.sfx.setMuted(!isMuted());
      if (!isMuted() && o.sfx && o.sfx.tick) o.sfx.tick();
      sync();
    }
    function toggleMusic() {
      if (window.PortMusic && PortMusic.set) PortMusic.set(!PortMusic.on);
      o.sfx && o.sfx.tick && o.sfx.tick();
      sync();
    }
    function toggleFullscreen() {
      try {
        if (document.fullscreenElement) document.exitFullscreen && document.exitFullscreen().catch(() => {});
        else document.documentElement.requestFullscreen && document.documentElement.requestFullscreen().catch(() => {});
      } catch (_) {}
      o.sfx && o.sfx.tick && o.sfx.tick();
      setTimeout(sync, 60);
    }

    function render() {
      const prevScroll = root.querySelector('.pd-ref-scroll')?.scrollTop || 0;
      const pad = !!(o.isGamepad && o.isGamepad());
      const padConn = !!(o.isGamepadConnected && o.isGamepadConnected());
      const muted = isMuted();
      const musicOn = window.PortMusic ? !!PortMusic.on : false;
      const fs = !!document.fullscreenElement;
      const hasCp = !!(o.hasCheckpoint && o.hasCheckpoint());
      const showKb = viewFilter !== 'pad';
      const showPad = viewFilter !== 'kb';
      const single = !(showKb && showPad);
      // The Christmas Lights String (lights.js): Level 1's completion, draped under the header. Fresh bulbs (lit in the
      // last 20 s of play) pop once. No lights.js, no getCompletion, or a throw: no banner, the rest is unchanged.
      let lightsHtml = '';
      try {
        const snap = o.getCompletion && o.getCompletion();
        if (snap && window.PortLights && PortLights.renderHtml) lightsHtml = PortLights.renderHtml(snap, {variant: 'pause', pop: snap.recent || []});
      } catch (_) { lightsHtml = ''; }

      const colHeader =
        `<div class="pd-col-hdr${single ? ' single' : ''}">` +
          `<span>ACTION &amp; DESCRIPTION</span>` +
          (showKb ? `<span class="${!pad ? 'live' : ''}">KEYBOARD / MOUSE${!pad ? ' · ACTIVE' : ''}</span>` : '') +
          (showPad ? `<span class="${pad ? 'live' : ''}">CONTROLLER${pad ? ' · ACTIVE' : ''}</span>` : '') +
        `</div>`;

      const sectionsHtml = CONTROL_SECTIONS.map(sec =>
        `<div class="pd-sec">${esc(sec.title)}</div>` +
        sec.items.map(it =>
          `<div class="pd-row${single ? ' single' : ''}">` +
            `<div class="pd-act">` +
              `<span class="pd-act-name">${esc(it.name)}</span>` +
              `<span class="pd-act-desc">${esc(it.desc)}</span>` +
            `</div>` +
            (showKb ? renderCaps(it.kb, it.kbNote, !pad) : '') +
            (showPad ? renderCaps(it.pad, it.padNote, pad) : '') +
          `</div>`
        ).join('')
      ).join('');

      root.innerHTML =
        `<div class="pd-card">` +
          `<div class="pd-top">` +
            `<div>` +
              `<div class="pd-eyebrow"><i></i>TACTICAL STANDBY // OPERATION LITTLE ST. NICK</div>` +
              `<h2 class="pd-title">OPERATION PAUSED</h2>` +
            `</div>` +
            `<div class="pd-eyebrow">${esc(pad ? 'CONTROLLER ACTIVE' : 'KEYBOARD & MOUSE ACTIVE')}</div>` +
          `</div>` +
          lightsHtml +
          `<div class="pd-grid">` +
            `<div class="pd-actions">` +
              `<button type="button" class="pd-btn pd-btn-primary" data-act="resume"><span>RESUME OPERATION</span><span class="pd-badge">${pad ? 'START' : 'ESC'}</span></button>` +
              `<button type="button" class="pd-btn" data-act="audio"><span>AUDIO</span><span class="pd-badge ${muted ? 'off' : 'on'}">${muted ? 'MUTED' : 'ON'}</span></button>` +
              `<button type="button" class="pd-btn" data-act="music"><span>MUSIC</span><span class="pd-badge ${musicOn ? 'on' : 'off'}">${musicOn ? 'ON' : 'OFF'}</span></button>` +
              `<button type="button" class="pd-btn" data-act="controls"><span>CONTROLS</span><span class="pd-badge ${pad && !padConn ? 'off' : 'on'}">${pad ? (padConn ? 'CONTROLLER' : 'PAD (WAIT)') : 'KB + MOUSE'}</span></button>` +
              `<button type="button" class="pd-btn" data-act="fullscreen"><span>FULLSCREEN</span><span class="pd-badge ${fs ? 'on' : ''}">${fs ? 'ON' : 'OFF'}</span></button>` +
              (hasCp ? `<button type="button" class="pd-btn pd-btn-danger" data-act="restart"><span>RESTART CHECKPOINT</span><span class="pd-badge">LOAD</span></button>` : '') +
            `</div>` +
            `<div class="pd-ref">` +
              `<div class="pd-ref-head">` +
                `<span>FIELD MANUAL · CONTROLS &amp; BINDINGS</span>` +
                `<div class="pd-tabs" role="tablist" aria-label="Control bindings view">` +
                  `<button type="button" class="pd-tab${viewFilter === 'all' ? ' active' : ''}" data-filter="all">ALL</button>` +
                  `<button type="button" class="pd-tab${viewFilter === 'kb' ? ' active' : ''}" data-filter="kb">KB + MOUSE</button>` +
                  `<button type="button" class="pd-tab${viewFilter === 'pad' ? ' active' : ''}" data-filter="pad">CONTROLLER</button>` +
                `</div>` +
              `</div>` +
              colHeader +
              `<div class="pd-ref-scroll">${sectionsHtml}</div>` +
            `</div>` +
          `</div>` +
          `<div class="pd-foot">${pad ? 'D-PAD NAVIGATE · A SELECT · B / START RESUME' : '↑/↓ NAVIGATE · ENTER SELECT · ESC RESUME'}</div>` +
        `</div>`;

      const actMap = {
        resume: () => close(),
        audio: () => toggleAudio(),
        music: () => toggleMusic(),
        controls: () => { o.toggleControls && o.toggleControls(); o.sfx && o.sfx.tick && o.sfx.tick(); sync(); },
        fullscreen: () => toggleFullscreen(),
        restart: () => { close(); o.restartCheckpoint && o.restartCheckpoint(); },
      };
      const menuCue = () => { if (!o.sfx) return; if (o.sfx.menuHo) o.sfx.menuHo(); else if (o.sfx.tick) o.sfx.tick(); };
      buttons().forEach((b, i) => {
        b.addEventListener('mouseenter', () => { if (sel !== i) { sel = i; highlight(); menuCue(); } });
        b.addEventListener('click', () => { const fn = actMap[b.dataset.act]; if (fn) fn(); b.blur(); });
      });
      root.querySelectorAll('.pd-tab').forEach(tab => {
        tab.addEventListener('click', () => {
          viewFilter = tab.dataset.filter || 'all';
          o.sfx && o.sfx.tick && o.sfx.tick();
          render();
          tab.blur();
        });
      });
      const scroller = root.querySelector('.pd-ref-scroll');
      if (scroller && prevScroll) scroller.scrollTop = prevScroll;
      highlight();
    }

    function canOpen() { return !active && (!o.canOpen || !!o.canOpen()); }
    function open() {
      if (!canOpen()) return false;
      active = true; sel = 0;
      o.onOpen && o.onOpen();
      render();
      root.classList.add('open');
      o.sfx && o.sfx.tick && o.sfx.tick();
      return true;
    }
    function close() {
      if (!active) return false;
      active = false;
      root.classList.remove('open');
      o.sfx && o.sfx.tick && o.sfx.tick();
      o.onClose && o.onClose();
      return true;
    }
    function toggle() { return active ? close() : open(); }
    function sync() { if (active) render(); }

    root.addEventListener('click', e => { if (e.target === root) close(); });
    document.addEventListener('fullscreenchange', () => { if (active) sync(); });

    // Capture all non-browser keys while the pause drawer is open so nothing underneath receives them.
    window.addEventListener('keydown', e => {
      if (!active || e.ctrlKey || e.metaKey || e.altKey || /^F\d+$/.test(e.code)) return;
      e.stopImmediatePropagation(); e.preventDefault();
      if (e.repeat) return;
      if (e.code === 'Escape') { close(); return; }
      if (e.code === 'ArrowUp' || e.code === 'ArrowLeft') { sel--; highlight(); o.sfx && (o.sfx.menuHo ? o.sfx.menuHo() : o.sfx.tick && o.sfx.tick()); return; }
      if (e.code === 'ArrowDown' || e.code === 'ArrowRight') { sel++; highlight(); o.sfx && (o.sfx.menuHo ? o.sfx.menuHo() : o.sfx.tick && o.sfx.tick()); return; }
      if (e.code === 'Enter' || e.code === 'Space') { const b = buttons()[sel]; if (b) b.click(); }
    }, true);

    return {
      get active() { return active; },
      get root() { return root; },
      canOpen, open, close, toggle, sync,
    };
  }

  const api = {
    create(o) { return (api.current = create(o || {})); },
    current: null,
  };
  return api;
}());
