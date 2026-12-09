# İlaçlama: water per da (design)

Date: 2026-12-09 · Size: small change · Status: approved by owner 2026-12-09

## Intent
- Iso wants every İlaçlama job to record how many litres of water per decare it was sprayed with ("dekara kaç litre su"). It is a piece of job data, not a driver instruction.
- Not secret: drivers may see it. It must not clutter the card that opens when a field is tapped on the map; it shows when you open the job's details.

## Goals
- New Is_Emirleri column `su_lt_da` (number, litres per da, blank allowed). Iso can also type it in the Sheet.
- Entry: "Su (lt/da)" field in the bulk create form (Seç → iş aç) and in the Düzenle form, shown only when the job type is **İlaçlama**.
- Display: "Su: 20 lt/da" in the job's detail: Faaliyetler row detail (`yonetici-faaliyet.js` `.yf-detay`) and the field detail job list (`tarla-detay.js`). Not on the map card.

## Non-goals
- No water field for other job types (owner decision: only İlaçlama, even though foliar fertiliser is also sprayed).
- No total-water calculation, no defaults per crop or input, no driver screen for job details.

## Anti-goals
- Breaking the live driver login or the Apps Script deployment (deploy only from current `origin/main`).
- Column order clash with PR #2 (weather adds 7 columns at the end).

## Constraints
- Columns only appended at the end of `BASLIKLAR.Is_Emirleri`; whichever of this change and PR #2 lands second puts its column(s) after the other's.
- Writes via `is_olustur` / `is_guncelle` (`yaziEylemi_`, lock, dedupe); responses `{ok, hata?}`; whitelist in `durum`.
- Hard rules unchanged: no money/owner data involved.

## Approaches
- A: show the field when any chosen input is a sprayed category (Yaprak gübresi, Herbisit, Fungisit, İnsektisit). Closest to "sprayer applications", automatic.
- **B (picked, narrowed by owner): by job type, İlaçlama only.** Simplest rule; Iso chose it.
- C: optional field on every job. Clutters tillage/harvest forms.

## Decided
- Field only for İlaçlama, in both create and edit forms; blank = not recorded.
- Shown in job details (Faaliyetler row, field detail job list), not on the map card.

## Claude's calls (owner may correct)
- Validation: a number ≥ 0, comma or dot accepted; otherwise the form says "Su miktarı sayı olmalı." (server error `su_gecersiz`). Upper limit none.
- Group edit: the field shows only if every selected job is İlaçlama; a shared value is prefilled, different values show "farklı" like doses; blank on save keeps each job's value.
- `durum` returns `su_lt_da` for both roles (not secret); the driver UI does not render it yet.
- The server ignores `su_lt_da` for non-İlaçlama jobs.

## Left to the builder
- Exact form layout, test cases, doc wording in 01/02/04/06; whether `sw.js` needs a bump (only if a precached file changes).
