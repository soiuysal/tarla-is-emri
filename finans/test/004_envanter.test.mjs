import { test } from 'node:test';
import assert from 'node:assert/strict';
import { yeniVeritabani, sor } from './yardimci.mjs';

async function ortam() {
  const db = await yeniVeritabani();
  const [ted] = await sor(db, "insert into muhataplar (ad, tur) values ('Tarım Kredi', 'tedarikci') returning id");
  await db.exec(`insert into tarlalar (tarla_id, ad, mahsul, alan_da) values
    ('T001', 'A', 'Buğday', 758.7), ('T002', 'B', 'Ayçiçeği', 283.6)`);
  const kat = {};
  for (const k of await sor(db, 'select id, ad from gider_kategorileri')) kat[k.ad] = k.id;
  const girdi = async (ad, kategori = 'Gübre', birim = 'kg', stoklu = true) =>
    (await sor(db, 'insert into girdiler (ad, kategori, birim, stoklu) values ($1, $2, $3, $4) returning id', [ad, kategori, birim, stoklu]))[0].id;
  const o = { db, ted: ted.id, kat };
  o.girdi = girdi;
  o.kaydet = (t) => sor(db, 'select alim_kaydet($1::jsonb) as id', [JSON.stringify(t)]).then((r) => r[0].id);
  /** miktar x birimFiyat tutarli tek stoklu kalem; kategori adi girdinin kategorisiyle ayni */
  const birimi = async (id) => (await sor(db, 'select birim from girdiler where id = $1', [id]))[0].birim;
  o.giris = async (girdiId, tarih, miktar, birimFiyat, katAd = 'Gübre', ek = {}) => o.kaydet({
    tarih, muhatap_id: ted.id, odeme_sekli: 'nakit', ...ek,
    kalemler: [{ girdi_id: girdiId, kategori_id: kat[katAd], miktar, birim: await birimi(girdiId), taban_miktar: miktar,
                 birim_fiyat: birimFiyat, tutar: miktar * birimFiyat, mahsul: 'Genel' }],
  });
  o.say = (girdiId, tarih, sayilan, acilis = false, maliyet = null) =>
    sor(db, 'select sayim_kaydet($1, $2, $3, $4, $5) as id', [girdiId, tarih, sayilan, acilis, maliyet]).then((r) => r[0].id);
  o.ort = async (girdiId, tarih) => Number((await sor(db, 'select ortalama_maliyet($1, $2)::float v', [girdiId, tarih]))[0].v);
  o.stok = async (girdiId, tarih) => Number((await sor(db, 'select stok_miktari($1, $2)::float v', [girdiId, tarih]))[0].v);
  o.dagilim = (girdiId) => sor(db, `select d.mahsul, d.miktar::float m, d.tutar::float t from kullanim_dagitimlari d
      join stok_hareketleri h on h.id = d.hareket_id where h.girdi_id = $1 order by d.mahsul`, [girdiId]);
  return o;
}
const yakin = (a, b, tol = 0.011) => assert.ok(Math.abs(a - b) <= tol, `${a} != ${b} (±${tol})`);

/** Plandaki ana senaryo: acilis 0, 15.000 kg x 40, 20.000 kg x 44. */
async function anaSenaryo(o) {
  const g = await o.girdi('DAP');
  await o.say(g, '2026-10-01', 0, true, 0);
  await o.giris(g, '2026-11-20', 15000, 40);
  await o.giris(g, '2026-12-10', 20000, 44);
  return g;
}

test('agirlikli ortalama maliyet: 15.000 kg x 40 + 20.000 kg x 44 -> 42,2857; stok 35.000', async () => {
  const o = await ortam();
  const g = await anaSenaryo(o);
  yakin(await o.ort(g, '2026-12-31'), 42.285714, 1e-5);
  assert.equal((await o.ort(g, '2026-12-31')).toFixed(2), '42.29');
  assert.equal(await o.stok(g, '2026-12-31'), 35000);
  yakin(await o.ort(g, '2026-11-30'), 40, 1e-9);        // ikinci giristen once
  assert.equal(await o.stok(g, '2026-11-30'), 15000);
});

