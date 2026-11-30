/**
 * Progress visualisations as self-contained SVG (explicit colours so they can be serialised for the share card).
 */
import { s } from './dom.js';
import { dayStatus } from '../stats.js';

let uid = 0;
const ORNAMENT_COLORS = ['#C0392B', '#D4AF37', '#2E86C1', '#E75480', '#8E44AD', '#F4F6F7', '#E67E22', '#16A085'];

// 24 ornament slots, listed top → bottom; day 1 gets the bottom-most slot.
const TREE_SLOTS = [
  [100, 60], [88, 80], [112, 80], [76, 91], [100, 90], [124, 91],
  [84, 110], [116, 110], [70, 126], [100, 123], [130, 126], [58, 143], [86, 142], [114, 142], [142, 143],
  [78, 162], [122, 162], [62, 179], [100, 176], [138, 179], [48, 198], [80, 197], [120, 197], [152, 198],
].reverse();

function starPath(cx, cy, r1, r2) {
  const pts = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? r2 : r1;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    pts.push(`${(cx + Math.cos(a) * r).toFixed(1)},${(cy + Math.sin(a) * r).toFixed(1)}`);
  }
  return pts.join(' ');
}

/**
 * @param {object} season
 * @param {number} uptoDay last day that has passed (0..24)
 * @param {{starLit?: boolean, animateDay?: number, title?: string}} opts
 */
export function renderTree(season, uptoDay, { starLit = false, animateDay = 0, title = '' } = {}) {
  const id = `t${++uid}`;
  const svg = s('svg', { viewBox: '0 0 200 240', class: 'viz viz-tree', role: 'img', 'aria-label': title, xmlns: 'http://www.w3.org/2000/svg' });
  svg.append(
    s('defs', {},
      s('radialGradient', { id: `${id}g`, cx: '35%', cy: '30%', r: '70%' },
        s('stop', { offset: '0%', 'stop-color': '#ffffff', 'stop-opacity': '0.9' }),
        s('stop', { offset: '35%', 'stop-color': '#ffffff', 'stop-opacity': '0' })),
      s('filter', { id: `${id}glow`, x: '-50%', y: '-50%', width: '200%', height: '200%' },
        s('feGaussianBlur', { stdDeviation: '3', result: 'b' }),
        s('feMerge', {}, s('feMergeNode', { in: 'b' }), s('feMergeNode', { in: 'SourceGraphic' })))),
    s('ellipse', { cx: 100, cy: 228, rx: 70, ry: 7, fill: '#000', opacity: '0.08' }),
    s('rect', { x: 89, y: 206, width: 22, height: 22, rx: 3, fill: '#7B4A2A' }),
    s('polygon', { points: '100,112 26,212 174,212', fill: '#1F7A43' }),
    s('polygon', { points: '100,66 42,152 158,152', fill: '#238B4B' }),
    s('polygon', { points: '100,30 58,98 142,98', fill: '#2A9D58' }),
    // garlands
    s('path', { d: 'M66 88 Q100 104 134 86', stroke: '#E9C46A', 'stroke-width': 2, fill: 'none', opacity: '0.8' }),
    s('path', { d: 'M52 140 Q100 162 148 138', stroke: '#E9C46A', 'stroke-width': 2, fill: 'none', opacity: '0.8' }),
    s('path', { d: 'M38 196 Q100 220 162 194', stroke: '#E9C46A', 'stroke-width': 2, fill: 'none', opacity: '0.8' }),
  );
  TREE_SLOTS.forEach(([x, y], i) => {
    const day = i + 1;
    const st = day <= uptoDay ? dayStatus(season, day) : null;
    const color = ORNAMENT_COLORS[(day * 5) % ORNAMENT_COLORS.length];
    if (st && (st.complete || st.partial)) {
      const r = st.complete ? 7 : 4.5;
      const g = s('g', { class: `ornament${day === animateDay ? ' pop' : ''}`, opacity: st.complete ? 1 : 0.75, style: `transform-origin:${x}px ${y}px` },
        s('rect', { x: x - 2, y: y - r - 3, width: 4, height: 3, fill: '#D4AF37' }),
        s('circle', { cx: x, cy: y, r, fill: color, stroke: 'rgba(0,0,0,.15)', 'stroke-width': 0.6 }),
        s('circle', { cx: x, cy: y, r, fill: `url(#${id}g)` }));
      svg.append(g);
    } else {
      svg.append(s('circle', { cx: x, cy: y, r: 2, fill: '#ffffff', opacity: day <= uptoDay ? 0.35 : 0.18 }));
    }
  });
  svg.append(
    s('polygon', {
      points: starPath(100, 26, 15, 6.5),
      fill: starLit ? '#FFD54A' : '#CDBE8F',
      stroke: starLit ? '#F5B700' : 'none',
      'stroke-width': 1,
      opacity: starLit ? 1 : 0.55,
      filter: starLit ? `url(#${id}glow)` : null,
      class: starLit ? 'star-lit' : '',
    }),
  );
  return svg;
}

/**
 * Advent wreath: 4 candles (purple, purple, rose, purple) + 24 berries for completed days.
 * @param {number} candles number of lit candles (0..4)
 */
