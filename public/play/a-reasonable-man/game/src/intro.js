// Opening Sequence Controller:
//   Phase 0 ("press"):  One full-screen PRESS START card. Browsers hold audio until a gesture, so this one
//                       click or key press starts the score and the crawl together.
//   Phase 1 ("crawl"):  Mountain sunrise backdrop + slow Star Wars crawl ending on "You are...", under a slow
//                       build-up cue that resolves into the title theme.
//   Phase 2 ("title"):  Standalone 16-bit Arcade Chrome "A REASONABLE MAN" (Van Halen wings + sun glint),
//                       landing on the downbeat the build-up cue resolves on.
//   Exit:               Smooth fade into the Alder Bend / CalcPro 98 desktop.
//
// Timing comes from data.intro (bureaucracy.json): the crawl lasts buildupBars bars of the cue, less the
// titleHoldMs beat between the last line leaving and the title slamming in.

import { ChromeTitleRenderer } from './chrome_title.js';
import { reachable } from './actlink.js';

let supportsDisplayTransition;
function canTransitionDisplay() {
  if (supportsDisplayTransition !== undefined) return supportsDisplayTransition;
  if (!window.CSS?.supports?.('transition-behavior', 'allow-discrete') || !document.body) {
    return false;
  }
  const probe = document.createElement('div');
  probe.style.cssText = 'transition: display 1s allow-discrete !important; display: block;';
  document.body.appendChild(probe);
  getComputedStyle(probe).display;
  probe.style.display = 'none';
  supportsDisplayTransition = getComputedStyle(probe).display === 'block';
  probe.remove();
  return supportsDisplayTransition;
}

const MODIFIER_KEYS = new Set(['Shift', 'Control', 'Alt', 'Meta', 'CapsLock', 'Tab', 'ContextMenu', 'OS']);

export class IntroController {
  constructor(els, { music, onEnterGame, config }) {
    this.els = els;
    this.music = music;
    this.onEnterGame = onEnterGame;
    this.config = config || {};
    this.phase = 'press'; // 'press' | 'crawl' | 'title' | 'done'
    this.paused = false;
    this.autoPaused = false;
    this.crawlStartedAt = 0;
    this.reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || false;
    this.fallbackTimer = null;
    this.beatTimer = null;
    this.chromeTitle = els.chromeCanvas ? new ChromeTitleRenderer(els.chromeCanvas) : null;

    this.bindEvents();
  }

  get buildupBars() {
    return Math.max(4, Number(this.config.buildupBars) || 28);
  }

  get titleHoldMs() {
    return Math.max(0, Number(this.config.titleHoldMs) || 950);
  }

  // The crawl is exactly as long as the build-up cue, less the held beat before the title.
  get crawlSeconds() {
    return Math.max(10, this.music.buildupSeconds(this.buildupBars) - this.titleHoldMs / 1000);
  }

