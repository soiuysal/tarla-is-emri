# Şoför Girişi (Netflix tarzı profil + kod) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the per-driver secret link (`?s=<token>`) with one shared şoför link plus a Netflix-style "Kimsin?" profile picker and a 4-digit code screen, without changing anything downstream of authentication (Kayıtlar, Konumlar, baslayanlar/tamamlayan).

**Architecture:** The existing per-driver `token` in the `Soforler` sheet stays the real session credential; two new pre-auth API actions (`sofor_profilleri`, `sofor_girisi`) let the client exchange a chosen name + 4-digit `kod` for that token, with a CacheService-backed brute-force lock. The frontend gains a small new module (`sofor-giris.js`) for the two-screen login UI, and `oturum.js`/`kuyruk.js` are adjusted so identity is captured once (at enqueue time for offline actions) instead of re-read from a URL or from whoever is currently logged in on a shared device.

**Tech Stack:** Google Apps Script (`.gs`, `node:test` + `vm` for pure-logic tests), vanilla JS/HTML/CSS served from GitHub Pages, `node --test` for both the existing apps-script suite and two new web/js tests.

**Spec:** `docs/superpowers/specs/2026-12-09-sofor-girisi-design.md`

## Global Constraints

- `kod`: 4 haneli, metin olarak saklanır (başında sıfır olabilir).
- Kaba kuvvet koruması: 5 yanlış denemeden sonra 60 saniye kilit, isim bazında.
- `sofor_profilleri` yanıtı yalnızca `ad` alanını içerir — telefon, token, kod hiç dönmez (bölüm 7.3 beyaz liste ruhu).
- Kod ve token hiçbir yerde loglanmaz (`Logger.log` çağrılarına asla eklenmez).
- Mevcut `tokenDogrula_`, `Kayıtlar`, `Konumlar`, `baslayanlar`/`tamamlayan` davranışı değişmez.
- `?s=` artık salt bir mod bayrağıdır; URL'deki değer bir daha token olarak okunmaz/denenmez.
- Kuyruğa eklenen bir işlem, eklendiği andaki kimliğe (token) kilitlenir; gönderim anındaki oturumdan etkilenmez.
- `ic_not`, `ada`, `parsel`, telefon alanları şoföre hiç gönderilmez (değişmeyen, mevcut kısıt).

## Review Focus

- Paylaşılan cihazda offline kuyrukta bekleyen bir işlem varken kullanıcı değişirse, işlem yine de onu ekleyen kişiye atfedilmeli, o anki oturuma değil.
- `aktif = Hayır` yapılmış bir şoför, doğru kodu bilse bile giriş yapamamalı ve profil listesinde hiç görünmemeli.
- 5 yanlış kod denemesinden sonra, kilit süresi dolmadan doğru kod girilse bile giriş reddedilmeli; kilit süresi dolunca tekrar denenebilmeli.
- Boş/eksik `ad` ya da `kod` ile çağrıldığında sunucu hata fırlatmadan `{ok:false, hata:...}` dönmeli, çökmemeli.
- Avatar görseli olmayan bir şoför profil ekranını bozmamalı, baş harfli renkli daireye düşmeli.

---

## File Structure

**Apps Script (backend):**
- `apps-script/Sabitler.gs` — modify: `BASLIKLAR.Soforler` içine `kod` eklenir; `GIRIS_MAX_DENEME`, `GIRIS_KILIT_SANIYE` sabitleri eklenir.
- `apps-script/Yardimci.gs` — modify: `basliklariYazCiz_` var olan sayfalarda eksik başlıkları da tamamlayacak şekilde genişler; `rastgeleKod_()` eklenir.
- `apps-script/Soforler.gs` — modify: `yeniSoforTokenUret` → `yeniSoforEkle` olarak yeniden adlandırılıp kod üretimi eklenir; `soforKoduYenile()`, `eylemSoforProfilleri_()`, `eylemSoforGirisi_(params)`, `girisKilitliMi_(ad)`, `girisDenemesiKaydet_(ad)`, `girisDenemeSifirla_(ad)` eklenir.
- `apps-script/Api.gs` — modify: `istekIsle_` içine token-öncesi eylem dalı eklenir; `EYLEM_YONTEM`'e iki yeni eylem eklenir.
- `apps-script/Menu.gs` — modify: menü öğesi adı ve fonksiyon adı güncellenir, "Şoför kodunu yenile" eklenir.
- `apps-script/test/sofor-girisi.test.js` — create: yeni eylemler, kilit mantığı ve başlık-tamamlama testleri.

