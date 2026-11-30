/**
 * Main app (full tab). Controller + views.
 */
import { getSettings, saveSettings, getSeason, hasSeason, onStorageChange, migrateLegacy, getLegacyArchive, saveSeason, updateSeason, exportAll, importAll, resetSeason, newId, seasonKey } from './src/storage.js';
import { getSeasonContext, isDayUnlocked, shuffledDays, dateOfDay, litCandles, parseIsoDate, isoDate } from './src/season.js';
import { dayStatus, isChecked, resolutionsForDay, summary, resolutionStats } from './src/stats.js';
import { initI18n, t, plural, applyI18n, getLang, formatDate, formatPercent } from './src/i18n.js';
import { loadContent, entryForDay } from './src/content.js';
import { toggleCheck, addResolution, editResolution, moveResolution, deleteResolutionHard, markDoorOpened } from './src/actions.js';
import { COLORS, EMOJIS, TEMPLATES, MAX_RESOLUTIONS, SEASON, supportUrl, storeUrl, PRIVACY_URL } from './src/config.js';
import { h, s, add, clear, $, prefersReducedMotion } from './src/ui/dom.js';
import { toast, openModal, confirmDialog } from './src/ui/overlay.js';
import { confetti } from './src/ui/confetti.js';
import { setSnow } from './src/ui/snow.js';
import { setSound, playChime, playTick, playDoor } from './src/ui/sound.js';
import { renderTree, renderWreath } from './src/ui/viz.js';
import { renderShareCard, canvasToBlob } from './src/ui/share-card.js';

const app = {
  settings: null,
  ctx: null,
  season: null,
  content: null,
  showDetails: false,
  modalRefreshers: new Set(),
  animateDay: 0,
};

/* ------------------------------------------------------------------ */
/* Boot                                                                 */
/* ------------------------------------------------------------------ */

function isDevBuild() {
  try {
    return !('update_url' in chrome.runtime.getManifest());
  } catch {
    return true;
  }
}

function now() {
  const p = new URLSearchParams(location.search).get('date');
  if (p && isDevBuild()) {
    const d = parseIsoDate(p);
    if (d) {
      const n = new Date();
      d.setHours(n.getHours(), n.getMinutes());
      return d;
    }
  }
  return new Date();
}

async function boot() {
  await migrateLegacy();
  app.settings = await getSettings();
  await initI18n(app.settings.language);
  applyAppearance();
  app.ctx = getSeasonContext(now());
  app.season = await getSeason(app.ctx.seasonYear);
  await reloadContent();
  applyI18n();
  document.title = t('appTitle');
  bindStatic();
  render();
  await route();

  onStorageChange(async (changes) => {
    const sk = seasonKey(app.ctx.seasonYear);
    let dirty = false;
    if (changes.settings) {
      const prev = app.settings;
      app.settings = await getSettings();
      if (prev.language !== app.settings.language) {
        await initI18n(app.settings.language);
        applyI18n();
      }
      if (prev.language !== app.settings.language || prev.mode !== app.settings.mode) await reloadContent();
      applyAppearance();
      dirty = true;
    }
    if (changes[sk]) {
      const next = await getSeason(app.ctx.seasonYear);
      if (JSON.stringify(next) !== JSON.stringify(app.season)) {
        app.season = next;
        dirty = true;
      }
    }
    if (dirty) refresh();
  });

  // midnight / day change
  const tick = async () => {
    const c = getSeasonContext(now());
    if (c.todayIso !== app.ctx.todayIso) {
      app.ctx = c;
      app.season = await getSeason(c.seasonYear);
      refresh();
    }
  };
  setInterval(tick, 60000);
  document.addEventListener('visibilitychange', () => !document.hidden && tick());
}

async function reloadContent() {
  try {
    app.content = await loadContent(getLang(), app.settings.mode);
  } catch {
    app.content = null;
  }
}

