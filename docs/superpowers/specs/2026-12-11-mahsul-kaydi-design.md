# Design: one crop record with sowing dates

## Intent
The owner updates what is planted and what will be planted on each field, and the map, default doses and finance all follow. Today the crop lives in three places that do not update each other: the Sheet's `Tarlalar.mahsul` (map, doses), Supabase `tarla_mahsul_gecmisi` (per-year record) and Supabase `tarlalar.mahsul` (finance, written once and never updated).

## Goals
- `tarla_mahsul_gecmisi` is the only record. The other two are copies derived from it.
- Each entry has a sowing date (`ekim_tarihi`). The map changes on that date.
- A file import changes the crops to what the file says.

## Non-goals
- Splitting finance costs between consecutive crops of one season (finance keeps using one current crop per field).
- Harvest dates, yields, rotation advice.
- Writing to "2027 Mahsul Planı" (never).

## Approaches
1. **Database holds the record (chosen by the owner).** Finance reads it directly; a nightly job copies the current crop to the Sheet. Costs a migration and a trigger.
2. Sheet holds the record. No nightly job, but field detail and finance would need a second copy.

## Rules
- Current crop of a field = the entry with the latest `ekim_tarihi` that is today or earlier (Europe/Istanbul). Ties: higher `yil`, then higher `sira`.
- An entry without a date is a plan and changes nothing.
- A field with no dated entry keeps whatever its copies already say.
- Field detail: for the current season the date is required and pre-filled with today; for later seasons it is optional.
- Deleting the current entry falls back to the previous dated one; with none left the crop becomes empty.

## Changes
- **Database (`014_ekim_tarihi.sql`):** nullable `ekim_tarihi date`; function `guncel_mahsul_yenile()` that sets `tarlalar.mahsul` from the rules (only for fields that have a dated entry); trigger on insert/update/delete calls it for that field.
- **Backfill (same migration):** every field with a crop and no current-season entry gets `(season, 1, crop, season start)`; an existing undated current-season entry gets the date it was created.
- **Server:** action `mahsul_yenile` (manager only, through `yaziEylemi_`): calls the function, reads `tarla_id, mahsul` with the existing service key, writes the Sheet column for fields that have a dated entry. A daily time trigger (installed from the "Operasyon" menu) runs the same code just after midnight.
- **App:** date field in the field detail and in Select mode "Ürün planla"; Select mode may now set the current season's 1st crop; every crop save or delete calls `mahsul_yenile`; a failure shows a toast. A field drawn in the app with a crop also creates its record.
- **Import (`tarlalariIceAktar`):** for each field the file gives a crop, the season's entries are replaced by one entry `(season, 1, crop, season start)`. A confirmation first lists the fields whose crop would change. Later seasons are untouched. Season constant lives in `TarlaKaynak.gs`.
- **Replaces** the unshipped `mahsul_elle` fix; no new Sheet column.

## Constraints
- Drivers get only the crop name, as today (whitelist unchanged). No finance data reaches the driver API.
- The server needs the Supabase address and service key in Script Properties (already used by the weekly backup; verify before building).
- Order of release: database, server, app. Not while a driver is in the field.

## Errors
- Database unreachable: the record is saved only if the app reached it; the Sheet copy is retried by the nightly job. The import stops without changing anything.

## Acceptance
- Change a field's current crop in the app: map, default dose and finance show it.
- Enter a future date: nothing changes until that day, then the map changes without anyone opening the app.
- Import a file with a different crop: after confirming, map and field detail show the file's crop.

## Left to the builder
Function and file names, Turkish copy, test layout.
