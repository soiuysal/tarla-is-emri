# ÇKS hazırla Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A manager-only "ÇKS hazırla" screen, opened from Tarlalarım, that builds the season's ÇKS beyan list (official form B layout) and the çıkarma/ekleme dilekçes from parcels + crop plan, as Excel (.xlsx) and as print/PDF.

**Architecture:** The rule (which parcel is declared, added, removed or left out) lives in one SQL function `cks_hazirla(p_yil)` (security invoker, RLS manager only); a snapshot function `cks_beyan_kaydet(p_yil)` stores the declared list as next season's baseline. The frontend door `cks` only draws: a screen, pure output builders (HTML for print, rows for Excel) and a small stored-ZIP .xlsx writer. Supabase calls go through `TarlaVeri`.

**Tech Stack:** Supabase Postgres (PGlite in tests), vanilla JS classic scripts, `node --test`.

**Spec:** `docs/superpowers/specs/2026-12-22-cks-hazirla-design.md`

## Global Constraints
- Manager only. New tables: RLS on, policy `yonetici_hepsi … using (yonetici_mi()) with check (yonetici_mi())`, `revoke all … from public, anon, authenticated`, then explicit grants to `authenticated, service_role` (pattern of `008_tarla_detay.sql`). Functions `security invoker` (`paylasilan-proje.test.mjs` allows only `yonetici_mi` as definer).
- No TC column anywhere in this feature; TC cells print empty/dotted.
- Mera parcels (`tapu_cinsi` contains "mera", any case) never get `durum` `beyan`/`ekle`.
- Files under `web/js/cks/` must not contain the words "finans" or "supabase" (`finans/test/gizlilik.test.mjs`); data only through `TarlaVeri`.
- Files ≤300 lines target, 400 hard (`test/boyut.test.js`). UI text Turkish, identifiers ASCII, buttons `.buton-birincil/-ikincil/-tehlike`, touch ≥48/40 px, confirm with `Arayuz.onayAc`, numbers with `Arayuz.sayiStr`.
- Migration file `038_cks.sql` (asistan branch holds 038–040, not live: whoever lands first keeps 038, the other renumbers; tell the asistan session).
- Not in `index.html` or `sw.js`; loaded with literal paths via `betikYukle`/`stilYukle`.

## Review Focus
1. Same parcel spelled differently between years ("Keşanoğlu" vs "KEŞANOĞLU", "Evreşe / Çeşme" vs koy+mahalle) must match, not show as both ekle and çıkar. Test: key normalisation in Task 1.
2. First season with no saved previous beyan: everything is `beyan`, no dilekçe rows, screen says there is nothing to compare with. Test in Task 1; empty-state copy in Task 3.
3. Tarla with two crops (sira 2): one row per parcel with "A + B (2. ürün)", not two rows. Test in Task 1.
4. Parcel with empty kullanılan alan or empty ada/parsel: `girmez` with a reason, never silently dropped. Test in Task 1.
5. Excel opens: valid ZIP CRCs, sheet names ≤31 chars without `/\?*[]:`, XML-escaped text (`&`, `<`). Test in Task 2.

---

### Task 1: Migration 038 and SQL tests

**Files:**
- Create: `finans/supabase/migrations/038_cks.sql`
- Test: `finans/test/tarlalar/038_cks.test.mjs`

