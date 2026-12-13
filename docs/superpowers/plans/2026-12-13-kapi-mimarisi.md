# Door Architecture Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Group the code into doors (feature folders), split the crossroads files, give each backend door its own action table, with zero behaviour change.

**Architecture:** Files move with `git mv` into `apps-script/<kapi>/` and `web/js/<kapi>/`. Safety-net tests land first, so a move that silently drops coverage fails. Backend dispatch becomes one table per door, merged at request time. `app.js`, `arayuz.js` and `style.css` split into door files; manager parts load on demand.

**Tech Stack:** Google Apps Script V8 (`clasp`), vanilla JS PWA with no build step, `node --test`.

**Spec:** `docs/superpowers/specs/2026-12-13-kapi-mimarisi-design.md` (door table, rules, risks). Read it first.

## Global Constraints
- No behaviour or UI change: same screens, same API responses, error codes and Sheet writes.
- No framework, bundler, build step or new service.
- File limit: target ≤300 lines, hard limit 400 for `.js`/`.gs`/`.css` sources (not `vendor/`, `node_modules/`, tests).
- Driver files never contain "finans" or "supabase"; manager-only code and styles never appear in `web/index.html` or the `web/sw.js` list.
- Bump `ONBELLEK_ADI` in `web/sw.js` whenever a precached file changes or moves.
- No `.gs` file may use another file's globals at load time (only inside functions).
- `web/sw.js`, `web/index.html`, `web/hava.html`, `web/finans.html` stay in `web/`. `web/js/finans/` is not touched.
- Work on a separate branch (`superpowers:using-git-worktrees`). Nothing is pushed to `main`, and nothing is `clasp push`ed before Task 12.
- Doc file references (`docs/features/*.md`, folder `CLAUDE.md`s) are updated in the same commit as the move that changes them.
- Commit messages in the repo's style (Turkish, ASCII), ending with the attribution line.
- All three suites green after every task: `node --test "apps-script/test/*.test.js"`, `node --test "test/*.test.js"`, `cd finans && npm test`.

## Review Focus
1. A driver opens the app after the update (online, or offline with the old service worker): it opens as the old or the new version, never blank. Pinned by `test/paket-butunlugu.test.js` (every `index.html`/`hava.html` script exists and is in the `sw.js` list), Task 2.
2. A function a driver screen calls has moved into a lazily loaded manager file: the driver screen breaks only at runtime. Pinned by `test/paket-butunlugu.test.js`: every `Arayuz.x` / `Uygulama.x` used in a driver-bundle file is defined after loading only the driver bundle, Task 2.
3. Production loads `.gs` files in a different order than the tests. Pinned by `apps-script/test/yukleme-sirasi.test.js`, Task 2.
4. A phone with queued offline actions from the old version replays them after the update. Action names must not change: pinned by the snapshot in `apps-script/test/eylem-tablosu.test.js`, Task 4.
5. The manager screen briefly shows unstyled while manager CSS is still loading. `stilYukle` resolves on `load` and the manager start waits for it; checked in the browser, Task 8 and Task 12.

---

### Task 1: Door map in the docs

**Files:**
- Modify: `CLAUDE.md`, `docs/features/README.md`, `docs/features/01…12-*.md`, `apps-script/CLAUDE.md`, `web/CLAUDE.md`

- [ ] **Step 1:** In root `CLAUDE.md`, add a "Door" column to the feature index table with the door names from the spec's door table (`platform`, `veri`, `tarlalar`, `isler`, `kullanicilar`, `konum`, `hava`, `makineler`, `arayuz`, `uygulama`, `finans`). Add one line above the table: "Code lives in door folders `apps-script/<door>/`, `web/js/<door>/`, `web/css/<door>.css`". The file must stay ≤100 lines (`wc -l CLAUDE.md`).
- [ ] **Step 2:** At the top of each `docs/features/NN-*.md`, add a "Files" part (≤8 bullets): door name, backend files, frontend files, styles, tests, actions. Use **today's** paths; later tasks rewrite them.
- [ ] **Step 3:** Add the spec's "Lasting rules" to `docs/features/README.md` as a "Doors" section.
- [ ] **Step 4:** Commit: `Kapi haritasi: ozellik dizinine kapi sutunu, her dokumana Dosyalar bolumu, kapi kurallari`.

