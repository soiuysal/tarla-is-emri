# Multi-parcel cadastre Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A field's "Kadastro kaydı" section holds a list of parcels, each with a "Tapunun tamamı" checkbox, plus "+ Parsel ekle" and "Parseli sil".

**Architecture:** `tarla_kadastro` loses `unique(tarla_id)` and gains a delete grant (migration 037). `tarla-veri.js` returns `parseller` (array) instead of `kadastro` and saves updates/inserts per row. `tarla-detay-urun.js` draws one form per parcel; pure helpers live on `TarlaDetayUrun` so node tests can call them.

**Tech Stack:** Vanilla JS (classic scripts), Supabase JS client, PGlite tests.

**Spec:** `docs/superpowers/specs/2026-12-22-coklu-parsel-design.md`

## Global Constraints
- Visible text Turkish, identifiers ASCII; touch targets ≥48 px; colours from `:root` variables.
- Manager-only code; nothing new in `index.html`/driver bundle; no word "supabase"/"finans" in driver files.
- Migrations append-only; applying 037 to the live project only after the owner confirms.
- `pafta`, `belge_baglantisi` columns stay; only the form drops them.

## Review Focus
- Field with no database parcel but Sheet ada/parsel: one form prefilled, saving inserts one row.
- Field with nothing at all: one empty form; "Kaydet" with empty ada and parsel on a new form is refused with a message.
- Tapu typed with comma ("7515,22") in a number input: browsers give "" for invalid; keep the existing `type=number` behaviour, checkbox mirrors the parsed number.
- Checkbox checked but tapu empty: kullanılan saved as null (not 0).
- Deleting the only saved parcel leaves the section with one empty form, not an error.

---

### Task 1: Migration 037 — many parcels per field, deletable

**Files:**
- Create: `finans/supabase/migrations/037_coklu_parsel.sql`
- Create: `finans/test/tarlalar/037_coklu_parsel.test.mjs`
- Modify: `finans/test/008_tarla_detay.test.mjs` (the "tarla basina tek kadastro" assertion now applies only with `sonGoc: 34`)

- [ ] Test `iki parsel ayni tarlaya eklenir ve biri silinir`: manager inserts two rows for one tarla (ada 143 parsel 36 / 37), count = 2; `delete from tarla_kadastro where parsel = '37'` → count 1. Other user's insert/delete rejected or no-op.
- [ ] Run `cd finans && npm test`; expect the new test to FAIL on the unique error.
- [ ] Migration: drop the `tarla_kadastro_tarla_id_key` constraint, `create index tarla_kadastro_tarla_idx on tarla_kadastro (tarla_id)`, `grant delete on tarla_kadastro to authenticated`.
- [ ] Run `npm test`; all pass. Commit.

### Task 2: Data layer — parcel list

**Files:** Modify `web/js/tarlalar/tarla-veri.js`

**Produces:**
- `detayGetir(tarla)` → `{ ..., parseller: Array<row> }` ordered by `id` (replaces `kadastro`). Empty array when no row.
- `parselleriKaydet(tarla, parseller: Array<{id?: number, ...alanlar}>) → Promise`: rows with `id` → `update(...).eq('id', id)`; without → `insert({tarla_id, ...})`; sequential.
- `parselSil(parselId: number) → Promise` (`delete().eq('id', id)`).
- `kadastroKaydet` removed from the public object.

- [ ] Implement; `node --test "test/*.test.js"` still passes (script load test). Commit with Task 3.

### Task 3: Parcel list UI + helpers

**Files:** Modify `web/js/tarlalar/tarla-detay-urun.js`, `web/js/tarlalar/tarla-detay.js` (`KADASTRO` without pafta/belge; `kadastroOzeti(parseller)`), `web/js/tarlalar/tarla-detay-kisiler.js` (tapu = `TarlaDetayUrun.toplamTapu(parseller)`), `web/css/tarlalar-yonetici.css`; Test: `test/coklu-parsel.test.js`

**Produces (static on `TarlaDetayUrun`):**
- `tamamiMi(parsel) → boolean`: true when both areas are numbers and `|tapu − kullanilan| < 1`.
- `toplamTapu(parseller) → number` (sum of numeric `tapu_alani_m2`, 0 if none).
- `parselOzeti(parseller, hissedarSayisi) → string`: 0 → "Bilgi girilmemiş"; 1 → today's format ("Keşanoğlu Mah. · Evreşe · Gelibolu · Ada 143 · Parsel 36"); n>1 → "2 parsel · 143/36, 143/37 · toplam 12,3 da" (kullanılan sum, one decimal, Turkish comma); `· N hissedar` appended when N>0.

- [ ] Tests: `tamamiMi({tapu_alani_m2: 7515.22, kullanilan_alan_m2: 7515}) === true`; `(28669, 7166) === false`; `(null, null) === false`. `toplamTapu([{tapu_alani_m2: 100}, {tapu_alani_m2: null}, {tapu_alani_m2: '50.5'}]) === 150.5`. `parselOzeti` three cases above incl. "toplam 12,3 da" from 7515 + 4785 m².
- [ ] Run, expect FAIL; implement helpers; run, PASS.
- [ ] `kadastroCiz`: forms from `detay.parseller` (or one from `sheetKadastro`/empty); per form fields İlçe, Köy, Mahalle, Ada, Parsel, Tapu cinsi, Hisseli mi?, Not, Tapu alanı, Kullanılan alan + checkbox "Tapunun tamamı" (checked → kullanılan disabled and mirrors tapu on input). Header "Parsel N" only when >1 form; "Parseli sil" on each form when >1 form or the form is saved (`Arayuz.onayAc` confirm → `parselSil` via `B.kaydet`; unsaved form just removed). "+ Parsel ekle" copies ilçe/köy/mahalle from form 1, checkbox checked. "Kaydet": a form with neither ada nor parsel and no id is refused with toast "Yeni parselde ada ve parsel yaz."; then `parselleriKaydet`. Hissedarlar toggle unchanged.
- [ ] Browser check on `web-yerel` manager screen: summary, checkbox, add, delete-unsaved. Commit.

### Task 4: Docs and finish
- [ ] `docs/features/03-fields.md` §3.4: parcels list, checkbox rule, delete, shareholder autofill from total tapu. `docs/roadmap.md` if it lists the cadastre. Bump `ONBELLEK_ADI` only if a precached file changed (`web/sw.js`).
- [ ] All three test suites pass. Commit. Ask owner before applying 037 live and pushing.
