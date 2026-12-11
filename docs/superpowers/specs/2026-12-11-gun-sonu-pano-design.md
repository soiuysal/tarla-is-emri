# End-of-day report as a dashboard e-mail (design)

Mock-up approved by the owner on 2026-12-11.

- **Why:** the owner wants one rich daily overview: work done, map, weather, drivers, remaining work, completion %.
- **Non-goals:** prices or costs, interactive map, changing when the mail is sent (see the earlier design).
- **Approaches:** (a) HTML mail with a static map from the built-in Apps Script `Maps` service (picked: readable in the inbox, no new service); (b) PDF attachment (must be opened); (c) link to a web dashboard (needs a manager token in the mail).
- **Sections:** headline, four numbers, two % bars (today's work by da; all jobs by count), map, today + tomorrow weather, drivers, completed jobs with weather, girdi used, remaining work.
- **Failure:** a map or weather error drops only that section.
- **Test send:** menu item sends a sample from the last 30 days without moving the report marker.
