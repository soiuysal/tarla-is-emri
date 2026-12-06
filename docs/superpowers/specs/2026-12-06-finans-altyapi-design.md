# Finans ve Envanter Altyapısı: Tasarım (1. dilim)

Durum: **Iso'nun onayını bekliyor.** Onaylanmadan kod yazılmaz, Supabase projesi açılmaz.
Tarih: 2026-12-06. Kapsam: alım/ödeme defteri, fiyat geçmişli girdi kataloğu, envanter, kira takibi, mahsul bazlı maliyet raporu ve bunların oturduğu veritabanı altyapısı.

> Bu dosyada gerçek tutar, isim, token ya da anahtar yok. Depo herkese açıktır; gerçek veri buraya yazılmaz.

---

## 1. Amaç ve neden

Bugün uygulama yalnızca saha iş takibini yapıyor (Google Sheet + Apps Script). Iso'nun hedefi, xFarm'ın yerine geçecek tek bir işletme yönetim uygulaması: alımlar, ödemeler, vadeler, stok, kira, maliyet ve ileride kâr/zarar panelleri. Excel'deki "2027 Mahsul Planı" yıllık bir plandı; gerçek harcama kaydı bu yıl tutulmaya başladı, yani geçmiş veri yok, temiz bir yapı kurulabilir.

İlke (Iso, 2026-12-06): **uygulama tek doğruluk kaynağı** olacak. Dış bot/entegrasyon yok. Sheet geçiş döneminde yaşar, sonra salt okunur kopya olur.

## 2. Hedefler, hedef olmayanlar, istenmeyen sonuçlar

**Hedefler**
- Her alımı (gübre, ilaç, tohum, mazot, hizmet, işçilik) kalem kalem, fiyat/vade/faiz/ödeme şekliyle kaydetmek.
- Ödeme ve vade takibi: ne ödendi, ne kaldı, hangi vade yaklaşıyor.
- Girdi fiyatını **sabit değil, alım geçmişinden türeyen** bir değer olarak tutmak (aynı girdiye her alımda farklı fiyat).
- Envanter: ne kadar girdi var, değeri ne; sayımla kullanılan miktar bulunur.
- Kira: sahip, tarla, alan, tutar, ödenen/kalan, sözleşme türü ve bitişi.
- Mahsul bazında dekar maliyeti (buğday TL/da gibi), kendi yeri ve icar tarlası ayrı.
- Iso'nun Sheet'i geçiş boyunca aktif kalması ve "senkronla" komutuyla eşitlenmesi.

