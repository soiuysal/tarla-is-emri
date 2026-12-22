// tarla_isleri (yalniz yonetici): bir tarlaya ait TUM is emirleri (gecmis,
// iptal ve tamamlanmislar dahil). Alanlar "durum" eyleminin is emri beyaz
// listesiyle ayni (CLAUDE.md bolum 7.3): ayri bir serilestirici yazilmaz,
// yonetici tarih araligi sorgusu cok genis bir aralikla yeniden kullanilir.

function tarlaIsleriFiltrele_(isEmirleri, tarlaId) {
  if (!tarlaId) return [];
  return isEmirleri
    .filter(function (i) { return i.tarla_id === tarlaId; })
    .sort(function (a, b) {
      if (a.planlanan_tarih !== b.planlanan_tarih) return a.planlanan_tarih < b.planlanan_tarih ? 1 : -1;
      return a.is_id < b.is_id ? 1 : (a.is_id > b.is_id ? -1 : 0);
    });
}

// Yonetici tarla detayinda kadastro formu bos acilmasin diye Sheet'teki ada
// ve parsel de doner (bu eylem yalniz yoneticiye aciktir).
function tarlaKadastroBul_(baslik, satirlar, tarlaId) {
  var idIdx = baslik.indexOf('tarla_id');
  for (var i = 0; i < satirlar.length; i++) {
    if (satirlar[i][idIdx] !== tarlaId) continue;
    return { ada: String(satirlar[i][baslik.indexOf('ada')]), parsel: String(satirlar[i][baslik.indexOf('parsel')]) };
  }
  return null;
}

function eylemTarlaIsleri_(params, kimlik) {
  var tarlaId = String(params.tarla_id || '').trim();
  if (!tarlaId) return { ok: false, hata: 'tarla_gerekli' };
  var ayarlar = ayarlarOkuMap_(sablonSheetGetir_(SEKME.AYARLAR));
  var durum = eylemDurum_({ baslangic: '1900-01-01', bitis: '2999-12-31' }, kimlik, ayarlar);
  if (!durum || durum.ok === false) return { ok: false, hata: 'sunucu_hatasi' };
  var sheet = sablonSheetGetir_(SEKME.TARLALAR);
  var baslik = BASLIKLAR.Tarlalar;
  var sonSatir = sheet.getLastRow();
  var satirlar = sonSatir > 1 ? sheet.getRange(2, 1, sonSatir - 1, baslik.length).getValues() : [];
  return {
    ok: true,
    isler: tarlaIsleriFiltrele_(durum.is_emirleri || [], tarlaId),
    kadastro: tarlaKadastroBul_(baslik, satirlar, tarlaId),
    yonetici_okuma_kaynagi: yoneticiOkumaKaynagi_(ayarlar)
  };
}
