// Faaliyetler sekmesinin saf yardimcilari. Calistirma: node --test "test/*.test.js"
const test = require('node:test');
const assert = require('node:assert');
const YF = require('../web/js/yonetici-faaliyet.js');

const isler = [
  { is_id: '1', tarla_id: 'T1', is_turu: 'Gübreleme', durum: 'Yapılacak' },
  { is_id: '2', tarla_id: 'T2', is_turu: 'Gübreleme', durum: 'Başlandı' },
  { is_id: '3', tarla_id: 'T3', is_turu: 'Gübreleme', durum: 'Tamamlandı' },
  { is_id: '4', tarla_id: 'T4', is_turu: 'İlaçlama', durum: 'Yapılacak' },
  { is_id: '5', tarla_id: 'T5', is_turu: 'İlaçlama', durum: 'Yarım kaldı' }
];

function idler(liste) { return liste.map((i) => i.is_id); }

test('filtrele: plan grubu sadece Yapılacak', () => {
  assert.deepStrictEqual(idler(YF.filtrele(isler, 'plan', '')), ['1', '4']);
});

test('filtrele: devam grubu Başlandı ve Yarım kaldı', () => {
  assert.deepStrictEqual(idler(YF.filtrele(isler, 'devam', '')), ['2', '5']);
});

test('filtrele: is turu suzer', () => {
  assert.deepStrictEqual(idler(YF.filtrele(isler, 'plan', 'Gübreleme')), ['1']);
});

test('odakBul: tek is', () => {
  assert.deepStrictEqual(YF.odakBul([{ is_id: 'a', tarla_id: 'T1' }], 'T1'), { isId: 'a', grupId: null });
});

test('odakBul: ilk eslesen', () => {
  const l = [{ is_id: 'a', tarla_id: 'T1' }, { is_id: 'b', tarla_id: 'T1' }];
  assert.deepStrictEqual(YF.odakBul(l, 'T1'), { isId: 'a', grupId: null });
});

test('odakBul: grup en az iki uyeli', () => {
  const l = [{ is_id: 'a', tarla_id: 'T1', grup_id: 'g1' }, { is_id: 'b', tarla_id: 'T2', grup_id: 'g1' }];
  assert.deepStrictEqual(YF.odakBul(l, 'T1'), { isId: 'a', grupId: 'g1' });
});

test('odakBul: listede tek kalan grup uyesi grup sayilmaz', () => {
  const l = [{ is_id: 'a', tarla_id: 'T1', grup_id: 'g1' }, { is_id: 'b', tarla_id: 'T2' }];
  assert.deepStrictEqual(YF.odakBul(l, 'T1'), { isId: 'a', grupId: null });
});

test('odakBul: tarlada is yok', () => {
  assert.strictEqual(YF.odakBul([{ is_id: 'a', tarla_id: 'T1' }], 'T9'), null);
});
