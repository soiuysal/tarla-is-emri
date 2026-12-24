# One database, step 1a: daily backup and one product list — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every original table is backed up daily in a form that has been restored once, and products (name, unit, doses, in use) are kept only in the database.

**Architecture:** The backup also writes one JSON file per run next to "Tarım Yedek"; a local script proves it restores into an empty schema. Products live in `public.girdiler` + `girdi_dozlari`; Apps Script fills the Sheet tab `Girdiler` from them, and the existing copy carries the tab to the app, so no read function and no job code path changes. The five-minute check already calls `ayna_nabiz`; its answer now carries a fingerprint of the product list, so noticing a change costs no extra request.

**Tech Stack:** Apps Script (V8), Postgres on Supabase, PGlite tests, vanilla ES modules.

**Spec:** `docs/superpowers/specs/2026-12-23-supabase-tek-veritabani-yol-haritasi.md` (step 1). Fields are the next slice (1b) with their own plan.

## Global Constraints
- Drivers never see price, cost, stock, rent or owner. The product list sent out has exactly: `girdi_adi, kategori, birim, doz_bugday, doz_aycicegi, doz_kanola, aktif`.
- Only these categories leave finance: `Tohum`, `Gübre`, `Yaprak gübresi`, `İlaç` (the category of a pesticide added in "Harcama gir"), `Herbisit`, `Fungisit`, `İnsektisit`.
- `tc_no` never leaves the database, not even into the backup.
- No file ID, key, token, e-mail or real data in the repo. The restore script prints table names and counts only.
- Migrations are append-only and gapless in the repo (`paylasilan-proje.test.mjs`). Numbers here are 041 and 042 (040 is the CKS taahhütname migration, live since 2026-12-24); take the next free ones after `git pull` if another branch landed first (`asistan-1-soru-hafiza` also has unmerged migrations).
- Visible text is Turkish. Bump `ONBELLEK_ADI` in `web/sw.js` when a precached file changes.
- `aynaKontrol` is at its daily time limit (about 19 s per run measured): nothing may be added to a run in which the product list did not change.
- Applying a migration, changing live data, pushing to `main` and `clasp` need the owner's go-ahead each time. Same deployment only.

## Findings that shaped this (read-only check, 2026-12-23)
- 28 products in the database, 26 in the Sheet; 25 are the same in name, category, unit and every dose.
- Missing in the Sheet: "Enzyma (Genta)", "Znp (Genta)". Same product under two names: Sheet "Enforcer" (0.3 L/da, used in 37 jobs), database "Enforcer (Nufarm)" (0.28 L/da).
- Jobs store the product **name**. Renaming a product would lose the unit in old jobs, so old names are remembered.
- Original tables outside `public`: `isletme.ciftlikler`, `kisiler`, `uyelikler`, `rol_izinleri`. No backup today.

## Review Focus
1. The product answer is empty or an error → the Sheet tab stays as it is, never cleared (Task 5).
2. A product is renamed, then renamed back, or another product takes the old name → each name appears once, the real product wins (Task 4).
3. A finance-only item ("Avukat ücreti", "Mazot") → never appears in the list (Task 4).
4. One table comes back empty while the total barely changes → the backup stops and keeps the old one (Task 2).
5. A new job uses a product added in finance a minute ago → accepted after one refresh, not refused (Task 5).

---

### Task 1: Backup source for the `isletme` originals

**Files:** Create `finans/supabase/migrations/041_ortak_yedek.sql`; Test `finans/test/ortak/041_yedek.test.mjs`

**Interfaces — Produces:** `api.yedek_oku(p_tablo text) returns jsonb`: `{ok:true, satirlar:[...]}` or `{ok:false, hata:'bilinmeyen_tablo'}`; `service_role` only.

