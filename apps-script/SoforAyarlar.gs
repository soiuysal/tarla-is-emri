// Soforun kendi ayarlari: fotograf, telefon, giris kodu
// (docs/features/01-platform-api.md). Satir her zaman istegin tokeniyle
// bulunur: sofor baskasinin bilgisini okuyamaz ve degistiremez.
// Kod, numara ve foto hic loglanmaz; Kayitlar'a yalniz eylem adi yazilir.

var FOTO_MAX_UZUNLUK = 40000; // Sheets hucre siniri 50.000 karakter
var FOTO_DESENI = /^data:image\/jpeg;base64,[A-Za-z0-9+\/]+=*$/;
var TELEFON_DESENI = /^[0-9+() -]{0,20}$/;
var KOD_DESENI = /^\d{4}$/;

function fotoGecerli_(foto) {
  return typeof foto === 'string' && foto.length <= FOTO_MAX_UZUNLUK && FOTO_DESENI.test(foto);
}

function soforSatiriBul_(token) {
  if (!token) return null;
  var sheet = sablonSheetGetir_(SEKME.SOFORLER);
  var baslik = BASLIKLAR.Soforler;
  var veriler = sayfaSatirlari_(sheet, baslik.length);
  var tokenIdx = baslik.indexOf('token'), aktifIdx = baslik.indexOf('aktif');
  for (var i = 0; i < veriler.length; i++) {
    if (veriler[i][tokenIdx] === token && veriler[i][aktifIdx] === 'Evet') {
      return { sheet: sheet, satirNo: i + 2, veri: veriler[i] };
    }
  }
  return null;
}

// Duz metin yazilir: "+90..." formul sayilmaz, bastaki sifir kaybolmaz.
function soforHucresiYaz_(satir, alan, deger) {
  satir.sheet.getRange(satir.satirNo, BASLIKLAR.Soforler.indexOf(alan) + 1).setNumberFormat('@').setValue(deger);
}

function eylemAyarlarim_(params) {
  var satir = soforSatiriBul_(params.token);
  if (!satir) return { ok: false, hata: 'yetkisiz' };
  var baslik = BASLIKLAR.Soforler;
  var foto = satir.veri[baslik.indexOf('foto')];
  return {
    ok: true,
    ad: satir.veri[baslik.indexOf('ad')],
    telefon: String(satir.veri[baslik.indexOf('telefon')]).replace(/^'/, ''),
    foto: fotoGecerli_(foto) ? foto : ''
  };
}

// Asagidakiler yaziEylemi_ kilidi altinda cagrilir.

function ayarKaydet_(params, kimlik, eylem, alan, deger) {
  var satir = soforSatiriBul_(params.token);
  if (!satir) return { ok: false, hata: 'yetkisiz' };
  soforHucresiYaz_(satir, alan, deger);
  kayitEkle_('', kimlik.ad, eylem, '', '', '', params.istemci_islem_id);
  return { ok: true };
}

function ayarTelefonIsle_(params, kimlik) {
  if (typeof params.telefon !== 'string') return { ok: false, hata: 'eksik_parametre' };
  var telefon = params.telefon.trim();
  if (!TELEFON_DESENI.test(telefon)) return { ok: false, hata: 'telefon_gecersiz' };
  return ayarKaydet_(params, kimlik, 'ayar_telefon', 'telefon', duzMetin_(telefon));
}

// Bos metin fotografi kaldirir.
function ayarFotoIsle_(params, kimlik) {
  if (params.foto !== '' && !fotoGecerli_(params.foto)) return { ok: false, hata: 'foto_gecersiz' };
  return ayarKaydet_(params, kimlik, 'ayar_foto', 'foto', params.foto);
}

// Eski kod girisle ayni kilit ve gunluk sinira tabidir.
function ayarKodIsle_(params, kimlik) {
  var yeni = String(params.yeni_kod || '');
  if (!KOD_DESENI.test(yeni)) return { ok: false, hata: 'yeni_kod_gecersiz' };
  var deneme = soforKoduDene_(kimlik.ad, String(params.eski_kod || ''));
  if (!deneme.ok) return deneme;
  return ayarKaydet_(params, kimlik, 'ayar_kod', 'kod', yeni);
}

// ---- Yonetici: sofor listesi ve kod yenileme ----

function eylemSoforListesi_() {
  var baslik = BASLIKLAR.Soforler;
  var adIdx = baslik.indexOf('ad'), telefonIdx = baslik.indexOf('telefon'),
    aktifIdx = baslik.indexOf('aktif'), fotoIdx = baslik.indexOf('foto');
  var soforler = [];
  sayfaSatirlari_(sablonSheetGetir_(SEKME.SOFORLER), baslik.length).forEach(function (r) {
    if (r[aktifIdx] !== 'Evet') return;
    soforler.push({
      ad: r[adIdx],
      telefon: String(r[telefonIdx]).replace(/^'/, ''),
      foto: fotoGecerli_(r[fotoIdx]) ? r[fotoIdx] : ''
    });
  });
  return { ok: true, soforler: soforler };
}

// yaziEylemi_ kilidi altinda. Yeni kod yalniz yoneticiye doner, kayda yazilmaz.
function soforKodYenileIsle_(params, kimlik) {
  var kod = soforKodunuYenile_(params.ad);
  if (!kod) return { ok: false, hata: 'sofor_bulunamadi' };
  kayitEkle_('', kimlik.ad, 'sofor_kod_yenile', '', '', params.ad, params.istemci_islem_id);
  return { ok: true, kod: kod };
}
