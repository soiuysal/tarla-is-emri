import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { yeniVeritabani, sor } from './yardimci.mjs';

let db, ids;

before(async () => {
  db = await yeniVeritabani();
  const [ted] = await sor(db, "insert into muhataplar (ad, tur) values ('Tarım Kredi', 'tedarikci') returning id");
  const [sof] = await sor(db, "insert into muhataplar (ad, tur) values ('Ahmet', 'sofor') returning id");
  const [dap] = await sor(db, "insert into girdiler (ad, kategori, birim, stoklu) values ('DAP', 'Gübre', 'kg', true) returning id");
  const [hiz] = await sor(db, "insert into girdiler (ad, kategori, birim, stoklu) values ('Biçerdöver hizmeti', 'Hizmet', 'da', false) returning id");
  const kat = {};
  for (const k of await sor(db, 'select id, ad from gider_kategorileri')) kat[k.ad] = k.id;
  ids = { ted: ted.id, sof: sof.id, dap: dap.id, hiz: hiz.id, kat };
});

const gubreKalemi = (tutar = 600000, taban = 15000) => ({
  girdi_id: ids.dap, kategori_id: ids.kat['Gübre'], aciklama: 'DAP', miktar: 15, birim: 'ton',
  taban_miktar: taban, birim_fiyat: tutar / 15, tutar, mahsul: 'Buğday',
});
const taslak = (ek = {}, kalemler = [gubreKalemi()]) => ({
  tarih: '2026-11-20', muhatap_id: ids.ted, odeme_sekli: 'nakit', kalemler, ...ek,
});
const kaydet = (t) => sor(db, 'select alim_kaydet($1::jsonb) as id', [JSON.stringify(t)]).then((r) => r[0].id);
const sayi = async (tablo) => Number((await sor(db, `select count(*)::int c from ${tablo}`))[0].c);

test('kategorisiz kalem eklenemez', async () => {
  const k = gubreKalemi(); delete k.kategori_id;
  await assert.rejects(kaydet(taslak({}, [k])), /Kategori seçilmeli\./);
});

test('personel kategorili kalemde personel_id bos olamaz, doluysa kabul', async () => {
  const k = { kategori_id: ids.kat['İşçilik - şoför/operatör'], aciklama: 'Şoför ücreti', miktar: 6, birim: 'gün', birim_fiyat: 3000, tutar: 18000, mahsul: 'Buğday' };
  await assert.rejects(kaydet(taslak({}, [k])), /Personel seçilmeli\./);
  const id = await kaydet(taslak({}, [{ ...k, personel_id: ids.sof }]));
  assert.ok(id > 0);
});

test('vadeli alimda vade tarihi zorunlu ve alim tarihinden once olamaz', async () => {
  await assert.rejects(kaydet(taslak({ odeme_sekli: 'vadeli' })), /Vade tarihi gerekli\./);
  await assert.rejects(kaydet(taslak({ odeme_sekli: 'vadeli', vade_tarihi: '2026-11-19' })), /Vade tarihi alım tarihinden önce olamaz\./);
  assert.ok(await kaydet(taslak({ odeme_sekli: 'vadeli', vade_tarihi: '2027-11-20', faiz_yillik_yuzde: 25 })));
});

test('kalem tutari miktar x birim fiyata esit olmali', async () => {
  const k = gubreKalemi(); k.tutar = 599000;
  await assert.rejects(kaydet(taslak({}, [k])), /Kalem tutarı miktar × birim fiyata eşit olmalı\./);
});

test('stoklu girdide taban miktar gerekli', async () => {
  const k = gubreKalemi(); delete k.taban_miktar; delete k.miktar; delete k.birim; delete k.birim_fiyat;
  await assert.rejects(kaydet(taslak({}, [k])), /Stoklu girdide taban miktar gerekli\./);
});

test('alimda en az bir kalem olmali', async () => {
  await assert.rejects(kaydet(taslak({}, [])), /en az bir kalem/);
});

test('sezon_id tarihten turetilir: 31 Agustos ve 1 Eylul farkli sezon', async () => {
  const a = await kaydet(taslak({ tarih: '2026-08-31' }));
  const b = await kaydet(taslak({ tarih: '2026-09-01' }));
  const r = await sor(db, 'select a.sezon_id x, b.sezon_id y from alimlar a, alimlar b where a.id = $1 and b.id = $2', [a, b]);
  assert.notEqual(r[0].x, r[0].y);
});

test('fiyat gecmisi: iki alim iki satir, guncel fiyat sonuncu, birim fiyat = tutar / taban miktar', async () => {
  const [g] = await sor(db, "insert into girdiler (ad, kategori, birim, stoklu) values ('Üre', 'Gübre', 'kg', true) returning id");
  const k = (tutar, taban) => ({ girdi_id: g.id, kategori_id: ids.kat['Gübre'], miktar: taban, birim: 'kg', taban_miktar: taban, birim_fiyat: tutar / taban, tutar, mahsul: 'Buğday' });
  await kaydet(taslak({ tarih: '2026-10-01' }, [k(600000, 15000)]));   // 40 TL/kg
  await kaydet(taslak({ tarih: '2026-12-01' }, [k(660000, 15000)]));   // 44 TL/kg
  const gecmis = await sor(db, 'select birim_fiyat::float f from girdi_fiyat_gecmisi where girdi_id = $1 order by tarih', [g.id]);
  assert.deepEqual(gecmis.map((r) => r.f), [40, 44]);
  const [guncel] = await sor(db, 'select birim_fiyat::float f, tarih::text t from guncel_fiyat where girdi_id = $1', [g.id]);
  assert.equal(guncel.f, 44);
  assert.equal(guncel.t, '2026-12-01');
});

