// The Bay 2 bench: the work between the bay door coming down and the bay door going up.
//
import { PW, PH, cel, paintBay, paintWeld, quantizePixelLayer, weldTrack } from './workshop/cel.js';
import { StripBoard, selectStripBoardDef } from './workshop/strip.js';
import { paintStrip, stripToneColor, STRIP_FEEL } from './workshop/strip_art.js';
import { HangJob, HANG_VIEW } from './workshop/hang_logic.js';
import { paintHoist, paintBolting, boltAt, boltCenter } from './workshop/hang_view.js';
import { WiringBoard, validateWiringBoard } from './workshop/wiring_logic.js';
import { paintWiring, selectWiringBoardDef, wiringCellAt, wiringCellCenter, wiringCellName, WIRING_VIEW } from './workshop/wiring_view.js';
import { keyStripId, keyStripsFor, keyStripText, paintKeyStrips } from './workshop/key_strips.js';
import { paintFriendPortrait } from './workshop/friend_face.js';
import { runBayDoorReveal } from './door_cutscene.js';
import { reachable } from '../actlink.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const TAU = Math.PI * 2;

// Keep the loader's normalization hook for data files that omit the bench.
export function withWorkshopDefaults(data) {
  if (data) data.workshop ??= {};
  return data;
}

/** A base machine's bars with a rig and a plate layout applied, each clamped to 1-10. */
export function buildStats(spec, lotId, plowId, armorId) {
  const base = spec?.chassis?.[lotId]?.stats || {};
  const mods = [spec?.plows?.[plowId]?.mods, spec?.armor?.[armorId]?.mods];
  const out = {};
  for (const key of Object.keys(spec?.bars || {})) {
    let v = Number(base[key]) || 0;
    for (const m of mods) v += Number(m?.[key]) || 0;
    out[key] = Math.min(10, Math.max(1, Math.round(v)));
  }
  return out;
}

/* ------------------------------------------------------------------------------------------------
 * Machine art. One set of paths, drawn as SVG on the lot tickets and on canvas at the bench.
 * Machine space is 240 x 120, ground at y = 106, facing right. A part is [look, path].
 * ---------------------------------------------------------------------------------------------- */

const GROUND = 106;
const circ = (cx, cy, r) => `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;

export const MACHINES = {
  crawler: {
    body: [
      ['body', 'M60 80V54H98V50H174L180 56V80Z'],
      ['body', 'M70 54V28H110L117 54Z'],
      ['glass', 'M76 33H106L110 49H76Z'],
      ['line', 'M150 50V31M146.5 31H153.5'],
      ['line', 'M134 50V43H141V50'],
      ['thin', 'M160 55V76M165 55V76M170 55V76M60 66H98'],
    ],
    gear: [
      ['dark', 'M64 80H172a13 13 0 0 1 0 26H64a13 13 0 0 1 0-26Z'],
      ['thin', 'M64 85H172a8 8 0 0 1 0 16H64a8 8 0 0 1 0-16Z'],
      ['wheel', circ(64, 93, 6.5)], ['wheel', circ(172, 93, 6.5)],
      ['wheel', circ(86, 97, 3.4)], ['wheel', circ(102, 97, 3.4)], ['wheel', circ(118, 97, 3.4)],
      ['wheel', circ(134, 97, 3.4)], ['wheel', circ(150, 97, 3.4)],
      ['thin', 'M70 106v-2.5M82 106v-2.5M94 106v-2.5M106 106v-2.5M118 106v-2.5M130 106v-2.5M142 106v-2.5M154 106v-2.5M166 106v-2.5'],
    ],
    arms: { low: [118, 93], high: [170, 60] },
    stock: 'ribs',
    mountX: 190,
    shell: { RB: [56, 80], RT: [56, 30], R0: [62, 22], R1: [114, 22], G1: [132, 44], D1: [176, 44], N0: [182, 50], N1: [182, 80] },
    joint: 114,
    cab: [62, 28, 112, 78],
    engine: [136, 48, 174, 76],
    plan: 'tracks',
  },
  wheelLoader: {
    body: [
      ['body', 'M36 64V38H98V64Z'],
      ['body', 'M29 66V50H36V66Z'],
      ['body', 'M98 64V46H166L176 58V64Z'],
      ['body', 'M92 40V16H126L133 40Z'],
      ['glass', 'M97 21H123L128 36H97Z'],
      ['line', 'M56 38V21M52.5 21H59.5'],
      ['thin', 'M42 44H62M42 49H62M42 54H62M88 40V62M84 46H92M84 53H92'],
      ['thin', circ(112, 56, 3)],
    ],
    gear: [
      ['dark', circ(76, 84, 22)], ['dark', circ(158, 84, 22)],
      ['thin', circ(76, 84, 14.5)], ['thin', circ(158, 84, 14.5)],
      ['wheel', circ(76, 84, 6)], ['wheel', circ(158, 84, 6)],
    ],
    arms: { low: [126, 45], high: [142, 60] },
    stock: 'scoop',
    mountX: 192,
    shell: { RB: [34, 60], RT: [34, 26], R0: [40, 16], R1: [128, 16], G1: [146, 40], D1: [180, 40], N0: [186, 46], N1: [186, 60] },
    joint: 98,
    cab: [44, 22, 124, 58],
    engine: [148, 44, 180, 58],
    plan: 'wheels',
  },
  backhoe: {
    body: [
      ['body', 'M82 72V48H129V56H176L183 63V72Z'],
      ['body', 'M86 48V20H123L129 48Z'],
      ['glass', 'M91 25H120L125 44H91Z'],
      ['line', 'M152 56V36M148.5 36H155.5'],
      ['thin', 'M160 60V70M165 60V70M170 60V70'],
    ],
    gear: [
      ['dark', circ(98, 86, 20)], ['dark', circ(168, 93, 13)],
      ['thin', circ(98, 86, 13)], ['thin', circ(168, 93, 8)],
      ['wheel', circ(98, 86, 5.5)], ['wheel', circ(168, 93, 4)],
      ['body', 'M82 60L52 18L45 22L74 66Z'],
      ['body', 'M52 18L24 64L30 68L56 25Z'],
      ['tool', 'M22 62C13 74 16 86 28 90L37 80C29 78 27 72 31 66Z'],
      ['thin', 'M74 50L55 27M46 26L33 50'],
      ['line', 'M84 72L66 102M58 104H74'],
    ],
    arms: { low: [128, 60], high: [142, 57] },
    stock: 'scoop',
    mountX: 196,
    shell: { RB: [80, 64], RT: [80, 26], R0: [86, 18], R1: [130, 18], G1: [144, 42], D1: [184, 42], N0: [190, 48], N1: [190, 64] },
    joint: 130,
    cab: [86, 24, 128, 62],
    engine: [148, 46, 184, 62],
    plan: 'backhoe',
  },
};

/** Front rigs, by `art`, hung at mount x. */
const RIGS = {
  ribs: (m) => [
    ['tool', `M${m} 54C${m - 9} 72 ${m - 9} 92 ${m + 5} 106H${m + 11}C${m} 92 ${m} 72 ${m + 7} 54Z`],
    ['line', `M${m - 5} 66h-8M${m - 6.5} 79h-8M${m - 5} 92h-8`],
    ['thin', `M${m + 3} 54l6 -3`],
  ],
  wedge: (m) => [
    ['tool', `M${m - 2} 58L${m + 34} 100V106H${m - 2}Z`],
    ['thin', `M${m + 3} 66L${m + 30} 99M${m - 2} 84H${m + 14}`],
    ['line', `M${m - 2} 58L${m + 34} 100`],
  ],
  scoop: (m) => [
    ['tool', `M${m} 64C${m - 10} 80 ${m - 6} 100 ${m + 6} 104H${m + 34}L${m + 17} 86L${m + 15} 64Z`],
    ['thin', `M${m + 7} 100.5H${m + 29}`],
    ['line', `M${m + 34} 104l4 2M${m + 29} 104l4 2`],
  ],
};

/** Where each rig's callout leader lands, on the top of the tool: [dx from mount x, y]. */
const RIG_TOPS = { ribs: [4, 55], wedge: [-1, 60], scoop: [8, 65] };

function armParts(machine, mountX) {
  const { low, high } = machine.arms;
  return [
    ['arm', `M${low[0]} ${low[1]}L${mountX + 2} 92`],
    ['thin', `M${high[0]} ${high[1]}L${mountX + 3} 70`],
  ];
}

function shellPath(machine) {
  const s = machine.shell;
  return `M${s.RB}L${s.RT}L${s.R0}L${s.R1}L${s.G1}L${s.D1}L${s.N0}L${s.N1}Z`.replace(/,/g, ' ');
}

function hexA(hex, alpha) {
  const n = parseInt(String(hex || '').replace('#', ''), 16);
  if (!Number.isFinite(n)) return `rgba(226, 167, 58, ${alpha})`;
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

function svgNode(tag, attrs = {}) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
  return node;
}

/**
 * Side-profile blueprint of one auction lot: blue-line stock, white line, the machine's own colour in the
 * fills. `spec` is data.workshop; a lot with no entry there gets the first machine's outline.
 */
export function buildLotBlueprint(spec, lotId, { title = '' } = {}) {
  const lot = spec?.chassis?.[lotId] || {};
  const machine = MACHINES[lot.art] || MACHINES.crawler;
  const accent = lot.accent || '#e2a73a';
  const line = '#eef6fc';
  const looks = {
    body: { fill: accent, 'fill-opacity': 0.34, stroke: line, 'stroke-width': 1.15 },
    tool: { fill: accent, 'fill-opacity': 0.58, stroke: line, 'stroke-width': 1.25 },
    dark: { fill: '#0d2038', 'fill-opacity': 0.78, stroke: line, 'stroke-width': 1.15 },
    wheel: { fill: 'none', stroke: line, 'stroke-width': 0.9 },
    glass: { fill: '#cfe9ff', 'fill-opacity': 0.24, stroke: line, 'stroke-width': 0.8 },
    line: { fill: 'none', stroke: line, 'stroke-width': 1.25 },
    arm: { fill: 'none', stroke: line, 'stroke-width': 2.6 },
    thin: { fill: 'none', stroke: line, 'stroke-width': 0.6, 'stroke-opacity': 0.72 },
  };

  const svg = svgNode('svg', { viewBox: '0 0 240 120', class: 'lot-blueprint', role: 'img', 'aria-label': title });
  const gridId = `lot-grid-${String(lotId).replace(/[^a-z0-9_-]/gi, '')}`;
  const defs = svgNode('defs');
  const grid = svgNode('pattern', { id: gridId, width: 12, height: 12, patternUnits: 'userSpaceOnUse' });
  grid.appendChild(svgNode('path', { d: 'M12 0H0V12', fill: 'none', stroke: '#ffffff', 'stroke-opacity': 0.1, 'stroke-width': 0.5 }));
  defs.appendChild(grid);
  svg.appendChild(defs);
  svg.appendChild(svgNode('rect', { x: 0, y: 0, width: 240, height: 120, fill: '#1c3a5e' }));
  svg.appendChild(svgNode('rect', { x: 0, y: 0, width: 240, height: 120, fill: `url(#${gridId})` }));

  let hatch = '';
  for (let x = 12; x < 232; x += 9) hatch += `M${x} 112l4 -5`;
  svg.appendChild(svgNode('path', { d: hatch, fill: 'none', stroke: line, 'stroke-opacity': 0.3, 'stroke-width': 0.5 }));
  svg.appendChild(svgNode('path', { d: `M6 ${GROUND + 0.6}H234`, fill: 'none', stroke: line, 'stroke-opacity': 0.75, 'stroke-width': 0.8 }));

  const rig = RIGS[machine.stock] || RIGS.ribs;
  const parts = [...machine.body, ...armParts(machine, machine.mountX), ...machine.gear, ...rig(machine.mountX)];
  for (const [look, d] of parts) {
    svg.appendChild(svgNode('path', { d, 'stroke-linejoin': 'round', 'stroke-linecap': 'round', ...(looks[look] || looks.line) }));
  }
  return svg;
}

/* ------------------------------------------------------------------------------------------------
 * Small geometry
 * ---------------------------------------------------------------------------------------------- */

function polyLength(pts) {
  let len = 0;
  for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  return len;
}

/** Point `s` pixels along a polyline: [x, y, angle]. */
function pointAlong(pts, s) {
  let left = Math.max(0, s);
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1];
    const [bx, by] = pts[i];
    const seg = Math.hypot(bx - ax, by - ay);
    if (left <= seg || i === pts.length - 1) {
      const t = seg ? Math.min(1, left / seg) : 0;
      return [ax + (bx - ax) * t, ay + (by - ay) * t, Math.atan2(by - ay, bx - ax)];
    }
    left -= seg;
  }
  return [pts[0][0], pts[0][1], 0];
}

/** Closest point on a polyline to (x, y): distance along it and distance from it. */
function projectOnto(pts, x, y) {
  let best = { s: 0, dist: Infinity };
  let walked = 0;
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1];
    const [bx, by] = pts[i];
    const dx = bx - ax;
    const dy = by - ay;
    const seg = Math.hypot(dx, dy);
    const t = seg ? Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (seg * seg))) : 0;
    const dist = Math.hypot(x - (ax + dx * t), y - (ay + dy * t));
    if (dist < best.dist) best = { s: walked + seg * t, dist };
    walked += seg;
  }
  return best;
}

/** Closest point on a polyline within distance window [minS, maxS]: prevents shortcutting across bends. */
function projectOntoWindow(pts, x, y, minS, maxS) {
  let best = { s: minS, dist: Infinity, x: pts[0][0], y: pts[0][1] };
  let walked = 0;
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1];
    const [bx, by] = pts[i];
    const dx = bx - ax;
    const dy = by - ay;
    const seg = Math.hypot(dx, dy);
    const segEnd = walked + seg;
    if (seg > 0 && segEnd >= minS && walked <= maxS) {
      const tLo = Math.max(0, (minS - walked) / seg);
      const tHi = Math.min(1, (maxS - walked) / seg);
      const t = Math.min(tHi, Math.max(tLo, ((x - ax) * dx + (y - ay) * dy) / (seg * seg)));
      const px = ax + dx * t;
      const py = ay + dy * t;
      const dist = Math.hypot(x - px, y - py);
      if (dist < best.dist) best = { s: walked + seg * t, dist, x: px, y: py };
    }
    walked = segEnd;
  }
  return best;
}

const pathCache = new Map();
function P(d) {
  let p = pathCache.get(d);
  if (!p) {
    p = new Path2D(d);
    pathCache.set(d, p);
  }
  return p;
}

/** Repeatable scatter for speckle and static, so nothing shimmers between frames unless it is meant to. */
function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function fillTemplate(text, vars) {
  return String(text || '').replace(/\{(\w+)\}/g, (_, key) => (vars[key] !== undefined ? String(vars[key]) : ''));
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = String(text);
  return node;
}

function setText(node, text) {
  if (node && node.textContent !== text) node.textContent = text;
}

function safeStorage() {
  try {
    return window.localStorage;
  } catch (_) {
    return null; // storage is optional
  }
}

/* ------------------------------------------------------------------------------------------------
 * Bench sound. Everything goes through the SynthScore's context and SFX bus, so the Music toggle rules it.
 * Any failure here is swallowed: the bench works silent.
 * ---------------------------------------------------------------------------------------------- */

class BenchAudio {
  constructor(music) {
    this.music = music;
    this.voices = {};
  }

  live() {
    const m = this.music;
    if (!m || !m.enabled) return null;
    try {
      const ctx = m.ensureContext ? m.ensureContext() : null;
      if (!ctx || ctx.state !== 'running') return null;
      const out = m.sfxBus || m.master;
      return out ? { ctx, out, noise: m.noiseBuf || null } : null;
    } catch (_) {
      return null;
    }
  }

  /** A held sound: built on first use, then only its gain moves. */
  hold(key, on, level, make) {
    let v = this.voices[key];
    if (!v) {
      if (!on) return;
      const a = this.live();
      if (!a) return;
      try {
        const gain = a.ctx.createGain();
        gain.gain.value = 0.0001;
        gain.connect(a.out);
        v = { ctx: a.ctx, gain, sources: make(a, gain), on: false };
        this.voices[key] = v;
      } catch (_) {
        return;
      }
    }
    if (v.on === on) return;
    v.on = on;
    try {
      const t = v.ctx.currentTime;
      v.gain.gain.cancelScheduledValues(t);
      v.gain.gain.setTargetAtTime(on ? level : 0.0001, t, on ? 0.02 : 0.06);
    } catch (_) { /* silent */ }
  }

  /** 220V arc: transformer hum under chopped high noise, plus a sharp initial strike snap. */
  arc(on) {
    const wasOn = Boolean(this.voices.arc?.on);
    if (on && !wasOn) this.arcStrike();
    this.hold('arc', on, 0.15, ({ ctx, noise }, gain) => {
      const sources = [];
      const hum = ctx.createOscillator();
      hum.type = 'sawtooth';
      hum.frequency.value = 120;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 340;
      const humGain = ctx.createGain();
      humGain.gain.value = 0.55;
      hum.connect(lp); lp.connect(humGain); humGain.connect(gain);
      hum.start();
      sources.push(hum);
      if (noise) {
        const src = ctx.createBufferSource();
        src.buffer = noise;
        src.loop = true;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 3900;
        bp.Q.value = 0.8;
        const crackle = ctx.createGain();
        crackle.gain.value = 0.78;
        const chop = ctx.createOscillator();
        chop.type = 'square';
        chop.frequency.value = 37;
        const depth = ctx.createGain();
        depth.gain.value = 0.45;
        chop.connect(depth); depth.connect(crackle.gain);
        src.connect(bp); bp.connect(crackle); crackle.connect(gain);
        src.start(0, Math.random());
        chop.start();
        sources.push(src, chop);
      }
      return sources;
    });
  }

  /** Initial 220V arc strike: crisp scratch snap + hot ion burst. */
  arcStrike() {
    this.once((a, t) => {
      this.hiss(a, t, { freq: 4600, level: 0.24, length: 0.055, q: 1.5 });
      this.tone(a, t, { type: 'sawtooth', from: 240, to: 135, level: 0.11, length: 0.08, cutoff: 1400 });
    });
  }

  /** Dry electrode scratch off the groove: quiet sputter without striking an arc. */
  offSeamTick() {
    this.once((a, t) => {
      this.hiss(a, t, { freq: 3200, level: 0.06, length: 0.035, q: 2.8 });
      this.tone(a, t, { type: 'sawtooth', from: 190, to: 110, level: 0.03, length: 0.04, cutoff: 900 });
    });
  }

  /** Slurry going down a chute: low rumble. */
  pour(on) {
    this.hold('pour', on, 0.2, ({ ctx, noise }, gain) => {
      const sources = [];
      const sub = ctx.createOscillator();
      sub.type = 'triangle';
      sub.frequency.value = 46;
      const subGain = ctx.createGain();
      subGain.gain.value = 0.5;
      sub.connect(subGain); subGain.connect(gain);
      sub.start();
      sources.push(sub);
      if (noise) {
        const src = ctx.createBufferSource();
        src.buffer = noise;
        src.loop = true;
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 260;
        lp.Q.value = 0.7;
        src.connect(lp); lp.connect(gain);
        src.start(0, Math.random());
        sources.push(src);
      }
      return sources;
    });
  }

  once(play) {
    const a = this.live();
    if (!a) return;
    try {
      play(a, a.ctx.currentTime);
    } catch (_) { /* silent */ }
  }

  tone(a, t, { type = 'triangle', from, to = from, level, length, cutoff = 0 }) {
    const o = a.ctx.createOscillator();
    const g = a.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(from, t);
    if (to !== from) o.frequency.exponentialRampToValueAtTime(to, t + length);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(level, t + Math.min(0.03, length / 4));
    g.gain.exponentialRampToValueAtTime(0.0001, t + length);
    if (cutoff) {
      const lp = a.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = cutoff;
      o.connect(lp); lp.connect(g);
    } else {
      o.connect(g);
    }
    g.connect(a.out);
    o.start(t);
    o.stop(t + length + 0.05);
  }

  hiss(a, t, { freq, level, length, q = 1.4 }) {
    if (!a.noise) return;
    const src = a.ctx.createBufferSource();
    src.buffer = a.noise;
    const bp = a.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = freq;
    bp.Q.value = q;
    const g = a.ctx.createGain();
    g.gain.setValueAtTime(level, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + length);
    src.connect(bp); bp.connect(g); g.connect(a.out);
    src.start(t, Math.random() * 0.8);
    src.stop(t + length + 0.03);
  }

  /** A seam closes: the slag ticks as it cools. */
  seamDone() {
    this.once((a, t) => {
      this.tone(a, t, { from: 1320, to: 880, level: 0.07, length: 0.16 });
      this.hiss(a, t + 0.02, { freq: 5200, level: 0.05, length: 0.07, q: 3 });
    });
  }

  /** One batch into the tub. */
  bagThud() {
    this.once((a, t) => {
      this.tone(a, t, { type: 'sine', from: 120, to: 44, level: 0.26, length: 0.14 });
      this.hiss(a, t, { freq: 420, level: 0.09, length: 0.22, q: 0.8 });
    });
  }

  /** A relay closes and a tube warms. */
  relay(index) {
    this.once((a, t) => {
      this.hiss(a, t, { freq: 2100 + index * 160, level: 0.16, length: 0.03, q: 4 });
      this.tone(a, t + 0.02, { from: 520 + index * 140, level: 0.06, length: 0.16 });
      this.tone(a, t + 0.05, { type: 'sawtooth', from: 15600, level: 0.004, length: 0.4 });
    });
  }

  /** A selector switch: one soft detent. */
  choice() {
    this.once((a, t) => {
      this.tone(a, t, { type: 'square', from: 180, to: 130, level: 0.03, length: 0.045, cutoff: 900 });
      this.hiss(a, t, { freq: 1700, level: 0.2, length: 0.03, q: 3 });
    });
  }

  /** Pneumatic air-impact wrench: high-speed zzzzz turbine whine, hammer clutch rattle, and air exhaust. */
  impactWrench({ tight = false, pitch = 1 } = {}) {
    this.once((a, t) => {
      const dur = tight ? 0.2 : 0.16;
      const spin = a.ctx.createOscillator();
      spin.type = 'sawtooth';
      spin.frequency.setValueAtTime(420 * pitch, t);
      spin.frequency.exponentialRampToValueAtTime((tight ? 580 : 340) * pitch, t + dur);

      const lp = a.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 2400;

      // Amplitude-chopped air turbine gives the classic pneumatic "zzzzz-taka-taka" rattle.
      const carrier = a.ctx.createGain();
      carrier.gain.setValueAtTime(0.055, t);
      const lfo = a.ctx.createOscillator();
      lfo.type = 'square';
      lfo.frequency.setValueAtTime(tight ? 34 : 42, t);
      const lfoDepth = a.ctx.createGain();
      lfoDepth.gain.value = 0.045;
      lfo.connect(lfoDepth);
      lfoDepth.connect(carrier.gain);

      const env = a.ctx.createGain();
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(1.0, t + 0.015);
      env.gain.exponentialRampToValueAtTime(0.0001, t + dur);

      spin.connect(lp);
      lp.connect(carrier);
      carrier.connect(env);
      env.connect(a.out);

      spin.start(t);
      lfo.start(t);
      spin.stop(t + dur + 0.04);
      lfo.stop(t + dur + 0.04);

      this.hiss(a, t, { freq: 3800 * pitch, level: 0.18, length: tight ? 0.18 : 0.14, q: 1.2 });
      this.hiss(a, t + (tight ? 0.17 : 0.13), { freq: 4600, level: 0.11, length: 0.06, q: 1.6 });

      if (tight) {
        this.tone(a, t + 0.09, { type: 'square', from: 720, to: 310, level: 0.09, length: 0.045, cutoff: 1800 });
        this.tone(a, t + 0.14, { type: 'square', from: 860, to: 360, level: 0.09, length: 0.045, cutoff: 1800 });
        this.tone(a, t + 0.14, { type: 'sine', from: 195, to: 78, level: 0.16, length: 0.085 });
      }
    });
  }

  /** Pulling or running down a bolt with the pneumatic impact wrench. */
  ratchet(tight = false) {
    this.impactWrench({ tight, pitch: tight ? 0.92 : 1.08 });
  }

