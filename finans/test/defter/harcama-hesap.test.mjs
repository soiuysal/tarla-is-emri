import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ODEME_SECENEKLERI, hasatVadesi, vadeSecenekleri, harcamaTaslagi, harcamaDogrula, birimFiyat,
  oncekiFiyatMetni, kalemOnerisi, kalemAra, stokluVarsayilan,
} from '../../../web/js/finans/defter/harcama-hesap.js';

const KALEM = { kategori_id: 1, miktar: 2, birim: 'çuval', birim_fiyat: 100, tutar: 200 };
const temel = { tarih: '2027-03-01', muhatap_id: 3, kalemler: [KALEM], not: 'n' };

test('odeme secenekleri ve hasat vadesi', () => {
  assert.deepEqual(ODEME_SECENEKLERI.map((o) => o.kod), ['pesin', 'vadeli', 'kart', 'kooperatif', 'urunle']);
  assert.equal(hasatVadesi({ bitis: '2027-08-31' }), '2027-07-15');
});

test('vadeSecenekleri', () => {
  const s = vadeSecenekleri('2027-01-31', { bitis: '2027-08-31' });
  assert.deepEqual(s.map((x) => x.kod), ['1', '3', 'hasat', 'tarih']);
  assert.equal(s[0].tarih, '2027-02-28');
  assert.equal(s[1].tarih, '2027-04-30');
  assert.equal(s[2].tarih, '2027-07-15');
  assert.equal(s[2].ad, 'Hasatta (15 Temmuz)');
  assert.equal(s[3].tarih, undefined);
});

test('harcamaTaslagi: pesin, kart, kooperatif, urunle, vadeli', () => {
  const p = harcamaTaslagi({ ...temel, odeme: 'pesin', yontem: 'havale', vade_tarihi: '2027-07-15' });
  assert.equal(p.odeme_sekli, 'nakit');
  assert.deepEqual(p.pesin, { yontem: 'havale' });
  assert.equal(p.vade_tarihi, null);
  assert.equal(p.odeme_kanali, undefined);
  assert.equal(p.muhatap_id, 3);
  assert.deepEqual(p.kalemler, [KALEM]);
  const k = harcamaTaslagi({ ...temel, odeme: 'kart', alacakli_id: 7, vade_tarihi: '2027-07-15', faiz_yillik_yuzde: 40 });
  assert.equal(k.odeme_sekli, 'vadeli');
  assert.equal(k.odeme_kanali, 'kart');
  assert.equal(k.alacakli_id, 7);
  assert.equal(k.faiz_yillik_yuzde, 0);
  assert.equal(k.pesin, undefined);
  assert.equal(harcamaTaslagi({ ...temel, odeme: 'kooperatif', alacakli_id: 8 }).odeme_kanali, 'kooperatif');
  const u = harcamaTaslagi({ ...temel, odeme: 'urunle', urun_borcu_adi: 'Buğday', urun_borcu_kg: 500 });
  assert.equal(u.odeme_sekli, 'urunle');
  assert.equal(u.urun_borcu_kg, 500);
  const v = harcamaTaslagi({ ...temel, odeme: 'vadeli', vade_tarihi: '2027-06-01', faiz_yillik_yuzde: 30 });
  assert.equal(v.odeme_sekli, 'vadeli');
  assert.equal(v.faiz_yillik_yuzde, 30);
  assert.equal(v.odeme_kanali, undefined);
});

test('harcamaDogrula', () => {
  const k = harcamaTaslagi({ ...temel, odeme: 'kart', vade_tarihi: '2027-07-15' });
  assert.ok(harcamaDogrula(k, [{ id: 1 }]).hatalar.includes('Kartın bankasını seç.'));
  const ko = harcamaTaslagi({ ...temel, odeme: 'kooperatif', vade_tarihi: '2027-07-15' });
  assert.ok(harcamaDogrula(ko, [{ id: 1 }]).hatalar.includes('Kooperatifi seç.'));
  const v = harcamaTaslagi({ ...temel, odeme: 'vadeli' });
  const r = harcamaDogrula(v, [{ id: 1 }]);
  assert.deepEqual(r.hatalar, ['Vade tarihini seç.']);
  assert.equal(r.gecerli, false);
  const kv = harcamaTaslagi({ ...temel, odeme: 'kart', alacakli_id: 7 });
  assert.deepEqual(harcamaDogrula(kv, [{ id: 1 }]).hatalar, ['Vade tarihini seç.']);
  assert.equal(harcamaDogrula(harcamaTaslagi({ ...temel, odeme: 'pesin', yontem: 'nakit' }), [{ id: 1 }]).gecerli, true);
  assert.equal(harcamaDogrula(harcamaTaslagi({ ...temel, odeme: 'kart', alacakli_id: 7, vade_tarihi: '2027-07-15' }), [{ id: 1 }]).gecerli, true);
});