- [ ] **Step 1: Failing tests**
  - `yedek_oku returns the rows of the four original tables`: for each of `ciftlikler, kisiler, uyelikler, rol_izinleri`, `ok` is true and `satirlar.length` equals `count(*)`.
  - `yedek_oku refuses anything else`: `ayna_tarlalar`, `kisiler; drop table x`, `''` → `{ok:false, hata:'bilinmeyen_tablo'}`.
  - `only the service role may call it`: `has_function_privilege` is false for `anon` and `authenticated`, true for `service_role`.
- [ ] **Step 2:** `cd finans && node --test test/ortak/041_yedek.test.mjs` → FAIL, function does not exist.
- [ ] **Step 3: Implement** as `security definer` with `search_path = isletme, pg_temp`; compare `p_tablo` with a literal array, then `format('%I')`; revoke from `public, anon, authenticated`, grant to `service_role`.
- [ ] **Step 4:** same command → PASS; `npm test` → all pass.
- [ ] **Step 5: Commit** `Yedek: isletme asil tablolari icin servis okumasi (041)`

### Task 2: Daily backup with a JSON file

**Files:** Modify `apps-script/finans/YedekFinans.gs`, `apps-script/veri/Menu.gs`; Test `apps-script/test/yedek.test.js`, `finans/test/ortak/yedek-kapsami.test.mjs` (new)

**Interfaces**
- Consumes: `api.yedek_oku`, `supabaseServisRpc_(ad, govde)`.
- Produces: `YEDEK_ISLETME_TABLOLARI_` (array of the four names); JSON file `Tarım Yedek <yyyy-MM-dd>.json` = `{surum: 1, zaman, tablolar: {"public.x": [...], "isletme.y": [...]}}`; pure helpers `yedekSilinecekler_(adlar, bugun)`, `yedekBosalanlar_(oncekiMetin, sayilar)`; trigger setup `gunlukYedekKur_`.

- [ ] **Step 1: Failing tests**
  - `yedekSilinecekler_`: keeps the newest 14 daily files and the first file of each of the last 12 months, returns the rest; ignores names that do not match the pattern.
  - `yedekBosalanlar_('girdiler: 28 | gelirler: 0', {girdiler: 0, gelirler: 0})` → `['girdiler']`; a table missing from the old text is not reported.
  - `finansYedegiAl_ writes the JSON before it touches the Sheet` and `stops without writing anything when a table went empty` (fake `DriveApp`/`SpreadsheetApp`; expect the error text to contain `Yedek DURDURULDU` and the table name).
  - `the JSON holds no tc_no`.
  - Coverage (`yedek-kapsami.test.mjs`): every base table in `public` is in `YEDEK_TABLOLARI_`, and every base table in `isletme` is in `YEDEK_ISLETME_TABLOLARI_` or in a named list of tables that need no backup (`ayna_*`, `ayna_durumu`, `nabiz`, `degisiklikler`, `golge_farklari`).
- [ ] **Step 2:** `node --test apps-script/test/yedek.test.js` → FAIL on the missing helpers.
- [ ] **Step 3: Implement.** Order: read all tables → stop checks (existing 50% rule, then `yedekBosalanlar_`) → JSON file in the folder of "Tarım Yedek" (same-day file is replaced) → existing Sheet rewrite → old files to the bin. `isletme` tables go only into the JSON. The dated Sheet copies (`yedekKopyasiAl_`) are removed; existing copies stay. `gunlukYedekKur_` replaces `haftalikYedekKur_`: deletes old triggers of `finansYedegiAl_`, creates `everyDays(1).atHour(2)` in Europe/Istanbul (clear of 00:30 crops and 03:30 compare). Menu labels: `Yedegi simdi al`, `Gunluk yedegi kur`.
- [ ] **Step 4:** `node --test "apps-script/test/*.test.js"` and `cd finans && npm test` → all pass.
- [ ] **Step 5: Commit** `Yedek: her gun, geri yuklenebilir JSON dosyasi, bosalan tablo korumasi`

### Task 3: Restore, proven

