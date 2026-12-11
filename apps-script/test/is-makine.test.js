// Islerde makine: planlama, sofor secimi, yanitlar ve dekar (sahte Sheet ile).
const test = require('node:test');
const assert = require('node:assert');
const { ortamKur } = require('./sahte-sheet');

const d = (x) => JSON.parse(JSON.stringify(x));
const Y = { rol: 'yonetici', ad: 'Y' };
const A = { rol: 'sofor', ad: 'Ali' };
const B_ = { rol: 'sofor', ad: 'Veli' };
const makine = (id, ad, tur, ek) => Object.assign({ makine_id: id, ad, tur, durum: 'Çalışıyor', aktif: 'Evet', sayac: tur === 'Traktör' ? 'saat' : 'dekar', seri_no: 'GIZLI-SERI', plaka: 'GIZLI-PLAKA', ic_not: 'GIZLI' }, ek);
const MAKINELER = [makine('M001', 'Mavi', 'Traktör'), makine('M002', 'Kırmızı', 'Traktör'), makine('M003', 'Pulluk', 'Ekipman'),
  makine('M004', 'Römork', 'Römork'), makine('M005', 'Satılan', 'Traktör', { durum: 'Satıldı' })];
const IS = (id, ek) => Object.assign({ is_id: id, planlanan_tarih: '2026-01-01', tarla: 'Dere', alan_da: 40, durum: 'Yapılacak' }, ek);

function kur({ isler = [IS('IE-0001', { planli_makineler: 'M001, M002, M003, M004' }), IS('IE-0002')], ek = {} } = {}) {
  const o = ortamKur();
  // Tamamlama sonrasi hava istegi bu testlerde bos doner.
  o.g.Logger = { log() {} };
  o.g.UrlFetchApp = { fetch: () => ({ getResponseCode: () => 500, getContentText: () => '' }) };
  o.sekme('Tarlalar', [{ tarla_id: 'T001', ad: 'Dere', alan_da: 40, aktif: 'Evet' }]);
  o.sekme('Is_Emirleri', isler);
  o.sekme('Is_Turleri', [{ is_turu: 'Sürüm', aktif: 'Evet' }]);
  ['Girdiler', 'Kayitlar', 'Konumlar', 'Ayarlar', 'Servisler', 'Saat_Okumalari', 'Bakim_Planlari', 'Bakim_Kayitlari', 'Is_Makineleri'].forEach((ad) => o.sekme(ad, ek[ad] || []));
  o.sekme('Soforler', [{ ad: 'Ali', aktif: 'Evet' }, { ad: 'Veli', aktif: 'Evet' }]);
  o.sekme('Makineler', MAKINELER);
  let no = 0;
  const yaz = (eylem, params, kimlik) => d(o.g.yaziEylemi_(eylem, Object.assign({ istemci_islem_id: 'i' + (++no) }, params), kimlik));
  const satirlar = () => o.sayfalar.Is_Makineleri.d.slice(1).map((r) => r.slice(0, 4));
  const durum = (kimlik) => d(o.g.eylemDurum_({ baslangic: '2000-01-01', bitis: '2999-01-01' }, kimlik));
  return Object.assign(o, { yaz, satirlar, durum });
}

test('is olustururken makineler yazilir; olmayan, satilmis makine reddedilir', () => {
  const o = kur();
  const p = { planlanan_tarih: '2026-02-01', is_turu: 'Sürüm', tarla_idler: ['T001'] };
  assert.strictEqual(o.yaz('is_olustur', Object.assign({ planli_makineler: ['M005'] }, p), Y).hata, 'makine_gecersiz');
  assert.strictEqual(o.yaz('is_olustur', Object.assign({ planli_makineler: ['M999'] }, p), Y).hata, 'makine_gecersiz');
  assert.strictEqual(o.yaz('is_olustur', Object.assign({ planli_makineler: ['M001', 'M003', 'M001'] }, p), Y).ok, true);
  assert.strictEqual(o.oku('Is_Emirleri', 3, 'planli_makineler'), 'M001, M003');
});

