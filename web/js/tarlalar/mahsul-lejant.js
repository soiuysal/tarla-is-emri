// Mahsul lejanti (docs/features/03-fields.md): haritadaki rozetlerin aciklamasi
// ve mahsul basina alan. Sofor ve yonetici haritalari kullanir.

var Arayuz = (typeof Arayuz !== 'undefined' && Arayuz) || (typeof globalThis !== 'undefined' && globalThis.Arayuz) || {};
if (typeof globalThis !== 'undefined') globalThis.Arayuz = Arayuz;

(function (A) {
  var esc = A.esc, sayiStr = A.sayiStr;

  // ---- Mahsul lejanti (harita uzerindeki renk/ikon aciklamasi + tarlalarda
  // ne kadar alanda ne ekili oldugunun ozeti) ----
  function lejantGuncelle(tarlalar, konteynerId) {
    var konteyner = document.getElementById(konteynerId || 'mahsul-lejant');
    if (!konteyner) return;

    var alanlar = {};
    tarlalar.forEach(function (t) {
      var alan = Number(t.alan_da) || 0;
      if (t.mahsul && Harita.MAHSUL_SIRA.indexOf(t.mahsul) > -1) {
        alanlar[t.mahsul] = (alanlar[t.mahsul] || 0) + alan;
      }
    });

    // Varsayilan olarak kompakt (sadece rozet + ad); tiklaninca dekar
    // degerleri de gorunur (CSS .genisletilmis). Ekranda az yer kaplasin
    // diye mahsulu girilmemis tarlalar bu lejantta hic gosterilmez.
    var satirlar = Harita.MAHSUL_SIRA.filter(function (ad) { return alanlar[ad]; }).map(function (ad) {
      return '<div class="lejant-satir">' + Harita.mahsulRozetHtml(ad, 20) +
        '<span>' + esc(ad) + '<span class="lejant-deger"> · ' + sayiStr(alanlar[ad]) + ' da</span></span></div>';
    });

    konteyner.innerHTML = satirlar.join('');
    if (!konteyner.dataset.tiklamaBagli) {
      konteyner.dataset.tiklamaBagli = '1';
      konteyner.addEventListener('click', function () {
        konteyner.classList.toggle('genisletilmis');
      });
    }
  }

  Object.assign(A, {
    lejantGuncelle: lejantGuncelle
  });
})(Arayuz);

// Node testleri icin (tarayicida module tanimsizdir).
if (typeof module !== 'undefined') module.exports = Arayuz;
