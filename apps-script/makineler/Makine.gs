// Makine parkuru: sekme kurulumu ve saf dogrulama yardimcilari
// (docs/features/12-machinery.md). Eylemler EylemMakineOku.gs / EylemMakineYaz.gs.

function makineSekmeleriniGarantile_() {
  MAKINE_SEKMELERI.forEach(function (ad) {
    basliklariYazCiz_(sablonSheetGetir_(ad), BASLIKLAR[ad]);
  });
}

// ---- Saf yardimcilar (Apps Script servisi kullanmaz) ----

function metin_(ham) {
  return String(ham == null ? '' : ham).trim();
}

// ('M', ['M001','M009'], 3) -> 'M010'
function siradakiKimlik_(onek, idler, hane) {
  var desen = new RegExp('^' + onek + '(\\d+)$');
  var enBuyuk = 0;
  idler.forEach(function (id) {
    var m = String(id).match(desen);
    if (m) enBuyuk = Math.max(enBuyuk, parseInt(m[1], 10));
  });
  var no = String(enBuyuk + 1);
  while (no.length < hane) no = '0' + no;
  return onek + no;
}

// Binlik nokta kabul edilmez: "1.250" yanlislikla 1,25 saat olmasin.
function saatDegeri_(ham) {
  var s = metin_(ham);
  if (!/^\d{1,6}([.,]\d)?$/.test(s)) return { ok: false, hata: 'saat_gecersiz' };
  return { ok: true, deger: Number(s.replace(',', '.')) };
}

// son: { saat, zaman: Date } | null. Gunde 24 saatten fazla artis onay ister.
function saatKontrol_(yeni, son, simdi, emin) {
  if (!son) return { ok: true };
  if (yeni < son.saat) return { ok: false, hata: 'saat_kucuk' };
  var gun = Math.max(1, Math.ceil((simdi.getTime() - son.zaman.getTime()) / 86400000));
  if (!emin && yeni - son.saat > 24 * gun) return { ok: false, hata: 'saat_sicrama' };
  return { ok: true };
}

// Drive paylasim baglantisi ya da ciplak dosya kimligi.
function kitapcikIdCikar_(ham) {
  var s = metin_(ham);
  if (!s) return { ok: true, id: '' };
  var m = s.match(/\/d\/([-\w]{20,})/) || s.match(/[?&]id=([-\w]{20,})/) || s.match(/^([-\w]{20,})$/);
  return m ? { ok: true, id: m[1] } : { ok: false, hata: 'kitapcik_gecersiz' };
}

// -> '' (ad uygun) ya da hata kodu. mevcut satirlarda kendisi (idAlani) atlanir.
function adHatasi_(ad, mevcut, idAlani, kendiId, enCok) {
  if (!ad) return 'ad_gerekli';
  if (ad.length > enCok) return 'ad_gecersiz';
  var anahtar = tarlaAdiAnahtari_(ad);
  var cakisan = mevcut.some(function (m) { return m[idAlani] !== kendiId && tarlaAdiAnahtari_(m.ad) === anahtar; });
  return cakisan ? 'ad_mevcut' : '';
}

