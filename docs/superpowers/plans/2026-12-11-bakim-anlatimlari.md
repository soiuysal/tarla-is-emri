# Illustrated Maintenance Instructions Implementation Plan

**Goal:** "Nasıl yapılır?" page per maintenance plan item, with Turkish text and manual figures.

**Spec:** `docs/superpowers/specs/2026-12-11-bakim-anlatimlari-design.md`. Execution: in one session, test first.

## Global Constraints
- Root `CLAUDE.md` hard rules; actions manager only, GET; no Drive ids sent to the client; nothing cached on the device.
- No manual text, figures or ids in the repo.

## Review Focus
- A plan without instructions shows no button; asking for it returns `anlatim_yok`.
- An image number outside the list returns `resim_yok` and reads no Drive file.
- A missing or deleted Drive file leaves the text readable and says the picture could not be loaded.

## Tasks
1. **Server** (`Sabitler.gs`, `EylemMakineOku.gs`, `Api.gs`, `apps-script/test/anlatim.test.js`): tab `Bakim_Anlatimlari` [`plan_id`, `gerekenler`, `adimlar`, `dikkat`, `sayfalar`, `resimler`]; `resimler` is one `fileId|caption` per line. `bakim_anlatim{plan_id}` → `{ok, bakim_adi, gerekenler[], adimlar[], dikkat[], sayfalar, resimler[caption]}`; `bakim_resim{plan_id, no}` → `{ok, veri}` (data URL). `anlatim: true|false` on `makine_detay.planlar` and `makine_listesi.yaklasanlar`.
2. **Screen** (`web/js/yonetici-makineler.js`, `css/style.css`, `sw.js` bump, `test/yonetici-makineler.test.js`): button "Nasıl yapılır?" in Bakım planı and Bakım tab; page with Gerekenler / Adımlar / Dikkat / figures / Kaynak.
3. **Content** (Sheet and Drive only): crop figures, upload, write one row per MF 5455 item (P0001–P0008, P0017–P0025), re-read and check.
4. **Docs**: 12-machinery, 01 §1.5, 02 data model.
