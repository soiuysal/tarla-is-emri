# Finance v2-a: home screen, "Harcama gir", "Gelir gir". Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the v1 screens (Durum, "+ Kaydet", Alımlar form, Girdiler tab) with:
- one home screen ("Ana sayfa") that loads with a single database call;
- two entry buttons, "Harcama gir" and "Gelir gir";
- a bottom bar with two items: "Ana sayfa · Paneller".

**Architecture:**
- Three new migrations:
  - `030_harcama.sql`: main category, card and cooperative payment, multi-line peşin, edit, one form-data call;
  - `031_gelir.sql`: received support and other income in the ledger;
  - `032_ana_sayfa.sql`: one report function for the home screen.
- Two pure JS modules with tests:
  - `rapor/ana-sayfa-hesap.js`: slices, percentages, ring geometry, grouping;
  - `defter/harcama-hesap.js`: building and validating the draft, prefill, price history text.
- Thin screens in `defter/` and `rapor/`.
- Everything still flows through the single ledger (`defter_hareketleri`, `yukumlulukler`). Slice 1 and 1b database rules are reused unchanged.

**Tech Stack:**
- Supabase Postgres + RLS, tested with PGlite (`cd finans && npm test`).
- Vanilla ES modules, inline SVG for the ring chart: no build step, no chart library.

**Spec:**
- `docs/superpowers/specs/2026-12-18-finans-v2-ana-ekran-satis-design.md` (approved 2026-12-18): sections "Home screen", "Harcama gir" and "Gelir gir", and Delivery "v2-a".
- `docs/superpowers/specs/2026-12-18-finans-v2-process-map.md`, folded in on the parent session's request:
  - section 2: price history "geçen sefer", payment choices "Kartla (hasada kadar faizsiz)" and "Kooperatif hesabından", the inputs catalogue as a by-product of "Harcama gir" with the Girdiler tab gone;
  - section 1: the upcoming list grouped by week when it has more than ten rows;
  - "Cross-cutting": the home screen loads with one report call, prefill from the last time.

Builds on branch `claude/finans-v2-5fade1`: slice 1 (020–027) and 1b (028–029), all not live.

## Global Constraints

- **No main, push, live Supabase or `clasp` without Iso's explicit yes in chat.** Work only on branch `claude/finans-v2-5fade1`. Never read or write `.superpowers/`.
- **Migrations are append-only.** Use 030, 031 and 032 only, and never edit 001–029.
  - Every new SQL function is `security invoker`, with `revoke all … from public, anon` and `grant execute … to authenticated, service_role`.
  - Every new table:
    - has `ciftlik_id uuid not null default finans_ciftlik()`;
    - has the RLS policy `yonetici_mi() and finans_kapisi(ciftlik_id, '<door>')`;
    - has no DELETE grant, checked with `tabloKurallariniDogrula`;
    - is added to `YEDEK_TABLOLARI_` in `apps-script/finans/YedekFinans.gs`.
- **Messages.** Every `raise exception` and every visible text is plain Turkish. Amounts in messages use `tl_yaz(x) || ' TL'`.
  - The new screens use no accounting words: no "borç/alacak hesabı", "tahakkuk" or "mahsup fişi".
  - Identifiers stay ASCII.
- **No DELETE anywhere.** Cancelling is `iptal = true`, and a correction keeps the old row.
- **Privacy.** Finance never reaches drivers, the Sheet, `index.html`, `sw.js` or driver JS. `finans/test/gizlilik.test.mjs` and `finans/test/paylasilan-proje.test.mjs` stay green, and every `public` object stays `yonetici_mi()`-only. No real names, amounts or file IDs in the repo; fixtures use "Bayi A", "Banka B", "Kooperatif C".
- **Folders and files.**
  - New JS goes in sub-door folders (`ortak/`, `defter/`, `rapor/`), with a target of 300 lines and a hard limit of 400 (`test/boyut.test.js`).
  - All database access goes through the sub-door data modules. Each one has a mock that `finans/test/ui-uyum.test.mjs` keeps in step.
  - Pure math lives in small tested modules, not in screens.
- **UI.** Follow `docs/features/11-ui-guidelines.md` tokens and components. Design for a 375 px phone first. Money goes through `ortak/bicim.js`.
- **Docs.** `docs/features/09-finance.md` is updated in the same commit as the behaviour it describes.
- **Commits.** Messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Rulings made while planning (Iso can overturn any)

- **V1. One call for the home screen:** `rapor_ana_sayfa(p_sezon_id, p_bugun)` returns everything the home screen shows: spending, slices, upcoming lists and the backup time.
- **V2. What counts as season spending, on the expense date, paid or not.** Four sources make up the spending:
  - purchase lines of the season's non-cancelled purchases, by the line category's main category (`ana_kalem`);
  - purchase term interest (`alim_odenecek_toplam(id)` minus the line total), counted as "Faiz ve banka";
  - the season's non-cancelled rent contracts (`anlasilan_tutar`), counted as "Kira";
  - loans whose `kullanim_tarihi` falls in the season: `kredi_borcu(id) - tutar + masraf_tutari`, counted as "Faiz ve banka".
  - **Investment:** `ana_kalem = 'Yatırım'` is left out of the total and the ring and returned as `yatirim`.
  - **How much is paid:**
    - a purchase counts its non-cancelled payments times its non-investment share of the line total;
    - rent counts its payments, capped at the contract amount;
    - loan cost counts as paid only after the principal: `greatest(0, least(cost, paid - tutar))`.
  - **What is still to pay:** `odenecek = toplam - odenen`.
- **V3. The ring:**
  - The six largest main categories get a slice; the rest go to "Diğer".
  - Percentages are whole numbers that add up to 100 (largest remainder).
  - Tapping a slice or a legend row opens the Harcama panel filtered by that main category; "Kira" opens the Kira panel.
