# 4. Work orders (iş emri)

**Purpose:** Shared job pool. Jobs are **not assigned to people**: every driver sees the same open list and they split the work in the field, sometimes on the same field together.

**Door:** `isler`

**Files:** `apps-script/isler/IsEmirleriOnEdit.gs`, `isler/EylemSoforIs.gs` (driver job actions), `isler/EylemDurum.gs`, `isler/EylemIsOlustur.gs`, `isler/EylemIsGuncelle.gs`, `isler/EylemGecmis.gs`, `isler/EylemOzet.gs`, `isler/Ozet.gs`, `isler/TamamlamaHavasi.gs`. Test: `apps-script/test/duman.test.js` (fake in-memory Sheet).

**Depends on:** tabs `Is_Emirleri`, `Kayitlar`, `Tarlalar`, `Girdiler`, `Is_Turleri`, `Ayarlar`.

## 4.1 Lifecycle
- Statuses: Yapılacak → Başlandı → Yarım kaldı → Tamamlandı, or İptal. `ilerleme_yuzde` ∈ {0, 25, 50, 75, 100}.
- Status cell is conditionally formatted red/yellow/green. The owner may change status by hand in the Sheet.
- Dates are written at noon in the script timezone so the day cannot shift (`ogle`, `tarihDegeri`).
- All "today" logic uses Europe/Istanbul even though the owner is in Munich.

## 4.2 Sheet entry & `onEdit`
- Only while the record is in the Sheet; in `vt` mode jobs are created in the app and `onEdit` does nothing (15.5).
- The owner fills `planlanan_tarih`, `tarla` (dropdown from Tarlalar!ad), `is_turu` (dropdown), `alt_tur` (free text: "pulluk", "2. ilaçlama"), `girdi_1..3` + `doz_1..3`, `plan_notu` (visible to drivers), optional `bitis_tarihi` (last day; blank = one-day job; driver visibility still uses `planlanan_tarih`), optional `su_lt_da` (water litres per da, İlaçlama only).
- `onEdit` assigns `is_id` (`IE-0001`…) and `tarla_id`. If a dose is blank, it fills the default for the field's crop from `Girdiler` (`dozDoldur_`). Fields without a crop get no default; the owner types it. `Girdiler` itself is filled from the database (2.4).
- `alan_da` comes from Tarlalar; `toplam_ozet` reads like "Enforcer 0,28 L/da × 12,5 da = 3,5 L + …".
- A dose is always **input unit / da**.
- `onEdit` handles the whole edited range (multi-row, multi-column paste), not just the first cell.
- `onEdit` (`isIdAta_`) and `is_olustur` assign ids under the same script lock and `flush()` before releasing it. If the lock is busy, `onEdit` leaves the id blank and the next edit of the row assigns it.

## 4.3 Driver actions (POST, through `yaziEylemi_`)
- `basla`: status Başlandı, adds the name to `baslayanlar` (no duplicates), first `baslama_zamani` only.
- `yarim`: `yuzde` must be 25, 50 or 75, optional note. Status Yarım kaldı.
- `tamamla`: status Tamamlandı, sets `tamamlayan`, `tamamlanma_zamani`. Writes the previous `ilerleme_yuzde` into `Kayitlar.deger` so undo can restore it. If already completed, it does not fail: `{ok:true, zatenTamam:true, tamamlayan, zaman}`. Two simultaneous `tamamla` calls record one completer.
- `not_ekle`: overwrites `sofor_notu` with the latest note.
- A late queued `basla`/`yarim`/`tamamla` on a completed job writes nothing and returns `zatenTamam`.

## 4.4 Undo (`geri_al`, `geriAlIsle_`)
- Reverts the last status change in `Kayitlar` that is not already undone, so repeated undo steps back one action at a time.
- A driver may undo only their **own** last action, within **30 minutes**, never a `yonetici_*` entry. The manager may undo any.
- Undoing `yonetici_basla` also clears `baslayanlar` and `baslama_zamani`.
- The client shows "Geri al" for 30 min after completion (`uygulama/sofor-ana.js` `geriAlMumkunMu`; driver job actions in `isler/sofor-is-eylemleri.js`).

