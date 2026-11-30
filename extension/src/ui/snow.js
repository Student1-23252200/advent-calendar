import { prefersReducedMotion } from './dom.js';

/** Gentle background snowfall. Pauses when the tab is hidden; disabled for reduced motion. */
let state = null;

export function setSnow(enabled) {
  if (enabled && !prefersReducedMotion()) start();
  else stop();
}

function start() {
  if (state) return;
  const canvas = document.createElement('canvas');
  canvas.className = 'snow-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.prepend(canvas);
  const ctx = canvas.getContext('2d');
  const flakes = [];
  let w = 0;
  let h = 0;
  function resize() {
    const dpr = window.devicePixelRatio || 1;
    w = innerWidth;
    h = innerHeight;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resize();
  const N = Math.min(80, Math.round((w * h) / 18000));
  for (let i = 0; i < N; i++) {
    flakes.push({ x: Math.random() * w, y: Math.random() * h, r: 1 + Math.random() * 2.6, v: 0.3 + Math.random() * 0.9, d: Math.random() * Math.PI * 2 });
  }
  let raf = 0;
  function frame() {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--snow').trim() || 'rgba(255,255,255,.85)';
    for (const f of flakes) {
      f.y += f.v;
      f.d += 0.01;
      f.x += Math.sin(f.d) * 0.4;
      if (f.y > h + 5) {
        f.y = -5;
        f.x = Math.random() * w;
      }
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fill();
    }
    raf = requestAnimationFrame(frame);
  }
  const onVis = () => {
    cancelAnimationFrame(raf);
    if (!document.hidden) raf = requestAnimationFrame(frame);
  };
  addEventListener('resize', resize);
  document.addEventListener('visibilitychange', onVis);
  raf = requestAnimationFrame(frame);
  state = { canvas, stop: () => {
    cancelAnimationFrame(raf);
    removeEventListener('resize', resize);
    document.removeEventListener('visibilitychange', onVis);
    canvas.remove();
  } };
}

function stop() {
  if (!state) return;
  state.stop();
  state = null;
}
