// Veritabaninin gunluk yedegi (docs/features/09-finance.md 9.5): "Tarim Yedek" Sheet'inin klasorune gunde bir JSON
// dosyasi (geri yuklenebilen asil yedek) ve Sheet'in kendisi (okunur kopya: her public tablo bir sekme, bastan yazilir).
// Script Properties'e Iso elle girer (sohbete/repoya yazilmaz): Supabase adresi, servis anahtari, yedek Sheet ID'si.
var YEDEK_TABLOLARI_ = ['sezonlar', 'muhataplar', 'tarlalar', 'girdiler', 'girdi_dozlari', 'mazot_katsayilari',
  'gider_kategorileri', 'ayarlar', 'finansman_oranlari', 'mahsul_satis_tarihleri', 'yoneticiler', 'alimlar',
  'alim_kalemleri', 'odemeler', 'sayimlar', 'stok_hareketleri', 'kullanim_dagitimlari', 'kira_sozlesmeleri',
  'kira_tarlalari', 'kira_odemeleri', 'krediler', 'satislar',
  'tarla_mahsul_gecmisi', 'tarla_kadastro', 'tarla_hissedarlari', 'kredi_odemeleri', 'satis_tahsilatlari', 'gelirler',
  'tarla_kira_alicilari', 'cks_beyanlari', 'cks_urun_adlari', 'cks_ayarlari', 'mevduat_faizleri'];
// `isletme` semasinin asil tablolari (ayna_* Sheet'in kopyasidir): api.yedek_oku ile okunur, yalniz JSON'a yazilir.
// Kod ozetleri (sofor_bilgileri) veritabaninda atilir; cihaz_oturumlari ve islemler hic yedeklenmez.
var YEDEK_ISLETME_TABLOLARI_ = ['ciftlikler', 'kisiler', 'uyelikler', 'rol_izinleri', 'tarlalar', 'is_turleri', 'is_hizlari',
  'is_emirleri', 'is_girdileri', 'kayitlar', 'konumlar', 'servisler', 'makineler', 'bakim_planlari', 'bakim_kayitlari',
  'saat_okumalari', 'bakim_anlatimlari', 'makine_belgeleri', 'is_makineleri', 'ayarlar', 'sofor_bilgileri'];
var YEDEK_DOSYA_DESENI_ = /^Tarım Yedek (\d{4}-\d\d)-\d\d\.json$/;
var YEDEK_GUN_ = 14;
var YEDEK_AY_ = 12;
// Bundan az satiri olan tablo elle bosaltilmis olabilir; yedegi durdurmaz.
var YEDEK_BOSALMA_EN_AZ_ = 5;

// Kimlik numaralari yedek Sheet'ine kopyalanmaz.
function yedekGizliAlanlariAt_(satirlar) {
  return satirlar.map(function (s) {
    var kopya = Object.assign({}, s);
    delete kopya.tc_no;
    return kopya;
  });
}

// Sayfalama icin kararli siralama: birincil anahtar (cogu tabloda id).
var YEDEK_SIRA_ = { girdi_dozlari: 'girdi_id', ayarlar: 'anahtar', finansman_oranlari: 'gecerli_tarih', yoneticiler: 'kullanici_id',
  cks_urun_adlari: 'mahsul', mevduat_faizleri: 'hafta' };

// Yeni "sb_secret_..." anahtarlari JWT degildir: yalniz apikey basligiyla gonderilir. Eski service_role (eyJ...) JWT'si ikisiyle de gider.
function yedekBasliklari_(anahtar) {
  var b = { apikey: anahtar };
  if (anahtar.indexOf('eyJ') === 0) b.Authorization = 'Bearer ' + anahtar;
  return b;
}

function yedekOzellik_(ad) {
  var d = PropertiesService.getScriptProperties().getProperty(ad);
  if (!d) throw new Error('Script Properties eksik: ' + ad);
  return d;
}

