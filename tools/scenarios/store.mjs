// Chrome Web Store screenshots (1280×800) + small promo tile (440×280), PL and EN.
const R = {
  pl: [
    { id: 'r1', text: 'Codzienna modlitwa', emoji: '🙏', color: '#7D3C98' },
    { id: 'r2', text: 'Bez słodyczy', emoji: '🍬', color: '#C0392B' },
    { id: 'r3', text: '10 000 kroków', emoji: '🚶', color: '#1E8449' },
  ],
  en: [
    { id: 'r1', text: 'Daily prayer', emoji: '🙏', color: '#7D3C98' },
    { id: 'r2', text: 'No sweets', emoji: '🍬', color: '#C0392B' },
    { id: 'r3', text: '10,000 steps', emoji: '🚶', color: '#1E8449' },
  ],
};
const CAP = {
  pl: [
    ['Codziennie nowe okienko 🎁', 'Słowo na dziś, myśl i dobry uczynek albo świąteczna ciekawostka'],
    ['Twoje postanowienia adwentowe', 'Odhaczaj, buduj serię 🔥 i patrz, jak rośnie wieniec'],
    ['Choinka ubiera się razem z Tobą 🎄', 'Tryb Święta i motyw Cicha noc'],
    ['Jedno kliknięcie z paska przeglądarki', 'Szybkie odhaczanie i delikatne przypomnienia'],
    ['Wigilijne podsumowanie do udostępnienia', 'Pochwal się wytrwałością przy opłatku ⭐'],
  ],
  en: [
    ['A new door every day 🎁', 'Daily Scripture, a thought and a good deed, or a festive fun fact'],
    ['Your Advent resolutions', 'Check in, build a streak 🔥 and watch your wreath grow'],
    ['Your tree grows with you 🎄', 'Christmas mode with the Silent night theme'],
    ['One click from the toolbar', 'Quick check-ins and gentle reminders'],
    ['A shareable Christmas Eve summary', 'Celebrate your perseverance ⭐'],
  ],
};

function season(lang, upto, opened, extra = {}) {
  const resolutions = R[lang].map((r, i) => ({ ...r, startDay: 1, archived: false, order: i }));
  const checks = {};
  for (let d = 1; d < upto; d++) checks[d] = d % 4 === 0 ? ['r1'] : d % 5 === 0 ? ['r1', 'r3'] : ['r1', 'r2', 'r3'];
  return { year: 2026, seed: 12345, resolutions, checks, backfilled: {}, doorsOpened: opened, finaleSeen: false, createdAt: '2026-11-30', ...extra };
}
async function seed(page, settings, s) {
  await page.eval(`localStorage.clear(); localStorage.setItem('settings', ${JSON.stringify(JSON.stringify(settings))}); localStorage.setItem('season_2026', ${JSON.stringify(JSON.stringify(s))}); true`);
}
const frame = (src, [t, s], extra = '') => `/store-frame.html?src=${encodeURIComponent(src)}&t=${encodeURIComponent(t)}&s=${encodeURIComponent(s)}${extra}`;
const range = (n) => Array.from({ length: n }, (_, i) => i + 1);

export default async function (page) {
  for (const lang of ['pl', 'en']) {
    const base = { schemaVersion: 2, onboardingDone: true, snow: false, sound: false, language: lang, prompts: { support7: true, supportFinale: false, review: true } };
    await page.viewport(1280, 800);
    await page.goto('/store-frame.html', 300);

    await seed(page, { ...base, mode: 'advent', theme: 'cream' }, season(lang, 7, range(6)));
    await page.goto(frame('/app.html?date=2026-12-07#today-door', CAP[lang][0]), 2200);
    await page.shot(`store-${lang}-1-door`);

    await seed(page, { ...base, mode: 'advent', theme: 'cream' }, season(lang, 8, range(7)));
    await page.goto(frame('/app.html?date=2026-12-07', CAP[lang][1]), 1800);
    await page.shot(`store-${lang}-2-main`);

    await seed(page, { ...base, mode: 'christmas', theme: 'night' }, season(lang, 14, range(13)));
    await page.goto(frame('/app.html?date=2026-12-13', CAP[lang][2], '&night=1'), 1800);
    await page.shot(`store-${lang}-3-tree`);

    await seed(page, { ...base, mode: 'advent', theme: 'cream' }, season(lang, 7, range(6)));
    await page.goto(frame('/popup.html?date=2026-12-07', CAP[lang][3], '&popup=1'), 1500);
    await page.shot(`store-${lang}-4-popup`);

    await seed(page, { ...base, mode: 'advent', theme: 'cream' }, season(lang, 25, range(24), { finaleSeen: true }));
    await page.goto(frame('/app.html?date=2026-12-24#finale', CAP[lang][4]), 3200);
    await page.shot(`store-${lang}-5-finale`);

    await page.viewport(440, 280);
    await page.goto(`/store-frame.html?tile=1&t=${encodeURIComponent(lang === 'pl' ? 'Kalendarz Adwentowy' : 'Advent Calendar')}&s=${encodeURIComponent(lang === 'pl' ? 'Postanowienia i nawyki' : 'Resolutions & habits')}`, 800);
    await page.shot(`store-${lang}-tile-440x280`);
  }
}
