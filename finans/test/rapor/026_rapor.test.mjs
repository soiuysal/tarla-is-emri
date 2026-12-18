import { test } from 'node:test';
import assert from 'node:assert/strict';
import { yeniVeritabani, sor } from '../yardimci.mjs';
import { fiksturKur, BUGUN } from './fikstur.mjs';

async function hazirla() {
  const db = await yeniVeritabani();
  const f = await fiksturKur(db);
  return { db, f };
}
const sayi = (x) => Number(x);
const cari = (db) => sor(db, 'select * from rapor_cari($1)', [BUGUN]);
const nakit = (db, sezon) => sor(db, 'select ay::text as ay, gelen, giden, beklenen_gelen, beklenen_giden, net, kumulatif from rapor_nakit_aylik($1, $2) order by 1', [sezon, BUGUN]);
const ay = (satirlar, d) => satirlar.find((r) => r.ay === d);

test('Cari', async () => {
  const { db } = await hazirla();
  const c = await cari(db);
  const bul = (ad, birim) => c.find((r) => r.muhatap_ad === ad && r.birim === birim);
  const a = bul('Bayi A', 'TL');
  assert.equal(sayi(a.borc), 27000);
  assert.equal(sayi(a.gecikmis_borc), 7000);
  assert.equal(a.en_yakin_vade.toISOString().slice(0, 10), '2026-08-20');
  const kg = bul('Bayi A', 'kg');
  assert.equal(kg.mahsul, 'Buğday');
  assert.equal(sayi(kg.borc), 2000);
  const s = bul('Sahip B', 'TL');
  assert.equal(sayi(s.borc), 50000);
  assert.equal(s.en_yakin_vade, null);
  assert.equal(sayi(bul('Banka D', 'TL').borc), 109972.6);
  assert.equal(sayi(bul('Alıcı C', 'TL').alacak), 53300);
});

test('urunle borc yalniz Cari kg', async () => {
  const { db } = await hazirla();
  const c = await cari(db);
  const kgSatirlar = c.filter((r) => r.birim === 'kg');
  assert.equal(kgSatirlar.length, 1);
  const tl = c.filter((r) => r.birim === 'TL').reduce((t, r) => t + sayi(r.borc), 0);
  assert.equal(Math.round(tl * 100) / 100, 186972.6); // 16000 icermez
  const ay12 = ay(await nakit(db, (await sor(db, "select sezon_garanti('2026-12-01') as id"))[0].id), '2026-10-01');
  assert.equal(sayi(ay12.giden), 40000);
});

test('Nakit aylik', async () => {
  const { db, f } = await hazirla();
  const n = await nakit(db, f.sezon);
  assert.equal(n.length, 12);
  assert.equal(n[0].ay, '2026-09-01');
  assert.equal(sayi(ay(n, '2026-10-01').giden), 40000);
  assert.equal(sayi(ay(n, '2026-11-01').giden), 5000);
  const d = ay(n, '2026-12-01');
  assert.equal(sayi(d.gelen), 130000);
  assert.equal(sayi(d.giden), 10500);
  assert.equal(sayi(d.beklenen_giden), 7000);
  const j = ay(n, '2027-01-01');
  assert.equal(sayi(j.beklenen_gelen), 53300);
  assert.equal(sayi(j.beklenen_giden), 20000);
  assert.equal(sayi(ay(n, '2027-06-01').beklenen_giden), 109972.6);
  const kum = n.map((r) => Math.round(sayi(r.kumulatif) * 100) / 100);
  assert.deepEqual(kum, [0, -40000, -45000, 67500, 100800, 100800, 100800, 100800, 100800, -9172.6, -9172.6, -9172.6]);
});

test('gecmis sezonun gecikmis borcu bu aya duser', async () => {
  const { db, f } = await hazirla();
  const n = await nakit(db, f.sezon);
  assert.equal(sayi(ay(n, '2026-12-01').beklenen_giden), 7000); // A4, vadesi Agustos
  const eski = await nakit(db, f.onceki);
  for (const r of eski) {
    assert.equal(sayi(r.beklenen_gelen), 0);
    assert.equal(sayi(r.beklenen_giden), 0);
  }
});

