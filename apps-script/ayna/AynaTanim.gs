// Supabase kopyasina giden ham sekmeler ve sutunlar (tek liste). Yalniz bu
// beyaz listedeki sutunlar kopyalanir; ic_not, telefon, token, kod, link, foto,
// not, ada, parsel ve yonetici_eposta hicbir zaman buraya girmez.
var AYNA_SEKMELERI = {
  Tarlalar: { anahtar: 'tarla_id', sutunlar: ['tarla_id', 'ad', 'koy', 'mahsul', 'alan_da',
    'merkez_enlem', 'merkez_boylam', 'yol_tarifi_url', 'geometri', 'aktif'] },
  Is_Emirleri: { anahtar: 'is_id', sutunlar: ['is_id', 'tarla', 'planlanan_tarih', 'bitis_tarihi', 'is_turu', 'alt_tur',
    'alan_da', 'girdi_1', 'doz_1', 'girdi_2', 'doz_2', 'girdi_3', 'doz_3', 'plan_notu', 'durum', 'ilerleme_yuzde',
    'baslayanlar', 'tamamlayan', 'baslama_zamani', 'tamamlanma_zamani', 'sofor_notu', 'su_lt_da',
    'hava_durumu', 'hava_sicaklik_c', 'hava_ruzgar_kmh', 'hava_ruzgar_yonu', 'hava_hamle_kmh', 'hava_yagis_mm',
    'hava_nem_yuzde', 'planli_makineler'] },
  Is_Turleri: { anahtar: 'is_turu', sutunlar: ['is_turu', 'kisaltma', 'girdi_gerekir'] },
  Girdiler: { anahtar: 'girdi_adi', sutunlar: ['girdi_adi', 'birim', 'kategori', 'doz_bugday', 'doz_aycicegi', 'doz_kanola', 'aktif'] },
  Konumlar: { anahtar: 'sofor', sutunlar: ['sofor', 'enlem', 'boylam', 'zaman'] },
  Makineler: { anahtar: 'makine_id', sutunlar: ['makine_id', 'ad', 'tur', 'durum', 'aktif', 'sayac',
    'ekipman_turu', 'marka', 'model'] },
  Is_Makineleri: { anahtar: 'is_id|sofor', sutunlar: ['is_id', 'sofor', 'traktor_id', 'ekipman_id'] },
  Ayarlar: { anahtar: 'anahtar', sutunlar: ['yenileme_saniye', 'konum_saniye', 'saat_dilimi', 'okuma_kaynagi',
    'yonetici_okuma_kaynagi'] },
  Soforler: { anahtar: 'kisi_id', sutunlar: ['kisi_id', 'ad', 'aktif'] }
};

// Apps Script'in hesaplayip ittigi sekmeler (Sheet'te karsiliklari yok).
var AYNA_HESAPLI_SEKMELER = ['Saat_Sorulari', 'Makine_Saatleri', 'Bakim_Durumlari'];
// Telefon, kisiler, not, ada ve parsel yalniz burada: yalniz yoneticinin okudugu ayri tablolar, ayri itme
// fonksiyonu (api.ayna_hassas_yaz). Sutunlari aynaServisler_ / aynaTarlaKadastro_ kurar.
var AYNA_HASSAS_SEKMELER = ['Servisler', 'Tarla_Kadastro'];
// Denetcinin 15 dakikada bir okudugu sekmeler (tetikleyici suresi sinirli): cok sayida makine sekmesi okurlar.
// Yazma ve elle duzenleme onlari yine aninda iter; kirli ya da gunu eskimis sekme beklemez.
var AYNA_SEYREK_SEKMELER = AYNA_HESAPLI_SEKMELER.concat(['Servisler']);
// Bunlardan biri denetcide degismis bulunursa seyrek sekmeler o calismada okunur (hesaplar bunlara dayanir).
var AYNA_HESAP_KAYNAKLARI = ['Is_Emirleri', 'Is_Makineleri', 'Makineler', 'Ayarlar'];
// Satirlari gune bagli sekmeler -> son itmenin Istanbul gununu tutan Script Property.
var AYNA_GUNLUK_SEKMELER = { Saat_Sorulari: 'ayna_saat_gun', Bakim_Durumlari: 'ayna_bakim_gun' };

// Tarih ve zaman sutunlari kopyada Apps Script'in karsilastirdigi metinle durur.
var AYNA_TARIH_SUTUNLARI = ['planlanan_tarih', 'bitis_tarihi'];
var AYNA_ZAMAN_SUTUNLARI = ['baslama_zamani', 'tamamlanma_zamani', 'zaman'];

// Yalniz sozluk gibi okunan sekmeler (EylemDurum.gs: son satir kazanir): tekrar anahtarda son satir itilir.
var AYNA_SON_KAZANIR = ['Is_Turleri', 'Girdiler'];
