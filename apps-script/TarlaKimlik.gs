// Tarlanin kimligi tarla_id'dir, ad yalnizca etikettir. Is emirleri kodu da
// tutar; boylece tarlanin adi degisince baglanti kopmaz.

function tarlaAdToIdHaritasi_(baslik, satirlar) {
  var harita = {};
  satirlar.forEach(function (r) { harita[r[baslik.indexOf('ad')]] = r[baslik.indexOf('tarla_id')]; });
  return harita;
}

// Is emri satirinin tarla kodu: kayitli kod, yoksa addan bulunan.
function isEmriTarlaId_(baslik, satir, adToId) {
  var kod = String(satir[baslik.indexOf('tarla_id')] || '').trim();
  return kod || adToId[satir[baslik.indexOf('tarla')]] || '';
}

// Tarlanin adi/alani degisince yapilacak is emri degisiklikleri.
// yeni: { ad, alanDa } (alanDa null ise alan degismez). Tamamlanan ve iptal
// edilen isler eski alaniyla kalir.
function isEmriDegisiklikleri_(baslik, satirlar, tarlaId, yeni) {
  var sonuc = [];
  satirlar.forEach(function (r, i) {
    if (r[baslik.indexOf('tarla_id')] !== tarlaId) return;
    var d = { sira: i };
    if (r[baslik.indexOf('tarla')] !== yeni.ad) d.ad = yeni.ad;
    var kapali = ['Tamamlandı', 'İptal'].indexOf(r[baslik.indexOf('durum')]) > -1;
    if (yeni.alanDa !== null && !kapali && Number(r[baslik.indexOf('alan_da')]) !== yeni.alanDa) d.alanDa = yeni.alanDa;
    if (d.ad !== undefined || d.alanDa !== undefined) sonuc.push(d);
  });
  return sonuc;
}

// Canli sheet'te sona eklenen sutunun basligini yazar. Yerinde baska bir
// baslik varsa dokunmaz ve durur.
function sutunBasliginiGarantile_(sheet, basliklar, ad) {
  var sutun = basliklar.indexOf(ad) + 1;
  if (sheet.getMaxColumns() < sutun) sheet.insertColumnsAfter(sheet.getMaxColumns(), sutun - sheet.getMaxColumns());
  var hucre = sheet.getRange(1, sutun);
  var mevcut = String(hucre.getValue() || '').trim();
  if (mevcut === ad) return;
  if (mevcut !== '') throw new Error(sheet.getName() + ' sekmesinde ' + sutun + '. sutun dolu (' + mevcut + '); "' + ad + '" eklenemedi.');
  hucre.setValue(ad).setFontWeight('bold').setBackground('#e8eaed');
}

function yeniSutunlariGarantile_() {
  sutunBasliginiGarantile_(sablonSheetGetir_(SEKME.TARLALAR), BASLIKLAR.Tarlalar, 'kaynak_ad');
  sutunBasliginiGarantile_(sablonSheetGetir_(SEKME.IS_EMIRLERI), BASLIKLAR.Is_Emirleri, 'tarla_id');
  sutunBasliginiGarantile_(sablonSheetGetir_(SEKME.IS_EMIRLERI), BASLIKLAR.Is_Emirleri, 'bitis_tarihi');
  sutunBasliginiGarantile_(sablonSheetGetir_(SEKME.IS_EMIRLERI), BASLIKLAR.Is_Emirleri, 'su_lt_da');
  havaBasliklariniGarantile_(sablonSheetGetir_(SEKME.IS_EMIRLERI));
  sutunBasliginiGarantile_(sablonSheetGetir_(SEKME.IS_EMIRLERI), BASLIKLAR.Is_Emirleri, 'planli_makineler');
}

function sayfaSatirlari_(sheet, genislik) {
  var son = sheet.getLastRow();
  return son > 1 ? sheet.getRange(2, 1, son - 1, genislik).getValues() : [];
}

