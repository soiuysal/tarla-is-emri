# 9. Finance (manager only, v2)

**Purpose:** The owner's purchase/payment ledger, input price history, inventory, rent, loans, sales and crop cost. Completely separate from the driver app.

**Door:** `finans`

**Files:** `web/finans.html` (`noindex`), `web/js/finans/*` (ES modules; `uygulama.js` lazy-loads `ekran-*.js`; DB access only in `veri.js`), sub-door folders `web/js/finans/{ortak,defter,rapor}/`, `web/css/finans.css`, `finans-ortak.css`, `finans-defter.css`, `finans-rapor.css`, `finans/supabase/migrations/001…013` and `020…031`, `finans/supabase/onarim/turkce_onar.sql`, `finans/test/*`, `apps-script/finans/YedekFinans.gs` (+ `test/yedek.test.js`). Setup: `finans/README.md`.

## 9.1 Isolation & privacy test
- Finance data lives **only** in Supabase and never reaches the driver API, `index.html` or driver JS.
- `finans/test/gizlilik.test.mjs` enforces:
  1. "finans"/"supabase" do not appear in `web/sw.js`, any `web/*.html` except `finans.html`, or any `web/js/*.js`, except the manager bridges `tarla-veri.js`, `tarla-detay.js`, `tarla-detay-urun.js`, `yonetici-secim.js`, `yonetici-menu.js` (`YONETICI_KOPRULERI`), which must not be referenced by `index.html` or `sw.js`. New files are scanned automatically.
  2. No `service_role` JWT in tracked or untracked files (`docs/` excluded).
  3. `finans/seed` tracks only its `.gitignore`.
  4. In `.gs` files `SUPABASE_SERVICE_KEY` appears only inside `getProperty(...)`.
  5. The driver bundle (scripts in `index.html`, `sw.js`) never names a bridge path, `js/finans/` or a dynamic `import(`; bridges are loaded only by files outside the driver bundle; lazy load paths are literal, never concatenated (door "Privacy rings", `docs/features/README.md`).
- `test/sw.test.js` pins the service worker rule: requests with an `authorization` or `apikey` header (all database calls) and `script.google.com` are never intercepted or cached.
- `tarlalar.mahsul` is derived from `tarla_mahsul_gecmisi` by a trigger (migration 015, see 3.5); do not write it directly.

## 9.2 Schema & RLS
- Supabase Postgres (Frankfurt, free plan). Migrations are numbered and append-only.
- Same project also holds the operational read copy (since migrations 017–019): schema `isletme` (copy tables, farms, people, memberships; not exposed to PostgREST) and schema `api` (read and push functions; the only schema added to "Exposed schemas"). See 13. Finance tables stay in `public`, untouched by these migrations, and `isletme` tables are not in `YEDEK_TABLOLARI_` (the Sheet is the record).
- RLS (`007_rls.sql`): every table allows only `yonetici_mi()` (users in `yoneticiler`). No DELETE grant except on `kullanim_dagitimlari`. Sign-up is closed; login is passwordless e-mail link.
- The anon key in `web/js/finans/ayar.js` is not secret (protection is RLS). The `service_role` key lives only in Apps Script Script Properties (backup). Never in the repo, chat or `ayar.js`.

## 9.3 Cost model (three layers, no double counting)
1. Goods cost: weighted average, VAT included.
2. Payment-term interest: purchase date → due date, fixed, on the purchase total.
3. Opportunity cost of money: payment day → crop sale, at the rate valid on the payment day (`paranin-maliyeti.js`).
- Unused stock is not charged to the crop; it is shown as "stokta bekleyen para".

