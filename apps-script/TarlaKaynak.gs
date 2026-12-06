// Tarlalar sekmesindeki "kaynak" kolonu: bos ya da "xfarm" = Mahsul Plani
// iceri aktarmasindan gelen tarla; "uygulama" = yonetici ekraninda cizilen
// tarla (tarla_ekle). Ice aktarma "uygulama" satirlarini silmez.

var TARLA_KAYNAK_UYGULAMA = 'uygulama';

// "Alasdere", " alasdere " ve "ALASDERE" ayni adtir (Turkce kurallariyla).
function tarlaAdiAnahtari_(ad) {
  return String(ad == null ? '' : ad).trim().replace(/İ/g, 'i').replace(/I/g, 'ı').toLocaleLowerCase('tr');
}

// mevcutVeri: Tarlalar sekmesinin veri satirlari (baslik haric).
function icAktarKorunacakSatirlar_(mevcutVeri, baslik) {
  var kaynakIdx = baslik.indexOf('kaynak');
  if (kaynakIdx === -1) return [];
  return mevcutVeri.filter(function (r) {
    return String(r[kaynakIdx] || '').trim() === TARLA_KAYNAK_UYGULAMA;
  });
}

// Canli sheet'te "kaynak" baslik hucresi yoksa ekler (mevcut verilere dokunmaz).
function tarlalarKaynakBasliginiGarantile_(sheet) {
  var baslik = BASLIKLAR.Tarlalar;
  var kaynakSutunu = baslik.indexOf('kaynak') + 1;
  var hucre = sheet.getRange(1, kaynakSutunu);
  if (String(hucre.getValue() || '').trim() === '') {
    hucre.setValue('kaynak').setFontWeight('bold').setBackground('#e8eaed');
  }
}
