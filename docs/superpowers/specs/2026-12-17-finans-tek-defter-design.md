# Finance rebuild: single ledger ("tek defter")

Discussed with the owner on 2026-12-17. Status: **design, approved by the owner on 2026-12-17.** Nothing here is built.
Builds on `2026-12-06-finans-altyapi-design.md` (three-layer cost model, purchases, stock, rent), `2026-12-07-krediler-satislar-design.md` (loans, sales) and `2026-12-13-supabase-hibrit-ve-roller-design.md` (`ciftlik_id`, roles, `isletme`/`api`/`public` schemas). Where this document is silent, those stay in force.

> The repo may be public: no real amounts, names, prices or file IDs in this file. Examples are made up.

## Why

- The finance page exists (9 tabs, 16 migrations, good tests) but the owner does not use it. It answers "what did I buy and what do I owe", not the two questions a farmer asks: **"what did I earn, per crop (later per field)?"** and **"when will I run short of cash, and how much credit do I need?"**
- The real plan lives in the "2027 Mahsul Planı" spreadsheet (crop P&L per dekar, machine cost per hour, monthly cash flow, plan vs actual). Actual records and the plan never meet.
- Turkish practice pays and gets paid **in product** (rent in kg, sharecropping, seed against wheat at harvest, contract farming). The current model thinks only in TL.
- The app is meant to be sold to other farms later. Foreign FMIS tools (xFarm, Agrivi, Granular, Farmbrite, Traction Ag) do not model sharecropping, rent in kind, stopaj or Turkish supports: that is the gap to win.

## Owner decisions (2026-12-17)

1. **Approach B, single ledger.** Every money or product event is recorded once with the same tags; all reports read only from that ledger. Process mapping before any code.
2. **Crop first, field when data exists.** P&L is per crop (mahsul) from the start. Per-field P&L appears where field data exists (jobs done, inputs used, yield). Later, machine data (ISOBUS / CAN) sharpens the comparison.
3. **Season planning tool.** Once it is decided what is sown where, the plan gives the capital need for the season.
4. **Rent management stays a first-class panel** (contracts and payments together, as today), widened to all land agreement types: cash rent, rent in kind, sharecropping (e.g. all costs on the farmer, harvest 1/3 owner, 2/3 farmer), half-share, consent (muvafakatname).
5. **Stock = work orders + counts.** A completed work order deducts its recorded quantity; counts correct the error. The count difference is **not** averaged: doses differ field to field (e.g. 15 kg urea on one, 25 kg on another).
6. **Product is a second unit.** Seed bought under contract is paid at harvest in product (e.g. 1 kg seed = 2 kg wheat). Contract farming can involve several firms and part of a crop (e.g. 50 % of wheat, 20 % of sunflower).
7. **Contract farming is entered from the field detail.** When entering a field's crop, the owner ticks "sözleşmeli" and picks the firm.
8. **Supports are paid in the spring of the next season.** Each support payment records the season it belongs to; the current season's expected support is a receivable (alacak).
9. **Supports are earned on the ÇKS declared area, not the worked area.** Until the ÇKS module exists (fields module, next phase), support estimates use the planned area; the plan switches to ÇKS area when that module lands.
10. **Cover every field practice listed in the analysis** (below); the builder/Claude sets the order.
11. Labour must allow mixed models for later customers: day wage (yevmiye), monthly salary, per job, with or without SGK. The pilot farm uses no SGK.
12. Machine value is kept in a foreign currency (today €) and converted at the current rate, to keep TL swings out of machine cost. No other currency indexing exists in the spreadsheet.
13. **Harvest by estimate, corrected by the total.** An estimated yield is entered when a harvest job is completed; the crop total from sales is spread over fields by these estimates; a field's actual yield, when entered, is kept as is.
14. **One overall redesign.** Every existing finance page is reviewed and rebuilt, not left beside new screens.
15. **Finance is modular inside, following the door architecture.** Each panel is a sub-door of `finans` with its own code, styles, tables, tests and permission door.
16. **Requirements this design puts on other modules are written down** (section "Requirements on other modules") and taken into those modules' own redesigns.

## Goals

