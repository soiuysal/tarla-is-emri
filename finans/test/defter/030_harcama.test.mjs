import { test } from 'node:test';
import assert from 'node:assert/strict';
import { yeniVeritabani, goclerUygula, sor } from '../yardimci.mjs';

async function hazir() {
  const db = await yeniVeritabani({ sonGoc: '029' });
  await goclerUygula(db, { ilkGoc: '030' });
  const [m] = await sor(db, "insert into muhataplar (ad, tur) values ('Bayi A', 'tedarikci') returning id");
  const [b] = await sor(db, "insert into muhataplar (ad, tur) values ('Banka B', 'kurum') returning id");
  const kat = async (ad) => (await sor(db, 'select id from gider_kategorileri where ad = $1', [ad]))[0].id;
  await sor(db, "select sezon_garanti('2026-11-20')");
  return { db, bayi: m.id, banka: b.id, gubre: await kat('Gübre'), mazot: await kat('Mazot') };
}
const iki = (h, ekstra = {}) => ({
  tarih: '2026-11-01', muhatap_id: h.bayi, odeme_sekli: 'nakit',
  kalemler: [
    { kategori_id: h.gubre, aciklama: 'Üre', tutar: 6000 },
    { kategori_id: h.mazot, aciklama: 'Mazot', tutar: 4000 },
  ], ...ekstra,
});
const kaydet = async (h, t) => (await sor(h.db, 'select harcama_kaydet($1::jsonb) as id', [JSON.stringify(t)]))[0].id;
const duzelt = async (h, id, t) => (await sor(h.db, 'select harcama_duzelt($1, $2::jsonb) as id', [id, JSON.stringify(t)]))[0].id;
const getir = async (h, id, no = null) => (await sor(h.db, 'select harcama_getir($1, $2) as j', [id, no]))[0].j;
const alim = async (h, id) => (await sor(h.db, 'select * from alimlar where id = $1', [id]))[0];

test('ana_kalem: geri doldurma', async () => {
  const h = await hazir();
  const ana = async (ad) => (await sor(h.db, 'select ana_kalem from gider_kategorileri where ad = $1', [ad]))[0].ana_kalem;
  assert.equal(await ana('İşçilik - yevmiyeli'), 'İşçilik');
  assert.equal(await ana('İşçilik - şoför/operatör'), 'İşçilik');
  assert.equal(await ana('Yemek ve iaşe'), 'İşçilik');
  assert.equal(await ana('Nakliye'), 'Hizmet ve nakliye');
  assert.equal(await ana('Biçerdöver ve hizmet alımı'), 'Hizmet ve nakliye');
  assert.equal(await ana('Makine bakım-onarım ve yedek parça'), 'Makine ve bakım');
  assert.equal(await ana('Kredi faizi ve banka masrafı'), 'Faiz ve banka');
  assert.equal(await ana('Makine ve ekipman yatırımı'), 'Yatırım');
  assert.equal(await ana('Kira'), 'Kira');
  assert.equal(await ana('Gübre'), 'Gübre');
  assert.equal(await ana('TARSİM ve sigorta'), 'Genel');
  await sor(h.db, "insert into gider_kategorileri (ad, ust_kategori) values ('Yeni', 'Genel')");
  assert.equal(await ana('Yeni'), 'Genel');
});

test('harcama_kaydet: pesin iki kalem', async () => {
  const h = await hazir();
  const id = await kaydet(h, iki(h, { pesin: { yontem: 'nakit' } }));
  const a = await alim(h, id);
  assert.equal(a.odeme_sekli, 'nakit');
  assert.ok(a.islem_no);
  const o = await sor(h.db, 'select tutar::float t, islem_no, yontem from odemeler where alim_id = $1', [id]);
  assert.equal(o.length, 1);
  assert.equal(o[0].t, 10000);
  assert.equal(o[0].islem_no, a.islem_no);
  const y = await sor(h.db, "select kalan::float k from yukumlulukler where kod = $1", ['alim:' + id]);
  assert.ok(y.length === 0 || y[0].k === 0);
  const [acik] = await sor(h.db, "select count(*)::int c from yukumlulukler where kod = $1 and kalan > 0", ['alim:' + id]);
  assert.equal(acik.c, 0);
  const [n] = await sor(h.db, 'select alim_islem_iptal($1) as n', [a.islem_no]);
  assert.equal(n.n, 2);
  assert.equal((await alim(h, id)).iptal, true);
});

