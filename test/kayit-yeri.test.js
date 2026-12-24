// Kayit yeri 'vt' iken okuma ve yazma dogrudan veritabanina gider; ulasilamazsa ayni
// istek ayni islem kimligiyle Apps Script'ten gecer (docs/features/08-offline-pwa.md 8.5).
const test = require('node:test');
const assert = require('node:assert');
const { kur, cevap, bekle, API_URL } = require('./vt-ortam');

const VT = { depo: { tarla_kayit_yeri: '{"pilot":"vt"}' } };
const NOLAR = { tarlalar: 1, isler: 1, konum: 1, makineler: 1, ayarlar: 1, ekip: 1 };
const KOPRU = (t) => cevap({ ok: true, erisim: 'E-' + t, yenileme: 'Y-' + t, bitis_ms: Date.UTC(2027, 0, 1), ciftlik_kodu: 'pilot' });
const as = (ek) => (e, k) => {
  const token = k.method === 'POST' ? k.govde.token : new URL(k.url).searchParams.get('token');
  if (e === 'oturum_koprusu') return KOPRU(token);
  return ek ? ek(e, k) : cevap({ ok: true, kaynak: 'as', eylem: e });
};
const vtRpc = (ek) => (ad, g, k) => {
  if (ad === 'degisiklik_no') return cevap({ ok: true, kayit_yeri: 'vt', no: NOLAR });
  return (ek && ek(ad, g, k)) || cevap(Object.assign({ ok: true, kaynak: 'vt', eylem: ad === 'yaz' ? g.p_eylem : ad }, ad === 'durum' ? { kayit_yeri: 'vt' } : {}));
};
const vt = (o = {}) => kur(Object.assign({ yanitlar: Object.assign({ as: as(), rpc: vtRpc() }, o.yanitlar) }, VT, o.depo ? { depo: o.depo } : {}));
const asIstekleri = (v) => v.istekler.filter((i) => i.url.startsWith(API_URL) && !(i.govde && i.govde.action === 'oturum_koprusu'));
const yazmalar = (v) => v.istekler.filter((i) => i.url.endsWith('/rpc/yaz'));
const json = (x) => JSON.parse(JSON.stringify(x));

const OKUMALAR = [['durum', { tumu: '1' }, { p_tumu: true }], ['tarlalar', undefined, {}], ['makine_listesi', undefined, {}], ['bakim_ozet', undefined, {}], ['is_secenekleri', undefined, {}],
  ['tarla_isleri', { tarla_id: 'T001' }, { p_tarla_id: 'T001' }], ['gecmis', { is_id: 'IE-1' }, { p_is_id: 'IE-1' }], ['sofor_makineler', undefined, {}], ['makine_detay', { makine_id: 'M001' }, { p_makine_id: 'M001' }],
  ['makine_fotolari', undefined, {}], ['bakim_anlatim', { plan_id: 'P1' }, { p_plan_id: 'P1' }], ['ayarlarim', undefined, {}], ['sofor_listesi', undefined, {}], ['listeler', undefined, {}]];
const YAZMALAR = ['basla', 'yarim', 'tamamla', 'geri_al', 'not_ekle', 'is_makine', 'saat_gir', 'konum', 'ayar_telefon', 'ayar_foto', 'ayar_kod', 'sofor_kod_yenile', 'sofor_ekle', 'sofor_guncelle',
  'tarla_ekle', 'tarla_guncelle', 'tarla_duzenle', 'mahsul_yenile', 'is_olustur', 'is_iptal', 'is_guncelle', 'is_isaretle', 'makine_kaydet', 'makine_foto', 'servis_kaydet', 'saat_ekle', 'saat_gecersiz',
  'bakim_plani_kaydet', 'bakim_kaydi_ekle', 'bakim_kaydi_gecersiz', 'tarla_ek', 'ayar_kaydet', 'is_turu_kaydet', 'is_hizi_kaydet'];

test('vt: butun okumalar veritabanindan, parametreler p_ adlariyla', async () => {
  const v = vt();
  for (const [ad, p, govde] of OKUMALAR) {
    v.temizle();
    assert.strictEqual((await v.ctx.Api.get(ad, p)).kaynak, 'vt', ad);
    assert.deepStrictEqual(json(v.istekler.find((i) => i.url.endsWith('/rpc/' + ad)).govde), govde, ad);
    assert.strictEqual(asIstekleri(v).length, 0, ad);
  }
});

