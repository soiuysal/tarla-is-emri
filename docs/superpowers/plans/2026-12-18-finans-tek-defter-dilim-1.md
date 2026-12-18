# Finance single ledger, slice 1: ledger + Durum / Nakit / Cari — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** One ledger view over today's finance tables (purchases, payments, rent, loans, sales), with obligations and settlements, the Durum / Nakit / Cari reports and the "+ Kaydet" quick record, in a new token-based navigation; Özet and Ödemeler retire.

**Architecture:** Each future sub-door publishes its money events as a `security_invoker` view with one fixed row shape (`stok_defteri`, `kira_defteri`, `kredi_defteri`, `urun_defteri`); `defter_hareketleri` is their union and `yukumlulukler` (obligations) is derived from it, so no figure is typed twice. Payments stay in their sub-door's own table (`odemeler`, `kira_odemeleri`, new `kredi_odemeleri`, new `satis_tahsilatlari`); `odeme_kaydet` spreads one payment over several obligations by calling each sub-door's documented function. Reports (`rapor_*` SQL functions) read only the ledger; the browser gets sub-door folders `ortak/`, `defter/`, `rapor/` while the old tabs keep working from the folder root.

**Tech Stack:** Supabase Postgres + RLS, PGlite tests (`node --test`), vanilla ES modules, no build step, `web/css/tema.css` tokens.

**Spec:** `docs/superpowers/specs/2026-12-17-finans-tek-defter-design.md` (approved 2026-12-17, commit 2f00cbb). Read "Core concepts", "Screens", "Review of today's pages", "Finance sub-doors" and "Delivery slices" before starting.

## Global Constraints

- All hard rules of root `CLAUDE.md`. Finance never reaches drivers, the Sheet or `index.html`; `finans/test/gizlilik.test.mjs` stays green and is never weakened.
- No framework, no build step, no new service. UI text Turkish, code identifiers ASCII, docs English.
- Migrations are append-only, one global sequence, named `NNN_<sub-door>_<topic>.sql`. **Numbers:** main has 001–016; 017–019 (`isletme`/`api`, read copy) are on branch `supabase-hiz-1` (also merged into `makine-parkuru` and `worktree-hava-durumu`) and are **already applied live** (2026-12-17). This plan takes **020–026**. Task 0 re-checks that no branch has claimed these numbers.
- Every new table: `ciftlik_id uuid not null default finans_ciftlik() references isletme.ciftlikler (ciftlik_id)`, RLS policy `finans_kapisi(ciftlik_id, 'finans.<sub-door>')`, no DELETE grant (cancel flag `iptal`), listed in `YEDEK_TABLOLARI_`, a PGlite test.
- Every new view: `with (security_invoker = true)`; every new function and view gets explicit grants (default privileges revoke everything, `007_rls.sql`): `grant select` / `grant execute` to `authenticated, service_role`.
- Base currency TL, amounts VAT included. Season 1 September – 31 August. "Today" is Europe/Istanbul (`bugun()` in SQL, `Bicim.bugunIso()` in JS); every report function takes `p_bugun date default null` so tests pin the day.
- Money formatting only via `Bicim.paraStr` ("1.234,50 TL"). Status never colour alone.
- New finance files: target 300, hard 400 lines (checked by `test/boyut.test.js` from Task 9 on). New CSS has no hex codes (`test/tema.test.js`).
- Do not write to "2027 Mahsul Planı". No real names, amounts or file IDs in the repo (fixtures use "Bayi A", "Sahip B", "Banka D", "Alıcı C").
- Work in worktree `.claude/worktrees/finans-tek-defter-1` on branch `finans-tek-defter-1`, one commit per task there. **Merging to main, pushing, applying migrations to live Supabase and `clasp push` happen only after Iso's explicit yes** (Task 17).

### Ledger row shape (every `<sub-door>_defteri` view, exactly these 18 columns in this order)
`ciftlik_id uuid, kaynak text, kaynak_id bigint, yukumluluk text, durum text, yon text, tarih date, sezon_id bigint, muhatap_id bigint, ne text, mahsul text, tarla_id bigint, birim text, miktar numeric, tl_karsilik numeric, yontem text, islem_no uuid, aciklama text`
- `kaynak`: `alim`, `alim_odeme`, `kira`, `kira_odeme`, `kredi`, `kredi_odeme`, `satis`, `satis_tahsilat`. `kaynak_id` is that table's `id`.
- `yukumluluk`: obligation code `'<alim|kira|kredi|satis>:' || id`; null for events that settle nothing (loan disbursement, loan fee).
- `durum`: `beklenen` (an obligation, full amount, `tarih` = due date or null) or `gerceklesen` (money or product moved). `plan` and `maliyet` arrive in later slices.
- `yon`: `cikis` (we pay) or `giris` (we receive). `birim`: `TL` or `kg`. `tl_karsilik` = `miktar` for TL, null for kg (valuation is slice 3). `tarla_id` is null in slice 1.
- `ne` (slice 1, coarse): `alim`, `kira`, `kredi`, `kredi_kullanimi`, `kredi_masrafi`, `satis`. Category-level `ne` comes with Kâr-zarar (slice 5).
- Rows of cancelled sources and cancelled payments are never in the ledger.
- `ciftlik_id` for rows from old tables (no column yet) is `finans_ciftlik()`.
- Naming note: the spec suggests `<sub-door>_hareketleri`; `stok_hareketleri` is already a table (004), so the views are `<sub-door>_defteri`.

