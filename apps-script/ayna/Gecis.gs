// Tek gecis: kaydin yerini Sheet'ten veritabanina tasir, gerekirse geri getirir (docs/features/13-copy.md).
// Kural: yazma hep tek yerde aciktir. Gecis surerken Apps Script tarafi KAYIT_YERI = 'gecis' ile kapali kalir;
// telefonlar isteklerini saklar. Menuden calisir: "Gecis" alt menusu.
// Script Properties: GECIS_PROVA (son temiz provanin gunu), GECIS_BASLADI (ms), GECIS_YON ('vt' | 'geri'),
// 'cihazlar_<kisi_id>' (geri donuste: gecisten sonra giris yapan telefonlarin ozetleri, platform/Auth.gs),
// GECIS_ZAMANI (gecisin Istanbul saati; sonradan degisen sofor kodlarini bulmak icin).

var GECIS_SEKMELERI = ['Tarlalar', 'Is_Turleri', 'Is_Hizlari', 'Ayarlar', 'Soforler', 'Konumlar', 'Is_Emirleri', 'Servisler', 'Makineler',
  'Bakim_Planlari', 'Bakim_Kayitlari', 'Saat_Okumalari', 'Bakim_Anlatimlari', 'Makine_Belgeleri', 'Is_Makineleri', 'Kayitlar'];
var GECIS_SURE_MS = 7 * 60000; // Apps Script'in en uzun calisma suresinden (6 dk) fazla: o calisma artik bitmistir
var GECIS_GUN_KOLONLARI = ['planlanan_tarih', 'bitis_tarihi', 'sigorta_bitis', 'garanti_bitis', 'muayene_bitis', 'tarih'];
var GECIS_AN_KOLONLARI = ['zaman', 'baslama_zamani', 'tamamlanma_zamani', 'son_guncelleme'];
// Veritabaninda durmayan hucreler: satirin kimligiyle eslestirilip Sheet'te oldugu gibi birakilir.
var GECIS_KORUNAN = { Tarlalar: { anahtar: 'tarla_id', kolonlar: ['ada', 'parsel'] }, Soforler: { anahtar: 'kisi_id', kolonlar: ['token', 'kod', 'link'] } };

function gecisOzellikleri_() { return PropertiesService.getScriptProperties(); }
function gecisHatasi_(mesaj) { return { ok: false, mesaj: mesaj }; }

// ---- Sheet -> veritabani ----

function gecisHamSatirlar_(sekme) {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(sekme);
  if (!sheet) return [];
  var baslik = BASLIKLAR[sekme].slice(0, sheet.getMaxColumns()), cihazlar = sekme === 'Soforler' ? cihazOzetleri_() : {};
  return sayfaSatirlari_(sheet, baslik.length).map(function (r, i) {
    var veri = {};
    baslik.forEach(function (k, j) { veri[k] = r[j]; });
    if (sekme === 'Soforler') { // giris bilgisi yalniz ozet olarak gider
      if (veri.token) veri.token_ozet = sha256Hex_(veri.token);
      if (veri.kod !== '' && veri.kod !== undefined && veri.kod !== null) {
        veri.kod_tuz = Utilities.getUuid();
        veri.kod_ozet = sha256Hex_(veri.kod_tuz + ('0000' + veri.kod).slice(-4));
      }
      if (cihazlar[veri.kisi_id]) veri.cihaz_ozetleri = cihazlar[veri.kisi_id];
      delete veri.token;
      delete veri.kod;
    }
    return { satir: i + 2, veri: veri };
  });
}

function gecisListeMetni_(liste, yaz) {
  return liste.slice(0, 15).map(yaz).join('\n') + (liste.length > 15 ? '\n… ve ' + (liste.length - 15) + ' tane daha' : '');
}

