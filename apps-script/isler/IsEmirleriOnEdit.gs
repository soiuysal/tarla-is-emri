// Is_Emirleri sekmesinde: is_id otomatik atama, alan_da otomatik doldurma,
// girdi secilince doz otomatik gelmesi (CLAUDE.md bolum 6.4).

function onEdit(e) {
  if (!kayitSheetteMi_()) return;
  var sheet = e.range.getSheet();
  if (sheet.getName() === SEKME.TARLALAR) { tarlaAdiElleDegisti_(e); return; }
  if (sheet.getName() !== SEKME.IS_EMIRLERI) return;
  // Aralik yapistirmada birden cok satir ve sutun kapsar.
  var ilkSatir = Math.max(e.range.getRow(), 2); // 1: baslik satiri
  var sonSatir = Math.min(e.range.getRow() + e.range.getNumRows() - 1, sheet.getLastRow());
  if (sonSatir < ilkSatir) return;

  var baslik = BASLIKLAR.Is_Emirleri;
  var tarlaCol = baslik.indexOf('tarla') + 1;
  var isIdCol = baslik.indexOf('is_id') + 1;
  var alanCol = baslik.indexOf('alan_da') + 1;
  var ilkKolon = e.range.getColumn();
  function degisti(kolon) { return kolon >= ilkKolon && kolon < ilkKolon + e.range.getNumColumns(); }

  var yeniSatirlar = [];
  for (var no = ilkSatir; no <= sonSatir; no++) {
    if (sheet.getRange(no, tarlaCol).getValue() && !sheet.getRange(no, isIdCol).getValue()) yeniSatirlar.push(no);
  }
  if (yeniSatirlar.length) isIdAta_(sheet, yeniSatirlar, isIdCol);
  yeniSatirlar.forEach(function (no) { alanDaDoldur_(sheet, no, tarlaCol, alanCol); });

  var girdiKolonlari = [baslik.indexOf('girdi_1') + 1, baslik.indexOf('girdi_2') + 1, baslik.indexOf('girdi_3') + 1];
  var dozKolonlari = [baslik.indexOf('doz_1') + 1, baslik.indexOf('doz_2') + 1, baslik.indexOf('doz_3') + 1];
  var toplamDegisir = girdiKolonlari.concat(dozKolonlari, [alanCol, tarlaCol]).some(degisti);

  for (var satirNo = ilkSatir; satirNo <= sonSatir; satirNo++) {
    girdiKolonlari.forEach(function (gCol, idx) {
      if (degisti(gCol)) dozDoldur_(sheet, satirNo, tarlaCol, gCol, dozKolonlari[idx]);
    });
    if (toplamDegisir) toplamOzetGuncelle_(sheet, satirNo);
  }

  // Tarla secimi degistiyse kod yeniden yazilir.
  if (degisti(tarlaCol)) tarlaKodlariniYaz_(sheet, ilkSatir, sonSatir - ilkSatir + 1);
}

function tarlaKodlariniYaz_(sheet, ilkSatir, adet) {
  var baslik = BASLIKLAR.Is_Emirleri;
  sutunBasliginiGarantile_(sheet, baslik, 'tarla_id');
  var tarlalar = sablonSheetGetir_(SEKME.TARLALAR);
  var satirlar = sayfaSatirlari_(tarlalar, BASLIKLAR.Tarlalar.length);
  var adToId = tarlaAdToIdHaritasi_(BASLIKLAR.Tarlalar, satirlar);
  var kodSutunu = baslik.indexOf('tarla_id') + 1;
  for (var no = ilkSatir; no < ilkSatir + adet; no++) {
    var ad = sheet.getRange(no, baslik.indexOf('tarla') + 1).getValue();
    var kod = (ad && adToId[ad]) || '';
    var hucre = sheet.getRange(no, kodSutunu);
    var eski = hucre.getValue();
    if (eski === kod) continue;
    hucre.setValue(kod);
    // Var olan bir is baska tarlaya alindiysa alan ve toplamlar da yenilenir.
    if (eski && kod) {
      alanDaDoldur_(sheet, no, baslik.indexOf('tarla') + 1, baslik.indexOf('alan_da') + 1);
      toplamOzetGuncelle_(sheet, no);
    }
  }
}

// API'nin is_olustur'u ile ayni betik kilidi: ikisi ayni numarayi vermesin.
// Kilit alinamazsa satir bos kalir, bir sonraki duzenlemede numara verilir.
function isIdAta_(sheet, satirNolar, isIdCol) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) {
    SpreadsheetApp.getActiveSpreadsheet().toast('Sistem meşgul. İş numarası için satırı tekrar düzenleyin.');
    return;
  }
  try {
    satirNolar.forEach(function (satirNo) {
      var hucre = sheet.getRange(satirNo, isIdCol);
      if (!hucre.getValue()) hucre.setValue(sonrakiIsId_(sheet, isIdCol));
    });
    SpreadsheetApp.flush();
  } finally {
    lock.releaseLock();
  }
}

