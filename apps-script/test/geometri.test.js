const test = require('node:test');
const assert = require('node:assert');
const { yukle } = require('./yukle.js');

const g = yukle(['tarlalar/Geometri.gs']);

function kare(kenarM, enlem0 = 40.4, boylam0 = 26.6) {
  const dE = kenarM / 110574;
  const dB = kenarM / (111320 * Math.cos(enlem0 * Math.PI / 180));
  return [[boylam0, enlem0], [boylam0 + dB, enlem0], [boylam0 + dB, enlem0 + dE], [boylam0, enlem0 + dE]];
}
const poligon = (halka) => ({ type: 'Polygon', coordinates: [halka] });
const kapat = (halka) => halka.concat([halka[0]]);
const yakin = (a, b, tol) => assert.ok(Math.abs(a - b) <= tol, `beklenen ~${b}, gelen ${a}`);

test('gecerli kare kabul edilir, halka 4 kose', () => {
  const s = g.geometriDogrula_(poligon(kare(100)));
  assert.strictEqual(s.ok, true);
  assert.strictEqual(s.halka.length, 4);
});

test('kapali halka (ilk = son) ayni sonucu verir, tekrar eden son nokta atilir', () => {
  const s = g.geometriDogrula_(poligon(kapat(kare(100))));
  assert.strictEqual(s.ok, true);
  assert.strictEqual(s.halka.length, 4);
});

test('2 kose: koseler_yetersiz', () => {
  assert.strictEqual(g.geometriDogrula_(poligon(kare(100).slice(0, 2))).hata, 'koseler_yetersiz');
});

test('ayni noktalarin tekrari 3 kose sayilmaz: koseler_yetersiz', () => {
  const k = kare(100);
  assert.strictEqual(g.geometriDogrula_(poligon([k[0], k[1], k[1], k[0]])).hata, 'koseler_yetersiz');
});

test('201 kose: kose_fazla; 200 kose kabul', () => {
  const daire = (n) => Array.from({ length: n }, (_, i) => {
    const a = (2 * Math.PI * i) / n;
    return [26.6 + 0.001 * Math.cos(a), 40.4 + 0.001 * Math.sin(a)];
  });
  assert.strictEqual(g.geometriDogrula_(poligon(daire(201))).hata, 'kose_fazla');
  assert.strictEqual(g.geometriDogrula_(poligon(daire(200))).ok, true);
});

test('kelebek (kendini kesen) cizim: kendini_kesiyor', () => {
  const kelebek = [[26.6, 40.4], [26.601, 40.401], [26.601, 40.4], [26.6, 40.401]];
  assert.strictEqual(g.geometriDogrula_(poligon(kelebek)).hata, 'kendini_kesiyor');
});

test('enlem 95 ya da sayi olmayan koordinat: koordinat_gecersiz', () => {
  const k = kare(100); k[2] = [26.6, 95];
  assert.strictEqual(g.geometriDogrula_(poligon(k)).hata, 'koordinat_gecersiz');
  const k2 = kare(100); k2[1] = ['a', 40.4];
  assert.strictEqual(g.geometriDogrula_(poligon(k2)).hata, 'koordinat_gecersiz');
});

test('Polygon olmayan ya da delikli geometri: geometri_hatali', () => {
  assert.strictEqual(g.geometriDogrula_(null).hata, 'geometri_hatali');
  assert.strictEqual(g.geometriDogrula_({ type: 'Point', coordinates: [26, 40] }).hata, 'geometri_hatali');
  assert.strictEqual(g.geometriDogrula_({ type: 'Polygon', coordinates: [kare(100), kare(10)] }).hata, 'geometri_hatali');
});

test('geometriAlanM2_: 100 m kare ~ 10000 m2 (+-%0,5), ters sirada da pozitif', () => {
  yakin(g.geometriAlanM2_(kare(100)), 10000, 50);
  yakin(g.geometriAlanM2_(kare(100).reverse()), 10000, 50);
});

test('geometriMerkez_: karenin ortasi', () => {
  const k = kare(100);
  const m = g.geometriMerkez_(k);
  yakin(m.boylam, (k[0][0] + k[1][0]) / 2, 1e-6);
  yakin(m.enlem, (k[0][1] + k[2][1]) / 2, 1e-6);
});

test('geometriGeoJson_: kapali tek halkali Polygon uretir', () => {
  const geo = g.geometriGeoJson_(kare(100));
  assert.strictEqual(geo.type, 'Polygon');
  assert.strictEqual(geo.coordinates[0].length, 5);
  assert.strictEqual(JSON.stringify(geo.coordinates[0][0]), JSON.stringify(geo.coordinates[0][4]));
});
