# One Crop Record With Sowing Dates: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: use superpowers:executing-plans (or subagent-driven-development) task by task. Steps use checkboxes.

**Goal:** `tarla_mahsul_gecmisi` with a sowing date is the only crop record; the map, default doses and finance follow it.

**Architecture:** A Postgres trigger keeps `tarlalar.mahsul` (finance) current. Apps Script copies it to the Sheet (`mahsul_yenile`, plus a nightly trigger). The file import writes the database first, atomically, then the Sheet.

**Tech Stack:** Supabase Postgres, PGlite tests, Google Apps Script (clasp), vanilla JS PWA.

**Spec:** `docs/superpowers/specs/2026-12-11-mahsul-kaydi-design.md`

## Global Constraints
- Current crop = latest `ekim_tarihi` that is today or earlier (Europe/Istanbul); ties: higher `yil`, then higher `sira`.
- An entry without a date is a plan and changes nothing.
- Current season: date required, pre-filled with today. Later seasons: optional.
- Season: from 1 September it is the next year (`sezon = year + (month >= 9 ? 1 : 0)`); season start is `(sezon-1)-09-01`.
- Never write to "2027 Mahsul Planı". Drivers get only the crop name. Repo is public: no field names, keys or IDs in code or tests.
- Every server write goes through `yaziEylemi_`; responses are `{ok, hata?}`. UI text Turkish, identifiers ASCII.
- Bump `ONBELLEK_ADI` in `web/sw.js`. Nothing is pushed, deployed or migrated before Task 5.

## Review Focus
- Future sowing date: nothing changes until that day (Task 1).
- Database unreachable during import: Sheet and database stay as they were (Task 3).
- Field with no record at all keeps its Sheet crop after a sync (Task 2).
- Deleting a field's only entry empties the crop in the database and the Sheet (Tasks 1, 2).
- Manager not logged in to the database saves a crop: existing "giriş gerekli" message, no sync call (Task 4).

---