test('harcama_kaydet: gecersiz peşin yontem', async () => {
  const h = await hazir();
  await assert.rejects(kaydet(h, iki(h, { pesin: { yontem: 'senet' } })), /Ödeme şekli geçersiz\./);
  assert.equal((await sor(h.db, 'select count(*)::int c from alimlar'))[0].c, 0);
});

test('harcama_kaydet: kart borcu bankaya', async () => {
  const h = await hazir();
  const id = await kaydet(h, iki(h, { odeme_sekli: 'vadeli', vade_tarihi: '2027-07-15', odeme_kanali: 'kart', alacakli_id: h.banka }));
  const a = await alim(h, id);
  assert.equal(a.odeme_sekli, 'vadeli');
  assert.equal(String(a.muhatap_id), String(h.bayi));
  const [y] = await sor(h.db, "select muhatap_id, muhatap_ad, kalan::float k from yukumlulukler where kod = $1", ['alim:' + id]);
  assert.equal(String(y.muhatap_id), String(h.banka));
  assert.equal(y.muhatap_ad, 'Banka B');
  assert.equal(y.k, 10000);
});

test('harcama_kaydet: kanal kurallari', async () => {
  const h = await hazir();
  const vadeli = { odeme_sekli: 'vadeli', vade_tarihi: '2027-07-15' };
  await assert.rejects(kaydet(h, iki(h, { ...vadeli, odeme_kanali: 'kart' })), /Kartın ya da kooperatifin kim olduğunu seç/);
  await assert.rejects(kaydet(h, iki(h, { odeme_sekli: 'nakit', odeme_kanali: 'kart', alacakli_id: h.banka })), /vadeli/);
  await assert.rejects(kaydet(h, iki(h, { ...vadeli, odeme_kanali: 'senet', alacakli_id: h.banka })), /Ödeme kanalı geçersiz/);
  await assert.rejects(kaydet(h, iki(h, { ...vadeli, alacakli_id: h.banka })), /Kartın ya da kooperatifin/);
  assert.equal((await sor(h.db, 'select count(*)::int c from alimlar'))[0].c, 0);
  // kanal ve vade verilmeden: vadeli varsayilir ve vade ister
  const id = await kaydet(h, iki(h, { odeme_sekli: undefined, vade_tarihi: '2027-07-15', odeme_kanali: 'kooperatif', alacakli_id: h.banka }));
  assert.equal((await alim(h, id)).odeme_kanali, 'kooperatif');
});

test('harcama_duzelt: pesin -> vadeli', async () => {
  const h = await hazir();
  const a = await kaydet(h, iki(h, { pesin: { yontem: 'havale' } }));
  const b = await duzelt(h, a, iki(h, { odeme_sekli: 'vadeli', vade_tarihi: '2027-03-01' }));
  assert.equal((await alim(h, a)).iptal, true);
  const [o] = await sor(h.db, 'select count(*)::int c from odemeler where not iptal');
  assert.equal(o.c, 0);
  const yeni = await alim(h, b);
  assert.equal(yeni.iptal, false);
  assert.equal(yeni.odeme_sekli, 'vadeli');
  assert.equal(String(yeni.duzeltilen_alim_id), String(a));
});

