import { test } from 'node:test';
import assert from 'node:assert/strict';
import { yeniVeritabani, sor } from './yardimci.mjs';

/**
 * Elle hesapli kucuk sezon (2026-2027), oran %25 (2026-10-01'den):
 *  Tarlalar: Bugday 100 da (kendi) + 50 da (icar, kira alani 50) ; Aycicegi 50 da ; mahsulsuz tarla 30 da.
 *  Satis: Bugday 2027-07-10, Aycicegi 2027-09-15.
 *  1) DAP (stoklu) 1000 kg x 60 = 60.000 TL, 2026-11-20 tam odendi; sayim 2027-03-01: 500 kg kaldi -> 30.000 TL
 *     kullanildi (doz: Bugday 10, Aycicegi 0 -> hepsi Bugday); kullanilan oran 0,5.
 *  2) Bicerdover hizmeti, Bugday, 20.000 TL, 2026-11-20 odendi.
 *  3) Sofor ucreti (personel Ahmet), Genel, 12.000 TL, 2026-11-20, 6.000 TL odendi.
 *  4) Vadeli hizmet, Aycicegi, 40.000 TL, vade 2027-05-20, %25 (181 gun) -> vade faizi 4.958,90; odeme yok.
 *  5) Makine yatirimi, Genel, 100.000 TL, odendi (maliyete girmez).
 *  6) Kira: 15.000 TL sozlesme (Bugday icar tarlasi, 50 da), 2026-10-10 odendi.
 */
