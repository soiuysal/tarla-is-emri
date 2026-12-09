// Kuyruk'un, eklendigi andaki oturum kimligine (token) kilitlenip
// kilitlenmedigini dogrular (paylasimli cihazda sofor degisimi senaryosu).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

function kur(baslangicTokeni) {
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
    Oturum: { token: () => guncelToken },
    Api: { post: (eylem, params, token) => { gonderilenler.push({ eylem, params, token }); return Promise.resolve({ ok: true }); } }
  });
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'web', 'js', 'kuyruk.js'), 'utf8'), ctx, { filename: 'kuyruk.js' });
  return { ctx, gonderilenler, tokenDegistir: (t) => { guncelToken = t; } };
}

test('Kuyruk.ekle: islem, eklendigi andaki token ile gonderilir, sonradan oturum degisse bile', async () => {
  const { ctx, gonderilenler, tokenDegistir } = kur('tokenA');
  ctx.Kuyruk.ekle('tamamla', { is_id: 'IE-1' });
  tokenDegistir('tokenB'); // ayni cihazda baska soforun girisi
  await ctx.Kuyruk.gonderHemen();
  assert.strictEqual(gonderilenler[0].token, 'tokenA');
});
