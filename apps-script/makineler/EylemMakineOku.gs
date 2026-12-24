// Makine parkuru okuma eylemleri (yalniz yonetici). Yanitlar alan alan kurulur.

// Sekme satirlari nesne olarak: { satirNo, <baslik>: deger }. Kopya itmesinde
// sonuc paylasilir (aynaBellek_): satirlar degistirilmez.
function makineSatirlari_(sekmeAdi) {
  return aynaBellek_('satirlar_' + sekmeAdi, function () {
    var baslik = BASLIKLAR[sekmeAdi];
    return sayfaSatirlari_(sablonSheetGetir_(sekmeAdi), baslik.length).map(function (r, i) {
      var o = { satirNo: i + 2 };
      baslik.forEach(function (k, j) { o[k] = r[j]; });
      return o;
    });
  });
}

// okumalar: makineSatirlari_(Saat_Okumalari). -> { saat, zaman: Date } | null
function sonOkuma_(okumalar, makineId) {
  var son = null;
  okumalar.forEach(function (o) {
    if (o.makine_id !== makineId || o.gecersiz === 'Evet') return;
    var zaman = new Date(o.zaman);
    if (!son || zaman.getTime() >= son.zaman.getTime()) son = { saat: Number(o.saat), zaman: zaman };
  });
  return son;
}

// Son okuma + o gunden beri yapilan isin tahmini; is yoksa null.
function tahminiToplam_(son, ek) {
  return son && ek ? Math.round((son.saat + ek) * 10) / 10 : null;
}

// ---- Liste satirlari: eylemMakineListesi_ ve kopya (AynaSatirlar.gs) ortak kullanir ----

// tahmin: tahminiSaatler_ ciktisi.
function makineSaatBilgisi_(m, okumalar, tahmin, tz) {
  var son = sonOkuma_(okumalar, m.makine_id);
  return {
    son_saat: son ? son.saat : null,
    son_saat_tarihi: son ? tarihStrYap_(son.zaman, tz) : '',
    tahmini_saat: tahminiToplam_(son, tahmin[m.makine_id])
  };
}

// x: bakimDurumlari_ satiri; anlatimli: anlatimliPlanlar_ ciktisi.
function yaklasanSatiri_(x, anlatimli) {
  return {
    anlatim: !!anlatimli[x.plan_id],
    makine_id: x.makine_id, tur: x.tur, plan_id: x.plan_id, ad: x.ad, durum: x.durum,
    kalan_saat: x.kalan_saat, kalan_gun: x.kalan_gun, kalan_dekar: x.kalan_dekar,
    aralik_saat: x.aralik_saat, aralik_ay: x.aralik_ay, aralik_dekar: x.aralik_dekar, bitis: x.bitis
  };
}

