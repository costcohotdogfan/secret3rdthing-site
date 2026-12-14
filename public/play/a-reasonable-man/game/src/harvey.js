// Harvey Mayerhofer, drawn in code: full beard going grey, mesh-back trucker hat, denim bib overalls over a
// work shirt. Nothing here is an image file. Colours come from data (bureaucracy.json -> protagonist.look);
// the defaults below are the same colours, for pages that draw him without that file.
//
//   drawHarveyBust(ctx, x, y, scale, look, mood)   front view, head and shoulders, 16 x 20 cells
//   drawHarveyBack(ctx, x, y, scale, colours)      seen from behind, 16 x 22 cells (he is usually watching something)
//   drawHarveyFigure(ctx, x, y, scale, look, pose) whole man from the side, 14 x 30 cells, for the workshop

export const HARVEY_LOOK = {
  hat: '#2f6b4f',
  hatFront: '#efe9d8',
  hatBrim: '#234f3b',
  beard: '#6b5a4a',
  beardGrey: '#a89c8c',
  skin: '#d9a37c',
  skinShade: '#b9805c',
  shirt: '#9a3b2e',
  shirtShade: '#7a2c22',
  denim: '#3f5f8f',
  denimShade: '#2c456b',
  buckle: '#d9c36a',
  boots: '#3a2a1c',
  ink: '#1d1a22',
  eye: '#231c1a',
  teeth: '#f3efe4',
};

// One character per cell. '.' is empty.
const KEY = {
  k: 'ink', H: 'hat', F: 'hatFront', B: 'hatBrim', S: 'skin', s: 'skinShade', E: 'eye', b: 'beard', g: 'beardGrey',
  m: 'eye', w: 'teeth', R: 'shirt', r: 'shirtShade', D: 'denim', d: 'denimShade', y: 'buckle', o: 'boots',
};

const BUST = [
  '....kkkkkkkk....',
  '...kHFFFFFFHk...',
  '...kHFFHHFFHk...',
  '...kHFFFFFFHk...',
  '.kkBBBBBBBBBBkk.',
  '..kSSSSSSSSSSk..',
  '..kSssSSSSssSk..', // brows
  '..kSESSSSSSESk..', // eyes
  '..kbSSSssSSSbk..',
  '..kbbbbbbbbbbk..',
  '..kbbgmmmmbbbk..', // mouth
  '..kbbbbbbgbbbk..',
  '...kbgbbbbbbk...',
  '....kbbbbgbk....',
  '.kkkkRkbbkRkkkk.',
  'kRRRDDRRRRDDRRRk',
  'kRRRDDDDDDDDRRRk',
  'kRrRDyDDDDyDRrRk',
  'kRrRDDDDDDDDRrRk',
  'kRrRDDdddDDDRrRk',
];

// How his face sits as his patience goes: only the brow, eye and mouth rows change.
const MOODS = {
  steady: {},
  weary: { 6: '..kSssSSSSssSk..', 7: '..kSsSSSSSSsSk..', 10: '..kbbgbmmbbbbk..' },
  gritted: { 6: '..kSksSSSSskSk..', 7: '..kSESSSSSSESk..', 10: '..kbbmwwwwmbbk..' },
};

const BACK = [
  '.....kkkkkk.....',
  '....kHHHHHHk....',
  '....kHHHHHHk....',
  '...kkHHHHHHkk...',
  '....kbbbbbbk....',
  '....kbbbbbbk....',
  '.....kSSSSk.....',
  '..kkkkRRRRkkkk..',
  '.kRRDRRRRRRDRRk.',
  'kRRRDDRRRRDDRRRk',
  'kRRRRDDRRDDRRRRk',
  'kRRRRRDDDDRRRRRk',
  'kRrRRRDDDDRRRrRk',
  'kRrRDDDDDDDDRrRk',
  'kRrRDDDDDDDDRrRk',
  'kSkRDDDDDDDDRkSk',
  '.k.kDDDDDDDDk.k.',
  '...kDDDkkDDDk...',
  '...kDDdkkDDdk...',
  '...kDDdkkDDdk...',
  '...kDDdkkDDdk...',
  '...kookkkkook...',
];