### Task 2: Safety nets

**Files:**
- Modify: `finans/test/gizlilik.test.mjs`, `apps-script/test/sahte-sheet.js`
- Create: `apps-script/test/yukleme-sirasi.test.js`, `test/boyut.test.js`, `test/paket-butunlugu.test.js`

**Interfaces:**
- Produces: `ortamKur(secenek?: { sira?: 'ters' })` in `sahte-sheet.js`. It loads `.gs` files recursively under `apps-script/`, skipping `test/` and `node_modules/`, sorted by path, reversed when `sira === 'ters'`.
- Produces: `IZINLI` array in `test/boyut.test.js` (oversized files not yet split).

- [ ] **Step 1:** `gizlilik.test.mjs`: build `SOFOR_DOSYALARI` from `web/js/**` recursively, excluding `web/js/finans/`. Add an assertion that the list still contains `web/js/app.js` and at least 15 files.
- [ ] **Step 2:** `sahte-sheet.js` `ortamKur`: recursive loading as described in Interfaces. Run the backend suite: PASS, unchanged.
- [ ] **Step 3:** Write `yukleme-sirasi.test.js`. Test `'gs dosyalari ters sirada yuklenince de API calisir'`: call `ortamKur({ sira: 'ters' })`, set up the tabs the way `duman.test.js` does for its `tarlalar` request, call `doGet` with the manager token, and assert `ok === true`. Run it: PASS. If it fails, a file uses another file's globals at load time: move that use inside a function, then rerun.
- [ ] **Step 4:** Write `boyut.test.js`. Walk `web/js`, `web/css`, `apps-script` (skip `vendor`, `node_modules`, `test`, `finans` under `web/js`). Test `'kaynak dosyalari 400 satiri gecmez'`: every file over 400 lines is in `IZINLI`. Test `'IZINLI listesinde gereksiz dosya yok'`: every file in `IZINLI` is still over 400 lines. Initial `IZINLI`: `web/js/app.js`, `web/js/arayuz.js`, `web/js/yonetici-makineler.js`, `web/js/tarla-detay.js`, `web/js/yonetici-faaliyet.js`, `web/css/style.css`.
- [ ] **Step 5:** Write `paket-butunlugu.test.js`.
  - Test `'index.html ve hava.html betikleri var ve sw listesinde'`: parse every local `src=`/`href=` (not `http`) from `web/index.html` and `web/hava.html`. Each must exist on disk. Each file of `index.html` must be in `ONBELLEK_DOSYALARI` (read it the way `test/sw.test.js` does).
  - Test `'sofor paketinde cagrilan Arayuz ve Uygulama uyeleri tanimli'`: load the `index.html` `js/` scripts in order into one `vm` context. Use stubs: `window` = the context, `document` with no-op `addEventListener`, `getElementById`/`querySelector` returning `null`, `localStorage`, `navigator: {}`, Leaflet `L: {}`. For every `Arayuz.(\w+)` and `Uygulama.(\w+)` in those files, assert `typeof` is not `'undefined'`.
  - If a script touches the DOM at load, extend the stubs, not the script.
- [ ] **Step 6:** Run all three suites: PASS.
- [ ] **Step 7:** Commit: `Guvenlik aglari: ozyinelemeli gizlilik ve duman yuklemesi, yukleme sirasi, dosya boyu ve paket butunlugu testleri`.

### Task 3: Backend into door folders

**Files:**
- Move (`git mv`): every `apps-script/*.gs` into the door folder from the spec table. `Api.gs`, `Auth.gs` and `Yardimci.gs` go to `platform/`. `YedekFinans.gs` goes to `finans/`. `IsMakine.gs` and `EylemSoforMakine.gs` go to `makineler/`.
- Split: `EylemYazma.gs` into three files:
  - `platform/YazmaHatti.gs`: `yaziEylemi_`, `kilitliEylem_`, `olayZamani_`, `kayitVarMi_`, `isEmriSatiriBul_`, `kayitEkle_`
  - `isler/EylemSoforIs.gs`: `baslaIsle_`, `yarimIsle_`, `tamamlaIsle_`, `zatenTamamYaniti_`, `geriAlIsle_`, `notEkleIsle_`
  - `konum/EylemKonum.gs`: `konumIsle_`
