# Rent contract fields: one record, two windows (design)

Status: revised 2026-12-23 with the owner's notes, waiting for the owner's approval. Doors: `kira` (finance) and `tarlalar` (field card).

## Intent
The owner wants to see which fields belong to each rent contract, add or remove fields, and have changes made on the field card show up in that list. Land ownership in Turkey is often shared, so the design must hold for one payee, several payees, and payees who are not in the title-deed list.

## Goals
- The Kira tab shows the fields of every contract and can add or remove one.
- The field card ("Kira ödenen kişiler (bu sezon)") and the Kira tab read and write the same rows under the same rules.
- Ownership changes in a new season never alter an earlier season's contracts.
- A new season's contracts open by themselves from the field records; nothing is copied by hand.

## Owner decisions (2026-12-21 / 22)
1. The contract is the record of who is paid rent. Title-deed shareholders (`tarla_hissedarlari`) are information only.
2. If a shareholder must be paid separately, that person is added on the field card under "Kira ödenen kişiler".
3. Areas are not edited in the Kira field list.
4. Next year's ownership changes must not affect past contracts.
5. No copy button (2026-12-23, replaces the 12-22 decision): whether a field is rented is already in the field record, so the new season is filled from there.
6. The share is suggested from the field's title-deed records (2026-12-23).
7. If the owner changes mid-season after this season's rent was paid, the change is allowed: this season's contract stays with the old person, the new person takes over from next season (2026-12-23).

## Situations covered
| Situation | Behaviour |
|---|---|
| One payee, several title-deed shareholders | One contract with the payee; shareholders stay information |
| Several payees on one field (e.g. 1/4 and 1/4, the rest is our own) | One row per payee, each in that person's own contract |
| Payee is not a title-deed shareholder | Allowed; no link to the shareholder list is required |
| Owner changes | One change on the field card. Not paid yet this season: it applies now. Already paid: this season stays, the new person starts next season |

## What exists today
- Tables: `kira_sozlesmeleri` (person, season, amount), `kira_tarlalari` (contract, field, `kira_alani_da`, `hisse_orani`), `kira_odemeleri`.
- The field card already lists payees with their share and can add, edit and cancel. Gaps:
  - Its query has no season filter, so next year it would show and change old contracts.
  - "Kişiyi ekle" always opens a new contract, even if the person already has one.
  - A contract with several fields or a payment cannot be changed there, and the Kira tab it points to cannot do it either.
- `esitle` (`web/js/tarlalar/tarla-veri.js`) moves only full-field rows when a field's area changes. It judges "past" by the contract's end date, which is empty on imported contracts, so a past season would be changed too.
- `authenticated` has no DELETE right on `kira_tarlalari`.

## The model
- **Field record (standing):** who is paid rent for this field and with which share. It has no season. New table `tarla_kira_alicilari` (field, person, type, share, own area if any). The field card edits it.
- **Contract (per season):** what was agreed and paid in one season. It stays the record for money.
- The field record feeds contracts: at once for the current season when nothing has been paid, and at the start of each new season. Contracts never feed back from a past season.
- The migration fills the field record once from the active contracts of the current season.

## Behaviour

### Kira tab, "Düzenle" window
Under each contract, a "Tarlalar (n)" list: field name, share when below 1, area, "Çıkar". Below it "+ Tarla ekle".

    Tarlalar (3)
      Tarla A             30,0 da   [Çıkar]
      Tarla B   Pay 1/4    3,7 da   [Çıkar]
      Tarla C             12,4 da   [Çıkar]
      [+ Tarla ekle]

- "+ Tarla ekle" asks for a field and a share (empty = whole field) and shows the resulting area as read-only text.
- The picker offers active `icar`/`musterek` fields not already in the contract. A hint says that other fields need their "Yönetim şekli" set on the field card first.
- The agreed amount never changes by itself. After adding or removing, the message says so when the contract has an amount.
- For a past season the list is read-only (no "Çıkar", no "+ Tarla ekle") and "Sözleşmeyi iptal et" is hidden. Payments and amounts still work as today, because late payments are real. "+ Yeni sözleşme" still works, to record a forgotten contract; it alters no existing one.
- "+ Yeni sözleşme" uses the same field + share row instead of a free area input (a part-field let is entered as a share).
- In the current season, adding or removing a field here also updates the field record, so the field card shows the same people. It is a correction, so "Çıkar" also works on a contract with payments, except for its last field (rule 5).

### Field card, "Kira ödenen kişiler"
- Lists the field record: person, share, area. Amounts stay hidden here, as decided on 2026-12-21.
- **Share suggestion:** when the chosen person is a shareholder of this field, the share box is filled from `hisse` (a fraction, ignoring a note such as "(elbirliği)"), or else from `hisse_m2` ÷ total title area. The source is written under the box ("Tapudan: 1/4") with a "Tüm tarla" button beside it. The value is only a suggestion: on live, 18 of 75 rent rows are paid to a shareholder, and 8 of those 18 are paid for the whole field on behalf of the other shareholders. Without a match the box stays empty, meaning the whole field. The same suggestion is used in the Kira tab.
- **Add, change person, change share, "Bu tarladan çıkar":** the field record changes at once. The current season follows by rule 6.
- When the current season differs from the field record, the card says so: "Bu sezon: Kişi A (ödeme yapıldı) · Yeni sezondan itibaren: Kişi B".
- Switching "Yönetim şekli" to "Kendi yeri" or "Seçilmedi" while there are payees asks for confirmation. Yes: the field record is emptied and the current season follows by rule 6. No: nothing changes.

