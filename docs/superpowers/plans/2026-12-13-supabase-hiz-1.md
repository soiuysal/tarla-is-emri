# Supabase speed step 1 (copy + fast reads) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Driver and manager main screens read `durum` and `tarlalar` from a Supabase copy in well under 1 s, while the Sheet stays the record and every write still goes through Apps Script.

**Architecture:** Apps Script pushes whole mirrored tabs (whitelisted columns only) into schema `isletme` after every write, on hand edits and every 5 minutes. `api` schema functions (`security invoker`, RLS on `isletme`) rebuild the exact `durum`/`tarlalar` answers. Devices get a Supabase session through an Apps Script bridge (same login screen), `Api.get` routes the two reads by a per-farm switch `okuma_kaynagi` (`sheet` → `golge` → `supabase`) and falls back to Apps Script whenever the copy is not current.

**Tech Stack:** Apps Script (V8, `clasp`), Supabase Postgres + PostgREST RPC + Auth admin API, vanilla JS (plain `fetch`, no `supabase-js` in the driver bundle), PGlite + `node --test`.

**Spec:** `docs/superpowers/specs/2026-12-13-supabase-hibrit-ve-roller-design.md` (phases H1, H2 and change numbers; the A phase is reduced here to an Apps Script session bridge). Owner decision 2026-12-13: speed first, roles (R1–R4) in the next plan.

## Global Constraints
- Hard rules 1–7 (root `CLAUDE.md`) hold; rule 2 wording changes in Task 8 to "the Sheet is the record; Supabase `isletme` holds a read copy".
- Response whitelist `docs/features/01-platform-api.md` §1.5: `api.durum` and `api.tarlalar` return the same keys and values as `eylemDurum_` / `eylemTarlalar_` for the same role; only additions: `okuma_kaynagi` (both sources), `kopya_guncel` (Supabase only).
- Never copied to Supabase: `ic_not`, `telefon`, `token`, `kod`, `link`, `foto`, `not` (Soforler), `yonetici_eposta`, any Kayitlar row, codes, tokens.
- Schema `isletme` is not in PostgREST "Exposed schemas"; only `api` is added there. Finance stays in `public`, untouched.
- One Supabase project (the finance one). Migrations continue the sequence in `finans/supabase/migrations/` (017, 018, 019); applying them live is the owner's decision.
- `SUPABASE_SERVICE_KEY` appears in `.gs` only inside `getProperty(...)`; tokens, passwords and session values are never logged or put in error text.
- "Today" = Europe/Istanbul: SQL `(now() at time zone 'Europe/Istanbul')`.
- Files ≤400 lines (`test/boyut.test.js`); `web/js/uygulama/yonetici-ana.js` is at 400 and must not grow (routing lives in `platform/api.js`).
- Bump `ONBELLEK_ADI` in `web/sw.js` when `veritabani.js` is added.
- Every write keeps `yaziEylemi_` (lock, dedupe); the copy push runs after the lock is released and never changes the write's response.
- Backend deploy: `clasp push` + `clasp deploy -i <existing id>` from the main checkout, with the owner, one step at a time.

## Review Focus
- A hand-typed non-date text in `planlanan_tarih` or `tamamlanma_zamani` (e.g. "yarın"): both sources must show or hide the job identically (dates are copied as the same formatted text Apps Script compares). Test in Task 4.
- Supabase unreachable, session expired, or copy not current: the screen still fills from Apps Script, never blank, never an error toast. Test in Task 7.
- A driver set to `aktif = Hayır`: after the next push the bridge refuses and `api.durum` returns no rows for that person, even with a still-valid access token. Test in Tasks 3 and 6.
- Istanbul midnight with no data change: a cached `durum` from yesterday is not reused (cache key holds the Istanbul date, max age 300 s). Test in Task 7.
- The 5-minute checker stops (quota, trigger deleted): `kopya_guncel` turns false within 10 minutes and every device falls back. Test in Tasks 2 and 7.

---

### Task 1: Base schema, farms, people, permission helper

**Files:**
- Create: `finans/supabase/migrations/017_isletme_temel.sql`
- Test: `finans/test/017_isletme_temel.test.mjs`

