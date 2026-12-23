// Supabase kopyasina itilecek satirlar: [{ anahtar, veri }]. Ham sekmelerde yalniz AYNA_SEKMELERI
// sutunlari, hesaplanan ve hassas sekmelerde yalniz asagida tek tek yazilan alanlar. Her veri'de sira
// (satir sirasi, 0 tabanli). Ag yok; Sheet'e veri yazilmaz.

function aynaSatirlari_(sekme) {
  if (sekme === 'Saat_Sorulari') return aynaSaatSorulari_();
  if (sekme === 'Makine_Saatleri') return aynaMakineSaatleri_();
  if (sekme === 'Bakim_Durumlari') return aynaBakimDurumlari_();
  if (sekme === 'Servisler') return aynaServisler_();
  if (sekme === 'Tarla_Kadastro') return aynaTarlaKadastro_();
  var tanim = AYNA_SEKMELERI[sekme];
  if (!tanim) throw new Error('bilinmeyen_sekme');
  if (sekme === 'Ayarlar') return aynaAyarlari_();
  if ((sekme === 'Makineler' || sekme === 'Is_Makineleri') &&
      !SpreadsheetApp.getActiveSpreadsheet().getSheetByName(sekme)) return [];

  var tz = Session.getScriptTimeZone();
  var baslik = BASLIKLAR[sekme];
  var satirlar = aynaHamSatirlar_(sekme);
  var ek = null;
  if (sekme === 'Is_Emirleri') {
    ek = {
      adToId: tarlaAdToIdHaritasi_(BASLIKLAR.Tarlalar, aynaHamSatirlar_(SEKME.TARLALAR)),
      gruplar: isGruplari_(),
      kaynaklar: isKaynaklari_()
    };
  }
  var sonuc = [];
  satirlar.forEach(function (r, i) {
    var veri = {};
    tanim.sutunlar.forEach(function (ad) {
      var hucre = r[baslik.indexOf(ad)];
      if (AYNA_TARIH_SUTUNLARI.indexOf(ad) > -1) veri[ad] = tarihStrYap_(hucre, tz);
      else if (AYNA_ZAMAN_SUTUNLARI.indexOf(ad) > -1) veri[ad] = zamanStr_(hucre, tz);
      else veri[ad] = hucre;
    });
    veri.sira = i;
    if (sekme === 'Tarlalar') {
      var geometri = null;
      if (veri.geometri) {
        try { geometri = JSON.parse(veri.geometri); } catch (err) { geometri = null; }
      }
      veri.geometri = geometri;
    } else if (sekme === 'Is_Emirleri') {
      var isId = veri.is_id;
      var kaynak = ek.kaynaklar[isId] || {};
      veri.su_lt_da = suGoster_(veri.su_lt_da);
      veri._tarla_id = isEmriTarlaId_(baslik, r, ek.adToId);
      veri._grup_id = ek.gruplar[isId] || '';
      veri._baslama_kaynagi = kaynak.baslama || '';
      veri._tamamlama_kaynagi = kaynak.tamamlama || '';
    } else if (sekme === 'Konumlar' && (!veri.sofor || !veri.zaman)) {
      return;
    }
    var anahtar = sekme === 'Is_Makineleri' ? veri.is_id + '|' + veri.sofor : veri[tanim.anahtar];
    if (anahtar === '' || anahtar === '|' || anahtar === undefined) return; // bos satir ya da kimliksiz kisi
    sonuc.push({ anahtar: String(anahtar), veri: veri });
  });
  return AYNA_SON_KAZANIR.indexOf(sekme) > -1 ? aynaSonSatirKalir_(sonuc) : sonuc;
}

// Sekmenin ham satirlari; bellek acikken bir kez okunur. Tarlalar (uc yuk), Is_Emirleri (yuk ve dekarKayitlari_)
// ve Kayitlar (isGruplari_, isKaynaklari_) boylece paylasilir. Donen satirlar degistirilmez.
function aynaHamSatirlar_(sekme) {
  return aynaBellek_('ham_' + sekme, function () {
    return sayfaSatirlari_(sablonSheetGetir_(sekme), BASLIKLAR[sekme].length);
  });
}

// Elle eklenen tekrar anahtar (ayni is_turu iki kez): Apps Script sozlugu gibi son satir kalir;
// yoksa ayna_yaz butun sekmeyi tekrar_anahtar ile reddeder.
function aynaSonSatirKalir_(satirlar) {
  var son = {};
  satirlar.forEach(function (s, i) { son[s.anahtar] = i; });
  return satirlar.filter(function (s, i) { return son[s.anahtar] === i; });
}

// Anahtar = ayar adi; yalniz kopyalanan anahtarlar. Okuma kaynaklari yoksa 'sheet'.
function aynaAyarlari_() {
  var harita = ayarlarOkuMap_(sablonSheetGetir_(SEKME.AYARLAR));
  var sonuc = [];
  AYNA_SEKMELERI.Ayarlar.sutunlar.forEach(function (anahtar) {
    var deger = harita[anahtar];
    var kaynak = anahtar === 'okuma_kaynagi' || anahtar === 'yonetici_okuma_kaynagi';
    if (kaynak && (deger === undefined || deger === '')) deger = 'sheet';
    if (deger === undefined) return;
    sonuc.push({ anahtar: anahtar, veri: { deger: deger, sira: sonuc.length } });
  });
  sonuc.push({ anahtar: 'sheet_url', veri: { deger: SpreadsheetApp.getActiveSpreadsheet().getUrl(), sira: sonuc.length } });
  return sonuc;
}

