# One database: status and finish plan

Status: **approved by the owner on 2026-12-23**, including the four points under "Owner decisions". Step 1 is planned in slices; first slice: `../plans/2026-12-23-tek-vt-1a-yedek-ve-urunler.md`. Replaces the "Phase order" of `2026-12-13-supabase-hibrit-ve-roller-design.md`; that design's permission model, login rules and driver privacy stay valid. Nothing here is built yet.

## Where we are (checked 2026-12-23, read-only)
- **Finance:** fully in Supabase `public`, single record.
- **Crop per field and season:** already in Supabase (`tarla_mahsul_gecmisi`); `mahsul_yenile` copies it back to the Sheet.
- **Operations** (fields, products, jobs, people, locations, machines, log): record is still the Sheet, 18 tabs. `isletme.ayna_*` is a read copy of part of it.
- **Reads** (16 API reads): `durum` and `tarlalar` live from the database since 2026-12-21; `makine_listesi`, `bakim_ozet`, `is_secenekleri`, `tarla_isleri` live from the database since the evening of 2026-12-23; 10 still Apps Script only.
- **Writes** (32 API writes): all go to Apps Script and the Sheet. None moved.
- **Login:** Apps Script tokens; Supabase sessions come from the bridge (`oturum_koprusu`). 1 of 4 drivers has one. No Edge Function exists.
- **Size:** 108 fields, 76 jobs (75 done, 1 cancelled, **none open**), 6 machines, 16 MB database. Free plan.

## What the review found
1. **The copy is now the expensive part.** Two sources need hashing, dirty flags, heartbeat, parity tests and a 5-minute check that used about 93 of 90 allowed minutes per day. Every new feature pays for it. It gave fast reads and must not grow further.
2. **Fields and products exist twice in the same database.** `public.tarlalar` = `ayna_tarlalar` (108 rows, same ids, names and crops). `public.girdiler` 28 rows, `ayna_girdiler` 26; doses also twice (`girdi_dozlari`, Sheet `doz_*`). The missing-product bug comes from this.
3. **Door-by-door is wrong for jobs and machines.** Job actions write machine choice and hours; machine hours and maintenance are computed from completed jobs. Moving one without the other needs a temporary two-way bridge.
4. **Some data can only be edited in the Sheet:** `Ayarlar`, `Is_Turleri`, product doses, `Is_Hizlari`, `Bakim_Anlatimlari`, `ic_not`, field active flag. The first design did not plan app screens for these.
5. **R1–R3 (roles in Apps Script first) would be built twice.** `isletme.rol_izinleri` is already seeded; roles belong after the login move.
6. **The season helps.** No open jobs in late December: the safest moment for the jobs move is before spring spraying.
7. **Backup is weekly and finance only.** Fine while the Sheet is the record, not after.
8. **E-mail login limits.** Supabase's built-in mail only reaches members of the Supabase team, few per hour. Enough for the owner, not for an accountant (needs an own mail sender). A link opens in Safari, not in the home-screen app, so the owner's login should accept a typed code.

## Rules for the rest
- One record per kind of data at any moment; data flows one way.
- Freeze the copy: no new `ayna_*` tab or shadow read. New features store data in Supabase tables, never in a new Sheet tab.
- A moved part's Sheet tab is filled **from** the database and protected. Apps Script code that still reads the tab keeps working unchanged; this is the bridge between steps.
- Write rules become `api` SQL functions with the same `{ok, hata?}` answers and `istemci_islem_id` dedupe, so screens and the offline queue do not change.
- Every move: old and new code run on the same made-up data and must give the same result (extend the two parity tests); count and compare live rows before and after; written way back; owner's go-ahead for each live step.
- Driver privacy: whitelist per `api` function, no table access, `finans/test/gizlilik.test.mjs` and `paylasilan-proje.test.mjs` extended, never weakened.

## Steps

### 0. Close speed step 2
- Done 2026-12-23: `yonetici_okuma_kaynagi` = `supabase`. Left: measure the trigger time once more.
- Then freeze the copy.

### 1. Safety net and one list of fields and products
- Daily backup of every original table, operations included; one restore actually tried. Before anything else moves.
- **Products:** `public.girdiler` + `girdi_dozlari` become the only list. Sheet `Girdiler` is filled from it (name, category, unit, doses, active; no price or stock). Replaces the approved finance → Sheet transfer: same result for the owner, but permanent. "Enforcer" merged. The Sheet menu "Girdileri ice aktar" is removed.
- **Fields:** one field table for name, village, area, geometry, active; finance keeps only tenure and contact next to it. `ada`/`parsel` come from `public.tarla_kadastro`, `ic_not` in a manager-only table. Moves 4 writes. The Mahsul Planı field import menu is retired (crop already lives in the database).
- Small manager screen "Ayarlar ve listeler" for finding 4, grown per step.

### 2. People, login, location
- Edge Function `giris` (name + 4-digit code, today's limits); codes stored hashed. Driver screen unchanged.
- Owner: one e-mail login with a typed code for app and finance; `?y=` retired per device.
- Moves people (6 writes), driver settings, photos and phones, and `konum`.
- Both logins accepted until every device has moved.

### 3. Jobs and machines together
- Moves 9 job writes, 12 machine writes, `Kayitlar` (undo, history) and the remaining reads in one switch.
- Weather on completion, day-end mail and maintenance mail read the database. Files (registration, manuals, pictures) move from Drive to Supabase Storage, private.
- Rehearsal on a test copy, then a switch on a day without open jobs, with every phone's offline queue empty. Way back: the Sheet tabs filled from the database allow returning to the old code for one week.
- Target: before the first spring job.

### 4. Close the Sheet
- Remove the `ayna` door, its triggers, the dirty flags, the read switches, `onEdit`, the session bridge and unused Apps Script.
- Sheet kept as a read-only archive. Apps Script keeps only e-mail sending and the backup copy, or is replaced.
- Done when: no app request goes to Apps Script, no trigger reads a Sheet tab as a source, and the root `CLAUDE.md` rules 2 and "Data and backend" describe the database.

### 5. After the migration
- Roles (agronomist, accountant), instant updates instead of the 20 s check, finance stock from jobs.

## Effect on parallel work
- **Assistant** (`asistan-1-soru-hafiza`): reads operation data from the database; step 3 must keep or replace the names it uses.
- **ÇKS** (`cks-hazirla`, migration 038): database only, no conflict; step 1 changes the field table it reads.
- Migration numbers: one session at a time takes the next number.

## Owner decisions (approved 2026-12-23)
1. After a part moves, it is edited only in the app, no longer in the Sheet (already chosen on 2026-12-13; confirm).
2. Products: permanent single list instead of the temporary transfer.
3. Jobs and machines move together on one quiet day.
4. Backup: own daily backup on the free plan, or Supabase Pro (from 25 USD/month, automatic backups, no pausing). Suggestion: own daily backup now, decide on Pro before step 3.
