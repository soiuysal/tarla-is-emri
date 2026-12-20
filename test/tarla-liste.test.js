// Tarlalarim ekraninin saf yardimcilari. Calistirma: node --test "test/*.test.js"
const test = require('node:test');
const assert = require('node:assert');
const Y = require('../web/js/tarlalar/tarla-liste-yardimci.js');
const T = [
  { tarla_id: 'T1', ad: 'IŞIK tarla', koy: 'A', alan_da: 5, mahsul: 'Buğday' },
  { tarla_id: 'T2', ad: 'Cayirlik', koy: 'B', alan_da: 20, mahsul: '' }
];
const ids = (l) => l.map((t) => t.tarla_id);
const urunu = (t) => t.mahsul;
const F = (o) => Object.assign({ arama: '', urunler: [], koyler: [], sirala: 'ad', yapilmis: null, yonetimler: [], yonetim: {} }, o);

test('urun: bu sezon Sheet, digerleri plan', () => {
  const planlar = { 2026: { T1: { 1: 'Kanola' } } };
  assert.strictEqual(Y.urun(T[0], 2027, 2027, planlar), 'Buğday');
  assert.strictEqual(Y.urun(T[0], 2026, 2027, planlar), 'Kanola');
  assert.strictEqual(Y.urun(T[1], 2025, 2027, planlar), '');
});
test('suz: Turkce arama, urun, koy, siralama', () => {
  assert.deepStrictEqual(ids(Y.suz(T, F({ arama: 'isik' }), urunu)), ['T1']);
  assert.deepStrictEqual(ids(Y.suz(T, F({ arama: 'çayır' }), urunu)), ['T2']);
  assert.deepStrictEqual(ids(Y.suz(T, F({ urunler: ['__bos'] }), urunu)), ['T2']);
  assert.deepStrictEqual(ids(Y.suz(T, F({ koyler: ['A'] }), urunu)), ['T1']);
  assert.deepStrictEqual(ids(Y.suz(T, F({ sirala: 'alan' }), urunu)), ['T2', 'T1']);
});
test('suz: birden cok urun ve bekleyen is', () => {
  assert.deepStrictEqual(ids(Y.suz(T, F({ urunler: ['Buğday', '__bos'] }), urunu)), ['T2', 'T1']);
  const isler = [
    { tarla_id: 'T1', is_turu: 'Gübreleme', durum: 'Tamamlandı', s: 2027 },
    { tarla_id: 'T2', is_turu: 'Gübreleme', durum: 'Yapılacak', s: 2027 }
  ];
  const y = Y.yapilmisTarlalar(isler, 'Gübreleme', 2027, (i) => i.s);
  assert.deepStrictEqual(y, { T1: true });
  assert.deepStrictEqual(ids(Y.suz(T, F({ yapilmis: y }), urunu)), ['T2']);
  assert.deepStrictEqual(Y.yapilmisTarlalar(isler, 'Gübreleme', 2026, (i) => i.s), {});
});
test('suz: yonetim tipi', () => {
  const yonetim = { T1: 'icar' };
  assert.deepStrictEqual(ids(Y.suz(T, F({ yonetimler: ['icar'], yonetim }), urunu)), ['T1']);
  assert.deepStrictEqual(ids(Y.suz(T, F({ yonetimler: ['__bos'], yonetim }), urunu)), ['T2']);
});
test('secim: gorunenler eklenir, gizli kalan sayilir', () => {
  const s = Y.tumunuSec({ T2: true }, [T[0]]);
  assert.deepStrictEqual(Object.keys(s).sort(), ['T1', 'T2']);
  assert.strictEqual(Y.gizliSayisi(s, [T[0]]), 1);
  assert.deepStrictEqual(Y.ozet(T, s), { adet: 2, da: 25 });
  assert.deepStrictEqual(Y.ozet(T, { T9: true }), { adet: 0, da: 0 });
});
test('isler: acik is ve son is', () => {
  const isler = [
    { tarla_id: 'T1', is_turu: 'Gübreleme', durum: 'Yarım kaldı' },
    { tarla_id: 'T2', is_turu: 'Ekim', durum: 'Tamamlandı', planlanan_tarih: '2026-10-01' },
    { tarla_id: 'T2', is_turu: 'Gübreleme', durum: 'İptal' }
  ];
  assert.deepStrictEqual(Y.acikIsler(isler, ['T1', 'T2'], 'Gübreleme'), ['T1']);
  assert.strictEqual(Y.sonIs(isler, 'T1'), 'Açık iş var');
  assert.strictEqual(Y.sonIs(isler, 'T2'), 'Ekim');
  assert.strictEqual(Y.sonIs(isler, 'T3'), '');
});
test('uydu: tarla karenin ortasinda, karolar kareyi tamamen kaplar', () => {
  const u = Y.uydu({ type: 'Polygon', coordinates: [[[26.6, 40.4], [26.602, 40.4], [26.602, 40.402], [26.6, 40.4]]] });
  const n = u.noktalar.split(' ').map((x) => x.split(',').map(Number));
  assert.ok(n.every(([x, y]) => x >= 20 && x <= 236 && y >= 20 && y <= 236), 'kenarda pay kalir');
  assert.ok(n[0][1] > n[2][1], 'kuzey yukarida');
  assert.ok(u.karolar.length >= 1 && u.karolar.length <= 4);
  assert.ok(u.karolar.every((k) => /World_Imagery\/MapServer\/tile\/\d+\/\d+\/\d+$/.test(k.url)));
  const sol = Math.min(...u.karolar.map((k) => k.x)), ust = Math.min(...u.karolar.map((k) => k.y));
  const sag = Math.max(...u.karolar.map((k) => k.x + 256)), alt = Math.max(...u.karolar.map((k) => k.y + 256));
  assert.ok(sol <= 0 && ust <= 0 && sag >= 256 && alt >= 256);
});

test('uydu: buyuk tarla uzaklasarak sigar, geometri yoksa null', () => {
  const buyuk = Y.uydu({ type: 'MultiPolygon', coordinates: [[[[26.6, 40.4], [26.64, 40.4], [26.64, 40.41], [26.6, 40.4]]]] });
  assert.ok(buyuk.noktalar.split(' ').every((p) => p.split(',').every((v) => v >= 0 && v <= 256)));
  assert.strictEqual(Y.uydu(null), null);
  assert.strictEqual(Y.uydu({ type: 'Polygon', coordinates: [] }), null);
});

