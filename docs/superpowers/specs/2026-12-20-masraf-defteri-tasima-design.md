# Masraf Defteri → finance: one-off move (design)

Approved by Iso 2026-12-20 ("Olur, hazırla"). Short design: a one-off data move, no new code or migration.

## Intent
- Iso kept the season's expenses in the "Masraf Defteri" tab of the 2027 Mahsul Planı. Finance v2-a is live, so those rows move into finance once; from then on expenses are entered with "Harcama gir" and the tab is no longer the record.
- Success: Ana sayfa, Harcama panel, Cari and "Yaklaşan ödemeler" show the real season figures; every moved row can be edited or cancelled like a hand-entered one.

## Goals / non-goals / anti-goals
- Goal: each moved row is saved through the same database function the form uses (`harcama_kaydet`), so it behaves exactly like a form entry.
- Non-goal: an ongoing sync or a reusable importer (rows are few; the tab stops being used).
- Anti-goals: writing anything to the 2027 Mahsul Planı; putting real names or amounts in the repo; loading anything Iso has not seen in the preview.

## Constraints
- The tab is read only, by the manager-only finance work (02 §2.1 exception, 2026-12-20). Nothing from it reaches drivers.
- Live writes only after Iso approves the preview in chat.

## Approaches
- A. Claude loads the rows with `harcama_kaydet`, after a preview Iso approves. **Picked**: no typing on the phone, same result as the form, one review step.
- B. Iso types every row into "Harcama gir". Rejected: same outcome, much more work on a phone.
- C. A reusable importer button. Rejected: an ongoing import is a non-goal.

## Mapping rules
- One harcama per sheet row, date = sheet "Tarih"; season follows from the date.
- Category: sheet category to the finance category of the same name. Crop: sheet "Ürün"; "Genel" means no crop.
- "Ödendi" → peşin, on the harcama date (method nakit unless the sheet says card). The sheet's later payment date (1–4 days) is not kept.
- "Vadeli (bayi)" without a due date → vadeli, due 15 July of the season (the form's harvest default), 0 interest.
- "Ürünle" → ürünle, crop debt in kg from the sheet note.
- "Kredi kartı" → vadeli with the card channel; creditor = the card's bank, due date from the sheet.
- Items in the catalogue are linked (price history, stock entry); other items stay text-only lines. Linked stock items show in the depot until usage is recorded (stock usage from work orders is a later slice).
- People and sellers not in finance are created (workers `sofor`/`isci`, sellers `tedarikci`); no automatic match to land owners or share holders with a similar name.
- Personnel categories need a person: a labour line without a name gets a generic worker entry.

## Left out (Iso enters them later)
- "Kendi stok / Mahsup" rows: use of last year's stock, not a purchase; they come with the stock slice as opening stock.
- Rows without an amount.