test('vt: butun yazmalar api.yaz ile; Drive ve oturum isleri Apps Script ile', async () => {
  const v = vt();
  for (const ad of YAZMALAR) {
    v.temizle();
    assert.strictEqual((await v.ctx.Api.post(ad, { x: 1 })).kaynak, 'vt', ad);
    assert.strictEqual(asIstekleri(v).length, 0, ad);
    const g = yazmalar(v)[0].govde;
    assert.strictEqual(g.p_eylem, ad);
    assert.strictEqual(g.p_params.x, 1);
    assert.strictEqual(!!g.p_params.istemci_islem_id, ad !== 'konum', ad);
    assert.ok(!('token' in g.p_params) && !('action' in g.p_params));
  }
  for (const ad of ['makine_ruhsat', 'makine_kilavuz']) assert.strictEqual((await v.ctx.Api.post(ad, {})).kaynak, 'as', ad);
  assert.strictEqual((await v.ctx.Api.get('bakim_resim', { plan_id: 'P', no: 0 })).kaynak, 'as');
  await v.ctx.Api.getGenel('sofor_profilleri');
  assert.strictEqual(asIstekleri(v).at(-1).url.includes('sofor_profilleri'), true);
});

test('sheet: yazmalar Apps Script ile, her yazmanin islem kimligi var, verilen kimlik korunur', async () => {
  const v = kur({ yanitlar: { as: as() } });
  await v.ctx.Api.post('is_iptal', { is_id: 'IE-1' });
  await v.ctx.Api.post('is_iptal', { is_id: 'IE-1', istemci_islem_id: 'benim' });
  await v.ctx.Api.post('konum', { sil: true });
  const g = v.istekler.map((i) => i.govde);
  assert.ok(g[0].istemci_islem_id && g[1].istemci_islem_id === 'benim' && !('istemci_islem_id' in g[2]));
  assert.ok(g.every((x) => !('cift' in x)));
  assert.strictEqual(v.rpcAdlari().length, 0);
});

test('yaniti kaybolan yazma ayni kimlikle Apps Script ten gecer; o da yoksa cagri reddedilir', async () => {
  for (const kayip of [() => new Error('ag yok'), () => cevap({ message: 'x' }, 503)]) {
    const v = vt({ yanitlar: { rpc: vtRpc((ad) => (ad === 'yaz' ? kayip() : null)) } });
    assert.strictEqual((await v.ctx.Api.post('tamamla', { is_id: 'IE-1' })).kaynak, 'as');
    const id = yazmalar(v)[0].govde.p_params.istemci_islem_id;
    assert.ok(id);
    assert.strictEqual(asIstekleri(v)[0].govde.istemci_islem_id, id);
  }
  const v = vt({ yanitlar: { as: () => new Error('ag yok'), rpc: () => new Error('ag yok') } });
  await assert.rejects(v.ctx.Api.post('tamamla', { is_id: 'IE-1' }));
  await assert.rejects(v.ctx.Api.get('durum'));
});

test('is mantigi hatasi kesindir; oturum reddi Apps Script e sorulur', async () => {
  let hata = 'is_bulunamadi';
  const v = vt({ yanitlar: { rpc: vtRpc(() => cevap({ ok: false, hata })) } });
  assert.deepStrictEqual(json(await v.ctx.Api.post('basla', { is_id: 'yok' })), { ok: false, hata });
  assert.deepStrictEqual(json(await v.ctx.Api.get('makine_detay', { makine_id: 'yok' })), { ok: false, hata });
  assert.strictEqual(asIstekleri(v).length, 0);
  for (hata of ['yetkisiz', 'ciftlik_sec']) {
    assert.strictEqual((await v.ctx.Api.post('basla', {})).kaynak, 'as', hata);
    assert.strictEqual((await v.ctx.Api.get('durum')).kaynak, 'as', hata);
  }
});

test('gecis sayfa yenilenmeden ogrenilir: durum yaniti vt derse sonraki istekler veritabanina', async () => {
  const v = kur({ yanitlar: { as: as((e) => cevap({ ok: true, kaynak: 'as', ...(e === 'durum' ? { kayit_yeri: 'vt' } : {}) })), rpc: vtRpc() } });
  assert.strictEqual((await v.ctx.Api.post('basla', {})).kaynak, 'as');
  await v.ctx.Api.get('durum');
  assert.strictEqual((await v.ctx.Api.post('basla', {})).kaynak, 'vt');
  assert.strictEqual((await v.ctx.Api.get('gecmis', { is_id: 'IE-1' })).kaynak, 'vt');
});

test('geri donus ogrenilir: kayit_yeri hatasi ya da vt demeyen durum kaydi siler', async () => {
  const red = vt({ yanitlar: { rpc: vtRpc((ad) => (ad === 'yaz' ? cevap({ ok: false, hata: 'kayit_yeri' }) : null)) } });
  assert.strictEqual((await red.ctx.Api.post('basla', {})).kaynak, 'as');
  assert.strictEqual(asIstekleri(red)[0].govde.istemci_islem_id, yazmalar(red)[0].govde.p_params.istemci_islem_id);
  await red.ctx.Api.post('basla', {});
  assert.strictEqual(yazmalar(red).length, 1, 'ikinci yazma dogrudan Apps Script');
  const no = vt({ yanitlar: { rpc: (ad) => (ad === 'degisiklik_no' ? cevap({ ok: true, kopya_guncel: true, no: NOLAR }) : cevap({ ok: true, kaynak: 'vt' })) } });
  assert.strictEqual((await no.ctx.Api.get('tarlalar')).kaynak, 'as');
  await no.ctx.Api.post('basla', {});
  assert.strictEqual(yazmalar(no).length, 0);
});

