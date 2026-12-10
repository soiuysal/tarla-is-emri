# Faaliyet Arşivi Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (native, in-session) to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Season-by-season view of finished work, a flat CSV download, and manager marking of start/completion on behalf of a driver.

**Architecture:** One new manager action (`is_isaretle`) and two derived fields in `durum` (`tumu=1`). Pure archive logic in a new `web/js/arsiv-yardimci.js` with unit tests; UI hooks into the existing Faaliyetler tab.

**Tech Stack:** Apps Script (V8), vanilla JS, `node --test`.

**Spec:** `docs/superpowers/specs/2026-12-09-faaliyet-arsivi-design.md`

**Precondition:** branch `faaliyet-haritasi` (another session) is committed and in `main`. It rewrites `yonetici-faaliyet.js`; read the merged file before Task 4.

## Global Constraints
- Manager only; drivers receive no new field. New admin scripts are loaded with `betikYukle`, never in `index.html` or `sw.js` precache.
- No money, rent, owner or tenure data. No new Sheet column.
- Writes go through `yaziEylemi_` (lock + `istemci_islem_id` dedupe). Responses `{ok, hata?}`.
- UI text Turkish; follow "UI principles" in `web/CLAUDE.md`.
- Season = 1 Sep – 31 Aug, named by both years ("2026–27").
- Bump `ONBELLEK_ADI` when a precached file changes.

## Review Focus
1. Completion date earlier than the recorded start day → rejected, nothing written.
2. Marking "today" with no time before noon → time must not be in the future.
3. Driver's late queued "başla"/"yarım" on a completed job → job stays completed.
4. Driver must not be able to undo a manager entry, even within 30 minutes.
5. Notes with `;`, quotes, line breaks or a leading `=` → CSV stays one row per job and runs no formula.

---

### Task 1: `is_isaretle` and safe late driver actions

**Files:** Create `apps-script/EylemIsIsaretle.gs`. Modify `apps-script/EylemYazma.gs` (switch case, `baslaIsle_`, `yarimIsle_`, `geriAlIsle_`), `apps-script/Api.gs` (`is_isaretle: ['yonetici']`, `'POST'`). Test `apps-script/test/duman.test.js` (add a `Soforler` tab to `kur()`: `Hakkı` aktif `Evet`, `Eski Soför` aktif `Hayır`).

**Interfaces:**
- Consumes: `isEmirleriniSec_(params)`, `gecerliGun_`, `kayitEkle_`.
- Produces: `isIsaretleIsle_(params, kimlik)` with `{ is_idler | is_id, durum: 'Başlandı'|'Tamamlandı', sofor, tarih: 'yyyy-MM-dd', saat?: 'HH:mm', istemci_islem_id }` → `{ ok: true, adet, atlanan }` or `{ ok: false, hata }` (`islem_id_gerekli`, `durum_gecersiz`, `sofor_gecersiz`, `tarih_gecersiz`, `saat_gecersiz`, `baslamadan_once`, `uygun_is_yok`, plus `isEmirleriniSec_` errors). `aktifSoforAdlari_()` → `string[]`.
- `Kayitlar`: `eylem` = `yonetici_basla` | `yonetici_tamamla`, `sofor` = the driver marked for; `deger` for `yonetici_tamamla` = previous `ilerleme_yuzde` (as `tamamla`).

- [ ] **Step 1: Failing tests**
  - `is_isaretle: yonetici sofor adina tamamlar`: mark `['IE-0001','IE-0002']` `Tamamlandı`, `Hakkı`, `2026-01-05` → `{ok:true, adet:1, atlanan:1}`; IE-0001 `durum` `Tamamlandı`, `ilerleme_yuzde` 100, `tamamlayan` `Hakkı`, `tamamlanma_zamani` noon of that day; `Kayitlar` row `yonetici_tamamla` / `Hakkı`.
  - `is_isaretle: gecersiz istek hic yazmaz`: `durum:'İptal'` → `durum_gecersiz`; `sofor:'Eski Soför'` → `sofor_gecersiz`; `tarih:'2999-01-01'` → `tarih_gecersiz`; `saat:'25:00'` → `saat_gecersiz`; after `Başlandı` on `2026-01-05`, `Tamamlandı` on `2026-01-04` → `baslamadan_once`.
  - `is_isaretle: bugun saatsiz isaretleme gelecege yazmaz`: written time `<= Date.now()`.
  - `tamamlanan ise gec gelen basla/yarim dokunmaz`: both return `ok` with `zatenTamam:true`; `durum` unchanged.
  - `geri_al: sofor yonetici kaydini geri alamaz, yonetici alir`: driver `Hakkı` → `yetkisiz`; manager → `Yapılacak`, `tamamlayan`/`tamamlanma_zamani` empty; undo of `yonetici_basla` also clears `baslayanlar` and `baslama_zamani`.
- [ ] **Step 2:** `node --test "apps-script/test/*.test.js"` → new tests FAIL, old pass.
- [ ] **Step 3:** Implement. `Başlandı` only from `Yapılacak` (sets `baslayanlar` = driver, `baslama_zamani`); `Tamamlandı` from `Yapılacak`/`Başlandı`/`Yarım kaldı`. All rows validated before any write. No e-mail. Empty `saat` = 12:00, capped at now.
- [ ] **Step 4:** Tests pass.
- [ ] **Step 5:** Commit `Yonetici: sofor adina basladi/tamamlandi isaretleme (sunucu)`.

