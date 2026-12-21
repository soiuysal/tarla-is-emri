# 13. Supabase copy (ayna)

**Purpose:** a read copy of the Sheet "Tarım Operasyon" in Supabase schema `isletme`, so the app can read `durum` and `tarlalar` fast. The Sheet stays the record; every write still goes through Apps Script.

**Door:** `ayna`.

**Files:** `apps-script/ayna/AynaTanim.gs` (tab/column whitelist), `AynaSatirlar.gs` (payload builder), `AynaBellek.gs` (shared reads during a push), `AynaItme.gs` (push), `AynaKontrol.gs` (5-minute check, nightly compare, setup); `apps-script/platform/Supabase.gs` (`supabaseServisRpc_`, `supabaseAuthAdmin_`); tests `apps-script/test/ayna-satirlar.test.js`, `ayna-itme.test.js`, `ayna-itme-yonetici.test.js` (shared setup `ayna-ortam.js`), `ayna-eylem-kapsami.test.js`, `finans/test/ayna-esitlik.test.mjs` (13.4); migrations in `finans/supabase/migrations/`: 018/019 (step 1), 035 (manager and sensitive tabs, their push, manager freshness), 036 (manager read functions).

**Depends on:** Script Properties `SUPABASE_URL`, `SUPABASE_SERVICE_KEY` (key only inside `getProperty`; never logged); Sheet tab `Senkron_Durumu`; `api.ayna_yaz`, `ayna_hassas_yaz`, `ayna_nabiz`, `ayna_kirli`, `ayna_oku`, `golge_ozet` (service role only).

## 13.1 What is copied
- Raw tabs: only whitelisted columns (`AYNA_SEKMELERI`); never `ic_not`, `ada`, `parsel`, tenure (`yonetim_turu`), phone, token, code, link, photo, notes, manager e-mail, Kayitlar rows; `api.ayna_yaz` refuses these keys at any depth (`yasak_sutun`).
- Computed tabs (`AYNA_HESAPLI_SEKMELER`; the hour and maintenance rules stay in Apps Script, only results are copied):
  - `Saat_Sorulari`, key `makine_id`.
  - `Makine_Saatleri`, key `makine_id`, one row per machine: `son_saat`, `son_saat_tarihi`, `tahmini_saat`. Same helper as the machine list (`makineSaatBilgisi_`).
  - `Bakim_Durumlari`, key `tur|makine_id|plan_id`, one row per `yaklasanlar` entry in list order (`yaklasanSatiri_`), plus `gun` = the Istanbul day it was computed for. `gun` is taken before the calculation, so a run across midnight counts as yesterday's.
- Sensitive tabs (`AYNA_HASSAS_SEKMELER`): separate manager-only tables, accepted only by `api.ayna_hassas_yaz` with an exact column list (migration 035); `api.ayna_yaz` refuses them.
  - `Servisler`, key `servis_id`: name, type, phone, `sofor_gorebilir`, `not`, `kisiler` (`servisSatiri_`).
  - `Tarla_Kadastro`, key `tarla_id`: the Sheet's `ada` / `parsel` as text, inactive fields included. A repeated `tarla_id` keeps the first row, like `tarlaKadastroBul_`.
- `aynaTumSekmeler_` lists every tab: raw, then computed, then sensitive. The 5-minute check, the full rebuild and the nightly compare all walk it.
- Never copied: `Saat_Okumalari`, `Bakim_Planlari`, `Bakim_Kayitlari`, `Bakim_Anlatimlari`, `Is_Hizlari`, `Makine_Belgeleri`, `Kayitlar` and every photo.
- `okuma_kaynagi` and `yonetici_okuma_kaynagi` are pushed as `sheet` when missing or empty in `Ayarlar`.
- Duplicate keys: in `Is_Turleri` and `Girdiler` (`AYNA_SON_KAZANIR`) only the last row per key is pushed (`aynaSonSatirKalir_`), like the Apps Script dictionaries in `EylemDurum.gs`. In every other tab `api.ayna_yaz` refuses a duplicate key (`tekrar_anahtar`), the push fails and devices fall back for as long as the duplicate stays.
- `isletme` tables are a copy of the Sheet and are deliberately NOT in the finance backup list `YEDEK_TABLOLARI_`: the Sheet is the record.

