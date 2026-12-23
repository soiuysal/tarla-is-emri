# Taahhütname (EK-5) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** In the ÇKS screen, list the season's parcels that need a taahhütname or kira sözleşmesi, renew their dates, and print EK-5 taahhütnames per muhtarlık with names and TC.

**Architecture:** One migration adds the farmer link and two functions (list rows with shareholders/payees, renew dates). A pure browser module builds states, suggestions, pages and EK-5 HTML; a small screen part plugs into the existing ÇKS screen and its print box.

**Tech Stack:** Supabase Postgres (PGlite tests via `finans/test/yardimci.mjs`), vanilla JS classic scripts, `node --test`.

**Spec:** `docs/superpowers/specs/2026-12-23-taahhutname-design.md`

## Global Constraints
- Work in a worktree from `main`; commit by path; never touch other sessions' files.
- Migration number: next free in `finans/supabase/migrations/` and live `list_migrations` at build time (040 today). Tests "goc numaralari tekil ve ardisik" must pass.
- New SQL: `security invoker`, `set search_path = public`, RLS through existing tables (`yonetici_mi()`); `revoke ... from public, anon` and grant to `authenticated, service_role`, as 038.
- `web/js/cks/*` must not contain the words "finans" or "supabase" (`finans/test/gizlilik.test.mjs`); data only through `TarlaVeri`. Scripts load lazily in `yonetici-ana.js` bag `cks`, never in `index.html` / `sw.js`.
- CSS: no hex colours (`test/tema.test.js`); files ≤ 400 lines (`test/boyut.test.js`).
- Visible text Turkish; identifiers ASCII.
- TC and names: only in the print box while printing (cleared on `afterprint`), never in localStorage, the repo, docs or logs.
- Applying the migration to live and publishing the site each need the owner's yes.

## Review Focus
1. A parcel whose shareholders' shares do not add up to the used area (135/39 today) must still print, with a "Kontrol et" warning, not vanish.
2. A Hayır cluster of more than 14 rows must continue on a new page with the parcel cells repeated, never drop rows.
3. A season where a document ends on 30.08 vs 31.08 of the season year: 30.08 is "Yenilenmeli", 31.08 is "Geçerli".
4. Renewing must change exactly the ticked parcel ids, refuse an unknown id, and refuse a taahhütname longer than 5 years.
5. A shareholder without TC prints dotted TC and appears in "Kontrol et".

---

### Task 1: Migration and SQL tests

**Files:**
- Create: `finans/supabase/migrations/040_cks_taahhut.sql`
- Test: `finans/test/tarlalar/040_cks_taahhut.test.mjs`

**Interfaces:**
- Produces:
  - `cks_ayarlari.ciftci_muhatap_id bigint references muhataplar(id) on delete set null`
  - `cks_taahhut_satirlari(p_yil int)` returns table (`kadastro_id bigint, koy text, mahalle text, ada text, parsel text, tapu_alani_m2 numeric, kullanilan_m2 numeric, tarla_id bigint, tarla_ad text, parsel_sayisi int, tasarruf_sekli text, sozlesme_baslangic date, sozlesme_bitis date, hissedarlar jsonb, alicilar jsonb`). Rows: parcels of `cks_hazirla(p_yil)` with durum beyan/ekle, matched to `tarla_kadastro` by tarla_id and `cks_anahtar`, whose tasarruf (as cks_hazirla reports it) is `Taahhütname` or `Kira`. `hissedarlar` = `[{ad, tc, hisse, hisse_m2}]` of the field ordered by ad; `alicilar` = active `tarla_kira_alicilari` names ordered.
  - `cks_belge_yenile(p_ids bigint[], p_tur text, p_baslangic date, p_bitis date) returns int` (plpgsql): sets `tasarruf_sekli`, `sozlesme_baslangic`, `sozlesme_bitis` on exactly those `tarla_kadastro` ids.

- [ ] **Step 1: Write the failing tests** (setup like `038_cks.test.mjs`: manager, three fields, parcels, 2028 crops, one `tarla_kira_alicilari` row, two shareholders with TC)
  - `satirlar: taahhutname ve kira parselleri gelir, kendi mali ve mera gelmez` — `cks_taahhut_satirlari(2028)` has the icar parcel with tasarruf from the parcel, not the kendi_yeri one, not the mera one.
  - `satirlar: hissedarlar TC ile, alicilar isimle` — `hissedarlar[0]` has keys `ad, tc, hisse, hisse_m2`; `alicilar` equals `['A']`.
  - `yenile: yalniz verilen parseller degisir` — two parcels, renew one: count 1, other unchanged.
  - `yenile: bilinmeyen id, bitis basliktan once, 5 yili asan taahhutname, bos liste, yanlis tur reddedilir` — each `assert.rejects`; `('Kira', '2027-10-01', '2037-09-30')` passes.
  - `yenile ve satirlar: yonetici olmayan bir sey goremez/degistiremez` — other uid gets 0 rows; renew updates 0 → raises (unknown id).
  - `ayar: ciftci kisisi baglanir, kisi silinince bos kalir`.
