# Tarlalarım screen (design)

Status: approved 2026-12-19, then changed by Iso the same day (table-style filters, "Bekleyen işler" moved into the first version); change waiting for approval. Plan: `docs/superpowers/plans/2026-12-19-tarlalarim-ekrani.md`.

## Why
The manager wants to manage fields like folders: list them, filter (mainly by crop and season), select all or some, and act on the selection. Examples: "all wheat fields → open a fertiliser job", "fields that had sunflower last season → set this season's crop".

## Approaches
- **A. Own screen in the side menu (chosen):** room for cards, list and filters; reuses the bulk forms of map Select mode.
- B. List panel beside the home map: less new code, but cramped on a phone.

## First version
- Menu row "Tarlalarım" between Ana ekran and İşler, route `#tarlalar`, manager only, lazy-loaded (door `tarlalar`). Drivers never download it.
- Table view (default): columns Tarla, Mahsul, Dekar, Köy, Son iş, sortable by name and size. Card view as the other option (two columns on a phone).
- Card: field shape drawn from its geometry, filled with the crop colour (no map tiles), name, crop, da, last job or "Açık iş var".
- Search by name.
- Table-style filters, one labelled dropdown each: "Sezon" (single, default current), "Mahsul" (tick several; 1st crop; includes "Boş"), "Köy" (tick several), "Bekleyen işler" (one job type or none). They combine.
- "Yönetim" filter (tick several): Kendi yeri, İcar (kira), Müşterek, Boş. Today's value only (not per season), manager only, from Supabase `tarlalar.yonetim_turu`; needs the database login, otherwise the filter shows the login message.
- "Bekleyen işler": fields with no completed job of the chosen type in the selected season. An open job still counts as pending (the row says "Açık iş var"). It only knows jobs recorded in the app.
- When a past season is selected, the card also shows the following season's crop.
- "Tümünü seç" selects only what the filters show. The selection survives filter changes; hidden selected fields are counted in a warning.
- Bottom bar: count and total da, "Haritada gör", "Ürün planla", "İş oluştur".

## Rules
- "Ürün planla" and "İş oluştur" are the same forms as Select mode (`isler/yonetici-secim.js`); share them, do not copy them.
- "Ürün planla" opened from a past season defaults to the season after it (today the form defaults to next season).
- Overwriting an existing plan asks first (as today). The current season needs a sowing date (as today).
- Before opening jobs, warn if a selected field already has an open job of the same type.
- Seasons other than the current one come from Supabase and need the database login; without it, show the same login message as Select mode.
- Season labels read "2026–27" (harvest year 2027).
- UI wording is "iş", never "aktivite".

## Later
- "Üretim tipi" filter (contract farming, by firm): comes with the finance sales contracts (Iso, 2026-12-19; `2026-12-17-finans-tek-defter-design.md`: tick "sözleşmeli" on the crop, pick a contract). No separate firm field in the meantime.
- Folder view grouped by crop or village.
- Excel download, saved filters.

## Data
- 2025 and 2026 crops were loaded into `tarla_mahsul_gecmisi` on 2026-12-19 (undated, so current crop is unaffected). 2027 was already there.
- No new tables, columns or server actions expected.

## Left to the builder
Component layout within `docs/features/11-ui-guidelines.md`, file split, tests for the filter and selection helpers.
