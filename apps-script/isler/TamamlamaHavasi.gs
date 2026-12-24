// Is "Tamamlandi" olunca o saatin havasini Is_Emirleri'ne yazar (04 bolum 4.9).
// Hava sunucuda alinir: sofor cevrimdisi tamamlasa bile kayit geldiginde
// dokundugu saatin (tamamlanma_zamani) saatlik verisi Open-Meteo'dan cekilir.
// Nokta tek bolge noktasidir (web/js/hava-yardimci.js KONUM ile ayni);
// Open-Meteo'ya tarla, is ya da kisi bilgisi gitmez.

var HAVA_KONUM_ = { enlem: 40.66528, boylam: 26.88028 }; // Evrese

var HAVA_KOLONLARI = ['hava_durumu', 'hava_sicaklik_c', 'hava_ruzgar_kmh', 'hava_ruzgar_yonu',
  'hava_hamle_kmh', 'hava_yagis_mm', 'hava_nem_yuzde'];

// WMO hava kodu -> Turkce metin (hava-yardimci.js IKON_METIN ile ayni gruplar).
var HAVA_KOD_METIN_ = [
  [[0], 'Açık'], [[1], 'Az bulutlu'], [[2], 'Parçalı bulutlu'], [[3], 'Kapalı'],
  [[45, 48], 'Sisli'], [[51, 53, 55, 56, 57], 'Çiseleme'],
  [[61, 63, 65, 66, 67, 80, 81, 82], 'Yağmurlu'], [[71, 73, 75, 77, 85, 86], 'Kar'],
  [[95, 96, 99], 'Gök gürültülü sağanak']
];
var HAVA_YONLER_ = ['K', 'KD', 'D', 'GD', 'G', 'GB', 'B', 'KB'];

function havaKodMetni_(kod) {
  for (var i = 0; i < HAVA_KOD_METIN_.length; i++) {
    if (HAVA_KOD_METIN_[i][0].indexOf(kod) > -1) return HAVA_KOD_METIN_[i][1];
  }
  return 'Bilinmiyor';
}

function havaYonHarfi_(derece) {
  if (typeof derece !== 'number' || isNaN(derece)) return '';
  return HAVA_YONLER_[Math.round((((derece % 360) + 360) % 360) / 45) % 8];
}

// Tamamlanma anina en yakin tam saat, Istanbul saatiyle "yyyy-MM-ddTHH:00".
function havaSaati_(zaman) {
  var yuvarlak = new Date(Math.round(zaman.getTime() / 3600000) * 3600000);
  return Utilities.formatDate(yuvarlak, 'Europe/Istanbul', "yyyy-MM-dd'T'HH:00");
}

// Normal adres yalniz son ~92 gunu verir; yoneticinin eski bir gune isaretledigi
// is icin ayni verinin arsiv adresi (historical-forecast) kullanilir.
var HAVA_ARSIV_GUN_ = 80;

function havaUrl_(gun, simdi) {
  var sinir = Utilities.formatDate(new Date(simdi.getTime() - HAVA_ARSIV_GUN_ * 86400000), 'Europe/Istanbul', 'yyyy-MM-dd');
  var sunucu = gun < sinir ? 'historical-forecast-api.open-meteo.com' : 'api.open-meteo.com';
  return 'https://' + sunucu + '/v1/forecast?latitude=' + HAVA_KONUM_.enlem +
    '&longitude=' + HAVA_KONUM_.boylam + '&timezone=Europe%2FIstanbul' +
    '&start_date=' + gun + '&end_date=' + gun +
    '&hourly=temperature_2m,relative_humidity_2m,precipitation,weather_code,wind_speed_10m,wind_direction_10m,wind_gusts_10m';
}

// Saatlik yanittan o saatin degerleri, HAVA_KOLONLARI sirasiyla. Veri yoksa null.
function havaSatiri_(yanit, saat) {
  var h = yanit && yanit.hourly;
  var i = h && h.time ? h.time.indexOf(saat) : -1;
  if (i < 0 || typeof h.temperature_2m[i] !== 'number') return null;
  var sayi = function (dizi, basamak) {
    var v = dizi && dizi[i];
    if (typeof v !== 'number') return '';
    var k = Math.pow(10, basamak);
    return Math.round(v * k) / k;
  };
  return [
    havaKodMetni_(h.weather_code[i]),
    sayi(h.temperature_2m, 1),
    sayi(h.wind_speed_10m, 0),
    havaYonHarfi_(h.wind_direction_10m[i]),
    sayi(h.wind_gusts_10m, 0),
    sayi(h.precipitation, 1),
    sayi(h.relative_humidity_2m, 0)
  ];
}

