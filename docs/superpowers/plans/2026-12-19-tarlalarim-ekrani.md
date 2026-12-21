# Tarlalarım Screen Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A manager-only "Tarlalarım" screen: field cards/list, table-style season/crop/village/tenure/"Bekleyen işler" filters, multi-select, bulk "Ürün planla" and "İş oluştur".

**Architecture:** Pure filter/selection helpers in one tested file; the two bulk forms move out of `yonetici-secim.js` into a shared file used by both Select mode and the new screen; the screen renders into the shell box like Şoförler and Makineler. Web only: no Apps Script or database change.

**Tech Stack:** Vanilla JS (ES5 style, `var`, no build), inline SVG, `node --test`.

**Spec:** `docs/superpowers/specs/2026-12-19-tarlalarim-ekrani-design.md`

## Global Constraints
- UI text Turkish; identifiers ASCII; jobs are "iş", never "aktivite". Follow `docs/features/11-ui-guidelines.md`, colours only from `css/tema.css` / `MAHSUL_BILGI`.
- Manager only: new JS is lazy-loaded by `yonetici-ana.js`, never in `index.html` or the `sw.js` list.
- No new framework, service, table, column or server action.
- Season labels "2026–27" (`ArsivYardimci.sezonEtiketi(2027)`); current season = `Arayuz.sezonYili(Arayuz.bugunIstanbul())`.
- Bump `ONBELLEK_ADI` in `web/sw.js` to `tarla-is-emri-v70` (index.html changes).
- Work on a branch (`tarlalarim`), not `main`. Pushing to `main` publishes the site: only with Iso's yes.

## Review Focus
1. `#tarlalar` opened before fields have loaded → "Yükleniyor…", then the list fills by itself.
2. No database login → current season still works; other seasons show the login message and fall back to current.
3. Search with Turkish casing: "isik" finds "IŞIK", "çayır" finds "Cayirlik".
4. A field with no geometry → empty shape box, still selectable.
5. Seasons switched quickly → a late answer for the old season is ignored; the 20 s poll does not steal focus from the search box.

---

### Task 1: Pure helpers

**Files:** Create `web/js/tarlalar/tarla-liste-yardimci.js`; Test `test/tarla-liste.test.js`

**Interfaces — Produces** (global `TarlaListeYardimci`, CommonJS export at the end):
- `urun(tarla, sezon, buSezon, planlar) -> string` — current season: `tarla.mahsul`; else `planlar[sezon][tarla_id][1]`; missing → `''`.
- `suz(tarlalar, f, urunu) -> Tarla[]` — `f = {arama, urunler: [], koyler: [], sirala, yapilmis: null, yonetimler: [], yonetim: {}}`; empty array = all; `yonetim` is `{tarla_id: 'kendi_yeri'|'icar'|'musterek'}`, `'__bos'` in `yonetimler` = no value; `'__bos'` in `urunler` = empty crop; `yapilmis`: `{tarla_id:true}` to exclude; `sirala`: `'ad'` (tr locale) or `'alan'` (largest first).
- `anahtar(s) -> string` — lowercases and folds İ/I/ı→i, ş→s, ç→c, ğ→g, ö→o, ü→u; used on both sides of search.
- `tumunuSec(secili, gorunen) -> {id:true}` — adds visible ids; `gizliSayisi(secili, gorunen) -> number`.
- `ozet(tarlalar, secili) -> {adet, da}`
- `acikIsler(isler, idler, isTuru) -> tarla_id[]` — unique; open = `durum` not `'Tamamlandı'`/`'İptal'`.
- `sonIs(isler, tarlaId) -> string` — `'Açık iş var'` if any open; else `is_turu` of the latest completed (by `tamamlanma_zamani`, else `planlanan_tarih`; check the field name in `ArsivYardimci.sezonYili`); else `''`.
- `yapilmisTarlalar(isler, isTuru, sezon, sezonYili) -> {tarla_id:true}` — fields with a `'Tamamlandı'` job of that type whose `sezonYili(is)` equals `sezon` (pass `ArsivYardimci.sezonYili`).
- `sekil(geometri) -> string` — SVG `points` for a `0 0 100 60` viewBox, aspect kept, longitude scaled by cos(latitude), north up; `''` if no ring. Accepts Polygon and MultiPolygon (first ring).

- [ ] **Step 1: Write the failing tests**

