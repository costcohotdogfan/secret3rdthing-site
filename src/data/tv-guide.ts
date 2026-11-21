// ============================================================================
// WEEKLY CHANNEL 3 TV GUIDE
// Edit this file each week for your live site schedule AND click
// "EXPORT WEEKLY GRAPHIC" on the site to download a ready-to-post PNG!
// ============================================================================

export type GuideStatus = 'PREMIERE' | 'LIVE' | 'DROP' | 'UPCOMING';

export interface TvGuideSlot {
  id: string;
  day: 'MON' | 'TUE' | 'WED' | 'THU' | 'FRI' | 'SAT' | 'SUN';
  time: string;
  channel: string;
  title: string;
  description: string;
  category: 'SKETCH' | 'GAME' | 'VAULT' | 'LIVE' | 'COMMUNITY';
  status: GuideStatus;
  href: string;
}

export interface TvGuideConfig {
  networkName: string;
  issueLabel: string;
  weekLabel: string;
  tagline: string;
  slots: TvGuideSlot[];
}

export const TV_GUIDE: TvGuideConfig = {
  networkName: 'CH. 03 // BROADCAST SCHEDULE',
  issueLabel: 'WEEKLY TV GUIDE',
  weekLabel: 'THIS WEEK ON SECRET 3RD THING',
  tagline: 'New AI sketch comedy, game dev drops, and free tools from the lab.',
  slots: [
    {
      id: 'mon-kaiju',
      day: 'MON',
      time: '8:00 PM',
      channel: 'CH.02',
      title: 'KAIJU FILES — BROADCAST CUT',
      description: 'Monster-scale workplace comedy & archival chaos in Sketch TV.',
      category: 'SKETCH',
      status: 'UPCOMING',
      href: '/watch/#kaiju-files',
    },
    {
      id: 'wed-wolfepstein',
      day: 'WED',
      time: '6:00 PM',
      channel: 'CH.01',
      title: 'WOLFEPSTEIN 3D — TRAILER STREAM',
      description: 'Level 1 footage, mission debrief & devlog updates on the Play deck.',
      category: 'GAME',
      status: 'LIVE',
      href: '/play/',
    },
    {
      id: 'thu-vault',
      day: 'THU',
      time: '4:00 PM',
      channel: 'LAB',
      title: 'THE VAULT — CARD MAKER & LAB TOOLS',
      description: 'Make custom A/B/3rd Option cards free. Luke’s AI Usage Meter & ShotChecker prepping.',
      category: 'VAULT',
      status: 'DROP',
      href: '/vault/',
    },
    {
      id: 'fri-john',
      day: 'FRI',
      time: '9:30 PM',
      channel: 'CH.02',
      title: 'FILTHY JOHN MCTAGGART — LATE NIGHT',
      description: 'Prime-time weirdness & fake commercial breaks on Channel 3.',
      category: 'SKETCH',
      status: 'PREMIERE',
      href: '/watch/#filthy-john',
    },
    {
      id: 'sat-ab',
      day: 'SAT',
      time: '12:00 PM',
      channel: 'CH.03',
      title: 'AUDIENCE A & B SUBMISSIONS',
      description: 'Send us your impossible binary. Best submissions turn into THIRD.EXE cards & shorts.',
      category: 'COMMUNITY',
      status: 'LIVE',
      href: '/submit/',
    },
    {
      id: 'sun-hire',
      day: 'SUN',
      time: 'ALL DAY',
      channel: 'B2B',
      title: 'OPEN FOR BRAND BRIEFINGS',
      description: 'Booking AI ad sprints, viral stunts & SEO rebuilds for upcoming launch windows.',
      category: 'LIVE',
      status: 'LIVE',
      href: '/hire/',
    },
  ],
};
