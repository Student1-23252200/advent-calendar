/** Content loader for daily surprises (content/<lang>/<mode>.json). */
const cache = new Map();

export async function loadContent(lang, mode) {
  const key = `${lang}/${mode}`;
  if (cache.has(key)) return cache.get(key);
  const path = `content/${lang}/${mode}.json`;
  const url = globalThis.chrome?.runtime?.getURL ? chrome.runtime.getURL(path) : `./${path}`;
  const p = fetch(url)
    .then((r) => {
      if (!r.ok) throw new Error(`content ${key}`);
      return r.json();
    })
    .catch((e) => {
      cache.delete(key);
      throw e;
    });
  cache.set(key, p);
  return p;
}

export function entryForDay(content, day) {
  return content?.days?.find((d) => d.day === day) || null;
}
