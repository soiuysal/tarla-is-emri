# finans/ — database & tests

Supabase schema and tests for the manager-only finance module. Full context: `docs/features/09-finance.md`; setup `README.md`.

- Migrations in `supabase/migrations/NNN_name.sql` are numbered and append-only. Never edit a migration that has been applied; add a new one.
- Every new table: `ciftlik_id uuid not null default finans_ciftlik()`, RLS policy `yonetici_mi() and finans_kapisi(ciftlik_id, '<door>')`, no DELETE grant (9.8). Check with `tabloKurallariniDogrula`.
- Every new table must also be added to `YEDEK_TABLOLARI_` in `apps-script/finans/YedekFinans.gs` (test `ortak/yedek-kapsami`).
- `tc_no` never leaves the database (not in Sheet, driver side, repo or backup).
- The project is shared with the operational read copy (`isletme`, `api`, 13) and drivers sign in too: `authenticated` is not "manager". Every `public` policy, view and function stays `yonetici_mi()`-only (`test/paylasilan-proje.test.mjs`). Pick the next free migration number after `git pull`; never touch `isletme`/`api` from finance work.
- `isletme` / `api` (operational record, 15): sessions never write a table; every function pins `search_path` and is revoked from `public, anon, authenticated` before a grant; policies use `isletme.izinli_ciftlikler`, never a check per row.
- `seed/` is gitignored except its `.gitignore`: never commit real data.
- Tests: `npm test` (node --test + PGlite). `test/yardimci.mjs` applies `auth_stub.sql` and all migrations in order; add a test per migration in `test/<sub-door>/` (old ones stay in `test/`). `yeniVeritabani({ sonGoc })` stops at a migration number.
- `test/gizlilik.test.mjs` is the privacy guard for the whole repo; extend it, never weaken it.
- Applying migrations to the live project is the owner's decision: explain and confirm first.
