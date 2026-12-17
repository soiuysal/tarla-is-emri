// Oturum koprusu: giris yapmis cihaza Supabase oturumu. Ag sahte UrlFetchApp ile.
const test = require('node:test');
const assert = require('node:assert');
const { ortamKur } = require('./sahte-sheet');

const ANAHTAR = 'sb_secret_SAHTE_ANAHTAR_123';
const S = { rol: 'sofor', ad: 'Hakkı' };
const Y = { rol: 'yonetici', ad: 'Yonetici' };

function kur(secenek = {}) {
  const o = ortamKur();
  const { g, sekme } = o;
  sekme('Soforler', [{ ad: 'Hakkı', telefon: '0500', token: 'tok-h', aktif: 'Evet', kisi_id: secenek.kisiId === undefined ? 'K-1' : secenek.kisiId }]);
  const ozellik = { SUPABASE_URL: 'https://x.supabase.test', SUPABASE_SERVICE_KEY: ANAHTAR };
  g.PropertiesService = { getScriptProperties: () => ({
    getProperty: (k) => (k in ozellik ? ozellik[k] : null),
    setProperty: (k, v) => { ozellik[k] = String(v); },
    deleteProperty: (k) => { delete ozellik[k]; }
  }) };
  g.Utilities.getUuid = () => require('node:crypto').randomUUID();
  const sunucu = { bagli: {}, pasif: false, adminHata: false, tokenHata: false, sonSifre: {}, olusan: {}, var: {}, olusturHata: 0, bindHata: 0, pasifIlk: 0 };
  const cagrilar = [];
  g.UrlFetchApp = { fetch(url, s) {
    const govde = s.payload ? JSON.parse(s.payload) : {};
    cagrilar.push({ url, yontem: s.method, govde });
    const yanit = (kod, nesne) => ({ getResponseCode: () => kod, getContentText: () => JSON.stringify(nesne) });
    if (url.includes('/rpc/kisi_auth')) {
      if (sunucu.pasif) return yanit(200, { ok: false, hata: 'kisi_pasif' });
      if (sunucu.pasifIlk > 0) { sunucu.pasifIlk--; return yanit(200, { ok: false, hata: 'kisi_pasif' }); }
      if (govde.p_auth_id && sunucu.bindHata > 0) { sunucu.bindHata--; return yanit(500, {}); }
      if (govde.p_auth_id) { sunucu.bagli[govde.p_kisi_id] = govde.p_auth_id; return yanit(200, { ok: true }); }
      return yanit(200, { ok: true, auth_kullanici_id: sunucu.bagli[govde.p_kisi_id] || null });
    }
    if (url.includes('/auth/v1/admin/users/') && s.method === 'GET') return sunucu.var[url.split('/').pop()] ? yanit(200, { id: url.split('/').pop() }) : yanit(404, {});
    if (sunucu.adminHata && url.includes('/auth/v1/admin/')) return yanit(500, {});
    if (sunucu.olusturHata > 0 && url.endsWith('/auth/v1/admin/users') && s.method === 'POST') { sunucu.olusturHata--; return yanit(500, {}); }
    if (url.endsWith('/auth/v1/admin/users') && s.method === 'POST') {
      if (sunucu.olusan[govde.email]) return yanit(422, {});
      sunucu.olusan[govde.email] = govde.id; sunucu.var[govde.id] = true; return yanit(200, { id: govde.id });
    }
    if (url.includes('/auth/v1/admin/users/') && s.method === 'PUT') { sunucu.sonSifre[url.split('/').pop()] = govde.password; return yanit(200, { id: 'x' }); }
    if (url.includes('/auth/v1/token?grant_type=password')) {
      if (sunucu.tokenHata) return yanit(400, {});
      return yanit(200, { access_token: 'ERISIM', refresh_token: 'YENILEME', expires_at: 1800000000, user: { id: 'u' }, token_type: 'bearer' });
    }
    return yanit(404, {});
  } };
  const gunluk = [];
  g.Logger = { log: (...a) => gunluk.push(a.join(' ')) };
  g.console = { log: (...a) => gunluk.push(a.join(' ')), error: (...a) => gunluk.push(a.join(' ')) };
  return Object.assign(o, { ozellik, cagrilar, sunucu, gunluk });
}
const kisiAuthlar = (o) => o.cagrilar.filter((c) => c.url.includes('/rpc/kisi_auth'));
const json = (x) => JSON.parse(JSON.stringify(x));

