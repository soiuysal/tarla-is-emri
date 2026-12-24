# Hybrid Supabase migration and roles/permissions

Discussed with the owner on 2026-12-13. Status: design, approved by the owner on 2026-12-13. Builds on `2026-12-12-supabase-gecis-notlari.md` (measurements, options A/B/C) and `2026-12-13-kapi-mimarisi-design.md` (doors, per-door action tables). Nothing here is built.

**The "Phase order" below is replaced since 2026-12-23** by `2026-12-23-supabase-tek-veritabani-yol-haritasi.md` (owner approved). The permission model, login rules and driver privacy stay valid.

## Why
- Every API call takes 4–9 s (Apps Script opens the Sheet each time; floor ~2 s even before a Sheet read). It grows with every feature.
- The app should later serve thousands of users and several farms and be sold. That needs a real database, one login system and farm separation.
- The pilot already needs two new roles: **ziraat mühendisi** (agronomist) and **muhasebeci** (accountant). Today the code knows only `sofor` and `yonetici` (`Auth.gs` `tokenDogrula_`, `EYLEM_ROLLER` in `Api.gs`).

## Owner decisions (2026-12-13)
- Migration is **hybrid**: the Sheet and Supabase run side by side for a while, then the database only.
- Hybrid path: **door by door, one direction only**. First the app reads a fast copy while the Sheet stays the record; then doors move one at a time fully to the database. A moved door's Sheet tab becomes a report copy filled automatically; hand edits for that door happen in the app. Data never flows both ways for the same tab.
- **Ziraat mühendisi: sees and writes notes.** Sees fields, crop plan and work orders; adds notes to jobs. Does not create or edit work orders. No money, owner, tenure, ada/parsel, phones.
- **Muhasebeci: runs finance, reads the field side.** Reads and writes all of finance (purchases, payments, rent, loans, sales); sees owners and shares for rent; reads fields and jobs. No driver locations or phones. **This changes hard rule 7**: finance becomes manager + accountant.
- **Driver login stays name + 4-digit code**, unchanged on screen; a Supabase session is opened behind it. 6 digits stays possible later.
- Earlier in the same session: roles are needed in the pilot; the door split comes first (separate session); business rules stay in the backend and the frontend only shows; a phone downloads code only for the doors its user may enter.

## Goals
- One permission model that runs today in the Apps Script action tables and moves 1:1 to Supabase RLS later.
- `ciftlik_id` on every row; one person can hold different roles on different farms.
- The four roles live in the pilot before any data moves.
- Reads drop well under 1 s (to be measured); the 20 s poll is replaced.
- The Sheet is retired as the main record at the end, without a big-bang day.

## Non-goals
- Native app or app store build (PWA stays; Capacitor later if ever).
- Per-farm custom roles or a role editor UI (the table allows it later; pilot uses fixed defaults).
- Moving finance tables out of `public` or rewriting the finance UI.
- File storage move (Drive → Supabase Storage) beyond naming its place in the order.
- SMS login.

## Anti-goals (failure even if it "works")
- Any money, price, rent, owner, share, tenure, `ada`, `parsel`, `ic_not`, other people's phones, tokens or codes reachable by a driver: by API, direct table read, Realtime message, page source or cache.
- A role that can reach finance or sensitive data through a door nobody listed for it.
- Two-way sync of any tab.
- A silent copy drift: the app shows stale data and nobody notices.
- Drivers having to learn a new login, or losing their session in the middle of a work day.
- `API_URL` changing while Apps Script still serves writes.

