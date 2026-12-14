// Task 187: the animation player for the generated 3D characters (task 182's meshes, rigged by
// tools/rig3d/rig.py, clips written by tools/rig3d/clips.py).
//
// It is to a skinned mesh what sprites3d.js's player is to a sheet: the game says which state a
// character is in, by the same names the sprites use (walk, sneak, throw, hook, shoot, hurt, die,
// jab, lure; a guard's combat_aim / combat_fire / injured / down, ...), and this turns the state
// into bone rotations at any frame rate, cross-fades between states, and calls back on the key
// frames ('release', 'hit', 'fire', 'step', ...), read off the frame passing, never off timers.
//
//   const p = PortAnim3D.create('santa');           // one per drawn character
//   p.on('release', e => spawnCoal());              // e: {name, state, clip, frame, character}
//   p.set('walk');                                  // a looping state; a no-op while already in it
//   p.play('jab');                                  // a one-shot from its first frame; then its `then` state, or it holds
//   p.drive('throw', toss.k, {release: toss.release});   // a clip run by a gameplay clock, 0..1: the clip's marked
//                                                   // frames land on the clock's own moments (combat.js's hitAt, release)
//   p.update(dt, moved);                            // moved (tiles, optional): gaits step by distance, so feet don't skate
//   p.apply(bones);                                 // onto THREE bones: an array in rig order, or an object by name
//
// Nothing here needs THREE: the pose is plain numbers (p.q quaternions, p.pos positions, p.scl
// scales, one per bone in rig order), so it runs in node for the self-test and the glb bake.
// With THREE: PortAnim3D.skin(THREE, geometry, name) puts this rig's weights on task 182's
// geometry (same vertex order; it also splits the skin where an arm lay fused to the body, adding a
// few vertices, so pass a clone if the old skin still draws from the same geometry), PortAnim3D.bones(THREE, name, holder) builds the skeleton.
// PortAnim3D.driveSanta / driveGuard choose the state from the game's own objects the way
// sprites3d.js chooses a sheet and a column; task 188 calls those, or sets states itself.
//
// Data, as script files so the game still opens by double-click (and as .json beside them):
//   assets/chars3d/<name>/rig.js     window.ANIM3D_RIGS[name]:  bones, bind pose, skin, ground contacts
//   assets/chars3d/<name>/clips.js   window.ANIM3D_CLIPS[name]: states -> clips, keyframes at 24 fps
// PortAnim3D.load() adds the script tags for every character in task 182's manifest.
//
// A clip:  {fps: 24, frames: 12, loop: true, ground: 'feet' | 'all' | 'none', stride: tiles per cycle,
//           events: [{f: 4, name: 'release'}], marks: {release: 4},
//           luke: {sheet, fps, at: [0, 3, 6, 9], names: [...]}     where Luke's drawn poses sit
//           keys: [{f: 0, ease: 'smooth', pose: {bone: [x, y, z]}, root: [x, y, z], scale: {bone: [x, y, z]}, sack: 0..1}]}
// `sack` (task 241, Santa's): how far the sack is off his back and in his hand at that key (0, the default: on his
// back, as full as it is; 1: swung or held open, never under its full size). See SETTINGS.sack and P.fill.
// A pose names only the bones that leave the bind pose. [x, y, z] is degrees in the *canonical*
// pose (arms hang straight down, whatever the mesh's own arms do; rig.json's `canon` holds each
// character's correction), so one clip gives the same silhouette on every character;
// {d: [x, y, z]} is a turn on top of the bind pose instead (a rifle held in both hands).
// Limbs turn X then Z then Y (swing forward/back, out/in, twist); the spine, head and props turn
// Y then X then Z (turn, nod, tilt). root is in body heights. `ground` puts the lowest foot (or
// the lowest part of him at all, for a kneel or a body on the floor) on the deck every frame, so
// a crouch needs no hand-set height and a walk gets its bob for free.
(function (root) {
  'use strict';
  const RIGS = root.ANIM3D_RIGS = root.ANIM3D_RIGS || {};
  const CLIPS = root.ANIM3D_CLIPS = root.ANIM3D_CLIPS || {};
  const SETTINGS = {blend: .12, idleAfter: .45, hurtAt: 25, strike: {gunman: .14, boss: .3, bruiser: .3, dog: .3, guard: .14},
    // Task 241 (Jamie: "too bag heavy"): Santa's sack by how many men are in it (combat.sackLoad, 0..3, P.fill). The
    // mesh's sack is the two-man size; each fill scales the `sack` bone in its own axes [across, up, out from his back]
    // about `pivot` (the mesh's own space: on his back, at the small of it, so it flattens onto his back and comes down
    // off his shoulder rather than dragging his coat's hem up) and moves it by `shift` (the same frame, towards his spine),
    // so an empty one is a slim pack flat on his back and a full one an oversized wrecking ball. A key's `sack` (in his
    // hand) gives the fill way to at least the full size. `rate`: guards a second it fills or empties by.
    // The mesh's sack is one skin with his coat (only 61 of its 357 vertices are the sack's alone), so this flattens and
    // shrinks it but cannot take it off him: a bagless mesh is the way to no sack at all (tools/gen3d, task 182).
    // `stow` (wave 3): while chars3d.js's own sack prop is out on its rope (the helicopter swing), the player's `stow`
    // (0..1, the caller's) tucks the mesh's sack flat into his back about the same pivot, so there is never a second,
    // full-size sack stuck on him. The scale is the tightest that keeps his coat whole (measured off the skin: the coat's
    // own vertices, the ones in front of its back at z > -.29, move at most .14 of a tile, against the empty fill's .10;
    // a uniform .08 dragged them .27 and creased the coat) and the shift sits what is left of it just inside the coat.
    stow: {scale: [.24, .62, .16], shift: [-.05, -.01, .075]},
    sack: {bone: 'sack', pivot: [.15, 1.05, -.27], rate: 3, fill: [
      {scale: [.48, .74, .28], shift: [-.11, -.02, .065]},  // empty: a slim pack
      {scale: [.72, .86, .6], shift: [-.06, -.01, .035]},   // one man
      {scale: [1, 1, 1], shift: [0, 0, 0]},                 // two: the mesh's own sack
      {scale: [1.2, 1.1, 1.25], shift: [0, -.02, -.03]},    // three: loaded, the slam's wrecking ball
    ]},
    // Task 241: what he is holding Space (A) on, read off its prompt (level.js `holding.text`), and the state for it.
    // A prompt nobody lists here gets the console's steady work; a hold with no prompt at all, the winch (`crank`).
    holds: [[/LEVER/i, 'lever'], [/GANGPLANK|WINCH|CRANK|HAUL/i, 'winch'], [/MAST|RADIO|CUT|WIRE|SABOTAGE|DISH/i, 'work'],
      [/SHRINE|DEFILE/i, 'spray'], [/RUDOLPH|CONSOLE|PROTOCOL|TERMINAL|SWITCH|HACK/i, 'console']],
    holdState: {lever: 'lever', winch: 'crank', work: 'work', spray: 'spray', console: 'console'},
    // Playtest 8 (Jamie & Luke: "raise the graphics of all our guys to this demon"): THE PUNCH LAYER. A procedural layer
    // over the enemies' clips (punchGuard, below; driveGuard runs it after the clip is sampled), so a hit, a fall, a
    // chase and the Yachtmaster's throws carry weight the 24 fps keys alone do not: springs kicked by what the game
    // says happened (a fresh flinch and which way the blow went, koSpin running out, a state changing), laid on the
    // spine, head and arms as extra turns in the body's own frame. Radians; w a spring's rate (rad/s), z its damping
    // (under 1 overshoots and settles); lengths in body heights. Look only: it reads the guard and never writes him.
    punch: {on: true,
      // a fresh hit: the chest snaps away from the blow and rings back, the head whips after it a beat late, the arms
      // fly out, he is shoved a hair along the blow. `pop` of it is there on the very frame of the hit (it shows through the hitstop)
      hit: {w: 23, z: .3, pop: .5, chest: .46, torso: .2, head: .5, headW: 15, headZ: .26, arms: .5, lift: .32, slide: .045, boss: .55, dog: .8},
      reel: {rate: 9, roll: .11, head: .17, nod: .14, arms: .22, speed: 8.5},     // staggered: he reels on his feet
      // hunting Santa: leant into the run, chin up, shoulders driving with the stride, elbows up and pumping (not a
      // man with a rifle in both hands); stood on him, breathing hard and shifting his weight
      chase: {rate: 7, lean: .16, chest: .1, head: .22, twist: .11, roll: .035, pump: .26, elbow: .5, breathe: 5.4, heave: .035, shift: 2.3, weight: .03,
        dog: {neck: .24, head: .2, flex: .1, tail: .45}},
      // going down (over stealth.js's koSpin) and the moment he lands: thrown off his feet in a low arc, arms out to
      // break it, head snapped back, twisting away from the blow; then one hard bounce off the deck, heels kicking up,
      // arms and head flopping until he is still
      fall: {hop: .055, flail: .85, spread: .5, whip: .42, twist: .42, bounce: .06, bounceW: 15.5, bounceD: 6.2, flop: .55, flopW: 19, flopD: 5.2, heels: .7, nod: .4, time: .85},
      // his own blow: a rifle's kick, a wrench swung through, a dog's snap
      attack: {w: 26, z: .38, kick: .15, head: .08, back: .018, lunge: .2, step: .035, snap: .3},
      // the Yachtmaster: coiled further back through a wind-up (and straining there), whipped through past the clip on
      // the release with his off arm thrown back and a step into it; the harpoon gun kicks him
      boss: {coil: .15, coilTwist: .17, point: .22, strain: .014, whip: .24, whipTwist: .2, chin: .2, offArm: .55, step: .06, w: 17, z: .33,
        kick: .22, kickBack: .035, climb: .14, kickW: 24, kickZ: .36, strut: .05},
      jolt: {hit: 1, land: 1, attack: .5, throw: 1.2}},   // what each of those hands on to anything hung off him (P.jolt: a coat's tails, a pouch, an aerial)
    // SECONDARY MOTION for a part hung off a character (sway(), below): a spring that trails where it is carried.
    sway: {w: 8.5, z: .2, drag: .15, max: 1.05, spin: .1, jolt: 5.5, idle: .03, idleRate: 1.25}};
  const RAD = Math.PI / 180;
  // A damped spring, one step: s = {x, v} pulled to `to` at rate w (rad/s), damping z. Sub-stepped, so a slow frame cannot blow it up.
  function spring(s, to, w, z, dt) {
    if (!(dt > 0)) return s;
    const n = Math.max(1, Math.min(8, Math.ceil(dt * w / .3))), h = Math.min(dt, .1) / n;
    for (let i = 0; i < n; i++) { s.v += (w * w * (to - s.x) - 2 * z * w * s.v) * h; s.x += s.v * h; }
    if (!Number.isFinite(s.x) || !Number.isFinite(s.v)) { s.x = to; s.v = 0; }
    return s;
  }
  // SECONDARY MOTION: a part that hangs from the character (a coat tail, a slung pouch, an ear, an aerial) and trails
  // where he carries it. st: its own state, kept by the caller ({x: {x, v}, z: {x, v}} is made here); inp: {fwd, side:
  // his speed in his own frame, tiles a second (+fwd ahead, +side to his left); spin: rad/s he is turning (left +);
  // out: +1 / -1, the side of him it hangs on (a turn flares it outward); jolt: 0..n, an impulse this frame (a hit, a
  // landing, a throw); t: a clock for the idle stir; gain: how loose it is (1)}. Returns st with st.pitch (+: its free
  // end trails back) and st.roll (+: its free end swings to his left), radians, clamped to SETTINGS.sway.max.
  function sway(st, inp, dt, opt) {
    const W = SETTINGS.sway, o = opt || W, g = inp.gain == null ? 1 : inp.gain, max = o.max || W.max;
    if (!st.x) { st.x = {x: 0, v: 0}; st.z = {x: 0, v: 0}; st.pitch = st.roll = 0; }
    const lim = v => Math.max(-max, Math.min(max, v));
    const stir = Math.sin((inp.t || 0) * (o.idleRate || W.idleRate) + (inp.out || 0)) * (o.idle ?? W.idle);
    const tx = lim(((inp.fwd || 0) * (o.drag || W.drag) + stir) * g), tz = lim((-(inp.side || 0) * (o.drag || W.drag) - (inp.out || 0) * Math.abs(inp.spin || 0) * (o.spin || W.spin)) * g);
    if (inp.jolt > 0) { const j = inp.jolt * (o.jolt || W.jolt) * g; st.x.v += j; st.z.v -= (inp.out || 0) * j * .6; }
    spring(st.x, tx, o.w || W.w, o.z || W.z, dt); spring(st.z, tz, o.w || W.w, o.z || W.z, dt);
    st.x.x = lim(st.x.x); st.z.x = lim(st.z.x);
    st.pitch = st.x.x; st.roll = st.z.x;
    return st;
  }

  // ---- quaternions as [x, y, z, w] in flat arrays
  function qmul(a, ai, b, bi, o, oi) {
    const ax = a[ai], ay = a[ai + 1], az = a[ai + 2], aw = a[ai + 3], bx = b[bi], by = b[bi + 1], bz = b[bi + 2], bw = b[bi + 3];
    o[oi] = aw * bx + ax * bw + ay * bz - az * by; o[oi + 1] = aw * by - ax * bz + ay * bw + az * bx;
    o[oi + 2] = aw * bz + ax * by - ay * bx + az * bw; o[oi + 3] = aw * bw - ax * bx - ay * by - az * bz;
  }
  function euler(deg, order, o, oi) {
    const x = deg[0] * RAD / 2, y = deg[1] * RAD / 2, z = deg[2] * RAD / 2;
    const qx = [Math.sin(x), 0, 0, Math.cos(x)], qy = [0, Math.sin(y), 0, Math.cos(y)], qz = [0, 0, Math.sin(z), Math.cos(z)], t = [0, 0, 0, 1];
    if (order === 'XZY') { qmul(qx, 0, qz, 0, t, 0); qmul(t, 0, qy, 0, o, oi); } else { qmul(qy, 0, qx, 0, t, 0); qmul(t, 0, qz, 0, o, oi); }
  }
  function slerp(a, ai, b, bi, u, o, oi) {
    let bx = b[bi], by = b[bi + 1], bz = b[bi + 2], bw = b[bi + 3];
    const ax = a[ai], ay = a[ai + 1], az = a[ai + 2], aw = a[ai + 3];
    let c = ax * bx + ay * by + az * bz + aw * bw;
    if (c < 0) { c = -c; bx = -bx; by = -by; bz = -bz; bw = -bw; }
    let s0 = 1 - u, s1 = u;
    if (c < .9995) { const th = Math.acos(c), s = Math.sin(th); s0 = Math.sin((1 - u) * th) / s; s1 = Math.sin(u * th) / s; }
    const x = ax * s0 + bx * s1, y = ay * s0 + by * s1, z = az * s0 + bz * s1, w = aw * s0 + bw * s1, n = Math.hypot(x, y, z, w) || 1;
    o[oi] = x / n; o[oi + 1] = y / n; o[oi + 2] = z / n; o[oi + 3] = w / n;
  }
  const EASE = {
    linear: u => u, smooth: u => u * u * (3 - 2 * u), in: u => u * u, out: u => 1 - (1 - u) * (1 - u),
    snap: u => 1 - Math.pow(1 - u, 4), hold: u => (u >= 1 ? 1 : 0),
    over: u => { const s = 1.9, v = u - 1; return v * v * ((s + 1) * v + s) + 1; },   // past the pose and back: a hit, a recoil
  };

  // ---- a rig, compiled: parents, bind positions, the canonical corrections and their inverses
  function compileRig(rig) {
    if (rig._c) return rig._c;
    const n = rig.bones.length, c = {n, parent: new Int16Array(n), pos: new Float32Array(n * 3), canon: new Float32Array(n * 4), inv: new Float32Array(n * 4),
      order: rig.bones.map(b => b.order || 'YXZ'), index: {}, H: rig.height};
    c.joint = new Float32Array(n * 3);   // each joint in the mesh's own space at bind (bind turns are all identity)
    rig.bones.forEach((b, i) => {
      c.index[b.name] = i; c.parent[i] = b.parent; c.pos.set(b.pos, i * 3);
      const q = b.canon || [0, 0, 0, 1];
      c.canon.set(q, i * 4); c.inv.set([-q[0], -q[1], -q[2], q[3]], i * 4);
      for (let k = 0; k < 3; k++) c.joint[i * 3 + k] = b.pos[k] + (b.parent >= 0 ? c.joint[b.parent * 3 + k] : 0);
    });
    c.contacts = rig.contacts || []; c.feet = rig.feet || [];
    return (rig._c = c);
  }
  // Task 241: the sack as full as it is. `load` is men in it (0..3, fractional while it fills or empties), `out` how far
  // it is in his hand (a key's `sack`, 0..1). Scales the sack bone's pre-fill scale in scl, and moves its position in
  // pos, so the fill's scale is about SETTINGS.sack.pivot, under the bone's own turn and the clip's own scale:
  //   a vertex u (from the joint, bind) -> S_fill (u - p) + p + shift, then the clip's R S_clip on top, so the bone
  //   gets scale S_clip S_fill and position bind + R S_clip ((1 - S_fill) p + shift), p the pivot from the joint.
  // `stow` (wave 3, 0..1): how far it is tucked flat into his back while chars3d.js's sack prop is out (SETTINGS.stow).
  function fillSack(rc, q, scl, pos, load, out, stow) {
    const F = SETTINGS.sack, T = SETTINGS.stow, i = rc.index[F.bone];
    if (i === undefined || load == null || !Number.isFinite(load)) return false;
    const top = F.fill.length - 1, L = Math.max(0, Math.min(top, load)), a = Math.floor(L), b = Math.min(top, a + 1), w = L - a;
    const st = Math.max(0, Math.min(1, stow || 0)), o = Math.max(0, Math.min(1, out || 0)) * (1 - st), d = [0, 0, 0];
    for (let k = 0; k < 3; k++) {
      let s = F.fill[a].scale[k] + (F.fill[b].scale[k] - F.fill[a].scale[k]) * w;
      s += (Math.max(s, 1) - s) * o;                        // in his hand: never under its full size
      s += (T.scale[k] - s) * st;                           // the prop is out: tucked flat into his back, however full
      const sh = ((F.fill[a].shift || [0, 0, 0])[k] + ((F.fill[b].shift || [0, 0, 0])[k] - (F.fill[a].shift || [0, 0, 0])[k]) * w) * (1 - o) * (1 - st) + T.shift[k] * st;
      d[k] = scl[i * 3 + k] * ((1 - s) * (F.pivot[k] - rc.joint[i * 3 + k]) + sh);
      scl[i * 3 + k] *= s;
    }
    // d turned by the bone's own rotation (q rotates v: v + 2w (u x v) + 2 u x (u x v))
    const x = q[i * 4], y = q[i * 4 + 1], z = q[i * 4 + 2], qw = q[i * 4 + 3];
    const cx = y * d[2] - z * d[1], cy = z * d[0] - x * d[2], cz = x * d[1] - y * d[0];
    pos[i * 3] = rc.pos[i * 3] + d[0] + 2 * (qw * cx + y * cz - z * cy);
    pos[i * 3 + 1] = rc.pos[i * 3 + 1] + d[1] + 2 * (qw * cy + z * cx - x * cz);
    pos[i * 3 + 2] = rc.pos[i * 3 + 2] + d[2] + 2 * (qw * cz + x * cy - y * cx);
    return true;
  }
  // ---- a clip, compiled against a rig: every key as local rotations for every bone
  function compileClip(clip, rc) {
    const n = rc.n, tmp = [0, 0, 0, 1], tmp2 = [0, 0, 0, 1], ident = [0, 0, 0, 1];
    const keys = clip.keys.map(k => {
      const q = new Float32Array(n * 4), scl = new Float32Array(n * 3).fill(1);
      for (let i = 0; i < n; i++) q[i * 4 + 3] = 1;
      for (const [name, val] of Object.entries(k.pose || {})) {
        const i = rc.index[name];
        if (i === undefined) continue;                      // a bone this character has not got (a sack on a guard)
        if (Array.isArray(val)) {                           // canonical: L = C(parent) * R * C(bone)^-1
          euler(val, rc.order[i], tmp, 0);
          const p = rc.parent[i];
          qmul(p >= 0 ? rc.canon : ident, p >= 0 ? p * 4 : 0, tmp, 0, tmp2, 0);
          qmul(tmp2, 0, rc.inv, i * 4, q, i * 4);
        } else if (val && val.d) euler(val.d, rc.order[i], q, i * 4);
      }
      for (const [name, s] of Object.entries(k.scale || {})) { const i = rc.index[name]; if (i !== undefined) scl.set(typeof s === 'number' ? [s, s, s] : s, i * 3); }
      return {f: k.f, ease: EASE[k.ease] || EASE.smooth, q, scl, root: k.root || [0, 0, 0], sack: typeof k.sack === 'number' ? k.sack : 0};
    }).sort((a, b) => a.f - b.f);
    const events = (clip.events || []).slice().sort((a, b) => a.f - b.f);
    return {src: clip, keys, events, frames: clip.frames, fps: clip.fps || 24, loop: !!clip.loop, ground: clip.ground || 'feet',
      stride: clip.stride || 0, marks: clip.marks || {}, last: clip.loop ? clip.frames : Math.max(clip.frames - 1, keys[keys.length - 1].f)};
  }
  // The pose of a compiled clip at frame f (may be fractional) into out {q, scl, root}.
  function sample(cc, f, out) {
    const K = cc.keys, nk = K.length;
    let a = K[nk - 1], b = K[nk - 1], fa = a.f, fb = b.f;
    if (cc.loop) {
      f = ((f % cc.frames) + cc.frames) % cc.frames;
      let i = 0; while (i < nk && K[i].f <= f) i++;
      if (i === 0) { a = K[nk - 1]; fa = a.f - cc.frames; b = K[0]; fb = b.f; }
      else if (i === nk) { a = K[nk - 1]; fa = a.f; b = K[0]; fb = b.f + cc.frames; }
      else { a = K[i - 1]; fa = a.f; b = K[i]; fb = b.f; }
    } else {
      let i = 0; while (i < nk && K[i].f <= f) i++;
      if (i === 0) { a = b = K[0]; fa = fb = a.f; } else if (i < nk) { a = K[i - 1]; fa = a.f; b = K[i]; fb = b.f; }
    }
    const u = fb > fa ? b.ease(Math.min(1, Math.max(0, (f - fa) / (fb - fa)))) : 1, n = a.q.length / 4;
    for (let i = 0; i < n; i++) slerp(a.q, i * 4, b.q, i * 4, u, out.q, i * 4);
    for (let i = 0; i < n * 3; i++) out.scl[i] = a.scl[i] + (b.scl[i] - a.scl[i]) * u;
    for (let i = 0; i < 3; i++) out.root[i] = a.root[i] + (b.root[i] - a.root[i]) * u;
    out.sack = a.sack + (b.sack - a.sack) * u;
    return out;
  }
  // Forward kinematics: where each bone's joint is and how it is turned (3x3, with scale), in the character's own space.
  // pos: each bone's offset from its parent (default the bind's; task 241's sack fill moves the sack's).
  function fk(rc, q, scl, rootOff, W, pos) {
    const n = rc.n, m = W.m, t = W.t, P0 = pos || rc.pos;
    for (let i = 0; i < n; i++) {
      const x = q[i * 4], y = q[i * 4 + 1], z = q[i * 4 + 2], w = q[i * 4 + 3], sx = scl[i * 3], sy = scl[i * 3 + 1], sz = scl[i * 3 + 2];
      const r = [(1 - 2 * (y * y + z * z)) * sx, 2 * (x * y - z * w) * sy, 2 * (x * z + y * w) * sz,
        2 * (x * y + z * w) * sx, (1 - 2 * (x * x + z * z)) * sy, 2 * (y * z - x * w) * sz,
        2 * (x * z - y * w) * sx, 2 * (y * z + x * w) * sy, (1 - 2 * (x * x + y * y)) * sz];
      const p = rc.parent[i], o = i * 9, px = P0[i * 3], py = P0[i * 3 + 1], pz = P0[i * 3 + 2];
      if (p < 0) {
        for (let k = 0; k < 9; k++) m[o + k] = r[k];
        t[i * 3] = px + rootOff[0]; t[i * 3 + 1] = py + rootOff[1]; t[i * 3 + 2] = pz + rootOff[2];
      } else {
        const po = p * 9;
        for (let a = 0; a < 3; a++) {
          for (let b = 0; b < 3; b++) m[o + a * 3 + b] = m[po + a * 3] * r[b] + m[po + a * 3 + 1] * r[3 + b] + m[po + a * 3 + 2] * r[6 + b];
          t[i * 3 + a] = t[p * 3 + a] + m[po + a * 3] * px + m[po + a * 3 + 1] * py + m[po + a * 3 + 2] * pz;
        }
      }
    }
    return W;
  }
  // How far the lowest contact is under (or over) the deck.
  function lowest(rc, W, mode) {
    const C = rc.contacts, list = mode === 'feet' && rc.feet.length ? rc.feet : null;
    let low = Infinity;
    for (let k = 0, n = list ? list.length : C.length; k < n; k++) {
      const c = C[list ? list[k] : k], o = c.bone * 9;
      const y = W.t[c.bone * 3 + 1] + W.m[o + 3] * c.p[0] + W.m[o + 4] * c.p[1] + W.m[o + 5] * c.p[2] - c.r;
      if (y < low) low = y;
    }
    return Number.isFinite(low) ? low : 0;
  }

  function stateOf(pack, name) {
    let s = pack.states[name];
    for (let i = 0; i < 4 && typeof s === 'string' && pack.states[s] && !pack.clips[s]; i++) s = pack.states[s];   // an alias of a state
    if (typeof s === 'string') s = {clip: s};
    if (!s && pack.clips[name]) s = {clip: name};
    return s && pack.clips[s.clip] ? s : null;
  }

  function create(name, opts = {}) {
    const rig = RIGS[name], pack = CLIPS[name];
    if (!rig || !pack) return null;
    const rc = compileRig(rig), n = rc.n, compiled = {};
    const clipOf = id => compiled[id] || (compiled[id] = compileClip(pack.clips[id], rc));
    const listeners = {};
    const mk = () => ({q: new Float32Array(n * 4), scl: new Float32Array(n * 3), root: [0, 0, 0], sack: 0});
    const cur = mk(), from = mk(), W = {m: new Float32Array(n * 9), t: new Float32Array(n * 3)};
    const base = new Float32Array(n * 3).fill(1);   // the clips' own scales, blended, before the sack's fill (task 241)
    const P = {
      name, rig, pack, q: new Float32Array(n * 4), pos: new Float32Array(rc.pos), scl: new Float32Array(n * 3).fill(1),
      state: null, clip: null, frame: 0, done: false, driven: false, time: 0, joints: W.t, memo: {},
      fill: null,   // task 241: men in the sack (0..3) when set; null leaves the sack as the clips have it
      sack: 0,      // task 241: how far the sack is in his hand this frame (the keys' `sack`, blended)
      stow: 0,      // wave 3: 0..1, the caller's: the mesh's sack tucked into his back while a sack prop is out (chars3d.js)
      jolt: 0,      // playtest 8: impulses the punch layer hands on to whatever is hung off him (chars3d.js's gear reads it and zeroes it)
    };
    for (let i = 0; i < n; i++) P.q[i * 4 + 3] = 1;
    // Playtest 8, the punch layer's own copy of the pose. apply() writes P.out / P.outPos: the clips' pose (P.q, P.pos)
    // until someone asks for a layer over it this frame (P.layer()), then that copy, turned and lifted (P.turn, P.lift).
    // The clips' own pose is left as it was, so the next cross-fade starts from the clip and never bakes a recoil in.
    const oq = new Float32Array(n * 4), opos = new Float32Array(n * 3), tD = [0, 0, 0, 1], tA = [0, 0, 0, 1];
    P.out = P.q; P.outPos = P.pos;
    P.layer = function () { if (P.out !== oq) { oq.set(P.q); opos.set(P.pos); P.out = oq; P.outPos = opos; } return P; };
    // One more turn on a bone, radians, about the axes of the body it hangs from (x: pitched forward; y: turned to his
    // left; z: rolled, his left side up), whatever the clip has it doing. A bone the rig has not got is skipped.
    P.turn = function (bone, x, y, z) {
      const i = rc.index[bone];
      if (i === undefined || !(x || y || z)) return P;
      P.layer();
      const c1 = Math.cos(x / 2), c2 = Math.cos((y || 0) / 2), c3 = Math.cos((z || 0) / 2), s1 = Math.sin(x / 2), s2 = Math.sin((y || 0) / 2), s3 = Math.sin((z || 0) / 2);
      tD[0] = s1 * c2 * c3 + c1 * s2 * s3; tD[1] = c1 * s2 * c3 - s1 * c2 * s3; tD[2] = c1 * c2 * s3 - s1 * s2 * c3; tD[3] = c1 * c2 * c3 + s1 * s2 * s3;   // Y then X then Z
      const p = rc.parent[i];
      if (p >= 0) { qmul(rc.canon, p * 4, tD, 0, tA, 0); qmul(tA, 0, rc.inv, p * 4, tD, 0); }   // in the parent's canonical frame
      qmul(tD, 0, oq, i * 4, tA, 0);
      oq[i * 4] = tA[0]; oq[i * 4 + 1] = tA[1]; oq[i * 4 + 2] = tA[2]; oq[i * 4 + 3] = tA[3];
      return P;
    };
    // The whole of him moved (the root bone), in his own frame, in body heights: never down through the deck (y < 0 is refused).
    P.lift = function (x, y, z) {
      if (!(x || y || z)) return P;
      P.layer();
      opos[0] += (x || 0) * rc.H; opos[1] += Math.max(0, y || 0) * rc.H; opos[2] += (z || 0) * rc.H;
      return P;
    };
    let cc = null, st = null, t = 0, speed = 1, lastF = -1e-6, fade = 0, fadeT = 0, then = null, fromY = 0, outY = 0, started = false, moving = true;

    function emit(ev, frame) {
      const e = {name: ev, state: P.state, clip: P.clip, frame, character: name};
      for (const fn of listeners[ev] || []) try { fn(e); } catch (err) { console.error('anim3d event', err); }
      for (const fn of listeners['*'] || []) try { fn(e); } catch (err) { console.error('anim3d event', err); }
    }
    function begin(state, o) {
      const s = stateOf(pack, state);
      if (!s) return false;
      if (started) { from.q.set(P.q); from.scl.set(base); from.sack = P.sack; from.root[0] = P.pos[0] - rc.pos[0]; from.root[2] = P.pos[2] - rc.pos[2]; fromY = outY; }
      fadeT = started ? (o.blend ?? s.blend ?? pack.blend ?? SETTINGS.blend) : 0; fade = 0;
      cc = clipOf(s.clip); st = s; P.state = state; P.clip = s.clip; P.done = false;
      t = (o.at || 0) * cc.frames / cc.fps; speed = o.speed ?? s.speed ?? 1; lastF = -1e-6; then = o.then !== undefined ? o.then : s.then || null;
      return true;
    }
    // A looping state (or a one-shot, once): a no-op while already in it.
    P.set = function (state, o = {}) {
      if (state === P.state && !o.restart) { P.driven = false; if (o.speed !== undefined) speed = o.speed; return true; }
      P.driven = false;
      return begin(state, o);
    };
    P.play = (state, o = {}) => { P.driven = false; return begin(state, o); };
    // A clip run by a gameplay clock k (0..1). marks: {eventName: k at which that marked frame is due}.
    P.drive = function (state, k, marks) {
      if (state !== P.state || !P.driven) { if (!begin(state, {})) return false; P.driven = true; }
      const last = cc.last, pts = [[0, 0]];
      if (marks) for (const [m, km] of Object.entries(marks)) if (cc.marks[m] !== undefined && km > 0 && km < 1) pts.push([km, cc.marks[m]]);
      pts.sort((a, b) => a[0] - b[0]); pts.push([1, last]);
      k = Math.min(1, Math.max(0, k));
      let i = 1; while (i < pts.length - 1 && k > pts[i][0]) i++;
      const a = pts[i - 1], b = pts[i];
      P.target = a[1] + (b[1] - a[1]) * (b[0] > a[0] ? (k - a[0]) / (b[0] - a[0]) : 1);
      return true;
    };
    P.on = (ev, fn) => { (listeners[ev] = listeners[ev] || []).push(fn); return P; };
    P.off = (ev, fn) => { listeners[ev] = (listeners[ev] || []).filter(f => f !== fn); return P; };
    P.has = state => !!stateOf(pack, state);
    P.states = () => Object.keys(pack.states);
    P.duration = state => { const s = stateOf(pack, state || P.state); return s ? pack.clips[s.clip].frames / (pack.clips[s.clip].fps || 24) : 0; };

    function events(f0, f1, wrapped) {
      for (const e of cc.events) {
        if (wrapped ? (e.f > f0 || e.f <= f1) : (e.f > f0 && e.f <= f1)) emit(e.name, e.f);
      }
    }
    P.update = function (dt, moved) {
      if (!cc) { if (!begin(pack.states.idle ? 'idle' : Object.keys(pack.states)[0], {})) return P; }
      P.time += dt;
      let f;
      if (P.driven) {
        f = P.target;
        if (f < lastF - 1e-6) lastF = -1e-6;                 // the clock went back: a new swing
        events(lastF, f, false);
        P.done = f >= cc.last;
      } else {
        const dur = cc.frames / cc.fps;
        if (cc.stride && moved !== undefined) t += Math.max(0, moved) / cc.stride * dur; else t += dt * speed;
        f = t * cc.fps;
        if (cc.loop) {
          const laps = Math.floor(f / cc.frames);
          if (laps > 0) { f -= laps * cc.frames; t = f / cc.fps; events(lastF, f, true); } else events(lastF, f, false);
        } else {
          if (f >= cc.last) {
            f = cc.last; events(lastF, f, false);
            if (!P.done) { P.done = true; emit('end', f); if (then && begin(then, {})) { started = true; return P.update(0); } }
          } else events(lastF, f, false);
        }
      }
      lastF = f; P.frame = f;
      sample(cc, f, cur);
      let u = 1;
      if (fadeT > 0 && fade < fadeT) { fade += dt; u = EASE.smooth(Math.min(1, fade / fadeT)); }
      if (u < 1) {
        for (let i = 0; i < n; i++) slerp(from.q, i * 4, cur.q, i * 4, u, P.q, i * 4);
        for (let i = 0; i < n * 3; i++) base[i] = from.scl[i] + (cur.scl[i] - from.scl[i]) * u;
        P.sack = from.sack + (cur.sack - from.sack) * u;
      } else { P.q.set(cur.q); base.set(cur.scl); P.sack = cur.sack; }
      P.scl.set(base); P.pos.set(rc.pos);
      if (P.fill != null || P.stow > 0) fillSack(rc, P.q, P.scl, P.pos, P.fill ?? 2, P.sack, P.stow);   // task 241: the sack as full as it is (wave 3: or tucked away)
      const H = rc.H, off = [cur.root[0] * H, cur.root[1] * H, cur.root[2] * H];
      if (u < 1) { off[0] = from.root[0] + (off[0] - from.root[0]) * u; off[2] = from.root[2] + (off[2] - from.root[2]) * u; }
      let y = off[1];
      if (cc.ground !== 'none') { fk(rc, P.q, P.scl, [off[0], 0, off[2]], W, P.pos); y -= lowest(rc, W, cc.ground); }
      if (u < 1) y = fromY + (y - fromY) * u;
      outY = y; off[1] = y;
      fk(rc, P.q, P.scl, off, W, P.pos);
      P.pos[0] += off[0]; P.pos[1] += off[1]; P.pos[2] += off[2];
      P.out = P.q; P.outPos = P.pos;   // playtest 8: this frame's punch layer, if any, is asked for after this (P.layer())
      started = true;
      return P;
    };
    // Onto THREE bones (or anything with quaternion / position / scale): an array in rig order, or an object by name.
    P.apply = function (bones) {
      const Q = P.out, T = P.outPos;   // the clips' pose, or this frame's punch layer over it
      for (let i = 0; i < n; i++) {
        const b = Array.isArray(bones) ? bones[i] : bones[rig.bones[i].name];
        if (!b) continue;
        b.quaternion.set(Q[i * 4], Q[i * 4 + 1], Q[i * 4 + 2], Q[i * 4 + 3]);
        b.position.set(T[i * 3], T[i * 3 + 1], T[i * 3 + 2]);
        b.scale.set(P.scl[i * 3], P.scl[i * 3 + 1], P.scl[i * 3 + 2]);
      }
      return P;
    };
    // Where a bone's joint is, in the character's own space (for a held prop, a muzzle flash, a coal leaving the hand).
    P.joint = function (bone, out = [0, 0, 0]) { const i = rc.index[bone]; if (i === undefined) return null; out[0] = W.t[i * 3]; out[1] = W.t[i * 3 + 1]; out[2] = W.t[i * 3 + 2]; return out; };
    // The pose of a state at a frame, without playing it (proof sheets, the glb bake). opt.fill: men in the sack
    // (task 241; left out, the sack is as the clips have it); opt.sack overrides the keys' `sack` (in his hand).
    // opt.stow (wave 3): 0..1, the mesh's sack tucked into his back as it is while chars3d.js's sack prop is out.
    P.poseAt = function (state, frame, opt = {}) {
      const s = stateOf(pack, state); if (!s) return null;
      const c = clipOf(s.clip), o = mk(); sample(c, frame, o);
      const pos = new Float32Array(rc.pos);
      if (opt.fill != null || opt.stow > 0) fillSack(rc, o.q, o.scl, pos, opt.fill ?? 2, opt.sack ?? o.sack, opt.stow);   // wave 3: opt.stow tucks it
      const H = rc.H, off = [o.root[0] * H, 0, o.root[2] * H], w = {m: new Float32Array(n * 9), t: new Float32Array(n * 3)};
      let y = o.root[1] * H;
      if (c.ground !== 'none') { fk(rc, o.q, o.scl, off, w, pos); y -= lowest(rc, w, c.ground); }
      off[1] = y; fk(rc, o.q, o.scl, off, w, pos);
      pos[0] += off[0]; pos[1] += off[1]; pos[2] += off[2];
      return {q: o.q, scl: o.scl, pos, joints: w.t, sack: o.sack};
    };
    if (opts.state) P.set(opts.state);
    return P;
  }

  // ---- choosing the state from the game, the way sprites3d.js chooses a sheet and a column ----
  // ctx: {health, walking, running, toss: combat.throwing, swing: combat.swing, held: combat.held, dragging: combat.dragging,
  //       bag: sack.bagging, cranking, block, aiming, rebirth: 0..1 while he climbs out of the bag (or {k}; `rebirthK` is read too), finale,
  //       roll: {k} while player.roll runs (task 235), crouch: player.crouch, shiv: combat.shiv ({k, hitAt}, task 237),
  //       hold: level.js `holding` ({text, p}) while cranking, so the clip fits what he is working (task 241),
  //       sackLoad: combat.sackLoad, men in the sack (task 241; left out, the sack is as the clips have it),
  //       wave 5, all optional: stomp: {k, hitAt} the Frost Stomp's clock; melee: {kind, k, hitAt} a finisher by its clip name
  //       (cane_whip, boot_kick, parry_counter, gift_punt); wall: player.wall ({peek, slide}: < 0 his left, > 0 his right);
  //       wallKnock: > 0 while he raps on the wall}
  // Priority (Luke's guide): die > a clocked or one-shot attack > hurt > sneak > walk > idle. `moved` is tiles this frame.
  const MELEE_ALIAS = {parry: 'parry_counter', counter: 'parry_counter', punt: 'gift_punt'};
  function driveSanta(p, ctx, dt, moved) {
    const m = p.memo, S = SETTINGS;
    const oneShot = !p.driven && p.clip && !p.pack.clips[p.clip].loop && !p.done && m.own === p.state;
    const meleeClip = ctx.melee && (MELEE_ALIAS[ctx.melee.kind] || ctx.melee.kind);
    // The climb out of the bag, 0..1: sack.js's countdown, or a cutscene's own clock handed straight through (chars3d.js
    // passes player.rebirthK when the Death / Rebirth scene sets it). A number, {k}, or the same under `rebirthK`.
    const rb = ctx.rebirth != null ? ctx.rebirth : ctx.rebirthK, rebirth = rb != null && typeof rb === 'object' ? rb.k : rb;
    if (m.health !== undefined && ctx.health < m.health - 1e-6 && ctx.health > 0 && !ctx.toss && !ctx.swing && !ctx.shiv && !ctx.stomp && !ctx.melee && !oneShot) { p.play('flinch'); m.own = 'flinch'; }
    m.health = ctx.health;
    const knock = ctx.wallKnock > 0 && !(m.knock > 0); m.knock = ctx.wallKnock || 0;   // wave 5: the knock starts on its rising edge
    if (ctx.sackLoad !== undefined && ctx.sackLoad !== null) {   // task 241: it fills out (or empties) over a moment, not in a frame
      const L = Math.max(0, Math.min(S.sack.fill.length - 1, Number(ctx.sackLoad) || 0)), r = Math.max(0, dt) * S.sack.rate;
      m.fill = m.fill === undefined ? L : m.fill + Math.max(-r, Math.min(r, L - m.fill));
      p.fill = m.fill;
    }
    if (ctx.dropPhase) {
      p.fill = 0;   // slim pack while skydiving in the Drop
      const st = ctx.dropPhase === 'chute' ? 'chute' : ctx.dropPhase === 'landed' ? 'drop_land' : 'skydive';
      p.set(p.has(st) ? st : 'idle');
    } else if (rebirth != null && Number.isFinite(rebirth) && rebirth < 1) p.drive('rise', Math.max(0, rebirth));
    else if (ctx.health <= 0) p.set('die');
    else if (ctx.stomp && p.has('stomp_leap')) p.drive('stomp_leap', ctx.stomp.k, {hit: ctx.stomp.hitAt || .72});   // wave 5: the Frost Stomp, by its clock
    else if (meleeClip && p.has(meleeClip)) p.drive(meleeClip, ctx.melee.k, {hit: ctx.melee.hitAt || .4});   // wave 5: a finisher, by its clock
    else if (ctx.toss) p.drive('throw', ctx.toss.k, {release: ctx.toss.release});
    else if (ctx.swing) p.drive(ctx.swing.heavy ? 'slam' : 'swing', ctx.swing.k, {hit: ctx.swing.hitAt});
    else if (ctx.roll && p.has('roll')) p.drive('roll', ctx.roll.k);   // task 235: the dodge roll, by player.js's clock
    else if (ctx.shiv && p.has('shiv')) p.drive('shiv', ctx.shiv.k, {hit: ctx.shiv.hitAt});   // task 237: the stab out of the roll, by combat.js's clock
    else if (!p.driven && p.clip && !p.pack.clips[p.clip].loop && !p.done && m.own === p.state) { /* his own one-shot plays out */ }
    else if (ctx.bag) p.drive('bag', ctx.bag.k);
    else if (ctx.held) p.set(ctx.walking ? 'carry' : 'hold');
    else if (ctx.dragging) p.set('drag');
    else if (ctx.cranking) holdOn(p, ctx.hold);
    else if (ctx.aiming) p.set('aim');
    else if (ctx.block && !ctx.walking) p.set('block');
    else if (ctx.wallKnock > 0 && p.has('wall_knock') && (knock || p.state === 'wall_knock')) p.set('wall_knock');   // wave 5: once per knock, then back to the hug
    else if (ctx.wall) {   // wave 5: back to the wall; player.js faces him out from it, so his left is +X
      const w = ctx.wall, st = w.peek < 0 ? 'wall_peek_l' : w.peek > 0 ? 'wall_peek_r' : w.slide < 0 ? 'wall_slide_l' : w.slide > 0 ? 'wall_slide_r' : 'wall_hug';
      p.set(p.has(st) ? st : 'idle');
    } else {
      if (ctx.walking) { m.idle = 0; m.gait = ctx.running ? (ctx.finale ? 'run' : 'walk') : ctx.finale ? 'walk' : 'sneak'; }
      else m.idle = (m.idle ?? 9) + dt;
      if (ctx.walking && ctx.health <= S.hurtAt) p.set('hurt');
      else if (ctx.crouch && ctx.walking && p.has('crouch_walk')) p.set('crouch_walk');   // wave 5: low, on the move
      else if (ctx.crouch && !ctx.walking && p.has('crouch')) p.set('crouch');   // task 235: up out of the roll, low until he moves on
      else if (!ctx.walking && m.idle >= S.idleAfter) p.set('idle');
      else p.set(m.gait && m.gait !== 'hurt' ? m.gait : 'sneak');
    }
    return p.update(dt, ctx.walking ? moved : 0);
  }
  // His own one-shots (a punch, the bells, the hook's grab): driveSanta lets them finish.
  function playSanta(p, state, o) { if (!p.play(state, o)) return false; p.memo.own = state; return true; }
  // Task 241: holding Space (A) on an objective. The kind comes off its prompt (SETTINGS.holds); the lever is pulled by the
  // hold's own bar (`p`, 0..1: it is all the way down as the bar fills), the rest loop at their own steady pace.
  function holdKind(text) {
    if (!text) return null;
    for (const [re, kind] of SETTINGS.holds) if (re.test(text)) return kind;
    return 'console';
  }
  function holdOn(p, hold) {
    const kind = holdKind(hold && hold.text), state = kind && SETTINGS.holdState[kind];
    if (state === 'lever' && p.has('lever') && Number.isFinite(hold.p)) return p.drive('lever', hold.p);
    return p.set(state && p.has(state) ? state : 'crank');
  }
  // g: a stealth.js guard; kind: the rig's role. `down`: Stealth.isDown(g). The attack is read off attackTimer jumping, as the sprites do.
  // Look-only marks on g it reads: shivved / shivFor (combat.js, task 237), koSpin (stealth.js), baggingAnim (chars3d.js).
  function driveGuard(p, g, dt, moved, down) {
    guardClip(p, g, dt, moved, down);
    try { punchGuard(p, g, dt, moved, down); } catch (e) { p.out = p.q; p.outPos = p.pos; if (!punchGuard.warned) { punchGuard.warned = true; console.warn('anim3d: the punch layer is off', e); } }
    return p;
  }
  function guardClip(p, g, dt, moved, down) {
    const a = p.memo, S = SETTINGS, role = p.rig.role;
    const walking = dt > 0 && moved > 1e-4 && moved < 1, timer = g.attackTimer || 0;
    // The Yachtmaster's part 1 (boss.js). stealth.js only walks him there (no attackTimer, no windup), so nothing below
    // would ever have him do more than stand or walk. boss.js says what he is doing instead, every frame:
    // g.bossAction = {state, k, t}, by clips.py's boss clips' names. With k (0..1) the clip runs on boss.js's own clock
    // (the grenade's wind-up, a stagger); without, the state is played (a loop holds; a one-shot plays once and goes on
    // to its `then`), and a one-shot goes again from its start when t, the seconds boss.js has had him in it, goes back.
    const act = !down && g.boss && g.bossAction;
    if (act) {
      const st = p.has(act.state) ? act.state : 'idle', sd = stateOf(p.pack, st);
      a.strike = 0; a.atk = timer; a.chasing = false; a.wind = 0;
      if (act.k != null) p.drive(st, act.k);
      else if (a.act !== st || !(act.t >= a.actT)) { if (sd && p.pack.clips[sd.clip].loop) p.set(st); else p.play(st); }
      a.act = st; a.actT = act.t || 0;
      return p.update(dt, walking ? moved : 0);
    }
    a.act = null;
    if (!down && g.state === 'chase' && a.chasing && timer > (a.atk || 0) + .5 && !(g.stagger > 0) && (a.wind > 0 || (a.atk || 0) <= .1)) a.strike = S.strike[role] || .2;
    a.atk = timer; a.chasing = g.state === 'chase'; a.strike = Math.max(0, (a.strike || 0) - dt); a.wind = g.windup || 0;
    if (down && g.shivved > 0 && p.has('throat')) { a.strike = 0; p.drive('throat', 1 - g.shivved / (g.shivFor || g.shivved)); }   // task 237: the shiv in his neck, then he drops
    // Going into Santa's sack (chars3d.js holds him head down over its mouth and says so with g.baggingAnim): legs kicking.
    else if (down && (g.baggingAnim || g.bagging) && p.has('bagged')) { a.strike = 0; p.set('bagged'); }
    // Down: he buckles and hits the deck over stealth.js's koSpin (the `die` clip run by that clock), then lies there.
    // (It was `injured` for the whole spin: a knocked-out man stood upright, hunched, for near half a second.)
    else if (down) {
      a.strike = 0;
      const spin = g.koSpin || 0, full = (root.Stealth && root.Stealth.KO_SPIN_TIME) || .45;
      if (spin > 0 && p.has('die')) p.drive('die', 1 - Math.min(1, spin / full)); else p.set('down');
    }
    else if (g.state === 'held') p.set('held');
    else if (g.flinch > 0 || g.stagger > 0) p.set('injured');
    else if (a.strike > 0) { if (p.state !== 'attack') p.play('attack'); }
    else if (p.state === 'attack' && !p.done) { /* the swing follows through */ }
    else if (g.windup > 0) p.set('tell');
    else if (g.state === 'chase' && g.seesSanta && !walking) p.set('alert');
    else if (walking) p.set(g.state === 'chase' && p.has('run') ? 'run' : 'walk');
    else p.set('idle');
    return p.update(dt, walking ? moved : 0);
  }
  // Playtest 8, THE PUNCH LAYER (SETTINGS.punch): what the clip leaves out. Run after the clip is sampled, every frame,
  // for every enemy the clips pose; it asks for a layer (P.layer) only while something is ringing, so a man standing
  // his post costs nothing and is the clip's own pose to the bit. All of it is read off the guard (flinch, hitDir,
  // stagger, state, koSpin) and off the player's own state and frame; nothing is written back but look-only memo.
  const ease01 = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
  function punchGuard(p, g, dt, moved, down) {
    const K = SETTINGS.punch;
    if (!K || !K.on || !p.layer) return p;
    const a = p.memo, role = p.rig.role, dog = role === 'dog', boss = role === 'boss';
    const k = a.punch || (a.punch = {hit: {x: 0, v: 0}, head: {x: 0, v: 0}, f: -1, l: 0, flinch: g.flinch || 0, chase: 0, mv: 0, reel: 0, t: 0, state: p.state, frame: p.frame,
      blow: {x: 0, v: 0}, lunge: {x: 0, v: 0}, coil: 0, down: !!down, falling: false, side: 1, land: down ? 9 : -1});
    const step = Math.max(0, Math.min(.1, dt || 0)), st = p.state, entered = st !== k.state, was = k.frame;
    k.t += step; k.state = st; k.frame = p.frame;
    // ---- a fresh hit: which way it shoved him, in his own frame (f ahead, l to his left)
    const fl = g.flinch || 0;
    if (fl > k.flinch + 1e-4 && !down) {
      const rel = Number.isFinite(g.hitDir) && Number.isFinite(g.angle) ? g.hitDir - g.angle : Math.PI;
      k.f = Math.cos(rel); k.l = -Math.sin(rel);
      const amp = boss ? K.hit.boss : dog ? K.hit.dog : 1;
      k.hit.x = Math.max(k.hit.x, K.hit.pop * amp); k.hit.v += K.hit.w * amp * 1.1;
      k.head.v -= K.hit.headW * amp * 1.3;                 // the head is left behind, then whips after the chest
      p.jolt = Math.min(3, (p.jolt || 0) + K.jolt.hit);
    }
    k.flinch = fl;
    spring(k.hit, 0, K.hit.w, K.hit.z, step); spring(k.head, k.hit.x * .6, K.hit.headW, K.hit.headZ, step);
    // ---- his own blow, the Yachtmaster's throws and shots: read off the state he has just gone into (or the frame passing)
    const B = K.boss, AT = K.attack;
    if (boss) {
      const windup = st === 'grenade_windup' || (st === 'throw' && p.frame < 5.5) || st === 'windup';
      k.coil += ((windup ? ease01(p.frame / 3) : 0) - k.coil) * Math.min(1, step * (windup ? 16 : 22));
      const released = (entered && (st === 'grenade_throw' || st === 'swing')) || (st === 'throw' && was < 6 && p.frame >= 6 && !entered);
      if (released) { k.lunge.x = Math.max(k.lunge.x, .45); k.lunge.v += B.w * 1.2; p.jolt = Math.min(3, (p.jolt || 0) + K.jolt.throw); }
      if (entered && st === 'harpoon_fire') { k.blow.x = Math.max(k.blow.x, .55); k.blow.v += B.kickW; p.jolt = Math.min(3, (p.jolt || 0) + K.jolt.attack); }
      spring(k.lunge, 0, B.w, B.z, step); spring(k.blow, 0, B.kickW, B.kickZ, step);
    } else {
      if (entered && st === 'attack' && !down) {
        if (role === 'gunman') { k.blow.x = Math.max(k.blow.x, .5); k.blow.v += AT.w; } else { k.lunge.x = Math.max(k.lunge.x, .4); k.lunge.v += AT.w; }
        p.jolt = Math.min(3, (p.jolt || 0) + K.jolt.attack);
      }
      spring(k.lunge, 0, AT.w, AT.z, step); spring(k.blow, 0, AT.w, AT.z, step);
    }
    // ---- hunting him, staggered, moving: eased, so nothing snaps
    const act = !down && g.boss && g.bossAction, hunting = !down && (boss ? st === 'run' || st === 'charge' || (!act && g.state === 'chase') : g.state === 'chase') && g.state !== 'held';
    const walking = !down && step > 0 && moved > 1e-4 && moved < 1;
    k.chase += ((hunting ? 1 : 0) - k.chase) * Math.min(1, step * K.chase.rate);
    k.mv += ((walking ? 1 : 0) - k.mv) * Math.min(1, step * 10);
    k.reel += ((!down && g.stagger > 0 ? 1 : 0) - k.reel) * Math.min(1, step * K.reel.rate);
    // ---- going down, and landing
    const spin = g.koSpin || 0, F = K.fall, special = st === 'throat' || st === 'bagged';
    if (down && !k.down) { k.side = k.l ? Math.sign(k.l) : (k.side > 0 ? -1 : 1); k.falling = spin > 0; k.land = k.falling ? -1 : 9; }
    if (down && k.falling && spin <= 0) { k.falling = false; k.land = 0; p.jolt = Math.min(3, (p.jolt || 0) + K.jolt.land); }
    if (!down) { k.falling = false; k.land = -1; }
    else if (k.land >= 0 && k.land < F.time + 1) k.land += step;
    k.down = !!down;
    // ---- is anything ringing? (no: the clip's own pose goes out untouched)
    const hx = k.hit.x, hd = k.head.x, lu = k.lunge.x, bl = k.blow.x, tiny = 2e-3;
    const fallU = down && k.falling && !special ? 1 - Math.min(1, spin / ((root.Stealth && root.Stealth.KO_SPIN_TIME) || .45)) : -1;
    const landT = down && !special && k.land >= 0 && k.land < F.time ? k.land : -1;
    if (Math.abs(hx) < tiny && Math.abs(hd) < tiny && Math.abs(lu) < tiny && Math.abs(bl) < tiny && k.chase < tiny && k.reel < tiny && k.coil < tiny && fallU < 0 && landT < 0) return p;
    const H = K.hit, C = K.chase, R = K.reel, t = k.t;
    const spine = dog ? 'spine' : 'torso';
    // the hit
    if (Math.abs(hx) >= tiny || Math.abs(hd) >= tiny) {
      p.turn(spine, k.f * hx * H.torso, 0, -k.l * hx * H.torso);
      p.turn('chest', k.f * hx * H.chest, dog ? k.l * hx * H.chest * .8 : 0, -k.l * hx * H.chest);
      p.turn(dog ? 'neck' : 'head', k.f * hd * H.head, 0, -k.l * hd * H.head);
      if (!dog) {
        const up = Math.abs(hx);
        p.turn('arm0', -up * H.lift, 0, -up * H.arms); p.turn('arm1', -up * H.lift, 0, up * H.arms);
      }
      p.lift(k.l * hx * H.slide, 0, k.f * hx * H.slide);
    }
    // reeling
    if (k.reel >= tiny) {
      const s1 = Math.sin(t * R.speed), s2 = Math.sin(t * R.speed + 1.1);
      p.turn(spine, 0, 0, s1 * R.roll * k.reel);
      p.turn(dog ? 'neck' : 'head', R.nod * k.reel, 0, s2 * R.head * k.reel);
      if (!dog) { p.turn('arm0', 0, 0, -R.arms * k.reel * (.6 + .4 * s2)); p.turn('arm1', 0, 0, R.arms * k.reel * (.6 - .4 * s2)); }
    }
    // hunting
    if (k.chase >= tiny && fallU < 0 && landT < 0) {
      const c = k.chase, mv = k.mv, clip = p.pack.clips[p.clip], ph = clip && clip.loop && clip.frames ? p.frame / clip.frames * Math.PI * 2 : 0, sn = Math.sin(ph);
      if (dog) {
        const D = C.dog;
        p.turn('neck', D.neck * c * mv, 0, 0); p.turn('head', -D.head * c * mv, 0, 0);
        p.turn('spine', D.flex * sn * c * mv, 0, 0); p.turn('tail', -D.tail * c, 0, 0);
        p.turn('chest', C.heave * Math.sin(t * C.breathe * 1.6) * c * (1 - mv), 0, 0);
      } else {
        p.turn('torso', C.lean * c * mv + C.heave * Math.sin(t * C.breathe) * c * (1 - mv), 0, C.weight * Math.sin(t * C.shift) * c * (1 - mv) + C.roll * sn * c * mv);
        p.turn('chest', C.chest * c * mv, C.twist * sn * c * mv, 0);
        p.turn('head', -C.head * c * mv, -C.twist * sn * c * mv * .7, 0);
        if (role !== 'gunman' && k.coil < .05 && Math.abs(lu) < .05) {   // a rifle is held in both hands: no pumping
          p.turn('arm0', C.pump * sn * c * mv, 0, 0); p.turn('arm1', -C.pump * sn * c * mv, 0, 0);
          p.turn('arm0b', -C.elbow * c * mv, 0, 0); p.turn('arm1b', -C.elbow * c * mv, 0, 0);
        } else if (boss) p.turn('chest', 0, 0, B.strut * sn * c * mv);
      }
    }
    // his own blow
    if (Math.abs(bl) >= tiny) {
      const kick = boss ? B.kick : AT.kick, back = boss ? B.kickBack : AT.back;
      p.turn('chest', -kick * bl, 0, 0); p.turn('torso', -kick * .4 * bl, 0, 0); p.turn('head', (boss ? .1 : AT.head) * bl, 0, 0);
      if (boss) { p.turn('arm0', -B.climb * bl, 0, 0); p.turn('arm1', -B.climb * bl, 0, 0); }
      p.lift(0, 0, -back * bl);
    }
    if (Math.abs(lu) >= tiny) {
      if (dog) { p.turn('neck', -AT.snap * lu, 0, 0); p.turn('head', AT.snap * .6 * lu, 0, 0); }
      else if (boss) {
        p.turn('torso', B.whip * lu, 0, 0); p.turn('chest', B.whip * .5 * lu, B.whipTwist * lu, 0); p.turn('head', -B.chin * lu, -B.whipTwist * .6 * lu, 0);
        p.turn('arm1', B.offArm * lu, 0, B.offArm * .4 * lu);   // the off arm thrown back and out behind the throw
        p.lift(0, 0, B.step * lu);
      } else { p.turn('torso', AT.lunge * .5 * lu, 0, 0); p.turn('chest', AT.lunge * lu, 0, 0); p.turn('head', -AT.lunge * .7 * lu, 0, 0); p.lift(0, 0, AT.step * lu); }
    }
    if (boss && k.coil >= tiny) {
      const c = k.coil, shake = Math.sin(t * 31) * B.strain * c;
      p.turn('torso', -B.coil * c, -B.coilTwist * .4 * c, shake); p.turn('chest', -B.coil * .5 * c, -B.coilTwist * c, 0);
      p.turn('arm1', -B.point * c, 0, B.point * c);         // the off arm out at what he is about to hit
    }
    // the fall: thrown off his feet, arms out, head back, twisting; then the bounce
    if (fallU >= 0) {
      const u = fallU, arc = Math.sin(Math.PI * u), early = Math.sin(Math.PI * Math.min(1, u * 1.6));
      p.lift(0, F.hop * arc, 0);
      if (dog) { p.turn('neck', -F.whip * early, 0, k.side * F.twist * .5 * arc); p.turn('spine', 0, 0, k.side * F.twist * .4 * arc); p.turn('tail', -.5 * arc, 0, 0); }
      else {
        p.turn('chest', 0, k.side * F.twist * arc, 0); p.turn('torso', 0, k.side * F.twist * .5 * arc, 0);
        p.turn('head', -F.whip * early, 0, 0);
        p.turn('arm0', -F.flail * arc, 0, -F.spread * arc); p.turn('arm1', -F.flail * arc, 0, F.spread * arc);
        p.turn('arm0b', -.5 * arc, 0, 0); p.turn('arm1b', -.5 * arc, 0, 0);
      }
    } else if (landT >= 0) {
      const e = Math.exp(-F.bounceD * landT), b = Math.abs(Math.sin(F.bounceW * landT)) * e, fe = Math.exp(-F.flopD * landT), fs = Math.sin(F.flopW * landT) * fe, out = 1 - ease01((landT - F.time * .7) / (F.time * .3));
      p.lift(0, F.bounce * b * out, 0);
      if (dog) { p.turn('neck', F.nod * fs * out, 0, 0); p.turn('leg0b', F.heels * .5 * b * out, 0, 0); p.turn('leg2b', F.heels * .5 * b * out, 0, 0); p.turn('tailb', .6 * fs * out, 0, 0); }
      else {
        p.turn('head', F.nod * fs * out, 0, 0);
        p.turn('arm0', -F.flop * fs * out, 0, -F.flop * .4 * Math.abs(fs) * out); p.turn('arm1', F.flop * .8 * fs * out, 0, F.flop * .4 * Math.abs(fs) * out);
        p.turn('leg0b', F.heels * b * out, 0, 0); p.turn('leg1b', F.heels * .75 * Math.abs(Math.sin(F.bounceW * landT + .9)) * e * out, 0, 0);
      }
    }
    return p;
  }

  // ---- THREE glue (task 188's side) ----
  const bytes = b64 => { const s = atob(b64), a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a; };
  // This rig's weights onto task 182's geometry for the same character (PortChars3D.buildModel(...).geo). Returns false if it does not fit.
  function skin(THREE, geo, name) {
    const rig = RIGS[name];
    if (!rig || !rig.skin || !rig.skin.ji || geo.attributes.position.count !== rig.vertices) return false;
    const ji = bytes(rig.skin.ji), jw8 = bytes(rig.skin.jw), jw = new Float32Array(jw8.length);
    for (let i = 0; i < jw8.length; i++) jw[i] = jw8[i] / 255;
    if (rig.skin.dup) {   // where an arm lay fused to the body, rig.py split the skin: a few vertices are copied so each side keeps a patch
      const dup = new Uint16Array(bytes(rig.skin.dup).buffer), n = rig.vertices, m = n + dup.length;
      // Santa's sleeves (rig.py cut_sleeves) add patch vertices that are not plain copies: each takes vertex dupuv[i]'s texel
      // (so a patch is flat colour, not the texture smeared across it), and has a place and a normal of its own (float32 x 3)
      const S = rig.skin, dupuv = S.dupuv ? new Uint16Array(bytes(S.dupuv).buffer) : dup;
      const own = {position: S.duppos && new Float32Array(bytes(S.duppos).buffer), normal: S.dupnrm && new Float32Array(bytes(S.dupnrm).buffer)};
      for (const key of Object.keys(geo.attributes)) {
        const a = geo.attributes[key], size = a.itemSize, arr = new a.array.constructor(m * size), from = key === 'uv' ? dupuv : dup;
        arr.set(a.array.subarray(0, n * size));
        if (own[key]) arr.set(own[key], n * size);
        else for (let i = 0; i < dup.length; i++) for (let k = 0; k < size; k++) arr[(n + i) * size + k] = a.array[from[i] * size + k];
        geo.setAttribute(key, new THREE.BufferAttribute(arr, size, a.normalized));
      }
    }
    if (rig.skin.idx) geo.setIndex(new THREE.BufferAttribute(new Uint16Array(bytes(rig.skin.idx).buffer), 1));   // and dropped loose scraps
    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(Uint16Array.from(ji), 4));
    geo.setAttribute('skinWeight', new THREE.BufferAttribute(jw, 4));
    return true;
  }
  // The rig's bones under `holder`, at their bind positions: {bones, byName, skeleton, skinned(geo, material, name)}.
  // extra (playtest 8, optional): bones of the caller's own, after the rig's (so the rig's keep their numbers and the
  // player never touches them): [{name, parent: a rig bone's name (or an earlier extra's), at: [x, y, z] in the mesh's own
  // space at bind}]. chars3d.js hangs a coat's tails, a dog's ears and a slung pouch on these and sways them itself.
  function bones(THREE, name, holder, extra) {
    const rig = RIGS[name];
    if (!rig) return null;
    const list = rig.bones.map(b => { const bone = new THREE.Bone(); bone.name = b.name; bone.position.fromArray(b.pos); return bone; });
    rig.bones.forEach((b, i) => { if (b.parent >= 0) list[b.parent].add(list[i]); else holder.add(list[i]); });
    if (extra && extra.length) {
      const rc = compileRig(rig), at = {};
      rig.bones.forEach((b, i) => { at[b.name] = [rc.joint[i * 3], rc.joint[i * 3 + 1], rc.joint[i * 3 + 2]]; });
      for (const e of extra) {
        const pi = list.findIndex(b => b.name === e.parent), parent = pi >= 0 ? list[pi] : list[0], from = at[parent.name] || [0, 0, 0];
        const bone = new THREE.Bone(); bone.name = e.name; bone.position.set(e.at[0] - from[0], e.at[1] - from[1], e.at[2] - from[2]);
        parent.add(bone); list.push(bone); at[e.name] = e.at.slice();
      }
    }
    holder.updateMatrixWorld(true);
    const skeleton = new THREE.Skeleton(list), bind = holder.matrixWorld.clone();
    const skinned = (geo, mat, nm) => { const s = new THREE.SkinnedMesh(geo, mat); s.name = nm || name; s.frustumCulled = false; holder.add(s); s.bind(skeleton, bind); return s; };
    return {bones: list, byName: Object.fromEntries(list.map(b => [b.name, b])), skeleton, skinned};
  }
  // Script tags for every character's rig and clips (task 182's manifest, or a list of names).
  function load(names, base) {
    if (typeof document === 'undefined') return Promise.resolve({loaded: Object.keys(RIGS), failed: []});
    // The comparison mesh has no rig or clips (also excluded by build_release.py).
    names = names || Object.keys((root.CHARS3D_PACK && root.CHARS3D_PACK.characters) || {}).filter(n => n !== 'yachtmaster_frame');
    base = base || (root.WE_ASSET_BASE || '') + 'assets/chars3d/';
    const failed = [];
    return Promise.all(names.flatMap(n => ['rig.js', 'clips.js'].map(f => new Promise(res => {
      const tag = document.createElement('script'); tag.src = base + n + '/' + f; tag.async = false;
      tag.onload = res; tag.onerror = () => { failed.push(n + '/' + f); res(); };
      document.head.appendChild(tag);
    })))).then(() => ({loaded: names.filter(n => RIGS[n] && CLIPS[n]), failed}));
  }

  // ---- self-test: every character has a rig, every state a clip, every clip's events fire, nothing sinks ----
  function selftest(required) {
    const out = {ok: true, characters: {}, errors: []};
    const fail = msg => { out.ok = false; out.errors.push(msg); };
    const names = Object.keys(CLIPS);
    for (const need of required || []) if (!RIGS[need] || !CLIPS[need]) fail(`${need}: ${RIGS[need] ? 'no clips' : 'no rig'}`);
    for (const name of names) {
      const rig = RIGS[name], pack = CLIPS[name];
      if (!rig) { fail(`${name}: clips but no rig`); continue; }
      const p = create(name), rep = out.characters[name] = {bones: rig.bones.length, states: 0, clips: Object.keys(pack.clips).length, events: 0};
      const names_ = new Set(rig.bones.map(b => b.name));
      for (const [id, clip] of Object.entries(pack.clips)) {
        for (const k of clip.keys) for (const b of Object.keys(k.pose || {})) if (!names_.has(b)) fail(`${name}/${id}: pose names a bone the rig has not got: ${b}`);
        for (const f of (clip.luke && clip.luke.at) || []) if (!clip.keys.some(k => k.f === f)) fail(`${name}/${id}: no key on Luke's frame ${f}`);
        for (const [m, f] of Object.entries(clip.marks || {})) if (!(clip.events || []).some(e => e.name === m && e.f === f)) fail(`${name}/${id}: mark ${m} has no event on frame ${f}`);
      }
      for (const state of Object.keys(pack.states)) {
        const s = stateOf(pack, state);
        if (!s) { fail(`${name}: state ${state} has no clip`); continue; }
        rep.states++;
        const clip = pack.clips[s.clip], want = (clip.events || []).map(e => e.name), got = [];
        const q = create(name); q.on('*', e => { if (e.name !== 'end' && e.state === state) got.push(e.name); });
        q.play(state, {then: null});
        const steps = Math.ceil(clip.frames / (clip.fps || 24) * 60) + 2;
        for (let i = 0; i < steps; i++) {
          q.update(1 / 60);
          for (let k = 0; k < q.q.length; k++) if (!Number.isFinite(q.q[k])) { fail(`${name}/${state}: a broken rotation at frame ${q.frame.toFixed(1)}`); i = steps; break; }
        }
        for (const w of want) if (!got.includes(w)) fail(`${name}/${state}: event ${w} did not fire`);
        rep.events += want.length;
        if (!clip.loop && !q.done) fail(`${name}/${state}: a one-shot that never ended`);
        // the same clip on a gameplay clock: its marks fire once each, in order
        if (Object.keys(clip.marks || {}).length) {
          const d = create(name), seen = []; d.on('*', e => { if (e.name !== 'end') seen.push(e.name); });
          for (let i = 0; i <= 40; i++) { d.drive(state, i / 40, Object.fromEntries(Object.keys(clip.marks).map(m => [m, .7]))); d.update(1 / 60); }
          for (const m of Object.keys(clip.marks)) if (seen.filter(x => x === m).length !== 1) fail(`${name}/${state}: on a clock, ${m} fired ${seen.filter(x => x === m).length} times`);
        }
      }
      // grounded: over every clip the lowest contact sits on the deck (clips that leave it on purpose say ground: 'none')
      for (const [id, clip] of Object.entries(pack.clips)) {
        if ((clip.ground || 'feet') === 'none') continue;
        for (let f = 0; f < clip.frames; f++) {
          const o = p.poseAt(id, f), rc = rig._c, w = {m: new Float32Array(rc.n * 9), t: new Float32Array(rc.n * 3)};
          fk(rc, o.q, o.scl, [o.pos[0] - rc.pos[0], o.pos[1] - rc.pos[1], o.pos[2] - rc.pos[2]], w);
          const low = lowest(rc, w, clip.ground || 'feet') - (clip.keys[0].root || [0, 0, 0])[1] * 0;
          if (Math.abs(low) > .02 * rig.height + Math.abs(sampleRootY(clip, f)) * rig.height) { fail(`${name}/${id}: frame ${f} is ${low.toFixed(3)} off the deck`); break; }
        }
      }
    }
    if (!names.length) fail('no clips loaded');
    return out;
  }
  function sampleRootY(clip, f) { let y = 0; for (const k of clip.keys) y = Math.max(y, Math.abs((k.root || [0, 0, 0])[1])); return y; }

  // Playtest 7 (Jamie & Luke: "we need some 3D models for the demons. They have to form"): the sun deck's demon rig
  // (chars3d.js builds it out of jointed parts, no skin) is posed procedurally, here, from the same game state the
  // sprites read. Plain numbers in, plain numbers out (radians; bob / sway in the rig's own height units), so it runs
  // in node like everything else here. s: {t clock, phase gait (radians, by distance), walk 0..1, windup 0..1 (the
  // tell), strike 0..1 (the blow), flinch 0..1, stagger 0..1, dead 0..1 (the fall), form 0..1 (tearing out of the man;
  // 1 = done), side +1 / -1 (which side the last hit came from)}.
  const DEMON = {gait: {thigh: .62, knee: .55, hock: .45, arm: .5, elbow: .35, bob: .028, sway: .07, twist: .14},
    breathe: 2.3, hunch: .38};
  function demonPose(s) {
    const t = s.t || 0, ph = s.phase || 0, w = s.walk || 0, wu = s.windup || 0, st = s.strike || 0, fl = s.flinch || 0;
    const sg = s.stagger || 0, dead = s.dead || 0, form = s.form == null ? 1 : s.form, G = DEMON.gait, side = s.side || 1;
    const sin = Math.sin(ph), cos = Math.cos(ph), breath = Math.sin(t * DEMON.breathe);
    const o = {bob: Math.abs(sin) * G.bob * w + breath * .004, sway: sin * G.sway * w * .3, roll: sin * .05 * w,
      hunch: DEMON.hunch + .05 * breath + .25 * sg + .35 * st - .3 * wu + .22 * fl, twist: sin * G.twist * w + side * .25 * fl,
      head: -.3 + .08 * Math.sin(t * 1.7) - .45 * wu + .25 * st + .3 * fl, headTurn: .12 * Math.sin(t * .9) * (1 - w), jaw: .12 + .1 * Math.max(0, breath) + .55 * wu + .3 * st,
      chest: 1 + .035 * breath, legs: [], arms: [], tail: [Math.sin(t * 2.1) * .3 + sin * .2 * w, Math.sin(t * 2.1 - .8) * .35]};
    for (const k of [0, 1]) {   // 0 left, 1 right; the legs and arms swing opposite
      const p = k ? -1 : 1, leg = sin * p;
      o.legs.push({thigh: -leg * G.thigh * w - .1 * sg, knee: .35 + Math.max(0, cos * p) * G.knee * w + .2 * sg, hock: -.55 - Math.max(0, -cos * p) * G.hock * w, splay: p * .06});
      // the arms: hang and swing; up and back through the tell; slammed down and forward in the blow; thrown up when hit
      const raise = -2.3 * wu * (1 - st) + 1.1 * st - .5 * fl;
      o.arms.push({swing: leg * G.arm * w + raise + .15 * Math.sin(t * 1.3 + k), spread: p * (.28 + .35 * wu + .2 * fl), elbow: -.45 - G.elbow * Math.max(0, leg) * w - .5 * wu + .35 * st, claw: .3 + .6 * wu - .4 * st});
    }
    if (form < 1) {   // tearing out of the man: arched back, arms flung wide, head thrown back, shuddering
      const k = 1 - form, shud = Math.sin(t * 47) * .08 * k;
      o.hunch -= .7 * k; o.head -= .6 * k; o.jaw += .5 * k; o.twist += shud;
      for (const a of o.arms) { a.swing -= 1.4 * k; a.spread *= 1 + 1.6 * k; }
    }
    if (dead > 0) {   // he pitches forward onto his face and is still
      const k = Math.min(1, dead);
      o.fall = k * k * 1.45; o.bob -= k * .02; o.head += .4 * k; o.jaw += .4 * k;
      for (const a of o.arms) { a.swing = a.swing * (1 - k) - 1.2 * k; a.elbow *= 1 - k; }
      for (const l of o.legs) { l.thigh = l.thigh * (1 - k) - .6 * k; l.knee *= 1 - k * .5; }
    } else o.fall = 0;
    return o;
  }

  const api = {create, driveSanta, playSanta, driveGuard, guardClip, punchGuard, spring, sway, holdKind, fillSack, skin, bones, load, selftest, sample, compileClip, compileRig, fk, lowest, EASE, SETTINGS, rigs: RIGS, clips: CLIPS,
    demonPose, DEMON, names: () => Object.keys(CLIPS).filter(n => RIGS[n])};
  root.PortAnim3D = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
}(typeof window !== 'undefined' ? window : globalThis));
