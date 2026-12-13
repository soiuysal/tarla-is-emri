// Ortak yardimci fonksiyonlar.

function sablonSheetGetir_(ad) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(ad);
  if (!sheet) {
    sheet = ss.insertSheet(ad);
  }
  return sheet;
}

// Canli sekme BASLIKLAR'dan darsa (yeni sutun eklendi, yayin sonrasi menu
// adimi atlandi) tam genislikte okuma "aralik disinda" hatasi verir ve
// "durum" herkes icin bozulur. Her API isteginde cagrilir; kontrol 6 saat
// onbellekte tutulur (anahtar sutun sayilarini icerir, yeni sutun gelince
// yeniden bakilir). Eksik sutunlar kilit altinda sona eklenir; basliklari
// yazma eylemleri sutunBasliginiGarantile_ ile yazar.
function sekmeGenislikleriniGarantile_() {
  var anahtar = 'genislik_' + Object.keys(BASLIKLAR).map(function (ad) { return BASLIKLAR[ad].length; }).join('_');
  var cache = CacheService.getScriptCache();
  if (cache.get(anahtar)) return;
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var eksikVar = function (ad) {
    var sheet = ss.getSheetByName(ad);
    return !!sheet && sheet.getMaxColumns() < BASLIKLAR[ad].length;
  };
  var darlar = Object.keys(BASLIKLAR).filter(eksikVar);
  if (darlar.length) {
    var lock = LockService.getScriptLock();
    if (!lock.tryLock(10000)) return;
    try {
      darlar.filter(eksikVar).forEach(function (ad) {
        var sheet = ss.getSheetByName(ad);
        sheet.insertColumnsAfter(sheet.getMaxColumns(), BASLIKLAR[ad].length - sheet.getMaxColumns());
      });
    } finally {
      lock.releaseLock();
    }
  }
  cache.put(anahtar, '1', 21600);
}

function basliklariYazCiz_(sheet, baslik) {
  var genislik = Math.max(baslik.length, sheet.getMaxColumns());
  var mevcutIlkSatir = sheet.getRange(1, 1, 1, genislik).getValues()[0];
  var bos = mevcutIlkSatir.every(function (h) { return h === ''; });
  if (bos) {
    sheet.getRange(1, 1, 1, baslik.length).setValues([baslik]);
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, baslik.length).setFontWeight('bold').setBackground('#e8eaed');
    return;
  }

  // Sayfa bos degil ama baslik dizisine sonradan eklenen bir kolon (orn. 'kod')
  // henuz yoksa, var olan veriye dokunmadan son dolu sutundan hemen sonra ekle.
  var sonDoluSutun = 0;
  mevcutIlkSatir.forEach(function (h, i) { if (h !== '') sonDoluSutun = i + 1; });
  var eksikler = baslik.filter(function (b) { return mevcutIlkSatir.indexOf(b) === -1; });
  if (eksikler.length) {
    var aralik = sheet.getRange(1, sonDoluSutun + 1, 1, eksikler.length);
    aralik.setValues([eksikler]);
    aralik.setFontWeight('bold').setBackground('#e8eaed');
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

function rastgeleKod_() {
  var n = Math.floor(Math.random() * 10000);
  return ('0000' + n).slice(-4);
}

function sayfaSatirlari_(sheet, genislik) {
  var son = sheet.getLastRow();
  return son > 1 ? sheet.getRange(2, 1, son - 1, genislik).getValues() : [];
}
