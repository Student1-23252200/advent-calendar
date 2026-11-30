import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getSeasonContext, adventSundays, litCandles, shuffledDays, isDayUnlocked, nextTimeOfDay, isoDate } from '../extension/src/season.js';
import { dayStatus, successRate, currentStreak, bestStreak, resolutionStats, summary } from '../extension/src/stats.js';
import { setAdapter, createMemoryAdapter, migrateLegacy, getLegacyArchive, getSettings, getSeason, saveSeason, importAll, exportAll } from '../extension/src/storage.js';

const d = (s) => { const [y, m, dd] = s.split('-').map(Number); return new Date(y, m - 1, dd, 12); };

test('season phases at boundaries', () => {
  assert.equal(getSeasonContext(d('2026-11-30')).phase, 'before');
  assert.equal(getSeasonContext(d('2026-11-30')).daysToStart, 1);
  const dec1 = getSeasonContext(d('2026-12-01'));
  assert.equal(dec1.phase, 'active');
  assert.equal(dec1.dayIndex, 1);
  assert.equal(dec1.daysToChristmasEve, 23);
  const dec24 = getSeasonContext(d('2026-12-24'));
  assert.equal(dec24.dayIndex, 24);
  assert.equal(dec24.daysToChristmasEve, 0);
  assert.equal(getSeasonContext(d('2026-12-25')).phase, 'after');
  assert.equal(getSeasonContext(d('2026-12-31')).phase, 'after');
  const jan = getSeasonContext(d('2027-01-01'));
  assert.equal(jan.phase, 'off');
  assert.equal(jan.seasonYear, 2026);
  assert.equal(jan.nextSeasonYear, 2027);
  assert.equal(getSeasonContext(d('2027-10-31')).phase, 'off');
  assert.equal(getSeasonContext(d('2027-11-01')).phase, 'before');
});

test('unlocking days', () => {
  const ctx = getSeasonContext(d('2026-12-07'));
  assert.ok(isDayUnlocked(ctx, 7));
  assert.ok(isDayUnlocked(ctx, 1));
  assert.ok(!isDayUnlocked(ctx, 8));
  assert.ok(!isDayUnlocked(getSeasonContext(d('2026-11-30')), 1));
  assert.ok(isDayUnlocked(getSeasonContext(d('2026-12-28')), 24));
});

test('advent sundays 2026–2030', () => {
  const fmt = (y) => adventSundays(y).map(isoDate);
  assert.deepEqual(fmt(2026), ['2026-11-29', '2026-12-06', '2026-12-13', '2026-12-20']);
  assert.deepEqual(fmt(2027), ['2027-11-28', '2027-12-05', '2027-12-12', '2027-12-19']);
  assert.deepEqual(fmt(2028), ['2028-12-03', '2028-12-10', '2028-12-17', '2028-12-24']);
  assert.deepEqual(fmt(2029), ['2029-12-02', '2029-12-09', '2029-12-16', '2029-12-23']);
  assert.deepEqual(fmt(2030), ['2030-12-01', '2030-12-08', '2030-12-15', '2030-12-22']);
  assert.equal(litCandles(d('2026-12-01'), 2026), 1);
  assert.equal(litCandles(d('2026-12-13'), 2026), 3);
  assert.equal(litCandles(d('2026-12-24'), 2026), 4);
});

test('shuffle is stable and a permutation', () => {
  const a = shuffledDays(42);
  assert.deepEqual(a, shuffledDays(42));
  assert.deepEqual([...a].sort((x, y) => x - y), Array.from({ length: 24 }, (_, i) => i + 1));
  assert.notDeepEqual(a, shuffledDays(43));
});

test('nextTimeOfDay', () => {
  const now = new Date(2026, 11, 5, 21, 0);
  assert.equal(new Date(nextTimeOfDay('20:00', now)).getDate(), 6);
  assert.equal(new Date(nextTimeOfDay('22:30', now)).getHours(), 22);
});