function yedekTabloOku_(url, anahtar, tablo) {
  var sonuc = [], baslangic = 0, adim = 1000;
  while (true) {
    var yanit = UrlFetchApp.fetch(url + '/rest/v1/' + tablo + '?select=*&order=' + (YEDEK_SIRA_[tablo] || 'id') + '.asc', {
      headers: Object.assign(yedekBasliklari_(anahtar), { Range: baslangic + '-' + (baslangic + adim - 1), 'Range-Unit': 'items' }),
      muteHttpExceptions: true
    });
    var kod = yanit.getResponseCode();
    if (kod !== 200 && kod !== 206) throw new Error(tablo + ' okunamadi (HTTP ' + kod + ')');
    var parca = JSON.parse(yanit.getContentText('UTF-8'));
    sonuc = sonuc.concat(parca);
    if (parca.length < adim) return sonuc;
    baslangic += adim;
  }
}

// Yeni yedek oncekinin yarisindan kucukse suphelidir (veri kaybi / bos cekim): mevcut yedege dokunulmaz.
function yedekSupheliMi_(yeniToplam, oncekiToplam) {
  return oncekiToplam > 0 && yeniToplam < oncekiToplam * 0.5;
}

// oncekiMetin: Durum sekmesindeki son satir ('girdiler: 28 | gelirler: 0'). Doluyken simdi bos gelen tablolar.
function yedekBosalanlar_(oncekiMetin, sayilar) {
  return String(oncekiMetin || '').split(' | ').map(function (p) {
    var i = p.lastIndexOf(': ');
    return { tablo: p.slice(0, i), sayi: Number(p.slice(i + 2)) || 0 };
  }).filter(function (p) {
    return p.sayi >= YEDEK_BOSALMA_EN_AZ_ && sayilar[p.tablo] === 0;
  }).map(function (p) { return p.tablo; });
}

// Son YEDEK_GUN_ dosya ve son YEDEK_AY_ ayin ilk dosyasi kalir; gerisinin adlari doner. Baska adli dosyaya dokunulmaz.
function yedekSilinecekler_(adlar) {
  var yedekler = adlar.filter(function (a) { return YEDEK_DOSYA_DESENI_.test(a); }).sort().reverse();
  var kalan = {}, ayinIlki = {}, aylar = [];
  yedekler.slice(0, YEDEK_GUN_).forEach(function (a) { kalan[a] = true; });
  yedekler.forEach(function (a) {
    var ay = YEDEK_DOSYA_DESENI_.exec(a)[1];
    if (!ayinIlki[ay]) aylar.push(ay);
    ayinIlki[ay] = a; // yeniden eskiye gidilir: sonda ayin ilk dosyasi kalir
  });
  aylar.slice(0, YEDEK_AY_).forEach(function (ay) { kalan[ayinIlki[ay]] = true; });
  return yedekler.filter(function (a) { return !kalan[a]; });
}

function yedekKlasoru_(ss) {
  var klasorler = DriveApp.getFileById(ss.getId()).getParents();
  return klasorler.hasNext() ? klasorler.next() : DriveApp.getRootFolder();
}

// Gunun dosyasini yazar; ancak ondan sonra ayni gunun eski dosyasi ve suresi dolanlar cop kutusuna gider.
function yedekDosyasiYaz_(klasor, zaman, tablolar) {
  var ad = 'Tarım Yedek ' + Utilities.formatDate(zaman, 'Europe/Istanbul', 'yyyy-MM-dd') + '.json';
  var eskiler = [], it = klasor.getFiles();
  while (it.hasNext()) { var f = it.next(); if (YEDEK_DOSYA_DESENI_.test(f.getName())) eskiler.push(f); }
  klasor.createFile(ad, JSON.stringify({ surum: 1, zaman: zaman.toISOString(), tablolar: tablolar }), 'application/json');
  var silinecek = yedekSilinecekler_(eskiler.map(function (f) { return f.getName(); }).concat([ad]));
  eskiler.forEach(function (f) {
    if (f.getName() === ad || silinecek.indexOf(f.getName()) > -1) f.setTrashed(true);
  });
}

// Bugunun (Istanbul) geri yuklenebilen dosyasi var mi (ayna/Gecis.gs).
function gunYedegiVarMi_() {
  var ad = 'Tarım Yedek ' + Utilities.formatDate(new Date(), 'Europe/Istanbul', 'yyyy-MM-dd') + '.json';
  var it = yedekKlasoru_(SpreadsheetApp.openById(yedekOzellik_('YEDEK_SHEET_ID'))).getFiles();
  while (it.hasNext()) if (it.next().getName() === ad) return true;
  return false;
}

