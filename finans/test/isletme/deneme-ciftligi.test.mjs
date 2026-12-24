// finans/araclar/deneme-ciftligi.sql: uydurma ciftlik kurulur ya da sifirlanir; pilotun ve finansin hicbir satiri degismez.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { sor } from '../yardimci.mjs';
import { vtOrtam, servis, sha } from './isletme-ortam.mjs';

const SQL = readFileSync(new URL('../../araclar/deneme-ciftligi.sql', import.meta.url), 'utf8');
const { db } = await vtOrtam({ vt: false });
const kur = async () => (await db.exec(SQL)).at(-1).rows;
/** public ve isletme'nin deneme disindaki her satiri. */
const digerleri = async () => {
  const sonuc = {};
  for (const t of await sor(db, `select c.oid::regclass::text as ad, exists (select 1 from pg_attribute a where a.attrelid = c.oid and a.attname = 'ciftlik_id' and c.relnamespace = 'isletme'::regnamespace) as c
      from pg_class c where c.relkind = 'r' and c.relnamespace in ('public'::regnamespace, 'isletme'::regnamespace) order by 1`)) {
    const kosul = t.ad === 'isletme.kisiler' ? "where x.kisi_id::text not like 'dddddddd-%'" : t.c ? "where x.ciftlik_id <> coalesce((select ciftlik_id from isletme.ciftlikler where kod = 'deneme'), '00000000-0000-0000-0000-000000000000')" : '';
    sonuc[t.ad] = (await sor(db, `select md5(coalesce(string_agg(to_jsonb(x)::text, '|' order by to_jsonb(x)::text), '')) as m from ${t.ad} x ${kosul}`))[0].m;
  }
  return sonuc;
};
const cagir = (kisi, token, eylem, p = {}) => servis(db, 'eylem_adina', { p_ciftlik_kod: 'deneme', p_token_ozet: token, p_kisi: kisi, p_eylem: eylem, p_params: p });

test('kurar, sifirlar, baska hicbir satira dokunmaz; kullanim da pilota ve finansa gecmez', async () => {
  const once = await digerleri();
  const satirlar = await kur();
  assert.deepEqual(await digerleri(), once);
  const soforler = satirlar.filter((s) => s.rol === 'sofor'), yonetici = satirlar.find((s) => s.rol === 'yonetici');
  assert.equal(soforler.length, 2);
  assert.ok(soforler.every((s) => /^\d{4}$/.test(s.kod)) && !yonetici.kod);

  // Sofor girer ve isi tamamlar; yonetici tarla ekler, urun ve ada yazar.
  const ozet = sha('deneme-cihaz-anahtari');
  assert.deepEqual(await servis(db, 'giris_dene', { p_ciftlik_kod: 'deneme', p_ad: soforler[0].ad, p_kod: soforler[0].kod, p_token_ozet: ozet }), { ok: true });
  const durum = await cagir(null, ozet, 'durum');
  assert.ok(durum.ok && durum.kayit_yeri === 'vt' && durum.is_emirleri.length === 2, JSON.stringify(durum).slice(0, 400));
  const makineler = await cagir(null, ozet, 'sofor_makineler');
  assert.ok(makineler.ok && makineler.makineler.length === 3, JSON.stringify(makineler).slice(0, 400));
  const is = durum.is_emirleri[0].is_id;
  for (const e of ['basla', 'tamamla']) assert.equal((await cagir(null, ozet, e, { is_id: is, istemci_islem_id: 'd-' + e })).ok, true);
  const t = await cagir(yonetici.kisi_id, null, 'tarlalar');
  assert.equal(t.tarlalar.length, 5);
  const geometri = { type: 'Polygon', coordinates: [[[26.9, 40.6], [26.902, 40.6], [26.902, 40.602], [26.9, 40.602], [26.9, 40.6]]] };
  assert.equal((await cagir(yonetici.kisi_id, null, 'tarla_ekle', { ad: 'Yeni', mahsul: 'Buğday', geometri, istemci_islem_id: 'd-t' })).ok, true);
  assert.equal((await cagir(yonetici.kisi_id, null, 'tarla_duzenle', { tarla_id: t.tarlalar[0].tarla_id, ad: 'Başka ad', istemci_islem_id: 'd-d' })).ok, true);
  assert.deepEqual(await cagir(yonetici.kisi_id, null, 'mahsul_yenile', { istemci_islem_id: 'd-m' }), { ok: true, guncellenen: 0 });
  assert.equal((await cagir(yonetici.kisi_id, null, 'makine_listesi')).makineler.length, 3);
  assert.deepEqual(await digerleri(), once);

  // Sifirlama: islemler gider, eski cihaz cikar.
  await kur();
  assert.deepEqual(await cagir(null, ozet, 'durum'), { ok: false, hata: 'yetkisiz' });
  assert.equal((await sor(db, "select count(*)::int as n from isletme.tarlalar t join isletme.ciftlikler c using (ciftlik_id) where c.kod = 'deneme'"))[0].n, 5);
  assert.deepEqual(await digerleri(), once);
});