test('vt: degisiklik numarasi onbellegi surer, kendi yazmasindan sonra atilir', async () => {
  const v = vt();
  await v.ctx.Api.get('durum'); await v.ctx.Api.get('durum');
  assert.strictEqual(v.rpcAdlari().filter((a) => a === 'durum').length, 1);
  await v.ctx.Api.post('basla', {});
  await v.ctx.Api.get('durum');
  assert.strictEqual(v.rpcAdlari().filter((a) => a === 'durum').length, 2);
});

test('kuyrukta iki kisinin istegi: her biri kendi oturumuyla; baskasinin oturumu cihaza yazilmaz', async () => {
  const v = vt();
  await v.ctx.Api.post('tamamla', { is_id: 'IE-1' }, 'tokB');
  await v.ctx.Api.post('tamamla', { is_id: 'IE-2' });
  await v.ctx.Api.post('tamamla', { is_id: 'IE-3' }, 'tokB');
  assert.deepStrictEqual(yazmalar(v).map((i) => i.headers.Authorization), ['Bearer E-tokB', 'Bearer E-tokA', 'Bearer E-tokB']);
  assert.strictEqual(v.kopruSayisi(), 2);
  assert.ok(!v.depo.tarla_vt_oturum.includes('tokB'));
  // Biri artik taninmiyorsa digeri etkilenmez.
  const p = vt({ yanitlar: { as: (e, k) => (e === 'oturum_koprusu' ? (k.govde.token === 'tokB' ? cevap({ ok: false, hata: 'yetkisiz' }) : KOPRU('tokA')) : cevap({ ok: k.govde.token !== 'tokB', kaynak: 'as', token: k.govde.token })) } });
  const [b, a] = await Promise.all([p.ctx.Api.post('basla', {}, 'tokB'), p.ctx.Api.post('basla', {})]);
  assert.deepStrictEqual([b.kaynak, b.token, a.kaynak], ['as', 'tokB', 'vt']);
});

test('deneme ciftligi: linkten alinir, saklanir, her Apps Script istegine eklenir, pilotla karismaz', async () => {
  const ortakDepo = {};
  const d = kur({ gercekOturum: true, arama: '?y=DT&c=deneme', ortakDepo, yanitlar: { as: as((e) => cevap({ ok: true, kaynak: 'as', kayit_yeri: 'vt' })), rpc: vtRpc() } });
  await d.ctx.Api.get('durum');
  assert.strictEqual(new URL(d.istekler[0].url).searchParams.get('cift'), 'deneme');
  await d.ctx.Api.post('basla', {});
  assert.strictEqual(d.istekler.find((i) => i.govde && i.govde.action === 'oturum_koprusu').govde.cift, 'deneme');
  await d.ctx.Api.getGenel('sofor_profilleri'); await d.ctx.Api.postGenel('sofor_girisi', { ad: 'A', kod: '1' });
  assert.ok(d.istekler.at(-2).url.includes('cift=deneme') && d.istekler.at(-1).govde.cift === 'deneme');
  // Link olmadan acilan ayni cihaz denemede kalir; pilot linki pilota doner ve vt sayilmaz.
  assert.strictEqual(kur({ gercekOturum: true, ortakDepo }).ctx.Oturum.cift(), 'deneme');
  const p = kur({ gercekOturum: true, arama: '?y=PT', ortakDepo, yanitlar: { as: as() } });
  assert.strictEqual(p.ctx.Oturum.cift(), '');
  assert.strictEqual((await p.ctx.Api.post('basla', {})).kaynak, 'as');
  // Baska ciftligin sofor linki, saklanan oturumu kullanmaz.
  const s = { tarla_oturum: JSON.stringify({ mod: 'sofor', ad: 'A', token: 'pilot-tok' }) };
  const g = kur({ gercekOturum: true, arama: '?s=sofor&c=deneme', ortakDepo: s }).ctx.Oturum;
  assert.deepStrictEqual([g.girisBekliyorMu(), g.cift(), g.token()], [true, 'deneme', null]);
  g.girisYap('B', 'dtok');
  assert.strictEqual(JSON.parse(s.tarla_oturum).cift, 'deneme');
  g.cikisYap();
  assert.strictEqual(g.cift(), 'deneme');
  assert.strictEqual(kur({ gercekOturum: true, arama: '?y=PT&c=<b>', ortakDepo: {} }).ctx.Oturum.cift(), '');
});