// Kopyayi tazeler, sekmeleri tasir, sonucu kopyayla karsilastirir. Veritabaninda kayit yerini degistirmez.
function gecisAktar_() {
  var kopya = aynaTumunuIt_();
  if (!kopya.ok) return gecisHatasi_('Kopya gönderilemedi (' + kopya.basarisiz.join(', ') + ').');
  for (var i = 0; i < GECIS_SEKMELERI.length; i++) {
    var y = supabaseServisRpc_('tasima_yaz', { p_ciftlik_kod: CIFTLIK_KODU, p_sekme: GECIS_SEKMELERI[i], p_satirlar: gecisHamSatirlar_(GECIS_SEKMELERI[i]) });
    if (!y || y.ok !== true) return gecisHatasi_(GECIS_SEKMELERI[i] + ' sekmesi gönderilemedi (' + (y && y.hata) + ').');
  }
  var u = supabaseServisRpc_('tasima_uygula', { p_ciftlik_kod: CIFTLIK_KODU });
  if (u && u.hata === 'sorun_var') {
    return gecisHatasi_('Düzeltilmesi gereken hücreler (' + u.sorunlar.length + '):\n' + gecisListeMetni_(u.sorunlar, function (s) {
      return s.sekme + ' sekmesi, satır ' + s.satir + ', sütun ' + s.sutun + ': ' + s.kod;
    }));
  }
  if (!u || u.ok !== true) return gecisHatasi_('Kayıtlar yerleştirilemedi (' + (u && u.hata) + ').');
  var k = supabaseServisRpc_('tasima_karsilastir', { p_ciftlik_kod: CIFTLIK_KODU });
  if (!k || k.ok !== true) return gecisHatasi_('Karşılaştırma yapılamadı (' + (k && k.hata) + ').');
  if (k.farklar.length) {
    return gecisHatasi_('Eski ve yeni kayıtlar aynı değil (' + k.farklar.length + '):\n' + gecisListeMetni_(k.farklar, function (f) {
      return f.sekme + ', ' + f.anahtar + ', ' + f.alan;
    }));
  }
  return { ok: true, sayilar: u.sayilar };
}

function gecisProvasi_() {
  if (!kayitSheetteMi_()) return gecisHatasi_('Kayıtlar şu anda Sheet\'te tutulmuyor; prova yapılamaz.');
  var o = gecisOzellikleri_();
  o.deleteProperty('GECIS_PROVA');
  var y = gecisAktar_();
  if (!y.ok) return gecisHatasi_('Prova temiz değil. Canlıda hiçbir şey değişmedi.\n\n' + y.mesaj);
  o.setProperty('GECIS_PROVA', aynaIstanbulGunu_());
  return { ok: true, mesaj: 'Prova temiz: her kayıt karşılaştırıldı, fark yok. Canlıda hiçbir şey değişmedi.\n\n' +
    Object.keys(y.sayilar).map(function (t) { return t + ': ' + y.sayilar[t]; }).join('\n') };
}

// ---- kapali araligin yonetimi ----

function gecisBaslat_(yon) {
  var o = gecisOzellikleri_();
  o.setProperty('GECIS_BASLADI', String(Date.now()));
  o.setProperty('GECIS_YON', yon);
  o.setProperty('KAYIT_YERI', 'gecis');
}

function gecisKapat_(yer) {
  var o = gecisOzellikleri_();
  o.setProperty('KAYIT_YERI', yer);
  o.deleteProperty('GECIS_YON');
  return gecisHavaTetikleyicisi_(yer === 'vt');
}

// Kurulamazsa eklenecek uyari doner; hava eksik kalir, kayitlar etkilenmez.
function gecisHavaTetikleyicisi_(kur) {
  try {
    ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'havaDoldur') ScriptApp.deleteTrigger(t); });
    if (kur) ScriptApp.newTrigger('havaDoldur').timeBased().everyMinutes(15).create();
    return '';
  } catch (e) {
    return '\n\nHava bilgisi zamanlayıcısı kurulamadı; işlere hava yazılmaz. "Geçişi yap" menüsünü yeniden çalıştırınca tamamlanır.';
  }
}

