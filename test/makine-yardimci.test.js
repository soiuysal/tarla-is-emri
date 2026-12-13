const test = require('node:test');
const assert = require('node:assert');
const Y = require('../web/js/makineler/makine-yardimci.js');

test('gruplar: sira, siralama, satilan ve pasif', () => {
  const g = Y.gruplar([
    { ad: 'Çapa', tur: 'Ekipman', aktif: 'Evet' }, { ad: 'Zetor', tur: 'Traktör' }, { ad: 'Ada', tur: 'Traktör' },
    { ad: 'Eski', tur: 'Traktör', durum: 'Satıldı' }, { ad: 'Yok', tur: 'Römork', aktif: 'Hayır' }
  ]);
  assert.deepStrictEqual(g.map((x) => x.baslik), ['Traktörler', 'Ekipmanlar', 'Satılanlar']);
  assert.deepStrictEqual(g[0].makineler.map((m) => m.ad), ['Ada', 'Zetor']);
});

test('durumEtiketi', () => {
  assert.deepStrictEqual(Y.durumEtiketi('Arızalı'), { metin: 'Arızalı', sinif: 'renk-yapilacak' });
  assert.strictEqual(Y.durumEtiketi('Çalışıyor').sinif, 'renk-tamam');
  assert.strictEqual(Y.durumEtiketi('Serviste').sinif, 'renk-devam');
  assert.strictEqual(Y.durumEtiketi('Satıldı').sinif, 'renk-soluk');
});

test('saatStr', () => {
  assert.strictEqual(Y.saatStr(null), 'Saat girilmemiş');
  assert.strictEqual(Y.saatStr(1250.5), '1.250,5 sa');
  assert.strictEqual(Y.saatStr(980), '980 sa');
});

test('planAraligiStr', () => {
  assert.strictEqual(Y.planAraligiStr({ aralik_saat: 250, aralik_ay: 12, ilk_saat: 50 }), 'Her 250 saatte veya her 12 ayda (ilk: 50 saat)');
  assert.strictEqual(Y.planAraligiStr({ aralik_dekar: 500 }), 'Her 500 dekarda');
});

test('kitapcikUrl ve hataMetni', () => {
  assert.strictEqual(Y.kitapcikUrl(''), '');
  assert.strictEqual(Y.kitapcikUrl('abc'), 'https://drive.google.com/file/d/abc/view');
  assert.strictEqual(Y.hataMetni('ad_mevcut'), 'Bu adla bir kayıt zaten var.');
  assert.strictEqual(Y.hataMetni('sunucu_hatasi'), 'Kaydedilemedi. İnternet bağlantını kontrol edip tekrar dene.');
});

test('kalanStr: dekar', () => {
  assert.strictEqual(Y.kalanStr({ tur: 'bakim', kalan_saat: null, kalan_gun: null, kalan_dekar: 20 }), '20 dekar kaldı');
  assert.strictEqual(Y.kalanStr({ tur: 'bakim', kalan_saat: null, kalan_gun: 3, kalan_dekar: -280 }), '280 dekar geçti · 3 gün kaldı');
  assert.strictEqual(Y.kalanStr({ tur: 'bakim', kalan_dekar: 0 }), 'dekarı doldu');
});

test('tahminStr: tam sayiya yuvarlanir, tahmin yoksa bos', () => {
  assert.strictEqual(Y.tahminStr(1268.4), 'tahmini ~1.268 sa');
  assert.strictEqual(Y.tahminStr(null), '');
  assert.strictEqual(Y.tahminStr(undefined), '');
});
