# App shell, slice 1 (shell + side menu + moving screens) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The manager opens on the crop map; a ☰ side menu opens İşler, Şoförler, Makineler, Finans, Hava tahmini and Sheet'i aç; the old tab bar and top-right buttons are gone; the driver screen is unchanged.

**Architecture:** A driver-safe `kabuk.js` owns the ☰ button, the drawer, a screen registry and hash routing with the browser/phone back button. Manager rows and screens are registered by a lazy-loaded `yonetici-menu.js` (the only file that names Finans). Existing screens keep their code; Şoförler and Makineler render into a shell container instead of the full-screen overlay.

**Tech Stack:** Vanilla JS classic scripts, Leaflet (existing), `node --test` with `vm` and fake DOM objects (existing test style), no build.

**Spec:** `docs/superpowers/specs/2026-12-11-uygulama-kabugu-design.md` (slice 1 only; summary drawer, computer rail and driver shell are later plans).

## Global Constraints
- Work on a branch (`uygulama-kabugu`), not on `main`; parallel sessions share the deployment (memory: merge and compare before deploying).
- No framework, no build, no new dependency. All visible text Turkish, identifiers ASCII.
- `finans/test/gizlilik.test.mjs`: no "finans"/"supabase" in any `web/js/*.js` or `web/*.html` except files in `YONETICI_KOPRULERI`, which must stay out of `index.html` and `sw.js`.
- Manager-only scripts load with `betikYukle()`; never add them to `index.html` or `ONBELLEK_DOSYALARI`.
- Bump `ONBELLEK_ADI` in `web/sw.js` (currently `tarla-is-emri-v48`) when a precached file changes.
- Touch ≥48 px for menu rows and ☰; colours only from `tema.css` variables; buttons `.buton-birincil/-ikincil/-tehlike`; icons from `icons/ikonlar.svg` via `Arayuz.ikonHtml` (add `menu` and `kapat` symbols if missing; no emoji).
- Drawer: from the left, width `min(80vw, 320px)`, backdrop z-index 480, drawer 490; opens only via ☰ (no edge swipe); closes on row tap, backdrop tap, ✕, back button.
- Menu rows, in order and groups (exact copy): "Ana ekran"; "İşler"; group "Ekip ve ekipman": "Şoförler", "Makineler"; group "Para": "Finans"; group "Diğer": "Hava tahmini", "Sheet'i aç" (only when `sheet_url` is known). No locked or "yakında" rows.
- Menu header: "Fieldmate" and "<N> tarla · <alan> da" (sum of `alan_da` of loaded fields, `Arayuz.sayiStr`).
- Current row: bold + left bar in `--marka`, not colour alone.
- Hash routes: `#` home, `#isler`, `#soforler`, `#makineler`; query (`?y=`, `?s=`) untouched; unknown hash → home.
- Driver mode (`?s=`): no ☰, no drawer, no hash handling; behaviour identical to today.
- Docs change in the same commit as the behaviour change (`06-manager-app.md`, `11-ui-guidelines.md`, `09-finance.md` for the link).

## Review Focus
- Driver opens `?s=sofor`: top bar, tabs, profile menu and settings look and work exactly as before; `kabuk.js` does nothing until `Kabuk.baslat` is called (test in Task 1, browser check in Task 6).
- Lazy file fails to load (offline) when a row is tapped: toast "Ekran açılamadı. İnternet bağlantını kontrol et.", menu closes, the current screen and hash stay (test in Task 1 with a rejecting `ac`).
- Returning home after another screen: the map is not grey (`HaritaYonetici.boyutGuncelle()` runs on every home `ac`) (browser check in Task 6, wired in Task 5).
- Opening another screen while Seç / Ölç / Tarla çiz is active on the map: the mode ends first, like its own İptal (wired and checked in Task 5).
- Back button while the field detail (`#tarla-detay`) or the manager form (`#yonetici-form`) is open: the overlay closes and the screen under it stays (`geriKarari` returns `'katman'`, test in Task 1).

---

