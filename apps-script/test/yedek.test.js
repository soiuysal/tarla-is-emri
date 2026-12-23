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
