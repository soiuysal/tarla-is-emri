import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  anaKalemleri, anaKalemSecenekleri, harcamaSuz, kanalRozeti, birimKilitli, birimSecenekleri, guncelFiyat, vadeMetni, kalemAdi, KILIT_IPUCU, fiyatGecmisiSatirlari,
} from '../../../web/js/finans/defter/harcama-liste-hesap.js';

const KAT = [{ id: 1, ana_kalem: 'Gübre' }, { id: 2, ana_kalem: 'Mazot' }, { id: 3, ana_kalem: 'Tohum' }, { id: 4, ana_kalem: null }];
const A = [{ alim_id: 10, kategori_idleri: [1, 2] }, { alim_id: 11, kategori_idleri: [3] }, { alim_id: 12, kategori_idleri: [] }, { alim_id: 13, kategori_idleri: [4, 99] }];

test('anaKalemleri: satirlardan tekil ana kalem; bilinmeyen ve bos Genel', () => {
  assert.deepEqual(anaKalemleri(A[0], KAT).sort(), ['Gübre', 'Mazot']);
  assert.deepEqual(anaKalemleri(A[3], KAT), ['Genel']);
  assert.deepEqual(anaKalemleri(A[2], KAT), []);
});

test('harcamaSuz: ana kalem secilince yalniz o kalemi iceren alimlar; bos secim hepsi', () => {
  assert.equal(harcamaSuz(A, KAT, null).length, 4);
  assert.deepEqual(harcamaSuz(A, KAT, 'Gübre').map((a) => a.alim_id), [10]);
  assert.deepEqual(harcamaSuz(A, KAT, 'Genel').map((a) => a.alim_id), [13]);
  assert.deepEqual(harcamaSuz(A, KAT, 'Kira'), []);
});

test('anaKalemSecenekleri: sabit sira, secili listede olmasa da gelir', () => {
  assert.deepEqual(anaKalemSecenekleri(A, KAT), ['Tohum', 'Gübre', 'Mazot', 'Genel']);
  assert.deepEqual(anaKalemSecenekleri([], KAT, 'Kira'), ['Kira']);
});

test('kanalRozeti: kart ve kooperatif, kanal yoksa null', () => {
  const adlar = new Map([[5, 'Banka B'], [6, 'Kooperatif C']]);
  assert.equal(kanalRozeti({ odeme_kanali: 'kart', alacakli_id: 5 }, adlar), 'Kartla · Banka B');
  assert.equal(kanalRozeti({ odeme_kanali: 'kooperatif', alacakli_id: 6 }, adlar), 'Kooperatif · Kooperatif C');
  assert.equal(kanalRozeti({ odeme_kanali: 'kart', alacakli_id: 9 }, adlar), 'Kartla');
  assert.equal(kanalRozeti({ odeme_kanali: null }, adlar), null);
});

test('birim kilidi: alimi olan kalem kilitli; stoklu ise kg/L/adet; eski birim listede kalir', () => {
  assert.equal(birimKilitli({ alimi_var: true }), true);
  assert.equal(birimKilitli({ alimi_var: false }), false);
  assert.deepEqual(birimSecenekleri(true), ['kg', 'L', 'adet']);
  assert.deepEqual(birimSecenekleri(false), ['kg', 'L', 'adet', 'da', 'saat']);
  assert.deepEqual(birimSecenekleri(true, 'çuval'), ['kg', 'L', 'adet', 'çuval']);
  assert.equal(KILIT_IPUCU, 'Alımı olan kalemin birimi değişmez.');
});

test('guncelFiyat: son alimin fiyati; yoksa null', () => {
  assert.equal(guncelFiyat({ son_fiyatlar: [] }), null);
  assert.deepEqual(guncelFiyat({ birim: 'kg', son_fiyatlar: [{ tarih: '2026-11-01', birim_fiyat: 12.5, birim: null }] }), { fiyat: 12.5, tarih: '2026-11-01', birim: 'kg' });
});

test('vadeMetni: vadeli (kart dahil) alimda tarih; nakit ya da tarihsiz null', () => {
  assert.equal(vadeMetni({ odeme_sekli: 'vadeli', vade_tarihi: '2027-07-15' }), 'vade 15.07.2027');
  assert.equal(vadeMetni({ odeme_sekli: 'vadeli', vade_tarihi: null }), null);
  assert.equal(vadeMetni({ odeme_sekli: 'nakit', vade_tarihi: '2027-07-15' }), null);
});

test('kalemAdi: aciklama, yoksa girdi adi, yoksa kategori adi', () => {
  assert.equal(kalemAdi({ aciklama: 'DAP, ekim', girdiler: { ad: 'DAP' }, gider_kategorileri: { ad: 'Gübre' } }), 'DAP, ekim');
  assert.equal(kalemAdi({ aciklama: null, girdiler: { ad: 'Üre %46' }, gider_kategorileri: { ad: 'Gübre' } }), 'Üre %46');
  assert.equal(kalemAdi({ aciklama: '', girdiler: null, gider_kategorileri: { ad: 'Nakliye' } }), 'Nakliye');
  assert.equal(kalemAdi({ aciklama: null, girdiler: null, gider_kategorileri: null }), null);
});

test('fiyatGecmisiSatirlari: son_fiyatlar kurali (birim_fiyat yoksa tutar/miktar), alim birimi basina, yeniden eskiye', () => {
  const r = fiyatGecmisiSatirlari([
    { alim_id: 1, id: 1, tarih: '2026-10-01', muhatap_id: 7, miktar: 10, birim: 'da', birim_fiyat: null, tutar: 5000 },
    { alim_id: 2, id: 2, tarih: '2026-11-01', muhatap_id: 7, miktar: '2', birim: 'ton', birim_fiyat: '18500', tutar: 37000 },
    { alim_id: 3, id: 3, tarih: '2026-12-01', muhatap_id: null, miktar: null, birim: null, birim_fiyat: null, tutar: 100 },
    { alim_id: 4, id: 4, tarih: '2026-09-01', muhatap_id: 8, miktar: 3, birim: 'kg', birim_fiyat: null, tutar: 10 },
  ], { 7: 'Bayi A' });
  assert.deepEqual(r.map((x) => [x.alim_id, x.birim_fiyat, x.birim, x.muhatap_ad]), [[2, 18500, 'ton', 'Bayi A'], [1, 500, 'da', 'Bayi A'], [4, 3.33, 'kg', '-']]);
});
