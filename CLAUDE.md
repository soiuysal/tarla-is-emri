# Tarla İş Emri ve Harita Uygulaması — Yapım Dokümanı

> **Iso için kullanım:** Bu dosyayı boş bir klasöre `CLAUDE.md` adıyla koy, klasörü Claude Code'da aç ve şunu yaz:
> "CLAUDE.md'yi oku, Aşama 0'dan başla. Her aşamanın sonunda kabul kriterlerini benimle birlikte kontrol et."

---

## 1. Claude Code için çalışma kuralları

- **Kullanıcı geliştirici değil.** Terminal, git, Apps Script ve GitHub adımlarını sade Türkçeyle, tek tek anlat. Kullanıcının tarayıcıda yapması gereken işleri (giriş, izin verme, ayar açma) net talimatla iste ve tamamlandığını teyit etmeden devam etme.
- **Arayüz dili Türkçe.** Kodda tanımlayıcılar ASCII olabilir (`isEmri`, `tarlaId`), ama ekranda görünen her metin Türkçe olmalı.
- **Aşamaları sırayla yap.** Bir aşamanın kabul kriterleri sağlanmadan sonrakine geçme.
- **Gizlilik kuralları (bölüm 3) pazarlık konusu değil.** Bir özellik bu kurallarla çelişiyorsa yapma, kullanıcıya sor.
- **2027 Mahsul Planı dosyasına asla yazma.** Bu dosya sadece Aşama 1'deki içe aktarma fonksiyonu tarafından, sadece okunur.
- Kodda gizli bilgi tutma: token'lar, e-posta adresi ve dosya ID'leri Apps Script'in **Script Properties** bölümünde ya da Operasyon Sheet'inde dursun, repoda olmasın.
- Basit tut. Framework yok: düz HTML, CSS ve JavaScript, harita için Leaflet (CDN üzerinden). Build adımı olmasın.

---

## 2. Amaç ve kullanıcılar

Gelibolu/Evreşe'deki aile tarım işletmesinde (109 tarla, yaklaşık 1.130 dekar) tarla işlerinin planlanması ve sahada takibi.