function applyAppearance() {
  const st = app.settings;
  const dark = st.theme === 'night' || (st.theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'night' : 'cream';
  document.documentElement.dataset.mode = st.mode;
  setSnow(st.snow);
  setSound(st.sound);
}

function refresh() {
  render();
  app.modalRefreshers.forEach((fn) => fn());
}

async function route() {
  const st = app.settings;
  const hash = location.hash.replace('#', '');
  if (st.legacyPending) return openOnboarding('whatsnew');
  if (!st.onboardingDone || hash === 'welcome') return openOnboarding('welcome');
  if (app.ctx.phase !== 'off' && app.season.resolutions.length === 0 && st.lastSeasonPrompt !== app.ctx.seasonYear && (await hasSeason(app.ctx.seasonYear - 1))) {
    await saveSettings({ lastSeasonPrompt: app.ctx.seasonYear });
    return openOnboarding('newSeason');
  }
  if (handleHash()) return;
  if (app.ctx.phase === 'after' && !app.season.finaleSeen && app.season.resolutions.length) openFinale();
}

/** Deep links from the popup / notifications. Returns true when something was opened. */
function handleHash() {
  const hash = location.hash.replace('#', '');
  if (!hash) return false;
  history.replaceState(null, '', location.pathname + location.search);
  if (hash === 'today-door' && app.ctx.phase === 'active') openDoor(app.ctx.dayIndex);
  else if (hash === 'settings') openSettings();
  else if (hash === 'finale') openFinale();
  else if (hash === 'welcome') openOnboarding('welcome');
  else return false;
  return true;
}
window.addEventListener('hashchange', () => app.settings && handleHash());

function bindStatic() {
  $('#btn-settings').addEventListener('click', openSettings);
  $('#btn-support').addEventListener('click', openSupport);
  const version = globalThis.chrome?.runtime?.getManifest?.().version;
  if (version) $('#version').textContent = `v${version}`;
  else $('#version').remove();
  const privacy = $('#link-privacy');
  if (PRIVACY_URL) privacy.href = PRIVACY_URL;
  else privacy.remove();
  // keep separators only between existing items
  const footer = $('.footer');
  [...footer.querySelectorAll('.dot-sep')].forEach((sep) => sep.remove());
  [...footer.children].slice(1).forEach((el) => el.before(h('span', { class: 'dot-sep', 'aria-hidden': 'true' }, '·')));
}

/* ------------------------------------------------------------------ */
/* Render                                                               */
/* ------------------------------------------------------------------ */

function render() {
  renderModeChip();
  renderToday();
  renderProgress();
  renderPrompts();
  renderDoors();
  app.animateDay = 0;
}

function renderModeChip() {
  const el = $('#mode-chip');
  el.textContent = app.settings.mode === 'advent' ? `🕯️ ${t('modeAdvent')}` : `🎄 ${t('modeChristmas')}`;
  el.onclick = async () => {
    await saveSettings({ mode: app.settings.mode === 'advent' ? 'christmas' : 'advent' });
  };
  el.title = t('switchMode');
}

function activeResolutions() {
  return app.season.resolutions.filter((r) => !r.archived);
}

function renderToday() {
  const root = clear($('#today'));
  const { ctx } = app;
  const list = activeResolutions();

  if (ctx.phase === 'active') {
    const st = dayStatus(app.season, ctx.dayIndex);
    const streak = summary(app.season, ctx.dayIndex).streak;
    root.append(
      h('div', { class: 'today-head' },
        h('div', {},
          h('p', { class: 'eyebrow' }, formatDate(ctx.today, { weekday: 'long', day: 'numeric', month: 'long' })),
          h('h1', { class: 'today-title' }, t('dayXofY', ctx.dayIndex, SEASON.length)),
          h('p', { class: 'muted' }, ctx.daysToChristmasEve === 0 ? t('christmasEveToday') : plural('toChristmasEve', ctx.daysToChristmasEve))),
        h('div', { class: `streak${streak ? '' : ' zero'}`, title: t('streakTitle') }, h('span', { 'aria-hidden': 'true' }, '🔥'), h('strong', {}, String(streak)), h('span', { class: 'sr-only' }, plural('streakDays', streak)))),
    );
    if (!list.length) {
      root.append(emptyState());
    } else {
      const ul = h('div', { class: 'res-list', role: 'group', 'aria-label': t('todayResolutions') });
      resolutionsForDay(app.season, ctx.dayIndex).forEach((r) => ul.append(resRow(r, ctx.dayIndex, true)));
      // resolutions starting in the future (none) — all active show
      root.append(ul);
      if (st.complete) root.append(h('div', { class: 'complete-banner' }, h('span', { 'aria-hidden': 'true' }, '🌟 '), t('dayComplete')));
      root.append(addButton());
    }
    if (!app.season.doorsOpened.includes(ctx.dayIndex)) {
      root.append(h('button', { class: 'btn btn-gold door-cta', type: 'button', onclick: () => openDoor(ctx.dayIndex) }, `🎁 ${t('openTodayDoor')}`));
    }
  } else if (ctx.phase === 'before') {
    root.append(
      h('p', { class: 'eyebrow' }, t('getReady')),
      h('h1', { class: 'today-title' }, plural('daysToStart', ctx.daysToStart)),
      h('p', { class: 'muted' }, t('beforeHint')),
    );
    if (list.length) {
      const ul = h('div', { class: 'res-list' });
      list.forEach((r) => ul.append(resRow(r, 0, false)));
      root.append(ul, addButton());
    } else root.append(emptyState());
  } else {
    // after / off
    const hasData = list.length > 0;
    root.append(
      h('p', { class: 'eyebrow' }, ctx.phase === 'after' ? t('merryChristmas') : t('seeYouNextYear')),
      h('h1', { class: 'today-title' }, ctx.phase === 'after' ? t('seasonOver') : plural('daysToStart', ctx.daysToStart)),
    );
    if (hasData) {
      const sum = summary(app.season, SEASON.length);
      root.append(
        h('p', { class: 'muted' }, t('seasonResult', sum.completeDays, SEASON.length)),
        h('button', { class: 'btn btn-primary', type: 'button', onclick: openFinale }, `⭐ ${t('seeSummary')}`),
      );
    } else root.append(h('p', { class: 'muted' }, t('offHint')));
  }
}

function emptyState() {
  return h('div', { class: 'empty' },
    h('div', { class: 'empty-emoji', 'aria-hidden': 'true' }, app.settings.mode === 'advent' ? '🕯️' : '🎄'),
    h('p', {}, t('emptyText')),
    h('button', { class: 'btn btn-primary', type: 'button', onclick: () => openOnboarding('welcome', 2) }, t('addFirst')));
}

function addButton() {
  const n = activeResolutions().length;
  if (n >= MAX_RESOLUTIONS) return h('p', { class: 'muted small' }, t('maxReached', MAX_RESOLUTIONS));
  return h('button', { class: 'btn btn-ghost add-btn', type: 'button', onclick: () => openResolutionEditor() }, `＋ ${t('addResolution')}`);
}

/** A resolution row. `day`=0 → not checkable (before season). */
function resRow(r, day, checkable, { compact = false, readOnly = false } = {}) {
  const checked = day > 0 && isChecked(app.season, day, r.id);
  const row = h('div', { class: `res-row${checked ? ' checked' : ''}${compact ? ' compact' : ''}`, style: { '--res-color': r.color } });
  const main = h(checkable && !readOnly ? 'button' : 'div', {
    class: 'res-main',
    type: checkable && !readOnly ? 'button' : null,
    role: checkable ? 'checkbox' : null,
    'aria-checked': checkable ? String(checked) : null,
    'aria-disabled': readOnly ? 'true' : null,
  },
  checkable ? h('span', { class: 'check', 'aria-hidden': 'true' }, h('svg', { viewBox: '0 0 24 24' })) : null,
  h('span', { class: 'res-emoji', 'aria-hidden': 'true' }, r.emoji),
  h('span', { class: 'res-text' }, r.text));
  if (checkable) {
    const svg = main.querySelector('svg');
    svg.replaceWith(s('svg', { viewBox: '0 0 24 24' }, s('path', { d: 'M5 12.5l4.2 4.2L19 7', fill: 'none', stroke: 'currentColor', 'stroke-width': 3, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })));
  }
  if (checkable && !readOnly) {
    main.addEventListener('click', async () => {
      row.classList.toggle('checked');
      main.setAttribute('aria-checked', String(row.classList.contains('checked')));
      if (row.classList.contains('checked')) {
        row.classList.add('sparkle');
        playTick();
      }
      await onToggle(day, r.id);
    });
  }
  row.append(main);
  if (!compact) {
    row.append(h('button', { class: 'icon-btn res-edit', type: 'button', 'aria-label': t('editX', r.text), title: t('edit'), onclick: () => openResolutionEditor(r) }, '✎'));
  }
  return row;
}

async function onToggle(day, resId) {
  const res = await toggleCheck(app.ctx, day, resId);
  app.season = res.season;
  if (res.becameComplete) {
    app.animateDay = day;
    if (day === app.ctx.dayIndex) celebrate(res.streak);
    else toast(t('dayBackfilled', day), { icon: '✅' });
  }
  refresh();
}

function celebrate(streak) {
  confetti();
  playChime();
  const msg = streak > 1 ? t('dayCompleteStreak', plural('streakDays', streak)) : t('dayCompleteToast');
  toast(msg, { icon: app.settings.mode === 'advent' ? '🕯️' : '🎉', timeout: 5000 });
}

function vizKind() {
  const p = app.settings.progressViz;
  if (p === 'tree' || p === 'wreath') return p;
  return app.settings.mode === 'advent' ? 'wreath' : 'tree';
}

function upto() {
  return app.ctx.phase === 'active' ? app.ctx.dayIndex : app.ctx.phase === 'before' ? 0 : SEASON.length;
}

function buildViz({ forShare = false } = {}) {
  const u = upto();
  const sum = summary(app.season, u);
  if (vizKind() === 'tree') {
    const starLit = u === SEASON.length && (sum.rate ?? 0) >= 0.5;
    return renderTree(app.season, u, { starLit, animateDay: forShare ? 0 : app.animateDay, title: t('vizTreeAria', sum.completeDays) });
  }
  const year = app.ctx.seasonYear;
  const candles = app.ctx.phase === 'off' || app.ctx.phase === 'after' ? 4 : litCandles(app.ctx.today, year);
  return renderWreath(app.season, u, { candles, animateDay: forShare ? 0 : app.animateDay, title: t('vizWreathAria', candles, sum.completeDays) });
}

function renderProgress() {
  const root = clear($('#progress'));
  const u = upto();
  const sum = summary(app.season, u);
  root.append(
    h('h2', { class: 'card-title' }, vizKind() === 'tree' ? t('yourTree') : t('yourWreath')),
    h('div', { class: 'viz-wrap' }, buildViz()),
    h('div', { class: 'stats-grid' },
      stat(formatPercent(sum.rate), t('statRate'), t('statRateHint')),
      stat(String(sum.streak), t('statStreak')),
      stat(String(sum.bestStreak), t('statBest')),
      stat(`${sum.completeDays}/${u || SEASON.length}`, t('statDays'))),
  );
  const resStats = resolutionStats(app.season, u, SEASON.length);
  if (resStats.length) {
    const btn = h('button', { class: 'link-btn', type: 'button', 'aria-expanded': String(app.showDetails) }, app.showDetails ? t('hideDetails') : t('showDetails'));
    btn.addEventListener('click', () => {
      app.showDetails = !app.showDetails;
      renderProgress();
    });
    root.append(btn);
    if (app.showDetails) {
      const box = h('div', { class: 'res-stats' });
      resStats.forEach((rs) => {
        const r = app.season.resolutions.find((x) => x.id === rs.id);
        box.append(
          h('div', { class: 'res-stat', style: { '--res-color': r.color } },
            h('div', { class: 'res-stat-head' }, h('span', {}, `${r.emoji} ${r.text}`), h('strong', {}, rs.days ? `${rs.done}/${rs.days}` : '—')),
            h('div', { class: 'dots', 'aria-hidden': 'true' }, rs.perDay.map((p) => h('i', { class: `dot ${p}` })))),
        );
      });
      root.append(box);
    }
  }
}

function stat(value, label, hint) {
  return h('div', { class: 'stat', title: hint || null }, h('strong', {}, value), h('span', {}, label));
}

function renderPrompts() {
  const root = clear($('#prompts'));
  if (app.ctx.phase !== 'active') return;
  const sum = summary(app.season, app.ctx.dayIndex);
  const p = app.settings.prompts;
  if (!p.support7 && sum.completeDays >= 7) {
    root.append(supportCard(() => saveSettings({ prompts: { support7: true } })));
  } else if (!p.review && sum.streak >= 5 && !sessionStorage.getItem('reviewLater')) {
    root.append(
      h('div', { class: 'card prompt-card' },
        h('div', { class: 'prompt-emoji', 'aria-hidden': 'true' }, '⭐'),
        h('div', { class: 'prompt-body' },
          h('h3', {}, t('reviewTitle')),
          h('p', { class: 'muted' }, t('reviewText')),
          h('div', { class: 'prompt-actions' },
            h('a', { class: 'btn btn-primary', href: storeUrl() + '/reviews', target: '_blank', rel: 'noopener', onclick: () => saveSettings({ prompts: { review: true } }) }, t('reviewCta')),
            h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => { sessionStorage.setItem('reviewLater', '1'); renderPrompts(); } }, t('later')),
            h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => saveSettings({ prompts: { review: true } }) }, t('noThanks'))))),
    );
  }
}

