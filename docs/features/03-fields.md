# 3. Fields (tarla)

**Purpose:** Field geometry, identity, manager-side drawing/editing, and the manager-only field detail stored in Supabase.

**Door:** `tarlalar`

**Files:** `apps-script/tarlalar/Geometri.gs`, `tarlalar/TarlaKimlik.gs`, `tarlalar/TarlaKaynak.gs`, `tarlalar/EylemTarlalar.gs`, `tarlalar/EylemTarlaEkle.gs`, `tarlalar/EylemTarlaGuncelle.gs`, `tarlalar/EylemTarlaDuzenle.gs`, `isler/EylemTarlaIsleri.gs`; `web/js/tarlalar/tarla-ciz.js`, `tarlalar/tarla-veri.js`, `tarlalar/tarla-detay.js` (entry `TarlaDetay`, shared state `B`) with sections `tarla-detay-urun.js` (crop history/plan, cadastre), `tarla-detay-yonetim.js` (tenure, rent recipients), `tarla-detay-sinir.js` (map, boundary, name), `tarla-detay-kisiler.js` (contact, shareholders), `tarla-detay-isler.js` (jobs); parts load before the entry and `test/kapi-parcalari.test.js` checks every `B.x` is provided; `web/css/tarlalar.css` (measure, draw) and `tarlalar-yonetici.css` (sections "Tarla detay". Tests: `apps-script/test/geometri|tarla-ekle|tarla-guncelle|tarla-duzenle|tarla-isleri.test.js`, `test/tarla-detay-kadastro.test.js`, `test/tarla-detay-yonetim.test.js`.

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
- In `vt` mode (15): `ada`/`parsel` typed here go to `public.tarla_kadastro` (a field with several parcels answers `parsel_coklu`: edit them in the field card). The internal note and hiding or showing a field are edited in the app (`tarla_ek`).
- `tarla_ekle`: a field drawn in the app (`tarla-ciz.js`), `kaynak = uygulama`. Idempotent via `tarlaEkleOncekiSonuc_`.
- `tarla_guncelle`: only for `kaynak = uygulama` rows (otherwise `tarla_kaynakli`); allowed fields are in `TARLA_GUNCELLE_ALANLAR`.
- `tarla_duzenle`: changes the name and/or boundary of any field. A boundary edit on an imported field sets `kaynak = sinir`. It recomputes the area and totals of **open** work orders only; completed and cancelled ones keep the old area. A hand-entered `yol_tarifi_url` is kept.
- `tarla_isleri` (GET): the jobs of one field, through the `eylemDurum_` serializer.

## 3.4 Field detail (manager, Supabase)
- `tarla-detay.js` + `tarla-veri.js` read and write cadastre, crop history, tenure, shareholders, contact person and landowner (lease) in Supabase. `tarla-veri.js` is the **only** bridge to Supabase from the field screens.
- TC ID numbers exist only in the database: never in the Sheet, driver side, repo or daily backup. UI masks them (`tcMaske`).
- These scripts are lazy-loaded by path from `uygulama/yonetici-ana.js` so driver files never mention Supabase (see 9.1).
- A shareholder has a fraction (`hisse`, free text) and a share area (`hisse_m2`), one row per person per field; for multi-parcel fields the m² is summed and the fraction left empty. The list holds only the people whose shares the farm works (owner, 2026-12-23): they print on the EK-5 taahhütname (14.5).
- Tenure card (owner, 2026-12-21): "Yönetim şekli" is collapsed by default (toggle like the cadastre card; closed row shows type and person count). Rent amounts are not shown or entered here: the add-owner and edit-person forms have no amount field, editing a person never touches `anlasilan_tutar`, and amounts are managed only in the finance Kira screen.
- Contact card (owner, 2026-12-22): "İletişim kişisi" is collapsed by default too; the closed row shows the person's name or "Eklenmemiş" (`acilirKart` in `tarla-detay.js`).
- Person cards (contact, rent recipient, shareholder): "Düzenle" and the remove button ("Bu tarladan kaldır", "Sözleşmeyi iptal et", "Hissedarlıktan çıkar") sit side by side in `.td-dugmeler` (`kisiKartiHtml(k, alt, ekDugme)`).
- Rent recipients (owner, 2026-12-23; replaces the per-season list of 12-21): for `icar`/`musterek` the card lists the people paid rent, from the field's standing record `tarla_kira_alicilari` (no season; 9.8). Person + optional share (`1/2`, `0.5`; empty = whole field); title-deed shares are not used. `TarlaVeri.aliciEkle/aliciDegistir/aliciCikar` call the database functions of migration 039, which also update this season's contract, and return `simdi` or `yeni_sezon`.
- If this season's contract already has a payment, a change made on the card starts next season: the card shows "Bu sezon: … (ödeme yapıldı)" and marks the new person "Yeni sezondan itibaren" (`TarlaVeri.kiraBilgisi`).
- "Bu tarladan çıkar" removes only this field from the person's contract. Switching to "Kendi yeri"/"Seçilmedi" with payees asks first, then removes them.
- Shareholder form: typing the share (`1/4`, `0.25`, `0,25`) fills the m² field as share × the sum of the saved parcels' tapu alanı (`hisseOrani` in `tarla-detay-kisiler.js`, `TarlaDetayUrun.toplamTapu`); nothing is filled when the tapu area is empty, and a hand-typed m² is never overwritten.
- Title-deed co-owners are persons of type `hissedar`: grouped last in the field-detail pickers and hidden from the purchase and sale pickers.
- Tapu cinsi (owner, 2026-12-22): picked from a fixed list per parcel (`TAPU_CINSLERI` in `tarla-detay-urun.js`); "Diğer" opens a free-text box. Stored as plain text in `tapu_cinsi`; an existing value matching the list ignoring case is shown as the list entry, any other value opens as "Diğer".
- Job rows show each input as total and dose per decare, e.g. "Enforcer 4 L (0,3 L/da)"; no dose → name only (`tarla-detay-isler.js`, test `test/tarla-detay-isler.test.js`).
- The finance panels load together with the job list (`tarla_isleri`), not after it. Only the cadastre form may wait: with a saved parcel it is drawn at once; without one it stays "Yükleniyor…" (no form, no Kaydet) until the job list has brought the Sheet's ada/parsel. The gate is in `kadastroCiz` itself, so every caller obeys it. If the job list fails, the form opens without the Sheet's values. Late answers are ignored once another field, or the same field again, is opened.
- Parcels (owner, 2026-12-22, migration 037): a field has 0..n rows in `tarla_kadastro`, one per title deed (spec `2026-12-22-coklu-parsel-design.md`). Each parcel form: ilçe, köy, mahalle, ada, parsel, tapu cinsi, not, hisseli mi, tapu alanı, kullanılan alan. `pafta` and `belge_baglantisi` stay in the table but are not shown. Shareholders stay per field.
- "Tapunun tamamı" checkbox (not stored): shown ticked when both areas exist and differ by less than 1 m², and on a new parcel. Ticked → kullanılan alan is locked and follows tapu alanı, saved equal to it. It answers the EK-5 "whole parcel" question (no shareholders listed).
- "+ Parsel ekle" adds a form with ilçe/köy/mahalle copied from the first parcel. One "Kaydet" saves all forms (`TarlaVeri.parselleriKaydet`: update by id, then all new ones in one insert, so a retry after a failed save never writes a parcel twice); a new form needs ada and parsel. "Parseli sil" asks first and deletes at once (`parselSil`); an unsaved form is just removed.
- Collapsed row (`TarlaDetayUrun.parselOzeti`): one parcel → place, ada, parsel; several → "N parsel · ada/parsel, … · toplam X da" (sum of kullanılan alan); then the shareholder count.
- `tapu_alani_m2` comes from the land registry query, `kullanilan_alan_m2` from the ÇKS declaration.
- Once a parcel row exists it overrides the Sheet's ada/parsel on this screen; without one, the Sheet values prefill a single form.
- ÇKS columns on a parcel (migration 038: `tarim_parsel_no`, `pay`, `payda`, `sulu`, `tasarruf_sekli`, `sozlesme_baslangic`, `sozlesme_bitis`) feed the ÇKS beyan (14); not shown in the parcel form yet.
- Legacy: 11 fields still hold several parcels in one text row (numbers joined by "-", grouped per ada as "124/…, 259/…"); they are to be split into one row per parcel from the 2027 ÇKS beyan.

## 3.6 Tarlalarım screen (manager)
- Menu row "Tarlalarım" (`#tarlalar`), `tarlalar/yonetici-tarlalar.js`; pure helpers `tarla-liste-yardimci.js` (`test/tarla-liste.test.js`); styles `css/tarlalar-liste.css`; loading in `uygulama/yonetici-tarla-bag.js`.
- Table (default) or card view; the table needs no map tiles.
- "ÇKS hazırla" button at the end of the top row opens the ÇKS screen (`#cks`, doc 14).
- Filters: Sezon, Mahsul, Köy, Yönetim (today's value, needs database login), "Bekleyen işler" (no completed job of that type in the season; switched off if the job list cannot be read).
- "Tümünü seç" adds the visible fields; selection survives filter changes and hidden ones are counted. "Haritada gör" opens Select mode with them.
- "Ürün planla" / "İş oluştur" are the shared forms `isler/toplu-formlar.js`; they warn when a field already has an open job of that type.
- Design: `docs/superpowers/specs/2026-12-19-tarlalarim-ekrani-design.md`. Contract-farming filter waits for finance sales contracts.
- Card view (owner, 2026-12-20): each card shows the field on satellite imagery (`TarlaListeYardimci.uydu`: up to four Esri tiles placed by CSS plus an SVG outline, no Leaflet instance, `loading="lazy"`), crop badge on the image, one Esri attribution line under the grid. Without geometry or network the box stays grey.

## Known issues
- The Sheet turns a parcel list like "2-3" into a date unless the cell is plain text; a re-import or hand edit can reintroduce this.

## 3.5 Crop plan (Select mode, see 6.3)
- `tarla_mahsul_gecmisi` is the only crop record: at most 3 consecutive crops per year (`sira`), each with a sowing date `ekim_tarihi`.
- Current crop = latest sowing date that is today or earlier (Istanbul). An entry without a date is a plan. The date is required for the current season (`Arayuz.ekimTarihiKontrol`).
- A database trigger keeps `tarlalar.mahsul` (finance) current (migration 015). The Sheet's `mahsul` (map, default doses) is a copy written by `mahsul_yenile` after every save and by a nightly trigger (`tarlalar/MahsulYenile.gs`, menu "Gunluk mahsul guncellemesini kur").
- Finance uses one current crop per field; it does not split costs between consecutive crops of a season.

## Design history
`docs/superpowers/specs/2026-12-06-yonetici-tarla-yonetimi-design.md`, `2026-12-09-tarla-detay-kisiler-sinir-design.md`, `2026-12-09-toplu-secim-ve-faaliyetler-design.md`; plan `docs/superpowers/plans/2026-12-06-yonetici-tarla-yonetimi.md`.
