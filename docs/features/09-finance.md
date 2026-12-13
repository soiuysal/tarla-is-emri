# 9. Finance (manager only, v2)

**Purpose:** The owner's purchase/payment ledger, input price history, inventory, rent, loans, sales and crop cost. Completely separate from the driver app.

**Door:** `finans`

**Files:** `web/finans.html` (`noindex`), `web/js/finans/*` (ES modules; `uygulama.js` lazy-loads `ekran-*.js`; DB access only in `veri.js`), `web/css/finans.css`, `finans/supabase/migrations/001…013`, `finans/supabase/onarim/turkce_onar.sql`, `finans/test/*`, `apps-script/finans/YedekFinans.gs` (+ `test/yedek.test.js`). Setup: `finans/README.md`.

## 9.1 Isolation & privacy test
- Finance data lives **only** in Supabase and never reaches the driver API, `index.html` or driver JS.
- `finans/test/gizlilik.test.mjs` enforces:
  1. "finans"/"supabase" do not appear in `web/sw.js`, any `web/*.html` except `finans.html`, or any `web/js/*.js`, except the manager bridges `tarla-veri.js`, `tarla-detay.js`, `tarla-detay-urun.js`, `yonetici-secim.js`, `yonetici-menu.js` (`YONETICI_KOPRULERI`), which must not be referenced by `index.html` or `sw.js`. New files are scanned automatically.
  2. No `service_role` JWT in tracked or untracked files (`docs/` excluded).
  3. `finans/seed` tracks only its `.gitignore`.
  4. In `.gs` files `SUPABASE_SERVICE_KEY` appears only inside `getProperty(...)`.
- `tarlalar.mahsul` is derived from `tarla_mahsul_gecmisi` by a trigger (migration 015, see 3.5); do not write it directly.

## 9.2 Schema & RLS
- Supabase Postgres (Frankfurt, free plan). Migrations are numbered and append-only.
- RLS (`007_rls.sql`): every table allows only `yonetici_mi()` (users in `yoneticiler`). No DELETE grant except on `kullanim_dagitimlari`. Sign-up is closed; login is passwordless e-mail link.
- The anon key in `web/js/finans/ayar.js` is not secret (protection is RLS). The `service_role` key lives only in Apps Script Script Properties (backup). Never in the repo, chat or `ayar.js`.

## 9.3 Cost model (three layers, no double counting)
1. Goods cost: weighted average, VAT included.
2. Payment-term interest: purchase date → due date, fixed, on the purchase total.
3. Opportunity cost of money: payment day → crop sale, at the rate valid on the payment day (`paranin-maliyeti.js`).
- Unused stock is not charged to the crop; it is shown as "stokta bekleyen para".

## 9.4 Tabs
Özet, Alımlar (term chosen in months 1/2/3/6/12 or a date), Ödemeler, Girdiler, Envanter, Kira, Krediler (loans + cost-of-money rate), Satışlar (revenue, withholding, collection, expected sale dates), Maliyet. Later: Planlama (plan vs actual like the Excel cash flow); linking actual collection dates to opportunity cost.

## 9.5 Backup (`finans/YedekFinans.gs`)
- Daily; reads everything before writing anything; aborts if the total row count drops below 50% of the previous backup; strips `tc_no`; keeps 4 copies.
- Table list `YEDEK_TABLOLARI_` must be updated when a table is added.

## 9.6 Tests & mock
- `cd finans && npm test`: PGlite applies `auth_stub.sql` + all migrations in order (`yardimci.mjs`), plus purchase-draft, formatting, rent/loan/sales calculations, UI consistency and the privacy scan.
- The page opens with fake data only on `localhost` + `?mock=1` (`veri-mock.js`).

## 9.7 Known security gap (accepted 2026-12-06)
- Root-scoped `web/sw.js` also caches Supabase GET responses of `finans.html` unencrypted in Cache Storage on the manager's device; they can be served offline without a session.
- Accepted as low risk for now (no real data yet). Fix options: skip cross-origin and `/finans` in `sw.js` (preferred), give finance its own SW under `web/finans/`, or a separate repo. Close it when the restricted employee screen / security setup is built.

## Design history
`docs/superpowers/specs/2026-12-06-finans-altyapi-design.md`, `2026-12-07-krediler-satislar-design.md`; plan `docs/superpowers/plans/2026-12-06-finans-altyapi.md`.
- Opened from the manager side menu (row "Finans", 06 6.0); every state of the page shows "← Fieldmate" back to `index.html`.

