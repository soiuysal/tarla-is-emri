import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ODEME_SECENEKLERI, hasatVadesi, vadeSecenekleri, harcamaTaslagi, harcamaDogrula, birimFiyat,
  oncekiFiyatMetni, kalemOnerisi, kalemAra, stokluVarsayilan, kayittaOlusanGirdi,
} from '../../../web/js/finans/defter/harcama-hesap.js';

const KALEM = { kategori_id: 1, miktar: 2, birim: 'çuval', birim_fiyat: 100, tutar: 200 };
const temel = { tarih: '2027-03-01', muhatap_id: 3, kalemler: [KALEM], not: 'n' };

test('odeme secenekleri ve hasat vadesi', () => {
  assert.deepEqual(ODEME_SECENEKLERI.map((o) => o.kod), ['pesin', 'vadeli', 'kart', 'kooperatif', 'urunle']);
  assert.equal(hasatVadesi({ bitis: '2027-08-31' }), '2027-07-15');
  // Alim tarihi o 15 Temmuz'u gectiyse bir sonraki yilin 15 Temmuz'u (vade alimdan once olamaz)
  assert.equal(hasatVadesi({ bitis: '2027-08-31' }, '2027-07-15'), '2027-07-15');
  assert.equal(hasatVadesi({ bitis: '2027-08-31' }, '2027-07-16'), '2028-07-15');
  assert.equal(hasatVadesi({ bitis: '2027-08-31' }, '2027-03-01'), '2027-07-15');
});

