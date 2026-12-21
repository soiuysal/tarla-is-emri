# İşler detailed filter Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the single iş türü dropdown (manager) and chip rows (driver) in the İşler tab with multi-select pickers for iş türü, ürün, alt tür and (manager, completed jobs) tamamlayan şoför.

**Architecture:** One shared classic-script global `FiltreSecici` (`web/js/isler/filtre-secici.js`, node-testable via `module.exports`) holds the pure filter/option logic and a small picker UI. Manager (`yonetici-faaliyet*.js`) and driver (`sofor-ana.js`) both keep a selection object `sec` and call `FiltreSecici.suz`. No backend or API change.

**Tech Stack:** Vanilla JS, Leaflet (untouched), `node --test`.

**Spec:** `docs/superpowers/specs/2026-12-21-isler-detayli-filtre-design.md`

## Global Constraints
- Vanilla JS, no framework, no build step; classic scripts; one global per file.
- All visible text Turkish; identifiers ASCII; sentence case labels.
- Drivers never get a şoför picker, prices, costs, tenure (hard rule 1); no backend change.
- Driver files must not contain the words "finans" or "supabase".
- New file in `web/` must be in `index.html` and `sw.js` `ONBELLEK_DOSYALARI`; bump `ONBELLEK_ADI` (`tarla-is-emri-vNN`) in every task that touches `web/` (Tasks 2, 3, 4).
- Within one picker OR; across pickers AND; ürün toggle "Biri olsun" (default) / "İkisi de olsun".
- Docs updated in the same commit as behaviour (`06-manager-app.md` §6.4, `05-driver-app.md` §5.3); root `CLAUDE.md` untouched.
- Touch targets ≥48 px; status never by colour alone (`web/CLAUDE.md`).

## Review Focus
- Job without `girdiler` (undefined or empty) while a ürün filter is active: excluded, no exception.
- `alt_tur` "Pulluk", " pulluk" and "PULLUK" merge into one option; blank `alt_tur` is never an option.
- A selected value that disappears from the data after a refresh stays as a chip with count 0; the list shows the empty message instead of silently dropping the filter.
- Şoför selection is ignored while the status chip is Planlanan or Devam eden (hidden filter must not apply).
- Panel search is Turkish-aware: typing "ilaç" finds "İlaçlama" (dotted İ), and "ışık" matches "Işık" (dotless ı).
- Completed jobs with blank `tamamlayan` appear under the option "Belirtilmemiş".

---

### Task 1: Pure filter core

**Files:**
- Create: `web/js/isler/filtre-secici.js` (pure part only)
- Create: `test/filtre-secici.test.js`

**Interfaces:**
- Produces (global `FiltreSecici`, also `module.exports`):
  - `bos() -> { tur: [], urun: [], alt: [], sofor: [], urunMod: 'biri' }`
  - `anahtar(s) -> string`: trim, collapse inner whitespace, `toLocaleLowerCase('tr')`; `null`/undefined → `''`.
  - `etkin(sec, soforGoster) -> sec`: copy of `sec` with `sofor: []` when `soforGoster` is false.
  - `uyar(is, sec, haric) -> boolean`: true when the job passes every picker except the one named by `haric` (`'tur'|'urun'|'alt'|'sofor'|undefined`).
  - `suz(isler, sec) -> is[]`: order preserved.
  - `secenekler(isler, alan, sec) -> [{ deger, etiket, adet }]`: `alan` is `'tur'|'urun'|'alt'|'sofor'`; counts jobs in `isler` passing all other pickers (`uyar(..., alan)`); sorted by `adet` desc then `etiket` (`localeCompare` 'tr'). `deger` for `alt` is `anahtar(alt_tur)`, `etiket` its first-seen trimmed text; for `sofor` blank `tamamlayan` becomes `deger: ''`, `etiket: 'Belirtilmemiş'`. Selected values with no jobs are appended with `adet: 0`.
  - `gorunur(isler, alan) -> boolean`: `urun` → some job has `girdiler.length`; `alt` → some job has non-blank `alt_tur`; `tur` → true when `isler` is non-empty; `sofor` → some job has `tamamlayan` or `durum === 'Tamamlandı'`.

