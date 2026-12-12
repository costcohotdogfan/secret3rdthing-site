// lights.js: the Christmas Lights String, Level 1's completion at a glance.
// 13 bulbs on one draped cord, each one a thing to find or do on the boat:
//   5 red    Doom Rooms        PortDoomRooms.current.progress() if doomrooms.js has it, else the doom_<id>_clear flags.
//                              THE GALLEY is the Head Chef's (galleychef.js): doomrooms.js leaves it out of progress()
//                              while he owns the room, so its bulb is kept here and lit by galley_chef_down (OWNED below)
//   4 gold   Golden Ornaments  Saves.ornaments() (they stay found across deaths, loads and browser restarts)
//   1 ice    Deck 2 VIP Vault  the Silent Night Mk.II case (combat.js's PISTOL_UPGRADE.flag, 'pistol_upgraded')
//   3 green  Mission beats     records_searched, rudolph_on, mast_cut
// Unlit is smoked glass with a hint of its colour; lit glows. Look only: nothing here changes the game.
//   PortLights.snapshot(flags)          the 13 bulbs as they stand ({bulbs, cats, lit, total, pct, mask, full})
//   PortLights.renderHtml(snap, opts)   the string as HTML / inline SVG (opts.variant: 'pause' | 'end' | 'mini')
//   PortLights.create({flags, getHudMode, isHidden, sfx, parent})
//       the slim live strand under the health bar ('full' HUD only). update() once a frame: it reads the
//       state 4 times a second and touches the DOM only when a bulb or its own visibility changes.
// Every module it reads is optional: a missing one leaves its bulbs dark, never an error.
window.PortLights = (function () {
  'use strict';

  const CATS = {
    doom: {label: 'DOOM ROOMS', short: 'DOOM', kind: 'DOOM ROOM', glass: '#ff2e44', core: '#ffd3d8', halo: 'rgba(255, 46, 68, .62)', dim: '#5a1820'},
    orn: {label: 'ORNAMENTS', short: 'ORN', kind: 'GOLDEN ORNAMENT', glass: '#ffbf2e', core: '#fff3c8', halo: 'rgba(255, 190, 46, .62)', dim: '#5a4214'},
    vip: {label: 'VIP VAULT', short: 'VIP', kind: 'DECK 2 VIP VAULT', glass: '#4fe6ff', core: '#e6fdff', halo: 'rgba(79, 230, 255, .62)', dim: '#164a56'},
    mission: {label: 'MISSION', short: 'MSN', kind: 'MISSION', glass: '#26dd72', core: '#d2ffe4', halo: 'rgba(38, 221, 114, .6)', dim: '#14482a'},
  };
  const ORDER = ['doom', 'orn', 'vip', 'mission'];

  // The floor's five Doom Rooms (doomrooms.js ROOMS plus the Dock Manager's setpiece), in the order he meets them.
  const DOOM = [
    {id: 'depot_office', name: 'DEPOT OFFICE'},
    {id: 'records_ambush', name: 'RECORDS AMBUSH'},
    {id: 'dock_manager', name: "DOCK MANAGER'S OFFICE"},
    {id: 'yacht_salon', name: 'THE SALON'},
    {id: 'yacht_galley', name: 'THE GALLEY'},
  ];
  // A Doom Room another module has taken over. galleychef.js runs the galley as the Head Chef's knife fight
  // (PortGalleyChef.ownsGalley), so doomrooms.js never clears it and does not even list it. Its bulb stays on the string
  // all the same: `lit` are the flags that light it, `extra` a flag its tooltip mentions (the Provision Receipt).
  const OWNED = {
    yacht_galley: {lit: ['galley_chef_down'], boss: 'HEAD CHEF', extra: {flag: 'galley_receipt_found', text: 'RECEIPT FOUND'}},
  };
  // ornaments.js PLACES on floor 1. hint: what the unlit bulb says (no spoiler, just which part of the boat)
  const ORNAMENTS = [
    {id: 'go_depot', name: 'DEPOT BARREL MAZE', hint: 'SOMEWHERE IN THE DEPOT'},
    {id: 'go_mast', name: 'MAST YARD CORNER', hint: 'SOMEWHERE NEAR THE MAST'},
    {id: 'go_salon', name: 'LOWER-DECK SALON', hint: 'SOMEWHERE BELOW DECKS'},
    {id: 'go_engine', name: 'ENGINE ROOM', hint: 'SOMEWHERE DOWN IN THE ENGINES'},
  ];
  const MISSION = [
    {id: 'records_searched', name: 'SEARCH THE RECORDS ROOM'},
    {id: 'rudolph_on', name: 'RUDOLPH PROTOCOL'},
    {id: 'mast_cut', name: 'CUT THE RADIO MAST'},
  ];
  const vipFlag = () => (window.PortCombat && PortCombat.PISTOL_UPGRADE && PortCombat.PISTOL_UPGRADE.flag) || 'pistol_upgraded';

  const esc = s => String(s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const has = (flags, k) => { try { return !!(flags && flags.has && flags.has(k)); } catch (_) { return false; } };

  function doomRooms(flags) {
    let prog = null;
    try { const cur = window.PortDoomRooms && PortDoomRooms.current; prog = cur && typeof cur.progress === 'function' ? cur.progress() : null; } catch (_) { prog = null; }
    const known = (window.PortDoomRooms && Array.isArray(PortDoomRooms.ROOMS)) ? PortDoomRooms.ROOMS : [];
    const flagged = id => has(flags, 'doom_' + id + '_clear') || has(flags, 'doom_cleared_' + id) || has(flags, 'doom_' + id + '_cleared') ||
      !!(OWNED[id] && OWNED[id].lit.some(f => has(flags, f)));
    const nameOf = (id, given) => {
      const fixed = DOOM.find(d => d.id === id);
      const r = known.find(k => k && k.id === id);
      return String(given || (fixed && fixed.name) || (r && (r.name || r.title)) || id.replace(/_/g, ' ')).toUpperCase();
    };
    const live = !!(prog && Array.isArray(prog.rooms) && prog.rooms.length);
    const list = live ? prog.rooms.slice() : DOOM;
    // An owned room progress() left out goes back in where DOOM has it: after the last of the rooms before it that is
    // listed (the galley after the salon), so the string keeps its 13 bulbs and their order whoever runs the room.
    if (live) for (const id of Object.keys(OWNED)) {
      if (list.some(r => r && r.id === id)) continue;
      const at = DOOM.findIndex(d => d.id === id);
      if (at < 0) continue;
      let after = -1;
      for (let i = 0; i < at; i++) { const j = list.findIndex(r => r && r.id === DOOM[i].id); if (j > after) after = j; }
      list.splice(after + 1, 0, {id, name: null, cleared: false});
    }
    return list.map(r => {
      const own = OWNED[r.id] || null, lit = !!r.cleared || flagged(r.id);
      const bulb = {id: r.id, name: nameOf(r.id, live ? r.name : null), lit};
      if (own) { bulb.boss = own.boss; if (own.extra && has(flags, own.extra.flag)) bulb.extra = own.extra.text; }
      return bulb;
    });
  }

  function ornamentIds() {
    try { return window.Saves && Saves.ornaments ? new Set(Saves.ornaments()) : new Set(); } catch (_) { return new Set(); }
  }

  // The string as it stands.
  function snapshot(flags) {
    const bulbs = [];
    for (const r of doomRooms(flags)) bulbs.push({cat: 'doom', id: r.id, name: r.name, lit: r.lit, boss: r.boss, extra: r.extra});
    const found = ornamentIds();
    for (const g of ORNAMENTS) bulbs.push({cat: 'orn', id: g.id, name: g.name, hint: g.hint, lit: found.has(g.id)});
    bulbs.push({cat: 'vip', id: 'vip_vault', name: 'SILENT NIGHT MK.II', lit: has(flags, vipFlag())});
    for (const m of MISSION) bulbs.push({cat: 'mission', id: m.id, name: m.name, lit: has(flags, m.id)});
    const cats = {};
    for (const c of ORDER) cats[c] = {lit: 0, total: 0};
    for (const b of bulbs) { cats[b.cat].total++; if (b.lit) cats[b.cat].lit++; }
    const lit = bulbs.filter(b => b.lit).length, total = bulbs.length;
    return {bulbs, cats, lit, total, pct: total ? Math.round(100 * lit / total) : 0, full: total > 0 && lit === total,
      mask: bulbs.map(b => b.lit ? '1' : '0').join('')};
  }

  function tip(b) {
    const c = CATS[b.cat];
    if (b.cat === 'orn') return b.lit ? `${c.kind}: ${b.name} (FOUND)` : `${c.kind} (UNDISCOVERED) · ${b.hint}`;
    if (b.cat === 'vip') return b.lit ? `${c.kind}: ${b.name} (CLAIMED)` : `${c.kind}: ${b.name} (LOCKED)`;
    if (b.cat === 'mission') return `${c.kind}: ${b.name} (${b.lit ? 'DONE' : 'TO DO'})`;
    // a room with a boss of its own (the galley's Head Chef) says who, and what else was found there
    if (b.boss) return `${c.kind}: ${b.name} · ${b.boss} (${b.lit ? 'DOWN' : 'WAITING'}${b.extra ? ' · ' + b.extra : ''})`;
    return `${c.kind}: ${b.name} (${b.lit ? 'CLEARED' : 'UNLIT'})`;
  }

  // ---- look ----
  const CSS = `
    .pl-wrap { position: relative; display: flex; flex-direction: column; align-items: center; font-family: monospace; color: #efe3c8; }
    .pl-svg { display: block; width: 100%; height: auto; overflow: visible; }
    .pl-bulb { transform-box: view-box; }
    .pl-bulb .pl-on, .pl-bulb .pl-halo { opacity: 0; }
    .pl-bulb.lit .pl-on { opacity: 1; }
    .pl-bulb.lit .pl-halo { opacity: .9; }
    .pl-bulb .pl-spark { opacity: 0; transform-box: fill-box; transform-origin: 50% 50%; }
    .pl-bulb.pop { animation: pl-pop 900ms cubic-bezier(.2, 1.6, .4, 1) both; }
    .pl-bulb.pop .pl-spark { animation: pl-spark 1100ms ease-out both; }
    .pl-bulb.pop .pl-halo { animation: pl-flare 1100ms ease-out both; }
    .pl-stagger .pl-bulb.lit .pl-on, .pl-stagger .pl-bulb.lit .pl-halo { animation: pl-light 520ms ease-out both; animation-delay: var(--d, 0ms); }
    .pl-stagger .pl-bulb.lit .pl-spark { animation: pl-spark 900ms ease-out both; animation-delay: var(--d, 0ms); }
    .pl-full .pl-bulb.lit .pl-halo { animation: pl-chase 1.8s ease-in-out infinite; animation-delay: calc(var(--i, 0) * -140ms); }
    .pl-full .pl-bulb.lit .pl-hot { animation: pl-chase-hot 1.8s ease-in-out infinite; animation-delay: calc(var(--i, 0) * -140ms); }
    .pl-stagger.pl-full .pl-bulb.lit .pl-halo { animation: pl-light 520ms ease-out both, pl-chase 1.8s ease-in-out 2.4s infinite; animation-delay: var(--d, 0ms), calc(2.4s + var(--i, 0) * -140ms); }
    .pl-legend { display: flex; flex-wrap: wrap; justify-content: center; align-items: center; gap: 4px 8px; margin-top: 4px;
      font: bold 9px monospace; letter-spacing: .2em; color: #9db0ce; text-transform: uppercase; }
    .pl-legend .pl-cat { display: inline-flex; align-items: center; gap: 6px; white-space: nowrap; }
    .pl-legend .pl-cat i { width: 7px; height: 9px; border-radius: 50% 50% 50% 50% / 40% 40% 60% 60%; display: inline-block; }
    .pl-legend .pl-cat b { color: #f4e6c7; }
    .pl-legend .pl-cat.done b { color: #8ff0b0; }
    .pl-legend .pl-pct { color: #f4d998; }
    .pl-legend .pl-cat + .pl-cat::before, .pl-legend .pl-pct::before { content: '·'; margin-right: 2px; color: #5d6d88; }
    .pl-badge { display: inline-block; margin-top: 6px; padding: 3px 10px; font: bold 10px monospace; letter-spacing: .24em; color: #1a1206;
      background: linear-gradient(180deg, #fff0bd, #e6be6a 55%, #b98637); border: 1px solid #fff4d0; border-radius: 2px;
      box-shadow: 0 0 14px rgba(255, 200, 90, .55), 0 2px 0 #6b1220; animation: pl-badge 2.4s ease-in-out infinite; }
    /* Pause drawer banner */
    .pl-pause { width: 100%; padding: 2px 0 10px; margin: -6px 0 12px; border-bottom: 1px solid rgba(216, 173, 98, .2); flex-shrink: 0; }
    .pl-pause .pl-head { display: flex; justify-content: space-between; align-items: baseline; width: 100%; gap: 10px;
      font: bold 9px monospace; letter-spacing: .24em; color: #d8ad62; }
    .pl-pause .pl-head span:last-child { color: #8ea4c7; }
    .pl-pause .pl-svg { max-width: 760px; max-height: 58px; margin-top: 2px; }
    /* End of level card */
    .pl-end { margin: 2.2vh auto 0.6vh; width: min(640px, 82vw); }
    .pl-end .pl-svg { max-height: 74px; }
    .pl-end .pl-count { margin-top: 2px; font: bold clamp(11px, 1.25vw, 15px) monospace; letter-spacing: .26em; color: #f4e6c7; }
    .pl-end .pl-count em { font-style: normal; color: #f4d998; }
    .pl-end .pl-badge { font-size: clamp(10px, 1.1vw, 13px); padding: 5px 14px; margin-top: 8px; }
    /* Live mini strand, under the health bar */
    #pl-mini { position: absolute; left: 50%; top: 38px; transform: translateX(-50%); z-index: 2; pointer-events: none;
      display: flex; align-items: center; gap: 6px; opacity: .92; filter: drop-shadow(1px 2px 1px rgba(8, 10, 16, .8)); }
    #pl-mini .pl-wrap { width: 172px; }
    #pl-mini .pl-n { font: bold 9px monospace; letter-spacing: .12em; color: #c7b48b; white-space: nowrap; }
    #pl-mini.full .pl-n { color: #ffe08a; }
    @keyframes pl-pop { 0% { transform: scale(1) rotate(0deg); } 30% { transform: scale(1.45) rotate(-9deg); } 60% { transform: scale(.92) rotate(6deg); } 100% { transform: scale(1) rotate(0deg); } }
    @keyframes pl-spark { 0% { opacity: 0; transform: scale(.2) rotate(0deg); } 25% { opacity: 1; transform: scale(1.2) rotate(30deg); } 100% { opacity: 0; transform: scale(.6) rotate(90deg); } }
    @keyframes pl-flare { 0% { opacity: 0; } 20% { opacity: 1; } 100% { opacity: .9; } }
    @keyframes pl-light { 0% { opacity: 0; } 35% { opacity: 1; } 55% { opacity: .55; } 100% { opacity: 1; } }
    @keyframes pl-chase { 0%, 100% { opacity: .35; } 50% { opacity: 1; } }
    @keyframes pl-chase-hot { 0%, 100% { opacity: .55; } 50% { opacity: 1; } }
    @keyframes pl-badge { 0%, 100% { box-shadow: 0 0 10px rgba(255, 200, 90, .4), 0 2px 0 #6b1220; } 50% { box-shadow: 0 0 22px rgba(255, 214, 120, .85), 0 2px 0 #6b1220; } }
    @media (prefers-reduced-motion: reduce) {
      .pl-bulb, .pl-bulb *, .pl-badge { animation: none !important; }
      .pl-bulb.lit .pl-on, .pl-bulb.lit .pl-hot { opacity: 1 !important; }
      .pl-bulb.lit .pl-halo { opacity: .9 !important; }
    }
  `;
  let styled = false;
  function ensureStyle() {
    if (styled || typeof document === 'undefined' || !document.head) return;
    styled = true;
    const s = document.createElement('style'); s.id = 'pl-style'; s.textContent = CSS; document.head.appendChild(s);
  }

  let uid = 0;
  // One C9 bulb hanging from the cord at (x, y), tilted a few degrees. Its path points down.
  function bulbSvg(b, i, x, y, tilt, ids, popSet, stagger) {
    const c = CATS[b.cat];
    const W = 9, H = 17, capH = 5;
    const top = y + capH;
    // C9: a rounded shoulder, then a long taper to the tip
    const body = `M${x - W * .32} ${top} C${x - W * .62} ${top + H * .18} ${x - W * .62} ${top + H * .56} ${x} ${top + H}` +
      ` C${x + W * .62} ${top + H * .56} ${x + W * .62} ${top + H * .18} ${x + W * .32} ${top} Z`;
    const facetL = `M${x - W * .18} ${top + 1} C${x - W * .34} ${top + H * .4} ${x - W * .2} ${top + H * .7} ${x} ${top + H - 1}`;
    const facetR = `M${x + W * .18} ${top + 1} C${x + W * .34} ${top + H * .4} ${x + W * .2} ${top + H * .7} ${x} ${top + H - 1}`;
    const cls = 'pl-bulb' + (b.lit ? ' lit' : '') + (popSet && popSet.has(i) ? ' pop' : '');
    const delay = stagger ? ` --d:${300 + i * 140}ms;` : '';
    const sx = x, sy = top + H * .45, r = 3.6;
    const spark = `M${sx} ${sy - r * 2.2} L${sx + r * .4} ${sy - r * .4} L${sx + r * 2.2} ${sy} L${sx + r * .4} ${sy + r * .4} L${sx} ${sy + r * 2.2} L${sx - r * .4} ${sy + r * .4} L${sx - r * 2.2} ${sy} L${sx - r * .4} ${sy - r * .4} Z`;
    // the tilt rides on an outer group: the pop's CSS transform on the inner one would otherwise replace it
    return `<g transform="rotate(${tilt.toFixed(1)} ${x} ${y})"><g class="${cls}" data-bulb="${esc(b.id)}" data-cat="${b.cat}" style="--i:${i};${delay} transform-origin:${x}px ${y}px">` +
      `<title>${esc(tip(b))}</title>` +
      // halo (lit only)
      `<circle class="pl-halo" cx="${x}" cy="${top + H * .5}" r="${H * .95}" fill="url(#${ids}-h-${b.cat})"/>` +
      // the unlit glass: smoked, with its colour only at the rim
      `<path d="${body}" fill="url(#${ids}-u-${b.cat})" stroke="${c.dim}" stroke-width=".7"/>` +
      `<path d="${facetL}" fill="none" stroke="rgba(255,255,255,.09)" stroke-width=".6"/>` +
      // the lit glass and its hot core
      `<g class="pl-on">` +
        `<path d="${body}" fill="url(#${ids}-l-${b.cat})" stroke="${c.glass}" stroke-width=".5"/>` +
        `<path d="${facetL}" fill="none" stroke="rgba(255,255,255,.35)" stroke-width=".6"/>` +
        `<path d="${facetR}" fill="none" stroke="rgba(255,255,255,.18)" stroke-width=".5"/>` +
        `<ellipse class="pl-hot" cx="${x}" cy="${top + H * .4}" rx="${W * .2}" ry="${H * .22}" fill="${c.core}" opacity=".85"/>` +
        `<path d="M${x - 1} ${top + 2.2} L${x - .3} ${top + 5} L${x + .3} ${top + 2.6} L${x + 1} ${top + 5}" fill="none" stroke="#fffbe8" stroke-width=".45" opacity=".9"/>` +
      `</g>` +
      // the glint on the shoulder (always, so even unlit reads as glass)
      `<ellipse cx="${x - W * .2}" cy="${top + H * .22}" rx=".9" ry="2.2" fill="rgba(255,255,255,${b.lit ? .7 : .22})" transform="rotate(14 ${x - W * .2} ${top + H * .22})"/>` +
      // the socket and its brass cap
      `<rect x="${x - 3.3}" y="${y}" width="6.6" height="${capH}" rx="1.2" fill="url(#${ids}-cap)" stroke="#2a1d0c" stroke-width=".5"/>` +
      `<line x1="${x - 3.1}" y1="${y + 1.8}" x2="${x + 3.1}" y2="${y + 1.8}" stroke="rgba(255,236,180,.35)" stroke-width=".5"/>` +
      `<line x1="${x - 3.1}" y1="${y + 3.4}" x2="${x + 3.1}" y2="${y + 3.4}" stroke="rgba(0,0,0,.35)" stroke-width=".5"/>` +
      `<path class="pl-spark" d="${spark}" fill="#fffbe0"/>` +
    `</g></g>`;
  }

  // snap: snapshot(); opts: {variant: 'pause' | 'end' | 'mini', pop: [bulb indices to pop], stagger: bool}
  function renderHtml(snap, opts) {
    if (!snap || !Array.isArray(snap.bulbs) || !snap.bulbs.length) return '';
    ensureStyle();
    opts = opts || {};
    const variant = opts.variant || 'pause';
    const ids = 'pl' + (++uid);
    const n = snap.bulbs.length, S = 22, pad = 12, VW = pad * 2 + S * (n - 1), cordY = 8, sag = 5;
    const VH = 44;
    const xs = snap.bulbs.map((_, i) => pad + i * S);
    const ys = xs.map((_, i) => cordY + (i % 2 ? 1.2 : 0));
    // the cord: in from the left edge, a sag between every two sockets, out to the right edge
    let cord = `M0 ${cordY - 4} Q${xs[0] * .5} ${cordY + 1} ${xs[0]} ${ys[0]}`;
    for (let i = 1; i < n; i++) cord += ` Q${(xs[i - 1] + xs[i]) / 2} ${Math.max(ys[i - 1], ys[i]) + sag * 2} ${xs[i]} ${ys[i]}`;
    cord += ` Q${(xs[n - 1] + VW) / 2} ${cordY + 1} ${VW} ${cordY - 4}`;
    const popSet = new Set(opts.pop || []);
    const stagger = !!opts.stagger;
    let defs = '';
    for (const k of ORDER) {
      const c = CATS[k];
      defs += `<radialGradient id="${ids}-l-${k}" cx="45%" cy="40%" r="70%"><stop offset="0%" stop-color="${c.core}"/><stop offset="45%" stop-color="${c.glass}"/><stop offset="100%" stop-color="${c.dim}"/></radialGradient>` +
        `<radialGradient id="${ids}-u-${k}" cx="40%" cy="35%" r="75%"><stop offset="0%" stop-color="#3a414e"/><stop offset="60%" stop-color="#171b24"/><stop offset="100%" stop-color="${c.dim}"/></radialGradient>` +
        `<radialGradient id="${ids}-h-${k}"><stop offset="0%" stop-color="${c.halo}"/><stop offset="55%" stop-color="${c.halo.replace(/[\d.]+\)$/, '.18)')}"/><stop offset="100%" stop-color="${c.halo.replace(/[\d.]+\)$/, '0)')}"/></radialGradient>`;
    }
    defs += `<linearGradient id="${ids}-cap" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="#3b2a12"/><stop offset="45%" stop-color="#8a6a30"/><stop offset="100%" stop-color="#2a1d0c"/></linearGradient>`;
    const tilts = [-7, 5, -3, 8, -6, 3, -8, 6, -4, 7, -5, 4, -7, 5, -3];
    const bulbs = snap.bulbs.map((b, i) => bulbSvg(b, i, xs[i], ys[i], tilts[i % tilts.length], ids, popSet, stagger)).join('');
    const label = `${snap.lit} of ${snap.total} Christmas lights lit, ${snap.pct}% complete`;
    const svg = `<svg class="pl-svg" viewBox="0 0 ${VW} ${VH}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="${esc(label)}">` +
      `<defs>${defs}</defs>` +
      `<path d="${cord}" fill="none" stroke="#0b1a12" stroke-width="2.4" stroke-linecap="round"/>` +
      `<path d="${cord}" fill="none" stroke="#2c5a3c" stroke-width="1.1" stroke-linecap="round" stroke-dasharray="2.2 1.4" opacity=".9"/>` +
      bulbs + `</svg>`;
    const legend = () => `<div class="pl-legend">` + ORDER.map(k => {
      const c = snap.cats[k]; if (!c || !c.total) return '';
      return `<span class="pl-cat${c.lit === c.total ? ' done' : ''}"><i style="background:${CATS[k].glass};box-shadow:0 0 6px ${CATS[k].halo}"></i>${CATS[k].label} <b>${c.lit}/${c.total}</b></span>`;
    }).join('') + `<span class="pl-pct">${snap.pct}%</span></div>`;
    const full = snap.full ? ' pl-full' : '';
    if (variant === 'mini') return `<div class="pl-wrap pl-mini${full}">${svg}</div>`;
    if (variant === 'end') {
      return `<div class="pl-wrap pl-end${full}${stagger ? ' pl-stagger' : ''}">` + svg +
        `<div class="pl-count"><em>${snap.lit} / ${snap.total}</em> LIGHTS LIT · ${snap.pct}%</div>` + legend() +
        (snap.full ? `<div class="pl-badge">FULL STRING LIT · TACTICAL SAINT</div>` : '') + `</div>`;
    }
    return `<div class="pl-wrap pl-pause${full}">` +
      `<div class="pl-head"><span>LEVEL 1 · CHRISTMAS LIGHTS STRING</span><span>${snap.lit} / ${snap.total} LIT</span></div>` +
      svg + legend() + (snap.full ? `<div class="pl-badge">100% · FULL STRING LIT</div>` : '') + `</div>`;
  }

  // ---- the live strand ----
  const POLL_MS = 250, FRESH_MS = 20000, PENDING_MS = 15000;
  function create(o) {
    o = o || {};
    ensureStyle();
    const flagsOf = () => o.flags || (o.getFlags && o.getFlags()) || null;
    let snap = snapshot(flagsOf());
    let lastPoll = 0, shown = null, drawnMask = null;
    let base = true;               // the first look, and the first look after a restore: no pops, no chime
    const litAt = new Map();       // bulb index -> when he lit it in play (the pause drawer pops the fresh ones)
    let pending = [];              // [{i, at}] lit while the strand was hidden: they pop when it comes back
    const born = performance.now();

    const el = document.createElement('div'); el.id = 'pl-mini'; el.style.display = 'none'; el.setAttribute('aria-hidden', 'true');
    const host = o.parent || document.querySelector('#hud') || document.body;
    host.appendChild(el);

    const hidden = () => {
      try {
        const mode = o.getHudMode ? o.getHudMode() : 'full';
        if (mode !== 'full') return true;
        return !!(o.isHidden && o.isHidden());
      } catch (_) { return true; }
    };
    function chime() {
      const sfx = o.sfx || (window.WE && WE.sfx);
      if (!sfx) return;
      setTimeout(() => {   // after the pickup's own sound
        try { if (sfx.jingle) sfx.jingle(.35); else if (sfx.pickup) sfx.pickup(); else if (sfx.tick) sfx.tick(); } catch (_) {}
      }, 520);
    }
    function draw(pop) {
      drawnMask = snap.mask;
      el.innerHTML = renderHtml(snap, {variant: 'mini', pop}) + `<span class="pl-n">${snap.lit}/${snap.total}</span>`;
      el.classList.toggle('full', snap.full);
      el.title = `CHRISTMAS LIGHTS · ${snap.lit}/${snap.total} LIT · ${snap.pct}%`;
    }
    function poll(now) {
      const prev = snap;
      snap = snapshot(flagsOf());
      if (snap.mask === prev.mask) { base = false; return []; }
      const fresh = [];
      snap.bulbs.forEach((b, i) => {
        const was = prev.bulbs[i] && prev.bulbs[i].lit && prev.bulbs[i].id === b.id;
        if (b.lit && !was) fresh.push(i);
        if (!b.lit) litAt.delete(i);
      });
      // a restore / load lights several at once: that is not him lighting them now
      if (base || fresh.length > 2 || now - born < 1500) { base = false; return []; }
      for (const i of fresh) litAt.set(i, now);
      return fresh;
    }
    function update() {
      const now = performance.now();
      let fresh = [];
      if (now - lastPoll >= POLL_MS) { lastPoll = now; fresh = poll(now); }
      if (fresh.length) pending.push(...fresh.map(i => ({i, at: now})));
      const hide = hidden();
      if (hide !== shown) { shown = hide; el.style.display = hide ? 'none' : 'flex'; }
      if (hide) return;   // the DOM waits; pending pops play when it is back
      pending = pending.filter(p => now - p.at < PENDING_MS && snap.bulbs[p.i] && snap.bulbs[p.i].lit);
      if (pending.length) {
        const pop = [...new Set(pending.map(p => p.i))];
        pending = [];
        draw(pop); chime();
      } else if (snap.mask !== drawnMask) draw([]);
    }
    // index.html's respawned(): a checkpoint / save went back in; whatever it lit or unlit is not news
    function rebase() { base = true; pending = []; lastPoll = 0; }
    function current() {   // a fresh look, with which bulbs he lit in the last FRESH_MS (the pause drawer pops those)
      snap = snapshot(flagsOf());
      const now = performance.now();
      const recent = [];
      for (const [i, t] of litAt) if (now - t < FRESH_MS && snap.bulbs[i] && snap.bulbs[i].lit) recent.push(i);
      return Object.assign({}, snap, {recent});
    }
    const inst = {update, rebase, snapshot: current, get el() { return el; }, get visible() { return shown === false; },
      renderHtml: (s, opts) => renderHtml(s || current(), opts)};
    api.current = inst;
    return inst;
  }

  const api = {CATS, DOOM, OWNED, ORNAMENTS, MISSION, snapshot, renderHtml, create, ensureStyle, tip, current: null};
  return api;
}());
