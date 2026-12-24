// Kalemler ekrani: dekara doz ve "Kullanımda". Doz ve urun adi is emrine buradan gider (goc 042).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { IS_KATEGORILERI, DOZ_MAHSULLERI, isteKullanilir, dozOku } from '../../../web/js/finans/defter/harcama-liste-hesap.js';
import { veri } from '../../../web/js/finans/veri-mock.js';
import { defterVeri } from '../../../web/js/finans/defter/veri-defter-mock.js';

test('dozOku: virgul, bos = 0, gecersiz = null', () => {
  assert.equal(dozOku('0,28'), 0.28);
  assert.equal(dozOku(' 20.5 '), 20.5);
  assert.equal(dozOku(''), 0);
  assert.equal(dozOku('-1'), null);
  assert.equal(dozOku('abc'), null);
});

test('is emrinde kullanilan kategoriler goc 042 ile ayni', () => {
  const sql = readFileSync(new URL('../../supabase/migrations/042_stok_girdi_listesi.sql', import.meta.url), 'utf8');
  const liste = sql.match(/unnest\(array\[([^\]]+)\]\) with ordinality/)[1].split(',').map((x) => x.trim().slice(1, -1));
  assert.deepEqual(IS_KATEGORILERI, liste);
  for (const m of DOZ_MAHSULLERI) assert.ok(sql.includes(`d.mahsul = '${m}'`), m);
  assert.ok(IS_KATEGORILERI.every(isteKullanilir));
  assert.ok(!isteKullanilir('Mazot') && !isteKullanilir(null));
});

test('kaydedilen doz geri okunur; ikinci kayit yalniz verilen mahsulu degistirir', async () => {
  await veri.girdiDozKaydet(1, { 'Buğday': 13, 'Kanola': 15, 'Ayçiçeği': 0 });
  await veri.girdiDozKaydet(1, { 'Buğday': 14 });
  assert.deepEqual(await veri.girdiDozlari(1), { 'Buğday': 14, 'Kanola': 15, 'Ayçiçeği': 0 });
  assert.deepEqual(await veri.girdiDozlari(2), {});
});

test('kullanimdan cikan kalem formdan duser, listesi ayri okunur, geri alinabilir', async () => {
  const k = { ad: 'Buğday tohumu', kategori: 'Tohum', birim: 'kg', stoklu: true };
  const formda = async () => (await defterVeri.harcamaFormuVerisi()).girdiler.some((g) => g.id === 4);
  await veri.girdiGuncelle(4, { ...k, aktif: false });
  assert.equal(await formda(), false);
  assert.deepEqual((await veri.pasifGirdiler()).map((g) => g.ad), ['Buğday tohumu']);
  assert.ok((await veri.stokOzeti()).some((g) => g.girdi_id === 4 && g.miktar > 0), 'kalan stok envanterde kalir');
  await veri.girdiGuncelle(4, k);
  assert.equal(await formda(), false, 'aktif verilmezse degismez');
  await veri.girdiKullan(4);
  assert.equal(await formda(), true);
  assert.deepEqual(await veri.pasifGirdiler(), []);
});
