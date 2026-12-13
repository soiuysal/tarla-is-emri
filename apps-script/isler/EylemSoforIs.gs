// Soforun is eylemleri: basla, yarim, tamamla, geri_al, not_ekle
// (docs/features/04-work-orders.md). Hepsi yaziEylemi_ kilidi altinda calisir.

function baslaIsle_(params, kimlik) {
  var bulunan = isEmriSatiriBul_(params.is_id);
  if (!bulunan) return { ok: false, hata: 'is_bulunamadi' };
  var baslik = bulunan.baslik, row = bulunan.veri, sheet = bulunan.sheet, satirNo = bulunan.satirNo;
  var oncekiDurum = row[baslik.indexOf('durum')] || 'Yapılacak';
  isMakineYaz_(params.is_id, kimlik.ad, params, row[baslik.indexOf('planli_makineler')], olayZamani_(params));
  if (oncekiDurum === 'Tamamlandı') return zatenTamamYaniti_(baslik, row);

  var baslayanlarStr = String(row[baslik.indexOf('baslayanlar')] || '');
  var isimler = baslayanlarStr ? baslayanlarStr.split(',').map(function (s) { return s.trim(); }).filter(Boolean) : [];
  if (isimler.indexOf(kimlik.ad) === -1) isimler.push(kimlik.ad);

  sheet.getRange(satirNo, baslik.indexOf('durum') + 1).setValue('Başlandı');
  sheet.getRange(satirNo, baslik.indexOf('baslayanlar') + 1).setValue(isimler.join(', '));
  if (!row[baslik.indexOf('baslama_zamani')]) {
    sheet.getRange(satirNo, baslik.indexOf('baslama_zamani') + 1).setValue(olayZamani_(params));
  }
  sheet.getRange(satirNo, baslik.indexOf('son_guncelleme') + 1).setValue(new Date());

  kayitEkle_(params.is_id, kimlik.ad, 'basla', oncekiDurum, 'Başlandı', '', params.istemci_islem_id);
  return { ok: true };
}

function yarimIsle_(params, kimlik) {
  var bulunan = isEmriSatiriBul_(params.is_id);
  if (!bulunan) return { ok: false, hata: 'is_bulunamadi' };
  var baslik = bulunan.baslik, row = bulunan.veri, sheet = bulunan.sheet, satirNo = bulunan.satirNo;
  var oncekiDurum = row[baslik.indexOf('durum')] || 'Yapılacak';

  var yuzde = Number(params.yuzde);
  if ([25, 50, 75].indexOf(yuzde) === -1) return { ok: false, hata: 'gecersiz_yuzde' };
  isMakineYaz_(params.is_id, kimlik.ad, params, row[baslik.indexOf('planli_makineler')], olayZamani_(params));
  if (oncekiDurum === 'Tamamlandı') return zatenTamamYaniti_(baslik, row);

  sheet.getRange(satirNo, baslik.indexOf('durum') + 1).setValue('Yarım kaldı');
  sheet.getRange(satirNo, baslik.indexOf('ilerleme_yuzde') + 1).setValue(yuzde);
  if (params.not) sheet.getRange(satirNo, baslik.indexOf('sofor_notu') + 1).setValue(params.not);
  sheet.getRange(satirNo, baslik.indexOf('son_guncelleme') + 1).setValue(new Date());

  kayitEkle_(params.is_id, kimlik.ad, 'yarim', oncekiDurum, 'Yarım kaldı', String(yuzde), params.istemci_islem_id);
  return { ok: true };
}

function tamamlaIsle_(params, kimlik) {
  var bulunan = isEmriSatiriBul_(params.is_id);
  if (!bulunan) return { ok: false, hata: 'is_bulunamadi' };
  var baslik = bulunan.baslik, row = bulunan.veri, sheet = bulunan.sheet, satirNo = bulunan.satirNo;
  var oncekiDurum = row[baslik.indexOf('durum')] || 'Yapılacak';

  isMakineYaz_(params.is_id, kimlik.ad, params, row[baslik.indexOf('planli_makineler')], olayZamani_(params));
  if (oncekiDurum === 'Tamamlandı') return zatenTamamYaniti_(baslik, row);

  var eskiYuzde = row[baslik.indexOf('ilerleme_yuzde')];
  var simdi = olayZamani_(params);
  sheet.getRange(satirNo, baslik.indexOf('durum') + 1).setValue('Tamamlandı');
  sheet.getRange(satirNo, baslik.indexOf('ilerleme_yuzde') + 1).setValue(100);
  sheet.getRange(satirNo, baslik.indexOf('tamamlayan') + 1).setValue(kimlik.ad);
  sheet.getRange(satirNo, baslik.indexOf('tamamlanma_zamani') + 1).setValue(simdi);
  if (params.not) sheet.getRange(satirNo, baslik.indexOf('sofor_notu') + 1).setValue(params.not);
  sheet.getRange(satirNo, baslik.indexOf('son_guncelleme') + 1).setValue(new Date());

  // 'deger' kolonuna eski ilerleme_yuzde'yi yazariz; "geri_al" bunu okuyup
  // ilerleme_yuzde'yi dogru sekilde eski haline dondurur.
  kayitEkle_(params.is_id, kimlik.ad, 'tamamla', oncekiDurum, 'Tamamlandı', eskiYuzde || '', params.istemci_islem_id);

  return { ok: true };
}