- [ ] **Step 1: Write failing tests in `test/filtre-secici.test.js`** (`require('../web/js/isler/filtre-secici.js')`), sample jobs include: İlaçlama with `girdiler:[{ad:'Glifosat'}]`, İlaçlama with Glifosat + 'Bor yaprak gübresi', Gübreleme without `girdiler` key, Toprak işleme with `alt_tur` 'Pulluk' / ' pulluk' / 'PULLUK' / '', completed jobs by 'Hakkı', 'Mehmet', ''. Tests:
  - `suz` with `urun:['Glifosat']` returns jobs containing it, and does not throw on the job with no `girdiler`.
  - `urunMod:'hepsi'` with `urun:['Glifosat','Bor yaprak gübresi']` returns only the job having both; `'biri'` returns both jobs.
  - `secenekler(isler,'alt',bos())` yields exactly one option (`adet` 3, `etiket` 'Pulluk'); blank not listed.
  - `secenekler` counts respect other pickers (select tür 'İlaçlama' → Pulluk option absent from `alt`).
  - Selected `urun:['Yok']` appears with `adet: 0`.
  - `secenekler(..,'sofor',..)` contains `{deger:'', etiket:'Belirtilmemiş'}`.
  - `etkin(sec,false).sofor` is `[]` and `suz` then ignores the şoför choice; the input `sec` is not mutated.
  - `gorunur` false for `urun` when no job has `girdiler`.
- [ ] **Step 2: Run** `node --test test/filtre-secici.test.js` — expect FAIL (module missing).
- [ ] **Step 3: Implement** the functions above in `web/js/isler/filtre-secici.js` as an IIFE global `var FiltreSecici = (function(){ … })();` ending with the repo's `if (typeof module !== 'undefined' && module.exports) module.exports = FiltreSecici;`. `urunMod` value for "İkisi de" is `'hepsi'`.
- [ ] **Step 4: Run** `node --test test/filtre-secici.test.js` — expect all PASS.
- [ ] **Step 5: Commit** `git add web/js/isler/filtre-secici.js test/filtre-secici.test.js && git commit -m "Isler filtre: saf suzme cekirdegi"`.

### Task 2: Picker UI, styles, registration

**Files:**
- Modify: `web/js/isler/filtre-secici.js` (add UI part)
- Create: `web/css/isler-filtre.css`
- Modify: `web/index.html` (link css after `isler.css`; script before `sofor-liste.js`), `web/sw.js` (both files into `ONBELLEK_DOSYALARI`, bump `ONBELLEK_ADI`)
- Test: `test/filtre-secici.test.js`, `test/paket-butunlugu.test.js` (must still pass)

**Interfaces:**
- Consumes: Task 1 functions.
- Produces:
  - `panelHtml(secenekler, secili, ara, grupla) -> string`: HTML of the panel list. `secenekler` as from `secenekler()`, `secili` array of `deger`, `ara` search text (Turkish-aware via `anahtar`), `grupla` optional `function(deger) -> string` category (`''` = no group). Each row is `<label class="fs-satir"><input type="checkbox" data-deger="…" [checked]> etiket <span class="fs-adet">N iş</span></label>`, values escaped; group headings `<div class="fs-grup">`.
  - `kur(kap, ayar) -> { ciz(isler) }`: `kap` container element; `ayar = { sec, alanlar: ['tur','urun','alt','sofor'], etiketler: {tur:'İş türü', urun:'Ürün', alt:'Alt tür', sofor:'Tamamlayan'}, soforGoster: function() -> boolean, grupla: function(urunAdi) -> string (optional), degisti: function() }`. `ciz(isler)` receives the jobs already narrowed by status/date/season, renders one row of picker buttons (only those where `gorunur` is true, şoför only when `soforGoster()`), the open panel (inline under the row, one open at a time, with search input `data-share-edit` not needed), removable chips for selected values, and the Biri/İkisi de toggle when `sec.urun.length > 1`. Any change mutates `ayar.sec` and calls `ayar.degisti()`. Re-rendering must not blur the search input (update only the list part while typing).

