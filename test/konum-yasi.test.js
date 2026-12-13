// Sofor konumunun yasi ("x dk once"). Sunucu zamani Istanbul saatiyle ve
// saat dilimi eki olmadan yollar; izleyen cihaz baska dilimde olsa da (Munih)
// yas dogru cikmali. Calistirma: node --test "test/*.test.js"
process.env.TZ = 'Europe/Berlin';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ortam = {
  document: { documentElement: {} },
  getComputedStyle: () => ({ getPropertyValue: () => '' })
};
vm.createContext(ortam);
vm.runInContext(fs.readFileSync(path.join(__dirname, '../web/js/tarlalar/harita.js'), 'utf8'), ortam);

// 12:00 Istanbul = 09:00 UTC
const simdi = Date.parse('2026-12-11T09:00:00Z');

test('konumDakika: 1 saat onceki konum Munih saatinde de 60 dakika', () => {
  assert.strictEqual(ortam.konumDakika('2026-12-11T11:00:00', simdi), 60);
});

test('konumDakika: dilim eki varsa oldugu gibi okunur', () => {
  assert.strictEqual(ortam.konumDakika('2026-12-11T08:30:00Z', simdi), 30);
  assert.strictEqual(ortam.konumDakika('2026-12-11T11:30:00+03:00', simdi), 30);
});

test('konumDakika: bozuk ya da ileri zaman 0', () => {
  assert.strictEqual(ortam.konumDakika('', simdi), 0);
  assert.strictEqual(ortam.konumDakika('2026-12-11T12:05:00', simdi), 0);
});