## 9.4 Navigation
- Shell `web/js/finans/ortak/kabuk.js` (`basla`, `yenile`, table `EKRANLAR`); `uygulama.js` only imports and calls `basla`. Hash routes `#<kod>`; unknown hash opens the home screen `durum`. Old bookmarks are redirected before routing (`YONLENDIR`, `history.replaceState`, so Back does not bounce): `#ozet` → `#durum`, `#odemeler` → `#nakit`. The old Özet and Ödemeler screens (and `veri.js` `borcYaslandirma`, `borcluAlimlariListele`) are removed; the SQL `borc_yaslandirma` stays (append-only migrations).
- Bottom bar: Durum, Nakit, Cari, Paneller (`aria-current`; a panel screen marks "Paneller"). "Paneller" lists the old screens grouped: Stok (Alımlar, Girdiler, Envanter), Kira, Satış ve destek (Satışlar), Kredi, Kâr-zarar (Maliyet).
- Durum, Nakit and Cari load `rapor/ekran-*.js`; until they exist the shell shows "Bu ekran henüz hazır değil.".
- "+ Kaydet" (bottom right) lazy-loads `defter/kaydet.js` and calls `kaydetAc({}, yenile)`; if the module is missing it shows "Bu bölüm henüz hazır değil.".
- Header: back link, screen name, season select, "Çıkış". Styles: `css/finans-ortak.css` (shell, buttons, legacy `.dugme*`), `finans-rapor.css`, `finans-defter.css`; all colours from `tema.css`.
- `ortak/ui.js` `onayIste(mesaj, evetMetni)` is the confirm dialog (no `window.confirm`).

## 9.5 Backup (`finans/YedekFinans.gs`)
- Weekly, Sunday 03:00 (`onWeekDay(SUNDAY).atHour(3)`); reads everything before writing anything; aborts if the total row count drops below 50% of the previous backup; strips `tc_no`; keeps 4 copies.
- Table list `YEDEK_TABLOLARI_` must be updated when a table is added.
- Ledger payment tables `kredi_odemeleri` and `satis_tahsilatlari` are in the list (added with the single-ledger slice 1).

## 9.6 Tests & mock
- `cd finans && npm test`: PGlite applies `auth_stub.sql` + all migrations in order (`yardimci.mjs`), plus purchase-draft, formatting, rent/loan/sales calculations, UI consistency and the privacy scan.
- The page opens with fake data only on `localhost` + `?mock=1` (`veri-mock.js`).

## 9.7 Cache exposure (updated 2026-12-13)
- Closed 2026-12-08: database answers carry `apikey`/`authorization`, so `web/sw.js` never caches them (pinned by `test/sw.test.js`).
- Remaining, accepted: the root-scoped service worker still caches the finance page, its code and the CDN library (no data, no secret; the anon key is public by design) on the device that opens `finans.html`, i.e. the manager's. A driver phone only gets them if someone opens the finance page on it. Stronger options if ever needed: a pass-through service worker of its own for the finance page (needs the page under its own folder and the Supabase redirect URL changed by the owner), or a separate site.