test('sofor yalniz kendi kisisi icin oturum alir; istemcinin kisi_id si yok sayilir', () => {
  const o = kur();
  const y = json(o.g.oturumKoprusuIsle_({ token: 'tok-h', kisi_id: 'BASKASI' }, S));
  assert.deepStrictEqual(Object.keys(y).sort(), ['bitis_ms', 'ciftlik_kodu', 'erisim', 'ok', 'yenileme']);
  assert.deepStrictEqual(y, { ok: true, erisim: 'ERISIM', yenileme: 'YENILEME', bitis_ms: 1800000000000, ciftlik_kodu: 'pilot' });
  assert.ok(o.cagrilar.every((c) => !JSON.stringify(c.govde).includes('BASKASI')));
  const olustur = o.cagrilar.find((c) => c.url.endsWith('/admin/users'));
  assert.strictEqual(olustur.govde.email, 'K-1@kisi.fieldmate.invalid');
  assert.strictEqual(olustur.govde.email_confirm, true);
  assert.strictEqual(kisiAuthlar(o)[0].govde.p_kisi_id, 'K-1');
  assert.strictEqual(kisiAuthlar(o)[0].govde.p_ciftlik_kod, 'pilot');
  assert.strictEqual(o.sunucu.bagli['K-1'], 'K-1');
});

test('ikinci cagri ayni auth kullanicisini kullanir (ikinci olusturma yok), sifre her seferinde yeni', () => {
  const o = kur();
  o.g.oturumKoprusuIsle_({ token: 'tok-h' }, S);
  const s1 = Object.values(o.sunucu.sonSifre)[0];
  o.g.oturumKoprusuIsle_({ token: 'tok-h' }, S);
  assert.strictEqual(o.cagrilar.filter((c) => c.url.endsWith('/admin/users') && c.yontem === 'POST').length, 1);
  const s2 = Object.values(o.sunucu.sonSifre)[0];
  assert.ok(s1.length >= 32 && s2.length >= 32 && s1 !== s2);
});

test('kisi_id bos sofor: kimlik uretilir, Soforler itilir, sonra oturum alinir', () => {
  const o = kur({ kisiId: '' });
  const y = json(o.g.oturumKoprusuIsle_({ token: 'tok-h' }, S));
  assert.strictEqual(y.ok, true);
  assert.ok(o.cagrilar.some((c) => c.url.includes('/rpc/ayna_yaz') && c.govde.p_sekme === 'Soforler'));
  assert.ok(kisiAuthlar(o)[0].govde.p_kisi_id);
});

test('pasif uyelik (kisi_auth kisi_pasif) -> kisi_pasif, admin cagrisi yok', () => {
  const o = kur();
  o.sunucu.pasif = true;
  assert.deepStrictEqual(json(o.g.oturumKoprusuIsle_({ token: 'tok-h' }, S)), { ok: false, hata: 'kisi_pasif' });
  assert.strictEqual(o.cagrilar.filter((c) => c.url.includes('/auth/v1/')).length, 0);
});

test('yonetici: YONETICI_KISI_ID bir kez uretilir, Yonetici/yonetici ile kaydolur', () => {
  const o = kur();
  const y = json(o.g.oturumKoprusuIsle_({ token: 'yt' }, Y));
  assert.strictEqual(y.ok, true);
  const id = o.ozellik.YONETICI_KISI_ID;
  assert.ok(id);
  const k = kisiAuthlar(o)[0].govde;
  assert.strictEqual(k.p_kisi_id, id);
  assert.strictEqual(k.p_ad, 'Yonetici');
  assert.strictEqual(k.p_rol, 'yonetici');
  o.g.oturumKoprusuIsle_({ token: 'yt' }, Y);
  assert.strictEqual(o.ozellik.YONETICI_KISI_ID, id);
});

test('admin veya token hatasi -> oturum_kurulamadi, ayrinti yok', () => {
  const a = kur();
  a.sunucu.adminHata = true;
  assert.deepStrictEqual(json(a.g.oturumKoprusuIsle_({ token: 'tok-h' }, S)), { ok: false, hata: 'oturum_kurulamadi' });
  const b = kur();
  b.sunucu.tokenHata = true;
  assert.deepStrictEqual(json(b.g.oturumKoprusuIsle_({ token: 'tok-h' }, S)), { ok: false, hata: 'oturum_kurulamadi' });
});