**Frontend (web):**
- `web/js/oturum.js` — modify: `?s=` salt mod bayrağı olur; `girisYap`, `cikisYap`, `girisBekliyorMu` eklenir.
- `web/js/api.js` — modify: token göndermeyen `getGenel`/`postGenel` eklenir.
- `web/js/kuyruk.js` — modify: `ekle()` o anki token'ı kayda gömer; `gonder()` gömülü token'ı kullanır.
- `web/js/sofor-giris.js` — create: profil+kod ekranı modülü (`SoforGiris`), avatar slug saf fonksiyonu.
- `web/js/app.js` — modify: `baslat()` giriş bekleyen durumu kontrol eder; "Ben ... değilim" bağlanır.
- `web/index.html` — modify: iki yeni ekran, "Ben ... değilim" bağlantısı, yeni `<script>` etiketi.
- `web/css/style.css` — modify: profil ızgarası, avatar, sayı tuş takımı stilleri.
- `web/sw.js` — modify: önbellek sürümü ve dosya listesi (`js/sofor-giris.js`).
- `web/test/kuyruk.test.js` — create: kuyruk kimlik-kilitleme testi.
- `web/test/sofor-giris.test.js` — create: avatar slug testi.

---

### Task 1: Sheet başlık tamamlama + `kod` kolonu

**Files:**
- Modify: `apps-script/Sabitler.gs` (BASLIKLAR.Soforler)
- Modify: `apps-script/Yardimci.gs` (`basliklariYazCiz_`)
- Test: `apps-script/test/sofor-girisi.test.js`

**Interfaces:**
- Produces: `BASLIKLAR.Soforler = ['ad', 'telefon', 'token', 'aktif', 'link', 'kod']`; `basliklariYazCiz_(sheet, baslik)` artık boş olmayan ama eksik başlıklı bir sayfada da, eksik başlıkları ilk boş sütundan itibaren ekler (mevcut veriyi değiştirmeden).

- [ ] **Step 1: Write the failing test** (bu adım dosyanın paylaşılan test altyapısını da kurar — Task 2 ve 3, bu dosyaya aynı `sahteSayfa`/`sahteCache`/`kur()` yardımcılarını kullanarak yeni `test(...)` blokları ekleyecektir, yeniden tanımlamayacaktır)

```js
// apps-script/test/sofor-girisi.test.js (yeni dosya)
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

function sahteSayfa(ad, satirlar) { /* duman.test.js'teki sahteSayfa ile birebir ayni govde (kopyala) */ }

function sahteCache() {
  const veri = {};
  return {
    get: (k) => (k in veri ? veri[k] : null),
    put: (k, v) => { veri[k] = v; },
    remove: (k) => { delete veri[k]; }
  };
}

// cache tek bir instance olarak uretilir ve kur()'un dondurdugu g.CacheService.getScriptCache()
// her cagrildiginda AYNI nesneyi dondurur (gercek CacheService'in davranisi budur; testte de
// ayni nesne olmazsa deneme sayaci ve kilit durumu cagrilar arasinda kaybolur).
function kur(soforSatirlari) {
  const sayfalar = {};
  const cache = sahteCache();
  const g = vm.createContext({
    console,
    SpreadsheetApp: { getActiveSpreadsheet: () => ({ getSheetByName: (ad) => sayfalar[ad] }), getUi: () => ({}) },
    CacheService: { getScriptCache: () => cache }
  });
  const kok = path.join(__dirname, '..');
  fs.readdirSync(kok).filter((f) => f.endsWith('.gs')).forEach((f) => {
    vm.runInContext(fs.readFileSync(path.join(kok, f), 'utf8'), g, { filename: f });
  });
  const B = JSON.parse(JSON.stringify(g.BASLIKLAR));
  const satir = (o) => B.Soforler.map((k) => (o[k] === undefined ? '' : o[k]));
  sayfalar.Soforler = sahteSayfa('Soforler', [B.Soforler].concat((soforSatirlari || []).map(satir)));
  return { g, sayfalar, cache };
}

test('basliklariYazCiz_: var olan (kod kolonu henuz olmayan) sayfada eksik basliklari sona ekler, veriyi bozmaz', () => {
  const { g } = kur();
  const eskiSayfa = sahteSayfa('Soforler', [
    ['ad', 'telefon', 'token', 'aktif', 'link'],
    ['Hüsnü', '', 'tok1', 'Evet', '']
  ]);
  g.basliklariYazCiz_(eskiSayfa, g.BASLIKLAR.Soforler); // ['ad','telefon','token','aktif','link','kod']
  assert.strictEqual(eskiSayfa.d[0][5], 'kod');
  assert.deepStrictEqual(eskiSayfa.d[1], ['Hüsnü', '', 'tok1', 'Evet', '']); // veri satiri bozulmadi
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd apps-script && node --test test/sofor-girisi.test.js`
Expected: FAIL (`kod` başlığı eklenmiyor / fonksiyon eski davranışta)

