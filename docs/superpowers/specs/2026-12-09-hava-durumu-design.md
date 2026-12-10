# Hava Durumu Dashboard'u — Tasarım

## Amaç ve neden

Iso ve şoförler, tarla işlerini (ilaçlama, ekim, hasat) planlarken rüzgar,
yağış ve sıcaklığı bilmek istiyor. Şu an bu bilgiyi uygulama dışında
(WetterOnline gibi sitelerden) alıyorlar. Hedef: bölge için güncel hava
durumunu ana ekranda bir bakışta görmek, dokununca günlere/saatlere göre
tahmini ve hareketli bulut görüntüsünü ayrı bir sayfada görebilmek.

Bu özellik tüm tarlalar için **tek bir bölgesel değerdir** (tarla başına
değil) — çiftlik tek bir bölgede (Gelibolu/Evreşe), zaten haritanın
varsayılan merkezi olan `[40.4, 26.6]` (`web/js/harita.js:84`) kullanılır.

## Kapsam ve gizlilik

Bu veri **tamamen kamuya açık, bölgesel hava verisi** — tarla, iş emri,
fiyat ya da sahiplik bilgisi içermiyor. CLAUDE.md bölüm 3'teki gizlilik
kuralları bu özelliği etkilemiyor: Apps Script API'ye, token'a ya da
Operasyon Sheet'ine hiç dokunmadan, tarayıcıdan doğrudan iki ücretsiz dış
kaynağa gidilir:

- **Open-Meteo** (`api.open-meteo.com`) — sıcaklık, rüzgar, yağış verisi.
  API key gerekmiyor, CORS açık, ücretsiz.
