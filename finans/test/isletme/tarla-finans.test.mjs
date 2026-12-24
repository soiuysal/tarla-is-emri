// Tarlanin adi, koyu, alani isletmeden finansa; urunu finanstan isletmeye ayni islemde gecer. Listeler ve tarla ekleri.
import test from 'node:test';
import assert from 'node:assert/strict';
import { sor } from '../yardimci.mjs';
import { yazmaOrtami, ISLEM } from './yazma-ortam.mjs';
import { servis } from './isletme-ortam.mjs';

const { o, db, vt } = await yazmaOrtami();
const yaz = (eylem, p) => vt('Yonetici', eylem, { istemci_islem_id: ISLEM(), ...p });
const finans = async (id) => (await sor(db, 'select ad, koy, mahsul, alan_da::float8 as alan_da, aktif from public.tarlalar where tarla_id = $1', [id]))[0];
const urun = async (id) => (await sor(db, "select mahsul from isletme.tarlalar t join isletme.ciftlikler c using (ciftlik_id) where kod = 'pilot' and tarla_id = $1", [id]))[0].mahsul;
const kare = { type: 'Polygon', coordinates: [[[26.8, 40.6], [26.802, 40.6], [26.802, 40.602], [26.8, 40.602]]] };

test('yeni tarla ve ad/sinir degisikligi finansta da var', async () => {
  const r = await yaz('tarla_ekle', { ad: 'Yeni', koy: 'Evreşe', mahsul: 'Buğday', geometri: kare });
  assert.deepEqual(await finans(r.tarla_id), { ad: 'Yeni', koy: 'Evreşe', mahsul: 'Buğday', alan_da: r.alan_da, aktif: true });
  assert.equal((await sor(db, 'select count(*)::int n from tarla_mahsul_gecmisi g join public.tarlalar t on t.id = g.tarla_id where t.tarla_id = $1', [r.tarla_id]))[0].n, 1);
  await yaz('tarla_duzenle', { tarla_id: 'T002', ad: 'Dere kenarı', geometri: kare });
  assert.deepEqual([(await finans('T002')).ad, (await finans('T002')).alan_da], ['Dere kenarı', r.alan_da]);
  await yaz('tarla_ek', { tarla_id: 'T002', aktif: 'Hayır' });
  assert.equal((await finans('T002')).aktif, false);
  await yaz('tarla_ek', { tarla_id: 'T002', aktif: 'Evet' });
});

test('finansta ekilen urun haritaya gecer; ileri tarihli ekim gunu gelince', async () => {
  const [{ id }] = await sor(db, "select id from public.tarlalar where tarla_id = 'T001'");
  await sor(db, "insert into tarla_mahsul_gecmisi (tarla_id, yil, sira, mahsul, ekim_tarihi) values ($1, 2090, 1, 'Kanola', current_date - 1)", [id]);
  assert.equal(await urun('T001'), 'Kanola');
  await sor(db, "insert into tarla_mahsul_gecmisi (tarla_id, yil, sira, mahsul, ekim_tarihi) values ($1, 2091, 1, 'Ayçiçeği', current_date + 3)", [id]);
  assert.equal(await urun('T001'), 'Kanola');
  await sor(db, 'select guncel_mahsul_yenile(null, current_date + 4)');
  assert.equal(await urun('T001'), 'Ayçiçeği');
  assert.deepEqual(await yaz('mahsul_yenile', { tarla_ids: ['T001'] }), { ok: true, guncellenen: 1 }); // bugune gore yeniden: Kanola
  assert.equal(await urun('T001'), 'Kanola');
  assert.deepEqual(await yaz('mahsul_yenile', {}), { ok: true, guncellenen: 0 });
  await yaz('tarla_guncelle', { tarla_id: 'T004', mahsul: 'Arpa' });
  assert.deepEqual([(await finans('T004')).mahsul, await urun('T004')], ['Arpa', 'Arpa']);
});