## 4.5 Manager create / update / cancel
- `is_olustur`: one work order per selected field; blank doses are filled from the field's crop.
- Job form fields are shared by create and edit (`web/js/isler/is-alanlari.js`):
  - Sub-type: `Toprak işleme` offers a list (Pulluk, Çizel, Diskaro, Kültivatör, Tırmık, Merdane, or typed text), optional; `İlaçlama` has no field: `alt_tur` is written from the chosen products' categories (Herbisit, Fungisit, İnsektisit, Yaprak gübresi; set when the product is added to stock), joined with ` + `, and rewritten when the products are edited; other types take free text.
  - `Diğer` job type is a field job not in the list; what to do goes into `alt_tur` and is required (`alt_tur_gerekli` on create, both sides; on edit the form checks it). Jobs without fields are not this.
  - Product rows show only for types with `girdi_gerekir`; one row, `+ Girdi ekle` up to 6. The database holds 6 (054); the Sheet has 3 columns, so Apps Script still refuses more and going back to the Sheet drops rows 4–6.
  - Machines show small profile photos (`makine_fotolari`), names only if they cannot load.
- Job form options (`is_secenekleri`, `isSecenekleri_`): a job type or input typed twice in the Sheet counts once, the **last row** wins (order, `girdi_gerekir`, `birim`, doses, `aktif`); the `aktif` filter runs after that, so an input whose last row is `Hayır` is not offered. Names compare exactly (case and spaces). `is_olustur` / `is_guncelle` check inputs against the same list (an edit also accepts inputs the job already has). `girdi_gerekir` only shows or hides form fields; the server does not enforce it. The copy answers the same way (13).
- `su_lt_da` (water per da): optional in `is_olustur` / `is_guncelle`; number ≥ 0, comma or dot (`suDegeri_`), else `su_gecersiz`. Written only on rows whose `is_turu` is `SU_IS_TURU` (İlaçlama, `veri/Sabitler.gs`); ignored for other types. Blank = not recorded. Not shown on the map card.
- `planli_makineler` (ids): optional in `is_olustur` / `is_guncelle`; unknown or sold → `makine_gecersiz`. `basla` / `yarim` / `tamamla` / `is_isaretle` may carry `traktor_id`, `ekipman_id` (12.4).
- `is_guncelle` / `is_iptal`: take one or many ids (`is_idler`) and affect **only jobs still in Yapılacak**. `is_guncelle` validates every row before writing any and writes only the fields that were sent.
- Jobs created together share the `is_olustur` `islem_id` in `Kayitlar` (`isGruplari_`); `durum` with `tumu=1` returns it as `grup_id`.
- Editing from the field detail affects only that field's job.
- Out of scope: changing a job's field or job type from the app.
- `is_isaretle` (`isler/EylemIsIsaretle.gs`): the manager marks one or many jobs Başlandı (from Yapılacak) or Tamamlandı (from any open status) **for an active driver** with a date (not in the future) and optional time (default noon, never in the future). All rows are checked before any write; completion cannot precede the recorded start. No e-mail.
- `Kayitlar` for these: `eylem` `yonetici_basla`/`yonetici_tamamla`, `sofor` = the driver marked for. `durum` with `tumu=1` returns `baslama_kaynagi`/`tamamlama_kaynagi` (`sofor`|`yonetici`|`''`, `isKaynaklari_`) so analysis can tell real taps from manager entries.

## 4.6 Visibility (`eylemDurum_`)
- Driver sees: status Yapılacak, Başlandı or Yarım kaldı with `planlanan_tarih <= today` (unfinished jobs stay open), plus jobs completed **today** (shown green).
- Hidden from drivers: future dates and İptal.
- Manager: same by default, plus date filters and `tumu=1` (whole season).