- Move function: `sayfaSatirlari_` from `TarlaKimlik.gs` to `platform/Yardimci.gs`.
- Modify: `yukle([...])` paths in `apps-script/test/*.test.js`, `apps-script/CLAUDE.md`, "Files" parts and file references in `docs/features/*.md`.

- [ ] **Step 1:** Do the moves and the split. Function bodies stay unchanged.
- [ ] **Step 2:** Update test `yukle` paths (e.g. `'Sabitler.gs'` becomes `'veri/Sabitler.gs'`). Run the backend suite: PASS.
- [ ] **Step 3:** Run `grep -rnE "\b(EylemYazma)\.gs" docs CLAUDE.md apps-script`: no hits. Update every other moved file name in the docs to its new path.
- [ ] **Step 4:** Check that clasp sees the subfolders without pushing.
  - Copy `.clasp.json` from the main checkout's `apps-script/` (not committed, it is in `.gitignore`).
  - Run `/Users/guray/tarla-is-emri/apps-script/node_modules/.bin/clasp status`.
  - Expected: the list shows `platform/Api.gs` and the other door paths, and no `test/` files.
- [ ] **Step 5:** Commit: `Arka uc kapi klasorlerine; EylemYazma yazma hatti, sofor isleri ve konum olarak bolundu`.

### Task 4: One action table per backend door

**Files:**
- Create: `apps-script/tarlalar/Eylemler.gs`, `isler/Eylemler.gs`, `kullanicilar/Eylemler.gs`, `konum/Eylemler.gs`, `makineler/Eylemler.gs`
- Modify: `apps-script/platform/Api.gs`, `apps-script/platform/YazmaHatti.gs`
- Test: `apps-script/test/eylem-tablosu.test.js`

**Interfaces:**
- Produces: `EylemTanimi = { roller: string[], yontem: 'GET'|'POST', yazar: boolean, isle: function(params, kimlik): object, kimliksiz?: true }`
- Produces: `tarlaEylemleri_()`, `isEylemleri_()`, `kullaniciEylemleri_()`, `konumEylemleri_()`, `makineEylemleri_()`, each returning `Object<string, EylemTanimi>`, with the object literal built inside the function.
- Produces: `eylemTablosu_()` in `Api.gs`, which merges the five. It throws `Error('cift_eylem: ' + ad)` on a duplicate name.
- Produces: `yaziEylemi_(eylem, params, kimlik, isle)`. `kilitliEylem_` calls `isle(params, kimlik)` instead of its `switch`. The `konum`/`tarla_ekle` dedupe exceptions stay as they are.

- [ ] **Step 1:** Write `eylem-tablosu.test.js` with the snapshot constants copied verbatim from today's `EYLEM_ROLLER` and `EYLEM_YONTEM` in `Api.gs`.
  - Test `'tablo eski rol ve yontemlerle birebir ayni'`: same key set (snapshot keys plus `sofor_profilleri`, `sofor_girisi`), roles deep-equal, method equal.
  - Test `'yazar bayragi eski yazma listesiyle ayni'`: `yazar === true` exactly for the 32 actions in today's `kilitliEylem_` switch.
  - Test `'giris eylemleri kimliksiz'`: `sofor_profilleri` GET and `sofor_girisi` POST have `kimliksiz: true`.
  - Test `'ayni ad iki kapida olursa hata'`: add a duplicate door function in the vm and expect a throw containing `cift_eylem`.
  - Run it: FAIL, `eylemTablosu_` is not defined.
- [ ] **Step 2:** Write the five door functions. Put each action in its door per the spec. Wrap read handlers whose signature differs, e.g. `isle: function (p, k) { return eylemTarlalar_(k); }`.
- [ ] **Step 3:** Rewrite `istekIsle_` to use `eylemTablosu_()`, keeping the same check order and error codes: `kimliksiz` path, then `yetkisiz`, `bilinmeyen_eylem`, `yontem_hatali`, role check, then `sekmeGenislikleriniGarantile_`. Then call `yazar ? yaziEylemi_(action, params, kimlik, t.isle) : t.isle(params, kimlik)`. Delete `EYLEM_ROLLER`, `EYLEM_YONTEM` and both switches.
- [ ] **Step 4:** Run the backend suite: PASS, including all existing `duman`/API tests unchanged.
- [ ] **Step 5:** Update `apps-script/CLAUDE.md`: "A new action is one entry in its door's `<kapi>Eylemleri_()`". Update `docs/features/01-platform-api.md` routing text.
- [ ] **Step 6:** Commit: `Arka uc: her kapinin kendi eylem tablosu; Api tek tablodan yonlendirir`.

