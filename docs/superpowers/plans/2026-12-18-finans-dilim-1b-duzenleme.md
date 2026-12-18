# Finance slice 1b: editing, units, person picker. Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task by task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Before slice 1 goes live:
- every finance record can be corrected;
- purchase-line units are picked from a list, and the stock quantity is computed from them;
- the person picker in "+ Kaydet → Peşin harcama" is filtered and lets you add someone new.

**Architecture:** The durable part lives in the database, so the screen redesign (v2) can reuse it:
- two new migrations: `028_birim.sql` (units) and `029_duzenleme.sql` (edit functions and guards);
- one shared JS unit helper, `web/js/finans/birim.js`.

The screens get the smallest plain changes that make the functions usable, because v2 will redo them.

A correction never overwrites history silently:
- **A purchase is corrected by cancel-and-replace in one transaction.** The old row is kept as `iptal`, and the new row points back to it.
- **Payments are edited in place**, through the existing validation triggers. `guncelleme_zamani` records when the edit happened.

**Tech Stack:**
- Supabase Postgres + RLS, tested with PGlite (`node --test`);
- vanilla ES modules, with no build step and no new library.

**Spec (owner's words, 2026-12-18 review of the slice-1 mock):**
1. Units: *"taban miktari diye sorunca anlasilmiyor … gubre cuvali 50 kg ben oraya 50 kg yazarim, ya da ilac kutusu 5l 1l gibi"*. Units should come from a list (L, kg, ton …), both on purchase lines and when adding a girdi.
2. Editing: *"alimlar icin bir duzenleme secenegi yok … ben 10000 kg ure icin taban miktari 50kg yazdim"*, widened to *"butun girdilerde, kira, kredi, alim, satim, burada detaylari degistirebiliyor olmak isterim."*
3. Person picker: *"gider yazarken kisi sectigim yerde yeni kisi ekleme kismi yok. Bi de sofor icin gider eklerken neden kurumlar da cikiyor ki?"*
4. Timing: *"duzeltmeler canliya alinmadan once yapilsin, bu yaptigimiz bir v1 aslinda."* Put the durable value in the DB and keep the UI minimal (v2 redoes Durum, Nakit and Cari).

Slice-1 plan this extends: `docs/superpowers/plans/2026-12-18-finans-tek-defter-dilim-1.md`.

## Global Constraints

- Do not merge into main, `git push`, apply anything to live Supabase or run `clasp` without Iso's explicit yes. Work only on branch `finans-tek-defter-1`.
- Migrations are append-only. New work goes in `028_birim.sql` and `029_duzenleme.sql`; never edit 001–027.
- No real names, amounts or file IDs in the repo. Fixtures use invented names ("Bayi A", "Banka B").
- Never write to the "2027 Mahsul Planı" spreadsheet.
- Finance never reaches drivers, the Sheet or `index.html`. `finans/test/gizlilik.test.mjs` and `finans/test/paylasilan-proje.test.mjs` stay green.
- No new frameworks and no build step.
- Every new SQL function:
  - is `security invoker` (the default; never `security definer`);
  - has `revoke all … from public, anon`;
  - has `grant execute … to authenticated, service_role`.
- RLS policies are unchanged.
- User-facing text and every `raise exception` message are in plain Turkish. Amounts in messages use `to_char(x, 'FM999G999G990D00')` followed by ` TL`.
- There is no DELETE anywhere: cancelling is `iptal = true`, and corrections keep the old row.
- Docs (`docs/features/09-finance.md`, `finans/README.md`) are updated in the same commit as the change they describe.
- Commit messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Rulings made while planning (Iso can overturn any)

- **R1:** The stock quantity (`taban_miktar`) is computed and shown read-only, not editable. The DB rejects a line whose stock quantity disagrees with quantity × unit, because that disagreement is exactly Iso's 50 kg mistake. An editable field would be either pointless or a second way to make that mistake.
- **R2: Girdi base units are `kg`, `L`, `adet`, `da`, `saat`.** A stock girdi (`stoklu`) must be `kg`, `L` or `adet`; `da` and `saat` cover services such as spraying per dekar or tractor hire per hour.
- **R3: Purchase-line units are `kg`, `ton`, `L`, `adet`, `da`, `saat`, `çuval`, `bidon`, `kutu`, `paket`.**
  - The package units (`çuval`, `bidon`, `kutu`, `paket`) need a package size, stored in a new column `alim_kalemleri.paket_boyu`.
  - The package size is prefilled from the existing `girdiler.ambalaj_miktari`.
- **R4: Purchase edit is cancel-and-replace** (`alim_duzelt`), not an in-place update. Stock entries are only created on insert and are cancelled by the existing `iptal` trigger, so this path reuses the stock, average-cost and stock-count (sayım) guards unchanged.
  - Payments move to the new purchase.
  - The new row's `duzeltilen_alim_id` points at the old one.
- **R5: Payment and tahsilat edit is in place, by `islem_no`** (`islem_duzelt`).
  - Date, method and note can always change.
  - The amount can change only when the operation has a single row. A multi-debt payment must be cancelled and re-entered, and the message says so.
- **R6: A cash expense (peşin harcama) is edited by cancel-and-re-record** (`pesin_harcama_duzelt`), because its purchase and its payment must stay equal.
- **R7: A loan, sale or rent contract cannot be lowered below what was already paid or collected.** An AFTER UPDATE trigger reads the updated row and raises with both amounts.
- **R8: Kişi edit (name, kind) lives in the Cari detail.** The tarla screens already have their own person card.
- **R9: Existing free-text units are normalized once** (`lt`, `l`, `litre` → `L`; `kilo`, `Kg`, `KG` → `kg`; `ad`, `Adet` → `adet`). Any other unit is left as it is, and only a *change* of unit has to come from the list, so old rows stay editable.

## Review Focus

1. **Iso's exact mistake** (a 10.000 kg urea line with stock quantity 50): the DB rejects it with a plain message (Task 1 test `birim: miktar ile stok miktari uyusmazsa reddeder`).
2. **Editing a purchase whose girdi was counted (sayım) after the purchase date:** plain message, and nothing changes; the old purchase stays active (Task 2 test `alim_duzelt: sayimdan sonra duzeltme reddedilir, hicbir sey degismez`).
3. **Lowering a purchase total below what was paid:** the message names both amounts, and nothing changes (Task 2 test `alim_duzelt: odenenin altina inen toplam reddedilir`).
4. **Changing the amount of a payment that closed several debts:** refused with a message; date, method and note still change (Task 3 test `islem_duzelt: cok satirli islemde tutar degismez`).
5. **Editing the same purchase twice:** the second edit works on the new row, and the chain keeps both old rows as `iptal` (Task 2 test `alim_duzelt: ikinci duzeltme zinciri korur`).

---

### Task 1: Units in the database (`028_birim.sql`)

**Files:**
- Create: `finans/supabase/migrations/028_birim.sql`
- Test: `finans/test/stok/028_birim.test.mjs`
- Modify: `finans/README.md` (apply order 020–028)

**Interfaces:**
- Consumes:
  - `girdiler (birim, stoklu, ambalaj_miktari)` (001);
  - `alim_kalemleri` (002);
  - the latest `alim_kalemi_dogrula()` and `alim_kaydet(jsonb)` bodies (002). Grep all migrations for later `create or replace` versions and start from the newest.
- Produces:
  - `birim_normal(p text) returns text` (immutable): trims and maps the R9 aliases, otherwise returns the input trimmed.
  - `birim_carpani(p_birim text, p_taban text, p_paket_boyu numeric) returns numeric` (immutable). Compares after `birim_normal`:
    - same unit → 1;
    - `ton` with base `kg` → 1000;
    - `çuval`, `bidon`, `kutu`, `paket` → `p_paket_boyu` (null when it is null or ≤ 0);
    - anything else → null.
  - Column `alim_kalemleri.paket_boyu numeric(12,3) check (paket_boyu is null or paket_boyu > 0)`.
  - `alim_kaydet` reads the optional key `paket_boyu` on each line.
  - Trigger `girdiler_dogrula` (before insert or update) on `girdiler`.

- [ ] **Step 1: Write the failing tests.** Use `yeniVeritabani({ sonGoc: '027' })`, then `goclerUygula(db, { ilkGoc: '028' })`, following the pattern in `finans/test/defter/027_defter_duzeltme.test.mjs`.

```js
test('birim: carpan', async () => {
  // birim_carpani('ton','kg',null)=1000; ('kg','kg',null)=1; ('Lt','L',null)=1;
  // ('çuval','kg',50)=50; ('çuval','kg',null)=null; ('L','kg',null)=null
});
test('birim: miktar ile stok miktari uyusmazsa reddeder', async () => {
  // stoklu girdi 'Üre' birim 'kg'; alim_kaydet line {miktar:10000, birim:'kg', taban_miktar:50, tutar:...}
  // → rejects /Stoğa girecek miktar/
});
test('birim: stok miktari bos ise hesaplanir', async () => {
  // {miktar:20, birim:'bidon', paket_boyu:5} on an 'L' girdi → taban_miktar 100, stok_hareketleri miktar 100
  // {miktar:10, birim:'ton'} on a 'kg' girdi → taban_miktar 10000
});
test('birim: cevrilemeyen birim reddedilir', async () => {
  // {miktar:5, birim:'L'} on a 'kg' stoklu girdi → rejects /stok birimi kg/
  // {miktar:5, birim:'çuval'} with no paket_boyu → rejects /Bir çuval kaç kg/
});
test('birim: girdi birimi listeden, eski birimler normallesir', async () => {
  // before 028: insert girdiler birim 'lt' and 'Kg' and 'demet'; after 028: 'L', 'kg', 'demet' (untouched)
  // update the 'demet' row's ad → succeeds (birim not changed)
  // insert girdi birim 'demet' → rejects /Birim listeden seçilmeli/
  // insert stoklu girdi birim 'da' → rejects /Stoklu girdinin birimi kg, L ya da adet olmalı/
});
test('birim: alimi olan girdinin birimi ve stoklu durumu degismez', async () => {
  // girdi with one alım line → update birim 'kg'→'L' rejects /alımı var; birimi değiştirilemez/
  // update stoklu true→false rejects the same message; update ad succeeds
});
```

- [ ] **Step 2: Run the tests and confirm they fail.** Run: `cd finans && node --test test/stok/028_birim.test.mjs`. Expected: FAIL, because the functions and the trigger do not exist yet.

- [ ] **Step 3: Implement `028_birim.sql`.**
  - **Order:**
    1. functions;
    2. normalizing `update girdiler set birim = birim_normal(birim)`;
    3. then create the `girdiler_dogrula` trigger, so the backfill is not blocked by it;
    4. the column;
    5. replace `alim_kalemi_dogrula` and `alim_kaydet`.
  - **`girdiler_dogrula`:**
    - set `new.birim := birim_normal(new.birim)`;
    - on INSERT, or when the unit changed, require `new.birim in ('kg','L','adet','da','saat')`;
    - when `new.stoklu`, require `kg`, `L` or `adet` (on INSERT, or when the unit or `stoklu` changed);
    - on UPDATE, if the unit or `stoklu` changed and any `alim_kalemleri` row or `stok_hareketleri` row has this `girdi_id`, raise.
  - **`alim_kalemi_dogrula` keeps every existing check.** On INSERT only, for a stoklu girdi, it adds the steps below. UPDATEs of old rows are left alone.
    1. Set `new.birim := birim_normal(new.birim)`.
    2. Compute `c := birim_carpani(new.birim, g.birim, new.paket_boyu)`.
    3. If `new.miktar` is not null and `c` is null:
       - a package unit → raise `'Bir ' || new.birim || ' kaç ' || g.birim || '? Paket boyunu yaz.'`;
       - otherwise → raise `'Bu girdinin stok birimi ' || g.birim || '; alım birimi buna çevrilemiyor.'`.
    4. If `c` is not null and `taban_miktar` is null, set `new.taban_miktar := new.miktar * c`.
    5. If `c` is not null and `abs(new.taban_miktar - new.miktar * c) > 0.001`, raise `'Stoğa girecek miktar (…) miktar × birimle uyuşmuyor; … olmalı.'` with both numbers and the base unit.
    6. The old rule, `taban_miktar` > 0 when the girdi is stoklu, still applies after these steps.
  - The trigger must stay BEFORE INSERT, so the stock trigger (AFTER INSERT) sees the computed `taban_miktar`.

- [ ] **Step 4: Run all suites and confirm they pass.** Run: `cd finans && npm test`. Expected: all pass, including `paylasilan-proje` (sequential numbers, invoker functions).

- [ ] **Step 5: Commit** `028_birim.sql`, the test and the README line, with the message `Finans 028: birim listesi, paket boyu, stok miktari hesabi`.

---

### Task 2: Purchase edit and "not below paid" guards (`029_duzenleme.sql`, part 1)

**Files:**
- Create: `finans/supabase/migrations/029_duzenleme.sql`
- Test: `finans/test/defter/029_duzenleme.test.mjs`

**Interfaces:**
- Consumes:
  - `alim_kaydet(jsonb)` with `paket_boyu` (Task 1);
  - `alim_odenecek_toplam(bigint)`;
  - `odemeler`;
  - the `stok_alim_iptali` trigger (004);
  - `kredi_borcu(bigint)` (021);
  - `satislar.net_tutar`, `satis_tahsilatlari`, `kira_sozlesmeleri.anlasilan_tutar`, `kira_odemeleri`.
- Produces:
  - column `alimlar.duzeltilen_alim_id bigint references alimlar (id)`;
  - `alim_duzelt(p_alim_id bigint, p_taslak jsonb) returns bigint`, which returns the new purchase id. `p_taslak` has the same shape as `alim_kaydet`.
  - AFTER UPDATE triggers `krediler_odenen_koru`, `satislar_tahsil_koru` and `kira_sozlesmeleri_odenen_koru`.

- [ ] **Step 1: Write the failing tests** (base `sonGoc: '028'`, then apply `029`).

```js
test('alim_duzelt: yeni alim, eski iptal ve bagli, odemeler tasinir', async () => {
  // alım 10.000 TL vadeli, ödeme 3.000 → alim_duzelt(id, {...same, kalemler tutar 12.000})
  // old.iptal = true; new.duzeltilen_alim_id = old.id; odemeler.alim_id = new for the 3.000 row
  // alim_ozeti for new: odenecek 12.000, odenen 3.000; yukumlulukler has no row for old
});
test('alim_duzelt: stok ve ortalama maliyet yeni miktarla', async () => {
  // stoklu 'Üre' kg: line miktar 10000 birim kg tutar 100000 → duzelt to miktar 8000 tutar 80000
  // stok_miktari(girdi, today) = 8000; ortalama_maliyet = 10
});
test('alim_duzelt: odenenin altina inen toplam reddedilir', async () => {
  // paid 5.000, new total 4.000 → rejects /5\.000,00 TL ödenmiş; yeni toplam 4\.000,00 TL bundan az olamaz/
  // old purchase still not iptal; no new purchase row
});
test('alim_duzelt: sayimdan sonra duzeltme reddedilir, hicbir sey degismez', async () => {
  // stoklu alım 2026-11-01, sayım 2026-11-10 → alim_duzelt rejects /sayım/; counts of alimlar unchanged
});
test('alim_duzelt: ikinci duzeltme zinciri korur', async () => {
  // duzelt A→B, then duzelt B→C: A,B iptal; C.duzeltilen_alim_id = B; B.duzeltilen_alim_id = A
});
test('alim_duzelt: iptal edilmis ve pesin harcama alimi reddedilir', async () => {
  // iptal alım → /İptal edilmiş alım düzenlenemez/
  // alım with islem_no (pesin_harcama_kaydet) → /peşin harcama; peşin harcamayı düzenle/
});
test('koruma: kredi, satis, kira odenenin altina inemez', async () => {
  // kredi 100.000 (0 faiz), ödeme 40.000 → update tutar 30.000 rejects /40\.000,00 TL ödenmiş/; tutar 50.000 ok
  // satis net 60.000, tahsilat 50.000 → update miktar_ton so net 45.000 rejects /50\.000,00 TL tahsil edilmiş/
  // kira anlasilan 20.000, ödeme 15.000 → update anlasilan 10.000 rejects /15\.000,00 TL ödenmiş/
});
```

- [ ] **Step 2: Run the tests and confirm they fail.** Run: `cd finans && node --test test/defter/029_duzenleme.test.mjs`. Expected: FAIL.

- [ ] **Step 3: Implement part 1 of `029_duzenleme.sql`.** The body of `alim_duzelt`, in this order:
  1. Lock the old row `for update`.
  2. Reject it if it is `iptal`, or if `islem_no is not null`, which marks a peşin harcama.
  3. Insert the new purchase with `alim_kaydet(p_taslak)`, then set its `duzeltilen_alim_id`.
  4. Compute the paid amount as the sum of the old purchase's non-cancelled `odemeler`. If it exceeds `alim_odenecek_toplam(new)`, raise the message in the test.
  5. `update odemeler set alim_id = new where alim_id = old and not iptal`.
  6. `update alimlar set iptal = true where id = old`. The existing stock trigger cancels the stock entries, or raises on a stock count, which rolls back the whole call.

  The three guard triggers:
  - sum the same rows that `kredi_odemesi_dogrula`, `satis_tahsilati_dogrula` and the kira payment check sum (read those bodies and mirror their `where`);
  - skip when `new.iptal`;
  - kira: mirror only the TL check in `005_kira.sql`'s payment trigger.

- [ ] **Step 4: Run all suites and confirm they pass.** Run: `cd finans && npm test`. Expected: all pass.

- [ ] **Step 5: Commit** with the message `Finans 029: alim duzeltme ve odenenin altina inme korumasi`.

---

### Task 3: Payment, tahsilat and peşin harcama edit (`029_duzenleme.sql`, part 2)

**Files:**
- Modify: `finans/supabase/migrations/029_duzenleme.sql` (not yet applied anywhere, so appending to it is allowed)
- Test: `finans/test/defter/029_duzenleme.test.mjs`

**Interfaces:**
- Consumes:
  - `odemeler`, `kira_odemeleri`, `kredi_odemeleri`, `satis_tahsilatlari` (all with `islem_no`, `tarih`, `tutar`, `yontem`, `notlar`);
  - `alim_islem_iptal(uuid)`;
  - `pesin_harcama_kaydet(jsonb)` (027);
  - `odeme_kaydet(jsonb)` (025).
- Produces:
  - `islem_getir(p_islem_no uuid) returns jsonb`. It returns `{ tur: 'pesin'|'odeme', yon: 'cikis'|'giris', tarih, yontem, not, satirlar: [{kaynak:'alim'|'kira'|'kredi'|'satis', kaynak_id, tutar}], pesin: null | {kategori_id, personel_id, muhatap_id, mahsul, aciklama, tutar, tarih, yontem, not} }`.
    - It only reads rows that are not `iptal`.
    - It raises `'İşlem bulunamadı.'` when there are none.
  - `islem_duzelt(p_islem_no uuid, p_taslak jsonb) returns uuid`. `p_taslak` is `{tarih, yontem, not, tutar?}`, and the function returns the same `islem_no`.
  - `pesin_harcama_duzelt(p_islem_no uuid, p_taslak jsonb) returns bigint`. `p_taslak` has the `pesin_harcama_kaydet` shape, and the function returns the new purchase id.

- [ ] **Step 1: Write the failing tests.**

```js
test('islem_getir: odeme ve pesin harcama', async () => {
  // odeme_kaydet closing two alım debts → tur 'odeme', 2 satirlar with kaynak 'alim'
  // pesin_harcama_kaydet → tur 'pesin', pesin.kategori_id / tutar match the taslak
});
test('islem_duzelt: tek satirda tarih, yontem, not ve tutar degisir', async () => {
  // kredi payment 10.000 → islem_duzelt {tarih:'2027-01-05', yontem:'havale', not:'x', tutar: 8000}
  // row updated in place, same id, guncelleme_zamani > olusturma_zamani; kredi kalan += 2.000
});
test('islem_duzelt: cok satirli islemde tutar degismez', async () => {
  // odeme_kaydet closing 2 debts → {tutar: 1} rejects /birden çok borcu kapatıyor/
  // {tarih, yontem:'kart', not} (no tutar) → both rows updated
});
test('islem_duzelt: kurallar gecerli', async () => {
  // tutar above remaining debt → /aşıyor/ (existing trigger text); nothing changed
  // pesin islem → /peşin harcama; peşin harcamayı düzenle/
});
test('pesin_harcama_duzelt: eski iptal, yeni kayit, borc kalmaz', async () => {
  // pesin 500 → duzelt to 700: old alım and odeme iptal; yukumlulukler has no open 'alim' row; defter nakit shows 700
  // non-pesin islem → /peşin harcama değil/
});
```

- [ ] **Step 2: Run the tests and confirm they fail.** Run: `cd finans && node --test test/defter/029_duzenleme.test.mjs`. Expected: the new tests fail.

- [ ] **Step 3: Implement the three functions.**
  - **`islem_duzelt`:**
    - In each of the four tables, update `tarih`, `yontem` and `notlar` where `islem_no = p and not iptal`, using `coalesce(taslak value, current)`.
    - If the taslak contains `tutar` and the operation has more than one row, raise `'Bu ödeme birden çok borcu kapatıyor; tutarını değiştirmek için iptal edip yeniden gir.'`. If it has exactly one row, update `tutar` too.
    - The existing triggers enforce the remaining-debt and date rules.
  - **`pesin_harcama_duzelt`:** call `alim_islem_iptal(p)` and then `pesin_harcama_kaydet(p_taslak)`.

- [ ] **Step 4: Run all suites and confirm they pass.** Expected: all pass.

- [ ] **Step 5: Commit** with the message `Finans 029: odeme, tahsilat ve pesin harcama duzeltme`.

---

### Task 4: Unit helper and the purchase and girdi forms

**Files:**
- Create: `web/js/finans/birim.js`
- Modify: `web/js/finans/ekran-alimlar.js` (`kalemSatiri`, around lines 139–200)
- Modify: `web/js/finans/ekran-girdiler.js` (`yeniGirdi`)
- Test: `finans/test/birim.test.mjs`

**Interfaces:**
- Produces (from `birim.js`):
  - `TABAN_BIRIMLERI = ['kg','L','adet','da','saat']`
  - `STOK_BIRIMLERI = ['kg','L','adet']`
  - `PAKET_BIRIMLERI = ['çuval','bidon','kutu','paket']`
  - `birimNormal(s) → string`: the same aliases as SQL `birim_normal`.
  - `birimCarpani(birim, taban, paketBoyu) → number|null`: the same rules as SQL `birim_carpani`.
  - `alimBirimleri(taban) → string[]`:
    - `kg` → `['kg','ton','çuval','paket']`;
    - `L` → `['L','bidon','kutu','paket']`;
    - `adet` → `['adet','kutu','paket']`;
    - `null` or a non-stock unit → `['kg','ton','L','adet','da','saat','çuval','bidon','kutu','paket']`.
  - `stokMiktari(miktar, birim, taban, paketBoyu) → number|null`: `miktar × birimCarpani`, or null.

- [ ] **Step 1: Write the failing test** `finans/test/birim.test.mjs`. Its assertions are the same values as the Task 1 `birim: carpan` test, plus the following:

```js
assert.deepEqual(alimBirimleri('kg'), ['kg','ton','çuval','paket']);
assert.equal(stokMiktari(20, 'bidon', 'L', 5), 100);
assert.equal(stokMiktari(10, 'ton', 'kg', null), 10000);
assert.equal(stokMiktari(5, 'çuval', 'kg', null), null);
```

- [ ] **Step 2: Run it and confirm it fails.** Run: `cd finans && node --test test/birim.test.mjs`. Expected: FAIL.

- [ ] **Step 3: Implement `birim.js`, then the forms.**
  - **Purchase line:**
    - The unit becomes a `<select>` built from `alimBirimleri(girdi?.birim)`, and it is rebuilt when the girdi changes.
    - When a package unit is picked, show the field `Bir <birim> kaç <taban>?`, prefilled from `girdi.ambalaj_miktari`.
    - Replace the "Taban miktar" input with the read-only line `= <stokMiktari> <taban> stoğa girecek`, shown only for a stoklu girdi.
    - Send `paket_boyu` in the line taslak, and leave `taban_miktar` out (the DB computes it).
    - The word "taban" must not appear in any visible text.
  - **New girdi:** the unit becomes a `<select>` of `TABAN_BIRIMLERI`. When "Stoklu" is checked, the options narrow to `STOK_BIRIMLERI`.
  - Also update `alim-taslagi.js` if it validates `taban_miktar`. Keep `finans/test/alim-taslagi.test.mjs` green by changing its expectations only where they asserted the removed field.

- [ ] **Step 4: Run the finans suite and confirm it passes.** Expected: all pass.

- [ ] **Step 5: Commit** with the message `Finans: birim listeden, paket boyu, stoga girecek miktar`.

---

### Task 5: Data layer and mocks for editing

**Files:**
- Modify:
  - `web/js/finans/veri.js` and `web/js/finans/veri-mock.js`;
  - `web/js/finans/defter/veri-defter.js` and `defter/veri-defter-mock.js`;
  - `web/js/finans/ortak/veri-ortak.js` and `ortak/veri-ortak-mock.js`.
- Test:
  - `finans/test/defter/veri-defter-mock.test.mjs` (extend);
  - `finans/test/veri-mock-duzenleme.test.mjs` (new).

**Interfaces:**
- Consumes: `alim_duzelt`, `islem_getir`, `islem_duzelt`, `pesin_harcama_duzelt` (Tasks 2–3).
- Produces:
  - `veri.alimDuzelt(alimId, taslak) → Promise<number>`: rpc `alim_duzelt`.
  - `veri.krediGuncelle(krediId, k) → Promise<void>`: update `banka, tutar, faiz_yillik_yuzde, kullanim_tarihi, vade_tarihi, masraf_tutari, kullanim_amaci, notlar`.
  - `veri.satisGuncelle(satisId, s) → Promise<void>`: update `mahsul, tarih, alici_id, miktar_ton, birim_fiyat, stopaj_yuzde, diger_kesinti, beklenen_tahsilat, notlar`.
  - `veri.girdiGuncelle(girdiId, g) → Promise<void>`: update `ad, kategori, birim, stoklu, ambalaj_miktari`.
  - `defterVeri.islemGetir(islemNo) → Promise<object>`, `defterVeri.islemDuzelt(islemNo, taslak) → Promise<string>` and `defterVeri.pesinHarcamaDuzelt(islemNo, taslak) → Promise<number>`.
  - `veriOrtak.muhatapGuncelle(id, {ad, tur}) → Promise<void>` and `veriOrtak.muhatapEkle(ad, tur) → Promise<{id, ad, tur}>`.
  - The mocks implement the same rules and throw the same Turkish messages for:
    - a total below what was paid;
    - a multi-row amount change;
    - a peşin harcama sent to `islemDuzelt` instead of `pesinHarcamaDuzelt`.

- [ ] **Step 1: Write the failing mock tests**, mirroring the Task 2 and 3 cases:
  - `alimDuzelt` below paid throws `/ödenmiş/`;
  - `islemDuzelt` with `tutar` on a 2-row operation throws `/birden çok borcu/`;
  - `pesinHarcamaDuzelt` leaves no open debt in `yukumlulukler()`;
  - `krediGuncelle` below paid throws `/ödenmiş/`.
- [ ] **Step 2: Run the tests and confirm they fail.** Expected: FAIL.
- [ ] **Step 3: Implement the real functions** as thin wrappers using the existing `al()` pattern, then implement the mocks.
- [ ] **Step 4: Run the finans suite and confirm it passes.** Expected: all pass.
- [ ] **Step 5: Commit** with the message `Finans: duzenleme veri katmani ve ornek veri`.

---

### Task 6: "Düzenle" buttons and the person picker

**Files:**
- Modify:
  - `web/js/finans/ekran-alimlar.js` (`ayrinti`, `yeniAlimFormu`)
  - `web/js/finans/ekran-krediler.js` (`yeniKrediFormu`)
  - `web/js/finans/ekran-satislar.js` (`yeniSatisFormu`)
  - `web/js/finans/ekran-girdiler.js` (`yeniGirdi`)
  - `web/js/finans/rapor/ekran-cari.js` (`ayrintiAc`)
  - `web/js/finans/defter/kaydet-form.js` (`odemeFormu`, `pesinFormu`)
  - `web/js/finans/muhatap.js` (`muhatapSecici`)
- Test: `finans/test/ui-uyum.test.mjs` (extend, if it holds the UI string checks); otherwise check in the browser (Task 7).

**Interfaces:**
- Consumes: everything Task 5 produces.
- Produces:
  - `muhatapSecici(muhataplar, varsayilanTur, suz, etiket, secenek = {})`. `secenek` is `{ hepsiniGoster?: boolean, ekle?: (ad, tur) => Promise<{id, ad}> }`, and the function returns an extra method `suzgecDegistir(suz, varsayilanTur)`.
    - When `hepsiniGoster` is set, an option `Hepsini göster` lists every person.
    - The existing `+ Yeni ekle…` option is relabelled `+ Yeni kişi…`.

- [ ] **Step 1: Turn each existing "new" form into an edit form.**
  - **Pattern:** each form function takes an optional `mevcut` record. When it is given, the title becomes "… düzenle", the fields are prefilled, and saving calls the matching Task 5 update function.
  - **Buttons:** add a `Düzenle` button:
    - in the purchase detail (`ayrinti`), loading lines with `veri.alimKalemleri`;
    - on each loan row and each sale row;
    - on each girdi row. For a girdi that already has a purchase, the unit and "Stoklu" are disabled, with the hint `Alımı olan girdinin birimi değişmez.`.
- [ ] **Step 2: Add two buttons to the Cari detail.**
  - **`Kişiyi düzenle`** (name and kind) at the top.
  - **`Düzenle`** beside each `İptal et`. It calls `islemGetir`, then:
    - for `tur === 'pesin'`, opens `pesinFormu({ mevcut: r.pesin, islemNo })` (new signature `pesinFormu(secenek = {})`; with `islemNo` saving calls `pesinHarcamaDuzelt(islemNo, taslak)`);
    - otherwise, opens a small form (Tarih, Ödeme şekli, Not, and Tutar only when `satirlar.length === 1`) that calls `islemDuzelt`.
    - On success it shows `Kaydedildi.` and refreshes.
- [ ] **Step 3: Switch `pesinFormu` to `muhatapSecici`** with `hepsiniGoster: true` and `ekle: veriOrtak.muhatapEkle`.
  - **Filter:** when the chosen category is `personel_mi`, show `sofor` and `isci` (default kind `sofor`); otherwise show `tedarikci`, `kurum` and `diger` (default kind `tedarikci`).
  - **Category change:** changing the category calls `suzgecDegistir`.
  - **Borç öde and Para girdi:** leave `odemeFormu` unchanged. It lists only people with open items, by design.
- [ ] **Step 4: Run all three suites and confirm they pass.** Run: `cd finans && npm test`, then from the root `node --test "test/*.test.js"` and `node --test "apps-script/test/*.test.js"`. Expected: all pass, including `gizlilik`.
- [ ] **Step 5: Commit** with the message `Finans: Duzenle dugmeleri ve suzulen kisi secici`.

---

### Task 7: Docs, browser check, hand-over

**Files:**
- Modify:
  - `docs/features/09-finance.md`: a new section "Düzeltme" with the R1–R9 rules in plain words;
  - `finans/README.md`: apply order 020–029;
  - `docs/superpowers/plans/2026-12-18-finans-tek-defter-dilim-1.md`: Task 17 Step 3 says 020–029;
  - the roadmap line, if it mentions the edit gap.

- [ ] **Step 1: Write the docs.**
- [ ] **Step 2: Check `?mock=1` in the browser, at 375 px and on desktop.** Each check below must work and show no console errors:
  - a purchase with `20 bidon × 5 L` shows `= 100 L stoğa girecek`;
  - editing that purchase to 10 bidon updates the stock;
  - lowering a paid purchase below what was paid shows the message;
  - editing a payment's date in Cari;
  - editing a peşin harcama amount;
  - a personnel expense lists only drivers and workers, `Hepsini göster` lists everyone, and `+ Yeni kişi…` adds and selects someone;
  - a girdi with a purchase has its unit locked.
- [ ] **Step 3: Commit** with the message `Finans 1b: belgeler`. Then report to Iso in plain Turkish, with screenshots. Merge, push, live apply (now 020–029) and `clasp` each still wait for his explicit yes.
