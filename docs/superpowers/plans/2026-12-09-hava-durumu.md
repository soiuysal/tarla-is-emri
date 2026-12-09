# Hava Durumu Dashboard'u Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Üst bara güncel sıcaklık/ikon rozeti eklemek; dokununca açılan menüden ayrı bir `hava.html` dashboard sayfasına gidilip hareketli bulut haritası (Windy embed), 7 günlük tahmin kartları ve saatlik rüzgar/sıcaklık/yağış grafikleri (Chart.js) görülebilmesi.

**Architecture:** Tek bölgesel nokta (`40.4, 26.6`, haritanın mevcut varsayılan merkezi). Tarayıcıdan doğrudan iki ücretsiz dış kaynağa gidilir — Open-Meteo (sıcaklık/rüzgar/yağış JSON, key'siz) ve Windy.com embed (bulut iframe, key'siz). Apps Script'e, token'a ya da Operasyon Sheet'ine hiç dokunulmaz. Pure veri-dönüştürme mantığı (`hava-yardimci.js`) DOM kodundan ayrılır ki `node --test` ile test edilebilsin — mevcut `olcum.js` modülüyle aynı desen. Son başarılı Open-Meteo yanıtı `Depo` (localStorage) ile önbelleğe alınır, zaten projede kullanılan mekanizma yeniden kullanılır.

**Tech Stack:** Düz HTML/CSS/JS (build yok), Leaflet'in yanına Chart.js (CDN), Windy.com embed (iframe), Open-Meteo REST API.

**Spec:** `docs/superpowers/specs/2026-12-09-hava-durumu-design.md`

## Global Constraints

- Arayüzdeki her metin Türkçe olacak; kod tanımlayıcıları ASCII (CLAUDE.md bölüm 1).
- Framework yok, build adımı yok; CDN script etiketleriyle çalışılacak (CLAUDE.md bölüm 1).
- Bu özellik Apps Script API'sine, token'a ya da Operasyon Sheet'ine hiç dokunmaz — tamamen tarayıcıdan iki dış kaynağa gider (spec, "Kapsam ve gizlilik").
- Sabit veri noktası: enlem `40.4`, boylam `26.6` (spec, "Mimari ve dosyalar").
- `hava.html`/`css/hava.css`/`js/hava.js` servis çalışanının önbellek listesine (`ONBELLEK_DOSYALARI`) **girmez**; sadece ana uygulamanın parçası olan `js/hava-yardimci.js` ve `js/hava-widget.js` girer (spec, "Mimari ve dosyalar").
- Windy embed'in logosu/linki değiştirilmeden görünür bırakılacak (spec, lisans notu).
- Kaynak atfı metni tam olarak şu şekilde görünecek: "Veri: Open-Meteo (ECMWF/DWD) · Bulut: Windy.com (EUMETSAT)" (spec, "Mimari ve dosyalar").

## Review Focus

- Open-Meteo'ya hiç erişilemiyorsa ve önbellekte de veri yoksa (ilk açılış, çevrimdışı): rozet/dashboard çökmeden nötr bir yer tutucu göstermeli. → Task 1 (`guncelOzet` boş/eksik yanıtta `null` döner) + Task 2'nin manuel doğrulaması.
- API yanıtı eksik/bozuk alanlarla gelirse (örn. `current_weather` yok): `guncelOzet` fırlatmadan `null` dönmeli. → Task 1 testleri.
- "Şimdiki saat" hourly dizisinin sonuna yakınsa veya `hourly` tamamen eksikse: `saatlikListesi` tanımsız (`undefined`) eleman döndürmeden mevcut uzunlukla sınırlı kalmalı. → Task 1 testleri.
- Open-Meteo'nun döndürebileceği ama eşlemede olmayan bir `weathercode` gelirse: `ikon`/`metin` tanımsız dönmek yerine varsayılan bir değere düşmeli. → Task 1 testleri.
- Geçersiz/`NaN` rüzgar yönü derecesi gelirse: `yonHarfi` fırlatmadan boş dize dönmeli. → Task 1 testleri.

