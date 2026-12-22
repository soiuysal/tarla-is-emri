# Supabase speed step 2 (manager reads from the copy) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `makine_listesi`, `bakim_ozet`, `is_secenekleri` and `tarla_isleri` answer the manager from the Supabase read copy in well under 1 s, with the same content as Apps Script, falling back to Apps Script whenever the copy is not current.

**Architecture:** Hybrid. Simple columns are added to existing mirror tabs and assembled in SQL. The maintenance and hour rules stay in Apps Script, which pushes their results as two computed tabs (`Makine_Saatleri`, `Bakim_Durumlari`), as `Saat_Sorulari` already works. Service contacts and the Sheet's `ada`/`parsel` go to two manager-only tables through a separate push function with a positive whitelist. A second switch, `yonetici_okuma_kaynagi`, routes the four reads on the device independently of `okuma_kaynagi`.

**Tech Stack:** Apps Script (V8, `clasp`), Supabase Postgres + PostgREST RPC, vanilla JS, PGlite + `node --test`.

**Spec:** `docs/superpowers/specs/2026-12-21-supabase-hiz-2-design.md` (owner-approved 2026-12-21). Step 1 for reference: `docs/superpowers/plans/2026-12-13-supabase-hiz-1.md`, `docs/features/13-copy.md`, `08-offline-pwa.md` §8.5.

**Execution (owner, 2026-12-21):** subagent-driven (superpowers:subagent-driven-development). A fresh implementer per task, a fresh reviewer after each task, then a whole-branch review before the rollout.

## Global Constraints
- Hard rules 1–7 (root `CLAUDE.md`) hold. Service phones, `kisiler`, the service `not`, `ada` and `parsel` are stored only in the two sensitive tables. They are never in a table, function or answer a driver session can reach.
- `api.ayna_yaz` and `isletme.yasak_anahtar_var` stay as they are. The forbidden keys are not relaxed.
- Answers equal Apps Script's for the manager, key by key. The only differences allowed: `foto` (Apps Script only), `kopya_guncel` (copy only), and `yonetici_okuma_kaynagi` (both sources, so it must match).
- Before starting, merge `origin/main` into this branch. Migrations are numbered and append-only. `origin/main` already has up to `034_yaprak_gubresi.sql`, so use the next two free numbers at that time (today `035`, `036`). If they change, rename the file and test names to match. Applying migrations live is the owner's decision.
- "Today" = Europe/Istanbul: SQL `(now() at time zone 'Europe/Istanbul')::date`, Apps Script `aynaIstanbulGunu_()` / `bugunTurkiye_()`.
- Files ≤400 lines (`test/boyut.test.js`). `web/js/uygulama/yonetici-ana.js` must not grow.
- New write actions: none. The new GET action `makine_fotolari` is manager-only, lives in the `makineler` door table (`makineler/Eylemler.gs`), and is in the snapshot in `apps-script/test/eylem-tablosu.test.js`.
- `SUPABASE_SERVICE_KEY` appears only inside `getProperty(...)`. Nothing logs row contents, phones or tokens.
- Bump `ONBELLEK_ADI` in `web/sw.js` once, in Task 7.
- Docs in the same commit as their code: `13-copy.md` (tabs, sensitive tables, second switch), `12-machinery.md` (photos second call), `08-offline-pwa.md` §8.5 (routing), `01-platform-api.md` §1.5 (`makine_fotolari`, `yonetici_okuma_kaynagi`), `02-data-model.md` (Ayarlar key), `docs/roadmap.md` (status).

## Review Focus
- **Istanbul midnight, nothing written.** Yesterday's `Bakim_Durumlari` must not answer `bakim_ozet` or `makine_listesi` after 00:00 Istanbul. The answer gives `kopya_guncel = false` until the 5-minute check pushes again, and a device cache entry from yesterday is never reused. Tests in Task 2 (day check, including an empty tab) and Task 6 (cache key).
- **A refused sensitive or computed push** (for example `Servisler` rejected, `Bakim_Durumlari` throws). The drivers' `durum` stays `kopya_guncel = true` and they get no Apps Script fallback. Raw tabs pushed in the same run are not marked dirty. The manager's `makine_listesi` falls back. Tests in Task 1 and Task 4.
- **A driver session** calls any of the four RPCs, or selects from `ayna_servisler` / `ayna_tarla_kadastro`. The four RPCs answer `{ok:false, hata:'yetkisiz'}` and the tables return zero rows. A driver device whose stored second switch is somehow `supabase` still gets the normal Apps Script refusal, not another field's data. Tests in Task 2 and Task 6.
- **Photos:** the second call (`makine_fotolari`) fails, is slow, or answers after the manager has left the Makineler screen. Initials stay, no error message appears, and no avatar is drawn into another screen. Test in Task 7.
- **Field detail cadastre prefill**, whichever arrives first: with a finance `tarla_kadastro` row the form shows the finance values. Without one it shows the Sheet's `ada`/`parsel`. Either way it is filled once both reads are done. Test in Task 7.

