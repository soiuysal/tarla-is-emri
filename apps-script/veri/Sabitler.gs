// Operasyon Sheet'inin sekme adlari ve basliklari. Hicbir dosya ID'si, token
// ya da e-posta burada sabit (hardcoded) olarak durmaz; bunlar Script
// Properties'te ya da Ayarlar sekmesinde tutulur (CLAUDE.md bolum 1 ve 12).

var SEKME = {
  TARLALAR: 'Tarlalar',
  GIRDILER: 'Girdiler',
  IS_TURLERI: 'Is_Turleri',
  IS_EMIRLERI: 'Is_Emirleri',
  SOFORLER: 'Soforler',
  KONUMLAR: 'Konumlar',
  KAYITLAR: 'Kayitlar',
  AYARLAR: 'Ayarlar',
  MAKINELER: 'Makineler',
  SERVISLER: 'Servisler',
  SAAT_OKUMALARI: 'Saat_Okumalari',
  BAKIM_PLANLARI: 'Bakim_Planlari',
  BAKIM_KAYITLARI: 'Bakim_Kayitlari',
  IS_MAKINELERI: 'Is_Makineleri',
  IS_HIZLARI: 'Is_Hizlari',
  MAKINE_BELGELERI: 'Makine_Belgeleri',
  BAKIM_ANLATIMLARI: 'Bakim_Anlatimlari',
  SENKRON_DURUMU: 'Senkron_Durumu'
};

var BASLIKLAR = {
  Tarlalar: ['tarla_id', 'ad', 'mahsul', 'koy', 'ada', 'parsel', 'alan_da',
    'merkez_enlem', 'merkez_boylam', 'yol_tarifi_url', 'geometri', 'aktif', 'ic_not', 'kaynak', 'kaynak_ad'],
  Girdiler: ['girdi_adi', 'kategori', 'birim', 'doz_bugday', 'doz_aycicegi', 'doz_kanola', 'aktif'],
  Is_Turleri: ['is_turu', 'girdi_gerekir', 'kisaltma'],
  Is_Emirleri: ['is_id', 'planlanan_tarih', 'tarla', 'is_turu', 'alt_tur',
    'girdi_1', 'doz_1', 'girdi_2', 'doz_2', 'girdi_3', 'doz_3',
    'alan_da', 'toplam_ozet', 'plan_notu', 'durum', 'ilerleme_yuzde',
    'baslayanlar', 'baslama_zamani', 'tamamlayan', 'tamamlanma_zamani',
    'sofor_notu', 'son_guncelleme', 'tarla_id', 'bitis_tarihi', 'su_lt_da',
    'hava_durumu', 'hava_sicaklik_c', 'hava_ruzgar_kmh', 'hava_ruzgar_yonu',
    'hava_hamle_kmh', 'hava_yagis_mm', 'hava_nem_yuzde', 'planli_makineler'],
  Soforler: ['ad', 'telefon', 'token', 'aktif', 'link', 'kod', 'foto', 'not', 'kisi_id'],
  Konumlar: ['sofor', 'enlem', 'boylam', 'dogruluk_m', 'zaman'],
  Kayitlar: ['zaman', 'is_id', 'sofor', 'eylem', 'onceki_durum', 'yeni_durum', 'deger', 'istemci_islem_id'],
  Ayarlar: ['anahtar', 'deger'],
  // Makine parkuru (docs/features/12-machinery.md). Hicbirinde fiyat, deger ya da tutar yok.
  Makineler: ['makine_id', 'ad', 'tur', 'ekipman_turu', 'marka', 'model', 'model_yili', 'satin_alma_yili',
    'seri_no', 'plaka', 'sayac', 'durum', 'servis_id', 'parca_kodlari', 'sigorta_bitis', 'garanti_bitis',
    'kitapcik_dosya_id', 'ic_not', 'aktif', 'foto', 'ruhsat_dosya_id', 'muayene_bitis'],
  Servisler: ['servis_id', 'ad', 'tur', 'telefon', 'sofor_gorebilir', 'not', 'kisiler'],
  Saat_Okumalari: ['okuma_id', 'zaman', 'makine_id', 'saat', 'giren', 'kaynak', 'gecersiz', 'kayit_id'],
  Bakim_Planlari: ['plan_id', 'makine_id', 'bakim_adi', 'aralik_saat', 'aralik_dekar', 'aralik_ay',
    'ilk_saat', 'kaynak', 'onayli', 'aktif'],
  // Her satir bir bakim maddesinin anlatimi; resimler: satir basina 'dosyaId|baslik'.
  Bakim_Anlatimlari: ['plan_id', 'gerekenler', 'adimlar', 'dikkat', 'sayfalar', 'resimler'],
  Bakim_Kayitlari: ['kayit_id', 'makine_id', 'tarih', 'saat', 'plan_idler', 'yapilanlar', 'yapan', 'giren',
    'not', 'gecersiz'],
  Is_Makineleri: ['is_id', 'sofor', 'traktor_id', 'ekipman_id', 'zaman'],
  Is_Hizlari: ['is_turu', 'alt_tur', 'dekar_saat'],
  Makine_Belgeleri: ['belge_id', 'makine_id', 'ad', 'dosya_id', 'zaman', 'aktif'],
  // Supabase kopyasi karsilastirma sonuclari (docs/features/02-data-model.md).
  Senkron_Durumu: ['zaman', 'sekme', 'sonuc', 'fark_sayisi', 'ornek_anahtar']
};