---

### Task 1: `hava-yardimci.js` — saf veri dönüştürme mantığı

**Files:**
- Create: `web/js/hava-yardimci.js`
- Test: `test/hava-yardimci.test.js`

**Interfaces:**
- Consumes: yok (saf fonksiyonlar, DOM/ağ yok).
- Produces (Task 2 ve Task 5 bunları kullanır):
  - `HavaYardimci.openMeteoUrl(enlem: number, boylam: number) -> string`
  - `HavaYardimci.windyGommeUrl(enlem: number, boylam: number) -> string`
  - `HavaYardimci.ikon(weathercode: number) -> string`
  - `HavaYardimci.metin(weathercode: number) -> string`
  - `HavaYardimci.yonHarfi(derece: number) -> string`
  - `HavaYardimci.guncelOzet(apiYaniti: object) -> {sicaklik:number, ikon:string, metin:string, ruzgarHizi:number, ruzgarYonu:string} | null`
  - `HavaYardimci.gunlukListesi(apiYaniti: object) -> Array<{tarih:string, maksSicaklik:number, minSicaklik:number, yagisMm:number, ikon:string}>`
  - `HavaYardimci.ilkGelecekSaatIndeksi(zamanDizisi: string[], suankiSaatStr: string) -> number`
  - `HavaYardimci.saatlikListesi(apiYaniti: object, baslangicIndeksi: number, saatSayisi: number) -> Array<{saat:string, sicaklik:number, ruzgarHizi:number, ruzgarYonu:string, yagisMm:number}>`

Dosya `web/js/olcum.js`'teki desenle aynı şekilde yazılır: `var HavaYardimci = (function () { ...; return {...}; })();` ve dosya sonunda `if (typeof module !== 'undefined' && module.exports) module.exports = HavaYardimci;`.

- [ ] **Step 1: Başarısız testleri yaz**

`test/hava-yardimci.test.js` (proje köküne, `olcum.test.js` yanına):

