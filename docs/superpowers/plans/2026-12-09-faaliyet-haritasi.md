# Faaliyetler map + list Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The manager Faaliyetler tab shows the filtered jobs on a map as well as in the list (phone: Harita | Liste switch; ≥900 px: side by side), with list↔map linking.

**Architecture:** `web/js/yonetici-faaliyet.js` keeps owning the tab. Its container gets a fixed skeleton once (top bar, body with map div + list div) so the Leaflet map survives list re-renders. The map is a fourth instance from the existing `_haritaOlustur()` (`web/js/harita.js`); highlighting is a separate Leaflet layer owned by the module, so `harita.js` does not change.

**Tech Stack:** Vanilla JS (classic script, one global), Leaflet 1.x from CDN, CSS in `web/css/style.css`, `node --test`.

**Spec:** `docs/superpowers/specs/2026-12-09-faaliyet-haritasi-design.md`

## Global Constraints
- No framework, no build, no new libraries; manager code stays out of `index.html` (loaded by `app.js` `betikYukle`).
- Visible text Turkish; identifiers ASCII; no new emoji (inline SVG icon with Turkish `aria-label`).
- Touch targets ≥48 px primary, ≥40 px secondary; status in the list stays word + colour.
- Breakpoint: wide layout at `min-width: 900px`; list column ~360 px.
- Phone opens the tab on **Harita**; choice kept while the page is open.
- Fields with no job in the filter: faint outline only (no crop colour, no crop badge).
- Map draws exactly the jobs the list shows (same status group + iş türü).
- `style.css` is precached: bump `ONBELLEK_ADI` in `web/sw.js` (`tarla-is-emri-v14` → `v15`).
- Docs: update `docs/features/06-manager-app.md` §6.4 in the same commit as the code.
- Do not commit or push without Iso's go-ahead (push to `main` deploys).

## Review Focus
- A field tapped on the map whose job is inside a group of ≥2 in the list must open that group with the job expanded, not a lone row (Task 1 `odakBul` test).
- A field with no job in the current filter: tapping it does nothing (Task 1 test: `odakBul` returns `null`).
- Switching filter chip / iş türü clears the highlight and refits the map to the new set; with an empty set the map fits all fields instead of staying blank (Task 3 browser check).
- Poll refresh (`degisti` → `yukle`) must not reset the user's map position or highlight (Task 3 browser check: only filter changes refit).
- Map created while the container is hidden (wide→phone, tab hidden) must be resized on show (`invalidateSize`), else tiles render grey (Task 2 browser check).

## Interaction decision (Claude's call, flagged to Iso)
Tapping a row already expands its details (edit/cancel/history). To keep that and still give one-tap "show on map", every job row and group header gets a pin button (inline SVG, `aria-label="Haritada göster"`, 44×44 px). Pin: highlight + zoom, and on the phone switch to Harita. Plain row/group tap: expands as today and also highlights on the map (visible immediately on wide screens).

---

### Task 1: Pure helpers with tests

**Files:**
- Modify: `web/js/yonetici-faaliyet.js` (move filter logic out of `ciz` into pure functions; CommonJS export at file end like `web/js/olcum.js`)
- Test: `test/yonetici-faaliyet.test.js`

**Interfaces:**
- Produces (exposed on `YoneticiFaaliyet` and `module.exports`):
  - `GRUPLAR` (existing array, unchanged)
  - `filtrele(isler: Array, grupAnahtar: string, tur: string) -> Array` — jobs with `is_turu === tur` (or any if `tur === ''`) whose `durum` is in that group's `durumlar`; order kept.
  - `odakBul(liste: Array, tarlaId: string) -> {isId: string, grupId: string|null} | null` — first job in `liste` (already sorted) with that `tarla_id`; `grupId` is its `grup_id` only if ≥2 jobs in `liste` share it, else `null`.

