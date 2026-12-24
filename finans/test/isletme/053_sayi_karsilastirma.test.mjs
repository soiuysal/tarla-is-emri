// Goc 053: canli veritabani float8 sayiyi 15 haneyle yazar; telefonun 17 haneli konumu gecis karsilastirmasinda fark sayilmaz.
import test from 'node:test';
import assert from 'node:assert/strict';
import { sor } from '../yardimci.mjs';
import { vtOrtam, servis, d } from './isletme-ortam.mjs';

const sheetHazirla = (o) => {
  const satir = o.sayfalar.Konumlar.d[1];
  satir[o.B.Konumlar.indexOf('enlem')] = 40.612345678901234;
  satir[o.B.Konumlar.indexOf('boylam')] = 26.812345678901237;
};
const { o, db } = await vtOrtam({ sheetHazirla });
const ayni = async (a, b, alan = 'enlem') => (await sor(db, 'select isletme.hucre_ayni($1, $2::jsonb, $3::jsonb) as x', [alan, a, b]))[0].x;

test('17 haneli konum: kopya ile yeni tablo ayni sayilir', async () => {
  assert.equal((await servis(db, 'kayit_yeri_degistir', { p_ciftlik_kod: 'pilot', p_yer: 'sheet' })).ok, true);
  assert.deepEqual(d(o.g.aynaKontrol()), { ok: true });
  for (const c of o.cagrilar) assert.equal((await servis(db, c.ad, c.govde)).ok, true, c.ad);
  const satir = (await sor(db, "select a.veri ->> 'enlem' as kopya, v.veri ->> 'enlem' as yeni from isletme.ayna_konumlar a join isletme.vt_konumlar v using (ciftlik_id, anahtar)"))[0];
  assert.notEqual(satir.kopya, satir.yeni); // canlidaki ayar gercekten calisiyor
  assert.deepEqual(await servis(db, 'tasima_karsilastir', { p_ciftlik_kod: 'pilot' }), { ok: true, farklar: [] });
});

test('yalniz yazim yuvarlamasi hos gorulur, gercek fark gorulur', async () => {
  assert.equal(await ayni('40.612345678901234', '40.6123456789012'), true);
  assert.equal(await ayni('-0.12345678901234567', '-0.123456789012346'), true);
  assert.equal(await ayni('40.6123456', '40.6123457'), false); // haritada 1 cm
  assert.equal(await ayni('20.5', '20.6', 'alan_da'), false);
  assert.equal(await ayni('0', '0.0001', 'doz_1'), false);
  assert.equal(await ayni('5000000001', '5000000002', 'telefon'), false);
  assert.equal(await ayni('1200.1', '1200.2', 'son_saat'), false);
  assert.equal(await ayni('"20,5"', '20.5', 'alan_da'), true);
});
