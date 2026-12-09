// tarla_duzenle (yalniz yonetici): tarlanin adini ve/veya sinirini degistirir.
// Sinir degisince alan ve merkez sunucuda hesaplanir; is emirleri de guncellenir.

// params: { tarla_id, ad?, geometri? }; satirlar: Tarlalar veri satirlari.
// -> { ok: true, tarlaId, sira, ad, halka } | { ok: false, hata }
function tarlaDuzenleDogrula_(params, baslik, satirlar) {
  var tarlaId = String(params.tarla_id == null ? '' : params.tarla_id).trim();
  if (!tarlaId) return { ok: false, hata: 'tarla_gerekli' };
  var sira = -1;
  satirlar.forEach(function (r, i) { if (r[baslik.indexOf('tarla_id')] === tarlaId) sira = i; });
  if (sira === -1) return { ok: false, hata: 'tarla_bulunamadi' };

  var adVar = params.ad !== undefined && params.ad !== null;
  var geoVar = params.geometri !== undefined && params.geometri !== null;
  if (!adVar && !geoVar) return { ok: false, hata: 'degisiklik_yok' };

  var ad = null;
  if (adVar) {
    ad = String(params.ad).trim();
    if (!ad) return { ok: false, hata: 'ad_gerekli' };
    if (ad.length > TARLA_AD_EN_COK) return { ok: false, hata: 'ad_gecersiz' };
    var anahtar = tarlaAdiAnahtari_(ad);
    var cakisan = satirlar.some(function (r, i) {
      return i !== sira && tarlaAdiAnahtari_(r[baslik.indexOf('ad')]) === anahtar;
    });
    if (cakisan) return { ok: false, hata: 'ad_mevcut' };
  }

  var halka = null;
  if (geoVar) {
    var g = geometriDogrula_(params.geometri);
    if (!g.ok) return { ok: false, hata: g.hata };
    halka = g.halka;
  }
  return { ok: true, tarlaId: tarlaId, sira: sira, ad: ad, halka: halka };
}

// Tarlalar satirinin guncel kopyasi; girdi degismez.
function tarlaDuzenleUygula_(baslik, satir, dogru) {
  var yeni = satir.slice();
  function i(k) { return baslik.indexOf(k); }
  var kaynak = String(yeni[i('kaynak')] || '').trim();

  if (dogru.ad !== null && dogru.ad !== yeni[i('ad')]) {
    // Ice aktarma tarlayi kaynak dosyadaki adindan tanimaya devam etsin.
    if (kaynak !== TARLA_KAYNAK_UYGULAMA && !yeni[i('kaynak_ad')]) yeni[i('kaynak_ad')] = satir[i('ad')];
    yeni[i('ad')] = dogru.ad;
  }
  if (dogru.halka) {
    var merkez = geometriMerkez_(dogru.halka);
    var enlem = Math.round(merkez.enlem * 1e7) / 1e7;
    var boylam = Math.round(merkez.boylam * 1e7) / 1e7;
    // Elle girilmis yol tarifi (or. tarla giris noktasi) korunur.
    var otomatik = !satir[i('yol_tarifi_url')] ||
      satir[i('yol_tarifi_url')] === yolTarifiUret_(satir[i('merkez_enlem')], satir[i('merkez_boylam')]);
    yeni[i('geometri')] = JSON.stringify(geometriGeoJson_(dogru.halka));
    yeni[i('merkez_enlem')] = enlem;
    yeni[i('merkez_boylam')] = boylam;
    yeni[i('alan_da')] = yuvarla1_(geometriAlanM2_(dogru.halka) / 1000);
    if (otomatik) yeni[i('yol_tarifi_url')] = yolTarifiUret_(enlem, boylam);
    if (kaynak !== TARLA_KAYNAK_UYGULAMA) yeni[i('kaynak')] = TARLA_KAYNAK_SINIR;
  }
  return yeni;
}

// yaziEylemi_ kilidi altinda cagrilir.
function tarlaDuzenleIsle_(params, kimlik) {
  if (!params.istemci_islem_id) return { ok: false, hata: 'islem_id_gerekli' };
  var sheet = sablonSheetGetir_(SEKME.TARLALAR);
  var baslik = BASLIKLAR.Tarlalar;
  yeniSutunlariGarantile_();
  tarlalarKaynakBasliginiGarantile_(sheet);
  var satirlar = sayfaSatirlari_(sheet, baslik.length);
  var dogru = tarlaDuzenleDogrula_(params, baslik, satirlar);
  if (!dogru.ok) return { ok: false, hata: dogru.hata };

  isEmriKodlariniDoldur_(); // ad degismeden once
  var yeni = tarlaDuzenleUygula_(baslik, satirlar[dogru.sira], dogru);
  sheet.getRange(dogru.sira + 2, 1, 1, baslik.length).setValues([yeni]);
  SpreadsheetApp.flush(); // acilir liste yeni adi gorsun

  var alanDa = Number(yeni[baslik.indexOf('alan_da')]) || 0;
  var guncellenen = isEmirleriniGuncelle_(dogru.tarlaId, {
    ad: yeni[baslik.indexOf('ad')], alanDa: dogru.halka ? alanDa : null
  });
  var ozet = [dogru.ad !== null ? 'ad: ' + dogru.ad : '', dogru.halka ? 'sinir: ' + alanDa + ' da' : '']
    .filter(Boolean).join(', ');
  kayitEkle_(dogru.tarlaId, kimlik.ad, 'tarla_duzenle', '', '', ozet, params.istemci_islem_id);
  return { ok: true, tarla_id: dogru.tarlaId, alan_da: alanDa, guncellenen_is: guncellenen };
}
