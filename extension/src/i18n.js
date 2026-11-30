/**
 * i18n: loads _locales/<lang>/messages.json directly so the user can override the browser language.
 * Messages use Chrome's format { key: { message: "..." } } with $1..$9 positional substitutions.
 * Plural keys: `<key>_one|_few|_many|_other` chosen by Intl.PluralRules.
 */

export const SUPPORTED = ['pl', 'en'];
let lang = 'pl';
let messages = {};
let fallback = {};

function browserLang() {
  const ui = (globalThis.chrome?.i18n?.getUILanguage?.() || globalThis.navigator?.language || 'pl').toLowerCase();
  return ui.startsWith('pl') ? 'pl' : 'en';
}

export function resolveLang(setting) {
  return SUPPORTED.includes(setting) ? setting : browserLang();
}

async function loadJson(path) {
  const url = globalThis.chrome?.runtime?.getURL ? chrome.runtime.getURL(path) : `./${path}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to load ${path}`);
  return res.json();
}

export async function initI18n(setting = 'auto') {
  lang = resolveLang(setting);
  const [m, fb] = await Promise.all([
    loadJson(`_locales/${lang}/messages.json`),
    lang === 'en' ? Promise.resolve(null) : loadJson('_locales/en/messages.json').catch(() => null),
  ]);
  messages = m;
  fallback = fb || m;
  if (globalThis.document) document.documentElement.lang = lang;
  return lang;
}

export function getLang() {
  return lang;
}

/** Translate key with positional substitutions. Missing keys render as the key (visible in QA). */
export function t(key, ...subs) {
  const entry = messages[key] || fallback[key];
  if (!entry) return key;
  let s = entry.message;
  subs.forEach((v, i) => {
    s = s.split(`$${i + 1}`).join(String(v));
  });
  return s;
}

export function has(key) {
  return Boolean(messages[key] || fallback[key]);
}

/** Plural-aware translation: plural('days', 5) → "5 dni". The number is $1. */
export function plural(key, n, ...rest) {
  const cat = new Intl.PluralRules(lang).select(n);
  const k = has(`${key}_${cat}`) ? `${key}_${cat}` : `${key}_other`;
  return t(k, n, ...rest);
}

export function formatDate(date, opts = { day: 'numeric', month: 'long' }) {
  return new Intl.DateTimeFormat(lang, opts).format(date);
}

export function formatPercent(x) {
  if (x == null) return '—';
  return new Intl.NumberFormat(lang, { style: 'percent', maximumFractionDigits: 0 }).format(x);
}

/** Apply translations to [data-i18n], [data-i18n-title], [data-i18n-placeholder], [data-i18n-aria]. */
export function applyI18n(root = document) {
  root.querySelectorAll('[data-i18n]').forEach((el) => {
    el.textContent = t(el.dataset.i18n);
  });
  for (const [attr, ds] of [
    ['title', 'i18nTitle'],
    ['placeholder', 'i18nPlaceholder'],
    ['aria-label', 'i18nAria'],
  ]) {
    root.querySelectorAll(`[data-${ds.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase())}]`).forEach((el) => {
      el.setAttribute(attr, t(el.dataset[ds]));
    });
  }
}