**Interfaces:**
- Produces columns on `tarla_kadastro`: `tarim_parsel_no text, pay integer, payda integer, sulu boolean, tasarruf_sekli text, sozlesme_baslangic date, sozlesme_bitis date`.
- Produces tables `cks_beyanlari (id identity, yil int not null, koy text, mahalle text, ada text not null, parsel text not null, parsel_alani_m2 numeric, pay int, payda int, kullanilan_m2 numeric, vasif text, tarim_parsel_no text, urun text, ekim_tarihi date, sulu boolean, tasarruf_sekli text, sozlesme_baslangic date, sozlesme_bitis date, tarla_id bigint references tarlalar(id) on delete set null, olusturma_zamani)`; grants select, insert, delete.
- `cks_urun_adlari (mahsul text primary key, cks_adi text not null)` seeded: Buğday → 'BUĞDAY / EKMEKLİK', Ayçiçeği → 'AYÇİÇEĞİ / YAĞLIK', Kanola → 'KOLZA / KANOLA', Domates → 'DOMATES / SOFRALIK'; grants select, insert, update.
- `cks_ayarlari (id int primary key default 1 check (id = 1), il text, makam text, ciftci_adi text, adres text, guncelleme_zamani)`; grants select, insert, update.
- `cks_anahtar(koy text, mahalle text, ada text, parsel text) returns text` immutable: Turkish letters folded to ASCII lower case, whitespace collapsed, spaces around `/` and `-` removed, parts joined with `|`.
- `cks_hazirla(p_yil int) returns table (durum text, koy text, mahalle text, ada text, parsel text, parsel_alani_m2 numeric, pay int, payda int, kullanilan_m2 numeric, vasif text, tarim_parsel_no text, urun text, ekim_tarihi date, sulu boolean, tasarruf_sekli text, sozlesme_baslangic date, sozlesme_bitis date, tarla_id bigint, tarla_ad text, uyari text, onceki_yil int)`, `durum` ∈ `beyan | ekle | cikar | girmez`.
- `cks_beyan_kaydet(p_yil int) returns integer` (rows saved): deletes `cks_beyanlari` of that year, inserts the `beyan`+`ekle` rows of `cks_hazirla(p_yil)`.

- [ ] **Step 1: Write the failing tests** (`038_cks.test.mjs`, helpers from `../yardimci.mjs`, manager uuid inserted into `yoneticiler` as in `037_coklu_parsel.test.mjs`). Fixture: tarla T1 (yonetim `kendi_yeri`) with parcels 143/36 (Tarla, 7515 m²) and 143/37 (Mera); tarla T2 (yonetim `icar`) parcel 205/78 with `kullanilan_alan_m2` null; tarla T3 with crop and no parcel; crops 2028: T1 Buğday (sira 1, ekim_tarihi yesterday) + Domates (sira 2), T2 Arpa (ekim_tarihi in 30 days); saved 2027 beyan rows: ('EVREŞE','KEŞANOĞLU','143','36') and ('Evreşe','Keşanoğlu','999','1').
  - `cks_anahtar('Evreşe','Keşanoğlu','143','36') = cks_anahtar(' EVREŞE ','KEŞANOĞLU','143 ',' 36')`.
  - `cks_hazirla(2028)` as manager: 143/36 → `beyan`, urun `'BUĞDAY / EKMEKLİK + DOMATES / SOFRALIK (2. ürün)'`, tasarruf `'Kendi Malı'`, ekim_tarihi not null, onceki_yil 2027; 143/37 → `girmez`, uyari matches /mera/i; 205/78 → `girmez`, uyari matches /kullanılan alan/i; T3 → one `girmez` row with tarla_ad and uyari matches /ada\/parsel/i; 999/1 → `cikar`.
  - A parcel added to T1 (143/40, 1000 m²) → `ekle`.
  - Crop Arpa row → uyari matches /ÇKS ürün adı/ and urun `'ARPA'` (checked via a second sown parcel on T2 with kullanılan set), ekim_tarihi null (future date).
  - No saved previous year (`cks_hazirla(2027)` with no 2026 rows) → no `cikar`/`ekle`, onceki_yil null.
  - `cks_beyan_kaydet(2028)` returns the beyan+ekle count; calling it twice leaves the same count (replace, not append).
  - Non-manager: `cks_hazirla(2028)` returns 0 rows; insert into `cks_ayarlari` rejects.
