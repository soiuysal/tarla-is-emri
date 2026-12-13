# 10. Weather

**Purpose:** Regional weather at a glance for planning spraying, sowing and harvest: a badge in the top bar for both roles, and a separate forecast page with cloud imagery and hourly charts.

**Door:** `hava`

**Files:** `web/js/hava/hava-yardimci.js` (`HavaYardimci`: pure data, no DOM/network), `hava/hava-getir.js` (`HavaGetir`: the only network call), `hava/hava-widget.js` (`HavaWidget`: top-bar badge + menu), `web/hava.html` + `web/js/hava/hava.js` (`HavaSayfa`: forecast page), `web/css/hava.css`, `#hava-widget` rules in `tarlalar.css` / `kabuk.css`. Tests: `test/hava-yardimci.test.js`, `test/hava-getir.test.js`.

**Depends on:** Open-Meteo (`api.open-meteo.com`, no key, CORS open), Windy embed (`embed.windy.com`, no key), Chart.js 4.6.3 from jsDelivr with SRI hash, `Depo` (localStorage). **No Apps Script API, token or Sheet involved.**

## 10.1 Data source & privacy
- One regional point for all fields: `HavaYardimci.KONUM` (Evreşe, 40.66528 / 26.88028). Both badge and page use it; no per-field weather.
- The Open-Meteo request carries only these fixed coordinates (also the server-side completion record, 4.9); nothing about fields, jobs, users or tokens leaves the app. Keep it that way.
- `openMeteoUrl` asks for 7 days, `timezone=Europe/Istanbul`, current weather, hourly (temperature, precipitation, wind speed/direction/gusts, weathercode) and daily (max/min, precipitation sum, weathercode).
- `HavaGetir.getir` rejects on HTTP errors and on responses without a valid `current_weather` (`guncelOzet` returns null).

## 10.2 Top-bar badge (`hava-widget.js`)
- Lives in the shared `#ust-bar`, so drivers and manager both see it. Started in `uygulama/baslat.js` only when the session is valid (`Oturum.gecerliMi()`).
- Shows icon + rounded °C. Tap opens `#hava-menu` with "📈 Hava tahminini gör" → `hava.html`; outside tap closes it. In manager mode the badge sits at the right edge, so the menu is right-aligned (`#ust-bar.kabuklu #hava-menu`) and never leaves the screen.
- Refresh every 30 min, independent of the 20 s `durum` loop; on becoming visible, refresh only if the cache is older than 30 min.
- Offline/failure: shows the cached value (`Depo` key `hava`); if older than 1 h (`BAYATLIK_ESIGI_MS`) appends the time ("☀️ 18° · 10:42"). No cache at all: "🌡️ --°". The badge is never blank.
- The three `hava-*.js` files are precached by `sw.js`.

## 10.3 Forecast page (`hava.html`, `hava.js`)
- Standalone page, `noindex`, no login. Back button: `history.back()`, else `index.html`.
- Sections: Windy cloud map (`overlay=clouds`, ECMWF, Turkish, km/h, °C, lazy iframe); 7 daily cards (day, icon, max/min, rain); hourly charts for temperature (line), wind speed (bar, direction letter in tooltip) with gusts, precipitation (bar).
- Tapping a day card shows that day's 24 hours in the charts; default is today (Istanbul date).
- Opens from cache first, then fetches. Stale data (>1 h) shows "Veriler güncel değil · son güncelleme HH:MM". No data: "Hava verisi alınamadı."; Chart.js missing: "Grafikler yüklenemedi."
- Not in the SW precache: the page needs the network (cached data is still shown if the HTML loads).
- Attribution line must stay: "Veri: Open-Meteo (ECMWF/DWD) · Bulut: Windy.com (EUMETSAT)".

## 10.4 Formatting rules (`HavaYardimci`)
- Weathercode → icon + Turkish text table; unknown codes fall back to "☁️ Bilinmiyor".
- Wind direction as 8 Turkish compass letters (K, KD, D, GD, G, GB, B, KB); invalid input → empty string, never throws.
- Dates via `Intl` in `tr-TR`; "today" and clock times in Europe/Istanbul.

## Licence condition (accepted 2026-12-09)
- Windy staff say the free embed is for websites/media, not apps (official ToS unclear). Risk accepted because `hava.html` is a plain, private, non-commercial web page.
- **Never hide or alter the Windy logo/link inside the embed.**

## Out of scope
Per-field weather · custom Windy layer controls · automatic "good spraying day" alerts (v2 candidate). The only backend use of weather is the completion record in 4.9 (`isler/TamamlamaHavasi.gs`, same Evreşe point, hourly data); keep its weathercode table and compass letters in step with `HavaYardimci`.

## Known issues
- Moving to a packaged app or a commercial product breaks the licence assumption above: the Windy embed must be re-checked or replaced (e.g. a licensed tile source) before that step.
- Uses emoji icons; `web/CLAUDE.md` UI principles prefer one inline-SVG icon set.

## Design history
`docs/superpowers/specs/2026-12-09-hava-durumu-design.md` (spec says 40.4/26.6; code moved to the Evreşe point), plan `docs/superpowers/plans/2026-12-09-hava-durumu.md`, merged in PR #1.