function yedekIsletmeOku_(tablo) {
  var yanit = supabaseServisRpc_('yedek_oku', { p_tablo: tablo });
  if (!yanit || yanit.ok !== true || !Array.isArray(yanit.satirlar)) throw new Error('isletme.' + tablo + ' okunamadi');
  return yanit.satirlar;
}

function finansYedegiAl_() {
  mevduatFaiziniDene_(); // haftalik TCMB faizi; hatasi yedegi durdurmaz (finans/MevduatFaizi.gs)
  var url = yedekOzellik_('SUPABASE_URL'), anahtar = PropertiesService.getScriptProperties().getProperty('SUPABASE_SERVICE_KEY');
  if (!anahtar) throw new Error('Script Properties eksik: servis anahtari');
  var ss = SpreadsheetApp.openById(yedekOzellik_('YEDEK_SHEET_ID'));
  // 1) Once hepsini oku (hicbir yere henuz yazma).
  var zaman = new Date(), veri = {}, dosya = {}, sayi = {}, toplam = 0;
  YEDEK_TABLOLARI_.forEach(function (tablo) {
    veri[tablo] = dosya['public.' + tablo] = yedekGizliAlanlariAt_(yedekTabloOku_(url, anahtar, tablo));
    sayi[tablo] = veri[tablo].length;
    toplam += sayi[tablo];
  });
  YEDEK_ISLETME_TABLOLARI_.forEach(function (tablo) {
    dosya['isletme.' + tablo] = yedekGizliAlanlariAt_(yedekIsletmeOku_(tablo));
    sayi['isletme.' + tablo] = dosya['isletme.' + tablo].length;
  });
  // 2) Suphe kontrolu.
  var durum = ss.getSheetByName('Durum') || ss.insertSheet('Durum');
  var son = durum.getLastRow(), onceki = son > 0 ? Number(durum.getRange(son, 3).getValue()) || 0 : 0;
  if (yedekSupheliMi_(toplam, onceki)) {
    throw new Error('Yedek DURDURULDU: toplam satir ' + onceki + ' iken ' + toplam + ' oldu. Mevcut yedege dokunulmadi. Supabase verisini kontrol et.');
  }
  var bosalan = son > 0 ? yedekBosalanlar_(durum.getRange(son, 2).getValue(), sayi) : [];
  if (bosalan.length) {
    throw new Error('Yedek DURDURULDU: bosalan tablo var (' + bosalan.join(', ') + '). Mevcut yedege dokunulmadi. Supabase verisini kontrol et.');
  }
  // 3) Geri yuklenebilen dosya, sonra okunur Sheet.
  yedekDosyasiYaz_(yedekKlasoru_(ss), zaman, dosya);
  YEDEK_TABLOLARI_.forEach(function (tablo) {
    var satirlar = veri[tablo];
    var sayfa = ss.getSheetByName(tablo) || ss.insertSheet(tablo);
    sayfa.clear();
    if (satirlar.length) {
      var kolonlar = Object.keys(satirlar[0]);
      var deger = [kolonlar].concat(satirlar.map(function (s) {
        return kolonlar.map(function (k) { var v = s[k]; return v === null || v === undefined ? '' : (typeof v === 'object' ? JSON.stringify(v) : v); });
      }));
      sayfa.getRange(1, 1, deger.length, kolonlar.length).setValues(deger);
    }
  });
  var sayilar = Object.keys(sayi).map(function (t) { return t + ': ' + sayi[t]; });
  var an = zaman.toISOString();
  durum.appendRow([an, sayilar.join(' | '), toplam]);
  var yaz = UrlFetchApp.fetch(url + '/rest/v1/ayarlar?on_conflict=anahtar', {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: Object.assign(yedekBasliklari_(anahtar), { Prefer: 'resolution=merge-duplicates,return=minimal' }),
    payload: JSON.stringify([{ anahtar: 'son_yedek_zamani', deger: an, guncelleme_zamani: an }])
  });
  if (yaz.getResponseCode() >= 300) throw new Error('son_yedek_zamani yazilamadi (HTTP ' + yaz.getResponseCode() + ')');
  return sayilar;
}

// Her gece 02:00 (Europe/Istanbul). Eski yedek tetikleyicilerini temizler.
function gunlukYedekKur_() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'finansYedegiAl_') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('finansYedegiAl_').timeBased().inTimezone('Europe/Istanbul').everyDays(1).atHour(2).create();
}