---

### Task 1: Copy tables, sensitive push, manager freshness (migration 035)

**Files:**
- Create: `finans/supabase/migrations/035_ayna_yonetici.sql`
- Test: `finans/test/035_ayna_yonetici.test.mjs`

**Interfaces:**
- Consumes: 017 (`izin_kapsami`, `uyelikler`, `rol_izinleri`), 018 (`ayna_*` tables, `ayna_durumu`, `nabiz`, `degisiklikler`, `api.ayna_yaz`, `api.ayna_oku`, `api.ayna_kirli`, `api.ayna_nabiz`, `isletme.kopya_guncel`), 019 (`api.degisiklik_no`, `api.golge_fark`, `isletme.golge_farklari`).
- Produces:
  - Mirror tables with the 018 shape `(ciftlik_id, anahtar, veri jsonb, pk)`:
    - `isletme.ayna_makine_saatleri`, key `makine_id`, door `makineler`.
    - `isletme.ayna_bakim_durumlari`, key `tur|makine_id|plan_id`, door `makineler`.
    - Both have RLS select when `izin_kapsami(ciftlik_id, 'makineler', 'okur')` is not null, so the manager can read them and drivers cannot.
  - Sensitive tables, same shape:
    - `isletme.ayna_servisler` (key `servis_id`, door `makineler`): RLS select only when `izin_kapsami(c,'makineler','okur')` is not null **and** `izin_kapsami(c,'hassas.telefon','okur') = 'hepsi'`.
    - `isletme.ayna_tarla_kadastro` (key `tarla_id`, door `tarlalar`): RLS select only when `izin_kapsami(c,'hassas.kadastro','okur') = 'hepsi'`.
    - Neither table has insert, update or delete grants to `authenticated`.
  - `alter table isletme.uyelikler add column sira int`. The `Soforler` push in `api.ayna_yaz` sets it from `veri.sira`.
  - `api.ayna_yaz` accepts `Makine_Saatleri` and `Bakim_Durumlari`. The tab → table → door map is in one place (the builder decides between the `values` list and a lookup table). `api.ayna_oku`, `api.ayna_kirli` and `api.ayna_nabiz` accept the four new tab names wherever they check names.
  - `api.ayna_hassas_yaz(p_ciftlik_kod text, p_sekme text, p_satirlar jsonb, p_okuma_ms bigint default null) returns jsonb`:
    - Same replace, `eski` and `degisti` semantics as `ayna_yaz`, and it updates `ayna_durumu` and the door number.
    - Accepts only `Servisler` with keys exactly ⊆ `{servis_id, ad, tur, telefon, sofor_gorebilir, not, kisiler, sira}`, and `Tarla_Kadastro` with ⊆ `{tarla_id, ada, parsel, sira}`.
    - Anything else gets `{ok:false, hata:'yasak_sutun'}` or `{ok:false, hata:'sekme_gecersiz'}`.
    - security definer, `execute` to `service_role` only.
  - `isletme.kopya_guncel(p_ciftlik uuid)`: ignores the dirty flags of `Makine_Saatleri`, `Bakim_Durumlari`, `Servisler`, `Tarla_Kadastro` (constant array `isletme.yonetici_sekmeleri()`).
  - `isletme.kopya_guncel_yonetici(p_ciftlik uuid) returns boolean`: true when the heartbeat is fresh and no tab is dirty, the new ones included.
  - `isletme.sekmeler_guncel(p_ciftlik uuid, p_sekmeler text[]) returns boolean`: true when the heartbeat is fresh and none of the listed tabs is dirty.
  - `isletme.bakim_bugun(p_ciftlik uuid) returns boolean`: true when the Istanbul date of `ayna_durumu.son_itme` for `Bakim_Durumlari` is Istanbul today. This covers an empty tab too. The rows' `gun` stays as data.
  - `api.degisiklik_no` additionally returns `kopya_guncel_yonetici` (boolean). It returns nothing else new.
  - Golge: the CHECK on `isletme.golge_farklari.eylem` and the check in `api.golge_fark` accept `makine_listesi`, `bakim_ozet`, `is_secenekleri`, `tarla_isleri`.

