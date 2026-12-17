// Ayna itmesi: yazma sonrasi, denetci, gece karsilastirmasi, tetikleyiciler. Ag sahte UrlFetchApp ile.
const test = require('node:test');
const assert = require('node:assert');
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
  // yazCevap: ayna_yaz icin 200 ile donen govde (ornek { ok: false, hata: 'tekrar_anahtar' }).
  const sunucu = { kod: 200, oku: {}, ozet: { ok: true, son_24_saat: 3 }, yavasMs: 0, yazCevap: null };
  g.UrlFetchApp = { fetch(url, secenek2) {
    if (!url.includes('supabase.test')) return { getResponseCode: () => 500, getContentText: () => '' };
    const ad = url.split('/rpc/')[1];
    const govde = JSON.parse(secenek2.payload);
    cagrilar.push({ ad, govde, url, secenek: secenek2 });
    saat.ek += sunucu.yavasMs;
    let cevap = { ok: true, satir_sayisi: 1, degisti: true };
    if (ad === 'ayna_yaz' && sunucu.yazCevap) cevap = sunucu.yazCevap;
    if (ad === 'ayna_oku') cevap = sunucu.oku[govde.p_sekme] || [];
    if (ad === 'golge_ozet') cevap = sunucu.ozet;
    return { getResponseCode: () => sunucu.kod, getContentText: () => JSON.stringify(cevap) };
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
  return Object.assign(o, { ozellik, cagrilar, sunucu, tetik, postalar, gunluk });
}
const yazilar = (o, ad) => o.cagrilar.filter((c) => c.ad === ad);

test('yazma sonrasi eslenen sekmeler kilit disinda itilir; yanit itme kapaliyken ayniyla ayni', () => {
  const a = kur();
  const sonA = a.g.yaziEylemi_('tamamla', { is_id: 'IE-0001', istemci_islem_id: 'x1' }, S);
  const yazilanlar = yazilar(a, 'ayna_yaz').map((c) => c.govde.p_sekme);
  assert.deepStrictEqual(yazilanlar, ['Is_Emirleri', 'Is_Makineleri', 'Saat_Sorulari']);
  const c = yazilar(a, 'ayna_yaz')[0];
  assert.strictEqual(c.govde.p_ciftlik_kod, 'pilot');
  assert.ok(c.govde.p_okuma_ms > 0 && Array.isArray(c.govde.p_satirlar));
  assert.ok(c.url.endsWith('/rest/v1/rpc/ayna_yaz'));
  assert.strictEqual(c.secenek.headers['Content-Profile'], 'api');
  // itme calisirken kilit bos olmali: kilit birakildiktan sonra
  assert.strictEqual(a.olaylar.lastIndexOf('birak') >= 0, true);

  const b = kur({ ayarli: false });
  const sonB = b.g.yaziEylemi_('tamamla', { is_id: 'IE-0001', istemci_islem_id: 'x1' }, S);
  assert.strictEqual(yazilar(b, 'ayna_yaz').length, 0);
  assert.strictEqual(JSON.stringify(sonA), JSON.stringify(sonB));
  // bilinmeyen eylem / tekrar: itme yok
  const n = a.cagrilar.length;
  a.g.aynaEylemSonrasi_('bilinmeyen', { ok: true });
  a.g.aynaEylemSonrasi_('tamamla', { ok: true, tekrar: true });
  a.g.aynaEylemSonrasi_('tamamla', { ok: false });
  assert.strictEqual(a.cagrilar.length, n);
});

test('itme basarisiz: yazma bozulmaz, sekme kirli; sonraki denetci yeniden dener ve temizler', () => {
  const o = kur();
  o.sunucu.kod = 500;
  const sonuc = o.g.yaziEylemi_('tamamla', { is_id: 'IE-0001', istemci_islem_id: 'x2' }, S);
  assert.strictEqual(sonuc.ok, true);
  assert.strictEqual(o.ozellik.ayna_kirli_Is_Emirleri, '1');
  o.sunucu.kod = 200;
  o.g.aynaKontrol();
  assert.strictEqual(o.ozellik.ayna_kirli_Is_Emirleri, undefined);
  const nabiz = yazilar(o, 'ayna_nabiz').pop();
  assert.deepStrictEqual(nabiz.govde.p_kirli, []);
});

test('aynaKontrol yalniz degisen sekmeleri iter ve her seferinde nabiz atar', () => {
  const o = kur();
  o.g.kopyayiBastanKur();
  o.cagrilar.length = 0;
  o.g.aynaKontrol();
  assert.strictEqual(yazilar(o, 'ayna_yaz').length, 0);
  assert.strictEqual(yazilar(o, 'ayna_nabiz').length, 1);
  o.sayfalar.Is_Emirleri.d[1][o.B.Is_Emirleri.indexOf('durum')] = 'Başladı';
  o.cagrilar.length = 0;
  o.g.aynaKontrol();
  assert.deepStrictEqual(yazilar(o, 'ayna_yaz').map((c) => c.govde.p_sekme), ['Is_Emirleri']);
  assert.strictEqual(yazilar(o, 'ayna_nabiz').length, 1);
  // gun degisince saat sorulari yeniden gider
  o.ozellik.ayna_saat_gun = '2000-01-01';
  o.cagrilar.length = 0;
  o.g.aynaKontrol();
  assert.deepStrictEqual(yazilar(o, 'ayna_yaz').map((c) => c.govde.p_sekme), ['Saat_Sorulari']);
});

test('gece karsilastirmasi: Senkron_Durumu satirlari, farkta yeniden itme ve degersiz e-posta', () => {
  const o = kur();
  o.g.kopyayiBastanKur();
  // kopya = Sheet yuku, yalniz Is_Emirleri'nde bir satir farkli
  ['Tarlalar', 'Is_Emirleri', 'Is_Turleri', 'Girdiler', 'Konumlar', 'Makineler', 'Is_Makineleri', 'Ayarlar', 'Saat_Sorulari'].forEach((s) => {
    o.sunucu.oku[s] = JSON.parse(JSON.stringify(o.g.aynaSatirlari_(s)));
  });
  o.sunucu.oku.Is_Emirleri[0].veri.durum = 'GIZLI-DEGER-XYZ';
  o.cagrilar.length = 0;
  const r = o.g.aynaGeceKarsilastir();
  assert.strictEqual(r.fark, 1);
  const d = o.sayfalar.Senkron_Durumu.d;
  assert.deepStrictEqual(JSON.parse(JSON.stringify(d[0])), o.B.Senkron_Durumu);
  const satir = (sekme) => d.find((x) => x[1] === sekme);
  assert.strictEqual(satir('Tarlalar')[2], 'tamam');
  assert.strictEqual(satir('Is_Emirleri')[2], 'fark');
  assert.strictEqual(satir('Is_Emirleri')[3], 1);
  assert.strictEqual(satir('Is_Emirleri')[4], 'IE-0001');
  assert.ok(!d.some((x) => x[1] === 'Soforler'));
  assert.deepStrictEqual(JSON.parse(JSON.stringify(satir('golge_farklari').slice(2, 5))), ['son_24_saat', 3, '']);
  assert.ok(!yazilar(o, 'ayna_oku').some((c) => c.govde.p_sekme === 'Soforler'));
  assert.deepStrictEqual(yazilar(o, 'ayna_yaz').map((c) => c.govde.p_sekme), ['Is_Emirleri']);
  assert.strictEqual(o.postalar.length, 1);
  assert.strictEqual(o.postalar[0][0], 'yonetici@ornek.test');
  assert.strictEqual(o.postalar[0][1], 'Kopya farkı bulundu ve onarıldı');
  assert.ok(!/GIZLI-DEGER|Dere|IE-0001/.test(o.postalar[0][2]));
  // fark yoksa e-posta yok
  o.postalar.length = 0;
  o.sunucu.oku.Is_Emirleri = JSON.parse(JSON.stringify(o.g.aynaSatirlari_('Is_Emirleri')));
  o.g.aynaGeceKarsilastir();
  assert.strictEqual(o.postalar.length, 0);
});

test('kopyayiKur iki kez: her tetikleyici bir tane; 03:30 Istanbul', () => {
  const o = kur();
  o.g.kopyayiKur();
  o.g.kopyayiKur();
  assert.deepStrictEqual(o.tetik.map((t) => t.ad).sort(), ['aynaDuzenlendi', 'aynaGeceKarsilastir', 'aynaKontrol']);
  assert.ok(o.tetik.find((t) => t.ad === 'aynaGeceKarsilastir').tur.includes("inTimezone(Europe/Istanbul);atHour(3);nearMinute(30)"));
  assert.ok(o.tetik.find((t) => t.ad === 'aynaKontrol').tur.includes('everyMinutes(5)'));
  assert.ok(o.tetik.find((t) => t.ad === 'aynaDuzenlendi').tur.includes('onEdit'));
  assert.ok(yazilar(o, 'ayna_yaz').some((c) => c.govde.p_sekme === 'Soforler'));
});

test('elle duzenleme: AYNA sekmesi itilir, baska sekme yok sayilir', () => {
  const o = kur();
  const e = (ad) => ({ range: { getSheet: () => ({ getName: () => ad }) } });
  o.g.aynaDuzenlendi(e('Kayitlar'));
  assert.strictEqual(o.cagrilar.length, 0);
  o.g.aynaDuzenlendi(e('Girdiler'));
  assert.deepStrictEqual(yazilar(o, 'ayna_yaz').map((c) => c.govde.p_sekme), ['Girdiler']);
});

test('servis anahtari hicbir gunluge girmez', () => {
  const o = kur();
  o.g.yaziEylemi_('tamamla', { is_id: 'IE-0001', istemci_islem_id: 'x3' }, S);
  o.sunucu.kod = 500;
  o.g.yaziEylemi_('basla', { is_id: 'IE-0001', istemci_islem_id: 'x4' }, S);
  o.g.aynaKontrol();
  o.g.aynaGeceKarsilastir();
  o.g.kopyayiKur();
  assert.ok(!o.gunluk.some((s) => s.includes(ANAHTAR)));
  const hepsi = JSON.stringify(o.sayfalar.Senkron_Durumu.d) + JSON.stringify(o.ozellik).replace(ANAHTAR, '');
  assert.ok(!hepsi.includes(ANAHTAR));
});

test('ilk basarisizlik cagriyi durdurur, kalanlar fetch edilmeden kirli', () => {
  const o = kur();
  o.sunucu.kod = 500;
  const r = o.g.aynaIt_(['Is_Emirleri', 'Is_Makineleri', 'Saat_Sorulari']);
  assert.strictEqual(r.ok, false);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(r.basarisiz)), ['Is_Emirleri', 'Is_Makineleri', 'Saat_Sorulari']);
  assert.strictEqual(yazilar(o, 'ayna_yaz').length, 1);
  ['Is_Emirleri', 'Is_Makineleri', 'Saat_Sorulari'].forEach((s) => assert.strictEqual(o.ozellik['ayna_kirli_' + s], '1'));
});

