# 10. Weather

**Purpose:** Regional weather at a glance for planning spraying, sowing and harvest: a badge in the top bar for both roles, and a separate forecast page with cloud imagery and hourly charts.

**Door:** `hava`

**Files:** `web/js/hava/hava-yardimci.js` (`HavaYardimci`: pure data, no DOM/network), `hava/hava-ilaclama.js` (`HavaIlaclama`: pure spraying-suitability model, 10.5), `hava/hava-getir.js` (`HavaGetir`: the only network call), `hava/hava-widget.js` (`HavaWidget`: top-bar badge + menu), `web/hava.html` + `web/js/hava/hava.js` (`HavaSayfa`: forecast page), `web/css/hava.css`, `#hava-widget` rules in `tarlalar.css` / `kabuk.css`. Tests: `test/hava-yardimci.test.js`, `test/hava-getir.test.js`.

**Depends on:** Open-Meteo (`api.open-meteo.com`, no key, CORS open), Windy embed (`embed.windy.com`, no key), Chart.js 4.6.3 from jsDelivr with SRI hash, `Depo` (localStorage). **No Apps Script API, token or Sheet involved.**

## 10.1 Data source & privacy
- One regional point for all fields: `HavaYardimci.KONUM` (Evreşe, 40.66528 / 26.88028). Both badge and page use it; no per-field weather.
- The Open-Meteo request carries only these fixed coordinates (also the server-side completion record, 4.9); nothing about fields, jobs, users or tokens leaves the app. Keep it that way.
- `openMeteoUrl` asks for 7 days, `timezone=Europe/Istanbul`, current weather, hourly (temperature, precipitation, wind speed/direction/gusts, weathercode, relative humidity, dew point, temperature at 80 m, precipitation probability) and daily (max/min, precipitation sum, weathercode, sunrise, sunset).
- `HavaGetir.getir` rejects on HTTP errors and on responses without a valid `current_weather` (`guncelOzet` returns null).

## 10.2 Top-bar badge (`hava-widget.js`)
- Lives in the shared `#ust-bar`, so drivers and manager both see it. Started in `uygulama/baslat.js` only when the session is valid (`Oturum.gecerliMi()`).
- Shows icon + rounded °C. Tap opens `#hava-menu` with "📈 Hava tahminini gör" → `hava.html`; outside tap closes it. In manager mode the badge sits at the right edge, so the menu is right-aligned (`#ust-bar.kabuklu #hava-menu`) and never leaves the screen.
- `hava.html` uses the shared top bar (11.10) with a back button; `#hava-geri` goes back in history.
- Refresh every 30 min, independent of the 20 s `durum` loop; on becoming visible, refresh only if the cache is older than 30 min.
- Offline/failure: shows the cached value (`Depo` key `hava`); if older than 1 h (`BAYATLIK_ESIGI_MS`) appends the time ("☀️ 18° · 10:42"). No cache at all: "🌡️ --°". The badge is never blank.
- The four `hava-*.js` files (including `hava-ilaclama.js`) are precached by `sw.js`.

