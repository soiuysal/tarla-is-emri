// Dort yonetici okumasinin yonlendirmesi (docs/features/08-offline-pwa.md 8.5): ikinci anahtar
// yonetici_okuma_kaynagi ve kopya_guncel_yonetici. Ortak yol (oturum, yedek, onbellek): api-yonlendirme.test.js.
const test = require('node:test');
const assert = require('node:assert');
const { kur, cevap, bekle } = require('./vt-ortam');

const SUPABASE = { depo: { tarla_okuma_kaynagi: 'supabase' } };
const YONETICI_OKUMALARI = ['makine_listesi', 'bakim_ozet', 'is_secenekleri', 'tarla_isleri'];
const NOLAR = { tarlalar: 1, isler: 1, konum: 1, makineler: 1, ayarlar: 1, ekip: 1 };
const YONETICI_KOPYA = { depo: { tarla_yonetici_okuma_kaynagi: 'supabase' } };
// degisiklik_no: ek alanlari cagiran verir; digerleri kopyadan taze cevap.
const yoneticiRpc = (d, govde = {}) => (ad) => (ad === 'degisiklik_no'
  ? cevap(Object.assign({ ok: true, no: NOLAR }, d()))
  : cevap(Object.assign({ ok: true, kaynak: 'vt', eylem: ad, kopya_guncel: true, yonetici_okuma_kaynagi: 'supabase' }, govde)));

test('yonetici switch independent: iki anahtar birbirini etkilemez', async () => {
  const taze = yoneticiRpc(() => ({ kopya_guncel: true, kopya_guncel_yonetici: true }));
  const a = kur({ depo: { tarla_okuma_kaynagi: 'supabase', tarla_yonetici_okuma_kaynagi: 'sheet' }, yanitlar: { rpc: taze } });
  assert.strictEqual((await a.ctx.Api.get('durum')).kaynak, 'vt');
  assert.strictEqual((await a.ctx.Api.get('tarlalar')).kaynak, 'vt');
  a.temizle();
  for (const e of YONETICI_OKUMALARI) assert.strictEqual((await a.ctx.Api.get(e, { tarla_id: 'T1' })).kaynak, 'as', e);
  assert.deepStrictEqual(a.rpcAdlari(), []);

  const b = kur(Object.assign({ yanitlar: { rpc: taze } }, YONETICI_KOPYA));
  for (const e of YONETICI_OKUMALARI) assert.strictEqual((await b.ctx.Api.get(e, { tarla_id: 'T1' })).kaynak, 'vt', e);
  assert.strictEqual(b.asGetSayisi(), 0);
  assert.strictEqual((await b.ctx.Api.get('durum')).kaynak, 'as');
});

test('yonetici_okuma_kaynagi dort cevabin her birinden kaydedilir; durum ve okuma_kaynagi ona dokunmaz', async () => {
  for (const e of YONETICI_OKUMALARI) {
    const v = kur({ yanitlar: { as: () => cevap({ ok: true, kaynak: 'as', okuma_kaynagi: 'golge', yonetici_okuma_kaynagi: 'supabase' }) } });
    await v.ctx.Api.get('tarlalar');
    assert.strictEqual(v.depo.tarla_yonetici_okuma_kaynagi, undefined);
    await v.ctx.Api.get(e);
    assert.strictEqual(v.depo.tarla_yonetici_okuma_kaynagi, 'supabase', e);
    assert.strictEqual(v.depo.tarla_okuma_kaynagi, undefined, e);
    await v.ctx.Api.get('durum');
    assert.strictEqual(v.depo.tarla_okuma_kaynagi, 'golge');
  }
  // Kopyadan gelen cevap 'sheet' derse sonraki okuma Apps Script'e doner.
  const k = kur(Object.assign({ yanitlar: { rpc: yoneticiRpc(() => ({ kopya_guncel_yonetici: true }), { yonetici_okuma_kaynagi: 'sheet' }) } }, YONETICI_KOPYA));
  assert.strictEqual((await k.ctx.Api.get('bakim_ozet')).kaynak, 'vt');
  assert.strictEqual((await k.ctx.Api.get('bakim_ozet')).kaynak, 'as');
});

