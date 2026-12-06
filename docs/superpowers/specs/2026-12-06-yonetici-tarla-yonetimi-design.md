# Yönetici Tarla Yönetimi: Tasarım

Durum: **Iso'nun onayını bekliyor.** Onaylanmadan kod yazılmaz.
Tarih: 2026-12-06. Kapsam: yönetici ekranında (`?y=`) ölçme aracı, yeni tarla çizme ve kaydetme, tarla detayı (mahsul geçmişi, kadastro, yönetim şekli), tarlanın faaliyet geçmişi. Şoför ekranı bu turda **değişmez**.

> Bu dosyada gerçek tutar, isim, token ya da anahtar yok. Depo herkese açık olabilir.

---

## 1. Amaç ve neden

Bugün tarlalar yalnızca "2027 Mahsul Planı"ndan menüyle içe aktarılıyor. Iso, yeni bir tarla kiraladığında ya da aldığında onu haritada uydu görüntüsü üzerinden kendisi çizebilmek, tarlaya dokununca da o tarlanın bilgisini (hangi yıl ne ekildi, kadastro kaydı, kendi yeri / icar) ve üzerindeki tüm faaliyetleri tek kartta görmek istiyor. Hedef, xFarm'ın yerine geçecek tek işletme uygulaması; her şey sonunda veritabanında (Supabase) toplanacak.

## 2. Hedefler, hedef olmayanlar, istenmeyen sonuçlar

**Hedefler**
- Yönetici haritasında mesafe ve alan ölçmek (nokta atarak; m / km / dekar).
- Yeni tarlayı uydu üzerinde nokta nokta çizmek, ad vermek, kaydetmek; kayıt sonrası şoförler de yeni tarlayı görür.
- Tarla kartında (yönetici): o yılın mahsulü, geçmiş yılların mahsulleri (eklenip düzenlenebilir), kadastro kaydı, yönetim şekli.
- Tarla kartında, o tarlaya ait tüm iş emirleri (geçmiş dahil) ve her birinin değişiklik geçmişi.
- Tasarım, "sonunda her şey veritabanında" yol haritasına uygun olmalı (bölüm 6).