### Calls made in this plan (Iso can correct)
- Durum shows **no profit figure** in slice 1 (money in/out, ödenecek, alınacak, next 3 months, panel lines). A profit number before Kâr-zarar exists would be a second total that disagrees with Maliyet (spec anti-goal). The plan/actual result arrives with slice 5.
- Nakit starts each season at 0 TL (no bank balance is recorded). "Gereken ek para" is the deepest point of that line.
- Overdue unpaid items show in the current month of Nakit; items with no date (rent without instalments, loans without due date) are listed under "Tarihi belli olmayanlar", not in a month.
- Payments of a cancelled purchase, rent or loan drop out of every report (as today's Alımlar already warns).
- "+ Kaydet" offers "Para çıktı" and "Para girdi" now; "Ürün teslim ettim" and "Ürün sattım" come with the product depot (slice 3). Mahsup is not in slice 1.
- A rent payment "ürünle" settles the rent but is not cash out. A purchase paid in kind is a kg obligation, shown in Cari, never in Nakit.
- The backup warning fires after 48 h (backup is daily, 9.5), not after 8 days as on today's Özet.

## Review Focus

- An obligation with no due date (rent, loan without vade) must still appear in Cari and in Nakit's "Tarihi belli olmayanlar", never vanish. Test: Task 7 `tarihsiz borc Cari ve Nakit listesinde`.
- An unpaid item from an earlier season must appear in this month's Nakit and in Cari as "Gecikti". Test: Task 7 `gecmis sezonun gecikmis borcu bu aya duser`.
- Anything paid or owed in kind (rent "ürünle", purchase "ürünle") never counts as cash. Tests: Task 5 `urunle kira odemesi nakit degil`, Task 7 `urunle borc yalniz Cari kg`.
- Cancelling a purchase that already has payments removes both the debt and its payments from every report. Test: Task 4 `iptal edilen alim ve odemeleri defterde yok`.
- Month and season edges: a payment on 31 Aug belongs to the old season's August, one on 1 Sep to the new one. Test: Task 7 `31 Agustos ve 1 Eylul dogru aya duser`.

---

### Task 0: Preflight (no code)

**Files:** none.

- [ ] **Step 1:** In the main checkout run `git branch --contains supabase-hiz-1 main` and `git ls-tree --name-only main finans/supabase/migrations/`. Expected: main contains 017–019. **If not, stop** and ask the session owner / Iso to merge `supabase-hiz-1` into main first (it is live already; this plan needs `isletme.ciftlikler`).
- [ ] **Step 2:** For every local branch, list migrations above 019: `for b in $(git for-each-ref --format='%(refname:short)' refs/heads); do git ls-tree --name-only $b finans/supabase/migrations/ | sed 's#.*/##' | awk -F_ -v b=$b '$1>19{print b": "$0}'; done`. Expected: nothing. If a number in 020–026 is taken, shift this plan's numbers up and note it in `docs/roadmap.md`.
- [ ] **Step 3:** Create the worktree: `git worktree add .claude/worktrees/finans-tek-defter-1 -b finans-tek-defter-1 main`, `cd` into it, `cd finans && npm ci && npm test`, then `cd .. && node --test "test/*.test.js" && node --test "apps-script/test/*.test.js"`. Expected: all green (baseline).

---

### Task 1: Test layout and the `ortak` farm/permission helpers

**Files:**
- Modify: `finans/package.json` (test glob), `finans/test/yardimci.mjs`
- Create: `finans/supabase/migrations/020_ortak_ciftlik.sql`
- Test: `finans/test/ortak/020_ortak_ciftlik.test.mjs`
- Docs: `docs/features/09-finance.md` (new 9.8 "Sub-doors"), `finans/CLAUDE.md`

**Interfaces:**
- Produces (SQL): `finans_ciftlik() returns uuid` (stable, security definer, `search_path = public, isletme, pg_temp`; the `ciftlik_id` of `isletme.ciftlikler` row `kod = 'pilot'`). `finans_kapisi(p_ciftlik uuid, p_kapi text) returns boolean` = `yonetici_mi() and p_ciftlik = finans_ciftlik()`; `p_kapi` is the permission door (`finans.defter`, `finans.kredi`, …), unused until roles R4 swap the body to `isletme.izin_kapsami`.
- Produces (tests): `yeniVeritabani({ sonGoc } = {})` applies migrations whose number ≤ `sonGoc` (all when omitted); `goclerUygula(db, { ilkGoc })` applies the rest. `tabloKurallariniDogrula(db, tablo, kapi)` asserts the Global Constraints table rules.

- [ ] **Step 1: Write the failing test** `finans/test/ortak/020_ortak_ciftlik.test.mjs` (import helpers from `../yardimci.mjs`):
  - `finans_ciftlik pilot ciftligi verir`: `select finans_ciftlik() = (select ciftlik_id from isletme.ciftlikler where kod = 'pilot')` → `true`.
  - `finans_kapisi yalniz yonetici ve pilot ciftlik`: a user in `yoneticiler` gets `true` for `finans_ciftlik()`, `false` for `gen_random_uuid()`; a user not in `yoneticiler` and anon get `false` (use `kullaniciOlarak`).
  - `yeniVeritabani sonGoc ile durur`: `yeniVeritabani({ sonGoc: '016' })` has no `isletme` schema; after `goclerUygula(db, { ilkGoc: '017' })` it has.
- [ ] **Step 2:** In `finans/package.json` set `"test": "node --test \"test/*.test.mjs\" \"test/*/*.test.mjs\""`. Run `cd finans && node --test test/ortak/020_ortak_ciftlik.test.mjs`. Expected: FAIL (`finans_ciftlik` does not exist).
- [ ] **Step 3: Implement** `020_ortak_ciftlik.sql` (the two functions, `revoke all … from public, anon`, `grant execute … to authenticated, service_role`) and the helpers in `yardimci.mjs`. `tabloKurallariniDogrula` checks: column `ciftlik_id` is `uuid`, not null, default contains `finans_ciftlik()`; `relrowsecurity` is on; a policy's `qual` contains `finans_kapisi(ciftlik_id, '<kapi>'`; `has_table_privilege('authenticated', tablo, 'DELETE')` and `has_table_privilege('anon', tablo, 'SELECT')` are false.
- [ ] **Step 4:** Run `cd finans && npm test`. Expected: all PASS, including the old `test/*.test.mjs`.
- [ ] **Step 5: Docs.** `09-finance.md` new "## 9.8 Sub-doors": door/file layout from the spec ("Finance sub-doors"), the table ownership map (`ortak`: `sezonlar`, `muhataplar`, `ayarlar`, `yoneticiler`, `gider_kategorileri`, `tarlalar` and the field-detail tables; `defter`: `finansman_oranlari`; `plan`: `mazot_katsayilari`, `mahsul_satis_tarihleri`; `stok`: `girdiler`, `girdi_dozlari`, `alimlar`, `alim_kalemleri`, `odemeler`, `sayimlar`, `stok_hareketleri`, `kullanim_dagitimlari`; `kira`: `kira_*`; `kredi`: `krediler`, `kredi_odemeleri`; `urun`: `satislar`, `satis_tahsilatlari`), "`ortak` tables are shared reference, readable by every sub-door", and the `finans_kapisi` rule. `finans/CLAUDE.md`: new-table rule now names `finans_kapisi` + `ciftlik_id`; tests live in `test/<sub-door>/`.
- [ ] **Step 6: Commit** `git add finans/package.json finans/test/yardimci.mjs finans/test/ortak finans/supabase/migrations/020_ortak_ciftlik.sql docs/features/09-finance.md finans/CLAUDE.md && git commit -m "Finans ortak: ciftlik ve izin kapisi yardimcilari, alt kapi test duzeni"`

---

### Task 2: `kredi` sub-door — bank as a person, repayments, `kredi_defteri`

**Files:**
- Create: `finans/supabase/migrations/021_kredi_defter.sql`
- Test: `finans/test/kredi/021_kredi_defter.test.mjs`
- Docs: `09-finance.md` (9.8 bullet "kredi")

**Interfaces:**
- Consumes: `finans_ciftlik()`, `finans_kapisi()` (Task 1).
- Produces: column `krediler.muhatap_id bigint references muhataplar`; `kredi_borcu(p_kredi_id bigint) returns numeric` = `tutar + coalesce(round(tutar * faiz_yillik_yuzde / 100 * (vade_tarihi - kullanim_tarihi) / 365, 2), 0)`; table `kredi_odemeleri (id, ciftlik_id, kredi_id, tarih, tutar numeric(14,2) > 0, yontem in ('nakit','havale','kart','cek'), islem_no uuid, notlar, iptal, olusturma_zamani, guncelleme_zamani)`; `kredi_odemesi_ekle(p_kredi_id bigint, p_tarih date, p_tutar numeric, p_yontem text, p_not text, p_islem_no uuid) returns bigint`; `kredi_islem_iptal(p_islem_no uuid) returns integer` (rows set `iptal`); view `kredi_defteri` (ledger row shape).

- [ ] **Step 1: Write the failing test** `021_kredi_defter.test.mjs`:
  - `kredi bankayi kisi olarak baglar`: insert two loans with `banka` `'Banka D'` and `' banka d '` → both get the same `muhatap_id`, whose row has `tur = 'kurum'`, `ad = 'Banka D'`.
  - `kredi_borcu kredi-hesap.js ile ayni`: loan 100000, 20 %, `2026-12-01` → `2027-06-01` gives `109972.60`; `krediMaliyeti(...)` from `web/js/finans/kredi-hesap.js` gives `faiz = 9972.6` for the same input. Without `vade_tarihi`: `100000.00`.
  - `fazla odeme ve erken tarih reddedilir`: `kredi_odemesi_ekle` with 109972.61 → error `Ödeme, kalan kredi borcunu aşıyor.`; with date `2026-11-30` → `Ödeme tarihi kredinin kullanım tarihinden önce olamaz.`
  - `kredi_defteri satirlari`: loan above with `masraf_tutari = 500` and a payment of 20000 (`havale`, `islem_no` X) gives exactly 4 rows: (`kredi`, `beklenen`, `cikis`, `2027-06-01`, 109972.60, `yukumluluk = 'kredi:<id>'`, `ne = 'kredi'`), (`kredi`, `gerceklesen`, `giris`, `2026-12-01`, 100000, `ne = 'kredi_kullanimi'`, `yukumluluk` null), (`kredi`, `gerceklesen`, `cikis`, 500, `ne = 'kredi_masrafi'`), (`kredi_odeme`, `gerceklesen`, `cikis`, 20000, `yontem = 'havale'`, `islem_no` X). `tl_karsilik = miktar`, `birim = 'TL'`.
  - `iptal kredi ve odeme defterde yok`: `kredi_islem_iptal(X)` returns 1 and the payment row leaves the view; cancelling the loan empties it.
  - `kredi_odemeleri tablo kurallari`: `tabloKurallariniDogrula(db, 'kredi_odemeleri', 'finans.kredi')`; a non-manager user selects 0 rows.
- [ ] **Step 2:** Run `node --test test/kredi/021_kredi_defter.test.mjs`. Expected: FAIL (`kredi_borcu` does not exist).
- [ ] **Step 3: Implement** `021_kredi_defter.sql`: the column, a `before insert or update of banka` trigger that fills `muhatap_id` by `lower(btrim(ad)) = lower(btrim(new.banka)) and tur = 'kurum'` or inserts that person, a backfill (`update krediler set banka = banka where muhatap_id is null`), the table with `zaman_damgasi` trigger and a validation trigger (locks the loan row `for update`; rejects cancelled loan, over-payment, early date), RLS/grants, the functions and the view (loan `sezon_id` = the `sezonlar` row whose range contains `kullanim_tarihi`).
- [ ] **Step 4:** Run `npm test`. Expected: all PASS.
- [ ] **Step 5: Commit** `git commit -m "Finans kredi: banka kisi, kredi odemeleri, kredi_defteri"` (migration, test, doc).

---

### Task 3: `urun` sub-door — collections table, `urun_defteri`, old Satışlar tab rewired

**Files:**
- Create: `finans/supabase/migrations/022_urun_defter.sql`
- Test: `finans/test/urun/022_urun_defter.test.mjs`
- Modify: `web/js/finans/veri.js` (`satisTahsilEt`), `web/js/finans/veri-mock.js` (export `MOCK_DEPO`, arrays `krediOdemeleri`, `satisTahsilatlari`; `satisTahsilEt` writes a collection)
- Docs: `09-finance.md` (9.8 "urun": `tahsil_tarihi` is derived)

**Interfaces:**
- Produces: table `satis_tahsilatlari` (same columns as `kredi_odemeleri` with `satis_id`); `satis_tahsilati_ekle(p_satis_id bigint, p_tarih date, p_tutar numeric, p_yontem text, p_not text, p_islem_no uuid) returns bigint`; `satis_islem_iptal(p_islem_no uuid) returns integer`; `satis_tahsil_et(p_satis_id bigint, p_tarih date) returns void` (date: collect what is left on that date, `havale`; null: cancel every collection of that sale); view `urun_defteri`. `satislar.tahsil_tarihi` becomes derived: latest collection date when collections ≥ `net_tutar`, else null.
- Produces (JS): `MOCK_DEPO` (the mock store `S`) exported from `veri-mock.js` for the sub-door mocks.

- [ ] **Step 1: Write the failing test** `022_urun_defter.test.mjs`:
  - `eski tahsil tarihi tahsilata tasinir`: `yeniVeritabani({ sonGoc: '021' })`, insert a sale (net 83300) with `tahsil_tarihi = '2026-12-10'`, `goclerUygula(db, { ilkGoc: '022' })` → one `satis_tahsilatlari` row 83300 on `2026-12-10`, `tahsil_tarihi` unchanged.
  - `kismi tahsilat tarihi bos birakir, tam tahsilat doldurur`: 30000 on `2026-12-10` → `tahsil_tarihi` null; 53300 on `2027-01-12` → `2027-01-12`; `satis_islem_iptal` of the second → null again.
  - `tahsil tarihi elle yazilamaz`: `update satislar set tahsil_tarihi = …` → error `Tahsilat, tahsilat kaydıyla girilir.`
  - `satis_tahsil_et eski sekme icin`: with 30000 collected, `satis_tahsil_et(id, '2027-01-12')` adds 53300; `satis_tahsil_et(id, null)` cancels both.
  - `fazla tahsilat reddedilir`: → `Tahsilat, kalan alacağı aşıyor.`
  - `urun_defteri satirlari`: `beklenen giris` `net_tutar` on `beklenen_tahsilat`, `yukumluluk 'satis:<id>'`, `muhatap_id = alici_id`, `mahsul` set, `ne 'satis'`, `aciklama '<mahsul> satışı'`; each collection a `gerceklesen giris` `satis_tahsilat` row.
  - `satis_tahsilatlari tablo kurallari`: `tabloKurallariniDogrula(db, 'satis_tahsilatlari', 'finans.urun')`.
- [ ] **Step 2:** Run it. Expected: FAIL.
- [ ] **Step 3: Implement** `022_urun_defter.sql` in this order: table, validation trigger (locks the sale row), backfill from `tahsil_tarihi`, refresh function that sets `set_config('finans.tahsil_yenile', 'evet', true)` around its `update satislar`, after-insert/update trigger calling it, guard trigger on `satislar` (raises when `tahsil_tarihi` changes without that setting, and on insert with a non-null `tahsil_tarihi`), functions, view, RLS/grants.
- [ ] **Step 4:** Rewire `veri.satisTahsilEt(satisId, tarih)` to `rpc('satis_tahsil_et', { p_satis_id, p_tarih: tarih || null })`; confirm with `grep -n tahsil_tarihi web/js/finans/*.js` that nothing else writes it. Mock: same behaviour through `S.satisTahsilatlari`; the existing `ui-uyum` sale test must stay green.
- [ ] **Step 5:** Run `npm test`. Expected: all PASS.
- [ ] **Step 6: Commit** `git commit -m "Finans urun: satis tahsilatlari, urun_defteri; tahsil tarihi tahsilattan turer"`

---

### Task 4: `stok` sub-door — purchase obligations, `stok_defteri`, cash expense

**Files:**
- Create: `finans/supabase/migrations/023_stok_defter.sql`
- Test: `finans/test/stok/023_stok_defter.test.mjs`
- Docs: `09-finance.md` (9.8 "stok")

**Interfaces:**
- Produces: column `odemeler.islem_no uuid`; `alim_odemesi_ekle(p_alim_id bigint, p_tarih date, p_tutar numeric, p_yontem text, p_not text, p_islem_no uuid) returns bigint`; `alim_islem_iptal(p_islem_no uuid) returns integer`; `pesin_harcama_kaydet(p_taslak jsonb) returns bigint` (keys `tarih, muhatap_id, kategori_id, personel_id, mahsul, aciklama, tutar, yontem, not`; creates a `nakit` purchase with one line through `alim_kaydet` and pays it in full under a new `islem_no`; returns `alim_id`); view `stok_defteri`.
- Obligation rules in `stok_defteri`: TL `beklenen cikis` = `alim_odenecek_toplam(id)`, `tarih` = `vade_tarihi` (vadeli), `tarih` (nakit), null (mahsup); `odeme_sekli = 'urunle'` gives a kg row instead (`birim 'kg'`, `mahsul = urun_borcu_adi`, `miktar = urun_borcu_kg`, `tarih` null, `tl_karsilik` null; no row when `urun_borcu_kg` is null). `aciklama` = line descriptions (`aciklama`, else the girdi name) joined with `', '` in line order, else `'Alım'`. Payments: `gerceklesen cikis`, `kaynak 'alim_odeme'`, `yukumluluk 'alim:<alim_id>'`.

- [ ] **Step 1: Write the failing test** `023_stok_defter.test.mjs`:
  - `vade tarihi odeme sekline gore`: vadeli → `vade_tarihi`; nakit → purchase date; mahsup → null.
  - `urunle alim kg borcu`: urunle, `Buğday`, 2000 kg → one `kg` row, no TL row.
  - `odemeler defterde`: a 10000 `havale` payment gives a `gerceklesen` row with `yontem 'havale'`.
  - `iptal edilen alim ve odemeleri defterde yok` (Review Focus): purchase with a payment, then `alimlar.iptal = true` → zero rows for that purchase in `stok_defteri`.
  - `pesin harcama tek islemde kapanir`: `pesin_harcama_kaydet({tarih:'2026-11-05', kategori_id: <Mazot>, mahsul: null, aciklama:'Pompada mazot', tutar: 5000, yontem:'nakit'})` → one purchase, one line, one payment with a non-null `islem_no`; the obligation's ledger total equals the payments (5000 = 5000).
  - `pesin harcama dogrulama`: personnel category without `personel_id` → `Personel seçilmeli.`; `tutar` 0 → `Tutar sıfırdan büyük olmalı.`; `yontem 'urunle'` → `Ödeme şekli geçersiz.`
  - `alim_islem_iptal`: cancels the payment by `islem_no`, returns 1.
- [ ] **Step 2:** Run it. Expected: FAIL.
- [ ] **Step 3: Implement** `023_stok_defter.sql` (column, functions, view, grants). `pesin_harcama_kaydet` validates first, then calls `alim_kaydet` and `alim_odemesi_ekle`.
- [ ] **Step 4:** Run `npm test`. Expected: all PASS.
- [ ] **Step 5: Commit** `git commit -m "Finans stok: alim yukumlulukleri, stok_defteri, pesin harcama"`

---

### Task 5: `kira` sub-door — rent obligations, `kira_defteri`

**Files:**
- Create: `finans/supabase/migrations/024_kira_defter.sql`
- Test: `finans/test/kira/024_kira_defter.test.mjs`
- Docs: `09-finance.md` (9.8 "kira")

**Interfaces:**
- Produces: column `kira_odemeleri.islem_no uuid`; `kira_odemeleri.yontem` allowed set widened to `('havale','nakit','kart','cek','urunle')` (drop and re-add `kira_odemeleri_yontem_check`); `kira_odemesi_ekle(p_kira_id bigint, p_tarih date, p_tutar numeric, p_yontem text, p_not text, p_islem_no uuid) returns bigint`; `kira_islem_iptal(p_islem_no uuid) returns integer`; view `kira_defteri`: one `beklenen cikis` per non-cancelled contract with `anlasilan_tutar` not null (`tarih` null, `yukumluluk 'kira:<id>'`, `aciklama` = `'Kira '` or `'Muvafakatname '` + season name); each payment a `gerceklesen cikis` `kira_odeme` row with its `yontem`.

- [ ] **Step 1: Write the failing test** `024_kira_defter.test.mjs`:
  - `kira yukumlulugu tarihsiz`: contract 100000 → one `beklenen` row, `tarih` null, `muhatap_id` = owner.
  - `urunle kira odemesi nakit degil` (Review Focus): payments 40000 `havale` and 10000 `urunle` → two `gerceklesen` rows, the second with `yontem 'urunle'`.
  - `tutarsiz sozlesme borc olusturmaz`: `anlasilan_tutar` null with a 5000 payment → no `beklenen` row, the payment row is present.
  - `kart ve cek kabul edilir`: `kira_odemesi_ekle(…, 'kart', …)` succeeds.
  - `kira_islem_iptal`: returns 1, row leaves the view.
- [ ] **Step 2:** Run it. Expected: FAIL.
- [ ] **Step 3: Implement** `024_kira_defter.sql`.
- [ ] **Step 4:** Run `npm test`. Expected: all PASS (the existing `ui-uyum` I4 test still passes: Kira tab methods are a subset).
- [ ] **Step 5: Commit** `git commit -m "Finans kira: kira_defteri, kart/cek ile kira odemesi"`

---

### Task 6: `defter` — the ledger, obligations and one payment over many obligations

**Files:**
- Create: `finans/supabase/migrations/025_defter_cekirdek.sql`
- Test: `finans/test/defter/025_defter_cekirdek.test.mjs`
- Docs: `09-finance.md` new "## 9.9 Ledger (defter)"

**Interfaces:**
- Consumes: the four `<sub-door>_defteri` views and `alim_/kira_/kredi_odemesi_ekle`, `satis_tahsilati_ekle`, `*_islem_iptal` (Tasks 2–5).
- Produces: view `defter_hareketleri` (`union all` of the four views); view `yukumlulukler (kod, kaynak, kaynak_id, yon, muhatap_id, muhatap_ad, birim, mahsul, vade_tarihi, sezon_id, aciklama, toplam, kapanan, kalan, vade_durumu)`: one row per `beklenen` ledger row, `yon` = `borc` for `cikis` / `alacak` for `giris`, `kapanan` = sum of `gerceklesen` `miktar` with the same `yukumluluk` (any `yontem`), `kalan = toplam - kapanan`, `vade_durumu` in `kapandi` (kalan ≤ 0), `vadesiz`, `gecikti`, `yaklasiyor` (≤ 14 days), `bekliyor`, against `bugun()`. `odeme_kaydet(p_taslak jsonb) returns uuid` (keys `yon` `cikis|giris`, `tarih`, `yontem`, `not`, `muhatap_id` optional, `kapatmalar: [{kod, tutar}]`; one new `islem_no` for all rows; dispatches by the code prefix). `islem_iptal(p_islem_no uuid) returns integer`.
- Error texts (exact): `En az bir borç ya da alacak seçilmeli.`; `Aynı kayıt iki kez seçildi.`; `Kayıt bulunamadı ya da kapanmış.`; `Ürün borcu parayla kapatılamaz.`; `Para çıktı yalnız borç kapatır.`; `Para girdi yalnız alacak kapatır.`; `Seçilen kayıtlar başka bir kişiye ait.`; `Tutar sıfırdan büyük olmalı.`; `Tutar, kalan tutarı aşıyor.`; `İşlem bulunamadı.`

- [ ] **Step 1: Write the failing test** `025_defter_cekirdek.test.mjs`:
  - `defter dort kaynagi birlestirir`: one purchase, rent, loan and sale → `select distinct kaynak` includes `alim, kira, kredi, satis`.
  - `yukumlulukler kalan`: purchase 30000 paid 10000 → `toplam 30000, kapanan 10000, kalan 20000`; fully paid → `vade_durumu 'kapandi'`.
  - `tek odeme iki borcu kapatir`: same person owed purchase (kalan 20000) and rent (kalan 50000); `odeme_kaydet({yon:'cikis', tarih:'2026-12-15', yontem:'havale', muhatap_id, kapatmalar:[{kod:'alim:…', tutar:20000},{kod:'kira:…', tutar:5000}]})` → returns uuid U; `odemeler` and `kira_odemeleri` each have one row with `islem_no = U`; kalan 0 and 45000.
  - `ikinci kapatma hata verirse hicbiri yazilmaz`: second item over its remaining amount → error, and the first item's table has no new row.
  - `yanlis yon, kg ve baska kisi reddedilir`: the error texts above for `giris` on a purchase, a kg obligation, and a `muhatap_id` that differs from the obligation's.
  - `islem_iptal geri alir`: `islem_iptal(U)` returns 2, kalan back to 20000 and 50000; unknown uuid → `İşlem bulunamadı.`
  - `yonetici olmayan defteri goremez`: non-manager user and anon see 0 rows in `defter_hareketleri` and `yukumlulukler`.
- [ ] **Step 2:** Run it. Expected: FAIL.
- [ ] **Step 3: Implement** `025_defter_cekirdek.sql` (views, functions, grants). `odeme_kaydet` checks everything against `yukumlulukler` before the first write; the sub-door triggers remain the last guard.
- [ ] **Step 4:** Run `npm test`. Expected: all PASS.
- [ ] **Step 5: Docs** 9.9: ledger row shape (link to this plan's list), obligation = `beklenen` row, settlement = `gerceklesen` row with the same code, in-kind and mahsup are never cash, cancelled sources leave everything, `odeme_kaydet` is the only multi-obligation entry, adding a sub-door = adding one view to the union.
- [ ] **Step 6: Commit** `git commit -m "Finans defter: defter_hareketleri, yukumlulukler, odeme_kaydet"`

---

### Task 7: `rapor` — Nakit, Cari, ageing and panel summary in SQL ("all reports agree")

**Files:**
- Create: `finans/supabase/migrations/026_rapor_durum_nakit_cari.sql`
- Create: `finans/test/rapor/fikstur.mjs` (not a test file; exports `fiksturKur(db) -> ids`)
- Test: `finans/test/rapor/026_rapor.test.mjs`
- Docs: `09-finance.md` new "## 9.10 Reports (Durum, Nakit, Cari)"

**Interfaces:**
- Produces:
  - `rapor_nakit_aylik(p_sezon_id bigint, p_bugun date default null) returns table (ay date, gelen numeric, giden numeric, beklenen_gelen numeric, beklenen_giden numeric, net numeric, kumulatif numeric)`: 12 rows, first day of each season month. `gelen`/`giden`: `gerceklesen` TL rows dated in that month, `yontem not in ('urunle','mahsup')`. `beklenen_*`: open TL `kalan` of obligations with a due date, placed at `greatest(vade_tarihi, bugun)`; nothing when the season ended before `bugun`. `net = gelen + beklenen_gelen - giden - beklenen_giden`; `kumulatif` running sum from 0.
  - `rapor_cari(p_bugun date default null) returns table (muhatap_id bigint, muhatap_ad text, birim text, mahsul text, borc numeric, alacak numeric, gecikmis_borc numeric, gecikmis_alacak numeric, en_yakin_vade date)`: open obligations only, one row per person × unit × crop, `muhatap_ad` `'Kişi seçilmemiş'` when null.
  - `rapor_yaslandirma(p_yon text, p_bugun date default null) returns table (kova text, adet integer, tutar numeric)`: TL only, always the five buckets `vadesiz, gecikmis, 0-14 gun, 15-60 gun, 60+ gun` in that order (same rules as 006 `borc_yaslandirma`, now for every source).
  - `rapor_panel_ozeti(p_bugun date default null) returns table (kaynak text, birim text, mahsul text, adet integer, kalan numeric, gecikmis_adet integer, en_yakin_vade date)`: open obligations grouped by source, unit and crop (`mahsul` null for TL).
- Fixture (`fiksturKur`, season 2026-2027, `bugun = 2026-12-15`): Bayi A (tedarikci), Sahip B (mal_sahibi), Alıcı C (alici). A1 vadeli 2026-12-01 due 2027-01-20, line 30000, paid 10000 havale 2026-12-05. A2 nakit 2026-11-05, 5000, paid 5000 nakit same day. A3 urunle 2026-10-01, line 16000, 2000 kg Buğday. A4 vadeli 2026-07-10 due 2026-08-20, 7000, unpaid. K1 rent 100000, paid 40000 havale 2026-10-10 and 10000 urunle 2026-11-01. KR1 loan Banka D 100000, 20 %, 2026-12-01 → 2027-06-01, fee 500. S1 sale 2026-11-20 Buğday 10 t × 8500, stopaj 2 % (net 83300), expected 2027-01-10, collected 30000 havale 2026-12-10.

- [ ] **Step 1: Write the failing test** `026_rapor.test.mjs` (all with `p_bugun '2026-12-15'`):
  - `Cari`: Bayi A TL borc 27000, gecikmis_borc 7000, en_yakin_vade 2026-08-20; Bayi A kg Buğday borc 2000; Sahip B borc 50000, en_yakin_vade null; Banka D borc 109972.60; Alıcı C alacak 53300.
  - `urunle borc yalniz Cari kg` (Review Focus): A3 appears only as the kg row; no TL total includes 16000.
  - `Nakit aylik`: Oct giden 40000; Nov giden 5000; Dec gelen 130000, giden 10500, beklenen_giden 7000; Jan 2027 beklenen_gelen 53300, beklenen_giden 20000; Jun 2027 beklenen_giden 109972.60; kumulatif Sep→Aug `0, -40000, -45000, 67500, 100800, 100800, 100800, 100800, 100800, -9172.60, -9172.60, -9172.60`.
  - `gecmis sezonun gecikmis borcu bu aya duser` (Review Focus): A4 is in Dec's `beklenen_giden`; `rapor_nakit_aylik(<2025-2026>, '2026-12-15')` has all `beklenen_*` 0.
  - `tarihsiz borc Cari ve Nakit listesinde` (Review Focus): K1's 50000 is in Cari and in `yukumlulukler` with `vade_tarihi` null, and in no month.
  - `butun raporlar ayni toplami verir` (the slice's acceptance): Cari TL borc total 186972.60 = `rapor_yaslandirma('borc')` total = Σ `beklenen_giden` (136972.60) + undated TL borc kalan (50000); Cari alacak 53300 = `rapor_yaslandirma('alacak')` total = Σ `beklenen_gelen`. Ageing borc: vadesiz 50000/1, gecikmis 7000/1, 0-14 0/0, 15-60 20000/1, 60+ 109972.60/1.
  - `Panel ozeti`: rows (`alim`,TL,null,2,27000,1,2026-08-20), (`alim`,kg,`Buğday`,1,2000,0,null), (`kira`,TL,null,1,50000,0,null), (`kredi`,TL,null,1,109972.60,0,2027-06-01), (`satis`,TL,null,1,53300,0,2027-01-10).
  - `31 Agustos ve 1 Eylul dogru aya duser` (Review Focus): pay A4 2000 on `2026-08-31` → 2025-2026 Aug `giden` 2000, 2026-2027 Sep 0, Dec `beklenen_giden` 5000; a payment dated `2026-09-01` lands in 2026-2027 Sep.
- [ ] **Step 2:** Run it. Expected: FAIL.
- [ ] **Step 3: Implement** `026_rapor_durum_nakit_cari.sql` (`language sql stable`, `coalesce(p_bugun, bugun())`, grants). Reads only `defter_hareketleri`, `yukumlulukler`, `sezonlar`, `muhataplar`.
- [ ] **Step 4:** Run `npm test`. Expected: all PASS.
- [ ] **Step 5: Docs** 9.10: the four functions, the rules in their Interfaces bullets, and the Calls-made items on Nakit (start at 0, overdue to this month, undated list, past season shows only actuals). Note that 006 `borc_yaslandirma` is superseded by `rapor_yaslandirma` (kept, append-only).
- [ ] **Step 6: Commit** `git commit -m "Finans rapor: nakit, cari, yaslandirma, panel ozeti; butun raporlar ayni toplam"`

---

### Task 8: Backup list

**Files:** Modify `apps-script/finans/YedekFinans.gs`, `apps-script/test/yedek.test.js`; Docs `09-finance.md` 9.5.

- [ ] **Step 1: Write the failing test** in `yedek.test.js`: `yedek listesinde defter tablolari var` → `YEDEK_TABLOLARI_` includes `kredi_odemeleri` and `satis_tahsilatlari`.
- [ ] **Step 2:** Run `node --test apps-script/test/yedek.test.js`. Expected: FAIL.
- [ ] **Step 3:** Append both names to `YEDEK_TABLOLARI_`.
- [ ] **Step 4:** Run `node --test "apps-script/test/*.test.js"`. Expected: PASS.
- [ ] **Step 5: Commit** `git commit -m "Finans yedek: kredi odemeleri ve satis tahsilatlari"` (deploy waits for Task 17).

---

### Task 9: Frontend `ortak` folder and its data module

**Files:**
- Move (`git mv`): `web/js/finans/{bicim,ui,oturum,durum}.js` → `web/js/finans/ortak/`
- Create: `web/js/finans/ortak/veri-ortak.js`, `web/js/finans/ortak/veri-ortak-mock.js`
- Modify: every importer of the moved files (`web/js/finans/*.js`, `finans/test/*.mjs`), `web/js/finans/veri.js` and `veri-mock.js` (methods moved out), `ekran-alimlar.js`, `ekran-kira.js`, `ekran-satislar.js` (lists from `veriOrtak`), `test/boyut.test.js`, `finans/test/ui-uyum.test.mjs`, `finans/test/bicim.test.mjs`
- Docs: `web/js/finans/CLAUDE.md`

**Interfaces:**
- Produces: `veriOrtak` = `{ sezonlariListele(), sezonGaranti(tarih), muhatapListele(), kategorileriListele(), mahsulleriListele(), sonYedek() }` (moved from `veri.js` unchanged; `mahsulleriListele` new: distinct `mahsul` from view `mahsul_alanlari`, sorted). Switch line as in `veri.js`: `export const veriOrtak = MOCK ? (await import('./veri-ortak-mock.js')).veriOrtak : gercek;`. `Bicim.ayStr('2026-11-01')` → `'Kasım 2026'`.
- `web/js/finans/ayar.js` **stays** where it is: the manager bridge `web/js/tarlalar/tarla-veri.js` loads it by that path.

- [ ] **Step 1: Write the failing tests:** in `bicim.test.mjs` `ayStr ay ve yil verir` (`'2026-11-01'` → `'Kasım 2026'`, `'2027-08-31'` → `'Ağustos 2027'`); in `ui-uyum.test.mjs` generalise the parity test to a list of pairs and add `ortak/veri-ortak.js` ↔ `veriOrtak` mock; in `test/boyut.test.js` skip only files directly in `web/js/finans/` (regex `^web/js/finans/[^/]+\.js$`), so sub-door folders are checked.
- [ ] **Step 2:** Run `cd finans && npm test`. Expected: FAIL (module not found).
- [ ] **Step 3:** Move the files, fix imports (`grep -rln "from '\./\(bicim\|ui\|oturum\|durum\)\.js'" web/js/finans` and the test imports; `oturum.js` now imports `../ayar.js`), create `veri-ortak.js` and its mock (mock reads `MOCK_DEPO` from `../veri-mock.js`), remove the moved methods from `veri.js`/`veri-mock.js`, point the three screens and `uygulama.js` at `veriOrtak`.
- [ ] **Step 4:** Run `cd finans && npm test`, `node --test "test/*.test.js"`. Expected: all PASS. Then preview `web-yerel` → `http://localhost:8765/finans.html?mock=1`: every old tab still opens, no console errors.
- [ ] **Step 5: Docs** `web/js/finans/CLAUDE.md`: sub-door folders `ortak/`, `defter/`, `rapor/`; one data module per sub-door with its own mock; root `ekran-*.js` and `veri.js` are legacy until their slice; `ayar.js` path is a contract.
- [ ] **Step 6: Commit** `git commit -m "Finans ortak klasoru: bicim, ui, oturum, durum ve ortak veri modulu"`

---

### Task 10: Shell and navigation on the app's tokens

**Files:**
- Create: `web/js/finans/ortak/kabuk.js`, `web/css/finans-ortak.css` (from `finans.css`, re-tokened), `web/css/finans-rapor.css`, `web/css/finans-defter.css` (empty sections for Tasks 11–14)
- Delete: `web/css/finans.css`
- Modify: `web/js/finans/uygulama.js` (two lines: import and call `basla` from `./ortak/kabuk.js`), `web/finans.html`, `web/js/finans/ortak/ui.js` (`onayIste`), `test/tema.test.js`, `finans/test/ui-uyum.test.mjs` (C1 test now reads `ortak/kabuk.js`)
- Docs: `09-finance.md` 9.4 (rename "Navigation"), `docs/features/11-ui-guidelines.md` 11.3 and Known issues

**Interfaces:**
- Produces: `basla()`; screen table `EKRANLAR` of `{ kod, ad, grup: 'rapor'|'panel', panel, modul }` with literal paths: `durum` "Durum" `../rapor/ekran-durum.js`, `nakit` "Nakit" `../rapor/ekran-nakit.js`, `cari` "Cari" `../rapor/ekran-cari.js`; panels: Stok › `alimlar` "Alımlar", `girdiler` "Girdiler", `envanter` "Envanter"; Kira › `kira` "Kira"; Satış ve destek › `satislar` "Satışlar"; Kredi › `krediler` "Krediler"; Kâr-zarar › `maliyet` "Maliyet" (old `../ekran-*.js`). `paneller` "Paneller" lists them grouped; no row for a panel that does not exist yet. Hash routes `#<kod>`; unknown hash → `#durum`.
- Every screen module keeps the contract `export const ekran = { ad, goster(kap) }`. `kabuk.yenile()` re-renders the current screen (used after a save).
- `onayIste(mesaj, evetMetni) -> Promise<boolean>` in `ortak/ui.js`, built on `iletisim` (no `window.confirm`).
- Layout: header (`← Fieldmate`, current screen name, season select, "Çıkış"); bottom bar with four word buttons "Durum", "Nakit", "Cari", "Paneller" (`aria-current` on the active one; on a panel screen "Paneller" is active); main action "+ Kaydet" button bottom right above the bar (`.buton .buton-birincil`, ≥48 px, safe area), lazy-loads `../defter/kaydet.js` and calls `kaydetAc({}, kabuk.yenile)`.
- `finans.html` links `css/tema.css` first, then `finans-ortak.css`, `finans-rapor.css`, `finans-defter.css`.
- `finans-ortak.css`: no `:root` colour block; old variables map to tokens (`--ana`→`--marka`, `--ana-acik`→`--marka-acik`, `--kenar`→`--kenarlik`, `--soluk`→`--metin-ikincil`, white → `--zemin`, page → `--govde-zemin`, warning box → `--uyari-*`); defines `.buton`, `.buton-birincil`, `.buton-ikincil`, `.buton-tehlike` with the values of `web/css/ortak.css`; keeps legacy `.dugme*` on tokens for the old screens.

- [ ] **Step 1: Write the failing tests:** `tema.test.js` adds the three finance stylesheets to `STILLER` and `finans.html` to the "tema.css first" page list; `ui-uyum.test.mjs` adds `kabuk her ekran modulu icin literal yol kullanir` (every `modul:` value in `ortak/kabuk.js` is a string literal of an existing file).
- [ ] **Step 2:** Run `node --test test/tema.test.js` and `cd finans && npm test`. Expected: FAIL.
- [ ] **Step 3: Implement** `kabuk.js` (content of today's `uygulama.js` plus the new navigation; ≤300 lines), the stylesheets, `onayIste`, `finans.html`. Until Tasks 12–14 exist, `durum`/`nakit`/`cari` show the existing "Bu ekran henüz hazır değil." fallback, and the home screen is `alimlar`; Task 12 switches the home to `durum`.
- [ ] **Step 4:** Run all three test commands. Expected: PASS. Preview `finans.html?mock=1` at 375 px (`resize_window` mobile): no horizontal overflow, bar and "+ Kaydet" not covering content (main has bottom padding), every panel opens, back/forward follow the hash, colours from the theme.
- [ ] **Step 5: Docs** 9.4 navigation; 11-ui-guidelines: remove "finance pages" from 11.3 "Outside the theme", Known issues keeps "finance legacy `.dugme` classes until their slices".
- [ ] **Step 6: Commit** `git commit -m "Finans kabugu: Durum/Nakit/Cari/Paneller gezintisi, tema degiskenleri"`

---

### Task 11: `defter` in the browser — "+ Kaydet"

**Files:**
- Create: `web/js/finans/defter/kaydet-hesap.js`, `defter/veri-defter.js`, `defter/veri-defter-mock.js`, `defter/kaydet.js`
- Modify: `web/css/finans-defter.css`, `finans/test/ui-uyum.test.mjs`
- Test: `finans/test/defter/kaydet-hesap.test.mjs`

**Interfaces:**
- `kaydet-hesap.js`: `YONTEMLER = { nakit: 'Nakit', havale: 'Havale/EFT', kart: 'Kart', cek: 'Çek' }`; `dagit(tutar, acik) -> { kapatmalar: [{ kod, tutar }], artan }` (open items by `vade_tarihi` ascending, nulls last, then `kod`; 2-decimal rounding); `odemeTaslagiDogrula(t) -> { gecerli, hatalar }`; `pesinTaslagiDogrula(t, kategoriler) -> { gecerli, hatalar }`.
- `defterVeri` = `{ yukumlulukler({ muhatapId, yon, sadeceAcik = true }), hareketler({ muhatapId }), odemeKaydet(taslak), pesinHarcamaKaydet(taslak), islemIptal(islemNo) }` over views `yukumlulukler`, `defter_hareketleri` (`durum = 'gerceklesen'`) and RPCs `odeme_kaydet`, `pesin_harcama_kaydet`, `islem_iptal`. The mock builds the same rows from `MOCK_DEPO` with the Task 2–6 rules and writes payments into its arrays, so old tabs see them; it exports `mockHareketler()` and `mockYukumlulukler(bugun)` for the `rapor` mock.
- `yukumlulukler({ yon })` takes the view's `borc`/`alacak`; `kaydetAc` takes the movement direction `cikis`/`giris`. Screens map `borc`→`cikis`, `alacak`→`giris`.
- `kaydet.js`: `kaydetAc({ yon, muhatapId, kod } = {}, sonra)`. Without `yon`: a bottom sheet with "Para çıktı" and "Para girdi". "Para çıktı" has two modes, "Borç öde" and "Peşin harcama". Fields: "Kime" / "Kimden" (only people with open items of that direction), the person's open items with ticks and amounts (prefilled by `dagit`), "Tarih" (today), "Tutar", "Ödeme şekli", "Not". Peşin harcama: "Ne için" (category), "Mahsul" ("Genel" + `mahsulleriListele`), "Kime" (required for personnel categories), "Tutar", "Ödeme şekli", "Açıklama". A computed total next to the save button. Buttons "Ödemeyi kaydet" / "Tahsilatı kaydet" / "Harcamayı kaydet", disabled while saving. Toasts "Ödeme kaydedildi." / "Tahsilat kaydedildi." / "Harcama kaydedildi."; then `sonra()`. Database errors show in the form as text.

- [ ] **Step 1: Write the failing test** `kaydet-hesap.test.mjs`:
  - `dagit en eski vadeden baslar`: items `alim:1` kalan 20000 due 2027-01-20, `alim:4` 7000 due 2026-08-20, `kira:1` 50000 no date; `dagit(30000, …)` → `[{alim:4, 7000}, {alim:1, 20000}, {kira:1, 3000}]`, `artan 0`; `dagit(100000, …)` → `artan 23000`.
  - `odeme taslagi`: missing date → `Tarih gerekli.`; unknown method → `Ödeme şekli seçilmeli.`; no items → `En az bir borç seç.` (`giris`: `En az bir alacak seç.`); `artan > 0` → `Tutar seçilen borçlardan fazla. Fazlası için peşin harcama gir.` (`giris`: `Tutar seçilen alacaklardan fazla.`).
  - `pesin taslak`: no category → `Ne için ödendiğini seç.`; tutar 0 → `Tutar sıfırdan büyük olmalı.`; personnel category without person → `Bu gider için kişiyi seç.`
  - In `ui-uyum.test.mjs`: `defterVeri` parity with its mock; `YONTEMLER` keys are allowed by `odemeler`, `kira_odemeleri` (parse the re-added check in 024), `kredi_odemeleri`, `satis_tahsilatlari` checks; `mock odeme Cari kalanini dusurur` (mock `odemeKaydet` over one purchase lowers its `kalan` by the amount and the old `borcluAlimlariListele` agrees).
- [ ] **Step 2:** Run `cd finans && npm test`. Expected: FAIL.
- [ ] **Step 3: Implement** the four modules and the sheet styles (`.alt-sayfa`-like sheet in `finans-defter.css`, tokens only).
- [ ] **Step 4:** Run tests. Expected: PASS. Preview `?mock=1`, 375 px: "+ Kaydet" → "Para çıktı" → Bayi A → two items prefilled → save → toast, the Alımlar tab shows the payment; "Peşin harcama" with category Mazot → new purchase in Alımlar, paid.
- [ ] **Step 5: Commit** `git commit -m "Finans defter: + Kaydet (para cikti, para girdi, pesin harcama)"`

---

### Task 12: `rapor` in the browser — data module, pure helpers, Durum

**Files:**
- Create: `web/js/finans/rapor/durum-hesap.js`, `rapor/veri-rapor.js`, `rapor/veri-rapor-mock.js`, `rapor/ekran-durum.js`
- Modify: `web/css/finans-rapor.css`, `ortak/kabuk.js` (home = `durum`), `finans/test/ui-uyum.test.mjs`
- Test: `finans/test/rapor/durum-hesap.test.mjs`

**Interfaces:**
- `raporVeri` = `{ nakitAylik(sezonId, bugun), cari(bugun), yaslandirma(yon, bugun), panelOzeti(bugun) }` over the Task 7 RPCs; the mock computes them from `mockHareketler()` / `mockYukumlulukler(bugun)`.
- `durum-hesap.js`: `durumOzeti({ aylar, cari, bugun }) -> { gelen, giden, odenecek, alinacak, ucAy: [{ ay, gelen, giden, kumulatif }] }` (top-level `gelen`/`giden` = season sums of actual `gelen`/`giden`; `ucAy` = this month and the next two, there `gelen = gelen + beklenen_gelen`, `giden = giden + beklenen_giden`; `odenecek`/`alinacak` = Cari TL totals); `nakitOzeti(aylar) -> { ihtiyac, enSikisikAy }` (`ihtiyac = max(0, -min kumulatif)`, `enSikisikAy` its `ay`, null when `ihtiyac` is 0); `panelSatiri(r) -> { metin, hedef }`; `yedekSatiri(sonYedekIso, simdiMs) -> { metin, uyari }`.
- `panelSatiri` texts (amounts via `Bicim.paraStr`, dates via `Bicim.tarihStr`, `hedef` = panel route): alim TL `Alımlar: {adet} borç ödenmeyi bekliyor ({kalan})` + `, {gecikmis_adet} gecikmiş` when > 0 → `alimlar`; alim kg `Alımlar: {kalan} kg {mahsul} ürünle ödenecek` → `alimlar` (kg via `Bicim.sayiStr(kalan, 0)`); kira `Kira: {adet} sözleşmede {kalan} ödenecek` → `kira`; kredi `Kredi: {kalan} geri ödenecek, en yakın vade {tarih}` → `krediler`; satis `Satış: {kalan} tahsil edilecek, en yakın {tarih}` → `satislar`.
- `yedekSatiri`: null → `Henüz yedek alınmamış.` (uyari); > 48 h → `Son yedek {gün} gün önce alındı. Yedek betiğini kontrol et.` (uyari); else `Son yedek: {n} saat önce.`
- Durum screen: cards "Bu sezon gelen", "Bu sezon giden", "Ödenecek", "Alınacak" (tap → Nakit / Cari); "Önümüzdeki 3 ay" list (month by `Bicim.ayStr`, gelen, giden, "Kasa" = kumulatif, negative with a word "açık"); panel lines (tap → `hedef`); backup line small. Empty state: `Henüz kayıt yok. Sağ alttaki + Kaydet ile ilk ödemeyi gir.`

- [ ] **Step 1: Write the failing test** `durum-hesap.test.mjs` with the Task 7 numbers as plain arrays: `durumOzeti` (bugun 2026-12-15) → `gelen 130000`, `giden 55500` (season, actual only); `odenecek 186972.60`, `alinacak 53300`; `ucAy` = Dec (gelen 130000, giden 17500, kumulatif 67500), Jan (53300, 20000, 100800), Feb (0, 0, 100800). `nakitOzeti` → `{ ihtiyac: 45000, enSikisikAy: '2026-11-01' }`; all-positive line → `{ ihtiyac: 0, enSikisikAy: null }`. Each `panelSatiri` text above for the Task 7 panel rows. `yedekSatiri` at null, 49 h, 5 h. Plus `raporVeri` parity in `ui-uyum.test.mjs`.
- [ ] **Step 2:** Run tests. Expected: FAIL.
- [ ] **Step 3: Implement** the modules and Durum; set home to `durum`.
- [ ] **Step 4:** Run tests. Expected: PASS. Preview `?mock=1` at 375 px: Durum shows the four cards, three months, panel lines; tapping a line opens its panel; a "+ Kaydet" payment updates Durum after save.
- [ ] **Step 5: Commit** `git commit -m "Finans rapor: Durum ana ekran"`

---

### Task 13: Nakit screen

**Files:** Create `web/js/finans/rapor/ekran-nakit.js`; Modify `web/css/finans-rapor.css`.

**Interfaces:**
- Consumes: `raporVeri.nakitAylik`, `defterVeri.yukumlulukler({ sadeceAcik: true })`, `nakitOzeti`, `kaydetAc`.
- Screen: cards "Gereken ek para" (`ihtiyac`) and "En sıkışık ay" (`Bicim.ayStr`); hint `Başlangıç kasası sıfır sayılır.`; 12 month rows (month, gelen, giden, kasa; "Bu ay" label on the current month; past months show only what happened); list "Ödenecekler ve alınacaklar": open TL items due in this season or overdue, by effective date, each with "Gecikti" label when overdue and a button "Öde" (borç) or "Tahsil et" (alacak) → `kaydetAc({ yon, muhatapId, kod }, yenile)`; then "Tarihi belli olmayanlar" with the same buttons. kg items are not listed. Empty list: `Bu sezon ödenecek ya da alınacak bir şey yok.`

- [ ] **Step 1:** Add to `ui-uyum.test.mjs`: `nakit ekrani kg kaydi listelemez` (the mock list for Nakit, built by an exported pure `nakitListesi(yukumlulukler, sezon, bugun)` in `durum-hesap.js`, excludes `birim 'kg'`, puts overdue first, undated last). Run → FAIL.
- [ ] **Step 2: Implement** `nakitListesi` and the screen (≤300 lines).
- [ ] **Step 3:** Run tests → PASS. Preview at 375 px: month rows readable without horizontal scroll; "Öde" opens the form with person and item preselected; after saving, the item's remaining amount and the months update.
- [ ] **Step 4: Commit** `git commit -m "Finans rapor: Nakit takvimi ve Ode dugmeleri"`

---

### Task 14: Cari screen

**Files:** Create `web/js/finans/rapor/ekran-cari.js`; Modify `web/css/finans-rapor.css`.

**Interfaces:**
- Consumes: `raporVeri.cari`, `raporVeri.yaslandirma('borc'|'alacak')`, `defterVeri.yukumlulukler({ muhatapId })`, `defterVeri.hareketler({ muhatapId })`, `defterVeri.islemIptal`, `onayIste`, `kaydetAc`.
- Screen: two card rows "Ödenecek" and "Alınacak", each with the five buckets (`Vadesiz`, `Gecikmiş`, `0–14 gün`, `15–60 gün`, `60+ gün`, count + amount); people list sorted by overdue first, then amount: name, "Ödenecek {x}" / "Alınacak {y}", kg lines `{miktar} kg {mahsul} (ürünle)`, "Gecikti" label. Tap → detail dialog: open items with "Öde" / "Tahsil et"; last movements (date, amount, method name, item description) with "İptal et" on rows that have `islem_no` → `onayIste('Bu ödeme iptal edilsin mi? Bağlı olduğu borçlar yeniden açılır.', 'İptal et')` → `islemIptal`. Empty: `Kimseye borç ya da alacak yok.`

- [ ] **Step 1:** Add to `ui-uyum.test.mjs`: `cari kisi sirasi` (exported pure `cariSirala(satirlar)` in `durum-hesap.js`: overdue people first, then larger total, then name). Run → FAIL.
- [ ] **Step 2: Implement** `cariSirala` and the screen.
- [ ] **Step 3:** Run tests → PASS. Preview at 375 px: buckets match Durum's "Ödenecek"/"Alınacak" totals; cancelling a payment in the detail reopens the item and updates Durum and Nakit.
- [ ] **Step 4: Commit** `git commit -m "Finans rapor: Cari kisi kartlari ve borc yaslandirma"`

---

### Task 15: Retire Özet and Ödemeler

**Files:**
- Delete: `web/js/finans/ekran-ozet.js`, `web/js/finans/ekran-odemeler.js`
- Modify: `ortak/kabuk.js` (redirect map active), `veri.js` / `veri-mock.js` (remove `borcYaslandirma`, `borcluAlimlariListele` if no remaining user: check with `grep -rn` first), `finans/test/ui-uyum.test.mjs` (I4 test now reads `defter/kaydet-hesap.js` instead of `ekran-odemeler.js`; I5/I7 test uses `defterVeri` mock)
- Docs: `09-finance.md` 9.4 (Özet → Durum, Ödemeler → Nakit + Cari), `docs/roadmap.md`

- [ ] **Step 1:** Add `ui-uyum.test.mjs` `eski adresler yonlenir`: `kabuk.js` has no `ekran-ozet`/`ekran-odemeler` path and maps `#ozet`→`#durum`, `#odemeler`→`#nakit`. Run → FAIL.
- [ ] **Step 2:** Delete, redirect, remove unused methods, update tests.
- [ ] **Step 3:** Run `cd finans && npm test`, `node --test "test/*.test.js"`, `node --test "apps-script/test/*.test.js"`. Expected: all PASS. Preview `finans.html?mock=1#ozet` lands on Durum, `#odemeler` on Nakit.
- [ ] **Step 4: Commit** `git commit -m "Finans: Ozet ve Odemeler emekli (Durum, Nakit, Cari)"`

---

### Task 16: Final acceptance on the branch

**Files:** Docs only: `docs/roadmap.md` (slice 1 status), `docs/features/09-finance.md` (Files line lists `020…026`, sub-door folders, CSS files; Known issues: legacy `.dugme`, old tabs until slices 2–6, kg valuation in slice 3), `finans/README.md` (live apply order 020–026 after 017–019).

- [ ] **Step 1:** Run all three suites. Expected: all PASS; paste the counts in the commit message body.
- [ ] **Step 2:** Preview `?mock=1` at 375 px and desktop: Durum, Nakit, Cari, Paneller, every old panel, "+ Kaydet" both directions and peşin harcama; screenshot Durum, Nakit, Cari for Iso.
- [ ] **Step 3:** Privacy: `cd finans && node --test test/gizlilik.test.mjs` PASS; `git grep -n "defter\|rapor_" -- web/index.html web/sw.js` finds nothing.
- [ ] **Step 4:** Request a whole-branch review (`superpowers:requesting-code-review`), fix findings.
- [ ] **Step 5: Commit** `git commit -m "Finans tek defter dilim 1: belgeler ve kabul"`

---

### Task 17: With Iso (each step needs his explicit yes)

- [ ] **Step 1:** Show Iso the screenshots and the "Calls made" list in plain Turkish; ask for approval to merge.
- [ ] **Step 2 (yes needed):** Merge `finans-tek-defter-1` into main after comparing with the current main (other sessions share the deployment), rerun all suites on main.
- [ ] **Step 3 (yes needed):** Apply 020–029 to live Supabase in order (Supabase MCP `apply_migration`, one by one), then `get_advisors` (security) shows no new security warning except `function_search_path_mutable`, same as 001–026; open `finans.html` live: Durum loads with the real (empty) data.
- [ ] **Step 4 (yes needed):** `cd apps-script && clasp push`, `clasp deploy -i <existing id>` (backup list), from the main checkout (`reference_clasp_dagitim`).
- [ ] **Step 5 (yes needed):** `git push` main (GitHub Pages deploys `web/**`).
- [ ] **Step 6:** Record in `docs/roadmap.md` what is live, and what Iso tried on his phone.
