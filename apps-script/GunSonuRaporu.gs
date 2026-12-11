// Gun sonu raporu: is basina mail yerine aksam tek ozet (docs/features/04-work-orders.md 4.7).

var GUN_SONU_ISARET_ = 'GUN_SONU_SON_RAPOR';
var AY_ADLARI_ = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];

// Tum zamanlar 'yyyy-MM-ddTHH:mm:ss' metni (Istanbul). Raporlanacak hareket yoksa null.
function gunSonuRaporuOlustur_(isler, kayitlar, onceki, simdi) {
  var hareketli = {};
  kayitlar.forEach(function (k) {
    if (k.zaman > onceki && k.zaman <= simdi && DURUM_EYLEMLERI.indexOf(k.eylem) > -1) hareketli[k.is_id] = true;
  });
  var bugun = simdi.slice(0, 10);

  // Geri alinan hareketler: isin simdiki durumuna bakildigi icin listeye girmez.
  var tamamlanan = isler.filter(function (i) { return hareketli[i.is_id] && i.durum === 'Tamamlandı'; });
  var suren = isler.filter(function (i) { return i.durum === 'Başlandı' || i.durum === 'Yarım kaldı'; });
  var surenHareketli = suren.filter(function (i) { return hareketli[i.is_id]; });
  if (!tamamlanan.length && !surenHareketli.length) return null;

  var bekleyen = isler.filter(function (i) { return i.durum === 'Yapılacak' && i.planlanan && i.planlanan <= bugun; });
  var da = yuvarla1_(bekleyen.reduce(function (t, i) { return t + (Number(i.alan_da) || 0); }, 0));

  var satirlar = [];
  if (tamamlanan.length) {
    satirlar.push('TAMAMLANAN');
    tamamlanan.forEach(function (i) {
      var z = i.tamamlanma;
      var saat = z.slice(0, 10) === bugun ? z.slice(11, 16) : z.slice(8, 10) + '.' + z.slice(5, 7) + ' ' + z.slice(11, 16);
      satirlar.push('- ' + (i.tamamlayan || '?') + ': ' + i.tarla + ', ' + i.is_turu + (z ? ' (' + saat + ')' : ''));
    });
    satirlar.push('');
  }
  if (suren.length) {
    satirlar.push('YARIM KALAN / DEVAM EDEN');
    suren.forEach(function (i) {
      satirlar.push('- ' + (i.baslayanlar ? i.baslayanlar + ': ' : '') + i.tarla + ', ' + i.is_turu +
        (i.ilerleme_yuzde ? ' (%' + i.ilerleme_yuzde + ')' : ''));
    });
    satirlar.push('');
  }
  satirlar.push('BEKLEYEN: ' + bekleyen.length + ' iş, ' + da + ' da');

  var ozet = tamamlanan.length ? tamamlanan.length + ' iş tamamlandı' : surenHareketli.length + ' iş sürüyor';
  var tarih = Number(bugun.slice(8, 10)) + ' ' + AY_ADLARI_[Number(bugun.slice(5, 7)) - 1];
  return { konu: 'Gün sonu: ' + ozet + ' (' + tarih + ')', govde: satirlar.join('\n') };
}

// Zamanlayicinin calistirdigi fonksiyon.
function gunSonuRaporuGonder() {
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var tz = Session.getScriptTimeZone();
    var metin = function (v, bicim) {
      return v instanceof Date ? Utilities.formatDate(v, tz, bicim || "yyyy-MM-dd'T'HH:mm:ss") : String(v || '');
    };
    var oku = function (sekme, baslik) {
      return sayfaSatirlari_(sablonSheetGetir_(sekme), baslik.length).map(function (r) {
        var o = {};
        baslik.forEach(function (k, n) { o[k] = r[n]; });
        return o;
      });
    };
    var ozellikler = PropertiesService.getScriptProperties();
    var simdi = metin(new Date());
    var onceki = ozellikler.getProperty(GUN_SONU_ISARET_) || simdi.slice(0, 10) + 'T00:00:00';
    var ayarlar = ayarlarOkuMap_(sablonSheetGetir_(SEKME.AYARLAR));

    if (ayarlar.gun_sonu_raporu !== 'Hayır' && ayarlar.yonetici_eposta) {
      var isler = oku(SEKME.IS_EMIRLERI, BASLIKLAR.Is_Emirleri).map(function (i) {
        i.durum = i.durum || 'Yapılacak';
        i.tamamlanma = metin(i.tamamlanma_zamani);
        i.planlanan = metin(i.planlanan_tarih, 'yyyy-MM-dd');
        return i;
      });
      var kayitlar = oku(SEKME.KAYITLAR, BASLIKLAR.Kayitlar).map(function (k) {
        k.zaman = metin(k.zaman);
        return k;
      });
      var rapor = gunSonuRaporuOlustur_(isler, kayitlar, onceki, simdi);
      // Gonderim hata verirse isaret ilerlemez; ayni isler yarinki rapora girer.
      if (rapor) MailApp.sendEmail(ayarlar.yonetici_eposta, rapor.konu, rapor.govde);
    }
    ozellikler.setProperty(GUN_SONU_ISARET_, simdi);
  } finally {
    lock.releaseLock();
  }
}

// Menuden bir kez calistirilir.
function gunSonuRaporuKur() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'gunSonuRaporuGonder') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('gunSonuRaporuGonder').timeBased().inTimezone('Europe/Istanbul')
    .everyDays(1).atHour(20).nearMinute(0).create();
  SpreadsheetApp.getUi().alert('Gun sonu raporu kuruldu. Hareket olan gunlerde 20:00 civarinda mail gelir.');
}