  bindEvents() {
    const {
      overlay, crawlTrack, pressStage, btnPause, btnTitle, btnSkip, btnStart, btnReplay, btnToolbarReplay,
    } = this.els;

    if (!overlay) return;

    // The crawl finishes ("You are..." fades out) a held beat before the cue resolves. The score calls the
    // title in on its downbeat; this timer only stands in when there is no audio clock to do it.
    if (crawlTrack) {
      crawlTrack.addEventListener('animationend', (ev) => {
        if (this.phase === 'crawl' && ev.target === crawlTrack) {
          this.clearFallbackTimer();
          this.beatTimer = setTimeout(() => {
            if (this.phase === 'crawl' && !this.paused) {
              this.showTitleNow();
            }
          }, this.titleHoldMs + (this.music.isRunning() ? 600 : 0));
        }
      });
    }

    // PRESS START: the one gesture. It starts the score and the crawl together.
    pressStage?.addEventListener('click', () => this.pressStart());

    // Clicking the sunrise backdrop/crawl advances cleanly to the title screen (but a double-click on
    // PRESS START must not skip the crawl it has just begun).
    overlay.addEventListener('click', (ev) => {
      if (ev.target.closest('button, a')) return;
      this.music.unlock();
      const guardMs = Math.max(0, Number(this.config.pressGuardMs) || 1200);
      if (this.phase === 'crawl' && performance.now() - this.crawlStartedAt > guardMs) {
        this.showTitleNow();
      }
    });

    btnPause?.addEventListener('click', () => this.togglePause());
    btnTitle?.addEventListener('click', () => {
      this.music.unlock();
      this.showTitleNow();
    });
    btnSkip?.addEventListener('click', () => {
      this.music.unlock();
      this.dismiss();
    });
    btnStart?.addEventListener('click', () => {
      this.music.unlock();
      this.dismiss();
    });
    btnReplay?.addEventListener('click', () => {
      this.music.unlock();
      this.startCrawl();
    });
    btnToolbarReplay?.addEventListener('click', () => {
      this.music.unlock();
      this.replay();
    });

    // Subtle chapter jump strip on the title card (highlights saved progress in localStorage)
    const pills = overlay.querySelectorAll('[data-act-jump]');
    let hasAct2 = false;
    let hasAct3 = false;
    try {
      hasAct2 = Boolean(localStorage.getItem('arm.act1.handoff'));
      hasAct3 = Boolean(localStorage.getItem('arm.act2.result'));
    } catch (_) { /* storage optional */ }
    pills.forEach((pill) => {
      const act = pill.dataset.actJump;
      if ((act === '2' && hasAct2) || (act === '3' && hasAct3)) {
        pill.classList.add('has-save');
        pill.title = 'Saved progress available';
      }
      pill.addEventListener('click', (ev) => {
        if (act === '1') {
          this.music.unlock();
          this.dismiss();
          return;
        }
        const href = pill.getAttribute('href');
        if (!href) return;
        ev.preventDefault();
        if (pill.dataset.jumping) return;
        pill.dataset.jumping = '1';
        // Act 3 is a built bundle that may not exist on a fresh checkout: ask before leaving.
        reachable(href).then((ok) => {
          delete pill.dataset.jumping;
          if (!ok) {
            pill.classList.add('is-unavailable');
            pill.setAttribute('aria-disabled', 'true');
            pill.title = pill.dataset.missingTitle || '';
            return;
          }
          const tone = act === '3' ? 'daylight' : 'dusk';
          try { sessionStorage.setItem('arm.transition', tone); } catch (_) {}
          const curtain = document.getElementById('act-curtain');
          if (this.reducedMotion || !curtain) {
            window.location.href = href;
            return;
          }
          this.music.fadeOut?.(400);
          curtain.dataset.tone = tone;
          curtain.classList.add('is-visible');
          setTimeout(() => { window.location.href = href; }, 420);
        });
      });
    });

    window.addEventListener('keydown', (ev) => {
      if (this.phase === 'done' || overlay.hidden) return;
      if (this.phase === 'press') {
        // Any key starts it (the button's own Enter/Space click is left to the button).
        if (MODIFIER_KEYS.has(ev.key) || ev.ctrlKey || ev.metaKey || ev.altKey) return;
        if ((ev.key === 'Enter' || ev.key === ' ') && ev.target === pressStage) return;
        ev.preventDefault();
        this.pressStart();
        return;
      }
      if (ev.key === 'Escape') {
        ev.preventDefault();
        this.music.unlock();
        this.dismiss();
      } else if (ev.key === ' ' && this.phase === 'crawl') {
        ev.preventDefault();
        this.music.unlock();
        // A held or repeated key from PRESS START must not skip the crawl it has just begun.
        const guardMs = Math.max(0, Number(this.config.pressGuardMs) || 1200);
        if (!ev.repeat && performance.now() - this.crawlStartedAt > guardMs) this.showTitleNow();
      } else if (ev.key === 'Enter' && this.phase === 'title') {
        ev.preventDefault();
        this.music.unlock();
        this.dismiss();
      }
    });

    // A hidden tab holds the crawl and its cue together, so they come back still in step.
    document.addEventListener('visibilitychange', () => {
      if (this.phase !== 'crawl') return;
      if (document.hidden && !this.paused) {
        this.autoPaused = true;
        this.togglePause();
      } else if (!document.hidden && this.paused && this.autoPaused) {
        this.togglePause();
      }
    });
  }

  boot() {
    const { overlay, pressStage } = this.els;
    if (!overlay) {
      this.phase = 'done';
      this.onEnterGame?.();
      return;
    }

    const params = new URLSearchParams(window.location.search);
    if (params.get('skipIntro') === '1') {
      overlay.hidden = true;
      this.phase = 'done';
      this.onEnterGame?.();
      return;
    }

    // Wait on the PRESS START card: nothing moves and nothing plays until the one gesture.
    this.phase = 'press';
    overlay.hidden = false;
    overlay.dataset.phase = 'press';
    this.music.standby();
    this.els.crawlStage?.setAttribute('aria-hidden', 'true');
    this.els.titleStage?.setAttribute('aria-hidden', 'true');
    pressStage?.focus?.({ preventScroll: true });
  }

  pressStart() {
    if (this.phase !== 'press') return;
    this.music.unlock(); // inside the gesture: the score is audible from the first frame of the crawl
    this.startCrawl();
  }

  clearFallbackTimer() {
    if (this.fallbackTimer !== null) {
      clearTimeout(this.fallbackTimer);
      this.fallbackTimer = null;
    }
    if (this.beatTimer !== null) {
      clearTimeout(this.beatTimer);
      this.beatTimer = null;
    }
  }

