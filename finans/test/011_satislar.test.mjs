import { test } from 'node:test';
import assert from 'node:assert/strict';
import { yeniVeritabani, sor } from './yardimci.mjs';

async function hazirla(secenek) {
  const db = await yeniVeritabani(secenek);
  const [a] = await sor(db, "insert into muhataplar (ad, tur) values ('Trakya Birlik', 'alici') returning id");
  const [s] = await sor(db, "select sezon_garanti('2027-07-10') id");
  return { db, alici: a.id, sezon: s.id };
}
const SATIS = (h, ek = '') => `insert into satislar (sezon_id, mahsul, tarih, alici_id, miktar_ton, birim_fiyat, stopaj_yuzde, diger_kesinti, beklenen_tahsilat ${ek ? ', ' + ek.split('=')[0] : ''})
  values (${h.sezon}, 'Buğday', '2027-07-15', ${h.alici}, 100, 8500, 2, 3000, '2027-08-14' ${ek ? ', ' + ek.split('=')[1] : ''}) returning *`;

test('brüt, stopaj ve net tutar veritabanında hesaplanır: 100 ton × 8.500, %2 stopaj, 3.000 diğer kesinti', async () => {
  const h = await hazirla();
  const [r] = await sor(h.db, SATIS(h));
  assert.equal(Number(r.brut_tutar), 850000);
  assert.equal(Number(r.stopaj_tutari), 17000);
  assert.equal(Number(r.net_tutar), 830000);
  assert.equal(r.tahsil_tarihi, null);
  assert.equal(r.iptal, false);
});

test('tahsil tarihi girilince kayıt tahsil edilmiş sayılır; tarih satıştan önce olamaz', async () => {
  const h = await hazirla({ sonGoc: '021' }); // 022'den sonra tahsil_tarihi tahsilattan türer
  const [r] = await sor(h.db, SATIS(h));
  await h.db.exec(`update satislar set tahsil_tarihi = '2027-08-20' where id = ${r.id}`);
  assert.ok((await sor(h.db, 'select tahsil_tarihi from satislar'))[0].tahsil_tarihi);
  await assert.rejects(h.db.exec(`update satislar set tahsil_tarihi = '2027-07-01' where id = ${r.id}`), /check/i);
});

test('satış kısıtları: ton pozitif, stopaj 0–100, tahsilat satıştan önce olamaz, kesintiler brütü aşamaz', async () => {
  const h = await hazirla();
  const ekle = (ton, fiyat, stopaj, diger, tahsilat) => h.db.exec(`insert into satislar (sezon_id, mahsul, tarih, alici_id, miktar_ton, birim_fiyat, stopaj_yuzde, diger_kesinti, beklenen_tahsilat)
    values (${h.sezon}, 'Buğday', '2027-07-15', ${h.alici}, ${ton}, ${fiyat}, ${stopaj}, ${diger}, '${tahsilat}')`);
  await assert.rejects(ekle(0, 8500, 0, 0, '2027-07-15'), /check/i);
  await assert.rejects(ekle(10, -1, 0, 0, '2027-07-15'), /check/i);
  await assert.rejects(ekle(10, 8500, 101, 0, '2027-07-15'), /check/i);
  await assert.rejects(ekle(10, 8500, 0, -1, '2027-07-15'), /check/i);
  await assert.rejects(ekle(10, 8500, 0, 0, '2027-07-14'), /check/i);
  await assert.rejects(ekle(10, 100, 0, 5000, '2027-07-15'), /check/i); // net negatif
  await ekle(10, 8500, 0, 0, '2027-07-15'); // peşin: aynı gün geçerli
});

test('alıcı muhatap türü kabul edilir; satış tablosu satır düzeyi güvenlikle korunur', async () => {
  const h = await hazirla();
  const [r] = await sor(h.db, "select relrowsecurity r from pg_class where relname = 'satislar'");
  assert.equal(r.r, true);
  const [p] = await sor(h.db, "select count(*)::int n from pg_policies where tablename = 'satislar' and policyname = 'yonetici_hepsi'");
  assert.equal(p.n, 1);
});