- [ ] **Step 2: Run** `cd finans && node --test test/tarlalar/038_cks.test.mjs` → FAIL (function does not exist).
- [ ] **Step 3: Write `038_cks.sql`.** Previous year = `max(yil) < p_yil` in `cks_beyanlari`. Today = `(now() at time zone 'Europe/Istanbul')::date`. Tasarruf default from `tarlalar.yonetim_turu` (kendi_yeri → 'Kendi Malı', icar → 'Kira', musterek → 'Taahhütname'). Only `tarla_mahsul_gecmisi` rows of `p_yil` make a tarla "sown"; `girmez` rows come before `beyan` checks in a `case`.
- [ ] **Step 4: Run** the test file, then `cd finans && npm test` → all pass.
- [ ] **Step 5: Commit** `git add finans/supabase/migrations/038_cks.sql finans/test/tarlalar/038_cks.test.mjs && git commit -m "CKS: beyan hesabi ve onceki beyan kaydi (038)"`.

### Task 2: Output builders and .xlsx writer (pure, tested)

**Files:**
- Create: `web/js/cks/cks-xlsx.js` (global `CksXlsx`), `web/js/cks/cks-cikti.js` (global `CksCikti`)
- Test: `test/cks-cikti.test.js`

**Interfaces:**
- `CksXlsx.olustur(sayfalar) -> Uint8Array`; `sayfalar = [{ ad: string, satirlar: Array<Array<string|number|null>> }]`. Stored ZIP (method 0), own CRC-32, inline strings, numbers as `<v>`, minimal `styles.xml`.
- `CksXlsx.sayfaAdi(s) -> string`: strips `/\?*[]:`, ≤31 chars, never empty.
- `CksCikti.daM2(m2) -> [da, m2]` (floor of thousands, rounded remainder).
- `CksCikti.gruplar(satirlar) -> [{ koy, mahalle, baslik: 'KÖY / MAHALLE', satirlar }]` sorted by baslik, rows by ada then parsel (numeric compare when both numeric).
- `CksCikti.beyanSayfalari(satirlar, ayar, yil) -> sayfalar` (one sheet per group, form B header rows + column titles + rows + "Toplam").
- `CksCikti.dilekceSayfasi(tur, satirlar) -> sayfa` (`tur` 'cikar' | 'ekle').
- `CksCikti.beyanHtml(satirlar, ayar, yil) -> string`, `CksCikti.dilekceHtml(tur, satirlar, ayar, yil, aciklama, tarihStr) -> string`, all text escaped; TC cells empty; dilekçe TC line dotted.

- [ ] **Step 1: Failing tests** in `test/cks-cikti.test.js` (load both files with `vm` like `test/coklu-parsel.test.js`):
  - `daM2(7515.22)` → `[7, 515]`; `daM2(969)` → `[0, 969]`; `daM2(null)` → `['', '']`.
  - `gruplar` orders 143/9 before 143/36 and "EVREŞE / ÇEŞME" before "EVREŞE / KEŞANOĞLU".
  - `olustur([{ad:'A & B', satirlar:[['x<y', 3]]}])`: bytes start with `PK\x03\x04`; every entry's stored CRC equals `zlib.crc32` of its data; `xl/worksheets/sheet1.xml` contains `x&lt;y` and `<v>3</v>`; workbook lists the sheet name.
  - `sayfaAdi('EVREŞE / KEŞANOĞLU')` has no `/` and length ≤31.
  - `dilekceHtml('cikar', [row], ayar, 2028, 'Ek <b>', '22.12.2026')` contains `ZİRAAT ODASI` from `ayar.makam`, the escaped açıklama, "TOPLAM", and no 11-digit number.
  - `beyanHtml` contains each group's baslik and a "Toplam" row.
- [ ] **Step 2: Run** `node --test test/cks-cikti.test.js` → FAIL.
- [ ] **Step 3: Implement** both files.
- [ ] **Step 4: Run** the test, then `node --test "test/*.test.js"` → pass (boyut, gizlilik-free words).
- [ ] **Step 5: Commit.**