test('kismi odeme: borc = odenecek toplam - odenen', async () => {
  const id = await kaydet(taslak());
  await sor(db, "insert into odemeler (alim_id, tarih, tutar, yontem) values ($1, '2026-11-25', 250000, 'havale')", [id]);
  const [o] = await sor(db, 'select kalem_toplami::float k, odenecek_toplam::float t, odenen::float od, borc::float b from alim_ozeti where alim_id = $1', [id]);
  assert.deepEqual(o, { k: 600000, t: 600000, od: 250000, b: 350000 });
  assert.equal((await sor(db, 'select alim_odenecek_toplam($1)::float t', [id]))[0].t, 600000);
});

test('odeme kalan borcu asarsa Turkce hata, satir eklenmez', async () => {
  const id = await kaydet(taslak());
  await sor(db, "insert into odemeler (alim_id, tarih, tutar, yontem) values ($1, '2026-11-25', 599999.99, 'nakit')", [id]);
  const once = await sayi('odemeler');
  await assert.rejects(sor(db, "insert into odemeler (alim_id, tarih, tutar, yontem) values ($1, '2026-11-26', 0.02, 'nakit')", [id]), /Ödeme, kalan borcu aşıyor\./);
  assert.equal(await sayi('odemeler'), once);
  await sor(db, "insert into odemeler (alim_id, tarih, tutar, yontem) values ($1, '2026-11-26', 0.01, 'nakit')", [id]);
  const [o] = await sor(db, 'select borc::float b, vade_durumu v from alim_ozeti where alim_id = $1', [id]);
  assert.deepEqual(o, { b: 0, v: 'odendi' });
});

test('urunle alima nakit odeme reddedilir', async () => {
  const id = await kaydet(taslak({ odeme_sekli: 'urunle', urun_borcu_adi: 'Buğday', urun_borcu_kg: 20000 }));
  await assert.rejects(sor(db, "insert into odemeler (alim_id, tarih, tutar, yontem) values ($1, '2026-11-25', 1000, 'nakit')", [id]), /Ürünle alıma nakit ödeme girilemez\./);
  const [o] = await sor(db, 'select borc::float b, urun_borcu_kg::float u from alim_ozeti where alim_id = $1', [id]);
  assert.deepEqual(o, { b: 0, u: 20000 });
});

test('alim_kaydet atomik: kalemlerden biri gecersizse hicbir satir kalmaz', async () => {
  const bozuk = gubreKalemi(); delete bozuk.kategori_id;
  const [a0, k0] = [await sayi('alimlar'), await sayi('alim_kalemleri')];
  await assert.rejects(kaydet(taslak({}, [gubreKalemi(), bozuk])));
  assert.equal(await sayi('alimlar'), a0);
  assert.equal(await sayi('alim_kalemleri'), k0);
});

test('iptal edilen alim alim_ozeti ve fiyat gecmisinde gorunmez, odeme kabul etmez', async () => {
  const id = await kaydet(taslak({ tarih: '2026-10-15' }));
  await sor(db, 'update alimlar set iptal = true where id = $1', [id]);
  assert.equal((await sor(db, 'select count(*)::int c from alim_ozeti where alim_id = $1', [id]))[0].c, 0);
  assert.equal((await sor(db, 'select count(*)::int c from girdi_fiyat_gecmisi where alim_id = $1', [id]))[0].c, 0);
  await assert.rejects(sor(db, "insert into odemeler (alim_id, tarih, tutar, yontem) values ($1, '2026-11-25', 10, 'nakit')", [id]), /İptal edilmiş alıma ödeme girilemez\./);
});

test('vade_durumu: vadesiz / bekliyor / yaklasiyor / gecikti', async () => {
  const bugun = (await sor(db, 'select bugun()::text d'))[0].d;
  const gun = async (n) => (await sor(db, "select ($1::date + $2::int)::text d", [bugun, n]))[0].d;
  const dur = async (t) => (await sor(db, 'select vade_durumu v from alim_ozeti where alim_id = $1', [await kaydet(t)]))[0].v;
  assert.equal(await dur(taslak({ tarih: bugun })), 'vadesiz');
  const vadeli = async (n) => taslak({ tarih: await gun(-30), odeme_sekli: 'vadeli', vade_tarihi: await gun(n), faiz_yillik_yuzde: 0 });
  assert.equal(await dur(await vadeli(60)), 'bekliyor');
  assert.equal(await dur(await vadeli(14)), 'yaklasiyor');
  assert.equal(await dur(await vadeli(-1)), 'gecikti');
});
