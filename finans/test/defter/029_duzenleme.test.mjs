import { test } from 'node:test';
import assert from 'node:assert/strict';
import { yeniVeritabani, goclerUygula, sor } from '../yardimci.mjs';

async function hazir() {
  const db = await yeniVeritabani({ sonGoc: '028' });
  await goclerUygula(db, { ilkGoc: '029' });
  const [m] = await sor(db, "insert into muhataplar (ad, tur) values ('Bayi A', 'tedarikci') returning id");
  const [k] = await sor(db, "select id from gider_kategorileri where ad = 'Mazot'");
  const [s] = await sor(db, "select sezon_garanti('2026-11-20') as id");
  return { db, bayi: m.id, kategori: k.id, sezon: s.id };
}
const taslak = (h, kalem, ekstra = {}) => ({
  tarih: '2026-11-01', muhatap_id: h.bayi, odeme_sekli: 'vadeli', vade_tarihi: '2027-03-01',
  kalemler: [{ kategori_id: h.kategori, aciklama: 'Gübre', tutar: 10000, ...kalem }], ...ekstra,
});
const kaydet = async (h, t) => (await sor(h.db, 'select alim_kaydet($1::jsonb) as id', [JSON.stringify(t)]))[0].id;
const duzelt = async (h, id, t) => (await sor(h.db, 'select alim_duzelt($1, $2::jsonb) as id', [id, JSON.stringify(t)]))[0].id;
const odeme = (h, alim, tutar) => sor(h.db,
  "insert into odemeler (alim_id, tarih, tutar, yontem) values ($1, '2026-11-05', $2, 'havale')", [alim, tutar]);
const alimSatiri = async (h, id) => (await sor(h.db, 'select * from alimlar where id = $1', [id]))[0];

test('alim_duzelt: yeni alim, eski iptal ve bagli, odemeler tasinir', async () => {
  const h = await hazir();
  const a = await kaydet(h, taslak(h, {}));
  await odeme(h, a, 3000);
  const b = await duzelt(h, a, taslak(h, { tutar: 12000 }));
  assert.equal((await alimSatiri(h, a)).iptal, true);
  const yeni = await alimSatiri(h, b);
  assert.equal(yeni.iptal, false);
  assert.equal(String(yeni.duzeltilen_alim_id), String(a));
  const o = await sor(h.db, 'select alim_id, iptal from odemeler');
  assert.equal(o.length, 1);
  assert.equal(String(o[0].alim_id), String(b));
  const [oz] = await sor(h.db, 'select alim_odenecek_toplam($1)::float as t', [b]);
  assert.equal(oz.t, 12000);
  const y = await sor(h.db, "select 1 from yukumlulukler where kod = $1", ['alim:' + a]);
  assert.equal(y.length, 0);
});

test('alim_duzelt: stok ve ortalama maliyet yeni miktarla', async () => {
  const h = await hazir();
  const [g] = await sor(h.db, "insert into girdiler (ad, birim, stoklu) values ('Üre', 'kg', true) returning id");
  const a = await kaydet(h, taslak(h, { girdi_id: g.id, miktar: 10000, birim: 'kg', tutar: 100000 }));
  await duzelt(h, a, taslak(h, { girdi_id: g.id, miktar: 8000, birim: 'kg', tutar: 80000 }));
  const [r] = await sor(h.db,
    "select stok_miktari($1, '2026-12-01')::float as m, ortalama_maliyet($1, '2026-12-01')::float as o", [g.id]);
  assert.equal(r.m, 8000);
  assert.equal(r.o, 10);
});

test('alim_duzelt: odenenin altina inen toplam reddedilir', async () => {
  const h = await hazir();
  const a = await kaydet(h, taslak(h, { tutar: 10000 }));
  await odeme(h, a, 5000);
  await assert.rejects(duzelt(h, a, taslak(h, { tutar: 4000 })),
    /5\.000,00 TL ödenmiş; yeni toplam 4\.000,00 TL bundan az olamaz/);
  assert.equal((await alimSatiri(h, a)).iptal, false);
  assert.equal((await sor(h.db, 'select count(*)::int c from alimlar'))[0].c, 1);
});

