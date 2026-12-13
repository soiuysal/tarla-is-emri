// Profil degistirme / cikis davranisi: oturum hatirlama, konum izninin bir
// sonraki sofore gecmemesi, iptal edilen erisim.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

function depolama(ilk) {
  const d = Object.assign({}, ilk);
  return {
    d,
    getItem: (k) => (k in d ? d[k] : null),
    setItem: (k, v) => { d[k] = String(v); },
    removeItem: (k) => { delete d[k]; }
  };
}

function yukle(dosyalar, ortam) {
  const ctx = vm.createContext(Object.assign({ console, URLSearchParams }, ortam));
  dosyalar.forEach((f) => {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'web', 'js', f), 'utf8'), ctx, { filename: f });
  });
  return ctx;
}

function oturumAc(arama, ls) {
  return yukle(['platform/oturum.js'], { window: { location: { search: arama } }, localStorage: ls }).Oturum;
}

test('cikis sonrasi parametresiz acilis (ana ekran uygulamasi) giris ekranini gosterir', () => {
  const ls = depolama();
  const ilk = oturumAc('?s=sofor', ls);
  ilk.girisYap('A', 'tokA');
  ilk.cikisYap();
  const sonraki = oturumAc('', ls);
  assert.strictEqual(sonraki.girisBekliyorMu(), true);
  assert.strictEqual(sonraki.token(), null);
});

test('sofor linki, cihazdaki yonetici oturumuyla acilmaz; parametresiz acilis yoneticide kalir', () => {
  const ls = depolama({ tarla_oturum: JSON.stringify({ mod: 'yonetici', token: 'tokY' }) });
  assert.strictEqual(oturumAc('?s=sofor', ls).girisBekliyorMu(), true);
  assert.strictEqual(oturumAc('', ls).mod(), 'yonetici');
});

test('kayitli sofor oturumu eski kisisel linkle de korunur', () => {
  const ls = depolama({ tarla_oturum: JSON.stringify({ mod: 'sofor', token: 'tokA' }) });
  assert.strictEqual(oturumAc('?s=eskiToken', ls).token(), 'tokA');
});

test('Konum.cikis: konumu kuyrukla siler, izin tercihlerini temizler, izlemeyi durdurur', () => {
  const ls = depolama();
  const kuyruk = [];
  let durdurulan = null;
  const ctx = yukle(['konum/konum.js'], {
    localStorage: ls,
    navigator: { geolocation: { watchPosition: () => 7, clearWatch: (id) => { durdurulan = id; } } },
    document: { visibilityState: 'visible', addEventListener: () => {} },
    window: { addEventListener: () => {} },
    Api: { post: () => Promise.resolve({ ok: true }) },
    Kuyruk: { ekle: (eylem, params) => kuyruk.push([eylem, JSON.parse(JSON.stringify(params))]) },
    setTimeout, clearTimeout
  });
  ctx.Konum.aciklamaGorulduYap();
  ctx.Konum.ac();
  ctx.Konum.cikis();
  assert.deepStrictEqual(kuyruk, [['konum', { sil: true }]]);
  assert.strictEqual(durdurulan, 7);
  assert.strictEqual(ctx.Konum.acikMi(), false);
  assert.deepStrictEqual(ls.d, {}); // sonraki sofor aciklamayi gorup kendi secer
});

function uygulama(mod) {
  const olaylar = [];
  const ctx = yukle(['uygulama/baslat.js'], {
    document: { addEventListener: () => {} },
    window: { addEventListener: () => {} },
    navigator: {},
    Konum: { cikis: () => olaylar.push('konum') },
    Depo: { sil: (ad) => olaylar.push('depo:' + ad) },
    sessionStorage: { removeItem: (k) => olaylar.push('oturumluk:' + k) },
    Oturum: { mod: () => mod, cikisYap: () => olaylar.push('cikis') },
    location: { reload: () => olaylar.push('yenile') }
  });
  return { U: ctx.Uygulama, olaylar };
}

test('cikisYap: konum silme, kimlik birakilmadan ONCE yapilir ve kisiye ozel izler temizlenir', () => {
  const { U, olaylar } = uygulama('sofor');
  U.cikisYap();
  assert.deepStrictEqual(olaylar, ['konum', 'depo:durum', 'depo:sofor_makineler', 'oturumluk:tarla_hosgeldin', 'cikis', 'yenile']);
});

test('yetkisiz yanit soforu giris ekranina dondurur; yoneticiyi ve diger hatalari etkilemez', () => {
  const sofor = uygulama('sofor');
  assert.strictEqual(sofor.U.yetkisizse({ ok: false, hata: 'sunucu_hatasi' }), false);
  assert.strictEqual(sofor.olaylar.length, 0);
  assert.strictEqual(sofor.U.yetkisizse({ ok: false, hata: 'yetkisiz' }), true);
  assert.ok(sofor.olaylar.includes('cikis'));
  const yonetici = uygulama('yonetici');
  assert.strictEqual(yonetici.U.yetkisizse({ ok: false, hata: 'yetkisiz' }), false);
  assert.strictEqual(yonetici.olaylar.length, 0);
});
