# Finance v2: process map and optimisation, section by section

Asked by the owner on 2026-12-18: "for every section, how would a producer who does everything there read it, what would they need; analyse Turkish practice and propose changes". Status: **analysis and proposals, waiting for the owner's review.** Nothing here is built.
Builds on `2026-12-17-finans-tek-defter-design.md` (ledger, land agreements, product depot: unchanged) and `2026-12-18-finans-v2-ana-ekran-satis-design.md` (home screen, "Harcama gir / Gelir gir", three-step sales: approved). Where a proposal here changes a screen of those documents, it says so.

> Practices below are described in general terms as they are common in Thrace and the rest of Turkey; rates and amounts change yearly and are not fixed here. No real names or amounts.

## How to read each section

- **Üretici ne yapar:** the real steps through the season.
- **Sahadaki pratik:** how it is done in Turkey, including the informal parts.
- **v1 bugün:** what the current screen offers.
- **Ne okumak ister:** the questions the producer opens the section for.
- **Öneri:** the v2 change, plain and short.

## The season, as money moves (Sep → Aug)

| When | What happens with money | Sections |
|---|---|---|
| Aug–Sep | Rent talks and advance rents; last sunflower sales and settlements; new loans or rollover | Kira, Satış, Kredi |
| Sep–Nov | Wheat/barley/canola sowing: seed, base fertiliser, diesel, mostly bought on term "hasatta" from the dealer or cooperative, or with the farm credit card | Harcama, Stok, Kredi |
| Dec–Feb | Quiet; machine repairs; previous season's area supports often arrive in spring | Makine, Destek |
| Feb–Apr | Top dressing (urea/AN), herbicides; sunflower sowing in April | Harcama, Stok |
| May–Jun | Fungicide/insecticide; worker and driver wages rise | Harcama, Personel |
| Jun–Jul | Wheat harvest: combine, transport, delivery to TMO, trader or cooperative; term debts, harvest-due rents and harvest loans fall due together | Satış, Kira, Kredi, Cari |
| Aug–Sep | Sunflower harvest, delivery by oil content, price announced later, offset at the cooperative | Satış |

The cash crunch is structural: almost all inputs are bought Sep–Apr, almost all money comes in Jul–Sep. This is why "hasatta ödeme" terms, harvest-maturity loans and offsets dominate. Every section below is designed around that.

## 1. Ana sayfa
Covered by the approved v2 design. One addition from this analysis: in June and July the home list gets crowded (debts, rents, loans all due at harvest). Proposal: group the upcoming list by week when it holds more than ten rows.

## 2. Harcama (today: Alımlar + Girdiler + peşin harcama)

- **Üretici ne yapar:** buys at the dealer counter, the cooperative, the fuel station, the spare-parts shop; often several items on one invoice; sometimes with no invoice (cash, small items).
- **Sahadaki pratik:**
  - The dealer keeps a running account (cari): purchases "hasatta ödenecek", with a monthly term difference (vade farkı) if paid late.
  - The agricultural credit card (bank farm cards) gives an interest-free period until harvest, then interest.
  - The credit cooperative supplies inputs against the member's account and deducts at harvest.
  - Diesel is often taken on credit from the village station and settled monthly or at harvest.
  - Farmers remember last year's price per item and per dealer, and use it to bargain.
