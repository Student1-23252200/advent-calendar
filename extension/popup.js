/**
 * Toolbar popup: one-click check-in for today + shortcut to the full calendar.
 */
import { getSettings, getSeason, migrateLegacy } from './src/storage.js';
import { getSeasonContext, parseIsoDate } from './src/season.js';
import { dayStatus, isChecked, resolutionsForDay, currentStreak } from './src/stats.js';
import { initI18n, t, plural } from './src/i18n.js';
import { toggleCheck } from './src/actions.js';
import { h, s, clear, $ } from './src/ui/dom.js';
import { confetti } from './src/ui/confetti.js';
import { setSound, playChime, playTick } from './src/ui/sound.js';

let ctx;
let season;
let settings;

function now() {
  const p = new URLSearchParams(location.search).get('date');
  const dev = !('update_url' in (globalThis.chrome?.runtime?.getManifest?.() || {}));
  return (p && dev && parseIsoDate(p)) || new Date();
}

async function openApp(hash = '') {
  const base = chrome.runtime.getURL('app.html');
  const tabs = await chrome.tabs.query({ url: `${base}*` });
  if (tabs.length) {
    const tab = tabs[0];
    await chrome.tabs.update(tab.id, { active: true, ...(hash ? { url: base + hash } : {}) });
    await chrome.windows.update(tab.windowId, { focused: true });
  } else {
    await chrome.tabs.create({ url: base + hash });
  }
  window.close();
}

function render() {
  const list = $('#p-list');
  const actions = $('#p-actions');
  clear(list);
  clear(actions);
  $('#p-title').textContent = t('appShort');
  const streakEl = $('#p-streak');
  const active = season.resolutions.filter((r) => !r.archived);

  if (ctx.phase !== 'active') {
    streakEl.hidden = true;
    $('#p-sub').textContent = ctx.phase === 'before' ? plural('daysToStart', ctx.daysToStart) : ctx.phase === 'after' ? t('merryChristmas') : plural('daysToStart', ctx.daysToStart);
    actions.append(h('button', { class: 'btn btn-primary', type: 'button', onclick: () => openApp(active.length ? '' : '#welcome') }, active.length ? `📅 ${t('openCalendar')}` : `✨ ${t('addFirst')}`));
    return;
  }

  const streak = currentStreak(season, ctx.dayIndex);
  streakEl.hidden = false;
  streakEl.textContent = `🔥 ${streak}`;
  streakEl.title = plural('streakDays', streak);
  $('#p-sub').textContent = `${t('dayXofY', ctx.dayIndex, ctx.length)} · ${ctx.daysToChristmasEve === 0 ? t('christmasEveToday') : plural('toChristmasEve', ctx.daysToChristmasEve)}`;

  const today = resolutionsForDay(season, ctx.dayIndex);
  if (!today.length) {
    list.append(h('div', { class: 'p-empty' }, h('div', { class: 'big', 'aria-hidden': 'true' }, '🎄'), h('p', { class: 'muted' }, t('emptyText'))));
    actions.append(h('button', { class: 'btn btn-primary', type: 'button', onclick: () => openApp('#welcome') }, `✨ ${t('addFirst')}`));
    return;
  }
  today.forEach((r) => {
    const checked = isChecked(season, ctx.dayIndex, r.id);
    const row = h('div', { class: `res-row compact${checked ? ' checked' : ''}`, style: { '--res-color': r.color } });
    const btn = h('button', { class: 'res-main', type: 'button', role: 'checkbox', 'aria-checked': String(checked) },
      h('span', { class: 'check', 'aria-hidden': 'true' }, s('svg', { viewBox: '0 0 24 24' }, s('path', { d: 'M5 12.5l4.2 4.2L19 7', fill: 'none', stroke: 'currentColor', 'stroke-width': 3, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }))),
      h('span', { class: 'res-emoji', 'aria-hidden': 'true' }, r.emoji),
      h('span', { class: 'res-text' }, r.text));
    btn.addEventListener('click', async () => {
      row.classList.toggle('checked');
      btn.setAttribute('aria-checked', String(row.classList.contains('checked')));
      if (row.classList.contains('checked')) {
        row.classList.add('sparkle');
        playTick();
      }
      const res = await toggleCheck(ctx, ctx.dayIndex, r.id);
      season = res.season;
      if (res.becameComplete) {
        confetti({ count: 50, duration: 1300 });
        playChime();
      }
      renderFooter();
    });
    row.append(btn);
    list.append(row);
  });
  renderFooter();
}

function renderFooter() {
  const actions = clear($('#p-actions'));
  const st = dayStatus(season, ctx.dayIndex);
  $('#p-streak').textContent = `🔥 ${currentStreak(season, ctx.dayIndex)}`;
  if (st.complete) actions.append(h('p', { class: 'p-done' }, `🌟 ${t('dayComplete')}`));
  if (!season.doorsOpened.includes(ctx.dayIndex)) {
    actions.append(h('button', { class: 'btn btn-gold', type: 'button', onclick: () => openApp('#today-door') }, `🎁 ${t('openTodayDoor')}`));
  }
  actions.append(h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => openApp() }, `📅 ${t('openCalendar')}`));
}

async function boot() {
  await migrateLegacy();
  settings = await getSettings();
  await initI18n(settings.language);
  const dark = settings.theme === 'night' || (settings.theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'night' : 'cream';
  document.documentElement.dataset.mode = settings.mode;
  setSound(settings.sound);
  ctx = getSeasonContext(now());
  season = await getSeason(ctx.seasonYear);
  if (!settings.onboardingDone || settings.legacyPending) {
    openApp(settings.legacyPending ? '' : '#welcome');
    return;
  }
  render();
}

boot();
