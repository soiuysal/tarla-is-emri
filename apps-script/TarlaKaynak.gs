// Tarlalar sekmesindeki "kaynak" kolonu: bos ya da "xfarm" = Mahsul Plani
// iceri aktarmasindan gelen tarla; "uygulama" = yonetici ekraninda cizilen
// tarla (tarla_ekle). Ice aktarma "uygulama" satirlarini silmez.
// "sinir" = kaynaktan gelen ama siniri uygulamada duzeltilen tarla; ice
// aktarma geometrisini ve merkezini korur. "kaynak_ad" kolonu, adi uygulamada
// degistirilen tarlanin kaynak dosyadaki adidir.

var TARLA_KAYNAK_UYGULAMA = 'uygulama';
var TARLA_KAYNAK_SINIR = 'sinir';

// Kaynak dosyadaki ada gore mevcut satirlar (uygulamada cizilenler haric).
function icAktarEslesmeHaritasi_(mevcutVeri, baslik) {
  var harita = {};
  mevcutVeri.forEach(function (r) {
    if (String(r[baslik.indexOf('kaynak')] || '').trim() === TARLA_KAYNAK_UYGULAMA) return;
    var ad = r[baslik.indexOf('kaynak_ad')] || r[baslik.indexOf('ad')];
    if (ad) harita[ad] = r;
  });
  return harita;
}

// Uygulamada yapilan ad ve sinir degisikliklerini kaynaktan gelen satira tasir.
function icAktarDuzeltmeleriKoru_(baslik, kaynakSatiri, mevcutSatir) {
  var satir = kaynakSatiri.slice();
  function tasi(k) { satir[baslik.indexOf(k)] = mevcutSatir[baslik.indexOf(k)] || ''; }
  tasi('ad');
  tasi('kaynak_ad');
  if (String(mevcutSatir[baslik.indexOf('kaynak')] || '').trim() === TARLA_KAYNAK_SINIR) {
    ['kaynak', 'geometri', 'merkez_enlem', 'merkez_boylam'].forEach(tasi);
  }
  return satir;
}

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
