// is_secenekleri: elle tekrarlanan is turu / girdi adinda son satir gecerlidir (kopyayla ayni, 13).
const test = require('node:test');
const assert = require('node:assert');
const { ortamKur } = require('./sahte-sheet');

const d = (x) => JSON.parse(JSON.stringify(x));

function kur({ isTurleri = [], girdiler = [] }) {
  const ortam = ortamKur();
  ortam.sekme('Is_Turleri', isTurleri);
  ortam.sekme('Girdiler', girdiler);
  ['Tarlalar', 'Soforler', 'Ayarlar'].forEach((ad) => ortam.sekme(ad, []));
  return ortam;
}

test('girdi: son satir pasifse listede yok', () => {
  const { g } = kur({ girdiler: [
    { girdi_adi: 'Gübre', birim: 'kg', aktif: 'Evet' },
    { girdi_adi: 'Gübre', birim: 'kg', aktif: 'Hayır' }
  ] });
  assert.deepStrictEqual(d(g.eylemIsSecenekleri_()).girdiler, []);
});

test('girdi ve is turu: tekrar eden adda son satir, son satirin sirasinda', () => {
  const { g } = kur({
    isTurleri: [{ is_turu: 'Çapa', girdi_gerekir: 'Hayır' }, { is_turu: 'Ekim', girdi_gerekir: 'Evet' }, { is_turu: 'Çapa', girdi_gerekir: 'Evet' }],
    girdiler: [{ girdi_adi: 'Gübre', birim: 'kg', aktif: 'Hayır' }, { girdi_adi: 'Tohum', birim: 'kg' },
      { girdi_adi: 'Gübre', birim: 'L', aktif: 'Evet' }]
  });
  const y = d(g.eylemIsSecenekleri_());
  assert.deepStrictEqual(y.is_turleri, [{ is_turu: 'Ekim', girdi_gerekir: true }, { is_turu: 'Çapa', girdi_gerekir: true }]);
  assert.deepStrictEqual(y.girdiler.map((x) => [x.ad, x.birim]), [['Tohum', 'kg'], ['Gübre', 'L']]);
});

test('ad karsilastirmasi birebir: bosluk ve buyuk harf farki ayri kayittir; bos ad yok', () => {
  const { g } = kur({
    isTurleri: [{ is_turu: 'Çapa' }, { is_turu: 'çapa' }, { is_turu: 'Çapa ' }, { is_turu: '' }],
    girdiler: [{ girdi_adi: '' }, { girdi_adi: 'Gübre' }]
  });
  const y = d(g.eylemIsSecenekleri_());
  assert.deepStrictEqual(y.is_turleri.map((t) => t.is_turu), ['Çapa', 'çapa', 'Çapa ']);
  assert.deepStrictEqual(y.girdiler.map((x) => x.ad), ['Gübre']);
});

test('is_olustur dogrulamasi son satira bakar', () => {
  const { g, B } = kur({
    isTurleri: [{ is_turu: 'Çapa', girdi_gerekir: 'Hayır' }, { is_turu: 'Çapa', girdi_gerekir: 'Evet' }],
    girdiler: [{ girdi_adi: 'Gübre', aktif: 'Evet' }, { girdi_adi: 'Gübre', aktif: 'Hayır' }]
  });
  const secenekler = g.isSecenekleriOku_();
  assert.deepStrictEqual(d(secenekler.is_turleri), [{ is_turu: 'Çapa', girdi_gerekir: true }]);
  const y = g.isOlusturDogrula_({ planlanan_tarih: '2030-03-05', is_turu: 'Çapa', girdiler: [{ ad: 'Gübre' }] },
    B.Tarlalar, [], secenekler);
  assert.strictEqual(y.hata, 'girdi_gecersiz');
});
