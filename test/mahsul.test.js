// Ekim tarihi kurallari: bu sezon icin zorunlu, ileriki sezonlar icin plan.
const test = require('node:test');
const assert = require('node:assert');
const Arayuz = require('../web/js/arayuz/arayuz.js');

test('sezonYili: Eylulden itibaren ertesi yil', () => {
  assert.strictEqual(Arayuz.sezonYili('2026-08-31'), 2026);
  assert.strictEqual(Arayuz.sezonYili('2026-09-01'), 2027);
});

test('bugunIstanbul: gece yarisindan sonra Istanbul gunu', () => {
  assert.strictEqual(Arayuz.bugunIstanbul(new Date('2026-12-10T22:30:00Z')), '2026-12-11');
});

test('ekim tarihi: bu sezonda bos kabul edilmez, sonraki sezonda plandir', () => {
  assert.deepStrictEqual(Arayuz.ekimTarihiKontrol(2027, '', '2026-12-11'), { ok: false, hata: 'Ekim tarihi gir.' });
  assert.deepStrictEqual(Arayuz.ekimTarihiKontrol(2028, '', '2026-12-11'), { ok: true, tarih: null });
  assert.deepStrictEqual(Arayuz.ekimTarihiKontrol(2027, '2027-04-01', '2026-12-11'), { ok: true, tarih: '2027-04-01' });
});

// Sonradan yuklenen betikler tarayicida calistirilinca hata vermemeli
// (silinen bir yardimciya kalan basvuru ekrani hic actirmaz).
for (const [dosya, ad] of [['tarlalar/tarla-detay.js', 'TarlaDetay'], ['isler/yonetici-secim.js', 'YoneticiSecim']]) {
  test(dosya + ' yuklenir', () => {
    const vm = require('node:vm');
    const kod = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'web', 'js', dosya), 'utf8');
    const baglam = vm.createContext({ Arayuz, window: {}, document: {} });
    vm.runInContext(kod, baglam);
    assert.strictEqual(typeof baglam[ad], 'object');
  });
}