- [ ] **Step 1: Write the failing test** `035_ayna_yonetici.test.mjs`:
  - `hassas_yaz whitelist`: a `Servisler` row with an extra key `ic_not` → `yasak_sutun`. Tab `Tarlalar` → `sekme_gecersiz`. Valid rows → `{ok:true, degisti:true}`, and the same rows again → `degisti:false`.
  - `ayna_yaz still refuses`: `ayna_yaz` with `Servisler`, or with a row containing `telefon`, `ada` or `parsel` → refused, as in 018.
  - `driver sees no sensitive rows`: as driver A (018 fixture people), `select count(*)` on `ayna_servisler`, `ayna_tarla_kadastro`, `ayna_bakim_durumlari`, `ayna_makine_saatleri` gives 0. As the manager it gives the pushed counts. As `muhasebeci`, `ayna_tarla_kadastro` gives the count and `ayna_servisler` gives 0.
  - `drivers not slowed`: `ayna_kirli('pilot', '{Bakim_Durumlari,Servisler}', null)` → `kopya_guncel` true, `kopya_guncel_yonetici` false, and `degisiklik_no` shows both.
  - `bakim_bugun`: true right after a push. False after `son_itme` is set to yesterday 23:59 Istanbul. Also true after pushing an empty set.
  - `sira on membership`: a `Soforler` push of B, A stores `sira` 0, 1 on their `uyelikler` rows.
  - `golge_fark accepts the four names`, and still refuses `makine_detay`.
  - `service only`: `ayna_hassas_yaz` as `authenticated` and as `anon` → `permission denied`.
- [ ] **Step 2: Run** `cd finans && npm test` → the new file fails (missing objects). Earlier files are unchanged.
- [ ] **Step 3: Implement** `035_ayna_yonetici.sql` (create or replace for the 018/019 functions; full bodies, no edit of applied migrations).
- [ ] **Step 4: Run** `cd finans && npm test` → all pass, including `paylasilan-proje`, `018_ayna`, `019_api_okuma`, `ayna-esitlik`.
- [ ] **Step 5: Commit** `git commit -m "Kopya: yonetici sekmeleri, hassas tablolar, yonetici tazeligi (035)"` (two files).

### Task 2: Read functions (migration 036)

**Files:**
- Create: `finans/supabase/migrations/036_api_yonetici_okuma.sql`
- Test: `finans/test/036_api_yonetici_okuma.test.mjs`

**Interfaces:**
- Consumes: Task 1, plus 019 helpers (`cagiran`, `durum_isleri`, `ayar`, `ayna_sira`, `js_dogru`, `hucre`).
- Produces (all `security invoker`, `execute` to `authenticated`, `search_path = isletme, pg_temp`, caller role `yonetici` only, otherwise `{ok:false, hata:'yetkisiz'}`):
  - `api.makine_listesi(p_ciftlik uuid default null) returns jsonb` → `{ok, makineler, servisler, ekipman_turleri, yaklasanlar, yonetici_okuma_kaynagi, kopya_guncel}`:
    - `makineler`: items `{makine_id, ad, tur, ekipman_turu, marka, model, durum, sayac, son_saat, son_saat_tarihi, tahmini_saat, aktif}` in `sira` order. Hours come from `ayna_makine_saatleri`. A machine without a saat row gets `son_saat: null, son_saat_tarihi: '', tahmini_saat: null`, as `tahminiToplam_` gives.
    - `servisler`: items in `sira` order.
    - `ekipman_turleri`: the constant array `['Pulluk','Diskaro','Kültivatör','Mibzer','İlaçlama makinesi','Gübre serpme','Tırmık','Balya makinesi']`, then each machine's non-empty `ekipman_turu` not yet in the list, in machine order.
    - `yaklasanlar`: in `sira` order, without `gun`.
    - `kopya_guncel` = `sekmeler_guncel(c, '{Makineler,Makine_Saatleri,Bakim_Durumlari,Servisler,Ayarlar}') and bakim_bugun(c)`.
  - `api.bakim_ozet(p_ciftlik uuid default null)` → `{ok, sayi, yonetici_okuma_kaynagi, kopya_guncel}`. `sayi` counts rows with `durum` in (`geldi`, `yaklasiyor`). Freshness is the same as `makine_listesi`, limited to `{Bakim_Durumlari,Ayarlar}`.
  - `isletme.aktif_sofor_adlari(p_ciftlik uuid) returns jsonb`: security definer. It returns a JSON array of the names of active `sofor` memberships, ordered by `uyelikler.sira` then `ad`. It returns `'[]'` unless `izin_kapsami(p_ciftlik,'isler.plan','okur') = 'hepsi'`.
  - `api.is_secenekleri(p_ciftlik uuid default null)` → `{ok, is_turleri, girdiler, soforler, makineler, yonetici_okuma_kaynagi, kopya_guncel}`:
    - `is_turleri`: `{is_turu, girdi_gerekir}`, in `sira` order.
    - `girdiler`: `{ad, kategori, birim, doz_bugday, doz_aycicegi, doz_kanola}` where `aktif` ≠ `'Hayır'`, in `sira` order. The rows are already last-row-wins (`AYNA_SON_KAZANIR`).
    - `makineler`: `{makine_id, ad, tur, durum}` for machines that pass `secilebilirMakine_`'s rule: id present, `aktif` ≠ `'Hayır'`, `durum` ≠ `'Satıldı'`.
    - `kopya_guncel`: tabs `{Is_Turleri,Girdiler,Soforler,Makineler,Ayarlar}`.
  - `api.tarla_isleri(p_tarla_id text, p_ciftlik uuid default null)` → `{ok, isler, kadastro, yonetici_okuma_kaynagi, kopya_guncel}`:
    - An empty or null id → `{ok:false, hata:'tarla_gerekli'}`.
    - `isler` = manager rows of `durum_isleri` for 1900-01-01…2999-12-31, where the row's `tarla_id` = `p_tarla_id`, ordered by `planlanan_tarih collate "C" desc, is_id collate "C" desc`.
    - `kadastro` = `{ada, parsel}` from `ayna_tarla_kadastro`, or `null` when there is no row.
    - `kopya_guncel`: tabs `{Is_Emirleri,Is_Makineleri,Is_Turleri,Girdiler,Makineler,Tarlalar,Tarla_Kadastro,Ayarlar}`.
  - `yonetici_okuma_kaynagi` = `ayar(c,'yonetici_okuma_kaynagi')`, defaulting to `'sheet'`.

