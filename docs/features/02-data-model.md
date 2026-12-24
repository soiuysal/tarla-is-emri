# 2. Data model & import

**Purpose:** Where data lives, which source columns may be read, and how fields and inputs are imported without losing manual edits.

**Door:** `veri`

**Files:** `apps-script/veri/Sabitler.gs` (`SEKME`, `BASLIKLAR`: authoritative tab and column order), `veri/Kurulum.gs`, `veri/Menu.gs`, `tarlalar/IceAktarTarlalar.gs`, `veri/GirdiYenile.gs`, `tarlalar/TarlaKaynak.gs`, `isler/Ozet.gs`. Tests: `apps-script/test/ice-aktar.test.js`, `girdi-yenile.test.js`.

## 2.1 Source: "2027 Mahsul Planı" (read-only)
- File ID: Script Property `MAHSUL_PLANI_ID` (prompted on first run, `ozellikGetirVeSor_`), not in code. **Never write to it.** It is opened only by the import functions. Proof of no writes: its revision history stays unchanged.
- Read **only** these tabs:
  - **"Tarla Koordinatları"** (header row 1): A name (key), B crop 2027 (may be blank), D drawn area ha (the **only** area source: `alan_da = D × 10`, 1 decimal), G village, H ada, I parsel, J/K centre lat/lng, M encoded polyline (geometry fallback), O note (copied **only** to `ic_not`). Do not read E, F, L (formula), N. Build `yol_tarifi_url` from J/K (`yolTarifiUret_`), never from L.
  - "Girdi Tablosu" is no longer read: products are recorded in the database (2.4).
- **Never read by the operational import or anything driver-facing:** "Tarla Listesi" (owner-based areas, split fields), Kira Listesi, Kira Detay, Kira Ödemeleri, Masraf Defteri, Masraf Özeti, Özet, Maliyet, Nakit Akışı, Girdi Fiyatları.
- Exception (owner permission, 2026-12-06): **manager-only** features may read Tarla Listesi and the Kira tabs, provided nothing from them can reach drivers. Add a leak check whenever you do.
- Exception (owner permission, 2026-12-20): the manager-only finance work may read **Masraf Defteri** once, to move the season's expenses into finance (spec `superpowers/specs/2026-12-20-masraf-defteri-tasima-design.md`). After the move, expenses are entered in finance and the tab is not read again.
- Preferred geometry: GeoJSON on Drive (Tarım > 06 Harita ve Koordinatlar > `tarlalar_xfarm_2026-12-04.geojson`, ID in Script Property `GEOJSON_ID`; 109 polygons, ≤60 vertices, props `ad`, `mahsul_2027`, `alan_ha`). Column M polyline is the fallback.
- Other Script Properties: `YONETICI_TOKEN`, `TARIM_KLASOR_ID`, `SUPABASE_URL`, `SUPABASE_SERVICE_KEY`.

## 2.2 Operasyon Sheet "Tarım Operasyon"
- Record of the operational data only while `kayit_yeri` = `sheet`. After the switch the tabs are an archive and the tables in schema `isletme` are the record (15.2); the columns below keep their meaning there.
In the same Drive folder; owner's account only, **never shared with drivers**, and it contains **no price, rent or owner columns**. Column order: `BASLIKLAR`. Non-obvious semantics:
- **Tarlalar:** `tarla_id` (`T001`…, assigned once, never changes); `ad` (unique display name); `alan_da` (worked area, owner may correct it); `yol_tarifi_url` (owner may replace it with an entry point); `geometri` (GeoJSON geometry as a JSON string); `aktif` (Hayır = hidden on maps); `ic_not` (manager only); `kaynak` (see 2.3); `kaynak_ad` (source name of a renamed field).
- **Girdiler:** no price column; filled from the database, a hand-added row is erased (2.4).
- **Is_Turleri:** defaults İlaçlama İL, Gübreleme GÜ, Toprak işleme Tİ, Ekim EK, Hasat HS; `girdi_gerekir` Evet/Hayır. Extendable.
- **Is_Emirleri:** see 4.2. Last columns: `tarla_id`, `bitis_tarihi`, `su_lt_da` (added by `yeniSutunlariGarantile_` on the first write), then the seven `hava_*` columns holding the weather at completion (4.9), then `planli_makineler` (12.4). System columns are listed in `IS_EMIRLERI_SISTEM_KOLONLARI` (grey, warning-only protection).
- **Soforler:** `ad, telefon, token, aktif, link, kod, foto, not`. `not` is the manager's private note about a team member (manager-only, never in driver responses). `link` is the same shared link for everyone (no token in it). `kod` is the 4-digit login code, stored as text. `foto` is a small JPEG data URL uploaded by the driver (1.8); drivers also edit their own `telefon` and `kod`. Last column `kisi_id`: permanent person id (UUID) filled by `kisiKimligiGarantile_` (`ayna/AynaSatirlar.gs`); it is the key of the Supabase copy.
- **Konumlar:** one row per driver, overwritten (see 7.3).
- **Kayitlar:** append-only audit log, used by undo and history.
- **Ayarlar** (key/value): `yonetici_eposta`, `gun_sonu_raporu`, `yenileme_saniye` (20), `konum_saniye` (60), `saat_dilimi` (Europe/Istanbul), `okuma_kaynagi` (`sheet` default; `golge` / `supabase` switch the read source of `durum` and `tarlalar`), `yonetici_okuma_kaynagi` (same values and default; the separate switch for the manager reads `makine_listesi`, `bakim_ozet`, `is_secenekleri`, `tarla_isleri`; copied; device routing: 08 §8.5). The manager token is **not** here; it is the Script Property `YONETICI_TOKEN`.
- **Makineler, Servisler, Saat_Okumalari, Bakim_Planlari, Bakim_Kayitlari:** machinery, created on first use; no money columns (see 12.1).
- **Senkron_Durumu:** result of each copy-vs-Sheet comparison: `zaman, sekme, sonuc, fark_sayisi, ornek_anahtar` (no cell values).
- **Supabase copy payloads:** `AYNA_SEKMELERI` (`ayna/AynaTanim.gs`) is the single whitelist of mirrored raw tabs and columns (computed and sensitive tabs: 13.1); `aynaSatirlari_(sekme)` builds `{anahtar, veri}` rows (dates as the same text Apps Script compares, `geometri` parsed or null, `sira` = row index). Never in a raw tab: `ic_not`, `telefon`, `token`, `kod`, `link`, `foto`, `not`, `ada`, `parsel`, `yonetici_eposta`, Kayitlar.
- **Bakim_Anlatimlari:** instructions and figure file ids per maintenance item (12.6). Manager only.
- **Is_Makineleri:** which driver used which machine on a job (12.4).
- **Makine_Belgeleri:** uploaded manuals per machine (12.2).
- **Is_Hizlari:** `is_turu`, `alt_tur`, `dekar_saat`, work speeds for the tractor hour estimate (12.5). Edited by hand.
- New columns are appended at the end only. Code finds columns with `BASLIKLAR` + `indexOf`. A live tab narrower than `BASLIKLAR` is widened on the first API request (`sekmeGenislikleriniGarantile_`, 1.6).

