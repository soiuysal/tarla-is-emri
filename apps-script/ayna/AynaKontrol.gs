// Kopya denetimi: 5 dakikalik denetci, gece karsilastirmasi, kurulum menusu (13-copy.md).
var AYNA_SEYREK_MS = 13 * 60000; // 15 dakikada bir (her ucuncu calisma); tetikleyici biraz erken gelebilir
var AYNA_TETIKLEYICILERI = ['aynaDuzenlendi', 'aynaKontrol', 'aynaGeceKarsilastir'];

function aynaKirliSekmeler_() {
  var ozellikler = PropertiesService.getScriptProperties().getProperties();
  return aynaTumSekmeler_().filter(function (s) { return !!ozellikler['ayna_kirli_' + s]; });
}

// Satirlari gune bagli sekme verilen Istanbul gununde henuz itilmemis.
function aynaGunuEski_(sekme, gun, ozellikler) {
  var ozellik = AYNA_GUNLUK_SEKMELER[sekme];
  return !!ozellik && (ozellikler || PropertiesService.getScriptProperties().getProperties())[ozellik] !== gun;
}

// Butun calisma tek bellek: makine sekmeleri ve Tarlalar bir kez okunur (tetikleyici suresi sinirli).
function aynaKontrol() {
  if (!kayitSheetteMi_()) return { ok: true }; // kayit veritabaninda: kopya yok
  if (!supabaseAyarliMi_()) return { ok: false, hata: 'ayar_eksik' };
  aynaBellekAc_();
  var sonuc;
  try {
    sonuc = aynaKontrolEt_();
  } finally {
    aynaBellekKapat_();
  }
  try { girdiIzleGerekirse_(sonuc.girdiOzet); } catch (e) { /* sonraki calisma yeniden dener */ }
  return { ok: sonuc.ok };
}

// Ozellikler basta bir kez okunur. Arada baska bir calisma iterse eldeki ozet eskir: en fazla gereksiz bir itme
// olur (kopya eski okumayi yok sayar). Nabiz icin kirli liste yeniden okunur.
function aynaKontrolEt_() {
  var o = PropertiesService.getScriptProperties();
  var ozellikler = o.getProperties();
  var seyrekMs = Number(ozellikler.ayna_seyrek_ms) || 0;
  var seyrekSirasi = aynaBellekMs_() - seyrekMs >= AYNA_SEYREK_MS;
  aynaTumSekmeler_().forEach(function (sekme) {
    try {
      var kirli = !!ozellikler['ayna_kirli_' + sekme];
      if (!seyrekSirasi && AYNA_SEYREK_SEKMELER.indexOf(sekme) > -1 && !kirli &&
          !aynaGunuEski_(sekme, aynaIstanbulGunu_(), ozellikler)) return;
      var okunan = aynaOkuSekme_(sekme);
      var degisti = aynaOzetYap_(okunan.satirlar) !== ozellikler['ayna_ozet_' + sekme];
      if (degisti && AYNA_HESAP_KAYNAKLARI.indexOf(sekme) > -1) seyrekSirasi = true; // ham sekmeler once gelir
      if (kirli || degisti || aynaGunuEski_(sekme, okunan.gun, ozellikler)) {
        aynaGonder_(sekme, okunan);
      }
    } catch (e) {
      aynaKirliIsaretle_(sekme);
    }
  });
  if (seyrekSirasi) o.setProperty('ayna_seyrek_ms', String(aynaBellekMs_()));
  var nabiz = supabaseServisRpc_('ayna_nabiz', { p_ciftlik_kod: CIFTLIK_KODU, p_kirli: aynaKirliSekmeler_() });
  var tamam = !!(nabiz && nabiz.ok === true);
  if (tamam && !aynaKirliSekmeler_().length) o.deleteProperty('ayna_ag_hatasi_ms'); // devre kapanir
  return { ok: tamam, girdiOzet: tamam ? nabiz.girdi_ozet : undefined };
}

// Deger esitligi: anahtar sirasindan bagimsiz.
function aynaKanonik_(x) {
  if (Array.isArray(x)) return '[' + x.map(aynaKanonik_).join(',') + ']';
  if (x && typeof x === 'object') {
    return '{' + Object.keys(x).sort().map(function (k) { return JSON.stringify(k) + ':' + aynaKanonik_(x[k]); }).join(',') + '}';
  }
  return JSON.stringify(x === undefined ? null : x);
}

// Bir sekmenin yuku ile kopyadaki satirlari anahtar bazinda karsilastirir.
function aynaFarklari_(yuk, kopya) {
  var harita = {}, farkli = [];
  kopya.forEach(function (s) { harita[s.anahtar] = aynaKanonik_(s.veri); });
  var gorulen = {};
  yuk.forEach(function (s) {
    gorulen[s.anahtar] = true;
    if (harita[s.anahtar] !== aynaKanonik_(s.veri)) farkli.push(s.anahtar);
  });
  Object.keys(harita).forEach(function (k) { if (!gorulen[k]) farkli.push(k); });
  return farkli;
}

function aynaDurumSatiri_(sekme, sonuc, fark, ornek) {
  var sheet = sablonSheetGetir_(SEKME.SENKRON_DURUMU);
  if (sheet.getLastRow() === 0) sheet.appendRow(BASLIKLAR.Senkron_Durumu);
  sheet.appendRow([Utilities.formatDate(new Date(), 'Europe/Istanbul', "yyyy-MM-dd'T'HH:mm:ss"), sekme, sonuc, fark, ornek || '']);
}

