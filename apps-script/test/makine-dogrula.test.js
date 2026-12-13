// Makine parkuru saf dogrulama yardimcilari.
const test = require('node:test');
const assert = require('node:assert');
const { yukle } = require('./yukle');

const g = yukle(['veri/Sabitler.gs', 'isler/EylemIsOlustur.gs', 'tarlalar/TarlaKaynak.gs', 'makineler/Makine.gs']);
const d = (x) => JSON.parse(JSON.stringify(x));

test('siradakiKimlik_', () => {
  assert.strictEqual(g.siradakiKimlik_('M', ['M001', 'M009', 'T005'], 3), 'M010');
  assert.strictEqual(g.siradakiKimlik_('B', [], 4), 'B0001');
  assert.strictEqual(g.siradakiKimlik_('M', ['M999'], 3), 'M1000');
});

test('saatDegeri_ ayirici', () => {
  assert.strictEqual(g.saatDegeri_('1250,5').deger, 1250.5);
  assert.strictEqual(g.saatDegeri_(' 980 ').deger, 980);
  ['1.250', '-5', 'abc', ''].forEach((h) => assert.strictEqual(g.saatDegeri_(h).hata, 'saat_gecersiz', h));
});

test('saatKontrol_', () => {
  const son = { saat: 1000, zaman: new Date('2026-12-01T10:00:00Z') };
  const simdi = new Date('2026-12-03T10:00:00Z');
  assert.strictEqual(g.saatKontrol_(1040, son, simdi, false).ok, true);
  assert.strictEqual(g.saatKontrol_(990, son, simdi, false).hata, 'saat_kucuk');
  assert.strictEqual(g.saatKontrol_(1100, son, simdi, false).hata, 'saat_sicrama');
  assert.strictEqual(g.saatKontrol_(1100, son, simdi, true).ok, true);
  assert.strictEqual(g.saatKontrol_(5000, null, simdi, false).ok, true);
});

test('kitapcikIdCikar_', () => {
  const id = '1AbCdEfGhIjKlMnOpQrStUvWxYz_-0123';
  ['https://drive.google.com/file/d/' + id + '/view?usp=sharing', 'https://drive.google.com/open?id=' + id, id]
    .forEach((h) => assert.strictEqual(g.kitapcikIdCikar_(h).id, id, h));
  assert.strictEqual(g.kitapcikIdCikar_('kitap.pdf').hata, 'kitapcik_gecersiz');
  assert.strictEqual(g.kitapcikIdCikar_('').id, '');
});

const MEVCUT = [{ makine_id: 'M001', ad: 'Mavi Traktör' }];

test('makineDogrula_ ad benzersiz', () => {
  assert.strictEqual(g.makineDogrula_({ ad: 'mavi traktör', tur: 'Traktör' }, MEVCUT, [], 2026).hata, 'ad_mevcut');
  assert.strictEqual(g.makineDogrula_({ makine_id: 'M001', ad: 'mavi traktör', tur: 'Traktör' }, MEVCUT, [], 2026).ok, true);
});

test('makineDogrula_ varsayilanlar ve kurallar', () => {
  const h = g.makineDogrula_({ ad: 'Römork 1', tur: 'Römork', ekipman_turu: 'Pulluk', marka: '=HYPERLINK(1)' }, [], [], 2026).h;
  assert.strictEqual(h.sayac, 'yok');
  assert.strictEqual(h.ekipman_turu, '');
  assert.strictEqual(h.durum, 'Çalışıyor');
  assert.strictEqual(h.aktif, 'Evet');
  assert.strictEqual(h.marka, "'=HYPERLINK(1)");
  const hata = (ek) => g.makineDogrula_(Object.assign({ ad: 'A', tur: 'Traktör' }, ek), [], ['S001'], 2026).hata;
  assert.strictEqual(hata({ ad: ' ' }), 'ad_gerekli');
  assert.strictEqual(hata({ tur: 'Uçak' }), 'tur_gecersiz');
  assert.strictEqual(hata({ model_yili: '1949' }), 'yil_gecersiz');
  assert.strictEqual(hata({ satin_alma_yili: '2028' }), 'yil_gecersiz');
  assert.strictEqual(hata({ sigorta_bitis: '2026-02-30' }), 'tarih_gecersiz');
  assert.strictEqual(hata({ muayene_bitis: '2026-02-30' }), 'tarih_gecersiz');
  assert.strictEqual(hata({ servis_id: 'S009' }), 'servis_gecersiz');
  assert.strictEqual(hata({ kitapcik: 'x.pdf' }), 'kitapcik_gecersiz');
  assert.strictEqual(hata({ ic_not: 'x'.repeat(501) }), 'metin_uzun');
});

test('servisDogrula_', () => {
  const h = g.servisDogrula_({ ad: 'Örnek Servis', tur: 'Usta', telefon: '0 (286) 000 00 00' }, []).h;
  assert.strictEqual(h.telefon, "'0 (286) 000 00 00");
  assert.strictEqual(h.sofor_gorebilir, 'Hayır');
  assert.strictEqual(g.servisDogrula_({ ad: 'A', tur: 'Usta', telefon: 'abc' }, []).hata, 'telefon_gecersiz');
});

const TRAKTOR = { sayac: 'saat' };

test('bakimPlaniDogrula_', () => {
  const y = g.bakimPlaniDogrula_({ bakim_adi: 'Motor yağı', aralik_saat: '250', aralik_ay: '12' }, TRAKTOR);
  assert.deepStrictEqual(d(y.h), { bakim_adi: 'Motor yağı', aralik_saat: 250, aralik_dekar: '', aralik_ay: 12,
    ilk_saat: '', kaynak: 'elle', onayli: 'Evet', aktif: 'Evet' });
  const hata = (p) => g.bakimPlaniDogrula_(Object.assign({ bakim_adi: 'x' }, p), TRAKTOR).hata;
  assert.strictEqual(hata({}), 'aralik_gerekli');
  assert.strictEqual(hata({ aralik_dekar: '500' }), 'aralik_gecersiz');
  assert.strictEqual(hata({ aralik_saat: '0' }), 'aralik_gecersiz');
});

test('bakimKaydiDogrula_', () => {
  const planlar = [{ plan_id: 'P0001', onayli: 'Evet', aktif: 'Evet' }, { plan_id: 'P0002', onayli: 'Hayır', aktif: 'Evet' }];
  const dene = (p, m = TRAKTOR) => g.bakimKaydiDogrula_(Object.assign({ tarih: '2026-12-01' }, p), m, planlar, '2026-12-11');
  assert.strictEqual(dene({ tarih: '2026-12-12', yapilanlar: 'x' }).hata, 'tarih_gecersiz');
  assert.strictEqual(dene({ plan_idler: ['P0009'] }).hata, 'plan_gecersiz');
  assert.strictEqual(dene({ plan_idler: ['P0002'] }).hata, 'plan_gecersiz');
  assert.strictEqual(dene({}).hata, 'icerik_gerekli');
  assert.strictEqual(dene({ yapilanlar: 'x', saat: '10' }, { sayac: 'dekar' }).hata, 'saat_gecersiz');
  const h = dene({ plan_idler: ['P0001'], saat: '1250' }).h;
  assert.strictEqual(h.plan_idler, 'P0001');
  assert.strictEqual(h.saat, 1250);
  assert.strictEqual(h.yapan, 'Servis');
});
