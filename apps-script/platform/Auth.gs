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
      var adIdx = baslik.indexOf('ad'), tokenIdx = baslik.indexOf('token'), aktifIdx = baslik.indexOf('aktif');
      for (var i = 0; i < veriler.length; i++) {
        if (veriler[i][tokenIdx] && veriler[i][tokenIdx] === token && veriler[i][aktifIdx] === 'Evet') {
          sonuc = { rol: 'sofor', ad: veriler[i][adIdx] };
          break;
        }
      }
    }
  }

  if (sonuc) cache.put(cacheKey, JSON.stringify(sonuc), 300);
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
