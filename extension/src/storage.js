/**
 * Storage layer: chrome.storage.local with a localStorage fallback (for opening pages outside the extension
 * during development) and an in-memory adapter for tests.
 */
import { DEFAULT_SETTINGS, COLORS } from './config.js';

const hasChrome = typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local;

function createChromeAdapter() {
  return {
    get: (keys) => chrome.storage.local.get(keys),
    set: (obj) => chrome.storage.local.set(obj),
    remove: (keys) => chrome.storage.local.remove(keys),
    getAll: () => chrome.storage.local.get(null),
    onChanged(cb) {
      chrome.storage.onChanged.addListener((changes, area) => {
        if (area === 'local') cb(changes);
      });
    },
  };
}

function createLocalStorageAdapter() {
  const listeners = [];
  const read = (k) => {
    const v = localStorage.getItem(k);
    return v == null ? undefined : JSON.parse(v);
  };
  const emit = (changes) => listeners.forEach((cb) => cb(changes));
  window.addEventListener('storage', (e) => {
    if (e.key) emit({ [e.key]: { newValue: e.newValue && JSON.parse(e.newValue) } });
  });
  return {
    async get(keys) {
      const out = {};
      for (const k of [].concat(keys)) {
        const v = read(k);
        if (v !== undefined) out[k] = v;
      }
      return out;
    },
    async set(obj) {
      const changes = {};
      for (const [k, v] of Object.entries(obj)) {
        localStorage.setItem(k, JSON.stringify(v));
        changes[k] = { newValue: v };
      }
      emit(changes);
    },
    async remove(keys) {
      for (const k of [].concat(keys)) localStorage.removeItem(k);
    },
    async getAll() {
      const out = {};
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        out[k] = read(k);
      }
      return out;
    },
    onChanged(cb) {
      listeners.push(cb);
    },
  };
}

/** In-memory adapter for unit tests. */
export function createMemoryAdapter(initial = {}) {
  const data = structuredClone(initial);
  const listeners = [];
  return {
    data,
    async get(keys) {
      const out = {};
      for (const k of [].concat(keys)) if (k in data) out[k] = structuredClone(data[k]);
      return out;
    },
    async set(obj) {
      Object.assign(data, structuredClone(obj));
      listeners.forEach((cb) => cb(obj));
    },
    async remove(keys) {
      for (const k of [].concat(keys)) delete data[k];
    },
    async getAll() {
      return structuredClone(data);
    },
    onChanged(cb) {
      listeners.push(cb);
    },
  };
}

let adapter = hasChrome ? createChromeAdapter() : typeof localStorage !== 'undefined' ? createLocalStorageAdapter() : createMemoryAdapter();

export function setAdapter(a) {
  adapter = a;
}

export const SETTINGS_KEY = 'settings';
export const LEGACY_KEY = 'adventState';
export const LEGACY_ARCHIVE_KEY = 'season_legacy';
export const seasonKey = (year) => `season_${year}`;

function mergeSettings(stored) {
  const s = { ...DEFAULT_SETTINGS, ...(stored || {}) };
  s.reminder = { ...DEFAULT_SETTINGS.reminder, ...(stored?.reminder || {}) };
  s.prompts = { ...DEFAULT_SETTINGS.prompts, ...(stored?.prompts || {}) };
  return s;
}

export async function getSettings() {
  const r = await adapter.get(SETTINGS_KEY);
  return mergeSettings(r[SETTINGS_KEY]);
}

/** All read-modify-write operations go through one queue so concurrent updates are never lost. */
let writeQueue = Promise.resolve();
function enqueue(run) {
  const p = writeQueue.then(run, run);
  writeQueue = p.catch(() => {});
  return p;
}

export function saveSettings(patch) {
  return enqueue(async () => {
    const cur = await getSettings();
    const next = mergeSettings({
      ...cur,
      ...patch,
      reminder: { ...cur.reminder, ...(patch.reminder || {}) },
      prompts: { ...cur.prompts, ...(patch.prompts || {}) },
    });
    await adapter.set({ [SETTINGS_KEY]: next });
    return next;
  });
}

export function newSeason(year) {
  return {
    year,
    seed: Math.floor(Math.random() * 2 ** 31),
    resolutions: [],
    checks: {},
    backfilled: {},
    doorsOpened: [],
    finaleSeen: false,
    createdAt: new Date().toISOString(),
  };
}

