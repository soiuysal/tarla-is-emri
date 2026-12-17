// Supabase kopyasina itilecek satirlar: [{ anahtar, veri }]. Yalniz AYNA_SEKMELERI
// sutunlari; her veri'de sira (Sheet satir sirasi, 0 tabanli). Ag yok, yazma yok.

function aynaSatirlari_(sekme) {
  if (sekme === 'Saat_Sorulari') return aynaSaatSorulari_();
  var tanim = AYNA_SEKMELERI[sekme];
  if (!tanim) throw new Error('bilinmeyen_sekme');
  if (sekme === 'Ayarlar') return aynaAyarlari_();
  if ((sekme === 'Makineler' || sekme === 'Is_Makineleri') &&
      !SpreadsheetApp.getActiveSpreadsheet().getSheetByName(sekme)) return [];

  var tz = Session.getScriptTimeZone();
  var baslik = BASLIKLAR[sekme];
  var satirlar = sayfaSatirlari_(sablonSheetGetir_(sekme), baslik.length);
  var ek = null;
  if (sekme === 'Is_Emirleri') {
    ek = {
      adToId: tarlaAdToIdHaritasi_(BASLIKLAR.Tarlalar, sayfaSatirlari_(sablonSheetGetir_(SEKME.TARLALAR), BASLIKLAR.Tarlalar.length)),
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

// Elle eklenen tekrar anahtar (ayni is_turu iki kez): Apps Script sozlugu gibi son satir kalir;
// yoksa ayna_yaz butun sekmeyi tekrar_anahtar ile reddeder.
function aynaSonSatirKalir_(satirlar) {
  var son = {};
  satirlar.forEach(function (s, i) { son[s.anahtar] = i; });
  return satirlar.filter(function (s, i) { return son[s.anahtar] === i; });
}

// Anahtar = ayar adi; yalniz kopyalanan anahtarlar. okuma_kaynagi yoksa 'sheet'.
function aynaAyarlari_() {
  var harita = ayarlarOkuMap_(sablonSheetGetir_(SEKME.AYARLAR));
  var sonuc = [];
  AYNA_SEKMELERI.Ayarlar.sutunlar.forEach(function (anahtar) {
    var deger = harita[anahtar];
    if (anahtar === 'okuma_kaynagi' && (deger === undefined || deger === '')) deger = 'sheet';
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
