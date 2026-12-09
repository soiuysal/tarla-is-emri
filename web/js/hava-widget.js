// Ust bardaki hava rozeti ve acilir menu. Tamamen Open-Meteo'ya gider,
// Apps Script API'sine hic dokunmaz (CLAUDE.md bolum 3, spec "Kapsam ve gizlilik").

var HavaWidget = (function () {
  var ENLEM = 40.66528, BOYLAM = 26.88028; // Evrese
  var TAZELEME_MS = 30 * 60 * 1000;
  var BAYATLIK_ESIGI_MS = 60 * 60 * 1000;

  function rozetiDoldur(apiYaniti, onbellekZamani) {
    var ozet = HavaYardimci.guncelOzet(apiYaniti);
    var rozet = document.getElementById('hava-rozeti');
    if (!ozet) { rozet.textContent = '🌡️ --°'; return; }
    var metin = ozet.ikon + ' ' + ozet.sicaklik + '°';
    if (onbellekZamani && Date.now() - onbellekZamani > BAYATLIK_ESIGI_MS) {
      metin += ' · ' + HavaYardimci.saatDakika(onbellekZamani);
    }
    rozet.textContent = metin;
  }

  function veriyiYukle() {
    fetch(HavaYardimci.openMeteoUrl(ENLEM, BOYLAM))
      .then(function (r) { if (!r.ok) throw new Error('hava: http ' + r.status); return r.json(); })
      .then(function (veri) {
        if (!HavaYardimci.guncelOzet(veri)) throw new Error('hava: gecersiz yanit');
        Depo.kaydet('hava', veri);
        rozetiDoldur(veri, Date.now());
      })
      .catch(function () {
        var o = Depo.oku('hava');
        if (o) rozetiDoldur(o.veri, o.zaman);
        else rozetiDoldur(null);
      });
  }

  function menuyuBagla() {
    var buton = document.getElementById('hava-rozeti');
    var menu = document.getElementById('hava-menu');
    buton.addEventListener('click', function () { menu.classList.toggle('gizli'); });
    document.getElementById('hava-tahmin-buton').addEventListener('click', function () {
      window.location.href = 'hava.html';
    });
    document.addEventListener('click', function (e) {
      if (menu.classList.contains('gizli')) return;
      if (e.target !== buton && !menu.contains(e.target)) menu.classList.add('gizli');
    });
  }

  function baslat() {
    menuyuBagla();
    var onbellek = Depo.oku('hava');
    if (onbellek) rozetiDoldur(onbellek.veri, onbellek.zaman);
    veriyiYukle();
    setInterval(veriyiYukle, TAZELEME_MS);
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState !== 'visible') return;
      var o = Depo.oku('hava');
      if (!o || Date.now() - o.zaman > TAZELEME_MS) veriyiYukle();
    });
  }

  return { baslat: baslat };
})();
