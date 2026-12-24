// Sofor ekleme, kod yenileme ve profil+kod girisi
// (docs/features/01-platform-api.md). Link herkes icin aynidir; gizli token
// linke yazilmaz, yalniz dogru ad+kod girisinden sonra istemciye doner.

var ORTAK_SOFOR_LINKI = 'https://soiuysal.github.io/tarla-is-emri/?s=sofor';

// Kod duz metin yazilir; yoksa Sheets "0427"yi 427 sayisina cevirir.
function koduYaz_(sheet, satirNo, kod) {
  sheet.getRange(satirNo, BASLIKLAR.Soforler.indexOf('kod') + 1).setNumberFormat('@').setValue(kod);
}

function yeniSoforEkle() {
  if (sheetMenusuKapali_()) return;
  var ui = SpreadsheetApp.getUi();
  var adCevap = ui.prompt('Yeni sofor', 'Soforun adini yazin:', ui.ButtonSet.OK_CANCEL);
  if (adCevap.getSelectedButton() !== ui.Button.OK || !adCevap.getResponseText()) return;
  var telefonCevap = ui.prompt('Yeni sofor', 'Telefon numarasi (istege bagli, bos gecilebilir):', ui.ButtonSet.OK_CANCEL);
  if (telefonCevap.getSelectedButton() !== ui.Button.OK) return;

  var sheet = sablonSheetGetir_(SEKME.SOFORLER);
  var baslik = BASLIKLAR.Soforler;
  var satirNo = sheet.getLastRow() + 1;
  var token = rastgeleToken_(32);
  var kod = rastgeleKod_();

  var satir = new Array(baslik.length).fill('');
  satir[baslik.indexOf('ad')] = adCevap.getResponseText().trim();
  satir[baslik.indexOf('telefon')] = telefonCevap.getResponseText().trim();
  satir[baslik.indexOf('token')] = token;
  satir[baslik.indexOf('aktif')] = 'Evet';
  satir[baslik.indexOf('link')] = ORTAK_SOFOR_LINKI;
  sheet.getRange(satirNo, 1, 1, baslik.length).setValues([satir]);
  koduYaz_(sheet, satirNo, kod);

  SpreadsheetApp.getUi().alert('Yeni sofor eklendi: ' + satir[baslik.indexOf('ad')] +
    '\nKodu: ' + kod +
    '\nLink (herkes icin ayni): ' + ORTAK_SOFOR_LINKI);
}

// Etkin sofore yeni kod yazar, kilit ve gunluk sayaci sifirlar. Sofor yoksa null.
function soforKodunuYenile_(ad) {
  var sheet = sablonSheetGetir_(SEKME.SOFORLER);
  var baslik = BASLIKLAR.Soforler;
  var veriler = sayfaSatirlari_(sheet, baslik.length);
  var adIdx = baslik.indexOf('ad'), aktifIdx = baslik.indexOf('aktif');
  for (var i = 0; i < veriler.length; i++) {
    if (ad && veriler[i][adIdx] === ad && veriler[i][aktifIdx] === 'Evet') {
      var yeniKod = rastgeleKod_();
      koduYaz_(sheet, i + 2, yeniKod);
      girisDenemeSifirla_(ad);
      gunlukSayaciSil_(ad);
      return yeniKod;
    }
  }
  return null;
}

function soforKoduYenile() {
  if (sheetMenusuKapali_()) return;
  var ui = SpreadsheetApp.getUi();
  var adCevap = ui.prompt('Sofor kodunu yenile', 'Soforun adini tam olarak yazin:', ui.ButtonSet.OK_CANCEL);
  if (adCevap.getSelectedButton() !== ui.Button.OK || !adCevap.getResponseText()) return;
  var ad = adCevap.getResponseText().trim();
  var yeniKod = soforKodunuYenile_(ad);
  ui.alert(yeniKod ? 'Yeni kod (' + ad + '): ' + yeniKod : 'Sofor bulunamadi: ' + ad);
}

// Profil+kod girisi icin kaba kuvvet kilidi (CLAUDE.md bolum 7/12 - token ve
// kod hic loglanmaz). Anahtarlar isim bazindadir, deneme sayisi ve kilit
// zaman damgasi CacheService'te tutulur.

function girisKilitliMi_(ad) {
  var cache = CacheService.getScriptCache();
  var acilisZamani = Number(cache.get('giris_kilit_' + ad));
  if (!acilisZamani) return { kilitli: false };
  var simdi = Math.floor(Date.now() / 1000);
  var kalanSaniye = acilisZamani - simdi;
  if (kalanSaniye <= 0) return { kilitli: false };
  return { kilitli: true, kalanSaniye: kalanSaniye };
}