// Kodu bos is emirlerine kod yazar. Ad degismeden ONCE cagrilir; ad zaten
// degistiyse eski ad ekAdToId ile verilir.
function isEmriKodlariniDoldur_(ekAdToId) {
  yeniSutunlariGarantile_();
  var tarlalar = sablonSheetGetir_(SEKME.TARLALAR);
  var adToId = tarlaAdToIdHaritasi_(BASLIKLAR.Tarlalar, sayfaSatirlari_(tarlalar, BASLIKLAR.Tarlalar.length));
  Object.keys(ekAdToId || {}).forEach(function (ad) { adToId[ad] = ekAdToId[ad]; });

  var sheet = sablonSheetGetir_(SEKME.IS_EMIRLERI);
  var baslik = BASLIKLAR.Is_Emirleri;
  var satirlar = sayfaSatirlari_(sheet, baslik.length);
  if (!satirlar.length) return;
  var kodlar = satirlar.map(function (r) { return [isEmriTarlaId_(baslik, r, adToId)]; });
  sheet.getRange(2, baslik.indexOf('tarla_id') + 1, kodlar.length, 1).setValues(kodlar);
}

// Degisiklikleri is emirlerine yazar; alani yenilenen is sayisini doner.
function isEmirleriniGuncelle_(tarlaId, yeni) {
  var sheet = sablonSheetGetir_(SEKME.IS_EMIRLERI);
  var baslik = BASLIKLAR.Is_Emirleri;
  var degisiklikler = isEmriDegisiklikleri_(baslik, sayfaSatirlari_(sheet, baslik.length), tarlaId, yeni);
  var alanSayisi = 0;
  degisiklikler.forEach(function (d) {
    var satirNo = d.sira + 2;
    if (d.ad !== undefined) sheet.getRange(satirNo, baslik.indexOf('tarla') + 1).setValue(d.ad);
    if (d.alanDa !== undefined) {
      sheet.getRange(satirNo, baslik.indexOf('alan_da') + 1).setValue(d.alanDa);
      toplamOzetGuncelle_(sheet, satirNo);
      alanSayisi++;
    }
  });
  return alanSayisi;
}

// Menu: eski is emirlerine tarla kodunu bir kez yazar.
function isEmriKodlariniYazMenu() {
  isEmriKodlariniDoldur_();
  SpreadsheetApp.getUi().alert('Is emirlerine tarla kodlari yazildi.');
}

// Iso adi Tarlalar sekmesinde elle degistirirse is emirleri de yeni adi alir
// ve ice aktarma tarlayi eski (kaynak) adindan tanimaya devam eder.
function tarlaAdiElleDegisti_(e) {
  var sheet = e.range.getSheet();
  var baslik = BASLIKLAR.Tarlalar;
  var satirNo = e.range.getRow();
  if (satirNo === 1 || e.range.getNumRows() !== 1 || e.range.getNumColumns() !== 1) return;
  if (e.range.getColumn() !== baslik.indexOf('ad') + 1) return;
  var eskiAd = e.oldValue;
  var yeniAd = String(e.range.getValue() || '').trim();
  if (!eskiAd || !yeniAd || eskiAd === yeniAd) return;

  yeniSutunlariGarantile_();
  var satir = sheet.getRange(satirNo, 1, 1, baslik.length).getValues()[0];
  var tarlaId = satir[baslik.indexOf('tarla_id')];
  if (!tarlaId) return;
  if (String(satir[baslik.indexOf('kaynak')] || '').trim() !== TARLA_KAYNAK_UYGULAMA && !satir[baslik.indexOf('kaynak_ad')]) {
    sheet.getRange(satirNo, baslik.indexOf('kaynak_ad') + 1).setValue(eskiAd);
  }
  var ek = {};
  ek[eskiAd] = tarlaId;
  isEmriKodlariniDoldur_(ek);
  isEmirleriniGuncelle_(tarlaId, { ad: yeniAd, alanDa: null });
}
