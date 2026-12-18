# finans/ — database & tests

Supabase schema and tests for the manager-only finance module. Full context: `docs/features/09-finance.md`; setup `README.md`.

- Migrations in `supabase/migrations/NNN_name.sql` are numbered and append-only. Never edit a migration that has been applied; add a new one.
- Every new table: enable RLS and allow only `yonetici_mi()` (pattern in `007_rls.sql`). Grant DELETE only when truly needed.
- Every new table must also be added to `YEDEK_TABLOLARI_` in `apps-script/finans/YedekFinans.gs`.
- `tc_no` never leaves the database (not in Sheet, driver side, repo or backup).
- The project is shared with the operational read copy (`isletme`, `api`, 13) and drivers sign in too: `authenticated` is not "manager". Every `public` policy, view and function stays `yonetici_mi()`-only (`test/paylasilan-proje.test.mjs`). Pick the next free migration number after `git pull`; never touch `isletme`/`api` from finance work.
- `seed/` is gitignored except its `.gitignore`: never commit real data.
- Tests: `npm test` (node --test + PGlite). `test/yardimci.mjs` applies `auth_stub.sql` and all migrations in order; add a `NNN_*.test.mjs` with each migration.
- `test/gizlilik.test.mjs` is the privacy guard for the whole repo; extend it, never weaken it.
- Applying migrations to the live project is the owner's decision: explain and confirm first.
