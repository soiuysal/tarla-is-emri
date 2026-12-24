// Ilk kurulum: tum sekmeleri ve basliklari olusturur, varsayilan degerleri
// yazar, acilir listeleri ve bicimlendirmeyi kurar. Birden fazla kez
// calistirmak guvenlidir (idempotent): mevcut veriyi silmez.

function ilkKurulum() {
  if (sheetMenusuKapali_()) return;
  // Tablo ciftligin saatinde olmali; yoksa metin olarak yazilan saatler kayar.
  SpreadsheetApp.getActiveSpreadsheet().setSpreadsheetTimeZone('Europe/Istanbul');
  Object.keys(BASLIKLAR).forEach(function (ad) {
    var sheet = sablonSheetGetir_(ad);
    basliklariYazCiz_(sheet, BASLIKLAR[ad]);
  });

  varsayilanlariDoldur_();
  isEmirleriBicimlendir_();
  isEmirleriAcilirListeler_();
  dosyayiTarimKlasorüneTasi_();

  SpreadsheetApp.getUi().alert('Ilk kurulum tamamlandi. Simdi "Operasyon" menusunden ' +
    '"Tarlalari ice aktar" ve "Girdileri yenile" calistirabilirsin.');
}

function varsayilanlariDoldur_() {
  var ayarlar = sablonSheetGetir_(SEKME.AYARLAR);
  var mevcutAnahtarlar = ayarlar.getLastRow() > 1
    ? ayarlar.getRange(2, 1, ayarlar.getLastRow() - 1, 1).getValues().map(function (r) { return r[0]; })
    : [];
  var eklenecek = [];
  Object.keys(AYARLAR_VARSAYILAN).forEach(function (anahtar) {
    if (mevcutAnahtarlar.indexOf(anahtar) === -1) {
      eklenecek.push([anahtar, AYARLAR_VARSAYILAN[anahtar]]);
    }
  });
  if (eklenecek.length) {
    ayarlar.getRange(ayarlar.getLastRow() + 1, 1, eklenecek.length, 2).setValues(eklenecek);
  }

  var isTurleri = sablonSheetGetir_(SEKME.IS_TURLERI);
  if (isTurleri.getLastRow() <= 1) {
    isTurleri.getRange(2, 1, IS_TURLERI_VARSAYILAN.length, 3).setValues(IS_TURLERI_VARSAYILAN);
  }
}

function isEmirleriBicimlendir_() {
  var sheet = sablonSheetGetir_(SEKME.IS_EMIRLERI);
  var baslik = BASLIKLAR.Is_Emirleri;
  var maxSatir = Math.max(sheet.getMaxRows(), 500);

  // Sistem kolonlari: gri arka plan + uyari korumali.
  IS_EMIRLERI_SISTEM_KOLONLARI.forEach(function (kolonAdi) {
    var idx = basligaGoreIndeks_(baslik, kolonAdi) + 1;
    if (idx <= 0) return;
    var aralik = sheet.getRange(2, idx, maxSatir - 1, 1);
    aralik.setBackground('#f1f3f4');
    var koruma = aralik.protect();
    koruma.setWarningOnly(true);
    koruma.setDescription('Sistem kolonu: ' + kolonAdi);
  });

  // Durum kolonu icin kosullu bicimlendirme.
  var durumIdx = basligaGoreIndeks_(baslik, 'durum') + 1;
  if (durumIdx > 0) {
    var durumAraligi = sheet.getRange(2, durumIdx, maxSatir - 1, 1);
    var kurallar = [
      SpreadsheetApp.newConditionalFormatRule()
        .whenTextEqualTo('Yapılacak').setBackground('#f8d7da').setRanges([durumAraligi]).build(),
      SpreadsheetApp.newConditionalFormatRule()
        .whenTextEqualTo('Başlandı').setBackground('#fff3cd').setRanges([durumAraligi]).build(),
      SpreadsheetApp.newConditionalFormatRule()
        .whenTextEqualTo('Yarım kaldı').setBackground('#fff3cd').setRanges([durumAraligi]).build(),
      SpreadsheetApp.newConditionalFormatRule()
        .whenTextEqualTo('Tamamlandı').setBackground('#d4edda').setRanges([durumAraligi]).build(),
      SpreadsheetApp.newConditionalFormatRule()
        .whenTextEqualTo('İptal').setBackground('#e2e3e5').setRanges([durumAraligi]).build()
    ];
    var digerKurallar = sheet.getConditionalFormatRules().filter(function (k) {
      return k.getRanges()[0].getColumn() !== durumIdx;
    });
    sheet.setConditionalFormatRules(digerKurallar.concat(kurallar));
  }
}