**Interfaces:**
- Produces: schemas `isletme`, `api`; tables `isletme.ciftlikler(ciftlik_id uuid pk, kod text unique, ad text)` with one row `kod = 'pilot'`; `isletme.kisiler(kisi_id uuid pk, auth_kullanici_id uuid unique null, ad text)`; `isletme.uyelikler(ciftlik_id, kisi_id, rol text check in ('sofor','yonetici','ziraat_muhendisi','muhasebeci'), aktif boolean, pk (ciftlik_id, kisi_id))`; `isletme.rol_izinleri(rol, izin_kapisi, erisim check in ('okur','yazar'), kapsam check in ('hepsi','kendi'), pk (rol, izin_kapisi))` seeded with the spec's pilot table exactly; `isletme.izin_kapsami(p_ciftlik uuid, p_kapi text, p_erisim text) returns text` (security definer, `search_path = isletme, pg_temp`; `yazar` satisfies `okur`; null when no active membership); `isletme.ben(p_ciftlik uuid) returns uuid` (caller's `kisi_id`); `isletme.aktif_ciftlik(p_ciftlik uuid) returns uuid` (the given farm if the caller is an active member, else the single active membership, else raises `ciftlik_sec`).
- Grants: `usage on schema isletme, api to authenticated`; nothing to `anon` except later `api` functions named in Task 3; `alter default privileges` revoke as in `007_rls.sql`.

- [ ] **Step 1: Write the failing test** `017_isletme_temel.test.mjs`
  - `rol_izinleri seed matches the spec table`: row count and three spot rows, e.g. `('sofor','konum','yazar','kendi')`, `('muhasebeci','hassas.sahiplik','okur','hepsi')`, no row `('sofor','hassas.para',…)`.
  - `izin_kapsami`: active `sofor` → `'hepsi'` for (`isler.havuz`,`okur`), null for (`isler.plan`,`okur`), null for (`finans`,`okur`); after `aktif = false` → null for everything; caller with no membership → null; a member of farm A asking about farm B → null.
  - `ben` returns the caller's `kisi_id`, null for anon.
  - `anon cannot read isletme tables`: `select` on each table as anon throws `permission denied`.
- [ ] **Step 2: Run** `cd finans && npm test` → the new file fails (missing schema).
- [ ] **Step 3: Implement** `017_isletme_temel.sql` (RLS enabled on all four tables; `select` policy for `authenticated` only on own `kisiler`/`uyelikler` rows; `rol_izinleri` readable by `authenticated`).
- [ ] **Step 4: Run** `cd finans && npm test` → all pass, finance tests unchanged.
- [ ] **Step 5: Commit** `git add finans/supabase/migrations/017_isletme_temel.sql finans/test/017_isletme_temel.test.mjs && git commit -m "Isletme semasi: ciftlik, kisi, uyelik, rol izinleri"`

### Task 2: Mirror tables, service push functions, change numbers

**Files:**
- Create: `finans/supabase/migrations/018_ayna.sql`
- Test: `finans/test/018_ayna.test.mjs`

**Interfaces:**
- Consumes: Task 1 tables.
- Produces:
  - Mirror tables, each `(ciftlik_id uuid, anahtar text, veri jsonb not null, pk (ciftlik_id, anahtar))`: `isletme.ayna_tarlalar` (key `tarla_id`), `ayna_is_emirleri` (`is_id`), `ayna_is_turleri` (`is_turu`), `ayna_girdiler` (`girdi_adi`), `ayna_konumlar` (`sofor`), `ayna_makineler` (`makine_id`), `ayna_is_makineleri` (`is_id|sofor`), `ayna_saat_sorulari` (`makine_id`), `ayna_ayarlar` (key name). People are not a mirror table: the `Soforler` push writes `kisiler` + `uyelikler` directly.
  - `isletme.ayna_durumu(ciftlik_id, sekme text, son_itme timestamptz, satir_sayisi int, kirli boolean, pk (ciftlik_id, sekme))`, `isletme.nabiz(ciftlik_id pk, son_kontrol timestamptz)`.
  - `isletme.degisiklikler(ciftlik_id, kapi text, no bigint, pk (ciftlik_id, kapi))`; tab → door: Tarlalar→`tarlalar`; Is_Emirleri, Is_Turleri, Girdiler→`isler`; Konumlar→`konum`; Makineler, Is_Makineleri, saat soruları→`makineler`; Ayarlar→`ayarlar`; Soforler→`ekip`. `ayna_yaz` bumps the door's `no` only when the stored rows actually changed.
  - `api.ayna_yaz(p_ciftlik_kod text, p_sekme text, p_satirlar jsonb) returns jsonb`: replaces the whole tab for that farm (upsert by `anahtar`, delete keys not in the set), updates `ayna_durumu` (`kirli = false`), returns `{ok, satir_sayisi, degisti}`. For `p_sekme = 'Soforler'`, each row `{kisi_id, ad, aktif}` upserts `kisiler` and `uyelikler(rol 'sofor', aktif = (aktif = 'Evet'))`; people missing from the set become `aktif = false`, never deleted.
  - `api.ayna_nabiz(p_ciftlik_kod text, p_kirli text[]) returns jsonb`: sets `nabiz.son_kontrol = now()`, marks listed tabs `kirli = true`.
  - `api.ayna_oku(p_ciftlik_kod text, p_sekme text) returns jsonb`: `[{anahtar, veri}]` for the nightly compare.
  - `api.kisi_auth(p_ciftlik_kod text, p_kisi_id uuid, p_auth_id uuid default null, p_ad text default null, p_rol text default null) returns jsonb`: when `p_ad` and `p_rol` are given, first upserts `kisiler` + active `uyelikler` (used only for the manager person); with `p_auth_id` null returns `{ok, auth_kullanici_id}`; otherwise binds it; refuses (`{ok:false, hata:'kisi_pasif'}`) when the membership is inactive or missing.
  - `isletme.kopya_guncel(p_ciftlik uuid) returns boolean`: `nabiz.son_kontrol > now() - interval '10 minutes'` and no `ayna_durumu.kirli`.
  - All four `api.ayna_*`/`api.kisi_auth` functions: security definer, `execute` granted to `service_role` only.