- [ ] **Step 3: Implement**

`apps-script/Sabitler.gs`: `Soforler` dizisine `'kod'` ekle.

`apps-script/Yardimci.gs`: `basliklariYazCiz_(sheet, baslik)` — sayfa tamamen boşsa mevcut davranış (tüm başlıkları yaz) aynen kalır; boş değilse, ilk satırda `baslik` dizisindeki her ismi ara, sayfada olmayanları son dolu sütundan hemen sonra tek seferde `setValues` ile ekle (kalın + gri arka plan, mevcut stiliyle tutarlı).

- [ ] **Step 4: Run test to verify it passes**

Run: `cd apps-script && node --test test/sofor-girisi.test.js`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add apps-script/Sabitler.gs apps-script/Yardimci.gs apps-script/test/sofor-girisi.test.js
git commit -m "feat: sheet basligi tamamlama + Soforler kod kolonu"
```

---

### Task 2: Kaba kuvvet kilidi ve kod üretimi (saf yardımcılar)

**Files:**
- Modify: `apps-script/Sabitler.gs` (`GIRIS_MAX_DENEME = 5`, `GIRIS_KILIT_SANIYE = 60`)
- Modify: `apps-script/Yardimci.gs` (`rastgeleKod_()`)
- Modify: `apps-script/Soforler.gs` (`girisKilitliMi_`, `girisDenemesiKaydet_`, `girisDenemeSifirla_`)
- Test: `apps-script/test/sofor-girisi.test.js`

**Interfaces:**
- Consumes: Task 1'in `kur()` fonksiyonu (aynı test dosyasına yeni `test(...)` blokları eklenir, `kur()` yeniden tanımlanmaz).
- Produces: `girisKilitliMi_(ad)` → `{kilitli: boolean, kalanSaniye?: number}`; `girisDenemesiKaydet_(ad)` yan etkili, dönüş değeri yok; `girisDenemeSifirla_(ad)` yan etkili; `rastgeleKod_()` → 4 karakterli rakam dizesi (örn. `"0427"`). Cache anahtarları sabitlenir (testler bunu doğrudan kullanır): deneme sayacı `'giris_deneme_' + ad`, kilit `'giris_kilit_' + ad` (değeri, kilidin biteceği unix-saniye zaman damgası).

- [ ] **Step 1: Write the failing test** (`apps-script/test/sofor-girisi.test.js`'e eklenir, Task 1'in `kur()`/`sahteCache`'i yeniden kullanılır)

```js
test('girisKilitliMi_/girisDenemesiKaydet_: 5 yanlistan sonra 60sn kilitlenir', () => {
  const { g } = kur();
  for (let i = 0; i < 4; i++) g.girisDenemesiKaydet_('Hüsnü');
  assert.strictEqual(g.girisKilitliMi_('Hüsnü').kilitli, false);
  g.girisDenemesiKaydet_('Hüsnü'); // 5. yanlis
  const kilit = g.girisKilitliMi_('Hüsnü');
  assert.strictEqual(kilit.kilitli, true);
  assert.ok(kilit.kalanSaniye > 0 && kilit.kalanSaniye <= 60);
});

test('girisDenemeSifirla_: dogru kod sonrasi sayac ve kilit temizlenir', () => {
  const { g } = kur();
  for (let i = 0; i < 5; i++) g.girisDenemesiKaydet_('Hüsnü');
  g.girisDenemeSifirla_('Hüsnü');
  assert.strictEqual(g.girisKilitliMi_('Hüsnü').kilitli, false);
});

test('girisKilitliMi_: kilit suresi (gecmise cekilince) dolunca tekrar denenebilir', () => {
  const { g, cache } = kur();
  for (let i = 0; i < 5; i++) g.girisDenemesiKaydet_('Hüsnü');
  assert.strictEqual(g.girisKilitliMi_('Hüsnü').kilitli, true);
  cache.put('giris_kilit_Hüsnü', String(Math.floor(Date.now() / 1000) - 1)); // suresi dolmus gibi ayarla
  assert.strictEqual(g.girisKilitliMi_('Hüsnü').kilitli, false);
});

