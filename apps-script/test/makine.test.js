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

const d = (x) => JSON.parse(JSON.stringify(x));
const YON = { rol: 'yonetici', ad: 'Y' };

function kur(ek = {}) {
  const ortam = ortamKur();
  ortam.sekme('Kayitlar', []);
  ortam.sekme('Ayarlar', []);
  SEKMELER.forEach((ad) => ortam.sekme(ad, ek[ad] || []));
  return ortam;
}

test('ilk acilista sekmeler olusur', () => {
  const { g, sayfalar } = ortamKur();
  const y = d(g.eylemMakineListesi_());
  assert.strictEqual(y.ok, true);
  assert.deepStrictEqual(y.makineler, []);
  assert.deepStrictEqual(y.servisler, []);
  assert.ok(y.ekipman_turleri.includes('Mibzer'));
  SEKMELER.forEach((ad) => assert.ok(sayfalar[ad], ad));
});

const TRAKTOR = { makine_id: 'M001', ad: 'Mavi', tur: 'Traktör', sayac: 'saat', durum: 'Çalışıyor', aktif: 'Evet' };

test('liste son gecerli saati verir', () => {
  const { g } = kur({
    Makineler: [TRAKTOR],
    Servisler: [{ servis_id: 'S001', ad: 'Usta A', tur: 'Usta', telefon: "'0500 000", sofor_gorebilir: 'Evet' }],
    Saat_Okumalari: [
      { okuma_id: 'O00001', zaman: '2026-11-01T10:00:00', makine_id: 'M001', saat: 1000 },
      { okuma_id: 'O00002', zaman: '2026-12-01T10:00:00', makine_id: 'M001', saat: 9999, gecersiz: 'Evet' }
    ]
  });
  const y = d(g.eylemMakineListesi_());
  assert.strictEqual(y.makineler[0].son_saat, 1000);
  assert.strictEqual(y.makineler[0].son_saat_tarihi, '2026-11-01');
  assert.strictEqual(y.servisler[0].telefon, '0500 000');
  assert.strictEqual(y.makineler[0].ic_not, undefined);
});

test('detay: kayitlar yeniden eskiye, bulunamayan makine', () => {
  const { g } = kur({
    Makineler: [TRAKTOR],
    Bakim_Kayitlari: [
      { kayit_id: 'B0001', makine_id: 'M001', tarih: '2026-01-01', yapilanlar: 'eski' },
      { kayit_id: 'B0002', makine_id: 'M001', tarih: '2026-06-01', plan_idler: 'P0001,P0002', gecersiz: 'Evet' },
      { kayit_id: 'B0003', makine_id: 'M002', tarih: '2026-07-01' }
    ]
  });
  const y = d(g.eylemMakineDetay_({ makine_id: 'M001' }));
  assert.strictEqual(y.makine.ad, 'Mavi');
  assert.deepStrictEqual(y.kayitlar.map((k) => k.kayit_id), ['B0002', 'B0001']);
  assert.deepStrictEqual(y.kayitlar[0].plan_idler, ['P0001', 'P0002']);
  assert.strictEqual(y.kayitlar[0].gecersiz, true);
  assert.strictEqual(g.eylemMakineDetay_({ makine_id: 'M009' }).hata, 'makine_bulunamadi');
});

test('makine okuma eylemleri yalniz yonetici', () => {
  const { g } = ortamKur();
  assert.deepStrictEqual(d(g.eylemTablosu_().makine_listesi.roller), ['yonetici']);
  assert.deepStrictEqual(d(g.eylemTablosu_().makine_detay.roller), ['yonetici']);
});

let sayac = 0;
const yaz = (g, eylem, params) => d(g.yaziEylemi_(eylem, Object.assign({ istemci_islem_id: 'i' + (++sayac) }, params), YON));

