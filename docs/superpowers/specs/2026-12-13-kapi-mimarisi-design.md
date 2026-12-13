# Door architecture: door map, door folders, crossroads split

Agreed with the owner on 2026-12-13. Status: design, awaiting the owner's approval.

## Why
- The app will grow (more roles, more modules, later other farms). Work on one feature should need to open only that feature's files: fewer tokens per change, fewer clashes between parallel sessions.
- The owner's picture: every main heading is a **door** (kapı); inside a door are smaller doors; you enter only the door you need.
- Today the docs are split per feature (`docs/features/01…12`), but the code is split per layer: 39 `.gs` files in one flat `apps-script/`, 35 files in one flat `web/js/`. A feature such as Makineler is spread over ~10 files that must be searched for.
- Three crossroads files take part in nearly every change: `web/js/app.js` (981 lines, ~400 of them manager code inside the driver bundle), `web/js/arayuz.js` (768), `web/css/style.css` (1,399, everyone's styles). Each is ~10–13k tokens to read.
- A new backend action is registered in four places in two files (`Api.gs` `EYLEM_ROLLER`, `EYLEM_YONTEM`, the read `switch`; `EylemYazma.gs` write `switch`).

## Goals
- A door map: every door lists its backend files, frontend files, styles, tests, actions and doc in one place.
- Code physically grouped by door: `apps-script/<kapi>/`, `web/js/<kapi>/`, `web/css/<kapi>.css`.
- No source file over 400 lines (target ≤300); enforced by a test.
- One action table per door; a new action is one entry in its own door.
- Driver bundle holds no manager code or manager styles.
- Lasting rules so every future feature is built as a door.

## Non-goals (this project)
- No behaviour or UI change. Every screen, API response and Sheet write stays identical.
- Roles and permissions (agronomist, accountant): next project, needed in the pilot; this one prepares the action table for it.
- Supabase migration (hybrid: Sheet and Supabase side by side, later database only): planned separately. The "change stamp" idea for `durum` polling is left to that plan.
- No framework, bundler or build step. No new services.
- Tests stay in `test/`, `apps-script/test/`, `finans/test/`; only their paths change.

## Anti-goals (failure even if it "works")
- A privacy test that silently stops checking moved files (both `finans/test/gizlilik.test.mjs` and `apps-script/test/sahte-sheet.js` `ortamKur` read only the top folder today).
- Drivers hit by a broken deploy during the pilot.
- `API_URL` changing (a new Apps Script deployment).
- Files moved twice (first into folders, then split elsewhere).

## Constraints
- Apps Script has one global namespace; `clasp` pushes subfolders (`skipSubdirectories: false`), file names become `tarlalar/EylemTarlalar`. Files run in push order, so no file may use another file's globals at load time (only inside functions).
- `web/sw.js` must stay at `web/` (service worker scope). `hava.html`, `finans.html`, `index.html` stay at `web/`.
- Bump `ONBELLEK_ADI` in `web/sw.js` whenever a precached file changes or moves.
- Driver files must not contain "finans" or "supabase".
- Pushing `web/**` to `main` deploys to drivers at once.

## Approaches
- **A. Everything at once** (move, split, register in one change): fastest on paper; one huge diff, hard to verify, clashes with any other session. Rejected.
- **B. Doc-only door map, code untouched**: cheap, but tokens and bundle stay the same; the map drifts from the code. Rejected.
- **C. Staged (chosen by the owner)**: door map first, then safety nets, then backend, then frontend move, then crossroads split. Each stage is its own commit with all tests green; deploy only after the last browser check.

## The doors
| Door | Doc | Backend `apps-script/…` | Frontend `web/js/…` |
|---|---|---|---|
| `platform` | 01, 08 | `Api.gs`, `Auth.gs`, `Yardimci.gs`, write pipeline (`yaziEylemi_` out of `EylemYazma.gs`) | `config`, `oturum`, `depo`, `api`, `kuyruk` |
| `veri` | 02 | `Sabitler`, `Kurulum`, `Menu`, `IceAktarGirdiler` | – |
| `tarlalar` | 03 | `EylemTarlalar`, `EylemTarlaEkle`, `EylemTarlaDuzenle`, `EylemTarlaGuncelle`, `Geometri`, `TarlaKaynak`, `TarlaKimlik`, `IceAktarTarlalar`, `MahsulYenile` | `harita`, `tarla-ciz`, `olcum`, `tarla-veri`, `tarla-detay` |
| `isler` | 04 | `EylemDurum`, `EylemIsOlustur`, `EylemIsGuncelle`, `EylemIsIsaretle`, `EylemTarlaIsleri`, `EylemGecmis`, `IsEmirleriOnEdit`, `Ozet`, `EylemOzet`, `GunSonuRaporu/Sablon/Gorsel`, `TamamlamaHavasi`, driver job actions (basla, yarim, tamamla, geri_al, not_ekle out of `EylemYazma.gs`) | `yonetici-faaliyet`, `arsiv-yardimci`, `yonetici-secim`, `yonetici-duzenle`, `yonetici-isaretle` |
| `kullanicilar` | 05 (login), 01 | `Soforler`, `SoforAyarlar` | `sofor-giris`, `sofor-ayarlar`, `yonetici-soforler` |
| `konum` | 07 | `konumIsle_` (out of `EylemYazma.gs`) | `konum` |
| `hava` | 10 | – | `hava-yardimci`, `hava-getir`, `hava-widget`, `hava` |
| `makineler` | 12 | `Makine`, `EylemMakineOku`, `EylemMakineYaz`, `BakimDurumu`, `IsMakine`, `EylemSoforMakine` | `makine-secim`, `makine-yardimci`, `sofor-makineler`, `yonetici-makineler` |
| `arayuz` | 11 | – | generic parts of `arayuz.js` (formats, icons, toast, confirm, banners) |
| `uygulama` | 05, 06 | – | `kabuk`, `yonetici-menu`, and `app.js` split into start-up, driver home, manager home |
| `finans` | 09 | `YedekFinans` | `finans/` (unchanged) |

`kullanicilar` is named for the coming roles project: users, roles and permissions will live there.

## How it is built (decided)
1. **Door map in the docs.** Root `CLAUDE.md` feature index gains a "Folders" column (stays ≤100 lines). Each `docs/features/NN-*.md` gets a short "Files" part at the top: backend, frontend, styles, tests, actions. `docs/features/README.md` gains the rules below. `web/CLAUDE.md` and `apps-script/CLAUDE.md` get the new paths and load order.
2. **Safety nets before any move.** Privacy test and smoke-test loader read folders recursively (privacy test still excludes `web/js/finans/` from driver files and keeps its manager-bridge list); a test loads all `.gs` files in reverse order to prove load order does not matter; a size test fails on any `.js`/`.gs`/`.css` source over 400 lines, excluding `vendor/`, `test/`, `node_modules/`, with a short allow-list for files not yet split that shrinks to empty by the end.
3. **Backend action table.** Each door has one function `<kapi>Eylemleri_()` returning `{ action: { roller, yontem, yazar, isle } }`. `Api.gs` merges the door functions at request time (no load-order dependence), checks method and role, sends `yazar: true` actions through `yaziEylemi_` (lock, dedupe, `Kayitlar` unchanged) and calls `isle` directly otherwise. The two sign-in actions are marked as needing no token. `EYLEM_ROLLER`, `EYLEM_YONTEM` and both `switch` blocks disappear. Responses, error codes and roles stay byte-identical (existing API tests prove it).
4. **Backend move** into door folders; `EylemYazma.gs` splits into the pipeline (platform), driver job actions (isler) and location (konum). No deploy yet (see step 8).
5. **Frontend move** into `web/js/<kapi>/`; update `index.html`, `sw.js` list (+ cache bump), lazy-load paths in `app.js`, test paths.
6. **Crossroads split.**
   - `app.js` → `uygulama/baslat.js` (role from URL, start-up, `betikYukle`, new `stilYukle`), `uygulama/sofor-ana.js`, `uygulama/yonetici-ana.js` (lazy, manager only). Shared state lives on one object the parts share.
   - `arayuz.js` → generic parts stay in `arayuz/`; screen parts move to their door (driver card and lists to `isler`/`uygulama`, location buttons to `konum`, manager card and summary to a lazy manager file). Each part adds to the same `Arayuz` global, so callers do not change.
   - `style.css` → `css/ortak.css` + one file per door; manager-only styles load lazily with their scripts.
7. **Big single-door files** over 400 lines (`yonetici-makineler`, `tarla-detay`, `yonetici-faaliyet`) split into screen parts inside their door; the size-test allow-list ends empty.
8. **Check and deploy.** All three test suites green; browser check in local preview of driver (`?s=sofor`) and manager (`?y=`) main paths (login, map, field card, İşler, Makineler, field detail, weather, offline banner, finance page opens). The main app has no mock mode, so this runs read-only against the live backend: the owner signs in or opens the manager link in the preview pane; no write buttons are pressed. Then merge to `main`, `clasp push` + `clasp deploy -i <existing id>` from the main checkout with the owner one step at a time (the API contract is unchanged, so backend and frontend may go live in either order), then push `main`.

Work happens on a separate branch; `main` gets one merge after step 8. Each step is its own commit with green tests. File references in `docs/features/*.md` and folder `CLAUDE.md`s are updated in the same commit as the move that changes them.

## Lasting rules (go into `docs/features/README.md` and folder `CLAUDE.md`s)
- A new feature is a new door: own backend folder, frontend folder, style file, action table, feature doc with a "Files" part, row in the root index.
- Files: target ≤300 lines, hard limit 400 (test). Split by screen or by job, not by size alone.
- Business rules live in the backend; the frontend shows and collects. The backend works with no frontend at all.
- Manager-only code and styles load on demand, never in `index.html` or the `sw.js` list.
- A door uses other doors only through their global (`Api`, `Arayuz`, …) or backend functions, never through their private helpers (`_` suffix in another door is allowed only for `platform` and `veri`).

## Left to the builder
- Exact names of the split files and of the shared-state object.
- Where a helper with two possible doors lands (e.g. `sayfaSatirlari_` to `platform`).
- Commit granularity within a step.

## Risks
- Hidden load-time cross-file use in `.gs`: caught by the reverse-order test before the move.
- A missed path in `sw.js` or a lazy loader: caught by the browser check; network-first service worker means a fix reaches phones on the next online open.
- Parallel sessions editing moved files: the owner pauses other code sessions during steps 4–7.