- **V4. Main categories.** `gider_kategorileri.ana_kalem` is backfilled as follows:
  - Tohum→Tohum, Gübre→Gübre, İlaç→İlaç, Mazot→Mazot;
  - both İşçilik categories and "Yemek ve iaşe" → İşçilik;
  - "Makine bakım-onarım ve yedek parça" → "Makine ve bakım";
  - "Biçerdöver ve hizmet alımı" and Nakliye → "Hizmet ve nakliye";
  - "Kredi faizi ve banka masrafı" → "Faiz ve banka";
  - "Makine ve ekipman yatırımı" → Yatırım;
  - Kira → Kira;
  - TARSİM, "Elektrik/su/telefon", "Vergi/harç/aidat" and Diğer → Genel.
  - Any other category defaults to Genel. Renaming and regrouping is data only; there is no UI for it in v2-a.
- **V5. Upcoming lists:**
  - They show open TL obligations of every season: overdue ones first, then those due in the next 30 days, ordered by date.
  - Items without a date appear only in Nakit and Cari; the home screen shows their count after "Tümü ›".
  - The list is grouped by week when it has more than ten rows.
  - Netting one line per person against a buyer is left to v2-b (offset).
- **V6. Card and cooperative.** Two new columns on `alimlar`: `odeme_kanali` (`'kart' | 'kooperatif'`) and `alacakli_id` (the bank or cooperative).
  - Such a purchase is `vadeli` with 0 interest.
  - Its debt is owed to `alacakli_id`; Cari and the upcoming lists show the bank. The dealer stays on the purchase, so the price history still names the dealer.
- **V7. "Hasatta" due date:** 15 July of the season's end year.
- **V8. Peşin with several lines:** `harcama_kaydet` = `alim_kaydet` + one payment of the full amount, sharing the purchase's `islem_no`. Edit rules:
  - a peşin record → cancel it and record the new one;
  - not peşin → not peşin: `alim_duzelt`, so payments move;
  - not peşin → peşin: refused with `Vadeli alımı peşine çevirmek için kalan borcu "Öde" ile kapat.`
- **V9. A new item is typed inline.** The item box searches the inputs and the expense categories. Typing a new name offers "+ Yeni kalem: <ad>", which asks once:
  - what kind it is (main category);
  - whether it goes into stock: the default is yes for Tohum, Gübre, İlaç and Mazot;
  - its unit, from `TABAN_BIRIMLERI`, or `STOK_BIRIMLERI` when it goes into stock.
  - The girdi is created only after the draft has passed validation, just before saving.
- **V10. Girdiler tab → "Kalemler",** a sub-screen of the Harcama panel. It has the list, the price history and "Düzenle"; unit and "stoklu" are locked once the item has purchases. It has no "+ Yeni" button.
- **V11. Entry buttons.** The global "+ Kaydet" button goes.
  - The home screen has "+ Harcama gir" and "+ Gelir gir".
  - The Harcama panel has "+ Harcama gir".
  - "Öde" and "Tahsil et" open the existing payment form directly, with no chooser.
- **V12. Income table.** One table, `gelirler` (`tur` is `'destek' | 'diger'`), holds money actually received; it writes ledger rows of kind gerçekleşen giriş only. Expected supports come with the Destek panel later and will be settled by these rows.
- **V13. "Ürün sattım"** in Gelir gir opens the existing sale form (price known). The three-step sale is v2-b.
- **V14. Removed:**
  - screens: Durum, the "Para çıktı / Para girdi" chooser, the peşin form, `ekran-alimlar.js`, `ekran-girdiler.js`;
  - data methods left without a caller: `veri.alimKaydet`, `veri.alimDuzelt`, `defterVeri.pesinHarcamaKaydet`, `defterVeri.pesinHarcamaDuzelt`, `raporVeri.panelOzeti`, each with its mock;
  - the SQL functions stay (append-only).
  - Nakit and Cari are reached from "Tümü ›" and from Paneller.
- **V15. One call for the form.** `harcama_formu_verisi()` returns:
  - inputs, each with its last three prices;
  - categories, people and crops;
  - the last payment terms per dealer.
  - **Prefill:** picking an item fills its unit, pack size and last price, and the dealer if "Kimden?" is empty. Picking a dealer fills the last terms used with that dealer.

## Review Focus

1. **A season with no spending:** the home screen shows a short sentence and both buttons, not an empty or broken ring. Tested in Task 4 (`halkaDilimleri([])`) and Task 10 (empty state in the mock).
2. **One category at 100 %:** an SVG arc of 360° draws nothing, so the full ring must still be drawn. Tested in Task 4 (`halkaYollari` for one slice).
3. **Rounded percentages add up to exactly 100.** Tested in Task 4.
4. **A card purchase:**
   - the debt shows under the bank in the upcoming list and in Cari, not under the dealer;
   - the dealer's price history still names the dealer.
   - Tested in Task 1 (`stok_defteri` muhatap, `harcama_formu_verisi` son_fiyatlar).
5. **Typing an item that already exists with different case or Turkish letters** ("üre", "ÜRE" against "Üre") picks the existing item instead of creating a duplicate. Tested in Task 5 (`kalemAra`).

---

### Task 1: Purchases: main category, card/cooperative, peşin with lines, edit, form data (`030_harcama.sql`)

**Files:**
- Create: `finans/supabase/migrations/030_harcama.sql`
- Test: `finans/test/defter/030_harcama.test.mjs`
- Modify: `finans/README.md` (apply order 020 … 030)

**Interfaces:**
- **Consumes:**
  - `alim_kaydet(jsonb)` (028);
  - `alim_duzelt(bigint, jsonb)`, `alim_islem_iptal(uuid)`, `alim_odemesi_ekle(...)` and `alim_odenecek_toplam(bigint)`;
  - the `stok_defteri` view (023; read its exact column list and keep it identical).
