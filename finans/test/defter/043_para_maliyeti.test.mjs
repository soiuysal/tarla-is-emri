import { test } from 'node:test';
import assert from 'node:assert/strict';
import { yeniVeritabani, sor, kullaniciOlarak, tabloKurallariniDogrula } from '../yardimci.mjs';

// Beklenen net mevduat: 32 gunluk hesap, her vadede stopaj, faiziyle yeniden yatar (044). Yillik bilesik %.
const net = (brut, stopaj) => {
  const vade = ((1 + brut / 100) ** (32 / 365) - 1) * (1 - stopaj / 100);
  return ((1 + vade) ** (365 / 32) - 1) * 100;
};
const yakin = (a, b, pay = 0.001) => assert.ok(Math.abs(Number(a) - b) <= pay, `${a} ~ ${b}`);

async function ortam({ faiz = true } = {}) {
  const db = await yeniVeritabani();
  const [m] = await sor(db, "insert into muhataplar (ad, tur) values ('Bayi A', 'tedarikci') returning id");
  const [k] = await sor(db, "select id from gider_kategorileri where ad = 'Biçerdöver ve hizmet alımı'");
  await sor(db, "select sezon_garanti('2026-11-01'), sezon_garanti('2025-11-01')");
  if (faiz) {
    await db.exec(`insert into mevduat_faizleri (hafta, brut_yuzde, stopaj_yuzde) values
      ('2026-10-02', 50, 20), ('2026-11-06', 45, 20)`);
  }
  const o = { db };
  o.alim = async (tutar, ek = {}) => (await sor(db, 'select alim_kaydet($1::jsonb) as id', [JSON.stringify({
    tarih: '2026-11-10', muhatap_id: m.id, odeme_sekli: 'nakit',
    kalemler: [{ kategori_id: k.id, aciklama: 'Hizmet', miktar: 1, birim: 'adet', birim_fiyat: tutar, tutar, mahsul: 'Buğday' }], ...ek })]))[0].id;
  o.ode = (id, tutar, yontem = 'havale', tarih = '2026-11-10') => sor(db, 'insert into odemeler (alim_id, tarih, tutar, yontem) values ($1, $2, $3, $4)', [id, tarih, tutar, yontem]);
  o.kredi = (tutar, faizYuzde, tarih = '2026-10-15', iptal = false) => sor(db,
    "insert into krediler (banka, tutar, faiz_yillik_yuzde, kullanim_tarihi, iptal) values ('Banka A', $1, $2, $3, $4)", [tutar, faizYuzde, tarih, iptal]);
  o.oran = async (t = '2026-11-10') => (await sor(db, 'select finansman_orani($1)::float r', [t]))[0].r;
  o.ayrinti = async (t = '2026-11-10') => (await sor(db, 'select * from para_maliyeti($1)', [t]))[0];
  return o;
}

test('kredi yoksa yalniz net mevduat faizi (aylik yenilenen, bilesik)', async () => {
  const o = await ortam();
  await o.ode(await o.alim(1000), 1000);
  yakin(await o.oran(), net(45, 20));
  yakin(await o.oran(), 34.744, 0.01); // elle hesap
});

test('kredi payi = sezon kredileri / sezonda odenen para', async () => {
  const o = await ortam();
  await o.ode(await o.alim(1000000), 1000000);
  await o.kredi(300000, 50);
  const a = await o.ayrinti();
  assert.equal(Number(a.kredi_payi_yuzde), 30);
  yakin(a.yillik_yuzde, 0.3 * 50 + 0.7 * net(45, 20));
  assert.equal(await o.oran(), Number(a.yillik_yuzde));
});

test('kredi faizi tutara gore agirlikli; iptal ve baska sezon kredisi sayilmaz', async () => {
  const o = await ortam();
  await o.ode(await o.alim(1000000), 1000000);
  await o.kredi(100000, 60);
  await o.kredi(300000, 40);
  await o.kredi(500000, 90, '2026-10-15', true);
  await o.kredi(500000, 90, '2025-12-01');
  const a = await o.ayrinti();
  assert.equal(Number(a.kredi_yuzde), 45);
  assert.equal(Number(a.kredi_payi_yuzde), 40);
});

test('kredi odenenden buyukse ya da odeme yoksa pay en cok %100', async () => {
  const o = await ortam();
  await o.kredi(500000, 50);
  assert.equal(await o.oran(), 50);
  await o.ode(await o.alim(1000), 1000);
  assert.equal(await o.oran(), 50);
});

