/**
 * Central configuration. Change season parameters / links here.
 */

/** Season starts on December 1st (month index 11) and lasts 24 days. */
export const SEASON = Object.freeze({
  startMonth: 11, // 0-based (11 = December)
  startDay: 1,
  length: 24,
});

export const MAX_RESOLUTIONS = 12;

/** Support links per UI language. Both point to Buy Me a Coffee; Suppi (BLIK) kept as an alternative. */
export const BMC_URL = 'https://buymeacoffee.com/freehead';
export const SUPPORT_LINKS = Object.freeze({
  pl: BMC_URL,
  en: BMC_URL,
});

export const PRIVACY_URL = ''; // TODO(author): link to the privacy policy page (e.g. GitHub Pages)

/** Chrome Web Store listing — runtime id equals the store id once published. */
export function storeUrl() {
  const id = globalThis.chrome?.runtime?.id;
  return id ? `https://chromewebstore.google.com/detail/${id}` : 'https://chromewebstore.google.com/';
}

export function supportUrl(lang) {
  return SUPPORT_LINKS[lang] || SUPPORT_LINKS.pl;
}

/** Festive palette for resolutions (name keys are i18n-free, just for code readability). */
export const COLORS = Object.freeze([
  '#C0392B', // christmas red
  '#1E8449', // holly green
  '#D4A017', // star gold
  '#2E86C1', // winter night
  '#7D3C98', // advent purple
  '#D35400', // gingerbread
  '#148F77', // pine
  '#E75480', // gaudete rose
  '#5D6D7E', // winter sky
  '#A04000', // cinnamon
  '#1F618D', // silent night
  '#B7950B', // candlelight
]);

export const EMOJIS = Object.freeze([
  '🙏', '🕯️', '📖', '✝️', '⛪', '💌', '🤝', '🙊',
  '🍬', '🍫', '☕', '🍷', '🥗', '💧', '🍎', '🚭',
  '🚶', '🏃', '🧘', '💪', '🚴', '😴', '⏰', '🛏️',
  '📵', '📱', '📺', '🎮', '📚', '✍️', '🎵', '🎨',
  '🎁', '❤️', '📞', '👪', '🐶', '🌱', '🧹', '💰',
  '⭐', '🎄', '❄️', '☃️', '🔔', '🦌', '🍪', '😊',
]);

/** Onboarding templates per mode. Text keys are resolved via i18n (tpl_*). */
export const TEMPLATES = Object.freeze({
  advent: [
    { key: 'tpl_prayer', emoji: '🙏' },
    { key: 'tpl_rorate', emoji: '🕯️' },
    { key: 'tpl_scripture', emoji: '📖' },
    { key: 'tpl_no_sweets', emoji: '🍬' },
    { key: 'tpl_social_fast', emoji: '📵' },
    { key: 'tpl_good_deed', emoji: '💌' },
    { key: 'tpl_reconcile', emoji: '🤝' },
    { key: 'tpl_no_complaining', emoji: '🙊' },
  ],
  christmas: [
    { key: 'tpl_steps', emoji: '🚶' },
    { key: 'tpl_water', emoji: '💧' },
    { key: 'tpl_social_limit', emoji: '📵' },
    { key: 'tpl_reading', emoji: '📚' },
    { key: 'tpl_silence', emoji: '🧘' },
    { key: 'tpl_sleep', emoji: '😴' },
    { key: 'tpl_kindness', emoji: '🎁' },
    { key: 'tpl_no_sweets', emoji: '🍬' },
  ],
});

export const DEFAULT_SETTINGS = Object.freeze({
  schemaVersion: 2,
  mode: 'advent', // 'advent' | 'christmas'
  language: 'auto', // 'auto' | 'pl' | 'en'
  theme: 'cream', // 'cream' | 'night' | 'auto'
  snow: true,
  sound: false,
  reminder: { enabled: true, time: '20:00' },
  progressViz: 'auto', // 'auto' (by mode) | 'tree' | 'wreath'
  doorOrder: 'shuffled', // 'shuffled' | 'sequential'
  allowBackfill: true,
  onboardingDone: false,
  prompts: { support7: false, supportFinale: false, review: false },
});