- **Produces:**
  - Column `gider_kategorileri.ana_kalem text not null default 'Genel'`, backfilled per V4.
  - Columns `alimlar.odeme_kanali text check (odeme_kanali in ('kart','kooperatif'))` and `alimlar.alacakli_id bigint references muhataplar (id)`, with these table checks:
    - `(odeme_kanali is null) = (alacakli_id is null)`;
    - `odeme_kanali is null or odeme_sekli = 'vadeli'`.
  - `stok_defteri` is replaced with the same columns. In all three branches `muhatap_id = coalesce(a.alacakli_id, a.muhatap_id)`.
  - **`harcama_kaydet(p_taslak jsonb) returns bigint`.** The taslak has the `alim_kaydet` shape plus the optional keys `odeme_kanali`, `alacakli_id` and `pesin: {yontem}`. With `pesin`:
    - `odeme_sekli` becomes `'nakit'`;
    - `islem_no` is set on the purchase;
    - one payment of `alim_odenecek_toplam` is added with the same `islem_no`;
    - a `yontem` outside nakit/havale/kart/cek raises `'Ödeme şekli geçersiz.'`.
  - **`harcama_duzelt(p_alim_id bigint, p_taslak jsonb) returns bigint`** follows V8 and sets `duzeltilen_alim_id` on the new row.
  - **`harcama_getir(p_alim_id bigint default null, p_islem_no uuid default null) returns jsonb`** returns `{alim_id, tarih, muhatap_id, odeme_sekli, odeme_kanali, alacakli_id, vade_tarihi, faiz_yillik_yuzde, urun_borcu_adi, urun_borcu_kg, not, pesin: null|{yontem}, odenen, kalemler: [{girdi_id, kategori_id, personel_id, aciklama, miktar, birim, paket_boyu, birim_fiyat, tutar, mahsul}]}`. A missing or cancelled purchase raises `'Alım bulunamadı.'`.
  - **`harcama_formu_verisi() returns jsonb`** returns `{girdiler: [{id, ad, kategori, birim, stoklu, ambalaj_miktari, alimi_var, son_fiyatlar: [{tarih, muhatap_id, muhatap_ad, birim, paket_boyu, birim_fiyat}]}], kategoriler: [{id, ad, ana_kalem, personel_mi}], muhataplar: [{id, ad, tur}], mahsuller: [text], son_kosullar: [{muhatap_id, odeme_sekli, odeme_kanali, alacakli_id}]}`.
    - `son_fiyatlar` holds at most 3 entries, newest first, from non-cancelled purchases.
    - `son_kosullar` holds one entry per seller, from their latest non-cancelled purchase.

- [ ] **Step 1: Check migration numbers.** Run `for b in $(git for-each-ref --format='%(refname:short)' refs/heads refs/remotes); do git ls-tree --name-only $b finans/supabase/migrations/ | sed 's#.*/##' | awk -F_ -v b=$b '$1+0>29{print b": "$0}'; done`. Expected: nothing. If a number is taken, shift this plan's numbers and say so in the report.
- [ ] **Step 2: Write the failing tests** (base `sonGoc: '029'`, then apply `030`):

```js
test('ana_kalem: geri doldurma', ...)          // 'İşçilik - yevmiyeli' → 'İşçilik'; 'Nakliye' → 'Hizmet ve nakliye'; 'Makine ve ekipman yatırımı' → 'Yatırım'; new category → 'Genel'
test('harcama_kaydet: pesin iki kalem', ...)   // 2 lines, pesin {yontem:'nakit'} → one payment = total, same islem_no on alım and payment; yukumlulukler has no open 'alim:' row; islem_iptal(islem_no) cancels both
test('harcama_kaydet: kart borcu bankaya', ...) // seller Bayi A, odeme_kanali 'kart', alacakli Banka B, vade 2027-07-15 → yukumlulukler row muhatap = Banka B, kalan = total; odeme_sekli 'vadeli'
test('harcama_kaydet: kanal kurallari', ...)   // odeme_kanali without alacakli → check violation surfaced as plain message /Kartın ya da kooperatifin kim olduğunu seç/; kanal with odeme_sekli 'nakit' rejected
test('harcama_duzelt: pesin → vadeli', ...)    // old alım + payment iptal; new vadeli alım, duzeltilen_alim_id = old
test('harcama_duzelt: vadeli → vadeli tasir', ...) // payment 3.000 moves to the new alım (via alim_duzelt)
test('harcama_duzelt: vadeli → pesin reddedilir', ...) // /kalan borcu "Öde" ile kapat/; nothing changes
test('harcama_getir: pesin ve kalemler', ...)  // by islem_no and by alim_id; pesin.yontem; 2 kalemler; iptal alım → /Alım bulunamadı/
test('harcama_formu_verisi: son fiyatlar ve kosullar', ...) // 4 purchases of 'Üre' → son_fiyatlar length 3, newest first, muhatap_ad = seller even for a kart purchase; son_kosullar for Bayi A = latest terms; alimi_var true for Üre, false for a fresh girdi
test('030 yetkiler', ...)                      // new functions invoker, revoked from anon; paylasilan-proje rules hold
```

- [ ] **Step 3: Run the tests and confirm they fail.** Run: `cd finans && node --test test/defter/030_harcama.test.mjs`. Expected: FAIL.
- [ ] **Step 4: Implement `030_harcama.sql`.**
  - Raise the plain message for the kanal check in `harcama_kaydet` before inserting, so the raw constraint text never reaches the user.
  - For not peşin → not peşin, call `alim_duzelt` and then set the kanal and alacakli on the new row.
- [ ] **Step 5: Run the full finans suite and confirm it passes.** Expected: all pass.
- [ ] **Step 6: Commit** with the message `Finans 030: harcama (ana kalem, kart/kooperatif, pesin cok kalem, duzeltme, form verisi)`.