test('makine_kaydet yeni makine', () => {
  const { g, sayfalar, oku } = kur();
  const y = yaz(g, 'makine_kaydet', { ad: 'Mavi', tur: 'Traktör' });
  assert.deepStrictEqual(y, { ok: true, makine_id: 'M001' });
  assert.strictEqual(oku('Makineler', 1, 'sayac'), 'saat');
  assert.strictEqual(sayfalar.Saat_Okumalari.d.length, 1);
  assert.strictEqual(oku('Kayitlar', 1, 'eylem'), 'makine_ekle');
});

test('makine_kaydet ayni islem iki kez', () => {
  const { g, sayfalar } = kur();
  const p = { ad: 'Mavi', tur: 'Traktör', istemci_islem_id: 'ayni' };
  g.yaziEylemi_('makine_kaydet', p, YON);
  assert.strictEqual(g.yaziEylemi_('makine_kaydet', p, YON).tekrar, true);
  assert.strictEqual(sayfalar.Makineler.d.length, 2);
});

test('makine_kaydet guncelleme', () => {
  const { g, oku } = kur({ Makineler: [TRAKTOR, { makine_id: 'M002', ad: 'Kirmizi', tur: 'Traktör' }] });
  const y = yaz(g, 'makine_kaydet', { makine_id: 'M001', ad: 'Mavi', tur: 'Traktör', durum: 'Serviste' });
  assert.strictEqual(y.makine_id, 'M001');
  assert.strictEqual(oku('Makineler', 1, 'durum'), 'Serviste');
  assert.strictEqual(oku('Makineler', 2, 'ad'), 'Kirmizi');
  assert.strictEqual(oku('Kayitlar', 1, 'eylem'), 'makine_guncelle');
  assert.strictEqual(yaz(g, 'makine_kaydet', { makine_id: 'M009', ad: 'X', tur: 'Traktör' }).hata, 'makine_bulunamadi');
});

test('makine_kaydet ilk saat; gecersiz saatte makine de yazilmaz', () => {
  const { g, sayfalar, oku } = kur();
  assert.strictEqual(yaz(g, 'makine_kaydet', { ad: 'A', tur: 'Traktör', ilk_saat: '1.250' }).hata, 'saat_gecersiz');
  assert.strictEqual(sayfalar.Makineler.d.length, 1);
  yaz(g, 'makine_kaydet', { ad: 'A', tur: 'Traktör', ilk_saat: '1200' });
  assert.strictEqual(oku('Saat_Okumalari', 1, 'saat'), 1200);
  assert.strictEqual(oku('Saat_Okumalari', 1, 'makine_id'), 'M001');
});

test('servis_kaydet ekler ve gunceller', () => {
  const { g, sayfalar, oku } = kur();
  assert.strictEqual(yaz(g, 'servis_kaydet', { ad: 'Usta A', tur: 'Usta' }).servis_id, 'S001');
  yaz(g, 'servis_kaydet', { servis_id: 'S001', ad: 'Usta A', tur: 'Usta', sofor_gorebilir: 'Evet' });
  assert.strictEqual(sayfalar.Servisler.d.length, 2);
  assert.strictEqual(oku('Servisler', 1, 'sofor_gorebilir'), 'Evet');
});

test('saat_ekle kucuk ve sicrama', () => {
  const { g, sayfalar } = kur({
    Makineler: [TRAKTOR],
    Saat_Okumalari: [{ okuma_id: 'O00001', zaman: new Date(), makine_id: 'M001', saat: 1000 }]
  });
  assert.strictEqual(yaz(g, 'saat_ekle', { makine_id: 'M001', saat: '999' }).hata, 'saat_kucuk');
  assert.strictEqual(yaz(g, 'saat_ekle', { makine_id: 'M001', saat: '1100' }).hata, 'saat_sicrama');
  assert.strictEqual(yaz(g, 'saat_ekle', { makine_id: 'M001', saat: '1100', emin: true }).okuma_id, 'O00002');
  assert.strictEqual(sayfalar.Saat_Okumalari.d.length, 3);
});

