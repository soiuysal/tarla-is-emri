// Sofor ust cubugu tek satira sigsin: konum dugmesi kisa yazar, tam anlam aria-label'da.
const test = require('node:test');
const assert = require('node:assert');
const Arayuz = require('../web/js/arayuz/arayuz.js');

function dugme() {
  const siniflar = new Set();
  const ozellik = {};
  const b = {
    innerHTML: '', ozellik,
    classList: { toggle: (s, v) => (v ? siniflar.add(s) : siniflar.delete(s)), add: (s) => siniflar.add(s), remove: (s) => siniflar.delete(s) },
    setAttribute: (k, v) => { ozellik[k] = String(v); }
  };
  global.document = { getElementById: () => b };
  return b;
}
const yazi = (b) => b.innerHTML.replace(/<svg[\s\S]*?<\/svg>/, '');

for (const [acik, red, kisa, uzun] of [
  [false, false, 'Kapalı', 'Konum kapalı'],
  [true, false, 'Açık', 'Konum açık'],
  [false, true, 'İzin yok', 'Konum izni yok']
]) {
  test('konum dugmesi: ' + uzun, () => {
    const b = dugme();
    Arayuz.konumButonuGuncelle(acik, red);
    assert.strictEqual(yazi(b), kisa);
    assert.strictEqual(b.ozellik['aria-label'], uzun);
    delete global.document;
  });
}
