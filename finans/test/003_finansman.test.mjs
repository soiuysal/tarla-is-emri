import { test } from 'node:test';
import assert from 'node:assert/strict';
import { yeniVeritabani, sor } from './yardimci.mjs';

/** Taze veritabani: iki mahsul, satis tarihleri, %25 oran (2026-11-01'den). */
async function ortam({ oran = true, satis = true } = {}) {
  const db = await yeniVeritabani();
  const [ted] = await sor(db, "insert into muhataplar (ad, tur) values ('Tarım Kredi', 'tedarikci') returning id");
  await db.exec(`insert into tarlalar (tarla_id, ad, mahsul, alan_da) values
    ('T001', 'A', 'Buğday', 758.7), ('T002', 'B', 'Ayçiçeği', 283.6)`);
  const [dap] = await sor(db, "insert into girdiler (ad, kategori, birim, stoklu) values ('DAP', 'Gübre', 'kg', true) returning id");
  const kat = {};
  for (const k of await sor(db, 'select id, ad from gider_kategorileri')) kat[k.ad] = k.id;
  const [sezon] = await sor(db, "select sezon_garanti('2026-11-20') as id");
  if (satis) {
    await sor(db, "insert into mahsul_satis_tarihleri (sezon_id, mahsul, satis_tarihi) values ($1, 'Buğday', '2027-07-20'), ($1, 'Ayçiçeği', '2027-09-15')", [sezon.id]);
  }
  if (oran) await db.exec("insert into finansman_oranlari (gecerli_tarih, yillik_yuzde) values ('2026-11-01', 25)");
  const o = { db, ted: ted.id, dap: dap.id, kat, sezon: sezon.id };
  o.kaydet = (t) => sor(db, 'select alim_kaydet($1::jsonb) as id', [JSON.stringify(t)]).then((r) => r[0].id);
  // Stoksuz hizmet kalemi (girdisiz), tutar = tek kalem
  o.hizmet = (tutar, mahsul = 'Buğday') => ({ kategori_id: kat['Biçerdöver ve hizmet alımı'], aciklama: 'Hizmet', miktar: 1, birim: 'adet', birim_fiyat: tutar, tutar, mahsul });
  o.alim = (ek = {}, kalemler = [o.hizmet(100000)]) => o.kaydet({ tarih: '2026-11-20', muhatap_id: ted.id, odeme_sekli: 'nakit', kalemler, ...ek });
  o.ode = (alimId, tarih, tutar, yontem = 'havale') => sor(db, 'insert into odemeler (alim_id, tarih, tutar, yontem) values ($1, $2, $3, $4) returning id', [alimId, tarih, tutar, yontem]).then((r) => r[0].id);
  o.stoksuz = (odemeId, bugun = null) => sor(db, 'select mahsul, firsat_tl::float f from firsat_maliyeti_stoksuz($1, $2) order by mahsul', [odemeId, bugun]);
  return o;
}
const yakin = (a, b, tol = 0.02) => assert.ok(Math.abs(a - b) <= tol, `${a} != ${b} (±${tol})`);

test('vade faizi ve odenecek toplam: 600.000 TL, %25, 365 gun -> 150.000 / 750.000', async () => {
  const o = await ortam();
  const id = await o.alim({ odeme_sekli: 'vadeli', vade_tarihi: '2027-11-20', faiz_yillik_yuzde: 25 }, [o.hizmet(600000)]);
  const [r] = await sor(o.db, 'select vade_faizi($1)::float v, alim_odenecek_toplam($1)::float t', [id]);
  assert.deepEqual(r, { v: 150000, t: 750000 });
  const [oz] = await sor(o.db, 'select vade_faizi::float v, odenecek_toplam::float t, borc::float b from alim_ozeti where alim_id = $1', [id]);
  assert.deepEqual(oz, { v: 150000, t: 750000, b: 750000 });
});

