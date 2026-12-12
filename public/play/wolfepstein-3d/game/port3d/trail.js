// Task 162: the indoor breadcrumb trail, a stuck-rescue (Jamie got lost in the yacht's
// cabin maze). This file measures the shortest walk from Santa to the objective marker
// while he's under a roof, and draws faint gold floor dots along its first TRAIL_TILES
// tiles when play.js says he's stuck (play.trailRescue: trailAfter s without getting
// closer, then shown for a few seconds). Tile reads only (levels.js grid, doors,
// locks): no guard state, no collision or sight changes.
window.PortTrail = (function () {
  'use strict';
  const TRAIL_TILES = 8;      // dots ahead of Santa
  const RECALC = .4;          // s between route checks when nothing moved (a lock may have opened)
  const COLOR = 0xffcc33, OPACITY = .5, FADE = 1.5;   // FADE: per second, in and out

  function create(THREE, scene, {def, level, flags}) {
    const W = level.width, H = level.height;
    // Under a roof: the same rule as the rain and fog (fx.roofs, task 120): an
    // ambient zone with no plain 'rain' in its sounds.
    const zones = (def.ambient || []).filter(z => !z.sounds.includes('rain')).map(z => z.zone);
    const roofed = (x, y) => zones.some(([x0, y0, x1, y1]) => x >= x0 && y >= y0 && x < x1 + 1 && y < y1 + 1);
    const locked = (x, y) => (def.locks || []).some(k => k.x === x && k.y === y && k.needs && !flags.has(k.needs));
    const walkable = (x, y) => {
      if (x < 0 || y < 0 || x >= W || y >= H) return false;
      const t = level.tileAt(x, y);
      return t.door ? !locked(x, y) : !t.solid;
    };

    // Shortest 4-way walk from (sx, sy) to (tx, ty) over walkable tiles, as [[x, y], ...] from Santa's tile.
    const prev = new Int32Array(W * H);
    function route(sx, sy, tx, ty) {
      if (tx < 0 || ty < 0 || tx >= W || ty >= H || sx < 0 || sy < 0 || sx >= W || sy >= H) return [];
      prev.fill(-1);
      const start = sy * W + sx, goal = ty * W + tx, queue = [start];
      prev[start] = start;
      for (let qi = 0; qi < queue.length; qi++) {
        const c = queue[qi];
        if (c === goal) break;
        const cx = c % W, cy = (c - cx) / W;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = cx + dx, ny = cy + dy, n = ny * W + nx;
          if (nx < 0 || ny < 0 || nx >= W || ny >= H || prev[n] !== -1) continue;
          if (n !== goal && !walkable(nx, ny)) continue;   // the marker may sit on a door
          prev[n] = c; queue.push(n);
        }
      }
      if (prev[goal] === -1) return [];
      const out = [];
      for (let c = goal; c !== start; c = prev[c]) out.push([c % W, (c - c % W) / W]);
      out.push([sx, sy]);
      return out.reverse();
    }

    const geo = new THREE.CircleGeometry(.085, 12);
    geo.rotateX(-Math.PI / 2);
    const dots = [];
    for (let i = 0; i < TRAIL_TILES; i++) {
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({color: COLOR, transparent: true, opacity: 0, depthWrite: false}));
      m.renderOrder = 3; m.visible = false; m.frustumCulled = false;
      scene.add(m); dots.push(m);
    }

    let path = [], key = '', since = 0, shown = 0, time = 0, live = false, target = '';
    // Every frame: the route to the marker, while Santa's indoors in sneak with a marker up.
    function measure(dt, player, marker, mode) {
      since += dt;
      const sx = Math.floor(player.x), sy = Math.floor(player.y);
      live = mode === 'sneak' && !!marker && roofed(player.x, player.y);
      if (live) {
        const tx = Math.floor(marker.x), ty = Math.floor(marker.y), k = `${sx},${sy}>${tx},${ty}`;
        target = `${tx},${ty}`;
        if (k !== key || since >= RECALC) { key = k; since = 0; path = route(sx, sy, tx, ty); }
        if (path.length < 2) live = false;
      } else { key = ''; path = []; target = ''; }
    }
    // Draw (or fade out) the dots; show comes from play.trailRescue.
    function update(dt, show) {
      time += dt;
      shown = Math.max(0, Math.min(1, shown + (show && live ? FADE : -FADE) * dt));
      const ahead = path.slice(1, TRAIL_TILES + 1);
      dots.forEach((m, i) => {
        const p = ahead[i];
        m.visible = shown > 0 && !!p;
        if (!m.visible) return;
        m.position.set(p[0] + .5, .03, p[1] + .5);
        const wave = .75 + .25 * Math.sin(time * 4 - i * .9);   // a slow pulse running toward the marker
        m.material.opacity = OPACITY * shown * wave * (1 - i / (TRAIL_TILES + 1));
      });
    }
    return {measure, update, route, roofed, TRAIL_TILES, dots,   // dots: task 175 brightens them in the dark
      get path() { return path; }, get live() { return live; }, get target() { return target; },
      get distance() { return live ? path.length - 1 : Infinity; },
      get visible() { return dots.some(m => m.visible); }, get length() { return dots.filter(m => m.visible).length; }};
  }
  return {create};
}());
