// Son basarili API yanitlarini localStorage'da saklar; baglanti yokken
// ekran bu veriyle acilir (CLAUDE.md bolum 11).

var Depo = (function () {
  function anahtar(ad) { return 'tarla_onbellek_' + ad; }

  function kaydet(ad, veri) {
    try {
      localStorage.setItem(anahtar(ad), JSON.stringify({ veri: veri, zaman: Date.now() }));
    } catch (err) { /* depolama dolu/erisilemez olabilir, yoksay */ }
  }

  function oku(ad) {
    try {
      var ham = localStorage.getItem(anahtar(ad));
      return ham ? JSON.parse(ham) : null;
    } catch (err) {
      return null;
    }
  }

  function sil(ad) {
    try { localStorage.removeItem(anahtar(ad)); } catch (err) { /* yoksay */ }
  }

  return { kaydet: kaydet, oku: oku, sil: sil };
})();
