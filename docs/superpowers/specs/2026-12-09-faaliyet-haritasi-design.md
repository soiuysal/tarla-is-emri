# Faaliyetler tab: map + list (design)

Date: 2026-12-09 · Size: small change · Status: awaiting owner approval

## Intent
- Iso (manager) opens the Faaliyetler tab mostly on the phone and today sees jobs only as a list. He wants the same Harita | Liste switch the driver screen has, and to tap a job in the list and see where it is on the map.
- On a wide screen the list may sit as a thin column next to the map.

## Goals
- Faaliyetler gets a map that shows exactly what the current list filter shows (status group chip + iş türü).
- Phone (<900 px): a Harita | Liste switch under the filter bar. Wide (≥900 px): map left, list as a ~360 px column right, no switch.
- List → map: tapping a job row (or a group header) highlights its field(s) and zooms to them; on the phone this switches to Harita and shows a slim bar "Tarla · iş türü · tarih" with "Listeye dön".
- Map → list: tapping a coloured field opens that field's job in the list (switching to Liste on the phone) and scrolls to it. If the field has several jobs in the filter, the first by date opens; group members open inside their group.

## Non-goals
- No new filters, no editing from the map (edit/cancel stay in the list row).
- No change to the existing Harita tab, its date chips or the driver screens.
- No overdue styling on the map (list keeps "gecikti").

## Anti-goals
- Drivers must not download any of this (manager-only script, hard rule 1/7).
- A map that shows fields not in the list, or a list and map that disagree.

## Constraints
- Vanilla JS, no new libraries. Leaflet map instance via existing `_haritaOlustur()` in `harita.js`; reuse its `ciz(tarlalar, islerTarlaGore, tikla, secili)` (status colours, `secili` highlight).
- All new code in `web/js/yonetici-faaliyet.js` (loaded on demand) + style.css; `app.js` only passes the field list (`tarlalar`) into `baglan` opts.
- UI principles in `web/CLAUDE.md`: 48 px touch targets, status shown with words in the list, Turkish text.
- Update `docs/features/06-manager-app.md` §6.4 in the same commit; bump `ONBELLEK_ADI` if a precached file changes.

## Approaches
- **A (picked):** phone switch Harita | Liste, wide screen side by side, list↔map linked. Gives the side-by-side view where there is room and the familiar driver layout on the phone.
- B: switch only, on every screen. Simplest, but no side-by-side on a laptop.
- C: phone map on top with a draggable bottom-sheet list. Most work; both halves cramped on a phone, hard with gloves.

## Calls made by Claude (owner may correct)
- Phone opens Faaliyetler on **Harita** (like the driver Faaliyet panel); the last choice is kept while the page is open.
- Fields with no job in the filter are drawn faint (outline only, no crop colour or badges), so the planned fields stand out.
- First open of the map fits all fields in the filter; changing the filter refits.
- Breakpoint 900 px.

## Left to the builder
- Exact highlight style, bar layout, scroll behaviour; whether to extract a small pure helper (e.g. which field ids a filter covers) with a unit test in `test/`.