- [ ] **Step 2: Run** `cd finans && node --test test/tarlalar/040_cks_taahhut.test.mjs` → FAIL (function missing).
- [ ] **Step 3: Write the migration.** Renew raises `'Yenilenecek parsel seçilmedi.'`, `'Belge türü Taahhütname ya da Kira olmalı.'`, `'Bitiş tarihi başlangıçtan sonra olmalı.'`, `'Taahhütname en fazla 5 yıl olabilir.'` (bitis > baslangic + interval '5 years' - 1 day), `'Bazı parseller bulunamadı.'` (updated count ≠ distinct ids). Grants: execute to authenticated, service_role; revoke from public, anon.
- [ ] **Step 4: Run** the file → PASS; then `cd finans && npm test` → all pass.
- [ ] **Step 5: Commit** `git add finans/supabase/migrations/040_cks_taahhut.sql finans/test/tarlalar/040_cks_taahhut.test.mjs && git commit -m "CKS taahhutname: liste ve yenileme islevleri (040)"`

### Task 2: Pure module `CksTaahhut`

**Files:**
- Create: `web/js/cks/cks-taahhut.js` (global `CksTaahhut`)
- Test: `test/cks-taahhut.test.js` (load with `vm` like `test/cks-cikti.test.js`, with `CksCikti` loaded first)

**Interfaces:**
- Consumes: rows of `cks_taahhut_satirlari`; `CksCikti.esc`.
- Produces:
  - `evetMi(s) → boolean` (tapu and kullanılan present, |fark| < 1)
  - `durum(s, yil) → 'gecerli'|'yenilenmeli'|'yok'` (yok: missing dates; gecerli: bitis ≥ `yil-08-31` and baslangic < `yil-08-31`)
  - `oneri(s) → 'Kira'|'Taahhütname'` (Kira when `hissedarlar.length ≤ 1` and `evetMi`)
  - `varsayilanBaslangic(yil) → 'YYYY-10-01'` of `yil-1`; `bitisHesapla('2027-10-01', 4) → '2031-09-30'`
  - `uyarilar(s) → string[]`: "Tapu alanı yok.", "Hissedar yok.", "Hissedarların toplamı işlenen alanla tutmuyor (X m² / Y m²).", "TC'si eksik: Ad.", "Hisse alanı eksik: Ad.", "Birden çok parselli tarlada kısmi parsel: hisseleri parsele göre kontrol et." (only for Hayır rows)
  - `adBicim('Fatma Uraz') → 'Fatma URAZ'` (last word Turkish upper case; one word stays as is upper)
  - `muhtarSatiri(koy, mahalle)` → `'Keşanoğlu Mahalle Muhtarı'` / `'Bayramiç Köy Muhtarı'`
  - `sayfalar(satirlar) → [{koy, mahalle, evet, baslangic, bitis, satirlar: [{yer, ada, parsel, parselM2, hisseM2, ad, tc}]}]` — only Taahhütname rows with both dates and tapu alanı; order muhtarlık (`localeCompare` 'tr'), Evet before Hayır, period, person key; 14 rows per page; Evet key = `alicilar.join(', ')` or `tarla_ad`; Hayır: union parcels sharing a shareholder name, pack whole parcels while ≤ 14 rows, a parcel over 14 rows continues on the next page with `yer/ada/parsel` repeated on its first row there. In Hayır rows `yer/ada/parsel` only on a parcel's first row; `parselM2` on every row.
  - `taahhutHtml(sayfalar, ayar) → string` — one `<section class="cks-ek5">` per page, EK-5 texts verbatim from the spec's Drive example, period as dd/mm/yyyy, areas with thousands dots, farmer `ayar.ciftci.ad` (via `adBicim`) and `ayar.ciftci.tc`, empty TC → dotted line, Evet/Hayır as ☒/☐, 14 numbered rows always drawn.
- [ ] **Step 1: Write the failing tests** with these exact cases:
  - `durum`: bitis `2028-08-30` with yil 2028 → `'yenilenmeli'`; `2028-08-31` → `'gecerli'`; no dates → `'yok'`.
  - `bitisHesapla('2026-10-01', 4) === '2030-09-30'`; `oneri` single-owner whole → `'Kira'`, two shareholders → `'Taahhütname'`.
  - Grouping reproduces the Drive Keşanoğlu example: Mehmet Maltepe Evet rows 114/33 + 185/79 on one page; Hayır parcels 208/226 (5 people), 189/60 (4), 208/212 (4) sharing names on one page of 13 rows; another person's Evet parcel on its own page.
  - A 15-row single parcel gives two pages, second page's first row repeats yer/ada/parsel.
  - `uyarilar` for shares 8.333 vs used 3.700 contains "tutmuyor"; missing TC row → "TC'si eksik".
  - `taahhutHtml` contains `01/10/2026 tarihinden 30/09/2030`, `Keşanoğlu Mahalle Muhtarı`, `27.368`, `☐` and `☒`, and escapes a name with `<`.
