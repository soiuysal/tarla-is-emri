// Ilaclama uygunlugu: her saat icin pulverizator ya da drone icin uygun/dikkat/uygun degil.
// Saf mantik (DOM/ag yok). Spec: docs/superpowers/specs/2026-12-17-ilaclama-uygunlugu-design.md
// Veri girdisi HavaYardimci.saatlikListesi ciktisidir; bu dosya HavaYardimci'ya bagli degildir.

var HavaIlaclama = (function () {
  function ondalik(x) { return Number(x).toLocaleString('tr-TR', { maximumFractionDigits: 1 }); }

  // ---- Ilaclama uygunlugu (spec: docs/superpowers/specs/2026-12-17-ilaclama-uygunlugu-design.md) ----
  // Bu rakamlar resmi sinir degil, baslangic modeli: ilacin etiketi her zaman onceliklidir.
  // uygun: [enAz, enCok] araligi; bunun disinda ama degilEnAz/degilEnCok icinde = dikkat; ucu gecen = uygun degil.
  var ILACLAMA_SINIRLARI = {
    pulverizator: {
      etiket: 'Pülverizatör',
      ruzgar: { durgun: 3, uygunEnCok: 12, degilEnCok: 15 },
      hamle: { uygunEnCok: 18, degilEnCok: 25 },
      sicaklik: { uygunEnAz: 10, uygunEnCok: 25, degilEnAz: 5, degilEnCok: 28 },
      nem: { uygunEnAz: 50, degilEnAz: 40 }
    },
    drone: {
      etiket: 'Drone',
      ruzgar: { durgun: 3, uygunEnCok: 10, degilEnCok: 15 },
      hamle: { uygunEnCok: 15, degilEnCok: 20 },
      sicaklik: { uygunEnAz: 10, uygunEnCok: 25, degilEnAz: 8, degilEnCok: 28 },
      nem: { uygunEnAz: 55, degilEnAz: 45 }
    }
  };
  var YAGMUR_ESIGI_MM = 0.2;
  var YAGMUR_DEGIL_SAAT = 4; // bu saat ve sonraki 3 saat
  var YAGMUR_DIKKAT_SAAT = 6; // ilk yagmur 4. ve 5. saatteyse dikkat
  var GUNDUZ_BASLANGIC = 5;
  var GUNDUZ_BITIS = 21;
  var DURUM_SIRASI = { uygun: 0, dikkat: 1, uygun_degil: 2 };
  var DURUM_ETIKETI = { uygun: 'Uygun', dikkat: 'Dikkat', uygun_degil: 'Uygun değil', bilinmiyor: 'Veri yok' };

  function sayi(x) { return typeof x === 'number' && !isNaN(x); }

  // Bir olcutun sonucu: { durum, neden } ya da null (uygun ya da veri yok).
  function ruzgarOlcutu(hiz, s) {
    if (!sayi(hiz)) return null;
    var r = Math.round(hiz);
    if (hiz > s.degilEnCok) return { durum: 'uygun_degil', neden: 'rüzgar ' + r + ' km/s çok güçlü' };
    if (hiz > s.uygunEnCok) return { durum: 'dikkat', neden: 'rüzgar ' + r + ' km/s biraz güçlü' };
    if (hiz < s.durgun) return { durum: 'dikkat', neden: 'rüzgar ' + ondalik(hiz) + ' km/s: hava durgun, ilaç havada asılı kalıp sürüklenebilir' };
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
    if (nem < s.degilEnAz) return { durum: 'uygun_degil', neden: 'nem %' + n + ' çok düşük' };
    if (nem < s.uygunEnAz) return { durum: 'dikkat', neden: 'nem %' + n + ' biraz düşük' };
    return null;
  }

  // Bu saatten itibaren ilk yagmurlu saate kac saat var; (YAGMUR_DIKKAT_SAAT icinde yoksa) null.
  function yagmurOlcutu(saatler, i) {
    for (var k = 0; k < YAGMUR_DIKKAT_SAAT && i + k < saatler.length; k++) {
      var mm = saatler[i + k].yagisMm;
      if (sayi(mm) && mm >= YAGMUR_ESIGI_MM) {
        var durum = k < YAGMUR_DEGIL_SAAT ? 'uygun_degil' : 'dikkat';
        return { durum: durum, neden: k === 0 ? 'şu saatte yağış var' : k + ' saat sonra yağmur bekleniyor' };
      }
    }
    return null;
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
        sicaklikOlcutu(h.sicaklik, s.sicaklik), nemOlcutu(h.nem, s.nem), yagmurOlcutu(saatler, i)
      ].filter(Boolean);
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

  function enUygunMetni(aralik) {
    return aralik ? 'En uygun: ' + aralik.bas + '–' + aralik.bit : 'Bu gün uygun saat yok';
  }

  function nedenMetni(sonuc) {
    var bas = sonuc.saat.slice(11, 16) + ' · ';
    if (sonuc.durum === 'uygun' || sonuc.durum === 'bilinmiyor') return bas + DURUM_ETIKETI[sonuc.durum];
    return bas + DURUM_ETIKETI[sonuc.durum] + ': ' + sonuc.nedenler.join('; ');
  }

  return {
    SINIRLAR: ILACLAMA_SINIRLARI,
    uygunluk: ilaclamaUygunlugu,
    enUygunAralik: enUygunAralik,
    enUygunMetni: enUygunMetni,
    nedenMetni: nedenMetni,
    ozet: ilaclamaOzeti
  };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = HavaIlaclama;