async function sezon({ sayim = true } = {}) {
  const db = await yeniVeritabani();
  const [ted] = await sor(db, "insert into muhataplar (ad, tur) values ('Tedarikçi', 'tedarikci') returning id");
  const [ahmet] = await sor(db, "insert into muhataplar (ad, tur) values ('Ahmet', 'sofor') returning id");
  const [sahip] = await sor(db, "insert into muhataplar (ad, tur) values ('Mehmet', 'mal_sahibi') returning id");
  const tid = async (kod, mahsul, alan, tur) =>
    (await sor(db, 'insert into tarlalar (tarla_id, ad, mahsul, alan_da, yonetim_turu) values ($1, $1, $2, $3, $4) returning id', [kod, mahsul, alan, tur]))[0].id;
  const tA = await tid('T1', 'Buğday', 100, 'kendi_yeri');
  const tB = await tid('T2', 'Buğday', 50, 'icar');
  await tid('T3', 'Ayçiçeği', 50, 'kendi_yeri');
  await tid('T4', null, 30, 'kendi_yeri');
  const kat = {};
  for (const k of await sor(db, 'select id, ad from gider_kategorileri')) kat[k.ad] = k.id;
  const [dap] = await sor(db, "insert into girdiler (ad, kategori, birim, stoklu) values ('DAP', 'Gübre', 'kg', true) returning id");
  await db.query("insert into girdi_dozlari (girdi_id, mahsul, doz_da) values ($1, 'Buğday', 10), ($1, 'Ayçiçeği', 0)", [dap.id]);
  const [s] = await sor(db, "select sezon_garanti('2026-11-20') as id");
  await db.exec("insert into finansman_oranlari (gecerli_tarih, yillik_yuzde) values ('2026-10-01', 25)");
  await db.query("insert into mahsul_satis_tarihleri (sezon_id, mahsul, satis_tarihi) values ($1, 'Buğday', '2027-07-10'), ($1, 'Ayçiçeği', '2027-09-15')", [s.id]);
  const kaydet = (t) => sor(db, 'select alim_kaydet($1::jsonb) as id', [JSON.stringify(t)]).then((r) => r[0].id);
  const ode = (id, tarih, tutar, yontem = 'havale') => sor(db, 'insert into odemeler (alim_id, tarih, tutar, yontem) values ($1, $2, $3, $4)', [id, tarih, tutar, yontem]);
  const k = (ad, tutar, mahsul, ek = {}) => ({ kategori_id: kat[ad], miktar: 1, birim: 'adet', birim_fiyat: tutar, tutar, mahsul, ...ek });
  const t0 = { tarih: '2026-11-20', muhatap_id: ted.id, odeme_sekli: 'nakit' };

  const a1 = await kaydet({ ...t0, kalemler: [{ girdi_id: dap.id, kategori_id: kat['Gübre'], miktar: 1000, birim: 'kg', taban_miktar: 1000, birim_fiyat: 60, tutar: 60000, mahsul: 'Genel' }] });
  await ode(a1, '2026-11-20', 60000);
  if (sayim) await sor(db, 'select sayim_kaydet($1, $2, $3)', [dap.id, '2027-03-01', 500]);
  const a2 = await kaydet({ ...t0, kalemler: [k('Biçerdöver ve hizmet alımı', 20000, 'Buğday')] });
  await ode(a2, '2026-11-20', 20000);
  const a3 = await kaydet({ ...t0, kalemler: [k('İşçilik - şoför/operatör', 12000, 'Genel', { personel_id: ahmet.id })] });
  await ode(a3, '2026-11-20', 6000);
  const a4 = await kaydet({ ...t0, odeme_sekli: 'vadeli', vade_tarihi: '2027-05-20', faiz_yillik_yuzde: 25, kalemler: [k('Biçerdöver ve hizmet alımı', 40000, 'Ayçiçeği')] });
  const a5 = await kaydet({ ...t0, kalemler: [k('Makine ve ekipman yatırımı', 100000, 'Genel')] });
  await ode(a5, '2026-11-20', 100000);
  const [kira] = await sor(db, "insert into kira_sozlesmeleri (muhatap_id, sezon_id, anlasilan_tutar, baslangic, bitis) values ($1, $2, 15000, '2026-09-01', '2027-08-31') returning id", [sahip.id, s.id]);
  await db.query('insert into kira_tarlalari (kira_id, tarla_id, kira_alani_da) values ($1, $2, 50)', [kira.id, tB]);
  await db.query("insert into kira_odemeleri (kira_id, tarih, tutar, yontem) values ($1, '2026-10-10', 15000, 'havale')", [kira.id]);

  const rapor = async (bugun = null) => {
    const r = await sor(db, `select mahsul, alan_da::float alan, alan_icar_da::float icar, ortak_tl::float ortak, kira_tl::float kira,
        kira_firsat_tl::float kira_f, vade_faizi_tl::float vade, firsat_maliyeti_tl::float firsat,
        tl_da_kendi::float kendi, tl_da_icar::float tl_icar from mahsul_maliyet_raporu($1, $2) order by mahsul`, [s.id, bugun]);
    return Object.fromEntries(r.map((x) => [x.mahsul, x]));
  };
  return { db, s: s.id, kat, ted: ted.id, ahmet: ahmet.id, dap: dap.id, a: { a1, a2, a3, a4, a5 }, kaydet, ode, k, t0, rapor };
}
const yakin = (a, b, tol = 0.05) => assert.ok(Math.abs(a - b) <= tol, `${a} != ${b} (±${tol})`);

test('mahsul maliyeti: Bugday ve Aycicegi elle hesapli TL/da (kendi yeri ve icar)', async () => {
  const o = await sezon();
  const r = await o.rapor();
  const bg = r['Buğday'], ay = r['Ayçiçeği'];
  assert.equal(bg.alan, 150); assert.equal(bg.icar, 50);
  assert.equal(ay.alan, 50); assert.equal(ay.icar, 0);
  // Bugday firsat: stoklu 4.767,12 + hizmet 3.178,08 + sofor payi 715,07
  yakin(bg.firsat, 4767.12 + 3178.08 + 715.07);
  yakin(bg.vade, 0);
  // ortak = kullanim 30.000 + hizmet 20.000 + sofor 9.000 + firsat
  yakin(bg.ortak, 30000 + 20000 + 9000 + bg.firsat);
  yakin(bg.kendi, bg.ortak / 150, 0.01);
  yakin(bg.kira, 15000); yakin(bg.kira_f, 2804.79);
  yakin(bg.tl_icar, bg.kendi + (15000 + 2804.79) / 50, 0.01);
  // Aycicegi: sofor 3.000 + hizmet 40.000 + vade faizi 4.958,90 + firsat (sofor payi 307,19)
  yakin(ay.vade, 4958.90); yakin(ay.firsat, 307.19);
  yakin(ay.ortak, 3000 + 40000 + 4958.90 + 307.19);
  assert.equal(ay.tl_icar, null);
  // yatirim (100.000 TL) hicbir sutuna girmez; mahsulsuz tarla satir uretmez
  assert.deepEqual(Object.keys(r).sort(), ['Ayçiçeği', 'Buğday']);
});