test('saat_ekle sayaci olmayan makine', () => {
  const { g } = kur({ Makineler: [{ makine_id: 'M001', ad: 'Pulluk', tur: 'Ekipman', sayac: 'dekar' }] });
  assert.strictEqual(yaz(g, 'saat_ekle', { makine_id: 'M001', saat: '1' }).hata, 'sayac_yok');
  assert.strictEqual(yaz(g, 'saat_ekle', { makine_id: 'M009', saat: '1' }).hata, 'makine_bulunamadi');
});

test('saat_gecersiz onceki okumaya doner', () => {
  const { g } = kur({
    Makineler: [TRAKTOR],
    Saat_Okumalari: [
      { okuma_id: 'O00001', zaman: '2026-11-01T10:00:00', makine_id: 'M001', saat: 1000 },
      { okuma_id: 'O00002', zaman: '2026-12-01T10:00:00', makine_id: 'M001', saat: 5000 }
    ]
  });
  assert.strictEqual(yaz(g, 'saat_gecersiz', { okuma_id: 'O00002' }).ok, true);
  assert.strictEqual(g.eylemMakineListesi_().makineler[0].son_saat, 1000);
  assert.strictEqual(yaz(g, 'saat_gecersiz', { okuma_id: 'O9' }).hata, 'okuma_bulunamadi');
});

test('makine yazma eylemleri yalniz yonetici ve POST', () => {
  const { g } = ortamKur();
  ['makine_kaydet', 'servis_kaydet', 'saat_ekle', 'saat_gecersiz'].forEach((e) => {
    assert.deepStrictEqual(d(g.eylemTablosu_()[e].roller), ['yonetici'], e);
    assert.strictEqual(g.eylemTablosu_()[e].yontem, 'POST', e);
  });
});

test('plan ekle ve onayla', () => {
  const { g, oku } = kur({
    Makineler: [TRAKTOR],
    Bakim_Planlari: [{ plan_id: 'P0007', makine_id: 'M001', bakim_adi: 'Kitapcik maddesi', aralik_saat: 500, onayli: 'Hayır', aktif: 'Evet' }]
  });
  assert.strictEqual(yaz(g, 'bakim_plani_kaydet', { makine_id: 'M001', bakim_adi: 'Motor yağı', aralik_saat: '250' }).plan_id, 'P0008');
  assert.strictEqual(oku('Bakim_Planlari', 2, 'onayli'), 'Evet');
  assert.strictEqual(yaz(g, 'bakim_plani_kaydet', { plan_id: 'P0007', onayla: true }).ok, true);
  assert.strictEqual(oku('Bakim_Planlari', 1, 'onayli'), 'Evet');
  assert.strictEqual(oku('Bakim_Planlari', 1, 'bakim_adi'), 'Kitapcik maddesi');
});

test('plan guncellemede makine degistirilemez, onaysiz kalir', () => {
  const { g, oku } = kur({
    Makineler: [TRAKTOR, { makine_id: 'M002', ad: 'B', tur: 'Traktör', sayac: 'saat' }],
    Bakim_Planlari: [{ plan_id: 'P0001', makine_id: 'M001', bakim_adi: 'x', aralik_saat: 100, onayli: 'Hayır', aktif: 'Evet' }]
  });
  assert.strictEqual(yaz(g, 'bakim_plani_kaydet', { plan_id: 'P0001', makine_id: 'M002', bakim_adi: 'x', aralik_saat: '100' }).hata, 'makine_degisemez');
  assert.strictEqual(yaz(g, 'bakim_plani_kaydet', { plan_id: 'P0001', makine_id: 'M001', bakim_adi: 'y', aralik_saat: '100' }).ok, true);
  assert.strictEqual(oku('Bakim_Planlari', 1, 'onayli'), 'Hayır');
  assert.strictEqual(yaz(g, 'bakim_plani_kaydet', { plan_id: 'P0009', onayla: true }).hata, 'plan_bulunamadi');
});

