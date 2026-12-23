// Api.get okuma yonlendirmesi (docs/features/08-offline-pwa.md 8.5): durum ve
// tarlalar okuma_kaynagi'na gore Apps Script ya da veritabani kopyasindan gelir;
// kopya guncel degilse ya da cagri basarisizsa ekran yine Apps Script'ten dolar.
// Yonetici okumalari: api-yonlendirme-yonetici.test.js.
const test = require('node:test');
const assert = require('node:assert');
const { kur, cevap, bekle, API_URL } = require('./vt-ortam');

const SUPABASE = { depo: { tarla_okuma_kaynagi: 'supabase' } };

test('routes by kaynak: sheet yalniz Apps Script, supabase yalniz rpc adresleri', async () => {
  const s = kur();
  const y = await s.ctx.Api.get('durum');
  assert.strictEqual(y.kaynak, 'as');
  await s.ctx.Api.get('tarlalar');
  assert.ok(s.istekler.length === 2 && s.istekler.every((i) => i.url.startsWith(API_URL)));

  const v = kur(SUPABASE);
  await v.ctx.Api.get('durum'); // ilk cagri oturumu kopruden alir
  v.temizle();
  assert.strictEqual((await v.ctx.Api.get('durum', { tumu: '1' })).kaynak, 'vt');
  assert.strictEqual((await v.ctx.Api.get('tarlalar')).kaynak, 'vt');
  assert.ok(v.istekler.length >= 2 && v.istekler.every((i) => i.url.includes('/rest/v1/rpc/')), JSON.stringify(v.istekler.map((i) => i.url)));
  // Diger eylemler kopyadan okunmaz.
  v.temizle();
  await v.ctx.Api.get('gecmis', { is_id: 'IE-1' });
  assert.deepStrictEqual(v.istekler.map((i) => i.url.startsWith(API_URL)), [true]);
});

test('supabase: parametreler p_ adlariyla gider, ayarlanmayanlar gonderilmez', async () => {
  const v = kur(SUPABASE);
  await v.ctx.Api.get('durum', { tumu: '1' });
  await v.ctx.Api.get('durum', { baslangic: '2026-12-14', bitis: '2026-12-15' });
  await v.ctx.Api.get('tarlalar');
  const govdeler = v.istekler.filter((i) => /rpc\/(durum|tarlalar)$/.test(i.url)).map((i) => i.govde);
  assert.deepStrictEqual(govdeler, [{ p_tumu: true }, { p_baslangic: '2026-12-14', p_bitis: '2026-12-15' }, {}]);
});

test('falls back when Supabase fails: ag hatasi, kopya_guncel false, 500, ok false', async () => {
  const durumlar = [
    () => new Error('ag yok'),
    () => cevap({ ok: true, kopya_guncel: false, is_emirleri: [] }),
    () => cevap({ message: 'hata' }, 500),
    () => cevap({ ok: false, hata: 'yetkisiz' })
  ];
  for (const d of durumlar) {
    const v = kur(Object.assign({ yanitlar: { rpc: (ad) => (ad === 'degisiklik_no' ? cevap({ ok: true, kopya_guncel: true, no: { isler: 1 } }) : d()) } }, SUPABASE));
    const y = await v.ctx.Api.get('durum');
    assert.strictEqual(y.kaynak, 'as', String(d));
    assert.strictEqual(v.asGetSayisi(), 1);
  }
  // degisiklik_no da basarisizsa ayni sekilde Apps Script'e dusulur.
  const v = kur(Object.assign({ yanitlar: { rpc: () => new Error('ag yok') } }, SUPABASE));
  assert.strictEqual((await v.ctx.Api.get('tarlalar')).kaynak, 'as');
  // Kopru de basarisizsa (kisi pasif) yine Apps Script.
  const p = kur(Object.assign({ yanitlar: { as: (e) => (e === 'oturum_koprusu' ? cevap({ ok: false, hata: 'kisi_pasif' }) : cevap({ ok: true, kaynak: 'as' })) } }, SUPABASE));
  assert.strictEqual((await p.ctx.Api.get('durum')).kaynak, 'as');
});

test('Apps Script de ag hatasi verirse cagri eskisi gibi reddedilir', async () => {
  const v = kur(Object.assign({ yanitlar: { rpc: () => new Error('ag yok'), as: () => new Error('ag yok') } }, SUPABASE));
  await assert.rejects(v.ctx.Api.get('durum'));
});