function normalizeSeason(s, year) {
  const base = newSeason(year);
  const out = { ...base, ...s };
  out.resolutions = (out.resolutions || []).map((r, i) => ({
    emoji: '⭐',
    color: COLORS[i % COLORS.length],
    startDay: 1,
    archived: false,
    order: i,
    ...r,
  }));
  out.checks = out.checks || {};
  out.backfilled = out.backfilled || {};
  out.doorsOpened = out.doorsOpened || [];
  return out;
}

/** Returns stored season or a fresh (unsaved) one. */
export async function getSeason(year) {
  const k = seasonKey(year);
  const r = await adapter.get(k);
  return normalizeSeason(r[k], year);
}

export async function hasSeason(year) {
  const k = seasonKey(year);
  const r = await adapter.get(k);
  return Boolean(r[k]);
}

export async function saveSeason(season) {
  await adapter.set({ [seasonKey(season.year)]: season });
  return season;
}

/** Read-modify-write helper, serialised so rapid clicks never lose updates. */
export function updateSeason(year, fn) {
  return enqueue(async () => {
    const s = await getSeason(year);
    const res = fn(s);
    await saveSeason(s);
    return res === undefined ? s : res;
  });
}

export function onStorageChange(cb) {
  adapter.onChanged(cb);
}

/**
 * v1 → v2 migration. v1 stored { resolutions: [{id,text,color}], days: { "1": [id] } } under "adventState".
 * We archive it under "season_legacy" and let the user decide (continue / fresh start) in the UI.
 * @returns {Promise<boolean>} true if legacy data was found and archived
 */
export async function migrateLegacy() {
  const r = await adapter.get([LEGACY_KEY, LEGACY_ARCHIVE_KEY]);
  const old = r[LEGACY_KEY];
  if (!old) return false;
  const resolutions = (old.resolutions || [])
    .filter((x) => x && x.text)
    .map((x, i) => ({
      id: String(x.id || `legacy_${i}`),
      text: String(x.text).slice(0, 60),
      emoji: '⭐',
      color: x.color || COLORS[i % COLORS.length],
      startDay: 1,
      archived: false,
      order: i,
    }));
  const checks = {};
  for (const [day, ids] of Object.entries(old.days || {})) {
    if (Array.isArray(ids) && ids.length) checks[day] = ids.map(String);
  }
  const archive = { ...newSeason(0), year: 0, legacy: true, resolutions, checks };
  if (!r[LEGACY_ARCHIVE_KEY]) await adapter.set({ [LEGACY_ARCHIVE_KEY]: archive });
  await adapter.remove(LEGACY_KEY);
  if (resolutions.length) await saveSettings({ legacyPending: true });
  return true;
}

export async function getLegacyArchive() {
  const r = await adapter.get(LEGACY_ARCHIVE_KEY);
  return r[LEGACY_ARCHIVE_KEY] ? normalizeSeason(r[LEGACY_ARCHIVE_KEY], 0) : null;
}

/** All stored seasons sorted by year desc (excluding legacy). */
export async function listSeasons() {
  const all = await adapter.getAll();
  return Object.keys(all)
    .filter((k) => /^season_\d{4}$/.test(k))
    .map((k) => normalizeSeason(all[k], Number(k.slice(7))))
    .sort((a, b) => b.year - a.year);
}

export async function exportAll() {
  const all = await adapter.getAll();
  return { app: 'advent-resolution-tracker', exportedAt: new Date().toISOString(), data: all };
}

export async function importAll(payload) {
  if (!payload || payload.app !== 'advent-resolution-tracker' || typeof payload.data !== 'object') {
    throw new Error('invalid-backup');
  }
  const allowed = Object.fromEntries(
    Object.entries(payload.data).filter(([k]) => k === SETTINGS_KEY || /^season_(\d{4}|legacy)$/.test(k)),
  );
  await adapter.set(allowed);
}

export async function resetSeason(year) {
  await adapter.remove(seasonKey(year));
}

export function newId() {
  const c = globalThis.crypto;
  return c && c.randomUUID ? `r_${c.randomUUID().slice(0, 8)}` : `r_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}
