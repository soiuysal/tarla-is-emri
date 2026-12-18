// Durum saf yardimcilari: Gorev 7 rakamlari (fikstur.mjs, bugun = 2026-12-15) duz dizi olarak.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { durumOzeti, nakitOzeti, panelSatiri, yedekSatiri, iptalOnayMetni, hareketAciklamasi } from '../../../web/js/finans/rapor/durum-hesap.js';
import { raporVeri as mock } from '../../../web/js/finans/rapor/veri-rapor-mock.js';

const BUGUN = '2026-12-15';
const A = (ay, gelen, giden, bg, bb, kumulatif) => ({ ay, gelen, giden, beklenen_gelen: bg, beklenen_giden: bb, kumulatif });
const AYLAR = [
  A('2026-09-01', 0, 0, 0, 0, 0), A('2026-10-01', 0, 40000, 0, 0, -40000), A('2026-11-01', 0, 5000, 0, 0, -45000),
  A('2026-12-01', 130000, 10500, 0, 7000, 67500), A('2027-01-01', 0, 0, 53300, 20000, 100800), A('2027-02-01', 0, 0, 0, 0, 100800),
  A('2027-03-01', 0, 0, 0, 0, 100800), A('2027-04-01', 0, 0, 0, 0, 100800), A('2027-05-01', 0, 0, 0, 0, 100800),
  A('2027-06-01', 0, 0, 0, 109972.6, -9172.6), A('2027-07-01', 0, 0, 0, 0, -9172.6), A('2027-08-01', 0, 0, 0, 0, -9172.6),
];
const C = (muhatap_ad, birim, mahsul, borc, alacak) => ({ muhatap_id: 1, muhatap_ad, birim, mahsul, borc, alacak, gecikmis_borc: 0, gecikmis_alacak: 0, en_yakin_vade: null });
const CARI = [C('Bayi A', 'TL', null, 27000, 0), C('Bayi A', 'kg', 'Buğday', 2000, 0), C('Sahip B', 'TL', null, 50000, 0),
  C('Banka D', 'TL', null, 109972.6, 0), C('Alıcı C', 'TL', null, 0, 53300)];

test('durumOzeti: sezon toplamlari, odenecek/alinacak ve onumuzdeki 3 ay', () => {
  const o = durumOzeti({ aylar: AYLAR, cari: CARI, bugun: BUGUN });
  assert.equal(o.gelen, 130000);
  assert.equal(o.giden, 55500);
  assert.equal(o.odenecek, 186972.6); // kg satiri TL toplamina girmez
  assert.equal(o.alinacak, 53300);
  assert.deepEqual(o.ucAy, [
    { ay: '2026-12-01', gelen: 130000, giden: 17500, kumulatif: 67500 },
    { ay: '2027-01-01', gelen: 53300, giden: 20000, kumulatif: 100800 },
    { ay: '2027-02-01', gelen: 0, giden: 0, kumulatif: 100800 },
  ]);
});

test('durumOzeti: PostgREST metin olarak donen sayilari da toplar', () => {
  const metin = AYLAR.map((r) => ({ ...r, gelen: String(r.gelen), giden: String(r.giden) }));
  assert.equal(durumOzeti({ aylar: metin, cari: [], bugun: BUGUN }).giden, 55500);
});

test('nakitOzeti: en derin nokta ve hep pozitif cizgi', () => {
  assert.deepEqual(nakitOzeti(AYLAR), { ihtiyac: 45000, enSikisikAy: '2026-11-01' });
  assert.deepEqual(nakitOzeti(AYLAR.map((r) => ({ ...r, kumulatif: 10 }))), { ihtiyac: 0, enSikisikAy: null });
});