- [ ] **Step 1: Write the failing test** `036_api_yonetici_okuma.test.mjs` (fixture pushed as `service_role`):
  - `driver refused`: all four as driver A → `{ok:false, hata:'yetkisiz'}`. `aktif_sofor_adlari` as driver A → `[]`.
  - `makine_listesi shape`: top-level keys exactly as listed. The first machine's keys are exactly as listed, with no `foto`. A custom `ekipman_turu` `'Silaj'` is appended after the 8 suggestions, only once.
  - `bakim_ozet counts`: 2 `geldi`, 1 `yaklasiyor`, 1 `tamam` → `sayi` 3.
  - `day check`: with `son_itme` of `Bakim_Durumlari` set to yesterday → `makine_listesi.kopya_guncel` false and `bakim_ozet.kopya_guncel` false, while `is_secenekleri.kopya_guncel` stays true.
  - `own tabs only`: `ayna_kirli('{Servisler}')` → `makine_listesi` false, `tarla_isleri` true.
  - `soforler order`: pushed order B, A → `['Ali','Hakkı']`. An inactive driver is left out.
  - `tarla_isleri`: an unknown id → `isler: []`, `kadastro: null`. A known id with empty `ada` → `{ada:'', parsel:''}`. An empty id → `tarla_gerekli`. Two jobs on the same date are ordered by `is_id` desc byte-wise (`'IE-9'` before `'IE-10'` under `collate "C"`, same as JS).
  - `no driver path reads sensitive tables`: the bodies of `api.durum`, `api.tarlalar`, `api.degisiklik_no` and every `isletme` function they call (from `pg_proc.prosrc`) do not mention `ayna_servisler` or `ayna_tarla_kadastro`.
  - `switch carried`: Ayarlar `yonetici_okuma_kaynagi = golge` → all four answer `'golge'`, and with no key → `'sheet'`.
- [ ] **Step 2: Run** `cd finans && npm test` → the new file fails.
- [ ] **Step 3: Implement** `036_api_yonetici_okuma.sql`.
- [ ] **Step 4: Run** `cd finans && npm test` → pass.
- [ ] **Step 5: Commit** `git commit -m "api: makine listesi, bakim ozeti, is secenekleri, tarla isleri kopyadan (036)"` (two files).

### Task 3: Apps Script payloads and the shared machine read

**Files:**
- Modify:
  - `apps-script/ayna/AynaTanim.gs`: columns, new tabs, `AYNA_HASSAS_SEKMELER`.
  - `apps-script/ayna/AynaSatirlar.gs`: builders.
  - `apps-script/makineler/EylemMakineOku.gs`: extract row helpers.
  - `apps-script/makineler/IsMakine.gs`: `isHizlari_` and `dekarKayitlari_` go through the memo.
  - `apps-script/veri/Sabitler.gs`: Ayarlar default `yonetici_okuma_kaynagi: 'sheet'`.
- Create: `apps-script/ayna/AynaBellek.gs`
- Test: `apps-script/test/ayna-satirlar.test.js` (extend)