- [ ] **Step 1: Write the failing test** `018_ayna.test.mjs`
  - `ayna_yaz full replace`: push 3 rows, then 2 → table holds 2; `degisti` true; same 2 again → `degisti` false and `degisiklikler.no` unchanged.
  - `ayna_yaz bumps the right door`: Is_Turleri push bumps `isler`, not `tarlalar`.
  - `Soforler push`: a driver missing from the second push gets `uyelikler.aktif = false`, `kisiler` row kept.
  - `service only`: calling `api.ayna_yaz`, `api.ayna_oku`, `api.kisi_auth` as `authenticated` and as `anon` throws `permission denied`.
  - `kopya_guncel`: false with no heartbeat; true after `ayna_nabiz`; false after `ayna_nabiz(…, '{Tarlalar}')`; false when `son_kontrol` is set 11 minutes back.
  - `no forbidden key reaches a mirror`: `ayna_yaz` rejects (`{ok:false, hata:'yasak_sutun'}`) a row containing any of `ic_not, telefon, token, kod, link, foto, not, yonetici_eposta`.
- [ ] **Step 2: Run** `cd finans && npm test` → fails.
- [ ] **Step 3: Implement** `018_ayna.sql`. RLS on every mirror table: `select` to `authenticated` when `isletme.izin_kapsami(ciftlik_id, <door permission>, 'okur')` is not null (`ayna_tarlalar`→`tarlalar`; `ayna_is_emirleri`, `ayna_is_turleri`, `ayna_girdiler`→`isler.havuz`; `ayna_konumlar`→`konum`; `ayna_makineler`, `ayna_is_makineleri`, `ayna_saat_sorulari`→`makineler.sofor` or `makineler`; `ayna_ayarlar`→`tarlalar`, except the row `anahtar = 'sheet_url'`, which needs `yetki`); no insert/update/delete grants to `authenticated`.
- [ ] **Step 4: Run** `cd finans && npm test` → pass.
- [ ] **Step 5: Commit** `git commit -m "Ayna tablolari, servis itme fonksiyonlari, degisiklik numaralari"` (the two files only).

### Task 3: Read functions `api.durum`, `api.tarlalar`, `api.degisiklik_no`, `api.golge_fark`

**Files:**
- Create: `finans/supabase/migrations/019_api_okuma.sql`
- Test: `finans/test/019_api_okuma.test.mjs`

