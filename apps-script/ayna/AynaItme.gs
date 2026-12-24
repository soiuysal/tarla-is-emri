// Sheet -> Supabase kopyasi: tam sekme itme (docs/features/13-copy.md). Itme
// yazmanin yanitini asla degistirmez; basarisiz sekme "kirli" isaretlenir ve
// 5 dakikalik denetci yeniden dener.
var CIFTLIK_KODU = 'pilot';
var AYNA_DEVRE_MS = 5 * 60000; // yavas basarisizliktan sonra yazma yolu bu sure Supabase'e gitmez
var AYNA_YAVAS_MS = 5000;      // bundan uzun suren basarisiz cagri ag yavasligi sayilir (devre acilir)

var AYNA_IS_SEKMELERI = ['Is_Emirleri', 'Is_Makineleri', 'Saat_Sorulari'];
// Tamamlanan isleri degistirebilen eylemler: saat ve dekar yalniz tamamlanan islerden sayilir. basla ve yarim da
// zaten tamamlanmis iste makine secimini yazar: o yanitta (zatenTamam) bu liste kullanilir (aynaEylemSonrasi_).
var AYNA_IS_HESAPLI_SEKMELERI = AYNA_IS_SEKMELERI.concat(['Makine_Saatleri', 'Bakim_Durumlari']);
// AYNA_HESAPLI_SEKMELER ile ayni liste; yukleme sirasi belirsiz oldugundan burada tekrar yazilir.
var AYNA_MAKINE_HESAPLARI = ['Saat_Sorulari', 'Makine_Saatleri', 'Bakim_Durumlari'];
var AYNA_MAKINE_SEKMELERI = ['Makineler', 'Is_Makineleri'].concat(AYNA_MAKINE_HESAPLARI);
var AYNA_TARLA_SEKMELERI = ['Tarlalar', 'Is_Emirleri', 'Tarla_Kadastro'];
var AYNA_EYLEM_SEKMELERI = {
  basla: AYNA_IS_SEKMELERI, yarim: AYNA_IS_SEKMELERI, not_ekle: AYNA_IS_SEKMELERI, is_olustur: AYNA_IS_SEKMELERI,
  tamamla: AYNA_IS_HESAPLI_SEKMELERI, geri_al: AYNA_IS_HESAPLI_SEKMELERI, is_makine: AYNA_IS_HESAPLI_SEKMELERI,
  is_iptal: AYNA_IS_HESAPLI_SEKMELERI, is_guncelle: AYNA_IS_HESAPLI_SEKMELERI, is_isaretle: AYNA_IS_HESAPLI_SEKMELERI,
  konum: ['Konumlar'],
  tarla_ekle: AYNA_TARLA_SEKMELERI, tarla_guncelle: AYNA_TARLA_SEKMELERI, tarla_duzenle: AYNA_TARLA_SEKMELERI,
  mahsul_yenile: ['Tarlalar', 'Is_Emirleri'],
  saat_gir: AYNA_MAKINE_SEKMELERI, saat_ekle: AYNA_MAKINE_SEKMELERI, saat_gecersiz: AYNA_MAKINE_SEKMELERI,
  makine_kaydet: AYNA_MAKINE_SEKMELERI, servis_kaydet: AYNA_MAKINE_SEKMELERI.concat(['Servisler']),
  bakim_plani_kaydet: AYNA_MAKINE_SEKMELERI, bakim_kaydi_ekle: AYNA_MAKINE_SEKMELERI,
  bakim_kaydi_gecersiz: AYNA_MAKINE_SEKMELERI,
  sofor_kod_yenile: ['Soforler'], sofor_ekle: ['Soforler'], sofor_guncelle: ['Soforler']
};
// Kopyalanan sutunlara dokunmayan yazma eylemleri (telefon, foto, kod; makine foto/ruhsat/kilavuz dosyasi).
// Her yazma eylemi ya yukaridaki haritada ya burada olmali (test/ayna-eylem-kapsami.test.js).
var AYNA_ETKISIZ_EYLEMLER = ['ayar_telefon', 'ayar_foto', 'ayar_kod', 'makine_foto', 'makine_ruhsat', 'makine_kilavuz'];

