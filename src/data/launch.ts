// ============================================================================
// LAUNCH PAGE CONFIG (secret3rdthing.co)
// Studio-first: Workfighter (Steam), A Reasonable Man, SMOOVE OFF, Wolfepstein 3D
// ============================================================================

export type TrailerSourceType = 'mp4' | 'hls' | 'youtube' | 'vimeo';
export type TrailerMediaKind = 'ident' | 'trailer';
export type SignupProvider = 'loops' | 'web3forms' | 'json' | 'form';

/**
 * Flip to `true` once playable builds are uploaded on itch.io.
 * Controls the itch.io button labels only ("Follow on itch.io" vs "Play Level 1 Free").
 *
 * Stays `false` while the only playable build is the browser playtest on this site
 * (`WE3D_PLAYABLE_LIVE` below): itch.io has no build yet, so its buttons must not say "Play".
 */
export const WE3D_ITCH_LIVE = false;
export const ARM_ITCH_LIVE = false;
export const GAMES_LIVE = WE3D_ITCH_LIVE && ARM_ITCH_LIVE;

/**
 * WOLFEPSTEIN 3D — FREE BROWSER PLAYTEST (play first, sign up after)
 *
 * `WE3D_PLAYABLE_LIVE` is the single go-live switch for /play/wolfepstein-3d/.
 *   false → the route is a sealed pre-launch page: build-alert sign-up only, no game is
 *           ever loaded and no site CTA points at it.
 *   true  → a one-click content advisory (no email) loads the Level 1 browser build, and the
 *           home page, /play/, and /games/wolfepstein-3d/ CTAs point at the route.
 *           Email sign-up is offered after play, never required.
 *
 * Go-live order: 1) `node tools/sync_we3d_build.mjs`  2) flip this to `true`
 * 3) `npm run build`  4) commit + push. See HOW-TO-UPDATE.md §1b.
 *
 * Local preview without editing this file:
 *   PUBLIC_WE3D_PLAYABLE_LIVE=true npm run build
 */
const WE3D_PLAYABLE_LIVE_SWITCH = true; // live since 2026-12-12 — set to `false` to re-seal

const we3dLiveOverride: string | undefined = import.meta.env.PUBLIC_WE3D_PLAYABLE_LIVE;
export const WE3D_PLAYABLE_LIVE: boolean =
  we3dLiveOverride === 'true' ? true : we3dLiveOverride === 'false' ? false : WE3D_PLAYABLE_LIVE_SWITCH;

/** Label shown on every surface that sells or loads Wolfepstein 3D. */
export const WE3D_CONTENT_BADGE = 'MATURE · SHOCK SATIRE';

export const WE3D_PLAY = {
  /** Play route (this site): the canonical wrapper around the raw build. */
  path: '/play/wolfepstein-3d/',
  /** Game entry inside the synced build (tools/sync_we3d_build.mjs → public/play/wolfepstein-3d/game/). */
  gameSrc: '/play/wolfepstein-3d/game/port3d/index.html',
  /** Guard flag the raw build checks before running (else it bounces to `path`). Not an email gate. */
  unlockKey: 's3t_we3d_playtester_v1',
  /** Remembers that this browser accepted the content advisory. */
  advisoryKey: 's3t_we3d_advisory_v1',
  /** Where playtest notes go. */
  notesEmail: 'hello@secret3rdthing.co',
  /** Loops userGroup for post-play sign-ups. */
  userGroup: 'Wolfepstein 3D Early Access',
  /** Loops `source` tag for sign-ups made on the play page. */
  postPlaySource: 'we3d-post-play',
  ctaLabel: 'Play Level 1 Free — Zero Email Required',
  ctaLabelShort: 'Play Level 1 Free',
} as const;

