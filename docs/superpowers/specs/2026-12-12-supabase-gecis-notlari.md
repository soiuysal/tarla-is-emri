# Moving operational data to Supabase (brainstorm notes)

Discussed with the owner on 2026-12-11/12. **Status: brainstorming, not an approved design. Nothing is built.** A full design needs the owner's approval before any code.

## Why this came up
- The owner notices waits when switching screens, growing as features are added.
- Measured with the `?olc=1` panel (manager phone/computer, Munich, 2026-12-11):

| Call | Time |
|---|---|
| `durum` (today only) | 4.3–5.8 s |
| `durum(tumu)` (İşler) | 4.6–8.4 s |
| `makine_listesi` | 5.9–9.0 s |
| `makine_detay`, `bakim_anlatim`, `bakim_resim` | 3.9–6.2 s |

- Parallel calls did not slow each other noticeably (four `bakim_resim` took 3.9–5.0 s each).
- A request with a bad token still took 1.7–2.5 s: that is the floor of an Apps Script call before any Sheet read.
- Cause: every call goes through Apps Script, which opens the Sheet and reads several tabs (`EylemDurum.gs`, twice over `Kayitlar` for `tumu`). The split between network, Apps Script start-up and Sheet reads was not measured.
- A native app would not fix this: it would wait on the same backend.

## Already done (frontend only, no migration)
- İşler is built in the background and reopening does not wait (`app.js` `faaliyetKur`, `tazele`).
- Machinery screens show the last answer at once and refresh behind (`yonetici-makineler.js` `yukle`).
- The first load after opening the app is still slow. See `docs/features/06-manager-app.md` "Speed".

## Why we are not on Supabase already
No technical blocker. Reasons are history and workflow:
- The pilot started on Sheet + Apps Script because it was the quickest way to hand jobs to drivers.
- The Sheet is the owner's admin screen: Mahsul Planı import, hand edits, `onEdit`, e-mail reports.
- Supabase was added for finance only, to keep money data apart from driver data.
- "Pilot first, expansion later."

## Options
**A. Full migration.** Postgres is the source of truth; the Sheet is import/export and reports only. Fastest and scalable, but weeks of work: auth, imports, triggers, e-mails and manager editing screens all have to move.

**B. Supabase as a fast read copy (suggested first step).** The Sheet stays the source of truth. Apps Script also writes each change to Supabase; the app reads from Supabase and still writes through Apps Script. Costs: two copies that can drift, and hand edits in the Sheet must reach the copy through a trigger. It is also the first step towards A.

**C. Server change stamp only (no Supabase).** The app sends the last stamp; the server answers "unchanged" without reading the Sheet. This was the owner's "check last update first" idea. Saves reading and redrawing but still pays the Apps Script floor. Hand edits in the Sheet must bump the stamp too.

## Target picture if we scale
| Today | Scaled |
|---|---|
| Sheet reads, 4–9 s | Postgres queries, expected well under 1 s (not measured) |
| 20 s polling | Supabase Realtime |
| Hand-made tokens and codes | Supabase Auth + RLS |
| One farm | `ciftlik_id` on every row, farms cannot see each other |
| PWA | Stays a PWA; can be wrapped for app stores later (e.g. Capacitor) without a rewrite |

## Files (photos, PDFs, manuals)
- Today they are files in Google Drive; the Sheet keeps the file id. Apps Script reads them and returns them as base64 (`EylemMakineOku.gs`), which is slow.
- Target: the database holds only metadata and the path; the files go to **Supabase Storage** (same project, access rules like RLS). Cloudflare R2 or S3 only if scale ever demands it.
- No file contents in database rows.

## Suggested order
1. Read path for `durum` and `tarlalar` from Supabase, then measure.
2. Machinery and maintenance data.
3. Files to Storage.
4. Writes, step by step.
5. Retire the Sheet as the main record.

## To settle in the design
- Driver privacy (root `CLAUDE.md` hard rules 1–4, 7): drivers must get whitelisted columns only; money, owner, tenure, `ada`, `parsel` must be unreachable, ideally never copied next to driver-readable data.
- How drivers sign in (today: name + 4-digit code, token) without weakening it.
- Separation from the finance tables and their RLS.
- Rules and tests that change: root `CLAUDE.md` rule 2 (operational data lives in the Sheet); `finans/test/gizlilik.test.mjs` forbids the word "supabase" in driver files.
- Offline queue and `istemci_islem_id` dedupe on the new write path.
- What keeps running in Apps Script (Mahsul Planı import, e-mail reports) and how it reaches the database.
- Sync failure in option B: how it is noticed and repaired.
- Cost and plan limits of Supabase for storage and traffic (not checked).

## Timing
Do not start a large migration during the pilot. Option B for two read calls is small enough to try when the owner wants; A is for when commercialising is decided.
