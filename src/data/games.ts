// ============================================================================
// GAMES CATALOG (/play/)
// Flagship game + future studio releases.
// Paste the streaming trailer URL, screenshots, and playable build link here.
// ============================================================================

import type { MediaSlot } from './site';

export interface GameScreenshot {
  title: string;
  caption: string;
  imageUrl: string;
}

export interface GameEntry {
  slug: string;
  title: string;
  kicker: string;
  status: string;
  priceLabel: string;
  logline: string;
  pitch: string;
  specs: Array<{ label: string; value: string }>;
  playLabel: string;
  playHref: string;
  secondaryCtaLabel: string;
  secondaryCtaHref: string;
  trailer: MediaSlot;
  screenshots: GameScreenshot[];
  devlog: Array<{ tag: string; title: string; note: string }>;
  alertConfig: {
    heading: string;
    note: string;
    endpoint: string; // Paste Formspree / Buttondown / Loops URL when ready.
    fallbackEmail: string;
  };
}

export const FLAGSHIP_GAME: GameEntry = {
  slug: 'wolfepstein-3d',
  title: 'WOLFEPSTEIN 3D',
  kicker: 'FLAGSHIP RELEASE // LEVEL 1',
  status: 'LEVEL 1 READY',
  priceLabel: 'Pay what you can',
  logline: 'A two-person retro-3D action game built off the beaten line.',
  pitch:
    'Infiltrate, improvise, and survive Level 1 of Wolfepstein 3D. Designed as an ultra-dense playable vertical slice — stream the trailer above as soon as the final cut drops, grab Level 1, and join the alert list for Level 2.',
  specs: [
    { label: 'STATUS', value: 'Level 1' },
    { label: 'MODEL', value: 'Pay what you can' },
    { label: 'STUDIO', value: 'Secret 3rd Thing' },
    { label: 'FORMAT', value: 'Playable Build + Streaming Trailer' },
  ],
  playLabel: 'PLAY LEVEL 1',
  // Replace '#alerts' with your itch.io, Steam, or web build URL once hosted.
  playHref: '#alerts',
  secondaryCtaLabel: 'WATCH STATION ID',
  secondaryCtaHref: '#station-id',
  trailer: {
    sourceType: 'standby',
    url: '',
    posterUrl: '/brand/s3t-titlecard-still.png',
    loopUrl: '',
  },
  screenshots: [
    {
      title: 'STILL 01 // INFILTRATION',
      caption: 'Drop in-game screenshot 01 here in src/data/games.ts.',
      imageUrl: '',
    },
    {
      title: 'STILL 02 // OBJECTIVE',
      caption: 'Drop in-game screenshot 02 here in src/data/games.ts.',
      imageUrl: '',
    },
    {
      title: 'STILL 03 // EXTRACTION',
      caption: 'Drop in-game screenshot 03 here in src/data/games.ts.',
      imageUrl: '',
    },
  ],
  devlog: [
    {
      tag: 'TRAILER SLOT',
      title: 'Streaming Trailer Stage Armed',
      note: 'Ready for HLS (.m3u8), direct MP4, or YouTube embed as soon as the final trailer cut is locked.',
    },
    {
      tag: 'LEVEL 1',
      title: 'Pay-What-You-Can Release Window',
      note: 'Playable build and supporter bundle links plug directly into the action bar above.',
    },
  ],
  alertConfig: {
    heading: 'GET NOTIFIED WHEN THE TRAILER & LEVEL 2 DROP',
    note: 'No spam. Only major Wolfepstein 3D drops and playable builds.',
    endpoint: '',
    fallbackEmail: 'hello@secret3rdthing.co',
  },
};

export const UPCOMING_GAMES = [
  {
    code: 'GAME 02',
    title: 'PROJECT: [REDACTED]',
    status: 'IN THE LAB',
    summary:
      'Early prototypes cooking alongside our comedy shorts and web experiments. Follow the Weekly TV Guide for first reveals.',
    href: '/vault/',
  },
] as const;
