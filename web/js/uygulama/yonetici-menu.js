// Yoneticinin yan menu satirlari (docs/features/06-manager-app.md "Shell and menu").
// Yalniz yoneticide tembel yuklenir: index.html ve sw.js'te yoktur, boylece
// Finans satiri soforun telefonuna hic inmez (finans/test/gizlilik.test.mjs).
var YoneticiMenu = (function () {
  function kaydet(bag) {
    Kabuk.ekranEkle({ kod: '', baslik: 'Ana ekran', ikon: 'harita', sira: 0, kapKullan: false, ac: bag.ana.ac, kapat: bag.ana.kapat });
    Kabuk.ekranEkle({ kod: 'tarlalar', baslik: 'Tarlalarım', ikon: 'tarlalar', sira: 5, ac: bag.tarlalar });
    // Tarlalarim'daki "CKS hazirla" dugmesiyle acilir; menude satiri yok.
    Kabuk.ekranEkle({ kod: 'cks', baslik: 'ÇKS hazırla', ikon: 'tablo', sira: 6, ac: bag.cks, gorunur: function () { return false; } });
    Kabuk.ekranEkle({ kod: 'isler', baslik: 'İşler', ikon: 'isler', sira: 10, kapKullan: false, ac: bag.isler.ac, kapat: bag.isler.kapat });
    Kabuk.ekranEkle({ kod: 'soforler', baslik: 'Şoförler', ikon: 'ekip', grup: 'Ekip ve ekipman', sira: 20, ac: bag.soforler });
    Kabuk.ekranEkle({ kod: 'makineler', baslik: 'Makineler', ikon: 'traktor', grup: 'Ekip ve ekipman', sira: 30, ac: bag.makineler.ac, geri: bag.makineler.geri });
    Kabuk.ekranEkle({ kod: 'finans', baslik: 'Finans', ikon: 'para', grup: 'Para', sira: 40, href: 'finans.html' });
    Kabuk.ekranEkle({ kod: 'hava', baslik: 'Hava tahmini', ikon: 'hava', grup: 'Diğer', sira: 50, href: 'hava.html' });
    // Kayit veritabanindayken Sheet'in yerini bu ekran alir.
    Kabuk.ekranEkle({ kod: 'listeler', baslik: 'Ayarlar ve listeler', ikon: 'tablo', grup: 'Diğer', sira: 55, ac: bag.listeler, gorunur: function () { return bag.kayitVt(); } });
    Kabuk.ekranEkle({
      kod: 'sheet', baslik: "Sheet'i aç", ikon: 'tablo', grup: 'Diğer', sira: 60, yeniSekme: true,
      href: bag.sheetUrl, gorunur: function () { return !!bag.sheetUrl() && !bag.kayitVt(); }
    });
  }

  return { kaydet: kaydet };
})();