## Constraints
- Hard rules 1–7 in root `CLAUDE.md`; whitelist `docs/features/01-platform-api.md` §1.5.
- Finance is in Supabase `public`, RLS `yonetici_mi()` on every table (`007_rls.sql`), passwordless e-mail login, closed sign-up. The finance `public.tarlalar` already holds `tarla_id` (T001…) and `yonetim_turu` (tenure).
- Apps Script `onEdit` in `IsEmirleriOnEdit.gs` is a **simple** trigger: it cannot call `UrlFetchApp`. Pushing hand edits needs an installable trigger.
- Every write: lock + `istemci_islem_id` dedupe (`yaziEylemi_`), responses `{ok, hata?}`. "Today" in Europe/Istanbul.
- No framework, bundler or new paid service without asking. Supabase stays the one database service (same project as finance, see below).
- "Pilot first": each phase is small, ends with an acceptance check, and can be stopped without harm.

## Approaches (hybrid path)
- **Door by door, one direction (chosen).** Fast read copy first, Sheet stays the record; then each door flips to the database and its tab becomes a report. Small steps, one source of truth per tab at any moment, easy rollback per door. Costs: a period with two copies, and a sync job to watch.
- **Big-bang flip.** Copy for a while, then all doors switch on one day. Shorter, but one bad day hits everything; the `isler` door (onEdit, undo, e-mail) alone is weeks of work.
- **Two-way sync.** Hand edits stay in the Sheet for flipped doors too. Most comfortable for the owner, but conflicts, ordering and loops make it the riskiest; rejected.

## Permission model

### Three parts
A permission is **izin kapısı × erişim × kapsam**:
- **İzin kapısı** (permission door): a named slice of data and actions, e.g. `isler.plan`. Usually a code door (`isler`) or a sub-door of it. Each database table belongs to exactly one permission door.
- **Erişim**: `okur` (read) or `yazar` (read + write).
- **Kapsam**: `hepsi` (all rows of the farm) or `kendi` (rows where `kisi_id` is the caller).
- No row in the table = no access. Nothing is implied (yazar on `isler.plan` does not give `hassas.para`).

### Sensitive doors (kept apart)
Sensitive fields never sit in the same table or response part as normal fields; each has its own door, so column rules are never needed:
- `hassas.para`: prices, costs, payments, loans, sales, rent amounts (all finance tables).
- `hassas.sahiplik`: owners, shares, tenure (kendi yeri/icar), rent contracts' parties.
- `hassas.kadastro`: `ada`, `parsel`.
- `hassas.telefon`: phone numbers.
- `hassas.not`: `ic_not` of fields, the manager's private note about people (`Soforler.not`).

### Pilot role table (`ROL_IZINLERI`)
| Permission door | şoför | yönetici | ziraat mühendisi | muhasebeci |
|---|---|---|---|---|
| `tarlalar` (whitelisted field data, crop) | okur hepsi | yazar hepsi | okur hepsi | okur hepsi |
| `isler.havuz` (read work orders as today, 4.x visibility) | okur hepsi | yazar hepsi | okur hepsi | okur hepsi |
| `isler.ilerlet` (başla, yarım, tamamla; geri al own) | yazar hepsi | yazar hepsi | – | – |
| `isler.plan` (create, edit, delete, bulk) | – | yazar hepsi | – | – |
| `isler.not` (job notes) | yazar kendi | yazar hepsi | yazar kendi | – |
| `isler.gecmis` (history, summary, day-end report) | – | okur hepsi | okur hepsi | okur hepsi |
| `girdiler` (catalogue, doses; never prices) | okur hepsi | yazar hepsi | okur hepsi | okur hepsi |
| `makineler.sofor` (12.4/12.5/12.7 driver subset, hour readings, maintenance log) | yazar kendi | yazar hepsi | – | – |
| `makineler` (full machinery) | – | yazar hepsi | – | – |
| `konum` | yazar kendi, okur hepsi | okur hepsi | – | – |
| `ekip` (names, photos of active people) | okur hepsi | yazar hepsi | okur hepsi | okur hepsi |
| `ayarlarim` (own name, photo, code; own phone through `hassas.telefon` kendi) | yazar kendi | yazar kendi | yazar kendi | yazar kendi |
| `hava` | okur | okur | okur | okur |
| `finans` + `hassas.para` | – | yazar hepsi | – | yazar hepsi |
| `hassas.sahiplik` | – | yazar hepsi | – | okur hepsi |
| `hassas.kadastro` | – | yazar hepsi | – | okur hepsi (my call: rent and ÇKS records use ada/parsel) |
| `hassas.telefon` | yazar kendi + read service contacts marked `sofor_gorebilir` (rule 4 exceptions) | yazar hepsi | yazar kendi | yazar kendi |
| `hassas.not` | – | yazar hepsi | – | – |
| `yetki` (people, roles, codes, farm settings) | – | yazar hepsi | – | – |

