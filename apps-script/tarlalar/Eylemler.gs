// Tarlalar kapisinin eylemleri (docs/features/03-fields.md). Tablo istek aninda
// kurulur; Api.gs eylemTablosu_ birlestirir (kapi mimarisi).
function tarlaEylemleri_() {
  var Y = ['yonetici'];
  return {
    tarlalar: { roller: ['sofor', 'yonetici'], yontem: 'GET', yazar: false, isle: function (p, k) { return eylemTarlalar_(k); } },
    tarla_ekle: { roller: Y, yontem: 'POST', yazar: true, isle: tarlaEkleIsle_ },
    tarla_guncelle: { roller: Y, yontem: 'POST', yazar: true, isle: tarlaGuncelleIsle_ },
    tarla_duzenle: { roller: Y, yontem: 'POST', yazar: true, isle: tarlaDuzenleIsle_ },
    mahsul_yenile: { roller: Y, yontem: 'POST', yazar: true, isle: function (p) { return mahsulYenileIsle_(p); } }
  };
}