## 10.3 Forecast page (`hava.html`, `hava.js`)
- Standalone page, `noindex`, no login. Back button: `history.back()`, else `index.html`.
- Sections, top to bottom: Windy cloud map (`overlay=clouds`, ECMWF, Turkish, km/h, °C, lazy iframe); 7 daily cards (day, icon, condition text such as "Parçalı bulutlu", max/min, rain, mean humidity `nem %NN`); the agricultural summary (10.6); the collapsible spraying bar "İlaçlama uygunluğu" (10.5, its own card, between the summary and the hourly part); the hourly card "Saatlik hava": a row of weather icons every two hours (even hours) above the temperature chart, temperature (line), humidity (line, fixed 0-100 axis), a row of wind-direction arrows, wind speed (bar, direction letter in tooltip) with gusts, precipitation (bar).
- Daily card icon and text (`gunDurumu`): Open-Meteo's daily `weathercode` is the day's most severe hour, so one rainy or overcast hour paints the whole day. Instead: snow/hail/thunderstorm keep the official code; daily rain ≥ 0.2 mm is classed by amount (0.2-1 "Çisenti", 1-5 "Hafif yağmur", 5-15 "Yağmurlu", 15+ "Kuvvetli yağmur"); below 0.2 mm the sky is the rounded mean of the daytime (sunrise-sunset) hourly codes 0-3, "Sisli" only if at least half of the daytime hours are fog. Without hourly data it falls back to the daily code (a rain code with 0 mm shows "Kapalı"). `kod` stays the official daily code for the hail/thunderstorm/snow rules in 10.6. Hourly: a rain code with under 0.1 mm precipitation counts as overcast (the model sometimes keeps the previous day's rain label at 00:00).
- Hourly icons (`saatIkonu`, `saatSimgeleriCiz`): from the hourly `weathercode`, same 56/6 px alignment as the charts. After sunset and before sunrise clear/mostly clear shows a moon, partly cloudy a plain cloud. Old caches without hourly codes show no icons. Why: the daily card shows the day's most severe code (an overcast afternoon makes the whole day "Kapalı"), so the hourly row shows when it is actually sunny.
- Wind arrows (`ruzgarOkAcisi`): Open-Meteo gives the direction the wind comes FROM; the arrow points where it blows TO (+180°). The arrow row shares the 56 px left / 6 px right margins of the charts (`Y_EKSEN_GENISLIK` in `hava.js`).
- Tapping a day card shows that day's 24 hours in the charts; default is today (Istanbul date).
- Cached responses saved before humidity existed have no humidity: the humidity chart is empty, the card line is hidden and the humidity criterion is skipped (`nem: null`).
- Opens from cache first, then fetches. Stale data (>1 h) shows "Veriler güncel değil · son güncelleme HH:MM". No data: "Hava verisi alınamadı."; Chart.js missing: "Grafikler yüklenemedi."
- Not in the SW precache: the page needs the network (cached data is still shown if the HTML loads).
- Attribution line must stay: "Veri: Open-Meteo (ECMWF/DWD) · Bulut: Windy.com (EUMETSAT)".

## 10.4 Formatting rules (`HavaYardimci`)
- Weathercode → icon + Turkish text table; unknown codes fall back to "☁️ Bilinmiyor".
- Wind direction as 8 Turkish compass letters (K, KD, D, GD, G, GB, B, KB); invalid input → empty string, never throws.
- Dates via `Intl` in `tr-TR`; "today" and clock times in Europe/Istanbul.

## 10.5 Spraying suitability (`HavaIlaclama.uygunluk`, 2026-12-17)
- A closed bar "İlaçlama uygunluğu" (`#hava-ilac-bar`, `aria-expanded`) shows a one-line summary (`ilaclamaOzeti`: "Pülverizatör 13:00–17:00 · Drone uygun saat yok"). Tapping it opens a panel with an hour ruler and two stacked strips, Pülverizatör and Drone, so they can be compared. Each strip has 24 buttons (✓ uygun, ! dikkat, ✕ uygun değil, – veri yok; never colour alone), its own "En uygun: 08:00–12:00" line, and a reason line filled when an hour is tapped (`nedenMetni`). Under each method: "Bu hafta teknik olarak uygun günler: Cmt, Pzt." (`HavaYardimci.uygunGunMetni`, built in `hava.js` from `HavaIlaclama.uygunGunler` over all hourly data, past hours of today ignored; days with at least one "uygun" daytime hour). A yellow disclaimer (`#hava-ilac-uyari`) says only: "Bu bölüm yalnızca havanın ilaçlamaya teknik olarak uygun olup olmadığını gösterir." (Iso asked for just this sentence, 2026-12-17; the product label still wins, see the caveat below.) The open/closed state survives day changes. The strips sit in their own card, so they need no alignment with the charts; the card is hidden when there is no data and works even if Chart.js fails to load.
- Source of the limits: the field guide Iso shared on 2026-12-17 plus general practice (the decree of 13.12.2025 sets no weather limits). Constants in `ILACLAMA_SINIRLARI` (exported as `HavaIlaclama.SINIRLAR`); the worst criterion decides the hour, values between "uygun" and "uygun değil" are "dikkat".

  | Criterion | Pülverizatör uygun / değil | Drone uygun / değil |
  |---|---|---|
  | Wind km/h | 3-15 / above 20 (15-20 and below 3: dikkat) | 2-10 / above 18 (10-18 and below 2: dikkat) |
  | Gust km/h | up to 18 / above 25 | up to 18 / above 22 |
  | Temperature °C | 10-28 / below 5 or above 30 | 15-25 / below 10 or above 29 |
  | Humidity % | 50-80 / below 40 or above 85 (80-85: dikkat) | 55-85 / below 30 or above 85 |
  | Delta T °C | 2-8 / above 10 | 2-8 / above 10 |

  Reasons are written for farmers, no technical words (never "Delta T", "inversiyon"): e.g. "hava çok doygun: damlalar havada kalır", "çiğ düşmüş olabilir: yaprak ıslak", "nem %87 çok yüksek: ilaç kurumaz, yağış olabilir". `nedenMetni` shows only the two most serious reasons (`EN_FAZLA_NEDEN`); a test forbids technical words in the reasons.
  Delta T = temperature minus wet-bulb temperature (Stull formula from temperature and humidity, `HavaIlaclama.deltaT`); below 2 is "dikkat" (droplets do not evaporate, drift).
- Dew and night (added 2026-12-17 after Iso's note that early mornings looked fine but dew is a risk): from sunset until sunrise + 1 h every hour is "dikkat" (temperature inversion; the first hour after sunrise also names dew). Dew window = until sunrise + 2 h and from sunset: temperature minus dew point of 2 °C or less is "uygun değil" (wet leaf), 4 °C or less is "dikkat". Without a dew point the gap is estimated as (100 - humidity) / 5. Without sunrise/sunset (old cached data) the night rule is skipped and dew is only checked before 09:00. Sunrise/sunset come from the daily Open-Meteo data (Turkey is on UTC+3, so Gelibolu sunrise is about 08:30 in December).
- Differences from the shared guide, my calls (Iso set the drone wind stop to 18 km/h and "above 85 % humidity is uygun değil" on 2026-12-17: wet air may not let the product dry and rain or dew may be missing from the forecast); drone temperature "uygun" is the ideal 15-25, 10-15 and 25-29 are "dikkat"; rain window kept at 4 h (guide says 1-2 h, sometimes 4-6) and gust limits are mine (drone gust follows the wind limit: 18 / 22).
- Wind below the lower limit (3 / 2 km/h) is "dikkat": drift on inversions. Rain of 0.2 mm/h or more in this hour or the next 3: "uygun değil"; first rain 4 or 5 hours ahead: "dikkat". The page looks 6 hours past the 24 shown, so late-evening hours still see tomorrow morning's rain (the last forecast day has less look-ahead).
- "En uygun" is the longest run of "uygun" hours between 05:00 and 21:00 (the night and dew rules already remove dark and wet hours); for today only hours from now on count.
- Measured inversion (added 2026-12-17 after comparing with PulveCast's public guides): the hourly 80 m temperature minus the 2 m temperature; 1 °C or more warmer aloft is "uygun değil", above 0 is "dikkat" ("üst hava alttan sıcak: ilaç havada asılı kalıp uzağa taşınır"). The 1 °C step is my call, PulveCast gives no number. When it coincides with very weak wind (same danger) the two reasons are written as one sentence ("üst hava alttan sıcak ve rüzgar 2,2 km/s çok zayıf: ilaç havada asılı kalıp uzağa taşınır"), status = the worse of the two (`terselmeVeDurgunuBirlestir`). It adds to the sunrise/sunset rule, it does not replace it; without 80 m data (old cache) it is skipped.
- Rain probability (same date): 50 % or more in this hour or the next 3 is "dikkat" ("2 saat sonra yağış ihtimali %50: ilaç yıkanabilir"); measured rain in mm that is "uygun değil" wins. Without probability data the rule is skipped.
- Compared with PulveCast on 2026-12-17: Delta T above 10 and wind from 3 km/h aligned; temperature, gust and humidity limits stay stricter on purpose (PulveCast's are machine limits: 0-40 °C, gust = machine maximum, humidity ideal 55-90 %). Pülverizatör Delta T 10 has almost no effect in practice: the humidity and temperature limits trip first.
- **These numbers are a starting model, not official limits** (the decree of 13.12.2025, RG 20251213-5, sets no weather limits). The product label always wins. The guide Iso shared has no named source; UF/IFAS AE619 (drone wind) and AG359 (rainfast) were checked earlier.
- Drone spraying is regulated (decree Art. 12): Ministry-licensed drone, SHGM permission, drone-pilot licence holder and professional applicator together; Art. 13: beekeepers and muhtar are informed beforehand. The page does not check any of this.
- Planned (agreed order): 2) weather at job start and humidity in the end-of-day mail (`GunSonuSablon.gs`); 3) limits per product / job on the job card; later, limits editable in the Sheet.

## 10.6 Agricultural summary (`HavaYardimci.haftaOzeti`, `tarimOzeti`)
- Plain bullet lists, no emojis, under the 7 daily cards. Two blocks: "Bu hafta" (`haftaOzeti`: coldest night and warmest day, total rain and the rainy days (1 mm or more), strongest gust; no spraying line, that lives in the spraying panel) and "Dikkat edilmesi gerekenler" (`tarimOzeti`: events a grower can act on, one line per kind with the days ("Bugün", "Yarın", else Cum/Cmt…) and the value, e.g. "Don riski: Bugün -2°, Cmt 0°"). Nothing to report: "Önümüzdeki 7 günde tarım için dikkat gerektiren bir hava olayı görünmüyor."
- Rules (constants `TARIM_KURALLARI`, a starting set from general practice, not official thresholds): don riski = daily min ≤ 0°; zemin donu ihtimali = min above 0 up to 2°; dolu = weathercode 96/99; gök gürültülü sağanak = 95; aşırı yağış = daily sum ≥ 20 mm; yoğun yağış = 10 to under 20 mm; kuvvetli rüzgar = highest hourly gust of the day ≥ 50 km/h; aşırı sıcak = max ≥ 35°; yüksek sıcaklık = 30 to under 35°; kar = weathercode 71-77, 85, 86.
- The daily weathercode is Open-Meteo's most severe code of the day; "Açık" is kept as the clear-sky text so the badge, this page and the server's completion record stay in step.

## Licence condition (accepted 2026-12-09)
- Windy staff say the free embed is for websites/media, not apps (official ToS unclear). Risk accepted because `hava.html` is a plain, private, non-commercial web page.
- **Never hide or alter the Windy logo/link inside the embed.**

## Out of scope
Per-field weather · custom Windy layer controls · automatic "good spraying day" alerts/notifications (v2 candidate; the manual suitability strip exists, 10.5). The only backend use of weather is the completion record in 4.9 (`isler/TamamlamaHavasi.gs`, same Evreşe point, hourly data); keep its weathercode table and compass letters in step with `HavaYardimci`.

## Known issues
- Moving to a packaged app or a commercial product breaks the licence assumption above: the Windy embed must be re-checked or replaced (e.g. a licensed tile source) before that step.
- Uses emoji icons; `web/CLAUDE.md` UI principles prefer one inline-SVG icon set.

## Design history
`docs/superpowers/specs/2026-12-09-hava-durumu-design.md` (spec says 40.4/26.6; code moved to the Evreşe point), plan `docs/superpowers/plans/2026-12-09-hava-durumu.md`, merged in PR #1.
