# İşler detailed filter (design)

Status: approved by owner and implemented, 2026-12-21. Small change, client-side only.

Decision during implementation: product categories come from `is_secenekleri` for the manager only; drivers get a flat product list (no backend change).

## Intent and why
As field work grows and diversifies, the owner can no longer tell jobs apart in the İşler tab with the single iş türü dropdown. He needs to narrow by iş türü, by the products used (İlaçlama and yaprak gübresi are often applied together), by sub-type for soil work (pulluk, diskaro, dragon), and, on completed jobs, by the driver who did it. Drivers get the same look for open jobs.

## Goals
- Manager İşler: pickers for iş türü, ürün, alt tür and tamamlayan şoför, all multi-select.
- Driver İşler: same pickers for iş türü, ürün, alt tür (no şoför; drivers only see open jobs).
- Filters drive list, map and summary line together, as today.

## Non-goals / anti-goals
- No backend change, no new API fields, no new Sheet columns (each job already carries `girdiler`, `alt_tur`, `tamamlayan`).
- No prices, costs or tenure anywhere (hard rule 1); drivers only see product names they already see on field cards.
- No saved/named filters, no cross-session persistence.
- Not a failure if sub-type free text stays messy in the Sheet: matching is normalised, not enforced.

## Approaches considered
- A: product chips in one row. Rejected: with ~10+ products the row wraps and fills the screen.
- B: "Ürün" picker button opening a searchable, category-grouped list with counts; selected values stay as removable chips. **Chosen by owner.**
- C: top-4 quick chips plus the picker. Deferred; can be added later on top of B.

## Behaviour (decided)
- One "Filtreler" row of picker buttons: İş türü ▾, Ürün ▾, Alt tür ▾, Tamamlayan ▾. Each opens a panel with search, checkboxes and per-option counts. Chosen values show as removable chips under the row.
- Within one picker: any-of (OR). Across pickers: all must match (AND).
- Ürün: when two or more products are chosen a toggle "Biri olsun / İkisi de olsun" appears. Default "Biri olsun" (assistant's call, owner may flip). "İkisi de" finds jobs where products were applied together (for example herbicide plus leaf fertiliser).
- Ürün panel groups by Girdiler `kategori` (Herbisit, Fungisit, Yaprak gübresi…). Products of the chosen iş türleri only; all products when no tür is chosen.
- Ürün picker shows only when some listed job has `girdiler`; Alt tür picker only when some listed job has `alt_tur`. Alt tür values are grouped case- and whitespace-insensitively.
- Tamamlayan picker shows only when the status chip is Tamamlanan or Hepsi. Matches the job's `tamamlayan`; a job completed by several drivers matches any of them.
- Counts in each panel reflect the other active filters (faceted), so a choice never leads to an empty result by surprise.
- Filters stay while the app is open and reset on reload (assistant's call).
- "Excel'e indir" follows all active filters (assistant's call; today it follows iş türü only).

## Constraints
- Vanilla JS, no build step. Pure filter helpers extended in `isler/yonetici-faaliyet.js` `filtrele` and covered in `test/yonetici-faaliyet.test.js`; driver side reuses the same helper.
- Docs updated in the same commit: `06-manager-app.md` §6.4, `05-driver-app.md` §5.3. Bump `ONBELLEK_ADI` in `web/sw.js`.
- UI text Turkish; UI follows `11-ui-guidelines.md`.

## Left to the builder
- Exact `tamamlayan` format for multi-driver jobs (check `EylemDurum.gs` / Sheet column).
- Picker panel as inline dropdown (phone) vs side panel (≥900 px wide layout).
- Where the driver app's existing sub-type chip row is replaced by the new picker.
