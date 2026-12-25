import { CHARACTERS, loadGameAssets } from "./characters.js";
import { SoundEngine } from "./audio.js";

const WORLD_W = 2048;
const WORLD_H = 1152;
const MAX_AMMO = 5;
const MAX_STRIKES = 3;
const RELOAD_SEC = 0.85;
const BEAT_WINDOW_MS = 115; // +-115ms on-beat window (~230ms total catch zone)
const STORAGE_BEST_KEY = "smoove_off_sniper_best_v2";

// Depth lanes calibrated directly to mine_panorama.jpg (2048x1152)
const LANES = {
  ledge: { baseY: 332, scale: 0.39, xMin: 500, xMax: 1540, speed: 92, depth: 1, bob: 3 },
  trestle: { baseY: 706, scale: 0.48, xMin: 210, xMax: 1840, speed: 130, depth: 2, bob: 4 },
  cart: { baseY: 696, scale: 0.45, xMin: 170, xMax: 1870, speed: 245, depth: 2.2, bob: 2, hasCart: true },
  fg_left: { baseY: 1005, scale: 0.67, xMin: 120, xMax: 520, speed: 75, depth: 3, bob: 5 },
  fg_right: { baseY: 1005, scale: 0.67, xMin: 1520, xMax: 1920, speed: 75, depth: 3, bob: 5 },
};

const WAVES = [
  { wave: 1, name: "SHIFT START", duration: 28, maxActive: 2, spawnGap: 1.8, speedMul: 0.85, wind: 0 },
  { wave: 2, name: "PODCAST HOUR", duration: 30, maxActive: 3, spawnGap: 1.5, speedMul: 1.0, wind: 4 },
  { wave: 3, name: "RUNAWAY CARTS", duration: 32, maxActive: 3, spawnGap: 1.35, speedMul: 1.12, wind: -6 },
  { wave: 4, name: "TYCOON AUDIT", duration: 34, maxActive: 4, spawnGap: 1.15, speedMul: 1.24, wind: 9 },
  { wave: 5, name: "FINAL BOSS: THE COAL KING", duration: 38, maxActive: 4, spawnGap: 1.0, speedMul: 1.38, wind: -12 },
];

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function getRank(hats, combos) {
  const weighted = hats + combos * 2;
  if (weighted >= 32) return "SMOOVE RHYTHM LEGEND";
  if (weighted >= 20) return "GOSPEL HEADSHOT PRO";
  if (weighted >= 10) return "ON-BEAT SHARPSHOOTER";
  if (weighted >= 5) return "BANJO PICKER";
  return "COAL INTERN";
}

function getStreakTier(streak) {
  if (streak < 3) return null;
  if (streak === 3) {
    return { tier: 3, reels: "🍒 🍒 🍒", title: "TRIPLE CHERRY!", bonus: 300, perk: "", coins: 14, shower: false, scopeLabel: "🍒 3 STREAK" };
  }
  if (streak === 4) {
    return { tier: 4, reels: "💎 💎 💎", title: "FOUR OF A KIND!", bonus: 600, perk: "+1 SHELL", coins: 22, shower: false, scopeLabel: "💎 4 OF A KIND" };
  }
  if (streak === 5) {
    return { tier: 5, reels: "🔔 🔔 🔔", title: "HIGH ROLLER!", bonus: 1000, perk: "FULL RELOAD!", coins: 32, shower: false, scopeLabel: "🔔 5 HIGH ROLLER" };
  }
  if (streak === 6) {
    return { tier: 6, reels: "💰 💰 💰", title: "MEGA JACKPOT!", bonus: 1600, perk: "FULL RELOAD!", coins: 44, shower: true, scopeLabel: "💰 6 JACKPOT" };
  }
  return {
    tier: 7,
    reels: "7️⃣ 7️⃣ 7️⃣",
    title: streak === 7 ? "LUCKY 777 FEVER!!" : `777 JACKPOT ×${streak}!!`,
    bonus: 2500 + (streak - 7) * 500,
    perk: "FULL RELOAD!",
    coins: 58,
    shower: true,
    scopeLabel: streak === 7 ? "777 FEVER!!" : `777 ×${streak}!!`,
  };
}

class SmooveOffGame {
  constructor() {
    this.canvas = document.getElementById("gameCanvas");
    this.ctx = this.canvas.getContext("2d", { alpha: false });
    this.worldCanvas = document.createElement("canvas");
    this.worldCanvas.width = WORLD_W;
    this.worldCanvas.height = WORLD_H;
    this.wctx = this.worldCanvas.getContext("2d", { alpha: false });

    this.sound = new SoundEngine();
    this.assets = null;

    // UI elements
    this.hudScore = document.getElementById("hudScore");
    this.hudCombo = document.getElementById("hudCombo");
    this.hudStreakChip = document.getElementById("hudStreakChip");
    this.hudStreak = document.getElementById("hudStreak");
    this.hudWave = document.getElementById("hudWave");
    this.hudStrikes = document.getElementById("hudStrikes");
    this.hudBeatChip = document.getElementById("hudBeatChip");
    this.hudBeat = document.getElementById("hudBeat");
    this.ammoRack = document.getElementById("ammoShells");
    this.activeTargetsCountEl = document.getElementById("activeTargetsCount");
    this.btnTrackHud = document.getElementById("btnTrackHud");
    this.btnBandHud = document.getElementById("btnBandHud");
    this.bandBadgeStart = document.getElementById("bandBadgeStart");
    this.titleOverlay = document.getElementById("titleOverlay");
    this.calloutEl = document.getElementById("calloutBanner");
    this.casinoMarqueeEl = document.getElementById("casinoMarquee");
    this.casinoReelsEl = document.getElementById("casinoReels");
    this.casinoTextEl = document.getElementById("casinoText");
    this.casinoPayoutEl = document.getElementById("casinoPayout");

    this.bountyDialog = document.getElementById("bountyDialog");
    this.bountyGrid = document.getElementById("bountyGrid");
    this.reportDialog = document.getElementById("reportDialog");

    this.touchpad = document.getElementById("touchpad");
    this.touchpadCross = document.getElementById("touchpadCross");
    this.btnZoomMob = document.getElementById("btnZoomMob");
    this.btnBreathMob = document.getElementById("btnBreathMob");
    this.btnFireMob = document.getElementById("btnFireMob");

    // Game state
    this.state = "title"; // "title" | "playing" | "paused" | "gameover"
    this.mode = "rhythm"; // "rhythm" | "endless" | "free"
    this.enabledRoster = new Set(CHARACTERS.map((c) => c.id));
    this.score = 0;
    this.displayScore = 0;
    this.scorePopTimer = 0;
    this.combo = 1;
    this.bestCombo = 1;
    this.streak = 0;
    this.bestStreak = 0;
    this.casinoBonusTotal = 0;
    this.casinoTimer = 0;
    this.feverGlow = 0;
    this.hatsKnocked = 0;
    this.bootyPops = 0;
    this.bootyHeadCombos = 0;
    this.onBeatShots = 0;
    this.offBeatMisses = 0;
    this.shotsFired = 0;
    this.shotsHit = 0;
    this.strikes = 0;
    this.ammo = MAX_AMMO;
    this.reloadTimer = 0;
    this.waveIdx = 0;
    this.waveTimeLeft = WAVES[0].duration;
    this.windPx = 0;

    // Aim & camera state
    this.normX = 0.5;
    this.normY = 0.45;
    this.zoomLevel = 2.6;
    this.breathStamina = 1.0;
    this.holdingBreath = false;
    this.swayTime = 0;
    this.swayNx = 0;
    this.swayNy = 0;
    this.recoilKick = 0;
    this.shakeAmt = 0;
    this.slowMoTimer = 0;
    this.calloutTimer = 0;

    // Entities
    this.targets = [];
    this.flyingHats = [];
    this.particles = [];
    this.coins = [];
    this.tracers = [];
    this.bubbles = [];
    this.embers = Array.from({ length: 42 }, () => this._newEmber(true));
    this.spawnTimer = 0.4;
    this.historyEmoji = [];

    // Touch tracking
    this.isTouchDevice = window.matchMedia("(pointer: coarse)").matches;
    this.dragPointerId = null;
    this.dragLastX = 0;
    this.dragLastY = 0;
    this.cw = 1280;
    this.ch = 720;
    this.dpr = 1;

    this._lastTs = performance.now();
  }

  async boot() {
    this.assets = await loadGameAssets();
    this._setupDialogsAndControls();
    this._renderBountyCards();
    this._resize();
    this._syncTrackUi();
    window.addEventListener("resize", () => this._resize());
    this._exposeDebug();
    requestAnimationFrame((t) => this._frame(t));
  }

  _newEmber(randomY = false) {
    return {
      x: Math.random() * WORLD_W,
      y: randomY ? Math.random() * WORLD_H : WORLD_H + 20,
      vy: -(18 + Math.random() * 38),
      vx: (Math.random() - 0.5) * 18,
      r: 1.4 + Math.random() * 2.6,
      alpha: 0.25 + Math.random() * 0.65,
    };
  }

  _resize() {
    const rect = this.canvas.parentElement.getBoundingClientRect();
    this.cw = Math.max(320, Math.round(rect.width));
    this.ch = Math.max(240, Math.round(rect.height));
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(this.cw * this.dpr);
    this.canvas.height = Math.round(this.ch * this.dpr);
  }

  _getCameraRect() {
    const aspect = this.cw / this.ch;
    let viewW, viewH;
    if (aspect >= WORLD_W / WORLD_H) {
      viewW = WORLD_W * 0.92;
      viewH = viewW / aspect;
    } else {
      viewH = WORLD_H * 0.90;
      viewW = Math.min(WORLD_W, viewH * aspect);
    }
    const camX = this.normX * (WORLD_W - viewW);
    const camY = this.normY * (WORLD_H - viewH);
    return { camX, camY, viewW, viewH };
  }

