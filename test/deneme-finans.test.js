// Deneme ciftliginde (&c=deneme) yonetici ekranlari gercek finans veritabanina baglanmaz: tarla kodlari
// pilotunkiyle ayni olabilir ve tarla detayi ad/alan farkini finansa yazar (tarla-veri.js esitle).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

function kur(cift) {
  const baglanti = [];
  const ctx = vm.createContext({ console, URL, Oturum: { cift: () => cift }, document: { baseURI: 'http://x/', head: { appendChild: (s) => { baglanti.push(s.src); s.onerror(); } }, createElement: () => ({ remove() {} }) }, Api: {} });
  ctx.window = ctx;
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'web/js/tarlalar/tarla-veri.js'), 'utf8'), ctx);
  return { v: ctx.TarlaVeri, baglanti };
}
const TARLA = { tarla_id: 'T001', ad: 'Deneme', alan_da: 1 };

test('deneme: giris yok sayilir, her okuma ve yazma baglanmadan reddedilir', async () => {
  const { v, baglanti } = kur('deneme');
  assert.strictEqual(await v.oturumVarMi(), false);
  for (const f of [() => v.detayGetir(TARLA), () => v.yonetimKaydet(TARLA, 'icar'), () => v.planGetir(2027), () => v.aliciEkle(TARLA, 1, 1)]) await assert.rejects(f(), /Deneme/);
  assert.deepStrictEqual(baglanti, []);
});

test('pilot: baglanti denenir', async () => {
  const { v, baglanti } = kur('');
  await assert.rejects(v.detayGetir(TARLA), /kütüphanesi/);
  assert.strictEqual(baglanti.length, 1);
});