**Interfaces:**
- Produces:
  - `AYNA_SEKMELERI` changes:
    - `Makineler` gains `ekipman_turu`, `marka`, `model`.
    - `Is_Turleri` gains `girdi_gerekir`.
    - `Girdiler` gains `kategori`, `doz_bugday`, `doz_aycicegi`, `doz_kanola`, `aktif`.
    - `Ayarlar` gains `yonetici_okuma_kaynagi`, with `aynaAyarlari_` defaulting it to `'sheet'` like `okuma_kaynagi`.
  - `AYNA_HESAPLI_SEKMELER = ['Saat_Sorulari', 'Makine_Saatleri', 'Bakim_Durumlari']` and `AYNA_HASSAS_SEKMELER = ['Servisler', 'Tarla_Kadastro']`. `aynaTumSekmeler_()` returns `Object.keys(AYNA_SEKMELERI)` + computed + sensitive, in that order.
  - `makineSaatBilgisi_(m, okumalar, tahmin, tz) → {son_saat, son_saat_tarihi, tahmini_saat}` and `yaklasanSatiri_(x, anlatimli) → {anlatim, makine_id, tur, plan_id, ad, durum, kalan_saat, kalan_gun, kalan_dekar, aralik_saat, aralik_ay, aralik_dekar, bitis}` and `servisSatiri_(s) → {servis_id, ad, tur, telefon, sofor_gorebilir, not, kisiler}`. All three go in `EylemMakineOku.gs`, extracted from `eylemMakineListesi_`, which now uses them, so both paths share one implementation.
  - `aynaMakineSaatleri_()`, `aynaBakimDurumlari_()`, `aynaServisler_()`, `aynaTarlaKadastro_()` → `Array<{anahtar, veri}>`, each `veri` carrying `sira`. `Bakim_Durumlari` also carries `gun` = `aynaIstanbulGunu_()`. `Tarla_Kadastro` values are `String(cell)` like `tarlaKadastroBul_`, one row per non-empty `tarla_id`, last row wins (`aynaSonSatirKalir_`). `aynaSatirlari_(sekme)` dispatches to these for the new names.
  - `aynaBellekAc_()`, `aynaBellekKapat_()`, `aynaBellek_(ad, uret)`. While the memo is open, `aynaBellek_` returns the cached `uret()` result per `ad`. While it is closed, it just calls `uret()`. `makineSatirlari_`, `dekarKayitlari_`, `isHizlari_` and the `Ayarlar` read inside `saatSorulari_` / `bakimDurumlariOku_` go through it. Outside an open memo, behaviour is unchanged.

- [ ] **Step 1: Write the failing tests** in `ayna-satirlar.test.js`:
  - `new tabs keys whitelist`: the `veri` keys of every computed tab ⊆ its spec list + `sira` (+ `gun` for `Bakim_Durumlari`). The `Servisler` / `Tarla_Kadastro` keys are exactly the `ayna_hassas_yaz` whitelist. No raw tab carries `foto`, `ic_not`, `telefon`, `ada`, `parsel`.
  - `Makine_Saatleri matches the list`: for every machine in the fixture, `veri` equals the hour fields of `eylemMakineListesi_().makineler`.
  - `Bakim_Durumlari matches yaklasanlar`: the rows without `sira`/`gun`, in order, deep-equal `eylemMakineListesi_().yaklasanlar`.
  - `memo shares reads`: with the memo open, building `Saat_Sorulari`, `Makine_Saatleri` and `Bakim_Durumlari` calls `getDataRange` / `getRange` on `Saat_Okumalari` at most once (count through a `sahte-sheet.js` spy). After `aynaBellekKapat_()`, a new read happens.
  - `Tarla_Kadastro`: a field without `ada` gives `{ada:'', parsel:''}`, and a numeric `parsel` 12 gives `'12'`.
- [ ] **Step 2: Run** `node --test "apps-script/test/*.test.js"` → the new cases fail.
- [ ] **Step 3: Implement** the files above. Add `AynaBellek.gs` to the load order if `yukleme-sirasi.test.js` requires it.
- [ ] **Step 4: Run** all backend tests → pass (including `duman`, `bakim-durumu`, `makine`, `is-makine`).
- [ ] **Step 5: Commit** with `docs/features/13-copy.md` (tab list, sensitive tables, never-copied list) and `02-data-model.md` (Ayarlar `yonetici_okuma_kaynagi`).

### Task 4: Push paths, hand edits, 5-minute check

**Files:**
- Modify: `apps-script/ayna/AynaItme.gs`, `apps-script/ayna/AynaKontrol.gs`
- Test: `apps-script/test/ayna-itme.test.js`, `apps-script/test/ayna-eylem-kapsami.test.js`