const S = () => ({
  resolutions: [
    { id: 'a', startDay: 1, archived: false },
    { id: 'b', startDay: 1, archived: false },
    { id: 'late', startDay: 5, archived: false },
    { id: 'gone', startDay: 1, archived: true },
  ],
  checks: { 1: ['a', 'b', 'gone'], 2: ['a', 'b'], 3: ['a'], 4: ['a', 'b'], 5: ['a', 'b', 'late'], 6: ['a', 'b', 'late'] },
  backfilled: {},
  doorsOpened: [1, 2],
});

test('day status ignores archived and not-yet-started resolutions', () => {
  const s = S();
  assert.deepEqual(dayStatus(s, 1), { done: 2, total: 2, complete: true, partial: false });
  assert.equal(dayStatus(s, 3).complete, false);
  assert.equal(dayStatus(s, 4).total, 2);
  assert.equal(dayStatus(s, 5).total, 3);
});

test('success rate counts only elapsed days (fixes v1 bug)', () => {
  const s = S();
  // day1 2/2, day2 2/2 → 100% on day 2 (v1 showed 8%)
  assert.equal(successRate(s, 2), 1);
  // up to day 3: 5/6
  assert.equal(successRate(s, 3), 5 / 6);
  assert.equal(successRate({ ...S(), checks: {} }, 0), null);
});

test('streaks: today unfinished does not break the streak', () => {
  const s = S();
  assert.equal(currentStreak(s, 2), 2);
  assert.equal(currentStreak(s, 3), 2); // day 3 incomplete but it's "today"
  assert.equal(currentStreak(s, 4), 1); // day 3 broke it
  assert.equal(currentStreak(s, 7), 3); // 4,5,6 complete, 7 is today & empty
  assert.equal(bestStreak(s, 6), 3);
});

test('per-resolution stats respect startDay', () => {
  const st = resolutionStats(S(), 6);
  const late = st.find((x) => x.id === 'late');
  assert.equal(late.days, 2);
  assert.equal(late.done, 2);
  assert.equal(late.perDay[0], 'na');
  assert.equal(late.perDay[6], 'future');
  assert.equal(st.length, 3);
  assert.equal(summary(S(), 6).completeDays, 5);
});

test('legacy v1 migration archives data and flags the UI', async () => {
  const mem = createMemoryAdapter({
    adventState: {
      resolutions: [{ id: '1733000000000', text: 'bed time 22:30', color: '#34495E' }, { id: '1733000000001', text: 'exercise', color: '#D35400' }],
      days: { 1: ['1733000000000', '1733000000001'], 2: ['1733000000000'], 3: [] },
    },
  });
  setAdapter(mem);
  assert.equal(await migrateLegacy(), true);
  assert.equal(mem.data.adventState, undefined);
  const arch = await getLegacyArchive();
  assert.equal(arch.resolutions.length, 2);
  assert.equal(arch.resolutions[0].text, 'bed time 22:30');
  assert.equal(arch.resolutions[0].emoji, '⭐');
  assert.deepEqual(arch.checks['2'], ['1733000000000']);
  assert.equal(arch.checks['3'], undefined);
  assert.equal((await getSettings()).legacyPending, true);
  // second run is a no-op
  assert.equal(await migrateLegacy(), false);
  // current season is untouched / fresh
  const s26 = await getSeason(2026);
  assert.equal(s26.resolutions.length, 0);
});

test('backup round trip only imports known keys', async () => {
  const mem = createMemoryAdapter({});
  setAdapter(mem);
  const s = await getSeason(2026);
  s.resolutions.push({ id: 'x', text: 'Test', emoji: '⭐', color: '#000', startDay: 1, archived: false, order: 0 });
  await saveSeason(s);
  const dump = await exportAll();
  const mem2 = createMemoryAdapter({});
  setAdapter(mem2);
  dump.data.evil = 'nope';
  await importAll(dump);
  assert.equal(mem2.data.evil, undefined);
  assert.equal((await getSeason(2026)).resolutions[0].text, 'Test');
  await assert.rejects(importAll({ foo: 1 }));
});
