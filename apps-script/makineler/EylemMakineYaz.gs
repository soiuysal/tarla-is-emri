// Makine parkuru yazma eylemleri (yalniz yonetici). Hepsi yaziEylemi_ kilidi
// altinda calisir ve Kayitlar'a bir satir yazar (is_id kolonunda kayit kimligi).

function satirDizisi_(sekmeAdi, nesne) {
  return BASLIKLAR[sekmeAdi].map(function (k) { return nesne[k] === undefined ? '' : nesne[k]; });
}

// "00123456", "5.90", "3-1" oldugu gibi kalsin: deger yazilmadan once bicim.
function metinBicimi_(sheet, sekmeAdi, satirNo) {
  (MAKINE_METIN_KOLONLARI[sekmeAdi] || []).forEach(function (k) {
    sheet.getRange(satirNo, BASLIKLAR[sekmeAdi].indexOf(k) + 1).setNumberFormat('@');
  });
}

// Yalniz verilen alanlari yazar.
function satirGuncelle_(sekmeAdi, satirNo, h) {
  var sheet = sablonSheetGetir_(sekmeAdi);
  metinBicimi_(sheet, sekmeAdi, satirNo);
  Object.keys(h).forEach(function (k) {
    sheet.getRange(satirNo, BASLIKLAR[sekmeAdi].indexOf(k) + 1).setValue(h[k]);
  });
}

// appendRow yerine: bicim degerden once ayarlanabilsin. Kilit altinda cagrilir.
function satirEkle_(sekmeAdi, nesne) {
  var sheet = sablonSheetGetir_(sekmeAdi);
  var satirNo = sheet.getLastRow() + 1;
  if (satirNo > sheet.getMaxRows()) sheet.insertRowsAfter(sheet.getMaxRows(), 100);
  metinBicimi_(sheet, sekmeAdi, satirNo);
  sheet.getRange(satirNo, 1, 1, BASLIKLAR[sekmeAdi].length).setValues([satirDizisi_(sekmeAdi, nesne)]);
}

function kimlikleBul_(satirlar, alan, id) {
  return satirlar.filter(function (r) { return r[alan] === id; })[0] || null;
}

function saatOkumasiEkle_(okumalar, makineId, saat, giren, kaynak, zaman, kayitId) {
  var id = siradakiKimlik_('O', okumalar.map(function (o) { return o.okuma_id; }), 5);
  satirEkle_(SEKME.SAAT_OKUMALARI, {
    okuma_id: id, zaman: zaman || new Date(), makine_id: makineId, saat: saat, giren: giren, kaynak: kaynak,
    kayit_id: kayitId || ''
  });
  return id;
}

function makineKaydetIsle_(params, kimlik) {
  makineSekmeleriniGarantile_();
  var makineler = makineSatirlari_(SEKME.MAKINELER);
  var eski = params.makine_id ? kimlikleBul_(makineler, 'makine_id', params.makine_id) : null;
  if (params.makine_id && !eski) return { ok: false, hata: 'makine_bulunamadi' };
  var servisIdler = makineSatirlari_(SEKME.SERVISLER).map(function (s) { return s.servis_id; });
  var d = makineDogrula_(params, makineler, servisIdler, Number(bugunTurkiye_().slice(0, 4)));
  if (!d.ok) return d;

  if (eski) {
    satirGuncelle_(SEKME.MAKINELER, eski.satirNo, d.h);
    kayitEkle_(eski.makine_id, kimlik.ad, 'makine_guncelle', '', '', d.h.ad, params.istemci_islem_id);
    return { ok: true, makine_id: eski.makine_id };
  }
  // Ilk saat once dogrulanir: gecersizse makine de yazilmaz.
  var ilkSaat = null;
  if (d.h.sayac === 'saat' && metin_(params.ilk_saat)) {
    ilkSaat = saatDegeri_(params.ilk_saat);
    if (!ilkSaat.ok) return ilkSaat;
  }
  var id = siradakiKimlik_('M', makineler.map(function (m) { return m.makine_id; }), 3);
  d.h.makine_id = id;
  satirEkle_(SEKME.MAKINELER, d.h);
  if (ilkSaat) saatOkumasiEkle_(makineSatirlari_(SEKME.SAAT_OKUMALARI), id, ilkSaat.deger, kimlik.ad, 'elle');
  kayitEkle_(id, kimlik.ad, 'makine_ekle', '', '', d.h.ad, params.istemci_islem_id);
  return { ok: true, makine_id: id };
}

// Profil fotografi kucuk bir veri adresi olarak kartta durur; '' kaldirir.
function makineFotoIsle_(params, kimlik) {
  if (params.foto !== '' && !fotoGecerli_(params.foto)) return { ok: false, hata: 'foto_gecersiz' };
  return kartAlaniYaz_(params, kimlik, 'makine_foto', 'foto', function () { return params.foto; });
}