test('tarihsiz borc Cari ve Nakit listesinde', async () => {
  const { db, f } = await hazirla();
  const c = (await cari(db)).find((r) => r.muhatap_ad === 'Sahip B');
  assert.equal(sayi(c.borc), 50000);
  const [y] = await sor(db, 'select * from yukumlulukler where kod = $1', [`kira:${f.k1}`]);
  assert.equal(y.vade_tarihi, null);
  assert.equal(sayi(y.kalan), 50000);
  const n = await nakit(db, f.sezon);
  const toplam = n.reduce((t, r) => t + sayi(r.beklenen_giden), 0);
  assert.equal(Math.round(toplam * 100) / 100, 136972.6); // 50000 hicbir ayda yok
});

test('butun raporlar ayni toplami verir', async () => {
  const { db, f } = await hazirla();
  const c = (await cari(db)).filter((r) => r.birim === 'TL');
  const borc = c.reduce((t, r) => t + sayi(r.borc), 0);
  const alacak = c.reduce((t, r) => t + sayi(r.alacak), 0);
  const yb = await sor(db, "select * from rapor_yaslandirma('borc', $1)", [BUGUN]);
  const ya = await sor(db, "select * from rapor_yaslandirma('alacak', $1)", [BUGUN]);
  const top = (l) => Math.round(l.reduce((t, r) => t + sayi(r.tutar), 0) * 100) / 100;
  assert.equal(Math.round(borc * 100) / 100, 186972.6);
  assert.equal(top(yb), 186972.6);
  assert.equal(Math.round(alacak * 100) / 100, 53300);
  assert.equal(top(ya), 53300);
  const n = await nakit(db, f.sezon);
  assert.equal(Math.round((n.reduce((t, r) => t + sayi(r.beklenen_giden), 0) + 50000) * 100) / 100, 186972.6);
  assert.equal(Math.round(n.reduce((t, r) => t + sayi(r.beklenen_gelen), 0) * 100) / 100, 53300);
  assert.deepEqual(yb.map((r) => r.kova), ['vadesiz', 'gecikmis', '0-14 gun', '15-60 gun', '60+ gun']);
  assert.deepEqual(yb.map((r) => [sayi(r.tutar), r.adet]), [[50000, 1], [7000, 1], [0, 0], [20000, 1], [109972.6, 1]]);
});

test('Panel ozeti', async () => {
  const { db } = await hazirla();
  const p = await sor(db, 'select kaynak, birim, mahsul, adet, kalan, gecikmis_adet, en_yakin_vade::text as vade from rapor_panel_ozeti($1)', [BUGUN]);
  const beklenen = [
    ['alim', 'TL', null, 2, 27000, 1, '2026-08-20'],
    ['alim', 'kg', 'Buğday', 1, 2000, 0, null],
    ['kira', 'TL', null, 1, 50000, 0, null],
    ['kredi', 'TL', null, 1, 109972.6, 0, '2027-06-01'],
    ['satis', 'TL', null, 1, 53300, 0, '2027-01-10'],
  ];
  assert.deepEqual(p.map((r) => [r.kaynak, r.birim, r.mahsul, r.adet, sayi(r.kalan), r.gecikmis_adet, r.vade]), beklenen);
});

test('31 Agustos ve 1 Eylul dogru aya duser', async () => {
  const { db, f } = await hazirla();
  await sor(db, "select alim_odemesi_ekle($1, '2026-08-31', 2000, 'havale', null, null)", [f.a4]);
  const eski = await nakit(db, f.onceki);
  assert.equal(sayi(ay(eski, '2026-08-01').giden), 2000);
  const yeni = await nakit(db, f.sezon);
  assert.equal(sayi(ay(yeni, '2026-09-01').giden), 0);
  assert.equal(sayi(ay(yeni, '2026-12-01').beklenen_giden), 5000);
  await sor(db, "select alim_odemesi_ekle($1, '2026-09-01', 1000, 'havale', null, null)", [f.a4]);
  assert.equal(sayi(ay(await nakit(db, f.sezon), '2026-09-01').giden), 1000);
});