### Task 5: Frontend into door folders

**Files:**
- Move (`git mv`): every `web/js/*.js` into `web/js/<kapi>/` from the spec table. `config`, `oturum`, `depo`, `api` and `kuyruk` go to `platform/`. `kabuk`, `yonetici-menu` and `app` go to `uygulama/`. `arayuz` goes to `arayuz/`.
- Modify: `web/index.html`, `web/hava.html`, `web/sw.js` (list + `ONBELLEK_ADI` bump), `betikYukle` paths in `uygulama/app.js`, root `test/*.test.js` paths, `finans/test/gizlilik.test.mjs` `YONETICI_KOPRULERI`, `boyut.test.js` `IZINLI`, `web/CLAUDE.md` load-order line, doc "Files" parts.

- [ ] **Step 1:** Do the moves, then update every path listed above.
- [ ] **Step 2:** Run `grep -rnE "['\"]js/[a-z-]+\.js" web test finans/test`: no hits (every path now has a door folder).
- [ ] **Step 3:** Run all three suites: PASS.
- [ ] **Step 4:** Open the local preview (`web-yerel`) at `?s=sofor`. `read_network_requests` shows no 404 for `js/` or `css/`.
- [ ] **Step 5:** Commit: `On uc kapi klasorlerine; index, hava, sw listesi ve tembel yukleme yollari guncellendi`.

### Task 6: Split `app.js`

**Files:**
- Create: `web/js/uygulama/baslat.js`, `web/js/uygulama/sofor-ana.js`, `web/js/uygulama/yonetici-ana.js`
- Delete: `web/js/uygulama/app.js`
- Modify: `web/index.html`, `web/sw.js` (+ bump), tests that load `app.js` (`test/cikis.test.js`, `test/yonetici-faaliyet.test.js`, `test/sw.test.js`), `IZINLI`

**Interfaces:**
- Produces in `baslat.js`:
  - `Uygulama = { hal, betikYukle(src): Promise, stilYukle(href): Promise, baslat(), cikisYap(), yetkisizse(yanit): boolean }`
  - `hal` is today's state object.
  - `baslat()` routes to `SoforAna.baslat()` or, for the manager, `betikYukle('js/uygulama/yonetici-ana.js')` then `YoneticiAna.baslat()`.
  - The `DOMContentLoaded` block moves here unchanged.
- Produces: `SoforAna = { baslat() }`, the driver functions from today's lines 36–467 and 865–915 (`olaylariBagla`).
- Produces: `YoneticiAna = { baslat() }`, today's lines 468–864.
- `stilYukle` is a no-op in this task; Task 8 fills it.

- [ ] **Step 1:** Split the file. Functions keep their names and bodies; `hal` is read via `Uygulama.hal`. `index.html` loads `baslat.js` and `sofor-ana.js`, never `yonetici-ana.js`.
- [ ] **Step 2:** Add to `paket-butunlugu.test.js` the test `'yonetici-ana sofor paketinde ve sw listesinde yok'`.
- [ ] **Step 3:** Run all three suites: PASS. Remove `app.js` from `IZINLI`. Each new file is ≤400 lines; if `yonetici-ana.js` is over, move the İşler screen wiring (`faaliyet*`, `yoneticiIsler*`) to `uygulama/yonetici-isler.js`, loaded with it.
- [ ] **Step 4:** Preview: driver at `?s=sofor` shows the map and the field card. Console has no errors.
- [ ] **Step 5:** Commit: `app.js bolundu: baslat, sofor ana ekrani, tembel yuklenen yonetici ana ekrani`.

### Task 7: Split `arayuz.js`