- **Timezone:** all times are the farm's (Europe/Istanbul), wherever the viewer is (owner 2026-12-11). The Sheet's own timezone must also be Europe/Istanbul (`ilkKurulum` sets it; it was Europe/Berlin until 2026-12-11 and existing instant cells were shifted then). Web code formats with `Arayuz.istanbulDamgasi` / `istanbulMs`, never device time.

## 2.3 Field import (`tarlalar/IceAktarTarlalar.gs`)
- Re-running the import keeps existing `tarla_id`s and never overwrites a hand-corrected `alan_da` or `yol_tarifi_url`.
- Dedupe: if the same (name, village, ada, parsel) appears more than once, keep the row that has a crop, skip the others and report them. This turned the expected 109 fields into **108** (≈1,127 da); `Kavak Erikli Trala-2` was an xFarm duplicate.
- `kaynak` values (`tarlalar/TarlaKaynak.gs`): blank/xfarm = imported; `uygulama` = drawn in the app (import never deletes these, `icAktarKorunacakSatirlar_`); `sinir` = imported but boundary edited in the app (import keeps the geometry).
- Renames survive re-import: matching is by `kaynak_ad || ad` (`icAktarDuzeltmeleriKoru_`).
- Crops follow the file: after a confirmation, the database replaces the `MAHSUL_PLANI_SEZONU` entries of every field the file gives a crop (second crops of that season are removed; later seasons stay). If the database call fails nothing is written. Raise the constant when a new season's plan is imported.
- 4 fields have no crop: `gultekinin mehmet bademin arkasi`, `kavak mehmet kazanin yer`, `kavak seralilarin yer`, `Kirlar Salih Yorgancinin Yer`. Doses are not auto-filled for them (see 4.2).

## 2.4 Products: recorded in the database (migration 042, `veri/GirdiYenile.gs`)
- The record is `public.girdiler` + `girdi_dozlari`; the owner edits name, unit, default dose per dekar and "Kullanımda" in Finans > Kalemler (9.17). The Sheet tab `Girdiler` is filled from there; hand edits are undone at night. The import from "Girdi Tablosu" is gone.
- `api.girdi_listesi` (service role only) sends exactly the seven tab columns, and only the categories Tohum, Gübre, Yaprak gübresi, İlaç, Herbisit, Fungisit, İnsektisit. No price, purchase or stock. "İlaç" is what "Harcama gir" gives a new pesticide.
- Refresh: (a) `ayna_nabiz` returns `girdi_ozet`, the list's fingerprint; `aynaKontrol` asks for the list only when it differs from Script Property `girdi_ozet`, then pushes the tab to the copy; (b) `is_olustur` / `is_guncelle` refresh once when a product is not in the tab (`isSecenekleriTaze_`); (c) every night in `gunlukMahsulYenile`; (d) menu "Girdileri yenile".
- An empty or incomplete answer never touches the tab (`girdiListesiGecerli_`).
- Jobs store the product **name**. On a rename the old name goes to `girdiler.eski_adlar` and stays in the list as an `aktif = Hayır` row with the same unit, so old jobs keep their unit and total. A real product with that name wins.
- A crop without a ready dose is sent as null and is a blank cell: 0 would count as a real dose in jobs.
- A new product is offered in the job form after the next five-minute check; menu "Girdileri yenile" is immediate. The refresh in (b) is for forms opened with an older list.
- The dose is only the value a new job starts with; different fields may get different doses (owner, 2026-12-23). Finished jobs are never recomputed from it. Finance also uses it to split a counted usage between crops (9.3).

## 2.5 Menu "Operasyon" (`veri/Menu.gs`)
- Submenu "Geçiş": 15.7. After the switch every menu item that writes to the Sheet only shows a notice.
Import fields · Refresh products (2.4) · New driver (`kullanicilar/Soforler.gs` `yeniSoforEkle`, shows the code once; the manager app does the same via `sofor_ekle`) · Renew driver code (`soforKoduYenile`) · Today's summary (info dialog, `isler/Ozet.gs` `bugununOzeti`).

## Known issues
- `tarlaSatiriniBul_` still matches by name; the rest of the code links by `tarla_id`.
- `getLastRow`-based tab reads are repeated in several files although `sayfaSatirlari_` exists.
