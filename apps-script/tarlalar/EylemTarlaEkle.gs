// tarla_ekle (yalniz yonetici): yonetici ekraninda cizilen yeni tarlayi
// Tarlalar sekmesine yazar (CLAUDE.md bolum 7.2; tasarim: docs/superpowers/
// specs/2026-12-06-yonetici-tarla-yonetimi-design.md bolum 5.2).
// Alan ve merkez istemciden ALINMAZ, geometriden sunucuda hesaplanir.

var TARLA_AD_EN_COK = 80;
var TARLA_KOY_EN_COK = 60;
var TARLA_MAHSUL_EN_COK = 40;

// 'T001'.. listesinden bir sonraki id (en buyuk numara + 1).
function siradakiTarlaId_(idListesi) {
  var enBuyuk = 0;
  idListesi.forEach(function (id) {
    var m = String(id).match(/^T(\d+)$/);
    if (m) enBuyuk = Math.max(enBuyuk, parseInt(m[1], 10));
  });
  var no = enBuyuk + 1;
  return 'T' + (no < 1000 ? ('000' + no).slice(-3) : String(no));
}

// params: { ad, koy?, mahsul?, geometri }; mevcutAdlar: Tarlalar'daki tum adlar.
// -> { ok: true, ad, koy, mahsul, halka } | { ok: false, hata }
function tarlaEkleDogrula_(params, mevcutAdlar) {
  var ad = String(params.ad == null ? '' : params.ad).trim();
  if (!ad) return { ok: false, hata: 'ad_gerekli' };
  if (ad.length > TARLA_AD_EN_COK) return { ok: false, hata: 'ad_gecersiz' };
  var anahtar = tarlaAdiAnahtari_(ad);
  for (var i = 0; i < mevcutAdlar.length; i++) {
    if (tarlaAdiAnahtari_(mevcutAdlar[i]) === anahtar) return { ok: false, hata: 'ad_mevcut' };
  }
  var koy = String(params.koy == null ? '' : params.koy).trim();
  var mahsul = String(params.mahsul == null ? '' : params.mahsul).trim();
  if (koy.length > TARLA_KOY_EN_COK || mahsul.length > TARLA_MAHSUL_EN_COK) return { ok: false, hata: 'alan_gecersiz' };

  var g = geometriDogrula_(params.geometri);
  if (!g.ok) return { ok: false, hata: g.hata };
  return { ok: true, ad: ad, koy: koy, mahsul: mahsul, halka: g.halka };
}

// Tarlalar sekmesi satiri (baslik sirasina gore). ada/parsel/ic_not bos birakilir.
function tarlaSatiriOlustur_(baslik, tarlaId, dogru) {
  var satir = new Array(baslik.length).fill('');
  var merkez = geometriMerkez_(dogru.halka);
  var enlem = Math.round(merkez.enlem * 1e7) / 1e7;
  var boylam = Math.round(merkez.boylam * 1e7) / 1e7;
  satir[baslik.indexOf('tarla_id')] = tarlaId;
  satir[baslik.indexOf('ad')] = dogru.ad;
  satir[baslik.indexOf('mahsul')] = dogru.mahsul;
  satir[baslik.indexOf('koy')] = dogru.koy;
  satir[baslik.indexOf('alan_da')] = yuvarla1_(geometriAlanM2_(dogru.halka) / 1000);
  satir[baslik.indexOf('merkez_enlem')] = enlem;
  satir[baslik.indexOf('merkez_boylam')] = boylam;
  satir[baslik.indexOf('yol_tarifi_url')] = yolTarifiUret_(enlem, boylam);
  satir[baslik.indexOf('geometri')] = JSON.stringify(geometriGeoJson_(dogru.halka));
  satir[baslik.indexOf('aktif')] = 'Evet';
  satir[baslik.indexOf('kaynak')] = TARLA_KAYNAK_UYGULAMA;
  return satir;
}

// Ayni istemci_islem_id daha once islendiyse onceki sonuc (Kayitlar'dan).
// Kayitlar satiri: is_id kolonunda tarla_id, deger kolonunda ad tutulur.
function tarlaEkleOncekiSonuc_(islemId) {
  var sheet = sablonSheetGetir_(SEKME.KAYITLAR);
  var baslik = BASLIKLAR.Kayitlar;
  var sonSatir = sheet.getLastRow();
  if (sonSatir < 2) return null;
  var veri = sheet.getRange(2, 1, sonSatir - 1, baslik.length).getValues();
  for (var i = 0; i < veri.length; i++) {
    if (veri[i][baslik.indexOf('istemci_islem_id')] === islemId) {
      return { tarlaId: veri[i][baslik.indexOf('is_id')] };
    }
  }
  return null;
}

// yaziEylemi_ kilidi altinda cagrilir.
function tarlaEkleIsle_(params, kimlik) {
  var islemId = params.istemci_islem_id;
  if (!islemId) return { ok: false, hata: 'islem_id_gerekli' };

  var sheet = sablonSheetGetir_(SEKME.TARLALAR);
  tarlalarKaynakBasliginiGarantile_(sheet);
  var baslik = BASLIKLAR.Tarlalar;
  var sonSatir = sheet.getLastRow();
  var veri = sonSatir > 1 ? sheet.getRange(2, 1, sonSatir - 1, baslik.length).getValues() : [];

  var onceki = tarlaEkleOncekiSonuc_(islemId);
  if (onceki) {
    var alan = null;
    veri.forEach(function (r) {
      if (r[baslik.indexOf('tarla_id')] === onceki.tarlaId) alan = r[baslik.indexOf('alan_da')];
    });
    return { ok: true, tekrar: true, tarla_id: onceki.tarlaId, alan_da: alan };
  }

  var adlar = veri.map(function (r) { return r[baslik.indexOf('ad')]; });
  var idler = veri.map(function (r) { return r[baslik.indexOf('tarla_id')]; });
  var dogru = tarlaEkleDogrula_(params, adlar);
  if (!dogru.ok) return { ok: false, hata: dogru.hata };

  var tarlaId = siradakiTarlaId_(idler);
  var satir = tarlaSatiriOlustur_(baslik, tarlaId, dogru);
  sheet.appendRow(satir);
  kayitEkle_(tarlaId, kimlik.ad, 'tarla_ekle', '', '', dogru.ad, islemId);
  return { ok: true, tarla_id: tarlaId, alan_da: satir[baslik.indexOf('alan_da')] };
}
