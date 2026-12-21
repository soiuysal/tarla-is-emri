# Finance v2: home screen, "Harcama gir / Gelir gir", sales priced later

Discussed with the owner on 2026-12-18. Status: **design, approved by the owner on 2026-12-18.** Nothing here is built.
Builds on `2026-12-17-finans-tek-defter-design.md` (single ledger, obligations and settlements, sub-doors: all unchanged) and on slice 1 (v1 screens Durum, Nakit, Cari, "+ Kaydet"; on its own branch, not live) with its fix round 1b (units chosen from a list, "Düzenle" on every record, filtered person list). This document replaces the "Screens" section of the 2026-12-17 design for the home screen and the quick record, and moves sales forward.

> The repo may be public: amounts and names below are made up.

## Why

- The owner tried v1 with mock data and found it complex and hard to manage.
- Durum, Nakit and Cari show the same open items three ways: a total, month by month, person by person. Paying, collecting and cancelling are spread over all three.
- "Para çıktı / Para girdi" is bookkeeping language. A farmer thinks "I bought something" and "I earned something".
- v1 sales assume the price is known when the crop leaves the farm. In Turkey it often is not: the crop is delivered, weighed and analysed, and the price is announced later, by quality. The money arrives as one lump, often after the buyer has taken back what the farmer owes it.

## Owner decisions (2026-12-18)

1. On opening finance: **the season's total spending**, its **split over main categories as a pie (ring) chart**, and **upcoming payments and receivables**.
2. The quick record is **"Harcama gir" and "Gelir gir"**, not "Para çıktı / Para girdi".
3. Sales units differ by crop.
4. The price is often unknown at delivery. It is announced later, differs by quality (e.g. oil content of sunflower), and the payment comes as one lump; the amount is only known then.
5. Sales to a cooperative (birlik) are usually settled by **offset (mahsup)** against what the farmer owes the cooperative.
6. Design as a field farmer working in Turkey would use it.
7. The 1b fixes are done before go-live; v1 is treated as version 1 and v2 work starts now.

## Goals

- One home screen that answers the owner's three questions in a few seconds, on a phone.
- Two entry buttons that need no accounting knowledge.
- A sale can be recorded the day the crop leaves, with no price, and completed later in two steps.
- Offset with a buyer who is also a supplier happens by itself when the settlement is entered; the farmer only types the net money that arrived.
- Everything still flows through the single ledger; reports keep agreeing.

## Non-goals (this document)

- The other panels (Kira, Stok, Kredi, Personel, Makine, Plan): reviewed one by one in the next steps of v2.
- Profit (kâr-zarar) on the home screen: comes with the Kâr-zarar slice (open point below).
- Product depot (stock of harvested crop by place): the 2026-12-17 design, slice 3. Sales here work without it and link to it when it lands.
- Reading settlement slips from a photo (OCR), market price feeds.

## Anti-goals

- A sale that cannot be saved because the price is unknown.
- Spending that disappears from the pie because it was paid by offset or in kind.
- An offset counted as cash in or cash out.
- Accounting words on screen (borç/alacak hesabı, tahakkuk, mahsup fişi). "Mahsup" appears only in plain sentences ("borcun ürün parasından düşüldü").
- Any of this reaching drivers or the operational Sheet (unchanged hard rules 1 and 7).

## Approaches

- **A. Keep v1 screens, rename buttons.** Cheapest, but the three-way repetition stays.
- **B. One home screen built on the owner's three questions; Nakit and Cari become detail views opened from it (chosen, my call after the owner's description).** Fewer places to learn; nothing from v1's back end is lost.
- **C. A configurable dashboard of cards.** More flexible, more to learn and to build; not what a farmer asked for.

## Home screen (Ana sayfa)

```
Finans · 2026-27 sezonu                         [sezon ▾]
─────────────────────────────────────────────────────────
Bu sezon harcama                         2.450.000 TL
  ödendi 1.800.000 · vadeli 650.000
  ( halka )   Gübre %28 · Kira %22 · Mazot %15 · Tohum %12
              İlaç %9 · İşçilik %8 · Diğer %6
  Yatırım (makine) bu sezon: 900.000 — grafiğe dahil değil
─────────────────────────────────────────────────────────
Yaklaşan ödemeler                               Tümü ›
  Gecikti  Tamirci             12.000           [Öde]
  12 Oca   Gübre bayisi       180.000           [Öde]
Yaklaşan alacaklar                              Tümü ›
  Birlik · ayçiçeği  ~173.000 (tahmini, borcun düşülmüş)
                                        [Hesap kesildi]
─────────────────────────────────────────────────────────
        [ + Harcama gir ]        [ + Gelir gir ]
```

