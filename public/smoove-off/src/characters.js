/**
 * Roster of original stylized 3D side-profile meme-landscape targets + asset preloader.
 * Every character features a protruding rear cartoon booty (bootyBox) for Beat 1 Pop -> Beat 2 Hat/Wig/Head combos.
 *
 * hasWig     → 2-layer headgear (hat → wig).
 * hasHeadPop → 3-layer Final Boss (Crown → Powdered Wig → Whole Cartoon Head Smoove Off!).
 * isBigBooty → protruding rear booty hitbox + beat-synced hip shake on every target.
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
    hasHeadPop: false,
    isBigBooty: true,
    emoji: "⛑️",
    bio: "Three decades in Shaft 9, zero hazard pay. Packs a cast-iron pickaxe and two tons of denim caboose.",
    linesHit: ["CLEAN SMOOVE OFF!", "MY SAFETY RATING!", "HARD HAT ORBITAL!"],
    linesDud: ["WATCH THE OVERALLS!", "HEY, THAT'S DENIM!", "AIM FOR BOOTY OR DOME!"],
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
    hasHeadPop: false,
    isBigBooty: true,
    emoji: "🧢",
    bio: "Recording acoustic coal-mine episodes with a double-wide rear bumper and hair reaching 4 feet above sea level.",
    linesHit: ["NOT THE MULLET!!", "BLOWN SMOOVE OFF!", "CANCELLED THE HAIRLINE!"],
    linesDud: ["WATCH MY FLANNEL!", "THAT HIT THE MIC!", "AIM FOR BOOTY OR TOP!"],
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
    hasHeadPop: false,
    isBigBooty: true,
    emoji: "🎧",
    bio: "Slouching forward over his phone so hard his cargo-pant caboose practically orbits Behind him.",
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
    hasHeadPop: false,
    isBigBooty: true,
    emoji: "🎩",
    bio: "Hoarding coal up front and a colossal Victorian bustle behind. Coattails kicked way up.",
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
    hasHeadPop: false,
    isBigBooty: true,
    emoji: "🚨",
    bio: "Pressurized yellow hazmat suit inflates his rear like a weather balloon while riding runaway carts.",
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
    hasHeadPop: false,
    isBigBooty: true,
    emoji: "🤠",
    bio: "The original caboose heavyweight. Every stomp shakes the trestle and puts a huge target on his overalls.",
    linesHit: ["SMOOVE OFF THE STETSON!", "THAT'S A HEAVY LOAD!", "TRUNK POPPED CLEAN!"],
    linesDud: ["WATCH THE DENIM!!", "EYES ON BOOTY OR HAT!", "DON'T GRAZE THE CARGO!"],
  },
  {
    id: "wiggy",
    name: "Slick Rick",
    title: "Two-Layer Hairpiece Outlaw",
    hatLabel: "Bowler Top Hat + Pompadour Wig",
    points: 200,
    speedMul: 0.96,
    lanes: ["trestle", "ledge", "cart", "fg_right"],
    hasWig: true,
    hasHeadPop: false,
    isBigBooty: true,
    emoji: "💈",
    bio: "Bowler hat on top of an orange pompadour, pinstripe rear protruding out back. Takes two clean head shots!",
    linesHit: ["HAT AND RUG GONE!!", "POMPADOUR ORBITAL!", "EXPOSED THE DOME!"],
    linesDud: ["MIND THE PINSTRIPES!", "NOT THE BOLO TIE!", "AIM FOR THE TOPPER!"],
  },
  {
    id: "boss",
    name: "The Coal King",
    title: "Final Boss · 3-Layer Head-Off",
    hatLabel: "Gold Crown → Powdered Wig → Whole Head!",
    points: 450,
    speedMul: 0.72,
    lanes: ["trestle", "ledge"],
    hasWig: true,
    hasHeadPop: true,
    isBigBooty: true,
    isBoss: true,
    emoji: "👑",
    bio: "Final Boss of Shaft 9. Pop his royal booty, knock off the crown, strip the wig, then shoot his whole cartoon head smoove off!",
    linesHit: ["RIGHT OFF THE SHOULDERS!!", "HEAD SMOOVE OFF!!", "DE-CROWNED & DE-DOMED!!"],
    linesDud: ["THAT'S ROYAL VELVET!!", "AIM HIGHER, PEASANT!", "MIND THE GOLD COAT!"],
  },
];

// Mirrors assets/art/sprites_meta.json (used only if that file fails to load).
export const DEFAULT_META = {
  panorama: { w: 2048, h: 1152 },
  rifle: { w: 720, h: 445 },
  characters: {
    miner: {
      fullW: 282, fullH: 560, splitFrac: 0.168, hasWig: false, hasHeadPop: false,
      hat: { w: 180, h: 106, rx: 0.2234, ry: 0.0, rw: 0.6383, rh: 0.1893 },
      body: { w: 282, h: 477, rx: 0.0, ry: 0.1482, rw: 1.0, rh: 0.8518 },
      bootyBox: { rx: 0.01, ry: 0.46, rw: 0.39, rh: 0.30 },
      faceAnchor: { rx: 0.44, ry: 0.15, rw: 0.34, rh: 0.14, eyeLx: 0.625, eyeRx: 0.645, eyeY: 0.198, mouthX: 0.67, mouthY: 0.266, scale: 0.62, profile: true },
    },
    mullet: {
      fullW: 321, fullH: 560, splitFrac: 0.212, hasWig: true, hasHeadPop: false,
      hat: { w: 184, h: 98, rx: 0.2741, ry: 0.0, rw: 0.5732, rh: 0.175 },
      wig: { w: 222, h: 215, rx: 0.1776, ry: 0.0714, rw: 0.6916, rh: 0.3839 },
      body: { w: 321, h: 446, rx: 0.0, ry: 0.2036, rw: 1.0, rh: 0.7964 },
      bootyBox: { rx: 0.01, ry: 0.50, rw: 0.39, rh: 0.28 },
      faceAnchor: { rx: 0.45, ry: 0.22, rw: 0.30, rh: 0.16, eyeLx: 0.67, eyeRx: 0.69, eyeY: 0.268, mouthX: 0.695, mouthY: 0.342, scale: 0.66, profile: true },
    },
    intern: {
      fullW: 374, fullH: 560, splitFrac: 0.285, hasWig: false, hasHeadPop: false,
      hat: { w: 83, h: 168, rx: 0.5134, ry: 0.0, rw: 0.2219, rh: 0.30 },
      body: { w: 374, h: 527, rx: 0.0, ry: 0.0589, rw: 1.0, rh: 0.9411 },
      bootyBox: { rx: 0.01, ry: 0.43, rw: 0.29, rh: 0.23 },
      faceAnchor: { rx: 0.50, ry: 0.12, rw: 0.30, rh: 0.16, eyeLx: 0.708, eyeRx: 0.728, eyeY: 0.194, mouthX: 0.71, mouthY: 0.268, scale: 0.60, profile: true },
    },
    baron: {
      fullW: 438, fullH: 560, splitFrac: 0.172, hasWig: false, hasHeadPop: false,
      hat: { w: 147, h: 104, rx: 0.3562, ry: 0.0, rw: 0.3356, rh: 0.1857 },
      body: { w: 438, h: 473, rx: 0.0, ry: 0.1554, rw: 1.0, rh: 0.8446 },
      bootyBox: { rx: 0.01, ry: 0.43, rw: 0.41, rh: 0.32 },
      faceAnchor: { rx: 0.40, ry: 0.16, rw: 0.28, rh: 0.15, eyeLx: 0.59, eyeRx: 0.61, eyeY: 0.215, mouthX: 0.615, mouthY: 0.285, scale: 0.62, profile: true },
    },
    canary: {
      fullW: 389, fullH: 560, splitFrac: 0.215, hasWig: false, hasHeadPop: false,
      hat: { w: 153, h: 126, rx: 0.3342, ry: 0.0, rw: 0.3933, rh: 0.225 },
      body: { w: 389, h: 445, rx: 0.0, ry: 0.2054, rw: 1.0, rh: 0.7946 },
      bootyBox: { rx: 0.01, ry: 0.48, rw: 0.38, rh: 0.28 },
      faceAnchor: { rx: 0.38, ry: 0.21, rw: 0.28, rh: 0.14, eyeLx: 0.585, eyeRx: 0.605, eyeY: 0.262, mouthX: 0.605, mouthY: 0.328, scale: 0.66, profile: true },
    },
    booty: {
      fullW: 236, fullH: 560, splitFrac: 0.168, hasWig: false, hasHeadPop: false,
      hat: { w: 172, h: 100, rx: 0.2542, ry: 0.0, rw: 0.7288, rh: 0.1786 },
      body: { w: 236, h: 471, rx: 0.0, ry: 0.1589, rw: 1.0, rh: 0.8411 },
      bootyBox: { rx: 0.01, ry: 0.46, rw: 0.43, rh: 0.29 },
      faceAnchor: { rx: 0.58, ry: 0.16, rw: 0.28, rh: 0.12, eyeLx: 0.76, eyeRx: 0.79, eyeY: 0.198, mouthX: 0.79, mouthY: 0.248, scale: 0.56, profile: true },
    },
    wiggy: {
      fullW: 256, fullH: 560, splitFrac: 0.301, hasWig: true, hasHeadPop: false,
      hat: { w: 149, h: 117, rx: 0.1211, ry: 0.0, rw: 0.5820, rh: 0.2089 },
      wig: { w: 209, h: 146, rx: 0.1836, ry: 0.1429, rw: 0.8164, rh: 0.2607 },
      body: { w: 196, h: 397, rx: 0.0, ry: 0.2911, rw: 0.7656, rh: 0.7089 },
      bootyBox: { rx: 0.01, ry: 0.57, rw: 0.37, rh: 0.21 },
      faceAnchor: { rx: 0.36, ry: 0.29, rw: 0.30, rh: 0.14, eyeLx: 0.565, eyeRx: 0.585, eyeY: 0.326, mouthX: 0.595, mouthY: 0.386, scale: 0.56, profile: true },
    },
    boss: {
      fullW: 386, fullH: 560, splitFrac: 0.285, hasWig: true, hasHeadPop: true,
      hat: { w: 172, h: 114, rx: 0.3083, ry: 0.0, rw: 0.4456, rh: 0.2036 },
      wig: { w: 174, h: 70, rx: 0.2927, ry: 0.1821, rw: 0.4508, rh: 0.125 },
      head: { w: 214, h: 126, rx: 0.2953, ry: 0.2643, rw: 0.5544, rh: 0.225 },
      body: { w: 386, h: 344, rx: 0.0, ry: 0.3857, rw: 1.0, rh: 0.6143 },
      bootyBox: { rx: 0.01, ry: 0.60, rw: 0.43, rh: 0.25 },
      faceAnchor: { rx: 0.40, ry: 0.29, rw: 0.34, rh: 0.17, eyeLx: 0.655, eyeRx: 0.675, eyeY: 0.352, mouthX: 0.67, mouthY: 0.432, scale: 0.70, profile: true },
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
  meta.characters = { ...DEFAULT_META.characters, ...(meta.characters || {}) };

  const [panorama, rifle] = await Promise.all([
    loadImage("assets/art/mine_panorama.jpg"),
    loadImage("assets/art/sniper_rifle.png"),
  ]);

  const sprites = {};
  await Promise.all(
    CHARACTERS.map(async (c) => {
      const [full, hat, body, wig, head, fFull, fHat, fBody, fWig, fHead] = await Promise.all([
        loadImage(`assets/art/char_${c.id}_full.png`),
        loadImage(`assets/art/char_${c.id}_hat.png`),
        loadImage(`assets/art/char_${c.id}_body.png`),
        c.hasWig ? loadImage(`assets/art/char_${c.id}_wig.png`).catch(() => null) : Promise.resolve(null),
        c.hasHeadPop ? loadImage(`assets/art/char_${c.id}_head.png`).catch(() => null) : Promise.resolve(null),
        loadImage(`assets/art/char_${c.id}_front_full.png`),
        loadImage(`assets/art/char_${c.id}_front_hat.png`),
        loadImage(`assets/art/char_${c.id}_front_body.png`),
        c.hasWig ? loadImage(`assets/art/char_${c.id}_front_wig.png`).catch(() => null) : Promise.resolve(null),
        c.hasHeadPop ? loadImage(`assets/art/char_${c.id}_front_head.png`).catch(() => null) : Promise.resolve(null),
      ]);
      sprites[c.id] = {
        full,
        hat,
        wig,
        head,
        body,
        front: { full: fFull, hat: fHat, wig: fWig, head: fHead, body: fBody },
      };
    })
  );

  return { meta, panorama, rifle, sprites };
}