function supportCard(onDismiss) {
  const lang = getLang();
  const amounts = lang === 'pl' ? [['🍪', t('supportCookie'), '5 zł'], ['☕', t('supportCocoa'), '10 zł'], ['🎄', t('supportTree'), '25 zł']] : [['🍪', t('supportCookie'), '$2'], ['☕', t('supportCocoa'), '$4'], ['🎄', t('supportTree'), '$10']];
  return h('div', { class: 'card prompt-card support-card' },
    h('div', { class: 'prompt-emoji', 'aria-hidden': 'true' }, '🍪'),
    h('div', { class: 'prompt-body' },
      h('h3', {}, t('supportTitle')),
      h('p', { class: 'muted' }, t('supportText')),
      h('div', { class: 'amounts' }, amounts.map(([e, label, price]) =>
        h('a', { class: 'amount', href: supportUrl(lang), target: '_blank', rel: 'noopener', onclick: () => onDismiss?.() }, h('span', { class: 'amount-emoji', 'aria-hidden': 'true' }, e), h('span', {}, label), h('strong', {}, price)))),
      onDismiss ? h('button', { class: 'link-btn', type: 'button', onclick: onDismiss }, t('maybeLater')) : null));
}

/* ------------------------------------------------------------------ */
/* Doors                                                                */
/* ------------------------------------------------------------------ */

function doorOrder() {
  return app.settings.doorOrder === 'sequential' ? Array.from({ length: SEASON.length }, (_, i) => i + 1) : shuffledDays(app.season.seed);
}