function sonrakiIsId_(sheet, isIdCol) {
  var sonSatir = sheet.getLastRow();
  var maxNo = 0;
  if (sonSatir > 1) {
    var degerler = sheet.getRange(2, isIdCol, sonSatir - 1, 1).getValues();
    degerler.forEach(function (r) {
      var e = String(r[0]).match(/^IE-(\d+)$/);
      if (e) maxNo = Math.max(maxNo, parseInt(e[1], 10));
    });
  }
  return 'IE-' + ('000' + (maxNo + 1)).slice(-4);
}

function alanDaDoldur_(sheet, satirNo, tarlaCol, alanCol) {
  var tarlaAdi = sheet.getRange(satirNo, tarlaCol).getValue();
  if (!tarlaAdi) return;
  var satir = tarlaSatiriniBul_(tarlaAdi);
  if (satir) sheet.getRange(satirNo, alanCol).setValue(satir.alanDa);
}

function tarlaSatiriniBul_(tarlaAdi) {
  var tarlalar = sablonSheetGetir_(SEKME.TARLALAR);
  var baslik = BASLIKLAR.Tarlalar;
  var sonSatir = tarlalar.getLastRow();
  if (sonSatir < 2) return null;
  var veriler = tarlalar.getRange(2, 1, sonSatir - 1, baslik.length).getValues();
  var adIdx = baslik.indexOf('ad'), alanIdx = baslik.indexOf('alan_da'), mahsulIdx = baslik.indexOf('mahsul');
  for (var i = 0; i < veriler.length; i++) {
    if (veriler[i][adIdx] === tarlaAdi) {
      return { alanDa: veriler[i][alanIdx], mahsul: veriler[i][mahsulIdx] };
    }
  }
  return null;
}

function dozDoldur_(sheet, satirNo, tarlaCol, girdiCol, dozCol) {
  var dozHucresi = sheet.getRange(satirNo, dozCol);
  if (dozHucresi.getValue() !== '') return; // Iso elle girmisse uzerine yazilmaz.
  var girdiAdi = sheet.getRange(satirNo, girdiCol).getValue();
  if (!girdiAdi) return;
  var tarlaAdi = sheet.getRange(satirNo, tarlaCol).getValue();
  var tarlaSatiri = tarlaSatiriniBul_(tarlaAdi);
  var mahsul = tarlaSatiri ? tarlaSatiri.mahsul : '';

  var dozKolonAdi = mahsulDozKolonu_(mahsul);
  if (!dozKolonAdi) return; // mahsul belirsiz/bos ise Iso dozu elle girer.

  var girdiler = sablonSheetGetir_(SEKME.GIRDILER);
  var gBaslik = BASLIKLAR.Girdiler;
  var sonSatir = girdiler.getLastRow();
  if (sonSatir < 2) return;
  var veriler = girdiler.getRange(2, 1, sonSatir - 1, gBaslik.length).getValues();
  var adiIdx = gBaslik.indexOf('girdi_adi'), dozIdx = gBaslik.indexOf(dozKolonAdi);
  for (var i = 0; i < veriler.length; i++) {
    if (veriler[i][adiIdx] === girdiAdi) {
      var deger = veriler[i][dozIdx];
      if (deger !== '' && deger != null) dozHucresi.setValue(deger);
      return;
    }
  }
}

function mahsulDozKolonu_(mahsul) {
  return mahsul === 'Buğday' ? 'doz_bugday'
    : mahsul === 'Ayçiçeği' ? 'doz_aycicegi'
    : mahsul === 'Kanola' ? 'doz_kanola'
    : null;
}

// "Ilac 2 L/da x 10 da = 20 L + ..." (birimler: girdi adi -> birim)
function toplamOzetMetni_(baslik, satirDegerleri, birimler) {
  var alanDa = Number(satirDegerleri[baslik.indexOf('alan_da')]) || 0;
  var parcalar = [];
  [['girdi_1', 'doz_1'], ['girdi_2', 'doz_2'], ['girdi_3', 'doz_3']].forEach(function (cift) {
    var girdiAdi = satirDegerleri[baslik.indexOf(cift[0])];
    var doz = Number(satirDegerleri[baslik.indexOf(cift[1])]);
    if (!girdiAdi || !doz) return;
    var toplam = yuvarla1_(doz * alanDa);
    var birim = birimler[girdiAdi] || '';
    parcalar.push(girdiAdi + ' ' + doz + ' ' + birim + '/da x ' + alanDa + ' da = ' + toplam + ' ' + birim);
  });
  return parcalar.join(' + ');
}

function toplamOzetGuncelle_(sheet, satirNo) {
  var baslik = BASLIKLAR.Is_Emirleri;
  var satirDegerleri = sheet.getRange(satirNo, 1, 1, baslik.length).getValues()[0];

  var girdiler = sablonSheetGetir_(SEKME.GIRDILER);
  var gBaslik = BASLIKLAR.Girdiler;
  var gSonSatir = girdiler.getLastRow();
  var gVeri = gSonSatir > 1 ? girdiler.getRange(2, 1, gSonSatir - 1, gBaslik.length).getValues() : [];
  var birimler = {};
  gVeri.forEach(function (r) { birimler[r[gBaslik.indexOf('girdi_adi')]] = r[gBaslik.indexOf('birim')]; });

  sheet.getRange(satirNo, baslik.indexOf('toplam_ozet') + 1).setValue(toplamOzetMetni_(baslik, satirDegerleri, birimler));
}