function isEmirleriAcilirListeler_() {
  var sheet = sablonSheetGetir_(SEKME.IS_EMIRLERI);
  var baslik = BASLIKLAR.Is_Emirleri;
  var maxSatir = Math.max(sheet.getMaxRows(), 500);

  var tarlalar = sablonSheetGetir_(SEKME.TARLALAR);
  var adIdx = basligaGoreIndeks_(BASLIKLAR.Tarlalar, 'ad') + 1;
  var tarlaAraligi = tarlalar.getRange(2, adIdx, Math.max(tarlalar.getMaxRows() - 1, 1), 1);
  var tarlaKurali = SpreadsheetApp.newDataValidation().requireValueInRange(tarlaAraligi, true).setAllowInvalid(false).build();
  sheet.getRange(2, basligaGoreIndeks_(baslik, 'tarla') + 1, maxSatir - 1, 1).setDataValidation(tarlaKurali);

  var isTurleri = sablonSheetGetir_(SEKME.IS_TURLERI);
  var isTuruAraligi = isTurleri.getRange(2, 1, Math.max(isTurleri.getMaxRows() - 1, 1), 1);
  var isTuruKurali = SpreadsheetApp.newDataValidation().requireValueInRange(isTuruAraligi, true).setAllowInvalid(false).build();
  sheet.getRange(2, basligaGoreIndeks_(baslik, 'is_turu') + 1, maxSatir - 1, 1).setDataValidation(isTuruKurali);

  var girdiler = sablonSheetGetir_(SEKME.GIRDILER);
  var girdiAraligi = girdiler.getRange(2, 1, Math.max(girdiler.getMaxRows() - 1, 1), 1);
  var girdiKurali = SpreadsheetApp.newDataValidation().requireValueInRange(girdiAraligi, true).setAllowInvalid(true).build();
  ['girdi_1', 'girdi_2', 'girdi_3'].forEach(function (kolonAdi) {
    sheet.getRange(2, basligaGoreIndeks_(baslik, kolonAdi) + 1, maxSatir - 1, 1).setDataValidation(girdiKurali);
  });

  var durumListesi = ['Yapılacak', 'Başlandı', 'Yarım kaldı', 'Tamamlandı', 'İptal'];
  var durumKurali = SpreadsheetApp.newDataValidation().requireValueInList(durumListesi, true).setAllowInvalid(false).build();
  sheet.getRange(2, basligaGoreIndeks_(baslik, 'durum') + 1, maxSatir - 1, 1).setDataValidation(durumKurali);
}

// clasp'in --parentId secenegi beklendigi gibi calismadigi icin dosya
// Drive'in kokunde olusmus olabilir; burayi "Tarim" klasorune tasiyoruz.
function dosyayiTarimKlasorüneTasi_() {
  var klasorId = PropertiesService.getScriptProperties().getProperty('TARIM_KLASOR_ID');
  if (!klasorId) return; // klasor ID'si verilmediyse tasima yapilmaz.
  var dosya = DriveApp.getFileById(SpreadsheetApp.getActiveSpreadsheet().getId());
  var klasor = DriveApp.getFolderById(klasorId);
  var mevcutUstler = dosya.getParents();
  var zatenIcinde = false;
  while (mevcutUstler.hasNext()) {
    if (mevcutUstler.next().getId() === klasorId) zatenIcinde = true;
  }
  if (!zatenIcinde) {
    klasor.addFile(dosya);
    var eskiUstler = dosya.getParents();
    while (eskiUstler.hasNext()) {
      var ust = eskiUstler.next();
      if (ust.getId() !== klasorId) ust.removeFile(dosya);
    }
  }
}