test('stoklu girdi: kullanilmayan kismin fırsat maliyeti mahsula degil stokta bekleyen para satirina gider', async () => {
  const o = await sezon();
  const [b] = await sor(o.db, 'select stokta_bekleyen_para($1)::float v', [o.s]);
  yakin(b.v, 5835.62);                                                     // 30.000 x .25 x 284/365
  const r = await o.rapor();
  yakin(r['Buğday'].firsat - (3178.08 + 715.07), 4767.12);                 // stoklu kullanilan yari
});

test('sayim yapilmadiysa kullanilan oran 0: tum tutar stokta bekleyen para', async () => {
  const o = await sezon({ sayim: false });
  const [b] = await sor(o.db, 'select stokta_bekleyen_para($1)::float v', [o.s]);
  yakin(b.v, 60000 * 0.25 * 284 / 365);                                    // 11.671,23
  const r = await o.rapor();
  yakin(r['Buğday'].firsat, 3178.08 + 715.07);
  yakin(r['Buğday'].ortak, 20000 + 9000 + r['Buğday'].firsat);              // stoklu maliyet henuz kullanilmadi
});

test('bugune kadar isleyen: p_bugun 2027-02-20 (92 gun)', async () => {
  const o = await sezon();
  const r = await o.rapor('2027-02-20');
  yakin(r['Buğday'].firsat, 30000 * 0.25 * 92 / 365 + 20000 * 0.25 * 92 / 365 + 4500 * 0.25 * 92 / 365);   // 3.434,24
  yakin(r['Ayçiçeği'].firsat, 1500 * 0.25 * 92 / 365);                                                       // 94,52
  yakin(r['Buğday'].kira_f, 15000 * 0.25 * 133 / 365);                                                       // 1.366,44
  const [b] = await sor(o.db, "select stokta_bekleyen_para($1, '2027-02-20')::float v", [o.s]);
  yakin(b.v, 30000 * 0.25 * 92 / 365);                                                                       // 1.890,41
  // satistan sonraki bir bugun = tahmini
  const tahmini = await o.rapor();
  const sonra = await o.rapor('2028-01-01');
  yakin(sonra['Buğday'].firsat, tahmini['Buğday'].firsat, 0.001);
});

test('oran degisimi: odemeden sonra yeni oran eklenince rapor degismez', async () => {
  const o = await sezon();
  const once = await o.rapor();
  await o.db.exec("insert into finansman_oranlari (gecerli_tarih, yillik_yuzde) values ('2027-01-01', 40)");
  const sonra = await o.rapor();
  assert.deepEqual(sonra, once);
});

test('iptal edilen alim hicbir rapora girmez', async () => {
  const o = await sezon();
  const once = await o.rapor();
  const id = await o.kaydet({ ...o.t0, kalemler: [o.k('Biçerdöver ve hizmet alımı', 50000, 'Buğday')] });
  await o.db.query('update alimlar set iptal = true where id = $1', [id]);
  assert.deepEqual(await o.rapor(), once);
  const kat = await sor(o.db, "select tutar::float t from kategori_ozeti($1) where kategori = 'Biçerdöver ve hizmet alımı'", [o.s]);
  assert.equal(kat[0].t, 60000);                                           // 20.000 + 40.000, iptal hariç
});

test('alani 0 olan mahsul raporda hata vermez, TL/da null', async () => {
  const o = await sezon();
  await o.db.exec("insert into tarlalar (tarla_id, ad, mahsul, alan_da) values ('T9', 'T9', 'Kanola', 0)");
  await o.kaydet({ ...o.t0, kalemler: [o.k('Biçerdöver ve hizmet alımı', 1000, 'Kanola')] });
  const r = await o.rapor();
  assert.equal(r['Kanola'].alan, 0);
  assert.equal(r['Kanola'].kendi, null); assert.equal(r['Kanola'].tl_icar, null);
  yakin(r['Kanola'].ortak, 1000);
  assert.ok(r['Buğday'].kendi > 0);
});