test('devre: yavas basarisizliktan sonra 5 dk yazma yolu fetch yapmaz, yalniz kirli isaretler', () => {
  const o = kur();
  o.sunucu.kod = 500;
  o.sunucu.yavasMs = 6000; // zaman asimi gibi: cevap 5 sn'den gec
  o.g.yaziEylemi_('tamamla', { is_id: 'IE-0001', istemci_islem_id: 'd1' }, S);
  assert.ok(o.ozellik.ayna_ag_hatasi_ms);
  // yavas agda kopyaya ikinci bir cagri (kirli bildirimi) yapilmaz; 5 dk'lik denetci bildirir.
  assert.strictEqual(yazilar(o, 'ayna_kirli').length, 0);
  o.sunucu.kod = 200;
  o.sunucu.yavasMs = 0;
  o.cagrilar.length = 0;
  const sonuc = o.g.yaziEylemi_('basla', { is_id: 'IE-0001', istemci_islem_id: 'd2' }, S);
  assert.strictEqual(sonuc.ok, true);
  assert.strictEqual(o.cagrilar.length, 0);
  assert.strictEqual(o.ozellik.ayna_kirli_Is_Emirleri, '1');
  // 5 dakika sonra yeniden denenir
  o.ozellik.ayna_ag_hatasi_ms = String(Date.now() - 6 * 60000);
  o.g.aynaEylemSonrasi_('yarim', { ok: true });
  assert.ok(yazilar(o, 'ayna_yaz').length > 0);
});