**Interfaces:**
- Consumes: Tasks 1–2.
- Produces (all `security invoker`, `execute` to `authenticated` only, `search_path = isletme, pg_temp`):
  - `api.tarlalar(p_ciftlik uuid default null) returns jsonb` → `{ok, surum, tarlalar}`; rows from `ayna_tarlalar` where `veri->>'aktif' = 'Evet'`, ordered by the pushed `sira`; each item exactly `tarla_id, ad, koy, mahsul, alan_da, merkez{enlem, boylam}, yol_tarifi_url, geometri`; `surum` = first 16 chars of `md5(tarlalar::text)`.
  - `api.durum(p_ciftlik uuid default null, p_tumu boolean default false, p_baslangic text default null, p_bitis text default null) returns jsonb` → same keys as `eylemDurum_` plus `okuma_kaynagi`, `kopya_guncel`. Rules copied from `apps-script/isler/EylemDurum.gs`: manager-only `tumu` and date range; visibility (İptal hidden; Tamamlandı only if `left(tamamlanma_zamani,10)` = Istanbul today; else `planlanan_tarih <= today` as **text** comparison); `kisaltma` from `ayna_is_turleri`; `girdiler[{ad, doz, birim, toplam}]` with `toplam = round(doz × alan_da, 1)` or `''`; `tarla_id` = stored code or looked up by name; manager-only `bitis_tarihi`, `hava`, `sheet_url`; with `tumu`: `grup_id`, `baslama_kaynagi`, `tamamlama_kaynagi` from the pushed `_grup_id`, `_baslama_kaynagi`, `_tamamlama_kaynagi`; machine fields only on jobs with planned or used machines, `makinem` only for the caller's own row (match `sofor` = caller's `kisiler.ad`), manager gets `makine_kullanimi`; top-level `makineler` (driver: selectable machines + `saat_sor` fields from `ayna_saat_sorulari`; manager: all); `konumlar` newer than 2 h; `yenileme_saniye` from `ayna_ayarlar` (default 20); `kullanici_adi` = caller's `kisiler.ad` (manager: `'Yonetici'`, as `tokenDogrula_` gives today).
  - `api.degisiklik_no(p_ciftlik uuid default null) returns jsonb` → `{ok, no: {tarlalar, isler, konum, makineler, ayarlar, ekip}}` (missing doors = 0).
  - `api.golge_fark(p_eylem text, p_yollar text[]) returns jsonb`: inserts `(ciftlik_id, kisi_id, zaman, eylem, yollar)` into `isletme.golge_farklari` (only key paths like `is_emirleri[3].durum`, never values); `p_yollar` capped at 20 entries of ≤80 chars.
  - Role decided only from `uyelikler`; `sofor` and `yonetici` supported; any other role gets `{ok:false, hata:'yetkisiz'}` from `durum` (agronomist/accountant come in plan 2).

- [ ] **Step 1: Write the failing test** `019_api_okuma.test.mjs` (fixture pushed through `api.ayna_yaz` as `service_role`, read through `kullaniciOlarak`):
  - `driver durum keys`: top-level keys and each job's keys equal the `IZINLI` sets from `apps-script/test/duman.test.js` plus `okuma_kaynagi`, `kopya_guncel`; no `bitis_tarihi`, `hava`, `sheet_url`, `makine_kullanimi`.
  - `visibility`: today Yapılacak shown, tomorrow hidden, İptal hidden, Tamamlandı yesterday hidden, Tamamlandı today shown, planlanan_tarih `'yarın'` handled like the Apps Script string compare (`'yarın' <= '2026-…'` is false → hidden).
  - `manager range and tumu`: range shows a multi-day job on its middle day; `tumu` includes blank-date jobs and group/source fields; driver passing `p_tumu` gets the normal view.
  - `makinem only own`: driver A sees own `makinem`, never driver B's.
  - `konum older than 2 h dropped`.
  - `inactive driver sees nothing`: after `aktif = false`, `api.durum` returns `{ok:false, hata:'yetkisiz'}`.
  - `farm separation`: a member of a second farm gets an empty job list.
  - `anon cannot call api.durum`.
  - `golge_fark stores paths only` and rejects 21 paths.
- [ ] **Step 2: Run** → fails.
- [ ] **Step 3: Implement** `019_api_okuma.sql`, splitting `durum` into helpers `isletme.durum_isleri(...)`, `isletme.durum_makineler(...)`, `isletme.durum_konumlar(...)` so no function body is hard to read.
- [ ] **Step 4: Run** → pass.
- [ ] **Step 5: Commit** `git commit -m "api.durum ve api.tarlalar veritabanindan"` (two files).

### Task 4: Apps Script mirror payloads (`ayna` door)

**Files:**
- Create: `apps-script/ayna/AynaTanim.gs`, `apps-script/ayna/AynaSatirlar.gs`
- Modify: `apps-script/veri/Sabitler.gs` (append `kisi_id` to `BASLIKLAR.Soforler`; new tab `SEKME.SENKRON_DURUMU` with `BASLIKLAR.Senkron_Durumu = ['zaman','sekme','sonuc','fark_sayisi','ornek_anahtar']`; Ayarlar default `okuma_kaynagi = sheet`)
- Test: `apps-script/test/ayna-satirlar.test.js` (`gsDosyalari` already reads door folders recursively; no loader change)

