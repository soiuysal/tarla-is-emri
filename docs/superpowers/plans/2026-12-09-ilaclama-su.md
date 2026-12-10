# İlaçlama water per da Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** İlaçlama jobs store `su_lt_da` (litres of water per da), entered in the create and edit forms and shown in job details.

**Architecture:** One new Is_Emirleri column appended at the end; `is_olustur` / `is_guncelle` accept an optional `su_lt_da` and write it only on İlaçlama rows; `durum` returns it; manager forms show the field only for İlaçlama; detail views print it.

**Tech Stack:** Apps Script (V8, `.gs`, tests via `node --test` + `vm` fake Sheet), vanilla JS manager scripts.

**Spec:** `docs/superpowers/specs/2026-12-09-ilaclama-su-design.md`

## Global Constraints
- Column name `su_lt_da`, appended last in `BASLIKLAR.Is_Emirleri`; added to `yeniSutunlariGarantile_` so the live Sheet gets the header.
- Field shown/written only when `is_turu === 'İlaçlama'` (constant `SU_IS_TURU = 'İlaçlama'` in `Sabitler.gs`; front end uses the same literal).
- Value: number ≥ 0, comma or dot; blank allowed; invalid → `su_gecersiz` / "Su miktarı sayı olmalı."
- Not on the map card (`arayuz.js` `yoneticiKartGoster` / driver card unchanged).
- Visible text Turkish; label "Su (lt/da)"; display "Su: 20 lt/da" via `Arayuz.dozStr`.
- Deploy only from current `origin/main` (live driver login, deployment @18); never push `worktree-sofor-girisi`.
- No commit/push/deploy without Iso's go-ahead.

## Review Focus
- Comma decimal "20,5" from a phone keyboard must be accepted as 20.5 (server test `su_lt_da: virgul`).
- Group edit across İlaçlama + other types: the field is hidden and nothing is sent (front-end check in harness).
- Editing only the note must not clear an existing `su_lt_da` (server test: only sent fields change).
- A non-İlaçlama create with `su_lt_da` sent writes blank (server test).
- Live Sheet without the new header: first write adds the header, no column shift (duman test with header missing).

---

### Task 1: Server — column, create, edit, durum

**Files:** Modify `apps-script/Sabitler.gs`, `TarlaKimlik.gs` (`yeniSutunlariGarantile_`), `EylemIsOlustur.gs`, `EylemIsGuncelle.gs`, `EylemDurum.gs`. Test `apps-script/test/duman.test.js`.

**Interfaces:**
- Produces: `suDegeri_(ham) -> { ok: true, deger: number|'' } | { ok: false }` (in `EylemIsOlustur.gs`; `''`/null/undefined → `''`; string with comma → dot; must be finite ≥ 0).
- `isOlusturDogrula_` result gains `su: number|''`; `isEmriSatirlari_` writes `su_lt_da` only if `dogru.isTuru === SU_IS_TURU`.
- `isGuncelleDogrula_` accepts `params.su_lt_da` → `d.su`; `isEmriHucreleri_` writes `h.su_lt_da = d.su` only when the row's `is_turu === SU_IS_TURU`; `degisen` gains 'su'.
- `durum` job object gains `su_lt_da` (both roles).

- [ ] Step 1: failing tests in `duman.test.js`:
  - `is_olustur: ilaclamada su_lt_da yazilir, virgul kabul` — `istek({ su_lt_da: '20,5' })` → row 3 `su_lt_da === 20.5`; `isler()` item has `su_lt_da: 20.5`.
  - `is_olustur: ilaclama disinda su yazilmaz` — add Is_Turleri row 'Gübreleme'; `istek({ is_turu: 'Gübreleme', su_lt_da: 20 })` → `su_lt_da === ''`.
  - `is_olustur: gecersiz su` — `hata({ su_lt_da: 'abc' })` and `hata({ su_lt_da: -1 })` → `'su_gecersiz'`, nothing written.
  - `is_guncelle: su yalniz gonderilince degisir` — create with su 20; update `plan_notu` only → su still 20; update `su_lt_da: 15` → 15; update `su_lt_da: ''` → ''.
  - `is_guncelle: gecersiz su` → `'su_gecersiz'`.
- [ ] Step 2: run `node --test "apps-script/test/*.test.js"` — new tests fail.
- [ ] Step 3: implement per Interfaces; adjust `kur()` `eksik` if needed so the fake Sheet still lacks the newest headers.
- [ ] Step 4: run backend tests — all pass.

### Task 2: Forms and detail display

**Files:** Modify `web/js/yonetici-secim.js` (create form + `HATALAR.su_gecersiz`), `web/js/yonetici-duzenle.js` (edit form + `HATALAR`), `web/js/yonetici-faaliyet.js` (`.yf-detay` line), `web/js/tarla-detay.js` (`islerCiz` line).

- [ ] Create form: `<div class="td-izgara td-tek" data-f="su-kutu"><label>Su (lt/da)<input type="text" inputmode="decimal" class="tc-girdi" data-f="su" placeholder="örn. 20"></label></div>` after the inputs block; hidden unless type select is 'İlaçlama' (toggle in the existing `tur` change handler); request adds `su_lt_da` only when visible and non-empty.
- [ ] Edit form: same field when every job's `is_turu === 'İlaçlama'`; value = `ortak(isler, i => String(i.su_lt_da ?? ''))`; null → placeholder "farklı, boşsa aynı kalır"; send via existing `degistiyse('su_lt_da', …)`.
- [ ] Detail: `'<div>Su: ' + Arayuz.dozStr(i.su_lt_da) + ' lt/da</div>'` when `i.su_lt_da !== '' && i.su_lt_da != null`, in `.yf-detay` (after inputs) and in `islerCiz` (own `td-alt` line).
- [ ] Verify in browser harness (fake data): create form shows/hides field by type; edit form single/group/mixed; detail line appears; map card unchanged. `node --test "test/*.test.js"` passes.

### Task 3: Docs

- [ ] `02-data-model.md` (column), `04-work-orders.md` (`is_olustur`/`is_guncelle` field), `01-platform-api.md` (whitelist field), `06-manager-app.md` (forms, detail). Same commit as code.
- [ ] Run all three test suites (`node --test "apps-script/test/*.test.js"`, `node --test "test/*.test.js"`, `cd finans && npm test`).
