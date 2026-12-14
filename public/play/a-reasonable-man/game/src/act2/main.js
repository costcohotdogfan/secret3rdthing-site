// Act 2 bootstrap & wiring. Owns: data loading, the Act 1 handoff, the Lot 14B compound map,
// the narration/choices box, clock + cash badges, music, and the hand-off to the Bay 2 bench.
// The room, spreadsheet, and floating windows are separate views:
//
//   RoomView      src/act2/room.js       King's Quest-style room + hotspots
//   Sheet2View    src/act2/sheet2.js     CalcPro 98 tabs (Materials / Cash / quiet ending tab)
//   FundView      src/act2/fund.js       NeighborPitch page (state.panel === 'fund')
//   SupplierView  src/act2/suppliers.js  Phone ordering (state.panel === 'suppliers')
//   DozerWorkshop src/act2/workshop.js   The Bay 2 bench, opened from the ending tab; leaves for Act 3
//
// Every view gets render(state, engine) on each engine emit and talks back only through engine methods.

import { Act2Engine, formatClock, formatMoney } from './engine.js';
import { loadHandoff } from './handoff.js';
import { RoomView } from './room.js';
import { Sheet2View } from './sheet2.js';
import { FundView } from './fund.js';
import { SupplierView } from './suppliers.js';
import { GigPhotoView } from './gig_photo.js';
import { DozerWorkshop, withWorkshopDefaults } from './workshop.js';
import { BAYER2, PixelBuf, cel, rgb } from './workshop/cel.js';
import { SynthScore } from '../music.js';

const MAP_W = 320;
const MAP_H = 62;

async function loadJson(path) {
  const resp = await fetch(path, { cache: 'no-store' });
  if (!resp.ok) throw new Error(`Failed to load ${path}: ${resp.status}`);
  return resp.json();
}

/* ------------------------------------------------------------------------------------------------
 * Lot 14B Compound Map (2B 16-bit SNES pixel diorama strip above the walkable room)
 * ---------------------------------------------------------------------------------------------- */

class CompoundMapView {
  constructor(container, badgeEl, onSelectRoom) {
    this.container = container;
    this.badgeEl = badgeEl;
    this.onSelectRoom = onSelectRoom;
    this.buildings = new Map();
    this.canvas = null;
    this.ctx = null;
    this.buf = new PixelBuf(MAP_W, MAP_H);
    this.lastEnded = null;
    this.build();
  }