/**
 * A REASONABLE MAN — FREE BROWSER PLAYTEST (instant play)
 *
 * `ARM_PLAYABLE_LIVE` is the single go-live switch for /play/a-reasonable-man/.
 *   false → the route is a sealed pre-launch page (build-alert sign-up only, no game loaded).
 *   true  → the Acts 1–3 browser build loads as soon as the page opens (no email, no click),
 *           and site CTAs point at it. Email sign-up is offered after play, never required.
 */
const ARM_PLAYABLE_LIVE_SWITCH = true; // live since 2026-12-13 — set to `false` to re-seal

const armLiveOverride: string | undefined = import.meta.env.PUBLIC_ARM_PLAYABLE_LIVE;
export const ARM_PLAYABLE_LIVE: boolean =
  armLiveOverride === 'true' ? true : armLiveOverride === 'false' ? false : ARM_PLAYABLE_LIVE_SWITCH;

export const ARM_PLAY = {
  /** Play route (this site): the canonical wrapper around the raw build. */
  path: '/play/a-reasonable-man/',
  /** Game entry inside the synced build (tools/sync_arm_build.mjs → public/play/a-reasonable-man/game/). */
  gameSrc: '/play/a-reasonable-man/game/index.html',
  /** Guard flag the raw build checks before running (else it bounces to `path`). Not an email gate. */
  unlockKey: 's3t_arm_playtester_v1',
  /** Where playtest notes go. */
  notesEmail: 'hello@secret3rdthing.co',
  /** Loops userGroup for A Reasonable Man sign-ups. */
  userGroup: 'A Reasonable Man Updates',
  /** Loops `source` tag for sign-ups made on the play page. */
  postPlaySource: 'arm-post-play',
  ctaLabel: 'Play Acts 1–3 Free — Instant Browser Play',
  ctaLabelShort: 'Play Acts 1–3 Free',
} as const;

/** Copy for the post-play sign-up bar and dialog (src/components/PostPlayConversion.astro). */
export const POST_PLAY_COPY = {
  'wolfepstein-3d': {
    collapsedLine: 'Level 1 is free. Want more levels, more games, and updates?',
    collapsedButton: 'Sign up for updates',
    signedUpLine: 'You’re on the build list. Want builds before everyone else?',
    kicker: 'Free build · Level 1',
    title: 'Want more levels, more games, and updates?',
    lead: 'Sign up for our email for more levels, more games, and updates — we promise not to spam you.',
    buttonLabel: 'Sign up for updates',
    note: 'We promise not to spam you. One-click unsubscribe. Playing never needs an email.',
    milestones: {
      'save:checkpoint': { kicker: 'Progress saved', title: 'Save bag packed. Want Level 2 in your inbox?' },
      'doom:clear': { kicker: 'Doom Room cleared', title: 'That was one room. Level 2 has a whole guest wing.' },
      'boss:part1_won': { kicker: 'Boss stage 1 down', title: 'Grenade tennis: won. Want Level 2 when it lands?' },
      'boss:part2_won': { kicker: 'Chopper down', title: 'The chopper is down. Level 2 is in development.' },
      'boss:part3_won': { kicker: 'Level 1 cleared', title: 'Level 1 cleared! Want more levels, more games, and updates?' },
      'level1:complete': { kicker: 'End of Level 1', title: 'Want more levels, more games, and updates? Sign up for our email — we promise not to spam you.' },
    },
    dialogTitle: 'Want more levels, more games, and updates?',
    dialogLead:
      'Level 1 is free and stays free. If you want more levels, more games, and updates, sign up for our email — we promise not to spam you.',
    successTitle: 'You’re on the list.',
    successBody: 'The next build lands in your inbox.',
    alreadyBody: 'You were already on the list. Nothing else to do.',
  },
  'a-reasonable-man': {
    collapsedLine: 'Acts 1–3 are free. More acts are pending review.',
    collapsedButton: 'Get build alerts',
    signedUpLine: 'You’re on the build list. Want new acts before everyone else?',
    kicker: 'Free build · Acts 1–3',
    title: 'Get the next act the day it clears review.',
    lead: 'One email when a new act or build drops, plus soundtrack samples. Nothing else.',
    buttonLabel: 'Send me build alerts',
    note: 'No spam. One-click unsubscribe. Playing never needs an email.',
    milestones: {
      'act1:complete': { kicker: 'Act 1 filed', title: 'Permit approved. Pending further review.' },
      'act2:arrive': { kicker: 'Now entering Bay 2', title: 'You got the stamp. Most people don’t.' },
      'act2:complete': { kicker: 'Bay 2 signed off', title: 'Garage build complete. Main Street awaits.' },
      'act3:arrive': { kicker: 'Main Street', title: 'You made it to Act 3. File for build alerts?' },
    },
    dialogTitle: 'Get build alerts & OST samples',
    dialogLead:
      'Acts 1–3 are free to play. Leave an email and we’ll tell you when the next act is playable, plus soundtrack samples from Alder Bend.',
    successTitle: 'You’re on the list.',
    successBody: 'The next act lands in your inbox.',
    alreadyBody: 'You were already on the list. Nothing else to do.',
  },
} as const;

