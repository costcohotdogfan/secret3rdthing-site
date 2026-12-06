/**
 * Roster of original stylized 3D meme-landscape targets + asset preloader.
 *
 * hasWig     → 2-layer headgear: first on-beat hit pops the hat, second pops the wig underneath.
 * isBigBooty → oversized rear hitbox + on-beat hip shake (Beat 1 Booty → Beat 2 Hat showcase).
 */

export const CHARACTERS = [
  {
    id: "miner",
    name: "Cletus",
    title: "3rd-Shift Pickaxe Veteran",
    hatLabel: "Oversized Brass-Lamp Hard Hat",
    points: 100,
    speedMul: 0.92,
    lanes: ["ledge", "trestle", "fg_left", "fg_right"],
    hasWig: false,
    isBigBooty: false,
    emoji: "⛑️",
    bio: "Three decades in Shaft 9, zero hazard pay. Loves standing right under loose coal seams.",
    linesHit: ["CLEAN SMOOVE OFF!", "MY SAFETY RATING!", "HARD HAT ORBITAL!"],
    linesDud: ["WATCH THE OVERALLS!", "HEY, THAT'S DENIM!", "AIM FOR THE DOME!"],
  },
  {
    id: "mullet",
    name: "Bucky",
    title: "Midnight Tunnel Podcaster",
    hatLabel: "Trucker Cap + Elvis Mullet Wig",
    points: 140,
    speedMul: 1.08,
    lanes: ["ledge", "trestle", "cart"],
    hasWig: true,
    isBigBooty: false,
    emoji: "🧢",
    bio: "Recording acoustic coal-mine episodes straight to a foam mic. Hair reaches 4 feet above sea level.",
    linesHit: ["NOT THE MULLET!!", "BLOWN SMOOVE OFF!", "CANCELLED THE HAIRLINE!"],
    linesDud: ["WATCH MY FLANNEL!", "THAT HIT THE MIC CORD!", "UP TOP, BROTHER!"],
  },
  {
    id: "intern",
    name: "Kyle",
    title: "Doomscrolling Night Intern",
    hatLabel: "Jumbo Cyan/Magenta Gaming Headset",
    points: 130,
    speedMul: 1.15,
    lanes: ["trestle", "ledge", "fg_right", "fg_left"],
    hasWig: false,
    isBigBooty: false,
    emoji: "🎧",
    bio: "Paid in exposure and glowing screen time. Can't hear approaching minecarts through 90dB bass.",
    linesHit: ["DISCONNECTED SMOOVE!", "MY SPONSORED HEADSET!", "UNPAIRED!!"],
    linesDud: ["DUDE, MY VEST!", "NOT THE PHONE!!", "AIM HIGHER BRO!"],
  },
  {
    id: "baron",
    name: "Boss Haggard",
    title: "Victorian Coal Syndicate Tycoon",
    hatLabel: "Tall Gold-Banded Silk Top Hat",
    points: 220,
    speedMul: 0.85,
    lanes: ["ledge", "fg_left", "fg_right", "trestle"],
    hasWig: false,
    isBigBooty: false,
    emoji: "🎩",
    bio: "Hoarding every last lump of coal on the trestle. That towering silk top hat screams high-value target.",
    linesHit: ["MY EQUITY!!", "TOP HAT TO THE MOON!", "UNION WINS THIS ONE!"],
    linesDud: ["MY TAILCOAT!!", "DO YOU KNOW WHO I AM?!", "RUINED MY VELVET!"],
  },
  {
    id: "canary",
    name: "Canary-9",
    title: "Runaway Cart Safety Inspector",
    hatLabel: "Glowing Crimson Siren Dome Helmet",
    points: 190,
    speedMul: 1.32,
    lanes: ["cart", "trestle", "ledge"],
    hasWig: false,
    isBigBooty: false,
    emoji: "🚨",
    bio: "Rides steel minecarts at breakneck speed auditing hat heights with a blinking red roof light.",
    linesHit: ["CODE ZERO VIOLATION!", "SIREN DECOMMISSIONED!", "SMOOVE OFF THE RAILS!"],
    linesDud: ["STOP THE CART!!", "MY CLIPBOARD!!", "NOT REGULATED!"],
  },
  {
    id: "booty",
    name: "Big Earl",
    title: "Shaft 9 Heavyweight",
    hatLabel: "Crimson Outlaw Stetson",
    points: 180,
    speedMul: 0.88,
    lanes: ["trestle", "ledge", "fg_left", "fg_right"],
    hasWig: false,
    isBigBooty: true,
    emoji: "🤠",
    bio: "Hauls two tons of coal a shift and twice that in the back of his overalls. Every stomp shakes the trestle.",
    linesHit: ["SMOOVE OFF THE STETSON!", "THAT'S A HEAVY LOAD!", "TRUNK POPPED CLEAN!"],
    linesDud: ["WATCH THE DENIM!!", "EYES UP TOP, PARTNER!", "DON'T GRAZE THE CARGO!"],
  },
  {
    id: "wiggy",
    name: "Slick Rick",
    title: "Two-Layer Hairpiece Outlaw",
    hatLabel: "Derby Top Hat + Pompadour Wig",
    points: 200,
    speedMul: 0.96,
    lanes: ["trestle", "ledge", "cart", "fg_right"],
    hasWig: true,
    isBigBooty: false,
    emoji: "💈",
    bio: "Keeps a derby on top of a pompadour on top of a secret. Takes two clean shots to see the truth.",
    linesHit: ["HAT AND RUG GONE!!", "POMPADOUR ORBITAL!", "EXPOSED THE DOME!"],
    linesDud: ["MIND THE PINSTRIPES!", "NOT THE BOLO TIE!", "AIM FOR THE TOPPER!"],
  },
];

