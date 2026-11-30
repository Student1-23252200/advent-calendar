// Visual QA scenario for app + popup (served over http; storage falls back to localStorage).
const R = [
  { id: 'r1', text: 'Codzienna modlitwa', emoji: '🙏', color: '#7D3C98', startDay: 1, archived: false, order: 0 },
  { id: 'r2', text: 'Bez słodyczy', emoji: '🍬', color: '#C0392B', startDay: 1, archived: false, order: 1 },
  { id: 'r3', text: '10 000 kroków', emoji: '🚶', color: '#1E8449', startDay: 1, archived: false, order: 2 },
];
function season(upto, opened) {
  const checks = {};
  for (let d = 1; d < upto; d++) checks[d] = d % 4 === 0 ? ['r1'] : d % 5 === 0 ? ['r1', 'r3'] : ['r1', 'r2', 'r3'];
  return { year: 2026, seed: 12345, resolutions: R, checks, backfilled: {}, doorsOpened: opened, finaleSeen: false, createdAt: '2026-11-30' };
}
async function seed(page, settings, s) {
  await page.eval(`localStorage.clear(); localStorage.setItem('settings', ${JSON.stringify(JSON.stringify(settings))}); ${s ? `localStorage.setItem('season_2026', ${JSON.stringify(JSON.stringify(s))});` : ''} true`);
}
const base = { schemaVersion: 2, onboardingDone: true, snow: false, sound: false, language: 'pl' };

export default async function (page) {
  const only = process.env.ONLY || '';
  const want = (k) => !only || only.split(',').includes(k);
  await page.viewport(1280, 900);
  await page.goto('/app.html', 300);

  if (want('onb')) {
    await page.eval('localStorage.clear(); true');
    await page.goto('/app.html?date=2026-12-01', 1200);
    await page.shot('01-onboarding-mode');
    await page.click('.onb .btn-primary', 500);
    await page.shot('02-onboarding-res');
  }

  if (want('main')) {
    await seed(page, { ...base, mode: 'advent', theme: 'cream' }, season(7, [1, 2, 3, 4, 5, 6]));
    await page.goto('/app.html?date=2026-12-07', 1500);
    await page.shot('03-main-advent', { fullPage: true });
    await page.click('.door-today', 1200);
    await page.shot('04-day-modal-advent');
  }

  if (want('xmas')) {
    await seed(page, { ...base, mode: 'christmas', theme: 'night' }, season(13, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]));
    await page.goto('/app.html?date=2026-12-13', 1500);
    await page.eval(`document.querySelectorAll('.res-main')[0].click(); document.querySelectorAll('.res-main')[1].click(); true`);
    await page.sleep(600);
    await page.shot('05-main-christmas-night', { fullPage: true });
    await page.click('.door-today', 1200);
    await page.shot('06-day-modal-christmas');
  }

  if (want('finale')) {
    const s = season(24, Array.from({ length: 23 }, (_, i) => i + 1));
    await seed(page, { ...base, mode: 'advent', theme: 'cream' }, s);
    await page.goto('/app.html?date=2026-12-24', 1500);
    await page.eval(`document.querySelectorAll('.res-main').forEach(b => b.click()); true`);
    await page.sleep(800);
    await page.click('.door-today', 1300);
    await page.click('.modal-day .btn-primary', 1500);
    await page.shot('07-finale');
    await page.eval(`document.querySelector('.modal-finale .modal-card').scrollTop = 99999; true`);
    await page.sleep(800);
    await page.shot('08-finale-share');
  }

  if (want('popup')) {
    await seed(page, { ...base, mode: 'advent', theme: 'cream' }, season(7, [1, 2, 3, 4, 5, 6]));
    await page.viewport(360, 420);
    await page.goto('/popup.html?date=2026-12-07', 1200);
    await page.shot('09-popup');
  }

  if (want('mobile')) {
    await seed(page, { ...base, mode: 'advent', theme: 'cream' }, season(7, [1, 2, 3, 4, 5, 6]));
    await page.viewport(420, 900);
    await page.goto('/app.html?date=2026-12-07', 1500);
    await page.shot('10-mobile', { fullPage: true });
  }

  if (want('settings')) {
    await seed(page, { ...base, mode: 'advent', theme: 'cream' }, season(7, [1, 2, 3, 4, 5, 6]));
    await page.viewport(1280, 900);
    await page.goto('/app.html?date=2026-12-07', 1200);
    await page.click('#btn-settings', 600);
    await page.shot('11-settings');
  }

  if (want('before')) {
    await seed(page, { ...base, mode: 'advent', theme: 'cream' }, { ...season(1, []), checks: {} });
    await page.viewport(1280, 900);
    await page.goto('/app.html?date=2026-11-30', 1200);
    await page.shot('12-before');
  }
}