**Files:**
- Create: `web/js/arayuz/bicim.js`, `web/js/arayuz/bilesenler.js`, `web/js/isler/sofor-kart.js`, `web/js/isler/sofor-liste.js`, `web/js/konum/konum-arayuz.js`, `web/js/uygulama/yonetici-arayuz.js`
- Delete: `web/js/arayuz/arayuz.js`
- Modify: `web/index.html`, `web/sw.js` (+ bump), `test/arayuz-bicim.test.js` and other tests that load `arayuz.js`, `IZINLI`

**Interfaces:**
- Every file adds members to the one global: `var Arayuz = window.Arayuz || {};`, then `Object.assign(Arayuz, { … })`. Callers do not change.
- `bicim.js`: `sayiStr`, `dozStr`, `tarihStr`, `gecenSureStr`, `istanbulDamgasi`, `istanbulMs`, `bugunIstanbul`, `sezonYili`, `ekimTarihiKontrol`, `ikonHtml`, `renkSinifi`, `havaStr`, `esc`, `saatStr`, `saatVeTarihStr`.
- `bilesenler.js`: `onayAc`, `onayModalKapat`, `toastGoster`, `hosgeldinGoster`, `cevrimdisiBannerAyarla`, `kuyrukSayaciGuncelle`, `kuyrukSonucBildir`.
- `isler/sofor-kart.js`: `kartGoster`, `kartGizle`, `kartMesafeGuncelle`, `makineSatiri`, `yarimModalAc`, `yarimModalKapat`.
- `isler/sofor-liste.js`: `ozetGuncelle`, `cipleriGuncelle`, `altCipleriGuncelle`, `lejantGuncelle`, `listeyiGuncelle`, `faaliyetOzetGuncelle`, `faaliyetOzetDetayAc`, `faaliyetOzetDetayKapat`.
- `konum/konum-arayuz.js`: `konumButonuGuncelle`, `enYakinButonuGuncelle`, `konumAciklamaAc`, `konumModalKapat`.
- `uygulama/yonetici-arayuz.js` (lazy, loaded by `baslat.js` before `yonetici-ana.js`): `yoneticiOzetGuncelle`, `yoneticiOzetDetayAc`, `yoneticiKartGoster`, `gecmisListesiHtml`.
- If the bundle test shows a driver file uses one of these, that function stays in a driver file.
- Private helpers used by two files become members of `bicim.js` or `bilesenler.js`.

- [ ] **Step 1:** Split the file. Run `paket-butunlugu.test.js`: PASS. A FAIL names the member that went to the wrong file; fix it.
- [ ] **Step 2:** Run all three suites: PASS. Remove `arayuz.js` from `IZINLI`.
- [ ] **Step 3:** Preview, driver: field card, half-done modal, confirm dialog, offline banner (DevTools offline), location button. No console errors.
- [ ] **Step 4:** Commit: `arayuz.js bolundu: genel bicim ve bilesenler, ekran parcalari kendi kapilarina`.

### Task 8: Split `style.css`, load manager styles on demand

**Files:**
- Create:
  - `web/css/ortak.css`
  - `web/css/sofor.css`
  - `web/css/isler.css`
  - `web/css/konum.css`
  - `web/css/tarlalar.css`
  - `web/css/makineler.css`
  - `web/css/yonetici.css`
  - `web/css/tarlalar-yonetici.css` (measure, draw, field detail)
  - `web/css/isler-yonetici.css` (İşler, selection, groups)
- Delete: `web/css/style.css`
- Modify: `web/index.html`, `web/sw.js` (+ bump), `baslat.js` (`stilYukle`), `IZINLI` (ends empty here or after Task 11)

**Interfaces:**
- `Uygulama.stilYukle(href): Promise`. It adds a `<link rel=stylesheet>` once per href and resolves on `load`. On `error` it removes the link and rejects. Manager start awaits `stilYukle` for the three `*yonetici*` files in parallel, before `yonetici-ana.js` draws.