// Ruhsat okunakli kalsin diye Drive'a dosya olarak yazilir; '' baglantiyi
// kaldirir (eski dosya Drive'da kalir).
function makineRuhsatIsle_(params, kimlik) {
  var parca = makineDosyasiCoz_(params.dosya, RUHSAT_EN_COK_UZUNLUK);
  if (parca && parca.hata) return { ok: false, hata: parca.hata };
  return kartAlaniYaz_(params, kimlik, 'makine_ruhsat', 'ruhsat_dosya_id', function (makine) {
    return parca ? ruhsatDosyasiYaz_(makine, parca).getId() : '';
  });
}

// -> null (dosya yok) | { hata } | { tip, veri }. Govde buyuk olabilir: desen yalniz yasak karakter arar.
function makineDosyasiCoz_(ham, enCok) {
  var dosya = String(ham || '');
  if (!dosya) return null;
  if (dosya.length > enCok) return { hata: 'dosya_buyuk' };
  var bas = dosya.slice(0, 40).match(/^data:(image\/jpeg|application\/pdf);base64,/);
  var veri = bas ? dosya.slice(bas[0].length) : '';
  if (!veri || /[^A-Za-z0-9+\/=]/.test(veri)) return { hata: 'dosya_gecersiz' };
  return { tip: bas[1], veri: veri };
}

function makineDosyasi_(parca, adsizUzanti) {
  return Utilities.newBlob(Utilities.base64Decode(parca.veri), parca.tip, adsizUzanti + (parca.tip === 'application/pdf' ? '.pdf' : '.jpg'));
}

