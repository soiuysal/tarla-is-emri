# apps-script/ — backend rules

Container-bound Apps Script (V8) on the "Tarım Operasyon" Sheet, managed with `clasp`. Docs: `docs/features/01-platform-api.md`, `02-data-model.md`, `03-fields.md`, `04-work-orders.md`.

## Conventions
- Code lives in door folders (`platform/`, `veri/`, `tarlalar/`, `isler/`, `kullanicilar/`, `konum/`, `makineler/`, `finans/`); a new file goes in its door. `clasp` pushes subfolders as `door/File`.
- All `.gs` files share one global namespace; there are no imports. Private helpers end with `_`.
- Find tabs and columns via `SEKME` / `BASLIKLAR` (`veri/Sabitler.gs`) + `indexOf`. Never hard-code column letters. New columns go at the **end** of a tab and of `BASLIKLAR`.
- Read tabs with `sayfaSatirlari_`; do not add another `getLastRow` loop.
- Every write action goes through `yaziEylemi_` (`platform/YazmaHatti.gs`): script lock, `istemci_islem_id` dedupe, `Kayitlar` entry.
- A new action is one entry in its door's `<door>Eylemleri_()` (`<door>/Eylemler.gs`): `roller`, `yontem`, `yazar`, `isle`. A new door adds one line to `eylemTablosu_` (`platform/Api.gs`). Snapshot test: `test/eylem-tablosu.test.js`.
- Responses: `{ok, hata?}` only, built field by field from the whitelist (01 §1.5). Never return a raw row. Manager-only fields only under `kimlik.rol === 'yonetici'`.
- Dates: noon in the script timezone; "today" = Europe/Istanbul.
- User text written to cells passes through `duzMetin_`.

## Never
- Open "2027 Mahsul Planı" for writing, or read its forbidden tabs/columns (02 §2.1).
- Put file IDs, tokens, e-mails or keys in code. Use `PropertiesService` (`MAHSUL_PLANI_ID`, `GEOJSON_ID`, `TARIM_KLASOR_ID`, `YONETICI_TOKEN`, `SUPABASE_URL`, `SUPABASE_SERVICE_KEY`).
- Log tokens, codes or request bodies.

## Test & deploy
- `node --test "apps-script/test/*.test.js"` (from repo root; a bare folder path fails on Node 24). `yukle.js` loads listed `.gs` files into a `vm`; `duman.test.js` runs all `.gs` against a fake in-memory Sheet. Add a test for every new action.
- Deploy: `cd apps-script && clasp push`, then `clasp deploy -i <existing deploymentId>`. Never create a new deployment: `API_URL` must not change. Explain each step to the owner in Turkish.
- When a finance table is added, update `YEDEK_TABLOLARI_` in `finans/YedekFinans.gs`.
- Record place (15): a changed or new write action needs its twin `isletme.e_<action>` (new migration) and a step in the parity tests of `finans/test/isletme/`, until the Sheet is closed. Code that writes the Sheet outside `yaziEylemi_` first asks `kayitSheetteMi_()`.
- Supabase read copy (13): a new write action goes in `AYNA_EYLEM_SEKMELERI` or `AYNA_ETKISIZ_EYLEMLER` (`ayna/AynaItme.gs`, test `ayna-eylem-kapsami`). A field added to the `durum`/`tarlalar` response also needs a new migration updating `api.durum`/`api.tarlalar` and its column in `AYNA_SEKMELERI` (parity: `finans/test/ayna-esitlik.test.mjs`).