Calls marked here as mine (owner may change): agronomist does not see machinery or locations; accountant does not see machinery; agronomist and accountant see job history and the team's names and photos (as the login screen already does). Service contacts' phones (12.7) are part of `makineler` / `makineler.sofor`, not of `hassas.telefon` hepsi.

### Where it lives
- **People and farms (Supabase, final shape):** `ciftlikler(ciftlik_id, ad, kod)`, `kisiler(kisi_id, auth_kullanici_id, ad, foto)` (one person across farms), `uyelikler(ciftlik_id, kisi_id, rol, aktif)` unique on `(ciftlik_id, kisi_id)` (one role per person per farm; my call, keeps checks simple), `rol_izinleri(rol, izin_kapisi, erisim, kapsam)` (global defaults; a `ciftlik_id` column may be added later for per-farm changes), `kisi_iletisim(ciftlik_id, kisi_id, telefon)` (`hassas.telefon`).
- **Apps Script (now):** the same table as a constant `ROL_IZINLERI` in the `kullanicilar` door. A test proves the constant and the SQL seed are identical (one list, two copies, checked).
- **Pilot farm:** one `ciftlik_id` row; every existing and new row gets it.

### Enforcement in Apps Script (phase R)
- The door action table entry `{ roller, yontem, yazar, isle }` from the door design changes `roller` to `izin: ['isler.ilerlet', 'yazar']`. `Api.gs` resolves the caller's role → permissions, refuses with the existing error code if the pair is missing, and passes `kimlik.kapsam` to `isle`.
- Handlers filter by `kimlik.kapsam === 'kendi'` (own notes, own settings, own location, own hour readings).
- Responses: the §1.5 whitelist stays. Every `kimlik.rol === 'yonetici'` branch that adds fields becomes `izinVar_(kimlik, '<door>', 'okur')`. Sensitive parts are added only under their `hassas.*` door.
- Login returns the caller's permission list; the frontend loads only the door scripts that list allows (lazy, never in `index.html` or the `sw.js` list except driver and shared doors).

### Enforcement in Supabase (phase H/A)
- Schemas: `isletme` (operational tables, **not exposed** to the REST API), `api` (the only exposed operational schema: one function per door action, returning whitelisted JSON), `public` (finance, unchanged location). My call: same Supabase project as finance, so one login serves manager and accountant and finance can join fields by `tarla_id`; the schema split plus RLS keeps it apart. A separate project was considered (strongest wall) and rejected: two logins and no joins.
- `api` functions are `security invoker`: they run as the caller, so RLS on `isletme` applies inside them. They are the backend for business rules (owner decision); the frontend only calls them.
- One helper `izin_kapsami(ciftlik_id, izin_kapisi, erisim)` (security definer, narrow, like `yonetici_mi`) returns `hepsi`, `kendi` or null for `auth.uid()` from `uyelikler` + `rol_izinleri`, honouring `aktif`.
- One policy template per table: allowed if `izin_kapsami(row.ciftlik_id, <table's door>, <op>) = 'hepsi'`, or `= 'kendi'` and `row.kisi_id = ben()`. Select uses `okur`; insert/update use `yazar`; no delete grants (cancel instead), as in finance.
- Finance RLS: `yonetici_mi()` becomes `izin_kapsami(…, 'finans', …)`; finance tables gain `ciftlik_id` (default the pilot farm). `yoneticiler` is replaced by `uyelikler` rows with `rol = 'yonetici'`.
- Sensitive tables (`kisi_iletisim`, `tarla_notlari` for `ic_not`, finance `tarla_kadastro`, `tarla_hissedarlari`, tenure) are separate tables under their `hassas.*` door, so RLS alone keeps them out.
- Farm separation: every policy checks the row's `ciftlik_id`; a person with two farms picks the active farm at login (stored on the device) and every `api` call passes it; the function checks membership.

