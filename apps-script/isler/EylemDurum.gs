// "durum" eylemi: gorunur is emirleri + sofor konumlari + sunucu zamani +
// ayarlar (CLAUDE.md bolum 7.2, 7.3, 7.4).

// okunanAyarlar: cagiran Ayarlar'i zaten okuduysa (eylemTarlaIsleri_); verilmezse burada okunur.
function eylemDurum_(params, kimlik, okunanAyarlar) {
  var tz = Session.getScriptTimeZone();
  var bugun = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd');

  var tBaslik = BASLIKLAR.Tarlalar;
  var tarlalarSheet = sablonSheetGetir_(SEKME.TARLALAR);
  var tSon = tarlalarSheet.getLastRow();
  var tVeri = tSon > 1 ? tarlalarSheet.getRange(2, 1, tSon - 1, tBaslik.length).getValues() : [];
  var adToId = tarlaAdToIdHaritasi_(tBaslik, tVeri);

  var itBaslik = BASLIKLAR.Is_Turleri;
  var isTurleriSheet = sablonSheetGetir_(SEKME.IS_TURLERI);
  var itSon = isTurleriSheet.getLastRow();
  var itVeri = itSon > 1 ? isTurleriSheet.getRange(2, 1, itSon - 1, itBaslik.length).getValues() : [];
  var turToKisaltma = {};
  itVeri.forEach(function (r) { turToKisaltma[r[itBaslik.indexOf('is_turu')]] = r[itBaslik.indexOf('kisaltma')]; });

  var gBaslik = BASLIKLAR.Girdiler;
  var girdilerSheet = sablonSheetGetir_(SEKME.GIRDILER);
  var gSon = girdilerSheet.getLastRow();
  var gVeri = gSon > 1 ? girdilerSheet.getRange(2, 1, gSon - 1, gBaslik.length).getValues() : [];
  var girdiBirim = {};
  gVeri.forEach(function (r) { girdiBirim[r[gBaslik.indexOf('girdi_adi')]] = r[gBaslik.indexOf('birim')]; });

  var sheet = sablonSheetGetir_(SEKME.IS_EMIRLERI);
  var baslik = BASLIKLAR.Is_Emirleri;
  var sonSatir = sheet.getLastRow();
  var veriler = sonSatir > 1 ? sheet.getRange(2, 1, sonSatir - 1, baslik.length).getValues() : [];

  // Yonetici tarih araligi ile sorgulayabilir (bolum 7.2, 9).
  var tarihAraligi = (kimlik.rol === 'yonetici' && params.baslangic) ? {
    baslangic: params.baslangic, bitis: params.bitis || params.baslangic
  } : null;

  // Faaliyetler ekrani birlikte acilan isleri tek satirda gosterir.
  var gruplar = kimlik.rol === 'yonetici' && params.tumu ? isGruplari_() : null;
  // Arsiv: baslama / tamamlama zamanini sofor mu girdi, yonetici mi.
  var kaynaklar = gruplar ? isKaynaklari_() : null;

  var kullanim = isMakineKullanimi_();
  var makineGerekli = false;

  var isEmirleri = [];
  veriler.forEach(function (row) {
    var durum = row[baslik.indexOf('durum')] || 'Yapılacak';
    var tarihStr = tarihStrYap_(row[baslik.indexOf('planlanan_tarih')], tz);
    var sonGun = sonGun_(tarihStr, tarihStrYap_(row[baslik.indexOf('bitis_tarihi')], tz));

    var goster;
    if (kimlik.rol === 'yonetici' && params.tumu) {
      goster = true; // Faaliyetler ekrani: tarihi bos olanlar dahil tum isler
    } else if (tarihAraligi) {
      // Aralikli is, araligin herhangi bir gunu secilince gorunur.
      goster = !!tarihStr && tarihStr <= tarihAraligi.bitis && sonGun >= tarihAraligi.baslangic;
    } else if (durum === 'İptal') {
      goster = false;
    } else if (durum === 'Tamamlandı') {
      var tamamlanmaTarihStr = tarihStrYap_(row[baslik.indexOf('tamamlanma_zamani')], tz);
      goster = tamamlanmaTarihStr === bugun;
    } else {
      goster = tarihStr <= bugun; // Yapılacak / Başlandı / Yarım kaldı
    }
    if (!goster) return;

    var isTuru = row[baslik.indexOf('is_turu')];
    var alanDa = Number(row[baslik.indexOf('alan_da')]) || 0;

    var girdilerListesi = [];
    [['girdi_1', 'doz_1'], ['girdi_2', 'doz_2'], ['girdi_3', 'doz_3']].forEach(function (cift) {
      var gAdi = row[baslik.indexOf(cift[0])];
      if (!gAdi) return;
      var doz = row[baslik.indexOf(cift[1])];
      girdilerListesi.push({
        ad: gAdi,
        doz: doz,
        birim: girdiBirim[gAdi] || '',
        toplam: doz !== '' && doz != null ? yuvarla1_(Number(doz) * alanDa) : ''
      });
    });

    var isEmri = {
      is_id: row[baslik.indexOf('is_id')],
      tarla_id: isEmriTarlaId_(baslik, row, adToId),
      planlanan_tarih: tarihStr,
      is_turu: isTuru,
      kisaltma: turToKisaltma[isTuru] || '',
      alt_tur: row[baslik.indexOf('alt_tur')],
      alan_da: alanDa,
      girdiler: girdilerListesi,
      plan_notu: row[baslik.indexOf('plan_notu')],
      durum: durum,
      ilerleme_yuzde: row[baslik.indexOf('ilerleme_yuzde')],
      baslayanlar: row[baslik.indexOf('baslayanlar')],
      baslama_zamani: zamanStr_(row[baslik.indexOf('baslama_zamani')], tz),
      tamamlayan: row[baslik.indexOf('tamamlayan')],
      tamamlanma_zamani: zamanStr_(row[baslik.indexOf('tamamlanma_zamani')], tz),
      sofor_notu: row[baslik.indexOf('sofor_notu')],
      su_lt_da: suGoster_(row[baslik.indexOf('su_lt_da')])
    };
    // Bitis tarihi yalniz yoneticiye gider (bolum 7.3).
    if (kimlik.rol === 'yonetici') isEmri.bitis_tarihi = sonGun > tarihStr ? sonGun : '';
    // Tamamlanma havasi yalniz yoneticiye gider (bolum 4.9).
    if (kimlik.rol === 'yonetici') isEmri.hava = tamamlamaHavasiNesnesi_(baslik, row);
    if (gruplar) {
      var kaynak = kaynaklar[isEmri.is_id] || {};
      isEmri.grup_id = gruplar[isEmri.is_id] || '';
      isEmri.baslama_kaynagi = isEmri.baslama_zamani ? kaynak.baslama || '' : '';
      isEmri.tamamlama_kaynagi = isEmri.tamamlanma_zamani ? kaynak.tamamlama || '' : '';
    }
    // Makine alanlari yalniz makineli islerde; sofor yalniz kendi secimini gorur.
    var planli = planliListe_(row[baslik.indexOf('planli_makineler')]);
    var kullanilan = kullanim[isEmri.is_id] || [];
    if (planli.length || kullanilan.length) {
      makineGerekli = true;
      isEmri.planli_makineler = planli;
      if (kimlik.rol === 'yonetici') {
        isEmri.makine_kullanimi = kullanilan;
      } else {
        var benim = kullanilan.filter(function (k) { return k.sofor === kimlik.ad; })[0];
        if (benim) isEmri.makinem = { traktor_id: benim.traktor_id, ekipman_id: benim.ekipman_id };
      }
    }
    isEmirleri.push(isEmri);
  });

  var ayarlar = okunanAyarlar || ayarlarOkuMap_(sablonSheetGetir_(SEKME.AYARLAR));

  var sonuc = {
    ok: true,
    sunucu_zamani: Utilities.formatDate(new Date(), tz, "yyyy-MM-dd'T'HH:mm:ss"),
    yenileme_saniye: Number(ayarlar.yenileme_saniye) || 20,
    kullanici_adi: kimlik.ad,
    is_emirleri: isEmirleri,
    konumlar: konumlariGetir_(tz),
    // Okuma kaynagi anahtari (docs/features/08-offline-pwa.md 8.5); kopya da ayni kurali uygular.
    okuma_kaynagi: ayarlar.okuma_kaynagi || 'sheet'
  };
  if (makineGerekli) {
    // Sofor yalniz secilebilir makineleri alir; yonetici gecmis icin hepsini.
    var liste = kimlik.rol === 'yonetici' ? makineSatirlari_(SEKME.MAKINELER) : secilebilirMakineler_();
    var sorular = kimlik.rol === 'sofor' ? saatSorulari_(liste) : {};
    sonuc.makineler = liste.map(function (m) {
      var o = { makine_id: m.makine_id, ad: m.ad, tur: m.tur };
      var s = sorular[m.makine_id];
      if (s) {
        o.saat_sor = true;
        o.son_saat = s.son_saat;
        o.son_saat_tarihi = s.son_saat_tarihi;
        if (s.bakima_kalan_saat !== undefined) o.bakima_kalan_saat = s.bakima_kalan_saat;
      }
      return o;
    });
  }
  // Operasyon Sheet linki sadece yoneticiye gonderilir; repoda hic yer
  // almaz, sadece kimlik dogrulanmis API yanitinda doner (CLAUDE.md
  // bolum 1, 9 ve 12).
  if (kimlik.rol === 'yonetici') {
    sonuc.sheet_url = SpreadsheetApp.getActiveSpreadsheet().getUrl();
  }
  return sonuc;
}