- One record per event; Durum, Kâr-zarar, Nakit and Cari never disagree.
- Crop P&L in three steps: brüt marj → net kâr → ekonomik kâr, TL total and TL/da, plan vs actual.
- Per-field P&L wherever field data exists; per-crop figures are the sum of fields plus unassigned costs.
- Season plan with capital need, tightest month, break-even yield and price, sensitivity (price × yield).
- Product depot: harvest in, deliveries out (seed debt, rent in kind, sharecrop share, contract delivery, sale), what is left and where.
- Land agreements of any mix (cash, kg, harvest share, cost share, support share), multi-year, with escalation and a payment/delivery schedule.
- Stock always current from work orders, corrected by counts.
- Loans with repayment plans; workers with wage models; machine cost per hour; supports by season; TARSİM premiums and claims; custom work income; personal withdrawals.
- Every new table ready for several farms (`ciftlik_id`) and the accountant role, as in the 2026-12-13 design.

## Non-goals (this design)

- ÇKS creation and tracking (fields module, next phase). Support plan uses planned area until then.
- ISOBUS / CAN import, yield maps.
- Bank statement matching, e-fatura import and OCR of receipts (a photo is attached; reading it is later).
- Market price feeds (TMO, commodity exchange). Prices are typed for now.
- Double-entry bookkeeping, chart of accounts, tax filing. An export for the accountant comes later.
- Multi-farm screens and sign-up. Only the data is made ready.

## Anti-goals (failure even if it "works")

- Any money, price, owner, share, contract party or firm reaching a driver (UI, API, page source, cache) or the Sheet "Tarım Operasyon".
- Two screens showing different totals for the same thing.
- A form that asks the farmer accounting words (borç/alacak hesabı, yevmiye fişi, tahakkuk).
- More data entry for the driver than today. Drivers keep finishing jobs exactly as now.
- A cost counted twice (the three cost layers stay strict), or product paid in kind also counted as cash out.
- Writing to "2027 Mahsul Planı".

## Constraints

- All hard rules in `CLAUDE.md`. Finance stays in Supabase `public`; operational data in `isletme` (not exposed) and `api`; finance may read operational rows (jobs, machines, fields) inside the database, never the reverse.
- Migrations are numbered and append-only; operational migrations 017–019 already exist on the `supabase-hiz-1` line, so finance migrations take the next free numbers at build time.
- Every new table: RLS, `ciftlik_id` (default the pilot farm), no DELETE (cancel flag), added to `YEDEK_TABLOLARI_`, a PGlite test.
- Base currency TL, amounts VAT included (owner decision 2026-12-06). Season 1 September – 31 August. "Today" in Europe/Istanbul.
- No framework, no build step, no new paid service. A daily exchange-rate fetch from the central bank (TCMB, free, public) is a new outside call: run it from Apps Script, store rates in Supabase.
- Plain Turkish UI, no accounting jargon. Money formatting via `bicim.js`.

## Approaches

- **A. Small additions.** Keep the 9 tabs, add tabs for supports, loan plans, workers, plan, P&L. Fastest, but 14+ tabs, each with its own sums, and totals can drift apart.
- **B. Single ledger (chosen).** Keep the existing record tables, add the missing ones, and put one ledger layer on top that every report reads. The UI collapses to four questions plus topic panels. A bit more work up front, cheap now because no real finance data exists yet.
- **C. Double-entry accounting.** Rejected: heavy for a farmer, not needed for an individual farmer under stopaj; the accountant gets an export instead.

## Core concepts

### Ledger event (defter hareketi)
Every record table produces ledger events; the ledger is a database view over them (not a table typed into). Each event carries:
- **ne**: category (existing `gider_kategorileri`, plus income kinds: satış, destek, tazminat, hizmet, kredi kullanımı, şahsi çekiş).
- **nereye**: mahsul (or "Genel"), optional `tarla_id`.
- **ne zaman**: date, season, and **durum**: `plan` (from the season plan), `beklenen` (an obligation with a due date), `gerceklesen` (money or product actually moved), `maliyet` (non-cash cost: depreciation, stock used, sharecrop share).
- **kimle**: muhatap (supplier, owner, bank, buyer, worker, firm, state).
- **birim**: TL or kg of a named crop; **miktar**; **tl_karsilik** (TL value, see valuation).
- **kaynak**: source table and row; **yukumluluk**: the obligation it creates or settles.

