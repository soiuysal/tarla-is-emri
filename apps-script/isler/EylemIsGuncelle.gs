// is_guncelle ve is_iptal (yalniz yonetici): bir ya da birden fazla is emrini
// degistirir / iptal eder. Yalniz henuz baslanmamis isler etkilenir. Birlikte
// acilan isler Kayitlar'daki ortak is_olustur islem kimligiyle taninir.

// Yalniz gonderilen alanlar degisir.
// params: { planlanan_tarih?, bitis_tarihi?, alt_tur?, girdiler?, plan_notu?, su_lt_da? }
// girdiAdlari: kullanilabilecek girdi adlari (aktifler + islerde olanlar).
// -> { ok: true, degisiklik } | { ok: false, hata }
function isGuncelleDogrula_(params, girdiAdlari) {
  var d = {};
  function var_(ad) { return params[ad] !== undefined && params[ad] !== null; }

  if (var_('planlanan_tarih')) {
    d.tarih = String(params.planlanan_tarih);
    if (!gecerliGun_(d.tarih)) return { ok: false, hata: 'tarih_gecersiz' };
  }
  if (var_('bitis_tarihi')) {
    d.bitis = String(params.bitis_tarihi);
    if (d.bitis && !gecerliGun_(d.bitis)) return { ok: false, hata: 'bitis_gecersiz' };
  }
  if (var_('alt_tur')) {
    d.altTur = String(params.alt_tur).trim();
    if (d.altTur.length > IS_ALT_TUR_EN_COK) return { ok: false, hata: 'metin_uzun' };
  }
  if (var_('plan_notu')) {
    d.not = String(params.plan_notu).trim();
    if (d.not.length > IS_NOTU_EN_COK) return { ok: false, hata: 'metin_uzun' };
  }
  if (var_('su_lt_da')) {
    var su = suDegeri_(params.su_lt_da);
    if (!su.ok) return { ok: false, hata: 'su_gecersiz' };
    d.su = su.deger;
  }
  if (var_('planli_makineler')) {
    var planli = planliMakineDogrula_(params.planli_makineler);
    if (!planli.ok) return planli;
    d.makineler = planli.metin;
  }
  if (var_('girdiler')) {
    var girdiler = Array.isArray(params.girdiler) ? params.girdiler : null;
    if (!girdiler || girdiler.length > 3) return { ok: false, hata: 'girdi_fazla' };
    d.girdiler = [];
    for (var i = 0; i < girdiler.length; i++) {
      var g = girdiler[i] || {};
      if (girdiAdlari.indexOf(g.ad) === -1) return { ok: false, hata: 'girdi_gecersiz' };
      var doz = '';
      if (g.doz !== '' && g.doz !== undefined && g.doz !== null) {
        doz = Number(g.doz);
        if (!isFinite(doz) || doz < 0) return { ok: false, hata: 'doz_gecersiz' };
      }
      d.girdiler.push({ ad: g.ad, doz: doz });
    }
  }
  if (!Object.keys(d).length) return { ok: false, hata: 'degisiklik_yok' };
  return { ok: true, degisiklik: d };
}