test('harcamaDogrula: urunle ve pesin yontemi', () => {
  const kat = [{ id: 1 }];
  const u = harcamaTaslagi({ ...temel, odeme: 'urunle' });
  assert.deepEqual(harcamaDogrula(u, kat).hatalar, ['Ürün miktarını (kg) gir.', 'Hangi ürünle ödeneceğini seç.']);
  assert.deepEqual(harcamaDogrula(harcamaTaslagi({ ...temel, odeme: 'urunle', urun_borcu_adi: 'Buğday', urun_borcu_kg: 0 }), kat).hatalar, ['Ürün miktarını (kg) gir.']);
  assert.deepEqual(harcamaDogrula(harcamaTaslagi({ ...temel, odeme: 'urunle', urun_borcu_adi: ' ', urun_borcu_kg: 500 }), kat).hatalar, ['Hangi ürünle ödeneceğini seç.']);
  assert.equal(harcamaDogrula(harcamaTaslagi({ ...temel, odeme: 'urunle', urun_borcu_adi: 'Buğday', urun_borcu_kg: 500 }), kat).gecerli, true);
  assert.deepEqual(harcamaDogrula(harcamaTaslagi({ ...temel, odeme: 'pesin', yontem: '' }), kat).hatalar, ['Ödeme şeklini seç.']);
});

test('birimFiyat', () => {
  assert.equal(birimFiyat(1250, 0), null);
  assert.equal(birimFiyat(1000, 3), 333.33);
  assert.equal(birimFiyat('', 3), null);
  assert.equal(birimFiyat(100, null), null);
  assert.equal(birimFiyat(0, 3), null);
});

test('kalemOnerisi: son fiyatin birimi bos ise girdi birimi', () => {
  const o = kalemOnerisi({ birim: 'kg', son_fiyatlar: [{ birim: null, paket_boyu: null, birim_fiyat: 5, muhatap_id: 1 }] });
  assert.equal(o.birim, 'kg');
});

test('oncekiFiyatMetni ve kalemOnerisi', () => {
  assert.equal(oncekiFiyatMetni([]), null);
  assert.equal(oncekiFiyatMetni(undefined), null);
  const son = [{ tarih: '2026-10-12', muhatap_id: 4, muhatap_ad: 'Bayi A', birim: 'çuval', paket_boyu: 50, birim_fiyat: 1250 }];
  assert.equal(oncekiFiyatMetni(son), 'geçen sefer: 12.10.2026 · Bayi A · 1.250,00 TL / çuval');
  assert.deepEqual(kalemOnerisi({ birim: 'kg', ambalaj_miktari: 50, son_fiyatlar: son }),
    { birim: 'çuval', paket_boyu: 50, birim_fiyat: 1250, muhatap_id: 4 });
  assert.deepEqual(kalemOnerisi({ birim: 'kg', ambalaj_miktari: 50, son_fiyatlar: [] }), { birim: 'kg', paket_boyu: 50 });
  assert.deepEqual(kalemOnerisi({ birim: 'L', ambalaj_miktari: null }), { birim: 'L', paket_boyu: null });
});

test('kalemAra: buyuk/kucuk harf ve Turkce harf duyarsiz', () => {
  const g = [{ id: 1, ad: 'Üre' }];
  for (const m of ['üre', 'ÜRE', 'ure', 'URE', 'Üre']) {
    const r = kalemAra(m, g, []);
    assert.equal(r[0].tur, 'girdi'); assert.equal(r[0].id, 1);
    assert.ok(!r.some((x) => x.tur === 'yeni'), m);
  }
  assert.ok(kalemAra('ÜRE 46', g, []).some((x) => x.tur === 'yeni' && x.ad === 'ÜRE 46'));
  const n = kalemAra('nakl', [], [{ id: 5, ad: 'Nakliye', ana_kalem: 'Hizmet ve nakliye' }]);
  assert.equal(n[0].tur, 'kategori'); assert.equal(n[0].id, 5); assert.equal(n[0].ana_kalem, 'Hizmet ve nakliye');
  assert.equal(n[1].tur, 'yeni');
  assert.deepEqual(kalemAra('  ', g, []), []);
  assert.deepEqual(kalemAra('', g, []), []);
});

test('kalemAra: noktali/noktasiz I ve ş ğ ç ö', () => {
  assert.equal(kalemAra('IRMAK', [{ id: 1, ad: 'ırmak' }], [])[0].id, 1);
  assert.equal(kalemAra('irmak', [{ id: 1, ad: 'Irmak' }], [])[0].id, 1);
  assert.equal(kalemAra('İLAÇ', [{ id: 2, ad: 'ilaç' }], [])[0].id, 2);
  assert.equal(kalemAra('ilac', [{ id: 2, ad: 'İlaç' }], [])[0].id, 2);
  assert.equal(kalemAra('SULAMA ŞEBEKE', [{ id: 3, ad: 'Sulama şebeke' }], []).filter((x) => x.tur === 'yeni').length, 0);
  assert.equal(kalemAra('gubre', [{ id: 4, ad: 'Gübre' }], [])[0].id, 4);
  assert.equal(kalemAra('cocuk', [{ id: 5, ad: 'Çöğüş' }, { id: 6, ad: 'Çocuk' }], [])[0].id, 6);
});

test('kalemAra: tam eslesme once, icerir sonra', () => {
  const g = [{ id: 1, ad: 'Üre 46' }, { id: 2, ad: 'Üre' }];
  const r = kalemAra('üre', g, []);
  assert.deepEqual(r.map((x) => x.id), [2, 1]);
  assert.ok(!r.some((x) => x.tur === 'yeni'));
  const r2 = kalemAra('ür', g, []);
  assert.equal(r2.at(-1).tur, 'yeni');
  assert.equal(r2.at(-1).ad, 'ür');
});

test('stokluVarsayilan', () => {
  for (const a of ['Tohum', 'Gübre', 'İlaç', 'Mazot']) assert.equal(stokluVarsayilan(a), true);
  for (const a of ['Kira', 'Genel', 'İşçilik', undefined]) assert.equal(stokluVarsayilan(a), false);
});
