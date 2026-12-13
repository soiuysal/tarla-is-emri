const test = require('node:test');
const assert = require('node:assert');
const { yukle } = require('./yukle.js');

const g = yukle(['veri/Sabitler.gs', 'platform/Yardimci.gs', 'tarlalar/Geometri.gs', 'tarlalar/TarlaKaynak.gs', 'tarlalar/TarlaKimlik.gs', 'tarlalar/EylemTarlaEkle.gs', 'tarlalar/EylemTarlaDuzenle.gs']);
const T = JSON.parse(JSON.stringify(g.BASLIKLAR.Tarlalar));
const E = JSON.parse(JSON.stringify(g.BASLIKLAR.Is_Emirleri));
const duz = (x) => JSON.parse(JSON.stringify(x));

function satir(baslik, alanlar) {
  const s = new Array(baslik.length).fill('');
  Object.keys(alanlar).forEach((k) => { s[baslik.indexOf(k)] = alanlar[k]; });
  return s;
}
const al = (baslik, s, k) => s[baslik.indexOf(k)];

const tarla = (ek) => satir(T, Object.assign({ tarla_id: 'T001', ad: 'Dere', alan_da: 10, merkez_enlem: 40.4, merkez_boylam: 26.6,
  yol_tarifi_url: 'https://www.google.com/maps/dir/?api=1&destination=40.4,26.6', geometri: '{}', aktif: 'Evet' }, ek));
const KARE = { type: 'Polygon', coordinates: [[[26.6, 40.4], [26.601, 40.4], [26.601, 40.401], [26.6, 40.401], [26.6, 40.4]]] };

test('yeni sutunlar basliklarin sonunda', () => {
  assert.strictEqual(T[T.length - 1], 'kaynak_ad');
  assert.strictEqual(E.slice(-11).join(), 'tarla_id,bitis_tarihi,su_lt_da,hava_durumu,hava_sicaklik_c,hava_ruzgar_kmh,' +
    'hava_ruzgar_yonu,hava_hamle_kmh,hava_yagis_mm,hava_nem_yuzde,planli_makineler');
});

test('isEmriTarlaId_: kayitli kod addan once gelir; kod yoksa addan bulunur', () => {
  const adToId = { Dere: 'T001', Tepe: 'T002' };
  assert.strictEqual(g.isEmriTarlaId_(E, satir(E, { tarla: 'Eski ad', tarla_id: 'T001' }), adToId), 'T001');
  assert.strictEqual(g.isEmriTarlaId_(E, satir(E, { tarla: 'Tepe' }), adToId), 'T002');
  assert.strictEqual(g.isEmriTarlaId_(E, satir(E, { tarla: 'Yok' }), adToId), '');
});

test('dogrulama: baska tarlanin adi reddedilir, kendi adi (harf farkiyla) kabul edilir', () => {
  const satirlar = [tarla(), tarla({ tarla_id: 'T002', ad: 'Tepe' })];
  assert.strictEqual(g.tarlaDuzenleDogrula_({ tarla_id: 'T001', ad: ' tepe ' }, T, satirlar).hata, 'ad_mevcut');
  assert.strictEqual(g.tarlaDuzenleDogrula_({ tarla_id: 'T001', ad: 'DERE' }, T, satirlar).ok, true);
  assert.strictEqual(g.tarlaDuzenleDogrula_({ tarla_id: 'T009', ad: 'x' }, T, satirlar).hata, 'tarla_bulunamadi');
  assert.strictEqual(g.tarlaDuzenleDogrula_({ tarla_id: 'T001' }, T, satirlar).hata, 'degisiklik_yok');
  assert.strictEqual(g.tarlaDuzenleDogrula_({ tarla_id: 'T001', ad: '  ' }, T, satirlar).hata, 'ad_gerekli');
});

test('ad degisince kaynaktaki eski ad bir kez saklanir', () => {
  const s1 = g.tarlaDuzenleUygula_(T, tarla(), { ad: 'Yeni', halka: null });
  assert.strictEqual(al(T, s1, 'ad'), 'Yeni');
  assert.strictEqual(al(T, s1, 'kaynak_ad'), 'Dere');
  const s2 = g.tarlaDuzenleUygula_(T, s1, { ad: 'Daha yeni', halka: null });
  assert.strictEqual(al(T, s2, 'kaynak_ad'), 'Dere');
  assert.strictEqual(al(T, s2, 'alan_da'), 10);
});

