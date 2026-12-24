// Prova, gecis ve geri donus (ayna/Gecis.gs). Kural: hangi adim bozulursa bozulsun kayit tek yerde kalir.
const test = require('node:test');
const assert = require('node:assert');
const { createHash } = require('node:crypto');
const { ortamKur } = require('./sahte-sheet');

const sha = (s) => createHash('sha256').update(s, 'utf8').digest('hex');
const json = (x) => JSON.parse(JSON.stringify(x));
const BUGUN = new Date().toISOString().slice(0, 10);
const HAKKI = 'aaaaaaaa-0000-0000-0000-00000000000a', YENI = 'aaaaaaaa-0000-0000-0000-00000000000f';

function kur({ yedek = true, prova = true, yer, vt = 'sheet', ek = {} } = {}) {
  const o = ortamKur();
  const { g, sekme } = o;
  const oz = { SUPABASE_URL: 'u', SUPABASE_SERVICE_KEY: 'k', ...(yer ? { KAYIT_YERI: yer } : {}), ...(prova ? { GECIS_PROVA: BUGUN } : {}), ...ek };
  const izler = [];
  g.PropertiesService = { getScriptProperties: () => ({ getProperty: (k) => oz[k] ?? null, getProperties: () => ({ ...oz }),
    setProperty: (k, v) => { oz[k] = String(v); if (k === 'KAYIT_YERI') izler.push('yer:' + v); }, deleteProperty: (k) => { delete oz[k]; } }) };
  g.Utilities.DigestAlgorithm = { MD5: 'md5', SHA_256: 'sha256' };
  g.Utilities.Charset = { UTF_8: 'utf8' };
  g.Utilities.computeDigest = (alg, s) => [...createHash(alg).update(s, 'utf8').digest()].map((b) => (b > 127 ? b - 256 : b));
  g.Utilities.getUuid = () => require('node:crypto').randomUUID();
  g.CacheService = { getScriptCache: () => ({ get: () => null, put() {}, remove() {} }) };
  g.ContentService = { MimeType: {}, createTextOutput: (s) => ({ setMimeType: () => s }) };
  const tetik = [];
  g.ScriptApp = { getProjectTriggers: () => tetik.map((ad) => ({ getHandlerFunction: () => ad })), deleteTrigger: (t) => { tetik.splice(tetik.indexOf(t.getHandlerFunction()), 1); },
    newTrigger: (ad) => ({ timeBased: () => ({ everyMinutes: (n) => ({ create() { tetik.push(ad); izler.push('tetik:' + ad + n); } }) }) }) };
  g.gunYedegiVarMi_ = () => yedek;
  g.isEmirleriAcilirListeler_ = () => izler.push('acilir_liste');
  g.girdiKilitliYenile_ = () => { izler.push('urunler'); return { ok: true }; };
  // Telefonlarin kullandigi adres: uygulamanin config.js'i ve orada yazan yayin.
  const yayin = { cevap: { ok: false, hata: 'yetkisiz' }, istek: [] };
  g.UrlFetchApp = { fetch: (url) => { yayin.istek.push(url); if (yayin.kopuk) throw new Error('ag');
    return { getResponseCode: () => 200, getContentText: () => (/config\.js/.test(url) ? "var AYARLAR_CONFIG = {\n  API_URL: 'https://yayin.test/exec'\n};" : JSON.stringify(yayin.cevap)) }; } };
  const kopya = [];
  g.aynaTumunuIt_ = () => { kopya.push(oz.KAYIT_YERI || 'sheet'); return sunucu.kopyaHata ? { ok: false, basarisiz: ['Tarlalar'] } : { ok: true }; };
  // Sahte veritabani: kayit yeri ve sekmeler. bozuk[ad] = n: n'inci cagridan itibaren ulasilamaz; islenir: yaniti kaybolur ama is yapilir.
  const sunucu = { yer: vt, ham: {}, arsiv: {}, bozuk: {}, sorunlar: null, farklar: [], kopyaHata: false, islenir: false };
  const sayac = {};
  g.supabaseServisRpc_ = (ad, p) => {
    izler.push(ad + (p.p_yer ? ':' + p.p_yer : p.p_sekme && ad !== 'tasima_yaz' ? ':' + p.p_sekme : ''));
    sayac[ad] = (sayac[ad] || 0) + 1;
    const bozuk = sunucu.bozuk[ad] && sayac[ad] >= sunucu.bozuk[ad];
    if (bozuk && !sunucu.islenir) return { ok: false, hata: 'ag_hatasi' };
    let y = { ok: true };
    if (ad === 'tasima_yaz') { if (sunucu.yer !== 'sheet') y = { ok: false, hata: 'kayit_yeri' }; else sunucu.ham[p.p_sekme] = json(p.p_satirlar); }
    else if (ad === 'tasima_uygula') y = sunucu.sorunlar ? { ok: false, hata: 'sorun_var', sorunlar: sunucu.sorunlar } : { ok: true, sayilar: { tarlalar: 2, is_emirleri: 1 } };
    else if (ad === 'tasima_karsilastir') y = { ok: true, farklar: sunucu.farklar };
    else if (ad === 'kayit_yeri') y = { ok: true, kayit_yeri: sunucu.yer };
    else if (ad === 'kayit_yeri_degistir') { sunucu.yer = p.p_yer; y = { ok: true, kayit_yeri: p.p_yer }; }
    else if (ad === 'arsiv_oku') y = { ok: true, satirlar: json(sunucu.arsiv[p.p_sekme] || []) };
    else throw new Error('beklenmeyen ' + ad);
    return bozuk ? { ok: false, hata: 'ag_hatasi' } : y;
  };
  sekme('Tarlalar', [{ tarla_id: 'T001', ad: 'Dere', ada: '12', parsel: '3', alan_da: 10, aktif: 'Evet' }, { tarla_id: 'T002', ad: 'Tepe', ada: '44', parsel: '5', alan_da: 20, aktif: 'Evet' }]);
  sekme('Soforler', [{ ad: 'Hakkı', telefon: "'0500", token: 'gizli-token-h', kod: 427, aktif: 'Evet', kisi_id: HAKKI, link: 'L' }]);
  sekme('Is_Emirleri', [{ is_id: 'IE-1', tarla: 'Dere', tarla_id: 'T001', is_turu: 'Ekim', durum: 'Yapılacak', girdi_2: 'Eski', doz_2: 9, planlanan_tarih: new Date('2026-12-20T09:00:00Z') }]);
  sekme('Kayitlar', []);
  sekme('Girdiler', [{ girdi_adi: 'Üre', birim: 'kg' }]);
  Object.keys(o.B).filter((s) => !o.sayfalar[s]).forEach((s) => sekme(s, []));
  return Object.assign(o, { oz, izler, sunucu, tetik, kopya, yayin, yerler: () => [oz.KAYIT_YERI || 'sheet', sunucu.yer], sheet: () => JSON.stringify(Object.fromEntries(Object.entries(o.sayfalar).map(([k, v]) => [k, v.d]))) });
}
// Kayit yalniz bir yerde yazilabilir: ikisi de 'sheet' ya da ikisi de 'vt'; degilse Apps Script 'gecis'te (kimse yazamaz).
const tekYer = (o) => { const [a, v] = o.yerler(); assert.ok(a === v || a === 'gecis', `${a} / ${v}`); };

