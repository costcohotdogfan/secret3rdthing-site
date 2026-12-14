// ============================================================================
// LAUNCH PAGE CONFIG (secret3rdthing.co)
// Game-First Studio: Wolfepstein 3D + A Reasonable Man
// ============================================================================

export type TrailerSourceType = 'mp4' | 'hls' | 'youtube' | 'vimeo';
export type TrailerMediaKind = 'ident' | 'trailer';
export type SignupProvider = 'loops' | 'web3forms' | 'json' | 'form';

/**
 * Flip to `true` once playable builds are uploaded on itch.io.
 * Controls the itch.io button labels only ("Follow on itch.io" vs "Play Level 1 Free").
 *
 * Stays `false` while the only playable build is the email-gated browser playtest
 * (`WE3D_PLAYABLE_LIVE` below): itch.io has no build yet, so its buttons must not say "Play".
 */
export const GAMES_LIVE = false;

/**
 * WOLFEPSTEIN 3D — EARLY RELEASE PLAYTESTER GATE ("No Email, No Play")
 *
 * `WE3D_PLAYABLE_LIVE` is the single go-live switch for /play/wolfepstein-3d/.
 *   false → the route is a sealed pre-launch page: emails are still collected
 *           (and the browser is pre-cleared), but no game is ever loaded and
 *           no site CTA points at it.
 *   true  → the email gate unlocks the Level 1 browser build, and the home
 *           page, /play/, and /games/wolfepstein-3d/ CTAs point at the route.
 *
 * Go-live order: 1) `node tools/sync_we3d_build.mjs`  2) flip this to `true`
 * 3) `npm run build`  4) commit + push. See HOW-TO-UPDATE.md §1.
 *
 * Local preview without editing this file:
 *   PUBLIC_WE3D_PLAYABLE_LIVE=true npm run build
 */
const WE3D_PLAYABLE_LIVE_SWITCH = true; // live since 2026-12-12 — set to `false` to re-seal

const we3dLiveOverride: string | undefined = import.meta.env.PUBLIC_WE3D_PLAYABLE_LIVE;
export const WE3D_PLAYABLE_LIVE: boolean =
  we3dLiveOverride === 'true' ? true : we3dLiveOverride === 'false' ? false : WE3D_PLAYABLE_LIVE_SWITCH;

export const WE3D_PLAY = {
  /** Gated play route (this site). */
  path: '/play/wolfepstein-3d/',
  /** Game entry inside the synced build (tools/sync_we3d_build.mjs → public/play/wolfepstein-3d/game/). */
  gameSrc: '/play/wolfepstein-3d/game/port3d/index.html',
  /** localStorage key holding the playtester unlock flag. Bump the suffix to re-gate everyone. */
  unlockKey: 's3t_we3d_playtester_v1',
  /** Where playtest notes go once unlocked. */
  notesEmail: 'hello@secret3rdthing.co',
  ctaLabel: 'Play Level 1 — Playtester Access',
  ctaLabelShort: 'Play Level 1',
} as const;

/**
 * A REASONABLE MAN — EARLY RELEASE PLAYTESTER GATE ("No Email, No Play")
 *
 * `ARM_PLAYABLE_LIVE` is the single go-live switch for /play/a-reasonable-man/.
 *   false → the route is a sealed pre-launch page (emails collected, no game loaded).
 *   true  → the email gate unlocks the Acts 1–3 browser build, and site CTAs point at it.
 */
const ARM_PLAYABLE_LIVE_SWITCH = true; // live since 2026-12-13 — set to `false` to re-seal

const armLiveOverride: string | undefined = import.meta.env.PUBLIC_ARM_PLAYABLE_LIVE;
export const ARM_PLAYABLE_LIVE: boolean =
  armLiveOverride === 'true' ? true : armLiveOverride === 'false' ? false : ARM_PLAYABLE_LIVE_SWITCH;

export const ARM_PLAY = {
  /** Gated play route (this site). */
  path: '/play/a-reasonable-man/',
  /** Game entry inside the synced build (tools/sync_arm_build.mjs → public/play/a-reasonable-man/game/). */
  gameSrc: '/play/a-reasonable-man/game/index.html',
  /** localStorage key holding the playtester unlock flag. Bump the suffix to re-gate everyone. */
  unlockKey: 's3t_arm_playtester_v1',
  /** Where playtest notes go once unlocked. */
  notesEmail: 'hello@secret3rdthing.co',
  /** Loops userGroup for A Reasonable Man sign-ups. */
  userGroup: 'A Reasonable Man Updates',
  ctaLabel: 'Play Acts 1–3 — Playtester Access',
  ctaLabelShort: 'Play Acts 1–3',
} as const;

