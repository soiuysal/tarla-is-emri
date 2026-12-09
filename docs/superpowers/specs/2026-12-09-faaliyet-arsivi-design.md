# Faaliyet arşivi (activity archive) — design

Date: 2026-12-09. Status: waiting for the owner's approval.

## Why
Iso mostly assigns jobs in groups and wants to look back later: which groups were done, which driver did what, when. Analysis screens come later; the job now is to collect clean data. Drivers rarely tap "Başladım" and only sometimes tap "Tamamlandı" at the right moment, so the manager must be able to fill the gaps.

## Goals
- See finished (and cancelled) work season by season, with a per-driver breakdown.
- Download one flat row per job for Sheets/Excel.
- Let the manager mark a job started or completed on behalf of a driver.
- Keep it possible to tell a driver's own tap from a manager entry.

## Non-goals
- Charts, KPIs, analysis screens, cost per job.
- Location at completion, location history.
- Changes to driver screens.

## Constraints
- Manager only. Drivers receive no new field.
- No money, rent, owner or tenure data in the archive or the export.
- Sheet columns are not changed: `Is_Emirleri` and `Kayitlar` already hold the permanent record.

## Approaches
1. **Season selector inside the Faaliyetler tab + CSV download (chosen).** Smallest change, reuses grouped rows and filters.
2. Separate "Arşiv" screen. More room for summaries, but a second job list to keep in step.
3. An archive tab written into the Sheet. Easy to open in Sheets, but a copy of the data that can drift.

## Design

### Season view
- Season = harvest year, 1 September to 31 August (same rule as `sezonYili` in `tarla-detay.js`). Label example: "2026–27".
- A job belongs to the season of its completion time, otherwise of its planned date.
- The selector affects **Tamamlanan** and **İptal** only. Planned and ongoing jobs are always all shown, so open work is never hidden. Default: current season.
- A finished group row adds a per-driver line, e.g. "Hakkı 5 tarla · 62 da, Hüsnü 2 tarla · 20 da".
- An opened job shows start and completion with date and time, who, and "yönetici girdi" when the manager entered it.

### Export ("Excel'e indir")
- Built in the browser from the loaded list; follows the selected season and job-type filter; includes all statuses.
- CSV, UTF-8 with BOM, `;` separator, decimal comma. Cells starting with `= + - @` are escaped.
- Columns: iş no, grup no, durum, tarla no, tarla, iş türü, alt tür, alan (da), planlanan başlangıç, planlanan bitiş, girdi/doz/birim/toplam ×3, başlayanlar, başlama zamanı, tamamlayan, tamamlanma zamanı, kaynak (şoför / yönetici), plan notu, şoför notu.
- Crop is not exported: the Sheet only knows the current crop. Join with the crop history when analysis is built.

### Manager marking
- Actions "Başladı işaretle" and "Tamamlandı işaretle" on a job and on the checked jobs of a group.
- Form: driver (active drivers, by name), date (required, today or earlier), time (optional; noon when empty).
- Başladı only from Yapılacak. Tamamlandı from Yapılacak, Başlandı or Yarım kaldı. Other jobs in a selection are skipped and counted.
- Written to the same columns as a driver action. `Kayitlar` records that the manager did it and for which driver. No e-mail.
- "Geri al" works for these entries as for driver actions.
- A late queued driver "başla" or "yarım" must not downgrade a completed job.

## Left to the builder
Action and field names, layout details (follow `web/CLAUDE.md` UI principles), tests.

## Acceptance check
Mark a group completed for a driver with a past date; it appears under Tamamlanan in the right season with the driver breakdown and "yönetici girdi"; the downloaded file opens in Excel/Sheets with correct Turkish characters and one row per job; a driver link shows nothing new.