test('deneme ciftligi finansa hic dokunmaz; sheet konumunda gecis yok', async () => {
  const parmak = async () => JSON.stringify([await sor(db, 'select * from public.tarlalar order by id'), await sor(db, 'select * from tarla_kadastro order by id'), await sor(db, 'select * from tarla_mahsul_gecmisi order by id')]);
  const once = await parmak();
  const kisi = 'aaaaaaaa-0000-0000-0000-0000000000b1';
  await sor(db, "insert into isletme.ciftlikler (kod, ad, kayit_yeri) values ('deneme', 'Deneme', 'vt')");
  await sor(db, "insert into isletme.kisiler (kisi_id, ad) values ($1, 'Deneyen')", [kisi]);
  await sor(db, "insert into isletme.uyelikler (ciftlik_id, kisi_id, rol) select ciftlik_id, $1, 'yonetici' from isletme.ciftlikler where kod = 'deneme'", [kisi]);
  const dene = (eylem, p) => servis(db, 'eylem_adina', { p_ciftlik_kod: 'deneme', p_token_ozet: null, p_kisi: kisi, p_eylem: eylem, p_params: { istemci_islem_id: ISLEM(), ...p } });
  assert.equal((await dene('tarla_ekle', { ad: 'Deneme 1', mahsul: 'Arpa', geometri: kare })).tarla_id, 'T001');
  assert.equal((await dene('tarla_guncelle', { tarla_id: 'T001', mahsul: 'Buğday', ada: '1', parsel: '2' })).ok, true);
  assert.equal((await dene('tarla_duzenle', { tarla_id: 'T001', ad: 'Deneme 2' })).ok, true);
  assert.equal((await dene('mahsul_yenile', {})).ok, true);
  assert.equal(await parmak(), once);
  await servis(db, 'kayit_yeri_degistir', { p_ciftlik_kod: 'pilot', p_yer: 'sheet' });
  const eski = await urun('T004');
  await sor(db, "update public.tarlalar set mahsul = 'Sheet' where tarla_id = 'T004'");
  assert.equal(await urun('T004'), eski);
  await sor(db, "update public.tarlalar set mahsul = $1 where tarla_id = 'T004'", [eski]);
  await servis(db, 'kayit_yeri_degistir', { p_ciftlik_kod: 'pilot', p_yer: 'vt' });
});

test('tarla_ek, ayar_kaydet, is_turu_kaydet, is_hizi_kaydet', async () => {
  const bekle = async (eylem, liste) => { for (const [p, hata] of liste) assert.deepEqual(await yaz(eylem, p), hata ? { ok: false, hata } : { ok: true }, eylem + JSON.stringify(p)); };
  await bekle('tarla_ek', [[{ tarla_id: 'T001', ic_not: ' =not ' }], [{ tarla_id: 'T9', ic_not: '' }, 'tarla_bulunamadi'], [{ tarla_id: 'T001' }, 'degisiklik_yok'], [{ tarla_id: 'T001', ic_not: 'x'.repeat(501) }, 'metin_uzun'], [{ tarla_id: 'T001', aktif: 'x' }, 'alan_gecersiz']]);
  assert.deepEqual(await sor(db, "select ic_not from isletme.tarlalar t join isletme.ciftlikler c using (ciftlik_id) where kod = 'pilot' and tarla_id = 'T001'"), [{ ic_not: '=not' }]);
  await bekle('ayar_kaydet', [[{ anahtar: 'gun_sonu_raporu', deger: 'Hayır' }], [{ anahtar: 'yakin_esik_saat', deger: 45 }], [{ anahtar: 'yakin_esik_saat', deger: '' }], [{ anahtar: 'yonetici_eposta', deger: 'a@b.co' }], [{ anahtar: 'yonetici_eposta', deger: '' }],
    [{ anahtar: 'okuma_kaynagi', deger: 'x' }, 'ayar_gecersiz'], [{ deger: 'x' }, 'ayar_gecersiz'], [{ anahtar: 'gun_sonu_raporu', deger: 'x' }, 'deger_gecersiz'], [{ anahtar: 'yakin_esik_gun', deger: '-1' }, 'deger_gecersiz'], [{ anahtar: 'yenileme_saniye', deger: '1' }, 'deger_gecersiz'], [{ anahtar: 'yonetici_eposta', deger: 'x' }, 'deger_gecersiz']]);
  await bekle('is_turu_kaydet', [[{ is_turu: ' Sulama ', kisaltma: 'SU', girdi_gerekir: 'Hayır' }], [{ is_turu: 'Sulama', kisaltma: 'SL' }], [{ is_turu: '' }, 'ad_gerekli'], [{ is_turu: 'x'.repeat(41) }, 'metin_uzun'], [{ is_turu: 'SULAMA' }, 'ad_mevcut'], [{ is_turu: 'Yok', sil: true }, 'is_turu_gecersiz'], [{ is_turu: 'İlaçlama', sil: true }, 'is_turu_kullanimda']]);
  assert.deepEqual(await sor(db, "select kisaltma, girdi_gerekir from isletme.is_turleri where is_turu = 'Sulama'"), [{ kisaltma: 'SL', girdi_gerekir: false }]);
  await bekle('is_hizi_kaydet', [[{ is_turu: 'Sulama', dekar_saat: '12,5' }], [{ is_turu: 'Sulama', alt_tur: 'A', dekar_saat: 3 }], [{ is_turu: 'Sulama', alt_tur: 'A', sil: true }], [{ is_turu: 'Sulama', alt_tur: 'A', sil: true }, 'hiz_bulunamadi'], [{ is_turu: 'Yok', dekar_saat: 3 }, 'is_turu_gecersiz'], [{ is_turu: 'Sulama', dekar_saat: 0 }, 'deger_gecersiz'], [{ is_turu: 'Sulama', dekar_saat: '' }, 'deger_gecersiz']]);
  assert.deepEqual(await sor(db, "select alt_tur, dekar_saat::float8 as h from isletme.is_hizlari where is_turu = 'Sulama'"), [{ alt_tur: '', h: 12.5 }]);
  await bekle('is_turu_kaydet', [[{ is_turu: 'Sulama', sil: true }]]);
  assert.equal((await sor(db, "select count(*)::int n from isletme.is_hizlari where is_turu = 'Sulama'"))[0].n, 0);
  const kayit = await sor(db, "select deger from isletme.kayitlar where eylem in ('tarla_ek', 'ayar_kaydet')");
  assert.ok(!JSON.stringify(kayit).match(/=not|a@b/), 'not ve e-posta kayda yazilmaz');
  for (const e of ['tarla_ek', 'ayar_kaydet', 'is_turu_kaydet', 'is_hizi_kaydet']) assert.deepEqual(await vt('Hakkı', e, {}), { ok: false, hata: 'yetkisiz' });
});

