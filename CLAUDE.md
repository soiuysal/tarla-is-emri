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

Gelibolu/Evreşe'deki aile tarım işletmesinde (108 tarla, yaklaşık 1.127 dekar) tarla işlerinin planlanması ve sahada takibi.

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
7. Finans verisi (alım, ödeme, kira, maliyet, stok) **yalnız yöneticidedir ve Supabase'te** durur (bölüm 16). Şoför API'sine, `index.html`'e ve bu sayfanın JS dosyalarına hiç girmez; `finans/test/gizlilik.test.mjs` bunu her testte denetler. **Bilinen açık (kabul edildi, 2026-12-06):** `web/sw.js` kökte çalıştığı için finans sayfasının Supabase yanıtları da yönetici cihazının tarayıcı önbelleğine yazılır; bkz. bölüm 16.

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
- **Çözüldü:** `Kavak Erikli Trala-2`, kaynak "Tarla Koordinatları" sekmesinde aynı köy/ada/parselde iki kez geçiyordu (biri mahsulsüz, xFarm'ın mükerrer kaydı) — içe aktarma bunu otomatik ayıklıyor: aynı (ad, köy, ada, parsel) kombinasyonu birden fazla kez geçerse mahsullu olan satır alınır, diğeri atlanır ve kullanıcıya rapor edilir (bkz. `IceAktarTarlalar.gs`). Sonuçta tek bir "Kavak Erikli Trala-2" tarlası var; ikinci bir isim ya da "(B)" soneki gerekmedi (bkz. bölüm 15).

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
| kaynak | Boş = Mahsul Planı'ndan; `uygulama` = uygulamada çizilen; `sinir` = sınırı uygulamada düzeltilen (içe aktarma geometriyi korur) |
| kaynak_ad | Adı uygulamada ya da Sheet'te değiştirilen tarlanın kaynak dosyadaki adı; içe aktarma bununla eşleştirir |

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
| tarla_id | Sistem | Seçilen tarlanın kodu. Bağlantı ada göre değil koda göre kurulur; ad yalnız etikettir |
| bitis_tarihi | Iso | İsteğe bağlı son gün. Boşsa iş tek günlüktür. Şoför görünürlüğü yine planlanan_tarih'e göredir |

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

- `tarla_ekle`, `tarla_guncelle`, `tarla_duzenle` (POST) ve `tarla_isleri` (GET) yalnız yöneticidedir. `tarla_duzenle` adı ve/veya sınırı değiştirir; açık iş emirlerinin alanını ve toplamlarını yeniler, tamamlanan ve iptal işler eski alanla kalır.
- `is_secenekleri` (GET), `is_olustur`, `is_guncelle` ve `is_iptal` (POST) yalnız yöneticidedir. Güncelleme ve iptal bir ya da birden fazla iş alır (`is_idler`), yalnız başlanmamış işleri etkiler ve güncellemede yalnız gönderilen alanlar değişir. Birlikte açılan işler `Kayitlar`'daki ortak `is_olustur` işlem kimliğiyle tanınır (`durum` + `tumu=1` yanıtında `grup_id`). `is_olustur` seçilen tarlaların her birine bir iş emri yazar; dozu boş girdi tarlanın mahsulüne göre dolar. `durum` yöneticide `tumu=1` ile tüm işleri döndürür.
- Her POST bir `istemci_zamani` (şoförün dokunduğu an, ms) taşır; `basla` ve `tamamla` `baslama_zamani`/`tamamlanma_zamani`'ni buna göre yazar (çevrimdışı kuyruktan geç gelse de gerçek zaman). Gelecek ya da 7 günden eski değer yok sayılır, sunucu saati kullanılır. `Kayitlar.zaman` ise sunucuya ulaşma zamanıdır; ikisinin farkı gecikmeyi verir.
- Her POST bir `istemci_islem_id` (UUID) taşır. Aynı id ikinci kez gelirse işlem tekrarlanmaz ve önceki sonuç döner. Bu, çevrimdışı kuyruktan gelen tekrar denemeleri için gerekli.
- Her durum değişikliği `Kayitlar`'a yazılır.
- `tamamla` sonrasında `eposta_bildirimi = Evet` ise `MailApp` ile yöneticiye kısa e-posta gider: "Ahmet — Alasdere — İlaçlama tamamlandı (14:32)".

### 7.3 Şoföre gönderilen alanlar (beyaz liste)
**Tarla:** `tarla_id`, `ad`, `koy`, `mahsul`, `alan_da`, `merkez`, `yol_tarifi_url`, `geometri`
**İş emri:** `is_id`, `tarla_id`, `planlanan_tarih`, `is_turu`, `kisaltma`, `alt_tur`, `alan_da`, `girdiler` [{`ad`, `doz`, `birim`, `toplam`}], `plan_notu`, `durum`, `ilerleme_yuzde`, `baslayanlar`, `baslama_zamani`, `tamamlayan`, `tamamlanma_zamani`, `sofor_notu`
**Konum:** `sofor`, `enlem`, `boylam`, `zaman`
**Geçmiş** (`gecmis` eylemi, sadece yönetici): `is_id`, `zaman`, `sofor`, `eylem`, `onceki_durum`, `yeni_durum`, `deger`

Başka hiçbir alan gönderilmez. `ic_not`, `ada`, `parsel` ve telefon numaraları bu listede yoktur.

Yöneticiye giden iş emrinde ayrıca `bitis_tarihi` vardır; şoföre gönderilmez.

`durum` yanıtında yöneticiye ek olarak `sheet_url` (Operasyon Sheet'inin linki) gönderilir; bu alan şoföre hiç gönderilmez ve repoda sabit olarak durmaz, sadece kimlik doğrulanmış API yanıtında gelir (bölüm 9, 12).

### 7.4 Görünürlük kuralları (`durum` eylemi)
- Şoför görür: durumu Yapılacak, Başlandı ya da Yarım kaldı olan ve `planlanan_tarih <= bugün` olan işler (bitmeyen işler açık kalır), artı **bugün** tamamlanan işler (yeşil göstermek için).
- Gelecek tarihli ve İptal durumundaki işler şoföre görünmez.
- Yönetici varsayılan olarak aynısını görür, ek olarak tarih filtresiyle gelecek ve geçmiş işleri de görebilir.

---

## 8. Şoför ekranı

**Genel:** Mobil öncelikli, büyük dokunma alanları (en az 48px), güneşte okunur yüksek kontrast, tek elle kullanım. Üstte iki sekme: **Tarlalarım** ve **Faaliyet** (bkz. `index.html` `#ust-sekme-bar`).

### 8.1 Tarlalarım sekmesi
- Leaflet haritası, tüm aktif tarlaları gösterir; iş durumunu **hiç** göstermez (`harita.js`'teki Tarlalarım örneği boş iş listesiyle çağrılır).
- Her tarla o yılki mahsule göre boyanır ve merkezine küçük bir **mahsul rozeti** konur (`MAHSUL_BILGI`: Buğday 🌾 sarı, Ayçiçeği 🌻 mor, Kanola mavi görsel ikon). Mahsulü boş/bilinmeyen tarlalar gri ince çizgiyle gösterilir, rozetsiz.
- Rozet boyutu sabittir (16px); sadece zoom 15'in altına inince tamamen gizlenir, yakınlaşınca geri gelir.
- Altında **mahsul lejantı**: her mahsül için rozet + ad + toplam dekar (ör. "🌾 Buğday · 420,5 da"). Varsayılan kompakt görünür, tıklanınca dekar değerleri açılır/kapanır.

### 8.2 Faaliyet sekmesi
- Üstte iş türü filtre çipleri ("Tümü" + görünen iş türleri). Bir iş türü seçilince, o türde `alt_tur`'u olan işler varsa **ikinci kademe** alt_tur çipleri belirir (ör. İlaçlama seçiliyken "1. ilaçlama" / "2. ilaçlama").
- Altında **Faaliyet özeti** satırı: aktif filtreye göre değişen toplam alan ve tamamlanma yüzdesi (ör. "180,0 da ilaçlama · tamamlanan %40"); tıklanınca toplam/tamamlanan/kalan alan ve Yapılacak/Devam/Tamamlandı iş sayılarını gösteren bir detay açılır.
- **Harita** / **Liste** alt-sekmeleri:
  - **Harita:** aynı Leaflet altyapısı, ama işi olan tarlalar durumuna göre boyanır:
    - 🔴 Yapılacak `#d32f2f`
    - 🟡 Başlandı veya Yarım kaldı `#f9a825`
    - 🟢 Bugün tamamlandı `#2e7d32`
    İşi olmayan aktif tarlalar ince gri çizgiyle gösterilir. Bir tarlada birden fazla açık iş varsa en kritik durumun rengi kullanılır (Yapılacak > Başlandı/Yarım kaldı > Tamam). Haritada tarla adı **sürekli görünmez**; tarlaya dokununca kart açılır.
  - **Liste:** açık işler önce, filtreyle uyumlu.

### 8.3 Tarla kartı (tarlaya dokununca alttan açılır)
- Tarla adı, köy, mahsul, alan (da), varsa kullanıcıya uzaklığı ("1,2 km")
- Her açık iş için:
  - İş türü ve alt tür, planlanan tarih
  - Girdiler: "Enforcer 0,28 L/da → toplam 3,5 L" (karışımsa her biri ayrı satırda)
  - Plan notu
  - Durum bilgisi: "Ahmet başladı 10:15", "%50 yarım kaldı — Mehmet"
  - Butonlar: **Başladım**, **Yarım kaldı** (25/50/75 seçimi ve not), **Tamamlandı** (onay penceresi)
  - Tamamlandıktan sonra 30 dakika boyunca **Geri al**
- **Yol tarifi** butonu `yol_tarifi_url`'yi yeni sekmede açar (telefonda Google Maps uygulaması açılır).

### 8.4 Diğer
- **En yakın açık tarla** butonu (Faaliyet haritasında, sol altta): konum bilinince filtreyle uyumlu, tamamlanmamış işi olan en yakın tarlayı gösterir; dokununca haritayı oraya götürür ve kartı açar. Konum yoksa gizlidir. Liste görünümünde aynı durum grubunda yakın olan üste gelir ve satırda uzaklık yazar (`js/konum.js`, `app.js` `enYakinGuncelle`).
- Sayfa `yenileme_saniye`'de bir (varsayılan 20) `durum`'u çeker. Sayfa arka plandayken çekmez, öne gelince hemen yeniler.
- Başkasının yaptığı bir değişiklik geldiğinde kısa bir bildirim gösterilir: "Mehmet — Sogutdere tamamlandı" (`digerSoforDegisikliginiBildir`).
- İlk açılışta (oturum başına bir kez): "Merhaba Ahmet" hoş geldin mesajı. Konum açıklaması (bölüm 10) cihaz başına bir kez, hoş geldin mesajından sonra bir alt sayfa olarak gösterilir.

---

## 9. Yönetici ekranı

Aynı uygulama, `?y=` ile açılır. v1'de **sadece görüntüleme ve geri alma** yapılır, planlama Sheet'te kalır.
- Tüm şoförlerin konumları isim etiketli noktalar olarak gösterilir, son görülme süresiyle: "Ahmet · 2 dk önce". 15 dakikadan eskiyse gri, 2 saatten eskiyse gizli.
- Tarih filtresi: Bugün (varsayılan) / Yarın / Bu hafta / Tümü (tarihe bakmadan tüm sezon, tamamlananlar yeşil, iptaller hariç) / Seçilen tarih.
- Özet paneli: toplam iş, yapılacak, devam eden, biten; şoför başına bugün biten iş sayısı; kalan toplam dekar.
- İş kartında ek olarak tam geçmiş (`Kayitlar`'dan) gösterilir.
- Sheet'i açan bir link butonu.
- **Seç** modu (`js/yonetici-secim.js`): tarlaları haritadan seçip toplam ve mahsul dağılımını görür; ürün planını topluca yazar (veritabanı, `tarla_mahsul_gecmisi`; bir yılda art arda en çok 3 ürün, `sira`; bu sezonun 1. ürünü buradan yazılmaz) ya da seçilenlere toplu iş emri açar. Bu sezonun mahsulü Mahsul Planı'ndan gelmeye devam eder. **Eylül ekiminden önce gelecek yıl planının Sheet'teki mahsule alınması gerekir** (harita rengi ve hazır dozlar oraya bakar; henüz otomatik değil).
- **Faaliyetler** sekmesi (`js/yonetici-faaliyet.js`): planlanan, devam eden, tamamlanan ve iptal işler; birlikte açılanlar tek satırda toplanır. Başlanmamış iş tek tek ya da grup olarak düzenlenip (`js/yonetici-duzenle.js`: tarih, alt tür, girdi/doz, not) iptal edilebilir. Tarla detayındaki düzenleme yalnız o tarlanın işini etkiler.

---

## 10. Konum

- Şoför ekranında **"Konumumu paylaş"** anahtarı bulunur, varsayılan durumu **açıktır** (Iso, 2026-12-09). İlk açılışta önce kısa açıklama gösterilir, tarayıcının izin penceresi ondan sonra çıkar; "Şimdi değil" ya da anahtarı kapatmak cihazda kapalı tutar (`tarla_konum_acik` = 0), izin reddi de aynı şekilde. Açıklama:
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
- [x] Node.js kurulu, `clasp` yüklü, kullanıcı `clasp login` ile Drive'daki aynı Google hesabına girdi
- [x] Apps Script API kullanıcı ayarlarından açıldı
- [x] GitHub hesabı var, repo oluşturuldu (adı: `tarla-is-emri`)
- [x] Proje klasör yapısı: `/apps-script` (clasp), `/web` (GitHub Pages kaynağı)

### Aşama 1 — Operasyon Sheet'i ve içe aktarma
- [x] "Tarım Operasyon" Sheet'i Tarım klasöründe oluşturuldu, bölüm 6'daki sekmeler ve başlıklar hazır
- [x] Menüden içe aktarma: **108 tarla** `Tarlalar`'da (başlangıçta tahmin edilen 109 değil — bkz. bölüm 5.4/15, kaynaktaki mükerrer kayıt otomatik ayıklandı), benzersiz adlarla, geometrileri dolu
- [x] Her tarlada `alan_da` = çizim alanı (ha) × 10; toplam yaklaşık **1.127 da** (başlangıçta tahmin edilen ~1.131 değil, aynı dedup'tan ötürü)
- [x] Tarla Listesi sekmesi hiç okunmadı
- [x] `Girdiler`: sadece izin verilen kategoriler, dozlar doğru, **fiyat kolonu yok**
- [x] `Is_Emirleri`'nde açılır listeler çalışıyor; girdi seçilince doz otomatik geliyor; `is_id` otomatik atanıyor
- [x] İçe aktarma tekrar çalıştırılınca mevcut `tarla_id`'ler değişmiyor, Iso'nun elle düzelttiği `alan_da` ve `yol_tarifi_url` ezilmiyor
- [x] Mahsul Planı dosyasının revizyon geçmişinde yeni bir değişiklik yok (yazma yapılmadığının kanıtı)

### Aşama 2 — API
- [x] Web App yayınlandı; geçersiz token ile `yetkisiz` dönüyor
- [x] `tarlalar` ve `durum` yanıtlarında **sadece** 7.3'teki alanlar var (otomatik test: yanıttaki anahtarlar beyaz listeyle karşılaştırılır)
- [x] `basla`, `yarim`, `tamamla`, `geri_al`, `not_ekle` Sheet'i doğru güncelliyor ve `Kayitlar`'a yazıyor
- [x] Aynı `istemci_islem_id` ile iki istek tek kayıt oluşturuyor
- [x] Aynı işe aynı anda iki `tamamla` gelince tek tamamlayan kaydediliyor

### Aşama 3 — Şoför ekranı (konum hariç) ve çevrimdışı kuyruk
- [ ] iPhone Safari ve Android Chrome'da açılıyor, harita ve renkler doğru — Hakkı kendi telefonundan gerçek testi yaptı (bkz. Aşama 6), ama hangi platform net teyit edilmedi; ikinci platform ayrıca denenmeli
- [x] Kart, butonlar, yol tarifi, liste görünümü ve filtre çalışıyor
- [ ] İki telefonla test: birinde basılan "Tamamlandı" diğerinde 30 saniye içinde yeşile dönüyor — henüz yapılmadı (Iso "Daha sonra" dedi, 2026-12-06)
- [x] Uçak modunda "Tamamlandı" basılıyor, bağlantı gelince Sheet'e yazılıyor — Hakkı'nın 2026-12-05 testinde IE-0004 notu "uçak modu testi icin" diyor, `Kayitlar`'da doğrulandı
- [x] Sayfa kaynağında ve ağ yanıtlarında fiyat, kira ya da sahip bilgisi yok

### Aşama 4 — Yönetici ekranı ve e-posta
- [ ] Tarih filtresi, özet ve geçmiş çalışıyor — kod yazıldı ve mock veriyle tarayıcıda test edildi (2026-12-06), ama Iso henüz gerçek Sheet verisiyle kendisi denemedi
- [ ] E-posta bildirimi açılıp kapatılabiliyor — `tamamla` sonrası e-posta kodu zaten vardı (Aşama 2); yönetici ekranından açma/kapama arayüzü henüz yok, `Ayarlar` sekmesinden elle değiştiriliyor

### Aşama 5 — Konum
- [ ] Açıklama metni, açma ve kapama anahtarı, kendi noktası, diğer şoförlerin noktaları ve son görülme süresi çalışıyor — kod yazıldı ve mock `geolocation`/API ile tarayıcıda test edildi (2026-12-06: açıklama, anahtar, mavi nokta, 60 sn/50 m gönderim kuralı, gizli sayfada durma, izin reddi, anahtarı kapatınca `{sil:true}`); gerçek telefonda (iPhone + Android) ve iki şoförle henüz denenmedi
- [ ] `Konumlar`'da her şoför için tek satır var; kapatınca satır siliniyor — istemci doğru isteği gönderiyor (mock ile doğrulandı; ağ yokken silme isteği ağ gelince tekrar denenir), ama gerçek Sheet'te gözle teyit edilmedi
- [ ] En yakın açık tarla ve uzaklık bilgisi çalışıyor — kart, liste ve buton mock konumla test edildi; gerçek cihazda henüz denenmedi

### Aşama 6 — Pilot hazırlığı
- [ ] Iso için 1 sayfalık "Nasıl kullanılır" (iş girme, token üretme, link gönderme) — içerik 2026-12-06'da sohbette verildi, henüz dosya olarak kaydedilmedi
- [ ] Şoförler için WhatsApp'a yapıştırılacak kısa Türkçe talimat ve link mesajı şablonu — içerik 2026-12-06'da sohbette verildi, henüz dosya olarak kaydedilmedi (gerçek şoför token'ı içerdiğinden repoya değil)
- [x] Gerçek tarlalarla 3-5 iş emriyle uçtan uca deneme — Hakkı 2026-12-05'te 4 gerçek iş emriyle (Alasdere, Alihsanin Dam 1, Annemin Yeri, Armutluk Temel Abi) Başladım/Tamamlandı/Yarım kaldı/Geri al akışını denedi

---

## 14. v1 kapsamı dışında (yapma)

- Uygulama içinden iş emrinin tarlasını ya da iş türünü değiştirme (diğer alanlar yönetici ekranında düzenlenir, bkz. bölüm 9)
- WhatsApp API ile otomatik mesaj
- Konum geçmişi ya da arka planda sürekli takip
- "Tamamlandı" anındaki konumla doğrulama (v2 adayı)
- Hasatta verim veya römork verisi (v2 adayı)
- XAG APC2 entegrasyonu (tablet internete bağlı değil)
- Stok takibi, hava durumu, maliyet hesabı (stok ve maliyet, şoför tarafına girmeden yalnız yönetici tarafında `finans/` modülünde yapıldı, bkz. bölüm 16; hava durumu hâlâ kapsam dışı)
- Mahsul Planı'na geri yazma

---

## 15. Açık noktalar — çözüldü

Aşağıdaki üç nokta yapım sırasında açıktı; gerçek içe aktarma ve kod bunları şöyle çözdü:

1. `Kavak Erikli Trala-2` için iki tarlaya hangi adlar verilecek? → **Gerekmedi.** Gerçekte iki ayrı tarla değil, kaynaktaki mükerrer bir kayıttı (bkz. bölüm 5.4); içe aktarma bunu tek tarlaya (`Kavak Erikli Trala-2`) indirdi.
2. Mahsulü boş tarlalarda varsayılan doz nasıl belirlenecek? → **Önerilen şekilde çözüldü:** `Is_Emirleri`'nde mahsulü boş/bilinmeyen bir tarla seçilince doz otomatik gelmiyor, Iso elle giriyor (`IsEmirleriOnEdit.gs` → `dozDoldur_`). İçe aktarma sonrası gerçekte mahsulü boş kalan 4 tarla var: `gultekinin mehmet bademin arkasi`, `kavak mehmet kazanin yer`, `kavak seralilarin yer`, `Kirlar Salih Yorgancinin Yer`.
3. Uydu altlığı için hangi servis kullanılacak? → **Çözüldü:** Esri World Imagery (`harita.js`).

---

## 16. Finans modülü (v2, yalnız yönetici)

Şoför uygulamasından **tamamen ayrı** bir modüldür; Iso'nun alım/ödeme defteri, girdi fiyat geçmişi, envanter, kira ve mahsul maliyeti ekranlarını içerir.

- **Veritabanı:** Supabase (Postgres, Frankfurt, ücretsiz plan). Şema `finans/supabase/migrations/001…013`; satır düzeyi güvenlik (RLS) ile yalnız `yoneticiler` tablosundaki kullanıcı okuyabilir/yazabilir; kayıt kapalı, giriş parolasız e-posta bağlantısıyla.
- **Sayfa:** `web/finans.html` + `web/js/finans/` (ES modülleri, build yok, `noindex`). Service worker önbelleğinde **yoktur**. Yalnızca `localhost` + `?mock=1` ile sahte veriyle açılır (`veri-mock.js`).
- **Sekmeler:** Özet, Alımlar, Ödemeler, Girdiler, Envanter, Kira, **Krediler** (kredi kayıtları + paranın maliyeti oranı), **Satışlar** (gelir, stopaj, tahsilat, tahmini satış tarihleri), Maliyet. Alımda vade ay olarak seçilir (1/2/3/6/12 ay ya da belirli tarih). **Planlama** sekmesi (Excel Nakit Akışı gibi plan ve gerçekleşen) yönetici ekranı bitince yapılacak; satışta gerçek tahsilat tarihinin fırsat maliyetine bağlanması da sonraya kaldı.
- **Maliyet modeli (üç katman, çifte sayım yok):** mal bedeli (ağırlıklı ortalama, KDV dahil); vade faizi (alım→vade, alım toplamı üzerinden sabit); paranın fırsat maliyeti (ödeme günü→mahsul satışı, ödeme gününün oranıyla). Stoklu girdinin kullanılmayan kısmı mahsula yüklenmez ("stokta bekleyen para" ayrı satır).
- **Testler:** `cd finans && npm test` (PGlite ile yerel SQL testleri, ayrıca alım taslağı ve gizlilik taraması).
- **Tarla detayı (yönetici):** kadastro, mahsul geçmişi, yönetim şekli, hissedarlar, iletişim kişisi ve mal sahibi (kira sözleşmesi) `web/js/tarla-detay.js` + `tarla-veri.js` ile aynı veritabanına yazılır. TC kimlik no yalnız veritabanındadır: Sheet'e, şoför tarafına, repoya ve haftalık yedeğe **girmez**.
- **Gizli bilgi:** `service_role` anahtarı repoda, sohbette ya da `ayar.js`'te durmaz; yalnız Apps Script Script Properties'te (günlük yedek). `ayar.js`'teki anon anahtar gizli değildir, koruma RLS'tedir.
- **Tasarım ve plan:** `docs/superpowers/specs/2026-12-06-finans-altyapi-design.md`, `docs/superpowers/plans/2026-12-06-finans-altyapi.md`. Kurulum adımları `finans/README.md`'de.
- **Bilinen güvenlik açığı (Iso kabul etti, 2026-12-06):** Şoför uygulamasının servis çalışanı (`web/sw.js`) kök kapsamda olduğundan, yönetici `finans.html`'i açtığında Supabase GET yanıtları cihazın Cache Storage'ına şifresiz yazılır ve çevrimdışıyken oturum sorulmadan geri verilebilir. Şu an risk düşük kabul edildi (çalışanlar önbelleği okuyacak kapasitede değil, Supabase'te henüz gerçek veri yok). Çözüm seçenekleri: `sw.js`'e çapraz kaynaklı istekleri ve `/finans` yolunu atlama kuralı (önerilen), finansı `web/finans/` altında kendi servis çalışanıyla ayırmak ya da ayrı depo. Kısıtlı çalışan ekranı ve güvenlik kurgusu yapılırken kapatılacak.
