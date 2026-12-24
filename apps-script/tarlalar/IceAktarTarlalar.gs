// "2027 Mahsul Plani" > "Tarla Koordinatlari" sekmesinden ve GeoJSON
// dosyasindan okuyup Tarlalar sekmesine yazar. Kaynak dosyaya KESINLIKLE
// yazma yapilmaz (sadece getRange/getValues ile okunur).
//
// Dikkat (CLAUDE.md bolum 5.2): "Tarla Listesi" sekmesi hic okunmaz. Bu
// dosyada sadece "Tarla Koordinatlari" sekmesi acilir.

function tarlalariIceAktar() {
  if (sheetMenusuKapali_()) return;
  var planId = ozellikGetirVeSor_('MAHSUL_PLANI_ID',
    '"2027 Mahsul Plani" dosyasinin Drive ID\'sini yapistirin (dosyanin URL\'sindeki /d/ ile /edit arasindaki kisim):');
  var geoId = ozellikGetirVeSor_('GEOJSON_ID',
    'tarlalar_xfarm GeoJSON dosyasinin Drive ID\'sini yapistirin:');

  var planSS = SpreadsheetApp.openById(planId);
  var koordSheet = planSS.getSheetByName('Tarla Koordinatları');
  if (!koordSheet) throw new Error('"Tarla Koordinatları" sekmesi bulunamadi.');

  var sonSatir = koordSheet.getLastRow();
  var ham = koordSheet.getRange(2, 1, sonSatir - 1, 15).getValues();

  var kaynakSatirlar = ham
    .filter(function (r) { return r[0]; }) // bos satirlari atla
    .map(function (r) {
      return {
        ad: String(r[0]).trim(),
        mahsul: String(r[1] || '').trim(),
        alanHa: Number(r[3]) || 0,
        koy: String(r[6] || '').trim(),
        ada: String(r[7] || '').trim(),
        parsel: String(r[8] || '').trim(),
        enlem: r[9],
        boylam: r[10],
        not: String(r[14] || '').trim()
      };
    });

  // Ayni (ad, koy, ada, parsel) kombinasyonu birden fazla kez geciyorsa
  // (xFarm'daki cift kayitlar gibi) mahsulu bos olmayani "ana kayit" say,
  // digerini atla. Iso'nun onayladigi kural budur (bkz. "Not" kolonundaki
  // "xFarm'da cift kayit" / "Ana kayit" etiketleri).
  var gruplar = {};
  kaynakSatirlar.forEach(function (r) {
    var anahtar = [r.ad, r.koy, r.ada, r.parsel].join('|');
    (gruplar[anahtar] = gruplar[anahtar] || []).push(r);
  });

  var benzersizSatirlar = [];
  var atlananlar = [];
  Object.keys(gruplar).forEach(function (anahtar) {
    var grup = gruplar[anahtar];
    if (grup.length === 1) {
      benzersizSatirlar.push(grup[0]);
      return;
    }
    var mahsullu = grup.filter(function (r) { return r.mahsul; });
    var secilen = mahsullu.length ? mahsullu[0] : grup[0];
    benzersizSatirlar.push(secilen);
    grup.forEach(function (r) {
      if (r !== secilen) atlananlar.push(r.ad + ' (mahsulsuz tekrar kaydi atlandi)');
    });
  });

  // GeoJSON gecimini oku.
  var geoBlob = DriveApp.getFileById(geoId).getBlob();
  var geo = JSON.parse(geoBlob.getDataAsString('UTF-8'));
  var adaGoreOzellikler = {};
  geo.features.forEach(function (f) {
    var ad = f.properties.ad;
    (adaGoreOzellikler[ad] = adaGoreOzellikler[ad] || []).push(f);
  });

  var eslesemeyenler = [];
  var sonuclar = benzersizSatirlar.map(function (r) {
    var adaylar = adaGoreOzellikler[r.ad] || [];
    var secilenGeometri = null;
    if (adaylar.length === 1) {
      secilenGeometri = adaylar[0].geometry;
    } else if (adaylar.length > 1) {
      // Ayni adli birden fazla poligon varsa once mahsule gore, sonra
      // alana gore en yakinini sec (CLAUDE.md bolum 5.4).
      var mahsulEslesen = adaylar.filter(function (f) { return (f.properties.mahsul_2027 || '') === r.mahsul; });
      var havuz = mahsulEslesen.length ? mahsulEslesen : adaylar;
      var enYakin = havuz[0];
      var enKucukFark = Infinity;
      havuz.forEach(function (f) {
        var fark = Math.abs((f.properties.alan_ha || 0) - r.alanHa);
        if (fark < enKucukFark) { enKucukFark = fark; enYakin = f; }
      });
      secilenGeometri = enYakin.geometry;
    } else {
      eslesemeyenler.push(r.ad);
    }
    r.geometri = secilenGeometri;
    return r;
  });

  var tarlalarSheet = sablonSheetGetir_(SEKME.TARLALAR);
  var baslik = BASLIKLAR.Tarlalar;
  var idIdx = baslik.indexOf('tarla_id');
  var adIdx = baslik.indexOf('ad');
  var alanIdx = baslik.indexOf('alan_da');
  var yolIdx = baslik.indexOf('yol_tarifi_url');
  var aktifIdx = baslik.indexOf('aktif');

  var mevcutSonSatir = tarlalarSheet.getLastRow();
  var mevcutVeri = mevcutSonSatir > 1
    ? tarlalarSheet.getRange(2, 1, mevcutSonSatir - 1, baslik.length).getValues()
    : [];
  // Eski is emirleri ada gore degil koda gore bagli kalsin.
  isEmriKodlariniDoldur_();
  var mevcutAdaGore = icAktarEslesmeHaritasi_(mevcutVeri, baslik);
  var enBuyukNo = 0;
  mevcutVeri.forEach(function (row) {
    var eslesme = String(row[idIdx]).match(/^T(\d+)$/);
    if (eslesme) enBuyukNo = Math.max(enBuyukNo, parseInt(eslesme[1], 10));
  });

  var yeniSayisi = 0, guncellenenSayisi = 0;
  var cikacakSatirlar = benzersizSatirlar.map(function (r) {
    var mevcutSatir = mevcutAdaGore[r.ad];
    var tarlaId, alanDa, yolUrl, aktif;
    if (mevcutSatir) {
      tarlaId = mevcutSatir[idIdx];
      // Iso'nun elle duzelttigi alan_da ve yol_tarifi_url eziLmez.
      alanDa = (mevcutSatir[alanIdx] !== '' && mevcutSatir[alanIdx] != null)
        ? mevcutSatir[alanIdx] : yuvarla1_(r.alanHa * 10);
      yolUrl = mevcutSatir[yolIdx] || yolTarifiUret_(r.enlem, r.boylam);
      aktif = mevcutSatir[aktifIdx] || 'Evet';
      guncellenenSayisi++;
    } else {
      enBuyukNo++;
      tarlaId = 'T' + ('000' + enBuyukNo).slice(-3);
      alanDa = yuvarla1_(r.alanHa * 10);
      yolUrl = yolTarifiUret_(r.enlem, r.boylam);
      aktif = 'Evet';
      yeniSayisi++;
    }
    var satir = new Array(baslik.length).fill('');
    satir[idIdx] = tarlaId;
    satir[adIdx] = r.ad;
    satir[baslik.indexOf('mahsul')] = r.mahsul;
    satir[baslik.indexOf('koy')] = r.koy;
    satir[baslik.indexOf('ada')] = r.ada;
    satir[baslik.indexOf('parsel')] = r.parsel;
    satir[alanIdx] = alanDa;
    satir[baslik.indexOf('merkez_enlem')] = r.enlem;
    satir[baslik.indexOf('merkez_boylam')] = r.boylam;
    satir[yolIdx] = yolUrl;
    satir[baslik.indexOf('geometri')] = r.geometri ? JSON.stringify(r.geometri) : '';
    satir[aktifIdx] = aktif;
    satir[baslik.indexOf('ic_not')] = r.not;
    return mevcutSatir ? icAktarDuzeltmeleriKoru_(baslik, satir, mevcutSatir) : satir;
  });

  // Uygulamada ad degistirilen bir tarlanin yeni adiyla cakisan YENI kaynak satiri eklenmez.
  var mevcutAdlar = {};
  cikacakSatirlar.forEach(function (s) {
    if (mevcutVeri.some(function (r) { return r[idIdx] === s[idIdx]; })) mevcutAdlar[tarlaAdiAnahtari_(s[adIdx])] = true;
  });
  cikacakSatirlar = cikacakSatirlar.filter(function (s) {
    var yeniKayit = !mevcutVeri.some(function (r) { return r[idIdx] === s[idIdx]; });
    if (yeniKayit && mevcutAdlar[tarlaAdiAnahtari_(s[adIdx])]) {
      atlananlar.push(s[adIdx] + ' (bu adda bir tarla zaten var, kaynak satiri atlandi)');
      yeniSayisi--;
      return false;
    }
    return true;
  });

  // Uygulamada cizilen tarlalar (kaynak = uygulama) kaynak dosyada yoktur;
  // silinmesin diye aynen korunur ve kaynak satirlarinin ardina yazilir.
  tarlalarKaynakBasliginiGarantile_(tarlalarSheet);
  var korunan = icAktarKorunacakSatirlar_(mevcutVeri, baslik);
  var korunanAdlar = {};
  korunan.forEach(function (r) { korunanAdlar[tarlaAdiAnahtari_(r[adIdx])] = true; });
  cikacakSatirlar = cikacakSatirlar.filter(function (satir) {
    if (korunanAdlar[tarlaAdiAnahtari_(satir[adIdx])]) {
      atlananlar.push(satir[adIdx] + ' (ayni adli uygulama tarlasi var, kaynak satiri atlandi)');
      return false;
    }
    return true;
  });
  var tumSatirlar = cikacakSatirlar.concat(korunan);

  // Mahsul: dosyada ne yaziyorsa o gecerli olur. Once veritabani (tek kayit),
  // o basarisizsa hicbir sey degismez.
  var aktarim = mahsulAktarimSatirlari_(baslik, cikacakSatirlar);
  if (aktarim.length) {
    var ui = SpreadsheetApp.getUi();
    var degisen = mahsulDegisenler_(baslik, mevcutVeri, cikacakSatirlar);
    var soru = MAHSUL_PLANI_SEZONU + ' sezonunda ' + aktarim.length + ' tarlanin urunu dosyadakiyle yazilacak. ' +
      'Bu sezona girdiginiz diger urun kayitlari (ikinci urun) silinir.\n\n' +
      (degisen.length ? 'Urunu degisecek tarlalar:\n' + degisen.slice(0, 30).map(function (d) {
        return '- ' + d.ad + ': ' + (d.eski || 'bos') + ' -> ' + d.yeni;
      }).join('\n') + (degisen.length > 30 ? '\n... ve ' + (degisen.length - 30) + ' tarla daha' : '') : 'Urunu degisecek tarla yok.') +
      '\n\nDevam edilsin mi?';
    if (ui.alert('Tarlalari ice aktar', soru, ui.ButtonSet.YES_NO) !== ui.Button.YES) return;
    veritabaniIstegi_('rpc/mahsul_ice_aktar', { p_sezon: MAHSUL_PLANI_SEZONU, p_satirlar: aktarim });
  }

  if (mevcutSonSatir > 1) {
    tarlalarSheet.getRange(2, 1, mevcutSonSatir - 1, baslik.length).clearContent();
  }
  if (tumSatirlar.length) {
    tarlalarSheet.getRange(2, 1, tumSatirlar.length, baslik.length).setValues(tumSatirlar);
  }
  // Sheet'teki urun veritabanindaki guncel urune esitlenir.
  mahsulSheetiYenile_([]);

  var toplamAlan = tumSatirlar.reduce(function (s, r) { return s + (Number(r[alanIdx]) || 0); }, 0);

  var mesaj = 'Tarlalar ice aktarildi.\n' +
    'Toplam: ' + tumSatirlar.length + ' tarla (' + yeniSayisi + ' yeni, ' + guncellenenSayisi + ' guncellendi, ' + korunan.length + ' uygulama tarlasi korundu)\n' +
    'Toplam alan: ' + toplamAlan.toFixed(1) + ' da\n';
  if (atlananlar.length) mesaj += '\nAtlanan tekrar kayitlar:\n- ' + atlananlar.join('\n- ') + '\n';
  if (eslesemeyenler.length) mesaj += '\nUYARI - GeoJSON ile eslesmeyen tarlalar (geometrisi bos kaldi):\n- ' + eslesemeyenler.join('\n- ');
  if (!atlananlar.length && !eslesemeyenler.length) mesaj += '\nTum tarlalar GeoJSON ile basariyla eslesti.';

  SpreadsheetApp.getUi().alert(mesaj);
  Logger.log(mesaj);
}
