// Yazma eylemleri: basla, yarim, tamamla, geri_al, not_ekle, konum
// (CLAUDE.md bolum 7.2). LockService ile eszamanlilik korunur, her
// istemci_islem_id sadece bir kez islenir, her degisiklik Kayitlar'a yazilir.

function yaziEylemi_(eylem, params, kimlik) {
  var islemId = params.istemci_islem_id;

  if (eylem !== 'konum' && eylem !== 'tarla_ekle' && islemId && kayitVarMi_(islemId)) {
    return { ok: true, tekrar: true };
  }

  var lock = LockService.getScriptLock();
  var kilitAlindi = lock.tryLock(10000);
  if (!kilitAlindi) return { ok: false, hata: 'sunucu_yogun' };
  var sonuc;
  try {
    sonuc = kilitliEylem_(eylem, params, kimlik, islemId);
  } finally {
    lock.releaseLock();
  }
  // Hava kilit disinda alinir; yeni tamamlanan iste o saatin havasi yazilir (4.9).
  var havaIsleri = [];
  if (eylem === 'tamamla' && sonuc.ok && !sonuc.tekrar && !sonuc.zatenTamam) havaIsleri = [params.is_id];
  if (sonuc && sonuc._havaIsleri) {
    havaIsleri = sonuc._havaIsleri;
    delete sonuc._havaIsleri; // yanita gitmez (beyaz liste)
  }
  var onbellek = {};
  havaIsleri.forEach(function (isId) { tamamlamaHavasiKaydet_(isId, onbellek); });
  return sonuc;
}

function kilitliEylem_(eylem, params, kimlik, islemId) {
  if (eylem !== 'konum' && eylem !== 'tarla_ekle' && islemId && kayitVarMi_(islemId)) {
    return { ok: true, tekrar: true };
  }
  switch (eylem) {
    case 'basla': return baslaIsle_(params, kimlik);
    case 'yarim': return yarimIsle_(params, kimlik);
    case 'tamamla': return tamamlaIsle_(params, kimlik);
    case 'geri_al': return geriAlIsle_(params, kimlik);
    case 'not_ekle': return notEkleIsle_(params, kimlik);
    case 'konum': return konumIsle_(params, kimlik);
    case 'ayar_telefon': return ayarTelefonIsle_(params, kimlik);
    case 'ayar_foto': return ayarFotoIsle_(params, kimlik);
    case 'ayar_kod': return ayarKodIsle_(params, kimlik);
    case 'sofor_kod_yenile': return soforKodYenileIsle_(params, kimlik);
    case 'tarla_ekle': return tarlaEkleIsle_(params, kimlik);
    case 'tarla_guncelle': return tarlaGuncelleIsle_(params, kimlik);
    case 'tarla_duzenle': return tarlaDuzenleIsle_(params, kimlik);
    case 'mahsul_yenile': return mahsulYenileIsle_(params);
    case 'is_olustur': return isOlusturIsle_(params, kimlik);
    case 'is_iptal': return isIptalIsle_(params, kimlik);
    case 'is_guncelle': return isGuncelleIsle_(params, kimlik);
    case 'is_isaretle': return isIsaretleIsle_(params, kimlik);
    case 'makine_kaydet': return makineKaydetIsle_(params, kimlik);
    case 'makine_foto': return makineFotoIsle_(params, kimlik);
    case 'makine_ruhsat': return makineRuhsatIsle_(params, kimlik);
    case 'servis_kaydet': return servisKaydetIsle_(params, kimlik);
    case 'saat_ekle': return saatEkleIsle_(params, kimlik);
    case 'saat_gecersiz': return saatGecersizIsle_(params, kimlik);
    case 'bakim_plani_kaydet': return bakimPlaniKaydetIsle_(params, kimlik);
    case 'bakim_kaydi_ekle': return bakimKaydiEkleIsle_(params, kimlik);
    case 'bakim_kaydi_gecersiz': return bakimKaydiGecersizIsle_(params, kimlik);
    default: return { ok: false, hata: 'bilinmeyen_eylem' };
  }
}

// Sofor dokundugu an (istemci_zamani, ms): cevrimdisi kuyruktan gelen islerde
// gercek zaman kaydedilir. Telefon saati yanlissa uydurma zaman girmesin diye
// gelecek (5 dk'dan fazla) ve 7 gunden eski degerler yok sayilir.
function olayZamani_(params) {
  var simdi = new Date();
  var ms = Number(params.istemci_zamani);
  if (!isFinite(ms) || ms <= 0) return simdi;
  if (ms > simdi.getTime() + 5 * 60000 || ms < simdi.getTime() - 7 * 24 * 3600000) return simdi;
  return new Date(ms);
}

// Kayitlar'da is durumunu degistiren (geri alinabilen) eylemler.
var DURUM_EYLEMLERI = ['basla', 'yarim', 'tamamla', 'yonetici_basla', 'yonetici_tamamla'];