// Is_Emirleri'nde Iso'nun elle doldurdugu kolonlar disinda kalan, sistemin
// yazdigi "gri + uyari korumali" kolonlar (bolum 6.4).
var IS_EMIRLERI_SISTEM_KOLONLARI = ['is_id', 'alan_da', 'toplam_ozet', 'ilerleme_yuzde',
  'baslayanlar', 'baslama_zamani', 'tamamlayan', 'tamamlanma_zamani', 'sofor_notu', 'son_guncelleme', 'tarla_id',
  'hava_durumu', 'hava_sicaklik_c', 'hava_ruzgar_kmh', 'hava_ruzgar_yonu', 'hava_hamle_kmh', 'hava_yagis_mm', 'hava_nem_yuzde',
  'planli_makineler'];

var GIRIS_MAX_DENEME = 5;
var GIRIS_KILIT_SANIYE = 60;
var GIRIS_GUNLUK_SINIR = 20; // isim basina gunde yanlis kod

var AYARLAR_VARSAYILAN = {
  yonetici_eposta: 'iuysal473@gmail.com',
  gun_sonu_raporu: 'Evet',
  yenileme_saniye: '20',
  konum_saniye: '60',
  saat_dilimi: 'Europe/Istanbul',
  okuma_kaynagi: 'sheet',
  yonetici_okuma_kaynagi: 'sheet'
};

var IS_TURLERI_VARSAYILAN = [
  ['İlaçlama', 'Evet', 'İL'],
  ['Gübreleme', 'Evet', 'GÜ'],
  ['Toprak işleme', 'Hayır', 'Tİ'],
  ['Ekim', 'Evet', 'EK'],
  ['Hasat', 'Hayır', 'HS'],
  ['Diğer', 'Hayır', 'Dİ']
];

// Tarlada yapilacak, listede olmayan is: ne yapilacagi alt_tur'a yazilir ve zorunludur.
var DIGER_IS_TURU = 'Diğer';

// Dekara su (Is_Emirleri.su_lt_da) yalniz bu is turunde yazilir.
var SU_IS_TURU = 'İlaçlama';

// ---- Makine parkuru ----
var MAKINE_SEKMELERI = [SEKME.MAKINELER, SEKME.SERVISLER, SEKME.SAAT_OKUMALARI, SEKME.BAKIM_PLANLARI, SEKME.BAKIM_KAYITLARI, SEKME.IS_MAKINELERI, SEKME.IS_HIZLARI, SEKME.MAKINE_BELGELERI, SEKME.BAKIM_ANLATIMLARI];
var MAKINE_TURLERI = ['Traktör', 'Römork', 'Ekipman'];
var MAKINE_DURUMLARI = ['Çalışıyor', 'Arızalı', 'Serviste', 'Satıldı'];
var SAYAC_TURLERI = ['saat', 'dekar', 'yok'];
var VARSAYILAN_SAYAC = { 'Traktör': 'saat', 'Römork': 'yok', 'Ekipman': 'dekar' };
var EKIPMAN_TURU_ONERILERI = ['Pulluk', 'Diskaro', 'Kültivatör', 'Mibzer', 'İlaçlama makinesi', 'Gübre serpme', 'Tırmık', 'Balya makinesi'];
var SERVIS_TURLERI = ['Bayi servisi', 'Usta', 'Lastikçi', 'Diğer'];
var BAKIM_YAPANLAR = ['Servis', 'Kendimiz'];
var MAKINE_METIN_EN_COK = 80;
var MAKINE_NOT_EN_COK = 500;
var SERVIS_KISI_EN_COK = 10;
var RUHSAT_KLASOR_ADI = 'Makine Ruhsatları';
var RUHSAT_EN_COK_UZUNLUK = 7000000; // base64 karakter, yaklasik 5 MB dosya
var KILAVUZ_KLASOR_ADI = 'Makine Kılavuzları';
var KILAVUZ_EN_COK_UZUNLUK = 27000000; // yaklasik 20 MB dosya
// Sheet'in sayiya ya da tarihe cevirmemesi gereken serbest metin sutunlari.
var MAKINE_METIN_KOLONLARI = {
  Makineler: ['ad', 'ekipman_turu', 'marka', 'model', 'seri_no', 'plaka', 'parca_kodlari', 'kitapcik_dosya_id', 'ic_not'],
  Servisler: ['ad', 'telefon', 'not', 'kisiler'],
  Bakim_Planlari: ['bakim_adi', 'kaynak'],
  Bakim_Kayitlari: ['plan_idler', 'yapilanlar', 'not']
};