function renderDoors() {
  const root = clear($('#doors'));
  const { ctx } = app;
  doorOrder().forEach((day, idx) => {
    const unlocked = isDayUnlocked(ctx, day);
    const opened = app.season.doorsOpened.includes(day);
    const isToday = ctx.phase === 'active' && day === ctx.dayIndex;
    const st = dayStatus(app.season, day);
    const entry = entryForDay(app.content, day);
    let stateKey = 'future';
    if (unlocked) stateKey = opened ? 'open' : isToday ? 'today' : 'past';
    const label = [t('dayN', day), t(`door_${stateKey}`), unlocked && st.total ? t('doneOfTotal', st.done, st.total) : ''].filter(Boolean).join(', ');
    const door = h('button', {
      class: `door door-${stateKey}${st.complete ? ' complete' : ''}${idx % 7 === 3 ? ' tall' : ''}`,
      type: 'button',
      'aria-label': label,
      dataset: { day: String(day) },
      style: { '--door-tint': doorTint(day) },
    },
    h('span', { class: 'door-inside', 'aria-hidden': 'true' },
      h('span', { class: 'door-icon' }, opened ? entry?.icon || '🎁' : '✨'),
      unlocked && st.total ? ring(st) : null,
      h('span', { class: 'door-num-small' }, String(day))),
    h('span', { class: 'door-front', 'aria-hidden': 'true' },
      h('span', { class: 'door-num' }, String(day)),
      h('span', { class: 'door-seal' }, stateKey === 'future' ? '🔒' : app.settings.mode === 'advent' ? '✦' : '❄')));
    door.addEventListener('click', () => onDoorClick(day, door));
    root.append(door);
  });
}

function doorTint(day) {
  const tints = app.settings.mode === 'advent' ? ['#6C3483', '#7D3C98', '#5B2C6F', '#B03A2E', '#1E5631', '#8E6C1E'] : ['#B03A2E', '#1E7B45', '#1F4E79', '#B9770E', '#922B21', '#196F3D'];
  return tints[(day * 7) % tints.length];
}

function ring(st) {
  const r = 10;
  const c = 2 * Math.PI * r;
  const frac = st.total ? st.done / st.total : 0;
  if (st.complete) return h('span', { class: 'door-star' }, '★');
  return s('svg', { class: 'door-ring', viewBox: '0 0 26 26' },
    s('circle', { cx: 13, cy: 13, r, class: 'ring-bg' }),
    s('circle', { cx: 13, cy: 13, r, class: 'ring-fg', 'stroke-dasharray': `${(c * frac).toFixed(1)} ${c.toFixed(1)}`, transform: 'rotate(-90 13 13)' }));
}

function onDoorClick(day, el) {
  const { ctx } = app;
  if (!isDayUnlocked(ctx, day)) {
    el.classList.remove('shake');
    void el.offsetWidth;
    el.classList.add('shake');
    const n = ctx.phase === 'before' ? ctx.daysToStart + day - 1 : day - ctx.dayIndex;
    toast(t(app.settings.mode === 'advent' ? 'doorLockedAdvent' : 'doorLockedChristmas', plural('inDays', n)), { icon: '🎁' });
    return;
  }
  openDoor(day, el);
}

async function openDoor(day, el = document.querySelector(`.door[data-day="${day}"]`)) {
  const firstTime = !app.season.doorsOpened.includes(day);
  if (firstTime) {
    if (el && !prefersReducedMotion()) {
      el.classList.add('opening');
      playDoor();
      await new Promise((r) => setTimeout(r, 650));
    }
    app.season = await markDoorOpened(app.ctx, day);
    render();
  }
  openDayModal(day, firstTime);
}

/* ------------------------------------------------------------------ */
/* Day modal                                                            */
/* ------------------------------------------------------------------ */

function openDayModal(day, firstTime = false) {
  const entry = entryForDay(app.content, day);
  const date = dateOfDay(app.ctx.seasonYear, day);
  const content = h('div', { class: 'day-modal' });
  const m = openModal({ className: `modal-day${firstTime ? ' reveal' : ''}`, content, onClose: () => {
    app.modalRefreshers.delete(refreshFn);
    if (day === SEASON.length && firstTime && !app.season.finaleSeen) setTimeout(openFinale, 250);
  } });
  const refreshFn = () => fill();
  app.modalRefreshers.add(refreshFn);

  function fill() {
    clear(content);
    content.append(
      h('div', { class: 'day-hero' },
        h('div', { class: 'day-icon', 'aria-hidden': 'true' }, entry?.icon || '🎁'),
        h('p', { class: 'eyebrow' }, `${t('dayN', day)} · ${formatDate(date)}`),
        h('h2', { class: 'modal-title' }, entry?.title || t('dayN', day))),
    );
    if (entry) {
      if (app.settings.mode === 'advent') {
        content.append(
          h('figure', { class: 'verse' },
            h('blockquote', {}, getLang() === 'pl' ? `„${entry.verse}”` : `“${entry.verse}”`),
            h('figcaption', {}, entry.ref, h('span', { class: 'muted small' }, ` · ${app.content.meta?.bible?.split(',')[0] || ''}`))),
          h('p', { class: 'thought' }, entry.thought),
          h('div', { class: 'deed' }, h('span', { class: 'deed-label' }, `💌 ${t('deedOfDay')}`), h('p', {}, entry.deed)),
        );
      } else {
        content.append(
          h('p', { class: 'thought' }, entry.text),
          h('div', { class: 'deed' }, h('span', { class: 'deed-label' }, `🎯 ${t('challengeOfDay')}`), h('p', {}, entry.challenge)),
        );
      }
    }
    // resolutions for the day
    const list = resolutionsForDay(app.season, day);
    if (list.length) {
      const isToday = app.ctx.phase === 'active' && day === app.ctx.dayIndex;
      const editable = isToday || app.settings.allowBackfill;
      const sec = h('section', { class: 'day-res' }, h('h3', {}, isToday ? t('todayResolutions') : t('resolutionsThatDay')));
      if (!isToday && editable) sec.append(h('p', { class: 'note' }, `✍️ ${t('backfillNote', day)}`));
      const box = h('div', { class: 'res-list' });
      list.forEach((r) => box.append(resRow(r, day, true, { compact: true, readOnly: !editable })));
      sec.append(box);
      if (app.season.backfilled[day]) sec.append(h('p', { class: 'muted small' }, t('backfilledMark')));
      content.append(sec);
    }
    content.append(h('div', { class: 'modal-actions' }, h('button', { class: 'btn btn-primary', type: 'button', onclick: () => m.close() }, t('done'))));
  }
  fill();
}

/* ------------------------------------------------------------------ */
/* Resolution editor                                                    */
/* ------------------------------------------------------------------ */