export const STUDIO = {
  name: 'Secret 3rd Thing',
  url: 'https://secret3rdthing.co',
  email: 'hello@secret3rdthing.co',
  markUrl: '/brand/s3t-mark.png',
  tagline: 'Artificial Intelligence. Anarchist Intentions.',
  pageTitle: 'Secret 3rd Thing — Free Browser Games + Workfighter Coming to Steam',
  pageDescription:
    'Play free in your browser — zero email required. Plus Workfighter coming to Steam. Home of A Reasonable Man, SMOOVE OFF and Wolfepstein 3D.',
  // Studio share card: the default for every page without its own. X and Facebook cache cards by
  // URL, so new artwork needs a new file name (…-v3.jpg).
  ogImage: 'https://secret3rdthing.co/media/s3t-studio-card-v2.jpg',
  ogImageAlt:
    'Secret 3rd Thing: Artificial Intelligence. Anarchist Intentions. Free browser games plus Workfighter, coming to Steam. Art from Workfighter, A Reasonable Man, SMOOVE OFF and Wolfepstein 3D.',
  ogImageWidth: 1200,
  ogImageHeight: 630,
  ogImageType: 'image/jpeg',
} as const;

export const GAME = {
  title: 'Wolfepstein 3D',
  genre: 'Retro 3D Stealth-Action & Boomer Shooter Satire',
  pricingNote: 'Level 1 Vertical Slice',
  summary:
    'Retro 3D stealth-action satire. HALO-drop onto Little St. Nick, sneak in a walking gift box with a laser-sighted .22, breach ambush rooms with a Candy-Cane Pump-Action Shotgun, and survive a multi-stage superyacht boss finale.',
  // Share card for the Wolfepstein 3D pages only.
  ogImage: 'https://secret3rdthing.co/media/w3d-card-v2.jpg',
  ogImageAlt: 'Wolfepstein 3D — Santa skydives over the island, is reborn in a golden glow and faces a horned demon.',
  ogImageWidth: 1200,
  ogImageHeight: 630,
  ogImageType: 'image/jpeg',
} as const;

/**
 * WORKFIGHTER — COMING TO STEAM (featured card on the home page)
 * No store page yet. Once it is public, paste its URL into LINKS.workfighterSteamUrl and the card
 * gains a "Wishlist on Steam" button above the sign-up.
 */