- **v1 bugün:** a purchase form with lines, category, "Taban miktar"; a separate Girdiler catalogue that must be filled before buying; peşin harcama hidden in "+ Kaydet".
- **Ne okumak ister:** "What did I buy, from whom, at what price; what do I still owe the dealer; was this price good compared to last year?"
- **Öneri:**
  - One entry, "Harcama gir" (approved). The catalogue is a by-product: a new item is created inline the first time it is typed; the Girdiler tab disappears as a separate tab.
  - Each item shows its price history (date, dealer, price) right in the form, under the price field: "geçen sefer: …".
  - Payment choices gain **"Kartla (hasada kadar faizsiz)"** and **"Kooperatif hesabından"**, which create a debt to the bank or cooperative instead of the dealer, with its own due date (the open account/card loan type of the 2026-12-17 design).
  - **Running accounts per dealer** (the supplier's Cari card): what was bought, what was paid, the remaining debt, and the term difference charged. Monthly diesel at the station is the same.
  - The 1b unit rules apply (list of units, pack size, computed stock quantity).

## 3. Stok (today: Envanter)

- **Üretici ne yapar:** stores fertiliser and seed in the barn, leaves part at the dealer, keeps leftover chemicals for next year, sets aside own wheat as next year's seed.
- **Sahadaki pratik:**
  - **Goods paid but still at the dealer** ("bayide duruyor") are common: bought early at a good price, collected when needed.
  - Counting is rough: sacks and drums, once before sowing and once after.
  - Own-produced seed (kendi tohumluğu) moves from the crop depot to input stock.
- **v1 bugün:** stock list with average cost and value, "Sayım gir"; deductions from work orders are designed but not built (slice 4).
- **Ne okumak ister:** "What do I have, where, is it enough for the planned area; what is running out?"
- **Öneri:**
  - The list reads in quantities first, money second: "Üre · Ambar 120 çuval (6 t) · Bayide 4 t".
  - **Place** per stock line: Ambar / Bayide / other. Collecting from the dealer is a move between places, not a purchase.
  - **Need vs have** against the season plan: "Planlanan alan için 14 t üre gerekir, 10 t var".
  - Counting is a quick screen per place with ± per item; the difference goes to the fields as already designed.
  - Own seed is a transfer from the crop depot (after v2-b).

## 4. Kira (land agreements): owner's point, models not visible

- **Why the models are not visible:** the 2026-12-17 design covers all of them (process 2: cash, product, harvest share, cost share, support share, multi-year), but they are not built. The Kira tab in v1 is still the old one (one season, TL only). They are built in the Kira slice of v2.
- **Üretici ne yapar:** talks to owners after harvest, agrees a price or a share, pays in advance or at harvest, pays heirs separately, collects consent papers for ÇKS, renews or loses fields each year.
- **Sahadaki pratik (agreement kinds to offer as ready choices):**

| Kind | How it works | What the form asks |
|---|---|---|
| **Nakit kira** | TL per dekar or total; paid in advance (before sowing), at harvest, or half and half | Rate or total, **area basis** (tapu / ÇKS / ekili / agreed), payment plan |
| **Ürün karşılığı kira** | "X kg wheat per dekar"; paid as product, or as money at the wheat price on a set day (TMO announcement, exchange price on a date, agreed price) | kg per da, crop, paid as product or money, price source and date |
| **Ortakçılık / ürün paylaşımı** | Owner gets a share of the harvest (1/2, 1/3, 1/4…); costs are all the farmer's, or shared per item (seed, fertiliser, harvest); supports split or not | Owner's harvest share %, which costs the owner shares and by what %, support share %, owner takes product or money |
| **Muvafakatname** | Owner's consent so the farmer can declare the land in ÇKS; free or with a fee; often paired with one of the above | Fee or free, valid until, document on file |
| **Hazine / vakıf kirası** | Rented from the state or a foundation by tender; yearly increase by an index; fixed due dates | Tender amount, due dates, increase rule, guarantee |
| **Karma** | Any mix (cash + kg, share + cash) | The components above |

- **Also part of the practice:**
  - Inherited land with many heirs: the farmer pays one representative or each heir by share. Heirs and shares already exist per field (manager-only).
  - Written vs verbal agreements, and noter copies for ÇKS.
  - Agreements not yet settled: the rent is planned with an estimated rate until agreed.
- **Ne okumak ister:** "Whom do I owe what this season, what did I pay; which agreements end or have no consent paper; what will I offer next year?"
- **Öneri:**
  - **Kira list by owner** with status chips: Ödendi · Kalan var · Pazarlıkta · Bitiyor · Muvafakat eksik.
  - **New agreement starts by choosing the kind** from the table above. The form shows only that kind's questions. Behind it is the one agreement model of the 2026-12-17 design, so mixes stay possible.
  - **Sharecrop settlement at harvest:**
    1. The system computes the owner's kg from the fields' yield (the harvest spread of the 2026-12-17 design) and shows "Sahibin payı: 6.300 kg buğday".
    2. The farmer marks it "ürün olarak teslim edildi" or "satıldı, parası verildi".
    3. The owner's share of costs (if any) is deducted on the same screen, the way the cooperative offset works.
  - **Product rent paid as money:** the kg amount waits until the price day, then becomes TL at the chosen price source. Until then it is shown as "tahmini".
  - **Map view** (manager map, fields coloured by agreement status). This makes "which of my rented fields are unpaid or ending" visible at a glance; it reuses the manager-only map bridge.
  - **"Geçen yılı bu yıla taşı":** one tap copies last season's agreements with their increase rule, as drafts to confirm one by one.
  - **Bargaining view** (pazarlık): TL/da for each owner on each area basis, last year vs this year. This replaces the Excel's area-comparison table.
- **Priority:** the owner raised this twice. Proposal: build Kira right after v2-a, before v2-b (see order below).

## 5. Kredi

- **Üretici ne yapar:** takes a yearly operating loan from the agricultural bank or the credit cooperative, uses the farm card for inputs, pays at harvest, often redraws the same day.
- **Sahadaki pratik:**
  - **Harvest-maturity loans** with a single payment are the norm; subsidised rates for farmers.
  - **Rollover (kredi çevirme):** repay at maturity and redraw immediately; in practice the debt is permanent and only the interest is paid.
  - **The credit cooperative** gives cash and in-kind credit (inputs) and deducts a share-capital contribution.
  - **Farm credit cards** carry input purchases until harvest without interest.
  - **Restructuring** after a bad year.
  - **Guarantees:** a guarantor or a mortgage.
- **v1 bugün:** loan list (bank, amount, rate, dates, fees), estimated interest, "cost of money" rate form on the same tab.
- **Ne okumak ister:** "How much do I owe in total, what is due when, how much limit is left, what does this money cost me?"
- **Öneri:**
  - **Kredi list as a calendar of what is due**, with the total debt and the remaining limit on top.
  - Types: harvest single payment, instalments, card / open account, cooperative in-kind.
  - **"Çevir" button at maturity:** closes the old loan and opens the new one with the same terms prefilled; the interest paid shows as cost.
  - The "cost of money" rate form moves to Settings: it is not something a farmer reads monthly.

## 6. Satış
Covered by the approved v2 design (three steps, offset, units). Extra practices to include in v2-b:
- **TMO:** the price is announced at the start of harvest; delivery by quality class; payment after a set number of days.
- **Trader:** usually paid in cash or within days; moisture and foreign-matter deductions at the scale.
- **Licensed warehouse (ELÜS):** the crop is stored and sold later through the exchange; storage fees, and loans against the warehouse receipt. Kept as "depoda bekleyen ürün" with its estimated value.
- **Price difference paid later** (ek fiyat farkı) by a cooperative after the season closes: entered as an extra settlement line on the same sale.
- **Straw and hay** sold per bale, or the field's straw sold standing.
- A small **"bekletsem mi?"** line per unsold crop: kg in store, today's price entered by the farmer, storage cost per month so far. Information only, no advice.

## 7. Destek

- **Üretici ne yapar:** declares fields in ÇKS, sells with proper documents, waits for payments that arrive in the next season.
- **Sahadaki pratik:**
  - Area-based payments on the ÇKS declared area.
  - Product-based difference payments that require **sales documents** (exchange registration or e-receipt).
  - Certified-seed support, and a share of the TARSİM premium paid by the state.
  - Payments go to the farmer's agricultural bank account. **Unpaid social-security premiums or tax debts can be deducted from supports.**
- **v1 bugün:** nothing.
- **Ne okumak ister:** "What will I get for this season, when, and did anything get deducted?"
- **Öneri:**
  - A Destek list per season with expected vs paid. The expected amount is computed from area × rate (ÇKS area once that module exists).
  - A support received shows **deductions** (premium debt and the like) the same way a sale settlement does.
  - **Link to sales:** a crop with a product-based support shows whether its sales have the documents ("belge eksik").

## 8. Personel

- **Üretici ne yapar:** has one or two seasonal drivers or operators on a monthly wage, sometimes day labourers; pays cash, gives advances, meals, sometimes a harvest bonus.
- **Sahadaki pratik:** often without social insurance on small farms; monthly wage plus food and lodging; advances during the month; a holiday or harvest bonus.
- **v1 bugün:** a "Personel" summary inside Maliyet only.
- **Ne okumak ister:** "What do I owe each worker this month, what advances did I give?"
- **Öneri:**
  - A worker card with the wage model and a monthly line: earned · advances · paid · remaining. One tap "Maaşı öde".
  - Days worked are later taken from work orders (operations side, no money shown to drivers).

## 9. Makine (finance side)

- **Üretici ne yapar:** buys machines (often second-hand, often on loan), repairs them, insures them, sometimes rents a combine instead of owning one, sometimes works for neighbours.
- **Sahadaki pratik:** a combine and baler are often hired per dekar; tractor insurance and inspection are yearly; neighbours' work is paid per dekar, in cash or by offset.
- **v1 bugün:** nothing in finance; the machinery module has hours and maintenance.
- **Ne okumak ister:** "What does this machine cost me a year and per hour; is it cheaper to hire?"
- **Öneri:**
  - Per machine, one card: the year's repair, parts, insurance and fuel share, the hourly cost (2026-12-17 design, process 5) and the hire price for comparison.
  - **Work for neighbours** is entered from the card as income.

## 10. Plan

- **Üretici ne yapar:** decides in August what goes where, estimates inputs, rent and money needed, talks to the bank.
- **Sahadaki pratik:** last year's figures are the starting point; price and yield are guesses; the bank asks for an estimate.
- **v1 bugün:** nothing (lives in the Excel).
- **Ne okumak ister:** "How much money will I need and when; which crop pays best per dekar at these prices?"
- **Öneri:**
  - **"Geçen yılı kopyala"**, then change only the areas and prices.
  - A per-dekar budget per crop with defaults from actual spending.
  - The month-by-month money need, and a **price × yield table** per crop.
  - The plan feeds expected prices and the Nakit view automatically.

## 11. Kâr-zarar (today: Maliyet)

- **v1 bugün:** a 12-column table with goods cost, term interest and opportunity cost, "until today" and "until sale", own land vs rented. Correct but written for an accountant.
- **Ne okumak ister:** "Which crop made money, how much per dekar, on my own land and on rented land?"
- **Öneri:**
  - **One card per crop:** gelir/da · gider/da · kâr/da, with own vs rented as two numbers.
  - Opportunity cost and term interest move behind "Ayrıntı", for whoever wants them.
  - The field level appears where field data exists.

## 12. Nakit and Cari (detail views)
Kept as detail views (approved). Cari gains the **running account per dealer and cooperative** (section 2), which is how a farmer thinks of a supplier.

## Cross-cutting optimisations

- **Fewer tabs.**
  - Paneller holds: Harcama, Stok, Kira, Satış, Destek, Kredi, Personel, Makine, Plan, Kâr-zarar.
  - Girdiler, Envanter, Alımlar, Ödemeler and Maliyet as separate tabs disappear.
- **Everything is editable** (1b), and every list row opens a card with "Düzenle".
- **Prefill from the last time:** same dealer, same item, last price, last payment terms.
- **"Geçen yılı taşı"** in Kira, Plan, Kredi (rollover) and Personel: most of a farm's money repeats every year.
- **Speed:**
  - The home screen loads with one database call (a single report function).
  - Panels load only when opened (lazy, as today).
  - Lists show the season only.
- **Words:** no category picker, no "mahsup", no "tahakkuk". Plain sentences ("borcun ürün parasından düşüldü").

## Proposed order of work (changes the v2 delivery list)

1. **1b:** database rules (units, edits, guards). Unchanged.
2. **v2-a:** home, Harcama gir (with price history and card/cooperative payment), Gelir gir.
3. **v2-c Kira:** agreement kinds, sharecrop settlement, product rent priced later, map view, copy last year, bargaining view. Moved before sales because the owner needs it and rents are agreed in August–September.
4. **v2-b Satış:** three steps, offset, TMO/trader/ELÜS, price difference.
5. Stok (places, need vs have), Kredi (calendar, rollover), Destek.
6. Plan, Kâr-zarar cards.
7. Personel, Makine finance cards.

## Open points (owner)

- In sharecropping, does the owner usually take the share as product, or is it sold and the money given? Both will be possible; the answer sets the default.
- For product rent paid as money, which price is usually used: the TMO announcement, the exchange price on a date, or a price agreed with the owner?
- Is the agricultural credit card or the cooperative account used on this farm, or only dealer terms and bank loans?
- Settled 2026-12-18: the owner left the order to Claude; the order above stands (Kira before Satış).
