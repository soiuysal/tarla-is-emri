// is_isaretle (yalniz yonetici): sofor dokunmadiysa yonetici bir ya da birden
// fazla isi sofor adina "Baslandi" / "Tamamlandi" isaretler. Kayitlar'da
// eylem yonetici_*, sofor ise adina isaretlenen kisidir; boylece soforun kendi
// dokunusu ile yoneticinin girdigi zaman karismaz. E-posta gonderilmez.

var ISARET_ONCEKI_DURUMLAR = {
  'Başlandı': ['Yapılacak'],
  'Tamamlandı': ['Yapılacak', 'Başlandı', 'Yarım kaldı']
};

function aktifSoforAdlari_() {
  var baslik = BASLIKLAR.Soforler;
  return sayfaSatirlari_(sablonSheetGetir_(SEKME.SOFORLER), baslik.length)
    .filter(function (r) { return r[baslik.indexOf('ad')] && r[baslik.indexOf('aktif')] === 'Evet'; })
    .map(function (r) { return String(r[baslik.indexOf('ad')]); });
}

// params: { durum, sofor, tarih 'yyyy-MM-dd', saat? 'HH:mm' }
// -> { ok: true, durum, sofor, tarih, saat, zaman: Date } | { ok: false, hata }
function isIsaretleDogrula_(params, soforAdlari, tz) {
  var durum = String(params.durum || '');
  if (!ISARET_ONCEKI_DURUMLAR[durum]) return { ok: false, hata: 'durum_gecersiz' };
  var sofor = String(params.sofor || '');
  if (soforAdlari.indexOf(sofor) === -1) return { ok: false, hata: 'sofor_gecersiz' };

  var simdi = new Date();
  var bugun = Utilities.formatDate(simdi, tz, 'yyyy-MM-dd');
  var tarih = String(params.tarih || '');
  if (!gecerliGun_(tarih) || tarih > bugun) return { ok: false, hata: 'tarih_gecersiz' };
  var saat = String(params.saat || '');
  if (saat && !/^([01]\d|2[0-3]):[0-5]\d$/.test(saat)) return { ok: false, hata: 'saat_gecersiz' };

  // Saat bos ise ogle; bugun ogleden once isaretlenirse su an.
  var zaman = Utilities.parseDate(tarih + ' ' + (saat || '12:00'), tz, 'yyyy-MM-dd HH:mm');
  if (zaman.getTime() > simdi.getTime()) {
    if (saat) return { ok: false, hata: 'saat_gecersiz' };
    zaman = simdi;
  }
  return { ok: true, durum: durum, sofor: sofor, tarih: tarih, saat: saat, zaman: zaman };
}

// yaziEylemi_ kilidi altinda. Once butun satirlar kontrol edilir; biri
// gecersizse hicbiri yazilmaz.
function isIsaretleIsle_(params, kimlik) {
  if (!params.istemci_islem_id) return { ok: false, hata: 'islem_id_gerekli' };
  var tz = Session.getScriptTimeZone();
  var d = isIsaretleDogrula_(params, aktifSoforAdlari_(), tz);
  if (!d.ok) return d;
  var secim = isEmirleriniSec_(params);
  if (!secim.ok) return secim;
  var sheet = secim.sheet, baslik = secim.baslik;
  var al = function (satir, ad) { return satir[baslik.indexOf(ad)]; };

  var yazilacak = [];
  var atlanan = 0;
  for (var i = 0; i < secim.satirlar.length; i++) {
    var s = secim.satirlar[i];
    var onceki = al(s.veri, 'durum') || 'Yapılacak';
    if (ISARET_ONCEKI_DURUMLAR[d.durum].indexOf(onceki) === -1) { atlanan++; continue; }
    var zaman = d.zaman;
    var baslama = al(s.veri, 'baslama_zamani');
    if (d.durum === 'Tamamlandı' && baslama) {
      if (d.tarih < tarihStrYap_(baslama, tz).slice(0, 10)) return { ok: false, hata: 'baslamadan_once' };
      var baslamaAni = new Date(baslama);
      if (zaman.getTime() < baslamaAni.getTime()) {
        // Ayni gun: saat yazilmadiysa bitis baslama anina cekilir.
        if (d.saat) return { ok: false, hata: 'baslamadan_once' };
        zaman = baslamaAni;
      }
    }
    yazilacak.push({ satirNo: s.satirNo, isId: s.isId, veri: s.veri, onceki: onceki, zaman: zaman });
  }
  if (!yazilacak.length) return { ok: false, hata: 'uygun_is_yok' };

  yazilacak.forEach(function (y) {
    var yaz = function (ad, deger) { sheet.getRange(y.satirNo, baslik.indexOf(ad) + 1).setValue(deger); };
    var eskiYuzde = '';
    yaz('durum', d.durum);
    if (d.durum === 'Başlandı') {
      yaz('baslayanlar', d.sofor);
      yaz('baslama_zamani', y.zaman);
    } else {
      eskiYuzde = al(y.veri, 'ilerleme_yuzde') || '';
      yaz('ilerleme_yuzde', 100);
      yaz('tamamlayan', d.sofor);
      yaz('tamamlanma_zamani', y.zaman);
    }
    yaz('son_guncelleme', new Date());
    isMakineYaz_(y.isId, d.sofor, params, al(y.veri, 'planli_makineler'), y.zaman);
    kayitEkle_(y.isId, d.sofor, d.durum === 'Başlandı' ? 'yonetici_basla' : 'yonetici_tamamla',
      y.onceki, d.durum, eskiYuzde, params.istemci_islem_id);
  });
  // _havaIsleri: yaziEylemi_ kilitten sonra bu islerin tamamlanma havasini alir (4.9), yanittan siler.
  return { ok: true, adet: yazilacak.length, atlanan: atlanan,
    _havaIsleri: d.durum === 'Tamamlandı' ? yazilacak.map(function (y) { return y.isId; }) : [] };
}

// is_id -> { baslama, tamamlama }: 'sofor' | 'yonetici' | ''. Kayitlar sirayla
// okunur; geri_al son durum kaydini dusurur.
function isKaynaklari_() {
  var baslik = BASLIKLAR.Kayitlar;
  var yigin = {};
  sayfaSatirlari_(sablonSheetGetir_(SEKME.KAYITLAR), baslik.length).forEach(function (r) {
    var isId = r[baslik.indexOf('is_id')];
    var eylem = r[baslik.indexOf('eylem')];
    if (eylem === 'geri_al') { if (yigin[isId]) yigin[isId].pop(); return; }
    if (DURUM_EYLEMLERI.indexOf(eylem) === -1) return;
    (yigin[isId] = yigin[isId] || []).push(eylem);
  });
  var kaynak = function (eylem) { return !eylem ? '' : (eylem.indexOf('yonetici_') === 0 ? 'yonetici' : 'sofor'); };
  var sonuc = {};
  Object.keys(yigin).forEach(function (isId) {
    var baslamalar = yigin[isId].filter(function (e) { return /basla$/.test(e); });
    var bitisler = yigin[isId].filter(function (e) { return /tamamla$/.test(e); });
    sonuc[isId] = { baslama: kaynak(baslamalar[0]), tamamlama: kaynak(bitisler[bitisler.length - 1]) };
  });
  return sonuc;
}
