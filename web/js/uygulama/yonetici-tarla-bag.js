// Haritadaki Sec kipi ile Tarlalarim ekraninin betiklerini yukler ve ana
// ekrana baglar. Yalniz yoneticide tembel yuklenir.

var YoneticiTarlaBag = (function () {
  // b = { hal, betikYukle, toast, normalCiz, mahsulDegisti, isOlusturuldu, kartKapat, detayAc }
  function kur(b) {
    var hal = b.hal;

    function ortakBetikler() {
      return Promise.all(['js/tarlalar/tarla-veri.js', 'js/tarlalar/tarla-liste-yardimci.js'].map(b.betikYukle))
        .then(function () { return b.betikYukle('js/isler/toplu-formlar.js'); });
    }

    // Sec kipi (toplam, urun plani, toplu is). idler: onceden secili tarlalar.
    function secimAc(idler) {
      return ortakBetikler().then(function () { return b.betikYukle('js/isler/yonetici-secim.js'); }).then(function () {
        if (!hal.secim) {
          hal.secim = YoneticiSecim.baglan({
            tarlalar: function () { return hal.tarlalar; },
            normalCiz: b.normalCiz, toast: b.toast,
            mahsulDegisti: b.mahsulDegisti, isOlusturuldu: b.isOlusturuldu
          });
        }
        b.kartKapat();
        hal.secim.ac(idler);
      });
    }

    return { secimAc: secimAc };
  }

  return { kur: kur };
})();
