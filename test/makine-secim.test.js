const test = require('node:test');
const assert = require('node:assert');
const S = require('../web/js/makineler/makine-secim.js');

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

const SORULU = [{ makine_id: 'M1', ad: 'Mavi', tur: 'Traktör', saat_sor: true, son_saat: 100, son_saat_tarihi: '2026-12-01' }, M[1]];

test('saatSorusu: isteki traktor soruluyorsa ve bu telefonda bugun sorulmadiysa', () => {
  const is = { makinem: { traktor_id: 'M1' } };
  assert.strictEqual(S.saatSorusu(is, SORULU, {}, '2026-12-11').makine_id, 'M1');
  assert.strictEqual(S.saatSorusu(is, SORULU, { M1: '2026-12-10' }, '2026-12-11').makine_id, 'M1');
  assert.strictEqual(S.saatSorusu(is, SORULU, { M1: '2026-12-11' }, '2026-12-11'), null);
  assert.strictEqual(S.saatSorusu({ makinem: { traktor_id: 'M2' } }, SORULU, {}, '2026-12-11'), null);
  assert.strictEqual(S.saatSorusu({}, SORULU, {}, '2026-12-11'), null);
  assert.strictEqual(S.saatSorusu(null, undefined, {}, '2026-12-11'), null);
});

test('saatKontrol: rakam, son okumadan kucuk olmama, olagan disi sicrama', () => {
  const k = (metin, m = SORULU[0]) => S.saatKontrol(metin, m, '2026-12-03');
  assert.deepStrictEqual(k(' 112,5 '), { deger: '112,5' });
  assert.deepStrictEqual(k(''), { hata: 'saat_gecersiz' });
  assert.deepStrictEqual(k('12a'), { hata: 'saat_gecersiz' });
  assert.deepStrictEqual(k('99'), { hata: 'saat_kucuk' });
  assert.deepStrictEqual(k('148'), { deger: '148' }); // 2 gunde 48 saat
  assert.deepStrictEqual(k('149'), { deger: '149', hata: 'saat_sicrama' });
  assert.deepStrictEqual(k('5000', { makine_id: 'M1', son_saat: null, son_saat_tarihi: '' }), { deger: '5000' });
});

// Sahte DOM ve depo: saat penceresinin kapanma ve "soruldu" kurallari.
function saatOrtami() {
  const ogeler = {};
  const depo = {};
  global.document = { getElementById: (id) => ogeler[id] || (ogeler[id] = { value: '', textContent: '', acik: false,
    classList: { add() { ogeler[id].acik = false; }, remove() { ogeler[id].acik = true; } } }) };
  global.localStorage = { getItem: (k) => depo[k] || null, setItem: (k, v) => { depo[k] = v; } };
  const gonderilen = [];
  const sor = () => S.saatIste({ makinem: { traktor_id: 'M1' } }, [{ makine_id: 'M1', ad: 'Mavi', saat_sor: true, son_saat: null }],
    '2026-12-12', (c) => gonderilen.push(c));
  return { og: (id) => global.document.getElementById(id), sor, gonderilen, soruldu: () => !!depo.tarla_saat_soruldu };
}

test('saat penceresi: disari dokunmak kapatmaz, cevapsiz kalirsa yeniden sorulur', () => {
  const t = saatOrtami();
  t.sor();
  assert.strictEqual(t.og('saat-modal').acik, true);
  assert.ok(!t.og('saat-modal-arkaplan').onclick);
  assert.strictEqual(t.soruldu(), false);
});

test('saat penceresi: Kaydet ya da Simdi degil "soruldu" sayar; hatali girisde saymaz', () => {
  const t = saatOrtami();
  t.sor();
  t.og('saat-girdi').value = '4.750';
  t.og('saat-kaydet').onclick();
  assert.strictEqual(t.soruldu(), false);
  t.og('saat-girdi').value = '4750';
  t.og('saat-kaydet').onclick();
  assert.deepStrictEqual(t.gonderilen, [{ makine_id: 'M1', saat: '4750', emin: false }]);
  assert.strictEqual(t.soruldu(), true);

  const s = saatOrtami();
  s.sor();
  s.og('saat-sonra').onclick();
  assert.strictEqual(s.soruldu(), true);
  assert.strictEqual(s.og('saat-modal').acik, false);
});