- [ ] **Step 1: Write failing tests** for `panelHtml`: lists options with counts "3 iş"; hides non-matching rows for `ara: 'ilaç'` against 'İlaçlama'; checked attribute for selected; groups emit one `fs-grup` per category in order; an `etiket` containing `<b>` is escaped.
- [ ] **Step 2: Run** `node --test test/filtre-secici.test.js` — FAIL.
- [ ] **Step 3: Implement** `panelHtml` and `kur`. Reuse the global `Arayuz.esc` is not allowed (file loads before Arayuz parts and runs in node): write a local `esc`.
- [ ] **Step 4: Styles** in `web/css/isler-filtre.css` using `:root` variables and existing `.cip` chip look: picker buttons ≥48 px high, panel with max-height 50vh scroll, rows ≥48 px, `.fs-adet` secondary colour.
- [ ] **Step 5: Register** the css and script in `index.html` and `sw.js`; bump `ONBELLEK_ADI`.
- [ ] **Step 6: Run** `node --test "test/*.test.js"` — all PASS (includes `paket-butunlugu`, `sw`).
- [ ] **Step 7: Commit** `git add -A web test && git commit -m "Isler filtre: secici arayuzu ve stil"` (stage only these paths).

### Task 3: Manager İşler integration

**Files:**
- Modify: `web/js/isler/yonetici-faaliyet.js` (`filtrele`, `baglan` state), `web/js/isler/yonetici-faaliyet-suzgec.js` (`ciz`, `indir`), `web/js/isler/yonetici-faaliyet-liste.js` (remove `.yf-tur` listener at line ~154), `web/css/isler-yonetici.css` (drop `.yf-suzgec` select rules if unused), `web/sw.js` (bump)
- Test: `test/yonetici-faaliyet.test.js`

**Interfaces:**
- Consumes: `FiltreSecici.bos/suz/etkin/kur`.
- Produces: `YoneticiFaaliyet.filtrele(isler, grupAnahtar, sec)` where `sec` is a selection object **or** a string (legacy iş türü; `''` = all) so existing calls and tests keep working. `B.durum.sec` (replaces `B.durum.tur`).

- [ ] **Step 1: Failing tests** in `test/yonetici-faaliyet.test.js`: `filtrele(isler,'plan',{...FiltreSecici.bos(), tur:['Gübreleme']})` returns `['1']`; string argument `'Gübreleme'` still returns `['1']`; selection with `tur:['Gübreleme','İlaçlama']` in group `devam` returns `['2','5']`.
- [ ] **Step 2: Run** `node --test test/yonetici-faaliyet.test.js` — FAIL.
- [ ] **Step 3: Implement** `filtrele(isler, grupAnahtar, sec)`: status group first, then `FiltreSecici.suz`; string `sec` converts to `{…bos(), tur: sec ? [sec] : []}`. `yonetici-faaliyet.js` must `require('./filtre-secici.js')` only under `module.exports` check (node), otherwise use the global.
- [ ] **Step 4: Wire `ciz()`** in `yonetici-faaliyet-suzgec.js`: init `B.durum.sec = FiltreSecici.bos()`; remove the `turler` array, the `.yf-tur` select and `B.durum.tur` reset; compute `etkinSec = FiltreSecici.etkin(B.durum.sec, grup is 'tamam' or 'hepsi')`; `gorunen` (after date/season narrowing) → picker `ciz(gorunen)`; list, group chip counts, summary and `indir()` use `etkinSec`. Create the picker once with `FiltreSecici.kur(...)` into a new `.yf-secici` element in the skeleton; `degisti` → `suzgecDegisti()` (sets `sigdir` as the old iş türü change did). `grupla` uses categories from `Api.get('is_secenekleri')` (`y.girdiler[].{ad,kategori}`) fetched once on first ürün panel open and cached on `B`; on failure the list is flat (no error shown).
- [ ] **Step 5: Remove** the `.yf-tur` change listener in `yonetici-faaliyet-liste.js`; keep the sezon select untouched.
- [ ] **Step 6: Run** `node --test "test/*.test.js"` — PASS; bump `ONBELLEK_ADI`.
- [ ] **Step 7: Verify in browser** (`web-yerel`, manager `?y=` or mock): pick İlaçlama → Ürün panel lists products with counts and category groups; pick two products and flip Biri/İkisi de; Tamamlanan shows the Tamamlayan picker, Planlanan hides it and ignores a prior choice; map, list and "Excel'e indir" all follow the filters; phone width and ≥900 px layouts.
- [ ] **Step 8: Commit** `git add web test && git commit -m "Isler filtre: yonetici ekrani secicilerle"`.

