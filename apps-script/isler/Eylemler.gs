// Isler kapisinin eylemleri (docs/features/04-work-orders.md). Tablo istek
// aninda kurulur; Api.gs eylemTablosu_ birlestirir (kapi mimarisi).
function isEylemleri_() {
  var S = ['sofor'], Y = ['yonetici'], SY = ['sofor', 'yonetici'];
  return {
    durum: { roller: SY, yontem: 'GET', yazar: false, isle: eylemDurum_ },
    ozet: { roller: Y, yontem: 'GET', yazar: false, isle: eylemOzet_ },
    gecmis: { roller: Y, yontem: 'GET', yazar: false, isle: eylemGecmis_ },
    tarla_isleri: { roller: Y, yontem: 'GET', yazar: false, isle: eylemTarlaIsleri_ },
    is_secenekleri: { roller: Y, yontem: 'GET', yazar: false, isle: function () { return eylemIsSecenekleri_(); } },
    basla: { roller: S, yontem: 'POST', yazar: true, isle: baslaIsle_ },
    yarim: { roller: S, yontem: 'POST', yazar: true, isle: yarimIsle_ },
    tamamla: { roller: S, yontem: 'POST', yazar: true, isle: tamamlaIsle_ },
    geri_al: { roller: SY, yontem: 'POST', yazar: true, isle: geriAlIsle_ },
    not_ekle: { roller: S, yontem: 'POST', yazar: true, isle: notEkleIsle_ },
    is_olustur: { roller: Y, yontem: 'POST', yazar: true, isle: isOlusturIsle_ },
    is_iptal: { roller: Y, yontem: 'POST', yazar: true, isle: isIptalIsle_ },
    is_guncelle: { roller: Y, yontem: 'POST', yazar: true, isle: isGuncelleIsle_ },
    is_isaretle: { roller: Y, yontem: 'POST', yazar: true, isle: isIsaretleIsle_ }
  };
}