**Bu turda olmayanlar**
- Şoför ekranı: ölçme aracı ve kısıtlı tarla kartı sonraki tur. Ölçme modülü ortak yazılır, şoföre bağlanması küçük bir iş olarak kalır.
- Mevcut tarlanın sınırını düzenleme ya da tarlayı silme (şimdilik `aktif = Hayır` Sheet'ten).
- Faz B/C (tam senkron, şoför API'sinin Supabase'e taşınması). Bu belge yalnızca onlara hazırlık yapar.
- `finans.html` ile `index.html`'i tek sayfada birleştirmek.

**İstenmeyen sonuçlar (başarısızlık sayılır)**
- Yönetim şekli, kadastro, mahsul geçmişi ya da başka bir yeni alanın şoför API yanıtına, sayfa kaynağına, önbelleğe girmesi.
- Uygulamada çizilen bir tarlanın bir sonraki "Tarlaları içe aktar" çalıştırmasında silinmesi (bkz. bölüm 5.4).
- Çizimin pilot sırasında şoför ekranını bozması.

## 3. Kısıtlar

- Kullanıcı geliştirici değil: kurulum ve dağıtım adımları sade Türkçe, tek tek.
- Düz HTML/CSS/JS, Leaflet; build yok. Arayüz Türkçe, tanımlayıcılar ASCII.
- CLAUDE.md bölüm 3 aynen geçerli: Operasyon Sheet'inde sahip, kira ya da yönetim türü kolonu **olmaz**; yönetim şekli yalnız Supabase'te durur (`tarlalar.yonetim_turu`, 001 göçü).
- Mevcut yönetici/şoför dosyalarına dokunma, `finans/`, `web/finans.html`, `web/js/finans/` başka bir oturumun alanıdır. Ortak dosyalarda (`index.html`, `app.js`, `sw.js`, `Sabitler.gs`) yalnızca ekleme yapılır, küçük commit'lerle.
- Yazma işlemlerinde `LockService`; her POST `istemci_islem_id` taşır (bölüm 7.2).

## 4. Yaklaşımlar

| | Yaklaşım | Artı | Eksi |
|---|---|---|---|
| **A, SEÇİLDİ** | Sınır, ad, alan Sheet'e yazılır (şoför kaynağı); mahsul geçmişi, kadastro, yönetim şekli Supabase'te `tarla_id` ile tutulur | Şoför tarafı hiç değişmez; yeni tarla şoförlere hemen görünür; ileride geometri de Supabase'e taşınır | Yazma iki yere gider; biri başarısız olursa kayıt yarım kalabilir (bölüm 5.5) |
| B | Her şey şimdiden Supabase | En temiz yapı | Şoför API'si taşınmadı; yeni tarla şoföre görünmez; ters yönde senkron ya da Faz C gerekir, pilot gecikir |

Iso kararı (2026-12-06): A ile devam, ama sonunda her şey veritabanına taşınacak (bölüm 6).

## 5. Tasarım

### 5.1 Ölçme aracı (ortak modül)
- Yeni `web/js/olcum.js` (`Olcum`, IIFE, Leaflet katmanı). Bir haritaya bağlanır, kendi katman grubunu kullanır, veri okuyup yazmaz.
- İki kip: **Mesafe** (açık çizgi: kısım ve toplam uzunluk, m / km) ve **Alan** (kapalı poligon: alan dekar ve m², çevre). Dokunarak nokta ekler, son noktayı geri alır, noktaları sürükleyerek taşır, temizler. Sonuç anlık görünür.
- Hesap: uzunluk haversine; alan küçük poligonlar için yerel düzleme izdüşüm (hata < %0,1). Aynı fonksiyon çizimde ve sunucu doğrulamasında (`tarla_ekle`) kullanılan formülle aynı olmalı; sunucu değeri esas alınır.
- Yönetici ekranında harita araç çubuğuna "📏 Ölç" düğmesi. Ölçme açıkken tarla dokunuşları kart açmaz.

### 5.2 Yeni tarla çizme (yalnız yönetici)
Akış: "➕ Yeni tarla" → harita uydu katmanına geçer → nokta ekle (ölçme modülünün Alan kipi, en az 3 nokta) → "Bitir" → form: **ad** (zorunlu, benzersiz), köy (isteğe bağlı), mahsul (isteğe bağlı) → "Kaydet".
- İstemci çizilen alanı gösterir; mevcut tarlalarla çakışma varsa uyarı verir (engellemez).
- Yeni API eylemi `tarla_ekle` (POST, **yalnız yönetici**): `ad`, `koy?`, `mahsul?`, `geometri` (GeoJSON Polygon), `istemci_islem_id`. Sunucu: ad benzersizliği, en az 3 köşe, en çok 200 köşe, koordinat sınırı kontrolü; `alan_da` ve merkez noktayı geometriden kendisi hesaplar; yol tarifi bağlantısını üretir; `tarla_id`'yi (`T###`, mevcut en büyük + 1) atar; satırı `Tarlalar`'a `aktif = Evet`, `kaynak = uygulama` ile ekler; yanıt `{ ok, tarla_id, alan_da }`. Şoför `tarlalar` yanıtının `surum` değeri değişir, şoförler yeni tarlayı bir sonraki açılışta görür.
- Geometri kuralı: tek halka, kendini kesmeyen; kesişiyorsa sunucu reddeder.

### 5.3 Tarla detayı (yönetici kartı)
Yönetici haritasında tarlaya dokununca açılan kart, mevcut bilgilere ek olarak **"Detay"** bölümü gösterir. Veri Supabase'ten gelir, oturum yoksa bölümde "Finans girişi gerekli" bağlantısı görünür (aynı kök adreste olduğu için `finans.html`'deki oturum geçerlidir).
- **Mahsul geçmişi:** yıl, mahsul, not; satır ekle, düzenle, sil. Yıl başına tek kayıt. Geçerli yılın mahsulü `tarlalar.mahsul` ile aynı kalır (şoför uygulaması onu kullanır); geçmiş yıllar yalnız yöneticidedir.
- **Kadastro kaydı:** ada, parsel, pafta, tapu cinsi, belge bağlantısı, not.
- **Yönetim şekli:** kendi yeri / icar / müşterek (`tarlalar.yonetim_turu`).
- Tarla Supabase `tarlalar` tablosunda yoksa (108 tarlanın ilk kopyası yapılmadıysa ya da yeni çizildiyse) ilk kayıtta `tarla_id`, ad, köy, mahsul, alan, aktif Sheet verisinden **tembel olarak** oluşturulur.

