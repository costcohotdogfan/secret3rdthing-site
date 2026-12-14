// Sinister 80s Neon-Noir Dynamic Synth Score for A Reasonable Man (Act 1 -> Act 2 Bridge).
//
// Strictly D Phrygian / D Harmonic Minor (ZERO major chords — never bright or upbeat).
// Inspired by Chromatics' "Tick of the Clock" (Drive) -> John Carpenter (Escape from NY / Halloween):
//   Layer 0 (0+):   Slow, stalking 90 BPM analog clockwork tick + dark D1 sub-pulse
//   Layer 1 (3+):   Menacing low-register resonant sawtooth bassline (D-Eb-D-A Phrygian creep)
//   Layer 2 (6+):   Cold detuned 80s Prophet/OB sawtooth minor drones (Dm -> Eb(b5) -> C#dim7 -> Dm)
//   Layer 3 (9+):   Eerie John Carpenter high-register minor ostinato w/ dark tape echo + deep kick
//   Layer 4 (13+):  Full John Carpenter horror saw/square lead in D harmonic minor + cold metallic pulse
//   Materials tab:  Dramatic power-down breakdown into a stark Act 2 "Carpenter Bridge"
//                   (brooding D1 bass drone + industrial steel-shop anvil pulse + icy fifths)
//   Opening crawl:  A slow build-up cue cut from the title theme's own melody (mode 'crawl'), which resolves
//                   into that theme (mode 'intro') on the exact downbeat the chrome title lands on.

export class SynthScore {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.musicBus = null;
    this.sfxBus = null;
    this.noiseBuf = null;
    this.enabled = true;
    this.started = false;
    this.timer = null;

    this.bpm = 90; // slower, heavier, neon-noir stalk (never bouncy)
    this.stepDur = 60 / this.bpm / 4; // 16th note = 0.1667s
    this.nextNoteTime = 0;
    this.step = 0;
    this.introStep = 0;

    this.rejections = 0;
    this.threshold = 12;
    this.mode = 'forms'; // 'standby' | 'crawl' | 'intro' | 'forms' | 'materials' | 'workshop' | 'welding'
    this.beatListeners = new Set();

    // Opening crawl build-up cue (counts 16th steps up to the title's downbeat)
    this.buildStep = 0;
    this.buildTotal = 0;
    this.buildResolve = null;
    this.titleStungAt = -Infinity;
    this.heldForPause = false;
    this.chime = null;