**Interfaces:**
- Produces:
  - `AYNA_SEKMELERI` (constant): `{ Tarlalar: {anahtar:'tarla_id', sutunlar:['tarla_id','ad','koy','mahsul','alan_da','merkez_enlem','merkez_boylam','yol_tarifi_url','geometri','aktif']}, Is_Emirleri: {anahtar:'is_id', sutunlar: every column `eylemDurum_` reads}, Is_Turleri, Girdiler: ['girdi_adi','birim'], Konumlar, Makineler: ['makine_id','ad','tur','durum','aktif','sayac'], Is_Makineleri, Ayarlar: keys ['yenileme_saniye','konum_saniye','saat_dilimi','okuma_kaynagi'], Soforler: ['kisi_id','ad','aktif'] }`.
  - `aynaSatirlari_(sekme: string) → Array<{anahtar: string, veri: object}>`: whitelisted columns only; Date cells through `tarihStrYap_` (date columns) / `zamanStr_` (time columns), so the copy holds the same strings Apps Script compares; `geometri` parsed with the same try/catch as `tarlaBeyazListele_`; `su_lt_da` through `suGoster_`; `veri.sira` = row index; Is_Emirleri rows also carry `_grup_id`, `_baslama_kaynagi`, `_tamamlama_kaynagi` (from `isGruplari_`, `isKaynaklari_`) and `_tarla_id` (`isEmriTarlaId_`); Ayarlar also pushes `sheet_url` (manager-only on read).
  - `aynaSaatSorulari_() → Array<{anahtar, veri}>` from `saatSorulari_(secilebilirMakineler_())`.
  - `kisiKimligiGarantile_()`: fills empty `Soforler.kisi_id` with `Utilities.getUuid()` under the script lock; returns the number filled.
- [ ] **Step 1: Write the failing test** `ayna-satirlar.test.js` (fake Sheet from `sahte-sheet.js`):
  - `no forbidden column in any payload`: for every `AYNA_SEKMELERI` tab, payload `veri` keys ∩ `['ic_not','telefon','token','kod','link','foto','not','yonetici_eposta']` is empty; `Ayarlar` payload has no `yonetici_eposta`.
  - `dates as Apps Script strings`: a Date cell → `'2026-12-13'`; a text cell `'yarın'` → `'yarın'`.
  - `geometri parse failure → null`.
  - `kisiKimligiGarantile_ fills blanks once`: second call returns 0, ids unchanged.
- [ ] **Step 2: Run** `node --test "apps-script/test/*.test.js"` → fails.
- [ ] **Step 3: Implement** the two files and `Sabitler.gs` changes.
- [ ] **Step 4: Run** all backend tests → pass (including `yukleme-sirasi.test.js`, `eylem-tablosu.test.js`).
- [ ] **Step 5: Commit** with `docs/features/02-data-model.md` updated (Soforler `kisi_id`, Senkron_Durumu, Ayarlar `okuma_kaynagi`).

### Task 5: Push, triggers, nightly compare

**Files:**
- Create: `apps-script/platform/Supabase.gs`, `apps-script/ayna/AynaItme.gs`, `apps-script/ayna/AynaKontrol.gs`
- Modify: `apps-script/platform/YazmaHatti.gs` (one call at the end of `yaziEylemi_`), `apps-script/veri/Menu.gs` (submenu "Kopya": "Kopyayı kur", "Kopyayı baştan kur")
- Test: `apps-script/test/ayna-itme.test.js`

**Interfaces:**
- Consumes: Task 4 payloads; Task 2 functions.
- Produces:
  - `supabaseServisRpc_(ad: string, govde: object) → object`: POST `SUPABASE_URL/rest/v1/rpc/<ad>` with headers `apikey` and `Authorization: Bearer` from `getProperty('SUPABASE_SERVICE_KEY')`, `Content-Profile: api`, `muteHttpExceptions: true`; returns parsed JSON or `{ok:false, hata:'ag_hatasi'}`; never logs headers or body.
  - `supabaseAuthAdmin_(yol: string, yontem: string, govde: object) → object` for Task 6 (same rules, path under `/auth/v1/`).
  - `CIFTLIK_KODU = 'pilot'`.
  - `AYNA_EYLEM_SEKMELERI`: action → tabs to push (e.g. `basla`/`yarim`/`tamamla`/`geri_al`/`not_ekle`/`is_*` → `['Is_Emirleri','Is_Makineleri']` + saat soruları; `konum` → `['Konumlar']`; `tarla_*` → `['Tarlalar','Is_Emirleri']`; machinery writes → machinery tabs + saat soruları; driver settings / `sofor_*` → `['Soforler']`). Unknown action → no push.
  - `aynaIt_(sekmeler: string[]) → {ok, basarisiz: string[]}`: pushes each tab whole; on failure sets Script Property `ayna_kirli_<sekme> = 1`.
  - `aynaEylemSonrasi_(eylem, sonuc)`: called at the end of `yaziEylemi_` only when `sonuc.ok && !sonuc.tekrar`; wrapped in try/catch; never alters `sonuc`.
  - `aynaDuzenlendi(e)` (installable on-edit): pushes the edited tab if it is in `AYNA_SEKMELERI`.
  - `aynaKontrol()` (time trigger, every 5 min): hashes each tab payload (`Utilities.computeDigest` MD5 of `JSON.stringify`), pushes tabs whose hash differs from Script Property `ayna_ozet_<sekme>` or that are dirty, pushes saat soruları when the Istanbul date changed, then `api.ayna_nabiz` with remaining dirty tabs.
  - `aynaGeceKarsilastir()` (time trigger 03:30 Istanbul): for each tab compares payload vs `api.ayna_oku` by key and deep-equal; appends one `Senkron_Durumu` row per tab; any difference → full re-push of that tab and one e-mail to `yonetici_eposta` (count only, no data); also appends the last 24 h count of `golge_farklari` (via `api.ayna_oku(…, 'golge_farklari')`).
  - `kopyayiKur()` (menu): installs the on-edit, 5-minute and nightly triggers once (no duplicates), runs `kisiKimligiGarantile_`, pushes every tab.
  - `kopyayiBastanKur()` (menu): pushes every tab, clears dirty flags.
