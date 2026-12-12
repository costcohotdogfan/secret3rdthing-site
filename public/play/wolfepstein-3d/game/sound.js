// sound.js — every sound effect, synthesised with Web Audio; task 236's recorded
// takes (assets/audio/sfx/) play over a slot where a file exists; and Santa's
// recorded one-liners (WE.quip, at the bottom).
//
// No game state. engine.js calls WE.sfx.<name>(); sfx.unlock() starts audio
// after the first key press. Loaded before engine.js; adds sfx and quip to
// window.WE.

(function () {
  'use strict';

  const WE = window.WE = window.WE || {};

  // ------------------------------------------------------------------- sound
  //
  // Synthesised with Web Audio, through one limiter ("the mix", below). The recorded takes and the voice
  // lines are HTMLAudio elements: the mute reaches those through liveMedia.
  // What every cue is, what was wrong with it and what was done: docs/SFX_AUDIT_2026-11-29.md.

  const MUTE_KEY = 'wolfepstein.muted';
  let muted = false;
  try { const m = localStorage.getItem(MUTE_KEY); muted = m === '1' || m === 'true'; } catch (e) { /* storage blocked */ }
  const liveMedia = new Set();
  function trackMedia(el) {
    if (!el) return el;
    try {
      el.muted = muted;
      liveMedia.add(el);
      const drop = () => liveMedia.delete(el);
      el.addEventListener('ended', drop, { once: true });
      el.addEventListener('error', drop, { once: true });
    } catch (e) { /* not a media element we can follow: it plays anyway */ }
    return el;
  }
  // Internal audio hooks shared with WE.comms (same AudioContext, master mute, noise buffer).
  let sharedCtx = null, sharedMaster = null, sharedNoise = null, sharedFilt = null;

  const sfx = (() => {
    let ac = null;
    // Silence, for two reasons kept apart. hushed: a full-screen video is up (hush(), task 227). And the tab is out of
    // sight (visibilitychange, 2026-11-27): the beds (rain, the generator's hum, the alert drone) played on over an
    // alt-tab, when port3d/music.js had already dropped its music. The context is suspended while either holds and runs
    // again only when neither does, so coming back to the tab in the middle of a video leaves the video its silence.
    // parked: suspended from here, so only that is undone (a context still waiting for its first key is unlock()'s).
    let hushed = false, parked = false;
    const tabHidden = () => typeof document !== 'undefined' && (document.hidden === true || document.visibilityState === 'hidden');
    const settled = (p) => { if (p && p.catch) p.catch(() => { /* closed, or not allowed yet */ }); };
    function settle() {
      if (!ac) return;
      try {
        if (hushed || tabHidden()) { parked = true; settled(ac.suspend()); }
        else if (parked) { parked = false; settled(ac.resume()); }
      } catch (e) { /* no audio */ }
    }
    if (typeof document !== 'undefined' && document.addEventListener) document.addEventListener('visibilitychange', settle);
    function audio() {
      if (ac === null) {
        try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { ac = false; }
        if (ac) { try { graph(ac); } catch (e) { /* built on first use instead */ } }   // now, not at the first cue: the limiter needs a moment to settle (it dulls what it hears in its first 0.2 s; about 2 s in Firefox)
        settle();   // made while hushed or out of sight: it starts out suspended
      }
      return ac || null;
    }

    // ------------------------------------------------------------- the mix
    //
    // 2026-11-29 (docs/SFX_AUDIT_2026-11-29.md). Every voice ends up at one limiter, so a shotgun, a grenade and
    // a sack landing in the same frame squash instead of clipping (they summed to +7.8 dBFS before):
    //
    //   one-shots -> fx --+
    //   fx -> room (a short reverb: the deck and the bulkheads) --+--> limiter -> trim -> ceiling -> master (mute) -> speakers
    //   beds (rain, the alert drone, the chopper's engine) ------+
    //
    // The limiter leaves everything under -6 dBFS alone. A DynamicsCompressorNode adds its own makeup gain
    // (+2.19 dB at these settings, measured the same in Edge and Firefox); trim takes it back off, so a cue
    // is exactly as loud as its recipe says and the balance against the music and the VO is unchanged.
    const LIMIT = { threshold: -6, knee: 6, ratio: 14, attack: 0.002, release: 0.14 };
    const LIMIT_TRIM = 0.777;
    let mix = null;
    function roomIR(a) {
      const sr = a.sampleRate, n = Math.floor(sr * 1.1), buf = a.createBuffer(2, n, sr);
      for (let c = 0; c < 2; c++) {
        const d = buf.getChannelData(c), pre = Math.floor(sr * (0.008 + 0.004 * c));
        let lp = 0;
        for (let i = pre; i < n; i++) {
          const t = (i - pre) / sr;
          lp += (0.55 * Math.exp(-t * 5) + 0.06) * ((Math.random() * 2 - 1) - lp);   // the tail darkens as it dies
          d[i] = lp * Math.exp(-t / 0.16) * (t < 0.004 ? t / 0.004 : 1);
        }
        for (const [ms, g] of [[11, 0.5], [23, -0.38], [37, 0.3], [58, -0.2]]) {   // early slaps: the deck, a bulkhead, the far rail
          const i = Math.floor(sr * (ms + 3 * c) / 1000);
          if (i < n) d[i] += g;
        }
      }
      return buf;
    }
    function graph(a) {
      if (mix) return mix;
      const master = a.createGain(), fx = a.createGain(), bed = a.createGain(), trim = a.createGain();
      master.gain.value = muted ? 0 : 1;
      let head = trim;
      try {
        const lim = a.createDynamicsCompressor();
        for (const k in LIMIT) lim[k].value = LIMIT[k];
        lim.connect(trim);
        trim.gain.value = LIMIT_TRIM;
        head = lim;
      } catch (e) { /* no limiter here: straight through */ }
      fx.connect(head);
      bed.connect(head);
      // The last word, after the limiter: a soft ceiling. Under 0.7 it is a straight wire (nothing in normal play
      // reaches it); above, the wave bends over and can never pass 0.97, whatever a hundred cues in one frame add
      // up to. It only ever sees what the limiter's 2 ms attack lets through.
      let tail = master;
      try {
        const half = a.createGain(), clip = a.createWaveShaper(), n = 2049, curve = new Float32Array(n);
        for (let i = 0; i < n; i++) {   // the curve covers -2..2 (so `half` first), to have room above full scale
          const x = (i / (n - 1) * 2 - 1) * 2, m = Math.abs(x);
          curve[i] = m <= 0.7 ? x : Math.sign(x) * (0.7 + 0.27 * Math.tanh((m - 0.7) / 0.27));
        }
        half.gain.value = 0.5;
        clip.curve = curve;
        half.connect(clip);
        clip.connect(master);
        tail = half;
      } catch (e) { /* no shaper here: the limiter alone */ }
      trim.connect(tail);
      master.connect(a.destination);
      let room = null;
      try {
        const send = a.createGain(), verb = a.createConvolver();
        verb.buffer = roomIR(a);
        send.connect(verb);
        verb.connect(head);
        room = send;
      } catch (e) { /* no reverb here: the cues play dry */ }
      mix = { master, fx, bed, room };
      return mix;
    }
    function setMuted(value) {
      muted = !!value;
      try { localStorage.setItem(MUTE_KEY, muted ? '1' : '0'); } catch (e) { /* storage blocked */ }
      if (ac && mix) {
        try { mix.master.gain.setTargetAtTime(muted ? 0 : 1, ac.currentTime, 0.02); } catch (e) { mix.master.gain.value = muted ? 0 : 1; }
      }
      for (const el of liveMedia) { try { el.muted = muted; } catch (e) { /* gone */ } }
      if (window.PortMusic && window.PortMusic.audio) {
        try { window.PortMusic.audio.muted = muted; } catch (e) { /* audio is optional */ }
      }
      return muted;
    }
    function isMuted() { return muted; }

    // ------------------------------------------------------------- a cue
    //
    // play(recipe, { gap, jit, room, vol }) makes one slot of the api.
    //   gap  seconds: a second trigger inside it is swallowed (a held key, six pickups in one frame, two
    //        grenades on the same tick), so nothing machine-guns or doubles its own level.
    //   jit  +- pitch spread per trigger (default 2.5 %), so no two hits are the same sample. 0 for anything tuned.
    //   room how much of the cue goes to the reverb.   vol: a trim for the whole cue.
    // While a recipe runs, `cue` is its trigger: the helpers below read their pitch and their output from it.
    let cue = null;
    const now = () => (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());
    const safe = (fn) => (...args) => { try { return fn(...args); } catch (e) { /* audio is optional */ } };
    const play = (fn, o) => {
      o = o || {};
      const jit = o.jit === undefined ? 0.025 : o.jit;
      let last = -1e9;
      return (...args) => {
        if (o.gap) { const t = now(); if (t - last < o.gap * 1000) return; last = t; }
        const outer = cue;
        cue = { k: 1 + (Math.random() * 2 - 1) * jit, out: null, room: o.room || 0, vol: o.vol === undefined ? 1 : o.vol };
        try { fn(...args); } catch (e) { /* audio is optional */ } finally { cue = outer; }
      };
    };
    function out(a) {
      const m = graph(a);
      if (!cue) return m.fx;
      if (!cue.out) {
        const g = cue.out = a.createGain();
        g.gain.value = cue.vol;
        g.connect(m.fx);
        if (cue.room && m.room) { const s = a.createGain(); s.gain.value = cue.room; g.connect(s); s.connect(m.room); }
      }
      return cue.out;
    }
    const pitch = () => (cue ? cue.k : 1);
    const heard = (vol) => vol > 0.0012;   // an exponential ramp can't start from, or reach, nothing

    // ------------------------------------------------------------- voices
    let noiseBuf = null;
    function noiseSrc(a) {
      if (!noiseBuf) {
        noiseBuf = a.createBuffer(1, a.sampleRate * 2, a.sampleRate);
        const d = noiseBuf.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      }
      const src = a.createBufferSource();
      src.buffer = noiseBuf;
      src.loop = true;
      src.loopStart = Math.random();   // two layers of noise shouldn't line up
      return src;
    }
    function filt(a, type, freq, q) {
      const f = a.createBiquadFilter();
      f.type = type;
      f.frequency.value = freq;
      if (q) f.Q.value = q;
      return f;
    }
    function osc(a, type, freq) { const o = a.createOscillator(); o.type = type; o.frequency.value = freq; return o; }
    function swell(param, vol, t0, dur, attack) {   // up to vol over `attack` (0: it starts there, like a click), then away
      if (attack) { param.setValueAtTime(0.001, t0); param.exponentialRampToValueAtTime(vol, t0 + attack); }
      else param.setValueAtTime(vol, t0);
      param.exponentialRampToValueAtTime(0.001, t0 + dur);
    }
    // One oscillator. slide: Hz it moves by over the note. lp (optional): a lowpass cutoff, to take the edge off a
    // bright waveform; a square or a sawtooth with none given gets one anyway, so no raw buzz reaches the speakers.
    function tone(freq, dur, type, vol, slide, delay, lp) {
      const a = audio();
      if (!a || !heard(vol)) return;
      const k = pitch(), t0 = a.currentTime + (delay || 0);
      const o = a.createOscillator(), gain = a.createGain();
      o.type = type;
      o.frequency.setValueAtTime(freq * k, t0);
      if (slide) o.frequency.linearRampToValueAtTime(Math.max(20, (freq + slide) * k), t0 + dur);
      gain.gain.setValueAtTime(vol, t0);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      if (!lp && (type === 'square' || type === 'sawtooth')) lp = Math.min(9000, Math.max(1400, freq * 6));
      if (lp) { const f = filt(a, 'lowpass', lp); o.connect(f); f.connect(gain); } else o.connect(gain);
      gain.connect(out(a));
      o.start(t0);
      o.stop(t0 + dur + 0.02);
    }
    // The weight under a hit: a drum. It starts at `from` Hz and has fallen to `to` in its first third.
    function thump(from, to, dur, vol, delay, type) {
      const a = audio();
      if (!a || !heard(vol)) return;
      const k = pitch(), t0 = a.currentTime + (delay || 0);
      const o = a.createOscillator(), gain = a.createGain();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(from * k, t0);
      o.frequency.exponentialRampToValueAtTime(Math.max(20, to * k), t0 + Math.min(dur * 0.4, 0.09));
      gain.gain.setValueAtTime(vol, t0);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      o.connect(gain);
      gain.connect(out(a));
      o.start(t0);
      o.stop(t0 + dur + 0.02);
    }
    // Lowpassed noise: air, cloth, a blast's roar. attack: seconds to swell up first.
    function hiss(dur, freq, vol, delay, attack) {
      const a = audio();
      if (!a || !heard(vol)) return;
      const t0 = a.currentTime + (delay || 0);
      const src = noiseSrc(a), filter = filt(a, 'lowpass', freq * pitch()), gain = a.createGain();
      swell(gain.gain, vol, t0, dur, attack);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(out(a));
      src.start(t0, Math.random() * 1.8);
      src.stop(t0 + dur + 0.02);
    }
    // A band of noise round `freq`: the bright ring of steel on steel, which a lowpassed hiss can't give
    // (the shotgun's pump). q: how narrow the band. sweep: Hz the band slides by over the burst (a whoosh).
    // attack: seconds to swell up to `vol` first (0: it starts at full, like a click).
    function clack(dur, freq, vol, delay, q, sweep, attack) {
      const a = audio();
      if (!a || !heard(vol)) return;
      const k = pitch(), t0 = a.currentTime + (delay || 0);
      const src = noiseSrc(a), band = filt(a, 'bandpass', freq * k, q || 1.2), gain = a.createGain();
      if (sweep) { band.frequency.setValueAtTime(freq * k, t0); band.frequency.exponentialRampToValueAtTime(Math.max(60, (freq + sweep) * k), t0 + dur); }
      swell(gain.gain, vol, t0, dur, attack);
      src.connect(band);
      band.connect(gain);
      gain.connect(out(a));
      src.start(t0, Math.random() * 1.8);
      src.stop(t0 + dur + 0.02);
    }
    // Struck metal, glass, a bell: a handful of partials that don't line up, the high ones dying first. A sine
    // or a square can only beep; this rings. modes: [ratio, level, life] each.
    const BAR = [[1, 1, 1], [2.76, 0.45, 0.55], [5.4, 0.2, 0.3], [8.93, 0.08, 0.18]];                 // a struck bar: a glockenspiel, a chime
    const BELL = [[0.5, 0.3, 1.3], [1, 1, 1], [1.19, 0.4, 0.9], [1.5, 0.25, 0.8], [2, 0.45, 0.65], [2.74, 0.25, 0.45], [4.07, 0.12, 0.3]];
    const PLATE = [[1, 1, 1], [1.58, 0.7, 0.8], [2.24, 0.5, 0.62], [2.92, 0.36, 0.5], [3.61, 0.24, 0.4], [4.83, 0.14, 0.3]];   // sheet steel: a clang
    const SLEIGH = [[1, 1, 1], [1.48, 0.6, 0.8], [2.31, 0.4, 0.55], [2.9, 0.25, 0.4]];                // a small crotal bell
    function ring(freq, dur, vol, delay, modes) {
      const a = audio();
      if (!a || !heard(vol)) return;
      const k = pitch(), t0 = a.currentTime + (delay || 0), sum = a.createGain();
      sum.gain.value = vol;
      sum.connect(out(a));
      for (const [ratio, level, life] of modes || BAR) {
        const f = freq * ratio * k, d = Math.max(0.02, dur * life);
        if (f > 11000) continue;
        const o = osc(a, 'sine', f), g = a.createGain();
        g.gain.setValueAtTime(level, t0);
        g.gain.exponentialRampToValueAtTime(0.001, t0 + d);
        o.connect(g);
        g.connect(sum);
        o.start(t0);
        o.stop(t0 + d + 0.02);
      }
    }

    // Playtest 8 (14:10, Jamie: "The beeps are bad, sounds like an alarm clock"): every alarm and lock-on is now a ship's
    // klaxon pulse instead of a high pip. Two detuned saws and a sine an octave under them, swept from `from` up to `to` Hz
    // over the first half, through a resonant lowpass that opens to about 1.1 kHz and closes again: a warm, heavy
    // low-mid "whoop", nothing shrill on top. `vol` is the peak of the sum (the three layers add to about 1.7x it).
    function klaxon(from, to, dur, vol, delay) {
      const a = audio();
      if (!a || !heard(vol)) return;
      const k = pitch(), t0 = a.currentTime + (delay || 0), t1 = t0 + dur;
      const lp = filt(a, 'lowpass', 340 * k, 5), g = a.createGain();
      lp.frequency.setValueAtTime(340 * k, t0);
      lp.frequency.linearRampToValueAtTime(1100 * k, t0 + dur * 0.45);
      lp.frequency.linearRampToValueAtTime(400 * k, t1);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(vol, t0 + Math.min(0.05, dur * 0.25));
      g.gain.setValueAtTime(vol, t0 + dur * 0.62);
      g.gain.exponentialRampToValueAtTime(0.0001, t1);
      lp.connect(g);
      g.connect(out(a));
      for (const [type, det, level] of [['sawtooth', 1, 0.45], ['sawtooth', 1.012, 0.45], ['sine', 0.5, 0.8]]) {
        const o = osc(a, type, from * det * k), og = a.createGain();
        o.frequency.setValueAtTime(from * det * k, t0);
        o.frequency.exponentialRampToValueAtTime(to * det * k, t0 + dur * 0.55);
        og.gain.value = level;
        o.connect(og);
        og.connect(lp);
        o.start(t0);
        o.stop(t1 + 0.03);
      }
    }

    let whine = null;   // the rocket's charge, so it can be cut short (task 177)
    // Fade the charge out from wherever its swell has got to. (cancelScheduledValues on its own drops a gain back
    // to the node's default of 1 when nothing earlier is left on the timeline: a full-scale bang, +3.6 dBFS.)
    function stopWhine(a, fade) {
      if (!whine) return;
      const w = whine, t = a.currentTime;
      whine = null;
      try {
        const at = Math.max(0, Math.min(1, (t - w.t0) / w.dur));
        w.gain.gain.cancelScheduledValues(t);
        w.gain.gain.setValueAtTime(t >= w.t0 + w.dur ? 0.0001 : 0.012 + 0.033 * at, t);
        w.gain.gain.linearRampToValueAtTime(0, t + fade);
        w.o.stop(t + fade + 0.02); w.o2.stop(t + fade + 0.02);
      } catch (e) { /* already stopped */ }
    }

    // The stealth cues (task 35). No bells here: bells mean Santa is making
    // noise. Loudness per cue, so a later sound pass can rebalance them.
    const CUE_VOL = { sting: 0.32, huh: 0.12, radio: 0.14, static: 0.06, klaxon: 0.16, evasion: 0.14, caution: 0.12, allclear: 0.1 };

    // A drone under each alert phase, Metal Gear style. phase(name) is called
    // every frame; it only does work when the phase changes. null = silence.
    const DRONES = {
      // No sawtooth wah-wah-wah (Jamie hated it, three playtests running): each is a soft,
      // lowpassed sub-hum with a very slow, shallow swell. The crisp alert sting still plays on the trigger.
      alert:   { notes: [55, 82.5], type: 'sine', vol: 0.025, pulse: 0.35, depth: 0.25, lp: 220 },
      evasion: { notes: [55], type: 'triangle', vol: 0.02, pulse: 0.25, depth: 0.2, lp: 180 },
      caution: { notes: [49], type: 'sine', vol: 0.02, pulse: 0.2, depth: 0.15, lp: 160 },
    };
    let droneName = null, drone = null;
    function setDrone(name) {
      if (!DRONES[name]) name = null;
      if (name === droneName) return;
      droneName = name;
      const a = name || drone ? audio() : null;
      if (!a) return;
      if (drone) {   // fade the old one out
        const old = drone;
        old.gain.gain.setTargetAtTime(0, a.currentTime, 0.15);
        old.nodes.forEach((n) => n.stop(a.currentTime + 0.8));
        drone = null;
      }
      if (!name) return;
      const d = DRONES[name];
      const gain = a.createGain();
      gain.gain.setValueAtTime(0, a.currentTime);
      gain.gain.setTargetAtTime(d.vol, a.currentTime, 0.2);
      const lfo = a.createOscillator(), depth = a.createGain();   // the pulse
      lfo.frequency.value = d.pulse;
      depth.gain.value = d.vol * (d.depth === undefined ? 0.25 : d.depth);
      lfo.connect(depth).connect(gain.gain);
      const nodes = [lfo];
      const soft = a.createBiquadFilter();   // warm the hum: nothing above the sub range
      soft.type = 'lowpass'; soft.frequency.value = d.lp || 200;
      soft.connect(gain);
      for (const f of d.notes) {
        const o = a.createOscillator();
        o.type = d.type;
        o.frequency.value = f;
        o.connect(soft);
        nodes.push(o);
      }
      gain.connect(graph(a).bed);   // (was straight to the speakers: the mute never reached it)
      nodes.forEach((n) => n.start());
      drone = { gain, nodes };
    }
    // A gain that swings 0..2*depth at `rate` Hz (a square for a beat, a sine for a swell).
    function pulse(a, rate, depth, type) {
      const g = a.createGain(), lfo = osc(a, type || 'sine', rate), d = a.createGain();
      g.gain.value = depth;
      d.gain.value = depth;
      lfo.connect(d).connect(g.gain);
      return { g, lfo };
    }
    // One engine bed for the boss. The rotor chops the air and the low engine note together.
    // The buzz saw voice follows the dive's progress, so the warning stretches with the game clock.
    // (Levels as cut on 2026-11-28 after playtest 2: it sits under a voice. Measured: -32 dBFS, nothing above 2 kHz.)
    let heliBed = null;
    function heliMotor(spin, level, wear, saw) {
      const a = audio();
      if (!a || a.state !== 'running') return;
      const t = a.currentTime;
      if (!heliBed) {
        const out = a.createGain(), air = noiseSrc(a), wash = filt(a, 'lowpass', 420), chop = pulse(a, 10, .45, 'triangle');
        const engine = osc(a, 'sine', 45), body = a.createGain(), blade = osc(a, 'triangle', 260), bladeGain = a.createGain();
        out.gain.value = 0; body.gain.value = .55; bladeGain.gain.value = 0;
        air.connect(wash).connect(chop.g).connect(out);
        engine.connect(body).connect(chop.g);
        blade.connect(filt(a, 'lowpass', 950)).connect(bladeGain).connect(out);
        out.connect(graph(a).bed);
        const nodes = [air, engine, chop.lfo, blade];
        nodes.forEach(n => n.start(t));
        heliBed = {out, nodes, wash, chop, engine, blade, bladeGain};
      }
      const {out, wash, chop, engine, blade, bladeGain} = heliBed;
      out.gain.setTargetAtTime(Math.max(level, .42 * saw) * spin * .075, t, .055);
      engine.frequency.setTargetAtTime(31 + 32 * spin - 8 * wear, t, .065);
      chop.lfo.frequency.setTargetAtTime(3 + 18 * spin - 4 * wear, t, .05);
      wash.frequency.setTargetAtTime(180 + 460 * spin + 180 * saw, t, .065);
      blade.frequency.setTargetAtTime(260 + 440 * saw, t, .049);
      bladeGain.gain.setTargetAtTime(.28 * saw ** 1.65, t, .043);
    }
    function heliMotorStop() {
      if (!heliBed) return;
      const {out, nodes} = heliBed, t = ac.currentTime;
      heliBed = null;
      out.gain.setTargetAtTime(0, t, .026);
      nodes[0].onended = () => out.disconnect();
      nodes.forEach(n => n.stop(t + .13));
    }
    // Room tone (task 83). Layers are named after the spec's zone `ambient`
    // lists (LEVELS/LEVEL 1/yacht_pier.level.json); a name with no recipe here
    // is skipped. Each recipe wires sources into `out` and returns what to stop.
    // `vol` is the layer's level; one-shots (ship_horn, creaking_wood) aren't beds.
    const AMBIENT = {
      rain: { vol: 0.035, make(a, out) { const n = noiseSrc(a); n.connect(filt(a, 'highpass', 1500)).connect(filt(a, 'lowpass', 7000)).connect(out); return [n]; } },
      rain_on_tin: { vol: 0.04, make(a, out) { const n = noiseSrc(a); n.connect(filt(a, 'bandpass', 3500, 0.7)).connect(out); return [n]; } },
      waves: { vol: 0.07, make(a, out) {
        const n = noiseSrc(a), p = pulse(a, 0.13, 0.5);
        n.connect(filt(a, 'lowpass', 500)).connect(p.g).connect(out);
        return [n, p.lfo];
      } },
      wind: { vol: 0.04, make(a, out) {
        const n = noiseSrc(a), bp = filt(a, 'bandpass', 600, 1), sweep = osc(a, 'sine', 0.2), d = a.createGain();
        d.gain.value = 300;
        sweep.connect(d).connect(bp.frequency);
        n.connect(bp).connect(out);
        return [n, sweep];
      } },
      generator: { vol: 0.03, make(a, out) {
        const o = osc(a, 'sawtooth', 60), h = osc(a, 'sine', 120);
        o.connect(filt(a, 'lowpass', 300)).connect(out);
        h.connect(out);
        return [o, h];
      } },
      // Task 175, the Rudolph Protocol's dark (port3d/blackout.js): the rain up front, and the generator
      // that's still running somewhere, a slow beat in its hum.
      rain_heavy: { vol: 0.09, make(a, out) {
        const n = noiseSrc(a), m = noiseSrc(a), p = pulse(a, 0.07, 0.5);
        n.connect(filt(a, 'highpass', 1200)).connect(filt(a, 'lowpass', 8000)).connect(out);
        m.connect(filt(a, 'lowpass', 700)).connect(p.g).connect(out);   // a low wash that swells
        return [n, m, p.lfo];
      } },
      generator_hum: { vol: 0.045, make(a, out) {
        const o = osc(a, 'sawtooth', 50), o2 = osc(a, 'sawtooth', 50.7), h = osc(a, 'sine', 100), p = pulse(a, 0.45, 0.5);
        const lp = filt(a, 'lowpass', 220);
        o.connect(lp); o2.connect(lp); lp.connect(p.g).connect(out);
        h.connect(out);
        return [o, o2, h, p.lfo];
      } },
      mast_hum: { vol: 0.012, make(a, out) { const o = osc(a, 'sine', 120), h = osc(a, 'sine', 240); o.connect(out); h.connect(out); return [o, h]; } },
      hull_creak: { vol: 0.05, make(a, out) {
        const n = noiseSrc(a), p = pulse(a, 0.09, 0.5);
        n.connect(filt(a, 'lowpass', 180)).connect(p.g).connect(out);
        return [n, p.lfo];
      } },
      engine_loud: { vol: 0.2, make(a, out) {
        const o1 = osc(a, 'sawtooth', 45), o2 = osc(a, 'sawtooth', 67.5), n = noiseSrc(a), p = pulse(a, 7, 0.5);
        const lp = filt(a, 'lowpass', 400);
        o1.connect(lp); o2.connect(lp);
        n.connect(filt(a, 'lowpass', 900)).connect(lp);
        lp.connect(p.g).connect(out);
        return [o1, o2, n, p.lfo];
      } },
      steam: { vol: 0.015, make(a, out) { const n = noiseSrc(a); n.connect(filt(a, 'highpass', 4000)).connect(out); return [n]; } },
      // The party: a four-on-the-floor thump through a wall. Further away, more muffled.
      party_music: { vol: 0.1, make(a, out) { return party(a, out, 2000); } },
      muffled_party: { vol: 0.05, make(a, out) { return party(a, out, 260); } },
      distant_party: { vol: 0.03, make(a, out) { return party(a, out, 160); } },
    };
    function party(a, out, cutoff) {
      const kick = osc(a, 'sine', 52), k = pulse(a, 2, 0.5, 'square');    // 120 bpm
      const bass = osc(a, 'triangle', 110), b = pulse(a, 4, 0.25, 'square');
      const lp = filt(a, 'lowpass', cutoff);
      kick.connect(k.g).connect(lp);
      bass.connect(b.g).connect(lp);
      const nodes = [kick, k.lfo, bass, b.lfo];
      if (cutoff > 1000) {   // close enough to hear the hats
        const n = noiseSrc(a), h = pulse(a, 4, 0.12, 'square');
        n.connect(filt(a, 'highpass', 8000)).connect(h.g).connect(out);
        nodes.push(n, h.lfo);
      }
      lp.connect(out);
      return nodes;
    }
    // ambient(names, duck) every frame: only does work when the set changes.
    // Shared layers (rain on the pier and at the mast) carry on through the
    // change; the rest fade. duck: a call or a card is up, so keep it low.
    // null = silence.
    const beds = new Map();   // name -> { gain, nodes }
    const RAIN_BEDS = new Set(['rain', 'rain_on_tin', 'rain_heavy']);
    let rainVolume = 1;
    function ambientVolume(name) { return AMBIENT[name].vol * (RAIN_BEDS.has(name) ? rainVolume : 1); }
    function setRainVolume(value) {
      rainVolume = Math.max(0, Math.min(1, Number(value) || 0));
      if (!ac) return;
      for (const [name, bed] of beds) if (RAIN_BEDS.has(name))
        bed.gain.gain.setTargetAtTime(ambientVolume(name), ac.currentTime, 0.1);
    }
    let bedKey = null, ambBus = null, ducked = false;
    function setAmbient(names, duck) {
      const list = (names || []).filter((n) => AMBIENT[n]);
      const key = list.join(',');
      if (key === bedKey && !!duck === ducked) return;
      const a = list.length || beds.size ? audio() : null;
      if (!a) return;
      if (!ambBus) { ambBus = a.createGain(); ambBus.connect(graph(a).bed); }   // (was straight to the speakers: the mute never reached it)
      if (!!duck !== ducked) { ducked = !!duck; ambBus.gain.setTargetAtTime(ducked ? 0.3 : 1, a.currentTime, 0.3); }
      if (key === bedKey) return;
      bedKey = key;
      for (const [name, bed] of beds) {
        if (list.includes(name)) continue;
        bed.gain.gain.setTargetAtTime(0, a.currentTime, 0.6);
        bed.nodes.forEach((n) => n.stop(a.currentTime + 3));
        beds.delete(name);
      }
      for (const name of list) {
        if (beds.has(name)) continue;
        const gain = a.createGain();
        gain.gain.setValueAtTime(0, a.currentTime);
        gain.gain.setTargetAtTime(ambientVolume(name), a.currentTime, 0.8);
        gain.connect(ambBus);
        const nodes = AMBIENT[name].make(a, gain);
        nodes.forEach((n) => n.start());
        beds.set(name, { gain, nodes });
      }
    }

    // ---- THE DROP's wind (Playtest 7, Jamie: "Love some more wind sounds here... rushing wind sound") -------------
    //
    // A bed, not a one-shot. port3d/drop.js calls skyWind(level, speed) every frame of the fall: level 0..1 is how
    // loud, speed 0..1 how fast he is falling (1: freefall, a bright tearing roar; low: under the canopy, a soft low
    // wash). Pink noise in three layers through one gain, to the bed bus (so the limiter and the mute have it):
    //   the roar     a lowpass, the weight of the air going by
    //   the rush     a wide bandpass under a lowpass; its centre and its level ride `speed`, and two slow LFOs that
    //                are never in step push both about: the gusts ("whew, whew, whew")
    //   the whistle  two narrow bands of white noise that come and go with the gusts and slide a little in pitch:
    //                the wind in his ears. Almost gone under the canopy.
    // level 0 fades it out and stops every node. So does going WIND.idle s without a call (the page paused, a way out
    // of the Drop that never said so): it can never be left running.
    // vol: at full freefall the bed sits about -29.5 dBFS RMS (the heavy rain bed is about -31), peaks well under the limiter.
    // Playtest 8 (02:34, Jamie: "Real hot in the wind sounds. Very realistic, but tone those down a little bit"): 0.4 -> 0.17,
    // about 58% (-7.4 dB) down, so it sits under the Drop's action music and Santa's radio lines instead of on top of them.
    const WIND = { vol: 0.17, idle: 0.6, swell: 0.22, soften: 0.3, fadeOut: 0.5 };
    const clamp01 = (v) => Math.max(0, Math.min(1, Number(v) || 0));
    let pinkBuf = null, wind = null, windSeen = 0, windWatch = null;
    function pinkSrc(a) {
      if (!pinkBuf) {
        const n = Math.floor(a.sampleRate * 4), seam = Math.floor(a.sampleRate * 0.05);
        pinkBuf = a.createBuffer(1, n, a.sampleRate);
        const d = pinkBuf.getChannelData(0);
        let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
        for (let i = 0; i < n; i++) {   // Paul Kellet's filter: white in, -3 dB an octave out
          const w = Math.random() * 2 - 1;
          b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852;
          b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
          d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
          b6 = w * 0.115926;
        }
        for (let i = 0; i < seam; i++) { const k = i / seam; d[i] = d[i] * k + d[n - seam + i] * (1 - k); }   // the loop's seam: pink noise has lows, a jump there would thump every 4 s
        pinkBuf.loopEnd = (n - seam) / a.sampleRate;
      }
      const src = a.createBufferSource();
      src.buffer = pinkBuf;
      src.loop = true;
      src.loopEnd = pinkBuf.loopEnd;
      return src;
    }
    function windStart(a) {
      const t0 = a.currentTime, o = a.createGain(), nodes = [];
      o.gain.setValueAtTime(0, t0);
      o.connect(graph(a).bed);
      const lfo = (hz) => { const l = osc(a, 'sine', hz); nodes.push(l); return l; };
      const into = (src, depth, param) => { const g = a.createGain(); g.gain.value = depth; src.connect(g); g.connect(param); };
      const slow = lfo(0.17), mid = lfo(0.43), drift = lfo(0.071);
      // the roar
      const n1 = pinkSrc(a), roarLp = filt(a, 'lowpass', 260, 0.5), roarG = a.createGain();
      n1.connect(roarLp); roarLp.connect(roarG); roarG.connect(o);
      // the rush
      const n2 = pinkSrc(a), rushBp = filt(a, 'bandpass', 700, 0.55), rushLp = filt(a, 'lowpass', 2400, 0.5), rushG = a.createGain();
      n2.connect(rushBp); rushBp.connect(rushLp); rushLp.connect(rushG); rushG.connect(o);
      const gust = a.createGain(), band = a.createGain();   // how far the gusts move the rush's level and its band; set with speed
      gust.gain.value = 0; band.gain.value = 0;
      into(slow, 0.62, gust); into(mid, 0.38, gust); gust.connect(rushG.gain);
      into(mid, 0.6, band); into(drift, 0.4, band); band.connect(rushBp.frequency);
      // the whistle
      const n3 = noiseSrc(a), whG = a.createGain();
      whG.gain.value = 0; whG.connect(o);
      for (const [hz, q, l, wob] of [[1480, 15, slow, 130], [2260, 19, drift, 210]]) {
        const bp = filt(a, 'bandpass', hz, q), g = a.createGain();
        g.gain.value = 0.5;
        into(l, 0.5, g.gain);        // 0..1: it comes and goes with the gust
        into(mid, wob, bp.frequency);   // and slides in pitch
        n3.connect(bp); bp.connect(g); g.connect(whG);
      }
      nodes.push(n1, n2, n3);
      n1.start(t0, Math.random() * 3); n2.start(t0, Math.random() * 3); n3.start(t0, Math.random() * 1.5);
      slow.start(t0); mid.start(t0); drift.start(t0);
      return { out: o, nodes, roarLp, roarG, rushBp, rushLp, rushG, gust, band, whG, level: 0, speed: 0 };
    }
    function windStop(fade) {
      const w = wind;
      if (!w) return;
      wind = null;
      if (windWatch) { clearInterval(windWatch); windWatch = null; }
      try {
        const t = ac.currentTime, f = fade === undefined ? WIND.fadeOut : fade;
        w.out.gain.setTargetAtTime(0, t, Math.max(0.01, f / 4));   // (a new target, never cancelScheduledValues: see stopWhine)
        for (const n of w.nodes) n.stop(t + f * 1.6 + 0.1);
        setTimeout(() => { try { w.out.disconnect(); } catch (e) { /* gone */ } }, (f * 1.6 + 0.4) * 1000);
      } catch (e) { /* already stopped */ }
    }
    function skyWind(level, speed) {
      level = clamp01(level);
      speed = speed === undefined ? 1 : clamp01(speed);
      if (level <= 0) { windStop(); return; }
      const a = audio();
      if (!a) return;
      if (!wind) {
        wind = windStart(a);
        if (!windWatch && typeof setInterval === 'function') windWatch = setInterval(() => { if (wind && now() - windSeen > WIND.idle * 1000) windStop(); }, 200);
      }
      windSeen = now();
      const w = wind, t = a.currentTime, tc = level >= w.level ? WIND.swell : WIND.soften, to = (p, v, k) => p.setTargetAtTime(v, t, k || 0.3);
      to(w.out.gain, WIND.vol * level, tc);
      to(w.roarLp.frequency, 170 + 250 * speed); to(w.roarG.gain, 0.3 + 0.3 * speed);
      to(w.rushBp.frequency, 360 + 880 * speed); to(w.rushLp.frequency, 1000 + 3400 * speed);
      to(w.rushG.gain, 0.7 + 1.2 * speed); to(w.gust.gain, 0.2 + 0.4 * speed); to(w.band.gain, 60 + 230 * speed);   // the rush leads, the roar is under it; the gusts never take the rush below nothing
      to(w.whG.gain, 0.06 + 1.2 * speed * speed);
      w.level = level; w.speed = speed;
    }

    // ---- a man in Santa's sack (Playtest 7, Jamie and Luke on the sack's lines: "we need the muffled") ------------
    //
    // sackVoice(syllables, seed): his line as it sounds from outside the bag, until the takes are recorded (those go
    // through the same cloth: WE.comms' muffle, at the bottom of this file). A buzz at a man's pitch through a vowel's
    // two formants, one burst a syllable, rising like a shout and dropping off the last one; then the burlap: two flat
    // lowpasses at SACK.lp with no resonance (a Web Audio lowpass's Q is its peak at the cutoff in dB: -3 is flat), so
    // nothing of the words is left but their rhythm. "Mmf MM MMF!"
    const SACK = { lp: 500, q: -3, vol: 0.5 };
    const SACK_VOWELS = [[620, 1150], [480, 1700], [340, 900], [560, 880], [700, 1220]];
    function sackVoiceIt(count, seed) {
      const a = audio();
      if (!a) return;
      const n = Math.max(1, Math.min(6, Math.round(Number(count)) || 3)), k = pitch();
      const base = (98 + (Math.abs(Math.round(Number(seed)) || 0) % 6) * 7) * k;
      const cloth = filt(a, 'lowpass', SACK.lp, SACK.q), cloth2 = filt(a, 'lowpass', SACK.lp * 1.5, SACK.q), g = a.createGain();
      g.gain.value = SACK.vol;
      cloth.connect(cloth2); cloth2.connect(g); g.connect(out(a));
      let t = a.currentTime + 0.02;
      const t0 = t;
      for (let i = 0; i < n; i++) {
        const last = i === n - 1, dur = 0.1 + Math.random() * 0.07 + (last ? 0.12 : 0);
        const f0 = base * (1 + 0.2 * (n > 1 ? i / (n - 1) : 0) + (Math.random() - 0.5) * 0.08);
        const o = a.createOscillator(), env = a.createGain(), v = SACK_VOWELS[Math.floor(Math.random() * SACK_VOWELS.length)];
        o.type = 'sawtooth';
        o.frequency.setValueAtTime(f0 * 0.93, t);
        o.frequency.linearRampToValueAtTime(f0 * 1.07, t + dur * 0.4);
        o.frequency.linearRampToValueAtTime(f0 * (last ? 0.78 : 0.97), t + dur);
        env.gain.setValueAtTime(0.001, t);
        env.gain.exponentialRampToValueAtTime(1, t + 0.022);
        env.gain.setValueAtTime(1, t + dur * 0.62);
        env.gain.exponentialRampToValueAtTime(0.001, t + dur);
        const f1 = filt(a, 'bandpass', v[0], 3.5), f2 = filt(a, 'bandpass', v[1], 6), f2g = a.createGain(), chest = filt(a, 'lowpass', 300), cg = a.createGain();
        f2g.gain.value = 0.5; cg.gain.value = 0.35;
        o.connect(f1); o.connect(f2); o.connect(chest);
        f1.connect(env); f2.connect(f2g); f2g.connect(env); chest.connect(cg); cg.connect(env);
        env.connect(cloth);
        o.start(t); o.stop(t + dur + 0.03);
        t += dur + 0.03 + Math.random() * 0.045;
      }
      // the bag itself: he kicks, the cloth shifts
      const rustle = noiseSrc(a), rf = filt(a, 'bandpass', 420, 0.8), rg = a.createGain();
      swell(rg.gain, 0.16, t0, t - t0 + 0.12, 0.04);
      rustle.connect(rf); rf.connect(rg); rg.connect(cloth);
      rustle.start(t0, Math.random() * 1.5); rustle.stop(t + 0.16);
    }

    // Recipes two slots share.
    const stampIt = () => {   // a rubber stamp coming down on a desk
      thump(120, 46, 0.3, 0.42, 0); tone(60, 0.3, 'square', 0.14, -20, 0, 260);
      clack(0.05, 1100, 0.35, 0, 0.8); hiss(0.15, 600, 0.4, 0);
    };
    const growlIt = (n, vol) => {   // a dog's throat: a rattle of low sawtooth, never the same twice
      for (let i = 0; i < n; i++) tone(84 + Math.random() * 26, 0.055, 'sawtooth', vol * (0.7 + Math.random() * 0.5), -14, i * 0.042, 620);
      hiss(n * 0.042, 700, vol * 0.8, 0, 0.03);
    };

    const api = {
      unlock: safe(() => { const a = audio(); if (a && a.state === 'suspended' && !hushed && !tabHidden()) { parked = false; settled(a.resume()); } }),   // a key under a video's hush leaves it hushed
      hush: (on) => { hushed = !!on; settle(); },   // task 227: silence under a full-screen video (port3d/videos.js); settle() above
      get hushed() { return hushed; }, get parked() { return parked; },   // for headless checks: asked for by hush(); suspended from here (a video or a hidden tab)
      // The pause drawer's mute and the M key (port3d/pause.js, port3d/index.html) and the music's own check
      // (port3d/music.js) have asked for these since 2026-11-27; they were written above and never put on the api.
      setMuted: safe(setMuted), isMuted,
      ambient: safe(setAmbient),
      setRainVolume: safe(setRainVolume),
      // Playtest 7: THE DROP's rushing wind (port3d/drop.js, every frame; skyWind above) and a muffled voice from
      // inside Santa's sack (port3d/sack.js and play.js, through WE.sackVoice at the bottom of this file).
      skyWind: safe(skyWind),
      get skyWindOn() { return wind ? { level: wind.level, speed: wind.speed } : null; },   // for headless checks
      sackVoice: play((count, seed) => sackVoiceIt(count, seed), { gap: 0.5, jit: 0.05, room: 0.04 }),

      // ---------------------------------------------------------- stealth
      // "!!": a guard has seen Santa. A low stab, then a harsh high cluster
      // (a minor second, so it can't read as a chime), on a noise crack.
      spot: play(() => {
        const v = CUE_VOL.sting;
        clack(0.05, 3200, v * 1.4, 0, 0.8); thump(240, 150, 0.12, v * 0.8, 0);
        tone(784, 0.32, 'sawtooth', v * 0.8, 30, 0.06, 2600); tone(831, 0.32, 'sawtooth', v * 0.6, 30, 0.06, 2600);
        tone(392, 0.3, 'triangle', v * 0.3, 15, 0.06);
      }, { gap: 1.2, jit: 0, room: 0.15 }),
      // "?": soft and questioning, a rising glide.
      huh: play(() => {
        const v = CUE_VOL.huh;
        tone(260, 0.1, 'triangle', v, 0, 0);
        tone(300, 0.22, 'triangle', v, 120, 0.1);
      }, { gap: 1.5, jit: 0.04 }),
      // The radio call starts: the key's click, a squelch of static through a small speaker, the carrier, the click off.
      radio: play(() => {
        const v = CUE_VOL.radio;
        clack(0.012, 2000, v * 2.2, 0, 3);
        clack(0.17, 1500, v * 2.6, 0.012, 1.5, -400);
        tone(1000, 0.05, 'sine', v * 0.4, 0, 0.02);
        clack(0.01, 1800, v * 1.4, 0.19, 3);
      }, { gap: 0.15 }),
      // While the call is on: crackle (engine.js repeats it).
      radioStatic: play(() => hiss(0.06 + Math.random() * 0.08, 2000 + Math.random() * 1500, CUE_VOL.static, 0), { gap: 0.03, jit: 0 }),
      // Phase changes. ALERT: a klaxon. EVASION: falling, searching.
      // CAUTION: low and uneasy. Back to infiltration: a soft all-clear.
      alert: play(() => {
        const v = CUE_VOL.klaxon;
        for (let i = 0; i < 2; i++) klaxon(110, 165, 0.42, v * 0.45, i * 0.5);   // playtest 8: two low whoops (it was six triangle pips at 520/390)
      }, { gap: 1.5, jit: 0, room: 0.12 }),
      evasion: play(() => { const v = CUE_VOL.evasion; tone(330, 0.3, 'triangle', v, -50, 0, 1100); tone(262, 0.45, 'triangle', v * 0.8, -40, 0.3, 1100); }, { gap: 1, jit: 0, room: 0.12 }),
      caution: play(() => { const v = CUE_VOL.caution; tone(196, 0.3, 'triangle', v, 0, 0); tone(185, 0.5, 'triangle', v, 0, 0.32); }, { gap: 1, jit: 0, room: 0.12 }),
      allclear: play(() => { const v = CUE_VOL.allclear; tone(262, 0.15, 'triangle', v, 0, 0); tone(330, 0.15, 'triangle', v, 0, 0.14); tone(392, 0.35, 'triangle', v, 0, 0.28); }, { gap: 1, jit: 0, room: 0.12 }),
      // Santa's bells (the recorded takes play over this): three small crotals, each a tick and its ring.
      jingle: play((level) => {
        level = Math.max(0, Math.min(1, Number(level) || 0));
        const v = 0.03 + 0.07 * level;
        for (let i = 0; i < 3; i++) {
          const t = i * 0.036 + Math.random() * 0.012;
          ring(2300 + Math.random() * 1500, 0.26, v, t, SLEIGH); clack(0.012, 6000, v * 1.5, t, 2);
        }
      }, { gap: 0.07 }),
      caught: play(() => {
        tone(220, 0.7, 'triangle', 0.1, -120, 0, 900); tone(223, 0.7, 'sawtooth', 0.06, -121, 0, 700);
        thump(110, 55, 0.5, 0.06, 0);
      }, { gap: 0.5, jit: 0, room: 0.2 }),
      body: play(() => { tone(660, 0.1, 'triangle', 0.14, 0, 0, 2400); tone(440, 0.2, 'triangle', 0.14, 0, 0.1, 2000); }, { gap: 0.3, jit: 0 }),
      // The gift box going on: two scuffs of the flaps, and the hollow of the cardboard.
      box: play(() => {
        clack(0.09, 900, 0.5, 0, 0.9, 500, 0.012); clack(0.08, 1400, 0.4, 0.09, 1.1, -500, 0.01);
        thump(170, 110, 0.07, 0.08, 0.02); hiss(0.18, 2600, 0.09, 0);
      }, { gap: 0.08 }),
      swing: play(() => { clack(0.16, 700, 0.5, 0, 0.9, 1500, 0.05); hiss(0.12, 1800, 0.14, 0.02); }, { gap: 0.06 }),
      whack: play(() => { thump(230, 90, 0.15, 0.36, 0); clack(0.05, 1300, 0.4, 0, 0.9); hiss(0.08, 900, 0.2, 0); }, { gap: 0.04 }),
      // Something leaves Santa's hand: the arm's whoosh, rising, and the cloth of the sleeve.
      throwIt: play(() => { clack(0.13, 800, 0.4, 0, 1, 1900, 0.035); hiss(0.1, 2500, 0.1, 0.01); tone(260, 0.09, 'sine', 0.04, 160, 0); }, { gap: 0.05 }),
      // A knock on wood, a body set down, a drone hitting the deck: the thud, the knuckle of it, the board's note.
      thunk: play(() => {
        thump(210, 92, 0.13, 0.32, 0); clack(0.014, 950, 0.3, 0, 2);
        tone(318, 0.045, 'triangle', 0.06, -60, 0.004);
      }, { gap: 0.03 }),
      splash: play(() => {
        hiss(0.32, 1500, 0.34, 0, 0.012); clack(0.26, 2400, 0.16, 0.01, 0.8, -1600, 0.02);
        thump(160, 70, 0.12, 0.1, 0);
        for (let i = 0; i < 3; i++) tone(900 + Math.random() * 900, 0.035, 'sine', 0.04, 500, 0.09 + i * 0.05 + Math.random() * 0.03);   // the drops coming back down
      }, { gap: 0.05, room: 0.1 }),
      // A grenade, a present, a rocket: the crack, the pressure in the chest, the roar with debris in it, the roll-off.
      boom: play(() => {
        clack(0.035, 2800, 0.55, 0, 0.6); hiss(0.04, 7000, 0.2, 0);
        thump(150, 38, 0.85, 0.5, 0); thump(95, 30, 0.6, 0.22, 0.03, 'triangle');
        hiss(0.95, 340, 0.6, 0.005); clack(0.55, 700, 0.36, 0.01, 0.6, -450);
        hiss(0.5, 150, 0.3, 0.3);
      }, { gap: 0.05, room: 0.4 }),
      // distant rolling thunder (the HALO descent, task 129): slow-swelling multi-stage storm roll (no sharp 0ms bass thump)
      thunder: play(() => {
        hiss(0.35, 1400, 0.055, 0, 0.08);                         // soft distant lightning crackle
        hiss(2.4, 210, 0.22, 0.08, 0.28);                         // primary rolling storm swell
        hiss(2.8, 115, 0.19, 0.42, 0.55);                         // deep sub-rumble rolling away
        hiss(1.8, 280, 0.09, 0.65 + Math.random() * 0.45, 0.35);  // trailing sky echo
      }, { gap: 0.9, jit: 0.08, room: 0.65 }),
      shot: play(() => {
        clack(0.03, 3000, 0.5, 0, 0.7); hiss(0.025, 6500, 0.2, 0);
        thump(190, 70, 0.11, 0.3, 0); hiss(0.2, 1100, 0.22, 0.01);
      }, { gap: 0.03, room: 0.3 }),
      // Task 178: a guard's rifle (the crack, the thump of it, the report rolling away), the click as he takes aim,
      // Santa going down, and the bag's rebirth.
      gunshot: play(() => {
        clack(0.032, 3600, 0.72, 0, 0.55); hiss(0.035, 7800, 0.30, 0);
        thump(235, 54, 0.16, 0.44, 0); tone(145, 0.08, 'square', 0.14, -95, 0, 720);
        hiss(0.32, 980, 0.30, 0.012); clack(0.24, 1550, 0.18, 0.018, 0.65, -900);
      }, { gap: 0.03, room: 0.42 }),
      whiz: play(() => {
        hiss(0.09, 4400, 0.22, 0, -2800);
        tone(1750, 0.075, 'triangle', 0.09, -980, 0, 2600);
      }, { gap: 0.06, jit: 0.12 }),
      aim: play(() => { clack(0.018, 2900, 0.9, 0, 3); clack(0.022, 1900, 0.9, 0.07, 3); thump(300, 180, 0.03, 0.07, 0.07); }, { gap: 0.1 }),
      santadown: play(() => { tone(330, 0.5, 'triangle', 0.2, -200, 0); tone(165, 0.9, 'sine', 0.22, -110, 0.35); hiss(0.4, 500, 0.12, 0.9); }, { gap: 0.5, jit: 0, room: 0.25 }),
      rebirth: play(() => {
        hiss(0.5, 700, 0.15, 0, 0.08); clack(0.5, 500, 0.16, 0, 0.8, 1800, 0.2);
        for (let i = 0; i < 5; i++) ring(440 * Math.pow(1.26, i), 0.3, 0.1, 0.25 + i * 0.13, BAR);
      }, { gap: 0.5, jit: 0, room: 0.25 }),
      bite: play(() => { clack(0.035, 2000, 0.6, 0, 1.6); thump(260, 110, 0.09, 0.22, 0); tone(300, 0.08, 'sawtooth', 0.12, -150, 0, 1100); hiss(0.08, 1500, 0.14, 0.01); }, { gap: 0.05 }),
      hurt: play(() => { tone(160, 0.25, 'sawtooth', 0.16, -80, 0, 700); thump(180, 80, 0.14, 0.2, 0); hiss(0.05, 1400, 0.14, 0); }, { gap: 0.08 }),
      stamp: play(stampIt, { gap: 0.1, room: 0.2 }),
      // Steel on steel: the tick of contact and the blade ringing.
      parry: play(() => { clack(0.012, 4200, 0.4, 0, 2); ring(1750, 0.34, 0.14, 0, PLATE); tone(2600, 0.3, 'sine', 0.04, 0, 0.03); }, { gap: 0.05, room: 0.2 }),
      block: play(() => { thump(170, 85, 0.12, 0.3, 0); clack(0.03, 700, 0.4, 0, 1.2); tone(110, 0.1, 'square', 0.08, -30, 0, 420); }, { gap: 0.04 }),
      windup: play(() => { tone(220, 0.15, 'sawtooth', 0.08, 120, 0, 1500); tone(110, 0.15, 'triangle', 0.05, 60, 0); }, { gap: 0.05 }),
      kickIt: play(() => { thump(150, 60, 0.2, 0.42, 0); hiss(0.12, 700, 0.3, 0); clack(0.03, 1000, 0.3, 0, 1); }, { gap: 0.04 }),
      heal: play(() => { ring(660, 0.2, 0.13, 0, BAR); ring(990, 0.34, 0.13, 0.08, BAR); }, { gap: 0.08, jit: 0 }),
      intel: play(() => { clack(0.03, 2600, 0.1, 0, 1.5, -900); ring(880, 0.2, 0.12, 0, BAR); ring(1320, 0.4, 0.12, 0.1, BAR); }, { gap: 0.08, jit: 0 }),
      phase: safe(setDrone),
      boxkick: play(() => { thump(140, 58, 0.18, 0.4, 0); hiss(0.15, 900, 0.3, 0); clack(0.06, 500, 0.3, 0, 1.2); }, { gap: 0.05 }),
      // A cookie going: four bites, each a snap and the crumbs after it.
      munch: play(() => {
        for (let i = 0; i < 4; i++) {
          const t = i * 0.12 + Math.random() * 0.02;
          clack(0.03, 2200 + Math.random() * 900, 0.36, t, 1.6); hiss(0.055, 1300, 0.3, t);
          clack(0.012, 3800, 0.2, t + 0.035 + Math.random() * 0.02, 3);
        }
      }, { gap: 0.3 }),
      puddle: play(() => { hiss(0.09, 2200, 0.2, 0, 0.006); tone(520, 0.05, 'sine', 0.07, -200, 0.02); tone(1100, 0.03, 'sine', 0.03, 400, 0.05); }, { gap: 0.08 }),
      // A guard making for the alarm panel: one short low pulse, a step down (playtest 8: was an 880/660 Hz pip-pip).
      runalarm: play(() => { klaxon(131, 175, 0.2, 0.05, 0); klaxon(117, 147, 0.24, 0.045, 0.24); }, { gap: 0.3, jit: 0 }),
      // The alarm on the wall (camera, laser, panel; hazards.js / stealth.js): a ship's klaxon, three heavy whoops with a
      // thump of the hull under the first. Playtest 8 (14:10): it was eight hammer strokes on a 1180 Hz gong, 80 ms apart,
      // which is exactly an alarm clock's bell; before that eight square-wave beeps.
      alarmbell: play(() => {
        for (let i = 0; i < 3; i++) klaxon(98, 147, 0.5, 0.075, i * 0.58);
        thump(90, 45, 0.35, 0.18, 0);
      }, { gap: 1.2, jit: 0, room: 0.2 }),
      // Task 165: the winch runs the gangplank out (~1.5 s): ratchet clicks speeding up, a wooden rumble, a thunk on the hull.
      gangplank: play(() => {
        for (let i = 0, t = 0; t < 1.35; i++, t += Math.max(0.05, 0.13 - i * 0.006)) { clack(0.022, 1500 + (i % 2) * 260, 0.3, t, 5); hiss(0.02, 4200, 0.05, t); }
        hiss(1.3, 300, 0.14, 0.05, 0.1); tone(70, 1.3, 'triangle', 0.1, 25, 0.05);
        thump(150, 62, 0.24, 0.4, 1.45); hiss(0.14, 900, 0.3, 1.45); clack(0.05, 420, 0.3, 1.46, 1.5);
      }, { gap: 1, room: 0.2 }),
      // Task 175: the nose toggled (a relay: two hard clicks and a buzz), and the lights dying at the console.
      relay: play(() => {
        clack(0.014, 2700, 1.0, 0, 3); hiss(0.02, 3500, 0.12, 0); thump(420, 240, 0.02, 0.1, 0);
        clack(0.012, 2000, 0.85, 0.045, 3); tone(120, 0.06, 'sawtooth', 0.07, 0, 0.05, 520);
      }, { gap: 0.06 }),
      powerdown: play(() => {
        thump(140, 60, 0.25, 0.32, 0); clack(0.05, 800, 0.4, 0, 1); hiss(0.12, 900, 0.25, 0);                                          // the breaker's clunk
        tone(240, 1.4, 'sawtooth', 0.09, -200, 0.05, 900); tone(120, 1.6, 'sawtooth', 0.07, -90, 0.05, 420); tone(60, 1.5, 'sine', 0.07, -30, 0.05);   // everything winding down
        for (let i = 0; i < 4; i++) clack(0.012, 3000, 0.16, 0.4 + i * 0.23 + Math.random() * 0.1, 5);                               // tubes ticking out
      }, { gap: 0.6, room: 0.25 }),
      // Task 179: RUDOLF, the chest lamp. Its first light in the dark: a capacitor whine climbing, a soft
      // click, a low glow tone settling. rudolfTick: one keystroke of the acronym card typing out.
      rudolf: play(() => {
        tone(320, 0.55, 'sine', 0.05, 1500, 0); tone(640, 0.5, 'sine', 0.025, 2600, 0.02);
        clack(0.014, 2600, 0.3, 0.56, 4); hiss(0.03, 4000, 0.06, 0.56);
        tone(110, 1.3, 'triangle', 0.09, -8, 0.58); tone(220, 1.1, 'sine', 0.035, 0, 0.6);
      }, { gap: 0.5, jit: 0, room: 0.2 }),
      rudolfTick: play(() => { clack(0.012, 2300 + Math.random() * 700, 0.18, 0, 3); tone(420, 0.012, 'sine', 0.02, -120, 0); }, { gap: 0.02, jit: 0 }),
      hatch: play(() => {
        thump(190, 90, 0.15, 0.24, 0); clack(0.03, 900, 0.3, 0, 1.4);
        clack(0.22, 700, 0.2, 0.05, 2.2, 600, 0.05);                       // the hinge
        thump(150, 70, 0.2, 0.28, 0.35); ring(240, 0.25, 0.05, 0.35, PLATE);
      }, { gap: 0.3, room: 0.2 }),
      stairs: play((up) => {
        for (let i = 0; i < 3; i++) {
          const t = i * 0.085, f = up ? 145 + i * 26 : 195 - i * 24;
          tone(f, 0.055, 'triangle', 0.14, -45, t);
          hiss(0.035, 950, 0.06, t); clack(0.012, 700, 0.08, t, 2);
        }
      }, { gap: 0.15 }),
      grab: play(() => { thump(200, 110, 0.1, 0.3, 0); hiss(0.08, 900, 0.15, 0); clack(0.07, 1300, 0.14, 0.01, 1, -500); }, { gap: 0.06 }),
      breakfree: play(() => { clack(0.14, 1200, 0.55, 0, 1, 1400, 0.01); hiss(0.15, 1600, 0.2, 0); tone(300, 0.15, 'triangle', 0.17, 200, 0.05, 1600); }, { gap: 0.08 }),
      bag: play(() => { hiss(0.3, 700, 0.28, 0, 0.02); clack(0.2, 500, 0.2, 0, 0.9, -250, 0.03); thump(150, 70, 0.2, 0.16, 0.12); tone(220, 0.2, 'triangle', 0.12, -120, 0.15); }, { gap: 0.15 }),
      poof: play(() => {
        hiss(0.6, 600, 0.3, 0, 0.02); clack(0.4, 900, 0.16, 0, 0.8, 1600, 0.06); tone(880, 0.3, 'sine', 0.05, -400, 0.1);
        for (let i = 0; i < 3; i++) ring(2400 + i * 520, 0.16, 0.012, 0.12 + i * 0.07, BAR);   // a little frost in it
      }, { gap: 0.1, room: 0.2 }),

      // ---------------------------------------------------------- weapons
      // The candy cane shotgun (port3d/fps.js). The blast is only the blast: the pump's two clicks used to be baked
      // into its tail at fixed times; now fps.js plays pumpBack and pumpFwd when the forend really moves.
      shotgun: play(() => {
        hiss(0.05, 7000, 0.26, 0); clack(0.06, 2600, 0.3, 0, 0.8);                           // the crack
        hiss(0.24, 1500, 0.36, 0); hiss(0.45, 420, 0.22, 0.015);                            // the blast, and its boom rolling off
        tone(150, 0.07, 'square', 0.12, -95, 0, 700);                                       // the punch
        thump(165, 52, 0.3, 0.46, 0); tone(44, 0.34, 'triangle', 0.16, -12, 0.02);          // the thump in the chest
      }, { gap: 0.05, room: 0.34 }),
      // CHK: the forend yanked back. A latch tick, the slide scraping down the tube, the stop at the back.
      pumpBack: play(() => {
        tone(1900, 0.018, 'square', 0.09, -900, 0); clack(0.03, 3400, 0.3, 0, 2.5);
        clack(0.075, 1500, 0.28, 0.012, 1.4, -700);
        tone(210, 0.05, 'triangle', 0.2, -90, 0.05); clack(0.03, 2600, 0.22, 0.052, 3);
      }, { gap: 0.04, jit: 0.02 }),
      // -CHAK: slammed home. The slide running forward, the bolt locking up, and the weight of it.
      pumpFwd: play(() => {
        clack(0.05, 1200, 0.26, 0, 1.2, 900);
        clack(0.045, 2900, 0.36, 0.035, 2.2); hiss(0.06, 1800, 0.18, 0.035); tone(1500, 0.02, 'square', 0.09, -600, 0.035);
        tone(130, 0.09, 'triangle', 0.38, -60, 0.035); tone(95, 0.12, 'sine', 0.26, -35, 0.04);
      }, { gap: 0.04, jit: 0.02 }),
      // A shell thumbed up into the tube: a hollow knock, the gate's click, the latch catching. i: 0, 1, 2 (each a little higher).
      shellLoad: play((i = 0) => {
        const k = 1 + 0.09 * Math.max(0, Math.min(4, i));
        tone(330 * k, 0.07, 'sine', 0.3, -120 * k, 0); tone(165 * k, 0.09, 'triangle', 0.22, -50, 0);
        clack(0.022, 2300 * k, 0.24, 0, 3);
        clack(0.03, 3800 * k, 0.12, 0.05, 4); tone(990 * k, 0.03, 'square', 0.045, 0, 0.05);
      }, { gap: 0.04, jit: 0.012 }),
      // The one-handed flip: the barrel whirring round through the air, then the catch (steel and brass in a glove).
      spinCock: play(() => {
        clack(0.36, 480, 0.2, 0, 0.9, 1500, 0.14); tone(230, 0.32, 'sine', 0.06, 420, 0);
        for (let i = 0; i < 3; i++) clack(0.1, 700 + i * 260, 0.15, 0.03 + i * 0.1, 1.1, 500, 0.04);   // the barrel going by: whup, whup, whup
        clack(0.035, 3600, 0.36, 0.37, 2.5); tone(2500, 0.05, 'triangle', 0.11, -800, 0.37); tone(1250, 0.09, 'triangle', 0.09, 0, 0.375);
        tone(160, 0.08, 'triangle', 0.28, -70, 0.37);
      }, { gap: 0.2, jit: 0.02 }),
      // The Silent Night, Santa's silenced .22 (port3d/combat.js). Quiet on purpose: it has to sit under a footstep.
      // pistol: the suppressed pfft (a short band of air falling away, no crack), the slide's snick out and back, and
      // the brass ticking twice on the deck. (Playtest 2: "felt great". The recipe is as it was; only the pitch moves a hair.)
      pistol: play(() => {
        clack(0.07, 2300, 0.26, 0, 0.9, -1500); hiss(0.085, 1300, 0.2, 0); tone(165, 0.05, 'sine', 0.1, -85, 0, 500);   // pfft
        clack(0.016, 4200, 0.15, 0.045, 3.5); tone(2100, 0.012, 'square', 0.035, -700, 0.047);                        // snick: the slide back
        clack(0.014, 3200, 0.12, 0.078, 4);                                                                           // and home
        tone(3300, 0.045, 'sine', 0.03, -300, 0.27); tone(4000, 0.03, 'sine', 0.018, -250, 0.345);                    // the casing: tick, tick
      }, { jit: 0.015 }),
      // pistolEmpty: the hammer falling on nothing. One dry click, steel on steel, and a dull knock under it.
      pistolEmpty: play(() => { clack(0.02, 3600, 0.22, 0, 4); tone(1700, 0.014, 'square', 0.06, -500, 0); tone(240, 0.03, 'triangle', 0.08, -80, 0.004); }, { gap: 0.05, jit: 0.015 }),
      // A flare, and Rudolph's nose going off: it lights, then the rush of it.
      flare: play(() => {
        clack(0.03, 2400, 0.4, 0, 1); thump(260, 120, 0.08, 0.14, 0);
        clack(0.5, 900, 0.4, 0, 0.8, 3200, 0.04); hiss(0.5, 3000, 0.16, 0.02, 0.05);
        tone(300, 0.3, 'sawtooth', 0.13, 500, 0, 1800);
      }, { gap: 0.1, room: 0.2 }),
      // Hits, one per attack (task 61), and the whiff of a miss. Each is a slap on top of a drum.
      hitpunch: play(() => { thump(210, 82, 0.09, 0.36, 0); clack(0.045, 1700, 0.6, 0, 0.8); hiss(0.05, 2600, 0.22, 0); }, { gap: 0.03 }),
      hitfinisher: play(() => {
        thump(170, 50, 0.24, 0.54, 0); clack(0.06, 1500, 0.5, 0, 0.7); hiss(0.12, 1900, 0.4, 0);
        tone(95, 0.16, 'square', 0.16, -55, 0, 380); thump(90, 40, 0.25, 0.3, 0.02);
      }, { gap: 0.04, room: 0.18 }),
      hitkick: play(() => { thump(150, 55, 0.22, 0.46, 0); clack(0.05, 1000, 0.55, 0, 0.8); hiss(0.1, 1200, 0.3, 0); }, { gap: 0.03, room: 0.1 }),
      hitthrow: play(() => { thump(120, 42, 0.32, 0.5, 0); hiss(0.25, 700, 0.45, 0.02); clack(0.07, 600, 0.4, 0.01, 0.9); tone(120, 0.1, 'square', 0.1, -60, 0.05, 420); }, { gap: 0.04, room: 0.2 }),
      // Hard candy on a skull: a sharp tok, and the cane ringing in the hand.
      hitcane: play(() => {
        clack(0.03, 2600, 0.8, 0, 1.4); hiss(0.03, 5000, 0.16, 0);
        ring(1250, 0.12, 0.14, 0, BAR); thump(240, 120, 0.07, 0.24, 0);
      }, { gap: 0.03 }),
      hitsling: play(() => { thump(330, 130, 0.06, 0.28, 0); clack(0.03, 1700, 0.6, 0, 1.2); hiss(0.05, 3000, 0.14, 0.005); }, { gap: 0.03 }),
      hitchoke: play(() => { tone(200, 0.2, 'sine', 0.15, -120, 0); clack(0.16, 600, 0.12, 0, 1.5, -200, 0.04); }, { gap: 0.1 }),
      whiff: play(() => { tone(700, 0.1, 'sine', 0.05, -450, 0); clack(0.12, 1900, 0.3, 0, 1.2, -1300, 0.02); hiss(0.1, 1600, 0.06, 0); }, { gap: 0.04 }),
      // The sack (task 131): the swing, a cartoon bonk from behind, a loaded sack landing.
      // (task 181: louder and longer, a low body under the air so the sack sounds like it weighs something)
      swoosh: play((heavy) => {
        hiss(heavy ? 0.46 : 0.34, heavy ? 800 : 1300, heavy ? 0.5 : 0.4, 0); hiss(heavy ? 0.3 : 0.22, heavy ? 2200 : 3000, 0.22, 0.12);
        tone(heavy ? 120 : 190, 0.3, 'sine', heavy ? 0.22 : 0.16, heavy ? -70 : -100, 0.04); tone(heavy ? 70 : 95, 0.22, 'triangle', heavy ? 0.2 : 0.12, 40, 0.16);
      }, { gap: 0.06 }),
      bonk: play(() => { tone(520, 0.09, 'square', 0.2, -260, 0, 1800); thump(230, 100, 0.14, 0.34, 0); for (let i = 0; i < 3; i++) tone(1800 + i * 300, 0.07, 'sine', 0.06, 400, 0.12 + i * 0.09); }, { gap: 0.05 }),
      slam: play(() => { thump(120, 40, 0.4, 0.56, 0); hiss(0.3, 600, 0.45, 0); clack(0.07, 800, 0.4, 0, 0.8); tone(110, 0.16, 'square', 0.14, -70, 0.02, 420); }, { gap: 0.05, room: 0.2 }),
      // The lob: something heavy going up and over, the air opening as it comes.
      lob: play(() => { clack(0.28, 500, 0.5, 0, 0.9, 1100, 0.09); hiss(0.25, 1400, 0.14, 0, 0.05); tone(150, 0.22, 'sine', 0.07, 120, 0); }, { gap: 0.05 }),
      // Glass: a camera's lens, an ornament, a drone. The crack, the shards each ringing at their own pitch, the tinkle after.
      smash: play(() => {
        clack(0.025, 3200, 0.6, 0, 0.9); hiss(0.3, 3000, 0.26, 0); thump(300, 160, 0.05, 0.12, 0);
        for (let i = 0; i < 6; i++) tone(2300 + Math.random() * 3600, 0.05 + Math.random() * 0.09, 'sine', 0.045, 200, 0.01 + Math.random() * 0.13);
        clack(0.2, 4400, 0.14, 0.05, 1.2, -1600);
      }, { gap: 0.04, room: 0.22 }),

      // ---------------------------------------------------------- Doom Room feedback
      // Arcade hit confirms and squad tells (port3d/guns.js and the FPS lanes call these as sfx.fpsX?.()). The gaps
      // also swallow a second caller in the same frame, so a shotgun's pellets are one hit, not seven stacked.
      // A round landing: a low-mid thud and a short snap. power 0..1 makes it fatter and brighter.
      fpsHit: play((power = 0) => {
        const p = clamp01(power);
        thump(155, 62, 0.09, 0.34 + 0.1 * p, 0);
        clack(0.022, 2400, 0.34 + 0.2 * p, 0, 0.9);
        if (p > 0) hiss(0.06, 800 + 1200 * p, 0.2 * p, 0.004);
      }, { gap: 0.045, jit: 0.05, room: 0.08 }),
      // A weak point: a bright two-partial ding over a tight crunch.
      fpsCrit: play(() => {
        tone(1320, 0.18, 'sine', 0.13, 0, 0); tone(1760, 0.17, 'sine', 0.09, 0, 0.004); ring(1320, 0.18, 0.04, 0, BAR);
        clack(0.032, 1800, 0.5, 0, 0.8); hiss(0.035, 3200, 0.18, 0); thump(200, 80, 0.07, 0.26, 0);
      }, { gap: 0.045, jit: 0.012, room: 0.14 }),
      // Plate: the tick of contact, then the ricochet singing off downward (tink-zing).
      fpsArmor: play(() => {
        clack(0.01, 5200, 0.3, 0, 3);
        clack(0.14, 2400, 1.3, 0, 14, -1450);
        tone(2400, 0.14, 'sine', 0.08, -1450, 0); tone(3390, 0.07, 'sine', 0.03, -2050, 0);
      }, { gap: 0.045, jit: 0.06, room: 0.18 }),
      // He's down: a sub punch, and a crisp click just after it to confirm.
      fpsKill: play(() => {
        thump(110, 42, 0.16, 0.55, 0); thump(220, 90, 0.06, 0.2, 0, 'triangle');
        clack(0.014, 3200, 0.45, 0, 2.5);
        clack(0.012, 4200, 0.3, 0.055, 3.5); tone(1500, 0.022, 'triangle', 0.08, -500, 0.055);
      }, { gap: 0.045, jit: 0.02, room: 0.12 }),
      // A merc lining up: a squelch and two quick blips going up. Kept quiet: several can be aiming at once.
      fpsTelegraph: play(() => {
        clack(0.018, 1700, 0.14, 0, 1.4);
        tone(780, 0.045, 'triangle', 0.06, 60, 0.012, 2400); tone(1180, 0.055, 'triangle', 0.06, 0, 0.072, 2800);
      }, { gap: 0.2, jit: 0 }),
      // A merc dropping or cutting sideways: cloth going down, then the boot scuffing.
      fpsDuck: play(() => {
        clack(0.12, 1500, 0.42, 0, 1, -1100, 0.018);
        clack(0.045, 620, 0.26, 0.07, 1.4, -260); thump(150, 80, 0.06, 0.09, 0.075);
      }, { gap: 0.18, jit: 0.08, room: 0.1 }),
      // The room is clear: three low brass stabs up a minor chord, the last one held, a drum under each.
      fpsRoomClear: play(() => {
        for (const [hz, t, dur] of [[110, 0, 0.14], [130.8, 0.13, 0.14], [164.8, 0.26, 0.29]]) {
          tone(hz, dur, 'sawtooth', 0.12, 0, t, 1500); tone(hz * 1.008, dur, 'sawtooth', 0.1, 0, t, 1500);
          tone(hz * 2, dur * 0.8, 'sawtooth', 0.05, 0, t, 2400); tone(hz / 2, dur, 'sine', 0.14, 0, t);
          thump(120, 45, 0.11, 0.26, t); clack(0.016, 2600, 0.18, t, 2);
        }
      }, { gap: 1, jit: 0, room: 0.22 }),

      // ---------------------------------------------------------- the chopper
      // Cut hard on 2026-11-28 (playtest 2: "way too loud/shrill"). This pass keeps every one of them under 2 kHz and
      // gives the hits their weight back from below, not from above: a drum under each, and the room.
      rotor: play(() => { for (let i = 0; i < 10; i++) tone(52, 0.07, 'sawtooth', 0.3, -15, i * 0.1, 260); }, { gap: 0.5, jit: 0.01 }),
      heliMotor: safe(heliMotor), heliMotorStop: safe(heliMotorStop),
      helisawwarn: play(() => {
        tone(240, .22, 'triangle', .1, 160, 0, 950); tone(380, .27, 'triangle', .08, 200, .16, 1100);
        clack(.3, 550, .16, .08, 1.8, 420, .035); thump(120, 70, .3, .08, .08);
      }, { gap: 0.3, room: 0.15 }),
      helisawpass: play(() => {
        clack(.31, 1450, .17, 0, 1.4, -750); tone(82, .23, 'triangle', .15, -38, 0, 520); clack(.2, 380, .2, .02, 1, -180, .03);
      }, { gap: 0.15, room: 0.15 }),
      helihit: play(() => {
        thump(140, 45, .43, .36, 0); clack(.18, 860, .3, 0, .95, -400); ring(420, .3, .06, 0, PLATE);
        for (let i = 0; i < 3; i++) clack(.095, 1650 - i * 380, .16 - i * .035, .08 + i * .079, 2.0, -380);
      }, { gap: 0.08, room: 0.28 }),
      helicrash: play(() => {
        thump(150, 36, .87, .44, 0); hiss(.59, 620, .4, .02);
        clack(.42, 1400, .3, .07, 1.65, -980); clack(.29, 960, .18, .29, 1.6, -560);
        tone(84, .54, 'triangle', .2, -52, .26, 460); ring(260, .6, .05, .05, PLATE);
        hiss(.8, 260, .3, .3);
      }, { gap: 0.3, room: 0.4 }),
      // Ten rounds walking across the deck: each is a round going into wood (a thud and its splinter), not a rattle.
      strafe: play(() => {
        for (let i = 0; i < 10; i++) {
          const t = i * .07;
          clack(.041, 1120 + i % 3 * 130, .26, t, .9, -620);
          thump(170, 72, .07, .16, t);
          if (i % 2 === 0) clack(.043, 2100, .1, t + .035, 2.2, -700);
        }
      }, { gap: 0.3, room: 0.2 }),
      // Task 177, the Yachtmaster's fight (port3d/boss.js). The bat: a heavy whoosh, then a crack when it connects.
      batswing: play(() => { hiss(0.2, 1100, 0.2, 0, 0.03); clack(0.18, 600, 0.3, 0, 0.9, 900, 0.06); tone(210, 0.16, 'sine', 0.06, -130, 0.02); }, { gap: 0.08 }),
      batcrack: play(() => {
        clack(0.03, 2300, 0.8, 0, 1.2); hiss(0.05, 4200, 0.25, 0);
        ring(640, 0.12, 0.16, 0, BAR); thump(230, 95, 0.14, 0.38, 0.003);   // ash on steel: the wood's own note, and the weight
      }, { gap: 0.05, room: 0.25 }),
      // He pulls the pin: the throw's coming. The ring's tink, the spring, the spoon flying off.
      pin: play(() => { clack(0.012, 3400, 0.5, 0, 3); ring(2500, 0.09, 0.07, 0, PLATE); tone(1500, 0.06, 'sine', 0.06, 800, 0.045); ring(1900, 0.12, 0.05, 0.05, PLATE); }, { gap: 0.1 }),
      ping: play(() => { ring(1760, 0.22, 0.15, 0, BAR); clack(0.008, 5000, 0.1, 0, 3); }, { gap: 0.05, jit: 0 }),   // the timing window opens: swing now
      fusetick: play(() => { clack(0.016, 2500, 0.8, 0, 3); tone(1500, 0.025, 'sine', 0.1, -300, 0); }, { gap: 0.04, jit: 0.01 }),
      // A rifle on a steel deck: the hit, and two bounces, each lower and shorter.
      gundrop: play(() => {
        clack(0.03, 2600, 0.6, 0, 1.2); ring(620, 0.14, 0.18, 0, PLATE); hiss(0.08, 5000, 0.14, 0);
        clack(0.02, 2200, 0.4, 0.22, 2); ring(540, 0.1, 0.12, 0.22, PLATE);
        clack(0.016, 2000, 0.26, 0.36, 2); ring(470, 0.08, 0.08, 0.36, PLATE);
      }, { gap: 0.2, room: 0.2 }),
      cratebreak: play(() => {
        thump(170, 70, 0.16, 0.32, 0); clack(0.05, 850, 0.7, 0, 0.9); hiss(0.25, 1500, 0.3, 0);
        for (let i = 0; i < 4; i++) clack(0.03, 1200 + Math.random() * 1500, 0.3, 0.04 + i * 0.045 + Math.random() * 0.02, 2.5);   // the slats
      }, { gap: 0.08, room: 0.2 }),
      // The rocket's charge: a whine rising over `dur` seconds. rocketstop cuts it (the rocket was cancelled, or the fight reset).
      rocketcharge: safe((dur) => {
        const a = audio(); if (!a) return;
        dur = Math.max(0.1, Number(dur) || 1);
        stopWhine(a, 0.03);
        const o = a.createOscillator(), o2 = a.createOscillator(), gain = a.createGain(), t0 = a.currentTime;
        const warm = a.createBiquadFilter();   // a warm low-mid turbine spool, never shrill
        warm.type = 'lowpass'; warm.frequency.setValueAtTime(380, t0); warm.frequency.linearRampToValueAtTime(820, t0 + dur);
        o.type = 'triangle'; o2.type = 'sine';
        o.frequency.setValueAtTime(95, t0); o.frequency.exponentialRampToValueAtTime(360, t0 + dur);
        o2.frequency.setValueAtTime(190, t0); o2.frequency.exponentialRampToValueAtTime(560, t0 + dur);
        gain.gain.setValueAtTime(0.012, t0); gain.gain.linearRampToValueAtTime(0.045, t0 + dur); gain.gain.linearRampToValueAtTime(0, t0 + dur + 0.05);
        o.connect(warm); o2.connect(warm); warm.connect(gain); gain.connect(graph(a).fx);
        o.start(t0); o2.start(t0); o.stop(t0 + dur + 0.08); o2.stop(t0 + dur + 0.08);
        whine = {o, o2, gain, t0, dur};
      }),
      rocketstop: play(() => {
        const a = audio(); if (!a || !whine) return;
        stopWhine(a, 0.06);
        tone(420, 0.16, 'triangle', 0.06, -300, 0, 900);
      }, { jit: 0 }),
      rocketfire: play(() => {
        thump(160, 60, .19, .2, 0); clack(.12, 1850, .2, 0, .85, -950);
        clack(.48, 540, .26, .05, .79, 620, .05); hiss(.53, 780, .18, .045);
      }, { gap: 0.1, room: 0.25 }),
      chopperhit: play(() => { thump(120, 42, 0.5, 0.42, 0); hiss(0.5, 820, 0.36, 0); ring(700, 0.4, 0.08, 0.08, PLATE); clack(0.1, 1300, 0.3, 0, 1); }, { gap: 0.08, room: 0.3 }),

      // ---------------------------------------------------------- hazards
      // A cut laser, a shot-out junction box: the snap, the arc spitting (each spit shorter than the last), the mains under it.
      spark: play(() => {
        clack(0.03, 4200, 0.6, 0, 0.9); tone(2400, 0.06, 'sine', 0.06, -2000, 0);
        for (let i = 0; i < 7; i++) clack(0.02 + Math.random() * 0.03, 2800 + Math.random() * 2200, 0.5 * (1 - i / 9), 0.03 + i * 0.06 + Math.random() * 0.03, 1.5);
        tone(110, 0.55, 'sawtooth', 0.16, -40, 0, 900); tone(165, 0.4, 'square', 0.06, -50, 0, 700);
      }, { gap: 0.06, room: 0.15 }),
      // Task 190, live wires (port3d/hazards.js). k: 0..1, how near Santa is. wireCrackle: the 0.6 s
      // warning (clicks closing up over a rising mains buzz); wireZap: the discharge (a crack, the
      // arc's buzz, a thump); wireShock: it has hold of Santa. (No gap on the first two: each wire calls for its own.)
      wireCrackle: play((k = 1) => {
        tone(100, 0.6, 'sawtooth', 0.04 * k, 24, 0, 800);
        for (let i = 0; i < 10; i++) clack(0.018, 3600 + Math.random() * 2200, 0.3 * k * (0.5 + i / 20), 0.58 * Math.sqrt(i / 10), 2);
      }),
      wireZap: play((k = 1) => {
        clack(0.04, 4500, 0.7 * k, 0, 0.7); hiss(0.3, 3800, 0.18 * k, 0.02);
        tone(2800, 0.05, 'sine', 0.06 * k, -2000, 0);
        tone(110, 0.4, 'sawtooth', 0.16 * k, -30, 0, 1300); thump(110, 50, 0.25, 0.28 * k, 0);
      }, { room: 0.2 }),
      wireShock: play(() => {
        hiss(0.3, 4200, 0.22, 0); tone(90, 0.35, 'square', 0.18, -30, 0, 600); tone(620, 0.3, 'sawtooth', 0.07, -380, 0.02, 1800);
        for (let i = 0; i < 5; i++) clack(0.02, 3800, 0.3, i * 0.055, 2);
      }, { gap: 0.15 }),

      // ---------------------------------------------------------- doors, menus, pickups
      // A lock letting go: the bolt, then two rising chime notes.
      unlocked: play(() => { clack(0.02, 1500, 0.3, 0, 2.5); thump(260, 150, 0.04, 0.1, 0); ring(880, 0.16, 0.12, 0.02, BAR); ring(1320, 0.3, 0.12, 0.11, BAR); }, { gap: 0.1, jit: 0 }),
      // Refused: two dull buzzes with the handle's rattle on each.
      locked: play(() => { for (const t of [0, 0.16]) { tone(150, 0.12, 'square', 0.2, 0, t, 650); tone(75, 0.12, 'sine', 0.12, 0, t); clack(0.02, 900, 0.2, t, 2); } }, { gap: 0.25, jit: 0 }),
      tick: play(() => { clack(0.018, 1800, 0.3, 0, 3); tone(1100, 0.03, 'sine', 0.045, -200, 0); }, { gap: 0.03, jit: 0.015 }),
      // The save, the checkpoint, an ornament going on: three notes up a glockenspiel, the last left to ring.
      checkpoint: play(() => { ring(660, 0.22, 0.09, 0, BAR); ring(880, 0.22, 0.09, 0.1, BAR); ring(1100, 0.5, 0.1, 0.2, BAR); ring(2200, 0.3, 0.02, 0.2, BAR); }, { gap: 0.12, jit: 0, room: 0.2 }),

      // ---------------------------------------------------------- the death cinematics
      // port3d/fx/death_*.js ask for each of these by name (S.sfx(cue, fallback)) and, until 2026-11-29, got the
      // fallback every time: a hat landing was a menu tick, a cough was the gift box. One sound per beat now.
      deathBlast: play(() => {   // the grenade that got him, at arm's length
        clack(0.03, 3200, 0.7, 0, 0.6); hiss(0.035, 8000, 0.24, 0);
        thump(170, 36, 0.9, 0.5, 0); hiss(1.0, 380, 0.6, 0.005); clack(0.5, 800, 0.36, 0.01, 0.6, -500);
        tone(2900, 0.9, 'sine', 0.012, -200, 0.12);   // the ears, ringing
      }, { gap: 0.2, room: 0.45 }),
      deathFall: play(() => {   // a big man in a red suit hitting the deck (under the recorded sack hit, when it's loaded)
        thump(115, 38, 0.42, 0.34, 0); hiss(0.3, 520, 0.32, 0); clack(0.06, 700, 0.3, 0, 0.8);
        hiss(0.35, 1800, 0.07, 0.05, 0.05); ring(2900, 0.2, 0.006, 0.06, SLEIGH);   // the dust, and one bell on his belt
      }, { gap: 0.2, room: 0.25 }),
      deathSizzle: play(() => {
        hiss(0.9, 4200, 0.07, 0, 0.04);   // lowpassed, not a band: a sizzle with no whistle in it
        for (let i = 0; i < 9; i++) clack(0.012 + Math.random() * 0.02, 2200 + Math.random() * 1800, 0.24 * (1 - i / 12), Math.random() * 0.75, 4);
      }, { gap: 0.3 }),
      deathCough: play(() => {   // soot: two coughs, the second smaller
        for (const [t, v] of [[0, 1], [0.21, 0.7]]) { clack(0.11, 850, 0.5 * v, t, 1.3, -300, 0.012); hiss(0.09, 2400, 0.1 * v, t, 0.01); thump(210, 130, 0.07, 0.1 * v, t); }
      }, { gap: 0.3, jit: 0.05 }),
      deathKneel: play(() => { thump(170, 72, 0.14, 0.26, 0); hiss(0.09, 800, 0.18, 0); clack(0.012, 800, 0.16, 0, 2); }, { gap: 0.1 }),
      deathRotor: play(() => {   // a second of the chopper standing off overhead
        for (let i = 0; i < 10; i++) { tone(52, 0.07, 'sawtooth', 0.22, -15, i * 0.1, 260); clack(0.06, 320, 0.1, i * 0.1, 0.8); }
        hiss(1.0, 420, 0.07, 0, 0.1);
      }, { gap: 0.5, jit: 0.01 }),
      deathLock: play(() => { clack(0.016, 2900, 0.7, 0, 3); tone(880, 0.07, 'triangle', 0.12, 0, 0.03, 2400); tone(1175, 0.12, 'triangle', 0.12, 0, 0.11, 2600); }, { gap: 0.2, jit: 0 }),
      deathFound: play(() => { ring(1568, 0.3, 0.08, 0, BAR); thump(140, 70, 0.3, 0.12, 0); tone(196, 0.4, 'triangle', 0.07, -30, 0, 700); }, { gap: 0.2, jit: 0, room: 0.2 }),
      deathBowler: play(() => { clack(0.14, 1300, 0.28, 0, 1, 800, 0.03); ring(2100, 0.2, 0.05, 0.07, BAR); }, { gap: 0.2 }),   // he tips his hat: felt, and a glint
      deathBowlerOn: play(() => { thump(300, 160, 0.05, 0.12, 0); hiss(0.05, 1200, 0.14, 0); }, { gap: 0.1 }),
      deathSnarl: play(() => growlIt(9, 0.2), { gap: 0.2, jit: 0.05 }),
      deathBite: play(() => {
        clack(0.03, 2100, 0.7, 0, 1.6); thump(250, 95, 0.11, 0.3, 0); hiss(0.09, 1400, 0.2, 0.01);
        growlIt(3, 0.1);
      }, { gap: 0.08, jit: 0.05, room: 0.1 }),
      deathWorry: play(() => {   // the dog shaking it: cloth going one way then the other, and the growl through it
        for (let i = 0; i < 5; i++) clack(0.07, 900, 0.3, i * 0.085, 1, i % 2 ? 700 : -400, 0.015);
        growlIt(10, 0.13);
      }, { gap: 0.3, jit: 0.05 }),
      deathHatPop: play(() => { tone(380, 0.07, 'sine', 0.16, 520, 0); clack(0.012, 1500, 0.3, 0, 2); clack(0.14, 1200, 0.16, 0.02, 1, 900, 0.03); }, { gap: 0.1 }),
      deathPaws: play(() => { thump(480, 240, 0.025, 0.1, 0); clack(0.008, 2600, 0.16, 0.004, 3); }, { gap: 0.05, jit: 0.08 }),
      deathHatFlip: play(() => { for (let i = 0; i < 3; i++) clack(0.09, 700 + i * 180, 0.26, i * 0.1, 1.1, 400, 0.04); }, { gap: 0.2 }),
      deathHatLand: play(() => { thump(260, 130, 0.05, 0.14, 0); hiss(0.05, 900, 0.16, 0); }, { gap: 0.08 }),
      deathBagPunch: play(() => { thump(135, 66, 0.12, 0.34, 0); hiss(0.07, 420, 0.4, 0); }, { gap: 0.05, jit: 0.07 }),   // from inside the sack
      deathStamp: play(stampIt, { gap: 0.1, room: 0.3 }),
      deathBagPop: play(() => {
        thump(320, 90, 0.1, 0.3, 0); clack(0.02, 1800, 0.5, 0, 1.2); hiss(0.5, 700, 0.3, 0.01, 0.02);
        for (let i = 0; i < 4; i++) ring(1800 + i * 430, 0.2, 0.02, 0.05 + i * 0.06, BAR);
      }, { gap: 0.2, room: 0.25 }),
      deathLand: play(() => { thump(165, 68, 0.14, 0.34, 0); clack(0.02, 900, 0.4, 0, 1.5); hiss(0.08, 900, 0.2, 0); ring(2700, 0.22, 0.012, 0.01, SLEIGH); }, { gap: 0.1, room: 0.12 }),
      deathDustOff: play(() => { for (let i = 0; i < 3; i++) clack(0.085, 1300, 0.3, i * 0.13, 1.1, i % 2 ? 600 : -500, 0.02); }, { gap: 0.3 }),
      deathExhale: play(() => { clack(0.7, 700, 0.14, 0, 0.8, -300, 0.14); hiss(0.6, 1800, 0.04, 0.02, 0.15); }, { gap: 0.3, jit: 0.04 }),
      deathClang: play(() => {   // a wrench on a skull
        clack(0.02, 3000, 0.7, 0, 1.2); ring(540, 0.55, 0.14, 0, PLATE); thump(210, 95, 0.12, 0.3, 0);
      }, { gap: 0.1, room: 0.3 }),
      deathSpill: play(() => {
        clack(0.1, 1300, 0.3, 0, 1, 900, 0.01);
        for (let i = 0; i < 7; i++) { const t = 0.03 + Math.random() * 0.3; clack(0.014, 1800 + Math.random() * 1800, 0.3, t, 2.5); ring(900 + Math.random() * 900, 0.06, 0.02, t, PLATE); }
      }, { gap: 0.2, room: 0.15 }),
      deathRoll: play(() => { thump(230, 170, 0.025, 0.08, 0); clack(0.012, 1200, 0.14, 0, 2); }, { gap: 0.04, jit: 0.06 }),
      deathLampTick: play(() => { clack(0.012, 2800, 0.4, 0, 3); tone(120, 0.03, 'sawtooth', 0.05, 0, 0, 500); }, { gap: 0.03, jit: 0.04 }),

      // ---------------------------------------------------------- not wired yet
      // Dedicated cues for things that borrow a generic one today (the audit's wiring table says where each goes).
      // Nothing calls them until a caller is changed, so adding them changes nothing by itself.
      knock: play(() => { for (const t of [0, 0.13]) { thump(240, 130, 0.06, 0.2, t); clack(0.012, 1100, 0.4, t, 2.5); tone(410, 0.04, 'triangle', 0.05, -80, t + 0.003); } }, { gap: 0.25, room: 0.12 }),   // knuckles on a bulkhead, twice
      keycard: play(() => { clack(0.05, 2200, 0.2, 0, 1.5, -900, 0.01); tone(1568, 0.05, 'triangle', 0.11, 0, 0.07, 3200); tone(2093, 0.09, 'triangle', 0.11, 0, 0.13, 3600); }, { gap: 0.15, jit: 0 }),   // the swipe, the reader's two beeps
      evidence: play(() => { clack(0.1, 1800, 0.3, 0, 1.1, -700, 0.01); clack(0.07, 2400, 0.2, 0.09, 1.2, 600, 0.01); ring(1175, 0.3, 0.05, 0.12, BAR); }, { gap: 0.15, jit: 0 }),   // paper off a desk, and a quiet note: that one matters
      ornament: play(() => { ring(1320, 0.3, 0.06, 0, BAR); ring(1760, 0.3, 0.06, 0.08, BAR); ring(2640, 0.6, 0.06, 0.16, BAR); clack(0.4, 6000, 0.03, 0.16, 1.5, 2500, 0.1); }, { gap: 0.2, jit: 0, room: 0.3 }),   // glass on a hook: an upgrade
      cookie: play(() => {
        for (let i = 0; i < 2; i++) { const t = i * 0.11; clack(0.03, 2400 + Math.random() * 800, 0.36, t, 1.6); hiss(0.05, 1300, 0.3, t); clack(0.012, 3800, 0.2, t + 0.04, 3); }
        ring(660, 0.2, 0.06, 0.24, BAR); ring(990, 0.34, 0.06, 0.32, BAR);
      }, { gap: 0.3, jit: 0.02 }),   // two bites and the health coming back
      save: play(() => { thump(120, 60, 0.3, 0.1, 0); ring(523, 0.5, 0.06, 0, BAR); ring(659, 0.5, 0.06, 0.12, BAR); ring(784, 0.5, 0.06, 0.24, BAR); ring(1047, 0.9, 0.07, 0.36, BAR); }, { gap: 0.5, jit: 0, room: 0.35 }),   // the chimney: a C major chord laid out, warm
      laserTrip: play(() => { tone(620, 0.1, 'sine', 0.06, -380, 0); clack(0.05, 1800, 0.22, 0, 1.4); klaxon(123, 165, 0.18, 0.05, 0.08); klaxon(123, 165, 0.18, 0.045, 0.28); }, { gap: 0.3, jit: 0 }),   // a beam broken (playtest 8: low pulses, not 988 Hz pips)
      laserOff: play(() => { tone(900, 0.3, 'sine', 0.06, -700, 0); tone(120, 0.3, 'sawtooth', 0.06, -60, 0, 600); clack(0.014, 2400, 0.3, 0.3, 4); }, { gap: 0.2 }),   // the grid winding down
      camLock: play(() => { clack(0.03, 1500, 0.3, 0, 3, 700); klaxon(147, 196, 0.14, 0.045, 0.04); klaxon(147, 196, 0.14, 0.045, 0.2); }, { gap: 0.25, jit: 0 }),   // a lens finding him: the servo, two low pulses (playtest 8: were 1245 Hz pips)
      droneBuzz: play(() => { tone(190, 0.3, 'sawtooth', 0.05, 40, 0, 900); tone(285, 0.3, 'triangle', 0.04, 60, 0, 1400); clack(0.3, 2400, 0.06, 0, 2, 600, 0.05); }, { gap: 0.25 }),   // four small rotors turning to look
      grenadeBounce: play(() => { ring(880, 0.07, 0.1, 0, PLATE); clack(0.014, 2400, 0.5, 0, 2); thump(200, 110, 0.05, 0.16, 0); }, { gap: 0.05, jit: 0.06 }),
      coalThud: play(() => { thump(190, 80, 0.1, 0.3, 0); clack(0.03, 1400, 0.5, 0, 1); hiss(0.12, 2200, 0.1, 0.02); }, { gap: 0.04, jit: 0.05 }),   // a lump of coal landing: the knock, and the grit
      shiv: play(() => { clack(0.06, 4200, 0.3, 0, 1.6, 2600, 0.008); ring(2600, 0.1, 0.03, 0.01, BAR); thump(200, 90, 0.09, 0.26, 0.05); hiss(0.06, 1100, 0.2, 0.05); }, { gap: 0.1 }),   // a sharpened cane: the draw, the strike
    };

    // -------------------------------------------------------- recorded sfx
    //
    // Task 236: the takes Jamie picked by ear, in assets/audio/sfx/. A slot
    // listed in over() below plays its file; if the file is missing or has
    // not loaded, the synth above plays as before. HTMLAudio, not fetch, so
    // it works from file:// like the VO does. #synth in the address turns
    // the files off to compare. Volumes are relative to each other: tune
    // SFX_VOL, not the files. (HTMLAudio does not pass through the limiter
    // above: these are capped by SFX_VOL alone.)
    const SFX_FILES = { alert: 1, huh: 1, jingle_sneak: 4, jingle_run: 2, swing: 1, sack_hit: 1, hurt: 1, pickup: 1, step: 5, dog_growl: 1, dog_bark: 1, body: 1, menu_ho: 3 };
    const SFX_VOL = { alert: 0.48, huh: 0.48, jingle_sneak: 0.25, jingle_run: 0.45, swing: 0.5, sack_hit: 0.8, hurt: 0.7, pickup: 0.4, step: 0.13, dog_growl: 0.6, dog_bark: 0.7, body: 0.7, menu_ho: 0.78 };
    const NO_SAMPLES = typeof location === 'undefined' || typeof Audio === 'undefined' || /[?#&]synth\b/.test(location.search + location.hash);
    const bank = {};   // name -> { els: [Audio], next: index, last: ms }
    let alertAt = -1e9;
    function stopSample(name) {
      const b = bank[name];
      if (!b || !b.playing) return;
      try { b.playing.pause(); b.playing.currentTime = 0; } catch (e) { /* gone */ }
      liveMedia.delete(b.playing); b.playing = null;
    }
    function loadBank() {
      if (NO_SAMPLES || bank.loaded) return;
      bank.loaded = true;
      const dir = (window.WE_ASSET_BASE || '') + 'assets/audio/sfx/';
      for (const [name, n] of Object.entries(SFX_FILES)) {
        const els = [];
        for (let i = 1; i <= n; i++) {
          const el = new Audio(dir + name + (n > 1 ? '_' + i : '') + '.mp3');
          el.preload = 'auto';
          els.push(el);
        }
        bank[name] = { els, next: 0, last: -1e9 };
      }
    }
    // Play the next take of `name`. o: { vol, rate, jitter (+- pitch), gap (s: a
    // second call inside it is swallowed) }. False when there is nothing to play.
    function sample(name, o) {
      if (muted) return true;
      const b = bank[name];
      if (!b) return false;
      o = o || {};
      const el = b.els[b.next % b.els.length];
      if (!el || el.error || el.readyState < 2) return false;
      const now = performance.now();
      if (o.gap && now - b.last < o.gap * 1000) return true;
      b.last = now; b.next++;
      if (o.cut && b.playing) { try { b.playing.pause(); b.playing.currentTime = 0; } catch (e) { /* gone */ } }
      const c = el.cloneNode();
      c.volume = Math.max(0, Math.min(1, (SFX_VOL[name] || 0.5) * (o.vol === undefined ? 1 : o.vol)));
      c.muted = muted;
      c.preservesPitch = false;
      c.playbackRate = (o.rate || 1) * (1 + (Math.random() * 2 - 1) * (o.jitter || 0));
      if (o.cut) b.playing = c;
      liveMedia.add(c);
      c.addEventListener('ended', () => { liveMedia.delete(c); if (b.playing === c) b.playing = null; });
      const pr = c.play();
      if (pr && pr.catch) pr.catch(() => { liveMedia.delete(c); if (b.playing === c) b.playing = null; });
      return true;
    }
    const over = (slot, fn) => {
      const synth = api[slot];
      api[slot] = (...args) => {
        try { if (!NO_SAMPLES && fn(...args)) return; } catch (e) { /* fall through to the synth */ }
        if (synth) synth(...args);
      };
    };
    const unlock0 = api.unlock;
    api.unlock = () => { unlock0(); try { loadBank(); } catch (e) { /* audio is optional */ } };
    const fireAlert = () => {
      stopSample('huh');
      alertAt = performance.now();
      return sample('alert', { gap: 2.5, cut: true });
    };
    // Gaps (2026-11-29): the same reason as play()'s. A sample inside its gap is swallowed, not handed to the synth.
    over('spot', fireAlert);                                      // the Christmas sting is the alert, once (cuts any in-flight huh)
    over('alert', fireAlert);                                     // (was the klaxon)
    over('huh', () => {
      if ((typeof Stealth !== 'undefined' && Stealth.phase === 'alert') || performance.now() - alertAt < 4000) return true;   // never stack "Huh?" over or right after an alert sting
      return sample('huh', { gap: 3.5, cut: true, jitter: 0.04 });
    });
    over('jingle', (level) => sample((level || 0) < 0.5 ? 'jingle_sneak' : 'jingle_run', { vol: 0.5 + 0.5 * (level || 0), jitter: 0.03 }));
    over('swing', () => sample('swing', { jitter: 0.06, gap: 0.06 }));
    over('bonk', () => sample('sack_hit', { jitter: 0.05, gap: 0.05 }));     // the sack swing lands
    over('slam', () => sample('sack_hit', { rate: 0.85, vol: 1.15, jitter: 0.03, gap: 0.05 }));   // the loaded sack, heavier
    over('hurt', () => sample('hurt', { jitter: 0.06, gap: 0.08 }));
    over('heal', () => sample('pickup', { rate: 1.12, jitter: 0.015, gap: 0.08 }));
    over('intel', () => sample('pickup', { jitter: 0.015, gap: 0.08 }));
    // The body in the death cinematics: the recorded hit, slowed to a man's weight, over the synth's drum and dust.
    { const fall = api.deathFall; api.deathFall = () => { try { if (!NO_SAMPLES) sample('sack_hit', { rate: 0.72, vol: 0.9, gap: 0.2 }); } catch (e) { /* optional */ } fall(); }; }
    // New slots (no synth behind them): port3d/play.js calls these.
    api.step = (running, sneaking) => { try { sample('step', { vol: running ? 0.95 : sneaking ? 0.24 : 0.58, rate: running ? 1.06 : sneaking ? 0.92 : 1, jitter: 0.06, gap: 0.09 }); } catch (e) { /* optional */ } };
    api.growl = () => { try { sample('dog_growl', { gap: 2, jitter: 0.04 }); } catch (e) { /* optional */ } };
    api.bark = () => { try { sample('dog_bark', { gap: 1.5, jitter: 0.04 }); } catch (e) { /* optional */ } };
    api.bodyfall = () => { try { setTimeout(() => sample('body', { jitter: 0.08, gap: 0.25 }), 180); } catch (e) { /* optional */ } };
    // Menu selector cue (Jamie, 2026-11-27): cycles through three intense "Ho." reads so stepping through a menu goes "Ho. Ho. Ho."
    api.menuHo = () => {
      try {
        if (!bank.loaded) loadBank();
        if (!NO_SAMPLES && sample('menu_ho', { cut: true, jitter: 0.02 })) return;
      } catch (e) { /* fall through to tick */ }
      if (api.tick) api.tick();
    };
    // Shared Web Audio access + layered demonic vocal synth on the main unlocked SFX mixer (port3d/guns.js & fps.js).
    api.audioCtx = audio;
    api.demonVoice = play((kind = 'growl', opts = {}) => {
      const a = audio();
      if (!a || muted || hushed) return;
      const t0 = a.currentTime;
      const full = opts.full !== false;
      const dist = Math.max(0, opts.distance || 0);
      const gainScale = Math.max(0.22, Math.min(1, opts.gain ?? (1 / (1 + dist * 0.09))));
      const dur = kind === 'death' || kind === 'banish' ? 0.78
        : kind === 'seal' ? 0.56
        : kind === 'attack' ? 0.34
        : kind === 'hit' ? 0.28
        : 0.52;
      const base = (full ? 58 : 74) * (0.93 + Math.random() * 0.14);
      const env = a.createGain();
      const peak = (kind === 'death' || kind === 'seal' || kind === 'attack' ? 0.72 : 0.58) * gainScale;
      env.gain.setValueAtTime(0.001, t0);
      env.gain.exponentialRampToValueAtTime(peak, t0 + 0.032);
      env.gain.exponentialRampToValueAtTime(peak * 0.62, t0 + dur * 0.55);
      env.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      const dest = out(a);
      const pan = typeof a.createStereoPanner === 'function' ? a.createStereoPanner() : null;
      if (pan) { pan.pan.value = Math.max(-0.85, Math.min(0.85, opts.pan || 0)); env.connect(pan).connect(dest); }
      else env.connect(dest);

      const curve = new Float32Array(257);
      for (let i = 0; i < 257; i++) { const x = (i / 128) - 1; curve[i] = Math.tanh(x * 2.4); }
      const drive = a.createWaveShaper(); drive.curve = curve;
      drive.connect(env);

      // Chest sub + jagged throat growl
      const sub = osc(a, 'triangle', base * 0.65);
      const growl = osc(a, 'sawtooth', base);
      const subG = a.createGain(); subG.gain.value = 0.65;
      const grG = a.createGain(); grG.gain.value = 0.85;
      if (kind === 'death' || kind === 'banish' || kind === 'seal') {
        growl.frequency.setValueAtTime(base * 1.65, t0);
        growl.frequency.exponentialRampToValueAtTime(base * 2.4, t0 + dur * 0.18);
        growl.frequency.exponentialRampToValueAtTime(base * 0.48, t0 + dur);
        sub.frequency.setValueAtTime(base * 0.9, t0);
        sub.frequency.exponentialRampToValueAtTime(base * 0.42, t0 + dur);
      } else if (kind === 'attack') {
        growl.frequency.setValueAtTime(base * 0.92, t0);
        growl.frequency.exponentialRampToValueAtTime(base * 1.48, t0 + dur * 0.25);
        growl.frequency.exponentialRampToValueAtTime(base * 0.72, t0 + dur);
      } else if (kind === 'hit') {
        growl.frequency.setValueAtTime(base * 1.55, t0);
        growl.frequency.exponentialRampToValueAtTime(base * 0.68, t0 + dur);
      } else {
        growl.frequency.setValueAtTime(base * 0.96, t0);
        growl.frequency.exponentialRampToValueAtTime(base * 1.15, t0 + dur * 0.35);
        growl.frequency.exponentialRampToValueAtTime(base * 0.74, t0 + dur);
      }
      const f1 = filt(a, 'bandpass', kind === 'attack' ? 520 : kind === 'hit' ? 680 : 390, 2.2);
      const f2 = filt(a, 'bandpass', kind === 'death' || kind === 'seal' ? 1420 : 1080, 3.2);
      f1.frequency.exponentialRampToValueAtTime(240, t0 + dur);
      f2.frequency.exponentialRampToValueAtTime(720, t0 + dur);
      sub.connect(subG).connect(drive);
      growl.connect(grG);
      grG.connect(f1); grG.connect(f2);
      f1.connect(drive); f2.connect(drive);

      const hissSrc = noiseSrc(a), hissFilt = filt(a, 'bandpass', kind === 'death' ? 1850 : 1250, 1.4), hissG = a.createGain();
      hissG.gain.setValueAtTime(0.001, t0);
      hissG.gain.exponentialRampToValueAtTime(0.45, t0 + 0.03);
      hissG.gain.exponentialRampToValueAtTime(0.001, t0 + dur * 0.9);
      hissSrc.connect(hissFilt).connect(hissG).connect(drive);

      sub.start(t0); growl.start(t0); hissSrc.start(t0);
      sub.stop(t0 + dur + 0.02); growl.stop(t0 + dur + 0.02); hissSrc.stop(t0 + dur + 0.02);
    }, { gap: 0.08, jit: 0.04, room: 0.28 });
    // Wire shared Web Audio helpers for WE.comms (radio filter, static bed, squelch).
    sharedCtx = audio;
    sharedMaster = (a) => graph(a).master;
    sharedNoise = noiseSrc;
    sharedFilt = filt;
    return api;
  })();

  // ----------------------------------------------------------- santa quips
  //
  // Santa's recorded one-liners (task 103), the one part of this file that
  // plays sound files: assets/audio/vo/vo-san-act-NN_a.mp3, and _b where the
  // session kept a second take. Each line is [number, takes, text]: takes is
  // 1 or 2 (2 = A or B at random) or 'a' / 'b', the take Jamie picked in his
  // review (tools/vo_review.html, 2026-10-23). The text
  // is the script (assets/audio/vo-script/session_james.csv) and shows as a
  // subtitle. 17 and 63 aren't recorded yet (60 came from an ad-lib).
  // Jamie's ad-libs (task 112): string ids like 'riff-016' play
  // assets/audio/vo/vo-san-riff-016_a.mp3, cut by tools/riff_cut.py from
  // assets/audio/vo-script/riffs_james.json. respawn plays after a checkpoint
  // restart; song when Santa's left standing a while (it stops when he moves).
  // nose, camera and kringler
  // wait for Rudolph's nose, cameras and the Kringlers; nothing asks for them.
  // quip.play(kind) starts a line and returns its text; engine.js decides when.
  // The game plays the processed copies in assets/audio/vo-radio/ (task 104:
  // 15% faster, comms band, quieter), baked by tools/vo_radio.sh; add #rawvo to
  // the URL to hear the untouched takes in assets/audio/vo/ instead.

  const RAW_VO = /rawvo/.test(location.hash);
  // ASSET_BASE: '../' when a page in a subfolder (port3d/index.html) loads this file;
  // without it every clip 404s there and Santa is subtitles only.
  const ASSET_BASE = window.WE_ASSET_BASE || '';
  const QUIP_DIR = ASSET_BASE + (RAW_VO ? 'assets/audio/vo/vo-san-' : 'assets/audio/vo-radio/vo-san-');
  const QUIP_VOL = RAW_VO ? 0.9 : 0.92;
  const QUIPS = {
    stun: [
      [1, 1, "Ho ho hope you've got a good dental plan."],
      [2, 'a', "Sleep tight. Don't let the elves bite."],
      [3, 'a', "Lights out. You're getting socks."],
      [4, 'a', "Dream of sugarplums."],
      [5, 'a', "You've been visited."],
      [6, 1, "Silent night. Holy night. Your night's over."],
      [7, 1, "Stay down. It's warmer down there."],
      [8, 1, "One stocking, stuffed."],
      [9, 1, "Naptime's mandatory."],
      ["riff-006", 1, "One more for the shelf, elf."],
      ["riff-007", 1, "That's one more for the shelf, elf."],
    ],
    takedown: [
      [14, 2, "Checked. Twice."],
      [15, 'a', "Season's beatings."],
      [16, 1, "Consider yourself unwrapped."],
      [18, 2, "Hasta la Navidad, baby."],
      [19, 1, "Deck the halls. Decked you."],
      [20, 1, "You wanted a present? That was your present."],
      [21, 1, "Return to sender."],
      [22, 'a', "No refunds. No exchanges."],
      [23, 1, "Naughty list's top prize. Congratulations."],
      ["riff-016", 1, "You were number one on the naughty list."],
      ["riff-017", 1, "I don't like you."],
      ["riff-018", 1, "Get off Santa's lap."],
      ["riff-019", 1, "Get off my lap!"],
    ],
    coal: [
      [28, 2, "Coal delivery. Sign here."],
      [29, 'b', "Stocking stuffer."],
      [30, 2, "Three hundred million years in the making. Worth it."],
      [31, 1, "Coal's cheaper than therapy. Works faster too."],
      [32, 'b', "Special delivery."],
      [33, 2, "You've been expecting that one since second grade."],
      ["riff-022", 1, "One day it'll become a diamond. You won't be around for that."],
      ["riff-026", 1, "I know what you did, and it was a bummer."],
      ["riff-030", 1, "Try not to get black lung."],
      ["riff-031", 1, "What's mine is yours."],
      ["riff-033", 1, "I call that one coal painless."],
      ["riff-034", 1, "That's Coal Faithful. Always on time."],
      ["riff-027", 1, "Old King Cole, not such a merry old soul."],
    ],
    present: [
      [38, 1, "Go on. Open it."],
      [39, 1, "Gift receipt's inside."],
      [40, 1, "Free stuff. Works every time."],
      [41, 1, "'Tis the season to be greedy."],
      ["riff-035", 1, "If you want to take it back, take it back. I dare you."],
      ["riff-112-4", 1, "Tannenbombs away."],
    ],
    cane: [
      [45, 2, "Peppermint. Extra strong."],
      [46, 'b', "Have a candy cane. Have it hard."],
      [47, 'b', "Mint condition."],
      [48, 'b', "Sweet dreams. Peppermint flavored."],
      [49, 'b', "Hooked."],
      ["riff-020", 1, "Take a turn down Candy Cane Lane, baby."],
      ["riff-043", 1, "That tune's got a nice hook to it."],
    ],
    box: [
      [53, 'a', "Do not open until Christmas."],
      [54, 'a', "Keep walking. Nothing to see. Just a very large present."],
      [55, 'b', "Shake me and find out."],
      [56, 'a', "I'm the gift that keeps on giving."],
      ["riff-036", 1, "No peeking."],
      ["riff-040", 1, "That's a nice ribbon. I'd keep it if I were you."],
      ["riff-041", 1, "The bow knows."],
      ["riff-047", 1, "None of your business."],
      ["riff-049", 1, "You wanna box me? Come try it."],
      ["riff-050", 1, "I'm all boxed in. Where you gonna go?"],
      ["riff-051", 1, "I thought Boxing Day was tomorrow. What are you, Canadian?"],
      ["riff-062", 1, "Pay no attention to the giant present moving slowly."],
    ],
    spotted: [
      [60, 'a', "Yeah. It's me."],
      [61, 2, "Get to the chimney!"],
      [62, 'a', "You want a piece of Christmas? Come and get it."],
      ["riff-011", 2, "Ho, ho, holy crap."],
      ["riff-054", 1, "Yeah, it's me. Fuck you."],
      ["riff-055", 1, "Okay, plan B for beat down."],
      ["riff-058", 1, "Uh oh, you saw me. Good thing I wasn't kissing your mommy."],
    ],
    clear: [
      [68, 'b', "Ho. Ho. Hidden."],
      [69, 1, "Out of sight. Out of luck. Theirs."],
      ["riff-063", 1, "Leave nothing but footprints. Take nothing but lives. Naughty lives."],
    ],
    lowhp: [
      [73, 'a', "I've survived worse chimneys."],
      [74, 'a', "I've had fruitcake that hit harder."],
      [75, 'a', "I've been hit by worse. It was a reindeer."],
      [76, 'b', "Not dying on Christmas Eve. Bad for the brand."],
      ["riff-068", 1, "I'm shaking like a bowl full of jelly."],
      ["riff-071", 1, "I'm down. Down bad."],
      ["riff-074", 1, "Need cookies. Need milk."],
    ],
    cookie: [
      [81, 'b', "Milk would've been nice."],
      [82, 2, "Oatmeal raisin. Now I'm angry."],
      [83, 1, "Somebody baked this with love. I'll fight with it."],
      ["riff-079", 1, "Call me the Cookie Monster."],
      ["milk-cookies-01", 1, "Milk and cookies. Right on schedule."],
      ["milk-cookies-02", 2, "Warm milk, fresh cookies. Now we're talking Christmas."],
    ],
    bossDodge: [
      ["boss-dodge-01", 2, "You missed me, Yachtmaster."],
      ["boss-dodge-02", 1, "I won't miss you."],
      ["boss-dodge-03", 2, "No one will miss you."],
    ],
    nose: [
      [87, 2, "Lights. Camera. Reindeer."],
      [88, 2, "Red means stop. Stop right there."],
      ["riff-083", 1, "I'm gonna give you a shiner."],
      ["riff-085", 1, "Santa's got a brand new sleigh."],
      ["riff-087", 1, "A little on the nose, don't you think?"],
    ],
    camera: [
      [92, 1, "No pictures."],
      [93, 1, "Smile. Oh. No camera."],
    ],
    kringler: [
      [97, 'b', "There's only one Santa in this town."],
      [98, 1, "Recalled."],
      [99, 'b', "Counterfeit."],
      [100, 1, "Only real reindeer fly in my sky."],
      ["riff-099", 1, "There's only one true spirit of Christmas, and you ain't it, bub."],
      ["riff-100", 1, "Hey, Mrs. Claus, I think the clone machine is on the fritz."],
      ["riff-100-2", 1, "Sup, twin? You wanna dance?"],
    ],
    boss: [
      [104, 'b', "That's a wrap. Bow and everything."],
      [105, 'a', "Your present this year? Accountability."],
      [106, 1, "Nice list? Never heard of you."],
      [107, 1, "Ho. Ho. Over."],
      ["riff-104", 1, "I'm gonna stick a North Pole where the sun don't shine."],
    ],
    enter: [
      [115, 'a', "Delivery for the whole floor."],
      [113, 'a', "Who needs a chimney."],
      [112, 'a', "Knock knock."],
      ["riff-106", 1, "Up on the housetop, click, click, click."],
    ],
    doom: [
      [1, 1, "Ho ho hope you've got a good dental plan."],
      [62, 'a', "You want a piece of Christmas? Come and get it."],
      [124, 'a', "Usually I deliver. Tonight I collect."],
      [126, 'a', "Some deliver presents. I deliver consequences."],
      ["riff-054", 1, "Yeah, it's me. Fuck you."],
      ["riff-055", 1, "Okay, plan B for beat down."],
      ["riff-106", 1, "Up on the housetop, click, click, click."],
      ["riff-117", 1, "Claus out. Santa's locked and loaded."],
      ["riff-117-2", 1, "I got snow fucks to give."],
      ["riff-121", 1, "Don't call me Frosty."],
      ["riff-122", 1, "I'm always frosty."],
    ],
    idle: [
      [119, 'a', "I don't wait for Christmas. Christmas waits for me."],
      [120, 1, "Every second I wait, somebody's still waiting on me."],
      ["riff-108", 1, "What are we doing here, man? Let's go."],
      ["riff-109", 1, "I better get a move on if I'm gonna do it all in one night."],
      ["riff-110", 1, "Sometimes it's nice to just stop and smell the chrysanthemums."],
    ],
    random: [
      [124, 'a', "Usually I deliver. Tonight I collect."],
      [126, 'a', "Some deliver presents. I deliver consequences."],
      ["riff-112-3", 1, "Jingle bells, Jeffrey smells, I'm gonna make him dead. He's got an evil island and I'm gonna smash his head."],
      ["riff-112-6", 1, "I know it's off brand, I know. But I do love bringing justice to the naughty."],
      ["riff-117", 1, "Claus out. Santa's locked and loaded."],
      ["riff-117-2", 1, "I got snow fucks to give."],
      ["riff-121", 1, "Don't call me Frosty."],
      ["riff-122", 1, "I'm always frosty."],
    ],
    song: [
      ["riff-111", 1, "♪ I'm gonna get you, I'm gonna get you... ♪ I better get moving. No time for songs."],
      ["riff-112-1", 1, "♪ There were some naughty boys, rum pum pum pum... ♪"],
      ["riff-112-2", 1, "♪ Who's the guy in the red suit? ♪"],
    ],
    respawn: [
      [125, 'a', "I'll be back. Every December."],   // task 229: was in `random`; it is a line for coming back
      [73, 'a', "I've survived worse chimneys."],
      [76, 'b', "Not dying on Christmas Eve. Bad for the brand."],
      ["riff-117", 1, "Claus out. Santa's locked and loaded."],
    ],
  };

  // --------------------------------------------------- comms radio & arbiter
  //
  // Unified voice playback: per-speaker Web Audio radio EQ + soft grit +
  // subtle comms static bed + PTT squelch in/out, plus single-channel
  // arbitration so Elfcom calls, Santa quips, drop lines and Part 3 radio
  // chatter never talk over each other. Gracefully bypasses Web Audio routing
  // on file:// or #rawvo so clips always play cleanly.
  const comms = (() => {
    const PROFILES = {
      mistletoe:   { hp: 340, lp: 3150, peakF: 1650, peakG: 4.5, peakQ: 1.3, drive: 1.80, staticVol: 0.022, gain: 1.06, squelchF: 1950 },
      jellybeans:  { hp: 280, lp: 4000, peakF: 2350, peakG: 3.5, peakQ: 1.1, drive: 1.35, staticVol: 0.016, gain: 1.02, squelchF: 2350 },
      santa:       { hp: 210, lp: 3550, peakF: 1800, peakG: 3.2, peakQ: 1.0, drive: 1.50, staticVol: 0.017, gain: 1.02, squelchF: 1750 },
      mrs_claus:   { hp: 250, lp: 3350, peakF: 1400, peakG: 2.8, peakQ: 0.9, drive: 1.30, staticVol: 0.018, gain: 1.00, squelchF: 1850 },
      yachtmaster: { hp: 310, lp: 2950, peakF: 1250, peakG: 5.0, peakQ: 1.7, drive: 1.65, staticVol: 0.020, gain: 1.00, squelchF: 1600 },
      default:     { hp: 290, lp: 3400, peakF: 1750, peakG: 3.5, peakQ: 1.1, drive: 1.45, staticVol: 0.017, gain: 1.02, squelchF: 1900 },
    };
    // Playtest 7 (Jamie, on the men in the sack: "we need the muffled"): a voice heard through burlap. opts.muffle on
    // play() / wire() swaps the radio chain for this one. lp: the cloth's cutoff. q: a Web Audio lowpass's Q is the
    // height of its peak at the cutoff in dB (the default is +1); -3 is flat, no resonance at all, so no honk at 500 Hz.
    const MUFFLE = { hp: 110, lp: 500, q: -3, boxF: 240, boxG: 3, gain: 1.7 };
    // Compensate for the radio chain's presence peak (+2.8..5 dB), waveshaper drive, and DynamicsCompressorNode makeup gain
    // so routed HTTP playback matches dry file:// levels and scales linearly with opts.vol across Chrome/Firefox/Safari.
    const RADIO_OUT_TRIM = 0.72;
    let seq = 0;   // the order clips were made in (the channel's tie-break between equals)
    const shaperCurves = new Map();
    function gritCurve(drive) {
      let c = shaperCurves.get(drive);
      if (c) return c;
      const n = 1025;
      c = new Float32Array(n);
      const norm = Math.tanh(drive);
      for (let i = 0; i < n; i++) {
        const x = (i / (n - 1)) * 2 - 1;
        c[i] = Math.tanh(x * drive) / norm;
      }
      shaperCurves.set(drive, c);
      return c;
    }
    const canRoute = () => typeof location !== 'undefined' && location.protocol !== 'file:';
    function profileFor(who) { return PROFILES[who] || PROFILES.default; }

    function squelch(ac, master, prof, isOut, scale) {
      if (!ac || ac.state !== 'running' || !sharedNoise || !sharedFilt) return;
      const sc = scale === undefined ? 1 : Math.max(0, scale);
      if (sc <= 0.01) return;
      try {
        const t0 = ac.currentTime;
        const dur = isOut ? 0.068 : 0.042;
        const src = sharedNoise(ac);
        const bp = sharedFilt(ac, 'bandpass', isOut ? prof.squelchF * 1.15 : prof.squelchF, 1.5);
        if (isOut) bp.frequency.exponentialRampToValueAtTime(Math.max(400, prof.squelchF * 0.65), t0 + dur);
        const g = ac.createGain();
        const peak = Math.max(0.001, (isOut ? 0.058 : 0.046) * sc);
        g.gain.setValueAtTime(0.0008, t0);
        g.gain.exponentialRampToValueAtTime(peak, t0 + 0.006);
        g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
        src.connect(bp); bp.connect(g); g.connect(master);
        src.start(t0, Math.random() * 1.5);
        src.stop(t0 + dur + 0.02);
        if (!isOut) {
          // Tiny PTT relay click on mic open
          const o = ac.createOscillator(), cg = ac.createGain();
          o.type = 'triangle';
          o.frequency.setValueAtTime(1180, t0);
          o.frequency.exponentialRampToValueAtTime(720, t0 + 0.016);
          cg.gain.setValueAtTime(Math.max(0.001, 0.028 * sc), t0);
          cg.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.018);
          o.connect(cg); cg.connect(master);
          o.start(t0); o.stop(t0 + 0.022);
        }
      } catch (e) { /* audio optional */ }
    }

    function startStaticBed(ac, master, prof, scale) {
      if (!ac || ac.state !== 'running' || !sharedNoise || !sharedFilt) return null;
      const sv = prof.staticVol * (scale === undefined ? 1 : Math.max(0, scale));
      if (sv <= 0.001) return null;
      try {
        const t0 = ac.currentTime;
        const src = sharedNoise(ac);
        const hp = sharedFilt(ac, 'highpass', 520);
        const bp = sharedFilt(ac, 'bandpass', 1650, 0.95);
        const g = ac.createGain();
        g.gain.setValueAtTime(0.0008, t0);
        g.gain.exponentialRampToValueAtTime(sv, t0 + 0.03);
        // Subtle carrier flutter so the comms noise breathes instead of sounding like flat white noise
        const lfo = ac.createOscillator(), lfoG = ac.createGain();
        lfo.type = 'sine';
        lfo.frequency.value = 8.5 + Math.random() * 5;
        lfoG.gain.value = sv * 0.22;
        lfo.connect(lfoG); lfoG.connect(g.gain);
        src.connect(hp); hp.connect(bp); bp.connect(g); g.connect(master);
        src.start(t0, Math.random() * 1.5);
        lfo.start(t0);
        let dead = false;
        return () => {
          if (dead) return;
          dead = true;
          try {
            const now = ac.currentTime;
            g.gain.cancelScheduledValues(now);
            g.gain.setTargetAtTime(0.0001, now, 0.015);
            src.stop(now + 0.05);
            lfo.stop(now + 0.05);
          } catch (e) { /* already stopped */ }
        };
      } catch (e) { return null; }
    }

    // ---- who gets the one voice channel (Playtest 7, the 12-minute Elfcom lock) --------------------------------------
    //
    // What happened: port3d/rudolf.js's card called WE.voice('vo-san-rudolf-card') (a clip that isn't even recorded)
    // while the live call rudolph_protocol was on its first line. wire() paused every other clip the moment a new one
    // was MADE, told nobody, and the call's <audio> sat paused for ever: its 'ended' never came, so elfcom.js never
    // moved on ("Lights out. The nose is your flashlight now." on screen for 12 minutes, the music ducked, every call
    // behind it stuck in the queue). Three rules now, each of which would have stopped it alone:
    //
    //   1. PRIORITY. Every clip has a rank (opts.priority: a name below, or a number). A new clip is REFUSED while
    //      anything that outranks it has the channel: play() returns null, wire() returns null, nothing is touched.
    //        quip   1  Santa's one-liners (WE.quip) and one-off lines (WE.voice: the RUDOLF card)
    //        line   2  what play() gets by default: the Drop's landing line, Part 3's radio strip
    //        elfcom 3  an Elfcom call or cutscene line (elfcom.js passes priority: 'elfcom'; kind: 'elfcom' works too)
    //        death  4  Santa's dying line: the only thing that may cut a call
    //   2. A clip takes the channel when it actually STARTS ('playing'), not when it is made. One that 404s, or that
    //      the browser won't start, never silences anything.
    //   3. Whoever is cut off is TOLD: opts.onPreempt(why), or opts.onEnded if no onPreempt was given (so an old
    //      caller waiting on 'ended' is released too), and a 'commspreempt' event on the element for wire()'s callers.
    //      comms.stop(el) is the owner's own stop and tells nobody.
    const PRIORITY = { quip: 1, voice: 1, line: 2, radio: 2, elfcom: 3, call: 3, scene: 3, death: 4 };
    const STALE_PENDING = 12;   // s: a clip that was made and never started is dropped from the channel after this
    function rankOf(opts) {
      const p = opts.priority !== undefined ? opts.priority : opts.kind === 'elfcom' ? 'elfcom' : opts.isQuip ? 'quip' : 'line';
      if (typeof p === 'number' && isFinite(p)) return p;
      return PRIORITY[p] || PRIORITY.line;
    }
    const nowS = () => (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now()) / 1000;

    const active = new Set();   // Audio elements that have, or are waiting for, the channel
    function told(el, why) {
      const cb = el._commsOnPreempt;
      el._commsOnPreempt = null;
      el._commsPreempted = why;
      if (cb) { try { cb(why); } catch (e) { /* the caller's own trouble */ } }
      try { if (typeof Event === 'function' && el.dispatchEvent) el.dispatchEvent(new Event('commspreempt')); } catch (e) { /* no events here */ }
    }
    // why: set when someone else took the channel (the owner is told); left out for the owner's own stop.
    function stopEl(el, playTail, why) {
      if (!el) return;
      const had = active.delete(el);
      el._commsStopped = true;
      if (el._commsStop) el._commsStop(!!playTail);
      try { el.pause(); } catch (e) { /* gone */ }
      liveMedia.delete(el);
      if (why && had) told(el, why);
    }
    function stopAll(except) {
      for (const el of [...active]) if (el !== except) stopEl(el, false, 'stopAll');
      if (typeof quip !== 'undefined' && quip && quip.stop) quip.stop();
    }
    // Anything that is finished, broken, or was made and never started is not holding the channel.
    function prune() {
      const t = nowS();
      for (const el of [...active]) {
        if (el.ended || el.error) { stopEl(el, false); continue; }
        // made, asked to play, and still not started: stuck loading. (One its owner paused before it started is the owner's.)
        if (!el._commsLive && !el.paused && t - (el._commsAt || t) > STALE_PENDING) stopEl(el, false, 'stale');
      }
    }
    // Is a clip of this rank refused right now? (Something that outranks it has, or is about to have, the channel.)
    function outranked(rank, self) {
      prune();
      for (const el of active) if (el !== self && (el._commsRank || 0) > rank) return true;
      return false;
    }

    // Attach radio filter + static bed + PTT squelch to an HTMLAudioElement (or, with opts.muffle, the cloth of
    // Santa's sack). Returns the same HTMLAudioElement so callers keep duration/currentTime/pause/play; null when
    // the clip is refused (rule 1): the caller must not play it.
    function wire(el, opts) {
      opts = opts || {};
      const who = opts.who || 'default';
      const muffle = !!opts.muffle;
      const radio = !muffle && opts.radio !== false && !RAW_VO;
      const baked = !!opts.baked;
      const prof = profileFor(who);
      const rank = rankOf(opts);
      const targetVol = opts.vol === undefined
        ? (typeof el.volume === 'number' ? Math.max(0, Math.min(1, el.volume)) : 0.92)
        : Math.max(0, Math.min(1, opts.vol));
      const bedScale = Math.min(1, targetVol / 0.9);
      if (!opts.keepOthers && outranked(rank, el)) return null;
      trackMedia(el);
      el._commsRank = rank;
      el._commsSeq = ++seq;
      el._commsAt = nowS();
      el._commsLive = false;
      if (!el._commsOnPreempt) el._commsOnPreempt = opts.onPreempt || opts.onEnded || null;
      active.add(el);
      // Rule 2: the channel changes hands when this clip starts. Higher rank always wins; between equals, the newer.
      const claim = () => {
        if (el._commsLive || !active.has(el)) return;
        el._commsLive = true;
        if (opts.keepOthers) return;
        for (const o of active) {
          if (o === el) continue;
          if (o._commsRank > rank || (o._commsRank === rank && o._commsLive && o._commsSeq > el._commsSeq)) { stopEl(el, false, 'outranked'); return; }
        }
        for (const o of [...active]) {
          if (o !== el && (o._commsRank < rank || (o._commsRank === rank && o._commsSeq < el._commsSeq))) stopEl(o, false, 'preempted');
        }
      };
      el.addEventListener('playing', claim);

      let stopBed = null;
      let squelchedIn = false;
      let routed = false;
      let nodes = null;

      function ensureRoute() {
        if ((!radio && !muffle) || routed) return;
        const ac = sharedCtx && sharedCtx();
        if (!ac || ac.state !== 'running') return;
        const master = sharedMaster && sharedMaster(ac);
        if (!master) return;
        routed = true;
        if (muffle) {
          // Inside burlap: everything over ~500 Hz is gone (two lowpasses, both flat: MUFFLE.q), the chest rumble
          // is trimmed, and a small boxy bump is left at 240 Hz.
          if (!canRoute()) return;
          try {
            const src = ac.createMediaElementSource(el);
            el.volume = 1;
            const hp = sharedFilt(ac, 'highpass', MUFFLE.hp);
            const lp1 = sharedFilt(ac, 'lowpass', MUFFLE.lp, MUFFLE.q);
            const lp2 = sharedFilt(ac, 'lowpass', MUFFLE.lp * 1.5, MUFFLE.q);
            const box = ac.createBiquadFilter();
            box.type = 'peaking'; box.frequency.value = MUFFLE.boxF; box.Q.value = 0.9; box.gain.value = MUFFLE.boxG;
            const outG = ac.createGain();
            outG.gain.value = MUFFLE.gain * targetVol;
            src.connect(hp); hp.connect(lp1); lp1.connect(lp2); lp2.connect(box); box.connect(outG); outG.connect(master);
            nodes = [src, hp, lp1, lp2, box, outG];
          } catch (e) { /* CORS/file:// fallback: the clip plays dry (and quieter: see play()) */ }
          return;
        }
        if (!baked && canRoute()) {
          try {
            const src = ac.createMediaElementSource(el);
            el.volume = 1;
            const hp = sharedFilt(ac, 'highpass', prof.hp);
            const lp = sharedFilt(ac, 'lowpass', prof.lp);
            const pk = ac.createBiquadFilter();
            pk.type = 'peaking';
            pk.frequency.value = prof.peakF;
            pk.Q.value = prof.peakQ;
            pk.gain.value = prof.peakG;
            const shaper = ac.createWaveShaper();
            shaper.curve = gritCurve(prof.drive);
            shaper.oversample = '2x';
            const comp = ac.createDynamicsCompressor();
            comp.threshold.value = -16;
            comp.knee.value = 10;
            comp.ratio.value = 4;
            comp.attack.value = 0.004;
            comp.release.value = 0.08;
            const outG = ac.createGain();
            outG.gain.value = prof.gain * targetVol * RADIO_OUT_TRIM;
            src.connect(hp); hp.connect(lp); lp.connect(pk); pk.connect(shaper);
            shaper.connect(comp); comp.connect(outG); outG.connect(master);
            nodes = [src, hp, lp, pk, shaper, comp, outG];
          } catch (e) { /* CORS/file:// fallback: HTMLAudio plays dry, static/squelch still work */ }
        }
      }

      function killBed() {
        if (stopBed) { stopBed(); stopBed = null; }
      }
      el._commsStop = (withTail) => {
        killBed();
        if (withTail && radio && squelchedIn) {
          const ac = sharedCtx && sharedCtx();
          const master = ac && sharedMaster && sharedMaster(ac);
          if (ac && master) squelch(ac, master, prof, true, bedScale);
        }
        if (nodes) {
          for (const n of nodes) { try { n.disconnect(); } catch (e) { /* gone */ } }
          nodes = null;
        }
      };

      if (radio) {
        el.addEventListener('playing', () => {
          if (!active.has(el)) return;   // claim() just found it outranked: no squelch, no static
          ensureRoute();
          const ac = sharedCtx && sharedCtx();
          const master = ac && sharedMaster && sharedMaster(ac);
          if (!ac || ac.state !== 'running' || !master) return;
          if (!squelchedIn) { squelchedIn = true; squelch(ac, master, prof, false, bedScale); }
          if (!stopBed) stopBed = startStaticBed(ac, master, prof, bedScale);
        });
        el.addEventListener('pause', () => { killBed(); });
      } else if (muffle) el.addEventListener('playing', () => { if (active.has(el)) ensureRoute(); });
      el.addEventListener('ended', () => {
        active.delete(el);
        el._commsOnPreempt = null;
        el._commsStop(true);
      }, { once: true });
      el.addEventListener('error', () => {
        active.delete(el);
        el._commsOnPreempt = null;
        el._commsStop(false);
      }, { once: true });

      // Connect graph right away when AudioContext is already unlocked (typical during play)
      ensureRoute();
      return el;
    }

    // Returns the Audio element, or null when the clip is refused (rule 1: something that outranks it is talking).
    // opts: who, radio, baked, vol, priority, muffle, onEnded, onError, onPreempt(why), onRefused, autoPlay, keepOthers.
    function play(url, opts) {
      opts = opts || {};
      if (!opts.keepOthers && outranked(rankOf(opts), null)) {
        if (opts.onRefused) { try { opts.onRefused(); } catch (e) { /* the caller's own trouble */ } }
        return null;
      }
      const el = opts.el || new Audio(url);
      if (!opts.el && canRoute()) el.crossOrigin = 'anonymous';
      el.volume = opts.vol === undefined ? 0.92 : opts.vol;
      if (opts.muffle && !canRoute()) el.volume *= 0.55;   // no filter on file://: at least it is not up front
      el._commsOnPreempt = opts.onPreempt || opts.onEnded || null;
      if (!wire(el, opts)) return null;
      if (opts.onEnded) el.addEventListener('ended', opts.onEnded, { once: true });
      let failed = false;   // onError is called once: the 'error' event and play()'s rejection are the same failure
      const fail = (err) => {
        if (failed) return;
        failed = true;
        if (el._commsPreempted || el._commsStopped) return;   // cut off (its owner has been told) or stopped by its owner before it started: not an error
        active.delete(el);
        el._commsOnPreempt = null;
        if (el._commsStop) el._commsStop(false);
        if (opts.onError) opts.onError(err);
      };
      el.addEventListener('error', fail, { once: true });
      if (opts.autoPlay !== false) {
        try {
          const p = el.play();
          if (p && p.catch) p.catch(fail);
        } catch (err) { fail(err); }
      }
      return el;
    }

    return {
      play,
      wire,
      stopAll,
      stop: (el, playTail) => stopEl(el, playTail),   // the owner's own stop: nobody is told
      PRIORITY,
      // Would a clip of this priority (a name or a number) be refused right now?
      outranked: (priority) => outranked(rankOf({ priority }), null),
      get playing() { prune(); return active.size > 0; },
      // For headless checks: what has (or is waiting for) the channel.
      get channel() { prune(); return [...active].map((el) => ({ src: el.src, rank: el._commsRank, live: !!el._commsLive, paused: !!el.paused })); },
      squelchIn(who) {
        if (RAW_VO) return;
        const ac = sharedCtx && sharedCtx();
        const master = ac && sharedMaster && sharedMaster(ac);
        if (ac && master) squelch(ac, master, profileFor(who), false);
      },
      squelchOut(who) {
        if (RAW_VO) return;
        const ac = sharedCtx && sharedCtx();
        const master = ac && sharedMaster && sharedMaster(ac);
        if (ac && master) squelch(ac, master, profileFor(who), true);
      },
    };
  })();

  const quip = (() => {
    const left = {};   // per kind: the lines not said yet this round, so none repeats until all have played
    const lastId = {};   // prevents last line of one shuffle immediately repeating as first of the next
    const spent = new Set();   // task 229: clips something else has already played (The Drop's landing line), so a pool never says them again
    let el = null;
    function stop() {
      if (!el) return;
      const cur = el;
      el = null;
      comms.stop(cur, false);
    }
    // want (playtest 7, optional): one line of that kind by its id, the first field of its row (port3d/play.js asks
    // for stun 4, "Dream of sugarplums.", after the first shot's call). No such line: any of the kind, as before.
    function play(kind, want) {
      // Never talk over an active or live Elfcom call (except death lines).
      if (kind !== 'death' && typeof Elfcom !== 'undefined' && Elfcom && (Elfcom.active || Elfcom.live)) return null;
      const lines = QUIPS[kind];
      if (!lines || !lines.length) return null;
      if (!left[kind] || !left[kind].length) { left[kind] = lines.filter(l => !spent.has(l[0])); if (!left[kind].length) left[kind] = lines.slice(); }
      const bag = left[kind];
      let asked = want === undefined || want === null ? -1 : bag.findIndex(l => l[0] === want);
      const named = asked < 0 && want !== undefined && want !== null ? lines.find(l => l[0] === want) : null;   // already said this round: say it again
      let pickIdx = asked >= 0 ? asked : Math.floor(Math.random() * bag.length);
      if (!named && asked < 0 && bag.length > 1 && bag[pickIdx][0] === lastId[kind]) {
        pickIdx = (pickIdx + 1 + Math.floor(Math.random() * (bag.length - 1))) % bag.length;
      }
      const [n, takes, text] = named || bag.splice(pickIdx, 1)[0];
      lastId[kind] = n;
      const take = typeof takes === 'string' ? takes : takes > 1 && Math.random() < 0.5 ? 'b' : 'a';
      stop();
      try {
        const a = new Audio(QUIP_DIR + (typeof n === 'number' ? 'act-' + String(n).padStart(2, '0') : n) + '_' + take + '.mp3');
        a.volume = QUIP_VOL;
        // Playtest 7: a quip is the lowest thing on the channel (comms, above). Refused (a call's line, the Drop's line
        // or Part 3's radio has it): no sound, and the subtitle still shows, as with a clip that is not recorded.
        // The dying line is the one that outranks a call.
        if (comms.wire(a, { who: 'santa', radio: !RAW_VO, baked: !RAW_VO, isQuip: true, priority: kind === 'death' ? 'death' : 'quip' })) {
          a.kind = kind;
          const gone = () => { if (el === a) el = null; };
          a.addEventListener('ended', gone);
          a.addEventListener('error', gone);
          a.addEventListener('commspreempt', gone);   // something that outranks it took the channel: it is not playing any more
          const p = a.play();
          if (p && p.catch) p.catch(() => { gone(); comms.stop(a, false); });   // (it stayed on the channel for ever before)
          el = a;
        }
      } catch (e) { /* audio is optional; the subtitle still shows */ }
      return text;
    }
    function said(n) { spent.add(n); for (const k in left) left[k] = left[k].filter(l => l[0] !== n); }
    return { play, stop, said, get playing() { return !!el; }, get kind() { return el ? el.kind : null; }, kinds: Object.keys(QUIPS) };
  })();

  // One recorded line, played outside an Elfcom call (task 179: Santa's hushed RUDOLF line under the
  // acronym card). clip is a dialogue.js vo name, the same files elfcom.js reads:
  // assets/audio/vo/<clip>_a.mp3. Not recorded yet is fine: no file, no sound, the subtitle still shows.
  // Playtest 7: it goes out as a quip (comms' lowest rank), so it can never cut an Elfcom call's line: while one is
  // talking it is refused and null comes back (the caller's subtitle stands in). The RUDOLF card's line did exactly
  // that to rudolph_protocol, with a clip that isn't even recorded. Santa's dying lines (port3d/deaths.js:
  // vo-san-death-*) are the exception, as WE.quip's 'death' kind is. opts.priority overrides either.
  const voice = (clip, vol = 0.9, opts) => {
    if (!clip) return null;
    try {
      const o = Object.assign({ who: 'santa', radio: true, vol, priority: /^vo-san-death/.test(clip) ? 'death' : 'quip' }, opts || {});
      return comms.play(ASSET_BASE + 'assets/audio/vo/' + clip + '_a.mp3', o);
    } catch (e) { return null; }
  };

  // Playtest 7: a man in Santa's sack says `text` (port3d/play.js: a bagged guard's bark; port3d/sack.js: the lines
  // that come out of the sack as he walks). Heard through the cloth, never clean.
  //   clip (optional): his recorded take, assets/audio/vo/<clip>_a.mp3, played through comms' muffle (a flat 500 Hz
  //   lowpass). No file (none is recorded yet), or no clip given: sfx.sackVoice makes the voice, one burst a syllable
  //   of the line, pitched by the line so the same words always come from the same man.
  // A quip's rank: never over an Elfcom line, the Drop's line or Part 3's radio (it stays quiet then, sound and all).
  // SACK_VOICE_GAP s at least between two, however many men are in there. Returns true if something will be heard.
  const SACK_VOICE_GAP = 1.1;
  const sackVoice = (() => {
    const missing = new Set();
    let last = -1e9;
    const beats = (text) => Math.max(1, Math.min(6, (String(text || '').toLowerCase().match(/[aeiouy]+/g) || []).length || 3));
    const seedOf = (text) => { let h = 7; for (const ch of String(text || '')) h = (h * 31 + ch.charCodeAt(0)) % 9973; return h; };
    return (text, clip) => {
      const t = (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now()) / 1000;
      if (t - last < SACK_VOICE_GAP) return false;
      try {
        if (comms.outranked('quip')) return false;
        const synth = () => { if (sfx.sackVoice) sfx.sackVoice(beats(text), seedOf(text)); };
        last = t;
        if (clip && !missing.has(clip)) {
          const el = comms.play(ASSET_BASE + 'assets/audio/vo/' + clip + '_a.mp3', { who: 'guard', muffle: true, radio: false, vol: 0.95, priority: 'quip',
            onError: () => { missing.add(clip); synth(); } });
          return !!el;
        }
        synth();
        return true;
      } catch (e) { return false; }
    };
  })();

  Object.assign(WE, { sfx, quip, voice, comms, sackVoice });
})();
