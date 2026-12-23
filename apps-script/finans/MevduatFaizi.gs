// Haftalik TL mevduat faizi: TCMB EVDS -> Supabase mevduat_faizleri (paranin maliyeti hesabi icin, 09 §9.3).
// Haftalik finans yedeginin basinda calisir; menuden elle de calistirilir. Hata metinlerinde anahtar ve adres yoktur.
// Script Properties'e Iso elle girer (sohbete/repoya yazilmaz): EVDS_API_KEY.
var EVDS_ADRESI_ = 'https://evds3.tcmb.gov.tr/igmevdsms-dis/';
var EVDS_MEVDUAT_SERISI_ = 'TP.TRY.MT02'; // 3 aya kadar vadeli TL mevduat, agirlikli ortalama

function evdsTarih_(iso) {
  var p = iso.split('-');
  return p[2] + '-' + p[1] + '-' + p[0];
}

// Sezon 1 Eylul'de baslar: her calismada sezon basindan bugune kadar istenir (kacan hafta kendiliginden tamamlanir).
function mevduatBaslangici_(bugunIso) {
  var yil = Number(bugunIso.slice(0, 4)), ay = Number(bugunIso.slice(5, 7));
  return (ay >= 9 ? yil : yil - 1) + '-09-01';
}

// EVDS cevabi -> [{ hafta: 'yyyy-MM-dd', brut_yuzde: sayi }]. Bos ya da bozuk satirlar atlanir.
function evdsMevduatSatirlari_(cevap) {
  var alan = EVDS_MEVDUAT_SERISI_.replace(/\./g, '_');
  return ((cevap && cevap.items) || []).map(function (x) {
    var t = /^(\d{2})-(\d{2})-(\d{4})$/.exec(String(x.Tarih || ''));
    var deger = x[alan] === null || x[alan] === undefined || x[alan] === '' ? NaN : Number(x[alan]);
    return t && deger > 0 && deger < 1000 ? { hafta: t[3] + '-' + t[2] + '-' + t[1], brut_yuzde: deger } : null;
  }).filter(function (x) { return x; });
}

function mevduatFaiziniAl_() {
  var evdsAnahtari = yedekOzellik_('EVDS_API_KEY');
  var url = yedekOzellik_('SUPABASE_URL'), anahtar = PropertiesService.getScriptProperties().getProperty('SUPABASE_SERVICE_KEY');
  if (!anahtar) throw new Error('Script Properties eksik: servis anahtari');
  var bugun = Utilities.formatDate(new Date(), 'Europe/Istanbul', 'yyyy-MM-dd');
  var yanit = UrlFetchApp.fetch(EVDS_ADRESI_ + 'series=' + EVDS_MEVDUAT_SERISI_ + '&startDate=' + evdsTarih_(mevduatBaslangici_(bugun))
    + '&endDate=' + evdsTarih_(bugun) + '&type=json', { headers: { key: evdsAnahtari }, muteHttpExceptions: true });
  if (yanit.getResponseCode() !== 200) throw new Error('TCMB faizi okunamadi (HTTP ' + yanit.getResponseCode() + ')');
  var cevap;
  try { cevap = JSON.parse(yanit.getContentText('UTF-8')); } catch (e) { throw new Error('TCMB cevabi anlasilamadi'); }
  var satirlar = evdsMevduatSatirlari_(cevap);
  if (!satirlar.length) throw new Error('TCMB cevabinda faiz yok');
  // stopaj_yuzde gonderilmez: yeni haftada ayardan gelir, kayitli haftada degismez.
  var yaz = UrlFetchApp.fetch(url + '/rest/v1/mevduat_faizleri?on_conflict=ciftlik_id,hafta', {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: Object.assign(yedekBasliklari_(anahtar), { Prefer: 'resolution=merge-duplicates,return=minimal' }),
    payload: JSON.stringify(satirlar)
  });
  if (yaz.getResponseCode() >= 300) throw new Error('Mevduat faizi yazilamadi (HTTP ' + yaz.getResponseCode() + ')');
  return satirlar.length;
}

// Yedegi durdurmaz: faiz alinamazsa son bilinen hafta kullanilmaya devam eder.
function mevduatFaiziniDene_() {
  try { return mevduatFaiziniAl_(); } catch (e) { console.warn('Mevduat faizi alinamadi: ' + e.message); return 0; }
}
