// Gun sonu raporu: is basina mail yerine aksam tek ozet (docs/features/04-work-orders.md 4.7).

var GUN_SONU_ISARET_ = 'GUN_SONU_SON_RAPOR';
var AY_ADLARI_ = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];

// Tum zamanlar 'yyyy-MM-ddTHH:mm:ss' metni (Istanbul). Raporlanacak hareket yoksa null.
function gunSonuRaporuOlustur_(isler, kayitlar, onceki, simdi, birimler) {
  var hareketli = {};
  kayitlar.forEach(function (k) {
    if (k.zaman > onceki && k.zaman <= simdi && DURUM_EYLEMLERI.indexOf(k.eylem) > -1) hareketli[k.is_id] = true;
  });
  var bugun = simdi.slice(0, 10);

  // Geri alinan hareketler: isin simdiki durumuna bakildigi icin listeye girmez.
  var yeniTamam = isler.filter(function (i) { return hareketli[i.is_id] && i.durum === 'Tamamlandı'; });
  // Yonetici gecmis bir gune isaretlediyse (tamamlanma, onceki raporun gununden eski) is bugunun
  // sayilarina girmez; ayri bolumde, kendi tarihiyle listelenir. Dun gece cevrimdisi tamamlanip
  // bugun senkronlanan sofor isi eskimis sayilmaz (ayni gun).
  var pencereGunu = onceki.slice(0, 10);
  var gecmis = yeniTamam.filter(function (i) { return i.tamamlanma && i.tamamlanma.slice(0, 10) < pencereGunu; });
  var tamamlanan = yeniTamam.filter(function (i) { return gecmis.indexOf(i) === -1; });
  var suren = isler.filter(function (i) { return i.durum === 'Başlandı' || i.durum === 'Yarım kaldı'; });
  var surenHareketli = suren.filter(function (i) { return hareketli[i.is_id]; });
  if (!tamamlanan.length && !gecmis.length && !surenHareketli.length) return null;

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
  if (gecmis.length) {
    satirlar.push('GEÇMİŞ TARİHLİ (bugünün sayılarına girmez)');
    gecmis.forEach(function (i) {
      var z = i.tamamlanma;
      satirlar.push('- ' + (i.tamamlayan || '?') + ': ' + i.tarla + ', ' + i.is_turu +
        ' (' + z.slice(8, 10) + '.' + z.slice(5, 7) + '.' + z.slice(0, 4) + ' ' + z.slice(11, 16) + ')');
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

  var ozet = tamamlanan.length ? tamamlanan.length + ' iş tamamlandı' :
    surenHareketli.length ? surenHareketli.length + ' iş sürüyor' : gecmis.length + ' geçmiş iş işlendi';
  var tarih = Number(bugun.slice(8, 10)) + ' ' + AY_ADLARI_[Number(bugun.slice(5, 7)) - 1];
  return {
    konu: 'Gün sonu: ' + ozet + ' (' + tarih + ')', govde: satirlar.join('\n'),
    veri: gunSonuVerisi_(isler, tamamlanan, suren, bekleyen, bugun, birimler || {}, gecmis)
  };
}

// E-posta panosunun sayilari. "Bugun" yuzdesi alana gore. Sezon icin yuzde yok: butun isler girilmiyor.
function gunSonuVerisi_(isler, tamamlanan, suren, bekleyen, bugun, birimler, gecmis) {
  var da = function (liste) { return liste.reduce(function (t, i) { return t + (Number(i.alan_da) || 0); }, 0); };
  var yuzde = function (a, b) { return b ? Math.round(a * 100 / b) : 0; };
  var bitenDa = da(tamamlanan);
  var gunlukDa = bitenDa + da(suren) + da(bekleyen);
  var sezonBiten = isler.filter(function (i) { return i.durum === 'Tamamlandı'; }).length;

  var soforler = {}, girdiler = {}, kalan = {};
  tamamlanan.forEach(function (i) {
    var ad = i.tamamlayan || '?';
    var s = soforler[ad] || (soforler[ad] = { ad: ad, sayi: 0, da: 0, saatler: [] });
    s.sayi++;
    s.da += Number(i.alan_da) || 0;
    if (i.tamamlanma) s.saatler.push(i.tamamlanma);
    [1, 2, 3, 4, 5, 6].forEach(function (n) { // veritabaninda is basina 6 girdi (054)
      var girdi = i['girdi_' + n], doz = Number(i['doz_' + n]);
      if (girdi && doz) girdiler[girdi] = (girdiler[girdi] || 0) + doz * (Number(i.alan_da) || 0);
    });
  });
  bekleyen.forEach(function (i) {
    var k = kalan[i.is_turu] || (kalan[i.is_turu] = { is_turu: i.is_turu, sayi: 0, da: 0 });
    k.sayi++;
    k.da += Number(i.alan_da) || 0;
  });

  return {
    tarih: bugun,
    tamamlanan: tamamlanan, gecmis: gecmis || [], suren: suren,
    bitenDa: yuvarla1_(bitenDa), bekleyenSayi: bekleyen.length,
    bugun: { yuzde: yuzde(bitenDa, gunlukDa), biten: yuvarla1_(bitenDa), toplam: yuvarla1_(gunlukDa) },
    sezonBiten: sezonBiten,
    soforler: Object.keys(soforler).map(function (ad) {
      var s = soforler[ad];
      s.saatler.sort();
      return { ad: ad, sayi: s.sayi, da: yuvarla1_(s.da),
        ilk: (s.saatler[0] || '').slice(11, 16), son: (s.saatler[s.saatler.length - 1] || '').slice(11, 16) };
    }),
    girdiler: Object.keys(girdiler).map(function (ad) {
      return { ad: ad, miktar: yuvarla1_(girdiler[ad]), birim: birimler[ad] || '' };
    }),
    kalan: Object.keys(kalan).map(function (t) { kalan[t].da = yuvarla1_(kalan[t].da); return kalan[t]; })
  };
}

// Zamanlayicinin calistirdigi fonksiyon.
function gunSonuRaporuGonder() {
  if (kayitYeri_() === 'gecis') return; // isaret ilerlemez, yarinki rapora girer
  var ozellikler = PropertiesService.getScriptProperties();
  var simdi = gunSonuMetin_(new Date());
  var onceki = ozellikler.getProperty(GUN_SONU_ISARET_) || simdi.slice(0, 10) + 'T00:00:00';
  var v = gunSonuVeriOku_(onceki);
  if (v.ayarlar.gun_sonu_raporu !== 'Hayır' && v.ayarlar.yonetici_eposta) {
    var rapor = gunSonuRaporuOlustur_(v.isler, v.kayitlar, onceki, simdi, v.birimler);
    // Gonderim hata verirse isaret ilerlemez; ayni isler yarinki rapora girer.
    if (rapor) gunSonuMailGonder_(v, rapor, rapor.konu);
  }
  ozellikler.setProperty(GUN_SONU_ISARET_, simdi);
}

// Menuden: son 30 gunun hareketiyle ornek mail. Isarete dokunmaz.
function gunSonuOrnekGonder() {
  var simdi = gunSonuMetin_(new Date());
  var onceki = gunSonuMetin_(new Date(new Date().getTime() - 30 * 86400000));
  var v = gunSonuVeriOku_(onceki);
  var rapor = gunSonuRaporuOlustur_(v.isler, v.kayitlar, onceki, simdi, v.birimler);
  if (rapor && v.ayarlar.yonetici_eposta) gunSonuMailGonder_(v, rapor, 'ÖRNEK - ' + rapor.konu);
  SpreadsheetApp.getUi().alert(rapor ? 'Ornek rapor e-postana gonderildi.' : 'Son 30 gunde is hareketi yok, ornek olusturulamadi.');
}

function gunSonuMetin_(v, bicim) {
  return v instanceof Date
    ? Utilities.formatDate(v, Session.getScriptTimeZone(), bicim || "yyyy-MM-dd'T'HH:mm:ss")
    : String(v || '');
}

// Kilit yalniz okuma suresince tutulur; harita ve hava beklerken soforler yazabilir.
function gunSonuVeriOku_(onceki) {
  if (kayitYeri_() === 'vt') {
    var y = supabaseServisRpc_('gun_sonu_verisi', { p_ciftlik_kod: CIFTLIK_KODU, p_onceki: onceki || '' });
    if (!y || y.ok !== true) throw new Error('gun_sonu_verisi alinamadi');
    return y;
  }
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var oku = function (sekme, baslik) {
      return sayfaSatirlari_(sablonSheetGetir_(sekme), baslik.length).map(function (r) {
        var o = {};
        baslik.forEach(function (k, n) { o[k] = r[n]; });
        return o;
      });
    };
    var birimler = {};
    oku(SEKME.GIRDILER, BASLIKLAR.Girdiler).forEach(function (g) { birimler[g.girdi_adi] = g.birim; });
    return {
      ayarlar: ayarlarOkuMap_(sablonSheetGetir_(SEKME.AYARLAR)),
      birimler: birimler,
      tarlalar: oku(SEKME.TARLALAR, BASLIKLAR.Tarlalar),
      isler: oku(SEKME.IS_EMIRLERI, BASLIKLAR.Is_Emirleri).map(function (i) {
        i.durum = i.durum || 'Yapılacak';
        i.tamamlanma = gunSonuMetin_(i.tamamlanma_zamani);
        i.planlanan = gunSonuMetin_(i.planlanan_tarih, 'yyyy-MM-dd');
        return i;
      }),
      kayitlar: oku(SEKME.KAYITLAR, BASLIKLAR.Kayitlar).map(function (k) {
        // kayitEkle_ Istanbul saatini metin yazar; tablo onu kendi saat diliminde tarihe cevirir.
        // Ayni dilimle geri okununca yazilan saat aynen cikar.
        k.zaman = k.zaman instanceof Date
          ? Utilities.formatDate(k.zaman, SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone(), "yyyy-MM-dd'T'HH:mm:ss")
          : String(k.zaman || '');
        return k;
      })
    };
  } finally {
    lock.releaseLock();
  }
}

// Harita ya da hava alinamazsa yalniz o bolum duser, mail yine gider.
function gunSonuMailGonder_(v, rapor, konu) {
  var harita = null, hava = null;
  try {
    var isaretli = rapor.veri.tamamlanan.concat(rapor.veri.gecmis).map(function (i) { return { tarla_id: i.tarla_id, hal: 'biten' }; })
      .concat(rapor.veri.suren.map(function (i) { return { tarla_id: i.tarla_id, hal: 'suren' }; }))
      .concat(v.isler.filter(function (i) { return i.durum === 'Yapılacak' && i.planlanan && i.planlanan <= rapor.veri.tarih; })
        .map(function (i) { return { tarla_id: i.tarla_id, hal: 'bekleyen' }; }));
    harita = gunSonuHarita_(gunSonuHaritaNoktalari_(isaretli, v.tarlalar));
  } catch (err) {
    console.error('harita: ' + err.message);
  }
  try {
    hava = gunSonuHava_(rapor.veri.tarih);
  } catch (err) {
    console.error('hava: ' + err.message);
  }
  var mail = {
    to: v.ayarlar.yonetici_eposta, subject: konu, body: rapor.govde,
    htmlBody: gunSonuHtml_(rapor.veri, hava, !!harita)
  };
  if (harita) mail.inlineImages = { harita: harita };
  MailApp.sendEmail(mail);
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