test('aynaKontrol devreyi yok sayar ve basariyla temizler', () => {
  const o = kur();
  o.ozellik.ayna_ag_hatasi_ms = String(Date.now());
  o.ozellik.ayna_kirli_Is_Emirleri = '1';
  o.g.aynaKontrol();
  assert.ok(yazilar(o, 'ayna_yaz').some((c) => c.govde.p_sekme === 'Is_Emirleri'));
  assert.strictEqual(o.ozellik.ayna_ag_hatasi_ms, undefined);
  assert.strictEqual(o.ozellik.ayna_kirli_Is_Emirleri, undefined);
});

test('ayar_telefon hicbir sey itmez', () => {
  const o = kur();
  o.g.aynaEylemSonrasi_('ayar_telefon', { ok: true });
  o.g.aynaEylemSonrasi_('ayar_foto', { ok: true });
  o.g.aynaEylemSonrasi_('ayar_kod', { ok: true });
  assert.strictEqual(o.cagrilar.length, 0);
});

test('hizli basarisizlik (HTTP 500): sekmeler hemen kopyada kirli, devre acilmaz, sonraki yazma yine iter', () => {
  const o = kur();
  o.sunucu.kod = 500;
  const sonuc = o.g.yaziEylemi_('tamamla', { is_id: 'IE-0001', istemci_islem_id: 'h1' }, S);
  assert.strictEqual(sonuc.ok, true);
  assert.strictEqual(o.ozellik.ayna_ag_hatasi_ms, undefined);
  const kirli = yazilar(o, 'ayna_kirli');
  assert.strictEqual(kirli.length, 1);
  assert.deepStrictEqual(kirli[0].govde.p_kirli, ['Is_Emirleri', 'Is_Makineleri', 'Saat_Sorulari']);
  assert.strictEqual(kirli[0].govde.p_ciftlik_kod, 'pilot');
  // p_okuma_ms: itme denemesinin basi; basarisiz okumadan once ya da ayni an.
  assert.ok(kirli[0].govde.p_okuma_ms > 0 && kirli[0].govde.p_okuma_ms <= yazilar(o, 'ayna_yaz')[0].govde.p_okuma_ms);
  assert.strictEqual(yazilar(o, 'ayna_nabiz').length, 0); // nabiz yalniz denetcinin: durmus denetci gizlenmez
  o.cagrilar.length = 0;
  o.g.yaziEylemi_('basla', { is_id: 'IE-0001', istemci_islem_id: 'h2' }, S);
  assert.strictEqual(yazilar(o, 'ayna_yaz').length, 1);
});