export const STUDIO = {
  name: 'Secret 3rd Thing',
  url: 'https://secret3rdthing.co',
  email: 'hello@secret3rdthing.co',
  markUrl: '/brand/s3t-mark.png',
  ogImage: 'https://secret3rdthing.co/media/w3d-og-share.jpg',
  ogImageAlt: 'Wolfepstein 3D Level 1 vertical slice — Secret 3rd Thing',
  tagline: 'Artificial Intelligence. Anarchist Intentions.',
} as const;

export const GAME = {
  title: 'Wolfepstein 3D',
  genre: 'Retro 3D Stealth-Action & Boomer Shooter Satire',
  pricingNote: 'Level 1 Vertical Slice',
  summary:
    'Retro 3D stealth-action satire. HALO-drop onto Little St. Nick, sneak in a walking gift box with a laser-sighted .22, breach ambush rooms with a Candy-Cane Pump-Action Shotgun, and survive a multi-stage superyacht boss finale.',
  pageTitle: 'Secret 3rd Thing — Retro 3D Stealth-Action & Indie Games',
  pageDescription:
    'Two-person indie game studio building Wolfepstein 3D (retro 3D stealth-action boomer shooter) and A Reasonable Man (bureaucracy satire RPG). Follow on itch.io, back on Patreon, or join build alerts.',
} as const;

/**
 * LIVE STOREFRONT & CREATOR LINKS
 * Verified live creator profiles; update itchUrl to the specific game page once uploaded.
 */
export const LINKS = {
  itchUrl: 'https://secret3rdthing.itch.io',
  patreonUrl: 'https://www.patreon.com/Secret3rdThing',
  xHandle: '@secret3rdthingx',
  xUrl: 'https://x.com/secret3rdthingx',
  steamUrl: '',
} as const;

/**
 * OPTIONAL ANALYTICS / ADS CONVERSION TRACKING
 * Leave blank to run zero tracking tags; paste 'AW-...' or 'G-...' when needed.
 */
export const ANALYTICS = {
  gtagId: '',
  signupConversionLabel: '',
} as const;

/**
 * GAME TRAILER / PREVIEW MEDIA
 */
export const TRAILER: {
  kind: TrailerMediaKind;
  label: string;
  sourceType: TrailerSourceType;
  url: string;
  posterUrl: string;
} = {
  kind: 'trailer',
  label: 'Official Trailer',
  sourceType: 'mp4',
  url: '/media/wolfepstein3d-trailer.mp4',
  posterUrl: '/media/wolfepstein3d-poster.jpg',
};

/**
 * EARLY ACCESS EMAIL SIGNUP (Loops)
 */
export const SIGNUP: {
  label: string;
  buttonLabel: string;
  note: string;
  provider: SignupProvider;
  endpoint: string;
  web3formsKey: string;
  userGroup: string;
  fallbackEmail: string;
} = {
  label: 'Email address',
  buttonLabel: 'Get build alerts',
  note: 'Level 1 build links, Level 2 drops & release alerts. No spam.',
  provider: 'loops',
  endpoint: 'https://app.loops.so/api/newsletter-form/cmx6uhl0902hc0k135bdmi8eq',
  web3formsKey: '',
  userGroup: 'Wolfepstein 3D Early Access',
  fallbackEmail: STUDIO.email,
};

export interface StudioGame {
  slug: string;
  badge: string;
  title: string;
  pagePath: string;
  playableUrl: string;
  playableLabel?: string;
  actionLabel: string;
  imageUrl: string;
  imageAlt: string;
  description: string;
  keywords: string[];
}