### Task 2: Read side

**Files:** Modify `apps-script/EylemDurum.gs`, `EylemIsOlustur.gs` (`eylemIsSecenekleri_`), `EylemIsGuncelle.gs` (next to `isGruplari_`). Test `duman.test.js`.

**Interfaces:**
- Produces: with `tumu=1` (manager) every job also has `baslama_kaynagi` and `tamamlama_kaynagi`: `'yonetici'` | `'sofor'` | `''`, from `isKaynaklari_()` (replay `Kayitlar` in order, `geri_al` clears). `is_secenekleri` adds `soforler: string[]` (active names only).

- [ ] **Step 1: Failing tests**: driver `basla` then manager completion → `['sofor','yonetici']`; after manager `geri_al` → `tamamlama_kaynagi` `''`; driver `durum` response has neither key; `soforler` equals `['Hakkı']` and the response contains no token or phone.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `Yonetici: faaliyet kayit kaynagi ve sofor listesi`.

### Task 3: Pure archive logic

**Files:** Create `web/js/arsiv-yardimci.js` (global `ArsivYardimci`, `module.exports` like `olcum.js`), `test/arsiv-yardimci.test.js`.

**Interfaces:**
- `sezonYili(is)` → end year of the season from `tamamlanma_zamani || planlanan_tarih`, or `null`.
- `sezonEtiketi(yil)` → `'2026–27'` for 2027.
- `soforDagilimi(isler)` → `[{ sofor, adet, alan }]`, largest area first; empty `tamamlayan` → `'Belirtilmemiş'`.
- `csv(isler, tarlaAdi)` → string; `tarlaAdi(tarla_id)` → name. BOM, `;`, `\r\n`, decimal comma, header: `İş no;Grup no;Durum;Tarla no;Tarla;İş türü;Alt tür;Alan (da);Planlanan başlangıç;Planlanan bitiş;Girdi 1;Doz 1;Birim 1;Toplam 1;Girdi 2;Doz 2;Birim 2;Toplam 2;Girdi 3;Doz 3;Birim 3;Toplam 3;Başlayanlar;Başlama zamanı;Başlama kaynağı;Tamamlayan;Tamamlanma zamanı;Tamamlama kaynağı;Plan notu;Şoför notu`.

- [ ] **Step 1: Failing tests**: `sezonYili` of `2026-08-31` → 2026, `2026-09-01` → 2027, completion wins over planned, no dates → `null`; `soforDagilimi` sums and orders; `csv` starts with `﻿`, `12.5` → `12,5`, `a;"b"\nc` is quoted with doubled quotes, `=1+1` → `'=1+1`, line count = jobs + 1 (quoted breaks excluded), source `yonetici` → `yönetici`, `sofor` → `şoför`.
- [ ] **Step 2:** `node --test "test/*.test.js"` → FAIL. **Step 3:** Implement. **Step 4:** PASS.
- [ ] **Step 5:** Commit `Arsiv: sezon, dagilim ve dokum yardimcilari`.

### Task 4: Faaliyetler tab UI

**Files:** Modify `web/js/yonetici-faaliyet.js`, `web/js/app.js` (load the two new scripts), `web/js/arayuz.js` (history labels), `web/css/style.css`, `web/sw.js`. Create `web/js/yonetici-isaretle.js` (`IsIsaretle.ac({ isler, adlar, toast, bitti })`, same shape as `IsDuzenle.ac`).

**Interfaces:** Consumes Tasks 1–3.

- [ ] **Step 1:** Season `<select>` shown only on Tamamlanan and İptal, default current season; counts on those two chips follow it.
- [ ] **Step 2:** Finished group header: driver line, e.g. `Hakkı 5 tarla · 62 da`. Opened job: `Başlama` / `Bitiş` with date, time, name, and `yönetici girdi` when so.
- [ ] **Step 3:** `Excel'e indir` button → file `faaliyetler-2026-27.csv` (selected season for finished jobs; open jobs always included; job-type filter applied).
- [ ] **Step 4:** `Başladı işaretle` / `Tamamlandı işaretle` on a job and on checked group members; form: driver, date (default today, max today), optional time; `Geri al` on manager-entered jobs.
- [ ] **Step 5:** History labels `yonetici_basla: 'başlattı (yönetici girdi)'`, `yonetici_tamamla: 'tamamladı (yönetici girdi)'`.
- [ ] **Step 6:** Browser check at 375 px with mock data: no horizontal overflow, targets ≥40 px, download content correct; run all three test suites.
- [ ] **Step 7:** Commit `Yonetici: faaliyet arsivi`.

### Task 5: Docs and release
- [ ] Update `docs/features/04-work-orders.md` (4.3–4.5) and `06-manager-app.md` §6.4 with the lasting rules; commit.
- [ ] Ask the owner before publishing (site push and `clasp deploy` to the existing deployment).
