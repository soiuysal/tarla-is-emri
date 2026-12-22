# Rent contract fields: one record, two windows (design)

Status: reviewed 2026-12-22, waiting for the owner's approval. Doors: `kira` (finance) and `tarlalar` (field card).

## Intent
The owner wants to see which fields belong to each rent contract, add or remove fields, and have changes made on the field card show up in that list. Land ownership in Turkey is often shared, so the design must hold for one payee, several payees, and payees who are not in the title-deed list.

## Goals
- The Kira tab shows the fields of every contract and can add or remove one.
- The field card ("Kira ödenen kişiler (bu sezon)") and the Kira tab read and write the same rows under the same rules.
- Ownership changes in a new season never alter an earlier season's contracts.
- A new season starts from a copy of the previous one, on request.

## Owner decisions (2026-12-21 / 22)
1. The contract is the record of who is paid rent. Title-deed shareholders (`tarla_hissedarlari`) are information only.
2. If a shareholder must be paid separately, that person is added on the field card under "Kira ödenen kişiler".
3. Areas are not edited in the Kira field list.
4. Next year's ownership changes must not affect past contracts.
5. A "Geçen sezondan kopyala" button starts the new season.

## Situations covered
| Situation | Behaviour |
|---|---|
| One payee, several title-deed shareholders | One contract with the payee; shareholders stay information |
| Several payees on one field (e.g. 1/4 and 1/4, the rest is our own) | One row per payee, each in that person's own contract |
| Payee is not a title-deed shareholder | Allowed; no link to the shareholder list is required |
| Owner changes next season | Copy, then change the person on the field card; old season untouched |
| Owner changes during a season | The field moves to the new person's contract; payments already made stay with the old person. If it was the only field of a contract with payments, the change is refused (rule 5): this season's rent is settled with the old person, the new one starts next season |

## What exists today
- Tables: `kira_sozlesmeleri` (person, season, amount), `kira_tarlalari` (contract, field, `kira_alani_da`, `hisse_orani`), `kira_odemeleri`.
- The field card already lists payees with their share and can add, edit and cancel. Gaps:
  - Its query has no season filter, so next year it would show and change old contracts.
  - "Kişiyi ekle" always opens a new contract, even if the person already has one.
  - A contract with several fields or a payment cannot be changed there, and the Kira tab it points to cannot do it either.
- `esitle` (`web/js/tarlalar/tarla-veri.js`) moves only full-field rows when a field's area changes. It judges "past" by the contract's end date, which is empty on imported contracts, so a past season would be changed too.
- `authenticated` has no DELETE right on `kira_tarlalari`.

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

### Field card, "Kira ödenen kişiler (bu sezon)"
- Lists only the current season's contracts (season containing today, Europe/Istanbul). Amounts stay hidden here, as decided on 2026-12-21.
- "Kişiyi ekle": if the person already has a contract this season, the field joins it; otherwise a new contract is opened.
- "Sözleşmeyi iptal et" becomes "Bu tarladan çıkar": it removes this field from the person's contract. Other fields and payments stay.
- Changing the person moves only this field to the new person.
- Changing the share works as today.
- Switching "Yönetim şekli" to "Kendi yeri" or "Seçilmedi" while this season has payees asks for confirmation. Yes: the field leaves those contracts and the type changes. No: nothing changes. If rule 5 refuses one of the removals, nothing changes and the message says why.

### New season
- On the Kira tab, "Geçen sezondan kopyala" appears for a current season that has not been copied into yet, when the season before it has contracts.
- It copies person, type, fields and shares. Areas are recalculated from the field's current area; own-area rows (rule 2) keep their area. The amount is left empty, payments and notes are not copied, and dates are set to the new season.
- Skipped: fields no longer `icar`/`musterek` or inactive, and fields that already have a payee in the new season (entered on the card before copying). A contract left with no field is not created.
- If the person already has a contract of the same type in the new season, the fields join it.
- A result message lists the number of contracts and fields copied, and the names of skipped fields.
- Seasons run 1 September to 31 August, so the button is first usable on 1 September 2027. Until then it can only be proven by tests and mock data.