test('vade faizi nakit alimda 0, odeme faizi degistirmez (sabit sozlesme tutari)', async () => {
  const o = await ortam();
  const nakit = await o.alim();
  assert.equal((await sor(o.db, 'select vade_faizi($1)::float v', [nakit]))[0].v, 0);
  const vadeli = await o.alim({ odeme_sekli: 'vadeli', vade_tarihi: '2027-11-20', faiz_yillik_yuzde: 25 }, [o.hizmet(600000)]);
  await o.ode(vadeli, '2026-12-01', 100000);
  assert.equal((await sor(o.db, 'select vade_faizi($1)::float v', [vadeli]))[0].v, 150000);
});

test('firsat maliyeti: 100.000 TL pesin odeme, satisa 200 gun, %25 -> 13.698,63', async () => {
  const o = await ortam();
  await o.db.exec("update mahsul_satis_tarihleri set satis_tarihi = date '2026-12-31' + 200 where mahsul = 'Buğday'");
  const id = await o.alim({ tarih: '2026-12-31' });
  const odeme = await o.ode(id, '2026-12-31', 100000);
  const satirlar = await o.stoksuz(odeme);
  assert.equal(satirlar.length, 1);
  assert.equal(satirlar[0].mahsul, 'Buğday');
  yakin(satirlar[0].f, 13698.63);
});

test('firsat maliyeti: satis tarihi odemeden onceyse 0', async () => {
  const o = await ortam();
  await o.db.exec("update mahsul_satis_tarihleri set satis_tarihi = '2026-12-01' where mahsul = 'Buğday'");
  const id = await o.alim({ tarih: '2026-12-31' });
  const odeme = await o.ode(id, '2026-12-31', 100000);
  assert.equal((await o.stoksuz(odeme))[0].f, 0);
});

test('firsat maliyeti: mahsup odemesi ve mahsup alimi icin hesaplanmaz', async () => {
  const o = await ortam();
  const id = await o.alim();
  const mahsupOdeme = await o.ode(id, '2026-11-25', 1000, 'mahsup');
  assert.equal((await o.stoksuz(mahsupOdeme)).length, 0);
  const id2 = await o.alim({ odeme_sekli: 'mahsup' });
  const odeme2 = await o.ode(id2, '2026-11-25', 1000, 'havale');
  assert.equal((await o.stoksuz(odeme2)).length, 0);
});

test('oran tarihcesi: odeme gunundeki oran kullanilir', async () => {
  const o = await ortam();
  await o.db.exec("insert into finansman_oranlari (gecerli_tarih, yillik_yuzde) values ('2027-02-01', 30)");
  assert.equal((await sor(o.db, "select finansman_orani('2026-11-20')::float r"))[0].r, 25);
  assert.equal((await sor(o.db, "select finansman_orani('2027-02-15')::float r"))[0].r, 30);
  assert.equal((await sor(o.db, "select finansman_orani('2027-02-01')::float r"))[0].r, 30);
  const id = await o.alim();
  const odeme = await o.ode(id, '2026-11-20', 100000);
  const once = (await o.stoksuz(odeme))[0].f;
  yakin(once, 100000 * 0.25 * 242 / 365);
  await o.db.exec("insert into finansman_oranlari (gecerli_tarih, yillik_yuzde) values ('2027-06-01', 40)");
  assert.equal((await o.stoksuz(odeme))[0].f, once);
});

test('oran satiri yoksa Turkce hata', async () => {
  const o = await ortam({ oran: false });
  await assert.rejects(sor(o.db, "select finansman_orani('2026-11-20')"), /Finansman oranı tanımlı değil\./);
  await assert.rejects(sor(o.db, "select firsat_hesapla(1000, '2026-11-20', '2027-07-20')"), /Finansman oranı tanımlı değil\./);
});

test('mahsul satis tarihi tanimsizsa Turkce hata', async () => {
  const o = await ortam({ satis: false });
  const id = await o.alim();
  const odeme = await o.ode(id, '2026-11-20', 100000);
  await assert.rejects(o.stoksuz(odeme), /Mahsul için satış tarihi tanımlı değil\./);
});

