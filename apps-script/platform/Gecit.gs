// Kayit yeri ve veritabani gecidi (docs/features/13-copy.md, 01-platform-api.md).
// Script Property KAYIT_YERI: 'sheet' (yoksa da) = kayit Sheet'te; 'gecis' = tasima suruyor, hicbir yazma
// kabul edilmez; 'vt' = kayit veritabaninda, her istek api.eylem_adina'ya gider, Sheet'e dokunulmaz.
// Anahtar, kod ve istek icerigi hicbir yere yazilmaz.

var DENEME_CIFTLIGI = 'deneme'; // pilotun kayit yerinden bagimsiz, hep veritabaninda

function kayitYeri_() {
  var yer = PropertiesService.getScriptProperties().getProperty('KAYIT_YERI') || 'sheet';
  if (['sheet', 'gecis', 'vt'].indexOf(yer) === -1) throw new Error('kayit_yeri_gecersiz');
  return yer;
}

function kayitSheetteMi_() { return kayitYeri_() === 'sheet'; }

// Sheet'e yazan menuler: kayit baska yerdeyse uyarir ve durur.
function sheetMenusuKapali_() {
  if (kayitSheetteMi_()) return false;
  SpreadsheetApp.getUi().alert('Kayıtlar artık uygulamada tutuluyor. Bu işlemi uygulamadan yap; bu dosyadaki değişiklikler hiçbir yere yansımaz.');
  return true;
}

// Istekteki cift: yok ya da 'pilot' -> pilot; 'deneme' -> deneme; baskasi null.
function istekCiftligi_(cift) {
  if (!cift || cift === CIFTLIK_KODU) return CIFTLIK_KODU;
  return cift === DENEME_CIFTLIGI ? DENEME_CIFTLIGI : null;
}

// Sheet'te karsiligi olmayan eylemler. Rol denetimi veritabaninda (isletme.eylemler, api fonksiyonlari).
var GECIT_EYLEMLERI = { listeler: 'GET', tarla_ek: 'POST', ayar_kaydet: 'POST', is_turu_kaydet: 'POST', is_hizi_kaydet: 'POST' };

function sha256Hex_(metin) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(metin), Utilities.Charset.UTF_8)
    .map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join('');
}

// Veritabanina ulasilamadiysa ya da ciftlik orada henuz (ya da artik) 'vt' degilse hicbir sey yazilmamistir:
// telefon istegi saklayip yeniden dener.
function gecitRpc_(ad, govde) {
  var y = supabaseServisRpc_(ad, govde);
  if (!y || (y.ok === false && ['ag_hatasi', 'ayar_eksik', 'kayit_yeri'].indexOf(y.hata) > -1)) return { ok: false, hata: 'sunucu_yogun' };
  return y;
}

// Yonetici anahtari Script Properties'tedir ve kisiye cevrilir; soforunku yalniz ozet olarak gider.
function gecitCagir_(ciftlik, token, eylem, params) {
  var o = PropertiesService.getScriptProperties();
  var deneme = ciftlik === DENEME_CIFTLIGI;
  var yoneticiToken = o.getProperty(deneme ? 'DENEME_YONETICI_TOKEN' : 'YONETICI_TOKEN');
  var yonetici = !!yoneticiToken && token === yoneticiToken;
  return gecitRpc_('eylem_adina', {
    p_ciftlik_kod: ciftlik, p_token_ozet: yonetici ? null : sha256Hex_(token),
    p_kisi: yonetici ? (deneme ? o.getProperty('DENEME_YONETICI_KISI_ID') : yoneticiKisiKimligi_()) : null,
    p_eylem: eylem, p_params: params
  });
}

function gecitIste_(ciftlik, eylem, yontem, params) {
  var tablo = eylemTablosu_();
  var var_ = function (t) { return Object.prototype.hasOwnProperty.call(t, eylem); };
  var beklenen = var_(tablo) ? tablo[eylem].yontem : var_(GECIT_EYLEMLERI) ? GECIT_EYLEMLERI[eylem] : null;
  if (!beklenen) return { ok: false, hata: 'bilinmeyen_eylem' };
  if (beklenen !== yontem) return { ok: false, hata: 'yontem_hatali' };
  if (eylem === 'sofor_profilleri') return gecitRpc_('profiller', { p_ciftlik_kod: ciftlik });
  if (eylem === 'sofor_girisi') return gecitGirisi_(ciftlik, params);
  if (!params.token) return { ok: false, hata: 'yetkisiz' };

  var p = {};
  Object.keys(params).forEach(function (k) { if (['token', 'action', 'cift'].indexOf(k) === -1) p[k] = params[k]; });
  var cagir = function (ad, pp) { return gecitCagir_(ciftlik, params.token, ad, pp); };
  if (eylem === 'oturum_koprusu') {
    var kisi = cagir(eylem, {});
    return kisi.ok ? oturumAc_(ciftlik, kisi.kisi_id) : kisi;
  }
  if (eylem === 'bakim_resim') {
    var resim = cagir(eylem, p);
    return resim.ok ? bakimResmiOku_(resim.dosya_id) : resim;
  }
  if (eylem === 'makine_ruhsat' || eylem === 'makine_kilavuz') return gecitDosyasi_(cagir, eylem, p);
  return cagir(eylem, p);
}

function gecitGirisi_(ciftlik, params) {
  if (!params.ad || !params.kod) return { ok: false, hata: 'eksik_parametre' };
  var token = oturumSifresi_(); // kriptografik rastgele, 64 karakter
  var y = gecitRpc_('giris_dene', { p_ciftlik_kod: ciftlik, p_ad: String(params.ad), p_kod: String(params.kod), p_token_ozet: sha256Hex_(token) });
  return y.ok === true ? { ok: true, token: token } : y;
}

// Dosya Drive'a Apps Script'le yazilir, veritabanina yalniz kimligi gider. Yetki once sorulur (makine_detay
// yalniz yoneticiye acik). Yanit kaybolursa istek ayni kimlikle bir kez yinelenir; dosya yalniz kayda gecmedigi
// kesinse cope atilir (belirsizse sahipsiz kalmasi, kayitli dosyanin silinmesinden iyidir).
function gecitDosyasi_(cagir, eylem, p) {
  var kilavuz = eylem === 'makine_kilavuz';
  var parca = makineDosyasiCoz_(p.dosya, kilavuz ? KILAVUZ_EN_COK_UZUNLUK : RUHSAT_EN_COK_UZUNLUK);
  if (parca && parca.hata) return { ok: false, hata: parca.hata };
  delete p.dosya;
  p.dosya_id = '';
  if (!parca) return cagir(eylem, p);
  var detay = cagir('makine_detay', { makine_id: p.makine_id });
  if (!detay.ok) return detay;
  var dosya = kilavuz ? kilavuzDosyasiYaz_(detay.makine, kilavuzAdi_(p.dosya_adi), parca) : ruhsatDosyasiYaz_(detay.makine, parca);
  p.dosya_id = dosya.getId();
  var y = cagir(eylem, p), belirsiz = y.hata === 'sunucu_yogun';
  if (belirsiz) y = cagir(eylem, p);
  if (y.ok ? y.tekrar && !belirsiz : y.hata !== 'sunucu_yogun') dosya.setTrashed(true);
  return y;
}