test('bakim kaydi saat okumasi da ekler', () => {
  const { g, sayfalar, oku } = kur({
    Makineler: [TRAKTOR],
    Saat_Okumalari: [{ okuma_id: 'O00001', zaman: '2026-01-01T10:00:00', makine_id: 'M001', saat: 1000 }]
  });
  const y = yaz(g, 'bakim_kaydi_ekle', { makine_id: 'M001', tarih: '2026-02-05', saat: '1250', yapilanlar: 'yağ' });
  assert.strictEqual(y.kayit_id, 'B0001');
  assert.strictEqual(oku('Saat_Okumalari', 2, 'saat'), 1250);
  assert.strictEqual(oku('Saat_Okumalari', 2, 'kaynak'), 'bakim');
  yaz(g, 'bakim_kaydi_ekle', { makine_id: 'M001', tarih: '2026-01-06', saat: '900', yapilanlar: 'eski kayıt' });
  assert.strictEqual(sayfalar.Saat_Okumalari.d.length, 3);
  assert.strictEqual(oku('Bakim_Kayitlari', 2, 'saat'), 900);
});

test('bakim kaydi onaysiz plan ve gecersiz sayma', () => {
  const { g } = kur({
    Makineler: [TRAKTOR],
    Bakim_Planlari: [{ plan_id: 'P0001', makine_id: 'M001', bakim_adi: 'x', aralik_saat: 100, onayli: 'Hayır' }]
  });
  const p = { makine_id: 'M001', tarih: '2026-01-05' };
  assert.strictEqual(yaz(g, 'bakim_kaydi_ekle', Object.assign({ plan_idler: ['P0001'] }, p)).hata, 'plan_gecersiz');
  yaz(g, 'bakim_kaydi_ekle', Object.assign({ yapilanlar: 'a' }, p));
  assert.strictEqual(yaz(g, 'bakim_kaydi_gecersiz', { kayit_id: 'B0001' }).ok, true);
  assert.strictEqual(g.eylemMakineDetay_({ makine_id: 'M001' }).kayitlar[0].gecersiz, true);
  assert.strictEqual(yaz(g, 'bakim_kaydi_gecersiz', { kayit_id: 'B9' }).hata, 'kayit_bulunamadi');
});

test('bakim eylemleri POST; sofor yalniz kayit ekler', () => {
  const { g } = ortamKur();
  ['bakim_plani_kaydet', 'bakim_kaydi_ekle', 'bakim_kaydi_gecersiz'].forEach((e) => {
    assert.deepStrictEqual(d(g.eylemTablosu_()[e].roller), e === 'bakim_kaydi_ekle' ? ['sofor', 'yonetici'] : ['yonetici'], e);
    assert.strictEqual(g.eylemTablosu_()[e].yontem, 'POST', e);
  });
});

const OKUMA = { okuma_id: 'O00001', zaman: '2026-03-01T10:00:00', makine_id: 'M001', saat: 1000 };

test('bakim kaydindaki saat bakim tarihiyle okunur, bugunle degil', () => {
  const { g } = kur({ Makineler: [TRAKTOR] });
  yaz(g, 'bakim_kaydi_ekle', { makine_id: 'M001', tarih: '2026-06-10', saat: '1250', yapilanlar: 'x' });
  assert.strictEqual(g.eylemMakineListesi_().makineler[0].son_saat_tarihi, '2026-06-10');
});

test('son okumadan eski tarihli bakim kaydi sayaci degistirmez', () => {
  const { g, sayfalar } = kur({ Makineler: [TRAKTOR], Saat_Okumalari: [OKUMA] });
  yaz(g, 'bakim_kaydi_ekle', { makine_id: 'M001', tarih: '2026-02-01', saat: '1500', yapilanlar: 'x' });
  assert.strictEqual(sayfalar.Saat_Okumalari.d.length, 2);
});