## 9.8 Sub-doors (single ledger, slice 1)
- Finance is split into sub-doors: `ortak`, `defter`, `rapor`, `plan`, `stok`, `kira`, `kredi`, `urun`. Browser code lives in `web/js/finans/<door>/`, tests in `finans/test/<door>/`, migrations stay one global sequence named `NNN_<door>_<topic>.sql` (020 = `ortak`). Spec: `docs/superpowers/specs/2026-12-17-finans-tek-defter-design.md`.
- Table ownership: `ortak` = `sezonlar`, `muhataplar`, `ayarlar`, `yoneticiler`, `gider_kategorileri`, `tarlalar` and the field-detail tables; `defter` = `finansman_oranlari`; `plan` = `mazot_katsayilari`, `mahsul_satis_tarihleri`; `stok` = `girdiler`, `girdi_dozlari`, `alimlar`, `alim_kalemleri`, `odemeler`, `sayimlar`, `stok_hareketleri`, `kullanim_dagitimlari`; `kira` = `kira_*`; `kredi` = `krediler`, `kredi_odemeleri`; `urun` = `satislar`, `satis_tahsilatlari`.
- `ortak` tables are shared reference data, readable by every sub-door.
- Farm and permission helpers (020): `finans_ciftlik()` returns the pilot farm id, read from `ayarlar` key `ciftlik_id` (copied from `isletme.ciftlikler` kod `pilot` at migration time); it is not security definer, so a non-manager gets null. `finans_kapisi(ciftlik_id, door)` = `yonetici_mi()` and the farm is the pilot farm; `door` (`finans.defter`, `finans.kredi`, ...) is unused until roles R4.
- Rule for every new table: column `ciftlik_id uuid not null default finans_ciftlik()`, RLS policy `yonetici_mi() and finans_kapisi(ciftlik_id, '<door>')` for both using and with check, no DELETE grant, no `anon` access. Test helper: `tabloKurallariniDogrula(db, table, door)` in `finans/test/yardimci.mjs`; `yeniVeritabani({ sonGoc })` and `goclerUygula` apply migrations up to / from a number.
- `kredi` (021): a loan's bank is a person: `krediler.muhatap_id` is filled by a trigger from `banka` (case and space insensitive match on a `kurum` muhatap, created if missing). `kredi_odemeleri` holds repayments (no DELETE, cancel flag `iptal`, cancelled together by `islem_no` via `kredi_islem_iptal`); `kredi_odemesi_ekle` rejects over-payment and a date before `kullanim_tarihi`. `kredi_borcu(id)` = principal + interest to `vade_tarihi` (same formula as `kredi-hesap.js`, principal only without vade).
- `kredi_defteri` view rows: the loan as an expected outflow (`beklenen`, full `kredi_borcu`, due date), the disbursement (`kredi_kullanimi`, inflow), the fee when above 0 (`kredi_masrafi`) and each repayment (`kredi_odeme`). Cancelled loans and payments are not listed.
- `urun` (022): `satis_tahsilatlari` holds sale collections (no DELETE, cancel flag `iptal`, cancelled together by `islem_no` via `satis_islem_iptal`); `satis_tahsilati_ekle` rejects over-collection (above `net_tutar`) and a date before the sale date. Old `tahsil_tarihi` values were moved into one collection each.
- `satislar.tahsil_tarihi` is derived, never written directly: latest collection date once collections cover `net_tutar`, else null. A guard trigger rejects direct writes ("Tahsilat, tahsilat kaydıyla girilir."). The old Satışlar tab calls `satis_tahsil_et(satis, date)` (collects the remainder by `havale`; null date cancels all collections of the sale) via `veri.satisTahsilEt`. `veri.satislariListele` returns `tahsil_edilen` (non-cancelled `satis_tahsilatlari`) and `kalan` per sale; the tab's "Tahsil edilmemiş" card sums `kalan`, so a partial collection made via "+ Kaydet" agrees with Durum and Cari.
- `urun_defteri` view rows: the sale as an expected inflow (`beklenen`, `net_tutar`, due `beklenen_tahsilat`, obligation `satis:<id>`) and each collection (`satis_tahsilat`). Cancelled sales and collections are not listed.
- `stok` (023): `odemeler.islem_no` groups payments (`alim_odemesi_ekle` adds one, `alim_islem_iptal` cancels all with the same `islem_no`; over-payment is still rejected by the existing trigger). `pesin_harcama_kaydet` validates (amount above 0, method nakit/havale/kart/cek, personnel when the category needs it), then creates a `nakit` purchase with one line via `alim_kaydet` and pays it in full under a new `islem_no`; returns the purchase id.
- `stok_defteri` view rows: the purchase as an expected outflow (`alim_odenecek_toplam`; date = `vade_tarihi` for vadeli, purchase date for nakit, null for mahsup; description = line descriptions or input names joined with a comma, else "Alım"). A purchase paid "ürünle" is a kg row instead (`urun_borcu_adi`, `urun_borcu_kg`, no date, no TL value; no row if the kg is empty). Each payment is a `alim_odeme` row under `alim:<id>`. A cancelled purchase removes the debt and all its payments from the ledger.
- `kira` (024): `kira_odemeleri.islem_no` groups payments (`kira_odemesi_ekle` adds one, `kira_islem_iptal` cancels all with the same `islem_no`); allowed methods are havale, nakit, kart, cek and urunle. The old check `kira_odemeleri_yontem_check` was widened; the old Kira tab offers the same five (else editing a kart/çek payment would turn it into nakit; `ui-uyum.test.mjs` I4).
- `kira_defteri` view rows: a contract is an expected outflow (`beklenen`, `anlasilan_tutar`, obligation `kira:<id>`, description "Kira" or "Muvafakatname" plus season name) only when `anlasilan_tutar` is set; there is no due date in slice 1. Each payment is a `kira_odeme` row under `kira:<id>` even when the contract has no amount. A payment "ürünle" settles the rent but is not cash out (reports read its `yontem`). Cancelled contracts and their payments are not listed.

