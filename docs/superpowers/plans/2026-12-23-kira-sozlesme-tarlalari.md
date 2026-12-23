# Rent contract fields Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Show, add and remove the fields of a rent contract, with the field card as the standing source of who is paid.

**Architecture:** New table `tarla_kira_alicilari` (standing record) feeds the season contracts through one reconcile function. Both screens call database functions; triggers cover area change, tenure change, contract cancel and past seasons.

**Tech Stack:** Supabase Postgres (tests: PGlite + node:test), vanilla JS.

**Spec:** `docs/superpowers/specs/2026-12-22-kira-sozlesme-tarlalari-design.md`

## Global Constraints
- Functions are `security invoker`; `revoke` from `public, anon`; RLS keeps the table manager-only.
- Area = field area × share, 2 decimals. Shares per field and season ≤ 1.005.
- The agreed amount never changes by itself. Past seasons (season end < `bugun()`) are closed for fields.
- UI text Turkish. No real names, amounts or ids in the repo. Files ≤ 400 lines.
- Live migration, site publish and backend deploy each need the owner's own yes. Migration goes live before the site.

## Review Focus
- Part payment, then the owner changes, then changes back: this season's contract must be found again, no second row.
- A field shared by two people where only one contract is paid: only the unpaid one moves.
- Contract type changed or contract cancelled in the Kira tab: the field record follows, and a later card edit does not bring it back.
- Finance opened twice at once on 1 September: contracts open once.
- Share typed as `0,25`, `1/3`, `0`, `2` or text.

---

### Task 1: Migration 039
**Files:** Create `finans/supabase/migrations/039_kira_tarla_alicilari.sql`; test `finans/test/kira/039_kira_tarlalari.test.mjs`; modify `apps-script/finans/YedekFinans.gs` (+ its test list if it counts).

**Produces:**
- Table `tarla_kira_alicilari(tarla_id, muhatap_id, tur, hisse_orani, ozel_alan_da)`, unique `(tarla_id, muhatap_id)`; `kira_tarlalari.ozel_alan boolean`; `sezonlar.kira_acildi boolean`.
- `kira_sozlesmesi_ac(p_sezon_id, p_muhatap_id, p_tur, p_tutar, p_baslangic, p_bitis, p_notlar, p_tarlalar jsonb) returns bigint`, items `{tarla_id, hisse_orani}`
- `kira_tarla_ekle(p_kira_id, p_tarla_id, p_hisse)`; `kira_tarla_cikar(p_kira_id, p_tarla_id) returns text` (`cikti` | `iptal`)
- `tarla_alici_ekle(p_tarla_id, p_muhatap_id, p_hisse)`, `tarla_alici_degistir(p_tarla_id, p_eski, p_yeni, p_hisse)`, `tarla_alici_cikar(p_tarla_id, p_muhatap_id)`, each `returns text` (`simdi` | `yeni_sezon`)
- `kira_sezonunu_ac()`, called by `sezon_garanti` when the asked season contains today
- Internal: `kira_sezonu_uyarla(p_tarla_id)`: unpaid rows not in the record leave, differing shares update, missing people join if the season's shares allow it; rows of a contract with payments stay.

- [ ] Tests first. `bugun()` is replaced in the test database to move the date (`2026-12-23`, `2027-09-02`). One test per spec rule 1–9, the season opening, the five Review Focus lines (first four), the one-time fill (database stopped at 037, then 039 applied), and access (anon and non-manager see and write nothing).
- [ ] Run `cd finans && npm test`: new tests fail. Write the migration. Run again: all pass.
- [ ] Commit.

### Task 2: Kira tab
**Files:** Create `web/js/finans/kira/pay-hesap.js`, `web/js/finans/kira/sozlesme-tarlalari.js`; modify `ekran-kira.js`, `veri.js`, `veri-mock.js`; test `finans/test/kira/pay-hesap.test.mjs`, `ui-uyum.test.mjs`.

**Produces:**
- `payCoz(metin) -> number|null` (`''` → 1; `1/3` → 0.3333; `0,25` → 0.25; `0`, `2`, text → null), `payMetni(oran) -> string` (`1`, `1/4`, `0,36`), `kiraAlani(alanDa, oran) -> number`
- `veri.kiraSozlesmeleri` rows gain `tarlalar: [{tarla_id, ad, kira_alani_da, hisse_orani, ozel_alan}]`; `veri.tarlalariListele` gains `yonetim_turu`; new `veri.kiraTarlaEkle(kiraId, tarlaId, oran)`, `veri.kiraTarlaCikar(kiraId, tarlaId)`; `kiraSozlesmesiEkle` items become `{tarla_id, hisse_orani}`
- `tarlaListesi(s, { gecmis, tazele })`, `tarlaSatiri(tarlalar)` used by the add form and "+ Yeni sözleşme"

- [ ] Tests for the three pure functions and the mock (add, remove, last field cancels, last field with payment refused), then code, then `npm test`, then commit.

### Task 3: Field card
**Files:** Create `web/js/tarlalar/tarla-detay-yonetim.js` (the tenure section moves out of `tarla-detay-urun.js`, which is at 390 lines); modify its loader, `tarla-veri.js`, `tarla-detay-kisiler.js`; test `test/tarla-detay-yonetim.test.js`.

**Produces:** `detay.kiralar = [{muhatap_id, tur, oran, alan_da, bu_sezon}]` from the record, `detay.sezonKiralari = [{muhatap_id, odendi}]` for season rows whose person is not in the record; `TarlaVeri.aliciEkle/aliciDegistir/aliciCikar` returning `simdi|yeni_sezon`. `kiraEkle`, `kiraPayDegistir`, `kiraDegistir`, `kiraKaldir` and the rent part of `esitle` are removed.

- [ ] Tests: people and shares shown; "Bu sezon: … · Yeni sezondan itibaren: …" line; "Bu tarladan çıkar"; confirmation before "Kendi yeri" with payees and none without. Then code, `node --test "test/*.test.js"`, commit.

### Task 4: Check, document, review
- [ ] Browser: Kira tab with `?mock=1` at 375 px and desktop; field card with a stubbed data layer. No console errors.
- [ ] `09-finance.md`, `03-fields.md`, `docs/roadmap.md` updated. All three test suites pass.
- [ ] Review the whole diff. Dry-run the migration on live inside a rolled-back block, only with the owner's yes if it needs one.
- [ ] Ask the owner for the live migration and the publish, separately.
