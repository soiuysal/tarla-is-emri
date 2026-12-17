# Spraying suitability and humidity on the forecast page (design)

Date: 2026-12-17. Approved by Iso in chat ("Evet, ilerle") after the model and chart sketch below. Step 1 of 3.

## Why
Iso wants humidity visible in the weather view and a way to judge, hour by hour, whether it is a good time to spray with a boom sprayer (pülverizatör) or a drone. Humidity is already stored when a job is completed (4.9) but is missing on the forecast page and in the end-of-day mail.

## Scope of step 1 (this change)
- Add `relative_humidity_2m` to the Open-Meteo hourly request; show humidity as an hourly line chart and as a daily average on the day cards.
- One new pure function that rates every hour as Uygun / Dikkat / Uygun değil for a chosen method, with plain Turkish reasons.
- Forecast page: method toggle, a 24-cell suitability strip aligned with the hourly charts, a one-line "En uygun" window, tap an hour to read the reason.

Not in step 1 (agreed order): start-of-job weather and humidity in the end-of-day mail (step 2); per-product / per-job limits on the job card (step 3); limits editable in the Sheet (later, once the numbers settle).

## Anti-goals
- No claim that these numbers are official. They are a starting model; the product label always wins. The Turkish decree of 13.12.2025 sets no weather limits; it only regulates drone licensing (Madde 12).
- No new network call, token or Sheet access: the page stays standalone, one fixed regional point.

## Model (limits are constants in `HavaYardimci`, editable in one place)
Worst criterion decides the hour. Between "uygun" and "uygun değil" is "dikkat".

| Criterion | Pülverizatör uygun | Pülverizatör uygun değil | Drone uygun | Drone uygun değil |
|---|---|---|---|---|
| Wind km/h | 3 to 12 | above 15 | 3 to 10 | above 15 |
| Gust km/h | up to 18 | above 25 | up to 15 | above 20 |
| Temperature °C | 10 to 25 | below 5 or above 28 | 10 to 25 | below 8 or above 28 |
| Humidity % | 50 and up | below 40 | 55 and up | below 45 |

- Calm (wind below 3 km/h) is "dikkat": drift on inversions.
- Rain (0.2 mm per hour or more) in this hour or the next 3 hours: uygun değil. First rain 4 or 5 hours ahead: dikkat. (Product-specific rainfast times are step 3.)
- Missing value for a criterion: that criterion is skipped; with no temperature and no wind the hour is "bilinmiyor".

## UI
One section "Saatlik hava ve ilaçlama": method buttons, "En uygun: 08:00–12:00" line (only 05:00–21:00 and, for today, only future hours; my call), strip of 24 buttons with ✓ ! ✕ (status never colour alone), then temperature, humidity, wind, rain charts on the same hour axis. All charts get a fixed y-axis width and `x.offset: true` so the strip lines up with them. Tapping a strip cell writes the reason under the strip.

## Approaches considered
A (picked): client-side pure function, limits as constants, everything on the forecast page. B: limits in the Sheet (needs Apps Script and login on a page that has none). C: per product on the job card (needs product data). A first, C and B later.

## Builder notes
Tests first in `test/hava-yardimci.test.js`. Old cached API responses (before this change) have no humidity: every consumer must tolerate `null`.

## Update 2026-12-17 (later): limits, Delta T, dew
Iso shared a field guide (drone and boom sprayer limits, Delta T, dew, timing) and noted that early mornings looked suitable but dew is a risk. The limit table above was replaced by the one in `docs/features/10-weather.md` 10.5; added Delta T (Stull wet-bulb), a night / first-hour-after-sunrise "dikkat" rule, and a dew rule (temperature minus dew point) using hourly dew point and daily sunrise/sunset. Panel layout (closed bar, both methods stacked) is described in the feature doc.
