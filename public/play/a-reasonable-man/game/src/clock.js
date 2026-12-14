// The town clock at the top left of the map: one clock, read by every office in Alder Bend.
// An analog face whose hands sweep (visibly, at night) over a 24-hour digital readout.
// Every rate, duration and label comes from data.clock in data/bureaucracy.json; the engine keeps the time.

import { formatClock24 } from './engine.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

function svg(tag, attrs = {}, parent = null) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
  if (parent) parent.appendChild(node);
  return node;
}

function fill(template, vars) {
  return String(template || '').replace(/\{(\w+)\}/g, (_, k) => (vars[k] !== undefined ? vars[k] : `{${k}}`));
}

export class TownClockView {
  constructor(container, config = {}) {
    this.config = config;
    this.shown = {};

    const root = document.createElement('div');
    root.id = 'town-clock';
    root.className = 'town-clock';
    root.dataset.phase = 'day';
    root.setAttribute('role', 'timer');
    root.setAttribute('aria-label', config.ariaLabel || 'Town clock');

    const face = svg('svg', { viewBox: '0 0 100 100', class: 'town-clock-face', 'aria-hidden': 'true' }, root);
    svg('circle', { cx: 50, cy: 50, r: 46, class: 'tc-rim' }, face);
    svg('circle', { cx: 50, cy: 50, r: 39, class: 'tc-dial' }, face);
    for (let i = 0; i < 12; i++) {
      const major = i % 3 === 0;
      svg('line', {
        x1: 50, y1: major ? 14 : 15.5, x2: 50, y2: major ? 23 : 20,
        class: major ? 'tc-tick tc-tick-major' : 'tc-tick',
        transform: `rotate(${i * 30} 50 50)`,
      }, face);
    }
    // A small sun by day, a crescent moon by night, where the maker's name would be.
    this.sun = svg('g', { class: 'tc-sun' }, face);
    svg('circle', { cx: 50, cy: 67, r: 4.2 }, this.sun);
    for (let i = 0; i < 8; i++) {
      svg('line', { x1: 50, y1: 59.6, x2: 50, y2: 61.4, transform: `rotate(${i * 45} 50 67)` }, this.sun);
    }
    this.moon = svg('path', { class: 'tc-moon', d: 'M 53.6 61.2 A 6.4 6.4 0 1 0 53.6 72.8 A 5 5 0 1 1 53.6 61.2 Z' }, face);
    this.hourHand = svg('line', { x1: 50, y1: 54, x2: 50, y2: 28, class: 'tc-hand tc-hand-hour' }, face);
    this.minuteHand = svg('line', { x1: 50, y1: 56, x2: 50, y2: 16, class: 'tc-hand tc-hand-minute' }, face);
    svg('circle', { cx: 50, cy: 50, r: 3.4, class: 'tc-cap' }, face);

    this.timeEl = document.createElement('div');
    this.timeEl.className = 'town-clock-time';
    this.timeEl.id = 'town-clock-time';
    root.appendChild(this.timeEl);

    this.labelEl = document.createElement('div');
    this.labelEl.className = 'town-clock-label';
    this.labelEl.id = 'town-clock-label';
    root.appendChild(this.labelEl);

    container.appendChild(root);
    this.root = root;
  }

  // Called every time the clock moves (many times a second), so it only touches what has changed.
  render(state, engine) {
    const minute = ((state.minute % 1440) + 1440) % 1440;
    const hourDeg = ((minute / 60) % 12) * 30;
    const minuteDeg = (minute % 60) * 6;
    this.hourHand.setAttribute('transform', `rotate(${hourDeg.toFixed(2)} 50 50)`);
    this.minuteHand.setAttribute('transform', `rotate(${minuteDeg.toFixed(2)} 50 50)`);

    const time = formatClock24(minute);
    if (this.shown.time !== time) {
      this.shown.time = time;
      this.timeEl.textContent = time;
    }

    const night = engine.isNight();
    const phase = night ? 'night' : 'day';
    if (this.shown.phase !== phase) {
      this.shown.phase = phase;
      this.root.dataset.phase = phase;
    }

    const label = fill(night ? this.config.nightLabel : this.config.dayLabel, {
      day: state.day,
      opens: formatClock24(engine.getDayBounds().firstOpen),
    });
    if (this.shown.label !== label) {
      this.shown.label = label;
      this.labelEl.textContent = label;
    }
  }
}