test('bakim kaydinda saat sicramasi onay ister, onaysiz hicbir sey yazilmaz', () => {
  const { g, sayfalar } = kur({ Makineler: [TRAKTOR], Saat_Okumalari: [OKUMA] });
  const p = { makine_id: 'M001', tarih: '2026-03-02', saat: '12500', yapilanlar: 'x' };
  assert.strictEqual(yaz(g, 'bakim_kaydi_ekle', p).hata, 'saat_sicrama');
  assert.strictEqual(sayfalar.Bakim_Kayitlari.d.length, 1);
  assert.strictEqual(sayfalar.Saat_Okumalari.d.length, 2);
  assert.strictEqual(yaz(g, 'bakim_kaydi_ekle', Object.assign({ emin: true }, p)).ok, true);
  assert.strictEqual(g.eylemMakineListesi_().makineler[0].son_saat, 12500);
});

test('bakim kaydi gecersiz sayilinca ekledigi saat de geri alinir', () => {
  const { g } = kur({ Makineler: [TRAKTOR], Saat_Okumalari: [OKUMA] });
  const y = yaz(g, 'bakim_kaydi_ekle', { makine_id: 'M001', tarih: '2026-03-20', saat: '1200', yapilanlar: 'x' });
  assert.strictEqual(g.eylemMakineListesi_().makineler[0].son_saat, 1200);
  yaz(g, 'bakim_kaydi_gecersiz', { kayit_id: y.kayit_id });
  assert.strictEqual(g.eylemMakineListesi_().makineler[0].son_saat, 1000);
});

test('serbest metin hucreleri yazmadan once duz metin bicimine alinir', () => {
  const { g, B, sayfalar, oku } = kur();
  const bicim = (sekme, satir, k) => sayfalar[sekme].bicimler[satir + ':' + (B[sekme].indexOf(k) + 1)];
  yaz(g, 'makine_kaydet', { ad: 'A', tur: 'Traktör', seri_no: '00123456', model: '5.90', parca_kodlari: '3-1' });
  ['ad', 'marka', 'model', 'seri_no', 'plaka', 'parca_kodlari', 'ic_not'].forEach((k) =>
    assert.strictEqual(bicim('Makineler', 2, k), '@', k));
  assert.strictEqual(oku('Makineler', 1, 'seri_no'), '00123456');
  yaz(g, 'makine_kaydet', { makine_id: 'M001', ad: 'A', tur: 'Traktör', seri_no: '007' });
  assert.strictEqual(oku('Makineler', 1, 'seri_no'), '007');
  yaz(g, 'servis_kaydet', { ad: '1/2', tur: 'Usta', telefon: '0500 000 00 00' });
  assert.strictEqual(bicim('Servisler', 2, 'ad'), '@');
  assert.strictEqual(bicim('Servisler', 2, 'telefon'), '@');
  yaz(g, 'bakim_kaydi_ekle', { makine_id: 'M001', tarih: '2026-03-02', yapilanlar: '3-1' });
  assert.strictEqual(bicim('Bakim_Kayitlari', 2, 'yapilanlar'), '@');
});

const FOTO = 'data:image/jpeg;base64,AAAA';

test('makine fotografi kaydedilir, listede doner, duzenlemede korunur, silinebilir', () => {
  const { g } = kur({ Makineler: [TRAKTOR] });
  assert.strictEqual(yaz(g, 'makine_foto', { makine_id: 'M001', foto: FOTO }).ok, true);
  assert.strictEqual(g.eylemMakineListesi_().makineler[0].foto, FOTO);
  yaz(g, 'makine_kaydet', { makine_id: 'M001', ad: 'Mavi', tur: 'Traktör' });
  assert.strictEqual(g.eylemMakineListesi_().makineler[0].foto, FOTO);
  yaz(g, 'makine_foto', { makine_id: 'M001', foto: '' });
  assert.strictEqual(g.eylemMakineListesi_().makineler[0].foto, '');
});

