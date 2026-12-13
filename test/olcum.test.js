// Olcum modulunun saf fonksiyonlari icin testler. Calistirma: node --test test/
const test = require('node:test');
const assert = require('node:assert');
const Olcum = require('../web/js/tarlalar/olcum.js');

function yakin(gercek, beklenen, tolerans, mesaj) {
  assert.ok(Math.abs(gercek - beklenen) <= tolerans,
    (mesaj || '') + ' beklenen ~' + beklenen + ', gelen ' + gercek);
}

// 100 m x 100 m kare, Gelibolu enleminde (~40.4 N)
function kare(kenarM) {
  const enlem0 = 40.4, boylam0 = 26.6;
  const dEnlem = kenarM / 110574;
  const dBoylam = kenarM / (111320 * Math.cos(enlem0 * Math.PI / 180));
  return [
    { enlem: enlem0, boylam: boylam0 },
    { enlem: enlem0, boylam: boylam0 + dBoylam },
    { enlem: enlem0 + dEnlem, boylam: boylam0 + dBoylam },
    { enlem: enlem0 + dEnlem, boylam: boylam0 }
  ];
}

test('mesafeMetre: 0,01 derece enlem ~ 1111 m', () => {
  const m = Olcum.mesafeMetre([{ enlem: 40, boylam: 26 }, { enlem: 40.01, boylam: 26 }]);
  yakin(m, 1111, 2);
});

test('mesafeMetre: tek nokta ya da bos liste 0', () => {
  assert.strictEqual(Olcum.mesafeMetre([]), 0);
  assert.strictEqual(Olcum.mesafeMetre([{ enlem: 40, boylam: 26 }]), 0);
});

test('mesafeMetre: toplam kisimlarin toplamidir', () => {
  const a = { enlem: 40, boylam: 26 }, b = { enlem: 40.01, boylam: 26 }, c = { enlem: 40.01, boylam: 26.01 };
  const toplam = Olcum.mesafeMetre([a, b, c]);
  yakin(toplam, Olcum.mesafeMetre([a, b]) + Olcum.mesafeMetre([b, c]), 0.001);
});

test('alanMetrekare: 100 m kare ~ 10000 m2 (+-%0,5)', () => {
  yakin(Olcum.alanMetrekare(kare(100)), 10000, 50);
});

test('alanMetrekare: kose sirasi ters olsa da pozitif', () => {
  const ters = kare(100).reverse();
  yakin(Olcum.alanMetrekare(ters), 10000, 50);
  assert.ok(Olcum.alanMetrekare(ters) > 0);
});

test('alanMetrekare: 3 noktadan az ise 0', () => {
  assert.strictEqual(Olcum.alanMetrekare(kare(100).slice(0, 2)), 0);
  assert.strictEqual(Olcum.alanMetrekare([]), 0);
});

test('cevreMetre: 100 m kare ~ 400 m (kapali)', () => {
  yakin(Olcum.cevreMetre(kare(100)), 400, 2);
});

test('cevreMetre: 3 noktadan az ise 0', () => {
  assert.strictEqual(Olcum.cevreMetre(kare(100).slice(0, 2)), 0);
});

test('metin.mesafe', () => {
  assert.strictEqual(Olcum.metin.mesafe(850), '850 m');
  assert.strictEqual(Olcum.metin.mesafe(1234), '1,2 km');
  assert.strictEqual(Olcum.metin.mesafe(0), '0 m');
});

test('metin.alan: dekar, virgullu', () => {
  assert.strictEqual(Olcum.metin.alan(12500), '12,5 da');
  assert.strictEqual(Olcum.metin.alan(0), '0,0 da');
});

test('metin.metrekare: binlik nokta', () => {
  assert.strictEqual(Olcum.metin.metrekare(12500), '12.500 m²');
});