export const STUDIO_SLATE: StudioGame[] = [
  {
    slug: 'wolfepstein-3d',
    badge: WE3D_PLAYABLE_LIVE ? 'LEVEL 1 PLAYTEST · PLAYABLE IN BROWSER' : 'LEVEL 1 VERTICAL SLICE',
    title: 'Wolfepstein 3D',
    pagePath: '/games/wolfepstein-3d/',
    playableUrl: WE3D_PLAYABLE_LIVE ? WE3D_PLAY.path : '',
    playableLabel: `${WE3D_PLAY.ctaLabelShort} — playtester access →`,
    actionLabel: 'Full game page & screenshots →',
    imageUrl: '/media/w3d-epk-01-drop.jpg',
    imageAlt: 'Wolfepstein 3D HALO parachute descent over Little St. Nick island',
    description:
      'Retro 3D stealth-action and boomer-shooter satire. HALO-drop onto Little St. Nick, sneak in a gift box with a silenced .22, breach first-person Doom Rooms with a Candy-Cane Shotgun, and face multi-stage yacht bosses.',
    keywords: [
      'retro 3D stealth game',
      'indie boomer shooter',
      'stealth action browser game',
      'pay what you can indie game',
    ],
  },
  {
    slug: 'a-reasonable-man',
    badge: ARM_PLAYABLE_LIVE ? 'EARLY PLAYTEST · ACTS 1–3 IN BROWSER' : 'ACT 1 PROTOTYPE · COMING SOON',
    title: 'A Reasonable Man',
    pagePath: '/games/a-reasonable-man/',
    playableUrl: ARM_PLAYABLE_LIVE ? ARM_PLAY.path : '',
    playableLabel: ARM_PLAYABLE_LIVE ? `${ARM_PLAY.ctaLabelShort} — playtester access →` : '',
    actionLabel: ARM_PLAYABLE_LIVE ? 'Full game page & overview →' : 'Preview & drop alerts →',
    imageUrl: '/media/reasonable-man-preview.png',
    imageAlt: 'A Reasonable Man Alder Bend municipal parcel map, Public Records counter, and CalcPro 98 spreadsheet',
    description:
      'Bureaucracy simulator, Bay 2 garage builder, and Act 3 town drive set in Alder Bend, Marrow County. Battle municipal window clerks, CalcPro 98 forms, and $35 decorum fines.',
    keywords: [
      'browser RPG',
      'bureaucracy simulator game',
      'spreadsheet puzzle game',
      'satirical indie game',
    ],
  },
  {
    slug: 'smoove-off',
    badge: 'PLAYABLE NOW · FREE IN BROWSER',
    title: 'SMOOVE OFF: Rhythm Sniper',
    pagePath: '/smoove-off/',
    playableUrl: '/smoove-off/',
    actionLabel: 'Play free in browser →',
    imageUrl: '/smoove-off/share.png',
    imageAlt: 'SMOOVE OFF Rhythm Coal Mine Sniper key art',
    description:
      'Bluegrass rhythm coal-mine sniper arcade. Pull the trigger on the stomp, knock headgear and wigs flying, and pop the 2-beat Booty-to-Hat combo.',
    keywords: [
      'rhythm sniper game',
      'browser rhythm game',
      'bluegrass arcade game',
      'free browser game',
    ],
  },
];

export interface GameScreenshot {
  src: string;
  alt: string;
  caption: string;
}

export const WOLFEPSTEIN_SHOTS: GameScreenshot[] = [
  {
    src: '/media/w3d-epk-01-drop.jpg',
    alt: 'Wolfepstein 3D HALO parachute drop over Little St. Nick with searchlights and mansion',
    caption: '01 / The HALO Drop — parachute into Little St. Nick through searchlights and holly wreaths.',
  },
  {
    src: '/media/w3d-epk-02-customs.jpg',
    alt: 'Wolfepstein 3D Customs Shed stealth room with Silent Night .22 crimson laser sight and dockhand cone',
    caption: '02 / Customs Shed — Silent Night .22 crimson laser sight, gift-box stealth, and patrol cones.',
  },
  {
    src: '/media/w3d-epk-03-sundeck.jpg',
    alt: 'Wolfepstein 3D first-person Sun Deck gauntlet with Candy-Cane Pump-Action Shotgun and Wolf3D HUD',
    caption: '03 / Sun Deck Gauntlet — camera snaps to first-person boomer-shooter mode with the Candy-Cane Pump-Action Shotgun.',
  },
  {
    src: '/media/w3d-epk-04-blackout.jpg',
    alt: 'Wolfepstein 3D R.U.D.O.L.F. blackout protocol inside the dark fuel depot barrel maze',
    caption: '04 / R.U.D.O.L.F. Blackout — cut the depot floodlights and sneak by red chest lamp and blinding nose flash.',
  },
  {
    src: '/media/w3d-epk-05-elfcom.jpg',
    alt: 'Wolfepstein 3D Records Office Evidence hunt with live corner Elfcom CRT radio call',
    caption: '05 / Records Office & Live Elfcom — track down 10 Evidence files while corner CRT radio calls play live.',
  },
  {
    src: '/media/w3d-epk-06-yachtmaster.jpg',
    alt: 'Wolfepstein 3D Yachtmaster boss encounter on the superyacht helipad with crimson harpoon beam',
    caption: '06 / The Yachtmaster — dodge harpoon aim beams, bat live grenades back, and survive the orbiting chopper.',
  },
];

export interface GameFaqItem {
  question: string;
  answer: string;
  /** Optional on-site link shown under the answer (not part of the FAQ schema text). */
  link?: { href: string; label: string };
}

