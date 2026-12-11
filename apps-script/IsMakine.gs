// Islerde makine (docs/features/12-machinery.md 12.4): planlanan makineler ve
// soforun hangisiyle calistigi (Is_Makineleri, is + sofor basina tek satir).

function secilebilirMakine_(m) {
  return !!m.makine_id && m.aktif !== 'Hayır' && m.durum !== 'Satıldı';
}

// Makine sekmesi henuz yoksa bos liste (makine kullanmayan kurulum).
function secilebilirMakineler_() {
  if (!SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SEKME.MAKINELER)) return [];
  return makineSatirlari_(SEKME.MAKINELER).filter(secilebilirMakine_);
}

function planliListe_(hucre) {
  return String(hucre || '').split(',').map(function (s) { return s.trim(); }).filter(Boolean);
}

// -> { ok: true, metin: 'M001, M003' } | { ok: false, hata }
function planliMakineDogrula_(ham) {
  if (!Array.isArray(ham) || !ham.length) return { ok: true, metin: '' };
  var idler = secilebilirMakineler_().map(function (m) { return m.makine_id; });
  var secilen = [];
  for (var i = 0; i < ham.length; i++) {
    if (idler.indexOf(ham[i]) === -1) return { ok: false, hata: 'makine_gecersiz' };
    if (secilen.indexOf(ham[i]) === -1) secilen.push(ham[i]);
  }
  return { ok: true, metin: secilen.join(', ') };
}

// id o gruptan secilebilir bir makine mi? Romork, ekipman sayilir.
function makineUygun_(makineler, id, traktorMu) {
  return makineler.some(function (m) { return m.makine_id === id && (m.tur === 'Traktör') === traktorMu; });
}

// Secimi yazar. Verilmeyen ya da gecersiz alan eski degerini, o da yoksa
// plandaki tek makineyi alir; hicbiri yoksa bir sey yazilmaz. Isi asla
// engellemez. Kilit altinda cagrilir.
function isMakineYaz_(isId, sofor, params, planliHucre, zaman) {
  var planli = planliListe_(planliHucre);
  if (!planli.length && !params.traktor_id && !params.ekipman_id) return;
  var makineler = secilebilirMakineler_();
  if (!makineler.length) return;
  // Her dokunusta basliklari yeniden yazmamak icin yalniz sekme yokken.
  if (!SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SEKME.IS_MAKINELERI)) makineSekmeleriniGarantile_();
  var eski = makineSatirlari_(SEKME.IS_MAKINELERI).filter(function (r) { return r.is_id === isId && r.sofor === sofor; })[0];
  var sec = function (alan, traktorMu) {
    if (params[alan] && makineUygun_(makineler, params[alan], traktorMu)) return params[alan];
    if (eski && eski[alan]) return eski[alan];
    var tek = planli.filter(function (id) { return makineUygun_(makineler, id, traktorMu); });
    return tek.length === 1 ? tek[0] : '';
  };
  var h = { is_id: isId, sofor: sofor, traktor_id: sec('traktor_id', true), ekipman_id: sec('ekipman_id', false), zaman: zaman };
  if (!h.traktor_id && !h.ekipman_id) return;
  if (eski) satirGuncelle_(SEKME.IS_MAKINELERI, eski.satirNo, h);
  else satirEkle_(SEKME.IS_MAKINELERI, h);
}

// Sofor "Degistir" dedi. yaziEylemi_ kilidi altinda.
function isMakineIsle_(params, kimlik) {
  var bulunan = isEmriSatiriBul_(params.is_id);
  if (!bulunan) return { ok: false, hata: 'is_bulunamadi' };
  var makineler = secilebilirMakineler_();
  var traktor = params.traktor_id, ekipman = params.ekipman_id;
  if ((!traktor && !ekipman) || (traktor && !makineUygun_(makineler, traktor, true)) ||
      (ekipman && !makineUygun_(makineler, ekipman, false))) return { ok: false, hata: 'makine_gecersiz' };
  isMakineYaz_(params.is_id, kimlik.ad, params, bulunan.veri[bulunan.baslik.indexOf('planli_makineler')], olayZamani_(params));
  kayitEkle_(params.is_id, kimlik.ad, 'is_makine', '', '', [traktor, ekipman].filter(Boolean).join(' + '), params.istemci_islem_id);
  return { ok: true };
}

// ---- Saat sorusu (12.5) ----