test('odenmemis vadeli alim ve mahsup payi degistirmez', async () => {
  const o = await ortam();
  await o.ode(await o.alim(1000000), 1000000);
  await o.kredi(300000, 50);
  await o.alim(5000000, { odeme_sekli: 'vadeli', vade_tarihi: '2027-07-15', faiz_yillik_yuzde: 30 });
  await o.ode(await o.alim(700000), 700000, 'mahsup');
  assert.equal(Number((await o.ayrinti()).odenen_tutar), 1000000);
  yakin(await o.oran(), 0.3 * 50 + 0.7 * net(45, 20));
});

test('kira odemesi odenen paraya girer, urunle odenen girmez', async () => {
  const o = await ortam();
  const [s] = await sor(o.db, "select id from sezonlar where ad = '2026-2027'");
  const [m] = await sor(o.db, "insert into muhataplar (ad, tur) values ('Sahip A', 'mal_sahibi') returning id");
  const [kira] = await sor(o.db, "insert into kira_sozlesmeleri (sezon_id, muhatap_id, tur, anlasilan_tutar) values ($1, $2, 'kira', 900000) returning id", [s.id, m.id]);
  await sor(o.db, "insert into kira_odemeleri (kira_id, tarih, tutar, yontem) values ($1, '2026-11-01', 400000, 'havale'), ($1, '2026-11-01', 100000, 'urunle')", [kira.id]);
  assert.equal(Number((await o.ayrinti()).odenen_tutar), 400000);
});

test('odeme gununde bilinen son hafta; veriden onceki gunde en eski hafta; veri kesilirse son hafta', async () => {
  const o = await ortam();
  yakin(await o.oran('2026-11-05'), net(50, 20));
  yakin(await o.oran('2026-11-06'), net(45, 20));
  yakin(await o.oran('2026-09-10'), net(50, 20));
  yakin(await o.oran('2027-08-01'), net(45, 20));
});

test('mevduat verisi yoksa eski elle oran, o da yoksa hata', async () => {
  const o = await ortam({ faiz: false });
  await assert.rejects(o.oran(), /Finansman oranı tanımlı değil\./);
  await o.db.exec("insert into finansman_oranlari (gecerli_tarih, yillik_yuzde) values ('2026-10-01', 25)");
  assert.equal(await o.oran(), 25);
});

test('stopaj yeni haftaya ayardan gelir, kayitli haftada degismez', async () => {
  const o = await ortam({ faiz: false });
  await o.db.exec("insert into mevduat_faizleri (hafta, brut_yuzde) values ('2026-11-06', 40)");
  await o.db.exec("update ayarlar set deger = '10' where anahtar = 'mevduat_stopaj_yuzde'");
  await o.db.exec("insert into mevduat_faizleri (hafta, brut_yuzde) values ('2026-11-13', 40)");
  const r = await sor(o.db, 'select stopaj_yuzde::float s from mevduat_faizleri order by hafta');
  assert.deepEqual(r.map((x) => x.s), [17.5, 10]);
});

test('sezon_para_maliyeti: biten sezonda sezonun son gunu', async () => {
  const o = await ortam({ faiz: false });
  await o.db.exec("insert into mevduat_faizleri (hafta, brut_yuzde) values ('2025-08-22', 50), ('2025-10-10', 40)");
  const [s] = await sor(o.db, "select sezon_garanti('2024-11-01') as id");
  const [r] = await sor(o.db, 'select mevduat_haftasi::text h from sezon_para_maliyeti($1)', [s.id]);
  assert.equal(r.h, '2025-08-22');
});

test('tablo kurallari; yonetici olmayan okuyamaz, service_role yazar', async () => {
  const o = await ortam();
  await tabloKurallariniDogrula(o.db, 'mevduat_faizleri', 'finans.defter');
  await kullaniciOlarak(o.db, '00000000-0000-0000-0000-0000000000aa', async (d) => {
    assert.equal((await sor(d, 'select * from mevduat_faizleri')).length, 0);
    assert.equal((await sor(d, "select * from para_maliyeti('2026-11-10')")).length, 0);
  });
  const [y] = await sor(o.db, "select has_table_privilege('service_role', 'mevduat_faizleri', 'INSERT') i, has_function_privilege('anon', 'para_maliyeti(date)', 'EXECUTE') a");
  assert.deepEqual(y, { i: true, a: false });
});