## Hybrid migration

### Phase order
Each step is its own branch and acceptance check; any step can stop without harm.
1. **R1 – permission model in code.** `ROL_IZINLERI`, `izin` in door action tables, `izinVar_`. Existing driver and manager responses stay byte-identical (existing API and whitelist tests prove it). Needs the door split finished.
2. **R2 – people and roles in the Sheet.** `Soforler` gains a `rol` column at the end (default `sofor`; the tab is the people list from now on). Manager screen "Ekip": add a person with a role, renew code, deactivate. Agronomist and accountant sign in with name + code on the same shared link; the server decides the role. Manager keeps the `?y=` link for now.
3. **R3 – agronomist screens.** Read-only map, field card, İşler; "Not ekle" on a job (new tab `Is_Notlari(is_id, kisi, zaman, metin)`, own notes editable). No money, no sensitive door.
4. **R4 – accountant.** Supabase gets `ciftlikler`, `kisiler`, `uyelikler`, `rol_izinleri`; finance RLS moves to `izin_kapsami`; the accountant gets a finance login by e-mail link and reads the field side in the main app with name + code. Hard rule 7 and `09-finance.md` updated.
5. **H1 – copy (gölge).** Schema `isletme` with one table per mirrored tab (Tarlalar, Is_Emirleri, Is_Turleri, Girdiler, Soforler → `kisiler`/`uyelikler`/`kisi_iletisim`, Konumlar, Kayitlar, Is_Notlari, machinery tabs, Ayarlar). `ic_not` goes to `tarla_notlari`, phones to `kisi_iletisim`, codes and tokens are **not** copied. Apps Script pushes changes (below). The app does not read it yet; a nightly compare runs for at least a week of pilot use with zero differences before H2.
6. **A – one login (Supabase Auth).** Details below. After this every device has a Supabase session, and Apps Script accepts it for writes.
7. **H2 – reads from the copy, door by door.** `durum` and `tarlalar` first, then measure (target under 1 s). Then machinery, history, summary. Writes still go to Apps Script → Sheet → copy. A per-door switch `okuma_kaynagi = supabase | sheet` in Ayarlar lets the manager fall back without a deploy.
8. **Refresh replaced** (below): change numbers first, Realtime doorbell after.
9. **H3 – doors flip, one at a time.** Order: `kullanicilar` (already in A), `konum`, `makineler`, `tarlalar` (Mahsul Planı import writes through a service-key `api` call), `isler` last (onEdit, undo, bulk, day-end e-mail). Per flip: protect the tab, final push, compare, switch the door's write path to `api` functions, start the database → Sheet report export for that tab, keep the old path one week as fallback.
10. **H4 – Sheet retired as the record.** Apps Script keeps only: Mahsul Planı import (reads the plan, writes the database), e-mail reports (read the database), finance backup. Later these may move to Edge Functions + `pg_cron`. Files move to Supabase Storage here or later.

