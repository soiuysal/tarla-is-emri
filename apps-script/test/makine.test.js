// Makine parkuru eylemleri (bellekteki sahte Sheet ile).
const test = require('node:test');
const assert = require('node:assert');
const { ortamKur } = require('./sahte-sheet');

const SEKMELER = ['Makineler', 'Servisler', 'Saat_Okumalari', 'Bakim_Planlari', 'Bakim_Kayitlari'];

test('makine sekmeleri basliklariyla olusur', () => {
  const { g, B, sayfalar } = ortamKur();
  g.makineSekmeleriniGarantile_();
  g.makineSekmeleriniGarantile_();
  SEKMELER.forEach((ad) => {
    assert.strictEqual(sayfalar[ad].d.length, 1, ad);
    assert.deepStrictEqual(sayfalar[ad].d[0], B[ad], ad);
  });
});