test('panelSatiri: Gorev 7 panel satirlari', () => {
  const P = (kaynak, birim, mahsul, adet, kalan, gecikmis_adet, en_yakin_vade) => ({ kaynak, birim, mahsul, adet, kalan, gecikmis_adet, en_yakin_vade });
  assert.deepEqual(panelSatiri(P('alim', 'TL', null, 2, 27000, 1, '2026-08-20')),
    { metin: 'Alımlar: 2 borç ödenmeyi bekliyor (27.000,00 TL), 1 gecikmiş', hedef: 'alimlar' });
  assert.equal(panelSatiri(P('alim', 'TL', null, 2, 27000, 0, null)).metin, 'Alımlar: 2 borç ödenmeyi bekliyor (27.000,00 TL)');
  assert.deepEqual(panelSatiri(P('alim', 'kg', 'Buğday', 1, 2000, 0, null)), { metin: 'Alımlar: 2.000 kg Buğday ürünle ödenecek', hedef: 'alimlar' });
  assert.deepEqual(panelSatiri(P('kira', 'TL', null, 1, 50000, 0, null)), { metin: 'Kira: 1 sözleşmede 50.000,00 TL ödenecek', hedef: 'kira' });
  assert.deepEqual(panelSatiri(P('kredi', 'TL', null, 1, 109972.6, 0, '2027-06-01')),
    { metin: 'Kredi: 109.972,60 TL geri ödenecek, en yakın vade 01.06.2027', hedef: 'krediler' });
  assert.deepEqual(panelSatiri(P('satis', 'TL', null, 1, 53300, 0, '2027-01-10')),
    { metin: 'Satış: 53.300,00 TL tahsil edilecek, en yakın 10.01.2027', hedef: 'satislar' });
});

test('yedekSatiri: yok, 8 gunu asan, birkac gunluk, taze (yedek haftalik)', () => {
  const simdi = Date.parse('2026-12-15T12:00:00Z'), once = (saat) => new Date(simdi - saat * 3600000).toISOString();
  assert.deepEqual(yedekSatiri(null, simdi), { metin: 'Henüz yedek alınmamış.', uyari: true });
  assert.deepEqual(yedekSatiri(once(9 * 24), simdi), { metin: 'Son yedek 9 gün önce alındı. Yedek betiğini kontrol et.', uyari: true });
  assert.deepEqual(yedekSatiri(once(3 * 24), simdi), { metin: 'Son yedek: 3 gün önce.', uyari: false });
  assert.deepEqual(yedekSatiri(once(49), simdi), { metin: 'Son yedek: 2 gün önce.', uyari: false });
  assert.deepEqual(yedekSatiri(once(8 * 24), simdi), { metin: 'Son yedek: 8 gün önce.', uyari: false });
  assert.deepEqual(yedekSatiri(once(5), simdi), { metin: 'Son yedek: 5 saat önce.', uyari: false });
});

test('mock raporVeri: 12 ay, bes kova ve ayni TL toplamlari', async () => {
  const n = await mock.nakitAylik(1, '2026-12-15');
  assert.equal(n.length, 12);
  assert.equal(n[0].ay, '2026-09-01');
  const cari = (await mock.cari('2026-12-15')).filter((r) => r.birim === 'TL');
  const borc = Math.round(cari.reduce((t, r) => t + r.borc, 0) * 100) / 100;
  for (const yon of ['borc', 'alacak']) {
    const y = await mock.yaslandirma(yon, '2026-12-15');
    assert.deepEqual(y.map((r) => r.kova), ['vadesiz', 'gecikmis', '0-14 gun', '15-60 gun', '60+ gun']);
    const top = Math.round(y.reduce((t, r) => t + r.tutar, 0) * 100) / 100;
    const beklenen = Math.round(cari.reduce((t, r) => t + (yon === 'borc' ? r.borc : r.alacak), 0) * 100) / 100;
    assert.equal(top, beklenen);
  }
  assert.ok(borc > 0);
  const panel = await mock.panelOzeti('2026-12-15');
  assert.ok(panel.every((r) => r.birim === 'kg' || r.mahsul === null));
});

test('Cari iptal onayi: tahsilat icin alacak metni', () => {
  assert.equal(iptalOnayMetni({ yon: 'giris' }), 'Bu tahsilat iptal edilsin mi? Bağlı olduğu alacaklar yeniden açılır.');
  assert.equal(iptalOnayMetni({ yon: 'cikis' }), 'Bu ödeme iptal edilsin mi? Bağlı olduğu borçlar yeniden açılır.');
});

test('Cari hareket aciklamasi yukumlulugun aciklamasini kullanir', () => {
  const yukler = [{ kod: 'alim:3', aciklama: 'Gübre, Mazot' }, { kod: 'kira:1', aciklama: null }];
  assert.equal(hareketAciklamasi({ yukumluluk: 'alim:3', aciklama: 'not' }, yukler), 'Gübre, Mazot');
  assert.equal(hareketAciklamasi({ yukumluluk: 'kira:1', aciklama: 'not' }, yukler), 'not');
  assert.equal(hareketAciklamasi({ yukumluluk: null, aciklama: 'Kredi kullanımı' }, yukler), 'Kredi kullanımı');
  assert.equal(hareketAciklamasi({ yukumluluk: 'satis:9', aciklama: null }, yukler), null);
});