test('kategori_ozeti: toplam kalem toplamina esit, kategorisiz kalem yok', async () => {
  const o = await sezon();
  const toplam = (await sor(o.db, `select sum(k.tutar)::float t from alim_kalemleri k join alimlar a on a.id = k.alim_id
                                    where a.sezon_id = $1 and not a.iptal`, [o.s]))[0].t;
  const kat = await sor(o.db, 'select kategori, ust_kategori, tutar::float t from kategori_ozeti($1)', [o.s]);
  yakin(kat.reduce((s, x) => s + x.t, 0), toplam, 0.005);
  assert.equal(toplam, 60000 + 20000 + 12000 + 40000 + 100000);
  assert.equal((await sor(o.db, 'select count(*)::int c from alim_kalemleri where kategori_id is null'))[0].c, 0);
});

test('personel_ozeti: yalniz personel kategorileri; odenen = kalem x odenen/odenecek', async () => {
  const o = await sezon();
  await o.kaydet({ ...o.t0, odeme_sekli: 'vadeli', vade_tarihi: '2027-11-20', faiz_yillik_yuzde: 25,
    kalemler: [o.k('İşçilik - şoför/operatör', 10000, 'Buğday', { personel_id: o.ahmet })] });
  const [vid] = await sor(o.db, "select id from alimlar where odeme_sekli = 'vadeli' and vade_tarihi = '2027-11-20'");
  await o.ode(vid.id, '2027-01-01', 6250);                                // odenecek 12.500, yari odendi
  const r = await sor(o.db, 'select personel_id, ad, kategori, tutar::float t, odenen::float od from personel_ozeti($1)', [o.s]);
  assert.equal(r.length, 1);
  assert.equal(r[0].ad, 'Ahmet'); assert.equal(r[0].kategori, 'İşçilik - şoför/operatör');
  yakin(r[0].t, 22000, 0.001);                                            // 12.000 + 10.000
  yakin(r[0].od, 6000 + 5000, 0.001);
});

test('borc yaslandirma: kovalar dogru, odenmis alim hicbir kovada yok', async () => {
  const o = await sezon();
  const bugun = '2026-12-01';
  const alim = (tarih, vade, tutar, odeme = 'vadeli') => o.kaydet({ tarih, muhatap_id: o.ted, odeme_sekli: odeme, vade_tarihi: vade, faiz_yillik_yuzde: 0,
    kalemler: [o.k('Biçerdöver ve hizmet alımı', tutar, 'Buğday')] });
  await alim('2026-11-25', '2026-12-06', 1000);          // 5 gun sonra  -> 0-14 gun
  await alim('2026-11-25', '2026-12-31', 2000);          // 30 gun sonra -> 15-60 gun
  await alim('2026-11-25', '2026-11-28', 4000);          // 3 gun once   -> gecikmis
  const odenmis = await alim('2026-11-25', '2027-03-01', 8000);
  await o.ode(odenmis, '2026-11-26', 8000);
  const r = await sor(o.db, 'select kova, alim_sayisi::int n, borc::float b from borc_yaslandirma($1) order by kova', [bugun]);
  const m = Object.fromEntries(r.map((x) => [x.kova, x]));
  assert.deepEqual(Object.keys(m).sort(), ['0-14 gun', '15-60 gun', '60+ gun', 'gecikmis', 'vadesiz']);
  assert.equal(m['0-14 gun'].b, 1000); assert.equal(m['15-60 gun'].b, 2000);
  assert.equal(m['gecikmis'].b, 4000);
  // a4 (vadeli 40.000 + vade faizi 4.958,90, vade 2027-05-20) 60+ kovasinda
  assert.equal(m['60+ gun'].n, 1); yakin(m['60+ gun'].b, 44958.90, 0.01);
  // vadesiz: a1 (60.000) odendi, a2 odendi, a3 12.000 - 6.000 = 6.000 acik; a5 odendi
  assert.equal(m['vadesiz'].n, 1); assert.equal(m['vadesiz'].b, 6000);
});