  paintScene(ended) {
    const b = this.buf;
    b.clear();
    const INK = rgb(cel.ink);
    const WALL_S = rgb(cel.wallShadow);
    const WALL = rgb(cel.wall);
    const WALL_L = rgb(cel.wallLight);
    const STEEL_D = rgb(cel.steelDark);
    const STEEL = rgb(cel.steel);
    const STEEL_L = rgb(cel.steelLight);
    const EDGE = rgb(cel.edge);
    const CYAN = rgb(cel.cyan);
    const CYAN_B = rgb(cel.cyanBright);
    const TUNG = rgb(cel.tungsten);
    const CHEST = rgb(cel.chest);
    const CHEST_L = rgb(cel.chestLight);
    const PAINT_D = rgb(cel.paintDark);
    const PAINT = rgb(cel.paint);
    const PAINT_L = rgb(cel.paintLight);
    const RED_STUB = [214, 68, 56];

    // Base dark twilight survey ground + faint pixel survey grid
    b.fillRect(0, 0, MAP_W, MAP_H, [18, 23, 35]);
    for (let x = 10; x < MAP_W; x += 10) b.line(x, 0, x, MAP_H - 1, [24, 31, 46]);
    for (let y = 10; y < MAP_H; y += 10) b.line(0, y, MAP_W - 1, y, [24, 31, 46]);

    // ---- LOT 12A: MARROW READY-MIX ----
    b.fillRect(2, 3, 79, 56, WALL_S);
    b.strokeRect(2, 3, 79, 56, INK);
    b.fillRect(5, 11, 73, 45, [28, 36, 54]);
    b.strokeRect(5, 11, 73, 45, STEEL_D);
    // Aggregate pile
    b.fillEllipse(18, 44, 10, 6, STEEL_D);
    b.fillEllipse(17, 43, 6, 4, STEEL);
    b.fillEllipse(15, 42, 3, 2, STEEL_L);
    b.strokeCircle(18, 44, 6.5, INK);
    // Rock crusher & conveyor
    b.line(23, 42, 42, 27, STEEL, 3);
    b.line(23, 42, 42, 27, INK, 1);
    b.fillRect(9, 26, 16, 11, STEEL);
    b.fillRect(11, 28, 12, 6, WALL_S);
    b.strokeRect(9, 26, 16, 11, INK);
    // Batching silo
    b.fillEllipse(58, 48, 11, 4, INK);
    b.fillRect(49, 18, 18, 29, STEEL);
    b.fillRect(50, 19, 4, 27, STEEL_L);
    b.fillRect(63, 19, 3, 27, STEEL_D);
    b.strokeRect(49, 18, 18, 29, INK);
    b.fillEllipse(58, 18, 9, 3, STEEL);
    b.fillEllipse(58, 18, 3, 2, STEEL_D);
    b.line(68, 18, 68, 47, INK);
    for (let ly = 21; ly < 46; ly += 4) b.line(66, ly, 68, ly, INK);

    // ---- LOT 14B COMPOUND ----
    b.fillRect(84, 3, 178, 56, [30, 38, 56]);
    for (let py = 4; py < 58; py++) {
      for (let px = 85; px < 261; px++) {
        if (((px * 7 + py * 13) & 15) === 0) b.setPx(px, py, WALL_L);
      }
    }
    // Property line dashes
    for (let x = 84; x < 262; x += 6) {
      b.line(x, 3, Math.min(261, x + 3), 3, STEEL_D);
      b.line(x, 58, Math.min(261, x + 3), 58, STEEL_D);
    }
    // Chain-link fence between Ready-Mix and Lot 14B
    b.line(82, 3, 82, 58, INK);
    for (let fy = 5; fy <= 57; fy += 7) {
      b.fillRect(81, fy, 3, 2, STEEL_L);
    }
    // Gravel footpath between House and Bay 2 (40 ft)
    for (let fx = 148; fx < 182; fx += 5) {
      b.fillRect(fx, 31, 3, 2, STEEL);
    }

    // ---- HARVEY'S HOUSE ----
    b.fillRect(97, 15, 52, 34, INK);
    b.fillRect(95, 13, 52, 34, PAINT);
    b.ditherRect(96, 14, 50, 15, [PAINT_L, PAINT], (_px, py) => (py - 14) / 15);
    b.fillRect(96, 30, 50, 16, PAINT_D);
    for (let sx = 98; sx < 145; sx += 5) {
      b.line(sx, 32, sx, 44, [82, 42, 26]);
    }
    b.line(95, 30, 146, 30, INK);
    b.line(95, 29, 146, 29, PAINT_L);
    b.strokeRect(95, 13, 52, 34, INK);
    // Chimney
    b.fillRect(102, 17, 7, 6, CHEST);
    b.fillRect(103, 18, 2, 4, CHEST_L);
    b.fillRect(104, 19, 3, 2, INK);
    b.strokeRect(102, 17, 7, 6, INK);
    // Porch step toward shop + warm window glint
    b.fillRect(147, 27, 3, 9, TUNG);
    b.strokeRect(147, 27, 3, 9, INK);
    b.fillRect(145, 39, 1, 4, TUNG);

    // ---- BAY 2 AUTO BODY & MUFFLER SHOP ----
    b.fillRect(184, 14, 69, 36, INK);
    b.fillRect(182, 12, 69, 36, STEEL_D);
    for (let rx = 183; rx < 250; rx += 4) {
      b.line(rx, 13, rx, 46, STEEL);
      b.line(rx + 1, 13, rx + 1, 46, WALL_L);
    }
    b.strokeRect(182, 12, 69, 36, INK);
    // Skylights
    for (const skX of [189, 206]) {
      b.fillRect(skX, 15, 12, 4, CYAN);
      b.fillRect(skX + 1, 16, 4, 2, CYAN_B);
      b.strokeRect(skX, 15, 12, 4, INK);
    }
    // East bay door (warm tungsten glow when open, dark steel shutter when down)
    if (ended) {
      b.fillRect(249, 21, 3, 19, WALL);
      for (let sy = 22; sy < 39; sy += 3) b.line(249, sy, 251, sy, INK);
    } else {
      b.fillRect(249, 21, 3, 19, TUNG);
      b.line(250, 22, 250, 38, EDGE);
      for (let py = 20; py < 41; py++) {
        for (let px = 252; px < 260; px++) {
          const dist = (px - 252) / 8;
          if ((1 - dist) * 0.65 > ((BAYER2[py & 1][px & 1] + 0.5) / 4)) b.setPx(px, py, TUNG, 160);
        }
      }
    }
    b.strokeRect(249, 21, 3, 19, INK);

    // ---- MILL RD + 12" SEWER MAIN + 22-FT STUB ----
    b.fillRect(282, 0, 34, MAP_H, [24, 29, 41]);
    b.line(282, 0, 282, MAP_H - 1, STEEL_D);
    b.line(315, 0, 315, MAP_H - 1, STEEL_D);
    for (let ry = 2; ry < MAP_H; ry += 7) b.line(299, ry, 299, Math.min(MAP_H - 1, ry + 3), TUNG);
    for (let sy = 1; sy < MAP_H; sy += 6) b.line(288, sy, 288, Math.min(MAP_H - 1, sy + 3), CYAN);
    // Dashed 22-ft red stub
    for (let sx = 253; sx < 287; sx += 5) b.line(sx, 31, Math.min(286, sx + 2), 31, RED_STUB, 2);
    b.fillRect(286, 29, 5, 5, INK);
    b.fillRect(287, 30, 3, 3, CYAN_B);

    // ---- BAYER CEMENT DUST PLUMES ----
    const plumes = [
      [69, 18, 9, 4],
      [79, 25, 10, 4],
      [82, 39, 8, 3],
      [73, 48, 8, 3],
    ];
    for (const [cx, cy, rx, ry] of plumes) {
      b.fillEllipse(cx, cy, rx, ry, (px, py) => ((px + py) & 1 ? EDGE : STEEL_L), 145);
    }

    if (this.ctx) {
      this.ctx.imageSmoothingEnabled = false;
      b.blitTo(this.ctx, MAP_W, MAP_H);
    }
  }