test('refreshes then bridges: suresi dolan erisim yenilenir; yenileme 401 ise bir kopru, sonra basari', async () => {
  // Yenileme basarili: kopru yok, yeni erisim kullanilir.
  const a = kur(SUPABASE);
  await a.ctx.Api.get('tarlalar');
  a.saat.simdi += 3600000; a.temizle();
  assert.strictEqual((await a.ctx.Api.get('tarlalar')).kaynak, 'vt');
  assert.strictEqual(a.istekler.filter((i) => i.url.includes('/auth/v1/token?grant_type=refresh_token')).length, 1);
  assert.strictEqual(a.kopruSayisi(), 0);
  assert.ok(a.istekler.filter((i) => i.url.includes('/rpc/')).every((i) => i.headers.Authorization === 'Bearer yenilenmis'));

  // Yenileme 401: tek kopru, tekrar deneme basarili.
  const b = kur(Object.assign({ yanitlar: { yenile: () => cevap({ msg: 'x' }, 401) } }, SUPABASE));
  await b.ctx.Api.get('tarlalar');
  b.saat.simdi += 3600000; b.temizle();
  assert.strictEqual((await b.ctx.Api.get('tarlalar')).kaynak, 'vt');
  assert.strictEqual(b.kopruSayisi(), 1);
  assert.ok(b.istekler.filter((i) => i.url.includes('/rpc/')).every((i) => i.headers.Authorization === 'Bearer erisim2'));
});

test('rpc 401: bir kopru ve bir tekrar; ikinci 401 Apps Script yedegine duser', async () => {
  let erisim1Gecersiz = false;
  const v = kur(Object.assign({ yanitlar: { rpc: (ad, g, k) => {
    if (erisim1Gecersiz && k.headers.Authorization === 'Bearer erisim1') return cevap({ message: 'JWT expired' }, 401);
    return ad === 'degisiklik_no' ? cevap({ ok: true, kopya_guncel: true, no: {} }) : cevap({ ok: true, kaynak: 'vt', kopya_guncel: true });
  } } }, SUPABASE));
  await v.ctx.Api.get('durum'); // oturum: erisim1
  erisim1Gecersiz = true; // sunucu oturumu kapatti, sure dolmadan
  v.temizle();
  assert.strictEqual((await v.ctx.Api.get('durum')).kaynak, 'vt');
  assert.strictEqual(v.kopruSayisi(), 1);
  assert.strictEqual(v.asGetSayisi(), 0);

  // Her erisim reddedilirse: cagri basina en cok bir kopru, sonuc Apps Script.
  // Yedek cevap da 'supabase' der: cihaz kopyayi denemeyi surdurur.
  const h = kur(Object.assign({ asKaynak: 'supabase', yanitlar: { rpc: () => cevap({ message: 'JWT expired' }, 401) } }, SUPABASE));
  const y = await h.ctx.Api.get('durum');
  assert.strictEqual(y.kaynak, 'as');
  assert.strictEqual(h.kopruSayisi(), 1);
  // Taze kopruden sonra yine 401: 5 dk kopru yok (her okumada kopru + Apps Script olmasin).
  h.saat.simdi += 20000;
  assert.strictEqual((await h.ctx.Api.get('durum')).kaynak, 'as');
  assert.strictEqual(h.kopruSayisi(), 1);
  h.saat.simdi += 300000;
  await h.ctx.Api.get('durum');
  assert.strictEqual(h.kopruSayisi(), 2);

  // Ilk oturum da kopruden gelip hemen 401 alirsa ayni bekleme.
  const k = kur(Object.assign({ asKaynak: 'supabase', yanitlar: { rpc: () => cevap({ message: 'JWT invalid' }, 401) } }, SUPABASE));
  await k.ctx.Api.get('tarlalar');
  await k.ctx.Api.get('tarlalar');
  assert.strictEqual(k.kopruSayisi(), 1);
});

