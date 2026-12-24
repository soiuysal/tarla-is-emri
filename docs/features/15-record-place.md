# 15. Record place (single switch to the database)

**Purpose:** the operational record (fields, people, location, jobs, machines, settings) moves from the Sheet to Supabase in one switch per farm. Both modes are in the code; one value decides which one is live.

**Door:** `ayna` (switch tools), `platform` (gateway, app routing), schema `isletme` / `api` in `finans/`.

**Files:** migrations 045–053; `apps-script/platform/Gecit.gs`, `ayna/Gecis.gs`; `web/js/platform/veritabani.js`, `api.js`, `kuyruk.js`, `oturum.js`; `web/js/uygulama/yonetici-listeler.js`, `web/js/tarlalar/tarla-detay-not.js`; `finans/araclar/deneme-ciftligi.sql`. Tests: `finans/test/isletme/`, `apps-script/test/gecit.test.js`, `gecis.test.js`, `test/kayit-yeri.test.js`, `yonetici-listeler.test.js`, `deneme-finans.test.js`.

**Depends on:** 1 (API), 8 (queue, sessions), 13 (copy). Status: live, the pilot farm is `vt` since 2026-12-25 00:25 Istanbul; the Sheet is an archive, the way back stays open for a week (`docs/roadmap.md`).

## 15.1 The two values
- Database: `isletme.ciftlikler.kayit_yeri` = `sheet` (default) or `vt`. While `sheet`, `api.yaz` refuses (`kayit_yeri`) and nobody reads the new tables.
- Apps Script: Script Property `KAYIT_YERI` = `sheet` (default when missing), `gecis` (moving) or `vt` (`kayitYeri_`). Anything else is an error, never a guess.
- Allowed pairs: `sheet`/`sheet`, `vt`/`vt`, or `gecis` with either. **Never let both sides accept writes.** `yaziEylemi_` checks the mode again under the script lock, so a write that waited for the lock cannot land in the Sheet during the move.
- `durum` and `degisiklik_no` carry `kayit_yeri` only when it is `vt`; missing means `sheet`. The app stores it per farm (`tarla_kayit_yeri`) and changes path without a reload.

## 15.2 Tables and rights (045)
- Real columns instead of Sheet cells; rows keep their ids and `sira`. `kayitlar` is append-only; `islemler` holds the first answer per `istemci_islem_id`; `konumlar` one row per person, no history.
- No session may write a table. Reading is by RLS and column grants: not granted are `ic_not`, `kaynak`, driver phones, code hashes, device hashes, log rows, `makineler.ic_not`, serial number, plate.
- Policies compare `ciftlik_id` with the subquery `isletme.izinli_ciftlikler(<door>)`, so the permission is checked once per query. Never call `izin_kapsami(ciftlik_id, …)` in a policy of these tables: it runs per row (5,000 jobs took 2 s; `hiz.test.mjs`). Migration 049 gives the `ayna_*` policies the same form; who sees what is unchanged (`politika-esitlik.test.mjs`).
- Codes and device tokens are stored only as SHA-256 (code with a salt per person). Neither is in the backup, so restoring a backup needs new driver codes.
- Money, rent, owners and tenure have no column here. `ada`/`parsel` are recorded only in `public.tarla_kadastro`.

## 15.3 Writing (049–051)
- One function per action, `isletme.e_<action>`; the catalogue `isletme.eylemler` holds roles, whether an id is required, service-only actions and answer fields that are not stored (`kod`).
- Two doors, same function: `api.yaz` (session of the phone) and `api.eylem_adina` (service key; Apps Script gateway, names the person by device-token hash or `kisi_id`). The person comes from the session or the hash, never from the request.
- Same `istemci_islem_id` through either door: written once, the stored answer is returned with `tekrar`.
- Rules (undo window, second completer, machine choice, limits, error names) equal the Apps Script handlers; `yazma-esitlik`, `makine-esitlik`, `tarla-kisi-esitlik` run every action on both and compare answers, screens and logs. Change both sides together until the Sheet is closed.
- A field write updates `public.tarlalar` (finance) through a trigger; a crop goes to the crop record and comes back. Only the pilot farm is connected to finance (`finans_ciftlik()`).

## 15.4 Reading (047, 048, 052)
- `isletme.kaynak_<tab>` views return the new tables for a `vt` farm and the copy (`ayna_*`) for a `sheet` farm, in the same shape; the six older read functions use them unchanged. New reads (`gecmis`, `sofor_makineler`, `makine_detay`, `makine_fotolari`, `bakim_anlatim`, `ayarlarim`, `sofor_listesi`, `listeler`) check the role inside.
- Computed machine values (hours, maintenance state) are calculated on read, not stored.
- `isletme.is_adaylari` picks the jobs the exact filter can show before their bodies are built. It must stay a superset of that filter.
- Measured with 5,000 jobs and 20,000 log rows: driver list 25 ms, writes 2–3 ms; the manager's full list and `tarla_isleri` about 0.25 s per 1,000 jobs.

