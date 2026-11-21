// ============================================================================
// HIRE US (/hire/) — MARKETING, AI ADS & SEO
// Edit pricing, booking link (Cal.com / Calendly), case studies, and form
// endpoint here without touching page templates.
// ============================================================================

export interface ServicePillar {
  code: string;
  title: string;
  tagline: string;
  startingAt: string;
  turnaround: string;
  deliverables: string[];
  featuredOffer?: {
    name: string;
    detail: string;
  };
}

export interface CaseStudySlot {
  index: string;
  brand: string;
  category: string;
  brief: string;
  made: string;
  result: string;
  status: 'LIVE' | 'READY SLOT';
}

export const HIRE_DATA = {
  kicker: 'COMMERCIAL STUDIO // B2B & BRANDS',
  headline: 'You have two options. We make the third one.',
  subhead:
    'Most brands pick between a slow $50k agency retainer or generic AI slop nobody finishes watching. Secret 3rd Thing builds comedy-grade AI ads, interactive marketing stunts, and search architecture that actually moves pipeline.',
  contactEmail: 'hello@secret3rdthing.co',
  bookingUrl: '', // Paste Cal.com or Calendly link here to activate the instant booking button.
  formEndpoint: '', // Paste Formspree / Web3Forms endpoint here, or leave blank for direct mailto + copy.

  comparison: [
    {
      label: 'OPTION A',
      title: 'The Legacy Agency',
      points: [
        '6-week deck cycles before a single frame ships',
        'Safe, committee-scrubbed creative people scroll past',
        'Disconnected ad creative, site build, and SEO teams',
      ],
    },
    {
      label: 'OPTION B',
      title: 'Generic DIY AI Slop',
      points: [
        'Uncanny stock-prompt commercials with zero comedic timing',
        'No narrative hook, sound design, or brand taste',
        'Thin wrapper pages that fail both human readers and Google',
      ],
    },
    {
      label: 'OPTION C // SECRET 3RD THING',
      title: 'Studio Craft + Performance Systems',
      points: [
        'Two senior makers: directing, writing, building, and shipping fast',
        'Internet-native AI sketch ads & playable web stunts people share organically',
        'Clean, high-speed technical SEO & AI-search architecture wired to convert',
      ],
    },
  ],

  pillars: [
    {
      code: '01 // CREATIVE & PAID SOCIAL',
      title: 'AI Ads & Viral Creative',
      tagline: 'Thumb-stopping sketch commercials, hook sprints, and launch trailers built with comedy timing and zero agency bloat.',
      startingAt: 'Custom / Sprint Pricing',
      turnaround: '10-Day Sprint',
      featuredOffer: {
        name: 'Starter Sprint: 3 Shorts in 10 Days',
        detail: 'Three scripted, sound-designed vertical ads or comedy spots for one brand, delivered ready for Meta, TikTok & YouTube Shorts.',
      },
      deliverables: [
        'Scripted comedic & high-concept ad angles',
        'AI-assisted video generation + human pacing & sound design',
        'Multiple hook variations for paid creative testing',
        'Product launch trailers & fake-ad social stunts',
      ],
    },
    {
      code: '02 // STUNTS & ACQUISITION',
      title: 'Growth Marketing & Interactive Stunts',
      tagline: 'We turn your marketing into something people voluntarily send to their group chat — microsites, web toys, and playable campaigns.',
      startingAt: 'Campaign / Retainer',
      turnaround: '2–4 Weeks',
      deliverables: [
        'Interactive microsites & shareable browser web toys',
        'Full-funnel landing pages engineered for conversion',
        'Launch stunts & earned-media creative hooks',
        'Creative direction unifying product, social, and web',
      ],
    },
    {
      code: '03 // ORGANIC & AI SEARCH',
      title: 'SEO & Search Engines',
      tagline: 'Technical SEO, high-intent content engines, and free-tool lead magnets built to rank in Google and AI answer engines.',
      startingAt: 'Audit + Build / Retainer',
      turnaround: '2–6 Weeks',
      deliverables: [
        'Technical SEO & Core Web Vitals architecture cleanup',
        'Structured schema (JSON-LD), internal linking & programmatic pages',
        'Engineering-as-marketing free tools that earn organic backlinks',
        'Search + AI answer engine (GEO) content strategy',
      ],
    },
  ] as ServicePillar[],

  process: [
    { step: '01', title: 'THE BRIEF', detail: 'One focused call or brief form. Tell us the product, target buyer, and what you refuse to look like.' },
    { step: '02', title: 'THE THIRD ANGLE', detail: 'We pitch 2–3 unexpected creative or search plays you would never get from a traditional shop.' },
    { step: '03', title: 'BUILD & SHIP', detail: 'Direct maker execution — scripts, video cuts, landing pages, or technical SEO shipped in days, not quarters.' },
    { step: '04', title: 'MEASURE & DOUBLE DOWN', detail: 'Read real retention, CTR, and search traction, cut losers ruthlessly, and scale the winners.' },
  ],

  caseStudies: [
    {
      index: '01',
      brand: 'CASE SLOT 01 // AI AD CAMPAIGN',
      category: 'AI ADS & CREATIVE',
      brief: 'Add a verified client brief here when ready to publish.',
      made: '3-spot comedic ad sprint or interactive launch campaign.',
      result: 'Verified metrics go here (never placeholder guesses).',
      status: 'READY SLOT',
    },
    {
      index: '02',
      brand: 'CASE SLOT 02 // INTERACTIVE STUNT',
      category: 'GROWTH & WEB TOY',
      brief: 'Add a verified microsite or interactive stunt brief here.',
      made: 'Custom web tool + social distribution hooks.',
      result: 'Verified traffic, signups, or backlinks go here.',
      status: 'READY SLOT',
    },
    {
      index: '03',
      brand: 'CASE SLOT 03 // SEO ARCHITECTURE',
      category: 'TECHNICAL SEO & GEO',
      brief: 'Add a verified technical SEO rebuild or content system brief here.',
      made: 'Clean static performance, schema markup, and tool-led landing pages.',
      result: 'Verified organic impressions & ranking lift go here.',
      status: 'READY SLOT',
    },
  ] as CaseStudySlot[],

  clientLogos: [
    'CLIENT SLOT 01',
    'CLIENT SLOT 02',
    'CLIENT SLOT 03',
    'CLIENT SLOT 04',
  ],

  bossSummary: {
    title: 'Executive Summary — Secret 3rd Thing',
    subtitle: 'Senior Two-Person Creative, Paid Social & Technical SEO Partner',
    bullets: [
      'Direct access to senior makers — zero junior handoffs or bloated agency overhead.',
      'Fast 10-day creative sprints (3 custom video ads) built for paid social creative testing.',
      'Technical SEO, structured schema, and high-speed static web architecture built in-house.',
      'Interactive web tools and stunts engineered to earn organic shares and backlinks.',
    ],
  },
} as const;