```js
const test = require('node:test');
const assert = require('node:assert');
const Y = require('../web/js/tarlalar/tarla-liste-yardimci.js');
const T = [
  { tarla_id: 'T1', ad: 'IŞIK tarla', koy: 'A', alan_da: 5, mahsul: 'Buğday' },
  { tarla_id: 'T2', ad: 'Cayirlik', koy: 'B', alan_da: 20, mahsul: '' }
];
const ids = (l) => l.map((t) => t.tarla_id);
const urunu = (t) => t.mahsul;
const F = (o) => Object.assign({ arama: '', urunler: [], koyler: [], sirala: 'ad', yapilmis: null, yonetimler: [], yonetim: {} }, o);

test('urun: bu sezon Sheet, digerleri plan', () => {
  const planlar = { 2026: { T1: { 1: 'Kanola' } } };
  assert.strictEqual(Y.urun(T[0], 2027, 2027, planlar), 'Buğday');
  assert.strictEqual(Y.urun(T[0], 2026, 2027, planlar), 'Kanola');
  assert.strictEqual(Y.urun(T[1], 2025, 2027, planlar), '');
});
test('suz: Turkce arama, urun, koy, siralama', () => {
  assert.deepStrictEqual(ids(Y.suz(T, F({ arama: 'isik' }), urunu)), ['T1']);
  assert.deepStrictEqual(ids(Y.suz(T, F({ arama: 'çayır' }), urunu)), ['T2']);
  assert.deepStrictEqual(ids(Y.suz(T, F({ urunler: ['__bos'] }), urunu)), ['T2']);
  assert.deepStrictEqual(ids(Y.suz(T, F({ koyler: ['A'] }), urunu)), ['T1']);
  assert.deepStrictEqual(ids(Y.suz(T, F({ sirala: 'alan' }), urunu)), ['T2', 'T1']);
});
test('suz: birden cok urun ve bekleyen is', () => {
  assert.deepStrictEqual(ids(Y.suz(T, F({ urunler: ['Buğday', '__bos'] }), urunu)), ['T2', 'T1']);
  const isler = [
    { tarla_id: 'T1', is_turu: 'Gübreleme', durum: 'Tamamlandı', s: 2027 },
    { tarla_id: 'T2', is_turu: 'Gübreleme', durum: 'Yapılacak', s: 2027 }
  ];
  const y = Y.yapilmisTarlalar(isler, 'Gübreleme', 2027, (i) => i.s);
  assert.deepStrictEqual(y, { T1: true });
  assert.deepStrictEqual(ids(Y.suz(T, F({ yapilmis: y }), urunu)), ['T2']);
  assert.deepStrictEqual(Y.yapilmisTarlalar(isler, 'Gübreleme', 2026, (i) => i.s), {});
});
test('suz: yonetim tipi', () => {
  const yonetim = { T1: 'icar' };
  assert.deepStrictEqual(ids(Y.suz(T, F({ yonetimler: ['icar'], yonetim }), urunu)), ['T1']);
  assert.deepStrictEqual(ids(Y.suz(T, F({ yonetimler: ['__bos'], yonetim }), urunu)), ['T2']);
});
test('secim: gorunenler eklenir, gizli kalan sayilir', () => {
  const s = Y.tumunuSec({ T2: true }, [T[0]]);
  assert.deepStrictEqual(Object.keys(s).sort(), ['T1', 'T2']);
  assert.strictEqual(Y.gizliSayisi(s, [T[0]]), 1);
  assert.deepStrictEqual(Y.ozet(T, s), { adet: 2, da: 25 });
  assert.deepStrictEqual(Y.ozet(T, { T9: true }), { adet: 0, da: 0 });
});
test('isler: acik is ve son is', () => {
  const isler = [
    { tarla_id: 'T1', is_turu: 'Gübreleme', durum: 'Yarım kaldı' },
    { tarla_id: 'T2', is_turu: 'Ekim', durum: 'Tamamlandı', planlanan_tarih: '2026-10-01' },
    { tarla_id: 'T2', is_turu: 'Gübreleme', durum: 'İptal' }
  ];
  assert.deepStrictEqual(Y.acikIsler(isler, ['T1', 'T2'], 'Gübreleme'), ['T1']);
  assert.strictEqual(Y.sonIs(isler, 'T1'), 'Açık iş var');
  assert.strictEqual(Y.sonIs(isler, 'T2'), 'Ekim');
  assert.strictEqual(Y.sonIs(isler, 'T3'), '');
});
test('sekil: noktalar kutuya sigar, geometri yoksa bos', () => {
  const p = Y.sekil({ type: 'Polygon', coordinates: [[[26, 40], [26.01, 40], [26.01, 40.01], [26, 40]]] });
  const n = p.split(' ').map((x) => x.split(',').map(Number));
  assert.strictEqual(n.length, 4);
  assert.ok(n.every(([x, y]) => x >= 0 && x <= 100 && y >= 0 && y <= 60));
  assert.ok(n[0][1] > n[2][1], 'kuzey yukarida');
  assert.strictEqual(Y.sekil(null), '');
});
```

