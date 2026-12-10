# Driver settings Implementation Plan

**Goal:** Drivers change their own photo, phone and code in the app.
**Spec:** `docs/superpowers/specs/2026-12-09-sofor-ayarlar-design.md`
**Constraints:** root `CLAUDE.md` hard rules; codes, tokens and phone numbers are never logged; UI per `docs/features/11-ui-guidelines.md`; all visible text Turkish.

## Task 1: Backend (`apps-script/SoforAyarlar.gs`)
- `Soforler` gets `foto` as the last column.
- Driver-only actions: `ayarlarim` (GET → `ad, telefon, foto`), `ayar_telefon`, `ayar_foto`, `ayar_kod` (POST through `yaziEylemi_`).
- `sofor_profilleri` returns `ad` and, if valid, `foto`.
- Tests (appended to `apps-script/test/sofor-girisi.test.js`): own data only; manager refused; phone stored as text and validated; photo validated by type and size; wrong current code counts; no values in `Kayitlar`.

## Task 2: Frontend
- `SoforGiris.avatarEkle(kap, ad, foto)`: uploaded photo → `img/soforler/<slug>.webp` → initial.
- `web/js/sofor-ayarlar.js` (`SoforAyarlar.ustGuncelle(ad)`, `SoforAyarlar.ac()`): header menu and settings screen, direct `Api.post` (never queued: a code must not be stored).
- Tests (`test/sofor-ayarlar.test.js`): phone cannot be saved before it loaded; mismatched new codes are not sent; saves send the right payload; offline message.

## Task 3: Docs, cache version, deploy
