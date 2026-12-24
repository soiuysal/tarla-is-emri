// is_secenekleri, is_olustur (yalniz yonetici): yonetici ekranindan secilen
// tarlalara toplu is emri acma. Degistirme ve iptal: EylemIsGuncelle.gs.

var IS_OLUSTUR_EN_COK_TARLA = 200;
var IS_ALT_TUR_EN_COK = 60;
var IS_NOTU_EN_COK = 500;

// Acilir listeler: is turleri ve aktif girdiler (dozlar dekar basina). Elle tekrarlanan adda son satir
// gecerlidir (kopya ve EylemDurum.gs ile ayni); aktif suzgeci ondan sonra.
function isSecenekleri_(itBaslik, itSatirlar, gBaslik, gSatirlar) {
  function al(baslik, satir, ad) { return satir[baslik.indexOf(ad)]; }
  function sonSatirlar(baslik, satirlar, ad) {
    return aynaSonSatirKalir_(satirlar.map(function (r) { return { anahtar: String(al(baslik, r, ad)), veri: r }; }))
      .map(function (s) { return s.veri; });
  }
  return {
    is_turleri: sonSatirlar(itBaslik, itSatirlar, 'is_turu').filter(function (r) { return al(itBaslik, r, 'is_turu'); }).map(function (r) {
      return { is_turu: al(itBaslik, r, 'is_turu'), girdi_gerekir: al(itBaslik, r, 'girdi_gerekir') !== 'Hayır' };
    }),
    girdiler: sonSatirlar(gBaslik, gSatirlar, 'girdi_adi').filter(function (r) {
      return al(gBaslik, r, 'girdi_adi') && al(gBaslik, r, 'aktif') !== 'Hayır';
    }).map(function (r) {
      return {
        ad: al(gBaslik, r, 'girdi_adi'), kategori: al(gBaslik, r, 'kategori'), birim: al(gBaslik, r, 'birim'),
        doz_bugday: al(gBaslik, r, 'doz_bugday'), doz_aycicegi: al(gBaslik, r, 'doz_aycicegi'),
        doz_kanola: al(gBaslik, r, 'doz_kanola')
      };
    })
  };
}

// Hucreye formul olarak islenmesin.
function duzMetin_(deger) {
  var s = String(deger == null ? '' : deger).trim();
  return /^[=+]/.test(s) ? "'" + s : s;
}

// Dekara su: bos -> ''; virgul ya da nokta; 0 ya da daha buyuk sayi.
function suDegeri_(ham) {
  if (ham === '' || ham === null || ham === undefined) return { ok: true, deger: '' };
  var s = String(ham).trim().replace(',', '.');
  if (s === '') return { ok: true, deger: '' };
  var n = Number(s);
  return isFinite(n) && n >= 0 ? { ok: true, deger: n } : { ok: false };
}

// Sheet'teki su hucresi -> sayi ya da ''. Elle yazilan metin ("20,5") cevrilir;
// tarih ya da anlamsiz metin bos gider.
function suGoster_(hucre) {
  if (hucre instanceof Date || typeof hucre === 'boolean') return '';
  var su = suDegeri_(hucre);
  return su.ok ? su.deger : '';
}

// 'yyyy-MM-dd' ve takvimde var olan bir gun.
function gecerliGun_(gun) {
  var m = gun.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return !!m && new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).toISOString().slice(0, 10) === gun;
}