**Interfaces:**
- Consumes: Task 3 (tab names, builders, memo).
- Produces:
  - `aynaGonder_`: calls `ayna_hassas_yaz` for tabs in `AYNA_HASSAS_SEKMELER`, and `ayna_yaz` for every other tab. A successful push of a tab in `AYNA_GUNLUK_SEKMELER = {Saat_Sorulari: 'ayna_saat_gun', Bakim_Durumlari: 'ayna_bakim_gun'}` stores the Istanbul day under that property.
  - `aynaIt_(sekmeler)`: opens and closes the memo (`try/finally`). It sorts the tabs it is given as raw, then computed, then sensitive, before pushing.
  - `AYNA_EYLEM_SEKMELERI`:
    - New constant `AYNA_IS_HESAPLI_SEKMELERI` = `AYNA_IS_SEKMELERI` + `Makine_Saatleri`, `Bakim_Durumlari`, used by `tamamla`, `geri_al`, `is_makine`, `is_isaretle`, `is_guncelle`, `is_iptal`. `basla`, `yarim`, `not_ekle`, `is_olustur` keep `AYNA_IS_SEKMELERI`: hours and dekar credit count only completed jobs (`dekarKayitlari_`).
    - `AYNA_MAKINE_SEKMELERI` gains both computed tabs.
    - `servis_kaydet` also pushes `Servisler`.
    - `tarla_ekle`, `tarla_guncelle`, `tarla_duzenle` also push `Tarla_Kadastro`. `mahsul_yenile` does not (it never writes `ada`/`parsel`).
  - `AYNA_DUZENLEME_SEKMELERI`, extended, and `aynaDuzenlendi`, which now looks the edited tab up in this map first (a non-mirrored tab with a map entry is pushed too):
    - `Saat_Okumalari`, `Bakim_Planlari`, `Bakim_Kayitlari`, `Bakim_Anlatimlari`, `Is_Hizlari` push `Saat_Sorulari`, `Makine_Saatleri`, `Bakim_Durumlari`.
    - `Servisler` pushes `Servisler`.
    - `Tarlalar` adds `Tarla_Kadastro`.
    - `Makineler` adds the two computed tabs.
    - `Is_Emirleri` and `Is_Makineleri` add the two computed tabs.
    - `Ayarlar` adds `Bakim_Durumlari` and `Saat_Sorulari`.
  - `aynaKontrol`: opens the memo for the whole run. It force-pushes each `AYNA_GUNLUK_SEKMELER` tab whose stored day ≠ today, as `Saat_Sorulari` works today.

- [ ] **Step 1: Write the failing tests**:
  - `ayna-itme`: a `tamamla` push order ends with `Makine_Saatleri`, `Bakim_Durumlari`. `servis_kaydet` calls `ayna_hassas_yaz` with `p_sekme: 'Servisler'` and never calls `ayna_yaz` with it.
  - `ayna-itme`: a failing `Bakim_Durumlari` push marks only `Bakim_Durumlari` dirty (raw tabs already pushed stay clean).
  - `ayna-itme`: `aynaKontrol` on a new Istanbul day pushes `Bakim_Durumlari` even with an unchanged hash. On the same day with no change, it does not.
  - `ayna-itme`: editing `Bakim_Kayitlari` (not mirrored) pushes the three computed tabs, while editing an unknown tab pushes nothing.
  - `ayna-eylem-kapsami`: every action that can change hours, dekar or maintenance state (`tamamla`, `geri_al`, `is_makine`, `is_isaretle`, `is_guncelle`, `is_iptal`, `saat_*`, `makine_kaydet`, `bakim_*`) lists both computed tabs. `servis_kaydet` lists `Servisler`. The three `tarla_*` edit actions list `Tarla_Kadastro`.
- [ ] **Step 2: Run** backend tests → the new cases fail.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** backend tests → pass.
- [ ] **Step 5: Commit** with `13-copy.md` (push map, hand edits, day check).

### Task 5: Apps Script answers (dedupe, switch, photos action)

**Files:**
- Modify:
  - `apps-script/isler/EylemIsOlustur.gs` (`isSecenekleri_`, `eylemIsSecenekleri_`)
  - `apps-script/isler/EylemTarlaIsleri.gs`
  - `apps-script/makineler/EylemMakineOku.gs` (`eylemMakineListesi_`, new `eylemMakineFotolari_`)
  - `apps-script/makineler/BakimDurumu.gs` (`eylemBakimOzet_`)
  - `apps-script/makineler/Eylemler.gs` (one entry)
  - `apps-script/test/eylem-tablosu.test.js` (snapshot)
  - `apps-script/test/duman.test.js` (`IZINLI` for the four answers + the new action)
- Test: `apps-script/test/makine.test.js`, `apps-script/test/tarla-isleri.test.js`, and a new `apps-script/test/is-secenekleri.test.js`

**Interfaces:**
- Produces:
  - `isSecenekleri_(itBaslik, itSatirlar, gBaslik, gSatirlar)`: keeps only the last row per `is_turu` / `girdi_adi` (empty names dropped as today), **then** applies the `aktif` filter to `girdiler`. `isOlusturDogrula_` therefore validates against the last row.
  - The four answers add `yonetici_okuma_kaynagi: ayarlar.yonetici_okuma_kaynagi || 'sheet'`.
  - GET `makine_fotolari` (roles `Y`) → `{ok, fotolar: {<makine_id>: <foto>}}` for machines with a non-empty `foto` only.

