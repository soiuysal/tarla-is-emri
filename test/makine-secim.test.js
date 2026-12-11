const test = require('node:test');
const assert = require('node:assert');
const S = require('../web/js/makine-secim.js');

const M = [{ makine_id: 'M1', ad: 'Mavi', tur: 'Traktör' }, { makine_id: 'M2', ad: 'Kırmızı', tur: 'Traktör' },
  { makine_id: 'M3', ad: 'Pulluk', tur: 'Ekipman' }, { makine_id: 'M4', ad: 'Römork', tur: 'Römork' }];
const ids = (l) => l.map((m) => m.makine_id);

test('sorulacak: yalniz birden fazla planli grup sorulur', () => {
  assert.deepStrictEqual(S.sorulacak([], M), []);
  assert.deepStrictEqual(S.sorulacak(['M1', 'M3'], M), []);
  const s = S.sorulacak(['M1', 'M2', 'M3'], M);
  assert.deepStrictEqual(s.map((g) => [g.alan, g.soru, ids(g.secenekler), ids(g.tumu)]),
    [['traktor_id', 'Hangi traktör?', ['M1', 'M2'], ['M1', 'M2']]]);
  assert.deepStrictEqual(S.sorulacak(['M3', 'M4'], M).map((g) => g.soru), ['Hangi ekipman?']);
});

test('kendiliginden: gruptaki tek planli makine', () => {
  assert.deepStrictEqual(S.kendiliginden(['M1', 'M3'], M), { traktor_id: 'M1', ekipman_id: 'M3' });
  assert.deepStrictEqual(S.kendiliginden(['M1', 'M2', 'M4'], M), { ekipman_id: 'M4' });
  assert.deepStrictEqual(S.kendiliginden(undefined, M), {});
});

test('degistirme: her grup icin planli olanlar, planli yoksa hepsi', () => {
  const s = S.degistirme(['M1'], M);
  assert.deepStrictEqual(s.map((g) => [g.alan, ids(g.secenekler)]), [['traktor_id', ['M1']], ['ekipman_id', ['M3', 'M4']]]);
});

test('etiket: secim ya da planli liste', () => {
  assert.strictEqual(S.etiket({ traktor_id: 'M1', ekipman_id: 'M3' }, M), 'Mavi + Pulluk');
  assert.strictEqual(S.etiket({ traktor_id: '', ekipman_id: 'M4' }, M), 'Römork');
  assert.strictEqual(S.etiket(undefined, M), '');
  assert.strictEqual(S.adlar(['M1', 'M9', 'M3'], M), 'Mavi, Pulluk');
});

test('planKutulari: gruplar, secili isaretli, arizali soluk; satir yoksa bos', () => {
  const h = S.planKutulari([{ makine_id: 'M1', ad: 'Mavi <x>', tur: 'Traktör', durum: 'Arızalı' }, { makine_id: 'M3', ad: 'Pulluk', tur: 'Ekipman', durum: 'Çalışıyor' }], ['M3']);
  assert.match(h, /Traktörler[\s\S]*Ekipmanlar/);
  assert.match(h, /secim-soluk[\s\S]*Mavi &lt;x&gt; · Arızalı/);
  assert.match(h, /value="M3" checked/);
  assert.strictEqual(S.planKutulari([], []), '');
});

test('secimKutulari: istege bagli iki liste, tek planli olan secili gelir', () => {
  const h = S.secimKutulari(M, ['M2', 'M3', 'M4']);
  assert.match(h, /data-makine="traktor_id"[\s\S]*value="M2" selected/);
  assert.ok(!/data-makine="ekipman_id"[\s\S]*selected/.test(h));
});

test('baslarken: secim kayitliysa sorulmaz; yoksa tek olanlar hazir, coklu olan sorulur', () => {
  assert.deepStrictEqual(S.baslarken({ planli_makineler: ['M1', 'M2'], makinem: { traktor_id: 'M1' } }, M), { gruplar: [], secim: {} });
  assert.deepStrictEqual(S.baslarken({}, M), { gruplar: [], secim: {} });
  assert.deepStrictEqual(S.baslarken(null, undefined), { gruplar: [], secim: {} });
  const h = S.baslarken({ planli_makineler: ['M1', 'M2', 'M3'] }, M);
  assert.deepStrictEqual([h.secim, h.gruplar.map((g) => g.alan)], [{ ekipman_id: 'M3' }, ['traktor_id']]);
});

test('degistir: plani olmayan grup zorunlu degildir', () => {
  const s = S.degistirme(['M1', 'M2'], M);
  assert.deepStrictEqual(s.map((g) => !!g.zorunlu), [true, false]);
  assert.strictEqual(S.devamOlur(s, { traktor_id: 'M1' }), true);
  assert.strictEqual(S.devamOlur(s, { ekipman_id: 'M3' }), false);
  assert.strictEqual(S.devamOlur(S.degistirme([], M), {}), false);
  assert.strictEqual(S.devamOlur(S.degistirme([], M), { ekipman_id: 'M3' }), true);
  assert.deepStrictEqual(S.sorulacak(['M1', 'M2'], M).map((g) => !!g.zorunlu), [true]);
});
