# 13. Supabase copy (ayna)

**Purpose:** a read copy of the Sheet "Tarım Operasyon" in Supabase schema `isletme`, so the app can read `durum` and `tarlalar` fast. The Sheet stays the record; every write still goes through Apps Script.

**Door:** `ayna`.

**Files:** `apps-script/ayna/AynaTanim.gs` (tab/column whitelist), `AynaSatirlar.gs` (payload builder), `AynaItme.gs` (push), `AynaKontrol.gs` (5-minute check, nightly compare, setup); `apps-script/platform/Supabase.gs` (`supabaseServisRpc_`, `supabaseAuthAdmin_`); tests `apps-script/test/ayna-satirlar.test.js`, `ayna-itme.test.js`, `finans/test/ayna-esitlik.test.mjs` (13.4); migrations 018/019 in `finans/supabase/migrations/`.

**Depends on:** Script Properties `SUPABASE_URL`, `SUPABASE_SERVICE_KEY` (key only inside `getProperty`; never logged); Sheet tab `Senkron_Durumu`; `api.ayna_yaz`, `ayna_nabiz`, `ayna_oku`, `golge_ozet` (service role only).

## 13.1 What is copied
- Only whitelisted columns (`AYNA_SEKMELERI`); never `ic_not`, `ada`, `parsel`, tenure (`yonetim_turu`), phone, token, code, link, photo, notes, manager e-mail, Kayitlar rows; `api.ayna_yaz` refuses these keys at any depth (`yasak_sutun`).
- `isletme` tables are a copy of the Sheet and are deliberately NOT in the finance backup list `YEDEK_TABLOLARI_`: the Sheet is the record.

## 13.2 Push paths
- After a write: `yaziEylemi_` calls `aynaEylemSonrasi_` last (after the weather step, lock released). Tabs per action: `AYNA_EYLEM_SEKMELERI`; unknown action, `tekrar`, failed write: no push. It never changes the response and swallows every error.
- Hand edit: installable trigger `aynaDuzenlendi` pushes the edited tab (plus dependants, `AYNA_DUZENLEME_SEKMELERI`). Edits made by script do not fire it; the 5-minute check covers them.
- Every 5 minutes: `aynaKontrol` hashes each tab payload (MD5) against Script Property `ayna_ozet_<tab>`, pushes changed or dirty tabs, pushes `Saat_Sorulari` when the Istanbul date changed, then always calls `ayna_nabiz` with the remaining dirty tabs. If this trigger stops, the copy goes stale and devices fall back to Apps Script.
- Each push sends the whole tab with `p_okuma_ms` taken just before reading; an older snapshot arriving late is ignored by the database (`eski`).
- Failure stops the call at the first failed tab (that tab and the rest are marked dirty without fetching) and stores `ayna_ag_hatasi_ms`. For 5 minutes `aynaEylemSonrasi_` makes no fetch and only marks its tabs dirty (circuit breaker); `aynaKontrol` ignores the breaker, heals, and clears it after a fully successful run.
- Failure sets Script Property `ayna_kirli_<tab>` = 1; success clears it. `Soforler` is preceded by `kisiKimligiGarantile_` (takes the lock itself; never call it while holding it).

## 13.3 Drift detection and repair
- Nightly 03:30 Istanbul `aynaGeceKarsilastir`: per tab compares payload with `api.ayna_oku` by key (key-order independent). One `Senkron_Durumu` row per tab (`tamam` / `fark` / `hata`, count, first differing key), plus a `golge_farklari` row with the last-24-hour count from `api.golge_ozet`.
- Difference: that tab is fully re-pushed and one e-mail goes to `yonetici_eposta` (counts and tab names only, no cell values).
- `Soforler` is skipped: people live in `isletme.kisiler`, there is no mirror table to read.
- Menu "Kopya": "Kopyayı kur" (`kopyayiKur`: installs the three triggers once, fills person ids, pushes everything) and "Kopyayı baştan kur" (`kopyayiBastanKur`: clears dirty flags, pushes everything).

## 13.4 Parity test
- `finans/test/ayna-esitlik.test.mjs`: one fake Sheet (`apps-script/test/sahte-sheet.js`), every tab pushed with its own `aynaSatirlari_` into PGlite; `api.durum` / `api.tarlalar` must deep-equal `eylemDurum_` / `eylemTarlalar_` for two drivers, the manager, `tumu` and date ranges. Ignored: `sunucu_zamani`, `kopya_guncel`, `surum`; `okuma_kaynagi` must match.
- The test replaces the fake `Utilities.formatDate` with a real time-zone one so "today" is the Istanbul day at any hour. Change it together with any rule in `EylemDurum.gs`, `EylemTarlalar.gs` or `019_api_okuma.sql`.

## Known issues
- The write-time push is synchronous inside the driver's request (one slow fetch at most per 5 minutes thanks to the breaker). `Konumlar` is pushed whole on every location ping.
- The nightly compare is exact: if the database ever stores extra keys in `veri`, every row shows as different until the push format is aligned.
- `Soforler` drift is not detected nightly.
- Rows with an empty key are not copied, but Apps Script still shows them: an `Is_Emirleri` row without `is_id` (driver sees an empty job), a `Tarlalar` row without `tarla_id` but `aktif` = Evet, a `Makineler` row without `makine_id` (manager list). Parity test keeps them out of its fixture; fix deferred.
