// Ust bardaki hava rozeti ve acilir menu. Tamamen Open-Meteo'ya gider,
// Apps Script API'sine hic dokunmaz (CLAUDE.md bolum 3, spec "Kapsam ve gizlilik").

var HavaWidget = (function () {
  var ENLEM = 40.4, BOYLAM = 26.6;
  var TAZELEME_MS = 30 * 60 * 1000;

  function rozetiDoldur(apiYaniti) {
    var ozet = HavaYardimci.guncelOzet(apiYaniti);
    var rozet = document.getElementById('hava-rozeti');
    rozet.textContent = ozet ? (ozet.ikon + ' ' + ozet.sicaklik + '°') : '🌡️ --°';
  }

  function veriyiYukle() {
    fetch(HavaYardimci.openMeteoUrl(ENLEM, BOYLAM))
      .then(function (r) { return r.json(); })
      .then(function (veri) { Depo.kaydet('hava', veri); rozetiDoldur(veri); })
      .catch(function () { /* onbellek zaten gosteriliyor, sessizce gec */ });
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
    if (onbellek) rozetiDoldur(onbellek.veri);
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