test('kopya_guncel_yonetici false (ya da yok) → fallback, dolu onbellek de kullanilmaz', async () => {
  let d = { kopya_guncel: true, kopya_guncel_yonetici: true };
  const v = kur(Object.assign({ yanitlar: { rpc: yoneticiRpc(() => d) } }, YONETICI_KOPYA));
  for (const e of YONETICI_OKUMALARI) await v.ctx.Api.get(e);
  v.temizle();
  for (const e of YONETICI_OKUMALARI) assert.strictEqual((await v.ctx.Api.get(e)).kaynak, 'vt', e);
  assert.deepStrictEqual(v.rpcAdlari(), YONETICI_OKUMALARI.map(() => 'degisiklik_no')); // onbellek dolu
  for (const eski of [{ kopya_guncel: true, kopya_guncel_yonetici: false }, { kopya_guncel: true }]) {
    d = eski;
    for (const e of YONETICI_OKUMALARI) assert.strictEqual((await v.ctx.Api.get(e)).kaynak, 'as', e + JSON.stringify(eski));
  }
  // Yonetici sekmesinin kiri durum'u etkilemez; tersinde durum yine kopya_guncel'e bakar.
  const s = kur(Object.assign({ yanitlar: { rpc: yoneticiRpc(() => d) } }, SUPABASE));
  d = { kopya_guncel: true, kopya_guncel_yonetici: false };
  assert.strictEqual((await s.ctx.Api.get('durum')).kaynak, 'vt');
  d = { kopya_guncel: false, kopya_guncel_yonetici: true };
  assert.strictEqual((await s.ctx.Api.get('durum')).kaynak, 'as');
});

test('yonetici cevabinin kendisi guncel degilse (kopya_guncel false ya da yok) Apps Script', async () => {
  for (const kopya_guncel of [false, undefined]) {
    const v = kur(Object.assign({ yanitlar: { rpc: yoneticiRpc(() => ({ kopya_guncel_yonetici: true }), { kopya_guncel }) } }, YONETICI_KOPYA));
    for (const e of YONETICI_OKUMALARI) assert.strictEqual((await v.ctx.Api.get(e)).kaynak, 'as', e);
    assert.deepStrictEqual(v.rpcAdlari().filter((a) => a !== 'degisiklik_no'), YONETICI_OKUMALARI);
  }
});

test('tarla_id param mapped: p_tarla_id gider, her tarla ayri onbellek kaydi', async () => {
  const v = kur(Object.assign({ yanitlar: { rpc: yoneticiRpc(() => ({ kopya_guncel_yonetici: true })) } }, YONETICI_KOPYA));
  await v.ctx.Api.get('tarla_isleri', { tarla_id: 'T1' });
  await v.ctx.Api.get('tarla_isleri', { tarla_id: 'T2' });
  await v.ctx.Api.get('tarla_isleri', { tarla_id: 'T1' });
  assert.deepStrictEqual(v.istekler.filter((i) => i.url.endsWith('/rpc/tarla_isleri')).map((i) => i.govde),
    [{ p_tarla_id: 'T1' }, { p_tarla_id: 'T2' }]);
});

test('yonetici okumalarinda ilgili kapi numarasi degisince yeniden cekilir', async () => {
  const kapilar = { makine_listesi: ['makineler', 'ayarlar'], bakim_ozet: ['makineler', 'ayarlar'],
    is_secenekleri: ['isler', 'makineler', 'ekip', 'ayarlar'], tarla_isleri: ['isler', 'makineler', 'tarlalar', 'ayarlar'] };
  for (const [e, beklenen] of Object.entries(kapilar)) {
    let no = NOLAR;
    const v = kur(Object.assign({ yanitlar: { rpc: yoneticiRpc(() => ({ kopya_guncel_yonetici: true, no })) } }, YONETICI_KOPYA));
    const cekildi = async () => { v.temizle(); await v.ctx.Api.get(e); return v.rpcAdlari().includes(e); };
    await cekildi();
    const degistiren = [];
    for (const k of Object.keys(NOLAR)) {
      no = Object.assign({}, no, { [k]: no[k] + 1 });
      if (await cekildi()) degistiren.push(k);
    }
    assert.deepStrictEqual(degistiren.sort(), beklenen.slice().sort(), e);
  }
});