test('ok:false cevabi da hizli basarisizliktir: kirli bildirilir, devre acilmaz', () => {
  const o = kur();
  o.sunucu.yazCevap = { ok: false, hata: 'tekrar_anahtar' };
  o.g.yaziEylemi_('tamamla', { is_id: 'IE-0001', istemci_islem_id: 'k1' }, S);
  assert.strictEqual(o.ozellik.ayna_ag_hatasi_ms, undefined);
  assert.strictEqual(o.ozellik.ayna_kirli_Is_Emirleri, '1');
  assert.deepStrictEqual(yazilar(o, 'ayna_kirli')[0].govde.p_kirli, ['Is_Emirleri', 'Is_Makineleri', 'Saat_Sorulari']);
  // elle duzenleme de ayni: devre acilmaz, kirli bildirilir
  o.cagrilar.length = 0;
  o.g.aynaDuzenlendi({ range: { getSheet: () => ({ getName: () => 'Girdiler' }) } });
  assert.strictEqual(o.ozellik.ayna_ag_hatasi_ms, undefined);
  assert.deepStrictEqual(yazilar(o, 'ayna_kirli')[0].govde.p_kirli, ['Girdiler']);
});

test('sekme okunamazsa (istisna) devre acilmaz, kirli bildirilir', () => {
  const o = kur();
  o.g.aynaOkuSekme_ = () => { throw new Error('kilit_alinamadi'); };
  const r = o.g.aynaIt_(['Soforler']);
  assert.strictEqual(r.ok, false);
  assert.strictEqual(o.ozellik.ayna_ag_hatasi_ms, undefined);
  assert.strictEqual(o.ozellik.ayna_kirli_Soforler, '1');
  assert.deepStrictEqual(yazilar(o, 'ayna_kirli')[0].govde.p_kirli, ['Soforler']);
});

test('gece karsilastirmasi: yeniden itme basarisizsa e-posta onarilamadi der, Senkron_Durumu hata yazar', () => {
  const o = kur();
  o.g.kopyayiBastanKur();
  ['Tarlalar', 'Is_Emirleri', 'Is_Turleri', 'Girdiler', 'Konumlar', 'Makineler', 'Is_Makineleri', 'Ayarlar', 'Saat_Sorulari'].forEach((s) => {
    o.sunucu.oku[s] = JSON.parse(JSON.stringify(o.g.aynaSatirlari_(s)));
  });
  o.sunucu.oku.Is_Emirleri[0].veri.durum = 'GIZLI-DEGER-XYZ';
  o.sunucu.yazCevap = { ok: false, hata: 'tekrar_anahtar' };
  o.g.aynaGeceKarsilastir();
  const d = o.sayfalar.Senkron_Durumu.d.filter((x) => x[1] === 'Is_Emirleri');
  assert.deepStrictEqual(d.map((x) => x[2]), ['fark', 'hata']);
  assert.strictEqual(o.postalar.length, 1);
  assert.strictEqual(o.postalar[0][1], 'Kopya farkı bulundu, onarılamadı');
  assert.ok(/Yeniden gönderilemeyen sekmeler: Is_Emirleri/.test(o.postalar[0][2]));
  assert.ok(!/GIZLI-DEGER|Dere|IE-0001/.test(o.postalar[0][2]));
});