function gecisVtYeri_() {
  var y = supabaseServisRpc_('kayit_yeri', { p_ciftlik_kod: CIFTLIK_KODU });
  return y && y.ok === true ? y.kayit_yeri : null;
}

// Yaniti kaybolan istek islenmis olabilir: gercek deger okunur.
function gecisVtYeriYap_(yer) {
  var y = supabaseServisRpc_('kayit_yeri_degistir', { p_ciftlik_kod: CIFTLIK_KODU, p_yer: yer });
  return (y && y.ok === true) || gecisVtYeri_() === yer;
}

var GECIS_ASILI = 'Veritabanına ulaşılamıyor. Kayıt şu anda kapalı, telefonlar girilenleri saklıyor. 10 dakika sonra bu menüyü yeniden çalıştır; kaldığı yerden tamamlanır ya da geri alınır.';

// Telefonlarin kullandigi yayin yeni kodu mu calistiriyor? Menuler son kodu, yayin ise dagitilmis surumu calistirir:
// eski surum KAYIT_YERI'ni bilmez ve yazmaya devam ederdi. Bilinmeyen `cift` degerini yalniz yeni kod reddeder.
function gecisYayinGuncelMi_() {
  try {
    var ayar = UrlFetchApp.fetch(ORTAK_SOFOR_LINKI.split('?')[0] + 'js/platform/config.js', { muteHttpExceptions: true }).getContentText();
    var adres = /API_URL:\s*'(https:[^']+)'/.exec(ayar);
    var y = JSON.parse(UrlFetchApp.fetch(adres[1] + '?action=sofor_profilleri&cift=yok', { muteHttpExceptions: true }).getContentText());
    return y.ok === false && y.hata === 'yetkisiz';
  } catch (e) { return false; }
}

// Yarida kesilmis bir calisma varsa sonuclandirir.
function gecisYarimKalan_(vazgec) {
  var o = gecisOzellikleri_();
  if (Date.now() - (Number(o.getProperty('GECIS_BASLADI')) || 0) < GECIS_SURE_MS) return gecisHatasi_('Geçiş şu anda sürüyor. 10 dakika sonra yeniden dene.');
  if (o.getProperty('GECIS_YON') === 'geri') {
    if (!vazgec) return gecisGeriDoldur_();
    // Veritabanindaki satirlara dokunulmamisti: geri donus bitemiyorsa cikis yolu budur.
    if (!gecisVtYeriYap_('vt')) return gecisHatasi_(GECIS_ASILI);
    return { ok: true, mesaj: 'Yarıda kalan geri dönüşten vazgeçildi. Kayıtlar veritabanında, uygulama çalışıyor.' + gecisKapat_('vt') };
  }
  var yer = gecisVtYeri_();
  if (!yer) return gecisHatasi_(GECIS_ASILI);
  var uyari = gecisKapat_(yer);
  return yer === 'vt' ? { ok: true, mesaj: 'Yarıda kalan geçiş tamamlandı. Kayıtlar artık veritabanında.' + uyari }
    : gecisHatasi_('Yarıda kalan geçiş geri alındı, kayıtlar Sheet\'te. İstersen yeniden başlat.');
}

