# 14. ÇKS preparation

**Purpose:** the manager builds the season's ÇKS beyan list (official form "B- Arazi Bilgileri") and the çıkarma/ekleme dilekçes from the app's own parcels and crop plan, as Excel or print/PDF. Generic: no İlçe Tarım input needed.

**Door:** `cks`

**Files:** `finans/supabase/migrations/038_cks.sql` (`cks_hazirla`, `cks_beyan_kaydet`, tables `cks_beyanlari`, `cks_urun_adlari`, `cks_ayarlari`, ÇKS columns on `tarla_kadastro`), `web/js/cks/cks-ekran.js` (screen), `cks-cikti.js` (form and dilekçe HTML, Excel rows), `cks-xlsx.js` (stored-ZIP .xlsx writer), `web/css/cks-yonetici.css` (screen + print), data calls in `web/js/tarlalar/tarla-veri.js` (`cksHazirla`, `cksBeyanKaydet`, `cksAyarGetir`, `cksAyarKaydet`). Tests: `finans/test/tarlalar/038_cks.test.mjs`, `test/cks-cikti.test.js`, `test/cks-ekran.test.js`.

**Depends on:** 3.4 (parcels in `tarla_kadastro`, crops in `tarla_mahsul_gecmisi`), 6 (manager shell), 9 (Supabase, `yonetici_mi()`).

## 14.1 Opening
- "ÇKS hazırla" button in the Tarlalarım top row → `Kabuk.git('cks')`. The screen is registered in `yonetici-menu.js` with `gorunur: false` (no drawer row); back returns to Tarlalarım. Scripts and the stylesheet load on first open (`yonetici-ana.js` bag `cks`), never in `index.html` or `sw.js`.
- Season select: last, current and next season (`Arayuz.sezonYili`); "2027 beyanı" = crops with `yil` 2027.

## 14.2 Rule (backend, `cks_hazirla(p_yil)`)
- A tarla is sown when it has a sira-1 crop for the year. Each of its parcels gets a `durum`:
  - `girmez` with `uyari`: mera (`tapu_cinsi` contains "mera"; owner: mera never goes into the beyan), empty ada or parsel, empty kullanılan alan. A sown tarla with no parcel gives one `girmez` row ("Ada/parsel girilmemiş").
  - otherwise `beyan`; `ekle` when a previous saved beyan exists and has no parcel with the same key.
- `cikar`: a parcel of the previous saved beyan that is not declared this year (not sown, or now mera). A parcel left out only for missing data is not çıkar.
- Previous = the latest `cks_beyanlari.yil` below `p_yil`. None → no ekle/çıkar, the screen says there is nothing to compare with.
- Key `cks_anahtar(koy, mahalle, ada, parsel)`: Turkish letters folded, lower case, spaces collapsed, no spaces around `/` and `-`.
- Ürün: `cks_urun_adlari` name of sira 1, plus " + NAME (2. ürün)" for sira 2; no name → upper-cased crop name and an `uyari`. Ekim tarihi only when not after today (Istanbul).
- Tasarruf şekli: the parcel's `tasarruf_sekli`, else from `yonetim_turu` (kendi_yeri "Kendi Malı", icar "Kira", musterek "Taahhütname").
- `cks_beyan_kaydet(p_yil)` replaces that year's `cks_beyanlari` with its beyan + ekle rows ("Beyanı kaydet", after confirm). Next season compares with it.

## 14.3 Outputs
- Excel (`CKS-<yıl>-beyan.xlsx`): one sheet per köy/mahalle in form B layout (header, 23 columns, Toplam, closing statement), plus "Çıkarılacaklar" / "Eklenecekler" sheets for the ticked dilekçe rows.
- Yazdır / PDF: the beyan prints A4 landscape, a dilekçe A4 portrait (`#cks-yazdir` box shown only in `@media print`). Dilekçe layout follows the 20.11.2026 iptal dilekçesi: date, makam, Konu, intro sentence, table, TOPLAM, optional "Ek açıklama", signature block.
- Areas: form "da" and "m²" columns = floor(m²/1000) and the remainder; "Kullanılan alan" = `kullanilan_alan_m2`; the farmer's own "Kullanılan Alan" column prints empty.
- Dilekçe rows have checkboxes (default ticked) and a free-text box; neither is saved.
- "Dilekçe ve form bilgileri" (il, ilçe, makam, çiftçi adı, adres) is one row in `cks_ayarlari`.

## 14.4 Privacy
- Manager only: RLS `yonetici_mi()` on the new tables; the functions are security invoker.
- **TC never printed or stored here**: "Arazi Sahibinin TC / Vergi No" and the dilekçe's T.C. Kimlik No are empty/dotted for handwriting.
- `web/js/cks/` files never name the finance folder or the database (`finans/test/gizlilik.test.mjs`); data only through `TarlaVeri`.

## Known issues
- One ÇKS name per crop for the whole farm; planned: use type per tarla per year (roadmap). `cks_urun_adlari` has no edit screen (seeded: Buğday, Ayçiçeği, Kanola, Domates; Arpa → "ARPA / YEMLİK" added on live by the owner's answer, 2026-12-23; a new crop is added with SQL until then).
- The crop is per tarla: a tarla that is only partly worked declares all its non-mera parcels (split the tarla or clear the parcel's kullanılan alan).
- Parcel ÇKS fields (tarım parsel no, pay/payda, sulu, tasarruf, contract dates) have no form yet; filled once from the 2027 beyan.
- Taahhütname (EK-5), kira sözleşmesi (EK-4) and expiry reminders: next slice.
- A parcel worked by the farm but declared in someone else's ÇKS (owner, 2026-12-23: Kırlar Akşit 189/119) has no flag; today it stays out only because its kullanılan alan is empty. Planned: a "ÇKS'ye dahil" switch in the parcel form.
- The saved 2027 beyan keeps what was declared (215/219 Kolza, then Arpa sown after the kanola failed; 2. ürün domates on 205/78, 205/79, 206/3 left in on purpose). The compare uses only the parcel key, so a crop change gives no dilekçe.

## Design history
- `docs/superpowers/specs/2026-12-22-cks-hazirla-design.md`, `plans/2026-12-22-cks-hazirla.md`; parcels: `specs/2026-12-22-coklu-parsel-design.md`.