```js
const test = require('node:test');
const assert = require('node:assert');
const HavaYardimci = require('../web/js/hava-yardimci.js');

test('openMeteoUrl: dogru host, koordinat ve parametreler', () => {
  const u = new URL(HavaYardimci.openMeteoUrl(40.4, 26.6));
  assert.strictEqual(u.hostname, 'api.open-meteo.com');
  assert.strictEqual(u.searchParams.get('latitude'), '40.4');
  assert.strictEqual(u.searchParams.get('longitude'), '26.6');
  assert.strictEqual(u.searchParams.get('timezone'), 'Europe/Istanbul');
  assert.strictEqual(u.searchParams.get('forecast_days'), '7');
  assert.strictEqual(u.searchParams.get('current_weather'), 'true');
  assert.strictEqual(u.searchParams.get('hourly'), 'temperature_2m,precipitation,windspeed_10m,winddirection_10m,weathercode');
  assert.strictEqual(u.searchParams.get('daily'), 'temperature_2m_max,temperature_2m_min,precipitation_sum,weathercode');
});

test('windyGommeUrl: dogru host, koordinat ve bulut katmani', () => {
  const u = new URL(HavaYardimci.windyGommeUrl(40.4, 26.6));
  assert.strictEqual(u.hostname, 'embed.windy.com');
  assert.strictEqual(u.searchParams.get('lat'), '40.4');
  assert.strictEqual(u.searchParams.get('lon'), '26.6');
  assert.strictEqual(u.searchParams.get('overlay'), 'clouds');
});

test('ikon/metin: bilinen weathercode eslemesi', () => {
  assert.strictEqual(HavaYardimci.ikon(0), '☀️');
  assert.strictEqual(HavaYardimci.ikon(61), '🌧️');
  assert.strictEqual(HavaYardimci.metin(95), 'Gök gürültülü sağanak');
});

test('ikon/metin: bilinmeyen weathercode varsayilana duser', () => {
  assert.strictEqual(HavaYardimci.ikon(999), '☁️');
  assert.strictEqual(HavaYardimci.metin(999), 'Bilinmiyor');
});

test('yonHarfi: 8 yon dogru harfe donusur', () => {
  assert.strictEqual(HavaYardimci.yonHarfi(0), 'K');
  assert.strictEqual(HavaYardimci.yonHarfi(45), 'KD');
  assert.strictEqual(HavaYardimci.yonHarfi(180), 'G');
  assert.strictEqual(HavaYardimci.yonHarfi(315), 'KB');
  assert.strictEqual(HavaYardimci.yonHarfi(360), 'K');
});

test('yonHarfi: gecersiz deger bos dize doner, firlatmaz', () => {
  assert.strictEqual(HavaYardimci.yonHarfi(NaN), '');
  assert.strictEqual(HavaYardimci.yonHarfi(undefined), '');
});

test('guncelOzet: dogru yanitttan ozet cikarir', () => {
  const ozet = HavaYardimci.guncelOzet({ current_weather: { temperature: 14.4, windspeed: 12, winddirection: 90, weathercode: 1 } });
  assert.deepStrictEqual(ozet, { sicaklik: 14, ikon: '🌤️', metin: 'Az bulutlu', ruzgarHizi: 12, ruzgarYonu: 'D' });
});

test('guncelOzet: eksik/bozuk yanitta null doner, firlatmaz', () => {
  assert.strictEqual(HavaYardimci.guncelOzet({}), null);
  assert.strictEqual(HavaYardimci.guncelOzet(null), null);
  assert.strictEqual(HavaYardimci.guncelOzet({ current_weather: {} }), null);
});

test('gunlukListesi: daily dizilerini birlestirir', () => {
  const liste = HavaYardimci.gunlukListesi({ daily: {
    time: ['2026-12-09', '2026-12-10'],
    temperature_2m_max: [15, 16], temperature_2m_min: [5, 6],
    precipitation_sum: [0, 2.5], weathercode: [0, 61]
  }});
  assert.strictEqual(liste.length, 2);
  assert.deepStrictEqual(liste[1], { tarih: '2026-12-10', maksSicaklik: 16, minSicaklik: 6, yagisMm: 2.5, ikon: '🌧️' });
});

test('gunlukListesi: daily eksikse bos dizi doner', () => {
  assert.deepStrictEqual(HavaYardimci.gunlukListesi({}), []);
});

test('ilkGelecekSaatIndeksi: ilk gelecek saati bulur', () => {
  const zaman = ['2026-12-09T10:00', '2026-12-09T11:00', '2026-12-09T12:00'];
  assert.strictEqual(HavaYardimci.ilkGelecekSaatIndeksi(zaman, '2026-12-09T11:00'), 1);
});

test('ilkGelecekSaatIndeksi: bos/eksik dizide 0 doner', () => {
  assert.strictEqual(HavaYardimci.ilkGelecekSaatIndeksi([], '2026-12-09T11:00'), 0);
  assert.strictEqual(HavaYardimci.ilkGelecekSaatIndeksi(undefined, '2026-12-09T11:00'), 0);
});

test('saatlikListesi: baslangictan istenen sayida saat doner', () => {
  const liste = HavaYardimci.saatlikListesi({ hourly: {
    time: ['2026-12-09T10:00', '2026-12-09T11:00', '2026-12-09T12:00'],
    temperature_2m: [10, 11, 12], windspeed_10m: [5, 6, 7], winddirection_10m: [0, 90, 180],
    precipitation: [0, 0.2, 1]
  }}, 1, 2);
  assert.strictEqual(liste.length, 2);
  assert.deepStrictEqual(liste[0], { saat: '2026-12-09T11:00', sicaklik: 11, ruzgarHizi: 6, ruzgarYonu: 'D', yagisMm: 0.2 });
});

test('saatlikListesi: dizi sonuna yakinken tanimsiz eleman uretmez', () => {
  const liste = HavaYardimci.saatlikListesi({ hourly: {
    time: ['2026-12-09T10:00', '2026-12-09T11:00'],
    temperature_2m: [10, 11], windspeed_10m: [5, 6], winddirection_10m: [0, 90], precipitation: [0, 0]
  }}, 1, 24);
  assert.strictEqual(liste.length, 1);
  assert.ok(liste.every((s) => s.sicaklik !== undefined));
});

test('saatlikListesi: hourly eksikse bos dizi doner', () => {
  assert.deepStrictEqual(HavaYardimci.saatlikListesi({}, 0, 24), []);
});
```