test('harcama_duzelt: vadeli -> vadeli tasir', async () => {
  const h = await hazir();
  const a = await kaydet(h, iki(h, { odeme_sekli: 'vadeli', vade_tarihi: '2027-03-01' }));
  await sor(h.db, "insert into odemeler (alim_id, tarih, tutar, yontem) values ($1, '2026-11-05', 3000, 'havale')", [a]);
  const b = await duzelt(h, a, iki(h, { odeme_sekli: 'vadeli', vade_tarihi: '2027-04-01', odeme_kanali: 'kart', alacakli_id: h.banka }));
  const [o] = await sor(h.db, 'select alim_id, tutar::float t from odemeler where not iptal');
  assert.equal(String(o.alim_id), String(b));
  assert.equal(o.t, 3000);
  const yeni = await alim(h, b);
  assert.equal(yeni.odeme_kanali, 'kart');
  assert.equal(String(yeni.alacakli_id), String(h.banka));
  assert.equal(String(yeni.duzeltilen_alim_id), String(a));
  assert.equal((await alim(h, a)).iptal, true);
});

test('harcama_duzelt: vadeli -> pesin reddedilir', async () => {
  const h = await hazir();
  const a = await kaydet(h, iki(h, { odeme_sekli: 'vadeli', vade_tarihi: '2027-03-01' }));
  await assert.rejects(duzelt(h, a, iki(h, { pesin: { yontem: 'nakit' } })), /kalan borcu "Öde" ile kapat/);
  assert.equal((await alim(h, a)).iptal, false);
  assert.equal((await sor(h.db, 'select count(*)::int c from alimlar'))[0].c, 1);
});

test('harcama_duzelt: bulunamayan alim', async () => {
  const h = await hazir();
  await assert.rejects(duzelt(h, 999, iki(h)), /Alım bulunamadı\./);
});

test('harcama_getir: pesin ve kalemler', async () => {
  const h = await hazir();
  const a = await kaydet(h, iki(h, { pesin: { yontem: 'havale' }, not: 'deneme' }));
  const g = await getir(h, a);
  assert.equal(g.pesin.yontem, 'havale');
  assert.equal(g.kalemler.length, 2);
  assert.equal(g.odenen, 10000);
  assert.equal(g.not, 'deneme');
  assert.equal(g.tarih, '2026-11-01');
  assert.equal(g.kalemler[0].tutar, 6000);
  const no = (await alim(h, a)).islem_no;
  const g2 = await getir(h, null, no);
  assert.equal(String(g2.alim_id), String(a));
  const v = await kaydet(h, iki(h, { odeme_sekli: 'vadeli', vade_tarihi: '2027-03-01' }));
  assert.equal((await getir(h, v)).pesin, null);
  await sor(h.db, 'select alim_islem_iptal($1)', [no]);
  await assert.rejects(getir(h, a), /Alım bulunamadı/);
  await assert.rejects(getir(h, null, no), /Alım bulunamadı/);
});

test('harcama_formu_verisi: son fiyatlar ve kosullar', async () => {
  const h = await hazir();
  const [ure] = await sor(h.db, "insert into girdiler (ad, birim, stoklu, kategori) values ('Üre', 'kg', true, 'Gübre') returning id");
  const [taze] = await sor(h.db, "insert into girdiler (ad, birim, stoklu) values ('Taze', 'kg', true) returning id");
  const al = (tarih, fiyat, ekstra = {}) => kaydet(h, {
    tarih, muhatap_id: h.bayi, odeme_sekli: 'vadeli', vade_tarihi: '2027-07-15',
    kalemler: [{ girdi_id: ure.id, kategori_id: h.gubre, miktar: 100, birim: 'kg', birim_fiyat: fiyat, tutar: 100 * fiyat }],
    ...ekstra,
  });
  await al('2026-09-01', 10);
  await al('2026-10-01', 11);
  await al('2026-10-15', 12);
  await al('2026-11-01', 13, { odeme_kanali: 'kart', alacakli_id: h.banka });
  const iptal = await al('2026-11-10', 99);
  await sor(h.db, 'update alimlar set iptal = true where id = $1', [iptal]);
  const [{ j }] = await sor(h.db, 'select harcama_formu_verisi() as j');
  const u = j.girdiler.find((g) => g.ad === 'Üre');
  assert.equal(u.son_fiyatlar.length, 3);
  assert.deepEqual(u.son_fiyatlar.map((s) => s.birim_fiyat), [13, 12, 11]);
  assert.equal(u.son_fiyatlar[0].muhatap_ad, 'Bayi A');
  assert.equal(u.son_fiyatlar[0].tarih, '2026-11-01');
  assert.equal(u.alimi_var, true);
  assert.equal(j.girdiler.find((g) => g.ad === 'Taze').alimi_var, false);
  assert.deepEqual(j.girdiler.find((g) => g.ad === 'Taze').son_fiyatlar, []);
  const k = j.son_kosullar.filter((s) => String(s.muhatap_id) === String(h.bayi));
  assert.equal(k.length, 1);
  assert.equal(k[0].odeme_kanali, 'kart');
  assert.equal(String(k[0].alacakli_id), String(h.banka));
  assert.equal(k[0].odeme_sekli, 'vadeli');
  assert.ok(j.kategoriler.find((c) => c.ad === 'Gübre').ana_kalem === 'Gübre');
  assert.ok(j.muhataplar.find((m) => m.ad === 'Bayi A'));
  assert.ok(Array.isArray(j.mahsuller));
});