- [ ] **Step 1: Write the failing tests** (`require('../web/js/yonetici-faaliyet.js')`)
  - `filtrele: plan grubu sadece Yapılacak` — input with durum Yapılacak, Başlandı, Tamamlandı → `filtrele(x,'plan','')` returns only the Yapılacak one.
  - `filtrele: devam grubu Başlandı ve Yarım kaldı` — both returned, Tamamlandı not.
  - `filtrele: is turu suzer` — `filtrele(x,'plan','Gübreleme')` drops a Yapılacak 'İlaçlama'.
  - `odakBul: tek is` — `odakBul([{is_id:'a',tarla_id:'T1'}],'T1')` deepEquals `{isId:'a',grupId:null}`.
  - `odakBul: ilk eslesen` — two jobs on T1, returns the first in array order.
  - `odakBul: grup en az iki uyeli` — jobs a(T1,g1), b(T2,g1) → `odakBul(l,'T1')` deepEquals `{isId:'a',grupId:'g1'}`.
  - `odakBul: listede tek kalan grup uyesi grup sayilmaz` — only a(T1,g1) in list → `grupId: null`.
  - `odakBul: tarlada is yok` — returns `null`.

- [ ] **Step 2: Run to see it fail**
  Run: `node --test "test/*.test.js"` · Expected: new file fails (`filtrele is not a function`).

- [ ] **Step 3: Implement** `filtrele` and `odakBul` at IIFE top level, use `filtrele` inside `ciz` (counts per chip and the list), return them from the IIFE, add `if (typeof module !== 'undefined' && module.exports) module.exports = YoneticiFaaliyet;` at file end.

- [ ] **Step 4: Run tests** — `node --test "test/*.test.js"` · Expected: all pass (olcum, hava, new).

### Task 2: Skeleton, map, phone switch, wide layout

**Files:**
- Modify: `web/js/yonetici-faaliyet.js` (`baglan`, `ciz`, `yenidenCiz`, new map drawing)
- Modify: `web/js/app.js:700-712` (opts + resize on tab show)
- Modify: `web/css/style.css:968-982` (manager Faaliyetler section)
- Modify: `web/sw.js:6` (`v14` → `v15`)

**Interfaces:**
- Consumes: Task 1 `filtrele`; global `_haritaOlustur()` → `{baslat(id), ciz(tarlalar, islerTarlaGore, tikla), harita(), boyutGuncelle(), ilkGorunumeSigdir(tarlalar)}`.
- Produces: `baglan(opts)` now also takes `opts.tarlalar: () => Array` (all fields with `tarla_id, geometri, merkez`) and returns `{ yukle(), boyutGuncelle() }`. Internal state adds `durum.gorunum: 'harita'|'liste'` (default `'harita'`) and `durum.sigdir: boolean` (true at start and after a filter change). DOM: `.yf-ust` (re-rendered), `.yf-govde[data-gorunum]` containing `.yf-harita` (created once) and `.yf-liste-kap` (re-rendered list, own scroll).

- [ ] **Step 1: Skeleton.** On first `ciz`, build `opts.kap` once as `.yf-ust` + `.yf-govde` (`.yf-harita` with a generated id, `.yf-liste-kap`); create the map with `_haritaOlustur().baslat(id)`. Afterwards `ciz` only rewrites `.yf-ust` and `.yf-liste-kap`. `yenidenCiz` keeps `.yf-liste-kap.scrollTop`.
- [ ] **Step 2: Switch.** In `.yf-ust`, below the iş türü select, a `<nav class="yf-gecis">` with two `.sekme-buton` buttons `Harita` / `Liste` (`data-gorunum`); tap sets `durum.gorunum`, updates `.yf-govde[data-gorunum]`, calls map `boyutGuncelle()` when going to Harita.
- [ ] **Step 3: Draw the map** after every `ciz`: `harita.ciz(soluk, islerTarlaGore(liste), tikla)` where `soluk` is `opts.tarlalar()` with `mahsul: ''` copied in for fields that have no job in `liste` (so `ciz` draws them faint, without badges). If `durum.sigdir`: fit to bounds of the listed fields' geometry (`L.geoJSON(...).getBounds()`, padding 30, maxZoom 17); if none, `ilkGorunumeSigdir(opts.tarlalar())`; then `durum.sigdir = false`. Chip/iş türü change sets `durum.sigdir = true`.
- [ ] **Step 4: CSS.** `#yonetici-faaliyetler` becomes a flex column without its own scroll; `.yf-govde` flex:1, min-height:0; phone: only the child matching `data-gorunum` shows; `.yf-liste-kap` `overflow-y:auto`. `@media (min-width: 900px)`: `.yf-govde` row, map flex:1, list `width:360px` with left border, `.yf-gecis` hidden, both children always visible. Colours/radii from `:root` variables.
- [ ] **Step 5: app.js.** Pass `tarlalar: function () { return hal.tarlalar; }`; after `hal.faaliyet.yukle()` call `hal.faaliyet.boyutGuncelle()`.
- [ ] **Step 6: Bump** `ONBELLEK_ADI` to `tarla-is-emri-v15`.
- [ ] **Step 7: Verify** — `node --test "test/*.test.js"` passes; browser check per Task 4 harness at 375 px (switch works, map coloured, faint others) and 1200 px (side by side, no switch); switching from list to map shows tiles (no grey).