// Makine sekmesi ya da saat okumasi yoksa bos liste (saatSorulari_ bunu kendisi yapar).
function aynaSaatSorulari_() {
  var sorular = saatSorulari_(secilebilirMakineler_());
  return Object.keys(sorular).map(function (id, i) {
    var s = sorular[id];
    var veri = { son_saat: s.son_saat === undefined ? null : s.son_saat, son_saat_tarihi: s.son_saat_tarihi || '', sira: i };
    if (s.bakima_kalan_saat !== undefined) veri.bakima_kalan_saat = s.bakima_kalan_saat;
    return { anahtar: id, veri: veri };
  });
}

// Makine kullanmayan kurulumda sekme acilmaz (false); eksik kalan makine sekmesi basligiyla acilir.
function aynaMakineSekmeleriVar_() {
  var kitap = SpreadsheetApp.getActiveSpreadsheet();
  if (!kitap.getSheetByName(SEKME.MAKINELER)) return false;
  if (MAKINE_SEKMELERI.some(function (ad) { return !kitap.getSheetByName(ad); })) makineSekmeleriniGarantile_();
  return true;
}

// Her makinenin saat bilgisi; eylemMakineListesi_ ile ayni hesap.
function aynaMakineSaatleri_() {
  if (!aynaMakineSekmeleriVar_()) return [];
  var tz = Session.getScriptTimeZone();
  var okumalar = makineSatirlari_(SEKME.SAAT_OKUMALARI);
  var tahmin = tahminiSaatler_(okumalar);
  return makineSatirlari_(SEKME.MAKINELER).filter(function (m) { return m.makine_id; }).map(function (m, i) {
    var veri = makineSaatBilgisi_(m, okumalar, tahmin, tz);
    veri.sira = i;
    return { anahtar: String(m.makine_id), veri: veri };
  });
}

// eylemMakineListesi_ yaklasanlar'i, hesaplandigi Istanbul gunuyle.
function aynaBakimDurumlari_() {
  if (!aynaMakineSekmeleriVar_()) return [];
  var gun = aynaIstanbulGunu_(); // hesaptan once: gece yarisi arada gecerse satirlar dunun sayilir, bugunun degil
  var anlatimli = anlatimliPlanlar_();
  return bakimDurumlariHesapla_().map(function (x, i) {
    var veri = yaklasanSatiri_(x, anlatimli);
    veri.gun = gun;
    veri.sira = i;
    return { anahtar: [x.tur, x.makine_id, x.plan_id].join('|'), veri: veri };
  });
}

// Hassas: telefon, not, kisiler.
function aynaServisler_() {
  if (!SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SEKME.SERVISLER)) return [];
  return makineSatirlari_(SEKME.SERVISLER).filter(function (s) { return s.servis_id; }).map(function (s, i) {
    var veri = servisSatiri_(s);
    veri.sira = i;
    return { anahtar: String(s.servis_id), veri: veri };
  });
}

// Hassas: ada ve parsel. Pasif tarlalar dahil; tekrar tarla_id'de tarlaKadastroBul_ gibi ilk satir kalir.
function aynaTarlaKadastro_() {
  var baslik = BASLIKLAR.Tarlalar;
  var gorulen = {}, sonuc = [];
  aynaHamSatirlar_(SEKME.TARLALAR).forEach(function (r, i) {
    var id = String(r[baslik.indexOf('tarla_id')]);
    if (!id || gorulen[id]) return;
    gorulen[id] = true;
    sonuc.push({ anahtar: id, veri: {
      tarla_id: id, ada: String(r[baslik.indexOf('ada')]), parsel: String(r[baslik.indexOf('parsel')]), sira: i
    } });
  });
  return sonuc;
}

// Bos Soforler.kisi_id hucrelerine kalici kimlik yazar; doldurulan sayiyi dondurur.
function kisiKimligiGarantile_() {
  var kilit = LockService.getScriptLock();
  if (!kilit.tryLock(10000)) throw new Error('kilit_alinamadi');
  try {
    var sheet = sablonSheetGetir_(SEKME.SOFORLER);
    sutunBasliginiGarantile_(sheet, BASLIKLAR.Soforler, 'kisi_id');
    var baslik = BASLIKLAR.Soforler;
    var sutun = baslik.indexOf('kisi_id');
    var satirlar = sayfaSatirlari_(sheet, baslik.length);
    var doldurulan = 0;
    satirlar.forEach(function (r, i) {
      if (!r[baslik.indexOf('ad')] || String(r[sutun] || '').trim()) return;
      sheet.getRange(i + 2, sutun + 1).setValue(Utilities.getUuid());
      doldurulan++;
    });
    return doldurulan;
  } finally {
    kilit.releaseLock();
  }
}
