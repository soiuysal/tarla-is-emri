// Ekim tarihi kurallari: bu sezon icin zorunlu, ileriki sezonlar icin plan.
const test = require('node:test');
const assert = require('node:assert');
const Arayuz = require('./arayuz-yukle.js');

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
const TARLA_DETAY = ['tarlalar/tarla-detay-urun.js', 'tarlalar/tarla-detay-yonetim.js', 'tarlalar/tarla-detay-sinir.js', 'tarlalar/tarla-detay-kisiler.js',
  'tarlalar/tarla-detay-isler.js', 'tarlalar/tarla-detay-not.js', 'tarlalar/tarla-detay.js'];
for (const [dosya, ad, onceki] of [['tarlalar/tarla-detay.js', 'TarlaDetay', TARLA_DETAY], ['isler/yonetici-secim.js', 'YoneticiSecim'], ['isler/toplu-formlar.js', 'TopluFormlar'],
  ['tarlalar/yonetici-tarlalar.js', 'YoneticiTarlalar', ['tarlalar/tarla-liste-yardimci.js', 'tarlalar/yonetici-tarlalar.js']]]) {
  test(dosya + ' yuklenir', () => {
    const vm = require('node:vm');
    const oku = (f) => require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'web', 'js', f), 'utf8');
    const baglam = vm.createContext({ Arayuz, window: {}, document: {} });
    (onceki || [dosya]).forEach((f) => vm.runInContext(oku(f), baglam));
    assert.strictEqual(typeof baglam[ad], 'object');
  });
}