  /** Seating a bolt home: crisp pneumatic torque-snug snap + steel frame thud + air puff. */
  boltSeat() {
    this.once((a, t) => {
      const dur = 0.1;
      const spin = a.ctx.createOscillator();
      spin.type = 'sawtooth';
      spin.frequency.setValueAtTime(510, t);
      spin.frequency.exponentialRampToValueAtTime(640, t + dur);
      const lp = a.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 2200;
      const carrier = a.ctx.createGain();
      carrier.gain.setValueAtTime(0.045, t);
      const lfo = a.ctx.createOscillator();
      lfo.type = 'square';
      lfo.frequency.value = 38;
      const depth = a.ctx.createGain();
      depth.gain.value = 0.035;
      lfo.connect(depth);
      depth.connect(carrier.gain);
      const env = a.ctx.createGain();
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(1.0, t + 0.012);
      env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      spin.connect(lp); lp.connect(carrier); carrier.connect(env); env.connect(a.out);
      spin.start(t); lfo.start(t);
      spin.stop(t + dur + 0.03); lfo.stop(t + dur + 0.03);

      this.tone(a, t + 0.04, { type: 'sine', from: 215, to: 86, level: 0.16, length: 0.095 });
      this.tone(a, t + 0.04, { type: 'square', from: 820, to: 340, level: 0.075, length: 0.04, cutoff: 1700 });
      this.hiss(a, t + 0.05, { freq: 3900, level: 0.12, length: 0.07, q: 1.5 });
    });
  }

  /** A swinging panel fetches up against a bolt or neighbor plate. */
  plateClunk(speed = 1) {
    const scale = Math.min(1.4, Math.max(0.45, (Number(speed) || 1) * 0.45));
    this.once((a, t) => {
      this.tone(a, t, { type: 'triangle', from: 165, to: 72, level: 0.14 * scale, length: 0.11, cutoff: 600 });
      this.hiss(a, t, { freq: 950, level: 0.07 * scale, length: 0.05, q: 2 });
    });
  }

  /** Unbolted panel drops clear of the bulkhead onto the floor. */
  plateDrop() {
    this.once((a, t) => {
      this.tone(a, t, { type: 'sawtooth', from: 145, to: 52, level: 0.15, length: 0.22, cutoff: 420 });
      this.tone(a, t + 0.09, { type: 'triangle', from: 190, to: 68, level: 0.12, length: 0.16, cutoff: 520 });
      this.hiss(a, t + 0.06, { freq: 650, level: 0.09, length: 0.16, q: 1.2 });
    });
  }

  /** Blocked wrench or occupied hole: dull metallic thud. */
  blocked() {
    this.once((a, t) => {
      this.tone(a, t, { type: 'square', from: 115, to: 78, level: 0.07, length: 0.07, cutoff: 340 });
    });
  }

  /** A lug arcs across to its neighbour and a fuse lets go. */
  fuse() {
    this.once((a, t) => {
      this.hiss(a, t, { freq: 5200, level: 0.2, length: 0.05, q: 2 });
      this.tone(a, t, { type: 'sawtooth', from: 1800, to: 90, level: 0.08, length: 0.12, cutoff: 2400 });
      this.tone(a, t + 0.11, { type: 'square', from: 140, to: 70, level: 0.05, length: 0.08, cutoff: 400 });
    });
  }

  /** The hood: a spring hinge and a flat clack. */
  hoodFlip(down) {
    this.once((a, t) => {
      this.hiss(a, t, { freq: down ? 900 : 1500, level: 0.15, length: 0.05, q: 1.6 });
      this.tone(a, t + 0.03, { type: 'triangle', from: down ? 190 : 260, to: down ? 110 : 200, level: 0.08, length: 0.07, cutoff: 700 });
    });
  }

  /** One link through the hoist. */
  chainLink() {
    this.once((a, t) => {
      this.hiss(a, t, { freq: 3300, level: 0.06, length: 0.022, q: 5 });
      this.tone(a, t, { type: 'triangle', from: 880, to: 620, level: 0.028, length: 0.03 });
    });
  }

  /** Quiet click and heavy side-door latch as a worried neighbor backs out into the alley. */
  friendOut() {
    this.once((a, t) => {
      this.tone(a, t, { type: 'triangle', from: 280, to: 145, level: 0.08, length: 0.14 });
      this.tone(a, t + 0.18, { type: 'sine', from: 125, to: 54, level: 0.15, length: 0.16 });
      this.hiss(a, t + 0.17, { freq: 1100, level: 0.1, length: 0.06, q: 2.2 });
    });
  }

  /** The chain, the geared door motor, slat clatter, and something large turning over. */
  doorUp(seconds) {
    this.once((a, t) => {
      for (let i = 0; i < 6; i++) this.hiss(a, t + i * 0.065, { freq: 2600 + (i % 2) * 500, level: 0.1, length: 0.04, q: 5 });
      this.tone(a, t + 0.28, { type: 'sawtooth', from: 52, to: 92, level: 0.18, length: seconds, cutoff: 240 });
      this.tone(a, t + 0.3, { type: 'triangle', from: 118, to: 184, level: 0.075, length: seconds, cutoff: 460 });
      for (let dt = 0.34; dt < seconds - 0.12; dt += 0.22) {
        this.hiss(a, t + dt, { freq: 1600 + ((Math.round(dt * 10) & 1) * 420), level: 0.065, length: 0.045, q: 3.4 });
      }
      this.hiss(a, t + 0.32, { freq: 720, level: 0.08, length: seconds, q: 0.6 });
    });
  }

  diesel(seconds) {
    this.once((a, t) => {
      for (let i = 0; i < 3; i++) this.tone(a, t + i * 0.17, { type: 'sawtooth', from: 38 + i * 4, to: 30, level: 0.2, length: 0.13, cutoff: 180 });
      const o = a.ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(41, t + 0.5);
      o.frequency.linearRampToValueAtTime(60, t + 0.9);
      o.frequency.linearRampToValueAtTime(52, t + seconds);
      const lp = a.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 170;
      const g = a.ctx.createGain();
      g.gain.setValueAtTime(0.0001, t + 0.5);
      g.gain.linearRampToValueAtTime(0.22, t + 0.8);
      g.gain.setValueAtTime(0.2, t + seconds - 0.3);
      g.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
      const chug = a.ctx.createOscillator();
      chug.type = 'square';
      chug.frequency.setValueAtTime(11, t + 0.5);
      chug.frequency.linearRampToValueAtTime(17, t + 1.1);
      const depth = a.ctx.createGain();
      depth.gain.value = 0.07;
      chug.connect(depth); depth.connect(g.gain);
      o.connect(lp); lp.connect(g); g.connect(a.out);
      o.start(t + 0.5); o.stop(t + seconds + 0.05);
      chug.start(t + 0.5); chug.stop(t + seconds + 0.05);
    });
  }

  quiet() {
    for (const key of Object.keys(this.voices)) this.hold(key, false, 0);
  }

  stop() {
    for (const v of Object.values(this.voices)) {
      for (const src of v.sources) {
        try { src.stop(); } catch (_) { /* already stopped */ }
      }
      try { v.gain.disconnect(); } catch (_) { /* already gone */ }
    }
    this.voices = {};
  }
}

/* ------------------------------------------------------------------------------------------------
 * The bench
 * ---------------------------------------------------------------------------------------------- */

const VIEW_W = 960;
const VIEW_H = 540;
const SIDE = { ox: 84, oy: 66, s: 3.1 }; // machine space -> sheet, for the side profile
const FLOOR_Y = SIDE.oy + GROUND * SIDE.s;

const INK = '#a9d9ea';
const INK_DIM = 'rgba(169, 217, 234, 0.34)';
const INK_BRIGHT = '#eaf6fb';
const AMBER = '#f2b01e';
const MONO = '"Courier New", Consolas, monospace';

const WELD = { tight: 15, reach: 36, lead: 86, back: 30, trace: 300, creep: 39, row: 105, bead: 5, snap: 6 };
const ROD_SECONDS = 6;
const ROD_SWAP = 0.48;
const POUR_RATE = 5.6; // bags per second while the handle is down
const SPARK_COLOURS = ['#fff8d6', '#ffe08a', '#ffbf4d', '#ff9a2e', '#ff7a1a'];
// The pendant: trolley along the beam, chain up and down.
export const HOIST_KEYS = {
  a: 'left', d: 'right', w: 'up', s: 'down',
  ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down',
};
export const BOARD_KEYS = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] };
// Where the strips of label tape are stuck on each sheet (workshop.keys says what is on them): somewhere
// nothing is clicked and nothing moves. `hood` is the same strips again on the lip inside the hood.
const KEY_STRIP_AT = {
  strip: { x: 170, y: 506, maxX: 760 },
  hoist: { x: 202, y: 4 },
  bolt: { x: 122, y: 506 },
  weld: { x: 28, y: 16, maxX: 440 },
  hood: { x: 104, y: 494 },
  pour: { x: 96, y: 506 },
  board: { x: WIRING_VIEW.legendX - 3, column: true },
};

/**
 * Where one list of strips goes on the sheet: { x, y, column, maxX } for layoutKeyStrips, or null.
 * On the junction box they go under the tallies, however many circuits the legend has above them.
 */
export function keyStripAt(id, { circuits = 0 } = {}) {
  const at = KEY_STRIP_AT[id];
  if (!at) return null;
  return id === 'board' ? { ...at, y: WIRING_VIEW.y + 84 + circuits * 38 } : at;
}

const toSheet = ([x, y]) => [SIDE.ox + x * SIDE.s, SIDE.oy + y * SIDE.s];

export class DozerWorkshop {
  constructor(root, engine, music, opts = {}) {
    this.root = root;
    this.engine = engine;
    this.audio = new BenchAudio(music);
    this.navigate = opts.navigate || ((url) => { window.location.href = url; });
    // Asked before the door goes up: is the page behind it actually there? (Act 3 is a built bundle.)
    this.probe = opts.probe || reachable;
    this.look = opts.look || null; // data/bureaucracy.json -> protagonist.look; src/harvey.js has the same defaults
    this.missingCard = null;
    this.isOpen = false;
    this.leaving = false;
    this.targetUrl = null;
    this.stageIndex = 0;
    this.stages = (this.spec.stages || []).map((s, i) => ({ ...s, index: i }));
    this.seams = [];
    this.ports = [];
    this.mounts = [];
    this.time = 0;
    this.last = 0;
    this.raf = 0;
    this.timers = [];
    this.particles = [];
    this.pointer = { x: 0, y: 0, down: false, inside: false };
    this.heldSeam = null;
    this.pourHeld = false;
    this.arc = null;
    this.motion = typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
    this.frame = (now) => this.tick(now);
    this.onKey = (e) => this.handleKey(e);
    this.onKeyUp = (e) => this.handleKeyUp(e);
    this.hoistKeys = { left: false, right: false, up: false, down: false };
    this.hoistHeld = null;
    this.hoistPulse = null;
    this.friendOverlay = null;
    this.friendButtons = new Map();
    this.friendsCalled = new Set();
    this.doorReveal = null;
    this.onResize = () => this.resize();
    if (root) this.buildDom();
  }

  get spec() {
    return this.engine.buildSpec() || {};
  }

  get reduced() {
    return Boolean(this.motion && this.motion.matches);
  }

  get stage() {
    return this.stages[this.stageIndex] || this.stages[0];
  }

  // ---------- Opening, leaving ----------

