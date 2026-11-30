import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', 'extension');
const read = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));

for (const lang of ['pl', 'en']) {
  test(`content ${lang}/advent has 24 complete entries`, () => {
    const c = read(`content/${lang}/advent.json`);
    assert.equal(c.days.length, 24);
    c.days.forEach((e, i) => {
      assert.equal(e.day, i + 1);
      for (const k of ['icon', 'tone', 'title', 'ref', 'verse', 'thought', 'deed']) assert.ok(e[k] && String(e[k]).trim(), `${lang} advent day ${e.day} missing ${k}`);
      assert.ok(e.thought.length <= 300, `${lang} advent day ${e.day} thought too long`);
      assert.ok(!/[<>]/.test(JSON.stringify(e)), 'no markup in content');
    });
    assert.ok(c.meta.bible);
  });
  test(`content ${lang}/christmas has 24 complete entries`, () => {
    const c = read(`content/${lang}/christmas.json`);
    assert.equal(c.days.length, 24);
    c.days.forEach((e, i) => {
      assert.equal(e.day, i + 1);
      for (const k of ['icon', 'tone', 'title', 'text', 'challenge']) assert.ok(e[k] && String(e[k]).trim(), `${lang} christmas day ${e.day} missing ${k}`);
      assert.ok(e.text.length <= 300, `${lang} christmas day ${e.day} too long`);
    });
  });
}

test('tones are from the allowed set and mixed', () => {
  for (const lang of ['pl', 'en']) for (const mode of ['advent', 'christmas']) {
    const tones = read(`content/${lang}/${mode}.json`).days.map((d) => d.tone);
    tones.forEach((t) => assert.ok(['motivating', 'funny', 'reflective'].includes(t)));
    for (const t of ['motivating', 'funny', 'reflective']) assert.ok(tones.filter((x) => x === t).length >= 5, `${lang}/${mode} needs ≥5 ${t}`);
  }
});

test('PL and EN content share icons/tones per day', () => {
  for (const mode of ['advent', 'christmas']) {
    const pl = read(`content/pl/${mode}.json`).days;
    const en = read(`content/en/${mode}.json`).days;
    pl.forEach((d, i) => {
      assert.equal(d.icon, en[i].icon);
      assert.equal(d.tone, en[i].tone);
    });
  }
});

test('locale keys: every EN key exists in PL and every code key exists', () => {
  const pl = read('_locales/pl/messages.json');
  const en = read('_locales/en/messages.json');
  for (const k of Object.keys(en)) assert.ok(pl[k], `PL missing ${k}`);
  for (const k of Object.keys(pl)) {
    const base = k.replace(/_(one|few|many|other)$/, '');
    const enOk = en[k] || en[`${base}_other`] || /_(few|many)$/.test(k);
    assert.ok(enOk, `EN missing ${k}`);
  }
  const code = ['app.js', 'popup.js', 'background.js', 'src/i18n.js']
    .map((f) => fs.readFileSync(path.join(ROOT, f), 'utf8')).join('\n')
    + fs.readFileSync(path.join(ROOT, 'app.html'), 'utf8');
  const used = new Set();
  for (const m of code.matchAll(/\bt\('([A-Za-z0-9_]+)'/g)) used.add(m[1]);
  for (const m of code.matchAll(/data-i18n(?:-[a-z]+)?="([A-Za-z0-9_]+)"/g)) used.add(m[1]);
  for (const k of used) assert.ok(pl[k], `key used in code missing from PL: ${k}`);
  for (const m of code.matchAll(/\bplural\('([A-Za-z0-9_]+)'/g)) {
    if (m[1] === 'days') continue; // doc comment
    for (const cat of ['one', 'few', 'many', 'other']) assert.ok(pl[`${m[1]}_${cat}`], `PL plural ${m[1]}_${cat}`);
    for (const cat of ['one', 'other']) assert.ok(en[`${m[1]}_${cat}`], `EN plural ${m[1]}_${cat}`);
  }
  for (const k of ['extName', 'extShortName', 'extDescription']) assert.ok(pl[k] && en[k]);
  assert.ok(en.extName.message.length <= 75 && pl.extName.message.length <= 75);
  assert.ok(pl.extDescription.message.length <= 132 && en.extDescription.message.length <= 132, 'CWS description ≤ 132 chars');
});

test('no innerHTML / eval in source', () => {
  const files = ['app.js', 'popup.js', 'background.js', ...fs.readdirSync(path.join(ROOT, 'src')).filter((f) => f.endsWith('.js')).map((f) => `src/${f}`), ...fs.readdirSync(path.join(ROOT, 'src/ui')).map((f) => `src/ui/${f}`)];
  for (const f of files) {
    const src = fs.readFileSync(path.join(ROOT, f), 'utf8');
    assert.ok(!/\.innerHTML\s*=|insertAdjacentHTML|\beval\(|new Function\(/.test(src), `${f} uses unsafe HTML/eval`);
    assert.ok(!/console\.log\(/.test(src), `${f} contains console.log`);
  }
});

test('no remote resources in pages/styles', () => {
  const files = ['app.html', 'popup.html', 'styles/base.css', 'styles/app.css', 'styles/popup.css'];
  for (const f of files) {
    const src = fs.readFileSync(path.join(ROOT, f), 'utf8');
    assert.ok(!/(src|href)=["']https?:|url\(['"]?https?:/.test(src), `${f} loads remote resources`);
  }
});