### Two units: TL and product
- Product obligations (seed against wheat, rent in kind, sharecrop share, contract delivery) are kept in kg and settled by a **delivery from the product depot**, never by cash.
- Valuation (TL value of a kg obligation): in the plan, the planned price of that crop; after sales start, the season's **average realised sale price** of that crop; before any sale, the last typed expected price. A delivery never creates a cash-out event.
- Cash flow sees product obligations only as less product to sell.

### Obligations and settlement
- Every payment or delivery settles an obligation (purchase invoice, rent instalment, loan instalment, wage due, product debt). A payment may be split over several obligations; an obligation may be paid in parts.
- An expense with no obligation (cash fuel at the pump) is recorded directly as paid.
- Same person owing and owed (dealer who also buys the crop): settled by mahsup in Cari.

### Detail levels
İşletme → mahsul → tarla → (later) machine data. A cost lands at the most precise level its data allows: field (from a work order or a field-tagged purchase line), else crop, else Genel (spread by crop area).

### Cost layers (unchanged)
Goods cost (weighted average, VAT incl.), payment-term interest (purchase → payment), opportunity cost of money (payment → crop cash-in). Defined in `09-finance.md` 9.3; nothing in this design adds a fourth layer or moves a cost between layers.

## Processes

### 1. Season plan (Plan)
- **Input:** what is sown where (from the crop plan / field detail), per crop per dekar: inputs and doses, machine operations (passes, speed, fuel), expected yield and price, expected support per dekar, payment month per cost group, contract-farming share (derived, see 8).
- **Import:** a one-off copy of the plan structure from the spreadsheet is allowed (owner permission 2026-12-17 to read the plan tabs; never write). Only structure and the owner's own assumptions, no real transactions.
- **System:** crop P&L per dekar and total, own land vs land under each agreement type, capital need (largest negative cumulative cash), tightest month, interest on the negative balance, break-even yield and price, a price × yield sensitivity table, share of each crop already priced by contract.
- **Ledger:** `plan` events. Plan and actual sit side by side in every report.

