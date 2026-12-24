const test = require('node:test');
const assert = require('node:assert');
const { yukle } = require('./yukle.js');

const g = yukle(['finans/YedekFinans.gs']);

test('yedekGizliAlanlariAt_: TC yedege yazilmaz, diger alanlar kalir', () => {
  const sonuc = g.yedekGizliAlanlariAt_([{ id: 1, ad: 'A', tc_no: '12345678901', telefon: '0' }, { id: 2, ad: 'B', tc_no: null }]);
  assert.strictEqual(JSON.stringify(sonuc), JSON.stringify([{ id: 1, ad: 'A', telefon: '0' }, { id: 2, ad: 'B' }]));
});

test('yedek listesinde yeni tarla tablolari var', () => {
  const liste = JSON.parse(JSON.stringify(g.YEDEK_TABLOLARI_));
  ['tarla_mahsul_gecmisi', 'tarla_kadastro', 'tarla_hissedarlari'].forEach((t) => assert.ok(liste.includes(t), t));
});

test('yedek listesinde defter tablolari var', () => {
  const liste = JSON.parse(JSON.stringify(g.YEDEK_TABLOLARI_));
  ['kredi_odemeleri', 'satis_tahsilatlari', 'gelirler', 'tarla_kira_alicilari'].forEach((t) => assert.ok(liste.includes(t), t));
});

test('yedekSilinecekler_: son 14 gun ve son 12 ayin ilk dosyasi kalir', () => {
  const ad = (g2) => 'Tarım Yedek ' + g2 + '.json';
  const gunler = [];
  for (let t = Date.UTC(2025, 9, 1); t <= Date.UTC(2026, 11, 24); t += 86400000) gunler.push(new Date(t).toISOString().slice(0, 10));
  const sil = JSON.parse(JSON.stringify(g.yedekSilinecekler_(gunler.map(ad).concat(['Tarım Yedek', 'Tarım Yedek kopya 2026-12-20', 'baska.json']))));
  const kalan = gunler.map(ad).filter((a) => !sil.includes(a));
  const son14 = gunler.slice(-14).map(ad);
  const ayBaslari = ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11', '12'].map((a) => ad('2026-' + a + '-01'));
  assert.deepStrictEqual(kalan.sort(), son14.concat(ayBaslari).sort());
  assert.ok(sil.every((a) => /^Tarım Yedek \d{4}-\d\d-\d\d\.json$/.test(a)), 'baska dosyaya dokunulmaz');
});

test('yedekBosalanlar_: doluyken bosalan tablo bildirilir', () => {
  const f = (metin, sayilar) => JSON.parse(JSON.stringify(g.yedekBosalanlar_(metin, sayilar)));
  assert.deepStrictEqual(f('girdiler: 28 | gelirler: 0 | krediler: 2', { girdiler: 0, gelirler: 0, krediler: 0 }), ['girdiler']);
  assert.deepStrictEqual(f('girdiler: 28', { girdiler: 27, 'isletme.kisiler': 0 }), []);
  assert.deepStrictEqual(f('', { girdiler: 0 }), []);
});

// Uctan uca: sahte Drive, Sheet ve ag. `olaylar` yazma sirasini tutar.
function yedekOrtami(satirlar = {}, { durum = [], dosyalar = [], isletmeHata = false } = {}) {
  const { ortamKur, sahteSayfa } = require('./sahte-sheet');
  const o = ortamKur();
  const olaylar = [], tetik = [];
  const sayfalar = { Durum: sahteSayfa('Durum', durum) };
  const temizlenebilir = (s) => Object.assign(s, { clear() { olaylar.push('sheet:' + s.getName()); s.d.length = 0; } });
  const ss = { getId: () => 'YEDEK', getSheetByName: (ad) => sayfalar[ad], insertSheet: (ad) => (sayfalar[ad] = temizlenebilir(sahteSayfa(ad, []))) };
  o.g.SpreadsheetApp.openById = () => ss;
  const liste = dosyalar.map((ad) => ({ ad, icerik: 'eski', cop: false }));
  const it = (l) => { let i = 0; return { hasNext: () => i < l.length, next: () => l[i++] }; };
  const dosya = (f) => ({ getName: () => f.ad, setTrashed: () => { f.cop = true; olaylar.push('cop:' + f.ad); } });
  const klasor = {
    getFiles: () => it(liste.filter((f) => !f.cop).map(dosya)),
    createFile: (ad, icerik) => { const f = { ad, icerik, cop: false }; liste.push(f); olaylar.push('json'); return dosya(f); }
  };
  o.g.DriveApp = { getFileById: () => ({ getParents: () => it([klasor]) }), getRootFolder: () => klasor };
  const ozellik = { SUPABASE_URL: 'https://x.supabase.test', SUPABASE_SERVICE_KEY: 'sb_secret_SAHTE', YEDEK_SHEET_ID: 'YEDEK' };
  o.g.PropertiesService = { getScriptProperties: () => ({ getProperty: (k) => ozellik[k] || null }) };
  o.g.UrlFetchApp = { fetch(url, sec) {
    const cevap = (kod, govde) => ({ getResponseCode: () => kod, getContentText: () => JSON.stringify(govde) });
    if (url.includes('/rpc/yedek_oku')) {
      if (isletmeHata) return cevap(500, {});
      const t = JSON.parse(sec.payload).p_tablo;
      return cevap(200, { ok: true, satirlar: satirlar['isletme.' + t] || [] });
    }
    if (sec.method === 'post') { olaylar.push('son_yedek'); return cevap(201, {}); }
    return cevap(200, satirlar[url.split('/rest/v1/')[1].split('?')[0]] || []);
  } };
  o.g.ScriptApp = {
    getProjectTriggers: () => tetik.map((t) => ({ getHandlerFunction: () => t.ad, t })),
    deleteTrigger: (x) => tetik.splice(tetik.indexOf(x.t), 1),
    newTrigger: (ad) => { const t = { ad, tur: [] }; const z = new Proxy({}, { get: (_, k) => (...a) => { if (k === 'create') { tetik.push(t); return t; } t.tur.push(k + '(' + a.join() + ')'); return z; } }); return z; }
  };
  return { g: o.g, olaylar, liste, sayfalar, tetik };
}
const DOLU = {
  girdiler: [{ id: 1, ad: 'Üre', birim: 'kg' }],
  muhataplar: [{ id: 7, ad: 'Kişi', tc_no: '12345678901', notlar: null }],
  'isletme.kisiler': [{ kisi_id: 'K-1', ad: 'Deneme' }]
};