- **Windy.com embed** (`embed.windy.com` iframe) — hareketli bulut/uydu
  görüntüsü. API key gerekmiyor (kişisel/ticari olmayan kullanım için
  ücretsiz embed widget'ı), EUMETSAT uydu verisini kullanıyor.

Hem şoför hem yönetici ekranı aynı paylaşımlı `#ust-bar` başlığını
kullandığı için (`web/index.html:25-30`), widget tek bir yerde eklenince
otomatik olarak her iki rolde de görünür — ayrı bir yönetici/şoför
mantığı gerekmiyor.

## Hedefler

- Ana ekranda (üst bar) güncel sıcaklık + hava ikonu her zaman görünür.
- Dokununca küçük bir menü açılır: "📈 Hava tahminini gör".
- O menüden ayrı bir dashboard sayfasına gidilir:
  - Hareketli bulut/uydu görüntüsü (Windy embed)
  - Günlere göre sıcaklık (min/maks), 7 gün
  - Saatlik rüzgar hızı + yönü (yakın 48 saat)
  - Saatlik/günlük yağış miktarı. Yağış grafiğinin tavanı en az 5 mm'dir
    (az yağış çok görünmesin), aşılırsa büyür; yağışlı günde grafiğin üstünde
    günün beklenen toplamı yazar (2026-12-11)
  - Sıcaklık ekseni en az -10…40°, rüzgar tavanı en az 50 km/s (günler
    karşılaştırılabilsin). Sıcaklık grafiğinde her saat kendi derecesinin
    rengindedir: -5 mavi, 35 koyu kırmızı (2026-12-11)
- Zayıf çekimde: son başarılı veri `localStorage`'da tutulur, widget hiç
  boş kalmaz (CLAUDE.md bölüm 11'deki genel yaklaşımla aynı).

## Kapsam dışı (bu adımda yapılmayacak)

- Tarla başına ayrı hava durumu (bölge tek, fark anlamsız küçük).
- Windy iframe'in içindeki katmanları (rüzgar/yağış/bulut) kendi arayüzümüzle
  değiştirmek — Windy'nin kendi katman seçicisi kullanılacak.
- Sprey/ilaçlama için otomatik "uygun gün" uyarısı (v2 adayı, CLAUDE.md
  bölüm 14 ruhuna uygun olarak not edilir ama şimdi yapılmıyor).
- Apps Script tarafında herhangi bir değişiklik — bu özellik backend'e
  hiç dokunmuyor.

## Değerlendirilen yaklaşımlar

**Bulut görüntüsü için:**
1. **Windy.com embed (seçildi)** — WetterOnline'daki görünüme en yakın,
   gerçek EUMETSAT uydu animasyonu, key'siz, en az kod. Dezavantaj: dış
   site arayüzü kendi tasarımımıza uymuyor, internet gerektiriyor
   (zaten dashboard sayfası tamamen online bir özellik).
   **Lisans notu (Iso'ya soruldu, 2026-12-09, kabul edildi):** Windy'nin
   destek forumunda personeli embed'in "medya/web sitesi" için olduğunu,
   "uygulamalarda" kullanılamayacağını söylüyor (resmi ToS metni net
   değil, sadece forum cevapları var, cevaplar da birbiriyle çelişiyor).
   `hava.html` paket bir uygulama değil, sade bir web sayfası olduğu ve
   küçük/özel/ticari olmayan bir araç olduğu için risk kabul edildi.
   **Builder şartı:** Windy logosu/linki embed içinde değiştirilmeden,
   görünür bırakılacak (personelin tekrarladığı tek şart bu).
2. RainViewer radar katmanı (kendi Leaflet haritamızda) — tamamen bizim
   kontrolümüzde ama "bulut" değil "yağış radarı" gösteriyor, yağmursuz
   bulutlu günde boş görünür. Iso ile konuşulup elendi.
3. Open-Meteo'nun saatlik bulut-kapalılık yüzdesinden kendi görselimiz —
   dış bağımlılık yok ama görsel olarak istenen "gerçek görüntü" değil.
   Elendi.

**Sıcaklık/rüzgar/yağış verisi için:** tek sensiz seçenek — Open-Meteo,
key'siz ve günlük+saatlik veriyi tek çağrıda veriyor.

**Grafik çizimi için:** build adımı yasak (CLAUDE.md bölüm 1), proje
zaten CDN script etiketleriyle çalışıyor (Leaflet). Chart.js'i CDN'den
(`<script src="https://cdn.jsdelivr.net/npm/chart.js">`) yüklemek, elle
SVG çizmekten çok daha az kod ve bakım demek. Grafik renk/stil kuralları
için `dataviz` beceri rehberi uygulanacak (uygulama sırasında).

## Mimari ve dosyalar (benim kararım)

Mevcut projenin "bir konu, bir dosya" kuralına uyuyor (konum.js, olcum.js,
tarla-ciz.js gibi):

- **`web/index.html`**: `#ust-bar` içine hava rozeti butonu + altında küçük
  açılır menü (`.tarla-ekle-menu` ile aynı CSS deseni, `#hava-menu`).
- **`web/js/hava-widget.js`** (yeni, index.html'de yüklenir, `sw.js`
  `ONBELLEK_DOSYALARI`'na eklenir çünkü ana uygulamanın bir parçası):
  Open-Meteo'dan güncel durumu çeker, rozeti doldurur, menüyü açar/kapatır,
  `hava.html`'e link verir. 30 dakikada bir tazeler (CLAUDE.md bölüm 11
  ruhuna uygun — zayıf çekimde gereksiz veri çekmemek için `durum`'un 20
  saniyelik döngüsünden bağımsız, çok daha seyrek).
- **`web/hava.html`** (yeni, `finans.html` gibi ayrı statik sayfa,
  `sw.js`'in önbellek listesine girmez — zaten tamamen online bir özellik):
  başlık + geri butonu, Windy iframe, 7 günlük kart satırı, saatlik
  grafikler, kaynak atfı ("Veri: Open-Meteo (ECMWF/DWD) · Bulut: Windy.com
  (EUMETSAT)"). Token gerektirmiyor, hiçbir API_URL çağrısı yapmıyor.
- **`web/js/hava.js`** (yeni, sadece `hava.html` yükler): Open-Meteo'dan
  7 günlük + saatlik veriyi çeker, Chart.js ile çizer, Windy iframe URL'sini
  sabit merkez koordinatıyla kurar.
- **`web/css/hava.css`** (yeni, sadece `hava.html` yükler): dashboard
  düzeni. `style.css`'e dokunmuyoruz (sadece üst bardaki rozet/menü için
  küçük bir ekleme `style.css`'e gidiyor, çünkü o `index.html`'in parçası).

**Veri noktası:** sabit `40.4, 26.6` (haritanın varsayılan merkeziyle
aynı nokta, `Sabitler.gs` ya da Sheet'e yeni bir alan eklemeye gerek yok).

**Geri dönüş:** `hava.html`'deki geri butonu `history.back()` kullanır —
token/mod bilgisi taşımaya gerek yok çünkü sayfa kimlik doğrulaması
gerektirmiyor.

## Builder'a kalanlar

- Hava ikonu eşlemesi (Open-Meteo `weathercode` → emoji): mantıklı bir
  eşleme kur (☀️🌤️☁️🌧️⛈️❄️ gibi), tam liste önemli değil.
- Rüzgar yönünü göstermek için ok ikonu mu yoksa pusula harfi mi (örn.
  "12 km/s KB") kullanılacağı: ikisi de kabul edilir, hangisi daha az kod
  gerektiriyorsa o seçilsin.
- Chart.js sürümü/CDN linkinin tam hali.
- Hata durumunda (Open-Meteo'ya erişilemiyorsa) rozette ne gösterileceği:
  son önbellekteki değer + yaşını gösteren küçük bir not (CLAUDE.md bölüm
  11'deki "Çevrimdışı — son güncelleme 10:42" deseniyle tutarlı).