test('makine fotografi: bozuk ya da buyuk veri, olmayan makine reddedilir', () => {
  const { g } = kur({ Makineler: [TRAKTOR] });
  assert.strictEqual(yaz(g, 'makine_foto', { makine_id: 'M001', foto: 'https://x/a.jpg' }).hata, 'foto_gecersiz');
  assert.strictEqual(yaz(g, 'makine_foto', { makine_id: 'M001', foto: FOTO + 'A'.repeat(40000) }).hata, 'foto_gecersiz');
  assert.strictEqual(yaz(g, 'makine_foto', { makine_id: 'M009', foto: FOTO }).hata, 'makine_bulunamadi');
});

// Drive: klasor adla bulunur ya da olusur, dosya icine yazilir.
function sahteDrive(g) {
  const dosyalar = [], klasorler = [];
  const klasor = (ad) => ({
    ad,
    getFoldersByName: (n) => {
      const bulunan = klasorler.filter((k) => k.ad === n);
      return { hasNext: () => bulunan.length > 0, next: () => bulunan[0] };
    },
    createFolder: (n) => { const k = klasor(n); klasorler.push(k); return k; },
    createFile: (blob) => {
      dosyalar.push(Object.assign({ klasor: ad }, blob));
      return { getId: () => 'dosya-' + dosyalar.length };
    }
  });
  g.DriveApp = { getFolderById: (id) => klasor(id), getRootFolder: () => klasor('kok') };
  g.PropertiesService = { getScriptProperties: () => ({ getProperty: (k) => (k === 'TARIM_KLASOR_ID' ? 'tarim' : null) }) };
  g.Utilities.base64Decode = (s) => Buffer.from(s, 'base64');
  g.Utilities.newBlob = (veri, tip, ad) => ({ boy: veri.length, tip, ad });
  return { dosyalar, klasorler };
}

test('ruhsat Drive klasorune yazilir, kimligi kartta durur, veri gunluge girmez', () => {
  const { g, sayfalar } = kur({ Makineler: [TRAKTOR] });
  const drive = sahteDrive(g);
  const pdf = 'data:application/pdf;base64,JVBERg==';
  assert.strictEqual(yaz(g, 'makine_ruhsat', { makine_id: 'M001', dosya: pdf }).ok, true);
  assert.deepStrictEqual(drive.klasorler.map((k) => k.ad), ['Makine Ruhsatları']);
  assert.deepStrictEqual(d(drive.dosyalar), [{ klasor: 'Makine Ruhsatları', boy: 4, tip: 'application/pdf', ad: 'Ruhsat M001 Mavi.pdf' }]);
  assert.strictEqual(g.eylemMakineDetay_({ makine_id: 'M001' }).makine.ruhsat_dosya_id, 'dosya-1');
  assert.ok(!JSON.stringify(sayfalar.Kayitlar.d).includes('JVBERg'));
  yaz(g, 'makine_ruhsat', { makine_id: 'M001', dosya: 'data:image/jpeg;base64,AAAA' });
  assert.strictEqual(drive.klasorler.length, 1);
  assert.strictEqual(drive.dosyalar[1].ad, 'Ruhsat M001 Mavi.jpg');
  yaz(g, 'makine_ruhsat', { makine_id: 'M001', dosya: '' });
  assert.strictEqual(g.eylemMakineDetay_({ makine_id: 'M001' }).makine.ruhsat_dosya_id, '');
});

test('ruhsat: baska dosya turu ve cok buyuk dosya reddedilir, Drive a yazilmaz', () => {
  const { g } = kur({ Makineler: [TRAKTOR] });
  const drive = sahteDrive(g);
  assert.strictEqual(yaz(g, 'makine_ruhsat', { makine_id: 'M001', dosya: 'data:text/html;base64,AAAA' }).hata, 'dosya_gecersiz');
  const buyuk = 'data:application/pdf;base64,' + 'A'.repeat(7100000);
  assert.strictEqual(yaz(g, 'makine_ruhsat', { makine_id: 'M001', dosya: buyuk }).hata, 'dosya_buyuk');
  assert.strictEqual(drive.dosyalar.length, 0);
});