---

### Task 2: Income received (`031_gelir.sql`)

**Files:**
- Create: `finans/supabase/migrations/031_gelir.sql`
- Test: `finans/test/urun/031_gelir.test.mjs`
- Modify: `apps-script/finans/YedekFinans.gs` (add `gelirler` to `YEDEK_TABLOLARI_`), plus its test if one lists the tables

**Interfaces:**
- **Consumes:** `defter_hareketleri` (025) and the union of the four sub-door views, `islem_iptal(uuid)` (025; read the newest body), and `finans_kapisi`.
- **Produces:**
  - **Table `gelirler`:**
    - `id`, `ciftlik_id`;
    - `tur text not null check (tur in ('destek','diger'))`, `alt_tur text`;
    - `sezon_id bigint not null references sezonlar`, `tarih date not null`;
    - `tutar numeric(14,2) not null check (tutar > 0)`;
    - `muhatap_id bigint references muhataplar`, `aciklama text`;
    - `yontem text not null check (yontem in ('nakit','havale','kart','cek'))`;
    - `islem_no uuid not null default gen_random_uuid()`;
    - `iptal boolean not null default false`;
    - timestamps.
    - Door: `'urun'`.
  - **View `gelir_defteri`** has the same columns as `stok_defteri`. Each non-cancelled row gives one `gerceklesen`, `giris`, `TL` row: `kaynak 'gelir'`, `kaynak_id id`, `yukumluluk null`, `aciklama coalesce(aciklama, alt_tur, 'Destek'|'Diğer gelir')`.
  - `defter_hareketleri` is recreated with `union all select * from gelir_defteri`.
  - `islem_iptal` also cancels `gelirler` rows with that `islem_no`.

- [ ] **Step 1: Write the failing tests.**

```js
test('gelirler tablo kurallari', ...)         // tabloKurallariniDogrula(db, 'gelirler', 'urun')
test('gelir defterde gerceklesen giris', ...) // insert destek 25.000 → defter_hareketleri row kaynak 'gelir', yon 'giris', durum 'gerceklesen', miktar 25000; rapor_nakit_aylik counts it in its month
test('gelir iptali', ...)                     // islem_iptal(islem_no) → row iptal, gone from defter_hareketleri
test('gelir yukumluluk olusturmaz', ...)      // yukumlulukler unchanged after inserting a gelir
```

- [ ] **Step 2: Run them and confirm they fail.** Run: `cd finans && node --test test/urun/031_gelir.test.mjs`. Expected: FAIL.
- [ ] **Step 3: Implement `031_gelir.sql` and the backup list.**
- [ ] **Step 4: Run the full finans and apps-script suites and confirm they pass.** Expected: all pass.
- [ ] **Step 5: Commit** with the message `Finans 031: gelirler (destek ve diger gelir) defterde`.

---

### Task 3: Home report (`032_ana_sayfa.sql`)

**Files:**
- Create: `finans/supabase/migrations/032_ana_sayfa.sql`
- Test: `finans/test/rapor/032_ana_sayfa.test.mjs`

**Interfaces:**
- **Consumes:** `ana_kalem` (Task 1), `yukumlulukler`, `kredi_borcu`, `alim_odenecek_toplam`, `sezonlar`, and the `ayarlar` key `son_yedek_zamani`.
- **Produces:** `rapor_ana_sayfa(p_sezon_id bigint, p_bugun date default null) returns jsonb`. A null `p_bugun` means today in Istanbul (`bugun()`). The result:
  - `harcama: {toplam, odenen, odenecek, yatirim, kalemler: [{ana_kalem, tutar}]}`. `kalemler` is ordered by amount, descending, excludes Yatırım and has no zero rows. All amounts follow V2.
  - `odemeler: [{kod, kaynak, muhatap_id, muhatap_ad, aciklama, vade_tarihi, kalan, gecikti}]` and `alacaklar: [...]`, following V5: TL, `kalan > 0`, `vade_tarihi <= bugun + 30`, ordered by `vade_tarihi`; `gecikti` is `vade_tarihi < bugun`.
  - `tarihsiz: {borc, alacak}`: the counts of open TL items without a date.
  - `son_yedek`: text or null.

- [ ] **Step 1: Write the failing tests.**

```js
test('ana sayfa: harcama kaynaklari', ...)  // season: Gübre line 100.000 + Tohum 50.000 vadeli with 10% interest (term interest X), kira 20.000, kredi 100.000 with interest F = kredi_borcu - tutar and masraf 1.000, Yatırım line 300.000
                                            // → toplam = 150.000 + X + 20.000 + F + 1.000; yatirim = 300.000; kalemler first row 'Gübre'; 'Faiz ve banka' = X + F + 1.000
test('ana sayfa: odenen ve odenecek', ...)  // pay 50.000 of the Gübre purchase, 5.000 kira, kredi payments 100.000 + F/2 → odenen = 50.000 + 5.000 + F/2; odenecek = toplam - odenen
test('ana sayfa: yatirim payi', ...)        // one purchase with Gübre 100 + Yatırım 300, fully paid → odenen counts 100 only
test('ana sayfa: yaklasanlar', ...)         // overdue (vade < bugun) first with gecikti true; due in 30 days included; due in 31 days excluded; vadesiz counted in tarihsiz.borc; other season's open debt included
test('ana sayfa: kart borcu bankada', ...)  // card purchase → odemeler row muhatap_ad 'Banka B'
test('ana sayfa: bos sezon', ...)           // toplam 0, kalemler [], odemeler []
test('ana sayfa: son yedek', ...)           // ayarlar son_yedek_zamani → returned
```

