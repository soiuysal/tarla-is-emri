import { test } from 'node:test';
import assert from 'node:assert/strict';
import { yeniVeritabani, sor } from '../yardimci.mjs';

// 044: mevduat kismi bilesik (32 gunluk hesap her vadede faiziyle yenilenir), kredi kismi basit.
const yakin = (a, b, pay) => assert.ok(Math.abs(Number(a) - b) <= pay, `${a} ~ ${b}`);

async function ortam({ faiz = true } = {}) {
  const db = await yeniVeritabani();
  await sor(db, "select sezon_garanti('2026-11-01')");
  if (faiz) await db.exec("insert into mevduat_faizleri (hafta, brut_yuzde, stopaj_yuzde) values ('2026-12-11', 44.04, 17.5)");
  const firsat = async (bitis, tutar = 100000) => (await sor(db, "select firsat_hesapla($1, '2026-12-14', $2)::float f", [tutar, bitis]))[0].f;
  return { db, firsat };
}
const gunSonra = (n) => new Date(Date.UTC(2026, 11, 14 + n)).toISOString().slice(0, 10);

test('32 gunde bir vadelik net faiz; sonraki vadeler ustune biner', async () => {
  const { firsat } = await ortam();
  const vade = (1.4404 ** (32 / 365) - 1) * 0.825;
  yakin(await firsat(gunSonra(32)), 100000 * vade, 1);
  yakin(await firsat(gunSonra(64)), 100000 * ((1 + vade) ** 2 - 1), 1);
  yakin(await firsat(gunSonra(320)), 100000 * ((1 + vade) ** 10 - 1), 2);
});

test('bir yillik maliyet gosterilen yillik orana esit', async () => {
  const { db, firsat } = await ortam();
  const [r] = await sor(db, "select finansman_orani('2026-12-14')::float r");
  yakin(await firsat(gunSonra(365)), 1000 * r.r, 1);
  yakin(r.r, 35.24, 0.02);
});

test('kredi kismi basit, mevduat kismi bilesik', async () => {
  const { db, firsat } = await ortam();
  const mevduat = await firsat(gunSonra(180));
  await db.exec("insert into krediler (banka, tutar, faiz_yillik_yuzde, kullanim_tarihi) values ('Banka A', 40000, 50, '2026-11-01')");
  yakin(await firsat(gunSonra(180)), 100000 * 0.5 * 180 / 365, 0.01); // odeme yok: pay %100
  const [m] = await sor(db, "insert into muhataplar (ad, tur) values ('Bayi A', 'tedarikci') returning id");
  const [k] = await sor(db, "select id from gider_kategorileri where ad = 'Biçerdöver ve hizmet alımı'");
  const [a] = await sor(db, 'select alim_kaydet($1::jsonb) as id', [JSON.stringify({ tarih: '2026-11-10', muhatap_id: m.id, odeme_sekli: 'nakit',
    kalemler: [{ kategori_id: k.id, aciklama: 'Hizmet', miktar: 1, birim: 'adet', birim_fiyat: 100000, tutar: 100000, mahsul: 'Buğday' }] })]);
  await sor(db, "insert into odemeler (alim_id, tarih, tutar, yontem) values ($1, '2026-11-10', 100000, 'havale')", [a.id]);
  yakin(await firsat(gunSonra(180)), 0.4 * 100000 * 0.5 * 180 / 365 + 0.6 * mevduat, 1);
});

test('pencere yoksa 0; mevduat verisi yoksa eski elle oran basit isler', async () => {
  const { db, firsat } = await ortam({ faiz: false });
  assert.equal(await firsat(gunSonra(0)), 0);
  assert.equal(await firsat(null), 0);
  await assert.rejects(firsat(gunSonra(10)), /Finansman oranı tanımlı değil\./);
  await db.exec("insert into finansman_oranlari (gecerli_tarih, yillik_yuzde) values ('2026-10-01', 36.5)");
  assert.equal(await firsat(gunSonra(100)), 10000);
});