function gecisYap_() {
  var yer = kayitYeri_();
  if (yer === 'vt') return gecisHatasi_('Kayıtlar zaten veritabanında.' + gecisHavaTetikleyicisi_(true));
  if (yer === 'gecis') return gecisYarimKalan_(true);
  var o = gecisOzellikleri_();
  if (o.getProperty('GECIS_PROVA') !== aynaIstanbulGunu_()) return gecisHatasi_('Önce bugün temiz bir prova gerekiyor: "Prova yap".');
  if (!gunYedegiVarMi_()) return gecisHatasi_('Bugünün yedek dosyası bulunamadı. Önce "Yedegi simdi al" menüsünü çalıştır.');
  if (!gecisYayinGuncelMi_()) return gecisHatasi_('Telefonların kullandığı yayın yeni sürümde değil ya da ona ulaşılamadı. Önce yayın güncellenmeli.');

  gecisBaslat_('vt');
  var y;
  try {
    // Kilidi almis bir yazma varsa bitmesi beklenir; sonrakiler 'gecis'i gorup durur (kilitliEylem_).
    var kilit = LockService.getScriptLock();
    if (kilit.tryLock(60000)) { kilit.releaseLock(); y = gecisAktar_(); } else y = gecisHatasi_('Süren bir kayıt bitmedi.');
  } catch (e) {
    y = gecisHatasi_('Beklenmeyen hata: ' + e.message);
  }
  if (!y.ok) {
    gecisKapat_('sheet'); // veritabani hic acilmadi
    return gecisHatasi_('Geçiş yapılmadı, kayıtlar Sheet\'te ve her şey eskisi gibi çalışıyor.\n\n' + y.mesaj);
  }
  o.setProperty('GECIS_ZAMANI', Utilities.formatDate(new Date(), 'Europe/Istanbul', "yyyy-MM-dd'T'HH:mm:ss"));
  if (!gecisVtYeriYap_('vt')) {
    if (!gecisVtYeriYap_('sheet')) return gecisHatasi_(GECIS_ASILI);
    gecisKapat_('sheet');
    return gecisHatasi_('Geçiş yapılmadı: veritabanı açılamadı. Kayıtlar Sheet\'te ve her şey eskisi gibi çalışıyor.');
  }
  return { ok: true, mesaj: 'Geçiş tamam. Kayıtlar artık veritabanında; bu dosya eski hâliyle arşiv olarak kalıyor.' + gecisKapat_('vt') };
}

// ---- veritabani -> Sheet ----

// Sheets'in sayiya, tarihe ya da formule cevirecegi metin tek tirnakla yazilir.
function gecisMetni_(s) {
  return s !== '' && (/^[^A-Za-zÇĞİÖŞÜçğıöşü]/.test(s) || /^[A-Za-zÇĞİÖŞÜçğıöşü]{3,8}[ .\/-]?\d/.test(s) || /^(true|false|doğru|yanlış)$/i.test(s)) ? "'" + s : s;
}

function gecisHucre_(kolon, v) {
  if (v === null || v === undefined || v === '') return '';
  if (typeof v === 'object') return JSON.stringify(v);
  if (typeof v !== 'string') return v;
  if (GECIS_GUN_KOLONLARI.indexOf(kolon) > -1 && /^\d{4}-\d\d-\d\d$/.test(v)) return new Date(v + 'T12:00:00+03:00');
  if (GECIS_AN_KOLONLARI.indexOf(kolon) > -1 && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d$/.test(v)) return new Date(v + '+03:00');
  if (kolon === 'deger' && /^(0|[1-9]\d{0,8})(\.\d+)?$/.test(v)) return Number(v); // ayar ve yuzde: Sheet'te sayi
  return kolon === 'kisi_id' ? v : gecisMetni_(v);
}

