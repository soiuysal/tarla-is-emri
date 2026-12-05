// Ortak yardimci fonksiyonlar.

function sablonSheetGetir_(ad) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(ad);
  if (!sheet) {
    sheet = ss.insertSheet(ad);
  }
  return sheet;
}

function basliklariYazCiz_(sheet, baslik) {
  var mevcutIlkSatir = sheet.getRange(1, 1, 1, Math.max(baslik.length, sheet.getMaxColumns())).getValues()[0];
  var bos = mevcutIlkSatir.every(function (h) { return h === ''; });
  if (bos) {
    sheet.getRange(1, 1, 1, baslik.length).setValues([baslik]);
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, baslik.length).setFontWeight('bold').setBackground('#e8eaed');
  }
}

// Script Properties'te olmayan bir deger icin kullaniciya bir kerelik sorar
// ve bir dahaki sefere tekrar sormamak icin kaydeder. Boylece dosya ID'leri
// kodun icinde (ve repoda) hic yer almaz (CLAUDE.md bolum 1 ve 12).
function ozellikGetirVeSor_(anahtar, soruMetni) {
  var props = PropertiesService.getScriptProperties();
  var deger = props.getProperty(anahtar);
  if (deger) return deger;
  var ui = SpreadsheetApp.getUi();
  var cevap = ui.prompt('Bir kerelik kurulum', soruMetni, ui.ButtonSet.OK_CANCEL);
  if (cevap.getSelectedButton() !== ui.Button.OK || !cevap.getResponseText()) {
    throw new Error('Gerekli bilgi girilmedi, islem durduruldu.');
  }
  deger = cevap.getResponseText().trim();
  props.setProperty(anahtar, deger);
  return deger;
}

function yolTarifiUret_(enlem, boylam) {
  if (enlem === '' || boylam === '' || enlem == null || boylam == null) return '';
  return 'https://www.google.com/maps/dir/?api=1&destination=' + enlem + ',' + boylam;
}

function rastgeleToken_(uzunluk) {
  uzunluk = uzunluk || 32;
  var chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  var sonuc = '';
  var rastgeleBayt = new Array(uzunluk);
  for (var i = 0; i < uzunluk; i++) {
    sonuc += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return sonuc + Utilities.getUuid().replace(/-/g, '').substring(0, 8);
}

function basligaGoreIndeks_(baslikSatiri, ad) {
  return baslikSatiri.indexOf(ad);
}

function yuvarla1_(sayi) {
  return Math.round(sayi * 10) / 10;
}
