// Yazma hatti (docs/features/01-platform-api.md): her yazma eylemi buradan gecer.
// LockService ile eszamanlilik korunur, her istemci_islem_id sadece bir kez
// islenir, her degisiklik Kayitlar'a yazilir.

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
    case 'sofor_ekle': return soforEkleIsle_(params, kimlik);
    case 'sofor_guncelle': return soforGuncelleIsle_(params, kimlik);
    case 'tarla_ekle': return tarlaEkleIsle_(params, kimlik);
    case 'tarla_guncelle': return tarlaGuncelleIsle_(params, kimlik);
    case 'tarla_duzenle': return tarlaDuzenleIsle_(params, kimlik);
    case 'mahsul_yenile': return mahsulYenileIsle_(params);
    case 'is_olustur': return isOlusturIsle_(params, kimlik);
    case 'is_iptal': return isIptalIsle_(params, kimlik);
    case 'is_guncelle': return isGuncelleIsle_(params, kimlik);
    case 'is_isaretle': return isIsaretleIsle_(params, kimlik);
    case 'is_makine': return isMakineIsle_(params, kimlik);
    case 'saat_gir': return saatGirIsle_(params, kimlik);
    case 'makine_kaydet': return makineKaydetIsle_(params, kimlik);
    case 'makine_foto': return makineFotoIsle_(params, kimlik);
    case 'makine_ruhsat': return makineRuhsatIsle_(params, kimlik);
    case 'makine_kilavuz': return makineKilavuzIsle_(params, kimlik);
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
