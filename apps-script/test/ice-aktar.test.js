const test = require('node:test');
const assert = require('node:assert');
const { yukle } = require('./yukle.js');

const g = yukle(['Sabitler.gs', 'TarlaKaynak.gs']);
const baslik = g.BASLIKLAR.Tarlalar;
const K = baslik.indexOf('kaynak');

function satir(id, kaynak) {
  const s = new Array(baslik.length).fill('');
  s[0] = id;
  s[K] = kaynak;
  return s;
}

test('kaynak ve kaynak_ad kolonlari Tarlalar basliginin sonunda', () => {
  assert.strictEqual(baslik.slice(-2).join(), 'kaynak,kaynak_ad');
});

test('icAktarKorunacakSatirlar_: yalniz kaynak=uygulama satirlari doner', () => {
  const veri = [satir('T001', ''), satir('T002', 'uygulama'), satir('T003', 'xfarm'), satir('T109', ' uygulama ')];
  const korunan = g.icAktarKorunacakSatirlar_(veri, baslik);
  assert.strictEqual(JSON.stringify(korunan.map((r) => r[0])), JSON.stringify(['T002', 'T109']));
});

test('icAktarKorunacakSatirlar_: kaynak kolonu yoksa bos doner', () => {
  assert.strictEqual(g.icAktarKorunacakSatirlar_([['T001']], ['tarla_id']).length, 0);
});

test('tarlaAdiAnahtari_: bosluk ve buyuk/kucuk harf farki yok sayilir (Turkce)', () => {
  assert.strictEqual(g.tarlaAdiAnahtari_('  Alasdere '), 'alasdere');
  assert.strictEqual(g.tarlaAdiAnahtari_('ISPARTA'), 'ısparta');
  assert.strictEqual(g.tarlaAdiAnahtari_('İzmir'), 'izmir');
  assert.strictEqual(g.tarlaAdiAnahtari_(null), '');
});