- **Spending counts on the day of the expense, paid or not** (purchase date, harcama date, rent due for the season, wage earned). The line under the total splits it into paid and still to pay. Paid in kind or by offset still counts as spending.
- **What is spending:** every expense category except investment and personal withdrawals. Loan principal is not spending; loan interest, fees and a buyer's vade farkı are (category "Kredi faizi ve banka masrafı"). Machine and equipment purchases show on one line under the chart, outside it.
- **Ring chart:** the season's spending by main category (ana kalem). The six largest main categories get a slice, the rest is "Diğer". A legend lists every slice with amount and %, so the chart is never the only way to read it. Tapping a slice or legend row opens that category's records (each with "Düzenle"). Drawn as inline SVG with the app's colour tokens: no chart library.
- **Main categories:** today's `gider_kategorileri` gain a farmer-facing main category: Tohum, Gübre, İlaç, Mazot, Kira, İşçilik (both labour categories and meals), Makine ve bakım, Hizmet ve nakliye (combine, transport), Faiz ve banka, Genel (insurance, utilities, taxes, other). The owner can rename and regroup them.
- **Upcoming payments:** overdue ones first (marked "Gecikti"), then those due in the next 30 days, by date; each has "Öde". "Tümü ›" opens the full list (v1 Nakit/Cari content). Items without a date (rent with no instalment date) appear under "Tarihi belli olmayanlar" in the full list only.
- **Upcoming receivables:** the same, with "Tahsil et". A sale whose price is not yet known shows "~" and "tahmini" and the button "Hesap kesildi" instead. When the buyer is also owed money by the farmer (a cooperative), one net line is shown per person.
- **Navigation:** the bottom bar becomes "Ana sayfa · Paneller". Nakit (month by month, capital need) and Cari (person by person) are reached from "Tümü ›" and from Paneller; they are not main tabs.
- The backup line stays as a small line at the bottom.

## "Harcama gir"

One screen, top to bottom, the questions a farmer answers at the dealer's counter:
1. **Ne aldın / ne için?** Item from the inputs list (Üre, a seed, a chemical), or a kind of service or cost (Mazot, Tamir, Nakliye, Biçerdöver, Yevmiye…). The category comes from the item; the farmer never picks a category.
2. **Ne kadar?** Quantity and unit from the list, with pack size and the computed stock quantity (1b rules). Optional for services.
3. **Kaça?** Total TL, VAT included. Unit price shown, computed.
4. **Kimden?** Person list filtered by what was bought, "Hepsini göster", "+ Yeni kişi" (1b rules).
5. **Ne zaman?** Defaults to today.
6. **Nasıl ödedin?** Peşin (nakit / kart / havale) · Vadeli (date; a "Hasatta" choice sets the expected harvest month) · Ürünle (kg of a crop at harvest).
7. Optional: which crop (or Genel), "+ Kalem ekle" for a second item on the same invoice.

- Saves as today's purchase with lines; "Peşin" also records the payment at once. Rent instalments, loan repayments and wages are paid from their own lists ("Öde"), not here.

## "Gelir gir"

Three choices:
- **Ürün teslim ettim / sattım** (the sale flow below).
- **Destek geldi:** kind, the season it belongs to, amount (2026-12-17 design, process 9). When an expected support exists for that season and kind, the payment settles it.
- **Diğer gelir:** custom work for another farm, insurance claim, other.

Collecting money already owed (a known receivable) is done with "Tahsil et" on the home list; "Gelir gir" offers the person's open receivables if one is chosen, so nothing is entered twice.

## Sales: deliver now, price later, money last

One sale record moves through three steps. Each step is entered when it happens; the first may already carry the price, and then the second step is skipped.

### 1. Teslim ettim
- Date, buyer, crop, and quantity in the crop's sales unit. Weighing slips (fiş) can be entered one by one (date, net kg, optional quality values) or as one total.
- Quality values are optional numbers chosen per crop: moisture, oil content, protein, hectolitre weight, foreign matter.
- **Price: known or "belli değil".** When unknown, the sale shows as a receivable "tutarı belli değil" valued at an expected price: from the season plan when it exists, else the last price entered for that crop, else asked once on this screen. Marked "tahmini" everywhere.
- An advance received at delivery (avans) can be entered here; it reduces what is still to come.

