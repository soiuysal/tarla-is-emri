// Duzenleme veri katmani mock'lari: SQL 028/029 kurallari ve Turkce iletileriyle ayni olmali.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { veri, MOCK_DEPO as S } from '../../../web/js/finans/veri-mock.js';
import { veriOrtak } from '../../../web/js/finans/ortak/veri-ortak-mock.js';
import { defterVeri, mockYukumlulukler } from '../../../web/js/finans/defter/veri-defter-mock.js';

test('krediGuncelle: odenenin altina inemez; gecerli guncelleme uygulanir', async () => {
  const id = await veri.krediEkle({ banka: 'Banka B', tutar: 10000, faiz_yillik_yuzde: 0, kullanim_tarihi: '2026-12-01' });
  S.krediOdemeleri.push({ id: ++S.sonId, kredi_id: id, tarih: '2026-12-05', tutar: 5000, yontem: 'havale', iptal: false });
  await assert.rejects(veri.krediGuncelle(id, { banka: 'Banka B', tutar: 4000, faiz_yillik_yuzde: 0, kullanim_tarihi: '2026-12-01' }), /5\.000,00 TL ödenmiş; yeni borç 4\.000,00 TL bundan az olamaz/);
  await veri.krediGuncelle(id, { banka: 'Banka C', tutar: 8000, faiz_yillik_yuzde: 10, kullanim_tarihi: '2026-12-01', notlar: 'x' });
  const k = (await veri.kredileriListele()).find((x) => x.id === id);
  assert.equal(k.banka, 'Banka C'); assert.equal(k.tutar, 8000); assert.equal(k.notlar, 'x');
});

test('satisGuncelle: tahsil edilenin altina inemez', async () => {
  const id = await veri.satisEkle(1, { mahsul: 'Kanola', tarih: '2026-12-01', alici_id: 6, miktar_ton: 10, birim_fiyat: 1000, beklenen_tahsilat: '2026-12-20' });
  await veri.satisTahsilEt(id, '2026-12-10');
  await assert.rejects(veri.satisGuncelle(id, { mahsul: 'Kanola', tarih: '2026-12-01', alici_id: 6, miktar_ton: 5, birim_fiyat: 1000, beklenen_tahsilat: '2026-12-20' }),
    /10\.000,00 TL tahsil edilmiş; yeni net tutar 5\.000,00 TL bundan az olamaz/);
  await veri.satisGuncelle(id, { mahsul: 'Kanola', tarih: '2026-12-01', alici_id: 6, miktar_ton: 20, birim_fiyat: 1000, beklenen_tahsilat: '2026-12-25', notlar: 'n' });
  assert.equal((await veri.satislariListele()).find((s) => s.id === id).net_tutar, 20000);
});

test('kiraTutariniGuncelle: odenenin altina inemez', async () => {
  await assert.rejects(veri.kiraTutariniGuncelle(1, 30000), /40\.000,00 TL ödenmiş; anlaşılan tutar 30\.000,00 TL bundan az olamaz/);
});

test('girdiGuncelle: alimi olan girdinin birimi/stoklusu degismez, adi degisir', async () => {
  await assert.rejects(veri.girdiGuncelle(1, { ad: 'Üre', kategori: 'Gübre', birim: 'L', stoklu: true }), /Bu girdinin alımı var; birimi değiştirilemez/);
  await assert.rejects(veri.girdiGuncelle(1, { ad: 'Üre', kategori: 'Gübre', birim: 'kg', stoklu: false }), /alımı var/);
  await veri.girdiGuncelle(1, { ad: 'Üre %46 (torba)', kategori: 'Gübre', birim: 'kg', stoklu: true, ambalaj_miktari: 50 });
  assert.equal(S.girdiler.find((g) => g.id === 1).ad, 'Üre %46 (torba)');
});

