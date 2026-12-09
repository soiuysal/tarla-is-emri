# 6. Manager app

**Purpose:** Same app opened with `?y=`. Live tracking, review, undo, bulk planning helpers. Primary planning still happens in the Sheet.

**Files:** manager part of `web/js/app.js` (from about line 416: `yTarihStr`, `yonetici*`), manager functions in `arayuz.js` (`yoneticiTarihCipleriGuncelle`, `yoneticiOzetGuncelle`, `yoneticiKartGoster`, `gecmisListesiHtml`), `harita.js` `HaritaYonetici`, `yonetici-secim.js`, `yonetici-faaliyet.js`, `yonetici-duzenle.js`, `olcum.js`, `tarla-detay.js`; style.css manager sections.

**Loading:** manager scripts are **not** in `index.html`. `app.js` `betikYukle()` loads them on demand (`tarla-veri.js` → `tarla-detay.js`, `yonetici-secim.js`, `yonetici-duzenle.js`, `yonetici-faaliyet.js`). Keep it that way: drivers never download them.

## 6.1 Map, drivers, date filter
- Driver locations as named dots with last-seen time: "Ahmet · 2 dk önce". Older than 15 min: grey; older than 2 h: hidden.
- Date filter: Bugün (default) / Yarın / Bu hafta / Tümü (whole season, completed green, cancelled excluded) / chosen date.

## 6.2 Summary, history, Sheet link
- Summary panel: total, to-do, in-progress, done; per-driver jobs done today; remaining da.
- Job card adds the full `Kayitlar` history (`gecmis`).
- Button that opens the Sheet using `sheet_url` from the authenticated `durum` response (never hard-coded in the repo).

## 6.3 Select mode (`yonetici-secim.js`)
- Pick fields on the map; see total area and crop split.
- Write the crop plan in bulk (see 3.5) or open bulk work orders for the selection (`is_olustur`).

## 6.4 Faaliyetler tab (`yonetici-faaliyet.js`, `yonetici-duzenle.js`)
- Planned, in-progress, completed and cancelled jobs (`durum?tumu=1`); jobs opened together collapse into one row (`grup_id`).
- A not-yet-started job can be edited one by one or as a group (date, sub-type, inputs/doses, note) via `IsDuzenle` → `is_guncelle`, or cancelled (`is_iptal`).
- Confirmations use the in-app dialog `Arayuz.onayAc(message, onConfirm, onCancel)`, not `window.confirm` (one call left in `yonetici-faaliyet.js`).

## 6.5 Measurement (`olcum.js`)
- Manager-only map measuring tool (`yoneticiOlcumunuBagla`). CommonJS export at the end of the file lets `test/olcum.test.js` load it.

## Known issues
- Manager writes call `Api.post` directly and are lost if offline (only `yoneticiEylemGeriAl` uses the queue).
- `islem_id` formats are ad hoc (`'iptal-'+id+Date.now()`, `tarlaId+'-mahsul-'+Date.now()`) instead of UUIDs.
- `sayi` exists in `tarla-detay.js` and `yonetici-secim.js` with different behaviour.
- E-mail notification has no toggle in the UI (see 4.7). The owner has not yet tested filters/summary/history on real Sheet data.