test('ilk giris acilis olmadan: ortalama = giris fiyati', async () => {
  const o = await ortam();
  const g = await o.girdi('Üre');
  await o.giris(g, '2026-11-20', 1000, 38);
  assert.equal(await o.ort(g, '2026-11-20'), 38);
});

test('sayim 8.000 kg -> kullanim -27.000 kg, dagitim toplami miktar ve tutara esit', async () => {
  const o = await ortam();
  const g = await anaSenaryo(o);
  await o.say(g, '2027-03-01', 8000);
  const [h] = await sor(o.db, "select tur, miktar::float m, birim_maliyet::float c from stok_hareketleri where girdi_id = $1 and tur = 'kullanim'", [g]);
  assert.equal(h.tur, 'kullanim'); assert.equal(h.m, -27000);
  yakin(h.c, 42.285714, 1e-5);
  const d = await o.dagilim(g);
  yakin(d.reduce((s, x) => s + x.m, 0), 27000, 0.0005);
  yakin(d.reduce((s, x) => s + x.t, 0), 1141714.29, 0.005);
  assert.equal(await o.stok(g, '2027-03-01'), 8000);
});

test('kullanim ortalamayi degistirmez; sonraki giris yeni ortalamayi olusturur', async () => {
  const o = await ortam();
  const g = await anaSenaryo(o);
  const once = await o.ort(g, '2026-12-31');
  await o.say(g, '2027-03-01', 8000);
  yakin(await o.ort(g, '2027-03-01'), once, 1e-9);
  await o.giris(g, '2027-04-01', 10000, 50);
  yakin(await o.ort(g, '2027-04-01'), (8000 * once + 10000 * 50) / 18000, 1e-6);
});

test('dagitim: dozu 0 olan mahsul pay almaz (hepsi bugdaya)', async () => {
  const o = await ortam();
  const g = await anaSenaryo(o);
  await o.db.query("insert into girdi_dozlari (girdi_id, mahsul, doz_da) values ($1, 'Buğday', 20.5), ($1, 'Ayçiçeği', 0)", [g]);
  await o.say(g, '2027-03-01', 8000);
  const d = await o.dagilim(g);
  assert.equal(d.length, 1);
  assert.equal(d[0].mahsul, 'Buğday'); yakin(d[0].m, 27000, 0.0005);
});

test('dagitim: doz x alan oraninda; son satira yuvarlama farki, toplam tam esit', async () => {
  const o = await ortam();
  const g = await anaSenaryo(o);
  await o.db.query("insert into girdi_dozlari (girdi_id, mahsul, doz_da) values ($1, 'Buğday', 20.5), ($1, 'Ayçiçeği', 10)", [g]);
  await o.say(g, '2027-03-01', 8000);
  const d = await o.dagilim(g);
  const wb = 758.7 * 20.5, wa = 283.6 * 10;
  yakin(d.find((x) => x.mahsul === 'Buğday').m, 27000 * wb / (wb + wa), 0.001);
  yakin(d.find((x) => x.mahsul === 'Ayçiçeği').m, 27000 * wa / (wb + wa), 0.001);
  assert.equal(Number(d.reduce((s, x) => s + x.m, 0).toFixed(3)), 27000);
  assert.equal(Number(d.reduce((s, x) => s + x.t, 0).toFixed(2)), 1141714.29);
});

test('dagitim: doz tanimsiz girdi tek satir Genel', async () => {
  const o = await ortam();
  const g = await anaSenaryo(o);
  await o.say(g, '2027-03-01', 8000);
  const d = await o.dagilim(g);
  assert.equal(d.length, 1); assert.equal(d[0].mahsul, 'Genel');
});