- [ ] **Step 2: Run** `node --test test/cks-taahhut.test.js` → FAIL.
- [ ] **Step 3: Implement** `web/js/cks/cks-taahhut.js`.
- [ ] **Step 4: Run** the file → PASS; `node --test "test/*.test.js"` → all pass.
- [ ] **Step 5: Commit** `git add web/js/cks/cks-taahhut.js test/cks-taahhut.test.js && git commit -m "CKS taahhutname: durum, oneri, sayfalama ve EK-5 ciktisi"`

### Task 3: Screen part, settings, wiring, docs

**Files:**
- Create: `web/js/cks/cks-taahhut-ekran.js` (global `CksTaahhutEkran`)
- Modify: `web/js/cks/cks-ekran.js`, `web/js/tarlalar/tarla-veri.js`, `web/js/uygulama/yonetici-ana.js`, `web/css/cks-yonetici.css`
- Modify docs: `docs/features/14-cks.md` (new 14.5, §14.4 TC rule, files, known issues), `docs/features/03-fields.md` (3.4: shareholder list holds only worked shares, owner 2026-12-23), `docs/roadmap.md`, root `CLAUDE.md` index row 14 ("…, taahhütname").
- Test: `test/cks-ekran.test.js` (add), existing `test/tema.test.js`, `test/boyut.test.js`, `finans/test/gizlilik.test.mjs`

**Interfaces:**
- Consumes: Task 1 functions; Task 2 `CksTaahhut`.
- Produces:
  - `TarlaVeri.cksTaahhutSatirlari(yil)` (rpc), `TarlaVeri.cksBelgeYenile(ids, tur, baslangic, bitis)` (rpc), `TarlaVeri.cksKisiler()` (`muhataplar` `id, ad` ordered by ad); `cksAyarGetir` also selects `ciftci_muhatap_id, ciftci:muhataplar(ad, tc_no)`.
  - `CksEkran.yazdir(html, yatay)` exported; `ciz()` renders `<div data-cks="taahhut"></div>` and calls `CksTaahhutEkran.ac(el, d.yil, d.ayar, CksEkran.yazdir)`.
  - Settings: select `data-ayar="ciftci_muhatap_id"` ("Taahhüt eden çiftçi") filled from `cksKisiler()`; saved as number or null; after save the settings are fetched again. The TC note becomes: "Beyanda ve dilekçede TC basılmaz, elle yazılır. Taahhütnamede kişilerin adı ve TC'si basılır."
  - Section "Taahhütname ve kira sözleşmeleri": counts per state, rows with checkbox (`data-th-sec`, default ticked for yenilenmeli/yok), text "muhtarlık · ada/parsel · tarla · kişi · Evet/Hayır · tür · dd.mm.yyyy–dd.mm.yyyy · durum"; "Seçilenleri yenile" opens an inline form (tür select with the ticked rows' common suggestion preselected and a note if mixed, başlangıç date input default `varsayilanBaslangic`, yıl 1–5 / 1–10, computed bitiş shown) → `Arayuz.onayAc('N parselin belgesi yenilensin mi?')` → `cksBelgeYenile` → reload section; "Taahhütnameleri yazdır" prints `taahhutHtml(sayfalar(ticked Taahhütname rows))` A4 portrait, toast if none; "Kontrol et" list from `uyarilar`; farmer missing → note in that list.
  - `yonetici-ana.js` bag `cks` loads `js/cks/cks-taahhut.js` and `js/cks/cks-taahhut-ekran.js` before `cks-ekran.js`.
- [ ] **Step 1: Write failing test** in `test/cks-ekran.test.js`: `CksTaahhutEkran.secimVarsayilan(satirlar, yil)` returns ids of yenilenmeli/yok rows only.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement** the files above; print CSS: `.cks-ek5` one page each (`break-after: page`), table borders, small font so 14 rows + texts fit one A4 portrait page.
- [ ] **Step 4: Run** `node --test "test/*.test.js"` and `cd finans && npm test` → all pass.
- [ ] **Step 5: Browser check** with a temporary stub page (deleted before commit), fake names and TCs only: phone 375 px and desktop; renew flow; print preview A4 portrait, one EK-5 per page, 14 rows visible.
- [ ] **Step 6: Commit** screen, wiring, CSS, tests and docs by path: "CKS taahhutname ekrani: yenileme ve EK-5 yazdirma".

### Task 4: Live and acceptance (owner's yes per step)
- [ ] Merge `origin/main` into the branch; re-check the migration number against live `list_migrations`; all three test suites pass.
- [ ] With the owner's yes: apply the migration to live; set `ciftci_muhatap_id` to the farmer's person (by name, no TC in chat).
- [ ] Acceptance query on live: for Keşanoğlu, compare the generated pages (parcels per page, Evet/Hayır, people) with the Drive "Taahhütnameler - Keşanoğlu Muhtarlığı" document; report differences to the owner without TCs.
- [ ] With the owner's yes: merge to `main`, push, verify the Pages run and that the new files are served.
- [ ] Update memory; remove the worktree and branch.
