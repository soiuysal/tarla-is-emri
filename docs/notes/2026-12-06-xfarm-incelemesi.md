# xFarm uygulaması incelemesi (2026-12-06)

Iso'nun isteğiyle xFarm'ın (kendi "Uysal Agriculture" hesabı, 108 tarla) Faaliyet, Tarla ve
Mahsul Planlaması ekranları Chrome'da incelendi. Hiçbir veri kaydedilmedi/değiştirilmedi,
sadece formlar gezildi ve geri alındı. Aşağıdakiler **ilham notu**dur, kabul edilmiş bir
özellik listesi değildir — bkz. [[feedback_pilot_once_genisletme_sonra]] (pilot bitmeden
büyük özellik eklenmez).

## Faaliyet oluşturma akışı (sihirbaz)

1. **Tür seç**: Koruma, Tohumlama, Nakil, Gübreleme, Sulama, Hasat (+ "Tümünü gör")
2. **Mahsul/tarla seç**: tarla kartlarından çoklu seçim; filtreler: Saha, Mahsul, Çeşitlilik,
   Dönem, Tedarik zinciri hedefi, Yönetim tipi (kendi yeri/icar), Grup, Üretim partileri
3. **Temel bilgiler**: durum "Tamamlandı / Yapılacaklar" toggle'ı, başlangıç-bitiş tarih/saat,
   kullanıcı başına çalışılan saat, başlık, not
4. **Özel bilgiler** (Koruma örneği): resmi ruhsat numaralı ilaç veritabanından ürün arama
   (stokta var/yok), **hektar başına doz ↔ kullanılan toplam doz** iki yönlü otomatik hesap +
   birim seçici, "başka ürün ekle" ile karışım, hasat öncesi bekleme süresi (gün), yeniden
   giriş aralığı (gün), tampon bölge, kullanılan su miktarı → toplam su tüketimi otomatik,
   teknik onay, istila düzeyi, tedavinin etkinliği, müdahale nedeni
5. **Operasyonlar ve Kaynaklar**: makine seç, kullanıcı(lar) ata
6. **Ek bilgiler**: "Bu yetiştirme döngüsünü tamamlıyor mu?" (Evet/Hayır), fenolojik aşama,
   dosya/foto ekleme

Aktivite listesi 4 sekmeli: **Tamamlayınız** (karma liste), **Plan** (sadece planlanan/gelecek
işler), **Otomatik aktiviteler** (PRO), **Doğrulama**.

## Tarla yönetimi

- **Tarlalarım**: görsel kart ızgarası (uydu görüntüsü + mahsul rozeti + ad + "Etkinlik ekle"
  kısayolu), Liste/Detay görünümleri, sağda toplam alan ve mahsul bazında dekar istatistiği
- **Yeni tarla**: haritada elle poligon çizme veya dosyadan içe aktarma
- **Tarla detay sayfası**: **"Son 5 yıldaki mahsuller"** şeridi — her yıl ayrı kart, o yılın
  mahsulü gösteriliyor, boş yıllara "+ Mahsul" ile ileriye dönük planlama. Bu, tarla bazında
  çok yıllı ekim geçmişi/planı tutmanın xFarm'daki karşılığı.
  - Alt sekmeler: Aktivite (tarlaya özel iş geçmişi), Not, Bitki, Çekler (PRO)
  - **Bilgi > Tapu kaydı** tablosu: Sahip, Yönetim türü (örn. "Ortak mülkiyet"), Kullanım
    türü, kullanılan alan vs. — yani xFarm'da mülkiyet/kira bilgisi **tarlaya doğrudan bağlı**
    tutuluyor ve tek kullanıcı tipi var (rol ayrımı yok). Bizim bölüm 3 gizlilik ayrımımızı
    (bu bilgi şoföre hiç gitmez) doğruluyor.
  - Sağda "Talimatlar" butonu — bizim "Yol tarifi" butonunun muadili

## Mahsul Planlaması

PRO (ücretli) özellik, bu hesapta aktif değil (upsell penceresi çıktı). Vaat ettiği: tarla
bazında çok yıllı rotasyon planı, tekrarlanan faaliyet/ürün döngüsü yönetimi, maliyet
karşılaştırmalı senaryo, operatör iş yükü genel görünümü.

## Bizim projeye uyarlanabilecek fikirler (v2 adayı, şimdi değil)

- Doz girişinde dekar başına ↔ toplam iki yönlü otomatik hesap (zaten planımızda var, UX
  detayı olarak ilham alınabilir)
- Tarla kartında direkt "Etkinlik ekle" kısayolu
- Mahsul lejantına yüzde gösterimi (dekar yanında)
- Tarla bazında çok yıllı mahsul geçmişi/planı (bkz. [[project_genisletilmis_vizyon]])
