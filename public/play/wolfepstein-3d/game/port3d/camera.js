// Both camera rigs view the same scene. These values are intentionally easy to tune.
window.PortCamera = (function () {
  'use strict';
  const SETTINGS = Object.freeze({
    angleDeg: 42,       // overhead azimuth, matching the ballroom prototype
    height: 12.5,       // world units above Santa
    followDistance: 11.3,
    followSpeed: 5,
    viewHeight: 11.5,
    eyeHeight: 1.46,
    firstPersonFov: 68,
    // Task 175: the Rudolph Protocol's dark. tighten(k) eases the overhead view in by k (.25: a quarter
    // less of the world each way) and the follow distance with it; tightenRate: exponential, per second.
    tightenRate: 1.6,
    // The look-ahead (Hotline Miami): player.lookAhead = {x, z}, tiles in the world (z is the level's y), slides the
    // overhead view's focus that way, off Santa. Never further than lookAheadMax; eased at lookAheadRate a second.
    // Whoever aims writes it (and clears it); first person ignores it.
    lookAheadMax: 2.8,
    lookAheadRate: 8,
  });

  function create(THREE, aspect = 16 / 9) {
    const halfH = SETTINGS.viewHeight / 2;
    const overhead = new THREE.OrthographicCamera(-halfH * aspect, halfH * aspect, halfH, -halfH, .1, 100);
    const firstPerson = new THREE.PerspectiveCamera(SETTINGS.firstPersonFov, aspect, .04, 100);
    const azimuth = SETTINGS.angleDeg * Math.PI / 180;
    const offset = new THREE.Vector3(Math.sin(azimuth) * SETTINGS.followDistance, SETTINGS.height,
      Math.cos(azimuth) * SETTINGS.followDistance);
    let active = overhead;
    let lastMode = 'sneak';
    let tight = 0, tightTo = 0, zoneTo = 0;
    // wave 5: the corner peek slides the view toward the open end he leans out of (player.wall.peek)
    const peekOffset = new THREE.Vector3(), wantPeek = new THREE.Vector3();
    // the look-ahead: where player.lookAhead asks the focus to be (clamped), and where it has eased to
    const lookOffset = new THREE.Vector3(), wantLook = new THREE.Vector3();
    function readLookAhead(player) {
      const a = player && player.lookAhead, x = a ? +a.x : 0, z = a ? +(a.z ?? a.y) : 0;
      wantLook.set(Number.isFinite(x) ? x : 0, 0, Number.isFinite(z) ? z : 0);
      const m = wantLook.length();
      if (m > SETTINGS.lookAheadMax) wantLook.multiplyScalar(SETTINGS.lookAheadMax / m);
    }

    // Frame-rate-independent easing: the share of the gap a first-order lag at `rate`/s closes in dt seconds.
    function damp(dt, rate) { return dt > 0 ? 1 - Math.exp(-dt * rate) : 0; }
    // The overhead focus: one persistent point the orthographic camera both sits above (focus + offset) and
    // looks at, so every move is a pure translation and the view direction never tilts (no pixel-grid shimmer).
    // It chases target = Santa + peek + look-ahead at followSpeed; the step is the exact solution of that lag for a
    // target moving linearly across the frame, so walking lags by the same distance at 30, 60 or 144 fps.
    const target = new THREE.Vector3(), focus = new THREE.Vector3(), lastTarget = new THREE.Vector3();
    const camOffset = new THREE.Vector3(), scratch = new THREE.Vector3();
    let focusReady = false;
    const JUMP_SPEED = 40;   // tiles/s: quicker than any walk, roll or aim flick, so a cut (teleport) - eased as a step
    function follow(dt) {
      const x = dt * SETTINGS.followSpeed;
      if (!(x > 0)) return;
      if (target.distanceToSquared(lastTarget) > (JUMP_SPEED * dt) ** 2) lastTarget.copy(target);
      const a = 1 - damp(dt, SETTINGS.followSpeed), g = x < 1e-4 ? 1 - x / 2 : (1 - a) / x;
      // f1 = T1 + (f0 - T0)·a - (T1 - T0)·g
      scratch.subVectors(target, lastTarget).multiplyScalar(g);
      focus.sub(lastTarget).multiplyScalar(a).add(target).sub(scratch);
    }

    function update(dt, player, mode) {
      if (mode === 'finale') {
        active = firstPerson;
        // task 235: the dodge roll dips the eye and tilts the view the way he dives; the crouch keeps it low
        const r = player.roll, rk = r ? r.t / r.time : 0, dip = r ? Math.sin(rk * Math.PI) : 0;
        const side = r ? Math.sin(r.dir - player.angle) : 0;   // + rolling to his right
        const eye = SETTINGS.eyeHeight * (1 - .5 * dip - (player.crouch ? .3 : 0));
        firstPerson.position.set(player.x, eye, player.y);
        firstPerson.lookAt(player.x + Math.cos(player.angle), eye, player.y + Math.sin(player.angle));
        firstPerson.rotateX((player.pitch || 0) - dip * .35);   // mouse look up and down (fps.js); the roll noses down
        if (r) firstPerson.rotateZ(dip * (.55 * side + .18 * (1 - Math.abs(side))));
      } else {
        active = overhead;
        const fromFinale = lastMode === 'finale';
        const w = player.wall, dp = !w && player.doorPeek ? player.doorPeek : null;
        const peek = w && w.peek ? w.peek * 1.9 : 0;
        wantPeek.set(peek ? w.tx * peek : dp ? dp.dx * 1.65 : 0, 0, peek ? w.ty * peek : dp ? dp.dy * 1.65 : 0);
        if (fromFinale) peekOffset.set(0, 0, 0);
        else peekOffset.lerp(wantPeek, damp(dt, 6));
        if (peekOffset.distanceToSquared(wantPeek) < 1e-8) peekOffset.copy(wantPeek);   // the last sliver snaps
        // the look-ahead, beside the peek (they add): back from first person it starts from Santa again
        readLookAhead(player);
        if (fromFinale) lookOffset.set(0, 0, 0);
        else lookOffset.lerp(wantLook, damp(dt, SETTINGS.lookAheadRate));
        if (lookOffset.distanceToSquared(wantLook) < 1e-8) lookOffset.copy(wantLook);   // the last sliver snaps
        target.set(player.x, 0, player.y).add(peekOffset).add(lookOffset);
        // task 175: in the dark, closer and narrower; zoneTighten composes cleanly without undoing blackout.
        const was = tight;
        const wantTight = Math.max(-.25, Math.min(.42, tightTo > 0 ? Math.max(tightTo, zoneTo) : zoneTo));
        tight += (wantTight - tight) * damp(dt, SETTINGS.tightenRate);   // eased both ways (~95% in 1.9 s)
        if (Math.abs(wantTight - tight) < 2e-3) tight = wantTight;   // the last sliver snaps (no endless 1.0001 zoom)
        if (tight || was) { overhead.zoom = 1 / (1 - tight); overhead.updateProjectionMatrix(); }
        // the focus: snaps on the first frame and back from first person, otherwise eases (and its last sliver snaps)
        if (fromFinale || !focusReady) { focus.copy(target); focusReady = true; }
        else { follow(dt); if (focus.distanceToSquared(target) < 1e-10) focus.copy(target); }
        lastTarget.copy(target);
        camOffset.copy(offset);
        if (tight) camOffset.multiplyScalar(1 - tight);   // only scales the offset: the view direction is untouched
        overhead.position.copy(focus).add(camOffset);
        overhead.lookAt(focus);
      }
      lastMode = mode;
      return active;
    }
    function tighten(k) { tightTo = Math.max(0, Math.min(.9, k || 0)); }
    function zoneTighten(k) { zoneTo = Math.max(-.25, Math.min(.35, k || 0)); }
    return {update, tighten, zoneTighten, get active() { return active; }, get tight() { return tight; }, get zoneTight() { return zoneTo; },
      get lookAhead() { return {x: lookOffset.x, z: lookOffset.z}; },
      get focus() { return {x: focus.x, z: focus.z}; }, overhead, firstPerson, settings: SETTINGS};
  }
  return {create, SETTINGS};
}());