test('foto ve ruhsat yalniz yoneticiye acik', () => {
  const { g } = kur();
  ['makine_foto', 'makine_ruhsat'].forEach((e) => {
    assert.deepStrictEqual(d(g.eylemTablosu_()[e].roller), ['yonetici'], e);
    assert.strictEqual(g.eylemTablosu_()[e].yontem, 'POST', e);
  });
});

test('kilavuz: birden fazla dosya Drive klasorune yazilir, kartta listelenir, kaldirilir', () => {
  const { g, sayfalar } = kur({ Makineler: [TRAKTOR] });
  const drive = sahteDrive(g);
  const pdf = 'data:application/pdf;base64,JVBERg==';
  const liste = () => d(g.eylemMakineDetay_({ makine_id: 'M001' }).kilavuzlar);
  assert.strictEqual(yaz(g, 'makine_kilavuz', { makine_id: 'M001', dosya: pdf, dosya_adi: 'Bakim kitabi.pdf' }).ok, true);
  assert.strictEqual(yaz(g, 'makine_kilavuz', { makine_id: 'M001', dosya: 'data:image/jpeg;base64,AAAA', dosya_adi: '=sayfa' }).ok, true);
  assert.deepStrictEqual(drive.klasorler.map((k) => k.ad), ['Makine Kılavuzları']);
  assert.strictEqual(drive.dosyalar[0].ad, 'Kilavuz M001 Mavi - Bakim kitabi.pdf');
  assert.deepStrictEqual(liste().map((k) => [k.belge_id, k.dosya_id]), [['B0001', 'dosya-1'], ['B0002', 'dosya-2']]);
  assert.strictEqual(liste()[0].ad, 'Bakim kitabi');
  assert.strictEqual(sayfalar.Makine_Belgeleri.d[2][2], "'=sayfa");
  assert.strictEqual(liste()[1].ad, '=sayfa');
  assert.ok(!JSON.stringify(sayfalar.Kayitlar.d).includes('JVBERg'));
  assert.strictEqual(yaz(g, 'makine_kilavuz', { makine_id: 'M001', belge_id: 'B0001' }).ok, true);
  assert.deepStrictEqual(liste().map((k) => k.belge_id), ['B0002']);
  assert.strictEqual(yaz(g, 'makine_kilavuz', { makine_id: 'M001', belge_id: 'B0009' }).hata, 'belge_bulunamadi');
});

test('kilavuz: baska tur, cok buyuk dosya ve olmayan makine reddedilir; yalniz yonetici', () => {
  const { g } = kur({ Makineler: [TRAKTOR] });
  const drive = sahteDrive(g);
  const ekle = (p) => yaz(g, 'makine_kilavuz', Object.assign({ makine_id: 'M001', dosya_adi: 'a.pdf' }, p)).hata;
  assert.strictEqual(ekle({ dosya: 'data:text/html;base64,AAAA' }), 'dosya_gecersiz');
  assert.strictEqual(ekle({ dosya: 'data:application/pdf;base64,' + 'A'.repeat(28000000) }), 'dosya_buyuk');
  assert.strictEqual(ekle({ makine_id: 'M009', dosya: 'data:application/pdf;base64,AAAA' }), 'makine_bulunamadi');
  assert.strictEqual(drive.dosyalar.length, 0);
  assert.deepStrictEqual(d(g.eylemTablosu_().makine_kilavuz.roller), ['yonetici']);
  assert.strictEqual(g.eylemTablosu_().makine_kilavuz.yontem, 'POST');
});

