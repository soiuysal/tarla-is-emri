// Open-Meteo/Windy icin saf veri donusturme mantigi (DOM/ag yok, CLAUDE.md bolum 1).

var HavaYardimci = (function () {
  var IKON_METIN = [
    { kodlar: [0], ikon: '☀️', metin: 'Açık' },
    { kodlar: [1], ikon: '🌤️', metin: 'Az bulutlu' },
    { kodlar: [2], ikon: '⛅', metin: 'Parçalı bulutlu' },
    { kodlar: [3], ikon: '☁️', metin: 'Kapalı' },
    { kodlar: [45, 48], ikon: '🌫️', metin: 'Sisli' },
    { kodlar: [51, 53, 55, 56, 57], ikon: '🌦️', metin: 'Çisenti' },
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

  // Yagis kodlari (cisenti + yagmur + saganak yagmuru). Yagis miktari yoksa kod yagmur sayilir.
  var YAGMUR_KODLARI = [51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82];
  var SAATLIK_YAGIS_ESIGI_MM = 0.1; // bunun altinda saatlik yagmur kodu yagmur sayilmaz
  var GUNLUK_YAGIS_ESIGI_MM = 0.2; // bunun altinda gunluk yagis yok sayilir
  // Gunluk yagis sinifi, buyukten kucuge (toplam mm).
  var YAGIS_SINIFLARI = [
    { enAz: 15, ikon: '🌧️', metin: 'Kuvvetli yağmur' },
    { enAz: 5, ikon: '🌧️', metin: 'Yağmurlu' },
    { enAz: 1, ikon: '🌧️', metin: 'Hafif yağmur' },
    { enAz: GUNLUK_YAGIS_ESIGI_MM, ikon: '🌦️', metin: 'Çisenti' }
  ];
  var RESMI_KALAN_KODLAR = [71, 73, 75, 77, 85, 86, 95, 96, 99]; // kar, dolu, saganak: miktardan bagimsiz resmi kodla gosterilir

  // Gunluk kartin simgesi ve yazisi. Open-Meteo gunluk kodu gunun EN KOTU saatini verir
  // (bir saatlik yagmur ya da kapali bulut butun gunu boyar), bu yuzden:
  // kar/dolu/saganak resmi kodda kalir; yagis 0,2 mm ve ustuyse miktara gore sinif;
  // yoksa gunduz saatlerinin ortalama gokyuzu durumu. Saatlik veri yoksa gunluk koda doner.
  function gunDurumu(kod, yagisMm, gunduzKodlari) {
    if (RESMI_KALAN_KODLAR.indexOf(kod) > -1 || typeof yagisMm !== 'number') return bul(kod);
    for (var i = 0; i < YAGIS_SINIFLARI.length; i++) {
      if (yagisMm >= YAGIS_SINIFLARI[i].enAz) return YAGIS_SINIFLARI[i];
    }
    var sis = gunduzKodlari.filter(function (k) { return k === 45 || k === 48; }).length;
    if (gunduzKodlari.length && sis * 2 >= gunduzKodlari.length) return bul(45);
    var gokyuzu = gunduzKodlari.filter(function (k) { return k >= 0 && k <= 3; });
    if (gokyuzu.length) {
      var toplam = gokyuzu.reduce(function (a, k) { return a + k; }, 0);
      return bul(Math.round(toplam / gokyuzu.length));
    }
    return bul(YAGMUR_KODLARI.indexOf(kod) > -1 ? 3 : kod); // yagis yok: yagmur kodu kapali say
  }

  // Bir gunun gunduz (gun dogumu-batimi) saatlik hava kodlari; saatlik veri yoksa bos.
  function gunduzKodlari(apiYaniti, tarih, gunDogumu, batim) {
    var h = apiYaniti.hourly;
    if (!h || !h.time || !h.weathercode) return [];
    var ilk = gunDogumu || tarih + 'T07:00';
    var son = batim || tarih + 'T19:00';
    var kodlar = [];
    h.time.forEach(function (saat, i) {
      if (saat.slice(0, 10) === tarih && saat >= ilk && saat < son && typeof h.weathercode[i] === 'number') kodlar.push(h.weathercode[i]);
    });
    return kodlar;
  }

  // Veri rüzgârın GELDİĞİ yönü verir (270 = batıdan eser); ok gittiği yönü gösterir.
  // Derece cinsinden, yukarı (0) = kuzey. Geçersiz değerde null.
  function ruzgarOkAcisi(derece) {
    if (typeof derece !== 'number' || isNaN(derece)) return null;
    return (((derece + 180) % 360) + 360) % 360;
  }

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
    u.searchParams.set('hourly', 'temperature_2m,precipitation,windspeed_10m,winddirection_10m,windgusts_10m,weathercode,relative_humidity_2m,dew_point_2m,temperature_80m,precipitation_probability');
    u.searchParams.set('daily', 'temperature_2m_max,temperature_2m_min,precipitation_sum,weathercode,sunrise,sunset');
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
      var durum = gunDurumu(d.weathercode[i], d.precipitation_sum[i],
        gunduzKodlari(apiYaniti, tarih, d.sunrise ? d.sunrise[i] : null, d.sunset ? d.sunset[i] : null));
      return {
        tarih: tarih,
        maksSicaklik: d.temperature_2m_max[i],
        minSicaklik: d.temperature_2m_min[i],
        yagisMm: d.precipitation_sum[i],
        ikon: durum.ikon,
        metin: durum.metin,
        kod: d.weathercode[i]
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

  // ---- Tarımsal hava özeti: 7 günde üreticinin önlem alabileceği olaylar ----
  // Eşikler genel tarım pratiğine dayanan başlangıç değerleridir (docs/features/10-weather.md 10.6).
  var DOLU_KODLARI = [96, 99];
  var SAGANAK_KODLARI = [95];
  var KAR_KODLARI = [71, 73, 75, 77, 85, 86];
  var KUVVETLI_RUZGAR_HAMLE_KMS = 50;
  var YAGISLI_GUN_MM = 1; // hafta özetinde bundan az yağış belirgin sayılmaz
  var TARIM_KURALLARI = [
    { tur: 'don', baslik: 'Don riski', uygun: function (g) { return g.minSicaklik <= 0; }, deger: function (g) { return yuvarla(g.minSicaklik) + '°'; } },
    { tur: 'zemin-donu', baslik: 'Zemin donu ihtimali', uygun: function (g) { return g.minSicaklik > 0 && g.minSicaklik <= 2; }, deger: function (g) { return yuvarla(g.minSicaklik) + '°'; } },
    { tur: 'dolu', baslik: 'Dolu ihtimali', uygun: function (g) { return DOLU_KODLARI.indexOf(g.kod) > -1; } },
    { tur: 'saganak', baslik: 'Gök gürültülü sağanak', uygun: function (g) { return SAGANAK_KODLARI.indexOf(g.kod) > -1; } },
    { tur: 'asiri-yagis', baslik: 'Aşırı yağış', uygun: function (g) { return g.yagisMm >= 20; }, deger: function (g) { return yuvarla(g.yagisMm) + ' mm'; } },
    { tur: 'yogun-yagis', baslik: 'Yoğun yağış', uygun: function (g) { return g.yagisMm >= 10 && g.yagisMm < 20; }, deger: function (g) { return yuvarla(g.yagisMm) + ' mm'; } },
    { tur: 'kuvvetli-ruzgar', baslik: 'Kuvvetli rüzgar', uygun: function (g) { return g.enYuksekHamle >= KUVVETLI_RUZGAR_HAMLE_KMS; }, deger: function (g) { return 'ani ' + yuvarla(g.enYuksekHamle) + ' km/s'; } },
    { tur: 'asiri-sicak', baslik: 'Aşırı sıcak', uygun: function (g) { return g.maksSicaklik >= 35; }, deger: function (g) { return yuvarla(g.maksSicaklik) + '°'; } },
    { tur: 'yuksek-sicak', baslik: 'Yüksek sıcaklık', uygun: function (g) { return g.maksSicaklik >= 30 && g.maksSicaklik < 35; }, deger: function (g) { return yuvarla(g.maksSicaklik) + '°'; } },
    { tur: 'kar', baslik: 'Kar yağışı', uygun: function (g) { return KAR_KODLARI.indexOf(g.kod) > -1; } }
  ];

  function yuvarla(x) { return Math.round(x) || 0; } // -0 yazılmasın

  function gunEtiketi(tarih, bugun) {
    if (tarih === bugun) return 'Bugün';
    var fark = (new Date(tarih + 'T00:00:00Z') - new Date(bugun + 'T00:00:00Z')) / 86400000;
    return fark === 1 ? 'Yarın' : gunAdiKisa(tarih);
  }

  // En yüksek ani rüzgar (km/s) gün tarihine göre: { '2026-12-17': 36.2 }.
  function gunlukEnYuksekHamle(apiYaniti) {
    var sonuc = {};
    var h = apiYaniti && apiYaniti.hourly;
    if (h && h.time && h.windgusts_10m) {
      h.time.forEach(function (saat, i) {
        var gun = saat.slice(0, 10);
        var hamle = h.windgusts_10m[i];
        if (typeof hamle === 'number' && !(sonuc[gun] >= hamle)) sonuc[gun] = hamle;
      });
    }
    return sonuc;
  }

  // "Bu hafta" satırları: sıcaklık, yağış, rüzgar (düz cümle, gün adlarıyla). Veri yoksa boş dizi.
  function haftaOzeti(apiYaniti, bugun) {
    var hamleler = gunlukEnYuksekHamle(apiYaniti);
    var gunler = gunlukListesi(apiYaniti).map(function (g) {
      return Object.assign({ enYuksekHamle: hamleler[g.tarih] }, g);
    });
    if (!gunler.length) return [];
    var enDusuk = gunler[0];
    var enYuksek = gunler[0];
    var enKuvvetliRuzgar = null;
    var toplamYagis = 0;
    var yagisliGunler = [];
    gunler.forEach(function (g) {
      if (g.minSicaklik < enDusuk.minSicaklik) enDusuk = g;
      if (g.maksSicaklik > enYuksek.maksSicaklik) enYuksek = g;
      if (typeof g.enYuksekHamle === 'number' && (!enKuvvetliRuzgar || g.enYuksekHamle > enKuvvetliRuzgar.enYuksekHamle)) enKuvvetliRuzgar = g;
      toplamYagis += g.yagisMm || 0;
      if (g.yagisMm >= YAGISLI_GUN_MM) yagisliGunler.push(gunEtiketi(g.tarih, bugun) + ' ' + yuvarla(g.yagisMm) + ' mm');
    });
    var satirlar = ['Sıcaklık: en düşük ' + yuvarla(enDusuk.minSicaklik) + '° (' + gunEtiketi(enDusuk.tarih, bugun) +
      '), en yüksek ' + yuvarla(enYuksek.maksSicaklik) + '° (' + gunEtiketi(enYuksek.tarih, bugun) + ').'];
    satirlar.push(yagisliGunler.length
      ? 'Yağış: toplam ' + mmStr(toplamYagis) + ' mm; yağışlı günler: ' + yagisliGunler.join(', ') + '.'
      : 'Yağış: belirgin yağış beklenmiyor.');
    if (enKuvvetliRuzgar) {
      satirlar.push('Rüzgar: en kuvvetli ani rüzgar ' + yuvarla(enKuvvetliRuzgar.enYuksekHamle) + ' km/s (' + gunEtiketi(enKuvvetliRuzgar.tarih, bugun) + ').');
    }
    return satirlar;
  }

  // Bir yöntem için teknik olarak uygun günler (HavaIlaclama.uygunGunler çıktısı) tek satırda.
  function uygunGunMetni(gunler, bugun) {
    if (!gunler.length) return 'Bu hafta teknik olarak uygun gün görünmüyor.';
    return 'Bu hafta teknik olarak uygun günler: ' + gunler.map(function (g) { return gunEtiketi(g, bugun); }).join(', ') + '.';
  }

  // Madde listesi [{ tur, metin }]; hiçbir olay yoksa boş dizi.
  function tarimOzeti(apiYaniti, bugun) {
    var enYuksekHamle = gunlukEnYuksekHamle(apiYaniti);
    var gunler = gunlukListesi(apiYaniti).map(function (g) {
      return Object.assign({ enYuksekHamle: enYuksekHamle[g.tarih] }, g);
    });
    var maddeler = [];
    TARIM_KURALLARI.forEach(function (kural) {
      var eslesen = gunler.filter(kural.uygun);
      if (!eslesen.length) return;
      var metni = eslesen.map(function (g) {
        return gunEtiketi(g.tarih, bugun) + (kural.deger ? ' ' + kural.deger(g) : '');
      }).join(', ');
      maddeler.push({ tur: kural.tur, metin: kural.baslik + ': ' + metni });
    });
    return maddeler;
  }

  function ilkGelecekSaatIndeksi(zamanDizisi, suankiSaatStr) {
    if (!zamanDizisi || !zamanDizisi.length) return 0;
    var idx = zamanDizisi.findIndex(function (t) { return t >= suankiSaatStr; });
    return idx > -1 ? idx : 0;
  }

  // Saatin simgesi: gunes dogmadan once ve battiktan sonra acik/az bulutlu icin ay,
  // parcali bulutlu icin duz bulut (gece gunes simgesi yaniltir). Kod yoksa null.
  function saatIkonu(kod, saat, gunDogumu, gunBatimi) {
    if (typeof kod !== 'number') return null;
    var gece = !!(gunDogumu && gunBatimi && (saat < gunDogumu || saat >= gunBatimi));
    if (gece && (kod === 0 || kod === 1)) return '🌙';
    if (gece && kod === 2) return '☁️';
    return ikon(kod);
  }

  function saatlikListesi(apiYaniti, baslangicIndeksi, saatSayisi) {
    var h = apiYaniti && apiYaniti.hourly;
    if (!h || !h.time) return [];
    var d = apiYaniti.daily;
    return h.time.slice(baslangicIndeksi, baslangicIndeksi + saatSayisi).map(function (saat, k) {
      var i = baslangicIndeksi + k;
      var gunIndeksi = d && d.time ? d.time.indexOf(saat.slice(0, 10)) : -1;
      var gunDogumu = gunIndeksi > -1 && d.sunrise ? d.sunrise[gunIndeksi] : null;
      var gunBatimi = gunIndeksi > -1 && d.sunset ? d.sunset[gunIndeksi] : null;
      var havaKodu = h.weathercode ? h.weathercode[i] : null; // eski onbellekte yok
      // Model bazen yagis olmayan saati yagmurlu etiketler (onceki gunun yagmuru): yagis 0 ise kapali say.
      if (YAGMUR_KODLARI.indexOf(havaKodu) > -1 && typeof h.precipitation[i] === 'number' && h.precipitation[i] < SAATLIK_YAGIS_ESIGI_MM) havaKodu = 3;
      return {
        saat: saat,
        sicaklik: h.temperature_2m[i],
        ruzgarHizi: h.windspeed_10m[i],
        ruzgarHamlesi: h.windgusts_10m[i],
        ruzgarYonu: yonHarfi(h.winddirection_10m[i]),
        ruzgarYonuDerece: h.winddirection_10m[i],
        yagisMm: h.precipitation[i],
        nem: h.relative_humidity_2m ? h.relative_humidity_2m[i] : null, // eski onbellekte yok
        donNoktasi: h.dew_point_2m ? h.dew_point_2m[i] : null,
        sicaklik80: h.temperature_80m ? h.temperature_80m[i] : null, // terselme tespiti; eski onbellekte yok
        yagisOlasiligi: h.precipitation_probability ? h.precipitation_probability[i] : null, // %
        havaKodu: havaKodu,
        ikon: saatIkonu(havaKodu, saat, gunDogumu, gunBatimi),
        gunDogumu: gunDogumu,
        gunBatimi: gunBatimi
      };
    });
  }

  // Secili gunun saatlik nem ortalamasi (yuvarlak %); veri ya da gun yoksa null.
  function gunlukNemOrtalamasi(apiYaniti, tarih) {
    var h = apiYaniti && apiYaniti.hourly;
    if (!h || !h.time || !h.relative_humidity_2m) return null;
    var toplam = 0;
    var sayi = 0;
    h.time.forEach(function (saat, i) {
      var nem = h.relative_humidity_2m[i];
      if (saat.slice(0, 10) === tarih && typeof nem === 'number') { toplam += nem; sayi++; }
    });
    return sayi ? Math.round(toplam / sayi) : null;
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

  var ISTANBUL_TAM_SAAT_BICIMI = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Istanbul', hour: '2-digit', hourCycle: 'h23' });

  // "2026-12-17T10:00": Istanbul'da simdinin tam saati (saatlik listedeki saat dizeleriyle karsilastirilir).
  function suankiSaatIstanbul(simdi) {
    return bugununTarihiIstanbul(simdi) + 'T' + ISTANBUL_TAM_SAAT_BICIMI.format(simdi).slice(0, 2) + ':00';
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
    saatIkonu: saatIkonu,
    saatlikListesi: saatlikListesi,
    gunlukNemOrtalamasi: gunlukNemOrtalamasi,
    ruzgarOkAcisi: ruzgarOkAcisi,
    tarimOzeti: tarimOzeti,
    haftaOzeti: haftaOzeti,
    uygunGunMetni: uygunGunMetni,
    suankiSaatIstanbul: suankiSaatIstanbul,
    gunAdiKisa: gunAdiKisa,
    gunAy: gunAy,
    bugununTarihiIstanbul: bugununTarihiIstanbul,
    saatDakika: saatDakika
  };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = HavaYardimci;