| Rol | Kim | Ne yapar |
|---|---|---|
| Yönetici | Iso (Münih'ten) | İşleri Google Sheet'te planlar, yönetici haritasından canlı takip eder |
| Şoför | 2-3 kişi, iPhone ve Android | WhatsApp'tan gelen kişisel linkle açık işleri haritada görür, aralarında paylaşır, durumu günceller |

**Model: ortak iş havuzu.** İşler kişilere atanmaz. Tüm şoförler aynı açık iş listesini görür. Kimin hangi tarlaya gideceğine sahada kendileri karar verir. Yan yana tarlalarda ya da aynı tarlada birlikte çalışabilirler.

**Pilot:** Iso'nun babasıyla yapılacak.

---

## 3. Gizlilik kuralları (kesin)

1. Şoförler para, fiyat, maliyet, kira, tapu sahibi, hisse ya da yönetim türü (kendi yeri, icar) bilgisini **hiçbir yerde görmemeli**. Buna API yanıtları, sayfa kaynağı ve tarayıcı önbelleği de dahil.
2. Operasyon verisi **ayrı bir Google Sheet'te** durur: "Tarım Operasyon". Bu dosyada fiyat, kira ya da sahip kolonu **hiç olmaz**.
3. API yanıtları **beyaz liste** ile oluşturulur: sadece bölüm 7.3'te listelenen alanlar gönderilir. Sheet satırını olduğu gibi döndürmek yasak.
4. Tarlalar sekmesindeki `ic_not` kolonu sadece yönetici içindir ve şoför yanıtına girmez. Kaynaktaki "Not" kolonunda hisse ya da akraba payı bilgisi olabilir.
5. Repo herkese açık olabilir (GitHub Pages), bu yüzden **repoda hiçbir veri dosyası olmaz**: GeoJSON, tarla listesi, token yok. Tüm veriler token ile API'den gelir.
6. Konum: sadece uygulama açıkken ve şoför izin verdiyse alınır. Her şoförün **sadece son konumu** saklanır, geçmiş tutulmaz (bölüm 10).

---

## 4. Mimari

```
[Iso] ──düzenler──> [Google Sheet: Tarım Operasyon] <──okur/yazar── [Apps Script Web App (API)]
                                                                         ▲            ▲
                                                           JSON (fetch)  │            │
                                                 [Şoför sayfası]  [Yönetici sayfası]
                                                 (GitHub Pages, statik HTML/JS, Leaflet)
```

- **Frontend:** GitHub Pages'te statik site. Tek `index.html` ve birkaç JS/CSS dosyası. Mod URL'den belirlenir:
  - Şoför: `https://<kullanici>.github.io/<repo>/?s=<sofor_token>`
  - Yönetici: `https://<kullanici>.github.io/<repo>/?y=<yonetici_token>`
- **Backend:** Operasyon Sheet'ine bağlı (container-bound) Apps Script projesi, Web App olarak yayınlanır: "Execute as: Me", "Who has access: Anyone". Kimlik doğrulama token ile yapılır.
- **Neden Apps Script sayfası değil de GitHub Pages:** Apps Script HtmlService sayfaları iframe içinde açılıyor ve tarayıcı konum izni (`navigator.geolocation`) orada güvenilir çalışmıyor.
- **Geliştirme aracı:** Apps Script kodu `clasp` ile yerelden yönetilir. Kullanıcının bir kez https://script.google.com/home/usersettings adresinden "Google Apps Script API"yi açması gerekir.
- **Saat dilimi:** Tüm "bugün" hesapları **Europe/Istanbul** ile yapılır. Iso Münih'te olsa bile işletme Türkiye'de.

### Apps Script ile frontend arasındaki iletişim (önemli teknik notlar)
- GET: `fetch(API_URL + '?action=...&token=...')`
- POST: `Content-Type: text/plain;charset=utf-8` ile JSON string gönder. Böylece CORS preflight oluşmaz. Apps Script tarafında `JSON.parse(e.postData.contents)`.
- Yanıtlar `ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON)`.
- Apps Script yanıtı 302 ile googleusercontent'e yönlendirir. `fetch` bunu otomatik takip eder, sorun değil.
- Hata durumunda HTTP kodu ayarlanamaz, bu yüzden yanıt her zaman `{ ok: true|false, hata?: "..." }` biçiminde olur.
- Yazma işlemlerinde `LockService.getScriptLock()` kullan (2-3 şoför aynı anda basabilir).

---

## 5. Kaynak veriler (salt okunur)

**Dosya:** "2027 Mahsul Planı", ID `1rJfZEGWVvK4qSKmp9LDQX9xAklRCY1VQ9OxvSUbZDpA`

### 5.1 Sekme "Tarla Koordinatları" (başlık satırı 1, yaklaşık 109 satır)
| Kolon | Başlık | Kullanım |
|---|---|---|
| A | Tarla adı (xFarm) | Tarla adı (anahtar) |
| B | Mahsul 2027 (xFarm) | Mahsul (5 tarlada boş) |
| D | Çizim alanı (ha) | **Tek alan kaynağı.** `alan_da = D × 10` (dekar, 1 ondalık) |
| E, F | Tarla Listesi alanı (ha), Fark % | Okunmaz |
| G, H, I | Köy / Mahalle, Ada, Parsel | Eşleştirme ve kartta köy bilgisi |
| J, K | Merkez enlem, Merkez boylam | Merkez nokta |
| L | Yol tarifi | Formül: `=HYPERLINK("https://www.google.com/maps/dir/?api=1&destination="&J&","&K, ...)`. Değeri formülden okuma, J ve K'dan aynı URL'yi üret |
| M | Sınır (encoded polyline) | Google encoded polyline. Geometri için GeoJSON tercih edilir, bu yedek |
| N | Tarla Listesi'ndeki adı (farklıysa) | Okunmaz |
| O | Not | Sadece `ic_not`'a kopyalanır, şoföre gitmez |

**Yok sayılacak sekmeler:** Kira Listesi, Kira Detay, Kira Ödemeleri, Masraf Defteri, Masraf Özeti, Özet, Maliyet, Nakit Akışı, Girdi Fiyatları. Bunlar **hiç okunmaz**.

### 5.2 Sekme "Tarla Listesi"
**Hiç okunmaz.** Buradaki alanlar sahip bazlıdır (kira/ÇKS) ve bazı tarlalar bölünmüştür; operasyon için alan kaynağı Tarla Koordinatları'ndaki çizim alanıdır.

### 5.3 Sekme "Girdi Tablosu" (başlık satırı 5, veri satır 6'dan başlar)
| Kolon | Başlık | Kullanım |
|---|---|---|
| A | Kategori | Sadece şunlar alınır: Tohum, Gübre, Herbisit, Fungisit, İnsektisit, Yaprak gübresi. Boş kategorili satırlar (toplamlar) ve Yakıt, İşçilik, Makine, Hizmet atlanır |
| B | Girdi | Girdi adı |
| C | Birim | Birim. "kg (fiyat TL/ton)" gibi değerlerde parantez kısmı atılır: "kg" |
| E, F, G | Uygulama dozu: Buğday, Ayçiçeği, Kanola | Dekar başına varsayılan doz |

**D (Birim fiyat) ve H'den sonraki tüm kolonlar okunmaz.**

### 5.4 GeoJSON
Drive > Tarım > 06 Harita ve Koordinatlar > `tarlalar_xfarm_2026-12-04.geojson` (ID `1ME3y7EbyOsL924n1j0nMQjqLpjnRKWx_`)
- FeatureCollection, 109 Polygon, en fazla 60 köşe.
- properties: `ad`, `mahsul_2027`, `alan_ha`.
- **Dikkat:** `Kavak Erikli Trala-2` adı iki kez geçiyor. Eşleştirmede ada/parsel ya da merkez koordinatına en yakın olanı kullan. Görünen adlar benzersiz olmalı (ikincisine " (B)" ekle ve kullanıcıya bildir).

---

## 6. Operasyon dosyası: "Tarım Operasyon" (yeni Google Sheet)

Mahsul Planı ile aynı Drive klasörüne (Tarım) oluşturulur. **Şoförlerle paylaşılmaz.** Sadece Iso'nun hesabında durur.

### 6.1 Sekme `Tarlalar`
| Kolon | Açıklama |
|---|---|
| tarla_id | `T001`… İçe aktarmada bir kez atanır, **bir daha değişmez** |
| ad | Görünen benzersiz ad |
| mahsul | 2027 mahsulü |
| koy | Köy / Mahalle |
| ada, parsel | Eşleştirme için |
| alan_da | İşlenen alan (dekar) = Tarla Koordinatları "Çizim alanı (ha)" × 10. Doz ve toplam miktar hesabı buna göre yapılır. Iso elle düzeltebilir |
| merkez_enlem, merkez_boylam | |
| yol_tarifi_url | Google Maps yön linki (merkezden üretilir). İleride giriş noktası eklenirse Iso bu hücreyi değiştirir |
| geometri | GeoJSON geometry objesi (JSON string, tek hücre) |
| aktif | Evet/Hayır. Hayır olanlar haritada gösterilmez |
| ic_not | Sadece yönetici görür |

### 6.2 Sekme `Girdiler`
`girdi_adi`, `kategori`, `birim`, `doz_bugday`, `doz_aycicegi`, `doz_kanola`, `aktif`
Fiyat kolonu **yok**. Iso yeni girdi ekleyebilir.

### 6.3 Sekme `Is_Turleri`
Varsayılan değerler: İlaçlama, Gübreleme, Toprak işleme, Ekim, Hasat. Kolonlar: `is_turu`, `girdi_gerekir` (Evet/Hayır), `kisaltma` (İL, GÜ, Tİ, EK, HS). Iso listeyi genişletebilir.

### 6.4 Sekme `Is_Emirleri` (Iso'nun çalıştığı ana sekme)
| Kolon | Kim doldurur | Açıklama |
|---|---|---|
| is_id | Sistem | `IE-0001`. Yeni satırda `onEdit` ile otomatik atanır |
| planlanan_tarih | Iso | Tarih |
| tarla | Iso | Açılır liste (Tarlalar!ad) |
| is_turu | Iso | Açılır liste |
| alt_tur | Iso | Serbest metin: "pulluk", "diskaro", "2. ilaçlama" vb. |
| girdi_1, doz_1 | Iso | Girdi açılır listeden seçilir. Doz boşsa `onEdit`, tarlanın mahsulüne göre Girdiler'deki varsayılanı yazar |
| girdi_2, doz_2, girdi_3, doz_3 | Iso | Karışım için. Aynı kural geçerli |
| alan_da | Formül | Tarlalar'dan |
| toplam_ozet | Formül veya sistem | Örnek: "Enforcer 0,28 L/da × 12,5 da = 3,5 L + Defi …" |
| plan_notu | Iso | Şoföre görünen not |
| durum | Sistem (Iso da elle değiştirebilir) | Yapılacak / Başlandı / Yarım kaldı / Tamamlandı / İptal |
| ilerleme_yuzde | Sistem | 0, 25, 50, 75, 100 |
| baslayanlar | Sistem | Virgülle ayrılmış şoför adları |
| baslama_zamani | Sistem | İlk başlama zamanı |
| tamamlayan | Sistem | |
| tamamlanma_zamani | Sistem | |
| sofor_notu | Sistem | Şoförün yazdığı son not |
| son_guncelleme | Sistem | |

- Sistem kolonları gri arka planlı olsun ve uyarı korumalı (warning-only protection) yapılsın.
- Koşullu biçimlendirme: durum hücresi kırmızı, sarı ya da yeşil.
- Doz birimi her zaman **girdinin birimi / dekar** olarak yorumlanır.

### 6.5 Sekme `Soforler`
`ad`, `telefon`, `token`, `aktif`
- Token: en az 24 karakterlik rastgele dize. `yeniToken()` menü fonksiyonu üretir.
- Iso'nun linkleri kolayca WhatsApp'tan gönderebilmesi için bir `link` formül kolonu bulunur.
- Bir şoförün erişimini kesmek için `aktif = Hayır` yapılır ya da token yenilenir.

### 6.6 Sekme `Konumlar`
Her şoför için tek satır, üzerine yazılır: `sofor`, `enlem`, `boylam`, `dogruluk_m`, `zaman`.

### 6.7 Sekme `Kayitlar` (değişiklik günlüğü, sadece ekleme yapılır)
`zaman`, `is_id`, `sofor`, `eylem`, `onceki_durum`, `yeni_durum`, `deger`, `istemci_islem_id`
"Geri al" işlemi ve denetim için kullanılır.

### 6.8 Sekme `Ayarlar` (anahtar ve değer)
`yonetici_eposta`, `eposta_bildirimi` (Evet/Hayır), `yenileme_saniye` (20), `konum_saniye` (60), `saat_dilimi` (Europe/Istanbul).
Yönetici token'ı burada değil, **Script Properties**'te durur: `YONETICI_TOKEN`.

### 6.9 Özel menü: "Operasyon"
- Tarlaları içe aktar / güncelle
- Girdileri içe aktar / güncelle
- Yeni şoför token'ı üret
- Bugünün özeti (sadece bilgi kutusu)

---

## 7. API (Apps Script `doGet` / `doPost`)

### 7.1 Kimlik doğrulama
- Her istekte `token` alanı zorunlu. Token önce `Soforler` sekmesinde (aktif = Evet) aranır, sonra Script Properties'teki `YONETICI_TOKEN` ile karşılaştırılır.
- Eşleşmezse `{ ok:false, hata:"yetkisiz" }` döner ve hiçbir veri gönderilmez.
- Okunan token'ları Apps Script `CacheService`'te 5 dakika önbelleğe al.

### 7.2 Eylemler
| Eylem | Yöntem | Rol | Açıklama |
|---|---|---|---|
| `tarlalar` | GET | şoför, yönetici | Aktif tarlaların geometrisi ve temel bilgisi, yanında `surum` (içerik hash'i). İstemci bunu önbelleğe alır, sürüm değişmedikçe yeniden indirmez |
| `durum` | GET | şoför, yönetici | Görünür iş emirleri, diğer şoförlerin konumları, sunucu zamanı, ayarlar (yenileme süresi) |
| `basla` | POST | şoför | `is_id`. Durumu Başlandı yapar, adı `baslayanlar`'a ekler (zaten varsa ekleme yapmaz) |
| `yarim` | POST | şoför | `is_id`, `yuzde` (25, 50 veya 75), `not?`. Durumu Yarım kaldı yapar |
| `tamamla` | POST | şoför | `is_id`, `not?`. Durumu Tamamlandı yapar. Zaten tamamlanmışsa hata vermez: `{ok:true, zatenTamam:true, tamamlayan, zaman}` |
| `geri_al` | POST | şoför, yönetici | `is_id`. `Kayitlar`'daki son durum değişikliğini geri alır. Şoför sadece kendi son işlemini ve son 30 dakika içindekini geri alabilir |
| `not_ekle` | POST | şoför | `is_id`, `not` |
| `konum` | POST | şoför | `enlem`, `boylam`, `dogruluk_m`. `Konumlar`'daki satırın üzerine yazar |
| `ozet` | GET | yönetici | Günün sayıları, şoför başına tamamlanan iş sayısı. Yönetici ayrıca tarih aralığı filtresiyle `durum` çağırabilir |
| `gecmis` | GET | yönetici | `is_id`. O iş emrinin `Kayitlar`'daki tam değişiklik geçmişi (yönetici ekranı iş kartında) |

- Her POST bir `istemci_islem_id` (UUID) taşır. Aynı id ikinci kez gelirse işlem tekrarlanmaz ve önceki sonuç döner. Bu, çevrimdışı kuyruktan gelen tekrar denemeleri için gerekli.
- Her durum değişikliği `Kayitlar`'a yazılır.
- `tamamla` sonrasında `eposta_bildirimi = Evet` ise `MailApp` ile yöneticiye kısa e-posta gider: "Ahmet — Alasdere — İlaçlama tamamlandı (14:32)".

### 7.3 Şoföre gönderilen alanlar (beyaz liste)
**Tarla:** `tarla_id`, `ad`, `koy`, `mahsul`, `alan_da`, `merkez`, `yol_tarifi_url`, `geometri`
**İş emri:** `is_id`, `tarla_id`, `planlanan_tarih`, `is_turu`, `kisaltma`, `alt_tur`, `alan_da`, `girdiler` [{`ad`, `doz`, `birim`, `toplam`}], `plan_notu`, `durum`, `ilerleme_yuzde`, `baslayanlar`, `baslama_zamani`, `tamamlayan`, `tamamlanma_zamani`, `sofor_notu`
**Konum:** `sofor`, `enlem`, `boylam`, `zaman`
**Geçmiş** (`gecmis` eylemi, sadece yönetici): `is_id`, `zaman`, `sofor`, `eylem`, `onceki_durum`, `yeni_durum`, `deger`

Başka hiçbir alan gönderilmez. `ic_not`, `ada`, `parsel` ve telefon numaraları bu listede yoktur.

`durum` yanıtında yöneticiye ek olarak `sheet_url` (Operasyon Sheet'inin linki) gönderilir; bu alan şoföre hiç gönderilmez ve repoda sabit olarak durmaz, sadece kimlik doğrulanmış API yanıtında gelir (bölüm 9, 12).

### 7.4 Görünürlük kuralları (`durum` eylemi)
- Şoför görür: durumu Yapılacak, Başlandı ya da Yarım kaldı olan ve `planlanan_tarih <= bugün` olan işler (bitmeyen işler açık kalır), artı **bugün** tamamlanan işler (yeşil göstermek için).
- Gelecek tarihli ve İptal durumundaki işler şoföre görünmez.
- Yönetici varsayılan olarak aynısını görür, ek olarak tarih filtresiyle gelecek ve geçmiş işleri de görebilir.

---

## 8. Şoför ekranı

**Genel:** Mobil öncelikli, büyük dokunma alanları (en az 48px), güneşte okunur yüksek kontrast, tek elle kullanım.

### 8.1 Harita (ana ekran)
- Leaflet. Altlıkta OpenStreetMap, sağ üstte "Uydu" geçişi (ör. Esri World Imagery; kullanım koşullarını ve atıf gereksinimini kontrol et).
- İşi olan tarlalar dolgu rengiyle gösterilir:
  - 🔴 Yapılacak `#d32f2f`
  - 🟡 Başlandı veya Yarım kaldı `#f9a825` (yarımda % etiketi)
  - 🟢 Bugün tamamlandı `#2e7d32`
- İşi olmayan aktif tarlalar ince gri çizgiyle gösterilir (yön bulmak için).
- Tarla etiketi: iş türü kısaltması ve kısa ad, örneğin "İL · Alasdere". Yakınlaştırınca görünür.
- Üstte iş türü filtresi (çipler) ve özet satırı: "Açık 7 · Devam 2 · Bugün biten 4".
- Bir tarlada birden fazla açık iş varsa en kritik durumun rengi kullanılır. Kartta işlerin hepsi listelenir.

### 8.2 Tarla kartı (tarlaya dokununca alttan açılır)
- Tarla adı, köy, mahsul, alan (da), varsa kullanıcıya uzaklığı ("1,2 km")
- Her açık iş için:
  - İş türü ve alt tür, planlanan tarih
  - Girdiler: "Enforcer 0,28 L/da → toplam 3,5 L" (karışımsa her biri ayrı satırda)
  - Plan notu
  - Durum bilgisi: "Ahmet başladı 10:15", "%50 yarım kaldı — Mehmet"
  - Butonlar: **Başladım**, **Yarım kaldı** (25/50/75 seçimi ve not), **Tamamlandı** (onay penceresi)
  - Tamamlandıktan sonra 30 dakika boyunca **Geri al**
- **Yol tarifi** butonu `yol_tarifi_url`'yi yeni sekmede açar (telefonda Google Maps uygulaması açılır).

### 8.3 Liste görünümü
Haritaya alternatif sekme: açık işler önce, kullanıcıya en yakın olan üstte.

### 8.4 Diğer
- **En yakın açık tarla** butonu (konum izni varsa) haritayı oraya götürür ve kartı açar.
- Sayfa `yenileme_saniye`'de bir (varsayılan 20) `durum`'u çeker. Sayfa arka plandayken çekmez, öne gelince hemen yeniler.
- Başkasının yaptığı bir değişiklik geldiğinde kısa bir bildirim gösterilir: "Mehmet — Sogutdere tamamlandı".
- İlk açılışta: "Merhaba Ahmet" ve konum açıklaması (bölüm 10).

---

## 9. Yönetici ekranı

Aynı uygulama, `?y=` ile açılır. v1'de **sadece görüntüleme ve geri alma** yapılır, planlama Sheet'te kalır.
- Tüm şoförlerin konumları isim etiketli noktalar olarak gösterilir, son görülme süresiyle: "Ahmet · 2 dk önce". 15 dakikadan eskiyse gri, 2 saatten eskiyse gizli.
- Tarih filtresi: Bugün (varsayılan) / Yarın / Bu hafta / Seçilen tarih.
- Özet paneli: toplam iş, yapılacak, devam eden, biten; şoför başına bugün biten iş sayısı; kalan toplam dekar.
- İş kartında ek olarak tam geçmiş (`Kayitlar`'dan) gösterilir.
- Sheet'i açan bir link butonu.

---

## 10. Konum

- Şoför ekranında **"Konumumu paylaş"** anahtarı bulunur, varsayılan durumu kapalıdır. İlk açılışta kısa açıklama gösterilir:
  > "Konumun sadece bu sayfa açıkken alınır. Diğer şoförler ve yönetici son konumunu haritada görür. Konum geçmişi saklanmaz. İstediğin zaman kapatabilirsin."
- Anahtar açıkken `watchPosition` (yüksek doğruluk) ile kullanıcının kendi noktası anlık gösterilir. Sunucuya `konum_saniye`'de bir (varsayılan 60) ya da 50 metreden fazla hareket edilince gönderilir.
- Sayfa gizlenince (`visibilitychange`) gönderim durur. iPhone arka planda zaten durdurur, bu beklenen bir davranış.
- Sunucuda her şoför için sadece son konum tutulur. **Geçmiş tabloya yazılmaz.**
- Anahtar kapatılınca istemci `konum` eylemini `{sil:true}` ile çağırır ve satır temizlenir.
- İzin reddedilirse uygulama konumsuz çalışmaya devam eder. Uzaklık ve "en yakın" özellikleri gizlenir.

---

## 11. Zayıf çekim ve çevrimdışı dayanıklılık (v1'de zorunlu)

- **PWA:** `manifest.json` (ana ekrana ekleme) ve uygulama dosyalarını önbelleğe alan bir service worker.
- Son başarılı `tarlalar` ve `durum` yanıtları `localStorage`'da tutulur (try/catch ile). Bağlantı yokken ekran bu veriyle açılır ve üstte "Çevrimdışı — son güncelleme 10:42" uyarısı görünür.
- **Giden kuyruk:** Her POST önce `localStorage` kuyruğuna yazılır (`istemci_islem_id` ile), ekran iyimser olarak hemen güncellenir. Sonra gönderilir. Başarısız olursa 15 saniyede bir ve `online` olayında yeniden denenir.
- Üstte bekleyen işlem sayacı: "Gönderilmeyi bekliyor: 2".
- Sunucu "zaten tamam" yanıtı dönerse yerel durum sunucudakiyle değiştirilir ve şoföre bilgi verilir.

---

## 12. Güvenlik özeti

- Token'lar tahmin edilemez olmalı (crypto rastgele, en az 24 karakter).
- Token'lar loglara ya da hata mesajlarına yazılmaz.
- Yönetici token'ı sadece Script Properties'te tutulur.
- Repo herkese açık olabilir: içinde sadece kod ve `API_URL` bulunur (`config.js`). API_URL'nin bilinmesi token olmadan bir şey sağlamaz.
- Web app dağıtımı her kod değişikliğinden sonra **aynı deployment** güncellenerek yapılır, böylece URL değişmez. Bunu Claude Code yapar ve kullanıcıya açıklar.

---

## 13. Aşamalar ve kabul kriterleri

### Aşama 0 — Hazırlık
- [ ] Node.js kurulu, `clasp` yüklü, kullanıcı `clasp login` ile Drive'daki aynı Google hesabına girdi
- [ ] Apps Script API kullanıcı ayarlarından açıldı
- [ ] GitHub hesabı var, repo oluşturuldu (adı: `tarla-is-emri`)
- [ ] Proje klasör yapısı: `/apps-script` (clasp), `/web` (GitHub Pages kaynağı)

### Aşama 1 — Operasyon Sheet'i ve içe aktarma
- [ ] "Tarım Operasyon" Sheet'i Tarım klasöründe oluşturuldu, bölüm 6'daki sekmeler ve başlıklar hazır
- [ ] Menüden içe aktarma: 109 tarla `Tarlalar`'da, benzersiz adlarla, geometrileri dolu (aynı adlı tarla için kullanıcıya rapor verildi)
- [ ] Her tarlada `alan_da` = çizim alanı (ha) × 10; toplam yaklaşık 1.131 da (GeoJSON `alan_ha` toplamı 113,1 ile uyumlu)
- [ ] Tarla Listesi sekmesi hiç okunmadı
- [ ] `Girdiler`: sadece izin verilen kategoriler, dozlar doğru, **fiyat kolonu yok**
- [ ] `Is_Emirleri`'nde açılır listeler çalışıyor; girdi seçilince doz otomatik geliyor; `is_id` otomatik atanıyor
- [ ] İçe aktarma tekrar çalıştırılınca mevcut `tarla_id`'ler değişmiyor, Iso'nun elle düzelttiği `alan_da` ve `yol_tarifi_url` ezilmiyor
- [ ] Mahsul Planı dosyasının revizyon geçmişinde yeni bir değişiklik yok (yazma yapılmadığının kanıtı)

### Aşama 2 — API
- [ ] Web App yayınlandı; geçersiz token ile `yetkisiz` dönüyor
- [ ] `tarlalar` ve `durum` yanıtlarında **sadece** 7.3'teki alanlar var (otomatik test: yanıttaki anahtarlar beyaz listeyle karşılaştırılır)
- [ ] `basla`, `yarim`, `tamamla`, `geri_al`, `not_ekle` Sheet'i doğru güncelliyor ve `Kayitlar`'a yazıyor
- [ ] Aynı `istemci_islem_id` ile iki istek tek kayıt oluşturuyor
- [ ] Aynı işe aynı anda iki `tamamla` gelince tek tamamlayan kaydediliyor

### Aşama 3 — Şoför ekranı (konum hariç) ve çevrimdışı kuyruk
- [ ] iPhone Safari ve Android Chrome'da açılıyor, harita ve renkler doğru
- [ ] Kart, butonlar, yol tarifi, liste görünümü ve filtre çalışıyor
- [ ] İki telefonla test: birinde basılan "Tamamlandı" diğerinde 30 saniye içinde yeşile dönüyor
- [ ] Uçak modunda "Tamamlandı" basılıyor, bağlantı gelince Sheet'e yazılıyor
- [ ] Sayfa kaynağında ve ağ yanıtlarında fiyat, kira ya da sahip bilgisi yok

### Aşama 4 — Yönetici ekranı ve e-posta
- [ ] Tarih filtresi, özet ve geçmiş çalışıyor
- [ ] E-posta bildirimi açılıp kapatılabiliyor

### Aşama 5 — Konum
- [ ] Açıklama metni, açma ve kapama anahtarı, kendi noktası, diğer şoförlerin noktaları ve son görülme süresi çalışıyor
- [ ] `Konumlar`'da her şoför için tek satır var; kapatınca satır siliniyor
- [ ] En yakın açık tarla ve uzaklık bilgisi çalışıyor

### Aşama 6 — Pilot hazırlığı
- [ ] Iso için 1 sayfalık "Nasıl kullanılır" (iş girme, token üretme, link gönderme)
- [ ] Şoförler için WhatsApp'a yapıştırılacak kısa Türkçe talimat ve link mesajı şablonu
- [ ] Gerçek tarlalarla 3-5 iş emriyle uçtan uca deneme

---

## 14. v1 kapsamı dışında (yapma)

- Uygulama içinden iş planlama ekranı (Sheet yeterli)
- WhatsApp API ile otomatik mesaj
- Konum geçmişi ya da arka planda sürekli takip
- "Tamamlandı" anındaki konumla doğrulama (v2 adayı)
- Hasatta verim veya römork verisi (v2 adayı)
- XAG APC2 entegrasyonu (tablet internete bağlı değil)
- Stok takibi, hava durumu, maliyet hesabı
- Mahsul Planı'na geri yazma

---

## 15. Açık noktalar (Iso'ya sor, tahmin etme)

1. `Kavak Erikli Trala-2` için iki tarlaya hangi adlar verilecek?
2. Mahsulü boş 5 tarlada varsayılan doz nasıl belirlenecek? (Önerilen: dozu Iso elle girer)
3. Uydu altlığı için hangi servisin kullanılacağı (kullanım koşullarına göre)
