// Token dogrulama (CLAUDE.md bolum 7.1). Yonetici tokeni Script Properties'te
// (YONETICI_TOKEN) durur, sofor tokenleri Soforler sekmesindedir. Okunan
// tokenler 5 dakika CacheService'te tutulur. Token'lar hic loglanmaz.

function tokenDogrula_(token) {
  if (!token) return null;

  var cache = CacheService.getScriptCache();
  var cacheKey = 'tok_' + token;
  var onbellek = cache.get(cacheKey);
  if (onbellek) return JSON.parse(onbellek);

  var sonuc = null;
  var yoneticiToken = PropertiesService.getScriptProperties().getProperty('YONETICI_TOKEN');
  if (yoneticiToken && token === yoneticiToken) {
    sonuc = { rol: 'yonetici', ad: 'Yonetici' };
  } else {
    var sheet = sablonSheetGetir_(SEKME.SOFORLER);
    var baslik = BASLIKLAR.Soforler;
    var sonSatir = sheet.getLastRow();
    if (sonSatir > 1) {
      var veriler = sheet.getRange(2, 1, sonSatir - 1, baslik.length).getValues();
      var no = soforSatirNo_(veriler, baslik, token);
      if (no > -1) sonuc = { rol: 'sofor', ad: veriler[no][baslik.indexOf('ad')] };
    }
  }

  if (sonuc) cache.put(cacheKey, JSON.stringify(sonuc), 300);
  return sonuc;
}

// Anahtarin etkin soforu: once Soforler.token, yoksa kayit veritabanindayken giris yapmis telefonlar.
// Onlarin yalniz ozeti bilinir; geri donuste (ayna/Gecis.gs) Script Property 'cihazlar_<kisi_id>' olarak yazilir.
function soforSatirNo_(veriler, baslik, token) {
  var tokenIdx = baslik.indexOf('token'), aktifIdx = baslik.indexOf('aktif'), kisiIdx = baslik.indexOf('kisi_id');
  for (var i = 0; i < veriler.length; i++) if (token && veriler[i][tokenIdx] === token && veriler[i][aktifIdx] === 'Evet') return i;
  var cihazlar = cihazOzetleri_(), kisiler = Object.keys(cihazlar);
  if (!token || !kisiler.length) return -1;
  var ozet = sha256Hex_(token);
  var kisi = kisiler.filter(function (k) { return cihazlar[k].split(',').indexOf(ozet) > -1; })[0];
  for (var j = 0; kisi && j < veriler.length; j++) if (veriler[j][kisiIdx] === kisi && veriler[j][aktifIdx] === 'Evet') return j;
  return -1;
}

function cihazOzetleri_() {
  var hepsi = PropertiesService.getScriptProperties().getProperties(), sonuc = {};
  Object.keys(hepsi).forEach(function (k) { if (k.indexOf('cihazlar_') === 0) sonuc[k.slice(9)] = hepsi[k]; });
  return sonuc;
}

// Yonetici tokeni yoksa uretir ve bir kerelik gosterir (repoya hic yazilmaz).
function yoneticiTokeniGosterVeyaUret() {
  var props = PropertiesService.getScriptProperties();
  var token = props.getProperty('YONETICI_TOKEN');
  if (!token) {
    token = rastgeleToken_(32);
    props.setProperty('YONETICI_TOKEN', token);
  }
  SpreadsheetApp.getUi().alert('Yonetici tokeni (bu menuden istediginde tekrar gorebilirsin, kimseyle paylasma):\n\n' + token);
}