- [ ] **Step 2:** `node --test test/tarla-liste.test.js` → FAIL (module missing)
- [ ] **Step 3:** Implement the file
- [ ] **Step 4:** Same command → PASS
- [ ] **Step 5:** Commit `tarlalarim: suzme ve secim yardimcilari`

### Task 2: Shared bulk forms, with open-job warning

**Files:** Create `web/js/isler/toplu-formlar.js`; Modify `web/js/isler/yonetici-secim.js`, `web/js/uygulama/yonetici-ana.js` (`yoneticiSecimBagla`, `mahsulDegisti`), `finans/test/gizlilik.test.mjs` (`YONETICI_KOPRULERI`), `test/mahsul.test.js` (load test list)

**Interfaces**
- Consumes: `TarlaListeYardimci.acikIsler`.
- Produces: global `TopluFormlar` with `planAc(o)` and `isAc(o)`, `o = { secili: Tarla[], geriYazisi, sezon, planYukle(yil) -> Promise<plan>, toast, mahsulDegisti(idler) -> Promise, isOlusturuldu(), bitti({sezon?}) }`. Both render into `#yonetici-form`; `bitti` runs after a successful save (the caller clears its selection).
- `mahsulDegisti` in `yonetici-ana.js` returns its promise.
- `hal.secim.ac(idler?)` opens Select mode with these fields preselected.
- `yonetici-ana.js` gets `secimAc(idler)`: loads `tarla-veri.js`, `tarla-liste-yardimci.js`, `toplu-formlar.js`, `yonetici-secim.js`, then opens Select mode. The Seç button uses it.

- [ ] **Step 1:** Move `formAc`, `formKapat`, `planFormu`, `secenekleriGetir`, `faaliyetFormu`, `faaliyetAlanlari` and the helpers/constants only they use into `toplu-formlar.js`. Behaviour unchanged except:
  - back button text "← " + `geriYazisi` ("Harita" from Select mode);
  - plan year default: `sezon < bu ? sezon + 1 : (sezon > bu ? sezon : bu + 1)`;
  - job form also fetches `Api.get('durum', {tumu:'1'})`. On create, if `acikIsler(...)` is non-empty the confirm reads `N tarlada açık "<tür>" işi zaten var (<up to 5 names>…). Yine de M tarlaya iş açılsın mı?`. If the fetch failed, append `Açık işler kontrol edilemedi.` to the normal confirm.
- [ ] **Step 2:** Add `toplu-formlar.js` to `YONETICI_KOPRULERI` and `['isler/toplu-formlar.js', 'TopluFormlar']` to the load test in `test/mahsul.test.js`
- [ ] **Step 3:** `node --test "test/*.test.js"` and `cd finans && npm test` → PASS
- [ ] **Step 4:** Commit `toplu formlar: Sec kipinden ayrildi, acik is uyarisi`

### Task 3: The screen, menu row, docs

**Files:** Create `web/js/tarlalar/yonetici-tarlalar.js`; Modify `web/js/uygulama/yonetici-menu.js`, `web/js/uygulama/yonetici-ana.js`, `web/index.html` (symbol `ik-tarlalar`, four squares), `web/css/tarlalar-yonetici.css`, `web/sw.js` (v70), `test/yonetici-menu.test.js`, `test/mahsul.test.js`, `finans/test/gizlilik.test.mjs`, `docs/features/03-fields.md` (new 3.6, files list), `docs/features/06-manager-app.md` (menu rows, route), `docs/roadmap.md`