test('prova: sekmeler ozetlenmis girisle gider, sayilar yazilir, kayit yeri ve satirlar degismez', () => {
  const o = kur({ prova: false }), once = o.sheet();
  const y = o.g.gecisProvasi_();
  assert.ok(y.ok && /tarlalar: 2/.test(y.mesaj), y.mesaj);
  assert.strictEqual(o.oz.GECIS_PROVA, BUGUN);
  assert.deepStrictEqual(Object.keys(o.sunucu.ham).length, 16);
  const s = o.sunucu.ham.Soforler[0].veri;
  assert.deepStrictEqual([s.token, s.kod, s.token_ozet, s.kod_ozet], [undefined, undefined, sha('gizli-token-h'), sha(s.kod_tuz + '0427')]);
  assert.strictEqual(o.sunucu.ham.Is_Emirleri[0].satir, 2);
  assert.strictEqual(o.sunucu.ham.Is_Emirleri[0].veri.planlanan_tarih, '2026-12-20T09:00:00.000Z');
  assert.ok(!JSON.stringify(o.sunucu.ham).includes('gizli-token-h'));
  assert.deepStrictEqual(o.yerler(), ['sheet', 'sheet']);
  assert.strictEqual(o.sheet(), once);
});

test('prova: sorun ve fark yerini yazar, onceki temiz prova gecersiz olur', () => {
  const o = kur();
  o.sunucu.sorunlar = [{ sekme: 'Is_Emirleri', satir: 7, sutun: 'doz_1', kod: 'sayi_degil' }];
  let y = o.g.gecisProvasi_();
  assert.ok(!y.ok && /Is_Emirleri.*7.*doz_1/.test(y.mesaj), y.mesaj);
  assert.strictEqual(o.oz.GECIS_PROVA, undefined);
  o.sunucu.sorunlar = null; o.sunucu.farklar = [{ sekme: 'Tarlalar', anahtar: 'T001', alan: 'ad' }];
  y = o.g.gecisProvasi_();
  assert.ok(!y.ok && /Tarlalar.*T001.*ad/.test(y.mesaj), y.mesaj);
  assert.strictEqual(o.oz.GECIS_PROVA, undefined);
  o.sunucu.farklar = []; o.sunucu.kopyaHata = true;
  assert.strictEqual(o.g.gecisProvasi_().ok, false);
  assert.strictEqual(kur({ yer: 'vt', vt: 'vt' }).g.gecisProvasi_().ok, false);
});

