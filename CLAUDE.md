# Fieldmate — farm operations app

Field work planning and tracking for a family farm in Gelibolu/Evreşe (108 fields, ~1,127 da): work orders on a field map, a shared job pool for drivers, live driver locations, and a manager-only finance module. Today a pilot with 2-3 drivers; the goal is a proper app that can later be commercialised for other farms. Status and direction: `docs/roadmap.md`.

**Stack**
- Backend: Google Apps Script Web App (`apps-script/`, managed with `clasp`) on the Google Sheet "Tarım Operasyon" (archive since 2026-12-25; the record is in Supabase, 15).
- Frontend: static PWA on GitHub Pages (`web/`). Vanilla HTML/CSS/JS, Leaflet via CDN, **no framework, no build step**.
- Database: Supabase Postgres + RLS (`finans/`, `web/finans.html`). Finance in `public`, manager only; operational record in `isletme`, read and written through `api` (15).
- Roles by URL: driver `?s=sofor` (then name + 4-digit code), manager `?y=<token>`.

## Working with the owner
- Iso (owner, manager) is **not a developer** and works remotely from Munich. Reply in plain Turkish. Explain terminal, git, clasp, GitHub and browser steps one at a time; when Iso must do something in a browser (login, permission, setting), ask clearly and wait for confirmation.
- All visible UI text is Turkish. Code identifiers are ASCII (`isEmri`, `tarlaId`). Docs are English; domain terms stay Turkish (tarla, iş emri, şoför, mahsul, girdi).
- Keep it simple. Do not add frameworks, bundlers or new services without asking.
- Finish one feature's acceptance check before starting the next. Pilot first, expansion later, but keep designs open to growth.

## Commands
| Task | Command |
|---|---|
| Backend tests | `node --test "apps-script/test/*.test.js"` |
| Frontend unit tests | `node --test "test/*.test.js"` |
| Finance + privacy tests | `cd finans && npm test` |
| Local preview | launch config `web-yerel` → http://localhost:8765 (`?mock=1` for mock data where supported) |
| Backend deploy | `cd apps-script && clasp push`, then `clasp deploy -i <existing id>` (same deployment, URL must not change) |
| Frontend deploy | push to `main` touching `web/**` (GitHub Pages workflow) |

Bump `ONBELLEK_ADI` in `web/sw.js` whenever a precached file changes.

## Hard rules (non-negotiable)
**Privacy.** If a feature conflicts with these, stop and ask.
1. Drivers never see money, prices, costs, rent, owners, shares or tenure (own land / lease). This covers UI, API responses, page source and browser cache.
2. Operational data: Supabase `isletme` is the record since 2026-12-25 (15; no price, rent or owner columns); products in `public.girdiler` (2.4). Writes go only through `api.yaz` or the Apps Script gateway, never directly to a table. The Sheet "Tarım Operasyon" is an archive: never write operational data there while `kayit_yeri` is `vt`.
3. API responses are built from a **whitelist** (`docs/features/01-platform-api.md` §1.5). Never return a Sheet row as-is.
4. `ic_not`, `ada`, `parsel`, phone numbers, tokens and codes never go to drivers. One exception (Iso, 2026-12-09): a driver sees **their own** phone number in settings. Second exception (Iso, 2026-12-11): a service contact marked `sofor_gorebilir` (12.7).
5. The repo may be public: no data files (GeoJSON, field lists), tokens, e-mails or file IDs in it. Secrets go in Apps Script Script Properties or the Sheet.
6. Location only while the app is open and the driver allowed it. Keep only the last position per driver, never history.
7. Finance data (purchases, payments, rent, cost, stock) is manager-only, in Supabase. It never reaches the driver API, `index.html` or driver JS (`finans/test/gizlilik.test.mjs`).

**Data and backend**
- **Never write to "2027 Mahsul Planı".** Only the import functions read it, and only the allowed tabs/columns (`02-data-model.md` §2.1).
- Every write carries `istemci_islem_id` and is deduped: `api.yaz` in the database (15), `yaziEylemi_` with `LockService` in Sheet mode. Responses are always `{ok, hata?}`.
- "Today" is always computed in Europe/Istanbul.
- Sheet columns are only appended at the end (`BASLIKLAR` in `veri/Sabitler.gs`).
- Tokens: crypto-random, ≥24 chars, never logged or shown in errors.