// Bir satirda yazilacak hucreler. mevcutBas / mevcutBit: 'yyyy-MM-dd' ya da ''.
// tarihDegeri: 'yyyy-MM-dd' -> hucre degeri. Dozu bos birakilan girdi isin
// kendi dozunu korur; is o girdiyi ilk kez aliyorsa mahsulun hazir dozunu alir.
// -> { ok: true, hucreler } | { ok: false, hata }
function isEmriHucreleri_(baslik, satir, d, mevcutBas, mevcutBit, mahsul, bilgiler, tarihDegeri) {
  var h = {};
  if (d.tarih !== undefined || d.bitis !== undefined) {
    var bas = d.tarih !== undefined ? d.tarih : mevcutBas;
    var bit = d.bitis !== undefined ? d.bitis : mevcutBit;
    if (d.bitis && d.bitis < bas) return { ok: false, hata: 'bitis_gecersiz' };
    if (d.tarih !== undefined) h.planlanan_tarih = tarihDegeri(bas);
    h.bitis_tarihi = bit && bit > bas ? tarihDegeri(bit) : '';
  }
  if (d.altTur !== undefined) h.alt_tur = duzMetin_(d.altTur);
  if (d.not !== undefined) h.plan_notu = duzMetin_(d.not);
  if (d.makineler !== undefined) h.planli_makineler = d.makineler;
  if (d.su !== undefined && satir[baslik.indexOf('is_turu')] === SU_IS_TURU) h.su_lt_da = d.su;
  if (d.girdiler !== undefined) {
    var eskiDoz = {};
    [1, 2, 3].forEach(function (n) {
      var ad = satir[baslik.indexOf('girdi_' + n)];
      if (ad) eskiDoz[ad] = satir[baslik.indexOf('doz_' + n)];
    });
    [1, 2, 3].forEach(function (n) {
      var g = d.girdiler[n - 1];
      var doz = '';
      if (g) {
        doz = g.doz;
        if (doz === '' && eskiDoz[g.ad] !== undefined) doz = eskiDoz[g.ad];
        if (doz === '') {
          var kolon = mahsulDozKolonu_(mahsul);
          var varsayilan = kolon && bilgiler[g.ad] ? bilgiler[g.ad][kolon] : '';
          doz = varsayilan === null || varsayilan === undefined ? '' : varsayilan;
        }
      }
      h['girdi_' + n] = g ? g.ad : '';
      h['doz_' + n] = doz;
    });
  }
  return { ok: true, hucreler: h };
}

// params.is_idler (ya da tek is_id) -> { ok, satirlar: [{ satirNo, veri, isId }] }
function isEmirleriniSec_(params) {
  var idler = Array.isArray(params.is_idler) ? params.is_idler : (params.is_id ? [params.is_id] : []);
  if (!idler.length) return { ok: false, hata: 'is_gerekli' };
  if (idler.length > IS_OLUSTUR_EN_COK_TARLA) return { ok: false, hata: 'is_fazla' };
  var sheet = sablonSheetGetir_(SEKME.IS_EMIRLERI);
  var baslik = BASLIKLAR.Is_Emirleri;
  var tumu = sayfaSatirlari_(sheet, baslik.length);
  var yerler = {};
  tumu.forEach(function (r, i) { yerler[r[baslik.indexOf('is_id')]] = i; });
  var satirlar = [];
  for (var k = 0; k < idler.length; k++) {
    var sira = yerler[idler[k]];
    if (!idler[k] || sira === undefined) return { ok: false, hata: 'is_bulunamadi' };
    satirlar.push({ satirNo: sira + 2, veri: tumu[sira], isId: idler[k] });
  }
  return { ok: true, sheet: sheet, baslik: baslik, satirlar: satirlar };
}

function isBaslamamisMi_(baslik, satir) {
  return (satir[baslik.indexOf('durum')] || 'Yapılacak') === 'Yapılacak';
}