function kayitVarMi_(islemId) {
  var sheet = sablonSheetGetir_(SEKME.KAYITLAR);
  var baslik = BASLIKLAR.Kayitlar;
  var sonSatir = sheet.getLastRow();
  if (sonSatir < 2) return false;
  var idIdx = baslik.indexOf('istemci_islem_id');
  var degerler = sheet.getRange(2, idIdx + 1, sonSatir - 1, 1).getValues();
  for (var i = 0; i < degerler.length; i++) {
    if (degerler[i][0] === islemId) return true;
  }
  return false;
}

function isEmriSatiriBul_(isId) {
  var sheet = sablonSheetGetir_(SEKME.IS_EMIRLERI);
  var baslik = BASLIKLAR.Is_Emirleri;
  var sonSatir = sheet.getLastRow();
  if (sonSatir < 2) return null;
  var idIdx = baslik.indexOf('is_id');
  var veriler = sheet.getRange(2, 1, sonSatir - 1, baslik.length).getValues();
  for (var i = 0; i < veriler.length; i++) {
    if (veriler[i][idIdx] === isId) return { satirNo: i + 2, veri: veriler[i], sheet: sheet, baslik: baslik };
  }
  return null;
}

function kayitEkle_(isId, sofor, eylem, oncekiDurum, yeniDurum, deger, islemId) {
  var sheet = sablonSheetGetir_(SEKME.KAYITLAR);
  var baslik = BASLIKLAR.Kayitlar;
  var tz = Session.getScriptTimeZone();
  var satir = [];
  satir[baslik.indexOf('zaman')] = Utilities.formatDate(new Date(), tz, "yyyy-MM-dd'T'HH:mm:ss");
  satir[baslik.indexOf('is_id')] = isId;
  satir[baslik.indexOf('sofor')] = sofor;
  satir[baslik.indexOf('eylem')] = eylem;
  satir[baslik.indexOf('onceki_durum')] = oncekiDurum || '';
  satir[baslik.indexOf('yeni_durum')] = yeniDurum || '';
  satir[baslik.indexOf('deger')] = deger || '';
  satir[baslik.indexOf('istemci_islem_id')] = islemId || '';
  sheet.appendRow(satir);
}

function baslaIsle_(params, kimlik) {
  var bulunan = isEmriSatiriBul_(params.is_id);
  if (!bulunan) return { ok: false, hata: 'is_bulunamadi' };
  var baslik = bulunan.baslik, row = bulunan.veri, sheet = bulunan.sheet, satirNo = bulunan.satirNo;
  var oncekiDurum = row[baslik.indexOf('durum')] || 'Yapılacak';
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
  epostaBildirGonder_(row, baslik, kimlik.ad, simdi);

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

function epostaBildirGonder_(row, baslik, soforAdi, zaman) {
  var ayarlar = ayarlarOkuMap_(sablonSheetGetir_(SEKME.AYARLAR));
  if (ayarlar.eposta_bildirimi !== 'Evet' || !ayarlar.yonetici_eposta) return;
  var tz = Session.getScriptTimeZone();
  var tarlaAdi = row[baslik.indexOf('tarla')];
  var isTuru = row[baslik.indexOf('is_turu')];
  var saat = Utilities.formatDate(zaman, tz, 'HH:mm');
  var konu = soforAdi + ' - ' + tarlaAdi + ' - ' + isTuru + ' tamamlandi (' + saat + ')';
  try {
    MailApp.sendEmail(ayarlar.yonetici_eposta, konu, konu);
  } catch (err) {
    Logger.log('Eposta gonderilemedi: ' + err.message);
  }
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

function konumIsle_(params, kimlik) {
  var sheet = sablonSheetGetir_(SEKME.KONUMLAR);
  var baslik = BASLIKLAR.Konumlar;
  var sonSatir = sheet.getLastRow();
  var veriler = sonSatir > 1 ? sheet.getRange(2, 1, sonSatir - 1, baslik.length).getValues() : [];
  var soforIdx = baslik.indexOf('sofor');
  var satirNo = -1;
  for (var i = 0; i < veriler.length; i++) {
    if (veriler[i][soforIdx] === kimlik.ad) { satirNo = i + 2; break; }
  }

  if (params.sil) {
    if (satirNo > -1) sheet.deleteRow(satirNo);
    return { ok: true };
  }

  var satir = [];
  satir[baslik.indexOf('sofor')] = kimlik.ad;
  satir[baslik.indexOf('enlem')] = params.enlem;
  satir[baslik.indexOf('boylam')] = params.boylam;
  satir[baslik.indexOf('dogruluk_m')] = params.dogruluk_m || '';
  satir[baslik.indexOf('zaman')] = new Date();

  if (satirNo > -1) {
    sheet.getRange(satirNo, 1, 1, baslik.length).setValues([satir]);
  } else {
    sheet.appendRow(satir);
  }
  return { ok: true };
}
