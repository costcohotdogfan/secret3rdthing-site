// ============================================================================
// SKETCH TV CATALOG (/watch/)
// Put your newest sketch at the top of `SKETCHES`.
// Supports both 16:9 widescreen sketches and 9:16 vertical shorts!
// To make a slot live: change sourceType ('hls', 'mp4', 'youtube', 'tiktok')
// and paste the stream URL or video ID into `mediaUrl`.
// ============================================================================

import type { MediaSourceType } from './site';

export type SketchCategory = 'AI SKETCHES' | 'FAKE ADS' | 'TRAILERS' | 'SERIES' | 'SHORTS';

export interface SketchItem {
  id: string;
  channelCode: string;
  title: string;
  category: SketchCategory;
  aspect: '16:9' | '9:16';
  duration: string;
  dateLabel: string;
  tagline: string;
  featured?: boolean;
  sourceType: MediaSourceType;
  mediaUrl: string;
  posterUrl?: string;
}

export const SKETCH_CATEGORIES: Array<'ALL' | SketchCategory> = [
  'ALL',
  'AI SKETCHES',
  'FAKE ADS',
  'TRAILERS',
  'SERIES',
  'SHORTS',
];

export const SKETCHES: SketchItem[] = [
  {
    id: 'wolfepstein-3d-trailer',
    channelCode: 'CH.01',
    title: 'Wolfepstein 3D — Reveal Trailer Slot',
    category: 'TRAILERS',
    aspect: '16:9',
    duration: 'TRAILER CUT',
    dateLabel: 'GAME REVEAL',
    tagline: 'Streaming trailer slot for Level 1. Ready for HLS, MP4, or YouTube embed.',
    featured: true,
    sourceType: 'standby',
    mediaUrl: '',
    posterUrl: '/brand/s3t-titlecard-still.png',
  },
  {
    id: 'kaiju-files',
    channelCode: 'CH.02',
    title: 'Kaiju Files',
    category: 'AI SKETCHES',
    aspect: '9:16',
    duration: 'SHORT SERIES',
    dateLabel: 'ON DECK',
    tagline: 'Giant monster bureaucracy, awkward kaiju dance-offs, and micro-disaster comedy.',
    sourceType: 'standby',
    mediaUrl: '',
    posterUrl: '/brand/s3t-titlecard-still.png',
  },
  {
    id: 'filthy-john',
    channelCode: 'CH.04',
    title: 'Filthy John McTaggart',
    category: 'AI SKETCHES',
    aspect: '16:9',
    duration: 'SKETCH',
    dateLabel: 'ON DECK',
    tagline: 'Hard-boiled retro detective trouble. Paste the final cut URL when selected.',
    sourceType: 'standby',
    mediaUrl: '',
    posterUrl: '/brand/s3t-titlecard-still.png',
  },
  {
    id: 'chairman-boyfriend',
    channelCode: 'CH.05',
    title: 'Secret Billionaire Communist Chairman Boyfriend',
    category: 'SERIES',
    aspect: '9:16',
    duration: 'EPISODE 01',
    dateLabel: 'SERIES',
    tagline: 'Vertical romantic thriller meets absurd ideological collision.',
    sourceType: 'standby',
    mediaUrl: '',
    posterUrl: '/brand/s3t-titlecard-still.png',
  },
  {
    id: 'fake-ad-slot',
    channelCode: 'CH.06',
    title: '3rd Option Commercial Break',
    category: 'FAKE ADS',
    aspect: '16:9',
    duration: '30 SEC SPOT',
    dateLabel: 'AD SPEC',
    tagline: 'High-concept fake commercial showcasing what we build for brands on /hire/.',
    sourceType: 'standby',
    mediaUrl: '',
    posterUrl: '/brand/s3t-titlecard-still.png',
  },
  {
    id: 'weekly-short-slot',
    channelCode: 'CH.07',
    title: 'Latest 9:16 Studio Short',
    category: 'SHORTS',
    aspect: '9:16',
    duration: 'SHORT',
    dateLabel: 'ROTATING',
    tagline: 'Swap in any TikTok ID, YouTube Short ID, or MP4 clip in src/data/sketches.ts.',
    sourceType: 'standby',
    mediaUrl: '',
    posterUrl: '/brand/s3t-titlecard-still.png',
  },
];