  open(targetUrl) {
    if (this.isOpen || !this.root) return;
    this.targetUrl = targetUrl || null;
    this.isOpen = true;
    this.leaving = false;
    this.readBuild();
    this.fillPanels();
    this.root.hidden = false;
    this.root.classList.remove('is-leaving', 'is-daylight');
    this.root.classList.toggle('is-reduced-motion', this.reduced);
    this.resize();
    this.setStage(0);
    window.addEventListener('keydown', this.onKey, true);
    window.addEventListener('keyup', this.onKeyUp, true);
    window.addEventListener('resize', this.onResize);
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);
    this.draw();
    const firstChoice = this.refs.frame.querySelector('.ws-opt[aria-checked="true"]') || this.refs.skip;
    if (firstChoice) firstChoice.focus({ preventScroll: true });
  }

  /** Save the build and go. `skip` counts the bench work as done, whatever was left. */
  leave(skip) {
    if (!this.isOpen || this.leaving) return;
    this.hideFriendOverlay();
    this.leaving = true;
    this.pointer.down = false;
    this.heldSeam = null;
    this.pourHeld = false;
    this.releaseHoist();
    this.audio.quiet();
    let weldQuality = skip ? 1 : this.weldShare();
    if (!skip && this.ready() && (this.engine.state.benchBails || []).length === 0) {
      const bonus = Number(this.spec.friends?.soloWeldBonus) || 0.08;
      weldQuality = weldQuality < 0.99 ? Math.min(0.97, weldQuality + bonus) : Math.min(1, weldQuality + bonus);
    }
    this.engine.setBuild({
      plow: this.choice.plow,
      armorProfile: this.choice.armorProfile,
      panelsStripped: skip ? 1 : this.stripShare(),
      weldQuality,
      concreteFill: skip ? 1 : this.fillShare(),
      // Walking away counts every lead as landed, each with the lens that was picked for it,
      // and the big screen where it was last time if nobody has moved it.
      cameras: this.ports.map(({ id, type, choice }) => ({
        port: id, type: type ?? (skip ? choice : null),
      })),
      mainView: this.mainView ?? (skip ? this.mainViewWas : null),
    });
    this.engine.saveResult(safeStorage());
    this.confirmDestination(() => this.depart(skip));
  }

  /** Run `go` once the page the bay door opens onto has answered. Otherwise say so, and wait. */
  confirmDestination(go) {
    if (!this.targetUrl) {
      go();
      return;
    }
    Promise.resolve()
      .then(() => this.probe(this.targetUrl))
      .catch(() => false)
      .then((ok) => {
        if (!this.isOpen) return;
        if (ok) {
          this.hideMissing();
          go();
        } else {
          this.showMissing(go);
        }
      });
  }

  /**
   * The destination is not there (Act 3 has not been built on this computer). This is a plain
   * technical notice, not part of the story: nothing is lost, and Try again carries straight on.
   */
  showMissing(go) {
    const copy = this.engine.data.ending?.handoff?.missing || {};
    this.hideMissing();
    const card = el('div', 'ws-missing');
    card.setAttribute('role', 'alertdialog');
    card.setAttribute('aria-label', copy.title || '');
    const box = el('div', 'ws-missing-box');
    box.append(el('h2', 'ws-missing-title', copy.title || ''), el('p', 'ws-missing-body', copy.body || ''));
    if (copy.commands) box.append(el('pre', 'ws-missing-cmd', copy.commands));
    const row = el('div', 'ws-missing-actions');
    const retry = el('button', 'ws-missing-btn', copy.retryLabel || 'Try again');
    retry.type = 'button';
    retry.id = 'btn-workshop-retry';
    retry.addEventListener('click', () => {
      retry.disabled = true;
      this.confirmDestination(go);
    });
    const back = el('button', 'ws-missing-btn is-quiet', copy.backLabel || 'Back');
    back.type = 'button';
    back.id = 'btn-workshop-missing-back';
    back.addEventListener('click', () => {
      this.hideMissing();
      this.leaving = false;
    });
    row.append(retry, back);
    box.append(row);
    card.append(box);
    this.root.append(card);
    this.missingCard = card;
    retry.focus({ preventScroll: true });
  }

  hideMissing() {
    if (this.missingCard) this.missingCard.remove();
    this.missingCard = null;
  }

  depart(skip) {
    const friendsTotal = (this.spec.friends?.roster || []).length || 5;
    const friendsLost = (this.engine.state.benchBails || []).length;
    const inheritedPlates = (this.engine.state.inherited || []).reduce((n, g) => n + (Number(g.quantity) || 0), 0);
    this.root.classList.add('is-leaving');
    this.doorReveal = runBayDoorReveal(this.root, {
      spec: this.spec,
      buildInfo: {
        machine: this.machineName,
        plow: this.spec.plows?.[this.choice.plow]?.name || '',
        armor: this.spec.armor?.[this.choice.armorProfile]?.name || '',
        chassisArt: this.lot?.art || 'crawler',
        plowId: this.choice.plow,
        estatePlates: inheritedPlates,
        friendsLost,
        friendsTotal,
      },
      reduced: this.reduced,
      fast: Boolean(skip),
      audio: this.audio,
      onDone: () => {
        this.doorReveal = null;
        this.finish();
      },
    });
  }

  finish() {
    this.hideFriendOverlay();
    if (this.doorReveal) {
      this.doorReveal.cancel();
      this.doorReveal = null;
    }
    if (this.interstitial) {
      this.interstitial.cancel();
      this.interstitial = null;
    }
    for (const id of this.timers) clearTimeout(id);
    this.timers = [];
    cancelAnimationFrame(this.raf);
    window.removeEventListener('keydown', this.onKey, true);
    window.removeEventListener('keyup', this.onKeyUp, true);
    window.removeEventListener('resize', this.onResize);
    this.isOpen = false;
    try { sessionStorage.setItem('arm.transition', 'daylight'); } catch (_) {}
    if (this.targetUrl) this.navigate(this.targetUrl);
  }

  after(ms, fn) {
    this.timers.push(setTimeout(fn, ms));
  }

  // ---------- What is on the bench ----------

  readBuild() {
    const { engine, spec } = this;
    const build = engine.getBuild();
    const lotId = engine.state.chassis;
    const lot = spec.chassis?.[lotId] || Object.values(spec.chassis || {})[0] || {};
    this.lotId = lotId;
    this.lot = lot;
    this.machine = MACHINES[lot.art] || MACHINES.crawler;
    this.accent = lot.accent || '#e2a73a';
    this.machineName = engine.getChassis()?.name || '';
    this.lotTag = engine.getChassis()?.lot || '';
    this.choice = { plow: build.plow, armorProfile: build.armorProfile };
    this.stages = (spec.stages || []).map((s, i) => ({ ...s, index: i }));

    // Things already carried out here: the Piece is the bench's, the From is the thing's own name.
    const things = engine.thingIds().map((id) => engine.getThing(id));
    this.mounts = build.mountedFlags.map((flag, i) => {
      const thing = things.find((t) => t && t.repurpose && t.repurpose.flag === flag) || null;
      return { ...spec.mounts[flag], flag, n: i + 1, from: thing?.name || '', thing };
    });

    this.seams = (spec.seams || []).map((seam, i) => {
      const pts = weldTrack(i, seam);
      return { ...seam, pts, len: polyLength(pts), done: 0, laid: 0, quality: 0, beads: [], complete: false };
    });
    this.firstSeam = this.seams.find((s) => s.first) || null;
    this.activeSeam = this.firstSeam || this.seams[0];
    this.rod = ROD_SECONDS;
    this.swap = 0;
    this.shade = 0;
    this.coolTickAt = 0;
    this.specSet = false;
    this.nextCutAt = 0;
    this.weldOverview = false;
    this.offSeam = false;
    this.offSeamWas = false;
    this.offSeamSoundAt = 0;
    this.friendsCalled = new Set((engine.state.benchBails || []).map((b) => b.stage).filter(Boolean));
    this.hideFriendOverlay?.();

    const stripDef = selectStripBoardDef(spec.strip, lot.art);
    this.strip = stripDef ? new StripBoard(stripDef) : null;
    this.stripFlash = new Map();
    this.stripBlockedAt = 0;
    this.stripHoverHole = null;
    this.stripAnim = null;
    this.stripSeatAt = 0;
    this.stripShake = 0;
    this.stripHold = new Map();
    this.stripHoldKey = '';
    this.stripLanded = new Set();

    // Three sheets to hang, alone, on the chain hoist.
    this.hang = (spec.hang?.plates || []).length ? new HangJob(spec.hang, this.machine, SIDE) : null;
    this.releaseHoist();
    this.hangHover = -1;
    this.hangPull = null;
    this.hangNote = null;
    this.hangManX = HANG_VIEW.rackX + 78;
    this.hangReadyWas = false;
    this.hangNoteWas = false;

    // The hood: up to see where the rod is, down before the arc.
    this.hoodDown = false;
    this.hood = 0;
    this.flash = 0;
    this.flashAt = null;
    this.blindUntil = 0;
    this.blindWas = false;

    // The junction board. A board that does not have exactly one wiring is not put in front of anybody.
    const wiringDef = selectWiringBoardDef(spec.wiring, lot.art);
    const sound = Boolean(wiringDef) && validateWiringBoard(wiringDef).length === 0;
    this.wiring = sound ? new WiringBoard(wiringDef) : null;
    this.wiringCircuits = this.wiring ? this.wiring.board.circuitIds.map((letter) => {
      const id = wiringDef.circuits?.[letter] || letter;
      const def = spec.wiring.circuits?.[id] || {};
      return { id, label: def.label || id, tag: def.tag || letter, color: def.color || '#8d99a6', port: def.port || null };
    }) : [];
    this.wiringHover = null;
    this.wiringCursor = null;
    this.wiringHint = null;
    this.wiringShorts = [];
    this.wiringNote = null;
    this.wiringNoteWas = false;
    this.wiringSolvedAt = 0;
    this.wiringClosed = false;
    this.wiringShowBoard = Boolean(this.wiring);

    const fill = spec.fill || {};
    const need = Math.max(1, Math.round(engine.getMaterial(fill.materialId)?.need || 1));
    const own = this.mounts
      .filter((m) => m.thing && m.thing.repurpose.materialId === fill.materialId)
      .reduce((sum, m) => sum + (Number(m.thing.repurpose.qty) || 0), 0);
    this.fill = { need, bags: 0, shown: 0, level: 0, burst: 0, pouring: false, own: Math.min(need, Math.round(own)), batch: Math.max(1, fill.batch || 1) };
    for (const stage of this.stages) {
      stage.noteLines = (stage.notes || [])
        .map((id) => engine.getMaterial(id))
        .filter(Boolean)
        .map((m) => [m.item, m.spec].filter(Boolean).join(' — ').toUpperCase());
    }

    // The lens picked for each port starts where the last build left it, and the big screen is
    // remembered too: coming back from the drive to rebuild does not quietly put a standard
    // camera on everything. Nothing is live until the board is, same as the first time.
    const lensWas = new Map(build.cameras.map(({ port, type }) => [port, type]));
    const lensFor = (id) => (Object.hasOwn(spec.cameraTypes || {}, lensWas.get(id) ?? '') ? lensWas.get(id) : spec.defaultCameraType);
    this.ports = (spec.ports || []).map((p) => ({
      ...p, wired: false, type: null, choice: lensFor(p.id), at: 0,
    }));
    this.mainView = null;
    this.mainViewWas = this.ports.some((p) => p.id === build.mainView) ? build.mainView : null;
    this.particles = [];
    this.arc = null;
    this.time = 0;
  }

  stripCleared() {
    return this.strip ? this.strip.clearedCount() : 0;
  }

  stripTotal() {
    return this.strip ? this.strip.plates.length : 0;
  }

  stripDone() {
    return this.strip ? this.strip.isWon() : true;
  }

  stripShare() {
    return this.strip ? this.strip.progress() : 1;
  }

  hangShare() {
    return this.hang ? this.hang.share() : 1;
  }

  weldShare() {
    const total = this.seams.reduce((sum, s) => sum + s.len, 0);
    return total ? this.seams.reduce((sum, s) => sum + s.quality, 0) / total : 1;
  }

  fillShare() {
    return this.fill.bags / this.fill.need;
  }

  wiredCount() {
    return this.ports.filter((p) => p.wired).length;
  }

  seamsDone() {
    return this.seams.filter((s) => s.complete).length;
  }

  bagsIn() {
    return Math.min(this.fill.need, Math.floor(this.fill.bags + 1e-6));
  }

  stageDone(id) {
    if (id === 'strip') return this.stripDone();
    if (id === 'hang') return this.hang ? this.hang.isDone() : true;
    if (id === 'weld') return this.seamsDone() === this.seams.length;
    if (id === 'pour') return this.bagsIn() >= this.fill.need;
    if (id === 'wire') return this.wiredCount() === this.ports.length;
    return true;
  }

  /** Sheets open in order: a sheet is reachable once every sheet before it is done. */
  canEnter(index) {
    for (let i = 0; i < index; i++) if (!this.stageDone(this.stages[i].id)) return false;
    return index >= 0 && index < this.stages.length;
  }

  ready() {
    return this.stages.every((s) => this.stageDone(s.id));
  }

  // ---------- DOM ----------

  buildDom() {
    const spec = this.spec;
    const root = this.root;
    const frame = root.querySelector('#dozer-workshop') || root.appendChild(el('div', 'ws-frame'));
    frame.id = 'dozer-workshop';
    frame.classList.add('ws-frame');
    frame.textContent = '';

    const top = el('header', 'ws-top');
    top.appendChild(el('span', 'ws-eyebrow', spec.eyebrow));
    const steps = el('ol', 'ws-steps');
    this.stepButtons = (spec.stages || []).map((s, i) => {
      const li = el('li');
      const btn = el('button', 'ws-step');
      btn.type = 'button';
      btn.dataset.stage = s.id;
      btn.append(el('span', 'ws-step-num', i + 1), el('span', 'ws-step-name', s.label));
      li.appendChild(btn);
      steps.appendChild(li);
      return btn;
    });
    const friendsCount = el('span', 'ws-friends-count');
    this.friendsCountEl = friendsCount;
    const skip = el('button', 'ws-skip', spec.skipLabel);
    skip.type = 'button';
    skip.id = 'btn-workshop-skip';
    skip.setAttribute('aria-keyshortcuts', 'Escape');
    top.append(steps, friendsCount, skip);

    const body = el('div', 'ws-body');
    const stage = el('div', 'ws-stage');
    const canvas = el('canvas', 'ws-canvas');
    canvas.id = 'ws-canvas';
    canvas.width = VIEW_W;
    canvas.height = VIEW_H;
    canvas.setAttribute('role', 'img');
    stage.appendChild(canvas);
    const side = el('aside', 'ws-side');
    const scroll = el('div', 'ws-side-scroll');
    const stats = el('div', 'ws-live-stats');
    this.barRefs = {};
    for (const key of spec.benchBars || []) {
      const row = el('label', 'ws-bar');
      row.appendChild(el('span', 'ws-bar-label', spec.bars[key]));
      const meter = el('meter', 'ws-meter');
      meter.min = 0;
      meter.max = 10;
      row.appendChild(meter);
      stats.appendChild(row);
      this.barRefs[key] = meter;
    }
    side.append(stats, scroll);
    body.append(stage, side);

    const foot = el('footer', 'ws-foot');
    const back = el('button', 'ws-btn', spec.backLabel);
    back.type = 'button';
    back.dataset.nav = 'back';
    const hint = el('span', 'ws-hint');
    hint.setAttribute('aria-live', 'polite');
    const next = el('button', 'ws-btn ws-btn-next');
    next.type = 'button';
    next.dataset.nav = 'next';
    foot.append(back, hint, next);

    frame.append(top, body, foot);

    // The way out: a corrugated door over the whole bay, and what is behind it.
    const door = el('div', 'ws-door');
    door.setAttribute('aria-hidden', 'true');
    const leaf = el('div', 'ws-door-leaf');
    leaf.appendChild(el('div', 'ws-door-lip'));
    door.append(el('div', 'ws-daylight'), leaf);
    root.appendChild(door);

    this.refs = { frame, stage, canvas, scroll, hint, back, next, skip, panels: {} };
    this.ctx = canvas.getContext('2d');
    this.bay = document.createElement('canvas');
    this.bay.width = VIEW_W * 2;
    this.bay.height = VIEW_H * 2;
    const bayContext = this.bay.getContext('2d');
    bayContext.imageSmoothingEnabled = false;
    bayContext.scale(2, 2);
    paintBay(bayContext);

    // Offscreen 320x180 2B pixel-art buffer for spec, weld overview, pour, and wire geometry.
    this.pixCanvas = document.createElement('canvas');
    this.pixCanvas.width = PW;
    this.pixCanvas.height = PH;
    this.pixCtx = this.pixCanvas.getContext('2d', { willReadFrequently: true });
    const shadowTile = document.createElement('canvas');
    shadowTile.width = 6;
    shadowTile.height = 6;
    const stCtx = shadowTile.getContext('2d');
    if (stCtx) {
      stCtx.fillStyle = cel.ink;
      stCtx.fillRect(0, 0, 3, 3);
      stCtx.fillRect(3, 3, 3, 3);
      this.ditherShadowPattern = this.ctx.createPattern(shadowTile, 'repeat');
    }
    for (const s of spec.stages || []) {
      const panel = el('section', 'ws-panel');
      panel.dataset.panel = s.id;
      panel.hidden = true;
      scroll.appendChild(panel);
      this.refs.panels[s.id] = panel;
    }

    frame.addEventListener('click', (e) => this.handleClick(e));
    skip.addEventListener('click', () => this.leave(true));

    // Rows and the handle work held down, by mouse or by Space / Enter.
    const press = (e) => this.handleHold(e.target, true, e);
    const release = () => this.handleHold(null, false);
    frame.addEventListener('pointerdown', press);
    frame.addEventListener('keydown', (e) => {
      if (e.key !== ' ' && e.key !== 'Enter') return;
      if (!e.repeat) press(e);
      // A key held on the handle repeats; the repeats must not arrive as clicks of their own.
      else if (e.target.closest && e.target.closest('[data-action="pour"]')) e.preventDefault();
    });
    for (const type of ['pointerup', 'pointercancel']) frame.addEventListener(type, release);
    frame.addEventListener('keyup', (e) => {
      if ((e.key === ' ' || e.key === 'Enter') && this.keyHold === e.target) release();
    });
    frame.addEventListener('focusout', (e) => {
      if (this.keyHold === e.target) release();
    });
    window.addEventListener('pointerup', release);
    window.addEventListener('blur', release);
    window.addEventListener('blur', () => this.releaseHoist());

    canvas.addEventListener('pointerdown', (e) => {
      if (!e.isPrimary || e.button !== 0) return;
      this.trackPointer(e);
      this.pointer.down = true;
      if (canvas.setPointerCapture) {
        try { canvas.setPointerCapture(e.pointerId); } catch (_) { /* not capturable */ }
      }
      this.canvasPress();
      e.preventDefault();
    });
    canvas.addEventListener('contextmenu', (e) => {
      // The other mouse button: flips the hood at the weld, crosses a terminal off at the junction board.
      if (!this.isOpen || this.leaving) return;
      if (this.stage.id !== 'weld' && this.stage.id !== 'wire') return;
      e.preventDefault();
      this.trackPointer(e);
      this.canvasAltPress();
    });
    canvas.addEventListener('pointermove', (e) => this.trackPointer(e));
    canvas.addEventListener('pointerenter', (e) => this.trackPointer(e));
    canvas.addEventListener('pointerleave', () => { this.pointer.inside = false; });
    const lift = () => {
      this.pointer.down = false;
      };
    canvas.addEventListener('pointerup', lift);
    canvas.addEventListener('pointercancel', lift);
    canvas.addEventListener('lostpointercapture', lift);
    window.addEventListener('blur', lift);
    frame.addEventListener('change', (e) => this.handleCameraChoice(e.target));
  }

  /** Append the optional "Call in a friend" bailout button at the foot of an interactive stage panel. */
  addFriendButton(panel, stageId) {
    const fCfg = this.spec.friends || {};
    const friend = (fCfg.roster || []).find((f) => f.stage === stageId);
    if (!friend) return;
    const btn = el('button', 'ws-btn ws-btn-friend', fillTemplate(fCfg.buttonTemplate || 'Call {name} ({role})', friend));
    btn.type = 'button';
    btn.dataset.action = 'call-friend';
    btn.dataset.friendStage = stageId;
    panel.appendChild(btn);
    this.friendButtons.set(stageId, btn);
  }

  /** Fill the four side panels for the machine on the bench. */
  fillPanels() {
    const spec = this.spec;
    const p = this.refs.panels;
    this.friendButtons = new Map();
    const group = (label) => {
      const box = el('div', 'ws-options');
      box.setAttribute('role', 'radiogroup');
      box.setAttribute('aria-label', label);
      return box;
    };
    const option = (attr, id, def) => {
      const btn = el('button', 'ws-opt');
      btn.type = 'button';
      btn.setAttribute('role', 'radio');
      btn.dataset[attr] = id;
      btn.append(el('span', 'ws-opt-name', def.name), el('span', 'ws-opt-note', def.note));
      return btn;
    };

    // Sheet 1: spec & loadout
    if (p.spec) {
      p.spec.textContent = '';
      p.spec.appendChild(el('h3', 'ws-h', spec.plowsLabel));
      const plows = group(spec.plowsLabel);
      for (const [id, def] of Object.entries(spec.plows || {})) plows.appendChild(option('plow', id, def));
      p.spec.appendChild(plows);
      p.spec.appendChild(el('h3', 'ws-h', spec.armorLabel));
      const armor = group(spec.armorLabel);
      for (const [id, def] of Object.entries(spec.armor || {})) armor.appendChild(option('armor', id, def));
      p.spec.appendChild(armor);

      if (this.mounts.length) {
        p.spec.appendChild(el('h3', 'ws-h', spec.mountsLabel));
        const list = el('ol', 'ws-mounts');
        for (const m of this.mounts) {
          const li = el('li');
          li.append(el('span', 'ws-tag', m.n), el('span', 'ws-mount-piece', m.piece), el('span', 'ws-mount-from', m.from));
          list.appendChild(li);
        }
        p.spec.appendChild(list);
      }
    }

    // Sheet 2: strip
    if (p.strip) {
      const stripCfg = spec.strip || {};
      p.strip.textContent = '';
      p.strip.appendChild(el('h3', 'ws-h', stripCfg.heading));
      const count = el('div', 'ws-count');
      this.stripCount = el('span', 'ws-count-num');
      count.append(this.stripCount, el('span', 'ws-count-unit', stripCfg.platesUnit));
      p.strip.appendChild(count);

      const list = el('ul', 'ws-strip-list');
      this.stripRowRefs = new Map();
      for (const plate of this.strip?.plates || []) {
        const li = el('li', 'ws-strip-row');
        const swatch = el('span', 'ws-strip-swatch');
        swatch.style.background = stripToneColor(plate.tone, this.accent);
        const name = el('span', 'ws-strip-name', plate.label);
        const bolts = el('span', 'ws-strip-bolts');
        li.append(swatch, name, bolts);
        list.appendChild(li);
        this.stripRowRefs.set(plate.id, { li, bolts });
      }
      p.strip.appendChild(list);

      this.stripNoteEl = el('p', 'ws-note ws-strip-note', stripCfg.note);
      p.strip.appendChild(this.stripNoteEl);
      const resetBtn = el('button', 'ws-btn ws-strip-reset', stripCfg.resetLabel);
      resetBtn.type = 'button';
      resetBtn.dataset.action = 'strip-reset';
      resetBtn.setAttribute('aria-keyshortcuts', 'R');
      p.strip.appendChild(resetBtn);
      this.stripResetBtn = resetBtn;
      this.addFriendButton(p.strip, 'strip');
    }

    // Hang & bolt: the sheets, the pendant, and the way through for a hand that cannot work it
    if (p.hang) {
      const cfg = spec.hang || {};
      p.hang.textContent = '';
      p.hang.appendChild(el('h3', 'ws-h', cfg.heading));
      const count = el('div', 'ws-count');
      this.hangCount = el('span', 'ws-count-num');
      count.append(this.hangCount, el('span', 'ws-count-unit', cfg.unit));
      p.hang.appendChild(count);
      const list = el('ul', 'ws-strip-list ws-hang-list');
      this.hangRowRefs = new Map();
      for (const plate of this.hang?.plates || []) {
        const li = el('li', 'ws-strip-row');
        const state = el('span', 'ws-strip-bolts');
        li.append(el('span', 'ws-strip-swatch'), el('span', 'ws-strip-name', plate.label), state);
        list.appendChild(li);
        this.hangRowRefs.set(plate.id, { li, state });
      }
      p.hang.appendChild(list);
      // Sheets that were in the bay before he bought any: what the mail left him in Act 1.
      const stock = new Set(this.stages.find((s) => s.id === 'hang')?.notes || []);
      for (const gift of this.engine.state.inherited || []) {
        if (!stock.has(gift.item) || !gift.note) continue;
        p.hang.appendChild(el('p', 'ws-note ws-hang-estate', gift.note));
      }
      const pad = el('div', 'ws-pendant');
      pad.setAttribute('role', 'group');
      pad.setAttribute('aria-label', cfg.hoistLabel || '');
      this.hoistButtons = {};
      for (const [dir, glyph] of [['up', '\u25B2'], ['left', '\u25C4'], ['right', '\u25BA'], ['down', '\u25BC']]) {
        const btn = el('button', `ws-pendant-btn is-${dir}`, glyph);
        btn.type = 'button';
        btn.dataset.hoist = dir;
        btn.setAttribute('aria-label', cfg.controls?.[dir] || dir);
        btn.setAttribute('aria-keyshortcuts', Object.keys(HOIST_KEYS).filter((key) => HOIST_KEYS[key] === dir)
          .map((key) => (key.length === 1 ? key.toUpperCase() : key)).join(' '));
        pad.appendChild(btn);
        this.hoistButtons[dir] = btn;
      }
      p.hang.appendChild(pad);
      // The same three lamps as the gauge under the beam, here beside the button they open.
      const gate = el('ul', 'ws-gate');
      this.gateRefs = {};
      for (const id of ['aligned', 'level', 'still']) {
        const li = el('li', 'ws-gate-lamp');
        li.dataset.gate = id;
        li.append(el('i'), el('span', '', cfg.gate?.[id] || id));
        gate.appendChild(li);
        this.gateRefs[id] = li;
      }
      p.hang.appendChild(gate);
      this.gateEl = gate;
      this.gateShown = '';
      const set = el('button', 'ws-btn ws-hang-set', cfg.setLabel);
      set.type = 'button';
      set.dataset.action = 'hang-set';
      set.setAttribute('aria-keyshortcuts', 'Space');
      p.hang.appendChild(set);
      this.hangSetBtn = set;
      this.hangNoteEl = el('p', 'ws-note ws-hang-note', cfg.note);
      this.hangNoteEl.setAttribute('aria-live', 'polite');
      p.hang.appendChild(this.hangNoteEl);
      const finish = el('button', 'ws-btn ws-hang-finish', cfg.finishLabel);
      finish.type = 'button';
      finish.dataset.action = 'hang-finish';
      p.hang.appendChild(finish);
      this.hangFinishBtn = finish;
      this.addFriendButton(p.hang, 'hang');
    }

    // Sheet 3: weld
    if (p.weld) {
      p.weld.textContent = '';
      p.weld.appendChild(el('h3', 'ws-h', spec.weldLabel));
      const count = el('div', 'ws-count');
      this.weldCount = el('span', 'ws-count-num');
      count.append(this.weldCount, el('span', 'ws-count-unit', spec.seamsUnit));
      p.weld.appendChild(count);
      const list = el('ul', 'ws-seams');
      this.seamRefs = new Map();
      for (const s of this.seams) {
        const li = el('li');
        const btn = el('button', 'ws-seam');
        btn.type = 'button';
        btn.dataset.seam = s.id;
        const bar = el('span', 'ws-seam-bar');
        const fill = el('i');
        bar.appendChild(fill);
        btn.append(el('span', 'ws-seam-pip'), el('span', 'ws-seam-name', s.label), bar);
        li.appendChild(btn);
        list.appendChild(li);
        this.seamRefs.set(s.id, { btn, fill });
      }
      p.weld.appendChild(list);
      this.hoodBtn = null;
      if (spec.hood) {
        const row = el('div', 'ws-hood-row');
        const hoodBtn = el('button', 'ws-btn ws-hood', spec.hood.toggleLabel);
        hoodBtn.type = 'button';
        hoodBtn.dataset.action = 'hood';
        hoodBtn.setAttribute('aria-keyshortcuts', 'F');
        this.hoodState = el('span', 'ws-hood-state');
        row.append(hoodBtn, this.hoodState);
        p.weld.appendChild(row);
        this.hoodBtn = hoodBtn;
        this.hoodNoteEl = el('p', 'ws-note ws-hood-note', spec.hood.note);
        this.hoodNoteEl.setAttribute('aria-live', 'polite');
        p.weld.appendChild(this.hoodNoteEl);
      }
      p.weld.appendChild(el('p', 'ws-note', spec.weldNote));
      const finish = el('button', 'ws-btn', spec.finishWeldsLabel);
      finish.type = 'button';
      finish.dataset.action = 'finish-welds';
      p.weld.appendChild(finish);
      this.finishWelds = finish;
      this.addFriendButton(p.weld, 'weld');
    }

    // Sheet 3: pour
    if (p.pour) {
      const fill = spec.fill || {};
      p.pour.textContent = '';
      p.pour.appendChild(el('h3', 'ws-h', fill.title));
      const count = el('div', 'ws-count');
      this.pourCount = el('span', 'ws-count-num');
      count.append(this.pourCount, el('span', 'ws-count-unit', fill.unit));
      p.pour.appendChild(count);
      const batches = el('div', 'ws-batches');
      this.batchPips = [];
      for (let i = 0; i < Math.ceil(this.fill.need / this.fill.batch); i++) {
        const pip = el('i');
        batches.appendChild(pip);
        this.batchPips.push(pip);
      }
      p.pour.appendChild(batches);
      const handle = el('button', 'ws-handle', fillTemplate(fill.label, { need: this.fill.need }));
      handle.type = 'button';
      handle.dataset.action = 'pour';
      p.pour.appendChild(handle);
      this.pourHandle = handle;
      p.pour.appendChild(el('p', 'ws-note', fill.note));
      this.addFriendButton(p.pour, 'pour');
    }

    // Sheet 4: wire, then the chain
    if (p.wire) {
      p.wire.textContent = '';
      if (this.wiring) {
        const cfg = spec.wiring || {};
        p.wire.appendChild(el('h3', 'ws-h', cfg.heading));
        const lugs = el('div', 'ws-count');
        this.lugCount = el('span', 'ws-count-num');
        lugs.append(this.lugCount, el('span', 'ws-count-unit', cfg.unit));
        p.wire.appendChild(lugs);
        const rules = el('ol', 'ws-rules');
        for (const line of cfg.rules || []) rules.appendChild(el('li', '', line));
        p.wire.appendChild(rules);
        this.wiringRules = rules;
        this.wiringNoteEl = el('p', 'ws-note ws-wiring-note', cfg.note);
        this.wiringNoteEl.setAttribute('aria-live', 'polite');
        p.wire.appendChild(this.wiringNoteEl);
        const actions = el('div', 'ws-wiring-actions');
        const make = (text, action) => {
          const btn = el('button', 'ws-btn', text);
          btn.type = 'button';
          btn.dataset.action = action;
          actions.appendChild(btn);
          return btn;
        };
        this.wiringHintBtn = make(cfg.hintLabel, 'wiring-hint');
        this.wiringResetBtn = make(cfg.resetLabel, 'wiring-reset');
        this.wiringViewBtn = make(cfg.boardLabel, 'wiring-view');
        p.wire.appendChild(actions);
      }
      this.addFriendButton(p.wire, 'wire');
      const portsBlock = el('div', 'ws-ports-block');
      p.wire.appendChild(portsBlock);
      this.portsBlock = portsBlock;
      portsBlock.appendChild(el('h3', 'ws-h', spec.wireLabel));
      const count = el('div', 'ws-count');
      this.wireCount = el('span', 'ws-count-num');
      count.append(this.wireCount, el('span', 'ws-count-unit', spec.portsUnit));
      portsBlock.appendChild(count);
      const ports = el('div', 'ws-ports');
      this.portRefs = new Map();
      for (const port of this.ports) {
        const btn = el('button', 'ws-port');
        btn.type = 'button';
        btn.dataset.port = port.id;
        btn.append(el('span', 'ws-port-lamp'), el('span', 'ws-port-name', port.label),
          el('span', 'ws-port-mon', fillTemplate(spec.monitorLabel, { n: port.monitor })));
        const row = el('div', 'ws-port-row');
        const select = el('select', 'ws-camera-type');
        select.dataset.cameraPort = port.id;
        select.setAttribute('aria-label', `${port.label}, ${spec.cameraTypeLabel}`);
        for (const [id, camera] of Object.entries(spec.cameraTypes || {})) {
          const option = el('option', '', camera.label);
          option.value = id;
          select.appendChild(option);
        }
        select.value = port.choice;
        const main = el('label', 'ws-main-view', spec.mainViewLabel);
        const radio = el('input');
        radio.type = 'radio';
        radio.name = 'ws-main-view';
        radio.dataset.mainPort = port.id;
        radio.setAttribute('aria-label', `${port.label}, ${spec.mainViewLabel}`);
        main.prepend(radio);
        row.append(btn, select, main);
        ports.appendChild(row);
        this.portRefs.set(port.id, { btn, radio });
      }
      portsBlock.appendChild(ports);
      portsBlock.appendChild(el('p', 'ws-note', spec.wireNote));
      const checks = el('ul', 'ws-checks');
      this.checkRefs = {};
      for (const [id, label] of Object.entries(spec.checks || {})) {
        const li = el('li');
        const value = el('span', 'ws-check-value');
        li.append(el('span', 'ws-check-lamp'), el('span', 'ws-check-name', label), value);
        checks.appendChild(li);
        this.checkRefs[id] = { li, value };
      }
      p.wire.appendChild(checks);
      const chain = el('button', 'ws-chain', this.engine.data.ending?.handoff?.buttonLabel || '');
      chain.type = 'button';
      chain.id = 'btn-workshop-chain';
      chain.dataset.action = 'chain';
      p.wire.appendChild(chain);
      this.chain = chain;
    }

    this.sync();
  }

  /** Bring every counter, lamp, and lock in the side panels up to date. */
  sync() {
    const spec = this.spec;
    const refs = this.refs;
    const stage = this.stage;

    this.stepButtons.forEach((btn, i) => {
      const s = this.stages[i];
      btn.classList.toggle('is-current', i === this.stageIndex);
      btn.classList.toggle('is-done', i !== this.stageIndex && this.canEnter(i) && this.stageDone(s.id));
      btn.disabled = !this.canEnter(i);
      if (i === this.stageIndex) btn.setAttribute('aria-current', 'step');
      else btn.removeAttribute('aria-current');
    });
    for (const [id, panel] of Object.entries(refs.panels)) panel.hidden = id !== stage.id;

    for (const btn of refs.frame.querySelectorAll('[data-plow]')) {
      btn.setAttribute('aria-checked', String(btn.dataset.plow === this.choice.plow));
    }
    for (const btn of refs.frame.querySelectorAll('[data-armor]')) {
      btn.setAttribute('aria-checked', String(btn.dataset.armor === this.choice.armorProfile));
    }

    if (this.strip) {
      const stripCfg = spec.strip || {};
      const cleared = this.stripCleared();
      const total = this.stripTotal();
      setText(this.stripCount, `${cleared} / ${total}`);
      for (const plate of this.strip.plates) {
        const r = this.stripRowRefs?.get(plate.id);
        if (!r) continue;
        const done = plate.state !== 'active';
        const loose = !done && plate.attached.length === 1;
        const flashing = (this.stripFlash?.get(plate.id) || 0) > 0;
        r.li.classList.toggle('is-done', done);
        r.li.classList.toggle('is-loose', loose);
        r.li.classList.toggle('is-flashing', flashing);
        const n = plate.attached.length;
        const hold = done ? null : this.stripHold.get(plate.id) || null;
        r.li.classList.toggle('is-held', Boolean(hold));
        if (hold) r.li.dataset.hold = hold;
        else delete r.li.dataset.hold;
        const count = n === 1
          ? (stripCfg.boltSingularLabel || '')
          : fillTemplate(stripCfg.boltsRemainingLabel, { n });
        const label = done
          ? (stripCfg.clearedLabel || '')
          : hold && stripCfg.holdLabels?.[hold]
            ? `${count} · ${stripCfg.holdLabels[hold]}`
            : count;
        setText(r.bolts, label);
      }
      const deadlocked = this.strip.isDeadlocked();
      const done = this.stripDone();
      const blocked = !done && !deadlocked && this.stripBlockedAt > this.time;
      const noteText = done
        ? stripCfg.doneNote
        : deadlocked
          ? stripCfg.deadlockNote
          : blocked
            ? stripCfg.blockedNote
            : stripCfg.note;
      setText(this.stripNoteEl, noteText || '');
      this.stripNoteEl?.classList.toggle('is-deadlock', deadlocked);
      this.stripNoteEl?.classList.toggle('is-blocked', blocked);
      if (this.stripResetBtn) {
        this.stripResetBtn.classList.toggle('is-deadlock', deadlocked);
        this.stripResetBtn.disabled = this.strip.moves === 0 && !this.strip.selectedHole;
      }
    }

    if (this.hang) {
      const cfg = spec.hang || {};
      const job = this.hang;
      setText(this.hangCount, `${job.doneCount()} / ${job.plates.length}`);
      for (const plate of job.plates) {
        const r = this.hangRowRefs?.get(plate.id);
        if (!r) continue;
        r.li.classList.toggle('is-done', plate.state === 'torqued');
        r.li.classList.toggle('is-loose', plate.state === 'slung' || plate.state === 'set');
        setText(r.state, cfg.stateLabels?.[plate.state] || '');
      }
      const hoisting = job.phase === 'hoist';
      for (const btn of Object.values(this.hoistButtons || {})) btn.disabled = !hoisting;
      if (this.hangSetBtn) this.hangSetBtn.disabled = !hoisting;
      if (this.hangFinishBtn) this.hangFinishBtn.disabled = job.isDone();
      const timed = this.hangNote && this.hangNote.until > this.time ? this.hangNote : null;
      const text = job.isDone() ? cfg.doneNote
        : timed ? timed.text
          : job.phase === 'bolt' ? cfg.boltNote
            : job.status().ready ? cfg.readyNote : cfg.note;
      setText(this.hangNoteEl, text || '');
      this.hangNoteEl?.classList.toggle('is-blocked', Boolean(timed && timed.tone === 'bad' && !job.isDone()));
      this.hangNoteEl?.classList.toggle('is-ready', !timed && hoisting && job.status().ready);
    }

    if (this.hoodBtn) {
      const cfg = spec.hood || {};
      const blind = this.blindUntil > this.time;
      this.hoodBtn.setAttribute('aria-pressed', String(this.hoodDown));
      setText(this.hoodState, (this.hoodDown ? cfg.downLabel : cfg.upLabel) || '');
      this.hoodState?.classList.toggle('is-down', this.hoodDown);
      setText(this.hoodNoteEl, (blind ? cfg.blindNote : this.offSeam ? (cfg.offSeamNote || cfg.darkNote) : this.hoodDown ? cfg.darkNote : cfg.note) || '');
      this.hoodNoteEl?.classList.toggle('is-blocked', blind);
    }

    const seamsDone = this.seamsDone();
    setText(this.weldCount, `${seamsDone} / ${this.seams.length}`);
    for (const s of this.seams) {
      const r = this.seamRefs?.get(s.id);
      if (!r) continue;
      r.btn.classList.toggle('is-done', s.complete);
      r.btn.disabled = !s.complete && !this.canWeld(s);
      r.btn.setAttribute('aria-pressed', String(s === this.activeSeam));
      r.fill.style.width = `${Math.round((s.done / s.len) * 100)}%`;
    }
    if (this.finishWelds) this.finishWelds.disabled = seamsDone === this.seams.length;

    const bags = this.bagsIn();
    setText(this.pourCount, `${bags} / ${this.fill.need}`);
    (this.batchPips || []).forEach((pip, i) => pip.classList.toggle('is-on', bags >= Math.min(this.fill.need, (i + 1) * this.fill.batch)));
    if (this.pourHandle) this.pourHandle.disabled = bags >= this.fill.need;

    const wired = this.wiredCount();
    setText(this.wireCount, `${wired} / ${this.ports.length}`);
    for (const port of this.ports) {
      const controls = this.portRefs?.get(port.id);
      if (!controls) continue;
      controls.btn.classList.toggle('is-on', port.wired);
      controls.btn.disabled = port.wired || Boolean(this.wiring);
      controls.radio.disabled = !port.wired;
      controls.radio.checked = this.mainView === port.id;
    }
    if (this.wiring) {
      const cfg = spec.wiring || {};
      const board = this.wiring;
      const solved = board.isSolved();
      setText(this.lugCount, `${board.lugs.length} / ${board.n}`);
      const timed = this.wiringNote && this.wiringNote.until > this.time ? this.wiringNote : null;
      const dead = solved ? [] : board.deadUnits();
      const text = solved ? cfg.doneNote
        : timed ? timed.text
          : dead.length ? fillTemplate(cfg.deadNote, { unit: this.wiringUnitName(dead[0]) })
            : cfg.note;
      setText(this.wiringNoteEl, text || '');
      this.wiringNoteEl?.classList.toggle('is-blocked', !solved && Boolean(timed ? timed.tone === 'bad' : dead.length));
      if (this.wiringHintBtn) this.wiringHintBtn.disabled = solved;
      if (this.wiringResetBtn) {
        this.wiringResetBtn.disabled = solved || (board.lugs.length === 0 && !board.marks.some((row) => row.some(Boolean)));
      }
      if (this.wiringViewBtn) {
        this.wiringViewBtn.hidden = !solved;
        setText(this.wiringViewBtn, (this.wiringShowBoard ? cfg.camerasLabel : cfg.boardLabel) || '');
      }
      if (this.wiringRules) this.wiringRules.hidden = solved;
      if (this.portsBlock) this.portsBlock.hidden = !solved;
    }
    const checks = {
      strip: [this.stripCleared(), this.stripTotal()],
      hang: [this.hang ? this.hang.doneCount() : 0, this.hang ? this.hang.plates.length : 0],
      weld: [seamsDone, this.seams.length],
      pour: [bags, this.fill.need],
      wire: [wired, this.ports.length],
    };
    for (const [id, r] of Object.entries(this.checkRefs || {})) {
      const [have, need] = checks[id] || [0, 0];
      setText(r.value, `${have} / ${need}`);
      r.li.classList.toggle('is-on', have >= need);
    }
    if (this.chain) {
      this.chain.disabled = !this.ready();
      this.chain.classList.toggle('is-ready', this.ready());
    }

    if (this.friendsCountEl) {
      const fCfg = spec.friends || {};
      const total = (fCfg.roster || []).length || 5;
      const left = Math.max(0, total - this.friendsCalled.size);
      setText(this.friendsCountEl, `${fCfg.heading || 'Friends'}: ${fillTemplate(fCfg.remainingLabel || '{left} / {total}', { left, total })}`);
      this.friendsCountEl.classList.toggle('is-depleted', left < total);
    }
    for (const [fStage, btn] of this.friendButtons.entries()) {
      const fCfg = spec.friends || {};
      const friend = (fCfg.roster || []).find((f) => f.stage === fStage);
      const called = this.friendsCalled.has(fStage);
      const stDone = this.stageDone(fStage);
      btn.disabled = called || stDone;
      if (called && friend?.doneTag) setText(btn, friend.doneTag);
      else if (friend) setText(btn, fillTemplate(fCfg.buttonTemplate || 'Call {name} ({role})', friend));
    }

    // Footer: where you are, what is left, and the way on.
    const done = this.stageDone(stage.id);
    setText(refs.hint, stage.description);
    refs.back.disabled = this.stageIndex === 0;
    const nextStage = this.stages[this.stageIndex + 1];
    refs.next.hidden = !nextStage;
    if (nextStage) {
      setText(refs.next, fillTemplate(spec.nextLabel, { stage: nextStage.label }));
      refs.next.disabled = !done;
    }
    refs.canvas.dataset.stage = stage.id;
    this.keyStripNow = null; // the sheet or the machine may have changed: say it again
    this.keyStrips();
    this.syncGate();
  }

  updateStats() {
    const base = buildStats(this.spec, this.lotId, this.choice.plow, this.choice.armorProfile);
    const strip = this.stripShare();
    const fill = this.fillShare();
    const laid = this.seams.reduce((sum, seam) => sum + seam.done, 0)
      / (this.seams.reduce((sum, seam) => sum + seam.len, 0) || 1);
    const wired = this.wiredCount() / (this.ports.length || 1);
    const hung = this.hang ? this.hang.share() : 0;
    const stats = {
      weight: base.weight * .66 - strip * .35 + hung * .5 + laid * .9 + fill * 1.8 + wired * .3,
      armor: base.armor * .7 + hung * .4 + this.weldShare() * 4 + fill * 2.6 + wired * .2,
      speed: base.speed * .94 + strip * .2 - hung * .15 - laid * .3 - fill * 1.3 - wired * .2,
    };
    for (const [key, meter] of Object.entries(this.barRefs)) {
      const value = Math.max(0, Math.min(10, stats[key]));
      if (meter.value !== value) meter.value = value;
    }
  }

  setMusicMode(mode) {
    const m = this.music;
    if (!m || typeof m.setIntensity !== 'function' || m.mode === mode) return;
    m.setIntensity(this.engine?.handoff?.rejections || 12, m.threshold || 12, mode);
  }

  setStage(index) {
    if (!this.canEnter(index)) return;
    this.stageIndex = index;
    const stageId = this.stages[index]?.id;
    const weldingPhase = stageId === 'weld' || stageId === 'pour' || stageId === 'wire';
    this.setMusicMode(weldingPhase ? 'welding' : 'workshop');
    this.pointer.down = false;
    this.heldSeam = null;
    this.pourHeld = false;
    this.arc = null;
    if (this.strip) this.strip.selectedHole = null;
    this.stripHoverHole = null;
    this.stripAnim = null;
    this.stripSeatAt = 0;
    this.stripShake = 0;
    this.releaseHoist();
    this.hangHover = -1;
    this.hoodDown = false;
    this.hood = 0;
    this.flash = 0;
    this.blindUntil = 0;
    this.wiringHover = null;
    if (this.refs?.canvas) this.refs.canvas.style.cursor = '';
    this.audio.quiet();
    this.sync();
  }

  // ---------- Input ----------

  handleKey(e) {
    if (!this.isOpen || this.leaving) return;
    if (this.friendOverlay) {
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        e.stopPropagation();
        this.hideFriendOverlay();
      }
      return;
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      this.leave(true);
      return;
    }
    const tag = e.target?.tagName;
    if (e.metaKey || e.ctrlKey || e.altKey || tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    const id = this.stage.id;
    const press = key === ' ' || key === 'Enter';
    // A focused button keeps Space and Enter for itself.
    const free = tag !== 'BUTTON';
    if (id === 'strip' && key === 'r') {
      e.preventDefault();
      this.resetStrip();
    } else if (id === 'weld' && this.spec.hood && (key === 'f' || key === 'h')) {
      e.preventDefault();
      if (!e.repeat) this.toggleHood();
    } else if (id === 'hang' && this.hang) {
      if (HOIST_KEYS[key]) {
        e.preventDefault();
        this.hoistKeys[HOIST_KEYS[key]] = true;
      } else if (press && free) {
        e.preventDefault();
        if (!e.repeat) this.hangSet();
      } else if (this.hang.phase === 'bolt' && /^[1-9]$/.test(key)) {
        e.preventDefault();
        if (!e.repeat) this.hangPullBolt(Number(key) - 1);
      }
    } else if (id === 'wire' && this.wiring && this.wiringShowBoard && !this.wiring.isSolved()) {
      if (BOARD_KEYS[key]) {
        e.preventDefault();
        this.moveWiringCursor(BOARD_KEYS[key]);
      } else if (this.wiringCursor && press && free) {
        e.preventDefault();
        if (!e.repeat) this.cycleTerminal(this.wiringCursor[0], this.wiringCursor[1]);
      } else if (this.wiringCursor && key === 'x') {
        e.preventDefault();
        if (!e.repeat) this.crossTerminal(this.wiringCursor[0], this.wiringCursor[1]);
      }
    }
  }

  handleKeyUp(e) {
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (HOIST_KEYS[key]) this.hoistKeys[HOIST_KEYS[key]] = false;
  }

  releaseHoist() {
    this.hoistKeys = { left: false, right: false, up: false, down: false };
    this.hoistHeld = null;
    this.hoistPulse = null;
  }

  handleClick(e) {
    if (this.leaving) return;
    const target = e.target.closest('button');
    if (!target || target.disabled) return;
    const d = target.dataset;
    if (d.stage) {
      this.setStage(this.stages.findIndex((s) => s.id === d.stage));
    } else if (d.nav) {
      this.setStage(this.stageIndex + (d.nav === 'next' ? 1 : -1));
    } else if (d.plow || d.armor) {
      if (d.plow) this.choice.plow = d.plow;
      else this.choice.armorProfile = d.armor;
      this.specSet = true;
      this.audio.choice();
      this.engine.setBuild({ plow: this.choice.plow, armorProfile: this.choice.armorProfile });
      this.sync();
    } else if (d.action === 'strip-reset') {
      this.resetStrip();
    } else if (d.action === 'finish-welds') {
      this.finishAllWelds();
    } else if (d.action === 'hood') {
      this.toggleHood();
    } else if (d.action === 'hang-set') {
      this.hangSet();
    } else if (d.action === 'hang-finish') {
      this.hangFinish();
    } else if (d.hoist && e.detail === 0) {
      // Activated without a press we could follow (assistive tech): one short run of the motor.
      this.hoistPulse = { dir: d.hoist, until: this.time + 0.3 };
    } else if (d.action === 'wiring-hint') {
      this.wiringHintStep();
    } else if (d.action === 'wiring-reset') {
      this.resetWiring();
    } else if (d.action === 'wiring-view') {
      this.wiringShowBoard = !this.wiringShowBoard;
      this.wiringClosed = true;
      this.sync();
    } else if (d.action === 'call-friend' && d.friendStage) {
      this.callFriend(d.friendStage);
    } else if (d.action === 'chain') {
      if (this.ready()) this.leave(false);
    } else if (d.seam) {
      this.selectSeam(this.seams.find((s) => s.id === d.seam));
    } else if (d.port) {
      this.wire(d.port);
    } else if (d.action === 'pour' && e.detail === 0) {
      // Activated without a press we could follow (assistive tech): pour one batch.
      this.fill.burst = this.fill.batch / POUR_RATE;
    }
  }

  /** Hold-down controls: a seam row welds while held, the handle pours while held. */
  handleHold(target, down, e) {
    if (!down) {
      this.heldSeam = null;
      this.pourHeld = false;
      this.hoistHeld = null;
      this.keyHold = null;
      return;
    }
    if (this.leaving || !target?.closest || (e.type === 'pointerdown' && e.button !== 0)) return;
    const btn = target.closest('button');
    if (!btn || btn.disabled) return;
    const keyboard = e.type === 'keydown';
    if (keyboard && (btn.dataset.seam || btn.dataset.action === 'pour' || btn.dataset.hoist)) this.keyHold = btn;
    if (btn.dataset.hoist) {
      this.hoistHeld = btn.dataset.hoist;
      if (keyboard) e.preventDefault();
    } else if (btn.dataset.seam) {
      const seam = this.seams.find((s) => s.id === btn.dataset.seam);
      this.selectSeam(seam);
      this.heldSeam = seam;
      if (keyboard) e.preventDefault();
    } else if (btn.dataset.action === 'pour') {
      this.pourHeld = true;
      this.fill.burst = Math.max(this.fill.burst, 1 / POUR_RATE); // a tap still tips one bag
      if (keyboard) e.preventDefault();
    }
  }

  trackPointer(e) {
    const rect = this.refs.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    this.pointer.x = ((e.clientX - rect.left) / rect.width) * VIEW_W;
    this.pointer.y = ((e.clientY - rect.top) / rect.height) * VIEW_H;
    this.pointer.inside = this.pointer.x >= 0 && this.pointer.x <= VIEW_W && this.pointer.y >= 0 && this.pointer.y <= VIEW_H;
    if (this.stage.id === 'strip' && this.strip) {
      const hole = this.pointer.inside ? this.strip.holeAt(this.pointer.x, this.pointer.y) : null;
      this.stripHoverHole = hole ? hole.id : null;
      let cursor = '';
      if (hole && !this.strip.isSwinging() && !this.strip.isWon()) {
        if (hole.bolt) {
          cursor = this.strip.isBoltAccessible(hole.id) ? 'pointer' : 'not-allowed';
        } else if (this.strip.selectedHole) {
          cursor = this.strip.isHoleOpen(hole.id) ? 'pointer' : 'not-allowed';
        } else if (!this.strip.isHoleOpen(hole.id)) {
          cursor = 'not-allowed';
        }
      }
      this.refs.canvas.style.cursor = cursor;
    } else if (this.stage.id === 'hang' && this.hang) {
      const plate = this.hang.phase === 'bolt' ? this.hang.plate : null;
      const over = plate && plate.state === 'set' && this.pointer.inside ? boltAt(plate, this.pointer.x, this.pointer.y) : -1;
      this.hangHover = over;
      this.refs.canvas.style.cursor = over >= 0 && !plate.bolts.isFull(over) ? 'pointer' : '';
    } else if (this.stage.id === 'wire' && this.wiring) {
      const live = this.wiringShowBoard && !this.wiring.isSolved();
      this.wiringHover = live && this.pointer.inside ? wiringCellAt(this.pointer.x, this.pointer.y, this.wiring.n) : null;
      this.refs.canvas.style.cursor = this.wiringHover ? 'pointer' : '';
    } else if (this.stage.id === 'wire') {
      this.refs.canvas.style.cursor = this.portAt(this.pointer.x, this.pointer.y) ? 'pointer' : '';
    } else if (this.refs.canvas.style.cursor) {
      this.refs.canvas.style.cursor = '';
    }
  }

  canvasPress() {
    if (this.leaving) return;
    if (this.stage.id === 'strip' && this.strip) {
      const hole = this.strip.holeAt(this.pointer.x, this.pointer.y);
      const lifted = this.strip.selectedHole;
      const res = this.strip.pickHole(hole ? hole.id : null);
      if (!res.ok) {
        if (res.reason === 'blocked') {
          for (const id of res.blockers || []) this.stripFlash.set(id, 1);
          this.stripBlockedAt = this.time + 1.8;
          this.audio.blocked();
          this.sync();
        }
        return;
      }
      if (res.action === 'select') {
        this.audio.ratchet(false);
        this.stripAnim = { kind: 'out', holeId: res.holeId, at: this.time };
        this.stripSeatAt = 0;
        this.stripShavings(hole);
      } else if (res.action === 'deselect') {
        this.audio.choice();
        // Put back where it came from: it runs down the same thread it just left.
        const back = res.holeId || lifted;
        if (back) this.stripSeat(back, back, STRIP_FEEL.thread);
        else this.stripAnim = null;
      } else if (res.action === 'move') {
        this.stripBlockedAt = 0;
        this.stripSeat(res.from, res.to, STRIP_FEEL.travel + STRIP_FEEL.thread);
        for (const ev of res.events || []) {
          if (ev.type === 'drop') this.audio.plateDrop();
        }
      }
      this.refreshStripHold();
      this.sync();
    } else if (this.stage.id === 'hang' && this.hang) {
      const plate = this.hang.phase === 'bolt' ? this.hang.plate : null;
      const over = plate ? boltAt(plate, this.pointer.x, this.pointer.y) : -1;
      if (over >= 0) this.hangPullBolt(over);
    } else if (this.stage.id === 'wire' && this.wiring) {
      if (!this.wiringShowBoard) return;
      const cell = wiringCellAt(this.pointer.x, this.pointer.y, this.wiring.n);
      if (cell) {
        this.wiringCursor = null;
        this.cycleTerminal(cell[0], cell[1]);
      }
    } else if (this.stage.id === 'wire') {
      const port = this.portAt(this.pointer.x, this.pointer.y);
      if (port) this.wire(port.id);
    } else if (this.stage.id === 'pour') {
      this.fill.burst = Math.max(this.fill.burst, 1 / POUR_RATE);
    }
  }

  /** The other mouse button on the sheet. */
  canvasAltPress() {
    if (this.leaving) return;
    if (this.stage.id === 'weld') {
      this.toggleHood();
    } else if (this.stage.id === 'wire' && this.wiring && this.wiringShowBoard) {
      const cell = wiringCellAt(this.pointer.x, this.pointer.y, this.wiring.n);
      if (cell) this.crossTerminal(cell[0], cell[1]);
    }
  }

  // ---------- Hang & bolt ----------

  /** What the pendant is being told right now, from the keys, a held button, or one assisted nudge. */
  hoistInput() {
    const pulse = this.hoistPulse && this.hoistPulse.until > this.time ? this.hoistPulse.dir : null;
    const on = (dir) => this.hoistKeys[dir] || this.hoistHeld === dir || pulse === dir;
    return { dir: (on('right') ? 1 : 0) - (on('left') ? 1 : 0), chain: (on('down') ? 1 : 0) - (on('up') ? 1 : 0) };
  }

  hangSay(text, tone = '', seconds = 2.8) {
    this.hangNote = { text, tone, until: this.time + seconds };
    this.hangNoteWas = true;
    this.sync();
  }

  /**
   * The three lamps beside the pin button: lit exactly as the gauge under the beam is, from the same
   * HangJob.status(). Touches the page only when a lamp changes, so it can be called every frame.
   */
  syncGate() {
    if (!this.gateEl || !this.hang) return;
    const job = this.hang;
    const hoisting = job.phase === 'hoist';
    const st = job.status();
    const lamps = { aligned: st.aligned, level: st.level, still: st.settled };
    const shown = hoisting ? Object.values(lamps).map((on) => (on ? '1' : '0')).join('') : 'off';
    if (shown === this.gateShown) return;
    this.gateShown = shown;
    const names = this.spec.hang?.gate || {};
    this.gateEl.hidden = !hoisting;
    for (const [id, li] of Object.entries(this.gateRefs)) {
      li.classList.toggle('is-on', hoisting && lamps[id]);
      li.dataset.on = String(hoisting && lamps[id]);
    }
    this.gateEl.classList.toggle('is-ready', hoisting && st.ready);
    const said = Object.keys(this.gateRefs)
      .map((id) => `${names[id] || id}: ${lamps[id] ? names.lit || 'lit' : names.out || 'out'}`).join(', ');
    this.gateEl.setAttribute('aria-label', hoisting ? `${names.heading || ''}. ${said}.` : '');
  }

  /** Pin the sheet where it hangs: on the outline, and still. */
  hangSet() {
    const job = this.hang;
    if (!job || this.leaving || job.phase !== 'hoist') return;
    const cfg = this.spec.hang || {};
    const res = job.set();
    if (res.ok) {
      job.plate.shownAt = this.time;
      this.releaseHoist();
      this.hangPull = null;
      this.hangHover = -1;
      this.hangNote = null;
      this.audio.plateClunk(1.6);
      this.audio.boltSeat();
      this.sync();
    } else if (res.reason === 'far') {
      this.audio.blocked();
      this.hangSay(fillTemplate(cfg.farNote, { distance: Math.max(1, Math.round(res.distance / SIDE.s)) }), 'bad');
    } else if (res.reason === 'swinging') {
      this.audio.blocked();
      this.hangSay(cfg.swingNote, 'bad');
    }
  }

  /** One pull of the wrench on a bolt of the pinned sheet. */
  hangPullBolt(index) {
    const job = this.hang;
    const plate = job?.plate;
    if (!job || this.leaving || job.phase !== 'bolt' || !plate || plate.state !== 'set') return;
    if (!plate.bolts.positions[index]) return;
    if (this.hangPull && this.time - this.hangPull.at < 0.11) return; // the wrench is still on its way round
    const cfg = this.spec.hang || {};
    const res = job.pull(index);
    if (res.ok) {
      this.hangPull = { index, at: this.time, kind: res.torqued ? 'seat' : 'pull' };
      this.hangNote = null;
      this.audio.ratchet(true);
      if (res.torqued) this.audio.boltSeat();
      if (res.done) {
        plate.shownAt = this.time + 0.9;
        this.audio.plateClunk(1.2);
      }
      this.sync();
    } else if (res.reason === 'bind') {
      this.hangPull = { index, at: this.time, kind: 'bind' };
      this.audio.blocked();
      this.hangSay(cfg.bindNote, 'bad');
    }
  }

  /** The way through for a hand that cannot work the hoist: this sheet goes on, recorded as carried. */
  hangFinish() {
    const job = this.hang;
    if (!job || this.leaving || job.isDone()) return;
    const plate = job.plate;
    const res = job.finishCurrent();
    if (!res.ok) return;
    if (plate) plate.shownAt = this.time;
    this.releaseHoist();
    this.hangPull = null;
    this.hangHover = -1;
    this.audio.plateClunk(1.2);
    this.afterHangEvent(res.event, plate);
    this.sync();
  }

  afterHangEvent(event, plate) {
    const cfg = this.spec.hang || {};
    if (!event) return;
    if (event.type === 'next') {
      this.hangPull = null;
      this.hangHover = -1;
      this.hangSay(fillTemplate(cfg.plateDoneNote, { plate: plate?.label || '' }), '', 3.2);
    } else if (event.type === 'done') {
      this.hangNote = null;
      this.audio.seamDone();
      this.sync();
    }
  }

  updateHang(dt) {
    const job = this.hang;
    if (!job) return;
    const plate = job.plate;
    const links = job.rig.linksRun;
    const events = job.step(dt, this.hoistInput());
    // One tick of the ratchet for every link through the hoist.
    if (job.phase === 'hoist' && Math.floor(job.rig.linksRun / 9) !== Math.floor(links / 9)) this.audio.chainLink();
    for (const ev of events) this.afterHangEvent(ev, plate);
    // He walks along under the beam with the pendant, a step behind the trolley.
    const want = Math.max(150, Math.min(900, job.rig.x + 96));
    this.hangManX += (want - this.hangManX) * Math.min(1, dt * 2.6);
    const ready = job.status().ready;
    const noteLive = Boolean(this.hangNote && this.hangNote.until > this.time);
    if (ready !== this.hangReadyWas || noteLive !== this.hangNoteWas) {
      this.hangReadyWas = ready;
      this.hangNoteWas = noteLive;
      this.sync();
    }
    this.syncGate();
  }

  // ---------- Sheet 2: strip ----------

  /** Start a bolt on its way into a hole; the seat (sound, ring, a knock through the frame) lands when it does. */
  stripSeat(from, to, seconds) {
    if (this.reduced) {
      this.stripAnim = null;
      this.stripSeatAt = 0;
      this.audio.boltSeat();
      return;
    }
    // A bolt put straight back skips the trip across the frame.
    const at = from === to ? this.time - STRIP_FEEL.travel : this.time;
    this.stripAnim = { kind: 'in', from, to, at };
    this.stripSeatAt = this.time + seconds;
  }

  /** A few bright curls of thread as a bolt breaks loose. */
  stripShavings(hole) {
    if (!hole || this.reduced) return;
    for (let i = 0; i < 7 && this.particles.length < 320; i++) {
      const angle = -Math.PI * (0.1 + Math.random() * 0.8);
      const speed = 40 + Math.random() * 110;
      this.particles.push({
        kind: 'spark', x: hole.x, y: hole.y,
        vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
        life: 0.22 + Math.random() * 0.3, age: 0, size: 2,
        colour: i % 3 ? '#c4cedc' : '#fff2be',
        floor: hole.y + 22 + Math.random() * 30,
      });
    }
  }

  /** Dust off the floor where a freed panel lands. */
  stripLanding(plate) {
    this.stripShake = Math.max(this.stripShake, 4.5);
    this.audio.plateClunk(2.6);
    if (this.reduced) return;
    const frame = this.strip.frame;
    const x = Math.max(frame.x + 30, Math.min(frame.x + frame.w - 30, plate.x));
    const y = frame.y + frame.h - 6;
    for (let i = 0; i < 18 && this.particles.length < 320; i++) {
      this.particles.push({
        kind: 'dust',
        x: x + (Math.random() - 0.5) * 150, y: y - Math.random() * 8,
        vx: (Math.random() - 0.5) * 90, vy: -(14 + Math.random() * 46),
        life: 0.5 + Math.random() * 0.7, age: 0,
        size: 3 + ((Math.random() * 3) | 0) * 3,
        colour: '#c9cdd1',
      });
    }
  }

  /** Which panels the bolt under the hand (or in it) is holding, and what each does if that bolt goes. */
  refreshStripHold() {
    const board = this.strip;
    const hold = new Map();
    if (board && !board.isWon() && this.stage.id === 'strip') {
      const hover = this.stripHoverHole ? board.holesById.get(this.stripHoverHole) : null;
      const subject = board.selectedHole
        || (hover && hover.bolt && !board.isSwinging() && board.isBoltAccessible(hover.id) ? hover.id : null);
      if (subject) {
        for (const p of board.plates) {
          if (p.state !== 'active' || !p.attached.some((a) => a.hole.id === subject)) continue;
          hold.set(p.id, p.attached.length <= 1 ? 'drops' : p.attached.length === 2 ? 'swings' : 'held');
        }
      }
    }
    const key = [...hold].map(([id, v]) => `${id}:${v}`).join('|');
    this.stripHold = hold;
    if (key === this.stripHoldKey) return false;
    this.stripHoldKey = key;
    return true;
  }

  resetStrip() {
    if (!this.strip || this.leaving) return;
    this.strip.reset();
    this.stripFlash.clear();
    this.stripAnim = null;
    this.stripSeatAt = 0;
    this.stripLanded.clear();
    this.stripBlockedAt = 0;
    this.audio.choice();
    this.sync();
  }

  updateStrip(dt) {
    if (!this.strip) return;
    let needSync = false;
    for (const [id, v] of this.stripFlash.entries()) {
      const next = v - dt * 2.4;
      if (next <= 0) {
        this.stripFlash.delete(id);
        needSync = true;
      } else {
        this.stripFlash.set(id, next);
      }
    }
    if (this.stripBlockedAt && this.time >= this.stripBlockedAt) {
      this.stripBlockedAt = 0;
      needSync = true;
    }
    if (this.stripSeatAt && this.time >= this.stripSeatAt) {
      this.stripSeatAt = 0;
      this.audio.boltSeat();
      this.stripShake = Math.max(this.stripShake, 1.6);
    }
    this.stripShake = this.stripShake > 0.05 ? this.stripShake * Math.exp(-dt * 13) : 0;
    const wasSwinging = this.strip.isSwinging();
    const wasCleared = this.strip.clearedCount();
    const events = this.strip.step(dt);
    for (const ev of events) {
      if (ev.type === 'clunk') {
        this.audio.plateClunk(ev.speed);
        this.stripShake = Math.max(this.stripShake, Math.min(3.2, 0.8 + ev.speed * 0.45));
      } else if (ev.type === 'drop') {
        this.audio.plateDrop();
      }
    }
    // A freed panel is heard, and felt, when it reaches the floor under the frame.
    const floor = this.strip.frame.y + this.strip.frame.h - 20;
    for (const p of this.strip.plates) {
      if (p.state === 'falling' && p.y > floor && !this.stripLanded.has(p.id)) {
        this.stripLanded.add(p.id);
        this.stripLanding(p);
      }
    }
    if (this.refreshStripHold()) needSync = true;
    if (wasSwinging !== this.strip.isSwinging() || wasCleared !== this.strip.clearedCount()) {
      needSync = true;
    }
    if (needSync) this.sync();
  }

  // ---------- Sheet 2: weld ----------

  canWeld(seam) {
    return Boolean(seam) && !seam.complete && (seam.first || !this.firstSeam || this.firstSeam.complete);
  }

  selectSeam(seam) {
    if (!seam) return;
    this.nextCutAt = 0;
    this.weldOverview = false;
    this.offSeam = false;
    this.offSeamWas = false;
    if (this.activeSeam === seam) return;
    this.activeSeam = seam;
    if (this.hoodDown && !seam.complete) {
      this.hoodDown = false;
      this.audio.hoodFlip(false);
    }
    this.particles.length = 0;
    this.travel = null;
    this.sync();
  }

  updateWeld(dt) {
    let pass = null;
    const seam = this.activeSeam;
    // The hood eases down over the eyes; a bare arc whites the whole bay out, and the eye takes a while to
    // come back after it.
    const hooded = Boolean(this.spec.hood);
    this.hood += ((this.hoodDown ? 1 : 0) - this.hood) * Math.min(1, dt * 14);
    const bare = hooded && Boolean(this.arc) && !this.hoodDown;
    this.flash += ((bare ? 1 : 0) - this.flash) * Math.min(1, dt * (bare ? 16 : 1.5));
    if (this.flash < 0.004) this.flash = 0;
    if (bare) this.blindUntil = this.time + 2.4;
    const blind = this.blindUntil > this.time;
    if (blind !== this.blindWas) {
      this.blindWas = blind;
      this.sync();
    }
    if (this.swap > 0) {
      this.swap = Math.max(0, this.swap - dt);
      if (this.swap === 0) this.rod = ROD_SECONDS;
    }

    if (this.canWeld(seam) && this.swap === 0) {
      if (this.heldSeam === seam) {
        pass = { distance: WELD.row * dt, rate: 'even', dist: 0 };
      } else if (this.pointer.down && this.pointer.inside) {
        const minS = Math.max(0, seam.done - WELD.back);
        const maxS = Math.min(seam.len, seam.done + WELD.lead);
        const at = projectOntoWindow(seam.pts, this.pointer.x, this.pointer.y, minS, maxS);
        if (at.dist <= WELD.reach && at.s >= minS && at.s <= maxS) {
          const previous = this.travel || { s: at.s, speed: 0 };
          const speed = previous.speed + (Math.abs(at.s - previous.s) / Math.max(dt, .001) - previous.speed) * Math.min(1, dt * 7);
          this.travel = { s: at.s, speed };
          const rate = speed < 25 ? 'slow' : speed > 186 ? 'fast' : 'even';
          const max = rate === 'fast' ? WELD.trace * .66 : WELD.trace;
          pass = { distance: Math.min(max * dt, Math.max(0, at.s - seam.done) + WELD.creep * dt), rate, dist: at.dist };
        }
      }
    }

    this.offSeam = Boolean(!pass && !this.heldSeam && this.pointer.down && this.pointer.inside && this.canWeld(seam) && this.swap === 0);
    if (this.offSeam) {
      if (this.time >= this.offSeamSoundAt) {
        this.offSeamSoundAt = this.time + 0.22;
        this.audio.offSeamTick();
      }
      if (!this.reduced && Math.random() < dt * 16 && this.particles.length < 320) {
        this.particles.push({
          kind: 'spark', x: this.pointer.x, y: this.pointer.y,
          vx: (Math.random() - 0.5) * 60, vy: -20 - Math.random() * 45,
          life: 0.14 + Math.random() * 0.12, age: 0, size: 1.5, colour: '#f2b01e', floor: this.pointer.y + 18,
        });
      }
    }
    if (this.offSeam !== this.offSeamWas) {
      this.offSeamWas = this.offSeam;
      this.sync();
    }

    const wasArcing = Boolean(this.arc);
    if (!pass) {
      this.arc = null;
      if (this.swap === 0 && !this.pointer.down) this.travel = null;
      this.audio.arc(false);
      if (wasArcing) this.coolTickAt = this.time + .22;
      if (this.coolTickAt && this.time >= this.coolTickAt) {
        this.audio.seamDone();
        this.coolTickAt = 0;
      }
      if (this.nextCutAt && !this.pointer.down && this.time >= this.nextCutAt) {
        this.nextCutAt = 0;
        const next = this.seams.find((candidate) => this.canWeld(candidate));
        if (next) this.selectSeam(next);
        else this.weldOverview = true;
      }
      return;
    }

    const before = seam.done;
    seam.done = Math.min(seam.len, before + pass.distance);
    if (seam.done >= seam.len - WELD.snap) seam.done = seam.len;
    // A bead laid without the hood is laid without seeing the seam; wide weave outside tight tolerance loses fusion.
    const sighted = !this.spec.hood || this.hoodDown;
    const seen = sighted ? 1 : Math.max(0, Math.min(1, Number(this.spec.hood.blindQuality) || 0));
    const precision = pass.dist == null || pass.dist <= WELD.tight ? 1 : 0.74;
    seam.quality += (seam.done - before) * ({ even: 1, slow: .62, fast: .55 }[pass.rate]) * seen * precision;
    const [x, y] = pointAlong(seam.pts, seam.done);
    this.arc = { x, y };
    this.flashAt = { x, y };
    this.audio.arc(true);
    this.layBeads(seam, this.time, sighted ? pass.rate : 'blind');
    if (!this.reduced) this.spark(x, y, dt);
    const row = this.seamRefs?.get(seam.id);
    if (row) row.fill.style.width = `${Math.round((seam.done / seam.len) * 100)}%`;

    this.rod -= dt;
    if (this.rod <= 0) {
      this.swap = ROD_SWAP;
      this.rod = 0;
    }
    if (seam.done >= seam.len) {
      seam.complete = true;
      this.nextCutAt = this.time + 1.5;
      this.heldSeam = null;
      this.sync();
    }
  }

  layBeads(seam, when, rate) {
    while (seam.laid + WELD.bead <= seam.done) {
      seam.laid += WELD.bead;
      const mark = Math.random();
      if (rate === 'fast' && mark < .31) continue;
      const [x, y, angle] = pointAlong(seam.pts, seam.laid);
      if (rate === 'blind') {
        // Laid blind: it wanders off the groove, fat in one place and thin in the next.
        if (mark < .18) continue;
        seam.beads.push({
          x: x + (Math.random() - .5) * 10, y: y + (Math.random() - .5) * 10, angle,
          rate: mark < .6 ? 'slow' : 'fast', mark, at: when,
        });
        continue;
      }
      seam.beads.push({ x, y, angle, rate, mark, at: when });
    }
  }

  toggleHood(force) {
    if (this.leaving || !this.spec.hood) return;
    this.hoodDown = typeof force === 'boolean' ? force : !this.hoodDown;
    this.audio.hoodFlip(this.hoodDown);
    this.sync();
  }

  finishAllWelds() {
    for (const seam of this.seams) {
      if (seam.complete) continue;
      seam.quality += (seam.len - seam.done) * .72;
      seam.done = seam.len;
      seam.complete = true;
      this.layBeads(seam, this.time - 3.4, 'even');
    }
    this.heldSeam = null;
    this.nextCutAt = this.time + .6;
    this.audio.seamDone();
    this.sync();
  }

  spark(x, y, dt) {
    this.sparkDebt = (this.sparkDebt || 0) + dt * 110;
    while (this.sparkDebt >= 1 && this.particles.length < 320) {
      this.sparkDebt -= 1;
      const angle = -Math.PI * (0.08 + Math.random() * 0.84);
      const speed = 70 + Math.random() * 300;
      this.particles.push({
        kind: 'spark', x, y,
        vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
        life: 0.35 + Math.random() * 0.7, age: 0,
        size: Math.random() < 0.25 ? 3 : 2,
        colour: SPARK_COLOURS[(Math.random() * SPARK_COLOURS.length) | 0],
        floor: Math.min(513, y + 62 + Math.random() * 100),
      });
    }
    if (this.sparkDebt > 4) this.sparkDebt = 0;
    this.smokeDebt = (this.smokeDebt || 0) + dt * 23;
    while (this.smokeDebt >= 1 && this.particles.length < 320) {
      this.smokeDebt -= 1;
      this.particles.push({
        kind: 'smoke', x, y, vx: 5 + Math.random() * 30, vy: -38 - Math.random() * 35,
        life: .8 + Math.random() * .6, age: 0, size: 4 + Math.random() * 9,
      });
    }
  }

  // ---------- Sheet 3: pour ----------

  updatePour(dt) {
    const f = this.fill;
    const before = this.bagsIn();
    const holding = this.pourHeld || (this.pointer.down && this.pointer.inside);
    f.pouring = (holding || f.burst > 0) && f.bags < f.need;
    if (f.pouring) {
      f.bags = Math.min(f.need, f.bags + POUR_RATE * dt);
      f.burst = Math.max(0, f.burst - dt);
      if (!this.reduced) this.dust(dt);
    } else {
      f.burst = 0;
    }
    f.cure = f.pouring ? 0 : Math.min(1, (f.cure || 0) + dt * .46);
    f.level += (f.bags / f.need - f.level) * Math.min(1, dt * 5);
    this.audio.pour(f.pouring);
    const now = this.bagsIn();
    if (now !== before) {
      if (Math.floor(now / f.batch) !== Math.floor(before / f.batch) || now >= f.need) this.audio.bagThud();
      this.sync();
    }
  }

  dust(dt) {
    this.dustDebt = (this.dustDebt || 0) + dt * 34;
    const g = POUR_VIEW;
    const surface = g.bottom - (g.bottom - g.top) * this.fill.level;
    while (this.dustDebt >= 1 && this.particles.length < 320) {
      this.dustDebt -= 1;
      const fromTub = Math.random() < 0.35;
      this.particles.push({
        kind: 'dust',
        x: fromTub ? g.tubX + Math.random() * g.tubW : g.cavityX + 8 + Math.random() * (g.cavityW - 16),
        y: fromTub ? g.tubY : surface,
        vx: (Math.random() - 0.5) * 26, vy: -(10 + Math.random() * 34),
        life: 0.9 + Math.random() * 1.1, age: 0,
        size: 2 + ((Math.random() * 3) | 0),
        colour: '#c9cdd1',
      });
    }
  }

  // ---------- Sheet 4: wire ----------

  portAt(x, y) {
    for (const port of this.ports) {
      const [px, py] = PLAN.ports[port.face] || [0, 0];
      if (Math.hypot(x - px, y - py) <= 26) return port;
    }
    return null;
  }

  handleCameraChoice(control) {
    if (this.leaving || this.stage.id !== 'wire') return;
    const { cameraPort, mainPort } = control.dataset;
    const port = this.ports.find(({ id }) => id === (cameraPort || mainPort));
    if (!port) return;
    if (cameraPort && Object.hasOwn(this.spec.cameraTypes, control.value)) {
      port.choice = control.value;
      if (port.wired) this.wire(port.id);
    } else if (mainPort && port.wired) {
      this.mainView = port.id;
      this.sync();
    }
  }

  wiringUnitName(unit) {
    const names = this.spec.wiring?.unitNames || {};
    if (unit.kind === 'circuit') return fillTemplate(names.circuit || '{label}', { label: this.wiringCircuits[unit.index]?.label || '' });
    const n = unit.kind === 'col' ? String.fromCharCode(65 + unit.index) : unit.index + 1;
    return fillTemplate(names[unit.kind] || '{n}', { n });
  }

  wiringSay(text, tone = '', seconds = 5) {
    this.wiringNote = { text, tone, until: this.time + seconds };
    this.wiringNoteWas = true;
    this.sync();
  }

  moveWiringCursor([dr, dc]) {
    const n = this.wiring.n;
    const [r, c] = this.wiringCursor || this.wiringHover || [0, 0];
    const fresh = !this.wiringCursor && !this.wiringHover;
    this.wiringCursor = fresh ? [0, 0] : [Math.max(0, Math.min(n - 1, r + dr)), Math.max(0, Math.min(n - 1, c + dc))];
  }

  /** One click on a terminal: cross it off, then land the lug, then lift it again. */
  cycleTerminal(r, c) {
    const board = this.wiring;
    if (!board || this.leaving || board.isSolved()) return;
    this.wiringHint = null;
    if (board.hasLug(r, c)) {
      board.removeLug(r, c);
      this.wiringNote = null;
      this.audio.choice();
      this.sync();
    } else if (!board.isMarked(r, c)) {
      board.toggleMark(r, c);
      this.audio.choice();
      this.sync();
    } else {
      this.landLug(r, c);
    }
  }

  /** The other mouse button, or X: only ever crosses a terminal off or clears the cross. */
  crossTerminal(r, c) {
    const board = this.wiring;
    if (!board || this.leaving || board.isSolved() || board.hasLug(r, c)) return;
    this.wiringHint = null;
    board.toggleMark(r, c);
    this.audio.choice();
    this.sync();
  }

  landLug(r, c) {
    const board = this.wiring;
    const cfg = this.spec.wiring || {};
    const res = board.placeLug(r, c);
    if (res.ok) {
      this.wiringNote = null;
      this.audio.boltSeat();
      if (res.solved) this.wiringSolved();
      else this.sync();
      return;
    }
    if (res.reason !== 'short') return;
    // Too close to a lug that is already down: it arcs, it does not stay, and it costs a fuse.
    const [or, oc] = res.conflicts[0];
    this.wiringShorts.push({ r, c, at: this.time, conflicts: res.conflicts });
    this.audio.fuse();
    this.wiringSay(fillTemplate(cfg.shortNote?.[res.why], {
      row: r + 1,
      col: String.fromCharCode(65 + c),
      cell: wiringCellName(r, c),
      other: wiringCellName(or, oc),
      circuit: this.wiringCircuits[board.board.grid[r][c]]?.label || '',
    }), 'bad');
  }

  resetWiring() {
    const board = this.wiring;
    if (!board || this.leaving || board.isSolved()) return;
    // The fuses that are gone stay gone, and so does what has been traced.
    const { shorts, hintsUsed } = board;
    board.reset();
    board.shorts = shorts;
    board.hintsUsed = hintsUsed;
    this.wiringHint = null;
    this.wiringNote = null;
    this.audio.choice();
    this.sync();
  }

  /** One step of help, done for him and counted: the board always moves on. */
  wiringHintStep() {
    const board = this.wiring;
    if (!board || this.leaving || board.isSolved()) return;
    const cfg = this.spec.wiring || {};
    const names = cfg.unitNames || {};
    const step = board.hint();
    if (!step) return;
    const name = (cell) => wiringCellName(cell[0], cell[1]);
    const vars = {};
    if (step.unit) vars.unit = this.wiringUnitName(step.unit);
    if (step.line) vars.line = this.wiringUnitName(step.line);
    if (step.technique === 'wrong') {
      board.removeLug(step.lift[0], step.lift[1]);
      vars.cell = name(step.lift);
    } else if (step.technique === 'badmark') {
      board.setMark(step.clear[0], step.clear[1], false);
      vars.cell = name(step.clear);
    } else if (step.place) {
      board.placeLug(step.place[0], step.place[1]);
      vars.cell = name(step.place);
    } else if (step.remove) {
      vars.cell = name(step.remove[0]);
      if (step.circuits) vars.circuits = step.circuits.map((i) => this.wiringCircuits[i]?.label || '').join(', ');
      if (step.lines) {
        const list = step.lines.indexes.map((i) => (step.lines.kind === 'col' ? String.fromCharCode(65 + i) : i + 1)).join(', ');
        vars.lines = fillTemplate(names[step.lines.kind === 'col' ? 'cols' : 'rows'] || '{list}', { list });
      }
    }
    this.wiringHint = { ...step, at: this.time };
    this.audio.choice();
    if (board.isSolved()) {
      this.audio.boltSeat();
      this.wiringSolved();
    } else {
      this.wiringSay(fillTemplate(cfg.hints?.[step.technique], vars), '', 8);
    }
  }

  /** The last lug is down: every camera lead is live, and the monitors come up one after another. */
  wiringSolved() {
    this.wiringSolvedAt = this.time;
    this.wiringNote = null;
    this.wiringHover = null;
    this.wiringCursor = null;
    this.ports.forEach((port, i) => {
      port.wired = true;
      port.type = port.choice;
      port.at = this.time + 1.7 + i * 0.3;
      this.after(1700 + i * 300, () => { if (this.isOpen && !this.leaving) this.audio.relay(i); });
    });
    this.mainView ??= this.mainViewWas ?? this.ports[0]?.id ?? null;
    this.audio.seamDone();
    this.sync();
  }

  updateWire() {
    if (!this.wiring) return;
    // A beat on the finished board, then the box closes and the cameras are what is on the sheet.
    if (this.wiringSolvedAt && this.wiringShowBoard && !this.wiringClosed && this.time - this.wiringSolvedAt > 1.6) {
      this.wiringClosed = true;
      this.wiringShowBoard = false;
      this.sync();
    }
    while (this.wiringShorts.length && this.time - this.wiringShorts[0].at > 1) this.wiringShorts.shift();
    const noteLive = Boolean(this.wiringNote && this.wiringNote.until > this.time);
    if (noteLive !== this.wiringNoteWas) {
      this.wiringNoteWas = noteLive;
      this.sync();
    }
  }

  wire(portId) {
    const port = this.ports.find((p) => p.id === portId);
    if (!port || this.leaving || port.type === port.choice) return;
    if (this.wiring && !this.wiring.isSolved()) return; // the leads are dead until the board is
    port.wired = true;
    port.type = port.choice;
    port.at = this.time;
    this.mainView ??= port.id;
    this.audio.relay(this.ports.indexOf(port));
    this.sync();
  }

  /** Call in a worried friend/specialist to finish the active puzzle stage, costing that friendship. */
  callFriend(stageId) {
    if (this.leaving || this.friendsCalled.has(stageId) || this.stageDone(stageId)) return;
    const fCfg = this.spec.friends || {};
    const roster = fCfg.roster || [];
    const friend = roster.find((f) => f.stage === stageId);
    if (!friend) return;

    this.friendsCalled.add(stageId);
    this.engine.recordBenchBail({ stage: stageId, id: friend.id, fullName: friend.fullName, role: friend.role });

    if (stageId === 'strip' && this.strip) {
      this.strip.selectedHole = null;
      this.stripHoverHole = null;
      this.stripAnim = null;
      this.stripSeatAt = 0;
      for (const p of this.strip.plates) {
        p.state = 'removed';
        p.attached = [];
        p.settled = true;
      }
      this.strip.events = [];
      this.audio.plateDrop();
    } else if (stageId === 'hang' && this.hang) {
      while (!this.hang.isDone()) this.hang.finishCurrent();
      this.releaseHoist();
      this.hangPull = null;
      this.hangHover = -1;
      this.hangNote = null;
      this.audio.plateClunk(1.4);
      this.audio.seamDone();
    } else if (stageId === 'weld') {
      const bq = Number(fCfg.bailedWeldQuality) || 0.85;
      for (const seam of this.seams) {
        if (seam.complete) continue;
        seam.quality += (seam.len - seam.done) * bq;
        seam.done = seam.len;
        seam.complete = true;
        this.layBeads(seam, this.time - 3.4, 'even');
      }
      this.heldSeam = null;
      this.arc = null;
      this.audio.arc(false);
      this.hoodDown = false;
      this.hood = 0;
      this.weldOverview = true;
      this.audio.seamDone();
    } else if (stageId === 'pour') {
      this.pourHeld = false;
      this.fill.burst = 0;
      this.fill.bags = this.fill.need;
      this.fill.level = 1;
      this.fill.cure = 1;
      this.fill.pouring = false;
      this.audio.pour(false);
      this.audio.bagThud();
    } else if (stageId === 'wire') {
      if (this.wiring && !this.wiring.isSolved() && Array.isArray(this.wiring.solution)) {
        this.wiring.lugs = this.wiring.solution.map((c, r) => [r, c]);
        this.wiring.marks = Array.from({ length: this.wiring.n }, () => new Array(this.wiring.n).fill(false));
        this.wiringSolved();
      } else {
        this.ports.forEach((port) => {
          port.wired = true;
          port.type = port.choice;
        });
        this.mainView ??= this.mainViewWas ?? this.ports[0]?.id ?? null;
        this.audio.seamDone();
      }
    }

    this.audio.friendOut();
    this.sync();
    this.showFriendOverlay(friend, roster.length);
  }

  showFriendOverlay(friend, total) {
    this.hideFriendOverlay();
    const fCfg = this.spec.friends || {};
    const stageEl = this.refs?.stage;
    if (!stageEl) return;

    const overlay = el('div', 'ws-friend-overlay');
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', friend.fullName);

    const card = el('div', 'ws-friend-card');
    const portrait = document.createElement('canvas');
    portrait.className = 'ws-friend-portrait';
    portrait.width = 128;
    portrait.height = 128;
    paintFriendPortrait(portrait, friend.look || {});

    const body = el('div', 'ws-friend-body');
    body.append(
      el('div', 'ws-friend-eyebrow', fillTemplate(fCfg.eyebrowTemplate || 'FAVOR CALLED IN · {role}', friend)),
      el('h3', 'ws-friend-name', friend.fullName),
    );
    for (const line of friend.lines || []) body.appendChild(el('p', 'ws-friend-line', line));

    const left = Math.max(0, total - this.friendsCalled.size);
    body.appendChild(el('div', 'ws-friend-lost', fillTemplate(fCfg.lostLine || 'FRIENDSHIP LOST: {fullName}', {
      fullName: friend.fullName,
      left,
      total,
    })));

    const dismiss = el('button', 'ws-btn ws-friend-dismiss', fCfg.dismissLabel || 'Let the side door shut');
    dismiss.type = 'button';
    dismiss.addEventListener('click', () => this.hideFriendOverlay());
    body.appendChild(dismiss);

    card.append(portrait, body);
    overlay.appendChild(card);
    stageEl.appendChild(overlay);
    this.friendOverlay = overlay;
    dismiss.focus({ preventScroll: true });
  }

  hideFriendOverlay() {
    if (this.friendOverlay) this.friendOverlay.remove();
    this.friendOverlay = null;
  }

  // ---------- The strips of label tape ----------

  /** The strips for what is on the bench right now, kept until that changes. The sheet's label says the same in words. */
  keyStrips() {
    const id = keyStripId({
      stage: this.stage.id,
      stripDone: this.stripDone(),
      hangPhase: this.hang ? this.hang.phase : null,
      welding: Boolean(this.activeSeam && !this.weldOverview),
      pourDone: this.bagsIn() >= this.fill.need,
      boardLive: Boolean(this.wiring && this.wiringShowBoard && !this.wiring.isSolved()),
    });
    const bolts = id === 'bolt' ? this.hang.plate?.bolts.positions.length || 0 : 0;
    const tag = `${this.stage.id}|${id}|${bolts}`;
    if (!this.keyStripNow || this.keyStripNow.tag !== tag) {
      const strips = keyStripsFor(this.spec.keys, id, { bolts });
      this.keyStripNow = { tag, id, strips, text: keyStripText(strips) };
      const canvas = this.refs.canvas;
      const label = `${this.stage.label}. ${this.machineName}`;
      canvas.setAttribute('aria-label', strips.length ? `${label}. ${this.keyStripNow.text}` : label);
      canvas.dataset.keys = this.keyStripNow.text;
    }
    return this.keyStripNow;
  }

  /** Stick this sheet's strips where KEY_STRIP_AT has them. `where` is another spot for the same strips. */
  drawKeyStrips(ctx, { where = null, alpha = 1, dy = 0 } = {}) {
    const { id, strips } = this.keyStrips();
    const at = keyStripAt(where || id, { circuits: this.wiringCircuits.length });
    if (!at || !strips.length) return;
    const now = id === 'hoist' && this.hang.status().ready ? ['ready'] : [];
    paintKeyStrips(ctx, { strips, at: dy ? { ...at, y: at.y + dy } : at, alpha, now });
  }

  // ---------- Frame ----------

  tick(now) {
    if (!this.isOpen) return;
    const dt = Math.min(0.05, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    this.time += dt;
    if (!this.leaving) {
      if (this.stage.id === 'strip') this.updateStrip(dt);
      else if (this.stage.id === 'hang') this.updateHang(dt);
      else if (this.stage.id === 'weld') this.updateWeld(dt);
      else if (this.stage.id === 'pour') this.updatePour(dt);
      else if (this.stage.id === 'wire') this.updateWire(dt);
    }
    this.updateStats();
    this.moveParticles(dt);
    this.draw();
    this.raf = requestAnimationFrame(this.frame);
  }

  moveParticles(dt) {
    const keep = [];
    for (const p of this.particles) {
      p.age += dt;
      if (p.age >= p.life) continue;
      if (p.kind === 'spark') {
        p.vy += 900 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.y > p.floor && p.vy > 0) {
          p.y = p.floor;
          p.vy *= -0.38;
          p.vx *= 0.6;
        }
      } else {
        p.vx *= 1 - dt * 1.2;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }
      keep.push(p);
    }
    this.particles = keep;
  }

  resize() {
    const canvas = this.refs.canvas;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width) return;
    const scale = Math.min(2, window.devicePixelRatio || 1) * (rect.width / VIEW_W);
    const w = Math.max(320, Math.round(VIEW_W * scale));
    const h = Math.max(180, Math.round(VIEW_H * scale));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
  }

  // ---------- Hooks for tests ----------

  toClient(x, y) {
    const rect = this.refs.canvas.getBoundingClientRect();
    return { x: rect.left + (x / VIEW_W) * rect.width, y: rect.top + (y / VIEW_H) * rect.height };
  }

  /** Page coordinates along what is left of a seam, for dragging a mouse down it. */
  getSeamTrack(seamId, step = 12) {
    const seam = this.seams.find((s) => s.id === seamId);
    if (!seam) return [];
    const out = [];
    for (let s = seam.done; s < seam.len; s += step) out.push(this.toClient(...pointAlong(seam.pts, s)));
    out.push(this.toClient(...pointAlong(seam.pts, seam.len)));
    return out;
  }

  getPortCenter(portId) {
    const port = this.ports.find((p) => p.id === portId);
    const at = port && PLAN.ports[port.face];
    return at ? this.toClient(at[0], at[1]) : null;
  }

  getStripHoleCenter(holeId) {
    const h = this.strip?.holesById?.get(holeId);
    return h ? this.toClient(h.x, h.y) : null;
  }

  getStripBoard() {
    return this.strip || null;
  }

  getHangJob() {
    return this.hang || null;
  }

  /** Page coordinates of a bolt on the sheet that is pinned right now. */
  getBoltCenter(index) {
    const plate = this.hang?.plate;
    if (!plate || !plate.bolts.positions[index]) return null;
    const [x, y] = boltCenter(plate, index);
    return this.toClient(x, y);
  }

  getWiringBoard() {
    return this.wiring || null;
  }

  /** Page coordinates of a terminal on the junction board. */
  getWiringCellCenter(r, c) {
    if (!this.wiring) return null;
    const [x, y] = wiringCellCenter(r, c, this.wiring.n);
    return this.toClient(x, y);
  }

  snapshot() {
    return {
      open: this.isOpen,
      leaving: this.leaving,
      stage: this.stage.id,
      plow: this.choice.plow,
      armorProfile: this.choice.armorProfile,
      panelsStripped: this.stripShare(),
      strip: this.strip ? this.strip.snapshot() : null,
      stripHold: Object.fromEntries(this.stripHold || []),
      hang: this.hang ? this.hang.snapshot() : null,
      hoodDown: this.hoodDown,
      hood: Math.round(this.hood * 1000) / 1000,
      flash: Math.round(this.flash * 1000) / 1000,
      wiring: this.wiring ? {
        ...this.wiring.snapshot(),
        n: this.wiring.n,
        solved: this.wiring.isSolved(),
        showing: this.wiringShowBoard,
        solution: this.wiring.solution ? this.wiring.solution.slice() : null,
      } : null,
      seams: Object.fromEntries(this.seams.map((s) => [s.id, Math.round((s.done / s.len) * 1000) / 1000])),
      seamsDone: this.seamsDone(),
      bags: this.bagsIn(),
      need: this.fill.need,
      ports: Object.fromEntries(this.ports.map((p) => [p.id, p.wired])),
      cameras: this.ports.map(({ id, type }) => ({ port: id, type })),
      mainView: this.mainView,
      // The strips of label tape showing on this sheet right now.
      keys: { id: this.keyStrips().id, strips: this.keyStrips().strips.map(({ key, does }) => ({ key, does })) },
      arc: Boolean(this.arc),
      offSeam: Boolean(this.offSeam),
      friendsLeft: Math.max(0, (this.spec.friends?.roster?.length || 5) - this.friendsCalled.size),
      friendsCalled: [...this.friendsCalled],
      weldQuality: this.weldShare(),
      mounts: this.mounts.map((m) => m.flag),
      ready: this.ready(),
    };
  }

  // ---------- Drawing ----------

  draw() {
    const ctx = this.ctx;
    const canvas = this.refs.canvas;
    ctx.setTransform(canvas.width / VIEW_W, 0, 0, canvas.height / VIEW_H, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    const id = this.stage.id;
    if (id === 'strip') {
      ctx.drawImage(this.bay, 0, 0, VIEW_W, VIEW_H);
      // A knock goes through the whole frame: a seated bolt a little, a dropped panel a lot.
      const knock = this.reduced ? 0 : this.stripShake;
      ctx.save();
      if (knock > 0.05) {
        ctx.translate(Math.round(Math.sin(this.time * 97) * knock), Math.round(Math.cos(this.time * 71) * knock));
      }
      paintStrip(ctx, {
        board: this.strip,
        accent: this.accent,
        time: this.time,
        reduced: this.reduced,
        hoverHole: this.stripHoverHole,
        flashMap: this.stripFlash,
        anim: this.stripAnim,
        hold: this.stripHold,
      });
      ctx.restore();
      this.drawKeyStrips(ctx);
      this.drawParticles(ctx);
      return;
    }
    if (id === 'hang' && this.hang) {
      this.drawHang(ctx);
      return;
    }
    if (id === 'wire' && this.wiring && this.wiringShowBoard) {
      const cfg = this.spec.wiring || {};
      const board = this.wiring;
      paintWiring(ctx, {
        board,
        circuits: this.wiringCircuits,
        labels: { title: cfg.title, fuses: cfg.fusesLabel, hints: cfg.hintsLabel, closed: cfg.closedLabel, legend: cfg.legend },
        time: this.time,
        reduced: this.reduced,
        hover: this.wiringHover,
        cursor: this.wiringCursor,
        hint: this.wiringHint && this.time - this.wiringHint.at < 7 ? this.wiringHint : null,
        shorts: this.wiringShorts,
        dead: board.isSolved() ? [] : board.deadUnits(),
        solvedAt: this.wiringSolvedAt,
      });
      this.drawKeyStrips(ctx);
      return;
    }
    const real = id === 'weld' ? this.weldOverview || this.activeSeam?.beads.length > 0
      : id === 'pour' ? this.fill.bags > 0
        : id === 'wire' ? this.wiredCount() > 0 : this.specSet;
    if (real) ctx.drawImage(this.bay, 0, 0, VIEW_W, VIEW_H);
    if (id === 'weld' && this.activeSeam && !this.weldOverview) {
      if (!real) {
        this.drawSheet(ctx);
        this.drawLamp(ctx);
      }
      const seam = this.activeSeam;
      const start = pointAlong(seam.pts, seam.done);
      const aim = this.arc ? [this.arc.x, this.arc.y]
        : this.pointer.inside ? [this.pointer.x, this.pointer.y] : start;
      const rod = this.swap > 0
        ? Math.min(1, 2 * (1 - this.swap / ROD_SWAP))
        : this.rod / ROD_SECONDS;
      // The strips are stuck up in the bay, under everything: the hood blacks them out with the rest of it,
      // and a bare arc whites them out with the rest of it. They are never a way to see through either.
      this.drawKeyStrips(ctx);
      if (this.hood > 0.01) {
        // Through the lens the bay is simply not there.
        ctx.fillStyle = `rgba(2, 7, 5, ${0.97 * this.hood})`;
        ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      }
      paintWeld(ctx, {
        seam, tip: { start, point: aim }, rod: 24 + rod * 62,
        exchange: Math.sin(this.swap / ROD_SWAP * Math.PI), hood: this.hood,
        arc: this.arc, offSeam: this.offSeam, particles: this.particles, time: this.time, reduced: this.reduced,
      });
      if (this.flash > 0.004) this.drawFlash(ctx);
      if (this.hood > 0.01) {
        this.drawHoodFrame(ctx);
        // The same strips again on the lip inside the hood, below the glass, where a hand finds the way back up.
        this.drawKeyStrips(ctx, { where: 'hood', alpha: 0.62 * this.hood, dy: (1 - this.hood) * -VIEW_H });
      }
      return;
    }

    if (real && (id === 'spec' || id === 'weld')) {
      this.drawDitherFloorShadow(ctx);
    }

    const rigDef = this.spec.plows?.[this.choice.plow] || {};
    const armorDef = this.spec.armor?.[this.choice.armorProfile] || {};
    const pctx = this.pixCtx;
    if (pctx) {
      pctx.setTransform(1, 0, 0, 1, 0, 0);
      pctx.clearRect(0, 0, PW, PH);
      pctx.setTransform(PW / VIEW_W, 0, 0, PH / VIEW_H, 0, 0);
      pctx.imageSmoothingEnabled = false;
      pctx.lineJoin = 'round';
      pctx.lineCap = 'round';
      if (!real) this.drawSheet(pctx);
      if (id === 'pour') this.drawPourGeometry(pctx, real);
      else if (id === 'wire') this.drawWireGeometry(pctx, real);
      else this.drawProfileGeometry(pctx, real);
      if (!real) this.drawLamp(pctx);
      quantizePixelLayer(pctx, {
        outline: Boolean(real && (id === 'spec' || id === 'weld')),
        ditherAlpha: true,
      });
      ctx.drawImage(this.pixCanvas, 0, 0, VIEW_W, VIEW_H);
    } else {
      if (!real) this.drawSheet(ctx);
      if (id === 'pour') this.drawPourGeometry(ctx, real);
      else if (id === 'wire') this.drawWireGeometry(ctx, real);
      else this.drawProfileGeometry(ctx, real);
      if (!real) this.drawLamp(ctx);
    }

    // Crisp monochrome lettering & tags drawn over the 320x180 pixel raster
    if (id === 'pour') this.drawPourLabels(ctx, real);
    else if (id === 'wire') this.drawWireLabels(ctx);
    else if (!real) this.drawCallouts(ctx, rigDef, armorDef);

    this.drawParticles(ctx);
    if (!real) {
      this.drawNotes(ctx);
      this.drawTitleBlock(ctx);
    }
    this.drawKeyStrips(ctx);
  }

  /** A bare arc: white at the rod, blue toward the walls, and nothing else to be seen. */
  drawFlash(ctx) {
    const f = this.flash;
    const at = this.flashAt || { x: VIEW_W / 2, y: VIEW_H / 2 };
    const reach = 70 + 1150 * f * f;
    const glare = ctx.createRadialGradient(at.x, at.y, 0, at.x, at.y, reach);
    glare.addColorStop(0, `rgba(255, 255, 255, ${Math.min(1, f * 1.7)})`);
    glare.addColorStop(0.42, `rgba(236, 246, 255, ${Math.min(1, f * 1.35)})`);
    glare.addColorStop(0.8, `rgba(158, 200, 255, ${0.88 * f})`);
    glare.addColorStop(1, 'rgba(110, 160, 255, 0)');
    ctx.fillStyle = glare;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    if (!this.arc && f < 0.75) {
      // What it leaves on the eye afterwards.
      const k = Math.min(1, f * 2.2);
      const burn = ctx.createRadialGradient(at.x, at.y, 0, at.x, at.y, 46 + 60 * f);
      burn.addColorStop(0, `rgba(46, 12, 74, ${0.8 * k})`);
      burn.addColorStop(0.6, `rgba(20, 70, 46, ${0.45 * k})`);
      burn.addColorStop(1, 'rgba(20, 70, 46, 0)');
      ctx.fillStyle = burn;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    }
  }

  /** The inside of the hood: black all round, one rectangle of dark glass, coming down from above. */
  drawHoodFrame(ctx) {
    const drop = (1 - this.hood) * -VIEW_H;
    const win = { x: 92, y: 60, w: VIEW_W - 184, h: VIEW_H - 126, r: 22 };
    ctx.save();
    ctx.translate(0, drop);
    ctx.beginPath();
    ctx.rect(0, -VIEW_H, VIEW_W, VIEW_H * 2);
    ctx.moveTo(win.x + win.r, win.y);
    ctx.arcTo(win.x, win.y, win.x, win.y + win.h, win.r);
    ctx.arcTo(win.x, win.y + win.h, win.x + win.w, win.y + win.h, win.r);
    ctx.arcTo(win.x + win.w, win.y + win.h, win.x + win.w, win.y, win.r);
    ctx.arcTo(win.x + win.w, win.y, win.x, win.y, win.r);
    ctx.closePath();
    ctx.fillStyle = '#020403';
    ctx.fill('evenodd');
    ctx.strokeStyle = 'rgba(96, 150, 84, 0.34)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(win.x + win.r, win.y);
    ctx.arcTo(win.x + win.w, win.y, win.x + win.w, win.y + win.h, win.r);
    ctx.arcTo(win.x + win.w, win.y + win.h, win.x, win.y + win.h, win.r);
    ctx.arcTo(win.x, win.y + win.h, win.x, win.y, win.r);
    ctx.arcTo(win.x, win.y, win.x + win.w, win.y, win.r);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  }

  /** Hang & bolt: the bare machine under the beam, the sheet on the hook, and the close-up once it is pinned. */
  drawHang(ctx) {
    const job = this.hang;
    const cfg = this.spec.hang || {};
    ctx.drawImage(this.bay, 0, 0, VIEW_W, VIEW_H);
    this.drawDitherFloorShadow(ctx);
    const pctx = this.pixCtx;
    if (pctx) {
      pctx.setTransform(1, 0, 0, 1, 0, 0);
      pctx.clearRect(0, 0, PW, PH);
      pctx.setTransform(PW / VIEW_W, 0, 0, PH / VIEW_H, 0, 0);
      pctx.imageSmoothingEnabled = false;
      pctx.lineJoin = 'round';
      pctx.lineCap = 'round';
      this.drawProfileGeometry(pctx, true, { bare: true });
      quantizePixelLayer(pctx, { outline: true, ditherAlpha: true });
      ctx.drawImage(this.pixCanvas, 0, 0, VIEW_W, VIEW_H);
    } else {
      this.drawProfileGeometry(ctx, true, { bare: true });
    }
    paintHoist(ctx, {
      job, labels: cfg, time: this.time, reduced: this.reduced,
      input: this.hoistInput(), manX: this.hangManX, look: this.look,
    });
    if (job.phase === 'bolt' && job.plate) {
      paintBolting(ctx, { job, labels: cfg, time: this.time, reduced: this.reduced, hover: this.hangHover, pull: this.hangPull });
    }
    this.drawKeyStrips(ctx);
  }

  drawDitherFloorShadow(ctx) {
    ctx.save();
    ctx.globalAlpha = 0.65;
    ctx.fillStyle = this.ditherShadowPattern || 'rgba(10, 13, 20, 0.5)';
    ctx.beginPath();
    ctx.ellipse(460, FLOOR_Y + 12, 383, 37, -0.025, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  /** General notes, top left: what this sheet uses, as the Materials tab has it. */
  drawNotes(ctx) {
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = `11px ${MONO}`;
    ctx.fillStyle = INK;
    (this.stage.noteLines || []).forEach((line, i) => ctx.fillText(line, 28, 33 + i * 16));
  }

  /** The sheet: dark stock, a faint grid, a border with tick marks. */
  drawSheet(ctx) {
    ctx.fillStyle = '#090e13';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.fillStyle = '#0d1822';
    ctx.fillRect(12, 12, VIEW_W - 24, VIEW_H - 24);
    ctx.lineWidth = 2.6;
    for (let x = 12; x <= VIEW_W - 12; x += 24) {
      ctx.strokeStyle = (x - 12) % 120 === 0 ? 'rgba(130, 180, 205, 0.28)' : 'rgba(130, 180, 205, 0.12)';
      ctx.beginPath();
      ctx.moveTo(x + 0.5, 12);
      ctx.lineTo(x + 0.5, VIEW_H - 12);
      ctx.stroke();
    }
    for (let y = 12; y <= VIEW_H - 12; y += 24) {
      ctx.strokeStyle = (y - 12) % 120 === 0 ? 'rgba(130, 180, 205, 0.28)' : 'rgba(130, 180, 205, 0.12)';
      ctx.beginPath();
      ctx.moveTo(12, y + 0.5);
      ctx.lineTo(VIEW_W - 12, y + 0.5);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(150, 200, 222, 0.72)';
    ctx.lineWidth = 3;
    ctx.strokeRect(12.5, 12.5, VIEW_W - 25, VIEW_H - 25);
  }

  /** One warm bulb over the bench. It lights the top of everything and not much else. */
  drawLamp(ctx) {
    const glow = ctx.createRadialGradient(VIEW_W / 2, 6, 10, VIEW_W / 2, 6, 470);
    glow.addColorStop(0, 'rgba(255, 196, 120, 0.26)');
    glow.addColorStop(0.35, 'rgba(255, 176, 96, 0.09)');
    glow.addColorStop(1, 'rgba(255, 170, 90, 0)');
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.restore();

    const vignette = ctx.createRadialGradient(VIEW_W / 2, 200, 260, VIEW_W / 2, 260, 640);
    vignette.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vignette.addColorStop(1, 'rgba(0, 0, 0, 0.5)');
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);

    ctx.strokeStyle = '#3a3128';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(VIEW_W / 2, 0);
    ctx.lineTo(VIEW_W / 2, 16);
    ctx.stroke();
    ctx.fillStyle = '#2b2f33';
    ctx.beginPath();
    ctx.moveTo(VIEW_W / 2 - 7, 16);
    ctx.lineTo(VIEW_W / 2 + 7, 16);
    ctx.lineTo(VIEW_W / 2 + 22, 30);
    ctx.lineTo(VIEW_W / 2 - 22, 30);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffe6b0';
    ctx.fillRect(VIEW_W / 2 - 6, 30, 12, 5);
  }

  drawTitleBlock(ctx) {
    const spec = this.spec;
    const w = 286;
    const h = 62;
    const x = VIEW_W - 24 - w;
    const y = VIEW_H - 24 - h;
    ctx.fillStyle = '#0c121e';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = cel.cyan;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    ctx.strokeStyle = cel.steelDark;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, y + 21.5);
    ctx.lineTo(x + w, y + 21.5);
    ctx.moveTo(x, y + 42.5);
    ctx.lineTo(x + w, y + 42.5);
    ctx.moveTo(x + 196.5, y + 42.5);
    ctx.lineTo(x + 196.5, y + h);
    ctx.stroke();
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillStyle = cel.steelLight;
    ctx.font = `700 11px ${MONO}`;
    ctx.fillText(String(spec.sheetOwner || '').toUpperCase(), x + 9, y + 11.5);
    ctx.textAlign = 'right';
    ctx.fillText(String(this.lotTag).toUpperCase(), x + w - 9, y + 11.5);
    ctx.textAlign = 'left';
    ctx.fillStyle = cel.edge;
    ctx.font = `700 11.5px ${MONO}`;
    ctx.fillText(clip(ctx, this.machineName.toUpperCase(), w - 18), x + 9, y + 32.5);
    ctx.fillStyle = cel.cyanBright;
    ctx.font = `11px ${MONO}`;
    ctx.fillText(clip(ctx, String(this.stage.label).toUpperCase(), 180), x + 9, y + 52.5);
    ctx.textAlign = 'right';
    ctx.fillText(`${this.stageIndex + 1} / ${this.stages.length}`, x + w - 9, y + 52.5);
    ctx.textAlign = 'left';
  }

  // ---- Sheets 1 and 2: the side profile ----

  drawProfileGeometry(ctx, welding, { bare = false } = {}) {
    const machine = this.machine;
    const spec = this.spec;
    const accent = this.accent;
    const rigDef = spec.plows?.[this.choice.plow] || {};
    const armorDef = spec.armor?.[this.choice.armorProfile] || {};
    const rig = RIGS[rigDef.art] || RIGS[machine.stock] || RIGS.ribs;

    if (!welding) {
      // Slab.
      const slab = ctx.createLinearGradient(0, FLOOR_Y, 0, VIEW_H - 12);
      slab.addColorStop(0, 'rgba(60, 74, 84, 0.5)');
      slab.addColorStop(1, 'rgba(14, 22, 29, 0.2)');
      ctx.fillStyle = slab;
      ctx.fillRect(13, FLOOR_Y, VIEW_W - 26, VIEW_H - 25 - FLOOR_Y);
      ctx.strokeStyle = 'rgba(169, 217, 234, 0.7)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(13, FLOOR_Y + 0.5);
      ctx.lineTo(VIEW_W - 13, FLOOR_Y + 0.5);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(169, 217, 234, 0.2)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = 30; x < VIEW_W - 30; x += 22) {
        ctx.moveTo(x, FLOOR_Y + 14);
        ctx.lineTo(x + 9, FLOOR_Y + 3);
      }
      ctx.stroke();
    }

    ctx.save();
    ctx.translate(SIDE.ox, SIDE.oy);
    ctx.scale(SIDE.s, SIDE.s);

    const looks = {
      body: { stroke: 'rgba(169, 217, 234, 0.52)', w: 0.65, dash: [1.8, 1.4] },
      glass: { stroke: 'rgba(169, 217, 234, 0.52)', w: 0.55, dash: [1.8, 1.4] },
      line: { stroke: INK, w: 0.68 },
      thin: { stroke: 'rgba(169, 217, 234, 0.72)', w: 0.48 },
      dark: { fill: '#0a1218', stroke: INK, w: 0.68 },
      wheel: { stroke: INK, w: 0.6 },
      arm: { stroke: INK, w: 1.15 },
      tool: welding
        ? { fill: '#4a565f', stroke: INK_BRIGHT, w: 0.72 }
        : { fill: hexA(accent, 0.55), stroke: INK_BRIGHT, w: 0.72 },
    };
    const painted = {
      body: { fill: accent, stroke: cel.ink, w: .85 },
      glass: { fill: cel.steelDark, stroke: cel.ink, w: .65 },
      line: { stroke: cel.ink, w: .66 },
      thin: { stroke: cel.steelLight, w: .38 },
      dark: { fill: cel.ink, stroke: cel.steelDark, w: .44 },
      wheel: { fill: cel.steelDark, stroke: cel.ink, w: .84 },
      arm: { stroke: cel.paintDark, w: 3.2 },
      tool: { fill: cel.steel, stroke: cel.ink, w: .9 },
    };
    const surface = welding ? painted : looks;
    const gear = welding ? painted : { ...looks, body: { fill: hexA(accent, .3), stroke: INK, w: .42 } };
    this.paint(ctx, machine.body, surface);
    this.paint(ctx, armParts(machine, machine.mountX), surface);
    this.paint(ctx, machine.gear, gear);

    if (bare) {
      // Stripped and not yet plated: the frame, the running gear and the rig, and nothing over them.
      this.paint(ctx, rig(machine.mountX), surface);
      ctx.restore();
      return;
    }
    this.drawPlate(ctx, welding, armorDef.art);
    if (welding && this.weldOverview) {
      ctx.lineWidth = .55;
      ctx.strokeStyle = cel.steelLight;
      ctx.setLineDash([.85, .45]);
      ctx.stroke(P(shellPath(machine)));
      ctx.beginPath();
      ctx.moveTo(machine.joint + .38, machine.shell.R0[1]);
      ctx.lineTo(machine.joint + .38, machine.shell.RB[1]);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    for (const m of this.mounts) this.drawMount(ctx, m, welding);
    this.paint(ctx, rig(machine.mountX), surface);
    ctx.restore();
  }

  paint(ctx, parts, looks) {
    for (const [key, d] of parts) {
      const look = looks[key] || looks.line;
      const path = P(d);
      if (look.fill) {
        ctx.fillStyle = look.fill;
        ctx.fill(path);
      }
      if (look.stroke) {
        ctx.strokeStyle = look.stroke;
        ctx.lineWidth = look.w;
        ctx.setLineDash(look.dash || []);
        ctx.stroke(path);
      }
    }
    ctx.setLineDash([]);
  }

  /** The plate over the machine. Machine space. */
  drawPlate(ctx, welding, art) {
    const machine = this.machine;
    const { RB, RT, R0, R1, N1 } = machine.shell;
    const shell = P(shellPath(machine));
    const [ex0, , ex1, ey1] = machine.engine;

    if (welding) {
      const steel = ctx.createLinearGradient(0, R0[1], 0, RB[1]);
      steel.addColorStop(0, cel.steelLight);
      steel.addColorStop(.18, cel.steel);
      steel.addColorStop(1, cel.steelDark);
      ctx.fillStyle = steel;
    } else {
      ctx.fillStyle = 'rgba(86, 122, 142, 0.26)';
    }
    ctx.fill(shell);

    ctx.save();
    ctx.clip(shell);
    if (welding) {
      // Mill scale: long faint streaks, the same every frame.
      const rnd = seeded(41);
      ctx.strokeStyle = 'rgba(20, 28, 34, 0.32)';
      ctx.lineWidth = 0.3;
      ctx.beginPath();
      for (let i = 0; i < 26; i++) {
        const y = R0[1] + rnd() * (RB[1] - R0[1]);
        const x = RB[0] + rnd() * (N1[0] - RB[0]);
        ctx.moveTo(x, y);
        ctx.lineTo(x + 6 + rnd() * 22, y);
      }
      ctx.stroke();
    }
    if (art === 'doubled') {
      ctx.strokeStyle = welding ? 'rgba(12, 18, 23, 0.5)' : 'rgba(234, 246, 251, 0.3)';
      ctx.lineWidth = 5.4;
      ctx.stroke(shell);
      ctx.lineWidth = 0.3;
      ctx.strokeStyle = welding ? 'rgba(210, 224, 232, 0.5)' : INK;
      ctx.strokeRect(RB[0] + 7, RT[1] + 4, machine.joint - RB[0] - 14, RB[1] - RT[1] - 12);
    } else if (art === 'louvers') {
      // A vent slot low on the engine bay; the fins themselves stand on the deck (drawn below).
      ctx.strokeStyle = welding ? 'rgba(12, 18, 23, 0.8)' : 'rgba(234, 246, 251, 0.7)';
      ctx.lineWidth = 0.4;
      ctx.strokeRect(ex0 + 2, ey1 - 4.2, ex1 - ex0 - 4, 2.2);
    } else {
      ctx.strokeStyle = welding ? 'rgba(12, 18, 23, 0.5)' : 'rgba(234, 246, 251, 0.34)';
      ctx.lineWidth = 0.34;
      const mid = (R1[1] + RB[1]) / 2 + 6;
      ctx.beginPath();
      ctx.moveTo(RB[0], mid);
      ctx.lineTo(N1[0], mid);
      ctx.moveTo(RB[0], mid + 1.6);
      ctx.lineTo(N1[0], mid + 1.6);
      ctx.stroke();
    }
    ctx.restore();

    if (art === 'louvers') {
      // Louver fins along the engine deck: the one layout that changes the outline.
      const { G1, D1 } = machine.shell;
      ctx.strokeStyle = welding ? '#8996a0' : INK_BRIGHT;
      ctx.lineWidth = 1.05;
      ctx.lineCap = 'butt';
      ctx.beginPath();
      for (let x = G1[0] + 5; x <= D1[0] - 6; x += 3.6) {
        ctx.moveTo(x, D1[1]);
        ctx.lineTo(x + 2.3, D1[1] - 3.7);
      }
      ctx.stroke();
      ctx.lineCap = 'round';
    }

    ctx.strokeStyle = welding ? '#151c21' : INK_BRIGHT;
    ctx.lineWidth = welding ? 0.5 : 0.62;
    ctx.stroke(shell);
    // The joint between the two side sheets.
    ctx.lineWidth = 0.3;
    ctx.beginPath();
    ctx.moveTo(machine.joint, R0[1]);
    ctx.lineTo(machine.joint, RB[1]);
    ctx.stroke();

    // Bolt heads, closer together when the sheets are doubled.
    const pitch = art === 'doubled' ? 6 : 11;
    const outline = [RB, RT, R0, R1, machine.shell.G1, machine.shell.D1, machine.shell.N0, N1, RB];
    const total = polyLength(outline);
    ctx.fillStyle = welding ? 'rgba(14, 20, 25, 0.75)' : 'rgba(234, 246, 251, 0.75)';
    for (let s = pitch / 2; s < total; s += pitch) {
      const [x, y, angle] = pointAlong(outline, s);
      ctx.beginPath();
      ctx.arc(x - Math.sin(angle) * 2.2, y + Math.cos(angle) * 2.2, 0.42, 0, TAU); // just inside the edge
      ctx.fill();
    }
  }

  /** One thing from the house or the shop, where it went. Machine space. */
  drawMount(ctx, mount, welding) {
    const at = this.mountAt(mount.art);
    if (!at) return;
    const [x, y] = at;
    const machine = this.machine;
    const steel = welding ? '#77838c' : 'rgba(205, 222, 232, 0.5)';
    const edge = welding ? '#12181d' : INK_BRIGHT;
    const inside = ['seat', 'tag', 'tube', 'watch'].includes(mount.art);
    if (inside && welding) return; // behind the plate now
    ctx.save();
    ctx.lineWidth = 0.34;
    ctx.strokeStyle = edge;
    if (inside) ctx.setLineDash([1.3, 1]);

    if (mount.art === 'cross') {
      const { R1, G1 } = machine.shell;
      ctx.translate(x, y);
      ctx.rotate(Math.atan2(G1[1] - R1[1], G1[0] - R1[0]));
      ctx.fillStyle = welding ? '#a58a58' : 'rgba(214, 180, 110, 0.7)';
      const cross = P('M-1.3 -4.6H1.3V-1.3H4.6V1.3H1.3V4.6H-1.3V1.3H-4.6V-1.3H-1.3Z');
      ctx.fill(cross);
      ctx.stroke(cross);
    } else if (mount.art === 'skirt') {
      const w = machine.joint - machine.shell.RB[0] - 8;
      ctx.fillStyle = steel;
      ctx.fillRect(x - w / 2, y - 5, w, 9);
      ctx.strokeRect(x - w / 2, y - 5, w, 9);
      ctx.beginPath();
      ctx.arc(x - w / 2 + 6, y - 0.5, 1.7, 0, TAU);
      ctx.stroke();
    } else if (mount.art === 'mufflers') {
      const [ex0, ey0, ex1, ey1] = machine.engine;
      const count = Math.max(1, mount.count || 1);
      const cols = Math.ceil(count / 2);
      const w = (ex1 - ex0 - 4) / cols;
      const h = Math.min(5, (ey1 - ey0 - 6) / 2);
      ctx.fillStyle = steel;
      for (let i = 0; i < count; i++) {
        const px = ex0 + 2 + (i % cols) * w;
        const py = ey0 + 3 + Math.floor(i / cols) * (h + 1.2);
        ctx.fillRect(px, py, w - 0.9, h);
        ctx.strokeRect(px, py, w - 0.9, h);
      }
    } else if (mount.art === 'sign') {
      ctx.fillStyle = steel;
      ctx.fillRect(x - 11, y - 5, 22, 10);
      ctx.strokeRect(x - 11, y - 5, 22, 10);
      ctx.lineWidth = 0.2;
      ctx.beginPath();
      ctx.moveTo(x - 11, y - 5); ctx.lineTo(x + 11, y + 5);
      ctx.moveTo(x + 11, y - 5); ctx.lineTo(x - 11, y + 5);
      ctx.stroke();
    } else if (mount.art === 'skillet') {
      ctx.fillStyle = welding ? '#22292e' : 'rgba(20, 30, 38, 0.8)';
      ctx.fillRect(x + 4.5, y - 0.9, 6, 1.8);
      ctx.strokeRect(x + 4.5, y - 0.9, 6, 1.8);
      ctx.beginPath();
      ctx.arc(x, y, 5.2, 0, TAU);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x, y, 3.9, 0, TAU);
      ctx.stroke();
    } else if (mount.art === 'seat') {
      ctx.strokeStyle = 'rgba(232, 200, 150, 0.9)';
      ctx.stroke(P(`M${x - 8} ${y + 3}H${x + 7}V${y - 1}H${x - 4}L${x - 8} ${y - 14}H${x - 11}L${x - 8} ${y + 3}Z`));
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.moveTo(x - 12, y + 6); ctx.lineTo(x + 10, y + 6);
      ctx.moveTo(x - 12, y + 8); ctx.lineTo(x + 10, y + 8);
      ctx.stroke();
    } else if (mount.art === 'tag') {
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.moveTo(x, y - 4); ctx.lineTo(x, y - 1.5);
      ctx.stroke();
      ctx.fillStyle = '#d9b45a';
      ctx.beginPath();
      ctx.arc(x, y, 1.6, 0, TAU);
      ctx.fill();
      ctx.stroke();
    } else if (mount.art === 'tube') {
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(70, 200, 130, 0.26)';
      ctx.fillRect(x - 4.5, y - 3.6, 9, 7.2);
      ctx.strokeRect(x - 4.5, y - 3.6, 9, 7.2);
      ctx.strokeRect(x - 3.3, y - 2.5, 6.6, 5);
    } else if (mount.art === 'watch') {
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.moveTo(x, y - 4); ctx.lineTo(x, y + 4);
      ctx.stroke();
      ctx.fillStyle = '#e8e2d0';
      ctx.beginPath();
      ctx.arc(x, y, 1.7, 0, TAU);
      ctx.fill();
      ctx.stroke();
    } else if (mount.art === 'reel') {
      const { R0, R1 } = machine.shell;
      ctx.fillStyle = steel;
      ctx.beginPath();
      ctx.arc(x, y, 4.4, 0, TAU);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x, y, 1.5, 0, TAU);
      ctx.stroke();
      ctx.lineWidth = 0.26;
      ctx.setLineDash([2, 1.2]);
      ctx.beginPath();
      ctx.moveTo(x + 4.4, y - 1);
      ctx.lineTo(R0[0] + 8, R0[1] + 3.4);
      ctx.lineTo(R1[0] - 3, R1[1] + 3.4);
      ctx.stroke();
    }
    ctx.restore();
  }

  /** Where each kind of thing goes on this machine. Machine space. */
  mountAt(art) {
    const m = this.machine;
    const { RB, RT, R1, G1 } = m.shell;
    const [cx0, cy0, cx1, cy1] = m.cab;
    const cw = cx1 - cx0;
    const ch = cy1 - cy0;
    switch (art) {
      case 'cross': return [(R1[0] + G1[0]) / 2 - 3.4, (R1[1] + G1[1]) / 2 + 3.6];
      case 'skirt': return [(RB[0] + m.joint) / 2, RB[1] + 5];
      case 'mufflers': return [(m.engine[0] + m.engine[2]) / 2, (m.engine[1] + m.engine[3]) / 2];
      case 'sign': return [cx0 + Math.min(cw * 0.3, 16), cy1 - 9];
      case 'skillet': return [cx0 + cw * 0.74, cy1 - 10];
      case 'seat': return [cx0 + cw * 0.5, cy0 + ch * 0.5];
      case 'tube': return [cx1 - 8, cy0 + 8];
      case 'tag': return [cx1 - 2.5, cy0 + 19];
      case 'watch': return [cx1 - 13, cy0 + 22];
      case 'reel': return [RT[0] + 7, RT[1] + 14];
      default: return null;
    }
  }

  /** Sheet 1 lettering: what was chosen, where the mounted things are, and the length. */
  drawCallouts(ctx, rigDef, armorDef) {
    const machine = this.machine;
    const { R0, R1 } = machine.shell;
    ctx.font = `700 11px ${MONO}`;
    ctx.textBaseline = 'middle';

    const note = (text, anchor, labelAt, align) => {
      const [ax, ay] = toSheet(anchor);
      const [lx, ly] = labelAt;
      ctx.strokeStyle = 'rgba(234, 246, 251, 0.6)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(lx, ly);
      ctx.stroke();
      ctx.fillStyle = INK_BRIGHT;
      ctx.fillRect(ax - 2, ay - 2, 4, 4);
      ctx.textAlign = align;
      const width = ctx.measureText(text).width;
      const tx = align === 'right' ? lx - 5 : align === 'center' ? lx : lx + 5;
      const bx = align === 'right' ? tx - width - 4 : align === 'center' ? tx - width / 2 - 4 : tx - 4;
      ctx.fillStyle = 'rgba(9, 16, 23, 0.86)';
      ctx.fillRect(bx, ly - 9, width + 8, 18);
      ctx.fillStyle = INK_BRIGHT;
      ctx.fillText(text, tx, ly);
    };

    const roofMid = [(R0[0] + R1[0]) / 2, R0[1]];
    const [rx] = toSheet(roofMid);
    note(String(armorDef.name || '').toUpperCase(), roofMid, [rx, 84], 'center');
    const [topDx, topY] = RIG_TOPS[rigDef.art] || RIG_TOPS[machine.stock] || RIG_TOPS.ribs;
    const rigTop = [machine.mountX + topDx, topY];
    const [gx] = toSheet(rigTop);
    note(String(rigDef.name || '').toUpperCase(), rigTop, [Math.min(gx + 30, VIEW_W - 40), 96], 'right');

    // Numbered tags for the things that were carried out here.
    for (const m of this.mounts) {
      const at = this.mountAt(m.art);
      if (!at) continue;
      const [ax, ay] = toSheet(at);
      const [dx, dy] = TAG_OFFSETS[m.art] || [16, -16];
      const tx = ax + dx;
      const ty = ay + dy;
      ctx.strokeStyle = AMBER;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(tx, ty);
      ctx.stroke();
      ctx.fillStyle = '#10161b';
      ctx.beginPath();
      ctx.arc(tx, ty, 9, 0, TAU);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = AMBER;
      ctx.textAlign = 'center';
      ctx.font = `700 11px ${MONO}`;
      ctx.fillText(String(m.n), tx, ty + 0.5);
    }

    this.drawPartsList(ctx, this.mounts);
  }

  /**
   * Parts list, bottom left: tag, piece, and what it used to be. Two columns on sheet 1; `wide` is one
   * column with room for the mount's note.
   */
  drawPartsList(ctx, mounts, top = FLOOR_Y + 30, wide = false) {
    const rows = wide ? mounts.length : Math.ceil(mounts.length / 2);
    ctx.textBaseline = 'middle';
    mounts.forEach((m, i) => {
      const x = 38 + Math.floor(i / rows) * 306;
      const y = top + (i % rows) * 16.5;
      ctx.strokeStyle = AMBER;
      ctx.lineWidth = 1;
      ctx.fillStyle = '#10161b';
      ctx.beginPath();
      ctx.arc(x, y, 7.5, 0, TAU);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = AMBER;
      ctx.font = `700 10px ${MONO}`;
      ctx.textAlign = 'center';
      ctx.fillText(String(m.n), x, y + 0.5);
      ctx.textAlign = 'left';
      ctx.font = `700 10.5px ${MONO}`;
      ctx.fillStyle = INK_BRIGHT;
      const piece = String(m.piece || '').toUpperCase();
      ctx.fillText(piece, x + 14, y);
      const used = ctx.measureText(piece).width;
      ctx.font = `10.5px ${MONO}`;
      ctx.fillStyle = INK;
      const from = [m.from, wide ? m.note : ''].filter(Boolean).join(' · ').toUpperCase();
      ctx.fillText(clip(ctx, ` — ${from}`, (wide ? 560 : 276) - used), x + 14 + used, y);
    });
  }

  // ---- Sheet 2: seams, beads, the arc ----

  drawParticles(ctx) {
    for (const p of this.particles) {
      const left = 1 - p.age / p.life;
      const px = Math.floor(p.x / 3) * 3;
      const py = Math.floor(p.y / 3) * 3;
      const sz = Math.max(3, Math.round((p.size || 3) / 3) * 3);
      ctx.globalAlpha = p.kind === 'spark' ? Math.min(1, left * 1.6) : left * 0.3;
      ctx.fillStyle = p.colour;
      ctx.fillRect(px, py, sz, sz);
    }
    ctx.globalAlpha = 1;
  }

  // ---- Sheet 3: the cutaway ----

  drawPourGeometry(ctx, real) {
    const g = POUR_VIEW;
    const f = this.fill;
    const height = g.bottom - g.top;
    const surface = g.bottom - height * f.level;
    const plate = (x) => {
      if (!real) {
        ctx.strokeStyle = cel.blue;
        ctx.strokeRect(x, g.top - 22, g.plateW, height + 22);
        return;
      }
      const steel = ctx.createLinearGradient(x, 0, x + g.plateW, 0);
      steel.addColorStop(0, cel.steelLight);
      steel.addColorStop(0.5, cel.steel);
      steel.addColorStop(1, cel.steelDark);
      ctx.fillStyle = steel;
      ctx.fillRect(x, g.top - 22, g.plateW, height + 22);
      ctx.strokeStyle = '#11181d';
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 0.5, g.top - 21.5, g.plateW - 1, height + 21);
      // Section hatch.
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, g.top - 22, g.plateW, height + 22);
      ctx.clip();
      ctx.strokeStyle = 'rgba(12, 18, 23, 0.5)';
      ctx.beginPath();
      for (let y = g.top - 40; y < g.bottom + 20; y += 9) {
        ctx.moveTo(x - 2, y + g.plateW + 2);
        ctx.lineTo(x + g.plateW + 2, y);
      }
      ctx.stroke();
      ctx.restore();
    };

    // Sill, then what is in the gap, then the plates either side of it.
    ctx.fillStyle = '#4a565f';
    ctx.fillRect(g.outerX - 8, g.bottom, g.plateW * 2 + g.cavityW + 16, 16);
    ctx.strokeStyle = '#11181d';
    ctx.strokeRect(g.outerX - 7.5, g.bottom + 0.5, g.plateW * 2 + g.cavityW + 15, 15);
    ctx.fillStyle = '#070b0f';
    ctx.fillRect(g.cavityX, g.top - 22, g.cavityW, height + 22);

    if (f.level > 0.002) {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(g.cavityX, g.bottom);
      ctx.lineTo(g.cavityX, surface);
      const wobble = f.pouring && !this.reduced ? 2.4 : 0;
      for (let x = 0; x <= g.cavityW; x += 9) {
        ctx.lineTo(g.cavityX + x, surface + Math.sin(this.time * 9 + x * 0.16) * wobble);
      }
      ctx.lineTo(g.cavityX + g.cavityW, g.bottom);
      ctx.closePath();
      ctx.clip();
      const wet = ctx.createLinearGradient(0, surface, 0, g.bottom);
      wet.addColorStop(0, cel.edge);
      wet.addColorStop(.06, cel.concrete);
      wet.addColorStop(1, cel.wet);
      ctx.fillStyle = wet;
      ctx.fillRect(g.cavityX, g.top - 22, g.cavityW, height + 22);
      ctx.globalAlpha = f.cure || 0;
      ctx.fillStyle = cel.concrete;
      ctx.fillRect(g.cavityX, surface, g.cavityW, g.bottom - surface);
      ctx.globalAlpha = 1;
      // Aggregate: the same stones every frame, uncovered as the level comes up.
      const rnd = seeded(7);
      for (let i = 0; i < 230; i++) {
        const x = g.cavityX + rnd() * g.cavityW;
        const y = g.top + rnd() * height;
        const size = 2 + ((rnd() * 3) | 0);
        ctx.fillStyle = rnd() < 0.5 ? 'rgba(60, 66, 72, 0.55)' : 'rgba(196, 200, 204, 0.5)';
        ctx.fillRect(Math.round(x), Math.round(y), size, size);
      }
      // Batch lines: each six bags leaves a faint seam.
      ctx.strokeStyle = 'rgba(50, 56, 62, 0.5)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let b = f.batch; b < f.need; b += f.batch) {
        const y = Math.round(g.bottom - height * (b / f.need)) + 0.5;
        ctx.moveTo(g.cavityX, y);
        ctx.lineTo(g.cavityX + g.cavityW, y);
      }
      ctx.stroke();
      ctx.restore();
    }

    // Spacers bridge the gap and stay where they were welded.
    for (let i = 1; i <= 3; i++) {
      const y = g.top + (height * i) / 4;
      ctx.fillStyle = '#5d6a73';
      ctx.fillRect(g.cavityX, y - 4, g.cavityW, 8);
      ctx.strokeStyle = '#11181d';
      ctx.lineWidth = 1;
      ctx.strokeRect(g.cavityX + 0.5, y - 3.5, g.cavityW - 1, 7);
      ctx.fillStyle = '#aeb6bd';
      ctx.fillRect(g.cavityX + 1, y - 2, 4, 4);
      ctx.fillRect(g.cavityX + g.cavityW - 5, y - 2, 4, 4);
    }
    plate(g.outerX);
    plate(g.cavityX + g.cavityW);

    // The slab everything stands on.
    ctx.strokeStyle = real ? cel.ink : cel.blue;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(13, g.bottom + 16.5);
    ctx.lineTo(VIEW_W - 13, g.bottom + 16.5);
    ctx.stroke();

    // The tub, on the chain hoist, and its chute.
    ctx.strokeStyle = 'rgba(169, 217, 234, 0.6)';
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(g.tubX + 6, g.tubY - 34);
    ctx.lineTo(g.tubX + g.tubW / 2, 30);
    ctx.lineTo(g.tubX + g.tubW - 6, g.tubY - 34);
    ctx.moveTo(g.tubX + g.tubW / 2, 30);
    ctx.lineTo(g.tubX + g.tubW / 2, 13);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#39434a';
    ctx.fillRect(g.tubX + g.tubW / 2 - 5, 26, 10, 8);
    ctx.fillStyle = '#39434a';
    ctx.strokeStyle = real ? cel.ink : INK;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(g.tubX - 8, g.tubY - 34);
    ctx.lineTo(g.tubX + g.tubW + 8, g.tubY - 34);
    ctx.lineTo(g.tubX + g.tubW - 6, g.tubY + 10);
    ctx.lineTo(g.tubX + 6, g.tubY + 10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#8b9197';
    ctx.fillRect(g.tubX - 2, g.tubY - 30, g.tubW + 4, 8);
    const mouth = [g.cavityX + g.cavityW / 2, g.top - 34];
    ctx.strokeStyle = cel.steel;
    ctx.lineWidth = 12;
    ctx.beginPath();
    ctx.moveTo(g.tubX + 10, g.tubY + 6);
    ctx.lineTo(mouth[0] + 10, mouth[1]);
    ctx.stroke();
    ctx.strokeStyle = real ? cel.ink : INK;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(g.tubX + 10, g.tubY - 1);
    ctx.lineTo(mouth[0] + 8, mouth[1] - 7);
    ctx.moveTo(g.tubX + 12, g.tubY + 13);
    ctx.lineTo(mouth[0] + 12, mouth[1] + 7);
    ctx.stroke();
    if (f.pouring) {
      ctx.fillStyle = '#9da2a8';
      const sway = this.reduced ? 0 : Math.sin(this.time * 21) * 1.5;
      ctx.fillRect(mouth[0] - 5 + sway, mouth[1], 11, Math.max(0, surface - mouth[1]));
      ctx.fillStyle = 'rgba(214, 218, 222, 0.6)';
      ctx.fillRect(mouth[0] - 2 + sway, mouth[1], 3, Math.max(0, surface - mouth[1]));
    }

    // The pallet: one mark per bag, emptied from the top row down.
    const cols = 7;
    const rows = Math.ceil(f.need / cols);
    const poured = this.bagsIn();
    for (let i = 0; i < f.need; i++) {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const x = g.palletX + col * (g.bagW + 4);
      const y = g.palletY + row * (g.bagH + 4);
      const gone = i < poured;
      const own = i < f.own;
      if (gone) {
        ctx.strokeStyle = 'rgba(169, 217, 234, 0.2)';
        ctx.setLineDash([2, 3]);
        ctx.strokeRect(x + 0.5, y + 0.5, g.bagW - 1, g.bagH - 1);
        ctx.setLineDash([]);
        continue;
      }
      ctx.fillStyle = own ? '#8d8572' : '#b9ac8e';
      ctx.fillRect(x, y, g.bagW, g.bagH);
      ctx.fillStyle = own ? '#6f6858' : '#9a8d70';
      ctx.fillRect(x, y + g.bagH - 5, g.bagW, 5);
      ctx.fillStyle = 'rgba(40, 34, 24, 0.55)';
      ctx.fillRect(x + 6, y + 7, g.bagW - 12, 3);
      ctx.fillRect(x + 6, y + 13, g.bagW - 22, 2);
      ctx.strokeStyle = cel.ink;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x + 0.5, y + 0.5, g.bagW - 1, g.bagH - 1);
    }
    const palletW = cols * (g.bagW + 4) - 4;
    const palletBottom = g.palletY + rows * (g.bagH + 4);
    ctx.fillStyle = '#5a4a36';
    ctx.fillRect(g.palletX - 6, palletBottom, palletW + 12, 7);
    ctx.fillRect(g.palletX + 4, palletBottom + 7, 14, 8);
    ctx.fillRect(g.palletX + palletW / 2 - 7, palletBottom + 7, 14, 8);
    ctx.fillRect(g.palletX + palletW - 18, palletBottom + 7, 14, 8);
  }

  drawPourLabels(ctx, real) {
    const g = POUR_VIEW;
    const f = this.fill;
    const fill = this.spec.fill || {};
    const height = g.bottom - g.top;
    const poured = this.bagsIn();

    ctx.font = `700 11px ${MONO}`;
    ctx.textBaseline = 'middle';
    ctx.fillStyle = real ? cel.edge : INK_BRIGHT;
    ctx.strokeStyle = 'rgba(234, 246, 251, 0.6)';
    ctx.lineWidth = 1;
    const label = (text, from, to, align) => {
      ctx.beginPath();
      ctx.moveTo(from[0], from[1]);
      ctx.lineTo(to[0], to[1]);
      ctx.stroke();
      ctx.fillRect(from[0] - 2, from[1] - 2, 4, 4);
      ctx.textAlign = align;
      ctx.fillText(text, to[0] + (align === 'right' ? -6 : 6), to[1]);
    };
    const plateText = String(fill.plateLabel || '').toUpperCase();
    label(`OUTER ${plateText}`, [g.outerX + g.plateW / 2, g.top + 46], [g.outerX - 26, g.top + 20], 'right');
    label(`INNER ${plateText}`, [g.cavityX + g.cavityW + g.plateW / 2, g.bottom - 60], [g.cavityX + g.cavityW + g.plateW + 30, g.bottom - 34], 'left');
    label(String(fill.gapLabel || '').toUpperCase(), [g.cavityX + 20, g.top + height / 4], [g.outerX - 26, g.top + height / 4 + 34], 'right');
    ctx.textAlign = 'left';

    ctx.fillStyle = real ? cel.edge : INK_BRIGHT;
    ctx.font = `700 30px ${MONO}`;
    ctx.textAlign = 'left';
    ctx.fillText(`${poured} / ${f.need}`, g.palletX, g.palletY - 44);
    ctx.font = `700 11px ${MONO}`;
    ctx.fillStyle = INK;
    const batchNow = Math.min(Math.ceil(f.need / f.batch), Math.floor(poured / f.batch) + (poured < f.need ? 1 : 0));
    ctx.fillText(`${String(fill.unit || '').toUpperCase()} · BATCH ${batchNow} / ${Math.ceil(f.need / f.batch)}`, g.palletX, g.palletY - 20);
    if (f.own > 0) {
      const tagged = this.mounts.find((m) => m.art === 'bags');
      if (tagged) {
        const tx = g.palletX - 18;
        const ty = g.palletY + g.bagH / 2;
        ctx.strokeStyle = AMBER;
        ctx.fillStyle = '#10161b';
        ctx.beginPath();
        ctx.arc(tx, ty, 9, 0, TAU);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = AMBER;
        ctx.textAlign = 'center';
        ctx.fillText(String(tagged.n), tx, ty + 0.5);
        ctx.textAlign = 'left';
        this.drawPartsList(ctx, [tagged], g.listY, true);
      }
    }
  }

  // ---- Sheet 4: plan view, ports, monitors ----

  drawWireGeometry(ctx, real) {
    const machine = this.machine;
    const rigDef = this.spec.plows?.[this.choice.plow] || {};
    const h = PLAN.hull;
    ctx.lineWidth = 1.5;

    // Running gear either side, seen from above.
    ctx.fillStyle = '#0a1218';
    ctx.strokeStyle = real ? cel.ink : INK;
    const gear = PLAN.gear[machine.plan] || PLAN.gear.tracks;
    for (const [x, y, w, hh] of gear) {
      ctx.fillRect(x, y, w, hh);
      ctx.strokeRect(x + 0.5, y + 0.5, w - 1, hh - 1);
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, y, w, hh);
      ctx.clip();
      ctx.strokeStyle = 'rgba(169, 217, 234, 0.35)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let tx = x + 6; tx < x + w; tx += 9) {
        ctx.moveTo(tx, y);
        ctx.lineTo(tx, y + hh);
      }
      ctx.stroke();
      ctx.restore();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = real ? cel.ink : INK;
    }
    if (machine.plan === 'backhoe') {
      ctx.fillStyle = hexA(this.accent, 0.3);
      ctx.fillRect(h.x - 84, h.y + h.h / 2 - 9, 84, 18);
      ctx.strokeRect(h.x - 83.5, h.y + h.h / 2 - 8.5, 83, 17);
      ctx.fillRect(h.x - 108, h.y + h.h / 2 - 16, 24, 32);
      ctx.strokeRect(h.x - 107.5, h.y + h.h / 2 - 15.5, 23, 31);
    }

    // The front rig.
    const fx = h.x + h.w;
    ctx.fillStyle = real ? cel.paint : hexA(this.accent, .32);
    ctx.strokeStyle = real ? cel.ink : INK_BRIGHT;
    ctx.beginPath();
    if (rigDef.art === 'wedge') {
      ctx.moveTo(fx + 22, h.y - 26);
      ctx.lineTo(fx + 82, h.y + h.h / 2);
      ctx.lineTo(fx + 22, h.y + h.h + 26);
      ctx.lineTo(fx + 22, h.y + h.h + 12);
      ctx.lineTo(fx + 58, h.y + h.h / 2);
      ctx.lineTo(fx + 22, h.y - 12);
    } else if (rigDef.art === 'scoop') {
      ctx.rect(fx + 22, h.y - 18, 44, h.h + 36);
    } else {
      ctx.moveTo(fx + 22, h.y - 30);
      ctx.quadraticCurveTo(fx + 40, h.y + h.h / 2, fx + 22, h.y + h.h + 30);
      ctx.lineTo(fx + 34, h.y + h.h + 30);
      ctx.quadraticCurveTo(fx + 52, h.y + h.h / 2, fx + 34, h.y - 30);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = real ? cel.ink : INK;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(fx, h.y + 22); ctx.lineTo(fx + 24, h.y + 12);
    ctx.moveTo(fx, h.y + h.h - 22); ctx.lineTo(fx + 24, h.y + h.h - 12);
    ctx.stroke();

    // The plate, from above: two skins and the gap between them.
    const outline = (inset) => {
      const c = 26 - inset * 0.4;
      ctx.beginPath();
      ctx.moveTo(h.x + inset, h.y + inset);
      ctx.lineTo(h.x + h.w - c, h.y + inset);
      ctx.lineTo(h.x + h.w - inset, h.y + c);
      ctx.lineTo(h.x + h.w - inset, h.y + h.h - c);
      ctx.lineTo(h.x + h.w - c, h.y + h.h - inset);
      ctx.lineTo(h.x + inset, h.y + h.h - inset);
      ctx.closePath();
    };
    outline(0);
    ctx.fillStyle = (real ? cel.steel : cel.paper);
    ctx.fill();
    outline(5);
    ctx.fillStyle = (real ? cel.concrete : cel.paper);
    ctx.fill();
    outline(15);
    ctx.fillStyle = (real ? cel.steel : cel.paper);
    ctx.fill();
    outline(20);
    ctx.fillStyle = (real ? cel.steelDark : cel.paper);
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = real ? cel.ink : INK_BRIGHT;
    outline(0);
    ctx.stroke();
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(169, 217, 234, 0.5)';
    outline(20);
    ctx.stroke();

    // The interior hardware begins as marks on the sheet and becomes a seat and junction.
    const junction = [h.x + h.w - 86, h.y + h.h / 2];
    if (real) {
      ctx.fillStyle = cel.holder;
      ctx.strokeStyle = cel.ink;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(h.x + 64.5, h.y + h.h / 2 - 22.5, 50, 45, 7);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = cel.leatherDark;
      ctx.fillRect(h.x + 72, h.y + h.h / 2 - 17, 32, 34);
      ctx.fillStyle = cel.ink;
      ctx.fillRect(junction[0] - 9.5, junction[1] - 30.5, 19, 61);
    } else {
      ctx.strokeStyle = cel.blue;
      ctx.setLineDash([4, 4]);
      ctx.strokeRect(h.x + 64.5, h.y + h.h / 2 - 22.5, 50, 45);
      ctx.strokeRect(junction[0] - 9.5, junction[1] - 30.5, 19, 61);
      outline(29);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    const wiredAll = this.ports.filter((p) => p.wired);
    // Wires first, so the ports sit on top of them.
    for (const port of wiredAll) {
      const [px, py] = PLAN.ports[port.face];
      ctx.strokeStyle = cel.ink;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(px, py);
      if (port.face === 'left' || port.face === 'right') {
        ctx.lineTo(px, junction[1] + (port.face === 'left' ? -16 : 16));
        ctx.lineTo(junction[0], junction[1] + (port.face === 'left' ? -16 : 16));
      } else if (port.face === 'rear') {
        ctx.lineTo(px + 34, py);
        ctx.lineTo(px + 34, junction[1] + 26);
        ctx.lineTo(junction[0], junction[1] + 26);
      } else {
        ctx.lineTo(junction[0], junction[1]);
      }
      ctx.stroke();
      ctx.strokeStyle = cel.paintLight;
      ctx.lineWidth = 1.9;
      ctx.stroke();
    }

    for (const port of this.ports) {
      const [px, py] = PLAN.ports[port.face];
      const across = port.face === 'left' || port.face === 'right';
      const w = across ? 30 : 20;
      const hh = across ? 20 : 30;
      if (port.wired) {
        const camera = this.spec.cameraTypes[port.type];
        ctx.fillStyle = cel.steelDark;
        ctx.strokeStyle = cel.ink;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(px - w / 2, py - hh / 2, w, hh, 4);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = cel.ink;
        ctx.beginPath();
        ctx.arc(px, py, 10, 0, TAU);
        ctx.fill();
        const glass = ctx.createRadialGradient(px - 3, py - 3, 1, px, py, 8);
        glass.addColorStop(0, cel.edge);
        glass.addColorStop(.4, camera.lens);
        glass.addColorStop(1, cel.steelDark);
        ctx.fillStyle = glass;
        ctx.beginPath();
        ctx.arc(px, py, 8, 0, TAU);
        ctx.fill();
        if (port.id === this.mainView) {
          ctx.strokeStyle = cel.paintLight;
          ctx.lineWidth = 2;
          ctx.stroke();
        }
        const [outX, outY] = PLAN.out[port.face];
        const nx = px + (across ? 20 : 0);
        const ny = py + (across ? 0 : 20);
        ctx.strokeStyle = cel.ink;
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(nx - outX * 7, ny - outY * 7);
        ctx.lineTo(nx + outX * 4, ny + outY * 4);
        ctx.stroke();
        ctx.strokeStyle = cel.steelLight;
        ctx.lineWidth = 1.5;
        ctx.stroke();
      } else {
        ctx.strokeStyle = cel.blue;
        ctx.lineWidth = 1.4;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.arc(px, py, 16, 0, TAU);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }

    // The harness out to the rack, and the rack.
    if (wiredAll.length) {
      ctx.strokeStyle = cel.ink;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(junction[0], junction[1] - 30);
      ctx.lineTo(junction[0], h.y - 74);
      ctx.lineTo(PLAN.rack.x - 14, h.y - 74);
      ctx.lineTo(PLAN.rack.x - 14, PLAN.rack.y + 40);
      ctx.lineTo(PLAN.rack.x, PLAN.rack.y + 40);
      ctx.stroke();
    }
    this.ports.forEach((port, i) => this.drawMonitorGeometry(ctx, port, i));
  }

  drawWireLabels(ctx) {
    ctx.font = `700 11px ${MONO}`;
    ctx.fillStyle = INK_BRIGHT;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    for (const port of this.ports) {
      const [px, py] = PLAN.ports[port.face];
      const far = PLAN.label[port.face];
      ctx.fillText(String(port.label).toUpperCase(), px + far[0], py + far[1]);
    }
    ctx.textAlign = 'left';

    const r = PLAN.rack;
    this.ports.forEach((port, index) => {
      const x = r.x + (index % 2) * (r.w + r.gap);
      const y = r.y + Math.floor(index / 2) * (r.h + r.gap + 16);
      const mount = this.mounts.find((m) => m.monitor === port.monitor);
      const phosphor = this.spec.cameraTypes[port.type]?.screen || [141, 174, 178];
      const since = Math.max(0, this.time - port.at);
      const sx = x + 9;
      const sy = y + 8;
      if (port.wired && (since >= 0.34 || this.reduced)) {
        ctx.fillStyle = `rgba(${phosphor[0]}, ${phosphor[1]}, ${phosphor[2]}, 0.95)`;
        ctx.font = `700 9px ${MONO}`;
        ctx.textBaseline = 'top';
        ctx.textAlign = 'left';
        ctx.fillText(fillTemplate(this.spec.monitorLabel, { n: port.monitor }).toUpperCase(), sx + 5, sy + 4);
      }
      ctx.font = `700 10.5px ${MONO}`;
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.fillStyle = port.wired ? INK_BRIGHT : INK;
      const name = `${fillTemplate(this.spec.monitorLabel, { n: port.monitor })} · ${port.label}`.toUpperCase();
      ctx.fillText(name, x, y + r.h + 9);
      if (mount) {
        ctx.strokeStyle = AMBER;
        ctx.fillStyle = '#10161b';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(x + r.w - 9, y + r.h + 9, 8, 0, TAU);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = AMBER;
        ctx.textAlign = 'center';
        ctx.fillText(String(mount.n), x + r.w - 9, y + r.h + 9.5);
        ctx.textAlign = 'left';
      }
    });
    this.drawPartsList(ctx, this.mounts.filter((m) => this.ports.some((port) => port.monitor === m.monitor)), PLAN.listY, true);
  }

  drawMonitorGeometry(ctx, port, index) {
    const r = PLAN.rack;
    const x = r.x + (index % 2) * (r.w + r.gap);
    const y = r.y + Math.floor(index / 2) * (r.h + r.gap + 16);
    const mount = this.mounts.find((m) => m.monitor === port.monitor);
    const phosphor = this.spec.cameraTypes[port.type]?.screen || [141, 174, 178];
    const rgb = (a) => `rgba(${phosphor[0]}, ${phosphor[1]}, ${phosphor[2]}, ${a})`;

    // Case. The one from the living room still has its cabinet.
    ctx.fillStyle = mount ? '#4a3524' : '#22282d';
    ctx.fillRect(x, y, r.w, r.h);
    ctx.strokeStyle = port.id === this.mainView ? cel.paintLight : mount ? cel.leather : cel.steelDark;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x + 0.5, y + 0.5, r.w - 1, r.h - 1);
    const sx = x + 9;
    const sy = y + 8;
    const sw = r.w - (mount ? 34 : 18);
    const sh = r.h - 16;
    ctx.fillStyle = '#05090b';
    ctx.fillRect(sx, sy, sw, sh);
    if (mount) {
      ctx.fillStyle = '#2c2016';
      ctx.fillRect(x + r.w - 20, y + 12, 12, 12);
      ctx.fillRect(x + r.w - 20, y + 30, 12, 12);
      ctx.fillStyle = '#8a6a48';
      for (let ly = y + 52; ly < y + r.h - 10; ly += 5) ctx.fillRect(x + r.w - 20, ly, 12, 2);
    }

    const since = Math.max(0, this.time - port.at);
    ctx.save();
    ctx.beginPath();
    ctx.rect(sx, sy, sw, sh);
    ctx.clip();
    if (!port.wired) {
      // Nothing plugged in: a cold tube and a few stray dots that do not move.
      const rnd = seeded(90 + index);
      ctx.fillStyle = 'rgba(160, 180, 190, 0.16)';
      for (let i = 0; i < 46; i++) ctx.fillRect(sx + ((rnd() * sw) | 0), sy + ((rnd() * sh) | 0), 2, 1);
    } else if (since < 0.34 && !this.reduced) {
      // Warming up: a bright line that opens.
      const open = since / 0.34;
      ctx.fillStyle = rgb(0.95);
      ctx.fillRect(sx, sy + sh / 2 - (sh / 2) * open * open, sw, Math.max(2, sh * open * open));
    } else {
      ctx.fillStyle = rgb(0.1);
      ctx.fillRect(sx, sy, sw, sh);
      ctx.strokeStyle = rgb(0.9);
      ctx.fillStyle = rgb(0.9);
      ctx.lineWidth = 1.5;
      this.drawScene(ctx, port.scene, sx, sy, sw, sh);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
      for (let ly = sy; ly < sy + sh; ly += 3) ctx.fillRect(sx, ly, sw, 1);
      if (!this.reduced) {
        const roll = (this.time * 26 + index * 31) % (sh + 30);
        ctx.fillStyle = rgb(0.1);
        ctx.fillRect(sx, sy + roll - 30, sw, 16);
      }
    }
    ctx.restore();

    ctx.fillStyle = port.wired ? rgb(1) : '#39434a';
    ctx.fillRect(x + r.w - 9, y + r.h - 8, 4, 4);
  }

  /** What a camera sees with the door down: the inside of Bay 2, in a few phosphor lines. */
  drawScene(ctx, scene, x, y, w, h) {
    const floor = y + h * 0.74;
    ctx.beginPath();
    ctx.moveTo(x, floor);
    ctx.lineTo(x + w, floor);
    ctx.stroke();
    if (scene === 'door') {
      ctx.strokeRect(x + w * 0.16, y + h * 0.14, w * 0.68, floor - y - h * 0.14);
      ctx.beginPath();
      for (let ly = y + h * 0.22; ly < floor - 2; ly += 6) {
        ctx.moveTo(x + w * 0.16, ly);
        ctx.lineTo(x + w * 0.84, ly);
      }
      ctx.stroke();
    } else if (scene === 'shelf') {
      ctx.beginPath();
      ctx.moveTo(x + w * 0.1, y + h * 0.3); ctx.lineTo(x + w * 0.9, y + h * 0.3);
      ctx.moveTo(x + w * 0.1, y + h * 0.52); ctx.lineTo(x + w * 0.9, y + h * 0.52);
      ctx.moveTo(x + w * 0.1, y + h * 0.18); ctx.lineTo(x + w * 0.1, floor);
      ctx.moveTo(x + w * 0.9, y + h * 0.18); ctx.lineTo(x + w * 0.9, floor);
      ctx.stroke();
      ctx.fillRect(x + w * 0.2, y + h * 0.38, w * 0.14, h * 0.14);
      ctx.fillRect(x + w * 0.42, y + h * 0.42, w * 0.1, h * 0.1);
      ctx.fillRect(x + w * 0.62, y + h * 0.2, w * 0.16, h * 0.1);
    } else if (scene === 'office') {
      ctx.strokeRect(x + w * 0.56, y + h * 0.24, w * 0.24, floor - y - h * 0.24);
      ctx.fillRect(x + w * 0.74, y + h * 0.5, 3, 3);
      ctx.strokeRect(x + w * 0.16, y + h * 0.3, w * 0.26, h * 0.2);
    } else {
      for (let px = x + w * 0.16; px < x + w * 0.86; px += 12) {
        for (let py = y + h * 0.2; py < floor - 10; py += 11) ctx.fillRect(Math.round(px), Math.round(py), 2, 2);
      }
      ctx.strokeRect(x + w * 0.14, y + h * 0.14, w * 0.74, floor - y - h * 0.2);
    }
  }
}