test('gecis: temiz prova ve bugunun yedegi olmadan baslamaz', () => {
  for (const s of [{ prova: false }, { yedek: false }, { ek: { GECIS_PROVA: '2026-01-01' } }]) {
    const o = kur(s), y = o.g.gecisYap_();
    assert.strictEqual(y.ok, false);
    assert.deepStrictEqual(o.izler, []);
    assert.deepStrictEqual(o.yerler(), ['sheet', 'sheet']);
  }
});

test('gecis: sira; yazma once durur, veritabani sonra acilir, en son Apps Script', () => {
  const o = kur(), y = o.g.gecisYap_();
  assert.ok(y.ok, y.mesaj);
  const once = o.izler.filter((x) => x !== 'tasima_yaz');
  assert.deepStrictEqual(once, ['yer:gecis', 'tasima_uygula', 'tasima_karsilastir', 'kayit_yeri_degistir:vt', 'yer:vt', 'tetik:havaDoldur15']);
  assert.deepStrictEqual(o.kopya, ['gecis'], 'karsilastirilan kopya yazmalar durduktan sonra itilir');
  assert.ok(o.olaylar.indexOf('kilit') > -1, 'suren yazmalar beklenir');
  assert.deepStrictEqual(o.yerler(), ['vt', 'vt']);
  assert.strictEqual(o.g.gecisYap_().ok, false, 'ikinci kez: zaten gecilmis');
  assert.deepStrictEqual(o.yerler(), ['vt', 'vt']);
});

test('gecis: veritabani acilmadan once bozulan her adim Sheet e geri alir', () => {
  const senaryolar = [(o) => { o.sunucu.kopyaHata = true; }, ...[1, 9, 16].map((n) => (o) => { o.sunucu.bozuk.tasima_yaz = n; }), (o) => { o.sunucu.bozuk.tasima_uygula = 1; }, (o) => { o.sunucu.bozuk.tasima_karsilastir = 1; },
    (o) => { o.sunucu.sorunlar = [{ sekme: 'Tarlalar', satir: 2, sutun: 'ad', kod: 'bos' }]; }, (o) => { o.sunucu.farklar = [{ sekme: 'Tarlalar', anahtar: 'T001', alan: 'ad' }]; },
    (o) => { o.kilit.musait = false; }, (o) => { o.g.sayfaSatirlari_ = () => { throw new Error('okunamadi'); }; }];
  for (const boz of senaryolar) {
    const o = kur(), once = o.sheet();
    boz(o);
    const y = o.g.gecisYap_();
    assert.strictEqual(y.ok, false, String(boz));
    assert.deepStrictEqual(o.yerler(), ['sheet', 'sheet'], String(boz));
    assert.strictEqual(o.sheet(), once);
    assert.deepStrictEqual(o.tetik, []);
  }
});

