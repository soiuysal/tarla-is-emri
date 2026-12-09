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
    u.searchParams.set('hourly', 'temperature_2m,precipitation,windspeed_10m,winddirection_10m,weathercode');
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
    u.searchParams.set('marker', '');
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
        ruzgarYonu: yonHarfi(h.winddirection_10m[i]),
        yagisMm: h.precipitation[i]
      };
    });
  }

  return {
    openMeteoUrl: openMeteoUrl,
    windyGommeUrl: windyGommeUrl,
    ikon: ikon,
    metin: metin,
    yonHarfi: yonHarfi,
    guncelOzet: guncelOzet,
    gunlukListesi: gunlukListesi,
    ilkGelecekSaatIndeksi: ilkGelecekSaatIndeksi,
    saatlikListesi: saatlikListesi
  };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = HavaYardimci;
