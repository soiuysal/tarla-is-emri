// Veritabani istemcisi (web/js/platform/veritabani.js): yalniz api semasindaki
// okuma fonksiyonlari, oturum yenileme/kopru, cikista oturumun silinmesi,
// golge karsilastirmasinda yalniz anahtar yollari.
const test = require('node:test');
const assert = require('node:assert');
const { kur, cevap, API_URL } = require('./vt-ortam');

test('rpc: POST /rest/v1/rpc/<ad>, api profili, apikey ve Bearer erisim ile', async () => {
  const v = kur();
  const y = await v.ctx.Veritabani.rpc('durum', { p_tumu: true });
  assert.strictEqual(y.kaynak, 'vt');
  const r = v.istekler.filter((i) => i.url.includes('/rest/v1/'));
  assert.strictEqual(r.length, 1);
  assert.strictEqual(r[0].url, v.ctx.Veritabani.URL + '/rest/v1/rpc/durum');
  assert.strictEqual(r[0].method, 'POST');
  assert.deepStrictEqual(r[0].govde, { p_tumu: true });
  assert.strictEqual(r[0].headers['Content-Profile'], 'api');
  assert.strictEqual(r[0].headers['Content-Type'], 'application/json');
  assert.strictEqual(r[0].headers.apikey, v.ctx.Veritabani.ANON_ANAHTAR);
  assert.strictEqual(r[0].headers.Authorization, 'Bearer erisim1');
  // Kopru, mevcut Apps Script tokeniyle POST edilir.
  const k = v.istekler.filter((i) => i.url === API_URL && i.method === 'POST');
  assert.deepStrictEqual(k.map((i) => [i.govde.action, i.govde.token]), [['oturum_koprusu', 'tokA']]);
});

test('rpc: listede olmayan fonksiyon hic istek atmadan reddedilir', async () => {
  const v = kur();
  for (const ad of ['ayna_yaz', 'kisi_auth', 'golge_ozet', '../tablo']) {
    await assert.rejects(v.ctx.Veritabani.rpc(ad, {}));
  }
  assert.strictEqual(v.istekler.length, 0);
});

test('ayni anda iki rpc tek kopru kullanir; oturum sonraki cagrilarda yeniden kullanilir', async () => {
  const v = kur();
  await Promise.all([v.ctx.Veritabani.rpc('durum', {}), v.ctx.Veritabani.rpc('tarlalar', {})]);
  await v.ctx.Veritabani.rpc('degisiklik_no', {});
  assert.strictEqual(v.kopruSayisi(), 1);
  // Sayfa yeniden acilsa da (yeni baglam, ayni depo) kopruye gidilmez.
  const yeni = kur({ depo: v.depo });
  await yeni.ctx.Veritabani.rpc('durum', {});
  assert.strictEqual(yeni.kopruSayisi(), 0);
});

test('oturum kisiye bagli: baska token ile acilan cihaz eski oturumu kullanmaz', async () => {
  const v = kur();
  await v.ctx.Veritabani.rpc('durum', {});
  v.tokenDegistir('tokB');
  await v.ctx.Veritabani.rpc('durum', {});
  assert.strictEqual(v.kopruSayisi(), 2);
  assert.strictEqual(v.istekler.filter((i) => i.url.includes('/rpc/')).pop().headers.Authorization, 'Bearer erisim2');
  assert.ok(!Object.values(v.depo).join('').includes('tokB'), 'token kopyasi saklanmaz');
});

test('ayni tarayicida iki sekme (yonetici + sofor) birbirinin oturumunu silmez', async () => {
  // Iki sekme ayni localStorage'i paylasir; her biri kendi kimligiyle okur.
  const depo = {};
  const yonetici = kur({ ortakDepo: depo, token: 'tokY' });
  const sofor = kur({ ortakDepo: depo, token: 'tokS' });
  for (let i = 0; i < 3; i++) {
    await yonetici.ctx.Veritabani.rpc('durum', {});
    await sofor.ctx.Veritabani.rpc('durum', {});
  }
  assert.strictEqual(yonetici.kopruSayisi() + sofor.kopruSayisi(), 2);
  assert.ok(!JSON.stringify(depo).includes('tokY') && !JSON.stringify(depo).includes('tokS'), 'token kopyasi saklanmaz');
});