// secenekler: isSecenekleri_ ciktisi; satirlar: Tarlalar veri satirlari.
// -> { ok: true, tarih, isTuru, altTur, not, girdiler, tarlalar } | { ok: false, hata }
function isOlusturDogrula_(params, baslik, satirlar, secenekler) {
  var tarih = String(params.planlanan_tarih || '');
  if (!gecerliGun_(tarih)) return { ok: false, hata: 'tarih_gecersiz' };
  var bitis = String(params.bitis_tarihi || '');
  if (bitis && (!gecerliGun_(bitis) || bitis < tarih)) return { ok: false, hata: 'bitis_gecersiz' };
  if (bitis === tarih) bitis = '';
  var isTuru = String(params.is_turu || '');
  if (!secenekler.is_turleri.some(function (t) { return t.is_turu === isTuru; })) return { ok: false, hata: 'is_turu_gecersiz' };
  var altTur = String(params.alt_tur || '').trim();
  var not = String(params.plan_notu || '').trim();
  if (altTur.length > IS_ALT_TUR_EN_COK || not.length > IS_NOTU_EN_COK) return { ok: false, hata: 'metin_uzun' };
  if (isTuru === DIGER_IS_TURU && !altTur) return { ok: false, hata: 'alt_tur_gerekli' };
  var su = suDegeri_(params.su_lt_da);
  if (!su.ok) return { ok: false, hata: 'su_gecersiz' };

  var girdiler = Array.isArray(params.girdiler) ? params.girdiler : [];
  if (girdiler.length > 3) return { ok: false, hata: 'girdi_fazla' };
  var temizGirdiler = [];
  for (var i = 0; i < girdiler.length; i++) {
    var g = girdiler[i] || {};
    if (!secenekler.girdiler.some(function (x) { return x.ad === g.ad; })) return { ok: false, hata: 'girdi_gecersiz' };
    var doz = '';
    if (g.doz !== '' && g.doz !== undefined && g.doz !== null) {
      doz = Number(g.doz);
      if (!isFinite(doz) || doz < 0) return { ok: false, hata: 'doz_gecersiz' };
    }
    temizGirdiler.push({ ad: g.ad, doz: doz });
  }

  var idler = Array.isArray(params.tarla_idler) ? params.tarla_idler : [];
  if (!idler.length) return { ok: false, hata: 'tarla_gerekli' };
  if (idler.length > IS_OLUSTUR_EN_COK_TARLA) return { ok: false, hata: 'tarla_fazla' };
  var tarlalar = [];
  var gorulen = {};
  for (var j = 0; j < idler.length; j++) {
    var id = idler[j];
    if (gorulen[id]) continue;
    gorulen[id] = true;
    var satir = null;
    for (var k = 0; k < satirlar.length; k++) {
      if (satirlar[k][baslik.indexOf('tarla_id')] === id && satirlar[k][baslik.indexOf('aktif')] === 'Evet') { satir = satirlar[k]; break; }
    }
    if (!satir) return { ok: false, hata: 'tarla_bulunamadi' };
    tarlalar.push({
      id: id, ad: satir[baslik.indexOf('ad')], mahsul: satir[baslik.indexOf('mahsul')],
      alanDa: Number(satir[baslik.indexOf('alan_da')]) || 0
    });
  }
  return { ok: true, tarih: tarih, bitis: bitis, isTuru: isTuru, altTur: altTur, not: not, girdiler: temizGirdiler, tarlalar: tarlalar, su: su.deger };
}

// Tarla basina bir Is_Emirleri satiri. Dozu bos girdi, tarlanin mahsulune
// gore Girdiler'deki varsayilani alir (Sheet'teki kuralla ayni).
function isEmriSatirlari_(baslik, dogru, secenekler, ilkNo, tarihDegeri, simdi, bitisDegeri) {
  var birimler = {};
  var bilgiler = {};
  secenekler.girdiler.forEach(function (g) { birimler[g.ad] = g.birim; bilgiler[g.ad] = g; });

  return dogru.tarlalar.map(function (t, sira) {
    var satir = new Array(baslik.length).fill('');
    function yaz(ad, deger) { satir[baslik.indexOf(ad)] = deger; }
    yaz('is_id', 'IE-' + ('000' + (ilkNo + sira)).slice(-4));
    yaz('planlanan_tarih', tarihDegeri);
    yaz('tarla', t.ad);
    yaz('is_turu', dogru.isTuru);
    yaz('alt_tur', duzMetin_(dogru.altTur));
    dogru.girdiler.forEach(function (g, i) {
      var doz = g.doz;
      if (doz === '') {
        var kolon = mahsulDozKolonu_(t.mahsul);
        var varsayilan = kolon ? bilgiler[g.ad][kolon] : '';
        doz = varsayilan === null || varsayilan === undefined ? '' : varsayilan;
      }
      yaz('girdi_' + (i + 1), g.ad);
      yaz('doz_' + (i + 1), doz);
    });
    yaz('alan_da', t.alanDa);
    yaz('toplam_ozet', toplamOzetMetni_(baslik, satir, birimler));
    yaz('plan_notu', duzMetin_(dogru.not));
    yaz('durum', 'Yapılacak');
    yaz('son_guncelleme', simdi);
    yaz('tarla_id', t.id);
    yaz('bitis_tarihi', bitisDegeri || '');
    yaz('su_lt_da', dogru.isTuru === SU_IS_TURU ? dogru.su : '');
    yaz('planli_makineler', dogru.planliMakineler || '');
    return satir;
  });
}