### How changes reach the copy (H1–H2)
- **App writes:** `yaziEylemi_` already knows which rows it touched. After the Sheet write and lock release it upserts those rows into `isletme` with the service key (one `UrlFetchApp` call). If that fails, the tab is marked dirty and the next check retries; the user's write is never undone by a copy failure.
- **Hand edits:** an **installable** on-edit trigger (runs as the owner, can call out) pushes the edited rows. The existing simple `onEdit` stays for its current job.
- **Edits that fire no trigger** (paste via import, sort, row delete, menu scripts): a time trigger every 5 min hashes each mirrored tab and pushes the whole tab when the hash changed (108 fields and a few hundred jobs are small). Deleted rows are deleted in the copy, since the Sheet is the record.
- **Kayitlar** is append-only: pushed by last pushed row number.
- Every push is an idempotent upsert by the tab's key (`tarla_id`, `is_id`, driver name → `kisi_id`, …); repeating a push is harmless.

### Noticing and repairing drift
- `isletme.ayna_durumu(sekme, son_itme, sheet_ozeti, satir_sayisi, kirli)`: written on every push and by the 5-minute check (heartbeat).
- Nightly compare: row count and per-row hash Sheet vs copy for every tab; result in a Sheet tab `Senkron_Durumu`; any difference → e-mail to the manager and the tab is re-pushed.
- Manager app: a quiet banner "Kopya X dakikadır güncellenmedi" when the heartbeat is older than 15 min or any tab is dirty.
- Drivers: if the heartbeat is older than the limit, the read falls back to Apps Script automatically (same as the `okuma_kaynagi` switch).
- Repair: menu "Kopyayı baştan kur": full re-push of every mirrored tab, Sheet overwrites copy. Safe to run any time because the Sheet is the record until a door flips.
- After a door flips, direction reverses for that tab only (database → Sheet report); the report tab is protected so a hand edit cannot be mistaken for a change.

## Login (Supabase Auth)
- Every person becomes a Supabase Auth user linked from `kisiler.auth_kullanici_id`.
- **Manager, accountant:** e-mail link, as finance today. The `?y=` link is retired after the manager has signed in on each device.
- **Agronomist:** name + code by default; e-mail link if the person prefers (per person).
- **Drivers:** same screen (profiles, name, 4-digit code). The code is checked by an Edge Function `giris`: same rules as 1.7 (5 wrong → 60 s lock, 20 per Istanbul day), counters and a salted hash of the code in server-only tables (no grants to `anon` or `authenticated`). On success it opens a session for that person's auth user and returns access + refresh tokens; the device stays signed in like today. The exact session mechanism (admin magic link verified server-side, or a signed token) is left to the builder; neither the code nor a password ever reaches the device.
- Login screen profiles: `api.giris_profilleri(ciftlik_kodu)` callable without login, returns only `ad, foto` of active code-login people (as today).
- Revoking: `uyelikler.aktif = false` → RLS returns nothing even for a still-valid token; sessions are also signed out through the admin API.
- **Transition:** during A, Apps Script `tokenDogrula_` accepts both the old token and a Supabase access token (checked against `/auth/v1/user`, cached 5 min by a hash of the token, never logged). Old tokens stop on a date the owner picks, after every pilot device has logged in once on the new path.

## Replacing the 20 s poll
- **Step 1 (with H2): change numbers.** `isletme.degisiklikler(ciftlik_id, kapi, no)`; a trigger bumps the door's number on every insert/update (copy pushes included). The app calls `api.degisiklik_no()` every 20 s (cheap, one row per door) and refetches only doors whose number moved.
- **Step 2: Realtime doorbell.** The same trigger sends a Realtime **broadcast** on a private per-farm channel with only `{kapi, no}`, never row data; channel access is authorised by membership. The app refetches through `api` functions as in step 1. Postgres-changes streams (which carry whole rows) are not used, so a whitelist leak through Realtime is impossible.
- If the channel drops (bad signal in the field), the app falls back to the change-number check every 60 s; offline banner and outbox are unchanged.
- Location uses the same doorbell (`konum`).