function makineDogrula_(params, mevcut, servisIdler, buYil) {
  var hata = function (kod) { return { ok: false, hata: kod }; };
  var ad = metin_(params.ad);
  var adHata = adHatasi_(ad, mevcut, 'makine_id', params.makine_id, MAKINE_METIN_EN_COK);
  if (adHata) return hata(adHata);
  var tur = metin_(params.tur);
  if (MAKINE_TURLERI.indexOf(tur) === -1) return hata('tur_gecersiz');
  var sayac = metin_(params.sayac) || VARSAYILAN_SAYAC[tur];
  if (SAYAC_TURLERI.indexOf(sayac) === -1) return hata('sayac_gecersiz');
  var durum = metin_(params.durum) || 'Çalışıyor';
  if (MAKINE_DURUMLARI.indexOf(durum) === -1) return hata('durum_gecersiz');

  var h = {
    ad: duzMetin_(ad), tur: tur, sayac: sayac, durum: durum,
    aktif: params.aktif === 'Hayır' ? 'Hayır' : 'Evet'
  };
  var metinler = ['ekipman_turu', 'marka', 'model', 'seri_no', 'plaka', 'parca_kodlari', 'ic_not'];
  for (var i = 0; i < metinler.length; i++) {
    if (metin_(params[metinler[i]]).length > MAKINE_NOT_EN_COK) return hata('metin_uzun');
    h[metinler[i]] = duzMetin_(params[metinler[i]]);
  }
  if (tur !== 'Ekipman') h.ekipman_turu = '';

  var yillar = ['model_yili', 'satin_alma_yili'];
  for (var j = 0; j < yillar.length; j++) {
    var yil = metin_(params[yillar[j]]);
    if (yil && (!/^\d{4}$/.test(yil) || Number(yil) < 1950 || Number(yil) > buYil + 1)) return hata('yil_gecersiz');
    h[yillar[j]] = yil ? Number(yil) : '';
  }
  var tarihler = ['sigorta_bitis', 'garanti_bitis', 'muayene_bitis'];
  for (var k = 0; k < tarihler.length; k++) {
    var tarih = metin_(params[tarihler[k]]);
    if (tarih && !gecerliGun_(tarih)) return hata('tarih_gecersiz');
    h[tarihler[k]] = tarih;
  }
  h.servis_id = metin_(params.servis_id);
  if (h.servis_id && servisIdler.indexOf(h.servis_id) === -1) return hata('servis_gecersiz');
  var kitapcik = kitapcikIdCikar_(params.kitapcik);
  if (!kitapcik.ok) return kitapcik;
  h.kitapcik_dosya_id = kitapcik.id;
  return { ok: true, h: h };
}

// Irtibat kisileri hucrede satir satir 'Ad|Telefon|Rol' olarak durur
// (Sheet'te elle de duzenlenebilsin). Ayirici karakterler bosluga cevrilir.
function kisiMetni_(ham, enCok) {
  return metin_(String(ham == null ? '' : ham).replace(/[|\r\n]+/g, ' ')).slice(0, enCok);
}

function kisileriDogrula_(ham) {
  var liste = Array.isArray(ham) ? ham : [];
  if (liste.length > SERVIS_KISI_EN_COK) return { ok: false, hata: 'cok_kisi' };
  var kisiler = [];
  for (var i = 0; i < liste.length; i++) {
    var k = liste[i] || {};
    var ad = kisiMetni_(k.ad, MAKINE_METIN_EN_COK);
    var telefon = kisiMetni_(k.telefon, 20);
    var rol = kisiMetni_(k.rol, 40);
    if (!ad && !telefon && !rol) continue;
    if (!ad) return { ok: false, hata: 'ad_gerekli' };
    if (telefon && !/^[0-9 +()-]{7,20}$/.test(telefon)) return { ok: false, hata: 'telefon_gecersiz' };
    kisiler.push({ ad: ad, telefon: telefon, rol: rol });
  }
  return { ok: true, kisiler: kisiler };
}

function kisileriOku_(hucre) {
  return String(hucre == null ? '' : hucre).split('\n').filter(function (satir) { return satir.trim(); }).map(function (satir) {
    var p = satir.split('|');
    return { ad: p[0] || '', telefon: p[1] || '', rol: p[2] || '' };
  });
}

function servisDogrula_(params, mevcut) {
  var ad = metin_(params.ad);
  var adHata = adHatasi_(ad, mevcut, 'servis_id', params.servis_id, MAKINE_METIN_EN_COK);
  if (adHata) return { ok: false, hata: adHata };
  var tur = metin_(params.tur);
  if (SERVIS_TURLERI.indexOf(tur) === -1) return { ok: false, hata: 'tur_gecersiz' };
  var telefon = metin_(params.telefon);
  if (telefon && !/^[0-9 +()-]{7,20}$/.test(telefon)) return { ok: false, hata: 'telefon_gecersiz' };
  if (metin_(params.not).length > MAKINE_NOT_EN_COK) return { ok: false, hata: 'metin_uzun' };
  var kisiler = kisileriDogrula_(params.kisiler);
  if (!kisiler.ok) return kisiler;
  return {
    ok: true,
    h: {
      ad: duzMetin_(ad), tur: tur,
      kisiler: kisiler.kisiler.map(function (k) { return [k.ad, k.telefon, k.rol].join('|'); }).join('\n'),
      telefon: telefon ? "'" + telefon : '', // bastaki 0 / + korunur
      sofor_gorebilir: params.sofor_gorebilir === 'Evet' ? 'Evet' : 'Hayır',
      not: duzMetin_(params.not)
    }
  };
}