- [ ] **Step 1:** Move each section of `style.css` (section comments mark the boundaries) into the file of its door, keeping rule order within each file. A rule used by any file in `index.html` must go to a file in `index.html`. `index.html` links `tema.css`, `ortak.css`, `sofor.css`, `isler.css`, `konum.css`, `tarlalar.css`, `makineler.css`, in the old order of their sections. Each file is ≤400 lines.
- [ ] **Step 2:** Implement `stilYukle`. Add to `paket-butunlugu.test.js` the test `'yonetici stilleri index.html ve sw listesinde yok'`.
- [ ] **Step 3:** Run all three suites: PASS.
- [ ] **Step 4:** Preview at desktop and `mobile` size, driver: login screen, map, list, card, settings. Compare screenshots with the same screens on `main` (stash or a second tab on a `main` preview). There must be no visible difference.
- [ ] **Step 5:** Commit: `style.css kapi dosyalarina bolundu; yonetici stilleri tembel yuklenir`.

### Task 9: Split `yonetici-makineler.js` (822)

**Files:**
- Create: `web/js/makineler/yonetici-makine-liste.js`, `yonetici-makine-detay.js`, `yonetici-makine-bakim.js`
- Modify: `web/js/makineler/yonetici-makineler.js` (stays as entry `YoneticiMakineler`, ≤300), lazy load chain in `yonetici-ana.js`, `test/yonetici-makineler.test.js` load list, `IZINLI`

**Interfaces:**
- `YoneticiMakineler` keeps its public members unchanged. The parts expose `YoneticiMakineListe`, `YoneticiMakineDetay` and `YoneticiMakineBakim`, each `{ ciz(kap, bag) }`. `bag` is the shared state and callbacks object owned by `YoneticiMakineler`. Choose the cut by screen (list / detail / maintenance).

- [ ] **Step 1:** Split. `test/yonetici-makineler.test.js` loads all four files: PASS.
- [ ] **Step 2:** Remove the file from `IZINLI`. Run all suites: PASS.
- [ ] **Step 3:** Commit: `yonetici-makineler ekran parcalarina bolundu`.

### Task 10: Split `tarla-detay.js` (779)

Same pattern as Task 9, inside `web/js/tarlalar/`. Entry `TarlaDetay` (public `ac(tarla, bag)` unchanged), parts by section of the detail page (summary and crop / people and boundary / jobs). Lazy chain in `yonetici-ana.js` updated. Remove it from `IZINLI`, all suites PASS, commit `tarla-detay bolumlere bolundu`.

### Task 11: Split `yonetici-faaliyet.js` (750)

Same pattern inside `web/js/isler/`. Entry `YoneticiFaaliyet` unchanged, parts by panel (filters and summary / list / map). `test/yonetici-faaliyet.test.js` loads all parts. `IZINLI` is now `[]`; keep the empty array and its test. All suites PASS, commit `yonetici-faaliyet panellere bolundu`.

### Task 12: Final docs, browser check, merge and deploy (with Iso)

- [ ] **Step 1:** Run `grep -rnE "(app|arayuz)\.js|style\.css" docs/features CLAUDE.md web/CLAUDE.md apps-script/CLAUDE.md`. Only history mentions may remain. Every "Files" part matches `git ls-files`.
- [ ] **Step 2:** Run all three suites: PASS. Then `wc -l CLAUDE.md`: ≤100.
- [ ] **Step 3:** Browser check, read-only against the live backend.
  - Ask Iso, in Turkish, to sign in as a driver in the preview pane, then to open the manager link there. Do not press write buttons.
  - Check: driver login, map, field card, list, weather badge, settings, offline banner.
  - Check: manager map, İşler, Makineler (list, detail), field detail, Şoförler, Finans link opens, Hava.
  - Read console errors and network 404s. Take a screenshot of each role.
- [ ] **Step 4:** Ask for a whole-branch review (`superpowers:requesting-code-review`) and fix its findings.
- [ ] **Step 5:** With Iso's go-ahead, one step at a time, explained in Turkish:
  1. Merge into `main` in the main checkout.
  2. Run all suites on `main`.
  3. `cd apps-script` and run `node_modules/.bin/clasp push`.
  4. Run `clasp deploy -i <existing deployment id>`. The id matches `API_URL`; never create a new deployment.
  5. `git push` (Pages deploy).
- [ ] **Step 6:** Verify live: open `?s=sofor` on the published site and do one read-only check of both roles. Record "door architecture done" in `docs/roadmap.md`.