test('finansYedegiAl_: once JSON, sonra Sheet; JSON tam ve TC numarasiz', () => {
  const o = yedekOrtami(DOLU);
  o.g.finansYedegiAl_();
  assert.ok(o.olaylar.indexOf('json') > -1);
  assert.ok(o.olaylar.indexOf('json') < o.olaylar.findIndex((x) => x.startsWith('sheet:') || x === 'son_yedek'));
  const f = o.liste[0];
  assert.match(f.ad, /^Tarım Yedek \d{4}-\d\d-\d\d\.json$/);
  assert.ok(!f.icerik.includes('tc_no') && !f.icerik.includes('12345678901'));
  const y = JSON.parse(f.icerik);
  assert.strictEqual(y.surum, 1);
  assert.ok(!isNaN(Date.parse(y.zaman)));
  assert.deepStrictEqual(y.tablolar['public.girdiler'], DOLU.girdiler);
  assert.deepStrictEqual(y.tablolar['public.muhataplar'], [{ id: 7, ad: 'Kişi', notlar: null }]);
  assert.deepStrictEqual(y.tablolar['isletme.kisiler'], DOLU['isletme.kisiler']);
  assert.deepStrictEqual(y.tablolar['public.krediler'], []);
  assert.strictEqual(Object.keys(y.tablolar).length, o.g.YEDEK_TABLOLARI_.length + o.g.YEDEK_ISLETME_TABLOLARI_.length);
  assert.ok(!o.sayfalar['isletme.kisiler'] && !o.sayfalar.kisiler, 'isletme yalniz JSON dosyasinda');
});

test('finansYedegiAl_: bosalan tabloda hicbir sey yazmadan durur', () => {
  const o = yedekOrtami(DOLU, { durum: [['z', 'girdiler: 1 | alimlar: 22', 3]] });
  assert.throws(() => o.g.finansYedegiAl_(), /Yedek DURDURULDU.*alimlar/);
  assert.deepStrictEqual(o.olaylar, []);
});

test('finansYedegiAl_: isletme okunamazsa hicbir sey yazmadan durur', () => {
  const o = yedekOrtami(DOLU, { isletmeHata: true });
  assert.throws(() => o.g.finansYedegiAl_(), /isletme\.ciftlikler okunamadi/);
  assert.deepStrictEqual(o.olaylar, []);
});

test('finansYedegiAl_: ayni gunun eski dosyasi, yenisi yazildiktan sonra cope gider', () => {
  const bugun = 'Tarım Yedek ' + new Date().toISOString().slice(0, 10) + '.json';
  const o = yedekOrtami(DOLU, { dosyalar: [bugun] });
  o.g.finansYedegiAl_();
  assert.deepStrictEqual(o.liste.map((f) => [f.icerik === 'eski', f.cop]), [[true, true], [false, false]]);
  assert.ok(o.olaylar.indexOf('json') < o.olaylar.indexOf('cop:' + bugun));
});

test('gunlukYedekKur_: eski haftalik tetikleyicinin yerine tek gunluk tetikleyici', () => {
  const o = yedekOrtami();
  o.tetik.push({ ad: 'finansYedegiAl_', tur: ['onWeekDay(SUNDAY)'] }, { ad: 'baska', tur: [] });
  o.g.gunlukYedekKur_();
  assert.deepStrictEqual(o.tetik.map((t) => t.ad), ['baska', 'finansYedegiAl_']);
  assert.deepStrictEqual(o.tetik[1].tur, ['timeBased()', 'inTimezone(Europe/Istanbul)', 'everyDays(1)', 'atHour(2)']);
});

test('gunYedegiVarMi_: yalniz bugunun dosyasi sayilir', () => {
  const ad = (t) => 'Tarım Yedek ' + new Date(t).toISOString().slice(0, 10) + '.json';
  assert.strictEqual(yedekOrtami({}, { dosyalar: [ad(Date.now() - 86400000)] }).g.gunYedegiVarMi_(), false);
  assert.strictEqual(yedekOrtami({}, { dosyalar: [ad(Date.now())] }).g.gunYedegiVarMi_(), true);
});
