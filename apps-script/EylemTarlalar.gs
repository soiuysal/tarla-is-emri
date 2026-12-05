// "tarlalar" eylemi: beyaz listedeki alanlarla aktif tarlalari ve icerik
// hash'ini (surum) dondurur (CLAUDE.md bolum 7.2, 7.3).

function eylemTarlalar_(kimlik) {
  var sheet = sablonSheetGetir_(SEKME.TARLALAR);
  var baslik = BASLIKLAR.Tarlalar;
  var sonSatir = sheet.getLastRow();
  var veriler = sonSatir > 1 ? sheet.getRange(2, 1, sonSatir - 1, baslik.length).getValues() : [];
  var aktifIdx = baslik.indexOf('aktif');

  var tarlalar = [];
  veriler.forEach(function (row) {
    if (row[aktifIdx] !== 'Evet') return;
    tarlalar.push(tarlaBeyazListele_(row, baslik));
  });

  var icerikStr = JSON.stringify(tarlalar);
  var ozet = Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, icerikStr);
  var surum = Utilities.base64EncodeWebSafe(ozet).substring(0, 16);

  return { ok: true, surum: surum, tarlalar: tarlalar };
}

function tarlaBeyazListele_(row, baslik) {
  function v(ad) { return row[baslik.indexOf(ad)]; }
  var geometriStr = v('geometri');
  var geometri = null;
  if (geometriStr) {
    try { geometri = JSON.parse(geometriStr); } catch (err) { geometri = null; }
  }
  return {
    tarla_id: v('tarla_id'),
    ad: v('ad'),
    koy: v('koy'),
    mahsul: v('mahsul'),
    alan_da: v('alan_da'),
    merkez: { enlem: v('merkez_enlem'), boylam: v('merkez_boylam') },
    yol_tarifi_url: v('yol_tarifi_url'),
    geometri: geometri
  };
}