test('sinir degisince alan, merkez ve otomatik yol tarifi yenilenir, satir isaretlenir', () => {
  const d = g.tarlaDuzenleDogrula_({ tarla_id: 'T001', geometri: KARE }, T, [tarla()]);
  const s = g.tarlaDuzenleUygula_(T, tarla(), d);
  assert.ok(al(T, s, 'alan_da') > 9 && al(T, s, 'alan_da') < 10, String(al(T, s, 'alan_da')));
  assert.strictEqual(al(T, s, 'kaynak'), 'sinir');
  assert.ok(al(T, s, 'yol_tarifi_url').endsWith(al(T, s, 'merkez_enlem') + ',' + al(T, s, 'merkez_boylam')));
});

test('elle girilen yol tarifi ve uygulama tarlasinin kaynagi korunur', () => {
  const d = g.tarlaDuzenleDogrula_({ tarla_id: 'T001', geometri: KARE }, T, [tarla()]);
  const s = g.tarlaDuzenleUygula_(T, tarla({ yol_tarifi_url: 'https://maps.app.goo.gl/giris', kaynak: 'uygulama' }), d);
  assert.strictEqual(al(T, s, 'yol_tarifi_url'), 'https://maps.app.goo.gl/giris');
  assert.strictEqual(al(T, s, 'kaynak'), 'uygulama');
});

test('is emirleri: ad hepsinde, alan yalniz acik islerde degisir', () => {
  const is = (durum, kod) => satir(E, { tarla: 'Dere', tarla_id: kod || 'T001', durum, alan_da: 10 });
  const satirlar = [is(''), is('Tamamlandı'), is('İptal'), is('Başlandı'), is('Yapılacak', 'T002')];
  assert.deepStrictEqual(duz(g.isEmriDegisiklikleri_(E, satirlar, 'T001', { ad: 'Yeni', alanDa: 12 })), [
    { sira: 0, ad: 'Yeni', alanDa: 12 }, { sira: 1, ad: 'Yeni' }, { sira: 2, ad: 'Yeni' }, { sira: 3, ad: 'Yeni', alanDa: 12 }
  ]);
  assert.deepStrictEqual(duz(g.isEmriDegisiklikleri_(E, satirlar, 'T001', { ad: 'Dere', alanDa: null })), []);
});

test('ice aktarma: yeniden adlandirilan tarla kaynaktaki adindan eslesir, uygulama tarlasi eslesmeye girmez', () => {
  const veri = [tarla({ ad: 'Yeni ad', kaynak_ad: 'Dere' }), tarla({ tarla_id: 'T109', ad: 'Cizilen', kaynak: 'uygulama' })];
  const harita = g.icAktarEslesmeHaritasi_(veri, T);
  assert.deepStrictEqual(Object.keys(harita), ['Dere']);
  assert.strictEqual(al(T, harita.Dere, 'tarla_id'), 'T001');
});

test('ice aktarma: yeni ad ve duzeltilen sinir korunur; duzeltilmemis sinir kaynaktan gelir', () => {
  const kaynaktan = tarla({ geometri: 'KAYNAK', merkez_enlem: 41, merkez_boylam: 27 });
  const duzeltilmis = g.icAktarDuzeltmeleriKoru_(T, kaynaktan,
    tarla({ ad: 'Yeni ad', kaynak_ad: 'Dere', kaynak: 'sinir', geometri: 'ELLE', merkez_enlem: 40.5, merkez_boylam: 26.7 }));
  assert.deepStrictEqual(['ad', 'kaynak_ad', 'kaynak', 'geometri', 'merkez_enlem', 'merkez_boylam'].map((k) => al(T, duzeltilmis, k)),
    ['Yeni ad', 'Dere', 'sinir', 'ELLE', 40.5, 26.7]);
  const duzeltilmemis = g.icAktarDuzeltmeleriKoru_(T, kaynaktan, tarla({ geometri: 'ESKI' }));
  assert.strictEqual(al(T, duzeltilmemis, 'geometri'), 'KAYNAK');
});
