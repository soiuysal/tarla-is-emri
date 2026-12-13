const test = require('node:test');
const assert = require('node:assert');
const { yukle } = require('./yukle.js');

const g = yukle(['veri/Sabitler.gs', 'platform/Yardimci.gs', 'tarlalar/Geometri.gs', 'tarlalar/TarlaKaynak.gs', 'tarlalar/EylemTarlaEkle.gs']);
const baslik = JSON.parse(JSON.stringify(g.BASLIKLAR.Tarlalar));

const halka = [[26.6, 40.4], [26.601, 40.4], [26.601, 40.401], [26.6, 40.401]];
const poligon = { type: 'Polygon', coordinates: [halka] };

test('siradakiTarlaId_: en buyuk T### + 1, bos listede T001', () => {
  assert.strictEqual(g.siradakiTarlaId_(['T001', 'T108', 'T009', '', 'xyz']), 'T109');
  assert.strictEqual(g.siradakiTarlaId_([]), 'T001');
  assert.strictEqual(g.siradakiTarlaId_(['T999']), 'T1000');
});

test('tarlaEkleDogrula_: ad zorunlu', () => {
  assert.strictEqual(g.tarlaEkleDogrula_({ ad: '   ', geometri: poligon }, []).hata, 'ad_gerekli');
  assert.strictEqual(g.tarlaEkleDogrula_({ geometri: poligon }, []).hata, 'ad_gerekli');
});

test('tarlaEkleDogrula_: ayni ad reddedilir (bosluk + buyuk/kucuk harf farki dahil)', () => {
  assert.strictEqual(g.tarlaEkleDogrula_({ ad: ' alasDERE ', geometri: poligon }, ['Alasdere']).hata, 'ad_mevcut');
  assert.strictEqual(g.tarlaEkleDogrula_({ ad: 'ISPARTA', geometri: poligon }, ['ısparta']).hata, 'ad_mevcut');
});

test('tarlaEkleDogrula_: geometri hatalari aynen iletilir', () => {
  const kelebek = { type: 'Polygon', coordinates: [[[26.6, 40.4], [26.601, 40.401], [26.601, 40.4], [26.6, 40.401]]] };
  assert.strictEqual(g.tarlaEkleDogrula_({ ad: 'Yeni', geometri: kelebek }, []).hata, 'kendini_kesiyor');
  assert.strictEqual(g.tarlaEkleDogrula_({ ad: 'Yeni', geometri: { type: 'Point' } }, []).hata, 'geometri_hatali');
});

test('tarlaEkleDogrula_: gecerli istek ad/koy/mahsul temizlenerek doner', () => {
  const s = g.tarlaEkleDogrula_({ ad: '  Yeni Tarla ', koy: ' Evreşe ', mahsul: 'Buğday', geometri: poligon }, ['Alasdere']);
  assert.strictEqual(s.ok, true);
  assert.strictEqual(s.ad, 'Yeni Tarla');
  assert.strictEqual(s.koy, 'Evreşe');
  assert.strictEqual(s.mahsul, 'Buğday');
  assert.strictEqual(s.halka.length, 4);
});

test('tarlaEkleDogrula_: cok uzun ad reddedilir', () => {
  assert.strictEqual(g.tarlaEkleDogrula_({ ad: 'x'.repeat(81), geometri: poligon }, []).hata, 'ad_gecersiz');
});

test('tarlaSatiriOlustur_: kolonlar basliga gore, kaynak=uygulama, aktif=Evet, ada/parsel/ic_not bos', () => {
  const dogru = g.tarlaEkleDogrula_({ ad: 'Yeni', koy: 'Evrese', mahsul: 'Kanola', geometri: poligon }, []);
  const satir = g.tarlaSatiriOlustur_(baslik, 'T109', dogru);
  const al = (k) => satir[baslik.indexOf(k)];
  assert.strictEqual(satir.length, baslik.length);
  assert.strictEqual(al('tarla_id'), 'T109');
  assert.strictEqual(al('ad'), 'Yeni');
  assert.strictEqual(al('mahsul'), 'Kanola');
  assert.strictEqual(al('koy'), 'Evrese');
  assert.strictEqual(al('aktif'), 'Evet');
  assert.strictEqual(al('kaynak'), 'uygulama');
  assert.strictEqual(al('ada'), '');
  assert.strictEqual(al('parsel'), '');
  assert.strictEqual(al('ic_not'), '');
  assert.ok(al('alan_da') > 0);
  assert.ok(Math.abs(al('alan_da') - 9.4) < 0.2, 'alan_da ~9,4 da: ' + al('alan_da'));
  assert.match(al('yol_tarifi_url'), /destination=40\.40/);
  assert.strictEqual(JSON.parse(al('geometri')).type, 'Polygon');
});