test('servis irtibat kisileri kaydedilir ve listede dizi olarak doner', () => {
  const { g, oku } = kur();
  const r = yaz(g, 'servis_kaydet', {
    ad: 'Bayi', tur: 'Bayi servisi', telefon: '0212 000 00 00',
    kisiler: [{ ad: 'Ali Usta', telefon: '0500 000 00 00', rol: 'Servis müdürü' }, { ad: 'Veli', telefon: '0501 000 00 00', rol: '' }]
  });
  assert.strictEqual(r.ok, true);
  assert.strictEqual(oku('Servisler', 1, 'kisiler'), 'Ali Usta|0500 000 00 00|Servis müdürü\nVeli|0501 000 00 00|');
  const y = d(g.eylemMakineListesi_());
  assert.deepStrictEqual(JSON.parse(JSON.stringify(y.servisler[0].kisiler)), [
    { ad: 'Ali Usta', telefon: '0500 000 00 00', rol: 'Servis müdürü' },
    { ad: 'Veli', telefon: '0501 000 00 00', rol: '' }
  ]);
});

test('servis irtibat kisisi: ad sart, telefon gecerli, ayirici karakter temizlenir, en cok 10', () => {
  const { g, sayfalar } = kur();
  const dene = (kisiler) => yaz(g, 'servis_kaydet', { ad: 'Bayi', tur: 'Usta', kisiler }).hata;
  assert.strictEqual(dene([{ ad: '', telefon: '0500 000 00 00' }]), 'ad_gerekli');
  assert.strictEqual(dene([{ ad: 'Ali', telefon: 'abc' }]), 'telefon_gecersiz');
  assert.strictEqual(dene(Array.from({ length: 11 }, (_, i) => ({ ad: 'K' + i }))), 'cok_kisi');
  assert.strictEqual(sayfalar.Servisler.d.length, 1);
  yaz(g, 'servis_kaydet', { ad: 'Bayi', tur: 'Usta', kisiler: [{ ad: 'A|li\nX', telefon: '', rol: 'b|c' }] });
  const y = d(g.eylemMakineListesi_());
  assert.deepStrictEqual(JSON.parse(JSON.stringify(y.servisler[0].kisiler)), [{ ad: 'A li X', telefon: '', rol: 'b c' }]);
});

test('sofor servis bilgisinde irtibat kisileri yok', () => {
  const { g } = kur({
    Makineler: [Object.assign({}, TRAKTOR, { servis_id: 'S001' })],
    Servisler: [{ servis_id: 'S001', ad: 'Usta A', tur: 'Usta', telefon: "'0500 000", sofor_gorebilir: 'Evet', kisiler: 'Ali|0500|Usta' }]
  });
  assert.ok(!JSON.stringify(g.eylemSoforMakineler_ ? g.eylemSoforMakineler_({ ad: 'H', rol: 'sofor' }) : {}).includes('Ali'));
});

test('makine_fotolari: yalniz fotografi olan makineler, listedeki degerle', () => {
  const { g } = kur({ Makineler: [
    Object.assign({}, TRAKTOR, { foto: 'data:image/jpeg;base64,AA' }),
    { makine_id: 'M002', ad: 'Pulluk', tur: 'Ekipman', foto: '' },
    { makine_id: '', ad: 'Kimliksiz', foto: 'data:image/jpeg;base64,BB' }
  ] });
  assert.deepStrictEqual(d(g.eylemMakineFotolari_()), { ok: true, fotolar: { M001: 'data:image/jpeg;base64,AA' } });
  assert.strictEqual(g.eylemMakineListesi_().makineler[0].foto, g.eylemMakineFotolari_().fotolar.M001);
});

test('makine_fotolari: sofor cagiramaz, yanitta baska sey yok', () => {
  const { g } = kur({ Makineler: [Object.assign({}, TRAKTOR, { foto: 'GIZLI' })] });
  g.ContentService = { MimeType: { JSON: 'json' }, createTextOutput: (s) => ({ s, setMimeType() { return this; } }) };
  g.tokenDogrula_ = () => ({ rol: 'sofor', ad: 'Hakki' });
  const y = g.doGet({ parameter: { action: 'makine_fotolari', token: 'x' } });
  assert.deepStrictEqual(JSON.parse(y.s), { ok: false, hata: 'yetkisiz' });
});