export const WOLFEPSTEIN_FAQ: GameFaqItem[] = [
  {
    question: 'What kind of game is Wolfepstein 3D?',
    answer:
      'Wolfepstein 3D blends overhead 3D tactical stealth (walking gift box, laser-sighted silenced .22, R.U.D.O.L.F. blackout gear, Dock Union -25 PTS citation rules) with sudden first-person boomer-shooter Doom Rooms, a 7-stage secret Moloch Shrine boss, and a multi-stage Superyacht & Attack Chopper finale.',
  },
  {
    question: 'How much does Wolfepstein 3D cost?',
    answer: WE3D_PLAYABLE_LIVE
      ? 'Level 1 (The Pier & the Yacht) is free to play right now as an early-release browser playtest at secret3rdthing.co/play/wolfepstein-3d/. The only price is your email: sign up for playtester access and Level 1 unlocks instantly. No email, no play. Ongoing Levels 2–4 work-in-progress builds are shared early through the Secret 3rd Thing Patreon Studio Pass.'
      : 'Level 1 (The Pier & the Yacht) is launching on itch.io, with ongoing Levels 2–4 work-in-progress builds shared early through the Secret 3rd Thing Patreon Studio Pass.',
    ...(WE3D_PLAYABLE_LIVE ? { link: { href: WE3D_PLAY.path, label: `${WE3D_PLAY.ctaLabel} →` } } : {}),
  },
  {
    question: 'Can I play Wolfepstein 3D in a web browser or on PC?',
    answer: WE3D_PLAYABLE_LIVE
      ? 'Yes. Level 1 is live in your browser now at secret3rdthing.co/play/wolfepstein-3d/, behind the early-release playtester email sign-up. It runs in modern desktop browsers on PC with full Mouse + Keyboard or auto-detected Gamepad support, plus live 3D toon vs. pixel-sprite switches (K / G).'
      : 'Yes. Level 1 runs in modern desktop browsers and desktop builds with full Mouse + Keyboard or auto-detected Gamepad support, plus live 3D toon vs. pixel-sprite switches (K / G).',
  },
  {
    question: 'Is Wolfepstein 3D based on real living people?',
    answer:
      'No. It is deadpan fictional satire featuring Baron Jeffrey von Wolfepstein on the fictional island of Little St. Nick, with no real living persons or real-world victims depicted.',
  },
];

export const REASONABLE_MAN_FAQ: GameFaqItem[] = [
  {
    question: 'When can I play A Reasonable Man in my browser?',
    answer: ARM_PLAYABLE_LIVE
      ? 'Acts 1–3 are live right now as an early-release browser playtest at secret3rdthing.co/play/a-reasonable-man/. Sign up with your email for playtester access and the build unlocks immediately — no email, no play.'
      : 'The Act 1 browser prototype is built and dropping shortly. Join the build alert list on this page or follow us on itch.io to play right when it goes live.',
    ...(ARM_PLAYABLE_LIVE ? { link: { href: ARM_PLAY.path, label: `${ARM_PLAY.ctaLabel} →` } } : {}),
  },
  {
    question: 'How do you play A Reasonable Man?',
    answer:
      'You run Lot 14B in Alder Bend and need one 22-foot commercial sewer hookup approved. Click municipal offices on the parcel map while they are open, submit forms before windows close at 11:45 AM, track missing stamps in CalcPro 98, and choose dialogue options (1–4) carefully unless you want a $35 decorum fine.',
  },
  {
    question: 'How long is Act 1, and what comes in Acts 2 and 3?',
    answer: ARM_PLAYABLE_LIVE
      ? 'Most players spend 10–20 minutes hunting prerequisite stamps and dialogue branches across the town counters in Act 1 before heading back to Bay 2 (Act 2 garage build) and rolling out onto Main Street (Act 3). All three acts are playable right now in the browser playtest.'
      : 'Most players spend 10–20 minutes hunting prerequisite stamps and dialogue branches across the town counters. Acts 2 and 3 are in active planning for the Secret 3rd Thing Patreon Studio Pass.',
  },
];

export interface PatreonTier {
  name: string;
  price: string;
  highlight?: boolean;
  perks: string[];
}

export const PATREON_TIERS: PatreonTier[] = [
  {
    name: 'Early Access Operative',
    price: '$5 / mo',
    perks: [
      'Early access to work-in-progress builds for Wolfepstein 3D (Levels 1–4) & A Reasonable Man',
      'Direct studio devlogs & balance updates',
      'Supporter polls on upcoming features',
    ],
  },
  {
    name: 'Verified Naughty List',
    price: '$10 / mo',
    highlight: true,
    perks: [
      'Everything in Operative, plus:',
      'Your chosen codename inside Wolfepstein 3D’s Naughty List & Credits',
      'Digital Supporter Pack (4K art, soundtrack cuts, lore dossier)',
    ],
  },
  {
    name: 'Executive Producer',
    price: '$25 / mo',
    perks: [
      'Everything in Naughty List, plus:',
      'Custom redacted Evidence Locker item or Elfcom callout cameo',
      'Producer credit across all studio releases',
    ],
  },
];