- [ ] **Step 1: Write the failing tests**:
  - `is-secenekleri`: `Gübre` twice (first `aktif = Evet`, last `aktif = Hayır`) → not in `girdiler`. `Çapa` twice with `girdi_gerekir` `Hayır` then `Evet` → one entry with `Evet`. `isOlusturDogrula_` with an input whose last row is inactive → `girdi_gecersiz` (`girdi_gerekir` is form-only, the server never enforced it).
  - `makine`: `makine_fotolari` returns only machines with a photo. A driver call → `yetkisiz`.
  - `duman`: the four answers include `yonetici_okuma_kaynagi`, and the snapshot includes `makine_fotolari`.
- [ ] **Step 2: Run** backend tests → fail.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** backend tests → pass.
- [ ] **Step 5: Commit** with `01-platform-api.md` §1.5 (`makine_fotolari`, `yonetici_okuma_kaynagi`) and `04-work-orders.md` (last-row rule for job types/inputs in the job form).

### Task 6: Parity test and device routing

**Files:**
- Create: `finans/test/ayna-yonetici-esitlik.test.mjs` (split the fixture into `finans/test/ortak/ayna-yonetici-veri.mjs` if the file would pass 400 lines)
- Modify:
  - `web/js/platform/veritabani.js`: `RPC_ADLARI`, second switch
  - `web/js/platform/api.js`: routing
  - `finans/test/gizlilik.test.mjs`: allowed RPC list +4
- Test: `test/api-yonlendirme.test.js`, `test/veritabani.test.js`

**Interfaces:**
- Consumes: Tasks 1–5.
- Produces:
  - `Veritabani.kaynak(tur?: 'yonetici') → 'sheet'|'golge'|'supabase'` and `Veritabani.kaynakKaydet(deger, tur?)`. With `tur = 'yonetici'` they use the localStorage key `tarla_yonetici_okuma_kaynagi`. Without `tur`, they behave exactly as today.
  - `api.js`:
    - `OKUMA_KAPILARI` gains the four entries from the spec.
    - `YONETICI_OKUMALARI = ['makine_listesi','bakim_ozet','is_secenekleri','tarla_isleri']`.
    - `get` picks the switch by action.
    - `vtGet` checks `d.kopya_guncel_yonetici` for these four, on the cache path too, and `d.kopya_guncel` for the others.
    - `rpcParametreleri` maps `tarla_id` → `p_tarla_id`.
    - `kaynakIsle` stores `yonetici_okuma_kaynagi` from any of the four answers.
    - `golgeKarsilastir` passes `['foto']` as ignored keys for `makine_listesi`. If `farkYollari` ignores only top-level keys, make it ignore a listed key at any depth.

- [ ] **Step 1: Write the failing tests**:
  - Parity, `ayna-yonetici-esitlik.test.mjs`:
    - The setup follows `ayna-esitlik.test.mjs`: `ortamKur`, real time-zone `bicimle`, and pushes through `aynaSatirlari_` → `ayna_yaz` / `ayna_hassas_yaz`.
    - The fixture is the spec's "How parity is proven" list.
    - Asserts, for the manager: `eylemMakineListesi_()` with `foto` removed deep-equals `api.makine_listesi` minus `kopya_guncel`. `eylemBakimOzet_()` = `api.bakim_ozet` minus `kopya_guncel`. `eylemIsSecenekleri_()` = `api.is_secenekleri` minus `kopya_guncel`.
    - Asserts `eylemTarlaIsleri_({tarla_id})` = `api.tarla_isleri` for three fields (one renamed, one without `ada`), an unknown id and an empty id.
    - Also `ekipman turleri same constant`: SQL's first 8 = `EKIPMAN_TURU_ONERILERI`.
  - `api-yonlendirme`:
    - `yonetici switch independent`: `okuma_kaynagi = supabase` with `yonetici = sheet` → `makine_listesi` goes to Apps Script, and `durum` goes to the copy.
    - `kopya_guncel_yonetici false → fallback` with a warm cache entry present.
    - `tarla_id param mapped`.
    - `cache key has Istanbul day` for `bakim_ozet` across midnight.
    - `driver-side refusal falls back without toast`.
  - `gizlilik`: the allowed list is exactly the 8 names.
- [ ] **Step 2: Run** `cd finans && npm test` and `node --test "test/*.test.js"` → the new cases fail.
- [ ] **Step 3: Implement** the device changes. Fix any parity difference at its source (Apps Script helper or SQL), never by ignoring a key.
- [ ] **Step 4: Run** all three test commands (root CLAUDE.md) → pass.
- [ ] **Step 5: Commit** with `08-offline-pwa.md` §8.5 (second switch, freshness flag).

### Task 7: Screens (photos, field detail) and cache name

**Files:**
- Modify:
  - `web/js/makineler/yonetici-makineler.js` (after `makine_listesi` is drawn)
  - `web/js/makineler/yonetici-makine-liste.js` (avatar fill helper)
  - `web/js/tarlalar/tarla-detay.js` (no wait)
  - `web/js/tarlalar/tarla-detay-urun.js` (prefill when both are known)
  - `web/sw.js` (`ONBELLEK_ADI` +1)