### Task 4: Driver İşler integration

**Files:**
- Modify: `web/js/uygulama/sofor-ana.js` (`filtreliIsEmirleri`, `guncelleEkrani`, nearest-field filter use at ~112–131), `web/js/isler/sofor-liste.js` (remove `cipleriGuncelle`/`altCipleriGuncelle`), `web/index.html` (replace `#filtre-cipler` and `#alt-filtre-cipler` with `#filtre-secici`), `web/js/uygulama/*` state init for `hal.aktifFiltre`/`hal.aktifAltFiltre` → `hal.filtre`, `web/sw.js` (bump)
- Test: `test/paket-butunlugu.test.js`, `test/sofor-giris-ekran.test.js` (must still pass)

**Interfaces:**
- Consumes: `FiltreSecici.bos/suz/kur`. Driver state `hal.filtre` (selection object), `alanlar: ['tur','urun','alt']`, `soforGoster: () => false`, no `grupla` (categories are not sent to drivers; flat alphabetical list).

- [ ] **Step 1:** `filtreliIsEmirleri()` returns `FiltreSecici.suz(hal.isEmirleri, hal.filtre)`; `filtreEtiketi` for the summary line is the chosen iş türleri joined with ", " (or "iş" when none, matching today's wording for 'tumu').
- [ ] **Step 2:** In `guncelleEkrani` replace the two chip calls with the picker `ciz(hal.isEmirleri)`; `degisti` → `guncelleEkrani()`.
- [ ] **Step 3:** Delete the replaced functions and every `aktifFiltre`/`aktifAltFiltre` reference (`grep -rn "aktifFiltre\|aktifAltFiltre\|filtre-cipler" web test`); fix `paket-butunlugu` expectations only if they reference removed members.
- [ ] **Step 4: Run** `node --test "test/*.test.js"` and `cd finans && npm test` (privacy test) — PASS; bump `ONBELLEK_ADI`.
- [ ] **Step 5: Verify in browser** (`?s=sofor`, mock data): pickers for İş türü / Ürün / Alt tür only, no şoför picker, no price anywhere; "Nearest open field" button respects the filter; offline reload keeps working.
- [ ] **Step 6: Commit** `git add web test && git commit -m "Isler filtre: sofor ekrani secicilerle"`.

### Task 5: Docs

**Files:**
- Modify: `docs/features/06-manager-app.md` §6.4, `docs/features/05-driver-app.md` §5.3, `docs/superpowers/specs/2026-12-21-isler-detayli-filtre-design.md`, `docs/roadmap.md`

- [ ] **Step 1:** §6.4: replace the iş türü filter wording with the picker behaviour (four pickers, OR within / AND across, ürün toggle, faceted counts, şoför only on Tamamlanan/Hepsi, categories from `is_secenekleri`, Excel follows all filters, filters reset on reload); mention `filtre-secici.js` in the Files line. §5.3: replace the chip bullets with the three pickers (no şoför, flat product list). Short bullets, no code blocks.
- [ ] **Step 2:** In the design doc mark status "implemented" and record the decision: product categories come from `is_secenekleri` for the manager only; drivers get a flat list (no backend change).
- [ ] **Step 3:** `docs/roadmap.md`: one line under the İşler feature status; no prices, owners or data.
- [ ] **Step 4: Commit** `git add docs && git commit -m "Dokuman: Isler detayli filtre"`.