/** Sheet 1 tag offsets, by art, in sheet pixels from the thing to its numbered tag. */
const TAG_OFFSETS = {
  cross: [26, -30],
  skirt: [0, 30],
  mufflers: [8, -42],
  sign: [-44, 34],
  skillet: [22, 44],
  seat: [-34, -30],
  tube: [-8, -34],
  tag: [36, 12],
  watch: [-30, 26],
  reel: [-34, -8],
};

/** Sheet 3 layout, in sheet pixels. */
const POUR_VIEW = {
  outerX: 232, plateW: 18, cavityX: 250, cavityW: 124,
  top: 150, bottom: 432,
  tubX: 520, tubY: 98, tubW: 96,
  palletX: 584, palletY: 253, bagW: 40, bagH: 26, // six rows put the pallet's feet on the slab
  listY: 478,
};

/** Sheet 4 layout, in sheet pixels. The machine faces right; its left side is up the sheet. */
const PLAN = (() => {
  const hull = { x: 150, y: 196, w: 300, h: 148 };
  const midX = hull.x + hull.w / 2 - 20;
  const midY = hull.y + hull.h / 2;
  return {
    hull,
    ports: {
      front: [hull.x + hull.w - 10, midY],
      rear: [hull.x + 10, midY],
      left: [midX, hull.y + 10],
      right: [midX, hull.y + hull.h - 10],
    },
    out: { front: [1, 0], rear: [-1, 0], left: [0, -1], right: [0, 1] },
    label: { front: [-34, -28], rear: [34, -28], left: [48, 20], right: [48, -20] }, // inside the hull
    gear: {
      tracks: [[hull.x - 14, hull.y - 30, hull.w + 26, 26], [hull.x - 14, hull.y + hull.h + 4, hull.w + 26, 26]],
      wheels: [
        [hull.x + 16, hull.y - 30, 76, 26], [hull.x + hull.w - 100, hull.y - 30, 76, 26],
        [hull.x + 16, hull.y + hull.h + 4, 76, 26], [hull.x + hull.w - 100, hull.y + hull.h + 4, 76, 26],
      ],
      backhoe: [
        [hull.x + 10, hull.y - 32, 84, 28], [hull.x + hull.w - 86, hull.y - 24, 54, 20],
        [hull.x + 10, hull.y + hull.h + 4, 84, 28], [hull.x + hull.w - 86, hull.y + hull.h + 4, 54, 20],
      ],
    },
    rack: { x: 606, y: 118, w: 152, h: 112, gap: 16 },
    listY: 478,
  };
})();

function clip(ctx, text, max) {
  let out = String(text);
  while (out.length > 4 && ctx.measureText(out).width > max) out = `${out.slice(0, -2).trimEnd()}…`;
  return out;
}
