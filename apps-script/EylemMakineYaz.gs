// Makine parkuru yazma eylemleri (yalniz yonetici). Hepsi yaziEylemi_ kilidi
// altinda calisir ve Kayitlar'a bir satir yazar (is_id kolonunda kayit kimligi).

function satirDizisi_(sekmeAdi, nesne) {
  return BASLIKLAR[sekmeAdi].map(function (k) { return nesne[k] === undefined ? '' : nesne[k]; });
}

// Yalniz verilen alanlari yazar.
function satirGuncelle_(sekmeAdi, satirNo, h) {
  var sheet = sablonSheetGetir_(sekmeAdi);
  Object.keys(h).forEach(function (k) {
    sheet.getRange(satirNo, BASLIKLAR[sekmeAdi].indexOf(k) + 1).setValue(h[k]);
  });
}

function satirEkle_(sekmeAdi, nesne) {
  sablonSheetGetir_(sekmeAdi).appendRow(satirDizisi_(sekmeAdi, nesne));
}

function kimlikleBul_(satirlar, alan, id) {
  return satirlar.filter(function (r) { return r[alan] === id; })[0] || null;
}

function saatOkumasiEkle_(okumalar, makineId, saat, giren, kaynak) {
  var id = siradakiKimlik_('O', okumalar.map(function (o) { return o.okuma_id; }), 5);
  satirEkle_(SEKME.SAAT_OKUMALARI, {
    okuma_id: id, zaman: new Date(), makine_id: makineId, saat: saat, giren: giren, kaynak: kaynak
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