## Feature index
Read the matching doc before changing a feature. Each feature is a door: its code lives in `apps-script/<door>/`, `web/js/<door>/`, `web/css/<door>*.css` (rules: `docs/features/README.md` "Doors"). Folder-level `CLAUDE.md` files in `apps-script/`, `web/`, `web/js/finans/`, `finans/` load automatically.

| # | Doc | Door | Read when touching |
|---|---|---|---|
| 1.x | `docs/features/01-platform-api.md` | `platform` | API routing, auth/tokens, write pipeline, whitelist, deploy |
| 2.x | `docs/features/02-data-model.md` | `veri` | Sheet tabs/columns, Mahsul Planı import, products, menu |
| 3.x | `docs/features/03-fields.md` | `tarlalar` | Field geometry, rename, draw/edit, field detail, crop plan |
| 4.x | `docs/features/04-work-orders.md` | `isler` | Job lifecycle, onEdit, driver actions, undo, bulk create/edit, visibility, e-mail |
| 5.x | `docs/features/05-driver-app.md` | `uygulama`, `kullanicilar` | Driver screens: tabs, maps, filters, field card, login |
| 6.x | `docs/features/06-manager-app.md` | `uygulama` | Manager map, filters, summary, Select mode, İşler tab |
| 7.x | `docs/features/07-location.md` | `konum` | Location consent, sending, storage, display |
| 8.x | `docs/features/08-offline-pwa.md` | `platform` | Service worker, local cache, outbox queue |
| 9.x | `docs/features/09-finance.md` | `finans` | Supabase schema/RLS, cost model, finance UI, backup |
| 10.x | `docs/features/10-weather.md` | `hava` | Top-bar weather badge, forecast page, Open-Meteo/Windy |
| 11.x | `docs/features/11-ui-guidelines.md` | `arayuz` | **Any UI change**: tokens, components, Turkish copy, formats, screen playbook |
| 12.x | `docs/features/12-machinery.md` | `makineler` | Machines, hour readings, maintenance plans/logbook, service contacts |
| 13.x | `docs/features/13-copy.md` | `ayna` | Supabase read copy of the Sheet (only used in Sheet mode): push paths, triggers, nightly compare |
| 14.x | `docs/features/14-cks.md` | `cks` | ÇKS beyan list, çıkarma/ekleme dilekçes, Excel/print, taahhütname |
| 15.x | `docs/features/15-record-place.md` | `ayna`, `platform` | `kayit_yeri` (Sheet or database), direct writes, Apps Script gateway, menu "Geçiş", trial farm |

## Documentation rules (keep this structure)
- Changing behaviour, a rule or an edge case → update the matching `docs/features/NN-*.md` in the **same commit** as the code.
- New feature → new file `docs/features/NN-name.md` (next number, template in `docs/features/README.md`) **and** a row in the index above.
- This root file stays ≤100 lines: only project summary, commands, hard rules and the index. Details never go here.
- When a `docs/superpowers` spec/plan is implemented, distil its lasting rules into the feature doc; the spec stays as history.
- Known issues: list in the feature doc's "Known issues" and in `docs/roadmap.md`. Phase/status changes go to `docs/roadmap.md`.
- `docs/roadmap.md` is synced to the owner's claude.ai chat Project: update it in the same commit whenever a feature completes or a decision changes, and never put prices, rent, owners, tokens or data files in it (repo may be public).
- Folder rules (≤30 lines) go in that folder's `CLAUDE.md`. Docs in English, short bullets, file/function references, no code blocks.

## More context (read only when needed)
- `docs/roadmap.md`: phase acceptance status, pilot notes, planned features, known issues, out of scope.
- `docs/superpowers/specs/` and `plans/`: design history and implementation plans per feature (large; open only the one you need).
- `finans/README.md`: Supabase setup steps.