### Task 1: `kabuk.js` — registry, routing, back decisions

**Files:**
- Create: `web/js/kabuk.js`
- Test: `test/kabuk.test.js`

**Interfaces:**
- Produces (global `Kabuk`, plus CommonJS export at the end like `olcum.js`):
  - `Kabuk.rotaCoz(hash: string, kodlar: string[]) -> string` — `''` for `''`, `'#'` or unknown.
  - `Kabuk.menuGruplari(kayitlar: Kayit[]) -> {grup: string|null, satirlar: Kayit[]}[]` — sorted by `sira`; groups appear in order of their lowest `sira`; rows whose `gorunur()` returns false are left out.
  - `Kabuk.geriKarari({menuAcik: bool, katmanAcik: bool, ekranGeri: bool}) -> 'menu'|'katman'|'ekranIci'|'onceki'` — in that priority.
  - `Kabuk.baslat({kap: Element, toast: fn(msg, tur)})` — binds ☰, drawer, backdrop, `popstate`; reads `location.hash`; until called, nothing happens.
  - `Kabuk.ekranEkle(k: Kayit)` where `Kayit = {kod, baslik, ikon, grup, sira, ac(kap) -> Promise|void, kapat(), geri() -> bool (optional), href (optional, string or fn), gorunur() (optional), kapKullan (default true)}`. Registering the `kod` that the current hash asked for opens it (deep link / reload on `#makineler`).
  - `Kabuk.git(kod: string)` — closes the previous screen, opens the new one, `history.pushState`, sets the top-bar title (home: "Fieldmate"), highlights the row. If `ac` rejects: toast, stay on the previous screen, hash unchanged.
  - `Kabuk.rozetAyarla(kod, sayi)`, `Kabuk.menuBasligiAyarla(ust, alt)`, `Kabuk.menuyuYenile()` (re-evaluates `gorunur`).
  - `katmanAcik` = `#tarla-detay` or `#yonetici-form` without `gizli`; for `'katman'` the shell clicks that overlay's close and re-pushes the state.

- [ ] **Step 1: Write the failing tests** in `test/kabuk.test.js`:
  - `rotaCoz('#makineler', ['isler','makineler']) === 'makineler'`; `rotaCoz('#yok', ['isler']) === ''`; `rotaCoz('', []) === ''`; `rotaCoz('#', ['isler']) === ''`.
  - `menuGruplari` with rows (Ana ekran 0 null, İşler 10 null, Şoförler 20 "Ekip ve ekipman", Makineler 30 same, Finans 40 "Para", Sheet 60 "Diğer" with `gorunur: () => false`, Hava 50 "Diğer") → groups `[null, 'Ekip ve ekipman', 'Para', 'Diğer']`, Sheet absent, Hava present.
  - `geriKarari`: menu open wins over everything; `katmanAcik` beats `ekranGeri`; `ekranGeri: true` → `'ekranIci'`; all false → `'onceki'`.
  - vm test with fake DOM/history: `git('soforler')` with `ac` returning a rejected promise → toast called once with "Ekran açılamadı. İnternet bağlantını kontrol et.", `pushState` not called, current stays `''`.
  - vm test: hash `#makineler` before `baslat`, `baslat()` then `ekranEkle({kod:'makineler', …})` → its `ac` called once.
  - vm test: loading the script without calling `baslat` adds no listeners to `window` and touches no element.

- [ ] **Step 2: Run** `node --test test/kabuk.test.js` — expected FAIL (module missing).
- [ ] **Step 3: Implement `web/js/kabuk.js`** with the interfaces above. DOM ids it uses (created in Task 2): `#menu-buton`, `#ekran-baslik`, `#kabuk-menu`, `#kabuk-menu-arkaplan`, `#kabuk-menu-liste`, `#kabuk-menu-kapat`, `#kabuk-ekran`. Opening the drawer pushes `{kabukMenu: true}`; closing it by tap calls `history.back()`. Rows with `href` navigate (`location.href`, or `window.open` for Sheet in a new tab) instead of `git`. No role-specific text in this file.
- [ ] **Step 4: Run** `node --test test/kabuk.test.js` — expected PASS; `cd finans && npm test` still PASS.
- [ ] **Step 5: Commit** `git add web/js/kabuk.js test/kabuk.test.js && git commit -m "Kabuk: ekran kaydi, yonlendirme, geri karari"`