// Elle duzenlenen sekme -> itilecek sekmeler. Kendisi kopyalanmayan sekmeler hesaplananlari degistirir.
var AYNA_DUZENLEME_SEKMELERI = {
  Tarlalar: AYNA_TARLA_SEKMELERI, Makineler: ['Makineler'].concat(AYNA_MAKINE_HESAPLARI),
  Is_Emirleri: ['Is_Emirleri'].concat(AYNA_MAKINE_HESAPLARI),
  Is_Makineleri: ['Is_Makineleri', 'Is_Emirleri'].concat(AYNA_MAKINE_HESAPLARI),
  Ayarlar: ['Ayarlar', 'Saat_Sorulari', 'Bakim_Durumlari'], Servisler: ['Servisler'],
  Saat_Okumalari: AYNA_MAKINE_HESAPLARI, Bakim_Planlari: AYNA_MAKINE_HESAPLARI, Bakim_Kayitlari: AYNA_MAKINE_HESAPLARI,
  Bakim_Anlatimlari: AYNA_MAKINE_HESAPLARI, Is_Hizlari: AYNA_MAKINE_HESAPLARI
};

function aynaTumSekmeler_() {
  return Object.keys(AYNA_SEKMELERI).concat(AYNA_HESAPLI_SEKMELER, AYNA_HASSAS_SEKMELER);
}

// Ham, hesaplanan (once soforun de okudugu Saat_Sorulari), hassas: gitmeyen bir yonetici sekmesi soforlerin
// sekmelerini kirletmez (aynaIt_ ilk hatada durur).
function aynaSirala_(sekmeler) {
  var sonrakiler = AYNA_HESAPLI_SEKMELER.concat(AYNA_HASSAS_SEKMELER);
  return sekmeler.filter(function (s) { return sonrakiler.indexOf(s) === -1; })
    .concat(sonrakiler.filter(function (s) { return sekmeler.indexOf(s) > -1; }));
}

function aynaOzetYap_(satirlar) {
  var bayt = Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, JSON.stringify(satirlar));
  return bayt.map(function (b) { return ('0' + ((b < 0 ? b + 256 : b) & 255).toString(16)).slice(-2); }).join('');
}

function aynaIstanbulGunu_() {
  return Utilities.formatDate(new Date(), 'Europe/Istanbul', 'yyyy-MM-dd');
}

// Sekmeyi okur. okumaMs ve gun okumadan once alinir: bellek acikken okumaMs onun acilisidir, gece yarisi
// arada gecerse satirlar dunun sayilir. Soforler once kalici kimlik alir.
function aynaOkuSekme_(sekme) {
  if (sekme === 'Soforler') kisiKimligiGarantile_(); // kilidi kendi alir; kilit tutulurken cagrilmaz
  var okumaMs = aynaBellekMs_();
  var gun = aynaIstanbulGunu_();
  return { satirlar: aynaSatirlari_(sekme), okumaMs: okumaMs, gun: gun };
}

// Kirli isareti konuldugu andir (ms).
function aynaKirliIsaretle_(sekme) {
  PropertiesService.getScriptProperties().setProperty('ayna_kirli_' + sekme, String(Date.now()));
}

// Okumadan sonra konan isaret kalir: gonderilen satirlar o yazmayi icermeyebilir. Itme kopyadaki kiri sildigi icin
// yeniden bildirilir, isaretin kendi aniyla (ayna_kirli yalniz son okumadan yeni ana bakar). Eski bicim '1' silinir.
function aynaKirliSil_(sekme, okumaMs) {
  var o = PropertiesService.getScriptProperties();
  var isaret = Number(o.getProperty('ayna_kirli_' + sekme));
  if (isaret > okumaMs) aynaKirliBildir_([sekme], isaret);
  else o.deleteProperty('ayna_kirli_' + sekme);
}

// Okunmus yuku gonderir (hassas sekme yalniz ayna_hassas_yaz'a); basarida kirli bayragini siler ve ozeti kaydeder.
// Donus {ok, yavas}: yavas = basarisiz cagri AYNA_YAVAS_MS'den uzun surdu (zaman asimi gibi);
// yalniz o zaman devre acilir. Hizli cevaplar (HTTP hatasi, ok:false) devreyi acmaz.
function aynaGonder_(sekme, okunan) {
  var bas = Date.now();
  var cevap = supabaseServisRpc_(AYNA_HASSAS_SEKMELER.indexOf(sekme) > -1 ? 'ayna_hassas_yaz' : 'ayna_yaz', {
    p_ciftlik_kod: CIFTLIK_KODU, p_sekme: sekme, p_satirlar: okunan.satirlar, p_okuma_ms: okunan.okumaMs
  });
  var o = PropertiesService.getScriptProperties();
  if (cevap && cevap.ok === true) {
    aynaKirliSil_(sekme, okunan.okumaMs);
    if (!cevap.eski) {
      o.setProperty('ayna_ozet_' + sekme, aynaOzetYap_(okunan.satirlar));
      if (AYNA_GUNLUK_SEKMELER[sekme]) o.setProperty(AYNA_GUNLUK_SEKMELER[sekme], okunan.gun);
    }
    return { ok: true, yavas: false };
  }
  aynaKirliIsaretle_(sekme);
  var yavas = Date.now() - bas > AYNA_YAVAS_MS;
  if (yavas) o.setProperty('ayna_ag_hatasi_ms', String(Date.now()));
  return { ok: false, yavas: yavas };
}

