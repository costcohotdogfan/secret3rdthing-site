/**
 * Sample-Locked Rhythm Audio Engine for SMOOVE OFF: Coal Mine Sniper
 * - Drives an exact Web Audio hardware beat clock (getBeatState) for scope pulsing & on-beat gating
 * - Supports true sample-locked 5-tier BPM escalation (85 -> 100 -> 118 -> 136 -> 152 BPM) with zero pitch shift
 * - Plays Suno cut WAV/MP3 beds, Callout Bank hit shouts, Booty First cues, and miss roasts
 */
const SPEED_TIER_RATES = [1.0, 1.04, 1.08, 1.12, 1.16];
const RAMP_TIER_IDS = ["tier_1_85", "tier_2_100", "tier_3_118", "tier_4_136", "tier_5_152"];

const HIT_SHOUT_POOL = [
  "smoove_1", "smoove_2", "smoove_3", "smoove_4", "smoove_5", "smoove_6",
  "call_hotdang", "call_hegothim", "call_clean", "call_mercy",
  "call_biscuit", "call_boy", "call_ooh", "call_onemore",
];
const BIG_HIT_SHOUTS = [
  "call_hotdang", "call_hegothim", "call_clean", "call_mercy",
  "call_biscuit", "call_boy", "smoove_4", "smoove_6",
];
const MISS_POOLS = {
  strike: ["miss_nothing", "miss_stillgot", "miss_aintsmooth", "miss_ugly", "miss_bless", "miss_comeon", "miss"],
  offbeat: ["miss", "miss_aintsmooth", "miss_comeon", "miss_notclose", "miss_eyesopen", "miss_ugly", "miss_bless"],
  whiff: ["miss_missed", "miss_barndoor", "miss_granny", "miss_notclose", "miss_eyesopen", "miss_comeon", "miss_bless", "miss"],
};