test('girdiGuncelle: alimsiz girdide birim listeden, stoklu ise kg/L/adet', async () => {
  const g = await veri.girdiEkle({ ad: 'Deneme', birim: 'kg', stoklu: false });
  await assert.rejects(veri.girdiGuncelle(g.id, { ad: 'Deneme', birim: 'metre', stoklu: false }), /Birim listeden seçilmeli/);
  await assert.rejects(veri.girdiGuncelle(g.id, { ad: 'Deneme', birim: 'da', stoklu: true }), /Stoklu girdinin birimi kg, L ya da adet olmalı/);
  await veri.girdiGuncelle(g.id, { ad: 'Deneme', birim: 'lt', stoklu: true });
  assert.equal(S.girdiler.find((x) => x.id === g.id).birim, 'L');
});

test('veriOrtak.muhatapEkle ve muhatapGuncelle ayni listeyi kullanir', async () => {
  const m = await veriOrtak.muhatapEkle('Bayi A', 'tedarikci');
  assert.ok((await veriOrtak.muhatapListele()).some((x) => x.id === m.id));
  await veriOrtak.muhatapGuncelle(m.id, { ad: 'Bayi B', tur: 'kurum' });
  assert.deepEqual(S.muhataplar.find((x) => x.id === m.id), { id: m.id, ad: 'Bayi B', tur: 'kurum' });
  assert.equal(veri.muhatapEkle, undefined);
});

test('mock islemDuzelt: urunle yalniz kira odemesinde, mahsup yalniz alim odemesinde kabul', async () => {
  const kira = S.kira[0];
  kira.odemeler.push({ id: ++S.sonId, tarih: '2026-12-02', tutar: 100, yontem: 'urunle', iptal: false, islem_no: 'mock-urunle-1' });
  await defterVeri.islemDuzelt('mock-urunle-1', { tarih: '2026-12-03', yontem: 'urunle' });
  await assert.rejects(defterVeri.islemDuzelt('mock-urunle-1', { yontem: 'mahsup' }), /Ödeme şekli geçersiz/);
  S.krediOdemeleri.push({ id: ++S.sonId, kredi_id: S.krediler?.[0]?.id ?? 1, tarih: '2026-12-05', tutar: 10, yontem: 'havale', iptal: false, islem_no: 'mock-kredi-1' });
  await assert.rejects(defterVeri.islemDuzelt('mock-kredi-1', { yontem: 'urunle' }), /Ödeme şekli geçersiz/);
});

test('banka kisisini Cari\'de yeniden adlandirmak kalici: kredi ayni kisiye bagli kalir, kisi yeniden olusmaz; banka adi degisirse yeniden baglanir', async () => {
  const id = await veri.krediEkle({ banka: 'Yenidenadlanan Banka', tutar: 1000, faiz_yillik_yuzde: 0, kullanim_tarihi: '2026-12-01' });
  const kod = `kredi:${id}`;
  const kisi = () => mockYukumlulukler().find((y) => y.kod === kod).muhatap_id;
  const m = kisi();
  await veriOrtak.muhatapGuncelle(m, { ad: 'Yeni Ad Bankasi', tur: 'kurum' });
  const sayi = (await veriOrtak.muhatapListele()).length;
  assert.equal(kisi(), m);
  assert.equal((await veriOrtak.muhatapListele()).find((x) => x.id === m).ad, 'Yeni Ad Bankasi');
  assert.equal((await veriOrtak.muhatapListele()).length, sayi);
  await veri.krediGuncelle(id, { banka: 'Yenidenadlanan Banka', tutar: 1000, faiz_yillik_yuzde: 0, kullanim_tarihi: '2026-12-01', notlar: 'x' }); // ayni ad: yeniden baglanmaz
  assert.equal(kisi(), m);
  await veri.krediGuncelle(id, { banka: 'Baska Banka', tutar: 1000, faiz_yillik_yuzde: 0, kullanim_tarihi: '2026-12-01' });
  assert.notEqual(kisi(), m);
});