function servisSatiri_(s) {
  return {
    servis_id: s.servis_id, ad: s.ad, tur: s.tur, telefon: String(s.telefon).replace(/^'/, ''),
    sofor_gorebilir: s.sofor_gorebilir, not: s.not, kisiler: kisileriOku_(s.kisiler)
  };
}

function eylemMakineListesi_() {
  makineSekmeleriniGarantile_();
  var tz = Session.getScriptTimeZone();
  var okumalar = makineSatirlari_(SEKME.SAAT_OKUMALARI);
  var tahmin = tahminiSaatler_(okumalar);
  var turler = EKIPMAN_TURU_ONERILERI.slice();
  var makineler = makineSatirlari_(SEKME.MAKINELER)
    .filter(function (m) { return m.makine_id; })
    .map(function (m) {
      if (m.ekipman_turu && turler.indexOf(m.ekipman_turu) === -1) turler.push(m.ekipman_turu);
      var saat = makineSaatBilgisi_(m, okumalar, tahmin, tz);
      return {
        makine_id: m.makine_id, ad: m.ad, tur: m.tur, ekipman_turu: m.ekipman_turu,
        marka: m.marka, model: m.model, durum: m.durum, sayac: m.sayac,
        son_saat: saat.son_saat, son_saat_tarihi: saat.son_saat_tarihi, tahmini_saat: saat.tahmini_saat,
        aktif: m.aktif, foto: m.foto
      };
    });
  var servisler = makineSatirlari_(SEKME.SERVISLER)
    .filter(function (s) { return s.servis_id; })
    .map(servisSatiri_);
  var anlatimli = anlatimliPlanlar_();
  var ayarlar = makineAyarlari_();
  var yaklasanlar = bakimDurumlariOku_(ayarlar).map(function (x) { return yaklasanSatiri_(x, anlatimli); });
  return {
    ok: true, makineler: makineler, servisler: servisler, ekipman_turleri: turler, yaklasanlar: yaklasanlar,
    yonetici_okuma_kaynagi: yoneticiOkumaKaynagi_(ayarlar)
  };
}

// Kopyada fotograf yok: hizli liste avatarlari bununla doldurur (12).
function eylemMakineFotolari_() {
  makineSekmeleriniGarantile_();
  var fotolar = {};
  makineSatirlari_(SEKME.MAKINELER).forEach(function (m) {
    if (m.makine_id && m.foto) fotolar[m.makine_id] = m.foto;
  });
  return { ok: true, fotolar: fotolar };
}

function eylemMakineDetay_(params) {
  makineSekmeleriniGarantile_();
  var tz = Session.getScriptTimeZone();
  var bulunan = makineSatirlari_(SEKME.MAKINELER).filter(function (m) { return m.makine_id === params.makine_id; })[0];
  if (!bulunan) return { ok: false, hata: 'makine_bulunamadi' };
  var makine = {};
  BASLIKLAR.Makineler.forEach(function (k) { makine[k] = bulunan[k]; });
  makine.sigorta_bitis = tarihStrYap_(bulunan.sigorta_bitis, tz);
  makine.garanti_bitis = tarihStrYap_(bulunan.garanti_bitis, tz);
  makine.muayene_bitis = tarihStrYap_(bulunan.muayene_bitis, tz);

  var buMakine = function (r) { return r.makine_id === params.makine_id; };
  var okumalar = makineSatirlari_(SEKME.SAAT_OKUMALARI).filter(buMakine).map(function (o) {
    return {
      okuma_id: o.okuma_id, zaman: zamanStr_(o.zaman, tz), saat: o.saat, giren: o.giren,
      kaynak: o.kaynak, gecersiz: o.gecersiz === 'Evet'
    };
  });
  okumalar.sort(function (a, b) { return a.zaman < b.zaman ? 1 : a.zaman > b.zaman ? -1 : 0; });
  var anlatimli = anlatimliPlanlar_();
  var planlar = makineSatirlari_(SEKME.BAKIM_PLANLARI).filter(buMakine).map(function (p) {
    return {
      anlatim: !!anlatimli[p.plan_id],
      plan_id: p.plan_id, bakim_adi: p.bakim_adi, aralik_saat: p.aralik_saat, aralik_dekar: p.aralik_dekar,
      aralik_ay: p.aralik_ay, ilk_saat: p.ilk_saat, kaynak: p.kaynak,
      onayli: p.onayli === 'Evet', aktif: p.aktif !== 'Hayır'
    };
  });
  var kayitlar = makineSatirlari_(SEKME.BAKIM_KAYITLARI).filter(buMakine).map(function (k) {
    return {
      kayit_id: k.kayit_id, tarih: tarihStrYap_(k.tarih, tz), saat: k.saat,
      plan_idler: String(k.plan_idler || '').split(',').filter(Boolean),
      yapilanlar: k.yapilanlar, yapan: k.yapan, giren: k.giren, not: k.not, gecersiz: k.gecersiz === 'Evet'
    };
  });
  kayitlar.sort(function (a, b) { return a.tarih < b.tarih ? 1 : a.tarih > b.tarih ? -1 : 0; });
  var tumOkumalar = makineSatirlari_(SEKME.SAAT_OKUMALARI);
  var tahmini = tahminiToplam_(sonOkuma_(tumOkumalar, params.makine_id), tahminiSaatler_(tumOkumalar)[params.makine_id]);
  var kilavuzlar = makineSatirlari_(SEKME.MAKINE_BELGELERI).filter(buMakine)
    .filter(function (b) { return b.aktif !== 'Hayır' && b.dosya_id; })
    .map(function (b) { return { belge_id: b.belge_id, ad: String(b.ad).replace(/^'/, ''), dosya_id: b.dosya_id }; });
  return { ok: true, makine: makine, okumalar: okumalar, planlar: planlar, kayitlar: kayitlar, tahmini_saat: tahmini, kilavuzlar: kilavuzlar };
}

// ---- "Nasil yapilir?" anlatimlari (docs/features/12-machinery.md 12.6) ----

function satirlaraBol_(metin) {
  return String(metin || '').split('\n').map(function (s) { return s.trim(); }).filter(Boolean);
}

function anlatimliPlanlar_() {
  var sonuc = {};
  makineSatirlari_(SEKME.BAKIM_ANLATIMLARI).forEach(function (a) {
    if (a.plan_id) sonuc[a.plan_id] = true;
  });
  return sonuc;
}

// -> { satir, resimler: [{ id, baslik }] } | null
function anlatimBul_(planId) {
  var satir = planId && makineSatirlari_(SEKME.BAKIM_ANLATIMLARI).filter(function (a) { return a.plan_id === planId; })[0];
  if (!satir) return null;
  var resimler = satirlaraBol_(satir.resimler).map(function (s) {
    var i = s.indexOf('|');
    return { id: (i < 0 ? s : s.slice(0, i)).trim(), baslik: i < 0 ? '' : s.slice(i + 1).trim() };
  });
  return { satir: satir, resimler: resimler };
}

function eylemBakimAnlatim_(params) {
  makineSekmeleriniGarantile_();
  var a = anlatimBul_(params.plan_id);
  if (!a) return { ok: false, hata: 'anlatim_yok' };
  var plan = makineSatirlari_(SEKME.BAKIM_PLANLARI).filter(function (p) { return p.plan_id === params.plan_id; })[0];
  return {
    ok: true,
    bakim_adi: plan ? plan.bakim_adi : '',
    gerekenler: satirlaraBol_(a.satir.gerekenler),
    adimlar: satirlaraBol_(a.satir.adimlar),
    dikkat: satirlaraBol_(a.satir.dikkat),
    sayfalar: a.satir.sayfalar,
    resimler: a.resimler.map(function (r) { return r.baslik; })
  };
}

// Dosya kimligi istemciden alinmaz: yalniz anlatimda yazili sira numarasi okunur.
function eylemBakimResim_(params) {
  makineSekmeleriniGarantile_();
  var a = anlatimBul_(params.plan_id);
  var resim = a && /^\d{1,2}$/.test(String(params.no)) && a.resimler[Number(params.no)];
  return resim ? bakimResmiOku_(resim.id) : { ok: false, hata: 'resim_yok' };
}

function bakimResmiOku_(dosyaId) {
  try {
    var blob = DriveApp.getFileById(dosyaId).getBlob();
    return { ok: true, veri: 'data:' + blob.getContentType() + ';base64,' + Utilities.base64Encode(blob.getBytes()) };
  } catch (err) {
    return { ok: false, hata: 'resim_yok' };
  }
}