// Isin son gunu: bitis tarihi bos ya da baslangictan onceyse tek gunluktur.
function sonGun_(baslangic, bitis) {
  return bitis > baslangic ? bitis : baslangic;
}

function tarihStrYap_(deger, tz) {
  if (!deger) return '';
  if (deger instanceof Date) return Utilities.formatDate(deger, tz, 'yyyy-MM-dd');
  return String(deger);
}

function zamanStr_(deger, tz) {
  if (!deger) return '';
  if (deger instanceof Date) return Utilities.formatDate(deger, tz, "yyyy-MM-dd'T'HH:mm:ss");
  return String(deger);
}

function ayarlarOkuMap_(sheet) {
  var sonSatir = sheet.getLastRow();
  var sonuc = {};
  if (sonSatir > 1) {
    sheet.getRange(2, 1, sonSatir - 1, 2).getValues().forEach(function (r) { sonuc[r[0]] = r[1]; });
  }
  return sonuc;
}

// Yonetici okumalarinin kaynak anahtari (docs/features/13-copy.md); dort yonetici yanitina eklenir.
function yoneticiOkumaKaynagi_(ayarlar) {
  return ayarlar.yonetici_okuma_kaynagi || 'sheet';
}

function konumlariGetir_(tz) {
  var sheet = sablonSheetGetir_(SEKME.KONUMLAR);
  var baslik = BASLIKLAR.Konumlar;
  var sonSatir = sheet.getLastRow();
  var veriler = sonSatir > 1 ? sheet.getRange(2, 1, sonSatir - 1, baslik.length).getValues() : [];
  var simdi = new Date();

  var sonuc = [];
  veriler.forEach(function (r) {
    var sofor = r[baslik.indexOf('sofor')];
    var zamanDeger = r[baslik.indexOf('zaman')];
    if (!sofor || !zamanDeger) return;
    var zamanDate = zamanDeger instanceof Date ? zamanDeger : new Date(zamanDeger);
    var farkSaat = (simdi - zamanDate) / 3600000;
    if (farkSaat > 2) return; // 2 saatten eski konumlar gizlenir (bolum 9)
    sonuc.push({
      sofor: sofor,
      enlem: r[baslik.indexOf('enlem')],
      boylam: r[baslik.indexOf('boylam')],
      zaman: zamanStr_(zamanDate, tz)
    });
  });
  return sonuc;
}
