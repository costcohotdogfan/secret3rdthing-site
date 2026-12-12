// End-of-floor results. All state arrives in data; drawing leaves the caller's context intact.
//
// Playtest 8 (Jamie and Luke, the Yachtmaster run at 04:56): the results are a page of the same monitor as the front
// end (port3d/frontend.js), one of the elves' green spy CRTs:
//   * a dark phosphor tube in a bezel with corner brackets, under scanlines, headed [ NORTH POLE OPS // MISSION DEBRIEF ];
//   * FLOOR n CLEAR in the title's red blackletter, the one thing on the screen that is not green;
//   * the rank as a phosphor stamp that comes down on the page, and its line;
//   * the figures as a terminal table (TIME against PAR, SCORE, KILLS, KNOCKOUTS, ALERTS, EVIDENCE FOUND, WRONG KILLS);
//   * what to press, in a box at the foot.
// The grading and the ranks' names are as they were. The faces are the front end's (FE Blackletter, FE Terminal) where it
// has loaded them (the 3D port); anywhere else (the classic 2D page) the stacks fall back to a local blackletter and the
// system's monospace, and the sizes follow whichever face answers.
//
// data, beyond the figures (all optional):
//   prompt   the foot's line. Default: the 3D port's R / ENTER / SPACE · NEW OPERATION. '' or false: no foot.
//   final    false: another floor follows, so the page does not say OPERATION COMPLETE.
//   reveal   false: the page is drawn whole at once (it otherwise prints itself over LOOK.reveal s when it comes up).
window.Stats = (function () {
  'use strict';

  // Time ranks against the floor's par (data.par, seconds, from the level):
  // S inside par, A within PAR_A x par, B within PAR_B x par. DEFAULT_PAR when
  // a level doesn't say.
  const DEFAULT_PAR = 300, PAR_A = 1.5, PAR_B = 2;

  // The monitor: frontend.js's palette and faces, by its names, and the page's own words.
  const LOOK = {
    p: '#52ff88', p2: '#38d868', dim: '#2a9d58', line: '#1c6e40', text: '#b9ffd0', red: '#f2200c', bad: '#ff4a36', gold: '#ffd75a',
    mono: "'FE Terminal', 'VT323', 'Lucida Console', Consolas, 'Courier New', monospace",
    black: "'FE Blackletter', 'UnifrakturCook', 'Old English Text MT', 'Engravers Old English BT', Luminari, Georgia, serif",
    doom: "'FE Doom', Impact, Haettenschweiler, 'Arial Narrow Bold', sans-serif",
    plain: 'Georgia, serif',   // where the blackletter stack ends: the same width in both means there is no blackletter here
    head: '[ NORTH POLE OPS // MISSION DEBRIEF ]', id: 'ELFCOM-7 · EYES ONLY',
    done: 'OPERATION COMPLETE', results: 'MISSION RESULTS',
    prompt: 'R / ENTER / SPACE · NEW OPERATION',
    reveal: 1.25,   // s: the header, the rows one at a time, the stamp coming down, the prompt
  };
  const glowP = 'rgba(82,255,136,.6)', glowR = 'rgba(255,40,16,.45)';

  // The page prints itself when it comes up: the clock starts again whenever it has not been drawn for half a second.
  let upAt = 0, drawnAt = -1e9, scanTile = null;
  const clock = () => (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());
  const still = () => { try { return !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; } };

  function roundRect(ctx, x, y, w, h, r) {
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    ctx.beginPath(); ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  // One dark row in every `step`, over the type as well as the glass.
  function scanlines(ctx, w, h, step, alpha) {
    if (!scanTile || scanTile.height !== step) {
      scanTile = document.createElement('canvas'); scanTile.width = 2; scanTile.height = step;
      const c = scanTile.getContext('2d'); c.fillStyle = '#000'; c.fillRect(0, 0, 2, Math.max(1, Math.round(step / 3)));
    }
    const pat = ctx.createPattern(scanTile, 'repeat'); if (!pat) return;
    ctx.save(); ctx.globalAlpha = alpha; ctx.fillStyle = pat; ctx.fillRect(0, 0, w, h); ctx.restore();
  }

  function draw(ctx, w, h, data) {
    const d = data || {};
    const fs = Math.max(12, Math.floor(h / 28));
    const alerts = Number(d.alerts) || 0;
    // Playtest 5: KILLS is every hostile taken out for good (a gun, a grenade, a barrel, the shiv: the 3D port's
    // combat.js); the rank still goes by real deaths only (d.lethal, which is what `kills` counted before), so a
    // silent .22 run grades as it always did. The 2D game has no `lethal`: its kills are its deaths.
    const kills = Number(d.kills) || 0;
    const lethal = d.lethal != null && Number.isFinite(Number(d.lethal)) ? Number(d.lethal) : kills;
    const wrong = Number(d.wrongKills) || 0;
    const seconds = Math.max(0, Number(d.time) || 0);
    const par = Number(d.par) || DEFAULT_PAR;
    const rank = wrong ? 'D' : alerts === 0 && lethal === 0 && seconds < par ? 'S'
      : alerts <= 1 && lethal <= 1 && seconds < par * PAR_A ? 'A'
      : alerts <= 3 && lethal <= 3 && seconds < par * PAR_B ? 'B' : 'C';
    // The name for the letter (Dialogue.ranks, task 93); CHECKED THRICE (all
    // the Evidence in the game) beats whatever was earned. No data: the letter.
    const D = typeof Dialogue !== 'undefined' ? Dialogue : {};
    const named = d.checkedThrice && D.checkedThrice ? D.checkedThrice
      : (D.ranks || []).find((r) => r.grade === rank) || { name: rank, line: '' };
    // The stamp is phosphor whatever the grade (the letter is said beside RANK); CHECKED THRICE alone is gold.
    const thrice = !!(d.checkedThrice && D.checkedThrice);
    const color = thrice ? LOOK.gold : LOOK.p;
    const mmss = (t) => Math.floor(t / 60).toString().padStart(2, '0') + ':' + Math.floor(t % 60).toString().padStart(2, '0');
    // [label, value, what follows it in a fainter hand, is it bad news]
    const rows = [
      ['TIME', mmss(seconds), ' / PAR ' + mmss(par)], ['SCORE', String(d.score || 0).padStart(6, '0')],
      ['KILLS', kills], ['KNOCKOUTS', d.knockouts || 0], ['ALERTS', alerts],
      ['EVIDENCE FOUND', (d.evidenceFound || 0) + '/' + (d.evidenceTotal || 0)],
      ['WRONG KILLS', wrong, '', wrong > 0],
    ];
    const prompt = d.prompt === undefined || d.prompt === null ? LOOK.prompt : d.prompt ? String(d.prompt) : '';
    const final = d.final !== false;

    // The page is 30 x 23 of its own unit: the old page's (h / 28) where there is room, less in a small or narrow view.
    const u = Math.max(5, Math.min(fs, (w - 24) / 30, (h - 24) / 23));
    const panelW = u * 30, panelH = u * 23;
    // (a little above the middle: the 3D port's front end puts its own line under the page)
    const x = (w - panelW) / 2, y = Math.max(u * .5, (h - panelH) / 2 - u * .45), cx = w / 2;
    const px = (n) => Math.max(1, Math.round(n));

    // the reveal's clock
    const now = clock();
    if (now - drawnAt > 500) upAt = now;
    drawnAt = now;
    const quiet = d.reveal === false || still();
    const t = quiet ? 1e3 : (now - upAt) / 1000;

    ctx.save();
    ctx.textBaseline = 'middle'; ctx.lineJoin = 'miter'; ctx.setLineDash([]);
    // The terminal face is narrow and sits small on its body: it is set larger when it is the one that answers.
    ctx.font = '100px ' + LOOK.mono;
    const k = Math.max(1, Math.min(1.4, 56 / Math.max(1, ctx.measureText('0').width)));
    const mono = (size) => px(u * size * k) + 'px ' + LOOK.mono;
    const spaced = (em, size) => { if ('letterSpacing' in ctx) ctx.letterSpacing = em ? (u * size * k * em).toFixed(2) + 'px' : '0px'; };
    const glow = (c, blur) => { ctx.shadowColor = c || 'transparent'; ctx.shadowBlur = c ? blur : 0; ctx.shadowOffsetX = ctx.shadowOffsetY = 0; };
    // One line, never wider than `max`: the face comes down to fit (a maxWidth would squash the letters instead).
    const fit = (text, size, max, font) => {
      let s = size;
      ctx.font = (font || mono)(s);
      const tw = ctx.measureText(text).width;
      if (tw > max && tw > 0) { s = size * max / tw; ctx.font = (font || mono)(s); }
      return s;
    };
    const rule = (yy, dashed) => {
      ctx.save(); glow(dashed ? null : glowP, u * .3);
      ctx.strokeStyle = dashed ? LOOK.line : LOOK.p2; ctx.lineWidth = px(u * .05);
      if (dashed) ctx.setLineDash([px(u * .28), px(u * .2)]);
      const ly = Math.round(yy) + (ctx.lineWidth % 2 ? .5 : 0);
      ctx.beginPath(); ctx.moveTo(x + u * 1.4, ly); ctx.lineTo(x + panelW - u * 1.4, ly); ctx.stroke();
      ctx.restore();
    };

    // ---- the glass: the game behind goes dark and green, the tube's corners darker
    ctx.globalAlpha = Math.min(1, t / .12);
    ctx.fillStyle = 'rgba(1,6,4,.86)'; ctx.fillRect(0, 0, w, h);
    const far = Math.hypot(w, h) * .6, tube = ctx.createRadialGradient(cx, h * .44, 0, cx, h * .44, far);
    tube.addColorStop(0, 'rgba(6,36,20,.9)'); tube.addColorStop(.55, 'rgba(3,18,10,.82)'); tube.addColorStop(1, 'rgba(0,3,1,.94)');
    ctx.fillStyle = tube; ctx.fillRect(0, 0, w, h);

    // ---- the monitor: its bezel, the tube, the border, a bracket in each corner
    const r = u * .4;
    ctx.save(); glow('rgba(56,216,104,.3)', u * 1.5);
    ctx.fillStyle = '#17362a'; roundRect(ctx, x - u * .36, y - u * .36, panelW + u * .72, panelH + u * .72, r + u * .36); ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#07140d'; roundRect(ctx, x - u * .28, y - u * .28, panelW + u * .56, panelH + u * .56, r + u * .28); ctx.fill();
    const face = ctx.createLinearGradient(0, y, 0, y + panelH);
    face.addColorStop(0, '#051e10'); face.addColorStop(1, '#020e08');
    ctx.fillStyle = face; roundRect(ctx, x, y, panelW, panelH, r); ctx.fill();
    ctx.save(); roundRect(ctx, x, y, panelW, panelH, r); ctx.clip();
    const lit = ctx.createRadialGradient(cx, y + panelH * .42, 0, cx, y + panelH * .42, panelW * .62);
    lit.addColorStop(0, 'rgba(56,216,104,.1)'); lit.addColorStop(1, 'rgba(56,216,104,0)');
    ctx.fillStyle = lit; ctx.fillRect(x, y, panelW, panelH);
    ctx.restore();
    ctx.strokeStyle = LOOK.p2; ctx.lineWidth = px(u * .08);
    roundRect(ctx, x + ctx.lineWidth / 2, y + ctx.lineWidth / 2, panelW - ctx.lineWidth, panelH - ctx.lineWidth, r); ctx.stroke();
    ctx.save(); glow(glowP, u * .35);
    ctx.strokeStyle = LOOK.p; ctx.lineWidth = px(u * .11); ctx.lineCap = 'square';
    const arm = u * 1.05, inset = u * .5;
    for (const [bx, by, sx, sy] of [[x + inset, y + inset, 1, 1], [x + panelW - inset, y + inset, -1, 1], [x + inset, y + panelH - inset, 1, -1], [x + panelW - inset, y + panelH - inset, -1, -1]]) {
      const qx = Math.round(bx) + .5 * sx, qy = Math.round(by) + .5 * sy;
      ctx.beginPath(); ctx.moveTo(qx, qy + arm * sy); ctx.lineTo(qx, qy); ctx.lineTo(qx + arm * sx, qy); ctx.stroke();
    }
    ctx.restore();
    ctx.globalAlpha = 1;

    const left = x + u * 2.2, right = x + panelW - u * 2.2, inner = right - left;

    // ---- the header bar: whose page this is
    if (t >= .04) {
      const bl = x + u * 1.7, br = x + panelW - u * 1.7, by = y + u * 1.36;
      glow(glowP, u * .22); spaced(.1, .62);
      const hs = fit(LOOK.head, .62, br - bl);
      ctx.textAlign = 'left'; ctx.fillStyle = LOOK.p2; ctx.fillText(LOOK.head, bl, by);
      const headW = ctx.measureText(LOOK.head).width;
      ctx.font = mono(hs);
      if (headW + ctx.measureText(LOOK.id).width + u * 1.2 <= br - bl) { ctx.textAlign = 'right'; ctx.fillStyle = LOOK.dim; ctx.fillText(LOOK.id, br, by); }   // (dropped where the two would meet)
      spaced(0); glow(null);
      rule(y + u * 2.04, true);
    }

    // ---- the floor, in the 1993 DOOM ice-chrome hand: condensed angular steel over the monitor
    if (t >= .1) {
      const title = 'FLOOR ' + (d.floor || 1) + ' CLEAR';
      const titleFont = (size) => '900 ' + px(u * size) + 'px ' + LOOK.doom;
      const ts = fit(title, 2.75, inner, titleFont) * u, ty = y + u * 3.82;
      ctx.textAlign = 'center';
      if (window.PortFrontend && PortFrontend.drawDoomText) {
        PortFrontend.drawDoomText(ctx, title, cx, ty, ts, {letterSpacing: .05});
      } else {
        ctx.save(); ctx.font = '900 ' + px(ts) + 'px ' + LOOK.doom; ctx.lineJoin = 'miter'; ctx.miterLimit = 2;
        for (const [dd, col] of [[.06, '#04080e'], [.03, '#142940']]) { ctx.fillStyle = col; ctx.fillText(title, cx + ts * dd * .25, ty + ts * dd); }
        ctx.lineWidth = Math.max(2, ts * .05); ctx.strokeStyle = '#06101a'; ctx.strokeText(title, cx, ty);
        const cg = ctx.createLinearGradient(0, ty - ts * .45, 0, ty + ts * .45);
        cg.addColorStop(0, '#ffffff'); cg.addColorStop(.49, '#5ea6cf'); cg.addColorStop(.53, '#112438'); cg.addColorStop(1, '#1a3046');
        ctx.fillStyle = cg; ctx.fillText(title, cx, ty);
        ctx.restore();
      }
    }
    if (t >= .2) {
      const sub = final ? LOOK.done + ' // ' + LOOK.results : LOOK.results;
      spaced(.24, .72); fit(sub, .72, inner - u * 2);
      ctx.textAlign = 'center'; glow(glowP, u * .22); ctx.fillStyle = LOOK.p2; ctx.fillText(sub, cx, y + u * 5.56);
      const sw = ctx.measureText(sub).width;
      spaced(0);
      if (quiet || Math.floor(now / 550) % 2 === 0) { glow('#ff4054', u * .35); ctx.fillStyle = '#ff2a1a'; ctx.fillRect(Math.round(cx - sw / 2 - u * .95), Math.round(y + u * 5.56 - u * .2), px(u * .38), px(u * .38)); }
      glow(null);
      rule(y + u * 6.24, false);
    }

    // ---- the figures: a terminal table, a row printed at a time
    if (t >= .28) rule(y + u * 11.42, true);
    rows.forEach(([label, value, after, bad], i) => {
      if (t < .3 + i * .07) return;
      const yy = y + u * (12.3 + i * 1.2);
      ctx.fillStyle = i % 2 ? 'rgba(82,255,136,.028)' : 'rgba(82,255,136,.07)';
      ctx.fillRect(left - u * .5, Math.round(yy - u * .54), inner + u, px(u * 1.08));
      ctx.font = mono(.82); spaced(.06, .82);
      ctx.textAlign = 'left'; glow(null);
      ctx.fillStyle = LOOK.dim; ctx.fillText('>', left, yy);
      ctx.fillStyle = bad ? LOOK.bad : LOOK.p2; ctx.fillText(label, left + u * .95, yy);
      const lx = left + u * .95 + ctx.measureText(label).width;
      let vx = right;
      ctx.textAlign = 'right';
      if (after) { ctx.fillStyle = LOOK.dim; ctx.fillText(after, vx, yy); vx -= ctx.measureText(after).width; }
      glow(bad ? 'rgba(255,60,40,.7)' : glowP, u * .3);
      ctx.fillStyle = bad ? LOOK.bad : LOOK.p; ctx.fillText(String(value), vx, yy);
      vx -= ctx.measureText(String(value)).width;
      glow(null); spaced(0);
      // the leader: square dots from the label to the figure
      const dot = px(u * .09), step = u * .46;
      ctx.fillStyle = LOOK.line;
      for (let dx = Math.ceil((lx + u * .5) / step) * step; dx < vx - u * .5; dx += step) ctx.fillRect(Math.round(dx), Math.round(yy + u * .2), dot, dot);
    });
    if (t >= .3 + rows.length * .07) rule(y + u * 20.42, true);

    // ---- the rank: said small, then stamped
    if (t >= .3) {
      const cap = 'RANK' + (named.name === rank ? '' : ' · GRADE ' + rank);
      ctx.font = mono(.62); spaced(.3, .62);
      ctx.textAlign = 'center'; glow(null); ctx.fillStyle = LOOK.dim; ctx.fillText(cap, cx, y + u * 6.94);
      spaced(0);
    }
    const stampAt = .86, land = Math.max(0, Math.min(1, (t - stampAt) / .13));
    if (t >= stampAt) {
      const name = String(named.name), lone = name.length <= 1;
      // A lone letter stays big; a name (up to 15 characters) comes down to fit.
      spaced(lone ? 0 : .1, 1.72);
      const ss = fit(name, lone ? 2.3 : 1.72, inner - u * 4.4);
      const tw = ctx.measureText(name).width, bw = tw + u * (lone ? 1.9 : 2.3), bh = u * (lone ? 2.5 : 2.2);
      const ease = 1 - (1 - land) * (1 - land), after = t - stampAt - .13;   // s since it landed
      ctx.save();
      ctx.translate(cx, y + u * 8.72); ctx.rotate(-.035); ctx.scale(1 + (1 - ease) * .85, 1 + (1 - ease) * .85);
      ctx.globalAlpha = Math.min(1, land * 1.6);
      // the ink: brightest as it lands, settling in a quarter of a second
      const hot = after >= 0 ? Math.max(0, 1 - after / .25) : 1;
      const ink = thrice ? 'rgba(255,215,90,' : 'rgba(82,255,136,';
      ctx.fillStyle = ink + (.07 + hot * .16) + ')'; ctx.fillRect(-bw / 2, -bh / 2, bw, bh);
      glow(ink + '.85)', u * (.45 + hot * .9));
      ctx.strokeStyle = color; ctx.lineWidth = px(u * .15); ctx.strokeRect(-bw / 2, -bh / 2, bw, bh);
      glow(null);
      ctx.lineWidth = px(u * .045); ctx.strokeRect(-bw / 2 + u * .26, -bh / 2 + u * .26, bw - u * .52, bh - u * .52);
      glow(ink + '.8)', u * (.4 + hot * .7));
      ctx.font = mono(ss); ctx.textAlign = 'center'; ctx.fillStyle = color;
      ctx.fillText(name, ('letterSpacing' in ctx && !lone ? u * 1.72 * k * .05 : 0), u * .06);
      ctx.restore();
      spaced(0); glow(null);
    }
    if (t >= 1.0 && named.line) {
      fit(named.line, .78, inner);
      ctx.textAlign = 'center'; glow(null); ctx.fillStyle = LOOK.text; ctx.fillText(named.line, cx, y + u * 10.74);
    }

    // ---- the foot: what to press
    if (prompt && t >= 1.15) {
      const text = '[ ' + prompt + ' ]';
      spaced(.1, .8);
      const ps = fit(text, .8, inner - u * 2.4);
      const tw = ctx.measureText(text).width, cur = u * ps * k * .46, bw = tw + cur + u * 2.1, bh = u * 1.46, bx = Math.round(cx - bw / 2), by = Math.round(y + u * 21.66 - bh / 2);
      ctx.save(); glow('rgba(56,216,104,.28)', u * .7); ctx.fillStyle = 'rgba(3,20,11,.9)'; ctx.fillRect(bx, by, bw, bh); ctx.restore();
      ctx.strokeStyle = LOOK.p2; ctx.lineWidth = px(u * .05); ctx.strokeRect(bx + ctx.lineWidth / 2, by + ctx.lineWidth / 2, bw - ctx.lineWidth, bh - ctx.lineWidth);
      ctx.textAlign = 'left'; glow(glowP, u * .3); ctx.fillStyle = LOOK.p; ctx.fillText(text, bx + u * .9, by + bh / 2 + u * .03);
      if (quiet || Math.floor(now / 500) % 2 === 0) ctx.fillRect(Math.round(bx + u * 1.05 + tw), Math.round(by + bh * .24), px(cur), px(bh * .52));
      spaced(0); glow(null);
    }

    // ---- the tube: the refresh band rolling down it, and the scanlines over everything
    if (!quiet) {
      const band = h * .24, by = ((now / 6500) % 1) * (h + band) - band, g = ctx.createLinearGradient(0, by, 0, by + band);
      g.addColorStop(0, 'rgba(82,255,136,0)'); g.addColorStop(.44, 'rgba(82,255,136,.035)'); g.addColorStop(.5, 'rgba(82,255,136,.075)'); g.addColorStop(1, 'rgba(82,255,136,0)');
      ctx.fillStyle = g; ctx.fillRect(0, by, w, band);
    }
    scanlines(ctx, w, h, Math.max(3, Math.round(h / 240)), .34 * Math.min(1, t / .12));
    ctx.restore();
  }

  return { draw, LOOK };
}());