test('cihazda en cok uc kimligin oturumu saklanir', async () => {
  const depo = {};
  for (const t of ['t1', 't2', 't3', 't4']) {
    const v = kur({ ortakDepo: depo, token: t });
    await v.ctx.Veritabani.rpc('durum', {});
  }
  assert.strictEqual(Object.keys(JSON.parse(depo.tarla_vt_oturum)).length, 3);
});

test('kopru reddederse rpc reddedilir ve 5 dakika yeniden kopru denenmez', async () => {
  const v = kur({ yanitlar: { as: () => cevap({ ok: false, hata: 'oturum_kurulamadi' }) } });
  await assert.rejects(v.ctx.Veritabani.rpc('durum', {}));
  await assert.rejects(v.ctx.Veritabani.rpc('durum', {}));
  assert.strictEqual(v.kopruSayisi(), 1);
  assert.strictEqual(v.istekler.filter((i) => i.url.includes('/rest/v1/')).length, 0);
  v.saat.simdi += 5 * 60 * 1000 + 1;
  await assert.rejects(v.ctx.Veritabani.rpc('durum', {}));
  assert.strictEqual(v.kopruSayisi(), 2);
});

test('logout clears the database session: Oturum.cikisYap veritabani oturumunu siler', async () => {
  const v = kur({ gercekOturum: true, depo: { tarla_oturum: JSON.stringify({ mod: 'sofor', ad: 'A', token: 'tokA' }) } });
  await v.ctx.Veritabani.rpc('durum', {});
  const anahtarlar = () => Object.keys(v.depo).filter((k) => k !== 'tarla_oturum');
  assert.strictEqual(anahtarlar().length, 1);
  assert.ok(JSON.stringify(v.depo).includes('erisim1'));
  v.ctx.Oturum.cikisYap();
  assert.deepStrictEqual(anahtarlar(), []);
  assert.ok(!JSON.stringify(v.depo).includes('erisim1'));
  // Yeni giris: yeni kopru.
  v.ctx.Oturum.girisYap('B', 'tokB');
  await v.ctx.Veritabani.rpc('durum', {});
  assert.strictEqual(v.kopruSayisi(), 2);
  // Baska kisinin girisi de eski oturumu birakir.
  v.ctx.Oturum.girisYap('C', 'tokC');
  assert.ok(!JSON.stringify(v.depo).includes('erisim2'));
});

test('kaynak: varsayilan sheet; yalniz bilinen degerler kaydedilir', () => {
  const v = kur();
  assert.strictEqual(v.ctx.Veritabani.kaynak(), 'sheet');
  v.ctx.Veritabani.kaynakKaydet('golge');
  assert.strictEqual(v.ctx.Veritabani.kaynak(), 'golge');
  v.ctx.Veritabani.kaynakKaydet('baska');
  v.ctx.Veritabani.kaynakKaydet(undefined);
  assert.strictEqual(v.ctx.Veritabani.kaynak(), 'golge');
  v.depo.tarla_okuma_kaynagi = 'bozuk';
  assert.strictEqual(v.ctx.Veritabani.kaynak(), 'sheet');
});