**Files:** Create `finans/araclar/yedek-dene.mjs`, `finans/araclar/yedek-yukle.mjs`; Test `finans/test/ortak/yedek-yukle.test.mjs`; Modify `finans/README.md`, `web/js/finans/rapor/durum-hesap.js`, `finans/test/rapor/durum-hesap.test.mjs`

**Interfaces — Produces:** `yedekYukle(db, yedek) -> Promise<{tablo, dosya, yuklenen}[]>`; command `node finans/araclar/yedek-dene.mjs <file.json>`.

- [ ] **Step 1: Failing tests**
  - `a backup loads into an empty schema and reads back the same`: build a database with rows in `muhataplar, girdiler, girdi_dozlari, alimlar, alim_kalemleri, satislar, isletme.kisiler, isletme.uyelikler`, dump it in the JSON shape, load it into a second database, compare every table as sorted JSON (without `tc_no`).
  - `generated columns are skipped` (`satislar.brut_tutar`, `stopaj_tutari`, `net_tutar` are recomputed equal).
  - `new rows get a free id after loading`: insert into `girdiler` after the load succeeds.
  - `an unknown table in the file stops the load` with its name in the error.
  - `yedekSatiri`: warning from more than 48 hours: 49 h → `{metin: 'Son yedek 2 gün önce alındı. Yedek betiğini kontrol et.', uyari: true}`; 47 h → no warning.
- [ ] **Step 2:** run both test files → FAIL.
- [ ] **Step 3: Implement** `yedekYukle`: `session_replication_role = replica`; empty the listed tables (migrations seed some); insert with `overriding system value` from `jsonb_populate_recordset(null::<table>, $1)` over non-generated columns; reset identity sequences to `max(id)`; restore the role setting in `finally`. `yedek-dene.mjs` applies the migrations in PGlite, loads the file, prints `tablo dosya yuklenen` per table and exits 1 on any difference.
- [ ] **Step 4:** tests → PASS. README section "Yedekten geri dönme" in Turkish: download the file, run the check, what is not in it (`tc_no`, sign-in accounts, Drive files).
- [ ] **Step 5: Commit** `Yedek geri yukleme denemesi ve 48 saat uyarisi`

### Task 4: The product list in the database

**Files:** Create `finans/supabase/migrations/042_stok_girdi_listesi.sql`; Test `finans/test/stok/042_girdi_listesi.test.mjs`; Modify `finans/test/035_ayna_yonetici.test.mjs`, `finans/test/036_api_yonetici_okuma.test.mjs` (heartbeat answer has one more field)

**Interfaces — Produces**
- `public.girdiler.eski_adlar text[] not null default '{}'`, kept by a `before update of ad` trigger.
- `isletme.girdi_listesi() returns jsonb`: array of the seven fields; no grant to app roles.
- `api.girdi_listesi(p_ciftlik_kod text)`: `{ok:true, ozet, satirlar}`, `service_role` only.
- `api.ayna_nabiz(...)`: unchanged signature, answer `{ok:true, girdi_ozet}`; `girdi_ozet` = `md5` of the list text, equal to `ozet`.

- [ ] **Step 1: Failing tests**
  - `the list has exactly the seven fields`; no key other than those, for a product that has purchases and stock.
  - `only the seven categories`: items with category `Avukat`, `Mazot` or null are absent.
  - `doses`: Buğday 20.5 → `doz_bugday: 20.5`, others null (0 would be a real dose); a dose for `Arpa` adds no field.
  - `inactive product is listed with aktif 'Hayır'`.
  - `renaming keeps the old name as an inactive row with the same unit`; `renaming back removes it`; `an old name now used by another product appears once, as the real product`.
  - `order`: category in the order of Global Constraints, then name; old names last.
  - `the heartbeat fingerprint changes with name, unit, dose and aktif, and not with a purchase`.
  - `authenticated cannot call api.girdi_listesi or isletme.girdi_listesi`.