## 15.5 Apps Script as gateway (`Gecit.gs`)
- In `vt` every request goes to `api.eylem_adina`; the Sheet is not touched. Drive files (`makine_ruhsat`, `makine_kilavuz`, `bakim_resim`), sign-in, `oturum_koprusu`, mails, weather and the backup stay here.
- Unreachable database, or a farm not yet `vt` there: `sunucu_yogun`, so phones keep the request. In `gecis`: writes get `sunucu_yogun`, reads work. During the way back every request gets it, before the token is checked: tabs are half filled, and a `yetkisiz` would make a phone drop its queue.
- A file whose database answer is lost: the call is repeated once with the same id, and the Drive file is trashed only after a definite refusal (`gecitDosyasi_`).
- In `vt` the `onEdit` rules, copy triggers and Sheet menus that write do nothing (`sheetMenusuKapali_` tells the user).
- `havaDoldur` (every 15 minutes, only in `vt`): weather for completed jobs that wait for it.

## 15.6 The app
- In `vt` all actions except the Drive ones and sign-in go straight to the database. If it cannot be reached or refuses the session, the same request with the same id goes through Apps Script. A logical refusal is final, except `kayit_yeri`: the stored value is dropped and Apps Script is asked.
- `Api` adds an `istemci_islem_id` to every POST except `konum` and `oturum_koprusu`. Direct write timeout 15 s.
- Queue entries keep the token and farm of the moment of the tap. Sessions of other people in the queue live in memory only.
- "Ayarlar ve listeler" (manager, only in `vt`): job types, work speeds, notification settings, hidden fields. "Sheet'i aç" is hidden then. The field card gets "İç not".

## 15.7 Menu "Geçiş" (`Gecis.gs`)
- "Prova yap": sends all 16 tabs, places them, compares with a fresh copy. Shows counts, or tab/row/column of every problem. Changes nothing live. Refused once the record is not in the Sheet.
- The compare treats two numbers as equal when they differ only by print rounding (relative 1e-12, `hucre_ayni`, 053): the live database prints `float8` with 15 digits (`extra_float_digits = 0`), a phone sends 17. Tests run with the same setting (`yardimci.mjs` `canliAyari`).
- "Geçişi yap": needs a clean rehearsal and a backup file from the same day, and the published web app must already run this code (`gecisYayinGuncelMi_` asks the address in the app's `config.js`; menus run the pushed code, phones the deployed version). Order: `gecis` → running write finishes → tabs → place → compare → database `vt` → `vt` → weather trigger. A fault before the database step returns to `sheet`; a lost answer is resolved by reading the database value.
- "Sheet'e geri dön": `gecis` → database `sheet` → all tabs read, then written → new codes → `sheet` → lists, products and copy refreshed. A fault returns to `vt`. `ada`, `parsel`, `token`, `kod`, `link` cells are kept by id. Phones that signed in after the switch stay signed in: their token hashes are kept as Script Properties `cihazlar_<kisi_id>` (`soforSatirNo_`) and go back to the database at the next switch. Drivers added or given a new code after the switch get a new code, shown once in the final message.
- Interrupted (time limit): stays in `gecis`, nobody can write, phones keep their requests. Running the menu again after 7 minutes finishes or undoes it. After an interrupted way back, "Sheet'e geri dön" starts it over and "Geçişi yap" gives it up (the database rows were not touched).
- Weather trigger missing: the message says so; "Geçişi yap" again installs it.
- Rows that Sheets would turn into numbers, dates or formulas are written as text (`gecisMetni_`).

## 15.8 Trial farm `deneme`
- `finans/araclar/deneme-ciftligi.sql` creates or resets it with made-up data and prints new driver codes; it touches only rows of that farm (tested against every table of `public` and `isletme`).
- Opened with `&c=deneme` in the link; the app shows a "DENEME" badge, keeps its cache apart and never connects to finance (field codes can equal the real ones). Manager token and person id: Script Properties `DENEME_YONETICI_TOKEN`, `DENEME_YONETICI_KISI_ID`.
- Products are shared with the pilot (name, unit, dose; no price).

## Known issues
- The manager's full job list and `tarla_isleri` grow with the number of jobs (15.4); revisit above about 3,000 jobs.
- Deploy order is mandatory: migrations, then web, then Apps Script. The other way round the daily backup stops (`bilinmeyen_tablo`).
- The trial farm gets no weather before the switch (the trigger is installed by it).
- Not measured on real Google: run time of the way back against the 6-minute limit.
- After the switch the Sheet shows the old state; hand edits there have no effect.

## Design history
- Spec `docs/superpowers/specs/2026-12-23-supabase-tek-veritabani-yol-haritasi.md`, plan `docs/superpowers/plans/2026-12-24-tek-gecis.md` (with rulings and the live steps).