## 13.2 Push paths
- After a write: `yaziEylemi_` calls `aynaEylemSonrasi_` last (after the weather step, lock released). Tabs per action: `AYNA_EYLEM_SEKMELERI`; unknown action, `tekrar`, failed write: no push. Actions that can change completed jobs also push `Makine_Saatleri` and `Bakim_Durumlari` (`AYNA_IS_HESAPLI_SEKMELERI`; hours and dekar count only completed jobs, so `not_ekle`, `is_olustur` and a normal `basla` / `yarim` do not; on an already completed job `basla` / `yarim` still write the machine choice, so a `zatenTamam` answer uses this list too); so do all machine writes. `servis_kaydet` adds `Servisler`; `tarla_ekle`, `tarla_guncelle`, `tarla_duzenle` add `Tarla_Kadastro` (`mahsul_yenile` never writes `ada`/`parsel`). It never changes the response and swallows every error.
- Hand edit: installable trigger `aynaDuzenlendi` looks the edited tab up in `AYNA_DUZENLEME_SEKMELERI` (the tab plus its dependants), else pushes the tab itself if it is a raw copied tab. Tabs that are not copied but feed the computed ones (`Saat_Okumalari`, `Bakim_Planlari`, `Bakim_Kayitlari`, `Bakim_Anlatimlari`, `Is_Hizlari`) push all three computed tabs. Any other tab: nothing. Edits made by script do not fire it; the 5-minute check covers them.
- Every 5 minutes: `aynaKontrol` hashes each tab payload (MD5) against Script Property `ayna_ozet_<tab>`, pushes changed or dirty tabs, pushes each day-dependent tab (`AYNA_GUNLUK_SEKMELER`: `Saat_Sorulari`, `Bakim_Durumlari`) whose stored day (`ayna_saat_gun`, `ayna_bakim_gun`) is not today in Istanbul, then always calls `ayna_nabiz` with the remaining dirty tabs. If this trigger stops, the copy goes stale and devices fall back to Apps Script.
- Routing: `aynaGonder_` sends `AYNA_HASSAS_SEKMELER` to `api.ayna_hassas_yaz` and every other tab to `api.ayna_yaz`, on every path. No path may send a sensitive tab to `ayna_yaz`.
- Order: `aynaIt_` sorts its tabs raw, computed (`Saat_Sorulari` first: drivers read it too), sensitive (`aynaSirala_`), so a failing manager tab leaves the drivers' tabs clean and drivers keep reading the copy.
- Shared reads: `aynaIt_` and `aynaKontrol` open `aynaBellek_` (closed in `finally`; nested opening reuses the outer one). While open, the machine tabs, `dekarKayitlari_`, `isHizlari_`, `Ayarlar` (computed tabs) and `Tarlalar` are read once, so the 5-minute run gains only the reads of `Servisler` and `Bakim_Anlatimlari`. Closed (every API request) it stores nothing. Rows returned while it is open are shared: never change them.
- Each push sends the whole tab with `p_okuma_ms` taken before reading; an older snapshot arriving late is ignored by the database (`eski`). While the shared reads are open, `p_okuma_ms` of every tab is their opening time, because rows may have been read for an earlier tab.
- The stored day of a day-dependent tab is taken before its rows are built, so a push across midnight counts as yesterday's and the next check pushes again. An `eski` answer stores neither day nor hash.
- Failure stops `aynaIt_` at the first failed tab; that tab and the rest get Script Property `ayna_kirli_<tab>` = the time of marking in ms, the rest without fetching. A successful push (or `eski`) clears the mark only if it is not newer than that push's `p_okuma_ms`: a mark set by another write after the rows were read stays, the same check's heartbeat reports it, and the next check clears it. The old value `1` always clears.
- Fast failure (an answer within `AYNA_YAVAS_MS` = 5 s: HTTP error, `ok:false`, or a tab read error): one `api.ayna_kirli` call marks those tabs dirty in the copy at once, so readers see `kopya_guncel` false and fall back. Its `p_okuma_ms` is the start of the push attempt (the shared reads' opening time); a tab whose copy already holds a snapshot read after that moment is left alone. It does not touch the heartbeat. The next write pushes again (no breaker).
- Slow failure (no answer within 5 s, e.g. a timeout) stores `ayna_ag_hatasi_ms`: for 5 minutes `aynaEylemSonrasi_` makes no fetch and only marks its tabs dirty in Script Properties (circuit breaker); the copy learns it at the next `aynaKontrol` heartbeat. `aynaKontrol` ignores the breaker, heals, and clears it after a fully successful run.
- `Soforler` is preceded by `kisiKimligiGarantile_` (takes the lock itself; never call it while holding it). It writes `Soforler.kisi_id` outside `yaziEylemi_`: a deliberate exception (system column, idempotent, under the script lock, no Kayitlar row), like the `onEdit` system-column fill; see 01 §1.9.

## 13.3 Drift detection and repair
- Nightly 03:30 Istanbul `aynaGeceKarsilastir`: per tab compares payload with `api.ayna_oku` by key (key-order independent). One `Senkron_Durumu` row per tab (`tamam` / `fark` / `hata`, count, first differing key; never a value), plus a `golge_farklari` row with the last-24-hour count from `api.golge_ozet`.
- Computed and sensitive tabs are compared too. A day-dependent tab not pushed today is pushed first, so yesterday's rows do not count as a difference. Shared reads stay closed here: each tab is read right before its copy, so a write during the run does not look like drift.
- Difference: that tab is fully re-pushed and one e-mail goes to `yonetici_eposta` (counts and tab names only, no cell values). If the re-push fails, a second `hata` row is written for that tab and the e-mail says so (subject "Kopya farkı bulundu, onarılamadı", listing the tabs that could not be sent); otherwise "Kopya farkı bulundu ve onarıldı".
- `Soforler` is skipped: people live in `isletme.kisiler`, there is no mirror table to read.
- Menu "Kopya": "Kopyayı kur" (`kopyayiKur`: installs the three triggers once, fills person ids, pushes everything) and "Kopyayı baştan kur" (`kopyayiBastanKur`: clears dirty flags, pushes everything).

## 13.4 Parity test
- `finans/test/ayna-esitlik.test.mjs`: one fake Sheet (`apps-script/test/sahte-sheet.js`), every tab pushed with its own `aynaSatirlari_` into PGlite; `api.durum` / `api.tarlalar` must deep-equal `eylemDurum_` / `eylemTarlalar_` for two drivers, the manager, `tumu` and date ranges. Ignored: `sunucu_zamani` (durum), `kopya_guncel` (both), `surum` (tarlalar); `okuma_kaynagi` must match. The fixture holds duplicate `Is_Turleri` / `Girdiler` keys to prove last-row-wins on both sides.
- The test replaces the fake `Utilities.formatDate` with a real time-zone one so "today" is the Istanbul day at any hour. Change it together with any rule in `EylemDurum.gs`, `EylemTarlalar.gs` or `019_api_okuma.sql`.

## 13.5 Changing other features without breaking the copy
- Every write action is either in `AYNA_EYLEM_SEKMELERI` (tabs it pushes) or in `AYNA_ETKISIZ_EYLEMLER` (touches no copied column: phone, photo, code, machine photo/registration/manual). `apps-script/test/ayna-eylem-kapsami.test.js` fails on an unlisted one; otherwise Supabase readers would see the change only at the next 5-minute check.
- A new field in the `durum` / `tarlalar` response needs its column in `AYNA_SEKMELERI` and a new migration replacing `api.durum` / `api.tarlalar`; the parity test catches fields present in its fixture. New Sheet columns, screens and other read actions need nothing.
- Finance shares the Supabase project, and drivers now hold sessions there: `finans/test/paylasilan-proje.test.mjs` requires every `public` policy to use `yonetici_mi()`, every `public` view to be `security_invoker`, no `security definer` function other than `yonetici_mi` executable by `authenticated`, a non-manager session to see zero `public` rows, and migration numbers to be unique and consecutive.

## Known issues
- Live state: `okuma_kaynagi` = `supabase` since 2026-12-21 after a shadow period with no differences; the fallback drill (copy marked stale, reads fall back to Apps Script until the next check) has not been run live yet.
- The write-time push is synchronous inside the driver's request (one slow fetch at most per 5 minutes thanks to the breaker). A push that keeps failing fast (e.g. a duplicate key in `Tarlalar`) is retried on every write, costing two quick calls each time. `Konumlar` is pushed whole on every location ping.
- The nightly compare is exact: if the database ever stores extra keys in `veri`, every row shows as different until the push format is aligned.
- `Soforler` drift is not detected nightly.
- Rows with an empty key are not copied, but Apps Script still shows them: an `Is_Emirleri` row without `is_id` (driver sees an empty job), a `Tarlalar` row without `tarla_id` but `aktif` = Evet, a `Makineler` row without `makine_id` (manager list). Parity test keeps them out of its fixture; fix deferred.