// Hizli basarisizlikta sekmeler kopyada hemen kirli olur: okuyucular kopya_guncel=false gorup
// Apps Script'e duser. basMs: itme denemesinin basi; kopyada daha yeni okunmus itme varsa dokunulmaz.
function aynaKirliBildir_(sekmeler, basMs) {
  try {
    supabaseServisRpc_('ayna_kirli', { p_ciftlik_kod: CIFTLIK_KODU, p_kirli: sekmeler, p_okuma_ms: basMs });
  } catch (e) { /* yut: 5 dakikalik denetci yine bildirir */ }
}

// Ilk basarisizlikta durur: o sekme ve kalanlar kirli isaretlenir, kalanlar icin itme yapilmaz.
function aynaIt_(sekmeler) {
  aynaBellekAc_();
  try {
    return aynaSiraylaIt_(aynaSirala_(sekmeler), aynaBellekMs_());
  } finally {
    aynaBellekKapat_();
  }
}

function aynaSiraylaIt_(sekmeler, basMs) {
  var basarisiz = [];
  for (var i = 0; i < sekmeler.length; i++) {
    var sonuc = { ok: false, yavas: false }; // okuma istisnasi ag hatasi degildir
    try { sonuc = aynaGonder_(sekmeler[i], aynaOkuSekme_(sekmeler[i])); } catch (e) { /* asagida kirli */ }
    if (!sonuc.ok) {
      basarisiz = sekmeler.slice(i);
      try { basarisiz.forEach(aynaKirliIsaretle_); } catch (e2) { /* yut */ }
      if (!sonuc.yavas) aynaKirliBildir_(basarisiz, basMs);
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
    var sekmeler = sonuc.zatenTamam === true ? AYNA_IS_HESAPLI_SEKMELERI : AYNA_EYLEM_SEKMELERI[eylem];
    var o = PropertiesService.getScriptProperties();
    var hata = Number(o.getProperty('ayna_ag_hatasi_ms')) || 0;
    if (hata && Date.now() - hata < AYNA_DEVRE_MS) { // devre acik (yavas ag): ag yok, 5 dk'lik denetci onarir
      sekmeler.forEach(aynaKirliIsaretle_);
      return;
    }
    aynaIt_(sekmeler);
  } catch (e) { /* kopya yazmayi bozmaz */ }
}

// Is_Emirleri'nde tek hucre: hesaplanan sekmeler yalniz tamamlanan isleri sayar. 'durum' disinda bir hucre,
// satir Tamamlandi degilse onlari degistirmez (basit onEdit ayni satira yazar ama durum'a dokunmaz).
// Coklu hucre ya da okunamayan aralik: true.
function aynaIsHesabiEtkiler_(aralik) {
  try {
    if (aralik.getNumRows() !== 1 || aralik.getNumColumns() !== 1) return true;
    var durumSutunu = BASLIKLAR.Is_Emirleri.indexOf('durum') + 1;
    return aralik.getColumn() === durumSutunu ||
      aralik.getSheet().getRange(aralik.getRow(), durumSutunu).getValue() === 'Tamamlandı';
  } catch (e) { return true; }
}

// Kurulu (installable) onEdit: elle duzenlenen sekmeyi ve ona bagli olanlari iter.
function aynaDuzenlendi(e) {
  try {
    var ad = e && e.range && e.range.getSheet().getName();
    if (!ad || !kayitSheetteMi_()) return;
    var bagli = Object.prototype.hasOwnProperty.call(AYNA_DUZENLEME_SEKMELERI, ad);
    if (!bagli && !Object.prototype.hasOwnProperty.call(AYNA_SEKMELERI, ad)) return;
    if (!supabaseAyarliMi_()) return;
    if (ad === SEKME.IS_EMIRLERI && !aynaIsHesabiEtkiler_(e.range)) bagli = false;
    aynaIt_(bagli ? AYNA_DUZENLEME_SEKMELERI[ad] : [ad]);
  } catch (err) { /* yut */ }
}