- [ ] **Step 2: Run them and confirm they fail.** Expected: FAIL.
- [ ] **Step 3: Implement `032_ana_sayfa.sql`.** It is one `language sql stable` function built from CTEs, with no loops.
- [ ] **Step 4: Run the full finans suite and confirm it passes.** Expected: all pass.
- [ ] **Step 5: Commit** with the message `Finans 032: ana sayfa raporu (tek cagri)`.

---

### Task 4: Home math (`rapor/ana-sayfa-hesap.js`)

**Files:**
- Create: `web/js/finans/rapor/ana-sayfa-hesap.js`
- Test: `finans/test/rapor/ana-sayfa-hesap.test.mjs`

**Interfaces:**
- **Produces:**
  - `halkaDilimleri(kalemler, enFazla = 6) → [{ad, tutar, yuzde}]`:
    - the top `enFazla` entries by amount, plus `{ad: 'Diğer'}` holding the sum of the rest, only when there is a rest;
    - `yuzde` values are integers that add up to 100 (largest remainder);
    - `[]` when the total is 0.
  - `halkaYollari(dilimler, { r = 60, kalinlik = 18 } = {}) → [{d, ad}]`: SVG path data, one entry per slice. A single slice gives a closed full ring, drawn as two half arcs.
  - `yaklasanGrupla(satirlar, bugun) → [{baslik, satirlar}]`:
    - with ≤ 10 rows: `[{ baslik: null, satirlar }]`;
    - otherwise: `Gecikti`, then `Bu hafta`, `Gelecek hafta`, then `<d MMMM> haftası`, with weeks starting on Monday.
  - `harcamaAltSatiri(h) → string`: `ödendi <para> · ödenecek <para>` (via `Bicim.paraStr`).

- [ ] **Step 1: Write the failing tests.**

```js
assert.deepEqual(halkaDilimleri([]), []);
// 8 categories → 7 entries, last ad 'Diğer', tutar = sum of the two smallest
// [{ad:'A',tutar:1},{ad:'B',tutar:1},{ad:'C',tutar:1}] → yuzde [34,33,33] (sum 100)
assert.equal(halkaYollari([{ ad: 'Gübre', tutar: 5, yuzde: 100 }]).length, 1); // and its d contains two 'A' arc commands
// yaklasanGrupla with 10 rows → one group, baslik null; with 12 rows (2 overdue) → first group 'Gecikti' with 2 rows
```

- [ ] **Step 2: Run them and confirm they fail.** Expected: FAIL.
- [ ] **Step 3: Implement the module.**
- [ ] **Step 4: Run them and confirm they pass.** Expected: PASS.
- [ ] **Step 5: Commit** with the message `Finans: ana sayfa hesaplari (halka, yuzde, haftalik)`.

---

### Task 5: Harcama math (`defter/harcama-hesap.js`) and the `kurum` person filter

**Files:**
- Create: `web/js/finans/defter/harcama-hesap.js`
- Modify: `web/js/finans/ortak/kisi-suzgec.js` (add the context `'kurum'`)
- Test: `finans/test/defter/harcama-hesap.test.mjs`, `finans/test/ortak/kisi-suzgec.test.mjs`

**Interfaces:**
- **Consumes:**
  - `taslagiDogrula`, `kalemTutariHesapla`, `vadeFaiziHesapla` (`web/js/finans/alim-taslagi.js`);
  - `STOK_BIRIMLERI`, `TABAN_BIRIMLERI`, `stokMiktari`, `birimNormal` (`ortak/birim.js`);
  - `Bicim`.
- **Produces:**
  - `ODEME_SECENEKLERI = [{kod:'pesin', ad:'Peşin'}, {kod:'vadeli', ad:'Vadeli'}, {kod:'kart', ad:'Kartla (hasada kadar faizsiz)'}, {kod:'kooperatif', ad:'Kooperatif hesabından'}, {kod:'urunle', ad:'Ürünle'}]`
  - `hasatVadesi(sezon) → 'YYYY-07-15'` (the year of `sezon.bitis`).
  - `vadeSecenekleri(tarih, sezon) → [{kod:'1', ad:'1 ay', tarih}, {kod:'3', ad:'3 ay', tarih}, {kod:'hasat', ad:'Hasatta (15 Temmuz)', tarih}, {kod:'tarih', ad:'Tarih seç'}]`
  - `harcamaTaslagi(f) → taslak` for `harcama_kaydet` (V6, V8). `f` is `{tarih, muhatap_id, odeme, yontem, vade_tarihi, faiz_yillik_yuzde, alacakli_id, urun_borcu_adi, urun_borcu_kg, not, kalemler}`:
    - `pesin` → `odeme_sekli:'nakit', pesin:{yontem}`;
    - `kart`/`kooperatif` → `odeme_sekli:'vadeli', odeme_kanali, alacakli_id, faiz_yillik_yuzde:0`;
    - `urunle` → `odeme_sekli:'urunle'`.
  - `harcamaDogrula(taslak, kategoriler) → {gecerli, hatalar}`: `taslagiDogrula` plus these rules:
    - kart without alacakli → `Kartın bankasını seç.`;
    - kooperatif without alacakli → `Kooperatifi seç.`;
    - vadeli, kart or kooperatif without `vade_tarihi` → `Vade tarihini seç.`.
  - `birimFiyat(tutar, miktar) → number|null`: rounded to 2 decimals; null when either is empty or 0.
  - `oncekiFiyatMetni(sonFiyatlar) → string|null`, e.g. `geçen sefer: 12.10.2026 · Bayi A · 1.250,00 TL / çuval`.
  - `kalemOnerisi(girdi) → {birim, paket_boyu, birim_fiyat, muhatap_id}`: taken from `son_fiyatlar[0]`; otherwise `{birim: girdi.birim, paket_boyu: girdi.ambalaj_miktari}`.
  - `kalemAra(metin, girdiler, kategoriler) → [{tur:'girdi'|'kategori'|'yeni', id?, ad, ana_kalem?}]`:
    - matching is case- and Turkish-letter-insensitive, by "contains";
    - exact matches come first;
    - a `{tur:'yeni', ad: metin.trim()}` entry is added last only when the text is non-empty and nothing matches it exactly.
  - `stokluVarsayilan(anaKalem) → boolean`: true for Tohum, Gübre, İlaç, Mazot.
  - `kisiSuzgeci('kurum')`: kinds `kurum` and `diger`, default `kurum`.

