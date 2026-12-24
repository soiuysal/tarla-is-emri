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
  aynaEylemSonrasi_(eylem, sonuc); // Supabase kopyasi; yanita dokunmaz, hatayi yutar
  return sonuc;
}

function kilitliEylem_(eylem, params, kimlik, islemId) {
  // Kilit beklenirken gecis baslamis olabilir: tasinan sekmeye arkadan yazilmaz.
  if (!kayitSheetteMi_()) return { ok: false, hata: 'sunucu_yogun' };
  if (eylem !== 'konum' && eylem !== 'tarla_ekle' && islemId && kayitVarMi_(islemId)) {
    return { ok: true, tekrar: true };
  }
  var tablo = eylemTablosu_();
  var tanim = Object.prototype.hasOwnProperty.call(tablo, eylem) ? tablo[eylem] : null;
  if (!tanim || !tanim.yazar) return { ok: false, hata: 'bilinmeyen_eylem' };
  return tanim.isle(params, kimlik);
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