### Task 3: List ↔ map linking

**Files:**
- Modify: `web/js/yonetici-faaliyet.js` (`satirHtml`, `grupHtml`, `bagla`, new highlight + bar)
- Modify: `web/css/style.css` (pin button, `.yf-odak` bar)

**Interfaces:**
- Consumes: Task 1 `odakBul`; Task 2 map instance, `durum.gorunum`.
- Produces: `durum.odak: {tarlaIdler: string[], etiket: string} | null`; `odakla(tarlaIdler, etiket, haritayaGec: boolean)`.

- [ ] **Step 1: Highlight layer.** Module-owned `L.layerGroup` on the map; `odakla` clears it, adds `L.geoJSON` of each field's geometry with `{color: '#ffffff', weight: 5, fill: false, interactive: false}`, fits to its bounds (padding 40, maxZoom 17), redrawn after every `harita.ciz`. On phone with `haritayaGec`, switch to Harita.
- [ ] **Step 2: Bar.** While `durum.odak` is set, a `.yf-odak` bar over the top of the map: single job `"<tarla> · <iş türü> · <aralikYaz>"`, group `"<iş türü> · <n> tarla · <tarih>"`, plus a `Listeye dön` button (≥48 px, hidden at ≥900 px) that switches to Liste.
- [ ] **Step 3: Pin buttons.** In `satirHtml` and `grupHtml`, a 44×44 button `.yf-pin` with an inline SVG map pin and `aria-label="Haritada göster"`, placed beside the summary (not inside `.yf-ozet`). Tap → `odakla(..., true)`. Plain row/group-header tap keeps today's expand behaviour and also calls `odakla(..., false)` (closing a row/group clears `odak`).
- [ ] **Step 4: Map → list.** Map click callback: `odakBul(siraliListe, tarlaId)`; `null` → ignore; else set `acikGrup = grupId`, `acikIs = isId`, `odak` to that field, switch to Liste on phone, `ciz`, then `scrollIntoView({block: 'center'})` on `[data-is="<isId>"]`.
- [ ] **Step 5: Reset rules.** Chip / iş türü change clears `odak`, `acikIs`, `acikGrup`. `yukle()` (poll/after edit) keeps `odak` if its fields still have jobs in the list, else clears it; never refits.
- [ ] **Step 6: Verify** in the harness (Task 4): every Review Focus line, at 375 px and 1200 px.

### Task 4: Browser check, docs

**Files:**
- Create (scratch, not in repo): `/private/tmp/claude-501/s/600360756556/scratchpad/onizleme/` harness
- Modify: `docs/features/06-manager-app.md` §6.4

- [ ] **Step 1: Harness.** The local preview has no manager mock data, so build a scratch page that loads Leaflet (CDN), `web/js/harita.js`, `web/js/yonetici-faaliyet.js` (served from a scratch folder that symlinks `web/js` and `web/css`), stubs `Api.get` with ~6 fake fields (simple squares near 40.4 N 26.6 E) and ~8 jobs (two groups, mixed statuses, one overdue), stubs `Arayuz.sayiStr`, and calls `YoneticiFaaliyet.baglan(...).yukle()`. Fake data only; never real field data. Serve with a throwaway `python3 -m http.server` launch entry in the scratch folder, not in the repo.
- [ ] **Step 2: Check** with the Browser tools at 375×812 and 1200×800: switch, colours, faint fields, pin → map + bar, Listeye dön, map tap → row open (grouped and single), filter change refit, no console errors. Screenshot both widths for Iso.
- [ ] **Step 3: Docs.** §6.4: add map + list behaviour (phone switch defaulting to Harita, wide side-by-side at 900 px, pin button, map tap opens job, filter drives both, faint fields). Also update the "Files" line if needed.
- [ ] **Step 4: Tests** `node --test "test/*.test.js"` and `cd finans && npm test` (privacy test) pass.
- [ ] **Step 5: Hand over.** Show Iso the screenshots; ask before commit/push (push deploys). After deploy, Iso checks on his phone with the real `?y=` link.