test('geometri: 300 cizimde karar, alan ve merkez Geometri.gs ile ayni', async () => {
  let t = 12345; const r = () => (t = (t * 1103515245 + 12345) % 2147483648) / 2147483648;
  const liste = Array.from({ length: 300 }, (_, i) => {
    const n = 3 + Math.floor(r() * (i % 10 === 0 ? 190 : 12)), e = 40 + r(), b = 26 + r(), karisik = i % 3 === 0;
    const h = Array.from({ length: n }, (_, k) => { const a = karisik ? r() * 7 : 2 * Math.PI * k / n, m = 0.001 + r() * 0.003; return [b + m * Math.cos(a), e + m * Math.sin(a)]; });
    if (i % 4 === 0) h.push(h[0]);
    if (i % 5 === 0) h.splice(1, 0, h[0]);
    return { type: 'Polygon', coordinates: [h] };
  });
  const s = await sor(db, `select n, d ->> 'hata' as hata, isletme.alan_da(d -> 'halka') as alan, isletme.merkez(d -> 'halka') as m
    from jsonb_array_elements($1::jsonb) with ordinality x (g, n), lateral (select isletme.geometri_dogrula(g) as d) y order by n`, [JSON.stringify(liste)]);
  let gecerli = 0;
  s.forEach((v, i) => {
    const a = o.g.geometriDogrula_(liste[i]);
    assert.equal(v.hata, a.hata ?? null, 'cizim ' + i);
    if (!a.ok) return;
    gecerli++;
    const m = o.g.geometriMerkez_(a.halka);
    assert.equal(Number(v.alan), o.g.yuvarla1_(o.g.geometriAlanM2_(a.halka) / 1000), 'alan ' + i);
    assert.ok(Math.abs(v.m.enlem - m.enlem) < 1e-7 && Math.abs(v.m.boylam - m.boylam) < 1e-7, 'merkez ' + i);
  });
  assert.ok(gecerli > 100 && gecerli < 290, 'iki sonuc da denendi: ' + gecerli);
});
