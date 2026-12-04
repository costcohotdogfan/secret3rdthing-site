// ============================================================================
// LAUNCH PAGE CONFIG (secret3rdthing.co)
// Game-First Studio: Wolfepstein 3D + A Reasonable Man
// ============================================================================

export type TrailerSourceType = 'mp4' | 'hls' | 'youtube' | 'vimeo';
export type TrailerMediaKind = 'ident' | 'trailer';
export type SignupProvider = 'loops' | 'web3forms' | 'json' | 'form';

/**
 * Flip to `true` once playable builds are uploaded on itch.io / embedded live.
 * Controls button labels ("Follow on itch.io" vs "Play Level 1 — Pay What You Can").
 */
export const GAMES_LIVE = false;

export const STUDIO = {
  name: 'Secret 3rd Thing',
  url: 'https://secret3rdthing.co',
  email: 'hello@secret3rdthing.co',
  markUrl: '/brand/s3t-mark.png',
  ogImage: 'https://secret3rdthing.co/media/wolfepstein-poster.jpg',
  ogImageAlt: 'Wolfepstein 3D cold open preview frame — Secret 3rd Thing',
  tagline: 'Artificial Intelligence and Anarchist Intentions.',
} as const;

export const GAME = {
  title: 'Wolfepstein 3D',
  genre: 'Retro 3D Stealth-Action & Boomer Shooter Satire',
  pricingNote: 'Pay what you can',
  summary:
    'Retro 3D stealth-action satire. Sneak past guards in a gift box, pack a silenced .22, and survive a first-person yacht boss finale. Pay what you can.',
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
  label: 'Cold Open Preview',
  sourceType: 'mp4',
  url: '/media/wolfepstein-preview.mp4',
  posterUrl: '/media/wolfepstein-poster.jpg',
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
  actionLabel: string;
  imageUrl: string;
  imageAlt: string;
  description: string;
  keywords: string[];
}

export const STUDIO_SLATE: StudioGame[] = [
  {
    slug: 'wolfepstein-3d',
    badge: 'LEVEL 1 VERTICAL SLICE',
    title: 'Wolfepstein 3D',
    pagePath: '/games/wolfepstein-3d/',
    playableUrl: '',
    actionLabel: 'Full game page & screenshots →',
    imageUrl: '/media/w3d-shot-pier.jpg',
    imageAlt: 'Wolfepstein 3D night pier stealth infiltration screenshot',
    description:
      'Retro 3D stealth-action and boomer shooter satire. Sneak overhead in a gift box with a silenced .22, then switch to first-person combat on the yacht finale.',
    keywords: [
      'retro 3D stealth game',
      'indie boomer shooter',
      'stealth action browser game',
      'pay what you can indie game',
    ],
  },
  {
    slug: 'a-reasonable-man',
    badge: 'ACT 1 PROTOTYPE · COMING SOON',
    title: 'A Reasonable Man',
    pagePath: '/games/a-reasonable-man/',
    playableUrl: '',
    actionLabel: 'Preview & drop alerts →',
    imageUrl: '/media/reasonable-man-preview.png',
    imageAlt: 'A Reasonable Man municipal permit interface and Alder Bend parcel map',
    description:
      'Bureaucracy simulator and spreadsheet RPG set in Alder Bend, Marrow County. Battle municipal window clerks, CalcPro 98 forms, and $35 decorum fines.',
    keywords: [
      'browser RPG',
      'bureaucracy simulator game',
      'spreadsheet puzzle game',
      'satirical indie game',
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
    src: '/media/w3d-shot-customs.jpg',
    alt: 'Wolfepstein 3D Customs Shed puzzle room with hiding box and guard patrol',
    caption: '01 / Customs Shed — learn gift-box stealth, sightlines, and lures room by room.',
  },
  {
    src: '/media/w3d-shot-pier.jpg',
    alt: 'Wolfepstein 3D night pier with guard dog, floodlights, and patrol cones',
    caption: '02 / Pier Night — watchdogs smell through the box; time the patrols.',
  },
  {
    src: '/media/w3d-shot-yacht.jpg',
    alt: 'Wolfepstein 3D yacht deck stealth encounter',
    caption: '03 / Yacht Deck — sneak past confirmed and redacted guards toward the sun deck.',
  },
  {
    src: '/media/w3d-shot-finale.jpg',
    alt: 'Wolfepstein 3D first-person finale shooting guards on the aft deck',
    caption: '04 / First-Person Finale — camera snaps to FPS for the Yachtmaster boss fight.',
  },
];

export interface GameFaqItem {
  question: string;
  answer: string;
}

export const WOLFEPSTEIN_FAQ: GameFaqItem[] = [
  {
    question: 'What kind of game is Wolfepstein 3D?',
    answer:
      'Wolfepstein 3D is a two-phase retro 3D stealth-action satire. Each level opens in overhead sneaking mode (gift box, silenced .22, Evidence pickups, redacted Naughty List rules) and ends in a first-person boomer-shooter boss fight.',
  },
  {
    question: 'How much does Wolfepstein 3D cost?',
    answer:
      'Wolfepstein 3D Level 1 is releasing as Pay What You Can on itch.io, with ongoing Levels 2–4 work-in-progress builds shared early through the Secret 3rd Thing Patreon Studio Pass.',
  },
  {
    question: 'Can I play Wolfepstein 3D in a web browser or on PC?',
    answer:
      'Yes. Level 1 is built with plain Three.js scripts to run in modern desktop browsers as well as downloadable desktop builds.',
  },
  {
    question: 'Is Wolfepstein 3D based on real living people?',
    answer:
      'No. It is deadpan fictional satire starring Santa Claus (N. Kringle, GS-14) against invented archetypes on the fictional compound of Little St. Nick, with no real living persons or real-world victims depicted.',
  },
];

export const REASONABLE_MAN_FAQ: GameFaqItem[] = [
  {
    question: 'When can I play A Reasonable Man in my browser?',
    answer:
      'The Act 1 browser prototype is built and dropping shortly. Join the build alert list on this page or follow us on itch.io to play right when it goes live.',
  },
  {
    question: 'How do you play A Reasonable Man?',
    answer:
      'You run Lot 14B in Alder Bend and need one 22-foot commercial sewer hookup approved. Click municipal offices on the parcel map while they are open, submit forms before windows close at 11:45 AM, track missing stamps in CalcPro 98, and choose dialogue options (1–4) carefully unless you want a $35 decorum fine.',
  },
  {
    question: 'How long is Act 1, and what comes in Acts 2 and 3?',
    answer:
      'Most players spend 10–20 minutes hunting prerequisite stamps and dialogue branches across the town counters. Acts 2 and 3 are in active planning for the Secret 3rd Thing Patreon Studio Pass.',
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
