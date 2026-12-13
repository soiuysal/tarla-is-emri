const test = require('node:test');
const assert = require('node:assert');
const { yukle } = require('./yukle.js');

const g = yukle(['veri/Sabitler.gs', 'tarlalar/MahsulYenile.gs']);
const baslik = JSON.parse(JSON.stringify(g.BASLIKLAR.Tarlalar));
const satir = (kod, mahsul) => {
  const s = new Array(baslik.length).fill('');
  s[baslik.indexOf('tarla_id')] = kod;
  s[baslik.indexOf('mahsul')] = mahsul;
  return s;
};
const db = (kod, mahsul, kayitli) => ({ tarla_id: kod, mahsul, tarla_mahsul_gecmisi: kayitli ? [{ id: 1 }] : [] });
const farklar = (veri, satirlar, zorunlu) => JSON.parse(JSON.stringify(g.mahsulSheetFarklari_(baslik, veri, satirlar, zorunlu || [])));

test('kaydi olan tarlada farkli urun yazilir, ayni olan yazilmaz', () => {
  assert.deepStrictEqual(farklar([satir('T1', 'Kanola'), satir('T2', 'Buğday')], [db('T1', 'Arpa', true), db('T2', 'Buğday', true)]),
    [{ satir: 0, mahsul: 'Arpa' }]);
});

test('kaydi olmayan tarlanin Sheet urunu korunur; bilinmeyen kod yok sayilir', () => {
  assert.deepStrictEqual(farklar([satir('T1', 'Buğday')], [db('T1', null, false), db('T9', 'Arpa', true)]), []);
});

test('zorunlu kod: son kaydi silinen tarlanin urunu bosalir', () => {
  assert.deepStrictEqual(farklar([satir('T1', 'Arpa')], [db('T1', null, false)], ['T1']), [{ satir: 0, mahsul: '' }]);
});

test('mahsul_yenile yalniz yonetici ve POST', () => {
  const t = require('./sahte-sheet').ortamKur().g.eylemTablosu_();
  assert.strictEqual(t.mahsul_yenile.roller.join(), 'yonetici');
  assert.strictEqual(t.mahsul_yenile.yontem, 'POST');
});

test('yalniz tarihli kaydi olan tarla "kayitli" sayilir (plan tek basina Sheet\'i degistirmez)', () => {
  const kod = require('fs').readFileSync(require('path').join(__dirname, '..', 'tarlalar/MahsulYenile.gs'), 'utf8');
  assert.ok(kod.includes('tarla_mahsul_gecmisi.ekim_tarihi=not.is.null'));
});

test('Sheet\'e yazilan mahsul kilit birakilmadan ve pencere acilmadan islenir', () => {
  const yazilan = [];
  const g2 = require('./yukle.js').yukle(['veri/Sabitler.gs', 'tarlalar/MahsulYenile.gs']);
  const baslik = g2.BASLIKLAR.Tarlalar;
  const satirVeri = baslik.map((k) => (k === 'tarla_id' ? 'T1' : k === 'mahsul' ? 'Kanola' : ''));
  g2.veritabaniIstegi_ = (yol) => (yol.indexOf('rpc/') === 0 ? null : [{ tarla_id: 'T1', mahsul: 'Arpa', tarla_mahsul_gecmisi: [{ id: 1 }] }]);
  g2.sablonSheetGetir_ = () => ({
    getLastRow: () => 2,
    getRange: () => ({ getValues: () => [satirVeri], setValue: (v) => yazilan.push(v) })
  });
  g2.SpreadsheetApp = { flush: () => yazilan.push('flush') };
  assert.strictEqual(g2.mahsulSheetiYenile_([]), 1);
  assert.deepStrictEqual(yazilan, ['Arpa', 'flush']);
});
