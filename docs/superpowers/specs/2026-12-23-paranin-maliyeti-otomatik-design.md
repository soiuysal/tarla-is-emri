# Cost of money, computed automatically

**Status:** approved by the owner on 2026-12-23 ("Evet, böyle yap").

**Why:** the "Paranın maliyeti" form (loan share, loan rate, deposit rate) confused the owner, and the app already knows most of it.

**Goals**
- No form. The yearly rate is computed; the Maliyet screen shows one line, tap for how it was computed.
- Rate = loan share × loan rate + (1 − loan share) × net deposit rate.
- Loan rate: amount-weighted average of the loans used in the season.
- Loan share: loans used in the season ÷ money paid in the season, at most 100%. No loan: deposit rate only.
- Deposit rate: weekly TCMB average for new TL deposits up to 3 months (EVDS `TP.TRY.MT02`), minus withholding tax, the last week known on the payment day.

**Decisions**
- Term purchases are not in the loan share: their interest is already cost layer 2 (purchase to due date). Layer 3 starts on the payment day, when that debt is closed.
- The share moves during the season as payments and loans are entered. It settles by itself when the season ends, because only that season's records count. This replaces "old payments keep their rate".
- If TCMB cannot be reached the last stored week is used.

**Approaches**
- Weekly fetch by Apps Script on the existing backup trigger (chosen: no new service, keys already live there).
- Fetch from the database (`pg_cron` + `http`): new extensions and a second place for secrets.
- Fetch from the browser: would expose the EVDS key.

**Left out:** loans carried over from an earlier season, a rate per payment day for the loan share.

**Change, 2026-12-24 (owner):** TCMB publishes the series as a yearly compound rate, and money left in the bank earns interest on interest. The deposit part therefore compounds: a 32-day account renewed with its interest, withholding tax taken at every renewal (up-to-6-months rate). The loan part stays simple interest. Left out: choosing a longer deposit term (lower tax, its own rate) when the money waits more than 6 months.
