# Toplu tarla seçimi, gelecek yıl planı ve faaliyetler (yalnız yönetici)

Durum: onaylandı (Nadas listeden çıkarıldı). Bu dosyada gerçek tarla, kişi ya da tutar yok.

## Amaç
Iso bir sonraki yılın mahsul planını haritadan tarla seçerek yapsın, birden çok tarlaya tek seferde iş açsın, planlanan ve tamamlanan işleri yönetici ekranında görsün.

## Hedefler

### 1. Seç modu
- Haritada **Seç** düğmesi. Tarlaya dokunmak seçer ya da seçimi kaldırır; bu sırada tarla kartı açılmaz.
- Sağ üstte panel: tarla sayısı, toplam dekar, mahsule göre dekar. Düğmeler: **Ürün planla**, **Faaliyet oluştur**, **Temizle**, **Kapat**.
- Panelde yıl anahtarı: **Bu sezon** / **Plan (gelecek sezon)**. Plan görünümünde harita o yılın planına göre boyanır, planlanmamış tarlalar gri; toplamlar o yıla göredir.

### 2. Toplu ürün planı
- Mahsul **açılır listeden** seçilir (Iso istedi): Buğday, Ayçiçeği, Kanola, Arpa, Yulaf, Fiğ, Diğer (elle). Ek ürünler benim önerim. Aynı liste tarla detayındaki mahsul formunda da kullanılır, böylece yazım farkı toplamları bölmez.
- Yıl seçilir. Varsayılan gelecek sezon; yalnız gelecek yıllar.
- Seçilen tarlalardan bazılarında o yıl için plan varsa sayısı söylenir, onayla üzerine yazılır.
- Tarla detayındaki mahsul geçmişiyle aynı yere (veritabanı, tarla koduyla) yazılır; veritabanı girişi gerekir.
- Bu sezonun mahsulü Mahsul Planı'ndan gelmeye devam eder.

### 3. Toplu faaliyet
- Alanlar Sheet'teki iş emriyle aynı: planlanan tarih, iş türü, alt tür, en çok 3 girdi ve dozu, plan notu. İş türü ve girdi adları Sheet'teki listelerden açılır liste olarak gelir.
- Doz boşsa her tarlanın kendi mahsulüne göre Girdiler'deki varsayılan yazılır; doluysa hepsine aynısı.
- Kaydetmeden önce özet: tarla sayısı, toplam dekar, girdi başına toplam miktar.
- `Is_Emirleri`'ne tarla başına bir satır yazılır. Şoför görünürlük kuralı değişmez (tarihi gelince görünür).
- Aynı istek tekrar gönderilirse ikinci kez iş açılmaz.

### 4. Faaliyetler ekranı
- Yönetici ekranında **Harita | Faaliyetler** sekmeleri.
- Gruplar: **Planlanan** (geciken dahil), **Devam eden**, **Tamamlanan**, ayrıca **İptal**; iş türü filtresi.
- Satır: tarih, tarla, iş türü ve alt tür, dekar, durum, kim yaptı. Dokununca iş detayı ve geçmişi açılır.
- Henüz başlanmamış iş **İptal et** ile iptal edilebilir (yanlış toplu açılan işler için).

## Hedef olmayanlar
- Var olan iş emrini uygulamadan düzenlemek (Sheet'te kalır).
- Şoför ekranında herhangi bir değişiklik.
- Planı otomatik olarak "bu sezon"a taşımak (aşağıya bak).

## Kısıtlar
- Yeni eylemler yalnız yöneticiye açık. Sheet'e fiyat, kira, sahip yazılmaz. Mahsul Planı dosyasına yazılmaz.
- Şoför dosyalarında finans/veritabanı adı geçmez (gizlilik testi).

## Yaklaşımlar (ürün planı nerede dursun)
1. **Veritabanında yıl bazında (seçilen).** Tarla detayındaki geçmişle aynı yer; bu sezonun kaynağıyla çakışmaz.
2. Uygulama Sheet'teki mahsulü ezsin. Iso planı gelecek yıl için yaptığından gerek yok; içe aktarmayla çakışırdı.
3. Sheet'e yıl sütunları eklemek. İkinci bir kayıt yeri doğururdu.

Faaliyetler için tek makul yol aynı `Is_Emirleri` sekmesidir; şoförler değişiklik görmez.

## Sonraya kalan
Eylül 2027 ekiminden önce 2028 planı "bu sezon"a alınmalı: harita rengi ve varsayılan dozlar Sheet'teki mahsulden geliyor.

## Yapımcıya kalan (benim kararlarım)
- Yeni eylemler: `is_secenekleri` (iş türleri ve girdiler), `is_olustur`, `is_iptal`. Faaliyet listesi mevcut `durum` eylemini geniş tarih aralığıyla kullanır.
- Telefonda seçim paneli küçülüp açılabilir.
- İki parça: önce Faaliyetler ekranı ve Seç modu, sonra ürün planı ve faaliyet oluşturma.

## Ek (2026-12-09): tarih araligi ve art arda urun

- Faaliyete istege bagli bitis tarihi (`Is_Emirleri.bitis_tarihi`). Sofor ekrani degismez.
- Bir tarlada ayni yil art arda birden fazla urun (Iso: "art arda"; yan yana bolme yok). `tarla_mahsul_gecmisi.sira` 1-3, goc 013. Harita rengi ve hazir dozlar 1. urune gore.

## Ek (2026-12-09): grup ve tek is duzenleme (Iso onayladi)

- Birlikte acilan isler Faaliyetler'de tek satir; grup ya da tek is duzenlenir / iptal edilir, ikisi de acik.
- Tarla detayindaki duzenleme yalniz o isi etkiler. Toplu duzenleme yalniz degistirilen alanlari yazar; tek tek yapilan degisiklikler korunur.
- Duzenlenen: tarih araligi, alt tur, girdi/doz, not. Yalniz baslanmamis isler. Silme = iptal.
- Grup, Kayitlar'daki is_olustur islem kimliginden turetilir; Sheet'e sutun eklenmez.
