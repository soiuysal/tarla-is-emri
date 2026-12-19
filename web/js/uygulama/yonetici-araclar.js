// Ana ekran haritasinin araclari: olcme ve tarla cizimi. Yalniz yoneticide,
// yonetici-ana.js'ten once yuklenir.

var YoneticiAraclar = (function () {
  // Olcme araci (mesafe / alan). Acikken tarla kartlari acilmaz ve acik kart kapanir.
  function olcumBagla(b) {
    var olcum = Olcum.baglan(HaritaYonetici.harita(), {
      panelId: 'olcum-panel',
      acilisTiklamasiEngelle: function (acik) {
        b.hal.olcumAcik = acik;
        document.getElementById('olcum-buton').classList.toggle('gizli', acik);
        document.getElementById('secim-buton').classList.toggle('gizli', acik);
        // Olcum paneli altta; sag alttaki Tarla ekle onun altinda kalmasin.
        document.getElementById('tarla-ekle-buton').classList.toggle('gizli', acik);
        if (acik) {
          document.getElementById('tarla-ekle-menu').classList.add('gizli');
          b.kartKapat();
        }
      }
    });
    document.getElementById('olcum-buton').addEventListener('click', function () { olcum.ac('mesafe'); });
  }

  function cizimBagla(b) {
    TarlaCiz.baglan(HaritaYonetici.harita(), {
      acilisTiklamasiEngelle: function (acik) {
        b.hal.olcumAcik = acik;
        document.getElementById('secim-buton').classList.toggle('gizli', acik);
        if (acik) b.kartKapat();
      },
      tarlalarYenile: b.tarlalarYenile,
      toast: Arayuz.toastGoster
    });
  }

  // b = { hal, kartKapat, tarlalarYenile }
  return { bagla: function (b) { olcumBagla(b); cizimBagla(b); } };
})();
