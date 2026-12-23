import { test } from 'node:test';
import assert from 'node:assert/strict';
import { payCoz, payMetni, kiraAlani } from '../../../web/js/finans/kira/pay-hesap.js';
import { veri } from '../../../web/js/finans/veri-mock.js';

test('payCoz: bos tum tarla; kesir, virgul ve nokta; gecersizler null', () => {
  for (const [g, b] of [['', 1], ['  ', 1], ['1', 1], ['1/4', 0.25], ['1 / 3', 0.3333], ['0,25', 0.25], ['0.5', 0.5],
    ['0', null], ['2', null], ['3/2', null], ['1/0', null], ['ceyrek', null], ['-1', null], ['0.00001', null]]) assert.equal(payCoz(g), b, g);
});

test('payMetni: tanidik kesirler kesir, gerisi ondalik', () => {
  for (const [g, b] of [[1, '1'], [0.25, '1/4'], [0.3333, '1/3'], [0.6667, '2/3'], [0.75, '3/4'], [0.36, '0,36']]) assert.equal(payMetni(g), b);
});

test('kiraAlani iki haneye yuvarlar', () => {
  assert.equal(kiraAlani(18.2, 0.25), 4.55);
  assert.equal(kiraAlani(null, 1), 0);
});

test('mock: sozlesme tarlalari ekle, cikar, son tarla kurallari', async () => {
  const id = await veri.kiraSozlesmesiEkle(1, { muhatap_id: 7, tur: 'kira', anlasilan_tutar: null, baslangic: null, bitis: null }, [{ tarla_id: 1, hisse_orani: 0.25 }]);
  const al = async () => (await veri.kiraSozlesmeleri(1, 7)).find((s) => s.id === id);
  assert.deepEqual((await al()).tarlalar.map((t) => [t.tarla_id, t.hisse_orani, t.kira_alani_da]), [[1, 0.25, 30]]);
  await veri.kiraTarlaEkle(id, 2, 0.5);
  await assert.rejects(veri.kiraTarlaEkle(id, 2, 0.5), /zaten/);
  assert.equal((await veri.kiraOzeti(1)).find((k) => k.muhatap_id === 7).kira_alani_da, 60);
  assert.equal(await veri.kiraTarlaCikar(id, 1), 'cikti');
  await veri.kiraOdemeEkle(id, '2026-12-01', 100, 'nakit');
  await assert.rejects(veri.kiraTarlaCikar(id, 2), /son tarla/);
  await veri.kiraOdemeIptal((await al()).odemeler[0].id);
  assert.equal(await veri.kiraTarlaCikar(id, 2), 'iptal');
  assert.equal(await al(), undefined);
});