test('gecis: acma adiminin yaniti kaybolursa gercek deger okunur', () => {
  const islendi = kur();
  Object.assign(islendi.sunucu, { bozuk: { kayit_yeri_degistir: 1 }, islenir: true });
  assert.ok(islendi.g.gecisYap_().ok);
  assert.deepStrictEqual(islendi.yerler(), ['vt', 'vt']);
  // Hic ulasilamiyorsa kimse yazamaz; yeniden calistirinca tamamlanir ya da geri alinir.
  const kopuk = kur();
  kopuk.sunucu.bozuk = { kayit_yeri_degistir: 1, kayit_yeri: 1 };
  assert.strictEqual(kopuk.g.gecisYap_().ok, false);
  tekYer(kopuk);
  assert.strictEqual(kopuk.oz.KAYIT_YERI, 'gecis');
  kopuk.sunucu.bozuk = {};
  assert.match(kopuk.g.gecisYap_().mesaj, /sürüyor/, 'yeni baslamis gecise ikinci calisma karismaz');
  kopuk.oz.GECIS_BASLADI = String(Date.now() - 3600000);
  assert.strictEqual(kopuk.g.gecisYap_().ok, false);
  assert.deepStrictEqual(kopuk.yerler(), ['sheet', 'sheet']);
});

test('yarida kesilen gecis: veritabani acilmissa tamamlanir', () => {
  const o = kur({ yer: 'gecis', vt: 'vt', ek: { GECIS_BASLADI: '1' } });
  assert.ok(o.g.gecisYap_().ok);
  assert.deepStrictEqual([o.yerler(), o.tetik], [['vt', 'vt'], ['havaDoldur']]);
});

const ARSIV = {
  Tarlalar: [{ tarla_id: 'T002', ad: 'Tepe yeni', alan_da: 21, aktif: 'Hayır', geometri: { type: 'Polygon' }, ic_not: '=1+1' }, { tarla_id: 'T003', ad: 'Yeni tarla', alan_da: 5, aktif: 'Evet', geometri: null }, { tarla_id: 'T001', ad: 'Dere', alan_da: 10, aktif: 'Evet' }],
  Soforler: [{ kisi_id: HAKKI, ad: 'Hakkı', aktif: 'Evet', telefon: '0500 1', foto: '', not: '' }, { kisi_id: YENI, ad: 'Yeni', aktif: 'Evet', telefon: '', foto: '', not: '' }],
  Is_Emirleri: [{ is_id: 'IE-1', tarla: 'Dere', tarla_id: 'T001', is_turu: 'Ekim', durum: 'Tamamlandı', alan_da: 10, girdi_1: 'Üre', doz_1: 2, planlanan_tarih: '2026-12-20', tamamlanma_zamani: '2026-12-21T10:11:12', ilerleme_yuzde: null }, { is_id: 'IE-2', tarla: 'Tepe yeni', tarla_id: 'T002', is_turu: 'Ekim', durum: 'Yapılacak' }],
  Kayitlar: [{ zaman: '2026-12-21T10:11:12', is_id: 'IE-1', sofor: 'Hakkı', eylem: 'tamamla', deger: '' }]
};
const geriKur = (ek) => { const o = kur({ yer: 'vt', vt: 'vt', ek: { GECIS_ZAMANI: '2026-12-20T00:00:00' } }); o.tetik.push('havaDoldur', 'baska'); o.sunucu.arsiv = json({ ...ARSIV, ...ek }); return o; };

