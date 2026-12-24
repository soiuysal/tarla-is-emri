// Kuyruk'un, eklendigi andaki oturum kimligine (token) kilitlenip
// kilitlenmedigini dogrular (paylasimli cihazda sofor degisimi senaryosu).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

function kur(baslangicTokeni, yanitlar = [], cift = '') {
  const depolama = {};
  const gonderilenler = [];
  let guncelToken = baslangicTokeni;
  const ctx = vm.createContext({
    console,
    window: { crypto: undefined, addEventListener: () => {} },
    localStorage: {
      getItem: (k) => (k in depolama ? depolama[k] : null),
      setItem: (k, v) => { depolama[k] = v; }
    },
    setInterval: () => {},
    Oturum: { token: () => guncelToken, cift: () => cift },
    Api: { post: (eylem, params, token, istekCifti) => { gonderilenler.push({ eylem, params, token, cift: istekCifti }); return Promise.resolve(yanitlar.length ? yanitlar.shift() : { ok: true }); } }
  });
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'web', 'js', 'platform', 'kuyruk.js'), 'utf8'), ctx, { filename: 'kuyruk.js' });
  return { ctx, gonderilenler, tokenDegistir: (t) => { guncelToken = t; } };
}

test('Kuyruk.ekle: islem, eklendigi andaki token ile gonderilir, sonradan oturum degisse bile', async () => {
  const { ctx, gonderilenler, tokenDegistir } = kur('tokenA');
  ctx.Kuyruk.ekle('tamamla', { is_id: 'IE-1' });
  tokenDegistir('tokenB'); // ayni cihazda baska soforun girisi
  await ctx.Kuyruk.gonderHemen();
  assert.strictEqual(gonderilenler[0].token, 'tokenA');
});

const bekle = () => new Promise((r) => setImmediate(r));

test('islem, eklendigi ciftlige gonderilir; ciftligi yazilmamis eski kayit pilotundur', async () => {
  const { ctx, gonderilenler } = kur('t', [], 'deneme');
  ctx.localStorage.setItem('tarla_kuyruk', JSON.stringify([{ id: '1', eylem: 'basla', params: {}, token: 'eski' }]));
  ctx.Kuyruk.ekle('tamamla', {});
  for (let i = 0; i < 4; i++) await bekle();
  assert.deepStrictEqual(gonderilenler.map((g) => [g.token, g.cift]), [['eski', ''], ['t', 'deneme']]);
});

test('sunucu mesgulse kayit kuyrukta kalir ve ayni islem kimligiyle yeniden gonderilir', async () => {
  const yogun = { ok: false, hata: 'sunucu_yogun' };
  const { ctx, gonderilenler } = kur('t', [yogun, yogun]);
  const bildirilen = [];
  ctx.Kuyruk.sonucDinle((k, y) => bildirilen.push(y.ok ? 'ok' : y.hata));
  ctx.Kuyruk.ekle('saat_gir', { saat: '100' });
  await bekle();
  assert.strictEqual(ctx.Kuyruk.sayisi(), 1);
  ctx.Kuyruk.gonderHemen(); await bekle();
  ctx.Kuyruk.gonderHemen(); await bekle();
  assert.strictEqual(ctx.Kuyruk.sayisi(), 0);
  assert.strictEqual(new Set(gonderilenler.map((g) => g.params.istemci_islem_id)).size, 1);
  assert.deepStrictEqual(bildirilen, ['sunucu_yogun', 'ok']); // her denemede uyari cikmaz
});

test('sunucu hatasi sinirli kez denenir, sonra kayit dusurulup "gonderilemedi" denir', async () => {
  const { ctx, gonderilenler } = kur('t', Array.from({ length: 20 }, () => ({ ok: false, hata: 'sunucu_hatasi' })));
  const bildirilen = [];
  ctx.Kuyruk.sonucDinle((k, y) => bildirilen.push(y.hata));
  ctx.Kuyruk.ekle('tamamla', { is_id: 'IE-1' });
  for (let i = 0; i < 12; i++) { await bekle(); ctx.Kuyruk.gonderHemen(); }
  assert.strictEqual(ctx.Kuyruk.sayisi(), 0);
  assert.strictEqual(gonderilenler.length, 8);
  assert.deepStrictEqual(bildirilen, ['sunucu_hatasi', 'gonderilemedi']);
});

test('is mantigi hatasinda kayit hemen dusurulur', async () => {
  const { ctx } = kur('t', [{ ok: false, hata: 'is_bulunamadi' }]);
  ctx.Kuyruk.ekle('tamamla', { is_id: 'IE-9' });
  await bekle();
  assert.strictEqual(ctx.Kuyruk.sayisi(), 0);
});
