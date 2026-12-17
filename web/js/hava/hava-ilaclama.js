// Ilaclama uygunlugu: her saat icin pulverizator ya da drone icin uygun/dikkat/uygun degil.
// Saf mantik (DOM/ag yok). Spec: docs/superpowers/specs/2026-12-17-ilaclama-uygunlugu-design.md
// Veri girdisi HavaYardimci.saatlikListesi ciktisidir; bu dosya HavaYardimci'ya bagli degildir.

var HavaIlaclama = (function () {
  function ondalik(x) { return Number(x).toLocaleString('tr-TR', { maximumFractionDigits: 1 }); }

  // ---- Model (spec: docs/superpowers/specs/2026-12-17-ilaclama-uygunlugu-design.md) ----
  // Bu rakamlar resmi sinir degil: Iso'nun 2026-12-17'de paylastigi uygulama rehberi + genel pratik.
  // Ilacin etiketi her zaman onceliklidir.
  // uygun: [enAz, enCok] araligi; bunun disinda ama degil sinirlari icinde = dikkat; siniri gecen = uygun degil.
  var ILACLAMA_SINIRLARI = {
    pulverizator: {
      etiket: 'Pülverizatör',
      ruzgar: { durgun: 3, uygunEnCok: 15, degilEnCok: 20 },
      hamle: { uygunEnCok: 18, degilEnCok: 25 },
      sicaklik: { uygunEnAz: 10, uygunEnCok: 28, degilEnAz: 5, degilEnCok: 30 },
      nem: { uygunEnAz: 50, degilEnAz: 40, uygunEnCok: 80, degilEnCok: 85 },
      deltaT: { uygunEnAz: 2, uygunEnCok: 8, degilEnCok: 10 }
    },
    drone: {
      etiket: 'Drone',
      ruzgar: { durgun: 2, uygunEnCok: 10, degilEnCok: 18 },
      hamle: { uygunEnCok: 18, degilEnCok: 22 },
      sicaklik: { uygunEnAz: 15, uygunEnCok: 25, degilEnAz: 10, degilEnCok: 29 },
      nem: { uygunEnAz: 55, degilEnAz: 30, uygunEnCok: 85, degilEnCok: 85 },
      deltaT: { uygunEnAz: 2, uygunEnCok: 8, degilEnCok: 10 }
    }
  };
  var YAGMUR_ESIGI_MM = 0.2;
  var YAGMUR_DEGIL_SAAT = 4; // bu saat ve sonraki 3 saat
  var YAGMUR_DIKKAT_SAAT = 6; // ilk yagmur 4. ve 5. saatteyse dikkat
  var YAGMUR_OLASILIK_ESIGI = 50; // % ; bu saat ve sonraki 3 saatte bu ya da ustu = dikkat
  var TERSELME_DEGIL_FARK = 1; // 80 m sicakligi - 2 m sicakligi (derece): bu ve ustu uygun degil, 0'in ustu dikkat
  var CIG_DEGIL_FARK = 2; // sicaklik - cig noktasi (derece) bu degerin altinda/esitse yaprak islak sayilir
  var CIG_DIKKAT_FARK = 4;
  var GUNDOGUMU_SONRASI_GECE_DK = 60; // gun dogumundan sonraki ilk saat hala "dikkat"
  var GUNDOGUMU_SONRASI_CIG_DK = 120; // cig penceresi gun dogumundan 2 saat sonrasina kadar
  var GUNDUZ_BASLANGIC = 5;
  var GUNDUZ_BITIS = 21;
  var EN_FAZLA_NEDEN = 2; // ciftci icin kisa: en ciddi iki neden
  var DURUM_SIRASI = { uygun: 0, dikkat: 1, uygun_degil: 2 };
  var DURUM_ETIKETI = { uygun: 'Uygun', dikkat: 'Dikkat', uygun_degil: 'Uygun değil', bilinmiyor: 'Veri yok' };

  function sayi(x) { return typeof x === 'number' && !isNaN(x); }

  // Islak termometre (Stull, 2011; nem 5-99 %). Delta T = sicaklik - islak termometre.
  function deltaT(sicaklik, nem) {
    if (!sayi(sicaklik) || !sayi(nem)) return null;
    var rh = Math.min(99, Math.max(5, nem));
    var tw = sicaklik * Math.atan(0.151977 * Math.sqrt(rh + 8.313659)) + Math.atan(sicaklik + rh) -
      Math.atan(rh - 1.676331) + 0.00391838 * Math.pow(rh, 1.5) * Math.atan(0.023101 * rh) - 4.686035;
    return sicaklik - tw;
  }

  // Bir olcutun sonucu: { durum, neden } ya da null (uygun ya da veri yok).
  function ruzgarOlcutu(hiz, s) {
    if (!sayi(hiz)) return null;
    var r = Math.round(hiz);
    if (hiz > s.degilEnCok) return { durum: 'uygun_degil', neden: 'rüzgar ' + r + ' km/s çok güçlü' };
    if (hiz > s.uygunEnCok) return { durum: 'dikkat', neden: 'rüzgar ' + r + ' km/s biraz güçlü' };
    if (hiz < s.durgun) return { durum: 'dikkat', tur: 'ruzgar_zayif', hiz: hiz, neden: 'rüzgar ' + ondalik(hiz) + ' km/s çok zayıf: ilaç havada asılı kalıp sürüklenebilir' };
    return null;
  }

  function hamleOlcutu(hiz, s) {
    if (!sayi(hiz)) return null;
    var neden = 'ani rüzgar ' + Math.round(hiz) + ' km/s';
    if (hiz > s.degilEnCok) return { durum: 'uygun_degil', neden: neden };
    if (hiz > s.uygunEnCok) return { durum: 'dikkat', neden: neden };
    return null;
  }

  function sicaklikOlcutu(derece, s) {
    if (!sayi(derece)) return null;
    var d = Math.round(derece);
    if (derece < s.degilEnAz) return { durum: 'uygun_degil', neden: 'sıcaklık ' + d + '° çok düşük' };
    if (derece > s.degilEnCok) return { durum: 'uygun_degil', neden: 'sıcaklık ' + d + '° çok yüksek' };
    if (derece < s.uygunEnAz) return { durum: 'dikkat', neden: 'sıcaklık ' + d + '° biraz düşük' };
    if (derece > s.uygunEnCok) return { durum: 'dikkat', neden: 'sıcaklık ' + d + '° biraz yüksek' };
    return null;
  }

  function nemOlcutu(nem, s) {
    if (!sayi(nem)) return null;
    var n = Math.round(nem);
    if (nem < s.degilEnAz) return { durum: 'uygun_degil', neden: 'nem %' + n + ' çok düşük: damlalar havada buharlaşır' };
    if (nem > s.degilEnCok) return { durum: 'uygun_degil', neden: 'nem %' + n + ' çok yüksek: ilaç kurumaz, yağış olabilir' };
    if (nem < s.uygunEnAz) return { durum: 'dikkat', neden: 'nem %' + n + ' biraz düşük' };
    if (nem > s.uygunEnCok) return { durum: 'dikkat', neden: 'nem %' + n + ' yüksek: ilaç geç kurur' };
    return null;
  }

  // Delta T (sicaklik - islak termometre) kullaniciya gosterilmez: dusukse hava doygun (damla
  // havada kalir), yuksekse kuru (damla yaprağa varmadan buharlasir).
  function deltaTOlcutu(sicaklik, nem, s) {
    var dt = deltaT(sicaklik, nem);
    if (dt === null) return null;
    if (dt < s.uygunEnAz) return { durum: 'dikkat', neden: 'hava çok doygun: damlalar havada kalır' };
    var neden = 'hava çok kuru: damlalar yaprağa varmadan buharlaşır';
    if (dt > s.degilEnCok) return { durum: 'uygun_degil', neden: neden };
    if (dt > s.uygunEnCok) return { durum: 'dikkat', neden: neden };
    return null;
  }

  // 'YYYY-MM-DDTHH:MM' (Istanbul yerel) -> dakika; zaman dilimi onemsiz, yalniz farklar kullanilir.
  function dakika(str) {
    return typeof str === 'string' ? Date.parse(str.slice(0, 16) + ':00Z') / 60000 : NaN;
  }

  // Gece / gun dogumundan sonraki ilk saat (sicaklik terslenmesi = inversiyon; kullaniciya "havada asili kalir" denir) ve cig: [bulgular].
  // Gun dogumu verisi yoksa gece kurali atlanir; cig yalniz sabah 9'dan once denetlenir.
  function zamanOlcutleri(h) {
    var bulgular = [];
    var t = dakika(h.saat);
    if (isNaN(t)) return bulgular;
    var gd = dakika(h.gunDogumu);
    var gb = dakika(h.gunBatimi);
    var cigPenceresi;
    if (!isNaN(gd) && !isNaN(gb)) {
      if (t < gd) bulgular.push({ durum: 'dikkat', neden: 'gün doğmadan önce: ilaç havada asılı kalıp sürüklenebilir' });
      else if (t < gd + GUNDOGUMU_SONRASI_GECE_DK) bulgular.push({ durum: 'dikkat', neden: 'gün doğumundan sonraki ilk saat: çiğ var, ilaç havada asılı kalabilir' });
      else if (t >= gb) bulgular.push({ durum: 'dikkat', neden: 'gün battıktan sonra: ilaç havada asılı kalıp sürüklenebilir' });
      cigPenceresi = t < gd + GUNDOGUMU_SONRASI_CIG_DK || t >= gb;
    } else {
      cigPenceresi = parseInt(h.saat.slice(11, 13), 10) < 9;
    }
    if (!cigPenceresi) return bulgular;
    // Cig noktasi yoksa nemden kaba tahmin: fark ~ (100 - nem) / 5.
    var fark = sayi(h.sicaklik) && sayi(h.donNoktasi) ? h.sicaklik - h.donNoktasi
      : sayi(h.nem) ? (100 - h.nem) / 5 : null;
    if (fark === null) return bulgular;
    if (fark <= CIG_DEGIL_FARK) bulgular.push({ durum: 'uygun_degil', neden: 'çiğ düşmüş olabilir: yaprak ıslak' });
    else if (fark <= CIG_DIKKAT_FARK) bulgular.push({ durum: 'dikkat', neden: 'çiğ ihtimali: yaprak nemli olabilir' });
    return bulgular;
  }

  // Olculen terselme: 80 m'deki hava 2 m'dekinden sicaksa ilac bulutu dagilmaz (Open-Meteo modeli).
  // Veri yoksa kural atlanir. Kullaniciya teknik soz soylenmez.
  function terselmeOlcutu(h) {
    if (!sayi(h.sicaklik) || !sayi(h.sicaklik80)) return null;
    var fark = h.sicaklik80 - h.sicaklik;
    if (fark >= TERSELME_DEGIL_FARK) return { durum: 'uygun_degil', tur: 'terselme', neden: 'üst hava alttan sıcak: ilaç havada asılı kalıp uzağa taşınır' };
    if (fark > 0) return { durum: 'dikkat', tur: 'terselme', neden: 'üst hava alttan sıcak: ilaç havada asılı kalıp uzağa taşınabilir' };
    return null;
  }

  // Yagis olasiligi (%) bu saatte ya da sonraki 3 saatte esigi gecerse dikkat; olasilik verisi yoksa null.
  function yagisOlasiligiOlcutu(saatler, i) {
    for (var k = 0; k < YAGMUR_DEGIL_SAAT && i + k < saatler.length; k++) {
      var p = saatler[i + k].yagisOlasiligi;
      if (sayi(p) && p >= YAGMUR_OLASILIK_ESIGI) {
        var yuzde = '%' + Math.round(p);
        return { durum: 'dikkat', neden: k === 0 ? 'şu saatte yağış ihtimali ' + yuzde : k + ' saat sonra yağış ihtimali ' + yuzde + ': ilaç yıkanabilir' };
      }
    }
    return null;
  }

  // Bu saatten itibaren ilk yagmurlu saate kac saat var; (YAGMUR_DIKKAT_SAAT icinde yoksa) null.
  // Olculen yagis (mm) uygun degil ise o kazanir; degilse ve olasilik yuksekse olasilik (daha erken) sonuc olur.
  function yagmurOlcutu(saatler, i) {
    var mm = yagmurMmOlcutu(saatler, i);
    if (mm && mm.durum === 'uygun_degil') return mm;
    return yagisOlasiligiOlcutu(saatler, i) || mm;
  }

  function yagmurMmOlcutu(saatler, i) {
    for (var k = 0; k < YAGMUR_DIKKAT_SAAT && i + k < saatler.length; k++) {
      var mm = saatler[i + k].yagisMm;
      if (sayi(mm) && mm >= YAGMUR_ESIGI_MM) {
        var durum = k < YAGMUR_DEGIL_SAAT ? 'uygun_degil' : 'dikkat';
        return { durum: durum, neden: k === 0 ? 'şu saatte yağış var' : k + ' saat sonra yağmur: ilaç yıkanabilir' };
      }
    }
    return null;
  }

  // Terselme + cok zayif ruzgar ayni tehlikedir (ilac bulutu dagilmaz): tek cumle, durum ikisinden kotusu.
  function terselmeVeDurgunuBirlestir(bulgular) {
    var t = bulgular.filter(function (b) { return b.tur === 'terselme'; })[0];
    var z = bulgular.filter(function (b) { return b.tur === 'ruzgar_zayif'; })[0];
    if (!t || !z) return bulgular;
    var sonu = t.durum === 'uygun_degil' ? 'taşınır' : 'taşınabilir';
    var birlesik = { durum: t.durum, neden: 'üst hava alttan sıcak ve rüzgar ' + ondalik(z.hiz) + ' km/s çok zayıf: ilaç havada asılı kalıp uzağa ' + sonu };
    var sonuc = [];
    bulgular.forEach(function (b) {
      if (b === t) sonuc.push(birlesik);
      else if (b !== z) sonuc.push(b);
    });
    return sonuc;
  }

  // Her saat icin { saat, durum: uygun|dikkat|uygun_degil|bilinmiyor, nedenler: [...] }.
  // saatler ardisik saatlik liste olmali (saatlikListesi): yagmur icin sonraki saatlere bakilir.
  function ilaclamaUygunlugu(saatler, yontem) {
    var s = ILACLAMA_SINIRLARI[yontem];
    if (!s) throw new Error('ilaclama: bilinmeyen yontem ' + yontem);
    return saatler.map(function (h, i) {
      if (!sayi(h.sicaklik) && !sayi(h.ruzgarHizi)) return { saat: h.saat, durum: 'bilinmiyor', nedenler: [] };
      var bulgular = [
        ruzgarOlcutu(h.ruzgarHizi, s.ruzgar), hamleOlcutu(h.ruzgarHamlesi, s.hamle),
        sicaklikOlcutu(h.sicaklik, s.sicaklik), nemOlcutu(h.nem, s.nem),
        deltaTOlcutu(h.sicaklik, h.nem, s.deltaT)
      ].concat(zamanOlcutleri(h), [terselmeOlcutu(h), yagmurOlcutu(saatler, i)]).filter(Boolean);
      bulgular = terselmeVeDurgunuBirlestir(bulgular);
      var enKotu = bulgular.reduce(function (m, b) { return Math.max(m, DURUM_SIRASI[b.durum]); }, 0);
      var nedenler = bulgular
        .map(function (b, k) { return { b: b, k: k }; })
        .sort(function (x, y) { return DURUM_SIRASI[y.b.durum] - DURUM_SIRASI[x.b.durum] || x.k - y.k; })
        .map(function (x) { return x.b.neden; });
      return { saat: h.saat, durum: enKotu === 2 ? 'uygun_degil' : enKotu === 1 ? 'dikkat' : 'uygun', nedenler: nedenler };
    });
  }

  // Kapalı ilaçlama çubuğunun tek satırlık özeti; iki argüman enUygunAralik sonucudur.
  function ilaclamaOzeti(pulverizatorAralik, droneAralik) {
    if (!pulverizatorAralik && !droneAralik) return 'Pülverizatör ve drone için uygun saat yok';
    function parca(ad, a) { return ad + ' ' + (a ? a.bas + '–' + a.bit : 'uygun saat yok'); }
    return parca('Pülverizatör', pulverizatorAralik) + ' · ' + parca('Drone', droneAralik);
  }

  function ikiHane(n) { return (n < 10 ? '0' : '') + n; }

  // En uzun ardisik "uygun" saat dizisi (gunduz 05-21 arasi; enErkenSaatStr varsa ondan onceki saatler sayilmaz).
  function enUygunAralik(sonuclar, enErkenSaatStr) {
    var en = null;
    var seri = null;
    function seriyiBitir() { if (seri && (!en || seri.sayi > en.sayi)) en = seri; seri = null; }
    sonuclar.forEach(function (r) {
      var saat = parseInt(r.saat.slice(11, 13), 10);
      var sayilir = r.durum === 'uygun' && saat >= GUNDUZ_BASLANGIC && saat < GUNDUZ_BITIS &&
        (!enErkenSaatStr || r.saat >= enErkenSaatStr);
      if (!sayilir) { seriyiBitir(); return; }
      if (seri && saat === seri.son + 1) { seri.son = saat; seri.sayi++; }
      else { seriyiBitir(); seri = { bas: saat, son: saat, sayi: 1 }; }
    });
    seriyiBitir();
    return en ? { bas: ikiHane(en.bas) + ':00', bit: ikiHane(en.son + 1) + ':00' } : null;
  }

  // Hafta için: en az bir uygun gündüz saati olan günlerin tarihleri (enUygunAralik kuralları).
  function uygunGunler(sonuclar, enErkenSaatStr) {
    var gruplar = {};
    var sira = [];
    sonuclar.forEach(function (r) {
      var gun = r.saat.slice(0, 10);
      if (!gruplar[gun]) { gruplar[gun] = []; sira.push(gun); }
      gruplar[gun].push(r);
    });
    return sira.filter(function (gun) { return enUygunAralik(gruplar[gun], enErkenSaatStr) !== null; });
  }

  function enUygunMetni(aralik) {
    return aralik ? 'En uygun: ' + aralik.bas + '–' + aralik.bit : 'Bu gün uygun saat yok';
  }

  function nedenMetni(sonuc) {
    var bas = sonuc.saat.slice(11, 16) + ' · ';
    if (sonuc.durum === 'uygun' || sonuc.durum === 'bilinmiyor') return bas + DURUM_ETIKETI[sonuc.durum];
    return bas + DURUM_ETIKETI[sonuc.durum] + ': ' + sonuc.nedenler.slice(0, EN_FAZLA_NEDEN).join('; ');
  }

  return {
    SINIRLAR: ILACLAMA_SINIRLARI,
    deltaT: deltaT,
    uygunluk: ilaclamaUygunlugu,
    enUygunAralik: enUygunAralik,
    uygunGunler: uygunGunler,
    enUygunMetni: enUygunMetni,
    nedenMetni: nedenMetni,
    ozet: ilaclamaOzeti
  };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = HavaIlaclama;
