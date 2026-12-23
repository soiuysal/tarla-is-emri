// Finans verisinin haftalik yedegi: Supabase -> "Tarim Yedek" Sheet (her tablo bir sekme, bastan yazilir).
// Script Properties'e Iso elle girer (sohbete/repoya yazilmaz): Supabase adresi, servis anahtari, yedek Sheet ID'si.
var YEDEK_TABLOLARI_ = ['sezonlar', 'muhataplar', 'tarlalar', 'girdiler', 'girdi_dozlari', 'mazot_katsayilari',
  'gider_kategorileri', 'ayarlar', 'finansman_oranlari', 'mahsul_satis_tarihleri', 'yoneticiler', 'alimlar',
  'alim_kalemleri', 'odemeler', 'sayimlar', 'stok_hareketleri', 'kullanim_dagitimlari', 'kira_sozlesmeleri',
  'kira_tarlalari', 'kira_odemeleri', 'krediler', 'satislar',
  'tarla_mahsul_gecmisi', 'tarla_kadastro', 'tarla_hissedarlari', 'kredi_odemeleri', 'satis_tahsilatlari', 'gelirler',
  'tarla_kira_alicilari', 'mevduat_faizleri'];

// Kimlik numaralari yedek Sheet'ine kopyalanmaz.
function yedekGizliAlanlariAt_(satirlar) {
  return satirlar.map(function (s) {
    var kopya = Object.assign({}, s);
    delete kopya.tc_no;
    return kopya;
  });
}

// Sayfalama icin kararli siralama: birincil anahtar (cogu tabloda id).
var YEDEK_SIRA_ = { girdi_dozlari: 'girdi_id', ayarlar: 'anahtar', finansman_oranlari: 'gecerli_tarih', yoneticiler: 'kullanici_id', mevduat_faizleri: 'hafta' };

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

// Ustune yazmadan once Tarim Yedek dosyasinin tarihli kopyasi alinir; son 4 kopya tutulur, eskileri cop kutusuna gider.
function yedekKopyasiAl_(ss) {
  var dosya = DriveApp.getFileById(ss.getId());
  var klasorler = dosya.getParents();
  if (!klasorler.hasNext()) return;
  var klasor = klasorler.next();
  var onEk = 'Tarım Yedek kopya ';
  var ad = onEk + Utilities.formatDate(new Date(), 'Europe/Istanbul', 'yyyy-MM-dd');
  if (klasor.getFilesByName(ad).hasNext()) return; // ayni gun tekrar calistirmada kopya cogalmasin
  dosya.makeCopy(ad, klasor);
  var kopyalar = [], it = klasor.getFiles();
  while (it.hasNext()) { var f = it.next(); if (f.getName().indexOf(onEk) === 0) kopyalar.push(f); }
  kopyalar.sort(function (x, y) { return x.getName() < y.getName() ? 1 : -1; });
  kopyalar.slice(4).forEach(function (f) { f.setTrashed(true); });
}

function finansYedegiAl_() {
  mevduatFaiziniDene_(); // haftalik TCMB faizi; hatasi yedegi durdurmaz (finans/MevduatFaizi.gs)
  var url = yedekOzellik_('SUPABASE_URL'), anahtar = PropertiesService.getScriptProperties().getProperty('SUPABASE_SERVICE_KEY');
  if (!anahtar) throw new Error('Script Properties eksik: servis anahtari');
  var ss = SpreadsheetApp.openById(yedekOzellik_('YEDEK_SHEET_ID'));
  // 1) Once hepsini oku (Sheet'e henuz dokunma).
  var veri = {}, toplam = 0;
  YEDEK_TABLOLARI_.forEach(function (tablo) { veri[tablo] = yedekGizliAlanlariAt_(yedekTabloOku_(url, anahtar, tablo)); toplam += veri[tablo].length; });
  // 2) Suphe kontrolu.
  var durum = ss.getSheetByName('Durum') || ss.insertSheet('Durum');
  var son = durum.getLastRow(), onceki = son > 0 ? Number(durum.getRange(son, 3).getValue()) || 0 : 0;
  if (yedekSupheliMi_(toplam, onceki)) {
    throw new Error('Yedek DURDURULDU: toplam satir ' + onceki + ' iken ' + toplam + ' oldu. Mevcut yedege dokunulmadi. Supabase verisini kontrol et.');
  }
  // 3) Eski yedegin kopyasi, sonra uzerine yaz.
  yedekKopyasiAl_(ss);
  var sayilar = [];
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
    sayilar.push(tablo + ': ' + satirlar.length);
  });
  var zaman = new Date().toISOString();
  durum.appendRow([zaman, sayilar.join(' | '), toplam]);
  var yaz = UrlFetchApp.fetch(url + '/rest/v1/ayarlar?on_conflict=anahtar', {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: Object.assign(yedekBasliklari_(anahtar), { Prefer: 'resolution=merge-duplicates,return=minimal' }),
    payload: JSON.stringify([{ anahtar: 'son_yedek_zamani', deger: zaman, guncelleme_zamani: zaman }])
  });
  if (yaz.getResponseCode() >= 300) throw new Error('son_yedek_zamani yazilamadi (HTTP ' + yaz.getResponseCode() + ')');
  return sayilar;
}

// Her pazar 03:00 (Europe/Istanbul). Eski yedek tetikleyicilerini temizler.
function haftalikYedekKur_() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'finansYedegiAl_') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('finansYedegiAl_').timeBased().onWeekDay(ScriptApp.WeekDay.SUNDAY).atHour(3).create();
}
