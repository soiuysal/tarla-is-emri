// Open-Meteo/Windy icin saf veri donusturme mantigi (DOM/ag yok, CLAUDE.md bolum 1).

var HavaYardimci = (function () {
  var IKON_METIN = [
    { kodlar: [0], ikon: '☀️', metin: 'Açık' },
    { kodlar: [1], ikon: '🌤️', metin: 'Az bulutlu' },
    { kodlar: [2], ikon: '⛅', metin: 'Parçalı bulutlu' },
    { kodlar: [3], ikon: '☁️', metin: 'Kapalı' },
    { kodlar: [45, 48], ikon: '🌫️', metin: 'Sisli' },
    { kodlar: [51, 53, 55, 56, 57], ikon: '🌦️', metin: 'Çiseleme' },
    { kodlar: [61, 63, 65, 66, 67, 80, 81, 82], ikon: '🌧️', metin: 'Yağmurlu' },
    { kodlar: [71, 73, 75, 77, 85, 86], ikon: '❄️', metin: 'Kar' },
    { kodlar: [95, 96, 99], ikon: '⛈️', metin: 'Gök gürültülü sağanak' }
  ];
  var VARSAYILAN = { ikon: '☁️', metin: 'Bilinmiyor' };
  var YON_HARFLERI = ['K', 'KD', 'D', 'GD', 'G', 'GB', 'B', 'KB'];

  function bul(weathercode) {
    for (var i = 0; i < IKON_METIN.length; i++) {
      if (IKON_METIN[i].kodlar.indexOf(weathercode) > -1) return IKON_METIN[i];
    }
    return VARSAYILAN;
  }

  function ikon(weathercode) { return bul(weathercode).ikon; }
  function metin(weathercode) { return bul(weathercode).metin; }

  function yonHarfi(derece) {
    if (typeof derece !== 'number' || isNaN(derece)) return '';
    var d = ((derece % 360) + 360) % 360;
    return YON_HARFLERI[Math.round(d / 45) % 8];
  }

  function openMeteoUrl(enlem, boylam) {
    var u = new URL('https://api.open-meteo.com/v1/forecast');
    u.searchParams.set('latitude', String(enlem));
    u.searchParams.set('longitude', String(boylam));
    u.searchParams.set('timezone', 'Europe/Istanbul');
    u.searchParams.set('forecast_days', '7');
    u.searchParams.set('current_weather', 'true');
    u.searchParams.set('hourly', 'temperature_2m,precipitation,windspeed_10m,winddirection_10m,windgusts_10m,weathercode');
    u.searchParams.set('daily', 'temperature_2m_max,temperature_2m_min,precipitation_sum,weathercode');
    return u.toString();
  }

  function windyGommeUrl(enlem, boylam) {
    var u = new URL('https://embed.windy.com/embed2.html');
    u.searchParams.set('lat', String(enlem));
    u.searchParams.set('lon', String(boylam));
    u.searchParams.set('detailLat', String(enlem));
    u.searchParams.set('detailLon', String(boylam));
    u.searchParams.set('zoom', '10');
    u.searchParams.set('level', 'surface');
    u.searchParams.set('overlay', 'clouds');
    u.searchParams.set('product', 'ecmwf');
    u.searchParams.set('menu', '');
    u.searchParams.set('message', 'true');
    u.searchParams.set('marker', 'true');
    u.searchParams.set('lang', 'tr');
    u.searchParams.set('calendar', 'now');
    u.searchParams.set('pressure', '');
    u.searchParams.set('type', 'map');
    u.searchParams.set('location', 'coordinates');
    u.searchParams.set('detail', '');
    u.searchParams.set('metricWind', 'km/h');
    u.searchParams.set('metricTemp', '°C');
    u.searchParams.set('radarRange', '-1');
    return u.toString();
  }

  function guncelOzet(apiYaniti) {
    var cw = apiYaniti && apiYaniti.current_weather;
    if (!cw || typeof cw.temperature !== 'number') return null;
    return {
      sicaklik: Math.round(cw.temperature),
      ikon: ikon(cw.weathercode),
      metin: metin(cw.weathercode),
      ruzgarHizi: cw.windspeed,
      ruzgarYonu: yonHarfi(cw.winddirection)
    };
  }

  function gunlukListesi(apiYaniti) {
    var d = apiYaniti && apiYaniti.daily;
    if (!d || !d.time) return [];
    return d.time.map(function (tarih, i) {
      return {
        tarih: tarih,
        maksSicaklik: d.temperature_2m_max[i],
        minSicaklik: d.temperature_2m_min[i],
        yagisMm: d.precipitation_sum[i],
        ikon: ikon(d.weathercode[i])
      };
    });
  }

  // Sicaklik -> renk: [derece, r, g, b]. Mutlak olcek: ayni derece her gun ayni renk.
  var SICAKLIK_DURAKLARI = [
    [-5, 33, 102, 209], [0, 74, 160, 232], [8, 56, 178, 172], [15, 132, 190, 75],
    [20, 240, 190, 40], [25, 244, 114, 48], [30, 214, 48, 49], [35, 139, 0, 0]
  ];

  function sicaklikRengi(derece, saydamlik) {
    var a = saydamlik === undefined ? 1 : saydamlik;
    if (typeof derece !== 'number' || isNaN(derece)) return 'rgba(194, 194, 194, ' + a + ')';
    var d = SICAKLIK_DURAKLARI;
    var t = Math.min(d[d.length - 1][0], Math.max(d[0][0], derece));
    var i = 1;
    while (d[i][0] < t) i++;
    var oran = (t - d[i - 1][0]) / (d[i][0] - d[i - 1][0]);
    var rgb = [1, 2, 3].map(function (k) { return Math.round(d[i - 1][k] + (d[i][k] - d[i - 1][k]) * oran); });
    return 'rgba(' + rgb.join(', ') + ', ' + a + ')';
  }

  function mmStr(mm) {
    return Number(mm).toLocaleString('tr-TR', { maximumFractionDigits: 1 });
  }

  // Secili gunun toplam yagisi; yagis yoksa bos dize (satir gizlenir).
  function yagisToplamMetni(apiYaniti, tarih) {
    var gun = gunlukListesi(apiYaniti).filter(function (g) { return g.tarih === tarih; })[0];
    if (!gun || !(gun.yagisMm > 0)) return '';
    return 'Günün beklenen toplam yağışı: ' + mmStr(gun.yagisMm) + ' mm';
  }

  function ilkGelecekSaatIndeksi(zamanDizisi, suankiSaatStr) {
    if (!zamanDizisi || !zamanDizisi.length) return 0;
    var idx = zamanDizisi.findIndex(function (t) { return t >= suankiSaatStr; });
    return idx > -1 ? idx : 0;
  }

  function saatlikListesi(apiYaniti, baslangicIndeksi, saatSayisi) {
    var h = apiYaniti && apiYaniti.hourly;
    if (!h || !h.time) return [];
    return h.time.slice(baslangicIndeksi, baslangicIndeksi + saatSayisi).map(function (saat, k) {
      var i = baslangicIndeksi + k;
      return {
        saat: saat,
        sicaklik: h.temperature_2m[i],
        ruzgarHizi: h.windspeed_10m[i],
        ruzgarHamlesi: h.windgusts_10m[i],
        ruzgarYonu: yonHarfi(h.winddirection_10m[i]),
        yagisMm: h.precipitation[i]
      };
    });
  }

  var GUN_AY_BICIMI = new Intl.DateTimeFormat('tr-TR', { timeZone: 'UTC', day: 'numeric', month: 'short' });
  var GUN_KISA_BICIMI = new Intl.DateTimeFormat('tr-TR', { timeZone: 'UTC', weekday: 'short' });
  var ISTANBUL_TARIH_BICIMI = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul', year: 'numeric', month: '2-digit', day: '2-digit' });
  var ISTANBUL_SAAT_BICIMI = new Intl.DateTimeFormat('tr-TR', { timeZone: 'Europe/Istanbul', hour: '2-digit', minute: '2-digit', hour12: false });

  function gunAdiKisa(tarihStr) {
    return GUN_KISA_BICIMI.format(new Date(tarihStr + 'T00:00:00Z'));
  }

  function gunAy(tarihStr) {
    return GUN_AY_BICIMI.format(new Date(tarihStr + 'T00:00:00Z'));
  }

  function bugununTarihiIstanbul(simdi) {
    return ISTANBUL_TARIH_BICIMI.format(simdi);
  }

  function saatDakika(ms) {
    return ISTANBUL_SAAT_BICIMI.format(new Date(ms));
  }

  return {
    KONUM: { enlem: 40.66528, boylam: 26.88028 }, // Evrese: hava-widget.js ve hava.js'in paylastigi tek veri noktasi
    BAYATLIK_ESIGI_MS: 60 * 60 * 1000,
    openMeteoUrl: openMeteoUrl,
    windyGommeUrl: windyGommeUrl,
    ikon: ikon,
    metin: metin,
    yonHarfi: yonHarfi,
    guncelOzet: guncelOzet,
    gunlukListesi: gunlukListesi,
    sicaklikRengi: sicaklikRengi,
    mmStr: mmStr,
    yagisToplamMetni: yagisToplamMetni,
    ilkGelecekSaatIndeksi: ilkGelecekSaatIndeksi,
    saatlikListesi: saatlikListesi,
    gunAdiKisa: gunAdiKisa,
    gunAy: gunAy,
    bugununTarihiIstanbul: bugununTarihiIstanbul,
    saatDakika: saatDakika
  };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = HavaYardimci;