### New season
- The first time finance or a field card is opened in a new season, its contracts open by themselves from the field records of active `icar`/`musterek` fields: one contract per person and type, with that person's fields and shares, areas calculated from today's field area.
- Amounts are empty, so the Kira tab shows them as "Belirsiz" until they are entered.
- This happens once per season (a flag on `sezonlar`). A contract cancelled later does not come back.
- A season row created early or late by a dated entry does not start it; only the season containing today does.
- Seasons run 1 September to 31 August, so this first happens on 1 September 2027. Until then it can only be proven by tests and mock data.

## Rules (enforced in the database)
1. **Past seasons are closed.** If the season ended before today, existing contracts cannot gain, lose or move a field, change a share, change person or be cancelled.
2. **Area = field area × share**, rounded to 2 decimals. Exception: own-area rows (part of a field, not a clean share) carry a flag `ozel_alan` and keep their area. The migration flags existing rows whose area differs from area × share by more than 0.05 da. Editing the share clears the flag.
3. **Shares of one field in one season may not pass 1** (tolerance 0.005). An own-area row counts as its area ÷ field area. Checked on the field record and on contracts when a row is added or its share raised.
4. **Joining:** the person's active contract of the same type in that season, lowest id first; otherwise a new one is opened. Adding on the field card means type `kira`. The Kira tab adds to the contract the button belongs to.
5. **Last field removed in the Kira tab:** without payments the contract is cancelled (kept as a record). With payments it is refused, so a contract with payments always has a field.
6. **A change on the field card and the current season:** if the contract holding this field has a payment, that contract is left as it is and the change starts next season. If it has none, the change applies now: the field leaves that contract (cancelled if empty) and joins the new person's contract by rule 4. If the contract has only this field and the new person has no contract to join, the contract itself changes person and keeps its amount. A person added beside existing payees applies now.
7. **Only `icar`/`musterek` fields** can be added to a contract.
8. **Area changes follow the share:** when `tarlalar.alan_da` changes, all contract rows except own-area rows are recalculated, in seasons that have not ended.
9. Each action is all-or-nothing, including opening a contract with several fields.

Rule 1 is also guarded by triggers (update and delete on `kira_tarlalari`; cancel and person change on `kira_sozlesmeleri`), so an old cached page cannot bypass it. The other rules live in the functions.

## Approaches considered
For the new season:
- **Standing field record feeding each season (chosen).** Matches the owner's view that the field card already knows; also gives a place for "from next season". Costs one table that must stay in step with the current season.
- **Copy the previous season with a button.** No new table, but it repeats what the field card says and cannot hold a change that starts next season. Dropped by the owner.

For where the rules live:
- **Database functions called by both screens (chosen).** Rules live once, actions are atomic, tests run on the real SQL. Needs one migration on live.
- **Each screen writes tables directly (today's way).** No new functions, but the rules exist twice and drift; that is how the current gap appeared.

## Build notes
- One migration (next free number, 038 today; check `main` before naming): the field record table with RLS and the one-time fill; functions for open contract with fields, add and remove (Kira tab), set payees and tenure type (field card), and open season; an area trigger on `tarlalar` for rule 8; `kira_tarlalari.ozel_alan`; an "opened" flag on `sezonlar`, set for the current season; the past-season guard triggers; DELETE on `kira_tarlalari` for `authenticated`. Functions are `security invoker`; RLS keeps them manager-only. `revoke` from `public, anon` as in 024.
- Add the new table to the backup list in Apps Script (`YEDEK_TABLOLARI_`); that needs a backend deploy with its own yes.
- An old cached page writes contracts without the field record. Opening the new page once updates it, and the pages are used only by the manager, so this short gap is accepted.
- The rent part of `esitle` is removed once the trigger exists. An old cached page with the trigger live gives the same result, so order is: migration first, then the site.
- The Kira tab stays the legacy root screen. New screen code goes to `web/js/finans/kira/` so the v2-c rebuild can keep it; `veri.js` and `veri-mock.js` get the same methods (`ui-uyum.test.mjs`).
- Bump `ONBELLEK_ADI` in `web/sw.js` if a precached field-card file changes.
- Rent stays manager-only: nothing here reaches the driver API or driver scripts (`gizlilik.test.mjs`).

## Testing
- SQL (`finans/test/kira/`): each rule above, both allowed and refused; two payees on one field; joining; past season refused; change with and without payments; season opening (once only, inactive and own fields skipped, owner changed after payment); share suggestion from fraction, note and m²; area trigger for full, share and own-area rows; anon and non-manager refused; direct writes to a past season refused.
- Mock data gets a contract with several fields, a 1/4 share, a paid contract with a next-season person, and a previous season. Kira tab checked in the browser with `?mock=1`, phone and desktop width.
- The field card has no mock mode; it is checked in the browser with a stubbed data layer.
- Live: the migration is dry-run in a rolled-back block first; applied only with the owner's explicit yes. Publishing the site needs a separate yes.

## Not included
- Generating contracts from title-deed shareholders.
- Splitting rent by days when an owner changes mid-season.
- Preparing a season before it starts.
- The rest of the v2-c Kira rebuild.

## Must not happen
- A past contract changes because of something done on a field card.
- The field card and the Kira tab show different people without saying why.
- A payment is lost or silently moves to another person.
- An agreed amount changes without the owner typing it.