function girisDenemesiKaydet_(ad) {
  var cache = CacheService.getScriptCache();
  var anahtar = 'giris_deneme_' + ad;
  var sayi = Number(cache.get(anahtar) || '0') + 1;
  if (sayi >= GIRIS_MAX_DENEME) {
    cache.put('giris_kilit_' + ad, String(Math.floor(Date.now() / 1000) + GIRIS_KILIT_SANIYE), GIRIS_KILIT_SANIYE);
    cache.remove(anahtar);
  } else {
    cache.put(anahtar, String(sayi), GIRIS_KILIT_SANIYE * 10);
  }
}

function girisDenemeSifirla_(ad) {
  var cache = CacheService.getScriptCache();
  cache.remove('giris_deneme_' + ad);
  cache.remove('giris_kilit_' + ad);
}

// Gunluk sinir: isim basina Turkiye gunune gore yanlis kod sayisi.
// CacheService en fazla 6 saat tuttugu icin Script Properties'te durur;
// yalniz var olan soforler icin yazilir (uydurma isimler depoyu dolduramaz).

function bugunTurkiye_() {
  return Utilities.formatDate(new Date(), 'Europe/Istanbul', 'yyyy-MM-dd');
}

function gunlukYanlisSayisi_(ad) {
  var ham = PropertiesService.getScriptProperties().getProperty('giris_gun_' + ad);
  if (!ham) return 0;
  var kayit = JSON.parse(ham);
  return kayit.gun === bugunTurkiye_() ? kayit.sayi : 0;
}

function gunlukYanlisEkle_(ad) {
  var kayit = { gun: bugunTurkiye_(), sayi: gunlukYanlisSayisi_(ad) + 1 };
  PropertiesService.getScriptProperties().setProperty('giris_gun_' + ad, JSON.stringify(kayit));
}

function gunlukSayaciSil_(ad) {
  PropertiesService.getScriptProperties().deleteProperty('giris_gun_' + ad);
}

// Netflix tarzi profil+kod girisi (CLAUDE.md bolum 8, tasarim dokumani
// 2026-12-09-sofor-girisi-design.md). token hic loglanmaz.

function eylemSoforProfilleri_() {
  var sheet = sablonSheetGetir_(SEKME.SOFORLER);
  var baslik = BASLIKLAR.Soforler;
  var sonSatir = sheet.getLastRow();
  var profiller = [];
  if (sonSatir > 1) {
    var veriler = sheet.getRange(2, 1, sonSatir - 1, baslik.length).getValues();
    var adIdx = baslik.indexOf('ad'), aktifIdx = baslik.indexOf('aktif'), fotoIdx = baslik.indexOf('foto');
    veriler.forEach(function (satir) {
      if (satir[aktifIdx] !== 'Evet') return;
      var profil = { ad: satir[adIdx] };
      if (fotoGecerli_(satir[fotoIdx])) profil.foto = satir[fotoIdx];
      profiller.push(profil);
    });
  }
  return { ok: true, profiller: profiller };
}

// Kilit kontrolu, karsilastirma ve sayac tek script kilidi altindadir;
// yoksa ayni anda gelen istekler 5 deneme sinirini asabilir.
function eylemSoforGirisi_(params) {
  var ad = params && params.ad;
  var kod = params && params.kod;
  if (!ad || !kod) return { ok: false, hata: 'eksik_parametre' };

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) return { ok: false, hata: 'mesgul' };
  try {
    return soforKoduDene_(ad, String(kod));
  } finally {
    lock.releaseLock();
  }
}

// Eski hucrelerde kod sayi olarak durabilir (427); bos hucre hicbir kodla
// eslesmez.
function kodEslesir_(hucre, kod) {
  if (hucre === '' || hucre === null || hucre === undefined) return false;
  return ('0000' + String(hucre)).slice(-4) === kod;
}

function soforKoduDene_(ad, kod) {
  if (gunlukYanlisSayisi_(ad) >= GIRIS_GUNLUK_SINIR) return { ok: false, hata: 'gunluk_sinir' };
  var kilit = girisKilitliMi_(ad);
  if (kilit.kilitli) return { ok: false, hata: 'kilitli', kalan_saniye: kilit.kalanSaniye };

  var sheet = sablonSheetGetir_(SEKME.SOFORLER);
  var baslik = BASLIKLAR.Soforler;
  var sonSatir = sheet.getLastRow();
  if (sonSatir > 1) {
    var veriler = sheet.getRange(2, 1, sonSatir - 1, baslik.length).getValues();
    var adIdx = baslik.indexOf('ad'), kodIdx = baslik.indexOf('kod'),
      tokenIdx = baslik.indexOf('token'), aktifIdx = baslik.indexOf('aktif');
    for (var i = 0; i < veriler.length; i++) {
      if (veriler[i][adIdx] === ad && veriler[i][aktifIdx] === 'Evet') {
        if (kodEslesir_(veriler[i][kodIdx], kod)) {
          girisDenemeSifirla_(ad);
          return { ok: true, token: veriler[i][tokenIdx] };
        }
        gunlukYanlisEkle_(ad);
        break;
      }
    }
  }
  girisDenemesiKaydet_(ad);
  return { ok: false, hata: 'kod_yanlis' };
}