    // Data-driven tier thresholds & optional drop-in custom audio tracks
    this.tiers = [
      { level: 0, minRejections: 0, track: '' },
      { level: 1, minRejections: 2, track: '' },
      { level: 2, minRejections: 4, track: '' },
      { level: 3, minRejections: 7, track: '' },
      { level: 4, minRejections: 10, track: '' },
    ];
    this.specialTracks = { crawl: '', intro: '', materials: '', workshop: '', welding: '' };
    this.crossfadeMs = 900;
    this.activeTrackUrl = null;
    this.activeAudio = null;
    this.audioPool = new Map();
    this.fadeTimers = new Map();
  }

  configureSoundtrack(config) {
    if (!config) return;
    if (Array.isArray(config.tiers) && config.tiers.length) {
      this.tiers = config.tiers.map((t, i) => ({
        level: t.level ?? i,
        minRejections: Number(t.minRejections || 0),
        track: (t.track || '').trim(),
      }));
    }
    if (config.specialTracks) {
      this.specialTracks = {
        crawl: (config.specialTracks.crawl || '').trim(),
        intro: (config.specialTracks.intro || '').trim(),
        materials: (config.specialTracks.materials || '').trim(),
        workshop: (config.specialTracks.workshop || '').trim(),
        welding: (config.specialTracks.welding || '').trim(),
      };
    }
    if (typeof config.crossfadeMs === 'number') {
      this.crossfadeMs = Math.max(100, config.crossfadeMs);
    }
  }

  // The soft chime the Materials tab makes when it appears (notes come from data.materialsTab.reveal.chime).
  configureChime(chime) {
    this.chime = chime && Array.isArray(chime.notes) && chime.notes.length ? chime : null;
  }

  ensureContext() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        this.heldForPause = false;
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try {
      return this.buildGraph(new AC());
    } catch (_) {
      return null;
    }
  }

  // Builds the mixer on a context. The page hands it a live AudioContext; an offline render (for review
  // captures) hands it an OfflineAudioContext and schedules the same voices by hand.
  buildGraph(ctx) {
    const master = ctx.createGain();
    master.gain.value = this.enabled ? 0.54 : 0;

    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.knee.value = 10;
    comp.ratio.value = 4.5;
    comp.attack.value = 0.008;
    comp.release.value = 0.2;

    const musicBus = ctx.createGain();
    musicBus.gain.value = 0.74;
    const sfxBus = ctx.createGain();
    sfxBus.gain.value = 0.85;

    // Dark analog tape delay send (dotted-8th eerie echo)
    const delay = ctx.createDelay(0.9);
    delay.delayTime.value = this.stepDur * 3;
    const fb = ctx.createGain();
    fb.gain.value = 0.38;
    const dFilt = ctx.createBiquadFilter();
    dFilt.type = 'lowpass';
    dFilt.frequency.value = 1750;
    const dWet = ctx.createGain();
    dWet.gain.value = 0.4;

    delay.connect(dFilt);
    dFilt.connect(fb);
    fb.connect(delay);
    dFilt.connect(dWet);
    dWet.connect(musicBus);

    musicBus.connect(comp);
    sfxBus.connect(comp);
    comp.connect(master);
    master.connect(ctx.destination);

    // The crawl's build-up cue has its own fader, so it can be ducked out if the crawl is cut short.
    const buildBus = ctx.createGain();
    buildBus.connect(musicBus);
    const buildSend = ctx.createGain();
    buildSend.connect(delay);

    const buf = ctx.createBuffer(1, ctx.sampleRate * 1.5, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

    this.ctx = ctx;
    this.master = master;
    this.musicBus = musicBus;
    this.sfxBus = sfxBus;
    this.delaySend = delay;
    this.buildBus = buildBus;
    this.buildSend = buildSend;
    this.noiseBuf = buf;
    return ctx;
  }

  isRunning() {
    return Boolean(this.ctx && this.started && this.ctx.state === 'running');
  }

  // Holds the whole score (the intro's Pause button, or a hidden tab during the crawl) and lets it go again.
  setPaused(paused) {
    if (!this.ctx) {
      this.heldForPause = false;
      return;
    }
    if (paused && !this.heldForPause) {
      this.heldForPause = true;
      this.ctx.suspend().catch(() => {});
      if (this.activeAudio) this.activeAudio.pause();
    } else if (!paused && this.heldForPause) {
      this.heldForPause = false;
      this.ctx.resume().catch(() => {});
      if (this.activeAudio && this.enabled) this.activeAudio.play().catch(() => {});
    }
  }

  // Nothing sounds on the PRESS START card, even once a gesture has woken the audio clock.
  standby() {
    this.mode = 'standby';
    if (this.started) this.syncCustomTrack();
  }

  buildupSeconds(bars) {
    return Math.max(1, Math.round(bars)) * 16 * this.stepDur;
  }

  // Starts the crawl's build-up cue from its first step. onResolve is called on the downbeat it resolves on,
  // which is also the first downbeat of the title theme.
  startBuildup(bars, onResolve) {
    this.mode = 'crawl';
    this.buildTotal = Math.max(1, Math.round(bars)) * 16;
    this.buildStep = 0;
    this.buildResolve = onResolve || null;
    this.titleStungAt = -Infinity;
    if (this.ctx && this.buildBus) {
      const now = this.ctx.currentTime;
      for (const g of [this.buildBus.gain, this.buildSend.gain]) {
        g.cancelScheduledValues(now);
        g.setValueAtTime(1, now);
      }
    }
    if (this.started) this.syncCustomTrack();
  }

  // The cue has reached the title's downbeat (at audio time t): hand over to the theme, exactly in step.
  resolveBuildup(t) {
    this.mode = 'intro';
    this.introStep = 0;
    this.titleStungAt = t;
    if (this.enabled && !this.getActiveTrackUrl()) this.scheduleTitleSting(t);
    this.syncCustomTrack();
    const done = this.buildResolve;
    this.buildResolve = null;
    if (done) setTimeout(done, Math.max(0, (t - this.ctx.currentTime) * 1000));
  }

  // The title card is up. If the build-up cue has just resolved into the theme, it is already sounding and
  // nothing is replayed; if the crawl was cut short, the cue ducks out and the theme starts here.
  enterTitleTheme() {
    const justResolved = Boolean(this.ctx) && Math.abs(this.ctx.currentTime - this.titleStungAt) < 0.75;
    this.buildResolve = null;
    if (this.mode !== 'intro') {
      if (this.mode === 'crawl' && this.ctx && this.buildBus) {
        const now = this.ctx.currentTime;
        this.buildBus.gain.setTargetAtTime(0.0001, now, 0.09);
        this.buildSend.gain.setTargetAtTime(0.0001, now, 0.09);
      }
      this.mode = 'intro';
      this.introStep = 0;
      if (this.started) this.syncCustomTrack();
    }
    if (!justResolved) this.playTitleSting();
  }

  unlock() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (!this.started) {
      this.started = true;
      this.nextNoteTime = ctx.currentTime + 0.06;
      this.timer = setInterval(() => this.schedule(), 25);
    }
    this.syncCustomTrack();
  }

  setEnabled(on) {
    this.enabled = Boolean(on);
    if (this.master && this.ctx) {
      const now = this.ctx.currentTime;
      this.master.gain.cancelScheduledValues(now);
      this.master.gain.setTargetAtTime(this.enabled ? 0.54 : 0, now, 0.04);
    }
    if (this.activeAudio) {
      if (this.enabled) {
        this.activeAudio.play().catch(() => {});
        this.fadeAudio(this.activeAudio, 0.72, 220);
      } else {
        this.fadeAudio(this.activeAudio, 0, 180, true);
      }
    }
    return this.enabled;
  }

  toggle() {
    if (!this.started) this.unlock();
    return this.setEnabled(!this.enabled);
  }

  setIntensity(rejections, threshold, mode = 'forms') {
    const prevMode = this.mode;
    this.rejections = rejections;
    this.threshold = Math.max(1, threshold || 18);
    this.mode = mode;

    if (prevMode !== 'intro' && mode === 'intro') {
      this.introStep = 0;
    }
    if (prevMode === 'crawl' && mode !== 'crawl') {
      // Leaving the crawl for the desktop (Skip Intro): the cue stops counting and ducks out.
      this.buildResolve = null;
      if (this.ctx && this.buildBus) {
        const now = this.ctx.currentTime;
        this.buildBus.gain.setTargetAtTime(0.0001, now, 0.09);
        this.buildSend.gain.setTargetAtTime(0.0001, now, 0.09);
      }
    }
    if (prevMode !== 'materials' && mode === 'materials' && this.ctx && this.enabled && !this.getActiveTrackUrl()) {
      this.playBreakdownSting();
    } else if (prevMode !== mode && (mode === 'workshop' || mode === 'welding') && this.ctx && this.enabled && !this.getActiveTrackUrl()) {
      this.playBenchShiftSting(mode === 'welding');
    }
    if (this.started) {
      this.syncCustomTrack();
    }
  }

  getLevel() {
    const r = this.rejections;
    let active = 0;
    for (const t of this.tiers) {
      if (r >= t.minRejections) active = t.level;
    }
    return active;
  }

  getActiveTrackUrl() {
    if (this.mode === 'standby') return '';
    if (this.mode === 'crawl') return this.specialTracks.crawl || '';
    if (this.mode === 'intro') return this.specialTracks.intro || '';
    if (this.mode === 'materials') return this.specialTracks.materials || '';
    if (this.mode === 'workshop') return this.specialTracks.workshop || '';
    if (this.mode === 'welding') return this.specialTracks.welding || '';
    const lvl = this.getLevel();
    const tier = this.tiers.find((t) => t.level === lvl);
    return (tier && tier.track) || '';
  }

  fadeAudio(audio, targetVol, durationMs, pauseOnZero = false) {
    const prev = this.fadeTimers.get(audio);
    if (prev) clearInterval(prev);
    const startVol = audio.volume;
    const steps = Math.max(1, Math.round(durationMs / 30));
    let n = 0;
    const id = setInterval(() => {
      n += 1;
      const k = Math.min(1, n / steps);
      audio.volume = Math.max(0, Math.min(1, startVol + (targetVol - startVol) * k));
      if (k >= 1) {
        clearInterval(id);
        this.fadeTimers.delete(audio);
        if (pauseOnZero && targetVol <= 0.001) {
          audio.pause();
        }
      }
    }, 30);
    this.fadeTimers.set(audio, id);
  }

  syncCustomTrack() {
    const url = this.getActiveTrackUrl();
    if (url === this.activeTrackUrl) {
      if (this.activeAudio && this.enabled && this.activeAudio.paused) {
        this.activeAudio.play().catch(() => {});
      }
      return;
    }
    const prevAudio = this.activeAudio;
    this.activeTrackUrl = url || null;
    if (prevAudio) {
      this.fadeAudio(prevAudio, 0, this.crossfadeMs, true);
    }
    if (!url) {
      this.activeAudio = null;
      return;
    }
    let audio = this.audioPool.get(url);
    if (!audio) {
      audio = new Audio(url);
      audio.loop = true;
      audio.preload = 'auto';
      audio.volume = 0;
      this.audioPool.set(url, audio);
    }
    this.activeAudio = audio;
    if (this.enabled) {
      audio.play().catch(() => {});
      this.fadeAudio(audio, 0.72, this.crossfadeMs);
    }
  }

  schedule() {
    if (!this.ctx || this.ctx.state !== 'running') return;
    // If the scheduler was starved (a throttled background tab), pick the beat up from now rather than
    // firing everything it missed at once.
    if (this.nextNoteTime < this.ctx.currentTime - 0.3) this.nextNoteTime = this.ctx.currentTime + 0.02;
    while (this.nextNoteTime < this.ctx.currentTime + 0.14) {
      this.triggerStep(this.step, this.nextNoteTime);
      this.nextNoteTime += this.stepDur;
      this.step = (this.step + 1) % 64; // 4-bar minor cycle
    }
  }

  midiToHz(m) {
    return 440 * Math.pow(2, (m - 69) / 12);
  }

  onBeat(fn) {
    this.beatListeners.add(fn);
    return () => this.beatListeners.delete(fn);
  }

  emitBeatAt(t, info) {
    if (!this.ctx || !this.beatListeners.size) return;
    const delayMs = Math.max(0, (t - this.ctx.currentTime) * 1000);
    setTimeout(() => {
      if (!this.enabled || this.mode !== 'forms') return;
      for (const fn of this.beatListeners) fn(info);
    }, delayMs);
  }

  triggerStep(step, t) {
    if (this.mode === 'standby') return;
    if (this.mode === 'crawl') {
      // The cue keeps count even when muted, so it still calls the title in on time.
      if (this.buildStep < this.buildTotal) {
        const cueStep = this.buildStep;
        this.buildStep += 1;
        if (this.enabled && !this.activeTrackUrl) this.triggerBuildupStep(cueStep, t, this.buildTotal);
        return;
      }
      this.resolveBuildup(t); // falls through: this same step is the theme's first downbeat
    }
    if (!this.enabled) return;
    const level = this.getLevel();
    const inBar = step % 16;

    // Emit blood-pressure beat sync even if a custom track is playing at matching tempo
    if (this.mode === 'forms' && (inBar === 0 || (level >= 2 && inBar === 8))) {
      this.emitBeatAt(t, { downbeat: inBar === 0, level, bpm: this.bpm });
    }

    if (this.activeTrackUrl) return;
    if (this.mode === 'intro') {
      this.triggerIntroStep(this.introStep, t);
      this.introStep = (this.introStep + 1) % 128; // 8-bar Carpenter x Common Man fanfare cycle
      return;
    }
    if (this.mode === 'materials') {
      this.triggerMaterialsBridgeStep(step, t);
      return;
    }
    if (this.mode === 'workshop') {
      this.triggerWorkshopStep(step, t);
      return;
    }
    if (this.mode === 'welding') {
      this.triggerWeldingStep(step, t);
      return;
    }

    const ratio = Math.min(1, this.rejections / this.threshold);
    const bar = Math.floor(step / 16);

    // LAYER 0 (0+): "Tick of the Clock" slow, cold metronome + muffled sub-pulse
    if (inBar % 4 === 0) {
      const beat = inBar / 4;
      this.clockTick(t, beat === 0 ? 0.95 : 0.58, beat === 2 ? 1380 : 1820);
    }
    if (inBar === 0 || (level >= 3 && inBar === 8)) {
      this.subKick(t, 0.28 + ratio * 0.20);
    }
    if (level === 0 && inBar === 0) {
      // Subtle menacing D2 sawtooth undertone right from the opening ticks
      this.noirSawBass(t, this.midiToHz(38), this.stepDur * 3.2, 195, 0.065);
    }

    // LAYER 1 (3+): Sinister stalking 80s sawtooth bass (strictly D Phrygian / Harmonic Minor)
    // Bars: D2 pedal | D2 w/ Eb2 half-step dread | Bb1 dark minor | A1->C#2 diminished tension
    if (level >= 1) {
      const barNotes = [
        [38, 38, 38, 38, 38, 38, 39, 38, 38, 38, 38, 38, 38, 38, 37, 38], // D2 w/ Eb2 & C#2 creep
        [38, 38, 38, 38, 41, 38, 39, 38, 38, 38, 38, 38, 37, 38, 33, 37], // Dm -> Phrygian bite
        [34, 34, 34, 34, 38, 34, 34, 34, 34, 34, 37, 34, 34, 34, 33, 34], // Bb1 dark pedal
        [33, 33, 33, 33, 37, 33, 33, 33, 33, 33, 39, 37, 33, 33, 37, 33], // A1 -> C#2/Eb2 dread
      ];
      const playStep = level >= 2 ? true : (inBar % 2 === 0);
      if (playStep) {
        const note = barNotes[bar][inBar];
        const cutoff = 230 + ratio * 980 + (inBar === 0 || inBar === 6 ? 190 : 0);
        const vol = 0.12 + ratio * 0.085;
        this.noirSawBass(t, this.midiToHz(note), this.stepDur * (level >= 2 ? 0.88 : 1.5), cutoff, vol);
      }
    }

    // LAYER 2 (6+): Cold sinister 80s Prophet/OB detuned sawtooth sweep (NO major chords, NO harmonium!)
    // Bar 0-1: Dm [D2, A2, F3] -> Bar 2: Gm/Bb [Bb1, G2, D3] -> Bar 3: A(b9) Phrygian [A1, Bb2, E3]
    if (level >= 2) {
      if (inBar === 0 && bar === 0) {
        this.sinisterSawSwell(t, [38, 45, 53], this.stepDur * 30, 0.068 + ratio * 0.032, 540 + ratio * 720);
      } else if (inBar === 0 && bar === 2) {
        this.sinisterSawSwell(t, [34, 43, 50], this.stepDur * 15, 0.068 + ratio * 0.032, 500 + ratio * 680);
      } else if (inBar === 0 && bar === 3) {
        this.sinisterSawSwell(t, [33, 46, 52], this.stepDur * 15, 0.072 + ratio * 0.035, 580 + ratio * 760);
      }
      // Sparse dark gated 80s rim/snare only on beat 3 (half-time noir feel, never upbeat!)
      if (inBar === 8) {
        this.noirSnare(t, 0.085 + ratio * 0.09);
      }
    }

    // LAYER 3 (9+): Chilling John Carpenter minor synth ostinato (icy staccato saw+pulse w/ dark echo)
    if (level >= 3) {
      // Unsettling D harmonic/Phrygian 8th-note cell (D5, C#5, D5, A4, Bb4, A4, F4, Eb4)
      const ost = [74, 73, 74, 69, 70, 69, 65, 63];
      if (inBar % 2 === 0) {
        const idx = ((bar * 8) + (inBar / 2)) % ost.length;
        const accent = (inBar === 0 || inBar === 4 || inBar === 12) ? 1.15 : 0.72;
        this.carpenterArp(t, this.midiToHz(ost[idx]), this.stepDur * 1.25, (0.068 + ratio * 0.038) * accent);
      }
    }

    // LAYER 4 (13+): Full John Carpenter Horror Sawtooth Lead + cold metallic tension ticks
    if (level >= 4) {
      if (inBar % 4 === 2) {
        this.tensionHat(t, 0.032);
      }
      // Slow, menacing D harmonic minor lead line (never frantic, pure dread)
      const leadMap = {
        0: [69, 8],   // A4
        8: [70, 8],   // Bb4
        16: [73, 6],  // C#5 (sinister leading tone)
        22: [74, 10], // D5
        32: [75, 6],  // Eb5 (Phrygian horror peak!)
        38: [74, 10], // D5
        48: [73, 8],  // C#5
        56: [69, 8],  // A4
      };
      const hit = leadMap[step];
      if (hit) {
        this.horrorSawLead(t, this.midiToHz(hit[0]), this.stepDur * hit[1], 0.092);
      }
    }
  }

  // ACT 2 HANDOFF: Cold, methodical industrial "Carpenter Bridge" on the Materials tab
  triggerMaterialsBridgeStep(step, t) {
    const bar = Math.floor(step / 16);
    const inBar = step % 16;

    // Slow steel-shop heartbeat: heavy sub kick + cold metallic anvil hit on beat 3
    if (inBar === 0) this.subKick(t, 0.34);
    if (inBar === 8) this.metalPulse(t, 0.15);
    if (inBar % 4 === 0) this.clockTick(t, 0.28, 860);

    // Cold dark open-fifth sawtooth drone (D -> C -> Bb -> A)
    if (inBar === 0) {
      const drones = [[38, 45, 50], [36, 43, 48], [34, 41, 46], [33, 40, 45]];
      this.sinisterSawSwell(t, drones[bar], this.stepDur * 15.6, 0.072, 340);
    }
    // Methodical low sawtooth pulse
    if (inBar % 4 === 0 || inBar % 4 === 2) {
      const roots = [38, 36, 34, 33];
      this.noirSawBass(t, this.midiToHz(roots[bar]), this.stepDur * 1.65, 290, 0.13);
    }
  }

  // ACT 2 BAY 2 BENCH (Spec / Strip / Hang): steady industrial fabrication groove
  triggerWorkshopStep(step, t) {
    const bar = Math.floor(step / 16); // 0..3
    const inBar = step % 16;
    const sd = this.stepDur;

    if (inBar % 4 === 0) this.subKick(t, inBar === 0 ? 0.34 : 0.22);
    if (inBar === 8) {
      this.noirSnare(t, 0.085);
      this.metalPulse(t, 0.14);
    }
    if (inBar === 4 || inBar === 12) this.clockTick(t, 0.42, 1180);

    if (inBar % 2 === 0) {
      const bassBars = [
        [38, 38, 41, 38, 38, 33, 38, 40],
        [34, 34, 38, 34, 34, 29, 34, 36],
        [31, 31, 34, 31, 31, 38, 31, 33],
        [33, 33, 37, 33, 33, 40, 37, 33],
      ];
      const note = bassBars[bar][inBar >> 1];
      const accent = inBar === 0 || inBar === 8 ? 1.15 : 0.82;
      this.noirSawBass(t, this.midiToHz(note), sd * 1.45, inBar === 0 ? 540 : 380, 0.14 * accent);
    }
    if (inBar === 0) {
      const pads = [[38, 45, 53], [34, 41, 50], [31, 38, 46], [33, 40, 49]];
      this.sinisterSawSwell(t, pads[bar], sd * 15.6, 0.068, 480);
    }
    if (step % 32 === 0) {
      this.dungeonBell(t, bar === 0 ? 69 : 74, 2.1, 0.036);
    }
  }

  // ACT 2 BAY 2 WELDING PHASE (Weld / Pour / Wire): intense driving 16th-note industrial gear-shift
  triggerWeldingStep(step, t) {
    const bar = Math.floor(step / 16); // 0..3
    const inBar = step % 16;
    const sd = this.stepDur;

    if (inBar % 4 === 0) this.subKick(t, inBar === 0 ? 0.42 : 0.32);
    if (inBar === 4 || inBar === 12) this.noirSnare(t, 0.13);
    if (inBar % 2 === 1) this.tensionHat(t, inBar % 4 === 3 ? 0.045 : 0.025);
    if (inBar === 8 || inBar === 14) this.metalPulse(t, inBar === 8 ? 0.17 : 0.12);

    const bassBars = [
      [38, 50, 38, 38, 41, 38, 45, 38, 38, 50, 38, 41, 38, 45, 39, 38],
      [34, 46, 34, 34, 38, 34, 41, 34, 34, 46, 34, 38, 34, 41, 36, 34],
      [31, 43, 31, 31, 34, 31, 38, 31, 33, 45, 33, 34, 33, 38, 37, 33],
      [33, 45, 33, 33, 37, 33, 40, 33, 33, 45, 33, 39, 37, 33, 37, 33],
    ];
    const bassNote = bassBars[bar][inBar];
    const accent = inBar % 4 === 0 ? 1.18 : 0.78;
    this.noirSawBass(t, this.midiToHz(bassNote), sd * 0.85, inBar % 4 === 0 ? 980 : 660, 0.155 * accent);

    if (inBar === 0) {
      const pads = [[38, 45, 53], [34, 41, 50], [31, 38, 46], [33, 40, 49]];
      this.sinisterSawSwell(t, pads[bar], sd * 15.6, 0.085, 920);
    }
    if (inBar % 2 === 0) {
      const ost = [74, 77, 81, 77, 75, 74, 73, 69];
      this.carpenterArp(t, this.midiToHz(ost[(inBar >> 1) % ost.length]), sd * 1.2, inBar % 4 === 0 ? 0.085 : 0.058);
    }
    const leadMap = {
      0: [74, 10],
      16: [70, 10],
      32: [75, 8],
      40: [74, 8],
      48: [73, 8],
      56: [76, 8],
    };
    const lead = leadMap[step];
    if (lead) {
      this.horrorSawLead(t, this.midiToHz(lead[0]), sd * lead[1], 0.095);
    }
  }

  // ---- Sinister 80s Analog Synth Voices ----

  clockTick(t, vol, freq) {
    const c = this.ctx;
    const src = c.createBufferSource();
    src.buffer = this.noiseBuf;
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(freq, t);
    bp.Q.value = 3.6;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.15 * vol, t + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.026);
    src.connect(bp); bp.connect(g); g.connect(this.musicBus);
    src.start(t, Math.random() * 0.8);
    src.stop(t + 0.032);

    const o = c.createOscillator(), og = c.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(freq * 0.38, t);
    o.frequency.exponentialRampToValueAtTime(freq * 0.19, t + 0.02);
    og.gain.setValueAtTime(0.055 * vol, t);
    og.gain.exponentialRampToValueAtTime(0.0001, t + 0.022);
    o.connect(og); og.connect(this.musicBus);
    o.start(t); o.stop(t + 0.028);
  }

  subKick(t, vol) {
    const c = this.ctx;
    const o = c.createOscillator(), g = c.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(88, t);
    o.frequency.exponentialRampToValueAtTime(34.5, t + 0.13);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);
    o.connect(g); g.connect(this.musicBus);
    o.start(t); o.stop(t + 0.34);
  }

  // Twin-detuned resonant 80s neon-noir sawtooth bass
  noirSawBass(t, freq, dur, cutoff, vol) {
    const c = this.ctx;
    const o1 = c.createOscillator(), o2 = c.createOscillator();
    o1.type = 'sawtooth'; o2.type = 'sawtooth';
    o1.frequency.setValueAtTime(freq, t);
    o2.frequency.setValueAtTime(freq, t);
    o2.detune.value = -9;

    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 5.2;
    lp.frequency.setValueAtTime(cutoff * 1.55, t);
    lp.frequency.exponentialRampToValueAtTime(Math.max(105, cutoff * 0.42), t + dur);

    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.007);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    o1.connect(lp); o2.connect(lp);
    lp.connect(g); g.connect(this.musicBus);
    o1.start(t); o2.start(t);
    o1.stop(t + dur + 0.025); o2.stop(t + dur + 0.025);
  }

  // Cold sweeping 80s Prophet/OB sawtooth drone (replaces harmonium-like pad completely!)
  sinisterSawSwell(t, midiNotes, dur, vol, peakCutoff = 760) {
    const c = this.ctx;
    // Two cascaded lowpass filters for that rich 24dB/oct 80s analog sawtooth sweep
    const lp1 = c.createBiquadFilter(), lp2 = c.createBiquadFilter();
    lp1.type = 'lowpass'; lp2.type = 'lowpass';
    lp1.Q.value = 3.8; lp2.Q.value = 2.0;
    lp1.frequency.setValueAtTime(185, t);
    lp1.frequency.exponentialRampToValueAtTime(peakCutoff, t + dur * 0.46);
    lp1.frequency.exponentialRampToValueAtTime(150, t + dur);
    lp2.frequency.setValueAtTime(260, t);
    lp2.frequency.exponentialRampToValueAtTime(peakCutoff * 1.35, t + dur * 0.46);
    lp2.frequency.exponentialRampToValueAtTime(190, t + dur);

    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + Math.min(0.65, dur * 0.24));
    g.gain.setValueAtTime(vol * 0.88, t + dur * 0.72);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    const wetSend = c.createGain();
    wetSend.gain.value = 0.24;

    lp1.connect(lp2);
    lp2.connect(g);
    g.connect(this.musicBus);
    g.connect(wetSend);
    wetSend.connect(this.delaySend);

    for (const m of midiNotes) {
      const f = this.midiToHz(m);
      for (const det of [-14, 14]) {
        const o = c.createOscillator();
        o.type = 'sawtooth';
        o.frequency.setValueAtTime(f, t);
        o.detune.value = det;
        o.connect(lp1);
        o.start(t); o.stop(t + dur + 0.06);
      }
    }
  }

  // Dark gated 80s noir snare on beat 3 (heavy, spacious, never upbeat)
  noirSnare(t, vol) {
    const c = this.ctx;
    const src = c.createBufferSource();
    src.buffer = this.noiseBuf;
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1150, t);
    bp.Q.value = 0.75;
    const g = c.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.19);
    src.connect(bp); bp.connect(g); g.connect(this.musicBus);
    src.start(t, Math.random() * 0.6); src.stop(t + 0.21);
  }

  // Icy John Carpenter staccato saw+square arpeggio
  carpenterArp(t, freq, dur, vol) {
    const c = this.ctx;
    const o1 = c.createOscillator(), o2 = c.createOscillator();
    o1.type = 'sawtooth'; o2.type = 'square';
    o1.frequency.setValueAtTime(freq, t);
    o2.frequency.setValueAtTime(freq * 0.5, t);
    o1.detune.value = 5;
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 4.5;
    lp.frequency.setValueAtTime(2200, t);
    lp.frequency.exponentialRampToValueAtTime(420, t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const subG = c.createGain(); subG.gain.value = 0.28;
    o1.connect(lp); o2.connect(subG); subG.connect(lp);
    lp.connect(g); g.connect(this.musicBus); g.connect(this.delaySend);
    o1.start(t); o2.start(t);
    o1.stop(t + dur + 0.03); o2.stop(t + dur + 0.03);
  }

  // Brooding John Carpenter horror sawtooth lead w/ eerie vibrato
  horrorSawLead(t, freq, dur, vol) {
    const c = this.ctx;
    const o1 = c.createOscillator(), o2 = c.createOscillator();
    o1.type = 'sawtooth'; o2.type = 'sawtooth';
    o1.frequency.setValueAtTime(freq, t);
    o2.frequency.setValueAtTime(freq * 0.5, t);
    o1.detune.value = 9;
    o2.detune.value = -7;

    // Subtle sinister analog pitch drift/vibrato
    const vib = c.createOscillator(), vibG = c.createGain();
    vib.type = 'sine'; vib.frequency.value = 4.8;
    vibG.gain.value = 6.5;
    vib.connect(vibG); vibG.connect(o1.detune);

    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 5.5;
    lp.frequency.setValueAtTime(620, t);
    lp.frequency.exponentialRampToValueAtTime(1950, t + dur * 0.32);
    lp.frequency.exponentialRampToValueAtTime(480, t + dur);

    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.055);
    g.gain.setValueAtTime(vol * 0.85, t + dur * 0.76);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    const subG = c.createGain(); subG.gain.value = 0.42;
    o1.connect(lp); o2.connect(subG); subG.connect(lp);
    lp.connect(g); g.connect(this.musicBus); g.connect(this.delaySend);
    o1.start(t); o2.start(t); vib.start(t);
    o1.stop(t + dur + 0.05); o2.stop(t + dur + 0.05); vib.stop(t + dur + 0.05);
  }

  tensionHat(t, vol) {
    const c = this.ctx;
    const src = c.createBufferSource();
    src.buffer = this.noiseBuf;
    const hp = c.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 6200;
    const g = c.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.036);
    src.connect(hp); hp.connect(g); g.connect(this.musicBus);
    src.start(t, Math.random() * 0.8); src.stop(t + 0.045);
  }

  metalPulse(t, vol) {
    const c = this.ctx;
    for (const [f, amp, d] of [[280, 1.0, 0.24], [635, 0.55, 0.17], [1180, 0.25, 0.12]]) {
      const o = c.createOscillator(), g = c.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(vol * amp, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(g); g.connect(this.musicBus);
      o.start(t); o.stop(t + d + 0.02);
    }
  }

  // Resonant orchestral-industrial timpani boom (Fanfare for the Common Man energy!)
  timpaniBoom(t, freq, vol) {
    const c = this.ctx;
    const o1 = c.createOscillator(), o2 = c.createOscillator();
    o1.type = 'sine';
    o2.type = 'triangle';
    o1.frequency.setValueAtTime(freq * 1.18, t);
    o1.frequency.exponentialRampToValueAtTime(freq, t + 0.085);
    o2.frequency.setValueAtTime(freq * 1.5, t);
    o2.frequency.exponentialRampToValueAtTime(freq * 1.49, t + 0.14);

    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(420, t);
    lp.frequency.exponentialRampToValueAtTime(135, t + 0.55);

    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.68);

    const g2 = c.createGain();
    g2.gain.value = 0.32;
    o1.connect(lp); o2.connect(g2); g2.connect(lp);
    lp.connect(g); g.connect(this.musicBus);
    o1.start(t); o2.start(t);
    o1.stop(t + 0.72); o2.stop(t + 0.72);

    // Mallet skin thump transient
    const src = c.createBufferSource();
    src.buffer = this.noiseBuf;
    const nbp = c.createBiquadFilter();
    nbp.type = 'bandpass';
    nbp.frequency.setValueAtTime(320, t);
    nbp.Q.value = 1.4;
    const ng = c.createGain();
    ng.gain.setValueAtTime(vol * 0.42, t);
    ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.055);
    src.connect(nbp); nbp.connect(ng); ng.connect(this.musicBus);
    src.start(t, Math.random() * 0.5); src.stop(t + 0.07);
  }

  // Massive 80s Prophet-5 / GX-1 analog brass fanfare voice (punchy brass filter envelope + dark tape echo)
  fanfareBrass(t, midiNotes, dur, vol, bright = 2400) {
    const c = this.ctx;
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 2.6;
    lp.frequency.setValueAtTime(240, t);
    lp.frequency.exponentialRampToValueAtTime(bright, t + Math.min(0.095, dur * 0.25));
    lp.frequency.exponentialRampToValueAtTime(Math.max(680, bright * 0.46), t + dur);

    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.042);
    g.gain.setValueAtTime(vol * 0.86, t + dur * 0.74);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    const wet = c.createGain();
    wet.gain.value = 0.34;

    lp.connect(g);
    g.connect(this.musicBus);
    g.connect(wet);
    wet.connect(this.delaySend);

    for (const m of midiNotes) {
      const f = this.midiToHz(m);
      for (const det of [-9, 0, 9]) {
        const o = c.createOscillator();
        o.type = 'sawtooth';
        o.frequency.setValueAtTime(f, t);
        o.detune.value = det;
        o.connect(lp);
        o.start(t);
        o.stop(t + dur + 0.06);
      }
    }
  }

  // Dark Dungeon Synth lo-fi medieval pipe/choir organ pad (eerie slow drift + resonant hollow body)
  dungeonOrganPad(t, midiNotes, dur, vol) {
    const c = this.ctx;
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(640, t);
    bp.frequency.exponentialRampToValueAtTime(980, t + dur * 0.5);
    bp.frequency.exponentialRampToValueAtTime(520, t + dur);
    bp.Q.value = 1.6;

    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + Math.min(0.45, dur * 0.2));
    g.gain.setValueAtTime(vol * 0.85, t + dur * 0.78);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    const wet = c.createGain();
    wet.gain.value = 0.42;

    bp.connect(g);
    g.connect(this.musicBus);
    g.connect(wet);
    wet.connect(this.delaySend);

    // Subtle haunted cassette pitch wobble
    const lfo = c.createOscillator(), lfoG = c.createGain();
    lfo.type = 'sine';
    lfo.frequency.value = 3.2;
    lfoG.gain.value = 8;
    lfo.connect(lfoG);
    lfo.start(t);
    lfo.stop(t + dur + 0.08);

    for (const m of midiNotes) {
      const f = this.midiToHz(m);
      const o1 = c.createOscillator(), o2 = c.createOscillator();
      o1.type = 'square';
      o2.type = 'triangle';
      o1.frequency.setValueAtTime(f, t);
      o2.frequency.setValueAtTime(f * 2, t);
      o1.detune.value = -7;
      o2.detune.value = 9;
      lfoG.connect(o1.detune);
      const subG = c.createGain();
      subG.gain.value = 0.45;
      o1.connect(bp);
      o2.connect(subG);
      subG.connect(bp);
      o1.start(t); o2.start(t);
      o1.stop(t + dur + 0.06); o2.stop(t + dur + 0.06);
    }
  }

  // 16-bit SNES / Legend of Zelda MIDI heroic square+saw adventure horn lead
  midiZeldaBrass(t, midiNote, dur, vol) {
    const c = this.ctx;
    const freq = this.midiToHz(midiNote);
    const o1 = c.createOscillator(), o2 = c.createOscillator();
    o1.type = 'square';
    o2.type = 'sawtooth';
    o1.frequency.setValueAtTime(freq, t);
    o2.frequency.setValueAtTime(freq, t);
    o2.detune.value = 6;

    // Slight heroic MIDI vibrato on held notes
    const vib = c.createOscillator(), vibG = c.createGain();
    vib.type = 'sine';
    vib.frequency.value = 5.4;
    vibG.gain.setValueAtTime(0, t);
    vibG.gain.linearRampToValueAtTime(8, t + Math.min(0.24, dur * 0.45));
    vib.connect(vibG);
    vibG.connect(o1.detune);
    vibG.connect(o2.detune);

    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 2.4;
    lp.frequency.setValueAtTime(340, t);
    lp.frequency.exponentialRampToValueAtTime(2800, t + 0.045);
    lp.frequency.exponentialRampToValueAtTime(1450, t + dur);

    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.014);
    g.gain.setValueAtTime(vol * 0.84, t + dur * 0.72);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    const wet = c.createGain();
    wet.gain.value = 0.36;

    o1.connect(lp);
    o2.connect(lp);
    lp.connect(g);
    g.connect(this.musicBus);
    g.connect(wet);
    wet.connect(this.delaySend);

    o1.start(t); o2.start(t); vib.start(t);
    o1.stop(t + dur + 0.04); o2.stop(t + dur + 0.04); vib.stop(t + dur + 0.04);
  }

  // Haunted Dark Dungeon Synth metallic FM tubular bell toll
  dungeonBell(t, midiNote, dur, vol) {
    const c = this.ctx;
    const base = this.midiToHz(midiNote);
    for (const [ratio, amp, decay] of [[1.0, 1.0, dur], [2.76, 0.42, dur * 0.65], [4.07, 0.22, dur * 0.42]]) {
      const o = c.createOscillator(), g = c.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(base * ratio, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(vol * amp, t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
      o.connect(g);
      g.connect(this.musicBus);
      g.connect(this.delaySend);
      o.start(t);
      o.stop(t + decay + 0.04);
    }
  }

  // INTRO CRAWL: 8-bar John Williams x John Carpenter x Fanfare for the Common Man x 16-bit Zelda x Dark Dungeon Synth
  // Heroic rising 5ths & adventure MIDI fanfare over haunted dungeon organ, tubular bells, timpani, and Carpenter bass!
  triggerIntroStep(step, t) {
    const bar = Math.floor(step / 16); // 0..7
    const inBar = step % 16;
    const sd = this.stepDur;

    // 1. John Carpenter stalking minor sawtooth pulse bed (with weird Phrygian Eb twist in Bar 5!)
    if (inBar % 2 === 0) {
      const bassBar = [38, 38, 34, 36, 38, 39, 34, 33][bar]; // D2, D2, Bb1, C2, D2, Eb2(weird!), Bb1, A1
      const accent = inBar === 0 || inBar === 8 ? 1.15 : 0.75;
      this.noirSawBass(t, this.midiToHz(bassBar), sd * 1.45, 250 + bar * 30, 0.088 * accent);
    }

    // 2. Copland "Fanfare for the Common Man" Timpani Thunder + Heroic Adventure March Cadence
    const timpHits = {
      0: [38, 0.46],
      6: [33, 0.34],
      8: [38, 0.48],
      16: [38, 0.40],
      28: [33, 0.32],
      32: [34, 0.42],
      40: [33, 0.36],
      48: [36, 0.42],
      56: [38, 0.46],
      64: [38, 0.48],
      72: [33, 0.38],
      80: [39, 0.46], // Weird ominous Eb2 dungeon-synth boom!
      88: [38, 0.40],
      96: [34, 0.44],
      104: [33, 0.40],
      112: [33, 0.48],
    };
    if (timpHits[step]) {
      this.timpaniBoom(t, this.midiToHz(timpHits[step][0]), timpHits[step][1]);
    }
    if (bar === 7 && inBar >= 8 && inBar % 2 === 0) {
      const rollVol = 0.20 + ((inBar - 8) / 8) * 0.26;
      this.timpaniBoom(t, this.midiToHz(inBar >= 14 ? 38 : 33), rollVol);
    }

    // 3. Haunted Dark Dungeon Synth Organ/Choir Pad every 2 bars (inspiring Dorian -> weird Phrygian twist!)
    if (inBar === 0 && bar % 2 === 0) {
      const organChords = {
        0: [50, 57, 62],     // D open 5th (noble medieval)
        2: [46, 53, 60],     // Bb add9 (Zelda overworld warmth)
        4: [50, 57, 65],     // Dm (dark grandeur)
        6: [46, 51, 57],     // Weird dark dungeon-synth Bb-Eb-A tritone-tinged suspension!
      };
      this.dungeonOrganPad(t, organChords[bar], sd * 31, 0.068);
    }

    // 4. Haunted Dungeon Tubular Bell Tolls on dramatic downbeats
    const bells = {
      0: [74, 2.2, 0.055],  // D5
      32: [70, 2.0, 0.050], // Bb4
      64: [74, 2.4, 0.060], // D5
      80: [75, 2.2, 0.058], // Eb5 (weird eerie dungeon-synth chill!)
      112: [73, 2.2, 0.058], // C#5 (harmonic minor leading bell!)
    };
    if (bells[step]) {
      const [note, dur, vol] = bells[step];
      this.dungeonBell(t, note, dur, vol);
    }

    // 5. John Williams x Legend of Zelda 16-bit MIDI Heroic Fanfare Melody (inspiring, noble, then weirdly dark!)
    const zeldaMelody = {
      // Bar 0-1: Heroic Zelda/Williams rising fifth pickup -> noble fanfare call!
      12: [69, 4, 0.088], // A4 pickup
      16: [74, 6, 0.105], // D5! (heroic 5th leap)
      22: [69, 2, 0.082], // A4
      24: [74, 2, 0.090], // D5
      26: [76, 6, 0.102], // E5 (soaring Star Wars/Zelda adventure lift!)
      // Bar 2: Heroic medieval step-up (F5 -> E5 -> D5 -> C5)
      32: [77, 6, 0.100], // F5
      38: [76, 2, 0.085], // E5
      40: [74, 4, 0.095], // D5
      44: [72, 4, 0.090], // C5
      // Bar 3: Fanfare for the Common Man open-fourth leap (G4 -> C5 -> D5 -> A4)
      48: [67, 4, 0.092], // G4
      52: [72, 4, 0.098], // C5
      56: [74, 6, 0.105], // D5
      62: [69, 2, 0.084], // A4
      // Bar 4: Triumphant summit blast (A4 -> D5 -> F5 -> A5!)
      64: [74, 6, 0.108], // D5
      70: [77, 4, 0.100], // F5
      74: [81, 6, 0.106], // A5 (glorious heroic peak!)
      // Bar 5: THE WEIRD DUNGEON-SYNTH TWIST (Eb5 -> D5 -> C#5 -> A4 — eerie dark fantasy!)
      80: [75, 6, 0.104], // Eb5 (sudden eerie Phrygian twist!)
      86: [74, 2, 0.088], // D5
      88: [73, 4, 0.096], // C#5 (weird gothic tension!)
      92: [69, 4, 0.088], // A4
      // Bar 6-7: Inspiring dark-heroic resolution climb (Bb4 -> C5 -> D5 -> E5 -> A4)
      96: [70, 6, 0.098],  // Bb4
      102: [72, 4, 0.095], // C5
      106: [74, 6, 0.102], // D5
      112: [76, 8, 0.105], // E5 (suspended noble tension!)
      120: [73, 6, 0.096], // C#5 leading back into D5!
    };
    if (zeldaMelody[step]) {
      const [note, lenSteps, vol] = zeldaMelody[step];
      this.midiZeldaBrass(t, note, sd * lenSteps, vol);
    }

    // 6. Big 80s Prophet/GX-1 Fanfare Brass Stabs reinforcing key hero downbeats
    const brassStabs = {
      16: [[50, 57, 62], 8, 0.072, 2300],
      48: [[48, 55, 60], 6, 0.068, 2100],
      64: [[50, 57, 62, 69], 10, 0.082, 2700],
      80: [[51, 58, 63], 8, 0.075, 2200], // Eb5 weird brass stab!
      112: [[45, 52, 57, 64], 12, 0.078, 2500],
    };
    if (brassStabs[step]) {
      const [notes, lenSteps, vol, bright] = brassStabs[step];
      this.fanfareBrass(t, notes, sd * lenSteps, vol, bright);
    }

    // 7. Sparse gated 80s noir snare on Bar 4-6 beat 3
    if (bar >= 4 && bar <= 6 && inBar === 8) {
      this.noirSnare(t, 0.082);
    }
  }

  // Distant analog horn for the build-up cue: the title theme's lead heard from further off. Twin saws and a
  // hollow sub through a low-pass that opens as the cue climbs, with a slow vibrato on held notes.
  buildHorn(t, midiNote, dur, vol, bright = 1200) {
    const c = this.ctx;
    const freq = this.midiToHz(midiNote);
    const o1 = c.createOscillator(), o2 = c.createOscillator(), o3 = c.createOscillator();
    o1.type = 'sawtooth'; o2.type = 'sawtooth'; o3.type = 'square';
    o1.frequency.setValueAtTime(freq, t);
    o2.frequency.setValueAtTime(freq, t);
    o3.frequency.setValueAtTime(freq * 0.5, t);
    o1.detune.value = -6;
    o2.detune.value = 6;

    const vib = c.createOscillator(), vibG = c.createGain();
    vib.type = 'sine';
    vib.frequency.value = 5.1;
    vibG.gain.setValueAtTime(0, t);
    vibG.gain.setValueAtTime(0, t + Math.min(0.4, dur * 0.4));
    vibG.gain.linearRampToValueAtTime(7, t + Math.min(0.9, dur * 0.8));
    vib.connect(vibG);
    vibG.connect(o1.detune);
    vibG.connect(o2.detune);

    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 1.8;
    lp.frequency.setValueAtTime(260, t);
    lp.frequency.exponentialRampToValueAtTime(bright, t + Math.min(0.18, dur * 0.4));
    lp.frequency.exponentialRampToValueAtTime(Math.max(320, bright * 0.62), t + dur);

    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + Math.min(0.09, dur * 0.3));
    g.gain.setValueAtTime(vol * 0.84, t + dur * 0.72);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    const subG = c.createGain();
    subG.gain.value = 0.26;
    const wet = c.createGain();
    wet.gain.value = 0.4;

    o1.connect(lp); o2.connect(lp); o3.connect(subG); subG.connect(lp);
    lp.connect(g);
    g.connect(this.musicBus);
    g.connect(wet);
    wet.connect(this.delaySend);
    o1.start(t); o2.start(t); o3.start(t); vib.start(t);
    const end = t + dur + 0.05;
    o1.stop(end); o2.stop(end); o3.stop(end); vib.stop(end);
  }

  // Rising filtered-noise swell that crests on the title's downbeat and cuts off there.
  riser(t, dur, vol) {
    const c = this.ctx;
    const src = c.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 0.9;
    bp.frequency.setValueAtTime(220, t);
    bp.frequency.exponentialRampToValueAtTime(5200, t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.985);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(bp); bp.connect(g); g.connect(this.musicBus);
    src.start(t);
    src.stop(t + dur + 0.02);
  }

  // The cue plays through its own fader (see enterTitleTheme), so its voices are routed there while it is
  // being scheduled.
  triggerBuildupStep(step, t, total) {
    const mainBus = this.musicBus;
    const mainSend = this.delaySend;
    this.musicBus = this.buildBus || mainBus;
    this.delaySend = this.buildSend || mainSend;
    try {
      this.scheduleBuildupStep(step, t, total);
    } finally {
      this.musicBus = mainBus;
      this.delaySend = mainSend;
    }
  }

  // OPENING CRAWL BUILD-UP: a slow fanfare under the crawl, in the title theme's key (D minor, with its Phrygian
  // Eb and its C# leading tone) and cut from the theme's own melody, heard at half speed and from far off:
  //   Dawn   (bars 0-3)    low D drone, two distant bells, a far-off timpani
  //   Call   (bars 4-11)   the theme's rising fifth A-D, the lift to E, then F-E-D-C and G-C-D-A, each answered
  //                        by the timpani (Fanfare for the Common Man: statement, then drums)
  //   March  (bars 12-19)  the Carpenter eighth-note bass comes in under D-F-A, the Eb-D-C#-A twist, Bb-C-D
  //   Summit (bars 20-27)  an A pedal: the opening call again at full speed, climbing, drums closing in, a
  //                        held E, and A-B-C# rising into the D the title theme opens on
  // Written for 28 bars. A different length (data.intro.buildupBars) keeps the ending in place and trims or
  // extends the quiet opening.
  scheduleBuildupStep(step, t, total) {
    const sd = this.stepDur;
    const s = step + (28 * 16 - total);
    const bar = Math.floor(s / 16);
    const inBar = ((s % 16) + 16) % 16;
    const hz = (m) => this.midiToHz(m);

    // ---- Dawn: drone, bells, a far-off drum (also fills any bars before the written cue) ----
    if (bar < 8 && inBar === 0 && ((bar % 2) + 2) % 2 === 0) {
      const dawn = bar < 2;
      this.sinisterSawSwell(t, dawn ? [26, 38] : [26, 38, 45], sd * 31, dawn ? 0.05 : bar < 4 ? 0.056 : 0.046, dawn ? 240 : 310);
    }
    const dawnBells = { 0: [74, 3.6, 0.034], 32: [69, 3.2, 0.03] };
    if (dawnBells[s]) this.dungeonBell(t, ...dawnBells[s]);

    // ---- Bass ----
    if (bar >= 6 && bar < 12 && (inBar === 0 || inBar === 8)) {
      // Call: slow half-note pulses under the horn
      const root = { 6: 38, 7: 38, 8: 34, 9: 34, 10: 36, 11: 33 }[bar];
      this.noirSawBass(t, hz(root), sd * 5.2, 215, 0.066);
    } else if (bar >= 12 && bar < 20 && inBar % 2 === 0) {
      // March: the Carpenter eighth-note bed arrives
      const root = [38, 38, 39, 39, 34, 34, 36, 36][bar - 12];
      const accent = inBar === 0 || inBar === 8 ? 1.15 : 0.75;
      this.noirSawBass(t, hz(root), sd * 1.45, 240 + (bar - 12) * 42, (0.06 + (bar - 12) * 0.0035) * accent);
    } else if (bar >= 20 && inBar % 2 === 0) {
      // Summit: A pedal, the filter opening all the way to the title
      const k = Math.min(1, (s - 320) / 128);
      const accent = inBar % 4 === 0 ? 1.15 : 0.78;
      this.noirSawBass(t, hz(33), sd * 1.45, 420 + k * 760, (0.078 + k * 0.026) * accent);
      if (bar >= 24 && inBar % 4 === 0) this.noirSawBass(t, hz(45), sd * 1.2, 520 + k * 700, 0.04 + k * 0.02);
    }

    // ---- Timpani ----
    const timp = {
      24: [38, 0.14], 56: [38, 0.18], 60: [33, 0.13],
      88: [38, 0.24], 92: [33, 0.18], 96: [38, 0.28],
      120: [38, 0.26], 124: [33, 0.2], 128: [34, 0.3],
      160: [36, 0.3], 176: [33, 0.3], 184: [33, 0.2], 188: [33, 0.24], 190: [33, 0.28],
    };
    if (timp[s]) this.timpaniBoom(t, hz(timp[s][0]), timp[s][1]);
    if (bar >= 12 && bar < 20) {
      const root = [38, 38, 39, 39, 34, 34, 36, 36][bar - 12];
      if (inBar === 0) this.timpaniBoom(t, hz(root), 0.34);
      else if (inBar === 8 && bar % 2 === 1) this.timpaniBoom(t, hz(root), 0.26);
      else if (bar === 19 && inBar === 12) this.timpaniBoom(t, hz(36), 0.3);
      else if (bar === 19 && inBar === 14) this.timpaniBoom(t, hz(36), 0.34);
    } else if (bar >= 20 && bar < 24) {
      if (inBar === 0) this.timpaniBoom(t, hz(33), 0.38);
      else if (inBar === 8) this.timpaniBoom(t, hz(33), 0.28);
      else if (bar % 2 === 1 && inBar === 12) this.timpaniBoom(t, hz(33), 0.26);
      else if (bar % 2 === 1 && inBar === 14) this.timpaniBoom(t, hz(33), 0.3);
    } else if (bar === 24 || bar === 25) {
      if (inBar % 4 === 0) this.timpaniBoom(t, hz(33), inBar === 0 ? 0.4 : 0.32);
    } else if (bar === 26) {
      if (inBar % 2 === 0) this.timpaniBoom(t, hz(33), 0.26 + (inBar / 16) * 0.1);
    } else if (bar === 27) {
      this.timpaniBoom(t, hz(33), 0.2 + (inBar / 15) * 0.26); // the roll into the title
    }

    // ---- Snare ----
    if (bar >= 16 && bar < 20 && inBar === 8) this.noirSnare(t, 0.05 + (bar - 16) * 0.006);
    else if (bar >= 20 && bar < 24 && inBar === 8) this.noirSnare(t, 0.07);
    else if ((bar === 24 || bar === 25) && (inBar === 4 || inBar === 12)) this.noirSnare(t, 0.08);
    else if (bar === 26 && (inBar === 4 || inBar === 8 || inBar === 12 || inBar === 14)) this.noirSnare(t, 0.085);
    else if (bar === 27 && inBar >= 8) this.noirSnare(t, 0.05 + ((inBar - 8) / 7) * 0.08);

    // ---- Organ pads ----
    const pads = {
      64: [[50, 57, 62], 31, 0.04], 96: [[50, 57, 62], 31, 0.046],
      128: [[46, 53, 60], 31, 0.05], 160: [[48, 55, 60], 15, 0.05], 176: [[45, 52, 57], 15, 0.052],
      192: [[50, 57, 62], 31, 0.056], 224: [[51, 58, 63], 31, 0.058],
      256: [[46, 53, 58], 31, 0.06], 288: [[48, 55, 60], 31, 0.064],
      320: [[45, 52, 57, 62], 31, 0.066], 352: [[45, 52, 57, 62], 31, 0.07],
      384: [[45, 52, 57, 64], 31, 0.074], 416: [[45, 52, 61, 64], 31, 0.078],
    };
    if (pads[s]) this.dungeonOrganPad(t, pads[s][0], sd * pads[s][1], pads[s][2]);
    if (s === 384) this.sinisterSawSwell(t, [33, 45, 52], sd * 32, 0.06, 900);
    if (s === 416) {
      this.sinisterSawSwell(t, [33, 45, 52, 57], sd * 31.5, 0.07, 1500);
      this.riser(t, sd * 32, 0.05);
    }

    // ---- Bells on the section downbeats ----
    const bells = {
      80: [74, 3.0, 0.04], 128: [70, 2.8, 0.04],
      192: [74, 2.6, 0.046], 224: [75, 2.4, 0.05], 256: [70, 2.4, 0.046], 304: [79, 2.4, 0.046],
      320: [69, 2.4, 0.05], 384: [76, 2.4, 0.054], 416: [73, 2.4, 0.058],
    };
    if (bells[s]) this.dungeonBell(t, ...bells[s]);

    // ---- The horn: the title theme's melody, at half speed until the summit ----
    const horn = {
      // Call: A-D ... A-D-E ... F-E-D-C ... G-C-D-A
      72: [69, 8, 0.06], 80: [74, 14, 0.07],
      104: [69, 4, 0.062], 108: [74, 4, 0.066], 112: [76, 14, 0.074],
      128: [77, 12, 0.074], 140: [76, 4, 0.066], 144: [74, 8, 0.07], 152: [72, 8, 0.068],
      160: [67, 8, 0.07], 168: [72, 8, 0.074], 176: [74, 12, 0.078], 188: [69, 4, 0.07],
      // March: D-F-A ... Eb-D-C#-A ... Bb-C-D ... C-E-G
      192: [74, 12, 0.08], 204: [77, 8, 0.08], 212: [81, 12, 0.086],
      224: [75, 12, 0.084], 236: [74, 4, 0.074], 240: [73, 8, 0.08], 248: [69, 8, 0.076],
      256: [70, 12, 0.082], 268: [72, 8, 0.082], 276: [74, 12, 0.088],
      288: [72, 8, 0.084], 296: [76, 8, 0.088], 304: [79, 16, 0.092],
      // Summit: the call at full speed, climbing ... held E ... A-B-C# into the title's D
      320: [69, 4, 0.084], 324: [74, 12, 0.09],
      336: [69, 4, 0.086], 340: [74, 4, 0.09], 344: [76, 8, 0.094],
      352: [74, 4, 0.09], 356: [76, 4, 0.094], 360: [81, 8, 0.098],
      368: [79, 4, 0.094], 372: [81, 12, 0.1],
      384: [76, 16, 0.098], 400: [77, 8, 0.1], 408: [76, 8, 0.1],
      416: [73, 8, 0.102], 424: [76, 8, 0.104],
      432: [69, 4, 0.104], 436: [71, 4, 0.106], 440: [73, 8, 0.11],
    };
    if (horn[s]) {
      const [note, len, vol] = horn[s];
      const climb = Math.max(0, Math.min(1, (s - 64) / 384));
      this.buildHorn(t, note, sd * len, vol, 760 + climb * 1900);
    }

    // ---- Brass stabs under the horn, opening up towards the title ----
    const brass = {
      192: [[50, 57, 62], 12, 0.042, 1500], 224: [[51, 58, 63], 12, 0.046, 1500],
      256: [[46, 53, 58], 12, 0.046, 1600], 288: [[48, 55, 60], 14, 0.05, 1800],
      324: [[50, 57, 62], 12, 0.05, 1700], 344: [[45, 52, 57, 64], 8, 0.054, 1900],
      360: [[45, 57, 64, 69], 8, 0.058, 2100], 384: [[45, 52, 57, 64], 16, 0.064, 2300],
      416: [[45, 52, 61, 64], 16, 0.068, 2500], 440: [[45, 57, 61, 64, 69], 8, 0.074, 2800],
    };
    if (brass[s]) {
      const [notes, len, vol, bright] = brass[s];
      this.fanfareBrass(t, notes, sd * len, vol, bright);
    }
  }

  // One soft chime when the Materials tab appears: bell notes in the score's key, from data.
  playChime(t) {
    const c = this.ctx;
    const chime = this.chime || { volume: 0.11, notes: [{ midi: 81, at: 0, seconds: 1.1 }, { midi: 86, at: 0.17, seconds: 1.7 }] };
    const vol = Number(chime.volume) || 0.11;
    for (const n of chime.notes) {
      const start = t + (Number(n.at) || 0);
      const dur = Number(n.seconds) || 1.2;
      const base = this.midiToHz(n.midi);
      for (const [ratio, amp, len] of [[1, 1, dur], [2, 0.2, dur * 0.55], [3.01, 0.07, dur * 0.3]]) {
        const o = c.createOscillator(), g = c.createGain();
        o.type = 'sine';
        o.frequency.setValueAtTime(base * ratio, start);
        g.gain.setValueAtTime(0.0001, start);
        g.gain.linearRampToValueAtTime(vol * amp, start + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, start + len);
        o.connect(g);
        g.connect(this.sfxBus);
        g.connect(this.delaySend);
        o.start(start);
        o.stop(start + len + 0.04);
      }
    }
  }

  // 16-Bit Chrome Title Card Reveal: Massive Williams/Common-Man Brass Blast + Dungeon Bell + Sun Glint Chime
  playTitleSting() {
    if (!this.enabled) return;
    const c = this.ensureContext();
    if (!c || c.state !== 'running') return;
    this.scheduleTitleSting(c.currentTime + 0.02);
  }

  scheduleTitleSting(t) {
    const c = this.ctx;
    this.timpaniBoom(t, this.midiToHz(38), 0.56);
    this.timpaniBoom(t + 0.16, this.midiToHz(33), 0.36);
    this.timpaniBoom(t + 0.32, this.midiToHz(38), 0.52);
    this.fanfareBrass(t, [50, 57, 62, 69, 74], 2.6, 0.115, 3200);
    this.midiZeldaBrass(t, 74, 2.2, 0.095);
    this.dungeonBell(t + 0.04, 74, 2.6, 0.07);
    // Shimmering 16-bit metallic chrome sun-glint chime right as the pixel starburst flares
    const gStart = t + 0.85;
    for (const [freq, delay, dur, amp] of [
      [1174.66, 0.00, 0.70, 0.095], // D6
      [1760.00, 0.05, 0.68, 0.080], // A6
      [2349.32, 0.11, 0.85, 0.065], // D7
      [2959.96, 0.17, 0.72, 0.042], // F#7 sparkle overtone
    ]) {
      const o = c.createOscillator(), g = c.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(freq, gStart + delay);
      g.gain.setValueAtTime(0.0001, gStart + delay);
      g.gain.linearRampToValueAtTime(amp, gStart + delay + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, gStart + delay + dur);
      o.connect(g); g.connect(this.sfxBus); g.connect(this.delaySend);
      o.start(gStart + delay); o.stop(gStart + delay + dur + 0.04);
    }
  }

  playBenchShiftSting(heavy = false) {
    const c = this.ctx;
    if (!c || c.state !== 'running') return;
    const t = c.currentTime;
    this.subKick(t, heavy ? 0.44 : 0.34);
    this.metalPulse(t, heavy ? 0.24 : 0.16);
    if (heavy) {
      this.noirSnare(t + 0.04, 0.15);
      this.noirSawBass(t, this.midiToHz(38), 0.55, 1150, 0.18);
      this.horrorSawLead(t + 0.06, this.midiToHz(62), 0.72, 0.085);
    }
  }

  playBreakdownSting() {
    const c = this.ctx;
    if (!c || c.state !== 'running') return;
    const t = c.currentTime;
    const o = c.createOscillator(), g = c.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(146.8, t);
    o.frequency.exponentialRampToValueAtTime(36.7, t + 0.85);
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 4.0;
    lp.frequency.setValueAtTime(1100, t);
    lp.frequency.exponentialRampToValueAtTime(120, t + 0.85);
    g.gain.setValueAtTime(0.24, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.95);
    o.connect(lp); lp.connect(g); g.connect(this.musicBus);
    o.start(t); o.stop(t + 1.0);
  }

  sfx(kind) {
    if (!this.enabled) return;
    const c = this.ensureContext();
    if (!c || c.state !== 'running') return;
    const t = c.currentTime;
    if (kind === 'stamp') {
      const o = c.createOscillator(), g = c.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(132, t);
      o.frequency.exponentialRampToValueAtTime(44, t + 0.085);
      g.gain.setValueAtTime(0.32, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);
      o.connect(g); g.connect(this.sfxBus);
      o.start(t); o.stop(t + 0.13);
    } else if (kind === 'fine') {
      for (const [f, delay] of [[880, 0], [1175, 0.07]]) {
        const o = c.createOscillator(), g = c.createGain();
        o.type = 'triangle';
        o.frequency.setValueAtTime(f, t + delay);
        g.gain.setValueAtTime(0.15, t + delay);
        g.gain.exponentialRampToValueAtTime(0.0001, t + delay + 0.25);
        o.connect(g); g.connect(this.sfxBus);
        o.start(t + delay); o.stop(t + delay + 0.28);
      }
    } else if (kind === 'materials') {
      this.playChime(t);
    } else if (kind === 'blind') {
      const src = c.createBufferSource();
      src.buffer = this.noiseBuf;
      const bp = c.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(880, t);
      bp.frequency.exponentialRampToValueAtTime(240, t + 0.25);
      const g = c.createGain();
      g.gain.setValueAtTime(0.24, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.27);
      src.connect(bp); bp.connect(g); g.connect(this.sfxBus);
      src.start(t, 0.1); src.stop(t + 0.29);
    } else if (kind === 'rooster') {
      this.roosterCrow(t + 0.05);
    } else if (kind === 'paper' || kind === 'mail' || kind === 'post') {
      // Paper: a soft rustle for the Gazette, two flaps for the mail slot, a rustle and a thump for the postbox.
      const bursts = kind === 'mail' ? [[0.32, 0.07, 1500], [0.46, 0.09, 1100]]
        : kind === 'post' ? [[0, 0.12, 2400]]
          : [[0, 0.16, 3200], [0.1, 0.12, 2200]];
      for (const [delay, dur, freq] of bursts) this.noiseBurst(t + delay, dur, freq, kind === 'mail' ? 0.16 : 0.11);
      if (kind === 'post') this.thump(t + 0.1, 96, 0.2);
    } else if (kind === 'patience') {
      this.thump(t, 70, 0.16); // a click that did nothing
    } else if (kind === 'poison') {
      // One point of patience ticking away.
      const o = c.createOscillator(), g = c.createGain();
      o.type = 'square';
      o.frequency.setValueAtTime(196, t);
      o.frequency.exponentialRampToValueAtTime(147, t + 0.05);
      g.gain.setValueAtTime(0.035, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
      o.connect(g); g.connect(this.sfxBus);
      o.start(t); o.stop(t + 0.08);
    } else if (kind === 'type') {
      // A typewriter key or two.
      for (const delay of [0, 0.06, 0.13]) this.noiseBurst(t + delay, 0.025, 2600, 0.12);
    } else if (kind === 'clank' || kind === 'ratchet' || kind === 'chain') {
      this.shopSfx(kind, t);
    }
  }

  noiseBurst(t, dur, freq, vol) {
    const c = this.ctx;
    if (!c || !this.noiseBuf) return;
    const src = c.createBufferSource();
    src.buffer = this.noiseBuf;
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(freq, t);
    bp.Q.value = 0.9;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + Math.min(0.02, dur / 3));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(bp); bp.connect(g); g.connect(this.sfxBus);
    src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.02);
  }

  thump(t, freq, vol) {
    const c = this.ctx;
    if (!c) return;
    const o = c.createOscillator(), g = c.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * 0.45), t + 0.09);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.13);
    o.connect(g); g.connect(this.sfxBus);
    o.start(t); o.stop(t + 0.15);
  }

  // Shop sounds kept here so one bus and one mute cover everything.
  shopSfx(kind, t) {
    if (kind === 'clank') {
      this.thump(t, 180, 0.2);
      this.noiseBurst(t, 0.06, 4200, 0.12);
    } else if (kind === 'ratchet') {
      for (let i = 0; i < 4; i++) this.noiseBurst(t + i * 0.035, 0.018, 3400, 0.1);
    } else {
      for (let i = 0; i < 3; i++) this.noiseBurst(t + i * 0.05, 0.03, 5200, 0.07);
    }
  }

  // A rooster, from two oscillators and a pitch curve: three short rising calls and one long one that breaks
  // and falls. Synthesised here; there is no recording.
  roosterCrow(t) {
    const c = this.ctx;
    if (!c) return;
    const out = c.createGain();
    out.gain.value = 0.2;
    const formant = c.createBiquadFilter();
    formant.type = 'bandpass';
    formant.frequency.value = 1750;
    formant.Q.value = 1.6;
    const body = c.createBiquadFilter();
    body.type = 'peaking';
    body.frequency.value = 900;
    body.Q.value = 1.2;
    body.gain.value = 8;
    formant.connect(body); body.connect(out); out.connect(this.sfxBus);
    if (this.delaySend) out.connect(this.delaySend);
    // [start, length, from Hz, peak Hz, end Hz]
    const calls = [
      [0, 0.13, 520, 760, 700],
      [0.19, 0.13, 560, 840, 760],
      [0.38, 0.16, 600, 930, 860],
      [0.6, 0.78, 700, 1180, 560],
    ];
    for (const [at, len, f0, f1, f2] of calls) {
      const start = t + at;
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, start);
      g.gain.linearRampToValueAtTime(1, start + 0.025);
      g.gain.setValueAtTime(1, start + len * 0.7);
      g.gain.exponentialRampToValueAtTime(0.0001, start + len);
      g.connect(formant);
      for (const [type, detune, level] of [['sawtooth', 0, 0.7], ['square', 7, 0.3]]) {
        const o = c.createOscillator();
        const lvl = c.createGain();
        lvl.gain.value = level;
        o.type = type;
        o.detune.value = detune;
        o.frequency.setValueAtTime(f0, start);
        o.frequency.linearRampToValueAtTime(f1, start + len * 0.35);
        o.frequency.linearRampToValueAtTime(f2, start + len);
        if (len > 0.5) {
          // The long call wavers as it runs out of breath.
          const lfo = c.createOscillator();
          const depth = c.createGain();
          lfo.frequency.value = 26;
          depth.gain.setValueAtTime(0, start);
          depth.gain.linearRampToValueAtTime(38, start + len);
          lfo.connect(depth); depth.connect(o.frequency);
          lfo.start(start); lfo.stop(start + len + 0.02);
        }
        o.connect(lvl); lvl.connect(g);
        o.start(start); o.stop(start + len + 0.03);
      }
    }
  }

  fadeOut(durationMs = 450) {
    const sec = Math.max(0.05, durationMs / 1000);
    if (this.ctx && this.master) {
      const t = this.ctx.currentTime;
      try {
        this.master.gain.cancelScheduledValues(t);
        this.master.gain.setValueAtTime(Math.max(0.0001, this.master.gain.value), t);
        this.master.gain.linearRampToValueAtTime(0.0001, t + sec);
      } catch (_) { /* audio context may be closed */ }
    }
    if (this.activeAudio) {
      const el = this.activeAudio;
      const startVol = el.volume;
      const steps = 10;
      let i = 0;
      const id = setInterval(() => {
        i += 1;
        el.volume = Math.max(0, startVol * (1 - i / steps));
        if (i >= steps) clearInterval(id);
      }, Math.max(16, Math.round(durationMs / steps)));
    }
  }
}