### Task 0: Clean start
- [ ] In the worktree discard the unshipped `mahsul_elle` fix: `git checkout -- apps-script docs/features web`; keep the two new docs.
- [ ] `git switch -c mahsul-kaydi` from latest `origin/main`; commit spec and plan.
- [ ] Database test setup (owner's OK needed, downloads `@electric-sql/pglite` from npm): copy `finans/` without `node_modules` into the scratchpad and `npm install` there. Do not read or link the repo's `finans/node_modules`. Run the existing `001`–`013` tests; expected: all pass.

### Task 1: Database
**Files:** Create `finans/supabase/migrations/014_ekim_tarihi.sql`, `finans/test/014_ekim_tarihi.test.mjs`.

**Produces:**
- column `tarla_mahsul_gecmisi.ekim_tarihi date null`
- `guncel_mahsul_yenile(p_tarla bigint default null, p_bugun date default null) returns void`
- `mahsul_ice_aktar(p_sezon int, p_satirlar jsonb) returns int`; rows `{tarla_id text, ad text, alan_da numeric, mahsul text}`; creates missing `tarlalar` rows, replaces that season's entries with `(p_sezon, 1, mahsul, season start)`, returns rows processed
- trigger on insert/update/delete of `tarla_mahsul_gecmisi` calling the refresh for that field

- [ ] Write tests (helpers as in `013_ikinci_urun.test.mjs`), each asserting `tarlalar.mahsul`:
  - `tarihli kayit mahsulu degistirir`: insert (2027,1,'Arpa', yesterday) → `Arpa`
  - `ileri tarih degistirmez, gunu gelince degistirir`: add (2027,2,'Ayçiçeği','2099-05-01') → still `Arpa`; `guncel_mahsul_yenile(id,'2099-05-01')` → `Ayçiçeği`
  - `tarihsiz kayit plan sayilir`: (2028,1,'Kanola',null) → unchanged
  - `ayni tarihte yuksek sira kazanir`
  - `silinince onceki tarihliye doner, hic kalmazsa bos`
  - `kaydi olmayan tarlaya dokunulmaz`: field with `mahsul='Buğday'`, refresh all → `Buğday`
  - `ice aktarma sezonu dosyadakiyle degistirir, sonraki sezona dokunmaz`: entries 2027/1, 2027/2, 2028/1 → import 2027 `Kanola` → 2027 has one row (`Kanola`, `2026-09-01`), 2028 row intact
- [ ] Run `node --test test/014_ekim_tarihi.test.mjs` in the scratch copy; expected FAIL (column missing).
- [ ] Write the migration. Backfill at the end: undated current-season entries get `olusturma_zamani` date (Istanbul); every field with `mahsul` and no current-season entry gets `(season,1,mahsul,season start)`.
- [ ] Add a test that applies the backfill rules to a pre-seeded field if the helper allows migrating in two stages; otherwise verify with the counts in Task 5.
- [ ] Run all database tests; expected PASS. Commit `Finans: ekim tarihi ve guncel mahsul`.

### Task 2: Server sync
**Files:** Create `apps-script/MahsulYenile.gs`, `apps-script/test/mahsul-yenile.test.js`. Modify `Api.gs`, `EylemYazma.gs`, `Menu.gs`, `EylemTarlaGuncelle.gs`.

**Consumes:** Task 1 functions; `yedekOzellik_`, `yedekBasliklari_` (`YedekFinans.gs`).

**Produces:**
- pure `mahsulSheetFarklari_(baslik, veri, dbSatirlari, zorunluKodlar) -> [{satir: number, mahsul: string}]`; `dbSatirlari = [{tarla_id, mahsul, tarla_mahsul_gecmisi: [..]}]`; `satir` is the 0-based index in `veri`
- `mahsulSheetiYenile_(zorunluKodlar) -> number` (rpc refresh, read `tarlalar?select=tarla_id,mahsul,tarla_mahsul_gecmisi(id)`, write only the `mahsul` cells that differ)
- action `mahsul_yenile` (`yonetici`, POST), params `{tarla_ids: string[]}`, returns `{ok:true, guncellenen}` or `{ok:false, hata:'veritabani_yok'}`
- `gunlukMahsulYenile()` (takes the script lock) and `gunlukMahsulKur()` (daily, 00:30 Europe/Istanbul, replaces its own trigger); no trailing underscore, so the menu and trigger can call them

- [ ] Tests:
  - differing crop on a field with entries → one change
  - field without entries and not forced → `[]` even if crops differ
  - forced code with `mahsul:null` and no entries → change to `''`
  - equal values → `[]`; unknown code in the database → ignored
  - `EYLEM_ROLLERI.mahsul_yenile` is `['yonetici']`
- [ ] Run `node --test apps-script/test/mahsul-yenile.test.js`; expected FAIL.
- [ ] Implement. `tarla_guncelle` with a `mahsul` (fields drawn in the app) also records it through `mahsul_ice_aktar` for today's season; a database failure there does not fail the Sheet write.
- [ ] Menu item "Gunluk mahsul guncellemeyi kur". Run all backend tests; expected PASS. Commit.

### Task 3: Import follows the file
**Files:** Modify `IceAktarTarlalar.gs`, `TarlaKaynak.gs`; test `apps-script/test/ice-aktar.test.js`.

**Produces:** `MAHSUL_PLANI_SEZONU = 2027`; pure `mahsulDegisenler_(baslik, mevcutVeri, yeniSatirlar) -> [{ad, eski, yeni}]` (matched by `tarla_id`, only rows with a new crop); pure `mahsulAktarimSatirlari_(baslik, satirlar) -> [{tarla_id, ad, alan_da, mahsul}]` (rows with a crop; app-drawn rows excluded).

- [ ] Tests: changed crop listed; unchanged and new-empty not listed; payload excludes `kaynak = uygulama` and empty crops.
- [ ] Run; expected FAIL. Implement.
- [ ] In `tarlalariIceAktar`, before any Sheet write: if there are changes, `ui.alert` YES/NO listing them and saying this season's other crop entries are removed; NO returns. Then `mahsul_ice_aktar`; if it throws, stop. Then write the Sheet as today and call `mahsulSheetiYenile_([])`.
- [ ] Run all backend tests; expected PASS. Commit.

### Task 4: App
**Files:** Modify `web/js/arayuz.js`, `tarla-detay.js`, `tarla-veri.js`, `yonetici-secim.js`, `app.js`, `web/sw.js`; docs `02`, `03`, `06`. Test `test/mahsul.test.js`.

**Produces:** `Arayuz.sezonYili(gun: 'yyyy-MM-dd') -> number`; `Arayuz.ekimTarihiKontrol(yil, tarih: string, bugun) -> {ok:true, tarih: string|null} | {ok:false, hata: 'Ekim tarihi gir.'}`; `TarlaVeri.mahsulYenile(tarlaIds) -> Promise` (rejects when `ok` is false); `TarlaVeri.planKaydet(tarlalar, yil, sira, mahsul, ekimTarihi)`.

- [ ] Tests: `sezonYili('2026-08-31') === 2026`, `('2026-09-01') === 2027`; current season with empty date → not ok; later season with empty date → `{ok:true, tarih:null}`.
- [ ] Run; expected FAIL. Implement the helpers.
- [ ] Field detail: "Ekim tarihi" date input (current season pre-filled with today in Istanbul), shown on the year cards; `ekim_tarihi` in the select. After save **and** delete succeed, call `mahsulYenile([tarla_id])`, then refresh the map; on failure toast `Kaydedildi, harita henüz güncellenemedi. Gece kendiliğinden güncellenir.` Remove the `mahsulDegisti` call to `tarla_guncelle`.
- [ ] Select mode "Ürün planla": same date input; allow the current season's 1st crop and drop the "Mahsul Planı'ndan gelir" note; call `mahsulYenile` once with all selected codes.
- [ ] A failed database save (not logged in) must not call `mahsulYenile`: the call sits in the success chain only.
- [ ] Check both forms in the browser with the temporary mock; bump `sw.js`; update docs; run all tests. Commit.

### Task 5: Release (each step needs the owner's OK; not while a driver is in the field)
- [ ] Owner checks Apps Script → Project Settings → Script Properties has `SUPABASE_URL` and `SUPABASE_SERVICE_KEY` (names only; never paste values in chat).
- [ ] Read-only comparison: Sheet `mahsul` vs database `tarlalar.mahsul` for every field; settle differences before the backfill.
- [ ] Apply `014` to Supabase; check: every field with a crop has a dated current-season entry.
- [ ] Merge latest `origin/main`, compare live Apps Script code (`clasp pull` into a temp folder), push `main`, `clasp push`, `clasp deploy -i <existing id>`.
- [ ] Owner runs the menu item once and approves the permission screen.
- [ ] Acceptance: change one field's crop (map, dose, finance follow); enter a future date (nothing changes today).