  _syncTrackUi() {
    const info = this.sound.getTrackInfo();
    const shortLabels = {
      bluegrass_long: "SONG: BLUEGRASS",
      outlaw_85: "SONG: BLUES 85",
      bluegrass_full: "SONG: FULL SONG",
    };
    this.btnTrackHud.textContent = shortLabels[info.id] || `SONG: ${Math.round(info.bpm)} BPM`;
    document.querySelectorAll(".track-pill").forEach((el) => {
      el.classList.toggle("active", el.dataset.track === info.id);
    });
    const cleanTitle = info.title.replace(/\s*\([^)]*BPM[^)]*\)/i, "").trim().toUpperCase();
    const hasAudioTrack = !this.sound.ctx || info.usingAudioFile;
    this.bandBadgeStart.textContent = !hasAudioTrack
      ? `${Math.round(info.bpm)} BPM · SYNTH BED`
      : info.id === "bluegrass_long"
      ? "114 → 149 BPM · ACOUSTIC BLUEGRASS"
      : info.id === "outlaw_85"
      ? "85 → 111 BPM · OUTLAW BLUES"
      : info.id === "bluegrass_full"
      ? "114 → 149 BPM · FULL VOCAL MIX"
      : `${Math.round(info.bpm)} BPM · ${cleanTitle}`;
  }

  _setupDialogsAndControls() {
    if (!("commandForElement" in HTMLButtonElement.prototype)) {
      document.querySelectorAll('button[command="show-modal"]').forEach((btn) => {
        btn.addEventListener("click", () => {
          const dlg = document.getElementById(btn.getAttribute("commandfor"));
          if (dlg && !dlg.open) dlg.showModal();
        });
      });
    }

    if (!("closedBy" in HTMLDialogElement.prototype)) {
      const outside = (e, dialog) => {
        const r = dialog.getBoundingClientRect();
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      };
      for (const dlg of document.querySelectorAll('dialog[closedby="any"]')) {
        let downOut = false;
        dlg.addEventListener("pointerdown", (e) => {
          downOut = outside(e, dlg);
        });
        dlg.addEventListener("pointerup", (e) => {
          if (downOut && outside(e, dlg)) dlg.close();
        });
      }
    }

    this.bountyDialog.addEventListener("close", () => {
      this.bountyDialog.returnValue = "";
      if (this.state === "paused") {
        this.state = "playing";
        this._syncHud();
      }
    });
    document.getElementById("btnBountyHud").addEventListener("click", () => {
      if (this.state === "playing") this.state = "paused";
    });
    document.getElementById("btnPauseHud").addEventListener("click", () => {
      if (this.state === "playing") this.state = "paused";
      if (!this.bountyDialog.open) this.bountyDialog.showModal();
    });
    document.getElementById("btnSelectAllTargets").addEventListener("click", () => {
      this.enabledRoster = new Set(CHARACTERS.map((c) => c.id));
      this._renderBountyCards();
      this._syncHud();
    });

    // Mode selection
    document.querySelectorAll(".mode-btn").forEach((b) => {
      b.addEventListener("click", () => {
        document.querySelectorAll(".mode-btn").forEach((x) => x.classList.remove("active"));
        b.classList.add("active");
        const m = b.dataset.mode;
        this.mode = m === "endless" || m === "free" ? m : "rhythm";
      });
    });

    // Song / BPM track switcher pills + HUD button
    document.querySelectorAll(".track-pill").forEach((b) => {
      b.addEventListener("click", async () => {
        await this.sound.init();
        this.sound.selectTrack(b.dataset.track);
        this._syncTrackUi();
      });
    });
    this.btnTrackHud.addEventListener("click", async () => {
      await this.sound.init();
      this.sound.cycleTrack();
      this._syncTrackUi();
    });

    document.getElementById("btnStartGame").addEventListener("click", () => this.startShift());
    document.getElementById("btnPlayAgain").addEventListener("click", () => {
      this.reportDialog.close();
      this.startShift();
    });

    document.getElementById("btnCopyShare").addEventListener("click", async () => {
      const txt = document.getElementById("sharePreview").textContent;
      try {
        await navigator.clipboard.writeText(txt);
        document.getElementById("btnCopyShare").textContent = "COPIED SCORE CARD!";
        setTimeout(() => {
          document.getElementById("btnCopyShare").textContent = "COPY SHARE CARD";
        }, 1600);
      } catch {
        // Ignore clipboard errors in non-secure test contexts
      }
    });

    this.btnBandHud.addEventListener("click", async () => {
      await this.sound.init();
      const m = this.sound.toggleMute();
      this.btnBandHud.textContent = m ? "AUDIO: OFF" : "AUDIO: ON";
    });

    // Desktop Canvas events
    this.canvas.addEventListener("pointermove", (e) => {
      if (e.pointerType === "touch") return;
      const r = this.canvas.getBoundingClientRect();
      this.normX = clamp((e.clientX - r.left) / r.width, 0.02, 0.98);
      this.normY = clamp((e.clientY - r.top) / r.height, 0.04, 0.96);
    });

    this.canvas.addEventListener("pointerdown", (e) => {
      if (this.state !== "playing") return;
      if (e.pointerType === "touch") return;
      if (e.button === 2) {
        this._setBreath(true);
        return;
      }
      if (e.button === 0) {
        const r = this.canvas.getBoundingClientRect();
        this.normX = clamp((e.clientX - r.left) / r.width, 0.02, 0.98);
        this.normY = clamp((e.clientY - r.top) / r.height, 0.04, 0.96);
        this.fireShot();
      }
    });

    window.addEventListener("pointerup", (e) => {
      if (e.pointerType !== "touch" && e.button === 2) this._setBreath(false);
    });
    this.canvas.addEventListener("contextmenu", (e) => e.preventDefault());

    this.canvas.addEventListener(
      "wheel",
      (e) => {
        if (this.state !== "playing") return;
        e.preventDefault();
        this.toggleZoom();
      },
      { passive: false }
    );

    window.addEventListener("keydown", (e) => {
      if (this.bountyDialog.open || this.reportDialog.open) return;
      if (e.code === "Space" || e.code === "ShiftLeft" || e.code === "ShiftRight") {
        if (this.state === "playing") {
          e.preventDefault();
          this._setBreath(true);
        }
      } else if (e.code === "KeyR" && this.state === "playing") {
        this.startReload();
      } else if (e.code === "KeyZ" && this.state === "playing") {
        this.toggleZoom();
      } else if (e.code === "KeyB") {
        if (this.state === "playing") this.state = "paused";
        if (!this.bountyDialog.open) this.bountyDialog.showModal();
      }
    });
    window.addEventListener("keyup", (e) => {
      if (e.code === "Space" || e.code === "ShiftLeft" || e.code === "ShiftRight") {
        this._setBreath(false);
      }
    });

    // Mobile multi-touch deck
    this.touchpad.addEventListener("pointerdown", (e) => {
      this.isTouchDevice = true;
      if (this.dragPointerId !== null) return;
      this.dragPointerId = e.pointerId;
      this.dragLastX = e.clientX;
      this.dragLastY = e.clientY;
      this.touchpad.setPointerCapture(e.pointerId);
      this._updateTouchIndicator(e);
    });
    this.touchpad.addEventListener("pointermove", (e) => {
      if (e.pointerId !== this.dragPointerId) return;
      const dx = e.clientX - this.dragLastX;
      const dy = e.clientY - this.dragLastY;
      this.dragLastX = e.clientX;
      this.dragLastY = e.clientY;
      const sens = 1.25 / Math.max(240, this.touchpad.clientWidth);
      this.normX = clamp(this.normX + dx * sens * (this.zoomLevel > 3 ? 0.65 : 1.0), 0.03, 0.97);
      this.normY = clamp(this.normY + dy * sens * (this.zoomLevel > 3 ? 0.65 : 1.0), 0.05, 0.95);
      this._updateTouchIndicator(e);
    });
    const endTouchDrag = (e) => {
      if (e.pointerId === this.dragPointerId) {
        this.dragPointerId = null;
        this.touchpadCross.style.opacity = "0";
      }
    };
    this.touchpad.addEventListener("pointerup", endTouchDrag);
    this.touchpad.addEventListener("pointercancel", endTouchDrag);

    this.btnFireMob.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      this.isTouchDevice = true;
      if (this.state === "playing") this.fireShot();
    });
    this.btnBreathMob.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      this.isTouchDevice = true;
      this._setBreath(!this.holdingBreath);
    });
    this.btnZoomMob.addEventListener("click", () => this.toggleZoom());
    document.getElementById("btnReloadMob").addEventListener("click", () => this.startReload());
  }

  _updateTouchIndicator(e) {
    const r = this.touchpad.getBoundingClientRect();
    const x = clamp(e.clientX - r.left - 14, 4, r.width - 32);
    const y = clamp(e.clientY - r.top - 14, 4, r.height - 32);
    this.touchpadCross.style.transform = `translate(${x}px, ${y}px)`;
    this.touchpadCross.style.opacity = "1";
  }

  _renderBountyCards() {
    this.bountyGrid.innerHTML = "";
    for (const c of CHARACTERS) {
      const on = this.enabledRoster.has(c.id);
      const card = document.createElement("article");
      card.className = `bounty-card${on ? " active" : ""}`;
      card.innerHTML = `
        <img src="assets/art/char_${c.id}_front_full.png" alt="${c.name} 3D character sprite" loading="lazy" />
        <div class="bounty-info">
          <h2>${c.name} — ${c.title}</h2>
          <p class="bounty-hat">TARGET: ${c.hatLabel} · +${c.points} PTS</p>
          <p class="bounty-bio">${c.bio}</p>
          <div class="bounty-actions">
            <button type="button" class="toggle-btn${on ? " on" : ""}">${on ? "ACTIVE TARGET" : "BENCHED"}</button>
            <button type="button" class="solo-btn">HUNT SOLO</button>
          </div>
        </div>
      `;
      card.querySelector(".toggle-btn").addEventListener("click", () => {
        if (this.enabledRoster.has(c.id)) {
          if (this.enabledRoster.size > 1) this.enabledRoster.delete(c.id);
        } else {
          this.enabledRoster.add(c.id);
        }
        this._pruneRosterTargets();
        this._renderBountyCards();
        this._syncHud();
      });
      card.querySelector(".solo-btn").addEventListener("click", () => {
        this.enabledRoster = new Set([c.id]);
        this._pruneRosterTargets();
        this._renderBountyCards();
        this._syncHud();
      });
      this.bountyGrid.appendChild(card);
    }
    const n = this.enabledRoster.size;
    this.activeTargetsCountEl.textContent = String(n);
    document.getElementById("btnOpenBountyStart").textContent = `TARGETS (${n})`;
  }

  _pruneRosterTargets() {
    this.targets = this.targets.filter((t) => (t.hatOff ? true : this.enabledRoster.has(t.char.id)));
  }

  async startShift() {
    await this.sound.init();
    this.titleOverlay.classList.add("hidden");
    this.state = "playing";
    this.score = 0;
    this.displayScore = 0;
    this.scorePopTimer = 0;
    this.combo = 1;
    this.bestCombo = 1;
    this.streak = 0;
    this.bestStreak = 0;
    this.casinoBonusTotal = 0;
    this.casinoTimer = 0;
    this.feverGlow = 0;
    this.hatsKnocked = 0;
    this.bootyPops = 0;
    this.bootyHeadCombos = 0;
    this.onBeatShots = 0;
    this.offBeatMisses = 0;
    this.shotsFired = 0;
    this.shotsHit = 0;
    this.strikes = 0;
    this.ammo = MAX_AMMO;
    this.reloadTimer = 0;
    this.waveIdx = 0;
    this.waveTimeLeft = WAVES[0].duration;
    this.windPx = WAVES[0].wind;
    this.speedTier = 0;
    this.targets = [];
    this.flyingHats = [];
    this.particles = [];
    this.coins = [];
    this.tracers = [];
    this.bubbles = [];
    this.historyEmoji = [];
    this.spawnSeq = 0;
    this.spawnTimer = 0.25;
    this.slowMoTimer = 0;
    this.casinoMarqueeEl.className = "";
    this.casinoMarqueeEl.dataset.tier = "0";
    this._setBreath(false);

    this.sound.bootyVoiceCount = 0;
    this.sound.startMusic();
    this.sound.setSpeedTier(0);
    this._syncTrackUi();

    // Wave 1 opener: show off the Big Booty gag and the 2-layer Hat → Wig strip right away,
    // but only for characters in the active roster (soloing someone else spawns from the roster).
    this._spawnTarget("trestle", this.enabledRoster.has("booty") ? "booty" : null);
    this._spawnTarget("ledge", this.enabledRoster.has("wiggy") ? "wiggy" : null);
    this._syncHud();
    window.S3T_ATTRIBUTION?.track("play_start", { mode: this.mode });
  }

  _setBreath(holding) {
    const canHold = holding && this.breathStamina > 0.08 && this.state === "playing";
    this.holdingBreath = canHold;
    this.sound.setBreathHold(canHold);
    this.btnBreathMob.classList.toggle("held", canHold);
    this.btnBreathMob.textContent = canHold ? "FOCUS: ON" : "FOCUS";
    this.btnBreathMob.setAttribute("aria-pressed", String(canHold));
  }

  toggleZoom() {
    this.zoomLevel = this.zoomLevel < 3.0 ? 3.5 : 2.6;
    this.btnZoomMob.textContent = `${this.zoomLevel.toFixed(1)}x`;
  }

  startReload() {
    if (this.reloadTimer > 0 || this.ammo >= MAX_AMMO) return;
    this.reloadTimer = RELOAD_SEC;
    this.sound.playBoltReload();
  }

  _getCurrentWave() {
    const base = WAVES[Math.min(this.waveIdx, WAVES.length - 1)];
    if (this.waveIdx < WAVES.length) return base;
    const extra = this.waveIdx - WAVES.length + 1;
    return {
      wave: this.waveIdx + 1,
      name: `OVERTIME +${extra}`,
      duration: 30,
      maxActive: Math.min(6, 4 + Math.floor(extra / 2)),
      spawnGap: Math.max(0.65, 1.0 - extra * 0.06),
      speedMul: 1.4 + extra * 0.12,
      wind: (extra % 2 === 0 ? 1 : -1) * Math.min(18, 12 + extra * 2),
    };
  }

  /**
   * Spawns one target. forceCharId picks a specific character (still respecting the roster unless
   * opts.ignoreRoster); opts.x / opts.dir / opts.strictLane are used by the QA debug hooks.
   */
  _spawnTarget(forceLane = null, forceCharId = null, opts = {}) {
    const pool = CHARACTERS.filter((c) => opts.ignoreRoster || this.enabledRoster.has(c.id));
    if (pool.length === 0) return null;
    const wave = this._getCurrentWave();
    const nonBossPool = pool.filter((c) => !c.isBoss);
    const pickPool = !forceCharId && wave.wave < 5 && nonBossPool.length > 0 ? nonBossPool : pool;
    const forced = forceCharId ? pool.find((c) => c.id === forceCharId) : null;
    const char = forced || pickPool[Math.floor(Math.random() * pickPool.length)];
    const laneKey =
      forceLane && LANES[forceLane] && (opts.strictLane || char.lanes.includes(forceLane))
        ? forceLane
        : char.lanes[Math.floor(Math.random() * char.lanes.length)];
    const lane = LANES[laneKey];
    const meta = this.assets.meta.characters[char.id];
    const spr = this.assets.sprites[char.id] || {};

    const bossMul = char.isBoss ? 1.15 : 1.0;
    this.spawnSeq = (this.spawnSeq || 0) + 1;
    const turnPhase = (this.spawnSeq % 2) * 2;
    const pose = opts.pose || (char.id === "booty" ? "side" : turnPhase === 0 ? "front" : "side");
    const poseMeta = pose === "front" && meta.front ? meta.front : meta;
    const w = poseMeta.fullW * lane.scale * bossMul;
    const h = poseMeta.fullH * lane.scale * bossMul;
    const fromLeft = opts.dir ? opts.dir > 0 : Math.random() < 0.5;
    const x = typeof opts.x === "number" ? clamp(opts.x, lane.xMin, lane.xMax) : fromLeft ? lane.xMin : lane.xMax;
    const speed = lane.speed * char.speedMul * wave.speedMul * (fromLeft ? 1 : -1);
    const layer = char.hasHeadPop && spr.head && spr.wig ? 3 : char.hasWig && spr.wig ? 2 : 1;

    const t = {
      uid: Math.random().toString(36).slice(2, 8),
      char,
      meta,
      laneKey,
      lane,
      x,
      y: lane.baseY,
      w,
      h,
      vx: speed,
      phase: Math.random() * Math.PI * 2,
      pose,
      pendingPose: null,
      turnTimer: 0,
      turnPhase,
      // layer 3 = boss crown, 2 = outer hat (or boss wig), 1 = top layer (hat / wig / boss head), 0 = stripped/headless
      layer,
      hatOff: false,
      bootyPrimed: false,
      primedAtBeat: -99,
      bootyJump: 0,
      dudFlash: 0,
      stunTimer: 0,
      panicked: 0,
      fleeDir: 0,
      offAge: 0,
      age: 0,
      life: char.isBoss ? 22.0 : laneKey.startsWith("fg_") ? 7.5 : 12.0,
    };
    this.targets.push(t);
    return t;
  }

  _getPoseMeta(t) {
    return t.pose === "front" && t.meta.front ? t.meta.front : t.meta;
  }

  _getPoseSprites(t) {
    const spr = this.assets.sprites[t.char.id] || {};
    return t.pose === "front" && spr.front ? spr.front : spr;
  }

  _getPoseDims(t) {
    const pm = this._getPoseMeta(t);
    const bossMul = t.char.isBoss ? 1.15 : 1.0;
    return {
      w: pm.fullW * t.lane.scale * bossMul,
      h: pm.fullH * t.lane.scale * bossMul,
    };
  }

  _triggerTurn(t, nextPose) {
    if (t.pose === nextPose) return;
    if (!t.meta.front || !this.assets.sprites[t.char.id]?.front) return;
    t.pendingPose = nextPose;
    t.turnTimer = 0.16;
  }

  // The headgear (or Final Boss whole head) currently on top.
  _getTopBox(t) {
    const pm = this._getPoseMeta(t);
    const pspr = this._getPoseSprites(t);
    if (t.char.hasHeadPop) {
      if (t.layer === 3) return pm.hat;
      if (t.layer === 2 && pm.wig && pspr.wig) return pm.wig;
      if (t.layer === 1 && pm.head && pspr.head) return pm.head;
      return pm.hat;
    }
    if (t.layer === 1 && t.char.hasWig && pm.wig && pspr.wig) return pm.wig;
    return pm.hat;
  }

  _getHatRect(t) {
    const pm = this._getPoseMeta(t);
    const dims = this._getPoseDims(t);
    const box = this._getTopBox(t);
    const isWig = box === pm.wig;
    const isHead = Boolean(t.char.hasHeadPop && box === pm.head);
    // Wigs are smaller than hats, so they get extra padding to stay fair.
    const padX = (this.isTouchDevice ? dims.w * 0.09 : dims.w * 0.05) * (isWig ? 1.25 : 1);
    const padY = (this.isTouchDevice ? dims.h * 0.04 : dims.h * 0.025) * (isWig ? 1.25 : 1);
    const boxRx = t.vx < 0 ? 1 - box.rx - box.rw : box.rx;
    const left = t.x - dims.w * 0.5;
    const top = t.y - dims.h;
    return {
      x: left + boxRx * dims.w - padX,
      y: top + box.ry * dims.h - padY,
      w: box.rw * dims.w + padX * 2,
      h: box.rh * dims.h + padY * 2,
      isWig,
      isHead,
    };
  }

  _getBootyRects(t) {
    const pm = this._getPoseMeta(t);
    const dims = this._getPoseDims(t);
    const left = t.x - dims.w * 0.5;
    const top = t.y - dims.h;
    const padX = this.isTouchDevice ? dims.w * 0.09 : dims.w * 0.045;
    const padY = this.isTouchDevice ? dims.h * 0.03 : dims.h * 0.015;
    const rawBoxes =
      t.pose === "front" ? pm.frontBootyBoxes || [] : [pm.bootyBox || { rx: 0.01, ry: 0.46, rw: 0.42, rh: 0.29 }];
    return rawBoxes.map((bb) => {
      const boxRx = t.vx < 0 ? 1 - bb.rx - bb.rw : bb.rx;
      return {
        x: left + boxRx * dims.w - padX,
        y: top + bb.ry * dims.h - padY,
        w: bb.rw * dims.w + padX * 2,
        h: bb.rh * dims.h + padY * 2,
      };
    });
  }

  _getBootyRect(t) {
    return this._getBootyRects(t)[0] || null;
  }

  _getBodyRect(t) {
    const pm = this._getPoseMeta(t);
    const dims = this._getPoseDims(t);
    const { body } = pm;
    const bodyRx = t.vx < 0 ? 1 - body.rx - body.rw : body.rx;
    const left = t.x - dims.w * 0.5;
    const top = t.y - dims.h;
    return {
      x: left + bodyRx * dims.w + dims.w * 0.06,
      y: top + body.ry * dims.h,
      w: body.rw * dims.w - dims.w * 0.12,
      h: body.rh * dims.h,
    };
  }

  _getEffectiveAimWorld() {
    const ax = clamp(this.normX + this.swayNx, 0, 1) * WORLD_W;
    const ay = clamp(this.normY + this.swayNy, 0, 1) * WORLD_H;
    return { wx: clamp(ax + this.windPx, 0, WORLD_W), wy: ay, scopeWx: ax, scopeWy: ay };
  }

  fireShot() {
    if (this.state !== "playing") return;
    if (this.reloadTimer > 0 || this.ammo <= 0) {
      this.sound.playEmptyClick();
      this.startReload();
      return;
    }

    this.ammo -= 1;
    if (this.ammo === 0) {
      setTimeout(() => {
        if (this.state === "playing" && this.ammo === 0) this.startReload();
      }, 220);
    }

    this.shotsFired += 1;
    this.recoilKick = 1.0;
    this.shakeAmt = 12;
    this.sound.playRifleShot();
    if (navigator.vibrate) navigator.vibrate(22);

    const { wx, wy } = this._getEffectiveAimWorld();
    const beat = this.sound.getBeatState(BEAT_WINDOW_MS);
    const isRhythmMode = this.mode !== "free";

    // Strict on-beat timing gate in Rhythm modes!
    if (isRhythmMode && !beat.inWindow) {
      this.offBeatMisses += 1;
      this.combo = 1;
      this.streak = 0;
      this.sound.playSourMiss("offbeat");
      this.tracers.push({ x0: WORLD_W * 0.78, y0: WORLD_H * 0.94, x1: wx + (Math.random() - 0.5) * 140, y1: wy - 95, life: 0.22 });
      this._spawnSparks(wx, wy, 10, "#ff5544");
      const timingTag = beat.signedErrMs < 0 ? "EARLY! WAIT FOR STOMP" : "LATE! WAIT FOR STOMP";
      this._showCallout(timingTag, true);
      this.historyEmoji.push("🪕");
      this._syncHud();
      return;
    }

    if (isRhythmMode) this.onBeatShots += 1;
    this.tracers.push({ x0: WORLD_W * 0.78, y0: WORLD_H * 0.94, x1: wx, y1: wy, life: 0.24 });

    const sorted = [...this.targets].sort((a, b) => b.lane.depth - a.lane.depth);
    let resolved = false;
    for (const t of sorted) {
      if (t.hatOff) continue;

      const hb = this._getHatRect(t);
      if (wx >= hb.x && wx <= hb.x + hb.w && wy >= hb.y && wy <= hb.y + hb.h) {
        const isBootyCombo = t.bootyPrimed && (!isRhythmMode || beat.beatIndex - t.primedAtBeat <= 2);
        this._handleHatHit(t, wx, wy, hb, isBootyCombo, beat);
        resolved = true;
        break;
      }

      let hitBooty = false;
      if (!t.bootyPrimed) {
        for (const bty of this._getBootyRects(t)) {
          if (wx >= bty.x && wx <= bty.x + bty.w && wy >= bty.y && wy <= bty.y + bty.h) {
            this._handleBootyPrime(t, wx, wy, beat);
            hitBooty = true;
            resolved = true;
            break;
          }
        }
      }
      if (hitBooty) break;

      const bb = this._getBodyRect(t);
      if (wx >= bb.x && wx <= bb.x + bb.w && wy >= bb.y && wy <= bb.y + bb.h) {
        this._handleBodyStrike(t, wx, wy);
        resolved = true;
        break;
      }
    }

    if (!resolved) {
      this.combo = 1;
      this.streak = 0;
      this.sound.playSourMiss("whiff");
      this.historyEmoji.push("💨");
      this._spawnSparks(wx, wy, 10, "#ffaa44");
      this._showCallout("WHIFF!", true);
    }

    this._syncHud();
  }

  _handleBootyPrime(t, wx, wy, beat) {
    this.shotsHit += 1;
    this.bootyPops += 1;
    t.bootyPrimed = true;
    t.primedAtBeat = beat.beatIndex;
    t.bootyJump = 1.0;

    const bonus = 50 * this.combo;
    this.score += bonus;
    this.sound.playBootyPop(Boolean(t.char.isBigBooty));
    this._spawnSparks(wx, wy, 18, "#ffd54a");

    this.bubbles.push({
      x: t.x,
      y: t.y - t.h * 1.04,
      text: "1/2 BOOTY!",
      pts: "1/2 BOOTY!",
      good: true,
      life: 1.25,
    });
    this.historyEmoji.push("🍑");
    this._showCallout("1/2 BOOTY POP! NEXT BEAT → HAT!", false);
    this._registerStreakHit(wx, wy);
  }

  _launchHeadgear(img, box, hb, wx, t, life = 2.3) {
    if (!img || !box) return;
    const s = t.lane.scale;
    const w = (box.w || box.rw * t.meta.fullW) * s;
    const h = (box.h || box.rh * t.meta.fullH) * s;
    this.flyingHats.push({
      img,
      x: hb.x + hb.w * 0.5,
      y: hb.y + hb.h * 0.5,
      w,
      h,
      flip: t.vx < 0,
      vx: (Math.random() - 0.5) * 260 + (wx < hb.x + hb.w * 0.5 ? 240 : -240),
      vy: -(640 + Math.random() * 220),
      rot: 0,
      vrot: (Math.random() < 0.5 ? 1 : -1) * (12 + Math.random() * 6),
      life,
    });
  }

  _handleHatHit(t, wx, wy, hb, isBootyCombo, beat) {
    const pspr = this._getPoseSprites(t);
    const pm = this._getPoseMeta(t);
    this.shotsHit += 1;
    this.hatsKnocked += 1;
    this.bestCombo = Math.max(this.bestCombo, this.combo);

    // ---- Layer 3 (Final Boss): Golden Crown pops off, powdered wig stays on ----
    if (t.layer === 3) {
      const pts = Math.round(t.char.points * 0.55 * (isBootyCombo ? 2 : this.combo));
      if (isBootyCombo) this.bootyHeadCombos += 1;
      this.score += pts;
      this.combo = Math.min(8, this.combo + 1);
      this.bestCombo = Math.max(this.bestCombo, this.combo);

      t.layer = 2;
      t.hatOff = false;
      t.bootyPrimed = false;
      t.primedAtBeat = -99;
      t.panicked = 1.6;
      t.stunTimer = 0.45;
      t.life = Math.max(t.life, t.age + 12);

      this.sound.playHatToWigShout(this.combo);
      this._launchHeadgear(pspr.hat, pm.hat, hb, wx, t);
      this.slowMoTimer = Math.max(this.slowMoTimer, 0.22);
      this._spawnSparks(wx, wy, 24, "#ffd54a");

      const line = "CROWN OFF! NOW THE WIG!";
      this.bubbles.push({ x: t.x, y: t.y - t.h * 1.06, text: line, pts: `+${pts}`, good: true, life: 1.4 });
      this.historyEmoji.push(t.char.emoji);
      this._showCallout(`${line}  +${pts}`, false);
      this._registerStreakHit(wx, wy);
      return;
    }

    // ---- Layer 2: outer hat pops off (leaving wig), OR Boss wig pops off (exposing whole head!) ----
    if (t.layer === 2) {
      const isBossWig = Boolean(t.char.hasHeadPop && pspr.wig);
      const pts = Math.round(t.char.points * (isBossWig ? 0.75 : 0.65) * (isBootyCombo ? 2 : this.combo));
      if (isBootyCombo) this.bootyHeadCombos += 1;
      this.score += pts;
      this.combo = Math.min(8, this.combo + 1);
      this.bestCombo = Math.max(this.bestCombo, this.combo);

      t.layer = 1;
      t.hatOff = false;
      t.bootyPrimed = false;
      t.primedAtBeat = -99;
      t.panicked = 2.0;
      t.stunTimer = 0.45; // brief jolt, then keeps moving worried
      t.life = Math.max(t.life, t.age + (isBossWig ? 12 : 5));

      this.sound.playHatToWigShout(this.combo);
      this._launchHeadgear(isBossWig ? pspr.wig : pspr.hat, isBossWig ? pm.wig : pm.hat, hb, wx, t);
      this.slowMoTimer = Math.max(this.slowMoTimer, 0.20);
      this._spawnSparks(wx, wy, 22, "#ffd54a");

      const line = isBossWig ? "WIG OFF! SHOOT HIS HEAD SMOOVE OFF!!" : "HAT OFF! NOW THE WIG!";
      this.bubbles.push({ x: t.x, y: t.y - t.h * 1.06, text: line, pts: `+${pts}`, good: true, life: 1.4 });
      this.historyEmoji.push(t.char.emoji);
      this._showCallout(`${line}  +${pts}`, false);
      this._registerStreakHit(wx, wy);
      return;
    }

    // ---- Final top layer: single hat, wig after hat, OR Final Boss's entire cartoon bobblehead! ----
    const isHeadFinal = Boolean(t.char.hasHeadPop && t.layer === 1 && pspr.head);
    const isWigFinal = Boolean(!isHeadFinal && t.char.hasWig && t.layer === 1 && pspr.wig);
    let mul = this.combo;
    if (isBootyCombo) {
      mul *= 3;
      this.bootyHeadCombos += 1;
    }
    if (this.mode !== "free" && beat.isPerfect) mul = Math.round(mul * 1.5);

    const pts = t.char.points * mul * (isHeadFinal ? 3 : isWigFinal ? 2 : 1);
    this.score += pts;
    this.combo = Math.min(8, this.combo + (isBootyCombo || isHeadFinal ? 2 : 1));
    this.bestCombo = Math.max(this.bestCombo, this.combo);

    if (isHeadFinal) {
      this.sound.playBossHeadOff();
    } else if (isBootyCombo) {
      this.sound.playBootyComboChorus();
    } else if (isWigFinal) {
      this.sound.playWigDoublePop(this.combo);
    } else {
      this.sound.playSmooveShout(this.combo);
    }

    if (isHeadFinal) {
      this._launchHeadgear(pspr.head, pm.head, hb, wx, t, 2.8);
    } else if (isWigFinal) {
      this._launchHeadgear(pspr.wig || pspr.hat, pspr.wig ? pm.wig : pm.hat, hb, wx, t);
    } else {
      this._launchHeadgear(pspr.hat, pm.hat, hb, wx, t);
    }

    // Exposed: whip front-facing (for non-boss) to flash two bulging panic eyes, then scramble away.
    t.layer = 0;
    t.hatOff = true;
    t.bootyPrimed = false;
    t.panicked = 1;
    t.offAge = 0;
    t.fleeDir = wx < t.x ? 1 : -1;
    t.stunTimer = isHeadFinal ? 2.4 : 2.0;
    t.vx = (t.fleeDir || 1) * Math.abs(t.vx || t.lane.speed) * 1.55;
    if (!isHeadFinal) this._triggerTurn(t, "front");

    this.slowMoTimer = isHeadFinal ? 0.62 : isBootyCombo ? 0.52 : isWigFinal ? 0.45 : 0.36;
    if (isHeadFinal) {
      this._spawnSparks(wx, wy, 36, "#ffd54a");
      this._spawnSparks(wx, wy, 20, "#fff2a8");
    } else {
      this._spawnSparks(wx, wy, isBootyCombo || isWigFinal ? 40 : 24, "#ffd54a");
    }

    let line;
    if (isHeadFinal) line = isBootyCombo ? "BOOTY → HEAD SMOOVE OFF!!" : "HEAD SMOOVE OFF!!";
    else if (isWigFinal) line = isBootyCombo ? "BOOTY → WIG! SMOOVE OFF!!" : "WIG SMOOVE OFF!!";
    else if (isBootyCombo) line = "BOOTY → TOP! SMOOVE OFF!!";
    else line = t.char.linesHit[Math.floor(Math.random() * t.char.linesHit.length)];
    this.bubbles.push({
      x: t.x,
      y: t.y - t.h * 1.06,
      text: line,
      pts: `+${pts}`,
      good: true,
      life: 1.5,
    });
    this.historyEmoji.push(
      isHeadFinal ? `👑🤯` : isBootyCombo ? `🍑${t.char.emoji}` : isWigFinal ? `${t.char.emoji}💇` : t.char.emoji
    );
    this._showCallout(`${line}  +${pts}`, false);
    this._registerStreakHit(wx, wy);
  }

  _handleBodyStrike(t, wx, wy) {
    this.combo = 1;
    this.streak = 0;
    this.strikes += 1;
    t.bootyPrimed = false;
    this.sound.playSourMiss("strike");
    t.dudFlash = 0.5;
    this._spawnSparks(wx, wy, 18, "#383b42");

    const line = t.char.linesDud[Math.floor(Math.random() * t.char.linesDud.length)];
    this.bubbles.push({
      x: t.x,
      y: t.y - t.h * 1.04,
      text: line,
      pts: "STRIKE!",
      good: false,
      life: 1.25,
    });
    this.historyEmoji.push("💥");
    this._showCallout("CHEST STRIKE! HIT BOOTY OR HAT!", true);

    if (this.strikes >= MAX_STRIKES) {
      this._endShift("3 CHEST STRIKES — CLOCKED OUT");
    }
  }

  _showCallout(text, isDud) {
    this.calloutEl.textContent = text;
    this.calloutEl.className = isDud ? "show dud" : "show";
    this.calloutTimer = 1.35;
  }

  _registerStreakHit(wx, wy) {
    this.streak += 1;
    this.bestStreak = Math.max(this.bestStreak, this.streak);
    const reward = getStreakTier(this.streak);
    if (!reward) return;

    this.score += reward.bonus;
    this.casinoBonusTotal += reward.bonus;
    this.scorePopTimer = 0.35;
    if (this.streak === 4) {
      this.ammo = Math.min(MAX_AMMO, this.ammo + 1);
      if (this.ammo >= MAX_AMMO) this.reloadTimer = 0;
    } else if (this.streak >= 5) {
      this.ammo = MAX_AMMO;
      this.reloadTimer = 0;
    }

    this.sound.playCasinoJackpot(this.streak);
    this._spawnCoins(wx, wy, reward.coins, reward.shower);

    this.casinoReelsEl.textContent = reward.reels;
    this.casinoTextEl.textContent = reward.title;
    this.casinoPayoutEl.textContent = `+${reward.bonus.toLocaleString()}${reward.perk ? " · " + reward.perk : ""}`;
    this.casinoMarqueeEl.dataset.tier = String(reward.tier);
    this.casinoMarqueeEl.className = "show";
    this.casinoTimer = reward.tier >= 7 ? 2.15 : 1.65;
    if (this.streak >= 7) this.feverGlow = 1.0;

    this.bubbles.push({
      x: wx + 46,
      y: wy + 18,
      text: `+${reward.bonus}`,
      pts: `+${reward.bonus.toLocaleString()} ${reward.reels.split(" ")[0]}`,
      good: true,
      life: 1.4,
    });
  }

  _spawnCoins(wx, wy, count, showerFromTop = false) {
    const burstCount = showerFromTop ? Math.ceil(count * 0.6) : count;
    const kinds = ["coin", "coin", "coin", "chip", "gem"];
    for (let i = 0; i < burstCount; i++) {
      const ang = -Math.PI * 0.5 + (Math.random() - 0.5) * 1.9;
      const spd = 340 + Math.random() * 440;
      this.coins.push({
        kind: kinds[Math.floor(Math.random() * kinds.length)],
        x: wx + (Math.random() - 0.5) * 32,
        y: wy + (Math.random() - 0.5) * 20,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 120,
        r: 9 + Math.random() * 6,
        spin: Math.random() * Math.PI * 2,
        vspin: (Math.random() < 0.5 ? 1 : -1) * (10 + Math.random() * 10),
        rot: (Math.random() - 0.5) * 0.6,
        life: 1.3 + Math.random() * 0.7,
        maxLife: 2.0,
      });
    }
    if (showerFromTop) {
      const { camX, camY, viewW } = this._getCameraRect();
      const showerCount = count - burstCount;
      for (let i = 0; i < showerCount; i++) {
        this.coins.push({
          kind: i % 4 === 0 ? "gem" : i % 3 === 0 ? "chip" : "coin",
          x: camX + Math.random() * viewW,
          y: camY - 20 + Math.random() * 60,
          vx: (Math.random() - 0.5) * 90,
          vy: 140 + Math.random() * 180,
          r: 10 + Math.random() * 6,
          spin: Math.random() * Math.PI * 2,
          vspin: (Math.random() < 0.5 ? 1 : -1) * (12 + Math.random() * 8),
          rot: (Math.random() - 0.5) * 0.5,
          life: 1.5 + Math.random() * 0.6,
          maxLife: 2.1,
        });
      }
    }
  }

  _spawnSparks(x, y, count, color) {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 80 + Math.random() * 440;
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 90,
        r: 2 + Math.random() * 4.5,
        color,
        life: 0.45 + Math.random() * 0.45,
        maxLife: 0.9,
      });
    }
  }

  _endShift(reason, isVictory = false) {
    this.state = "gameover";
    this.displayScore = this.score;
    this.casinoTimer = 0;
    this.casinoMarqueeEl.className = "";
    this._syncHud();
    const won = isVictory || this.hatsKnocked >= 8;
    if (won) {
      this.sound.playVictoryFinale(); // stops the bed itself, then eases the full song in
    } else {
      this.sound.stopMusic();
      this.sound.playItsOver();
    }
    this._setBreath(false);

    let prevBest = 0;
    try {
      prevBest = Number(localStorage.getItem(STORAGE_BEST_KEY) || "0");
      if (this.score > prevBest) {
        localStorage.setItem(STORAGE_BEST_KEY, String(this.score));
        prevBest = this.score;
      }
    } catch {
      prevBest = this.score;
    }

    const rank = getRank(this.hatsKnocked, this.bootyHeadCombos);
    const totalTiming = this.onBeatShots + this.offBeatMisses;
    const beatAcc = totalTiming > 0 ? Math.round((this.onBeatShots / totalTiming) * 100) : 100;
    const aimAcc = this.shotsFired > 0 ? Math.round((this.shotsHit / this.shotsFired) * 100) : 0;

    document.getElementById("reportKicker").textContent = reason;
    document.getElementById("reportTitle").textContent = won ? "KNOCKED 'EM SMOOVE OFF!" : "IT'S OVER...";
    document.getElementById("repScore").textContent = this.score.toLocaleString();
    document.getElementById("repHats").textContent = String(this.hatsKnocked);
    document.getElementById("repCombos").textContent = String(this.bootyHeadCombos);
    document.getElementById("repBeatAcc").textContent = `${beatAcc}%`;
    document.getElementById("repStreak").textContent = String(this.bestStreak);
    document.getElementById("repRank").textContent = rank;
    document.getElementById("repBestLine").textContent =
      `PERSONAL BEST: ${prevBest.toLocaleString()}  ·  AIM: ${aimAcc}%  ·  CASINO: +${this.casinoBonusTotal.toLocaleString()}`;

    const bar = this.historyEmoji.slice(0, 14).join(" ") || "💨";
    document.getElementById("sharePreview").textContent =
      `SMOOVE OFF: RHYTHM SNIPER (${Math.round(this.sound.currentBpm)} BPM)\n${bar}\nSCORE: ${this.score.toLocaleString()} | ${this.hatsKnocked} HATS | STREAK ${this.bestStreak} (+${this.casinoBonusTotal.toLocaleString()}) | ON-BEAT: ${beatAcc}%`;

    if (!this.reportDialog.open) this.reportDialog.showModal();
    window.S3T_ATTRIBUTION?.track("meaningful_moment", {
      mode: this.mode, milestone: isVictory ? "shift:complete" : "shift:ended", weight: "major",
    });
  }

  _syncHud() {
    this.hudScore.textContent = Math.round(this.displayScore).toLocaleString();
    this.hudScore.classList.toggle("pop", this.scorePopTimer > 0);
    this.hudCombo.textContent = `x${this.combo}`;
    const tier = this.streak >= 7 ? 7 : this.streak >= 3 ? this.streak : 0;
    this.hudStreakChip.dataset.tier = String(tier);
    this.hudStreak.textContent = this.streak >= 7 ? `${this.streak} 🎰` : this.streak >= 3 ? `${this.streak} 🔥` : String(this.streak);
    const w = this._getCurrentWave();
    this.hudWave.textContent = this.mode === "free" ? `FREE · W${w.wave}` : `W${w.wave} · ${Math.ceil(this.waveTimeLeft)}s`;
    this.hudStrikes.textContent = `${this.strikes} / ${MAX_STRIKES}`;

    const shells = this.ammoRack.querySelectorAll(".shell");
    shells.forEach((el, i) => el.classList.toggle("on", i < this.ammo));
  }

  _frame(ts) {
    const rawDt = Math.min(0.05, Math.max(0.001, (ts - this._lastTs) / 1000));
    this._lastTs = ts;

    this._update(rawDt);
    this._render(ts / 1000);
    requestAnimationFrame((t) => this._frame(t));
  }

  _update(rawDt) {
    for (const e of this.embers) {
      e.y += e.vy * rawDt;
      e.x += e.vx * rawDt;
      if (e.y < -20) Object.assign(e, this._newEmber(false));
    }

    if (this.calloutTimer > 0) {
      this.calloutTimer -= rawDt;
      if (this.calloutTimer <= 0) this.calloutEl.className = "";
    }
    if (this.casinoTimer > 0) {
      this.casinoTimer -= rawDt;
      if (this.casinoTimer <= 0) {
        this.casinoMarqueeEl.className = "";
        this.casinoMarqueeEl.dataset.tier = "0";
      }
    }
    if (this.scorePopTimer > 0) this.scorePopTimer = Math.max(0, this.scorePopTimer - rawDt);
    if (this.feverGlow > 0) this.feverGlow = Math.max(0, this.feverGlow - rawDt * 0.45);
    if (this.displayScore < this.score) {
      const diff = this.score - this.displayScore;
      this.displayScore = diff < 2 ? this.score : this.displayScore + Math.ceil(diff * Math.min(1, rawDt * 12));
    } else if (this.displayScore > this.score) {
      this.displayScore = this.score;
    }

    if (this.state !== "playing") return;

    const timeScale = this.slowMoTimer > 0 ? 0.24 : this.holdingBreath ? 0.6 : 1.0;
    const dt = rawDt * timeScale;

    if (this.slowMoTimer > 0) this.slowMoTimer = Math.max(0, this.slowMoTimer - rawDt);
    this.recoilKick = Math.max(0, this.recoilKick - rawDt * 4.5);
    this.shakeAmt = Math.max(0, this.shakeAmt - rawDt * 42);

    if (this.reloadTimer > 0) {
      this.reloadTimer -= rawDt;
      if (this.reloadTimer <= 0) {
        this.reloadTimer = 0;
        this.ammo = MAX_AMMO;
      }
    }

    if (this.holdingBreath) {
      this.breathStamina = Math.max(0, this.breathStamina - rawDt * 0.42);
      if (this.breathStamina <= 0) this._setBreath(false);
    } else {
      this.breathStamina = Math.min(1, this.breathStamina + rawDt * 0.26);
    }
    this.swayTime += rawDt * (this.holdingBreath ? 0.55 : 1.9);
    const swayAmp = this.holdingBreath ? 0.0015 : 0.0075;
    this.swayNx = Math.sin(this.swayTime * 1.3) * swayAmp;
    this.swayNy = Math.sin(this.swayTime * 2.1) * swayAmp * 0.75;

    this.waveTimeLeft -= rawDt;
    const wave = this._getCurrentWave();
    this.windPx = wave.wind;
    if (this.waveTimeLeft <= 0) {
      if (this.mode === "rhythm" && this.waveIdx >= WAVES.length - 1) {
        this._endShift("5-WAVE RHYTHM SHIFT COMPLETE!", true);
        return;
      }
      this.waveIdx += 1;
      const nw = this._getCurrentWave();
      if (nw.wave <= WAVES.length) {
        window.S3T_ATTRIBUTION?.track("meaningful_moment", {
          mode: this.mode, milestone: `wave${nw.wave}:arrive`, weight: "minor",
        });
      }
      this.waveTimeLeft = nw.duration;
      this.windPx = nw.wind;
      if (this.mode !== "free") {
        const nextTier = Math.min(4, this.waveIdx);
        if (nextTier > this.speedTier) {
          this.speedTier = nextTier;
          const res = this.sound.setSpeedTier(nextTier);
          this._showCallout(`LEVEL ${nw.wave}: ${nw.name} · ${Math.round(res.bpm)} BPM!`, false);
        } else {
          this._showCallout(`LEVEL ${nw.wave}: ${nw.name}!`, false);
        }
      } else {
        this._showCallout(`LEVEL ${nw.wave}: ${nw.name}!`, false);
      }
      if (nw.wave >= 5 && (nw.wave === 5 || (nw.wave - 5) % 3 === 0) && this.enabledRoster.has("boss")) {
        const bossAlive = this.targets.some((t) => t.char.isBoss && !t.hatOff);
        if (!bossAlive) this._spawnTarget("trestle", "boss");
      }
    }

    const liveCount = this.targets.filter((t) => !t.hatOff).length;
    this.spawnTimer -= dt;
    if (liveCount < wave.maxActive && this.spawnTimer <= 0) {
      this._spawnTarget();
      this.spawnTimer = wave.spawnGap;
    }

    const beat = this.sound.getBeatState(BEAT_WINDOW_MS);

    for (let i = this.targets.length - 1; i >= 0; i--) {
      const t = this.targets[i];
      t.age += dt;
      t.phase += dt * 5.0;
      if (t.dudFlash > 0) t.dudFlash = Math.max(0, t.dudFlash - dt);
      if (t.bootyJump > 0) t.bootyJump = Math.max(0, t.bootyJump - rawDt * 4.8);

      if (t.turnTimer > 0) {
        const prev = t.turnTimer;
        t.turnTimer = Math.max(0, t.turnTimer - rawDt);
        if (prev > 0.08 && t.turnTimer <= 0.08 && t.pendingPose) {
          t.pose = t.pendingPose;
          t.pendingPose = null;
          const d = this._getPoseDims(t);
          t.w = d.w;
          t.h = d.h;
        }
      }

      if (t.bootyPrimed && !t.hatOff && this.mode !== "free" && beat.beatIndex - t.primedAtBeat > 2) {
        t.bootyPrimed = false; // Combo window passed!
      }

      if (t.panicked > 0 && !t.hatOff) t.panicked = Math.max(0, t.panicked - rawDt * 0.5);

      if (t.hatOff) {
        // 0.48s frozen shock reaction in the scope, then scramble away until stun expires.
        t.stunTimer -= rawDt;
        t.offAge += rawDt;
        if (t.offAge > 0.48) {
          t.x += t.vx * dt;
          t.phase += dt * 9.0;
        }
        if (t.stunTimer <= 0 || t.x < -300 || t.x > WORLD_W + 300) this.targets.splice(i, 1);
        continue;
      }

      if (t.stunTimer > 0) {
        // Brief jolt after losing the outer hat: hold position, then keep walking (a bit faster, worried).
        t.stunTimer = Math.max(0, t.stunTimer - rawDt);
        if (t.age > t.life) this.targets.splice(i, 1);
        continue;
      }

      if (t.turnTimer <= 0 && !t.bootyPrimed && t.panicked <= 0 && t.meta.front) {
        const b4 = ((beat.beatIndex + t.turnPhase) % 4 + 4) % 4;
        const desired = t.char.id === "booty" ? (b4 === 0 ? "front" : "side") : b4 < 2 ? "front" : "side";
        if (desired !== t.pose) {
          let holdPose = false;
          if (this.state === "playing") {
            const aim = this._getEffectiveAimWorld();
            const hb = this._getHatRect(t);
            const rects = [...this._getBootyRects(t), hb];
            for (const r of rects) {
              if (Math.hypot(aim.wx - (r.x + r.w * 0.5), aim.wy - (r.y + r.h * 0.5)) < 180) {
                holdPose = true;
                break;
              }
            }
          }
          if (!holdPose) this._triggerTurn(t, desired);
        }
      }

      t.x += t.vx * dt * (t.panicked > 0 ? 1.25 : 1);
      if (t.x < t.lane.xMin) {
        t.x = t.lane.xMin;
        t.vx = Math.abs(t.vx);
      } else if (t.x > t.lane.xMax) {
        t.x = t.lane.xMax;
        t.vx = -Math.abs(t.vx);
      }
      if (t.age > t.life) this.targets.splice(i, 1);
    }

    for (let i = this.flyingHats.length - 1; i >= 0; i--) {
      const h = this.flyingHats[i];
      h.x += h.vx * dt;
      h.y += h.vy * dt;
      h.vy += 1280 * dt;
      h.rot += h.vrot * dt;
      h.life -= rawDt;
      if (h.life <= 0) this.flyingHats.splice(i, 1);
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 650 * dt;
      p.life -= rawDt;
      if (p.life <= 0) this.particles.splice(i, 1);
    }

    for (let i = this.coins.length - 1; i >= 0; i--) {
      const c = this.coins[i];
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.vy += 980 * dt;
      c.spin += c.vspin * rawDt;
      c.life -= rawDt;
      if (c.life <= 0) this.coins.splice(i, 1);
    }

    for (let i = this.tracers.length - 1; i >= 0; i--) {
      this.tracers[i].life -= rawDt;
      if (this.tracers[i].life <= 0) this.tracers.splice(i, 1);
    }

    for (let i = this.bubbles.length - 1; i >= 0; i--) {
      this.bubbles[i].y -= 28 * dt;
      this.bubbles[i].life -= rawDt;
      if (this.bubbles[i].life <= 0) this.bubbles.splice(i, 1);
    }

    // Update live HUD beat chip + mobile Fire button color
    const primedAny = this.targets.some((t) => t.bootyPrimed && !t.hatOff);
    this.hudBeatChip.classList.toggle("in-beat", beat.inWindow);
    this.btnFireMob.classList.toggle("beat-ready", beat.inWindow && this.mode !== "free");
    this.hudBeat.textContent = primedAny
      ? "2 · HIT HAT!"
      : beat.inWindow && this.mode !== "free"
      ? "STOMP!"
      : `${Math.round(beat.bpm)} BPM`;

    this._syncHud();
  }

  /**
   * Cartoon shock face drawn in the target's own (already translated / flipped / rotated) space,
   * so unflipped sprite-normalised coordinates always land on the face whichever way he walks.
   */
  _drawPanicFace(wc, t, timeSec) {
    const pm = this._getPoseMeta(t);
    const dims = this._getPoseDims(t);
    const fa = pm.faceAnchor || {
      rx: 0.34, ry: 0.2, rw: 0.34, rh: 0.14, eyeLx: 0.43, eyeRx: 0.57, eyeY: 0.25, mouthX: 0.5, mouthY: 0.31, scale: 1,
    };
    const full = t.hatOff; // fully bald panic vs. mildly startled (hat gone, wig still on)
    const u = t.lane.scale * (fa.scale || 1);
    const jit = full ? 1 : 0.45;
    const jitX = Math.sin(timeSec * 48) * 1.8 * jit;
    const jitY = Math.cos(timeSec * 53) * 1.8 * jit;
    const px = (n) => -dims.w * 0.5 + n * dims.w + jitX;
    const py = (n) => -dims.h + n * dims.h + jitY;

    const eyeY = py(fa.eyeY);
    // Profile sprites (Big Earl) get one large bulging front eye centered cleanly on his eye.
    const eyes = fa.profile ? [[px((fa.eyeLx + fa.eyeRx) * 0.5), 1.15]] : [[px(fa.eyeLx), 1], [px(fa.eyeRx), 1]];
    const erx = (full ? 10.5 : 8.5) * u;
    const ery = (full ? 13 : 10) * u;
    const pupilR = (full ? 2.4 : 3.2) * u;

    wc.save();
    wc.lineJoin = "round";
    for (const [ex, mul] of eyes) {
      wc.beginPath();
      wc.ellipse(ex, eyeY, erx * mul, ery * mul, 0, 0, Math.PI * 2);
      wc.fillStyle = "#fbfbf4";
      wc.fill();
      wc.lineWidth = Math.max(1.4, 2.4 * u);
      wc.strokeStyle = "#140d08";
      wc.stroke();
      // tiny jittering pinprick pupils
      const pj = full ? 2.0 * u : 1.1 * u;
      wc.beginPath();
      wc.arc(ex + Math.sin(timeSec * 37) * pj, eyeY + Math.cos(timeSec * 41) * pj, pupilR * mul, 0, Math.PI * 2);
      wc.fillStyle = "#0c0705";
      wc.fill();
    }

    // Mouth: tall gaping "O" when exposed, small surprised "o" in the wig mid-state / booty pop.
    const mx = px(fa.mouthX);
    const my = py(fa.mouthY);
    const mrx = (full ? 8.5 : 4.8) * u;
    const mry = (full ? 12 + Math.sin(timeSec * 22) * 1.5 : 5.5) * u;
    wc.beginPath();
    wc.ellipse(mx, my, mrx, mry, 0, 0, Math.PI * 2);
    wc.fillStyle = "#1a0909";
    wc.fill();
    wc.lineWidth = Math.max(1.2, 2.4 * u);
    wc.strokeStyle = "#e05555";
    wc.stroke();
    if (full) {
      wc.beginPath();
      wc.ellipse(mx, my + mry * 0.5, mrx * 0.62, mry * 0.32, 0, 0, Math.PI * 2);
      wc.fillStyle = "#e05555";
      wc.fill();
    }

    // Sweat droplets popping off the temples.
    const drops = full ? 3 : 1;
    const templeY = py(fa.ry + fa.rh * 0.25);
    for (let i = 0; i < drops; i++) {
      const life = (timeSec * 1.7 + i * 0.37) % 1;
      const side = i % 2 === 0 ? 1 : -1;
      const baseX = side > 0 ? px(fa.rx + fa.rw) : px(fa.rx);
      const dx = baseX + side * (4 + life * 16) * u;
      const dy = templeY - Math.sin(life * Math.PI) * 18 * u + life * 10 * u - i * 6 * u;
      const r = (4.2 - i * 0.6) * u * 1.3;
      wc.globalAlpha = 1 - life * 0.7;
      wc.beginPath();
      wc.moveTo(dx, dy - r * 2.1);
      wc.quadraticCurveTo(dx + r * 1.1, dy - r * 0.2, dx, dy + r);
      wc.quadraticCurveTo(dx - r * 1.1, dy - r * 0.2, dx, dy - r * 2.1);
      wc.fillStyle = "#8fe9ff";
      wc.fill();
      wc.lineWidth = Math.max(0.8, 1.2 * u);
      wc.strokeStyle = "#ffffff";
      wc.stroke();
    }
    wc.restore();
  }

  _drawHeadlessSpring(wc, t, timeSec) {
    // Looney-Tunes brass coil spring & dizzy stars popping out of The Coal King's empty collar.
    const pm = this._getPoseMeta(t);
    const dims = this._getPoseDims(t);
    const u = t.lane.scale;
    const headBox = pm.head;
    const neckX = t.pose === "front" ? 0 : -dims.w * 0.5 + 0.54 * dims.w;
    const neckY = headBox
      ? -dims.h + (headBox.ry + headBox.rh) * dims.h - 4 * u
      : -dims.h + 0.47 * dims.h;
    const boing = Math.sin(timeSec * 22) * Math.exp(-t.offAge * 0.65);
    const springH = (56 + boing * 18) * u;
    const tipX = neckX + Math.sin(timeSec * 16) * 10 * u * Math.max(0.35, 1 - t.offAge * 0.35);
    const tipY = neckY - springH;

    wc.save();
    wc.lineCap = "round";
    wc.lineJoin = "round";
    wc.strokeStyle = "#f2c463";
    wc.lineWidth = Math.max(2.5, 5.0 * u);
    wc.beginPath();
    wc.moveTo(neckX, neckY);
    const coils = 5;
    for (let i = 1; i <= coils; i++) {
      const f = i / coils;
      const sx = neckX + (tipX - neckX) * f + (i % 2 === 0 ? 1 : -1) * 14 * u;
      const sy = neckY - springH * f;
      wc.lineTo(sx, sy);
    }
    wc.lineTo(tipX, tipY);
    wc.stroke();

    wc.fillStyle = "#ffd84d";
    wc.strokeStyle = "#140d08";
    wc.lineWidth = Math.max(1.5, 2.5 * u);
    wc.beginPath();
    wc.arc(tipX, tipY, 8 * u, 0, Math.PI * 2);
    wc.fill();
    wc.stroke();

    for (let s = 0; s < 4; s++) {
      const ang = timeSec * 5.2 + (s * Math.PI) / 2;
      const sx = tipX + Math.cos(ang) * 26 * u;
      const sy = tipY - 8 * u + Math.sin(ang) * 9 * u;
      wc.fillStyle = s % 2 === 0 ? "#ffe074" : "#9effb8";
      wc.beginPath();
      wc.arc(sx, sy, 4.2 * u, 0, Math.PI * 2);
      wc.fill();
    }
    wc.restore();
  }

  _drawBootyHint(wc, t, bty, beat, timeSec, hovering) {
    const cx = bty.x + bty.w * 0.5;
    const cy = bty.y + bty.h * 0.5;
    const r = Math.min(bty.w, bty.h) * 0.5 * (0.92 + beat.pulse * 0.1);
    const alpha = (hovering ? 0.75 : 0.5) + beat.pulse * 0.25;
    wc.save();
    wc.globalAlpha = clamp(alpha, 0, 1);
    wc.setLineDash([10, 8]);
    wc.lineDashOffset = -timeSec * 30;
    wc.lineWidth = 3.5;
    wc.strokeStyle = beat.inWindow && this.mode !== "free" ? "#7df79f" : "#ffd166";
    wc.beginPath();
    wc.arc(cx, cy, r, 0, Math.PI * 2);
    wc.stroke();
    wc.setLineDash([]);
    wc.font = "900 22px 'Segoe UI', sans-serif";
    wc.textAlign = "center";
    wc.lineWidth = 5;
    wc.strokeStyle = "#080b10";
    const ty = cy - r - 8 - Math.sin(timeSec * 4) * 3;
    wc.strokeText("1 · BOOTY!", cx, ty);
    wc.fillStyle = "#ffd166";
    wc.fillText("1 · BOOTY!", cx, ty);
    wc.restore();
  }

  _drawWorldScene(timeSec, beat) {
    const wc = this.wctx;
    wc.drawImage(this.assets.panorama, 0, 0, WORLD_W, WORLD_H);

    // Lantern amber glow pulses cleanly to the beat stomp!
    const pulseAlpha = 0.06 + (this.state === "playing" ? beat.pulse * 0.07 : 0.04 * Math.sin(timeSec * 5));
    wc.fillStyle = `rgba(255, 165, 50, ${pulseAlpha})`;
    wc.fillRect(0, 0, WORLD_W, WORLD_H);

    const playing = this.state === "playing" || this.state === "paused";
    const aim = playing ? this._getEffectiveAimWorld() : null;

    const sorted = [...this.targets].sort((a, b) => a.lane.depth - b.lane.depth);
    for (const t of sorted) {
      // Beat-synced stomp: every character lands on the live hardware beat. Exposed targets scramble frantically.
      const stompBounce = t.hatOff
        ? Math.abs(Math.sin(t.phase * 1.6)) * t.lane.bob * 2.6
        : Math.abs(Math.sin(beat.phase * Math.PI)) * (t.lane.bob * 2.2);
      const danceTilt = t.hatOff ? -0.14 : (beat.barBeat % 2 === 0 ? 1 : -1) * Math.sin(beat.phase * Math.PI) * 0.065;
      // Protruding rear hip shake hits on beats 2 & 4 (strong on side profile; cheeky bounce on front Earl/Boss).
      const shakeWeight =
        t.pose === "side"
          ? t.char.id === "booty" || t.char.isBoss
            ? 1.0
            : 0.65
          : t.char.id === "booty" || t.char.isBoss
          ? 0.42
          : 0;
      const hipShake = !t.hatOff && beat.barBeat % 2 === 0 ? ((1 - beat.phase) ** 2) * shakeWeight : 0;
      const popHop = Math.sin(t.bootyJump * Math.PI) * 26;
      const drawY = t.y - stompBounce - popHop;
      const pm = this._getPoseMeta(t);
      const pspr = this._getPoseSprites(t);
      const dims = this._getPoseDims(t);
      const tw = dims.w;
      const th = dims.h;

      wc.save();
      if (t.lane.hasCart) {
        const cw = tw * 1.1;
        const ch = 64;
        const cy = t.y - ch * 0.45;
        wc.fillStyle = "#2b1d14";
        wc.strokeStyle = "#8a6234";
        wc.lineWidth = 4;
        wc.fillRect(t.x - cw * 0.5, cy, cw, ch);
        wc.strokeRect(t.x - cw * 0.5, cy, cw, ch);
        wc.fillStyle = "#181a20";
        wc.beginPath();
        wc.arc(t.x - cw * 0.3, cy + ch + 4, 12, 0, Math.PI * 2);
        wc.arc(t.x + cw * 0.3, cy + ch + 4, 12, 0, Math.PI * 2);
        wc.fill();
      }

      wc.fillStyle = "rgba(0,0,0,0.46)";
      wc.beginPath();
      wc.ellipse(t.x, t.y + 4, tw * 0.36, 12, 0, 0, Math.PI * 2);
      wc.fill();

      wc.translate(t.x, drawY);
      if (t.vx < 0) wc.scale(-1, 1);
      if (t.turnTimer > 0) {
        const spin = Math.max(0.08, Math.abs(t.turnTimer / 0.16 - 0.5) * 2);
        wc.scale(spin, 1);
      }
      wc.rotate(danceTilt * (t.char.id === "booty" || t.char.isBoss ? 1.7 : 1.15));
      if (hipShake > 0) {
        // Jiggle + squash anchored at the feet so the protruding rear shakes cleanly on the backbeat.
        wc.translate(Math.sin(timeSec * 38) * hipShake * tw * 0.032, 0);
        wc.scale(1 + hipShake * 0.06, 1 - hipShake * 0.045);
      }

      const drawBox = (img, box) => {
        if (img && box) wc.drawImage(img, -tw * 0.5 + box.rx * tw, -th + box.ry * th, box.rw * tw, box.rh * th);
      };
      if (t.char.hasHeadPop) {
        drawBox(pspr.body, pm.body);
        if (t.layer >= 3 && !t.hatOff) {
          wc.drawImage(pspr.full, -tw * 0.5, -th, tw, th);
        } else if (t.layer === 2) {
          drawBox(pspr.head, pm.head);
          drawBox(pspr.wig, pm.wig);
        } else if (t.layer === 1) {
          drawBox(pspr.head, pm.head);
        } else {
          this._drawHeadlessSpring(wc, t, timeSec);
        }
      } else if (t.hatOff || t.layer === 0) {
        drawBox(pspr.body, pm.body);
      } else if (t.layer === 1 && t.char.hasWig && pspr.wig && pm.wig) {
        // Hat already gone: body + wig were cut with complementary alpha, so they composite seamlessly.
        drawBox(pspr.body, pm.body);
        drawBox(pspr.wig, pm.wig);
      } else {
        wc.drawImage(pspr.full, -tw * 0.5, -th, tw, th);
      }
      if (t.dudFlash > 0 && !t.hatOff) {
        wc.fillStyle = `rgba(40,40,45,${t.dudFlash})`;
        wc.beginPath();
        wc.arc(0, -th * 0.5, tw * 0.45, 0, Math.PI * 2);
        wc.fill();
      }
      const showPanic = t.char.hasHeadPop
        ? !t.hatOff && (t.layer === 1 || t.bootyJump > 0.15)
        : t.hatOff || (t.char.hasWig && t.layer === 1) || t.bootyJump > 0.15;
      if (showPanic) this._drawPanicFace(wc, t, timeSec);
      wc.restore();

      // "1 · BOOTY!" hint: show whenever presenting side booty (or hovering/nearby on mega-wide front cheeks).
      if (!t.bootyPrimed && !t.hatOff && t.turnTimer <= 0) {
        for (const bty of this._getBootyRects(t)) {
          const hovering = aim && aim.wx >= bty.x && aim.wx <= bty.x + bty.w && aim.wy >= bty.y && aim.wy <= bty.y + bty.h;
          const nearScope =
            aim && Math.hypot(aim.wx - (bty.x + bty.w * 0.5), aim.wy - (bty.y + bty.h * 0.5)) < (t.pose === "side" ? 260 : 220);
          if (t.pose === "side" || hovering || nearScope) this._drawBootyHint(wc, t, bty, beat, timeSec, hovering);
        }
      }

      // Exposed Boss Head finisher halo when only his giant bobblehead remains.
      if (t.char.hasHeadPop && t.layer === 1 && !t.hatOff && !t.bootyPrimed) {
        const hb = this._getHatRect(t);
        const hcx = hb.x + hb.w * 0.5;
        const hcy = hb.y + hb.h * 0.5 - popHop;
        const ringR = Math.max(hb.w, hb.h) * (0.64 + beat.pulse * 0.16);
        wc.save();
        wc.strokeStyle = beat.inWindow ? "#7df79f" : "#ff6b57";
        wc.lineWidth = 4.5;
        wc.beginPath();
        wc.arc(hcx, hcy, ringR, 0, Math.PI * 2);
        wc.stroke();
        wc.font = "900 22px 'Segoe UI', sans-serif";
        wc.textAlign = "center";
        wc.lineWidth = 5;
        wc.strokeStyle = "#080b10";
        wc.strokeText("SHOOT HEAD!", hcx, hcy - ringR - 10);
        wc.fillStyle = "#ffe074";
        wc.fillText("SHOOT HEAD!", hcx, hcy - ringR - 10);
        wc.restore();
      }

      // Visual "2 · HIT HAT!" pulsing halo over Booty-primed target's headgear
      if (t.bootyPrimed && !t.hatOff) {
        const hb = this._getHatRect(t);
        const hcx = hb.x + hb.w * 0.5;
        const hcy = hb.y + hb.h * 0.5 - popHop;
        const ringR = Math.max(hb.w, hb.h) * (0.62 + beat.pulse * 0.18);
        wc.save();
        wc.strokeStyle = beat.inWindow ? "#7df79f" : "#ffd166";
        wc.lineWidth = 5;
        wc.beginPath();
        wc.arc(hcx, hcy, ringR, 0, Math.PI * 2);
        wc.stroke();

        wc.font = "900 24px 'Segoe UI', sans-serif";
        wc.textAlign = "center";
        wc.lineWidth = 5;
        wc.strokeStyle = "#080b10";
        wc.strokeText("2 · HIT HAT! 3x", hcx, hcy - ringR - 10);
        wc.fillStyle = beat.inWindow ? "#9effb8" : "#ffd166";
        wc.fillText("2 · HIT HAT! 3x", hcx, hcy - ringR - 10);
        wc.restore();
      }
    }

    for (const h of this.flyingHats) {
      wc.save();
      wc.translate(h.x, h.y);
      wc.rotate(h.rot);
      if (h.flip) wc.scale(-1, 1);
      wc.drawImage(h.img, -h.w * 0.5, -h.h * 0.5, h.w, h.h);
      wc.restore();
    }

    for (const tr of this.tracers) {
      const a = clamp(tr.life / 0.24, 0, 1);
      wc.strokeStyle = `rgba(255, 224, 120, ${a * 0.9})`;
      wc.lineWidth = 4;
      wc.beginPath();
      wc.moveTo(tr.x0, tr.y0);
      wc.lineTo(tr.x1, tr.y1);
      wc.stroke();
    }

    for (const p of this.particles) {
      wc.globalAlpha = clamp(p.life / p.maxLife, 0, 1);
      wc.fillStyle = p.color;
      wc.beginPath();
      wc.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      wc.fill();
    }
    this._drawCoins(wc);
    for (const e of this.embers) {
      wc.globalAlpha = e.alpha;
      wc.fillStyle = "#ff9d3b";
      wc.beginPath();
      wc.arc(e.x, e.y, e.r, 0, Math.PI * 2);
      wc.fill();
    }
    wc.globalAlpha = 1;

    for (const b of this.bubbles) {
      wc.save();
      wc.font = "900 18px Oswald, Impact, sans-serif";
      wc.textAlign = "center";
      wc.lineWidth = 4;
      wc.strokeStyle = "#090b10";
      const label = b.pts || b.text;
      wc.strokeText(label, b.x, b.y);
      wc.fillStyle = b.good ? "#ffe074" : "#ff867c";
      wc.fillText(label, b.x, b.y);
      wc.restore();
    }
  }

  _render(timeSec) {
    const beat = this.sound.getBeatState(BEAT_WINDOW_MS);
    this._drawWorldScene(timeSec, beat);

    const ctx = this.ctx;
    ctx.save();
    ctx.scale(this.dpr, this.dpr);

    const { camX, camY, viewW, viewH } = this._getCameraRect();
    const shX = (Math.random() - 0.5) * this.shakeAmt;
    const shY = (Math.random() - 0.5) * this.shakeAmt;
    const srcX = clamp(camX + shX, 0, Math.max(0, WORLD_W - viewW));
    const srcY = clamp(camY + shY, 0, Math.max(0, WORLD_H - viewH));

    ctx.drawImage(this.worldCanvas, srcX, srcY, viewW, viewH, 0, 0, this.cw, this.ch);

    if (this.assets.rifle) {
      const rf = this.assets.rifle;
      const rw = clamp(this.cw * 0.42, 210, 520);
      const rh = rw * (rf.height / rf.width);
      const breathOffset = Math.sin(this.swayTime) * 4;
      const kickOffset = this.recoilKick * 34;
      ctx.save();
      ctx.translate(this.cw - rw * 0.86 + kickOffset, this.ch - rh * 0.84 + breathOffset + kickOffset * 0.4);
      ctx.rotate(this.recoilKick * 0.08);
      ctx.drawImage(rf, 0, 0, rw, rh);
      ctx.restore();
    }

    if (this.state === "playing" || this.state === "paused") {
      const { wx, scopeWx, scopeWy } = this._getEffectiveAimWorld();
      const crossSx = ((scopeWx - camX) / viewW) * this.cw;
      const crossSy = ((scopeWy - camY) / viewH) * this.ch;
      const baseR = clamp(Math.min(this.cw, this.ch) * (this.isTouchDevice ? 0.34 : 0.24), 108, 220);
      const scopeR = baseR + (this.mode !== "free" ? beat.pulse * 8 : 0);

      const zoomScaleX = (this.cw / viewW) * this.zoomLevel;
      const zoomScaleY = (this.ch / viewH) * this.zoomLevel;

      ctx.save();
      ctx.beginPath();
      ctx.arc(crossSx, crossSy, scopeR, 0, Math.PI * 2);
      ctx.clip();

      ctx.fillStyle = "#06080d";
      ctx.fillRect(crossSx - scopeR, crossSy - scopeR, scopeR * 2, scopeR * 2);

      ctx.save();
      ctx.translate(crossSx, crossSy);
      ctx.scale(zoomScaleX, zoomScaleY);
      ctx.drawImage(this.worldCanvas, -scopeWx, -scopeWy);
      ctx.restore();

      const lensGrad = ctx.createRadialGradient(crossSx, crossSy, scopeR * 0.55, crossSx, crossSy, scopeR);
      lensGrad.addColorStop(0, "rgba(0,0,0,0)");
      lensGrad.addColorStop(1, beat.inWindow && this.mode !== "free" ? "rgba(25, 110, 60, 0.32)" : "rgba(0,0,0,0.62)");
      ctx.fillStyle = lensGrad;
      ctx.fillRect(crossSx - scopeR, crossSy - scopeR, scopeR * 2, scopeR * 2);

      // Pulsing scope crosshairs!
      ctx.strokeStyle = beat.inWindow && this.mode !== "free" ? "rgba(155, 255, 185, 0.92)" : "rgba(255, 255, 255, 0.82)";
      ctx.lineWidth = 1.6 + (this.mode !== "free" ? beat.pulse * 2.2 : 0);
      ctx.beginPath();
      ctx.moveTo(crossSx - scopeR, crossSy);
      ctx.lineTo(crossSx + scopeR, crossSy);
      ctx.moveTo(crossSx, crossSy - scopeR);
      ctx.lineTo(crossSx, crossSy + scopeR);
      ctx.stroke();

      // Predicted wind impact dot throbs right on the beat!
      const impX = crossSx + ((wx - scopeWx) * this.zoomLevel) / (viewW / this.cw);
      const impY = crossSy;
      const dotR = 4.2 + (this.mode !== "free" ? beat.pulse * 4.5 : 0);
      ctx.fillStyle = beat.inWindow && this.mode !== "free" ? "#7df79f" : this.holdingBreath ? "#4cd4ff" : "#ff4438";
      ctx.beginPath();
      ctx.arc(impX, impY, dotR, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Shrinking Guitar-Hero Beat Ring collapsing onto the scope bezel on every stomp!
      if (this.mode !== "free") {
        const approachR = baseR * (1.0 + 0.36 * (1.0 - beat.phase));
        ctx.save();
        ctx.strokeStyle = beat.isPerfect ? "#ffd166" : beat.inWindow ? "#7df79f" : "rgba(255, 209, 102, 0.45)";
        ctx.lineWidth = beat.inWindow ? 4.5 : 2.2;
        ctx.beginPath();
        ctx.arc(crossSx, crossSy, approachR, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Main pulsing brass scope ring
      ctx.strokeStyle = beat.inWindow && this.mode !== "free" ? "#7df79f" : "#d99d3b";
      ctx.lineWidth = 5 + beat.pulse * 2.5;
      ctx.beginPath();
      ctx.arc(crossSx, crossSy, scopeR, 0, Math.PI * 2);
      ctx.stroke();

      // Breath Stamina arc
      ctx.strokeStyle = this.holdingBreath ? "#7df79f" : "#4cd4ff";
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(crossSx, crossSy, scopeR + 8, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * this.breathStamina);
      ctx.stroke();

      // Vegas Casino Bling ring + streak pill when streak >= 3
      this._drawScopeBling(ctx, crossSx, crossSy, scopeR, timeSec);

      // Bar Beat Pips (1 · 2 · 3 · 4) + Telemetry readout below scope
      ctx.save();
      ctx.fillStyle = "rgba(8,10,16,0.84)";
      ctx.fillRect(crossSx - 96, crossSy + scopeR + 14, 192, 34);
      if (this.mode !== "free") {
        for (let b = 1; b <= 4; b++) {
          const px = crossSx - 36 + (b - 1) * 24;
          const py = crossSy + scopeR + 24;
          ctx.beginPath();
          ctx.arc(px, py, b === beat.barBeat ? 5.5 : 3.5, 0, Math.PI * 2);
          ctx.fillStyle = b === beat.barBeat ? (b === 1 ? "#ffd166" : "#7df79f") : "rgba(255,255,255,0.25)";
          ctx.fill();
        }
      }
      ctx.font = "700 12px Consolas, monospace";
      ctx.textAlign = "center";
      ctx.fillStyle = beat.inWindow && this.mode !== "free" ? "#9effb8" : "#ffd166";
      const windLabel = this.windPx === 0 ? "CALM" : `WIND ${this.windPx > 0 ? "→" : "←"}${Math.abs(this.windPx)}`;
      const statStr =
        this.reloadTimer > 0
          ? "RELOADING BOLT..."
          : `${this.zoomLevel.toFixed(1)}x · ${Math.round(beat.bpm)} BPM · ${windLabel}`;
      ctx.fillText(statStr, crossSx, crossSy + scopeR + 42);
      ctx.restore();
    }

    if (this.slowMoTimer > 0) {
      ctx.strokeStyle = "rgba(255, 205, 86, 0.72)";
      ctx.lineWidth = 10;
      ctx.strokeRect(5, 5, this.cw - 10, this.ch - 10);
    } else if (this.streak >= 7 || this.feverGlow > 0.05) {
      const ga = 0.42 + 0.25 * (0.5 + 0.5 * Math.sin(timeSec * 4.5));
      ctx.strokeStyle = `rgba(255, 214, 70, ${ga.toFixed(2)})`;
      ctx.lineWidth = 8;
      ctx.strokeRect(4, 4, this.cw - 8, this.ch - 8);
    }

    ctx.restore();
  }

  _drawCoins(wc) {
    for (const c of this.coins) {
      wc.save();
      wc.globalAlpha = clamp(c.life / 0.45, 0, 1);
      wc.translate(c.x, c.y);
      wc.rotate(c.rot);
      const scaleX = Math.max(0.18, Math.abs(Math.cos(c.spin)));
      if (c.kind === "gem") {
        const w = c.r * 1.1 * scaleX;
        const h = c.r * 1.3;
        wc.beginPath();
        wc.moveTo(0, -h);
        wc.lineTo(w, 0);
        wc.lineTo(0, h);
        wc.lineTo(-w, 0);
        wc.closePath();
        wc.fillStyle = "#5ee7ff";
        wc.fill();
        wc.lineWidth = 2;
        wc.strokeStyle = "#ffffff";
        wc.stroke();
      } else if (c.kind === "chip") {
        const rx = Math.max(2.5, c.r * 1.08 * scaleX);
        const ry = c.r * 1.08;
        wc.beginPath();
        wc.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
        wc.fillStyle = "#d93829";
        wc.fill();
        wc.lineWidth = 2.5;
        wc.strokeStyle = "#ffe89e";
        wc.stroke();
        if (scaleX > 0.45) {
          wc.beginPath();
          wc.ellipse(0, 0, rx * 0.55, ry * 0.55, 0, 0, Math.PI * 2);
          wc.strokeStyle = "#ffffff";
          wc.lineWidth = 1.6;
          wc.stroke();
        }
      } else {
        const rx = Math.max(2.2, c.r * scaleX);
        const ry = c.r;
        wc.beginPath();
        wc.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
        wc.fillStyle = "#ffd84d";
        wc.fill();
        wc.lineWidth = 2;
        wc.strokeStyle = "#7a4d0c";
        wc.stroke();
        if (scaleX > 0.48) {
          wc.fillStyle = "#fff7c2";
          wc.fillRect(-rx * 0.14, -ry * 0.55, rx * 0.28, ry * 1.1);
        }
      }
      wc.restore();
    }
    wc.globalAlpha = 1;
  }

  _drawScopeBling(ctx, cx, cy, scopeR, timeSec) {
    const tierInfo = getStreakTier(this.streak);
    if (!tierInfo) return;
    const bulbs = tierInfo.tier >= 7 ? 20 : tierInfo.tier === 6 ? 16 : tierInfo.tier >= 4 ? 12 : 8;
    const ringR = scopeR + 15;
    const chaseIdx = Math.floor(timeSec * 3.5);
    const palette = tierInfo.tier >= 7
      ? ["#ffe169", "#7df79f", "#ff6259", "#7cf2ff"]
      : tierInfo.tier >= 5
      ? ["#ffe169", "#ff6259"]
      : tierInfo.tier === 4
      ? ["#7cf2ff", "#ffe169"]
      : ["#ffe169", "#ffb347"];

    ctx.save();
    for (let i = 0; i < bulbs; i++) {
      const ang = timeSec * 0.55 + (i * Math.PI * 2) / bulbs;
      const bx = cx + Math.cos(ang) * ringR;
      const by = cy + Math.sin(ang) * ringR;
      const lit = (i + chaseIdx) % 2 === 0 || tierInfo.tier >= 7;
      ctx.beginPath();
      ctx.arc(bx, by, lit ? 4.4 : 2.8, 0, Math.PI * 2);
      ctx.fillStyle = lit ? palette[i % palette.length] : "rgba(255, 224, 130, 0.32)";
      ctx.fill();
      if (lit) {
        ctx.lineWidth = 1.2;
        ctx.strokeStyle = "#2b1606";
        ctx.stroke();
      }
    }

    const label = tierInfo.scopeLabel;
    const py = Math.min(this.ch - 18, cy + scopeR + 66);
    ctx.font = "900 13px Oswald, Impact, sans-serif";
    const tw = ctx.measureText(label).width + 20;
    ctx.fillStyle = "rgba(20, 11, 5, 0.9)";
    ctx.strokeStyle = palette[0];
    ctx.lineWidth = 2;
    ctx.fillRect(cx - tw * 0.5, py - 12, tw, 24);
    ctx.strokeRect(cx - tw * 0.5, py - 12, tw, 24);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#fff3c4";
    ctx.fillText(label, cx, py + 0.5);
    ctx.restore();
  }

  _exposeDebug() {
    const toClient = (wx, wy) => {
      const r = this.canvas.getBoundingClientRect();
      this.swayNx = 0;
      this.swayNy = 0;
      return {
        clientX: r.left + clamp(wx / WORLD_W, 0.02, 0.98) * r.width,
        clientY: r.top + clamp(wy / WORLD_H, 0.04, 0.96) * r.height,
      };
    };
    const hatPoint = (t) => {
      if (!t || t.hatOff) return null;
      const hb = this._getHatRect(t);
      return {
        id: t.char.id,
        uid: t.uid,
        layer: t.layer,
        isWig: hb.isWig,
        isHead: hb.isHead,
        bootyPrimed: t.bootyPrimed,
        primedAtBeat: t.primedAtBeat,
        ...toClient(hb.x + hb.w * 0.5 - this.windPx, hb.y + hb.h * 0.5),
      };
    };
    const bootyPoint = (t) => {
      if (!t || t.hatOff) return null;
      const bty = this._getBootyRect(t);
      if (!bty) return null;
      return {
        id: t.char.id,
        uid: t.uid,
        pose: t.pose,
        layer: t.layer,
        bootyPrimed: t.bootyPrimed,
        ...toClient(bty.x + bty.w * 0.5 - this.windPx, bty.y + bty.h * 0.5),
      };
    };
    const byUid = (uid) => this.targets.find((t) => t.uid === uid);

    window.__SMOOVE_DEBUG__ = {
      getTargets: () =>
        this.targets.map((t) => ({
          id: t.uid,
          charId: t.char.id,
          pose: t.pose,
          turnTimer: t.turnTimer,
          layer: t.layer,
          hatOff: t.hatOff,
          bootyPrimed: t.bootyPrimed,
          hasWig: Boolean(t.char.hasWig),
          hasHeadPop: Boolean(t.char.hasHeadPop),
          isBigBooty: Boolean(t.char.isBigBooty),
          bootyBox: t.meta.bootyBox,
        })),
      // Deterministic QA spawn near the centre of the lane (ignores roster; briefly holds other spawns).
      spawnSpecificTarget: (charId, lane = "trestle", pose = null, x = WORLD_W * 0.5) => {
        if (!this.assets || !CHARACTERS.some((c) => c.id === charId)) return null;
        const t = this._spawnTarget(lane, charId, { ignoreRoster: true, strictLane: true, x, dir: 1, pose });
        if (!t) return null;
        this.spawnTimer = Math.max(this.spawnTimer, 4);
        return {
          id: t.uid,
          charId: t.char.id,
          pose: t.pose,
          layer: t.layer,
          hasWig: Boolean(t.char.hasWig),
          hasHeadPop: Boolean(t.char.hasHeadPop),
          isBigBooty: Boolean(t.char.isBigBooty),
          lane: t.laneKey,
        };
      },
      clearTargets: () => {
        this.targets = [];
        return true;
      },
      getHatScreenPointByUid: (uid) => hatPoint(byUid(uid)),
      getBootyScreenPointByUid: (uid) => bootyPoint(byUid(uid)),
      triggerEndShift: (isVictory = true) => {
        this._endShift(isVictory ? "5-WAVE RHYTHM SHIFT COMPLETE!" : "3 CHEST STRIKES — CLOCKED OUT", isVictory);
        return true;
      },
      getTargetHatScreenPoint: (index = 0) => hatPoint(this.targets.filter((t) => !t.hatOff)[index]),
      getTargetBootyScreenPoint: (index = 0) => bootyPoint(this.targets.filter((t) => !t.hatOff)[index]),
      getPrimedHatScreenPoint: () => hatPoint(this.targets.find((x) => !x.hatOff && x.bootyPrimed)),
      getState: () => {
        const info = this.sound.getTrackInfo();
        return {
          state: this.state,
          mode: this.mode,
          score: this.score,
          combo: this.combo,
          streak: this.streak,
          bestStreak: this.bestStreak,
          casinoBonusTotal: this.casinoBonusTotal,
          coinCount: this.coins.length,
          casinoMarqueeOpen: this.casinoMarqueeEl.classList.contains("show"),
          casinoTier: Number(this.casinoMarqueeEl.dataset.tier || "0"),
          hatsKnocked: this.hatsKnocked,
          bootyPops: this.bootyPops,
          bootyHeadCombos: this.bootyHeadCombos,
          onBeatShots: this.onBeatShots,
          offBeatMisses: this.offBeatMisses,
          strikes: this.strikes,
          ammo: this.ammo,
          wave: this._getCurrentWave().wave,
          activeCount: this.targets.filter((t) => !t.hatOff).length,
          flyingHats: this.flyingHats.length,
          enabledRoster: [...this.enabledRoster],
          trackId: info.id,
          bpm: info.bpm,
          loadedAudioKeys: info.loadedAudioKeys,
          primedCount: this.targets.filter((t) => t.bootyPrimed && !t.hatOff).length,
          bestCombo: this.bestCombo,
          holdingBreath: this.holdingBreath,
          speedTier: this.speedTier,
          wigLayerCount: this.targets.filter((t) => !t.hatOff && t.char.hasWig && t.layer === 1).length,
          targets: this.targets.map((t) => ({ id: t.uid, charId: t.char.id, pose: t.pose, turnTimer: t.turnTimer, layer: t.layer, hatOff: t.hatOff, bootyPrimed: t.bootyPrimed })),
        };
      },
      setSpeedTier: (tier) => {
        const res = this.sound.setSpeedTier(tier);
        this.speedTier = res.tier;
        return res;
      },
      advanceWave: () => {
        if (this.state !== "playing") return null;
        this.waveTimeLeft = 0;
        this._update(0.016);
        return {
          wave: this._getCurrentWave().wave,
          speedTier: this.speedTier,
          bpm: this.sound.currentBpm,
          rate: this.sound.playbackRate,
        };
      },
      selectTrack: (id) => {
        const info = this.sound.selectTrack(id);
        this._syncTrackUi();
        return info;
      },
      getBeatState: () => this.sound.getBeatState(BEAT_WINDOW_MS),
    };
  }
}

window.addEventListener("DOMContentLoaded", () => {
  const game = new SmooveOffGame();
  game.boot().catch((err) => {
    console.error("Boot failed:", err);
  });
});