  startCrawl() {
    const { overlay, crawlStage, titleStage, crawlTrack, btnPause, btnTitle } = this.els;
    if (!overlay) return;
    this.clearFallbackTimer();
    this.phase = 'crawl';
    this.paused = false;
    this.autoPaused = false;
    this.crawlStartedAt = performance.now();
    this.music.setPaused(false);

    overlay.removeAttribute('data-closing');
    overlay.hidden = false;
    overlay.dataset.phase = 'crawl';
    overlay.classList.remove('is-paused');

    if (btnPause) {
      btnPause.textContent = 'Pause';
      btnPause.classList.remove('hidden');
    }
    if (btnTitle) {
      btnTitle.classList.remove('hidden');
    }

    crawlStage?.setAttribute('aria-hidden', 'false');
    titleStage?.setAttribute('aria-hidden', 'true');

    // Restart CSS animation cleanly, lasting exactly as long as the cue under it
    const crawlSeconds = this.crawlSeconds;
    if (crawlTrack) {
      crawlTrack.style.setProperty('--crawl-seconds', `${crawlSeconds.toFixed(3)}s`);
      crawlTrack.classList.remove('is-running');
      void crawlTrack.offsetWidth;
      crawlTrack.classList.add('is-running');
    }

    this.chromeTitle?.stop();
    // The slow build-up cue starts with the crawl and calls the title in on the downbeat it resolves on.
    this.music.startBuildup(this.buildupBars, () => {
      if (this.phase === 'crawl' && !this.paused) this.showTitleNow();
    });

    // If there is no audio clock at all (and so no cue to call the title), a timer does it. Reduced-motion
    // users read the static crawl and click "Title Card" or wait safely.
    if (!this.reducedMotion) {
      this.fallbackTimer = setTimeout(() => {
        if (this.phase === 'crawl' && !this.paused) {
          this.showTitleNow();
        }
      }, (crawlSeconds * 1000) + this.titleHoldMs + 1500);
    }
  }

  togglePause() {
    const { overlay, btnPause } = this.els;
    if (!overlay || this.phase === 'done' || this.phase === 'press') return;
    this.paused = !this.paused;
    if (!this.paused) this.autoPaused = false;
    overlay.classList.toggle('is-paused', this.paused);
    this.chromeTitle?.setPaused(this.paused);
    this.music.setPaused(this.paused); // the cue holds with the crawl, so they stay in step
    if (btnPause) {
      btnPause.textContent = this.paused ? 'Play' : 'Pause';
    }
    if (this.paused) {
      this.clearFallbackTimer();
    }
  }

  showTitleNow() {
    const { overlay, crawlStage, titleStage, btnPause, btnTitle, btnStart } = this.els;
    if (!overlay || this.phase === 'done' || this.phase === 'title') return;
    this.clearFallbackTimer();
    this.phase = 'title';
    this.paused = false;
    this.autoPaused = false;
    overlay.classList.remove('is-paused');
    overlay.dataset.phase = 'title';
    this.music.setPaused(false);

    crawlStage?.setAttribute('aria-hidden', 'true');
    titleStage?.setAttribute('aria-hidden', 'false');
    btnPause?.classList.add('hidden');
    btnTitle?.classList.add('hidden');

    // Restart 16-bit chrome title reveal + animated pixel sheen & starburst sun glint
    if (titleStage) {
      titleStage.classList.remove('is-revealed');
      void titleStage.offsetWidth;
      titleStage.classList.add('is-revealed');
    }
    this.chromeTitle?.setPaused(false);
    this.chromeTitle?.start();

    // The title theme. If the cue has just resolved into it, this is already sounding and nothing is replayed;
    // if the crawl was cut short, the theme starts here.
    this.music.enterTitleTheme();
    setTimeout(() => {
      if (this.phase === 'title') btnStart?.focus?.();
    }, 350);
  }

  replay() {
    this.startCrawl();
  }

  async dismiss() {
    const { overlay } = this.els;
    if (!overlay || this.phase === 'done') return;
    this.clearFallbackTimer();
    this.chromeTitle?.stop();
    this.phase = 'done';
    this.music.setPaused(false);

    if (canTransitionDisplay()) {
      overlay.hidden = true;
    } else {
      overlay.setAttribute('data-closing', '');
    }

    // Switch soundtrack to Act 1 immediately and unlock Web Audio inside this user gesture
    this.onEnterGame?.();
    this.music.unlock();

    const anims = overlay.getAnimations ? overlay.getAnimations() : [];
    if (anims.length > 0) {
      await Promise.race([
        Promise.allSettled(anims.map((a) => a.finished)),
        new Promise((r) => setTimeout(r, 900)),
      ]);
    }

    if (overlay.hasAttribute('data-closing')) {
      overlay.removeAttribute('data-closing');
      overlay.hidden = true;
    }
  }
}
