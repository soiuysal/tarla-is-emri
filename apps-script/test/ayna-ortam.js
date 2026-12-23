// Ayna itme testlerinin ortak ortami: sahte Sheet, ag, Script Properties, tetikleyiciler.
const crypto = require('node:crypto');
const { ortamKur } = require('./sahte-sheet');

const ANAHTAR = 'sb_secret_SAHTE_ANAHTAR_123';
const S = { rol: 'sofor', ad: 'Hakkı' };

function kur(secenek = {}) {
  const o = ortamKur();
  const { g, sekme } = o;
  sekme('Tarlalar', [{ tarla_id: 'T001', ad: 'Dere', alan_da: 10, aktif: 'Evet', geometri: '{"type":"Polygon"}' }], 2);
  sekme('Is_Emirleri', [
    { is_id: 'IE-0001', planlanan_tarih: '2026-01-01', tarla: 'Dere', alan_da: 10, durum: 'Yapılacak' },
    { is_id: 'IE-0002', planlanan_tarih: '2026-01-01', tarla: 'Dere', alan_da: 10, durum: 'Tamamlandı' }
  ], 2);
  sekme('Girdiler', []);
  sekme('Is_Turleri', []);
  ['Kayitlar', 'Konumlar'].forEach((ad) => sekme(ad, []));
  sekme('Ayarlar', [{ anahtar: 'yonetici_eposta', deger: 'yonetici@ornek.test' }]);
  sekme('Soforler', [{ ad: 'Hakkı', telefon: '0500', token: 'gizli', aktif: 'Evet', kisi_id: 'K-1' }]);

  const ozellik = {};
  if (secenek.ayarli !== false) { ozellik.SUPABASE_URL = 'https://x.supabase.test'; ozellik.SUPABASE_SERVICE_KEY = ANAHTAR; }
  g.PropertiesService = { getScriptProperties: () => ({
    getProperty: (k) => (k in ozellik ? ozellik[k] : null),
    getProperties: () => Object.assign({}, ozellik),
    setProperty: (k, v) => { ozellik[k] = String(v); },
    deleteProperty: (k) => { delete ozellik[k]; }
  }) };
  g.Utilities.DigestAlgorithm = { MD5: 'MD5' };
  g.Utilities.computeDigest = (alg, s) => Array.from(crypto.createHash('md5').update(s).digest()).map((b) => (b > 127 ? b - 256 : b));
  let uuid = 0;
  g.Utilities.getUuid = () => 'uuid-' + (++uuid);
  // Betik saati: sahte ag yavas cevap verirken ileri gider (yavasMs).
  const saat = { ek: 0 };
  const betikDate = require('vm').runInContext('Date', g);
  const gercekNow = betikDate.now.bind(betikDate);
  betikDate.now = () => gercekNow() + saat.ek;
  const cagrilar = [];
  // sonOkuma: 035'teki gibi sekmenin kabul edilen son okuma zamani; daha eskisine 'eski' doner.
  // kirli: kopyadaki kir (ayna_durumu.kirli), 035'teki kurallarla.
  // kanca(govde): itme cevaplanmadan once araya giren is (ornek baska bir calismanin yazmasi).
  // yazCevap: ayna_yaz icin 200 ile donen govde (ornek { ok: false, hata: 'tekrar_anahtar' }).
  const sunucu = { kod: 200, oku: {}, ozet: { ok: true, son_24_saat: 3 }, yavasMs: 0, yazCevap: null, sekmeCevap: {},
    sonOkuma: {}, kirli: new Set(), kanca: null };
  g.UrlFetchApp = { fetch(url, secenek2) {
    if (!url.includes('supabase.test')) return { getResponseCode: () => 500, getContentText: () => '' };
    const ad = url.split('/rpc/')[1];
    const govde = JSON.parse(secenek2.payload);
    cagrilar.push({ ad, govde, url, secenek: secenek2 });
    saat.ek += sunucu.yavasMs;
    const itme = ad === 'ayna_yaz' || ad === 'ayna_hassas_yaz';
    if (itme && sunucu.kanca) sunucu.kanca(govde);
    let cevap = { ok: true, satir_sayisi: 1, degisti: true };
    if (ad === 'ayna_yaz' && sunucu.yazCevap) cevap = sunucu.yazCevap;
    if (sunucu.sekmeCevap[govde.p_sekme] && ad !== 'ayna_oku') cevap = sunucu.sekmeCevap[govde.p_sekme];
    if (ad === 'ayna_oku') cevap = sunucu.oku[govde.p_sekme] || [];
    if (ad === 'golge_ozet') cevap = sunucu.ozet;
    if (itme && sunucu.kod === 200 && cevap.ok) {
      if (govde.p_okuma_ms < sunucu.sonOkuma[govde.p_sekme]) cevap = { ok: true, satir_sayisi: 1, degisti: false, eski: true };
      else { sunucu.sonOkuma[govde.p_sekme] = govde.p_okuma_ms; sunucu.kirli.delete(govde.p_sekme); }
    }
    if (sunucu.kod === 200 && ad === 'ayna_nabiz') govde.p_kirli.forEach((s) => sunucu.kirli.add(s));
    if (sunucu.kod === 200 && ad === 'ayna_kirli') {
      govde.p_kirli.filter((s) => !(sunucu.sonOkuma[s] >= govde.p_okuma_ms)).forEach((s) => sunucu.kirli.add(s));
    }
    const kod = sunucu.kod;
    return { getResponseCode: () => kod, getContentText: () => JSON.stringify(cevap) };
  } };
  const tetik = [];
  const yeniTetik = (ad) => {
    const t = { ad, tur: '' };
    const zincir = new Proxy({}, { get: (_, anahtar) => {
      if (anahtar === 'create') return () => { tetik.push(t); };
      return (...a) => { t.tur += anahtar + (a.length ? '(' + a.join(',') + ')' : '') + ';'; return zincir; };
    } });
    return zincir;
  };
  g.ScriptApp = {
    getProjectTriggers: () => tetik.map((t) => ({ getHandlerFunction: () => t.ad, t })),
    deleteTrigger: (x) => { tetik.splice(tetik.indexOf(x.t), 1); },
    newTrigger: yeniTetik
  };
  const postalar = [];
  g.MailApp = { sendEmail: (...a) => postalar.push(a) };
  const gunluk = [];
  g.Logger = { log: (...a) => gunluk.push(a.join(' ')) };
  g.console = { log: (...a) => gunluk.push(a.join(' ')), error: (...a) => gunluk.push(a.join(' ')) };
  return Object.assign(o, { saat, ozellik, cagrilar, sunucu, tetik, postalar, gunluk });
}
const yazilar = (o, ad) => o.cagrilar.filter((c) => c.ad === ad);
const sekmeler = (o, ad = 'ayna_yaz') => yazilar(o, ad).map((c) => c.govde.p_sekme);
const HESAPLI = ['Saat_Sorulari', 'Makine_Saatleri', 'Bakim_Durumlari'];
const HASSAS = ['Servisler', 'Tarla_Kadastro'];
const IS_SEKMELERI = ['Is_Emirleri', 'Is_Makineleri'].concat(HESAPLI);
// Kopya = Sheet yuku (Soforler'in ayna tablosu yok).
const kopyayiEsitle = (o) => o.g.aynaTumSekmeler_().filter((s) => s !== 'Soforler').forEach((s) => {
  o.sunucu.oku[s] = JSON.parse(JSON.stringify(o.g.aynaSatirlari_(s)));
});
// Ayni anda calisan baska bir betik: okuma bellegi paylasilmaz.
function ayriCalisma(o, is) {
  const bellek = o.g.AYNA_BELLEK_;
  o.g.AYNA_BELLEK_ = null;
  try { return is(); } finally { o.g.AYNA_BELLEK_ = bellek; }
}
const elle = (o, ad) => o.g.aynaDuzenlendi({ range: { getSheet: () => ({ getName: () => ad }) } });
// Is_Emirleri'nde gercek aralik: satir 1 tabanli (1 = baslik), sutun adiyla.
const isDuzenle = (o, satir, sutun, ns, nc) => o.g.aynaDuzenlendi({
  range: o.sayfalar.Is_Emirleri.getRange(satir, o.B.Is_Emirleri.indexOf(sutun) + 1, ns, nc) });