## 9.9 Ledger (defter) (025)
- `defter_hareketleri` = `union all` of the sub-door views (`stok_defteri`, `kira_defteri`, `kredi_defteri`, `urun_defteri`); all share the 18-column row shape listed in `docs/superpowers/plans/2026-12-18-finans-tek-defter-dilim-1.md` ("Ledger row shape"). Adding a sub-door = adding one view to the union.
- Obligation = a `beklenen` row; settlement = a `gerceklesen` row with the same `yukumluluk` code. Loan disbursement and fee rows have no code. Cancelled sources and payments are never in the ledger.
- `yukumlulukler`: one row per obligation (`kod`, `yon` borc/alacak, `muhatap_ad`, `toplam`, `kapanan`, `kalan`, `vade_durumu`). `kapanan` sums all settlements whatever the `yontem`; in-kind (`urunle`) and mahsup settle but are never cash (reports read `yontem`). `vade_durumu`: kapandi, vadesiz, gecikti (before `bugun()`), yaklasiyor (up to 14 days, as `alim_ozeti`), bekliyor.
- `odeme_kaydet(taslak)` is the only multi-obligation entry: validates every item against `yukumlulukler` first (direction, kg debt, same person, amount above 0 and within `kalan`), then calls the sub-door functions under one new `islem_no`; the sub-door triggers stay the last guard. `islem_iptal(islem_no)` cancels all rows of that `islem_no` across sub-doors (error "İşlem bulunamadı." when none).
- "+ Kaydet" (`web/js/finans/defter/kaydet.js`, form parts in `kaydet-form.js`, pure math in `kaydet-hesap.js`): bottom sheet opened from the shell. "Para çıktı" has "Borç öde" (person's open TL items ticked, amount spread oldest due first by `dagit`, sent to `odeme_kaydet`) and "Peşin harcama" (`pesin_harcama_kaydet`; a personnel category requires the person, sent as `personel_id` and `muhatap_id`); "Para girdi" records a collection. kg obligations cannot be ticked. Obligations without a person (muhatap) are listed under the choice "Kişi seçilmemiş" (shown only when such open TL items exist in that direction) and sent with `muhatap_id: null`, which skips the person check; `kaydetAc({ muhatapId: null, kod })` selects it. A preselected `kod` is settled first when an amount is typed (`dagit(tutar, acik, oncelikliKod)`). A refresh error after a successful save shows "Ekran yenilenemedi." (the record stays). `defter/veri-defter.js` is the data module, its mock writes into `MOCK_DEPO` so the old tabs see the payments.

- Fixes (027): `odemeler.islem_no` and `kira_odemeleri.islem_no` default to `gen_random_uuid()` and old rows were backfilled (validation triggers `odemeler_dogrula`, `kira_odemeleri_dogrula` paused for it), so payments from the old Alımlar/Kira tabs and from before 023/024 can be cancelled from Cari. `alimlar.islem_no` links a peşin harcama to its payment: `pesin_harcama_kaydet` writes one `islem_no` on both and `alim_islem_iptal` cancels the purchase too, so cancelling a peşin harcama leaves no phantom debt. Tests: `finans/test/defter/027_defter_duzeltme.test.mjs`.
- `020` stops with "Pilot ciftlik bulunamadi" when `isletme.ciftlikler` has no `kod = 'pilot'` row.

- Editing (029, part 1): `alim_duzelt(id, taslak)` corrects a purchase by cancel-and-replace in one transaction: old row `iptal`, new row's `alimlar.duzeltilen_alim_id` points back, non-cancelled `odemeler` move to the new purchase. Refused for a cancelled purchase and for a peşin harcama (`islem_no` set). If payments exceed the new total it raises with both amounts; stock, average cost and sayım guards run through the existing triggers. AFTER UPDATE triggers `krediler_odenen_koru`, `satislar_odenen_koru`, `kira_sozlesmeleri_odenen_koru` stop a loan, sale net or rent amount from going below what was paid/collected. `tl_yaz(numeric)` formats amounts as `1.234,50` for error messages. Part 2: `islem_getir(islem_no)` returns an operation's non-cancelled rows (`tur` `odeme`|`pesin`, `satirlar`, `pesin` detail). `islem_duzelt(islem_no, taslak)` edits payments/tahsilat in place (date, method, note; amount only when the operation has one row, otherwise it asks to cancel and re-enter); refused for a peşin harcama; existing validation triggers enforce remaining debt. `pesin_harcama_duzelt(islem_no, taslak)` cancels the old purchase+payment and records a new one (`pesin_harcama_kaydet` shape), returning the new purchase id. Tests: `finans/test/defter/029_duzenleme.test.mjs`.
- Editing UI (slice 1b): `Düzenle` on Krediler and Satışlar rows (the "new" forms take an optional `mevcut` record and call `veri.krediGuncelle` / `satisGuncelle`). Cari detail (`rapor/cari-duzenle.js`): `Kişiyi düzenle` (name, kind via `veriOrtak.muhatapGuncelle`) and `Düzenle` beside `İptal et` (date, method, note, amount only for single-row operations; methods offered by `yontemSecenekleri` in `defter/kaydet-hesap.js` = intersection of the source tables' allowed methods; peşin harcama only shows a hint until v2-a). Person picker: `muhatapSecici` is filtered by `kisiSuzgeci(baglam)` (`ortak/kisi-suzgec.js`: personel, tedarikci, alici, mal_sahibi), has `Hepsini göster` and `+ Yeni kişi…`. Tests: `finans/test/kisi-suzgec.test.mjs`.

## 9.10 Reports (Durum, Nakit, Cari) (026)
- `rapor_*` are plain invoker SQL functions that read only `defter_hareketleri`, `yukumlulukler`, `sezonlar`, `muhataplar`; every one takes `p_bugun` (default `bugun()`) so tests pin the day. Reports add up to the same totals for obligations due within the selected season; an item due in a later season shows in Cari and ageing now and in that later season's Nakit months.
- `rapor_nakit_aylik(sezon, bugun)`: 12 rows, first day of each season month. `gelen`/`giden` = `gerceklesen` TL rows dated in the month with `yontem` not `urunle`/`mahsup` (loan disbursement and fee count as cash). `beklenen_*` = open TL `kalan` of dated obligations at `greatest(vade_tarihi, bugun)`. `net = gelen + beklenen_gelen - giden - beklenen_giden`; `kumulatif` is the running sum.
- Nakit rules: each season starts at 0 TL (no bank balance is recorded); overdue items fall into the current month, even from an earlier season; obligations without a date (rent without instalments, loan without vade) are in no month and are listed separately under "Tarihi belli olmayanlar"; a season that ended before `bugun` shows only actuals; kg (in-kind) debts never appear.
- `rapor_cari(bugun)`: open obligations only, one row per person x unit x crop (`mahsul` only on kg rows), `'Kişi seçilmemiş'` when no person; `borc`, `alacak`, overdue parts, nearest due date.
- `rapor_yaslandirma(yon, bugun)`: TL only, always five buckets `vadesiz`, `gecikmis`, `0-14 gun`, `15-60 gun`, `60+ gun`. Supersedes 006 `borc_yaslandirma` (kept, migrations are append-only).
- `rapor_panel_ozeti(bugun)`: open obligations by source, unit and crop, with count, `kalan`, overdue count, nearest due date.
- Acceptance: Cari TL borc total = ageing borc total = dated `beklenen_giden` + undated TL borc; same for alacak. Tests: `finans/test/rapor/026_rapor.test.mjs` (fixture `fikstur.mjs`).
- Browser side (`web/js/finans/rapor/`): `veri-rapor.js` (RPC data module, numbers coerced with `Number`, `p_bugun` null = server Istanbul today; mock `veri-rapor-mock.js` applies the same rules to `mockHareketler`/`mockYukumlulukler`), pure helpers in `durum-hesap.js` (`durumOzeti`, `nakitOzeti`, `panelSatiri`, `yedekSatiri`), screen `ekran-durum.js` (the shell home screen).
- Durum shows no profit figure in slice 1: four cards (season gelen/giden, ödenecek, alınacak; tap goes to Nakit / Cari), "Önümüzdeki 3 ay" (this month and next two, actual + expected; "Kasa" negative is written with the word "açık"), one tappable line per panel source, and the backup line (hours up to 48 h, then days; warning after 8 days, the backup being weekly).
- Nakit screen (`rapor/ekran-nakit.js`): cards "Gereken ek para" and "En sıkışık ay" (`nakitOzeti`), hint that the starting cash is zero, 12 month rows (past months show only actual gelen/giden; the current month, marked "Bu ay", and later months add expected; negative Kasa carries the word "açık"), then "Ödenecekler ve alınacaklar" built by `nakitListesi(yukumlulukler, sezon, bugun)`: open TL items only (kg never listed); effective date = vade, or today when overdue; kept when it falls inside the season, so overdue items show only in the season containing today and items due after the season end are left out; overdue first with a "Gecikti" label, then by vade; undated items go to "Tarihi belli olmayanlar" regardless of season. Each row has "Öde" (borç) or "Tahsil et" (alacak) → `kaydetAc({ yon, muhatapId, kod }, yenile)`, which preselects person and item.
- Cari screen (`rapor/ekran-cari.js`): two bucket rows "Ödenecek"/"Alınacak" from `rapor_yaslandirma` (Vadesiz, Gecikmiş, 0–14, 15–60, 60+ gün; amount + count), then people from `cariSirala(rapor_cari rows)` (people with overdue TL first, then larger TL total, then name; kg lines `{miktar} kg {mahsul} (ürünle)`). Tap opens a dialog with open items ("Öde"/"Tahsil et" via `kaydetAc`) and the last 10 movements; rows with `islem_no` have "İptal et" (confirm, then `islem_iptal`, which reopens the items; a collection asks "Bu tahsilat iptal edilsin mi? Bağlı olduğu alacaklar yeniden açılır."). A movement shows its obligation's `aciklama` (`hareketAciklamasi`, from the person's `yukumlulukler` with closed ones), else its own note. The "Kişi seçilmemiş" group shows only its open items (no movements). Empty: "Kimseye borç ya da alacak yok."

## 9.11 Düzeltme (corrections, slice 1b) (028, 029)
- Files: `028_birim.sql`, `029_duzenleme.sql`, JS mirror `web/js/finans/ortak/birim.js` (shared cases in `finans/test/birim-ornekleri.mjs`, so SQL and JS cannot drift). Function details are under 9.9 "Editing"; this section lists the rules.
- Nothing is deleted. A correction keeps the old row (cancelled or edited in place with `guncelleme_zamani`).
- Units (028): the stock quantity (`taban_miktar`) is computed from quantity x unit (`birim_normal`, `birim_carpani`, `paket_boyu`) and is read-only; the database rejects a line whose stock quantity disagrees (`alim_kalemi_dogrula`; `girdiler_dogrula` checks only unit and stoklu). Girdi base units: kg, L, adet, da, saat; a stoklu girdi must be kg, L or adet. Purchase-line units: kg, ton, L, adet, da, saat, çuval, bidon, kutu, paket; the package units need `alim_kalemleri.paket_boyu`, prefilled from `girdiler.ambalaj_miktari`.
- Old free-text units are normalized once (lt, l, litre to L; kilo, Kg to kg; ad, Adet to adet). Any other unit stays as it is; only a change of unit must come from the list, so old rows stay editable.
- Purchase edit is cancel-and-replace (`alim_duzelt`); payments move to the new purchase. Payment and tahsilat edit is in place by `islem_no` (`islem_duzelt`); the amount can change only for a single-row operation. A peşin harcama is edited by cancel-and-re-record (`pesin_harcama_duzelt`), so its purchase and payment stay equal.
- A loan, sale or rent contract cannot go below what was already paid or collected (guard triggers `krediler_odenen_koru`, `satislar_odenen_koru`, `kira_sozlesmeleri_odenen_koru`). Amounts in messages use `tl_yaz`, not `to_char`, so the format does not depend on the session locale.
- Person edit (name, kind) lives in the Cari detail; the tarla screens keep their own person card.
- Built: Düzenle on Krediler, Satışlar and Cari (person, payments); shared helpers `birim.js` and `kisi-suzgec.js`. Moved to v2-a (not built): purchase form unit select and "stoğa girecek" line, purchase Düzenle, peşin harcama form and its edit, girdi edit and girdi unit list. Until then the old forms stay, and the database already rejects a wrong stock quantity.

## 9.12 Harcama gir, database side (030, v2-a)
- File: `030_harcama.sql`; tests `finans/test/defter/030_harcama.test.mjs`.
- `gider_kategorileri.ana_kalem` (default Genel) groups categories for the home ring; backfilled by name (data only, no UI).
- `alimlar.odeme_kanali` (`kart`|`kooperatif`) + `alacakli_id`: such a purchase is vadeli with 0 interest; `stok_defteri` shows the debt under `coalesce(alacakli_id, muhatap_id)` (bank in Cari and upcoming lists), while the dealer stays on the purchase for price history. Plain-Turkish checks run in `harcama_kanal_hazirla` before insert.
- `harcama_kaydet(taslak)`: `alim_kaydet` shape plus `odeme_kanali`, `alacakli_id`, `pesin: {yontem}`. With `pesin` the purchase is nakit, gets an `islem_no`, and one payment of the full total shares it.
- `harcama_duzelt(alim_id, taslak)`: peşin record is cancelled and rewritten; not peşin to not peşin goes through `alim_duzelt` (payments move); not peşin to peşin is refused. New row sets `duzeltilen_alim_id`.
- `harcama_getir(alim_id | islem_no)` fills the edit form; `harcama_formu_verisi()` returns inputs (last 3 prices with dealer), categories, people, crops (from `tarlalar`) and last terms per dealer in one call.

## Known issues
- Legacy `.dugme` button classes remain next to the new shell buttons (`finans-ortak.css`).
- The old panel tabs (Alımlar, Girdiler, Envanter, Kira, Satışlar, Kredi, Maliyet) stay until slices 2–6 replace them.
- kg (in-kind) debts have no TL valuation until slice 3; they show only as kg in Cari.
- Cari detail shows one "İptal et" per ledger row of a multi-item payment; all of them cancel the same operation (`islem_no`).
- Loan repayments made via "+ Kaydet" (`kredi_odemeleri`) are not shown in the old Krediler panel until slice 6; they are in Durum, Nakit and Cari.
- A purchase dated before a later sayım cannot be corrected at all (inherited 004 guard); cancel-and-replace hits it.
- A stoklu girdi with an unknown legacy unit that has a purchase stays on that unit (9.11, old units are not forced).
- `odemeler` has no rule that the payment date is on or after the purchase date.
- Peşin harcama edit and purchase Düzenle wait for v2-a (the old forms stay until then).
- Changing a loan's use date or a sale's date can leave earlier payments dated before it (no guard on the parent edit).
- `alim_duzelt` can move payments onto a purchase dated later than them (same gap as the missing payment-date rule above).
- Migrations 028 and 029 must go live together with v2-a, not before: the old Alımlar form has no package-size field and the old Girdiler form allows units the new rules reject.

## 9.13 Gelir gir, database side (031, v2-a)
- File: `031_gelir.sql`; tests `finans/test/urun/031_gelir.test.mjs`. Table `gelirler` (door `finans.urun`, `tur` destek|diger, no DELETE) holds money actually received; view `gelir_defteri` gives one gerçekleşen giriş TL row per non-cancelled row (`kaynak 'gelir'`, no `yukumluluk`), unioned into `defter_hareketleri`, so Nakit counts it and `yukumlulukler` is unchanged. `islem_iptal` also cancels `gelirler` by `islem_no` (`gelir_islem_iptal`). `gelirler` is in `YEDEK_TABLOLARI_`.

## Design history
`docs/superpowers/specs/2026-12-06-finans-altyapi-design.md`, `2026-12-07-krediler-satislar-design.md`; plan `docs/superpowers/plans/2026-12-06-finans-altyapi.md`.
- Opened from the manager side menu (row "Finans", 06 6.0); every state of the page shows "← Fieldmate" back to `index.html`.

