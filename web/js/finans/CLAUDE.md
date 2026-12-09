# web/js/finans/ — finance UI rules

Manager-only finance pages (`web/finans.html`). Full context: `docs/features/09-finance.md`.

- ES modules, no build. `uygulama.js` lazy-loads `ekran-*.js`.
- All database access goes through `veri.js`. On `localhost` with `?mock=1` it swaps in `veri-mock.js`; keep the mock in step with `veri.js`.
- Pure calculation lives in small modules (`kira-hesap.js`, `kredi-hesap.js`, `satis-hesap.js`, `paranin-maliyeti.js`, `alim-taslagi.js`, `bicim.js`) and is tested in `finans/test/`. Put new math there, not in `ekran-*.js`.
- Cost model has three layers (goods, term interest, opportunity cost); never count a cost in two layers.
- `ayar.js` holds only the Supabase URL and anon key (not secret; RLS protects data). Never put the `service_role` key anywhere in the repo.
- Never import or reference these files from `index.html`, `sw.js` or driver scripts. Not part of the SW precache.
- UI text Turkish; money formatting via `bicim.js`.
- Test: `cd finans && npm test`.
