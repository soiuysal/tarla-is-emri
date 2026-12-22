# 3. Fields (tarla)

**Purpose:** Field geometry, identity, manager-side drawing/editing, and the manager-only field detail stored in Supabase.

**Door:** `tarlalar`

**Files:** `apps-script/tarlalar/Geometri.gs`, `tarlalar/TarlaKimlik.gs`, `tarlalar/TarlaKaynak.gs`, `tarlalar/EylemTarlalar.gs`, `tarlalar/EylemTarlaEkle.gs`, `tarlalar/EylemTarlaGuncelle.gs`, `tarlalar/EylemTarlaDuzenle.gs`, `isler/EylemTarlaIsleri.gs`; `web/js/tarlalar/tarla-ciz.js`, `tarlalar/tarla-veri.js`, `tarlalar/tarla-detay.js` (entry `TarlaDetay`, shared state `B`) with sections `tarla-detay-urun.js` (crop history/plan, tenure, cadastre), `tarla-detay-sinir.js` (map, boundary, name), `tarla-detay-kisiler.js` (contact, shareholders), `tarla-detay-isler.js` (jobs); parts load before the entry and `test/kapi-parcalari.test.js` checks every `B.x` is provided; `web/css/tarlalar.css` (measure, draw) and `tarlalar-yonetici.css` (sections "Tarla detay". Tests: `apps-script/test/geometri|tarla-ekle|tarla-guncelle|tarla-duzenle|tarla-isleri.test.js`, `test/tarla-detay-kadastro.test.js`.

**Depends on:** `Tarlalar` tab (2.2); Supabase tables `tarla_mahsul_gecmisi`, tarla detail and person tables (migrations 008, 012, 013, 014).

## 3.1 Geometry
- `geometriDogrula_`: a single ring, min/max vertex count, no self-intersection.
- Area and centroid are always computed **on the server** from geometry (`tarlaSatiriOlustur_`), never taken from the client.
- Basemap: Esri World Imagery (`harita.js`).

## 3.2 Identity & rename
- Work orders link to fields by `tarla_id`; the name is only a label.
- Name uniqueness is case-insensitive with Turkish casing (`tarlaAdiAnahtari_`).
- On the first rename, `kaynak_ad` keeps the source name (`tarlalar/EylemTarlaDuzenle.gs`, `tarlalar/TarlaKimlik.gs`) so imports still match.
- `tarlaDuzenleIsle_` calls `isEmriKodlariniDoldur_()` before renaming, then `flush()`.

## 3.3 Draw / add / edit (manager only)
- `tarla_ekle`: a field drawn in the app (`tarla-ciz.js`), `kaynak = uygulama`. Idempotent via `tarlaEkleOncekiSonuc_`.
- `tarla_guncelle`: only for `kaynak = uygulama` rows (otherwise `tarla_kaynakli`); allowed fields are in `TARLA_GUNCELLE_ALANLAR`.
- `tarla_duzenle`: changes the name and/or boundary of any field. A boundary edit on an imported field sets `kaynak = sinir`. It recomputes the area and totals of **open** work orders only; completed and cancelled ones keep the old area. A hand-entered `yol_tarifi_url` is kept.
- `tarla_isleri` (GET): the jobs of one field, through the `eylemDurum_` serializer.

## 3.4 Field detail (manager, Supabase)
- `tarla-detay.js` + `tarla-veri.js` read and write cadastre, crop history, tenure, shareholders, contact person and landowner (lease) in Supabase. `tarla-veri.js` is the **only** bridge to Supabase from the field screens.
- TC ID numbers exist only in the database: never in the Sheet, driver side, repo or weekly backup. UI masks them (`tcMaske`).
- These scripts are lazy-loaded by path from `uygulama/yonetici-ana.js` so driver files never mention Supabase (see 9.1).
- A shareholder has a fraction (`hisse`, free text) and a share area (`hisse_m2`), one row per person per field; for multi-parcel fields the m² is summed and the fraction left empty.
- Tenure card (owner, 2026-12-21): "Yönetim şekli" is collapsed by default (toggle like the cadastre card; closed row shows type and person count). Rent amounts are not shown or entered here: the add-owner and edit-person forms have no amount field, editing a person never touches `anlasilan_tutar`, and amounts are managed only in the finance Kira screen.
- Rent recipients (owner, 2026-12-21): for `icar`/`musterek` the card lists only people who are paid rent, no separate "owner" concept. Add form: person + optional share (`1/2`, `0.5`; empty = whole field). Share × field area becomes `kira_alani_da` of the new contract (`kiraEkle(..., alanDa)`); shares of active contracts may not sum above 1. The share is stored in `kira_tarlalari.hisse_orani` and shown from it (not derived from the area); the person edit form has a share field that updates `hisse_orani` and `kira_alani_da` together (`kiraPayDegistir`).
- Shareholder form: typing the share (`1/4`, `0.25`, `0,25`) fills the m² field as share × saved tapu alanı (`hisseOrani` in `tarla-detay-kisiler.js`); nothing is filled when the tapu area is empty, and a hand-typed m² is never overwritten.
- Title-deed co-owners are persons of type `hissedar`: grouped last in the field-detail pickers and hidden from the purchase and sale pickers.
- A field's cadastre areas are sums over its parcels. `tapu_alani_m2` comes from the land registry query, `kullanilan_alan_m2` from the ÇKS declaration.
- The finance panels load together with the job list (`tarla_isleri`), not after it. Only the cadastre form may wait: with a finance row it is drawn at once from that row; without one it stays "Yükleniyor…" (no form, no Kaydet) until the job list has brought the Sheet's ada/parsel, so an empty cadastre cannot be saved by accident. The gate is in `kadastroCiz` itself, so every caller obeys it. If the job list fails, the form opens without the Sheet's values. Late answers are ignored once another field, or the same field again, is opened.
- Once a cadastre row exists it overrides the Sheet's ada/parsel on this screen.
- Multi-parcel fields list every parcel number joined by "-" (no ranges). With several adas, `parsel` is grouped per ada ("124/…, 259/…"), except a single parcel per ada, which is just "31-7" with ada "175-176".

## 3.6 Tarlalarım screen (manager)
- Menu row "Tarlalarım" (`#tarlalar`), `tarlalar/yonetici-tarlalar.js`; pure helpers `tarla-liste-yardimci.js` (`test/tarla-liste.test.js`); styles `css/tarlalar-liste.css`; loading in `uygulama/yonetici-tarla-bag.js`.
- Table (default) or card view; the table needs no map tiles.
- Filters: Sezon, Mahsul, Köy, Yönetim (today's value, needs database login), "Bekleyen işler" (no completed job of that type in the season; switched off if the job list cannot be read).
- "Tümünü seç" adds the visible fields; selection survives filter changes and hidden ones are counted. "Haritada gör" opens Select mode with them.
- "Ürün planla" / "İş oluştur" are the shared forms `isler/toplu-formlar.js`; they warn when a field already has an open job of that type.
- Design: `docs/superpowers/specs/2026-12-19-tarlalarim-ekrani-design.md`. Contract-farming filter waits for finance sales contracts.
- Card view (owner, 2026-12-20): each card shows the field on satellite imagery (`TarlaListeYardimci.uydu`: up to four Esri tiles placed by CSS plus an SVG outline, no Leaflet instance, `loading="lazy"`), crop badge on the image, one Esri attribution line under the grid. Without geometry or network the box stays grey.

## Known issues
- Field detail: if the job list (`tarla_isleri`) fails and the field has no finance cadastre row, the cadastre form opens with empty ada/parsel and can be saved that way.
- The Sheet turns a parcel list like "2-3" into a date unless the cell is plain text; a re-import or hand edit can reintroduce this.

## 3.5 Crop plan (Select mode, see 6.3)
- `tarla_mahsul_gecmisi` is the only crop record: at most 3 consecutive crops per year (`sira`), each with a sowing date `ekim_tarihi`.
- Current crop = latest sowing date that is today or earlier (Istanbul). An entry without a date is a plan. The date is required for the current season (`Arayuz.ekimTarihiKontrol`).
- A database trigger keeps `tarlalar.mahsul` (finance) current (migration 015). The Sheet's `mahsul` (map, default doses) is a copy written by `mahsul_yenile` after every save and by a nightly trigger (`tarlalar/MahsulYenile.gs`, menu "Gunluk mahsul guncellemesini kur").
- Finance uses one current crop per field; it does not split costs between consecutive crops of a season.

## Design history
`docs/superpowers/specs/2026-12-06-yonetici-tarla-yonetimi-design.md`, `2026-12-09-tarla-detay-kisiler-sinir-design.md`, `2026-12-09-toplu-secim-ve-faaliyetler-design.md`; plan `docs/superpowers/plans/2026-12-06-yonetici-tarla-yonetimi.md`.
