// ============================================================================
// THE COMMISSARY / STORE (/store/)
// Paste a Lemon Squeezy, Gumroad, Stripe Payment Link, or Shopify URL into
// `checkoutUrl` on any item to immediately flip it from COMING SOON to BUY NOW.
// ============================================================================

export interface StoreDrop {
  id: string;
  sku: string;
  title: string;
  type: 'DIGITAL EDITION' | 'PHYSICAL MERCH' | 'ASSET PACK';
  priceLabel: string;
  status: 'COMING SOON' | 'PRE-ORDER' | 'IN STOCK';
  description: string;
  includes: string[];
  checkoutUrl: string;
  imageUrl?: string;
}

export const STORE_CONFIG = {
  heading: 'THE COMMISSARY',
  subheading: 'Limited merch drops, game supporter packs, and studio digital kits.',
  waitlistEndpoint: '', // Optional Formspree / Buttondown URL
  fallbackEmail: 'hello@secret3rdthing.co',
} as const;

export const STORE_DROPS: StoreDrop[] = [
  {
    id: 'wolfepstein-supporter-pack',
    sku: 'DROP-001',
    title: 'Wolfepstein 3D — Supporter Pack',
    type: 'DIGITAL EDITION',
    priceLabel: 'PAY WHAT YOU CAN',
    status: 'COMING SOON',
    description:
      'Level 1 build access, high-res key art, studio behind-the-scenes dossier, and digital soundtrack cuts.',
    includes: ['Level 1 downloadable build link', '4K desktop & phone wallpapers', 'Early dev notes'],
    checkoutUrl: '',
  },
  {
    id: 'ch03-heavyweight-tee',
    sku: 'DROP-002',
    title: 'CH. 03 Venn Eye Studio Tee',
    type: 'PHYSICAL MERCH',
    priceLabel: 'DROP 001',
    status: 'COMING SOON',
    description:
      'Heavyweight black garment-dyed tee featuring the CMY Venn Eye emblem on the chest and Channel 3 broadcast spec back print.',
    includes: ['CMY 3-Venn front emblem', 'Broadcast spec rear grid', 'Small-batch drop'],
    checkoutUrl: '',
  },
  {
    id: 'studio-broadcast-kit',
    sku: 'DROP-003',
    title: 'Channel 3 Creator & Prompt Kit',
    type: 'ASSET PACK',
    priceLabel: 'DIGITAL PACK',
    status: 'COMING SOON',
    description:
      'Our favorite broadcast overlays, CRT textures, sound stingers, and sketch pre-production templates.',
    includes: ['CRT & broadcast bumper templates', 'Audio stingers & transition SFX', 'Sketch beat sheets'],
    checkoutUrl: '',
  },
];
