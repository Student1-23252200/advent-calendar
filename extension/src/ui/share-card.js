/**
 * Share card (PNG 1080×1350) rendered on canvas. No external resources → canvas stays untainted.
 */
import { svgToDataUrl } from './viz.js';

const W = 1080;
const H = 1350;

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function fitText(ctx, text, maxWidth, font, startSize, minSize = 20) {
  let size = startSize;
  do {
    ctx.font = font.replace('{s}', size);
    if (ctx.measureText(text).width <= maxWidth) break;
    size -= 2;
  } while (size > minSize);
  return size;
}

function ellipsize(ctx, text, maxWidth) {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(t + '…').width > maxWidth) t = t.slice(0, -1);
  return t + '…';
}

/**
 * @param {object} p
 * @param {'cream'|'night'} p.theme
 * @param {SVGElement} p.vizSvg
 * @param {object} p.text  localized strings { title, year, headline, sub, stats: [{label, value}], footer, name }
 * @param {Array<{emoji,text,rate}>} p.resolutions
 */
export async function renderShareCard({ theme = 'cream', vizSvg, text, resolutions = [] }) {
  await Promise.all([
    document.fonts.load('80px "Berkshire Swash"'),
    document.fonts.load('700 80px "Playfair Display"'),
    document.fonts.load('400 30px Inter'),
    document.fonts.load('700 30px Inter'),
  ]).catch(() => {});
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');
  const night = theme === 'night';
  const colors = night
    ? { bg1: '#0E1A33', bg2: '#1C2E55', card: 'rgba(255,255,255,0.06)', text: '#F6EFD9', muted: '#C9BFA3', accent: '#E8C468', red: '#F07167' }
    : { bg1: '#FBF5E9', bg2: '#F1E4C8', card: 'rgba(255,255,255,0.75)', text: '#3A2A1E', muted: '#7A6650', accent: '#B8862B', red: '#B83227' };

  // background
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, colors.bg1);
  g.addColorStop(1, colors.bg2);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  // stars / snow
  const rnd = (() => { let a = 7; return () => ((a = (a * 16807) % 2147483647) / 2147483647); })();
  for (let i = 0; i < 70; i++) {
    ctx.globalAlpha = 0.15 + rnd() * 0.35;
    ctx.fillStyle = night ? '#ffffff' : colors.accent;
    ctx.beginPath();
    ctx.arc(rnd() * W, rnd() * H, 1.5 + rnd() * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  // border
  ctx.strokeStyle = colors.accent;
  ctx.lineWidth = 4;
  roundRect(ctx, 30, 30, W - 60, H - 60, 36);
  ctx.stroke();
  ctx.lineWidth = 1.5;
  roundRect(ctx, 44, 44, W - 88, H - 88, 28);
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  // title
  ctx.fillStyle = colors.red;
  const ts = fitText(ctx, text.title, W - 180, '{s}px "Berkshire Swash", serif', 76);
  ctx.font = `${ts}px "Berkshire Swash", serif`;
  ctx.fillText(text.title, W / 2, 150);
  ctx.fillStyle = colors.muted;
  ctx.font = '600 30px Inter, sans-serif';
  ctx.fillText(text.year, W / 2, 198);

  // viz
  if (vizSvg) {
    try {
      const img = await loadImage(svgToDataUrl(vizSvg));
      const ratio = img.height / img.width || 1.2;
      const maxH = 500;
      let vw = 520;
      let vh = vw * ratio;
      if (vh > maxH) {
        vh = maxH;
        vw = vh / ratio;
      }
      ctx.drawImage(img, W / 2 - vw / 2, 230 + (maxH - vh) / 2, vw, vh);
    } catch {
      /* ignore */
    }
  }

  // headline
  let y = 815;
  ctx.fillStyle = colors.text;
  const hs = fitText(ctx, text.headline, W - 160, '700 {s}px "Playfair Display", serif', 64, 34);
  ctx.font = `700 ${hs}px "Playfair Display", serif`;
  ctx.fillText(text.headline, W / 2, y);
  y += 52;
  ctx.fillStyle = colors.muted;
  ctx.font = '400 30px Inter, sans-serif';
  ctx.fillText(ellipsize(ctx, text.sub, W - 160), W / 2, y);

  // stats
  y += 40;
  const n = text.stats.length;
  const boxW = (W - 160 - (n - 1) * 20) / n;
  text.stats.forEach((st, i) => {
    const x = 80 + i * (boxW + 20);
    ctx.fillStyle = colors.card;
    roundRect(ctx, x, y, boxW, 130, 22);
    ctx.fill();
    ctx.fillStyle = colors.accent;
    ctx.font = '700 52px "Playfair Display", serif';
    ctx.fillText(st.value, x + boxW / 2, y + 66);
    ctx.fillStyle = colors.muted;
    ctx.font = '600 22px Inter, sans-serif';
    ctx.fillText(ellipsize(ctx, st.label, boxW - 20), x + boxW / 2, y + 104);
  });

  // resolutions
  y += 200;
  ctx.textAlign = 'left';
  const list = resolutions.slice(0, 4);
  const colW = (W - 160) / 2;
  list.forEach((r, i) => {
    const x = 80 + (i % 2) * colW;
    const yy = y + Math.floor(i / 2) * 58;
    ctx.fillStyle = colors.text;
    ctx.font = '400 32px Inter, sans-serif';
    const pct = r.rate == null ? '' : ` ${Math.round(r.rate * 100)}%`;
    ctx.fillText(ellipsize(ctx, `${r.emoji} ${r.text}`, colW - 110), x, yy);
    ctx.fillStyle = colors.accent;
    ctx.font = '700 28px Inter, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(pct, x + colW - 24, yy);
    ctx.textAlign = 'left';
  });

  // footer
  ctx.textAlign = 'center';
  ctx.fillStyle = colors.muted;
  ctx.font = '600 24px Inter, sans-serif';
  if (text.name) {
    ctx.fillStyle = colors.text;
    ctx.font = '700 30px Inter, sans-serif';
    ctx.fillText(text.name, W / 2, H - 120);
    ctx.fillStyle = colors.muted;
    ctx.font = '600 24px Inter, sans-serif';
  }
  ctx.fillText(text.footer, W / 2, H - 78);
  return c;
}

export function canvasToBlob(canvas) {
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
}
