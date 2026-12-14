import { BureaucracyEngine, formatClock, formatMoney } from './engine.js';
import { TownMapView } from './map.js';
import { TownClockView } from './clock.js';
import { SpreadsheetView } from './sheet.js';
import { SynthScore } from './music.js';
import { IntroController } from './intro.js';
import { snapshotAct1, saveHandoff } from './act2/handoff.js';
import { ClerkFace } from './clerk_face.js';
import { GazetteView } from './gazette.js';
import { MailView } from './mail.js';
import { PatienceView } from './patience.js';

async function loadJson(path) {
  const resp = await fetch(path, { cache: 'no-store' });
  if (!resp.ok) throw new Error(`Failed to load ${path}: ${resp.status}`);
  return resp.json();
}

async function boot() {
  const [bureaucracyData, mapData] = await Promise.all([
    loadJson('data/bureaucracy.json'),
    loadJson('data/map.json'),
  ]);

  const engine = new BureaucracyEngine(bureaucracyData, mapData);
  const music = new SynthScore();
  music.configureSoundtrack(bureaucracyData.soundtrack);
  music.configureChime((bureaucracyData.materialsTab.reveal || {}).chime);
  window.__ARM__ = engine;
  window.__ARM_MUSIC__ = music;

  // Unlock dynamic Tick-of-the-Clock -> John Carpenter synth on first user gesture
  const unlockAudio = () => { music.unlock(); };
  window.addEventListener('pointerdown', unlockAudio, { once: true });
  window.addEventListener('keydown', unlockAudio, { once: true });

  engine.onSfx((kind) => music.sfx(kind));

  const els = {
    app: document.getElementById('app'),
    pressureGlow: document.getElementById('pressure-glow'),
    clockBadge: document.getElementById('clock-badge'),
    mapContainer: document.getElementById('map-container'),
    officeVisual: document.getElementById('office-visual') || document.querySelector('.office-visual'),
    officeTitlebar: document.getElementById('office-titlebar'),
    officeHoursBadge: document.getElementById('office-hours-badge'),
    officeImage: document.getElementById('office-image'),
    officeFace: document.getElementById('office-face'),
    paneLeft: document.querySelector('.pane-left'),
    nextStep: document.getElementById('next-step'),
    progressCell: document.getElementById('progress-cell'),
    patienceBar: document.getElementById('patience-bar'),
    angerPlacard: document.getElementById('anger-placard'),
    windowSign: document.getElementById('window-sign'),
    queueTicket: document.getElementById('queue-ticket'),
    queueServing: document.getElementById('queue-serving'),
    queueYours: document.getElementById('queue-yours'),
    closedBlind: document.getElementById('closed-blind'),
    clerkName: document.getElementById('clerk-name'),
    clerkRole: document.getElementById('clerk-role'),
    clerkSpeech: document.getElementById('clerk-speech'),
    dialogueChoices: document.getElementById('dialogue-choices'),
    outcomeStrip: document.getElementById('outcome-strip'),
    btnSubmit: document.getElementById('btn-submit'),
    btnTalk: document.getElementById('btn-talk'),
    btnJumpOffice: document.getElementById('btn-jump-office'),
    btnWaitOpen: document.getElementById('btn-wait-open'),
    btnGoHome: document.getElementById('btn-go-home'),
    btnMusic: document.getElementById('btn-music'),
    btnTourismMap: document.getElementById('btn-tourism-map'),
    tourismMapOverlay: document.getElementById('tourism-map-overlay'),
    btnTourismMapClose: document.getElementById('btn-tourism-map-close'),
    btnTourismMapX: document.getElementById('btn-tourism-map-x'),
    noirOverlay: document.getElementById('noir-interstitial'),
    noirImage: document.getElementById('noir-image'),
    noirCaptionBar: document.getElementById('noir-caption-bar'),
    noirEyebrow: document.getElementById('noir-eyebrow'),
    noirCaption: document.getElementById('noir-caption'),
    noirLoader: document.getElementById('noir-loader'),
    btnSheetFocus: document.getElementById('btn-sheet-focus'),
    sheetTitle: document.getElementById('sheet-window-title'),
    stampsSummary: document.getElementById('stamps-summary'),
    feesSummary: document.getElementById('fees-summary'),
    cellRef: document.getElementById('cell-ref'),
    formulaInput: document.getElementById('formula-input'),
    table: document.getElementById('sheet-table'),
    head: document.getElementById('sheet-head'),
    body: document.getElementById('sheet-body'),
    clerkKeyBar: document.getElementById('clerk-key-bar'),
    sheetTabs: document.getElementById('sheet-tabs'),
    statusLeft: document.getElementById('status-left'),
    statusRejections: document.getElementById('status-rejections'),
    statusPaid: document.getElementById('status-paid'),
    statusApprovals: document.getElementById('status-approvals'),
  };

  els.sheetTitle.textContent = `CalcPro 98 — ${bureaucracyData.meta.workbookName}`;

  // The map pane takes the map's own proportions, so the town fills its area with no blank block beside it.
  if (mapData.bounds && mapData.bounds.width > 0 && mapData.bounds.height > 0) {
    els.mapContainer.style.setProperty('--map-aspect', String(mapData.bounds.width / mapData.bounds.height));
  }
  const mapView = new TownMapView(els.mapContainer, mapData, (officeId) => {
    engine.selectOffice(officeId);
  });

  // The town clock: top left of the map, and the day-and-time badge in the map window's title bar.
  const clockCfg = bureaucracyData.clock || {};
  const clockView = new TownClockView(els.mapContainer, clockCfg);
  let badgeShown = '';
  function renderClock(state) {
    clockView.render(state, engine);
    els.mapContainer.dataset.phase = engine.isNight() ? 'night' : 'day';
    const badge = (clockCfg.badge || 'Day {day} · {time}')
      .replace('{day}', String(state.day))
      .replace('{time}', formatClock(state.minute));
    if (badge !== badgeShown) {
      badgeShown = badge;
      els.clockBadge.textContent = badge;
    }
  }
  engine.onClock(renderClock);

  const sheetView = new SpreadsheetView(
    els,
    (formId) => engine.selectForm(formId),
    (tab) => engine.setTab(tab),
    (letterId) => engine.openLetter(letterId)
  );

  // The home side of Act 1: the clerk's fading smile, the morning paper, the mail, and the patience bar.
  const clerkFace = new ClerkFace(els.officeImage, els.officeFace, bureaucracyData.clerkSmile || {});
  const homeSfx = (kind) => music.sfx(kind);
  const gazetteView = new GazetteView(els.paneLeft, engine, { sfx: homeSfx, onChange: () => { clockDriver.last = null; } });
  const mailView = new MailView(els.paneLeft, engine, { sfx: homeSfx });
  const patienceView = new PatienceView({
    app: els.app,
    bar: els.patienceBar,
    track: document.getElementById('patience-track'),
    fill: document.getElementById('patience-fill'),
    poison: document.getElementById('patience-poison'),
    label: document.getElementById('patience-label'),
    note: document.getElementById('patience-note'),
    bust: document.getElementById('patience-bust'),
    nextStep: els.nextStep,
    progressCell: els.progressCell,
  }, engine);
  window.__ARM_GAZETTE__ = gazetteView;
  window.__ARM_MAIL__ = mailView;

  els.btnSubmit.addEventListener('click', () => engine.submitSelected());
  els.btnTalk.addEventListener('click', () => engine.talkToClerk(engine.state.selectedOfficeId));
  els.btnWaitOpen.addEventListener('click', () => engine.waitUntilOpen(engine.state.selectedOfficeId));
  els.btnJumpOffice.addEventListener('click', () => {
    const row = engine.getRow(engine.state.selectedFormId);
    if (row) engine.selectOffice(row.office);
  });
  // Quiet Act 1 -> Act 2 handoff: what Alder Bend charged you travels with you (config lives in data).
  const handoffCfg = bureaucracyData.materialsTab.handoff || null;
  const persistHandoff = () => {
    if (handoffCfg) saveHandoff(handoffCfg.storageKey, snapshotAct1(engine.state, bureaucracyData.offices));
  };
  let leavingAct1 = false;
  let tourismMapOpen = false;

  const NOIR_MODIFIER_KEYS = new Set(['Shift', 'Control', 'Alt', 'Meta', 'CapsLock', 'Tab', 'ContextMenu', 'OS']);
  const NOIR_SLIDES = [
    {
      src: 'assets/cutscenes/noir_01_lockout.png',
      alt: 'Harvey standing outside the closed Alder Bend Sanitation and Sewer Board doors at night',
      eyebrow: 'ALDER BEND · CLOSED',
      caption: 'Closed at 11:45. Come back with the black-ink copy.',
      durationMs: 2400,
      isLoader: false,
    },
    {
      src: 'assets/cutscenes/noir_02_streetlight_walk.png',
      alt: 'Harvey walking down an empty Main Street under amber streetlights toward Mill Road',
      eyebrow: 'MAIN ST → MILL RD',
      caption: 'Forty minutes back to Lot 14B on foot.',
      durationMs: 2400,
      isLoader: false,
    },
    {
      src: 'assets/cutscenes/loading_00_bay2_welding_saved.png',
      alt: 'Welding sparks inside Bay 2 on Mill Road beside a green spreadsheet monitor',
      eyebrow: 'BAY 2 · MILL ROAD',
      caption: 'Loading Lot 14B...',
      durationMs: 1650,
      isLoader: true,
    },
  ];

  function playNoirTransition(targetHref) {
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const curtain = document.getElementById('act-curtain');
    const overlay = els.noirOverlay;
    if (reduced || !overlay || !els.noirImage) {
      window.location.href = targetHref;
      return;
    }

    NOIR_SLIDES.forEach((s) => {
      const pre = new Image();
      pre.src = s.src;
    });

    let slideIndex = 0;
    let slideTimer = null;
    let swapTimer = null;
    let finished = false;
    const startedAt = performance.now();

    const cleanup = () => {
      if (slideTimer !== null) { clearTimeout(slideTimer); slideTimer = null; }
      if (swapTimer !== null) { clearTimeout(swapTimer); swapTimer = null; }
      overlay.removeEventListener('click', onNoirClick);
      window.removeEventListener('keydown', onNoirKey);
    };

    const finish = (immediate = false) => {
      if (finished) return;
      finished = true;
      cleanup();
      music.fadeOut?.(immediate ? 120 : 300);
      if (immediate || !curtain) {
        window.location.href = targetHref;
        return;
      }
      curtain.dataset.tone = 'dusk';
      curtain.classList.add('is-visible');
      setTimeout(() => { window.location.href = targetHref; }, 320);
    };

    const applySlideContent = (slide) => {
      els.noirImage.src = slide.src;
      els.noirImage.alt = slide.alt;
      if (els.noirEyebrow) els.noirEyebrow.textContent = slide.eyebrow;
      if (els.noirCaption) els.noirCaption.textContent = slide.caption;
      if (els.noirLoader) {
        els.noirLoader.classList.toggle('hidden', !slide.isLoader);
        if (slide.isLoader) {
          els.noirLoader.style.setProperty('--noir-load-ms', `${slide.durationMs}ms`);
          const fill = els.noirLoader.querySelector('.noir-loader-fill');
          if (fill) {
            fill.style.animation = 'none';
            void fill.offsetWidth;
            fill.style.animation = '';
          }
        }
      }
    };

    const showSlide = (idx) => {
      if (finished) return;
      if (slideTimer !== null) { clearTimeout(slideTimer); slideTimer = null; }
      if (swapTimer !== null) { clearTimeout(swapTimer); swapTimer = null; }
      if (idx >= NOIR_SLIDES.length) {
        finish(false);
        return;
      }
      slideIndex = idx;
      const slide = NOIR_SLIDES[idx];
      if (slide.isLoader) music.fadeOut?.(950);

      if (idx === 0) {
        applySlideContent(slide);
      } else {
        els.noirImage.classList.add('is-swapping');
        els.noirCaptionBar?.classList.add('is-swapping');
        swapTimer = setTimeout(() => {
          swapTimer = null;
          if (finished) return;
          applySlideContent(slide);
          els.noirImage.classList.remove('is-swapping');
          els.noirCaptionBar?.classList.remove('is-swapping');
        }, 160);
      }
      slideTimer = setTimeout(() => showSlide(idx + 1), slide.durationMs);
    };

    const onNoirClick = () => {
      if (performance.now() - startedAt < 180) return;
      showSlide(slideIndex + 1);
    };

    const onNoirKey = (e) => {
      if (NOIR_MODIFIER_KEYS.has(e.key) || e.ctrlKey || e.metaKey || e.altKey) return;
      e.preventDefault();
      if (e.key === 'Escape') {
        finish(true);
        return;
      }
      if (performance.now() - startedAt < 180) return;
      showSlide(slideIndex + 1);
    };

    overlay.addEventListener('click', onNoirClick);
    window.addEventListener('keydown', onNoirKey);

    overlay.classList.remove('hidden');
    overlay.setAttribute('aria-hidden', 'false');
    void overlay.offsetWidth;
    overlay.classList.add('is-visible');
    showSlide(0);
  }

  function setTourismMapOpen(open) {
    if (!els.tourismMapOverlay) return;
    const next = Boolean(open);
    if (next && (intro.phase !== 'done' || leavingAct1)) return;
    tourismMapOpen = next;
    els.tourismMapOverlay.classList.toggle('hidden', !next);
    els.tourismMapOverlay.setAttribute('aria-hidden', String(!next));
    els.btnTourismMap?.setAttribute('aria-expanded', String(next));
    clockDriver.last = null;
    if (next) {
      els.btnTourismMapClose?.focus?.({ preventScroll: true });
    } else {
      els.btnTourismMap?.focus?.({ preventScroll: true });
    }
  }

  els.btnTourismMap?.addEventListener('click', () => setTourismMapOpen(!tourismMapOpen));
  els.btnTourismMapClose?.addEventListener('click', () => setTourismMapOpen(false));
  els.btnTourismMapX?.addEventListener('click', () => setTourismMapOpen(false));
  els.tourismMapOverlay?.addEventListener('click', (e) => {
    if (e.target === els.tourismMapOverlay) setTourismMapOpen(false);
  });

  els.btnGoHome.addEventListener('click', () => {
    if (!handoffCfg || leavingAct1) return;
    if (tourismMapOpen) setTourismMapOpen(false);
    leavingAct1 = true;
    persistHandoff();
    try { sessionStorage.setItem('arm.transition', 'dusk'); } catch (_) {}
    playNoirTransition(handoffCfg.href);
  });

  els.btnMusic.addEventListener('click', () => {
    const on = music.toggle();
    els.btnMusic.textContent = `Music: ${on ? 'ON' : 'OFF'}`;
  });

  // Subtle Focus toggle on CalcPro 98 titlebar to temporarily widen the spreadsheet
  els.btnSheetFocus?.addEventListener('click', () => {
    if (!els.app) return;
    const focused = els.app.classList.toggle('is-sheet-focused');
    els.btnSheetFocus.setAttribute('aria-pressed', String(focused));
    els.btnSheetFocus.textContent = focused ? 'Restore' : 'Focus';
    els.btnSheetFocus.title = focused
      ? 'Return to default counter layout'
      : 'Widen spreadsheet to read fine print';
  });

  // Pause-menu Tourism Map shortcuts (P / M to toggle, Esc to close) & Baldur's Gate dialogue number keys
  window.addEventListener('keydown', (e) => {
    if (leavingAct1 || (window.__ARM_INTRO__ && window.__ARM_INTRO__.phase !== 'done')) return;
    if (tourismMapOpen && e.key === 'Escape') {
      e.preventDefault();
      setTourismMapOpen(false);
      return;
    }
    const target = e.target;
    const isEditing = Boolean(
      target && (
        target.isContentEditable ||
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'SELECT' ||
        (target.tagName === 'INPUT' && !target.readOnly)
      )
    );
    if (!isEditing && !e.ctrlKey && !e.metaKey && !e.altKey && (e.key === 'p' || e.key === 'P' || e.key === 'm' || e.key === 'M')) {
      e.preventDefault();
      setTourismMapOpen(!tourismMapOpen);
      return;
    }
    if (tourismMapOpen || !engine.state.dialogue) return;
    const n = Number(e.key);
    if (n >= 1 && n <= engine.state.dialogue.choices.length) {
      e.preventDefault();
      engine.chooseDialogue(n - 1);
    }
  });

  // Sync blood-pressure edge glow pulse to the exact 90 BPM music beat
  let beatReleaseTimer = null;
  music.onBeat(({ downbeat }) => {
    const g = els.pressureGlow;
    if (!g || g.style.opacity === '0') return;
    g.classList.add('is-beat-synced');
    g.classList.toggle('is-beat-peak', true);
    patienceView.beat(true);
    if (beatReleaseTimer) clearTimeout(beatReleaseTimer);
    beatReleaseTimer = setTimeout(() => {
      g.classList.remove('is-beat-peak');
      patienceView.beat(false);
    }, downbeat ? 290 : 210);
  });

  function renderPressureGlow(state) {
    const g = els.pressureGlow;
    if (!g) return;
    const onMaterials = state.activeTab === 'materials' && state.materialsUnlocked;
    const threshold = Math.max(1, bureaucracyData.meta.endThreshold || 12);
    const r = Math.min(1, state.rejections / threshold);

    if (onMaterials || state.rejections < 1) {
      g.style.opacity = '0';
      g.classList.remove('is-pulsing', 'is-beat-peak', 'is-beat-synced');
      return;
    }

    // Noticeable blood-pressure inward glow starting at Rejection 1, breathing brighter & lighter
    // around the midpoint and tightening rapidly as you approach snapping.
    const p = Math.pow(r, 0.88);
    const blurPx = Math.round(48 + p * 116);
    const spreadPx = Math.round(10 + p * 46);
    const glowAlpha = (0.28 + p * 0.62).toFixed(3);
    const rimAlpha = (0.26 + p * 0.68).toFixed(3);
    const tintAlpha = (p > 0.25 ? (p - 0.25) * 0.22 : 0).toFixed(3);
    const beatDur = r >= 0.72 ? '0.667s' : '1.333s'; // exact 90 BPM quarter-note / half-bar cycle
    const pulseFloor = (0.64 + p * 0.10).toFixed(2);

    g.style.setProperty('--glow-blur', `${blurPx}px`);
    g.style.setProperty('--glow-spread', `${spreadPx}px`);
    g.style.setProperty('--glow-alpha', glowAlpha);
    g.style.setProperty('--glow-rim', rimAlpha);
    g.style.setProperty('--tint-alpha', tintAlpha);
    g.style.setProperty('--beat-dur', beatDur);
    g.style.setProperty('--pulse-floor', pulseFloor);
    g.style.opacity = '1';
    g.classList.toggle('is-pulsing', state.rejections >= 2);
  }

  let renderedPanelKey = null;
  function renderOffice(state) {
    const office = bureaucracyData.offices[state.selectedOfficeId];
    if (!office) return;
    const kicked = engine.isKickedOutToday(office.id);
    const open = engine.isOfficeOpen(office.id);
    const check = engine.canSubmitSelected();
    const row = engine.getRow(state.selectedFormId);
    const def = row ? bureaucracyData.forms[row.formId] : null;

    els.officeTitlebar.textContent = office.name;
    els.officeHoursBadge.textContent = `${office.hours.label}${kicked ? ' (KICKED OUT)' : open ? '' : ' (CLOSED)'}`;
    if (els.officeImage.getAttribute('src') !== office.image) {
      els.officeImage.setAttribute('src', office.image);
    }
    // The same face every visit, with a little less of its smile each time he has pushed back (data.clerkSmile).
    const smile = engine.getClerkSmile(office.id);
    const mood = (((bureaucracyData.clerkSmile || {}).moods || []).find((m) => smile >= m.min) || {}).text || '';
    const alt = `${office.name} — ${office.clerk} behind the service counter${mood ? `, ${mood}` : ''}`;
    if (els.officeImage.getAttribute('alt') !== alt) els.officeImage.setAttribute('alt', alt);
    if (els.officeVisual) els.officeVisual.dataset.smile = String(Math.round(smile));
    clerkFace.render(office.id, engine.getClerkStern(office.id), true, office.image);
    els.windowSign.textContent = office.windowSign;

    // Reactive escalating clerk expression framing + municipal counter placard (levels 0 -> 3)
    const rawAnger = engine.getClerkAngerLevel?.(office.id) ?? (state.finesCount || 0);
    const anger = Math.max(0, Math.min(3, Math.floor(Number(rawAnger) || 0)));
    if (els.officeVisual) {
      els.officeVisual.dataset.angerLevel = String(anger);
    }
    if (els.angerPlacard) {
      const placardByLevel = [
        '',
        'COURTESY REMINDER',
        'ORD. 4-F DECORUM WATCH',
        'LEGALLY OFFENDED · FINAL NOTICE',
      ];
      const placardText = placardByLevel[anger] || '';
      els.angerPlacard.textContent = placardText;
      els.angerPlacard.classList.toggle('hidden', anger < 1);
    }

    els.closedBlind.textContent = kicked
      ? (bureaucracyData.decorumCitation?.closedBanner || 'KICKED OUT FOR THE DAY')
      : 'WINDOW CLOSED';
    els.closedBlind.classList.toggle('hidden', open || Boolean(state.queue) || Boolean(state.dialogue));

    // Take-a-number queue ticket
    if (state.queue) {
      els.queueTicket.classList.remove('hidden');
      els.queueServing.textContent = String(state.queue.serving);
      els.queueYours.textContent = String(state.queue.ticket);
    } else {
      els.queueTicket.classList.add('hidden');
    }

    // Clerk dialogue & outcome strip
    const msg = state.lastMessage;
    els.clerkName.textContent = office.clerk;
    els.clerkRole.textContent = office.clerkTitle;
    els.clerkSpeech.textContent = msg ? `"${msg.text}"` : `"${office.greeting}"`;
    els.clerkSpeech.classList.toggle('is-accidental', Boolean(msg && msg.kind === 'accidental'));
    els.clerkSpeech.classList.toggle('is-fined', Boolean(msg && msg.kind === 'fined'));

    // Baldur's Gate-style player response panel. How many lines Harvey has depends on his patience: early on a
    // conversation narrows to one polite way out. A line he has already used is simply replaced by his next
    // one; nothing is crossed out on screen. The panel is only rebuilt when its lines change, so the clock
    // ticking over (a window opening across town) can never swallow a click.
    if (state.dialogue && state.dialogue.choices.length) {
      const panelKey = JSON.stringify([
        state.dialogue.scope,
        state.dialogue.nodeId,
        state.dialogue.choices.map((c) => [c.tone || 'polite', c.label]),
      ]);
      els.dialogueChoices.classList.remove('hidden');
      els.dialogueChoices.dataset.choiceCount = String(state.dialogue.choices.length);
      if (panelKey !== renderedPanelKey) els.dialogueChoices.innerHTML = '';
      (panelKey !== renderedPanelKey ? state.dialogue.choices : []).forEach((c, idx) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `choice-btn${c.tone === 'curse' ? ' is-curse' : ''}`;
        btn.dataset.choiceIndex = String(idx);
        btn.dataset.tone = c.tone || 'polite';

        const numSpan = document.createElement('span');
        numSpan.className = 'choice-num';
        numSpan.textContent = `${idx + 1}.`;
        btn.appendChild(numSpan);

        const bodySpan = document.createElement('span');
        bodySpan.className = 'choice-body';
        const txtSpan = document.createElement('span');
        txtSpan.className = 'choice-text';
        txtSpan.textContent = `"${c.label}"`;
        bodySpan.appendChild(txtSpan);

        btn.appendChild(bodySpan);
        btn.addEventListener('click', () => engine.chooseDialogue(idx));
        els.dialogueChoices.appendChild(btn);
      });
      renderedPanelKey = panelKey;
    } else {
      els.dialogueChoices.classList.add('hidden');
      els.dialogueChoices.innerHTML = '';
      renderedPanelKey = null;
    }

    if (msg && msg.outcome) {
      els.outcomeStrip.classList.remove('hidden');
      els.outcomeStrip.textContent = msg.outcome;
      els.outcomeStrip.classList.toggle('is-void-alert', Boolean(msg.kind === 'accidental' || msg.kind === 'fined'));
    } else {
      els.outcomeStrip.classList.add('hidden');
    }

    // On the Materials tab there is nothing left to submit. One plain button, no fanfare.
    const onMaterials = state.activeTab === 'materials' && state.materialsUnlocked;
    els.btnGoHome.classList.toggle('hidden', !(onMaterials && handoffCfg));
    els.btnSubmit.classList.toggle('hidden', onMaterials);
    if (onMaterials) {
      if (handoffCfg) els.btnGoHome.textContent = handoffCfg.buttonLabel;
      els.btnTalk.classList.add('hidden');
      els.btnJumpOffice.classList.add('hidden');
      els.btnWaitOpen.classList.add('hidden');
      return;
    }

    // Action buttons
    if (state.queue) {
      els.btnSubmit.disabled = true;
      els.btnSubmit.textContent = `Waiting (#${state.queue.serving} of #${state.queue.ticket})...`;
      els.btnTalk.classList.add('hidden');
      els.btnJumpOffice.classList.add('hidden');
      els.btnWaitOpen.classList.add('hidden');
      return;
    }

    if (state.dialogue) {
      els.btnSubmit.disabled = true;
      const choiceCount = state.dialogue.choices.length;
      els.btnSubmit.textContent = choiceCount === 1 ? 'Respond above (press 1)' : `Choose a response above (1–${choiceCount})`;
      els.btnTalk.classList.add('hidden');
      els.btnJumpOffice.classList.add('hidden');
      els.btnWaitOpen.classList.add('hidden');
      return;
    }

    if (row && def && !row.voided && !row.accidentalApproved && !row.isCitation && !row.isTax) {
      els.btnSubmit.textContent = `Submit Form ${row.formId} (${formatMoney(def.fee)})`;
    } else {
      els.btnSubmit.textContent = 'Select an Active Form Row';
    }

    els.btnSubmit.disabled = !check.ok;
    if (open) {
      els.btnTalk.classList.remove('hidden');
      els.btnTalk.classList.toggle('btn-primary', !check.ok);
      els.btnTalk.textContent = `Talk to ${office.clerk.split(' ')[0]}`;
    } else {
      els.btnTalk.classList.add('hidden');
      els.btnTalk.classList.remove('btn-primary');
    }
    if (check.wrongOffice) {
      els.btnJumpOffice.classList.remove('hidden');
      els.btnJumpOffice.textContent = `Go to ${check.wrongOffice.shortName}`;
    } else {
      els.btnJumpOffice.classList.add('hidden');
    }

    if (!open) {
      els.btnWaitOpen.classList.remove('hidden');
      const nextLabel = (!kicked && state.minute < office.hours.open)
        ? `Wait Until ${formatClock(office.hours.open)}`
        : `Next Morning (${formatClock(office.hours.open)})`;
      els.btnWaitOpen.textContent = nextLabel;
    } else {
      els.btnWaitOpen.classList.add('hidden');
    }
  }

  const intro = new IntroController(
    {
      overlay: document.getElementById('intro-overlay'),
      crawlStage: document.getElementById('intro-crawl-stage'),
      titleStage: document.getElementById('intro-title-stage'),
      crawlTrack: document.getElementById('crawl-track'),
      chromeCanvas: document.getElementById('chrome-title-canvas'),
      pressStage: document.getElementById('intro-press-stage'),
      btnPause: document.getElementById('btn-intro-pause'),
      btnTitle: document.getElementById('btn-intro-title'),
      btnSkip: document.getElementById('btn-intro-skip'),
      btnStart: document.getElementById('btn-intro-start'),
      btnReplay: document.getElementById('btn-intro-replay'),
      btnToolbarReplay: document.getElementById('btn-replay-intro'),
    },
    {
      music,
      config: bureaucracyData.intro,
      onEnterGame: () => {
        const s = engine.state;
        const mode = s.activeTab === 'materials' && s.materialsUnlocked ? 'materials' : 'forms';
        music.setIntensity(s.rejections, bureaucracyData.meta.endThreshold, mode);
        music.unlock();
      },
    }
  );
  window.__ARM_INTRO__ = intro;

  engine.subscribe((state) => {
    // While the opening is on screen the intro owns the score (build-up cue, then the title theme).
    const mode = intro.phase !== 'done'
      ? music.mode
      : state.activeTab === 'materials' && state.materialsUnlocked
        ? 'materials'
        : 'forms';
    music.setIntensity(state.rejections, bureaucracyData.meta.endThreshold, mode);
    if (state.materialsUnlocked) persistHandoff();
    renderPressureGlow(state);
    mapView.render(state, engine);
    renderClock(state);
    renderOffice(state);
    sheetView.render(state, engine);
    gazetteView.render(state);
    mailView.render(state);
    patienceView.render(state);
  });

  // A press that lands on nothing costs patience once the bar is on screen (src/patience.js keeps the list of
  // what counts as something). Openings, the guide and the walk home are not the game's desk.
  patienceView.watch(() => intro.phase !== 'done' || tourismMapOpen || leavingAct1);

  // The town clock runs on real time from the moment the paperwork begins: every animation frame hands the
  // engine the real seconds that have passed. It keeps going through conversations, queues and closed windows,
  // and only holds while the browser tab is hidden (frames stop then, and the gap is not counted on return).
  const maxFrameSeconds = Math.max(0.02, Number(clockCfg.maxFrameSeconds) || 0.25);
  const clockDriver = {
    running: true,
    last: null,
    stop() { this.running = false; this.last = null; },
    start() { this.running = true; },
  };
  const onFrame = (now) => {
    requestAnimationFrame(onFrame);
    // (The clock also holds while the morning paper is open: he reads it before he leaves the house.)
    if (!clockDriver.running || document.hidden || intro.phase !== 'done' || tourismMapOpen || leavingAct1 || engine.state.gazette) {
      clockDriver.last = null;
      return;
    }
    if (clockDriver.last !== null) {
      engine.tick(Math.min(maxFrameSeconds, Math.max(0, (now - clockDriver.last) / 1000)));
    }
    clockDriver.last = now;
  };
  requestAnimationFrame(onFrame);
  window.__ARM_CLOCK__ = clockDriver;

  // Initial render + launch the opening (press start -> crawl -> title)
  engine.emit();
  intro.boot();
}

boot().catch((err) => {
  console.error(err);
  document.body.innerHTML = `<pre style="color:#fff;padding:16px">Failed to start A Reasonable Man:\n${err.message}</pre>`;
});