- [ ] **Step 1: Write the failing tests.**

```js
assert.equal(hasatVadesi({ bitis: '2027-08-31' }), '2027-07-15');
// harcamaTaslagi({odeme:'kart', alacakli_id: 7, vade_tarihi:'2027-07-15', ...}) → odeme_sekli 'vadeli', odeme_kanali 'kart', faiz 0
// harcamaDogrula on kart without alacakli → hatalar includes 'Kartın bankasını seç.'
assert.equal(birimFiyat(1250, 0), null); assert.equal(birimFiyat(1000, 3), 333.33);
// kalemAra('üre', [{id:1, ad:'Üre'}], []) → first {tur:'girdi', id:1}, no 'yeni' entry
// kalemAra('ÜRE 46', [{id:1, ad:'Üre'}], []) → contains {tur:'yeni', ad:'ÜRE 46'}
// kalemAra('nakl', [], [{id:5, ad:'Nakliye', ana_kalem:'Hizmet ve nakliye'}]) → [{tur:'kategori', id:5, ...}, {tur:'yeni', ...}]
// oncekiFiyatMetni([]) === null
```

- [ ] **Step 2: Run them and confirm they fail.** Expected: FAIL.
- [ ] **Step 3: Implement the module and the `kurum` context.**
- [ ] **Step 4: Run them and confirm they pass.** Expected: PASS.
- [ ] **Step 5: Commit** with the message `Finans: harcama hesaplari (taslak, onek, fiyat gecmisi, kalem arama)`.

---

### Task 6: Data layer and mocks

**Files:**
- Modify:
  - `web/js/finans/defter/veri-defter.js` and `defter/veri-defter-mock.js`;
  - `web/js/finans/rapor/veri-rapor.js` and `rapor/veri-rapor-mock.js`;
  - `web/js/finans/veri-mock.js` (shared mock state) where needed.
- Test: `finans/test/defter/veri-harcama-mock.test.mjs`, `finans/test/rapor/veri-ana-sayfa-mock.test.mjs`

**Interfaces:**
- **Consumes:** the Task 1–3 SQL functions and the `gelirler` table.
- **Produces:**
  - `defterVeri.harcamaFormuVerisi() → Promise<object>` (rpc `harcama_formu_verisi`).
  - `defterVeri.harcamaKaydet(taslak) → Promise<number>`.
  - `defterVeri.harcamaDuzelt(alimId, taslak) → Promise<number>`.
  - `defterVeri.harcamaGetir({ alimId, islemNo }) → Promise<object>`.
  - `defterVeri.gelirKaydet(g) → Promise<{id, islem_no}>`; `g` is `{tur, alt_tur, sezon_id, tarih, tutar, muhatap_id, aciklama, yontem}`.
  - `defterVeri.gelirGuncelle(id, g) → Promise<void>`.
  - `defterVeri.gelirleriListele(sezonId) → Promise<object[]>`: non-cancelled rows, newest first.
  - `raporVeri.anaSayfa(sezonId, bugun) → Promise<object>`: numbers coerced to `Number`.
  - **The mocks** implement the same rules and messages as Tasks 1–3, including:
    - a card debt landing on the bank in `yukumlulukler`;
    - income appearing in `hareketler`;
    - the peşin edit rules from V8.
    - The mock `anaSayfa` is computed from mock state with the V2 rules.
  - **Seed states** in the mock, so the owner's preview shows every case:
    - at least 8 main categories with spending;
    - one card purchase and one cooperative purchase;
    - one overdue debt and one receivable due within 30 days;
    - more than ten upcoming rows, so the week groups appear;
    - one support income;
    - one investment purchase.

- [ ] **Step 1: Write the failing mock tests.** They mirror Task 1–3 cases:
  - kart → bank;
  - peşin two lines → no open debt;
  - vadeli → peşin refused;
  - `anaSayfa` total = sum of the V2 sources;
  - `gelirKaydet` row in `hareketler`.
- [ ] **Step 2: Run them and confirm they fail.** Expected: FAIL.
- [ ] **Step 3: Implement the real wrappers** (existing `al()` pattern), then the mocks.
- [ ] **Step 4: Run the full finans suite and confirm it passes.** This includes `ui-uyum`. Expected: all pass.
- [ ] **Step 5: Commit** with the message `Finans: v2-a veri katmani ve ornek veri`.

---

### Task 7: "Harcama gir" screen

**Files:**
- Create:
  - `web/js/finans/defter/harcama-gir.js`: the sheet, its order of questions, saving;
  - `web/js/finans/defter/harcama-kalem.js`: one line: item search, quantity, unit, pack size, stock line, total, unit price, "geçen sefer", crop, personnel.
- Modify: `web/css/finans-defter.css`
- Test: the pure parts are covered by Task 5; the screen is checked in the browser (Task 11).

**Interfaces:**
- **Consumes:** Task 5 (`harcama-hesap.js`, `kisiSuzgeci`), Task 6 (`defterVeri.harcama*`), `muhatapSecici` (`muhatap.js`), `veri.girdiEkle`, `ortak/birim.js`, and the bottom sheet styles of `defter/kaydet.js`.
- **Produces:** `harcamaGirAc({ alimId, islemNo } = {}, sonra) → Promise<void>`. Called with neither id it opens a new expense; with one of them it opens an edit. `sonra` runs after a successful save.