test('change numbers skip refetch: ayni numaralar ve 300 sn icinde onbellekten doner', async () => {
  let no = 1;
  let durumSayisi = 0;
  const v = kur(Object.assign({ yanitlar: { rpc: (ad) => {
    if (ad === 'degisiklik_no') return cevap({ ok: true, kopya_guncel: true, no: { tarlalar: 1, isler: no, konum: 1, makineler: 1, ayarlar: 1, ekip: 1 } });
    durumSayisi += 1;
    return cevap({ ok: true, kaynak: 'vt', sayac: durumSayisi, kopya_guncel: true, is_emirleri: [{ is_id: 'IE-1' }] });
  } } }, SUPABASE));
  const ilk = await v.ctx.Api.get('durum');
  v.saat.simdi += 60000;
  const ikinci = await v.ctx.Api.get('durum');
  assert.strictEqual(durumSayisi, 1);
  assert.strictEqual(JSON.stringify(ikinci), JSON.stringify(ilk));
  ikinci.is_emirleri.push({ is_id: 'degistirildi' }); // cagiran degistirse de onbellek bozulmaz
  assert.strictEqual((await v.ctx.Api.get('durum')).is_emirleri.length, 1);
  // Baska parametre ayri kayit.
  await v.ctx.Api.get('durum', { tumu: '1' });
  assert.strictEqual(durumSayisi, 2);
  // Numara degisince yeniden cekilir.
  no = 2;
  assert.strictEqual((await v.ctx.Api.get('durum')).sayac, 3);
  // 300 sn'den eski kayit yeniden cekilir.
  v.saat.simdi += 301000;
  await v.ctx.Api.get('durum');
  assert.strictEqual(durumSayisi, 4);
});

test('stale copy skips the cache: degisiklik_no kopya_guncel false (ya da yok) ise onbellek kullanilmaz, Apps Script', async () => {
  let guncel = true;
  let durumSayisi = 0;
  const v = kur(Object.assign({ yanitlar: { rpc: (ad) => {
    if (ad === 'degisiklik_no') return cevap(Object.assign({ ok: true, no: { tarlalar: 1, isler: 1, konum: 1, makineler: 1, ayarlar: 1, ekip: 1 } },
      guncel === null ? {} : { kopya_guncel: guncel }));
    durumSayisi += 1;
    return cevap({ ok: true, kaynak: 'vt', kopya_guncel: true });
  } } }, SUPABASE));
  assert.strictEqual((await v.ctx.Api.get('durum')).kaynak, 'vt');
  assert.strictEqual((await v.ctx.Api.get('tarlalar')).kaynak, 'vt');
  // Itme basarisiz oldu, numaralar ayni kaldi: onbellekteki eski cevap verilmez.
  guncel = false;
  assert.strictEqual((await v.ctx.Api.get('durum')).kaynak, 'as');
  assert.strictEqual((await v.ctx.Api.get('tarlalar')).kaynak, 'as');
  guncel = null; // alan yoksa da guncel sayilmaz
  assert.strictEqual((await v.ctx.Api.get('durum')).kaynak, 'as');
  assert.strictEqual(durumSayisi, 2);
  assert.strictEqual(v.asGetSayisi(), 3);
});

test('tarlalar falls back when the copy is stale: kopya_guncel false ya da yok', async () => {
  for (const ek of [{ kopya_guncel: false }, {}]) {
    const v = kur(Object.assign({ yanitlar: { rpc: (ad) => (ad === 'degisiklik_no'
      ? cevap({ ok: true, kopya_guncel: true, no: { tarlalar: 1 } })
      : cevap(Object.assign({ ok: true, kaynak: 'vt', surum: 'x', tarlalar: [] }, ek))) } }, SUPABASE));
    assert.strictEqual((await v.ctx.Api.get('tarlalar')).kaynak, 'as', JSON.stringify(ek));
  }
});

test('new Istanbul date forces refetch: Istanbul gece yarisi, numara degismese de', async () => {
  let durumSayisi = 0;
  const v = kur(Object.assign({
    simdi: Date.UTC(2026, 11, 14, 20, 59, 0), // 23:59 Istanbul
    yanitlar: { rpc: (ad) => {
      if (ad === 'degisiklik_no') return cevap({ ok: true, kopya_guncel: true, no: { tarlalar: 1, isler: 1, konum: 1, makineler: 1, ayarlar: 1, ekip: 1 } });
      durumSayisi += 1;
      return cevap({ ok: true, kaynak: 'vt', kopya_guncel: true });
    } }
  }, SUPABASE));
  await v.ctx.Api.get('durum');
  v.saat.simdi += 30000; // 23:59:30, ayni gun
  await v.ctx.Api.get('durum');
  assert.strictEqual(durumSayisi, 1);
  v.saat.simdi += 60000; // 00:00:30 Istanbul (UTC hala 14 Aralik)
  await v.ctx.Api.get('durum');
  assert.strictEqual(durumSayisi, 2);
});

