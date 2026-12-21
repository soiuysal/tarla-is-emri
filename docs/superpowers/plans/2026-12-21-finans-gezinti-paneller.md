# Finance navigation (Özet, panel tiles, one-step back) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Panel tiles with icon and note, a top-left link that goes one step up, home screen renamed "Özet".

**Architecture:** Panel list and back-target rules live in a new pure module `web/js/finans/ortak/gezinti.js` (node-tested). The shell `ortak/kabuk.js` renders header link, tiles and the in-panel switch from it. Icons are inline `<symbol>`s in `finans.html`.

**Tech Stack:** vanilla ES modules, CSS tokens from `tema.css`, `node --test`.

**Spec:** `docs/superpowers/specs/2026-12-21-finans-gezinti-paneller-design.md`

## Global Constraints
- Visible text Turkish, exactly as in the spec's tile list; identifiers ASCII.
- No hex colours outside `tema.css`; touch targets ≥48 px; text ≥14 px; no horizontal scroll at 375 px.
- Routes unchanged (`#ana` is still the home route). No SQL, no data module changes.
- Finance files are not in the SW precache, so no `ONBELLEK_ADI` bump (check `web/sw.js` stays untouched).

## Review Focus
- Opening a panel screen by address or reload: back link must say "‹ Paneller", not crash on a missing previous screen.
- Ring slice on Özet → Harcama → switch to Kalemler: back still says "‹ Özet".
- Old bookmarks `#alimlar`, `#girdiler`, `#ozet`: redirect still works and the switch/header are right.
- Season change on a panel screen (refresh of the same screen) keeps the back target.
- Long tile notes at 320–375 px wrap inside the tile, never overflow.

---

### Task 1: `gezinti.js` pure module

**Files:** Create `web/js/finans/ortak/gezinti.js`; Test `finans/test/ortak/gezinti.test.mjs`

**Interfaces — Produces:**
- `PANELLER: Array<{kod, ad, not, ikon, ekranlar: Array<{kod, ad}>}>` in spec order; `kod` = first screen's code; `ikon` = `'ik-<kod>'`.
- `panelBul(ekranKod: string) -> panel | null`
- `ustEkranSec(yeni: string, eski: string|null, eskiUst: string|null) -> 'ana'|'paneller'|null` (null when `yeni` is not a panel screen)
- `geriHedefi(kod: string, ust: string|null) -> {href: string, metin: string}`

- [ ] **Step 1: failing tests** — `PANELLER` names/notes equal the spec list; every screen code `harcama, kalemler, satislar, gelirler, kira, envanter, krediler, cari, nakit, maliyet` is in exactly one panel; `panelBul('kalemler').ad === 'Harcama'`, `panelBul('ana') === null`; `ustEkranSec('harcama','ana',null) === 'ana'`, `ustEkranSec('kalemler','harcama','ana') === 'ana'`, `ustEkranSec('harcama',null,null) === 'paneller'`, `ustEkranSec('kira','paneller',null) === 'paneller'`, `ustEkranSec('kira','harcama','ana') === 'paneller'` (different panel), `ustEkranSec('paneller','kira','paneller') === null`; `geriHedefi('ana')` = `{href:'index.html', metin:'← Fieldmate'}`, `geriHedefi('paneller')` = `{href:'#ana', metin:'‹ Özet'}`, `geriHedefi('kira','paneller')` = `{href:'#paneller', metin:'‹ Paneller'}`, `geriHedefi('cari','ana')` = `{href:'#ana', metin:'‹ Özet'}`, `geriHedefi('cari',null)` = Paneller target.
- [ ] **Step 2:** `cd finans && node --test test/ortak/gezinti.test.mjs` → FAIL (module missing).
- [ ] **Step 3:** implement.
- [ ] **Step 4:** same command → PASS.

### Task 2: Shell, page and styles

**Files:** Modify `web/js/finans/ortak/kabuk.js`, `web/finans.html`, `web/css/finans-ortak.css`, `web/js/finans/rapor/ekran-ana.js` (`ad: 'Özet'`), `finans/test/ui-uyum.test.mjs`

**Interfaces — Consumes:** everything from Task 1.

- [ ] **Step 1: update `ui-uyum` navigation test** — keep `ALT_BAR = ['ana', 'paneller']`, `ANA_EKRAN = 'ana'`, close-layers assertion; replace the `grup: 'panel'` / `panel: 'Harcama'` regexes with: every `EKRANLAR` code except `ana` is in `PANELLER` (import `gezinti.js`), `finans.html` has a `<symbol id="ik-<kod>">` for each panel `ikon`, `ekran-ana.js` has `ad: 'Özet'`, `finans.html` has `id="geri-baglantisi"`. Run → FAIL.
- [ ] **Step 2: kabuk** — `EKRANLAR` entries keep `kod`, `ad`, `modul` (drop `grup`/`panel`; `ana` ad `'Özet'`); module state `ustKod`; in `ekranAc` set `ustKod = ustEkranSec(kod, aktifKod, ustKod)` only when `kod !== aktifKod`; header link `#geri-baglantisi` gets `geriHedefi(kod, ustKod)`; header name = panel `ad` for panel screens; for panels with >1 screen prepend a switch `nav.panel-gecis` of links (`aria-current="page"` on the open one) above the screen box; Paneller renders `.panel-kutulari` grid of `a.panel-kutusu` (svg `<use href="#ik-…">` in `.panel-ikon`, `strong` name, `span.panel-notu`). Bottom bar marks Paneller for any panel screen (`panelBul`).
- [ ] **Step 3: finans.html** — header link gets `id="geri-baglantisi"`; add hidden inline `<svg>` with 7 symbols (24 grid, stroke 2, round caps/joins, `fill="none" stroke="currentColor"`).
- [ ] **Step 4: CSS** — replace `.panel-grup`/`.panel-satiri` rules with `.panel-kutulari` (2 columns, gap 10px), `.panel-kutusu` (min-height 112px, radius 10px, `--zemin`, 1px `--kenarlik`, pressed state), `.panel-ikon` (40px, radius 10px, `--marka-acik` bg, `--marka` colour, svg 24px), `.panel-notu` (14px, `--metin-ikincil`), `.panel-gecis` (segmented, 48px, selected `--marka-acik`/`--marka`).
- [ ] **Step 5:** `cd finans && npm test` and `node --test "test/*.test.js"` → all pass.
- [ ] **Step 6: browser check** (`finans-mock`, 375 px): Özet header "← Fieldmate"; Paneller tiles; Harcama tile → "‹ Paneller", switch to Kalemler, back → Paneller; ring slice → Harcama → back "‹ Özet"; `#girdiler` redirect; season change keeps back text; no horizontal scroll.

### Task 3: Docs and commit
- [ ] Update `docs/features/09-finance.md` §9.4 (Özet name, tiles, switch, back rules, `gezinti.js`) and the Design history line ("← Fieldmate" only on Özet); `docs/roadmap.md` only if it names "Ana sayfa / Paneller".
- [ ] Commit spec, plan, code, tests, docs on branch `finans-cila`.