- Test: `test/yonetici-makineler.test.js`, plus a new `test/tarla-detay-kadastro.test.js` (use `test/arayuz-yukle.js` / `vt-ortam.js` helpers)

**Interfaces:**
- Produces:
  - `B.fotolariDoldur(fotolar: {makine_id: foto})`: puts a photo into each avatar still showing the initial, and only while the Makineler list that asked is still on screen (`B.gorunum` unchanged). It is called after `makine_listesi` when no machine in the answer has a `foto` key. The `makine_fotolari` call is made once per list open and its errors are swallowed.
  - Field detail: `detayYukle()` starts together with `TarlaVeri.isler(id)`. The cadastre form prefill runs once both have settled (`Promise.allSettled`-style). If the job list failed, the finance row alone decides.

- [ ] **Step 1: Write the failing tests**:
  - `yonetici-makineler`: an answer without `foto` triggers one `makine_fotolari` call and the avatars get images. An answer with `foto` triggers none. When the call rejects, the initials stay and no message appears. When the call answers after leaving the screen, nothing is drawn.
  - `tarla-detay-kadastro`: `detayYukle` starts before the job list resolves. A finance row wins over the Sheet's `ada`. Without a finance row the Sheet's value is shown. When the job list rejects, the form is still prefilled from finance.
- [ ] **Step 2: Run** `node --test "test/*.test.js"` → fail.
- [ ] **Step 3: Implement.** Bump `ONBELLEK_ADI`.
- [ ] **Step 4: Run** all tests. Check in the browser (`web-yerel`, manager `?y=`) that the Makineler list and the field detail work with `yonetici_okuma_kaynagi = sheet`. The copy path is checked live in Task 8.
- [ ] **Step 5: Commit** with `12-machinery.md` (photos second call), `03-fields.md` (panels load at once), `docs/roadmap.md` (speed step 2: built, rollout pending).

### Task 8: Rollout with the owner (no code; plain Turkish, one step at a time)
Each live step needs Iso's yes. Do them in this order.
- [ ] **0. Baseline.** Record today's total trigger time (Apps Script → Executions, all triggers) and the current `get_advisors` findings (security + performance). Do not merge or push `main` yet.
- [ ] **1. Database.** Run `select ascii(E'\v')`: it must give 11 (036 trims with `\v`; any other value: stop, do not apply). Then apply migrations 035 and 036 at a quiet moment with a short `lock_timeout`. Check: no new advisor findings, drivers still fast, and the heartbeat still moving after 10 minutes on the old backend. The migrations are additive, so no rollback is needed; never remove them while the new backend is live.
- [ ] **2. Merge and frontend.** Merge to `main` and push (after comparing with any other session that shares the deployment). This also publishes the frontend; the switch stays `sheet`. Check the Makineler list with photos and the field detail in the real app. Rollback: revert `web/` with a **new** cache name (`ONBELLEK_ADI`), never an old one.
- [ ] **3. Backend.** `clasp push`, then `clasp deploy -i <existing id>` from the updated main checkout, then the menu "Kopyayı baştan kur" once (needed: the `Soforler` hash is unchanged, so `sira` would stay empty). Check: all 14 tabs pushed and clean in `isletme.ayna_durumu`, `uyelikler.sira` filled, drivers fast. Rollback: `yonetici_okuma_kaynagi` = `sheet`, push and deploy the old code, then "Kopyayı baştan kur" (the old code does not recognise the timestamp dirty marks).
- [ ] **4. Quota gate, a day later.** The SUM of `aynaKontrol`, `aynaDuzenlendi` and all other triggers against 90 min/day, compared with step 0. If it gets close, the computed tabs move to every 15 minutes in `aynaKontrol` (writes and edits still push them at once): a separate small change with its own test.
- [ ] **5. Shadow period.** Iso adds the row `yonetici_okuma_kaynagi` = `golge` to Ayarlar. After a few days of normal use: zero `golge_farklari` rows (or each explained and fixed) AND `?olc=1` shows the four reads as `[golge]` without `hata`. Neither shows a stale copy: that comparison is skipped silently (`kopya_guncel` false, no `hata`). So also check now and then that no tab is `kirli` in `isletme.ayna_durumu`.
- [ ] **6. Fast mode.** `yonetici_okuma_kaynagi` = `supabase`. With `?olc=1` all four `[vt]` are under 1 s without `yedek`. A fallback of about 5 minutes after Istanbul midnight is expected. Rollback: `sheet`. Update `docs/roadmap.md`.

Why the order matters: with the old schema the heartbeat refuses the new tab names, so after 10 minutes every driver falls back to Apps Script. `clasp push` alone can cause this, because triggers run the pushed code, not the deployed version.

## Next (not in this plan)
- The live fallback drill from step 1.
- Roles R1–R4 and writes.
- `makine_detay` and driver machine reads, if they are measured as slow.