test('030 yetkiler', async () => {
  const h = await hazir();
  const f = await sor(h.db,
    `select proname, prosecdef, has_function_privilege('anon', p.oid, 'execute') as anon,
            has_function_privilege('authenticated', p.oid, 'execute') as auth
       from pg_proc p where pronamespace = 'public'::regnamespace
        and proname in ('harcama_kaydet','harcama_duzelt','harcama_getir','harcama_formu_verisi')`);
  assert.equal(f.length, 4);
  for (const r of f) {
    assert.equal(r.prosecdef, false, r.proname);
    assert.equal(r.anon, false, r.proname);
    assert.equal(r.auth, true, r.proname);
  }
});

test('harcama_formu_verisi: yalniz toplami bilinen satirin birim fiyati', async () => {
  const h = await hazir();
  const [g] = await sor(h.db, "insert into girdiler (ad, birim, stoklu) values ('Tuz', 'kg', true) returning id");
  await kaydet(h, { tarih: '2026-11-01', muhatap_id: h.bayi, odeme_sekli: 'nakit',
    kalemler: [{ girdi_id: g.id, kategori_id: h.gubre, miktar: 10, birim: 'kg', tutar: 1000 }] });
  const [{ j }] = await sor(h.db, 'select harcama_formu_verisi() as j');
  assert.equal(j.girdiler.find((x) => x.ad === 'Tuz').son_fiyatlar[0].birim_fiyat, 100);
});

test('harcama_kaydet: pesin ile kanal reddedilir', async () => {
  const h = await hazir();
  await assert.rejects(kaydet(h, iki(h, { pesin: { yontem: 'nakit' }, odeme_kanali: 'kart', alacakli_id: h.banka })),
    /Peşin ödemede kart ya da kooperatif seçilmez/);
  assert.equal((await sor(h.db, 'select count(*)::int c from alimlar'))[0].c, 0);
});

test('kart alimina odeme bankanin altinda gorunur', async () => {
  const h = await hazir();
  const id = await kaydet(h, iki(h, { odeme_sekli: 'vadeli', vade_tarihi: '2027-07-15', odeme_kanali: 'kart', alacakli_id: h.banka }));
  await sor(h.db, "insert into odemeler (alim_id, tarih, tutar, yontem) values ($1, '2026-11-05', 4000, 'havale')", [id]);
  const [r] = await sor(h.db, "select muhatap_id from stok_defteri where kaynak = 'alim_odeme' and kaynak_id is not null");
  assert.equal(String(r.muhatap_id), String(h.banka));
  const [y] = await sor(h.db, "select muhatap_id, kalan::float k from yukumlulukler where kod = $1", ['alim:' + id]);
  assert.equal(String(y.muhatap_id), String(h.banka));
  assert.equal(y.k, 6000);
});