### 5.4 Faaliyetler (tarla kartı içinde)
- Yeni API eylemi `tarla_isleri` (GET, **yalnız yönetici**): `tarla_id` için tüm iş emirleri, tüm tarihler ve durumlar, bölüm 7.3 iş emri beyaz listesiyle. Kart, işleri tarihe göre (yeniden eskiye) listeler; bir işe dokunmak mevcut `gecmis` eylemiyle değişiklik geçmişini açar.

### 5.5 İçe aktarma ve yarım kayıt (önemli)
- **Bulgu:** `IceAktarTarlalar.gs` her çalışmada `Tarlalar`'ı temizleyip kaynaktaki satırlarla yeniden yazıyor. Uygulamada çizilen tarla kaynakta olmadığı için **bir sonraki içe aktarmada silinirdi.** Çözüm: `Tarlalar`'a `kaynak` kolonu eklenir (boş / `xfarm` = kaynaktan, `uygulama` = çizilmiş); içe aktarma `uygulama` satırlarını olduğu gibi korur ve `tarla_id` sayacında hesaba katar. Kadastro (ada, parsel) içe aktarmada Sheet'te ezilmeye devam eder, uygulamadaki kadastro kaydı Supabase'te durduğu için etkilenmez.
- **Yarım kayıt:** Sheet yazımı başarılı, Supabase yazımı başarısızsa kart "Tarla eklendi, ayrıntılar kaydedilemedi, yeniden dene" der ve ayrıntı bölümü açıldığında tembel oluşturma (5.3) bunu kendiliğinden tamamlar. Kayıp olmaz. Tersi (Sheet başarısız) durumda Supabase'e hiç yazılmaz.

### 5.6 Gizlilik
- `tarla_isleri` ve `tarla_ekle` yalnız yönetici token'ıyla çalışır; şoför token'ıyla `yetkisiz` döner.
- Yeni alanların hiçbiri (`kaynak`, kadastro, mahsul geçmişi, yönetim şekli) şoför beyaz listesine (CLAUDE.md 7.3) girmez. `kaynak` kolonu şoför `tarlalar` yanıtında bulunmaz.
- Otomatik test: şoför `tarlalar` ve `durum` yanıtlarının anahtarları beyaz listeyle karşılaştırılır (mevcut test genişletilir); Supabase tarafında yeni tablolar için `007_rls.sql` ile aynı yönetici-only RLS ve `finans/test/gizlilik.test.mjs` taraması.

### 5.7 Supabase şeması (yeni göç `008_tarla_detay.sql`)
- `tarla_mahsul_gecmisi`: `tarla_id` (FK `tarlalar.id`), `yil`, `mahsul`, `not`; `unique(tarla_id, yil)`.
- `tarla_kadastro`: `tarla_id` (FK, unique), `ada`, `parsel`, `pafta`, `tapu_cinsi`, `belge_baglantisi`, `not`.
- Her ikisinde `id`, `olusturma_zamani`, `guncelleme_zamani` ve mevcut zaman damgası tetikleyicisi; RLS: yalnız `yoneticiler`.
- `yonetim_turu` zaten `tarlalar`'da.

## 6. Veritabanına taşıma yol haritası

Bu turun kodu, ileride kaynak değiştirmek kolay olsun diye tarla verisine **tek bir katmandan** (`web/js/tarla-veri.js`: `tarlalariGetir`, `tarlaEkle`, `tarlaIsleri`, `tarlaDetayGetir/Kaydet`) erişir; ekranlar Apps Script ya da Supabase'i doğrudan çağırmaz.

