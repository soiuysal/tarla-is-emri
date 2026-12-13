// Bakim maddelerinin "Nasil yapilir?" anlatimlari.
const test = require('node:test');
const assert = require('node:assert');
const { ortamKur } = require('./sahte-sheet');

const d = (x) => JSON.parse(JSON.stringify(x));

function kur() {
  const ortam = ortamKur();
  const { g, sekme } = ortam;
  sekme('Makineler', [{ makine_id: 'M001', ad: 'Mavi', tur: 'Traktör', sayac: 'saat', durum: 'Çalışıyor', aktif: 'Evet' }]);
  sekme('Bakim_Planlari', [
    { plan_id: 'P0001', makine_id: 'M001', bakim_adi: 'Motor yağı', aralik_saat: 400, onayli: 'Evet', aktif: 'Evet' },
    { plan_id: 'P0002', makine_id: 'M001', bakim_adi: 'Gres', aralik_saat: 50, onayli: 'Evet', aktif: 'Evet' }
  ]);
  sekme('Bakim_Anlatimlari', [{
    plan_id: 'P0001', gerekenler: 'Yağ\nFiltre', adimlar: 'Isıt\n\n Boşalt ', dikkat: 'Fazla doldurma',
    sayfalar: 'Kitapçık PDF s. 87', resimler: 'dosyaA|Tapa\ndosyaB|Filtre | üstten'
  }]);
  const okunan = [];
  g.DriveApp = {
    getFileById: (id) => {
      okunan.push(id);
      if (id === 'dosyaB') throw new Error('yok');
      return { getBlob: () => ({ getContentType: () => 'image/jpeg', getBytes: () => [1, 2, 3] }) };
    }
  };
  g.Utilities.base64Encode = (b) => Buffer.from(b).toString('base64');
  return Object.assign(ortam, { okunan });
}

test('anlatim satirlara bolunur; resimlerde yalniz baslik doner, dosya kimligi donmez', () => {
  const { g } = kur();
  const y = d(g.eylemBakimAnlatim_({ plan_id: 'P0001' }));
  assert.deepStrictEqual(y, {
    ok: true, bakim_adi: 'Motor yağı', gerekenler: ['Yağ', 'Filtre'], adimlar: ['Isıt', 'Boşalt'],
    dikkat: ['Fazla doldurma'], sayfalar: 'Kitapçık PDF s. 87', resimler: ['Tapa', 'Filtre | üstten']
  });
});

test('anlatimi olmayan madde', () => {
  const { g } = kur();
  assert.strictEqual(g.eylemBakimAnlatim_({ plan_id: 'P0002' }).hata, 'anlatim_yok');
  assert.strictEqual(g.eylemBakimAnlatim_({}).hata, 'anlatim_yok');
});

test('resim yalniz anlatimda yazili dosyadan okunur', () => {
  const { g, okunan } = kur();
  assert.deepStrictEqual(d(g.eylemBakimResim_({ plan_id: 'P0001', no: '0' })), { ok: true, veri: 'data:image/jpeg;base64,AQID' });
  ['2', '-1', 'dosyaA', undefined].forEach((no) => assert.strictEqual(g.eylemBakimResim_({ plan_id: 'P0001', no }).hata, 'resim_yok', String(no)));
  assert.strictEqual(g.eylemBakimResim_({ plan_id: 'P0002', no: '0' }).hata, 'resim_yok');
  assert.deepStrictEqual(okunan, ['dosyaA']);
  assert.strictEqual(g.eylemBakimResim_({ plan_id: 'P0001', no: '1' }).hata, 'resim_yok'); // silinmis dosya
});

test('detay ve bakim listesi anlatimi olan maddeyi isaretler', () => {
  const { g, sekme } = kur();
  sekme('Saat_Okumalari', []);
  sekme('Bakim_Kayitlari', []);
  sekme('Ayarlar', []);
  const detay = d(g.eylemMakineDetay_({ makine_id: 'M001' }));
  assert.deepStrictEqual(detay.planlar.map((p) => p.anlatim), [true, false]);
  const isler = d(g.eylemMakineListesi_()).yaklasanlar;
  assert.deepStrictEqual(isler.map((x) => [x.plan_id, x.anlatim]).sort(), [['P0001', true], ['P0002', false]]);
});

test('anlatim eylemleri GET; sofor de okuyabilir', () => {
  const { g } = ortamKur();
  ['bakim_anlatim', 'bakim_resim'].forEach((e) => {
    assert.deepStrictEqual(d(g.eylemTablosu_()[e].roller), ['sofor', 'yonetici'], e);
    assert.strictEqual(g.eylemTablosu_()[e].yontem, 'GET', e);
  });
});
