// Sofor Makineler ekrani: beyaz liste ve yetkiler (12.7).
const test = require('node:test');
const assert = require('node:assert');
const { ortamKur } = require('./sahte-sheet');

const d = (x) => JSON.parse(JSON.stringify(x));

function kur() {
  const o = ortamKur();
  const { sekme } = o;
  const M = { tur: 'Traktör', sayac: 'saat', durum: 'Çalışıyor', aktif: 'Evet', ic_not: 'GIZLI-NOT', satin_alma_yili: 'GIZLI-ALIM', ruhsat_dosya_id: 'GIZLI-RUHSAT', kitapcik_dosya_id: 'GIZLI-KITAP' };
  sekme('Makineler', [
    Object.assign({ makine_id: 'M001', ad: 'Mavi', plaka: '17AA1', servis_id: 'S001', muayene_bitis: '2020-01-01', parca_kodlari: 'F-1' }, M),
    Object.assign({ makine_id: 'M002', ad: 'Kirmizi', servis_id: 'S002' }, M),
    Object.assign({ makine_id: 'M003', ad: 'Satilan' }, M, { durum: 'Satıldı' }),
    Object.assign({ makine_id: 'M004', ad: 'Pasif' }, M, { aktif: 'Hayır' })
  ]);
  sekme('Servisler', [
    { servis_id: 'S001', ad: 'Usta A', tur: 'Usta', telefon: "'0500 000 00 00", sofor_gorebilir: 'Evet', not: 'GIZLI-SERVIS-NOTU' },
    { servis_id: 'S002', ad: 'GIZLI-USTA', tur: 'Usta', telefon: 'GIZLI-TEL', sofor_gorebilir: 'Hayır' }
  ]);
  sekme('Saat_Okumalari', [{ okuma_id: 'O00001', zaman: '2026-01-01T10:00:00', makine_id: 'M001', saat: 1000, giren: 'Y' }]);
  sekme('Bakim_Planlari', [
    { plan_id: 'P0001', makine_id: 'M001', bakim_adi: 'Motor yağı', aralik_saat: 250, onayli: 'Evet', aktif: 'Evet', kaynak: 'GIZLI-KAYNAK' },
    { plan_id: 'P0002', makine_id: 'M001', bakim_adi: 'GIZLI-ONAYSIZ', aralik_saat: 100, onayli: 'Hayır', aktif: 'Evet' }
  ]);
  sekme('Bakim_Kayitlari', [
    { kayit_id: 'B0001', makine_id: 'M001', tarih: '2026-01-01', saat: 1000, plan_idler: 'P0001', yapilanlar: 'Yag degisti', yapan: 'Servis', giren: 'Y', not: 'GIZLI-KAYIT-NOTU' },
    { kayit_id: 'B0002', makine_id: 'M001', tarih: '2026-01-02', yapilanlar: 'GIZLI-IPTAL', gecersiz: 'Evet' }
  ]);
  ['Makine_Belgeleri', 'Bakim_Anlatimlari', 'Is_Makineleri', 'Is_Hizlari', 'Is_Emirleri', 'Kayitlar', 'Ayarlar'].forEach((ad) => sekme(ad, []));
  return o;
}

const MAKINE = ['makine_id', 'ad', 'tur', 'ekipman_turu', 'marka', 'model', 'model_yili', 'seri_no', 'plaka', 'durum', 'sayac',
  'son_saat', 'son_saat_tarihi', 'muayene_bitis', 'sigorta_bitis', 'parca_kodlari', 'foto', 'servis', 'yapilacaklar', 'planlar', 'kayitlar'];

test('sofor_makineler: yalniz izinli alanlar; gizli degerler, satilan ve pasif makine yok', () => {
  const o = kur();
  const y = d(o.g.eylemSoforMakineler_());
  assert.deepStrictEqual(Object.keys(y).sort(), ['makineler', 'ok']);
  assert.deepStrictEqual(y.makineler.map((m) => m.makine_id), ['M001', 'M002']);
  y.makineler.forEach((m) => assert.deepStrictEqual(Object.keys(m).sort(), MAKINE.slice().sort()));
  assert.ok(!JSON.stringify(y).includes('GIZLI'), JSON.stringify(y));

  const m = y.makineler[0];
  assert.deepStrictEqual(m.servis, { ad: 'Usta A', tur: 'Usta', telefon: '0500 000 00 00' });
  assert.strictEqual(y.makineler[1].servis, null);
  assert.strictEqual(m.son_saat, 1000);
  assert.deepStrictEqual(m.planlar.map((p) => p.plan_id), ['P0001']);
  assert.deepStrictEqual(Object.keys(m.planlar[0]).sort(), ['anlatim', 'aralik_ay', 'aralik_dekar', 'aralik_saat', 'bakim_adi', 'ilk_saat', 'plan_id']);
  assert.deepStrictEqual(m.kayitlar, [{ tarih: '2026-01-01', saat: 1000, bakimlar: ['Motor yağı'], yapilanlar: 'Yag degisti', yapan: 'Servis', giren: 'Y' }]);
  const muayene = m.yapilacaklar.filter((x) => x.tur === 'muayene')[0];
  assert.deepStrictEqual([muayene.durum, muayene.bitis], ['geldi', '2020-01-01']);
  assert.deepStrictEqual(Object.keys(muayene).sort(), ['ad', 'bitis', 'durum', 'kalan_dekar', 'kalan_gun', 'kalan_saat', 'plan_id', 'tur']);
});

test('sofor yetkileri: okur, bakim girer; makine ve gecmis uzerinde yonetici isi yapamaz', () => {
  const { g } = kur();
  const sofor = (ad) => (g.eylemTablosu_()[ad].roller || []).indexOf('sofor') !== -1;
  ['sofor_makineler', 'saat_gir', 'bakim_kaydi_ekle', 'bakim_anlatim', 'bakim_resim'].forEach((a) => assert.ok(sofor(a), a));
  ['makine_listesi', 'makine_detay', 'makine_kaydet', 'makine_ruhsat', 'servis_kaydet', 'saat_ekle', 'saat_gecersiz', 'bakim_plani_kaydet', 'bakim_kaydi_gecersiz']
    .forEach((a) => assert.ok(!sofor(a), a));
  assert.strictEqual(g.eylemTablosu_().sofor_makineler.yontem, 'GET');
});

test('sofor bakim girer: kayit sofor adiyla yazilir ve listede gorunur', () => {
  const o = kur();
  const y = o.g.bakimKaydiEkleIsle_({ makine_id: 'M001', tarih: '2026-02-01', saat: '1100', plan_idler: ['P0001'], yapan: 'Servis', istemci_islem_id: 'x1' }, { rol: 'sofor', ad: 'Hüsnü' });
  assert.strictEqual(y.ok, true);
  const m = d(o.g.eylemSoforMakineler_()).makineler[0];
  assert.strictEqual(m.kayitlar[0].giren, 'Hüsnü');
  assert.strictEqual(m.son_saat, 1100);
});