| Aşama | Tarla verisi | Şoför |
|---|---|---|
| **T1, bu tur** | Geometri, ad, alan Sheet'te; mahsul geçmişi, kadastro, yönetim şekli Supabase'te | Değişmez |
| **T2, finans Faz B** | Tarlalar için tek yönlü ve onaylı eşitleme (Sheet ↔ Supabase); `tarlalar.geometri` (jsonb) Supabase'e kopyalanır; kadastro ada/parsel Sheet ile uzlaştırılır | Değişmez |
| **T3, finans Faz C** | Supabase tek kaynak; `tarla_ekle` doğrudan Supabase'e yazar; `Tarlalar` sekmesi salt okunur kopya | Şoför API'si sunucu fonksiyonundan, yalnız 7.3 beyaz listesiyle |

Her aşama eşdeğerlik testinden geçmeden bir sonrakine geçilmez. T2 ve T3 ayrı tasarım turlarıyla ele alınır.

## 7. Kabul kriterleri

- [ ] Yönetici haritasında mesafe ölçülür (m / km) ve alan ölçülür (da / m²); noktalar geri alınır, taşınır, temizlenir. Telefon ve masaüstünde çalışır.
- [ ] "Yeni tarla": uyduda çiz, ad ver, kaydet; `Tarlalar` sekmesinde `T###`, `kaynak = uygulama`, doğru alan ve merkez ile satır oluşur; şoför ekranı yenilenince tarla görünür.
- [ ] Aynı ada sahip tarla, 3'ten az köşe, kendini kesen çizim sunucuda reddedilir. Aynı `istemci_islem_id` ile ikinci istek tek tarla oluşturur.
- [ ] "Tarlaları içe aktar" yeniden çalıştırılınca `kaynak = uygulama` satırları ve `tarla_id`'leri korunur.
- [ ] Tarla kartı (yönetici): mahsul geçmişi, kadastro kaydı, yönetim şekli eklenir, düzenlenir, yenileyince durur. Finans oturumu yoksa Detay bölümü giriş ister, kart geri kalanı çalışır.
- [ ] Tarla kartında o tarlanın tüm iş emirleri (geçmiş dahil) listelenir; birine dokununca değişiklik geçmişi açılır.
- [ ] Şoför token'ıyla `tarla_ekle` ve `tarla_isleri` `yetkisiz` döner; şoför `tarlalar`/`durum` yanıtlarında yeni alan yok (otomatik test); şoför sayfası kaynağında ve önbelleğinde yönetim şekli, kadastro ya da mahsul geçmişi yok.
- [ ] Mevcut şoför akışı (Başladım, Yarım, Tamamlandı, Geri al, konum) bozulmadı.

## 8. Benim verdiğim kararlar (Iso düzeltebilir)

1. Kadastro kaydı alanları: ada, parsel, pafta, tapu cinsi, belge bağlantısı, not.
2. Mahsul geçmişi: yıl başına bir kayıt (yıl, mahsul, not); geçerli yıl mahsulü `tarlalar.mahsul`'da kalır.
3. `kaynak` kolonu ile uygulama tarlalarının içe aktarmada korunması.
4. Sınır düzenleme ve tarla silme bu turda yok.
5. Köşe sınırı 200, çakışma uyarı verir engellemez, kendini kesen çizim reddedilir.
6. `finans.html` ayrı sayfa kalır; yönetici haritasıyla aynı Supabase oturumunu paylaşır.
7. Ölçme modülü ortak yazılır ama şoför ekranına bu turda bağlanmaz (modül dosyası şoföre de yüklenir, işlevi yönetici modunda bağlanır).

## 9. Kalan küçük noktalar (yapım sırasında)
- `Tarlalar` sekmesine `kaynak` başlık hücresinin eklenmesi (`Sabitler.gs` + canlı sheet) ve mevcut 108 satırın boş bırakılması.
- Çizimde yakınlaştırma düzeyi sınırı: Esri overzoom nedeniyle z18 üstü bulanık; nokta hassasiyeti için uyarı gerekmez.
