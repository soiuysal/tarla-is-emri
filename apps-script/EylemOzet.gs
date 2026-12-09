// "ozet" eylemi (API, yonetici-only). Menudeki bugununOzeti() (Ozet.gs)
// ile ayni mantik, API icin JSON dondurur (CLAUDE.md bolum 7.2, 9).

function eylemOzet_(params, kimlik) {
  var tz = Session.getScriptTimeZone();
  var bugun = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd');

  var sheet = sablonSheetGetir_(SEKME.IS_EMIRLERI);
  var baslik = BASLIKLAR.Is_Emirleri;
  var sonSatir = sheet.getLastRow();
  var veriler = sonSatir > 1 ? sheet.getRange(2, 1, sonSatir - 1, baslik.length).getValues() : [];

  var toplam = 0, yapilacak = 0, devam = 0, tamamlanan = 0, kalanDekar = 0;
  var soforBasinaTamamlanan = {};

  veriler.forEach(function (row) {
    var tarihStr = tarihStrYap_(row[baslik.indexOf('planlanan_tarih')], tz);
    var sonGun = sonGun_(tarihStr, tarihStrYap_(row[baslik.indexOf('bitis_tarihi')], tz));
    if (!tarihStr || bugun < tarihStr || bugun > sonGun) return;
    toplam++;
    var durum = row[baslik.indexOf('durum')] || 'Yapılacak';
    var alanDa = Number(row[baslik.indexOf('alan_da')]) || 0;

    if (durum === 'Yapılacak') { yapilacak++; kalanDekar += alanDa; }
    else if (durum === 'Başlandı' || durum === 'Yarım kaldı') { devam++; kalanDekar += alanDa; }
    else if (durum === 'Tamamlandı') {
      tamamlanan++;
      var tamamlayan = row[baslik.indexOf('tamamlayan')];
      if (tamamlayan) soforBasinaTamamlanan[tamamlayan] = (soforBasinaTamamlanan[tamamlayan] || 0) + 1;
    }
  });

  return {
    ok: true,
    tarih: bugun,
    toplam: toplam,
    yapilacak: yapilacak,
    devam_eden: devam,
    tamamlanan: tamamlanan,
    kalan_toplam_da: yuvarla1_(kalanDekar),
    sofor_basina_tamamlanan: soforBasinaTamamlanan
  };
}