test('mazot dagitimi: katsayi x gecis x alan', async () => {
  const o = await ortam();
  const g = await o.girdi('Mazot', 'Mazot', 'L');
  await o.giris(g, '2026-10-05', 10000, 50, 'Mazot');
  await o.db.exec(`insert into mazot_katsayilari (mahsul, islem, litre_da, gecis_sayisi) values
    ('Buğday', 'Pulluk', 1.8, 1), ('Buğday', 'Diskaro', 1.0, 2), ('Ayçiçeği', 'Pulluk', 1.8, 1)`);
  await o.say(g, '2026-12-01', 4000);          // 6.000 l kullanildi
  const d = await o.dagilim(g);
  const wb = (1.8 * 1 + 1.0 * 2) * 758.7, wa = 1.8 * 283.6;
  yakin(d.find((x) => x.mahsul === 'Buğday').m, 6000 * wb / (wb + wa), 0.001);
  yakin(d.find((x) => x.mahsul === 'Ayçiçeği').m, 6000 * wa / (wb + wa), 0.001);
  yakin(d.reduce((s, x) => s + x.t, 0), 6000 * 50, 0.005);
});

test('sayilan > beklenen: duzeltme hareketi, dagitim yok, maliyet artmaz', async () => {
  const o = await ortam();
  const g = await anaSenaryo(o);
  const ort = await o.ort(g, '2026-12-31');
  await o.say(g, '2027-03-01', 36000);        // beklenen 35.000
  const [h] = await sor(o.db, "select tur, miktar::float m from stok_hareketleri where girdi_id = $1 and tur = 'duzeltme'", [g]);
  assert.equal(h.m, 1000);
  assert.equal((await o.dagilim(g)).length, 0);
  assert.equal(await o.stok(g, '2027-03-01'), 36000);
  yakin(await o.ort(g, '2027-03-01'), ort, 1e-9);
});

test('sayilan = beklenen: hareket yok, sayim kaydi var', async () => {
  const o = await ortam();
  const g = await anaSenaryo(o);
  const once = (await sor(o.db, 'select count(*)::int c from stok_hareketleri where girdi_id = $1', [g]))[0].c;
  await o.say(g, '2027-03-01', 35000);
  assert.equal((await sor(o.db, 'select count(*)::int c from stok_hareketleri where girdi_id = $1', [g]))[0].c, once);
  assert.equal((await sor(o.db, 'select count(*)::int c from sayimlar where girdi_id = $1', [g]))[0].c, 2);
});

test('iptal edilen alim stogu dusurur', async () => {
  const o = await ortam();
  const g = await anaSenaryo(o);
  const id = await o.giris(g, '2027-01-10', 5000, 45);
  assert.equal(await o.stok(g, '2027-01-31'), 40000);
  await o.db.query('update alimlar set iptal = true where id = $1', [id]);
  assert.equal(await o.stok(g, '2027-01-31'), 35000);
});

test('mahsup alimi ve stoksuz kalem stok hareketi uretmez', async () => {
  const o = await ortam();
  const g = await o.girdi('Üre');
  await o.giris(g, '2026-11-20', 1000, 38, 'Gübre', { odeme_sekli: 'mahsup' });
  assert.equal(await o.stok(g, '2026-12-31'), 0);
  const hiz = await o.girdi('Hizmet', 'Hizmet', 'da', false);
  await o.kaydet({ tarih: '2026-11-20', odeme_sekli: 'nakit', kalemler: [{ girdi_id: hiz, kategori_id: o.kat['Biçerdöver ve hizmet alımı'], miktar: 10, birim: 'da', birim_fiyat: 100, tutar: 1000, mahsul: 'Buğday' }] });
  assert.equal((await sor(o.db, 'select count(*)::int c from stok_hareketleri where girdi_id = $1', [hiz]))[0].c, 0);
});

test('acilis sayimi: birim maliyet zorunlu ve yalnizca ilk hareket olabilir', async () => {
  const o = await ortam();
  const g = await o.girdi('Tohum');
  await assert.rejects(o.say(g, '2026-10-01', 500, true), /Açılış sayımında birim maliyet gerekli\./);
  await o.say(g, '2026-10-01', 500, true, 30);
  assert.equal(await o.stok(g, '2026-10-02'), 500);
  assert.equal(await o.ort(g, '2026-10-02'), 30);
  await assert.rejects(o.say(g, '2026-10-05', 100, true, 30), /Açılış sayımı yalnızca ilk sayım olabilir\./);
});