- [ ] **Step 1: Build the sheet. It makes one data call, `harcamaFormuVerisi()`, plus `harcamaGetir` when editing.** The fields, top to bottom, follow the spec "Harcama gir":
  1. **Ne aldın / ne için?** The item search (`kalemAra`). Picking `yeni` opens the V9 mini-form inline.
  2. **Ne kadar?**
     - Quantity, plus a unit select from `alimBirimleri(girdi.birim)`.
     - For a package unit, `Bir <birim> kaç <taban>?`.
     - For a stoklu girdi, a read-only `= <stokMiktari> <taban> stoğa girecek`.
     - The word "taban" never appears on screen.
     - Optional for a category (service) line.
  3. **Kaça?** Total TL, VAT included, with the computed `Birim fiyat: …` below it and the `oncekiFiyatMetni` line under the price.
  4. **Kimden?** `muhatapSecici` with `kisiSuzgeci('tedarikci')` and `hepsiniGoster`. On change, prefill the payment from `son_kosullar` (V15).
  5. **Ne zaman?** Defaults to today.
  6. **Nasıl ödedin?** `ODEME_SECENEKLERI` as segmented buttons:
     - Peşin → payment method;
     - Vadeli → `vadeSecenekleri`, with an optional `Vade farkı % (yıllık)`;
     - Kartla / Kooperatif → a person picker with `kisiSuzgeci('kurum')`, plus `vadeSecenekleri` defaulting to `hasat`;
     - Ürünle → crop and kg.
  7. Optional: a crop select (`Genel` by default) and `+ Kalem ekle`.
  - **Personnel line:** a line whose category has `personel_mi` shows `Kime?` with `kisiSuzgeci('personel')`.
- [ ] **Step 2: Save.**
  1. Run `harcamaDogrula`.
  2. Create any `yeni` girdis with `veri.girdiEkle`.
  3. Resolve new people with `muhatapSecici.degerAl`.
  4. Call `harcamaKaydet`, or `harcamaDuzelt` when editing.
  5. Show `bildirim('Harcama kaydedildi.')` and run `sonra`.
  - On error the sheet stays open and shows the message.
- [ ] **Step 3: Check it by hand in the mock preview at 375 px:**
  - a new two-line peşin expense;
  - a card purchase;
  - typing a new item;
  - editing an existing purchase.
- [ ] **Step 4: Run all three suites and confirm they pass.** Expected: all pass, including `boyut`.
- [ ] **Step 5: Commit** with the message `Finans: Harcama gir ekrani`.

---

### Task 8: "Gelir gir" and the income list

**Files:**
- Create:
  - `web/js/finans/defter/gelir-gir.js`: the three choices and the support/other form;
  - `web/js/finans/defter/ekran-gelirler.js`: the season's income list, each row with "Düzenle" and "İptal et".
- Modify:
  - `web/js/finans/ekran-satislar.js`: export `yeniSatisFormu(ayar, sonra, mevcut)` unchanged, for "Ürün sattım";
  - `web/js/finans/rapor/cari-duzenle.js`: "Düzenle" on a `kaynak === 'gelir'` row opens the income form with `mevcut`.

**Interfaces:**
- **Consumes:**
  - Task 6: `gelirKaydet`, `gelirGuncelle`, `gelirleriListele`;
  - `defterVeri.yukumlulukler`;
  - `odemeAc` (Task 10); until Task 10 lands, the existing `kaydetAc({yon:'giris', …})`.
- **Produces:** `gelirGirAc(sonra) → Promise<void>`; `gelirFormu({ tur, mevcut }) → Promise<{kok, kaydet()}>`.

- [ ] **Step 1: Build the choices sheet** "Ne geldi?": `Ürün sattım` → the sale form; `Destek geldi`; `Diğer gelir`.
- [ ] **Step 2: Build the form.**
  - **Fields:**
    - Destek: `Hangi destek?` (alt_tur, with the suggestions Mazot-gübre desteği, Alan bazlı destek, Fark ödemesi and Diğer);
    - Diğer: `Ne için?`;
    - both: `Hangi sezonun?` (the season select, default the current one), `Tutar`, `Tarih`, `Nereye geldi?` (yontem) and an optional `Kimden?`.
  - **Open receivable hint:** if the chosen person has open receivables, show `Bu kişiden <para> alacağın var.` with a `Tahsil et` button that opens the payment form in `giris` mode, so nothing is entered twice.
- [ ] **Step 3: Check it by hand in the mock preview:** support, other income, and the open-receivable hint.
- [ ] **Step 4: Run all three suites and confirm they pass.** Expected: all pass.
- [ ] **Step 5: Commit** with the message `Finans: Gelir gir (destek, diger gelir) ve gelir listesi`.

---

### Task 9: Harcama panel, Kalemler, Cari wiring

**Files:**
- Create:
  - `web/js/finans/defter/ekran-harcama.js`: the season's purchases. A chip filter by main category reads `durum.harcamaKalemi` from `ortak/durum.js`. Each row opens a detail: lines, payments, vade kıyası, a card/cooperative badge (`Kartla · Banka B`), `Düzenle` (→ `harcamaGirAc({alimId})`) and `İptal et`. A `+ Harcama gir` button sits at the top.
  - `web/js/finans/defter/ekran-kalemler.js`: V10. Its `Düzenle` uses `veri.girdiGuncelle` with a unit select (`TABAN_BIRIMLERI`, or `STOK_BIRIMLERI` when stoklu); unit and stoklu are disabled when `alimi_var`, with the hint `Alımı olan kalemin birimi değişmez.`.
- Delete: `web/js/finans/ekran-alimlar.js`, `web/js/finans/ekran-girdiler.js` (move their kıyas box and price history into the new files; do not copy them twice).
- Modify: `web/js/finans/rapor/cari-duzenle.js`: "Düzenle" on a peşin row → `harcamaGirAc({ islemNo })`, replacing the v2-a pointer message.