export const WORKFIGHTER = {
  title: 'Workfighter',
  badge: 'Coming to Steam',
  lead: 'A desktop fighting companion for focus runs. It lives on the edge of your screen.',
  description:
    'Every key press and click becomes an 80s VHS fight move. Stop typing and the goons swing back. It never records what you type.',
  /** Close-up of the fight strip, then the whole desktop. */
  shots: [
    {
      src: '/media/workfighter-desk-bar.png',
      alt: 'Workfighter’s pixel-art hero lands a hook on an armored goon in a fight strip at the bottom corner of a desktop',
    },
    {
      src: '/media/workfighter-save-explosion.png',
      alt: 'A budget spreadsheet fills the desktop while Workfighter’s hero parries and sends goons flying in the corner',
    },
  ],
  note: 'Build news and Steam launch alerts. No spam.',
  /** Loops userGroup, kept apart from the Wolfepstein 3D list. */
  userGroup: 'Workfighter Updates',
  successMessage: 'You’re on the list. We’ll email you Workfighter build news and the Steam launch.',
} as const;

/**
 * LIVE STOREFRONT & CREATOR LINKS
 * Verified live creator profiles; update itchUrl to the specific game page once uploaded.
 */
export const LINKS = {
  itchUrl: 'https://secret3rdthing.itch.io',
  we3dItchUrl: '',
  armItchUrl: '',
  patreonUrl: '', // hidden until creator page/tiers are published on patreon.com/Secret3rdThing
  xHandle: '@secret3rdthingx',
  xUrl: 'https://x.com/secret3rdthingx',
  youtubeUrl: 'https://www.youtube.com/@secret3rdthing',
  tiktokUrl: 'https://www.tiktok.com/@secret3rdthingco',
  instagramUrl: 'https://www.instagram.com/secret3rdthing.co/',
  steamUrl: '', // Wolfepstein 3D
  workfighterSteamUrl: '', // blank until the store page is public
} as const;

/** Footer links and the Organization schema's `sameAs`. */
export const SOCIAL_LINKS = [
  { label: 'X', url: LINKS.xUrl },
  { label: 'YouTube', url: LINKS.youtubeUrl },
  { label: 'TikTok', url: LINKS.tiktokUrl },
  { label: 'Instagram', url: LINKS.instagramUrl },
  { label: 'itch.io', url: LINKS.itchUrl },
] as const;

/**
 * OPTIONAL ANALYTICS / ADS CONVERSION TRACKING
 * Leave keys blank for local events only. See docs/ANALYTICS_SETUP.md.
 */