function openResolutionEditor(res = null) {
  const isNew = !res;
  let emoji = res?.emoji || '⭐';
  let color = res?.color || COLORS[activeResolutions().length % COLORS.length];
  const input = h('input', { class: 'input', type: 'text', maxlength: 60, value: res?.text || '', placeholder: t('resolutionPlaceholder'), 'aria-label': t('resolutionName') });
  const preview = h('span', { class: 'res-preview', 'aria-hidden': 'true' });
  const updatePreview = () => {
    preview.textContent = emoji;
    preview.style.background = color;
  };
  const emojiGrid = h('div', { class: 'emoji-grid', role: 'radiogroup', 'aria-label': t('pickEmoji') });
  EMOJIS.forEach((e) => {
    const b = h('button', { class: `emoji-opt${e === emoji ? ' selected' : ''}`, type: 'button', role: 'radio', 'aria-checked': String(e === emoji), 'aria-label': e }, e);
    b.addEventListener('click', () => {
      emoji = e;
      emojiGrid.querySelectorAll('.emoji-opt').forEach((x) => { x.classList.toggle('selected', x === b); x.setAttribute('aria-checked', String(x === b)); });
      updatePreview();
    });
    emojiGrid.append(b);
  });
  const colorGrid = h('div', { class: 'color-grid', role: 'radiogroup', 'aria-label': t('pickColor') });
  COLORS.forEach((c, i) => {
    const b = h('button', { class: `color-opt${c === color ? ' selected' : ''}`, type: 'button', role: 'radio', 'aria-checked': String(c === color), 'aria-label': t('colorN', i + 1), style: { background: c } });
    b.addEventListener('click', () => {
      color = c;
      colorGrid.querySelectorAll('.color-opt').forEach((x) => { x.classList.toggle('selected', x === b); x.setAttribute('aria-checked', String(x === b)); });
      updatePreview();
    });
    colorGrid.append(b);
  });
  updatePreview();
  const save = h('button', { class: 'btn btn-primary', type: 'submit' }, isNew ? t('add') : t('save'));
  const form = h('form', { class: 'editor' },
    h('div', { class: 'editor-row' }, preview, input),
    h('h3', { class: 'label' }, t('pickEmoji')), emojiGrid,
    h('h3', { class: 'label' }, t('pickColor')), colorGrid);
  const actions = h('div', { class: 'modal-actions spread' });
  if (!isNew) {
    actions.append(
      h('div', { class: 'row-gap' },
        h('button', { class: 'btn btn-ghost', type: 'button', 'aria-label': t('moveUp'), title: t('moveUp'), onclick: async () => { await moveResolution(app.ctx, res.id, -1); } }, '↑'),
        h('button', { class: 'btn btn-ghost', type: 'button', 'aria-label': t('moveDown'), title: t('moveDown'), onclick: async () => { await moveResolution(app.ctx, res.id, 1); } }, '↓'),
        h('button', { class: 'btn btn-ghost danger-text', type: 'button', onclick: async () => {
          m.close();
          await editResolution(app.ctx, res.id, { archived: true });
          toast(t('resolutionRemoved', res.text), { action: t('undo'), timeout: 6000, onAction: () => editResolution(app.ctx, res.id, { archived: false }) });
        } }, t('remove'))),
    );
  }
  actions.append(save);
  form.append(actions);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const text = input.value.trim();
    if (!text) {
      input.focus();
      input.classList.add('invalid');
      return;
    }
    try {
      if (isNew) await addResolution(app.ctx, { text, emoji, color });
      else await editResolution(app.ctx, res.id, { text, emoji, color });
      m.close();
    } catch (err) {
      if (err.message === 'max') toast(t('maxReached', MAX_RESOLUTIONS));
    }
  });
  const m = openModal({ title: isNew ? t('newResolution') : t('editResolution'), className: 'modal-editor', content: form });
  setTimeout(() => input.focus(), 50);
}

/* ------------------------------------------------------------------ */
/* Onboarding                                                           */
/* ------------------------------------------------------------------ */