test('vadeSecenekleri', () => {
  const s = vadeSecenekleri('2027-01-31', { bitis: '2027-08-31' });
  assert.deepEqual(s.map((x) => x.kod), ['1', '3', 'hasat', 'tarih']);
  assert.equal(s[0].tarih, '2027-02-28');
  assert.equal(s[1].tarih, '2027-04-30');
  assert.equal(s[2].tarih, '2027-07-15');
  assert.equal(s[2].ad, 'Hasatta (15 Temmuz)');
  assert.equal(s[3].tarih, undefined);
  assert.equal(vadeSecenekleri('2027-08-10', { bitis: '2027-08-31' })[2].tarih, '2028-07-15');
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

// ---- Task 7: Harcama gir ekraninin yardimcilari ----
import {
  STOK_MIKTARI_MESAJI, tarihSezonu, vadeTarihiBul, vadeSecimi, kosulOnerisi, kayittanOdeme, girdiKategorisi,
  tutarOnerisi, kalemYap, yeniKalemDogrula,
} from '../../../web/js/finans/defter/harcama-hesap.js';

test('harcamaDogrula: stok iletisi "taban" demez, tutarsiz kalem reddedilir', () => {
  const t = harcamaTaslagi({ ...temel, odeme: 'pesin', yontem: 'nakit',
    kalemler: [{ kategori_id: 1, tutar: 100, girdi_stoklu: true, taban_miktar: null }, { kategori_id: 1, tutar: 0 }] });
  const h = harcamaDogrula(t, [{ id: 1 }]).hatalar;
  assert.ok(h.includes(STOK_MIKTARI_MESAJI));
  assert.ok(h.includes('Her kalemin tutarını gir.'));
  assert.ok(!h.some((x) => /taban/i.test(x)));
  const k = harcamaDogrula(harcamaTaslagi({ ...temel, odeme: 'pesin', yontem: 'nakit', kalemler: [{ tutar: 5 }, { kategori_id: 2, tutar: 5 }] }),
    [{ id: 2, personel_mi: true }]).hatalar;
  assert.deepEqual(k, ['Kalemin ne tür bir şey olduğunu seç.', 'İşçilik kaleminde kime ödendiğini seç.']);
});

test('tarihSezonu: listeden ya da Eylul-Agustos kuralindan', () => {
  const liste = [{ id: 1, baslangic: '2026-09-01', bitis: '2027-08-31' }];
  assert.equal(tarihSezonu('2027-03-01', liste).id, 1);
  assert.deepEqual(tarihSezonu('2027-09-02', liste), { baslangic: '2027-09-01', bitis: '2028-08-31' });
  assert.deepEqual(tarihSezonu('2027-08-31', []), { baslangic: '2026-09-01', bitis: '2027-08-31' });
  assert.ok(tarihSezonu('', []).bitis);
});

test('vadeTarihiBul ve vadeSecimi', () => {
  const z = { bitis: '2027-08-31' };
  assert.equal(vadeTarihiBul('1', '2027-01-31', z), '2027-02-28');
  assert.equal(vadeTarihiBul('hasat', '2027-01-31', z), '2027-07-15');
  assert.equal(vadeTarihiBul('tarih', '2027-01-31', z, '2027-05-05'), '2027-05-05');
  assert.equal(vadeTarihiBul('tarih', '2027-01-31', z, ''), null);
  assert.equal(vadeTarihiBul(null, '2027-01-31', z), null);
  assert.equal(vadeSecimi('2027-07-15', '2027-01-31', z), 'hasat');
  assert.equal(vadeSecimi('2027-04-30', '2027-01-31', z), '3');
  assert.equal(vadeSecimi('2027-05-05', '2027-01-31', z), 'tarih');
  assert.equal(vadeSecimi(null, '2027-01-31', z), null);
});

test('kosulOnerisi: saticiyla son kosul', () => {
  const k = [{ muhatap_id: 3, odeme_sekli: 'vadeli', odeme_kanali: 'kart', alacakli_id: 9 },
    { muhatap_id: 4, odeme_sekli: 'nakit' }, { muhatap_id: 5, odeme_sekli: 'urunle' }, { muhatap_id: 6, odeme_sekli: 'vadeli' }];
  assert.deepEqual(kosulOnerisi(k, '3'), { odeme: 'kart', alacakli_id: 9 });
  assert.deepEqual(kosulOnerisi(k, 4), { odeme: 'pesin', alacakli_id: null });
  assert.equal(kosulOnerisi(k, 5).odeme, 'urunle');
  assert.equal(kosulOnerisi(k, 6).odeme, 'vadeli');
  assert.equal(kosulOnerisi(k, 7), null);
  assert.equal(kosulOnerisi(k, ''), null);
});

test('kayittanOdeme', () => {
  assert.equal(kayittanOdeme({ odeme_sekli: 'nakit', pesin: { yontem: 'nakit' } }), 'pesin');
  assert.equal(kayittanOdeme({ odeme_sekli: 'vadeli', odeme_kanali: 'kooperatif' }), 'kooperatif');
  assert.equal(kayittanOdeme({ odeme_sekli: 'vadeli' }), 'vadeli');
  assert.equal(kayittanOdeme({ odeme_sekli: 'urunle' }), 'urunle');
});

test('girdiKategorisi: ada gore, harf duyarsiz', () => {
  const kat = [{ id: 1, ad: 'Gübre' }, { id: 2, ad: 'İlaç' }];
  assert.equal(girdiKategorisi({ kategori: 'gübre' }, kat).id, 1);
  assert.equal(girdiKategorisi({ kategori: 'ILAÇ' }, kat).id, 2);
  assert.equal(girdiKategorisi({ kategori: null }, kat), null);
  assert.equal(girdiKategorisi({ kategori: 'Yok' }, kat), null);
});

test('tutarOnerisi: ayni birim ve paket boyunda miktar x son fiyat', () => {
  const o = { birim: 'çuval', paket_boyu: 50, birim_fiyat: 812.5 };
  assert.equal(tutarOnerisi('4', 'çuval', 50, o), 3250);
  assert.equal(tutarOnerisi(4, 'çuval', 25, o), null);
  assert.equal(tutarOnerisi(4, 'kg', null, o), null);
  assert.equal(tutarOnerisi(4, 'lt', null, { birim: 'L', birim_fiyat: 10 }), 40);
  assert.equal(tutarOnerisi('', 'kg', null, { birim: 'kg', birim_fiyat: 10 }), null);
  assert.equal(tutarOnerisi(4, 'kg', null, { birim: 'kg' }), null);
});

test('kalemYap: stok miktari, birim fiyat yalniz tutuyorsa, bos miktar', () => {
  const k = kalemYap({ girdi_id: 5, kategori_id: 2, miktar: '4', birim: 'çuval', paket_boyu: '50', tutar: 3250, stoklu: true, taban: 'kg' });
  assert.equal(k.taban_miktar, 200);
  assert.equal(k.paket_boyu, 50);
  assert.equal(k.birim_fiyat, 812.5);
  assert.equal(k.girdi_stoklu, true);
  const y = kalemYap({ kategori_id: 2, miktar: 7, birim: 'çuval', paket_boyu: 50, tutar: 1000 });
  assert.equal(y.birim_fiyat, null); // 142,86 x 7 = 1000,02
  assert.equal(y.taban_miktar, null);
  const h = kalemYap({ kategori_id: 3, miktar: '', birim: 'saat', tutar: '1500', mahsul: '' });
  assert.deepEqual([h.miktar, h.birim, h.birim_fiyat, h.tutar, h.mahsul, h.paket_boyu], [null, null, null, 1500, null, null]);
  assert.equal(kalemYap({ kategori_id: 3, miktar: 2, birim: 'kg', paket_boyu: 50, tutar: 10 }).paket_boyu, null);
});

test('yeniKalemDogrula', () => {
  assert.deepEqual(yeniKalemDogrula({ ad: 'Üre', kategori_id: 1, birim: 'kg', stoklu: true }), []);
  assert.deepEqual(yeniKalemDogrula({ ad: ' ', kategori_id: null, birim: '' }),
    ['Yeni kalemin adını yaz.', 'Yeni kalemin ne tür olduğunu seç.', 'Yeni kalemin birimini seç.']);
  assert.deepEqual(yeniKalemDogrula({ ad: 'X', kategori_id: 1, birim: 'saat', stoklu: true }), ['Stoğa giren kalemin birimi kg, L ya da adet olmalı.']);
});

// ---- Task 7 inceleme duzeltmeleri ----
import { eskiNakitMi, eksikGirdiIdleri, secenekEkle } from '../../../web/js/finans/defter/harcama-hesap.js';

test('eski nakit alim: Pesin secili kalinca pesin anahtari gitmez', () => {
  const kayit = { odeme_sekli: 'nakit', pesin: null };
  assert.equal(eskiNakitMi(kayit), true);
  assert.equal(eskiNakitMi({ odeme_sekli: 'nakit', pesin: { yontem: 'nakit' } }), false);
  assert.equal(eskiNakitMi({ odeme_sekli: 'vadeli' }), false);
  assert.equal(eskiNakitMi(null), false);
  const t = harcamaTaslagi({ ...temel, odeme: 'pesin', yontem: null, eskiNakit: true, vade_tarihi: '2027-07-15', faiz_yillik_yuzde: 5 });
  assert.equal(t.odeme_sekli, 'nakit');
  assert.equal('pesin' in t, false);
  assert.equal(t.vade_tarihi, null);
  assert.equal(t.faiz_yillik_yuzde, 0);
  assert.deepEqual(harcamaDogrula(t, [{ id: 1 }]).hatalar, []);
  const v = harcamaTaslagi({ ...temel, odeme: 'vadeli', eskiNakit: true, vade_tarihi: '2027-07-15' });
  assert.equal(v.odeme_sekli, 'vadeli');
});

test('kalemYap: birim fiyat sunucu gibi yuvarlanmamis carpimla denetlenir (2,15 L / 8,89 TL)', () => {
  const k = kalemYap({ kategori_id: 4, miktar: 2.15, birim: 'L', tutar: 8.89 });
  assert.equal(k.birim_fiyat, null); // 2,15 x 4,13 = 8,8795; fark 0,0105 > 0,01
  assert.equal(kalemYap({ kategori_id: 4, miktar: 3, birim: 'L', tutar: 100 }).birim_fiyat, 33.33); // fark tam 0,01: sunucu kabul eder
  assert.equal(kalemYap({ kategori_id: 4, miktar: 1.2345, birim: 'L', tutar: 10 }).miktar, 1.235); // numeric(14,3)
});

test('eksikGirdiIdleri ve secenekEkle', () => {
  const kayit = { kalemler: [{ girdi_id: 1 }, { girdi_id: 9 }, { girdi_id: null }, { girdi_id: 9 }] };
  assert.deepEqual(eksikGirdiIdleri(kayit, [{ id: 1 }]), [9]);
  assert.deepEqual(eksikGirdiIdleri(null, []), []);
  assert.deepEqual(secenekEkle(['Buğday'], 'Arpa'), ['Buğday', 'Arpa']);
  assert.deepEqual(secenekEkle(['Buğday'], 'Buğday'), ['Buğday']);
  assert.deepEqual(secenekEkle(['Buğday'], null), ['Buğday']);
});

test('kayittaOlusanGirdi: yalniz bu kayitta olusan, Turkce harf ve buyuk/kucuk duyarsiz ad eslesmesi', () => {
  const g = [{ id: 1, ad: 'Üre' }, { id: 2, ad: 'Çuval İpi', bu_kayitta: true }];
  assert.equal(kayittaOlusanGirdi(g, 'cuval ipi')?.id, 2);
  assert.equal(kayittaOlusanGirdi(g, 'ÇUVAL İPİ ')?.id, 2);
  assert.equal(kayittaOlusanGirdi(g, 'Üre'), null);
  assert.equal(kayittaOlusanGirdi(g, ''), null);
});