test('is duzenlenince makine listesi degisir ya da bosalir', () => {
  const o = kur();
  assert.strictEqual(o.yaz('is_guncelle', { is_id: 'IE-0002', planli_makineler: ['M002'] }, Y).ok, true);
  assert.strictEqual(o.oku('Is_Emirleri', 2, 'planli_makineler'), 'M002');
  o.yaz('is_guncelle', { is_id: 'IE-0002', planli_makineler: [] }, Y);
  assert.strictEqual(o.oku('Is_Emirleri', 2, 'planli_makineler'), '');
});

test('iki sofor kendi secimini yazar; yeni secim eskisinin yerine gecer', () => {
  const o = kur();
  o.yaz('basla', { is_id: 'IE-0001', traktor_id: 'M001', ekipman_id: 'M003' }, A);
  o.yaz('basla', { is_id: 'IE-0001', traktor_id: 'M002', ekipman_id: 'M004' }, B_);
  assert.deepStrictEqual(o.satirlar(), [['IE-0001', 'Ali', 'M001', 'M003'], ['IE-0001', 'Veli', 'M002', 'M004']]);
  assert.strictEqual(o.yaz('is_makine', { is_id: 'IE-0001', traktor_id: 'M002' }, A).ok, true);
  assert.deepStrictEqual(o.satirlar()[0], ['IE-0001', 'Ali', 'M002', 'M003']);
  assert.strictEqual(o.yaz('is_makine', { is_id: 'IE-0001', traktor_id: 'M003' }, A).hata, 'makine_gecersiz');
  assert.strictEqual(o.yaz('is_makine', { is_id: 'IE-9999', traktor_id: 'M001' }, A).hata, 'is_bulunamadi');
});

test('tek traktor ve tek ekipman planliysa sormadan yazilir', () => {
  const o = kur({ isler: [IS('IE-0001', { planli_makineler: 'M001, M003' })] });
  o.yaz('tamamla', { is_id: 'IE-0001' }, A);
  assert.deepStrictEqual(o.satirlar(), [['IE-0001', 'Ali', 'M001', 'M003']]);
});

test('gecersiz secim isi engellemez; makinesiz iste hicbir sey yazilmaz', () => {
  const o = kur();
  assert.strictEqual(o.yaz('basla', { is_id: 'IE-0001', traktor_id: 'M999' }, A).ok, true);
  assert.strictEqual(o.oku('Is_Emirleri', 1, 'durum'), 'Başlandı');
  assert.strictEqual(o.yaz('tamamla', { is_id: 'IE-0002' }, A).ok, true);
  assert.deepStrictEqual(o.satirlar(), []);
});

test('baskasi tamamladiktan sonra gelen secim yine kaydedilir', () => {
  const o = kur();
  o.yaz('tamamla', { is_id: 'IE-0001', traktor_id: 'M001' }, A);
  assert.strictEqual(o.yaz('basla', { is_id: 'IE-0001', traktor_id: 'M002' }, B_).zatenTamam, true);
  assert.deepStrictEqual(o.satirlar().map((r) => r[1]), ['Ali', 'Veli']);
});

test('yonetici isaretlerken: secilen ya da tek planli makine sofor adina yazilir', () => {
  const o = kur();
  o.yaz('is_isaretle', { is_id: 'IE-0001', durum: 'Tamamlandı', sofor: 'Ali', tarih: '2026-01-05', traktor_id: 'M002', ekipman_id: 'M004' }, Y);
  assert.deepStrictEqual(o.satirlar(), [['IE-0001', 'Ali', 'M002', 'M004']]);
});