**Interfaces:**
- **Consumes:** `harcamaGirAc` (Task 7), `veri.alimlariListele`, `veri.alimKalemleri`, `veri.odemeleriListele`, `veri.vadeKiyasi`, `veri.fiyatGecmisi`, `veri.girdiGuncelle` and `defterVeri.harcamaFormuVerisi` (for `alimi_var`).
- **Produces:** screen modules `ekran` (`ad: 'Harcama'` and `ad: 'Kalemler'`) for the shell (Task 10); `durum.harcamaKalemi: string|null`.

- [ ] **Step 1: Build both screens and the Cari wiring.** Remove callers of the deleted files.
- [ ] **Step 2: Check them by hand in the mock preview:**
  - filter by Gübre;
  - edit a purchase from its detail;
  - edit a peşin harcama from Cari;
  - an item with purchases has its unit locked.
- [ ] **Step 3: Run all three suites and confirm they pass.** Expected: all pass.
- [ ] **Step 4: Commit** with the message `Finans: Harcama paneli, Kalemler, Cari pesin duzenleme`.

---

### Task 10: Ana sayfa, navigation, clean-up

**Files:**
- Create: `web/js/finans/rapor/ekran-ana.js`, `web/js/finans/rapor/halka.js` (draws the SVG and legend from `halkaDilimleri` and `halkaYollari`)
- Modify:
  - `web/js/finans/ortak/kabuk.js`:
    - `EKRANLAR`: `ana`, plus the panels `harcama`, `kalemler`, `envanter` (Stok), `kira`, `satislar`, `gelirler` (Satış ve destek), `krediler`, `maliyet` (Kâr-zarar), and `nakit` and `cari` (Nakit ve cari);
    - `ALT_BAR = ['ana', 'paneller']`, `ANA_EKRAN = 'ana'`;
    - `YONLENDIR` gets `durum→ana`, `ozet→ana`, `odemeler→nakit`, `alimlar→harcama`, `girdiler→kalemler`;
    - the "+ Kaydet" wiring is removed.
  - `web/finans.html`: remove `#kaydet-dugmesi`.
  - `web/js/finans/defter/kaydet.js`: becomes `odemeAc({ yon, muhatapId, kod }, sonra)`, opening `odemeFormu` directly with no chooser. Callers in Cari and the home screen are updated.
  - `web/js/finans/defter/kaydet-form.js`: remove `pesinFormu`.
  - `web/js/finans/rapor/durum-hesap.js`: remove the functions with no caller left; keep `yedekSatiri` and the Cari helpers.
  - `web/css/finans-rapor.css`.
- Delete: `web/js/finans/rapor/ekran-durum.js`, plus the data methods listed in V14 and their mocks.
- Test: `finans/test/ui-uyum.test.mjs` (literal module paths, mock method lists), `finans/test/rapor/ana-sayfa-hesap.test.mjs` (already there).

**Interfaces:**
- **Consumes:** `raporVeri.anaSayfa` (Task 6), Task 4, `harcamaGirAc` (Task 7), `gelirGirAc` (Task 8), `odemeAc`, `durum.harcamaKalemi`.
- **Produces:** the home screen.

- [ ] **Step 1: Build the home screen** from one `raporVeri.anaSayfa(durum.sezonId)` call, following the spec layout:
  - `Bu sezon harcama` with the total, and `harcamaAltSatiri` below it;
  - the ring with a legend that lists every slice with its amount and %; tapping a slice → V3;
  - `Yatırım (makine) bu sezon: <para> — grafiğe dahil değil`, shown only when greater than 0;
  - `Yaklaşan ödemeler` with `Gecikti` marks, grouped by `yaklasanGrupla`, each row with `Öde`, and `Tümü ›` → `#cari`;
  - `Yaklaşan alacaklar`, each row with `Tahsil et`, and `Tümü ›` → `#nakit`;
  - the two buttons `+ Harcama gir` and `+ Gelir gir`;
  - the backup line at the bottom (`yedekSatiri`).
  - **Empty season:** `Bu sezon henüz harcama yok.` plus both buttons.
- [ ] **Step 2: Change the shell, the HTML and the payment sheet.** Delete the removed files and methods.
- [ ] **Step 3: Run all three suites and confirm they pass.** Expected: all pass; `ui-uyum` is updated for the new module list.
- [ ] **Step 4: Commit** with the message `Finans: Ana sayfa ve yeni gezinme (Ana sayfa · Paneller)`.

---

### Task 11: Docs, browser check, hand-over

**Files:**
- Modify:
  - `docs/features/09-finance.md`: Navigation (9.4) gets the new bar and panels, plus a new section "Ana sayfa, Harcama gir, Gelir gir" with V1–V15 in plain words and the Known issues;
  - `docs/roadmap.md`: v2-a built on the branch, not live; next is v2-c Kira;
  - `finans/README.md`: apply order 020 … 032; 028–032 go live together with v2-a.

- [ ] **Step 1: Write the docs.**
- [ ] **Step 2: Check `?mock=1` in the browser, at 375 px and on desktop.** Each check below must work and show no console errors:
  - home: total, ring and legend; tapping "Gübre" opens Harcama filtered;
  - upcoming payments grouped by week, with `Öde` opening the payment form;
  - `+ Harcama gir`: two-line peşin, card with "Hasatta", a new item typed inline, "geçen sefer" shown;
  - edit from the Harcama detail, and a peşin edit from Cari;
  - `+ Gelir gir`: support for the previous season;
  - Kalemler with the unit locked;
  - the bottom bar shows only `Ana sayfa · Paneller`;
  - an empty season shows the empty state.
- [ ] **Step 3: Commit** with the message `Finans v2-a: belgeler`. Then send Iso screenshots and a plain-Turkish summary. Go-live (020–032, `clasp` for the backup list, the merge into main) waits for his explicit yes on each part.
