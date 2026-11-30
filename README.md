# Kalendarz Adwentowy – Postanowienia i Nawyki (v2.0)

Rozszerzenie Chrome (Manifest V3) do tworzenia i śledzenia postanowień adwentowych w formie kalendarza z okienkami.

## Struktura

```
extension/            ← to idzie do Chrome Web Store (zip)
  manifest.json
  app.html / app.js   ← pełny widok w karcie (Dziś, wieniec/choinka, okienka, modale)
  popup.html / .js    ← szybkie odhaczanie z paska
  background.js       ← badge, przypomnienia (alarms + notifications), instalacja/aktualizacja
  src/                ← logika: season, stats, storage (+migracja v1), i18n, content, actions, config
  src/ui/             ← dom (bezpieczny builder), overlay (modal/toast), viz (SVG), confetti, snow, sound, share-card
  styles/             ← base.css (tokeny, komponenty), app.css, popup.css
  content/{pl,en}/    ← 24 okienka × tryb (advent: Wujek 1923 / Douay-Rheims; christmas: ciekawostki)
  _locales/{pl,en}/   ← teksty UI (generowane z tools/gen_messages.py)
  assets/             ← lokalne fonty (woff2), wzory tła (SVG)
tools/
  gen_messages.py     ← jedno źródło tekstów UI → _locales
  qa.mjs              ← headless Chrome przez CDP (bez zależności); EXT=1 ładuje rozszerzenie
  scenarios/          ← visual.mjs (zrzuty), e2e.mjs (przepływy w prawdziwym rozszerzeniu), store.mjs (grafiki CWS)
  store/              ← zrzuty 1280×800 i kafelek 440×280 (PL/EN)
  package.sh          ← testy + zip do dist/
tests/                ← node:test (logika sezonu, statystyki, migracja, treści, i18n, bezpieczeństwo)
```

## Praca lokalna

1. `chrome://extensions` → Tryb dewelopera → **Załaduj rozpakowane** → wskaż folder `extension/`.
2. Symulacja daty (tylko w wersji rozpakowanej): `chrome-extension://<id>/app.html?date=2026-12-07`.
3. Po zmianie tekstów UI: `python3 tools/gen_messages.py`.

## Testy

```bash
node --test tests/*.test.mjs                 # logika + treści + i18n + brak innerHTML/zdalnych zasobów
node tools/qa.mjs tools/scenarios/visual.mjs qa-shots       # zrzuty ekranu (http + localStorage)
EXT=1 node tools/qa.mjs tools/scenarios/e2e.mjs qa-shots    # przepływy w prawdziwym rozszerzeniu
node tools/qa.mjs tools/scenarios/store.mjs tools/store     # grafiki do Chrome Web Store
```

## Wydanie

```bash
zsh tools/package.sh   # → dist/advent-calendar-<wersja>.zip (sprawdza testy i limit 1 MB)
```

Przed publikacją uzupełnij w `extension/src/config.js`:
- `SUPPORT_LINKS.en` – link Buy Me a Coffee / Ko-fi (dla EN; pusty = Suppi),
- `PRIVACY_URL` – strona z polityką prywatności (wymagana w formularzu CWS).

## Uprawnienia (uzasadnienie do CWS)

- `storage` – zapis postanowień i ustawień lokalnie w przeglądarce,
- `alarms` – codzienne przypomnienie i odświeżenie licznika o północy,
- `notifications` – jedno przypomnienie dziennie, tylko gdy coś zostało do odhaczenia.

Brak zbierania danych, brak żądań sieciowych, brak reklam.