async function openOnboarding(intro = 'welcome', startStep = 0) {
  const legacy = intro === 'whatsnew' ? await getLegacyArchive() : null;
  const prev = intro === 'newSeason' ? await getSeason(app.ctx.seasonYear - 1) : null;
  const carry = (legacy?.resolutions || prev?.resolutions?.filter((r) => !r.archived) || []).map((r) => ({ text: r.text, emoji: r.emoji, color: r.color }));
  const existing = activeResolutions().map((r) => r.text.toLowerCase());

  const sel = {
    mode: app.settings.mode,
    picked: new Map(), // text → {text, emoji, color}
    reminderOn: app.settings.reminder.enabled,
    time: app.settings.reminder.time,
  };
  carry.forEach((r) => sel.picked.set(r.text, r));

  const steps = intro === 'welcome' ? ['mode', 'resolutions', 'reminder', 'done'] : ['intro', 'mode', 'resolutions', 'reminder', 'done'];
  let step = Math.min(startStep, steps.length - 1);
  if (startStep === 2 && intro === 'welcome') step = 1; // jump to resolutions
  const body = h('div', { class: 'onb' });
  const m = openModal({ className: 'modal-onboarding', content: body, onClose: finishIfNeeded });
  let finished = false;

  async function finishIfNeeded() {
    if (finished) return;
    // closing early = skip; still mark as seen to avoid nagging
    await saveSettings({ onboardingDone: true, legacyPending: false });
  }

  function dots() {
    return h('div', { class: 'onb-dots', 'aria-hidden': 'true' }, steps.map((_, i) => h('i', { class: i === step ? 'on' : i < step ? 'past' : '' })));
  }

  function nav({ nextLabel = t('next'), onNext, back = true, nextDisabled = false } = {}) {
    return h('div', { class: 'modal-actions spread' },
      back && step > 0 ? h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => go(step - 1) }, t('back')) : h('span'),
      h('button', { class: 'btn btn-primary', type: 'button', disabled: nextDisabled, onclick: onNext || (() => go(step + 1)) }, nextLabel));
  }

  function go(i) {
    step = i;
    draw();
  }

  function draw() {
    clear(body);
    const k = steps[step];
    body.append(dots());
    if (k === 'intro') {
      const title = intro === 'whatsnew' ? t('whatsNewTitle') : t('newSeasonTitle', app.ctx.seasonYear);
      add(body,
        h('div', { class: 'onb-hero', 'aria-hidden': 'true' }, intro === 'whatsnew' ? '🎁' : '🕯️'),
        h('h2', { class: 'modal-title' }, title),
        intro === 'whatsnew'
          ? h('ul', { class: 'feature-list' }, ['wn1', 'wn2', 'wn3', 'wn4', 'wn5'].map((x) => h('li', {}, t(x))))
          : h('p', { class: 'muted' }, t('newSeasonText')),
        carry.length ? h('p', { class: 'note' }, t('carryNote', carry.length)) : null,
        nav({ nextLabel: t('letsGo') }),
      );
    } else if (k === 'mode') {
      const card = (mode, emoji, title, desc) => {
        const b = h('button', { class: `mode-card${sel.mode === mode ? ' selected' : ''}`, type: 'button', role: 'radio', 'aria-checked': String(sel.mode === mode) },
          h('span', { class: 'mode-emoji', 'aria-hidden': 'true' }, emoji), h('strong', {}, title), h('span', { class: 'muted' }, desc));
        b.addEventListener('click', async () => {
          sel.mode = mode;
          await saveSettings({ mode });
          draw();
        });
        return b;
      };
      body.append(
        h('h2', { class: 'modal-title' }, t('onbModeTitle')),
        h('p', { class: 'muted' }, t('onbModeText')),
        h('div', { class: 'mode-cards', role: 'radiogroup' },
          card('advent', '🕯️', t('modeAdvent'), t('modeAdventDesc')),
          card('christmas', '🎄', t('modeChristmas'), t('modeChristmasDesc'))),
        nav(),
      );
    } else if (k === 'resolutions') {
      const chips = h('div', { class: 'tpl-chips' });
      const options = [...carry];
      TEMPLATES[sel.mode].forEach((tp) => {
        const text = t(tp.key);
        if (!options.some((o) => o.text === text)) options.push({ text, emoji: tp.emoji });
      });
      [...sel.picked.values()].forEach((p) => { if (!options.some((o) => o.text === p.text)) options.push(p); });
      const counter = h('p', { class: 'muted small' });
      const updateCounter = () => {
        counter.textContent = t('pickedCount', sel.picked.size, MAX_RESOLUTIONS - existing.length);
        nextBtn.disabled = sel.picked.size === 0 && existing.length === 0;
      };
      options.forEach((o) => {
        if (existing.includes(o.text.toLowerCase())) return;
        const on = sel.picked.has(o.text);
        const b = h('button', { class: `tpl-chip${on ? ' selected' : ''}`, type: 'button', 'aria-pressed': String(on) }, h('span', { 'aria-hidden': 'true' }, o.emoji), ` ${o.text}`);
        b.addEventListener('click', () => {
          if (sel.picked.has(o.text)) sel.picked.delete(o.text);
          else if (sel.picked.size + existing.length < MAX_RESOLUTIONS) sel.picked.set(o.text, o);
          else return toast(t('maxReached', MAX_RESOLUTIONS));
          b.classList.toggle('selected');
          b.setAttribute('aria-pressed', String(sel.picked.has(o.text)));
          updateCounter();
        });
        chips.append(b);
      });
      const custom = h('input', { class: 'input', type: 'text', maxlength: 60, placeholder: t('customPlaceholder'), 'aria-label': t('customPlaceholder') });
      const addCustom = () => {
        const text = custom.value.trim();
        if (!text) return;
        if (sel.picked.size + existing.length >= MAX_RESOLUTIONS) return toast(t('maxReached', MAX_RESOLUTIONS));
        sel.picked.set(text, { text, emoji: '⭐' });
        custom.value = '';
        draw();
      };
      custom.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); addCustom(); } });
      const nav_ = nav();
      const nextBtn = nav_.lastChild;
      body.append(
        h('h2', { class: 'modal-title' }, t('onbResTitle')),
        h('p', { class: 'muted' }, carry.length ? t('onbResTextCarry') : t('onbResText')),
        chips,
        h('div', { class: 'editor-row' }, custom, h('button', { class: 'btn btn-ghost', type: 'button', onclick: addCustom }, `＋ ${t('add')}`)),
        h('p', { class: 'muted small' }, t('onbResHint')),
        counter,
        nav_,
      );
      updateCounter();
    } else if (k === 'reminder') {
      const toggle = h('input', { type: 'checkbox', checked: sel.reminderOn, id: 'onb-rem' });
      const time = h('input', { class: 'input time', type: 'time', value: sel.time, 'aria-label': t('reminderTime'), disabled: !sel.reminderOn });
      toggle.addEventListener('change', () => { sel.reminderOn = toggle.checked; time.disabled = !toggle.checked; });
      time.addEventListener('change', () => { sel.time = time.value || '20:00'; });
      body.append(
        h('div', { class: 'onb-hero', 'aria-hidden': 'true' }, '🔔'),
        h('h2', { class: 'modal-title' }, t('onbRemTitle')),
        h('p', { class: 'muted' }, t('onbRemText')),
        h('label', { class: 'switch-row', for: 'onb-rem' }, toggle, h('span', {}, t('reminderEnable'))),
        h('div', { class: 'editor-row center' }, time),
        nav(),
      );
    } else if (k === 'done') {
      body.append(
        h('div', { class: 'onb-hero', 'aria-hidden': 'true' }, sel.mode === 'advent' ? '🕯️' : '🎄'),
        h('h2', { class: 'modal-title' }, t('onbDoneTitle')),
        h('p', { class: 'muted' }, app.ctx.phase === 'before' ? plural('onbDoneBefore', app.ctx.daysToStart) : t('onbDoneText')),
        h('p', { class: 'note' }, `📌 ${t('pinHint')}`),
        nav({ nextLabel: t('start'), onNext: finish }),
      );
    }
  }

  async function finish() {
    finished = true;
    await saveSettings({ mode: sel.mode, reminder: { enabled: sel.reminderOn, time: sel.time }, onboardingDone: true, legacyPending: false });
    const picked = [...sel.picked.values()];
    if (picked.length) {
      await updateSeason(app.ctx.seasonYear, (s) => {
        const have = new Set(s.resolutions.filter((r) => !r.archived).map((r) => r.text.toLowerCase()));
        picked.forEach((p, i) => {
          if (have.has(p.text.toLowerCase())) return;
          if (s.resolutions.filter((r) => !r.archived).length >= MAX_RESOLUTIONS) return;
          s.resolutions.push({
            id: newId(),
            text: p.text.slice(0, 60),
            emoji: p.emoji || '⭐',
            color: p.color || COLORS[(s.resolutions.length + i) % COLORS.length],
            startDay: 1,
            archived: false,
            order: s.resolutions.length,
          });
        });
        return s;
      });
    }
    m.close();
    if (location.hash) history.replaceState(null, '', location.pathname + location.search);
    if (app.ctx.phase === 'active') confetti();
  }

  draw();
}