- [ ] **Step 2: Testlerin başarısız olduğunu doğrula**

Run: `node --test test/hava-yardimci.test.js`
Expected: FAIL (`Cannot find module '../web/js/hava-yardimci.js'`)

- [ ] **Step 3: `web/js/hava-yardimci.js`'i yaz**

Dosya başına projedeki diğer saf modüller gibi tek satır bir açıklama yorumu konur. İçerik:

```js
var HavaYardimci = (function () {
  var IKON_METIN = [
    { kodlar: [0], ikon: '☀️', metin: 'Açık' },
    { kodlar: [1], ikon: '🌤️', metin: 'Az bulutlu' },
    { kodlar: [2], ikon: '⛅', metin: 'Parçalı bulutlu' },
    { kodlar: [3], ikon: '☁️', metin: 'Kapalı' },
    { kodlar: [45, 48], ikon: '🌫️', metin: 'Sisli' },
    { kodlar: [51, 53, 55, 56, 57], ikon: '🌦️', metin: 'Çiseleme' },
    { kodlar: [61, 63, 65, 66, 67, 80, 81, 82], ikon: '🌧️', metin: 'Yağmurlu' },
    { kodlar: [71, 73, 75, 77, 85, 86], ikon: '❄️', metin: 'Kar' },
    { kodlar: [95, 96, 99], ikon: '⛈️', metin: 'Gök gürültülü sağanak' }
  ];
  var VARSAYILAN = { ikon: '☁️', metin: 'Bilinmiyor' };
  var YON_HARFLERI = ['K', 'KD', 'D', 'GD', 'G', 'GB', 'B', 'KB'];

  function bul(weathercode) {
    for (var i = 0; i < IKON_METIN.length; i++) {
      if (IKON_METIN[i].kodlar.indexOf(weathercode) > -1) return IKON_METIN[i];
    }
    return VARSAYILAN;
  }

  function ikon(weathercode) { return bul(weathercode).ikon; }
  function metin(weathercode) { return bul(weathercode).metin; }

  function yonHarfi(derece) {
    if (typeof derece !== 'number' || isNaN(derece)) return '';
    var d = ((derece % 360) + 360) % 360;
    return YON_HARFLERI[Math.round(d / 45) % 8];
  }
  // ... openMeteoUrl, windyGommeUrl, guncelOzet, gunlukListesi,
  // ilkGelecekSaatIndeksi, saatlikListesi: imza ve donus tipleri yukaridaki
  // Interfaces blogunda ve testlerde tam belirli, govdeyi testleri geçirecek
  // sekilde yaz. openMeteoUrl ve windyGommeUrl icin URL/URLSearchParams
  // kullan (elle string birlestirme/encode yapma).

  return {
    openMeteoUrl: openMeteoUrl,
    windyGommeUrl: windyGommeUrl,
    ikon: ikon,
    metin: metin,
    yonHarfi: yonHarfi,
    guncelOzet: guncelOzet,
    gunlukListesi: gunlukListesi,
    ilkGelecekSaatIndeksi: ilkGelecekSaatIndeksi,
    saatlikListesi: saatlikListesi
  };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = HavaYardimci;
```

