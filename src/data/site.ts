// ============================================================================
// SITE CONFIGURATION & HOME HERO CHANNELS
// Edit this file to update studio links, nav labels, or swap the 3 live hero
// video channels (Trailer, Sketch TV, Studio Reel).
// ============================================================================

export type MediaSourceType = 'standby' | 'hls' | 'mp4' | 'youtube' | 'tiktok';

export interface MediaSlot {
  /** Use 'standby' before uploading video, or switch to 'hls', 'mp4', 'youtube', or 'tiktok'. */
  sourceType: MediaSourceType;
  /** Paste HLS (.m3u8), MP4 URL, YouTube video ID/URL, or TikTok video ID/URL here. */
  url: string;
  /** Optional custom poster image URL (defaults to official Venn title card still if blank). */
  posterUrl?: string;
  /** Optional lightweight muted MP4 loop (<2.5 MB) for instant autoplay hero previews. */
  loopUrl?: string;
}

export interface HeroChannel {
  id: string;
  channelCode: string;
  tabLabel: string;
  badge: string;
  title: string;
  description: string;
  ctaLabel: string;
  ctaHref: string;
  secondaryLabel: string;
  secondaryHref: string;
  media: MediaSlot;
}

export const SITE = {
  name: 'SECRET 3RD THING',
  title: 'Secret 3rd Thing',
  url: 'https://secret3rdthing.co',
  email: 'hello@secret3rdthing.co',
  tagline: 'Two-person game studio, AI sketch comedy network, secret lab, and creative growth shop.',
  manifesto: 'You have two options. We make the third one.',
  ogImage: 'https://secret3rdthing.co/share.png',
  ogImageAlt: 'Secret 3rd Thing — CH. 03 Broadcast emblem with CMY Venn diagram and glowing cyan eye',
  analytics: {
    // Optional: add Plausible or GoatCounter later without editing layout code.
    plausibleDomain: '',
    plausibleSrc: '',
  },
} as const;

export const STATION_ID = {
  title: 'CH. 03 STATION ID',
  videoUrl: '/media/s3t-titlecard-sound.mp4',
  audioUrl: '/media/s3t-stinger.mp3',
  markUrl: '/brand/s3t-mark.png',
  stillUrl: '/brand/s3t-titlecard-still.png',
} as const;

export const NAV_LINKS = [
  { id: 'watch', label: 'WATCH', href: '/watch/', note: 'AI Sketch TV' },
  { id: 'play', label: 'PLAY', href: '/play/', note: 'Games' },
  { id: 'vault', label: 'VAULT', href: '/vault/', note: 'Apps & Free Drops' },
  { id: 'store', label: 'STORE', href: '/store/', note: 'Supply' },
  { id: 'hire', label: 'HIRE', href: '/hire/', note: 'Marketing · Ads · SEO' },
] as const;

/**
 * /subscribe/
 * listEndpoint — paste a Buttondown, Loops, or Formspree URL. A non-empty
 *   value POSTs { email, source: 'subscribe' }. Blank opens a mailto draft
 *   to fallbackEmail.
 * patreonUrl — paste a Patreon page URL to show the support button. Blank hides it.
 */
export const SUBSCRIBE = {
  listEndpoint: '',
  fallbackEmail: 'hello@secret3rdthing.co',
  patreonUrl: '',
  path: '/subscribe/',
  kicker: 'CH. 03 // EMAIL LIST',
  headline: 'SUBSCRIBE',
  invite: 'Join the Secret 3rd Thing email list.',
  linkLabel: 'Subscribe — Email list',
  pageTitle: 'Subscribe | Secret 3rd Thing',
  pageDescription: 'Join the Secret 3rd Thing email list.',
  emailLabel: 'EMAIL ADDRESS',
  emailPlaceholder: 'you@domain.com',
  submitLabel: 'JOIN THE LIST',
  mailtoSubject: 'Secret 3rd Thing email list',
  mailtoBody: 'Please add me to the Secret 3rd Thing email list.\n\nEmail: {email}',
  statusSending: 'SENDING...',
  statusSuccess: 'YOU ARE ON THE LIST.',
  statusOpened: 'OPENED EMAIL DRAFT TO {email}.',
  statusFailed: 'POST FAILED — OPENING EMAIL CLIENT AS BACKUP.',
  patreonKicker: 'SUPPORT',
  patreonHeading: 'SUPPORT ON PATREON',
  patreonNote: 'Support Secret 3rd Thing on Patreon.',
  patreonButton: 'Support on Patreon',
};

export const SOCIAL_LINKS = [
  // Paste full profile URLs as channels launch; blank entries stay hidden until populated.
  { label: 'YouTube', href: '' },
  { label: 'TikTok', href: '' },
  { label: 'X / Twitter', href: '' },
  { label: 'Instagram', href: '' },
] as const;

/**
 * HOME HERO LIVE-SWITCHING CHANNELS
 * To put your finished game trailer live on Day 1:
 *   1. Change `sourceType` to 'hls' (Cloudflare/Bunny Stream), 'mp4', or 'youtube'
 *   2. Paste the URL or YouTube ID into `url`
 *   3. Push to main — no layout code changes required.
 */
export const HERO_CHANNELS: HeroChannel[] = [
  {
    id: 'trailer',
    channelCode: 'CH.01',
    tabLabel: 'CH.01 GAME TRAILER',
    badge: 'FEATURED BROADCAST',
    title: 'WOLFEPSTEIN 3D',
    description:
      'Official reveal trailer stream for Level 1. Pay what you can — retro-3D action chaos from Secret 3rd Thing.',
    ctaLabel: 'ENTER PLAY PAGE',
    ctaHref: '/play/',
    secondaryLabel: 'LEVEL 2 ALERTS',
    secondaryHref: '/play/#alerts',
    media: {
      sourceType: 'standby',
      url: '',
      posterUrl: '/brand/s3t-titlecard-still.png',
      loopUrl: '',
    },
  },
  {
    id: 'sketches',
    channelCode: 'CH.02',
    tabLabel: 'CH.02 SKETCH TV',
    badge: 'LATE-NIGHT AI COMEDY',
    title: 'SECRET 3RD THING SKETCH NETWORK',
    description:
      'Original AI sketch comedy, fake commercials, Kaiju Files, Filthy John McTaggart, and weird short-form drops.',
    ctaLabel: 'WATCH SKETCH TV',
    ctaHref: '/watch/',
    secondaryLabel: 'WEEKLY TV GUIDE',
    secondaryHref: '/#tv-guide',
    media: {
      sourceType: 'standby',
      url: '',
      posterUrl: '/brand/s3t-titlecard-still.png',
      loopUrl: '',
    },
  },
  {
    id: 'studio',
    channelCode: 'CH.03',
    tabLabel: 'CH.03 STUDIO REEL',
    badge: 'MARKETING · ADS · SEO',
    title: 'WE BUILD THE THIRD OPTION',
    description:
      'Scroll-stopping AI ads, viral web stunts, and search engines built by the same two-person studio shipping games and comedy.',
    ctaLabel: 'HIRE THE STUDIO',
    ctaHref: '/hire/',
    secondaryLabel: 'BOSS-SAFE DECK',
    secondaryHref: '/hire/?mode=boss',
    media: {
      sourceType: 'standby',
      url: '',
      posterUrl: '/brand/s3t-titlecard-still.png',
      loopUrl: '',
    },
  },
];
