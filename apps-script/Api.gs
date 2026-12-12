// Web App giris noktasi (CLAUDE.md bolum 4 ve 7). Yayinlanirken:
// "Execute as: Me", "Who has access: Anyone".

var EYLEM_ROLLER = {
  tarlalar: ['sofor', 'yonetici'],
  durum: ['sofor', 'yonetici'],
  basla: ['sofor'],
  yarim: ['sofor'],
  tamamla: ['sofor'],
  geri_al: ['sofor', 'yonetici'],
  not_ekle: ['sofor'],
  is_makine: ['sofor'],
  saat_gir: ['sofor'],
  sofor_makineler: ['sofor'],
  konum: ['sofor'],
  ayarlarim: ['sofor'],
  ayar_telefon: ['sofor'],
  ayar_foto: ['sofor'],
  ayar_kod: ['sofor'],
  sofor_listesi: ['yonetici'],
  sofor_kod_yenile: ['yonetici'],
  sofor_ekle: ['yonetici'],
  sofor_guncelle: ['yonetici'],
  ozet: ['yonetici'],
  gecmis: ['yonetici'],
  tarla_ekle: ['yonetici'],
  tarla_guncelle: ['yonetici'],
  tarla_duzenle: ['yonetici'],
  mahsul_yenile: ['yonetici'],
  tarla_isleri: ['yonetici'],
  is_secenekleri: ['yonetici'],
  is_olustur: ['yonetici'],
  is_iptal: ['yonetici'],
  is_guncelle: ['yonetici'],
  is_isaretle: ['yonetici'],
  makine_listesi: ['yonetici'],
  bakim_ozet: ['yonetici'],
  makine_detay: ['yonetici'],
  bakim_anlatim: ['sofor', 'yonetici'],
  bakim_resim: ['sofor', 'yonetici'],
  makine_kaydet: ['yonetici'],
  makine_foto: ['yonetici'],
  makine_ruhsat: ['yonetici'],
  makine_kilavuz: ['yonetici'],
  servis_kaydet: ['yonetici'],
  saat_ekle: ['yonetici'],
  saat_gecersiz: ['yonetici'],
  bakim_plani_kaydet: ['yonetici'],
  bakim_kaydi_ekle: ['sofor', 'yonetici'],
  bakim_kaydi_gecersiz: ['yonetici']
};

var EYLEM_YONTEM = {
  tarlalar: 'GET', durum: 'GET', ozet: 'GET', gecmis: 'GET', tarla_isleri: 'GET', is_secenekleri: 'GET',
  is_olustur: 'POST', is_iptal: 'POST', is_guncelle: 'POST', is_isaretle: 'POST',
  basla: 'POST', yarim: 'POST', tamamla: 'POST', geri_al: 'POST', not_ekle: 'POST', is_makine: 'POST', saat_gir: 'POST', konum: 'POST',
  tarla_ekle: 'POST', tarla_guncelle: 'POST', tarla_duzenle: 'POST', mahsul_yenile: 'POST',
  sofor_makineler: 'GET',
  sofor_profilleri: 'GET', sofor_girisi: 'POST',
  ayarlarim: 'GET', ayar_telefon: 'POST', ayar_foto: 'POST', ayar_kod: 'POST',
  sofor_listesi: 'GET', sofor_kod_yenile: 'POST', sofor_ekle: 'POST', sofor_guncelle: 'POST',
  makine_listesi: 'GET', bakim_ozet: 'GET', makine_detay: 'GET', bakim_anlatim: 'GET', bakim_resim: 'GET',
  makine_kaydet: 'POST', makine_foto: 'POST', makine_ruhsat: 'POST', makine_kilavuz: 'POST', servis_kaydet: 'POST', saat_ekle: 'POST', saat_gecersiz: 'POST',
  bakim_plani_kaydet: 'POST', bakim_kaydi_ekle: 'POST', bakim_kaydi_gecersiz: 'POST'
};

function doGet(e) {
  return istekIsle_(e, 'GET');
}

function doPost(e) {
  return istekIsle_(e, 'POST');
}

function istekIsle_(e, yontem) {
  try {
    var params;
    if (yontem === 'GET') {
      params = e.parameter;
    } else {
      params = JSON.parse(e.postData.contents);
    }

    var action = params.action;

    if (action === 'sofor_profilleri' || action === 'sofor_girisi') {
      if (EYLEM_YONTEM[action] !== yontem) return jsonYanit_({ ok: false, hata: 'yontem_hatali' });
      var s = action === 'sofor_profilleri' ? eylemSoforProfilleri_() : eylemSoforGirisi_(params);
      return jsonYanit_(s);
    }

    var kimlik = tokenDogrula_(params.token);
    if (!kimlik) return jsonYanit_({ ok: false, hata: 'yetkisiz' });

    if (!EYLEM_ROLLER[action]) return jsonYanit_({ ok: false, hata: 'bilinmeyen_eylem' });
    if (EYLEM_YONTEM[action] !== yontem) return jsonYanit_({ ok: false, hata: 'yontem_hatali' });
    if (EYLEM_ROLLER[action].indexOf(kimlik.rol) === -1) return jsonYanit_({ ok: false, hata: 'yetkisiz' });
    sekmeGenislikleriniGarantile_(); // yeni sutunlu yayindan sonra dar sekme okumayi bozmasin

    var sonuc;
    switch (action) {
      case 'tarlalar': sonuc = eylemTarlalar_(kimlik); break;
      case 'durum': sonuc = eylemDurum_(params, kimlik); break;
      case 'ozet': sonuc = eylemOzet_(params, kimlik); break;
      case 'gecmis': sonuc = eylemGecmis_(params, kimlik); break;
      case 'tarla_isleri': sonuc = eylemTarlaIsleri_(params, kimlik); break;
      case 'is_secenekleri': sonuc = eylemIsSecenekleri_(); break;
      case 'ayarlarim': sonuc = eylemAyarlarim_(params); break;
      case 'sofor_makineler': sonuc = eylemSoforMakineler_(); break;
      case 'sofor_listesi': sonuc = eylemSoforListesi_(); break;
      case 'makine_listesi': sonuc = eylemMakineListesi_(); break;
      case 'bakim_ozet': sonuc = eylemBakimOzet_(); break;
      case 'makine_detay': sonuc = eylemMakineDetay_(params); break;
      case 'bakim_anlatim': sonuc = eylemBakimAnlatim_(params); break;
      case 'bakim_resim': sonuc = eylemBakimResim_(params); break;
      default: sonuc = yaziEylemi_(action, params, kimlik);
    }
    return jsonYanit_(sonuc);
  } catch (err) {
    Logger.log('API hatasi: ' + err.message); // token/parametre degerleri loglanmaz
    return jsonYanit_({ ok: false, hata: 'sunucu_hatasi' });
  }
}

function jsonYanit_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