  makeBuildingBtn(roomId, label, boxPct) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'compound-building';
    btn.dataset.roomTarget = roomId;
    btn.setAttribute('aria-label', label);
    btn.style.left = `${boxPct.left}%`;
    btn.style.top = `${boxPct.top}%`;
    btn.style.width = `${boxPct.width}%`;
    btn.style.height = `${boxPct.height}%`;
    btn.addEventListener('click', () => this.onSelectRoom(roomId));

    const nameEl = document.createElement('span');
    nameEl.className = 'bldg-plate';
    nameEl.textContent = boxPct.title;

    const pin = document.createElement('span');
    pin.className = 'bldg-you-pin';
    pin.textContent = 'HERE';

    btn.append(nameEl, pin);
    this.buildings.set(roomId, btn);
    return btn;
  }

  build() {
    if (!this.container) return;
    const canvas = document.createElement('canvas');
    canvas.className = 'compound-canvas';
    canvas.width = MAP_W;
    canvas.height = MAP_H;
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', "Lot 14B compound map showing Marrow Ready-Mix, Harvey's House, Bay 2 Shop, and the 22-foot unapproved sewer stub to Mill Road");
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');

    const readyMixTag = document.createElement('span');
    readyMixTag.className = 'compound-tag compound-tag-plant';
    readyMixTag.textContent = 'LOT 12A · READY-MIX';

    const stubTag = document.createElement('span');
    stubTag.className = 'compound-tag compound-tag-stub';
    stubTag.textContent = '22 ft UNAPPROVED';

    const roadTag = document.createElement('span');
    roadTag.className = 'compound-tag compound-tag-road';
    roadTag.textContent = 'MILL RD · 12" SEWER';

    const houseBtn = this.makeBuildingBtn('house', "Go to Harvey's House", {
      left: (94 / MAP_W) * 100,
      top: (11 / MAP_H) * 100,
      width: (56 / MAP_W) * 100,
      height: (40 / MAP_H) * 100,
      title: "HARVEY'S HOUSE",
    });

    const shopBtn = this.makeBuildingBtn('shop', 'Go to Bay 2 — Auto Body & Muffler Shop', {
      left: (180 / MAP_W) * 100,
      top: (10 / MAP_H) * 100,
      width: (74 / MAP_W) * 100,
      height: (42 / MAP_H) * 100,
      title: 'BAY 2 · SHOP',
    });

    this.container.textContent = '';
    this.container.append(canvas, readyMixTag, stubTag, roadTag, houseBtn, shopBtn);
    this.paintScene(false);
    this.lastEnded = false;
  }

  render(state) {
    const ended = Boolean(state.ended);
    if (this.lastEnded !== ended) {
      this.paintScene(ended);
      this.lastEnded = ended;
    }
    for (const [roomId, btn] of this.buildings.entries()) {
      const active = state.room === roomId;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    }
    if (this.badgeEl) {
      if (ended) this.badgeEl.textContent = 'Bay 2 · Door Down';
      else this.badgeEl.textContent = state.room === 'shop' ? 'At: Bay 2 Shop' : 'At: Residence';
    }
  }
}