- [ ] **Step 1: Write the failing test** `ayna-itme.test.js` with a fake `UrlFetchApp` recording calls:
  - `write pushes the mapped tabs after the lock`: `yaziEylemi_('tamamla', …)` → one `ayna_yaz` call for `Is_Emirleri`; the returned object is deep-equal to the same call with pushing disabled.
  - `push failure marks dirty and never breaks the write`: fake returns HTTP 500 → write still `{ok:true}`, `ayna_kirli_Is_Emirleri = '1'`; next `aynaKontrol()` retries and clears it.
  - `aynaKontrol pushes only changed tabs` and always calls `ayna_nabiz`.
  - `nightly compare writes Senkron_Durumu and re-pushes on difference`; e-mail body contains no cell values.
  - `kopyayiKur twice creates each trigger once`.
  - `service key never in logs`: capture `console.log`/`Logger.log` during all of the above; no captured line contains the fake key.
- [ ] **Step 2: Run** backend tests → fails.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** backend tests + `cd finans && npm test` (key scan) → pass.
- [ ] **Step 5: Commit** with new feature doc `docs/features/13-copy.md` (door `ayna`: purpose, files, push paths, drift detection, repair, Known issues) and its row in the root `CLAUDE.md` index.

### Task 6: Session bridge `oturum_koprusu`

**Files:**
- Create: `apps-script/kullanicilar/OturumKoprusu.gs`
- Modify: `apps-script/kullanicilar/Eylemler.gs` (one entry), `apps-script/test/eylem-tablosu.test.js` snapshot
- Test: `apps-script/test/oturum-koprusu.test.js`

**Interfaces:**
- Consumes: `supabaseServisRpc_`, `supabaseAuthAdmin_` (Task 5), `api.kisi_auth` (Task 2), `kisiKimligiGarantile_` (Task 4).
- Produces: action `oturum_koprusu`: `{ roller: ['sofor','yonetici'], yontem: 'POST', yazar: false, isle: oturumKoprusuIsle_ }` → `{ok:true, erisim, yenileme, bitis_ms, ciftlik_kodu}` or `{ok:false, hata: 'oturum_kurulamadi' | 'kisi_pasif'}`.
  - Person: driver → own `Soforler` row (by token, as `soforSatiriBul_`), its `kisi_id`; manager → Script Property `YONETICI_KISI_ID` (created once with `Utilities.getUuid()`), registered through `api.kisi_auth(…, p_ad 'Yonetici', p_rol 'yonetici')`.
  - Auth user: if `api.kisi_auth` gives none, create one with admin API (`email = <kisi_id>@kisi.fieldmate.invalid`, `email_confirm: true`) and bind it. Each call sets a fresh random 32-char password (`rastgeleToken_(32)`) through the admin API and immediately exchanges it at `/auth/v1/token?grant_type=password`; the password is never stored, returned or logged.
  - The synthetic manager user is never added to `public.yoneticiler` (finance login stays the e-mail link).