// Mirrors assets/art/sprites_meta.json (used only if that file fails to load).
export const DEFAULT_META = {
  panorama: { w: 2048, h: 1152 },
  rifle: { w: 720, h: 445 },
  characters: {
    miner: {
      fullW: 239,
      fullH: 560,
      splitFrac: 0.218,
      hasWig: false,
      hat: { w: 130, h: 128, rx: 0.0837, ry: 0.0, rw: 0.5439, rh: 0.2286 },
      body: { w: 239, h: 443, rx: 0.0, ry: 0.2089, rw: 1.0, rh: 0.7911 },
      faceAnchor: { rx: 0.16, ry: 0.2, rw: 0.44, rh: 0.14, eyeLx: 0.255, eyeRx: 0.42, eyeY: 0.246, mouthX: 0.32, mouthY: 0.308, scale: 0.72 },
    },
    mullet: {
      fullW: 247,
      fullH: 560,
      splitFrac: 0.236,
      hasWig: true,
      hat: { w: 128, h: 79, rx: 0.2834, ry: 0.0, rw: 0.5182, rh: 0.1411 },
      wig: { w: 125, h: 106, rx: 0.2874, ry: 0.0571, rw: 0.5061, rh: 0.1893 },
      body: { w: 247, h: 433, rx: 0.0, ry: 0.2268, rw: 1.0, rh: 0.7732 },
      faceAnchor: { rx: 0.34, ry: 0.24, rw: 0.34, rh: 0.16, eyeLx: 0.45, eyeRx: 0.568, eyeY: 0.296, mouthX: 0.505, mouthY: 0.368, scale: 0.78 },
    },
    intern: {
      fullW: 184,
      fullH: 560,
      splitFrac: 0.235,
      hasWig: false,
      hat: { w: 141, h: 145, rx: 0.0978, ry: 0.0, rw: 0.7663, rh: 0.2589 },
      body: { w: 184, h: 530, rx: 0.0, ry: 0.0536, rw: 1.0, rh: 0.9464 },
      faceAnchor: { rx: 0.22, ry: 0.15, rw: 0.42, rh: 0.14, eyeLx: 0.325, eyeRx: 0.505, eyeY: 0.212, mouthX: 0.415, mouthY: 0.268, scale: 0.68 },
    },
    baron: {
      fullW: 245,
      fullH: 560,
      splitFrac: 0.216,
      hasWig: false,
      hat: { w: 137, h: 127, rx: 0.2612, ry: 0.0, rw: 0.5592, rh: 0.2268 },
      body: { w: 245, h: 444, rx: 0.0, ry: 0.2071, rw: 1.0, rh: 0.7929 },
      faceAnchor: { rx: 0.34, ry: 0.21, rw: 0.38, rh: 0.14, eyeLx: 0.438, eyeRx: 0.588, eyeY: 0.258, mouthX: 0.515, mouthY: 0.314, scale: 0.74 },
    },
    canary: {
      fullW: 264,
      fullH: 560,
      splitFrac: 0.246,
      hasWig: false,
      hat: { w: 155, h: 144, rx: 0.2083, ry: 0.0, rw: 0.5871, rh: 0.2571 },
      body: { w: 264, h: 427, rx: 0.0, ry: 0.2375, rw: 1.0, rh: 0.7625 },
      faceAnchor: { rx: 0.26, ry: 0.23, rw: 0.38, rh: 0.15, eyeLx: 0.375, eyeRx: 0.505, eyeY: 0.288, mouthX: 0.435, mouthY: 0.352, scale: 0.8 },
    },
    booty: {
      fullW: 236,
      fullH: 560,
      splitFrac: 0.168,
      hasWig: false,
      hat: { w: 172, h: 100, rx: 0.2542, ry: 0.0, rw: 0.7288, rh: 0.1786 },
      body: { w: 236, h: 471, rx: 0.0, ry: 0.1589, rw: 1.0, rh: 0.8411 },
      faceAnchor: { rx: 0.58, ry: 0.16, rw: 0.28, rh: 0.12, eyeLx: 0.76, eyeRx: 0.79, eyeY: 0.198, mouthX: 0.79, mouthY: 0.248, scale: 0.56, profile: true },
    },
    wiggy: {
      fullW: 174,
      fullH: 560,
      splitFrac: 0.214,
      hasWig: true,
      hat: { w: 106, h: 84, rx: 0.2471, ry: 0.0018, rw: 0.6092, rh: 0.15 },
      wig: { w: 98, h: 60, rx: 0.2931, ry: 0.1179, rw: 0.5632, rh: 0.1071 },
      body: { w: 174, h: 445, rx: 0.0, ry: 0.2054, rw: 1.0, rh: 0.7946 },
      faceAnchor: { rx: 0.42, ry: 0.2, rw: 0.36, rh: 0.12, eyeLx: 0.555, eyeRx: 0.69, eyeY: 0.244, mouthX: 0.635, mouthY: 0.286, scale: 0.58 },
    },
  },
};

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load image: ${src}`));
    img.src = src;
  });
}

export async function loadGameAssets() {
  let meta = DEFAULT_META;
  try {
    const r = await fetch("assets/art/sprites_meta.json", { cache: "no-store" });
    if (r.ok) meta = await r.json();
  } catch {
    // Fallback to DEFAULT_META
  }
  // Any character missing from the fetched meta falls back to the baked-in defaults.
  meta.characters = { ...DEFAULT_META.characters, ...(meta.characters || {}) };

  const [panorama, rifle] = await Promise.all([
    loadImage("assets/art/mine_panorama.jpg"),
    loadImage("assets/art/sniper_rifle.png"),
  ]);

  const sprites = {};
  await Promise.all(
    CHARACTERS.map(async (c) => {
      const [full, hat, body, wig] = await Promise.all([
        loadImage(`assets/art/char_${c.id}_full.png`),
        loadImage(`assets/art/char_${c.id}_hat.png`),
        loadImage(`assets/art/char_${c.id}_body.png`),
        // A missing wig sprite must never break boot: the game falls back to single-layer drawing.
        c.hasWig ? loadImage(`assets/art/char_${c.id}_wig.png`).catch(() => null) : Promise.resolve(null),
      ]);
      sprites[c.id] = { full, hat, wig, body };
    })
  );

  return { meta, panorama, rifle, sprites };
}
