// Task 180: Santa's health portrait (Luke's HUD sheets, SPRITES.md section 5).
//
// 21 faces, one per 5% of health (frame i = 100 - 5i percent), and 20 gritted-teeth pain frames.
// The rule is the guide's, exactly: when a hit drops him one or more levels, show the pain frame
// that leads into the new level (frame `to - 1`, only the last one if several levels went at
// once), hold it about a second, then settle on the new level's face. Healing shows the new
// face at once, no pain frame. The two sets are framed differently, so both are drawn centred
// in the same box. Blood off (PortGfx.gore, key B) uses Luke's clean sets.
//
// In the overhead game the box sits beside the HEALTH bar; in first person it is the face in
// the status bar (fps.js calls drawPortrait). Presentation only.
//
// Playtest 8 (Jamie and Luke, 08:35-09:15): from above the portrait and its bar are the Doom face, bottom centre: a
// larger face in a frame that reads his state (SETTINGS.life.stages: stoic, scowl under 70, hurt under 40, frantic under
// 20), a candy cane life bar cut in ten, his health as a number on it, and a red flash in the corners of the screen the
// moment his health drops, gone in SETTINGS.life.flash s. All of it is this file's own DOM and CSS (#hud-life, #hud-hit):
// index.html still owns #hp, writes the fill's width and reads its box. SETTINGS.life.anchor = 'top' puts it back.
//
// The morning after (the hit flash says where from): update(dt, health, dir) takes the way the hit came on screen, and a hit
// with a way lights one crimson crescent on that side of the screen, at that angle, instead of the corners (index.html
// works the angle out through the overhead camera: the man who shot or struck him, as seen from above). A hit from nowhere
// in particular (a blast, a fire, a shock) is the four corners, as before. Either is clear again in SETTINGS.life.flash s.
window.PortHud = (function () {
  'use strict';
  // css: the portrait beside the HEALTH bar, CSS px (72 x 76 stood three times the bar's height and came down over the
  // play; 44 x 46 is a slim one); box: its canvas, twice that, so the page halves it pixel for pixel (or shows it one
  // to one on a 2x screen) and nothing is resampled unevenly.
  const SETTINGS = {painHold: 1.0, box: [88, 92], css: [44, 46], artScale: .5,
    life: {
      enabled: true,
      anchor: 'bottom',        // 'bottom': bottom centre from above (the overhead boss fight keeps the top: fps.js and boss.js lay out under a top bar); 'top': as it was
      face: [64, 66],          // the portrait at the bottom, CSS px (its canvas is twice that)
      bottom: 50,              // CSS px off the bottom edge: over the objective line and the counters
      flashLine: [.04, 26],    // index.html's #hud-flash (bottom 4%, about 26px tall): the bar stays over it
      clear: 8, every: .25,    // px kept between the bar and what it rises over (a long objective, the minimap); s between looks
      stages: [[70, 'stoic'], [40, 'scowl'], [20, 'hurt'], [0, 'frantic']],   // health at or over the number wears the name; 0 is 'down'
      flash: .28,              // s: the hit flash, from the hit to nothing
      flashMin: .5, flashPer: 60,   // its strength: flashMin + damage / flashPer, capped at 1 (a graze reads, a blast fills the corners)
      // the crescent of a hit that came from somewhere: three layers hugging the screen's edge about the point the hit
      // came in by, each shallower and wider than the last, so the red is deep and hot there and thins out along the
      // edge to nothing. glow / core / line: how far along the edge the layer runs either side of that point, in parts
      // of the screen's short side: [all of it, the part at full strength] (the same on every edge, so a hit from above
      // runs as far along the top as one from the side does down the side, and round the corner onto the next edge).
      // glowBox / coreBox: [blur, spread] of the red in vmin (the depth it reaches in from the edge: a soft edge `blur`
      // wide about a line `spread` in); lineBox: the hard hot line on the very edge, vmin; deep: those depths at a graze
      // and at a heavy hit (x); lift: how much stronger than the corners' flash it starts (it is a fraction of their
      // area); swell: how far the red is pushed off the edge as it goes (1.07: 3.5% of the screen that way).
      // The engine overhaul: the layers are drawn ONCE, when the HUD is made, into two small strips (stripPx / linePx:
      // their pixels; depth / lineDepth: the vmin in from the edge each covers), one pair per edge of the screen. A hit
      // only moves, turns and fades them (transform and opacity, the compositor's work). Before, each hit re-cut three
      // full-screen blurred inset shadows under conic-gradient masks: about five frames lost at the moment of the hit.
      arc: {glow: [1.05, .5], core: [.62, .25], line: [.44, .3], glowBox: [11, 1.2], coreBox: [24, 3.4], lineBox: .5, deep: [.8, 1.3], lift: .3, swell: 1.07,
        depth: 30, stripPx: [512, 160], lineDepth: 2.5, linePx: [512, 32]},
      kick: .2,                // s: the face and the bar jolt on a hit
    }};
  // The way a hit came, as an angle on screen (radians: 0 right, PI / 2 down), or null for none: 'left' / 'right' / 'up' /
  // 'down', a number, or a vector {x, y} in screen space (y down).
  const DIRS = {right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2};
  function angleOf(dir) {
    if (typeof dir === 'number') return Number.isFinite(dir) ? dir : null;
    if (typeof dir === 'string') return dir in DIRS ? DIRS[dir] : null;
    if (dir && Number.isFinite(dir.x) && Number.isFinite(dir.y) && (dir.x || dir.y)) return Math.atan2(dir.y, dir.x);
    return null;
  }
  // The edge of a screen w x h that a way out from its middle meets: 'left' / 'right' / 'up' / 'down'.
  function edgeOf(ang, w, h) {
    const ux = Math.cos(ang), uy = Math.sin(ang);
    return Math.abs(ux) * h >= Math.abs(uy) * w ? (ux > 0 ? 'right' : 'left') : (uy > 0 ? 'down' : 'up');
  }
  // ---- the hit's crescent, drawn once (SETTINGS.life.arc)
  // The red an inset shadow of `blur` and `spread` (vmin) lays `v` vmin in from the edge, 0..1: a soft step, half way at
  // `spread` (CSS blurs a shadow with a Gaussian of deviation blur / 2).
  const erf = x => { const s = x < 0 ? -1 : 1, a = Math.abs(x), t = 1 / (1 + .3275911 * a);
    return s * (1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - .284496736) * t + .254829592) * t * Math.exp(-a * a)); };
  const inset = (v, blur, spread) => blur > 0 ? .5 * (1 - erf((v - spread) / (blur * .5 * Math.SQRT2))) : v <= spread ? 1 : 0;
  // Along the edge: full within `full` of the point the hit came in by, then evenly down to nothing at `all`.
  const along = (u, all, full) => u <= full ? 1 : u >= all ? 0 : (all - u) / (all - full);
  // One strip: `px` pixels over `len` (the short side's parts, either side of its middle) by `depth` vmin, the edge
  // of the screen along its top. layers: [[r, g, b, a], [all, full], [blur, spread]], laid one over the other.
  function strip(px, len, depth, layers) {
    const cv = document.createElement('canvas'); cv.width = px[0]; cv.height = px[1];
    const c = cv.getContext('2d'), img = c.createImageData(px[0], px[1]), d = img.data;
    for (let y = 0; y < px[1]; y++) {
      const v = (y + .5) / px[1] * depth, tail = Math.min(1, (depth - v) / (depth * .15));   // (the last of the depth runs out to nothing)
      for (let x = 0; x < px[0]; x++) {
        const u = Math.abs((x + .5) / px[0] * 2 - 1) * len;
        let r = 0, g = 0, b = 0, a = 0;
        for (const [col, [all, full], [blur, spread]] of layers) {
          const k = col[3] * along(u, all, full) * inset(v, blur, spread) * tail;
          if (k <= 0) continue;
          const o = k + a * (1 - k);   // this layer over what is under it
          r = (col[0] * k + r * a * (1 - k)) / o; g = (col[1] * k + g * a * (1 - k)) / o; b = (col[2] * k + b * a * (1 - k)) / o; a = o;
        }
        const i = (y * px[0] + x) * 4; d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = Math.round(a * 255);
      }
    }
    c.putImageData(img, 0, 0);
    return cv;
  }
  // The two strips: the glow with the core over it (they are pushed off the edge together), and the hot line.
  function strips() {
    const A = SETTINGS.life.arc;
    return {
      glow: strip(A.stripPx, Math.max(A.glow[0], A.core[0]), A.depth, [[[206, 6, 8, .86], A.glow, A.glowBox], [[255, 26, 14, .94], A.core, A.coreBox]]),
      line: strip(A.linePx, A.line[0], A.lineDepth, [[[255, 44, 26, .7], A.line, [A.lineBox * 1.6, A.lineBox * 1.5]], [[255, 128, 98, .98], A.line, [0, A.lineBox]]]),
    };
  }
  const EDGES = ['up', 'right', 'down', 'left'];
  // Where each edge's strips go for a hit that leaves a screen w x h by `edge` at (ex, ey): the middle of the strip
  // on that edge at the point itself; on the two edges beside it, as far past their shared corner as the point is from
  // it (off the screen: what shows is the strip's tail, carrying the red on round the corner); nothing on the far
  // edge. -> {up, right, down, left}: {x, y, turn (degrees: the strip's top lies on the edge), from: px along the
  // perimeter from the point to where this edge's strip comes onto the screen} or null.
  function layout(edge, ex, ey, w, h) {
    const at = {up: null, right: null, down: null, left: null};
    const turn = {up: 0, right: 90, down: 180, left: -90};
    if (edge === 'up' || edge === 'down') {
      const y = edge === 'up' ? 0 : h, out = edge === 'up' ? -1 : 1;
      at[edge] = {x: ex, y, from: 0};
      at.left = {x: 0, y: y + out * ex, from: ex}; at.right = {x: w, y: y + out * (w - ex), from: w - ex};
    } else {
      const x = edge === 'left' ? 0 : w, out = edge === 'left' ? -1 : 1;
      at[edge] = {x, y: ey, from: 0};
      at.up = {x: x + out * ey, y: 0, from: ey}; at.down = {x: x + out * (h - ey), y: h, from: h - ey};
    }
    for (const e of EDGES) if (at[e]) at[e].turn = turn[e];
    return at;
  }
  const stageOf = hp => { if (hp > 0) for (const [min, name] of SETTINGS.life.stages) if (hp >= min) return name; return 'down'; };
  const level = hp => Math.min(20, Math.max(0, Math.ceil((100 - hp) / 5)));
  function create(opts = {}) {
    const S = SETTINGS, M = window.SpritePack && SpritePack.manifest, base = window.SpritePack ? SpritePack.base : '';
    const sheets = {};
    if (M) for (const [name, d] of Object.entries(M.hud)) {
      const img = new Image(); const s = sheets[name] = {img, ready: false, failed: false, ...d};
      img.onload = () => { s.ready = true; }; img.onerror = () => { s.failed = true; };
      img.src = base + d.file;
    }
    const st = {hp: 100, level: 0, pain: -1, hold: 0, shown: 'health', frame: 0, changes: 0, stage: 'stoic', hits: 0, anchor: 'top',
      dir: null, edge: null};   // the last hit's way on screen (radians; null: from nowhere, all four corners) and the edge its crescent lit
    const L = S.life;
    let primed = false;   // the first health he is given is where he starts (a loaded save), not a hit
    // The guide's onHealthChanged.
    function onHealthChanged(oldHp, newHp) {
      const from = level(oldHp), to = level(newHp);
      st.level = to;
      if (to > from) { st.pain = to - 1; st.hold = S.painHold; }   // took damage: the pain frame leading into the new level
      else { st.pain = -1; st.hold = 0; }                           // healing (or the same level): the face, no pain frame
      st.changes++;
    }
    // dir (optional): where the hit came from on screen, 'left' / 'right' / 'up' / 'down', radians (0 right, PI / 2 down)
    // or a screen vector {x, y}: one crescent on that side. Without it all four corners flash.
    function update(dt, health, dir) {
      const hp = Math.max(0, Math.min(100, health));
      if (hp !== st.hp) {
        const lost = st.hp - hp;
        onHealthChanged(st.hp, hp); st.hp = hp;
        if (primed && lost > 0) hit(lost, dir);
      }
      primed = true;
      if (life) { lifeUpdate(hp); flashWatch(); }
      if (st.hold > 0 && (st.hold -= dt) <= 0) st.pain = -1;        // settle on the new face
      st.shown = st.pain >= 0 ? 'pain' : 'health'; st.frame = st.pain >= 0 ? st.pain : st.level;
      if (canvas) paint();
      ammoKeys();   // playtest 5: the counters' keycaps follow the controls (keys or pad)
    }
    // What is on show: {sheet, frame, x, y, w, h} in the sheet's own pixels, or null until it has loaded.
    function current() {
      const clean = !(window.PortGfx ? PortGfx.gore : true);
      const name = (st.shown === 'pain' ? 'santa_pain' : 'santa_health') + (clean ? '_clean' : ''), s = sheets[name];
      if (!s) return null;
      const f = Math.min(s.frames - 1, st.frame);
      return {name, s, frame: f, x: (f % s.cols) * s.cell[0], y: Math.floor(f / s.cols) * s.cell[1], w: s.cell[0], h: s.cell[1]};
    }
    // Centred in the box (x, y, w, h), nearest neighbour, as large as fits at a whole-pixel friendly scale.
    function drawPortrait(ctx, x, y, w, h) {
      const c = current();
      if (!c || !c.s.ready) return false;
      // one scale for both sets, from the larger cell, so the face doesn't change size between them
      const k = Math.min(w / 284, h / 300), dw = Math.round(c.w * k), dh = Math.round(c.h * k);
      const smooth = ctx.imageSmoothingEnabled; ctx.imageSmoothingEnabled = false;
      ctx.drawImage(c.s.img, c.x, c.y, c.w, c.h, Math.round(x + (w - dw) / 2), Math.round(y + (h - dh) / 2), dw, dh);
      ctx.imageSmoothingEnabled = smooth;
      return true;
    }
    // The box beside the HEALTH bar.
    let canvas = null, c2 = null, painted = '';
    let life = null;   // {style, num, flash, corners, arc, track, anim, anims, until, looked, bottom, shownHp}: the life bar's dressing and the hit flash (the page's own HUD only)
    const host = opts.host === null ? null : opts.host || document.querySelector('#hp');   // null: no box (the self-test's own instance)
    if (host) {
      canvas = document.createElement('canvas'); canvas.id = 'hp-face'; canvas.width = S.box[0]; canvas.height = S.box[1];
      canvas.style.cssText = `width:${S.css[0]}px;height:${S.css[1]}px;border:2px solid #e6cc91;background:rgba(7,13,21,.78);box-shadow:1px 2px #080a10;image-rendering:pixelated;align-self:flex-start`;
      host.insertBefore(canvas, host.firstChild);
      host.style.alignItems = 'flex-start';
      for (const el of host.children) if (el !== canvas) el.style.marginTop = el.id === 'hp-track' ? '0' : '1px';
      c2 = canvas.getContext('2d');
      if (L.enabled) try { lifeInstall(); } catch (e) { life = null; console.warn('hud: the life bar is plain', e); }
      install();   // launch polish: keycaps, pad buttons and the counters' icons (the page's own HUD only: the self-test's instance has no host)
    }
    // ---- Playtest 8: the life bar and the hit flash
    function lifeInstall() {
      life = {style: document.createElement('style'), num: document.createElement('span'), flash: document.createElement('div'), corners: {}, arc: document.createElement('span'),
        cornerBox: document.createElement('s'), strips: null, wedges: false, track: host.querySelector('#hp-track'), anim: null, anims: [], until: 0, looked: -1, bottom: -1, shownHp: -1};
      life.style.id = 'hud-life'; life.style.textContent = lifeCss(); document.head.appendChild(life.style);
      host.classList.add('hk-life'); host.dataset.stage = st.stage;
      canvas.style.border = canvas.style.background = canvas.style.boxShadow = canvas.style.alignSelf = '';   // the frame is #hud-life's now
      host.style.alignItems = 'center';
      life.num.id = 'hp-num'; if (life.track) life.track.appendChild(life.num);
      // the flash: its own layer on the page (not in #hp, which is moved by a transform, nor in #hud, which a HUD mode can
      // hide down to the bar). Nothing in it takes a click, and it is at opacity 0 except while an animation runs.
      life.flash.id = 'hud-hit'; life.flash.setAttribute('aria-hidden', 'true');
      // (the corners in a box of their own, so showing them or the crescent is one opacity each and nothing is repainted)
      for (const c of ['tl', 'tr', 'bl', 'br']) { const q = life.corners[c] = document.createElement('i'); q.dataset.c = c; life.cornerBox.appendChild(q); }
      life.flash.appendChild(life.cornerBox);
      // the crescent of a hit that came from somewhere: a glow strip and a line strip for each edge of the screen, drawn
      // here once (#hud-hit[data-dir] shows them for the corners; hit() puts them on the edge with a transform each)
      try {
        const made = strips();
        life.strips = {glow: {}, line: {}};
        for (const k of ['glow', 'line']) for (const e of EDGES) {
          const q = document.createElement('canvas'); q.width = made[k].width; q.height = made[k].height; q.dataset.k = k; q.dataset.e = e;
          q.getContext('2d').drawImage(made[k], 0, 0);
          life.strips[k][e] = q; life.arc.appendChild(q);
        }
        life.wedges = true;
      } catch (e) { life.strips = null; life.wedges = false; }   // no 2D canvas: a hit's way weights the corners instead (as it did before the crescent)
      life.flash.appendChild(life.arc);
      document.body.appendChild(life.flash);
      // their first trip to the screen (the strips' upload) is made now, under the loading, at next to nothing, not on the first hit
      try { if (life.wedges && life.flash.animate) { life.flash.dataset.dir = 'up'; place(0, -1, 1); const w = life.flash.animate([{opacity: .004}, {opacity: 0}], {duration: 400}); w.onfinish = w.oncancel = () => { if (!life.anim) delete life.flash.dataset.dir; }; } } catch (e) { /* the first hit pays for it */ }
      anchor(L.anchor === 'bottom' ? 'bottom' : 'top');
    }
    const fightAbove = () => { try { const P = window.Port3D; return !!(P && P.boss && P.boss.overhead); } catch (e) { return false; } };
    const firstPerson = () => { try { return !!(window.Port3D && Port3D.view === 'firstperson'); } catch (e) { return false; } };
    // Top or bottom: the portrait's canvas is always twice its CSS size, so it is cut again when it changes.
    function anchor(where) {
      st.anchor = where;
      const css = where === 'bottom' ? L.face : S.css;
      host.classList.toggle('hk-bottom', where === 'bottom');
      canvas.width = css[0] * 2; canvas.height = css[1] * 2; canvas.style.width = css[0] + 'px'; canvas.style.height = css[1] + 'px';
      painted = ''; life.bottom = -1; life.looked = -1;
      if (where !== 'bottom') host.style.bottom = '';
    }
    function lifeUpdate(hp) {
      const stage = stageOf(hp);
      if (stage !== st.stage) { st.stage = stage; host.dataset.stage = stage; }
      const n = Math.ceil(hp);
      if (n !== life.shownHp) { life.shownHp = n; life.num.textContent = n; }
      // top or bottom: asked every frame (it reads no box), so the bar is never seen at the wrong end as a fight starts
      const want = L.anchor === 'bottom' && !fightAbove() ? 'bottom' : 'top';
      if (want !== st.anchor) anchor(want);
      if (want !== 'bottom' || host.style.display === 'none') return;
      // how high it sits: looked at L.every s apart (it reads boxes, which is a layout), and written only when it moves
      const now = performance.now() / 1000;
      if (now - life.looked < L.every && now >= life.looked) return;
      life.looked = now;
      const hud = host.parentElement ? host.parentElement.getBoundingClientRect() : {bottom: innerHeight, height: innerHeight}, me = host.getBoundingClientRect();
      if (!me.width) return;
      let bottom = Math.max(L.bottom, Math.round(hud.height * L.flashLine[0] + L.flashLine[1] + L.clear));
      // whatever of the bottom row reaches under it (a long objective, the counters or the minimap in a narrow window): over it
      for (const sel of ['#objective', '#ammo', '#minimap']) {
        const el = document.querySelector(sel), r = el && el.getBoundingClientRect();
        if (!r || !r.width || !r.height || r.top < hud.bottom - hud.height * .5) continue;
        if (r.left < me.right + L.clear && r.right > me.left - L.clear) bottom = Math.max(bottom, Math.round(hud.bottom - r.top + L.clear));
      }
      if (bottom !== life.bottom) { life.bottom = bottom; host.style.bottom = bottom + 'px'; }
    }
    // He was hit: the screen goes red at its edge and is clear again in L.flash s. From somewhere (dir): one crescent on
    // the edge that way lies, turned to the angle. From nowhere: the four corners. An animation with no fill, so the layer
    // is at its own opacity (0) the moment it ends, whatever the frame loop is doing: it cannot be left on. flashWatch()
    // is the second lock on that door.
    function hit(lost, dir) {
      st.hits++;
      const ang = angleOf(dir);
      st.dir = ang; st.edge = ang == null ? null : edgeOf(ang, innerWidth || 16, innerHeight || 9);
      if (!life || !life.flash.animate || firstPerson()) return;   // first person has its own (fps.js hurtFlash)
      const arc = ang != null && life.wedges, ms = L.flash * 1000;
      const a = Math.min(1, L.flashMin + lost / L.flashPer + (arc ? L.arc.lift : 0));
      flashOff();
      let placed = null;
      if (arc) {
        const A = L.arc;
        const s0 = Math.min(1, L.flashMin + lost / L.flashPer), k0 = L.flashMin < 1 ? Math.max(0, (s0 - L.flashMin) / (1 - L.flashMin)) : 1;
        life.flash.dataset.dir = st.edge;
        placed = place(Math.cos(ang), Math.sin(ang), A.deep[0] + (A.deep[1] - A.deep[0]) * k0);
      } else delete life.flash.dataset.dir;
      // no wedges (an old browser): the way weights the corners, as it did before the crescent
      for (const [c, x, y] of [['tl', -1, -1], ['tr', 1, -1], ['bl', -1, 1], ['br', 1, 1]])
        life.corners[c].style.opacity = ang == null || arc ? '' : Math.max(.1, (x * Math.cos(ang) + y * Math.sin(ang)) / Math.SQRT2).toFixed(2);
      try {
        life.until = performance.now() + ms + 90;
        const mine = life.anim = life.flash.animate([{opacity: a}, {opacity: a * (arc ? .7 : .55), offset: .3}, {opacity: 0}], {duration: ms, easing: 'ease-out'});
        life.anims = [mine];
        mine.onfinish = mine.oncancel = () => { if (life.anim === mine) { life.anim = null; life.anims = []; } };
        // the red is pushed off the edge it came in by as it goes (the hot line stays put and only fades)
        if (placed && !still()) for (const p of placed) life.anims.push(p.el.animate([{transform: p.from}, {transform: p.to}], {duration: ms, easing: 'cubic-bezier(.3,0,.7,1)'}));
        const kick = L.kick * 1000;
        canvas.animate([{transform: 'scale(1.16) rotate(-4deg)', filter: 'brightness(1.7) saturate(1.5)'}, {transform: 'scale(.97) rotate(1.5deg)', filter: 'none', offset: .55}, {transform: 'none', filter: 'none'}], {duration: kick, easing: 'ease-out'});
        if (life.track) life.track.animate([{transform: 'translateX(-4px)'}, {transform: 'translateX(3px)', offset: .35}, {transform: 'translateX(-1px)', offset: .7}, {transform: 'none'}], {duration: kick, easing: 'ease-out'});
      } catch (e) { flashOff(); /* no flash is better than one that stays */ }
    }
    // The crescent's strips, put on the screen's edge for a hit that came the way (ux, uy) (screen space, y down): each
    // edge's pair gets a transform (where its middle goes, turned so its top lies on the edge, the glow's depth times
    // `deep`) or is switched off. Nothing here is painted: the strips are what strips() drew. -> the glow strips in
    // view, each with its transform now and at the end of the flash (pushed L.arc.swell off the edge), for hit() to run.
    function place(ux, uy, deep) {
      const A = L.arc, w = innerWidth || 16, h = innerHeight || 9, short = Math.min(w, h);
      const ax = Math.abs(ux), ay = Math.abs(uy);
      const far = Math.min(ax > 1e-6 ? w / 2 / ax : Infinity, ay > 1e-6 ? h / 2 / ay : Infinity);   // px from the middle of the screen to its edge that way
      const ex = Math.max(0, Math.min(w, w / 2 + ux * far)), ey = Math.max(0, Math.min(h, h / 2 + uy * far));
      const at = layout(edgeOf(Math.atan2(uy, ux), w, h), ex, ey, w, h), out = [];
      const reach = {glow: Math.max(A.glow[0], A.core[0]) * short, line: A.line[0] * short};   // px along the perimeter each strip carries the red
      for (const k of ['glow', 'line']) for (const e of EDGES) {
        const q = life.strips[k][e], p = at[e];
        if (!p || p.from >= reach[k]) { q.style.opacity = '0'; continue; }
        const half = reach[k], sy = k === 'glow' ? ` scaleY(${deep.toFixed(3)})` : '';
        const t = push => `translate(${(p.x - half).toFixed(1)}px,${p.y.toFixed(1)}px) rotate(${p.turn}deg)${push ? ` translateY(${(-push).toFixed(1)}px)` : ''}${sy}`;
        q.style.opacity = '1'; q.style.transform = t(0);
        if (k === 'glow') out.push({el: q, from: t(0), to: t((A.swell - 1) / 2 * (e === 'up' || e === 'down' ? h : w))});
      }
      return out;
    }
    const still = () => { try { return !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; } };
    // Whatever of the flash is running is stopped; the layer is back at its sheet's opacity, 0.
    function flashOff() {
      if (!life) return;
      for (const an of life.anims) { try { an.cancel(); } catch (e) { /* already over */ } }
      life.anim = null; life.anims = [];
    }
    // Every frame: a flash still running past its time (a clock the browser held back) is stopped, not waited for.
    function flashWatch() { if (life.anim && performance.now() > life.until) flashOff(); }
    function paint() {
      const c = current(), key = c && c.s.ready ? c.name + c.frame : '';
      if (key === painted) return;
      c2.clearRect(0, 0, canvas.width, canvas.height);
      if (drawPortrait(c2, 0, 0, canvas.width, canvas.height)) painted = key;
    }
    function setVisible(on) { if (canvas) canvas.style.display = on ? '' : 'none'; }
    // Task 237: the candy cane shiv, a small icon after the HEALTH bar while Santa carries it (index.html: flag mast_cut,
    // from above only). Drawn in code: a red-and-white striped cane, the crook for a grip, the long end ground to a point.
    let shivIcon = null, shivOn = false;
    function drawShiv(c, w, h) {
      const y = h / 2, x0 = 22, x1 = w - 4, r = 5.5;
      c.clearRect(0, 0, w, h); c.lineJoin = 'round'; c.lineCap = 'round';
      const shape = () => { c.beginPath(); c.moveTo(x0, y - r); c.lineTo(x1 - 26, y - r); c.lineTo(x1, y); c.lineTo(x1 - 26, y + r); c.lineTo(x0, y + r); c.closePath(); };
      const crook = () => { c.beginPath(); c.arc(x0, y + 9, 9, -Math.PI / 2, Math.PI * .75, true); };
      c.strokeStyle = '#1a0a0c'; c.lineWidth = r * 2 + 4; crook(); c.stroke();
      c.lineWidth = 4; shape(); c.stroke();
      c.strokeStyle = '#f6efe6'; c.lineWidth = r * 2; crook(); c.stroke();
      c.fillStyle = '#f6efe6'; shape(); c.fill();
      c.save(); shape(); c.clip();
      c.fillStyle = '#d3202e'; for (let x = x0 - 8; x < x1; x += 14) { c.beginPath(); c.moveTo(x, y + r + 1); c.lineTo(x + 7, y + r + 1); c.lineTo(x + 15, y - r - 1); c.lineTo(x + 8, y - r - 1); c.closePath(); c.fill(); }
      c.restore();
      c.strokeStyle = '#d3202e'; c.lineWidth = r * 2; c.setLineDash([5, 9]); crook(); c.stroke(); c.setLineDash([]);
      c.fillStyle = '#fff'; c.fillRect(x1 - 20, y - 1, 14, 1);   // the edge catches the light
    }
    function setShiv(on) {
      on = !!on;
      if (on && !shivIcon && host) {
        shivIcon = document.createElement('canvas'); shivIcon.id = 'hp-shiv'; shivIcon.width = 104; shivIcon.height = 44; shivIcon.title = 'CANDY CANE SHIV';
        // out of #hp's flex row (hung off its right end, where it sat): the bar is centred, so an icon in the row moved
        // the bar and the portrait sideways when it came or went, onto the floor's name in a small window
        shivIcon.style.cssText = 'position:absolute;left:100%;top:-3px;margin-left:10px;width:52px;height:22px;image-rendering:pixelated;filter:drop-shadow(1px 2px #080a10)';
        drawShiv(shivIcon.getContext('2d'), shivIcon.width, shivIcon.height);
        host.appendChild(shivIcon);
      }
      if (shivIcon) shivIcon.style.display = on ? '' : 'none';
      shivOn = on;
    }
    return {update, drawPortrait, setVisible, setShiv, drawShiv, get shiv() { return shivOn; }, get shivIcon() { return shivIcon; }, current, level, state: st, sheets, settings: S, canvas,
      hit, get flash() { return life && life.flash; }, get arc() { return life && life.arc; }, get flashing() { return !!(life && life.anim); }, get stage() { return st.stage; },
      get ready() { return Object.values(sheets).every(s => s.ready); }};
  }
  // Playtest 8: the life bar's own sheet (#hud-life). The frame and the fill go by #hp[data-stage]; index.html writes the
  // fill's colour inline every frame (green / amber / red at 60 and 30), so the stages' colours here are !important.
  function lifeCss() {
    const ink = '#080a10', cane = 'repeating-linear-gradient(-45deg,#f6efe6 0 6px,#d3202e 6px 12px)';
    const frame = (glow) => `0 0 0 2px ${ink},2px 4px 0 ${ink}` + (glow ? ',' + glow : '');
    // the hit's crescent: the strips strips() drew, sized here in vmin (twice each one's reach along the edge, by its
    // depth). hit() moves them with a transform about the middle of their top edge, which is the edge of the screen.
    const A = SETTINGS.life.arc, glowLen = Math.max(A.glow[0], A.core[0]) * 200, lineLen = A.line[0] * 200;
    return `
      #hp.hk-life{gap:10px;transition:bottom .18s ease-out}
      #hp.hk-life.hk-bottom{top:auto}
      #hp.hk-life #hp-face{box-sizing:content-box;flex:none;border:3px solid #e6cc91;border-radius:3px;background:#0a0f18;box-shadow:${frame()};image-rendering:pixelated;
        transition:border-color .15s ease-out,box-shadow .15s ease-out}
      #hp.hk-life #hp-track{height:26px;border:5px solid transparent;border-radius:3px;margin-top:0;
        background:linear-gradient(#0a0f18,#0a0f18) padding-box,${cane} border-box;box-shadow:${frame()}}
      #hp.hk-life #hp-track::after{content:'';position:absolute;inset:0;pointer-events:none;
        background:repeating-linear-gradient(90deg,transparent 0,transparent calc(10% - 2px),rgba(8,10,16,.72) calc(10% - 2px),rgba(8,10,16,.72) 10%)}
      #hp.hk-life #hp-fill{box-shadow:inset 0 3px 0 rgba(255,255,255,.34),inset 0 -3px 0 rgba(0,0,0,.3)}
      #hp.hk-life #hp-num{position:absolute;right:6px;top:50%;transform:translateY(-50%);z-index:1;font:bold 12px/1 monospace;letter-spacing:.04em;color:#fff;
        text-shadow:1px 0 ${ink},-1px 0 ${ink},0 1px ${ink},0 -1px ${ink},1px 2px ${ink}}
      #hp.hk-life #hp-shiv{top:50% !important;transform:translateY(-50%)}
      #hp[data-stage="stoic"] #hp-fill{background:#5fd27a !important}
      #hp[data-stage="scowl"] #hp-fill{background:#f2b84b !important}
      #hp[data-stage="scowl"] #hp-face{border-color:#f2b84b}
      #hp[data-stage="hurt"] #hp-fill{background:#ff6a3c !important}
      #hp[data-stage="hurt"] #hp-face{border-color:#ff5a4a;box-shadow:${frame('0 0 14px rgba(255,40,30,.6),inset 0 0 0 1px #5a0a0a')}}
      #hp[data-stage="frantic"] #hp-fill{background:#ff2a1a !important;animation:hk-blink .34s steps(2,jump-none) infinite}
      #hp[data-stage="frantic"] #hp-face{border-color:#ff2a1a;box-shadow:${frame('0 0 20px rgba(255,30,20,.9)')};animation:hk-frantic .3s steps(2,jump-none) infinite}
      #hp[data-stage="frantic"] #hp-num{color:#ffd9d2}
      #hp[data-stage="down"] #hp-face{border-color:#7a1410;filter:grayscale(.6) brightness(.75)}
      @keyframes hk-frantic{from{transform:translate(-1px,0) rotate(-1.4deg)}to{transform:translate(1px,-1px) rotate(1.4deg)}}
      @keyframes hk-blink{from{filter:none}to{filter:brightness(1.55)}}
      @media (max-height:600px){#hp.hk-life.hk-bottom #hp-face{width:${SETTINGS.css[0]}px !important;height:${SETTINGS.css[1]}px !important}}
      @media (prefers-reduced-motion:reduce){#hp[data-stage="frantic"] #hp-face,#hp[data-stage="frantic"] #hp-fill{animation:none}}
      /* the hit flash: a quarter of the screen from each corner, the middle left clear; or (data-dir: the hit came from
         somewhere) one crescent on that side, painted by hit() */
      #hud-hit{position:fixed;inset:0;z-index:6;pointer-events:none;opacity:0;contain:strict;overflow:hidden;will-change:opacity}
      #hud-hit s,#hud-hit span{position:absolute;inset:0;will-change:opacity;text-decoration:none}
      #hud-hit i{position:absolute;width:50%;height:50%}
      #hud-hit span{opacity:0}
      #hud-hit[data-dir] span{opacity:1}
      #hud-hit[data-dir] s{opacity:0}
      #hud-hit canvas{position:absolute;left:0;top:0;opacity:0;transform-origin:50% 0;will-change:transform,opacity;pointer-events:none}
      #hud-hit canvas[data-k="glow"]{width:${glowLen}vmin;height:${A.depth}vmin}
      #hud-hit canvas[data-k="line"]{width:${lineLen}vmin;height:${A.lineDepth}vmin}
      #hud-hit i[data-c="tl"]{left:0;top:0;background:radial-gradient(farthest-corner at 0 0,rgba(255,22,14,.95) 0,rgba(240,14,10,.6) 24%,rgba(190,0,0,.2) 54%,rgba(190,0,0,0) 76%)}
      #hud-hit i[data-c="tr"]{right:0;top:0;background:radial-gradient(farthest-corner at 100% 0,rgba(255,22,14,.95) 0,rgba(240,14,10,.6) 24%,rgba(190,0,0,.2) 54%,rgba(190,0,0,0) 76%)}
      #hud-hit i[data-c="bl"]{left:0;bottom:0;background:radial-gradient(farthest-corner at 0 100%,rgba(255,22,14,.95) 0,rgba(240,14,10,.6) 24%,rgba(190,0,0,.2) 54%,rgba(190,0,0,0) 76%)}
      #hud-hit i[data-c="br"]{right:0;bottom:0;background:radial-gradient(farthest-corner at 100% 100%,rgba(255,22,14,.95) 0,rgba(240,14,10,.6) 24%,rgba(190,0,0,.2) 54%,rgba(190,0,0,0) 76%)}
      body[data-hud="clean"] #hud-hit,body.fe-cards #hud-hit,body.fe-diff #hud-hit{display:none}`;
  }
  // Launch polish: the HUD in pictures. Three things, all dressing on what index.html already writes:
  //   * the counters (#ammo): each becomes a small tile with an icon (the silenced .22, a lump of coal, the wrapped
  //     gift grenade, a gingerbread man, a vial of frost dust) and its number. index.html still builds the line with
  //     replaceChildren(<b>.22 6/10</b> ...); an observer on #ammo's own child list (not its subtree, so what it does
  //     to a <b> never calls it back) tags each <b> and splits its text in two spans. The words are still there to
  //     be read by a test or a screen reader (textContent is unchanged), just not painted.
  //   * the prompts (#objective, #help): the key or button a cue starts with (SPACE SAVE, R-CLICK/CTRL ROLL, A ACT,
  //     D-PAD UP LURE) is drawn as a keycap, or as a pad button in the pad's own colours while the pad is the
  //     controls (PortGamepad.enabled). The mouse, the arrows, the sticks and the D-pad are pictures.
  //     index.html writes both lines with el.textContent = ... every frame. The two elements are given a textContent
  //     of their own: the setter does nothing at all when the text and the device are what is already shown (so no
  //     DOM write and no layout on a frame where nothing changed, which is all but a few of them), and otherwise
  //     builds the line again; the getter is the browser's, and reads back exactly the text that was set, since every
  //     character of it is kept, in order (a bracket or a word that isn't painted is still in the tree).
  // Nothing is added to #hud itself, so the rules that hide it (data-hud minimal / clean, body.fe-cards) apply as before.
  const KIT = {enabled: true, gold: '#e6cc91', crimson: '#b3243b', slate: '#111927'};
  const KEYS = ['SPACE', 'SHIFT', 'TAB', 'CTRL', 'ALT', 'ENTER', 'ESC', 'ARROWS', 'MOUSE', 'R-CLICK', 'L-CLICK', 'LMB', 'RMB', 'F1', '?',
    ...'BCDEFGHJKLMNOPQRSTUVWXYZ'];   // (not A or I: a line may start with the word)
  const WORD_KEYS = KEYS.filter(k => k.length > 1);
  const PADS = ['D-PAD UP', 'D-PAD DOWN', 'D-PAD LEFT', 'D-PAD RIGHT', 'D-UP', 'D-DOWN', 'D-LEFT', 'D-RIGHT', 'L-STICK', 'R-STICK',
    'LB', 'RB', 'LT', 'RT', 'L3', 'R3', 'START', 'BACK', 'A', 'B', 'X', 'Y'];
  // the pictures: which token is drawn as which icon (the rest are caps with their own letters on)
  const GLYPH = {'MOUSE': 'mouse', 'LMB': 'mouse-l', 'L-CLICK': 'mouse-l', 'RMB': 'mouse-r', 'R-CLICK': 'mouse-r', 'ARROWS': 'arrows',
    'L-STICK': 'stick-l', 'R-STICK': 'stick-r', 'D-UP': 'dpad-u', 'D-DOWN': 'dpad-d', 'D-LEFT': 'dpad-l', 'D-RIGHT': 'dpad-r',
    'D-PAD UP': 'dpad-u', 'D-PAD DOWN': 'dpad-d', 'D-PAD LEFT': 'dpad-l', 'D-PAD RIGHT': 'dpad-r'};
  const escRe = t => t.replace(/[.*+?^${}()|[\]\\\/-]/g, '\\$&');
  const lead = list => {
    const tk = '(?:' + [...list].sort((a, b) => b.length - a.length).map(escRe).join('|') + ')';
    return {cue: new RegExp('^(\\[?)(' + tk + '(?:\\s?\\/\\s?' + tk + ')*)(\\]?)(?=\\s+\\S)'), each: new RegExp('(' + tk + ')')};
  };
  const LEAD = {keys: lead(KEYS), pad: lead([...PADS, ...WORD_KEYS])};
  // A line of prompts as parts, in order: {text}, {text, key, pad}, {text, hide}, and {open} / {close} round each cue.
  // Joined, the parts' text is the line, to the character. A cue is a stretch of the line between ' · ' (or a line of
  // its own) that starts with a key or button, or several with a slash between (R-CLICK/CTRL, E / W), perhaps in
  // brackets ([F1/?]), and goes on to say what it does.
  function parse(text, pad) {
    const out = [], L = pad ? LEAD.pad : LEAD.keys;
    const say = (t, kind) => { if (t) out.push(kind ? {text: t, [kind]: true} : {text: t}); };
    String(text).split(/(\n)/).forEach(line => {
      if (line === '\n') return say(line);
      line.split(/( · )/).forEach(seg => {
        const m = seg !== ' · ' && L.cue.exec(seg);
        if (!m) return say(seg);
        out.push({open: true});
        say(m[1], 'hide');
        m[2].split(L.each).forEach((t, i) => { if (i % 2) out.push({text: t, key: true, pad: pad && PADS.includes(t)}); else say(t); });
        say(m[3], 'hide');
        say(seg.slice(m[0].length));
        out.push({close: true});
      });
    });
    return out;
  }
  const svg = body => 'url("data:image/svg+xml,' + encodeURIComponent("<svg xmlns='http://www.w3.org/2000/svg' " + body + '</svg>') + '")';
  function icons() {
    const G = KIT.gold, C = KIT.crimson, S = KIT.slate, lit = '#fff3d6';
    const mouse = side => svg(`viewBox='0 0 14 18'><rect x='1' y='1' width='12' height='16' rx='6' fill='${S}' stroke='${G}' stroke-width='1.4'/>` +
      (side === 'l' ? `<path d='M7 1.7A5.3 5.3 0 0 0 1.7 7v1H7z' fill='${C}'/>` : side === 'r' ? `<path d='M7 1.7A5.3 5.3 0 0 1 12.3 7v1H7z' fill='${C}'/>` : `<rect x='6' y='3.4' width='2' height='3.4' rx='1' fill='${G}'/>`) +
      `<path d='M1.7 8h10.6M7 1.7V8' stroke='${G}' stroke-width='1.2' fill='none'/>`);
    const key = (x, y, d) => `<rect x='${x + .6}' y='${y + .6}' width='7.8' height='7.8' rx='1.4' fill='${S}' stroke='${G}' stroke-width='1.1'/><path d='${d}' fill='${G}'/>`;
    const stick = ch => svg(`viewBox='0 0 18 18'><circle cx='9' cy='9' r='8' fill='${S}' stroke='${G}' stroke-width='1.4'/><circle cx='9' cy='9' r='5' fill='#24324a' stroke='#9fb3d6' stroke-width='.8'/>` +
      `<text x='9' y='12.2' font-family='monospace' font-size='8.5' font-weight='bold' text-anchor='middle' fill='#fff3d6'>${ch}</text>`);
    const arm = {u: "x='7.4' y='1.9' width='3.2' height='4.2'", d: "x='7.4' y='11.9' width='3.2' height='4.2'", l: "x='1.9' y='7.4' width='4.2' height='3.2'", r: "x='11.9' y='7.4' width='4.2' height='3.2'"};
    const dpad = a => svg(`viewBox='0 0 18 18'><path d='M6.5 1h5v5.5H17v5h-5.5V17h-5v-5.5H1v-5h5.5z' fill='#24324a' stroke='${G}' stroke-width='1.2' stroke-linejoin='round'/><rect ${arm[a]} fill='${lit}'/>`);
    return {
      // the counters
      pistol: svg(`viewBox='0 0 24 24' shape-rendering='crispEdges'><rect x='1' y='8' width='9' height='4' fill='#59636f'/><rect x='1' y='8' width='9' height='1' fill='#8f9baa'/>` +
        `<rect x='10' y='7' width='11' height='5' fill='#cfd6de'/><rect x='10' y='11' width='11' height='1' fill='#8f9baa'/><rect x='12' y='8' width='5' height='1' fill='#59636f'/>` +
        `<rect x='15' y='12' width='5' height='8' fill='#7a5233'/><rect x='15' y='12' width='1' height='8' fill='#5a3b23'/><rect x='20' y='12' width='2' height='2' fill='#cfd6de'/>` +
        `<rect x='11' y='12' width='4' height='1' fill='#8f9baa'/><rect x='11' y='13' width='1' height='3' fill='#8f9baa'/><rect x='11' y='15' width='4' height='1' fill='#8f9baa'/><rect x='0' y='9' width='1' height='2' fill='${C}'/>`),
      coal: svg(`viewBox='0 0 24 24'><path d='M5 9l5-5 7 1 4 6-2 8-8 2-6-4z' fill='#15171d' stroke='#8a93a3' stroke-width='1.3' stroke-linejoin='round'/>` +
        `<path d='M10 4l2 6 9 1M12 10l-1 11M12 10l-7-1' stroke='#4a505c' stroke-width='1.1' fill='none'/><path d='M12.6 5.4l3.6.6 1.6 2.6-4.4-.6z' fill='#7d8696'/><circle cx='8.4' cy='15.6' r='1.5' fill='#ff7a3c'/>`),
      gift: svg(`viewBox='0 0 24 24' shape-rendering='crispEdges'><rect x='3' y='9' width='18' height='12' fill='${C}'/><rect x='3' y='9' width='18' height='3' fill='#d23a52'/><rect x='10' y='9' width='4' height='12' fill='${G}'/>` +
        `<rect x='3' y='13' width='18' height='2' fill='${G}'/><rect x='7' y='5' width='4' height='3' fill='${G}'/><rect x='13' y='5' width='4' height='3' fill='${G}'/><rect x='10' y='6' width='4' height='3' fill='#fff3d6'/>` +
        `<rect x='18' y='2' width='4' height='1' fill='#cfd6de'/><rect x='18' y='2' width='1' height='4' fill='#cfd6de'/><rect x='21' y='2' width='1' height='4' fill='#cfd6de'/><rect x='18' y='5' width='4' height='1' fill='#cfd6de'/><rect x='16' y='6' width='3' height='1' fill='#cfd6de'/>`),
      cookie: svg(`viewBox='0 0 24 24'><g fill='#b9703a' stroke='#6e3f1c' stroke-width='1.1' stroke-linejoin='round'><circle cx='12' cy='6' r='4'/><path d='M3.5 10.5h17v3.6h-5l2.6 7.4h-4.2L12 16.4l-1.9 5.1H5.9l2.6-7.4h-5z'/></g>` +
        `<circle cx='10.6' cy='5.4' r='.8' fill='#2a160a'/><circle cx='13.4' cy='5.4' r='.8' fill='#2a160a'/><path d='M10.4 7.4q1.6 1.3 3.2 0' stroke='#fff3d6' stroke-width='.9' fill='none'/><circle cx='12' cy='11.8' r='.9' fill='${C}'/><circle cx='12' cy='14.4' r='.9' fill='#5fd27a'/>` +
        `<path d='M4.6 11.4v1.8M19.4 11.4v1.8' stroke='#fff3d6' stroke-width='.9'/>`),
      dust: svg(`viewBox='0 0 24 24'><rect x='9.5' y='2' width='5' height='3.4' rx='.8' fill='#b58a55' stroke='#6e4f2a' stroke-width='.8'/><path d='M10 5.4h4v4.2l4.6 8.2a2.4 2.4 0 0 1-2.1 3.6h-9a2.4 2.4 0 0 1-2.1-3.6L10 9.6z' fill='#0f1a2a' stroke='#bfe9ff' stroke-width='1.2' stroke-linejoin='round'/>` +
        `<path d='M8.1 14.2h7.8l2 3.6a1.4 1.4 0 0 1-1.2 2.1H7.3a1.4 1.4 0 0 1-1.2-2.1z' fill='#7fd8ff'/><path d='M10.4 16.9h.01M13.6 18.3h.01M12.6 15.6h.01' stroke='#fff' stroke-width='1.5' stroke-linecap='round'/>` +
        `<path d='M19.5 4v4M17.5 6h4M4.5 8.6v2.8M3.1 10h2.8' stroke='#bfe9ff' stroke-width='1.1' stroke-linecap='round'/>`),
      // the prompts
      mouse: mouse(''), 'mouse-l': mouse('l'), 'mouse-r': mouse('r'),
      arrows: svg(`viewBox='0 0 27 18'>` + key(9, 0, 'M13.5 2.6l2.4 3.8h-4.8z') + key(0, 9, 'M2.6 13.5l3.8-2.4v4.8z') + key(9, 9, 'M13.5 15.4l2.4-3.8h-4.8z') + key(18, 9, 'M24.4 13.5l-3.8-2.4v4.8z')),
      'stick-l': stick('L'), 'stick-r': stick('R'), 'dpad-u': dpad('u'), 'dpad-d': dpad('d'), 'dpad-l': dpad('l'), 'dpad-r': dpad('r')};
  }
  // a counter's text starts with its name: [what it starts with, its picture, what it is]
  const AMMO = [[/^\.22\s+/, 'pistol', 'SILENCED .22'], [/^COAL\s+/, 'coal', 'COAL'], [/^GIFT\s+/, 'gift', 'PRESENT GRENADE'], [/^COOKIE\s+/, 'cookie', 'COOKIE'], [/^DUST\s+/, 'dust', 'FROST DUST']];
  // Playtest 5 (Jamie forgot which button throws the Present Grenade, and that a cookie can be eaten): the tiles that
  // are a button carry it, a small keycap after the number, the keyboard's or the pad's as the controls change. Drawn
  // by CSS (::after, attr(data-key)), so the counter's text is still exactly index.html's.
  const AMMO_KEYS = {pistol: ['LMB', 'RT'], gift: ['E', 'RB'], cookie: ['X', 'D-LEFT']};
  function css() {
    const I = icons(), G = KIT.gold, C = KIT.crimson, S = KIT.slate;
    const pic = (open, close, names) => names.map(n => `${open}="${n}"]${close}{background-image:${I[n]}}`).join('\n      ');
    return `
      /* the counters: a tile each, its picture and its number */
      #ammo.hk b[data-ammo]{position:relative;display:inline-flex;align-items:center;gap:5px;margin-left:5px;padding:2px 7px 2px 4px;vertical-align:bottom;
        background:linear-gradient(rgba(27,38,56,.9),rgba(17,25,39,.9));border:1px solid rgba(230,204,145,.6);border-bottom:2px solid ${G};border-radius:3px;box-shadow:1px 2px #080a10;color:#fff3d6}
      #ammo.hk b[data-ammo]:first-child{margin-left:0}
      #ammo.hk b[data-ammo]::before{content:'';flex:none;width:18px;height:18px;background:center/contain no-repeat;filter:drop-shadow(1px 1px #080a10)}
      #ammo.hk b[data-ammo].out{color:#ff5a4a;border-color:${C};border-bottom-color:#ff5a4a}
      #ammo.hk b[data-ammo].dim{opacity:.45}
      #ammo.hk b[data-ammo][data-key]::after{content:attr(data-key);flex:none;margin-left:1px;padding:0 4px;font:bold 10px/13px monospace;letter-spacing:.02em;
        color:#fff3d6;background:linear-gradient(#24324a,${S});border:1px solid ${G};border-bottom-width:2px;border-radius:3px;box-shadow:1px 1px #080a10}
      #ammo.hk b[data-ammo="gift"][data-key]::after{border-color:#ff8a7a;color:#ffe2dc}
      #ammo.hk .hk-w,.hk-seg .hk-x{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
      ${pic('#ammo.hk b[data-ammo', '::before', ['pistol', 'coal', 'gift', 'cookie', 'dust'])}
      /* the prompts: a cue is its key and its verb, kept together when the line wraps */
      #help.hk{line-height:1.85;max-width:400px;border-left:2px solid ${C};background:rgba(17,25,39,.8)}
      #objective.hk{line-height:1.85}
      .hk-seg{position:relative;white-space:nowrap}
      .hk-key{display:inline-block;box-sizing:border-box;min-width:19px;height:18px;margin:0 4px 0 0;padding:0 5px;vertical-align:middle;position:relative;top:-1px;
        font:bold 11px/15px monospace;letter-spacing:.02em;text-align:center;text-shadow:none;white-space:nowrap;color:#fff3d6;
        background:linear-gradient(#24324a,${S});border:1px solid ${G};border-bottom-width:3px;border-radius:3px;box-shadow:1px 2px #080a10}
      /* the pad: the face buttons in their own colours, the shoulders and the rest as pills */
      .hk-key.hk-pad:not([data-i]){line-height:16px;border:1px solid #9fb3d6;border-radius:9px;background:#24324a;padding:0 6px}
      .hk-key.hk-pad[data-k="A"],.hk-key.hk-pad[data-k="B"],.hk-key.hk-pad[data-k="X"],.hk-key.hk-pad[data-k="Y"]{width:18px;min-width:18px;padding:0;border-radius:50%;border-color:#080a10;color:#0b0f17}
      .hk-key.hk-pad[data-k="A"]{background:#5fd27a}
      .hk-key.hk-pad[data-k="B"]{background:#ff6a5c}
      .hk-key.hk-pad[data-k="X"]{background:#6aa8ff}
      .hk-key.hk-pad[data-k="Y"]{background:#f2c84b}
      .hk-key.hk-pad[data-k="LT"],.hk-key.hk-pad[data-k="RT"]{border-radius:3px 3px 9px 9px}
      /* the pictures: the token's own text stays in the tree, unpainted */
      .hk-key[data-i]{min-width:0;width:18px;height:18px;padding:0;border:0;border-radius:0;background:center/contain no-repeat;box-shadow:none;font-size:0;letter-spacing:0;filter:drop-shadow(1px 2px #080a10)}
      .hk-key[data-i="arrows"]{width:27px}
      .hk-key[data-i^="mouse"]{width:14px}
      ${pic('.hk-key[data-i', '', ['mouse', 'mouse-l', 'mouse-r', 'arrows', 'stick-l', 'stick-r', 'dpad-u', 'dpad-d', 'dpad-l', 'dpad-r'])}`;
  }
  const kit = {installed: false, style: null, lines: [], writes: 0, ammo: null, ammoPad: null};
  // The counters' keycaps (AMMO_KEYS) for the controls in use; cheap enough to ask every frame (create().update does).
  function ammoKeys(force) {
    const el = kit.ammo, pad = padOn();
    if (!el || (!force && pad === kit.ammoPad)) return;
    kit.ammoPad = pad;
    for (const b of el.children) { const k = AMMO_KEYS[b.dataset && b.dataset.ammo]; if (k) b.dataset.key = k[pad ? 1 : 0]; }
  }
  const padOn = () => !!(window.PortGamepad && PortGamepad.enabled);
  function build(el, text, pad) {
    const nodes = []; let seg = null;
    for (const p of parse(text, pad)) {
      if (p.open) { seg = document.createElement('span'); seg.className = 'hk-seg'; nodes.push(seg); continue; }
      if (p.close) { seg = null; continue; }
      let n;
      if (p.key) {
        n = document.createElement('kbd'); n.className = p.pad ? 'hk-key hk-pad' : 'hk-key'; n.dataset.k = p.text; n.textContent = p.text;
        if (GLYPH[p.text]) { n.dataset.i = GLYPH[p.text]; n.title = p.text; }
      } else if (p.hide) { n = document.createElement('span'); n.className = 'hk-x'; n.textContent = p.text; }
      else n = document.createTextNode(p.text);
      if (seg) seg.appendChild(n); else nodes.push(n);
    }
    el.replaceChildren(...nodes);
    kit.writes++;
  }
  // The element's own textContent (see the note above): the same text in, the same text out, and nothing done when nothing changed.
  function prompts(el) {
    const own = Object.getOwnPropertyDescriptor(Node.prototype, 'textContent');
    if (!el || !own || !own.get || !own.set || el.dataset.hk) return null;
    const line = {el, text: own.get.call(el), pad: padOn()};
    el.dataset.hk = '1'; el.classList.add('hk');
    Object.defineProperty(el, 'textContent', {configurable: true, enumerable: true,
      get() { return own.get.call(el); },
      set(v) {
        v = v == null ? '' : String(v); const pad = padOn();
        if (v === line.text && pad === line.pad) return;
        line.text = v; line.pad = pad;
        try { build(el, v, pad); } catch (e) { own.set.call(el, v); }
      }});
    try { build(el, line.text, line.pad); } catch (e) { own.set.call(el, line.text); }
    kit.lines.push(line);
    return line;
  }
  function counters(el) {
    if (!el || el.dataset.hk || typeof MutationObserver === 'undefined') return;
    el.dataset.hk = '1'; el.classList.add('hk');
    const dress = () => {
      for (const b of el.children) {
        if (b.tagName !== 'B' || b.dataset.ammo) continue;
        const text = b.textContent, kind = AMMO.find(a => a[0].test(text));
        if (!kind) continue;
        const cut = kind[0].exec(text)[0].length, w = document.createElement('span'), n = document.createElement('span');
        w.className = 'hk-w'; w.textContent = text.slice(0, cut); n.className = 'hk-n'; n.textContent = text.slice(cut);
        b.dataset.ammo = kind[1]; b.title = kind[2]; b.replaceChildren(w, n);   // 'COAL ' + '3': the same text, in two spans
      }
      ammoKeys(true);
    };
    kit.ammo = el;
    new MutationObserver(dress).observe(el, {childList: true});   // #ammo's own children only: what dress() does is inside a <b>, which is not that
    dress();
  }
  function install() {
    if (kit.installed || !KIT.enabled || typeof document === 'undefined') return kit;
    kit.installed = true;
    try {
      kit.style = document.createElement('style'); kit.style.id = 'hud-kit'; kit.style.textContent = css(); document.head.appendChild(kit.style);
      counters(document.querySelector('#ammo'));
      prompts(document.querySelector('#objective')); prompts(document.querySelector('#help'));
    } catch (e) { console.warn('hud: the keycaps and icons are off', e); }
    return kit;
  }
  // The HUD that is in the page, not on the canvas (the health bar with its portrait, the minimap, the floor's name, the
  // phase), as boxes in a canvas's own pixels, null for one that is not showing: what fps.js, boss.js and part3.js draw
  // on the canvas keeps clear of them. They are sized in CSS px and the canvas is scaled to the window, so in a small
  // window they reach further across it. Read again when one is shown or hidden, the window changes, or DOM.every s:
  // reading them every frame, straight after the frame's HUD writes, would force a layout each time (task 238's review).
  const DOM = {every: .25, boxes: {hp: '#hp', minimap: '#minimap', title: '#title', state: '#state'}};
  const dom = {els: {}, sig: '', at: -1, canvas: null, out: {}};
  function domBoxes(canvas) {
    if (!canvas || !canvas.getBoundingClientRect) return {};
    let sig = innerWidth + 'x' + innerHeight + ',' + canvas.width + 'x' + canvas.height + ',' + (document.body.dataset.hud || '');
    for (const [name, sel] of Object.entries(DOM.boxes)) {
      let el = dom.els[name];
      if (!el || !el.isConnected) el = dom.els[name] = document.querySelector(sel);
      sig += ',' + (el ? el.style.display + '/' + (el.parentElement ? el.parentElement.style.display : '') + '/' + el.className + '/' + el.style.bottom : '-');   // (the life bar's anchor and its lift move #hp)
    }
    const now = performance.now() / 1000;
    if (canvas === dom.canvas && sig === dom.sig && now - dom.at < DOM.every && now >= dom.at) return dom.out;
    dom.canvas = canvas; dom.sig = sig; dom.at = now;
    const c = canvas.getBoundingClientRect(), out = dom.out = {};
    if (!c.width || !c.height) return out;
    const kx = canvas.width / c.width, ky = canvas.height / c.height;
    for (const name of Object.keys(DOM.boxes)) {
      const r = dom.els[name] ? dom.els[name].getBoundingClientRect() : null;
      out[name] = r && r.width && r.height ? {x: (r.left - c.left) * kx, y: (r.top - c.top) * ky, w: r.width * kx, h: r.height * ky} : null;
    }
    return out;
  }
  return {create, SETTINGS, level, angleOf, edgeOf, domBoxes, DOM, kit: {install, parse, state: kit, SETTINGS: KIT, KEYS, PADS, GLYPH}};
}());
