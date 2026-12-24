// Haritadaki Sec kipi ile Tarlalarim ekraninin betiklerini yukler ve ana
// ekrana baglar. Yalniz yoneticide tembel yuklenir.

var YoneticiTarlaBag = (function () {
  // b = { hal, betikYukle, toast, normalCiz, mahsulDegisti, isOlusturuldu, kartKapat, detayAc }
  function kur(b) {
    var hal = b.hal;

    function ortakBetikler() {
      return Promise.all(['js/tarlalar/tarla-veri.js', 'js/tarlalar/tarla-liste-yardimci.js'].map(b.betikYukle))
        .then(function () { return b.betikYukle('js/isler/is-alanlari.js'); })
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
        // "Haritada gor" eski secimin ustune eklemez.
        if (idler && hal.secim.acikMi()) hal.secim.kapat();
        hal.secim.ac(idler);
      });
    }

    function tarlalarAc(kap) {
      return ortakBetikler().then(function () { return b.betikYukle('js/isler/arsiv-yardimci.js'); })
        .then(function () { return b.betikYukle('js/tarlalar/yonetici-tarlalar.js'); }).then(function () {
          YoneticiTarlalar.ac(kap, {
            tarlalar: function () { return hal.tarlalar; },
            toast: b.toast, mahsulDegisti: b.mahsulDegisti, isOlusturuldu: b.isOlusturuldu, detayAc: b.detayAc,
            haritadaGor: function (idler) {
              Kabuk.git('').then(function () { return secimAc(idler); })
                .catch(function () { b.toast('Seçim açılamadı, internetini kontrol et.', 'hata'); });
            }
          });
        });
    }

    // Tarla listesi yenilendi.
    function guncelle() {
      if (typeof YoneticiTarlalar !== 'undefined') YoneticiTarlalar.guncelle();
    }

    function planDegisti() {
      if (typeof YoneticiTarlalar !== 'undefined') YoneticiTarlalar.planDegisti();
    }

    return { secimAc: secimAc, tarlalarAc: tarlalarAc, guncelle: guncelle, planDegisti: planDegisti };
  }

  return { kur: kur };
})();