test('sifre, erisim ve yenileme ne yanitta ne gunlukte gecer', () => {
  const o = kur();
  const y = JSON.stringify(o.g.oturumKoprusuIsle_({ token: 'tok-h' }, S));
  const sifre = Object.values(o.sunucu.sonSifre)[0];
  assert.ok(sifre && !y.includes(sifre));
  assert.ok(o.gunluk.every((l) => !l.includes(sifre) && !l.includes('ERISIM') && !l.includes('YENILEME') && !l.includes(ANAHTAR)));
});

test('eylem tablosunda: sofor+yonetici, POST, yazar degil', () => {
  const t = kur().g.eylemTablosu_().oturum_koprusu;
  assert.deepStrictEqual(Array.from(t.roller), ['sofor', 'yonetici']);
  assert.strictEqual(t.yontem, 'POST');
  assert.strictEqual(t.yazar, false);
});

test('create her zaman id = kisi_id gonderir', () => {
  const o = kur();
  o.g.oturumKoprusuIsle_({ token: 'tok-h' }, S);
  assert.strictEqual(o.cagrilar.find((c) => c.url.endsWith('/admin/users')).govde.id, 'K-1');
});

test('baglama hatasi sonra basari: ikinci cagri mevcut kullaniciyi bulur (create yok), baglar, oturum verir', () => {
  const o = kur();
  o.sunucu.bindHata = 1;
  assert.deepStrictEqual(json(o.g.oturumKoprusuIsle_({ token: 'tok-h' }, S)), { ok: false, hata: 'oturum_kurulamadi' });
  const y = json(o.g.oturumKoprusuIsle_({ token: 'tok-h' }, S));
  assert.strictEqual(y.ok, true);
  assert.strictEqual(o.sunucu.bagli['K-1'], 'K-1');
  assert.strictEqual(o.cagrilar.filter((c) => c.url.endsWith('/admin/users') && c.yontem === 'POST').length, 1);
});

test('create basarisiz, kullanici yok: baglama yok; sonraki cagri kurtarir', () => {
  const o = kur();
  o.sunucu.olusturHata = 1;
  assert.deepStrictEqual(json(o.g.oturumKoprusuIsle_({ token: 'tok-h' }, S)), { ok: false, hata: 'oturum_kurulamadi' });
  assert.strictEqual(kisiAuthlar(o).filter((c) => c.govde.p_auth_id).length, 0);
  assert.strictEqual(o.sunucu.bagli['K-1'], undefined);
  assert.strictEqual(json(o.g.oturumKoprusuIsle_({ token: 'tok-h' }, S)).ok, true);
  assert.strictEqual(o.sunucu.bagli['K-1'], 'K-1');
});

test('mevcut kullanici: create yok', () => {
  const o = kur();
  o.sunucu.var['K-1'] = true;
  assert.strictEqual(json(o.g.oturumKoprusuIsle_({ token: 'tok-h' }, S)).ok, true);
  assert.strictEqual(o.cagrilar.filter((c) => c.url.endsWith('/admin/users') && c.yontem === 'POST').length, 0);
});

test('admin tamamen hatali: oturum_kurulamadi, baglama yok', () => {
  const o = kur();
  o.sunucu.adminHata = true;
  assert.strictEqual(json(o.g.oturumKoprusuIsle_({ token: 'tok-h' }, S)).hata, 'oturum_kurulamadi');
  assert.strictEqual(kisiAuthlar(o).filter((c) => c.govde.p_auth_id).length, 0);
});

test('sofor kisi_pasif: Soforler bir kez itilir, ikinci kisi_auth ok ise oturum', () => {
  const o = kur();
  o.sunucu.pasifIlk = 1;
  assert.strictEqual(json(o.g.oturumKoprusuIsle_({ token: 'tok-h' }, S)).ok, true);
  assert.strictEqual(o.cagrilar.filter((c) => c.url.includes('/rpc/ayna_yaz')).length, 1);
});

test('sofor hep pasif: bir itme, iki kisi_auth, kisi_pasif', () => {
  const o = kur();
  o.sunucu.pasif = true;
  assert.strictEqual(json(o.g.oturumKoprusuIsle_({ token: 'tok-h' }, S)).hata, 'kisi_pasif');
  assert.strictEqual(kisiAuthlar(o).length, 2);
  assert.strictEqual(o.cagrilar.filter((c) => c.url.includes('/rpc/ayna_yaz')).length, 1);
});