- [ ] **Step 2:** `cd finans && node --test test/stok/042_girdi_listesi.test.mjs` → FAIL.
- [ ] **Step 3: Implement.** Copy `ayna_nabiz` from 035 and add only the new field. The migration changes no product row.
- [ ] **Step 4:** `npm test` → all pass, including `paylasilan-proje` and `gizlilik`.
- [ ] **Step 5: Commit** `Urun listesi veritabanindan: eski adlar, servis okumasi, nabiz izi (042)`

### Task 5: The Sheet tab filled from the database

**Files:** Create `apps-script/veri/GirdiYenile.gs`; Delete `apps-script/veri/IceAktarGirdiler.gs`; Modify `apps-script/veri/Menu.gs`, `apps-script/ayna/AynaKontrol.gs`, `apps-script/tarlalar/MahsulYenile.gs`, `apps-script/isler/EylemIsOlustur.gs`, `apps-script/isler/EylemIsGuncelle.gs`; Test `apps-script/test/girdi-yenile.test.js`

**Interfaces**
- Consumes: `api.girdi_listesi`, `girdi_ozet` from the heartbeat.
- Produces: `girdiSheetiYenile_() -> {ok, degisti}` (caller holds the script lock); `girdiIzleGerekirse_(ozet)` for the check; `isSecenekleriTaze_(adlar)` = `isSecenekleriOku_()`, refreshed once if a name is not in it.

- [ ] **Step 1: Failing tests**
  - `writes the list in the tab's column order and clears surplus rows`.
  - `no change → no write` (count `setValues` calls).
  - `never clears the tab`: answer null, `{ok:false}`, empty `satirlar`, or a row without `girdi_adi` or `birim` → `{ok:false, degisti:false}` and the tab unchanged.
  - `check: same fingerprint → no girdi_listesi request; new fingerprint → one request, tab written, Girdiler pushed, fingerprint stored`; when the refresh fails the fingerprint is not stored.
  - `is_olustur with an unknown product refreshes once and succeeds`; `still unknown → girdi_gecersiz after exactly one request`; `a known product makes no request`. Same three for `is_guncelle`.
  - `the nightly job refreshes even with the same fingerprint` (repairs hand edits).
- [ ] **Step 2:** `node --test apps-script/test/girdi-yenile.test.js` → FAIL.
- [ ] **Step 3: Implement.** The check calls `girdiIzleGerekirse_` after `aynaBellekKapat_()`, with `tryLock(5000)`; it skips quietly if busy. Fingerprint in Script Property `girdi_ozet`. After a change, `aynaIt_(['Girdiler'])` runs once the lock is released. The tab gets the existing warning-only protection. Menu: `Girdileri ice aktar / guncelle` is replaced by `Girdileri yenile`. No action is added, so the action table snapshot stays the same.
- [ ] **Step 4:** `node --test "apps-script/test/*.test.js"` and `cd finans && npm test` → all pass (parity tests untouched).
- [ ] **Step 5: Commit** `Girdiler sekmesi veritabanindan dolar; elle ice aktarma kalkti`

### Task 6: Doses and "in use" on the Kalemler screen

**Files:** Modify `web/js/finans/defter/ekran-kalemler.js`, `web/js/finans/veri.js`, `web/js/finans/veri-mock.js`, `web/js/finans/defter/harcama-liste-hesap.js`, `web/sw.js`; Test `finans/test/defter/kalem-doz.test.mjs`

**Interfaces — Produces:** `veri.girdiDozlari(girdiId) -> {mahsul: doz}`; `veri.girdiDozKaydet(girdiId, {mahsul: doz})` (upsert; empty = 0); `veri.pasifGirdiler()`; `girdiGuncelle` also writes `aktif`; pure `isteKullanilir(kategori)` and `dozOku(metin) -> number | null` (null = invalid, comma accepted).

- [ ] **Step 1: Failing tests**
  - `dozOku`: `'0,28'` → 0.28, `''` → 0, `'-1'` and `'abc'` → null.
  - `isteKullanilir`: true for the seven categories, false for `Mazot` and null; the list equals the one in migration 042 (read from the file).
  - Mock: saved doses read back; an item set to not in use leaves `harcamaFormuVerisi().girdiler` and appears in `pasifGirdiler()`.
