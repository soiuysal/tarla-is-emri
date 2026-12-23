// Makineler kapisinin eylemleri (docs/features/12-machinery.md). Tablo istek
// aninda kurulur; Api.gs eylemTablosu_ birlestirir (kapi mimarisi).
function makineEylemleri_() {
  var S = ['sofor'], Y = ['yonetici'], SY = ['sofor', 'yonetici'];
  return {
    is_makine: { roller: S, yontem: 'POST', yazar: true, isle: isMakineIsle_ },
    saat_gir: { roller: S, yontem: 'POST', yazar: true, isle: saatGirIsle_ },
    sofor_makineler: { roller: S, yontem: 'GET', yazar: false, isle: function () { return eylemSoforMakineler_(); } },
    makine_listesi: { roller: Y, yontem: 'GET', yazar: false, isle: function () { return eylemMakineListesi_(); } },
    bakim_ozet: { roller: Y, yontem: 'GET', yazar: false, isle: function () { return eylemBakimOzet_(); } },
    makine_fotolari: { roller: Y, yontem: 'GET', yazar: false, isle: function () { return eylemMakineFotolari_(); } },
    makine_detay: { roller: Y, yontem: 'GET', yazar: false, isle: function (p) { return eylemMakineDetay_(p); } },
    bakim_anlatim: { roller: SY, yontem: 'GET', yazar: false, isle: function (p) { return eylemBakimAnlatim_(p); } },
    bakim_resim: { roller: SY, yontem: 'GET', yazar: false, isle: function (p) { return eylemBakimResim_(p); } },
    makine_kaydet: { roller: Y, yontem: 'POST', yazar: true, isle: makineKaydetIsle_ },
    makine_foto: { roller: Y, yontem: 'POST', yazar: true, isle: makineFotoIsle_ },
    makine_ruhsat: { roller: Y, yontem: 'POST', yazar: true, isle: makineRuhsatIsle_ },
    makine_kilavuz: { roller: Y, yontem: 'POST', yazar: true, isle: makineKilavuzIsle_ },
    servis_kaydet: { roller: Y, yontem: 'POST', yazar: true, isle: servisKaydetIsle_ },
    saat_ekle: { roller: Y, yontem: 'POST', yazar: true, isle: saatEkleIsle_ },
    saat_gecersiz: { roller: Y, yontem: 'POST', yazar: true, isle: saatGecersizIsle_ },
    bakim_plani_kaydet: { roller: Y, yontem: 'POST', yazar: true, isle: bakimPlaniKaydetIsle_ },
    bakim_kaydi_ekle: { roller: SY, yontem: 'POST', yazar: true, isle: bakimKaydiEkleIsle_ },
    bakim_kaydi_gecersiz: { roller: Y, yontem: 'POST', yazar: true, isle: bakimKaydiGecersizIsle_ }
  };
}
