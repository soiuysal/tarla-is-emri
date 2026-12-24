// Menu > "Bugunun ozeti": sadece bilgi kutusu (CLAUDE.md bolum 6.9).

function bugununOzeti() {
  if (sheetMenusuKapali_()) return;
  var tz = Session.getScriptTimeZone();
  var bugun = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd');

  var sheet = sablonSheetGetir_(SEKME.IS_EMIRLERI);
  var baslik = BASLIKLAR.Is_Emirleri;
  var sonSatir = sheet.getLastRow();
  var sayac = { 'Yapılacak': 0, 'Başlandı': 0, 'Yarım kaldı': 0, 'Tamamlandı': 0, 'İptal': 0 };
  var toplamDekar = 0;

  if (sonSatir > 1) {
    var veriler = sheet.getRange(2, 1, sonSatir - 1, baslik.length).getValues();
    var tarihIdx = baslik.indexOf('planlanan_tarih'), durumIdx = baslik.indexOf('durum'), alanIdx = baslik.indexOf('alan_da');
    veriler.forEach(function (r) {
      var tarih = r[tarihIdx];
      var tarihStr = tarih instanceof Date ? Utilities.formatDate(tarih, tz, 'yyyy-MM-dd') : String(tarih);
      var sonGun = sonGun_(tarihStr, tarihStrYap_(r[baslik.indexOf('bitis_tarihi')], tz));
      if (!tarihStr || bugun < tarihStr || bugun > sonGun) return;
      var durum = r[durumIdx] || 'Yapılacak';
      sayac[durum] = (sayac[durum] || 0) + 1;
      if (durum !== 'Tamamlandı' && durum !== 'İptal') toplamDekar += Number(r[alanIdx]) || 0;
    });
  }

  var mesaj = 'Bugun (' + bugun + '):\n' +
    'Yapilacak: ' + sayac['Yapılacak'] + '\n' +
    'Baslandi: ' + sayac['Başlandı'] + '\n' +
    'Yarim kaldi: ' + sayac['Yarım kaldı'] + '\n' +
    'Tamamlandi: ' + sayac['Tamamlandı'] + '\n' +
    'Iptal: ' + sayac['İptal'] + '\n' +
    'Kalan toplam alan: ' + toplamDekar.toFixed(1) + ' da';

  SpreadsheetApp.getUi().alert(mesaj);
}