test('geri donus: once iki taraf da yazmayi durdurur; satirlar dolar, Sheet te kalan hucreler korunur', () => {
  const o = geriKur(), y = o.g.gecisGeriDon_();
  assert.ok(y.ok, y.mesaj);
  assert.deepStrictEqual(o.izler.slice(0, 2), ['yer:gecis', 'kayit_yeri_degistir:sheet']);
  assert.ok(o.izler.indexOf('yer:sheet') > o.izler.lastIndexOf('arsiv_oku:Is_Makineleri'));
  assert.deepStrictEqual([o.yerler(), o.tetik, o.kopya], [['sheet', 'sheet'], ['baska'], ['sheet']]);
  const t = [1, 2, 3].map((i) => ['tarla_id', 'ad', 'ada', 'parsel', 'aktif'].map((k) => o.oku('Tarlalar', i, k)));
  assert.deepStrictEqual(t, [['T002', 'Tepe yeni', "'44", "'5", 'Hayır'], ['T003', 'Yeni tarla', '', '', 'Evet'], ['T001', 'Dere', "'12", "'3", 'Evet']], 'ada/parsel metin kalir: 12/3 tarihe donmez');
  assert.strictEqual(o.oku('Tarlalar', 1, 'geometri'), '{"type":"Polygon"}');
  assert.strictEqual(o.oku('Tarlalar', 1, 'ic_not'), "'=1+1", 'formul calismaz');
  assert.strictEqual(o.oku('Is_Emirleri', 1, 'planlanan_tarih').toISOString(), '2026-12-20T09:00:00.000Z');
  assert.strictEqual(o.oku('Is_Emirleri', 1, 'tamamlanma_zamani').toISOString(), '2026-12-21T07:11:12.000Z');
  assert.deepStrictEqual([o.oku('Is_Emirleri', 1, 'girdi_2'), o.oku('Is_Emirleri', 1, 'doz_2'), o.oku('Is_Emirleri', 1, 'ilerleme_yuzde')], ['', '', '']);
  assert.strictEqual(o.oku('Is_Emirleri', 1, 'toplam_ozet'), 'Üre 2 kg/da x 10 da = 20 kg');
  // Kodu degismeyen sofor ayni kod ve anahtarla surer; yeni sofore kod verilir.
  assert.deepStrictEqual([o.oku('Soforler', 1, 'token'), o.oku('Soforler', 1, 'kod'), o.oku('Soforler', 1, 'telefon')], ['gizli-token-h', 427, "'0500 1"]);
  assert.match(o.oku('Soforler', 2, 'kod'), /^\d{4}$/);
  assert.ok(o.oku('Soforler', 2, 'token').length >= 24);
  assert.ok(y.mesaj.includes('Yeni: ' + o.oku('Soforler', 2, 'kod')) && !y.mesaj.includes('Hakkı'));
  assert.ok(!o.izler.includes('tasima_yaz'));
});

test('geri donus: gecisten sonra kodu degisen sofore yeni kod verilir; satir azalirsa artik satir kalmaz', () => {
  const z = '2026-12-22T08:00:00';
  for (const kayit of [{ zaman: z, sofor: 'Yonetici', eylem: 'sofor_kod_yenile', deger: 'Hakkı' }, { zaman: z, sofor: 'Hakkı', eylem: 'ayar_kod', deger: '' }]) {
    const o = geriKur({ Kayitlar: [kayit], Tarlalar: ARSIV.Tarlalar.slice(0, 1) }), y = o.g.gecisGeriDon_();
    assert.ok(y.ok && y.mesaj.includes('Hakkı: '), y.mesaj);
    assert.notStrictEqual(o.oku('Soforler', 1, 'kod'), 427);
    assert.strictEqual(o.sayfalar.Tarlalar.getLastRow(), 2);
  }
  const eski = geriKur({ Kayitlar: [{ zaman: '2026-12-01T08:00:00', sofor: 'Hakkı', eylem: 'ayar_kod', deger: '' }] });
  assert.ok(!eski.g.gecisGeriDon_().mesaj.includes('Hakkı'));
});