export function renderWreath(season, uptoDay, { candles = 0, animateDay = 0, title = '' } = {}) {
  const id = `w${++uid}`;
  const cx = 110;
  const cy = 150;
  const rx = 84;
  const ry = 34;
  const svg = s('svg', { viewBox: '0 0 220 210', class: 'viz viz-wreath', role: 'img', 'aria-label': title, xmlns: 'http://www.w3.org/2000/svg' });
  svg.append(
    s('defs', {},
      s('radialGradient', { id: `${id}f`, cx: '50%', cy: '70%', r: '60%' },
        s('stop', { offset: '0%', 'stop-color': '#FFF7C2' }),
        s('stop', { offset: '55%', 'stop-color': '#FFC93C' }),
        s('stop', { offset: '100%', 'stop-color': '#FF7A00', 'stop-opacity': '0.9' })),
      s('radialGradient', { id: `${id}h`, cx: '50%', cy: '50%', r: '50%' },
        s('stop', { offset: '0%', 'stop-color': '#FFD54A', 'stop-opacity': '0.55' }),
        s('stop', { offset: '100%', 'stop-color': '#FFD54A', 'stop-opacity': '0' }))),
    s('ellipse', { cx, cy: cy + ry + 6, rx: rx + 6, ry: 8, fill: '#000', opacity: '0.07' }),
  );
  // candle positions: 1 front-left, 2 back-left, 3 back-right (rose), 4 front-right
  const candleDefs = [
    { x: 64, y: 158, color: '#6C3483', n: 1 },
    { x: 78, y: 128, color: '#6C3483', n: 2 },
    { x: 142, y: 128, color: '#E39BBF', n: 3 },
    { x: 156, y: 158, color: '#6C3483', n: 4 },
  ];
  const leaves = s('g', {});
  const back = s('g', {});
  const front = s('g', {});
  // greenery
  for (let i = 0; i < 64; i++) {
    const a = (i / 64) * Math.PI * 2;
    const x = cx + Math.cos(a) * rx;
    const y = cy + Math.sin(a) * ry;
    const rot = (a * 180) / Math.PI + 90 + (i % 2 ? 25 : -25);
    const fill = ['#1B5E35', '#237A43', '#2E8B57', '#1F6E3D'][i % 4];
    leaves.append(s('ellipse', { cx: x.toFixed(1), cy: y.toFixed(1), rx: 15, ry: 6, fill, transform: `rotate(${rot.toFixed(0)} ${x.toFixed(1)} ${y.toFixed(1)})` }));
  }
  // berries for days
  for (let d = 1; d <= 24; d++) {
    const a = Math.PI / 2 + ((d - 1) / 24) * Math.PI * 2;
    const x = cx + Math.cos(a) * (rx - 2);
    const y = cy + Math.sin(a) * (ry - 1);
    const st = d <= uptoDay ? dayStatus(season, d) : null;
    if (st && (st.complete || st.partial)) {
      const r = st.complete ? 4.6 : 3;
      (y > cy ? front : back).append(
        s('g', { class: `berry${d === animateDay ? ' pop' : ''}`, style: `transform-origin:${x.toFixed(1)}px ${y.toFixed(1)}px` },
          s('circle', { cx: x.toFixed(1), cy: y.toFixed(1), r, fill: '#C0392B', opacity: st.complete ? 1 : 0.7 }),
          s('circle', { cx: (x - 1.3).toFixed(1), cy: (y - 1.3).toFixed(1), r: r / 3, fill: '#fff', opacity: 0.7 })),
      );
    }
  }
  const candle = ({ x, y, color, n }) => {
    const lit = n <= candles;
    const hgt = 52;
    const g = s('g', { class: `candle${lit ? ' lit' : ''}` },
      s('rect', { x: x - 8, y: y - hgt, width: 16, height: hgt, rx: 3, fill: color }),
      s('rect', { x: x - 8, y: y - hgt, width: 5, height: hgt, rx: 2, fill: '#fff', opacity: 0.18 }),
      s('line', { x1: x, y1: y - hgt, x2: x, y2: y - hgt - 6, stroke: '#3b2a1a', 'stroke-width': 1.6 }));
    if (lit) {
      g.append(
        s('circle', { cx: x, cy: y - hgt - 12, r: 18, fill: `url(#${id}h)` }),
        s('path', { class: 'flame', d: `M${x} ${y - hgt - 24} C ${x + 7} ${y - hgt - 14}, ${x + 5} ${y - hgt - 5}, ${x} ${y - hgt - 4} C ${x - 5} ${y - hgt - 5}, ${x - 7} ${y - hgt - 14}, ${x} ${y - hgt - 24} Z`, fill: `url(#${id}f)`, style: `transform-origin:${x}px ${y - hgt - 4}px` }),
      );
    }
    return g;
  };
  svg.append(back);
  candleDefs.filter((c) => c.y < cy).forEach((c) => svg.append(candle(c)));
  svg.append(leaves, front);
  candleDefs.filter((c) => c.y >= cy).forEach((c) => svg.append(candle(c)));
  return svg;
}

/** Serialise an SVG element to a data URL (for canvas drawing). */
export function svgToDataUrl(svg) {
  const xml = new XMLSerializer().serializeToString(svg);
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(xml)}`;
}
