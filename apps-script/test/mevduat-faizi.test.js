const test = require('node:test');
const assert = require('node:assert');
const { yukle } = require('./yukle.js');

const duz = (x) => JSON.parse(JSON.stringify(x));

function ortam({ evdsKod = 200, evds, yazKod = 201, ozellikler = {} } = {}) {
  const g = yukle(['finans/YedekFinans.gs', 'finans/MevduatFaizi.gs']);
  const istekler = [];
  const oz = { EVDS_API_KEY: 'gizli-evds', SUPABASE_URL: 'https://ornek.test', SUPABASE_SERVICE_KEY: 'gizli-servis', ...ozellikler };
  const cevap = (kod, metin) => ({ getResponseCode: () => kod, getContentText: () => metin });
  g.PropertiesService = { getScriptProperties: () => ({ getProperty: (a) => oz[a] || null }) };
  g.Utilities = { formatDate: () => '2026-12-23' };
  g.console = { warn: (m) => istekler.push({ uyari: m }) };
  g.UrlFetchApp = { fetch: (url, sec) => {
    istekler.push({ url, sec });
    return url.includes('tcmb') ? cevap(evdsKod, typeof evds === 'string' ? evds : JSON.stringify(evds)) : cevap(yazKod, '');
  } };
  return { g, istekler };
}
const ORNEK = { items: [{ Tarih: '30-10-2026', TP_TRY_MT02: '43.10' }, { Tarih: '06-11-2026', TP_TRY_MT02: '42.47' }, { Tarih: '13-11-2026', TP_TRY_MT02: null }] };

test('mevduatBaslangici_: sezon 1 Eylul', () => {
  const { g } = ortam();
  assert.strictEqual(g.mevduatBaslangici_('2026-12-23'), '2026-09-01');
  assert.strictEqual(g.mevduatBaslangici_('2027-03-01'), '2026-09-01');
  assert.strictEqual(g.mevduatBaslangici_('2027-09-01'), '2027-09-01');
});

test('evdsMevduatSatirlari_: tarih cevrilir, bos ve bozuk satirlar atlanir', () => {
  const { g } = ortam();
  assert.deepStrictEqual(duz(g.evdsMevduatSatirlari_(ORNEK)), [{ hafta: '2026-10-30', brut_yuzde: 43.1 }, { hafta: '2026-11-06', brut_yuzde: 42.47 }]);
  assert.deepStrictEqual(duz(g.evdsMevduatSatirlari_({ items: [{ Tarih: '2026-11', TP_TRY_MT02: '5' }, { Tarih: '06-11-2026', TP_TRY_MT02: 'ND' }] })), []);
  assert.deepStrictEqual(duz(g.evdsMevduatSatirlari_(null)), []);
});

test('mevduatFaiziniAl_: sezon basindan ister, stopaj gondermeden yazar; anahtar yalniz baslikta', () => {
  const { g, istekler } = ortam({ evds: ORNEK });
  assert.strictEqual(g.mevduatFaiziniAl_(), 2);
  assert.match(istekler[0].url, /series=TP\.TRY\.MT02&startDate=01-09-2026&endDate=23-12-2026&type=json$/);
  assert.strictEqual(istekler[0].sec.headers.key, 'gizli-evds');
  assert.ok(!istekler[0].url.includes('gizli'));
  assert.match(istekler[1].url, /mevduat_faizleri\?on_conflict=ciftlik_id,hafta$/);
  assert.deepStrictEqual(Object.keys(JSON.parse(istekler[1].sec.payload)[0]), ['hafta', 'brut_yuzde']);
});

test('TCMB hatasi ya da bos cevap: hicbir sey yazilmaz, hata anahtar icermez', () => {
  for (const s of [{ evdsKod: 403, evds: '{}' }, { evds: { items: [] } }, { evds: '<html>' }]) {
    const { g, istekler } = ortam(s);
    assert.throws(() => g.mevduatFaiziniAl_(), (e) => /TCMB/.test(e.message) && !/gizli/.test(e.message));
    assert.strictEqual(istekler.length, 1);
  }
});

test('mevduatFaiziniDene_: anahtar yoksa ya da yazilamazsa yedegi durdurmaz', () => {
  const a = ortam({ ozellikler: { EVDS_API_KEY: '' } });
  assert.strictEqual(a.g.mevduatFaiziniDene_(), 0);
  assert.match(a.istekler[0].uyari, /EVDS_API_KEY/);
  assert.strictEqual(ortam({ evds: ORNEK, yazKod: 500 }).g.mevduatFaiziniDene_(), 0);
});

test('yedek listesinde mevduat_faizleri var ve haftaya gore siralanir', () => {
  const { g } = ortam();
  assert.ok(duz(g.YEDEK_TABLOLARI_).includes('mevduat_faizleri'));
  assert.strictEqual(g.YEDEK_SIRA_.mevduat_faizleri, 'hafta');
});
