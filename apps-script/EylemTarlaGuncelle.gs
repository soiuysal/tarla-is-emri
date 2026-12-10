// tarla_guncelle (yalniz yonetici): yonetici ekraninda cizilen tarlanin
// koy, mahsul, ada ve parsel bilgisini Tarlalar sekmesine yazar. Sahiplik,
// kira ve kira sahibi bilgisi Sheet'e YAZILMAZ (CLAUDE.md bolum 3).
// Yalniz kaynak = uygulama satirlari guncellenir: Mahsul Plani'ndan gelen
// satirlar bir sonraki iceri aktarmada zaten yeniden yazilir.

var TARLA_GUNCELLE_ALANLAR = { koy: 60, mahsul: 40, ada: 20, parsel: 20 };

// params: { tarla_id, koy?, mahsul?, ada?, parsel? } -> { ok, tarlaId, alanlar } | { ok: false, hata }
function tarlaGuncelleDogrula_(params) {
  var tarlaId = String(params.tarla_id == null ? '' : params.tarla_id).trim();
  if (!tarlaId) return { ok: false, hata: 'tarla_gerekli' };
  var alanlar = {};
  var anahtarlar = Object.keys(TARLA_GUNCELLE_ALANLAR);
  for (var i = 0; i < anahtarlar.length; i++) {
    var k = anahtarlar[i];
    if (params[k] === undefined || params[k] === null) continue;
    var deger = String(params[k]).trim();
    if (deger.length > TARLA_GUNCELLE_ALANLAR[k]) return { ok: false, hata: 'alan_gecersiz' };
    alanlar[k] = deger;
  }
  if (!Object.keys(alanlar).length) return { ok: false, hata: 'degisiklik_yok' };
  return { ok: true, tarlaId: tarlaId, alanlar: alanlar };
}

// satir: Tarlalar satiri (baslik sirasinda). Kopyasi doner, girdi degismez.
function tarlaGuncelleUygula_(baslik, satir, alanlar) {
  var kaynak = String(satir[baslik.indexOf('kaynak')] || '').trim();
  if (kaynak !== TARLA_KAYNAK_UYGULAMA) return { ok: false, hata: 'tarla_kaynakli' };
  var yeni = satir.slice();
  Object.keys(alanlar).forEach(function (k) { yeni[baslik.indexOf(k)] = alanlar[k]; });
  return { ok: true, satir: yeni };
}

// yaziEylemi_ kilidi altinda cagrilir.
function tarlaGuncelleIsle_(params, kimlik) {
  var dogru = tarlaGuncelleDogrula_(params);
  if (!dogru.ok) return { ok: false, hata: dogru.hata };

  var sheet = sablonSheetGetir_(SEKME.TARLALAR);
  var baslik = BASLIKLAR.Tarlalar;
  var sonSatir = sheet.getLastRow();
  var veri = sonSatir > 1 ? sheet.getRange(2, 1, sonSatir - 1, baslik.length).getValues() : [];
  var idIdx = baslik.indexOf('tarla_id');
  for (var i = 0; i < veri.length; i++) {
    if (veri[i][idIdx] !== dogru.tarlaId) continue;
    var sonuc = tarlaGuncelleUygula_(baslik, veri[i], dogru.alanlar);
    if (!sonuc.ok) return { ok: false, hata: sonuc.hata };
    sheet.getRange(i + 2, 1, 1, baslik.length).setValues([sonuc.satir]);
    if (dogru.alanlar.mahsul) cizilenTarlaMahsuluKaydet_(baslik, sonuc.satir);
    kayitEkle_(dogru.tarlaId, kimlik.ad, 'tarla_guncelle', '', '', Object.keys(dogru.alanlar).join(','), params.istemci_islem_id);
    return { ok: true, tarla_id: dogru.tarlaId };
  }
  return { ok: false, hata: 'tarla_bulunamadi' };
}

// Veritabani ulasilamazsa Sheet kaydi gecerli kalir; kaydi olmayan tarlayi
// gunluk guncelleme degistirmez.
function cizilenTarlaMahsuluKaydet_(baslik, satir) {
  try {
    var gun = Utilities.formatDate(new Date(), 'Europe/Istanbul', 'yyyy-MM-dd');
    var sezon = Number(gun.slice(0, 4)) + (Number(gun.slice(5, 7)) >= 9 ? 1 : 0);
    veritabaniIstegi_('rpc/mahsul_ice_aktar', { p_sezon: sezon, p_satirlar: mahsulAktarimSatirlari_(baslik, [satir], true) });
  } catch (err) {
    console.error(err.message);
  }
}