/* ------------------------------------------------------------------------------------------------
 * Bootstrap
 * ---------------------------------------------------------------------------------------------- */

async function boot() {
  const [act2Data, roomsData, bureaucracyData] = await Promise.all([
    loadJson('data/act2.json'),
    loadJson('data/act2_rooms.json'),
    loadJson('data/bureaucracy.json'),
  ]);

  // Bench options (front rigs, plate layouts, ports, mounts) ride along with the Act 2 data.
  withWorkshopDefaults(act2Data);

  const handoff = loadHandoff(act2Data.meta.handoffStorageKey);
  const engine = new Act2Engine(act2Data, bureaucracyData.materialsTab.rows, handoff);
  window.__ARM2__ = engine;

  const music = new SynthScore();
  music.configureSoundtrack(bureaucracyData.soundtrack);
  window.__ARM_MUSIC__ = music;
  const unlockAudio = () => {
    music.unlock();
    music.setIntensity(engine.handoff.rejections || 0, bureaucracyData.meta.endThreshold, 'materials');
  };
  window.addEventListener('pointerdown', unlockAudio, { once: true });
  window.addEventListener('keydown', unlockAudio, { once: true });
  engine.onSfx((kind) => music.sfx(kind));

  const els = {
    compoundMap: document.getElementById('compound-map'),
    compoundLocBadge: document.getElementById('compound-loc-badge'),
    roomTitlebar: document.getElementById('room-titlebar'),
    clockBadge: document.getElementById('clock-badge'),
    cashBadge: document.getElementById('cash-badge'),
    roomContainer: document.getElementById('room-container'),
    speaker: document.getElementById('narration-speaker'),
    text: document.getElementById('narration-text'),
    choices: document.getElementById('narration-choices'),
    outcome: document.getElementById('narration-outcome'),
    marksStrip: document.getElementById('marks-strip'),
    btnMusic: document.getElementById('btn-music'),
    btnTownMap: document.getElementById('btn-town-map'),
    townMapWindow: document.getElementById('town-map-window'),
    btnTownMapClose: document.getElementById('btn-town-map-close'),
    townMapImg: document.getElementById('town-map-img'),
    gigPhotoOverlay: document.getElementById('gig-photo-overlay'),
    sheetTitle: document.getElementById('sheet-window-title'),
    toolbarLeft: document.getElementById('toolbar-left'),
    toolbarRight: document.getElementById('toolbar-right'),
    cellRef: document.getElementById('cell-ref'),
    formulaInput: document.getElementById('formula-input'),
    table: document.getElementById('sheet-table'),
    head: document.getElementById('sheet-head'),
    body: document.getElementById('sheet-body'),
    sheetTabs: document.getElementById('sheet-tabs'),
    statusLeft: document.getElementById('status-left'),
    statusMid: document.getElementById('status-mid'),
    statusRight: document.getElementById('status-right'),
    fundWindow: document.getElementById('fund-window'),
    supplierWindow: document.getElementById('supplier-window'),
    workshop: document.getElementById('welding-montage'),
    cutlistActionBar: document.getElementById('cutlist-action-bar'),
    actCurtain: document.getElementById('act-curtain'),
  };

  // Smooth dusk fade-in when arriving from Act 1 ("Lock up the shop and go home")
  try {
    const incoming = sessionStorage.getItem('arm.transition');
    if (incoming) {
      sessionStorage.removeItem('arm.transition');
      const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      if (!reduced && els.actCurtain) {
        els.actCurtain.dataset.tone = incoming;
        els.actCurtain.classList.add('is-visible');
        requestAnimationFrame(() => requestAnimationFrame(() => {
          els.actCurtain.classList.remove('is-visible');
        }));
      }
    }
  } catch (_) { /* sessionStorage optional */ }

  els.sheetTitle.textContent = `CalcPro 98 — ${act2Data.meta.workbookName}`;
  els.btnMusic.addEventListener('click', () => {
    const on = music.toggle();
    els.btnMusic.textContent = `Music: ${on ? 'ON' : 'OFF'}`;
  });

  const navigateCompoundRoom = (roomId) => {
    if (engine.state.ended) return;
    if (engine.state.room === roomId) {
      if (engine.state.panel) engine.closePanel();
      return;
    }
    if (typeof engine.goToRoom === 'function') {
      engine.goToRoom(roomId);
      return;
    }
    // Graceful fallback if goToRoom is not defined on engine
    const doorId = roomId === 'shop' ? 'front_door' : 'office_door';
    if (engine.interact?.(doorId)) engine.choose?.('exit');
  };

  const compoundMapView = new CompoundMapView(els.compoundMap, els.compoundLocBadge, navigateCompoundRoom);
  // The man on the hoist pendant is drawn from the same colours as everywhere else he appears.
  const workshop = new DozerWorkshop(els.workshop, engine, music, { look: bureaucracyData.protagonist?.look });
  const roomView = new RoomView(els.roomContainer, roomsData, {
    onInteract: (itemId) => engine.interact(itemId),
  });
  const sheetView = new Sheet2View(els, engine);
  const fundView = new FundView(els.fundWindow, engine);
  const supplierView = new SupplierView(els.supplierWindow, engine);
  const gigPhotoView = new GigPhotoView(els.gigPhotoOverlay, els.marksStrip, engine);
  window.__ARM2_ROOM__ = roomView;
  window.__ARM2_WORKSHOP__ = workshop;

  const isTownMapOpen = () => Boolean(els.townMapWindow && !els.townMapWindow.classList.contains('hidden'));
  const openTownMap = () => {
    if (!els.townMapWindow) return;
    if (els.townMapImg && !els.townMapImg.getAttribute('src')) {
      els.townMapImg.src = 'assets/maps/map_pause_tourism_level.png';
    }
    els.townMapWindow.classList.remove('hidden');
    if (els.btnTownMap) els.btnTownMap.setAttribute('aria-pressed', 'true');
  };
  const closeTownMap = () => {
    if (!els.townMapWindow) return;
    els.townMapWindow.classList.add('hidden');
    if (els.btnTownMap) els.btnTownMap.setAttribute('aria-pressed', 'false');
  };
  const toggleTownMap = () => (isTownMapOpen() ? closeTownMap() : openTownMap());

  if (els.btnTownMap) els.btnTownMap.addEventListener('click', toggleTownMap);
  if (els.btnTownMapClose) els.btnTownMapClose.addEventListener('click', closeTownMap);

  // Keys 1-9 pick a narration choice; Escape closes a floating window or steps back from a hotspot.
  // While the bench is open the keyboard is the bench's.
  window.addEventListener('keydown', (e) => {
    if (workshop.isOpen) return;
    if (engine.state.pendingPhoto) {
      if (e.key === 'Escape' || e.key === 'Enter') {
        e.preventDefault();
        engine.dismissPhoto();
      }
      return;
    }
    if (isTownMapOpen()) {
      if (e.key === 'Escape' || e.key === 'm' || e.key === 'M') {
        e.preventDefault();
        closeTownMap();
      }
      return;
    }
    if ((e.key === 'm' || e.key === 'M') && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const tag = document.activeElement?.tagName;
      if (tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') {
        e.preventDefault();
        toggleTownMap();
        return;
      }
    }
    if (e.key === 'Escape') {
      if (engine.state.panel) engine.closePanel();
      else engine.clearFocus();
      return;
    }
    const focus = engine.state.focus;
    if (!focus || engine.state.panel) return;
    const n = Number(e.key);
    if (n >= 1 && n <= focus.options.length) {
      e.preventDefault();
      engine.choose(focus.options[n - 1].id);
    }
  });

  function renderNarration(state) {
    const room = act2Data.rooms[state.room];
    els.roomTitlebar.textContent = room ? room.name : '';
    els.clockBadge.textContent = `Day ${state.day} · ${formatClock(state.minute)}`;
    els.cashBadge.textContent = `Cash on hand: ${formatMoney(state.cash)}`;

    const msg = state.lastMessage || {};
    els.speaker.textContent = msg.speaker || '';
    els.text.textContent = msg.text || '';
    els.text.dataset.kind = msg.kind || 'look';

    els.choices.innerHTML = '';
    if (state.focus && state.focus.options.length) {
      els.choices.classList.remove('hidden');
      state.focus.options.forEach((opt, idx) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `choice-btn${opt.enabled ? '' : ' is-locked'}`;
        btn.dataset.optionId = opt.id;
        btn.setAttribute('aria-disabled', String(!opt.enabled));
        const num = document.createElement('span');
        num.className = 'choice-num';
        num.textContent = `${idx + 1}.`;
        const body = document.createElement('span');
        body.className = 'choice-body';
        body.textContent = opt.label;
        btn.append(num, body);
        btn.addEventListener('click', () => engine.choose(opt.id));
        els.choices.appendChild(btn);
      });
    } else {
      els.choices.classList.add('hidden');
    }

    // Put "Start on the cut list" right beneath the Cut List sheet itself (where the player is already looking)
    if (els.cutlistActionBar) {
      const showBenchBtn = Boolean(state.ended && state.activeTab === 'ending' && act2Data.ending?.handoff?.targetUrl);
      els.cutlistActionBar.classList.toggle('hidden', !showBenchBtn);
      if (showBenchBtn) {
        let btn = document.getElementById('btn-open-bay-door');
        if (!btn) {
          btn = document.createElement('button');
          btn.id = 'btn-open-bay-door';
          btn.type = 'button';
          btn.className = 'btn-98 cutlist-start-btn';
          btn.addEventListener('click', () => {
            closeTownMap();
            workshop.open(act2Data.ending.handoff.targetUrl);
          });
          els.cutlistActionBar.replaceChildren(btn);
        }
        btn.textContent = act2Data.workshop.benchLabel || act2Data.ending.handoff.buttonLabel;
      } else {
        els.cutlistActionBar.replaceChildren();
      }
    }

    if (msg.outcome) {
      els.outcome.classList.remove('hidden');
      els.outcome.textContent = msg.outcome;
    } else {
      els.outcome.classList.add('hidden');
    }
  }

  // Act 3 reads the saved result. It is rewritten on every change after the door comes down, so the
  // build chosen at the bench is always the one that is saved.
  let storage = null;
  try {
    storage = window.localStorage;
  } catch (_) { /* storage is optional */ }
  engine.subscribe((state) => {
    document.body.classList.toggle('act2-ended', state.ended);
    compoundMapView.render(state);
    renderNarration(state);
    roomView.render(state, engine);
    sheetView.render(state, engine);
    fundView.render(state, engine);
    supplierView.render(state, engine);
    gigPhotoView.render(state, engine);
    if (state.ended) {
      engine.saveResult(storage);
      engine.saveState(storage); // so "Rebuild in Bay 2" from Act 3 comes back to this bench, not to the front door
    }
  });

  engine.emit();

  // Back from Act 3 (act2.html#bench): everything as it was left, standing at the bench. If there is
  // nothing saved, or it no longer fits the data, this is simply Act 2 from the start.
  const resumeHash = act2Data.ending?.handoff?.resumeHash;
  if (resumeHash && new URLSearchParams(window.location.hash.slice(1)).has(resumeHash)) {
    try {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    } catch (_) { /* history is optional */ }
    if (engine.loadState(storage)) workshop.open(act2Data.ending.handoff.targetUrl);
  }
}

boot().catch((err) => {
  console.error(err);
  document.body.innerHTML = `<pre style="color:#fff;padding:16px">Failed to start A Reasonable Man — Act 2:\n${err.message}</pre>`;
});