function makineEkle(o) {
  o.sekme('Makineler', [{ makine_id: 'M001', ad: 'Traktör', tur: 'Traktör', sayac: 'saat', durum: 'Çalışıyor', aktif: 'Evet' }]);
  o.sekme('Bakim_Planlari', [{ plan_id: 'P0001', makine_id: 'M001', bakim_adi: 'Yağ', aralik_saat: 250, onayli: 'Evet', aktif: 'Evet' }]);
  o.sekme('Saat_Okumalari', [{ okuma_id: 'O1', makine_id: 'M001', zaman: require('vm').runInContext('new Date(Date.now() - 86400000)', o.g), saat: 100 }]);
  o.sekme('Servisler', [{ servis_id: 'S001', ad: 'Usta', telefon: '0500 000 00 00', kisiler: 'Kisi|0500 000 00 01|usta' }]);
  ['Bakim_Kayitlari', 'Bakim_Anlatimlari', 'Is_Makineleri', 'Is_Hizlari', 'Makine_Belgeleri'].forEach((ad) => o.sekme(ad, []));
  return o;
}

module.exports = { ANAHTAR, S, kur, yazilar, sekmeler, HESAPLI, HASSAS, IS_SEKMELERI, kopyayiEsitle, elle, isDuzenle, makineEkle, ayriCalisma };
