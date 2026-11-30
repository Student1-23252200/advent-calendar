# Chrome Web Store: publikacja krok po kroku

Paczka: `dist/advent-calendar-2.0.0.zip` · Grafiki: `tools/store/` · Polityka prywatności: `docs/privacy.html`

## 0. Przed wysłaniem
1. W `docs/privacy.html` zamień `TWÓJ-EMAIL@example.com` / `YOUR-EMAIL@example.com` na swój adres.
2. Wystaw politykę prywatności publicznie (najprościej GitHub Pages: repo → Settings → Pages → branch `main`, folder `/docs`; adres będzie `https://<login>.github.io/<repo>/privacy.html`).
3. Wpisz ten adres w `extension/src/config.js` → `PRIVACY_URL`, potem `zsh tools/package.sh`.

## 1. Konto deweloperskie
https://chrome.google.com/webstore/devconsole: zaloguj się kontem Google. Jednorazowa opłata rejestracyjna to 5 USD (jeśli konto już masz, pomiń).

## 2. Aktualizacja istniejącego rozszerzenia (zalecane)
Stare „Advent Resolution Tracker” (v1.0) jest w Twoim koncie, więc nie twórz nowego. Wybierz je → **Package** → **Upload new package** → wgraj ZIP. Wersja 2.0.0 jest wyższa niż 1.0, więc istniejący użytkownicy dostaną ją automatycznie, razem z migracją ich danych.
Jeśli to nowa pozycja: **New item** → wgraj ZIP.

## 3. Store listing

### Polski
**Nazwa** (bierze się z manifestu): Kalendarz Adwentowy – Postanowienia i Nawyki
**Krótki opis** (z manifestu): Kalendarz adwentowy postanowień: codzienne okienko z niespodzianką, rosnąca choinka lub wieniec, serie i przypomnienia.
**Kategoria:** Productivity (Produktywność) · **Język:** polski

**Opis szczegółowy:**
```
Adwent to idealny moment, żeby zadbać o siebie: o modlitwę, ruch, sen, mniej ekranu albo dobre uczynki. Kalendarz Adwentowy zamienia Twoje postanowienia w codzienny, świąteczny rytuał.

🎁 CODZIENNE OKIENKA Z NIESPODZIANKĄ
24 drzwiczki w losowej kolejności. Co dzień otwierasz jedne i znajdujesz Słowo na dziś, myśl i dobry uczynek albo ciekawostkę, humor i mini-wyzwanie. Przyszłych okienek nie da się podejrzeć. 😉

🕯️🎄 DWA TRYBY
• Adwent: fragment Pisma (Biblia Jakuba Wujka, 1923), refleksja i uczynek dnia
• Święta: świąteczne ciekawostki, dowcipy i wyzwania
Przełączasz je jednym kliknięciem.

📈 POSTĘP, KTÓRY RZUCA SIĘ W OCZY
• Wieniec adwentowy ze świecami zapalanymi w kolejne niedziele
• Choinka, która dostaje bombkę za każdy zaliczony dzień
• Seria dni z rzędu 🔥 i uczciwe statystyki

⚡ SZYBKO I WYGODNIE
• Odhaczanie jednym kliknięciem z paska przeglądarki
• Licznik na ikonie (np. 2/3)
• Jedno delikatne przypomnienie dziennie, tylko gdy coś zostało
• Gotowe propozycje postanowień na start

⭐ WIGILIJNE PODSUMOWANIE
24 grudnia dostajesz podsumowanie i obrazek do udostępnienia bliskim.

🔒 PRYWATNOŚĆ
Dane zostają tylko w Twojej przeglądarce. Zero reklam, zero śledzenia, działa offline.

Motywy: Kremowy i Cicha noc, opcjonalny śnieg i dzwoneczki. Polski i angielski.
```

### English
**Name:** Advent Calendar – Resolutions & Habit Tracker
**Summary:** Advent calendar for your resolutions: a daily door with a surprise, a growing tree or wreath, streaks and reminders.
**Detailed description:**
```
Advent is the perfect time to look after yourself: prayer, movement, sleep, less screen time or good deeds. Advent Calendar turns your resolutions into a daily festive ritual.

🎁 A DOOR WITH A SURPRISE EVERY DAY
24 doors in shuffled order. Each day you open one to find daily Scripture, a thought and a good deed, or a fun fact, humour and a mini-challenge. Future doors can't be peeked at. 😉

🕯️🎄 TWO MODES
• Advent: Scripture (Douay-Rheims, public domain), a reflection and a good deed
• Christmas: festive facts, jokes and challenges
Switch with one click.

📈 PROGRESS YOU CAN SEE
• An Advent wreath whose candles light up on each Sunday
• A tree that gets an ornament for every completed day
• Streaks 🔥 and honest stats

⚡ QUICK AND EASY
• One-click check-in from the toolbar
• Badge counter on the icon (e.g. 2/3)
• One gentle reminder a day, only if something is left
• Ready-made resolution suggestions

⭐ CHRISTMAS EVE SUMMARY
On December 24 you get a summary and a card to share.

🔒 PRIVACY
Your data stays in your browser. No ads, no tracking, works offline.

Themes: Cream and Silent night, optional snow and bells. Polish and English.
```

## 4. Grafiki
- Ikona sklepu 128×128: `extension/icons/icon128.png` (lub `tools/icon512.png`)
- Zrzuty ekranu 1280×800 (min. 1, max. 5): `tools/store/store-pl-1…5-*.png`, a dla wersji angielskiej `store-en-*`
- Mały kafelek 440×280: `tools/store/store-pl-tile-440x280.png` / `store-en-…`
- (opcjonalnie) Marquee 1400×560 i film

## 5. Zakładka Privacy practices
- **Single purpose:** Śledzenie postanowień adwentowych w formie kalendarza z codziennymi okienkami i przypomnieniami.
- **storage:** zapis postanowień i ustawień lokalnie.
- **alarms:** codzienne przypomnienie i odświeżanie licznika o północy.
- **notifications:** jedno przypomnienie dziennie o niezaliczonych postanowieniach.
- **Remote code:** Nie. **Dane użytkownika:** nie zbieramy (zaznacz brak wszystkich kategorii). Zaznacz trzy oświadczenia o zgodności z polityką.
- **Privacy policy URL:** adres z kroku 0.

## 6. Wysyłka
Submit for review. Weryfikacja trwa zwykle od kilku godzin do kilku dni, przy nowych uprawnieniach (`alarms`, `notifications`) może być dłużej. Wybierz publikację automatyczną po zatwierdzeniu.