// Gece 03:30: kopya Sheet ile ayni mi? Fark varsa o sekme bastan itilir, yoneticiye tek e-posta (yalniz sayilar).
// Yeniden itme basarisizsa Senkron_Durumu'na ek 'hata' satiri, e-posta "onarılamadı" der.
// Soforler karsilastirilmaz: kisiler isletme.kisiler'de durur, ayna tablosu yoktur (ayna_oku reddeder).
// Gune bagli sekme bugun itilmemisse once itilir: dunun satirlari fark degildir.
// Bellek acilmaz: her sekme kendi kopyasindan hemen once okunur, arada yapilan yazma fark gorunmesin.
function aynaGeceKarsilastir() {
  if (!kayitSheetteMi_()) return { ok: true };
  if (!supabaseAyarliMi_()) return { ok: false, hata: 'ayar_eksik' };
  var toplam = 0, onarilan = [], onarilamayan = [];
  aynaTumSekmeler_().forEach(function (sekme) {
    if (sekme === 'Soforler') return;
    try {
      if (aynaGunuEski_(sekme, aynaIstanbulGunu_()) && !aynaIt_([sekme]).ok) { aynaDurumSatiri_(sekme, 'hata', 0, ''); return; }
      var okunan = aynaOkuSekme_(sekme);
      var kopya = supabaseServisRpc_('ayna_oku', { p_ciftlik_kod: CIFTLIK_KODU, p_sekme: sekme });
      if (!Array.isArray(kopya)) { aynaDurumSatiri_(sekme, 'hata', 0, ''); return; }
      var farklar = aynaFarklari_(okunan.satirlar, kopya);
      if (!farklar.length) { aynaDurumSatiri_(sekme, 'tamam', 0, ''); return; }
      toplam += farklar.length;
      aynaDurumSatiri_(sekme, 'fark', farklar.length, farklar[0]);
      if (aynaIt_([sekme]).ok) { onarilan.push(sekme); return; }
      onarilamayan.push(sekme);
      aynaDurumSatiri_(sekme, 'hata', 0, '');
    } catch (e) {
      try { aynaDurumSatiri_(sekme, 'hata', 0, ''); } catch (e2) { /* yut */ }
    }
  });
  var ozet = supabaseServisRpc_('golge_ozet', { p_ciftlik_kod: CIFTLIK_KODU });
  if (ozet && ozet.ok === true) aynaDurumSatiri_('golge_farklari', 'son_24_saat', ozet.son_24_saat, '');
  if (toplam > 0) {
    var eposta = ayarlarOkuMap_(sablonSheetGetir_(SEKME.AYARLAR)).yonetici_eposta;
    if (eposta) {
      var metin = 'Gece karşılaştırmasında ' + toplam + ' satır farkı bulundu (' + onarilan.concat(onarilamayan).join(', ') + ').';
      if (onarilan.length) metin += ' Yeniden gönderilen sekmeler: ' + onarilan.join(', ') + '.';
      if (onarilamayan.length) metin += ' Yeniden gönderilemeyen sekmeler: ' + onarilamayan.join(', ') + ' (5 dakikada bir yeniden denenir).';
      MailApp.sendEmail(eposta, onarilamayan.length ? 'Kopya farkı bulundu, onarılamadı' : 'Kopya farkı bulundu ve onarıldı',
        metin + ' Ayrıntı: Senkron_Durumu sekmesi.');
    }
  }
  return { ok: true, fark: toplam };
}

// Her tetikleyici bir kez: once eskileri silinir.
function aynaTetikleyicileriKur_() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (AYNA_TETIKLEYICILERI.indexOf(t.getHandlerFunction()) > -1) ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('aynaDuzenlendi').forSpreadsheet(SpreadsheetApp.getActiveSpreadsheet()).onEdit().create();
  ScriptApp.newTrigger('aynaKontrol').timeBased().everyMinutes(5).create();
  ScriptApp.newTrigger('aynaGeceKarsilastir').timeBased().inTimezone('Europe/Istanbul').atHour(3).nearMinute(30).everyDays(1).create();
}

function aynaTumunuIt_() {
  var o = PropertiesService.getScriptProperties();
  aynaTumSekmeler_().forEach(function (s) { o.deleteProperty('ayna_kirli_' + s); });
  return aynaIt_(aynaTumSekmeler_());
}

function aynaBildir_(sonuc) {
  SpreadsheetApp.getActiveSpreadsheet().toast(sonuc.ok ? 'Kopya gönderildi.' :
    'Bazı sekmeler gönderilemedi (' + sonuc.basarisiz.join(', ') + '); 5 dakikada bir yeniden denenir.');
}

function aynaAyarKontrol_() {
  if (supabaseAyarliMi_()) return true;
  SpreadsheetApp.getActiveSpreadsheet().toast('Önce Script Properties içine Supabase adresi ve servis anahtarı girilmeli.');
  return false;
}

// Menu: tetikleyicileri kurar, kisi kimliklerini yazar, her sekmeyi gonderir.
function kopyayiKur() {
  if (sheetMenusuKapali_()) return { ok: false, hata: 'kayit_yeri' };
  if (!aynaAyarKontrol_()) return { ok: false, hata: 'ayar_eksik' };
  aynaTetikleyicileriKur_();
  kisiKimligiGarantile_();
  var sonuc = aynaTumunuIt_();
  aynaBildir_(sonuc);
  return sonuc;
}

// Menu: tetikleyicilere dokunmadan her sekmeyi bastan gonderir.
function kopyayiBastanKur() {
  if (sheetMenusuKapali_()) return { ok: false, hata: 'kayit_yeri' };
  if (!aynaAyarKontrol_()) return { ok: false, hata: 'ayar_eksik' };
  var sonuc = aynaTumunuIt_();
  aynaBildir_(sonuc);
  return sonuc;
}
