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

// Iceri aktarilan "2027 Mahsul Plani"nin sezonu; yeni sezonun planina gecince artirilir.
var MAHSUL_PLANI_SEZONU = 2027;

// Dosyanin farkli urun verdigi mevcut tarlalar (onay penceresi icin).
function mahsulDegisenler_(baslik, mevcutVeri, yeniSatirlar) {
  var idIdx = baslik.indexOf('tarla_id'), mIdx = baslik.indexOf('mahsul'), adIdx = baslik.indexOf('ad');
  var eski = {};
  mevcutVeri.forEach(function (r) { eski[r[idIdx]] = String(r[mIdx] || ''); });
  return yeniSatirlar.filter(function (r) {
    return r[mIdx] && eski[r[idIdx]] !== undefined && eski[r[idIdx]] !== r[mIdx];
  }).map(function (r) { return { ad: r[adIdx], eski: eski[r[idIdx]], yeni: r[mIdx] }; });
}

// Veritabanina gidecek satirlar. Uygulamada cizilen tarlalar dosyada yoktur.
function mahsulAktarimSatirlari_(baslik, satirlar, uygulamaDahil) {
  var al = function (r, k) { return r[baslik.indexOf(k)]; };
  return satirlar.filter(function (r) {
    return al(r, 'mahsul') && (uygulamaDahil || String(al(r, 'kaynak') || '').trim() !== TARLA_KAYNAK_UYGULAMA);
  }).map(function (r) {
    return { tarla_id: al(r, 'tarla_id'), ad: al(r, 'ad'), alan_da: Number(al(r, 'alan_da')) || 0, mahsul: al(r, 'mahsul') };
  });
}