// Soforden saati istenecek traktorler. Son okuma saat_sor_gun gunluk (ya da hic
// yok) ise; saatli bir bakim yaklasmissa yakin_sor_gun yeter. Durum her
// yenilemede cagrilir: sekmelere yazmaz.
// -> makine_id -> { son_saat, son_saat_tarihi, bakima_kalan_saat? }
function saatSorulari_(makineler) {
  var sonuc = {};
  var traktorler = makineler.filter(function (m) { return m.tur === 'Traktör' && m.sayac === 'saat'; });
  var kitap = SpreadsheetApp.getActiveSpreadsheet();
  if (!traktorler.length || !kitap.getSheetByName(SEKME.SAAT_OKUMALARI)) return sonuc;
  var ayarlar = ayarlarOkuMap_(sablonSheetGetir_(SEKME.AYARLAR));
  var esik = { saat: Number(ayarlar.yakin_esik_saat) || 30, gun: 14, belge: 30 };
  var okumalar = makineSatirlari_(SEKME.SAAT_OKUMALARI);
  var bugun = bugunTurkiye_();
  var yakin = {}; // makine_id -> en yakin saatli bakima kalan saat
  bakimDurumlari_({
    makineler: traktorler, okumalar: okumalar,
    planlar: makineSatirlari_(SEKME.BAKIM_PLANLARI), kayitlar: makineSatirlari_(SEKME.BAKIM_KAYITLARI)
  }, bugun, esik).forEach(function (x) {
    if (x.tur !== 'bakim' || x.kalan_saat === null || x.kalan_saat > Math.min(esik.saat, x.aralik_saat / 4)) return;
    if (yakin[x.makine_id] === undefined || x.kalan_saat < yakin[x.makine_id]) yakin[x.makine_id] = x.kalan_saat;
  });
  traktorler.forEach(function (m) {
    var son = sonOkuma_(okumalar, m.makine_id);
    var yakinda = yakin[m.makine_id] !== undefined;
    var sinir = yakinda ? Number(ayarlar.yakin_sor_gun) || 2 : Number(ayarlar.saat_sor_gun) || 7;
    if (son && gunNo_(bugun) - gunNo_(gunYap_(son.zaman)) < sinir) return;
    var s = { son_saat: son ? son.saat : null, son_saat_tarihi: son ? gunYap_(son.zaman) : '' };
    if (yakinda) s.bakima_kalan_saat = yakin[m.makine_id];
    sonuc[m.makine_id] = s;
  });
  return sonuc;
}

// Soforun cevabi. Cevrimdisi kuyruktan gelen okuma dokunulan ani tasir, ama son
// okumadan geriye dusmez. yaziEylemi_ kilidi altinda.
function saatGirIsle_(params, kimlik) {
  var makine = kimlikleBul_(secilebilirMakineler_(), 'makine_id', params.makine_id);
  if (!makine) return { ok: false, hata: 'makine_bulunamadi' };
  if (makine.sayac !== 'saat') return { ok: false, hata: 'sayac_yok' };
  var s = saatDegeri_(params.saat);
  if (!s.ok) return s;
  makineSekmeleriniGarantile_();
  var okumalar = makineSatirlari_(SEKME.SAAT_OKUMALARI);
  var son = sonOkuma_(okumalar, makine.makine_id);
  var zaman = olayZamani_(params);
  if (son && zaman.getTime() < son.zaman.getTime()) zaman = son.zaman;
  var kontrol = saatKontrol_(s.deger, son, zaman, params.emin === true);
  if (!kontrol.ok) return kontrol;
  saatOkumasiEkle_(okumalar, makine.makine_id, s.deger, kimlik.ad, 'soru', zaman);
  kayitEkle_(makine.makine_id, kimlik.ad, 'saat_gir', '', '', String(s.deger), params.istemci_islem_id);
  return { ok: true };
}

// is_id -> [{ sofor, traktor_id, ekipman_id }]
function isMakineKullanimi_() {
  var sonuc = {};
  if (!SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SEKME.IS_MAKINELERI)) return sonuc;
  makineSatirlari_(SEKME.IS_MAKINELERI).forEach(function (r) {
    if (!r.is_id) return;
    (sonuc[r.is_id] = sonuc[r.is_id] || []).push({ sofor: r.sofor, traktor_id: r.traktor_id, ekipman_id: r.ekipman_id });
  });
  return sonuc;
}

// Tamamlanan islerde calisilan dekar: alan, o iste makine secen soforlere esit
// bolunur ve her birinin traktorune ve ekipmanina yazilir. Saklanmaz; is geri
// alininca kendiliginden duzelir. -> [{ makine_id, gun, alan }]
function dekarKayitlari_() {
  var kullanim = isMakineKullanimi_();
  var baslik = BASLIKLAR.Is_Emirleri;
  var al = function (r, ad) { return r[baslik.indexOf(ad)]; };
  var sonuc = [];
  sayfaSatirlari_(sablonSheetGetir_(SEKME.IS_EMIRLERI), baslik.length).forEach(function (r) {
    var satirlar = kullanim[al(r, 'is_id')];
    if (!satirlar || al(r, 'durum') !== 'Tamamlandı' || !al(r, 'tamamlanma_zamani')) return;
    var pay = (Number(al(r, 'alan_da')) || 0) / satirlar.length;
    var gun = gunYap_(al(r, 'tamamlanma_zamani'));
    satirlar.forEach(function (s) {
      [s.traktor_id, s.ekipman_id].forEach(function (id) { if (id) sonuc.push({ makine_id: id, gun: gun, alan: pay }); });
    });
  });
  return sonuc;
}