- [ ] **Step 1: Write the failing test** `oturum-koprusu.test.js` (fake UrlFetch):
  - `driver gets a session for own person only`: admin calls use the caller's `kisi_id`, never a client-supplied id (params `kisi_id` ignored).
  - `second call reuses the auth user` (no second create).
  - `inactive driver`: `aktif = Hayır` → the existing token check already refuses; a race where `api.kisi_auth` answers `kisi_pasif` → `{ok:false, hata:'kisi_pasif'}`.
  - `response keys exactly` `ok, erisim, yenileme, bitis_ms, ciftlik_kodu`; no password in any recorded log line or in the response.
  - `admin failure` → `{ok:false, hata:'oturum_kurulamadi'}`, no detail.
- [ ] **Step 2: Run** → fails.
- [ ] **Step 3: Implement** `oturumKoprusuIsle_(params, kimlik)` in `OturumKoprusu.gs`.
- [ ] **Step 4: Spike against the live project (owner present, throwaway person):** create, exchange, refresh once, delete the throwaway auth user. Confirms the admin and token endpoints and that the synthetic domain is accepted; if the domain is refused, use `<kisi_id>@fieldmate.local` and note it in `01-platform-api.md`.
- [ ] **Step 5: Run** backend tests → pass. **Commit** with `docs/features/01-platform-api.md` (new §1.9 "Database session bridge": who, what, never logged; §1.5 adds `okuma_kaynagi`).

### Task 7: Frontend database client and read routing

**Files:**
- Create: `web/js/platform/veritabani.js` (global `Veritabani`)
- Modify: `web/js/platform/api.js` (`get` routing only), `web/index.html` (script after `api.js`), `web/sw.js` (list + `ONBELLEK_ADI` v61), `apps-script/isler/EylemDurum.gs` (add `okuma_kaynagi` from the Ayarlar it already reads), `apps-script/test/duman.test.js` (`IZINLI` + `okuma_kaynagi`), `web/js/platform/oturum.js` (clear the database session on logout)
- Test: `test/veritabani.test.js`, `test/api-yonlendirme.test.js`

**Interfaces:**
- Consumes: `oturum_koprusu` (Task 6); `api.durum`, `api.tarlalar`, `api.degisiklik_no`, `api.golge_fark` (Task 3).
- Produces:
  - `Veritabani.URL`, `Veritabani.ANON_ANAHTAR` (same public values as `web/js/finans/ayar.js`, copied).
  - `Veritabani.rpc(ad: 'durum'|'tarlalar'|'degisiklik_no'|'golge_fark', govde: object) → Promise<object>`: POST `/rest/v1/rpc/<ad>` with `Content-Profile: api`, `apikey`, `Authorization: Bearer <erisim>`; refreshes via `/auth/v1/token?grant_type=refresh_token` when `bitis_ms - 60000 < now`; on 401 calls `Api.post('oturum_koprusu')` once and retries once; rejects on anything else.
  - `Veritabani.kaynak() → 'sheet'|'golge'|'supabase'` from localStorage `tarla_okuma_kaynagi` (default `'sheet'`); `Veritabani.kaynakKaydet(deger)`.
  - `Veritabani.oturumSil()`.
  - `Veritabani.farkYollari(a: object, b: object, yoksay: string[]) → string[]` (key paths that differ; ignores `sunucu_zamani`, `surum`, `kopya_guncel`, `konumlar`).
  - `Api.get(action, ekParams)`: for `durum` and `tarlalar` only —
    - `sheet`: unchanged path.
    - `golge`: unchanged path for the answer; then in the background `Veritabani.rpc` with mapped params (`tumu → p_tumu`, `baslangic → p_baslangic`, `bitis → p_bitis`), `farkYollari`, and if not empty `Veritabani.rpc('golge_fark', {p_eylem, p_yollar})`; background errors are swallowed.
    - `supabase`: first `degisiklik_no`; if the relevant door numbers (`durum`: isler, konum, makineler, ayarlar, tarlalar, ekip; `tarlalar`: tarlalar) equal the last call's and the in-memory cache entry (key = action + params + Istanbul date) is younger than 300 s, return it; else `Veritabani.rpc`. If the answer is not `ok`, or `kopya_guncel === false`, or the call fails, fall back to the Apps Script path for this call.
    - Every `durum` answer (either source) carries `okuma_kaynagi` and updates `Veritabani.kaynakKaydet`; `tarlalar` follows the stored value.
    - `?olc=1` labels: `durum[vt]`, `durum[golge]`.
- [ ] **Step 1: Write the failing tests** (fake `fetch`, fake `localStorage`, loaded like other `test/*.test.js`):
  - `routes by kaynak`: `sheet` → only Apps Script URL fetched; `supabase` → only `/rest/v1/rpc/` URLs.
  - `falls back when Supabase fails`: rpc rejects / returns `kopya_guncel:false` / 500 → Apps Script answer returned, no throw.
  - `refreshes then bridges`: expired access → refresh call; refresh 401 → one `oturum_koprusu` POST → retry succeeds; a second 401 → Apps Script fallback.
  - `change numbers skip refetch` and `new Istanbul date forces refetch`.
  - `golge reports paths only`: the `golge_fark` body contains paths, no values from the answers.
  - `logout clears the database session`.