function ruhsatDosyasiYaz_(makine, parca) {
  return ruhsatKlasoru_().createFile(makineDosyasi_(parca, 'Ruhsat ' + makine.makine_id + ' ' + String(makine.ad).replace(/^'/, '')));
}

function kilavuzAdi_(ham) {
  return metin_(ham).replace(/\.(pdf|jpe?g|png|heic)$/i, '').slice(0, MAKINE_METIN_EN_COK) || 'Kılavuz';
}

function kilavuzDosyasiYaz_(makine, ad, parca) {
  return tarimAltKlasoru_(KILAVUZ_KLASOR_ADI).createFile(makineDosyasi_(parca, 'Kilavuz ' + makine.makine_id + ' ' + String(makine.ad).replace(/^'/, '') + ' - ' + ad));
}

function ruhsatKlasoru_() {
  return tarimAltKlasoru_(RUHSAT_KLASOR_ADI);
}

function tarimAltKlasoru_(ad) {
  var ustId = PropertiesService.getScriptProperties().getProperty('TARIM_KLASOR_ID');
  var ust = ustId ? DriveApp.getFolderById(ustId) : DriveApp.getRootFolder();
  var bulunan = ust.getFoldersByName(ad);
  return bulunan.hasNext() ? bulunan.next() : ust.createFolder(ad);
}

// Kilavuzlar (makine basina birden fazla). dosya gelirse eklenir, gelmezse
// belge_id listeden kaldirilir; Drive'daki dosya silinmez.
function makineKilavuzIsle_(params, kimlik) {
  var parca = makineDosyasiCoz_(params.dosya, KILAVUZ_EN_COK_UZUNLUK);
  if (parca && parca.hata) return { ok: false, hata: parca.hata };
  makineSekmeleriniGarantile_();
  var makine = kimlikleBul_(makineSatirlari_(SEKME.MAKINELER), 'makine_id', params.makine_id);
  if (!makine) return { ok: false, hata: 'makine_bulunamadi' };
  var belgeler = makineSatirlari_(SEKME.MAKINE_BELGELERI);

  if (!parca) {
    var eski = kimlikleBul_(belgeler, 'belge_id', params.belge_id);
    if (!eski || eski.makine_id !== makine.makine_id) return { ok: false, hata: 'belge_bulunamadi' };
    satirGuncelle_(SEKME.MAKINE_BELGELERI, eski.satirNo, { aktif: 'Hayır' });
    kayitEkle_(makine.makine_id, kimlik.ad, 'makine_kilavuz', '', '', 'kaldirildi', params.istemci_islem_id);
    return { ok: true };
  }

  var ad = kilavuzAdi_(params.dosya_adi);
  var dosyaId = kilavuzDosyasiYaz_(makine, ad, parca).getId();
  satirEkle_(SEKME.MAKINE_BELGELERI, {
    belge_id: siradakiKimlik_('B', belgeler.map(function (b) { return b.belge_id; }), 4),
    makine_id: makine.makine_id, ad: duzMetin_(ad), dosya_id: dosyaId, zaman: new Date(), aktif: 'Evet'
  });
  kayitEkle_(makine.makine_id, kimlik.ad, 'makine_kilavuz', '', '', 'eklendi', params.istemci_islem_id);
  return { ok: true };
}

function kartAlaniYaz_(params, kimlik, eylem, kolon, deger) {
  makineSekmeleriniGarantile_();
  var makine = kimlikleBul_(makineSatirlari_(SEKME.MAKINELER), 'makine_id', params.makine_id);
  if (!makine) return { ok: false, hata: 'makine_bulunamadi' };
  var h = {};
  h[kolon] = deger(makine);
  satirGuncelle_(SEKME.MAKINELER, makine.satirNo, h);
  kayitEkle_(makine.makine_id, kimlik.ad, eylem, '', '', h[kolon] ? 'eklendi' : 'kaldirildi', params.istemci_islem_id);
  return { ok: true };
}

function servisKaydetIsle_(params, kimlik) {
  makineSekmeleriniGarantile_();
  var servisler = makineSatirlari_(SEKME.SERVISLER);
  var eski = params.servis_id ? kimlikleBul_(servisler, 'servis_id', params.servis_id) : null;
  if (params.servis_id && !eski) return { ok: false, hata: 'servis_bulunamadi' };
  var d = servisDogrula_(params, servisler);
  if (!d.ok) return d;
  var id = eski ? eski.servis_id : siradakiKimlik_('S', servisler.map(function (s) { return s.servis_id; }), 3);
  if (eski) {
    satirGuncelle_(SEKME.SERVISLER, eski.satirNo, d.h);
  } else {
    d.h.servis_id = id;
    satirEkle_(SEKME.SERVISLER, d.h);
  }
  kayitEkle_(id, kimlik.ad, eski ? 'servis_guncelle' : 'servis_ekle', '', '', d.h.ad, params.istemci_islem_id);
  return { ok: true, servis_id: id };
}

function saatEkleIsle_(params, kimlik) {
  makineSekmeleriniGarantile_();
  var makine = kimlikleBul_(makineSatirlari_(SEKME.MAKINELER), 'makine_id', params.makine_id);
  if (!makine) return { ok: false, hata: 'makine_bulunamadi' };
  if (makine.sayac !== 'saat') return { ok: false, hata: 'sayac_yok' };
  var s = saatDegeri_(params.saat);
  if (!s.ok) return s;
  var okumalar = makineSatirlari_(SEKME.SAAT_OKUMALARI);
  var kontrol = saatKontrol_(s.deger, sonOkuma_(okumalar, makine.makine_id), new Date(), params.emin === true);
  if (!kontrol.ok) return kontrol;
  var id = saatOkumasiEkle_(okumalar, makine.makine_id, s.deger, kimlik.ad, 'elle');
  kayitEkle_(makine.makine_id, kimlik.ad, 'saat_ekle', '', '', String(s.deger), params.istemci_islem_id);
  return { ok: true, okuma_id: id };
}

function saatGecersizIsle_(params, kimlik) {
  makineSekmeleriniGarantile_();
  var okuma = kimlikleBul_(makineSatirlari_(SEKME.SAAT_OKUMALARI), 'okuma_id', params.okuma_id);
  if (!okuma) return { ok: false, hata: 'okuma_bulunamadi' };
  satirGuncelle_(SEKME.SAAT_OKUMALARI, okuma.satirNo, { gecersiz: 'Evet' });
  kayitEkle_(okuma.makine_id, kimlik.ad, 'saat_gecersiz', '', '', okuma.okuma_id, params.istemci_islem_id);
  return { ok: true };
}

function bakimPlaniKaydetIsle_(params, kimlik) {
  makineSekmeleriniGarantile_();
  var planlar = makineSatirlari_(SEKME.BAKIM_PLANLARI);
  var eski = params.plan_id ? kimlikleBul_(planlar, 'plan_id', params.plan_id) : null;
  if (params.plan_id && !eski) return { ok: false, hata: 'plan_bulunamadi' };

  if (params.onayla === true) {
    if (!eski) return { ok: false, hata: 'plan_bulunamadi' };
    satirGuncelle_(SEKME.BAKIM_PLANLARI, eski.satirNo, { onayli: 'Evet' });
    kayitEkle_(eski.plan_id, kimlik.ad, 'plan_onayla', '', '', eski.bakim_adi, params.istemci_islem_id);
    return { ok: true, plan_id: eski.plan_id };
  }

  var makineId = eski ? eski.makine_id : params.makine_id;
  if (eski && params.makine_id && params.makine_id !== makineId) return { ok: false, hata: 'makine_degisemez' };
  var makine = kimlikleBul_(makineSatirlari_(SEKME.MAKINELER), 'makine_id', makineId);
  if (!makine) return { ok: false, hata: 'makine_bulunamadi' };
  // Duzenlemede gonderilmeyen onay / aktiflik / kaynak korunur.
  var girdi = Object.assign({}, eski ? { onayli: eski.onayli, aktif: eski.aktif, kaynak: eski.kaynak } : {}, params);
  var d = bakimPlaniDogrula_(girdi, makine);
  if (!d.ok) return d;

  var id = eski ? eski.plan_id : siradakiKimlik_('P', planlar.map(function (p) { return p.plan_id; }), 4);
  if (eski) {
    satirGuncelle_(SEKME.BAKIM_PLANLARI, eski.satirNo, d.h);
  } else {
    d.h.plan_id = id;
    d.h.makine_id = makineId;
    satirEkle_(SEKME.BAKIM_PLANLARI, d.h);
  }
  kayitEkle_(id, kimlik.ad, eski ? 'plan_guncelle' : 'plan_ekle', '', '', d.h.bakim_adi, params.istemci_islem_id);
  return { ok: true, plan_id: id };
}

function bakimKaydiEkleIsle_(params, kimlik) {
  makineSekmeleriniGarantile_();
  var makine = kimlikleBul_(makineSatirlari_(SEKME.MAKINELER), 'makine_id', params.makine_id);
  if (!makine) return { ok: false, hata: 'makine_bulunamadi' };
  var planlar = makineSatirlari_(SEKME.BAKIM_PLANLARI).filter(function (p) { return p.makine_id === makine.makine_id; });
  var d = bakimKaydiDogrula_(params, makine, planlar, bugunTurkiye_());
  if (!d.ok) return d;

  // Saat okumaya yalniz son okumadan yeni tarihli ve buyukse donusur; okuma
  // bakim tarihini tasir. Sicrama onayi her sey yazilmadan once istenir.
  var okumalar = [], okumaZamani = null;
  if (d.h.saat !== '') {
    okumalar = makineSatirlari_(SEKME.SAAT_OKUMALARI);
    var son = sonOkuma_(okumalar, makine.makine_id);
    var tz = Session.getScriptTimeZone();
    if (!son || (d.h.saat > son.saat && d.h.tarih >= tarihStrYap_(son.zaman, tz))) {
      var zaman = Utilities.parseDate(d.h.tarih + ' 12:00', tz, 'yyyy-MM-dd HH:mm');
      var simdi = new Date();
      if (zaman.getTime() > simdi.getTime()) zaman = simdi;
      if (son && zaman.getTime() < son.zaman.getTime()) zaman = son.zaman;
      var kontrol = saatKontrol_(d.h.saat, son, zaman, params.emin === true);
      if (!kontrol.ok) return kontrol;
      okumaZamani = zaman;
    }
  }

  var kayitlar = makineSatirlari_(SEKME.BAKIM_KAYITLARI);
  var id = siradakiKimlik_('B', kayitlar.map(function (k) { return k.kayit_id; }), 4);
  d.h.kayit_id = id;
  d.h.makine_id = makine.makine_id;
  d.h.giren = kimlik.ad;
  satirEkle_(SEKME.BAKIM_KAYITLARI, d.h);
  if (okumaZamani) saatOkumasiEkle_(okumalar, makine.makine_id, d.h.saat, kimlik.ad, 'bakim', okumaZamani, id);
  kayitEkle_(makine.makine_id, kimlik.ad, 'bakim_kaydi_ekle', '', '', id, params.istemci_islem_id);
  return { ok: true, kayit_id: id };
}

function bakimKaydiGecersizIsle_(params, kimlik) {
  makineSekmeleriniGarantile_();
  var kayit = kimlikleBul_(makineSatirlari_(SEKME.BAKIM_KAYITLARI), 'kayit_id', params.kayit_id);
  if (!kayit) return { ok: false, hata: 'kayit_bulunamadi' };
  satirGuncelle_(SEKME.BAKIM_KAYITLARI, kayit.satirNo, { gecersiz: 'Evet' });
  // Kaydin ekledigi saat okumasi da hesaplardan cikar.
  makineSatirlari_(SEKME.SAAT_OKUMALARI).forEach(function (o) {
    if (o.kayit_id === kayit.kayit_id) satirGuncelle_(SEKME.SAAT_OKUMALARI, o.satirNo, { gecersiz: 'Evet' });
  });
  kayitEkle_(kayit.makine_id, kimlik.ad, 'bakim_kaydi_gecersiz', '', '', kayit.kayit_id, params.istemci_islem_id);
  return { ok: true };
}