## 4.7 End-of-day report (`isler/GunSonuRaporu.gs`)
- No per-job e-mail (owner 2026-12-11). One summary to `yonetici_eposta` around 20:00 Europe/Istanbul; install once with Operasyon > "Gun sonu raporunu kur".
- Sent only if a job was completed, or a still-open Başlandı / Yarım kaldı job had a status action, since the previous report. Quiet days send nothing.
- Window comes from `Kayitlar.zaman` (server time) and Script Property `GUN_SONU_SON_RAPOR`, so a completion synced late appears in the next report. Date cells in `Kayitlar.zaman` are formatted with the Sheet timezone (see 2.2). Undone actions are dropped because current job status is checked. Manager marks count.
- Backdated manager marks (`tamamlanma_zamani` day older than the previous report's day) are not today's work: they get their own "Geçmiş tarihli işler" section with date, time and the weather of that time, and stay out of the four numbers, today's %, driver first–last times and girdi totals. A late offline sync from the previous day stays in the normal list. A report is also sent when only backdated jobs were marked. No time entered means noon (see 4.9).
- HTML dashboard (`isler/GunSonuSablon.gs`, plain text fallback): headline, four numbers, today's % by da, season count of completed jobs (no season %: not every job is entered in the app), map, weather, drivers, completed jobs with completion weather, planned girdi totals, remaining work.
- Map (`isler/GunSonuGorsel.gs`): static hybrid image from the Apps Script `Maps` service, inline `cid:harita`; field boundaries go to Google. Colour per field: in progress > completed > waiting. Points are thinned to keep the URL short.
- Weather: Open-Meteo daily, today and tomorrow, fixed Evreşe point. A map or weather error drops only that section.
- Operasyon > "Ornek gun sonu raporu gonder": sample from the last 30 days, marker untouched.
- No prices or costs. Manager only.
- `Ayarlar.gun_sonu_raporu` = `Hayır` turns it off. A failed send does not move the marker.

## 4.8 History & summary (manager)
- `gecmis`: full `Kayitlar` history of one job, shown on the manager job card.
- `ozet`: today's counts and completed jobs per driver.

## 4.9 Weather at completion (`isler/TamamlamaHavasi.gs`)
- In `vt` mode the completion marks the job `hava_bekliyor` and `havaDoldur` fills it within 15 minutes, giving up after 24 h (15.5).
- After a new `tamamla` (not a repeat, not `zatenTamam`), `yaziEylemi_` releases the script lock, then `tamamlamaHavasiKaydet_` fetches Open-Meteo hourly data with `UrlFetchApp` and writes it under a second short lock. A slow Open-Meteo never blocks other drivers.
- Hour used: `tamamlanma_zamani` (the driver's tap time, see 1.4) rounded to the nearest full hour, Istanbul time. An offline completion synced hours later still gets the weather of the tap hour (`start_date=end_date=` that day).
- Manager marks (`is_isaretle` with Tamamlandı, owner decision 2026-12-10) also get weather, for the time the manager entered (noon if no time was entered). `isIsaretleIsle_` returns the internal `_havaIsleri` list, and `yaziEylemi_` deletes it before the response. One fetch per day per request (`onbellek`). Days older than 80 days use the same data from `historical-forecast-api.open-meteo.com`, because `api.open-meteo.com` serves only about the last 92 days (`havaUrl_`).
- Point: the fixed regional point Evreşe (`HAVA_KONUM_`, same as `HavaYardimci.KONUM`, see 10.1). No field, job or person data is sent. Owner decision 2026-12-09: no per-field weather.
- Columns (end of `Is_Emirleri`, grey system columns): `hava_durumu` (Turkish text from the weathercode table, no emoji), `hava_sicaklik_c` (1 decimal), `hava_ruzgar_kmh`, `hava_ruzgar_yonu` (8 Turkish compass letters, direction the wind comes from), `hava_hamle_kmh` (gusts), `hava_yagis_mm` (that hour, 1 decimal), `hava_nem_yuzde`.
- Failure (HTTP error, missing hour, exception) logs `err.message` and leaves the cells blank; completion itself always succeeds. No retry and no backfill (owner decision): jobs whose status was changed by hand in the Sheet, or completed before this feature, have no weather.
- Before writing it re-reads the row and skips if the job was undone or re-completed meanwhile. `geri_al` of a `tamamla` clears the seven cells (`tamamlamaHavasiTemizle_`); a later completion fetches again.
- API: `durum` (and so `tarla_isleri`) adds `hava {durum, sicaklik_c, ruzgar_kmh, ruzgar_yonu, hamle_kmh, yagis_mm, nem_yuzde}` or `null` for the manager (see 1.5). Weather is **not** sensitive (owner 2026-12-09, no driver restriction); it is only left out of driver responses because no driver screen shows it yet. Add it there if a driver job-detail screen is built.
- Where it shows (owner 2026-12-09): only inside the job detail, as "Tamamlanırken hava: …" (`Arayuz.havaStr`; gusts read "ani esinti N km/sa", owner 2026-12-10): the İşler tab row detail (`yonetici-faaliyet-liste.js`) and the field detail job list (`tarla-detay-isler.js` `islerCiz`). **Not** on the map field card (`isler/sofor-kart.js` `kartGoster` / `uygulama/yonetici-arayuz.js` `yoneticiKartGoster`).

## Known issues
- Very large pastes may exceed the 30 s simple-trigger limit (not measured). Ids are assigned first; doses/totals of later rows could be missed.
- Undo window: the server counts 30 min from `Kayitlar.zaman` (arrival), the client from `tamamlanma_zamani` (tap time). They disagree after an offline sync.
- `dozDoldur_` (dose fill when typing in the Sheet) uses the **first** row of a duplicated input; the app uses the last.
- `eylemOzet_` and `bugununOzeti` duplicate the same counting logic.