test('geri donus bozulursa kayit veritabaninda kalir; yarida kesilirse bastan doldurulur', () => {
  const okuma = geriKur(), once = okuma.sheet();
  okuma.sunucu.bozuk.arsiv_oku = 9;
  assert.strictEqual(okuma.g.gecisGeriDon_().ok, false);
  assert.deepStrictEqual(okuma.yerler(), ['vt', 'vt']);
  assert.strictEqual(okuma.sheet(), once, 'once hepsi okunur, sonra yazilir');
  const yazma = geriKur();
  const asil = yazma.sayfalar.Kayitlar.getRange;
  yazma.sayfalar.Kayitlar.getRange = () => { throw new Error('dogrulama'); };
  assert.strictEqual(yazma.g.gecisGeriDon_().ok, false);
  assert.deepStrictEqual(yazma.yerler(), ['vt', 'vt']);
  yazma.sayfalar.Kayitlar.getRange = asil;
  // Yarida kesildi: iki taraf da kapali kaldi. Yeniden calistirinca satirlar bastan yazilir.
  {
    const o = geriKur();
    Object.assign(o.oz, { KAYIT_YERI: 'gecis', GECIS_YON: 'geri', GECIS_BASLADI: '1' }); o.sunucu.yer = 'sheet';
    assert.ok(o.g.gecisGeriDon_().ok);
    assert.strictEqual(o.oku('Is_Emirleri', 2, 'is_id'), 'IE-2');
    assert.deepStrictEqual(o.yerler(), ['sheet', 'sheet']);
  }
  {
    // Geri donus hep yarida kaliyorsa cikis yolu: "Gecisi yap" vazgecer; veritabanindaki satirlara dokunulmamisti.
    const o = geriKur();
    Object.assign(o.oz, { KAYIT_YERI: 'gecis', GECIS_YON: 'geri', GECIS_BASLADI: '1' }); o.sunucu.yer = 'sheet';
    const y = o.g.gecisYap_();
    assert.ok(y.ok && /vazge/i.test(y.mesaj), y.mesaj);
    assert.deepStrictEqual(o.yerler(), ['vt', 'vt']);
    assert.ok(!o.izler.some((x) => /^(arsiv_oku|tasima)/.test(x)));
  }
  const kopuk = geriKur();
  kopuk.sunucu.bozuk.kayit_yeri_degistir = 1;
  assert.strictEqual(kopuk.g.gecisGeriDon_().ok, false);
  tekYer(kopuk);
  assert.strictEqual(kur().g.gecisGeriDon_().ok, false, 'zaten Sheet te');
});

test('geri donus: bos arsiv Sheet i bosaltamaz; yazarken kesilirse korunan hucreler kaybolmaz', () => {
  const bos = geriKur({ Tarlalar: [] }), once = bos.sheet();
  assert.strictEqual(bos.g.gecisGeriDon_().ok, false);
  assert.strictEqual(bos.sheet(), once);
  assert.deepStrictEqual(bos.yerler(), ['vt', 'vt']);
  // Tarlalar yazilirken calisma durduruldu: ikinci calismada ada, parsel ve giris bilgileri yerinde.
  const o = geriKur(), asil = o.sayfalar.Tarlalar.getRange;
  o.sayfalar.Tarlalar.getRange = function (...a) { const r = asil.apply(this, a); r.setValues = () => { throw new Error('sure doldu'); }; return r; };
  assert.strictEqual(o.g.gecisGeriDon_().ok, false);
  o.sayfalar.Tarlalar.getRange = asil;
  assert.ok(o.g.gecisGeriDon_().ok);
  assert.deepStrictEqual([o.oku('Tarlalar', 3, 'ada'), o.oku('Soforler', 1, 'token')], ["'12", 'gizli-token-h']);
});

test('gecis: telefonlarin kullandigi yayin yeni kodu calistirmiyorsa baslamaz', () => {
  const eski = kur();
  eski.yayin.cevap = { ok: true, profiller: [] };
  const y = eski.g.gecisYap_();
  assert.ok(!y.ok && /yayın/i.test(y.mesaj), y.mesaj);
  assert.ok(eski.yayin.istek[1].startsWith('https://yayin.test/exec?'));
  assert.deepStrictEqual([eski.izler, eski.yerler()], [[], ['sheet', 'sheet']]);
  const kopuk = kur();
  kopuk.yayin.kopuk = true;
  assert.strictEqual(kopuk.g.gecisYap_().ok, false);
  assert.deepStrictEqual(kopuk.izler, []);
});

