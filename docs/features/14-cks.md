# 14. ÇKS preparation

**Purpose:** the manager builds the season's ÇKS beyan list (official form "B- Arazi Bilgileri") and the çıkarma/ekleme dilekçes from the app's own parcels and crop plan, as Excel or print/PDF, and renews and prints the EK-5 taahhütnames. Generic: no İlçe Tarım input needed.

**Door:** `cks`

**Files:** `finans/supabase/migrations/038_cks.sql` (`cks_hazirla`, `cks_beyan_kaydet`, tables `cks_beyanlari`, `cks_urun_adlari`, `cks_ayarlari`, ÇKS columns on `tarla_kadastro`), `040_cks_taahhut.sql` (`cks_taahhut_satirlari`, `cks_belge_yenile`, `cks_ayarlari.ciftci_muhatap_id`), `web/js/cks/cks-ekran.js` (screen), `cks-cikti.js` (form and dilekçe HTML, Excel rows), `cks-xlsx.js` (stored-ZIP .xlsx writer), `cks-taahhut.js` (taahhütname states, pages, EK-5 HTML), `cks-taahhut-ekran.js` (taahhütname section), `web/css/cks-yonetici.css` (screen + print), data calls in `web/js/tarlalar/tarla-veri.js` (`cksHazirla`, `cksBeyanKaydet`, `cksAyarGetir`, `cksAyarKaydet`, `cksTaahhutSatirlari`, `cksBelgeYenile`, `cksKisiler`). Tests: `finans/test/tarlalar/038_cks.test.mjs`, `040_cks_taahhut.test.mjs`, `test/cks-cikti.test.js`, `test/cks-ekran.test.js`, `test/cks-taahhut.test.js`.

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
- "Dilekçe ve form bilgileri" (il, ilçe, makam, çiftçi adı, adres, taahhüt eden çiftçi = a person card) is one row in `cks_ayarlari`.

## 14.4 Privacy
- Manager only: RLS `yonetici_mi()` on the new tables; the functions are security invoker. Rent payees come through `tarla_kira_alicilari` RLS (`finans_kapisi(..., 'finans.kira')`); without that access the list simply has no payees.
- Beyan and dilekçes: **TC never printed**; "Arazi Sahibinin TC / Vergi No" and the dilekçe's T.C. Kimlik No are empty/dotted for handwriting.
- Taahhütname (owner, 2026-12-23): shareholders' names and TC and the farmer's TC are printed. They are read from the database into memory and put only into the print box, cleared on `afterprint`; never stored in localStorage, the device cache (sw.js skips requests with auth headers), the repo, docs or logs.

## 14.5 Taahhütname and kira documents
- Section "Taahhütname ve kira sözleşmeleri" in the ÇKS screen. Rows: `cks_taahhut_satirlari(p_yil)` = beyan/ekle parcels of `cks_hazirla` whose tasarruf is "Taahhütname" or "Kira", with the field's shareholders (`ad, tc, hisse, hisse_m2`), active rent payees and the field's parcel count. Dates stay on the parcel (approach A).
- State (`CksTaahhut.durum`): "Geçerli" when start < 31.08 of the season year ≤ end; "Yenilenmeli" otherwise; "Belgesi yok" without dates. Yenilenmeli and Belgesi yok rows start ticked.
- "Seçilenleri yenile": type (Taahhütname max 5 years, Kira sözleşmesi max 10), start (default 01.10 of the year before the season), years; end = start + years − 1 day. Suggestion: Kira when the parcel has ≤1 shareholder and is used whole. Confirm, then `cks_belge_yenile(ids, tur, baslangic, bitis)` writes `tasarruf_sekli` and the dates on exactly those parcels (refuses empty list, other types, end ≤ start, taahhütname over 5 years, unknown or not-allowed ids).
- Evet/Hayır: Evet when kullanılan and tapu alanı differ by less than 1 m² (one row per parcel, hisse = parcel area, no names). Hayır: one row per shareholder of the field with their `hisse_m2`; parcel cells only on the parcel's first row, parcel area on every row.
- Shareholders (owner, 2026-12-23): a field's shareholder list holds only the people whose shares the farm works; others are deleted from the card. No extra flag.
- "Taahhütnameleri yazdır": ticked Taahhütname rows with dates and tapu alanı (a Hayır parcel of a field with more than one non-mera parcel is not printed: its shareholders belong to the whole field), A4 portrait, one EK-5 per page, 14 rows. Pages split by muhtarlık → Evet/Hayır → period → person: Evet groups by rent payees, else shareholder names, else field name; Hayır parcels that share a shareholder (same person card, not just the same name) go on one page while ≤14 rows; a parcel over 14 rows continues on the next page with its parcel cells repeated. Muhtar line "<Mahalle> Mahalle Muhtarı", else "<Köy> Köy Muhtarı". Names print with the surname in capitals. Before printing, a toast says how many ticked rows are skipped; if a printed period does not cover the season, a confirm asks first. After a renewal the whole screen (beyan too) is prepared again.
- "Taahhütname: kontrol et" (warnings, printing still allowed): no tapu alanı (not printed), no shareholder, shares ≠ used area by more than 1 %, shareholder without TC or m², Hayır parcel on a multi-parcel field, farmer not picked.
- `web/js/cks/` files never name the finance folder or the database (`finans/test/gizlilik.test.mjs`); data only through `TarlaVeri`.

## Known issues
- One ÇKS name per crop for the whole farm; planned: use type per tarla per year (roadmap). `cks_urun_adlari` has no edit screen (seeded: Buğday, Ayçiçeği, Kanola, Domates; Arpa → "ARPA / YEMLİK" added on live by the owner's answer, 2026-12-23; a new crop is added with SQL until then).
- The crop is per tarla: a tarla that is only partly worked declares all its non-mera parcels (split the tarla or clear the parcel's kullanılan alan).
- Parcel ÇKS fields (tarım parsel no, pay/payda, sulu, tasarruf, contract dates) have no form yet; filled once from the 2027 beyan.
- Kira sözleşmesi (EK-4) printing and expiry reminders: next slice. Shareholders are per field, so a partial parcel of a multi-parcel field gets no printed taahhütname (warning shown; prepare by hand).
- List rows are in database order, not by muhtarlık/person; shareholder names sort in byte order (Ç, Ş after Z).
- A parcel worked by the farm but declared in someone else's ÇKS (owner, 2026-12-23: Kırlar Akşit 189/119) has no flag; today it stays out only because its kullanılan alan is empty. Planned: a "ÇKS'ye dahil" switch in the parcel form.
- The saved 2027 beyan keeps what was declared (215/219 Kolza, then Arpa sown after the kanola failed; 2. ürün domates on 205/78, 205/79, 206/3 left in on purpose). The compare uses only the parcel key, so a crop change gives no dilekçe.

## Design history
- `docs/superpowers/specs/2026-12-22-cks-hazirla-design.md`, `plans/2026-12-22-cks-hazirla.md`; parcels: `specs/2026-12-22-coklu-parsel-design.md`; taahhütname: `specs/2026-12-23-taahhutname-design.md`, `plans/2026-12-23-taahhutname.md`.
