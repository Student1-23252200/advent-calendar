/**
 * Season / date logic. Pure functions — no chrome APIs — so they can be unit-tested in Node.
 */
import { SEASON } from './config.js';

/** @typedef {'before'|'active'|'after'|'off'} Phase */

/** Local date at midnight. */
export function startOfDay(d) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

/** YYYY-MM-DD in local time. */
export function isoDate(d) {
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

/** Parse YYYY-MM-DD as a local date (not UTC). Returns null when invalid. */
export function parseIsoDate(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || '');
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Number.isNaN(d.getTime()) ? null : d;
}

export function seasonStart(year) {
  return new Date(year, SEASON.startMonth, SEASON.startDay);
}

export function seasonEnd(year) {
  return new Date(year, SEASON.startMonth, SEASON.startDay + SEASON.length - 1);
}

const DAY_MS = 86400000;

/** Whole days between two local dates (b - a), DST-safe. */
export function daysBetween(a, b) {
  return Math.round((startOfDay(b) - startOfDay(a)) / DAY_MS);
}

/**
 * Full season context for a given "now".
 * - before: November (prep, countdown)
 * - active: Dec 1..24
 * - after:  Dec 25..31 (summary of this year's season)
 * - off:    Jan..Oct (summary of last year's season, countdown to the next)
 */
export function getSeasonContext(now = new Date()) {
  const today = startOfDay(now);
  const y = today.getFullYear();
  const start = seasonStart(y);
  const end = seasonEnd(y);
  /** @type {Phase} */
  let phase;
  let seasonYear = y;
  if (today >= start && today <= end) phase = 'active';
  else if (today > end) phase = 'after';
  else if (today.getMonth() === SEASON.startMonth - 1) phase = 'before';
  else {
    phase = 'off';
    seasonYear = y - 1; // the season the user can still look back on
  }
  const dayIndex = phase === 'active' ? daysBetween(start, today) + 1 : phase === 'before' ? 0 : SEASON.length;
  const nextStart = today <= end ? start : seasonStart(y + 1);
  const christmasEve = today <= end ? end : seasonEnd(y + 1);
  return {
    today,
    todayIso: isoDate(today),
    phase,
    seasonYear,
    dayIndex, // 1..24 when active; 0 before; 24 after/off
    length: SEASON.length,
    daysToStart: Math.max(0, daysBetween(today, nextStart)),
    daysToChristmasEve: Math.max(0, daysBetween(today, christmasEve)),
    nextSeasonYear: nextStart.getFullYear(),
  };
}

/** Is a day (1..24) openable/editable given the context? */
export function isDayUnlocked(ctx, day) {
  if (ctx.phase === 'before') return false;
  return day <= ctx.dayIndex;
}

/** Dates of the four Sundays of Advent for a year (1st..4th). */
export function adventSundays(year) {
  const christmas = new Date(year, 11, 25);
  // 4th Sunday = last Sunday strictly before Christmas
  const offset = christmas.getDay() === 0 ? 7 : christmas.getDay();
  const fourth = new Date(year, 11, 25 - offset);
  return [21, 14, 7, 0].map((back) => new Date(year, 11, fourth.getDate() - back));
}

/** How many Advent candles are lit on a given date (0..4). */
export function litCandles(date, year = date.getFullYear()) {
  const t = startOfDay(date);
  const sundays = adventSundays(year);
  if (t > new Date(year, 11, 31)) return 4;
  return sundays.filter((s) => s <= t).length;
}

/** Deterministic PRNG (mulberry32). */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Stable shuffled order of day numbers 1..n for a seed. */
export function shuffledDays(seed, n = SEASON.length) {
  const arr = Array.from({ length: n }, (_, i) => i + 1);
  const rnd = mulberry32(seed);
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/** Date (local) of a given season day. */
export function dateOfDay(year, day) {
  return new Date(year, SEASON.startMonth, SEASON.startDay + day - 1);
}

/** Parse "HH:MM" → {h, m}. */
export function parseTime(s) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(s || '');
  if (!m) return { h: 20, m: 0 };
  return { h: Math.min(23, Number(m[1])), m: Math.min(59, Number(m[2])) };
}

/** Next occurrence (ms timestamp) of local time HH:MM after `now`. */
export function nextTimeOfDay(time, now = new Date()) {
  const { h, m } = parseTime(time);
  const t = new Date(now.getFullYear(), now.getMonth(), now.getDate(), h, m, 0, 0);
  if (t <= now) t.setDate(t.getDate() + 1);
  return t.getTime();
}

/** Next local midnight (+5s safety) as ms timestamp. */
export function nextMidnight(now = new Date()) {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 5).getTime();
}