### Task 2: Shell markup and styles

**Files:**
- Modify: `web/index.html`, `web/css/style.css`, `web/sw.js`, icon sprite if `menu`/`kapat` are missing
- Test: `test/sw.test.js` (existing), `test/tema.test.js` (existing)

**Interfaces:**
- Consumes: ids listed in Task 1.
- Produces: `#kabuk-ekran` (scrollable area filling `main`, padding and max-width 440 px children like today's `#sofor-ayarlar-ekran` rules, `gizli` by default); ☰ `#menu-buton` (`gizli` by default, `aria-label="Menüyü aç"`) as first child of `#ust-bar`, `#ekran-baslik` after it; drawer markup at the end of `body` before scripts.

- [ ] **Step 1: Add markup**: ☰ + title in `#ust-bar`; `<div id="kabuk-menu-arkaplan" class="karti-arkaplan gizli">`, `<nav id="kabuk-menu" class="gizli" aria-label="Menü">` with header (`#kabuk-menu-ust`, `#kabuk-menu-alt`), `#kabuk-menu-kapat` (✕ icon, `aria-label="Menüyü kapat"`), `<ul id="kabuk-menu-liste">`; `<div id="kabuk-ekran" class="gizli">` inside `main`. Add `<script src="js/kabuk.js"></script>` right before `js/app.js`.
- [ ] **Step 2: Remove** from `index.html`: `#yonetici-sekme-bar`, `#makineler-buton`, `#soforler-buton`, `#yonetici-sheet-link`. Keep `#profil-alani` with the driver profile button and menu.
- [ ] **Step 3: Styles** in `style.css` (tokens only): drawer, backdrop (z 480/490), rows ≥48 px with icon + label, group headings, current row bold with 4 px left bar `--marka`, badge on a row (reuse the `#makineler-buton[data-sayi]::after` look, then delete the old button rules), slide ≤200 ms off under `prefers-reduced-motion`. Remove rules for deleted elements (`.sheet-link`, `#yonetici-sekme-bar`, `.yonetici-menulu`, `#makineler-buton`, `#soforler-buton`, `.secim-acik .sheet-link`).
- [ ] **Step 4: `sw.js`**: add `'js/kabuk.js'` to `ONBELLEK_DOSYALARI`, bump `ONBELLEK_ADI` to `tarla-is-emri-v49` (or next free number on the branch base).
- [ ] **Step 5: Run** `node --test "test/*.test.js"` and `cd finans && npm test` — expected PASS (`tema.test.js`: no hex in `style.css`).
- [ ] **Step 6: Commit** `git commit -am "Kabuk: ust bar menu dugmesi, yan menu ve ekran alani"` (include new files).

### Task 3: `yonetici-menu.js` — manager rows

**Files:**
- Create: `web/js/yonetici-menu.js`
- Modify: `finans/test/gizlilik.test.mjs` (add `'web/js/yonetici-menu.js'` to `YONETICI_KOPRULERI`)
- Test: `test/yonetici-menu.test.js`

**Interfaces:**
- Consumes: `Kabuk.ekranEkle` (Task 1).
- Produces: global `YoneticiMenu.kaydet(bag)` with `bag = {ana: Kayit-parts, isler: Kayit-parts, soforler: fn(kap)->Promise, makineler: {ac: fn(kap)->Promise, geri: fn()->bool}, sheetUrl: fn()->string|null}`; registers: `''` "Ana ekran" sira 0 ikon `harita`; `isler` "İşler" 10 ikon `liste` (`kapKullan:false`); `soforler` "Şoförler" 20 "Ekip ve ekipman"; `makineler` "Makineler" 30 same group; `finans` "Finans" 40 "Para" `href:'finans.html'`; `hava` "Hava tahmini" 50 "Diğer" `href:'hava.html'`; `sheet` "Sheet'i aç" 60 "Diğer" `href: bag.sheetUrl`, `gorunur: () => !!bag.sheetUrl()`. Use existing sprite icon names where they exist (`tahmin` for Hava); add missing ones to the sprite.

- [ ] **Step 1: Write failing test** `test/yonetici-menu.test.js` (vm, fake `Kabuk` collecting calls): seven rows in the order above with exact labels and groups; Finans `href === 'finans.html'`; Sheet `gorunur()` false when `sheetUrl()` returns null, true for a URL; `isler.kapKullan === false`.
- [ ] **Step 2: Run** `node --test test/yonetici-menu.test.js` — FAIL.
- [ ] **Step 3: Implement** `web/js/yonetici-menu.js`; add it to `YONETICI_KOPRULERI`.
- [ ] **Step 4: Run** `node --test test/yonetici-menu.test.js` and `cd finans && npm test` — PASS (the bridge test confirms it is not in `index.html` / `sw.js`).
- [ ] **Step 5: Commit** `git add web/js/yonetici-menu.js test/yonetici-menu.test.js finans/test/gizlilik.test.mjs && git commit -m "Yonetici menusu: satirlar ve gruplar"`

### Task 4: Şoförler and Makineler render into the shell

**Files:**
- Modify: `web/js/yonetici-soforler.js`, `web/js/yonetici-makineler.js`
- Test: `test/yonetici-soforler.test.js`, `test/yonetici-makineler.test.js` (existing)

**Interfaces:**
- Produces: `YoneticiSoforler.ac(kap?: Element)`; `YoneticiMakineler.ac(kap?: Element)`, `YoneticiMakineler.geri() -> bool` (true and goes one page up when not on the list page; false on the list page). Without `kap` both behave exactly as today (overlay `#sofor-ayarlar-ekran`, with "← Geri") so nothing else breaks.
- With `kap`: the top-level page has no "← Geri" and no `h2` title (the top bar shows it); sub-pages keep their "← Geri". In `yonetici-makineler.js` `sayfa(baslik, geri)` skips the button and title when `geri` is null; `listeAc` passes null when opened with `kap`; `sayfa` records the current page's `geri` for `geri()`.

- [ ] **Step 1: Write failing tests**: Şoförler `ac(kap)` → no button with text "← Geri", "+ Yeni ekip arkadaşı" present; `ac()` → "← Geri" present (unchanged). Makineler `ac(kap)` → list page has no "← Geri"; `geri()` → false; after opening a machine (existing test helper) `geri()` → true and the list page is shown again.
- [ ] **Step 2: Run** `node --test test/yonetici-soforler.test.js test/yonetici-makineler.test.js` — FAIL.
- [ ] **Step 3: Implement** the optional `kap` and `geri()` as described.
- [ ] **Step 4: Run** the same command — PASS, and all older cases in both files still PASS.
- [ ] **Step 5: Commit** `git commit -am "Soforler ve Makineler kabuk alaninda acilabilir"`

### Task 5: Wire the manager start to the shell, docs

**Files:**
- Modify: `web/js/app.js`, `docs/features/06-manager-app.md`, `docs/features/11-ui-guidelines.md`, `docs/roadmap.md`
- Test: browser (Task 6); `node --test "test/*.test.js"`

**Interfaces:**
- Consumes: `Kabuk` (Task 1), `YoneticiMenu.kaydet` (Task 3), `ac(kap)`/`geri()` (Task 4).

- [ ] **Step 1: `yoneticiBaslat`**: call `Kabuk.baslat({kap: #kabuk-ekran, toast: Arayuz.toastGoster})`, show `#menu-buton`; `betikYukle('js/yonetici-menu.js')` then `YoneticiMenu.kaydet(bag)` where:
  - home `ac`: show `#yonetici-harita-sekmesi`, `HaritaYonetici.boyutGuncelle()`; `kapat`: end Seç / Ölç / Tarla çiz the same way their İptal does (a drawn, unsaved field asks first with `Arayuz.onayAc("Çizdiğin tarla kaydedilmedi. Çıkılsın mı?", …)`), close the field card, hide the tab.
  - `isler` `ac`: today's İşler-tab branch of `yoneticiSekmeleriniBagla` (`faaliyetKur().then(boyutGuncelle + tazele(15))`), showing `#yonetici-faaliyetler`; `kapat`: hide it, `yoneticiKartiKapat()`.
  - `soforler`/`makineler`: today's `betikYukle` chains from `yoneticiSoforlerBagla` / `yoneticiMakinelerBagla`, then `ac(kap)`; return the promise so the shell can show its toast.
  - `sheetUrl`: `hal.sheetUrl`, set in `yoneticiDurumuYukle` from `yanit.sheet_url` (replace the `Arayuz.sheetLinkAyarla` call; remove that helper and its export if nothing else uses it) and followed by `Kabuk.menuyuYenile()`.
- [ ] **Step 2: Remove** `yoneticiSekmeleriniBagla`, `yoneticiSoforlerBagla`, `yoneticiMakinelerBagla`; keep the `bakim_ozet` request, now feeding `Kabuk.rozetAyarla('makineler', y.sayi)`. After fields load, `Kabuk.menuBasligiAyarla('Fieldmate', N + ' tarla · ' + Arayuz.sayiStr(toplam) + ' da')`.
- [ ] **Step 3: Docs** (same commit): `06-manager-app.md` — new "Shell and menu" section (rows, routes, back behaviour, header), 6.2 Sheet link now a menu row, Drivers/Machinery screens opened from the menu, remove "button at the top right"; `11-ui-guidelines.md` — new "11.8 Navigation shell" (drawer rules, add z-index 480/490 to the overlay list in 11.3, "new section = one `Kabuk.ekranEkle` call, manager rows only in `yonetici-menu.js`"); `roadmap.md` — slice 1 status.
- [ ] **Step 4: Run** `node --test "test/*.test.js"`, `node --test "apps-script/test/*.test.js"`, `cd finans && npm test` — all PASS.
- [ ] **Step 5: Commit** `git commit -am "Yonetici ekrani yan menu ile: sekmeler ve ust dugmeler kalkti"`

### Task 6: Finans back link and browser acceptance

**Files:**
- Modify: `web/finans.html`, `web/css/finans.css` if needed, `docs/features/09-finance.md`

- [ ] **Step 1:** Add a plain link `<a href="index.html" class="…">← Fieldmate</a>` to the finance page header (all states shown in `finans.html`); one line in `09-finance.md`. No change to finance logic or login.
- [ ] **Step 2: Browser check** with launch config `web-yerel` and a temporary fetch stub (main app has no `?mock=1`; never call the real API; remove the stub before committing). At 375×812 and at desktop width, manager `?y=test`:
  - opens on the crop map, title "Fieldmate", no tab bar, no top-right buttons, no Sheet link on the map; Ölç / Seç / Tarla ekle present.
  - ☰ opens the drawer (≈80 % width, map visible beside it); header shows field count and da; rows and groups exactly as in Global Constraints; Makineler shows the stub's badge count.
  - each row opens its screen and closes the drawer; title changes; back steps: Makineler → machine card → back → list → back → map; back with drawer open closes only the drawer.
  - after returning home the map is drawn (not grey); with Seç active, opening İşler ends Seç.
  - stub rejects `js/yonetici-soforler.js` → toast, stays on current screen.
  - Finans and Hava tahmini open their pages; "← Fieldmate" / "← Geri" return to the map.
  - driver `?s=sofor` (stub with one driver logged in): no ☰, top bar and two tabs exactly as on `main`; console has no errors.
- [ ] **Step 3: Run** all three test commands — PASS. Remove the stub.
- [ ] **Step 4: Commit** `git commit -am "Finans sayfasina ana ekrana donus baglantisi"`; report to the owner with screenshots; do not merge or deploy without the owner's go-ahead.