test('hava tetikleyicisi kurulamazsa soylenir; menu yeniden calisinca tamamlanir', () => {
  const o = kur(), kurucu = o.g.ScriptApp.newTrigger;
  o.g.ScriptApp.newTrigger = () => { throw new Error('kota'); };
  assert.match(o.g.gecisYap_().mesaj, /hava/i);
  assert.deepStrictEqual([o.yerler(), o.tetik], [['vt', 'vt'], []]);
  o.g.ScriptApp.newTrigger = kurucu;
  o.g.gecisYap_();
  assert.deepStrictEqual(o.tetik, ['havaDoldur']);
});

test('geri donus: sekmenin satir sayisi yetmezse buyutulur; baslik disindaki hucre saymayi bozmaz', () => {
  const kayit = (i) => ({ zaman: '2026-12-01T08:00:00', is_id: 'IE-1', sofor: 'Hakkı', eylem: 'basla', deger: String(i) });
  const o = geriKur({ Kayitlar: Array.from({ length: 60 }, (_, i) => kayit(i)) });
  o.sayfalar.Kayitlar.satirSiniri(20);
  const not = Array(o.B.Tarlalar.length + 2).fill(''); not[o.B.Tarlalar.length + 1] = 'elle not';
  while (o.sayfalar.Tarlalar.d.length < 9) o.sayfalar.Tarlalar.d.push([]);
  o.sayfalar.Tarlalar.d.push(not);
  const y = o.g.gecisGeriDon_();
  assert.ok(y.ok, y.mesaj);
  assert.strictEqual(o.oku('Kayitlar', 60, 'sofor'), 'Hakkı');
});

test('geri donus: gecisten sonra giris yapan telefon calismaya devam eder, sakladigi is kaybolmaz', () => {
  const cihaz = 'gecisten-sonraki-cihaz-anahtari', istek = (o, token) => JSON.parse(o.g.doGet({ parameter: { action: 'durum', token } }));
  const o = geriKur({ Cihazlar: [{ kisi_id: HAKKI, token_ozet: sha('gizli-token-h') }, { kisi_id: HAKKI, token_ozet: sha(cihaz) }] });
  Object.assign(o.oz, { KAYIT_YERI: 'gecis', GECIS_YON: 'geri' });
  assert.deepStrictEqual(istek(o, cihaz), { ok: false, hata: 'sunucu_yogun' }, 'surerken: telefon istegi saklar');
  o.oz.KAYIT_YERI = 'vt';
  assert.ok(o.g.gecisGeriDon_().ok);
  assert.strictEqual(istek(o, cihaz).ok, true);
  assert.strictEqual(istek(o, 'baska-anahtar').hata, 'yetkisiz');
  assert.strictEqual(o.g.soforSatiriBul_(cihaz).satirNo, 2);
  assert.ok(!JSON.stringify(o.oz).includes(cihaz));
  // Yeniden gecilirse bu telefon da aktarilir; pasif soforun cihazi gecmez.
  assert.deepStrictEqual(json(o.g.gecisHamSatirlar_('Soforler'))[0].veri.cihaz_ozetleri, sha(cihaz));
  o.sayfalar.Soforler.d[1][o.B.Soforler.indexOf('aktif')] = 'Hayır';
  assert.strictEqual(istek(o, cihaz).hata, 'yetkisiz');
});

test('geri donus surerken yarim dolu sekmeler okunmaz', () => {
  const o = kur({ yer: 'gecis', ek: { GECIS_YON: 'geri' } });
  assert.deepStrictEqual(JSON.parse(o.g.doGet({ parameter: { action: 'durum', token: 'gizli-token-h' } })), { ok: false, hata: 'sunucu_yogun' });
});

test('menu: onaysiz gecis ve geri donus baslamaz', () => {
  const o = kur();
  let soru = 0;
  o.g.SpreadsheetApp.getUi = () => ({ ButtonSet: { YES_NO: 'yn' }, Button: { YES: 'evet' }, alert: (...a) => { soru++; return a.length > 1 ? 'hayir' : undefined; } });
  o.g.gecisYap(); o.g.gecisGeriDon();
  assert.strictEqual(soru, 2);
  assert.deepStrictEqual(o.izler, []);
});