## Writes after a door flips
- `api` write functions take `istemci_islem_id`; a unique index on `isletme.islem_kayitlari` makes repeats return the first answer (same contract as `yaziEylemi_`). The database transaction replaces `LockService`.
- Responses stay `{ok, hata?}` with today's error codes, so the outbox (`kuyruk`) and screens do not change; only `api.js` routes a door's actions to Apps Script or Supabase by a per-door setting the server returns.
- `Kayitlar` becomes `isletme.kayitlar` (append-only, no update grant); undo and history read it.
- "Today" in functions: `(now() at time zone 'Europe/Istanbul')::date`.

## Driver privacy in the new setup
- Drivers reach operational data only through `api` functions, which build answers from the §1.5 whitelist (same keys as now). `isletme` is not exposed, so a driver cannot read a table directly even with a valid token.
- RLS is the second wall: a driver token holds no `hassas.*` or `finans` door, so even a wrong `api` function returns no sensitive rows.
- Sensitive data is in separate tables; there is no "driver view" of a table that also has money or owner columns.
- Realtime carries door names and numbers only.
- Location: one row per person in `isletme.konumlar`, overwritten; no history table, no Realtime row stream.
- Code on the phone: driver devices load shared doors and driver doors only; manager, agronomist and accountant scripts load on demand after login and are never precached for a driver.

### Tests that change or are added
- `finans/test/gizlilik.test.mjs`: the "no `supabase` in driver files" rule becomes: driver files may use the Supabase client only for `api` RPC calls, auth and the doorbell; they must not contain `finans`, finance table names, schema names other than `api`, `.from(` table access, or `service_role`. The manager-bridge list stays.
- New PGlite RLS matrix test: for each role × each table × select/insert/update/delete, the expected result is generated from `rol_izinleri`; sensitive and finance tables return zero rows for driver and agronomist; a user of farm A sees zero rows of farm B; an inactive membership sees nothing.
- New `api` whitelist test per role: exact keys of every read function, like `duman.test.js` `IZINLI` today.
- Parity test: Apps Script `ROL_IZINLERI` equals the SQL seed.
- `apps-script/test/duman.test.js`: whitelist checks extended to agronomist and accountant responses (no sensitive keys).
- Copy tests: push is idempotent; a hand-edited, deleted or pasted row reaches the copy; compare finds a planted difference.
- Bundle test: `index.html` and `sw.js` reference no file that only manager, agronomist or accountant doors use.

### Hard rules that change (in the commit that changes the behaviour)
- Rule 2: operational data lives in Supabase schema `isletme` (no money columns); the Sheet is first the record, later a report copy. Until a door flips, the Sheet stays the record for that door.
- Rule 7: finance is manager + accountant (R4).
- Rule 1 wording: "Only roles holding the matching `hassas.*` door see money, owners, shares, tenure; drivers and agronomists never do."
- Rules 3, 4, 5, 6 stay as they are; 3 also covers `api` functions.

## Left to the builder
- Exact table and column names in `isletme`, keys of tabs without an id (e.g. `Girdiler`), the session mechanism inside `giris`.
- Whether the driver bundle uses `supabase-js` (pinned, as `finans.html` does) or plain `fetch` for RPC and auth; Realtime likely needs the client, loaded lazily.
- Hash method for the 5-minute check; heartbeat limit for driver fallback (suggest 10 min).
- Commit granularity inside each phase.

## Open points to check before the phase that needs them
- Supabase plan limits (Realtime connections, Edge Function calls, database size, free-plan pausing) and whether to move to a paid plan before A. Not checked.
- How the accountant's two logins in R4 (finance e-mail link + name/code) feel in use; A removes the second one.
- Whether the agronomist should later create work orders (owner chose "see and note" for now; the table allows `isler.plan` yazar later without code changes).

## Risks
- Copy drift during H1–H2: caught by heartbeat, 5-minute hash check, nightly compare and the fallback switch.
- Apps Script quotas from the extra `UrlFetchApp` calls: small at pilot size; watch in the H1 week.
- A leak through a new `api` function: the per-role whitelist test and RLS matrix test run on every change.
- Drivers logged out during A: both tokens accepted until every device has moved.