test('alim_duzelt: sayimdan sonra duzeltme reddedilir, hicbir sey degismez', async () => {
  const h = await hazir();
  const [g] = await sor(h.db, "insert into girdiler (ad, birim, stoklu) values ('Üre', 'kg', true) returning id");
  const a = await kaydet(h, taslak(h, { girdi_id: g.id, miktar: 100, birim: 'kg', tutar: 1000 }));
  await sor(h.db, "select sayim_kaydet($1, '2026-11-10', 90, false, null)", [g.id]);
  const once = (await sor(h.db, 'select count(*)::int c from alimlar'))[0].c;
  await assert.rejects(duzelt(h, a, taslak(h, { girdi_id: g.id, miktar: 80, birim: 'kg', tutar: 800 })), /sayım/);
  assert.equal((await sor(h.db, 'select count(*)::int c from alimlar'))[0].c, once);
  assert.equal((await alimSatiri(h, a)).iptal, false);
});

test('alim_duzelt: ikinci duzeltme zinciri korur', async () => {
  const h = await hazir();
  const a = await kaydet(h, taslak(h, {}));
  const b = await duzelt(h, a, taslak(h, { tutar: 11000 }));
  const c = await duzelt(h, b, taslak(h, { tutar: 12000 }));
  assert.equal((await alimSatiri(h, a)).iptal, true);
  assert.equal((await alimSatiri(h, b)).iptal, true);
  const sc = await alimSatiri(h, c);
  assert.equal(sc.iptal, false);
  assert.equal(String(sc.duzeltilen_alim_id), String(b));
  assert.equal(String((await alimSatiri(h, b)).duzeltilen_alim_id), String(a));
});

test('alim_duzelt: iptal edilmis ve pesin harcama alimi reddedilir', async () => {
  const h = await hazir();
  const a = await kaydet(h, taslak(h, {}));
  await sor(h.db, 'update alimlar set iptal = true where id = $1', [a]);
  await assert.rejects(duzelt(h, a, taslak(h, {})), /İptal edilmiş alım düzenlenemez/);
  const [p] = await sor(h.db, 'select pesin_harcama_kaydet($1::jsonb) as id', [JSON.stringify(
    { tarih: '2026-11-02', tutar: 500, yontem: 'nakit', kategori_id: h.kategori })]);
  await assert.rejects(duzelt(h, p.id, taslak(h, {})), /peşin harcama; peşin harcamayı düzenle/);
});

test('koruma: kredi, satis, kira odenenin altina inemez', async () => {
  const h = await hazir();
  const [kr] = await sor(h.db, `insert into krediler (banka, tutar, faiz_yillik_yuzde, kullanim_tarihi, vade_tarihi)
    values ('Banka B', 100000, 0, '2026-11-01', '2027-11-01') returning id`);
  await sor(h.db, "insert into kredi_odemeleri (kredi_id, tarih, tutar, yontem) values ($1, '2026-12-01', 40000, 'havale')", [kr.id]);
  await assert.rejects(sor(h.db, 'update krediler set tutar = 30000 where id = $1', [kr.id]), /40\.000,00 TL ödenmiş/);
  await sor(h.db, 'update krediler set tutar = 50000 where id = $1', [kr.id]);

  const [s] = await sor(h.db, `insert into satislar (sezon_id, mahsul, tarih, alici_id, miktar_ton, birim_fiyat, beklenen_tahsilat)
    values ($1, 'Buğday', '2026-11-01', $2, 20, 3000, '2026-12-01') returning id, net_tutar::float as n`, [h.sezon, h.bayi]);
  assert.equal(s.n, 60000);
  await sor(h.db, "insert into satis_tahsilatlari (satis_id, tarih, tutar, yontem) values ($1, '2026-11-20', 50000, 'havale')", [s.id]);
  await assert.rejects(sor(h.db, 'update satislar set miktar_ton = 15 where id = $1', [s.id]), /50\.000,00 TL tahsil edilmiş/);
  await sor(h.db, 'update satislar set miktar_ton = 18 where id = $1', [s.id]);

  const [ks] = await sor(h.db, `insert into kira_sozlesmeleri (muhatap_id, sezon_id, tur, anlasilan_tutar)
    values ($1, $2, 'kira', 20000) returning id`, [h.bayi, h.sezon]);
  await sor(h.db, "insert into kira_odemeleri (kira_id, tarih, tutar, yontem) values ($1, '2026-12-01', 15000, 'havale')", [ks.id]);
  await assert.rejects(sor(h.db, 'update kira_sozlesmeleri set anlasilan_tutar = 10000 where id = $1', [ks.id]), /15\.000,00 TL ödenmiş/);
  await sor(h.db, 'update kira_sozlesmeleri set anlasilan_tutar = 16000 where id = $1', [ks.id]);
});

test('tl_yaz: Turk bicimi', async () => {
  const h = await hazir();
  const [r] = await sor(h.db, 'select tl_yaz(1234567.5) a, tl_yaz(0) b, tl_yaz(999.999) c, tl_yaz(1000) d');
  assert.deepEqual([r.a, r.b, r.c, r.d], ['1.234.567,50', '0,00', '1.000,00', '1.000,00']);
});

