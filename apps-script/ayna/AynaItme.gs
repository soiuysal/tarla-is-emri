// Sheet -> Supabase kopyasi: tam sekme itme (docs/features/13-copy.md). Itme
// yazmanin yanitini asla degistirmez; basarisiz sekme "kirli" isaretlenir ve
// 5 dakikalik denetci yeniden dener.
var CIFTLIK_KODU = 'pilot';
var AYNA_DEVRE_MS = 5 * 60000; // basarisiz itmeden sonra yazma yolu bu sure Supabase'e gitmez

var AYNA_IS_SEKMELERI = ['Is_Emirleri', 'Is_Makineleri', 'Saat_Sorulari'];
var AYNA_MAKINE_SEKMELERI = ['Makineler', 'Is_Makineleri', 'Saat_Sorulari'];
var AYNA_EYLEM_SEKMELERI = {
  basla: AYNA_IS_SEKMELERI, yarim: AYNA_IS_SEKMELERI, tamamla: AYNA_IS_SEKMELERI, geri_al: AYNA_IS_SEKMELERI,
  not_ekle: AYNA_IS_SEKMELERI, is_makine: AYNA_IS_SEKMELERI, is_olustur: AYNA_IS_SEKMELERI, is_iptal: AYNA_IS_SEKMELERI,
  is_guncelle: AYNA_IS_SEKMELERI, is_isaretle: AYNA_IS_SEKMELERI,
  konum: ['Konumlar'],
  tarla_ekle: ['Tarlalar', 'Is_Emirleri'], tarla_guncelle: ['Tarlalar', 'Is_Emirleri'],
  tarla_duzenle: ['Tarlalar', 'Is_Emirleri'], mahsul_yenile: ['Tarlalar', 'Is_Emirleri'],
  saat_gir: AYNA_MAKINE_SEKMELERI, saat_ekle: AYNA_MAKINE_SEKMELERI, saat_gecersiz: AYNA_MAKINE_SEKMELERI,
  makine_kaydet: AYNA_MAKINE_SEKMELERI, servis_kaydet: AYNA_MAKINE_SEKMELERI,
  bakim_plani_kaydet: AYNA_MAKINE_SEKMELERI, bakim_kaydi_ekle: AYNA_MAKINE_SEKMELERI,
  bakim_kaydi_gecersiz: AYNA_MAKINE_SEKMELERI,
  // ayar_telefon / ayar_foto / ayar_kod yok: kopyalanan Soforler sutunlarini (ad, aktif, kisi_id) degistirmezler.
  sofor_kod_yenile: ['Soforler'], sofor_ekle: ['Soforler'], sofor_guncelle: ['Soforler']
};

// Elle duzenlenen sekmenin degisimi baska sekmeleri de etkiler.
var AYNA_DUZENLEME_SEKMELERI = {
  Tarlalar: ['Tarlalar', 'Is_Emirleri'], Makineler: ['Makineler', 'Saat_Sorulari'],
  Is_Makineleri: ['Is_Makineleri', 'Is_Emirleri']
};

function aynaTumSekmeler_() {
  return Object.keys(AYNA_SEKMELERI).concat(['Saat_Sorulari']);
}

function aynaOzetYap_(satirlar) {
  var bayt = Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, JSON.stringify(satirlar));
  return bayt.map(function (b) { return ('0' + ((b < 0 ? b + 256 : b) & 255).toString(16)).slice(-2); }).join('');
}

function aynaIstanbulGunu_() {
  return Utilities.formatDate(new Date(), 'Europe/Istanbul', 'yyyy-MM-dd');
}

// Sekmeyi okur (zaman damgasi okumadan hemen once). Soforler once kalici kimlik alir.
function aynaOkuSekme_(sekme) {
  if (sekme === 'Soforler') kisiKimligiGarantile_(); // kilidi kendi alir; kilit tutulurken cagrilmaz
  var okumaMs = Date.now();
  return { satirlar: aynaSatirlari_(sekme), okumaMs: okumaMs };
}

// Okunmus yuku gonderir; basarida kirli bayragini siler ve ozeti kaydeder.
function aynaGonder_(sekme, okunan) {
  var cevap = supabaseServisRpc_('ayna_yaz', {
    p_ciftlik_kod: CIFTLIK_KODU, p_sekme: sekme, p_satirlar: okunan.satirlar, p_okuma_ms: okunan.okumaMs
  });
  var o = PropertiesService.getScriptProperties();
  if (cevap && cevap.ok === true) {
    o.deleteProperty('ayna_kirli_' + sekme);
    if (!cevap.eski) o.setProperty('ayna_ozet_' + sekme, aynaOzetYap_(okunan.satirlar));
    if (sekme === 'Saat_Sorulari') o.setProperty('ayna_saat_gun', aynaIstanbulGunu_()); // bakima kalan saat gune bagli
    return true;
  }
  o.setProperty('ayna_kirli_' + sekme, '1');
  o.setProperty('ayna_ag_hatasi_ms', String(Date.now()));
  return false;
}

// Ilk basarisizlikta durur: o sekme ve kalanlar kirli isaretlenir, ag cagrisi yapilmaz.
function aynaIt_(sekmeler) {
  var basarisiz = [];
  var o = PropertiesService.getScriptProperties();
  for (var i = 0; i < sekmeler.length; i++) {
    var tamam = false;
    try { tamam = aynaGonder_(sekmeler[i], aynaOkuSekme_(sekmeler[i])); } catch (e) { tamam = false; }
    if (!tamam) {
      basarisiz = sekmeler.slice(i);
      try {
        basarisiz.forEach(function (s) { o.setProperty('ayna_kirli_' + s, '1'); });
        o.setProperty('ayna_ag_hatasi_ms', String(Date.now()));
      } catch (e2) { /* yut */ }
      break;
    }
  }
  return { ok: basarisiz.length === 0, basarisiz: basarisiz };
}

// yaziEylemi_ sonunda (kilit birakildiktan ve hava yazildiktan sonra). Hicbir hata disari cikmaz.
function aynaEylemSonrasi_(eylem, sonuc) {
  try {
    if (!sonuc || sonuc.ok !== true || sonuc.tekrar) return;
    if (!Object.prototype.hasOwnProperty.call(AYNA_EYLEM_SEKMELERI, eylem)) return;
    if (!supabaseAyarliMi_()) return;
    var sekmeler = AYNA_EYLEM_SEKMELERI[eylem];
    var o = PropertiesService.getScriptProperties();
    var hata = Number(o.getProperty('ayna_ag_hatasi_ms')) || 0;
    if (hata && Date.now() - hata < AYNA_DEVRE_MS) { // devre acik: ag yok, 5 dk'lik denetci onarir
      sekmeler.forEach(function (s) { o.setProperty('ayna_kirli_' + s, '1'); });
      return;
    }
    aynaIt_(sekmeler);
  } catch (e) { /* kopya yazmayi bozmaz */ }
}

// Kurulu (installable) onEdit: elle duzenlenen sekmeyi iter.
function aynaDuzenlendi(e) {
  try {
    var ad = e && e.range && e.range.getSheet().getName();
    if (!ad || !Object.prototype.hasOwnProperty.call(AYNA_SEKMELERI, ad)) return;
    if (!supabaseAyarliMi_()) return;
    aynaIt_(AYNA_DUZENLEME_SEKMELERI[ad] || [ad]);
  } catch (err) { /* yut */ }
}
