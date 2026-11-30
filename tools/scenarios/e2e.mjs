// End-to-end flows inside the real extension (EXT=1). Asserts via chrome.storage.
const assert = (c, m) => { if (!c) throw new Error('ASSERT: ' + m); };

export default async function (page) {
  const E = `chrome-extension://${page.extId}`;
  const store = () => page.eval(`chrome.storage.local.get(null)`);
  await page.viewport(1280, 900);

  // 1. Fresh install → onboarding
  await page.goto(`${E}/app.html?date=2026-12-01`, 1500);
  assert(await page.eval(`!!document.querySelector('.modal-onboarding')`), 'onboarding visible');
  await page.click('.onb .btn-primary', 400); // mode → resolutions
  await page.eval(`[...document.querySelectorAll('.tpl-chip')].slice(0,3).forEach(b => b.click()); true`);
  await page.sleep(200);
  await page.click('.onb .modal-actions .btn-primary', 400); // → reminder
  await page.click('.onb .modal-actions .btn-primary', 400); // → done
  await page.shot('e2e-01-onb-done');
  await page.click('.onb .modal-actions .btn-primary', 1200); // start
  let st = await store();
  assert(st.season_2026?.resolutions?.length === 3, 'three resolutions created, got ' + st.season_2026?.resolutions?.length);
  assert(st.settings.onboardingDone === true, 'onboarding done');

  // 2. Check all today's resolutions quickly (tests write queue)
  await page.eval(`document.querySelectorAll('#today .res-main').forEach(b => b.click()); true`);
  await page.sleep(1200);
  st = await store();
  assert(st.season_2026.checks['1'].length === 3, 'all 3 checked, got ' + JSON.stringify(st.season_2026.checks));
  assert(await page.eval(`!!document.querySelector('.complete-banner')`), 'complete banner');
  await page.shot('e2e-02-complete');

  // 3. Add resolution via editor
  await page.click('#today .add-btn', 400);
  await page.eval(`(() => { const i = document.querySelector('.modal-editor input'); i.value = 'Test <b>xss</b>'; document.querySelectorAll('.emoji-opt')[5].click(); document.querySelector('.modal-editor form').requestSubmit(); return true; })()`);
  await page.sleep(800);
  st = await store();
  assert(st.season_2026.resolutions.length === 4, 'added 4th');
  assert(await page.eval(`[...document.querySelectorAll('.res-text')].some(e => e.textContent === 'Test <b>xss</b>') && !document.querySelector('.res-text b')`), 'text rendered safely');

  // 4. Remove + undo
  await page.eval(`document.querySelectorAll('#today .res-edit')[3].click(); true`);
  await page.sleep(400);
  await page.eval(`[...document.querySelectorAll('.modal-editor .btn')].find(b => b.classList.contains('danger-text')).click(); true`);
  await page.sleep(700);
  st = await store();
  assert(st.season_2026.resolutions[3].archived === true, 'archived');
  await page.click('.toast-action', 800);
  st = await store();
  assert(st.season_2026.resolutions[3].archived === false, 'undo restored');

  // 5. Open today door → modal with verse
  await page.click('.door-today', 1300);
  assert(await page.eval(`!!document.querySelector('.modal-day .verse blockquote')`), 'verse visible');
  await page.shot('e2e-03-door');
  await page.click('.modal-day .btn-primary', 500);
  st = await store();
  assert(st.season_2026.doorsOpened.includes(1), 'door 1 opened');

  // 6. Future door shakes + toast
  await page.eval(`document.querySelector('.door-future').click(); true`);
  await page.sleep(300);
  assert(await page.eval(`!!document.querySelector('.toast')`), 'locked toast');

  // 7. Settings: switch to Christmas + night + English
  await page.click('#btn-settings', 500);
  await page.eval(`(() => { const s = document.querySelectorAll('.modal-settings select'); s[0].value='christmas'; s[0].dispatchEvent(new Event('change')); s[1].value='en'; s[1].dispatchEvent(new Event('change')); s[2].value='night'; s[2].dispatchEvent(new Event('change')); return true; })()`);
  await page.sleep(1200);
  assert(await page.eval(`document.documentElement.dataset.theme === 'night' && document.documentElement.lang === 'en' && document.documentElement.dataset.mode === 'christmas'`), 'theme+lang+mode applied');
  await page.shot('e2e-04-settings-en-night');
  await page.eval(`document.querySelector('.modal-settings .modal-close').click(); true`);
  await page.sleep(400);
  await page.shot('e2e-05-en-night', { fullPage: true });

  // 8. Popup
  await page.viewport(360, 460);
  await page.goto(`${E}/popup.html?date=2026-12-02`, 1200);
  await page.shot('e2e-06-popup-day2');
  await page.eval(`document.querySelector('.res-main').click(); true`);
  await page.sleep(600);
  st = await store();
  assert(st.season_2026.checks['2']?.length === 1, 'popup check saved');

  // 9. Legacy migration flow
  await page.viewport(1280, 900);
  await page.goto(`${E}/app.html?date=2026-12-03`, 600);
  await page.eval(`chrome.storage.local.clear().then(() => chrome.storage.local.set({ adventState: { resolutions: [{ id: '1', text: 'bed time 22:30', color: '#34495E' }, { id: '2', text: 'exercise', color: '#D35400' }], days: { 1: ['1','2'], 2: ['1'] } } })).then(() => true)`);
  await page.goto(`${E}/app.html?date=2026-12-03`, 1500);
  assert(await page.eval(`!!document.querySelector('.feature-list')`), 'whats new shown');
  await page.shot('e2e-07-whatsnew');
  await page.click('.onb .btn-primary', 400); // intro → mode
  await page.click('.onb .modal-actions .btn-primary', 400); // mode → res
  await page.shot('e2e-08-carry');
  await page.click('.onb .modal-actions .btn-primary', 400); // → reminder
  await page.click('.onb .modal-actions .btn-primary', 400); // → done
  await page.click('.onb .modal-actions .btn-primary', 1000); // start
  st = await store();
  assert(st.season_2026.resolutions.map((r) => r.text).join('|') === 'bed time 22:30|exercise', 'legacy carried: ' + JSON.stringify(st.season_2026.resolutions));
  assert(!st.adventState && st.season_legacy, 'legacy archived');
  assert(st.settings.legacyPending === false, 'legacy flag cleared');

  // 10. Badge set by service worker (real date may be outside season → '' allowed)
  const badge = await page.eval(`chrome.action.getBadgeText({})`);
  console.log('badge (real date):', JSON.stringify(badge));
  console.log('E2E OK');
}