// yaziEylemi_ kilidi altinda.
function isGuncelleIsle_(params, kimlik) {
  if (!params.istemci_islem_id) return { ok: false, hata: 'islem_id_gerekli' };
  yeniSutunlariGarantile_();
  var secim = isEmirleriniSec_(params);
  if (!secim.ok) return secim;
  var sheet = secim.sheet, baslik = secim.baslik;
  var al = function (satir, ad) { return satir[baslik.indexOf(ad)]; };

  var isAdlari = []; // isin kendi urunleri: listeden kalksa da gecerli
  secim.satirlar.forEach(function (s) {
    [1, 2, 3].forEach(function (n) { if (al(s.veri, 'girdi_' + n)) isAdlari.push(al(s.veri, 'girdi_' + n)); });
  });
  var secenekler = isSecenekleriTaze_(params.girdiler, isAdlari);
  var bilgiler = {};
  secenekler.girdiler.forEach(function (g) { bilgiler[g.ad] = g; });
  var girdiAdlari = secenekler.girdiler.map(function (g) { return g.ad; }).concat(isAdlari);
  var dogru = isGuncelleDogrula_(params, girdiAdlari);
  if (!dogru.ok) return dogru;

  var tBaslik = BASLIKLAR.Tarlalar;
  var tarlalar = sayfaSatirlari_(sablonSheetGetir_(SEKME.TARLALAR), tBaslik.length);
  var adToId = tarlaAdToIdHaritasi_(tBaslik, tarlalar);
  var mahsuller = {};
  tarlalar.forEach(function (r) { mahsuller[r[tBaslik.indexOf('tarla_id')]] = r[tBaslik.indexOf('mahsul')]; });

  var tz = Session.getScriptTimeZone();
  // Ogle saati: Sheet ile betik saat dilimi farkli olsa da gun kaymaz.
  var tarihDegeri = function (gun) { return Utilities.parseDate(gun + ' 12:00', tz, 'yyyy-MM-dd HH:mm'); };

  // Once hepsi hesaplanir: biri gecersizse hicbiri yazilmaz.
  var yazilacak = [];
  var atlanan = 0;
  for (var i = 0; i < secim.satirlar.length; i++) {
    var s = secim.satirlar[i];
    if (!isBaslamamisMi_(baslik, s.veri)) { atlanan++; continue; }
    var sonuc = isEmriHucreleri_(baslik, s.veri, dogru.degisiklik,
      tarihStrYap_(al(s.veri, 'planlanan_tarih'), tz), tarihStrYap_(al(s.veri, 'bitis_tarihi'), tz),
      mahsuller[isEmriTarlaId_(baslik, s.veri, adToId)], bilgiler, tarihDegeri);
    if (!sonuc.ok) return sonuc;
    yazilacak.push({ satirNo: s.satirNo, isId: s.isId, hucreler: sonuc.hucreler });
  }

  var degisen = [['tarih', dogru.degisiklik.tarih !== undefined || dogru.degisiklik.bitis !== undefined],
    ['alt tür', dogru.degisiklik.altTur !== undefined], ['girdi', dogru.degisiklik.girdiler !== undefined],
    ['not', dogru.degisiklik.not !== undefined], ['su', dogru.degisiklik.su !== undefined],
    ['makine', dogru.degisiklik.makineler !== undefined]].filter(function (x) { return x[1]; }).map(function (x) { return x[0]; }).join(', ');

  // Yalniz degisen hucreler yazilir; satirdaki formuller korunur.
  yazilacak.forEach(function (y) {
    Object.keys(y.hucreler).forEach(function (kolon) {
      sheet.getRange(y.satirNo, baslik.indexOf(kolon) + 1).setValue(y.hucreler[kolon]);
    });
    if (dogru.degisiklik.girdiler !== undefined) toplamOzetGuncelle_(sheet, y.satirNo);
    sheet.getRange(y.satirNo, baslik.indexOf('son_guncelleme') + 1).setValue(new Date());
    kayitEkle_(y.isId, kimlik.ad, 'is_guncelle', '', '', degisen, params.istemci_islem_id);
  });
  return { ok: true, adet: yazilacak.length, atlanan: atlanan };
}

// Yalniz henuz baslanmamis is iptal edilir. yaziEylemi_ kilidi altinda.
function isIptalIsle_(params, kimlik) {
  var secim = isEmirleriniSec_(params);
  if (!secim.ok) return secim;
  var sheet = secim.sheet, baslik = secim.baslik;
  var uygun = secim.satirlar.filter(function (s) { return isBaslamamisMi_(baslik, s.veri); });
  if (!uygun.length) return { ok: false, hata: 'is_baslamis' };
  uygun.forEach(function (s) {
    sheet.getRange(s.satirNo, baslik.indexOf('durum') + 1).setValue('İptal');
    sheet.getRange(s.satirNo, baslik.indexOf('son_guncelleme') + 1).setValue(new Date());
    kayitEkle_(s.isId, kimlik.ad, 'is_iptal', 'Yapılacak', 'İptal', '', params.istemci_islem_id);
  });
  return { ok: true, adet: uygun.length, atlanan: secim.satirlar.length - uygun.length };
}

// is_id -> birlikte acildigi grubun kimligi (is_olustur islem kimligi).
function isGruplari_() {
  var baslik = BASLIKLAR.Kayitlar;
  var gruplar = {};
  aynaHamSatirlar_(SEKME.KAYITLAR).forEach(function (r) {
    if (r[baslik.indexOf('eylem')] !== 'is_olustur') return;
    gruplar[r[baslik.indexOf('is_id')]] = r[baslik.indexOf('istemci_islem_id')];
  });
  return gruplar;
}