// ---- islem_getir / islem_duzelt / pesin_harcama_duzelt ----
const j = (x) => JSON.stringify(x);
const iki_borc = async (h) => {
  const a = await kaydet(h, taslak(h, { tutar: 1000 }));
  const b = await kaydet(h, taslak(h, { tutar: 2000 }));
  const [r] = await sor(h.db, 'select odeme_kaydet($1::jsonb) as no', [j({
    yon: 'cikis', tarih: '2026-11-10', yontem: 'havale', muhatap_id: h.bayi,
    kapatmalar: [{ kod: 'alim:' + a, tutar: 1000 }, { kod: 'alim:' + b, tutar: 500 }] })]);
  return { a, b, no: r.no };
};
const pesin = async (h, tutar = 500) => (await sor(h.db, 'select pesin_harcama_kaydet($1::jsonb) as id', [j(
  { tarih: '2026-11-02', tutar, yontem: 'nakit', kategori_id: h.kategori, aciklama: 'Yakıt', not: 'fiş 12' })]))[0].id;
const krediOdemesi = async (h) => {
  const [kr] = await sor(h.db, `insert into krediler (banka, tutar, faiz_yillik_yuzde, kullanim_tarihi, vade_tarihi)
    values ('Banka B', 100000, 0, '2026-11-01', '2027-11-01') returning id`);
  const [r] = await sor(h.db, `select kredi_odemesi_ekle($1, '2026-12-01', 10000, 'havale', null, null) as id,
    (select islem_no from kredi_odemeleri order by id desc limit 1) as no`, [kr.id]);
  const [o] = await sor(h.db, 'select id, islem_no from kredi_odemeleri where kredi_id = $1', [kr.id]);
  return { kr: kr.id, odeme: o.id, no: o.islem_no };
};
const getir = async (h, no) => (await sor(h.db, 'select islem_getir($1) as r', [no]))[0].r;

test('islem_getir: odeme ve pesin harcama', async () => {
  const h = await hazir();
  const { a, b, no } = await iki_borc(h);
  const o = await getir(h, no);
  assert.equal(o.tur, 'odeme');
  assert.equal(o.yon, 'cikis');
  assert.equal(o.yontem, 'havale');
  assert.equal(o.pesin, null);
  assert.equal(o.satirlar.length, 2);
  assert.ok(o.satirlar.every((s) => s.kaynak === 'alim'));
  assert.deepEqual(o.satirlar.map((s) => String(s.kaynak_id)).sort(), [String(a), String(b)].sort());
  const p = await pesin(h);
  const [pn] = await sor(h.db, 'select islem_no from alimlar where id = $1', [p]);
  const g = await getir(h, pn.islem_no);
  assert.equal(g.tur, 'pesin');
  assert.equal(g.pesin.kategori_id, h.kategori);
  assert.equal(g.pesin.tutar, 500);
  assert.equal(g.pesin.tarih, '2026-11-02');
  assert.equal(g.pesin.yontem, 'nakit');
  assert.equal(g.pesin.aciklama, 'Yakıt');
  assert.equal(g.pesin.not, 'fiş 12');
  await assert.rejects(getir(h, '00000000-0000-0000-0000-000000000000'), /İşlem bulunamadı/);
  await sor(h.db, 'select islem_iptal($1)', [no]);
  await assert.rejects(getir(h, no), /İşlem bulunamadı/);
});

test('islem_duzelt: tek satirda tarih, yontem, not ve tutar degisir', async () => {
  const h = await hazir();
  const { kr, odeme, no } = await krediOdemesi(h);
  const [once] = await sor(h.db, 'select guncelleme_zamani gz, olusturma_zamani oz from kredi_odemeleri where id = $1', [odeme]);
  const [ik] = await sor(h.db, "select kalan::float k from yukumlulukler where kod = $1", ['kredi:' + kr]);
  const [r] = await sor(h.db, 'select islem_duzelt($1, $2::jsonb) as no', [no, j({ tarih: '2027-01-05', yontem: 'nakit', not: 'x', tutar: 8000 })]);
  assert.equal(r.no, no);
  const rows = await sor(h.db, 'select id, tarih::text t, yontem, notlar, tutar::float tu, guncelleme_zamani gz, olusturma_zamani oz from kredi_odemeleri');
  assert.equal(rows.length, 1);
  assert.equal(String(rows[0].id), String(odeme));
  assert.deepEqual([rows[0].t, rows[0].yontem, rows[0].notlar, rows[0].tu], ['2027-01-05', 'nakit', 'x', 8000]);
  assert.ok(new Date(rows[0].gz) > new Date(rows[0].oz));
  const [sk] = await sor(h.db, "select kalan::float k from yukumlulukler where kod = $1", ['kredi:' + kr]);
  assert.equal(sk.k - ik.k, 2000);
});