test('stok_ozeti: miktar, ortalama maliyet ve deger (bugunun durumu)', async () => {
  const o = await ortam();
  const g = await o.girdi('DAP');
  await o.giris(g, '2025-11-20', 15000, 40);      // gecmis tarihli: bugun() icinde
  await o.giris(g, '2025-12-10', 20000, 44);
  const [s] = await sor(o.db, 'select ad, birim, miktar::float m, ortalama_maliyet::float o, deger::float d from stok_ozeti where girdi_id = $1', [g]);
  assert.equal(s.ad, 'DAP'); assert.equal(s.birim, 'kg'); assert.equal(s.m, 35000);
  yakin(s.o, 42.285714, 1e-5); yakin(s.d, 35000 * 42.285714, 0.5);
});

// --- Son inceleme duzeltmeleri (I2, I3) ---
test('son sayimdan once tarihli sayim reddedilir (kullanim iki kez sayilmaz)', async () => {
  const o = await ortam();
  const g = await o.girdi('DAP');
  await o.giris(g, '2026-10-01', 1000, 50);
  await o.say(g, '2027-03-01', 400);
  await assert.rejects(() => o.say(g, '2027-02-01', 700), /Sayım tarihi son sayımdan önce olamaz\./);
  await o.say(g, '2027-03-01', 350); // ayni gun serbest
  assert.equal(await o.stok(g, '2027-03-01'), 350);
});

test('sayimdan once tarihli stoklu alim reddedilir', async () => {
  const o = await ortam();
  const g = await o.girdi('DAP');
  await o.giris(g, '2026-10-01', 1000, 50);
  await o.say(g, '2027-03-01', 400);
  await assert.rejects(() => o.giris(g, '2027-02-15', 500, 50), /sayım var; daha eski tarihli alım girilemez\./);
  await o.giris(g, '2027-03-01', 500, 50); // sayim gunu serbest
});

test('sayimdan sonra, stoku etkileyen alim iptal edilemez; sayimdan once iptal edilebilir', async () => {
  const o = await ortam();
  const g = await o.girdi('DAP');
  const a1 = await o.giris(g, '2026-10-01', 1000, 50);
  const a2 = await o.giris(g, '2026-10-01', 1000, 50); // mukerrer
  await sor(o.db, 'update alimlar set iptal = true where id = $1', [a2]); // sayimdan once: serbest
  assert.equal(await o.stok(g, '2026-10-02'), 1000);
  await o.say(g, '2026-11-01', 0);
  await assert.rejects(() => sor(o.db, 'update alimlar set iptal = true where id = $1', [a1]),
    /sonradan sayım yapılmış; alım iptal edilemez\./);
});

test('ortalama_maliyet negatif/sifir stokta sifira bolmez', async () => {
  const o = await ortam();
  const g = await o.girdi('DAP');
  await sor(o.db, "insert into stok_hareketleri (girdi_id, tarih, tur, miktar, birim_maliyet) values ($1, '2026-10-01', 'giris', 1000, 50), ($1, '2026-10-02', 'kullanim', -1000, 50), ($1, '2026-10-03', 'kullanim', -500, 50), ($1, '2026-10-04', 'giris', 500, 60)", [g]);
  assert.equal(await o.ort(g, '2026-10-05'), 60);
});

test('sayim tarihi alimdan once olamaz: 0 sayimi sessizce yutulmaz', async () => {
  const o = await ortam();
  const g = await o.girdi('Tohum');
  await o.giris(g, '2026-11-20', 15000, 40);
  await assert.rejects(o.say(g, '2026-11-15', 0), /stok hareketi var/);
  await o.say(g, '2026-12-21', 0);
  assert.equal(await o.stok(g, '2026-12-21'), 0);
});
