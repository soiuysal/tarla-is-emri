// Kullanicilar kapisinin eylemleri: sofor girisi, ayarlar, sofor yonetimi
// (docs/features/01-platform-api.md, 05-driver-app.md). Giris eylemleri
// kimliksizdir (token istemez). Tablo istek aninda kurulur.
function kullaniciEylemleri_() {
  var S = ['sofor'], Y = ['yonetici'];
  return {
    sofor_profilleri: { roller: [], kimliksiz: true, yontem: 'GET', yazar: false, isle: function () { return eylemSoforProfilleri_(); } },
    sofor_girisi: { roller: [], kimliksiz: true, yontem: 'POST', yazar: false, isle: function (p) { return eylemSoforGirisi_(p); } },
    ayarlarim: { roller: S, yontem: 'GET', yazar: false, isle: function (p) { return eylemAyarlarim_(p); } },
    ayar_telefon: { roller: S, yontem: 'POST', yazar: true, isle: ayarTelefonIsle_ },
    ayar_foto: { roller: S, yontem: 'POST', yazar: true, isle: ayarFotoIsle_ },
    ayar_kod: { roller: S, yontem: 'POST', yazar: true, isle: ayarKodIsle_ },
    sofor_listesi: { roller: Y, yontem: 'GET', yazar: false, isle: function () { return eylemSoforListesi_(); } },
    sofor_kod_yenile: { roller: Y, yontem: 'POST', yazar: true, isle: soforKodYenileIsle_ },
    sofor_ekle: { roller: Y, yontem: 'POST', yazar: true, isle: soforEkleIsle_ },
    sofor_guncelle: { roller: Y, yontem: 'POST', yazar: true, isle: soforGuncelleIsle_ },
    oturum_koprusu: { roller: ['sofor', 'yonetici'], yontem: 'POST', yazar: false, isle: oturumKoprusuIsle_ }
  };
}
