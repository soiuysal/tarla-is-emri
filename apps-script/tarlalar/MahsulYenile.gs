// Guncel mahsulu veritabanindan (tek kayit: tarla_mahsul_gecmisi) Sheet'e tasir.
// Sheet'teki mahsul bir kopyadir: harita rengi ve hazir dozlar onu okur.
// Supabase adresi ve servis anahtari Script Properties'tedir (YedekFinans.gs).

// dbSatirlari: [{ tarla_id, mahsul, tarla_mahsul_gecmisi: [..] }]. -> [{ satir, mahsul }]
// Tarihli kaydi olmayan tarlaya dokunulmaz; zorunluKodlar (az once
// degistirilen tarlalar) kaydi kalmasa da yazilir.
function mahsulSheetFarklari_(baslik, veri, dbSatirlari, zorunluKodlar) {
  var kodaGore = {};
  dbSatirlari.forEach(function (r) { kodaGore[r.tarla_id] = r; });
  var farklar = [];
  veri.forEach(function (s, i) {
    var kod = s[baslik.indexOf('tarla_id')];
    var r = kodaGore[kod];
    if (!r) return;
    var kayitli = r.tarla_mahsul_gecmisi && r.tarla_mahsul_gecmisi.length > 0;
    if (!kayitli && zorunluKodlar.indexOf(kod) === -1) return;
    var yeni = r.mahsul || '';
    if (String(s[baslik.indexOf('mahsul')] || '') !== yeni) farklar.push({ satir: i, mahsul: yeni });
  });
  return farklar;
}

function veritabaniIstegi_(yol, secenek) {
  var url = yedekOzellik_('SUPABASE_URL');
  var anahtar = PropertiesService.getScriptProperties().getProperty('SUPABASE_SERVICE_KEY');
  if (!anahtar) throw new Error('Veritabani anahtari ayarlanmamis (Script Properties).');
  var istek = {
    method: secenek ? 'post' : 'get',
    headers: yedekBasliklari_(anahtar),
    muteHttpExceptions: true
  };
  if (secenek) {
    istek.contentType = 'application/json';
    istek.payload = JSON.stringify(secenek);
  }
  var yanit = UrlFetchApp.fetch(url + '/rest/v1/' + yol, istek);
  var kod = yanit.getResponseCode();
  // Hata metnine adres ya da anahtar konmaz.
  if (kod < 200 || kod >= 300) throw new Error('Veritabani istegi basarisiz (HTTP ' + kod + ')');
  var metin = yanit.getContentText('UTF-8');
  return metin ? JSON.parse(metin) : null;
}

// Cagiran script kilidini tutar. Degisen hucre sayisini dondurur.
function mahsulSheetiYenile_(zorunluKodlar) {
  veritabaniIstegi_('rpc/guncel_mahsul_yenile', {});
  var dbSatirlari = veritabaniIstegi_('tarlalar?select=tarla_id,mahsul,tarla_mahsul_gecmisi(id)' +
    '&tarla_mahsul_gecmisi.ekim_tarihi=not.is.null&limit=1000');
  var sheet = sablonSheetGetir_(SEKME.TARLALAR);
  var baslik = BASLIKLAR.Tarlalar;
  var sonSatir = sheet.getLastRow();
  if (sonSatir < 2) return 0;
  var veri = sheet.getRange(2, 1, sonSatir - 1, baslik.length).getValues();
  var farklar = mahsulSheetFarklari_(baslik, veri, dbSatirlari, zorunluKodlar || []);
  var kolon = baslik.indexOf('mahsul') + 1;
  farklar.forEach(function (f) { sheet.getRange(f.satir + 2, kolon).setValue(f.mahsul); });
  // Kilit birakilmadan ve onay penceresi beklemeden Sheet'e islensin.
  if (farklar.length) SpreadsheetApp.flush();
  return farklar.length;
}

// yaziEylemi_ kilidi altinda cagrilir.
function mahsulYenileIsle_(params) {
  var kodlar = Array.isArray(params.tarla_ids) ? params.tarla_ids.map(String) : [];
  try {
    return { ok: true, guncellenen: mahsulSheetiYenile_(kodlar) };
  } catch (err) {
    console.error(err.message);
    return { ok: false, hata: 'veritabani_yok' };
  }
}

// Ileri tarihli ekimler gunu gelince haritaya yansisin diye her gece calisir; Girdiler sekmesini de onarir.
function gunlukMahsulYenile() {
  var yer = kayitYeri_();
  if (yer === 'vt') { veritabaniIstegi_('rpc/guncel_mahsul_yenile', {}); return; } // haritaya veritabani tetikleyicisi tasir
  if (yer !== 'sheet') return;
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) return;
  try {
    // Urunler: elle degistirilen satir da duzelir (denetci yalniz iz degisince bakar).
    try { girdiSheetiYenile_(); } catch (e) { console.error(e.message); }
    mahsulSheetiYenile_([]);
  } finally {
    lock.releaseLock();
  }
}

// Menuden bir kez calistirilir.
function gunlukMahsulKur() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'gunlukMahsulYenile') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('gunlukMahsulYenile').timeBased().inTimezone('Europe/Istanbul')
    .everyDays(1).atHour(0).nearMinute(30).create();
  gunlukMahsulYenile();
  SpreadsheetApp.getUi().alert('Gunluk mahsul guncellemesi kuruldu.');
}