`windyGommeUrl` şu sabit parametrelerle kurulur (Windy'nin embed2.html formatı):
`lat`, `lon`, `detailLat`, `detailLon` = verilen koordinat; `zoom=10`; `level=surface`;
`overlay=clouds`; `product=ecmwf`; `menu=`; `message=true`; `marker=`; `calendar=now`;
`pressure=`; `type=map`; `location=coordinates`; `detail=`; `metricWind=km/h`;
`metricTemp=°C`; `radarRange=-1`. Host: `https://embed.windy.com/embed2.html`.

- [ ] **Step 4: Testlerin geçtiğini doğrula**

Run: `node --test test/hava-yardimci.test.js`
Expected: PASS (tüm testler)

- [ ] **Step 5: Commit**

```bash
git add web/js/hava-yardimci.js test/hava-yardimci.test.js
git commit -m "feat(hava): Open-Meteo/Windy icin saf veri donusturme mantigi"
```

---

### Task 2: Üst bar hava rozeti ve açılır menü

**Files:**
- Create: `web/js/hava-widget.js`
- Modify: `web/index.html` (`#ust-bar` içine rozet+menü, script etiketleri, `DOMContentLoaded` bağlama)
- Modify: `web/css/style.css` (rozet/menü stilleri)

**Interfaces:**
- Consumes: `HavaYardimci.openMeteoUrl`, `HavaYardimci.guncelOzet` (Task 1); `Depo.kaydet`, `Depo.oku` (mevcut `web/js/depo.js`).
- Produces: `HavaWidget.baslat()` — `app.js`'in `DOMContentLoaded` bloğundan çağrılır.

- [ ] **Step 1: `index.html`'e rozet ve menü işaretlemesini ekle**

`web/index.html`'de `<img id="ust-logo" ...>` satırından hemen sonra, `#konum-buton`'dan önce ekle:

```html
<div id="hava-widget">
  <button id="hava-rozeti" type="button">⏳</button>
  <div id="hava-menu" class="gizli">
    <button id="hava-tahmin-buton" type="button">📈 Hava tahminini gör</button>
  </div>
</div>
```

- [ ] **Step 2: `style.css`'e rozet/menü stillerini ekle**

`.tarla-ekle-menu` kurallarının yanına, benzer görünümde:

```css
#hava-widget { position: relative; }
#hava-rozeti {
  background: #fff;
  border: 1.5px solid var(--kenarlik);
  border-radius: 20px;
  padding: 4px 10px;
  font-size: 13px;
  font-weight: 700;
  min-height: 36px;
}
#hava-menu {
  position: absolute;
  top: 42px;
  left: 0;
  z-index: 470;
  display: flex;
  flex-direction: column;
  gap: 6px;
  background: #fff;
  border-radius: 12px;
  padding: 8px;
  box-shadow: 0 2px 12px rgba(0, 0, 0, 0.35);
  min-width: 210px;
}
#hava-menu button {
  min-height: 44px;
  padding: 0 14px;
  border: 1.5px solid #2e7d32;
  background: #fff;
  color: #2e7d32;
  border-radius: 8px;
  font-size: 14px;
  font-weight: 700;
  text-align: left;
}
```

- [ ] **Step 3: `web/js/hava-widget.js`'i yaz**

```js
var HavaWidget = (function () {
  var ENLEM = 40.4, BOYLAM = 26.6;
  var TAZELEME_MS = 30 * 60 * 1000;

  function rozetiDoldur(apiYaniti) {
    var ozet = HavaYardimci.guncelOzet(apiYaniti);
    var rozet = document.getElementById('hava-rozeti');
    rozet.textContent = ozet ? (ozet.ikon + ' ' + ozet.sicaklik + '°') : '🌡️ --°';
  }

  function veriyiYukle() {
    fetch(HavaYardimci.openMeteoUrl(ENLEM, BOYLAM))
      .then(function (r) { return r.json(); })
      .then(function (veri) { Depo.kaydet('hava', veri); rozetiDoldur(veri); })
      .catch(function () { /* onbellek zaten gosteriliyor, sessizce gec */ });
  }

  function menuyuBagla() {
    var buton = document.getElementById('hava-rozeti');
    var menu = document.getElementById('hava-menu');
    buton.addEventListener('click', function () { menu.classList.toggle('gizli'); });
    document.getElementById('hava-tahmin-buton').addEventListener('click', function () {
      window.location.href = 'hava.html';
    });
    document.addEventListener('click', function (e) {
      if (menu.classList.contains('gizli')) return;
      if (e.target !== buton && !menu.contains(e.target)) menu.classList.add('gizli');
    });
  }

  function baslat() {
    menuyuBagla();
    var onbellek = Depo.oku('hava');
    if (onbellek) rozetiDoldur(onbellek.veri);
    veriyiYukle();
    setInterval(veriyiYukle, TAZELEME_MS);
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState !== 'visible') return;
      var o = Depo.oku('hava');
      if (!o || Date.now() - o.zaman > TAZELEME_MS) veriyiYukle();
    });
  }

  return { baslat: baslat };
})();
```

- [ ] **Step 4: `index.html`'e script etiketlerini ekle ve `app.js`'i çağır**

`web/index.html`'de `<script src="js/arayuz.js"></script>` ile `<script src="js/app.js"></script>` arasına:

```html
<script src="js/hava-yardimci.js"></script>
<script src="js/hava-widget.js"></script>
```

`web/js/app.js`'in sonundaki `document.addEventListener('DOMContentLoaded', ...)` bloğunda, `Uygulama.baslat();` satırından hemen sonra ekle:

```js
if (Oturum.gecerliMi()) HavaWidget.baslat();
```

- [ ] **Step 5: Tarayıcıda doğrula**

`cd web && python3 -m http.server 8000`, `http://localhost:8000/?s=<gecerli-bir-sofor-token>` aç.
Expected:
- Rozet kısa süre `⏳` gösterip ardından gerçek sıcaklık+ikona döner (örn. "☁️ 9°").
- Rozete dokununca menü açılır, dışarı dokununca kapanır.
- "📈 Hava tahminini gör" tıklanınca `hava.html`'e gidilir (Task 4 tamamlanana kadar 404 beklenir, bu normaldir).
- DevTools → Network sekmesi kapalıyken (çevrimdışı simülasyonu) sayfa yeniden açıldığında rozet, önceki `Depo` önbelleğindeki değeri hemen gösterir (boş kalmaz).

- [ ] **Step 6: Commit**

```bash
git add web/index.html web/css/style.css web/js/hava-widget.js web/js/app.js
git commit -m "feat(hava): ust barda hava rozeti ve acilir menu"
```

---

### Task 3: Service worker önbellek listesini güncelle

**Files:**
- Modify: `web/sw.js`

**Interfaces:**
- Consumes: yok.
- Produces: yok (sadece önbellek listesi/sürümü).

- [ ] **Step 1: `ONBELLEK_DOSYALARI`'na yeni dosyaları ekle**

`web/sw.js`'de `'js/app.js',` satırından sonra ekle:

```js
  'js/hava-yardimci.js',
  'js/hava-widget.js',
```

(`hava.html`, `css/hava.css`, `js/hava.js` bu listeye **eklenmez** — spec'teki karar: tamamen online bir özellik, `finans.html` ile aynı dışlama.)

- [ ] **Step 2: Önbellek sürümünü artır**

`ONBELLEK_ADI`'nı `'tarla-is-emri-v12'`'den `'tarla-is-emri-v13'`'e çıkar.

- [ ] **Step 3: Tarayıcıda doğrula**

`index.html`'i aç, DevTools → Application → Service Workers'ta yeni worker'ın aktif olduğunu, Application → Cache Storage'ta `tarla-is-emri-v13` içinde `js/hava-widget.js` ve `js/hava-yardimci.js`'in listelendiğini doğrula. Ağ kapalıyken sayfa yine açılmalı (uygulama kabuğu önbellekten gelir).

- [ ] **Step 4: Commit**

```bash
git add web/sw.js
git commit -m "chore(sw): hava widget dosyalarini onbellege ekle, v13"
```

---

### Task 4: `hava.html` dashboard iskeleti

**Files:**
- Create: `web/hava.html`
- Create: `web/css/hava.css`

**Interfaces:**
- Consumes: yok (bu task'ta davranış yok, sadece yapı/stil; Task 5 doldurur).
- Produces: Task 5'in dolduracağı DOM kancaları: `#hava-geri`, `#hava-windy-iframe`, `#hava-gunluk-kartlar`, `#hava-sicaklik-grafik`, `#hava-ruzgar-grafik`, `#hava-yagis-grafik`.

- [ ] **Step 1: `web/hava.html`'i yaz**

```html
<!DOCTYPE html>
<html lang="tr">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>Fieldmate · Hava Durumu</title>
<link rel="stylesheet" href="css/hava.css">
</head>
<body>
<header id="hava-ust-bar">
  <button id="hava-geri" type="button" aria-label="Geri">← Geri</button>
  <strong>Hava Durumu</strong>
</header>
<main>
  <section id="hava-bulut-bolumu">
    <iframe id="hava-windy-iframe" title="Bulut haritası" loading="lazy" frameborder="0"></iframe>
  </section>
  <section id="hava-gunluk-bolumu">
    <h2>7 günlük tahmin</h2>
    <div id="hava-gunluk-kartlar"></div>
  </section>
  <section id="hava-saatlik-bolumu">
    <h2>Saatlik rüzgar ve sıcaklık</h2>
    <canvas id="hava-sicaklik-grafik"></canvas>
    <canvas id="hava-ruzgar-grafik"></canvas>
    <canvas id="hava-yagis-grafik"></canvas>
  </section>
  <p id="hava-kaynak">Veri: Open-Meteo (ECMWF/DWD) · Bulut: Windy.com (EUMETSAT)</p>
</main>
<script src="js/depo.js"></script>
<script src="js/hava-yardimci.js"></script>
<script src="https://cdn.jsdelivr.net/npm/chart.js@4"></script>
<script src="js/hava.js"></script>
</body>
</html>
```

- [ ] **Step 2: `web/css/hava.css`'i yaz**

Mobil öncelikli, tek sütun düzen: `#hava-ust-bar` sabit üstte (logo yok, sadece geri butonu + başlık, `index.html`'deki `#ust-bar` ile benzer dolgu/renklerde); `#hava-windy-iframe` `width:100%`, `min-height:360px`, `border:none`; `#hava-gunluk-kartlar` yatay kaydırmalı flex satırı, her kart `.hava-gun-karti` sınıfıyla (`dataviz` becerisinin renk/stil rehberi grafik ve kartlara uygulanır); `canvas` elemanları `width:100%` ve aralarında boşluk; `#hava-kaynak` küçük gri metin, sayfa altında.

- [ ] **Step 3: Tarayıcıda doğrula**

`http://localhost:8000/hava.html` aç. Expected: başlık, geri butonu, boş (henüz `src`'siz) bulut kutusu, boş günlük kart alanı, üç boş canvas, altta kaynak atfı metni tam olarak "Veri: Open-Meteo (ECMWF/DWD) · Bulut: Windy.com (EUMETSAT)" görünür. Konsolda hata olmamalı (Task 5'in dosyaları henüz yoksa 404'ler beklenir, bu adımda sorun değil — ama varsa devam et).

- [ ] **Step 4: Commit**

```bash
git add web/hava.html web/css/hava.css
git commit -m "feat(hava): dashboard sayfasi iskeleti"
```

---

### Task 5: `hava.js` — dashboard verisi ve grafikler

**Files:**
- Create: `web/js/hava.js`

**Interfaces:**
- Consumes: `HavaYardimci.windyGommeUrl`, `HavaYardimci.openMeteoUrl`, `HavaYardimci.gunlukListesi`, `HavaYardimci.ilkGelecekSaatIndeksi`, `HavaYardimci.saatlikListesi` (Task 1); `Depo.kaydet`/`Depo.oku` (mevcut); Task 4'ün DOM kancaları; global `Chart` (CDN).
- Produces: yok (sayfa seviyesinde son halka).

- [ ] **Step 1: `web/js/hava.js`'i yaz**

Önce **dataviz** becerisini (renk paleti, grafik stil kuralları) oku ve üç grafiğin renklerini/eksen stilini ona göre uygula.

```js
var HavaSayfa = (function () {
  var ENLEM = 40.4, BOYLAM = 26.6;

  function suankiSaatStr() {
    var d = new Date();
    function pad(n) { return (n < 10 ? '0' : '') + n; }
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + 'T' + pad(d.getHours()) + ':00';
  }

  function gunlukKartlariCiz(gunler) {
    document.getElementById('hava-gunluk-kartlar').innerHTML = gunler.map(function (g) {
      return '<div class="hava-gun-karti"><div>' + g.tarih + '</div><div>' + g.ikon + '</div>' +
        '<div>' + g.maksSicaklik + '° / ' + g.minSicaklik + '°</div><div>' + g.yagisMm + ' mm</div></div>';
    }).join('');
  }

  // saatlikGrafikleriCiz(saatler): Chart.js ile uc grafik kurar/gunceller
  // (sicaklik: line, ruzgarHizi: bar + her noktada ruzgarYonu etiketi,
  // yagisMm: bar). Ayni canvas'a tekrar cizerken onceki Chart ornegini
  // destroy() ile kapat (sayfa yenilemeden iki kere veri gelebilir).

  function veriyiIsle(apiYaniti) {
    gunlukKartlariCiz(HavaYardimci.gunlukListesi(apiYaniti));
    var zamanDizisi = apiYaniti.hourly ? apiYaniti.hourly.time : [];
    var indeks = HavaYardimci.ilkGelecekSaatIndeksi(zamanDizisi, suankiSaatStr());
    saatlikGrafikleriCiz(HavaYardimci.saatlikListesi(apiYaniti, indeks, 24));
  }

  function baslat() {
    document.getElementById('hava-geri').addEventListener('click', function () { history.back(); });
    document.getElementById('hava-windy-iframe').src = HavaYardimci.windyGommeUrl(ENLEM, BOYLAM);

    var onbellek = Depo.oku('hava');
    if (onbellek) veriyiIsle(onbellek.veri);

    fetch(HavaYardimci.openMeteoUrl(ENLEM, BOYLAM))
      .then(function (r) { return r.json(); })
      .then(function (veri) { Depo.kaydet('hava', veri); veriyiIsle(veri); })
      .catch(function () { /* onbellek zaten islendiyse sorun yok */ });
  }

  return { baslat: baslat };
})();

document.addEventListener('DOMContentLoaded', function () { HavaSayfa.baslat(); });
```

- [ ] **Step 2: Tarayıcıda doğrula**

`http://localhost:8000/hava.html` yenile. Expected:
- Bulut kutusunda Windy haritası yüklenir, çiftlik bölgesi üzerinde bulut katmanı açık, Windy logosu görünür.
- 7 kart (bugün dahil), her biri tarih + ikon + maks/min sıcaklık + yağış mm ile dolu.
- Üç grafik (sıcaklık, rüzgar hızı+yönü, yağış) önümüzdeki ~24 saat için dolu ve okunur.
- DevTools → Network'ü kapatıp sayfayı yenile: kartlar/grafikler bu kez önbellekten (Task 2'nin doldurduğu `Depo` kaydından, eğer önce `index.html` açılmışsa) hemen görünür, boş kalmaz.

- [ ] **Step 3: Commit**

```bash
git add web/js/hava.js
git commit -m "feat(hava): dashboard verisi, windy iframe ve saatlik grafikler"
```
