# web/js/finans/ — finance UI rules

Manager-only finance pages (`web/finans.html`). Full context: `docs/features/09-finance.md`.

- ES modules, no build. `uygulama.js` calls `ortak/kabuk.js` (shell + navigation), which lazy-loads screens.
- Sub-door folders: `ortak/` (shared: `bicim.js`, `ui.js`, `oturum.js`, `durum.js`, `veri-ortak.js`), `defter/`, `rapor/`. New code goes into a sub-door folder; folder files are checked by `test/boyut.test.js` (target 300, hard 400 lines).
- One data module per sub-door (`veri-ortak.js`, ...), each with its own mock (`veri-ortak-mock.js`). All database access goes through these modules. On `localhost` with `?mock=1` they swap in the mock; keep the mock in step (`finans/test/ui-uyum.test.mjs` compares method lists).
- Root `ekran-*.js` and `veri.js` are legacy: they stay until their slice moves them into a sub-door. Lists shared by all doors (sezon, muhatap, kategori, mahsul, son yedek) come from `veriOrtak`, not `veri`.
- Pure calculation lives in small modules (`kira-hesap.js`, `kredi-hesap.js`, `satis-hesap.js`, `paranin-maliyeti.js`, `alim-taslagi.js`, `ortak/bicim.js`) and is tested in `finans/test/`. Put new math there, not in screens.
- Cost model has three layers (goods, term interest, opportunity cost); never count a cost in two layers.
- `ayar.js` holds only the Supabase URL and anon key (not secret; RLS protects data). Its path is a contract: `web/js/tarlalar/tarla-veri.js` loads it. Never put the `service_role` key anywhere in the repo.
- Never import or reference these files from `index.html`, `sw.js` or driver scripts. Not part of the SW precache.
- UI text Turkish; money formatting via `ortak/bicim.js`.
- Test: `cd finans && npm test`.