### 2. Land agreements (Kira panel)
- One **arazi anlaşması** per owner and agreement, multi-year, linked to fields and areas (reuses today's shares and m² per field). Components, any mix:
  - **Nakit bedel:** total or per dekar, instalments with dates.
  - **Ürün bedeli:** fixed kg of a crop, per dekar or total, due at harvest.
  - **Hasat payı:** % of the harvest of the linked fields goes to the owner.
  - **Gider paylaşımı:** % of chosen cost categories carried by the owner.
  - **Destek paylaşımı:** % of support that goes to the owner.
- **Duration and escalation:** start, end, yearly increase (none / fixed % / TÜFE typed each year). Next year's terms are generated as a draft for the owner to confirm.
- **System:** schedule of cash instalments and product deliveries, remaining and overdue amounts, end-of-contract warning, owner's harvest share computed from recorded yield on the linked fields.
- **P&L:** one line per field and crop, **"Arazi bedeli (TL/da)"**, whatever the agreement type (cash, kg valued, harvest share valued, cost share as a reduction). Own land shows 0; an optional "emsal kira" opportunity cost is a later setting.
- Today's `kira_sozlesmeleri` (one season, TL only) is superseded; its skeleton rows are carried into the new model (no real payments exist yet).

### 3. Purchases, payments and stock (Stok panel + Alımlar)
- Purchase as today (lines, category required, term, VAT incl.), plus: optional field per line, payment in kind (kg of a crop, settled from the depot), **currency-indexed term** (amount in USD/EUR, paid at the rate on the payment day; the difference is a finance cost line), photo of the invoice.
- **Stock in:** from purchase lines (as today).
- **Stock out:** each completed work order deducts dose × worked area per input (worked area = the field's area unless the job records a smaller one) (the job's `girdi_1..3`/`doz_1..3`, editable after the job if the real dose differed). Driver flow does not change.
- **Count (sayım):** difference = previous count + ins − recorded outs − new count. A negative or positive difference is spread over the fields that received that input since the previous count, **in proportion to their recorded quantities**; if none did, over crop area. Shown as "sayım düzeltmesi", never silently merged.
- Valuation stays weighted average; unused stock stays "stokta bekleyen para".

### 4. Field work → cost (from the operational side)
- Finance reads completed jobs (field, job type, inputs and doses, machine, hours or estimated hours from `Is_Hizlari`, driver, date) from the operational copy. Nothing flows back; no money column is added to the Sheet or `isletme`.
- Per job: stock used (3), machine cost = hours × machine rate (5), fuel = dekar × L/da from the plan's machine operations, labour = hours × worker rate (6).
- Fuel is not recorded per machine in the pilot (owner, 2026-12-17: hard to do for now). Diesel purchases set the real total; the per-job estimates only split that total over fields and crops. Per-machine fuel can come later from a vehicle identification system at the pump (taşıt tanıma) if such data becomes available.
- Jobs for other farms (custom work, see 10) are excluded from own-field cost and produce income instead.

### 5. Machines (Makine panel)
- Finance-only card per machine (linked to the operational machine id): value and its currency, rate source, remaining economic life (years), salvage %, yearly repair estimate, expected yearly hours.
- **Rate per hour** = (value × rate × (1 − salvage) ÷ life + yearly repair) ÷ yearly hours, using the latest TCMB rate. Real repair costs from purchases replace the estimate as they accrue.
- Machine purchase is an investment: cash out in the cash flow, cost only through depreciation.

### 6. Workers (Personel panel)
- Worker card: wage model (yevmiye / aylık maaş / iş başı), rate, SGK yes/no and employer cost if yes, start/end.
- Monthly salary creates a `beklenen` obligation each month automatically; day-wage days are entered (or taken from jobs); advances are recorded and netted against the next wage.
- Cost to fields: hours on jobs × hourly rate; salary not covered by job hours is spread by crop area.

### 7. Loans (Kredi panel)
- Types: **hasatta tek ödeme**, **eşit taksit**, **açık hesap / kart** (dealer purchases paid with the bank card or cooperative account: the supplier debt becomes a bank debt with its own due date).
- Schedule of instalments (principal + interest), fees, actual repayments, remaining principal.
- Loan interest is a finance line; it feeds the opportunity-cost rate history as today.

### 8. Harvest, product depot and sales (Satış ve destek panel)
- **Harvest:** fields are usually not weighed one by one (owner, 2026-12-17). When a harvest job is completed, an **estimated yield** (tahmini rekolte, kg/da or kg) is recorded for that field; a field may also get an **actual yield** when it was weighed. The crop total (kg delivered, sold or weighed at the depot) is the truth. Also date and place stored (farm, dealer, licensed warehouse with ELÜS, with storage fees as costs).
- **Spreading the crop total over fields:** fields with an actual yield keep it; the rest of the total (crop total − sum of actuals) is spread over the other fields in proportion to their estimated yield (estimate × area); fields with neither get the area share. Recomputed whenever the total or a field's yield changes; shown as "tahmini" until the crop total is final.
- Sharecrop shares and rent in kind tied to a field use that field's yield as spread above.
- **Depot:** stock per crop and place; outs are deliveries (seed debt, rent in kind, sharecrop share, contract delivery) and sales.
- **Sales contract (satış sözleşmesi):** firm, crop, area or tonnes, price type (fixed / exchange + premium / set at delivery), advance received, seed supply terms (e.g. 1 kg seed = 2 kg wheat, creating a product debt), delivery window and place, quality terms. Several contracts per crop are normal.
- **Field detail link:** when the crop of a field is entered (field detail, crop part), "sözleşmeli" is ticked and a contract is **chosen from the list** (not typed), so a firm name is never misspelt and the seed terms follow automatically. The contracted share of a crop (e.g. 50 %) is computed from the linked area. This is a manager-side bridge; the firm never reaches drivers.
- **Sale:** delivered kg and paid kg kept apart (moisture, waste, foreign matter), price, **who pays stopaj** (buyer withholds / farmer pays / none), other deductions, expected and actual collection.
- **Marketing view:** per crop: harvested, owed in kind, contracted, sold, still open; average realised price.

### 9. Supports (Satış ve destek panel)
- A support record has: kind (planlı üretim, product support, certified seed, diesel/fertiliser, etc.), **the season it belongs to** (hak ediş sezonu), basis area and rate, expected amount, actual payment date and amount.
- The current season's expected support is a **receivable** in Cari and in the cash flow at its expected date (spring of the next season).
- Basis area: planned area × rate until the ÇKS module exists; then the ÇKS declared area. The support counts in the P&L of the season it belongs to, not the season it is paid in.
- Support share in a land agreement (2) moves the owner's part to the owner.

### 10. Other events
- **TARSİM:** premium as cost; claim payment as income of the damaged crop/season.
- **Custom work (hizmet satışı):** a job can carry a customer (another farm); it earns income at an agreed price and its machine/fuel/labour cost is shown against that income. The driver sees nothing new.
- **Personal withdrawals (şahsi çekiş):** cash out in Nakit and Cari, never in the P&L.
- **Mahsup:** set-off between debts and receivables of the same person.

## Screens

```
Finans
├─ Durum (home): season result so far (plan / actual), next 3 months of cash,
│                one line per panel ("Kira: 3 taksit bekliyor", "Stok: üre azaldı")
├─ Kâr-zarar: işletme → mahsul → tarla; brüt marj, net, ekonomik; TL and TL/da; plan / actual
├─ Nakit: Sep–Aug calendar; every due item with an "Öde" button; capital need, tightest month
├─ Cari: one card per person: what I owe, what I am owed, in TL and kg
└─ Panels: Plan · Kira · Stok · Satış ve destek · Kredi · Personel · Makine
```
- **Recording money:** three entry points, one record: (1) from the panel row ("Öde" on an instalment), (2) from the Nakit calendar, (3) quick "+ Kaydet" ("Para çıktı / Para girdi / Ürün teslim ettim / Ürün sattım"), which lists the chosen person's open obligations to attach to.
- The manager's field card on the map shows that field's result when field data exists.

### Review of today's pages (one overall redesign)
This is one redesign of the whole finance area (owner, 2026-12-17), not new screens beside the old ones. Every existing page is reviewed; each is rebuilt in the slice of its topic, and the old tab is removed when its replacement is accepted.

| Today | Goes to | What changes |
|---|---|---|
| Özet | Durum (home) | Replaced: plan/actual result, 3-month cash, one line per panel; backup notice stays as a small line |
| Alımlar | Stok panel › Alımlar | Optional field per line, payment in kind, currency-indexed term, invoice photo; vade kıyası kept; entry also via "+ Kaydet" |
| Ödemeler | Nakit (calendar) + Cari | Due list with "Öde" buttons moves to Nakit; debt ageing moves to Cari; no separate tab |
| Girdiler | Stok panel › Girdiler | Catalogue and price history kept; dose defaults stay shared with work orders |
| Envanter | Stok panel › Stok | Outs from work orders, count corrections shown per field, "what is left" always current |
| Kira | Kira panel | Rebuilt on land agreements (five components, multi-year, schedule, deliveries in kg) |
| Krediler | Kredi panel | Instalment plans, open account/card type, repayments; the cost-of-money rate form moves to Plan › Ayarlar |
| Satışlar | Satış ve destek panel | Product depot, sales contracts, delivered vs paid kg, stopaj payer; expected sale dates move to Plan |
| Maliyet | Kâr-zarar | The 12-column table becomes a drill-down (işletme → mahsul → tarla) with three result levels; category and personnel views stay as details |
| Field detail (manager map, crop/rent/shares) | Same place | "Sözleşmeli" + contract picker in the crop part; field result card; rent part reads land agreements |

- The finance page also adopts the app's UI tokens and components (`11-ui-guidelines.md`); today it is listed as still outside the theme.
- Shared helpers (`bicim.js`, `ui.js`, pure calculation modules) are kept and extended, not replaced.
- Warnings (e-mail, reusing the daily maintenance e-mail): due dates, instalments, low stock, agreement ending, support not received.

## Report formulas

- **Brüt marj** = sales value + support + other income of the crop − variable costs (seed, fertiliser, chemicals, fuel, day wages, services, stock used, machine repair share).
- **Net kâr** = brüt marj − arazi bedeli − fixed costs (salaries, depreciation, insurance, general costs spread by area) − payment-term interest.
- **Ekonomik kâr** = net kâr − opportunity cost of money (existing rules, 9.3).
- **Sales value** before the crop is sold = unsold kg × expected price (marked "tahmini"); after sale = realised.
- **Break-even yield** = (total cost per da − support per da) ÷ price; **break-even price** = (total cost per da − support per da) ÷ yield.
- **Capital need** = the most negative point of the cumulative Sep–Aug cash line (plan, then plan corrected by actuals).
- **Field share of a crop cost** in order: field-tagged lines and work orders → count corrections by recorded quantities → the rest by area.

## Data model outline (not DDL)

Keep: `sezonlar`, `muhataplar` (new kinds: firma, devlet), `tarlalar`, `girdiler`, `gider_kategorileri` (plus income kinds), `alimlar`/`alim_kalemleri`/`odemeler`, `sayimlar`/`stok_hareketleri`, `finansman_oranlari`, `krediler`, `satislar`, `tarla_mahsul_gecmisi`, `tarla_hissedarlari`.
New (names are the builder's call): land agreements + their fields + components + schedule; obligations and settlements (cash and kg); harvest records; product depot movements; sales contracts + contract–field links; supports; workers + wage events + advances; machine finance cards; exchange rates; loan instalments; season plan (crop × cost line, machine operations, yield, price, support, payment month); custom-work prices.
- The ledger is a view (`security_invoker`) over these tables; reports are SQL functions over the view, tested like `006_raporlar`.
- Every new table: `ciftlik_id`, RLS on the finance door, no DELETE, backup list, PGlite test.

## Finance sub-doors (modular inside)

The `finans` door keeps its place in the door map and its privacy ring (ring 3: `web/finans.html`, `web/js/finans/`, the only code that talks to finance tables, reached from manager code only through `YONETICI_KOPRULERI`). Inside it, each panel is a sub-door, built with the same rules as a door (`docs/features/README.md` "Doors").

| Sub-door | Owns | Panel / screen |
|---|---|---|
| `ortak` | Supabase client, login, `ayar.js`, `bicim.js`, `ui.js`, season picker, shell and navigation | (shell) |
| `defter` | Ledger view, obligations and settlements, "+ Kaydet", exchange rates, opportunity-cost rates | Quick record |
| `rapor` | Report functions over the ledger only | Durum, Kâr-zarar, Nakit, Cari |
| `plan` | Season plan, machine operations, sensitivity, plan import | Plan |
| `kira` | Land agreements, components, schedules, deliveries in kg | Kira |
| `stok` | Catalogue, purchases, counts, stock movements, work-order deductions | Stok |
| `urun` | Harvest records, product depot, sales contracts, sales, supports | Satış ve destek |
| `kredi` | Loans, instalments, repayments | Kredi |
| `personel` | Workers, wage events, advances | Personel |
| `makine` | Machine finance cards, rate per hour | Makine |

Rules:
- **Files:** frontend `web/js/finans/<sub-door>/`, styles `web/css/finans-<sub-door>.css`, tests `finans/test/<sub-door>/`, migrations named `NNN_<sub-door>_<topic>.sql` (one global sequence). Each panel is lazy-loaded with a literal path, as `ekran-*.js` are today. Size limits as for doors (target 300, hard 400 lines).
- **Each table belongs to exactly one sub-door**, and each sub-door is one permission door `finans.<sub-door>` (behind `hassas.para`; `kira` also behind `hassas.sahiplik`), so a future role can get, for example, stock only.
- **Crossroads is the ledger.** A sub-door never reads another sub-door's tables. It publishes its events through its own view (`<sub-door>_hareketleri`); the ledger view is the union of these views; `rapor` reads only the ledger. Adding or switching off a sub-door is adding or removing one view from the union.
- Where a sub-door needs another's data beyond the ledger (stock price for a work-order deduction, machine rate for a job), it calls that sub-door's documented SQL function, never its tables.
- **Data access in the browser:** each sub-door has its own data module over the shared client from `ortak`; the mock (`?mock=1`) is split the same way. The rule "DB access only through data modules" stays.
- **Backend:** the only Apps Script parts stay in `apps-script/finans/` (backup, plus the daily exchange-rate fetch); business rules live in SQL functions and are tested with PGlite.
- `09-finance.md` gets one section per sub-door (Door, Files, rules); the root index row stays one row.

## Requirements on other modules

Written down here so each module's own redesign takes them in (owner, 2026-12-17). None of these is built by this design; each needs the owner's go in its module.

| Module (doc) | Requirement | Needed for |
|---|---|---|
| İşler (04) | Harvest job: estimated yield at completion; optional actual yield later | Per-field harvest spread (8) |
| İşler (04) | Manager can correct a completed job's real dose per input | Stock deduction accuracy (3) |
| İşler (04) | A job can carry a customer (custom work for another farm) | Custom work income (10) |
| İşler (04) | Worked area per job when smaller than the field | Stock and cost per field (3, 4) |
| Tarlalar (03) | Crop entry: "sözleşmeli" tick + sales-contract picker (manager bridge) | Contract farming (8) |
| Tarlalar (03) | ÇKS creation and tracking (next phase) | Support basis area (9) |
| Tarlalar (03) | Field detail rent part reads land agreements; field result card | Kira (2), per-field P&L |
| Makineler (12) | Stable machine id shared with finance cards; hour readings available to finance | Machine cost (5) |
| Makineler (12) | Later: per-machine fuel from vehicle identification at the pump | Fuel per field (4) |
| Veri (02) | Season-plan import may read the plan's cost, machine and cash-flow tabs (manager only; owner allowed reading 2026-12-17); rule 2.1 updated when built | Season plan (1) |
| Roles (2026-12-13 design) | Permission doors `finans.<sub-door>`; accountant gets all of them | Sub-doors |
| Kullanıcılar (05) | Worker card in finance linked to the person record (no wage in the operational side) | Personel (6) |

## Privacy

- All new tables sit behind the finance door (`hassas.para`; parties of agreements also `hassas.sahiplik`). Drivers and the Sheet never see them. The new field-detail contract link lives in the manager bridge (`tarla-detay-urun.js`), already outside the driver bundle; `gizlilik.test.mjs` keeps scanning.
- The job-to-cost link reads operational rows inside the database; no finance value is written to `isletme`, `api` or the Sheet.
- Worker wages are finance data; a driver sees neither their own nor others' wages (rule 1 unchanged).

## Delivery slices (detail in the implementation plan)

1. **Ledger + Durum/Nakit/Cari over today's tables** (purchases, payments, rent, loans, sales), obligations and settlements, `ciftlik_id` on new tables, the new navigation (Durum home, panels) in the app's UI tokens. Retires Özet and Ödemeler. Proves "one record, all reports agree".
2. **Land agreements** (all five components, multi-year, schedule) replacing the season-bound rent tables. Rebuilds Kira and the rent part of the field detail.
3. **Product depot**: harvest, deliveries, kg obligations, sales contracts with the field-detail link, stopaj payer, delivered vs paid kg. Rebuilds Satışlar.
4. **Stock from work orders + count corrections**; job → field cost (stock, machine, fuel, labour); machine finance cards and exchange rates. Rebuilds Alımlar, Girdiler, Envanter under the Stok panel.
5. **Season plan** with capital need, break-even, sensitivity; plan vs actual in every report. Rebuilds Maliyet as Kâr-zarar.
6. **Supports, workers, loan schedules, TARSİM, custom work, personal withdrawals, currency-indexed terms, invoice photo, warnings.** Rebuilds Krediler.
7. Later: ÇKS-based support plan, bank statement matching, e-fatura/OCR, market prices, accountant export, multi-year comparison screen, ISOBUS/CAN.

## Calls I made (owner can correct)

- Sales contract is picked from a list in the field detail rather than typing the firm name.
- All land costs appear as one "Arazi bedeli" line, sharecrop share valued at the crop's average realised price.
- Count differences are spread by recorded quantities, then by area.
- Product obligations are valued at the average realised price once sales start; planned price before.
- Currency-indexed purchase: the rate difference is a finance cost, not goods cost.
- Supports count in the season they belong to; the current season's support is a receivable.
- Each existing page is rebuilt in the slice of its topic; the old tab stays until its replacement is accepted, so the page always works.

## Left to the builder

- Table and column names, view and function split, migration order and numbers.
- How the operational job rows are read by finance functions (view with `security_invoker` vs `security definer` function), within the 2026-12-13 schema rules.
- Exchange-rate fetch details (TCMB daily XML from Apps Script) and fallback when a day is missing.
- Mock data (`veri-mock.js`) for every new screen.

## Open points (owner, before the slice that needs them)

- Escalation index for multi-year agreements: TÜFE typed by hand each year, or another index.
- Which support kinds and rates to put in the first plan (from the spreadsheet's support assumptions).
- Custom work on land outside the farm's field list: whether such a job needs a field on the map or only a customer and an area.
- Settled 2026-12-17: harvest is a crop total spread over fields by the estimated yields recorded at harvest-job completion (actual yields kept where they exist); fuel is not recorded per machine (later perhaps from vehicle identification at the pump). Both are expected to be revisited as other farms and companies use the product.
