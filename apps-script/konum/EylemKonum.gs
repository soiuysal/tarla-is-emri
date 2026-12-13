// konum eylemi (docs/features/07-location.md): her soforun yalniz son konumu
// tutulur, gecmis tutulmaz.

function konumIsle_(params, kimlik) {
  var sheet = sablonSheetGetir_(SEKME.KONUMLAR);
  var baslik = BASLIKLAR.Konumlar;
  var sonSatir = sheet.getLastRow();
  var veriler = sonSatir > 1 ? sheet.getRange(2, 1, sonSatir - 1, baslik.length).getValues() : [];
  var soforIdx = baslik.indexOf('sofor');
  var satirNo = -1;
  for (var i = 0; i < veriler.length; i++) {
    if (veriler[i][soforIdx] === kimlik.ad) { satirNo = i + 2; break; }
  }

  if (params.sil) {
    if (satirNo > -1) sheet.deleteRow(satirNo);
    return { ok: true };
  }

  var satir = [];
  satir[baslik.indexOf('sofor')] = kimlik.ad;
  satir[baslik.indexOf('enlem')] = params.enlem;
  satir[baslik.indexOf('boylam')] = params.boylam;
  satir[baslik.indexOf('dogruluk_m')] = params.dogruluk_m || '';
  satir[baslik.indexOf('zaman')] = new Date();

  if (satirNo > -1) {
    sheet.getRange(satirNo, 1, 1, baslik.length).setValues([satir]);
  } else {
    sheet.appendRow(satir);
  }
  return { ok: true };
}