function bakimPlaniDogrula_(params, makine) {
  var ad = metin_(params.bakim_adi);
  if (!ad) return { ok: false, hata: 'ad_gerekli' };
  if (ad.length > 120) return { ok: false, hata: 'metin_uzun' };
  var h = { bakim_adi: duzMetin_(ad) };
  var sayilar = ['aralik_saat', 'aralik_dekar', 'aralik_ay', 'ilk_saat'];
  for (var i = 0; i < sayilar.length; i++) {
    var s = metin_(params[sayilar[i]]);
    if (s && !/^[1-9]\d{0,5}$/.test(s)) return { ok: false, hata: 'aralik_gecersiz' };
    h[sayilar[i]] = s ? Number(s) : '';
  }
  if (makine.sayac !== 'saat' && (h.aralik_saat !== '' || h.ilk_saat !== '')) return { ok: false, hata: 'aralik_gecersiz' };
  if (makine.sayac !== 'dekar' && h.aralik_dekar !== '') return { ok: false, hata: 'aralik_gecersiz' };
  if (h.aralik_saat === '' && h.aralik_dekar === '' && h.aralik_ay === '') return { ok: false, hata: 'aralik_gerekli' };
  if (metin_(params.kaynak).length > MAKINE_METIN_EN_COK) return { ok: false, hata: 'metin_uzun' };
  h.kaynak = duzMetin_(params.kaynak) || 'elle';
  h.onayli = params.onayli === 'Hayır' ? 'Hayır' : 'Evet';
  h.aktif = params.aktif === 'Hayır' ? 'Hayır' : 'Evet';
  return { ok: true, h: h };
}

// planlar: bu makinenin bakim maddeleri [{ plan_id, onayli, aktif }].
function bakimKaydiDogrula_(params, makine, planlar, bugun) {
  var tarih = metin_(params.tarih);
  if (!gecerliGun_(tarih) || tarih > bugun) return { ok: false, hata: 'tarih_gecersiz' };
  var saat = '';
  if (metin_(params.saat)) {
    var s = saatDegeri_(params.saat);
    if (!s.ok || makine.sayac !== 'saat') return { ok: false, hata: 'saat_gecersiz' };
    saat = s.deger;
  }
  var secilen = Array.isArray(params.plan_idler) ? params.plan_idler : [];
  var gecerli = planlar.filter(function (p) { return p.onayli === 'Evet'; }).map(function (p) { return p.plan_id; });
  if (secilen.some(function (id) { return gecerli.indexOf(id) === -1; })) return { ok: false, hata: 'plan_gecersiz' };
  if (metin_(params.yapilanlar).length > MAKINE_NOT_EN_COK || metin_(params.not).length > MAKINE_NOT_EN_COK) {
    return { ok: false, hata: 'metin_uzun' };
  }
  var yapilanlar = duzMetin_(params.yapilanlar);
  if (!secilen.length && !yapilanlar) return { ok: false, hata: 'icerik_gerekli' };
  var yapan = metin_(params.yapan) || 'Servis';
  if (BAKIM_YAPANLAR.indexOf(yapan) === -1) return { ok: false, hata: 'yapan_gecersiz' };
  return {
    ok: true,
    h: { tarih: tarih, saat: saat, plan_idler: secilen.join(','), yapilanlar: yapilanlar, yapan: yapan, not: duzMetin_(params.not) }
  };
}