function gecisSekmeYaz_(sekme, satirlar) {
  var sheet = sablonSheetGetir_(sekme), baslik = BASLIKLAR[sekme];
  var eksik = baslik.length - sheet.getMaxColumns();
  if (eksik > 0) sheet.insertColumnsAfter(sheet.getMaxColumns(), eksik);
  var eski = {}, korunan = GECIS_KORUNAN[sekme];
  if (korunan) sayfaSatirlari_(sheet, baslik.length).forEach(function (r) { eski[r[baslik.indexOf(korunan.anahtar)]] = r; });
  var birimler = sekme === 'Is_Emirleri' ? gecisBirimleri_() : null;
  var degerler = satirlar.map(function (s) {
    var once = korunan && eski[s[korunan.anahtar]];
    var satir = baslik.map(function (k, j) {
      if (korunan && korunan.kolonlar.indexOf(k) > -1) return !once ? '' : k === 'ada' || k === 'parsel' ? gecisHucre_(k, once[j]) : once[j]; // "12/3" tarih olmasin
      return gecisHucre_(k, s[k]);
    });
    if (birimler) satir[baslik.indexOf('toplam_ozet')] = toplamOzetMetni_(baslik, satir, birimler);
    return satir;
  });
  var eskiSatir = Math.max(sheet.getLastRow() - 1, 0);
  var eksikSatir = degerler.length + 1 - sheet.getMaxRows();
  if (eksikSatir > 0) sheet.insertRowsAfter(sheet.getMaxRows(), eksikSatir);
  // Once uzerine yazilir, sonra yalniz artan satirlar bosaltilir: arada kesilirse korunan hucreler kaybolmaz.
  if (degerler.length) {
    var alan = sheet.getRange(2, 1, degerler.length, baslik.length);
    // Acilir liste, listede artik olmayan eski adlari reddederdi; sonunda yeniden kurulur.
    if (sekme === 'Is_Emirleri') alan.clearDataValidations();
    alan.setValues(degerler);
  }
  if (eskiSatir > degerler.length) sheet.getRange(degerler.length + 2, 1, eskiSatir - degerler.length, baslik.length).clearContent();
  SpreadsheetApp.flush();
  // Baslik disindaki sutunlarda kalan elle yazilmis hucre sayilmaz.
  var dolu = sayfaSatirlari_(sheet, baslik.length).filter(function (r) { return r.some(function (h) { return h !== '' && h !== undefined; }); }).length;
  if (dolu !== degerler.length) throw new Error(sekme + ' eksik yazildi');
}

function gecisBirimleri_() {
  var b = BASLIKLAR.Girdiler, birimler = {};
  sayfaSatirlari_(sablonSheetGetir_('Girdiler'), b.length).forEach(function (r) { birimler[r[b.indexOf('girdi_adi')]] = r[b.indexOf('birim')]; });
  return birimler;
}

// Gecisten sonra giris yapan telefonlar cikmasin: anahtarlarinin ozeti kisiyle birlikte saklanir.
function gecisCihazlariYaz_(cihazlar) {
  var o = gecisOzellikleri_(), sheettekiler = {}, kisiler = {}, b = BASLIKLAR.Soforler;
  Object.keys(cihazOzetleri_()).forEach(function (k) { o.deleteProperty('cihazlar_' + k); });
  sayfaSatirlari_(sablonSheetGetir_(SEKME.SOFORLER), b.length).forEach(function (r) { if (r[b.indexOf('token')]) sheettekiler[sha256Hex_(r[b.indexOf('token')])] = true; });
  cihazlar.forEach(function (c) { if (!sheettekiler[c.token_ozet]) (kisiler[c.kisi_id] = kisiler[c.kisi_id] || []).push(c.token_ozet); });
  // Bir ozellik en cok 9 KB: kisi basina son 100 giris.
  Object.keys(kisiler).forEach(function (k) { o.setProperty('cihazlar_' + k, kisiler[k].slice(-100).join(',')); });
}

// Gecisten sonra eklenen ya da kodu degisen etkin sofore yeni kod: kodun kendisi veritabaninda yok, yalniz ozeti var.
function gecisKodlariTamamla_(kayitlar) {
  var o = gecisOzellikleri_(), gecisAni = o.getProperty('GECIS_ZAMANI') || '';
  var degisen = {};
  kayitlar.forEach(function (k) {
    if (String(k.zaman) < gecisAni) return;
    if (k.eylem === 'ayar_kod') degisen[k.sofor] = true;
    if (k.eylem === 'sofor_kod_yenile' || k.eylem === 'sofor_ekle') degisen[k.deger] = true;
  });
  var sheet = sablonSheetGetir_(SEKME.SOFORLER), b = BASLIKLAR.Soforler, verilen = [];
  sayfaSatirlari_(sheet, b.length).forEach(function (r, i) {
    var ad = r[b.indexOf('ad')];
    if (!r[b.indexOf('token')]) {
      sheet.getRange(i + 2, b.indexOf('token') + 1).setValue(rastgeleToken_(32));
      sheet.getRange(i + 2, b.indexOf('link') + 1).setValue(ORTAK_SOFOR_LINKI);
    }
    if (r[b.indexOf('kod')] !== '' && !degisen[ad]) return;
    var kod = rastgeleKod_();
    koduYaz_(sheet, i + 2, kod);
    if (r[b.indexOf('aktif')] === 'Evet') verilen.push(ad + ': ' + kod);
  });
  return verilen;
}