test('yanitlar: sofor yalniz kendi secimini ve makine adlarini gorur', () => {
  const o = kur();
  o.yaz('basla', { is_id: 'IE-0001', traktor_id: 'M001', ekipman_id: 'M003' }, A);
  o.yaz('basla', { is_id: 'IE-0001', traktor_id: 'M002' }, B_);
  const s = o.durum(A);
  const is = s.is_emirleri.filter((i) => i.is_id === 'IE-0001')[0];
  assert.deepStrictEqual(is.planli_makineler, ['M001', 'M002', 'M003', 'M004']);
  assert.deepStrictEqual(is.makinem, { traktor_id: 'M001', ekipman_id: 'M003' });
  assert.ok(!('makine_kullanimi' in is));
  assert.deepStrictEqual(s.makineler[0], { makine_id: 'M001', ad: 'Mavi', tur: 'Traktör' });
  assert.deepStrictEqual(s.makineler.map((m) => m.makine_id), ['M001', 'M002', 'M003', 'M004']);
  assert.ok(!JSON.stringify(s).includes('GIZLI'));
  const bos = s.is_emirleri.filter((i) => i.is_id === 'IE-0002')[0];
  assert.ok(!('planli_makineler' in bos) && !('makinem' in bos));

  const yon = o.durum(Y).is_emirleri.filter((i) => i.is_id === 'IE-0001')[0];
  assert.strictEqual(o.durum(Y).makineler.length, 5); // satilan da: gecmis islerde adi gorunsun
  assert.deepStrictEqual(yon.makine_kullanimi, [{ sofor: 'Ali', traktor_id: 'M001', ekipman_id: 'M003' }, { sofor: 'Veli', traktor_id: 'M002', ekipman_id: '' }]);
});

test('makine kullanilmayan kurulumda durum yaniti eskisi gibidir', () => {
  const o = kur({ isler: [IS('IE-0002')] });
  const s = o.durum(A);
  assert.ok(!('makineler' in s));
});

test('is secenekleri yoneticiye secilebilir makineleri verir', () => {
  const o = kur();
  assert.deepStrictEqual(d(o.g.eylemIsSecenekleri_()).makineler.map((m) => [m.makine_id, m.durum]),
    [['M001', 'Çalışıyor'], ['M002', 'Çalışıyor'], ['M003', 'Çalışıyor'], ['M004', 'Çalışıyor']]);
});

test('dekar: tamamlanan isin alani soforlere esit bolunur, geri alinca duser', () => {
  const plan = { plan_id: 'P0001', makine_id: 'M003', bakim_adi: 'Gres', aralik_dekar: 100, onayli: 'Evet', aktif: 'Evet' };
  const o = kur({ isler: [IS('IE-0001', { planli_makineler: 'M001, M002, M003, M004' })], ek: { Bakim_Planlari: [plan] } });
  o.yaz('basla', { is_id: 'IE-0001', traktor_id: 'M001', ekipman_id: 'M003' }, A);
  o.yaz('basla', { is_id: 'IE-0001', traktor_id: 'M002', ekipman_id: 'M004' }, B_);
  const kalan = () => d(o.g.eylemMakineListesi_()).yaklasanlar[0].kalan_dekar;
  assert.strictEqual(kalan(), 100); // henuz tamamlanmadi
  o.yaz('tamamla', { is_id: 'IE-0001' }, A);
  assert.strictEqual(kalan(), 80); // 40 da iki sofore: Pulluk 20
  assert.strictEqual(o.yaz('geri_al', { is_id: 'IE-0001' }, Y).ok, true);
  assert.strictEqual(kalan(), 100);
});

test('yeni sutunun basligi ilk yazmada eklenir', () => {
  const o = kur();
  const sutun = o.B.Is_Emirleri.indexOf('planli_makineler');
  o.sayfalar.Is_Emirleri.d[0][sutun] = '';
  o.yaz('is_guncelle', { is_id: 'IE-0002', planli_makineler: ['M002'] }, Y);
  assert.strictEqual(o.sayfalar.Is_Emirleri.d[0][sutun], 'planli_makineler');
});