// O anin degerleri (HAVA_KOLONLARI sirasiyla); alinamazsa hata firlatir. onbellek: url -> yanit.
function havaAl_(zaman, onbellek) {
  var saat = havaSaati_(zaman);
  var url = havaUrl_(saat.slice(0, 10), new Date());
  if (!onbellek[url]) {
    var yanit = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
    if (yanit.getResponseCode() !== 200) throw new Error('open-meteo http ' + yanit.getResponseCode());
    onbellek[url] = JSON.parse(yanit.getContentText());
  }
  var degerler = havaSatiri_(onbellek[url], saat);
  if (!degerler) throw new Error('open-meteo saat yok ' + saat);
  return degerler;
}

// Kayit veritabanindayken 15 dakikalik tetikleyici: tamamlanan islerin havasini doldurur. Bekleyen is
// yoksa hava servisine gidilmez. Alinamayan is sonraki calismaya kalir; 24 saat sonra veritabani vazgecer.
function havaDoldur() {
  var ciftlikler = kayitYeri_() === 'vt' ? [CIFTLIK_KODU] : [];
  if (PropertiesService.getScriptProperties().getProperty('DENEME_YONETICI_TOKEN')) ciftlikler.push(DENEME_CIFTLIGI);
  var onbellek = {};
  ciftlikler.forEach(function (ciftlik) {
    var y = supabaseServisRpc_('hava_bekleyenler', { p_ciftlik_kod: ciftlik });
    (y && y.ok === true ? y.isler : []).forEach(function (i) {
      try {
        var d = havaAl_(new Date(i.tamamlanma_ms), onbellek);
        supabaseServisRpc_('hava_yaz', { p_ciftlik_kod: ciftlik, p_is_id: i.is_id, p_tamamlanma_ms: i.tamamlanma_ms, p_hava: {
          durum: d[0], sicaklik_c: d[1], ruzgar_kmh: d[2], ruzgar_yonu: d[3], hamle_kmh: d[4], yagis_mm: d[5], nem_yuzde: d[6] } });
      } catch (err) {
        Logger.log('Tamamlama havasi alinamadi: ' + err.message);
      }
    });
  });
}

// yaziEylemi_ kilidi birakildiktan sonra cagrilir: Open-Meteo yavassa diger
// soforler beklemesin. Hata tamamlamayi bozmaz, hava bos kalir. onbellek
// (istege bagli, url -> yanit): toplu isaretlemede ayni gun bir kez cekilir.
function tamamlamaHavasiKaydet_(isId, onbellek) {
  try {
    var bulunan = isEmriSatiriBul_(isId);
    if (!bulunan) return false;
    var b = bulunan.baslik, r = bulunan.veri;
    var zaman = r[b.indexOf('tamamlanma_zamani')];
    if (r[b.indexOf('durum')] !== 'Tamamlandı' || !(zaman instanceof Date)) return false;
    if (r[b.indexOf('hava_durumu')]) return false;

    var degerler = havaAl_(zaman, onbellek || {});

    var lock = LockService.getScriptLock();
    if (!lock.tryLock(10000)) return false;
    try {
      // Bu arada geri alindiysa ya da yeniden tamamlandiysa yazma.
      var simdi = isEmriSatiriBul_(isId);
      var z = simdi && simdi.veri[b.indexOf('tamamlanma_zamani')];
      if (!simdi || simdi.veri[b.indexOf('durum')] !== 'Tamamlandı' ||
        !(z instanceof Date) || z.getTime() !== zaman.getTime()) return false;
      havaBasliklariniGarantile_(simdi.sheet);
      simdi.sheet.getRange(simdi.satirNo, b.indexOf(HAVA_KOLONLARI[0]) + 1, 1, HAVA_KOLONLARI.length).setValues([degerler]);
      return true;
    } finally {
      lock.releaseLock();
    }
  } catch (err) {
    Logger.log('Tamamlama havasi alinamadi: ' + err.message);
    return false;
  }
}

function havaBasliklariniGarantile_(sheet) {
  HAVA_KOLONLARI.forEach(function (ad) { sutunBasliginiGarantile_(sheet, BASLIKLAR.Is_Emirleri, ad); });
}

// Geri alinan tamamlamanin havasi silinir; yeniden tamamlaninca yeniden alinir.
function tamamlamaHavasiTemizle_(sheet, satirNo) {
  var bos = HAVA_KOLONLARI.map(function () { return ''; });
  sheet.getRange(satirNo, BASLIKLAR.Is_Emirleri.indexOf(HAVA_KOLONLARI[0]) + 1, 1, bos.length).setValues([bos]);
}

// Yonetici yaniti icin (01 bolum 1.5). Hava yoksa null.
function tamamlamaHavasiNesnesi_(baslik, row) {
  var al = function (k) { return row[baslik.indexOf(k)]; };
  if (!al('hava_durumu')) return null;
  return {
    durum: al('hava_durumu'),
    sicaklik_c: al('hava_sicaklik_c'),
    ruzgar_kmh: al('hava_ruzgar_kmh'),
    ruzgar_yonu: al('hava_ruzgar_yonu'),
    hamle_kmh: al('hava_hamle_kmh'),
    yagis_mm: al('hava_yagis_mm'),
    nem_yuzde: al('hava_nem_yuzde')
  };
}
