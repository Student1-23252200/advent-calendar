/**
 * Service worker: install/update flow, toolbar badge, daily reminder notifications.
 */
import { getSettings, getSeason, migrateLegacy, onStorageChange, saveSettings } from './src/storage.js';
import { getSeasonContext, nextMidnight, nextTimeOfDay } from './src/season.js';
import { dayStatus, currentStreak, resolutionsForDay } from './src/stats.js';
import { initI18n, t, plural } from './src/i18n.js';

const APP_URL = chrome.runtime.getURL('app.html');

async function openApp(hash = '') {
  const tabs = await chrome.tabs.query({ url: `${APP_URL}*` });
  if (tabs.length) {
    await chrome.tabs.update(tabs[0].id, { active: true, url: APP_URL + hash });
    await chrome.windows.update(tabs[0].windowId, { focused: true });
  } else {
    await chrome.tabs.create({ url: APP_URL + hash });
  }
}

async function updateBadge() {
  const ctx = getSeasonContext(new Date());
  if (ctx.phase !== 'active') {
    await chrome.action.setBadgeText({ text: '' });
    return;
  }
  const season = await getSeason(ctx.seasonYear);
  const st = dayStatus(season, ctx.dayIndex);
  if (!st.total) {
    await chrome.action.setBadgeText({ text: '' });
    return;
  }
  const settings = await getSettings();
  await initI18n(settings.language);
  let text = `${st.done}/${st.total}`;
  let color = '#D4A017';
  if (st.complete) {
    text = '✓';
    color = '#1E8449';
  } else if (st.done === 0) color = '#B83227';
  await chrome.action.setBadgeText({ text });
  await chrome.action.setBadgeBackgroundColor({ color });
  if (chrome.action.setBadgeTextColor) await chrome.action.setBadgeTextColor({ color: '#FFFFFF' });
  await chrome.action.setTitle({ title: `${t('appShort')} — ${t('dayXofY', ctx.dayIndex, ctx.length)} · ${t('doneOfTotal', st.done, st.total)}` });
}

async function scheduleAlarms() {
  const settings = await getSettings();
  await chrome.alarms.create('midnight', { when: nextMidnight() });
  await chrome.alarms.clear('reminder');
  if (settings.reminder.enabled) {
    await chrome.alarms.create('reminder', { when: nextTimeOfDay(settings.reminder.time), periodInMinutes: 1440 });
  }
}

async function maybeRemind() {
  const settings = await getSettings();
  if (!settings.reminder.enabled || !settings.onboardingDone) return;
  const ctx = getSeasonContext(new Date());
  if (ctx.phase !== 'active') return;
  if (settings.lastReminder === ctx.todayIso) return;
  const season = await getSeason(ctx.seasonYear);
  if (!resolutionsForDay(season, ctx.dayIndex).length) return;
  const st = dayStatus(season, ctx.dayIndex);
  if (st.complete) return;
  await initI18n(settings.language);
  const streak = currentStreak(season, ctx.dayIndex);
  const left = st.total - st.done;
  const advent = settings.mode === 'advent';
  const title = `${advent ? '🕯️' : '🎄'} ${t('dayXofY', ctx.dayIndex, ctx.length)}`;
  let message;
  if (streak >= 2) message = t('notifStreak', plural('streakDays', streak));
  else if (!season.doorsOpened.includes(ctx.dayIndex)) message = t('notifDoor', plural('resolutionsLeft', left));
  else message = advent ? t('notifAdvent', plural('resolutionsLeft', left)) : t('notifChristmas', plural('resolutionsLeft', left));
  chrome.notifications.create(`remind-${ctx.todayIso}`, {
    type: 'basic',
    iconUrl: 'icons/icon128.png',
    title,
    message,
    priority: 1,
  });
  await saveSettings({ lastReminder: ctx.todayIso });
}

chrome.runtime.onInstalled.addListener(async ({ reason }) => {
  const hadLegacy = await migrateLegacy();
  if (reason === 'install') await openApp('#welcome');
  else if (reason === 'update' && hadLegacy) await openApp();
  await scheduleAlarms();
  await updateBadge();
});

chrome.runtime.onStartup.addListener(async () => {
  await scheduleAlarms();
  await updateBadge();
});

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name === 'midnight') {
    await updateBadge();
    await chrome.alarms.create('midnight', { when: nextMidnight() });
  } else if (alarm.name === 'reminder') {
    await maybeRemind();
  }
});

chrome.notifications.onClicked.addListener(async (id) => {
  chrome.notifications.clear(id);
  await openApp();
});

onStorageChange(async (changes) => {
  if (changes.settings) {
    const o = changes.settings.oldValue?.reminder;
    const n = changes.settings.newValue?.reminder;
    if (!o || !n || o.enabled !== n.enabled || o.time !== n.time) await scheduleAlarms();
  }
  await updateBadge();
});
