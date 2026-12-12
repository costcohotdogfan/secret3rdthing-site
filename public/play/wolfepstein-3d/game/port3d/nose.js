// Task 219, Rudolph's nose (old task 3). DESIGN.md gives the nose three things: it is Santa's only
// flashlight on a dark floor, it is "a giant red 'shoot here' sign", and it "blinds night-vision guards
// for 3 sec". The first two are RUDOLF, the chest lamp (rudolf.js: the light, and its cost), by Jamie's
// ruling of 2026-11-11. This file is the third, as its own thing beside RUDOLF:
//   - the nose itself: a small red ball on Santa's face while it is dark (when blackout.js's light source
//     is the nose, #nose, blackout.js already draws its own and this one stays hidden)
//   - H, the nose flash: in the dark, while sneaking, out of the gift box. Stealth.flash (stealth.js,
//     NOSE_*) blinds the guards who were looking at him and calls the other calm ones over; then the
//     nose needs Stealth.NOSE.cooldown seconds before it will flash again.
// No new light (the flash is a sprite), nothing here touches RUDOLF, the N toggle or the dark itself.
// #nonose leaves the nose out altogether.
window.PortNose = (function () {
  'use strict';
  const SETTINGS = {
    on: !/(^|[#&])nonose(&|$)/.test(location.hash),
    key: 'KeyH',
    height: 1.5, forward: .27,     // the ball: world units up from his feet, and out along his facing
    radius: .05,
    color: 0xff3030, spent: 0x5a1010,   // ready, and recharging
    flash: .5,                     // s: the burst on screen
    flashSize: 5.5,                // world units across at its widest
    minDark: .5,                   // blackout.amount above which it counts as dark
  };

  function create(THREE, scene, opts) {
    const {player, blackout, world, sfx, say} = opts;
    const S = SETTINGS;
    const ball = new THREE.Mesh(new THREE.SphereGeometry(S.radius, 10, 8), new THREE.MeshBasicMaterial({color: S.color, fog: false}));
    ball.name = 'nose'; ball.visible = false; ball.userData.glow = true; ball.castShadow = false; scene.add(ball);
    const cv = document.createElement('canvas'); cv.width = cv.height = 128;
    const c = cv.getContext('2d'), g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,245,240,1)'); g.addColorStop(.18, 'rgba(255,110,90,.9)'); g.addColorStop(.5, 'rgba(255,40,30,.3)'); g.addColorStop(1, 'rgba(255,0,0,0)');
    c.fillStyle = g; c.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    const burst = new THREE.Sprite(new THREE.SpriteMaterial({map: tex, transparent: true, opacity: 0, depthWrite: false, depthTest: false,
      blending: THREE.AdditiveBlending, fog: false}));
    burst.visible = false; burst.renderOrder = 6; burst.frustumCulled = false; burst.userData.glow = true; scene.add(burst);

    let cool = 0, flashT = 0, flashes = 0, last = null;
    const dark = () => !!blackout && blackout.amount > S.minDark;
    const canFlash = mode => S.on && mode === 'sneak' && dark() && !player.inBox;

    // 1 / H. True when the key was the nose's (flashed, or still recharging).
    function key(code, mode) {
      if ((code !== S.key && code !== 'Digit1') || !canFlash(mode)) return false;
      if (cool > 0) { say && say('NOSE RECHARGING', '#f88', 1); return true; }
      flash();
      return true;
    }
    function flash() {
      last = Stealth.flash(world);
      cool = Stealth.NOSE.cooldown; flashT = S.flash; flashes++;
      sfx && sfx.relay && sfx.relay();
      say && say(last.blinded ? `NOSE FLASH · ${last.blinded} BLINDED ${Stealth.NOSE.blind} S` + (last.called ? ` · ${last.called} COMING` : '')
        : last.called ? `NOSE FLASH · ${last.called} COMING TO LOOK` : 'NOSE FLASH', '#ff6a5a', 2);
      return last;
    }
    // Every frame, after blackout.update. dt 0 while paused.
    function update(dt, mode, paused) {
      if (!paused) cool = Math.max(0, cool - dt);
      flashT = Math.max(0, flashT - dt);
      const x = player.x + Math.cos(player.angle) * S.forward, z = player.y + Math.sin(player.angle) * S.forward;
      ball.visible = S.on && mode === 'sneak' && dark() && !player.inBox && blackout.light !== 'nose';   // not santa.visible: the sprite Santa hides the rig
      if (ball.visible) { ball.position.set(x, S.height, z); ball.material.color.set(cool > 0 ? S.spent : S.color); }
      burst.visible = flashT > 0;
      if (burst.visible) {
        const k = flashT / S.flash;   // 1 at the flash, 0 when it's gone
        burst.position.set(x, S.height, z); burst.scale.setScalar(S.flashSize * (1.15 - k * k)); burst.material.opacity = k;
      }
    }
    function reset() { cool = 0; flashT = 0; }
    const api = {key, update, reset, flash, ball, burst, settings: S,
      get ready() { return cool <= 0; }, get cooldown() { return cool; }, set cooldown(v) { cool = Math.max(0, +v || 0); },
      get flashes() { return flashes; }, get last() { return last; }, canFlash};
    window.PortNose.current = api;
    return api;
  }
  return {create, SETTINGS, current: null};
}());
