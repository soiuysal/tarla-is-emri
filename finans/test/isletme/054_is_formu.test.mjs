// Is formu (054): 6 girdiye kadar, `Diger` is turu ve zorunlu aciklamasi.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { sor } from '../yardimci.mjs';
import { yazmaOrtami } from './yazma-ortam.mjs';

const ort = await yazmaOrtami();
const { o, db, adim, vt, oku } = ort;
const Y = 'Yonetici';
const G = o.gun;
const is = (ek) => ({ planlanan_tarih: G(1), is_turu: 'İlaçlama', tarla_idler: ['T001'], ...ek });

test('goc, var olan ciftliklere `Diger` is turunu bir kez ekler', async () => {
  const sql = fs.readFileSync(new URL('../../supabase/migrations/054_isletme_is_formu.sql', import.meta.url), 'utf8');
  const ekleme = sql.slice(sql.indexOf('insert into isletme.is_turleri'), sql.indexOf('-- /diger'));
  await sor(db, ekleme);
  await sor(db, ekleme);
  const satirlar = await sor(db, "select girdi_gerekir, kisaltma from isletme.is_turleri where is_turu = 'Diğer'");
  assert.equal(satirlar.length, 1);
  assert.deepEqual(satirlar[0], { girdi_gerekir: false, kisaltma: 'Dİ' });
  o.sayfalar.Is_Turleri.d.push(['Diğer', 'Hayır', 'Dİ']); // Sheet tarafi (esitlik icin)
});

test('`Diger` isinde ne yapilacagi iki tarafta da zorunlu', async () => {
  await adim(Y, 'is_olustur', is({ is_turu: 'Diğer' }), { ok: false, hata: 'alt_tur_gerekli' });
  await adim(Y, 'is_olustur', is({ is_turu: 'Diğer', alt_tur: '  ' }), { ok: false, hata: 'alt_tur_gerekli' });
  await adim(Y, 'is_olustur', is({ is_turu: 'Diğer', alt_tur: 'Saha ziyareti' }), { ok: true, adet: 1 });
});

test('veritabani 6 girdi alir, listede hepsi gorunur; 7 reddedilir', async () => {
  const alti = [1, 2, 3, 4, 5, 6].map((n) => ({ ad: 'DAP', doz: n }));
  assert.deepEqual(await vt(Y, 'is_olustur', is({ girdiler: [...alti, { ad: 'DAP' }], istemci_islem_id: 'g7' })), { ok: false, hata: 'girdi_fazla' });
  assert.equal((await vt(Y, 'is_olustur', is({ girdiler: alti, istemci_islem_id: 'g6' }))).ok, true);
  const durum = await oku(Y, 'durum(p_tumu => true)');
  const son = durum.is_emirleri.find((i) => i.girdiler.length === 6);
  assert.deepEqual(son.girdiler.map((g) => g.doz), [1, 2, 3, 4, 5, 6]);
  assert.equal((await vt(Y, 'is_guncelle', { is_id: son.is_id, girdiler: alti.slice(0, 5), istemci_islem_id: 'g5' })).ok, true);
});