**Interfaces**
- Consumes: `TarlaListeYardimci` (Task 1), `TopluFormlar`, `secimAc`, `mahsulDegisti` (Task 2), `TarlaVeri.oturumVarMi/planGetir`, `HaritaYonetici.mahsulRozetHtml`.
- Produces: global `YoneticiTarlalar` with `ac(kap, o)` and `guncelle()`; `o = { tarlalar(), toast, mahsulDegisti, isOlusturuldu, haritadaGor(idler), detayAc(tarla) }`.
- Menu: `{ kod: 'tarlalar', baslik: 'Tarlalarım', ikon: 'tarlalar', sira: 5, ac: bag.tarlalar }` (route `#tarlalar`).

- [ ] **Step 1: Failing menu test** — in `test/yonetici-menu.test.js` pass `tarlalar: bos`, expect eight rows with `['tarlalar', 'Tarlalarım', null]` second; rename the test to "sekiz satir". Run → FAIL
- [ ] **Step 2:** Add the menu row, the icon, and the wiring in `yonetici-ana.js` (lazy-load `arsiv-yardimci.js`, `tarla-veri.js`, `tarla-liste-yardimci.js`, `toplu-formlar.js`, then the screen; `yoneticiEkraniGuncelle` calls `YoneticiTarlalar.guncelle()` when loaded)
- [ ] **Step 3:** Build the screen:
  - Header rendered once: search, "Tablo | Kart" (table default), four labelled dropdowns: "Sezon" (`bu-2 … bu+1`, single), "Mahsul" (checkboxes: `MAHSUL_LISTESI`, any other crop present, "Boş"), "Köy" (checkboxes), "Yönetim" (checkboxes "Kendi yeri", "İcar (kira)", "Müşterek", "Boş"; values from a new `TarlaVeri.yonetimGetir() -> Promise<{tarla_id: yonetim_turu}>` in `tarlalar/tarla-veri.js`; without login show the login message and keep the filter off), "Bekleyen işler" ("Kapalı" or one job type from `Api.get('is_secenekleri')`); a button shows its choice ("Mahsul: Buğday, Kanola"), only one dropdown open at a time. Then "Tümünü seç (N)", "Seçimi temizle", "N tarla gösteriliyor".
  - Table columns: checkbox, Tarla, Mahsul, Dekar, Köy, Son iş; tapping the Tarla or Dekar header sorts. Under 600 px Köy and Son iş move under the name.
  - "Bekleyen işler" needs the job list: while it is loading show "İşler yükleniyor…"; if it failed show "İşler alınamadı, internetini kontrol et." and switch the filter off, never list every field as pending.
  - Results area re-rendered alone. Card: checkbox, shape filled with `MAHSUL_BILGI` colour, name, crop, da, `sonIs`; past season adds "2026–27: <ürün>" for the following season. Table rows carry the same data. Tapping the card toggles selection; a "Detay" button calls `o.detayAc`.
  - Bottom bar (sticky) when anything is selected: "N tarla · X da", "M seçili tarla süzgeçte görünmüyor" when M > 0, "Haritada gör", "Ürün planla", "İş oluştur".
  - Empty states: "Yükleniyor…" (no fields yet), "Bu süzgece uyan tarla yok."
  - Season ≠ current: `planGetir` for that season (and the next when past); without login show "Bu sezon için veritabanı girişi gerekli. Giriş yap ↗" (link `finans.html`, as in Select mode) and return to the current season. Ignore answers for a season no longer selected.
  - Filters and selection persist while the app stays open. `guncelle()` re-renders results only, and only when the field data changed.
  - Layout: two columns under 600 px, `auto-fill minmax(160px, 1fr)` above.
- [ ] **Step 4:** Add `yonetici-tarlalar.js` to both lists (gizlilik, load test); bump `sw.js`; write the doc updates
- [ ] **Step 5:** `node --test "test/*.test.js"`, `node --test "apps-script/test/*.test.js"`, `cd finans && npm test` → PASS
- [ ] **Step 6: Browser check** — preview `web-yerel`, open `/?y=onizleme`, stub `Api.get` and `TarlaVeri` with a few made-up fields from the console (no real data, nothing committed). Check at phone and desktop width: each Review Focus item, select all + filter change, both forms open from the screen and from Select mode (do not submit), back button closes the form, "Haritada gör" preselects on the map. Screenshot both widths.
- [ ] **Step 7:** Commit `tarlalarim ekrani: liste, suzgec, toplu islem`

## After the tasks
- Show Iso the screenshots; merge and push only with Iso's yes. Real-data check on Iso's phone follows publication (needs the finance login for past seasons).