// Tamamlanmis ise gelen gec "basla / yarim / tamamla" hicbir sey yazmaz.
function zatenTamamYaniti_(baslik, row) {
  return {
    ok: true,
    zatenTamam: true,
    tamamlayan: row[baslik.indexOf('tamamlayan')],
    zaman: zamanStr_(row[baslik.indexOf('tamamlanma_zamani')], Session.getScriptTimeZone())
  };
}

function geriAlIsle_(params, kimlik) {
  var kSheet = sablonSheetGetir_(SEKME.KAYITLAR);
  var kBaslik = BASLIKLAR.Kayitlar;
  var kSonSatir = kSheet.getLastRow();
  if (kSonSatir < 2) return { ok: false, hata: 'kayit_bulunamadi' };
  var kVeri = kSheet.getRange(2, 1, kSonSatir - 1, kBaslik.length).getValues();

  // Daha once geri alinmis kayitlar atlanir: art arda "geri al" bir onceki adima iner.
  var sonKayit = null;
  var atla = 0;
  for (var i = kVeri.length - 1; i >= 0; i--) {
    if (kVeri[i][kBaslik.indexOf('is_id')] !== params.is_id) continue;
    var eylemAdi = kVeri[i][kBaslik.indexOf('eylem')];
    if (eylemAdi === 'geri_al') { atla++; continue; }
    if (DURUM_EYLEMLERI.indexOf(eylemAdi) === -1) continue;
    if (atla) { atla--; continue; }
    sonKayit = kVeri[i];
    break;
  }
  if (!sonKayit) return { ok: false, hata: 'kayit_bulunamadi' };
  var sonEylem = sonKayit[kBaslik.indexOf('eylem')];

  if (kimlik.rol === 'sofor') {
    // Yoneticinin girdigi kaydi sofor geri alamaz.
    if (sonEylem.indexOf('yonetici_') === 0 || sonKayit[kBaslik.indexOf('sofor')] !== kimlik.ad) return { ok: false, hata: 'yetkisiz' };
    var zaman = new Date(sonKayit[kBaslik.indexOf('zaman')]);
    var farkDakika = (new Date() - zaman) / 60000;
    if (farkDakika > 30) return { ok: false, hata: 'sure_gecti' };
  }

  var bulunan = isEmriSatiriBul_(params.is_id);
  if (!bulunan) return { ok: false, hata: 'is_bulunamadi' };
  var baslik = bulunan.baslik, sheet = bulunan.sheet, satirNo = bulunan.satirNo;
  var oncekiDurum = sonKayit[kBaslik.indexOf('yeni_durum')];
  var geriDonulecekDurum = sonKayit[kBaslik.indexOf('onceki_durum')] || 'Yapılacak';

  sheet.getRange(satirNo, baslik.indexOf('durum') + 1).setValue(geriDonulecekDurum);
  if (sonEylem === 'yonetici_basla') {
    sheet.getRange(satirNo, baslik.indexOf('baslayanlar') + 1).setValue('');
    sheet.getRange(satirNo, baslik.indexOf('baslama_zamani') + 1).setValue('');
  }
  if (sonEylem === 'tamamla' || sonEylem === 'yonetici_tamamla') {
    sheet.getRange(satirNo, baslik.indexOf('tamamlayan') + 1).setValue('');
    sheet.getRange(satirNo, baslik.indexOf('tamamlanma_zamani') + 1).setValue('');
    var eskiYuzdeDeger = sonKayit[kBaslik.indexOf('deger')];
    sheet.getRange(satirNo, baslik.indexOf('ilerleme_yuzde') + 1).setValue(eskiYuzdeDeger || '');
    tamamlamaHavasiTemizle_(sheet, satirNo);
  }
  sheet.getRange(satirNo, baslik.indexOf('son_guncelleme') + 1).setValue(new Date());

  kayitEkle_(params.is_id, kimlik.ad, 'geri_al', oncekiDurum, geriDonulecekDurum, '', params.istemci_islem_id);
  return { ok: true };
}

function notEkleIsle_(params, kimlik) {
  var bulunan = isEmriSatiriBul_(params.is_id);
  if (!bulunan) return { ok: false, hata: 'is_bulunamadi' };
  var baslik = bulunan.baslik, sheet = bulunan.sheet, satirNo = bulunan.satirNo;

  sheet.getRange(satirNo, baslik.indexOf('sofor_notu') + 1).setValue(params.not || '');
  sheet.getRange(satirNo, baslik.indexOf('son_guncelleme') + 1).setValue(new Date());

  kayitEkle_(params.is_id, kimlik.ad, 'not_ekle', '', '', params.not || '', params.istemci_islem_id);
  return { ok: true };
}