test('rastgeleKod_: her zaman 4 haneli rakam dizesi doner', () => {
  const { g } = kur();
  for (let i = 0; i < 20; i++) assert.match(g.rastgeleKod_(), /^\d{4}$/);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd apps-script && node --test test/sofor-girisi.test.js`
Expected: FAIL (fonksiyonlar tanımlı değil)

- [ ] **Step 3: Implement**

`GIRIS_MAX_DENEME`/`GIRIS_KILIT_SANIYE` sabitlerini `Sabitler.gs`'e ekle. `rastgeleKod_()`'u `Yardimci.gs`'e ekle (0000-9999 arası, başta sıfır korunur). Üç kilit fonksiyonunu `Soforler.gs`'e ekle: `girisKilitliMi_(ad)` `'giris_kilit_' + ad` anahtarındaki zaman damgasını okur, geçmemişse `kalanSaniye`'yi hesaplar; `girisDenemesiKaydet_(ad)` `'giris_deneme_' + ad` sayacını artırır, `GIRIS_MAX_DENEME`'ye ulaşınca `'giris_kilit_' + ad`'a `şimdi + GIRIS_KILIT_SANIYE` yazar ve sayacı siler; `girisDenemeSifirla_(ad)` her iki anahtarı da siler.

- [ ] **Step 4: Run test to verify it passes**

Run: `cd apps-script && node --test test/sofor-girisi.test.js`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add apps-script/Sabitler.gs apps-script/Yardimci.gs apps-script/Soforler.gs apps-script/test/sofor-girisi.test.js
git commit -m "feat: giris kaba kuvvet kilidi ve 4 haneli kod uretimi"
```

---

### Task 3: `sofor_profilleri` / `sofor_girisi` eylemleri + Api.gs ön-kimlik dağıtımı

**Files:**
- Modify: `apps-script/Soforler.gs` (`eylemSoforProfilleri_`, `eylemSoforGirisi_`)
- Modify: `apps-script/Api.gs` (`istekIsle_`, `EYLEM_YONTEM`)
- Test: `apps-script/test/sofor-girisi.test.js` (Task 1'in `kur()`'u yeniden kullanılır, yeniden tanımlanmaz)

**Interfaces:**
- Consumes: Task 2'nin kilit fonksiyonları; `BASLIKLAR.Soforler` (Task 1); Task 1'in `kur(soforSatirlari)` fonksiyonu (ikinci parametre olarak `[{ad, token, kod, aktif}, ...]` listesi kabul eder, `sayfalar.Soforler`'ı buna göre doldurur).
- Produces: `eylemSoforProfilleri_()` → `{ok:true, profiller:[{ad:string}, ...]}` (yalnız `aktif==='Evet'` satırlar); `eylemSoforGirisi_({ad, kod})` → `{ok:true, token:string}` ya da `{ok:false, hata:'eksik_parametre'|'kod_yanlis'|'kilitli', kalan_saniye?:number}`. `istekIsle_`'de bu iki eylem `tokenDogrula_`'dan önce ele alınır.

- [ ] **Step 1: Write the failing test** (`apps-script/test/sofor-girisi.test.js`'e eklenir)

```js
test('eylemSoforProfilleri_: yalniz aktif soforlerin adini doner, baska alan yok', () => {
  const { g } = kur([
    { ad: 'Hüsnü', kod: '2468', aktif: 'Evet' },
    { ad: 'Hakkı', kod: '2222', aktif: 'Evet' },
    { ad: 'Eski', kod: '9999', aktif: 'Hayır' }
  ]);
  const y = g.eylemSoforProfilleri_();
  assert.deepStrictEqual(y.profiller, [{ ad: 'Hüsnü' }, { ad: 'Hakkı' }]);
});

test('eylemSoforGirisi_: dogru ad+kod token doner', () => {
  const { g } = kur([{ ad: 'Hüsnü', token: 'gercek-token', kod: '2468', aktif: 'Evet' }]);
  assert.deepStrictEqual(g.eylemSoforGirisi_({ ad: 'Hüsnü', kod: '2468' }), { ok: true, token: 'gercek-token' });
});

test('eylemSoforGirisi_: yanlis kod, pasif sofor ve eksik parametre reddedilir', () => {
  const { g } = kur([{ ad: 'Hüsnü', token: 'gercek-token', kod: '2468', aktif: 'Evet' },
    { ad: 'Eski', token: 'baska', kod: '9999', aktif: 'Hayır' }]);
  assert.strictEqual(g.eylemSoforGirisi_({ ad: 'Hüsnü', kod: '0000' }).hata, 'kod_yanlis');
  assert.strictEqual(g.eylemSoforGirisi_({ ad: 'Eski', kod: '9999' }).hata, 'kod_yanlis');
  assert.strictEqual(g.eylemSoforGirisi_({ ad: '', kod: '2468' }).hata, 'eksik_parametre');
  assert.strictEqual(g.eylemSoforGirisi_({ ad: 'Hüsnü', kod: '' }).hata, 'eksik_parametre');
});

test('eylemSoforGirisi_: 5 yanlistan sonra dogru kod bile kilitliyken reddedilir', () => {
  const { g } = kur([{ ad: 'Hüsnü', token: 'gercek-token', kod: '2468', aktif: 'Evet' }]);
  for (let i = 0; i < 5; i++) g.eylemSoforGirisi_({ ad: 'Hüsnü', kod: '0000' });
  const y = g.eylemSoforGirisi_({ ad: 'Hüsnü', kod: '2468' });
  assert.strictEqual(y.hata, 'kilitli');
  assert.ok(y.kalan_saniye > 0);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd apps-script && node --test test/sofor-girisi.test.js`
Expected: FAIL (`eylemSoforProfilleri_`/`eylemSoforGirisi_` tanımlı değil)

- [ ] **Step 3: Implement**

`eylemSoforProfilleri_()` ve `eylemSoforGirisi_(params)`'ı `Soforler.gs`'e ekle (Task 2'nin kilit fonksiyonlarını ve `BASLIKLAR.Soforler`'ı kullanarak). `Api.gs`'te `EYLEM_YONTEM`'e `sofor_profilleri: 'GET', sofor_girisi: 'POST'` ekle; `istekIsle_` içinde `action` okunduktan hemen sonra, `tokenDogrula_` çağrısından önce:

```js
if (action === 'sofor_profilleri' || action === 'sofor_girisi') {
  if (EYLEM_YONTEM[action] !== yontem) return jsonYanit_({ ok: false, hata: 'yontem_hatali' });
  var s = action === 'sofor_profilleri' ? eylemSoforProfilleri_() : eylemSoforGirisi_(params);
  return jsonYanit_(s);
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd apps-script && node --test test/sofor-girisi.test.js`
Expected: PASS (bu dosyadaki tüm testler, Task 1 ve 2'den kalanlar dahil)

- [ ] **Step 5: Commit**

```bash
git add apps-script/Soforler.gs apps-script/Api.gs apps-script/test/sofor-girisi.test.js
git commit -m "feat: sofor_profilleri ve sofor_girisi API eylemleri"
```

---

### Task 4: Menü güncellemesi — şoför ekleme ve kod yenileme

**Files:**
- Modify: `apps-script/Soforler.gs` (`yeniSoforTokenUret` → `yeniSoforEkle`, yeni `soforKoduYenile()`)
- Modify: `apps-script/Menu.gs`

**Interfaces:**
- Consumes: `rastgeleKod_()` (Task 2), `rastgeleToken_()` (mevcut).
- Produces: `yeniSoforEkle()` (UI-prompt tabanlı, test edilmez), `soforKoduYenile()` (UI-prompt tabanlı, test edilmez).

Bu görev `SpreadsheetApp.getUi().prompt/alert` kullandığı için mevcut `yoneticiTokeniGosterVeyaUret` gibi otomatik testi yoktur; doğrulama Apps Script editöründe elle yapılır.

- [ ] **Step 1: `yeniSoforTokenUret`'i `yeniSoforEkle` olarak yeniden adlandır, kod üretimini ekle**

`Soforler.gs`'te fonksiyonu yeniden adlandır; satır yazılırken `kod` sütununa `rastgeleKod_()` sonucunu da yaz; bitiş `alert`'ine kodu da ekle (ör. "Yeni şoför eklendi: Hüsnü\nKodu: 2468\nLink için ...").

- [ ] **Step 2: `soforKoduYenile()` ekle**

İsim listesinden (aktif şoförler) birini seçtiren bir `prompt` (ya da `SpreadsheetApp.getUi().prompt` ile serbest metin — isim tam eşleşmeli), yeni `rastgeleKod_()` üretir, ilgili satırın `kod` hücresine yazar, `alert` ile gösterir.

- [ ] **Step 3: `Menu.gs`'i güncelle**

`.addItem('Yeni sofor tokeni uret', 'yeniSoforTokenUret')` → `.addItem('Yeni sofor ekle', 'yeniSoforEkle')`; hemen altına `.addItem('Sofor kodunu yenile', 'soforKoduYenile')` ekle.

- [ ] **Step 4: Elle doğrula**

Apps Script editöründe `clasp push` sonrası Sheet'i aç, "Operasyon" menüsünden "Yeni şoför ekle" ve "Şoför kodunu yenile"yi dene, `Soforler` sekmesinde `kod` sütununun doğru dolduğunu gözle teyit et.

- [ ] **Step 5: Commit**

```bash
git add apps-script/Soforler.gs apps-script/Menu.gs
git commit -m "feat: sofor ekleme ve kod yenileme menu ogeleri"
```

---

### Task 5: Oturum/kuyruk — mod bayrağı + kuyrukta kimlik kilitleme

**Files:**
- Modify: `web/js/oturum.js`
- Modify: `web/js/api.js`
- Modify: `web/js/kuyruk.js`
- Test: `web/test/kuyruk.test.js`

**Interfaces:**
- Produces (`oturum.js`, `Oturum`): `mod()`, `token()`, `gecerliMi()` (mevcut, davranışı korunur yönetici için) + yeni `girisBekliyorMu(): boolean`, `girisYap(ad: string, token: string): void`, `cikisYap(): void`.
- Produces (`api.js`, `Api`): mevcut `get`/`post` + yeni `getGenel(action, ekParams): Promise`, `postGenel(action, params): Promise` (ikisi de `token` alanı eklemez).
- Produces (`kuyruk.js`, `Kuyruk`): `ekle(eylem, params)` artık kayda `token: Oturum.token()` gömer; `gonder()` gönderirken `Api.post(ilk.eylem, ilk.params, ilk.token)` çağırır (bkz. aşağıdaki `Api.post` imza değişikliği).
- Consumes: `Api.post` üçüncü, isteğe bağlı bir `token` parametresi alacak şekilde genişler: verilirse `Oturum.token()` yerine o kullanılır.

- [ ] **Step 1: Write the failing test**

```js
// web/test/kuyruk.test.js
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

function kur(baslangicTokeni) {
  const depolama = {};
  const gonderilenler = [];
  let guncelToken = baslangicTokeni;
  const ctx = vm.createContext({
    console,
    window: { crypto: undefined, addEventListener: () => {} },
    localStorage: {
      getItem: (k) => (k in depolama ? depolama[k] : null),
      setItem: (k, v) => { depolama[k] = v; }
    },
    setInterval: () => {},
    Oturum: { token: () => guncelToken },
    Api: { post: (eylem, params, token) => { gonderilenler.push({ eylem, params, token }); return Promise.resolve({ ok: true }); } }
  });
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', 'kuyruk.js'), 'utf8'), ctx, { filename: 'kuyruk.js' });
  return { ctx, gonderilenler, tokenDegistir: (t) => { guncelToken = t; } };
}

test('Kuyruk.ekle: islem, eklendigi andaki token ile gonderilir, sonradan oturum degisse bile', async () => {
  const { ctx, gonderilenler, tokenDegistir } = kur('tokenA');
  ctx.Kuyruk.ekle('tamamla', { is_id: 'IE-1' });
  tokenDegistir('tokenB'); // ayni cihazda baska soforun girisi
  await ctx.Kuyruk.gonderHemen();
  assert.strictEqual(gonderilenler[0].token, 'tokenA');
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd web && node --test test/kuyruk.test.js`
Expected: FAIL (`gonderilenler[0].token` mevcut kodda `undefined`/çağrı imzası farklı)

- [ ] **Step 3: Implement**

`kuyruk.js`: `ekle(eylem, params)` içindeki `kayit` objesine `token: Oturum.token()` ekle; `gonder()`'de `Api.post(ilk.eylem, ilk.params)` çağrısını `Api.post(ilk.eylem, ilk.params, ilk.token)` yap.

`api.js`: `post(action, params, token)` imzasına üçüncü parametre ekle; `govde` oluştururken `token: (token !== undefined ? token : Oturum.token())` kullan. Ayrıca `getGenel(action, ekParams)` ve `postGenel(action, params)` ekle — bunlar `token` alanını hiç eklemeden `get`/`post`'un geri kalan mantığını tekrar eder.

`oturum.js`: `yukle()`'yi, URL'deki `s`/`y` değerlerini artık yalnızca *var olup olmadıklarına* bakacak, `s`'nin değerini hiç token olarak okumayacak şekilde yeniden yaz (tasarım dokümanındaki "Frontend akışı" bölümündeki üç durumu birebir uygula: localStorage'da geçerli oturum varsa onu kullan; yoksa `s` varsa `mod:'sofor', token:null`; yoksa `y` varsa mevcut davranış). `girisYap(ad, token)`, `cikisYap()`, `girisBekliyorMu()` fonksiyonlarını ekle (tasarım dokümanındaki örnek gövdeye yakın).

- [ ] **Step 4: Run test to verify it passes**

Run: `cd web && node --test test/kuyruk.test.js`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add web/js/oturum.js web/js/api.js web/js/kuyruk.js web/test/kuyruk.test.js
git commit -m "feat: oturum s parametresini mod bayragina indirger, kuyruk kimlige kilitlenir"
```

---

### Task 6: Profil + kod ekranı (`sofor-giris.js`) ve `app.js`/`index.html`/`css`/`sw.js` entegrasyonu

**Files:**
- Create: `web/js/sofor-giris.js`
- Test: `web/test/sofor-giris.test.js`
- Modify: `web/js/app.js`
- Modify: `web/index.html`
- Modify: `web/css/style.css`
- Modify: `web/sw.js`

**Interfaces:**
- Consumes: `Api.getGenel`, `Api.postGenel`, `Depo.kaydet`/`Depo.oku`, `Oturum.girisYap`, `Oturum.cikisYap`, `Oturum.girisBekliyorMu` (Task 5).
- Produces (`sofor-giris.js`, global `SoforGiris`): `avatarSlug(ad: string): string` (saf fonksiyon), `baslat(container: HTMLElement, tamamlandi: (ad: string, token: string) => void): void` (profil ızgarasını çizer, tıklamaları ve kod tuş takımını yönetir, başarılı girişte `tamamlandi` çağırır).

- [ ] **Step 1: Write the failing test** (yalnız `avatarSlug`, saf fonksiyon)

```js
// web/test/sofor-giris.test.js
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

function yukle() {
  const ctx = vm.createContext({ console });
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', 'sofor-giris.js'), 'utf8'), ctx, { filename: 'sofor-giris.js' });
  return ctx.SoforGiris;
}

test('avatarSlug: Turkce karakterleri sadelestirir, kucuk harfe cevirir, bosluklari tire yapar', () => {
  const S = yukle();
  assert.strictEqual(S.avatarSlug('Hüsnü'), 'husnu');
  assert.strictEqual(S.avatarSlug('Şükrü Öztürk'), 'sukru-ozturk');
  assert.strictEqual(S.avatarSlug('İsmail Çınar'), 'ismail-cinar');
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd web && node --test test/sofor-giris.test.js`
Expected: FAIL (dosya yok)

- [ ] **Step 3: Implement `avatarSlug` ve `baslat`**

`web/js/sofor-giris.js` içinde `var SoforGiris = (function () { ... return { avatarSlug: avatarSlug, baslat: baslat }; })();`

`avatarSlug(ad)` için karakter eşlemesi tam olarak şu olmalı (spec'in sabitlediği değer):
`ü→u, ö→o, ç→c, ş→s, ğ→g, ı→i, İ→i`, ardından küçük harfe çevir, boşlukları `-` yap, alfasayısal ve `-` dışındaki karakterleri at.

`baslat(container, tamamlandi)`:
- `Depo.oku('sofor_profilleri')`'den önbelleği göster, sonra `Api.getGenel('sofor_profilleri')` ile güncelle (başarılıysa `Depo.kaydet('sofor_profilleri', yanit)`).
- Her profil için `img/soforler/<avatarSlug(ad)>.webp` referansı dene; `onerror`'da baş harfli, sabit paletten bir renkli daireye düş (palet: isim uzunluğuna göre sabit bir dizi renkten seçilebilir, serbest).
- Profile tıklanınca kod ekranını (büyük 0-9 tuş takımı + geri sil) göster, 4 hane girilince otomatik `Api.postGenel('sofor_girisi', {ad, kod})` çağır.
- Yanıt `ok:true` → `tamamlandi(ad, yanit.token)`. `hata:'kod_yanlis'` → "Kod yanlış" göster, alanı temizle. `hata:'kilitli'` → "Çok fazla deneme, N saniye sonra tekrar dene" göster (N = `kalan_saniye`).

- [ ] **Step 4: Run test to verify it passes**

Run: `cd web && node --test test/sofor-giris.test.js`
Expected: PASS

- [ ] **Step 5: `index.html`/`app.js`/`css`/`sw.js` entegrasyonu (otomatik testi yok, adım 7'de tarayıcıda doğrulanır)**

`index.html`: `#yetkisiz-ekran`'ın hemen üstüne iki yeni kapsayıcı ekle: `<div id="sofor-giris-ekran" class="gizli"></div>` ve `js/sofor-giris.js` için `<script src="js/sofor-giris.js"></script>` (`app.js`'den önce). Üst bar'a (ya da üst sekme barının yanına) `<button id="cikis-yap-buton" class="gizli" type="button"></button>` ekle ("Ben ... değilim" metni `app.js`'den dinamik yazılır).

`app.js`: `baslat()`'ın en başına ekle:
```js
if (Oturum.girisBekliyorMu()) {
  document.getElementById('sofor-giris-ekran').classList.remove('gizli');
  SoforGiris.baslat(document.getElementById('sofor-giris-ekran'), function (ad, token) {
    Oturum.girisYap(ad, token);
    document.getElementById('sofor-giris-ekran').classList.add('gizli');
    baslat();
  });
  return;
}
```
`cikis-yap-buton`'a tıklanınca `Oturum.cikisYap(); location.reload();` bağla; buton yalnız `Oturum.mod() === 'sofor' && Oturum.gecerliMi()` iken görünür, metni "Ben " + `hal.kullaniciAdi` + " değilim" olarak ayarlanır (`durumuYukle` içinde `kullanici_adi` geldiğinde güncellenebilir).

`style.css`: `.profil-izgara` (flex/grid, büyük dokunma alanları ≥48px), `.profil-kart` (avatar + isim), `.avatar` (dairesel, 72-96px), `.kod-tus-takimi` (3x4 grid, büyük tuşlar) sınıflarını ekle; `--yesil`/`--gri`/`--kirmizi` değişkenlerini kullan.

`sw.js`: `ONBELLEK_ADI`'yi `'tarla-is-emri-v14'` yap; `ONBELLEK_DOSYALARI`'na `'js/sofor-giris.js'` ekle. (Avatar görselleri listeye eklenmez — zaten "ağ-önce" stratejisiyle ilk çevrimiçi yüklemede otomatik önbelleğe düşerler.)

- [ ] **Step 6: Commit**

```bash
git add web/js/sofor-giris.js web/test/sofor-giris.test.js web/js/app.js web/index.html web/css/style.css web/sw.js
git commit -m "feat: netflix tarzi profil+kod giris ekrani"
```

---

### Task 7: Dağıtım ve uçtan uca doğrulama

**Files:** yok (dağıtım + manuel/tarayıcı doğrulaması)

**Interfaces:** yok

- [ ] **Step 1: Tüm testleri tek seferde çalıştır**

Run: `cd apps-script && node --test test/` ve `cd web && node --test test/`
Expected: Her ikisinde de tüm testler PASS.

- [ ] **Step 2: Kullanıcıdan dağıtım onayı al**

Bu adımdan önce Iso'ya sor: "Apps Script'e (gerçek Operasyon Sheet'ine) ve GitHub Pages'e şimdi yayınlayayım mı?" — aktif pilotu etkileyen bir adım olduğu için onaysız geçilmez.

- [ ] **Step 3: Apps Script'i yayınla**

`clasp push`, ardından mevcut deployment'ı güncelle (CLAUDE.md bölüm 12 — aynı deployment, URL değişmez). Sheet'i aç, "Ilk kurulumu yap" menüsünü çalıştır (Task 1'in `kod` kolonunu ekler), "Yeni şoför ekle" ile Hüsnü ve Hakkı için (ya da Hakkı zaten varsa yalnız "Şoför kodunu yenile" ile) kodları ata — Hüsnü'nün kodu Iso'nun verdiği değer olarak girilir (kod repoya yazılmaz).

- [ ] **Step 4: GitHub Pages'e yayınla**

Değişiklikleri `main`'e push et.

- [ ] **Step 5: Tarayıcıda uçtan uca doğrula**

Built-in browser ile gerçek ortak şoför linkini aç; profil ızgarasında Hüsnü ve Hakkı'nın göründüğünü, Hüsnü'nün avatarının gerçek görselle, (henüz avatarı olmayan) Hakkı'nın baş harfli renkli daireyle düzgün göründüğünü, Hüsnü + `2468` ile girişin başarılı olduğunu, yanlış kodda uyarı çıktığını, 5 yanlış denemeden sonra kilit mesajının göründüğünü, "Ben Hüsnü değilim" ile çıkış yapıp tekrar profil ekranına dönüldüğünü doğrula; sonucu ekran görüntüsüyle Iso'ya bildir.
