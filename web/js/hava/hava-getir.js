// Open-Meteo'dan veri cekme + dogrulama. hava-widget.js ve hava.js'in paylastigi
// tek ag noktasi; HavaYardimci.js'in "DOM/ag yok" kuralini bozmamak icin ayri
// dosyada (CLAUDE.md bolum 1). Depo/DOM'a dokunmaz, sadece fetch doner.
var HavaGetir = (function () {
  function getir(enlem, boylam) {
    return fetch(HavaYardimci.openMeteoUrl(enlem, boylam))
      .then(function (r) {
        if (!r.ok) throw new Error('hava: http ' + r.status);
        return r.json();
      })
      .then(function (veri) {
        if (!HavaYardimci.guncelOzet(veri)) throw new Error('hava: gecersiz yanit');
        return veri;
      });
  }

  return { getir: getir };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = HavaGetir;
