// Girdiler sekmesi veritabanindan dolar: urunun asli finansin `girdiler` tablosudur (goc 042, docs/features/02-data-model.md 2.4).
// Listede fiyat, alim ve stok yoktur. Sekmeye yazan tek yer burasidir; elle duzenleme gece geri alinir.
// Sekme degisince her zamanki gibi Supabase kopyasina itilir (13-copy.md).

// Bos ya da eksik cevap gecersizdir: sekme asla yanlislikla bosaltilmaz.
function girdiListesiGecerli_(y) {
  return !!y && y.ok === true && Array.isArray(y.satirlar) && y.satirlar.length > 0 &&
    y.satirlar.every(function (s) { return !!s && !!s.girdi_adi && !!s.birim; });
}

// Cagiran script kilidini tutar. Donus { ok, degisti, ozet }; basarisizsa sekmeye dokunulmaz.
function girdiSheetiYenile_() {
  var y = supabaseServisRpc_('girdi_listesi', { p_ciftlik_kod: CIFTLIK_KODU });
  if (!girdiListesiGecerli_(y)) return { ok: false, degisti: false };
  var baslik = BASLIKLAR.Girdiler;
  var sheet = sablonSheetGetir_(SEKME.GIRDILER);
  var mevcut = sayfaSatirlari_(sheet, baslik.length);
  var bos = function () { return baslik.map(function () { return ''; }); };
  var yeni = y.satirlar.map(function (s) {
    return baslik.map(function (k) {
      var v = s[k] === undefined || s[k] === null ? '' : s[k];
      return typeof v === 'string' ? duzMetin_(v) : v;
    });
  });
  while (yeni.length < mevcut.length) yeni.push(bos()); // artan eski satirlar ayni yazmada bosalir
  if (JSON.stringify(yeni) === JSON.stringify(mevcut)) return { ok: true, degisti: false, ozet: y.ozet };
  // "10-10-10" gibi adlar tarihe donmesin.
  ['girdi_adi', 'kategori', 'birim'].forEach(function (k) {
    sheet.getRange(2, baslik.indexOf(k) + 1, yeni.length, 1).setNumberFormat('@');
  });
  sheet.getRange(2, 1, yeni.length, baslik.length).setValues(yeni);
  SpreadsheetApp.flush();
  return { ok: true, degisti: true, ozet: y.ozet };
}

// 5 dakikalik denetcinin sonunda: iz degismediyse hicbir istek yapilmaz (tetikleyici suresi sinirli).
function girdiIzleGerekirse_(ozet) {
  var o = PropertiesService.getScriptProperties();
  if (!ozet || o.getProperty('girdi_ozet') === ozet) return;
  var sonuc = girdiKilitliYenile_(5000);
  if (!sonuc.ok) return; // iz saklanmaz: sonraki calisma yeniden dener
  o.setProperty('girdi_ozet', sonuc.ozet);
  if (sonuc.degisti) aynaIt_([SEKME.GIRDILER]);
}

function girdiKilitliYenile_(beklemeMs) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(beklemeMs)) return { ok: false, degisti: false };
  try { return girdiSheetiYenile_(); } finally { lock.releaseLock(); }
}

// Is formundan gelen urun sekmede yoksa (finansta az once eklenmis olabilir) liste bir kez yenilenir.
// Yazma kilidi altinda cagrilir. ekAdlar: listede olmasa da gecerli adlar (isin kendi urunleri).
function isSecenekleriTaze_(girdiler, ekAdlar) {
  var secenekler = isSecenekleriOku_();
  var eksik = (Array.isArray(girdiler) ? girdiler : []).some(function (g) {
    var ad = g && g.ad;
    return !!ad && (ekAdlar || []).indexOf(ad) === -1 && !secenekler.girdiler.some(function (x) { return x.ad === ad; });
  });
  if (!eksik) return secenekler;
  try { girdiSheetiYenile_(); } catch (e) { return secenekler; } // yenilenemezse is eski listeyle denetlenir
  return isSecenekleriOku_();
}

// Menu: hemen yeniler ve sekmeye elle duzenleme uyarisi koyar.
function girdileriYenile() {
  if (sheetMenusuKapali_()) return;
  var sonuc = girdiKilitliYenile_(30000);
  if (sonuc.ok) {
    PropertiesService.getScriptProperties().setProperty('girdi_ozet', sonuc.ozet);
    var sheet = sablonSheetGetir_(SEKME.GIRDILER);
    if (!sheet.getProtections(SpreadsheetApp.ProtectionType.SHEET).length) {
      sheet.protect().setWarningOnly(true).setDescription('Uygulamadan dolar: urunler Finans > Kalemler ekraninda duzenlenir');
    }
    aynaIt_([SEKME.GIRDILER]);
  }
  SpreadsheetApp.getUi().alert(sonuc.ok ? 'Girdiler guncel.' : 'Girdiler yenilenemedi, sekmeye dokunulmadi. Biraz sonra yeniden deneyin.');
}
