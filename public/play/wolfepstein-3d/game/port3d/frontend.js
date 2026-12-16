// frontend.js: task 214, the front end, plus unified difficulty & operation briefing UI.
//   title       Wolfepstein 3D · A SECRET 3RD THING GAME · PRESS ANY KEY OR BUTTON
//   content     fiction, parody, nobody real
//   cold open   the cold-open slot of assets/video/manifest.js, if it has a video (Luke, 2026-11-26)
//   difficulty  tactical briefing overlay (showDifficulty / hideDifficulty) driven by index.html's opening === 'difficulty'
//   video       assets/video/halo_jump.mp4 if it is there (task 222), Esc / Space / pad button skips
//   end         after the stats screen: END OF LEVEL 1, the link, the credits
// The cards are DOM overlays, not WebGL. They stand in for the canvas title drop.js draws; the
// storm keeps going underneath. index.html holds the opening on 'frontend' until done() fires.
// Flags: #skip and #selftest never see a card; #frontend=off is the explicit switch; any other
// flag (nodrop, finale, boss, fxdemo, floor ...) is a test link and skips them too, unless
// #frontend=on says otherwise. PortFrontend.current.test drives the cards for selftest.js.
//
// Playtest 8 (Jamie and Luke, 00:31-02:27): the whole front end is one of the elves' spy monitors, a dated green CRT.
//   * The title is one word, Wolfepstein, in red blackletter (the hand of Luke's CONTINUE? card), a crisp 3D beside it;
//     every other word on every card is phosphor green terminal type under scanlines. A sniper's reticle stands over it.
//   * A key on the title redacts it: a black bar slams over the second half of the word (sfx.stamp), then the two
//     halves are thrown apart and the content card comes up, REDACT s after the key. The card is still 'title' until then.
//   * The content card and the difficulty select are the same monitor: bracketed headers, a bezel, the picked
//     difficulty lit in phosphor.
// The two typefaces are in this file (FONTS, at the bottom) so the look does not depend on what the machine has or on
// the network; without them the stacks fall back to a local blackletter and the system's monospace.
window.PortFrontend = (function () {
  'use strict';

  // Every word on the cards. Jamie: rewrite any of it here.
  const COPY = {
    titleParts: ['Wolf', 'epstein', '3D'],   // one word, set in two halves (the key press redacts the second), and what stands beside it
    get title() { return this.titleParts[0] + this.titleParts[1] + ' ' + this.titleParts[2]; },   // 'Wolfepstein 3D': the same words in a row
    titleFile: '[ NORTH POLE SPECIAL ACTIVITIES // FILE 01 · LITTLE ST. NICK ]',
    studio: 'A SECRET 3RD THING GAME',
    press: 'PRESS ANY KEY OR BUTTON',
    termHead: '[ CLASSIFIED BRIEFING // NORTH POLE OPS ]',   // the header of the content card and of the difficulty select
    termId: 'ELFCOM-7 · EYES ONLY',
    contentHead: 'BEFORE WE BEGIN',
    content: [
      'THIS IS A WORK OF FICTION. IT IS ALSO A PARODY.',
      'EVERY CHARACTER IN IT IS INVENTED. NO REAL PERSON IS DEPICTED.',
      'THE ISLAND IS NOT ON ANY CHART. THE GUEST LIST WAS MADE UP, THEN CHECKED TWICE.',
      'THE NORTH POLE DOES NOT COMMENT ON ONGOING OPERATIONS.',
    ],
    diffSub: 'OPERATION: LITTLE ST. NICK // SELECT DIFFICULTY',
    diffHead: 'HOW HAVE YOU BEEN THIS YEAR?',
    videoSkip: 'ESC · SKIP',
    endFile: '[ OPERATION REPORT // STAGE 01 COMPLETE ]',
    endHead: 'END OF LEVEL 1',
    endLines: ['THAT WAS THE BOAT. THE ISLAND IS STILL STANDING.', 'WANT MORE LEVELS, MORE GAMES, AND UPDATES? SIGN UP FOR OUR EMAIL — WE PROMISE NOT TO SPAM YOU.'],
    linkLead: 'MORE LEVELS, GAMES & UPDATES (NO SPAM)',
    linkText: 'secret3rdthing.co',
    linkHref: 'https://secret3rdthing.co',
    creditsHead: 'MADE BY',
    credits: [
      'SECRET 3RD THING',
    ],
    endBack: 'ESC · BACK TO YOUR RESULTS',
  };
  const VIDEO = 'assets/video/halo_jump.mp4';
  const PROBE_MS = 6000;   // a missing file is an error event within a frame or two; this only stops a load that hangs
  const DWELL = .35;       // a card ignores input this long, so one press cannot clear two cards
  const REDACT = .65;      // s from the key on the title to the content card: the bar's slam, a beat, the split (the CSS below keeps the same clock)
  const STATS_HOLD = 1.5, STATS_AUTO = 20;   // seconds of stats before the prompt, and before the end card comes up by itself
  const PLAIN = new Set(['frontend', 'res']);   // flags that are not test links

  const DIFF_PILLS = {
    nice: ['4 COOKIES', 'LIGHT PATROLS'],
    naughty: ['2 COOKIES', 'STANDARD OPS'],
    court: ['1 COOKIE', 'MAXIMUM THREAT'],
  };

  function wanted(search, hash) {
    const q = new URLSearchParams(String(search || '').replace(/^\?/, '')), h = new URLSearchParams(String(hash || '').replace(/^#/, ''));
    const has = k => q.has(k) || h.has(k);
    if (has('skip') || has('selftest')) return false;
    if (has('frontend')) return (q.get('frontend') ?? h.get('frontend')) !== 'off';
    return ![...q.keys(), ...h.keys()].some(k => k && !PLAIN.has(k));
  }

  // The reticle over the title: a scope's ring and its graduations (they turn, slowly), the posts, the hairs with their
  // mil dots, a range ladder, and the one red dot. Drawn in currentColor, so it is whatever phosphor the card is.
  const SCOPE_SVG = `<svg class="fe-scope" viewBox="0 0 120 120" aria-hidden="true">
    <circle cx="60" cy="60" r="53" fill="rgba(2,14,8,.5)" stroke="currentColor" stroke-width="2.6"/>
    <circle class="fe-scope-ticks" cx="60" cy="60" r="47.5" fill="none" stroke="currentColor" stroke-width="4" stroke-dasharray="1.2 7.09" opacity=".85"/>
    <circle cx="60" cy="60" r="31" fill="none" stroke="currentColor" stroke-width=".9" opacity=".5"/>
    <circle cx="60" cy="60" r="11" fill="none" stroke="currentColor" stroke-width="1.3"/>
    <path d="M60 1v25M60 94v25M1 60h25M94 60h25" stroke="currentColor" stroke-width="4.4"/>
    <path d="M60 26v27M60 67v27M26 60h27M67 60h27" stroke="currentColor" stroke-width="1.2"/>
    <g fill="currentColor"><circle cx="60" cy="33" r="1.7"/><circle cx="60" cy="41" r="1.7"/><circle cx="60" cy="79" r="1.7"/><circle cx="60" cy="87" r="1.7"/>
      <circle cx="33" cy="60" r="1.7"/><circle cx="41" cy="60" r="1.7"/><circle cx="79" cy="60" r="1.7"/><circle cx="87" cy="60" r="1.7"/></g>
    <path d="M66 73h7M66 79h10M66 85h13" stroke="currentColor" stroke-width="1" opacity=".75"/>
    <circle cx="60" cy="60" r="2.4" fill="#ff2a1a"/>
  </svg>`;

  // The palette, once: --fe-p the lit phosphor, --fe-p2 its body, --fe-dim what is printed faint, --fe-line a rule.
  const CSS = `
    #frontend, #frontend-diff, #frontend-skip {
      --fe-p: #52ff88; --fe-p2: #38d868; --fe-dim: #2a9d58; --fe-line: #1c6e40; --fe-ink: #02140a; --fe-red: #f2200c;
      --fe-mono: 'FE Terminal', 'VT323', 'Lucida Console', Consolas, 'Courier New', monospace;
      --fe-black: 'FE Blackletter', 'UnifrakturCook', 'Old English Text MT', 'Engravers Old English BT', Luminari, Georgia, serif;
      --fe-doom: 'FE Doom', Impact, Haettenschweiler, 'Arial Narrow Bold', sans-serif;
      --fe-glow: 0 0 6px rgba(82, 255, 136, .55), 0 0 18px rgba(56, 216, 104, .28);
      --fe-lines: repeating-linear-gradient(0deg, rgba(0, 0, 0, .36) 0, rgba(0, 0, 0, .36) 1px, transparent 1px, transparent 3px),
        repeating-linear-gradient(90deg, rgba(82, 255, 136, .03) 0, rgba(82, 255, 136, .03) 1px, transparent 1px, transparent 3px);
      --fe-tube: linear-gradient(180deg, rgba(5, 30, 16, .95) 0%, rgba(2, 14, 8, .98) 100%);
      --fe-bezel: inset 0 0 0 1px rgba(82, 255, 136, .12), inset 0 0 70px rgba(56, 216, 104, .1), 0 0 0 7px #07140d, 0 0 0 9px #17362a,
        0 0 36px rgba(56, 216, 104, .22), 0 26px 70px rgba(0, 0, 0, .85);
    }
    #frontend { position: fixed; inset: 0; z-index: 20; display: none; align-items: center; justify-content: center; text-align: center;
      background: transparent; color: var(--fe-p); font: 400 18px/1.3 var(--fe-mono); letter-spacing: .1em; text-shadow: var(--fe-glow);
      cursor: default; user-select: none; overflow: hidden; }
    #frontend.fe-solid { background: radial-gradient(ellipse at 50% 44%, #062414 0%, #03120a 55%, #010604 100%); }
    #frontend.fe-hint { background: none; pointer-events: none; align-items: flex-end; }
    /* the glass: the storm seen through a green tube on the title, the tube's dark corners on the solid cards */
    #frontend[data-card="title"]::before {
      content: ''; position: absolute; inset: 0; pointer-events: none;
      background: radial-gradient(ellipse 70% 62% at 50% 46%, rgba(2, 16, 9, .34) 0%, rgba(2, 12, 7, .56) 48%, rgba(1, 8, 4, .84) 78%, rgba(0, 3, 1, .96) 100%);
    }
    #frontend[data-card="content"]::before, #frontend[data-card="end"]::before {
      content: ''; position: absolute; inset: 0; pointer-events: none;
      background: radial-gradient(ellipse at 50% 46%, rgba(0, 0, 0, 0) 38%, rgba(0, 4, 2, .5) 78%, rgba(0, 0, 0, .92) 100%);
    }
    /* the scanlines, over the type as well as the glass */
    #frontend[data-card="title"]::after, #frontend[data-card="content"]::after, #frontend[data-card="end"]::after {
      content: ''; position: absolute; inset: 0; pointer-events: none; z-index: 2; background: var(--fe-lines);
    }
    /* the refresh band that rolls down the tube */
    .fe-roll { position: absolute; left: 0; right: 0; top: 0; height: 24vh; pointer-events: none; z-index: 2; will-change: transform;
      background: linear-gradient(180deg, rgba(82, 255, 136, 0), rgba(82, 255, 136, .05) 44%, rgba(82, 255, 136, .1) 50%, rgba(82, 255, 136, 0));
      animation: fe-roll 6.5s linear infinite; }
    #frontend.fe-hint .fe-roll { display: none; }
    #frontend .fe-box { position: relative; z-index: 1; max-width: min(900px, 92vw); padding: 4vh 4vw;
      animation: fe-enter 240ms cubic-bezier(.2, .9, .3, 1) both, fe-flicker 5.5s linear 400ms infinite; }
    #frontend .fe-wide { max-width: min(1280px, 96vw); padding: 3vh 3vw; }
    #frontend .fe-eyebrow { display: inline-flex; align-items: center; justify-content: center; gap: .7em; margin-bottom: 1.6vh;
      font-size: clamp(13px, 1.5vw, 20px); letter-spacing: .16em; color: var(--fe-p2); text-transform: uppercase; }
    #frontend .fe-eyebrow i { flex: none; width: .5em; height: .5em; background: #ff2a1a; box-shadow: 0 0 8px #ff4054; animation: fe-blink 1.1s steps(2, jump-none) infinite; }
    #frontend .fe-scope { display: block; margin: 0 auto .6vh; width: clamp(54px, 6.8vw, 94px); height: auto; aspect-ratio: 1; color: var(--fe-p);
      filter: drop-shadow(0 0 4px rgba(82, 255, 136, .75)) drop-shadow(0 0 14px rgba(56, 216, 104, .35)); }
    #frontend .fe-scope-ticks { transform-box: fill-box; transform-origin: center; animation: fe-spin 50s linear infinite; }
    #frontend .fe-sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; pointer-events: none; }
    /* the title: Option A 1993 DOOM-chrome WOLFEPSTEIN 3D emblem, split into two redaction halves over the CRT */
    #frontend .fe-title {
      position: relative; display: block; margin: .4vh auto 0;
      width: min(84vw, 760px, 86vh); aspect-ratio: 1343 / 653;
      filter: drop-shadow(0 12px 28px rgba(0, 0, 0, .92)) drop-shadow(0 0 28px rgba(70, 165, 255, .24));
    }
    #frontend .fe-t-l, #frontend .fe-t-r, #frontend .fe-t-red { position: absolute; inset: 0; display: block; }
    #frontend .fe-t-l { clip-path: polygon(0% 0%, 41.7% 0%, 41.7% 57.5%, 38.2% 57.5%, 38.2% 100%, 0% 100%); }
    #frontend .fe-t-r { clip-path: polygon(41.7% 0%, 100% 0%, 100% 100%, 38.2% 100%, 38.2% 57.5%, 41.7% 57.5%); }
    #frontend .fe-t-3d { display: none; }
    #frontend .fe-logo-img { display: block; width: 100%; height: 100%; object-fit: contain; pointer-events: none; user-select: none; -webkit-user-drag: none; }
    /* the redaction bar: nothing until a key, then the second half of the upper word is under it */
    #frontend .fe-bar { position: absolute; left: 41.2%; right: 1.4%; top: 4.5%; height: 54%; background: #000;
      transform: scaleX(0); transform-origin: 0 50%; box-shadow: 0 0 0 2px rgba(82, 255, 136, .28), 8px 10px 0 rgba(0, 0, 0, .85); }
    #frontend .fe-t-r::before { content: ''; position: absolute; left: 41.7%; top: 3%; height: 55%; width: 4px; background: #eafff1;
      box-shadow: 0 0 14px #52ff88; opacity: 0; pointer-events: none; z-index: 2; }
    #frontend .fe-redact .fe-bar { animation: fe-slam 110ms cubic-bezier(.2, .9, .25, 1) forwards; }
    #frontend .fe-redact .fe-title { animation: fe-jolt 190ms steps(4, jump-none) 95ms; }
    #frontend .fe-redact .fe-t-r::before { animation: fe-seam 130ms linear 300ms; }
    #frontend .fe-redact .fe-t-l { animation: fe-split-l 300ms cubic-bezier(.55, 0, .9, .35) 350ms forwards; }
    #frontend .fe-redact .fe-t-r { animation: fe-split-r 300ms cubic-bezier(.55, 0, .9, .35) 350ms forwards; }
    #frontend .fe-redact .fe-eyebrow, #frontend .fe-redact .fe-scope, #frontend .fe-redact .fe-studio, #frontend .fe-redact .fe-press {
      animation: fe-out 150ms linear 290ms forwards; }
    #frontend .fe-studio { margin-top: 1.2vh; font-size: clamp(15px, 1.9vw, 26px); letter-spacing: .3em; color: var(--fe-p2); }
    #frontend .fe-studio::before { content: '// '; color: var(--fe-dim); }
    #frontend .fe-press {
      margin-top: 5.6vh; display: inline-block; padding: .3em 1.1em;
      font-size: clamp(16px, 2.1vw, 28px); letter-spacing: .2em; color: var(--fe-p);
      background: rgba(3, 20, 11, .74); border: 1px solid var(--fe-p2);
      box-shadow: inset 0 0 14px rgba(82, 255, 136, .12), 0 0 16px rgba(56, 216, 104, .22);
    }
    #frontend .fe-press::before { content: '> '; color: var(--fe-p2); }
    #frontend .fe-cursor { display: inline-block; width: .55em; height: .95em; margin-left: .3em; vertical-align: -.12em; background: currentColor;
      box-shadow: 0 0 8px rgba(82, 255, 136, .7); animation: fe-blink 1s steps(2, jump-none) infinite; }
    #frontend.fe-hint .fe-press { margin: 0 0 2.4vh; font-size: clamp(14px, 1.7vw, 22px); letter-spacing: .18em; }
    /* the monitor (content and end cards) */
    #frontend .fe-frame {
      position: relative; background: var(--fe-tube); border: 2px solid var(--fe-p2); border-radius: 10px;
      padding: clamp(22px, 4vh, 44px) clamp(22px, 4.4vw, 56px); box-shadow: var(--fe-bezel);
    }
    #frontend .fe-frame::before, #frontend .fe-frame::after {
      content: ''; position: absolute; width: 16px; height: 16px; pointer-events: none; border-color: var(--fe-p); border-style: solid;
    }
    #frontend .fe-frame::before { left: 9px; top: 9px; border-width: 2px 0 0 2px; }
    #frontend .fe-frame::after { right: 9px; bottom: 9px; border-width: 0 2px 2px 0; }
    #frontend .fe-term { text-align: left; width: min(820px, 88vw); }
    #frontend .fe-termbar { display: flex; flex-wrap: wrap; justify-content: space-between; gap: .2em 1.4em; padding-bottom: .5em; margin-bottom: 1.1em;
      border-bottom: 1px dashed var(--fe-line); font-size: clamp(13px, 1.45vw, 19px); letter-spacing: .14em; color: var(--fe-p2); }
    #frontend .fe-termbar span + span { color: var(--fe-dim); }
    #frontend .fe-head {
      font-family: var(--fe-doom); font-weight: 900; font-size: clamp(2.1rem, 1.35rem + 2.6vw, 3.6rem);
      letter-spacing: .06em; line-height: 1.04; text-transform: uppercase; text-wrap: balance;
      background: linear-gradient(180deg, #ffffff 0%, #bfeaff 24%, #5ea6cf 49%, #12263a 53%, #7cb7d8 78%, #1d354c 100%);
      -webkit-background-clip: text; background-clip: text; color: transparent;
      -webkit-text-stroke: 1px #06101a;
      filter: drop-shadow(0 .05em 0 #07101a) drop-shadow(0 .1em .24em rgba(0, 0, 0, .9)) drop-shadow(0 0 .35em rgba(80, 175, 255, .28));
    }
    #frontend .fe-rule { height: 0; margin: 1.4vh 0 2vh; border-top: 1px solid var(--fe-p2); box-shadow: 0 0 8px rgba(82, 255, 136, .5); }
    #frontend p { margin: 1.1vh 0; font-size: clamp(1rem, .78rem + .85vw, 1.45rem); line-height: 1.38; color: #b9ffd0; font-weight: 400; letter-spacing: .08em; }
    /* the briefing prints a line at a time */
    #frontend .fe-term p { padding-left: 1.5em; text-indent: -1.5em; animation: fe-type 1ms steps(1) both; animation-delay: calc(var(--i, 0) * 110ms + 200ms); }
    #frontend .fe-term p::before { content: '> '; color: var(--fe-p2); }
    #frontend .fe-term .fe-press { margin-top: 3.2vh; }
    #frontend .fe-big { font-size: clamp(2.25rem, 1.5rem + 3.2vw, 5.2rem); letter-spacing: .1em; line-height: 1; color: var(--fe-p);
      text-shadow: 0 0 10px rgba(82, 255, 136, .85), 0 0 34px rgba(56, 216, 104, .45); }
    #frontend .fe-end-title { position: relative; margin: 0 auto .6vh; line-height: 1; }
    #frontend .fe-end-logo {
      display: block; margin: 0 auto; width: min(64vw, 520px, 52vh); height: auto; pointer-events: none; user-select: none;
      filter: drop-shadow(0 8px 22px rgba(0, 0, 0, .92)) drop-shadow(0 0 22px rgba(70, 165, 255, .2));
    }
    #frontend .fe-dim { color: var(--fe-dim); font-size: clamp(13px, 1.4vw, 18px); letter-spacing: .26em; margin-top: 2.6vh; }
    #frontend a, #frontend .fe-link-plain {
      display: inline-block; margin-top: 1vh; padding: .25em 1em;
      border: 1px solid var(--fe-p); background: rgba(82, 255, 136, .08); color: var(--fe-p);
      font-size: clamp(18px, 2.5vw, 32px); letter-spacing: .08em; text-decoration: none;
      box-shadow: 0 0 18px rgba(56, 216, 104, .25);
    }
    #frontend a {
      cursor: pointer;
      transition: transform 120ms ease, background 120ms ease, color 120ms ease;
    }
    #frontend a::before, #frontend .fe-link-plain::before { content: '[ '; } #frontend a::after, #frontend .fe-link-plain::after { content: ' ]'; }
    #frontend a:hover, #frontend a:focus-visible {
      outline: 2px solid var(--fe-p); outline-offset: 2px; background: var(--fe-p); color: var(--fe-ink); text-shadow: none; transform: translateY(-1px);
    }
    #frontend .fe-credits { display: flex; flex-wrap: wrap; justify-content: center; gap: 10px 28px; margin-top: 1.2vh; }
    #frontend .fe-name { font-size: clamp(16px, 2vw, 26px); color: #d6ffe4; letter-spacing: .16em; }
    #frontend .fe-back { margin-top: 3vh; font-size: clamp(13px, 1.3vw, 17px); color: var(--fe-dim); letter-spacing: .18em; }
    #frontend-video { position: fixed; left: 0; top: 0; width: 100vw; height: 100vh; background: #000; object-fit: contain; z-index: 21; }
    #frontend-skip { position: fixed; right: 20px; bottom: 18px; z-index: 22; color: var(--fe-p); font: 400 17px/1.2 var(--fe-mono); letter-spacing: .16em;
      padding: 3px 12px; background: rgba(2, 14, 8, .78); border: 1px solid var(--fe-p2); text-shadow: var(--fe-glow); pointer-events: none; }
    body.fe-cards #hud, body.fe-cards #rain-audio, body.fe-prompt #rain-audio, body.fe-diff #hud, body.fe-diff #rain-audio { visibility: hidden; }

    /* Unified Difficulty & Operation Briefing Overlay: the same monitor */
    #frontend-diff {
      position: fixed; inset: 0; z-index: 19; display: none; overflow-y: auto;
      padding: clamp(18px, 3.4vh, 36px) clamp(14px, 3vw, 36px);
      background: radial-gradient(ellipse at 50% 42%, rgba(4, 26, 14, .76) 0%, rgba(2, 14, 8, .9) 60%, rgba(0, 5, 2, .97) 100%);
      backdrop-filter: blur(3px) saturate(.55); -webkit-backdrop-filter: blur(3px) saturate(.55);
      color: var(--fe-p); font: 400 17px/1.3 var(--fe-mono); letter-spacing: .08em; text-shadow: var(--fe-glow); user-select: none;
    }
    #frontend-diff.open { display: flex; }
    #frontend-diff::after { content: ''; position: fixed; inset: 0; pointer-events: none; z-index: 3; background: var(--fe-lines); }
    #frontend-diff .fe-roll { position: fixed; z-index: 3; }
    #frontend-diff .fd-shell {
      position: relative; margin: auto; width: min(1060px, 100%);
      display: flex; flex-direction: column; align-items: center; gap: clamp(12px, 2.2vh, 22px);
      padding: clamp(16px, 3vh, 30px) clamp(16px, 2.6vw, 34px);
      background: var(--fe-tube); border: 2px solid var(--fe-p2); border-radius: 10px; box-shadow: var(--fe-bezel);
      animation: fe-enter 240ms cubic-bezier(.2, .9, .3, 1) both, fe-flicker 5.5s linear 400ms infinite;
    }
    #frontend-diff .fd-shell::before, #frontend-diff .fd-shell::after {
      content: ''; position: absolute; width: 16px; height: 16px; pointer-events: none; border-color: var(--fe-p); border-style: solid;
    }
    #frontend-diff .fd-shell::before { left: 9px; top: 9px; border-width: 2px 0 0 2px; }
    #frontend-diff .fd-shell::after { right: 9px; bottom: 9px; border-width: 0 2px 2px 0; }
    #frontend-diff .fd-header { text-align: left; width: 100%; }
    #frontend-diff .fd-eyebrow {
      display: flex; flex-wrap: wrap; align-items: center; gap: .2em .7em; padding-bottom: .5em; margin-bottom: .7em;
      border-bottom: 1px dashed var(--fe-line); font-size: clamp(13px, 1.45vw, 19px); letter-spacing: .14em; color: var(--fe-p2);
    }
    #frontend-diff .fd-eyebrow i { flex: none; width: .5em; height: .5em; background: #ff2a1a; box-shadow: 0 0 8px #ff4054; display: inline-block; animation: fe-blink 1.1s steps(2, jump-none) infinite; }
    #frontend-diff .fd-eyebrow b { margin-left: auto; font-weight: 400; color: var(--fe-dim); }
    #frontend-diff .fd-title {
      margin: 0; font-family: var(--fe-doom); font-weight: 900; font-size: clamp(1.95rem, 1.2rem + 2.5vw, 3.4rem);
      letter-spacing: .055em; line-height: 1.04; text-transform: uppercase; text-wrap: balance;
      background: linear-gradient(180deg, #ffffff 0%, #bfeaff 24%, #5ea6cf 49%, #12263a 53%, #7cb7d8 78%, #1d354c 100%);
      -webkit-background-clip: text; background-clip: text; color: transparent;
      -webkit-text-stroke: 1px #06101a;
      filter: drop-shadow(0 .05em 0 #07101a) drop-shadow(0 .1em .24em rgba(0, 0, 0, .9)) drop-shadow(0 0 .35em rgba(80, 175, 255, .28));
    }
    #frontend-diff .fd-rule { height: 0; margin: 10px 0 0; border-top: 1px solid var(--fe-p2); box-shadow: 0 0 8px rgba(82, 255, 136, .5); }
    #frontend-diff .fd-grid {
      display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: clamp(10px, 1.8vw, 18px); width: 100%;
    }
    @media (max-width: 760px) { #frontend-diff .fd-grid { grid-template-columns: 1fr; } }
    #frontend-diff .fd-card {
      position: relative; display: flex; flex-direction: column; text-align: left;
      padding: clamp(14px, 2.2vh, 22px) clamp(14px, 1.8vw, 22px);
      background: rgba(3, 18, 10, .82); border: 1px solid var(--fe-line); border-radius: 4px;
      color: #9fe8b8; font: inherit; letter-spacing: inherit; text-shadow: inherit; cursor: pointer;
      transition: transform 140ms ease, border-color 140ms ease, background 140ms ease, box-shadow 140ms ease;
    }
    #frontend-diff .fd-card:hover { border-color: var(--fe-p2); transform: translateY(-2px); background: rgba(8, 36, 20, .9); }
    #frontend-diff .fd-card:focus-visible { outline: 2px solid var(--fe-p); outline-offset: 3px; }
    /* the pick: lit */
    #frontend-diff .fd-card.active {
      border-color: var(--fe-p); color: #d6ffe4;
      background: linear-gradient(180deg, rgba(82, 255, 136, .22), rgba(56, 216, 104, .07));
      box-shadow: 0 0 0 1px var(--fe-p), 0 0 28px rgba(82, 255, 136, .45), inset 0 0 28px rgba(82, 255, 136, .14);
      transform: translateY(-3px);
    }
    #frontend-diff .fd-card.active::before { content: ''; position: absolute; inset: 5px; border: 1px dashed rgba(82, 255, 136, .5); border-radius: 2px; pointer-events: none; }
    #frontend-diff .fd-card-top { display: flex; align-items: center; justify-content: space-between; margin-bottom: 10px; }
    #frontend-diff .fd-tier { font-size: 17px; letter-spacing: .2em; color: var(--fe-p2); padding: 0 8px; border: 1px solid var(--fe-line); background: rgba(2, 12, 7, .7); }
    #frontend-diff .fd-card.active .fd-tier { background: var(--fe-p); border-color: var(--fe-p); color: var(--fe-ink); text-shadow: none; }
    #frontend-diff .fd-tag { font-size: 16px; letter-spacing: .18em; color: var(--fe-p); opacity: 0; transition: opacity 120ms ease; }
    #frontend-diff .fd-tag::before { content: '> '; }
    #frontend-diff .fd-card.active .fd-tag { opacity: 1; }
    #frontend-diff .fd-name {
      font-size: clamp(22px, 2.5vw, 32px); letter-spacing: .06em; line-height: 1.05; color: #b9ffd0; text-transform: uppercase;
      min-height: 2.1em; display: flex; align-items: flex-start;
    }
    #frontend-diff .fd-card.active .fd-name { color: #f2fff6; text-shadow: 0 0 8px rgba(82, 255, 136, .9), 0 0 24px rgba(56, 216, 104, .5); }
    #frontend-diff .fd-blurb { margin: 8px 0 14px; font-size: clamp(15px, 1.5vw, 19px); line-height: 1.3; color: #7fd6a0; flex: 1; }
    #frontend-diff .fd-card.active .fd-blurb { color: #c9ffdc; }
    #frontend-diff .fd-pills { display: flex; flex-wrap: wrap; gap: 6px; padding-top: 10px; border-top: 1px dashed var(--fe-line); }
    #frontend-diff .fd-pill { font-size: 15px; letter-spacing: .12em; padding: 0 7px; background: rgba(2, 12, 7, .7); border: 1px solid var(--fe-line); color: var(--fe-p2); }
    #frontend-diff .fd-card.active .fd-pill { border-color: var(--fe-p2); color: var(--fe-p); }
    #frontend-diff .fd-actions { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 12px; width: 100%; }
    #frontend-diff .fd-btn {
      font: 400 clamp(18px, 1.9vw, 24px)/1.2 var(--fe-mono); letter-spacing: .2em; padding: .35em 1.2em;
      border-radius: 3px; cursor: pointer; text-transform: uppercase;
      transition: transform 120ms ease, background 120ms ease, box-shadow 120ms ease;
    }
    #frontend-diff .fd-btn::before { content: '[ '; } #frontend-diff .fd-btn::after { content: ' ]'; }
    #frontend-diff .fd-btn-primary { background: var(--fe-p); color: var(--fe-ink); border: 1px solid var(--fe-p); text-shadow: none;
      box-shadow: 0 0 22px rgba(82, 255, 136, .45), 0 8px 22px rgba(0, 0, 0, .55); }
    #frontend-diff .fd-btn-primary:hover, #frontend-diff .fd-btn-primary:focus-visible {
      outline: 2px solid #d6ffe4; outline-offset: 2px; background: #b9ffd0; transform: translateY(-1px);
      box-shadow: 0 0 30px rgba(82, 255, 136, .65), 0 10px 24px rgba(0, 0, 0, .65);
    }
    #frontend-diff .fd-btn-secondary { background: rgba(3, 20, 11, .8); color: var(--fe-p); border: 1px solid var(--fe-p2); text-shadow: var(--fe-glow); }
    #frontend-diff .fd-btn-secondary:hover, #frontend-diff .fd-btn-secondary:focus-visible {
      outline: 2px solid var(--fe-p); outline-offset: 2px; background: rgba(82, 255, 136, .16); transform: translateY(-1px);
    }
    #frontend-diff .fd-util {
      display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 8px 10px;
      width: 100%; padding-top: 12px; border-top: 1px dashed var(--fe-line);
    }
    #frontend-diff .fd-util-btn {
      font: 400 16px/1.2 var(--fe-mono); letter-spacing: .14em; padding: 2px 12px; border-radius: 2px;
      background: rgba(2, 12, 7, .75); color: var(--fe-p2); border: 1px solid var(--fe-line); text-shadow: var(--fe-glow); cursor: pointer;
      transition: border-color 120ms ease, background 120ms ease, color 120ms ease;
    }
    #frontend-diff .fd-util-btn:hover, #frontend-diff .fd-util-btn:focus-visible {
      outline: 1px solid var(--fe-p); border-color: var(--fe-p); background: rgba(82, 255, 136, .12); color: var(--fe-p);
    }
    #frontend-diff .fd-util-btn.on { border-color: var(--fe-p2); color: var(--fe-p); }
    #frontend-diff .fd-util-btn.warn { border-color: #ffb347; color: #ffcf8a; text-shadow: 0 0 6px rgba(255, 179, 71, .5); }
    #frontend-diff .fd-hint { font-size: 15px; letter-spacing: .16em; color: var(--fe-dim); text-align: center; }

    @keyframes fe-enter { from { opacity: 0; transform: scaleY(.06); filter: brightness(2.6); } 55% { opacity: 1; transform: scaleY(1.02); filter: brightness(1.5); } to { opacity: 1; transform: none; filter: none; } }
    @keyframes fe-flicker { 0%, 100% { opacity: 1; } 41% { opacity: 1; } 42% { opacity: .88; } 43% { opacity: 1; } 78% { opacity: 1; } 79% { opacity: .93; } 81% { opacity: 1; } }
    @keyframes fe-blink { from { opacity: 1; } to { opacity: 0; } }
    @keyframes fe-roll { from { transform: translateY(-26vh); } to { transform: translateY(104vh); } }
    @keyframes fe-spin { to { transform: rotate(360deg); } }
    @keyframes fe-type { from { opacity: 0; } to { opacity: 1; } }
    @keyframes fe-out { to { opacity: 0; } }
    /* the redaction (REDACT s in all): the slam 0 to 110 ms, the jolt it sends through the word, the cut at 300, the halves gone by 650 */
    @keyframes fe-slam { 0% { transform: scaleX(0) scaleY(1.35); } 72% { transform: scaleX(1.04) scaleY(1.1); } 100% { transform: scaleX(1) scaleY(1); } }
    @keyframes fe-jolt { 0% { transform: translate(-6px, 4px); } 33% { transform: translate(5px, -3px); } 66% { transform: translate(-2px, 1px); } 100% { transform: none; } }
    @keyframes fe-seam { 0% { opacity: 1; } 100% { opacity: 0; } }
    @keyframes fe-split-l { 70% { opacity: 1; } 100% { transform: translate(-62vw, -9vh) rotate(-6deg); opacity: 0; } }
    @keyframes fe-split-r { 70% { opacity: 1; } 100% { transform: translate(62vw, 9vh) rotate(6deg); opacity: 0; } }
    @media (prefers-reduced-motion: reduce) {
      .fe-roll, #frontend .fe-scope-ticks { animation: none; }
      .fe-roll { display: none; }
      #frontend .fe-box, #frontend-diff .fd-shell { animation: fe-type 1ms steps(1) both; }
    }
  `;
  // The two faces, from FONTS (the bottom of this file). font-display: block, and create() asks for both at once, so
  // the title is never seen in the fallback first.
  const fontCss = () => Object.entries(FONTS).map(([name, f]) =>
    `@font-face { font-family: '${name}'; font-style: normal; font-weight: ${f.weight || 400}; font-display: block; src: url(data:font/woff2;base64,${f.woff2}) format('woff2'); }`).join('\n');
  function drawDoomText(ctx, text, x, y, size, opts) {
    const o = opts || {}, px = Math.max(8, Math.round(size));
    const fam = "'FE Doom', Impact, Haettenschweiler, 'Arial Narrow Bold', sans-serif";
    const red = o.theme === 'crimson';
    ctx.save();
    ctx.font = `900 ${px}px ${fam}`;
    ctx.lineJoin = 'miter'; ctx.miterLimit = 2;
    if (o.letterSpacing != null && 'letterSpacing' in ctx) ctx.letterSpacing = (px * o.letterSpacing).toFixed(2) + 'px';
    const args = o.maxWidth ? [text, x, y, o.maxWidth] : [text, x, y];
    ctx.save();
    ctx.shadowColor = red ? 'rgba(255,48,24,.45)' : 'rgba(65,165,255,.32)';
    ctx.shadowBlur = px * .28; ctx.shadowOffsetX = 0; ctx.shadowOffsetY = px * .06;
    ctx.fillStyle = '#000'; ctx.fillText(...args);
    ctx.restore();
    const extrude = red
      ? [[.065, '#0a0202'], [.048, '#2b0908'], [.03, '#4a140d'], [.015, '#682112']]
      : [[.065, '#04080e'], [.048, '#0b1826'], [.032, '#142940'], [.016, '#1f3d59']];
    for (const [d, col] of extrude) {
      ctx.fillStyle = col;
      const dx = px * d * .25, dy = px * d;
      ctx.fillText(...(o.maxWidth ? [text, x + dx, y + dy, o.maxWidth] : [text, x + dx, y + dy]));
    }
    ctx.lineWidth = Math.max(2, px * (red ? .062 : .05));
    ctx.strokeStyle = red ? '#c99b49' : '#06101a';
    ctx.strokeText(...args);
    let top = y - px * .45, bot = y + px * .45;
    if (ctx.textBaseline === 'alphabetic') { top = y - px * .78; bot = y + px * .08; }
    else if (ctx.textBaseline === 'top') { top = y; bot = y + px * .9; }
    const g = ctx.createLinearGradient(0, top, 0, bot);
    if (red) { g.addColorStop(0, '#ff6852'); g.addColorStop(.45, '#d11c24'); g.addColorStop(.55, '#8c0b13'); g.addColorStop(1, '#5a060a'); }
    else { g.addColorStop(0, '#ffffff'); g.addColorStop(.22, '#bfeaff'); g.addColorStop(.49, '#5ea6cf'); g.addColorStop(.53, '#112438'); g.addColorStop(.76, '#7cb7d8'); g.addColorStop(1, '#1a3046'); }
    ctx.fillStyle = g;
    ctx.fillText(...args);
    ctx.lineWidth = Math.max(1, px * .014);
    ctx.strokeStyle = red ? 'rgba(255,224,150,.55)' : 'rgba(225,248,255,.46)';
    ctx.strokeText(...args);
    ctx.restore();
  }
  const ROLL = '<i class="fe-roll"></i>', CURSOR = '<span class="fe-cursor"></span>';
  const esc = s => String(s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
  const asset = p => (window.WE_ASSET_BASE || '') + p;
  // The Christmas Lights String (lights.js) on the end card: how much of Level 1 he lit, bulb by bulb. o.getCompletion()
  // is index.html's lights.snapshot(); without it (or lights.js) the card is as it was.
  function endLights(o) {
    try {
      const snap = o && o.getCompletion && o.getCompletion();
      if (!snap || !window.PortLights || !PortLights.renderHtml) return '';
      return PortLights.renderHtml(snap, {variant: 'end', stagger: true});
    } catch (_) { return ''; }
  }
  const HTML = {
    // Option A 1993 DOOM-chrome lockup, clipped seamlessly into two pieces so .fe-t-l ('WOLF') and .fe-t-r ('EPSTEIN 3D')
    // still tear apart under the redaction bar (.fe-bar) while keeping readable text for selftest & screen readers.
    title: () => {
      const logo = esc(asset('assets/ui/wolfepstein3d_logo_doom.png'));
      return ROLL + `<div class="fe-box fe-wide fe-titlecard">` +
        `<div class="fe-eyebrow"><i></i>${esc(COPY.titleFile)}</div>` +
        SCOPE_SVG +
        `<div class="fe-title"><span class="fe-sr">${esc(COPY.titleParts[0])}${esc(COPY.titleParts[1])} ${esc(COPY.titleParts[2])}</span>` +
          `<span class="fe-t-l" aria-hidden="true"><img class="fe-logo-img" src="${logo}" alt="" width="1343" height="653" fetchpriority="high" decoding="sync"></span>` +
          `<span class="fe-t-r" aria-hidden="true"><span class="fe-t-red"><img class="fe-logo-img" src="${logo}" alt="" width="1343" height="653" fetchpriority="high" decoding="sync"><b class="fe-bar"></b></span><span class="fe-t-3d"></span></span></div>` +
        `<div class="fe-studio">${esc(COPY.studio)}</div>` +
        `<div class="fe-press">${esc(COPY.press)}${CURSOR}</div></div>`;
    },
    content: () => ROLL + `<div class="fe-box fe-frame fe-term">` +
      `<div class="fe-termbar"><span>${esc(COPY.termHead)}</span><span>${esc(COPY.termId)}</span></div>` +
      `<div class="fe-head">${esc(COPY.contentHead)}</div><div class="fe-rule"></div>` +
      COPY.content.map((l, i) => `<p style="--i:${i}">${esc(l)}</p>`).join('') + `<div class="fe-press">${esc(COPY.press)}${CURSOR}</div></div>`,
    // Stats.draw now renders its own unified CRT footer prompt inside the monitor bezel; keep 'more' invisible so two prompts never stack.
    more: () => '',
    end: o => {
      const endLogo = esc(asset('assets/ui/title_end_of_level1_doom.png'));
      const portalSafe = !!window.WE_PORTAL_SAFE || new URLSearchParams(location.search).get('portal') === 'safe' || new URLSearchParams(location.hash.replace(/^#/, '')).get('portal') === 'safe';
      const siteBadge = portalSafe
        ? `<div class="fe-link-plain">${esc(COPY.linkText)}</div>`
        : `<a href="${esc(COPY.linkHref)}" target="_blank" rel="noopener">${esc(COPY.linkText)}</a>`;
      return ROLL + `<div class="fe-box fe-frame">` +
        `<div class="fe-eyebrow"><i></i>${esc(COPY.endFile)}</div>` +
        `<h1 class="fe-end-title"><span class="fe-sr">${esc(COPY.endHead)}</span><img class="fe-end-logo" src="${endLogo}" alt="" width="1222" height="657" fetchpriority="low"></h1><div class="fe-rule"></div>` +
        COPY.endLines.map(l => `<p>${esc(l)}</p>`).join('') + endLights(o) +
        `<div class="fe-dim">${esc(COPY.linkLead)}</div>` + siteBadge +
        `<div class="fe-dim">${esc(COPY.creditsHead)}</div><div class="fe-credits">` + COPY.credits.map(n => `<div class="fe-name">${esc(n)}</div>`).join('') + `</div>` +
        `<div class="fe-back">${esc(COPY.endBack)}</div></div>`;
    },
  };

  // o: {sfx, opening (the Drop's opening is about to run), cleared() (the floor-clear state), done() (the opening cards are over),
  //     getCompletion() (lights.js's snapshot, for the end card's Christmas Lights String; optional)}
  function create(o) {
    const on = wanted(location.search, location.hash);
    let endOn = on;               // the end card follows the same switch (selftest.js forces it)
    let card = null, cardAt = 0;  // 'title' | 'content' | 'probe' | 'video' | 'more' (the prompt under the stats) | 'end'
    let after = null;             // what the opening cards call when they are over
    let video = null, skipLabel = null, probeTimer = 0, introDone = null, introWhy = '';   // introWhy: how the slot last ended (error / timeout / no picture / ended / skipped / play refused)
    let clearAt = 0, endSeen = false, padWas = true;
    const up = () => (performance.now() - cardAt) / 1000;   // seconds this card has been up (the clock, not frames: the page can be slow)
    const seen = [];              // every card shown, in order (the self-test reads it)

    const style = document.createElement('style'); style.id = 'frontend-style'; style.textContent = fontCss() + CSS; document.head.appendChild(style);
    try { if (document.fonts && document.fonts.load) for (const [name, f] of Object.entries(FONTS)) document.fonts.load(`${f.weight || 400} 32px '${name}'`).catch(() => {}); } catch (_) { /* the stacks fall back */ }
    const root = document.createElement('div'); root.id = 'frontend'; document.body.appendChild(root);

    // Unified Difficulty & Operation Briefing overlay (separate from #frontend so selftest card/seen contracts stay identical)
    const diffRoot = document.createElement('div'); diffRoot.id = 'frontend-diff'; document.body.appendChild(diffRoot);
    let diffOpen = false, diffOpts = null, diffBuiltSig = '';

    function pillsFor(d) {
      if (DIFF_PILLS[d.id]) return DIFF_PILLS[d.id];
      return [`${d.cookies} ${d.cookies === 1 ? 'COOKIE' : 'COOKIES'}`, `${d.damage}× DAMAGE`];
    }

    function renderDifficulty(opts) {
      const list = opts.difficulties || [];
      const sig = list.map(d => d.id).join(',') + '|' + (opts.hasSave ? '1' : '0');
      if (sig !== diffBuiltSig) {
        diffBuiltSig = sig;
        diffRoot.innerHTML =
          ROLL + `<div class="fd-shell">` +
            `<div class="fd-header">` +
              `<div class="fd-eyebrow"><i></i><span>${esc(COPY.termHead)}</span><b>${esc(COPY.diffSub)}</b></div>` +
              `<h1 class="fd-title">${esc(COPY.diffHead)}</h1>` +
              `<div class="fd-rule"></div>` +
            `</div>` +
            `<div class="fd-grid">` +
              list.map((d, i) =>
                `<button type="button" class="fd-card" data-diff-idx="${i}">` +
                  `<div class="fd-card-top"><span class="fd-tier">0${i + 1}</span><span class="fd-tag">SELECTED</span></div>` +
                  `<div class="fd-name">${esc(d.name)}</div>` +
                  `<div class="fd-blurb">${esc(d.blurb)}</div>` +
                  `<div class="fd-pills">${pillsFor(d).map(p => `<span class="fd-pill">${esc(p)}</span>`).join('')}</div>` +
                `</button>`
              ).join('') +
            `</div>` +
            `<div class="fd-actions">` +
              `<button type="button" class="fd-btn fd-btn-primary" data-diff-act="deploy">DEPLOY OPERATION</button>` +
              (opts.hasSave ? `<button type="button" class="fd-btn fd-btn-secondary" data-diff-act="continue">CONTINUE CHECKPOINT</button>` : '') +
            `</div>` +
            `<div class="fd-util">` +
              `<button type="button" class="fd-util-btn" data-diff-act="controls"></button>` +
              `<button type="button" class="fd-util-btn" data-diff-act="audio"></button>` +
              `<button type="button" class="fd-util-btn" data-diff-act="fullscreen"></button>` +
            `</div>` +
            `<div class="fd-hint"></div>` +
          `</div>`;
        let lastHoverIdx = -1;
        const menuCue = () => { if (!o.sfx) return; if (o.sfx.menuHo) o.sfx.menuHo(); else if (o.sfx.tick) o.sfx.tick(); };
        diffRoot.querySelectorAll('.fd-card').forEach(btn => {
          btn.addEventListener('mouseenter', () => {
            if (!diffOpts) return;
            const i = Number(btn.dataset.diffIdx);
            if (i === lastHoverIdx) return;
            lastHoverIdx = i;
            if (i !== diffOpts.pick) { menuCue(); diffOpts.onPick && diffOpts.onPick(i); }
          });
          btn.addEventListener('click', () => {
            if (!diffOpts) return;
            const i = Number(btn.dataset.diffIdx);
            lastHoverIdx = i;
            if (i === diffOpts.pick) { o.sfx && o.sfx.tick && o.sfx.tick(); diffOpts.onStart && diffOpts.onStart(i); }
            else { menuCue(); diffOpts.onPick && diffOpts.onPick(i); }
            btn.blur();
          });
        });
        const wire = (act, fn) => { const b = diffRoot.querySelector(`[data-diff-act="${act}"]`); if (b) b.addEventListener('click', () => { fn(); b.blur(); }); };
        wire('deploy', () => { if (diffOpts && diffOpts.onStart) diffOpts.onStart(diffOpts.pick); });
        wire('continue', () => { if (diffOpts && diffOpts.onContinue) diffOpts.onContinue(); });
        wire('controls', () => { if (diffOpts && diffOpts.onToggleControls) diffOpts.onToggleControls(); });
        wire('audio', () => { if (diffOpts && diffOpts.onToggleAudio) diffOpts.onToggleAudio(); });
        wire('fullscreen', () => { if (diffOpts && diffOpts.onToggleFullscreen) diffOpts.onToggleFullscreen(); });
      }
      diffRoot.querySelectorAll('.fd-card').forEach(btn => {
        const active = Number(btn.dataset.diffIdx) === opts.pick;
        btn.classList.toggle('active', active);
        btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
      const ctrlBtn = diffRoot.querySelector('[data-diff-act="controls"]');
      if (ctrlBtn) {
        const padLabel = opts.gamepadEnabled ? (opts.gamepadConnected ? 'GAMEPAD' : 'GAMEPAD (CONNECT)') : 'KEYBOARD';
        ctrlBtn.textContent = 'CONTROLS: ' + padLabel;
        ctrlBtn.classList.toggle('on', !!opts.gamepadEnabled && !!opts.gamepadConnected);
        ctrlBtn.classList.toggle('warn', !!opts.gamepadEnabled && !opts.gamepadConnected);
      }
      const audBtn = diffRoot.querySelector('[data-diff-act="audio"]');
      if (audBtn) {
        audBtn.textContent = 'AUDIO: ' + (opts.muted ? 'MUTED' : 'ON');
        audBtn.classList.toggle('warn', !!opts.muted);
        audBtn.classList.toggle('on', !opts.muted);
      }
      const fsBtn = diffRoot.querySelector('[data-diff-act="fullscreen"]');
      if (fsBtn) {
        fsBtn.textContent = opts.fullscreen ? 'FULLSCREEN: ON' : 'FULLSCREEN';
        fsBtn.classList.toggle('on', !!opts.fullscreen);
      }
      const hint = diffRoot.querySelector('.fd-hint');
      if (hint) {
        hint.textContent = opts.gamepadEnabled
          ? 'D-PAD CHOOSE · A DEPLOY · M CONTROLS'
          : '←/→ OR 1–3 CHOOSE · ENTER DEPLOY · CLICK ACTIVE CARD TO START';
      }
    }

    function showDifficulty(opts) {
      diffOpts = opts || diffOpts || {};
      renderDifficulty(diffOpts);
      if (!diffOpen) {
        diffOpen = true;
        diffRoot.classList.add('open');
        document.body.classList.add('fe-diff');
      }
    }
    function syncDifficulty(opts) {
      if (!diffOpen) return;
      diffOpts = opts || diffOpts;
      if (diffOpts) renderDifficulty(diffOpts);
    }
    function hideDifficulty() {
      if (!diffOpen) return;
      diffOpen = false;
      diffRoot.classList.remove('open');
      document.body.classList.remove('fe-diff');
    }

    const blocking = () => card === 'title' || card === 'content' || card === 'probe' || card === 'video';
    function show(name) {
      clearTimeout(redactTimer); redactTimer = 0;   // whatever comes up, a redaction in flight is over
      card = name; cardAt = performance.now();
      if (name) seen.push(name);
      const dom = name && HTML[name];
      root.innerHTML = dom ? dom(o) : '';
      root.style.display = dom ? 'flex' : 'none';
      root.className = name === 'more' ? 'fe-hint' : name === 'title' ? '' : 'fe-solid';
      root.dataset.card = name || '';
      document.body.classList.toggle('fe-cards', name === 'title' || name === 'content');
      document.body.classList.toggle('fe-prompt', name === 'more');
      if (name === 'end' && window.parent && window.parent !== window) {
        try {
          window.parent.postMessage({ type: 's3t:milestone', game: 'wolfepstein-3d', milestone: 'level1:complete' }, window.location.origin);
        } catch (_) {}
      }
    }
    // The key on the title: the bar slams over the second half of the word (the stamp, in the same gesture that unlocks
    // the sound), the halves split, and REDACT s on the content card is up. The card is 'title' throughout, so the game
    // still sees no key; more keys while it runs do nothing. All the motion is CSS (.fe-redact); only the clock is here.
    let redactTimer = 0;
    function redact() {
      if (redactTimer) return;
      const s = o.sfx;
      if (s) { try { s.unlock && s.unlock(); (s.stamp ? s.stamp() : s.tick && s.tick()); } catch (_) { /* sound is optional */ } }
      const box = root.querySelector('.fe-titlecard');
      if (box) box.classList.add('fe-redact');
      redactTimer = setTimeout(() => { redactTimer = 0; if (card === 'title') show('content'); }, REDACT * 1000);
    }
    function advance() {
      if (card !== 'more' && up() < DWELL) return;
      if (card === 'title') redact();
      else if (card === 'content') {
        o.sfx && o.sfx.tick && o.sfx.tick(); show(null); const f = after; after = null;
        // Luke, 2026-11-26: the cold open (slot cold-open) plays here, before the difficulty pick. The key that cleared
        // this card is the gesture its sound needs. No video in the slot, or videos off: straight on, as before.
        if (window.PortVideos && PortVideos.has('cold-open')) PortVideos.play('cold-open').then(() => { if (f) f(); });
        else if (f) f();
      }
      else if (card === 'more') { endSeen = true; show('end'); }
    }
    function cards(then) { after = then || null; show('title'); }

    // Task 222: the intro video, if the file is there. file:// cannot fetch, so a <video> is asked for it:
    // an error (no file, or a codec the browser will not play) or PROBE_MS of silence means go on without it.
    function endIntro(why) {
      clearTimeout(probeTimer); introWhy = typeof why === 'string' ? why : 'skipped';
      if (video) { try { video.pause(); } catch (_) {} video.removeAttribute('src'); video.remove(); video = null; }
      if (skipLabel) { skipLabel.remove(); skipLabel = null; }
      if (card === 'probe' || card === 'video') show(null);
      const f = introDone; introDone = null; if (f) f();
    }
    function intro(then, src, force, limit) {
      if (!on && !force) { then && then(); return; }
      // Task 227: with the cutscene pipeline loaded, its manifest says whether there is an intro (no probe, no console
      // error for a missing file) and its player shows it. The probe below is only for a build without videos.js.
      if (!src && window.PortVideos) {
        if (PortVideos.has('intro')) PortVideos.play('intro').then(() => { introWhy = 'pipeline'; then && then(); });
        else { introWhy = 'no intro in the manifest'; then && then(); }
        return;
      }
      introDone = then || null; show('probe');
      const v = video = document.createElement('video');
      v.id = 'frontend-video'; v.playsInline = true; v.preload = 'auto'; v.style.display = 'none';
      v.addEventListener('error', () => endIntro('error'));
      v.addEventListener('ended', () => endIntro('ended'));
      v.addEventListener('loadedmetadata', () => {
        if (v !== video) return;
        if (!v.videoWidth) { endIntro('no picture'); return; }   // a codec the browser reads but cannot show (HEVC)
        clearTimeout(probeTimer);
        v.style.display = 'block'; show('video');
        skipLabel = document.createElement('div'); skipLabel.id = 'frontend-skip'; skipLabel.textContent = COPY.videoSkip; document.body.appendChild(skipLabel);
        const p = v.play(); if (p && p.catch) p.catch(() => endIntro('play refused'));
      });
      probeTimer = setTimeout(() => endIntro('timeout'), limit || PROBE_MS);
      document.body.appendChild(v);
      v.src = src || (window.WE_ASSET_BASE || '') + VIDEO;
    }

    // Keys: the opening cards and the video take every key (capture, so the game's own handler never sees them);
    // browser keys (F5, F12, Ctrl / Alt / Cmd chords) pass. Under the stats and on the end card the game keeps its keys (R).
    window.addEventListener('keydown', e => {
      if (!card || e.ctrlKey || e.metaKey || e.altKey || /^F\d+$/.test(e.code)) return;
      if (blocking()) {
        e.stopImmediatePropagation(); e.preventDefault();
        if (e.repeat) return;
        if (card === 'video') { if (['Escape', 'Space', 'Enter'].includes(e.code) && up() >= DWELL) endIntro(); }
        else advance();
        return;
      }
      if (e.repeat) return;
      if (card === 'more' && !['KeyR', 'KeyL'].includes(e.code)) advance();
      else if (card === 'end' && e.code === 'Escape') { e.stopImmediatePropagation(); e.preventDefault(); show('more'); }
    }, true);
    root.addEventListener('click', e => { if (card === 'title' || card === 'content') { e.preventDefault(); advance(); } });
    window.addEventListener('mousedown', () => { if (card === 'more') advance(); }, true);

    function padPressed() {
      let pads = [];
      // gamepad.js's list: a real pad is left alone while this page is hidden or behind another window
      try { pads = window.PortGamepad && PortGamepad.pads ? PortGamepad.pads() : navigator.getGamepads ? navigator.getGamepads() : []; } catch (_) {}
      for (const p of pads) if (p && p.connected && p.buttons.some((b, i) => b && (b.pressed || b.value > .5) && !(card === 'more' && (i === 0 || i === 1 || i === 9)))) return true;   // under the stats A / B / Start are R and L (gamepad.js)
      return false;
    }
    function tick() {
      const pad = padPressed();
      if (pad && !padWas) {
        if (window.PortGamepad && !PortGamepad.enabled && PortGamepad.setEnabled) PortGamepad.setEnabled(true);
        if (card === 'video') { if (up() >= DWELL) endIntro(); } else if (card === 'title' || card === 'content' || card === 'more') advance();
      }
      padWas = pad;
      // The end card: STATS_HOLD of the stats screen, then the prompt; a key, a click or STATS_AUTO brings the card up.
      const cleared = endOn && !blocking() && !!(o.cleared && o.cleared());
      if (cleared) {
        if (!clearAt) clearAt = performance.now();
        const clearT = (performance.now() - clearAt) / 1000;
        if (!card && clearT >= STATS_HOLD) show(endSeen ? 'end' : 'more');
        if (card === 'more' && !endSeen && clearT >= STATS_AUTO) advance();
      } else {
        clearAt = 0; endSeen = false;
        if (card === 'more' || card === 'end') show(null);   // R took him back to a checkpoint
      }
      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);

    if (on && o.opening) cards(o.done);

    return {
      get enabled() { return on; }, get card() { return card; }, get active() { return blocking(); }, get seen() { return seen.slice(); },
      get root() { return root; }, get introWhy() { return introWhy; }, get redacting() { return !!redactTimer; }, intro,
      showDifficulty, syncDifficulty, hideDifficulty, get difficultyOpen() { return diffOpen; },
      // selftest.js: run the opening cards over whatever is on screen; force the end card's switch; play a clip through the video slot
      test: {cards: then => cards(then), end: v => { endOn = v == null ? on : !!v; }, intro: (src, then, limit) => intro(then, src, true, limit)},
    };
  }

  // The typefaces, as WOFF2 in base64, cut down to what the cards can say (Latin letters, figures, the punctuation above).
  //   FE Blackletter   Manufacturing Consent (Google Fonts), SIL Open Font License 1.1: the title
  //   FE Terminal      VT323 (Google Fonts), SIL Open Font License 1.1: every other word
  // Both are named here by this file's own family names. To change a face, swap its woff2; to drop one, delete its entry
  // and the stack (--fe-black / --fe-mono) falls back.
  const FONTS = {
    'FE Doom': {weight: 900, woff2: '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'},
    'FE Blackletter': {woff2: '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'},
    'FE Terminal': {woff2: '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'},
  };

  const api = {
    COPY, REDACT, VIDEO, wanted, drawDoomText,
    create(o) { return (api.current = create(o || {})); },
    current: null,
  };
  return api;
}());