test('golge reports paths only: cevap Apps Script, fark yalniz anahtar yolu olarak gider', async () => {
  const asCevap = { ok: true, kaynak: 'ayni', okuma_kaynagi: 'golge', sunucu_zamani: '2026-12-14T12:00:00', konumlar: [{ sofor: 'A' }],
    is_emirleri: [{ is_id: 'IE-1', durum: 'Yapılacak', plan_notu: 'gizli plan' }] };
  const vtCevap = { ok: true, kaynak: 'ayni', okuma_kaynagi: 'golge', sunucu_zamani: '2026-12-14T12:00:05', konumlar: [], kopya_guncel: true,
    is_emirleri: [{ is_id: 'IE-1', durum: 'Başlandı', plan_notu: 'baska plan' }] };
  const v = kur({ depo: { tarla_okuma_kaynagi: 'golge' }, yanitlar: {
    as: (e) => (e === 'oturum_koprusu' ? cevap({ ok: true, erisim: 'e', yenileme: 'y', bitis_ms: Date.UTC(2030, 0, 1) }) : cevap(asCevap)),
    rpc: (ad) => (ad === 'golge_fark' ? cevap({ ok: true }) : cevap(vtCevap))
  } });
  const y = await v.ctx.Api.get('durum');
  assert.deepStrictEqual(y, asCevap);
  await bekle();
  const fark = v.istekler.filter((i) => i.url.endsWith('/rpc/golge_fark'));
  assert.strictEqual(fark.length, 1);
  assert.deepStrictEqual(fark[0].govde, { p_eylem: 'durum', p_yollar: ['is_emirleri[0].durum', 'is_emirleri[0].plan_notu'] });
  const metin = JSON.stringify(fark[0].govde);
  ['Yapılacak', 'Başlandı', 'gizli plan', 'baska plan', 'IE-1'].forEach((d) => assert.ok(!metin.includes(d), d));

  // Ayni cevaplarda fark gonderilmez; arka plan hatasi yutulur.
  const ayni = kur({ depo: { tarla_okuma_kaynagi: 'golge' }, yanitlar: {
    rpc: (ad) => (ad === 'golge_fark' ? cevap({ ok: true }) : cevap({ ok: true, kaynak: 'as', eylem: 'tarlalar', okuma_kaynagi: 'sheet', is_emirleri: [], tarlalar: [], surum: 'baska', kopya_guncel: true }))
  } });
  assert.strictEqual((await ayni.ctx.Api.get('tarlalar')).kaynak, 'as');
  await bekle();
  assert.deepStrictEqual(ayni.rpcAdlari(), ['tarlalar']);
  const hatali = kur({ depo: { tarla_okuma_kaynagi: 'golge' }, yanitlar: { rpc: () => new Error('ag yok') } });
  assert.strictEqual((await hatali.ctx.Api.get('durum')).kaynak, 'as');
  await bekle();
});

test('her durum cevabi okuma_kaynagi ile kaydi gunceller; tarlalar kayitli degeri izler', async () => {
  const v = kur({ asKaynak: 'supabase' });
  await v.ctx.Api.get('tarlalar');
  assert.strictEqual(v.depo.tarla_okuma_kaynagi, undefined); // tarlalar kaynagi degistirmez
  await v.ctx.Api.get('durum');
  assert.strictEqual(v.depo.tarla_okuma_kaynagi, 'supabase');
  v.temizle();
  assert.strictEqual((await v.ctx.Api.get('tarlalar')).kaynak, 'vt');
  // Kopyadan gelen durum 'sheet' derse sonraki okumalar Apps Script'e doner.
  v.y.rpc = (ad) => (ad === 'degisiklik_no' ? cevap({ ok: true, kopya_guncel: true, no: {} }) : cevap({ ok: true, kaynak: 'vt', okuma_kaynagi: 'sheet', kopya_guncel: true }));
  await v.ctx.Api.get('durum');
  assert.strictEqual(v.depo.tarla_okuma_kaynagi, 'sheet');
  v.temizle();
  assert.strictEqual((await v.ctx.Api.get('durum')).kaynak, 'as');
  assert.strictEqual(v.rpcAdlari().length, 0);
});

test('veritabani.js yuklenmediyse Api.get her eylemde Apps Script yoluna duser, hata atmaz', async () => {
  const s = kur({ veritabaniYok: true, depo: { tarla_okuma_kaynagi: 'supabase' } });
  assert.strictEqual(typeof s.ctx.Veritabani, 'undefined');
  for (const eylem of ['durum', 'tarlalar', 'gecmis']) {
    const y = await s.ctx.Api.get(eylem);
    assert.strictEqual(y.kaynak, 'as', eylem);
  }
  assert.ok(s.istekler.every((i) => i.url.startsWith(API_URL)));
});
