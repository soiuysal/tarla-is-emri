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
  ['Girdiler', 'Kayitlar', 'Konumlar', 'Ayarlar', 'Servisler', 'Saat_Okumalari', 'Bakim_Planlari', 'Bakim_Kayitlari', 'Is_Makineleri', 'Is_Hizlari'].forEach((ad) => o.sekme(ad, ek[ad] || []));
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
  // Saatleri bugun girilmis: saat sorusu alanlari bu yanitta yok.
  const o = kur({ ek: { Saat_Okumalari: [okuma('M001', 1, 0), okuma('M002', 1, 0)] } });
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

// ---- Saat sorusu (12.5) ----
// Metin olarak: test ortaminin Date nesnesi sahte ortamda Date sayilmaz.
const gunOnce = (n) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10) + 'T12:00:00';
const okuma = (id, saat, gun) => ({ okuma_id: 'O' + (10000 + gun), zaman: gunOnce(gun), makine_id: id, saat, giren: 'Y', kaynak: 'elle' });
const saatKur = (okumalar, planlar = [], { isler, hizlar = HIZLAR, ek = {} } = {}) => kur({
  isler,
  ek: Object.assign({ Saat_Okumalari: okumalar, Bakim_Planlari: planlar, Is_Hizlari: hizlar }, ek)
});
const sorulan = (o, id = 'M001') => o.durum(A).makineler.filter((m) => m.makine_id === id)[0];
const HIZLAR = [
  { is_turu: 'İlaçlama', alt_tur: '', dekar_saat: 35 },
  { is_turu: 'Toprak işleme', alt_tur: '', dekar_saat: 10 },
  { is_turu: 'Toprak işleme', alt_tur: 'Sürme', dekar_saat: '6' }
];
// n gun once biten, M001 ile yapilan isler ve Is_Makineleri satirlari.
const calisma = (liste) => ({
  // Soforun yaniti makine listesini yalniz acik makineli is varken tasir.
  isler: [IS('IE-ACIK', { planli_makineler: 'M001' })].concat(liste.map((x, i) => IS('IE-' + i, Object.assign({ is_turu: 'İlaçlama', durum: 'Tamamlandı', tamamlanma_zamani: gunOnce(x.gun), planli_makineler: 'M001' }, x)))),
  ek: { Is_Makineleri: liste.map((x, i) => ({ is_id: 'IE-' + i, sofor: 'Ali', traktor_id: 'M001' })) }
});
const plan = (saat) => ({ plan_id: 'P0001', makine_id: 'M001', bakim_adi: 'Yag', aralik_saat: saat, onayli: 'Evet', aktif: 'Evet' });

test('saat sorusu: hic okuma yoksa sorulur; is yapilmadiysa 59 gun sorulmaz, 60 gunde sorulur', () => {
  const hic = sorulan(saatKur([]));
  assert.deepStrictEqual([hic.saat_sor, hic.son_saat], [true, null]);
  assert.strictEqual(sorulan(saatKur([okuma('M001', 100, 59)])).saat_sor, undefined);
  const m = sorulan(saatKur([okuma('M001', 100, 60)]));
  assert.deepStrictEqual([m.saat_sor, m.son_saat, m.son_saat_tarihi.length, m.bakima_kalan_saat], [true, 100, 10, undefined]);
});

test('saat sorusu: son okumadan beri yapilan isin tahmini saati 50 olunca sorulur', () => {
  const okumalar = [okuma('M001', 100, 10)];
  // 1715 da ilaclama = 49 saat; 1750 da = 50 saat.
  assert.strictEqual(sorulan(saatKur(okumalar, [], calisma([{ gun: 3, alan_da: 1715 }]))).saat_sor, undefined);
  assert.strictEqual(sorulan(saatKur(okumalar, [], calisma([{ gun: 3, alan_da: 1750 }]))).saat_sor, true);
});