test('islem_duzelt: cok satirli islemde tutar degismez', async () => {
  const h = await hazir();
  const { no } = await iki_borc(h);
  await assert.rejects(sor(h.db, 'select islem_duzelt($1, $2::jsonb)', [no, j({ tutar: 1 })]), /birden çok borcu kapatıyor/);
  await sor(h.db, 'select islem_duzelt($1, $2::jsonb)', [no, j({ tarih: '2026-11-12', yontem: 'kart', not: 'yeni' })]);
  const rows = await sor(h.db, 'select tarih::text t, yontem, notlar from odemeler where islem_no = $1', [no]);
  assert.equal(rows.length, 2);
  assert.ok(rows.every((r) => r.t === '2026-11-12' && r.yontem === 'kart' && r.notlar === 'yeni'));
});

test('islem_duzelt: kurallar gecerli', async () => {
  const h = await hazir();
  const { no } = await krediOdemesi(h);
  await assert.rejects(sor(h.db, 'select islem_duzelt($1, $2::jsonb)', [no, j({ tutar: 999999 })]), /aşıyor/);
  const [o] = await sor(h.db, 'select tutar::float t, tarih::text d from kredi_odemeleri');
  assert.deepEqual([o.t, o.d], [10000, '2026-12-01']);
  const p = await pesin(h);
  const [pn] = await sor(h.db, 'select islem_no from alimlar where id = $1', [p]);
  await assert.rejects(sor(h.db, 'select islem_duzelt($1, $2::jsonb)', [pn.islem_no, j({ not: 'x' })]),
    /peşin harcama; peşin harcamayı düzenle/);
  await assert.rejects(sor(h.db, 'select islem_duzelt($1, $2::jsonb)', ['00000000-0000-0000-0000-000000000000', j({})]),
    /İşlem bulunamadı/);
});

test('pesin_harcama_duzelt: eski iptal, yeni kayit, borc kalmaz', async () => {
  const h = await hazir();
  const p = await pesin(h, 500);
  const [pn] = await sor(h.db, 'select islem_no from alimlar where id = $1', [p]);
  const [r] = await sor(h.db, 'select pesin_harcama_duzelt($1, $2::jsonb) as id', [pn.islem_no, j(
    { tarih: '2026-11-02', tutar: 700, yontem: 'nakit', kategori_id: h.kategori })]);
  assert.notEqual(String(r.id), String(p));
  assert.equal((await alimSatiri(h, p)).iptal, true);
  assert.equal((await sor(h.db, 'select count(*)::int c from odemeler where not iptal'))[0].c, 1);
  assert.equal((await sor(h.db, "select count(*)::int c from yukumlulukler where kod like 'alim:%' and kalan > 0"))[0].c, 0);
  const [t] = await sor(h.db, 'select sum(tutar)::float t from odemeler where not iptal');
  assert.equal(t.t, 700);
  const [d] = await sor(h.db, "select count(*)::int c from defter_hareketleri where tl_karsilik = 700 and durum = 'gerceklesen'");
  assert.ok(d.c >= 1);
  const { no } = await iki_borc(h);
  await assert.rejects(sor(h.db, 'select pesin_harcama_duzelt($1, $2::jsonb)', [no, j({ tarih: '2026-11-02', tutar: 1, yontem: 'nakit', kategori_id: h.kategori })]),
    /peşin harcama değil/);
});

test('islem_duzelt: not null notu siler, not anahtari yoksa not kalir', async () => {
  const h = await hazir();
  const { no } = await krediOdemesi(h);
  await sor(h.db, 'select islem_duzelt($1, $2::jsonb)', [no, j({ not: 'ilk' })]);
  await sor(h.db, 'select islem_duzelt($1, $2::jsonb)', [no, j({ yontem: 'nakit' })]);
  assert.equal((await sor(h.db, 'select notlar from kredi_odemeleri'))[0].notlar, 'ilk');
  await sor(h.db, 'select islem_duzelt($1, $2::jsonb)', [no, '{"not": null}']);
  assert.equal((await sor(h.db, 'select notlar from kredi_odemeleri'))[0].notlar, null);
});