### Task 3: Screen, bridge and wiring

**Files:**
- Create: `web/js/cks/cks-ekran.js` (global `CksEkran`), `web/css/cks-yonetici.css`
- Modify: `web/js/tarlalar/tarla-veri.js` (add `cksHazirla(yil)`, `cksBeyanKaydet(yil)`, `cksAyarGetir()`, `cksAyarKaydet(ayar)`), `web/js/uygulama/yonetici-menu.js` (screen `cks`, `gorunur: false`), `web/js/uygulama/yonetici-ana.js` (bag `cks(kap)` loads tarla-veri, cks-xlsx, cks-cikti, cks-ekran and the stylesheet), `web/js/tarlalar/yonetici-tarlalar.js` (button "ÇKS hazırla" in the top row → `Kabuk.git('cks')`)
- Test: `test/cks-ekran.test.js`, update `test/yonetici-menu.test.js` if it lists rows

**Interfaces:**
- `TarlaVeri.cksHazirla(yil) -> Promise<rows>` (rpc), `cksBeyanKaydet(yil) -> Promise<number>`, `cksAyarGetir() -> Promise<ayar|null>`, `cksAyarKaydet(ayar) -> Promise` (upsert id 1).
- `CksEkran.ac(kap)`; pure helper `CksEkran.bolumler(rows) -> { beyan, ekle, cikar, girmez, oncekiYil }` (beyan list = beyan + ekle).

- [ ] **Step 1: Failing test** `test/cks-ekran.test.js`: `bolumler` splits a sample by `durum`, beyan includes ekle rows, `oncekiYil` taken from the first row with one.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement.** Screen top: season select (current and next season, `ArsivYardimci.sezonEtiketi` labels if loaded, else the year), summary line ("N parsel · X da"), buttons "Excel indir" (main) and "Yazdır / PDF". Sections: "Beyandan çıkarılacaklar (N)" and "Beyana eklenecekler (N)" each with checkbox rows (default ticked), shared "Ek açıklama" textarea, "Dilekçeyi yazdır"; "Beyana girmeyenler (N)" with reasons; collapsible "Dilekçe bilgileri" (il, makam, çiftçi adı, adres) with "Kaydet"; bottom "Beyanı kaydet" with `Arayuz.onayAc('2028 beyanı kaydedilsin mi? Gelecek sezon bununla karşılaştırılır.')`. Empty previous: "Karşılaştırılacak önceki beyan yok; dilekçe çıkmaz." Login missing: same message as Tarlalarım (`finans.html` link). Print: fill a `#cks-yazdir` box at `document.body`, add `body.cks-yazdir-acik`, inject `@page { size: A4 landscape }` for beyan / portrait for dilekçe, `window.print()`, clean up on `afterprint`. Excel: `Blob` + temporary `<a download="CKS-2028-beyan.xlsx">`.
- [ ] **Step 4: Run** all frontend tests; preview with a fetch/TarlaVeri stub page (temporary, deleted before commit) at 375 px and desktop; print preview check.
- [ ] **Step 5: Commit.**

### Task 4: First data, acceptance, docs

- [ ] Apply 038 to live (owner decision: ask Iso first).
- [ ] Import the 2027 Sheet (columns A–S and U–W only; column T is TC and is never read) into `cks_beyanlari` yil 2027 and fill the parcel ÇKS fields by key; report unmatched rows.
- [ ] Acceptance: `cks_hazirla(2027)` against saved 2026 (none) is all beyan; compare the computed 2027 list with the imported 2027 rows by key and area; list differences for Iso.
- [ ] Docs: new `docs/features/14-cks.md`, root `CLAUDE.md` index row, `docs/roadmap.md` ÇKS bullet, 03-fields.md cross-link for the new parcel columns.
- [ ] Merge to main (check overlap first), push, check the Pages run.