## Rules (enforced in the database)
1. **Past seasons are closed.** If the season ended before today, existing contracts cannot gain, lose or move a field, change a share, change person or be cancelled.
2. **Area = field area × share**, rounded to 2 decimals. Exception: own-area rows (part of a field, not a clean share) carry a flag `ozel_alan` and keep their area. The migration flags existing rows whose area differs from area × share by more than 0.05 da. Editing the share clears the flag.
3. **Shares of one field in one season may not pass 1** (tolerance 0.005). An own-area row counts as its area ÷ field area. Checked when a row is added or its share raised, not on copy.
4. **Joining:** the person's active contract of the same type in that season, lowest id first; otherwise a new one is opened. Adding on the field card means type `kira`. The Kira tab adds to the contract the button belongs to.
5. **Last field removed:** without payments the contract is cancelled (kept as a record). With payments it is refused, so a contract with payments always has a field: "Bu sezonun kirası bu kişiye ödenmiş; değişikliği yeni sezonda yap."
6. **Person changed:** the contract type is kept. If the contract has only this field, no payments, and the new person has no contract to join, the contract itself changes person and keeps its amount. Otherwise the field moves by rules 4 and 5.
7. **Only `icar`/`musterek` fields** can be added to a contract.
8. **Area changes follow the share:** when `tarlalar.alan_da` changes, all rows except own-area rows are recalculated, in seasons that have not ended.
9. Each action is all-or-nothing, including opening a contract with several fields.

Rule 1 is also guarded by triggers (update and delete on `kira_tarlalari`; cancel and person change on `kira_sozlesmeleri`), so an old cached page cannot bypass it. The other rules live in the functions.

## Approaches considered
- **Database functions called by both screens (chosen).** Rules live once, actions are atomic, tests run on the real SQL. Needs one migration on live.
- **Each screen writes tables directly (today's way).** No new functions, but the rules exist twice and drift; that is how the current gap appeared.
- **Only the copy in the database.** Smaller migration, same duplication for add and remove.

## Build notes
- One migration (next free number, 035 today; check `main` before naming): functions for open contract with fields, add, remove, change person, change share, change tenure type, and copy season; `kira_tarlalari.ozel_alan`; the past-season guard triggers; an area trigger on `tarlalar` for rule 8; `kira_sozlesmeleri.kopya_kaynak_id` (nullable, marks a copied contract; an active one in the target season blocks a second copy); DELETE on `kira_tarlalari` for `authenticated`. Functions are `security invoker`; RLS keeps them manager-only. `revoke` from `public, anon` as in 024.
- The rent part of `esitle` is removed once the trigger exists. An old cached page with the trigger live gives the same result, so order is: migration first, then the site.
- The Kira tab stays the legacy root screen. New screen code goes to `web/js/finans/kira/` so the v2-c rebuild can keep it; `veri.js` and `veri-mock.js` get the same methods (`ui-uyum.test.mjs`).
- Bump `ONBELLEK_ADI` in `web/sw.js` if a precached field-card file changes.
- Rent stays manager-only: nothing here reaches the driver API or driver scripts (`gizlilik.test.mjs`).

## Testing
- SQL (`finans/test/kira/`): each rule above, both allowed and refused; two payees on one field; joining; past season refused; copy with skips and a second copy refused; area trigger for full, share and own-area rows; anon and non-manager refused; direct writes to a past season refused.
- Mock data gets a contract with several fields, a 1/4 share and a previous season. Kira tab checked in the browser with `?mock=1`, phone and desktop width.
- The field card has no mock mode; it is checked in the browser with a stubbed data layer.
- Live: the migration is dry-run in a rolled-back block first; applied only with the owner's explicit yes. Publishing the site needs a separate yes.

## Not included
- Generating contracts from title-deed shareholders.
- Splitting rent by days when an owner changes mid-season.
- Preparing a season before it starts.
- Automatic copying at the season change.
- The rest of the v2-c Kira rebuild.

## Must not happen
- A past contract changes because of something done on a field card.
- A payment is lost or silently moves to another person.
- An agreed amount changes without the owner typing it.