function gecisGeriDon_() {
  var yer = kayitYeri_();
  if (yer === 'sheet') return gecisHatasi_('Kayıtlar zaten Sheet\'te.');
  return yer === 'gecis' ? gecisYarimKalan_() : gecisGeriDoldur_();
}

// Iki taraf da kapaliyken butun sekmeler veritabanindan bastan yazilir. Bozulursa kayit veritabaninda kalir.
function gecisGeriDoldur_() {
  gecisBaslat_('geri');
  if (!gecisVtYeriYap_('sheet')) return gecisVtdeKal_('Veritabanı kapatılamadı.');
  var kodlar;
  try {
    var arsiv = {};
    GECIS_SEKMELERI.concat('Cihazlar').forEach(function (sekme) { // once hepsi okunur
      var y = supabaseServisRpc_('arsiv_oku', { p_ciftlik_kod: CIFTLIK_KODU, p_sekme: sekme });
      if (!y || y.ok !== true || !Array.isArray(y.satirlar)) throw new Error(sekme + ' okunamadi');
      arsiv[sekme] = y.satirlar;
    });
    if (!arsiv.Tarlalar.length) throw new Error('arsiv bos');
    GECIS_SEKMELERI.forEach(function (sekme) { gecisSekmeYaz_(sekme, arsiv[sekme]); });
    gecisCihazlariYaz_(arsiv.Cihazlar);
    kodlar = gecisKodlariTamamla_(arsiv.Kayitlar);
  } catch (e) {
    return gecisVtdeKal_(e.message);
  }
  gecisKapat_('sheet');
  var uyari = '';
  [isEmirleriAcilirListeler_, function () { girdiKilitliYenile_(30000); }, aynaTumunuIt_].forEach(function (is) {
    try { is(); } catch (e) { uyari = '\n\nSon düzenlemelerden biri yapılamadı; "Kopyayı baştan kur" menüsünü çalıştır.'; }
  });
  return { ok: true, mesaj: 'Geri dönüş tamam. Kayıtlar yeniden Sheet\'te.' +
    (kodlar.length ? '\n\nYeni giriş kodu verilen şoförler (kodu sen ilet):\n' + kodlar.join('\n') : '') + uyari };
}

function gecisVtdeKal_(neden) {
  if (!gecisVtYeriYap_('vt')) return gecisHatasi_(GECIS_ASILI);
  gecisKapat_('vt');
  return gecisHatasi_('Geri dönüş yapılmadı (' + neden + '). Kayıtlar veritabanında, uygulama çalışmaya devam ediyor.');
}

// ---- menu ----

function gecisSor_(baslik, metin) {
  var ui = SpreadsheetApp.getUi();
  return ui.alert(baslik, metin, ui.ButtonSet.YES_NO) === ui.Button.YES;
}

function gecisProvasi() { SpreadsheetApp.getUi().alert(gecisProvasi_().mesaj); }

function gecisYap() {
  if (!gecisSor_('Geçişi yap', 'Kayıtlar veritabanına taşınacak ve bu Sheet arşiv olacak. Birkaç dakika sürer; bu sırada telefonlar girilenleri saklar. Başlansın mı?')) return;
  SpreadsheetApp.getUi().alert(gecisYap_().mesaj);
}

function gecisGeriDon() {
  if (!gecisSor_('Sheet\'e geri dön', 'Bütün sekmeler veritabanındaki güncel kayıtlarla yeniden yazılacak ve kayıt Sheet\'e dönecek. Başlansın mı?')) return;
  SpreadsheetApp.getUi().alert(gecisGeriDon_().mesaj);
}