test('cache key has Istanbul day: bakim_ozet gece yarisindan sonra dunku kayitla cevaplanmaz', async () => {
  let guncel = true;
  const v = kur(Object.assign({
    simdi: Date.UTC(2026, 11, 14, 20, 59, 0), // 23:59 Istanbul
    yanitlar: { rpc: (ad) => yoneticiRpc(() => ({ kopya_guncel_yonetici: true }), { kopya_guncel: guncel })(ad) }
  }, YONETICI_KOPYA));
  await v.ctx.Api.get('bakim_ozet');
  v.saat.simdi += 30000;
  assert.strictEqual((await v.ctx.Api.get('bakim_ozet')).kaynak, 'vt');
  assert.strictEqual(v.rpcAdlari().filter((a) => a === 'bakim_ozet').length, 1);
  // 00:00:30: hicbir sey yazilmadi, numaralar ayni. Dunun satirlari icin veritabani kopya_guncel false der.
  guncel = false;
  v.saat.simdi += 60000;
  assert.strictEqual((await v.ctx.Api.get('bakim_ozet')).kaynak, 'as');
  assert.strictEqual(v.rpcAdlari().filter((a) => a === 'bakim_ozet').length, 2);
});

test('driver-side refusal falls back without toast: Apps Script cevabi oldugu gibi doner', async () => {
  const v = kur(Object.assign({ yanitlar: {
    rpc: (ad) => (ad === 'degisiklik_no' ? cevap({ ok: true, no: NOLAR, kopya_guncel: true, kopya_guncel_yonetici: true })
      : cevap({ ok: false, hata: 'yetkisiz' })),
    as: (e) => (e === 'oturum_koprusu' ? cevap({ ok: true, erisim: 'e', yenileme: 'y', bitis_ms: Date.UTC(2030, 0, 1) })
      : cevap({ ok: false, hata: 'gecersiz_istek' }))
  } }, YONETICI_KOPYA));
  for (const e of YONETICI_OKUMALARI) {
    // Reddetme yok: ekran yalniz Apps Script'in bugunku cevabini gorur.
    assert.deepStrictEqual(await v.ctx.Api.get(e, { tarla_id: 'T1' }), { ok: false, hata: 'gecersiz_istek' }, e);
  }
  assert.deepStrictEqual(v.rpcAdlari().filter((a) => a !== 'degisiklik_no'), YONETICI_OKUMALARI); // kopya denendi
  assert.strictEqual(v.asGetSayisi(), 4);
  assert.strictEqual(v.depo.tarla_yonetici_okuma_kaynagi, 'supabase');
});

test('golge: makine_listesi karsilastirmasi yalniz foto farkini yok sayar', async () => {
  const makine = { makine_id: 'M1', ad: 'A' };
  const ortam = (kopyaAd) => kur({ depo: { tarla_okuma_kaynagi: 'sheet', tarla_yonetici_okuma_kaynagi: 'golge' }, yanitlar: {
    as: (e) => (e === 'oturum_koprusu' ? cevap({ ok: true, erisim: 'e', yenileme: 'y', bitis_ms: Date.UTC(2030, 0, 1) })
      : cevap({ ok: true, yonetici_okuma_kaynagi: 'golge', makineler: [Object.assign({ foto: 'data:x' }, makine)] })),
    rpc: (ad) => (ad === 'golge_fark' ? cevap({ ok: true })
      : cevap({ ok: true, yonetici_okuma_kaynagi: 'golge', kopya_guncel: true, makineler: [Object.assign({}, makine, { ad: kopyaAd })] }))
  } });
  const ayni = ortam('A');
  assert.strictEqual((await ayni.ctx.Api.get('makine_listesi')).makineler[0].foto, 'data:x'); // ekrana Apps Script cevabi
  await bekle();
  assert.deepStrictEqual(ayni.rpcAdlari(), ['makine_listesi']);
  const farkli = ortam('B');
  await farkli.ctx.Api.get('makine_listesi');
  await bekle();
  assert.deepStrictEqual(farkli.istekler.filter((i) => i.url.endsWith('/rpc/golge_fark')).map((i) => i.govde),
    [{ p_eylem: 'makine_listesi', p_yollar: ['makineler[0].ad'] }]);
  // Baska okumada foto yok sayilmaz.
  const baska = ortam('A');
  await baska.ctx.Api.get('is_secenekleri');
  await bekle();
  assert.deepStrictEqual(baska.istekler.filter((i) => i.url.endsWith('/rpc/golge_fark')).map((i) => i.govde.p_yollar), [['makineler[0].foto']]);
});