test('pesin_harcama_duzelt: ikinci adim basarisizsa eski kayit ve defter degismez', async () => {
  const h = await hazir();
  const p = await pesin(h, 500);
  const [pn] = await sor(h.db, 'select islem_no from alimlar where id = $1', [p]);
  const durum = async () => ({
    alim: (await sor(h.db, 'select iptal from alimlar where id = $1', [p]))[0].iptal,
    odeme: await sor(h.db, 'select iptal from odemeler order by id'),
    defter: await sor(h.db, 'select count(*)::int c, coalesce(sum(tl_karsilik), 0)::float s from defter_hareketleri'),
  });
  const once = await durum();
  assert.equal(once.alim, false);
  for (const kotu of [{ kategori_id: 999999 }, { tutar: 0 }]) {
    await assert.rejects(sor(h.db, 'select pesin_harcama_duzelt($1, $2::jsonb)', [pn.islem_no,
      j({ tarih: '2026-11-02', tutar: 700, yontem: 'nakit', kategori_id: h.kategori, ...kotu })]));
    assert.deepEqual(await durum(), once);
  }
});

// ---- son inceleme: I1 tahsil_tarihi, I2 banka yeniden baglama ----
test('satis net tutari degisince tahsil_tarihi yenilenir', async () => {
  const h = await hazir();
  const [s] = await sor(h.db, `insert into satislar (sezon_id, mahsul, tarih, alici_id, miktar_ton, birim_fiyat, beklenen_tahsilat)
    values ($1, 'Buğday', '2026-11-01', $2, 20, 3000, '2026-12-01') returning id`, [h.sezon, h.bayi]);
  const tarih = async () => (await sor(h.db, 'select tahsil_tarihi::text as t from satislar where id = $1', [s.id]))[0].t;
  await sor(h.db, "insert into satis_tahsilatlari (satis_id, tarih, tutar, yontem) values ($1, '2026-11-20', 60000, 'havale')", [s.id]);
  assert.equal(await tarih(), '2026-11-20');
  await sor(h.db, 'update satislar set miktar_ton = 25 where id = $1', [s.id]);
  assert.equal(await tarih(), null);
  await sor(h.db, 'update satislar set miktar_ton = 20 where id = $1', [s.id]);
  assert.equal(await tarih(), '2026-11-20');
  // kismen tahsil edilmis satis, net tam tahsilata indirilince kapanir
  const [s2] = await sor(h.db, `insert into satislar (sezon_id, mahsul, tarih, alici_id, miktar_ton, birim_fiyat, beklenen_tahsilat)
    values ($1, 'Buğday', '2026-11-01', $2, 20, 3000, '2026-12-01') returning id`, [h.sezon, h.bayi]);
  await sor(h.db, "insert into satis_tahsilatlari (satis_id, tarih, tutar, yontem) values ($1, '2026-11-21', 50000, 'havale')", [s2.id]);
  assert.equal((await sor(h.db, 'select tahsil_tarihi from satislar where id = $1', [s2.id]))[0].tahsil_tarihi, null);
  await sor(h.db, 'update satislar set birim_fiyat = 2500 where id = $1', [s2.id]);
  assert.equal((await sor(h.db, 'select tahsil_tarihi::text as t from satislar where id = $1', [s2.id]))[0].t, '2026-11-21');
});

test('kredi duzenlenince banka adi ayni kaldikca kisi yeniden baglanmaz', async () => {
  const h = await hazir();
  const [kr] = await sor(h.db, `insert into krediler (banka, tutar, faiz_yillik_yuzde, kullanim_tarihi, vade_tarihi)
    values ('Ziraat Bankası', 100000, 0, '2026-11-01', '2027-11-01') returning id, muhatap_id`);
  await sor(h.db, "update muhataplar set ad = 'Ziraat Gelibolu' where id = $1", [kr.muhatap_id]);
  await sor(h.db, "update krediler set banka = 'Ziraat Bankası', tutar = 90000 where id = $1", [kr.id]);
  const [son] = await sor(h.db, 'select muhatap_id from krediler where id = $1', [kr.id]);
  assert.equal(String(son.muhatap_id), String(kr.muhatap_id));
  assert.equal((await sor(h.db, "select count(*)::int n from muhataplar where tur = 'kurum'"))[0].n, 1);
  // banka gercekten degisirse yeniden baglanir
  await sor(h.db, "update krediler set banka = 'Halkbank' where id = $1", [kr.id]);
  const [b] = await sor(h.db, 'select m.ad from krediler k join muhataplar m on m.id = k.muhatap_id where k.id = $1', [kr.id]);
  assert.equal(b.ad, 'Halkbank');
});
