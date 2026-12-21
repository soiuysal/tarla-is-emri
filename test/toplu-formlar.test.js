// Toplu formlarin saf kararlari: varsayilan plan yili ve is acma onayi.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ctx = vm.createContext({ TarlaListeYardimci: require('../web/js/tarlalar/tarla-liste-yardimci.js') });
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'web', 'js', 'isler', 'toplu-formlar.js'), 'utf8'), ctx);
const F = ctx.TopluFormlar;
const secili = ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((h, n) => ({ tarla_id: 'T' + n, ad: h }));

test('varsayilan plan yili: gecmisten sonraki sezon, bu sezondan gelecek', () => {
  assert.strictEqual(F.varsayilanYil(2025, 2027), 2026);
  assert.strictEqual(F.varsayilanYil(2026, 2027), 2027);
  assert.strictEqual(F.varsayilanYil(2027, 2027), 2028);
  assert.strictEqual(F.varsayilanYil(2029, 2027), 2029);
});

test('onay: acik is yoksa duz soru', () => {
  assert.strictEqual(F.onayMetni('Ekim', secili, []), '7 tarlaya "Ekim" iş emri açılsın mı?');
});

test('onay: ayni turde acik is varsa uyarir, en cok 5 ad', () => {
  const isler = secili.slice(0, 6).map((t) => ({ tarla_id: t.tarla_id, is_turu: 'Ekim', durum: 'Yapılacak' }));
  assert.strictEqual(F.onayMetni('Ekim', secili, isler),
    '6 tarlada açık "Ekim" işi zaten var (a, b, c, d, e…). Yine de 7 tarlaya iş açılsın mı?');
});

test('onay: isler alinamadiysa belirtir', () => {
  assert.strictEqual(F.onayMetni('Ekim', secili, null), '7 tarlaya "Ekim" iş emri açılsın mı? Açık işler kontrol edilemedi.');
});

test('plan formunun yillari varsayilan yili icerir, etiket sezon bicimindedir', () => {
  assert.deepStrictEqual(Array.from(F.yilSecenekleri(2026, 2027)), [2026, 2027, 2028, 2029, 2030]);
  assert.deepStrictEqual(Array.from(F.yilSecenekleri(2028, 2027)), [2027, 2028, 2029, 2030]);
  assert.strictEqual(F.yilEtiketi(2027, 2027), '2026–27 · bu sezon');
  assert.strictEqual(F.yilEtiketi(2028, 2027), '2027–28 · plan');
});

test('secim ozeti yalniz tarla sayisi ve toplam dekar verir, ad listelemez', () => {
  const html = F.secimOzetiHtml([{ ad: 'Deneme A', alan_da: 7.5 }, { ad: 'Deneme B', alan_da: 3 }]);
  assert.ok(html.includes('2 tarla · 10,5 da'));
  assert.ok(!html.includes('Deneme'));
});