test("kaynak('yonetici'): ayri kayit, ayni kurallar", () => {
  const v = kur();
  const V = v.ctx.Veritabani;
  assert.strictEqual(V.kaynak('yonetici'), 'sheet');
  V.kaynakKaydet('supabase', 'yonetici');
  assert.deepStrictEqual([V.kaynak(), V.kaynak('yonetici')], ['sheet', 'supabase']);
  assert.deepStrictEqual(v.depo, { tarla_yonetici_okuma_kaynagi: 'supabase' });
  V.kaynakKaydet('golge');
  V.kaynakKaydet('baska', 'yonetici');
  assert.deepStrictEqual([V.kaynak(), V.kaynak('yonetici')], ['golge', 'supabase']);
  v.depo.tarla_yonetici_okuma_kaynagi = 'bozuk';
  assert.strictEqual(V.kaynak('yonetici'), 'sheet');
});

test('rpc: dort yonetici okumasi listede', async () => {
  const v = kur();
  for (const ad of ['makine_listesi', 'bakim_ozet', 'is_secenekleri', 'tarla_isleri']) await v.ctx.Veritabani.rpc(ad, {});
  assert.deepStrictEqual(v.rpcAdlari(), ['makine_listesi', 'bakim_ozet', 'is_secenekleri', 'tarla_isleri']);
});

test('farkYollari: yalniz farkli anahtar yollari; degerler, yoksayilanlar ve fazlasi yok', () => {
  const v = kur();
  const f = (a, b, y) => JSON.parse(JSON.stringify(v.ctx.Veritabani.farkYollari(a, b, y)));
  assert.deepStrictEqual(f({ a: 1, b: { c: [1, 2] } }, { a: 1, b: { c: [1, 2] } }), []);
  assert.deepStrictEqual(f(
    { ok: true, sunucu_zamani: 'x', surum: '1', konumlar: [1], is_emirleri: [{ durum: 'A', girdiler: [{ doz: 1 }] }], yeni: 1 },
    { ok: true, sunucu_zamani: 'y', surum: '2', konumlar: [], kopya_guncel: true, is_emirleri: [{ durum: 'B', girdiler: [{ doz: '1' }] }], fazla: 2 }),
  ['is_emirleri[0].durum', 'is_emirleri[0].girdiler[0].doz', 'yeni', 'fazla']);
  // Dizi uzunlugu farki: eksik ogenin yolu.
  assert.deepStrictEqual(f({ l: [1, 2, 3] }, { l: [1] }), ['l[1]', 'l[2]']);
  // Tur farki (nesne / deger) tek yol.
  assert.deepStrictEqual(f({ m: { x: 1 } }, { m: null }), ['m']);
  // Ek yoksay listesi.
  assert.deepStrictEqual(f({ a: 1, b: 1 }, { a: 2, b: 2 }, ['a']), ['b']);
  assert.deepStrictEqual(f({ l: [{ foto: 'x', b: 1 }] }, { l: [{ b: 2 }] }, ['foto']), ['l[0].b']); // her derinlikte
  // En cok 20 yol, hepsi sunucu kuralina uyar (harf, rakam, _ . [ ], <=80).
  const buyuk = { l: Array.from({ length: 50 }, (_, i) => i) };
  const yollar = f(buyuk, { l: [] });
  assert.strictEqual(yollar.length, 20);
  const garip = f({ 'çok garip-anahtar "x"': 1, ['u'.repeat(120)]: 1 }, {});
  assert.strictEqual(garip.length, 2);
  for (const y of yollar.concat(garip)) assert.match(y, /^[A-Za-z0-9_.[\]]{1,80}$/);
  assert.ok(!garip.join('').includes('"'));
});

test('adres ve yayinlanabilir anahtar finans ayariyla ayni (kopya, dosya yuklenmez)', () => {
  const ayar = require('fs').readFileSync(require('path').join(__dirname, '..', 'web', 'js', 'finans', 'ayar.js'), 'utf8');
  const v = kur();
  assert.ok(ayar.includes(`SUPABASE_URL = '${v.ctx.Veritabani.URL}'`));
  assert.ok(ayar.includes(`SUPABASE_ANON_KEY = '${v.ctx.Veritabani.ANON_ANAHTAR}'`));
  assert.ok(v.ctx.Veritabani.ANON_ANAHTAR.startsWith('sb_publishable_'));
});
