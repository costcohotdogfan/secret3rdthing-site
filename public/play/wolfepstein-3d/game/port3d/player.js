// Movement and context actions; the story trigger, not a key, selects first person.
window.PortPlayer = (function () {
  'use strict';
  const WALK_SPEED = 2.6, RUN_SPEED = 4.6;   // tiles/s, the 2D engine.js values (task 106; were 2.25 / 3.4)
  const START_TIME = .055, TURN_SPEED = 20; // seconds to full sneak speed, radians per second
  // Task 235: the dodge roll (right click / Ctrl). He dives `dist` tiles the way he is moving (facing if still) over
  // `time` s, is immune to rockets, gun lines, rounds and blows for the middle of it (index.html's hurtPlayer reads
  // player.dodging), and comes up crouched (player.crouch) until he runs, acts, or moves in the fight. noise: tiles, in the sneak.
  const ROLL = {time: .4, dist: 2, cooldown: .8, immune: [.12, .85], noise: 2, crouchSpeed: 1.3};
  // Wave 5: the wall hug (sneak): push into a wall for `hold` s and he puts his back to it, slides along it at `slide`
  // tiles/s and peeks at an open end. The stomp: a `dist`-tile leap over `0..hitAt` of its time, landing at hitAt.
  const WALL = {hold: .32, slide: 1.8, away: .04, back: .48, edge: .42};
  const STOMP = {time: .48, dist: 2.2, hitAt: .72, height: 1.55, immune: .10};
  // Playtest 7 (13:40): the doorway assist. reach: tiles either side a clear line is looked for round a corner he has
  // caught (probe: in steps of); slide: how fast he glides onto it, x his own pace; minPush: how squarely he has to be
  // pushing (the share of his input along the blocked axis); align: tiles ahead an open door starts drawing him onto its
  // middle line, pull: how hard, x his pace.
  const DOORWAY = {reach: .5, probe: .07, slide: 1.1, minPush: .35, align: 1.25, pull: .65};
  function create(THREE, player, world, cameraRig, hooks = {}) {
    const keys = new Set();
    let rollCd = 0, startTime = 0, snapHeading = false, wallHold = 0, awayHold = 0;
    let lastX = player.x, lastY = player.y, lastAngle = player.angle;
    player.roll = null; player.crouch = false; player.dodging = false; player.shiv = null;
    player.wall = null; player.doorPeek = null; player.stomp = null; player.jumpY = 0; player.wallKnock = 0;
    function detachWall() { player.wall = null; player.doorPeek = null; wallHold = 0; awayHold = 0; }
    function isDoorTile(x, y) { return !!(world.level && world.level.tileAt(Math.floor(x), Math.floor(y))?.door); }
    function nearDoor(x, y, rad) {
      if (!world.doors) return false;
      for (const d of world.doors.values()) if (Math.hypot(d.x + .5 - x, d.y + .5 - y) <= rad) return true;
      return false;
    }
    function attachWall(nx, ny) {
      const wx = player.x - nx * .45, wy = player.y - ny * .45;
      if (nearDoor(player.x, player.y, 1.35) || world.canOccupy(wx, wy) || isDoorTile(wx, wy)) return false;
      player.crouch = false;
      player.wall = {nx, ny, tx: -ny, ty: nx, slide: 0, peek: 0, wx, wy};
      player.angle = Math.atan2(ny, nx); player.moving = false; player.running = false;
      wallHold = 0; awayHold = 0; startTime = 0;
      lastX = player.x; lastY = player.y; lastAngle = player.angle;
      return true;
    }
    function toggleSneak(mode) {
      if (mode !== 'sneak' || player.roll || player.stomp || player.shiv || player.bagging || player.choking || player.inBox || (player.slow ?? 1) < 1) return false;
      if (player.wall) { detachWall(); return 'stand'; }
      if (!nearDoor(player.x, player.y, 1.35)) {
        const fx = Math.cos(player.angle), fy = Math.sin(player.angle);
        const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]].sort((a, b) => (a[0] * fx + a[1] * fy) - (b[0] * fx + b[1] * fy));
        for (const [nx, ny] of dirs) {
          const wx = player.x - nx * .52, wy = player.y - ny * .52;
          if (!world.canOccupy(wx, wy) && !isDoorTile(wx, wy) && attachWall(nx, ny)) return 'wall';
        }
      }
      player.crouch = !player.crouch;
      return player.crouch ? 'crouch' : 'stand';
    }
    // The stomp: a leap along `dir` (his facing when null). Returns false when he can't (busy, slowed, boxed).
    function startStomp(dir) {
      if (player.roll || player.stomp || player.shiv || player.bagging || player.choking || player.inBox || (player.slow ?? 1) < 1) return false;
      detachWall(); player.crouch = false;
      dir = dir ?? player.angle; player.angle = dir;
      player.stomp = {t: 0, time: STOMP.time, k: 0, dir, hitAt: STOMP.hitAt, hit: false};
      return true;
    }
    // The roll: `dir` is a heading, or null for the current input / his facing. Returns false when he can't (busy, cooling down).
    function roll(mode, dir, overhead = false) {
      if (player.roll || rollCd > 0 || player.bagging || player.choking || player.inBox || (player.slow ?? 1) < 1 || player.shiv) return false;   // shiv: task 237, mid-stab
      if (dir == null) { const v = inputDir(mode, overhead); dir = v ? Math.atan2(v[1], v[0]) : player.angle; }
      player.roll = {t: 0, time: ROLL.time, dir, moved: 0, mode}; player.crouch = false; detachWall(); rollCd = ROLL.cooldown + ROLL.time;
      if (mode === 'sneak') { player.angle = dir; if (window.Stealth && Stealth.noise) Stealth.noise(player.x, player.y, ROLL.noise, world, true); }
      return true;
    }
    // which way the keys point this frame (a world vector), or null when nothing is held
    function inputDir(mode, overhead) {
      let up = Number(keys.has('ArrowUp')) - Number(keys.has('ArrowDown'));
      let side = Number(keys.has('ArrowRight')) - Number(keys.has('ArrowLeft'));
      let dx = 0, dy = 0;
      if (mode === 'finale' && !overhead) {
        const walk = up + Number(keys.has('KeyW')) - Number(keys.has('KeyS'));
        const strafe = Number(keys.has('Period') || keys.has('KeyD')) - Number(keys.has('Comma') || keys.has('KeyA'));
        dx = Math.cos(player.angle) * walk - Math.sin(player.angle) * strafe;
        dy = Math.sin(player.angle) * walk + Math.cos(player.angle) * strafe;
      } else {
        up = Math.max(-1, Math.min(1, up + Number(keys.has('KeyW')) - Number(keys.has('KeyS'))));
        side = Math.max(-1, Math.min(1, side + Number(keys.has('KeyD')) - Number(keys.has('KeyA'))));
        cameraRig.overhead.updateMatrixWorld();
        right.setFromMatrixColumn(cameraRig.overhead.matrixWorld, 0).setY(0).normalize();
        cameraRig.overhead.getWorldDirection(forward).setY(0).normalize();
        dx = right.x * side + forward.x * up; dy = right.z * side + forward.z * up;
      }
      return Math.hypot(dx, dy) > .01 ? [dx, dy] : null;
    }
    const right = new THREE.Vector3();
    const forward = new THREE.Vector3();
    function keyDown(e, mode) {
      keys.add(e.code);
      if (e.repeat) return;
      if (e.code === 'KeyZ' && mode === 'sneak') player.inBox = !player.inBox;
      if (e.code === 'Space') {
        const door = world.nearestDoor(player.x, player.y);
        if (door) {
          const code = world.codeAt(door.x, door.y);
          if (code && !world.snapshotCodes().includes(code.id)) return code;
          detachWall();
          if (world.passDoor(door.x, door.y, {from: player})) hooks.onDoorOpen?.(door);
        } else if (mode === 'sneak' && !player.inBox) {
          const openDoor = world.nearestOpenDoor?.(player.x, player.y, 1.35);
          if (openDoor && openDoor.kind !== 'secret' && openDoor.kind !== 'bookcase') {
            if (world.closeDoor(openDoor.x, openDoor.y)) hooks.onDoorClose?.(openDoor);
          }
        }
      }
      return null;
    }
    function keyUp(e) { keys.delete(e.code); }
    // overhead: task 177's boss fight, played from above in 'finale' mode: W A S D and the arrows walk him relative to
    // the camera, and his facing is the mouse's (index.html), not his heading.
    function update(dt, mode, paused = false, overhead = false) {
      if (paused || player.bagging || player.choking || player.roll || player.shiv || player.stomp || mode !== 'sneak') { startTime = 0; wallHold = 0; }
      if (paused || player.bagging || player.choking) { player.moving = false; player.running = false; player.dodging = false; return; }   // takedowns hold him still (2D)
      rollCd = Math.max(0, rollCd - dt);
      if (player.roll) {   // task 235: the dive owns him; eased out, stopped by walls, the keys wait
        const r = player.roll, k0 = r.t / r.time; r.t = Math.min(r.time, r.t + dt); const k1 = r.t / r.time;
        const ease = k => 1 - (1 - k) * (1 - k), step = (ease(k1) - ease(k0)) * ROLL.dist;
        const dx = Math.cos(r.dir) * step, dy = Math.sin(r.dir) * step;
        if (world.canOccupy(player.x + dx, player.y)) { player.x += dx; r.moved += Math.abs(dx); }
        if (world.canOccupy(player.x, player.y + dy)) { player.y += dy; r.moved += Math.abs(dy); }
        player.moving = true; player.running = false;
        player.dodging = k1 >= ROLL.immune[0] && k1 <= ROLL.immune[1];
        if (r.t >= r.time) { player.roll = null; player.crouch = true; player.dodging = false; }
        return;
      }
      if (player.stomp) {   // wave 5: the leap owns him; eased out over takeoff, clipped by walls, the keys wait
        const r = player.stomp, k0 = r.t / r.time; r.t = Math.min(r.time, r.t + dt); const k = r.k = r.t / r.time;
        if (k0 < r.hitAt) {
          const k1 = Math.min(k, r.hitAt), ease = u => 1 - (1 - u) * (1 - u);
          const step = (ease(k1 / r.hitAt) - ease(k0 / r.hitAt)) * STOMP.dist, n = Math.max(1, Math.ceil(step / .08));
          const sx = Math.cos(r.dir) * step / n, sy = Math.sin(r.dir) * step / n;
          for (let i = 0; i < n; i++) {
            if (world.canOccupy(player.x + sx, player.y)) player.x += sx;
            if (world.canOccupy(player.x, player.y + sy)) player.y += sy;
          }
        }
        player.jumpY = k < r.hitAt ? Math.sin(k / r.hitAt * Math.PI) * STOMP.height : 0;
        player.dodging = k >= STOMP.immune && k <= r.hitAt;
        player.moving = k < r.hitAt; player.running = false;
        if (r.t >= r.time) { player.stomp = null; player.jumpY = 0; player.dodging = false; }
        return;
      }
      player.dodging = false;
      if (player.shiv) {   // task 237: the stab out of the roll (combat.js clocks it): he closes on the guard, facing him; the keys wait
        const s = player.shiv, dx = s.g.x - player.x, dy = s.g.y - player.y, d = Math.hypot(dx, dy);
        if (!s.hit && d > s.stop) {
          const step = Math.min(d - s.stop, s.speed * dt), sx = dx / d * step, sy = dy / d * step;
          if (world.canOccupy(player.x + sx, player.y)) player.x += sx;
          if (world.canOccupy(player.x, player.y + sy)) player.y += sy;
        }
        // facing him to the end of it, the follow-through too (index.html's aimSanta turns him to the cursor first each frame)
        if (d > 1e-3) player.angle = Math.atan2(dy, dx);
        detachWall();
        player.moving = false; player.running = false;
        return;
      }
      let up = Number(keys.has('ArrowUp')) - Number(keys.has('ArrowDown'));
      let side = Number(keys.has('ArrowRight')) - Number(keys.has('ArrowLeft'));
      if (mode !== 'finale' || overhead) {
        up = Math.max(-1, Math.min(1, up + Number(keys.has('KeyW')) - Number(keys.has('KeyS'))));
        side = Math.max(-1, Math.min(1, side + Number(keys.has('KeyD')) - Number(keys.has('KeyA'))));
      }
      let dx = 0, dy = 0;
      if (mode === 'finale' && !overhead) {   // task 168: W/S walk, A/D strafe, the mouse turns; the arrows still walk and turn
        player.angle += side * dt * 2.35;
        const walk = up + Number(keys.has('KeyW')) - Number(keys.has('KeyS'));
        const strafe = Number(keys.has('Period') || keys.has('KeyD')) - Number(keys.has('Comma') || keys.has('KeyA'));
        dx = Math.cos(player.angle) * walk - Math.sin(player.angle) * strafe;
        dy = Math.sin(player.angle) * walk + Math.cos(player.angle) * strafe;
      } else {
        cameraRig.overhead.updateMatrixWorld();
        right.setFromMatrixColumn(cameraRig.overhead.matrixWorld, 0).setY(0).normalize();
        cameraRig.overhead.getWorldDirection(forward).setY(0).normalize();
        dx = right.x * side + forward.x * up;
        dy = right.z * side + forward.z * up;
      }
      player.doorPeek = null;
      if (world.doors) for (const d of world.doors.values()) d.peek = 0;
      const length = Math.hypot(dx, dy), ndx = length > .01 ? dx / length : 0, ndy = length > .01 ? dy / length : 0;
      player.moving = length > .01;
      player.running = player.moving && (keys.has('ShiftLeft') || keys.has('ShiftRight')) && !player.inBox;   // either Shift (2D)
      if (player.crouch && (player.running || mode === 'finale')) player.crouch = false;   // task 235: he gets up to run, or to move in the fight
      if (player.wall && wallStep(dt, mode, length, ndx, ndy)) { lastX = player.x; lastY = player.y; lastAngle = player.angle; return; }
      if (mode === 'sneak' && player.crouch && !player.inBox && !player.wall) {
        const d = world.nearestDoor(player.x, player.y, 1.25);
        if (d && !world.isLocked?.(d) && !world.codeAt?.(d.x, d.y) && d.kind !== 'secret' && d.kind !== 'bookcase') {
          const ox = d.x + .5 - player.x, oy = d.y + .5 - player.y, od = Math.hypot(ox, oy) || 1;
          d.peek = 1;
          player.doorPeek = {door: d, dx: ox / od, dy: oy / od};
        }
      }
      if (!player.moving) { startTime = 0; wallHold = 0; return; }
      if (mode === 'sneak' && !player.inBox && !player.crouch && !player.wall) {
        const d = world.nearestDoor(player.x, player.y, .92);
        if (d && !world.isLocked?.(d) && !world.codeAt?.(d.x, d.y) && d.kind !== 'secret' && d.kind !== 'bookcase') {
          const toX = d.x + .5 - player.x, toY = d.y + .5 - player.y, dist = Math.hypot(toX, toY);
          if (dist > 1e-3 && (ndx * toX + ndy * toY) / dist > .45) {
            if (player.running && hooks.onBreach) hooks.onBreach(d, toX / dist, toY / dist);
            else if (world.passDoor(d.x, d.y, {from: player})) hooks.onDoorOpen?.(d);
          }
        }
      }
      if (mode !== 'sneak' || player.inBox || player.running || player.crouch || (player.slow ?? 1) < 1 || nearDoor(player.x, player.y, 1.35)) wallHold = 0;
      else {   // wave 5: pushing straight into a non-door wall puts his back to it after WALL.hold s
        const xBlocked = Math.abs(ndx) > .78 && !world.canOccupy(player.x + Math.sign(ndx) * .28, player.y);
        const yBlocked = Math.abs(ndy) > .78 && !world.canOccupy(player.x, player.y + Math.sign(ndy) * .28);
        let nx = 0, ny = 0;
        if (xBlocked && (!yBlocked || Math.abs(ndx) >= Math.abs(ndy))) nx = -Math.sign(ndx);
        else if (yBlocked) ny = -Math.sign(ndy);
        if ((nx || ny) && !world.canOccupy(player.x - nx * .45, player.y - ny * .45) && !isDoorTile(player.x - nx * .45, player.y - ny * .45)) {
          wallHold += dt;
          if (wallHold >= WALL.hold && attachWall(nx, ny)) return;
        } else wallHold = 0;
      }
      const speed = player.inBox ? .75 : player.crouch ? ROLL.crouchSpeed : (player.running ? RUN_SPEED : WALK_SPEED) * (player.slow ?? 1);   // slow: carrying or dragging (combat.js)
      if (mode === 'sneak') {
        const repositioned = player.x !== lastX || player.y !== lastY;
        if (repositioned) startTime = 0;
        // Scripts can set position and facing directly. Honor their facing on that frame.
        if (player.angle === lastAngle) {
          const heading = Math.atan2(dy, dx);
          const delta = heading - player.angle;
          const arc = Math.atan2(Math.sin(delta), Math.cos(delta));
          const turn = TURN_SPEED * dt;
          player.angle = snapHeading || repositioned || Math.abs(arc) <= turn
            ? heading : player.angle + Math.sign(arc) * turn;
        }
        snapHeading = false;
      }
      // Integrate the short linear ramp even when a frame crosses the full-speed point.
      const ramp = mode === 'sneak' ? Math.min(dt, START_TIME - startTime) : 0;
      const travelTime = dt - ramp * (1 - (startTime + ramp / 2) / START_TIME);
      startTime += ramp;
      dx = dx / length * speed * travelTime; dy = dy / length * speed * travelTime;
      // Playtest 7 (13:40, Jamie: "it was hard to get through the door"): heading for an open door, he is eased onto its
      // middle line before he reaches the frame, so he doesn't clip a jamb at all.
      if (!player.wall) alignToDoor(ndx, ndy, speed * travelTime);
      const mx = world.canOccupy(player.x + dx, player.y), my = world.canOccupy(player.x, player.y + dy);
      if (mx) player.x += dx;
      if (my) player.y += dy;
      // ...and when he does catch a corner (a door's jamb, or one of the yacht's one-tile doorways, which have no door to
      // aim at), he slides round it: blocked along one axis, the nearest clear line within DOORWAY.reach either side lets
      // him on through, and he glides sideways onto it. A flat wall has no clear line that close, so it still stops him.
      if (!mx && Math.abs(dx) > 1e-5 && Math.abs(ndx) > DOORWAY.minPush) cornerSlide(dx, 0, ndy, speed * travelTime);
      if (!my && Math.abs(dy) > 1e-5 && Math.abs(ndy) > DOORWAY.minPush) cornerSlide(0, dy, ndx, speed * travelTime);
      lastX = player.x; lastY = player.y; lastAngle = player.angle;
    }
    // Playtest 7: the doorway assist. step: the tiles he'd move this frame. (dx, dy): the blocked step, one axis of it;
    // side: his input across it (-1..1), which side he is steering for (tried first).
    function cornerSlide(dx, dy, side, step) {
      const alongX = dx !== 0, lateral = Math.min(step * DOORWAY.slide, DOORWAY.reach);
      const first = Math.abs(side) > .15 ? Math.sign(side) : 0;
      for (let off = DOORWAY.probe; off <= DOORWAY.reach + 1e-6; off += DOORWAY.probe) {
        for (const s of first ? [first, -first] : [1, -1]) {
          const ox = alongX ? 0 : s * off, oy = alongX ? s * off : 0;
          // a clear line `off` to that side that he could step forward along, and a clear path sideways to it
          if (!world.canOccupy(player.x + ox + dx, player.y + oy + dy) || !world.canOccupy(player.x + ox, player.y + oy)) continue;
          const nx = alongX ? 0 : s * Math.min(lateral, off), ny = alongX ? s * Math.min(lateral, off) : 0;
          if (world.canOccupy(player.x + nx, player.y + ny)) { player.x += nx; player.y += ny; return true; }
        }
      }
      return false;
    }
    function alignToDoor(ndx, ndy, step) {
      if (!world.doors || !(step > 0)) return;
      const d = world.nearestDoor(player.x + ndx * .6, player.y + ndy * .6, DOORWAY.align, true);
      if (!d || !d.open || d.kind === 'secret' || d.kind === 'bookcase') return;
      const cx = d.x + .5, cy = d.y + .5;
      // through a door in a wall running along x you walk along y (and the other way): which way is "through"?
      const throughY = !!d.alongX, toward = throughY ? ndy * Math.sign(cy - player.y || ndy) : ndx * Math.sign(cx - player.x || ndx);
      if (Math.abs(throughY ? ndy : ndx) < DOORWAY.minPush || toward <= 0) return;
      const off = throughY ? cx - player.x : cy - player.y;
      if (Math.abs(off) < .02 || Math.abs(off) > DOORWAY.reach + .3) return;
      const pull = Math.sign(off) * Math.min(Math.abs(off), step * DOORWAY.pull);
      if (throughY ? world.canOccupy(player.x + pull, player.y) : world.canOccupy(player.x, player.y + pull)) {
        if (throughY) player.x += pull; else player.y += pull;
      }
    }
    // Wave 5: one frame on the wall. Returns true when the wall owned the frame, false when he came off it (move normally).
    function wallStep(dt, mode, length, ndx, ndy) {
      const w = player.wall;
      if (mode !== 'sneak' || player.inBox || player.running || player.crouch || (player.slow ?? 1) < 1 || player.roll || player.stomp || player.shiv
        || world.canOccupy(player.x - w.nx * WALL.back, player.y - w.ny * WALL.back)) { detachWall(); return false; }
      // pulling away: a brief push off the wall, so a stray tap doesn't flicker him off
      if (length > .01 && ndx * w.nx + ndy * w.ny > .25) awayHold += dt; else awayHold = 0;
      if (awayHold > WALL.away) { detachWall(); return false; }
      const proj = length > .01 ? ndx * w.tx + ndy * w.ty : 0;
      let pref = 0;
      w.slide = 0; w.peek = 0;
      if (Math.abs(proj) > .25) {
        const dir = pref = proj > 0 ? 1 : -1, step = WALL.slide * dt;
        const px = player.x + dir * w.tx * step, py = player.y + dir * w.ty * step;
        if (world.canOccupy(px, py)) {
          if (!world.canOccupy(px - w.nx * WALL.back, py - w.ny * WALL.back)) { player.x = px; player.y = py; w.slide = dir; }
          else w.peek = dir;   // the wall ends here: he stops at the corner and leans out
        }
      }
      if (!w.slide && !w.peek) {   // still (or clamped) near an open end: peek that way
        for (const dir of pref ? [pref, -pref] : [-1, 1]) {
          if (world.canOccupy(player.x - w.nx * WALL.back + dir * w.tx * WALL.edge, player.y - w.ny * WALL.back + dir * w.ty * WALL.edge)
            && world.canOccupy(player.x + dir * w.tx * WALL.edge, player.y + dir * w.ty * WALL.edge)) { w.peek = dir; break; }
        }
      }
      w.wx = player.x - w.nx * .45; w.wy = player.y - w.ny * .45;
      player.angle = Math.atan2(w.ny, w.nx);
      player.moving = w.slide !== 0; player.running = false; startTime = 0;
      return true;
    }
    function setMode(mode) {
      startTime = 0;
      snapHeading = mode === 'sneak';
      if (mode === 'finale') player.inBox = false;
      player.roll = null; player.crouch = false; player.dodging = false; player.shiv = null;
      player.stomp = null; player.jumpY = 0; detachWall();
    }
    function stand() { player.crouch = false; detachWall(); }   // task 235: an attack or a tool gets him up
    return {keyDown, keyUp, update, setMode, keys, roll, stand, detachWall, startStomp, toggleSneak, get rollReady() { return !player.roll && rollCd <= 0; }, ROLL, WALL, STOMP};
  }
  return {create};
}());