// Side view, facing right, standing. 14 x 30.
const FIGURE = [
  '....kkkkkk....',
  '...kHHHFFFk...',
  '...kHHHFFFk...',
  '...kHHHFFFkkkk',
  '...kBBBBBBBBBk',
  '...kbSSSSEk...',
  '...kbSSSSSk...',
  '...kbbbbbSk...',
  '...kbbbbbbk...',
  '....kbbgbk....',
  '...kkRRbkk....',
  '..kRRDRRRRk...',
  '..kRRDDRRRk...',
  '..kRrDDDDRk...',
  '..kRrDyDDRk...',
  '..kRrDDDDRk...',
  '..kRrDDDDSk...',
  '..kSkDDDDkk...',
  '..kkkDDDDk....',
  '...kDDDDDk....',
  '...kDDdDDk....',
  '...kDDdDDk....',
  '...kDDdDDk....',
  '...kDDkDDk....',
  '...kDDkDDk....',
  '...kDDkDDk....',
  '...kDdkDdk....',
  '...kDdkDdk....',
  '..kkookookk...',
  '..kooookoook..',
];

function paint(ctx, rows, x, y, scale, colours) {
  for (let r = 0; r < rows.length; r++) {
    const row = rows[r];
    for (let c = 0; c < row.length; c++) {
      const name = KEY[row[c]];
      if (!name) continue;
      ctx.fillStyle = colours[name] || HARVEY_LOOK[name];
      ctx.fillRect(Math.round(x + c * scale), Math.round(y + r * scale), Math.ceil(scale), Math.ceil(scale));
    }
  }
}

const merged = (look) => ({ ...HARVEY_LOOK, ...(look || {}) });

export const HARVEY_BUST_SIZE = { w: 16, h: BUST.length };
export const HARVEY_BACK_SIZE = { w: 16, h: BACK.length };
export const HARVEY_FIGURE_SIZE = { w: 14, h: FIGURE.length };

export function drawHarveyBust(ctx, x, y, scale = 1, look = null, mood = 'steady') {
  const swaps = MOODS[mood] || MOODS.steady;
  paint(ctx, BUST.map((row, i) => swaps[i] || row), x, y, scale, merged(look));
}

// From behind. Pass colours to draw him as a flat shape (a silhouette for newsprint, say): every part named in
// `colours` wins over his own, so { all: '#111' } paints the whole man one colour and { all, straps } keeps the
// overall straps readable against it.
export function drawHarveyBack(ctx, x, y, scale = 1, colours = null) {
  let palette = merged(null);
  if (colours && colours.all) {
    palette = Object.fromEntries(Object.keys(HARVEY_LOOK).map((name) => [name, colours.all]));
    if (colours.straps) { palette.denim = colours.straps; palette.denimShade = colours.straps; }
    if (colours.hat) { palette.hat = colours.hat; }
  } else if (colours) {
    palette = merged(colours);
  }
  paint(ctx, BACK, x, y, scale, palette);
}

export function drawHarveyFigure(ctx, x, y, scale = 1, look = null, { flip = false } = {}) {
  const rows = flip ? FIGURE.map((row) => [...row].reverse().join('')) : FIGURE;
  paint(ctx, rows, x, y, scale, merged(look));
}

// A small canvas with his head and shoulders on it, for anywhere the page wants a portrait.
export function harveyBustCanvas(scale = 2, look = null, mood = 'steady') {
  const canvas = document.createElement('canvas');
  canvas.width = HARVEY_BUST_SIZE.w * scale;
  canvas.height = HARVEY_BUST_SIZE.h * scale;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  drawHarveyBust(ctx, 0, 0, scale, look, mood);
  return canvas;
}
