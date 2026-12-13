const test = require('node:test');
const assert = require('node:assert');
const { yukle } = require('./yukle.js');

const g = yukle(['veri/Sabitler.gs', 'tarlalar/TarlaKaynak.gs']);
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

function mahsulSatiri(kod, mahsul, kaynak) {
  const s = satir(kod, kaynak || '');
  s[baslik.indexOf('mahsul')] = mahsul;
  s[baslik.indexOf('ad')] = 'Tarla ' + kod;
  s[baslik.indexOf('alan_da')] = 10;
  return s;
}
const duz = (x) => JSON.parse(JSON.stringify(x));

test('mahsulDegisenler_: yalniz dosyanin urun verdigi ve farkli olan tarlalar', () => {
  const eski = [mahsulSatiri('T1', 'Arpa'), mahsulSatiri('T2', 'Buğday'), mahsulSatiri('T3', 'Kanola')];
  const yeni = [mahsulSatiri('T1', 'Kanola'), mahsulSatiri('T2', 'Buğday'), mahsulSatiri('T3', ''), mahsulSatiri('T4', 'Arpa')];
  assert.deepStrictEqual(duz(g.mahsulDegisenler_(baslik, eski, yeni)), [{ ad: 'Tarla T1', eski: 'Arpa', yeni: 'Kanola' }]);
});

test('mahsulAktarimSatirlari_: urunsuz ve uygulamada cizilen satirlar gitmez', () => {
  const satirlar = [mahsulSatiri('T1', 'Arpa'), mahsulSatiri('T2', ''), mahsulSatiri('T3', 'Kanola', 'uygulama')];
  assert.deepStrictEqual(duz(g.mahsulAktarimSatirlari_(baslik, satirlar)), [{ tarla_id: 'T1', ad: 'Tarla T1', alan_da: 10, mahsul: 'Arpa' }]);
  assert.strictEqual(g.mahsulAktarimSatirlari_(baslik, satirlar, true).length, 2);
});

test('ice aktarma veritabanina Sheet\'ten once yazar', () => {
  const kod = require('fs').readFileSync(require('path').join(__dirname, '..', 'tarlalar/IceAktarTarlalar.gs'), 'utf8');
  const db = kod.indexOf("veritabaniIstegi_('rpc/mahsul_ice_aktar'");
  assert.ok(db > 0 && db < kod.indexOf('.clearContent()'));
  assert.strictEqual(g.MAHSUL_PLANI_SEZONU, 2027);
});