function sonIsNo_(baslik, satirlar) {
  var enBuyuk = 0;
  satirlar.forEach(function (r) {
    var m = String(r[baslik.indexOf('is_id')]).match(/^IE-(\d+)$/);
    if (m) enBuyuk = Math.max(enBuyuk, parseInt(m[1], 10));
  });
  return enBuyuk;
}

function isSecenekleriOku_() {
  return isSecenekleri_(
    BASLIKLAR.Is_Turleri, sayfaSatirlari_(sablonSheetGetir_(SEKME.IS_TURLERI), BASLIKLAR.Is_Turleri.length),
    BASLIKLAR.Girdiler, sayfaSatirlari_(sablonSheetGetir_(SEKME.GIRDILER), BASLIKLAR.Girdiler.length));
}

function eylemIsSecenekleri_() {
  var s = isSecenekleriOku_();
  // soforler: yalniz adlar (yoneticinin sofor adina isaretlemesi icin).
  var makineler = secilebilirMakineler_().map(function (m) {
    return { makine_id: m.makine_id, ad: m.ad, tur: m.tur, durum: m.durum };
  });
  return {
    ok: true, is_turleri: s.is_turleri, girdiler: s.girdiler, soforler: aktifSoforAdlari_(), makineler: makineler,
    yonetici_okuma_kaynagi: yoneticiOkumaKaynagi_(ayarlarOkuMap_(sablonSheetGetir_(SEKME.AYARLAR)))
  };
}

// yaziEylemi_ kilidi altinda cagrilir.
function isOlusturIsle_(params, kimlik) {
  if (!params.istemci_islem_id) return { ok: false, hata: 'islem_id_gerekli' };
  yeniSutunlariGarantile_();
  var secenekler = isSecenekleriTaze_(params.girdiler);
  var tBaslik = BASLIKLAR.Tarlalar;
  var dogru = isOlusturDogrula_(params, tBaslik,
    sayfaSatirlari_(sablonSheetGetir_(SEKME.TARLALAR), tBaslik.length), secenekler);
  if (!dogru.ok) return { ok: false, hata: dogru.hata };
  var planli = planliMakineDogrula_(params.planli_makineler);
  if (!planli.ok) return planli;
  dogru.planliMakineler = planli.metin;

  var sheet = sablonSheetGetir_(SEKME.IS_EMIRLERI);
  var baslik = BASLIKLAR.Is_Emirleri;
  var mevcut = sayfaSatirlari_(sheet, baslik.length);
  // Ogle saati: Sheet ile betik saat dilimi farkli olsa da gun kaymaz.
  function ogle(gun) { return Utilities.parseDate(gun + ' 12:00', Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm'); }
  var satirlar = isEmriSatirlari_(baslik, dogru, secenekler, sonIsNo_(baslik, mevcut) + 1, ogle(dogru.tarih), new Date(),
    dogru.bitis ? ogle(dogru.bitis) : '');

  var ilk = Math.max(sheet.getLastRow(), 1) + 1;
  var eksik = ilk + satirlar.length - 1 - sheet.getMaxRows();
  if (eksik > 0) sheet.insertRowsAfter(sheet.getMaxRows(), eksik);
  sheet.getRange(ilk, 1, satirlar.length, baslik.length).setValues(satirlar);
  satirlar.forEach(function (r) {
    kayitEkle_(r[baslik.indexOf('is_id')], kimlik.ad, 'is_olustur', '', 'Yapılacak', '', params.istemci_islem_id);
  });
  SpreadsheetApp.flush(); // kilit birakilmadan once: onEdit ayni numarayi vermesin
  return { ok: true, adet: satirlar.length };
}