**Bu dilimde olmayanlar**
- Sohbetle veri girişi ve yapay zekâ danışman (sonraki dilim; bu dilimin API'si ona hazır olacak).
- Mahsul/faaliyet planlama, ÇKS, taahhütname, kâr/zarar paneli.
- Ay ay kasa/kredi bakiyesi tahmini (Excel "Nakit Akışı" sayfasının karşılığı). Bu dilimde yalnızca vade takvimi ve borç yaşlandırma var; tam nakit akışı tahmini sonraki dilimdir.
- Makine parkı ve bakım defteri.
- Tarla detay sayfası, sınır çizimi ve ölçüm.
- Sensörler.

**İstenmeyen sonuçlar (başarısızlık sayılır)**
- Pilot sırasında şoför uygulamasının bozulması.
- Fiyat, tutar, kira ya da sahip bilgisinin şoför tarafına herhangi bir yoldan sızması.
- Mali kaydın sessizce bozulması (elle silme, çakışan düzenleme).
- Iso'nun ödeme yapmak zorunda kalması (ilk aşama ücretsiz kalır).

## 3. Kısıtlar

- Kullanıcı geliştirici değil; kurulum adımları tek tek ve sade Türkçe anlatılır.
- Arayüz Türkçe; kod tanımlayıcıları ASCII.
- Framework/derleme adımı yok: düz HTML/CSS/JS, kütüphaneler CDN'den.
- Depo herkese açık: depoda veri, token, gizli anahtar olmaz. Supabase "anon" anahtarı gizli değildir (korumayı satır düzeyi güvenlik sağlar), `config.js`'e girebilir; **service-role anahtarı asla depoya girmez.**
- Gizlilik kuralları (CLAUDE.md bölüm 3) geçerli: şoför fiyat/kira/sahip/vade göremez. Iso, 2026-12-06'da bu verinin **yönetici tarafında** okunup kullanılmasına açıkça izin verdi.
- Tüm "bugün" ve sezon hesapları Europe/Istanbul. Sezon: **1 Eylül - 31 Ağustos**.
- Para birimi yalnızca TL.
- **KDV (Iso kararı):** Tüm tutarlar KDV dahil girilir. İşletme bireysel çiftçi, KDV mahsup edilmez; KDV ayrı izlenmez.

## 4. Yaklaşımlar

**Veritabanı seçimi**

| Seçenek | Artı | Eksi |
|---|---|---|
| **Supabase (yönetilen Postgres), SEÇİLDİ** | İlişkisel veri ve toplama sorguları doğal; satır düzeyi güvenlik (RLS) mali tabloları yönetici dışına kapatır; dosya depolama; sunucu fonksiyonları (ileride sohbet için); Frankfurt bölgesi; ücretsiz plan yeterli | Yeni bir hizmet; hesabı Iso açar; ücretsiz planda otomatik yedek yok (bkz. 9) |
| Firebase | Hızlı başlangıç | Rapor/toplama sorguları zayıf, kâr/zarar için uygunsuz |
| Kendi sunucu | Tam kontrol | Bakım yükü Iso'da |
| Sheet'i veritabanı olarak sürdürmek | Alışkanlık | Bozulma riski, ilişkili kayıt zor, sohbet/rapor için kırılgan |

**Geçiş seçimi.** Iso: "asıl DB olsun, ikisini de dediğimde senkronlarız, sonra yalnızca DB." Fazlar bölüm 8'de. Her veri türü için tek yazma yeri kuralı: bir kayıt aynı anda hem Sheet'te hem veritabanında elle düzenlenmez; eşitleme yalnızca Iso'nun komutuyla ve fark listesi onayıyla olur.

**Maliyet yöntemi (Iso kararı).** Ağırlıklı ortalama maliyet; tarla bazında hassas ölçüm yok. Kullanılan miktar envanter sayımından çıkar. Faiz tarla maliyetine eklenmez, ayrı "finansman gideri" olarak raporlanır (ama mahsul toplam maliyetinde görünür).

**Finansman yaklaşımı (2026-12-06 inceleme: Excel ve kurumsal uygulama).**
- *Excel:* "Maliyet" sayfası her kalem için ödeme ayından satış ayına kadar tutar × %25 × ay/12 hesaplar (icar dahil; ürünle ödenen buğday tohumu ve hasat sonrası nakliye hariç). "Nakit Akışı" sayfası aynı bedeli aylık kredi bakiyesinden bulur; ekrandaki değerlerle kaba toplam yaklaşık 660 bin ve 654 bin TL, yani ikisi tutarlı. Excel vadeli alımı ve vade faizini bilmez, plan bazlıdır, oran sabittir.
- *Finansal muhasebe:* vadeli alımda peşin fiyatla ödenen arasındaki fark mal maliyetine değil faiz giderine yazılır (IAS 2 §18). Kredi faizi yalnız uzun üretimli varlıklara aktifleştirilir; tarımdaki biyolojik varlıklar IAS 23 kapsamı dışındadır.
- *Çiftlik işletme bütçeleri ve EVA:* "işletme sermayesi faizi" ayrı satırdır; oran × sermaye × bağlı kalma süresi. Tedarikçi kredisinin maliyeti fiyatın içinde sayıldığı için sermaye bedeli hesabından düşülür.
- *Sonuç, üç katman, çifte sayım yok:* (1) **mal bedeli** (KDV dahil, ağırlıklı ortalama); (2) **vade faizi**, alımdan ödemeye kadar, tedarikçi finanse eder; (3) **paranın fırsat maliyeti**, ödemeden satışa kadar, işletme finanse eder. Her gün için tek finansör vardır. "Defter maliyeti" = 1 + 2; "ekonomik maliyet" = 1 + 2 + 3.

## 5. Mimari

```
[Iso, tarayıcı] ── e-posta bağlantısıyla giriş ──> [Supabase: Postgres + Auth + Storage]
        │                                                  ▲ RLS: sadece yönetici
   finans.html (statik, GitHub Pages)                       │
                                                            │  (Faz B) senkron: Apps Script <-> Supabase
[Şoför sayfası] ── token ──> [Apps Script API] ── Sheet      │  (Faz C) şoför API'si Supabase'e taşınır
```

- **Faz A'da şoför ve mevcut yönetici sayfaları değişmez.** Finans, ayrı bir sayfa (`finans.html`) olarak eklenir; `supabase-js` CDN'den yüklenir.
- Giriş: Supabase Auth, yalnızca Iso'nun e-postasına gönderilen giriş bağlantısı (parola yok). Yetkili kullanıcılar `yoneticiler` tablosunda tutulur.
- Her finans tablosunda RLS: `auth.uid()` `yoneticiler`'de değilse hiçbir satır okunamaz/yazılamaz. Anon anahtar tek başına hiçbir şey okutmaz.
- Şoför uygulaması bu tablolara **hiçbir aşamada doğrudan erişmez.** Faz C'de şoför, token ile bir sunucu fonksiyonuna gider ve yalnızca CLAUDE.md 7.3 beyaz listesindeki alanları alır.
- Sohbete hazırlık: ekranlardaki "yeni alım" formu tek bir yapılandırılmış "alım taslağı" nesnesiyle çalışır; ileride sohbet aynı taslağı doldurur, Iso onaylayınca aynı kayıt yolundan yazılır.

## 6. Veri modeli

Tüm tablolarda `id`, `olusturma_zamani`, `guncelleme_zamani`. Silme yerine `iptal` işareti (denetim için). Tutarlar TL, `numeric(14,2)`.

**Çekirdek**
- `sezonlar`: `ad` ("2026-2027"), `baslangic`, `bitis`.
- `muhataplar`: `ad`, `tur` (tedarikci / mal_sahibi / sofor / isci / kurum / diger), `telefon`, `not`.
- `finansman_oranlari`: `gecerli_tarih`, `yillik_yuzde` (paranın yıllık maliyeti **tarihçeli**; faiz değişir, bir ödeme **ödeme tarihinde geçerli** oranı kullanır; başlangıç değeri Iso'dan alınır). Tek oran: borçlanma oranı (Ziraat). İkinci oran (özkaynak/mevduat) şimdilik yok, ileride eklenebilir.
- `mahsul_satis_tarihleri`: sezon başına mahsul `satis_tarihi` (ürün parasının eline geçtiği tarih, fırsat maliyetinin bitiş noktası).
- `ayarlar`: anahtar/değer (`son_yedek_zamani` gibi).
- `tarlalar` (Sheet'ten yansıtılır): `tarla_id`, `ad`, `koy`, `mahsul`, `alan_da`, `aktif`, **`yonetim_turu`** (kendi_yeri / icar / musterek; yalnızca yönetici, şoföre gitmez).
- `girdiler` (katalog): `ad`, `kategori`, `birim`, `ambalaj_miktari`, `ambalaj_birimi`, `analiz` (N/P/K/S gibi, isteğe bağlı), `aktif`.
- `mazot_katsayilari`: `islem`, `litre_da` (Excel'den iskelet; kalibrasyonla güncellenir).

**Alım ve ödeme**
- `alimlar`: `tarih`, `sezon_id`, `muhatap_id`, `odeme_sekli` (nakit / vadeli / urunle / mahsup), `vade_tarihi`, `faiz_yillik_yuzde`, `fatura_no`, `belge_baglantisi`, `not`. Takas için (`urunle`): `urun_borcu_adi`, `urun_borcu_kg`.
- `gider_kategorileri`: `ad`, `ust_kategori`, `personel_mi`, `aktif`. Iso genişletebilir. Başlangıç değerleri Excel'deki masraf kategorileri: Tohum, Gübre, İlaç, Mazot, İşçilik - şoför/operatör (personel), İşçilik - yevmiyeli (personel), Yemek ve iaşe, Makine bakım-onarım ve yedek parça, Biçerdöver ve hizmet alımı, Nakliye, TARSİM ve sigorta, Kredi faizi ve banka masrafı, Elektrik/su/telefon, Vergi/harç/aidat, Makine ve ekipman yatırımı, Kira, Diğer.
- `alim_kalemleri`: `alim_id`, `girdi_id` (boşsa genel gider), **`kategori_id` (zorunlu; kategorisiz kalem kaydedilemez)**, `personel_id` (kategori personel ise `muhataplar`'dan şoför/işçi; boş olamaz), `aciklama`, `miktar`, `birim`, `birim_fiyat`, `tutar` (KDV dahil), `mahsul` (boşsa "Genel").
- `odemeler`: `alim_id`, `tarih`, `tutar`, `yontem`, `not`. Kısmi ödeme mümkün; kalan = alım toplamı - ödemeler.
- **Fiyat geçmişi tablo değil görünümdür:** `girdi_fiyat_gecmisi` = girdi bazında `alim_kalemleri`'nden (tarih, muhatap, birim fiyat). "Güncel tahmini fiyat" = son alım fiyatı + tarihi.

**Envanter**
- `sayimlar`: `girdi_id`, `tarih`, `sayilan_miktar`, `birim_maliyet` (yalnızca açılış sayımında elle girilir).
- `stok_hareketleri`: `girdi_id`, `tarih`, `tur` (giris / kullanim / duzeltme / fire), `miktar` (±), `birim_maliyet`, `kaynak` (alım kalemi ya da sayım). Girişler alımdan otomatik; kullanım sayımdan **hesaplanır**.
- Kural: önceki sayım + girişler − yeni sayım = kullanılan miktar. Kullanılan miktar, o ana kadarki ağırlıklı ortalama maliyetle değerlenir.
- `kullanim_dagitimlari`: kullanılan miktarın mahsullere dağılımı (`mahsul`, `miktar`, `tutar`, `sezon_id`).

**Kira**
- `kira_sozlesmeleri`: `muhatap_id` (mal sahibi), `sezon_id`, `tur` (kira / muvafakatname), `anlasilan_tutar`, `baslangic`, `bitis`, `belge_baglantisi`, `not`.
- `kira_tarlalari`: `kira_id`, `tarla_id`, `kira_alani_da`, `hisse_orani`.
- `kira_odemeleri`: `kira_id`, `tarih`, `tutar`, `yontem` (havale / nakit / ürünle), `not`.

**Erişim**
- `yoneticiler`: `kullanici_id`, `eposta`.

## 7. Hesap kuralları

1. **Alım toplamı** = Σ kalem tutarı. **Ödenecek toplam** = alım toplamı + vade faizi. **Borç** = ödenecek toplam − ödemeler. **Yaklaşan vade** = borcu olan ve vadesi gelen alımlar. Borç yaşlandırma: borçlu alımlar vadeye kalan/geçen güne göre kovalara ayrılır (vadesiz, 0-14 gün, 15-60 gün, 60+ gün, gecikmiş).
2. **Vade faizi (finansman gideri)** = alım toplamı × yıllık faiz × (vade tarihi − alım tarihi) ÷ 365, alım kaydındaki oranla. Sözleşme tutarı sabittir: erken kısmi ödeme faizi azaltmaz. Tarla/mahsul maliyetine karıştırılmaz, "finansman" satırı olarak ayrı görünür.
3. **Stok maliyeti**: her girişle birlikte ağırlıklı ortalama güncellenir. Açılış stoğu, sayımda girilen birim maliyetle başlar.
4. **Dağıtım ağırlığı (benim kararım):** bir girdinin kullanılan toplamı mahsullere **doz × mahsul alanı** oranında dağıtılır. Dozlar `Girdiler` kataloğundaki mahsul bazlı varsayılan dozlardır. Mazot için ağırlık, `mazot_katsayilari` × geçiş sayısı × mahsul alanıdır.
5. **Genel giderler** (mahsul alanı boş olanlar) mahsul alanı oranında dağıtılır.
6. **Mahsul dekar maliyeti** = (mahsula düşen girdi + mazot + işçilik + hizmet + bakım + sigorta payları) ÷ mahsul alanı. **Kendi yeri** ve **icar tarlası** ayrı kolon: icar tarlasına kira (`kira_sozlesmeleri`'nden, kira alanına bölünmüş) eklenir.
7. **Ürünle ödeme (takas)**: nakit borç değil ürün borcu olarak izlenir (kg), vadede teslimle kapanır; fırsat maliyeti hesaplanmaz.
8. **Paranın fırsat maliyeti (Iso kararı, ayrı satır):** Fiilen ödenen her nakit ödeme (alım ve kira ödemeleri), ödeme tarihinden ilgili mahsulün `satis_tarihi`ne kadar işler: tutar × oran × gün/365. Oran, `finansman_oranlari`'ndan **ödeme tarihinde geçerli** orandır. Peşin ödemede ödeme alım tarihindedir; vadeli alımda ödeme vadede yapıldığından vade faizi (kural 2) ile fırsat maliyeti **çakışmaz**: vade faizi alımdan ödemeye kadar, fırsat maliyeti ödemeden satışa kadar işler. Ödeme satış tarihinden sonra yapılmışsa fırsat maliyeti 0'dır. `urunle` ve `mahsup` ödemelerde hesaplanmaz. Ödeme birden fazla kaleme aitse kalem tutarına oranla paylaştırılır; mahsul etiketli kalem doğrudan o mahsulün satış tarihini, `Genel` kalem mahsul alanı oranını, stoklu girdi kalemi kural 11'i kullanır. Raporda "finansman gideri (vade faizi)" ile "paranın fırsat maliyeti" iki ayrı satırdır ve toplam maliyete birlikte girer.
9. **Kategori raporu:** Her kalem bir kategoriye bağlı olduğundan gün sonunda her gider kategori toplamıyla görülür. Personel kategorileri ayrıca "Personel" görünümünde kişi bazında detaylanır (kimin ne kadar alacağı, ne kadar ödendiği).
10. Rapor, seçili sezona göredir (Eylül-Ağustos).
11. **Stoklu girdide fırsat maliyeti.** Gübre Kasım'da ödenir, Mart'ta kullanılır, satış Temmuz'dadır; para o süre stokta bağlıdır. Hesap ödeme bazlı aynen yapılır (kural 8); mahsul payı ve pencere sonu kullanım dağıtımındaki paya (kural 4) göre mahsul mahsul belirlenir. Girdinin **kullanılan oranı** = sezon kullanım tutarı ÷ sezon giriş tutarı (en çok 1). Fırsat maliyetinin bu oran kadarı mahsullere gider. Kalanı mahsula **verilmez**; ayrı satır "**Stokta bekleyen paranın maliyeti**" olur ve ödeme tarihinden sezon bitişine (ya da bugüne, hangisi önceyse) kadar işler. Ortalama maliyete eklenmez (basit kalsın). Sayım yapılmadan önce kullanılan oran 0'dır, yani para stokta sayılır.
12. **Bugüne kadar / satışa kadar.** Fırsat maliyeti iki görünümde verilir: "bugüne kadar işleyen" (pencere sonu = min(bugün, satış tarihi)) ve "satışa kadar tahmini" (pencere sonu = satış tarihi). Sezon ortasında ikisi farklıdır; Excel'in plan mantığı ikinci görünüme karşılık gelir.
13. **Vade kıyası** (alım formunda ve vadeli alım detayında). Aynı alım için iki senaryo: (a) *vadeli:* vade faizi + vade tarihinde ödenecek toplamın fırsat maliyeti (vade satıştan sonraysa 0); (b) *peşin:* alım toplamının, alım tarihinden satışa kadar fırsat maliyeti (alım tarihindeki oranla). Fark = (a) − (b); pozitifse vade, peşinden pahalıdır. Peşin fiyatın vadeli fiyattan düşük olduğu durum kullanıcı tarafından ayrıca değerlendirilir, sistem aynı mal bedelini varsayar. Örnek: 15 ton × 40.000 = 600.000 TL, %25, 12 ay vade, alım 20.11.2026, satış 20.07.2027 (242 gün): vadeli = 150.000 TL (vade satıştan sonra, fırsat maliyeti 0); peşin = 600.000 × %25 × 242/365 = 99.452,05 TL; fark +50.547,95 TL, vade pahalı.

## 8. Ekranlar (`finans.html`, yönetici)

Sekmeler: **Özet** (sezon toplam alım, ödenen, kalan borç, yaklaşan vadeler, stok değeri), **Alımlar** (liste, süzme, yeni alım formu: kalem ekle), **Ödemeler** (vade takvimi, borç yaşlandırma kovaları, ödeme gir), **Girdiler** (katalog, fiyat geçmişi), **Envanter** (tahmini kalan, sayım gir), **Kira** (mal sahibi listesi, ödenen/kalan, sözleşme ve bitiş uyarısı), **Maliyet** (mahsul TL/da raporu; fırsat maliyeti "bugüne kadar" ve "satışa kadar tahmini" iki sütun; "Stokta bekleyen para" satırı). **Alımlar** formunda vade kıyası kutusu. **Özet**'te "Paranın maliyeti" ayarı: oran tarihçesi ve mahsul satış tarihleri.

Mobil ve masaüstünde kullanılabilir; Türkçe; para ve tarih Türkçe biçimli.

## 9. Yedekleme ve güvenlik

- Ücretsiz planda otomatik yedek yok. **Kendi yedeğimizi kurarız:** zamanlanmış bir iş, tabloları Iso'nun Drive'ındaki "Tarım Yedek" Sheet'ine yazar (Sheet de böylece okunabilir kopya olur). Yedeğin çalıştığı Özet sekmesinde "son yedek zamanı" olarak görünür.
- Ücretsiz proje bir hafta hareketsizse duraklatılır (veri silinmez, tek tıkla açılır). Düzenli kullanımda sorun olmaz; hareketsiz dönemlerde yedek işi aynı zamanda uyandırma görevi görür.
- Anon anahtar `config.js`'te; service-role anahtarı yalnızca sunucu tarafı işlerde (Supabase sırları) tutulur, depoda yok.
- Her değişiklik `guncelleme_zamani` ve (finans tablolarında) değişikliği yapan kullanıcıyla kaydedilir.
- Silme yok, `iptal` var.

## 10. Geçiş fazları

- **Faz A (bu dilim):** Supabase kurulumu; finans, envanter, kira tabloları ve `finans.html`; Excel'den iskelet içe aktarma; yedek işi. Şoför ve pilot etkilenmez. `tarlalar` bir kez Sheet'ten kopyalanır (tek yönlü).
- **Faz B:** "Sheet ile eşitle" komutu: tarlalar, iş emirleri, şoförler; yön ve fark listesi onaylı; çakışmada Iso seçer. Bir geçiş tarihi belirlenir.
- **Faz C:** Şoför ve yönetici sayfaları veritabanına geçer, Sheet salt okunur kopya olur. Her eylem eşdeğerlik testinden geçmeden geçilmez.

Faz B ve C ayrı tasarım turlarıyla ele alınır; bu belge yalnızca Faz A'yı bağlar.

## 11. Excel'den alınacak iskelet (rakamsız)

Girdi listesi (kategori, birim, ambalaj, analiz), mazot katsayıları, mal sahibi/muhatap listesi (isimler), kira sözleşmesi iskeleti (Kira Detay yapısı), bakım aralıkları (sonraki dilim için saklanır). Plan rakamları, fiyatlar ve bütçe **alınmaz**.

## 12. Kabul kriterleri (Faz A)

- Iso e-posta bağlantısıyla girebiliyor; başka e-posta veya anonim istek hiçbir finans satırı okuyamıyor (otomatik test).
- Gerçek bir alım (örnek: vadeli gübre) kalemleriyle girilip kısmi ödenebiliyor; borç ve vade doğru görünüyor.
- Aynı girdi için iki farklı fiyatla iki alım girilince fiyat geçmişi iki satır gösteriyor, güncel tahmini fiyat sonuncuyu veriyor.
- Açılış sayımı + alım + yeni sayım ile kullanılan miktar ve ortalama maliyetle değeri doğru çıkıyor; mahsullere dağıtım toplamı kullanılan miktara eşit.
- Kira sözleşmesi, ödeme ve kalan borç sahip bazında doğru; sözleşme bitişi yaklaşınca uyarı çıkıyor.
- Mahsul TL/da raporu kendi yeri ve icar kolonlarıyla çıkıyor; vade faizi (finansman gideri) ve paranın fırsat maliyeti iki ayrı satırda.
- Kategorisiz kalem kaydedilemiyor; kategori raporu tüm gideri eksiksiz topluyor (toplamı alım toplamıyla eşit).
- Şoför/işçi ödemeleri gider olarak görünüyor ve "Personel" görünümünde kişi bazında detaylanıyor.
- Peşin ödenen bir alım için fırsat maliyeti, elle hesapla (tutar × oran × gün/365) uyuşuyor; oran değiştikten sonra eski ödemenin maliyeti değişmiyor.
- Vadesi satıştan sonra olan alımda fırsat maliyeti 0, vade faizi tam; vade kıyası kural 13'teki örneği (fark +50.547,95 TL) veriyor.
- Stoklu girdi: kullanılmayan kısmın fırsat maliyeti mahsul maliyetine girmiyor, "Stokta bekleyen para" satırında çıkıyor; kullanılan kısım satış tarihine, kalan kısım sezon bitişine kadar işliyor; ikisinin toplamı elle hesapla uyuşuyor (örnek: 60.000 TL, yarısı kullanıldı, %25, buğday satışı 242 gün sonra: 4.972,60 TL mahsula, 30.000 TL için 284 günlük 5.835,62 TL stokta bekleyen).
- Kira ödemesinin de fırsat maliyeti hesaplanıyor (icar tarlası maliyetine giriyor).
- Maliyet raporu "bugüne kadar" ve "satışa kadar tahmini" sütunlarını veriyor; satış tarihinden sonra ikisi eşit.
- Yedek işi çalışıyor, "son yedek" zamanı görünüyor.
- Şoför sayfasında ve ağ yanıtlarında hiçbir finans verisi yok; mevcut pilot akışı değişmeden çalışıyor.
- Depoda gerçek veri, token ya da service-role anahtarı yok.

## 13. Benim verdiğim kararlar (Iso düzeltebilir)

1. Finans ayrı sayfa olarak başlar (`finans.html`), mevcut yönetici ekranına sonra birleşir.
2. Giriş: parolasız e-posta bağlantısı.
3. Dağıtım ağırlığı doz × alan; genel giderler alan oranında.
4. Vade faizi alım kaydındaki orandır; paranın fırsat maliyeti ayrı ve ayarlanabilir bir orandır (bölüm 7, kural 8).
5. Sezon Eylül-Ağustos; silme yok, iptal var.
6. Belge fotoğrafları ilk dilimde Drive bağlantısı olarak tutulur (depolama sınırı nedeniyle).
7. Vade faizi sözleşme tutarı olarak sabittir (alım toplamı üzerinden); erken kısmi ödeme faizi azaltmaz. Basit faiz, bileşik değil (Excel ve tedarikçi pratiğiyle uyumlu).
8. Fırsat maliyeti oranı tarihçeli tablodur, ödeme günündeki oran kullanılır. Şimdilik tek oran (borçlanma); özkaynak/mevduat oranı sonraya.
9. Kullanılmayan stokun parası mahsula yüklenmez, ayrı satırda görünür; ortalama maliyete eklenmez.
10. Tam nakit akışı tahmini (ay ay kredi ihtiyacı) bu dilimde yok; vade takvimi ve borç yaşlandırma var.

## 14. Iso'nun kararları (2026-12-06)

1. **KDV:** Tutarlar KDV dahil, KDV mahsup edilmez, ayrı izlenmez.
2. **Paranın fırsat maliyeti:** Ayrıca hesaplanır (kural 7.8). Vadeli alımlarda vade faizi gider olarak zaten ayrı hesaplanır.
3. **Şoför ve işçi ödemeleri:** Gider olarak görünür, ama personel kodlu olur (kategori + `personel_id`) ve istenince personel bazında detaylandırılır. Her kalem kategori taşır, gün sonunda her şey kategori olarak görülür.

## 15. Kalan küçük açık nokta

- Fırsat maliyeti için başlangıç yıllık oran (Excel'deki Ziraat Bankası faizi %25 olarak geçiyordu, geçerlilik tarihiyle `finansman_oranlari`'na girilir) ve her mahsulün satış tarihi kurulum sırasında Iso'dan alınır.