test('bugune kadar isleyen: odemeden 100 gun sonra 6.849,32; satistan sonraki bugun = tahmini', async () => {
  const o = await ortam();
  const id = await o.alim();
  const odeme = await o.ode(id, '2026-11-20', 100000);
  const bugune = (await o.stoksuz(odeme, '2027-02-28'))[0].f;      // 100 gun sonra
  yakin(bugune, 6849.32);
  const tahmini = (await o.stoksuz(odeme))[0].f;
  yakin(tahmini, 100000 * 0.25 * 242 / 365);
  const sonra = (await o.stoksuz(odeme, '2028-01-01'))[0].f;
  assert.equal(sonra, tahmini);
});

test('Genel kalem mahsul alani oraninda, her mahsul kendi satis tarihiyle dagilir', async () => {
  const o = await ortam();
  const id = await o.alim({}, [o.hizmet(100000, 'Genel')]);
  const odeme = await o.ode(id, '2026-11-20', 100000);
  const r = await o.stoksuz(odeme);
  assert.deepEqual(r.map((x) => x.mahsul), ['Ayçiçeği', 'Buğday']);
  const toplam = 758.7 + 283.6;
  const bugday = 100000 * 758.7 / toplam * 0.25 * 242 / 365;      // 2027-07-20
  const aycicegi = 100000 * 283.6 / toplam * 0.25 * 299 / 365;     // 2027-09-15
  yakin(r.find((x) => x.mahsul === 'Buğday').f, bugday);
  yakin(r.find((x) => x.mahsul === 'Ayçiçeği').f, aycicegi);
});

test('stoklu girdi kalemi firsat_maliyeti_stoksuz icinde yer almaz', async () => {
  const o = await ortam();
  const dap = { girdi_id: o.dap, kategori_id: o.kat['Gübre'], miktar: 1, birim: 'parti', taban_miktar: 1000, birim_fiyat: 60000, tutar: 60000, mahsul: 'Buğday' };
  const id = await o.alim({}, [dap, o.hizmet(40000)]);
  const odeme = await o.ode(id, '2026-11-20', 100000);
  const r = await o.stoksuz(odeme);
  yakin(r[0].f, 40000 * 0.25 * 242 / 365);
});

test('vade kiyasi: vade satistan sonra -> vadeli 150.000, pesin 99.452,05, fark +50.547,95', async () => {
  const o = await ortam();
  const id = await o.alim({ odeme_sekli: 'vadeli', vade_tarihi: '2027-11-20', faiz_yillik_yuzde: 25 }, [o.hizmet(600000)]);
  const [k] = await sor(o.db, 'select vadeli_ek_maliyet::float v, pesin_ek_maliyet::float p, fark::float f from vade_kiyasi($1)', [id]);
  yakin(k.v, 150000, 0.005); yakin(k.p, 99452.05, 0.005); yakin(k.f, 50547.95, 0.01);
});

test('vade kiyasi: vade satistan once (2027-03-20) -> vadeli ~103.572,90, fark ~4.120,85', async () => {
  const o = await ortam();
  const id = await o.alim({ odeme_sekli: 'vadeli', vade_tarihi: '2027-03-20', faiz_yillik_yuzde: 25 }, [o.hizmet(600000)]);
  assert.equal((await sor(o.db, 'select vade_faizi($1)::float v', [id]))[0].v, 49315.07);
  const [k] = await sor(o.db, 'select vadeli_ek_maliyet::float v, pesin_ek_maliyet::float p, fark::float f from vade_kiyasi($1)', [id]);
  yakin(k.v, 103572.90, 0.02); yakin(k.p, 99452.05, 0.005); yakin(k.f, 4120.85, 0.03);
});

test('vade kiyasi: faiz firsat oranindan dusukse vade avantajli (fark negatif)', async () => {
  const o = await ortam();
  const id = await o.alim({ odeme_sekli: 'vadeli', vade_tarihi: '2027-03-20', faiz_yillik_yuzde: 5 }, [o.hizmet(600000)]);
  const [k] = await sor(o.db, 'select fark::float f from vade_kiyasi($1)', [id]);
  assert.ok(k.f < 0);
});

test('vade kiyasi yalnizca vadeli alimda', async () => {
  const o = await ortam();
  const id = await o.alim();
  await assert.rejects(sor(o.db, 'select * from vade_kiyasi($1)', [id]), /Vade kıyası yalnızca vadeli alımlarda yapılır\./);
});