/* ------------------------------------------------------------------ */
/* Settings                                                             */
/* ------------------------------------------------------------------ */

function openSettings() {
  const body = h('div', { class: 'settings' });
  const m = openModal({ title: t('settings'), className: 'modal-settings', content: body, onClose: () => app.modalRefreshers.delete(fill) });

  function select(label, value, options, onChange) {
    const id = `s_${Math.random().toString(36).slice(2, 7)}`;
    const sel = h('select', { class: 'input', id }, options.map(([v, l]) => h('option', { value: v, selected: v === value }, l)));
    sel.addEventListener('change', () => onChange(sel.value));
    return h('div', { class: 'set-row' }, h('label', { for: id }, label), sel);
  }
  function toggle(label, value, onChange) {
    const id = `s_${Math.random().toString(36).slice(2, 7)}`;
    const cb = h('input', { type: 'checkbox', id, checked: value, class: 'switch' });
    cb.addEventListener('change', () => onChange(cb.checked));
    return h('div', { class: 'set-row' }, h('label', { for: id }, label), cb);
  }

  function fill() {
    const st = app.settings;
    clear(body);
    const time = h('input', { class: 'input time', type: 'time', value: st.reminder.time, disabled: !st.reminder.enabled, 'aria-label': t('reminderTime') });
    time.addEventListener('change', () => saveSettings({ reminder: { time: time.value || '20:00' } }));
    const archived = app.season.resolutions.filter((r) => r.archived);
    add(body,
      h('section', {}, h('h3', {}, t('setGeneral')),
        select(t('mode'), st.mode, [['advent', `🕯️ ${t('modeAdvent')}`], ['christmas', `🎄 ${t('modeChristmas')}`]], (v) => saveSettings({ mode: v })),
        select(t('language'), st.language, [['auto', t('langAuto')], ['pl', 'Polski'], ['en', 'English']], (v) => saveSettings({ language: v }))),
      h('section', {}, h('h3', {}, t('setLook')),
        select(t('theme'), st.theme, [['cream', t('themeCream')], ['night', t('themeNight')], ['auto', t('themeAuto')]], (v) => saveSettings({ theme: v })),
        select(t('progressViz'), st.progressViz, [['auto', t('vizAuto')], ['tree', `🎄 ${t('vizTree')}`], ['wreath', `🕯️ ${t('vizWreath')}`]], (v) => saveSettings({ progressViz: v })),
        select(t('doorOrderLabel'), st.doorOrder, [['shuffled', t('doorShuffled')], ['sequential', t('doorSequential')]], (v) => saveSettings({ doorOrder: v })),
        toggle(`❄️ ${t('snow')}`, st.snow, (v) => saveSettings({ snow: v })),
        toggle(`🔔 ${t('sounds')}`, st.sound, (v) => { saveSettings({ sound: v }); if (v) { setSound(true); playChime(); } })),
      h('section', {}, h('h3', {}, t('setReminders')),
        toggle(t('reminderEnable'), st.reminder.enabled, (v) => saveSettings({ reminder: { enabled: v } })),
        h('div', { class: 'set-row' }, h('span', {}, t('reminderTime')), time),
        h('p', { class: 'muted small' }, t('reminderHint'))),
      h('section', {}, h('h3', {}, t('setBehaviour')),
        toggle(t('allowBackfill'), st.allowBackfill, (v) => saveSettings({ allowBackfill: v }))),
      archived.length ? h('section', {}, h('h3', {}, t('archived')),
        archived.map((r) => h('div', { class: 'set-row' }, h('span', {}, `${r.emoji} ${r.text}`),
          h('div', { class: 'row-gap' },
            h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => editResolution(app.ctx, r.id, { archived: false }) }, t('restore')),
            h('button', { class: 'btn btn-ghost btn-sm danger-text', type: 'button', onclick: async () => {
              if (await confirmDialog({ title: t('deleteForever'), message: t('deleteForeverText', r.text), confirmText: t('delete'), cancelText: t('cancel'), danger: true })) deleteResolutionHard(app.ctx, r.id);
            } }, t('delete')))))) : null,
      h('section', {}, h('h3', {}, t('setData')),
        h('div', { class: 'row-gap wrap' },
          h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: doExport }, `⬇️ ${t('exportData')}`),
          h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: doImport }, `⬆️ ${t('importData')}`),
          h('button', { class: 'btn btn-ghost btn-sm danger-text', type: 'button', onclick: doReset }, `🗑️ ${t('resetSeason')}`)),
        h('p', { class: 'muted small' }, t('privacyNote'))),
      h('section', {}, h('h3', {}, t('setAbout')),
        h('p', { class: 'muted small' }, `${t('appTitle')} v${globalThis.chrome?.runtime?.getManifest?.().version || ''}`),
        h('div', { class: 'row-gap wrap' },
          h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => { m.close(); openSupport(); } }, `☕ ${t('supportAuthor')}`),
          h('a', { class: 'btn btn-ghost btn-sm', href: storeUrl() + '/reviews', target: '_blank', rel: 'noopener' }, `⭐ ${t('reviewCta')}`),
          h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => { m.close(); openOnboarding('welcome'); } }, `🎓 ${t('replayOnboarding')}`))),
    );
  }
  app.modalRefreshers.add(fill);
  fill();
}

