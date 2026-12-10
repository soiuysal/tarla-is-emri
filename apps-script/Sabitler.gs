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
  AYARLAR: 'Ayarlar'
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
    'hava_hamle_kmh', 'hava_yagis_mm', 'hava_nem_yuzde'],
  Soforler: ['ad', 'telefon', 'token', 'aktif', 'link', 'kod', 'foto'],
  Konumlar: ['sofor', 'enlem', 'boylam', 'dogruluk_m', 'zaman'],
  Kayitlar: ['zaman', 'is_id', 'sofor', 'eylem', 'onceki_durum', 'yeni_durum', 'deger', 'istemci_islem_id'],
  Ayarlar: ['anahtar', 'deger']
};

// Is_Emirleri'nde Iso'nun elle doldurdugu kolonlar disinda kalan, sistemin
// yazdigi "gri + uyari korumali" kolonlar (bolum 6.4).
var IS_EMIRLERI_SISTEM_KOLONLARI = ['is_id', 'alan_da', 'toplam_ozet', 'ilerleme_yuzde',
  'baslayanlar', 'baslama_zamani', 'tamamlayan', 'tamamlanma_zamani', 'sofor_notu', 'son_guncelleme', 'tarla_id',
  'hava_durumu', 'hava_sicaklik_c', 'hava_ruzgar_kmh', 'hava_ruzgar_yonu', 'hava_hamle_kmh', 'hava_yagis_mm', 'hava_nem_yuzde'];

var GIRIS_MAX_DENEME = 5;
var GIRIS_KILIT_SANIYE = 60;
var GIRIS_GUNLUK_SINIR = 20; // isim basina gunde yanlis kod

var AYARLAR_VARSAYILAN = {
  yonetici_eposta: 'iuysal473@gmail.com',
  eposta_bildirimi: 'Evet',
  yenileme_saniye: '20',
  konum_saniye: '60',
  saat_dilimi: 'Europe/Istanbul'
};

var IS_TURLERI_VARSAYILAN = [
  ['İlaçlama', 'Evet', 'İL'],
  ['Gübreleme', 'Evet', 'GÜ'],
  ['Toprak işleme', 'Hayır', 'Tİ'],
  ['Ekim', 'Evet', 'EK'],
  ['Hasat', 'Hayır', 'HS']
];

// Dekara su (Is_Emirleri.su_lt_da) yalniz bu is turunde yazilir.
var SU_IS_TURU = 'İlaçlama';
