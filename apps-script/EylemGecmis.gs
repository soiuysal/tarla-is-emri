// "gecmis" eylemi (API, yonetici-only): bir is emrinin Kayitlar
// sekmesindeki tum durum degisikligi gecmisini dondurur (CLAUDE.md
// bolum 7.2, 7.3, 9). Fiyat/kira/sahip bilgisi bu sekmede hic yok.

function eylemGecmis_(params, kimlik) {
  var tz = Session.getScriptTimeZone();
  var isId = params.is_id;
  if (!isId) return { ok: false, hata: 'parametre_eksik' };

  var sheet = sablonSheetGetir_(SEKME.KAYITLAR);
  var baslik = BASLIKLAR.Kayitlar;
  var sonSatir = sheet.getLastRow();
  var veriler = sonSatir > 1 ? sheet.getRange(2, 1, sonSatir - 1, baslik.length).getValues() : [];

  var kayitlar = [];
  veriler.forEach(function (row) {
    if (row[baslik.indexOf('is_id')] !== isId) return;
    kayitlar.push({
      zaman: zamanStr_(row[baslik.indexOf('zaman')], tz),
      sofor: row[baslik.indexOf('sofor')],
      eylem: row[baslik.indexOf('eylem')],
      onceki_durum: row[baslik.indexOf('onceki_durum')],
      yeni_durum: row[baslik.indexOf('yeni_durum')],
      deger: row[baslik.indexOf('deger')]
    });
  });
  kayitlar.sort(function (a, b) { return a.zaman < b.zaman ? -1 : (a.zaman > b.zaman ? 1 : 0); });

  return { ok: true, is_id: isId, kayitlar: kayitlar };
}
