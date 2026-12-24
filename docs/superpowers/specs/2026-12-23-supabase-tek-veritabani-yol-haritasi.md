# One database: status and finish plan

Status: **approved by the owner on 2026-12-23**; order of the remaining steps changed to a single switch on 2026-12-24 (its details wait for the owner's approval). Approval covered the four points under "Owner decisions". Step 1 is planned in slices; first slice: `../plans/2026-12-23-tek-vt-1a-yedek-ve-urunler.md`. Replaces the "Phase order" of `2026-12-13-supabase-hibrit-ve-roller-design.md`; that design's permission model, login rules and driver privacy stay valid.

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
- No bridges between steps (since 2026-12-24): the Sheet is frozen at the switch and refilled only for the way back.
- Write rules become `api` SQL functions with the same `{ok, hata?}` answers and `istemci_islem_id` dedupe, so screens and the offline queue do not change.
- Every move: old and new code run on the same made-up data and must give the same result (extend the two parity tests); count and compare live rows before and after; written way back; owner's go-ahead for each live step.
- Driver privacy: whitelist per `api` function, no table access, `finans/test/gizlilik.test.mjs` and `paylasilan-proje.test.mjs` extended, never weakened.

## Steps

**Changed on 2026-12-24 (owner: "Evet, tek geçiş").** Fields, people, location, jobs and machines no longer move in separate steps; they move in one switch. The earlier steps 1 (fields part), 2 and 3 are replaced by step 2 below. Plan: `../plans/2026-12-24-tek-gecis.md`.

### 0. Close speed step 2: done 2026-12-23
### 1. Daily backup and one list of products: live 2026-12-24
- Left: the owner installs the daily trigger, and one real backup file is restored on a test database. Required before step 2 goes live.

### 2. One switch for everything that is still in the Sheet
See "The single switch".

### 3. Close the Sheet (one week after the switch)
- Remove the `ayna` door, its tables and triggers, dirty flags, read switches, `onEdit`, Sheet handlers and the way back.
- Sheet kept as a read-only archive. Apps Script keeps sign-in, the session bridge, Drive files, e-mails, weather and the backup.
- Done when no code reads a Sheet tab as a source and root `CLAUDE.md` describes the database as the record.

### 4. After the migration
- Sign-in without Apps Script, owner login by typed e-mail code, files to Supabase Storage, roles (agronomist, accountant), instant updates, finance stock from jobs.

## The single switch

### Why
Moving door by door needs a temporary bridge per part (tabs filled from the database, two logins, two-way machine hours). With 2-3 drivers, no open job and winter, one switch costs less work than the bridges. Cost: a fault touches everything at once, so rehearsal, trial and way back are part of the work.

### Approaches considered
1. **Rules as SQL functions, typed tables, switch per farm (chosen).** Same pattern as finance and the six live reads; one transaction per action; fast. Most code to write.
2. **Apps Script stays the engine and stores in the database.** Least code, but every tap keeps today's delay and several web requests per action are not one transaction.
3. **Today's JavaScript in an Edge Function on an in-memory sheet.** Quick, but loads whole tables per request and keeps the Sheet's shape for good.

### Decisions
- **Switch per farm:** `isletme.ciftlikler.kayit_yeri` = `sheet` | `vt`. The new code can be live for weeks without effect; the switch and the way back change one value. A farm `deneme` with `vt` runs the trial on the live system without touching the pilot farm.
- **Never two records:** database writes are refused while the farm is `sheet`; Apps Script Sheet writes are refused while Script Property `KAYIT_YERI` is `gecis` or `vt`.
- **One write door:** `api.yaz(p_eylem, p_params)`: caller, role, farm lock, dedupe by `istemci_islem_id`, action, log, in one transaction. Answers are the same as today.
- **Apps Script becomes a gateway.** After the switch its old actions call the same database functions in the person's name. Phones with an old app version or a full offline queue keep working, so no phone has to be updated or emptied on the day.
- **Fields:** operational record `isletme.tarlalar`. Finance keeps `public.tarlalar` (its links point there); a trigger copies name, village, area and active in the same transaction, and crop the other way. Checked live 2026-12-24: 108 fields, names and crops equal; no field has ada/parsel only in the Sheet, so those two columns are not moved.
- **Sign-in is unchanged for people.** Codes and device tokens are stored hashed in the database; signed-in phones stay signed in. Apps Script still does the sign-in exchange.
- **Files stay in Drive** (registration, manuals, instruction pictures); only their record moves.
- **Weather at completion** is fetched by a 15-minute trigger instead of inside the driver's request.
- **Lists that only the Sheet could edit** get a small manager screen: job types, work speeds, notification settings; field note and active flag on the field card. Maintenance instructions are changed on request.
- **Way back for one week:** the Sheet tabs are refilled from the database and the farm set back to `sheet`.

### Order
Build and test → rehearsal with the real data (nobody reads it) → trial farm with the owner and one driver → switch on a quiet day → one week of daily comparison and backup → step 3.

## Effect on parallel work
- **Assistant** (`asistan-1-soru-hafiza`): reads operation data from the database; step 2 must keep or replace the names it uses.
- **ÇKS** (`cks-hazirla`, migration 038): database only, no conflict; step 2 keeps `public.tarlalar`, which it reads.
- Migration numbers: one session at a time takes the next number.

## Owner decisions (approved 2026-12-23)
1. After a part moves, it is edited only in the app, no longer in the Sheet (already chosen on 2026-12-13; confirm).
2. Products: permanent single list instead of the temporary transfer.
3. Jobs and machines move together on one quiet day. Since 2026-12-24: everything left moves together.
4. Backup: own daily backup on the free plan, or Supabase Pro (from 25 USD/month, automatic backups, no pausing). Suggestion: own daily backup now, decide on Pro before the switch.
