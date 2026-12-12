// The guards' guns in the 3D port (task 178, "lit too long"). stealth.js decides who aims and when
// he fires (exposure, ALERT, cover: its tunables are at its top); this flies the rounds and shows
// the tell. Rounds are real: stopped by walls, crates and cover like the Yachtmaster's harpoons
// (boss.js's fly, same sight test), and they hit Santa only if he's within BULLET.radius.
// Placeholder look on purpose: a red glint and aim line, a muzzle flash, a tracer. Task 180 draws
// the mercenary's aim / fire frames off the window events instead ('santa:aimed_at',
// 'guard:aim_broken', 'guard:fire', 'santa:hit'; Stealth.shooter and g.gun say who and what now).
window.PortGuns = (function () {
  'use strict';
  const LOOK = {height: 1.25, tracer: .55, flash: .09, flashSize: 1.1, glint: [.75, 1.6], line: [.3, .8]};
  // Doom Room bursts and tells (guard:burst, g.fpAim / g.fpDuck). duckDrop: how far a crouch lowers the muzzle.
  const FPS = {glints: 4, glint: [.35, 1.15], line: [.08, .38], fade: 8, muzzle: .45, glintAt: .48, duckDrop: .35,
    tracer: .72, thick: .07, glow: .34, radius: .34, range: 20};

  const VOCALS = {
    // Seconds, pitch contour (multipliers), vowel resonances (Hz), and per-guard cooldown.
    alert:  {time: .35, pitch: [1.04, 1.35, .77], formants: [710, 1340], gap: 4.2},
    attack: {time: .19, pitch: [1.06, 1.11, .65], formants: [385, 995], gap: 2.5},
    hit:    {time: .27, pitch: [1.48, 1.18, .62], formants: [565, 1510], gap: 1.0},
    death:  {time: .67, pitch: [1.35, 1.6, .42], formants: [660, 1170], gap: 0},
    duck:     {time: .20, pitch: [1.18, .92, .68], formants: [460, 1080], gap: 1.5},
    flank:    {time: .28, pitch: [1.05, 1.28, .85], formants: [620, 1280], gap: 2.2},
    man_down: {time: .42, pitch: [1.22, 1.38, .66], formants: [690, 1320], gap: 3.5},
  };
  const RADIO_CALLS = new Set(['alert', 'flank', 'man_down']);   // these open with a squelch click

  // Five mercenary vocal archetypes so Doom Room squadmates sound varied and gritty.
  const MERC_VOICES = [
    {pitch: 88,  formant: [.90, .96],  rasp: .54, grit: 1.9,  sub: .36, rate: 1.04},
    {pitch: 112, formant: [1.05, 1.08], rasp: .38, grit: 1.35, sub: .18, rate: .95},
    {pitch: 100, formant: [.97, 1.15], rasp: .48, grit: 1.65, sub: .26, rate: 1.00},
    {pitch: 132, formant: [1.12, 1.20], rasp: .42, grit: 1.25, sub: .12, rate: .90},
    {pitch: 78,  formant: [.83, .88],  rasp: .64, grit: 2.3,  sub: .44, rate: 1.10},
  ];
  const BARK_POOL = {
    alert:  ['merc_bark_01', 'merc_bark_02', 'merc_bark_03'],
    attack: ['merc_bark_04', 'merc_bark_05', 'merc_bark_06'],
    duck:   ['merc_bark_09', 'merc_bark_10'],
    flank:  ['merc_bark_11', 'merc_bark_12'],
    hit:    ['merc_bark_07', 'merc_bark_13'],
    death:  ['merc_bark_08'],
    man_down: ['merc_bark_14'],
  };
  const RECORDED_BARK_CLIPS = new Set(Array.from({length: 14}, (_, i) => 'merc_bark_' + String(i + 1).padStart(2, '0')));
  const MULTI_BARK_TAKES = new Set(['merc_bark_01', 'merc_bark_02', 'merc_bark_03', 'merc_bark_04', 'merc_bark_05', 'merc_bark_06']);
  const DEMON_CLIPS = {
    alert: ['demon_roar_01', 'demon_roar_02', 'demon_roar_03'],
    attack: ['demon_roar_01', 'demon_roar_02', 'demon_roar_03'],
    hit: ['demon_hit_01', 'demon_hit_02'],
    death: ['demon_death_01', 'demon_death_02'],
  };
  const DOCK_MGR_TAUNTS = Array.from({length: 8}, (_, i) => 'dock_mgr_taunt_' + String(i + 1).padStart(2, '0'));
  const isDockMgr = g => !!(g.boss || (g.id && g.id.startsWith('doom_dock_manager')));
  const isDemon = g => isDockMgr(g) || (!g.armor && !!(g.fpAnim || g.sealDamage || g.tier >= 3));

  function voiceProfile(g) {
    const key = String(g.id ?? `${Math.round((g.home?.x ?? g.x ?? 0) * 10)}_${Math.round((g.home?.y ?? g.y ?? 0) * 10)}`);
    let h = 2166136261;
    for (let i = 0; i < key.length; i++) {
      h ^= key.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return {index: (h >>> 0) % MERC_VOICES.length, ...MERC_VOICES[(h >>> 0) % MERC_VOICES.length]};
  }

  function enemyVoices(player, sfx, getMode) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    const states = new WeakMap();
    const gritCurves = new Map();
    const failedBarks = new Set();
    let context, output, breath, nextVoice = 0, nextReaction = 0, nextDeath = 0, nextManDown = 0, nextGrowl = 0, inCombat = false;
    const audible = () => !document.hidden && !sfx.isMuted?.() && !sfx.hushed;
    function gritCurve(drive) {
      let c = gritCurves.get(drive);
      if (c) return c;
      c = new Float32Array(257);
      const norm = Math.tanh(drive) || 1;
      for (let i = 0; i < 257; i++) c[i] = Math.tanh(((i / 128) - 1) * drive) / norm;
      gritCurves.set(drive, c);
      return c;
    }
    function unlock() {
      if (!AudioCtx || !audible()) return;
      try {
        // WE's existing SFX mixer keeps its context private.
        if (!context) {
          context = new AudioCtx();
          output = context.createGain();
          output.connect(context.destination);
          breath = context.createBuffer(1, context.sampleRate, context.sampleRate);
          const data = breath.getChannelData(0);
          let n = 0;
          for (let i = 0; i < data.length; i++) {
            n = .55 * n + .45 * (2 * Math.random() - 1);
            data[i] = n;
          }
        }
        if (context.state === 'suspended') context.resume().catch(() => {});
      } catch (e) { /* Voice playback is optional on devices without Web Audio. */ }
    }
    window.addEventListener('pointerdown', unlock, {passive: true});
    window.addEventListener('keydown', unlock);
    // The pad can advance the game without a keyboard/pointer listener.
    window.addEventListener('gamepadconnected', unlock);

    function memory(g) {
      if (!states.has(g)) states.set(g, {present: false, chasing: false, windingUp: false, next: {}});
      return states.get(g);
    }
    function synthVoice(g, kind, distance, panVal, demon, prof) {
      if (!context && (navigator.userActivation?.hasBeenActive || sfx.audioCtx?.()?.state === 'running')) unlock();
      if (context?.state !== 'running') return;
      const t0 = context.currentTime, cue = VOCALS[kind];
      const base = (demon ? (g.tier >= 3 || g.boss ? 62 : 70) : prof.pitch * (g.armor || g.armored ? .9 : 1)) * (.94 + Math.random() * .12);
      const syllables = kind === 'alert'
        ? [{dur: .14, p: [1.02, 1.28, .92], f: [1.06, .95], g: .86}, {gap: .035, dur: .21, p: [1.14, 1.42, .74], f: [.95, 1.08], g: 1}]
        : kind === 'attack'
          ? [{dur: .09, p: [1.08, 1.22, .88], f: [1.08, 1], g: .9}, {gap: .028, dur: .12, p: [1.02, 1.12, .64], f: [.92, .94], g: 1}]
          : [{dur: cue.time, p: demon && kind === 'death' ? [1.45, 2.85, .57] : cue.pitch, f: [1, 1], g: 1}];

      const envelope = context.createGain();
      const volume = (demon ? .60 : .52) / (1 + distance * .14);
      envelope.gain.value = volume;
      const shaper = context.createWaveShaper();
      shaper.curve = gritCurve(demon ? 2.4 : prof.grit);
      const pan = context.createStereoPanner?.();
      if (pan) {
        pan.pan.value = Math.max(-.85, Math.min(.85, panVal));
        shaper.connect(envelope).connect(pan).connect(output);
      } else {
        shaper.connect(envelope).connect(output);
      }

      const nodes = [shaper, envelope, pan];
      let cursor = t0, lastPulse = null;
      if (!demon && RADIO_CALLS.has(kind)) {   // the squad radio keying up: 25 ms of band noise, then the shout
        const click = context.createBufferSource(), band = context.createBiquadFilter(), level = context.createGain();
        click.buffer = breath;
        band.type = 'bandpass'; band.frequency.value = 2200; band.Q.value = 1.8;
        level.gain.setValueAtTime(.9, t0);
        level.gain.exponentialRampToValueAtTime(.001, t0 + .025);
        click.connect(band).connect(level).connect(envelope);   // past the shaper, so it stays crisp
        click.start(t0, Math.random() * .5); click.stop(t0 + .025);
        nodes.push(click, band, level);
        cursor += .03;
      }
      for (const syl of syllables) {
        if (syl.gap) cursor += syl.gap;
        const duration = syl.dur * (demon ? 1.15 : prof.rate) * (.92 + Math.random() * .16);
        const sylEnv = context.createGain(), source = context.createGain(), voiceMix = context.createGain();
        const peak = Math.max(.05, syl.g);
        sylEnv.gain.setValueAtTime(.001, cursor);
        sylEnv.gain.exponentialRampToValueAtTime(peak, cursor + .022);
        sylEnv.gain.exponentialRampToValueAtTime(peak * .54, cursor + duration * .62);
        sylEnv.gain.exponentialRampToValueAtTime(.001, cursor + duration);
        source.gain.value = .62;
        voiceMix.connect(sylEnv).connect(shaper);

        // A buzzy glottal pulse with sub-throat weight and breath rasp through two moving formants.
        const pulse = context.createOscillator();
        pulse.type = 'sawtooth';
        pulse.frequency.setValueAtTime(base * syl.p[0], cursor);
        pulse.frequency.exponentialRampToValueAtTime(base * syl.p[1], cursor + duration * .24);
        pulse.frequency.exponentialRampToValueAtTime(base * syl.p[2], cursor + duration);
        pulse.connect(source);

        const sub = context.createOscillator(), subG = context.createGain();
        sub.type = 'triangle';
        sub.frequency.setValueAtTime(base * .5 * syl.p[0], cursor);
        sub.frequency.exponentialRampToValueAtTime(base * .5 * syl.p[2], cursor + duration);
        subG.gain.value = demon ? .4 : prof.sub;
        sub.connect(subG).connect(source);

        const rasp = context.createBufferSource(), air = context.createGain();
        rasp.buffer = breath;
        air.gain.setValueAtTime(demon ? .56 : prof.rasp, cursor);
        air.gain.exponentialRampToValueAtTime((demon ? .24 : prof.rasp * .32), cursor + duration * .38);
        rasp.connect(air).connect(source);

        const formants = cue.formants.map((hz, i) => {
          const filter = context.createBiquadFilter(), level = context.createGain();
          filter.type = 'bandpass'; filter.Q.value = i ? 3.4 : 2.1;
          const frequency = hz * (demon ? .76 : prof.formant[i]) * syl.f[i];
          filter.frequency.setValueAtTime(frequency * 1.12, cursor);
          filter.frequency.exponentialRampToValueAtTime(frequency * .8, cursor + duration);
          level.gain.value = i ? .62 : 1;
          source.connect(filter).connect(level).connect(voiceMix);
          return [filter, level];
        });

        pulse.start(cursor); sub.start(cursor); rasp.start(cursor, Math.random() * .15);
        pulse.stop(cursor + duration); sub.stop(cursor + duration); rasp.stop(cursor + duration);
        nodes.push(pulse, sub, subG, rasp, air, source, voiceMix, sylEnv, ...formants.flat());
        lastPulse = pulse;
        cursor += duration;
      }
      if (lastPulse) {
        lastPulse.onended = () => {
          for (const node of nodes) node?.disconnect();
        };
      }
    }
    function playVoClip(pool, distance, prof, onFallback) {
      if (typeof window.Audio !== 'function') return false;
      const avail = (pool || []).filter(c => !failedBarks.has(c));
      if (!avail.length) return false;
      const clip = avail[(prof.index + Math.floor(Math.random() * avail.length)) % avail.length];
      const take = MULTI_BARK_TAKES.has(clip) && Math.random() < .5 ? 'b' : 'a';
      const base = (window.WE_ASSET_BASE || '') + 'assets/audio/vo/';
      let fallenBack = false;
      const fallback = () => {
        if (fallenBack) return;
        fallenBack = true;
        failedBarks.add(clip);
        onFallback();
      };
      try {
        const el = new window.Audio(`${base}${clip}_${take}.mp3`);
        el.volume = Math.max(.08, Math.min(.9, .78 / (1 + distance * .12)));
        el.muted = !!sfx.isMuted?.();
        el.addEventListener('error', fallback, {once: true});
        const p = el.play();
        if (p && p.catch) p.catch(err => { if (err?.name !== 'NotAllowedError') fallback(); });
        return true;
      } catch (e) {
        fallback();
        return false;
      }
    }
    function voice(g, kind) {
      if (!g || g.dormant || g.offstage || g.bagged || getMode() !== 'finale' || !audible()) return;
      const cue = VOCALS[kind];
      if (!cue) return;
      const dx = g.x - player.x, dz = g.y - player.y, distance = Math.hypot(dx, dz);
      if (distance > 18) return;
      const nowS = performance.now() * .001, state = memory(g);
      // man_down has its own gate: it comes right on top of a death cry, which would otherwise swallow it
      const gate = kind === 'death' ? nextDeath : kind === 'hit' ? nextReaction : kind === 'man_down' ? nextManDown : nextVoice;
      if (nowS < (state.next[kind] ?? 0) || nowS < gate) return;
      state.next[kind] = nowS + cue.gap;
      nextVoice = nowS + (kind === 'alert' ? .51 : .29);
      if (kind === 'hit' || kind === 'death') nextReaction = nowS + .19;
      if (kind === 'death') nextDeath = nowS + .25;
      if (kind === 'man_down') nextManDown = nowS + 1.2;

      const panVal = .7 * (Math.cos(player.angle) * dz - Math.sin(player.angle) * dx) / Math.max(1, distance);
      const dockMgr = isDockMgr(g), demon = isDemon(g), prof = voiceProfile(g);
      const fallback = () => {
        if (demon && sfx.demonVoice) sfx.demonVoice(kind === 'alert' ? 'growl' : kind, {full: g.tier === 3 || dockMgr, distance, pan: panVal});
        synthVoice(g, kind, distance, panVal, demon, prof);
      };
      const pool = dockMgr
        ? (kind === 'hit' ? DEMON_CLIPS.hit : kind === 'death' ? DEMON_CLIPS.death : DOCK_MGR_TAUNTS)
        : demon
          ? (DEMON_CLIPS[kind] || DEMON_CLIPS.alert)
          : (BARK_POOL[kind] || []).filter(c => RECORDED_BARK_CLIPS.has(c));
      if (playVoClip(pool, distance, prof, fallback)) return;
      fallback();
    }

    window.addEventListener('guard:injured', e => voice(e.detail?.guard, 'hit'));
    window.addEventListener('guard:down', e => voice(e.detail?.guard, 'death'));
    function update(paused) {
      if (output) output.gain.value = audible() ? 1 : 0;
      if (getMode() !== 'finale') { inCombat = false; return; }
      if (paused) return;
      const nowS = performance.now() * .001;
      const demons = [], doomMercs = [];
      for (const g of Stealth.guards) {
        if (g.type === 'dog') continue;
        const state = memory(g), present = !(g.dormant || g.offstage || g.bagged || Stealth.isDown(g));
        const chasing = present && (g.state === 'alert' || g.state === 'chase' || (!!g.fpTactic && !!g.seesSanta));
        const windingUp = present && g.windup > 0;
        const entering = present && (!state.present || !inCombat) && (chasing || g.boss || g.id?.startsWith('doom_'));
        if (windingUp && !state.windingUp) voice(g, 'attack');
        else if (entering || (chasing && !state.chasing)) voice(g, 'alert');
        if (present && !g.armor && (g.boss || g.fpAnim || g.sealDamage || g.tier >= 3)) demons.push(g);
        else if (chasing && g.id?.startsWith('doom_') && !g.boss) doomMercs.push(g);
        Object.assign(state, {present, chasing, windingUp});
      }
      if (demons.length && nowS >= nextGrowl && audible()) {
        nextGrowl = nowS + 2.6 + Math.random() * 1.4;
        const pick = demons[Math.floor(Math.random() * demons.length)];
        voice(pick, 'alert');
      } else if (doomMercs.length && nowS >= nextGrowl && audible()) {
        nextGrowl = nowS + 1.9 + Math.random() * 1.3;
        const pick = doomMercs[Math.floor(Math.random() * doomMercs.length)];
        voice(pick, 'alert');
      }
      inCombat = true;
    }
    return {voice, update};
  }

  function create(THREE, scene, opts) {
    const {player, world, world3d, sfx, getMode} = opts;
    const voices = enemyVoices(player, sfx, getMode);
    const root = new THREE.Group(); scene.add(root);
    // a soft round dot for the glint and the flash
    const dot = document.createElement('canvas'); dot.width = dot.height = 64;
    const dc = dot.getContext('2d'), grd = dc.createRadialGradient(32, 32, 0, 32, 32, 32);
    grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(.35, 'rgba(255,255,255,.55)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
    dc.fillStyle = grd; dc.fillRect(0, 0, 64, 64);
    const dotTex = new THREE.CanvasTexture(dot);
    const sprite = color => new THREE.Sprite(new THREE.SpriteMaterial({map: dotTex, color, blending: THREE.AdditiveBlending,
      depthWrite: false, depthTest: false, transparent: true, opacity: 0}));
    const glint = sprite(0xff3020); glint.renderOrder = 6; root.add(glint);
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]),
      new THREE.LineBasicMaterial({color: 0xff3020, transparent: true, opacity: 0, depthWrite: false}));
    line.frustumCulled = false; line.renderOrder = 5; root.add(line);
    // Doom Rooms can have several mercs aiming at once: their own pool, apart from the sneak tell above.
    const fpsTells = Array.from({length: FPS.glints}, () => {
      const s = sprite(0xff2418); s.renderOrder = 6; s.visible = false; root.add(s);
      const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]),
        new THREE.LineBasicMaterial({color: 0xff2418, transparent: true, opacity: 0, depthWrite: false}));
      l.frustumCulled = false; l.renderOrder = 5; l.visible = false; root.add(l);
      return {glint: s, line: l};
    });
    // burst tracers: a long box, and a round glow at its nose so one coming straight at Santa still reads
    const burstGeo = new THREE.BoxGeometry(FPS.tracer, FPS.thick, FPS.thick), burstMats = new Map();
    function burstLook(color) {
      let look = burstMats.get(color);
      if (!look) {
        const glow = {color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true};
        look = {box: new THREE.MeshBasicMaterial({color}), glow: new THREE.SpriteMaterial({map: dotTex, ...glow})};
        burstMats.set(color, look);
      }
      return look;
    }
    let bursts = [];
    const heardAt = new Map();   // sound key -> seconds it last played
    function throttled(key, gap) {
      const t = performance.now() * .001;
      if (t - (heardAt.get(key) ?? -9) < gap) return true;
      heardAt.set(key, t);
      return false;
    }
    const tracerGeo = new THREE.BoxGeometry(LOOK.tracer, .06, .06), tracerMat = new THREE.MeshBasicMaterial({color: 0xffe9a8});
    let bullets = [], flashes = [];
    let hitscanAt = new WeakMap(), lastGuardShotAt = -9;
    const stats = {fired: 0, hits: 0, stopped: 0};

    // stealth.js (world.shoot): one round leaves g's muzzle
    function shoot(g, r) {
      const m = new THREE.Mesh(tracerGeo, tracerMat); m.rotation.y = -r.angle; root.add(m);
      bullets.push({x: r.x, y: r.y, a: r.angle, speed: r.speed, radius: r.radius, damage: r.damage, life: r.range / r.speed, by: g, m});
      const f = sprite(0xffd070); f.position.set(r.x, LOOK.height, r.y); f.scale.setScalar(LOOK.flashSize); f.material.opacity = 1; root.add(f);
      flashes.push({f, t: LOOK.flash});
      stats.fired++;
      (sfx.gunshot || sfx.shot)();
      voices.voice(g, 'attack');
    }

    // stealth.js:attack() (finale / Doom Rooms): visual muzzle flash, cosmetic tracer, gunshot SFX & guard shout
    function onHitscanShot(g) {
      if (!g || g.dormant || g.offstage || g.bagged || Stealth.isDown(g)) return;
      const now = performance.now() * .001;
      if (now - (hitscanAt.get(g) || -9) < 0.08) return;
      hitscanAt.set(g, now);
      const ang = Math.atan2(player.y - g.y, player.x - g.x);
      const mx = g.x + Math.cos(ang) * .45, my = g.y + Math.sin(ang) * .45;
      const f = sprite(0xffd070);
      f.position.set(mx, LOOK.height, my);
      f.scale.setScalar(LOOK.flashSize);
      f.material.opacity = 1;
      root.add(f);
      flashes.push({f, t: LOOK.flash});
      const dist = Math.hypot(player.x - mx, player.y - my);
      const speed = 32, range = Math.max(4, Math.min(18, dist + 2));
      const m = new THREE.Mesh(tracerGeo, tracerMat);
      m.rotation.y = -ang;
      m.position.set(mx, LOOK.height, my);
      root.add(m);
      bullets.push({x: mx, y: my, a: ang, speed, radius: .4, damage: 0, life: range / speed, by: g, m, cosmetic: true});
      stats.fired++;
      (sfx.gunshot || sfx.shot)?.();
      voices.voice(g, 'attack');
    }

    const onGuardShot = e => {
      if (!root.parent) return;
      const g = e.detail?.guard;
      if (g && getMode() === 'finale') {
        lastGuardShotAt = performance.now() * .001;
        onHitscanShot(g);
      }
    };
    window.addEventListener('guard:shot', onGuardShot);

    // A tactical merc's burst (guard:burst): real rounds, aimed where Santa is as each one leaves, so moving dodges them.
    const canFire = g => !(g.dormant || g.offstage || g.bagged || Stealth.isDown(g) || (g.stagger || 0) > 0);
    window.addEventListener('guard:burst', e => {
      if (!root.parent) return;
      const d = e.detail, g = d?.guard;
      if (!g) return;
      bursts.push({guard: g, left: Math.max(1, d.rounds || 2), every: d.interval || .12, t: 0, speed: d.speed || 18,
        spread: d.spread ?? .08, damage: d.damage || 12, color: d.color || 0xffb84d, first: true});
    });

    function fireRound(b) {
      const g = b.guard;
      const ang = Math.atan2(player.y - g.y, player.x - g.x) + (Math.random() - .5) * b.spread;
      const h = LOOK.height - FPS.duckDrop * (g.fpDuck || 0);
      const mx = g.x + Math.cos(ang) * FPS.muzzle, my = g.y + Math.sin(ang) * FPS.muzzle;
      const f = sprite(0xffd070); f.position.set(mx, h, my); f.scale.setScalar(LOOK.flashSize); f.material.opacity = 1; root.add(f);
      flashes.push({f, t: LOOK.flash});
      // a muzzle poked into a wall or a crate: the round stops there, it doesn't start on the far side
      if (world3d.sightDistance(g.x, g.y, ang, FPS.muzzle, h) < FPS.muzzle - .001) stats.stopped++;
      else {
        const look = burstLook(b.color);
        const m = new THREE.Mesh(burstGeo, look.box); m.rotation.y = -ang; m.position.set(mx, h, my);
        const glow = new THREE.Sprite(look.glow); glow.position.set(FPS.tracer / 2, 0, 0); glow.scale.setScalar(FPS.glow); m.add(glow);
        root.add(m);
        bullets.push({x: mx, y: my, h, a: ang, speed: b.speed, radius: FPS.radius, damage: b.damage, range: FPS.range,
          life: FPS.range / b.speed, by: g, m, cosmetic: false, swept: true});
      }
      stats.fired++;
      (sfx.gunshot || sfx.shot)?.();
      if (b.first) { b.first = false; voices.voice(g, 'attack'); }
    }

    function tickBursts(simDt) {
      for (const b of bursts) {
        if (getMode() !== 'finale' || !canFire(b.guard)) { b.left = 0; continue; }
        b.t -= simDt;
        if (b.t > 0) continue;
        fireRound(b);
        b.left--;
        b.t += b.every;
      }
      bursts = bursts.filter(b => b.left > 0);
    }

    // Hit confirms and squad tells (the contract's events). A cooldown per kind: a shotgun's pellets are one sound.
    window.addEventListener('fps:impact', e => {
      if (!root.parent) return;
      const d = e.detail;
      const cueName = {hit: 'fpsHit', crit: 'fpsCrit', armor: 'fpsArmor', kill: 'fpsKill'}[d?.kind];
      if (!cueName || throttled(cueName, .045)) return;
      sfx[cueName]?.(d.kind === 'hit' ? d.power : undefined);
    });
    window.addEventListener('guard:telegraph', e => {
      if (!root.parent) return;
      const d = e.detail;
      if (!d) return;
      if (d.kind === 'aim') { if (!throttled('aim', .25)) sfx.fpsTelegraph?.(); }
      else if (d.kind === 'duck' || d.kind === 'flank') { if (!throttled('duck', .22)) sfx.fpsDuck?.(); }
      voices.voice(d.guard, d.kind === 'aim' ? 'alert' : d.kind);   // kinds with no vocal (reload) are ignored there
    });
    window.addEventListener('doom:clear', () => {
      if (!root.parent) return;
      reset();
      if (!sfx.isMuted?.()) sfx.fpsRoomClear?.();
    });

    // Up to four mercs winding up: a glint at each muzzle that swells with g.fpAim, and a thin line to Santa's chest.
    function showFpsTells(dt) {
      const finale = getMode() === 'finale';
      const aiming = finale ? Stealth.guards.filter(g => !Stealth.isDown(g) && !g.offstage && !g.dormant && g.fpAim > 0)
        .sort((a, b) => b.fpAim - a.fpAim) : [];
      fpsTells.forEach((tell, i) => {
        const g = aiming[i], s = tell.glint, l = tell.line;
        if (g) {
          const k = Math.min(1, g.fpAim), ang = Math.atan2(player.y - g.y, player.x - g.x);
          const mx = g.x + Math.cos(ang) * FPS.glintAt, my = g.y + Math.sin(ang) * FPS.glintAt;
          const h = LOOK.height - FPS.duckDrop * (g.fpDuck || 0);
          s.position.set(mx, h, my);
          s.scale.setScalar(FPS.glint[0] + (FPS.glint[1] - FPS.glint[0]) * k);
          s.material.opacity = .5 + .5 * k;
          const p = l.geometry.attributes.position; p.array.set([mx, h, my, player.x, 1, player.y]); p.needsUpdate = true;
          l.material.opacity = FPS.line[0] + (FPS.line[1] - FPS.line[0]) * k;
        } else {
          const keep = finale ? Math.max(0, 1 - dt * FPS.fade) : 0;
          for (const m of [s.material, l.material]) m.opacity = m.opacity * keep > .02 ? m.opacity * keep : 0;
        }
        s.visible = s.material.opacity > 0; l.visible = l.material.opacity > 0;
      });
    }

    function findFallbackShooter() {
      let best = null, bestD = Infinity, fallback = null, fallbackD = Infinity;
      for (const g of Stealth.guards) {
        if (g.dormant || g.offstage || g.bagged || Stealth.isDown(g) || g.boss || g.unarmed) continue;
        const ranged = g.attack ? !g.attack.melee : (g.type === 'guard' || g.type === 'officer');
        if (!ranged || g.state !== 'chase') continue;
        const d = Math.hypot(g.x - player.x, g.y - player.y);
        const range = (g.attack?.range ?? (g.type === 'officer' ? 7 : 6)) + .5;
        if (d > range) continue;
        if (g.seesSanta && d < bestD) { bestD = d; best = g; }
        else if (d < fallbackD) { fallbackD = d; fallback = g; }
      }
      return best || fallback;
    }

    function update(dt, simDt, paused) {
      for (const fl of flashes) { fl.t -= dt; fl.f.material.opacity = Math.max(0, fl.t / LOOK.flash); if (fl.t <= 0) { root.remove(fl.f); fl.f.material.dispose(); } }
      flashes = flashes.filter(fl => fl.t > 0);
      // the tell: a red glint at his muzzle that swells as the aim runs out, and a faint line to Santa
      const s = Stealth.shooter, on = !!s && !!s.gun && getMode() === 'sneak';
      if (on) {
        const k = s.gun === 'fire' ? 1 : 1 - Math.max(0, s.gunT) / Math.max(.01, s.aimFor);
        const mx = s.x + Math.cos(s.angle) * .5, my = s.y + Math.sin(s.angle) * .5;
        glint.position.set(mx, LOOK.height, my);
        glint.scale.setScalar(LOOK.glint[0] + (LOOK.glint[1] - LOOK.glint[0]) * k);
        glint.material.opacity = .65 + .35 * k;
        const p = line.geometry.attributes.position; p.array.set([mx, LOOK.height, my, player.x, 1, player.y]); p.needsUpdate = true;
        line.material.opacity = LOOK.line[0] + (LOOK.line[1] - LOOK.line[0]) * k;
      } else { glint.material.opacity = 0; line.material.opacity = 0; }
      showFpsTells(dt);
      if (Stealth.events.includes('aim')) (sfx.aim || sfx.huh)();
      if (!paused && simDt && getMode() === 'finale' && Stealth.events.includes('shot') && (performance.now() * .001 - lastGuardShotAt) >= 0.08) {
        const g = findFallbackShooter();
        if (g) onHitscanShot(g);
      }
      voices.update(paused || !simDt);
      if (paused || !simDt) return;
      tickBursts(simDt);
      // x / y are the map's two axes; h is how high the round flies
      for (const b of bullets) {
        const step = b.speed * simDt, h = b.h ?? LOOK.height;
        const free = world3d.sightDistance(b.x, b.y, b.a, step + .05, h);
        const x0 = b.x, y0 = b.y, moved = Math.min(step, free);
        b.x += Math.cos(b.a) * moved; b.y += Math.sin(b.a) * moved;
        b.life -= simDt;
        // Burst rounds test the whole stretch they flew this frame, so a slow frame can't carry one through him.
        let near = Infinity;
        if (b.swept) {
          const along = Math.max(0, Math.min(moved, (player.x - x0) * Math.cos(b.a) + (player.y - y0) * Math.sin(b.a)));
          near = Math.hypot(player.x - x0 - Math.cos(b.a) * along, player.y - y0 - Math.sin(b.a) * along);
        }
        const struck = near < b.radius;
        if (b.swept && !b.whizzed && !b.cosmetic && !struck && near < 1.35) { b.whizzed = true; sfx.whiz?.(); }
        if (!struck && (free < step || b.life <= 0)) { b.dead = true; if (!b.cosmetic) stats.stopped++; }
        else if (struck || Math.hypot(player.x - b.x, player.y - b.y) < b.radius) {
          b.dead = true;
          if (!b.cosmetic) {
            stats.hits++;
            sfx.hurt?.();
            world.hurtPlayer(b.damage, 'shot', b.by);
            if (window.FX && FX.has && FX.has('eggnog')) FX.spawn('eggnog', {x: player.x, y: 1.1, z: player.y}, {big: false});   // the game's blood
            Stealth.emit('santa:hit', {cause: 'shot', guard: b.by, id: b.by.id, damage: b.damage, x: player.x, y: player.y, angle: b.a});
          }
        }
        b.m.position.set(b.x, h, b.y);
        if (b.dead) root.remove(b.m);
      }
      bullets = bullets.filter(b => !b.dead);
    }

    // Every way back, and the moment he dies: nothing left in the air.
    function reset() {
      for (const b of bullets) root.remove(b.m);
      bullets = [];
      for (const fl of flashes) { root.remove(fl.f); fl.f.material.dispose(); }
      flashes = [];
      hitscanAt = new WeakMap();
      lastGuardShotAt = -9;
      bursts = [];
      heardAt.clear();
      for (const tell of fpsTells) for (const o of [tell.glint, tell.line]) { o.material.opacity = 0; o.visible = false; }
    }

    return {shoot, update, reset, stats, LOOK, glint, line, get bullets() { return bullets; }, get flashes() { return flashes.length; }};
  }
  return {create, LOOK, RECORDED_BARK_CLIPS};
}());