- [ ] **Step 2: Run** `node --test "test/*.test.js"` → fails.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Update `finans/test/gizlilik.test.mjs` deliberately:** add `VERITABANI_ISTEMCISI = 'web/js/platform/veritabani.js'`, excluded from the "no supabase" word scan only; a new test on that file: contains no `finans`, no `service_role`, no `js/finans/`; every `/rest/v1/` is followed by `rpc/`; every profile header value is `'api'`; rpc names ⊆ `['durum','tarlalar','degisiklik_no','golge_fark']`; no other driver file contains `/rest/v1/` or `/auth/v1/`. Existing assertions stay.
- [ ] **Step 5: Run** all three suites (`node --test "apps-script/test/*.test.js"`, `node --test "test/*.test.js"`, `cd finans && npm test`) → pass, including `paket-butunlugu`, `sw.test.js` (rpc calls carry `apikey`, so never cached), `boyut.test.js`.
- [ ] **Step 6: Commit** with `docs/features/08-offline-pwa.md` (reads may come from the copy; fallback rules) and `05`/`06` "Speed" notes.

### Task 8: Parity test and rule wording

**Files:**
- Create: `finans/test/ayna-esitlik.test.mjs`
- Modify: root `CLAUDE.md` (hard rule 2 wording; Stack line "Finance + operational read copy: Supabase"), `docs/features/09-finance.md` (same project, schemas `isletme`/`api`, finance untouched), `docs/roadmap.md` (speed step 1 status)

**Interfaces:**
- Consumes: `apps-script/test/sahte-sheet.js` `ortamKur`, `gsDosyalari` (via `createRequire`), Task 4 `aynaSatirlari_`, Task 3 functions.
- [ ] **Step 1: Write the test** `ayna-esitlik.test.mjs`: one fixture Sheet (fields incl. a renamed one, jobs in every status, multi-day job, blank-date job, `'yarın'` date, job with machines used by two drivers, a 3-hour-old location, a tractor due an hour reading) → push every tab's `aynaSatirlari_` into PGlite through `api.ayna_yaz` → for driver A, driver B and manager, and for manager `tumu` and a date range: `eylemDurum_` result deep-equals `api.durum` minus `sunucu_zamani`, `kopya_guncel`; `eylemTarlalar_` deep-equals `api.tarlalar` minus `surum`.
- [ ] **Step 2: Run** → passes if Tasks 3–4 are right; any difference is fixed in the SQL (Task 3 file) unless the migration is already live, then in a new migration.
- [ ] **Step 3: Commit** the test with the doc and rule wording changes.

### Task 9: Rollout with the owner (no code)

Each step is explained to Iso in Turkish and waits for his yes.
- [ ] Merge the branch to `main` locally; all three suites green.
- [ ] Apply migrations 017–019 to the live project (Supabase connector `apply_migration` or SQL editor), after Iso approves. Run `get_advisors` (security) and fix any warning on `isletme`/`api`.
- [ ] Iso adds `api` to Supabase → Settings → API → Exposed schemas (browser step; `isletme` stays out).
- [ ] `cd apps-script && clasp push`, `clasp deploy -i <existing id>` from the main checkout.
- [ ] Iso runs Operasyon › Kopya › "Kopyayı kur" once (grants the new trigger permission in the browser).
- [ ] Push `main` (`web/**` deploys); Ayarlar `okuma_kaynagi = golge`.
- [ ] One week of pilot use: `Senkron_Durumu` shows zero differences each night and zero shadow reports (or each one explained and fixed).
- [ ] Ayarlar `okuma_kaynagi = supabase`. Measure with `?olc=1` on Iso's phone and Hakkı's phone: `durum[vt]` median under 1 s. Record in `docs/features/06-manager-app.md` "Speed" and `docs/roadmap.md`.
- [ ] Fallback drill: set the 5-minute trigger off for 15 minutes on purpose → both phones keep working (Apps Script answers), banner/measure confirms; turn it back on.

## Next plans (not in this one)
- Plan 2: roles R1–R4 (permission table in the action tables, Ekip screen, agronomist, accountant, finance RLS on `izin_kapsami`).
- Plan 3: Realtime doorbell, then doors flip one by one (konum, makineler, tarlalar, isler) with writes in `api` functions; Edge Function login replaces the bridge.