### 2. Hesap kesildi (price announced, settlement slip received)
- From the buyer's settlement slip the farmer types **two numbers: gross amount and total deductions** (stopaj, exchange registration, Bağ-Kur premium, analysis, other). Lines per deduction and per quality band (kg × price) are optional, never required.
- Paid kg may differ from delivered kg (moisture, waste); both are kept.
- The average price per unit is computed. The estimated value is replaced by the real one everywhere.
- **Offset (mahsup):** if the farmer owes this buyer (inputs bought "Vadeli, hasatta", earlier advances), the screen shows the buyer's account and offsets it automatically, oldest debt first:

```
Birlik hesabı · 2026-27
──────────────────────────────────────
Ürün bedeli (ayçiçeği 20 ton)   620.000
  Kesintiler (stopaj vb.)       −15.000
Senin borcun (tohum, gübre)     −410.000
  Vade farkı                     −22.000
──────────────────────────────────────
Eline geçecek                   173.000      [Kaydet]
```

  - Each debt in the list can be unticked if the buyer did not take it from this payment.
  - Vade farkı charged by the buyer is entered on this screen and recorded as spending (Faiz ve banka).
  - If the debts are larger than the crop money, the last line reads "Birliğe borcun kalıyor: …" and that amount goes to upcoming payments.
- Stopaj: who pays it is recorded as in the 2026-12-07 sales design (buyer withholds / farmer pays / none).

### 3. Para geldi
- One or more payments (advance, remainder). Each settles the net receivable. If the advance was more than the final net, the difference becomes a payment the farmer owes back.

### Units
- Each crop has a sales unit: kg (ton entered is converted), balya (straw, hay), kasa or adet (vegetables). Price is per that unit. Kg per bale is optional and only used for yield figures.

### Same flow for other buyers
- TMO and grain traders (price known or announced at harvest start), sugar factories (advances and later instalments, seed and fertiliser offset), contract-farming firms (seed against crop: the seed debt in kg is settled by the delivery), licensed warehouse sales.

## Ledger and data (outline, not DDL)

- No new ledger concepts. A delivery with unknown price is an expected receivable flagged estimated, valued at the expected price. Settlement replaces it with the real value. Offset is a settlement of payables by the receivable, with no cash event. Advances and payments are ordinary settlements.
- Sales gain: step status (teslim / hesap kesildi / tahsil), price-known flag, weighing slips with optional quality values, settlement fields (gross, deductions, paid quantity), deduction lines (optional), quality price lines (optional).
- Crops gain a sales unit; expense categories gain a main category (ana kalem).
- Offsets reuse slice 1's obligations and settlements (settlement kind "mahsup").
- All on the existing sub-doors: sales in `urun`, home in `rapor`, the two entry screens in `defter`. 1b's database rules (units, edits, guards) are reused unchanged.

## Privacy

Unchanged. All of this is finance data behind the finance door. Buyers, prices and quality-based prices never reach drivers or the Sheet.

## Delivery

- **v2-a:** home screen (spending total, ring chart, upcoming lists), "Harcama gir", "Gelir gir" (sale with known price, support, other), new navigation. Built on slice 1 + 1b; replaces v1 Durum and "+ Kaydet".
- **v2-b:** sales in three steps with unknown price, settlement slip, offset, advances, sales units. This moves the sales part of the 2026-12-17 design's slice 3 forward; the product depot stays in slice 3.
- Then the remaining panels, one by one, each reviewed with the owner before it is designed.

## Calls I made (owner can correct)

- Spending counts on the expense date, whether paid or not; paid / unpaid shown under the total.
- Investment (machine purchase) is outside the ring chart, on its own line.
- Six slices plus "Diğer"; the main category list above.
- Nakit and Cari stay as detail views, not main tabs.
- The settlement asks for two numbers (gross, deductions); detail lines are optional.
- Offset happens automatically at "Hesap kesildi", oldest debt first, each debt can be unticked.
- Expected price: plan, else last price, else asked.

## Open points (owner)

- Settled 2026-12-18: v1 + 1b do not go live on their own; go-live waits for v2 (at least v2-a; whether v2-b joins it is decided when v2-a is ready).
- Whether income (sales so far, expected) or profit should also appear on the home screen later.
- The main category names and grouping (the list above is a first proposal).

## Left to the builder

- Table and column names, migration numbers (after 029), how the home figures are split between SQL functions and the browser.
- Ring chart drawing details within the UI guidelines (`11-ui-guidelines.md`), accessible legend, narrow screens.
- Mock data for every new state (price unknown, settled with offset, buyer still owed, advance larger than net).