const DEFAULT_MANIFEST = {
  defaultTrack: "ramp_bluegrass",
  tracks: {
    ramp_bluegrass: { title: "Escalating Ramp (85 → 152 BPM)", file: "bed_ramp_85_loop.wav", bpm: 84.9999, beatOffset: 0.0, loop: true, isRamp: true, enabled: false },
    outlaw_85: { title: "Outlaw Blues (85 BPM)", file: "bed_ramp_85_loop.wav", bpm: 84.9999, beatOffset: 0.0, loop: true, enabled: false },
    bluegrass_120: { title: "Bluegrass Bed (120 BPM)", file: "bed_bluegrass_120_loop.wav", bpm: 120.0, beatOffset: 0.0, loop: true, enabled: false },
    bluegrass_full: { title: "SMOOVE OFF! Full Song (121 BPM)", file: "song_bluegrass_full.mp3", bpm: 121.29, beatOffset: 0.04, loop: true, enabled: false },
  },
  rampTiers: {
    tier_1_85: { title: "Tier 1 Warmup (85 BPM)", file: "bed_ramp_85_loop.wav", bpm: 84.9999, beatOffset: 0.0, loop: true, enabled: false },
    tier_2_100: { title: "Tier 2 Trot (100 BPM)", file: "bed_ramp_100_loop.wav", bpm: 99.9397, beatOffset: 0.0, loop: true, enabled: false },
    tier_3_118: { title: "Tier 3 Gallop (118 BPM)", file: "bed_ramp_118_loop.wav", bpm: 118.4701, beatOffset: 0.0, loop: true, enabled: false },
    tier_4_136: { title: "Tier 4 Chase (136 BPM)", file: "bed_ramp_136_loop.wav", bpm: 136.8301, beatOffset: 0.0, loop: true, enabled: false },
    tier_5_152: { title: "Tier 5 Finale Breakdown (152 BPM)", file: "bed_ramp_152_loop.wav", bpm: 152.5702, beatOffset: 0.0, loop: true, enabled: false },
  },
  stingers: {
    shout: { title: "SMOOVE OFF! Shout", file: "sting_smoove_shout.mp3", enabled: false },
    combo: { title: "SMOOVE OFF! Chorus", file: "sting_smoove_chorus.mp3", enabled: false },
    smoove_1: { title: "Smoove Off! 1", file: "sting_smoove_1.mp3", enabled: false },
    smoove_2: { title: "Smoove Off! 2", file: "sting_smoove_2.mp3", enabled: false },
    smoove_3: { title: "Smoove Off! 3", file: "sting_smoove_3.mp3", enabled: false },
    smoove_4: { title: "Hey! Smoove Off!", file: "sting_smoove_4.mp3", enabled: false },
    smoove_5: { title: "Smoove Off! 5", file: "sting_smoove_5.mp3", enabled: false },
    smoove_6: { title: "SMOOOVE OFF!! (belted + banjo roll)", file: "sting_smoove_6.mp3", enabled: false },
    smoove_clean: { title: "Took it clean, took it smoove off, hey!", file: "sting_smoove_clean.mp3", enabled: false },
    smoove_finale: { title: "SMOOOVE OFF!! Victory Finale", file: "sting_smoove_finale.mp3", enabled: false },
    call_hotdang: { title: "Hot dang! SMOOVE OFF!", file: "sting_call_hotdang.mp3", enabled: false },
    call_hegothim: { title: "He got him! SMOOVE OFF!", file: "sting_call_hegothim.mp3", enabled: false },
    call_clean: { title: "Clean! SMOOOVE OFF!", file: "sting_call_clean.mp3", enabled: false },
    call_mercy: { title: "Oh Lord have mercy! SMOOVE OFF!", file: "sting_call_mercy.mp3", enabled: false },
    call_biscuit: { title: "Butter my biscuit! SMOOVE OFF!", file: "sting_call_biscuit.mp3", enabled: false },
    call_boy: { title: "Smoove off, boy! Hey hey!", file: "sting_call_boy.mp3", enabled: false },
    call_ooh: { title: "Ooh, that's smoove off!", file: "sting_call_ooh.mp3", enabled: false },
    call_onemore: { title: "Smoove off, one more time!", file: "sting_call_onemore.mp3", enabled: false },
    call_shoulders: { title: "Right off the shoulders! SMOOVE OFF!", file: "sting_call_shoulders.mp3", enabled: false },
    call_bootyfirst: { title: "Booty first, son! Booty first!", file: "sting_call_bootyfirst.mp3", enabled: false },
    call_rally: { title: "SMOOVE OFF! Rally Chorus", file: "sting_call_rally.mp3", enabled: false },
    miss_missed: { title: "You missed him!", file: "sting_miss_missed.mp3", enabled: false },
    miss_comeon: { title: "Aw, come on now!", file: "sting_miss_comeon.mp3", enabled: false },
    miss_notclose: { title: "Not even close, son!", file: "sting_miss_notclose.mp3", enabled: false },
    miss_aintsmooth: { title: "That ain't smooth!", file: "sting_miss_aintsmooth.mp3", enabled: false },
    miss_nothing: { title: "Nothing came off!", file: "sting_miss_nothing.mp3", enabled: false },
    miss_bless: { title: "Bless your heart!", file: "sting_miss_bless.mp3", enabled: false },
    miss_granny: { title: "My granny shoots straighter!", file: "sting_miss_granny.mp3", enabled: false },
    miss_stillgot: { title: "He still got all of it!", file: "sting_miss_stillgot.mp3", enabled: false },
    miss_barndoor: { title: "Wide as a barn door!", file: "sting_miss_barndoor.mp3", enabled: false },
    miss_eyesopen: { title: "Was your eyes open?!", file: "sting_miss_eyesopen.mp3", enabled: false },
    miss_ugly: { title: "Lord, that was ugly!", file: "sting_miss_ugly.mp3", enabled: false },
    gospel_combo: { title: "Smoove Off! (He Got Him!)", file: "sting_gospel_smoove.mp3", enabled: false },
    miss: { title: "Sour Banjo Miss", file: "sting_sour_banjo.mp3", enabled: false },
  },
};

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.musicBus = null;
    this.sfxBus = null;
    this.musicFilter = null;
    this.noiseBuf = null;

    this.muted = false;
    this.playing = false;
    this.breathHold = false;

    this.manifest = DEFAULT_MANIFEST;
    this.trackBuffers = {};   // id -> { buffer, meta }
    this.rampBuffers = {};    // tierId -> { buffer, meta }
    this.stingerBuffers = {}; // id -> AudioBuffer
    this.trackOrder = ["ramp_bluegrass", "outlaw_85", "bluegrass_120", "bluegrass_full"];
    this.selectedTrackId = "ramp_bluegrass";

    this.activeBedSource = null;
    this.activeBedGain = null;
    this.activeBedKey = null;
    this.activeMissSource = null;
    this.activeShoutSource = null;
    this.lastShoutKey = null;
    this.lastMissKey = null;
    this.lastComboKey = null;
    this.bootyVoiceCount = 0;
    this.finaleTimerId = null;
    this.finaleSongSource = null;
    this.finaleEpoch = 0;
    this.activeFinaleSource = null;

    // Beat clock state (hardware ctx.currentTime anchored!)
    this.trackStartTime = 0;
    this.beatAnchorTime = 0;
    this.beatAnchorBeat = 0;
    this.perfAnchorPerf = 0;
    this.perfAnchorCtx = 0;
    this.baseBpm = 85.0;
    this.playbackRate = 1.0;
    this.speedTier = 0;
    this.currentBpm = 85.0;
    this.currentBeatOffset = 0.0;

    // Procedural synth scheduler
    this.stepIdx = 0;
    this.nextNoteTime = 0;
    this.timerId = null;
    this._loadPromise = null;
  }

  async init() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.90;
      this.master.connect(this.ctx.destination);

      this.musicFilter = this.ctx.createBiquadFilter();
      this.musicFilter.type = "lowpass";
      this.musicFilter.frequency.value = 18000;
      this.musicFilter.Q.value = 0.8;

      this.musicBus = this.ctx.createGain();
      this.musicBus.gain.value = 0.46;
      this.musicBus.connect(this.musicFilter);
      this.musicFilter.connect(this.master);

      this.sfxBus = this.ctx.createGain();
      this.sfxBus.gain.value = 0.94;
      this.sfxBus.connect(this.master);

      this.noiseBuf = this._makeNoiseBuffer(2.0);
      this.perfAnchorCtx = this.ctx.currentTime;
      this.perfAnchorPerf = performance.now() / 1000;
    }
    if (this.ctx.state === "suspended") {
      try {
        await this.ctx.resume();
      } catch {
        // Headless fallback
      }
    }
    await this.preloadManifest();
  }

  async preloadManifest() {
    if (this._loadPromise) return this._loadPromise;
    this._loadPromise = (async () => {
      try {
        const r = await fetch("assets/audio/tracks.json", { cache: "no-store" });
        if (r.ok) {
          this.manifest = await r.json();
          if (this.manifest.tracks) {
            this.trackOrder = Object.keys(this.manifest.tracks);
          }
          if (this.manifest.defaultTrack && this.manifest.tracks?.[this.manifest.defaultTrack]) {
            this.selectedTrackId = this.manifest.defaultTrack;
          }
        }
      } catch {
        // Keep DEFAULT_MANIFEST
      }

      if (!this.ctx) return;

      const decodedByFile = new Map();
      const decodeSlot = (file) => {
        if (decodedByFile.has(file)) return decodedByFile.get(file);
        const promise = (async () => {
          const resp = await fetch(`assets/audio/${file}`, { cache: "no-store" });
          if (!resp.ok) return null;
          const arr = await resp.arrayBuffer();
          return this.ctx.decodeAudioData(arr);
        })();
        decodedByFile.set(file, promise);
        return promise;
      };

      const tracks = this.manifest.tracks || {};
      const rampTiers = this.manifest.rampTiers || {};
      const stingers = this.manifest.stingers || {};
      await Promise.all([
        ...Object.entries(tracks).map(async ([id, info]) => {
          if (!info || !info.enabled || !info.file) return;
          try {
            const buffer = await decodeSlot(info.file);
            if (buffer) this.trackBuffers[id] = { buffer, meta: info };
          } catch {
            // Unavailable asset falls back cleanly
          }
        }),
        ...Object.entries(rampTiers).map(async ([id, info]) => {
          if (!info || !info.enabled || !info.file) return;
          try {
            const buffer = await decodeSlot(info.file);
            if (buffer) this.rampBuffers[id] = { buffer, meta: info };
          } catch {
            // Optional Suno ramp-tier track
          }
        }),
        ...Object.entries(stingers).map(async ([id, info]) => {
          if (!info || !info.enabled || !info.file) return;
          try {
            const buffer = await decodeSlot(info.file);
            if (buffer) this.stingerBuffers[id] = buffer;
          } catch {
            // Unavailable stinger uses synth fallback
          }
        }),
      ]);
    })();
    return this._loadPromise;
  }

  _nowSec() {
    if (!this.ctx) return performance.now() / 1000;
    if (this.ctx.state === "running") {
      const c = this.ctx.currentTime;
      this.perfAnchorCtx = c;
      this.perfAnchorPerf = performance.now() / 1000;
      return c;
    }
    return this.perfAnchorCtx + (performance.now() / 1000 - this.perfAnchorPerf);
  }

  getTrackMeta(id = this.selectedTrackId) {
    return this.manifest.tracks?.[id] || DEFAULT_MANIFEST.tracks.ramp_bluegrass;
  }

  getTrackInfo() {
    const meta = this.getTrackMeta();
    const hasBuf = Boolean(this.trackBuffers[this.selectedTrackId] || (meta.isRamp && this.rampBuffers[RAMP_TIER_IDS[0]]));
    return {
      id: this.selectedTrackId,
      title: meta.title,
      bpm: this.currentBpm,
      beatOffset: this.currentBeatOffset,
      isRamp: Boolean(meta.isRamp),
      usingAudioFile: hasBuf,
      loadedAudioKeys: this.getLoadedAudioKeys(),
    };
  }

  getLoadedAudioKeys() {
    return [...Object.keys(this.trackBuffers), ...Object.keys(this.rampBuffers), ...Object.keys(this.stingerBuffers)];
  }

  selectTrack(id) {
    if (!this.manifest.tracks?.[id]) return this.getTrackInfo();
    this.selectedTrackId = id;
    const meta = this.getTrackMeta(id);
    this.baseBpm = Number(meta.bpm) || 85.0;
    this.playbackRate = 1.0;
    this.speedTier = 0;
    this.currentBpm = this.baseBpm;
    this.currentBeatOffset = Number(meta.beatOffset) || 0.0;
    this.beatAnchorBeat = 0;
    this.beatAnchorTime = this._nowSec();
    if (this.playing) this.startMusic();
    return this.getTrackInfo();
  }

  cycleTrack() {
    const idx = this.trackOrder.indexOf(this.selectedTrackId);
    const next = this.trackOrder[(idx + 1) % this.trackOrder.length];
    return this.selectTrack(next);
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.90, this.ctx.currentTime, 0.03);
    }
    return this.muted;
  }

  setBreathHold(holding) {
    this.breathHold = holding;
    if (this.musicFilter && this.ctx) {
      this.musicFilter.frequency.setTargetAtTime(holding ? 620 : 18000, this.ctx.currentTime, 0.07);
    }
  }

  startMusic() {
    if (!this.ctx) return;
    this.stopMusic(true);
    this.playing = true;

    const meta = this.getTrackMeta();
    const useRampStart = Boolean(meta.isRamp && this.rampBuffers[RAMP_TIER_IDS[0]]);
    const loaded = useRampStart ? this.rampBuffers[RAMP_TIER_IDS[0]] : this.trackBuffers[this.selectedTrackId];
    const activeMeta = loaded?.meta || meta;

    this.baseBpm = Number(activeMeta.bpm) || 85.0;
    this.playbackRate = 1.0;
    this.speedTier = 0;
    this.currentBpm = this.baseBpm;
    this.currentBeatOffset = Number(activeMeta.beatOffset) || 0.0;

    const now = this._nowSec();
    if (loaded) {
      const startAt = this.ctx.state === "running" ? this.ctx.currentTime + 0.04 : now + 0.04;
      const src = this.ctx.createBufferSource();
      src.buffer = loaded.buffer;
      src.playbackRate.value = 1.0;
      src.loop = activeMeta.loop !== false;
      const bedGain = this.ctx.createGain();
      bedGain.gain.value = 1.0;
      src.connect(bedGain);
      bedGain.connect(this.musicBus);
      src.start(startAt);
      this.activeBedSource = src;
      this.activeBedGain = bedGain;
      this.activeBedKey = useRampStart ? RAMP_TIER_IDS[0] : this.selectedTrackId;
      this.trackStartTime = startAt;
      this.beatAnchorTime = startAt + this.currentBeatOffset;
      this.beatAnchorBeat = 0;
      return;
    }

    // Fallback sample-locked clock when offline / buffer unavailable
    this.trackStartTime = now + 0.04;
    this.beatAnchorTime = this.trackStartTime + this.currentBeatOffset;
    this.beatAnchorBeat = 0;
    this.stepIdx = 0;
    this.nextNoteTime = this.trackStartTime;
    this.timerId = setInterval(() => this._scheduleSynthSteps(), 30);
  }

  /**
   * Escalates tempo cleanly without losing continuous beat phase:
   * - On Ramp Mode (meta.isRamp), crossfades cleanly over 45ms between sample-locked 85..152 BPM Suno beds (no pitch shift).
   * - On fixed single-BPM tracks, scales active buffer playbackRate cleanly in sync with the beat clock.
   */
  setSpeedTier(tier = 0) {
    const clampedTier = Math.max(0, Math.min(SPEED_TIER_RATES.length - 1, Math.floor(Number(tier) || 0)));
    const changed = clampedTier !== this.speedTier;
    const now = this._nowSec();
    const oldDur = 60.0 / (this.currentBpm || 85.0);
    const curBeatFloat =
      now > this.beatAnchorTime ? this.beatAnchorBeat + (now - this.beatAnchorTime) / oldDur : this.beatAnchorBeat;

    const meta = this.getTrackMeta();
    const rampId = RAMP_TIER_IDS[clampedTier];
    const loadedRamp = meta.isRamp && rampId ? this.rampBuffers[rampId] : null;
    let newRate = SPEED_TIER_RATES[clampedTier];

    if (loadedRamp && this.playing && this.ctx) {
      if (this.activeBedSource && this.activeBedKey === rampId) {
        this.speedTier = clampedTier;
        return {
          changed: false,
          tier: clampedTier,
          bpm: this.currentBpm,
          rate: 1.0,
        };
      }
      const swapAt = (this.ctx.state === "running" ? this.ctx.currentTime : now) + 0.025;
      const prevSrc = this.activeBedSource;
      const prevGain = this.activeBedGain;
      if (prevSrc) {
        if (prevGain) {
          prevGain.gain.cancelScheduledValues(swapAt);
          prevGain.gain.setValueAtTime(1.0, swapAt);
          prevGain.gain.exponentialRampToValueAtTime(0.0001, swapAt + 0.045);
        }
        try {
          prevSrc.stop(swapAt + 0.055);
        } catch {
          // ignore stopped buffer
        }
      }

      const src = this.ctx.createBufferSource();
      src.buffer = loadedRamp.buffer;
      src.playbackRate.value = 1.0;
      src.loop = loadedRamp.meta.loop !== false;
      const bedGain = this.ctx.createGain();
      bedGain.gain.setValueAtTime(0.0001, swapAt);
      bedGain.gain.exponentialRampToValueAtTime(1.0, swapAt + 0.040);
      src.connect(bedGain);
      bedGain.connect(this.musicBus);
      src.start(swapAt);

      this.activeBedSource = src;
      this.activeBedGain = bedGain;
      this.activeBedKey = rampId;
      this.baseBpm = Number(loadedRamp.meta.bpm) || this.baseBpm;
      newRate = 1.0;
      this.playbackRate = 1.0;
      this.currentBpm = this.baseBpm;
      this.currentBeatOffset = Number(loadedRamp.meta.beatOffset) || 0.0;
      this.trackStartTime = swapAt;
      this.beatAnchorTime = swapAt + this.currentBeatOffset;
      this.beatAnchorBeat = Math.max(0, Math.ceil(curBeatFloat / 4) * 4);
    } else {
      if (now > this.beatAnchorTime) {
        this.beatAnchorBeat = curBeatFloat;
        this.beatAnchorTime = now;
      }
      this.playbackRate = newRate;
      this.currentBpm = this.baseBpm * newRate;
      if (this.activeBedSource && this.ctx) {
        this.activeBedSource.playbackRate.setValueAtTime(newRate, this.ctx.currentTime);
      }
    }

    this.speedTier = clampedTier;
    return {
      changed,
      tier: clampedTier,
      bpm: this.currentBpm,
      rate: this.playbackRate,
    };
  }

  stopMusic(keepFlag = false) {
    if (!keepFlag) this.playing = false;
    if (this.timerId) {
      clearInterval(this.timerId);
      this.timerId = null;
    }
    if (this.activeBedSource) {
      try {
        this.activeBedSource.stop();
      } catch {
        // ignore stopped buffer
      }
      this.activeBedSource = null;
    }
    this.activeBedGain = null;
    this.activeBedKey = null;
    this._clearFinale();
  }

  // Cancels any pending/active victory finale (timer, stinger, looping full song) and invalidates its epoch token.
  _clearFinale() {
    this.finaleEpoch += 1;
    if (this.finaleTimerId) {
      clearTimeout(this.finaleTimerId);
      this.finaleTimerId = null;
    }
    for (const key of ["finaleSongSource", "activeFinaleSource"]) {
      if (this[key]) {
        try {
          this[key].stop();
        } catch {
          // ignore stopped buffer
        }
        this[key] = null;
      }
    }
  }

  getBeatState(windowMs = 115) {
    const bpm = this.currentBpm || 120.0;
    const beatDur = 60.0 / bpm;
    const now = this._nowSec();
    const elapsed = Math.max(0, now - this.trackStartTime - (this.currentBeatOffset || 0));
    const beatFloat = Math.max(0, this.beatAnchorBeat + (now - this.beatAnchorTime) / beatDur);
    const beatIndex = Math.round(beatFloat);
    const signedErrMs = (beatFloat - beatIndex) * beatDur * 1000.0;
    const errMs = Math.abs(signedErrMs);
    const phase = ((beatFloat % 1) + 1) % 1;
    const barBeat = (Math.floor(beatFloat) % 4) + 1;
    // Sharp visual pulse on every stomp (peaks at phase 0 or 1, decays rapidly)
    const distFromStomp = Math.min(phase, 1.0 - phase);
    const pulse = Math.max(0, 1.0 - distFromStomp * 5.2);

    return {
      bpm,
      beatDur,
      elapsed,
      beatFloat,
      beatIndex,
      signedErrMs,
      errMs,
      phase,
      barBeat,
      pulse,
      inWindow: errMs <= windowMs,
      isPerfect: errMs <= 55,
    };
  }

  _scheduleSynthSteps() {
    if (!this.ctx || !this.playing) return;
    const stepDur = 60.0 / (this.currentBpm || 80.0) / 2.0; // eighth notes synced exactly to beatIndex!
    while (this.nextNoteTime < this.ctx.currentTime + 0.14) {
      this._playBandStep(this.stepIdx, this.nextNoteTime, stepDur);
      this.stepIdx += 1;
      this.nextNoteTime = this.trackStartTime + this.stepIdx * stepDur;
    }
  }

  _playBandStep(step, t, stepDur) {
    const s = step % 32;
    const bar = Math.floor(s / 8);
    const roots = [82.41, 82.41, 98.0, 110.0]; // E2 -> G2 -> A2 outlaw stomp blues
    const r = roots[bar % roots.length];
    const sub = s % 8;

    // Strong chain-gang stomp on EVERY beat (sub 0, 2, 4, 6)!
    if (sub % 2 === 0) {
      this._kick(t, sub === 0 ? 0.56 : 0.42);
    }
    if (sub === 2 || sub === 6) {
      this._snareClink(t, 0.24);
    }
    if (sub === 0 || sub === 2 || sub === 5 || sub === 7) {
      const mul = sub === 5 ? 1.5 : sub === 7 ? 1.335 : 1.0;
      this._bassNote(t, r * mul, stepDur * 0.9, 0.30);
    }
    const lick = [
      329.63, null, 392.0, 440.0, 466.16, 440.0, 392.0, null,
      329.63, 293.66, 329.63, null, 440.0, 466.16, 392.0, 329.63,
      392.0, null, 440.0, 493.88, 587.33, null, 493.88, 440.0,
      466.16, 440.0, 392.0, null, 329.63, 293.66, 246.94, 329.63,
    ];
    const freq = lick[s];
    if (freq) {
      this._slideGuitar(t, freq * 0.94, freq, stepDur * 1.1, 0.16);
    }
  }

  _duckMusic(levelMul, holdSec) {
    if (!this.musicBus || !this.ctx) return;
    const t = this.ctx.currentTime;
    this.musicBus.gain.cancelScheduledValues(t);
    this.musicBus.gain.setTargetAtTime(0.46 * levelMul, t, 0.02);
    this.musicBus.gain.setTargetAtTime(0.46, t + holdSec, 0.18);
  }

  _playBufferStinger(buf, prevKey, gain = 1.0, playbackRate = 1.0) {
    if (this[prevKey]) {
      try {
        this[prevKey].stop();
      } catch {
        // ignore
      }
      this[prevKey] = null;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = playbackRate;
    const g = this.ctx.createGain();
    g.gain.value = gain;
    src.connect(g);
    g.connect(this.sfxBus);
    src.start(0);
    this[prevKey] = src;
    return src;
  }

  // ---- Gameplay & Rhythm SFX ----
  playRifleShot() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;

    const sub = this.ctx.createOscillator();
    const sg = this.ctx.createGain();
    sub.type = "triangle";
    sub.frequency.setValueAtTime(170, t);
    sub.frequency.exponentialRampToValueAtTime(34, t + 0.18);
    sg.gain.setValueAtTime(0.88, t);
    sg.gain.exponentialRampToValueAtTime(0.001, t + 0.21);
    sub.connect(sg);
    sg.connect(this.sfxBus);
    sub.start(t);
    sub.stop(t + 0.22);

    const n = this.ctx.createBufferSource();
    n.buffer = this.noiseBuf;
    const lp = this.ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(4800, t);
    lp.frequency.exponentialRampToValueAtTime(360, t + 0.42);
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.72, t);
    ng.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
    n.connect(lp);
    lp.connect(ng);
    ng.connect(this.sfxBus);
    n.start(t);
    n.stop(t + 0.46);
  }

  playBoltReload() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    [0, 0.13, 0.28].forEach((offset, i) => {
      const n = this.ctx.createBufferSource();
      n.buffer = this.noiseBuf;
      const bp = this.ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.value = [2400, 3100, 1900][i];
      bp.Q.value = 4.5;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.28, t + offset);
      g.gain.exponentialRampToValueAtTime(0.001, t + offset + 0.08);
      n.connect(bp);
      bp.connect(g);
      g.connect(this.sfxBus);
      n.start(t + offset);
      n.stop(t + offset + 0.09);
    });
  }

  playEmptyClick() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = "square";
    osc.frequency.setValueAtTime(980, t);
    g.gain.setValueAtTime(0.18, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.04);
    osc.connect(g);
    g.connect(this.sfxBus);
    osc.start(t);
    osc.stop(t + 0.05);
  }

  _pickNonRepeating(keys, lastProp, preferred = null, preferProb = 0.7) {
    const loaded = keys.filter((k) => this.stingerBuffers[k]);
    if (!loaded.length) return null;
    const prev = lastProp ? this[lastProp] : null;
    let candidates = loaded.filter((k) => k !== prev);
    if (!candidates.length) candidates = loaded;
    if (preferred && Math.random() < preferProb) {
      const pref = candidates.filter((k) => preferred.includes(k));
      if (pref.length) candidates = pref;
    }
    const key = candidates[Math.floor(Math.random() * candidates.length)];
    if (lastProp) this[lastProp] = key;
    return { key, buffer: this.stingerBuffers[key] };
  }

  playBootyPop(isBigBooty = false) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    // Crisp banjo-snap + slapstick pop confirming Beat 1 Booty prime!
    [523.25, 783.99].forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, t + i * 0.04);
      g.gain.setValueAtTime(0.35, t + i * 0.04);
      g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.04 + 0.14);
      osc.connect(g);
      g.connect(this.sfxBus);
      osc.start(t + i * 0.04);
      osc.stop(t + i * 0.04 + 0.15);
    });

    const bootyBuf = this.stingerBuffers.call_bootyfirst;
    if (bootyBuf && (isBigBooty || this.bootyVoiceCount === 0 || Math.random() < 0.65)) {
      this._duckMusic(0.55, 1.3);
      this._playBufferStinger(bootyBuf, "activeShoutSource", 1.1);
    }
    this.bootyVoiceCount += 1;
  }

  playSmooveShout(combo = 1) {
    if (!this.ctx || this.muted) return;
    this._duckMusic(0.48, 0.95);

    // Subtle musical energy lift as the combo builds (up to +4.8% to keep speech natural).
    const rate = 1.0 + Math.min(Math.max(combo - 1, 0), 4) * 0.012;
    const picked = this._pickNonRepeating(HIT_SHOUT_POOL, "lastShoutKey", combo >= 3 ? BIG_HIT_SHOUTS : null, 0.7);
    if (picked) {
      this._playBufferStinger(picked.buffer, "activeShoutSource", 1.15, rate);
      return;
    }
    if (this.stingerBuffers.shout) {
      this.lastShoutKey = "shout";
      this._playBufferStinger(this.stingerBuffers.shout, "activeShoutSource", 1.15, rate);
      return;
    }
    const t = this.ctx.currentTime;
    const ping = this.ctx.createOscillator();
    const pg = this.ctx.createGain();
    ping.type = "triangle";
    ping.frequency.setValueAtTime(1480 + Math.min(combo, 6) * 100, t + 0.02);
    ping.frequency.exponentialRampToValueAtTime(920, t + 0.34);
    pg.gain.setValueAtTime(0.45, t + 0.02);
    pg.gain.exponentialRampToValueAtTime(0.001, t + 0.36);
    ping.connect(pg);
    pg.connect(this.sfxBus);
    ping.start(t + 0.02);
    ping.stop(t + 0.38);
  }

  playHatToWigShout(combo = 1) {
    if (!this.ctx || this.muted) return;
    if (this.stingerBuffers.call_onemore && this.lastShoutKey !== "call_onemore" && Math.random() < 0.55) {
      this._duckMusic(0.48, 1.1);
      this.lastShoutKey = "call_onemore";
      const rate = 1.0 + Math.min(Math.max(combo - 1, 0), 4) * 0.012;
      this._playBufferStinger(this.stingerBuffers.call_onemore, "activeShoutSource", 1.15, rate);
      return;
    }
    this.playSmooveShout(combo);
  }

  playBootyComboChorus() {
    if (!this.ctx || this.muted) return;
    const picked = this._pickNonRepeating(["combo", "call_rally", "call_shoulders", "gospel_combo"], "lastComboKey");
    this._duckMusic(0.35, picked ? Math.min(3.6, picked.buffer.duration * 0.9) : 1.6);
    if (picked) {
      this._playBufferStinger(picked.buffer, "activeShoutSource", 1.15);
      return;
    }
    const t = this.ctx.currentTime;
    [392.0, 493.88, 587.33, 783.99].forEach((f, idx) => {
      this._slideGuitar(t + idx * 0.05, f * 0.9, f, 0.5, 0.25);
    });
  }

  playWigDoublePop(combo = 1) {
    if (!this.ctx || this.muted) return;
    const picked = this._pickNonRepeating(["call_shoulders", "smoove_clean", "call_clean", "smoove_6", "shout"], "lastComboKey");
    if (picked) {
      this._duckMusic(0.4, Math.min(2.8, picked.buffer.duration * 0.85));
      const rate = 1.0 + Math.min(Math.max(combo - 1, 0), 4) * 0.012;
      this._playBufferStinger(picked.buffer, "activeShoutSource", 1.15, rate);
      return;
    }
    this._duckMusic(0.4, 1.6);
    const t = this.ctx.currentTime;
    [392.0, 493.88, 587.33, 783.99].forEach((f, idx) => {
      this._slideGuitar(t + idx * 0.05, f * 0.9, f, 0.5, 0.25);
    });
  }

  playVictoryFinale() {
    this.stopMusic(); // stops bed, synth timer, and any previous finale timer/song
    if (!this.ctx) return;
    const epoch = this.finaleEpoch;
    const buf = this.stingerBuffers.smoove_finale || this.stingerBuffers.combo || this.stingerBuffers.shout;

    if (buf) {
      if (!this.muted) this._playBufferStinger(buf, "activeFinaleSource", 1.15);
    } else if (!this.muted) {
      const t = this.ctx.currentTime;
      [392.0, 493.88, 587.33, 783.99, 987.77].forEach((f, idx) => {
        this._slideGuitar(t + idx * 0.09, f * 0.9, f, 0.9, 0.28);
      });
    }

    // After the flourish, ease the full song in on the music bus (looping). The epoch token makes sure a
    // NEW SHIFT / restart in the meantime (startMusic -> stopMusic -> _clearFinale) cancels this.
    const full = this.trackBuffers.bluegrass_full;
    if (!full) return;
    const delayMs = Math.max(4.4, (buf ? buf.duration : 4.8) - 0.55) * 1000;
    this.finaleTimerId = setTimeout(() => {
      this.finaleTimerId = null;
      if (!this.ctx || epoch !== this.finaleEpoch || this.playing) return;
      const t = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = full.buffer;
      src.loop = true;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(1.0, t + 1.2);
      src.connect(g);
      g.connect(this.musicBus);
      src.start(t + 0.02);
      this.finaleSongSource = src;
    }, delayMs);
  }

  playSourMiss(kind = "whiff") {
    if (!this.ctx || this.muted) return;
    this._duckMusic(0.62, 0.95);
    const pool = MISS_POOLS[kind] || MISS_POOLS.whiff;
    const picked = this._pickNonRepeating(pool, "lastMissKey");
    if (picked) {
      const gain = picked.key === "miss" ? 0.95 : 1.05;
      this._playBufferStinger(picked.buffer, "activeMissSource", gain);
      return;
    }
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(195, t);
    osc.frequency.exponentialRampToValueAtTime(78, t + 0.35);
    g.gain.setValueAtTime(0.28, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
    osc.connect(g);
    g.connect(this.sfxBus);
    osc.start(t);
    osc.stop(t + 0.4);
  }

  playItsOver() {
    if (!this.ctx || this.muted) return;
    const picked = this._pickNonRepeating(["miss", "miss_ugly", "miss_bless", "miss_granny"], "lastMissKey");
    if (picked) {
      const gain = picked.key === "miss" ? 0.95 : 1.05;
      this._playBufferStinger(picked.buffer, "activeMissSource", gain);
      return;
    }
    const t = this.ctx.currentTime;
    [[392.0, 0.0, 0.32], [349.23, 0.34, 0.32], [311.13, 0.68, 0.35], [246.94, 1.05, 0.9]].forEach(
      ([f, dt, d]) => this._slideGuitar(t + dt, f * 1.05, f, d, 0.26)
    );
  }

  _makeNoiseBuffer(sec) {
    const len = Math.floor(this.ctx.sampleRate * sec);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  _kick(t, vol) {
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(125, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + 0.14);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    osc.connect(g);
    g.connect(this.musicBus);
    osc.start(t);
    osc.stop(t + 0.19);
  }

  _snareClink(t, vol) {
    const n = this.ctx.createBufferSource();
    n.buffer = this.noiseBuf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.setValueAtTime(1750, t);
    bp.Q.value = 1.6;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
    n.connect(bp);
    bp.connect(g);
    g.connect(this.musicBus);
    n.start(t);
    n.stop(t + 0.12);
  }

  _bassNote(t, freq, dur, vol) {
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    const lp = this.ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(420, t);
    osc.type = "triangle";
    osc.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(lp);
    lp.connect(g);
    g.connect(this.musicBus);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  _slideGuitar(t, f0, f1, dur, vol) {
    const osc = this.ctx.createOscillator();
    const bp = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(f0, t);
    osc.frequency.exponentialRampToValueAtTime(f1, t + 0.07);
    bp.type = "bandpass";
    bp.frequency.setValueAtTime(1150, t);
    bp.Q.value = 2.1;
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(bp);
    bp.connect(g);
    g.connect(this.musicBus);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }
}