test('tahmin: alt turun hizi kullanilir, okumadan onceki ve hizi bilinmeyen is sayilmaz', () => {
  const okumalar = [okuma('M001', 100, 10)];
  // 300 da surme = 50 saat (varsayilan 10 da/saat olsaydi 30 saat ederdi).
  const surme = { gun: 3, alan_da: 300, is_turu: 'Toprak işleme', alt_tur: 'sürme' };
  assert.strictEqual(sorulan(saatKur(okumalar, [], calisma([surme]))).saat_sor, true);
  assert.strictEqual(sorulan(saatKur(okumalar, [], calisma([Object.assign({}, surme, { gun: 11 })]))).saat_sor, undefined);
  assert.strictEqual(sorulan(saatKur(okumalar, [], calisma([Object.assign({}, surme, { is_turu: 'Bilinmeyen' })]))).saat_sor, undefined);
});

test('saat sorusu: bakima tahmini 20 saat kalinca, en erken 7 gunde bir sorulur', () => {
  // 100'de ilk okuma, 400 saatlik bakim -> 500'de. Son okuma 470; 350 da = 10 saat -> tahmini 20 saat kaldi.
  const okumalar = (gun) => [okuma('M001', 100, 30), okuma('M001', 470, gun)];
  const is = (alan) => calisma([{ gun: 1, alan_da: alan }]);
  assert.strictEqual(sorulan(saatKur(okumalar(6), [plan(400)], is(350))).saat_sor, undefined);
  assert.strictEqual(sorulan(saatKur(okumalar(7), [plan(400)], is(315))).saat_sor, undefined);
  const m = sorulan(saatKur(okumalar(7), [plan(400)], is(350)));
  assert.deepStrictEqual([m.saat_sor, m.bakima_kalan_saat], [true, 20]);
});

test('saat sorusu: gresleme gibi kisa aralikli bakim sordurmaz', () => {
  const o = saatKur([okuma('M001', 100, 30), okuma('M001', 149, 8)], [plan(50)]);
  assert.strictEqual(sorulan(o).saat_sor, undefined);
});

test('yonetici makine listesinde ve kartinda tahmini saati gorur', () => {
  const o = saatKur([okuma('M001', 100, 10)], [], calisma([{ gun: 3, alan_da: 350 }]));
  const liste = d(o.g.eylemMakineListesi_()).makineler;
  assert.deepStrictEqual([liste[0].son_saat, liste[0].tahmini_saat], [100, 110]);
  assert.strictEqual(liste[1].tahmini_saat, null);
  assert.strictEqual(d(o.g.eylemMakineDetay_({ makine_id: 'M001' })).tahmini_saat, 110);
});

test('saat sorusu yalniz saat sayacli traktore ve yalniz sofore gider', () => {
  const o = saatKur([]);
  assert.strictEqual(sorulan(o, 'M003').saat_sor, undefined);
  assert.ok(o.durum(Y).makineler.every((m) => !('saat_sor' in m)));
});

test('sofor saat girer: okuma yazilir, soru kapanir, kucuk ve olagan disi sayi reddedilir', () => {
  const o = saatKur([okuma('M001', 100, 8)]);
  assert.strictEqual(o.yaz('saat_gir', { makine_id: 'M001', saat: '90' }, A).hata, 'saat_kucuk');
  assert.strictEqual(o.yaz('saat_gir', { makine_id: 'M001', saat: '900' }, A).hata, 'saat_sicrama');
  assert.strictEqual(o.yaz('saat_gir', { makine_id: 'M003', saat: '5' }, A).hata, 'sayac_yok');
  assert.strictEqual(o.yaz('saat_gir', { makine_id: 'M005', saat: '5' }, A).hata, 'makine_bulunamadi');
  assert.strictEqual(o.yaz('saat_gir', { makine_id: 'M001', saat: '112,5' }, A).ok, true);
  const satir = o.sayfalar.Saat_Okumalari.d[2];
  const al = (ad) => satir[o.B.Saat_Okumalari.indexOf(ad)];
  assert.deepStrictEqual([al('makine_id'), al('saat'), al('giren'), al('kaynak')], ['M001', 112.5, 'Ali', 'soru']);
  assert.strictEqual(sorulan(o).saat_sor, undefined);
  assert.strictEqual(o.g.eylemTablosu_().saat_gir.yontem, 'POST');
  assert.deepStrictEqual(d(o.g.eylemTablosu_().saat_gir.roller), ['sofor']);
});
