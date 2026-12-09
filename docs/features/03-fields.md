# 3. Fields (tarla)

**Purpose:** Field geometry, identity, manager-side drawing/editing, and the manager-only field detail stored in Supabase.

**Files:** `apps-script/Geometri.gs`, `TarlaKimlik.gs`, `TarlaKaynak.gs`, `EylemTarlalar.gs`, `EylemTarlaEkle.gs`, `EylemTarlaGuncelle.gs`, `EylemTarlaDuzenle.gs`, `EylemTarlaIsleri.gs`; `web/js/tarla-ciz.js`, `tarla-veri.js`, `tarla-detay.js`; `web/css/style.css` sections "Yeni tarla cizme" and "Tarla detay". Tests: `apps-script/test/geometri|tarla-ekle|tarla-guncelle|tarla-duzenle|tarla-isleri.test.js`.

**Depends on:** `Tarlalar` tab (2.2); Supabase tables `tarla_mahsul_gecmisi`, tarla detail and person tables (migrations 008, 012, 013).

## 3.1 Geometry
- `geometriDogrula_`: a single ring, min/max vertex count, no self-intersection.
- Area and centroid are always computed **on the server** from geometry (`tarlaSatiriOlustur_`), never taken from the client.
- Basemap: Esri World Imagery (`harita.js`).

## 3.2 Identity & rename
- Work orders link to fields by `tarla_id`; the name is only a label.
- Name uniqueness is case-insensitive with Turkish casing (`tarlaAdiAnahtari_`).
- On the first rename, `kaynak_ad` keeps the source name (`EylemTarlaDuzenle.gs`, `TarlaKimlik.gs`) so imports still match.
- `tarlaDuzenleIsle_` calls `isEmriKodlariniDoldur_()` before renaming, then `flush()`.

## 3.3 Draw / add / edit (manager only)
- `tarla_ekle`: a field drawn in the app (`tarla-ciz.js`), `kaynak = uygulama`. Idempotent via `tarlaEkleOncekiSonuc_`.
- `tarla_guncelle`: only for `kaynak = uygulama` rows (otherwise `tarla_kaynakli`); allowed fields are in `TARLA_GUNCELLE_ALANLAR`.
- `tarla_duzenle`: changes the name and/or boundary of any field. A boundary edit on an imported field sets `kaynak = sinir`. It recomputes the area and totals of **open** work orders only; completed and cancelled ones keep the old area. A hand-entered `yol_tarifi_url` is kept.
- `tarla_isleri` (GET): the jobs of one field, through the `eylemDurum_` serializer.

## 3.4 Field detail (manager, Supabase)
- `tarla-detay.js` + `tarla-veri.js` read and write cadastre, crop history, tenure, shareholders, contact person and landowner (lease) in Supabase. `tarla-veri.js` is the **only** bridge to Supabase from the field screens.
- TC ID numbers exist only in the database: never in the Sheet, driver side, repo or weekly backup. UI masks them (`tcMaske`).
- These scripts are lazy-loaded by path from `app.js` so driver files never mention Supabase (see 9.1).

## 3.5 Crop plan (Select mode, see 6.3)
- Written to `tarla_mahsul_gecmisi`: at most 3 consecutive crops per year (`sira`). The 1st crop of the current season is **not** written here; it still comes from Mahsul Planı via the Sheet.
- Before the September sowing, next year's plan must be copied into the Sheet's `mahsul` (map colours and default doses read it). Not automated yet.

## Design history
`docs/superpowers/specs/2026-12-06-yonetici-tarla-yonetimi-design.md`, `2026-12-09-tarla-detay-kisiler-sinir-design.md`, `2026-12-09-toplu-secim-ve-faaliyetler-design.md`; plan `docs/superpowers/plans/2026-12-06-yonetici-tarla-yonetimi.md`.
