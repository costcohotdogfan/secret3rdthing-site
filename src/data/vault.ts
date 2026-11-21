// ============================================================================
// THE VAULT (/vault/)
// Home for apps, web toys, creator utilities, and secret free things.
// To launch AI Usage Meter or ShotChecker: change `status` to 'LIVE',
// add its `href`, and push.
// ============================================================================

export type VaultStatus = 'LIVE' | 'IN THE LAB' | 'IN DEVELOPMENT' | 'CLASSIFIED';

export interface VaultDrop {
  id: string;
  number: string;
  title: string;
  category: 'WEB TOY' | 'APP' | 'CREATOR TOOL' | 'CLASSIFIED';
  status: VaultStatus;
  badge: string;
  creator: string;
  summary: string;
  features: string[];
  ctaLabel: string;
  href: string;
  external?: boolean;
  secret?: boolean;
}

export const VAULT_DROPS: VaultDrop[] = [
  {
    id: 'card-maker',
    number: 'DROP #001',
    title: '3rd Option Card Maker',
    category: 'WEB TOY',
    status: 'LIVE',
    badge: 'FREE WEB TOY',
    creator: 'Secret 3rd Thing',
    summary:
      'Type any tired A vs. B false binary, pick a THIRD.EXE or CH. 03 Venn Broadcast theme, export a sharp 1200×675 PNG card, and pitch it straight to our studio.',
    features: [
      '4 visual modes: CRT Terminal, Split-Flap, reCAPTCHA, CH. 03 Venn Bumper',
      '1-click PNG download for socials & slides',
      'Send directly into our /submit/ queue with credit',
    ],
    ctaLabel: 'LAUNCH CARD MAKER',
    href: '/vault/card-maker/',
  },
  {
    id: 'ai-usage-meter',
    number: 'DROP #002',
    title: 'AI Usage Meter',
    category: 'APP',
    status: 'IN THE LAB',
    badge: 'APP // BY LUKE',
    creator: 'Luke · Secret 3rd Thing',
    summary:
      'A clean utility built in-house to track and visualize AI tool usage, token burn, and session pace without flying blind.',
    features: [
      'Real-time usage visibility for daily AI workflows',
      'Built out of our own production pipeline',
      'Free lab release — paste live app or repo URL here when public',
    ],
    ctaLabel: 'REQUEST EARLY ACCESS',
    href: '',
  },
  {
    id: 'shotchecker',
    number: 'DROP #003',
    title: 'ShotChecker',
    category: 'CREATOR TOOL',
    status: 'IN DEVELOPMENT',
    badge: 'CREATOR UTILITY',
    creator: 'Secret 3rd Thing',
    summary:
      'Shot verification and visual consistency checker born from building multi-shot AI comedy sketches and trailers.',
    features: [
      'Side-by-side shot & continuity review workflow',
      'Built for AI filmmakers, sketch teams & commercial editors',
      'Drop link activates here as soon as the public release is packaged',
    ],
    ctaLabel: 'JOIN WAITLIST',
    href: '',
  },
  {
    id: 'signal-333',
    number: 'DROP #004',
    title: 'Signal #333 — Binary Breaker',
    category: 'CLASSIFIED',
    status: 'CLASSIFIED',
    badge: 'SECRET FREE DROP',
    creator: 'CH. 03 Transmission',
    summary:
      'Hidden arcade mini-game locked behind frequency 333. Open the command console (⌘K) and tune to 333 to unlock it right here.',
    features: [
      'Playable retro CRT dodge-and-score mini-game',
      'Works on keyboard and touch screens',
      'Local high-score tracker saved in browser',
    ],
    ctaLabel: 'ENTER CODE 333 IN ⌘K',
    href: '#signal-333',
    secret: true,
  },
];