- [ ] **Step 2:** `cd finans && node --test test/defter/kalem-doz.test.mjs` → FAIL.
- [ ] **Step 3: Implement.** In "Kalemi düzenle", for the seven categories only: `Dekara doz` with one number field each for Buğday, Ayçiçeği, Kanola (unit shown), and a checkbox `Kullanımda`. Hint: `Ad, birim ve doz iş emirlerinde de kullanılır; değişiklik uygulamaya birkaç dakikada geçer.` Below the table, `Kullanılmayanlar (n)` opens a list with `Yeniden kullan`. Follow `docs/features/11-ui-guidelines.md`.
- [ ] **Step 4:** `npm test` → all pass. Local preview `finans.html?mock=1`, phone width: edit a dose, reopen, value kept; set not in use, bring back; console clean.
- [ ] **Step 5: Commit** `Kalemler: dekara doz ve kullanimda secimi`

### Task 7: Documents

**Files:** Modify `docs/features/02-data-model.md`, `04-work-orders.md`, `09-finance.md`, `13-copy.md`, `CLAUDE.md`, `finans/CLAUDE.md`, `finans/README.md`, `docs/roadmap.md`

- [ ] **Step 1:** 02: `Girdiler` is filled from the database, not edited by hand; the products import is gone. 04: unknown product refresh, old names. 09 §9.5: daily, JSON, retention, stop rules, restore check; Kalemler doses. 13: heartbeat field, product flow. `CLAUDE.md` hard rule 2: products are recorded in Supabase `public.girdiler`, all other operational data still in the Sheet.
- [ ] **Step 2:** `grep -rn "ice aktar\|haftalik\|weekly" docs/features finans CLAUDE.md` → no line still describes the old behaviour.
- [ ] **Step 3: Commit** `Belgeler: gunluk yedek ve tek urun listesi`

### Task 8: Go live (owner present; each line needs a yes)

- [ ] **Step 1:** Fresh-context review of the whole branch; fix findings; merge `main`; all three test commands pass.
- [ ] **Step 2:** Compare both product lists again, including `aktif` (read-only). Expected: only the three known differences. Otherwise stop and show the owner.
- [ ] **Step 3:** Apply 041, then 042 (old code keeps working: it ignores the new heartbeat field).
- [ ] **Step 4:** One product, one name: rename "Enforcer (Nufarm)" to "Enforcer" (owner, 2026-12-23) and set its wheat dose. The list dose is only the value a new job starts with, there is no single right one: the owner says different fields got different doses (2026-12-23). Use 0.3, the value in every job so far; it can be changed on the Kalemler screen. Never recompute doses of finished jobs from the list. Ask before changing the live record. Expected: `isletme.girdi_listesi()` holds both names, one of them inactive.
- [ ] **Step 5:** Push the frontend to `main`; then the backend from the main checkout (`clasp push`, `clasp deploy -i <existing id>`).
- [ ] **Step 6:** Owner, in the Sheet menu: `Girdileri yenile`, `Gunluk yedegi kur`, `Yedegi simdi al`.
- [ ] **Step 7: Verify.** Copy and database lists are equal; the job form offers "Enzyma (Genta)" and "Znp (Genta)"; an old job with Enforcer still shows its unit; all copied tabs clean.
- [ ] **Step 8: Restore for real.** The owner downloads today's JSON outside the repo; `yedek-dene.mjs` ends with no difference, and its counts match live `count(*)`. Check that the "Tarım Yedek" folder is not shared, and note how long the first run took (trigger time limit). Delete the download afterwards.
- [ ] **Step 9:** Next morning: a second JSON file exists and the home screen shows a backup younger than a day. Then set step 1a to done in the roadmap.

**Way back:** products: point the same deployment at the previous Apps Script version; the Sheet tab is complete at every moment. Backup: the Sheet "Tarım Yedek" is still rewritten on every run. Neither migration changes existing rows.