export const ANALYTICS = {
  posthogKey: 'phc_yGYehCntYhczU6WFKbu55NmUaUdqZNbVettGJz6ZEhFD',
  posthogHost: 'https://us.i.posthog.com',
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
  /** `showcase` = studio band; `mature` = fenced off under its own label. */
  zone: 'showcase' | 'mature';
  rating?: string;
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
    slug: 'a-reasonable-man',
    zone: 'showcase',
    badge: ARM_PLAYABLE_LIVE ? 'ACTS 1–3 · FREE IN BROWSER' : 'ACT 1 PROTOTYPE · COMING SOON',
    title: 'A Reasonable Man',
    pagePath: '/games/a-reasonable-man/',
    playableUrl: ARM_PLAYABLE_LIVE ? ARM_PLAY.path : '',
    playableLabel: ARM_PLAYABLE_LIVE ? ARM_PLAY.ctaLabelShort : '',
    actionLabel: ARM_PLAYABLE_LIVE ? 'About the game' : 'Preview & drop alerts',
    imageUrl: '/media/reasonable-man-tile.webp',
    imageAlt: 'A Reasonable Man Alder Bend municipal parcel map, Public Records counter, and CalcPro 98 spreadsheet',
    description:
      'Bureaucracy RPG. All you need is one sewer hookup approved. You will never get it approved.',
    keywords: [
      'browser RPG',
      'bureaucracy simulator game',
      'spreadsheet puzzle game',
      'satirical indie game',
    ],
  },
  {
    slug: 'smoove-off',
    zone: 'showcase',
    badge: 'PLAYABLE NOW · FREE IN BROWSER',
    title: 'SMOOVE OFF: Rhythm Sniper',
    pagePath: '/smoove-off/',
    playableUrl: '/smoove-off/',
    playableLabel: 'Play Free in Browser',
    actionLabel: 'About the game',
    imageUrl: '/media/smoove-off-tile.webp',
    imageAlt: 'SMOOVE OFF Rhythm Coal Mine Sniper key art',
    description:
      'Bluegrass rhythm sniper in a coal mine. Shoot on the stomp and knock hats and wigs flying.',
    keywords: [
      'rhythm sniper game',
      'browser rhythm game',
      'bluegrass arcade game',
      'free browser game',
    ],
  },
  {
    slug: 'wolfepstein-3d',
    zone: 'mature',
    rating: WE3D_CONTENT_BADGE,
    badge: WE3D_PLAYABLE_LIVE ? 'LEVEL 1 · FREE IN BROWSER' : 'LEVEL 1 VERTICAL SLICE',
    title: 'Wolfepstein 3D',
    pagePath: '/games/wolfepstein-3d/',
    playableUrl: WE3D_PLAYABLE_LIVE ? WE3D_PLAY.path : '',
    playableLabel: `${WE3D_PLAY.ctaLabelShort} in browser →`,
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
      ? 'Level 1 (The Pier & the Yacht) is free to play right now in your browser at secret3rdthing.co/play/wolfepstein-3d/. No sign-up, no email. Work-in-progress builds of Levels 2–4 go to Secret 3rd Thing Patreon Studio Pass members first.'
      : 'Level 1 (The Pier & the Yacht) is launching on itch.io, with ongoing Levels 2–4 work-in-progress builds shared early through the Secret 3rd Thing Patreon Studio Pass.',
    ...(WE3D_PLAYABLE_LIVE ? { link: { href: WE3D_PLAY.path, label: `${WE3D_PLAY.ctaLabel} →` } } : {}),
  },
  {
    question: 'Can I play Wolfepstein 3D in a web browser or on PC?',
    answer: WE3D_PLAYABLE_LIVE
      ? 'Yes. Level 1 runs free in your browser at secret3rdthing.co/play/wolfepstein-3d/, with no account or email needed. It is built for modern desktop browsers on PC with Mouse + Keyboard or auto-detected Gamepad support, plus live 3D toon vs. pixel-sprite switches (K / G). It is mature shock satire, so a short content advisory shows before your first run.'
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
      ? 'Right now. Acts 1–3 are free to play in your browser at secret3rdthing.co/play/a-reasonable-man/. No sign-up and no email: the build loads the moment you open the page.'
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
  /** Dollar amount, used as the `tier` tag on membership_click. */
  tierNum: '5' | '10' | '25';
  /** One-line version for the post-play bar and dialog. */
  short: string;
  highlight?: boolean;
  perks: string[];
}

export const PATREON_TIERS: PatreonTier[] = [
  {
    name: 'Early Access Operative',
    price: '$5 / mo',
    tierNum: '5',
    short: 'Work-in-progress builds first + devlogs',
    perks: [
      'Early access to work-in-progress builds across the studio slate (Wolfepstein 3D Levels 2–4, new A Reasonable Man acts)',
      'Studio devlogs & balance notes from the two people making the games',
      'Supporter polls on upcoming features',
    ],
  },
  {
    name: 'Verified Naughty List',
    price: '$10 / mo',
    tierNum: '10',
    short: '+ codename in the credits & supporter pack',
    highlight: true,
    perks: [
      'Everything in Operative, plus:',
      'Your codename in Wolfepstein 3D’s Naughty List credits (studio-approved)',
      'Digital Supporter Pack: 4K art, soundtrack cuts & lore dossiers',
    ],
  },
  {
    name: 'Executive Producer',
    price: '$25 / mo',
    tierNum: '25',
    short: '+ EP credit roll, group playtests & Studio Vault',
    perks: [
      'Everything in Naughty List, plus:',
      'Executive Producer credit roll across all studio releases',
      'Scheduled group playtests with the studio',
      'Studio Vault: behind-the-scenes archive of builds, art & cut material',
    ],
  },
];