async function doExport() {
  const data = await exportAll();
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const a = h('a', { href: URL.createObjectURL(blob), download: `advent-backup-${isoDate(new Date())}.json` });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

function doImport() {
  const input = h('input', { type: 'file', accept: 'application/json,.json' });
  input.addEventListener('change', async () => {
    const file = input.files?.[0];
    if (!file) return;
    try {
      const payload = JSON.parse(await file.text());
      if (!(await confirmDialog({ title: t('importData'), message: t('importConfirm'), confirmText: t('importData'), cancelText: t('cancel'), danger: true }))) return;
      await importAll(payload);
      app.settings = await getSettings();
      app.season = await getSeason(app.ctx.seasonYear);
      refresh();
      toast(t('importOk'), { icon: '✅' });
    } catch {
      toast(t('importFail'), { icon: '⚠️' });
    }
  });
  input.click();
}

async function doReset() {
  const word = t('resetWord');
  const ok = await confirmDialog({ title: t('resetSeason'), message: t('resetConfirm', word), confirmText: t('resetSeason'), cancelText: t('cancel'), danger: true, requireWord: word });
  if (!ok) return;
  await resetSeason(app.ctx.seasonYear);
  app.season = await getSeason(app.ctx.seasonYear);
  refresh();
}

/* ------------------------------------------------------------------ */
/* Support                                                              */
/* ------------------------------------------------------------------ */

function openSupport() {
  openModal({ className: 'modal-support', content: [supportCard(null), h('p', { class: 'muted small center' }, t('supportFooter'))] });
}

/* ------------------------------------------------------------------ */
/* Finale                                                               */
/* ------------------------------------------------------------------ */

async function openFinale() {
  const u = upto() || SEASON.length;
  const sum = summary(app.season, u);
  if (!app.season.finaleSeen && (app.ctx.phase === 'after' || (app.ctx.phase === 'active' && app.ctx.dayIndex === SEASON.length))) {
    app.season = await updateSeason(app.ctx.seasonYear, (s) => { s.finaleSeen = true; return s; });
  }
  const resStats = resolutionStats(app.season, u, SEASON.length);
  const body = h('div', { class: 'finale' });
  openModal({ className: 'modal-finale', content: body });
  confetti({ count: 140, duration: 2200 });
  playChime();

  const headline = t('finaleHeadline', sum.completeDays, u);
  const nameInput = h('input', { class: 'input', type: 'text', maxlength: 40, placeholder: t('yourNameOptional'), 'aria-label': t('yourNameOptional') });
  const preview = h('img', { class: 'share-preview', alt: t('shareCardAlt') });
  const theme = document.documentElement.dataset.theme;

  async function makeCard() {
    return renderShareCard({
      theme,
      vizSvg: buildViz({ forShare: true }),
      text: {
        title: app.settings.mode === 'advent' ? t('shareTitleAdvent') : t('shareTitleChristmas'),
        year: String(app.ctx.seasonYear),
        headline,
        sub: sum.best ? t('shareBest', `${sum.best.emoji} ${sum.best.text}`) : t('shareSub'),
        stats: [
          { label: t('statRate'), value: formatPercent(sum.rate) },
          { label: t('statBest'), value: String(sum.bestStreak) },
          { label: t('statDoors'), value: `${sum.doorsOpened}/${SEASON.length}` },
        ],
        name: nameInput.value.trim(),
        footer: t('shareFooter'),
      },
      resolutions: resStats.map((rs) => {
        const r = app.season.resolutions.find((x) => x.id === rs.id);
        return { emoji: r.emoji, text: r.text, rate: rs.rate };
      }),
    });
  }
  let currentUrl = null;
  async function updatePreview() {
    const c = await makeCard();
    const blob = await canvasToBlob(c);
    if (currentUrl) URL.revokeObjectURL(currentUrl);
    currentUrl = URL.createObjectURL(blob);
    preview.src = currentUrl;
    return blob;
  }
  let debounce;
  nameInput.addEventListener('input', () => { clearTimeout(debounce); debounce = setTimeout(updatePreview, 300); });

  const download = h('button', { class: 'btn btn-primary', type: 'button' }, `⬇️ ${t('downloadCard')}`);
  download.addEventListener('click', async () => {
    const blob = await updatePreview();
    const a = h('a', { href: URL.createObjectURL(blob), download: `advent-${app.ctx.seasonYear}.png` });
    a.click();
  });
  const copy = h('button', { class: 'btn btn-ghost', type: 'button' }, `📋 ${t('copyCard')}`);
  copy.addEventListener('click', async () => {
    try {
      const blob = await updatePreview();
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      toast(t('copied'), { icon: '✅' });
    } catch {
      toast(t('copyFail'), { icon: '⚠️' });
    }
  });
  const copyText = h('button', { class: 'btn btn-ghost', type: 'button' }, `💬 ${t('copyMessage')}`);
  copyText.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(t('shareMessage', sum.completeDays, u, storeUrl()));
      toast(t('copied'), { icon: '✅' });
    } catch {
      toast(t('copyFail'), { icon: '⚠️' });
    }
  });

  add(body,
    h('div', { class: 'finale-hero' },
      h('p', { class: 'eyebrow' }, app.settings.mode === 'advent' ? t('finaleEyebrowAdvent') : t('finaleEyebrowChristmas')),
      h('h2', { class: 'finale-title' }, headline),
      h('p', { class: 'muted' }, sum.completeDays >= u * 0.75 ? t('finaleGreat') : sum.completeDays >= u * 0.4 ? t('finaleGood') : t('finaleOk'))),
    h('div', { class: 'finale-grid' },
      h('div', { class: 'viz-wrap' }, buildViz()),
      h('div', {},
        h('div', { class: 'stats-grid' },
          stat(formatPercent(sum.rate), t('statRate')),
          stat(String(sum.bestStreak), t('statBest')),
          stat(`${sum.completeDays}/${u}`, t('statDays')),
          stat(`${sum.doorsOpened}/${SEASON.length}`, t('statDoors'))),
        h('div', { class: 'res-stats' }, resStats.map((rs) => {
          const r = app.season.resolutions.find((x) => x.id === rs.id);
          return h('div', { class: 'res-stat', style: { '--res-color': r.color } },
            h('div', { class: 'res-stat-head' }, h('span', {}, `${r.emoji} ${r.text}`), h('strong', {}, rs.days ? `${rs.done}/${rs.days}` : '—')),
            h('div', { class: 'dots', 'aria-hidden': 'true' }, rs.perDay.map((p) => h('i', { class: `dot ${p}` }))));
        })))),
    h('section', { class: 'share' },
      h('h3', {}, `📸 ${t('shareTitle')}`),
      h('p', { class: 'muted small' }, t('shareHint')),
      nameInput,
      preview,
      h('div', { class: 'row-gap wrap center' }, download, copy, copyText)),
    !app.settings.prompts.supportFinale ? supportCard(() => saveSettings({ prompts: { supportFinale: true } })) : null,
  );
  updatePreview();
}

/* ------------------------------------------------------------------ */
/* Keyboard navigation for door grid                                    */
/* ------------------------------------------------------------------ */

document.addEventListener('keydown', (e) => {
  const door = e.target.closest?.('.door');
  if (!door || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
  const doors = [...document.querySelectorAll('#doors .door')];
  const i = doors.indexOf(door);
  const cols = getComputedStyle($('#doors')).gridTemplateColumns.split(' ').length;
  const delta = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -cols, ArrowDown: cols }[e.key];
  const next = doors[i + delta];
  if (next) {
    e.preventDefault();
    next.focus();
  }
});

boot().catch((err) => {
  console.error(err);
  document.body.append(h('p', { class: 'fatal' }, 'Error: ' + err.message));
});
